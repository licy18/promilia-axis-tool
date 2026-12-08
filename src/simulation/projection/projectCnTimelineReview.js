import { compareSourceSequencePaths } from '../../domain/actionSourceSequence';
import { projectEffectRuntimeIntervals } from './projectEffectIntervals';

const metrics = {
  enemyHpDamage: '生命',
  enemyToughnessDamage: '韧性',
  selfEnergyChange: '角色能量',
  actorHpDamage: '角色生命',
  kiboEnergyChange: '奇波能量',
};
const comparePosition = (a, b) => a.timeMs - b.timeMs ||
  compareSourceSequencePaths(a.sourceSequencePath ?? [], b.sourceSequencePath ?? []);

export function projectCnTimelineReview({ compilation, simulation }, report) {
  const { scenario } = compilation;
  const durationMs = scenario.time.durationMs;
  const enemy = { id: scenario.enemy.id, name: report.targetEnemyPreset?.name ?? scenario.enemy.name ?? '参考敌人' };
  const actorById = new Map(scenario.actors.map(actor => [actor.id, actor]));
  const actionById = new Map(scenario.actions.map(action => [action.id, action]));
  const sourceInputs = new Map((scenario.cnTriggeredSkillDerivations ?? [])
    .map(row => [row.actionId, row.semanticActionId]));
  const states = simulation.threeValueRuntimeProjection.runtimeStateSnapshots;
  const petRuntime = simulation.cnActionProgramRuns?.nativePetCommands;
  const petById = new Map((petRuntime?.instances ?? []).map(pet => [pet.instanceId, pet]));
  const castById = new Map((petRuntime?.receipts ?? []).filter(row => row.kind === 'native-pet-skill-start')
    .map(row => [row.nativePetCastId, row]));
  const damageSourceByHit = new Map((simulation.cnSourceDamageEvents ?? []).map(row => [row.hitKey, row]));
  const petSourceByHit = new Map((petRuntime?.hitSources ?? []).map(row => [row.hitKey, row.sourceIdentity]));
  const deltaById = new Map(states.runtimeDeltas.map(delta => [delta.id, delta]));
  const details = {};
  const hits = new Map();
  const actorEnergy = new Map(states.baseline.selfEnergyByActor.map(({ actorId, finalState }) =>
    [actorId, curve(finalState, actorId)]));
  const actorHp = new Map((states.actorHpByActor ?? []).map(({ actorId, finalState }) =>
    [actorId, curve(finalState, actorId)]));
  const petEnergy = new Map([...petById.values()].map(pet =>
    [pet.instanceId, curve({ initialValue: pet.initialSp, maxValue: pet.maxSp }, pet.ownerActorId)]));
  const enemyHp = curve(states.baseline.enemy.hp);
  const enemyToughness = curve(states.baseline.enemy.toughness);

  const nameOf = id => actorById.get(id)?.name ?? actorById.get(id)?.displayName ??
    petById.get(id)?.name ?? (id === enemy.id ? enemy.name : id);
  const inputOf = id => actionById.get(id)?.sourceSwitchActionId ?? sourceInputs.get(id) ?? id;

  for (const state of states.snapshots) {
    const { trackKey, hitKey, timeMs, actionId, runtimeSequenceIndex } = state;
    const before = state.before?.[state.primaryMetricKey]?.currentValue;
    const after = state.after?.[state.primaryMetricKey]?.currentValue;
    if (!state.applied || !Number.isFinite(before) || !Number.isFinite(after)) continue;
    const target = {
      enemyHpDamage: enemyHp, enemyToughnessDamage: enemyToughness,
      selfEnergyChange: actorEnergy.get(state.energyOwnerActorId), actorHpDamage: actorHp.get(state.hpTargetActorId),
    }[trackKey];
    if (!target) continue;
    const delta = deltaById.get(state.sourceDeltaId);
    const actorId = delta?.actorId ?? actionById.get(actionId)?.actorId ?? state.actorId;
    const source = petSourceByHit.get(hitKey) ?? delta?.sourceIdentity;
    const damageSource = damageSourceByHit.get(hitKey);
    const cast = castById.get(source?.nativePetCastId);
    const pet = petById.get(source?.nativePetInstanceId ?? cast?.nativePetInstanceId);
    const sourceActionId = inputOf(actionById.has(actionId) ? actionId :
      cast?.heroSourceActionId ?? cast?.nativePetCommandId ?? source?.sourceActionId ?? actionId);
    const targetId = trackKey === 'selfEnergyChange' ? state.energyOwnerActorId :
      trackKey === 'actorHpDamage' ? state.hpTargetActorId : state.targetEnemyId ?? enemy.id;
    const hitTrack = trackKey === 'enemyHpDamage' || trackKey === 'enemyToughnessDamage';
    // Keep the hit identity even for shield-only contact and coordinate the
    // associated toughness/energy receipts by their own recorded owner.
    const id = hitTrack && hitKey ? 'hit:' + timeMs + ':' + hitKey : 'state:' + runtimeSequenceIndex;
    const detail = details[id] ??= {
      id, kind: hitTrack ? 'hit' : 'state', timeMs, hitKey, sourceActionId,
      sourceName: pet?.name ?? nameOf(actorId),
      targetName: nameOf(targetId),
      sourceSkillId: damageSource?.skillId ?? cast?.skillId ?? actionById.get(actionId)?.skillId ?? source?.skillId,
      sourceElementId: damageSource?.elementId ?? source?.elementId ?? source?.damageElementId ?? source?.elementConfigId,
      sourceListenerId: damageSource?.sourceListenerId ?? source?.sourceListenerId,
      sourceKey: damageSource?.sourceKey ?? source?.sourceKey,
      causedByHitKey: damageSource?.causedByHitKey ?? source?.causedByHitKey,
      condition: damageSource?.admissionCondition ?? source?.admissionCondition ?? source?.calculationCondition,
      sourceSequencePath: delta?.sourceSequencePath,
      changes: [],
    };
    detail.changes.push({ label: metrics[trackKey], before, after, calculated: delta?.delta });
    target.points.push({ trackKey, timeMs, runtimeSequenceIndex, actionId: sourceActionId, hitKey,
      afterValue: after, sourceDeltaId: id });
    if (hitTrack && !hits.has(id)) hits.set(id, {
      id, timeMs, actorId: pet?.ownerActorId ?? actorId, ownerKind: pet ? 'kibo' : 'actor',
    });
  }

  for (const [index, advance] of (states.stateAdvances ?? []).entries()) {
    const { timeMs, before, after } = advance;
    if (!Number.isFinite(before) || !Number.isFinite(after) || before === after) continue;
    const id = 'toughness:' + index;
    const trackKey = 'enemyToughnessDamage';
    details[id] = { id, kind: 'state', timeMs, title: '韧性恢复', targetName: enemy.name,
      changes: [{ label: metrics[trackKey], before, after }] };
    enemyToughness.points.push({ trackKey, timeMs, runtimeSequenceIndex: -1,
      afterValue: after, sourceDeltaId: id });
  }

  const petEvents = [...(petRuntime?.hitRecovery ?? []), ...(petRuntime?.directRecovery ?? []),
    ...castById.values()].sort(comparePosition);
  for (const [index, row] of petEvents.entries()) {
    const before = row.before ?? row.energyBefore, after = row.after ?? row.energyAfter;
    const receiver = petById.get(row.nativePetInstanceId);
    if (!receiver || !Number.isFinite(before) || !Number.isFinite(after) || before === after) continue;
    const id = 'pet-energy:' + index;
    const sourceActionId = inputOf(row.actionId ?? row.heroSourceActionId ?? row.nativePetCommandId);
    details[id] = { id, kind: 'state', title: before > after ? '奇波消耗能量' : '奇波回能', timeMs: row.timeMs,
      sourceName: row.kind === 'native-pet-skill-start' ? receiver.name : nameOf(row.sourceActorId),
      targetName: receiver.name, sourceActionId, sourceSkillId: row.skillId, hitKey: row.hitKey,
      sourceKey: row.sourceKey, sourceSequencePath: row.sourceSequencePath,
      changes: [{ label: metrics.kiboEnergyChange, before, after }] };
    petEnergy.get(receiver.instanceId).points.push({ trackKey: 'kiboEnergyChange', timeMs: row.timeMs,
      runtimeSequenceIndex: index, afterValue: after, actionId: sourceActionId, hitKey: row.hitKey, sourceDeltaId: id });
  }

  const effectIntervals = projectReviewBuffs(simulation.effectTimeline, durationMs, (segment, event, interval) => {
    const pet = petById.get(interval.targetId);
    if (pet) Object.assign(segment, { targetKind: 'kibo', targetId: pet.ownerActorId });
    const sourceActionId = inputOf(event.actionId ?? interval.sourceActionId);
    const source = event.sourceIdentity ?? event.after?.sourceIdentity;
    details[segment.intervalId] = {
      id: segment.intervalId, kind: 'buff', title: segment.effectName, timeMs: segment.startMs,
      endMs: segment.endMs, activeAtScenarioEnd: segment.activeAtScenarioEnd, sourceActionId,
      sourceName: nameOf(event.actorId ?? interval.sourceActorIds[0]),
      targetName: nameOf(interval.targetId) ?? interval.targetName,
      sourceSkillId: actionById.get(event.actionId)?.skillId ?? source?.skillId,
      sourceElementId: source?.elementId ?? source?.elementConfigId,
      sourceKey: source?.sourceKey,
      causedByHitKey: source?.causedByHitKey,
      sourceListenerId: source?.sourceListenerId ?? source?.nativeAfterDamagePropertyEventId,
      condition: source?.admissionCondition ?? source?.nativeOwnerCondition,
      sourceSequencePath: event.sourceSequencePath,
      changes: [{ label: '层数', before: event.stackBefore, after: event.stackAfter }],
      lifecycle: segment.lifecycleEvents,
    };
  });
  const cooldownWindows = (simulation.timelineCooldownReview?.windows ?? []).map((row, index) => {
    const id = 'cooldown:' + index;
    const sourceActionId = inputOf(row.actionId);
    const ownerName = nameOf(row.ownerId ?? row.actorId);
    const title = row.ownerKind === 'kibo' ? '奇波技能冷却' : row.recovery ? '技能充能' : '技能冷却';
    details[id] = { id, kind: 'cooldown', title, timeMs: row.startMs,
      endMs: row.endMs, activeAtScenarioEnd: !row.closed, sourceName: ownerName, targetName: ownerName,
      sourceSkillId: row.skillId, sourceActionId, cooldownTransitions: row.transitions, baseDurationMs: row.baseDurationMs };
    return { ...row, windowId: id, reviewId: id, actionName: title,
      durationMs: row.endMs - row.startMs, chargeIndex: 0, cooldownCount: row.transitions[0].after.maximum || 1 };
  });

  return {
    enemy, details, hits: [...hits.values()], effectIntervals, cooldownWindows,
    cooldownUnavailable: simulation.timelineCooldownReview?.unavailable ?? [],
    runtimeStateCurves: {
      enemy: { stateMetrics: { hp: enemyHp.stateMetric, toughness: enemyToughness.stateMetric },
        points: [...enemyHp.points, ...enemyToughness.points] },
      resources: { curvesByActor: [...actorEnergy.values()], curvesByActorHp: [...actorHp.values()],
        curvesByKibo: [...petEnergy.values()] },
    },
  };
}

function curve(state, actorId) {
  return { actorId, stateMetric: { initialValue: state?.initialValue, maxValue: state?.maxValue }, points: [] };
}

function projectReviewBuffs(effectTimeline, durationMs, onSegment) {
  const { timelineIntervals } = projectEffectRuntimeIntervals({ effectTimeline, durationMs });
  const bands = [];
  for (const interval of timelineIntervals) {
    const phases = [...new Map(interval.lifecycleEvents
      .filter(event => event.stackAfter > 0 && event.targetId === interval.targetId && event.timeMs <= interval.endMs)
      .map(event => [Math.max(event.timeMs, interval.startMs), event])).entries()];
    const lifecycleEvents = interval.lifecycleEvents.map(event => ({
      eventId: event.eventId, timeMs: event.timeMs, type: event.type,
      stackBefore: event.stackBefore, stackAfter: event.stackAfter,
    }));
    for (const [index, [startMs, event]] of phases.entries()) {
      const endMs = phases[index + 1]?.[0] ?? interval.endMs;
      const id = interval.intervalId + ':phase:' + index;
      const band = {
        intervalId: id, reviewId: id, effectId: interval.effectId, effectName: interval.effectName,
        targetKind: interval.targetKind, targetId: interval.targetId, startMs, endMs, durationMs: endMs - startMs,
        initialStacks: event.stackAfter, finalStacks: event.stackAfter, peakStacks: event.stackAfter, maxStacks: interval.maxStacks,
        lifecycleEvents, activeAtScenarioEnd: interval.activeAtScenarioEnd && index === phases.length - 1,
        sourceActionId: event.actionId ?? interval.sourceActionId, appliedToCalculators: interval.appliedToCalculators,
      };
      onSegment(band, event, interval);
      bands.push(band);
    }
  }
  return bands;
}
