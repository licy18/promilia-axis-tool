import { createCnPlanningActionDraft, createCnPlanningSwitchDraft, resolveCnPlanningSource } from '../domain/cnPlanningDraft';
import { isCnBossReleaseActionAllowed } from '../domain/cnBossRelease';
import { getCnPlayerSwitchSource } from '../simulation/mechanics/cnPlayerSwitchState';

const GRID_MS = 20;
const PERMISSION = { 1: 'normalAttack', 2: 'heavy', 3: 'skill2', 4: 'skill3' };
const ORDER = { 4: 0, 3: 1, 1: 2, 2: 3, 8: 4 };

function grid(timeMs) { return Math.ceil(timeMs / GRID_MS) * GRID_MS; }

function skillDraft(catalog, actorCharacterId, action, startMs, id) {
  return createCnPlanningActionDraft({ catalog, characterId: actorCharacterId, skillId: action.skillId,
    id: id ?? `search:${actorCharacterId}:${action.skillId}:${startMs}`, startMs,
    ...(action.inputType === 1 ? { normalInputMode: 'tap' } : {}) });
}

export function createCnLegalActionGenerator(draft) {
  const { catalog, heroes } = resolveCnPlanningSource(draft.cnPlanning);
  const members = draft.teamSlots.flatMap(slot => slot.characterId == null ? [] : [Number(slot.characterId)]);
  const durationMs = draft.searchCycle?.cycleMs ?? draft.durationMs;
  const switchDelay = getCnPlayerSwitchSource(catalog.sourceSnapshotId).defaults.switchStateCooldownMs;
  const skillsFor = characterId => heroes.find(row => row.characterId === characterId).actions.filter(action =>
    Object.hasOwn(ORDER, action.inputType) && isCnBossReleaseActionAllowed(characterId, action.skillId, catalog.sourceSnapshotId) &&
    (action.inputType !== 8 || draft.projectTransport.cnPlanningPetByCharacter?.[characterId]?.petId));

  function extend(candidate) {
    if (!candidate.legal) return [];
    const { actions, extensionState: state, boundaryState } = candidate;
    const end = state.firstCycleEnd ?? boundaryState.end;
    const actorId = end.activeActorId;
    const characterId = Number(actorId?.replace('actor-', ''));
    if (!members.includes(characterId)) return [];
    const living = id => end.heroes?.find(row => row.actorId === `actor-${id}`)?.hp !== 0;
    const last = actions.at(-1);
    const from = last ? last.startMs + GRID_MS : 0;
    const live = state.lifecycles.filter(row => row.actorId === actorId && row.startMs != null && row.startMs < durationMs);
    const latest = live.at(-1);
    const idleAt = latest ? grid((latest.stopMs ?? durationMs) + GRID_MS) : 0;
    const candidates = [];
    const skills = living(characterId) ? skillsFor(characterId) : [];
    for (const action of skills.sort((a, b) => ORDER[a.inputType] - ORDER[b.inputType])) {
      const cooldown = state.cooldownReadiness.find(row => row.actorId === actorId && row.inputSkillId === action.skillId);
      const permission = PERMISSION[action.inputType];
      const windows = latest ? state.interruptWindows.filter(row => row.actionId === latest.actionId && row.inputPermissions[permission]) : [];
      const continuation = action.inputType === 1 && latest ? state.normalContinuations.filter(row => row.actionId === latest.actionId) : [];
      const observedTimes = [...windows.flatMap(row => row.observedUpdateTimes ?? []), ...continuation.flatMap(row => row.timesMs)];
      const earliest = Math.max(from, idleAt);
      const pet = action.inputType === 8 ? end.kibos.find(row => row.actorId === actorId) : null;
      if (action.inputType === 8 && (!pet || pet.sp < pet.maxSp)) continue;
      const permitted = [...new Set([...observedTimes, Math.max(earliest, cooldown?.nextReadyAtMs ?? earliest)])]
        .filter(time => time >= from && time < durationMs && time % GRID_MS === 0)
        .filter(time => !cooldown || time < cooldown.fromMs || cooldown.ready || cooldown.nextReadyAtMs != null && time >= cooldown.nextReadyAtMs)
        .filter(time => {
          const minimum = state.minimumSkillSp?.[actorId]?.[action.skillId] ?? 0;
          const sp = state.heroSpChanges.filter(row => row.actorId === actorId && row.timeMs <= time).at(-1)?.sp
            ?? boundaryState.start.heroes.find(row => row.actorId === actorId)?.sp;
          return sp == null || sp >= minimum;
        })
        .sort((a, b) => a - b);
      for (const time of permitted.slice(0, 1)) candidates.push([...actions, skillDraft(catalog, characterId, action, time)]);
    }
    const lastSwitch = state.switchRequests.findLast(row => row.timeMs < durationMs);
    const switchAt = Math.max(from, idleAt, lastSwitch ? grid(lastSwitch.timeMs + switchDelay + GRID_MS) : 0);
    if (switchAt < durationMs) for (const target of members) {
      if (target === characterId || !living(target)) continue;
      const switchTo = (from, to, startMs) => createCnPlanningSwitchDraft({ catalog, actorCharacterId: from,
        targetCharacterId: to, startMs, id: `search:switch:${from}:${to}:${startMs}` });
      const next = [...actions, switchTo(characterId, target, switchAt)];
      if (draft.searchCycle) {
        const opening = Number(boundaryState.start.activeActorId.replace('actor-', ''));
        if (target !== opening) {
          // Leave room for the native entry/exit and a manual input on the
          // incoming hero. The full replay decides each proposal's legality.
          const spacing = Math.max(grid(switchDelay + GRID_MS), grid(durationMs / 5));
          const skillAt = switchAt + spacing, returnAt = skillAt + spacing;
          if (returnAt >= durationMs) continue;
          const returnSwitch = switchTo(target, opening, returnAt);
          const incomingSkills = skillsFor(target).filter(row => [1, 2, 3, 4].includes(row.inputType))
            .sort((a, b) => a.inputType - b.inputType);
          for (const skill of incomingSkills) {
            candidates.push([...next, skillDraft(catalog, target, skill, skillAt), returnSwitch]);
          }
          next.push(returnSwitch);
        }
      }
      candidates.push(next);
    }
    return candidates;
  }

  function refine(candidate) {
    const edits = [];
    for (const [index, action] of candidate.actions.entries()) {
      const { actions } = candidate;
      const replace = next => actions.map((row, position) => position === index ? next : row);
      const earliest = index ? actions[index - 1].startMs + GRID_MS : 0;
      const latest = index + 1 < actions.length ? actions[index + 1].startMs - GRID_MS : durationMs - GRID_MS;
      for (const offset of [-60, -20, 20, 60]) {
        const startMs = action.startMs + offset;
        if (startMs >= earliest && startMs <= latest) edits.push(replace({ ...action, startMs }));
      }
      if (action.type === 'skill') for (const skill of skillsFor(action.actorCharacterId)) {
        if (skill.skillId !== action.skillId) edits.push(replace(skillDraft(catalog, action.actorCharacterId, skill, action.startMs, action.id)));
      }
    }
    return edits;
  }

  return { extend, refine };
}
