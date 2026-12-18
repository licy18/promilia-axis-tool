import { CN_LIVE_35102511_SOURCE_ID, CN_PUBLIC_BETA_SOURCE_ID } from '../compiler/cnSourceSnapshot';
import { projectCnClockBasisMetrics, projectCnPredictedClockTrace } from './cnClockBasisProjection';

const DEFAULT_WINDOW_MS = 30_000;
const FIXED_WINDOWS_MS = [5_000, 10_000, 20_000, 30_000, 60_000, 90_000, 120_000, 180_000];
const APPLIED_METRICS = [
  ['enemyHpDamage', 'enemyHp', -1],
  ['enemyToughnessDamage', 'enemyToughness', -1],
  ['selfEnergyChange', 'selfEnergy', 1],
];

function appliedChange(snapshot, metric, direction) {
  const before = snapshot.before?.[metric]?.currentValue;
  const after = snapshot.after?.[metric]?.currentValue;
  return Number.isFinite(before) && Number.isFinite(after) ? direction * (after - before) : null;
}

export function sumCnAppliedTotals(snapshots) {
  return Object.fromEntries(APPLIED_METRICS.map(([track, metric, direction]) => {
    let total = 0;
    for (const snapshot of snapshots) {
      if (snapshot.trackKey !== track) continue;
      const delta = appliedChange(snapshot, metric, direction);
      if (delta == null) return [track, null];
      total += delta;
    }
    return [track, total];
  }));
}

export function projectCnFixedBossMetrics(scenario, states, { programs, clockTrace, requestedWindows = [] } = {}) {
  const metadata = scenario.sourceProject?.metadata;
  const boss = metadata?.cnBossScenario;
  const observationEndMs = scenario.time?.durationMs;
  if (![CN_PUBLIC_BETA_SOURCE_ID,CN_LIVE_35102511_SOURCE_ID].includes(scenario.sourceSnapshot?.id) ||
      boss?.enemyAttacks !== false || boss.enemyMoves !== false || boss.defaultHit !== true ||
      !Number.isFinite(observationEndMs) || observationEndMs <= 0) return null;

  const initialHp = states.baseline?.enemy?.hp?.initialValue;
  const hpSnapshots = states.snapshots.filter(snapshot => snapshot.trackKey === 'enemyHpDamage');
  const fixedWindowDps = projectFixedWindows(hpSnapshots, observationEndMs, initialHp);
  const phaseCount = metadata.targetEnemyPreset?.phaseCount ?? 1;
  const bars = scenario.enemy?.hpBars;
  const multiBar = bars?.length > 1;
  const kill = multiBar || phaseCount === 1
    ? projectKill(states.snapshots, observationEndMs, initialHp)
    : null;
  const singleBarKill = multiBar || phaseCount > 1
    ? { status: 'multiple-hp-bars', phaseCount: bars?.length ?? phaseCount }
    : kill;
  const trace = clockTrace ?? projectCnPredictedClockTrace(scenario, programs);
  const durations = [...new Set([...fixedWindowDps.windows.map(row => row.durationMs),
    ...(observationEndMs >= 15000 ? [15000] : []), ...requestedWindows])].sort((a, b) => a - b);
  const metricsByBasis = projectCnClockBasisMetrics({ trace, durations, lethal: kill?.firstLethal,
    hits: hpSnapshots.map(row => {
      const damage = appliedChange(row, 'enemyHp', -1);
      return { timeMs: row.timeMs, runtimeSequenceIndex: row.runtimeSequenceIndex,
        hpDamage: !Number.isFinite(initialHp) || damage === null ? null : Math.max(0, damage) };
    }) });
  return { observationEndMs, initialHp: initialHp ?? null, fixedWindowDps, singleBarKill, clockTrace: trace, metricsByBasis,
    ...(multiBar ? { multiBarKill: kill, hpBars: projectHpBars(bars, hpSnapshots) } : {}) };
}

function projectHpBars(capacities, snapshots) {
  const changes = [];
  for (const hit of snapshots) {
    const before = hit.before?.enemyHpBar;
    const after = hit.after?.enemyHpBar;
    if (before && after && after.index > before.index) {
      changes.push({
        timeMs: hit.timeMs, hitKey: hit.hitKey, runtimeSequenceIndex: hit.runtimeSequenceIndex,
        fromIndex: before.index, toIndex: after.index, hpDamage: appliedChange(hit, 'enemyHp', -1),
      });
    }
  }
  return {
    capacities: [...capacities], changes,
    current: snapshots.at(-1)?.after?.enemyHpBar ?? { index: 0, maxHp: capacities[0], remainingHp: capacities[0] },
    transitionPolicy: 'fixed-boss-no-carryover',
  };
}

function projectFixedWindows(hpSnapshots, observationEndMs, initialHp) {
  const windows = [...new Set([
    ...FIXED_WINDOWS_MS.filter(ms => ms <= observationEndMs), observationEndMs,
  ])].sort((a, b) => a - b);
  let damage = Number.isFinite(initialHp) ? 0 : null;
  let index = 0;
  const results = windows.map(durationMs => {
    while (index < hpSnapshots.length && hpSnapshots[index].timeMs < durationMs) {
      const hit = hpSnapshots[index++];
      if (hit.timeMs < 0 || damage == null) continue;
      const applied = appliedChange(hit, 'enemyHp', -1);
      damage = applied == null ? null : damage + Math.max(0, applied);
    }
    return { durationMs, hpDamage: damage, dps: damage == null ? null : damage / (durationMs / 1000) };
  });
  return { defaultWindowMs: Math.min(DEFAULT_WINDOW_MS, observationEndMs), windows: results };
}

function projectKill(snapshots, observationEndMs, initialHp) {
  if (!Number.isFinite(initialHp) || initialHp <= 0) return { status: 'unavailable' };

  let remainingHp = initialHp;
  for (const [snapshotIndex, snapshot] of snapshots.entries()) {
    // Array order is the committed runtime order, including same-tick callbacks.
    if (snapshot.timeMs > observationEndMs) break;
    if (snapshot.trackKey !== 'enemyHpDamage') continue;
    const beforeHp = snapshot.before?.enemyHp?.currentValue;
    const afterHp = snapshot.after?.enemyHp?.currentValue;
    if (!Number.isFinite(beforeHp) || !Number.isFinite(afterHp)) return { status: 'unavailable' };
    remainingHp = afterHp;
    if (snapshot.timeMs >= 0 && beforeHp > 0 && afterHp === 0) {
      return {
        status: 'killed',
        firstLethal: {
          timeMs: snapshot.timeMs,
          frameIndex: snapshot.frameIndex,
          runtimeSequenceIndex: snapshot.runtimeSequenceIndex,
          snapshotIndex,
          hitKey: snapshot.hitKey,
          actionId: snapshot.actionId,
          actorId: snapshot.actorId,
          targetId: snapshot.targetEnemyId,
          beforeHp,
          afterHp,
        },
        appliedTotals: sumCnAppliedTotals(snapshots.slice(0, snapshotIndex + 1)),
      };
    }
  }
  return { status: 'not-killed', remainingHp };
}
