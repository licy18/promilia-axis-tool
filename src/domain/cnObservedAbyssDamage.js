import { bindCnObservedElementLevel, getCnObservedElement, getCnObservedFormula } from './cnObservedBattleProperties';
import { recoveredUnitId as unitId } from './cnRecoveredBattleEvents';
import { createCnCharacterPlanningInput } from './cnCharacterPlanning';
import { createCnPlanningActionDraft, resolveCnPlanningSource } from './cnPlanningDraft';
import { CN_PLANNING_INPUT_STEP_MS } from './cnPlanningTimeline';

const MAX_VALID_LAYER = 0x7fffffff;

function readVerifyRelatedIndex(value) {
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) return value;
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function readBuffProvenance(row) {
  const buff = row.payload?.buff;
  const verify = row.payload?.verify_info;
  const fromType = buff?.from_type;
  const fromParams = buff?.from_params;
  const skillIndex = buff?.skill_index;
  const verifySourceId = verify?.source_id;
  const verifySourceType = verify?.source_type;
  const sourceBehaviorId = buff?.source_behavior_id;
  return {
    hasSkillSource: Number.isSafeInteger(fromType) && fromType > 0 &&
      Number.isSafeInteger(fromParams) && fromParams > 0 &&
      Number.isSafeInteger(skillIndex) && skillIndex >= 0,
    fromType,
    fromParams,
    skillIndex,
    verifySourceId: Number.isSafeInteger(verifySourceId) && verifySourceId > 0 ? verifySourceId : null,
    verifySourceType: Number.isSafeInteger(verifySourceType) ? verifySourceType : null,
    verifyBattleIndex: unitId(verify?.battle_index),
    verifyRelatedIndex: readVerifyRelatedIndex(verify?.related_index),
    sourceBehaviorId: Number.isSafeInteger(sourceBehaviorId) && sourceBehaviorId > 0 ? sourceBehaviorId : null,
    parentUniqueId: unitId(row.payload?.parentUniqueId),
  };
}

function matchesDirectConsumeChild(win, row, child) {
  if (!win || win.ambiguousWindow || !win.provenance.hasSkillSource || win.provenance.verifySourceId == null) return false;
  if (!child.hasSkillSource || child.verifySourceId == null) return false;
  if (win.provenance.verifySourceType != null && win.provenance.verifySourceType !== 2) return false;
  if (child.verifySourceType != null && child.verifySourceType !== 2) return false;
  if (!Number.isSafeInteger(row.sourceLine) || !Number.isSafeInteger(win.openLine) || row.sourceLine < win.openLine) return false;
  if (child.fromType !== win.provenance.fromType ||
      child.fromParams !== win.provenance.fromParams ||
      child.skillIndex !== win.provenance.skillIndex) return false;
  if (child.verifySourceId !== win.provenance.verifySourceId) return false;
  if (win.provenance.sourceBehaviorId != null && child.sourceBehaviorId != null &&
      child.sourceBehaviorId !== win.provenance.sourceBehaviorId) return false;
  if (win.provenance.verifyRelatedIndex != null && child.verifyRelatedIndex != null) {
    const bothExpanded = typeof win.provenance.verifyRelatedIndex === 'string' && typeof child.verifyRelatedIndex === 'string';
    if ((bothExpanded || row.sourceLine === win.openLine) && child.verifyRelatedIndex !== win.provenance.verifyRelatedIndex) return false;
  }
  if (win.provenance.parentUniqueId != null && child.parentUniqueId != null &&
      child.parentUniqueId !== win.provenance.parentUniqueId) return false;
  return true;
}

function matchesConsumeProvenance(win, row, activeWrappers, activeConsumeWindows) {
  if (!win || win.ambiguousWindow || !win.provenance.hasSkillSource || win.provenance.verifySourceId == null) return false;
  if (!Number.isSafeInteger(row.sourceLine) || !Number.isSafeInteger(win.openLine) || row.sourceLine < win.openLine) return false;
  const hit = readBuffProvenance(row);
  // BaseElement.CreateRelatedVerifyInfo / ConsumePackElement.InjectElement always stamp
  // verify_info.source_id with the parent elementId; missing verify_info on either side
  // is insufficient provenance and must not bind by skill triple alone.
  if (!hit.hasSkillSource || hit.verifySourceId == null) return false;
  if (win.provenance.verifySourceType != null && win.provenance.verifySourceType !== 2) return false;
  if (hit.verifySourceType != null && hit.verifySourceType !== 2) return false;
  if (hit.fromType !== win.provenance.fromType ||
      hit.fromParams !== win.provenance.fromParams ||
      hit.skillIndex !== win.provenance.skillIndex) return false;
  if (hit.verifySourceId === win.provenance.verifySourceId) {
    return matchesDirectConsumeChild(win, row, hit);
  }
  // One-hop wrapper chain (ConsumePackElement -> 799/999 -> 796/996/997): require an alive
  // wrapper instance owned by this 407 window on the same target without unresolved instance conflicts.
  const aliveOnTarget = [];
  for (const wrapper of activeWrappers.values()) {
    if (wrapper.targetId === row.targetId && wrapper.cfgId === hit.verifySourceId && wrapper.sourceLine <= row.sourceLine) {
      aliveOnTarget.push(wrapper);
    }
  }
  if (!aliveOnTarget.length) return false;
  const hasParentUniqueId = hit.parentUniqueId != null;
  const hasExpandedRelatedIndex = typeof hit.verifyRelatedIndex === 'string';
  if (hasParentUniqueId || hasExpandedRelatedIndex) {
    // Jointly validate every explicit comparable parent identity present on the leaf:
    // never let parentUniqueId short-circuit past a contradicting expanded related_index
    // (or vice versa). Compact numeric related_index is packet-local and not compared to
    // expanded battle_index strings.
    let candidates = aliveOnTarget;
    if (hasParentUniqueId) {
      candidates = candidates.filter(wrapper => wrapper.instanceId === hit.parentUniqueId);
      if (candidates.length !== 1) return false;
    }
    if (hasExpandedRelatedIndex) {
      candidates = candidates.filter(wrapper => wrapper.provenance.verifyBattleIndex === hit.verifyRelatedIndex);
      if (candidates.length !== 1) return false;
    }
    return candidates[0].ownerWinInstanceId === win.instanceId;
  }
  const ownWrappers = aliveOnTarget.filter(wrapper => wrapper.ownerWinInstanceId === win.instanceId);
  if (!ownWrappers.length) return false;
  const foreignWrappers = aliveOnTarget.filter(wrapper => wrapper.ownerWinInstanceId !== win.instanceId);
  if (ownWrappers.length === 1 && !foreignWrappers.length) return true;
  const sameLineOwn = ownWrappers.filter(wrapper => wrapper.sourceLine === row.sourceLine);
  if (sameLineOwn.length !== 1) return false;
  // Allow disambiguation only when every other alive wrapper on (target, cfgId) came from an
  // earlier packet whose owning 407 window already closed before this packet.
  return foreignWrappers.every(wrapper =>
    wrapper.ownerWinInstanceId != null &&
    !activeConsumeWindows.has(wrapper.ownerWinInstanceId) &&
    wrapper.sourceLine < row.sourceLine);
}

function readContactOrigins(log, targetId, { heroUnitIds = new Set(), companionUnitIds = new Set(), enemyUnitIds = new Set() } = {}) {
  const occurrences = new Map();
  const instances = new Map();
  const activeConsumeWindows = new Map();
  const activeWindowByConsumer = new Map();
  const activeWrappers = new Map();
  const recordConsumption = (row, prev, delta) => {
    if (!activeConsumeWindows.size || !Number.isSafeInteger(prev.cfgId) || delta <= 0) return;
    if (enemyUnitIds.has(row.targetId) || companionUnitIds.has(row.targetId)) return;
    // ConsumePackElement.DoConsume executes ImmuneElement(407) synchronously inside the
    // same element_info batch before DoInject emits damage elements. Ignore drops from
    // later packets or after damage injection has begun.
    const candidates = [...activeConsumeWindows.values()].filter(win =>
      win.openLine === row.sourceLine && !win.hasInjectedDamage);
    if (!candidates.length) return;
    if (candidates.length > 1) {
      for (const win of candidates) win.ambiguousWindow = true;
      return;
    }
    const [win] = candidates;
    let entry = win.dropsByCfg.get(prev.cfgId);
    if (!entry) {
      entry = { consumerDrops: [], partyDropsByTarget: new Map(), conflict: false };
      win.dropsByCfg.set(prev.cfgId, entry);
    }
    if (row.targetId === win.consumerUnitId) {
      entry.consumerDrops.push({ instanceId: row.instanceId, delta });
      if (entry.consumerDrops.length > 1) entry.conflict = true;
    } else {
      let targetDrops = entry.partyDropsByTarget.get(row.targetId);
      if (!targetDrops) { targetDrops = []; entry.partyDropsByTarget.set(row.targetId, targetDrops); }
      targetDrops.push({ instanceId: row.instanceId, delta });
      if (targetDrops.length > 1) entry.conflict = true;
    }
    if (entry.consumerDrops.length === 1) {
      const expected = entry.consumerDrops[0].delta;
      for (const targetDrops of entry.partyDropsByTarget.values()) {
        if (targetDrops.length !== 1 || targetDrops[0].delta !== expected) entry.conflict = true;
      }
    }
  };
  const snapshotLayers = sourceUnitId => {
    const totals = {};
    if (!sourceUnitId) return totals;
    for (const inst of instances.values()) {
      if (inst.targetId !== sourceUnitId || inst.layer <= 0) continue;
      totals[inst.cfgId] = (totals[inst.cfgId] ?? 0) + inst.layer;
    }
    return totals;
  };
  const snapshotConsumes = (sourceUnitId, row) => {
    const win = sourceUnitId ? activeWindowByConsumer.get(sourceUnitId) : null;
    if (!matchesConsumeProvenance(win, row, activeWrappers, activeConsumeWindows)) return {};
    const counts = {};
    for (const [cfgId, entry] of win.dropsByCfg) {
      if (entry.conflict || entry.consumerDrops.length !== 1) {
        counts[cfgId] = null;
        continue;
      }
      const delta = entry.consumerDrops[0].delta;
      let consistent = true;
      for (const targetDrops of entry.partyDropsByTarget.values()) {
        if (targetDrops.length !== 1 || targetDrops[0].delta !== delta) { consistent = false; break; }
      }
      counts[cfgId] = consistent ? delta : null;
    }
    return counts;
  };
  const closeConsumeWindow = win => {
    if (!win) return;
    activeConsumeWindows.delete(win.instanceId);
    if (win.consumerUnitId && activeWindowByConsumer.get(win.consumerUnitId) === win) {
      activeWindowByConsumer.delete(win.consumerUnitId);
    }
  };

  for (const row of log.events) {
    if ((row.type === 'cast-start' || row.type === 'cast-stop') && row.attackerId) {
      const openWin = activeWindowByConsumer.get(row.attackerId);
      if (openWin && (row.type === 'cast-start' || row.skillId === openWin.provenance.fromParams)) {
        closeConsumeWindow(openWin);
      }
      continue;
    }
    if (row.type !== 'buff' || !row.instanceId) continue;
    const op = row.payload.op, buff = row.payload.buff;
    const instKey = `${row.targetId}:${row.instanceId}`;
    if (op === 1 && row.buffId !== 407 && Number.isSafeInteger(row.buffId)) {
      // Track alive potential wrapper instances on targets (e.g. 799/999) with their owning
      // 407 window so 1-hop damage leaves verify parent-instance lifecycle and reject conflicts.
      const prov = readBuffProvenance(row);
      const attackerUnitId = unitId(buff?.attacker_id) ?? unitId(buff?.source_id);
      const openWin = attackerUnitId ? activeWindowByConsumer.get(attackerUnitId) : null;
      const derivedFromOpenWin = Boolean(openWin && matchesDirectConsumeChild(openWin, row, prov));
      if (derivedFromOpenWin && enemyUnitIds.has(row.targetId)) {
        openWin.hasInjectedDamage = true;
      }
      activeWrappers.set(row.instanceId, {
        instanceId: row.instanceId,
        targetId: row.targetId,
        cfgId: row.buffId,
        sourceLine: row.sourceLine,
        provenance: prov,
        ownerWinInstanceId: derivedFromOpenWin ? openWin.instanceId : null,
      });
    }
    if (op === 1 && row.targetId === targetId) {
      const key = `${row.instanceId}:${row.sourceLine}`;
      if (occurrences.has(key)) occurrences.set(key, null);
      else {
        const sourceUnitId = unitId(buff?.source_id);
        if (sourceUnitId) {
          const openWin = activeWindowByConsumer.get(sourceUnitId);
          if (openWin && matchesConsumeProvenance(openWin, row, activeWrappers, activeConsumeWindows)) {
            openWin.hasInjectedDamage = true;
          }
        }
        occurrences.set(key, {
          event: row, sourceUnitId,
          ...(sourceUnitId ? {
            sourceElementLayers: snapshotLayers(sourceUnitId),
            sourceConsumePackCounts: snapshotConsumes(sourceUnitId, row),
          } : {}),
        });
      }
    }
    if (op === 1 || op === 10 || op === 11) {
      if (op === 1 && row.buffId === 407) {
        const attackerUnitId = unitId(buff?.attacker_id);
        const sourceUnitId = unitId(buff?.source_id);
        const consumerUnitId = attackerUnitId ?? sourceUnitId;
        const provenance = readBuffProvenance(row);
        const win = {
          instanceId: row.instanceId,
          consumerUnitId,
          openLine: row.sourceLine,
          openAxisMs: row.axisMs,
          provenance,
          hasInjectedDamage: false,
          ambiguousWindow: !consumerUnitId || !provenance.hasSkillSource ||
            (row.targetId != null && row.targetId !== consumerUnitId) ||
            (attackerUnitId != null && sourceUnitId != null && attackerUnitId !== sourceUnitId) ||
            (heroUnitIds.size > 0 && !heroUnitIds.has(consumerUnitId)),
          dropsByCfg: new Map(),
        };
        for (const other of activeConsumeWindows.values()) {
          if (other.openLine === row.sourceLine || other.consumerUnitId === consumerUnitId) {
            other.ambiguousWindow = true;
            win.ambiguousWindow = true;
          }
        }
        activeConsumeWindows.set(row.instanceId, win);
        if (consumerUnitId) activeWindowByConsumer.set(consumerUnitId, win);
      }
      const layer = buff?.layer;
      if (Number.isSafeInteger(row.buffId) && Number.isSafeInteger(layer) && layer >= 0 && layer <= MAX_VALID_LAYER) {
        instances.set(instKey, { targetId: row.targetId, cfgId: row.buffId, layer });
      }
      continue;
    }
    if (op === 3) {
      const prev = instances.get(instKey), layer = buff?.layer;
      if (prev && Number.isSafeInteger(layer) && layer >= 0 && layer <= MAX_VALID_LAYER) {
        if (layer < prev.layer) recordConsumption(row, prev, prev.layer - layer);
        if (layer > 0) prev.layer = layer;
        else instances.delete(instKey);
      }
      continue;
    }
    if (op === 2 || op === 12) {
      const prev = instances.get(instKey);
      const closingWin = activeConsumeWindows.get(row.instanceId);
      if (closingWin) {
        closeConsumeWindow(closingWin);
      } else if (prev && prev.layer > 0) {
        recordConsumption(row, prev, prev.layer);
      }
      activeWrappers.delete(row.instanceId);
      instances.delete(instKey);
    }
  }
  return occurrences;
}

function reconcilePostDefeatBatch(contacts, defeatBatch) {
  if (!defeatBatch || defeatBatch.ambiguous || defeatBatch.preDefeatHp <= 0) return;
  const batch = contacts.slice(defeatBatch.startContactIndex);
  if (!batch.length) return;
  let seenZero = false, prevDmgIncId = defeatBatch.lastPreDefeatDmgIncId ?? -Infinity, positiveCount = 0, totalDeducted = 0;
  for (const contact of batch) {
    if (contact.hpLocked || !Number.isSafeInteger(contact.hpDamage) || contact.hpDamage < 0) return;
    if (!Number.isSafeInteger(contact.dmgIncId) || contact.dmgIncId <= prevDmgIncId) return;
    prevDmgIncId = contact.dmgIncId;
    if (contact.hpDamage > 0) {
      if (seenZero) return;
      positiveCount++;
      totalDeducted += contact.hpDamage;
    } else {
      seenZero = true;
      if (contact.hpAfterReceipt !== 0) return;
    }
  }
  if (!positiveCount) return;
  const positiveHits = batch.slice(0, positiveCount);
  const lastPositive = positiveHits.at(-1);
  if (lastPositive.hpAfterReceipt !== 0 || defeatBatch.preDefeatHp !== totalDeducted) return;
  let runningHp = defeatBatch.preDefeatHp, prevSameLineEntry = -Infinity;
  for (const contact of positiveHits) {
    const after = runningHp - contact.hpDamage;
    if (contact.hpAfterReceipt === 0) {
      // Intermediate positive hits reporting cur_hp=0 are only uniquely attributable
      // when they share the exact batched hurt_info packet with the killing hit.
      if (after > 0) {
        if (contact.sourceLine !== lastPositive.sourceLine) return;
        if (!Number.isSafeInteger(contact.entryIndex) || contact.entryIndex <= prevSameLineEntry) return;
        prevSameLineEntry = contact.entryIndex;
      } else if (contact.sourceLine === lastPositive.sourceLine && prevSameLineEntry !== -Infinity) {
        if (!Number.isSafeInteger(contact.entryIndex) || contact.entryIndex <= prevSameLineEntry) return;
      }
    } else if (contact.hpAfterReceipt !== after) {
      return;
    }
    runningHp = after;
  }
  if (runningHp !== 0) return;
  runningHp = defeatBatch.preDefeatHp;
  for (const contact of positiveHits) {
    contact.hpBefore = runningHp;
    runningHp -= contact.hpDamage;
  }
}

function readHpDamageBatch(events, startIndex) {
  const first = events[startIndex];
  if (first?.type !== 'damage') return [];
  let end = startIndex + 1;
  while (events[end]?.type === 'damage' && events[end].sourceLine === first.sourceLine) end++;
  return events.slice(startIndex, end);
}

const damageIncId = event => Number.isSafeInteger(event?.payload?.dmg_inc_id) ? event.payload.dmg_inc_id : null;

function readBatchDeduction(batch) {
  let hpDamage = 0, previousEntryIndex = -1;
  for (const event of batch) {
    if (event.hpLocked || !Number.isSafeInteger(event.hpDamage) || event.hpDamage < 0 ||
        !Number.isSafeInteger(event.entryIndex) || event.entryIndex <= previousEntryIndex) return null;
    previousEntryIndex = event.entryIndex;
    hpDamage += event.hpDamage;
  }
  return batch.length ? hpDamage : null;
}

function bindHpDamageBatch(batch, before, after) {
  const hpBefore = new Map();
  for (const row of batch) {
    hpBefore.set(row, before);
    if (before != null) before -= row.hpDamage;
  }
  return { hpBefore, last: batch.at(-1), newHpAfterTail: after };
}

function assessEarlyHpBar(events, index, currentHp, previousDamage) {
  const event = events[index];
  const phase = event.type === 'hp-bar' ? event : null;
  const syncIndex = phase ? index + 1 : index;
  const sync = events[syncIndex]?.type === 'hp-state' ? events[syncIndex] : null;
  const newHp = sync ? sync.hpAfter : phase?.maxHp;
  if (!(newHp > 0) || (!phase && !(currentHp > 0 && newHp > currentHp))) return null;
  let tailIndex = sync ? syncIndex + 1 : syncIndex;
  while (events[tailIndex]?.type === 'hp-state' && events[tailIndex].hpAfter === newHp) tailIndex++;
  const tail = readHpDamageBatch(events, tailIndex);
  if (!tail.length) return null;
  const tailDeduction = readBatchDeduction(tail);
  const adjacentPhase = Number.isSafeInteger(phase?.fromIndex) && phase.toIndex === phase.fromIndex + 1;
  if (tailDeduction != null && tailDeduction <= newHp && tail.every(row => row.hpAfter === newHp - tailDeduction)) {
    // Without an HP sync, positive deductions and the shared receipt must establish
    // the first packet's starting HP independently of the old bar.
    if (!sync && adjacentPhase && tailDeduction > 0 && Number.isSafeInteger(tail[0].sourceLine) &&
        tail.every((row, offset) => damageIncId(row) != null &&
          (offset === 0 || damageIncId(row) > damageIncId(tail[offset - 1])))) {
      return bindHpDamageBatch(tail, newHp, newHp - tailDeduction);
    }
    return null;
  }
  if (!(currentHp > 0)) return null;

  const matchesNewFullReceipt = tail.every(row => row.hpAfter === newHp);
  // With one receipt missing, a positive batch reporting unchanged HP is evidence
  // of ambiguity. An ordinary heal or repeated sync alone does not identify a new bar.
  if ((!phase || !sync) && !(matchesNewFullReceipt && tail.some(row => row.hpDamage > 0))) return null;

  const next = readHpDamageBatch(events, tailIndex + tail.length);
  const nextDeduction = readBatchDeduction(next);
  const nextProvesNewBar = nextDeduction > 0 && nextDeduction <= newHp &&
    next.every(row => row.hpAfter === newHp - nextDeduction);
  const lastOldId = damageIncId(previousDamage);
  const proved = adjacentPhase && sync && phase.maxHp === newHp &&
    previousDamage?.hpAfter === currentHp && !previousDamage.hpLocked && lastOldId != null &&
    tailDeduction === currentHp && matchesNewFullReceipt && tail.every(row => row.hpDamage > 0) &&
    nextProvesNewBar && [...tail, ...next].every((row, offset) => damageIncId(row) === lastOldId + offset + 1);
  return bindHpDamageBatch(tail, proved ? currentHp : null, matchesNewFullReceipt && nextProvesNewBar ? newHp : null);
}

export function selectCnObservedAbyssContacts(round, target) {
  const heroes = new Map(round.combatants.map(hero => [hero.unitId, hero]));
  const companions = new Map((round.companions ?? []).map((pet, index) => [pet.unitId, index]));
  const origins = readContactOrigins(round.log, target.unitId, {
    heroUnitIds: new Set(heroes.keys()),
    companionUnitIds: new Set(companions.keys()),
    enemyUnitIds: new Set((round.enemies ?? [target]).map(enemy => enemy.unitId)),
  });
  let hp = target.maxHp, breakState = target.native?.break_info?.weak_state === 0 ? 'none' : null;
  let defeatBatch = null, lastDmgIncId = null, previousDamage = null, earlyBar = null;
  const contacts = [];
  const events = round.log.events.filter(event => event.targetId === target.unitId &&
    (['damage', 'toughness', 'hp-bar'].includes(event.type) ||
      (event.type === 'hp-state' || event.type === 'defeat') && Number.isSafeInteger(event.hpAfter)));
  const hpEvents = events.filter(event => event.type !== 'toughness');
  let hpIndex = -1;
  for (const event of events) {
    if (event.type === 'toughness') {
      breakState = event.state;
      continue;
    }
    hpIndex++;
    if (event.type === 'hp-bar') {
      earlyBar = assessEarlyHpBar(hpEvents, hpIndex, hp, previousDamage);
      if (hpEvents[hpIndex + 1]?.type !== 'hp-state') {
        reconcilePostDefeatBatch(contacts, defeatBatch);
        defeatBatch = null;
        hp = null;
      }
    }
    if (event.type === 'defeat' && Number.isSafeInteger(event.hpAfter)) {
      if (event.hpAfter === 0 && hp > 0 && !defeatBatch) {
        defeatBatch = { preDefeatHp: hp, startContactIndex: contacts.length, lastPreDefeatDmgIncId: lastDmgIncId, ambiguous: false };
      } else if (defeatBatch) {
        // Duplicate defeat without an intervening non-zero hp-state makes the death batch ambiguous;
        // do not reconcile the prior prefix — leave all contacts in this window at hpBefore=0.
        defeatBatch.ambiguous = true;
      }
      hp = event.hpAfter;
    } else if (event.type === 'hp-state' && Number.isSafeInteger(event.hpAfter)) {
      if (defeatBatch && event.hpAfter > 0) {
        reconcilePostDefeatBatch(contacts, defeatBatch);
        defeatBatch = null;
      }
      if (!earlyBar && hpEvents[hpIndex - 1]?.type !== 'hp-bar') {
        earlyBar = assessEarlyHpBar(hpEvents, hpIndex, hp, previousDamage);
      }
      hp = event.hpAfter;
    }
    if (event.type !== 'damage') continue;
    const { damageElement: element } = event;
    const evidence = element?.evidence?.damageElementConfigId?.observations ?? [];
    const originEntry = evidence.length === 1 ? origins.get(`${element.instanceId}:${evidence[0].source.line}`) : null;
    const origin = originEntry?.event ?? null;
    const actor = heroes.get(event.attackerId);
    const petIndex = companions.get(event.attackerId);
    const directOwner = actor ? actor.configurationId : null;
    const sourceUnitId = originEntry?.sourceUnitId ?? null;
    const sourceHero = sourceUnitId ? heroes.get(sourceUnitId) : null;
    const sourcePetIndex = sourceUnitId ? companions.get(sourceUnitId) : null;
    const dmgIncId = damageIncId(event);
    if (!defeatBatch && dmgIncId != null) lastDmgIncId = dmgIncId;
    contacts.push({
      id: `recorded-hurt:${event.sourceLine}:${event.entryIndex}`, sourceLine: event.sourceLine,
      entryIndex: event.entryIndex, timeMs: origin?.axisMs ?? event.axisMs, sequence: origin?.sequence ?? event.sequence,
      hitOriginLine: origin?.sourceLine, actorCharacterId: directOwner, companionIndex: petIndex,
      sourceKind: actor ? 'hero' : petIndex != null ? 'companion' : 'unmapped-entity',
      ...(sourceUnitId ? {
        sourceActorCharacterId: sourceHero ? sourceHero.configurationId : null,
        sourceCompanionIndex: sourcePetIndex ?? undefined,
        sourceEntityKind: sourceHero ? 'hero' : sourcePetIndex != null ? 'companion' : 'unmapped-entity',
      } : {}),
      ...(originEntry?.sourceElementLayers ? { sourceElementLayers: originEntry.sourceElementLayers } : {}),
      ...(originEntry?.sourceConsumePackCounts ? { sourceConsumePackCounts: originEntry.sourceConsumePackCounts } : {}),
      skillId: event.skillId, elementId: element?.configurationId, criticalRollRaw: element?.criticalRollRaw,
      dmgIncId,
      hpBefore: earlyBar?.hpBefore.has(event) ? earlyBar.hpBefore.get(event) : hp,
      hpAfterReceipt: event.hpAfter, hpLocked: event.hpLocked, breakState,
      nativeInBreak: typeof event.payload.is_break === 'boolean' ? event.payload.is_break : null,
      hpDamage: event.hpDamage, realDamage: Number.isSafeInteger(event.payload.real_damage)
        ? -event.payload.real_damage : null,
    });
    previousDamage = event;
    if (earlyBar?.last === event) {
      hp = earlyBar.newHpAfterTail;
      earlyBar = null;
    } else if (!earlyBar?.hpBefore.has(event) && hp != null) {
      hp = Math.max(0, hp - event.hpDamage);
    }
  }
  reconcilePostDefeatBatch(contacts, defeatBatch);
  return contacts;
}

function buildSourceElementCatalog(sources) {
  const elements = new Map();
  const formulas = new Map();
  const overrides = new Map();
  const skillParents = new Map();
  for (const source of sources ?? []) {
    for (const object of source?.objects ?? []) {
      const id = object?.data?.fields?.elementConfigId;
      if (String(object?.source?.localId) === '0' && Number.isSafeInteger(id) && !elements.has(id)) {
        elements.set(id, object);
      }
    }
    for (const formula of source?.formulas ?? []) {
      if (Number.isSafeInteger(formula?.id) && !formulas.has(formula.id)) formulas.set(formula.id, formula);
    }
    for (const row of source?.sourceTables?.skillsub_ele_value ?? []) {
      const key = `${row.elementId}:${row.skillId}`;
      let list = overrides.get(key);
      if (!list) { list = []; overrides.set(key, list); }
      if (!list.some(item => item.id === row.id)) list.push(row);
    }
    for (const skill of source?.sourceTables?.skill ?? []) {
      if (Number.isSafeInteger(skill?.id) && Number.isSafeInteger(skill.parentSkill) && !skillParents.has(skill.id)) {
        skillParents.set(skill.id, skill.parentSkill);
      }
    }
  }
  return { elements, formulas, overrides, skillParents };
}

function prepareRecordedDamagePacket(contact, actor, sourceActor, target, sourceCatalog = null) {
  if (!actor) return { reason: contact.sourceKind === 'companion' ? '奇波来源需同版奇波面板' : '攻击者尚未映射到实战角色' };
  if (contact.hpLocked) return { reason: '生命锁定缺少精确结算条件' };
  if (contact.hitOriginLine == null) return { reason: '缺少唯一的伤害元素实例来源' };
  if ((contact.nativeInBreak == null && !contact.breakState) || contact.hpBefore <= 0)
    return { reason: '扣血前的生命或破韧状态未闭合' };
  const native = getCnObservedElement(contact.elementId) ?? sourceCatalog?.elements.get(contact.elementId);
  const field = native?.data.fields;
  const damageSourceType = field?.damageSourceType?.rawValue;
  if (native?.source.type !== 'ConfigTDamageElementParams' || ![0, 2].includes(damageSourceType))
    return { reason: '该伤害元素依赖额外来源或未读到独立伤害叶' };
  const type = field.damageType.rawValue;
  const mode = type === 6 ? 'real' : type === 10 ? 'overlimit' : [1, 2, 3, 4].includes(type) ? 'normal' : null;
  if (!mode || field.snapshot || field.minimunHpValue !== 0) return { reason: '伤害类型、快照或最低生命规则未闭合' };
  if (mode !== 'real' && (!Number.isSafeInteger(contact.criticalRollRaw) ||
    contact.criticalRollRaw < 0 || contact.criticalRollRaw >= 10000)) return { reason: '缺少命中暴击随机回执' };
  const program = getCnObservedFormula(field.formulaParams.fields.function_2) ??
    sourceCatalog?.formulas.get(field.formulaParams.fields.function_2);
  const needsSourceEntity = damageSourceType === 2 || program?.formula.some(item => item.elementType === 1 && item.targetType === 3);
  if (needsSourceEntity && !sourceActor) return { reason: '伤害来源实体尚未映射到已记录面板' };
  const resolvedSource = sourceActor ?? actor;
  const unsupported = program?.formula.some(item => item.elementType === 1 && (
    item.isFilter !== 0 || item.prefix !== 1 || !(
      item.customInt === 0 && (
        item.targetType === 1 && [1, 3].includes(item.typeInt) ||
        item.targetType === 2 && [5, -2].includes(item.typeInt) ||
        item.targetType === 3 && ([1, 3].includes(item.typeInt) ||
          item.typeInt === -19 && Number.isSafeInteger(resolvedSource.recordedHeroGrade))
      ) ||
      item.targetType === 3 && Number.isSafeInteger(item.customInt) && item.customInt < 0 && [-1, -15].includes(item.typeInt)
    )
  ));
  if (!program || unsupported) return { reason: '伤害公式依赖尚未复原的属性或元素状态' };
  let bound;
  try { bound = bindCnObservedElementLevel(native, contact.skillId, actor.recordedSkillLevels, sourceCatalog); }
  catch (error) { return { reason: error.message }; }
  const formulaParameters = bound.element.data.fields.formulaParams.fields.formulaParamValues;
  let recordedElementLayers = null, recordedConsumePackCounts = null;
  for (const item of program.formula) {
    if (item.elementType !== 1 || item.targetType !== 3 || !Number.isSafeInteger(item.customInt) || item.customInt >= 0) continue;
    const elementId = formulaParameters[-item.customInt];
    if (!Number.isSafeInteger(elementId) || elementId <= 0) return { reason: '伤害公式元素参数无效' };
    if (item.typeInt === -1) {
      const layer = contact.sourceElementLayers?.[elementId];
      if (!Number.isSafeInteger(layer) || layer <= 0) return { reason: '伤害公式缺少唯一的元素层数上下文' };
      recordedElementLayers ??= {};
      recordedElementLayers[elementId] = layer;
    } else if (item.typeInt === -15) {
      const count = contact.sourceConsumePackCounts?.[elementId];
      if (!Number.isSafeInteger(count) || count <= 0) return { reason: '伤害公式缺少唯一的消耗包层数上下文' };
      recordedConsumePackCounts ??= {};
      recordedConsumePackCounts[elementId] = count;
    }
  }
  const elementType = field.damageElementalType.rawValue;
  const readBase = (owner, id) => {
    const row = owner.cnReferenceAttributes.attributes.find(item => item.id === id);
    return row ? (row.baseRawValue ?? row.effectiveValue) : undefined;
  };
  const value = id => readBase(actor, id);
  const sourceValue = id => readBase(resolvedSource, id);
  const breakDamage = target.weakBreak.properties.find(row => row.id === 221)?.rawValue / 10000;
  return { packet: {
    hitKey: contact.id, actorId: actor.id, actionId: null, targetId: 'target', timeMs: contact.timeMs,
    sourceSequencePath: [Math.floor(contact.timeMs / CN_PLANNING_INPUT_STEP_MS), 0, contact.sequence],
    sourceIdentity: { asset: native.source.assetPath, localId: native.source.localId, skillId: contact.skillId,
      elementConfigId: contact.elementId, skillLevel: bound.level, overrideRowIds: bound.overrideRowIds },
    recordedContact: { hpBefore: contact.hpBefore, breakState: contact.breakState, sourceLine: contact.sourceLine,
      criticalRollRaw: contact.criticalRollRaw, sequence: contact.sequence },
    damage: {
      mode, damageType: type, elementType, elementPropertyId: 51 + elementType, elementDownPropertyId: 61 + elementType,
      elementCalFactor: field.elementCalFactor, propertyTags: field.types, armerPenetration: field.armerPenetration,
      ...(field.ignoreDamageEvent ? { ignoreDamageEvent: true } : {}),
      nativeFormula: program, formulaParameters,
      formulaContext: {
        selfActorId: actor.id, sourceActorId: resolvedSource.id,
        ...(resolvedSource !== actor ? {
          sourceEntityId: resolvedSource.entityId ?? resolvedSource.id,
          sourceAttack: sourceValue(1), sourceDefense: sourceValue(3), sourceHeroGrade: resolvedSource.recordedHeroGrade,
        } : {}),
        ...(recordedElementLayers ? { recordedElementLayers } : {}),
        ...(recordedConsumePackCounts ? { recordedConsumePackCounts } : {}),
      },
      attack: value(1), actorDefense: value(3), attackerLevel: actor.level,
      mastery: value(229), targetDefense: target.stats.targetDefense, critical: false,
      criticalRandom: (contact.criticalRollRaw ?? 9999) / 10000, masteryCriticalChanceRaw: 0,
      inBreak: contact.nativeInBreak ?? ['breaking', 'ending'].includes(contact.breakState), breakDamageUp: breakDamage, breakDirectDamageUp: 0,
      restraintDamageRate: 0, beRestrainedDamageRate: 0,
    },
    ...(actor.recordedCompanion ? { recordedDamagePanel: actor.cnReferenceAttributes, recordedDamageEntityId: actor.entityId } : {}),
  } };
}

// Retain the same source panels, target and native packet calculator. This
// run uses actual contacts and prior HP/weakness observations from the log.
export function createCnObservedAbyssDamageInput(options, sources, petSources = []) {
  const reference = options.recoveredAbyssCasts;
  const {catalog}=resolveCnPlanningSource(options.planning);
  const pieces = options.teamSlots.map((slot, index) => {
    const id = slot.characterId;
    const source = sources.find(item => item.bundle.hero.id === id);
    const hero = source.roster.characters.find(row => row.characterId === id);
    // The normal action supplies the compiler's actor bridge. Only the
    // recorded packets below emit damage for this run.
    const action = createCnPlanningActionDraft({ catalog, id: `contact-owner:${id}`, characterId: id,
      skillId: hero.normalChain.entrySkillId, startMs: index * CN_PLANNING_INPUT_STEP_MS });
    const piece = createCnCharacterPlanningInput({ planning: options.planning, teamSlots: [slot], actions: [action],
      observationMs: options.observationMs,
      baseline: { ...options.baselinesByCharacter[id], targetEnemyPreset: options.baseline.targetEnemyPreset, firstPassiveStartup: 0 },
    }, source);
    const [actor] = piece.project.actors;
    actor.cnReferenceAttributes = reference.actors[id].panel;
    actor.recordedHeroGrade = reference.actors[id].grade;
    actor.recordedSkillLevels = { ...reference.actors[id].skills, ...reference.actors[id].effectSkills };
    return piece;
  });
  const root = pieces[0], project = { ...root.project, actors: pieces.flatMap(piece => piece.project.actors), actions: [] };
  const actorMap = new Map(project.actors.map(actor => [actor.characterId, actor]));
  const companionActors = (reference.companions ?? []).map(entry => entry ? ({
    id: actorMap.get(entry.ownerCharacterId)?.id, entityId: entry.entityId, level: entry.level, cnReferenceAttributes: entry.panel,
    recordedHeroGrade: actorMap.get(entry.ownerCharacterId)?.recordedHeroGrade,
    recordedSkillLevels: entry.skills, recordedCompanion: true,
  }) : null);
  const sourceCatalog = buildSourceElementCatalog([...(sources ?? []), ...(petSources ?? [])]);
  const packets = [], pending = [];
  const target = project.metadata.targetEnemyPreset;
  for (const contact of options.observedDamageContacts) {
    const actor = contact.sourceKind === 'companion' ? companionActors[contact.companionIndex] : actorMap.get(contact.actorCharacterId);
    const sourceActor = contact.sourceEntityKind == null ? actor
      : contact.sourceEntityKind === 'companion' ? companionActors[contact.sourceCompanionIndex]
      : contact.sourceEntityKind === 'hero' ? actorMap.get(contact.sourceActorCharacterId) : null;
    const { packet, reason } = prepareRecordedDamagePacket(contact, actor, sourceActor, target, sourceCatalog);
    if (packet) packets.push(packet);
    else pending.push({ ...contact, reason });
  }
  const observed = reference.observedProperties;
  return { project, pending, gameData: { ...root.gameData, heroBundles: pieces.flatMap(piece => piece.gameData.heroBundles),
    sourceSnapshot: { ...root.gameData.sourceSnapshot, characterIds: project.actors.map(actor => actor.characterId) } },
    cnCombatContract: {
      build: root.gameData.build, rulesetId: root.gameData.rulesetId, sourceSnapshotId: reference.actors[project.actors[0].characterId].panel.source.sourceSnapshotId,
      shieldPolicy: 'none', scheduling: 'native-packets', packets, recordedContactAudit: { policy: 'recorded-impact-numeric-audit' },
      recordedTargetRestraint: reference.targetRestraint,
      ...(observed ? { recordedPropertyEffects: {
        policy: 'recorded-native-property-instances', commands: observed.commands, replaced: observed.replaced,
        ...(observed.observedCasts?.length ? { observedCasts: observed.observedCasts } : {}),
        ...(observed.observedTargetElements?.length ? { observedTargetElements: observed.observedTargetElements } : {}),
      } } : {}),
    },
  };
}

export function projectCnObservedAbyssDamageAudit({ result, options, pending }) {
  const contacts = new Map(options.observedDamageContacts.map(contact => [contact.id, contact]));
  const snapshots = result.simulation.threeValueRuntimeProjection.runtimeStateSnapshots.snapshots;
  const rows = snapshots.filter(row => row.trackKey === 'enemyHpDamage').flatMap(row => {
    const contact = contacts.get(row.hitKey);
    const trace = row.runtimeCalculatorInvocation?.output?.calculationTrace ?? [];
    const settlement = trace.find(step => step.name === 'recorded-impact-settlement');
    if (!contact || !settlement) return [];
    const critical = trace.find(step => step.name === 'source-ordinary-critical');
    return [{ ...contact, calculatedDamage: settlement.calculatedAppliedDamage, calculatedBeforeShield: settlement.generatedBeforeShield,
      difference: settlement.calculatedAppliedDamage - contact.hpDamage, predictedCritical: critical?.critical ?? null,
      factors: trace.filter(step => ['base-minimum', 'unified-defense', 'element', 'general', 'ordinary-critical', 'break', 'restraint'].includes(step.name)),
    }];
  });
  if (rows.length + pending.length !== contacts.size) throw new Error('逐击审计有已编译命中未进入结算');
  return { policy: 'recorded-impact-numeric-audit', rows, pending,
    referenceLevels: Object.entries(options.recoveredAbyssCasts.actors)
      .filter(([, actor]) => actor.levelSource === 'reference-level').map(([id]) => Number(id)),
    contactCount: contacts.size, exactCount: rows.filter(row => row.difference === 0).length,
    observedDamageCompared: rows.reduce((sum, row) => sum + row.hpDamage, 0),
    calculatedDamageCompared: rows.reduce((sum, row) => sum + row.calculatedDamage, 0),
  };
}
