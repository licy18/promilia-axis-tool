import { createCnPlanningActionDraft, createCnPlanningSwitchDraft } from './cnPlanningDraft';
import { AZPR_PC_DEFAULT_INPUT_PROFILE } from './azprInputCommandProfile';
import { getCnPlanningPets } from './cnPetPlanning';
import { cnRecoveredEventNames, createRecoveredSkillLabel, recoveredUnitId } from './cnRecoveredBattleEvents';
import { CN_PLANNING_INPUT_STEP_MS, snapCnPlanningInputMs } from './cnPlanningTimeline';

const eventId = sequence => `capture:${sequence}`;
const byStart = (a, b) => a.startMs - b.startMs;
const actorId = characterId => `actor-${characterId}`;
const { commands } = AZPR_PC_DEFAULT_INPUT_PROFILE;
const shortNames = { 'normal-attack': 'A', 'charged-attack': 'H',
  'star-skill': commands['star-skill'].keyLabel, ultimate: commands.ultimate.keyLabel, dodge: '闪' };
const castIndex = event => recoveredUnitId(event.payload?.verify_info?.battle_index);
const relatedIndex = event => recoveredUnitId(event.payload?.verify_info?.related_index);
const CN_CHARGING_RELEASE_GAP_MS = 60;

export async function loadCnRecoveredChargingPrograms(log, catalog) {
  const { loadCnCharacterRuntimeSource } = await import('../data/cnCharacterRuntimeSource');
  const characterIds = [...new Set(log.roster.filter(unit => unit.kind === 'hero' &&
    catalog.characters.some(hero => hero.characterId === unit.configurationId)).map(unit => unit.configurationId))];
  const entries = await Promise.all(characterIds.map(async id => {
    const source = await loadCnCharacterRuntimeSource(id, catalog.sourceSnapshotId);
    const heavy = catalog.characters.find(hero => hero.characterId === id).actions.find(action => action.inputType === 2);
    const slotSkillIds = new Set([heavy?.skillId]);
    for (const { source: identity, data: { fields } } of source.objects) {
      if (identity.type === 'ConfigTSwitchSkillIndexElementParams' && fields.switchOriginalSkill === true &&
          fields.skillSlot?.rawValue === 2) slotSkillIds.add(fields.skillID);
    }
    const bySkill = new Map(source.bundle.skills.map(skill => {
      const controls = new Set(skill.levels.map(level => level.controlId));
      const forms = source.programs.programs.filter(program => controls.has(program.controlId) &&
        program.instructions.some(instruction => instruction.behaviorType === 'ConfigEventBridgeBehaviorData' &&
          (slotSkillIds.has(skill.skillId) ? [0, 3, 4] : [0, 3]).includes(instruction.fields.bridge?.rawValue)));
      return [skill.skillId, forms];
    }).filter(([, forms]) => forms.length > 0));
    bySkill.chargingSkillIds = slotSkillIds;
    bySkill.freezeElements = new Map(source.objects
      .filter(obj => obj.source.type === 'ConfigTFreezeFrameElementParams' && Number.isSafeInteger(obj.data?.fields?.elementConfigId))
      .map(obj => [obj.data.fields.elementConfigId, {
        elementId: obj.data.fields.elementConfigId,
        freezeSource: Boolean(obj.data.fields.freezeSource),
        freezeTarget: Boolean(obj.data.fields.freezeTarget),
      }]));
    return [id, bySkill];
  }));
  return new Map(entries);
}

export function selectCnRecoveredReplay(value) {
  if (typeof value?.captureId !== 'string' || !Array.isArray(value.blocks) || !Array.isArray(value.pauseWindows) ||
      !Array.isArray(value.heroIds) || value.blocks.some(row => typeof row?.id !== 'string' || !Number.isFinite(row.startMs)) ||
      value.pauseWindows.some(row => !Number.isFinite(row?.startMs) || !Number.isFinite(row.endMs) || row.startMs >= row.endMs)) return null;
  return value;
}

export function alignCnRecoveredCalculationActions(actions, replay) {
  const observedById = new Map(replay.blocks.map(block => [block.id, block]));
  const releaseByParent = new Map(replay.blocks.filter(block => block.chargeReleaseOf).map(block => [block.chargeReleaseOf, block]));
  const ranked = actions.map((action, index) => {
    const observed = observedById.get(action.id);
    const recorded = observed?.startMs === action.startMs;
    return { action, index, originalMs: action.startMs, observed: recorded ? observed : null,
      closest: snapCnPlanningInputMs(action.startMs) };
  });
  const allObserved = ranked.every(row => row.observed != null);
  // The held action stores one duration, but its release still occupies an
  // input position. Keep it in the ordering when it folds out of the draft.
  for (const row of ranked.slice()) {
    const release = releaseByParent.get(row.action.id);
    if (!row.observed || !release || row.action.chargeDurationMs !== snapCnPlanningInputMs(release.startMs) - row.closest) continue;
    ranked.push({ releaseOf: row.action.id, index: row.index, originalMs: release.startMs, observed: release,
      closest: snapCnPlanningInputMs(release.startMs) });
  }
  ranked.sort((a, b) => a.closest - b.closest ||
    (allObserved ? a.observed.eventSequence - b.observed.eventSequence : a.originalMs - b.originalMs) || a.index - b.index);

  let previousMs = -CN_PLANNING_INPUT_STEP_MS, previousInputId = null;
  const releases = new Map(), aligned = [];
  for (const { action, observed, closest, releaseOf } of ranked) {
    const samePressTick = releaseOf != null && releaseOf === previousInputId && closest <= previousMs;
    const startMs = Math.max(closest, previousMs + (samePressTick ? 0 : CN_PLANNING_INPUT_STEP_MS));
    previousMs = startMs;
    previousInputId = action?.id ?? null;
    if (releaseOf != null) releases.set(releaseOf, startMs);
    else aligned.push({ ...action, startMs, recoveredInputTiming: {
      originalStartMs: action.startMs, snappedMs: closest, alignedMs: startMs, shiftedByMs: startMs - closest,
      sourceSequence: observed?.eventSequence ?? null,
      ...(observed?.provenance ? { provenance: observed.provenance } : {}),
      ...(observed?.chargePhase ? { chargePhase: observed.chargePhase } : {}),
      ...(observed?.switchPhase ? { switchPhase: observed.switchPhase } : {}),
      ...(observed?.observationEvidence ? { observationEvidence: observed.observationEvidence } : {}),
    } });
  }
  return aligned.map(action => releases.has(action.id) ? { ...action, chargeDurationMs: releases.get(action.id) - action.startMs } : action);
}

function findCapturedPet(hero, pets) {
  const explicit = pets.filter(pet => pet.ownerUnitId === hero.unitId);
  if (explicit.length === 1) return explicit[0];
  if (explicit.length > 1) return null;
  if (hero.slot == null) return null;
  const bySlot = pets.filter(pet => !pet.ownerUnitId && pet.slot === hero.slot);
  return bySlot.length === 1 ? bySlot[0] : null;
}

function indexLaneOwners(heroes, pets) {
  const owners = new Map();
  for (const hero of heroes) {
    const id = actorId(hero.configurationId);
    owners.set(hero.unitId, { actorId: id, ownerKind: 'actor' });
    const pet = findCapturedPet(hero, pets);
    if (pet) owners.set(pet.unitId, { actorId: id, ownerKind: 'kibo' });
  }
  return owners;
}

function resolveRootOwner(unitId, summonOwners) {
  let current = unitId;
  const seen = new Set();
  while (summonOwners.has(current) && !seen.has(current)) {
    seen.add(current);
    current = summonOwners.get(current);
  }
  return current !== unitId ? current : null;
}

function matchPlayerInputBridge({ unit, start, parent, related, programs }) {
  const startIdx = start.payload?.skill?.index ?? 0;
  if (!unit || !programs || programs.size === 0) {
    return { status: 'unverified-no-programs', authorized: true, bridgeKind: null, ordinal: null,
      ...(related && !parent ? { evidenceGap: 'missing-parent-cast-for-connect-source' } : {}) };
  }
  const bySkill = programs.get(unit.configurationId);
  if (!bySkill) {
    return { status: 'unverified-no-programs', authorized: true, bridgeKind: null, ordinal: null,
      ...(related && !parent ? { evidenceGap: 'missing-parent-cast-for-connect-source' } : {}) };
  }
  if (!parent) {
    return { status: 'missing-parent-cast', authorized: false, bridgeKind: null, ordinal: null,
      evidenceGap: 'missing-parent-cast-for-connect-source' };
  }
  const forms = bySkill.get(parent.start.skillId);
  if (!forms?.length) {
    return { status: 'auto-follow-up-no-bridge-on-parent', authorized: false, bridgeKind: null, ordinal: null };
  }
  const parentForm = parent.start.payload?.skill?.index ?? 0;
  const matchingForms = forms.filter(program => program.formIndex === parentForm);
  for (const form of matchingForms) {
    for (const instruction of form.instructions ?? []) {
      if (instruction.behaviorType !== 'ConfigEventBridgeBehaviorData') continue;
      const f = instruction.fields ?? {};
      const bridge = f.bridge?.rawValue;
      if (bridge === 0 && f.skillId === start.skillId && (f.skillIndex ?? 0) === startIdx) {
        return { status: 'continuous-attack-bridge', authorized: true, bridgeKind: 0, ordinal: instruction.ordinal ?? null };
      }
      if (bridge === 3 && f.interruptBehavior?.rawValue === 1 &&
          (f.baseOnInput || (f.skillId === start.skillId && (f.skillIndex ?? 0) === startIdx))) {
        return { status: 'interrupt-cast-bridge', authorized: true, bridgeKind: 3, ordinal: instruction.ordinal ?? null };
      }
      if (bridge === 4 && f.skillId === start.skillId && (f.skillIndex ?? 0) === startIdx) {
        return { status: 'charging-release-bridge', authorized: false, bridgeKind: 4, ordinal: instruction.ordinal ?? null };
      }
    }
  }
  return { status: 'auto-follow-up-no-input-bridge', authorized: false, bridgeKind: null, ordinal: null };
}

function readExplicitRawRelated(row) {
  const rawRel = row?.payload?.verify_info?.related_index;
  const rel = row?.verifyInfo?.relatedIndex ?? recoveredUnitId(rawRel);
  return {
    rel,
    isExplicitString: typeof rawRel === 'string' && /^[1-9]\d*$/.test(rawRel),
  };
}

function indexLogCastObservations(events, casts, heroByUnit, chargingPrograms) {
  const summonOwners = new Map();
  const freezeByHero = new Map();
  for (const [unitId, unit] of heroByUnit) {
    const freezeMap = chargingPrograms.get(unit.configurationId)?.freezeElements;
    if (freezeMap?.size) freezeByHero.set(unitId, freezeMap);
  }
  const push = (map, key, row) => {
    let list = map.get(key);
    if (!list) { list = []; map.set(key, list); }
    list.push(row);
  };
  const castByBattleKey = new Map();
  const battleIndexBuckets = new Map();
  const castsByAttackerSkill = new Map();
  for (const cast of casts) {
    const start = cast.start;
    const bi = castIndex(start);
    if (bi) {
      castByBattleKey.set(`${start.attackerId}:${bi}`, cast);
      push(battleIndexBuckets, bi, cast);
    }
    push(castsByAttackerSkill, `${start.attackerId}:${start.skillId}`, cast);
  }
  const castByBattleIndexUnique = new Map();
  for (const [bi, list] of battleIndexBuckets) {
    if (list.length === 1) castByBattleIndexUnique.set(bi, list[0]);
  }

  const bulletById = new Map();
  const bulletByBattleIndex = new Map();
  const elementByInstanceId = new Map();
  const elementBySourceLoc = new Map();
  const elementBySourceLine = new Map();
  const damageCandidates = [];
  const freezeCandidates = [];
  const positionCandidates = [];

  for (const row of events) {
    if ((row.type === 'summon-create' || row.type === 'summon-confirm') && row.attackerId && row.targetId) {
      summonOwners.set(row.targetId, row.attackerId);
    } else if (row.type === 'bullet-create') {
      for (const bullet of row.payload?.bullet_info ?? []) {
        const bulletId = recoveredUnitId(bullet?.bullet_id);
        const bi = recoveredUnitId(bullet?.verify_info?.battle_index);
        const rel = recoveredUnitId(bullet?.verify_info?.related_index);
        const creatorId = recoveredUnitId(bullet?.creator_id) ?? row.attackerId;
        const entry = { bulletId, battleIndex: bi, relatedIndex: rel, creatorId, skillId: bullet?.skill_id ?? null };
        if (bulletId) bulletById.set(bulletId, entry);
        if (bi) bulletByBattleIndex.set(bi, entry);
      }
    } else if ((row.type === 'damage' || row.type === 'unconfirmed-damage') && row.attackerId) {
      damageCandidates.push(row);
    } else if (row.type === 'skill-position' && row.attackerId && Number.isSafeInteger(row.skillId)) {
      positionCandidates.push(row);
    } else if (row.type === 'buff') {
      const op = row.payload?.op;
      if (op == null || [1, 10, 11].includes(op)) {
        const instId = row.instanceId ?? recoveredUnitId(row.payload?.uniqueId);
        if (instId) push(elementByInstanceId, instId, row);
        if (Number.isSafeInteger(row.sourceLine)) {
          if (row.entryIndex != null) push(elementBySourceLoc, `${row.sourceLine}:${row.entryIndex}`, row);
          push(elementBySourceLine, row.sourceLine, row);
        }
      }
      if (op === 1 && row.buffId) freezeCandidates.push(row);
    }
  }

  const resolveCastByBattleRef = (refIndex, preferredAttackerId) => {
    if (!refIndex) return null;
    const seen = new Set();
    let current = refIndex;
    while (current && !seen.has(current)) {
      seen.add(current);
      if (preferredAttackerId) {
        const exact = castByBattleKey.get(`${preferredAttackerId}:${current}`);
        if (exact) return exact;
      }
      const unique = castByBattleIndexUnique.get(current);
      if (unique) {
        const castOwner = summonOwners.get(unique.start.attackerId);
        const rowOwner = preferredAttackerId ? summonOwners.get(preferredAttackerId) : null;
        if (!preferredAttackerId || unique.start.attackerId === preferredAttackerId ||
            castOwner === preferredAttackerId || rowOwner === unique.start.attackerId) {
          return unique;
        }
      }
      const bullet = bulletByBattleIndex.get(current);
      if (bullet?.relatedIndex) {
        current = bullet.relatedIndex;
        continue;
      }
      break;
    }
    return null;
  };

  const resolveCastFromElement = (el, preferredAttackerId, visitedNodes = new Set(), visitedInstances = new Set()) => {
    if (!el || visitedNodes.has(el)) {
      return { status: 'cycle-detected', rel: el?.instanceId ?? null, reason: 'cyclic-element-parent-chain' };
    }
    const elInst = el.instanceId ?? recoveredUnitId(el.payload?.uniqueId);
    if (elInst && visitedInstances.has(elInst)) {
      return { status: 'cycle-detected', rel: elInst, reason: 'cyclic-element-parent-chain' };
    }
    const nextNodes = new Set(visitedNodes);
    nextNodes.add(el);
    const nextInstances = new Set(visitedInstances);
    if (elInst) nextInstances.add(elInst);

    const channels = [];
    const { rel, isExplicitString } = readExplicitRawRelated(el);
    if (rel) {
      const cast = resolveCastByBattleRef(rel, preferredAttackerId ?? el.attackerId);
      if (cast) channels.push({ status: 'resolved', cast, rel });
      else if (isExplicitString) channels.push({ status: 'unresolved-explicit', rel, reason: 'unresolved-element-related-index' });
    }
    const creator = el.creatorId ?? recoveredUnitId(el.payload?.buff?.creator_id);
    if (creator && bulletById.has(creator)) {
      const bullet = bulletById.get(creator);
      const cast = resolveCastByBattleRef(bullet.relatedIndex, preferredAttackerId ?? bullet.creatorId ?? el.attackerId);
      if (cast) channels.push({ status: 'resolved', cast, rel: bullet.relatedIndex });
      else if (typeof el.payload?.buff?.creator_id === 'string' && bullet.relatedIndex) {
        channels.push({ status: 'unresolved-explicit', rel: bullet.relatedIndex, reason: 'unresolved-bullet-related-index' });
      }
    }
    const parentUnique = recoveredUnitId(el.payload?.parentUniqueId);
    if (parentUnique) {
      if (nextInstances.has(parentUnique)) {
        channels.push({ status: 'cycle-detected', rel: parentUnique, reason: 'cyclic-element-parent-chain' });
      } else {
        const parents = elementByInstanceId.get(parentUnique) ?? [];
        const parentOutcomes = parents.map(p => resolveCastFromElement(p, preferredAttackerId ?? p.attackerId, nextNodes, nextInstances));
        const parentUnresolved = parentOutcomes.find(r => r.status === 'unresolved-explicit');
        if (parentUnresolved) {
          channels.push(parentUnresolved);
        } else {
          const parentCasts = [...new Set(parentOutcomes.filter(r => r.status === 'resolved').map(r => r.cast))];
          if (parentCasts.length === 1) {
            channels.push({ status: 'resolved', cast: parentCasts[0], rel: parentUnique });
          } else if (parentCasts.length > 1) {
            channels.push({ status: 'unresolved-explicit', rel: parentUnique, reason: 'conflicting-element-cast-links' });
          } else if (parentOutcomes.some(r => r.status === 'cycle-detected')) {
            channels.push({ status: 'cycle-detected', rel: parentUnique, reason: 'cyclic-element-parent-chain' });
          }
        }
      }
    }

    const explicitErr = channels.find(c => c.status === 'unresolved-explicit');
    if (explicitErr) return explicitErr;
    const resolved = [...new Set(channels.filter(c => c.status === 'resolved').map(c => c.cast))];
    if (resolved.length > 1) {
      return { status: 'unresolved-explicit', rel: rel ?? parentUnique ?? null, reason: 'conflicting-element-cast-links' };
    }
    if (resolved.length === 1) {
      if (channels.some(c => c.status === 'cycle-detected')) {
        return { status: 'cycle-detected', rel: parentUnique ?? elInst ?? null, reason: 'cyclic-element-parent-chain' };
      }
      return { status: 'resolved', cast: resolved[0], rel: channels.find(c => c.status === 'resolved').rel };
    }
    if (channels.some(c => c.status === 'cycle-detected')) {
      return { status: 'cycle-detected', rel: parentUnique ?? elInst ?? null, reason: 'cyclic-element-parent-chain' };
    }
    return { status: 'no-explicit-link', rel: null };
  };

  const resolvePositionalCast = (ownerId, skillId, seq) => {
    if (!ownerId || !Number.isSafeInteger(skillId)) {
      return { status: 'ambiguous', reason: 'missing-skill-or-cast-link', candidates: [] };
    }
    const list = castsByAttackerSkill.get(`${ownerId}:${skillId}`) ?? [];
    const startedBefore = list.filter(c => c.start.sequence < seq);
    if (startedBefore.length === 0) {
      return { status: 'ambiguous', reason: 'no-preceding-cast', candidates: [] };
    }
    if (startedBefore.length === 1) {
      return { status: 'resolved', cast: startedBefore[0] };
    }
    // Multiple casts of (ownerId, skillId) have started before this receipt; without an independent
    // verifiable cast link, whether an earlier cast's delayed window overlaps this cast cannot be distinguished.
    return { status: 'ambiguous', reason: 'multi-cast-without-native-link', candidates: startedBefore.slice(-2) };
  };

  const hitsByCast = new Map();
  const freezesByCast = new Map();
  const positionsByCast = new Map();
  const pendingByCast = new Map();
  const pendingObservations = [];

  const recordPending = ({ kind, row, attackerId, skillId, instanceId, relatedIndex, reason, candidates }) => {
    const item = {
      kind,
      sequence: row.sequence,
      sourceLine: row.sourceLine ?? null,
      axisMs: row.axisMs,
      attackerId: attackerId ?? null,
      skillId: skillId ?? null,
      instanceId: instanceId ?? null,
      relatedIndex: relatedIndex ?? null,
      reason,
      candidateBlockIds: (candidates ?? []).map(c => `log-cast-${c.start.sequence}`),
    };
    pendingObservations.push(item);
    for (const cast of candidates ?? []) {
      push(pendingByCast, cast.start.sequence, item);
    }
  };

  for (const row of damageCandidates) {
    const instId = recoveredUnitId(row.damageElement?.instanceId) ?? recoveredUnitId(row.payload?.element_uniqueId);
    const damageElementCfgId = Number.isSafeInteger(row.damageElement?.configurationId) ? row.damageElement.configurationId : null;
    const obsRefs = (row.damageElement?.evidence?.damageElementConfigId?.observations ?? [])
      .map(o => ({ line: o?.source?.line, entryIndex: o?.source?.entryIndex }))
      .filter(o => Number.isSafeInteger(o.line));
    const { rel: directRel, isExplicitString: directRelExplicit } = readExplicitRawRelated(row);
    const sameSkillPrior = Number.isSafeInteger(row.skillId)
      ? (castsByAttackerSkill.get(`${row.attackerId}:${row.skillId}`) ?? []).filter(c => c.start.sequence < row.sequence)
      : [];

    let directCast = null;
    if (directRel) {
      directCast = resolveCastByBattleRef(directRel, row.attackerId);
      if (!directCast && directRelExplicit) {
        recordPending({ kind: 'damage', row, attackerId: row.attackerId, skillId: row.skillId,
          instanceId: instId, relatedIndex: directRel, reason: 'unresolved-receipt-related-index', candidates: sameSkillPrior });
        continue;
      }
    }

    let obsElements = [];
    for (const ref of obsRefs) {
      if (ref.entryIndex != null && elementBySourceLoc.has(`${ref.line}:${ref.entryIndex}`)) {
        obsElements.push(...elementBySourceLoc.get(`${ref.line}:${ref.entryIndex}`));
      } else if (elementBySourceLine.has(ref.line)) {
        obsElements.push(...elementBySourceLine.get(ref.line));
      }
    }
    const instElements = instId ? (elementByInstanceId.get(instId) ?? []) : [];

    // Joint verification: when both evidence source line(s) and damageElement.instanceId resolve to
    // element records (or an evidence line resolves to elements with a conflicting instanceId / cfgId),
    // never keep the contradictory fallback list.
    let matchedElements = [];
    let identityConflict = null;
    if (obsElements.length && instId) {
      const narrowed = obsElements.filter(el => (el.instanceId ?? recoveredUnitId(el.payload?.uniqueId)) === instId);
      if (!narrowed.length) {
        identityConflict = { reason: 'conflicting-element-instance-and-source-line', relatedIndex: directRel ?? instId };
      } else {
        matchedElements = narrowed;
      }
    } else if (obsRefs.length && !obsElements.length && instElements.length) {
      // Evidence points to a source line absent from elements, while instanceId resolves elsewhere.
      const instAtLine = instElements.some(el => obsRefs.some(ref => ref.line === el.sourceLine &&
        (ref.entryIndex == null || ref.entryIndex === el.entryIndex)));
      if (!instAtLine) {
        identityConflict = { reason: 'conflicting-element-instance-and-source-line', relatedIndex: directRel ?? instId };
      } else {
        matchedElements = instElements;
      }
    } else if (obsElements.length) {
      matchedElements = obsElements;
    } else if (instElements.length) {
      matchedElements = instElements;
    }

    if (!identityConflict && matchedElements.length && damageElementCfgId != null) {
      const withKnownCfg = matchedElements.filter(el => Number.isSafeInteger(el.buffId));
      if (withKnownCfg.length) {
        const cfgMatched = withKnownCfg.filter(el => el.buffId === damageElementCfgId);
        if (!cfgMatched.length) {
          identityConflict = { reason: 'conflicting-element-config-id', relatedIndex: directRel ?? instId };
        } else {
          matchedElements = cfgMatched;
        }
      }
    }

    if (identityConflict) {
      recordPending({ kind: 'damage', row, attackerId: row.attackerId, skillId: row.skillId,
        instanceId: instId, relatedIndex: identityConflict.relatedIndex, reason: identityConflict.reason, candidates: sameSkillPrior });
      continue;
    }

    let elementCast = null;
    if (matchedElements.length) {
      const outcomes = matchedElements.map(el => resolveCastFromElement(el, row.attackerId));
      const explicitUnresolved = outcomes.find(o => o.status === 'unresolved-explicit' || o.status === 'cycle-detected');
      if (explicitUnresolved) {
        recordPending({ kind: 'damage', row, attackerId: row.attackerId, skillId: row.skillId,
          instanceId: instId, relatedIndex: explicitUnresolved.rel, reason: explicitUnresolved.reason, candidates: sameSkillPrior });
        continue;
      }
      const resolvedCasts = [...new Set(outcomes.filter(o => o.status === 'resolved').map(o => o.cast))];
      if (resolvedCasts.length > 1) {
        recordPending({ kind: 'damage', row, attackerId: row.attackerId, skillId: row.skillId,
          instanceId: instId, relatedIndex: null, reason: 'conflicting-element-cast-links', candidates: resolvedCasts });
        continue;
      }
      if (resolvedCasts.length === 1) {
        elementCast = resolvedCasts[0];
      } else if (matchedElements.length === 1 && Number.isSafeInteger(matchedElements[0].sequence) && Number.isSafeInteger(row.skillId)) {
        const elRow = matchedElements[0];
        const beforeEl = sameSkillPrior.filter(c => c.start.sequence < elRow.sequence);
        if (beforeEl.length === 1 && sameSkillPrior.length > 1) {
          elementCast = beforeEl[0];
        }
      }
    }

    if (directCast && elementCast && directCast !== elementCast) {
      recordPending({ kind: 'damage', row, attackerId: row.attackerId, skillId: row.skillId,
        instanceId: instId, relatedIndex: directRel, reason: 'conflicting-receipt-and-element-cast-links',
        candidates: [directCast, elementCast] });
      continue;
    }
    const verifiedCast = directCast ?? elementCast;
    if (verifiedCast) {
      push(hitsByCast, verifiedCast.start.sequence, row);
      continue;
    }

    const pos = resolvePositionalCast(row.attackerId, row.skillId, row.sequence);
    if (pos.status === 'resolved') {
      push(hitsByCast, pos.cast.start.sequence, row);
    } else if (pos.reason !== 'no-preceding-cast' && (row.type === 'damage' || pos.candidates.length)) {
      recordPending({ kind: 'damage', row, attackerId: row.attackerId, skillId: row.skillId,
        instanceId: instId, relatedIndex: directRel, reason: pos.reason, candidates: pos.candidates });
    }
  }

  for (const row of freezeCandidates) {
    const ownerId = row.attackerId ?? row.creatorId;
    const explicit = resolveCastFromElement(row, ownerId);
    if (explicit.status === 'resolved') {
      const castOwner = explicit.cast.start.attackerId;
      const freezeMap = freezeByHero.get(castOwner) ?? (ownerId ? freezeByHero.get(ownerId) : null);
      if (freezeMap?.has(row.buffId)) {
        push(freezesByCast, explicit.cast.start.sequence, { row, meta: freezeMap.get(row.buffId) });
      }
      continue;
    }
    const freezeMap = ownerId ? freezeByHero.get(ownerId) : null;
    if (!freezeMap?.has(row.buffId)) continue;
    if (explicit.status === 'unresolved-explicit' || explicit.status === 'cycle-detected') {
      const candidates = row.skillId ? (castsByAttackerSkill.get(`${ownerId}:${row.skillId}`) ?? []).filter(c => c.start.sequence < row.sequence) : [];
      recordPending({ kind: 'freeze-frame', row, attackerId: ownerId, skillId: row.skillId,
        instanceId: row.instanceId, relatedIndex: explicit.rel, reason: explicit.reason, candidates });
      continue;
    }
    const pos = resolvePositionalCast(ownerId, row.skillId, row.sequence);
    if (pos.status === 'resolved') {
      push(freezesByCast, pos.cast.start.sequence, { row, meta: freezeMap.get(row.buffId) });
    } else if (pos.reason !== 'no-preceding-cast' || pos.candidates.length) {
      recordPending({ kind: 'freeze-frame', row, attackerId: ownerId, skillId: row.skillId,
        instanceId: row.instanceId, relatedIndex: null, reason: pos.reason, candidates: pos.candidates });
    }
  }

  for (const row of positionCandidates) {
    const pos = resolvePositionalCast(row.attackerId, row.skillId, row.sequence);
    if (pos.status === 'resolved') {
      push(positionsByCast, pos.cast.start.sequence, row);
    }
  }

  return {
    summonOwners,
    pendingObservations,
    forCast(start, stop) {
      const hits = hitsByCast.get(start.sequence) ?? [];
      const freezes = freezesByCast.get(start.sequence) ?? [];
      const positions = positionsByCast.get(start.sequence) ?? [];
      const pendingReceipts = pendingByCast.get(start.sequence) ?? [];
      const gaps = [];
      if (!stop) gaps.push('missing-cast-stop');
      if (!start.skillMeta?.position && !positions.length) gaps.push('missing-caster-pose');
      if (!start.skillMeta?.lockTargetId && !hits.length) gaps.push('missing-target-contact-evidence');
      if (pendingReceipts.length) gaps.push('ambiguous-observation-attribution');
      return {
        contactHits: {
          count: hits.length,
          confirmedCount: hits.filter(h => h.type === 'damage').length,
          firstMs: hits[0]?.axisMs ?? null,
          lastMs: hits.at(-1)?.axisMs ?? null,
          targetIds: [...new Set(hits.map(h => h.targetId).filter(Boolean))],
          totalHpDamage: hits.reduce((sum, h) => sum + (h.hpDamage ?? 0), 0),
          damageElementIds: [...new Set(hits.map(h => h.damageElement?.configurationId).filter(Boolean))],
        },
        freezeFrames: {
          count: freezes.length,
          firstMs: freezes[0]?.row.axisMs ?? null,
          lastMs: freezes.at(-1)?.row.axisMs ?? null,
          elementIds: [...new Set(freezes.map(f => f.meta.elementId))],
          sourceFrozen: freezes.some(f => f.meta.freezeSource),
          targetFrozen: freezes.some(f => f.meta.freezeTarget),
          lines: freezes.slice(0, 8).map(f => f.row.sourceLine),
        },
        positions: positions.map(p => ({ sequence: p.sequence, axisMs: p.axisMs, line: p.sourceLine,
          position: p.position ?? null, angle: p.angle ?? null })),
        ...(pendingReceipts.length ? { pendingReceipts } : {}),
        evidenceStatus: hits.length && freezes.length ? 'observed-contact-and-freeze'
          : hits.length ? 'observed-contact-no-freeze'
          : freezes.length ? 'observed-freeze-no-hit'
          : pendingReceipts.length ? 'pending-disambiguation'
          : 'no-contact-or-freeze-observed',
        evidenceGaps: gaps,
      };
    },
  };
}

export function createCnRecoveredBattleAxis(log, catalog, captureId, chargingPrograms = new Map(), options = {}) {
  const heroes = log.roster.filter(unit => unit.kind === 'hero' && catalog.characters.some(hero => hero.characterId === unit.configurationId))
    .sort((a, b) => (a.slot ?? Infinity) - (b.slot ?? Infinity));
  if (!heroes.length || heroes.length > 3 || new Set(heroes.map(hero => hero.configurationId)).size !== heroes.length) {
    throw new Error('这个战报的队伍无法映射到当前工作台的三组角色轴。');
  }
  const targetByUnitId = new Map();
  for (const t of log.targets ?? []) {
    if (t?.unitId) targetByUnitId.set(t.unitId, { unitId: t.unitId, enemyId: null, name: t.name ?? null, appearanceMs: null });
  }
  for (const enemy of log.recoveredAbyss?.enemies ?? []) {
    if (enemy?.unitId) {
      const prev = targetByUnitId.get(enemy.unitId) ?? {};
      targetByUnitId.set(enemy.unitId, {
        ...prev,
        unitId: enemy.unitId,
        enemyId: enemy.enemyId ?? prev.enemyId ?? null,
        name: enemy.name ?? prev.name ?? null,
        appearanceMs: Number.isFinite(enemy.appearanceMs) ? enemy.appearanceMs : prev.appearanceMs ?? null,
      });
    }
  }
  const selectedTargetUnitId = options?.selectedTargetUnitId ?? log.recoveredAbyss?.enemies?.[0]?.unitId ?? log.targets?.[0]?.unitId ?? null;
  const selectedTarget = selectedTargetUnitId ? (targetByUnitId.get(selectedTargetUnitId) ?? { unitId: selectedTargetUnitId, enemyId: null, name: log.participants?.get(selectedTargetUnitId) ?? null, appearanceMs: null }) : null;
  const heroByUnit = new Map(heroes.map(unit => [unit.unitId, unit]));
  const pets = log.roster.filter(unit => unit.kind === 'pet');
  const petByUnit = new Map(pets.map(unit => [unit.unitId, unit]));
  const laneOwners = indexLaneOwners(heroes, pets);
  const petDeployments = {};
  const petCatalog = getCnPlanningPets(catalog.sourceSnapshotId);
  for (const hero of heroes) {
    const pet = findCapturedPet(hero, pets);
    if (pet) {
      const source = petCatalog.find(row => row.id === pet.configurationId);
      if (source && Number.isSafeInteger(pet.level) && pet.level > 0 && pet.level <= source.maxLevel) {
        petDeployments[hero.configurationId] = { petId: pet.configurationId, petLevel: pet.level, initialSp: null };
      }
    }
  }

  const actions = [];
  const casts = pairRecoveredCasts(log.events);
  const observations = indexLogCastObservations(log.events, casts, heroByUnit, chargingPrograms);
  const byBattleIndex = new Map(casts.filter(({ start }) => castIndex(start))
    .map(cast => [`${cast.start.attackerId}:${castIndex(cast.start)}`, cast]));
  const chargingReleases = new Map();
  const chargingInputs = new Map();
  for (const { start } of casts) {
    if (start.payload?.verify_info?.source_type !== 1) continue;
    const parent = byBattleIndex.get(`${start.attackerId}:${relatedIndex(start)}`);
    if (!parent?.stop || parent.start.sequence >= start.sequence || parent.stop.sequence >= start.sequence ||
        start.axisMs < parent.stop.axisMs || start.axisMs - parent.stop.axisMs > CN_CHARGING_RELEASE_GAP_MS) continue;
    const unit = heroByUnit.get(start.attackerId), hero = catalog.characters.find(row => row.characterId === unit?.configurationId);
    const heavy = hero?.actions.find(action => action.inputType === 2);
    const forms = heavy && chargingPrograms.get(unit.configurationId)?.get(parent.start.skillId);
    const matchingForms = forms?.filter(program => program.formIndex === (parent.start.payload?.skill?.index ?? 0));
    const bridge = matchingForms?.length === 1 && matchingForms[0].instructions.find(instruction => {
      const f = instruction.fields;
      return instruction.behaviorType === 'ConfigEventBridgeBehaviorData' && f.bridge?.rawValue === 4 &&
        f.baseOnInput === false && f.inputToIndex === false && f.skillId === start.skillId &&
        f.skillIndex === (start.payload?.skill?.index ?? 0) && !f.elementList?.length;
    });
    if (!bridge || chargingInputs.has(parent.start.sequence)) continue;
    const snappedPressMs = snapCnPlanningInputMs(parent.start.axisMs);
    const snappedReleaseMs = snapCnPlanningInputMs(start.axisMs);
    const durationMs = snappedReleaseMs - snappedPressMs;
    chargingReleases.set(start.sequence, {
      parentSequence: parent.start.sequence,
      parentBlockId: `log-cast-${parent.start.sequence}`,
      pressMs: parent.start.axisMs,
      snappedPressMs,
      releaseStopSequence: parent.stop.sequence,
      releaseStopMs: parent.stop.axisMs,
      releaseCastSequence: start.sequence,
      releaseCastMs: start.axisMs,
      snappedReleaseMs,
      chargeDurationMs: durationMs,
      rawDurationMs: start.axisMs - parent.start.axisMs,
      bridgeOrdinal: bridge.ordinal ?? null,
    });
    chargingInputs.set(parent.start.sequence, {
      skill: heavy,
      durationMs,
      phase: {
        status: 'paired',
        pressSequence: parent.start.sequence,
        pressMs: parent.start.axisMs,
        snappedPressMs,
        releaseStopSequence: parent.stop.sequence,
        releaseStopMs: parent.stop.axisMs,
        releaseCastSequence: start.sequence,
        releaseCastMs: start.axisMs,
        snappedReleaseMs,
        chargeDurationMs: durationMs,
        rawDurationMs: start.axisMs - parent.start.axisMs,
        releaseSkillId: start.skillId,
        bridgeOrdinal: bridge.ordinal ?? null,
      },
    });
  }
  const editable = [];
  const blocks = casts.map(({ start, stop }) => {
    const unit = heroByUnit.get(start.attackerId), pet = petByUnit.get(start.attackerId);
    const summonOwnerId = !unit && !pet ? resolveRootOwner(start.attackerId, observations.summonOwners) : null;
    const summonOwnerHero = summonOwnerId ? heroByUnit.get(summonOwnerId) : null;
    const summonOwnerPet = summonOwnerId ? petByUnit.get(summonOwnerId) : null;
    const hero = unit && catalog.characters.find(row => row.characterId === unit.configurationId);
    const nativeNormalIndex = hero?.normalChain?.normalSkillIds?.indexOf(start.skillId) ?? -1;
    const normalSegment = hero?.normalChain?.sequenceBySkill?.[start.skillId] ??
      (nativeNormalIndex < 0 ? null : nativeNormalIndex + 1);
    const entry = unit?.entrySkillId === start.skillId;
    const exit = unit?.exitSkillId === start.skillId;
    const deferred = hero?.deferredInputs?.find(item => item.skillId === start.skillId);
    const isDodge = Boolean(deferred && [101, 102].includes(deferred.slot));
    const isCountermeasure = deferred?.slot === 204;
    const chargedFrom = chargingReleases.get(start.sequence);
    const charging = chargingInputs.get(start.sequence);
    const sourceType = start.payload?.verify_info?.source_type ?? null;
    const related = relatedIndex(start);
    const parent = related ? byBattleIndex.get(`${start.attackerId}:${related}`) : null;
    const isChargingSlotSkill = Boolean(unit && !hero?.actions.some(a => a.skillId === start.skillId) &&
      chargingPrograms.get(unit.configurationId)?.chargingSkillIds?.has(start.skillId));

    let bridgeAuth = null;
    let provenanceKind = 'observed-skill';
    let skill = null;
    if (pet || summonOwnerPet) {
      provenanceKind = pet ? 'pet-cast' : 'pet-summon-cast';
    } else if (summonOwnerHero) {
      provenanceKind = 'hero-summon-cast';
    } else if (!unit) {
      provenanceKind = 'enemy-or-external-cast';
    } else if (entry || exit) {
      provenanceKind = entry ? 'entry-star-carry' : 'exit-star-carry';
    } else if (chargedFrom) {
      provenanceKind = 'charging-release';
    } else if (isDodge) {
      provenanceKind = 'player-dodge-observed';
    } else if (isCountermeasure) {
      provenanceKind = 'player-countermeasure-observed';
    } else if (sourceType != null && sourceType !== 0 && sourceType !== 1) {
      provenanceKind = sourceType === 2 ? 'element-triggered-cast'
        : sourceType === 5 ? 'system-or-ai-cast' : 'derived-system-cast';
    } else if (sourceType === 1) {
      bridgeAuth = matchPlayerInputBridge({ unit, start, parent, related, programs: chargingPrograms });
      if (charging) {
        skill = charging.skill;
        provenanceKind = 'charging-hold';
      } else if (bridgeAuth.authorized) {
        if (isChargingSlotSkill) {
          provenanceKind = 'charging-hold-interrupted-without-release';
        } else {
          skill = hero?.actions.find(item => item.skillId === start.skillId ||
            (normalSegment != null && item.skillId === hero.normalChain.entrySkillId));
          provenanceKind = skill ? (bridgeAuth.bridgeKind === 0 ? 'player-continuous-input'
            : bridgeAuth.bridgeKind === 3 ? 'player-interrupt-input' : 'player-connected-input') : 'observed-skill';
        }
      } else {
        provenanceKind = bridgeAuth.status === 'charging-release-bridge' ? 'charging-release-unpaired'
          : bridgeAuth.status === 'missing-parent-cast' ? 'unverified-connect-cast'
          : 'auto-follow-up';
      }
    } else if (charging) {
      skill = charging.skill;
      provenanceKind = 'charging-hold';
    } else if (isChargingSlotSkill) {
      provenanceKind = 'charging-hold-interrupted-without-release';
    } else {
      skill = hero?.actions.find(item => item.skillId === start.skillId ||
        (normalSegment != null && item.skillId === hero.normalChain.entrySkillId));
      provenanceKind = skill ? 'player-direct-input' : 'observed-skill';
    }

    const chargePhase = charging?.phase
      ?? (chargedFrom ? { status: 'release-cast', ...chargedFrom } : null)
      ?? (provenanceKind === 'charging-hold-interrupted-without-release' ? {
        status: stop ? 'stopped-without-release' : 'unstopped',
        pressSequence: start.sequence,
        pressMs: start.axisMs,
        snappedPressMs: snapCnPlanningInputMs(start.axisMs),
        releaseStopSequence: stop?.sequence ?? null,
        releaseStopMs: stop?.axisMs ?? null,
        releaseCastSequence: null,
        releaseCastMs: null,
        chargeDurationMs: null,
        evidenceGap: 'missing-charging-release-cast',
      } : null);

    const id = `log-cast-${start.sequence}`;
    if (skill) {
      const draft = createCnPlanningActionDraft({ id, catalog, characterId: unit.configurationId,
        skillId: skill.skillId, startMs: start.axisMs, chargeDurationMs: charging?.durationMs,
        normalInputMode: skill.actionKind === 'normal-attack' ? 'tap' : null });
      actions.push(draft);
      editable.push(start);
    }
    const lane = laneOwners.get(start.attackerId) ?? (summonOwnerId ? laneOwners.get(summonOwnerId) : null);
    const flavorName = log.skillNames.get(start.skillId) ?? skill?.name ?? '';
    const actionKind = skill?.actionKind ?? (chargedFrom ? normalSegment != null ? 'normal-attack' : 'charged-attack'
      : provenanceKind === 'charging-hold-interrupted-without-release' ? 'charged-attack'
      : (pet || summonOwnerPet) ? 'pet-response'
      : (entry || exit) ? 'star-carry'
      : isDodge ? 'dodge'
      : isCountermeasure ? 'countermeasure'
      : summonOwnerHero ? 'summon-skill'
      : provenanceKind === 'auto-follow-up' || provenanceKind === 'element-triggered-cast' ? 'auto-follow-up'
      : 'observed-skill');
    const structuredCategory = (pet || summonOwnerPet) ? '奇波轨'
      : summonOwnerHero ? '召唤物'
      : null;
    const knownSkillName = skill?.standardName ?? (chargedFrom ? normalSegment != null ? '普攻' : '重击松手'
      : provenanceKind === 'charging-hold-interrupted-without-release' ? '重击未松手中断'
      : entry ? '入场星携' : exit ? '退场星携'
      : isDodge ? '闪避' : isCountermeasure ? '受击/对策'
      : summonOwnerHero ? '召唤物施放' : flavorName || '');
    const skillLabel = createRecoveredSkillLabel({
      name: knownSkillName || undefined,
      category: structuredCategory ?? (knownSkillName ? undefined : '未命名技能'),
      skillId: start.skillId,
    });
    const name = skillLabel.name ?? `${skillLabel.category} #${start.skillId}`;
    const observationEvidence = observations.forCast(start, stop);
    if (bridgeAuth?.evidenceGap) observationEvidence.evidenceGaps.push(bridgeAuth.evidenceGap);
    if (chargePhase?.evidenceGap) observationEvidence.evidenceGaps.push(chargePhase.evidenceGap);
    const lockTargetId = start.skillMeta?.lockTargetId ?? null;
    const rawSkill = start.payload?.skill;
    const lockTargetSource = recoveredUnitId(rawSkill?.lock_id) ? 'skill.lock_id'
      : recoveredUnitId(rawSkill?.target_id) ? 'skill.target_id' : null;
    const lockedEnemy = lockTargetId ? (targetByUnitId.get(lockTargetId) ?? (log.participants?.has(lockTargetId)
      ? { unitId: lockTargetId, enemyId: null, name: log.participants.get(lockTargetId), appearanceMs: null }
      : { unitId: lockTargetId, enemyId: null, name: null, appearanceMs: null })) : null;
    const hitTargetIds = observationEvidence.contactHits.targetIds;
    const targetMatchStatus = lockTargetId && selectedTargetUnitId
      ? (lockTargetId === selectedTargetUnitId ? 'matched' : 'target-mismatch')
      : !lockTargetId && selectedTargetUnitId && hitTargetIds.length
        ? (hitTargetIds.includes(selectedTargetUnitId) ? 'matched-via-contact' : 'contact-target-mismatch')
        : 'untargeted';
    const targetMismatch = targetMatchStatus === 'target-mismatch' || targetMatchStatus === 'contact-target-mismatch';
    const jointStrikeDiagnosis = actionKind === 'joint-attack' ? (() => {
      const effectiveTargetId = lockTargetId ?? (hitTargetIds.length === 1 ? hitTargetIds[0] : null);
      const effectiveTargetInfo = effectiveTargetId ? (targetByUnitId.get(effectiveTargetId) ?? (log.participants?.has(effectiveTargetId)
        ? { unitId: effectiveTargetId, enemyId: null, name: log.participants.get(effectiveTargetId), appearanceMs: null }
        : { unitId: effectiveTargetId, enemyId: null, name: null, appearanceMs: null })) : null;
      const comboBefore = log.events.findLast(ev => ev.type === 'combo-start' && ev.sequence <= start.sequence && start.axisMs - ev.axisMs <= 3000);
      const comboTargetId = comboBefore
        ? (recoveredUnitId(comboBefore.targetId) ??
           recoveredUnitId(comboBefore.payload?.target_id) ??
           recoveredUnitId(comboBefore.payload?.lock_id) ??
           recoveredUnitId(comboBefore.payload?.unit_id))
        : null;
      const targetToughnessBefore = effectiveTargetId
        ? log.events.findLast(ev => ev.type === 'toughness' && ev.targetId === effectiveTargetId && ev.sequence <= start.sequence)
        : null;
      const selectedToughnessBefore = selectedTargetUnitId
        ? log.events.findLast(ev => ev.type === 'toughness' && ev.targetId === selectedTargetUnitId && ev.sequence <= start.sequence)
        : null;
      const hasSameTargetToughnessState = Boolean(targetToughnessBefore && typeof targetToughnessBefore.state === 'string');
      const closedByToughnessState = Boolean(
        hasSameTargetToughnessState &&
        (['breaking', 'little-breaking', 'ending', 'little-ending'].includes(targetToughnessBefore.state) ||
          (Number.isFinite(targetToughnessBefore.after) && targetToughnessBefore.after <= 0)),
      );
      const status = targetMismatch ? 'target-mismatch'
        : closedByToughnessState
          ? 'joint-strike-window-not-opened'
          : 'joint-strike-threshold-pending';
      const windowEvidenceSource = targetMismatch ? 'locked-target-mismatch'
        : closedByToughnessState ? 'same-target-toughness-closed-state'
        : hasSameTargetToughnessState ? 'same-target-toughness-none-requires-threshold-timer'
        : 'insufficient-log-threshold-evidence';
      return {
        status,
        windowEvidenceSource,
        targetMismatch,
        selectedTargetId: selectedTargetUnitId,
        selectedTargetEnemyId: selectedTarget?.enemyId ?? null,
        selectedTargetName: selectedTarget?.name ?? null,
        lockTargetId,
        effectiveTargetId,
        lockTargetEnemyId: effectiveTargetInfo?.enemyId ?? null,
        lockTargetName: effectiveTargetInfo?.name ?? null,
        comboStartObserved: Boolean(comboBefore),
        comboRequestHasTarget: Boolean(comboTargetId),
        comboStartMs: comboBefore?.axisMs ?? null,
        targetToughnessStateAtCast: targetToughnessBefore?.state ?? null,
        targetToughnessRatioAtCast: targetToughnessBefore?.toughnessMax ? targetToughnessBefore.after / targetToughnessBefore.toughnessMax : null,
        selectedToughnessRatioAtCast: selectedToughnessBefore?.toughnessMax ? selectedToughnessBefore.after / selectedToughnessBefore.toughnessMax : null,
      };
    })() : null;
    if (jointStrikeDiagnosis?.status === 'target-mismatch') observationEvidence.evidenceGaps.push('locked-target-mismatch');
    if (jointStrikeDiagnosis?.status === 'joint-strike-threshold-pending') observationEvidence.evidenceGaps.push('joint-strike-threshold-evidence-pending');
    return { id, actorId: lane?.actorId,
      type: (pet || summonOwnerPet) && lane ? 'kiboEvent' : (hero || summonOwnerHero) ? 'skill' : 'enemyEvent',
      inputSkillId: skill?.skillId ?? null, skillId: start.skillId, actionKind, icon: skill?.icon ?? null,
      startMs: start.axisMs, rawStartMs: start.axisMs, snappedStartMs: snapCnPlanningInputMs(start.axisMs),
      durationMs: stop ? stop.axisMs - start.axisMs : null,
      rawStopMs: stop?.axisMs ?? null, snappedStopMs: stop ? snapCnPlanningInputMs(stop.axisMs) : null,
      sourceLine: start.sourceLine, stopSourceLine: stop?.sourceLine ?? null,
      name: normalSegment != null ? `${name} · 第${normalSegment}段` : name, flavorName, skillLabel,
      timelineName: normalSegment != null ? `${name}${normalSegment}` : name,
      shortName: entry ? '入' : exit ? '退' : `${shortNames[actionKind] ?? name}${normalSegment ?? ''}`,
      eventSequence: start.sequence, stopSequence: stop?.sequence ?? null, timeSource: start.timeSource,
      provenance: {
        role: (pet || summonOwnerPet) ? 'pet' : (hero || summonOwnerHero) ? 'hero' : 'external',
        kind: provenanceKind,
        sourceType,
        battleIndex: castIndex(start),
        relatedIndex: related,
        sourceId: start.payload?.verify_info?.source_id ?? null,
        parentBlockId: parent ? `log-cast-${parent.start.sequence}` : null,
        parentSkillId: parent?.start.skillId ?? null,
        bridgeKind: bridgeAuth?.bridgeKind ?? (chargedFrom ? 4 : null),
        bridgeOrdinal: bridgeAuth?.ordinal ?? chargedFrom?.bridgeOrdinal ?? null,
        skillIndex: start.payload?.skill?.index ?? null,
        skillSegment: start.payload?.skill?.segment ?? null,
        lockTargetId,
        ...(lockTargetSource ? { lockTargetSource } : {}),
        ...(lockedEnemy ? { lockTarget: lockedEnemy } : {}),
        ...(selectedTargetUnitId != null || lockTargetId != null ? { targetMatchStatus } : {}),
        ownerUnitId: summonOwnerId ?? start.attackerId,
      },
      ...(jointStrikeDiagnosis ? { jointStrikeDiagnosis } : {}),
      ...(chargePhase ? { chargePhase } : {}),
      observationEvidence,
      ...(chargedFrom ? { chargeReleaseOf: `log-cast-${chargedFrom.parentSequence}` } : {}),
      editable: Boolean(skill) };
  });

  const initialUnitId = heroByUnit.has(log.initialControlId) ? log.initialControlId : editable[0]?.attackerId ?? heroes[0].unitId;
  const switches = recoverSwitchActions(log.events, editable, heroByUnit, initialUnitId);
  for (const change of switches) {
    const from = heroByUnit.get(change.fromId), to = heroByUnit.get(change.toId);
    const id = `log-switch-${change.event.sequence}`;
    actions.push(createCnPlanningSwitchDraft({ id, catalog, startMs: change.event.axisMs,
      actorCharacterId: from.configurationId, targetCharacterId: to.configurationId }));
    blocks.push({ id, editable: true, type: 'switch', actorId: actorId(from.configurationId),
      name: `切人 → ${to.name}`, startMs: change.event.axisMs, rawStartMs: change.event.axisMs,
      snappedStartMs: snapCnPlanningInputMs(change.event.axisMs),
      eventSequence: change.event.sequence, sourceLine: change.event.sourceLine,
      timeSource: change.event.timeSource, switchEvidence: change.evidence,
      provenance: { role: 'hero', kind: 'player-switch', sourceEventType: change.event.type,
        fromUnitId: change.fromId, toUnitId: change.toId },
      switchPhase: change.phase });
  }
  if (!actions.length) throw new Error('战报中的技能过程已读取，当前动作库缺少可生成的编辑动作。');

  const durationMs = Math.ceil(log.events.reduce((end, row) => Math.max(end, row.axisMs), log.battle.captureMs) / 30000) * 30000;
  const heroIds = heroes.map(hero => hero.configurationId);
  const targetLockSummary = {
    selectedTargetUnitId,
    selectedTargetEnemyId: selectedTarget?.enemyId ?? null,
    selectedTargetName: selectedTarget?.name ?? null,
    lockedTargets: [...new Set(blocks.map(b => b.provenance?.lockTargetId).filter(Boolean))].map(id =>
      targetByUnitId.get(id) ?? { unitId: id, enemyId: null, name: log.participants?.get(id) ?? null, appearanceMs: null }),
    mismatchedBlockIds: blocks.filter(b => b.provenance?.targetMatchStatus === 'target-mismatch' || b.provenance?.targetMatchStatus === 'contact-target-mismatch').map(b => b.id),
    jointStrikeDiagnoses: blocks.filter(b => b.jointStrikeDiagnosis).map(b => ({
      blockId: b.id, startMs: b.startMs, skillId: b.skillId, ...b.jointStrikeDiagnosis,
    })),
  };

  return {
    actions: actions.sort(byStart), heroIds, petDeployments,
    initialCharacterId: heroByUnit.get(initialUnitId).configurationId, durationMs: Math.max(30000, durationMs),
    replay: { captureId, name: log.battle.name || `副本 ${log.battle.dungeonId}`, dataBuild: log.source.dataBuild,
      blocks, heroIds, pauseWindows: log.pauseWindows, pauseDurationMs: log.battle.pauseDurationMs,
      editableCastCount: editable.length, readOnlyCastCount: casts.length - editable.length, switchCount: switches.length,
      pendingObservations: observations.pendingObservations,
      targetLockSummary },
  };
}

function pairRecoveredCasts(events) {
  const casts = [], pending = new Map();
  const directionsByTiming = new Map();
  for (const row of events) {
    if (!['cast-start', 'cast-stop'].includes(row.type) || !row.attackerId || !Number.isSafeInteger(row.skillId) || row.skillId <= 0) continue;
    const key = `${row.attackerId}:${row.skillId}`;
    if (row.protocolMs != null) {
      const exactKey = `${row.type}:${key}:${row.protocolMs}:${row.payload?.skill?.segment ?? ''}:${row.payload?.skill?.index ?? ''}`;
      const direction = directionsByTiming.get(exactKey);
      if (direction && direction !== row.direction) continue;
      directionsByTiming.set(exactKey, row.direction);
    }
    if (row.type === 'cast-start') {
      const cast = { start: row, stop: null };
      casts.push(cast);
      const matching = pending.get(key) ?? [];
      matching.push(cast);
      pending.set(key, matching);
    } else if (row.type === 'cast-stop') {
      const matching = pending.get(key) ?? [];
      const related = relatedIndex(row);
      const candidates = related ? matching.filter(({ start }) => castIndex(start) === related) : matching;
      if (candidates.length === 1 && row.axisMs >= candidates[0].start.axisMs) {
        candidates[0].stop = row;
        pending.set(key, matching.filter(cast => cast !== candidates[0]));
      }
    }
  }
  return casts;
}

function recoverSwitchActions(events, editable, heroByUnit, initialUnitId) {
  const requests = events.filter(row => ['switch-request', 'switch-confirm'].includes(row.type) && heroByUnit.has(row.targetId));
  const ends = events.filter(row => row.type === 'switch-end');
  const switches = [];
  if (requests.length) {
    let controlled = initialUnitId;
    for (const [index, event] of requests.entries()) {
      if (event.targetId === controlled) continue;
      const next = requests[index + 1]?.sequence ?? Infinity;
      const followedCast = editable.find(cast => cast.sequence > event.sequence && cast.sequence < next && cast.attackerId === event.targetId);
      const confirmed = event.type === 'switch-confirm' && event.attackerId === controlled;
      if (!confirmed && !followedCast) continue;
      const endEvent = ends.find(row => row.attackerId === controlled && row.sequence > event.sequence && row.sequence < next) ?? null;
      switches.push({ fromId: controlled, toId: event.targetId, event,
        evidence: confirmed ? '服务器切人广播' : '客户端切人请求与目标施放',
        phase: {
          kind: confirmed ? 'server-confirmed' : 'client-request-followed',
          requestSequence: event.sequence,
          requestMs: event.axisMs,
          snappedRequestMs: snapCnPlanningInputMs(event.axisMs),
          requestLine: event.sourceLine,
          requestPosition: event.position ?? null,
          requestAngle: event.angle ?? null,
          switchType: event.switchType ?? null,
          endSequence: endEvent?.sequence ?? null,
          endMs: endEvent?.axisMs ?? null,
          snappedEndMs: endEvent ? snapCnPlanningInputMs(endEvent.axisMs) : null,
          endLine: endEvent?.sourceLine ?? null,
          exitDurationMs: endEvent ? endEvent.axisMs - event.axisMs : null,
          nextTargetCastSequence: followedCast?.sequence ?? null,
          evidenceGap: endEvent ? null : 'missing-switch-end',
        } });
      controlled = event.targetId;
    }
    return switches;
  }

  // Older exports can contain only outgoing completion and subsequent casts.
  const usedEnds = new Set();
  let lastCast = null, controlled = initialUnitId;
  for (const cast of editable) {
    if (cast.attackerId !== controlled) {
      const back = editable.find(row => row.sequence > cast.sequence && row.attackerId === controlled)?.sequence ?? Infinity;
      const end = ends.find(row => row.attackerId === controlled && row.sequence > (lastCast?.sequence ?? 0) &&
        row.sequence < back && !usedEnds.has(row.sequence));
      if (!end) continue;
      usedEnds.add(end.sequence);
      switches.push({ fromId: controlled, toId: cast.attackerId, event: cast, evidence: '离场结束与目标施放推定',
        phase: {
          kind: 'exit-end-inferred',
          requestSequence: cast.sequence,
          requestMs: cast.axisMs,
          snappedRequestMs: snapCnPlanningInputMs(cast.axisMs),
          requestLine: cast.sourceLine,
          requestPosition: null,
          requestAngle: null,
          switchType: null,
          endSequence: end.sequence,
          endMs: end.axisMs,
          snappedEndMs: snapCnPlanningInputMs(end.axisMs),
          endLine: end.sourceLine,
          exitDurationMs: end.axisMs - cast.axisMs,
          nextTargetCastSequence: cast.sequence,
          evidenceGap: 'missing-switch-request',
        } });
      controlled = cast.attackerId;
    }
    lastCast = cast;
  }
  return switches;
}

export function projectCnRecoveredActionBlocks(actions, replay) {
  if (!replay) return actions;
  const observed = new Map(replay.blocks.filter(block => block.editable).map(block => [block.id, block]));
  const blocks = actions.map(action => {
    const block = observed.get(action.id);
    if (!block || (block.type !== 'switch' && block.inputSkillId !== action.inputSkillId)) return action;
    return { ...action, ...displayBlock(block, action.startMs), durationMs: block.durationMs ?? 0 };
  });
  for (const block of replay.blocks.filter(block => !block.editable)) {
    blocks.push({ ...displayBlock(block, block.startMs), durationMs: block.durationMs ?? 0, sourceTriggeredFragment: true });
  }
  return blocks.sort(byStart);
}

function displayBlock(block, startMs) {
  const label = block.type === 'switch' ? block.switchEvidence
    : block.durationMs == null ? '停止时刻待确认' : '记录到技能停止';
  const moved = startMs !== block.startMs;
  return { ...block, startMs, originalStartMs: block.startMs, capturedReviewId: eventId(block.eventSequence),
    sourceDurationMs: block.durationMs, displayNaturalDurationMs: null,
    shortName: block.shortName ?? '切', timelineName: block.timelineName ?? '切人',
    timing: { source: 'captured-combat', status: 'observed' },
    completion: { status: 'unverified', label },
    note: moved ? '已移动 · 使用原记录时长参考' : '实战记录 · 过程详情可查看包来源',
  };
}

export function projectCnRecoveredBattleReview(log, replay) {
  const details = {}, hits = [];
  const laneOwners = indexLaneOwners(log.roster.filter(row => row.kind === 'hero' && replay.heroIds.includes(row.configurationId)),
    log.roster.filter(row => row.kind === 'pet'));
  const castActions = new Map(replay.blocks.filter(block => block.editable).flatMap(block => [
    [block.eventSequence, block.id], ...(block.stopSequence != null ? [[block.stopSequence, block.id]] : []),
  ]));
  const detailByLine = new Map();
  for (const row of log.events) {
    const id = eventId(row.sequence);
    const kind = row.type === 'damage' || row.type === 'unconfirmed-damage' ? 'hit' : row.type === 'buff' ? 'buff' : 'process';
    const lane = laneOwners.get(row.type === 'buff' ? row.targetId : row.attackerId) ?? laneOwners.get(row.targetId);
    details[id] = { id, kind, title: cnRecoveredEventNames[row.type], timeMs: row.axisMs,
      sourceActionId: castActions.get(row.sequence), capturedEvent: row, participants: log.participants };
    if (row.type === 'pause') detailByLine.set(row.sourceLine, id);
    if (!['cast-start', 'cast-stop', 'pause'].includes(row.type)) hits.push({ id, timeMs: row.axisMs, kind, ...lane });
  }
  return { captured: true, details, hits, effectIntervals: [], cooldownWindows: [], cooldownUnavailable: [],
    enemy: { id: 'captured-enemies', name: '实战目标' },
    runtimeStateCurves: { enemy: { stateMetrics: {}, points: [] },
      resources: { curvesByActor: [], curvesByActorHp: [], curvesByKibo: [] } },
    pauseWindows: replay.pauseWindows.map(window => ({ ...window,
      reviewIds: [detailByLine.get(window.startLine), detailByLine.get(window.endLine)].filter(Boolean) })),
  };
}
