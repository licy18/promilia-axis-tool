import { snapshotRuntimeDefinition } from './immutableRuntimeData';
import { compareSourceSequencePaths } from './actionSourceSequence';
import { getCnHeroSpecialResources } from './cnHeroSpecialResources';
import { getCnPlayerSwitchSource } from '../simulation/mechanics/cnPlayerSwitchState';

const rows = value => Array.isArray(value) ? value : [];
const finite = (value, fallback = null) => Number.isFinite(value) ? value : fallback;
const time = (value, fallback = 0) => Math.max(0, finite(value, fallback));
const bound = (value, max) => Math.min(max, Math.max(0, value));
const byTime = (a, b) => a.timeMs - b.timeMs || compareSourceSequencePaths(a.sourceSequencePath, b.sourceSequencePath);
const read = (table, key) => key != null && Object.hasOwn(table, key) ? table[key] : undefined;
const actorOf = action => action.actorId ?? action.ownerActorId ??
  (action.actorCharacterId == null ? null : `actor-${action.actorCharacterId}`);
const isSwitch = action => action.type === 'switch' || action.actionKind === 'switch';
const poolKeyOf = (actorId, petId, slot) => `${actorId}|${petId ?? 'hero'}|${slot}`;
const SWITCH_POOL = 'team|hero|switch';
const reviewWindowKey = (actorId, skillId, slot, actionId, startMs) =>
  JSON.stringify([actorId, skillId, slot, actionId, startMs]);

function freezeFrame(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freezeFrame(child);
  return Object.freeze(value);
}

function castRoots(actions, report) {
  const roots = new Set(actions.map(row => row.id));
  const parents = Object.create(null);
  const add = (child, parent) => {
    if (!child || !parent || child === parent || roots.has(child)) return;
    parents[child] = Object.hasOwn(parents, child) && parents[child] !== parent ? null : parent;
  };
  for (const group of rows(report?.triggeredSkillGroups)) {
    for (const id of [...rows(group.sourceActionIds), ...rows(group.occupancyActionIds), group.finalActionId]) {
      add(id, group.actionId);
    }
  }
  for (const fragment of rows(report?.triggeredSkillFragments)) add(fragment.actionId, fragment.sourceInputActionId);
  for (const release of rows(report?.teamSwitches?.releases)) add(release.actionId, release.switchActionId);
  for (const life of rows(report?.mainSkillLifecycles)) {
    add(life.actionId, life.rootActionId ?? life.sourceInputActionId ?? life.semanticActionId);
    add(life.castId, life.actionId);
  }
  for (const cast of rows(report?.nativePets?.casts)) add(cast.castId ?? cast.id, cast.heroActionId ?? cast.actionId);
  const result = Object.create(null);
  for (const id of [...roots, ...Object.keys(parents)]) {
    let root = id;
    const visited = new Set();
    while (root && !roots.has(root) && !visited.has(root)) {
      visited.add(root);
      root = parents[root];
    }
    if (roots.has(root)) result[id] = root;
  }
  return result;
}

function ownerOf(row, roots) {
  return read(roots, row?.ownerActionId) ?? read(roots, row?.actionId) ??
    read(roots, row?.sourceActionId) ?? read(roots, row?.castId) ?? null;
}

function useOwner(row, roots) {
  return { ...row, ownerActionId: ownerOf(row, roots) };
}

function indexEffectBars(bars, roots, intervals) {
  return rows(bars).map(bar => {
    const events = intervals.get(bar.instanceId) ?? [];
    const first = events.find(event => event.operation === 'apply' && event.timeMs === bar.startMs);
    const end = events.find(event => ['remove', 'expiry'].includes(event.operation) && event.timeMs === bar.endMs);
    const refreshes = events.filter(event => ['refresh', 'stack'].includes(event.operation) &&
      event.timeMs >= bar.startMs && event.timeMs <= bar.endMs);
    const expected = rows(bar.refreshTimesMs);
    const matchingRefreshes = refreshes.length === expected.length &&
      refreshes.every((row, i) => row.timeMs === expected[i]);
    return useOwner({ ...bar,
      ownerActionId: ownerOf(bar, roots) ?? ownerOf(first, roots),
      ...((bar.endActionId ?? end?.actionId) ? { endActionId: bar.endActionId ?? end.actionId } : {}),
      ...(matchingRefreshes && refreshes.length ? { refreshEvents: refreshes.map(event => ({
        timeMs: event.timeMs, actionId: event.actionId,
      })) } : {}),
      ...(Number.isFinite(first?.sourceIdentity?.elementLifetime?.expiresAtMs)
        ? { naturalEndMs: first.sourceIdentity.elementLifetime.expiresAtMs } : {}),
    }, roots);
  });
}

function cooldownTemplate(row, fallbackSlot = row.skillId) {
  const startMs = time(row.startMs);
  const baseCooldownMs = finite(row.baseCooldownMs,
    finite(row.cooldownMs, finite(row.coolDown, finite(row.baseEndMs) === null ? null : row.baseEndMs - startMs)));
  if (!(baseCooldownMs > 0)) return null;
  return {
    skillSlot: row.skillSlot ?? row.slot ?? row.origin?.slot ?? fallbackSlot,
    petId: row.petId ?? null,
    baseCooldownMs,
    maxCharges: Math.max(1, finite(row.maxCharges, finite(row.cooldownCount, finite(row.coolDownCount, 1)))),
  };
}

function cooldownTemplates(catalog) {
  const bySkill = Object.create(null);
  const profiles = catalog?.calculationSupport?.skillProfiles ?? catalog?.skillProfiles ?? {};
  for (const [skillId, row] of Object.entries(profiles)) {
    const template = cooldownTemplate(row, Number(skillId));
    if (template) bySkill[skillId] = template;
  }
  for (const hero of rows(catalog?.heroes ?? catalog?.characters)) {
    for (const row of rows(hero.actions)) {
      const template = cooldownTemplate({ ...bySkill[row.skillId], ...row });
      if (template) bySkill[row.skillId] = template;
    }
  }
  return bySkill;
}

function reviewModifications(report) {
  const windows = new Map();
  for (const window of rows(report?.timelineReview?.cooldownWindows)) {
    const transitions = rows(window.transitions);
    const actionId = window.actionId ?? transitions.find(row => row.kind === 'cast')?.actionId;
    if (!actionId) continue;
    const key = reviewWindowKey(window.actorId ?? window.ownerId, window.skillId, window.slot, actionId, window.startMs);
    windows.set(key, windows.has(key) ? null : transitions.filter(row => row.kind === 'modify'));
  }
  return windows;
}

function bindCooldownModifications(bar, slot, roots, windows) {
  const mods = rows(bar.modifications);
  if (!mods.length) return mods;
  const key = reviewWindowKey(bar.actorId, bar.skillId, slot, bar.actionId, bar.startMs);
  const transitions = windows.get(key);
  // The overlay emits one row per modify transition in this exact cast's
  // cooldown window. Validate the whole ordered projection before attaching IDs.
  const aligned = transitions?.length === mods.length && transitions.every((row, i) =>
    Number.isFinite(row.after?.remainingMs) && Number.isFinite(row.before?.remainingMs) &&
    row.timeMs === mods[i].timeMs && Math.round(row.after.remainingMs - row.before.remainingMs) === mods[i].deltaMs);
  return mods.map((mod, i) => useOwner({
    ...mod, actionId: mod.actionId ?? (aligned ? transitions[i].actionId : undefined),
  }, roots));
}

function baselineResources(teamSlots, baselines, sourceSnapshotId, observationMs, targetToughness) {
  const sp = [], petSp = [], specialResources = [];
  for (const slot of teamSlots) {
    if (slot?.characterId == null) continue;
    const characterId = slot.characterId, actorId = slot.actorId ?? `actor-${characterId}`;
    const baseline = baselines?.[characterId];
    const initial = finite(baseline?.initialEnergy);
    sp.push({ actorId, points: initial === null ? [] : [
      { timeMs: 0, value: bound(initial, 100) }, { timeMs: observationMs, value: bound(initial, 100) },
    ], events: [] });
    if (slot.petEnergy?.maxSp > 0) {
      const { petId, petName, maxSp } = slot.petEnergy;
      const initialSp = finite(slot.petEnergy.initialSp);
      petSp.push({ ownerActorId: actorId, petInstanceId: `pet:${actorId}:${petId}`, petId, petName, maxSp, initialSp,
        points: initialSp === null ? [] : [
          { timeMs: 0, value: bound(initialSp, maxSp) }, { timeMs: observationMs, value: bound(initialSp, maxSp) },
        ], events: [] });
    }
    for (const definition of getCnHeroSpecialResources(characterId, sourceSnapshotId)) {
      if (definition.minimumGrade > (baseline?.grade ?? 0)) continue;
      const { elementId, min, capacity } = definition;
      const configured = baseline?.initialSpecialResources;
      const value = configured && Object.hasOwn(configured, elementId) ? configured[elementId] : min;
      if (!Number.isSafeInteger(value) || value < min || value > capacity) continue;
      specialResources.push({ actorId, characterId, ...definition,
        initial: value, finalValue: value, samples: [] });
    }
  }
  return {
    specialResources,
    curves: {
      isBaseline: true, durationMs: observationMs,
      toughness: { max: targetToughness, points: targetToughness == null ? [] : [
        { timeMs: 0, value: targetToughness }, { timeMs: observationMs, value: targetToughness },
      ],
        breakWindows: [], thresholds: {} },
      sp: { max: 100, series: sp },
      petSp: { series: petSp },
    },
  };
}

/** Snapshot the compact observation and explicit source ownership once per drag context. */
export function buildCnDragLiveIndex({
  baseReport = null, actions = [], catalog = null, observationMs, teamSlots = [], baselinesByCharacter = {},
} = {}) {
  const durationMs = time(observationMs, time(baseReport?.observationEndMs, 30000));
  const ordered = rows(actions).filter(row => row?.id && Number.isFinite(row.startMs)).slice()
    .sort((a, b) => a.startMs - b.startMs);
  const actionById = Object.fromEntries(ordered.map(row => [row.id, row]));
  const castIdToRootActionId = castRoots(ordered, baseReport);
  const roots = castIdToRootActionId;
  const nativeCatalog = catalog?.catalog ?? catalog;
  const sourceSnapshotId = nativeCatalog?.sourceSnapshotId ?? baseReport?.identity?.sourceSnapshotId;
  const switchCooldownMs = finite(nativeCatalog?.switchCooldownMs,
    getCnPlayerSwitchSource(sourceSnapshotId)?.defaults.switchStateCooldownMs);
  const base = baselineResources(rows(teamSlots), baselinesByCharacter, sourceSnapshotId,
    durationMs, finite(nativeCatalog?.targetToughness));

  const occupiedUntilByRoot = Object.create(null);
  for (const life of rows(baseReport?.mainSkillLifecycles)) {
    const root = ownerOf(life, roots);
    if (root && Number.isFinite(life.stoppedAtMs)) {
      occupiedUntilByRoot[root] = Math.max(occupiedUntilByRoot[root] ?? 0, life.stoppedAtMs);
    }
  }
  const timeline = baseReport?.timelineOverlays;
  const effectIntervals = new Map();
  for (const event of rows(baseReport?.effects?.buffLifecycles)) {
    if (!event.instanceId) continue;
    const group = effectIntervals.get(event.instanceId) ?? [];
    group.push(event);
    effectIntervals.set(event.instanceId, group);
  }
  for (const group of effectIntervals.values()) group.sort(byTime);
  const templates = cooldownTemplates(nativeCatalog);
  const templatesByActorSkill = Object.create(null);
  const cooldownReview = reviewModifications(baseReport);
  const actionKinds = Object.fromEntries(rows(nativeCatalog?.heroes ?? nativeCatalog?.characters)
    .flatMap(hero => rows(hero.actions).map(action => [action.skillId, action.actionKind])));
  const cooldownBars = rows(timeline?.cooldownBars).flatMap(row => {
    const template = cooldownTemplate(row);
    if (!template || row.actorId == null || template.skillSlot == null) return [];
    const { skillSlot, petId, baseCooldownMs, maxCharges } = template;
    const poolKey = poolKeyOf(row.actorId, petId, skillSlot);
    const owned = useOwner(row, roots);
    const inputSkillId = read(actionById, owned.ownerActionId)?.skillId;
    const meta = { ...template, poolKey };
    if (inputSkillId != null && actorOf(read(actionById, owned.ownerActionId)) === row.actorId) {
      const key = `${row.actorId}|${inputSkillId}`;
      if (!templatesByActorSkill[key] || row.actionId === owned.ownerActionId) templatesByActorSkill[key] = meta;
    }
    return [{ ...owned, poolKey, baseCooldownMs, maxCharges, effectiveCooldownMs: Math.max(0,
      finite(row.readyMs, row.startMs + baseCooldownMs) - row.startMs),
    modifications: bindCooldownModifications(row, skillSlot, roots, cooldownReview) }];
  });
  const clockTrace = baseReport?.clockTrace;
  const intervals = rows(clockTrace?.intervals).filter(row => ['campaign', 'combat'].includes(row.clock) &&
    Number.isFinite(row.startElapsedMs) && (row.endElapsedMs === null || Number.isFinite(row.endElapsedMs))).map(row => ({
    ...row,
    ownerActionIds: [...new Set(rows(row.refs).map(ref => read(roots, ref.castId)).filter(Boolean))],
    hasUnboundReference: rows(row.refs).some(ref => !read(roots, ref.castId)),
  }));
  return snapshotRuntimeDefinition({
    hasBaseReport: Boolean(baseReport), baseKind: baseReport?.kind ?? 'cold-start', observationMs: durationMs,
    actions: ordered, actionById, castIdToRootActionId, occupiedUntilByRoot, templates, templatesByActorSkill, actionKinds,
    switchCooldownMs, rejectedActionIds: rows(baseReport?.rejectedIds),
    clockTrace: clockTrace ? { ...clockTrace, intervals, settlement: null } : null,
    buffBars: indexEffectBars(timeline?.buffBars, roots, effectIntervals),
    enemyDebuffs: indexEffectBars(timeline?.enemyDebuffs, roots, effectIntervals),
    stanceWindows: rows(baseReport?.stanceWindows).map(row => useOwner(row, roots)),
    cooldownBars,
    markTracks: rows(timeline?.markTracks).map(track => ({ ...track,
      events: rows(track.events).map(row => useOwner(row, roots)).sort(byTime),
    })),
    resourceCurves: baseReport?.resourceCurves ?? base.curves,
    initialSpByActor: Object.fromEntries(rows(base.curves.sp.series).map(s => [s.actorId, s.points[0]?.value ?? null])),
    specialResources: baseReport?.specialResources ?? base.specialResources,
    baseDiagnostics: rows(baseReport?.diagnostics),
  });
}

function templateFor(index, action) {
  if (isSwitch(action)) {
    return index.switchCooldownMs > 0 ? {
      poolKey: SWITCH_POOL, skillSlot: 'switch', petId: null, maxCharges: 1, baseCooldownMs: index.switchCooldownMs,
    } : null;
  }
  const actorId = actorOf(action);
  const template = read(index.templatesByActorSkill, `${actorId}|${action.skillId}`) ??
    cooldownTemplate(action) ?? read(index.templates, action.skillId);
  if (!template || !actorId) return null;
  const petId = action.petId ?? template.petId;
  // A generic library Q entry does not identify a deployed companion or slot pool.
  if (action.actionKind === 'pet-command' && petId == null) return null;
  return { ...template, petId, poolKey: poolKeyOf(actorId, petId, template.skillSlot) };
}

function frameInputs(index, kind, movedIds, deltaMs, draftActions, insertedAction, observationMs) {
  const draftById = new Map(rows(draftActions).filter(row => row?.id).map(row => [row.id, row]));
  const changed = new Map();
  const affectedPools = new Set();
  let dirtyStartMs = observationMs;
  const shifts = [];
  const include = (action, fromMs, toMs) => {
    changed.set(action.id, { ...action, startMs: toMs });
    shifts.push([action, fromMs, toMs]);
    dirtyStartMs = Math.min(dirtyStartMs, fromMs, toMs);
    const pool = templateFor(index, action)?.poolKey;
    if (pool) affectedPools.add(pool);
  };
  for (const id of movedIds) {
    const old = read(index.actionById, id), draft = draftById.get(id);
    if (!old) continue;
    const toMs = time(draft?.startMs !== old.startMs ? draft?.startMs : null, old.startMs + deltaMs);
    if (toMs !== old.startMs) include(old, old.startMs, toMs);
  }
  if (kind === 'insert' && insertedAction?.id && Number.isFinite(insertedAction.startMs)) {
    const atMs = time(insertedAction.startMs);
    include(insertedAction, atMs, atMs);
    for (const action of draftById.values()) {
      if (action.id === insertedAction.id || read(index.actionById, action.id) || !Number.isFinite(action.startMs)) continue;
      const nextMs = time(action.startMs);
      include(action, nextMs, nextMs);
    }
  }
  const positions = new Map(shifts.map(([action, fromMs, toMs]) =>
    [action.id, read(index.actionById, action.id) ? toMs - fromMs : 0]));
  const editStartMs = shifts.reduce((first, [, from, to]) => Math.min(first, from, to), Infinity);
  for (const [action, from, to] of shifts) {
    const first = Math.min(from, to), last = Math.max(from, to);
    const actorId = actorOf(action);
    for (const other of index.actions) {
      if (other.id === action.id || other.startMs > last) continue;
      if (other.startMs >= first && (isSwitch(other) || actorOf(other) === actorId)) {
        dirtyStartMs = Math.min(dirtyStartMs, other.startMs);
      }
      const end = read(index.occupiedUntilByRoot, other.id) ?? (other.startMs + time(other.durationMs));
      if (other.startMs < first && end >= first && actorOf(other) === actorId) {
        dirtyStartMs = Math.min(dirtyStartMs, other.startMs);
      }
      if (isSwitch(other) && (isSwitch(action) || other.startMs > first - (index.switchCooldownMs ?? 0))) {
        if (other.startMs + (index.switchCooldownMs ?? 0) > first) dirtyStartMs = Math.min(dirtyStartMs, other.startMs);
      }
      if (other.startMs < first && actorOf(other) === actorId && affectedPools.size) {
        const template = templateFor(index, other);
        if (template && affectedPools.has(template.poolKey) && other.startMs + template.baseCooldownMs > first) {
          dirtyStartMs = Math.min(dirtyStartMs, other.startMs);
        }
      }
    }
    for (const bar of index.cooldownBars) {
      if (bar.ownerActionId === action.id) affectedPools.add(bar.poolKey);
      if (affectedPools.has(bar.poolKey) && bar.startMs < first && bar.readyMs > first) {
        dirtyStartMs = Math.min(dirtyStartMs, bar.startMs);
      }
    }
    for (const row of index.clockTrace?.intervals ?? []) {
      if (row.startElapsedMs < first && (row.endElapsedMs ?? Infinity) > first) {
        dirtyStartMs = Math.min(dirtyStartMs, row.startElapsedMs);
      }
    }
  }
  if (positions.size) {
    for (const bar of index.cooldownBars) {
      if (cooldownEvidenceChanged(bar, positions, editStartMs)) {
        affectedPools.add(bar.poolKey);
        dirtyStartMs = Math.min(dirtyStartMs, bar.startMs);
      }
    }
    for (const track of [index.buffBars, index.enemyDebuffs, index.stanceWindows]) {
      for (const bar of track) {
        const endOwner = read(index.castIdToRootActionId, bar.endActionId ?? bar.consumeActionId ?? bar.removedByActionId);
        if (positions.get(endOwner) || rows(bar.refreshEvents).some(event =>
          positions.get(ownerOf(event, index.castIdToRootActionId)))) {
          dirtyStartMs = Math.min(dirtyStartMs, bar.startMs);
        }
      }
    }
  }
  const actions = new Map(index.actions.map(row => [row.id, row]));
  for (const [id, row] of draftById) actions.set(id, row);
  for (const [id, row] of changed) actions.set(id, row);
  return { actions: [...actions.values()], positions, changed, affectedPools, dirtyStartMs, editStartMs };
}

function shiftTime(ms, by) {
  return Number.isFinite(ms) ? Math.max(0, ms + by) : ms;
}

function projectionClock(index, positions, dirtyStartMs, observationMs) {
  const source = index.clockTrace ?? {};
  const projected = [];
  for (const { hasUnboundReference, ...row } of rows(source.intervals)) {
    const moves = row.ownerActionIds.map(owner => positions.get(owner) ?? 0);
    const changed = moves.some(Boolean);
    const shift = changed && !hasUnboundReference && moves.every(by => by === moves[0]) ? moves[0] : 0;
    const startElapsedMs = shiftTime(row.startElapsedMs, shift);
    const endElapsedMs = shiftTime(row.endElapsedMs, shift);
    if (startElapsedMs >= observationMs || endElapsedMs !== null && endElapsedMs <= startElapsedMs) continue;
    const livePreviewState = shift ? 'estimated' : changed ? 'uncertain' :
      endElapsedMs !== null && endElapsedMs <= dirtyStartMs ? 'verified' : 'uncertain';
    projected.push({ ...row, startElapsedMs, endElapsedMs, livePreviewState });
  }
  projected.sort((a, b) => a.clock.localeCompare(b.clock) || a.startElapsedMs - b.startElapsedMs);
  const intervals = [];
  for (const row of projected) {
    const last = intervals.at(-1);
    if (last?.clock !== row.clock || row.startElapsedMs > (last.endElapsedMs ?? Infinity)) {
      intervals.push(row);
      continue;
    }
    last.endElapsedMs = last.endElapsedMs === null || row.endElapsedMs === null
      ? null : Math.max(last.endElapsedMs, row.endElapsedMs);
    if (row.cause !== last.cause) last.cause = 'unknown';
    if (row.evidence !== last.evidence) last.evidence = 'nominal';
    last.refs = [...rows(last.refs), ...rows(row.refs)];
    last.ownerActionIds = [...new Set([...last.ownerActionIds, ...row.ownerActionIds])];
    if (last.livePreviewState !== row.livePreviewState) {
      last.livePreviewState = [last.livePreviewState, row.livePreviewState].includes('uncertain') ? 'uncertain' : 'estimated';
    }
  }
  return { basisVersion: 1, source: source.source ?? 'unavailable', origin: source.origin ?? 'scenario-start',
    originProtocolMs: source.originProtocolMs ?? null, scoringStartElapsedMs: source.scoringStartElapsedMs ?? 0,
    coverageEndElapsedMs: observationMs, intervals, settlement: null, issues: source.issues ?? [] };
}

function projectEffectBars(bars, index, positions, dirtyStartMs, observationMs) {
  return bars.map(row => {
    const move = positions.get(row.ownerActionId) ?? 0;
    const endOwner = read(index.castIdToRootActionId, row.endActionId ?? row.consumeActionId ?? row.removedByActionId);
    const endMove = positions.get(endOwner) ?? 0;
    const refresh = rows(row.refreshEvents);
    const knownRefresh = refresh.length > 0 || !rows(row.refreshTimesMs).length;
    const movedRefresh = refresh.some(event => positions.get(ownerOf(event, index.castIdToRootActionId)));
    if (!move && !endMove && !movedRefresh) {
      return { ...row, livePreviewState: row.endMs <= dirtyStartMs ? 'verified' : 'uncertain' };
    }
    const refreshDiverged = refresh.some(event => (positions.get(ownerOf(event, index.castIdToRootActionId)) ?? 0) !== move);
    const uncertainEnd = refreshDiverged || !knownRefresh || Boolean(endOwner && endMove !== move) ||
      Boolean(move && row.endReason === 'remove' && !endOwner);
    const startMs = shiftTime(row.startMs, move);
    const naturalEnd = finite(row.rawEndMs, finite(row.naturalEndMs,
      Number.isFinite(row.originalDurationMs) ? row.startMs + row.originalDurationMs : null));
    const endMs = Math.max(startMs, Math.min(observationMs, uncertainEnd
      ? (naturalEnd === null ? row.endMs : shiftTime(naturalEnd, move))
      : shiftTime(row.endMs, endOwner ? endMove : move)));
    const refreshTimesMs = knownRefresh
      ? refresh.map(event => shiftTime(event.timeMs, positions.get(ownerOf(event, index.castIdToRootActionId)) ?? 0))
        .filter(ms => ms >= startMs && ms <= endMs).sort((a, b) => a - b)
      : row.refreshTimesMs.filter(ms => ms >= startMs && ms <= endMs);
    return { ...row, startMs, endMs, durationMs: endMs - startMs, refreshTimesMs,
      ...(Number.isFinite(row.rawEndMs) ? { rawEndMs: shiftTime(row.rawEndMs, move) } : {}),
      ...(move && !uncertainEnd && row.stackChanges ? { stackChanges: row.stackChanges
        .map(change => ({ ...change, timeMs: shiftTime(change.timeMs, move) })) } : {}),
      livePreviewState: uncertainEnd ? 'uncertain' : 'estimated' };
  });
}

function diagnostic(action, code, peerId, readyAtMs = null, uncertain = false) {
  const remainingMs = readyAtMs === null ? null : readyAtMs - action.startMs;
  const title = uncertain ? '技能冷却待核验' : code === 'duplicate-timestamp' ? '输入时点冲突' :
    code === 'switch-cooldown' ? '切人冷却尚未恢复' : '冷却尚未恢复';
  return { rootActionId: action.ownerActionId ?? action.id, actorId: actorOf(action), timeMs: action.startMs,
    code, severity: uncertain ? 'uncertain' : 'rejected', title,
    detail: remainingMs === null ? (isSwitch(action) ? '同一时刻已有切人动作。' : '同一角色在同一时刻已有动作。') :
      `${uncertain ? '减冷却效果需重新核验，可能还剩' : '剩余'} ${(remainingMs / 1000).toFixed(3)} 秒，预计在 ${(readyAtMs / 1000).toFixed(3)} 秒就绪。`,
    available: null, required: null, remainingMs, nextPermissionMs: null, readyAtMs,
    relatedActionIds: peerId ? [peerId] : [], sourceEvidence: 'drag-live-projection', livePreview: true };
}

const isUnboundReduction = (mod, editStartMs) =>
  !mod.ownerActionId && mod.deltaMs < 0 && mod.timeMs >= editStartMs;

function cooldownEvidenceChanged(bar, positions, editStartMs) {
  return bar.modifications.length > 0 && (Boolean(positions.get(bar.ownerActionId)) ||
    bar.modifications.some(mod => positions.get(mod.ownerActionId) || isUnboundReduction(mod, editStartMs)));
}

function estimateCooldown(bar, startMs, readyMs, positions, editStartMs) {
  // Keep the observed alignment offset. The modified endpoint itself is
  // only a reference until the source's activation and cooldown are replayed.
  let endMs = Math.max(startMs, readyMs - bar.modifications.reduce((sum, mod) => sum + finite(mod.deltaMs, 0), 0));
  const modifications = bar.modifications.filter(mod => !isUnboundReduction(mod, editStartMs))
    .map(mod => ({ ...mod, timeMs: shiftTime(mod.timeMs, positions.get(mod.ownerActionId) ?? 0) })).sort(byTime);
  const applied = [];
  for (const mod of modifications) {
    if (mod.timeMs < startMs || mod.timeMs >= endMs) continue;
    endMs = Math.max(mod.timeMs, endMs + finite(mod.deltaMs, 0));
    applied.push(mod);
  }
  return { readyMs: endMs, effectiveCooldownMs: endMs - startMs, modifications: applied };
}

const isDodgeCooldownPool = (row, actionKind = null) =>
  row?.actionKind === 'dodge' || actionKind === 'dodge' || row?.skillSlot === 101 || row?.skillSlot === 102;

function projectCooldowns(index, frame, diagnostics) {
  const { actions, positions, changed, affectedPools, dirtyStartMs, editStartMs } = frame;
  const observed = new Set();
  const uncertainBars = new Set();
  const bars = index.cooldownBars.map(row => {
    const move = positions.get(row.ownerActionId) ?? 0;
    if (row.ownerActionId) observed.add(`${row.ownerActionId}|${row.poolKey}`);
    const startMs = shiftTime(row.startMs, move);
    const readyMs = shiftTime(row.readyMs, move) ?? startMs + row.effectiveCooldownMs;
    const evidenceChanged = cooldownEvidenceChanged(row, positions, editStartMs);
    const timing = evidenceChanged ? estimateCooldown(row, startMs, readyMs, positions, editStartMs) : null;
    const bar = { ...row, startMs, baseEndMs: shiftTime(row.baseEndMs, move), readyMs,
      ...timing, conflict: null, livePreviewState: evidenceChanged ? 'uncertain' : move ? 'estimated' :
        row.readyMs <= dirtyStartMs ? 'verified' : 'uncertain' };
    if (evidenceChanged) uncertainBars.add(bar);
    return bar;
  });
  for (const action of actions) {
    const template = templateFor(index, action);
    if (!template || observed.has(`${action.id}|${template.poolKey}`)) continue;
    const actionKind = action.inputActionKind ?? action.actionKind ?? read(index.actionKinds, action.skillId);
    // Ground dodge uses a 3-charge Hint window pool (only entering cooldown after exhausting 3 charges);
    // never synthesize per-cast `live-cd:` bars at start+1000 for non-exhausting dodges.
    if (isDodgeCooldownPool(template, actionKind)) continue;
    if (!changed.has(action.id) && index.rejectedActionIds.includes(action.id)) continue;
    if (!isSwitch(action) && index.hasBaseReport && !changed.has(action.id) && !affectedPools.has(template.poolKey)) continue;
    const readyMs = action.startMs + template.baseCooldownMs;
    bars.push({ ...template, id: `live-cd:${action.id}`, actionId: action.id, ownerActionId: action.id,
      actorId: actorOf(action), skillId: action.skillId ?? null, startMs: action.startMs,
      baseEndMs: readyMs, readyMs, effectiveCooldownMs: template.baseCooldownMs, conflict: null,
      livePreviewState: 'estimated' });
  }
  const pools = new Map();
  for (const bar of bars) {
    if (isDodgeCooldownPool(bar)) continue;
    if (index.hasBaseReport && !affectedPools.has(bar.poolKey)) continue;
    if (!bar.ownerActionId && !bar.actionId) continue;
    const pool = pools.get(bar.poolKey) ?? [];
    pool.push(bar);
    pools.set(bar.poolKey, pool);
  }
  for (const pool of pools.values()) {
    pool.sort((a, b) => a.startMs - b.startMs);
    const queue = [];
    for (const bar of pool) {
      while (queue[0]?.readyAtMs <= bar.startMs) queue.shift();
      const root = bar.ownerActionId ?? bar.actionId;
      if (queue.length >= bar.maxCharges) {
        const { id, readyAtMs, uncertain } = queue[0];
        if (bar.ownerActionId && bar.startMs >= dirtyStartMs) {
          if (!uncertain) {
            bar.conflict = { detected: true, remainingMs: readyAtMs - bar.startMs, readyAtMs, conflictingActionId: id };
          } else bar.livePreviewState = 'uncertain';
          diagnostics.push(diagnostic({ ...bar, id: root },
            bar.poolKey === SWITCH_POOL ? 'switch-cooldown' : 'cooldown-not-ready', id, readyAtMs, uncertain));
        }
        continue;
      }
      const readyAtMs = queue.length > 0
        ? queue.at(-1).readyAtMs + bar.baseCooldownMs
        : (bar.readyMs ?? bar.startMs + bar.effectiveCooldownMs);
      queue.push({ id: root, readyAtMs, uncertain: uncertainBars.has(bar) || Boolean(queue.at(-1)?.uncertain) });
    }
  }
  return bars;
}

function projectMarks(index, positions, dirtyStartMs, observationMs) {
  return index.markTracks.map(track => {
    const events = track.events.map(event => {
      const owner = read(index.castIdToRootActionId, event.consumeActionId) ?? event.ownerActionId;
      return { ...event, timeMs: shiftTime(event.timeMs, positions.get(owner) ?? 0) };
    }).filter(event => event.timeMs <= observationMs).sort(byTime);
    const prefix = rows(track.segments).filter(segment => segment.endMs <= dirtyStartMs || segment.startMs < dirtyStartMs)
      .map(segment => segment.endMs <= dirtyStartMs
        ? { ...segment, livePreviewState: 'verified' }
        : { ...segment, endMs: dirtyStartMs, consumeActionId: null, consumedStacks: 0,
          endKind: 'change', livePreviewState: 'verified' });
    if (!events.length) return { ...track, events, segments: rows(track.segments).map(segment => ({
      ...segment, livePreviewState: segment.endMs <= dirtyStartMs ? 'verified' : 'uncertain',
    })) };
    let stacks = finite(events[0].stacksBefore, 0), active = null;
    let maxStacks = track.maxStacks ?? 1;
    const segments = [...prefix];
    for (const event of events) {
      const consume = event.kind === 'consume';
      const delta = finite(event.delta, consume ? -finite(event.consumedStacks, 0)
        : finite(event.stacksAfter, stacks) - finite(event.stacksBefore, stacks));
      const after = event.timeMs < dirtyStartMs
        ? finite(event.stacksAfter, stacks) : Math.max(0, stacks + delta);
      if (active && event.timeMs > dirtyStartMs) {
        segments.push({ ...active, startMs: Math.max(active.startMs, dirtyStartMs), endMs: event.timeMs,
          endKind: consume || event.kind === 'expiry' || event.kind === 'remove'
          ? event.kind : 'change', consumedStacks: consume ? Math.max(0, stacks - after) : 0,
        consumeActionId: consume ? event.consumeActionId ?? event.actionId ?? null : null });
      }
      const preserve = after <= stacks && active && ['consume', 'expiry', 'remove'].includes(event.kind);
      if (event.timeMs >= dirtyStartMs) {
        event.stacksBefore = stacks;
        event.stacksAfter = after;
        event.delta = after - stacks;
        if (consume) event.consumedStacks = Math.max(0, stacks - after);
      }
      maxStacks = Math.max(maxStacks, after);
      active = after > 0 ? { id: `live-mark:${track.elementId}:${event.timeMs}:${segments.length}`,
        elementId: track.elementId, element: track.element, startMs: event.timeMs, endMs: observationMs,
        stacks: after, maxStacks: track.maxStacks, endKind: 'end', consumedStacks: 0, consumeActionId: null,
        applierActorId: preserve ? active.applierActorId : event.actorId ?? null,
        providerKey: preserve ? active.providerKey : event.providerKey ?? null,
        actionId: preserve ? active.actionId : event.actionId ?? null, delta: event.delta,
        livePreviewState: positions.get(event.ownerActionId) ? 'estimated' : 'uncertain' } : null;
      stacks = after;
    }
    if (active && observationMs > dirtyStartMs) {
      segments.push({ ...active, startMs: Math.max(active.startMs, dirtyStartMs) });
    }
    return { ...track, maxStacks, events, segments };
  });
}

function projectSeries(series, index, positions, dirtyStartMs, observationMs, max) {
  const original = rows(series.events);
  if (!original.some(event => positions.get(ownerOf(event, index.castIdToRootActionId)))) {
    return { ...series, estimatedAfterMs: dirtyStartMs };
  }
  const points = rows(series.points).filter(pt => pt.timeMs < dirtyStartMs);
  let value = finite(points.at(-1)?.value,
    finite(series.initialSp, finite(read(index.initialSpByActor, series.actorId), finite(original[0]?.valueBefore))));
  if (value === null || !Number.isFinite(max)) return { ...series, estimatedAfterMs: dirtyStartMs };
  const events = original.map(event => {
    const by = positions.get(ownerOf(event, index.castIdToRootActionId)) ?? 0;
    return by ? { ...event, timeMs: shiftTime(event.timeMs, by) } : event;
  }).filter(event => event.timeMs <= observationMs).sort(byTime);
  points.push({ timeMs: dirtyStartMs, value });
  const projected = events.map(event => {
    if (event.timeMs < dirtyStartMs || !Number.isFinite(event.delta)) return event;
    const before = value;
    value = bound(value + event.delta, max);
    if (points.at(-1)?.timeMs === event.timeMs) points.pop();
    points.push({ timeMs: event.timeMs, value });
    return { ...event, delta: value - before,
      ...(Object.hasOwn(event, 'valueBefore') ? { valueBefore: before, valueAfter: value } : {}) };
  });
  return { ...series, points, events: projected, estimatedAfterMs: dirtyStartMs };
}

function projectResources(index, frame, observationMs) {
  const { positions, dirtyStartMs } = frame;
  const base = index.resourceCurves;
  const { sp = {}, petSp = {}, toughness = {} } = base;
  return { ...base, durationMs: observationMs, estimatedAfterMs: dirtyStartMs,
    toughness: { max: null, points: [], breakWindows: [], thresholds: {}, ...toughness, estimatedAfterMs: dirtyStartMs },
    sp: { max: 100, ...sp, series: rows(sp.series).map(series => projectSeries(
      series, index, positions, dirtyStartMs, observationMs, sp.max ?? 100)) },
    petSp: { ...petSp, series: rows(petSp.series).map(series => projectSeries(
      series, index, positions, dirtyStartMs, observationMs, series.maxSp)) },
  };
}

/** Project one drag position. A draft with an updated start takes precedence over its relative delta. */
export function projectCnDragLiveFrame(index, {
  kind = 'move', movedActionIds = [], deltaMs = 0, draftActions = [], insertedAction = null, observationMs = null,
} = {}) {
  const endMs = time(observationMs, index.observationMs);
  const ids = [...new Set(rows(movedActionIds))];
  const frame = frameInputs(index, kind, ids, finite(deltaMs, 0), draftActions, insertedAction, endMs);
  const { positions, dirtyStartMs, changed } = frame;
  const diagnostics = index.baseDiagnostics.filter(row => Number.isFinite(row.timeMs) && row.timeMs < dirtyStartMs)
    .map(row => ({ ...row, sourceEvidence: row.sourceEvidence ?? 'previous-edit-settlement', livePreview: true }));
  const byActorTime = new Map();
  for (const action of frame.actions) {
    const actorId = actorOf(action);
    if (!actorId) continue;
    const actionKind = action.actionKind ?? read(index.actionKinds, action.skillId);
    const lane = isSwitch(action) ? 'switch' :
      actionKind === 'pet-command' || action.type === 'pet-command' ? `${actorId}|pet` : actorId;
    const key = `${lane}|${action.startMs}`;
    const prior = byActorTime.get(key);
    if (prior && (changed.has(action.id) || changed.has(prior.id))) {
      const movedFirst = changed.has(prior.id) && !changed.has(action.id);
      diagnostics.push(diagnostic(movedFirst ? prior : action, 'duplicate-timestamp', movedFirst ? action.id : prior.id));
    } else if (!prior) byActorTime.set(key, action);
  }
  const clockTrace = projectionClock(index, positions, dirtyStartMs, endMs);
  const timelineOverlays = {
    buffBars: projectEffectBars(index.buffBars, index, positions, dirtyStartMs, endMs),
    enemyDebuffs: projectEffectBars(index.enemyDebuffs, index, positions, dirtyStartMs, endMs),
    cooldownBars: projectCooldowns(index, frame, diagnostics),
    markTracks: projectMarks(index, positions, dirtyStartMs, endMs),
  };
  diagnostics.sort((a, b) => a.timeMs - b.timeMs);
  const confidence = track => !index.hasBaseReport ? 'unverified' : track?.length && changed.size === 0
    ? 'verified' : track?.length ? 'estimated' : 'unverified';
  const resourceCurves = projectResources(index, frame, endMs);
  return freezeFrame({
    kind: 'cn-drag-live-frame', active: true, coldStart: !index.hasBaseReport,
    dirtyStartMs, movedActionIds: ids, deltaMs: finite(deltaMs, 0), clockTrace, timelineOverlays,
    stanceWindows: projectEffectBars(index.stanceWindows, index, positions, dirtyStartMs, endMs),
    resourceCurves, specialResources: index.specialResources.map(row => ({ ...row, estimatedAfterMs: dirtyStartMs })),
    diagnostics,
    confidenceByTrack: {
      clockTrace: confidence(clockTrace.intervals), buffBars: confidence(timelineOverlays.buffBars),
      cooldownBars: index.hasBaseReport ? confidence(timelineOverlays.cooldownBars)
        : timelineOverlays.cooldownBars.length ? 'estimated' : 'unverified',
      markTracks: confidence(timelineOverlays.markTracks), sp: confidence(resourceCurves.sp.series),
      toughness: index.hasBaseReport && changed.size === 0 && resourceCurves.toughness.points.length
        ? 'verified' : 'unverified',
    },
  });
}
