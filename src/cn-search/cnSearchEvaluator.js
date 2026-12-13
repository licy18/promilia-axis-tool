import { applyCnBossReleaseScope, inspectCnBossReleaseActions, withCnBossLoadoutReference } from '../domain/cnBossRelease';
import { createCnCharacterPlanningInput, inspectCnCharacterPlanning, inspectCnTeamPlanning } from '../domain/cnCharacterPlanning';
import { bindCnTeamPlanningActions, createCnTeamPlanningInput, prepareCnTeamPlanningBase } from '../domain/cnTeamPlanning';
import { isCnPlanningPetCommand } from '../domain/cnPetPlanning';
import { resolveCnPlanningSource, validateCnPlanningActions } from '../domain/cnPlanningDraft';
import { prepareCnRuntimeDefinitions } from '../domain/cnRuntimeDefinitions';
import { cloneRuntimeData, snapshotRuntimeDefinition } from '../domain/immutableRuntimeData';
import { compileCnProject, createCnStaticProjectCompiler } from '../simulation/compiler/compileCnProject';
import { expandCnTeamInputs } from '../simulation/compiler/expandCnTeamInputs';
import { expandCnSourceInputSequence } from '../simulation/compiler/expandCnPostCounterInputs';
import { normalizeCombatCriticalScenario } from '../domain/combatCriticalPolicy';
import { simulateScenario } from '../simulation/engine/simulateScenario';
import { projectCnFixedBossMetrics } from '../simulation/projection/projectCnFixedBossMetrics';
import { createCnClockProjection } from '../simulation/projection/cnClockBasisProjection';
import { projectCnNormalContinuations } from '../simulation/projection/cnNormalContinuations';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../simulation/compiler/cnSourceSnapshot';
import { qFromFloat, qToNumber } from '../simulation/mechanics/verifiedCombatFormulaRuntime';
import { createCnSearchPlanningOptions } from './cnWorkbenchExport';
import { findCnSearchActionIdentityIssue, normalizeCnSearchActions } from './cnSearchActionIdentity';
import { createCnSearchPetCooldownProjector } from './cnSearchPetCooldowns';
import { expandCnSearchCycle, projectCnSearchCycle } from './cnSearchCycle';
import { compareCnPetEnergyPositions } from '../simulation/mechanics/cnPetCommandRuntime';

function availableCooldowns(windows, timeMs, beforeInputs = false) {
  const includesTime = row => row.timeMs < timeMs ||
    row.timeMs === timeMs && (!beforeInputs || row.kind === 'tick');
  return windows.filter(row => (beforeInputs ? row.startMs < timeMs : row.startMs <= timeMs) &&
    (row.endMs > timeMs || row.endMs === timeMs && (!row.closed || beforeInputs)))
    .map(row => {
      const changes = row.transitions.filter(includesTime);
      const latest = changes.at(-1);
      const elapsedMs = latest ? timeMs - latest.timeMs : 0;
      const remainingMs = row.ownerKind === 'kibo'
        ? Math.max(0, latest.after.remainingMs - elapsedMs)
        : Math.max(0, qToNumber(BigInt(latest.after.remainingRawQ16) - BigInt(Math.floor(elapsedMs / 20)) * qFromFloat(.02)) * 1000);
      return { actorId: row.actorId, ownerKind: row.ownerKind ?? 'hero', ownerId: row.ownerId ?? row.actorId,
        skillId: row.skillId, slot: row.slot, remainingMs,
        ...(latest.after.mode === 'charge' ? { charges: latest.after.count, maxCharges: latest.after.maximum } : {}) };
    });
}

function projectCycleBoundary(simulation, scenario, states, start, projectPetCooldowns, timeMs) {
  const programs = simulation.cnActionProgramRuns;
  const switches = programs.playerSwitchState ?? scenario.cnTeamSwitchState?.state;
  const switchRequest = switches?.requests?.findLast(row => row.accepted && row.timeMs < timeMs);
  let remaining = switchRequest?.after.stateCooldownSeconds ?? 0;
  for (let time = (switchRequest?.timeMs ?? 0) + 20; time <= timeMs && remaining > 0; time += 20)
    remaining = Math.fround(remaining - Math.fround(.02));
  const pet = programs.nativePetCommands;
  const petEnergy = [
    ...(pet?.receipts ?? []).filter(row => row.kind === 'native-pet-skill-start').map(row => ({ ...row, after: row.energyAfter })),
    ...(pet?.hitRecovery ?? []), ...(pet?.directRecovery ?? []),
  ].filter(row => row.timeMs < timeMs && Number.isFinite(row.after)).sort(compareCnPetEnergyPositions);
  const snapshots = states.snapshots.filter(row => row.timeMs < timeMs);
  const last = snapshots.at(-1);
  const weakBreak = programs.targetWeakBreak;
  const phase = weakBreak?.transitions.findLast(row => row.timeMs < timeMs);
  // Clock recovery can update the gauge between two settled packets.
  const gaugeUpdate = weakBreak?.gaugeUpdates.findLast(row => row.timeMs < timeMs);
  const enemyToughness = gaugeUpdate && gaugeUpdate.timeMs > (last?.timeMs ?? -Infinity)
    ? gaugeUpdate.value : last?.after.enemyToughness?.currentValue ?? start.enemyToughness;
  const shield = simulation.cnShieldSettlement;
  const capacities = shield?.history.findLast(row => row.timeMs < timeMs)?.after ??
    shield?.history[0]?.before ?? shield?.finalState ?? [];
  const expiryByShield = new Map(shield?.finalState.map(row => [row.id, row.endTimeMs]));
  const enemyShields = capacities.flatMap(({ id, remaining }) => {
    const expiry = expiryByShield.get(id);
    return remaining > 0 && (expiry == null || expiry > timeMs)
      ? [{ id, remaining, expiresInMs: expiry == null ? null : expiry - timeMs }] : [];
  });
  return { ...start, timeMs, activeActorId: switchRequest?.targetActorId ?? start.activeActorId,
    heroes: start.heroes.map(row => ({ ...row, sp: snapshots.findLast(point => point.trackKey === 'selfEnergyChange' &&
      (point.energyOwnerActorId ?? point.actorId) === row.actorId)?.after.selfEnergy?.currentValue ?? row.sp,
      hp: snapshots.findLast(point => point.hpTargetActorId === row.actorId)?.after.actorHp?.currentValue ?? row.hp })),
    kibos: start.kibos.map(row => ({ ...row, sp: petEnergy.findLast(point => point.nativePetInstanceId === row.instanceId)?.after ?? row.sp })),
    enemyHp: last?.after.enemyHp?.currentValue ?? start.enemyHp,
    enemyToughness, enemyShields,
    weakBreakState: phase?.to ?? 'none',
    weakBreakElapsedMs: phase && phase.to !== 'none' ? timeMs - phase.timeMs : null,
    cooldowns: [
      ...availableCooldowns(simulation.timelineCooldownReview?.windows ?? [], timeMs, true),
      ...projectPetCooldowns(pet, timeMs, true),
    ],
    switchCooldownMs: Math.max(0, remaining * 1000),
  };
}

function initialPetCooldowns(windows) {
  return windows.flatMap(row => {
    const initial = row.transitions[0];
    if (row.ownerKind !== 'kibo' || initial?.kind !== 'initial' || initial.timeMs !== 0) return [];
    return [{ actorId: row.actorId, ownerKind: row.ownerKind, ownerId: row.ownerId,
      skillId: initial.skillId, slot: row.slot, remainingMs: initial.after.remainingMs }];
  });
}

function projectSearchState(simulation, scenario, states, options, projectPetCooldowns) {
  const programs = simulation.cnActionProgramRuns ?? {};
  const switches = programs.playerSwitchState ?? scenario.cnTeamSwitchState?.state;
  const pets = programs.nativePetCommands?.instances ?? [];
  const cd = simulation.timelineCooldownReview;
  const windows = cd?.windows ?? [];
  const heroHp = new Map((states.actorHpByActor ?? []).map(row => [row.actorId, row.finalState]));
  const { durationMs } = scenario.time;
  const boundary = (timeMs, initial) => ({
    timeMs,
    heroes: states.baseline.selfEnergyByActor.map(row => ({ actorId: row.actorId,
      sp: initial ? row.baseline.initialValue : row.finalState.currentValue, maxSp: row.baseline.maxValue,
      hp: (initial ? heroHp.get(row.actorId)?.initialValue : heroHp.get(row.actorId)?.currentValue) ?? null })),
    kibos: pets.map(row => ({ actorId: row.ownerActorId, petId: row.petId, instanceId: row.instanceId,
      sp: initial ? row.initialSp : row.remainingSp, maxSp: row.maxSp })),
    activeActorId: initial ? (options.initialActorId ?? scenario.actors[0].id)
      : (switches?.requests?.filter(row => row.accepted && row.timeMs <= timeMs).at(-1)?.targetActorId
        ?? options.initialActorId ?? scenario.actors[0].id),
    enemyHp: initial ? states.summary.enemyHpInitial : states.summary.enemyHpFinal,
    enemyToughness: initial ? states.summary.enemyToughnessInitial : states.summary.enemyToughnessFinal,
    switchCooldownMs: initial ? 0 : Math.max(0, (switches?.final?.stateCooldownSeconds ?? 0) * 1000),
    cooldowns: initial ? initialPetCooldowns(windows) : [
      ...availableCooldowns(windows, timeMs), ...projectPetCooldowns(programs.nativePetCommands, timeMs),
    ],
    ...(cd?.unavailable?.length ? { unavailableCooldowns: cd.unavailable } : {}),
  });
  return { start: boundary(0, true), end: boundary(durationMs, false) };
}

function projectSearchResult(simulation, scenario, contract, options, projectPetCooldowns, cycle, clockBasis, clockWindowMs) {
  const states = simulation.threeValueRuntimeProjection.runtimeStateSnapshots;
  const programs = simulation.cnActionProgramRuns ?? {};
  const metrics = projectCnFixedBossMetrics(scenario, states, { programs, requestedWindows: [clockWindowMs] });
  if (!metrics) throw new Error('计算未返回公测固定 Boss 指标');
  const totalDamage = states.runtimeDeltas.reduce((total, row) => row.trackKey === 'enemyHpDamage'
    ? total + Math.max(0, Number.isFinite(row.delta) ? row.delta : 0) : total, 0);
  const pets = programs.nativePetCommands;
  const switchState = programs.playerSwitchState ?? scenario.cnTeamSwitchState?.state;
  const issues = [];
  const compiledIds = new Set(scenario.actions.map(row => row.id));
  const skipped = new Set(simulation.actionExecutionPlan?.actions.filter(row => row.execute === false).map(row => row.actionId));
  const petReceipts = new Map(pets?.receipts.filter(row => row.kind === 'native-pet-command-receipt').map(row => [row.id, row]));
  const switchRequests = new Map(switchState?.requests?.filter(row => row.accepted).map(row => [row.id, row]));
  for (const action of options.actions) {
    if (action.type === 'switch') {
      const request = switchRequests.get(action.id);
      if (!request) issues.push(`切人 ${action.id} 未获得来源许可`);
      else if (request.sourceActorId !== `actor-${action.actorCharacterId}` || request.targetActorId !== `actor-${action.targetCharacterId}`)
        issues.push(`切人 ${action.id} 的声明切出或切入角色与实际切换不匹配`);
    } else if (isCnPlanningPetCommand(action, CN_PUBLIC_BETA_SOURCE_ID)) {
      const receipt = petReceipts.get(action.id);
      if (!receipt?.admitted) issues.push(`奇波指挥 ${action.id} 未通过：${receipt?.reason ?? '无执行记录'}`);
    } else if (action.type === 'skill' && (!compiledIds.has(action.id) || skipped.has(action.id))) {
      issues.push(`动作 ${action.id} 未获得来源许可`);
    }
  }
  const fixed = metrics.fixedWindowDps.windows.at(-1);
  const boundaryState = projectSearchState(simulation, scenario, states, options, projectPetCooldowns);
  const cycleBoundaries = new Map();
  const boundaryAt = time => {
    if (!cycleBoundaries.has(time))
      cycleBoundaries.set(time, projectCycleBoundary(simulation, scenario, states, boundaryState.start, projectPetCooldowns, time));
    return cycleBoundaries.get(time);
  };
  const clock = createCnClockProjection(metrics.clockTrace);
  const cycleClosure = cycle ? projectCnSearchCycle({ cycle, snapshots: states.snapshots, issues, clockBasis,
    campaignAt: time => clock.at(time).campaignMs,
    boundaryAt,
    terminalEnemyHp: boundaryState.end.enemyHp, weakBreakTransitions: programs.targetWeakBreak?.transitions ?? [] }) : null;
  return { legal: issues.length === 0, issues, totalDamage, dps: totalDamage / (metrics.observationEndMs / 1000),
    clockBasis, clockTrace: metrics.clockTrace, metricsByBasis: metrics.metricsByBasis,
    scoreWindow: metrics.metricsByBasis[clockBasis].windows.find(row => row.durationMs === clockWindowMs),
    fixedWindowDps: fixed.dps, fixedWindowDamage: fixed.hpDamage,
    singleBarKill: { status: metrics.singleBarKill.status, killed: metrics.singleBarKill.status === 'killed',
      killTimeMs: metrics.singleBarKill.firstLethal?.timeMs ?? null },
    observationEndMs: metrics.observationEndMs,
    boundaryState, ...(cycle ? { cycleClosure } : {}),
    extensionState: {
      lifecycles: (programs.mainSkillLifecycles ?? []).map(row => ({ actionId: row.actionId, actorId: row.actorId,
        startMs: row.startedAtMs, stopMs: row.stoppedAtMs })),
      interruptWindows: programs.interruptWindows ?? [], cooldownReadiness: simulation.cnCooldownReadiness ?? [],
      normalContinuations: projectCnNormalContinuations({ scenario, contract, simulation }),
      heroSpChanges: states.snapshots.filter(row => row.trackKey === 'selfEnergyChange').map(row => ({
        actorId: row.energyOwnerActorId ?? row.actorId, timeMs: row.timeMs, sp: row.after.selfEnergy?.currentValue })),
      switchRequests: switchState?.requests?.filter(row => row.accepted) ?? [],
      ...(cycle ? { firstCycleEnd: boundaryAt(cycle.cycleMs) } : {}),
    },
  };
}

export async function createCnSearchEvaluator({ draft, startSources, cacheSize = 4, reuseStaticContext = true }) {
  // Each worker owns one draft. Its team, all cultivation and equipment,
  // initial controller, target, critical policy and horizon form the context.
  const privateDraft = structuredClone(draft);
  const staticOptions = createCnSearchPlanningOptions(privateDraft);
  const cycle = privateDraft.searchCycle;
  const clockBasis = privateDraft.clockBasis ?? 'elapsed';
  const clockWindowMs = privateDraft.clockWindowMs ?? privateDraft.durationMs;
  const slots = staticOptions.teamSlots.filter(slot => slot.characterId != null);
  if (!slots.length) throw new Error('请选择公测角色');
  const team = slots.length > 1;
  const switchOnlySkills = new Set(resolveCnPlanningSource(staticOptions.planning).heroes.flatMap(hero =>
    hero.actions.filter(action => [201, 203].includes(action.inputType)).map(action => action.skillId)));
  const deployments = staticOptions.petDeployments ?? [];
  const loaded = await startSources({ characterIds: slots.map(slot => slot.characterId), petIds: [...new Set(deployments.map(row => row.petId))],
    needsLoadout: Object.values(staticOptions.baselinesByCharacter).some(row => row.nativeLoadout) });
  const source = { ...loaded, pets: reuseStaticContext ? snapshotRuntimeDefinition(loaded.pets) : loaded.pets };
  const loadout = withCnBossLoadoutReference(source.loadout, deployments.length);
  const petCatalogue = source.pets.map(row => row.pet);
  const projectPetCooldowns = createCnSearchPetCooldownProjector(source.pets);
  const minimumSkillSp = snapshotRuntimeDefinition(Object.fromEntries(source.characters.map(({ bundle }) => [`actor-${bundle.hero.id}`,
    Object.fromEntries(bundle.skills.flatMap(skill => {
      const costs = skill.levels.map(level => level.sourceRow?.spCost);
      return costs.length && costs.every(Number.isFinite) ? [[skill.skillId, Math.min(...costs)]] : [];
    }))])));
  const cache = new Map();
  let context;
  function compile(actions) {
    const started = performance.now();
    const options = { ...staticOptions, actions, petCatalogue };
    const scopeIssues = [...inspectCnBossReleaseActions(options), ...validateCnPlanningActions(options.planning, actions, options.teamSlots)];
    if (scopeIssues.length) throw new Error(scopeIssues.join('；'));
    for (const action of actions) {
      if (!['skill', 'switch'].includes(action.type) || !Number.isSafeInteger(action.startMs) ||
          action.startMs < 0 || action.startMs % 20 || action.startMs >= options.observationMs)
        throw new Error(`动作 ${action.id} 需在观察窗内并对齐 20ms`);
      if (team && action.type === 'skill' && switchOnlySkills.has(action.skillId))
        throw new Error('队伍入场、退场星携由切人自动生成，请用切人动作安排');
    }
    const commands = [];
    const heroActions = [];
    for (const action of actions) {
      if (isCnPlanningPetCommand(action, CN_PUBLIC_BETA_SOURCE_ID)) {
        const ownerActorId = `actor-${action.actorCharacterId}`;
        if (!deployments.some(row => row.ownerActorId === ownerActorId)) throw new Error(`奇波指挥 ${action.id} 缺少出战奇波`);
        commands.push({ id: action.id, ownerActorId, timeMs: action.startMs });
      } else heroActions.push(action);
    }
    const heroOptions = { ...options, actions: heroActions, loadoutCatalog: loadout, ...(commands.length ? { petCommands: commands } : {}) };
    const staticContextHit = Boolean(context);
    let planning;
    if (team && reuseStaticContext) {
      if (!context) {
        const support = inspectCnTeamPlanning({ ...heroOptions, actions: [] });
        if (!support.supported) throw new Error(support.issues.join('；'));
        const base = snapshotRuntimeDefinition(prepareCnTeamPlanningBase(heroOptions, source.characters, loadout));
        context = { base, compileProject: createCnStaticProjectCompiler(base.project, base.gameData), prefixCache: new Map() };
      }
      planning = bindCnTeamPlanningActions(heroOptions, context.base, source.characters, context.compileProject);
    } else {
      const support = team ? inspectCnTeamPlanning(heroOptions) : inspectCnCharacterPlanning(heroOptions);
      if (!support.supported) throw new Error(support.issues.join('；'));
      planning = team ? createCnTeamPlanningInput(heroOptions, source.characters, loadout)
        : createCnCharacterPlanningInput(heroOptions, source.characters[0], loadout);
    }
    const scoped = applyCnBossReleaseScope(planning, deployments.length
      ? { deployments, commands, sources: source.pets, cnPetCodex: options.cnPetCodex } : null);
    const { project, gameData, cnCombatContract } = context ? scoped : prepareCnRuntimeDefinitions(scoped);
    const normalized = { ...project, combatScenario: { ...project.combatScenario,
      critical: normalizeCombatCriticalScenario(project.combatScenario?.critical) } };
    // These are the canonical core's current-source compile and expansion
    // steps for an authored planning draft. Search does not need trace hashes.
    const compileProject = context?.compileProject ?? compileCnProject;
    const compiled = compileProject(normalized, gameData, { cnActionCostPolicy: cnCombatContract.actionCosts?.policy });
    const preparedAt = performance.now();
    const expansion = { project: normalized, scenario: compiled, gameData, contract: cnCombatContract, compile: compileProject,
      ...(context ? { prefixCache: context.prefixCache, prefixCacheScope: commands } : {}) };
    const scenario = cnCombatContract.teamSwitches ? expandCnTeamInputs({ ...expansion, batchNormals: true })
      : cnCombatContract.sourceInputSequence ? expandCnSourceInputSequence(expansion) : compiled;
    return { options, scenario, cnCombatContract, staticContextHit, prepareMs: preparedAt - started,
      expandMs: performance.now() - preparedAt };
  }
  return rawActions => {
    const started = performance.now();
    let compiledAt, simulatedAt;
    try {
      const actions = normalizeCnSearchActions(structuredClone(rawActions));
      const key = JSON.stringify([clockBasis, clockWindowMs, actions]);
      let entry = cache.get(key);
      const cacheHit = Boolean(entry);
      if (entry) cache.delete(key);
      else {
        const identityIssue = findCnSearchActionIdentityIssue(actions);
        if (identityIssue) throw new Error(identityIssue);
        entry = compile(cycle ? expandCnSearchCycle(actions, cycle) : actions);
      }
      cache.set(key, entry);
      if (cache.size > cacheSize) cache.delete(cache.keys().next().value);
      compiledAt = performance.now();
      const { scenario, cnCombatContract } = entry;
      const simulation = simulateScenario(scenario, {
        cnCombatContract: context ? { ...cnCombatContract } : cloneRuntimeData(cnCombatContract), captureCnTimelineReview: true,
      });
      simulatedAt = performance.now();
      const result = projectSearchResult(simulation, scenario, cnCombatContract, entry.options, projectPetCooldowns, cycle, clockBasis, clockWindowMs);
      result.extensionState.minimumSkillSp = minimumSkillSp;
      return { ...result,
        performance: { cacheHit, staticContextHit: !cacheHit && entry.staticContextHit, compileMs: compiledAt - started,
          prepareMs: cacheHit ? 0 : entry.prepareMs, expandMs: cacheHit ? 0 : entry.expandMs,
          simulateMs: simulatedAt - compiledAt, totalMs: performance.now() - started } };
    } catch (error) {
      const failedAt = performance.now();
      return { legal: false, issues: [error.message], performance: {
        compileMs: (compiledAt ?? failedAt) - started, simulateMs: compiledAt ? (simulatedAt ?? failedAt) - compiledAt : 0,
        totalMs: failedAt - started,
      } };
    }
  };
}
