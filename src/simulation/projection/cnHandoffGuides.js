import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_SOURCE_ID} from '../compiler/cnSourceSnapshot';

const isHandoffSource=id=>id===CN_PUBLIC_BETA_SOURCE_ID||id===CN_LIVE_35102511_SOURCE_ID;
import {getCnPendingContactFreezeBlocks,getCnSourceInputBlocks} from '../mechanics/cnInputControls';
import {resolveCnLiveDodgeRecoverBlock} from '../mechanics/cnGroundDodge';
import {cnProgramBridgeId,resolveCnSourceInterruptTarget} from '../mechanics/cnActionBridges';
import {resolveCnPlayerControlAt} from '../mechanics/cnPlayerSwitchState';
export {withCnHandoffProbe} from '../mechanics/cnHandoffProbe';
import {collectCnActionDamageFacts,getCnContextualDamageHitKeys,projectCnActionCompletions,projectCnStableDamageIdentities,projectCnCompletionStops,
  projectCnSemanticMainSkillGroups,collectCnActionEffectFacts,compareCnActionEffects} from './cnActionCompletions';
import {projectCnNormalContinuations} from './cnNormalContinuations';
import {stableStringify} from '../headless/canonicalSerialization';

const permissions={1:'normalAttack',2:'heavy',3:'skill2',4:'skill3',7:'dodge',11:'jump',209:'counter'};
const empty=Object.freeze([]);
// The public planning contract uses 101/301 for the two library actions,
// while the native input compiler consumes their 7/11 permission slots.
// Keep both spellings accepted at this read-only boundary.
const normalizeHeroInputType=type=>type===101?7:type===301?11:type;
const isHeroInput=type=>Number.isInteger(type)&&Object.hasOwn(permissions,normalizeHeroInputType(type));
const permissionFor=type=>permissions[normalizeHeroInputType(type)];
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
  for(const program of isHandoffSource(source?.sourceSnapshotId)?source.programs?.programs??[]:[]){
    const hints=program.instructions.flatMap(({behaviorType,startFrame,endFrame,sourceKey,ordinal,fields,trackMuted})=>{
      if(trackMuted===true)return [];
      const identity={startFrame,endFrame,sourceKey,ordinal};
      if(behaviorType==='ConfigEventBridgeBehaviorData'){
        const bridge=fields.bridge?.rawValue;
        if(bridge!==0&&bridge!==3)return [];
        return [{...identity,bridge,frameIndex:fields.frameIndex,dispatch:fields.interruptBehavior?.rawValue??null,
          skillId:fields.skillId??null,formIndex:fields.skillIndex??null,
          inputTypes:Object.freeze(bridge===0?[1]:[
            ...[fields.allowAttack,fields.allowSkill1,fields.allowSkill2,fields.allowSkill3]
              .flatMap((allowed,index)=>allowed===true?[index+1]:[]),
            ...(source.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID?
              [[101,fields.allowDodge],[209,fields.allowCountermeasuresSkill],[301,fields.allowJump]]
                .flatMap(([slot,allowed])=>allowed===true?[slot]:[]):[]),
          ]),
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
    w.inputPermissions[permissionFor(next.inputType)]===true);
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
  const dodgeRecoverBlock=hero&&normalizeHeroInputType(next.inputType)===7&&life
    ?resolveCnLiveDodgeRecoverBlock({scenario,contract,programRuns:runs,
      parent:scenario.actions?.find(action=>action.id===life.actionId),timeMs:life.startedAtMs})
    :null;
  const controlledAt=time=>switchState?resolveCnPlayerControlAt(switchState,time,[time/step,1])?.actorId:scenario.actors[0]?.id;
  const allowed=time=>Number.isSafeInteger(time)&&time>=anchor&&time>=0&&time<end&&time%step===0&&
    (!hero||controlledAt(time)===next.actorId&&
      (!dodgeRecoverBlock||time>=dodgeRecoverBlock.readyAtMs)&&
      !getCnSourceInputBlocks({controls:runs.inputControls,actorId:next.actorId,timeMs:time,
        inputType:normalizeHeroInputType(next.inputType)}).length);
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
      const slotWrites=appliedSlotWrites(scope,next);
      for(const row of slotWrites)addBoundary(row.timeMs,true);
    }else if(next.inputType==='switch'){
      // Switches do not have a hero interrupt window. Probe the observed
      // damage edges and natural stop, independently of resource recovery.
      const predecessorIds=new Set(lives.map(row=>row.actionId));
      for(const row of scope.simulation.cnSourceDamageEvents??[])
        if(predecessorIds.has(row.actionId)&&row.targetAdmitted===true)addBoundary(row.timeMs,true);
      addBoundary(naturalStopMs);
      for(const row of runs.inputControls?.cameraWindows??[])
        if(row.actorId===next.actorId&&row.active)addBoundary(row.endMs,true);
      for(const row of runs.playerSwitchExits?.exits??[])if(row.actorId===next.targetActorId){
        addBoundary(row.leaveSkillReleaseAtMs,true);addBoundary(row.leftAtMs,true);
      }
    }else{
      for(const row of [...(pet?.stops??[]),...(pet?.fieldEvents??[])])
        if(row.nativePetInstanceId===next.petInstanceId)addBoundary(row.timeMs,true);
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
  const sourceSnapshotId=scenario.sourceSnapshot?.id;
  if(!isHandoffSource(sourceSnapshotId)||!runs||!Number.isSafeInteger(step)||step<=0)return null;
  const end=Math.min(observationMs??scenario.time.durationMs,scenario.time.durationMs);
  const lives=runs.mainSkillLifecycles??[],groups=projectCnSemanticMainSkillGroups({scenario,lifecycles:lives});
  return {compilation,simulation,scenario,contract,runs,lives,groups,step,end,sourceSnapshotId,
    continuations:collectContinuations?projectCnNormalContinuations({scenario,contract,simulation}):empty};
}

function observe(scope,query,prefixKey){
  const {actorId,actionId}=query;
  const next=Object.freeze({gesture:isHeroInput(query.next.inputType)?'tap':'command',...query.next});
  if(!['switch','pet'].includes(next.inputType)&&!isHeroInput(next.inputType))throw new TypeError('Unsupported CN handoff input');
  const tactical=isHeroInput(next.inputType)&&[7,11,209,101,301].includes(next.inputType);
  if(tactical&&scope.sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID)throw new TypeError('Unsupported CN handoff input');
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
  const guide=Object.freeze({sourceSnapshotId:scope.sourceSnapshotId,prefixKey,actorId,actionId,anchorMs:query.anchorMs??null,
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
  const life=observed.group
    ?scope.lives.find(row=>row.actionId===observed.group.finalActionId)
    :observed.life;
  if(!life||!reference||reference.reason)return null;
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
    if(!proof||time>proof.time)proof={time,actionId:life.actionId,keys:new Set()};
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
  const catalog=scope.contract.nativeSkillBindings?.catalog;
  const hero=catalog?.heroesByActorId?.[root.actorId]??catalog?.hero;
  const controlSlots=String(hero?.skillList??'').split('|').map(token=>token.split('#').map(Number));
  const tacticalControl=scope.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&
    controlSlots.some(([slot,id])=>[101,102,209].includes(slot)&&id===root.skillId)&&!fact.programDamageHitKeys.length&&!pending;
  const controlFacts=tacticalControl?collectTacticalControlFacts(scope,members):null;
  const reason=pending?.reason??(!fact.programDamageHitKeys.length&&!root.sourceControlOnly&&!controlFacts?'no-comparable-source-damage':null);
  const effects=reason==='no-comparable-source-damage'?collectCnActionEffectFacts(simulation,root,members,scope.end):null;
  return {fact,members,reason,effects,controlFacts};
}

// A grounded dodge / fixed-target parry need not produce HP packets. The
// replay must retain its actual source receipts rather than infer damage
// preservation from an empty hit count. Visual motion is outside this fixed
// target reference. An unresolved combat output remains uncertified.
function collectTacticalControlFacts(scope,members){
  const ids=new Set(members),owns=row=>ids.has(row.actionId??row.sourceActionId);
  const simulation=scope.simulation;
  if((simulation.cnPendingDamageActions??[]).some(owns))return null;
  const receipts=(scope.runs.receipts??[]).filter(owns);
  const effects=(simulation.effectTimeline?.events??[]).filter(row=>owns(row)&&row.after!=null);
  const native=(simulation.cnLayerInjections??[]).filter(row=>owns(row)&&
    row.kind!=='native-owner-after-skill-event'&&row.kind!=='native-owner-before-skill-event');
  const counters=(simulation.cnNativeCounters??[]).filter(owns);
  return stableStringify({receipts,effects,native,counters});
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
  const nativeSlot=next.inputType===7?101:next.inputType===11?301:next.inputType;
  const baseSlot=next.inputType===1?hero?.attackSkill:
    nativeSlot===301
      ? String(hero?.aerialSkillList??'').split('|').map(token=>token.split('#').map(Number)).find(([slot])=>slot===301)?.[1]
      : String(hero?.skillList??'').split('|').map(token=>token.split('#').map(Number)).find(([slot])=>slot===nativeSlot)?.[1];
  const requestedSkill=input?.skillId??authoring?.skillId??original?.skillId??baseSlot;
  if(requestedSkill!==next.skillId||input?.inputType!=null&&normalizeHeroInputType(input.inputType)!==normalizeHeroInputType(next.inputType))return null;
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
  const cannotKeepRequiredHit=routes=>proof!=null&&routes.every(route=>
    ['stop','cast','combo'].includes(route.route)&&route.executingActionId===proof.actionId&&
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
      const controlComplete=reference?.controlFacts!=null&&
        collectTacticalControlFacts(candidateScope,reference.members)===reference.controlFacts&&
        candidateScope.lives.find(row=>row.actionId===guide.actionId)?.playerStopApplied===true;
      return {admitted:point(route.inputAtMs,route.route,{...route,evidence:'replayed',effectiveAtMs:admission.effectiveAtMs}),
        damage:admission.effectiveAtMs!=null&&reference&&!reference.reason?
          reference.controlFacts!=null?{complete:controlComplete,reason:null,missing:empty,tail:null}:inspectDamage(candidateScope,reference,guide):null,effects};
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
    // Limit unresolved admission. Once admitted, scan the observed active
    // windows for damage evidence. An idle endpoint cannot rule out an
    // earlier safe input on a non-monotone damage or permission path.
    const tacticalProbe=scope.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&[7,11,209,101,301].includes(guide.next.inputType);
    if(checked>=budget||!tacticalProbe&&guide.next.inputType!=='switch'&&!earliest&&checked>=8){incomplete=true;break;}
    if(isHeroInput(guide.next.inputType)&&getCnPendingContactFreezeBlocks({controls:scope.runs.inputControls,
      actorId:guide.next.actorId,timeMs:routes[0].inputAtMs}).length){
      uncertain=true;
      break;
    }
    const answer=await probe(routes);
    if(answer?.rejected===true)continue;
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
    if(damage.complete&&(guide.next.inputType==='pet'||guide.naturalStopMs==null||admitted.inputAtMs<=guide.naturalStopMs)){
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
