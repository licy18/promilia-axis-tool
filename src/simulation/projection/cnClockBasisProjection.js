// ClockTrace is a scoring projection over the committed elapsed timeline.
// It never supplies deltas to the combat runtime.
const settleWholeMs = value => Math.abs(value - Math.round(value)) < 1e-7 ? Math.round(value) : value;

export function createCnClockTrace({
  source = 'unavailable', origin = 'scenario-start', originProtocolMs = null,
  scoringStartElapsedMs = null, coverageEndElapsedMs = 0, intervals = [],
  settlement = null, issues = [],
} = {}) {
  const ordered = intervals.filter(row => ['campaign', 'combat'].includes(row?.clock) &&
    Number.isFinite(row.startElapsedMs) && row.startElapsedMs >= 0 &&
    (row.endElapsedMs === null || Number.isFinite(row.endElapsedMs) && row.endElapsedMs > row.startElapsedMs))
    .sort((a, b) => a.clock.localeCompare(b.clock) || a.startElapsedMs - b.startElapsedMs);
  const merged = [];
  for (const row of ordered) {
    const last = merged.at(-1);
    if (last?.clock !== row.clock || row.startElapsedMs > (last.endElapsedMs ?? Infinity)) {
      merged.push({ ...row, refs: [...(row.refs ?? [])] });
      continue;
    }
    last.endElapsedMs = last.endElapsedMs === null || row.endElapsedMs === null
      ? null : Math.max(last.endElapsedMs, row.endElapsedMs);
    if (last.cause !== row.cause) last.cause = 'unknown';
    if (last.evidence !== row.evidence) last.evidence = 'nominal';
    last.refs.push(...(row.refs ?? []));
  }
  const unresolved = merged.some(row => row.endElapsedMs === null);
  return { basisVersion: 1, source, origin, originProtocolMs, scoringStartElapsedMs, coverageEndElapsedMs,
    intervals: merged.sort((a, b) => a.startElapsedMs - b.startElapsedMs || a.clock.localeCompare(b.clock)),
    settlement, issues: [...issues, ...(unresolved ? ['存在未闭合的停表区间'] : []),
      ...(ordered.length !== intervals.length ? ['存在无效的停表区间'] : [])] };
}

export function createCnClockProjection(trace) {
  const start = trace.scoringStartElapsedMs;
  const end = trace.coverageEndElapsedMs;
  const campaignIntervals = trace.intervals.filter(row => row.clock === 'campaign');
  function at(timeMs) {
    if (!Number.isFinite(start) || !Number.isFinite(timeMs) || timeMs < start || timeMs > end)
      return { elapsedMs: null, pausedMs: null, campaignMs: null };
    const elapsedMs = timeMs - start;
    if (trace.source === 'unavailable') return { elapsedMs, pausedMs: null, campaignMs: null };
    let pausedMs = 0;
    for (const interval of campaignIntervals) {
      if (interval.startElapsedMs >= timeMs) break;
      if (interval.endElapsedMs === null) return { elapsedMs, pausedMs: null, campaignMs: null };
      pausedMs += Math.max(0, Math.min(timeMs, interval.endElapsedMs) - Math.max(start, interval.startElapsedMs));
    }
    return { elapsedMs, pausedMs: settleWholeMs(pausedMs), campaignMs: Math.max(0, settleWholeMs(elapsedMs - pausedMs)) };
  }
  function cutoff(basis, durationMs) {
    if (!Number.isFinite(start) || !Number.isFinite(durationMs) || durationMs < 0) return { status: 'unavailable' };
    if (basis === 'campaign' && trace.source === 'unavailable') return { status: 'unavailable' };
    if (durationMs === 0) return start <= end ? { status: 'complete', elapsedCutoffMs: start } : { status: 'incomplete' };
    let time = start + durationMs;
    if (basis === 'campaign') {
      for (const interval of campaignIntervals) {
        if (interval.startElapsedMs >= time) break;
        if (interval.endElapsedMs === null) return { status: 'unavailable' };
        time = settleWholeMs(time + Math.max(0, interval.endElapsedMs - Math.max(start, interval.startElapsedMs)));
      }
    }
    return time <= end ? { status: 'complete', elapsedCutoffMs: time } : { status: 'incomplete' };
  }
  return { at, cutoff };
}

export function projectCnClockBasisMetrics({ trace, hits, durations, lethal = null }) {
  const projection = createCnClockProjection(trace);
  const end = projection.at(trace.coverageEndElapsedMs);
  const lethalTime = lethal ? projection.at(lethal.timeMs) : null;
  const firstLethal = lethalTime && lethalTime.elapsedMs !== null ? {
    elapsedMs: lethalTime.elapsedMs, campaignMs: lethalTime.campaignMs,
    hitKey: lethal.hitKey ?? null, runtimeSequenceIndex: lethal.runtimeSequenceIndex ?? null,
  } : null;
  let appliedHpDamageAtKill = null;
  if (firstLethal) {
    appliedHpDamageAtKill = 0;
    for (const hit of hits) {
      if (!(hit.timeMs >= trace.scoringStartElapsedMs && hit.timeMs <= lethal.timeMs)) continue;
      if (hit.timeMs === lethal.timeMs && firstLethal.runtimeSequenceIndex != null && hit.runtimeSequenceIndex != null &&
          hit.runtimeSequenceIndex > firstLethal.runtimeSequenceIndex) continue;
      if (hit.hpDamage === null) { appliedHpDamageAtKill = null; break; }
      appliedHpDamageAtKill += hit.hpDamage;
    }
  }
  return Object.fromEntries(['elapsed', 'campaign'].map(basis => {
    const killMs = basis === 'campaign' ? firstLethal?.campaignMs : firstLethal?.elapsedMs;
    const killHpDamage = Number.isFinite(killMs) ? appliedHpDamageAtKill : null;
    return [basis, {
      basis, source: trace.source, observationMs: basis === 'elapsed' ? end.elapsedMs : end.campaignMs,
      pausedMs: end.pausedMs, firstLethal: basis === 'campaign' && firstLethal?.campaignMs == null ? null : firstLethal,
      windows: durations.map(durationMs => {
        const { status, elapsedCutoffMs = null } = projection.cutoff(basis, durationMs);
        let hpDamage = status === 'complete' ? 0 : null;
        if (hpDamage !== null) for (const hit of hits) {
          if (hit.timeMs >= elapsedCutoffMs || hit.timeMs < trace.scoringStartElapsedMs) continue;
          if (hit.hpDamage === null) { hpDamage = null; break; }
          hpDamage += hit.hpDamage;
        }
        return { durationMs, elapsedCutoffMs, hpDamage, dps: hpDamage !== null && durationMs > 0 ? hpDamage / (durationMs / 1000) : null, status };
      }),
      killHpDamage,
      killDps: killHpDamage !== null && killMs > 0 ? killHpDamage / (killMs / 1000) : null,
    }];
  }));
}

export function projectCnPredictedClockTrace(scenario, programs) {
  const observationMs = scenario.time.durationMs;
  if (!programs) return createCnClockTrace({ scoringStartElapsedMs: 0, coverageEndElapsedMs: observationMs });
  const actions = new Map(scenario.actions.map(row => [row.id, row]));
  const starts = new Map();
  for (const op of programs.unhandled ?? []) {
    if (op.instruction?.behaviorType !== 'ConfigCullEntityTimeScaleData' || op.executionAllowed !== true ||
        !Number.isFinite(op.timeMs) || op.timeMs > observationMs) continue;
    const key = JSON.stringify([op.nativePetCastId ?? op.independentInstanceId ?? op.actionId, op.formIndex, op.ordinal, op.instruction.sourceKey]);
    if (op.phase === 'start') {
      const frames = op.instruction.fields?.frameCount;
      if (!(frames > 0)) continue;
      const action = actions.get(op.actionId);
      starts.set(key, { startElapsedMs: op.timeMs, endElapsedMs: op.timeMs + frames * 1000 / 60,
        clock: 'campaign', cause: 'skill', evidence: 'nominal',
        refs: [{ skillId: op.skillId ?? action?.skillId, castId: op.nativePetCastId ?? op.independentInstanceId ?? op.actionId,
          executionEntityId: op.executionEntityId ?? op.nativePetInstanceId ?? op.independentInstanceId ?? op.actorId ?? action?.actorId,
          sourceKey: op.instruction.sourceKey, ordinal: op.ordinal }] });
    } else if (op.phase === 'end' && starts.has(key) && op.timeMs < observationMs) {
      const span = starts.get(key);
      span.endElapsedMs = Math.min(span.endElapsedMs, op.timeMs);
    }
  }
  const independent = (programs.journal ?? []).filter(row => row.kind === 'cn-independent-clock-candidate').map(row => ({
    startElapsedMs: row.timeMs, endElapsedMs: row.timeMs + row.frames * 1000 / 60,
    clock: 'campaign', cause: 'skill', evidence: 'nominal', refs: [row.reference],
  }));
  return createCnClockTrace({ source: 'predicted', scoringStartElapsedMs: 0, coverageEndElapsedMs: observationMs,
    intervals: [...starts.values(), ...independent], issues: ['按已施放来源的标称帧估算副本停表'] });
}
