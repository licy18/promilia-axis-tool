import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { createServer } from 'vite';

const [output, ...arguments_] = process.argv.slice(2);
const fullOnly = arguments_.includes('--full-only');
const fitWindows = arguments_.includes('--fit-small-windows');
const fitLimitMs = Number(arguments_.find(arg => arg.startsWith('--fit-limit-ms='))?.slice(15) ?? 60);
const traceTiming = arguments_.includes('--trace-timing');
const diagnoseSegments = arguments_.includes('--diagnose-segments');
const maxSegments = Number(arguments_.find(arg => arg.startsWith('--max-segments='))?.slice(15) ?? 6);
const limit = Number(arguments_.find(arg => arg.startsWith('--max-inputs='))?.slice(13) ?? Infinity);
const throughMs = Number(arguments_.find(arg => arg.startsWith('--through-ms='))?.slice(13) ?? 0);
const isolatedFreezeId = Number(arguments_.find(arg => arg.startsWith('--control-no-self-freeze='))?.slice(25) ?? 0);
const priorReceiptPath = arguments_.find(arg => arg.startsWith('--reuse-adjustments='))?.slice('--reuse-adjustments='.length);
const priorReceipt = priorReceiptPath ? JSON.parse(readFileSync(priorReceiptPath, 'utf8')) : null;
const files = arguments_.filter(arg => !arg.startsWith('--'));
if (!output || !files.length) throw new Error('请传入输出路径和待核对的分路战报');
const vite = await createServer({
  mode: 'cn-boss-public-beta', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null, ws: false },
});

function openingResource(log, unitId, beforeMs) {
  return log.events.find(row => row.type === 'hp-state' && row.targetId === unitId &&
    row.axisMs <= beforeMs && Number.isSafeInteger(row.spAfter));
}

function targetPreset(round, target) {
  return { enemyId: target.enemyId, packId: target.packId, level: target.level,
    abyssRoomId: round.room.roomId, spawnObjectId: target.spawnObjectId };
}

function damageSummary(events, target, endMs, startMs = 0) {
  const hits = events.filter(row => row.type === 'damage' && row.targetId === target.unitId &&
    row.axisMs >= startMs && row.axisMs < endMs && row.hpDamage > 0);
  return { count: hits.length, hpDamage: hits.reduce((sum, row) => sum + row.hpDamage, 0) };
}

function classifyAxisRejection({ error, rejectedAction, rejectedBlock, priorOutcome }) {
  const message = String(error ?? '');
  const windowMatch = /^(\d+)ms的(.+?)输入未经过来源许可窗口(?:；下个已观测许可时点为(\d+)ms)?/.exec(message);
  const simultaneousMatch = /^(\d+)ms 的输入与自动派生技能 (\d+) 同帧/.exec(message);
  const gaps = rejectedBlock?.observationEvidence?.evidenceGaps ?? [];
  const provKind = rejectedBlock?.provenance?.kind ?? null;
  const isMisclassified = Boolean(
    simultaneousMatch ||
    ['auto-follow-up', 'element-triggered-cast', 'system-or-ai-cast', 'charging-release',
      'charging-release-unpaired', 'pet-cast', 'hero-summon-cast', 'player-dodge-observed'].includes(provKind),
  );
  let category = 'scenario-evidence-gap';
  let subReason = 'unclassified-scenario-or-source-gap';
  if (isMisclassified) {
    category = 'auto-derivation-misclassification';
    subReason = simultaneousMatch ? 'same-frame-derived-collision' : `derived-provenance:${provKind}`;
  } else if (windowMatch) {
    category = 'permission-or-freeze-window-diff';
    subReason = 'input-outside-source-permission-window';
  } else if (/切人|换人|主控|离场|输入(?:被)?屏蔽|受到来源输入屏蔽限制|InputIgnore|动作尚未结束|重叠|nonoverlapping/i.test(message)) {
    category = 'permission-or-freeze-window-diff';
    subReason = 'action-lock-switch-or-freeze-window-overlap';
  } else if (/未命中|碰撞|接触|target.*contact|after-damage|weakBreak/i.test(message)) {
    category = 'contact-admission-diff';
    subReason = 'target-contact-admission-mismatch';
  } else if (/能量|sp|冷却|cd|资源|缺少|未绑定|未实现|等级|星赋/i.test(message) || gaps.includes('missing-parent-cast-for-connect-source')) {
    category = 'scenario-evidence-gap';
    subReason = 'resource-cultivation-or-log-evidence-gap';
  }
  const inputMs = windowMatch ? Number(windowMatch[1]) : simultaneousMatch ? Number(simultaneousMatch[1]) : (rejectedAction?.startMs ?? null);
  const expectedPermittedMs = windowMatch?.[3] ? Number(windowMatch[3]) : null;
  const timingDeltaMs = inputMs != null && expectedPermittedMs != null ? expectedPermittedMs - inputMs : null;
  const priorTiming = priorOutcome?.timing;
  const priorFreezes = priorTiming?.freeze ?? [];
  const antecedingLifecycles = (priorTiming?.actions ?? []).slice(-3).map(a => {
    const life = priorTiming.mainSkillLifecycles?.find(l => l.actionId === a.id) ??
      priorOutcome?.casts?.find(c => c.actionId === a.id);
    return { actionId: a.id, skillId: a.skillId, startMs: a.startMs, stopMs: life?.stopMs ?? life?.stoppedAtMs ?? null };
  });
  return {
    category,
    subReason,
    error: message,
    inputMs,
    expectedPermittedMs,
    timingDeltaMs,
    rejectedAction: rejectedAction ? {
      id: rejectedAction.id,
      type: rejectedAction.type,
      actor: rejectedAction.actorCharacterId,
      skill: rejectedAction.skillId,
      rawStartMs: rejectedBlock?.rawStartMs ?? rejectedAction.recoveredInputTiming?.originalStartMs ?? rejectedAction.startMs,
      snappedStartMs: rejectedBlock?.snappedStartMs ?? rejectedAction.recoveredInputTiming?.snappedMs ?? rejectedAction.startMs,
      alignedStartMs: rejectedAction.startMs,
      chargeDurationMs: rejectedAction.chargeDurationMs ?? null,
      line: rejectedBlock?.sourceLine ?? null,
      provenance: rejectedBlock?.provenance ?? null,
      chargePhase: rejectedBlock?.chargePhase ?? null,
      switchPhase: rejectedBlock?.switchPhase ?? null,
      observationEvidence: rejectedBlock?.observationEvidence ?? null,
    } : null,
    antecedentContext: {
      priorPassingCount: priorOutcome?.count ?? 0,
      priorWindowEndMs: priorOutcome?.windowEndMs ?? null,
      antecedingLifecycles,
      acceptedFreezeCount: priorFreezes.length,
      latestAcceptedFreeze: priorFreezes.at(-1) ?? null,
      activeInputControlsAtRejection: (priorTiming?.inputControls?.ignoreWindows ?? [])
        .filter(c => (c.firstBlockedAtMs ?? 0) <= (inputMs ?? Infinity) && (c.endMs == null || c.endMs >= (inputMs ?? 0)))
        .slice(-5),
    },
  };
}

try {
  const load = file => vite.ssrLoadModule('/src/' + file);
  const [
    { CN_CURRENT_PLANNING_CATALOG: catalog },
    { createCnRecoveredAbyssRounds },
    { createCnRecoveredBattleAxis, loadCnRecoveredChargingPrograms, alignCnRecoveredCalculationActions },
    { createCurrentCnPlanning, createCnPlanningActionDraft },
    { getCnPetCommandAction },
    { CN_PLANNING_REFERENCE_BASELINE: base },
    { createCnPlanningWorkerRuntime },
    { compileCnProtocolAttributes },
    { compileCnCultivationAttributes },
    { loadCnPlanningSourceLoadout },
    { getCnObservedElement },
    { default: cultivation },
  ] = await Promise.all([
    load('data/cnCurrentPlanningCatalog.js'), load('domain/cnRecoveredAbyssRounds.js'), load('domain/cnRecoveredBattleAxis.js'),
    load('domain/cnPlanningDraft.js'), load('domain/cnPetPlanning.js'), load('domain/cnPlanningCalculation.js'),
    load('features/workbench/cnPlanningWorkerRuntime.js'), load('simulation/mechanics/cnProtocolAttributes.js'),
    load('simulation/mechanics/cnCultivationAttributes.js'),
    load('data/cnPlanningSourceData.js'), load('domain/cnObservedBattleProperties.js'), load('data/cn3217420CultivationCatalog.json'),
  ]);
  const { tables: { skill_entry: skillEntries } } = await loadCnPlanningSourceLoadout(catalog.sourceSnapshotId);
  const planning = createCurrentCnPlanning();
  const sources = new Map();
  const controlledOwners = new Set();
  const runtime = createCnPlanningWorkerRuntime(isolatedFreezeId ? {
    // Diagnostic only. Isolate one source-side hit stop; the same input axis,
    // contacts, target freeze and numeric effects still execute in the Worker.
    loadCharacterSource: async (id, sourceSnapshotId) => {
      if (!sources.has(id)) {
        const { loadCnCharacterRuntimeSource } = await load('data/cnCharacterRuntimeSource.js');
        const original = await loadCnCharacterRuntimeSource(id, sourceSnapshotId);
        const matches = original.objects.filter(object => object.source.type === 'ConfigTFreezeFrameElementParams' &&
          object.data.fields.elementConfigId === isolatedFreezeId && object.data.fields.freezeSource === true);
        assert.ok(matches.length <= 1);
        const source = matches.length ? structuredClone(original) : original;
        if (matches.length) {
          source.objects[original.objects.indexOf(matches[0])].data.fields.freezeSource = false;
          controlledOwners.add(id);
        }
        sources.set(id, source);
      }
      return sources.get(id);
    },
  } : undefined);
  const results = [];
  for (const filename of files) {
    const bytes = readFileSync(filename);
    const payload = JSON.parse(bytes);
    const [round] = createCnRecoveredAbyssRounds(payload, catalog);
    assert.ok(round, '无法唯一匹配深渊房间');
    const { log } = round, target = round.enemies[0];
    const chargingPrograms = await loadCnRecoveredChargingPrograms(log, catalog);
    const axis = createCnRecoveredBattleAxis(log, catalog, 'action-only', chargingPrograms);
    const records = [...axis.replay.blocks], actions = [...axis.actions];
    const petSources = new Map(round.companions.map(pet => [pet.configurationId, JSON.parse(readFileSync(
      new URL(`../../../src/data/generated/cn-pet-sources/${catalog.sourceSnapshotId}/pet-source-${pet.configurationId}.json`, import.meta.url),
    ))]));
    const profileBefore = Math.min(...actions.map(action => action.startMs));
    const equipment = {}, baselineReference = {}, inputFacts = {};
    const knownEntries = new Set(skillEntries.map(row => `${row.skillEntryId}:${row.skillLv}`));
    for (const hero of round.combatants) {
      const id = hero.configurationId;
      const original = payload.configurationSnapshot.participants.find(row => row.unitId === hero.unitId && row.configurationId === id);
      const profile = original?.capturedRawHeroConfiguration;
      assert.ok(profile && hero.characterSnapshot.level === profile.hero_lv && hero.grade === profile.hero_grade);
      const soul = original.soulEssence;
      const energy = openingResource(log, hero.unitId, profileBefore);
      const openingSp = energy?.spAfter ?? 0;
      const slots = catalog.characters.find(row => row.characterId === id).skillLevelSlots;
      const recordedLevels = Object.fromEntries(hero.sourceSkills.map(row => [row.skill_id, row.skill_lv]));
      const nativeEquipment = original.ornaments.filter(Boolean).map(row =>
        ({ id: row.id, level: row.lv, quality: row.quality, grade: row.grade }));
      const rank = profile.hero_rank, runeIds = (profile.rune_ids ?? []).filter(Boolean);
      const cap = cultivation.tables.talent_rank.find(row => row.heroId === id && row.rank === rank);
      assert.ok(cap);
      const { skillLevelBonuses } = compileCnCultivationAttributes({ catalog: cultivation, actor: {
        characterId: id, level: hero.characterSnapshot.level, cultivation: { rank, grade: 0, breakLevel: 0, runeIds },
      } });
      const skillBaseLevels = Object.fromEntries(slots.map(slot => {
        const level = profile.system_skill_levels[slot.systemIndex];
        assert.equal(recordedLevels[slot.skillId], level, '锁定技能等级与开场拥有等级不一致');
        const baseLevel = level - (skillLevelBonuses[slot.systemIndex] ?? 0);
        assert.ok(baseLevel >= 1, '技能基础等级不能低于 1');
        return [slot.skillId, baseLevel];
      }));
      const staticSoul = soul ? { soulessenceId: soul.id, soulessenceLevel: soul.lv,
        soulessenceGrade: soul.advance - 1, soulessenceRank: soul.rank } : {};
      equipment[id] = { ...base, nativePanel: 1, nativeLoadout: 1, nativeEquipment, ...staticSoul,
        characterLevel: hero.characterSnapshot.level, talentRank: rank, talentRunes: runeIds,
        grade: hero.grade, skillBaseLevels,
        initialEnergy: openingSp, firstPassiveStartup: 1, ordinaryCritical: 0 };
      const protocol = { kind: 'cn-fight-attribute-modules', source: { sourceSnapshotId: catalog.sourceSnapshotId },
        modules: hero.sourceAttributes.map(module => ({ moduleType: module.module_type,
          subModules: (module.sub_modules ?? []).map(sub => ({ id: sub.sub_module_id,
            attributes: (sub.attrs?.attrs ?? []).map(row => ({ attrId: row.attr_id, attrVal: row.attr_val })),
            skills: (sub.skills?.skills ?? []).filter(row => knownEntries.has(`${row.skill_id}:${row.skill_lv}`))
              .map(row => ({ skillId: row.skill_id, skillLv: row.skill_lv })),
          })),
        })),
      };
      const panel = compileCnProtocolAttributes({ binding: protocol, battleInfo: cultivation.tables.battle_info, skillEntries });
      const val = id => panel.attributes.find(row => row.id === id)?.effectiveValue;
      baselineReference[id] = { ...base, referenceCharacterLevel: hero.characterSnapshot.level,
        attack: val(1), actorDefense: val(3), actorMaxHp: val(5), mastery: val(229), initialEnergy: openingSp, firstPassiveStartup: 1,
        skillBaseLevels: Object.fromEntries(slots.map(slot => [slot.skillId, recordedLevels[slot.skillId]])),
      };
      inputFacts[id] = { name: hero.name, recordedLevels, openingEnergySource: energy?.sourceLine ?? null,
        capturedBaseAttributes: { attack: val(1), defense: val(3), maxHp: val(5), mastery: val(229), breakValue: val(230) },
        loadout: equipment[id] };
      inputFacts[id].configuredTalentLevelCap = cap.rankLevelLimit;
    }
    const inferredCommands = [];
    const petDeployments = round.companions.map(pet => {
      const own = round.combatants.find(actor => actor.slot === pet.slot);
      assert.ok(own && pet.petSnapshot?.lv);
      const source = petSources.get(pet.configurationId);
      const petCasts = records.filter(block => block.type === 'kiboEvent' && block.actorId === `actor-${own.configurationId}`);
      const opens = petCasts.filter(block => block.skillId === source.slots[205].skillId);
      const command = getCnPetCommandAction(own.configurationId, catalog.sourceSnapshotId);
      for (const [index, start] of opens.entries()) {
        const closes = opens[index + 1]?.startMs ?? Infinity;
        const signature = petCasts.find(block => block.skillId === source.slots[206].skillId &&
          block.startMs >= start.startMs && block.startMs < closes && block.startMs - start.startMs < 1500);
        if (!command || !signature || actions.some(action => action.actorCharacterId === own.configurationId &&
          action.skillId === command.skillId && Math.abs(action.startMs - start.startMs) < 1500)) continue;
        const id = `inferred-command-${start.eventSequence}`;
        actions.push(createCnPlanningActionDraft({ id, catalog, characterId: own.configurationId, skillId: command.skillId, startMs: start.startMs }));
        records.push({ ...start, id });
        inferredCommands.push({ id, blinkLine: log.events[start.eventSequence - 1]?.sourceLine,
          signatureLine: log.events[signature.eventSequence - 1]?.sourceLine, petId: pet.configurationId });
      }
      const energy = openingResource(log, pet.unitId, profileBefore);
      const panelIds = new Set(source.attributeSource.battleInfo.map(row => row.attrVal));
      const panel = compileCnProtocolAttributes({ battleInfo: cultivation.tables.battle_info, skillEntries,
        binding: { kind: 'cn-fight-attribute-modules', source: { sourceSnapshotId: catalog.sourceSnapshotId },
          modules: pet.sourceAttributes.map(module => ({ moduleType: module.module_type,
            subModules: (module.sub_modules ?? []).map(sub => ({ id: sub.sub_module_id,
              attributes: (sub.attrs?.attrs ?? []).map(row => ({ attrId: row.attr_id, attrVal: row.attr_val })),
              skills: (sub.skills?.skills ?? []).filter(row => knownEntries.has(`${row.skill_id}:${row.skill_lv}`))
                .map(row => ({ skillId: row.skill_id, skillLv: row.skill_lv })),
            })),
          })),
        },
      });
      const signature = pet.petSnapshot.inherent_skills.find(row =>
        row.skill_slot === 206 && row.skill_id === source.slots[206].skillId);
      return { ownerActorId: `actor-${own.configurationId}`, petId: pet.configurationId, petLevel: pet.petSnapshot.lv,
        initialSp: energy?.spAfter ?? 0, signatureLevel: signature?.skill_lv,
        combatAttributes: Object.fromEntries(panel.attributes.filter(row => panelIds.has(row.id) && row.id !== 8)
          .map(row => [row.id, row.effectiveValue])),
      };
    });
    const schedule = alignCnRecoveredCalculationActions(actions, { ...axis.replay, blocks: records });
    const byId = new Map(records.map(row => [row.id, row]));
    const inputs = schedule.map(({ recoveredInputTiming, ...action }) => action);
    const timingById = new Map(schedule.map(row => [row.id, row.recoveredInputTiming]));
    const factual = {
      filename: basename(filename), sha256: createHash('sha256').update(bytes).digest('hex'), roomId: round.room.roomId,
      target: { name: target.name, hp: target.maxHp, ...targetPreset(round, target) }, durationMs: axis.durationMs,
      roomTargets: round.enemies.length, targetAppearanceMs: target.appearanceMs, pauseWindows: log.pauseWindows,
      environment: round.room.environment, firstInputMs: profileBefore, inferredCommands, petDeployments, inputFacts,
      chargingReleases: records.filter(row => row.chargeReleaseOf).map(row=>({
        parent:row.chargeReleaseOf,skillId:row.skillId,timeMs:row.startMs,rawStartMs:row.rawStartMs,snappedStartMs:row.snappedStartMs,
        line:log.events[row.eventSequence-1]?.sourceLine,chargePhase:row.chargePhase??null,
      })),
      unsupportedCasts: records.filter(row => row.type === 'skill' && !row.editable && !row.chargeReleaseOf && row.actionKind !== 'star-carry')
        .map(row => ({ id: row.skillId, actionKind: row.actionKind, provenanceKind: row.provenance?.kind ?? null,
          line: log.events[row.eventSequence - 1]?.sourceLine, timeMs: row.startMs, actor: row.actorId })),
      pendingObservations: axis.replay.pendingObservations ?? [],
      actions: inputs.map(action => {
        const block = byId.get(action.id);
        const recoveredTiming = timingById.get(action.id);
        return {
          id: action.id, actor: action.actorCharacterId, type: action.type, skill: action.skillId,
          target: action.targetCharacterId, originalSkill: block?.skillId,
          startMs: action.startMs, originalStartMs: recoveredTiming?.originalStartMs ?? action.startMs,
          snappedStartMs: recoveredTiming?.snappedMs ?? action.startMs,
          ...(action.chargeDurationMs == null ? {} : { chargeDurationMs: action.chargeDurationMs }),
          line: recoveredTiming?.sourceSequence ? log.events[recoveredTiming.sourceSequence - 1]?.sourceLine : null,
          provenance: block?.provenance ?? null,
          ...(block?.chargePhase ? { chargePhase: block.chargePhase } : {}),
          ...(block?.switchPhase ? { switchPhase: block.switchPhase } : {}),
          ...(block?.observationEvidence ? { observationEvidence: block.observationEvidence } : {}),
        };
      }),
      outcomes: [],
    };
    const replay = (input, build, observationMs, initialActorId = `actor-${axis.initialCharacterId}`) => {
      const baseline = { ...build[axis.initialCharacterId], targetEnemyPreset: targetPreset(round, target) };
      // This is the normal Workbench request, without any recovered combat state.
      return runtime({ kind: 'cn-planning', resultMode: 'full', bossScope: true, options: {
        planning, actions: input, baseline, baselinesByCharacter: build, petDeployments, observationMs,
        initialActorId, teamSlots: axis.heroIds.map((characterId, i) => ({ characterId, slotId: `slot-${i+1}` })),
      } });
    };
    const sample = (label, response, count, windowEndMs, { windowStartMs = 0, subset = requested.slice(0, count), priorOutcome = null, failedIndex = null, pushOutcome = true } = {}) => {
      const value = { label, count, windowStartMs, windowEndMs, ...(!response.ok ? { error: response.error } : {} ) };
      const subsetObservations = subset.map(act => {
        const b = byId.get(act.id);
        return {
          id: act.id, type: act.type, actor: act.actorCharacterId, skill: act.skillId,
          rawStartMs: b?.rawStartMs ?? act.startMs, snappedStartMs: b?.snappedStartMs ?? act.startMs, startMs: act.startMs,
          provenance: b?.provenance ?? null,
          chargePhase: b?.chargePhase ?? null,
          switchPhase: b?.switchPhase ?? null,
          observationEvidence: b?.observationEvidence ?? null,
        };
      });
      value.pressReleasePhases = subsetObservations.filter(row => row.chargePhase || row.switchPhase)
        .map(({ id, rawStartMs, snappedStartMs, startMs, chargePhase, switchPhase }) => ({ id, rawStartMs, snappedStartMs, startMs, chargePhase, switchPhase }));
      value.contactObservations = subsetObservations.filter(row => row.observationEvidence)
        .map(({ id, skill, rawStartMs, snappedStartMs, observationEvidence }) => ({ id, skill, rawStartMs, snappedStartMs, observationEvidence }));
      if (!response.ok) {
        const failIdx = failedIndex ?? Math.max(0, subset.length - 1);
        const failAct = subset[failIdx] ?? null;
        value.rejection = classifyAxisRejection({
          error: response.error,
          rejectedAction: failAct ? { ...failAct, recoveredInputTiming: timingById.get(failAct.id) } : null,
          rejectedBlock: failAct ? byId.get(failAct.id) : null,
          priorOutcome,
        });
      }
      if (response.ok) {
        const report = response.report;
        assert.ok(!report.recordedDamageAudit && !report.recoveredAbyssCalculation);
        const hits = report.deltas.filter(row => row.trackKey === 'enemyHpDamage' && row.timeMs >= windowStartMs && row.timeMs < windowEndMs && row.delta > 0);
        const hpByHit = new Map(report.snapshots.filter(row => row.trackKey === 'enemyHpDamage').map(row =>
          [row.hitKey, (row.before.enemyHp?.currentValue ?? 0)-(row.after.enemyHp?.currentValue ?? 0)]));
        value.observed = damageSummary(log.events, target, windowEndMs, windowStartMs);
        value.predicted = { count: hits.length, hpDamage: hits.reduce((sum, row) => sum + (hpByHit.get(row.hitKey) ?? 0), 0) };
        value.targetBreak = report.targetWeakBreak?.transitions;
        value.pendingDamage = report.pendingDamageActions;
        value.actorPanels = (report.cultivationAttributes ?? []).map(row => ({ actorId: row.actorId,
          attributes: row.attributes?.filter(row => [1,3,5,7,8,229,230].includes(row.id)), configuration: row.cultivation,
          loadoutEffects: row.loadout?.resolvedEffects?.map(effect => ({ origin: effect.origin, id: effect.skillId })) }));
        const starts = new Map(report.actions.map(row => [row.id, row.startMs]));
        value.casts = report.mainSkillLifecycles.map(row => ({ actor: row.actorId, skillId: row.skillId, formIndex: row.formIndex, startMs: starts.get(row.actionId),
          stopMs: row.stoppedAtMs, actionId: row.actionId, termination: row.termination }));
        if (traceTiming) value.timing = {
          actions: report.actions,
          mainSkillLifecycles: report.mainSkillLifecycles,
          chargingInputs: report.chargingInputs,
          normalInputGestures: report.normalInputGestures,
          triggeredSkillCasts: report.triggeredSkillCasts,
          playerSwitchExits: report.playerSwitchExits?.exits,
          interruptWindows: report.interruptWindows.map(({ actionId, startFrame, inputPermissions, observedUpdateTimes }) =>
            ({ actionId, startFrame, inputPermissions, from: observedUpdateTimes[0], to: observedUpdateTimes.at(-1) })),
          inputControls: report.inputControls,
          freeze: report.effects.freeze.filter(row => row.accepted),
          worldTimeScale: report.worldTimeScale,
        };
        value.pets = { receipts: report.nativePets?.receipts, modifiers: report.effects.petModifiers };
        value.effects = { layers: report.effects.layers ?? [], loadout: report.effects.loadout ?? [],
          passiveStartup: report.passiveStartup, target: report.effects.targetElements ?? [] };
        const recipients = new Map([...round.combatants.map(row => [row.unitId, row.name]),
          ...round.companions.map(row => [row.unitId, row.name]), [target.unitId, target.name]]);
        const generated = new Set();
        const generatedBuffs = (report.timelineReview?.effectIntervals ?? []).filter(band =>
          band.startMs < windowEndMs && band.appliedToCalculators).flatMap(band => {
          const detail = report.timelineReview.details[band.intervalId];
          if (!detail?.sourceElementId) return [];
          generated.add(detail.sourceElementId);
          return [{ id: detail.sourceElementId, name: band.effectName, at: band.startMs, end: band.endMs,
            target: detail.targetName, stacks: band.finalStacks, cause: detail.sourceActionId, listener: detail.sourceListenerId }];
        });
        const real = new Set();
        const observedBuffs = log.events.filter(row => row.type === 'buff' && row.axisMs < windowEndMs &&
          [1,10,11].includes(row.payload.op) && recipients.has(row.targetId) &&
          getCnObservedElement(row.buffId)?.source.type === 'ConfigTChangePropertyElementParams').map(row => {
          real.add(row.buffId);
          return { id: row.buffId, at: row.axisMs, line: row.sourceLine, target: recipients.get(row.targetId),
            sourceSkill: row.skillId, stacks: row.payload.buff.layer };
        });
        value.buffComparison = { observed: observedBuffs, generated: generatedBuffs, matchingIdSet: [...real].filter(id => generated.has(id)),
          observedOnlyIdSet: [...real].filter(id => !generated.has(id)), generatedOnlyIdSet: [...generated].filter(id => !real.has(id)) };
        value.hits = hits.map(row => ({ ...row, hp: hpByHit.get(row.hitKey) }));
        value.unhandled = report.unhandled;
      }
      if (pushOutcome) factual.outcomes.push(value);
      console.log(JSON.stringify({ roomId: factual.roomId, ...value, actorPanels: undefined, targetBreak: undefined,
        pendingDamage: value.pendingDamage?.length, casts: value.casts?.length, pets: undefined, effects: undefined,
        hits: undefined, unhandled: undefined, timing: undefined,
        pressReleasePhases: undefined, contactObservations: undefined,
        rejection: value.rejection ? { category: value.rejection.category, subReason: value.rejection.subReason, timingDeltaMs: value.rejection.timingDeltaMs } : undefined,
        buffComparison: value.buffComparison && {
          generated: value.buffComparison.generated.length, observed: value.buffComparison.observed.length,
          matchingIds: value.buffComparison.matchingIdSet,
        } }));
      return value;
    };
    const requested = inputs.slice(0, limit).map(action => ({ ...action }));
    if (priorReceipt) {
      assert.equal(priorReceipt.coreBuild, catalog.dataBuild);
      assert.equal(priorReceipt.policy, 'ordinary-workbench-actions-only');
      assert.ok(!priorReceipt.control, '诊断对照的调整不可沿用');
      const prior = priorReceipt.results.find(result => result.sha256 === factual.sha256);
      assert.ok(prior?.outcomes.some(result => result.label === '按来源许可时点手调' && !result.error),
        '需提供同一战报中通过的手调回执');
      factual.windowAdjustments = (prior.windowAdjustments ?? []).filter(row => row.index < requested.length);
      for (const row of factual.windowAdjustments) {
        const action = requested[row.index];
        assert.equal(action.id, row.actionId);
        assert.equal(action.startMs, row.originalMs);
        if (row.releaseMs != null) {
          assert.equal(action.startMs + action.chargeDurationMs, row.releaseMs);
          action.chargeDurationMs = row.releaseMs - row.adjustedMs;
        }
        action.startMs = row.adjustedMs;
      }
    }
    const durationMs = Math.max(throughMs, requested.length === inputs.length ? axis.durationMs : requested.at(-1).startMs + 1600);
    const actual = await replay(requested, equipment, durationMs);
    if (isolatedFreezeId) assert.ok(round.combatants.some(hero => controlledOwners.has(hero.configurationId)),
      '指定的来源停顿元素没有被本次 Worker 加载');
    const requestedLabel = factual.windowAdjustments?.length ? '按来源许可时点手调' :
      requested.length === inputs.length ? '录制装配、全动作' : '录制装配、指定前缀';
    const actualOutcome = sample(requestedLabel, actual, requested.length, durationMs, {
      subset: requested,
    });
    if(fitWindows&&!actual.ok){
      const shifted=requested.map(action=>({...action}));
      const adjustments=[];
      let attempt=actual;
      while(!attempt.ok){
        const match=/^(\d+)ms的.+输入未经过来源许可窗口；下个已观测许可时点为(\d+)ms/.exec(attempt.error);
        const simultaneous=/^(\d+)ms 的输入与自动派生技能 \d+ 同帧/.exec(attempt.error);
        if(!match&&!simultaneous)break;
        const startMs=Number((match??simultaneous)[1]),nextMs=match?Number(match[2]):startMs+20;
        const index=shifted.findIndex(row=>row.startMs===startMs);
        if(index<0||nextMs<=startMs)break;
        const moved=[];
        let at=nextMs;
        for(let cursor=index;cursor<shifted.length&&shifted[cursor].startMs<at;cursor++,at+=20)
          moved.push({index:cursor,actionId:shifted[cursor].id,originalMs:shifted[cursor].startMs,adjustedMs:at});
        if(moved.some(row=>row.adjustedMs-requested[row.index].startMs>fitLimitMs||row.adjustedMs>=durationMs||
            (shifted[row.index].chargeDurationMs??Infinity)<row.adjustedMs-row.originalMs))break;
        for(const row of moved){
          const action=shifted[row.index];
          if(action.chargeDurationMs!=null){
            row.releaseMs=action.startMs+action.chargeDurationMs;
            action.chargeDurationMs=row.releaseMs-row.adjustedMs;
          }
          action.startMs=row.adjustedMs;
        }
        adjustments.push(...moved);
        attempt=await replay(shifted,equipment,durationMs);
      }
      factual.windowAdjustments=[...(factual.windowAdjustments ?? []), ...adjustments];
      if(adjustments.length)sample('按来源许可时点手调',attempt,shifted.length,durationMs,{subset:shifted});
    }

    const diagnoseRange = async (sliceStart, sliceEnd, initialActorId, labelPrefix, pushOutcome = true) => {
      const segmentInputs = inputs.slice(sliceStart, sliceEnd);
      if (!segmentInputs.length) return null;
      const segWindowStart = sliceStart === 0 ? 0 : segmentInputs[0].startMs;
      const first = await replay(segmentInputs.slice(0, 1), equipment, Math.ceil((segmentInputs[0].startMs + 2000) / 20) * 20, initialActorId);
      const config = sliceStart === 0 && !first.ok ? baselineReference : equipment;
      const name = sliceStart === 0 && !first.ok ? '实录开局基础数值、无装配和定弦' : labelPrefix;
      let low = first.ok || config !== equipment ? 1 : 0;
      let high = segmentInputs.length;
      let accepted = first.ok ? first : null;
      if (!accepted && config !== equipment) {
        const refFirst = await replay(segmentInputs.slice(0, 1), config, Math.ceil((segmentInputs[0].startMs + 2000) / 20) * 20, initialActorId);
        if (refFirst.ok) { low = 1; accepted = refFirst; }
        else { low = 0; }
      }
      if (low === 1) {
        const fullEnd = sliceEnd >= inputs.length ? axis.durationMs : inputs[sliceEnd].startMs;
        const fullSeg = await replay(segmentInputs, config, Math.max(fullEnd, segmentInputs.at(-1).startMs + 1600), initialActorId);
        if (fullSeg.ok) {
          low = segmentInputs.length;
          high = segmentInputs.length;
          accepted = fullSeg;
        } else {
          while (low + 1 < high) {
            const count = Math.floor((low + high) / 2);
            const endMs = segmentInputs[count].startMs;
            const run = await replay(segmentInputs.slice(0, count), config, endMs + 20, initialActorId);
            if (run.ok) { low = count; accepted = run; }
            else { high = count; }
          }
        }
      } else {
        high = 1;
      }
      const prefixEndMs = low > 0 ? (segmentInputs[low]?.startMs ?? Math.max(axis.durationMs, segmentInputs[low - 1].startMs + 1600)) : segmentInputs[0].startMs + 20;
      const prefixOutcome = accepted
        ? sample(`${name}、可排轴前缀`, accepted, low, prefixEndMs, { windowStartMs: segWindowStart, subset: segmentInputs.slice(0, low), pushOutcome })
        : null;
      let boundaryOutcome = null;
      if (low < segmentInputs.length) {
        const boundarySubset = segmentInputs.slice(0, high);
        const horizon = Math.max(boundarySubset.at(-1).startMs + 20, (inputs[sliceStart + high]?.startMs ?? axis.durationMs)) + 20;
        const boundary = await replay(boundarySubset, config, horizon, initialActorId);
        boundaryOutcome = sample(`${name}、下一输入复验`, boundary, high, horizon - 20, {
          windowStartMs: segWindowStart,
          subset: boundarySubset,
          priorOutcome: prefixOutcome,
          failedIndex: high - 1,
          pushOutcome,
        });
      }
      return {
        sliceStart,
        sliceEnd: sliceStart + segmentInputs.length,
        initialActorId,
        windowStartMs: segWindowStart,
        passingCount: low,
        passingActionIds: segmentInputs.slice(0, low).map(a => a.id),
        rejectedGlobalIndex: low < segmentInputs.length ? sliceStart + low : null,
        prefixOutcome,
        boundaryOutcome,
      };
    };

    // The full run is the acceptance check. Find and retest a passing prefix
    // and its next recorded input when the full run is rejected.
    if (!actual.ok && !fullOnly && !diagnoseSegments) {
      await diagnoseRange(0, requested.length, `actor-${axis.initialCharacterId}`, '录制装配', true);
    }
    if (diagnoseSegments) {
      const globalDiag = !actual.ok
        ? await diagnoseRange(0, requested.length, `actor-${axis.initialCharacterId}`, '录制装配', true)
        : {
          sliceStart: 0,
          sliceEnd: requested.length,
          initialActorId: `actor-${axis.initialCharacterId}`,
          windowStartMs: 0,
          passingCount: requested.length,
          passingActionIds: requested.map(a => a.id),
          rejectedGlobalIndex: null,
          prefixOutcome: actualOutcome,
          boundaryOutcome: null,
        };
      if (globalDiag.boundaryOutcome?.rejection && !actualOutcome.rejection?.antecedentContext?.priorPassingCount) {
        actualOutcome.rejection = globalDiag.boundaryOutcome.rejection;
      }
      const segments = [];
      let cursor = (globalDiag.rejectedGlobalIndex ?? requested.length - 1) + 1;
      while (segments.length < maxSegments && cursor < inputs.length) {
        const nextSwitchIndex = inputs.findIndex((act, idx) => idx >= cursor && act.type === 'switch');
        if (nextSwitchIndex < 0) break;
        const sw = inputs[nextSwitchIndex];
        const segEnd = Math.min(inputs.length, nextSwitchIndex + 45);
        const segDiag = await diagnoseRange(nextSwitchIndex, segEnd, `actor-${sw.actorCharacterId}`,
          `后续分段[${nextSwitchIndex}]`, true);
        segments.push({
          segmentIndex: segments.length + 1,
          switchActionId: sw.id,
          switchMs: sw.startMs,
          fromActor: sw.actorCharacterId,
          toActor: sw.targetCharacterId,
          caveats: ['unaltered-real-inputs-and-freeze', 'segment-starts-from-opening-cultivation-and-sp'],
          sliceStart: segDiag.sliceStart,
          sliceEnd: segDiag.sliceEnd,
          passingCount: segDiag.passingCount,
          rejectedGlobalIndex: segDiag.rejectedGlobalIndex,
          rejection: segDiag.boundaryOutcome?.rejection ?? null,
        });
        cursor = (segDiag.rejectedGlobalIndex ?? segEnd - 1) + 1;
      }
      const allRejections = [
        ...(globalDiag.boundaryOutcome?.rejection ? [globalDiag.boundaryOutcome.rejection] : []),
        ...segments.map(s => s.rejection).filter(Boolean),
      ];
      const categoryCounts = {};
      for (const r of allRejections) {
        categoryCounts[r.category] = (categoryCounts[r.category] ?? 0) + 1;
      }
      factual.segmentDiagnostics = {
        policy: 'unaltered-real-inputs-and-freeze',
        initialLimit: requested.length,
        totalAxisInputs: inputs.length,
        globalPassingCount: globalDiag.passingCount,
        firstRejection: globalDiag.boundaryOutcome?.rejection ?? null,
        segments,
        categoryCounts,
      };
    }
    results.push(factual);
    const control = isolatedFreezeId ? { elementId: isolatedFreezeId, freezeSource: false } : undefined;
    writeFileSync(output, JSON.stringify({ coreBuild: catalog.dataBuild, policy: 'ordinary-workbench-actions-only', control, results }, null, 2) + '\n', 'utf8');
  }
} finally {
  await vite.close();
}
