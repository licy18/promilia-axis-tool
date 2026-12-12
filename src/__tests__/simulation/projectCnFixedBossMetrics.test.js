import { describe, expect, it } from 'vitest';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import { projectCnFixedBossMetrics } from '../../simulation/projection/projectCnFixedBossMetrics';
import { createCnClockTrace } from '../../simulation/projection/cnClockBasisProjection';

function project(snapshots, { durationMs = 60_000, initialHp = 100, phaseCount = 1, fixed = true, clockTrace, requestedWindows } = {}) {
  return projectCnFixedBossMetrics({
    sourceSnapshot: { id: CN_PUBLIC_BETA_SOURCE_ID },
    time: { durationMs },
    sourceProject: {
      metadata: {
        cnBossScenario: { enemyAttacks: !fixed, enemyMoves: false, defaultHit: true },
        targetEnemyPreset: { phaseCount },
      },
    },
  }, { baseline: { enemy: { hp: { initialValue: initialHp } } }, snapshots }, { clockTrace, requestedWindows });
}

function settle(timeMs, trackKey, metric, before, after, source = {}) {
  return {
    timeMs,
    trackKey,
    before: { [metric]: { currentValue: before } },
    after: { [metric]: { currentValue: after } },
    ...source,
  };
}

const hp = (timeMs, before, after, source) => settle(timeMs, 'enemyHpDamage', 'enemyHp', before, after, source);

describe('public fixed-Boss scores', () => {
  it('reports both clocks while keeping the legacy elapsed window and lethal receipt', () => {
    const clockTrace = createCnClockTrace({ source: 'predicted', scoringStartElapsedMs: 0, coverageEndElapsedMs: 6000,
      intervals: [{ clock: 'campaign', cause: 'skill', evidence: 'nominal', refs: [],
        startElapsedMs: 3000, endElapsedMs: 4200 }] });
    const stats = project([hp(2500, 100, 90), hp(3600, 90, 0, { hitKey: 'lethal', runtimeSequenceIndex: 2 })],
      { durationMs: 6000, clockTrace, requestedWindows: [4500] });
    expect(stats.fixedWindowDps.windows.at(-1)).toEqual({ durationMs: 6000, hpDamage: 100, dps: 100 / 6 });
    expect(stats.singleBarKill.firstLethal.timeMs).toBe(3600);
    expect(stats.metricsByBasis.campaign).toMatchObject({
      source: 'predicted', observationMs: 4800, pausedMs: 1200,
      firstLethal: { elapsedMs: 3600, campaignMs: 3000, hitKey: 'lethal', runtimeSequenceIndex: 2 },
    });
    expect(stats.metricsByBasis.campaign.windows.find(row => row.durationMs === 4500))
      .toMatchObject({ elapsedCutoffMs: 5700, hpDamage: 100, status: 'complete' });
    expect(stats.metricsByBasis.campaign.windows.find(row => row.durationMs === 6000))
      .toMatchObject({ elapsedCutoffMs: null, hpDamage: null, dps: null, status: 'incomplete' });
  });

  it('scores [0, T) actual HP loss with the selected denominator and only offers observed windows', () => {
    const ratings = project([
      hp(0, 100, 80), hp(200, 80, 80), hp(29_980, 80, 60), hp(30_000, 60, 50), hp(60_000, 50, 0),
    ]);
    expect(ratings.fixedWindowDps.defaultWindowMs).toBe(30_000);
    expect(ratings.fixedWindowDps.windows.slice(-2)).toEqual([
      { durationMs: 30_000, hpDamage: 40, dps: 40 / 30 },
      { durationMs: 60_000, hpDamage: 50, dps: 50 / 60 },
    ]);
    expect(ratings.singleBarKill.firstLethal.timeMs).toBe(60_000);
    expect(project([], { durationMs: 4_200 }).fixedWindowDps).toEqual({
      defaultWindowMs: 4_200, windows: [{ durationMs: 4_200, hpDamage: 0, dps: 0 }],
    });
  });

  it('stops at the lethal receipt and excludes later track writes at the same time', () => {
    const receipts = [
      hp(200, 100, 100, { hitKey: 'shielded' }),
      settle(600, 'enemyToughnessDamage', 'enemyToughness', 90, 80),
      settle(600, 'selfEnergyChange', 'selfEnergy', 3, 5),
      hp(600, 100, 0, { hitKey: 'lethal', actorId: 'actor-1', runtimeSequenceIndex: 3 }),
      settle(600, 'enemyToughnessDamage', 'enemyToughness', 80, 45),
      settle(600, 'selfEnergyChange', 'selfEnergy', 5, 25),
      hp(600, 0, 0, { hitKey: 'another-same-tick-hit' }),
      hp(620, 0, 0, { hitKey: 'tail' }),
    ];
    const stats = project(receipts);
    expect(stats.singleBarKill).toMatchObject({
      status: 'killed',
      firstLethal: { timeMs: 600, hitKey: 'lethal', runtimeSequenceIndex: 3, snapshotIndex: 3, beforeHp: 100, afterHp: 0 },
      appliedTotals: { enemyHpDamage: 100, enemyToughnessDamage: 10, selfEnergyChange: 2 },
    });
    expect(stats.fixedWindowDps.windows.at(-1)).toEqual({ durationMs: 60_000, hpDamage: 100, dps: 100 / 60 });
    expect(receipts).toHaveLength(8);
  });

  it('admits a zero-time kill but leaves an un-killed or multi-bar target without a lethal time', () => {
    expect(project([hp(0, 100, 0)]).singleBarKill.firstLethal.timeMs).toBe(0);
    expect(project([hp(200, 100, 60)]).singleBarKill).toEqual({ status: 'not-killed', remainingHp: 60 });
    expect(project([], { initialHp: 100 }).singleBarKill).toEqual({ status: 'not-killed', remainingHp: 100 });
    expect(project([hp(200, 100, 0)], { phaseCount: 2 }).singleBarKill).toEqual({ status: 'multiple-hp-bars', phaseCount: 2 });
    expect(project([hp(200, 0, 0)], { initialHp: 0 }).singleBarKill).toEqual({ status: 'unavailable' });
  });

  it('does not substitute a damage score when the runtime HP evidence is missing', () => {
    const stats = project([hp(100, null, null)]);
    expect(stats.fixedWindowDps.windows.at(-1)).toEqual({ durationMs: 60_000, hpDamage: null, dps: null });
    expect(stats.singleBarKill).toEqual({ status: 'unavailable' });
    expect(project([], { fixed: false })).toBeNull();
  });
});
