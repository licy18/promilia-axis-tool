const PROGRAM_DAMAGE_SCOPE='source-program-with-contextual-after-damage';

// These procs depend on the full axis (including shared trigger intervals),
// not only the source program. Keep their real packets and trace identities.
export function getCnContextualDamageHitKeys({sourceDamageEvents=[],markPackets=[]}={}){
  const causeTimes=new Map(sourceDamageEvents.filter(event=>typeof event.hitKey==='string'&&Number.isFinite(event.timeMs)).map(event=>[event.hitKey,event.timeMs]));
  const immediate=(timeMs,cause)=>typeof cause==='string'&&cause.length&&Number.isFinite(timeMs)&&causeTimes.get(cause)===timeMs;
  const keys=new Set(sourceDamageEvents.filter(event=>Number.isSafeInteger(event.triggerElementId)&&event.triggerElementId>0&&
    immediate(event.timeMs,event.causedByHitKey)&&typeof event.hitKey==='string').map(event=>event.hitKey));
  for(const packet of markPackets)if((packet.generatedMarkKind??packet.kind)==='light-held'&&
      immediate(packet.timeMs,packet.sourceIdentity?.causedByHitKey)&&typeof packet.hitKey==='string')keys.add(packet.hitKey);
  return [...keys];
}

export function collectCnActionDamageFacts(state,actionIds){
  const ids=new Set(actionIds),packets=state.packets.filter(packet=>ids.has(packet.actionId)&&packet.damage);
  const contextual=new Set(getCnContextualDamageHitKeys({sourceDamageEvents:state.sourceDamageEvents,markPackets:packets}));
  const keys=[...new Set(packets.map(packet=>packet.hitKey))];
  const program=new Set(keys.filter(key=>!contextual.has(key)));
  const sourceEvents=state.sourceDamageEvents??[],causeTimes=new Map(sourceEvents.map(e=>[e.hitKey,e.timeMs]));
  // A prefix can admit a delayed controlling-hero passive at a different hit
  // than the full axis. Retain the entire native body, tied to its accepted
  // cast identity; only absence of that cast makes this reference optional.
  const conditionalDamageGroups=(state.programRuns?.journal??[]).filter(cast=>cast.kind==='native-passive-skill-start'&&
    cast.loadPolicy==='source-logic-six-load-passive-level-one'&&cast.mainSkillInterrupted===false&&
    ids.has(cast.actionId)&&causeTimes.get(cast.causedByHitKey)===cast.timeMs).map(cast=>({castId:cast.id,
      actorId:cast.actorId,actionId:cast.actionId,skillId:cast.skillId,startedAtMs:cast.timeMs,causedByHitKey:cast.causedByHitKey,
      hitKeys:sourceEvents.filter(e=>e.nativePassiveCastId===cast.id&&e.actorId===cast.actorId&&e.actionId===cast.actionId&&
        e.skillId===cast.skillId&&e.causedByHitKey===cast.causedByHitKey&&e.timeMs>=cast.timeMs&&program.has(e.hitKey)).map(e=>e.hitKey),
    })).filter(group=>group.hitKeys.length);
  return {damageHitScope:PROGRAM_DAMAGE_SCOPE,
    damageHitTimings:packets.map(packet=>({hitKey:packet.hitKey,timeMs:packet.timeMs})),damageHitKeys:keys,
    programDamageHitKeys:[...program],contextualDamageHitKeys:keys.filter(key=>contextual.has(key)),
    ...(conditionalDamageGroups.length?{conditionalDamageGroups}:{})};
}

function partitionDamageFact(fact){
  if(!Array.isArray(fact.damageHitKeys))return null;
  if(fact.damageHitScope==null)return {program:fact.damageHitKeys,contextual:[]};
  if(fact.damageHitScope!==PROGRAM_DAMAGE_SCOPE||!Array.isArray(fact.programDamageHitKeys)||!Array.isArray(fact.contextualDamageHitKeys))return null;
  const all=new Set(fact.damageHitKeys),program=new Set(fact.programDamageHitKeys),contextual=new Set(fact.contextualDamageHitKeys);
  if([...program,...contextual].some(key=>typeof key!=='string'||!all.has(key))||[...program].some(key=>contextual.has(key))||program.size+contextual.size!==all.size)return null;
  const groups=fact.conditionalDamageGroups??[],groupHits=new Set();
  if(!Array.isArray(groups)||groups.some(group=>!group||typeof group.castId!=='string'||!group.castId||
    !group.actorId||!group.actionId||!Number.isSafeInteger(group.skillId)||group.skillId<=0||!Number.isFinite(group.startedAtMs)||
    group.startedAtMs<0||typeof group.causedByHitKey!=='string'||!group.causedByHitKey||!Array.isArray(group.hitKeys)||!group.hitKeys.length||
    group.hitKeys.some(key=>!program.has(key)||groupHits.has(key)||(groupHits.add(key),false))))return null;
  return {program:[...program],contextual:[...contextual],conditionalDamageGroups:groups};
}

// Both input-triggered and source-counter main skills belong to the public
// semantic input that produced them. Raw player lifecycles stay separate.
export function projectCnSemanticMainSkillGroups({scenario,lifecycles=[]}){
  const triggered=scenario.cnTriggeredSkillDerivations??[],counters=scenario.cnCounterDerivations??[];
  const parents=new Map([...triggered.map(d=>[d.actionId,d.semanticActionId]),...counters.map(d=>[d.actionId,d.sourceActionId])]
    .filter(([id,parent])=>id!==parent));
  const rootOf=id=>{const seen=new Set();while(parents.has(id)){
    if(seen.has(id))throw new Error('来源主技能派生组存在循环');seen.add(id);id=parents.get(id);
  }return id;};
  const derivations=[...triggered.map(d=>({...d,semanticActionId:rootOf(d.semanticActionId),
    ...(d.interruptedSemanticActionId?{interruptedSemanticActionId:rootOf(d.interruptedSemanticActionId)}:{})})),
    ...counters.map(d=>({...d,semanticActionId:rootOf(d.sourceActionId),interruptedSemanticActionId:rootOf(d.sourceActionId)}))];
  return [...new Set(derivations.map(d=>d.semanticActionId))].map(actionId=>{
    const children=derivations.filter(d=>d.semanticActionId===actionId);
    const sourceActionIds=[...new Set([actionId,...children.map(d=>d.actionId)])];
    const occupancyActionIds=[...new Set([actionId,...children.filter(d=>d.actionId!==actionId&&
      (d.interruptedSemanticActionId??d.semanticActionId)===actionId).map(d=>d.actionId)])];
    const lives=lifecycles.filter(life=>occupancyActionIds.includes(life.actionId)),last=lives.at(-1);
    return {actionId,sourceActionIds,occupancyActionIds,finalActionId:last?.actionId??null,stoppedAtMs:last?.stoppedAtMs??null,
      termination:last?.termination??null,policy:'source-triggered-main-chain-semantic-input'};
  });
}

// Compare source hit identities, not animation duration or damage totals.
// Prefixes are already executed by the source-input compiler. Bullet and
// independent hits remain attached to their source action after its main stop.
export function projectCnActionCompletions({lifecycles=[],displayFacts=[],deltas=[],pendingDamageActions=[],rejectedDamageHits=[],supersededDamageHits=[],triggeredSkillGroups=[],chargingInputs=[],contextualDamageHitKeys=[],nativePassiveCasts,observationEndMs}={}){
  const facts=new Map(displayFacts.map(f=>[f.actionId,f]));
  const partitions=new Map(displayFacts.map(f=>[f.actionId,partitionDamageFact(f)]));
  const actualContextual=new Set(contextualDamageHitKeys);
  const livesById=new Map(lifecycles.map(life=>[life.actionId,life]));
  const matchedFact=id=>{const f=facts.get(id),life=livesById.get(id);
    return f&&life&&f.skillId===life.skillId&&f.formIndex===life.formIndex&&partitions.get(id)?f:null;};
  const hits=new Map();
  for(const delta of deltas)if(delta.trackKey==='enemyHpDamage'&&delta.hitKey){
    if(!hits.has(delta.actionId))hits.set(delta.actionId,new Map());
    hits.get(delta.actionId).set(delta.hitKey,delta.timeMs);
  }
  return lifecycles.map(life=>{
    const group=triggeredSkillGroups.find(group=>group.actionId===life.actionId),members=group?.sourceActionIds??[life.actionId];
    if(group)life={...life,stoppedAtMs:group.stoppedAtMs,termination:group.termination};
    const fact=facts.get(life.actionId),allActual=new Map(members.flatMap(id=>[...(hits.get(id)??new Map())]));
    const rejected=new Set(rejectedDamageHits.filter(hit=>members.includes(hit.actionId)).map(hit=>hit.hitKey));
    const superseded=new Set(supersededDamageHits.filter(hit=>members.includes(hit.actionId)).map(hit=>hit.hitKey));
    let expectedFacts=matchedFact(life.actionId)?[fact]:null;
    if(group&&fact?.source!=='executed-triggered-main-chain-natural-stop'){
      const memberFacts=members.map(matchedFact);
      expectedFacts=memberFacts.every(Boolean)?memberFacts:null;
    }
    const scoped=expectedFacts?.every(f=>f.damageHitScope===PROGRAM_DAMAGE_SCOPE)===true;
    const inactiveConditional=scoped&&Array.isArray(nativePassiveCasts)?expectedFacts.flatMap(f=>partitions.get(f.actionId).conditionalDamageGroups??[])
      .filter(group=>!nativePassiveCasts.some(cast=>cast.kind==='native-passive-skill-start'&&cast.id===group.castId&&
        cast.actorId===group.actorId&&cast.actionId===group.actionId&&cast.skillId===group.skillId&&cast.timeMs===group.startedAtMs&&
        cast.causedByHitKey===group.causedByHitKey&&cast.loadPolicy==='source-logic-six-load-passive-level-one'&&cast.mainSkillInterrupted===false)):[];
    const inactiveHits=new Set(inactiveConditional.flatMap(group=>group.hitKeys));
    const actual=scoped?new Map([...allActual].filter(([key])=>!actualContextual.has(key))):allActual;
    const timings=new Map((expectedFacts??[]).flatMap(f=>f.damageHitTimings??[]).map(hit=>[hit.hitKey,hit.timeMs]));
    const reference=expectedFacts?[...new Set(expectedFacts.flatMap(f=>f.damageHitKeys))].filter(key=>!rejected.has(key)&&!superseded.has(key)):null;
    const sourceExpected=expectedFacts?[...new Set(expectedFacts.flatMap(f=>scoped?partitions.get(f.actionId).program:f.damageHitKeys))].filter(key=>!rejected.has(key)&&!superseded.has(key)&&!inactiveHits.has(key)):null;
    const outside=sourceExpected?.filter(key=>Number.isFinite(observationEndMs)&&timings.get(key)>observationEndMs)??[];
    const excluded=new Set(outside),expected=sourceExpected?.filter(key=>!excluded.has(key))??null;
    const missing=expected?.filter(key=>!actual.has(key))??null;
    const natural=life.termination==='configured-frame-count';
    const stopped=['source-input-interruption','source-player-switch-stop'].includes(life.termination);
    const pending=pendingDamageActions.find(action=>members.includes(action.actionId));
    const cancelled=chargingInputs.some(input=>(input.actionId===life.actionId||input.semanticActionId===life.actionId)&&input.status==='cancelled-before-release');
    const released=stopped&&life.termination==='source-input-interruption'&&fact?.source==='executed-charging-release-source-prefix'&&
      chargingInputs.some(input=>input.actionId===life.actionId&&input.status==='source-release-resolved'&&input.timeMs===life.stoppedAtMs);
    const controlEnded=stopped&&life.sourceControlOnly===true&&expected?.length===0&&allActual.size===0;
    const status=cancelled?'charging-cancelled':pending?'unverified':natural?'natural-end':stopped&&(controlEnded||released&&expected!=null||expected?.length||expected&&(rejected.size||superseded.size))?
      (missing.length?'damage-interrupted':outside.length?'unverified':'complete-follow-through'):'unverified';
    return {actionId:life.actionId,status,expectedHitCount:expected?.length??null,
      ...(scoped?{damageHitScope:PROGRAM_DAMAGE_SCOPE,referenceHitCount:reference.length,totalObservedHitCount:allActual.size,
        contextualReferenceHitCount:new Set(expectedFacts.flatMap(f=>partitions.get(f.actionId).contextual)).size,
        contextualObservedHitCount:allActual.size-actual.size}:{}),
      ...(inactiveHits.size?{inactiveConditionalHitCount:inactiveHits.size,inactiveConditionalCastIds:inactiveConditional.map(group=>group.castId)}:{}),
      ...(controlEnded&&status==='complete-follow-through'?{completionKind:'source-control-ended'}:{}),
      ...(released&&status==='complete-follow-through'?{completionKind:'source-charging-release'}:{}),
      observedHitCount:actual.size,missingHitKeys:missing,...(rejected.size?{conditionRejectedHitCount:rejected.size}:{}),...(pending?{pendingReason:pending.reason}:{}),
      ...(superseded.size?{supersededHitCount:superseded.size}:{}),
      ...(outside.length?{outsideObservationHitCount:outside.length,outsideObservationHitKeys:outside,observationEndMs,
        ...(status==='unverified'&&!pending?{pendingReason:'damage-outside-observation-window'}:{})}:{}),
      tailContinues:Number.isFinite(life.stoppedAtMs)&&[...actual.values()].some(time=>time>life.stoppedAtMs)};
  });
}

export function projectCnFullReportActionCompletions(report,displayFacts=report.displayFacts){
  return projectCnActionCompletions({
    lifecycles:report.mainSkillLifecycles,displayFacts,deltas:report.deltas,
    pendingDamageActions:report.pendingDamageActions,rejectedDamageHits:report.rejectedDamageHits,
    triggeredSkillGroups:report.triggeredSkillGroups,supersededDamageHits:report.supersededDamageHits,
    contextualDamageHitKeys:getCnContextualDamageHitKeys({
      sourceDamageEvents:report.effects?.sourceDamageEvents,markPackets:report.effects?.commonMarkHits,
    }),
    nativePassiveCasts:report.effects?.layers,chargingInputs:report.chargingInputs,observationEndMs:report.observationEndMs,
  });
}
