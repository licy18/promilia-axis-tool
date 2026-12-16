import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getCnCoreBuff } from '../../domain/cnCoreBuffRegistry';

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

async function full(characterId, steps, { teammateId, grade = 0, extra = {} } = {}) {
  const teamIds = teammateId ? [characterId, teammateId] : [characterId];
  const panel = { ...baseline, grade, ...extra };
  const actions = steps.map(([skill, startMs], i) => skill === 'switch'
    ? draft.createCnPlanningSwitchDraft({ id: 'a' + i, startMs,
      actorCharacterId: characterId, targetCharacterId: teammateId })
    : draft.createCnPlanningActionDraft({ characterId, id: 'a' + i, skillId: characterId * 100 + skill, startMs,
      ...(skill === 1 ? { normalInputMode: 'tap' } : {}) }));
  const result = await runtime({ id: 1, kind: 'cn-planning', bossScope: true, resultMode: 'full', options: {
    planning: draft.createCurrentCnPlanning(), teamSlots: teamIds.map(characterId => ({ characterId })),
    baseline: panel, baselinesByCharacter: Object.fromEntries(teamIds.map(id => [id, panel])),
    actions, observationMs: 30000,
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
    const [ammo] = expectCoreBars(report, 103002047, '弹药', [[540, 3660, 1]]);
    expect(ammo).toMatchObject({ stackCap: 12, endReason: 'remove', stackChanges: [
      { timeMs: 540, stacks: 1 }, { timeMs: 3660, stacks: 0 },
    ] });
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
    const [wind] = expectCoreBars(report, 107001006, '风语', [[260, 16460, 10]]);
    const native = report.effects.counters.filter(event => event.elementId === 107001006)
      .map(event => ({ timeMs: event.timeMs, stacks: event.after }));
    expect(native.map(row => row.stacks)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0]);
    expect(wind).toMatchObject({ stackCap: 10, stackChanges: native, endReason: 'remove' });
    expect(report.specialResources.some(row => row.elementId === 107001006)).toBe(false);
  });

  it('preserves the existing Summer and Xiaoyu visible states', async () => {
    const summer = await full(109002, [[12, 0], [10, 1800]]);
    const [stance] = expectCoreBars(summer, 109002157, '勇毅', [[0, 3360, 1]]);
    expect(stance).toMatchObject({ isStance: true, endReason: 'remove' });
    expectCoreBars(summer, 109002438, '投枪伤害提高', [[0, 8020, 1]]);
    const xiaoyu = await full(101010, [[10, 0]], { extra: { initialSpecialResources: { 101010115: 100 } } });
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
});
