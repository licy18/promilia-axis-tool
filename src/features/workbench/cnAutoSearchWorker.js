async function startSources(source, { characterIds, petIds, needsLoadout }) {
  const { defaultCharacterSource, defaultLoadout, defaultPetSource } = await import('./cnPlanningWorkerRuntime');
  const [characters, pets, loadout] = await Promise.all([
    Promise.all(characterIds.map(id => defaultCharacterSource(id, source))),
    Promise.all(petIds.map(id => defaultPetSource(id, source))),
    needsLoadout ? defaultLoadout(source) : null,
  ]);
  return { characters, pets, loadout };
}

function scoreDetails(row, windowMs) {
  if (!row) return null;
  const windows = Object.fromEntries(['elapsed', 'campaign'].map(basis => {
    const metrics = row.metricsByBasis?.[basis];
    return [basis, {
      window: metrics?.windows.find(window => window.durationMs === windowMs) ?? null,
      firstLethalMs: metrics?.firstLethal?.[basis === 'campaign' ? 'campaignMs' : 'elapsedMs'] ?? null,
    }];
  }));
  return { legal: row.legal, scoreStatus: row.scoreStatus, totalDamage: row.totalDamage,
    cycle: row.cycleClosure ?? null, scoreWindow: row.scoreWindow ?? null, ...windows };
}

async function createActionSummary(draft) {
  const [{ resolveCnPlanningSource }, { withCnPetActions }, { resolveAzPrActionInputBinding }] = await Promise.all([
    import('../../domain/cnPlanningDraft'), import('../../domain/cnPetPlanning'), import('../../domain/azprInputCommandProfile'),
  ]);
  const source = resolveCnPlanningSource(draft.cnPlanning);
  const heroes = new Map(source.heroes.map(hero => [hero.characterId, withCnPetActions(hero, source.catalog.sourceSnapshotId)]));
  return action => {
    const hero = heroes.get(action.actorCharacterId);
    const skill = hero?.actions.find(row => row.skillId === action.skillId);
    const target = heroes.get(action.targetCharacterId);
    const binding = resolveAzPrActionInputBinding(
      { ...action, inputActionKind: skill?.actionKind ?? action.inputActionKind }, skill, { actors: draft.teamSlots },
    );
    return {
      timeMs: action.startMs,
      name: action.type === 'switch' ? `切至${target?.name ?? action.targetCharacterId}` : skill?.name ?? `技能 #${action.skillId}`,
      isSwitch: action.type === 'switch',
      actorName: hero?.name ?? '',
      key: binding?.keyLabel ?? '',
      hold: binding?.defaultMode === 'hold',
    };
  };
}

function describeCandidateStep(action) {
  const operation = [
    action.type, action.actorCharacterId ?? action.actorId, action.skillId,
    action.type === 'switch' ? action.targetCharacterId ?? action.targetActorId : null,
    action.level ?? 1, action.normalInputMode ?? action.generationBatch?.source ?? null,
  ];
  return [JSON.stringify(operation), action.startMs, action.endMs ?? action.startMs + (action.durationMs ?? 0),
    action.chargeDurationMs ?? null];
}

function comparisonScore(row, objective, basis) {
  if (objective === 'fastest-kill') return row[basis].firstLethalMs;
  if (objective === 'steady-state-cyclic-dps') return row.cycle?.measuredCycleDps;
  return row.scoreWindow?.dps;
}

function describeStepDifference(first, candidate, actions) {
  const formatDelta = ms => `${ms > 0 ? '+' : ''}${ms}ms`;
  const same = (a, b) => a && b && a.every((value, column) => value === b[column]);
  const index = Array.from({ length: Math.max(first.length, candidate.length) })
    .findIndex((_, step) => !same(first[step], candidate[step]));
  const before = first[index], after = candidate[index];
  const stepLabel = `第 ${index + 1} 步`;
  if (!after) return `${stepLabel}省略`;
  const action = actions[index];
  const actionLabel = [action.key, action.actorName, action.name].filter(Boolean).join(' ');
  if (!before) return `${stepLabel}新增 ${actionLabel}`;
  if (before[0] !== after[0]) return `${stepLabel}改为 ${actionLabel}`;
  if (before[1] !== after[1]) return `${stepLabel} ${formatDelta(after[1] - before[1])}`;
  if (before[3] !== after[3]) return `${stepLabel}长按 ${formatDelta((after[3] ?? 0) - (before[3] ?? 0))}`;
  return `${stepLabel}结束 ${formatDelta(after[2] - before[2])}`;
}

export function projectCnAutoSearchCandidates(report, summarizeAction, exportProject) {
  const { objective, clockBasis, clockWindowMs } = report;
  const top = [];
  const seen = new Set();
  let first;
  let mergedCount = 0;
  for (const row of report.top) {
    if (!row.actions.length) continue;
    const steps = row.actions.map(describeCandidateStep);
    const key = JSON.stringify(steps);
    if (seen.has(key)) {
      mergedCount++;
      continue;
    }
    seen.add(key);
    const details = scoreDetails(row, clockWindowMs);
    const actions = row.actions.map(summarizeAction);
    const score = comparisonScore(details, objective, clockBasis);
    const difference = first && Number.isFinite(score) && score === first.score
      ? describeStepDifference(first.steps, steps, actions) : null;
    first ??= { steps, score };
    top.push({ ...details, actions, difference, projectText: exportProject(row) });
  }
  return { top, mergedCount };
}

async function runCnAutoSearch({ seedProject, configuration }, { signal, progress }) {
  const [{ searchCnAxis }, { createCnSearchEvaluator }, { createCnSearchDraft, exportCnSearchWorkbenchProject }] = await Promise.all([
    import('../../cn-search/cnAxisSearchEngine'), import('../../cn-search/cnSearchEvaluator'), import('../../cn-search/cnWorkbenchExport'),
  ]);
  const { objective, clockBasis, windowMs, cycles, budget, includeCurrent } = configuration;
  const cycle = objective === 'steady-state-cyclic-dps' ? { cycleMs: windowMs, cycles } : null;
  const draft = createCnSearchDraft({
    seedProject: includeCurrent ? seedProject : { ...seedProject, actionDrafts: [] },
    clockBasis, windowMs: cycle ? undefined : windowMs, cycle, extendCampaignWindow: true,
  });
  const evaluate = await createCnSearchEvaluator({ draft, reuseStaticContext: true,
    startSources: request => startSources(draft.cnPlanning.source.sourceSnapshotId, request),
  });
  const pool = {
    async evaluateBatch(axes) {
      const rows = [];
      for (const actions of axes) {
        // Let the worker receive Stop between evaluations, including inside large batches.
        await new Promise(resolve => setTimeout(resolve, 0));
        if (signal?.aborted) break;
        rows.push(evaluate(actions));
      }
      return rows;
    },
  };
  const report = await searchCnAxis({
    draft, pool, objective, budget, topN: 5, signal,
    onProgress: ({ best, ...state }) => progress?.({ ...state, best: scoreDetails(best, draft.clockWindowMs) }),
  });
  const actionSummary = await createActionSummary(draft);
  return {
    objective, clockBasis, clockWindowMs: draft.clockWindowMs, observationMs: draft.durationMs,
    baseline: scoreDetails(report.baseline, draft.clockWindowMs), statistics: report.statistics,
    stopped: Boolean(signal?.aborted),
    issues: [...new Set(report.failures.flatMap(row => row.issues))].slice(0, 3),
    unrankedCount: report.unranked?.length ?? 0,
    ...projectCnAutoSearchCandidates(report, actionSummary, row => exportCnSearchWorkbenchProject(draft, row)),
  };
}

// Register before importing modules that fetch externalized JSON via top-level await.
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let active = null;
  self.addEventListener('message', async ({ data }) => {
    if (data.kind === 'stop') {
      active?.abort();
      return;
    }
    if (data.kind !== 'search' || active) return;
    const controller = new AbortController();
    active = controller;
    try {
      const report = await runCnAutoSearch(data, {
        signal: controller.signal,
        progress: state => self.postMessage({ kind: 'progress', state }),
      });
      self.postMessage({ kind: 'result', report });
    } catch (error) {
      self.postMessage({ kind: 'error', message: error?.message || '搜轴失败' });
    } finally {
      active = null;
    }
  });
}
