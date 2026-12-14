import { compareSourceSequencePaths } from '../../domain/actionSourceSequence';
import { getCnHeroSpecialResources } from '../../domain/cnHeroSpecialResources';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../compiler/cnSourceSnapshot';

export function projectCnHeroSpecialResources(scenario, counters = []) {
  const series = [];
  for (const actor of scenario.actors) {
    for (const definition of getCnHeroSpecialResources(actor.characterId, scenario.sourceSnapshot?.id ?? null)) {
      const initial = actor.initialSpecialResources?.[definition.elementId] ?? definition.min;
      const samples = counters.filter(row => row.actorId === actor.id && row.elementId === definition.elementId)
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
  if (scenario.sourceSnapshot?.id !== CN_PUBLIC_BETA_SOURCE_ID) return Object.freeze([]);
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
