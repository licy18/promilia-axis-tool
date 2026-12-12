import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { isMainThread } from 'node:worker_threads';
import { createCnNodeSearchPool, createCnNodeSources, createCnSearchDraft, exportCnSearchWorkbenchProject, searchCnAxis } from '../../cn-search/cnSearchNodeEntry';
import { createCnSearchPlanningOptions } from '../../cn-search/cnWorkbenchExport';
import { createCnLegalActionGenerator } from '../../cn-search/cnLegalActionGenerator';
import { createCnPlanningActionDraft, validateCnPlanningActions } from '../../domain/cnPlanningDraft';
import { collectCnPetDeployments, getCnPetCommandAction } from '../../domain/cnPetPlanning';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import { normalizeCnPlanningSwitchPlan, inspectCnPlanningSwitchPlan } from '../../domain/cnPlanningPlayerSwitches';
import { parseWorkbenchProjectFile, serializeWorkbenchProjectFile } from '../../domain/workbenchDraftStorage';
import { createCnPlanningWorkerRuntime } from '../../features/workbench/cnPlanningWorkerRuntime';
import { createCnSearchWorkerPool } from '../../cn-search/cnSearchWorkerPool';
import { createCnSearchEvaluator } from '../../cn-search/cnSearchEvaluator';
import { projectCnSearchCycle } from '../../cn-search/cnSearchCycle';

async function withPool(root, draft, concurrency, check) {
  const pool = createCnNodeSearchPool({ root, draft, concurrency });
  try { return await check(pool); }
  finally { await pool.close(); }
}

function withoutPerformance(rows) {
  return rows.map(({ performance, ...row }) => row);
}

function checkGenerator(fixedDraft) {
  const [first] = fixedDraft.actionDrafts;
  const actorId = `actor-${first.actorCharacterId}`;
  const generator = createCnLegalActionGenerator(fixedDraft);
  const next = generator.extend({ legal: true, actions: [first],
      boundaryState: { start: { heroes: [{ actorId, sp: 0 }] }, end: { activeActorId: actorId, kibos: [],
        heroes: [{ actorId: 'actor-101010', hp: 0 }] } },
    extensionState: { lifecycles: [{ actionId: first.id, actorId, startMs: 0, stopMs: 1000 }],
      interruptWindows: [{ actionId: first.id, inputPermissions: { normalAttack: true }, observedUpdateTimes: [220, 221, 240] }],
      normalContinuations: [], switchRequests: [], heroSpChanges: [], minimumSkillSp: { [actorId]: { 11200213: 100 } },
      cooldownReadiness: [{ actorId, inputSkillId: 11200212, fromMs: 1020, ready: false, nextReadyAtMs: 9000 }] } });
  const tails = next.map(axis => axis.at(-1));
  assert(tails.some(row => row.skillId === 11200201 && row.startMs === 220 && row.normalInputMode === 'tap'));
  assert(tails.some(row => row.skillId === 11200212 && row.startMs === 9000));
  assert(tails.some(row => row.type === 'switch' && row.actorCharacterId === first.actorCharacterId && row.startMs === 1020));
  assert(!tails.some(row => row.type === 'switch' && row.targetCharacterId === 101010));
  assert(!tails.some(row => row.skillId === 11200213));
  assert(tails.every(row => row.startMs % 20 === 0));
}

async function checkSearch(root, kind) {
  const kill = kind === 'kill';
  const draft = createCnSearchDraft({ windowMs: 15000, ...(kill ? { enemyHp: 15000 } : {}) });
  const objective = kill ? 'fastest-kill' : 'fixed-window-dps';
  // Two seed evaluations and one beam expansion cover the winning axis.
  // The full CLI runs exercise the refinement stage separately.
  const report = await withPool(root, draft, 2, pool => searchCnAxis({ draft, pool, budget: 3, objective }));
  assert.equal(report.best?.legal, true, JSON.stringify(report.failures));
  assert.equal(report.best.stage, 'beam');
  if (kill) {
    assert.equal(report.baseline.singleBarKill.killed, false);
    assert.equal(report.best.singleBarKill.killed, true);
  } else {
    assert(report.best.fixedWindowDps > report.baseline.fixedWindowDps * 1.25);
    const { start, end } = report.best.boundaryState;
    assert.equal(start.heroes.length, 3);
    assert(end.enemyToughness < start.enemyToughness);
    assert(end.heroes.some(row => row.sp < row.maxSp));
    assert(end.cooldowns.some(row => row.remainingMs > 0));
  }
  const imported = parseWorkbenchProjectFile(exportCnSearchWorkbenchProject(draft, report.best));
  assert.deepEqual(imported.teamSlots, draft.teamSlots);
  const { cnSearchClock, ...bestTransport } = imported.projectTransport;
  const { cnSearchClock: baselineClock, ...baselineTransport } =
    parseWorkbenchProjectFile(exportCnSearchWorkbenchProject(draft, report.baseline)).projectTransport;
  assert.deepEqual(bestTransport, baselineTransport);
  assert.equal(cnSearchClock.clockBasis, 'elapsed');
  assert.equal(baselineClock.source, 'predicted');
  assert.deepEqual(imported.actionDrafts, report.best.actions);
  const response = await workbenchRuntime(root)({ id: 'search-export', kind: 'cn-planning', bossScope: true,
    options: createCnSearchPlanningOptions(imported) });
  assert.equal(response.ok, true, response.error);
  assert.equal(response.report.damageCurve.total, report.best.totalDamage);
  assert.equal(response.report.fixedBossMetrics.singleBarKill.firstLethal?.timeMs ?? null, report.best.singleBarKill.killTimeMs);
  assert.equal(response.report.fixedBossMetrics.fixedWindowDps.windows.at(-1).dps, report.best.fixedWindowDps);
  assert.deepEqual({ totalDamage: report.best.totalDamage, killTimeMs: report.best.singleBarKill.killTimeMs },
    kill ? { totalDamage: 15000, killTimeMs: 13640 } : { totalDamage: 18726, killTimeMs: null });
}

function workbenchRuntime(root) {
  const load = createCnNodeSources(root);
  const runtime = createCnPlanningWorkerRuntime({
    loadCharacterSource: async id => (await load({ characterIds: [id], petIds: [] })).characters[0],
    loadPetSource: async id => (await load({ characterIds: [], petIds: [id] })).pets[0],
    loadLoadout: async () => (await load({ characterIds: [], petIds: [], needsLoadout: true })).loadout,
  });
  return runtime;
}

function cultivatedDraft(windowMs = 15000) {
  const draft = createCnSearchDraft({ windowMs });
  const pet = (petId, level, attrId, geneId) => ({ petId, petLevel: 33, signatureLevel: 1, initialSp: 100,
    petFavorabilityLevel: level, potentialLevelsByAttrId: { [attrId]: 4 }, geneSlots: [{ slot: 1, geneId, geneLevel: 0 }] });
  Object.assign(draft.projectTransport, {
    cnPlanningBaselinesByCharacter: { 112002: { heroFavorabilityLevel: 5 }, 101010: { heroFavorabilityLevel: 4 },
      109002: { heroFavorabilityLevel: 7 } },
    cnPlanningPetByCharacter: { 112002: pet(500399, 6, 1, 532091), 101010: pet(500185, 1, 1, 533076),
      109002: pet(500537, 8, 1, 533041) },
    cnHomeTotems: { levelsByBuildId: { 140010: 10 } },
    cnPetCodex: { mode: 'manual', claimedRewardIdsBySpeciesId: { 500537: [1337] } },
  });
  return draft;
}

async function checkCultivation(root) {
  // All three heroes and Kibos are loaded even in this short Workbench pass.
  // The full five-input axis is additionally exercised by the hot/cold test.
  const draft = cultivatedDraft(6000);
  const [best] = await withPool(root, draft, 1, pool => pool.evaluateBatch([draft.actionDrafts]));
  assert.equal(best.legal, true, best.issues.join('；'));
  assert.equal(best.boundaryState.start.kibos.length, 3);
  assert.equal(best.boundaryState.end.kibos.length, 3);
  const exported = exportCnSearchWorkbenchProject(draft, { ...best, actions: draft.actionDrafts });
  const imported = parseWorkbenchProjectFile(exported);
  const options = createCnSearchPlanningOptions(imported);
  assert.equal(options.baselinesByCharacter[101010].heroFavorabilityLevel, 4);
  assert.deepEqual(options.petDeployments.map(row => row.petFavorabilityLevel), [6, 1, 8]);
  assert.deepEqual(options.petDeployments[2].potentialLevelsByAttrId, { 1: 4 });
  assert.deepEqual(options.petDeployments[2].geneSlots, [{ slot: 1, geneId: 533041, geneLevel: 0 }]);
  assert.deepEqual(options.cnHomeTotems, draft.projectTransport.cnHomeTotems);
  assert.deepEqual(options.cnPetCodex, draft.projectTransport.cnPetCodex);
  const response = await workbenchRuntime(root)({ id: 'cultivated-export', kind: 'cn-planning', bossScope: true, options });
  assert.equal(response.ok, true, response.error);
  assert.equal(response.report.damageCurve.total, best.totalDamage);
  const { start, end } = best.boundaryState;
  const { enemy, resources } = response.report.timelineReview.runtimeStateCurves;
  const lastValue = (points, initial) => [...points].sort((a, b) =>
    a.timeMs - b.timeMs || a.runtimeSequenceIndex - b.runtimeSequenceIndex).at(-1)?.afterValue ?? initial;
  for (const opening of start.heroes) {
    const curve = resources.curvesByActor.find(row => row.actorId === opening.actorId);
    assert.equal(opening.sp, curve.stateMetric.initialValue);
    assert.equal(opening.maxSp, curve.stateMetric.maxValue);
    assert.equal(end.heroes.find(row => row.actorId === opening.actorId).sp, lastValue(curve.points, opening.sp));
  }
  for (const opening of start.kibos) {
    const instance = response.report.nativePets.instances.find(row => row.instanceId === opening.instanceId);
    assert.equal(opening.sp, instance.initialSp);
    assert.equal(opening.maxSp, instance.maxSp);
    assert.equal(end.kibos.find(row => row.instanceId === opening.instanceId).sp, instance.remainingSp);
  }
  assert.equal(start.activeActorId, response.report.teamSwitches.initialActorId);
  assert.equal(end.activeActorId, response.report.teamSwitches.foregroundWindows.at(-1).actorId);
  assert.equal(start.enemyHp, enemy.stateMetrics.hp.initialValue);
  assert.equal(start.enemyToughness, enemy.stateMetrics.toughness.initialValue);
  assert.equal(end.enemyHp, lastValue(enemy.points.filter(row => row.trackKey === 'enemyHpDamage'), start.enemyHp));
  assert.equal(end.enemyToughness, lastValue(enemy.points.filter(row => row.trackKey === 'enemyToughnessDamage'), start.enemyToughness));
}

async function checkPool(root) {
  const draft = createCnSearchDraft({ windowMs: 15000 });
  const invalid = createCnPlanningActionDraft({ id: 'wrong-foreground', characterId: 101010, skillId: 10101012, startMs: 0 });
  const axes = [[invalid], []];
  const parallel = await withPool(root, draft, 2, pool => pool.evaluateBatch(axes));
  await withPool(root, draft, 1, async pool => {
    const direct = await pool.evaluateBatch(axes);
    assert.deepEqual(withoutPerformance(direct), withoutPerformance(parallel));
    assert(direct[0].issues.some(issue => issue.includes('前台窗口')));
    assert.equal(direct[1].legal, true);
    assert.equal(direct[1].totalDamage, 0);
    const repeated = await pool.evaluateBatch([[]]);
    assert.equal(repeated[0].performance.cacheHit, true);
    assert.deepEqual(withoutPerformance(repeated), withoutPerformance([direct[1]]));
  });
}

function petCommand(draft) {
  const characterId = 112002;
  const { skillId } = getCnPetCommandAction(characterId, draft.cnPlanning.source.sourceSnapshotId);
  return createCnPlanningActionDraft({ id: 'opening-kibo', characterId, skillId, startMs: 0 });
}

async function checkSearchClockBasis(root) {
  const ultimate = createCnPlanningActionDraft({ id: 'basis-anise-r', characterId: 112002, skillId: 11200213, startMs: 20 });
  const axes = [[ultimate], [{ ...ultimate, id: 'basis-anise-r-later', startMs: 160 }], [ultimate]];
  const elapsedDraft = createCnSearchDraft({ windowMs: 6000 });
  const campaignDraft = { ...elapsedDraft, clockBasis: 'campaign', actionDrafts: [ultimate] };
  const evaluate = (draft, reuseStaticContext) => createCnSearchEvaluator({
    draft, startSources: createCnNodeSources(root), reuseStaticContext, cacheSize: 0,
  });
  const elapsed = await evaluate(elapsedDraft, true);
  const campaign = await evaluate(campaignDraft, true);
  const cold = await evaluate(campaignDraft, false);
  const campaignRows = axes.map(campaign);
  assert(campaignRows.every(row => row.legal), JSON.stringify(campaignRows.map(row => row.issues)));
  assert.deepEqual(withoutPerformance(campaignRows), withoutPerformance(axes.map(cold)));
  assert.deepEqual(withoutPerformance([campaignRows[0]]), withoutPerformance([campaignRows[2]]));
  const [basis] = campaignRows;
  const real = elapsed(axes[0]);
  assert.deepEqual(basis.metricsByBasis, real.metricsByBasis);
  assert.deepEqual(basis.boundaryState, real.boundaryState);
  assert.equal(basis.totalDamage, real.totalDamage);
  assert.equal(basis.scoreWindow.status, 'incomplete');
  assert.equal(real.scoreWindow.status, 'complete');
  const anise = basis.clockTrace.intervals.flatMap(row => row.refs).filter(row => row.skillId === 11200213);
  assert(anise.some(row => row.executionEntityId === 'actor-112002'), JSON.stringify(anise));
  assert(anise.some(row => row.executionEntityId?.includes(':independent:')), JSON.stringify(anise));
  assert(basis.clockTrace.intervals.every(row => row.evidence === 'nominal'));
  const pool = { evaluateBatch: async inputs => inputs.map(campaign) };
  const report = await searchCnAxis({ draft: campaignDraft, pool, budget: 2 });
  assert.equal(report.baseline.scoreStatus, 'incomplete');
  assert.equal(report.unranked.length, 1);
  assert.deepEqual(report.best.actions, []);
  const restored = parseWorkbenchProjectFile(exportCnSearchWorkbenchProject(campaignDraft, { ...basis, actions: axes[0] }));
  assert.equal(restored.projectTransport.cnSearchClock.clockBasis, 'campaign');
  assert.equal(restored.actionDrafts[0].startMs, ultimate.startMs);
  const response = await workbenchRuntime(root)({ id: 'clock-basis-report', kind: 'cn-planning', bossScope: true,
    options: createCnSearchPlanningOptions(restored) });
  assert.equal(response.ok, true, response.error);
  assert.deepEqual(response.report.clockTrace, basis.clockTrace);
  assert.deepEqual(response.report.metricsByBasis, basis.metricsByBasis);
}

async function checkHarvestClock(root) {
  const draft = createCnSearchDraft({ windowMs: 4800, ordinaryCritical: 0 });
  draft.projectTransport.cnPlanningPetByCharacter[112002] = { petId: 500537, petLevel: 33, initialSp: 100, signatureLevel: 1 };
  const actions = [petCommand(draft)];
  const [result] = await withPool(root, draft, 1, pool => pool.evaluateBatch([actions]));
  assert.equal(result.legal, true, result.issues.join('；'));
  const report = await workbenchRuntime(root)({ id: 'harvest-clock', kind: 'cn-planning', bossScope: true,
    options: createCnSearchPlanningOptions(draft, actions) });
  assert.equal(report.ok, true, report.error);
  const receipt = report.report.nativePets.receipts.find(row => row.kind === 'native-pet-skill-start' && row.slot === 206);
  assert.equal(receipt?.controlId, 50053701);
  const world = report.report.worldTimeScale.sources.find(row => row.executionEntityId === receipt.nativePetInstanceId);
  assert.equal(world?.skillId, receipt.skillId);
  const span = result.clockTrace.intervals.find(row => row.refs.some(ref => ref.castId === receipt.nativePetCastId));
  assert.equal(span?.startElapsedMs, world.startMs);
  assert(span.endElapsedMs > span.startElapsedMs);
  assert.deepEqual(report.report.clockTrace, result.clockTrace);
}

async function checkCustomClockWindow(root) {
  const draft = createCnSearchDraft({ windowMs: 4500, clockBasis: 'campaign', extendCampaignWindow: true });
  const search = await withPool(root, draft, 1, pool => searchCnAxis({ draft, pool, budget: 6 }));
  assert.deepEqual(search.best?.scoreWindow, { durationMs: 4500, elapsedCutoffMs: 5500, hpDamage: 4287,
    dps: 4287 / 4.5, status: 'complete' });
  const exported = JSON.parse(exportCnSearchWorkbenchProject(draft, search.best));
  // Existing exports stored the window only in cnSearchClock.
  delete exported.projectTransport.cnPlanningReferenceBaseline.requestedClockWindowMs;
  const restored = parseWorkbenchProjectFile(exported);
  assert.equal(restored.durationMs, 9500);
  assert.deepEqual(restored.actionDrafts.map(row => row.startMs), search.best.actions.map(row => row.startMs));
  const runtime = workbenchRuntime(root);
  function run(project) {
    // Workbench builds its own planning DTO from the imported baseline. No
    // search adapter or exported ClockTrace is passed to this worker.
    const { teamSlots, projectTransport: transport } = project;
    const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, ...transport.cnPlanningReferenceBaseline };
    const baselinesByCharacter = Object.fromEntries(teamSlots.filter(row => row.characterId != null).map(({ characterId }, index) => [
      characterId, index === 0 ? baseline : { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: baseline.nativePanel,
        initialEnergy: baseline.initialEnergy, characterLevel: baseline.characterLevel, ordinaryCritical: baseline.ordinaryCritical },
    ]));
    const placement = { planning: project.cnPlanning, actions: project.actionDrafts, teamSlots };
    const plan = normalizeCnPlanningSwitchPlan(transport.cnPlayerSwitchPlan, placement);
    const switches = inspectCnPlanningSwitchPlan({ ...placement, plan });
    return runtime({ id: 'custom-clock-window', kind: 'cn-planning', bossScope: true, options: { ...placement,
      baseline, baselinesByCharacter, observationMs: project.durationMs,
      initialActorId: switches.initialActorId, playerSwitches: switches.playerSwitches,
      petDeployments: collectCnPetDeployments(teamSlots, transport.cnPlanningPetByCharacter),
    } });
  }
  const imported = await run(restored);
  assert.equal(imported.ok, true, imported.error);
  assert.equal(imported.report.observationEndMs, 9500);
  const window = (result, basis) => result.metricsByBasis[basis].windows.find(row => row.durationMs === 4500);
  for (const basis of ['elapsed', 'campaign']) assert.deepEqual(window(imported.report, basis), window(search.best, basis));
  assert.deepEqual(imported.report.clockTrace, search.best.clockTrace);
  const edited = { ...restored, actionDrafts: [
    createCnPlanningActionDraft({ id: 'edited-no-pause', characterId: 112002, skillId: 11200210, startMs: 600 }),
  ] };
  const recalculated = await run(edited);
  assert.equal(recalculated.ok, true, recalculated.error);
  assert.equal(recalculated.report.observationEndMs, 9500);
  assert.deepEqual(recalculated.report.clockTrace.intervals, []);
  assert.equal(window(recalculated.report, 'campaign').elapsedCutoffMs, 4500);
  assert.deepEqual(window(recalculated.report, 'campaign'), window(recalculated.report, 'elapsed'));
  assert.notEqual(window(recalculated.report, 'campaign').hpDamage, window(imported.report, 'campaign').hpDamage);
}

async function checkSeedActions(root) {
  const draft = createCnSearchDraft({ windowMs: 15000 });
  draft.projectTransport.cnPlanningPetByCharacter[112002] = { petId: 500399, petLevel: 33, initialSp: 100, signatureLevel: 1 };
  const firstSwitch = { ...draft.actionDrafts.find(row => row.type === 'switch'), startMs: 0 };
  const validPet = petCommand(draft);
  const invalidPet = { ...validPet, timingSourceIdentity: 'wrong' };
  const invalidSwitch = { ...firstSwitch, timingSource: 'wrong' };
  const wrongOwner = { ...firstSwitch, actorCharacterId: 109002 };
  const seedAxes = [[invalidSwitch], [invalidPet], [wrongOwner], [validPet]];
  const report = await withPool(root, draft, 2, pool => searchCnAxis({ draft, pool, budget: 8, seedAxes,
    guidance: { skillWeights: { [validPet.skillId]: 1 } }, topN: 8 }));
  const incorrect = report.failures.filter(candidate => candidate.stage === 'seed');
  assert.equal(incorrect.length, 3);
  assert(incorrect.find(row => row.actions[0].timingSource === 'wrong').issues.some(issue => issue.includes('来源不匹配')));
  assert(incorrect.find(row => row.actions[0].timingSourceIdentity === 'wrong').issues.some(issue => issue.includes('来源不匹配')));
  assert(incorrect.find(row => row.actions[0].actorCharacterId === 109002).issues.some(issue => issue.includes('实际切换不匹配')));
  assert(report.top.some(row => row.actions.length === 1 && row.actions[0].id === validPet.id));
  for (const candidate of report.top) {
    const project = parseWorkbenchProjectFile(exportCnSearchWorkbenchProject(draft, candidate));
    assert.deepEqual(validateCnPlanningActions(project.cnPlanning, project.actionDrafts, project.teamSlots), []);
  }
}

async function checkOpeningCooldown(root) {
  const draft = createCnSearchDraft({ windowMs: 100 });
  Object.assign(draft.projectTransport.cnPlanningPetByCharacter, {
    112002: { petId: 500399, petLevel: 33, initialSp: 100, signatureLevel: 1 },
    101010: { petId: 500185, petLevel: 33, initialSp: 60, signatureLevel: 1 },
    109002: { petId: 500082, petLevel: 33, initialSp: 100, signatureLevel: 1 },
  });
  const command = petCommand(draft);
  const [idle, used] = await withPool(root, draft, 1, pool => pool.evaluateBatch([[], [command]]));
  assert.equal(idle.legal, true, idle.issues.join('；'));
  assert.equal(used.legal, true, used.issues.join('；'));
  const starting = idle.boundaryState.start;
  const ending = idle.boundaryState.end;
  const cooldown = boundary => boundary.cooldowns.find(row => row.skillId === 507043 && row.slot === 1);
  assert.equal(cooldown(starting).remainingMs, 8000);
  assert.equal(cooldown(ending).remainingMs, 7900);
  assert.deepEqual(starting, used.boundaryState.start);
  assert(used.boundaryState.end.cooldowns.some(row => row.actorId === 'actor-112002' && row.slot === 206));
  assert(!starting.cooldowns.some(row => row.slot === 206));
  assert.deepEqual(starting.heroes.map(row => row.sp), [100, 100, 100]);
  assert.deepEqual(starting.kibos.map(row => row.sp), [100, 60, 100]);
  assert.equal(starting.activeActorId, 'actor-112002');
  assert.equal(starting.enemyHp, 100000);
  assert.equal(starting.enemyToughness, 10000);
}

async function checkSeedIdentity(root) {
  const draft = createCnSearchDraft({ windowMs: 15000 });
  const good = draft.actionDrafts;
  const duplicate = index => good.map((action, position) => position === index ? { ...action, id: good[0].id } : action);
  const bad = duplicate(2);
  const mixed = duplicate(1);
  const paddedDuplicate = mixed.map((action, index) => index === 1 ? { ...action, id: ` ${action.id} ` } : action);
  const switchId = good.find(action => action.type === 'switch').id;
  const derived = good.map((action, index) => index === 0 ? { ...action, id: ` ${switchId}:enter ` } : action);
  const paddedGood = good.map(action => ({ ...action, id: ` ${action.id} ` }));
  draft.actionDrafts = [];
  await withPool(root, draft, 1, async pool => {
    const [badResult, mixedResult, missingId, goodResult, padded, collision, normalized] =
      await pool.evaluateBatch([bad, mixed, [{ ...good[0], id: '' }], good, paddedDuplicate, derived, paddedGood]);
    for (const result of [badResult, mixedResult, padded]) {
      assert.equal(result.legal, false);
      assert.match(result.issues[0], /动作 ID 重复/);
    }
    assert.equal(missingId.legal, false);
    assert.match(missingId.issues[0], /非空字符串 ID/);
    assert.equal(goodResult.legal, true, goodResult.issues.join('；'));
    assert.equal(goodResult.totalDamage, 10692);
    assert.deepEqual(withoutPerformance([normalized]), withoutPerformance([goodResult]));
    assert.match(collision.issues[0], /切人派生冲突/);
    assert.throws(() => exportCnSearchWorkbenchProject(draft, { legal: true, actions: paddedDuplicate }), /动作 ID 重复/);
    const report = await searchCnAxis({ draft, pool, budget: 3, seedAxes: [derived, paddedGood] });
    assert.deepEqual(report.best.actions, good);
    assert.equal(report.best.totalDamage, 10692);
    assert.equal(report.failures.length, 1);
    const restored = parseWorkbenchProjectFile(exportCnSearchWorkbenchProject(draft, report.best));
    assert.deepEqual(restored.actionDrafts, good);
    const relabelled = good.map(action => ({ ...action, id: `relabelled-${action.id}` }));
    const deduplicated = await searchCnAxis({ draft, pool, budget: 3, seedAxes: [good, relabelled] });
    assert.equal(deduplicated.evaluations.filter(row => row.stage === 'seed').length, 2);
    assert.deepEqual(deduplicated.best.actions, good);
  });
}

async function checkStaticContext(root) {
  const draft = cultivatedDraft();
  draft.projectTransport.cnPlanningReferenceBaseline.maxHp = 5000;
  const [opening, ...tail] = draft.actionDrafts;
  const axes = [[opening], [], [opening, ...tail], [opening]];
  const options = { draft, cacheSize: 0, startSources: createCnNodeSources(root) };
  const hot = await createCnSearchEvaluator(options);
  const cold = await createCnSearchEvaluator({ ...options, reuseStaticContext: false });
  const reused = axes.map(hot);
  const uncached = axes.map(cold);
  assert(reused.every(row => row.legal), JSON.stringify(reused.map(row => row.issues)));
  assert(reused.some(row => row.singleBarKill.killTimeMs != null), 'parity must include a real lethal cursor');
  assert.deepEqual(withoutPerformance(reused), withoutPerformance(uncached));
  assert.deepEqual(withoutPerformance([reused[0]]), withoutPerformance([reused[3]]));
  assert.deepEqual(reused.map(row => row.performance.staticContextHit), [false, true, true, true]);
  assert(uncached.every(row => !row.performance.staticContextHit));
}

async function checkCycle(root) {
  const cycle = { cycleMs: 15000, cycles: 3 };
  const draft = createCnSearchDraft({ cycle });
  const ultimate = createCnPlanningActionDraft({ id: 'sp-overdraw', characterId: 112002, skillId: 11200213, startMs: 20 });
  const singleDraft = createCnSearchDraft({ windowMs: cycle.cycleMs });
  const [opening] = await withPool(root, singleDraft, 1, pool => pool.evaluateBatch([[ultimate]]));
  assert.equal(opening.legal, true, opening.issues.join('；'));
  assert(opening.totalDamage > 0);
  const search = pool => searchCnAxis({ draft, pool, objective: 'steady-state-cyclic-dps', budget: 8, seedAxes: [[ultimate]] });
  const result = await withPool(root, draft, 2, search);
  assert(result.failures.some(row => row.actions[0]?.id === ultimate.id &&
    row.issues.some(issue => /SP .*cycle:2:sp-overdraw/.test(issue))), JSON.stringify(result.failures.map(row => row.issues)));
  const direct = await withPool(root, draft, 1, search);
  assert.deepEqual(result.top, direct.top);
  const { best } = result;
  assert.equal(best?.legal, true);
  assert.equal(best.cycleClosure.resourcesClosed, true);
  assert.equal(best.cycleClosure.status, 'finite-window');
  assert.equal(best.cycleClosure.measureCycle, 3);
  assert(best.cycleClosure.measuredCycleDps > 0);
  assert.equal(best.cycleClosure.steadyStateDps, null);
  assert.deepEqual(best.cycleClosure.spDeltaByActor, { 'actor-112002': 0, 'actor-101010': 0, 'actor-109002': 0 });
  await checkCycleWorkbench(root, draft, best, best.actions);
}

async function checkCycleWorkbench(root, draft, result, actions) {
  const { cycleMs, cycles, measureCycle } = draft.searchCycle;
  const imported = parseWorkbenchProjectFile(exportCnSearchWorkbenchProject(draft, { ...result, actions }));
  assert.equal(imported.durationMs, cycleMs * cycles);
  assert.equal(imported.actionDrafts.length, actions.length * cycles);
  assert.equal(new Set(imported.actionDrafts.map(row => row.id)).size, imported.actionDrafts.length);
  assert.deepEqual(validateCnPlanningActions(imported.cnPlanning, imported.actionDrafts, imported.teamSlots), []);
  const response = await workbenchRuntime(root)({ id: 'cycle-export', kind: 'cn-planning', bossScope: true,
    options: createCnSearchPlanningOptions(imported) });
  assert.equal(response.ok, true, response.error);
  assert.equal(response.report.damageCurve.total, result.totalDamage);
  const fixed = response.report.fixedBossMetrics.fixedWindowDps.windows.at(-1);
  assert.equal(fixed.hpDamage, result.fixedWindowDamage);
  assert.equal(fixed.dps, result.fixedWindowDps);
  assert.equal(response.report.fixedBossMetrics.singleBarKill.firstLethal?.timeMs ?? null, result.singleBarKill.killTimeMs);
  const actual = Array(cycles).fill(0);
  for (const row of response.report.snapshots) if (row.trackKey === 'enemyHpDamage' && row.timeMs >= 0 && row.timeMs < imported.durationMs)
    actual[Math.floor(row.timeMs / cycleMs)] += row.before.enemyHp.currentValue - row.after.enemyHp.currentValue;
  assert.deepEqual(actual, result.cycleClosure.cycleDamages);
  assert.equal(actual[measureCycle - 1], result.cycleClosure.measuredCycleDamage);
  return response.report;
}

const cycleHeavy = startMs => createCnPlanningActionDraft({
  id: `cycle-heavy-${startMs}`, characterId: 112002, skillId: 11200210, startMs,
});

async function checkCycleWarmup(root, cycles, measureCycle) {
  const draft = createCnSearchDraft({ cycle: { cycleMs: 15000, cycles, measureCycle } });
  Object.assign(draft.projectTransport.cnPlanningReferenceBaseline, { targetToughness: 1, targetShieldValue: 119 });
  const actions = [cycleHeavy(0), cycleHeavy(1100)];
  const [result] = await withPool(root, draft, 1, pool => pool.evaluateBatch([actions]));
  assert.equal(result.legal, true, result.issues.join('；'));
  const closure = result.cycleClosure;
  assert.equal(closure.resourcesClosed, true);
  assert.equal(result.totalDamage, cycles === 3 ? 2923 : 1909);
  assert.deepEqual(closure.cycleDamages, cycles === 3 ? [895, 1014, 1014] : [895, 1014]);
  assert.deepEqual(closure.stableCycleRange, cycles === 3 ? { startCycle: 2, endCycle: 3 } : null);
  assert.equal(closure.measuredCycleDamage, measureCycle === 1 ? 895 : 1014);
  const measuredInStableTail = cycles === 3 && measureCycle !== 1;
  assert.equal(closure.closed, measuredInStableTail);
  assert.equal(closure.steadyStateDamage, measuredInStableTail ? 1014 : null);
  assert.equal(closure.steadyStateDps, measuredInStableTail ? 67.6 : null);
  if (measureCycle === 1) {
    assert.equal(closure.status, 'finite-window');
    assert(closure.reasons.some(reason => reason.includes('计分轮不在')));
  }
  if (cycles === 2) assert.equal(closure.status, 'unclosed');
  const report = await checkCycleWorkbench(root, draft, result, actions);
  const shieldHit = report.enemyShields.history.find(row =>
    row.before.some(shield => shield.remaining === 119) && row.after.every(shield => shield.remaining === 0));
  assert.equal(shieldHit?.timeMs, 700);
  assert.equal(shieldHit.requestedDamage - shieldHit.remainingDamage, 119);
  assert(report.enemyShields.history.filter(row => row.timeMs > 700)
    .every(row => row.after.every(shield => shield.remaining === 0)));
  assert(report.enemyShields.finalState.every(shield => shield.remaining === 0));
  for (let round = 0; round < cycles; round++) {
    const startMs = round * draft.searchCycle.cycleMs;
    const phaseTimes = report.targetWeakBreak.transitions.map(row => row.timeMs - startMs)
      .filter(time => time >= 0 && time < draft.searchCycle.cycleMs);
    assert.deepEqual(phaseTimes, [700, 11700, 12720]);
  }
}

function checkCycleBoundaryDrift() {
  const cycle = { cycleMs: 15000, cycles: 3, measureCycle: 3 };
  const boundary = {
    activeActorId: 'hero', switchCooldownMs: 0, cooldowns: [], kibos: [],
    enemyToughness: 1, weakBreakState: 'none', weakBreakElapsedMs: null, enemyShields: [], enemyHp: 100,
  };
  const result = projectCnSearchCycle({ cycle, snapshots: [], issues: [], terminalEnemyHp: 100, weakBreakTransitions: [],
    boundaryAt: time => ({ ...boundary, heroes: [{ actorId: 'hero', sp: time < 30000 ? 90 : 100 }] }),
  });
  assert.equal(result.resourcesClosed, true);
  assert.deepEqual(result.cycleDamages, [0, 0, 0]);
  assert.equal(result.stableCycleRange, null);
  assert.equal(result.steadyStateDps, null);
}

async function checkCycleTerminalKill(root) {
  const draft = createCnSearchDraft({ enemyHp: 714, cycle: { cycleMs: 15000, cycles: 2 } });
  const actions = [cycleHeavy(13860)];
  const [result] = await withPool(root, draft, 1, pool => pool.evaluateBatch([actions]));
  assert.equal(result.legal, true, result.issues.join('；'));
  assert.equal(result.totalDamage, 714);
  assert.equal(result.fixedWindowDamage, 595);
  assert.equal(result.singleBarKill.killTimeMs, 30000);
  assert.equal(result.cycleClosure.closed, false);
  assert.equal(result.cycleClosure.resourcesClosed, true);
  assert.equal(result.cycleClosure.status, 'unclosed');
  assert.equal(result.cycleClosure.target.terminalEnemyHp, 0);
  assert.equal(result.cycleClosure.target.endingHpBeforeInputs, 119);
  assert(result.cycleClosure.reasons.some(reason => reason.includes('终帧')));
  assert.deepEqual(result.cycleClosure.cycleDamages, [238, 357]);
  await checkCycleWorkbench(root, draft, result, actions);
}

async function checkCycleTarget(root, toughness, cycles = 3) {
  const draft = createCnSearchDraft({ cycle: { cycleMs: 15000, cycles } });
  draft.projectTransport.cnPlanningReferenceBaseline.targetToughness = toughness;
  const actions = [cycleHeavy(0), cycleHeavy(1100)];
  let result;
  if (toughness === 1000) {
    draft.actionDrafts = actions;
    const search = await withPool(root, draft, 1, pool => searchCnAxis({
      draft, pool, objective: 'steady-state-cyclic-dps', budget: 3, seedAxes: [actions.slice(0, 1)],
    }));
    result = search.baseline;
    assert.equal(search.best.cycleClosure.status, 'finite-window');
    assert(search.best.cycleClosure.measuredCycleDps < result.cycleClosure.measuredCycleDps);
  } else {
    [result] = await withPool(root, draft, 1, pool => pool.evaluateBatch([actions]));
  }
  assert.equal(result.legal, true, result.issues.join('；'));
  const closure = result.cycleClosure;
  assert.equal(closure.closed, false);
  assert.equal(closure.resourcesClosed, true);
  assert.equal(closure.steadyStateDps, null);
  const report = await checkCycleWorkbench(root, draft, result, actions);
  if (toughness === 1250 && cycles === 3) {
    assert.deepEqual(closure.cycleDamages, [714, 714, 714]);
    assert.equal(closure.status, 'finite-window');
    assert.deepEqual([closure.target.openingToughness, closure.target.endingToughness], [434, 26]);
    assert(closure.reasons.some(reason => reason.includes('韧性')));
  } else {
    assert.deepEqual(closure.cycleDamages, cycles === 3 ? [714, 714, 894] : [714, 714, 714, 1014]);
    assert.equal(closure.status, 'unclosed');
    assert(closure.reasons.some(reason => reason.includes('失衡')));
    assert(report.targetWeakBreak.transitions.some(row => row.to === 'breaking'));
  }
}

async function checkCycleSwitchSearch(root) {
  const draft = createCnSearchDraft({ cycle: { cycleMs: 15000 } });
  const result = await withPool(root, draft, 2, pool => searchCnAxis({
    draft, pool, objective: 'steady-state-cyclic-dps', budget: 20, topN: 20,
  }));
  const switched = result.top.find(row => row.stage === 'beam' && row.actions.some((action, index, actions) =>
    action.type === 'skill' && actions.slice(0, index).findLast(previous => previous.type === 'switch')?.targetCharacterId === action.actorCharacterId));
  assert(switched, JSON.stringify(result.failures.map(row => ({ actions: row.actions.map(action => action.id), issues: row.issues }))));
  assert.equal(switched.cycleClosure.cycleDamages.length, 3);
  assert(switched.cycleClosure.cycleDamages.every(damage => damage > 0));
}

async function evaluatePetCooldowns(root, durationMs, petId, command) {
  const draft = createCnSearchDraft({ windowMs: durationMs, ordinaryCritical: 0 });
  draft.projectTransport.cnPlanningPetByCharacter[112002] = { petId, petLevel: 33, initialSp: 100, signatureLevel: 1 };
  draft.actionDrafts = command ? [petCommand(draft)] : [];
  const [result] = await withPool(root, draft, 1, pool => pool.evaluateBatch([draft.actionDrafts]));
  assert.equal(result.legal, true, result.issues.join('；'));
  const response = await workbenchRuntime(root)({ id: `pet-boundary-${petId}`, kind: 'cn-planning', bossScope: true,
    options: createCnSearchPlanningOptions(draft) });
  assert.equal(response.ok, true, response.error);
  const receipts = response.report.nativePets.receipts.filter(row => row.kind === 'native-pet-skill-start');
  const cooldowns = result.boundaryState.end.cooldowns;
  assert(!result.boundaryState.start.cooldowns.some(row => row.kind));
  return { receipts, cooldowns };
}

const petOwner = petId => ({ ownerKind: 'kibo', ownerId: `pet:actor-112002:${petId}`, actorId: 'actor-112002' });

async function checkPetSignatureCooldown(root) {
  const { receipts: signature, cooldowns } = await evaluatePetCooldowns(root, 100, 500399, true);
  assert(signature.some(row => row.slot === 205 && row.controlId === 50039902 && row.timeMs === 0));
  assert(signature.some(row => row.slot === 206 && row.timeMs === 80));
  assert.deepEqual(cooldowns.filter(row => row.kind), [
    { ...petOwner(500399), kind: 'gcd', remainingMs: 5900 },
  ]);
  assert.equal(cooldowns.find(row => row.slot === 206).remainingMs, 23980);
}

async function checkPetGroupCooldowns(root) {
  const { receipts: ordinary, cooldowns } = await evaluatePetCooldowns(root, 500, 500185, false);
  assert(ordinary.some(row => row.nativePetAi && row.skillId === 504033 && row.timeMs === 0));
  assert.deepEqual(cooldowns.filter(row => row.kind), [
    { ...petOwner(500185), kind: 'gcd', remainingMs: 1500 },
    { ...petOwner(500185), kind: 'self-group', groupId: 4, remainingMs: 25500 },
    { ownerKind: 'battle', kind: 'public-group', groupId: 1, remainingMs: 1500 },
  ]);
  assert.equal(cooldowns.find(row => row.skillId === 504033 && row.slot === 1).remainingMs, 25500);
}

async function checkSeedCritical(root) {
  const draft = createCnSearchDraft({ windowMs: 15000 });
  const { ordinaryCritical, ...baseline } = draft.projectTransport.cnPlanningReferenceBaseline;
  assert.equal(ordinaryCritical, 2);
  const makeSeed = nextBaseline => serializeWorkbenchProjectFile({ ...draft, actionDrafts: [draft.actionDrafts[0]],
    projectTransport: { ...draft.projectTransport, cnPlanningReferenceBaseline: nextBaseline } });
  const seed = makeSeed(baseline);
  const imported = parseWorkbenchProjectFile(seed);
  assert.equal(imported.projectTransport.cnPlanningReferenceBaseline.ordinaryCritical, undefined);
  assert.equal(imported.scenarioWorkspace.scenarios[0].draft.projectTransport.cnPlanningReferenceBaseline.ordinaryCritical, undefined);
  const legacy = createCnSearchDraft({ seedProject: seed });
  assert.equal(legacy.projectTransport.cnPlanningReferenceBaseline.ordinaryCritical, 0);
  for (const mode of [0, 1, 2]) {
    const explicit = createCnSearchDraft({ seedProject: makeSeed({ ...baseline, ordinaryCritical: mode }) });
    assert.equal(createCnSearchPlanningOptions(explicit).baseline.ordinaryCritical, mode);
  }
  const override = createCnSearchDraft({ seedProject: seed, ordinaryCritical: 2 });
  const runtime = workbenchRuntime(root);
  const response = await runtime({ id: 'legacy-crit', kind: 'cn-planning', bossScope: true, options: createCnSearchPlanningOptions(imported) });
  assert.equal(response.ok, true, response.error);
  const [recalculated] = await withPool(root, legacy, 1, pool => pool.evaluateBatch([legacy.actionDrafts]));
  const [expected] = await withPool(root, override, 1, pool => pool.evaluateBatch([override.actionDrafts]));
  assert.equal(recalculated.legal, true, recalculated.issues.join('；'));
  assert.equal(expected.legal, true, expected.issues.join('；'));
  assert.equal(recalculated.totalDamage, response.report.damageCurve.total);
  assert.equal(recalculated.totalDamage, 724);
  assert.equal(expected.totalDamage, 743);
}

async function checkPoolFailure() {
  const ports = () => process.getActiveResourcesInfo().filter(resource => resource === 'MessagePort').length;
  const before = ports();
  const signals = new Int32Array(new SharedArrayBuffer(8));
  const source = `
    import { parentPort, workerData } from 'node:worker_threads';
    const order = Atomics.add(workerData, 0, 1);
    if (order === 0) {
      if (Atomics.wait(workerData, 1, 0, 5000) === 'timed-out') throw new Error('no active sibling job');
      throw new Error('fixture startup failure');
    }
    parentPort.on('message', () => {
      Atomics.store(workerData, 1, 1);
      Atomics.notify(workerData, 1);
    });`;
  const workerUrl = new URL(`data:text/javascript,${encodeURIComponent(source)}`);
  const pool = createCnSearchWorkerPool({ concurrency: 2, workerUrl, workerData: signals });
  try {
    const activeAndQueued = pool.evaluateBatch([[], [], []]);
    const queued = pool.evaluateBatch([[]]);
    await Promise.all([activeAndQueued, queued].map(batch => assert.rejects(batch, /fixture startup failure/)));
    assert.equal(Atomics.load(signals, 1), 1);
    await assert.rejects(pool.evaluateBatch([[]]), /fixture startup failure/);
    const deadline = Date.now() + 4000;
    while (ports() > before && Date.now() < deadline) await delay(15);
    assert.equal(ports(), before, 'fatal failure must release both message ports before close()');
    const firstClose = pool.close();
    assert.equal(pool.close(), firstClose);
    await firstClose;
    await pool.close();
  } finally { await pool.close(); }
}

if (isMainThread) {
  const [root, test] = process.argv.slice(2);
  if (test === 'generator') checkGenerator(createCnSearchDraft({ windowMs: 15000 }));
  else if (test === 'pool') await checkPool(root);
  else if (test === 'cultivation') await checkCultivation(root);
  else if (test === 'seed-actions') await checkSeedActions(root);
  else if (test === 'opening-cooldown') await checkOpeningCooldown(root);
  else if (test === 'seed-identity') await checkSeedIdentity(root);
  else if (test === 'static-context') await checkStaticContext(root);
  else if (test === 'cycle') await checkCycle(root);
  else if (test === 'cycle-warmup-tail') await checkCycleWarmup(root, 3, 3);
  else if (test === 'cycle-warmup-score') await checkCycleWarmup(root, 3, 1);
  else if (test === 'cycle-warmup-short') await checkCycleWarmup(root, 2, 2);
  else if (test === 'cycle-boundary-drift') checkCycleBoundaryDrift();
  else if (test === 'cycle-terminal-kill') await checkCycleTerminalKill(root);
  else if (test === 'cycle-break') await checkCycleTarget(root, 1000);
  else if (test === 'cycle-toughness') await checkCycleTarget(root, 1250);
  else if (test === 'cycle-later-break') await checkCycleTarget(root, 1250, 4);
  else if (test === 'cycle-switch-search') await checkCycleSwitchSearch(root);
  else if (test === 'clock-basis') await checkSearchClockBasis(root);
  else if (test === 'harvest-clock') await checkHarvestClock(root);
  else if (test === 'custom-clock-window') await checkCustomClockWindow(root);
  else if (test === 'pet-signature-cooldown') await checkPetSignatureCooldown(root);
  else if (test === 'pet-group-cooldowns') await checkPetGroupCooldowns(root);
  else if (test === 'seed-critical') await checkSeedCritical(root);
  else if (test === 'pool-failure') await checkPoolFailure();
  else await checkSearch(root, test);
}
