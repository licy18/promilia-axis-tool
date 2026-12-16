import {CN_PUBLIC_BETA_SOURCE_ID} from '../compiler/cnSourceSnapshot';
import {getCnPendingContactFreezeBlocks,getCnSourceInputBlocks} from '../mechanics/cnInputControls';
import {cnProgramBridgeId,resolveCnSourceInterruptTarget} from '../mechanics/cnActionBridges';
import {resolveCnPlayerControlAt} from '../mechanics/cnPlayerSwitchState';
import {resolveCnSkillCooldown} from '../mechanics/cnSkillCooldown';
import {collectCnActionDamageFacts,getCnContextualDamageHitKeys,projectCnActionCompletions,projectCnStableDamageIdentities,projectCnCompletionStops,
  projectCnSemanticMainSkillGroups,collectCnActionEffectFacts,compareCnActionEffects} from './cnActionCompletions';
import {projectCnNormalContinuations} from './cnNormalContinuations';
import {stableStringify} from '../headless/canonicalSerialization';

const permissions={1:'normalAttack',2:'heavy',3:'skill2',4:'skill3'};
const empty=Object.freeze([]);
const isHeroInput=type=>Number.isInteger(type)&&Object.hasOwn(permissions,type);
const gridCeil=(time,step)=>Math.ceil(time/step)*step;
const freezeRows=rows=>Object.freeze(rows.map(Object.freeze));

export function cnHandoffNextActionKey({actorId,inputType,skillId,targetActorId,petInstanceId,
  gesture=isHeroInput(inputType)?'tap':'command',heldSinceMs}){
  return JSON.stringify([actorId,inputType,skillId,targetActorId,petInstanceId,gesture,heldSinceMs]);
}

// Build once per response. The returned reader has no simulation dependency.
// An omitted anchor uses the default query, or the sole explicit anchor.
// Require an explicit anchor when several exist without a default query.
export function indexCnHandoffGuides(guides=empty){
  const index=new Map();
  for(const guide of guides){
    const prefixes=guide.prefixKey==null?[null]:[guide.prefixKey,null];
    for(const prefixKey of prefixes){
      const key=JSON.stringify([guide.actorId,guide.actionId,guide.nextActionKey,prefixKey]);
      if(!index.has(key))index.set(key,new Map());
      index.get(key).set(guide.anchorMs??null,guide);
    }
  }
  return (actorId,actionId,nextActionKey,prefixKey=null,anchorMs)=>{
    const anchors=index.get(JSON.stringify([actorId,actionId,nextActionKey,prefixKey]));
    if(!anchors)return null;
    if(anchorMs!==undefined)return anchors.get(anchorMs)??null;
    return anchors.get(null)??(anchors.size===1?anchors.values().next().value:null);
  };
}

export function indexCnStaticHandoffHints(source){
  const index=new Map();
  for(const program of source?.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID?source.programs?.programs??[]:[]){
    const hints=program.instructions.flatMap(({behaviorType,startFrame,endFrame,sourceKey,ordinal,fields,trackMuted})=>{
      if(trackMuted===true)return [];
      const identity={startFrame,endFrame,sourceKey,ordinal};
      if(behaviorType==='ConfigEventBridgeBehaviorData'){
        const bridge=fields.bridge?.rawValue;
        if(bridge!==0&&bridge!==3)return [];
        return [{...identity,bridge,frameIndex:fields.frameIndex,dispatch:fields.interruptBehavior?.rawValue??null,
          skillId:fields.skillId??null,formIndex:fields.skillIndex??null,
          inputTypes:Object.freeze(bridge===0?[1]:[fields.allowAttack,fields.allowSkill1,fields.allowSkill2,fields.allowSkill3]
            .flatMap((allowed,index)=>allowed===true?[index+1]:[])),
          holdAttackFrames:fields.enableHoldAttack?fields.holdAttackFrames:null}];
      }
      return ['ConfigInputIgnoreData','ConfigSkillTimelineData','ConfigCreateBulletBehaviorData',
        'ConfigSummonBehaviorData','ConfigIndependentSkillBehaviorData'].includes(behaviorType)?
        [{...identity,behaviorType}]:[];
    });
    index.set(JSON.stringify([program.controlId,program.formIndex]),freezeRows(hints));
  }
  return (controlId,formIndex)=>index.get(JSON.stringify([controlId,formIndex]))??empty;
}

function point(inputAtMs,route,{frame=null,sourceKey=null,ordinal=null,evidence='observed',effectiveAtMs=inputAtMs,executingActionId}={}){
  return Object.freeze({inputAtMs,effectiveAtMs,frame,evidence,sourceKey,ordinal,route,
    ...(executingActionId?{executingActionId}:{})});
}

function addObservedWindows({life,scope,query,add,allowed,reasons,holdAttackConditions}){
  const {simulation,contract,runs,continuations}=scope;
  const next=query.next,id=life.actionId;
  const instructionTemplate=contract.automaticActionPrograms?.templates.find(t=>
    t.skillId===life.skillId&&t.program.controlId===life.controlId&&t.program.formIndex===life.formIndex);
  const instructions=instructionTemplate?.program.instructions??[];
  if(next.inputType===1)for(const window of runs.interruptWindows??[]){
    if(window.actionId!==id||window.formIndex!==life.formIndex)continue;
    const fields=instructions.find(instruction=>instruction.ordinal===window.ordinal)?.fields;
    const count=fields?.holdAttackFrames;
    if(fields?.enableHoldAttack!==true||!Number.isSafeInteger(count)||count<=0)continue;
    const updateIndex=count-1;
    const time=window.observedUpdateTimes[updateIndex];
    if(!Number.isSafeInteger(time)||time>=scope.end)continue;
    const target=resolveCnSourceInterruptTarget(fields,contract.automaticActionPrograms?.scenePolicy);
    holdAttackConditions.push({
      executingActionId:id,sourceKey:window.sourceKey,ordinal:window.ordinal,firstUpdateMs:window.observedUpdateTimes[0],
      updateCount:count,conditionalAtMs:time,frame:window.observedUpdateFrames[updateIndex],dispatchKind:window.dispatchKind,
      evidence:'static',gesture:'hold',
      targetSkillId:window.dispatchKind==='cast-source-skill'?target?.targetSkillId??null:null,
      targetFormIndex:window.dispatchKind==='cast-source-skill'?target?.targetSkillIndex??null:null,
    });
    reasons.add('hold-attack-bridge-conditional');
  }
  const windows=(runs.interruptWindows??[]).filter(w=>w.actionId===id&&w.formIndex===life.formIndex&&
    w.inputPermissions[permissions[next.inputType]]===true);
  for(const window of windows){
    if(window.dispatchKind==='unbound'){
      reasons.add('unbound-interrupt-bridge');
      continue;
    }
    const casts=window.dispatchKind==='cast-source-skill';
    if(casts&&!resolveCnSourceInterruptTarget(instructions.find(i=>i.ordinal===window.ordinal)?.fields,
      contract.automaticActionPrograms?.scenePolicy)){
      reasons.add('unbound-interrupt-target');
      continue;
    }
    window.observedUpdateTimes.forEach((time,index)=>{
      if(allowed(time))add(point(time,casts?'cast':'stop',{frame:window.observedUpdateFrames[index],...window,executingActionId:id}));
    });
  }
  if(next.inputType!==1)return;
  for(const row of continuations.filter(row=>(row.executingActionId??row.actionId)===id&&row.formIndex===life.formIndex)){
    // Cast and finite-resource repeats already carry their original window
    // Update pairs above. Read the dedicated continuation for combo/press.
    if(row.kind==='source-interrupt-normal-continuation'||row.kind==='source-resource-normal-repeat')continue;
    const instruction=instructions.find(instruction=>instruction.sourceKey===row.sourceKey);
    if(!instruction)continue;
    const times=new Set(row.timesMs);
    const lead=row.inputLeadMs??0;
    const route=lead?'hold':'combo';
    if(lead){
      if(next.gesture!=='tap')continue;
      for(const time of times)if(allowed(time-lead))add(point(time-lead,route,{...instruction,effectiveAtMs:time,executingActionId:id}));
      continue;
    }
    const bridgeId=cnProgramBridgeId(id,instruction?.ordinal);
    const clock=runs.clocks?.find(clock=>clock.actionId===id&&!clock.independentInstanceId)?.journal??[];
    // The bridge journal has an Update per native phase. Keep duplicate
    // elapsed times and pair them with the executed action clock in order.
    const counts=new Map();
    for(const row of simulation.cnActionBridges?.journal??[])
      if(row.kind==='update-begin'&&row.bridgeId===bridgeId&&times.has(row.timeMs))
        counts.set(row.timeMs,(counts.get(row.timeMs)??0)+1);
    for(const tick of clock){
      const time=tick.timeMs,count=counts.get(time)??0;
      if(!count||!allowed(time)||tick.frameIndex<instruction.startFrame||tick.frameIndex>instruction.endFrame)continue;
      add(point(time,route,{...instruction,frame:tick.frameIndex,executingActionId:id}));
      counts.set(time,count-1);
    }
    for(const [time,count] of counts)if(allowed(time))
      for(let i=0;i<count;i++)add(point(time,route,{...instruction,executingActionId:id}));
  }
}

function buildCandidates(scope,query,lives,naturalStopMs,reasons,holdAttackConditions){
  const {scenario,contract,runs,step,end}=scope;
  const {next}=query;
  const hero=isHeroInput(next.inputType);
  const root=lives[0],life=lives.at(-1);
  const sourceInputs=contract.teamInputs??contract.sourceInputSequence?.inputs??empty;
  const switchInputs=contract.teamSwitches?.inputs??contract.playerSwitches?.inputs??empty;
  const commands=contract.nativePetCommands?.commands??empty;
  const initialInput=scope.compilation.project.actions[0]?.startMs??0;
  const latestInput=Math.max(initialInput,root?.startedAtMs??0,...[...sourceInputs,...switchInputs,...commands].map(input=>input.timeMs));
  const anchor=query.anchorMs??(hero?(root?.startedAtMs??0)+Number(!!root):latestInput);
  const candidates=[];
  const switchState=runs.playerSwitchState;
  const controlledAt=time=>switchState?resolveCnPlayerControlAt(switchState,time,[time/step,1])?.actorId:scenario.actors[0]?.id;
  const allowed=time=>Number.isSafeInteger(time)&&time>=anchor&&time>=0&&time<end&&time%step===0&&
    (!hero||controlledAt(time)===next.actorId&&
      !getCnSourceInputBlocks({controls:runs.inputControls,actorId:next.actorId,timeMs:time,inputType:next.inputType}).length);
  const add=candidate=>candidates.push(candidate);
  if(hero)for(const predecessor of lives){
    const active=time=>time>predecessor.startedAtMs&&allowed(time);
    addObservedWindows({life:predecessor,scope,query,add,allowed:active,reasons,holdAttackConditions});
  }
  const start=hero&&life?naturalStopMs:anchor;
  const pet=runs.nativePetCommands;
  if(next.inputType==='switch'&&(!switchState?.roster.some(member=>member.actorId===next.targetActorId)||next.actorId===next.targetActorId)){
    reasons.add('switch-target-unavailable');return candidates;
  }
  if(next.inputType==='pet'&&!contract.nativePetCommands?.deployments.some(deployment=>
    deployment.ownerActorId===next.actorId&&next.petInstanceId===`pet:${deployment.ownerActorId}:${deployment.petId}`)){
    reasons.add('pet-instance-unavailable');return candidates;
  }
  // Outside an observed hero window, replay only at the requested boundary
  // and at state transitions. Each transition also allows a next-tick probe
  // when the underlying receipt was produced after the input phase.
  const later=new Set();
  const addBoundary=(time,following=false)=>{
    if(!Number.isFinite(time)||time<Math.max(start??0,anchor)||time>=end)return;
    later.add(gridCeil(time,step));
    if(following)later.add(gridCeil(time,step)+step);
  };
  if(start!=null){
    addBoundary(Math.max(start,anchor),!hero);
    for(const row of runs.inputControls?.ignoreWindows??[])if(row.actorId===next.actorId){
      addBoundary(row.endMs);
      if(!hero)addBoundary(row.lastBlockedAtMs==null?null:row.lastBlockedAtMs+step);
    }
    if(hero){
      addBoundary(heavyPressAt(scope,next));
      for(const row of scope.simulation.cnCooldownReadiness??[])
        if(row.actorId===next.actorId&&row.inputSkillId===next.skillId)addBoundary(row.nextReadyAtMs);
      const slotWrites=appliedSlotWrites(scope,next);
      for(const row of slotWrites)addBoundary(row.timeMs,true);
      if(slotWrites.length||configuredEnergyCost(scope,next)!==0)
        for(const row of deltasOf(scope.simulation))
          if(row.actorId===next.actorId&&row.trackKey==='selfEnergyChange'&&row.delta>0)addBoundary(row.timeMs,true);
    }else if(next.inputType==='switch'){
      for(const row of switchState.journal)if(['state-cooldown-recovered','energy-recovered'].includes(row.operation))
        addBoundary(row.timeMs);
      for(const row of runs.playerSwitchExits?.exits??[])if(row.actorId===next.targetActorId){
        addBoundary(row.leaveSkillReleaseAtMs,true);addBoundary(row.leftAtMs,true);
      }
    }else{
      for(const row of [...(pet?.hitRecovery??[]),...(pet?.markSpRecovery??[]),...(pet?.stops??[]),...(pet?.fieldEvents??[])])
        if(row.nativePetInstanceId===next.petInstanceId)addBoundary(row.timeMs,true);
      for(const row of scope.simulation.timelineCooldownReview?.windows??[])
        if(row.ownerId===next.petInstanceId&&[205,206].includes(row.slot)&&row.closed)addBoundary(row.endMs);
    }
    for(const row of switchState?.requests??[])if(row.accepted)addBoundary(row.timeMs,true);
  }
  for(const time of later){
    if(!allowed(time))continue;
    if(next.inputType==='switch'&&switchState.requests.some(request=>request.timeMs===time))continue;
    const route=hero?'idle':next.inputType;
    add(point(time,route,hero&&time===naturalStopMs?{frame:life.finalFrame,executingActionId:life.actionId}:
      {evidence:'static',effectiveAtMs:null,...(hero&&life?{executingActionId:life.actionId}:{})}));
  }
  const priority={combo:0,cast:1,hold:2,stop:3,idle:4,switch:5,pet:5};
  return candidates.sort((a,b)=>a.inputAtMs-b.inputAtMs||priority[a.route]-priority[b.route]);
}

function heavyPressAt(scope,{inputType,skillId,heldSinceMs}){
  if(inputType!==2||!Number.isSafeInteger(heldSinceMs)||heldSinceMs<0||heldSinceMs%scope.step!==0)return null;
  const rows=scope.contract.automaticActionBridges?.cooldownSources?.logicRows??[];
  const controls=new Set((scope.contract.automaticActionPrograms?.templates??[])
    .filter(template=>template.skillId===skillId).map(template=>template.program.controlId));
  const logic=rows.filter(row=>controls.has(row.skillId));
  if(logic.length!==1||logic[0].inputTriggerType!==1||!Number.isFinite(logic[0].holdTriggerTime))return null;
  let elapsed=0,ticks=0;
  const stepSeconds=Math.fround(scope.step/1000),threshold=Math.fround(Math.fround(logic[0].holdTriggerTime)*Math.fround(.001));
  while(elapsed<threshold){elapsed=Math.fround(elapsed+stepSeconds);ticks++;}
  return heldSinceMs+ticks*scope.step;
}

function sustainedPoint(scope,query,earliest,candidates,reasons){
  if(!earliest||!isHeroInput(query.next.inputType))return null;
  const {inputType,heldSinceMs}=query.next;
  if(inputType===1){
    // The normal repeated edge is a different gesture from the special
    // HoldAttackInterrupt bridge (which remains a source condition).
    if(earliest.route==='hold')return null;
    return Object.freeze({...earliest,gesture:'repeat'});
  }
  if(inputType===4){
    reasons.add('ultimate-buffer-requires-live-down-edge');
    return Object.freeze({...earliest,gesture:'buffer',evidence:'static'});
  }
  const pressAt=heavyPressAt(scope,query.next);
  if(pressAt==null)return null;
  const available=candidates.find(p=>p.inputAtMs>=pressAt&&['stop','idle'].includes(p.route));
  return available?Object.freeze({...available,inputAtMs:heldSinceMs,effectiveAtMs:available.inputAtMs,route:'hold',gesture:'hold',evidence:'static'}):null;
}

function collectScope({compilation,simulation},collectContinuations=true,observationMs){
  const scenario=compilation.scenario,contract=compilation.input.cnCombatContract,runs=simulation.cnActionProgramRuns;
  const step=contract?.automaticActionPrograms?.stepMs??contract?.independentPrograms?.stepMs;
  if(scenario.sourceSnapshot?.id!==CN_PUBLIC_BETA_SOURCE_ID||!runs||!Number.isSafeInteger(step)||step<=0)return null;
  const end=Math.min(observationMs??scenario.time.durationMs,scenario.time.durationMs);
  const lives=runs.mainSkillLifecycles??[],groups=projectCnSemanticMainSkillGroups({scenario,lifecycles:lives});
  return {compilation,simulation,scenario,contract,runs,lives,groups,step,end,
    continuations:collectContinuations?projectCnNormalContinuations({scenario,contract,simulation}):empty};
}

function observe(scope,query,prefixKey){
  const {actorId,actionId}=query;
  const next=Object.freeze({gesture:isHeroInput(query.next.inputType)?'tap':'command',...query.next});
  if(!['switch','pet'].includes(next.inputType)&&!isHeroInput(next.inputType))throw new TypeError('Unsupported CN handoff input');
  const group=scope.groups.find(group=>group.actionId===actionId);
  const members=group?.occupancyActionIds??[actionId];
  const lives=scope.lives.filter(row=>row.actorId===actorId&&members.includes(row.actionId)&&row.startedAtMs<scope.end);
  const finalLife=lives.at(-1);
  const naturalStopMs=finalLife?.sourceConfiguredStopReached&&finalLife.termination==='configured-frame-count'&&
    finalLife.stoppedAtMs<=scope.end?finalLife.stoppedAtMs:null;
  const reasons=new Set(),holdAttackConditions=[];
  const hero=isHeroInput(next.inputType);
  const anchorMatches=hero?actorId===next.actorId&&Number.isSafeInteger(next.skillId):actorId===next.actorId;
  const candidates=anchorMatches&&(!actionId||finalLife)?
    buildCandidates(scope,{...query,next},lives,naturalStopMs,reasons,holdAttackConditions):[];
  const earliest=hero?candidates[0]??null:null;
  const life=lives.find(life=>life.actionId===earliest?.executingActionId)??finalLife;
  if(!anchorMatches)reasons.add('invalid-handoff-input-owner');
  if(actionId&&!life)reasons.add('missing-executed-predecessor');
  if(life&&naturalStopMs==null)reasons.add('natural-stop-unobserved');
  if(candidates.some(candidate=>getCnPendingContactFreezeBlocks({controls:scope.runs.inputControls,
    actorId:next.actorId,timeMs:candidate.inputAtMs}).length))reasons.add('input-contact-freeze-pending');
  const sustained=sustainedPoint(scope,{...query,next},earliest,candidates,reasons);
  const guide=Object.freeze({sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID,prefixKey,actorId,actionId,anchorMs:query.anchorMs??null,
    executingActionId:life?.actionId??null,controlId:life?.controlId??null,formIndex:life?.formIndex??null,
    next,nextActionKey:cnHandoffNextActionKey(next),naturalStopMs,earliest,sustained,safe:null,
    status:candidates.length?'candidate':reasons.has('switch-target-unavailable')||reasons.has('pet-instance-unavailable')?'blocked':'unknown',
    reasons:Object.freeze([...reasons]),missingHitKeys:empty,tailContinues:null,
    ...(holdAttackConditions.length?{holdAttackConditions:freezeRows(holdAttackConditions)}:{})});
  return {guide,candidates:Object.freeze(candidates),life,group};
}

export function observeCnHandoffCandidates({result,prefixKey,query}){
  const scope=collectScope(result);
  return scope?observe(scope,query,prefixKey):null;
}

export function projectCnHandoffGuides({result,prefixKey,queries,observationMs}){
  if(!queries?.length)return empty;
  const scope=collectScope(result,queries.some(query=>query.next.inputType===1),observationMs);
  return scope?Object.freeze(queries.map(query=>observe(scope,query,prefixKey).guide)):empty;
}

// An exact direct main-player key carries the executed frame and instruction.
// Cutting that same player strictly before the receipt cannot produce the key
// through any later shell/independent instance. Optional native passives do
// not constrain the cut. This rules candidates out without assuming that
// full damage or input admission is monotone over the remaining candidates.
function requiredMainHitAt(scope,observed,reference){
  const {life,group}=observed;
  if(!life||group||!reference||reference.reason)return null;
  const prefix=`${life.actionId}:frame:`;
  const conditional=new Set((reference.fact.conditionalDamageGroups??[]).flatMap(row=>row.hitKeys));
  const required=reference.fact.programDamageHitKeys.filter(key=>!conditional.has(key));
  const directKeys=new Set(required.filter(key=>key.startsWith(prefix)));
  const template=scope.contract.automaticActionPrograms?.templates.find(row=>
    row.skillId===life.skillId&&row.program.controlId===life.controlId&&row.program.formIndex===life.formIndex);
  const injectOrdinals=new Set(template?.program.instructions.filter(row=>row.opcode==='inject-window'&&
    row.behaviorType==='ConfigInjectToTargetKeyFrameBehaviorData').map(row=>row.ordinal));
  let proof=null;
  const requireAt=(time,key)=>{
    if(!Number.isFinite(time))return;
    if(!proof||time>proof.time)proof={time,keys:new Set()};
    if(time===proof.time)proof.keys.add(key);
  };
  for(const event of scope.simulation.cnSourceDamageEvents??[]){
    if(event.actionId!==life.actionId||!directKeys.has(event.hitKey)||event.targetAdmitted!==true)continue;
    const match=/^\d+:instruction:(\d+):damage:\d+$/.exec(event.hitKey.slice(prefix.length));
    if(match&&injectOrdinals.has(Number(match[1])))requireAt(event.timeMs,event.hitKey);
  }
  for(const row of scope.runs.journal??[]){
    if(row.actionId!==life.actionId||row.controlId!==life.controlId||row.formIndex!==life.formIndex||
      row.instancePending!==false||!['summon-behavior-request','independent-skill-request'].includes(row.kind))continue;
    const kind=row.kind==='summon-behavior-request'?'summon':'independent';
    // Match only the main player's request. A detached instance may continue
    // to create its own children after the player stops.
    if(!row.id.startsWith(`${life.actionId}:${kind}:`))continue;
    for(const key of required)if(key.startsWith(`${row.id}:`))requireAt(row.timeMs,key);
  }
  return proof;
}

const deltasOf=simulation=>simulation.threeValueRuntimeProjection?.runtimeStateSnapshots?.runtimeDeltas??[];

function naturalEvidence(scope,observed){
  const {life,group,guide}=observed;
  if(!life||guide.naturalStopMs==null)return null;
  const members=group?.sourceActionIds??[life.actionId];
  const root=scope.lives.find(row=>row.actionId===guide.actionId);
  if(!root)return null;
  const simulation=scope.simulation;
  const pending=(simulation.cnPendingDamageActions??[]).find(row=>members.includes(row.actionId));
  const marks=new Map((simulation.cnCommonMarkPackets??[]).map(packet=>[packet.hitKey,packet]));
  const packets=deltasOf(simulation).filter(row=>row.trackKey==='enemyHpDamage')
    .map(row=>({...marks.get(row.hitKey),...row,damage:true}));
  const fact={actionId:root.actionId,skillId:root.skillId,formIndex:root.formIndex,
    ...(group?{source:'executed-triggered-main-chain-natural-stop'}:{}),
    ...collectCnActionDamageFacts({packets,sourceDamageEvents:simulation.cnSourceDamageEvents,
      programRuns:scope.runs,bulletRuns:simulation.cnBulletRuns},members)};
  const reason=pending?.reason??(!fact.programDamageHitKeys.length&&!root.sourceControlOnly?'no-comparable-source-damage':null);
  const effects=reason==='no-comparable-source-damage'?collectCnActionEffectFacts(simulation,root,members,scope.end):null;
  return {fact,members,reason,effects};
}

function findAdmission(scope,next,id,candidate,expected){
  const time=candidate.inputAtMs;
  if(next.inputType==='switch'){
    const request=scope.runs.playerSwitchState?.requests.find(row=>row.id===id&&row.timeMs===time);
    if(!request?.accepted||request.sourceActorId!==next.actorId||request.targetActorId!==next.targetActorId)return null;
    return {effectiveAtMs:time};
  }
  if(next.inputType==='pet'){
    const receipts=scope.runs.nativePetCommands?.receipts??[];
    const receipt=receipts.find(row=>row.kind==='native-pet-command-receipt'&&row.id===id&&row.admitted&&
      row.timeMs===time&&row.actorId===next.actorId&&row.nativePetInstanceId===next.petInstanceId);
    if(!receipt)return null;
    const signature=receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===206&&
      row.nativePetCommandId===receipt.id&&row.nativePetInstanceId===receipt.nativePetInstanceId&&row.actorId===receipt.actorId&&
      row.timeMs>=time&&row.timeMs<=scope.end);
    return {effectiveAtMs:signature?.timeMs??null};
  }
  const life=scope.lives.find(row=>row.actionId===id&&row.actorId===next.actorId);
  if(!life)return null;
  // The authored input is distinct from the actual skill chosen by a bridge.
  const input=(scope.contract.teamInputs??scope.contract.sourceInputSequence?.inputs??[]).find(row=>row.actionId===id);
  const original=scope.compilation.project.actions.find(row=>row.id===id);
  if(!input&&!original||scope.contract.teamInputs&&!input)return null;
  const authoring=scope.compilation.project.metadata?.planningAdapter?.actions?.find(row=>row.actionId===id);
  const catalog=scope.contract.nativeSkillBindings?.catalog;
  const hero=catalog?.heroesByActorId?.[next.actorId]??catalog?.hero;
  const baseSlot=next.inputType===1?hero?.attackSkill:
    String(hero?.skillList??'').split('|').map(token=>token.split('#').map(Number)).find(([slot])=>slot===next.inputType)?.[1];
  const requestedSkill=input?.skillId??authoring?.skillId??original?.skillId??baseSlot;
  if(requestedSkill!==next.skillId||input?.inputType!=null&&input.inputType!==next.inputType)return null;
  const bridge=scope.scenario.cnBridgeDerivations?.find(row=>row.actionId===id);
  const permission=scope.scenario.cnPostCounterInputDerivations?.find(row=>row.actionId===id);
  if(bridge&&candidate.route!=='hold'){
    const sourceKey=bridge.source?[
      bridge.source.assetPath,bridge.source.localId,
    ].join('|'):null;
    if(candidate.route!==(bridge.requestKind==='interrupt-cast-skill'?'cast':'combo')||
      bridge.sourceActionId!==candidate.executingActionId||sourceKey!==candidate.sourceKey||
      candidate.frame!=null&&bridge.frameIndex!==candidate.frame)return null;
  }
  if(permission&&candidate.route!=='hold'){
    const route=permission.windowSourceKey==null?'idle':'stop';
    if(candidate.route!==route||permission.windowSourceKey!==candidate.sourceKey)return null;
  }
  if(life.startedAtMs!==(candidate.effectiveAtMs??time)||
    candidate.route==='combo'&&expected?.nextSkillId!=null&&(life.skillId!==expected.nextSkillId||life.formIndex!==expected.nextSkillIndex))return null;
  return {effectiveAtMs:life.startedAtMs};
}

function replayPrefix(scope,addedActionId){
  const {project}=scope.compilation,{contract}=scope;
  const sameInput=row=>(row.actionId??row.id)!==addedActionId;
  const inputs=contract.teamInputs??[
    ...project.actions.filter(row=>row.id===project.actions[0]?.id),
    ...(contract.sourceInputSequence?.inputs??[]),
  ];
  return stableStringify({
    actors:project.actors,enemy:project.enemy,time:project.time,combatScenario:project.combatScenario,
    scene:project.metadata?.cnBossScenario,cameraPolicy:contract.inputControls?.cameraPolicy,targetAvailableAtMs:contract.targetAvailableAtMs,
    inputs:inputs.filter(sameInput),switches:(contract.teamSwitches?.inputs??contract.playerSwitches?.inputs??[]).filter(sameInput),
    normalTapInputs:(contract.normalInputGestures?.inputs??[]).filter(sameInput),
    deployments:contract.nativePetCommands?.deployments,commands:(contract.nativePetCommands?.commands??[]).filter(sameInput),
  });
}

function inspectDamage(scope,reference,guide){
  const {simulation,lives,groups,runs,end}=scope;
  const compare=projectCnActionCompletions({lifecycles:lives,displayFacts:[reference.fact],deltas:deltasOf(simulation),
    triggeredSkillGroups:groups,pendingDamageActions:simulation.cnPendingDamageActions,
    rejectedDamageHits:simulation.cnRejectedTargetDamageHits,supersededDamageHits:simulation.cnSupersededDamageHits,
    contextualDamageHitKeys:getCnContextualDamageHitKeys({sourceDamageEvents:simulation.cnSourceDamageEvents,
      markPackets:simulation.cnCommonMarkPackets}),nativePassiveCasts:runs.journal??[],
    damageIdentities:projectCnStableDamageIdentities(simulation.cnBulletRuns?.journal,reference.members),
    completionStops:projectCnCompletionStops(scope.scenario,lives),
    chargingInputs:simulation.cnActionBridges?.chargingPlans,observationEndMs:end,onlyActionId:guide.actionId})[0];
  const reason=compare?.pendingReason??(!compare||compare.expectedHitCount==null||compare.reason==='damage-evidence-unbound'?'damage-evidence-unbound':null);
  return {complete:!reason&&['complete-follow-through','natural-end'].includes(compare.status)&&
    compare.missingHitKeys?.length===0&&(compare.expectedHitCount>0||compare.completionKind==='source-control-ended'||reference.fact.programDamageHitKeys.length===0),
    reason,missing:compare?.missingHitKeys??empty,tail:compare?.tailContinues??null,compare};
}

function appliedSlotWrites(scope,next){
  return (scope.simulation.cnSkillIndices??[]).filter(row=>
    row.actorId===next.actorId&&row.slot===next.inputType&&row.applied===true);
}

function nextSlotTransition(scope,next,time){
  return Math.min(Infinity,...appliedSlotWrites(scope,next).filter(row=>row.timeMs>=time).map(row=>row.timeMs));
}

function configuredEnergyCost({contract},next){
  if(contract.actionCosts?.policy!=='source-base-sp-cost'||contract.recoveredAbyssCasts)return null;
  const skill=contract.nativeSkillBindings?.catalog?.skills.find(row=>row.skillId===next.skillId);
  const costs=new Set(skill?.levels.map(level=>level.sourceRow.spCost));
  const [cost]=costs;
  return costs.size===1&&Number.isFinite(cost)&&cost>=0?cost:null;
}

function energyRetryAt(scope,next,time){
  const slotBoundary=nextSlotTransition(scope,next,time);
  const cost=configuredEnergyCost(scope,next);
  const hasSlotHistory=appliedSlotWrites(scope,next).some(row=>row.timeMs<time);
  const snapshots=scope.simulation.threeValueRuntimeProjection?.runtimeStateSnapshots?.snapshots;
  if(cost>0&&!hasSlotHistory&&Array.isArray(snapshots)){
    const energy=snapshots.filter(row=>row.trackKey==='selfEnergyChange'&&row.energyOwnerActorId===next.actorId);
    if(energy.every(row=>row.applied&&Number.isFinite(row.after?.selfEnergy?.currentValue))){
      const eligible=energy.find(row=>row.timeMs>=time&&row.after.selfEnergy.currentValue>=cost);
      return Math.min(slotBoundary,eligible?.timeMs??Infinity);
    }
  }
  const nextGain=Math.min(Infinity,...deltasOf(scope.simulation).filter(row=>row.actorId===next.actorId&&
    row.trackKey==='selfEnergyChange'&&row.delta>0&&row.timeMs>=time).map(row=>row.timeMs));
  return Math.min(slotBoundary,nextGain);
}

function cooldownRetryAt(scope,next,time){
  const {simulation,scenario,contract,step,end}=scope;
  const row=simulation.cnCooldownReadiness?.find(row=>row.actorId===next.actorId&&row.slot===next.inputType&&
    row.inputSkillId===next.skillId&&row.skillId===next.skillId);
  if(!row||!contract.sourceSkillCooldown)return null;
  // The readiness snapshot can be later than the tested input. Recompute
  // the same native cooldown at the candidate, only while slot and pool
  // history are unambiguous. A slot write is itself a retry boundary.
  if(appliedSlotWrites(scope,next).some(value=>value.timeMs<time))return null;
  if(simulation.cnCooldownModifications?.some(value=>value.actorId===next.actorId&&
    (value.skillId==null||value.skillId===next.skillId)))return null;
  const actor=scenario.actors.find(actor=>actor.id===next.actorId);
  if(!actor)return null;
  const nextCast=Math.min(Infinity,...scenario.actions.filter(action=>action.actorId===actor.id&&action.skillId===next.skillId&&
    action.startMs>=time).map(action=>action.startMs));
  const through=Math.floor(Math.min(end,nextSlotTransition(scope,next,time),nextCast)/step)*step;
  if(through<=time)return null;
  const state=resolveCnSkillCooldown({scenario,contract,actor,skillId:next.skillId,controlId:row.controlId,timeMs:time,
    slot:next.inputType,effectTimeline:simulation.effectTimeline,findReadyUntilMs:through});
  return !state.ready?state.nextReadyAtMs??through:null;
}

// The callback appends exactly the proposed semantic input to the same
// authored prefix. It returns the canonical full-settlement run and input
// ID, or { rejected: true } for an actual planner rejection.
export async function verifyCnHandoffGuide({result,prefixKey,query,replay,cache,maxReplays}){
  const scope=collectScope(result,query.next.inputType===1);
  if(!scope)return null;
  const observed=observe(scope,query,prefixKey);
  const {guide,candidates}=observed;
  const cacheKey=JSON.stringify([prefixKey,guide.actorId,guide.actionId,guide.executingActionId,guide.formIndex,
    guide.nextActionKey,guide.anchorMs,maxReplays]);
  if(prefixKey!=null&&cache?.has(cacheKey))return cache.get(cacheKey);
  const reference=naturalEvidence(scope,observed);
  const proof=isHeroInput(guide.next.inputType)?requiredMainHitAt(scope,observed,reference):null;
  const expectedPrefix=replayPrefix(scope);
  const reasons=new Set(guide.reasons);
  if(reference?.reason)reasons.add(reference.reason);
  let earliest=null,safe=null,effectSafe=null,preservedEffects=null,checked=0,incomplete=false,missing=empty,tail=null,uncertain=false;
  let confirmedProof=false,skippedWithProof=false;
  const candidatesByTime=new Map();
  for(const candidate of candidates){
    const time=candidate.inputAtMs;
    if(!candidatesByTime.has(time))candidatesByTime.set(time,[]);
    candidatesByTime.get(time).push(candidate);
  }
  const ordered=[...candidatesByTime.values()];
  const budget=maxReplays??ordered.length;
  const usesNormalSlot=routes=>routes.every(route=>route.route==='stop'||route.route==='idle');
  const cannotKeepRequiredHit=routes=>proof!=null&&routes.every(route=>
    ['stop','cast','combo'].includes(route.route)&&route.executingActionId===observed.life.actionId&&
    route.effectiveAtMs<proof.time);
  async function probe(routes){
    checked++;
    const answer=await replay(routes[0],guide.next);
    if(answer?.rejected===true)return answer;
    const candidateScope=answer?.result&&collectScope(answer.result,false);
    if(!candidateScope||!answer.actionId||replayPrefix(candidateScope,answer.actionId)!==expectedPrefix)
      return {unavailable:true};
    for(const route of routes){
      const admission=findAdmission(candidateScope,guide.next,answer.actionId,route,
        scope.continuations.find(c=>(c.executingActionId??c.actionId)===route.executingActionId&&c.sourceKey===route.sourceKey));
      if(!admission)continue;
      const root=candidateScope.lives.find(row=>row.actionId===guide.actionId);
      const effects=admission.effectiveAtMs!=null&&root&&reference?.effects?.complete?
        compareCnActionEffects(reference.effects,collectCnActionEffectFacts(candidateScope.simulation,root,reference.members,candidateScope.end)):null;
      return {admitted:point(route.inputAtMs,route.route,{...route,evidence:'replayed',effectiveAtMs:admission.effectiveAtMs}),
        damage:admission.effectiveAtMs!=null&&reference&&!reference.reason?inspectDamage(candidateScope,reference,guide):null,effects};
    }
    return {};
  }
  for(let index=0;index<ordered.length;index++){
    const routes=ordered[index];
    // Keep the first admitted input and the last ruled-out candidate. The
    // latter retains the actual damage diagnostics at the edge of the proof.
    if(confirmedProof&&cannotKeepRequiredHit(routes)&&ordered[index+1]&&cannotKeepRequiredHit(ordered[index+1])){
      skippedWithProof=true;
      continue;
    }
    // Once admission is established, scan the finite set of observed active
    // windows if damage is still ambiguous. Only readiness probes have a
    // fixed cap. An idle endpoint cannot rule out an
    // earlier safe input on a non-monotone damage/permission path.
    if(checked>=budget||!earliest&&checked>=8){incomplete=true;break;}
    if(isHeroInput(guide.next.inputType)&&getCnPendingContactFreezeBlocks({controls:scope.runs.inputControls,
      actorId:guide.next.actorId,timeMs:routes[0].inputAtMs}).length){
      uncertain=true;
      break;
    }
    const answer=await probe(routes);
    if(answer?.rejected===true){
      if(!earliest&&usesNormalSlot(routes)){
        const time=routes[0].inputAtMs;
        if(answer.reason==='insufficient-sp'){
          const reconsiderAt=energyRetryAt(scope,guide.next,time);
          while(ordered[index+1]?.[0].inputAtMs<reconsiderAt&&usesNormalSlot(ordered[index+1]))index++;
          if(index===ordered.length-1&&reconsiderAt===Infinity)reasons.add('handoff-insufficient-sp');
        }else{
          const reconsiderAt=cooldownRetryAt(scope,guide.next,time);
          while(reconsiderAt!=null&&ordered[index+1]?.[0].inputAtMs<reconsiderAt&&usesNormalSlot(ordered[index+1]))index++;
        }
      }
      continue;
    }
    if(answer.unavailable){
      uncertain=true;
      reasons.add('replay-evidence-unavailable');
      continue;
    }
    const {admitted,damage,effects}=answer;
    if(!admitted)continue;
    earliest??=admitted;
    if(admitted.effectiveAtMs==null){
      uncertain=true;
      reasons.add('pet-signature-start-unobserved');
      continue;
    }
    if(effects){
      preservedEffects=effects;
      if(effects.status==='preserved'){
        if(!uncertain)effectSafe=admitted;
        break;
      }
      continue;
    }
    if(!damage)break;
    if(cannotKeepRequiredHit(routes)&&!damage.reason){
      confirmedProof=damage.missing.some(key=>proof.keys.has(key));
      if(!confirmedProof&&skippedWithProof){
        uncertain=true;
        reasons.add('handoff-main-hit-boundary-unproven');
      }
    }
    if(damage.reason){reasons.add(damage.reason);uncertain=true;}
    if(damage.tail&&damage.compare?.rekeyedHitKeys?.length)reasons.add('tail-continues-hit-keys-changed');
    if(damage.missing.length){
      missing=damage.missing;
      tail=damage.tail;
    }
    if(damage.complete){
      safe=admitted;tail=damage.tail;
      missing=empty;
      break;
    }
  }
  if(incomplete)reasons.add('candidate-replay-limit');
  const status=safe?(uncertain?'candidate':'verified'):
    reference?.reason||!reference||uncertain||incomplete&&!earliest?'unknown':incomplete?'candidate':earliest?'unknown':'blocked';
  const sustained=sustainedPoint(scope,query,earliest,candidates,reasons);
  const verified=Object.freeze({...guide,earliest,sustained,safe,status,reasons:Object.freeze([...reasons]),
    ...(reference?.effects?{effectSafe,preservedEffects}:{}),
    missingHitKeys:Object.freeze([...missing]),tailContinues:tail});
  if(prefixKey!=null&&!incomplete&&!uncertain)cache?.set(cacheKey,verified);
  return verified;
}
