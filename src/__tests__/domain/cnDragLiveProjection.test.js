import { afterAll, describe, expect, it, vi } from 'vitest';
import { buildCnDragLiveIndex, projectCnDragLiveFrame } from '../../domain/cnDragLiveProjection';
import { createCnPlanningActionDraft, createCnPlanningSwitchDraft, createCurrentCnPlanning } from '../../domain/cnPlanningDraft';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import { resolveCnPlanningSource } from '../../domain/cnPlanningDraft';
import { createCnPlanningWorkerRuntime } from '../../features/workbench/cnPlanningWorkerRuntime';
import { projectCnEditOverlay } from '../../simulation/projection/cnEditOverlayProjection';

vi.hoisted(() => vi.stubEnv('MODE', 'cn-boss-public-beta'));
afterAll(() => vi.unstubAllEnvs());

const summer = 109002, xiaoyu = 101010, anise = 112002, lulu = 108002;
const nativeSource = 'cn-pc-3217420-planning';
const actor = id => `actor-${id}`;
const observationMs = 30000;
const heroAction = (id, actorCharacterId, skillId, startMs, actionKind = 'star-skill') =>
  ({ id, type: 'skill', actorCharacterId, skillId, startMs, actionKind });
const swapAction = (id, actorCharacterId, targetCharacterId, startMs) =>
  ({ id, type: 'switch', actorCharacterId, targetCharacterId, startMs });
const move = (index, movedActionIds, deltaMs, extra = {}) =>
  projectCnDragLiveFrame(index, { movedActionIds, deltaMs, ...extra });
const cd = (id, characterId, skillId, startMs, baseCooldownMs, readyMs = startMs + baseCooldownMs, maxCharges = 1) =>
  ({ id: `cd:${id}`, actionId: id, actorId: actor(characterId), skillId, skillSlot: 3, startMs,
    baseEndMs: startMs + baseCooldownMs, readyMs, maxCharges, modifications: [] });
const clock = (castId, startElapsedMs, endElapsedMs, clock = 'campaign') =>
  ({ startElapsedMs, endElapsedMs, clock, cause: 'skill', evidence: 'nominal', refs: [{ castId }] });
const report = overrides => ({ kind: 'cn-headless-result-report', observationEndMs: observationMs, ...overrides });
const times = rows => rows.map(row => [row.startElapsedMs, row.endElapsedMs]);
const cooldowns = frame => frame.timelineOverlays.cooldownBars;
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const row of Object.values(value)) freeze(row);
    Object.freeze(value);
  }
  return value;
};

function scene(team) {
  const ids = team ? [xiaoyu, anise, lulu] : [summer];
  const teamSlots = ids.map(characterId => ({ characterId }));
  const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, initialEnergy: 100,
    maxHp: 10000000, characterLevel: team ? 100 : 50, grade: team ? 6 : 0 };
  if (team) Object.assign(baseline, {
    nativeLoadout: 1, soulessenceId: 10014, soulessenceLevel: 1, soulessenceRank: 1, soulessenceGrade: 0,
    nativeEquipment: [1010211, 1020111, 1030111, 1040111, 1050111]
      .map(id => ({ id, level: 0, quality: 0, grade: 0 })),
  });
  const actions = [];
  const add = (characterId, slot, startMs) => actions.push(createCnPlanningActionDraft({
    id: `a${actions.length}`, characterId, skillId: characterId * 100 + slot, startMs,
    ...(slot === 1 ? { normalInputMode: 'tap' } : {}),
  }));
  const swap = (actorCharacterId, targetCharacterId, startMs) => actions.push(createCnPlanningSwitchDraft({
    id: `a${actions.length}`, actorCharacterId, targetCharacterId, startMs,
  }));
  if (team) {
    for (const start of [0, 3880]) for (const offset of [0, 360, 980, 1780, 2300]) add(xiaoyu, 1, start + offset);
    add(xiaoyu, 12, 6800);
    swap(xiaoyu, anise, 8600);
    for (const start of [11200, 13520]) for (const offset of [0, 200, 620]) add(anise, 1, start + offset);
    add(anise, 12, 15100);
    swap(anise, lulu, 17400);
    for (const start of [20000, 22340]) for (const offset of [0, 380, 880]) add(lulu, 1, start + offset);
    add(lulu, 12, 24000);
    add(lulu, 13, 25400);
  } else {
    [0, 1800, 5200, 6360, 7440, 10840, 12000, 13080, 18400, 20800].forEach(
      (startMs, i) => add(summer, [12, 10, 1, 1, 10, 1, 1, 10, 12, 13][i], startMs));
  }
  return { planning: createCurrentCnPlanning(), teamSlots, actions, baseline, observationMs,
    baselinesByCharacter: Object.fromEntries(ids.map(id => [id, { ...baseline }])),
    ...(team ? { petDeployments: [500001, 500537, 500092].map((petId, index) =>
      ({ ownerActorId: actor(ids[index]), petId, petLevel: 100, initialSp: 100 })) } : {}) };
}

function measure(index, lastId) {
  const run = i => move(index, [lastId], (i % 31 - 15) * 20);
  for (let i = 0; i < 200; i++) run(i);
  const samples = [];
  for (let i = 0; i < 500; i++) {
    const start = performance.now();
    run(i);
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  return { p50Ms: samples[249], p95Ms: samples[474] };
}

describe('CN drag live projection', () => {
  it.each([['A', false, 'full', 'cn-headless-result-report', 10],
    ['B', true, 'edit-fast', 'cn-edit-fast-report', 28]])(
    'projects native scene %s from the real Worker report within the frame budget',
    async (name, team, resultMode, kind, count) => {
      const options = scene(team);
      expect(options.actions).toHaveLength(count);
      const reply = await createCnPlanningWorkerRuntime()({ kind: 'cn-planning', bossScope: true, resultMode, options });
      expect(reply.ok, reply.error).toBe(true);
      const baseReport = freeze(reply.report);
      expect(baseReport.kind).toBe(kind);
      const catalog = resolveCnPlanningSource(options.planning).catalog;
      const index = buildCnDragLiveIndex({ ...options, catalog, baseReport });
      const root = options.actions.at(-1);
      const lastCast = index.clockTrace.intervals.find(row => row.ownerActionIds.includes(root.id));
      expect(lastCast).toBeDefined();
      const frame = move(index, [root.id], -180);
      const shifted = frame.clockTrace.intervals.find(row => row.ownerActionIds.includes(root.id));
      expect(shifted).toMatchObject({
        startElapsedMs: lastCast.startElapsedMs - 180,
        endElapsedMs: lastCast.endElapsedMs - 180,
        livePreviewState: 'estimated',
      });
      expect(frame.clockTrace.settlement).toBeNull();
      const owner = actor(root.actorCharacterId);
      const before = baseReport.resourceCurves.sp.series.find(s => s.actorId === owner);
      const projected = frame.resourceCurves.sp.series.find(s => s.actorId === owner);
      const prefix = values => values.filter(row => row.timeMs < frame.dirtyStartMs);
      expect(prefix(projected.points)).toEqual(prefix(before.points));
      const cost = before.events.find(row => row.actionId === root.id && row.delta < 0);
      expect(projected.events).toContainEqual(expect.objectContaining({ actionId: root.id, timeMs: cost.timeMs - 180 }));
      expect(frame.resourceCurves.toughness.points).toEqual(baseReport.resourceCurves.toughness.points);
      expect(frame.resourceCurves.toughness.breakWindows).toEqual(baseReport.resourceCurves.toughness.breakWindows);
      expect(frame.confidenceByTrack.toughness).toBe('unverified');
      const marks = frame.timelineOverlays.markTracks.flatMap(track => track.events);
      for (const track of baseReport.timelineOverlays.markTracks) {
        for (const event of track.events.filter(row => row.actionId === root.id)) {
          expect(marks).toContainEqual(expect.objectContaining({ actionId: root.id, timeMs: event.timeMs - 180 }));
        }
      }
      for (const row of baseReport.timelineOverlays.buffBars.filter(row => row.actionId === root.id)) {
        expect(frame.timelineOverlays.buffBars).toContainEqual(expect.objectContaining({
          id: row.id, startMs: row.startMs - 180, ownerActionId: root.id,
        }));
      }

      const beforeIndex = JSON.stringify(index);
      const beforeReport = JSON.stringify(baseReport);
      for (let i = 0; i < 100; i++) move(index, [root.id], i * 20 - 1000);
      expect(JSON.stringify(index)).toBe(beforeIndex);
      expect(JSON.stringify(baseReport)).toBe(beforeReport);
      expect(Object.isFrozen(frame.timelineOverlays.cooldownBars)).toBe(true);
      const timing = measure(index, root.id);
      process.stdout.write(`cnDragLiveProjection ${name} P50=${timing.p50Ms.toFixed(4)}ms P95=${timing.p95Ms.toFixed(4)}ms\n`);
      expect(timing.p95Ms).toBeLessThan(2);

      if (!team) {
        const early = move(index, ['a8'], 15500 - options.actions[8].startMs);
        expect(early.dirtyStartMs).toBe(0);
        expect(early.diagnostics).toContainEqual(expect.objectContaining({
          rootActionId: 'a8', code: 'cooldown-not-ready', readyAtMs: 16020, remainingMs: 520, livePreview: true,
        }));
        expect(cooldowns(early).find(bar => bar.actionId === 'a8').conflict).toEqual({
          detected: true, readyAtMs: 16020, remainingMs: 520, conflictingActionId: 'a0',
        });
        expect(cooldowns(move(index, ['a8'], 16020 - options.actions[8].startMs))
          .find(bar => bar.actionId === 'a8').conflict).toBeNull();
        const overlay = projectCnEditOverlay({ report: baseReport, revision: 1, contextHash: 'fixture', diagnostics: [],
          acceptedIds: options.actions.map(row => row.id) });
        const fromPartial = buildCnDragLiveIndex({ ...options, catalog, baseReport: overlay });
        expect(fromPartial.baseKind).toBe('cn-edit-overlay');
        const partialFrame = move(fromPartial, [root.id], -180);
        expect(partialFrame.clockTrace.intervals).toEqual(frame.clockTrace.intervals);
        expect(partialFrame.resourceCurves.sp).toEqual(frame.resourceCurves.sp);
        expect(partialFrame.timelineOverlays.markTracks).toEqual(frame.timelineOverlays.markTracks);
      } else {
        const luluE = index.cooldownBars.find(bar => bar.actionId === 'a26');
        expect(luluE.maxCharges).toBe(2);
        const second = heroAction('second-charge', lulu, 10800212, 27000);
        const third = heroAction('third-charge', lulu, 10800212, 28000);
        const candidate = projectCnDragLiveFrame(index, { kind: 'insert', insertedAction: second,
          draftActions: [...options.actions, second, third] });
        expect(cooldowns(candidate).find(bar => bar.actionId === second.id).conflict).toBeNull();
        expect(candidate.diagnostics).toContainEqual(expect.objectContaining({
          rootActionId: third.id, code: 'cooldown-not-ready', readyAtMs: luluE.readyMs, remainingMs: luluE.readyMs - 28000,
        }));
      }
    }, 120000);

  it('binds explicit cast groups, handles both clock bases, and preserves an ambiguous mixed union', () => {
    const actions = [heroAction('p', summer, 10900212, 0), heroAction('r', summer, 10900213, 3000)];
    const baseReport = report({
      triggeredSkillGroups: [{ actionId: 'r', sourceActionIds: ['r', 'tail'], finalActionId: 'tail' }],
      mainSkillLifecycles: [{ actionId: 'tail', castId: 'cast', stoppedAtMs: 4100 }],
      clockTrace: { intervals: [clock('p', 0, 900), clock('cast', 3000, 4000), clock('cast', 3000, 3400, 'combat'),
        { ...clock('cast', 4300, 4600), refs: [{ castId: 'cast' }, { castId: 'unknown' }] }] },
    });
    const index = buildCnDragLiveIndex({ baseReport, actions });
    expect(index.castIdToRootActionId.cast).toBe('r');
    expect(index.castIdToRootActionId.unknown).toBeUndefined();
    const shifted = move(index, ['r'], -2400);
    expect(times(shifted.clockTrace.intervals)).toEqual([[0, 1600], [4300, 4600], [600, 1000]]);
    expect(shifted.clockTrace.intervals[0].ownerActionIds).toEqual(['p', 'r']);
    expect(shifted.clockTrace.intervals[1].livePreviewState).toBe('uncertain');
    expect(shifted.dirtyStartMs).toBe(0);
    expect(times(move(index, ['r'], -3100).clockTrace.intervals)).toEqual([[0, 1000], [4300, 4600], [0, 400]]);
  });

  it('re-evaluates a rejected cast against a real partial edit-fast receipt', async () => {
    const options = scene(false);
    options.actions = [options.actions[0], { ...options.actions[8], startMs: 8000 }];
    const partial = await createCnPlanningWorkerRuntime()({ kind: 'cn-planning', bossScope: true,
      policy: 'edit-partial-v1', resultMode: 'edit-fast', revision: 5, options });
    expect(partial, partial.error).toMatchObject({ ok: true, partial: true,
      editOverlay: { kind: 'cn-edit-overlay', acceptedIds: ['a0'], rejectedIds: ['a8'] } });
    const index = buildCnDragLiveIndex({ ...options, baseReport: partial.editOverlay });
    expect(index.baseDiagnostics).toContainEqual(expect.objectContaining({ code: 'cooldown-not-ready' }));
    const stillEarly = move(index, ['a8'], 10000 - 8000);
    expect(stillEarly.diagnostics).toHaveLength(1);
    expect(stillEarly.diagnostics[0]).toMatchObject({ rootActionId: 'a8', readyAtMs: 16020, remainingMs: 6020 });
    expect(move(index, ['a8'], 16020 - 8000).diagnostics).toEqual([]);
  }, 60000);

  it('rechecks the real Summer cooldown when the six-grade spear refund moves past E2', async () => {
    const options = scene(false);
    options.baseline.grade = 6;
    options.baselinesByCharacter[summer].grade = 6;
    const draft = (id, slot, startMs) => createCnPlanningActionDraft({
      id, characterId: summer, skillId: summer * 100 + slot, startMs,
    });
    options.actions = [draft('e1', 12, 0), draft('h', 10, 1800), draft('e2', 12, 15940)];
    const runtime = createCnPlanningWorkerRuntime();
    const run = (input, resultMode = 'full') => runtime({ kind: 'cn-planning', bossScope: true, resultMode, options: input });
    const full = await run(options);
    const fast = await run(options, 'edit-fast');
    expect(full.ok, full.error).toBe(true);
    expect(fast.ok, fast.error).toBe(true);
    const e1 = bars => bars.find(bar => bar.actionId === 'e1');
    expect(e1(full.report.timelineOverlays.cooldownBars)).toMatchObject({
      readyMs: 15020, modifications: [{ timeMs: 3360, deltaMs: -1000 }],
    });
    expect(e1(full.report.timelineOverlays.cooldownBars).modifications[0].actionId).toBeUndefined();
    const indexed = buildCnDragLiveIndex({ ...options, baseReport: full.report });
    expect(e1(indexed.cooldownBars).modifications[0].ownerActionId).toBe('h');
    const fromFast = buildCnDragLiveIndex({ ...options, baseReport: fast.report });
    expect(e1(fromFast.cooldownBars).modifications[0].ownerActionId).toBeNull();

    const shifted = startMs => ({ ...options, actions: options.actions.map(row => row.id === 'h' ? { ...row, startMs } : row) });
    const strict = await run(shifted(17800));
    expect(strict).toMatchObject({ ok: false, error: expect.stringContaining('来源冷却尚未恢复（69ms）') });
    for (const index of [indexed, fromFast]) {
      const frame = move(index, ['h'], 16000);
      expect(e1(cooldowns(frame))).toMatchObject({ readyMs: 16020, livePreviewState: 'uncertain', modifications: [] });
      expect(cooldowns(frame).find(bar => bar.actionId === 'e2').conflict).toBeNull();
      expect(frame.diagnostics).toContainEqual(expect.objectContaining({
        code: 'cooldown-not-ready', severity: 'uncertain', rootActionId: 'e2',
        readyAtMs: 16020, remainingMs: 80, relatedActionIds: ['e1'],
      }));
    }
    const nearby = await run(shifted(1820));
    expect(nearby.ok, nearby.error).toBe(true);
    const retained = move(indexed, ['h'], 20);
    expect(e1(cooldowns(retained))).toMatchObject({
      readyMs: e1(nearby.report.timelineOverlays.cooldownBars).readyMs,
      modifications: [{ ownerActionId: 'h', timeMs: 3380 }],
    });
    expect(retained.diagnostics).toEqual([]);
    const afterRefund = move(fromFast, ['e2'], 20);
    expect(e1(cooldowns(afterRefund)).readyMs).toBe(15020);
    expect(afterRefund.diagnostics).toEqual([]);
  }, 60000);

  it('moves native charges in serial, never spends an exhausted charge, and clears the conflict at recovery', () => {
    const actions = [heroAction('e1', lulu, 10800212, 0), heroAction('e2', lulu, 10800212, 1200),
      heroAction('e3', lulu, 10800212, 5000), heroAction('e4', lulu, 10800212, 17000)];
    const baseReport = report({ timelineOverlays: { cooldownBars: [
      cd('e1', lulu, 10800212, 0, 4800, 4800, 2), cd('e2', lulu, 10800212, 1200, 4800, 4800, 2),
      cd('e3', lulu, 10800212, 5000, 4800, 9600, 2), cd('e4', lulu, 10800212, 17000, 4800, 21800, 2),
    ] } });
    const index = buildCnDragLiveIndex({ baseReport, actions });
    const invalid = move(index, ['e3'], -1000);
    expect(invalid.diagnostics).toEqual([expect.objectContaining({
      rootActionId: 'e3', relatedActionIds: ['e1'], remainingMs: 800, readyAtMs: 4800,
    })]);
    expect(cooldowns(invalid).find(bar => bar.actionId === 'e2').conflict).toBeNull();
    expect(move(index, ['e3'], -200).diagnostics).toEqual([]);
    const blockedLater = move(index, ['e4'], 9000 - 17000);
    expect(blockedLater.diagnostics).toContainEqual(expect.objectContaining({
      rootActionId: 'e4', relatedActionIds: ['e2'], readyAtMs: 9600, remainingMs: 600,
    }));
  });

  it('leaves detached and unbound effects in place, and does not preserve an invented refresh extension', () => {
    const actions = [heroAction('early', summer, 10900212, 0), heroAction('refresh', summer, 10900213, 4000)];
    const effect = { id: 'brave', instanceId: 'brave-1', actionId: 'early', startMs: 0, endMs: 9000,
      naturalEndMs: 5000, durationMs: 9000, refreshTimesMs: [4200] };
    const prefix = { id: 'prefix', startMs: 0, endMs: 2000, durationMs: 2000, refreshTimesMs: [] };
    const missing = { id: 'unbound', startMs: 4000, endMs: 8000, durationMs: 4000 };
    const baseReport = report({
      timelineOverlays: { buffBars: [effect], enemyDebuffs: [prefix, missing] },
      effects: { buffLifecycles: [{ instanceId: 'brave-1', operation: 'refresh', timeMs: 4200, actionId: 'refresh' }] },
    });
    const frame = move(buildCnDragLiveIndex({ actions, baseReport }), ['refresh'], 2000);
    expect(frame.dirtyStartMs).toBe(0);
    expect(frame.timelineOverlays.buffBars[0]).toMatchObject({ endMs: 5000, refreshTimesMs: [], livePreviewState: 'uncertain' });
    expect(frame.timelineOverlays.enemyDebuffs[1]).toMatchObject({ startMs: 4000, livePreviewState: 'uncertain' });
  });

  it('repairs mark order when the consume action is dragged before its application', () => {
    const actions = [heroAction('gain', summer, 10900212, 3000), heroAction('consume', summer, 10900213, 6000)];
    const baseReport = report({ timelineOverlays: { markTracks: [{
      elementId: 350, element: '水', maxStacks: 2, segments: [], events: [
        { actionId: 'gain', timeMs: 3300, delta: 2, stacksBefore: 0, stacksAfter: 2, kind: 'change' },
        { actionId: 'gain', consumeActionId: 'consume', timeMs: 6200, delta: -2, kind: 'consume', consumedStacks: 2 },
      ],
    }] } });
    const track = move(buildCnDragLiveIndex({ actions, baseReport }), ['consume'], -3500).timelineOverlays.markTracks[0];
    expect(track.events.map(row => [row.timeMs, row.stacksAfter])).toEqual([[2700, 0], [3300, 2]]);
    expect(track.segments[0]).toMatchObject({ startMs: 3300, endMs: observationMs, stacks: 2, actionId: 'gain' });
  });

  it('reapplies only recorded SP deltas and preserves points before the dirty boundary', () => {
    const actions = [heroAction('gain', summer, 10900212, 3000), heroAction('cost', summer, 10900213, 4000)];
    const baseReport = report({ resourceCurves: { sp: { max: 100, series: [{ actorId: actor(summer),
      points: [{ timeMs: 0, value: 95 }, { timeMs: 1000, value: 95 }, { timeMs: 3100, value: 100 },
        { timeMs: 4000, value: 10 }],
      events: [{ timeMs: 3100, delta: 5, actionId: 'gain' }, { timeMs: 4000, delta: -90, actionId: 'cost' }],
    }] }, toughness: { max: 2000, points: [{ timeMs: 0, value: 2000 }], breakWindows: [] } } });
    const frame = move(buildCnDragLiveIndex({ actions, baseReport }), ['cost'], -2000);
    expect(frame.dirtyStartMs).toBe(2000);
    expect(frame.resourceCurves.sp.series[0].points).toEqual([
      { timeMs: 0, value: 95 }, { timeMs: 1000, value: 95 }, { timeMs: 2000, value: 5 }, { timeMs: 3100, value: 10 },
    ]);
    expect(frame.resourceCurves.toughness.breakWindows).toEqual([]);
    expect(frame.confidenceByTrack.toughness).toBe('unverified');
  });

  it('supports a cold insert, switch cooldown and duplicate hero inputs while preserving baseline curves', () => {
    const e = heroAction('e', summer, 10900212, 0);
    const teamSlots = [{ characterId: summer }, { characterId: xiaoyu }];
    const catalog = { sourceSnapshotId: nativeSource, heroes: [{ actions: [
      { skillId: e.skillId, cooldownMs: 16000, skillSlot: 3, actionKind: 'star-skill' },
    ] }] };
    const actions = [e, swapAction('s1', summer, xiaoyu, 1000), swapAction('s2', xiaoyu, summer, 2000)];
    const index = buildCnDragLiveIndex({ baseReport: null, actions, catalog, teamSlots,
      baselinesByCharacter: { [summer]: { initialEnergy: 30 }, [xiaoyu]: { initialEnergy: 0, initialSpecialResources: { 101010115: 10 } } },
    });
    const insertion = projectCnDragLiveFrame(index, { kind: 'insert', insertedAction: { ...e, id: 'in', startMs: 1000 } });
    expect(insertion).toMatchObject({ kind: 'cn-drag-live-frame', coldStart: true, dirtyStartMs: 0,
      confidenceByTrack: { clockTrace: 'unverified', sp: 'unverified', toughness: 'unverified' } });
    expect(cooldowns(insertion).find(bar => bar.actionId === 'in')).toMatchObject({
      poolKey: 'actor-109002|hero|3', livePreviewState: 'estimated',
      conflict: { detected: true, readyAtMs: 16000, remainingMs: 15000, conflictingActionId: 'e' },
    });
    expect(insertion.resourceCurves.sp.series[0].points[0].value).toBe(30);
    expect(insertion.resourceCurves.sp.series[0].events).toEqual([]);
    expect(insertion.resourceCurves.toughness.points).toEqual([]);
    expect(insertion.specialResources[0]).toMatchObject({ initial: 10, finalValue: 10, samples: [] });
    const conflict = move(index, ['s2'], -760);
    expect(conflict.diagnostics).toContainEqual(expect.objectContaining({
      rootActionId: 's2', code: 'switch-cooldown', remainingMs: 160, readyAtMs: 1400,
    }));
    expect(move(index, ['s2'], -600).diagnostics).toEqual([]);
    const duplicate = projectCnDragLiveFrame(index, { kind: 'insert', insertedAction: {
      ...heroAction('other', summer, 10900213, 0), actionKind: 'ultimate',
    } });
    expect(duplicate.diagnostics).toContainEqual(expect.objectContaining({
      code: 'duplicate-timestamp', rootActionId: 'other', timeMs: 0, relatedActionIds: ['e'],
    }));
    const pet = projectCnDragLiveFrame(index, { kind: 'insert', insertedAction: {
      ...heroAction('q', summer, 10900299, 0), actionKind: 'pet-command',
    } });
    expect(pet.diagnostics).toEqual([]);
  });

  it('leaves read-only resources unobserved on a real cold catalog and retains valid initial stock', () => {
    const catalog = resolveCnPlanningSource(createCurrentCnPlanning()).catalog;
    const ruby = 103002;
    for (const characterId of [ruby, 107001, 111001]) {
      const index = buildCnDragLiveIndex({ catalog, teamSlots: [{ characterId }],
        baselinesByCharacter: { [characterId]: { initialEnergy: 100, grade: 6 } } });
      const frame = projectCnDragLiveFrame(index, { kind: 'insert',
        insertedAction: heroAction('i', characterId, characterId * 100 + 12, 0) });
      expect(frame.coldStart).toBe(true);
      expect(frame.specialResources).toEqual([]);
    }
    const cold = value => buildCnDragLiveIndex({ catalog, teamSlots: [{ characterId: xiaoyu }],
      baselinesByCharacter: { [xiaoyu]: { initialSpecialResources: { 101010115: value } } } });
    expect(projectCnDragLiveFrame(cold(10)).specialResources[0])
      .toMatchObject({ elementId: 101010115, initial: 10, finalValue: 10, editableInitial: true });
    expect(projectCnDragLiveFrame(cold(null)).specialResources).toEqual([]);

    const observed = { actorId: actor(ruby), elementId: 103002047, editableInitial: false,
      initial: null, finalValue: 1, samples: [{ timeMs: 540, after: 1 }] };
    const index = buildCnDragLiveIndex({ catalog, baseReport: report({ specialResources: [observed] }) });
    expect(projectCnDragLiveFrame(index).specialResources[0]).toMatchObject(observed);
  });

  it('never synthesizes per-action live-cd bars or false conflicts for 3-charge ground dodge while preserving settled 1000->2020ms bar', () => {
    const chiyo = 104001;
    const dodgeSkillId = 10400114;
    const makeDodge = (id, startMs) => ({
      ...heroAction(id, chiyo, dodgeSkillId, startMs),
      actionKind: 'dodge',
      inputActionKind: 'dodge',
    });
    const actions = [
      makeDodge('d1', 0),
      makeDodge('d2', 500),
      makeDodge('d3', 1000),
      makeDodge('d4', 2020),
    ];
    const settledDodgeBar = {
      id: 'cd:actor-104001:hero:dodge:10400114:1000:0',
      actorId: actor(chiyo),
      petId: null,
      actionId: 'd3',
      skillId: dodgeSkillId,
      skillSlot: 101,
      actionKind: 'dodge',
      startMs: 1000,
      baseEndMs: 2000,
      readyMs: 2020,
      chargesBefore: 1,
      chargesAfter: 0,
      maxCharges: 3,
      modifications: [],
      conflict: null,
    };
    const baseReport = report({
      actions: actions.map(a => ({ id: a.id, actorId: a.actorId, skillId: a.skillId, startMs: a.startMs })),
      timelineOverlays: { buffBars: [], enemyDebuffs: [], markTracks: [], cooldownBars: [settledDodgeBar] },
    });
    const index = buildCnDragLiveIndex({
      baseReport,
      actions,
      catalog: {
        sourceSnapshotId: 'cn-pc-35102511-planning',
        heroes: [{ actions: [{ skillId: dodgeSkillId, actionKind: 'dodge', skillSlot: 101, cooldownMs: 1000, coolDownCount: 3 }] }],
      },
      teamSlots: [{ characterId: chiyo }],
    });

    // Dragging 4th dodge both forward (+80ms -> 2100ms) and backward (-520ms -> 1500ms)
    for (const deltaMs of [80, -520]) {
      const frame = move(index, ['d4'], deltaMs);
      const bars = cooldowns(frame);
      expect(bars.some(b => String(b.id ?? '').startsWith('live-cd:'))).toBe(false);
      expect(bars).toHaveLength(1);
      expect(bars[0]).toMatchObject({
        id: settledDodgeBar.id,
        actionId: 'd3',
        startMs: 1000,
        readyMs: 2020,
        skillSlot: 101,
        actionKind: 'dodge',
        conflict: null,
      });
      expect(frame.diagnostics.filter(d => d.code === 'cooldown-not-ready')).toEqual([]);
    }
  });
});
