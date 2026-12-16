import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { listCnChargeTierPresets } from '../../domain/cnChargeTierPresets';
import { projectCnPlanningDragDisplay } from '../../features/workbench/cnPlanningDragDisplay';
import { layoutTimelineOperationMarkers, projectTimelineOperationInputs } from '../../simulation/projection/projectTimelineOperationInputs';

const expectedChoices = [
  [109002, 10900210, [null, 120]],
  [108003, 10800310, [null, 120, 600, 1200]],
  [199003, 19900310, [null, 120, 1200, 2000]],
  [108002, 10800210, [null, 120, 2000]],
];

let runtime, draft, baseline, projectCnPlanningTimeline;
beforeAll(async () => {
  vi.stubEnv('MODE', 'cn-boss-public-beta');
  vi.resetModules();
  const [worker, drafts, calculation, timeline] = await Promise.all([
    import('../../features/workbench/cnPlanningWorkerRuntime'),
    import('../../domain/cnPlanningDraft'),
    import('../../domain/cnPlanningCalculation'),
    import('../../domain/cnPlanningTimeline'),
  ]);
  runtime = worker.createCnPlanningWorkerRuntime();
  draft = drafts;
  projectCnPlanningTimeline = timeline.projectCnPlanningTimeline;
  baseline = { ...calculation.CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1,
    characterLevel: 100, initialEnergy: 100, maxHp: 10000000 };
});
afterAll(() => vi.unstubAllEnvs());

async function full(characterId, skillId, chargeDurationMs, { grade = 0, precedingSkillId, inputStartMs = 0 } = {}) {
  const heavy = draft.createCnPlanningActionDraft({ characterId, skillId, id: 'hold', startMs: inputStartMs, chargeDurationMs });
  const actions = precedingSkillId ? [
    draft.createCnPlanningActionDraft({ characterId, skillId: precedingSkillId, id: 'prefix' }), heavy,
  ] : [heavy];
  const options = {
    planning: draft.createCurrentCnPlanning(), teamSlots: [{ characterId }],
    baseline: { ...baseline, grade }, actions, observationMs: 30000,
  };
  return { ...await runtime({ id: 1, kind: 'cn-planning', bossScope: true, resultMode: 'full', options }), options };
}

function blocksFor({ report, options }, overrides = {}) {
  return projectCnPlanningTimeline({ ...options, report, current: true, ...overrides });
}

function holdMarker(actions) {
  const { markers } = projectTimelineOperationInputs({ actions, planningMode: true, durationMs: 30000 });
  const holds = markers.filter(row => row.command === 'charged-attack');
  expect(holds).toHaveLength(1);
  return holds[0];
}

describe('verified 3217420 charge tier presets', () => {
  it.each(expectedChoices)('reproduces every release control and form for %i', async (characterId, skillId, expected) => {
    const presets = listCnChargeTierPresets(characterId, skillId);
    expect(presets.map(row => row.chargeDurationMs)).toEqual(expected);
    expect(presets[0]).toMatchObject({ key: 'auto', label: '自动', chargeDurationMs: null });
    expect(Object.isFrozen(presets)).toBe(true);
    const releases = new Set();
    for (const row of presets) {
      expect(Object.isFrozen(row) && Object.isFrozen(row.evidence)).toBe(true);
      expect(row.description).toBeTruthy();
      const result = await full(characterId, skillId, row.chargeDurationMs, row.evidence);
      expect(result.ok, result.error).toBe(true);
      const { report } = result;
      expect(report.identity.build).toBe(row.evidence.build);
      const release = report.mainSkillLifecycles.at(-1);
      expect(release).toMatchObject({ controlId: row.targetControlId, formIndex: row.targetFormIndex });
      releases.add(`${release.controlId}/${release.formIndex}`);
      if (characterId === 109002 && row.chargeDurationMs == null) {
        expect(release.startedAtMs - row.evidence.inputStartMs).toBe(1560);
        expect(holdMarker(blocksFor(result))).toMatchObject({
          endMs: release.startedAtMs, durationMs: 1560, holdDurationSource: 'auto-full-charge',
        });
      }
    }
    expect(releases.size).toBeGreaterThan(1);
  });

  it('returns a frozen empty list for unknown or unverified branches and the wrong owner', () => {
    for (const ids of [[101008, 10100810], [108005, 10800510], [108003, 10800312], [109002, 10800310]]) {
      const presets = listCnChargeTierPresets(...ids);
      expect(presets).toEqual([]);
      expect(Object.isFrozen(presets)).toBe(true);
    }
  });

  it('distinguishes holding a shield longer from proving a different release branch', async () => {
    for (const ms of [120, 3180]) {
      const result = await full(108005, 10800510, ms);
      expect(result.ok, result.error).toBe(true);
      expect(result.report.mainSkillLifecycles).toMatchObject([
        { controlId: 10800510, formIndex: 0, startedAtMs: 0, stoppedAtMs: ms },
        { controlId: 10800510, formIndex: 1, startedAtMs: ms },
      ]);
      expect(result.report.actorShields?.['actor-108005']?.history?.some(event => event.operation === 'grant') ?? false).toBe(false);
    }
    expect(listCnChargeTierPresets(108005, 10800510)).toEqual([]);
  });
});

describe('3217420 full report automatic hold markers', () => {
  it.each([
    { characterId: 108003, inputStartMs: 0, inputTimeMs: 1120, timeMs: 1120, endMs: 1120, source: 'auto-full-charge' },
    { characterId: 108003, precedingSkillId: 10800312, inputStartMs: 6000, inputTimeMs: 7120, timeMs: 7120, endMs: 7120, source: 'auto-full-charge' },
    { characterId: 199003, inputStartMs: 0, inputTimeMs: 1280, timeMs: 1280, endMs: 1280, source: 'auto-full-charge' },
    { characterId: 109002, grade: 0, precedingSkillId: 10900212, inputStartMs: 1800, endMs: 3360, source: 'auto-full-charge' },
    { characterId: 109002, grade: 1, precedingSkillId: 10900212, inputStartMs: 1800, endMs: 3360, source: 'auto-full-charge' },
    { characterId: 108002, inputStartMs: 0, endMs: null, source: null },
    { characterId: 108002, inputStartMs: 0, inputTimeMs: 120, timeMs: 520, chargeDurationMs: 120, endMs: 120, source: 'declared' },
    { characterId: 108001, precedingSkillId: 10800112, inputStartMs: 5380, endMs: null, source: null },
    { characterId: 108005, inputStartMs: 0, inputTimeMs: 0, timeMs: 20, endMs: null, source: null },
    { characterId: 101010, inputStartMs: 0, endMs: null, source: null },
  ])('projects $characterId grade $grade H at $inputStartMs to $endMs', async sample => {
    const { characterId, chargeDurationMs, inputStartMs, inputTimeMs, timeMs, endMs, source } = sample;
    const result = await full(characterId, characterId * 100 + 10, chargeDurationMs, sample);
    expect(result.ok, result.error).toBe(true);
    if (inputTimeMs != null) expect(result.report.chargingInputs).toContainEqual(expect.objectContaining({
      actionId: 'hold', status: 'source-release-resolved', inputTimeMs, timeMs,
    }));
    const blocks = blocksFor(result);
    if (characterId === 108001) {
      expect(blocks.find(action => action.id === 'hold')?.compoundHandoff).toMatchObject({ tailStartDeltaMs: 20 });
      expect(result.report.chargingInputs).toMatchObject([
        { semanticActionId: 'hold', mode: 'automatic-source-hold', status: 'source-hold-body', stoppedAtMs: 10940 },
      ]);
    }
    const marker = holdMarker(blocks);
    expect(marker).toMatchObject({ actionId: 'hold', startMs: inputStartMs, endMs,
      durationMs: endMs == null ? 0 : endMs - inputStartMs, holdDurationSource: source });
    const layout = layoutTimelineOperationMarkers([marker], { durationMs: 30000, compact: true });
    expect(layout.markers[0].hasHoldInterval).toBe(endMs != null);
  });

  it('rejects retained releases after an edit, a stale report or a mismatched receipt', async () => {
    const result = await full(108003, 10800310, null, { precedingSkillId: 10800312, inputStartMs: 6000 });
    expect(result.ok, result.error).toBe(true);
    const [prefix, action] = result.options.actions;
    const settledBlocks = blocksFor(result);
    const block = settledBlocks.find(row => row.id === action.id);
    expect(holdMarker([block]).endMs).toBe(7120);
    const edited = [prefix, { ...action, startMs: 6020 }];
    const withDraggedPrefix = settledBlocks.map(row => row.id === prefix.id ? { ...row, startMs: 20 } : row);
    const wrongReceipt = (fields) => ({
      ...result.report,
      chargingInputs: result.report.chargingInputs.map(receipt => ({ ...receipt, ...fields })),
    });
    const invalid = [
      blocksFor(result, { current: false }),
      blocksFor(result, { reportContextKey: 'old', contextKey: 'new' }),
      blocksFor(result, { actions: edited }),
      blocksFor(result, { report: wrongReceipt({ actorId: 'actor-199003' }) }),
      blocksFor(result, { report: wrongReceipt({ actionId: 'other-input' }) }),
      blocksFor(result, { report: wrongReceipt({ inputTimeMs: undefined }) }),
      blocksFor(result, { report: wrongReceipt({ actionId: 'child', semanticActionId: 'hold', semanticInputStartMs: 6020 }) }),
      [{ ...block, startMs: 6020 }],
      projectCnPlanningDragDisplay(withDraggedPrefix, { confirmed: false }),
      [{ ...block, actorId: 'actor-199003' }],
      [{ ...block, inputSkillId: 19900310 }],
    ];
    for (const blocks of invalid) expect(holdMarker(blocks)).toMatchObject({ endMs: null, durationMs: 0, holdDurationSource: null });
  });
});
