import { compareSourceSequencePaths } from '../../domain/actionSourceSequence';
import { getCnHeroSpecialResources } from '../../domain/cnHeroSpecialResources';
import { CN_LIVE_35102511_SOURCE_ID, CN_PUBLIC_BETA_SOURCE_ID } from '../compiler/cnSourceSnapshot';

export function projectCnHeroSpecialResources(scenario, counters = []) {
  const series = [];
  for (const actor of scenario.actors) {
    for (const definition of getCnHeroSpecialResources(actor.characterId, scenario.sourceSnapshot?.id ?? null, { includeReadOnly: true })) {
      const { editableInitial, elementId, minimumGrade, min, capacity } = definition;
      if (minimumGrade != null && !(actor.cultivation?.grade >= minimumGrade)) continue;
      const rows = counters.filter(row => row.actorId === actor.id && row.elementId === elementId &&
        (editableInitial || row.timeMs >= 0 && row.timeMs <= scenario.time.durationMs));
      if (!editableInitial && (!rows.length || rows.some(row =>
        !Number.isSafeInteger(row.before) || !Number.isSafeInteger(row.after) ||
        row.before < min || row.before > capacity || row.after < min || row.after > capacity))) continue;

      const initial = editableInitial ? actor.initialSpecialResources?.[elementId] ?? min : null;
      const samples = rows
        .sort((a, b) => a.timeMs - b.timeMs || compareSourceSequencePaths(a.sourceSequencePath, b.sourceSequencePath))
        .map(({ timeMs, sourceSequencePath, actionId, before, after, kind }) => Object.freeze({
          timeMs, sourceSequencePath: Object.freeze([...sourceSequencePath]), actionId, before, after, delta: after - before, kind,
        }));
      series.push(Object.freeze({ actorId: actor.id, characterId: actor.characterId, ...definition, initial,
        finalValue: samples.at(-1)?.after ?? initial, samples: Object.freeze(samples) }));
    }
  }
  return Object.freeze(series);
}

export function projectCnStanceWindows(scenario, windows = []) {
  if (![CN_PUBLIC_BETA_SOURCE_ID,CN_LIVE_35102511_SOURCE_ID].includes(scenario.sourceSnapshot?.id)) return Object.freeze([]);
  const observationMs = scenario.time.durationMs;
  return Object.freeze(windows.filter(row => row.elementId === 101010129 && row.startMs <= observationMs)
    .map(row => {
      const characterId = scenario.actors.find(actor => actor.id === row.actorId)?.characterId;
      return Object.freeze({ actorId: row.actorId, characterId, elementId: row.elementId,
        applicationId: row.applicationId, actionId: row.actionId, startMs: row.startMs,
        endMs: Math.min(observationMs, row.endMs), rawEndMs: row.endMs,
        reason: row.endMs > observationMs ? 'observation-end' : row.reason, label: '与君结缘' });
    }).sort((a, b) => a.startMs - b.startMs));
}
