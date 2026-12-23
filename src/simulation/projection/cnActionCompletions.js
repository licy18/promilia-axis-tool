import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

const PROGRAM_DAMAGE_SCOPE='source-program-with-contextual-after-damage';
const actuationIndices=new WeakMap();

export function projectCnStableDamageIdentities(bulletJournal=[],actionIds=null){
  if(!bulletJournal.length)return [];
  let indexed=actuationIndices.get(bulletJournal);
  if(!indexed||indexed.length!==bulletJournal.length){
    const receipts=new Map();
    for(const row of bulletJournal)if(['source-bullet-actuation-identity','source-bullet-item-identity'].includes(row.kind)){
      const key=JSON.stringify([row.kind,row.id]);
      receipts.set(key,receipts.has(key)?null:row);
    }
    const byAction=new Map();
    for(const receipt of receipts.values()){
      if(!receipt)continue;
      if(!byAction.has(receipt.actionId))byAction.set(receipt.actionId,[]);
      for(const item of receipt.items??[])byAction.get(receipt.actionId).push({
        itemInstanceId:`${receipt.id}:item:${item.index}:${item.elementId}`,
        identity:JSON.stringify([receipt.actorId,receipt.actionId,receipt.skillId,receipt.sourceIdentityPath,
          receipt.targetId,item.sourceKey,item.elementId,item.index]),
      });
      for(const leaf of receipt.leaves??[])byAction.get(receipt.actionId).push({
        hitKey:leaf.consumeElementId==null?`${receipt.id}:damage:${leaf.index}`:
          `cn-mark:${receipt.id}:consume-pack:${leaf.index}:inject:0:consumed:0`,
        identity:JSON.stringify([receipt.actorId,receipt.actionId,receipt.skillId,receipt.sourceIdentityPath,
          receipt.targetId,leaf.elementId,leaf.index,...(leaf.consumeElementId==null?[]:[leaf.consumeElementId])]),
      });
    }
    indexed={length:bulletJournal.length,byAction};
    actuationIndices.set(bulletJournal,indexed);
  }
  return [...(actionIds??indexed.byAction.keys())].flatMap(id=>indexed.byAction.get(id)??[]);
}

function indexDamageIdentityRows(rows){
  const direct=new Map(),items=new Map();
  for(const row of rows)if(row.hitKey!=null)
    direct.set(row.hitKey,direct.has(row.hitKey)?null:row.identity);
  for(const row of rows)if(row.itemInstanceId)
    items.set(row.itemInstanceId,items.has(row.itemInstanceId)?null:row.identity);
  return {get(hitKey){
    if(direct.has(hitKey))return direct.get(hitKey);
    if(!items.size)return null;
    // Item programs use the authored skill frame and instruction ordinal here.
    // The parent's receipt contains the independent bullet actuation path.
    const item=/^(.*:item:\d+:\d+):(?:loop:(\d+):)?frame:(\d+):instruction:(\d+):damage:(\d+)$/.exec(hitKey);
    const parent=item&&items.get(item[1]);
    return parent?JSON.stringify([parent,'item-program',...item.slice(2)]):null;
  }};
}

export function projectCnCompletionStops(scenario,lifecycles=[]){
  const derivations=[...(scenario?.cnBridgeDerivations??[]),...(scenario?.cnPostCounterInputDerivations??[]),
    ...(scenario?.cnTriggeredSkillDerivations??[]),...(scenario?.cnCounterDerivations??[])];
  return lifecycles.flatMap(life=>{
    if(life.termination==='source-player-switch-stop'){
      const stop=life.playerSwitchStop;
      return stop?.requestId?[{sourceActionId:life.actionId,actionId:stop.requestId,timeMs:life.stoppedAtMs}]:[];
    }
    if(life.termination!=='source-input-interruption')return [];
    const successors=derivations.filter(row=>row.sourceActionId===life.actionId&&row.timeMs===life.stoppedAtMs&&
      (row.actorId==null||row.actorId===life.actorId)&&row.actionId!==life.actionId);
    const ids=[...new Set(successors.map(row=>row.actionId))];
    return ids.length===1&&ids[0]!=null?[{sourceActionId:life.actionId,actionId:ids[0],timeMs:life.stoppedAtMs}]:[];
  });
}

export function projectCnHandoffSourceContexts(scenario,lifecycles=[]){
  const lives=new Map(lifecycles.map(life=>[life.actionId,life]));
  const actors=new Map((scenario.actors??[]).map(actor=>[actor.id,actor]));
  const authored=new Map((scenario.sourceProject?.metadata?.planningAdapter?.actions??[]).map(action=>[action.actionId,action]));
  const sources=new Map();
  for(const row of [...(scenario.cnBridgeDerivations??[]),...(scenario.cnPostCounterInputDerivations??[]),
    ...(scenario.cnTriggeredSkillDerivations??[])]){
    const life=lives.get(row.actionId),previous=lives.get(row.sourceActionId);
    if(!life||!previous||life.actorId!==previous.actorId||row.timeMs!==life.startedAtMs||life.actionId===previous.actionId)continue;
    if(!sources.has(life.actionId))sources.set(life.actionId,new Set());
    sources.get(life.actionId).add(previous.actionId);
  }
  return [...sources].flatMap(([actionId,ids])=>{
    if(ids.size!==1)return [];
    const previous=lives.get([...ids][0]);
    return [{actionId,predecessorControlId:previous.controlId,predecessorFormIndex:previous.formIndex,
      grade:actors.get(previous.actorId)?.cultivation?.grade??0,inputGesture:authored.get(actionId)?.chargeDurationMs>0?'hold':'tap'}];
  });
}

function compareDamageIdentities(expected,actual,expectedIdentity,actualIdentity,timings,stableProjection){
  if(!expected)return {missing:null,unverified:true,shiftedHitCount:0};
  const identity=(key,index)=>index.get(key)??(!stableProjection||!key.includes(':bullet:')?key:null);
  const group=(keys,index)=>{
    const byIdentity=new Map();
    for(const key of keys){
      const id=identity(key,index);
      if(!byIdentity.has(id))byIdentity.set(id,[]);
      byIdentity.get(id).push(key);
    }
    return byIdentity;
  };
  const expectedGroups=group(expected,expectedIdentity),actualGroups=group(actual.keys(),actualIdentity);
  const missing=[],unresolved=[],rekeyed=[];
  let shiftedHitCount=0;
  for(const [id,keys] of expectedGroups){
    const found=actualGroups.get(id)??[];
    if(id==null){
      unresolved.push(...keys);
    }else if(keys.length>1||found.length>1){
      unresolved.push(...keys);
    }else if(found.length){
      if(found[0]!==keys[0])rekeyed.push(keys[0]);
      if(Number.isFinite(timings.get(keys[0]))&&actual.get(found[0])!==timings.get(keys[0]))shiftedHitCount++;
    }else if(actualGroups.has(null)){
      unresolved.push(keys[0]);
    }else{
      missing.push(keys[0]);
    }
  }
  return {missing:[...missing,...unresolved],confirmedMissingCount:missing.length,
    unverified:unresolved.length>0,shiftedHitCount,rekeyed};
}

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

// These source shapes have audited non-HP outputs. Extending this list
// requires a closed source contract for the effects and their eligibility.
const effectContracts=new Map([
  [10300210,['103002047','103002087']],
  [19900812,['199008026']],
]);

export function collectCnActionEffectFacts(simulation,life,members,observationEndMs){
  const required=life.formIndex===0?effectContracts.get(life.controlId):null;
  if(!required||!Array.isArray(simulation.effectTimeline?.events))return null;
  const ids=new Set(members),events=simulation.effectTimeline.events;
  const effects=[];
  const owns=row=>ids.has(row.actionId)&&(row.sourceActorId??row.actorId)===life.actorId&&row.timeMs<=observationEndMs;
  for(const event of events){
    const {effectId,actionId,commandId,timeMs,targetId,stackBefore,stackAfter,eventType,after}=event;
    const element=/^cn-native-counter:.*\/ast_(\d+)\.asset\|\d+$/.exec(effectId??'')?.[1];
    if(!ids.has(actionId)||event.actorId!==life.actorId||!required.includes(element)||!after||timeMs>observationEndMs)continue;
    const lifetime=after.sourceIdentity?.elementLifetime;
    effects.push({kind:element==='103002047'?'resource':'effect',actionId,sourceKey:effectId,receiptId:commandId,
      elementId:Number(element),targetId,timeMs,eventType,before:stackBefore,after:stackAfter,sourceSequencePath:after.sourceSequencePath,
      modifiers:(after.modifiers??[]).map(({attributeId,bucket,valueRaw,propertyTags})=>({attributeId,bucket,valueRaw,propertyTags})),
      durationMs:lifetime?.sourceDurationMs??null,expiresAtMs:lifetime?.expiresAtMs??null});
  }
  for(const row of simulation.cnActorHealing??[])if(owns(row)&&Number.isFinite(row.requestedHealing))
    effects.push({kind:'healing',actionId:row.actionId,receiptId:row.hitKey,elementId:row.elementId,
      targetId:row.targetEntityId??row.actorId,timeMs:row.timeMs,sourceSequencePath:row.sourceSequencePath,
      requested:row.requestedHealing,applied:row.appliedHealing??Math.min(row.requestedHealing,row.maxHp-row.beforeHp)});
  for(const row of simulation.cnLayerInjections??[])if(owns(row)&&
    ['native-source-shield','native-source-player-shield'].includes(row.kind)&&Number.isFinite(row.amount))
    effects.push({kind:'shield',actionId:row.actionId,receiptId:row.id,elementId:row.elementId,
      instanceId:row.instanceId??null,targetId:row.targetEntityId??row.playerId,timeMs:row.timeMs,
      sourceSequencePath:row.sourceSequencePath,value:row.amount,capacity:row.capacity,operation:row.operation??'grant',
      durationMs:row.lifetimeReference?.sourceDurationMs??null,expiresAtMs:row.lifetimeReference?.expiresAtMs??null});
  for(const row of simulation.cnActionProgramRuns?.journal??[])if(owns(row)&&
    row.kind==='summoned-item-cast'&&row.instancePending===false&&row.instanceId)
    effects.push({kind:'summon',actionId:row.actionId,receiptId:row.id,instanceId:row.instanceId,unitId:row.unitId,
      skillId:row.skillId,targetId:row.actorId,timeMs:row.timeMs,sourceSequencePath:row.sourceSequencePath,
      expiresAtMs:row.destroyedAtMs??null});
  for(const row of simulation.cnBuffSkillIndices?.elementWindows??[])if(owns({...row,timeMs:row.startMs}))
    effects.push({kind:'stance',actionId:row.actionId,receiptId:row.applicationId,elementId:row.elementId,
      targetId:row.actorId,timeMs:row.startMs,sourceSequencePath:row.startSourceSequencePath,
      after:row.layerCount,expiresAtMs:row.endMs});
  const indices=simulation.cnSkillIndices??[];
  const durations=new Map(indices.filter(row=>row.kind==='source-original-skill-duration'&&ids.has(row.actionId))
    .map(row=>[row.id,row]));
  const ownerOf=id=>typeof id==='string'?[...ids].find(actionId=>id.startsWith(actionId+':')):null;
  for(const row of indices){
    const duration=durations.get(row.id),actionId=duration?.actionId??ownerOf(row.id);
    if(row.actorId!==life.actorId||!actionId||row.operation!=='apply'||row.applied!==true||
      !Number.isInteger(row.slot)||row.timeMs>observationEndMs)continue;
    effects.push({kind:'skill-qualification',actionId,sourceKey:row.sourceKey,receiptId:row.id,
      targetId:row.actorId,skillId:row.skillId,slot:row.slot,formIndex:row.index,timeMs:row.timeMs,
      sourceSequencePath:row.sourceSequencePath,durationMs:duration?.durationMs??null,expiresAtMs:duration?.expiresAtMs??null});
  }
  effects.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath??[],b.sourceSequencePath??[]));
  const ordered=effects.every((row,index)=>row.receiptId&&Number.isFinite(row.timeMs)&&
    (effects[index-1]?.timeMs!==row.timeMs||row.sourceSequencePath?.length&&effects[index-1].sourceSequencePath?.length&&
      compareSourceSequencePaths(effects[index-1].sourceSequencePath,row.sourceSequencePath)<0));
  const complete=required.every(element=>effects.some(row=>row.elementId===Number(element)))&&
    (life.controlId!==10300210||effects.some(row=>row.kind==='skill-qualification'&&row.slot===1&&row.formIndex===1))&&
    ordered&&!effects.some(row=>row.expiresAtMs!=null&&row.expiresAtMs>observationEndMs);
  return {effects,complete,ordered};
}

export function compareCnActionEffects(reference,actual){
  if(!reference?.complete||!actual)return null;
  // The declared lifetime belongs to the granted instance. A successor can
  // spend a granted charge or qualification, including after a same-tick grant.
  // Native freeze can defer expiration, but may not shorten the grant.
  const signature=({expiresAtMs, sourceSequencePath, ...row})=>JSON.stringify(row);
  const retained=actual.ordered&&reference.effects.length===actual.effects.length&&reference.effects.every((row,index)=>{
    const other=actual.effects[index];
    return signature(row)===signature(other)&&
      (row.expiresAtMs==null||other.expiresAtMs!=null&&other.expiresAtMs>=row.expiresAtMs);
  });
  return Object.freeze({status:retained?'preserved':'changed',evidence:'source-effect-replay',
    effects:Object.freeze((retained?actual.effects:[]).map(row=>Object.freeze({...row,
      ...(row.sourceSequencePath?{sourceSequencePath:Object.freeze([...row.sourceSequencePath])}:{}),
      ...(row.modifiers?{modifiers:Object.freeze(row.modifiers.map(modifier=>Object.freeze({...modifier,
        propertyTags:Object.freeze([...(modifier.propertyTags??[])])})))}:{})})))});
}

export function collectCnActionDamageFacts(state,actionIds){
  const ids=new Set(actionIds),packets=state.packets.filter(packet=>ids.has(packet.actionId)&&packet.damage);
  const contextual=new Set(getCnContextualDamageHitKeys({sourceDamageEvents:state.sourceDamageEvents,markPackets:packets}));
  const keys=[...new Set(packets.map(packet=>packet.hitKey))];
  const seen=new Set(),duplicateDamageHitKeys=new Set();
  for(const packet of packets){
    if(seen.has(packet.hitKey))duplicateDamageHitKeys.add(packet.hitKey);
    seen.add(packet.hitKey);
  }
  const program=new Set(keys.filter(key=>!contextual.has(key)));
  const identities=indexDamageIdentityRows(projectCnStableDamageIdentities(state.bulletRuns?.journal,ids));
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
    ...(Array.isArray(state.pendingDamageActions)?{observationComplete:!state.pendingDamageActions.some(action=>ids.has(action.actionId))}:{}),
    damageHitTimings:packets.map(packet=>({hitKey:packet.hitKey,timeMs:packet.timeMs})),damageHitKeys:keys,
    damageIdentities:[...program].flatMap(hitKey=>{
      const identity=identities.get(hitKey);
      return identity?[{hitKey,identity}]:[];
    }),
    programDamageHitKeys:[...program],contextualDamageHitKeys:keys.filter(key=>contextual.has(key)),
    ...(duplicateDamageHitKeys.size?{duplicateDamageHitKeys:[...duplicateDamageHitKeys]}:{}),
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
export function projectCnActionCompletions({lifecycles=[],displayFacts=[],deltas=[],pendingDamageActions=[],rejectedDamageHits=[],supersededDamageHits=[],triggeredSkillGroups=[],chargingInputs=[],contextualDamageHitKeys=[],nativePassiveCasts,observationEndMs,damageIdentities=[],completionStops=[],onlyActionId}={}){
  const facts=new Map(displayFacts.map(f=>[f.actionId,f]));
  const partitions=new Map(displayFacts.map(f=>[f.actionId,partitionDamageFact(f)]));
  const actualContextual=new Set(contextualDamageHitKeys);
  const actualIdentities=indexDamageIdentityRows(damageIdentities);
  const stops=new Map(completionStops.map(row=>[row.sourceActionId,row]));
  const livesById=new Map(lifecycles.map(life=>[life.actionId,life]));
  const matchedFact=id=>{const f=facts.get(id),life=livesById.get(id);
    return f&&life&&f.skillId===life.skillId&&f.formIndex===life.formIndex&&partitions.get(id)?f:null;};
  const hits=new Map(),duplicates=new Map();
  for(const delta of deltas)if(delta.trackKey==='enemyHpDamage'&&delta.hitKey){
    if(!hits.has(delta.actionId))hits.set(delta.actionId,new Map());
    const actionHits=hits.get(delta.actionId);
    if(actionHits.has(delta.hitKey)){
      if(!duplicates.has(delta.actionId))duplicates.set(delta.actionId,new Set());
      duplicates.get(delta.actionId).add(delta.hitKey);
    }
    actionHits.set(delta.hitKey,delta.timeMs);
  }
  return (onlyActionId==null?lifecycles:lifecycles.filter(life=>life.actionId===onlyActionId)).map(life=>{
    const group=triggeredSkillGroups.find(group=>group.actionId===life.actionId),members=group?.sourceActionIds??[life.actionId];
    if(group)life={...life,stoppedAtMs:group.stoppedAtMs,termination:group.termination};
    const fact=facts.get(life.actionId),allActual=new Map(),duplicatedRaw=new Set();
    for(const id of members){
      for(const key of duplicates.get(id)??[])duplicatedRaw.add(key);
      for(const [key,time] of hits.get(id)??[]){
        if(allActual.has(key))duplicatedRaw.add(key);
        allActual.set(key,time);
      }
    }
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
    const ambiguousActual=[...duplicatedRaw].some(key=>actual.has(key));
    const timings=new Map((expectedFacts??[]).flatMap(f=>f.damageHitTimings??[]).map(hit=>[hit.hitKey,hit.timeMs]));
    const reference=expectedFacts?[...new Set(expectedFacts.flatMap(f=>f.damageHitKeys))].filter(key=>!rejected.has(key)&&!superseded.has(key)):null;
    const sourceExpected=expectedFacts?[...new Set(expectedFacts.flatMap(f=>scoped?partitions.get(f.actionId).program:f.damageHitKeys))].filter(key=>!rejected.has(key)&&!superseded.has(key)&&!inactiveHits.has(key)):null;
    const outside=sourceExpected?.filter(key=>Number.isFinite(observationEndMs)&&timings.get(key)>observationEndMs)??[];
    const excluded=new Set(outside),expected=sourceExpected?.filter(key=>!excluded.has(key))??null;
    const expectedIdentities=new Map((expectedFacts??[]).flatMap(f=>f.damageIdentities??[]).map(row=>[row.hitKey,row.identity]));
    const ambiguousReference=expectedFacts?.some(f=>f.duplicateDamageHitKeys?.some(key=>expected?.includes(key)));
    const {missing,confirmedMissingCount=0,unverified,shiftedHitCount,rekeyed=[]}=ambiguousActual||ambiguousReference?
      {missing:expected,unverified:true,shiftedHitCount:0}:compareDamageIdentities(
        expected,actual,expectedIdentities,actualIdentities,timings,expectedFacts?.some(f=>Array.isArray(f.damageIdentities)));
    const natural=life.termination==='configured-frame-count';
    const stopped=['source-input-interruption','source-player-switch-stop'].includes(life.termination);
    const pending=pendingDamageActions.find(action=>members.includes(action.actionId));
    const cancelled=chargingInputs.some(input=>(input.actionId===life.actionId||input.semanticActionId===life.actionId)&&input.status==='cancelled-before-release');
    const released=stopped&&life.termination==='source-input-interruption'&&fact?.source==='executed-charging-release-source-prefix'&&
      chargingInputs.some(input=>input.actionId===life.actionId&&input.status==='source-release-resolved'&&input.timeMs===life.stoppedAtMs);
    const controlEnded=stopped&&life.sourceControlOnly===true&&expected?.length===0&&allActual.size===0;
    const status=cancelled?'charging-cancelled':pending?'unverified':natural?'natural-end':stopped&&(controlEnded||released&&expected!=null||expected?.length||expected&&(rejected.size||superseded.size))?
      (unverified?'unverified':confirmedMissingCount>0?'damage-interrupted':outside.length?'unverified':'complete-follow-through'):'unverified';
    const stop=stopped?stops.get(group?.finalActionId??life.actionId):null;
    const verifiedStop=status==='complete-follow-through'&&stop?.timeMs===life.stoppedAtMs;
    const reason=pending?.reason??(unverified?'damage-evidence-unbound':
      status==='damage-interrupted'?'source-damage-missing':outside.length?'damage-outside-observation-window':
      shiftedHitCount?'source-damage-shifted':null);
    return {actionId:life.actionId,status,expectedHitCount:expected?.length??null,
      ...(scoped?{damageHitScope:PROGRAM_DAMAGE_SCOPE,referenceHitCount:reference.length,totalObservedHitCount:allActual.size,
        contextualReferenceHitCount:new Set(expectedFacts.flatMap(f=>partitions.get(f.actionId).contextual)).size,
        contextualObservedHitCount:allActual.size-actual.size}:{}),
      ...(inactiveHits.size?{inactiveConditionalHitCount:inactiveHits.size,inactiveConditionalCastIds:inactiveConditional.map(group=>group.castId)}:{}),
      ...(controlEnded&&status==='complete-follow-through'?{completionKind:'source-control-ended'}:{}),
      ...(released&&status==='complete-follow-through'?{completionKind:'source-charging-release'}:{}),
      observedHitCount:actual.size,missingHitKeys:missing,confirmedMissingCount:status==='damage-interrupted'?confirmedMissingCount:0,
      shiftedHitCount,...(rekeyed.length?{rekeyedHitKeys:rekeyed}:{}),reason,
      interruptedByActionId:stop?.actionId??null,stoppedAtMs:life.stoppedAtMs??null,
      safeInputAtMs:verifiedStop?stop.timeMs:null,safeEvidence:verifiedStop?'observed-source-stop-and-matched-hits':null,
      ...(rejected.size?{conditionRejectedHitCount:rejected.size}:{}),...(pending?{pendingReason:pending.reason}:{}),
      ...(superseded.size?{supersededHitCount:superseded.size}:{}),
      ...(outside.length?{outsideObservationHitCount:outside.length,outsideObservationHitKeys:outside,observationEndMs,
        ...(status==='unverified'&&!pending?{pendingReason:'damage-outside-observation-window'}:{})}:{}),
      tailContinues:Number.isFinite(life.stoppedAtMs)&&[...actual.values()].some(time=>time>life.stoppedAtMs)};
  });
}

export function projectCnFullReportActionCompletions(report,displayFacts=report?.displayFacts){
  if(!Array.isArray(report?.deltas)){
    return Array.isArray(report?.actionCompletions)?report.actionCompletions:undefined;
  }
  return projectCnActionCompletions({
    lifecycles:report.mainSkillLifecycles,displayFacts,deltas:report.deltas,
    pendingDamageActions:report.pendingDamageActions,rejectedDamageHits:report.rejectedDamageHits,
    triggeredSkillGroups:report.triggeredSkillGroups,supersededDamageHits:report.supersededDamageHits,
    contextualDamageHitKeys:getCnContextualDamageHitKeys({
      sourceDamageEvents:report.effects?.sourceDamageEvents,markPackets:report.effects?.commonMarkHits,
    }),
    nativePassiveCasts:report.effects?.layers,chargingInputs:report.chargingInputs,observationEndMs:report.observationEndMs,
    damageIdentities:report.damageIdentities,completionStops:report.completionStops,
  });
}
