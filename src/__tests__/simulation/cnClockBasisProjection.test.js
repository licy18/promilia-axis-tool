import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { createCnClockProjection, createCnClockTrace, projectCnClockBasisMetrics } from '../../simulation/projection/cnClockBasisProjection';
import { parseCnRecoveredBattleReport, summarizeCnRecoveredBattleReport } from '../../domain/cnRecoveredBattleReport';
import { createRecoveredBattleClock } from '../../domain/cnRecoveredBattleEvents';
import { createCnRecoveredAbyssRounds } from '../../domain/cnRecoveredAbyssRounds';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { projectCnSearchCycle } from '../../cn-search/cnSearchCycle';

const interval = (startElapsedMs, endElapsedMs, clock = 'campaign') =>
  ({ startElapsedMs, endElapsedMs, clock, cause: 'unknown', evidence: 'sync', refs: [] });
const trace = (intervals, coverageEndElapsedMs = 1000, scoringStartElapsedMs = 0) =>
  createCnClockTrace({ source: 'protocol', coverageEndElapsedMs, scoringStartElapsedMs, intervals });

describe('CN clock scoring projection', () => {
  it('merges overlapping and nested intervals on each clock, with a half-open scoring anchor', () => {
    const clockTrace = trace([interval(400, 800), interval(200, 600), interval(350, 500), interval(100, 900, 'combat')], 1000, 250);
    expect(clockTrace.intervals.map(row => [row.clock, row.startElapsedMs, row.endElapsedMs]))
      .toEqual([['combat', 100, 900], ['campaign', 200, 800]]);
    const projection = createCnClockProjection(clockTrace);
    expect(projection.at(500)).toEqual({ elapsedMs: 250, pausedMs: 250, campaignMs: 0 });
    expect(projection.at(1000)).toEqual({ elapsedMs: 750, pausedMs: 550, campaignMs: 200 });
    expect(projection.cutoff('campaign', 0)).toEqual({ status: 'complete', elapsedCutoffMs: 250 });
    expect(projection.cutoff('campaign', 200)).toEqual({ status: 'complete', elapsedCutoffMs: 1000 });
  });

  it('refuses unobserved or unclosed spans and protects zero denominators', () => {
    const incomplete = trace([interval(100, null)]);
    const projection = createCnClockProjection(incomplete);
    expect(incomplete.issues).toContain('存在未闭合的停表区间');
    expect(projection.at(100).campaignMs).toBe(100);
    expect(projection.at(101).campaignMs).toBeNull();
    expect(projection.at(1010).elapsedMs).toBeNull();
    expect(projection.cutoff('campaign', 101).status).toBe('unavailable');
    expect(projectCnClockBasisMetrics({ trace: incomplete, hits: [], durations: [0] }).campaign.windows[0])
      .toMatchObject({ status: 'complete', hpDamage: 0, dps: null });
  });

  it('excludes the full plateau at the cutoff but retains a committed lethal hit on that plateau', () => {
    const ratings = projectCnClockBasisMetrics({ trace: trace([interval(400, 800)]),
      hits: [{ timeMs: 300, hpDamage: 15 }, { timeMs: 400, hpDamage: 20 }, { timeMs: 700, hpDamage: 65 }],
      durations: [400, 401, 1000],
      lethal: { timeMs: 700, hitKey: 'late-on-plateau', runtimeSequenceIndex: 8 },
    });
    expect(ratings.campaign.windows).toEqual([
      { durationMs: 400, elapsedCutoffMs: 400, hpDamage: 15, dps: 37.5, status: 'complete' },
      { durationMs: 401, elapsedCutoffMs: 801, hpDamage: 100, dps: 100 / .401, status: 'complete' },
      { durationMs: 1000, elapsedCutoffMs: null, hpDamage: null, dps: null, status: 'incomplete' },
    ]);
    expect(ratings.campaign.firstLethal).toEqual({
      elapsedMs: 700, campaignMs: 400, hitKey: 'late-on-plateau', runtimeSequenceIndex: 8,
    });
  });

  it('scores through the lethal hit on each clock and keeps fixed windows half-open', () => {
    const ratings = projectCnClockBasisMetrics({
      trace: trace([interval(1800, 2600)], 8000, 1000),
      hits: [
        { timeMs: 980, hpDamage: 900, runtimeSequenceIndex: 0 },
        { timeMs: 1000, hpDamage: 100, runtimeSequenceIndex: 1 },
        { timeMs: 5000, hpDamage: 300, runtimeSequenceIndex: 2 },
        { timeMs: 5000, hpDamage: 0, runtimeSequenceIndex: 3 },
        { timeMs: 5020, hpDamage: 0, runtimeSequenceIndex: 4 },
      ],
      durations: [4000],
      lethal: { timeMs: 5000, hitKey: 'lethal', runtimeSequenceIndex: 2 },
    });
    expect(ratings.elapsed).toMatchObject({
      firstLethal: { elapsedMs: 4000, campaignMs: 3200 }, killHpDamage: 400, killDps: 100,
      windows: [{ elapsedCutoffMs: 5000, hpDamage: 100, dps: 25, status: 'complete' }],
    });
    expect(ratings.campaign).toMatchObject({
      firstLethal: { elapsedMs: 4000, campaignMs: 3200 }, killHpDamage: 400, killDps: 125,
      windows: [{ elapsedCutoffMs: 5800, hpDamage: 400, dps: 100, status: 'complete' }],
    });
  });

  it('uses sequence only on the lethal tick and keeps missing evidence at earlier times', () => {
    const score = earlierDamage => projectCnClockBasisMetrics({
      trace: trace([]), durations: [],
      hits: [
        { timeMs: 100, hpDamage: earlierDamage, runtimeSequenceIndex: 4 },
        { timeMs: 600, hpDamage: 75, runtimeSequenceIndex: 2 },
        { timeMs: 600, hpDamage: null, runtimeSequenceIndex: 3 },
      ],
      lethal: { timeMs: 600, runtimeSequenceIndex: 2 },
    });
    expect(score(25).elapsed).toMatchObject({ killHpDamage: 100, killDps: 100 / .6 });
    expect(score(null).campaign).toMatchObject({ killHpDamage: null, killDps: null });
  });

  it('leaves kill damage or its DPS unavailable when the required clock or kill is missing', () => {
    const score = (intervals, lethal) => projectCnClockBasisMetrics({
      trace: trace(intervals), hits: [{ timeMs: lethal?.timeMs ?? 0, hpDamage: 100 }], durations: [], lethal,
    });
    const instant = score([], { timeMs: 0 });
    expect(instant.elapsed).toMatchObject({ killHpDamage: 100, killDps: null });
    expect(instant.campaign).toMatchObject({ killHpDamage: 100, killDps: null });
    const plateau = score([interval(0, 800)], { timeMs: 400 });
    expect(plateau.campaign).toMatchObject({ killHpDamage: 100, killDps: null });
    const incomplete = score([interval(200, null)], { timeMs: 400 });
    expect(incomplete.elapsed).toMatchObject({ killHpDamage: 100, killDps: 250 });
    expect(incomplete.campaign).toMatchObject({ firstLethal: null, killHpDamage: null, killDps: null });
    const survival = score([], null);
    expect(survival.elapsed).toMatchObject({ firstLethal: null, killHpDamage: null, killDps: null });
    expect(survival.campaign).toMatchObject({ firstLethal: null, killHpDamage: null, killDps: null });
  });

  it('uses the campaign difference across an elapsed cycle boundary and rejects a fully paused round', () => {
    const boundaryAt = () => ({ activeActorId: 'hero', heroes: [], kibos: [], cooldowns: [], switchCooldownMs: 0,
      enemyHp: 100, enemyToughness: 1, weakBreakState: 'none', weakBreakElapsedMs: null, enemyShields: [] });
    const evaluate = intervals => {
      const projection = createCnClockProjection(trace(intervals, 2000));
      return projectCnSearchCycle({ cycle: { cycleMs: 1000, cycles: 2, measureCycle: 2 }, clockBasis: 'campaign',
        boundaryAt, terminalEnemyHp: 100, weakBreakTransitions: [], issues: [], campaignAt: t => projection.at(t).campaignMs,
        snapshots: [100, 1100].map(timeMs => ({ timeMs, trackKey: 'enemyHpDamage',
          before: { enemyHp: { currentValue: 100 } }, after: { enemyHp: { currentValue: 90 } } })),
      });
    };
    expect(evaluate([interval(800, 1200)])).toMatchObject({
      closed: true, measuredCycleDurationMs: 800, cycleDamages: [10, 10], steadyStateDps: 12.5,
    });
    expect(evaluate([interval(20, 20 + 1000 / 60), interval(1020, 1020 + 1000 / 60)]).closed).toBe(true);
    expect(evaluate([interval(1000, 2000)])).toMatchObject({
      closed: false, measuredCycleDurationMs: 0, cycleDamages: [10, 10], steadyStateDps: null,
    });
  });

  it('keeps a reset from a later room outside the paired clock and retains unclosed evidence', () => {
    const packet = (line, kind, data) => ({ source: { line, direction: 's2c' }, kind, data });
    const sync = (line, sync_time_ms, now_ms, paused) => packet(line, 'SCPausableClockSync',
      { name: 'campaign', sync_time_ms, now_ms, paused, total_paused_ms: sync_time_ms - now_ms });
    const rows = [packet(1, 'SceneModeChange', { mode: 16 }), sync(2, 1000, 1000, false),
      sync(4, 1200, 1200, true), sync(5, 1240, 1200, true), sync(6, 1300, 1200, false),
      sync(7, 1400, 1300, true), packet(8, 'SceneModeChange', { mode: 16 }), sync(9, 1600, 1600, false)];
    const log = createRecoveredBattleClock(rows, { abyss: { roomEntry: { source: { line: 3 } } } });
    expect(log.clockTrace).toMatchObject({ source: 'protocol', origin: 'room-sync', originProtocolMs: 1000 });
    expect(log.clockTrace.intervals.map(row => [row.startElapsedMs, row.endElapsedMs])).toEqual([[200, 300], [400, null]]);
  });

  it('continues scanning campaign after a valid combat packet rolls back its cumulative pause', () => {
    const packet = (line, kind, data) => ({ source: { line, direction: 's2c' }, kind, data });
    const sync = (line, name, sync_time_ms, now_ms, paused) => packet(line, 'SCPausableClockSync',
      { name, sync_time_ms, now_ms, paused, total_paused_ms: sync_time_ms - now_ms });
    const rows = [packet(1, 'SceneModeChange', { mode: 16 }), sync(2, 'campaign', 1000, 1000, false),
      sync(4, 'combat', 1100, 1100, true), sync(5, 'combat', 1200, 1100, false),
      sync(6, 'combat', 1300, 1280, true),
      sync(7, 'campaign', 1400, 1400, true), sync(8, 'campaign', 1500, 1400, false)];
    const { clockTrace } = createRecoveredBattleClock(rows, { abyss: { roomEntry: { source: { line: 3 } } } });
    expect(clockTrace.source).toBe('protocol');
    expect(clockTrace.issues).toContain('第 6 行 combat 时钟跨房归零或倒退');
    expect(clockTrace.intervals.map(row => [row.clock, row.startElapsedMs, row.endElapsedMs]))
      .toEqual([['combat', 100, 200], ['campaign', 400, 500]]);
  });

  it('closes a zero-span sync on each clock without adding pause time or invalidating later pairs', () => {
    const sync = (line, name, sync_time_ms, now_ms, paused) => ({
      source: { line, direction: 's2c' }, kind: 'SCPausableClockSync',
      data: { name, sync_time_ms, now_ms, paused, total_paused_ms: sync_time_ms - now_ms },
    });
    const battle = { serverStartTimeMs: 1000 };
    const rows = [
      sync(1, 'campaign', 1000, 1000, false), sync(2, 'combat', 1000, 1000, false),
      sync(3, 'campaign', 1100, 1100, true), sync(4, 'combat', 1100, 1100, true),
      sync(5, 'campaign', 1100, 1100, true), sync(6, 'campaign', 1100, 1100, false),
      sync(7, 'combat', 1100, 1100, false), sync(8, 'combat', 1100, 1100, false),
      sync(9, 'campaign', 1200, 1200, true), sync(10, 'campaign', 1250, 1200, false),
    ];
    const log = createRecoveredBattleClock(rows, battle);
    expect(log.clockTrace).toMatchObject({ source: 'protocol', issues: [] });
    expect(log.clockTrace.intervals.map(row => [row.clock, row.startElapsedMs, row.endElapsedMs]))
      .toEqual([['campaign', 200, 250]]);
    expect(log.pauseDurationMs).toBe(50);
    const invalid = createRecoveredBattleClock(rows.slice(0, 5).concat(sync(6, 'campaign', 1100, 1099, false)), battle);
    expect(invalid.clockTrace).toMatchObject({ source: 'unavailable' });
    expect(invalid.clockTrace.issues).toContain('第 6 行 campaign 停表累计无法配对');
    expect(createRecoveredBattleClock(rows.slice(0, 5), battle).clockTrace.intervals
      .map(row => [row.clock, row.startElapsedMs, row.endElapsedMs])).toEqual([['campaign', 100, null], ['combat', 100, null]]);
  });
});

const yanxiongCapture = fileURLToPath(new URL(
  '../../../work/cn-open-beta-3217420/abyss-replay/captures/34930-34940/34930-yanxiong-single-boss.json', import.meta.url,
));

it.runIf(existsSync(yanxiongCapture))('recovers the archived single boss clock and counts its one-way server receipt once', () => {
  const catalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === 'cn-pc-3217420-planning');
  const [round] = createCnRecoveredAbyssRounds(JSON.parse(readFileSync(yanxiongCapture, 'utf8')), catalog);
  const { clockTrace, battle, events } = round.log;
  expect(clockTrace).toMatchObject({ source: 'protocol', scoringStartElapsedMs: 6827, coverageEndElapsedMs: 109703 });
  expect(battle.pauseDurationMs).toBe(10881);
  expect(createCnClockProjection(clockTrace).at(clockTrace.coverageEndElapsedMs))
    .toMatchObject({ elapsedMs: 102876, campaignMs: 91995, pausedMs: 10881 });
  const [target] = round.enemies;
  const hits = events.filter(row => row.type === 'damage' && row.targetId === target.unitId);
  expect(hits.filter(row => row.payload.dmg_inc_id === 7104).map(row => [row.sourceLine, row.hpDamage]))
    .toEqual([[93999, 1446]]);
  expect(hits.find(row => row.sourceLine === 96440).payload.is_break).toBe(false);
  expect(hits.find(row => row.sourceLine === 97013).payload).toMatchObject({ is_break: true, change_break_val: -34 });
});

const recordings = [
  ['32051', 'C:/Codex/AzPr Map/work/battle-json-20261207/战斗报告_32051_20261207.json', 6686, 122282, 12388],
  ['34870', 'C:/Users/CORE/Downloads/12071927/战斗复盘_1.json', 6747, 1094698, 17245],
  ['34880', 'C:/Users/CORE/Downloads/12071927/战斗复盘_2.json', 48569, 1488087, 270324],
  ['34890', 'C:/Users/CORE/Downloads/12082129/战斗复盘_1.json', 7561, 1359696, 31339],
  ['34900', 'C:/Users/CORE/Downloads/12082129/战斗复盘_2.json', 49149, 1343178, 214848],
];
const study = fileURLToPath(new URL('../../../work/cn-open-beta-3217420/time-stop-clock-basis-research.md', import.meta.url));

for (const [id, path, paused, damage, campaignMs] of recordings) {
  it.runIf(existsSync(path) && existsSync(study))(`matches recording ${id} to every published campaign interval`, () => {
    const log = parseCnRecoveredBattleReport(JSON.parse(readFileSync(path, 'utf8')));
    const expected = [...readFileSync(study, 'utf8').matchAll(new RegExp(`^\\|${id}\\|([0-9]+)–([0-9]+)\\|([0-9]+)–([0-9]+)\\|`, 'gm'))]
      .map(([, startLine, endLine, start, end]) => [Number(startLine), Number(endLine), Number(start), Number(end)]);
    expect(expected.length).toBeGreaterThan(0);
    expect(log.clockTrace.source).toBe('protocol');
    expect(log.clockTrace.intervals.filter(row => row.clock === 'campaign')
      .map(row => [row.refs[0].line, row.refs[1].line, row.startElapsedMs, row.endElapsedMs])).toEqual(expected);
    expect(log.clockTrace.intervals.filter(row => row.cause === 'world-pause')).toHaveLength(id === '32051' ? 0 : 2);
    expect(log.battle.pauseDurationMs).toBe(paused);
    expect(log.metricsByBasis.campaign).toMatchObject({ observationMs: campaignMs, observedHpDamage: damage, pausedMs: paused });
  });
}

const firstAbyssPath = recordings[1][1];
const firstAbyssTargetId = '216172803590120299';
it.runIf(existsSync(firstAbyssPath))('withholds both formal scores when a confirmed in-room hit loses its packet time', () => {
  const raw = JSON.parse(readFileSync(firstAbyssPath, 'utf8'));
  const full = parseCnRecoveredBattleReport(raw);
  const fullTarget = summarizeCnRecoveredBattleReport(full, firstAbyssTargetId).metricsByBasis;
  const hit = raw.timeline.find(row => row.kind === 'hurt_info' && row.source.line === 1101 && row.expanded.hp_change === -888);
  expect(hit).toBeDefined();
  const outside = structuredClone(hit);
  delete outside.packetBaseTimeMs;
  outside.source.line = Math.max(raw.timeline.at(-1).source.line, raw.battle.finishEvidence.line) + 1;
  raw.timeline.push(outside);
  const withOutsideHit = parseCnRecoveredBattleReport(raw);
  expect(withOutsideHit.metricsByBasis).toEqual(full.metricsByBasis);
  expect(summarizeCnRecoveredBattleReport(withOutsideHit, firstAbyssTargetId).metricsByBasis).toEqual(fullTarget);
  delete hit.packetBaseTimeMs;
  const partial = parseCnRecoveredBattleReport(raw);
  const retained = partial.events.find(row => row.type === 'damage' && row.sourceLine === 1101 && row.hpDamage === 888);
  expect(retained).toMatchObject({ axisMs: full.events.find(row => row.sequence === retained.sequence).axisMs, timeSource: 'arrival' });
  expect(partial.clockTrace).toEqual(full.clockTrace);
  const partialTarget = summarizeCnRecoveredBattleReport(partial, firstAbyssTargetId).metricsByBasis;
  for (const basis of ['elapsed', 'campaign']) {
    expect(full.metricsByBasis[basis].observedHpDamage).toBe(1094698);
    expect(partial.metricsByBasis[basis]).toMatchObject({
      observationMs: full.metricsByBasis[basis].observationMs, observedHpDamage: null, observedDps: null,
      observedScoreStatus: 'unavailable',
    });
    expect(partial.metricsByBasis[basis].issues[0]).toContain('1101');
    expect(partial.metricsByBasis[basis].issues[0]).not.toContain(String(outside.source.line));
    expect(fullTarget[basis]).toMatchObject({
      firstLethal: { elapsedMs: 17477, campaignMs: 12939 }, killHpDamage: 81850,
    });
    expect(partialTarget[basis]).toMatchObject({
      firstLethal: fullTarget[basis].firstLethal, windows: fullTarget[basis].windows,
      observedHpDamage: null, observedDps: null, observedScoreStatus: 'unavailable',
      killHpDamage: null, killDps: null,
    });
  }
});

it.runIf(existsSync(firstAbyssPath))('keeps a late-arriving confirmed hit with an earlier packet time in the target kill score', () => {
  const raw = JSON.parse(readFileSync(firstAbyssPath, 'utf8'));
  const full = parseCnRecoveredBattleReport(raw);
  const fullTarget = summarizeCnRecoveredBattleReport(full, firstAbyssTargetId).metricsByBasis;
  const hitIndex = raw.timeline.findIndex(row => row.kind === 'hurt_info' && row.source.line === 1101 && row.expanded.hp_change === -888);
  expect(hitIndex).toBeGreaterThanOrEqual(0);
  const [lateHit] = raw.timeline.splice(hitIndex, 1);
  const arrivalIndex = raw.timeline.findLastIndex(row => row.kind === 'hurt_info' && row.source.line === 1780);
  expect(arrivalIndex).toBeGreaterThanOrEqual(0);
  const arrival = raw.timeline[arrivalIndex];
  lateHit.source = { ...lateHit.source, line: arrival.source.line, entryIndex: arrival.source.entryIndex + 1 };
  lateHit.captureOffsetMs = arrival.captureOffsetMs;
  raw.timeline.splice(arrivalIndex + 1, 0, lateHit);

  const moved = parseCnRecoveredBattleReport(raw);
  const metrics = summarizeCnRecoveredBattleReport(moved, firstAbyssTargetId).metricsByBasis;
  const hit = moved.events.find(row => row.type === 'damage' && row.sourceLine === lateHit.source.line && row.entryIndex === lateHit.source.entryIndex);
  expect(hit).toMatchObject({ targetId: firstAbyssTargetId, clockElapsedMs: 12026, sequence: 5390, hpDamage: 888 });
  expect(metrics.elapsed.firstLethal.runtimeSequenceIndex).toBe(5220);
  expect(moved.clockTrace).toEqual(full.clockTrace);
  for (const basis of ['elapsed', 'campaign']) {
    const killMs = basis === 'campaign' ? 12939 : 17477;
    expect(metrics[basis]).toMatchObject({
      firstLethal: { elapsedMs: 17477, campaignMs: 12939, hitKey: fullTarget[basis].firstLethal.hitKey },
      windows: fullTarget[basis].windows, observedHpDamage: 81850,
      observedDps: fullTarget[basis].observedDps, killHpDamage: 81850, killDps: 81850 / (killMs / 1000),
    });
  }
});

it.runIf(existsSync(firstAbyssPath))('isolates the damaged combat sync from the unchanged 34870 campaign evidence', () => {
  const raw = JSON.parse(readFileSync(firstAbyssPath, 'utf8'));
  const full = parseCnRecoveredBattleReport(raw);
  const bad = raw.sourcePackets.find(row => row.source.line === 887);
  expect(bad.decoded.name).toBe('combat');
  bad.decoded.total_paused_ms++;
  const partial = parseCnRecoveredBattleReport(raw);
  expect(partial.clockTrace.source).toBe('protocol');
  expect(partial.clockTrace.issues).toContain('第 887 行 combat 停表同步无效');
  expect(partial.clockTrace.intervals.filter(row => row.clock === 'combat' || row.cause === 'world-pause')).toEqual([]);
  expect(partial.clockTrace.intervals.map(row => [row.startElapsedMs, row.endElapsedMs])).toEqual(
    full.clockTrace.intervals.filter(row => row.clock === 'campaign').map(row => [row.startElapsedMs, row.endElapsedMs]));
  expect(partial.metricsByBasis.campaign).toEqual(full.metricsByBasis.campaign);
});

for (const [path, line, seconds] of [[firstAbyssPath, 1997, 18], [recordings[3][1], 459646, 32]]) {
  it.runIf(existsSync(path))(`uses only the room slice's settlement receipt at line ${line}`, () => {
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    const catalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === 'cn-pc-3217420-planning');
    const [round] = createCnRecoveredAbyssRounds(raw, catalog);
    expect(round.log.clockTrace.settlement).toEqual({ value: seconds, unit: 's', line });
    // The raw packet table still contains this receipt.
    raw.timeline = raw.timeline.filter(row => row.source.line !== line);
    expect(parseCnRecoveredBattleReport(raw).clockTrace.settlement).toBeNull();
    const [withoutReceipt] = createCnRecoveredAbyssRounds(raw, catalog);
    expect(withoutReceipt.log.clockTrace.settlement).toBeNull();
  });
}
