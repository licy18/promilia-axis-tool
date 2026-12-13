import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const ROOT = resolve(process.cwd());

function buildCultivatedDraft(createCnSearchDraft, windowMs = 15000) {
  const draft = createCnSearchDraft({ windowMs });
  const pet = (petId, level, attrId, geneId) => ({
    petId,
    petLevel: 33,
    signatureLevel: 1,
    initialSp: 100,
    petFavorabilityLevel: level,
    potentialLevelsByAttrId: { [attrId]: 4 },
    geneSlots: [{ slot: 1, geneId, geneLevel: 0 }],
  });
  Object.assign(draft.projectTransport, {
    cnPlanningBaselinesByCharacter: {
      112002: { heroFavorabilityLevel: 5 },
      101010: { heroFavorabilityLevel: 4 },
      109002: { heroFavorabilityLevel: 7 },
    },
    cnPlanningPetByCharacter: {
      112002: pet(500399, 6, 1, 532091),
      101010: pet(500185, 1, 1, 533076),
      109002: pet(500537, 8, 1, 533041),
    },
    cnHomeTotems: { levelsByBuildId: { 140010: 10 } },
    cnPetCodex: { mode: 'manual', claimedRewardIdsBySpeciesId: { 500537: [1337] } },
  });
  return draft;
}

function stripEvalPerformance({ performance, ...rest }) {
  return rest;
}

function stripReportVolatility(report) {
  if (!report) return report;
  const { performance, inputPath, ...rest } = report;
  return rest;
}

describe.sequential('公测 3217420 热路径与静态上下文缓存零漂移与失效 Parity', () => {
  let createCnNodeSources;
  let createCnSearchDraft;
  let createCnSearchEvaluator;
  let createCnSearchPlanningOptions;
  let createCnPlanningWorkerRuntime;
  let createCnPlanningActionDraft;
  let startSources;
  let draft;
  let baseOpts;
  let warmRuntime;
  let warmBase;

  const createWorkerRuntime = () => createCnPlanningWorkerRuntime({
    loadCharacterSource: async id => (await startSources({ characterIds: [id], petIds: [] })).characters[0],
    loadPetSource: async id => (await startSources({ characterIds: [], petIds: [id] })).pets[0],
    loadLoadout: async () => (await startSources({ characterIds: [], petIds: [], needsLoadout: true })).loadout,
  });

  async function assertWorkerCases(cases) {
    for (const [label, req, flags] of cases) {
      const warm = await warmRuntime(req);
      const cold = await createWorkerRuntime()({ ...req, id: `cold-${req.id}` });
      expect(warm.ok, `${label} warm failed: ${warm.error}`).toBe(true);
      expect(cold.ok, `${label} cold failed: ${cold.error}`).toBe(true);
      if (flags.expectHotPrepare) {
        expect(warm.performance.prepareInputMs, `${label} expected cached static prepare < 25ms`).toBeLessThan(25);
      }
      if (flags.expectColdPrepare) {
        expect(warm.report.hashes.input, `${label} input hash should change from baseline`).not.toBe(warmBase.report.hashes.input);
      }
      if (label === 'invalidate-crit-0') {
        expect(warm.report.criticalConfiguration?.mode).toBe(0);
        expect(warm.report.damageCurve.total).toBe(13175);
      }
      if (flags.expectTimeline) {
        expect(warm.report.actions).toEqual(cold.report.actions);
        expect(warm.report.displayFacts).toEqual(cold.report.displayFacts);
        expect(warm.report.normalContinuations).toEqual(cold.report.normalContinuations);
      } else {
        expect(stripReportVolatility(warm.report), `${label} report parity mismatch`).toEqual(stripReportVolatility(cold.report));
      }
    }
  }

  beforeAll(async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    [
      { createCnNodeSources, createCnSearchDraft },
      { createCnSearchEvaluator },
      { createCnSearchPlanningOptions },
      { createCnPlanningWorkerRuntime },
      { createCnPlanningActionDraft },
    ] = await Promise.all([
      import('../../cn-search/cnSearchNodeEntry'),
      import('../../cn-search/cnSearchEvaluator'),
      import('../../cn-search/cnWorkbenchExport'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../domain/cnPlanningDraft'),
    ]);
    startSources = createCnNodeSources(ROOT);
    draft = buildCultivatedDraft(createCnSearchDraft, 15000);
    baseOpts = createCnSearchPlanningOptions(draft, draft.actionDrafts);
    warmRuntime = createWorkerRuntime();
    warmBase = await warmRuntime({ id: 'w-base', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: baseOpts });
    expect(warmBase.ok, warmBase.error).toBe(true);
    expect(warmBase.report.damageCurve.total).toBe(13595);
  }, 60000);

  afterAll(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('keeps warm search evaluator (static context + switch-prefix checkpoints) bit-identical to cold', async () => {
    const warmEval = await createCnSearchEvaluator({
      draft,
      startSources,
      reuseStaticContext: true,
      cacheSize: 0,
    });
    const runCold = async actions => {
      const coldEval = await createCnSearchEvaluator({
        draft,
        startSources,
        reuseStaticContext: false,
        cacheSize: 0,
      });
      return coldEval(actions);
    };

    const baseActions = draft.actionDrafts;
    const postSwitchShift = baseActions.map((action, idx) =>
      idx === baseActions.length - 1 ? { ...action, id: `${action.id}-shift`, startMs: action.startMs + 20 } : action
    );
    const truncated = baseActions.slice(0, -1);
    const withPetCommand = [
      ...baseActions,
      createCnPlanningActionDraft({ id: 'pet-cmd-12000', characterId: 109002, skillId: 10900226, startMs: 12000 }),
    ];
    const preSwitchShift = baseActions.map((action, idx) =>
      idx === 0 ? { ...action, id: `${action.id}-pre`, startMs: action.startMs + 40 } : action
    );
    const invalidOverlap = [
      ...baseActions,
      createCnPlanningActionDraft({ id: 'bad-overlap', characterId: 101010, skillId: 10101012, startMs: 4400 }),
    ];

    for (const [label, actions] of [
      ['baseline', baseActions],
      ['post-switch-shift', postSwitchShift],
      ['post-switch-truncate', truncated],
      ['post-switch-pet-command', withPetCommand],
      ['pre-switch-shift', preSwitchShift],
      ['invalid-overlap', invalidOverlap],
    ]) {
      const warm = warmEval(actions);
      const cold = await runCold(actions);
      expect(stripEvalPerformance(warm), `${label} cold vs warm mismatch`).toEqual(stripEvalPerformance(cold));
      if (warm.legal && label !== 'baseline') {
        expect(warm.performance.staticContextHit, `${label} should hit static context`).toBe(true);
      }
    }
  }, 60000);

  it('reuses static context on hot worker action edits (shift, timeline, add/reorder, trailing delete, pet command shift)', async () => {
    const shiftedActions = draft.actionDrafts.map((a, idx) =>
      idx === draft.actionDrafts.length - 1 ? { ...a, startMs: a.startMs + 20 } : a
    );
    const truncatedActions = draft.actionDrafts.slice(0, -1);
    const reorderedActions = [
      draft.actionDrafts[0],
      draft.actionDrafts[1],
      draft.actionDrafts[2],
      draft.actionDrafts[3],
      createCnPlanningActionDraft({ id: 'extra-109-normal', characterId: 109002, skillId: 10900201, startMs: 11200 }),
      draft.actionDrafts[4],
    ];
    const firstPet = baseOpts.petDeployments[0];
    const petCmdEarly = [{ id: 'pet-cmd-fixed', ownerActorId: firstPet.ownerActorId, timeMs: 400 }];
    const petCmdLate = [{ id: 'pet-cmd-fixed', ownerActorId: firstPet.ownerActorId, timeMs: 2000 }];
    await assertWorkerCases([
      ['hot-shift', { id: 'w-hot-shift', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: { ...baseOpts, actions: shiftedActions } }, { expectHotPrepare: true }],
      ['hot-delete-trailing-to-switch', { id: 'w-hot-del', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: { ...baseOpts, actions: truncatedActions } }, { expectHotPrepare: true }],
      ['hot-pet-command-400', { id: 'w-pet-400', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: { ...baseOpts, petCommands: petCmdEarly } }, {}],
      ['hot-pet-command-2000', { id: 'w-pet-2000', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: { ...baseOpts, petCommands: petCmdLate } }, {}],
      ['hot-timeline', { id: 'w-timeline', kind: 'cn-planning', bossScope: true, resultMode: 'timeline', options: { ...baseOpts, actions: shiftedActions } }, { expectTimeline: true }],
      ['hot-add-reorder', { id: 'w-reorder', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: { ...baseOpts, actions: reorderedActions } }, { expectHotPrepare: true }],
    ]);
  }, 180000);

  it('preserves baseline hashes and report parity when opening skill type or team slot order changes', async () => {
    const leadCharId = draft.actionDrafts[0].actorCharacterId;
    const makeFirst = extra => createCnPlanningActionDraft({
      id: draft.actionDrafts[0].id,
      characterId: leadCharId,
      startMs: 0,
      ...extra,
    });
    const tapActions = [makeFirst({ skillId: 11200201, normalInputMode: 'tap' }), ...draft.actionDrafts.slice(1)];
    const heavyActions = [makeFirst({ skillId: 11200210, chargeDurationMs: 600 }), ...draft.actionDrafts.slice(1)];
    const tapOpts = createCnSearchPlanningOptions(draft, tapActions);
    const heavyOpts = createCnSearchPlanningOptions(draft, heavyActions);
    const reorderedDraft = { ...draft, teamSlots: [draft.teamSlots[0], draft.teamSlots[2], draft.teamSlots[1]] };
    const reorderedOpts = createCnSearchPlanningOptions(reorderedDraft, tapActions);
    const reorderedShifted = createCnSearchPlanningOptions(reorderedDraft, tapActions.map((a, idx) =>
      idx === tapActions.length - 1 ? { ...a, startMs: a.startMs + 20 } : a
    ));
    await assertWorkerCases([
      ['hot-first-tap', { id: 'w-first-tap', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: tapOpts }, { expectHotPrepare: true }],
      ['hot-first-heavy', { id: 'w-first-heavy', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: heavyOpts }, { expectHotPrepare: true }],
      ['team-reordered', { id: 'w-reordered', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: reorderedOpts }, {}],
      ['team-reordered-hot-shift', { id: 'w-reordered-hot', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: reorderedShifted }, { expectHotPrepare: true }],
    ]);
  }, 180000);

  it('rebinds sourceInputSequence.initialEntry when an actor first skill is an on-enter skill (inputType 203)', async () => {
    const [{ createCnTeamPlanningInput, prepareCnTeamPlanningBase, bindCnTeamPlanningActions }, { createCnStaticProjectCompiler }, { snapshotRuntimeDefinition }] = await Promise.all([
      import('../../domain/cnTeamPlanning'),
      import('../../simulation/compiler/compileCnProject'),
      import('../../domain/immutableRuntimeData'),
    ]);
    const sources = (await startSources({ characterIds: baseOpts.teamSlots.map(s => Number(s.characterId)), petIds: [] })).characters;
    const enterOpts = {
      ...baseOpts,
      actions: [
        ...baseOpts.actions.slice(0, 4),
        createCnPlanningActionDraft({ id: 'explicit-enter-109', characterId: 109002, skillId: 10900221, startMs: 7200 }),
      ],
    };
    const direct = createCnTeamPlanningInput(enterOpts, sources);
    const base = snapshotRuntimeDefinition(prepareCnTeamPlanningBase({ ...enterOpts, actions: [] }, sources));
    const bound = bindCnTeamPlanningActions(enterOpts, base, sources, createCnStaticProjectCompiler(base.project, base.gameData));
    expect(bound.cnCombatContract.teamSourcesByActorId['actor-109002'].sourceInputSequence)
      .toEqual(direct.cnCombatContract.teamSourcesByActorId['actor-109002'].sourceInputSequence);
    expect(bound.cnCombatContract.teamSourcesByActorId['actor-109002'].sourceInputSequence.initialEntry).toEqual({
      policy: 'explicit-preconditions-satisfied-reference',
      sourceSlot: 203,
      prerequisitesAssumedSatisfied: true,
    });
  }, 60000);

  it('invalidates worker static context on equipment/soulessence, grade, and hero cultivation edits', async () => {
    const equipMutated = {
      ...baseOpts,
      baselinesByCharacter: {
        ...baseOpts.baselinesByCharacter,
        101010: {
          ...baseOpts.baselinesByCharacter[101010],
          nativeLoadout: 1,
          nativeEquipment: [{ id: 1010211, level: 0, quality: 1, grade: 1 }],
          soulessenceId: 10122,
          soulessenceLevel: 50,
          soulessenceRank: 2,
          soulessenceGrade: 0,
        },
      },
    };
    const gradeMutated = {
      ...baseOpts,
      baselinesByCharacter: {
        ...baseOpts.baselinesByCharacter,
        109002: { ...baseOpts.baselinesByCharacter[109002], grade: 2 },
      },
    };
    const cultivationMutated = {
      ...baseOpts,
      baselinesByCharacter: {
        ...baseOpts.baselinesByCharacter,
        112002: { ...baseOpts.baselinesByCharacter[112002], level: 70, heroFavorabilityLevel: 8, talentRank: 6 },
      },
    };
    await assertWorkerCases([
      ['invalidate-equip-soulessence', { id: 'w-eq', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: equipMutated }, { expectColdPrepare: true }],
      ['invalidate-grade', { id: 'w-grade', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: gradeMutated }, { expectColdPrepare: true }],
      ['invalidate-hero-cultivation', { id: 'w-cult', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: cultivationMutated }, { expectColdPrepare: true }],
    ]);
  }, 180000);

  it('invalidates worker static context on pet/codex, totem/favorability, enemy preset, and crit mode edits', async () => {
    const petMutated = {
      ...baseOpts,
      petDeployments: baseOpts.petDeployments.map(row =>
        row.petId === 500537 ? { ...row, petLevel: 50, signatureLevel: 3, petFavorabilityLevel: 10 } : row
      ),
      cnPetCodex: { mode: 'manual', claimedRewardIdsBySpeciesId: { 500537: [1337, 1338] } },
    };
    const totemMutated = {
      ...baseOpts,
      projectTransport: {
        ...baseOpts.projectTransport,
        cnHomeTotems: { levelsByBuildId: { 140010: 20 } },
      },
      baselinesByCharacter: Object.fromEntries(
        Object.entries(baseOpts.baselinesByCharacter).map(([id, row]) => [id, { ...row, heroFavorabilityLevel: (row.heroFavorabilityLevel ?? 0) + 1 }])
      ),
    };
    const enemyMutated = {
      ...baseOpts,
      baseline: { ...baseOpts.baseline, targetEnemyPreset: { enemyId: 310052, packId: 310052, level: 68 } },
    };
    const critNonCrit = {
      ...baseOpts,
      baseline: { ...baseOpts.baseline, ordinaryCritical: 0 },
      baselinesByCharacter: Object.fromEntries(
        Object.entries(baseOpts.baselinesByCharacter).map(([id, row]) => [id, { ...row, ordinaryCritical: 0 }])
      ),
    };
    const critRandomSeed = {
      ...baseOpts,
      baseline: { ...baseOpts.baseline, ordinaryCritical: 1, ordinaryCriticalSeed: 42 },
      baselinesByCharacter: Object.fromEntries(
        Object.entries(baseOpts.baselinesByCharacter).map(([id, row]) => [id, { ...row, ordinaryCritical: 1, ordinaryCriticalSeed: 42 }])
      ),
    };
    await assertWorkerCases([
      ['invalidate-pet-codex', { id: 'w-pet', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: petMutated }, { expectColdPrepare: true }],
      ['invalidate-totem-fav', { id: 'w-fav', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: totemMutated }, { expectColdPrepare: true }],
      ['invalidate-enemy-preset', { id: 'w-enemy', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: enemyMutated }, { expectColdPrepare: true }],
      ['invalidate-crit-0', { id: 'w-crit0', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: critNonCrit }, { expectColdPrepare: true }],
      ['invalidate-crit-1-seed', { id: 'w-crit1', kind: 'cn-planning', bossScope: true, resultMode: 'full', options: critRandomSeed }, { expectColdPrepare: true }],
    ]);
  }, 240000);
});
