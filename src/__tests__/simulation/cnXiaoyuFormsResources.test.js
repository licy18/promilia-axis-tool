import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const hero = 101010, teammate = 101003, elementId = 101010115;
const actorId = 'actor-101010';
let runtime, createRuntime, draft, base, timeline, overlay, storage;

beforeAll(async () => {
  vi.stubEnv('MODE', 'cn-boss-public-beta');
  vi.resetModules();
  const modules = await Promise.all([
    import('../../features/workbench/cnPlanningWorkerRuntime'),
    import('../../domain/cnPlanningDraft'),
    import('../../domain/cnPlanningCalculation'),
    import('../../domain/cnPlanningTimeline'),
    import('../../simulation/projection/cnTimelineOverlayProjection'),
    import('../../domain/workbenchDraftStorage'),
  ]);
  createRuntime = modules[0].createCnPlanningWorkerRuntime;
  runtime = createRuntime();
  draft = modules[1];
  base = modules[2].CN_PLANNING_REFERENCE_BASELINE;
  [timeline, overlay, storage] = modules.slice(3);
});

afterAll(() => { vi.unstubAllEnvs(); vi.resetModules(); });

function options(axis, { initial, baseline = {}, team = false, ...extra } = {}) {
  return {
    planning: draft.createCurrentCnPlanning(), observationMs: 20000,
    baseline: { ...base, initialEnergy: 100, ...(team ? { nativePanel: 1 } : {}), ...baseline,
      ...(initial === undefined ? {} : { initialSpecialResources: { [elementId]: initial } }) },
    teamSlots: [{ characterId: hero }, ...(team ? [{ characterId: teammate }] : [])],
    actions: axis.map(([skill, startMs], index) => {
      const id = `a${index}`;
      if (skill < 0) return draft.createCnPlanningSwitchDraft({ id, startMs,
        actorCharacterId: skill === -1 ? hero : teammate, targetCharacterId: skill === -1 ? teammate : hero });
      return draft.createCnPlanningActionDraft({ id, characterId: hero, skillId: 10101000 + skill, startMs });
    }),
    ...extra,
  };
}

async function run(options, resultMode = 'full') {
  const result = await runtime({ kind: 'cn-planning', bossScope: true, resultMode, options });
  expect(result.ok, result.error).toBe(true);
  return result.report;
}

const forms = report => report.mainSkillLifecycles.map(row => [row.actionId, row.controlId, row.formIndex]);
const xiaoyuRegressionAxis = [
  [1,0],[1,360],[1,980],[1,1780],[1,2300],[10,3160],[12,4280],[10,6020],
  [13,7140],[10,12300],[1,13620],[1,14840],[1,16320],[10,17220],
];
const xiaoyuReplayOptions = (axis,extra={}) => {
  const result=options(axis,{observationMs:30000,baseline:{grade:6,nativePanel:1,characterLevel:100},...extra});
  return {...result,actions:result.actions.map(action=>action.skillId===10101001?{...action,normalInputMode:'tap'}:action)};
};

describe('3217420 小玉来源形态与缘结值', () => {
  it('uses only the observed empty-stock E opening for the ordinary heavy hint at 2420ms', async () => {
    const emptyOpening = options([[12, 0]], { initial: 0 });
    const fullOpening = options([[12, 0]], { initial: 100 });
    const emptyReport = await run(emptyOpening, 'timeline');
    const fullReport = await run(fullOpening, 'timeline');
    const hintAt = (report, targetStartMs) => timeline.resolveCnNextPresentationHint({
      actions: emptyOpening.actions, actorId, report, targetStartMs,
      next: { actorId, inputType: 2, skillId: 10101010 },
    });

    const rejected = await runtime({ kind: 'cn-planning', bossScope: true, resultMode: 'timeline',
      options: options([[12, 0], [10, 1720]], { initial: 0 }) });
    expect(rejected).toMatchObject({ ok: false, error: expect.stringContaining('未经过来源许可窗口') });
    expect(hintAt(emptyReport, 1720)).toBeNull();
    expect(hintAt(emptyReport, 2420)).toMatchObject({ controlId: 10101010, formIndex: 0, display: { variantKey: 'heavy' } });
    expect(hintAt(emptyReport, 2440)).toBeNull();
    expect(hintAt({ ...emptyReport, specialResources: [] }, 2420)).toBeNull();
    expect(hintAt({ ...emptyReport, observationEndMs: 2420 }, 2420)).toBeNull();
    expect(hintAt(fullReport, 2420)).toBeNull();

    const edited = options([[12, 0], [10, 2420]], { initial: 100 });
    const pendingHeavy = timeline.projectCnPlanningTimeline({
      planning: edited.planning, actions: edited.actions, report: emptyReport, current: false,
    }).find(action => action.id === 'a1');
    expect(pendingHeavy).toMatchObject({ timing: { status: 'pending' } });
    expect(pendingHeavy).not.toHaveProperty('presentationHint');

    for (const [initial, variantKey] of [[0, 'heavy'], [100, 'enhanced-heavy']]) {
      const input = options([[12, 0], [10, 2420]], { initial });
      const report = await run(input, 'timeline');
      const heavy = timeline.projectCnPlanningTimeline({
        planning: input.planning, actions: input.actions, report, current: true,
      }).find(action => action.id === 'a1');
      expect(heavy).toMatchObject({ display: { variantKey }, timing: { status: 'computed' } });
      expect(heavy).not.toHaveProperty('provisionalDerived');
    }
  });

  it.each([[7140,'complete-follow-through',0,7],[6900,'damage-interrupted',8,0]])(
    'reports native stop and stable damage evidence when R is at %d', async (timing,status,missing,shifted) => {
      const input=xiaoyuReplayOptions([...xiaoyuRegressionAxis.slice(0,8),[13,timing]]);
      const preview=await run(input,'timeline');
      const response=await createRuntime()({kind:'cn-planning',bossScope:true,resultMode:'full',options:input});
      expect(response.ok,response.error).toBe(true);
      const full=response.report;
      const completion=full.actionCompletions.find(row=>row.actionId==='a7');
      expect(completion).toEqual(preview.actionCompletions.find(row=>row.actionId==='a7'));
      expect(completion).toMatchObject({status,expectedHitCount:8,observedHitCount:8-missing,
        confirmedMissingCount:missing,shiftedHitCount:shifted,interruptedByActionId:'a8',stoppedAtMs:timing,
        safeInputAtMs:missing?null:timing,safeEvidence:missing?null:'observed-source-stop-and-matched-hits',
        reason:missing?'source-damage-missing':'source-damage-shifted'});
      expect(timeline.projectCnPlanningTimeline({planning:input.planning,actions:input.actions,report:preview,current:true})
        .find(action=>action.id==='a7').completion).toMatchObject({status,confirmedMissingCount:missing,shiftedHitCount:shifted});
    },30000,
  );
  it.each([[false,false],[true,false],[true,true]])(
    'extends a same-actor tail through a growing window (team=%s, pet=%s)', async (team,pet)=>{
    const teamSlots=(team?[hero,107002,199001]:[hero]).map(characterId=>({characterId}));
    const next=xiaoyuReplayOptions(xiaoyuRegressionAxis,{teamSlots,
      ...(pet?{petDeployments:[{ownerActorId:actorId,petId:500001,petLevel:1,initialSp:100}]}:{})});
    const previous={...next,actions:next.actions.slice(0,13)};
    const request=opts=>({kind:'cn-planning',bossScope:true,resultMode:'timeline',options:opts});
    const warm=createRuntime();
    const first=await warm(request(previous));
    const second=await warm(request(next));
    const cold=await createRuntime()(request(next));
    expect(first.ok,first.error).toBe(true);
    expect(second.ok,second.error).toBe(true);
    expect(cold.ok,cold.error).toBe(true);
    expect(second.performance).toMatchObject({extendedInputPrefix:true,prefixCacheRejectReason:null});
    expect(second.report).toEqual(cold.report);
    expect(second.report.observationEndMs).toBeGreaterThan(first.report.observationEndMs);
  },60000);
  it('does not enumerate online candidates for a derived form without a matching context',async()=>{
    const input=xiaoyuReplayOptions([[10,0],[10,1320]],{baseline:{grade:3,nativePanel:1,characterLevel:100}});
    input.handoffQueries=[{actorId,actionId:'a1',next:{actorId,skillId:10101013,inputType:4}}];
    const response=await createRuntime()({kind:'cn-planning',bossScope:true,resultMode:'verify-handoff',options:input});
    expect(response.ok,response.error).toBe(true);
    expect(response.performance.handoffReplayCount).toBe(0);
    expect(response.report.handoffGuides[0]).toMatchObject({status:'candidate',controlId:10101010,formIndex:1,
      safe:null,reason:'unverified-derived-handoff',skipVerification:true});
  });
  it.each([
    [[[13, 0], [12, 5200], [10, 6940]], 10101042, 1],
    [[[13, 0], [10, 5160], [1, 6180]], 10101001, 1],
    [[[13, 0], [12, 5200], [10, 6940], [1, 7960]], 10101001, 1],
  ])('uses the admitted parent layer for %j', async (axis, controlId, formIndex) => {
    const input = options(axis);
    const preview = await run(input, 'timeline');
    const full = await run(input);
    expect(forms(preview)).toEqual(forms(full));
    expect(forms(full).at(-1).slice(1)).toEqual([controlId, formIndex]);
    expect(full.stanceWindows).toEqual(preview.stanceWindows);
    expect(full.stanceWindows[0]).toMatchObject({ elementId: 101010129, label: '与君结缘',
      actionId: 'a0', actorId, characterId: hero, startMs: 4680, endMs: 14680, rawEndMs: 14680, reason: 'expiry' });
  }, 30000);

  it('realizes the source listener at the next heavy when the special heavy filled the counter', async () => {
    const axis = [[10, 0], [10, 1320], [12, 2700], [10, 4440]];
    const prefix = await run(options(axis), 'timeline');
    expect(prefix.specialResources[0]).toMatchObject({ initial: 0, finalValue: 100 });
    expect(prefix.stanceWindows).toEqual([]);
    const input = options([...axis, [10, 6700]]);
    const preview = await run(input, 'timeline');
    const full = await run(input);
    expect(forms(full)).toEqual(forms(preview));
    expect(forms(full).slice(-2)).toEqual([['a4', 10101010, 0], ['auto-burst-a4', 10101010, 2]]);
    expect(full.pendingCounterCasts).toEqual([]);
    expect(full.specialResources).toEqual(preview.specialResources);
    expect(full.specialResources[0].samples.slice(-2)).toMatchObject([
      { timeMs: 6340, before: 95, after: 100 }, { timeMs: 6700, before: 100, after: 0 },
    ]);
    expect(full.stanceWindows).toMatchObject([{ startMs: 6700, actionId: 'auto-burst-a4' }]);
    const terminal = timeline.projectCnPlanningTimeline({ ...input, report: full, current: true }).at(-1);
    expect(terminal).toMatchObject({ name: '强化重击', durationMs: 4380, mainLifecycle: { controlId: 10101010, formIndex: 2 } });
    expect(terminal.displayDurationMs ?? terminal.durationMs).toBe(4380);
  }, 30000);

  it('reuses the observed prefix for the selector and matches a cold replay', async () => {
    const input = options([[13, 0], [10, 5160], [1, 6180]], { observationMs: 50000 });
    const warm = createRuntime();
    const ask = (call, options) => call({ kind: 'cn-planning', bossScope: true, resultMode: 'timeline', options });
    const prefix = await ask(warm, { ...input, actions: input.actions.slice(0, -1) });
    expect(prefix.ok, prefix.error).toBe(true);
    const cached = await ask(warm, input);
    const cold = await ask(createRuntime(), input);
    expect(cached).toMatchObject({ ok: true, performance: { extendedInputPrefix: true } });
    expect(cold.ok, cold.error).toBe(true);
    expect(cached.report).toEqual(cold.report);
    expect(forms(cached.report).at(-1)).toEqual(['a2', 10101001, 1]);
  }, 30000);

  it('keeps both source windows after R clears and reapplies the stance, and hides the raw counter bars', async () => {
    const report = await run(options([[10, 0], [10, 1320], [10, 2640], [13, 5000]]));
    expect(report.stanceWindows).toMatchObject([
      { startMs: 3920, endMs: 9560, reason: 'dispel' },
      { startMs: 9680, endMs: 19680, reason: 'expiry' },
    ]);
    expect(report.stanceWindows[0].applicationId).not.toBe(report.stanceWindows[1].applicationId);
    const bars = report.timelineOverlays.buffBars;
    expect(bars.filter(row => row.isStance)).toMatchObject(report.stanceWindows.map(row => ({
      startMs: row.startMs, endMs: row.endMs, isInternalControl: false, label: '与君结缘',
    })));
    for (const stance of bars.filter(row => row.isStance)) {
      const child = bars.find(row => row.label === '结缘超限强度' && row.startMs === stance.startMs);
      expect(child.subRow).toBeGreaterThan(stance.subRow);
    }
    expect(bars.some(row => row.elementId === elementId || row.label === '爆发状态叠层' ||
      String(row.effectId).includes('ast_101010115.asset'))).toBe(false);
    expect(report.effects.counters.some(row => row.elementId === elementId)).toBe(true);
  }, 30000);

  it.each([[12000, 2], [15000, 0]])('keeps the stance off field and honors expiry at H@%i', async (timeMs, formIndex) => {
    const report = await run(options([[13, 0], [-1, 8000], [-2, 10000], [10, timeMs]], { team: true }), 'timeline');
    expect(forms(report)).toContainEqual(['a3', 10101010, formIndex]);
    expect(report.stanceWindows).toMatchObject([{ startMs: 4680, endMs: 14680 }]);
  }, 30000);

  it.each([[14660, 2], [14680, 0]])('checks the exact expiry tick at H@%i', async (timeMs, formIndex) => {
    const report = await run(options([[13, 0], [10, timeMs]]), 'timeline');
    expect(forms(report).at(-1)).toEqual(['a1', 10101010, formIndex]);
  });

  it('closes the enhanced batch before its loop repeats and uses the executed stages', async () => {
    const input = options([[13, 0]], {
      normalChain: { characterId: hero, startMs: 5800, ids: Array.from({ length: 16 }, (_, i) => `chain${i}`) },
    });
    const report = await run(input, 'normal-chain');
    expect(forms(report).slice(1)).toEqual([
      ['chain0', 10101001, 1], ['chain1', 10101004, 1], ['chain2', 10101005, 1], ['chain3', 10101042, 1],
    ]);
    const projection = timeline.projectCnPlanningTimeline({
      ...input, actions: [...input.actions, ...report.normalChainPlan.actions], report, current: true,
    });
    expect(projection.slice(1).map(row => row.display?.variantName)).toEqual([
      '强化普攻 1/3', '强化普攻 2/3', '强化普攻 3/3', '强化特殊重击',
    ]);
  }, 30000);

  it('uses the named native forms with source evidence and preserves the raw labels', () => {
    const identities = [
      ...[1, 2, 3, 4, 5].map(stage => [10101000 + stage, 0, 'normal', `普攻 ${stage}段`, stage, 5, null]),
      ...[1, 4, 5].map((skill, index) => [10101000 + skill, 1, 'enhanced-normal', `强化普攻 ${index + 1}/3`, index + 1, 3, `强${index + 1}`]),
      [10101010, 0, 'heavy', '重击', null, null, null],
      [10101010, 1, 'heavy', '重击', null, null, null],
      [10101010, 2, 'enhanced-heavy', '强化重击', null, null, '强'],
      [10101042, 0, 'special-heavy', '特殊重击', null, null, '特'],
      [10101042, 1, 'enhanced-special-heavy', '强化特殊重击', null, null, '强特'],
    ];
    for (const [skill, form, variantKey, variantName, stage, stageCount, badge] of identities) {
      const pick = timeline.getCnPlanningActionPresentation(skill, form, { name: '原始文本' }, 'cn-pc-3217420-planning');
      expect(pick).toMatchObject({ name: '画扇春', display: { variantKey, variantName, stage, stageCount, badge,
        rawName: '原始文本', evidence: { skillId: skill, controlId: skill, formIndex: form } } });
      expect(Object.isFrozen(pick.display)).toBe(true);
    }
    expect(timeline.getCnPlanningActionPresentation(10101001, 2, { name: '画扇春' }, 'cn-pc-3217420-planning').display).toBeUndefined();
  });

  it('shares the empty baseline byte for byte and keys changed resources independently', async () => {
    const handoffQueries = [{ actorId, actionId: 'a0', next: { actorId, skillId: 10101013, inputType: 4 } }];
    const original = options([[12, 0]], { handoffQueries, observationMs: 39000 });
    const missing = await run(original);
    const zero = await run({ ...original, baseline: { ...original.baseline, initialSpecialResources: { [elementId]: 0 } } });
    expect(JSON.stringify(zero)).toBe(JSON.stringify(missing));
    const nonzero = { ...original, baseline: { ...original.baseline, initialSpecialResources: { [elementId]: 60 } } };
    const changed = await runtime({ kind: 'cn-planning', bossScope: true, resultMode: 'full', options: nonzero });
    expect(changed).toMatchObject({ ok: true, performance: { cacheHit: false } });
    const live = await run(nonzero, 'timeline');
    const full = changed.report;
    const verified = await run(nonzero, 'verify-handoff');
    expect(live.handoffGuides[0].prefixKey).toBe(full.handoffGuides[0].prefixKey);
    expect(verified.prefixKey).toBe(full.handoffGuides[0].prefixKey);
    expect(full.handoffGuides[0].prefixKey).not.toBe(zero.handoffGuides[0].prefixKey);
    expect(full.specialResources).toEqual(live.specialResources);
    expect(full.specialResources[0]).toMatchObject({ initial: 60, finalValue: 60, samples: [] });
    expect(full.hashes.input).not.toBe(zero.hashes.input);
  }, 30000);

  it('canonicalizes raw actor zero resources for compilation, reports, and direct handoff keys', async () => {
    const [
      { createCnCharacterPlanningInput }, { applyCnBossReleaseScope }, { loadCnCharacterRuntimeSource },
      { createCanonicalHeadlessCombatCore }, { createCnResultReport },
    ] = await Promise.all([
      import('../../domain/cnCharacterPlanning'), import('../../domain/cnBossRelease'), import('../../data/cnCharacterRuntimeSource'),
      import('../../simulation/headless/canonicalHeadlessCombatCore'), import('../../simulation/projection/cnHeadlessResultReport'),
    ]);
    const inputOptions = {
      planning: draft.createCurrentCnPlanning(), observationMs: 30000, baseline: base,
      teamSlots: [{ characterId: hero }],
      actions: [draft.createCnPlanningActionDraft({ id: 'e', characterId: hero, skillId: 10101012, startMs: 0 })],
    };
    const source = await loadCnCharacterRuntimeSource(hero, inputOptions.planning.source.sourceSnapshotId);
    const input = applyCnBossReleaseScope(createCnCharacterPlanningInput(inputOptions, source));
    const core = createCanonicalHeadlessCombatCore({ gameData: input.gameData });
    const makeInput = resources => {
      const project = structuredClone(input.project);
      if (resources !== undefined) project.actors[0].initialSpecialResources = resources;
      return { project, cnCombatContract: input.cnCombatContract };
    };
    const handoffQueries = [{ actorId, actionId: 'e', next: { actorId, skillId: 10101013, inputType: 4 } }];
    const evaluate = resources => {
      const payload = makeInput(resources);
      const compilation = core.compile(payload);
      const report = createCnResultReport(core.simulateForCnReport(compilation), 'xiaoyu-raw');
      const preview = core.previewTimeline(payload, { handoffQueries });
      const prefixKey = preview.report.handoffGuides[0].prefixKey;
      expect(core.handoffPrefixKey(compilation, { handoffKeyInput: () => payload })).toBe(prefixKey);
      expect(report.hashes).toEqual(compilation.hashes);
      expect(payload.project.actors[0].initialSpecialResources).toEqual(resources);
      return { report, prefixKey };
    };
    const missing = evaluate(undefined);
    expect(missing.report.hashes).toMatchObject({ input: '2444872b8e46aa36', data: 'dc2ad233d6863f88' });
    expect(missing.prefixKey).toBe('4968889191389489');
    for (const resources of [{}, { [elementId]: 0 }]) {
      const actual = evaluate(resources);
      expect(actual.prefixKey).toBe(missing.prefixKey);
      expect(actual.report.hashes).toEqual(missing.report.hashes);
      expect(actual.report.deltas).toEqual(missing.report.deltas);
      expect(actual.report.specialResources).toEqual(missing.report.specialResources);
    }
    const positive = evaluate({ [elementId]: 60 });
    expect(positive.report.hashes.data).toBe(missing.report.hashes.data);
    expect(positive.report.hashes.input).not.toBe(missing.report.hashes.input);
    expect(positive.prefixKey).not.toBe(missing.prefixKey);
    expect(positive.report.deltas).toEqual(missing.report.deltas);
    expect(positive.report.specialResources[0]).toMatchObject({ initial: 60, finalValue: 60, samples: [] });
    expect(positive.report.effects.counters).toEqual([]);
    expect(() => core.compile(makeInput({ [elementId]: 101 }))).toThrow('初始缘结值');
    expect(() => core.compile(makeInput({ 101010129: 0 }))).toThrow('初始专属资源未登记');
  }, 30000);

  it('initializes stock without a gain and without granting a stance at capacity', async () => {
    const accumulating = await run(options([[10, 0]], { initial: 60 }));
    expect(accumulating.specialResources[0]).toMatchObject({ initial: 60, finalValue: 95 });
    expect(accumulating.specialResources[0].samples[0]).toMatchObject({ before: 60, after: 65, delta: 5, timeMs: 220 });
    expect(accumulating.specialResources[0].samples).toHaveLength(7);
    const idleFull = await run(options([[12, 0]], { initial: 100 }));
    expect(idleFull.specialResources[0]).toMatchObject({ initial: 100, finalValue: 100, samples: [] });
    expect(idleFull.stanceWindows).toEqual([]);
    const triggered = await run(options([[10, 0]], { initial: 100 }), 'timeline');
    expect(forms(triggered)).toContainEqual(['auto-burst-a0', 10101010, 2]);
    expect(triggered.specialResources[0].samples[0]).toMatchObject({ before: 100, after: 0, delta: -100, timeMs: 0 });
  }, 30000);

  it('uses per-character starting resources in the switched team without resetting the counter', async () => {
    const input = options([[10, 0], [-1, 1800], [-2, 4800], [10, 6800]], { team: true });
    input.baselinesByCharacter = { [hero]: { ...input.baseline, initialSpecialResources: { [elementId]: 1 } } };
    const report = await run(input, 'timeline');
    expect(report.specialResources).toHaveLength(1);
    const [resource] = report.specialResources;
    expect(resource).toMatchObject({ actorId, initial: 1, finalValue: 71 });
    expect(resource.samples.find(row => row.timeMs >= 6800)).toMatchObject({ before: 36, after: 41 });
  }, 30000);

  it('rejects malformed, out-of-range and unregistered resource inputs', async () => {
    for (const value of [-1, 101, 60.5, '60', null, { unfamiliar: 1 }]) {
      const initialSpecialResources = value && typeof value === 'object' ? value : { [elementId]: value };
      const invalid = await runtime({ kind: 'cn-planning', bossScope: true, resultMode: 'timeline',
        options: options([[12, 0]], { baseline: { initialSpecialResources } }) });
      expect(invalid).toMatchObject({ ok: false, error: expect.stringMatching(/专属资源|初始缘结值/) });
    }
  });

  it('retains both same-tick gains and provides flat no-report curves and instant cursor readings', async () => {
    const report = await run(options([[10, 0]], { baseline: { nativePanel: 1, grade: 1 } }));
    const [curve] = overlay.projectCnSpecialResourceCurves(report);
    expect(curve.initial).toBe(0);
    expect(curve.finalValue).toBe(56);
    expect(curve.samples.slice(0, 2)).toMatchObject([{ before: 0, after: 5, delta: 5 }, { before: 5, after: 8, delta: 3 }]);
    expect(curve.samples[0].timeMs).toBe(curve.samples[1].timeMs);
    expect(overlay.readCnSpecialResourceCurveAt(curve, curve.samples[0].timeMs)).toBe(8);
    expect(Object.isFrozen(curve.points)).toBe(true);
    const [flat] = overlay.createCnBaselineSpecialResourceCurves({
      actors: [{ id: actorId, characterId: hero }], durationMs: 20000,
      baselinesByCharacter: { [hero]: { initialSpecialResources: { [elementId]: 60 } } },
    });
    expect(flat.points).toEqual([{ timeMs: 0, value: 60 }, { timeMs: 20000, value: 60 }]);
    expect(flat.samples).toEqual([]);
  }, 30000);

  it('round-trips the per-character draft declaration and keeps old drafts without an initial resource', () => {
    const state = storage.createDefaultWorkbenchDemoDraftState();
    const old = storage.parseWorkbenchProjectFile(storage.serializeWorkbenchProjectFile(state));
    expect(old.projectTransport.cnPlanningBaselinesByCharacter?.[hero]?.initialSpecialResources).toBeUndefined();
    state.projectTransport = { ...state.projectTransport,
      cnPlanningBaselinesByCharacter: { [hero]: { initialSpecialResources: { [elementId]: 60 } } } };
    const restored = storage.parseWorkbenchProjectFile(storage.serializeWorkbenchProjectFile(state));
    expect(restored.projectTransport.cnPlanningBaselinesByCharacter[hero].initialSpecialResources).toEqual({ [elementId]: 60 });
  });
});
