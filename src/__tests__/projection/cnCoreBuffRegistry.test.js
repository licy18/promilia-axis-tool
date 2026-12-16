import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getCnCoreBuff } from '../../domain/cnCoreBuffRegistry';
import { projectCnSpecialResourceCurves, projectCnTimelineOverlays, readCnSpecialResourceCurveAt } from '../../simulation/projection/cnTimelineOverlayProjection';

let runtime, draft, baseline;
beforeAll(async () => {
  vi.stubEnv('MODE', 'cn-boss-public-beta');
  vi.resetModules();
  const [worker, drafts, calculation] = await Promise.all([
    import('../../features/workbench/cnPlanningWorkerRuntime'),
    import('../../domain/cnPlanningDraft'),
    import('../../domain/cnPlanningCalculation'),
  ]);
  runtime = worker.createCnPlanningWorkerRuntime();
  draft = drafts;
  baseline = { ...calculation.CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1,
    initialEnergy: 100, characterLevel: 100, grade: 0, maxHp: 10000000 };
});
afterAll(() => vi.unstubAllEnvs());

async function full(characterId, steps, { teammateId, thirdId, grade = 0, extra = {}, observationMs = 30000 } = {}) {
  const teamIds = [characterId, teammateId, thirdId].filter(id => id != null);
  const panel = { ...baseline, grade, ...extra };
  const actions = steps.map(([skill, startMs, owner = characterId], i) => skill === 'switch'
    ? draft.createCnPlanningSwitchDraft({ id: 'a' + i, startMs,
      actorCharacterId: owner, targetCharacterId: teammateId })
    : draft.createCnPlanningActionDraft({ characterId: owner, id: 'a' + i, skillId: owner * 100 + skill, startMs,
      ...(skill === 1 ? { normalInputMode: 'tap' } : {}) }));
  const result = await runtime({ id: 1, kind: 'cn-planning', bossScope: true, resultMode: 'full', options: {
    planning: draft.createCurrentCnPlanning(), teamSlots: teamIds.map(characterId => ({ characterId })),
    baseline: panel, baselinesByCharacter: Object.fromEntries(teamIds.map(id => [id, panel])),
    actions, observationMs,
  } });
  expect(result.ok, result.error).toBe(true);
  expect(result.report.identity.build).toBe('3217420');
  return result.report;
}

function barsFor(report, ...elements) {
  return report.timelineOverlays.buffBars.filter(bar => elements.includes(bar.elementId));
}

function expectCoreBars(report, elementId, label, windows) {
  const bars = barsFor(report, elementId);
  expect(bars.map(bar => [bar.startMs, bar.endMs, bar.stacks])).toEqual(windows);
  for (const bar of bars) expect(bar).toMatchObject({ label, isCoreBuff: true, isInternalControl: false });
  return bars;
}

function expectHidden(report, ...elements) {
  expect(barsFor(report, ...elements).every(bar => bar.isInternalControl)).toBe(true);
}

describe('3217420 core buff receipts', () => {
  it.each([
    ['Peipei E', 101008, [[12, 0]], 38, '阴阳聚气', 0, 15000, [191, 192, 194]],
    ['Peipei R', 101008, [[13, 0]], 38, '阴阳聚气', 3220, 18220, [191, 192, 194]],
    ['Terara E', 108001, [[12, 0]], 191, '炽腾', 1160, 16160, [190, 295, 296]],
    ['Terara R', 108001, [[13, 0]], 191, '炽腾', 1600, 16600, [190, 295, 296]],
    ['Sue E then A', 109001, [[12, 0], [1, 680]], 270, '璀璨', 860, 8880, [365]],
    ['Maple H', 199008, [[10, 0], [12, 720], [12, 4800]], 300, '喵喵连击', 700, 10700, [301, 303]],
    ['Maple R', 199008, [[13, 0]], 300, '喵喵连击', 2380, 12380, [301, 303]],
  ])('promotes the observed public state for %s', async (_, id, steps, suffix, label, start, end, hidden) => {
    const report = await full(id, steps);
    expectCoreBars(report, id * 1000 + suffix, label, [[start, end, 1]]);
    expectHidden(report, ...hidden.map(suffix => id * 1000 + suffix));
  });

  it('keeps coffin level, summon and team stat windows separate', async () => {
    const e = await full(101014, [[12, 0]]);
    const r = await full(101014, [[13, 0]]);
    const both = await full(101014, [[12, 0], [13, 7000]]);
    expectCoreBars(e, 101014086, '木棺强化', [[100, 21100, 1]]);
    expectCoreBars(r, 101014086, '木棺强化', [[4220, 25220, 2]]);
    const [leveled] = expectCoreBars(both, 101014086, '木棺强化', [[100, 30000, 3]]);
    expect(leveled).toMatchObject({ stackCap: 3, maxStacks: 3,
      stackChanges: [{ timeMs: 100, stacks: 1 }, { timeMs: 11220, stacks: 3 }] });
    expect(barsFor(r, 101014087)).toMatchObject([{ startMs: 4100, endMs: 14100, isInternalControl: true }]);
    expect(barsFor(r, 101014142, 101014153)).toMatchObject([
      { elementId: 101014142, isInternalControl: false }, { elementId: 101014153, isInternalControl: false },
    ]);
  });

  it.each([[12, 20, 24020], [13, 4260, 28260]])('inherits Lily %i on the new front actor without resetting expiry', async (skill, start, end) => {
    const report = await full(102001, [[skill, 0], ['switch', 8200]], { teammateId: 199001 });
    const will = expectCoreBars(report, 102001421, '意志', [[start, 9540, 1], [8200, end, 1]]);
    expect(will.map(bar => bar.targetId)).toEqual(['actor-102001', 'actor-199001']);
    const listeners = barsFor(report, 102001110, 102001420);
    expect(listeners).toHaveLength(4);
    expect(listeners.every(bar => bar.isInternalControl)).toBe(true);
    expect(barsFor(report, 102001136, 102001189).every(bar => bar.label !== '意志')).toBe(true);
  });

  it('shows Ruby ammunition consumption and enhanced eligibility as separate states', async () => {
    const report = await full(103002, [[10, 0], [1, 3500]]);
    const [ammo] = projectCnSpecialResourceCurves(report);
    expect(ammo).toMatchObject({ actorId: 'actor-103002', elementId: 103002047, name: '弹药',
      editableInitial: false, initial: null, capacity: 12, finalValue: 0 });
    expect(ammo.points).toEqual([{ timeMs: 540, value: 1 }, { timeMs: 3660, value: 0 }, { timeMs: 30000, value: 0 }]);
    expect(readCnSpecialResourceCurveAt(ammo, 539)).toBeNull();
    expect(barsFor(report, 103002047)).toHaveLength(0);
    expectCoreBars(report, 103002283, '强化资格', [[3500, 7520, 1]]);
    expect(barsFor(report, 103002087)).toMatchObject([{ isInternalControl: true }]);
    expect(barsFor(report, 103002438).every(bar => bar.label !== '弹药')).toBe(true);
  });

  it.each([
    [0, 12, 6000, 108003118, 1600, 7200],
    [0, 13, 7000, 108003118, 1920, 8200],
    [1, 12, 6000, 108003170, 1600, 7200],
  ])('at grade %i and skill %i shows one Midi state with its actual consumption', async (grade, skill, time, element, start, end) => {
    const report = await full(108003, [[skill, 0], [10, time]], { grade });
    const [charge] = expectCoreBars(report, element, '蓄电', [[start, end, 1]]);
    expect(charge.endReason).toBe('remove');
    expect(barsFor(report, 108003118, 108003170).filter(bar => !bar.isInternalControl)).toHaveLength(1);
    expectHidden(report, 108003168, 108003169);
  });

  it.each([[12, 1600, 25600], [13, 1920, 25920]])('keeps Midi %i to native expiry without a full charge', async (skill, start, end) => {
    const report = await full(108003, [[skill, 0]]);
    const [charge] = expectCoreBars(report, 108003118, '蓄电', [[start, end, 1]]);
    expect(charge.endReason).toBe('expiry');
    expect(barsFor(report, 108003118, 108003170)).toHaveLength(1);
  });

  it('exposes only observed wind stacks and preserves the native cap consumption', async () => {
    const report = await full(107001, Array.from({ length: 12 }, (_, i) => [1, i * 1800]));
    const [wind] = projectCnSpecialResourceCurves(report);
    const native = report.effects.counters.filter(event => event.elementId === 107001006)
      .map(event => ({ timeMs: event.timeMs, value: event.after }));
    expect(native.map(row => row.value)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0]);
    expect(wind).toMatchObject({ actorId: 'actor-107001', elementId: 107001006, name: '风语',
      editableInitial: false, capacity: 10, initial: null, finalValue: 0 });
    expect(wind.points.slice(0, -1)).toEqual(native);
    expect(wind.points.filter(row => row.timeMs === 16460)).toEqual([
      { timeMs: 16460, value: 10 }, { timeMs: 16460, value: 0 },
    ]);
    expect(readCnSpecialResourceCurveAt(wind, 16460)).toBe(0);
    expect(barsFor(report, 107001006)).toHaveLength(0);
  });

  it('shows a pursuit series only when a grade-unlocked native instance is observed', async () => {
    const zero = await full(111001, [[12, 0]]);
    const noInstance = await full(111001, [[1, 0]], { grade: 1 });
    for (const report of [zero, noInstance]) {
      expect(report.specialResources).toEqual([]);
      expect(report.effects.counters.some(row => row.elementId === 111001553)).toBe(false);
      expect(barsFor(report, 111001553)).toHaveLength(0);
    }
    for (const [skill, endMs] of [[12, 20000], [13, 22420]]) {
      const report = await full(111001, [[skill, 0]], { grade: 1 });
      const [pursuit] = projectCnSpecialResourceCurves(report);
      expect(pursuit).toMatchObject({ actorId: 'actor-111001', elementId: 111001553, name: '追击',
        capacity: 6, minimumGrade: 1, editableInitial: false, initial: null, finalValue: 0 });
      expect(pursuit.points).toEqual([{ timeMs: 0, value: 6 }, { timeMs: endMs, value: 0 }, { timeMs: 30000, value: 0 }]);
      expect(barsFor(report, 111001553)).toHaveLength(0);
      expectHidden(report, 111001500, 111001320);
    }
  });

  it.each([undefined, 101003])('shows one Anise ongoing window per ultimate cast, with teammate %s', async teammateId => {
    const report = await full(112002, teammateId ? [[13, 0], ['switch', 9000]] : [[13, 0]], { teammateId });
    const [combined] = expectCoreBars(report, 112002125, '持续治疗与回能', [[2140, 20240, 1]]);
    expect(combined.relatedElementIds).toEqual([112002125, 112002107]);
    expect(barsFor(report, 112002107).filter(bar => !bar.isInternalControl)).toEqual([]);
    const pulses = barsFor(report, 112002126);
    expect(pulses.length).toBeGreaterThan(0);
    expect(pulses.every(bar => bar.isInternalControl && bar.endMs - bar.startMs === 100)).toBe(true);
  });

  it.each([[199001, 199001078], [199002, 199002063]])('attributes shared HUIYING and the private thrust window for %i', async (id, element) => {
    const report = await full(id, [[12, 0], ['switch', 9000]], { teammateId: 101003 });
    const hui = expectCoreBars(report, 199001189, '辉映', [[0, 24000, 1], [0, 24000, 1]]);
    expect(hui.map(bar => [bar.targetId, bar.sourceActorId])).toEqual([
      ['actor-101003', `actor-${id}`], [`actor-${id}`, `actor-${id}`],
    ]);
    expectCoreBars(report, element, '突刺衔接', [[280, 1680, 1]]);
    expect(barsFor(report, 199001078, 199002063).map(bar => bar.targetId)).toEqual([`actor-${id}`]);
  });

  it.each([[199001, 199002], [199002, 199001]])('changes HUIYING provider from %i to %i on every recipient', async (first, second) => {
    const report = await full(first, [[12, 0], ['switch', 9000], [12, 10000, second]],
      { teammateId: second, thirdId: 101003, observationMs: 39000 });
    const source = (hero, actionId) => ({
      actionId, sourceActorId: `actor-${hero}`, sourceSkillId: hero * 100 + 12, providerKey: `hero:${hero}`,
    });
    for (const target of [first, second, 101003]) {
      const targetId = `actor-${target}`;
      const native = report.effects.buffLifecycles.filter(row => row.targetId === targetId && row.elementId === 199001189);
      const displayed = barsFor(report, 199001189).filter(bar => bar.targetId === targetId);
      expect(native.map(row => [row.operation, row.timeMs, row.actionId, row.sourceIdentity.elementLifetime.expiresAtMs]))
        .toEqual([['apply', 0, 'a0', 24000], ['refresh', 10000, 'a2', 34000], ['expiry', 34000, 'a2', 34000]]);
      expect(displayed).toMatchObject([
        { ...source(first, 'a0'), instanceId: native[0].instanceId, instanceKey: native[0].instanceKey,
          startMs: 0, endMs: 10000, endReasonKind: 'reapplied', isInternalControl: false, refreshTimesMs: [] },
        { ...source(second, 'a2'), instanceId: native[0].instanceId, instanceKey: native[0].instanceKey,
          startMs: 10000, endMs: 34000, endReason: 'expiry', isInternalControl: false, refreshTimesMs: [10000] },
      ]);
      expect(displayed[0].id).not.toBe(displayed[1].id);
    }

    const unverified = projectCnTimelineOverlays({ ...report, effects: { ...report.effects,
      buffLifecycles: report.effects.buffLifecycles.map(row => row.elementId === 199001189 && row.operation === 'refresh'
        ? { ...row, sourceIdentity: { ...row.sourceIdentity, asset: null } } : row),
    } }).buffBars.filter(bar => bar.elementId === 199001189);
    expect(unverified).toHaveLength(3);
    for (const bar of unverified) expect(bar).toMatchObject(source(first, 'a0'));
  });

  it('preserves one HUIYING bar and the native refresh tick for the same caster and skill', async () => {
    const chain = [[1, 0], [1, 340], [1, 1040], [1, 1900], [10, 2580]];
    const repeated = chain.map(([skill, timeMs]) => [skill, timeMs + 6400]);
    const report = await full(199001, [...chain, ...repeated], { observationMs: 39000 });
    expect(barsFor(report, 199001189)).toMatchObject([
      { startMs: 2580, endMs: 32980, sourceActorId: 'actor-199001', actionId: 'a4',
        providerKey: 'hero:199001', sourceSkillId: 19900110, endReason: 'expiry', refreshTimesMs: [8980] },
    ]);
  });

  it('retains the actual Jezebelle R listeners as internal and keeps the separate derived attack property', async () => {
    const report = await full(112001, [[13, 0], [10, 4760]]);
    expect(barsFor(report, 112001255, 112001306)).toMatchObject([
      { elementId: 112001306, startMs: 2920, endMs: 14920, isInternalControl: true },
      { elementId: 112001255, startMs: 4060, endMs: 16060, isInternalControl: true },
    ]);
    expect(barsFor(report, 112001256)).toMatchObject([{ startMs: 7320, endMs: 19320, isInternalControl: false }]);
    expectHidden(report, 112001287);
  });

  it('preserves the existing Summer and Xiaoyu visible states', async () => {
    const summer = await full(109002, [[12, 0], [10, 1800]]);
    const [stance] = expectCoreBars(summer, 109002157, '勇毅', [[0, 3360, 1]]);
    expect(stance).toMatchObject({ isStance: true, endReason: 'remove' });
    expectCoreBars(summer, 109002438, '投枪引爆提高', [[0, 8020, 1]]);
    const xiaoyu = await full(101010, [[10, 0]], { extra: { initialSpecialResources: { 101010115: 100 } } });
    expect(xiaoyu.specialResources).toMatchObject([{ name: '缘结值', editableInitial: true, initial: 100 }]);
    expect(barsFor(xiaoyu, 101010129)).toMatchObject([{ label: '与君结缘', isStance: true, isInternalControl: false }]);
    expect(barsFor(xiaoyu, 101010225)).toMatchObject([{ isInternalControl: false }]);
  });

  it('requires the native effect and the correct receiver or inheritable source', () => {
    const effect = elementId => ({ elementId, effectId: `cn-native-counter:/ast_${elementId}.asset|0` });
    expect(getCnCoreBuff({ ...effect(101008038), characterId: 199001, sourceCharacterId: 101008 })).toBeNull();
    expect(getCnCoreBuff({ ...effect(102001421), characterId: 199001, sourceCharacterId: 102001 })?.label).toBe('意志');
    expect(getCnCoreBuff({ ...effect(102001421), characterId: 199001, sourceCharacterId: 199001 })).toBeNull();
    expect(getCnCoreBuff({ characterId: 101008, elementId: 101008038, effectId: 'cn-presentation:038' })).toBeNull();
  });

  it('requires the shared element asset, actual caster and admitted source slot', () => {
    const sourceAsset = 'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_199001189.asset';
    const observed = { elementId: 199001189, effectId: `cn-native-counter:${sourceAsset}|0`, sourceAsset,
      characterId: 101003, sourceCharacterId: 199002, sourceSkillId: 19900212 };
    expect(getCnCoreBuff(observed)?.label).toBe('辉映');
    expect(getCnCoreBuff({ ...observed, sourceSkillId: 19900112 })).toBeNull();
    expect(getCnCoreBuff({ ...observed, sourceSkillId: 19900213 })).toBeNull();
    expect(getCnCoreBuff({ ...observed, sourceAsset: null })).toBeNull();
    expect(getCnCoreBuff({ ...observed, effectId: observed.effectId.replace('189.asset', '063.asset') })).toBeNull();
  });
});
