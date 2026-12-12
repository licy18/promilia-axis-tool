import { createCnLegalActionGenerator } from './cnLegalActionGenerator';
import { normalizeCnSearchActions } from './cnSearchActionIdentity';
import { CN_CYCLIC_OBJECTIVE } from './cnSearchCycle';

const actionKey = actions => JSON.stringify(actions.map(row => [row.type, row.actorCharacterId, row.targetCharacterId,
  row.skillId, row.startMs, row.chargeDurationMs, row.normalInputMode ?? row.generationBatch?.source, row.timingSource, row.timingSourceIdentity,
  row.type === 'switch' ? row.targetActorId : undefined]));
const cycleRank = { closed: 3, 'finite-window': 2, unclosed: 1 };

export async function searchCnAxis({ draft, pool, objective = 'fixed-window-dps', budget = 100, beamWidth = 5,
  topN = 5, seedAxes = [], guidance = {}, onProgress, signal }) {
  if (!['fixed-window-dps', 'fastest-kill', CN_CYCLIC_OBJECTIVE].includes(objective)) throw new Error(`未知搜索目标：${objective}`);
  const cycle = draft.searchCycle;
  const clockBasis = draft.clockBasis ?? 'elapsed';
  if (Boolean(cycle) !== (objective === CN_CYCLIC_OBJECTIVE)) throw new Error('稳态循环目标与时间窗配置需同时指定');
  if (![budget, beamWidth, topN].every(value => Number.isSafeInteger(value) && value > 0)) throw new Error('搜索预算和保留数量需为正整数');
  if (!Array.isArray(seedAxes) || seedAxes.some(axis => !Array.isArray(axis) || axis.some(action => !action || typeof action !== 'object'))) {
    throw new Error('seedAxes 需要为工作台动作数组的列表');
  }
  if (!guidance || typeof guidance !== 'object' || Array.isArray(guidance)) throw new Error('guidance 需要为 JSON 对象');
  const started = performance.now();
  const generator = createCnLegalActionGenerator(draft);
  const attempted = new Set(), admitted = new Set();
  const all = [];
  const evaluations = [];
  const stats = { legal: 0, invalid: 0, evaluations: 0, evaluationMs: 0, compileMs: 0, prepareMs: 0, expandMs: 0, simulateMs: 0, cacheHits: 0,
    staticContextHits: 0 };
  const prefer = actions => actions.reduce((total, row) => {
    const timeMs = guidance.preferredTimesMs?.[row.skillId];
    const timing = Number.isFinite(timeMs) ? 1 / (1 + Math.abs(timeMs - row.startMs) / 20) : 0;
    return total + timing + (Number(guidance.skillWeights?.[row.skillId]) || 0) +
      (row.type === 'switch' ? Number(guidance.switchWeight) || 0 : 0);
  }, 0);
  const compare = (a, b) => {
    if (cycle) {
      const aCycle = a.cycleClosure, bCycle = b.cycleClosure;
      // The idle seed is useful to expand but is not a scoring rotation.
      return Number(bCycle.measuredCycleDamage > 0) - Number(aCycle.measuredCycleDamage > 0) ||
        cycleRank[bCycle.status] - cycleRank[aCycle.status] ||
        bCycle.measuredCycleDps - aCycle.measuredCycleDps || a.order - b.order;
    }
    if (objective === 'fastest-kill') {
      if (a.singleBarKill.killed !== b.singleBarKill.killed) return Number(b.singleBarKill.killed) - Number(a.singleBarKill.killed);
      if (a.singleBarKill.killed) {
        if (clockBasis === 'campaign') {
          const first = a.metricsByBasis.campaign.firstLethal, second = b.metricsByBasis.campaign.firstLethal;
          return first.campaignMs - second.campaignMs || first.elapsedMs - second.elapsedMs ||
            b.totalDamage - a.totalDamage || a.order - b.order;
        }
        return a.singleBarKill.killTimeMs - b.singleBarKill.killTimeMs || a.order - b.order;
      }
      return b.totalDamage - a.totalDamage || a.order - b.order;
    }
    if (clockBasis === 'campaign') return b.scoreWindow.dps - a.scoreWindow.dps || b.scoreWindow.hpDamage - a.scoreWindow.hpDamage || a.order - b.order;
    return b.fixedWindowDps - a.fixedWindowDps || b.totalDamage - a.totalDamage || a.order - b.order;
  };
  function scoreStatus(row) {
    if (!row.legal) return 'illegal';
    if (clockBasis === 'elapsed') return 'complete';
    if (row.clockBasis !== clockBasis || row.clockTrace?.source !== 'predicted') return 'unavailable';
    if (cycle) return row.cycleClosure.measuredCycleDps === null ? 'unavailable' : 'complete';
    if (objective === 'fastest-kill') return row.singleBarKill.killed && !row.metricsByBasis.campaign.firstLethal
      ? 'unavailable' : 'complete';
    return row.scoreWindow?.dps == null
      ? (row.scoreWindow?.status === 'incomplete' ? 'incomplete' : 'unavailable') : 'complete';
  }
  const ranked = row => row.scoreStatus === 'complete';
  let bestSoFar = null;
  async function evaluate(candidates, max, stage) {
    const evaluated = [];
    const limit = Math.min(stats.evaluations + max, budget);
    let position = 0;
    while (!signal?.aborted && position < candidates.length && stats.evaluations < limit) {
      const next = [];
      const pending = new Set();
      while (position < candidates.length && stats.evaluations + next.length < limit) {
        const actions = normalizeCnSearchActions(candidates[position]);
        const key = JSON.stringify(actions), shape = actionKey(actions);
        if (attempted.has(key) || admitted.has(shape)) {
          position++;
          continue;
        }
        // Keep a later same-shape seed in order until this one has a verdict.
        if (pending.has(shape)) break;
        pending.add(shape);
        attempted.add(key);
        next.push(actions);
        position++;
      }
      if (!next.length) break;
      const results = await pool.evaluateBatch(next);
      for (const [index, result] of results.entries()) {
        const { performance, ...metrics } = result;
        stats.evaluationMs += performance.totalMs;
        stats.compileMs += performance.compileMs ?? 0;
        stats.prepareMs += performance.prepareMs ?? 0;
        stats.expandMs += performance.expandMs ?? 0;
        stats.simulateMs += performance.simulateMs ?? 0;
        stats.cacheHits += Number(Boolean(performance.cacheHit));
        stats.staticContextHits += Number(Boolean(performance.staticContextHit));
        stats[result.legal ? 'legal' : 'invalid']++;
        const row = { ...metrics, actions: next[index], stage, order: stats.evaluations++, scoreStatus: scoreStatus(metrics) };
        evaluations.push({ index: row.order, stage, legal: row.legal, actionCount: row.actions.length, issues: row.issues,
          totalDamage: row.totalDamage ?? null, fixedWindowDps: row.fixedWindowDps ?? null,
          killTimeMs: row.singleBarKill?.killTimeMs ?? null, scoreStatus: row.scoreStatus,
          ...(clockBasis === 'campaign' ? { scoreWindow: row.scoreWindow ?? null } : {}),
          ...(cycle ? { cycleClosure: row.cycleClosure ?? null } : {}),
          elapsedMs: performance.totalMs,
          compileMs: performance.compileMs ?? null, prepareMs: performance.prepareMs ?? null,
          expandMs: performance.expandMs ?? null, simulateMs: performance.simulateMs ?? null });
        if (row.legal) admitted.add(actionKey(row.actions));
        all.push(row);
        evaluated.push(row);
        if (onProgress && ranked(row) && (!bestSoFar || compare(row, bestSoFar) < 0)) bestSoFar = row;
      }
      onProgress?.({ stage, evaluations: stats.evaluations, budget, elapsedMs: performance.now() - started,
        best: summarize(bestSoFar) });
    }
    return evaluated;
  }
  const macroBudget = Math.max(1, budget - Math.floor(budget / 4));
  const chronologically = actions => [...actions].sort((a, b) => a.startMs - b.startMs);
  const seeds = await evaluate([chronologically(draft.actionDrafts), [], ...seedAxes.map(chronologically)], macroBudget, 'seed');
  if (objective === 'fastest-kill' && seeds.some(row => row.singleBarKill?.status === 'multiple-hp-bars')) {
    throw new Error('最速击杀需要单段血条目标');
  }
  let beam = seeds.filter(ranked);
  while (!signal?.aborted && beam.length && stats.evaluations < macroBudget) {
    const candidateAxes = beam.flatMap(row => generator.extend(row)).sort((a, b) => prefer(b) - prefer(a));
    const batch = await evaluate(candidateAxes, Math.min(macroBudget - stats.evaluations, Math.max(beamWidth, beam.length * 3)), 'beam');
    beam = batch.filter(ranked).sort(compare).slice(0, beamWidth);
  }
  const finalists = all.filter(ranked).sort(compare).slice(0, beamWidth);
  if (!signal?.aborted) await evaluate(finalists.flatMap(row => generator.refine(row)), budget - stats.evaluations, 'refinement');
  function summarize(row) {
    if (!row) return null;
    const { order, extensionState, ...rest } = row;
    return rest;
  }
  const top = all.filter(ranked).sort(compare).slice(0, topN).map(summarize);
  const elapsedMs = performance.now() - started;
  return { sourceSnapshotId: draft.cnPlanning.source.sourceSnapshotId, objective, windowMs: draft.durationMs,
    clockBasis, clockWindowMs: draft.clockWindowMs ?? draft.durationMs, clockSource: 'predicted',
    baseline: summarize(seeds[0]), best: top[0] ?? null, top, evaluations, failures: all.filter(row => !row.legal).map(summarize),
    ...(clockBasis === 'campaign' ? { unranked: all.filter(row => row.legal && !ranked(row)).map(summarize) } : {}),
    statistics: { ...stats, elapsedMs, msPerEvaluation: stats.evaluations ? stats.evaluationMs / stats.evaluations : null,
      evaluationsPerSecond: stats.evaluations * 1000 / Math.max(1, elapsedMs) } };
}
