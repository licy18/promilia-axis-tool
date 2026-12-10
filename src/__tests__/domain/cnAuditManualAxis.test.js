import { describe, expect, it } from 'vitest';
import {
  buildAuditedPetDeployments,
  buildUnitActorResolver,
  collectPreSpawnDiagnostics,
  compareBuffAndMarkLifecycles,
  compareHitLeavesBipartite,
  evaluateUnverifiedFailureCoverage,
  evaluateWindowCoverage,
  locateRejectedActionInSubset,
} from '../../../work/cn-open-beta-3217420/abyss-replay/audit-manual-axis.mjs';
import { inspectCnOpeningAttributeModules } from '../../domain/cnRecoveredAbyssRounds';

function makeBaseRound() {
  return {
    combatants: [
      { unitId: 'hero-u1', configurationId: 109002, name: '夏儿', slot: 1 },
    ],
    companions: [
      { unitId: 'pet-u1', ownerUnitId: 'hero-u1', configurationId: 500001, name: '奇波A', slot: 1 },
      { unitId: 'pet-u2', ownerUnitId: 'hero-u1', configurationId: 500002, name: '奇波B', slot: 1 },
    ],
    enemies: [
      { unitId: 'boss-1', enemyId: 310055, name: '滚地犰' },
    ],
  };
}

describe('audit-manual-axis strict comparator & coverage', () => {
  it('rejects skillId conflicts with same elementId and excludes unknown-crit / incomplete leaves from nonCritBucket', () => {
    const round = makeBaseRound();
    const critRateByHero = new Map([[109002, 2000]]);

    // Counterexample 1a: obs skill 31 vs pred skill 32, same element 42, no crit evidence
    const logConflict = {
      events: [
        {
          type: 'damage',
          sequence: 1,
          sourceLine: 10,
          axisMs: 1000,
          targetId: 'boss-1',
          attackerId: 'hero-u1',
          skillId: 31,
          damageElement: { configurationId: 42, criticalRollRaw: null },
          hpDamage: 1000,
        },
      ],
    };
    const reportConflict = {
      targetEnemyPreset: { enemyId: 310055 },
      deltas: [
        {
          hitKey: 'h1',
          actionId: 'a1',
          timeMs: 1000,
          trackKey: 'enemyHpDamage',
          actorId: 'actor-109002',
          targetId: 'boss-1',
          skillId: 32,
          elementId: 42,
          delta: 1000,
          critical: false,
        },
      ],
      snapshots: [
        {
          hitKey: 'h1',
          trackKey: 'enemyHpDamage',
          targetId: 'boss-1',
          critical: false,
          before: { enemyHp: { currentValue: 10000 } },
          after: { enemyHp: { currentValue: 9000 } },
        },
      ],
    };
    const conflictRes = compareHitLeavesBipartite({
      log: logConflict,
      round,
      report: reportConflict,
      targetEnemy: round.enemies[0],
      targetAvailableAtMs: 0,
      windowStartMs: 0,
      windowEndMs: 5000,
      critRateByHero,
    });
    expect(conflictRes.matchedCount).toBe(0);
    expect(conflictRes.strictMatchedCount).toBe(0);
    expect(conflictRes.nonCritBucket.matchedCount).toBe(0);
    expect(conflictRes.unknownCritBucket.matchedCount).toBe(0);
    expect(conflictRes.sourceConflictCount).toBe(1);
    expect(conflictRes.sourceConflictSamples[0].reason).toBe('skill-id-conflict-with-same-element');

    // Counterexample 1b: missing actor or element cannot enter strict nonCritBucket
    const logIncomplete = {
      events: [
        {
          type: 'damage',
          sequence: 1,
          sourceLine: 11,
          axisMs: 1000,
          targetId: 'boss-1',
          attackerId: 'unknown-attacker',
          skillId: 31,
          damageElement: { configurationId: null, criticalRollRaw: 8000 },
          hpDamage: 500,
        },
      ],
    };
    const reportIncomplete = {
      deltas: [
        {
          hitKey: 'h2',
          actionId: 'a1',
          timeMs: 1000,
          trackKey: 'enemyHpDamage',
          actorId: 'actor-109002',
          targetId: 'boss-1',
          skillId: 31,
          elementId: 42,
          delta: 500,
          critical: false,
        },
      ],
      snapshots: [],
    };
    const incompleteRes = compareHitLeavesBipartite({
      log: logIncomplete,
      round,
      report: reportIncomplete,
      targetEnemy: round.enemies[0],
      targetAvailableAtMs: 0,
      windowStartMs: 0,
      windowEndMs: 5000,
      critRateByHero,
    });
    expect(incompleteRes.matchedCount).toBe(0);
    expect(incompleteRes.strictMatchedCount).toBe(0);
    expect(incompleteRes.nonCritBucket.matchedCount).toBe(0);
    expect(incompleteRes.incompleteObservedCount).toBe(1);

    // Counterexample 1c: exact same identity, missing crit evidence -> stays out of nonCritBucket (unknownCritBucket only)
    const logUnknownCrit = {
      events: [
        {
          type: 'damage',
          sequence: 1,
          sourceLine: 12,
          axisMs: 1000,
          targetId: 'boss-1',
          attackerId: 'hero-u1',
          skillId: 31,
          damageElement: { configurationId: 42, criticalRollRaw: null },
          hpDamage: 1000,
        },
      ],
    };
    const reportSameId = {
      targetEnemyPreset: { enemyId: 310055 },
      deltas: [
        {
          hitKey: 'h3',
          actionId: 'a1',
          timeMs: 1000,
          trackKey: 'enemyHpDamage',
          actorId: 'actor-109002',
          targetId: 'boss-1',
          skillId: 31,
          elementId: 42,
          delta: 1000,
          critical: false,
        },
      ],
      snapshots: [],
    };
    const unknownCritRes = compareHitLeavesBipartite({
      log: logUnknownCrit,
      round,
      report: reportSameId,
      targetEnemy: round.enemies[0],
      targetAvailableAtMs: 0,
      windowStartMs: 0,
      windowEndMs: 5000,
      critRateByHero,
    });
    expect(unknownCritRes.nonCritBucket.matchedCount).toBe(0);
    expect(unknownCritRes.matchedCount).toBe(0);
    expect(unknownCritRes.strictMatchedCount).toBe(1);
    expect(unknownCritRes.unknownCritBucket.matchedCount).toBe(1);
    expect(unknownCritRes.unknownCritBucket.classificationBasis).toBe('crit-evidence-missing');

    // Pet hit with hero critRateByHero=100, pet roll=500, and NO pet opening crit rate in critRateByPet -> MUST stay unknownCritBucket (0 in nonCritBucket)
    const petNoOwnRateRes = compareHitLeavesBipartite({
      log: {
        events: [
          {
            type: 'damage',
            sequence: 1,
            sourceLine: 25,
            axisMs: 1100,
            targetId: 'boss-1',
            attackerId: 'pet-u1',
            skillId: 88,
            damageElement: { configurationId: 8801, criticalRollRaw: 500 },
            hpDamage: 300,
          },
        ],
      },
      round: {
        combatants: [{ unitId: 'hero-101', configurationId: 101, name: '主人101', slot: 1 }],
        companions: [{ unitId: 'pet-u1', ownerUnitId: 'hero-101', configurationId: 500, name: '奇波500', slot: 1 }],
        enemies: [{ unitId: 'boss-1', enemyId: 310055, name: '滚地犰' }],
      },
      report: {
        targetEnemyPreset: { enemyId: 310055 },
        nativePets: {
          instances: [{ instanceId: 'pet:actor-101:500', petId: 500, ownerActorId: 'actor-101', name: '奇波500' }],
        },
        deltas: [
          {
            hitKey: 'h-pet-500',
            actionId: 'p1',
            timeMs: 1100,
            trackKey: 'enemyHpDamage',
            actorId: 'actor-101',
            sourceIdentity: { nativePetInstanceId: 'pet:actor-101:500' },
            targetId: 'boss-1',
            skillId: 88,
            elementId: 8801,
            delta: 300,
            critical: false,
          },
        ],
        snapshots: [],
      },
      targetEnemy: { unitId: 'boss-1', enemyId: 310055, name: '滚地犰' },
      targetAvailableAtMs: 0,
      windowStartMs: 0,
      windowEndMs: 5000,
      critRateByHero: new Map([[101, 100]]),
      critRateByPet: new Map(),
    });
    expect(petNoOwnRateRes.nonCritBucket.matchedCount).toBe(0);
    expect(petNoOwnRateRes.unknownCritBucket.matchedCount).toBe(1);
    expect(petNoOwnRateRes.unknownCritBucket.classificationBasis).toBe('crit-evidence-missing');

    // Positive + pet identity separation: same hero Pet A (500001) cannot match Pet B (500002), and strict opening non-crit enters nonCritBucket
    const logPetAndHero = {
      events: [
        {
          type: 'damage',
          sequence: 1,
          sourceLine: 20,
          axisMs: 1000,
          targetId: 'boss-1',
          attackerId: 'hero-u1',
          skillId: 31,
          damageElement: { configurationId: 42, criticalRollRaw: 9000 },
          hpDamage: 1000,
        },
        {
          type: 'damage',
          sequence: 2,
          sourceLine: 21,
          axisMs: 1100,
          targetId: 'boss-1',
          attackerId: 'pet-u2',
          skillId: 88,
          damageElement: { configurationId: 8801, criticalRollRaw: 9000 },
          hpDamage: 300,
        },
      ],
    };
    const reportPetAndHero = {
      targetEnemyPreset: { enemyId: 310055 },
      nativePets: {
        instances: [{ instanceId: 'pet:actor-109002:500001', petId: 500001, ownerActorId: 'actor-109002', name: '奇波A' }],
      },
      deltas: [
        {
          hitKey: 'h-hero',
          actionId: 'a1',
          timeMs: 1000,
          trackKey: 'enemyHpDamage',
          actorId: 'actor-109002',
          targetId: 'boss-1',
          skillId: 31,
          elementId: 42,
          delta: 1000,
          critical: false,
        },
        {
          hitKey: 'h-pet-a',
          actionId: 'p1',
          timeMs: 1100,
          trackKey: 'enemyHpDamage',
          actorId: 'actor-109002',
          sourceIdentity: { nativePetInstanceId: 'pet:actor-109002:500001' },
          targetId: 'boss-1',
          skillId: 88,
          elementId: 8801,
          delta: 300,
          critical: false,
        },
      ],
      snapshots: [],
    };
    const strictRes = compareHitLeavesBipartite({
      log: logPetAndHero,
      round,
      report: reportPetAndHero,
      targetEnemy: round.enemies[0],
      targetAvailableAtMs: 0,
      windowStartMs: 0,
      windowEndMs: 5000,
      resolveUnit: buildUnitActorResolver(round, logPetAndHero),
      critRateByHero,
      critRateByPet: new Map([['pet:109002:500001', 1000]]),
    });
    expect(strictRes.nonCritBucket.matchedCount).toBe(1);
    expect(strictRes.nonCritBucket.classificationBasis).toBe('opening-panel-crit-rate-reference');
    // Pet A (500001) must NOT match Pet B (500002) even under same owner 109002
    expect(strictRes.matchedCount).toBe(1);
  });

  it('enforces exact owner/pet identity, 1-to-1 instance continuity across apply/remove, and multi-projection deduplication', () => {
    const round = makeBaseRound();

    // Counterexample 2a: one predicted pet instance's apply matches Pet A, remove CANNOT match Pet B
    const logCrossPet = {
      events: [
        { type: 'buff', axisMs: 100, targetId: 'pet-u1', buffId: 7001, instanceId: 'obs-pA', sourceLine: 1, payload: { op: 1, buff: { layer: 1 } } },
        { type: 'buff', axisMs: 1000, targetId: 'pet-u2', buffId: 7001, instanceId: 'obs-pB', sourceLine: 2, payload: { op: 2, buff: { layer: 0 } } },
      ],
    };
    const reportCrossPet = {
      nativePets: {
        instances: [
          { instanceId: 'pet:actor-109002:500001', petId: 500001, ownerActorId: 'actor-109002', name: '奇波A' },
          { instanceId: 'pet:actor-109002:500002', petId: 500002, ownerActorId: 'actor-109002', name: '奇波B' },
        ],
      },
      effects: {
        loadoutLifecycle: [
          {
            eventId: 'ev-1',
            type: 'EFFECT_APPLIED',
            timeMs: 100,
            targetKind: 'kibo',
            targetId: 'pet:actor-109002:500001',
            effectId: 'eff-shared-pet-a',
            sourceIdentity: { elementConfigId: 7001 },
            stackAfter: 1,
          },
          {
            eventId: 'ev-2',
            type: 'EFFECT_REMOVED',
            timeMs: 1000,
            targetKind: 'kibo',
            targetId: 'pet:actor-109002:500001',
            effectId: 'eff-shared-pet-a',
            sourceIdentity: { elementConfigId: 7001 },
            stackAfter: 0,
          },
        ],
      },
    };
    const crossPetRes = compareBuffAndMarkLifecycles({
      log: logCrossPet,
      round,
      report: reportCrossPet,
      targetEnemy: round.enemies[0],
      windowStartMs: 0,
      windowEndMs: 5000,
    });
    expect(crossPetRes.matchedCount).toBe(1);
    expect(crossPetRes.byOperation.apply.matched).toBe(1);
    expect(crossPetRes.byOperation.remove.matched).toBe(0);

    // Counterexample 2b: same pet, different native instanceId across apply vs remove must be rejected
    const logDifferentInstance = {
      events: [
        { type: 'buff', axisMs: 100, targetId: 'pet-u1', buffId: 7001, instanceId: 'obs-inst-1', sourceLine: 3, payload: { op: 1, buff: { layer: 1 } } },
        { type: 'buff', axisMs: 1000, targetId: 'pet-u1', buffId: 7001, instanceId: 'obs-inst-2', sourceLine: 4, payload: { op: 2, buff: { layer: 0 } } },
      ],
    };
    const diffInstRes = compareBuffAndMarkLifecycles({
      log: logDifferentInstance,
      round,
      report: reportCrossPet,
      targetEnemy: round.enemies[0],
      windowStartMs: 0,
      windowEndMs: 5000,
    });
    expect(diffInstRes.matchedCount).toBe(1);
    expect(diffInstRes.byOperation.remove.matched).toBe(0);
    expect(diffInstRes.instanceConflictRejectionsCount).toBeGreaterThanOrEqual(1);

    // Counterexample 2c: same lifecycle emitted across timelineReview + loadoutLifecycle + commonMarkContainers is deduplicated
    const reportDuplicateProjections = {
      timelineReview: {
        enemy: { id: 'enemy-boss', name: '滚地犰' },
        effectIntervals: [
          {
            intervalId: 'enemy|enemy-boss|7002:interval:1:phase:0',
            instanceKey: 'enemy|enemy-boss|7002',
            effectId: 'ast_7002.asset',
            targetKind: 'enemy',
            targetId: 'enemy-boss',
            lifecycleEvents: [
              { eventId: 'shared-ev-1', type: 'EFFECT_APPLIED', timeMs: 300, stackBefore: 0, stackAfter: 1 },
            ],
          },
        ],
        details: {
          'enemy|enemy-boss|7002:interval:1:phase:0': {
            sourceElementId: 7002,
            targetName: '滚地犰',
          },
        },
      },
      effects: {
        loadoutLifecycle: [
          {
            eventId: 'shared-ev-1',
            type: 'EFFECT_APPLIED',
            timeMs: 300,
            targetKind: 'enemy',
            targetId: 'enemy-boss',
            effectId: 'ast_7002.asset',
            sourceIdentity: { elementConfigId: 7002 },
            stackAfter: 1,
          },
        ],
        targetElements: [
          {
            id: 'te-1',
            kind: 'target-property-apply',
            elementId: 7002,
            targetId: 'enemy-boss',
            timeMs: 300,
            stackAfter: 1,
          },
        ],
      },
    };
    const dedupeRes = compareBuffAndMarkLifecycles({
      log: { events: [] },
      round,
      report: reportDuplicateProjections,
      targetEnemy: round.enemies[0],
      windowStartMs: 0,
      windowEndMs: 5000,
    });
    expect(dedupeRes.predictedCount).toBe(1);
    expect(dedupeRes.duplicateProjectionCount).toBe(2);
  });

  it('tracks predicted pre-spawn enemy damage, enemy buffs/elements, freezes, and pet AI across full prefix from 0ms', () => {
    const round = makeBaseRound();
    // Target spawns at 5000ms while evaluation short window starts later at [8240, 23380)
    const report = {
      deltas: [
        { hitKey: 'early-hit', actionId: 'a0', timeMs: 50, trackKey: 'enemyHpDamage', actorId: 'actor-109002', delta: 250 },
        { hitKey: 'early-tough', actionId: 'a0', timeMs: 50, trackKey: 'enemyToughnessDamage', actorId: 'actor-109002', delta: 10 },
      ],
      nativePets: {
        receipts: [
          { kind: 'native-pet-skill-start', id: 'pet-ai:pet:actor-109002:500001:120', nativePetCommandId: 'pet-ai:pet:actor-109002:500001:120', nativePetInstanceId: 'pet:actor-109002:500001', skillId: 50000101, timeMs: 120 },
        ],
      },
      effects: {
        targetElements: [
          { kind: 'target-buff-apply', elementId: 9901, targetId: 'boss-1', timeMs: 50 },
        ],
        freeze: [
          { eventId: 'fr-enemy-1', kind: 'enemy', accepted: true, timeMs: 50, elementId: 9902, actorId: 'actor-109002' },
          { eventId: 'fr-actor-1', kind: 'actor', accepted: true, timeMs: 50, elementId: 9903, actorId: 'actor-109002' },
        ],
      },
    };
    const preSpawn = collectPreSpawnDiagnostics({
      log: { events: [] },
      round,
      report,
      targetEnemy: round.enemies[0],
      targetAvailableAtMs: 5000,
    });
    expect(preSpawn.targetAvailableAtMs).toBe(5000);
    expect(preSpawn.hasPredictedPreSpawnActivity).toBe(true);
    expect(preSpawn.predicted.enemyHpDamageHits).toBe(1);
    expect(preSpawn.predicted.enemyToughnessDamageHits).toBe(1);
    expect(preSpawn.predicted.targetBuffAndElementEvents).toBe(1);
    expect(preSpawn.predicted.targetContactFreezes).toBe(1);
    expect(preSpawn.predicted.petAiEarlyEvents).toBe(1);

    // Even when compareBuffAndMarkLifecycles is queried on [8240, 23380), full-prefix pre-spawn stays non-zero!
    const buffComp = compareBuffAndMarkLifecycles({
      log: { events: [] },
      round,
      report,
      targetEnemy: round.enemies[0],
      targetAvailableAtMs: 5000,
      windowStartMs: 8240,
      windowEndMs: 23380,
    });
    expect(buffComp.preSpawnPredictedTargetEvents).toBe(1);
    expect(buffComp.preSpawn.predicted.targetContactFreezes).toBe(1);
  });

  it('reports truncated prefix boundaries honestly instead of falsely labeling full requested window', () => {
    // Disjoint early failure (e.g. 34890 stopping at 16520ms before [22220, 47460))
    const beforeStart = evaluateWindowCoverage({
      requestedStartMs: 22220,
      requestedEndMs: 47460,
      executedStartMs: 0,
      executedEndMs: 16520,
      totalRequestedInputs: 40,
      passingInputs: 7,
      comparableInputsInRequestedWindow: 0,
      totalInputsInRequestedWindow: 18,
    });
    expect(beforeStart.status).toBe('truncated-before-window-start');
    expect(beforeStart.truncated).toBe(true);
    expect(beforeStart.comparableWindow).toBeNull();
    expect(beforeStart.comparableDurationMs).toBe(0);
    expect(beforeStart.comparableTimeCoverageRatio).toBe(0);

    // Partial in-window coverage (e.g. stops mid-window at 31000ms inside [22220, 47460))
    const partial = evaluateWindowCoverage({
      requestedStartMs: 22220,
      requestedEndMs: 47460,
      executedStartMs: 22220,
      executedEndMs: 31000,
      totalRequestedInputs: 18,
      passingInputs: 6,
      comparableInputsInRequestedWindow: 6,
      totalInputsInRequestedWindow: 18,
    });
    expect(partial.status).toBe('partial-window-truncated');
    expect(partial.truncated).toBe(true);
    expect(partial.comparableWindow).toEqual({ startMs: 22220, endMs: 31000 });
    expect(partial.comparableDurationMs).toBe(8780);
    expect(partial.comparableTimeCoverageRatio).toBeCloseTo(8780 / 25240, 4);
  });

  it('reuses prepareCnRecoveredAbyssOptions 3-module companion guard and rejects/marks partial pet modules instead of falling back to []', () => {
    const basicSub0 = {
      sub_module_id: 0,
      attrs: {
        attrs: [1, 3, 5, 7, 8, 229, 230].map(attr_id => ({ attr_id, attr_val: attr_id === 7 ? 500 : 10000 })),
      },
      skills: { skills: [] },
    };
    const makePetArgs = (modules, preparedCompanion) => ({
      round: {
        combatants: [{ unitId: 'hero-1', configurationId: 109002, name: '夏儿', slot: 1 }],
        companions: [{
          unitId: 'pet-1',
          ownerUnitId: 'hero-1',
          configurationId: 500933,
          name: '测试奇波',
          slot: 1,
          petSnapshot: { lv: 60, inherent_skills: [{ skill_slot: 206, skill_id: 5009332 }] },
          sourceAttributes: modules,
        }],
        enemies: [{ unitId: 'boss-1', enemyId: 310055, name: '滚地犰' }],
      },
      log: { events: [] },
      records: [],
      actions: [],
      catalog: { sourceSnapshotId: 'cn-pc-3217420-planning' },
      petSources: new Map([[500933, {
        slots: { 205: { skillId: 5009331 }, 206: { skillId: 5009332 } },
        attributeSource: { battleInfo: [{ attrVal: 1 }, { attrVal: 7 }] },
      }]]),
      preparedAbyssOpts: { recoveredAbyssCasts: { companions: [preparedCompanion] } },
      profileBefore: 0,
      createCnPlanningActionDraft: () => null,
      getCnPetCommandAction: () => null,
      inspectCnOpeningAttributeModules,
    });

    // Missing module 5 -> preparedCompanion === null -> excluded from petDeployments, marked pending
    const critMissingMod5 = new Map();
    const resMissingMod5 = buildAuditedPetDeployments({
      ...makePetArgs([{ module_type: 4, sub_modules: [basicSub0] }, { module_type: 6, sub_modules: [] }], null),
      critRateByPet: critMissingMod5,
    });
    expect(resMissingMod5.petDeployments).toEqual([]);
    expect(resMissingMod5.petOpeningPanelAudit.status).toBe('partial-pending-incomplete-pet-modules');
    expect(resMissingMod5.incompleteCompanions).toHaveLength(1);
    expect(resMissingMod5.incompleteCompanions[0]).toMatchObject({
      petId: 500933,
      status: 'pending-incomplete-opening-modules',
      missingTypes: [5],
      preparedCompanionPresent: false,
    });
    expect(critMissingMod5.size).toBe(0);

    // Missing module 6 under strictPetOpeningModules -> throws explicit error instead of sneaking [] into Worker
    expect(() => buildAuditedPetDeployments({
      ...makePetArgs([{ module_type: 4, sub_modules: [basicSub0] }, { module_type: 5, sub_modules: [] }], null),
      strictPetOpeningModules: true,
    })).toThrow(/缺少模块 6/);

    // Complete 3 modules [4, 5, 6] + preparedCompanion present -> reuses verified float32 panel & module 5 skills
    const critComplete = new Map();
    const resComplete = buildAuditedPetDeployments({
      ...makePetArgs(
        [
          { module_type: 4, sub_modules: [basicSub0] },
          { module_type: 5, sub_modules: [{ sub_module_id: 0, skills: { skills: [{ skill_id: 5101201, skill_lv: 1 }] } }] },
          { module_type: 6, sub_modules: [] },
        ],
        {
          ownerCharacterId: 109002,
          petId: 500933,
          capturedModuleSkills: [{ moduleType: 5, subModuleId: 0, skillId: 5101201, skillLv: 1 }],
          panel: { attributes: [{ id: 1, effectiveValue: 1234.5 }, { id: 7, effectiveValue: 500 }] },
        },
      ),
      critRateByPet: critComplete,
    });
    expect(resComplete.incompleteCompanions).toEqual([]);
    expect(resComplete.petOpeningPanelAudit.status).toBe('complete-verified-3-modules');
    expect(resComplete.petDeployments).toEqual([
      {
        ownerActorId: 'actor-109002',
        petId: 500933,
        petLevel: 60,
        initialSp: 0,
        signatureLevel: undefined,
        capturedModuleSkills: [{ moduleType: 5, subModuleId: 0, skillId: 5101201, skillLv: 1 }],
        combatAttributes: { 1: 1234.5, 7: 500 },
      },
    ]);
    expect(critComplete.get('pet:109002:500933')).toBe(500);
  });

  it('resolves same-receiver op=2/3 via active instanceId, enforces stack parity, separates op=2/op=3 cause-pending alignment from strict remove/expiry/refresh, and blocks missing-instance / cross-hero backfill / alias re-pairing', () => {
    const round = makeBaseRound();

    // 1) Pre-window op=1 on Pet A (obs-p1) and Hero 1 (obs-h1), matching stack transition 1->2 on Pet A,
    //    bare op=3 equal-layer sync -> updateAlignment (NOT strict refresh!), explicit refreshProven -> strict refresh,
    //    and op=2 on both -> strict apply(1) + refresh(1) + stack(1) = 3, while op=2 stays cause-pending in terminationAlignment.
    const log = {
      events: [
        { type: 'buff', axisMs: 100, targetId: 'pet-u1', buffId: 7001, instanceId: 'obs-p1', sourceLine: 1, payload: { op: 1, buff: { layer: 1 } } },
        { type: 'buff', axisMs: 1200, targetId: 'pet-u1', buffId: null, instanceId: 'obs-p1', sourceLine: 2, payload: { op: 3, buff: { layer: 1 } } },
        { type: 'buff', axisMs: 1400, targetId: 'pet-u1', buffId: null, instanceId: 'obs-p1', sourceLine: 3, payload: { op: 3, buff: { layer: 2 } } },
        { type: 'buff', axisMs: 1600, targetId: 'pet-u1', buffId: null, instanceId: 'obs-p1', sourceLine: 4, payload: { op: 2 } },
        { type: 'buff', axisMs: 1100, targetId: 'hero-u1', buffId: 7001, instanceId: 'obs-h1', sourceLine: 5, payload: { op: 1, buff: { layer: 1 } } },
        { type: 'buff', axisMs: 1300, targetId: 'hero-u1', buffId: null, instanceId: 'obs-h1', sourceLine: 6, payload: { op: 3, buff: { layer: 1 } }, refreshProven: true },
        { type: 'buff', axisMs: 1500, targetId: 'hero-u1', buffId: null, instanceId: 'obs-h1', sourceLine: 7, payload: { op: 2 } },
        // op=9 is native Curse DoT end-damage trigger, NOT general buff expiry -> stays out of strict expiry
        { type: 'buff', axisMs: 1650, targetId: 'hero-u1', buffId: 7009, instanceId: 'obs-h2', sourceLine: 8, payload: { op: 9 } },
        // Orphan op=2 without prior op=1 -> unresolved
        { type: 'buff', axisMs: 1700, targetId: 'pet-u2', buffId: null, instanceId: 'obs-orphan', sourceLine: 9, payload: { op: 2 } },
      ],
    };

    const report = {
      nativePets: {
        instances: [
          { instanceId: 'pet:actor-109002:500001', petId: 500001, ownerActorId: 'actor-109002', name: '奇波A' },
          { instanceId: 'pet:actor-109002:500002', petId: 500002, ownerActorId: 'actor-109002', name: '奇波B' },
        ],
      },
      effects: {
        buffLifecycles: [
          { eventId: 'p-ref', timeMs: 1200, operation: 'refresh', elementId: 7001, targetKind: 'kibo', targetId: 'pet:actor-109002:500001', ownerActorId: 'actor-109002', petId: 500001, instanceId: 'pred-kibo-a|interval:1', stackBefore: 1, stackAfter: 1 },
          { eventId: 'p-stk', timeMs: 1400, operation: 'stack', elementId: 7001, targetKind: 'kibo', targetId: 'pet:actor-109002:500001', ownerActorId: 'actor-109002', petId: 500001, instanceId: 'pred-kibo-a|interval:1', stackBefore: 1, stackAfter: 2 },
          { eventId: 'p-rem', timeMs: 1600, operation: 'remove', elementId: 7001, targetKind: 'kibo', targetId: 'pet:actor-109002:500001', ownerActorId: 'actor-109002', petId: 500001, instanceId: 'pred-kibo-a|interval:1', stackBefore: 2, stackAfter: 0 },
          { eventId: 'h-app', timeMs: 1100, operation: 'apply', elementId: 7001, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'pred-hero-1|interval:1', stackBefore: 0, stackAfter: 1 },
          { eventId: 'h-ref', timeMs: 1300, operation: 'refresh', elementId: 7001, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'pred-hero-1|interval:1', stackBefore: 1, stackAfter: 1 },
          { eventId: 'h-exp', timeMs: 1500, operation: 'expiry', elementId: 7001, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'pred-hero-1|interval:1', stackBefore: 1, stackAfter: 0 },
          { eventId: 'h2-exp', timeMs: 1650, operation: 'expiry', elementId: 7009, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'pred-hero-2|interval:1', stackBefore: 1, stackAfter: 0 },
          // Pet B decoy must NEVER match hero or Pet A
          { eventId: 'pb-rem', timeMs: 1600, operation: 'remove', elementId: 7001, targetKind: 'kibo', targetId: 'pet:actor-109002:500002', ownerActorId: 'actor-109002', petId: 500002, instanceId: 'pred-kibo-b|interval:1', stackBefore: 1, stackAfter: 0 },
        ],
      },
    };

    const res = compareBuffAndMarkLifecycles({
      log,
      round,
      report,
      targetEnemy: round.enemies[0],
      windowStartMs: 1000,
      windowEndMs: 2000,
    });

    expect(res.byOperation.apply).toMatchObject({ observed: 1, predicted: 1, matched: 1 });
    expect(res.byOperation.refresh).toMatchObject({ observed: 1, predicted: 2, matched: 1 });
    expect(res.byOperation.stack).toMatchObject({ observed: 1, predicted: 1, matched: 1 });
    expect(res.byOperation.remove).toMatchObject({ observed: 0, predicted: 2, matched: 0 });
    expect(res.byOperation.expiry).toMatchObject({ observed: 0, predicted: 2, matched: 0 });
    expect(res.strictMatchedCount).toBe(3);
    expect(res.matchedCount).toBe(3);
    expect(res.updateAlignment).toMatchObject({
      observedUpdatePendingCount: 1,
      predictedRefreshCount: 2,
      alignedCausePendingCount: 1,
    });
    expect(res.terminationAlignment.observedTerminationPendingCount).toBe(2);
    expect(res.terminationAlignment.alignedCausePendingCount).toBe(2);
    expect(res.terminationAlignment.byPredictedTerminationOp.remove).toMatchObject({ predicted: 2, strictMatched: 0, terminationAlignedCausePending: 1 });
    expect(res.terminationAlignment.byPredictedTerminationOp.expiry).toMatchObject({ predicted: 2, strictMatched: 0, terminationAlignedCausePending: 1 });
    expect(res.unresolvedObservedReasonCounts['dot-end-trigger-op9-not-general-expiry']).toBe(1);
    expect(res.unresolvedObservedReasonCounts['missing-observed-element-id-for-op']).toBe(1);
    expect(res.matchedSamples.every(m => m.observed.receiverKey === m.predicted.receiverKey)).toBe(true);
    expect(res.matchedSamplesByOperation.stack).toHaveLength(1);
    expect(res.matchedSamplesByOperation.refresh).toHaveLength(1);
  });

  it('rejects Finding 1 counterexamples: stack/refresh layer mismatch, missing instanceId, remove<->expiry swap, cross-hero shared uniqueId backfill, and alias re-pairing while keeping distinct cross-projection instances', () => {
    const twoHeroRound = {
      combatants: [
        { unitId: 'hero-a', configurationId: 109002, name: '夏儿', slot: 1 },
        { unitId: 'hero-b', configurationId: 101008, name: '佩佩', slot: 2 },
      ],
      companions: [],
      enemies: [{ unitId: 'boss-1', enemyId: 310055, name: '滚地犰' }],
    };

    // Counterexample 1: same element/entity/time, obs stack 1->4 vs pred 1->2 + obs refresh layer 4 vs pred layer 1 (like 34890 el 950)
    const stackMismatchRes = compareBuffAndMarkLifecycles({
      log: {
        events: [
          { type: 'buff', axisMs: 100, targetId: 'hero-a', buffId: 950, instanceId: 'u-950', sourceLine: 1, payload: { op: 1, buff: { layer: 1 } } },
          { type: 'buff', axisMs: 500, targetId: 'hero-a', buffId: null, instanceId: 'u-950', sourceLine: 2, payload: { op: 3, buff: { layer: 4 } } },
          { type: 'buff', axisMs: 800, targetId: 'hero-a', buffId: null, instanceId: 'u-950', sourceLine: 3, payload: { op: 3, buff: { layer: 4 } }, refreshProven: true },
        ],
      },
      round: twoHeroRound,
      report: {
        effects: {
          buffLifecycles: [
            { eventId: 'p1', timeMs: 100, operation: 'apply', elementId: 950, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'p-950|interval:1', stackBefore: 0, stackAfter: 1 },
            { eventId: 'p2', timeMs: 500, operation: 'stack', elementId: 950, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'p-950|interval:1', stackBefore: 1, stackAfter: 2 },
            { eventId: 'p3', timeMs: 800, operation: 'refresh', elementId: 950, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'p-950|interval:1', stackBefore: 1, stackAfter: 1 },
          ],
        },
      },
      targetEnemy: twoHeroRound.enemies[0],
      windowStartMs: 0,
      windowEndMs: 2000,
    });
    expect(stackMismatchRes.byOperation.apply.matched).toBe(1);
    expect(stackMismatchRes.byOperation.stack.matched).toBe(0);
    expect(stackMismatchRes.byOperation.refresh.matched).toBe(0);
    expect(stackMismatchRes.strictMatchedCount).toBe(1);
    expect(stackMismatchRes.stackMismatchRejectionsCount).toBe(2);

    // Counterexample 2: cfg_id without observed instanceId MUST NOT match apply
    const missingObsInstRes = compareBuffAndMarkLifecycles({
      log: {
        events: [
          { type: 'buff', axisMs: 200, targetId: 'hero-a', buffId: 7001, instanceId: null, sourceLine: 10, payload: { op: 1, buff: { layer: 1 } } },
        ],
      },
      round: twoHeroRound,
      report: {
        effects: {
          buffLifecycles: [
            { eventId: 'pa', timeMs: 200, operation: 'apply', elementId: 7001, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'p-7001|interval:1', stackBefore: 0, stackAfter: 1 },
          ],
        },
      },
      targetEnemy: twoHeroRound.enemies[0],
      windowStartMs: 0,
      windowEndMs: 2000,
    });
    expect(missingObsInstRes.matchedCount).toBe(0);
    expect(missingObsInstRes.byOperation.apply.matched).toBe(0);
    expect(missingObsInstRes.unresolvedObservedReasonCounts['missing-observed-instance-id']).toBe(1);

    // Counterexample 3: explicit obs expiry vs pred remove MUST NOT swap
    const noSwapTerminationRes = compareBuffAndMarkLifecycles({
      log: {
        events: [
          { type: 'buff', axisMs: 100, targetId: 'hero-a', buffId: 7001, instanceId: 'u-1', sourceLine: 1, payload: { op: 1, buff: { layer: 1 } } },
          { type: 'buff', axisMs: 900, targetId: 'hero-a', buffId: null, instanceId: 'u-1', sourceLine: 2, payload: { op: 2 }, terminationCause: 'expiry' },
        ],
      },
      round: twoHeroRound,
      report: {
        effects: {
          buffLifecycles: [
            { eventId: 'pa', timeMs: 100, operation: 'apply', elementId: 7001, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'p-1|interval:1', stackBefore: 0, stackAfter: 1 },
            { eventId: 'pr', timeMs: 900, operation: 'remove', elementId: 7001, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'p-1|interval:1', stackBefore: 1, stackAfter: 0 },
          ],
        },
      },
      targetEnemy: twoHeroRound.enemies[0],
      windowStartMs: 0,
      windowEndMs: 2000,
    });
    expect(noSwapTerminationRes.byOperation.apply.matched).toBe(1);
    expect(noSwapTerminationRes.byOperation.expiry.matched).toBe(0);
    expect(noSwapTerminationRes.byOperation.remove.matched).toBe(0);
    expect(noSwapTerminationRes.terminationCauseRejectionsCount).toBe(1);

    // Counterexample 4a: Hero A add + Hero B null-cfg update sharing same uniqueId must NOT backfill or match Hero B stack
    const crossHeroUniqueIdRes = compareBuffAndMarkLifecycles({
      log: {
        events: [
          { type: 'buff', axisMs: 100, targetId: 'hero-a', buffId: 7001, instanceId: 'shared-uid-1', sourceLine: 1, payload: { op: 1, buff: { layer: 1 } } },
          { type: 'buff', axisMs: 500, targetId: 'hero-b', buffId: null, instanceId: 'shared-uid-1', sourceLine: 2, payload: { op: 3, buff: { layer: 2 } } },
        ],
      },
      round: twoHeroRound,
      report: {
        effects: {
          buffLifecycles: [
            { eventId: 'ha', timeMs: 100, operation: 'apply', elementId: 7001, targetKind: 'actor', targetId: 'actor-109002', instanceId: 'ha-1|interval:1', stackBefore: 0, stackAfter: 1 },
            { eventId: 'hb', timeMs: 500, operation: 'stack', elementId: 7001, targetKind: 'actor', targetId: 'actor-101008', instanceId: 'hb-1|interval:1', stackBefore: 1, stackAfter: 2 },
          ],
        },
      },
      targetEnemy: twoHeroRound.enemies[0],
      windowStartMs: 0,
      windowEndMs: 2000,
    });
    expect(crossHeroUniqueIdRes.byOperation.apply.matched).toBe(1);
    expect(crossHeroUniqueIdRes.byOperation.stack.matched).toBe(0);
    expect(crossHeroUniqueIdRes.unresolvedObservedReasonCounts['missing-observed-element-id-for-op']).toBe(1);

    // Counterexample 4b: cross-projection keeps two genuinely distinct instances (distinct eventIds)
    const distinctCrossProjRes = compareBuffAndMarkLifecycles({
      log: { events: [] },
      round: twoHeroRound,
      report: {
        timelineReview: {
          enemy: { id: 'boss-1', name: '滚地犰' },
          effectIntervals: [{
            intervalId: 'enemy|boss-1|7002|interval:1:phase:0',
            instanceKey: 'enemy|boss-1|7002|copy1',
            effectId: 'ast_7002.asset',
            targetKind: 'enemy',
            targetId: 'boss-1',
            lifecycleEvents: [{ eventId: 'ev-inst-1', type: 'EFFECT_APPLIED', timeMs: 300, stackBefore: 0, stackAfter: 1 }],
          }],
        },
        effects: {
          loadoutLifecycle: [{
            eventId: 'ev-inst-2',
            type: 'EFFECT_APPLIED',
            timeMs: 300,
            targetKind: 'enemy',
            targetId: 'boss-1',
            effectId: 'ast_7002.asset',
            instanceKey: 'enemy|boss-1|7002|copy2',
            sourceIdentity: { elementConfigId: 7002 },
            stackBefore: 0,
            stackAfter: 1,
          }],
        },
      },
      targetEnemy: twoHeroRound.enemies[0],
      windowStartMs: 0,
      windowEndMs: 2000,
    });
    expect(distinctCrossProjRes.predictedCount).toBe(2);
    expect(distinctCrossProjRes.duplicateProjectionCount).toBe(0);

    // Counterexample 4c: alias projection of same lifecycle (missing distinct eventId/instanceKey) is deduped so obs-2 cannot re-pair to same lifecycle
    const aliasDedupRes = compareBuffAndMarkLifecycles({
      log: {
        events: [
          { type: 'buff', axisMs: 300, targetId: 'hero-a', buffId: 7002, instanceId: 'obs-1', sourceLine: 1, payload: { op: 1, buff: { layer: 1 } } },
          { type: 'buff', axisMs: 300, targetId: 'hero-a', buffId: 7002, instanceId: 'obs-2', sourceLine: 2, payload: { op: 1, buff: { layer: 1 } } },
        ],
      },
      round: twoHeroRound,
      report: {
        effects: {
          buffLifecycles: [{
            eventId: 'ev-canon-1',
            timeMs: 300,
            operation: 'apply',
            elementId: 7002,
            targetKind: 'actor',
            targetId: 'actor-109002',
            instanceKey: 'actor|actor-109002|7002',
            instanceId: 'actor|actor-109002|7002|interval:1',
            stackBefore: 0,
            stackAfter: 1,
          }],
          loadoutLifecycle: [{
            type: 'EFFECT_APPLIED',
            timeMs: 300,
            targetKind: 'actor',
            targetId: 'actor-109002',
            effectId: 'ast_7002.asset',
            sourceIdentity: { elementConfigId: 7002 },
            stackAfter: 1,
          }],
        },
      },
      targetEnemy: twoHeroRound.enemies[0],
      windowStartMs: 0,
      windowEndMs: 2000,
    });
    expect(aliasDedupRes.predictedCount).toBe(1);
    expect(aliasDedupRes.duplicateProjectionCount).toBe(1);
    expect(aliasDedupRes.matchedCount).toBe(1);
  });

  it('locates unique failed action or reports unknown boundary for unbisected failed --full-only runs instead of emitting fake full execution coverage and blaming the last action', () => {
    const subset = Array.from({ length: 24 }, (_, idx) => ({
      id: `log-cast-${idx}`,
      type: idx === 7 ? 'skill' : 'normal',
      actorCharacterId: 109002,
      skillId: 10900201,
      startMs: idx === 7 ? 12660 : idx === 23 ? 26060 : idx * 1000,
    }));

    // Case A: 34870-like error uniquely identifies 12660ms input #8 (index 7), not last action 26060ms (index 23)
    const located34870 = locateRejectedActionInSubset({
      error: '12660ms的战技输入未经过来源许可窗口；下个已观测许可时点为12700ms',
      subset,
    });
    expect(located34870.index).toBe(7);
    expect(located34870.action.id).toBe('log-cast-7');
    expect(located34870.locationStatus).toBe('unique-error-match');

    const cov34870 = evaluateUnverifiedFailureCoverage({
      requestedStartMs: 0,
      requestedEndMs: 60000,
      totalRequestedInputs: subset.length,
      failedActionLocation: located34870,
    });
    expect(cov34870).toMatchObject({
      status: 'failed-no-usable-report',
      truncated: true,
      hasUsableReport: false,
      executedWindow: null,
      comparableWindow: null,
      comparableDurationMs: 0,
      comparableTimeCoverageRatio: 0,
      passingInputCount: null,
      verifiedPassingInputCount: 0,
      passingInputUpperBound: 7,
      totalRequestedInputCount: 24,
      failedActionIndex: 7,
      failedActionLocationStatus: 'unique-error-match',
    });

    // Case B: Unlocated error (e.g. switch input-ignore without timestamp) keeps unknown boundary instead of blaming index 23
    const unlocated = locateRejectedActionInSubset({
      error: 'CN owner switch is blocked by its executed source input-ignore handle',
      subset,
    });
    expect(unlocated.index).toBeNull();
    expect(unlocated.action).toBeNull();
    expect(unlocated.locationStatus).toBe('unknown-unbisected-failure');

    const covUnknown = evaluateUnverifiedFailureCoverage({
      requestedStartMs: 0,
      requestedEndMs: 69160,
      totalRequestedInputs: subset.length,
      failedActionLocation: unlocated,
    });
    expect(covUnknown.passingInputCount).toBeNull();
    expect(covUnknown.passingInputUpperBound).toBeNull();
    expect(covUnknown.failedActionIndex).toBeNull();
    expect(covUnknown.executedWindow).toBeNull();
    expect(covUnknown.comparableWindow).toBeNull();
  });

  it('excludes calculator holding-mark proxies across all projections even at matching 1 stack while preserving real 1-stack / stack-increase matches in matchedSamplesByOperation', () => {
    const round = {
      combatants: [{ unitId: 'hero-101010', configurationId: 101010, name: '涂山小玉', slot: 1 }],
      companions: [],
      enemies: [{ unitId: 'boss-1', enemyId: 310055, name: '滚地犰' }],
    };

    // Observed cfg 750 (wind mark 1 stack like 34890 line 458527), cfg 950 (light mark 4 stacks like line 458425),
    // and real hero buff 700029 (1 stack apply + 1->2 stack increase) plus >20 preceding real apply decoys.
    const decoys = Array.from({ length: 22 }, (_, i) => ({
      obs: { type: 'buff', axisMs: 100 + i * 10, targetId: 'hero-101010', buffId: 80000 + i, instanceId: `obs-d-${i}`, sourceLine: 10 + i, payload: { op: 1, buff: { layer: 1 } } },
      pred: { eventId: `ev-d-${i}`, timeMs: 100 + i * 10, operation: 'apply', elementId: 80000 + i, targetKind: 'actor', targetId: 'actor-101010', instanceId: `actor|actor-101010|${80000 + i}|interval:1`, stackBefore: 0, stackAfter: 1 },
    }));

    const res = compareBuffAndMarkLifecycles({
      log: {
        events: [
          ...decoys.map(d => d.obs),
          // 1-stack observed wind holding mark & remove (op=2)
          { type: 'buff', axisMs: 23880, targetId: 'hero-101010', buffId: 750, instanceId: 'obs-750', sourceLine: 458527, payload: { op: 1, buff: { layer: 1 } } },
          { type: 'buff', axisMs: 24500, targetId: 'hero-101010', buffId: null, instanceId: 'obs-750', sourceLine: 458600, payload: { op: 2 } },
          // 4-stack observed light holding mark
          { type: 'buff', axisMs: 22000, targetId: 'hero-101010', buffId: 950, instanceId: 'obs-950', sourceLine: 458400, payload: { op: 1, buff: { layer: 1 } } },
          { type: 'buff', axisMs: 22613, targetId: 'hero-101010', buffId: null, instanceId: 'obs-950', sourceLine: 458425, payload: { op: 3, buff: { layer: 4 } } },
          // Real native element 700029 with 1-stack apply & 1->2 stack increase
          { type: 'buff', axisMs: 24000, targetId: 'hero-101010', buffId: 700029, instanceId: 'obs-real', sourceLine: 458550, payload: { op: 1, buff: { layer: 1 } } },
          { type: 'buff', axisMs: 24200, targetId: 'hero-101010', buffId: null, instanceId: 'obs-real', sourceLine: 458580, payload: { op: 3, buff: { layer: 2 } } },
        ],
      },
      round,
      report: {
        timelineReview: {
          effectIntervals: [
            // Even when timelineReview still holds cn-mark:wind:holding (for UI!), comparator MUST exclude it
            {
              intervalId: 'actor|actor-101010|cn-mark:wind:holding|interval:1:phase:0',
              instanceKey: 'actor|actor-101010|cn-mark:wind:holding',
              effectId: 'cn-mark:wind:holding',
              targetKind: 'actor',
              targetId: 'actor-101010',
              lifecycleEvents: [
                { eventId: 'tr-proxy-750-app', type: 'EFFECT_APPLIED', timeMs: 23720, stackBefore: 0, stackAfter: 1 },
                { eventId: 'tr-proxy-750-rem', type: 'EFFECT_REMOVED', timeMs: 24500, stackBefore: 1, stackAfter: 0 },
              ],
            },
          ],
          details: {
            'actor|actor-101010|cn-mark:wind:holding|interval:1:phase:0': { sourceElementId: 750, targetName: '涂山小玉' },
          },
        },
        effects: {
          buffLifecycles: [
            ...decoys.map(d => d.pred),
            // Proxy in buffLifecycles too -> must be excluded cleanly
            {
              eventId: 'actor/actor-101010/cn-mark:light:holding/verified-calculator|EFFECT_APPLIED|22000|1',
              timeMs: 22000,
              operation: 'apply',
              effectId: 'cn-mark:light:holding',
              elementId: 950,
              targetKind: 'actor',
              targetId: 'actor-101010',
              instanceId: 'actor|actor-101010|cn-mark:light:holding|interval:1',
              stackBefore: 0,
              stackAfter: 1,
            },
            {
              eventId: 'actor/actor-101010/cn-mark:light:holding/verified-calculator|EFFECT_REFRESHED|22613|1',
              timeMs: 22613,
              operation: 'refresh',
              effectId: 'cn-mark:light:holding',
              elementId: 950,
              targetKind: 'actor',
              targetId: 'actor-101010',
              instanceId: 'actor|actor-101010|cn-mark:light:holding|interval:1',
              stackBefore: 1,
              stackAfter: 1,
            },
            // Real 700029 matches cleanly!
            { eventId: 'real-app', timeMs: 24000, operation: 'apply', elementId: 700029, targetKind: 'actor', targetId: 'actor-101010', instanceId: 'actor|actor-101010|700029|interval:1', stackBefore: 0, stackAfter: 1 },
            { eventId: 'real-stk', timeMs: 24200, operation: 'stack', elementId: 700029, targetKind: 'actor', targetId: 'actor-101010', instanceId: 'actor|actor-101010|700029|interval:1', stackBefore: 1, stackAfter: 2 },
          ],
          loadoutLifecycle: [
            {
              eventId: 'lo-proxy-750',
              type: 'EFFECT_APPLIED',
              timeMs: 23720,
              targetKind: 'actor',
              targetId: 'actor-101010',
              effectId: 'cn-mark:wind:holding',
              sourceIdentity: { elementConfigId: 750 },
              stackBefore: 0,
              stackAfter: 1,
            },
          ],
        },
      },
      targetEnemy: round.enemies[0],
      windowStartMs: 0,
      windowEndMs: 25000,
    });

    // Proxies excluded across ALL projections -> 0 proxy matches, 0 proxy termination alignments, 0 proxy stack mismatches!
    expect(res.excludedProxyPredictedCount).toBe(5);
    expect(res.stackMismatchRejectionsCount).toBe(0);
    expect(res.terminationAlignment.alignedCausePendingCount).toBe(0);
    // Only the 22 real decoys + real 700029 apply (23) and real 700029 stack (1) matched = 24
    expect(res.byOperation.apply.matched).toBe(23);
    expect(res.byOperation.stack.matched).toBe(1);
    expect(res.strictMatchedCount).toBe(24);
    expect(res.matchedSamples).toHaveLength(20);
    // matchedSamplesByOperation exposes actual stack match separately without being crowded out by first-20 apply matches!
    expect(res.matchedSamplesByOperation.stack).toHaveLength(1);
    expect(res.matchedSamplesByOperation.stack[0].observed.elementId).toBe(700029);
    expect(res.matchedSamplesByOperation.stack[0].observed.stackBefore).toBe(1);
    expect(res.matchedSamplesByOperation.stack[0].observed.stacks).toBe(2);
  });
});
