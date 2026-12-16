import data from '../data/cn3217420HandoffCatalog.json';

const inputKinds = { 1: 'normal-attack', 2: 'charged-attack', 3: 'star-skill', 4: 'ultimate', switch: 'switch' };
const inputTypes = { 'normal-attack': 1, 'charged-attack': 2, 'star-skill': 3, ultimate: 4, switch: 'switch' };
const keyOf = (...parts) => parts.join(':');
const noKeys = Object.freeze([]);
const byControl = new Map();
const bySkill = new Map();
const byKind = new Map();
const byContext = new Map();
const byContextConsensus = new Map();
const byCompoundInput = new Map();
const byInputWitness = new Map();
const compoundSkillInputs = new Set();
const witnessedSkillInputs = new Set();
const inputKindBySkill = new Map();
const switchActorIds = new Set(data.characterIds.map(id => `actor-${id}`));

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export const CN_STATIC_HANDOFF_CATALOG = freeze(data);

const compoundInputKey = (characterId,{inputControlId,inputFormIndex,predecessorControlId=null,predecessorFormIndex=null,
  predecessorDeltaMs=null,grade,chargeDurationMs=null,inputWitness=null}) =>
  keyOf(characterId,inputControlId,inputFormIndex,predecessorControlId,predecessorFormIndex,predecessorDeltaMs,grade,chargeDurationMs,
    inputWitness==null?null:JSON.stringify(inputWitness));

for (const entry of data.entries) {
  const { characterId, skillId, controlId, formIndex, actionKind } = entry;
  const inputWitness=entry.inputWitness??entry.compound?.inputWitness;
  if(inputWitness){
    const grade=entry.compound?.grade??entry.sourceContext?.grade;
    const key=keyOf(characterId,grade,JSON.stringify(inputWitness));
    byInputWitness.set(key,byInputWitness.has(key)?null:entry);
    witnessedSkillInputs.add(keyOf(characterId,entry.inputSkillId));
  }
  if(entry.compound){
    const key=compoundInputKey(characterId,entry.compound);
    if(!byCompoundInput.has(key))byCompoundInput.set(key,[]);
    byCompoundInput.get(key).push(entry);
    compoundSkillInputs.add(keyOf(characterId,entry.inputSkillId));
    continue;
  }
  if(entry.sourceContext){
    for(const key of [keyOf(characterId,controlId,formIndex),keyOf(characterId,controlId,formIndex,actionKind)]){
      if(!byContext.has(key))byContext.set(key,[]);
      byContext.get(key).push(entry);
    }
    continue;
  }
  for (const [index, id] of [[byControl, controlId], [bySkill, skillId]]) {
    const defaultKey = keyOf(characterId, id, formIndex);
    if (!index.has(defaultKey)) index.set(defaultKey, entry);
    const kindKey = keyOf(defaultKey, actionKind);
    if (!index.has(kindKey)) index.set(kindKey, entry);
  }
  const kindKey = keyOf(characterId, actionKind, formIndex);
  if (!byKind.has(kindKey)) byKind.set(kindKey, entry);
  inputKindBySkill.set(keyOf(characterId, entry.inputSkillId), actionKind);
}

/** A compound record is keyed by the authored root and uses its time origin. */
export function lookupCnStaticCompoundHandoffEntry(characterId,compound) {
  const rows=byCompoundInput.get(compoundInputKey(characterId,compound));
  const matches=rows?.filter(entry=>(compound.tailControlId==null||entry.controlId===compound.tailControlId)&&
    (compound.tailFormIndex==null||entry.formIndex===compound.tailFormIndex)&&
    (compound.tailStartDeltaMs==null||entry.compound.tailStartDeltaMs===compound.tailStartDeltaMs)&&
    (compound.inputSkillId==null||entry.inputSkillId===compound.inputSkillId));
  return matches?.length===1?matches[0]:null;
}

export function lookupCnStaticWitnessedHandoffEntry(characterId,grade,inputWitness){
  return byInputWitness.get(keyOf(characterId,grade,JSON.stringify(inputWitness)))??null;
}

export function hasCnStaticCompoundSkillInput(characterId,inputSkillId){
  return compoundSkillInputs.has(keyOf(characterId,inputSkillId));
}

export function hasCnStaticWitnessedSkillInput(characterId,inputSkillId){
  return witnessedSkillInputs.has(keyOf(characterId,inputSkillId));
}

// An executed control/form may have more than one witnessed entry path.
// Share only timing and routes supported by every matching witness.
for (const [key, witnesses] of byContext) {
  const [first] = witnesses;
  const allForms=byContext.get(keyOf(first.characterId,first.controlId,first.formIndex));
  if (witnesses.length < 2 || allForms.some(row => row.bestCutoffDeltaMs !== first.bestCutoffDeltaMs ||
    row.naturalStopDeltaMs !== first.naturalStopDeltaMs) || witnesses.some(row => row.skillId !== first.skillId ||
    row.inputSkillId !== first.inputSkillId || row.actionKind !== first.actionKind ||
    row.sourceContext.inputGesture !== first.sourceContext.inputGesture)) continue;

  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  // Context differences that change a verified route mean the form still
  // needs its exact preceding action. R energy remains a separate question.
  if(Object.entries(first.transitions).some(([kind, row])=>kind!=='ultimate'&&
    witnesses.some(other=>(row.status==='verified'||other.transitions[kind]?.status==='verified')&&
      !same(row,other.transitions[kind]))))continue;
  const transitions = Object.fromEntries(Object.entries(first.transitions).map(([kind, transition]) => [
    kind, transition.status === 'verified' && witnesses.every(row => same(row.transitions[kind], transition))
      ? transition : {status:'unknown',earliestDeltaMs:null,sustainedDeltaMs:null,safeDeltaMs:null,
        reasons:['static-handoff-context-unverified']},
  ]));
  const derivationWindows = Object.fromEntries(Object.entries(first.derivationWindows??{}).map(([kind, windows]) => [
    kind, windows.filter(window => witnesses.every(row => row.derivationWindows?.[kind]?.some(other => same(window, other)))),
  ]));
  const { sourceContext, witness, ...identity } = first;
  byContextConsensus.set(key,freeze({...identity,transitions,derivationWindows,
    lastDamageDeltaMs:Math.max(...witnesses.map(row=>row.lastDamageDeltaMs??0))}));
}

/**
 * Read the selected source form. Skill or action-kind queries can resolve the
 * default form before the action has a compiled control ID.
 * @returns {Readonly<object> | null}
 */
export function lookupCnStaticHandoffEntry({ characterId, skillId, controlId, formIndex = 0, actionKind, sourceContext } = {}) {
  const lookupKey = id => actionKind == null ? keyOf(characterId, id, formIndex) : keyOf(characterId, id, formIndex, actionKind);
  if (controlId != null) {
    const contextual = byContext.get(lookupKey(controlId));
    if (contextual) {
      const matchesSkill = entry => skillId==null||entry.skillId===skillId||entry.inputSkillId===skillId;
      const matches = contextual.filter(entry=>matchesSkill(entry)&&
        Object.entries(entry.sourceContext).every(([key,value])=>sourceContext?.[key]===value));
      if(matches.length===1)return matches[0];
      if(matches.length>1)return null;
      const consensus = byContextConsensus.get(lookupKey(controlId));
      const sameGesture = sourceContext?.inputGesture==null||sourceContext.inputGesture===contextual[0].sourceContext.inputGesture;
      return consensus&&sameGesture&&matchesSkill(consensus)?consensus:null;
    }
    const entry = byControl.get(lookupKey(controlId));
    const matchesSkill = skillId == null || entry?.skillId === skillId || entry?.inputSkillId === skillId;
    return entry && matchesSkill ? entry : null;
  }
  if (skillId != null) return bySkill.get(lookupKey(skillId)) ?? null;
  return byKind.get(keyOf(characterId, actionKind, formIndex)) ?? null;
}

/**
 * Read the verified baseline occupancy cutoff and the uncut source duration.
 * A known action without an immediate, verified stop has a null cutoff.
 * An unmatched action or form returns null.
 */
export function lookupCnStaticActionBestCutoffMs(selector) {
  const entry = lookupCnStaticHandoffEntry(selector);
  if (!entry) return null;
  return Object.freeze({
    bestCutoffDeltaMs: entry.bestCutoffDeltaMs,
    naturalStopDeltaMs: entry.naturalStopDeltaMs,
    verified: entry.bestCutoffDeltaMs != null,
    entryKey: keyOf(entry.characterId, entry.skillId, entry.controlId, entry.formIndex, entry.actionKind),
  });
}

export function lookupCnStaticDerivationWindow(selector,kind,deltaMs,{stanceActive=false,gesture='tap'}={}){
  const exact=lookupCnStaticHandoffEntry(selector);
  const key=keyOf(selector.characterId,selector.controlId,selector.formIndex);
  const contextual=byContext.get(selector.actionKind==null?key:keyOf(key,selector.actionKind))??noKeys;
  const entries=exact?[exact]:contextual.filter(entry=>
    (selector.skillId==null||entry.skillId===selector.skillId||entry.inputSkillId===selector.skillId)&&
    (selector.sourceContext==null||Object.entries(selector.sourceContext).every(([key,value])=>
      key==='grade'||entry.sourceContext[key]===value)));
  const windows=entries.map(entry=>(entry.derivationWindows?.[kind]??noKeys).filter(window=>
    window.gesture===gesture&&deltaMs>=window.minDeltaMs&&deltaMs<=window.maxDeltaMs&&
    (!window.requiresStanceElementId||stanceActive)&&(!window.absentStanceElementId||!stanceActive)));
  if(!windows.length||windows.some(rows=>!rows.length))return null;
  const candidates=windows.flat(),first=candidates[0];
  if(candidates.some(row=>row.target.skillId!==first.target.skillId||row.target.controlId!==first.target.controlId||
    row.target.formIndex!==first.target.formIndex))return null;
  const common=key=>candidates.every(row=>row[key]===first[key])?first[key]??null:null;
  return Object.freeze({...first,minDeltaMs:Math.max(...candidates.map(row=>row.minDeltaMs)),
    maxDeltaMs:Math.min(...candidates.map(row=>row.maxDeltaMs)),bestCutoffDeltaMs:common('bestCutoffDeltaMs'),
    naturalStopDeltaMs:common('naturalStopDeltaMs')});
}

function cooldownFor(readiness, next, kind) {
  const rows = Array.isArray(readiness) ? readiness : readiness ? [readiness] : noKeys;
  return rows.find(row => typeof row.ready === 'boolean' && row.actorId === next.actorId &&
    (next.skillId != null && [row.inputSkillId, row.skillId].includes(next.skillId) ||
      row.inputSkillId == null && row.skillId == null && inputKinds[row.slot] === kind));
}

function cooldownBoundary(cooldown, stepMs) {
  if (!cooldown || cooldown.ready === false && !Number.isFinite(cooldown.nextReadyAtMs)) return null;
  // A ready snapshot's charge state only applies starting at the sampled tick.
  const boundary = Math.max(
    Number.isFinite(cooldown.fromMs) ? cooldown.fromMs : -Infinity,
    Number.isFinite(cooldown.nextReadyAtMs) ? cooldown.nextReadyAtMs : -Infinity,
  );
  return Number.isFinite(boundary) ? Math.ceil(boundary / stepMs) * stepMs : null;
}

function matchesReferenceOpening(cooldown, context, entry, { actorId, actionId, startedAtMs }) {
  if (startedAtMs !== 0 || entry.formIndex !== 0 || cooldown?.ready !== true ||
    cooldown.initialReference !== 'idle-recovered' || cooldown.remainingRawQ16 !== '0' ||
    cooldown.mode !== 'default' || cooldown.inputSkillId !== cooldown.skillId ||
    cooldown.fromMs !== cooldown.nextReadyAtMs) return false;

  const { report, baseline } = context ?? {};
  if (baseline?.initialEnergy !== data.reference.initialEnergy || baseline.grade !== data.reference.grade ||
    baseline.nativePanel || baseline.nativeLoadout || baseline.firstPassiveStartup ||
    baseline.capturedOpeningPanel || baseline.targetEnemyPreset != null) return false;
  if (report?.identity?.sourceSnapshotId !== data.reference.planningSourceSnapshotId ||
    report.planningAdapter?.characterId !== entry.characterId ||
    report.teamSwitches || report.nativePets || report.triggeredSkillCasts?.length !== 0 ||
    report.effects?.cooldownModifications?.length ||
    !report.cooldownReadiness?.includes(cooldown)) return false;
  if (report.actions?.length !== 1 || report.mainSkillLifecycles?.length !== 1) return false;

  // Reuse the replayed opening, with its actual cast and form from the
  // complete report. A recovered snapshot after other casts cannot qualify.
  const [action] = report.actions;
  const [life] = report.mainSkillLifecycles;
  return action.id === actionId && action.actorId === actorId && action.skillId === entry.skillId &&
    action.startMs === 0 && action.skillLevel === 1 && action.endMs === entry.naturalStopDeltaMs &&
    life.actionId === actionId && life.controlId === entry.controlId && life.formIndex === entry.formIndex &&
    life.startedAtMs === 0 && cooldown.fromMs === action.endMs + data.reference.stepMs;
}

/**
 * Translate an offline source row into the live guide shape. Times run on the
 * authored elapsed axis. Only the public skill or fixed switch partner from
 * the replay can retain a verified safe point. Cooldown-aligned inputs are
 * candidates until the adjusted time is replayed. To recognize the measured
 * first cast, pass cooldownContext with the current, unfiltered Worker
 * timeline report and the baseline used to request it. Its cooldownReadiness
 * supplies the rows by default. A readiness array alone cannot prove an
 * opening, even when a row reports zero remaining time.
 * Ultimate effect timings additionally require an SP proof for this prefix.
 * @returns {Readonly<object> | null}
 */
export function buildCnStaticHandoffGuide({
  characterId, actorId, actionId, startedAtMs, skillId, controlId, formIndex, actionKind,
  next, prefixKey, sourceContext, compound, executingActionId=actionId,
  cooldownContext, cooldownReadiness = cooldownContext?.report?.cooldownReadiness, observationMs = Infinity,
  grade=cooldownContext?.baseline?.grade??data.reference.grade,
  ultimateSpProved = false,
  compoundUltimateSpProved = false,
} = {}) {
  if (!next || !Number.isSafeInteger(startedAtMs) || startedAtMs < 0 ||
    next.actorId != null && next.actorId !== actorId || next.petInstanceId != null) return null;
  const entry = compound ? lookupCnStaticCompoundHandoffEntry(characterId,compound) :
    lookupCnStaticHandoffEntry({ characterId, skillId, controlId, formIndex, actionKind, sourceContext });
  const kind = next.inputType == null
    ? next.actionKind ?? inputKindBySkill.get(keyOf(characterId, next.skillId)) : inputKinds[next.inputType];
  if (!Object.hasOwn(inputTypes, kind) || next.actionKind != null && next.actionKind !== kind) return null;
  const row = entry?.transitions[kind];
  if (!row) return null;

  const switching = kind === 'switch';
  const target = next.targetActorId;
  const inputSkillId = switching ? null : byKind.get(keyOf(characterId, kind, 0))?.inputSkillId;
  if (switching) {
    if (next.skillId != null || !switchActorIds.has(target) || target === actorId || target === `actor-${characterId}`) return null;
  } else if (inputSkillId == null || target != null || next.skillId != null && next.skillId !== inputSkillId) return null;
  const baseGesture = switching ? 'command' : 'tap';
  const nextInput = Object.freeze({ ...next, actorId, inputType: inputTypes[kind],
    gesture: next.gesture ?? baseGesture, ...(!switching ? { skillId: inputSkillId } : {}) });

  // Same fixed pair as the catalog generator: 199001, or 101003 for 199001.
  const partner = Number(characterId) === 199001 ? 'actor-101003' : 'actor-199001';
  const differentPartner = switching && target !== partner;
  const differentGesture = nextInput.gesture !== baseGesture;
  const unmeasured = differentPartner || differentGesture;
  const reasons = new Set(row.reasons);
  if (differentPartner) reasons.add('static-handoff-switch-target-unmeasured');
  if (differentGesture) reasons.add('static-handoff-gesture-unmeasured');
  const cooldown = cooldownFor(cooldownReadiness, nextInput, kind);
  const referenceOpening = (row.status === 'verified'||Number.isFinite(row.effectSafeDeltaMs)) && !unmeasured &&
    matchesReferenceOpening(cooldown, cooldownContext, entry, { actorId, actionId, startedAtMs });
  const readyAtMs = referenceOpening ? null : cooldownBoundary(cooldown, data.reference.stepMs);
  let aligned = false;
  let clipped = false;
  const point = (key, route, gesture) => {
    const delta = row[`${key}DeltaMs`];
    if (delta == null) return null;
    const absolute = startedAtMs + delta;
    const lead = (row[`${key}EffectiveDeltaMs`] ?? delta) - delta;
    const inputAtMs = readyAtMs == null ? absolute : Math.max(absolute, readyAtMs - lead);
    aligned ||= inputAtMs !== absolute;
    const effectiveAtMs = inputAtMs + lead;
    if (inputAtMs >= observationMs || effectiveAtMs > observationMs) {
      clipped = true;
      return null;
    }
    return Object.freeze({ inputAtMs, effectiveAtMs, frame: null, evidence: 'static', sourceKey: null, ordinal: null,
      route, ...(gesture ? { gesture } : {}) });
  };
  const route = row.earliestRoute ?? (kind === 'switch' ? 'switch' : 'idle');
  const earliest = point('earliest', route);
  const sustained = point('sustained', row.sustainedGesture === 'hold' ? 'hold' : route, row.sustainedGesture);
  const compoundSpUnproved=kind==='ultimate'&&entry.compound?.phases&&row.safeDeltaMs!=null&&!compoundUltimateSpProved;
  const rawSafe = unmeasured || compoundSpUnproved ? null : point('safe', row.safeRoute ?? route);
  const effectGrade=entry.sourceContext?.grade??entry.compound?.grade??data.reference.grade;
  const effectSpUnproved=kind==='ultimate'&&row.preservedEffects?.length&&ultimateSpProved!==true;
  const rawEffectSafe=unmeasured||grade!==effectGrade||effectSpUnproved||!row.preservedEffects?.length
    ?null:point('effectSafe',row.effectSafeRoute??route);
  if(row.preservedEffects?.length&&grade!==effectGrade)reasons.add('static-handoff-effect-grade-unmeasured');
  if(effectSpUnproved)reasons.add('static-handoff-effect-sp-unproved');
  if(compoundSpUnproved)reasons.add('static-handoff-ultimate-sp-unproved');
  const naturalEnd = entry.naturalStopDeltaMs == null ? null : startedAtMs + entry.naturalStopDeltaMs;
  const naturalStopMs = naturalEnd != null && naturalEnd <= observationMs ? naturalEnd : null;
  const observationIncomplete = rawSafe != null && (naturalStopMs == null ||
    startedAtMs + (entry.lastDamageDeltaMs ?? 0) > observationMs);
  const effectObservationIncomplete=rawEffectSafe!=null&&(naturalStopMs==null||row.preservedEffects.some(effect=>
    effect.expiresDeltaMs!=null&&startedAtMs+effect.expiresDeltaMs>observationMs));
  if (aligned) reasons.add('static-handoff-cooldown-aligned');
  const cooldownUnknown = Boolean(cooldown && !referenceOpening && readyAtMs == null);
  if (cooldownUnknown) reasons.add('static-handoff-cooldown-readiness-unobserved');
  if (clipped || observationIncomplete || effectObservationIncomplete) reasons.add('static-handoff-observation-incomplete');
  const safe = cooldownUnknown || observationIncomplete ? null : rawSafe;
  const effectSafe=cooldownUnknown||aligned||effectObservationIncomplete?null:rawEffectSafe;
  const referenceSpRejected=kind==='ultimate'&&(entry.sourceContext||entry.compound?.phases)&&row.status==='blocked'&&
    reasons.has('handoff-insufficient-sp');
  if(referenceSpRejected)reasons.add('static-handoff-context-unverified');
  const status = cooldownUnknown || observationIncomplete || clipped && !safe || referenceSpRejected
    ? 'unknown' : (aligned || unmeasured || compoundSpUnproved) && row.status === 'verified' ? 'candidate' : row.status;
  const holdAttackConditions = row.holdAttackConditions?.filter(condition =>
    startedAtMs + condition.conditionalDeltaMs < observationMs).map(condition => Object.freeze({
      executingActionId: actionId, ordinal: condition.ordinal, frame: condition.frame, updateCount: condition.updateCount,
      firstUpdateMs: startedAtMs + condition.firstUpdateDeltaMs, conditionalAtMs: startedAtMs + condition.conditionalDeltaMs,
      dispatchKind: condition.dispatchKind, targetSkillId: condition.targetSkillId, targetFormIndex: condition.targetFormIndex,
      sourceKey: null, evidence: 'static', gesture: 'hold',
    }));
  return Object.freeze({
    source: 'static-catalog', sourceSnapshotId: data.reference.planningSourceSnapshotId, prefixKey,
    actorId, actionId, anchorMs: null, executingActionId, controlId: entry.controlId, formIndex: entry.formIndex,
    ...(entry.compound?{compound:entry.compound}:{}),
    ...(Number.isFinite(row.uncertainDeltaMs)&&startedAtMs+row.uncertainDeltaMs<observationMs?
      {uncertainInputAtMs:startedAtMs+row.uncertainDeltaMs}:{}),
    next: nextInput, nextActionKey: JSON.stringify([nextInput.actorId, nextInput.inputType, nextInput.skillId,
      nextInput.targetActorId, nextInput.petInstanceId, nextInput.gesture, nextInput.heldSinceMs]),
    naturalStopMs, earliest: cooldownUnknown ? null : earliest, sustained: cooldownUnknown ? null : sustained, safe, status,
    ...(row.preservedEffects?{effectSafe,preservedEffects:effectSafe?Object.freeze({
      status:'preserved',evidence:'static-effect-witness',
      effects:Object.freeze(row.preservedEffects.map(({timeDeltaMs,expiresDeltaMs,...effect})=>Object.freeze({
        ...effect,timeMs:startedAtMs+timeDeltaMs,expiresAtMs:expiresDeltaMs==null?null:startedAtMs+expiresDeltaMs,
      }))),
    }):null}:{}),
    stopsPredecessor: (safe||effectSafe) && !aligned ? row.stopsPredecessor : null,
    reasons: Object.freeze([...reasons]), missingHitKeys: noKeys, tailContinues: row.tailContinues ?? null,
    ...(row.presentation?.length&&!unmeasured&&!aligned&&!cooldownUnknown&&!clipped?{
      presentation: Object.freeze(row.presentation.map(({inputDeltaMs,...form})=>Object.freeze({
        inputAtMs:startedAtMs+inputDeltaMs,...form,
      })).filter(form=>form.inputAtMs<observationMs)),
    }:{}),
    ...(holdAttackConditions?.length ? { holdAttackConditions: Object.freeze(holdAttackConditions) } : {}),
  });
}
