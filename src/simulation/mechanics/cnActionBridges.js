import {createBufferedActionInputInstance,dispatchBufferedActionInput,beginBufferedActionInputUpdate,finishBufferedActionInputUpdate} from '../../domain/actionInputSemantics';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {createCnNormalTapReference} from '../../domain/actionInputSemantics';
import {getCnSourceInputBlocks} from './cnInputControls';
import {resolveCnPlayerControlAt} from './cnPlayerSwitchState';
import {isCnLive35102511Build} from '../compiler/cnSourceSnapshot';

export const cnProgramBridgeId=(actionId,ordinal)=>`program-bridge:${JSON.stringify([actionId,ordinal])}`;

// The held Attack key reads the actual Skill1 slot, not its normal-attack
// destination. Query the same executed slot state used by source admission.
function resolveNormalPressSlot({scenario,contract,state,action,timeMs}){
  const stepMs=contract.normalInputGestures?.stepMs;
  if(!Number.isSafeInteger(stepMs)||stepMs<=0||stepMs!==contract.automaticActionPrograms?.stepMs)return null;
  const catalog=contract.nativeSkillBindings?.catalog,hero=catalog?.heroesByActorId?.[action.actorId]??catalog?.hero;
  const fallbackSkillId=String(hero?.skillList??'').split('|').map(value=>value.split('#').map(Number)).find(value=>value[0]===2)?.[1];
  if(!Number.isSafeInteger(fallbackSkillId))return null;
  const path=contract.independentPrograms?.policy==='preloaded-shared-world-reference'?[timeMs/stepMs,1,scenario.actions.length]:[scenario.actions.length,0];
  const skillId=state.skillIndices.resolveSlot({actorId:action.actorId,slot:2,fallbackSkillId,timeMs,sourceSequencePath:path});
  const controls=new Set((contract.automaticActionPrograms?.templates??[]).filter(template=>template.ownerKey===`hero:${action.actor.characterId}`&&
    template.skillId===skillId).map(template=>template.program.controlId));
  if(controls.size!==1)return null;
  const [controlId]=controls,rows=(contract.automaticActionBridges?.cooldownSources?.logicRows??[]).filter(row=>row.skillId===controlId);
  if(rows.length!==1||rows[0].inputTriggerType!==1||!Number.isFinite(rows[0].holdTriggerTime)||
      Math.fround(stepMs/1000)<Math.fround(Math.fround(rows[0].holdTriggerTime)*Math.fround(.001)))return null;
  return {skillId,controlId,stepMs};
}

function normalDownAllowed({contract,state,action,timeMs}){
  if(getCnSourceInputBlocks({controls:state.programRuns.inputControls,actorId:action.actorId,timeMs,inputType:1}).length)return false;
  const life=state.programRuns.mainSkillLifecycles.find(life=>life.actionId===action.id);
  if(life?.sourceConfiguredStopReached&&life.stoppedAtMs<=timeMs||life?.playerStopApplied&&life.stoppedAtMs<timeMs)return true;
  if(state.programRuns.interruptWindows.some(window=>window.actionId===action.id&&window.inputPermissions.normalAttack&&window.observedUpdateTimes.includes(timeMs)))return true;
  const form=state.programRuns.formSelections?.find(selection=>selection.actionId===action.id)?.formIndex;
  const ids=new Set((contract.automaticActionPrograms?.templates??[]).filter(template=>template.skillId===action.skillId&&template.program.formIndex===form)
    .flatMap(template=>template.program.instructions.filter(instruction=>instruction.fields?.bridge?.rawValue===0).map(instruction=>cnProgramBridgeId(action.id,instruction.ordinal))));
  return state.actionBridges.journal.some(row=>row.kind==='update-begin'&&row.timeMs===timeMs&&ids.has(row.bridgeId));
}

// A semantic action begins at the admitted Press. The preceding Down did not
// cast a skill; retain it as an input receipt, never invent a zero-body skill.
export function resolveCnNormalPressOnlyInput({scenario,contract,state,action,timeMs}){
  const slot=resolveNormalPressSlot({scenario,contract,state,action,timeMs});if(!slot)return null;
  const downTimeMs=timeMs-slot.stepMs;
  if(downTimeMs<action.startMs||normalDownAllowed({contract,state,action,timeMs})||normalDownAllowed({contract,state,action,timeMs:downTimeMs}))return null;
  if(!state.programRuns.interruptWindows.some(window=>window.actionId===action.id&&window.inputPermissions.heavy&&window.observedUpdateTimes.includes(timeMs))||
      getCnSourceInputBlocks({controls:state.programRuns.inputControls,actorId:action.actorId,timeMs,inputType:2}).length)return null;
  const control=state.programRuns.playerSwitchState??contract.teamSwitchState?.state;
  if(control&&[downTimeMs,timeMs].some(time=>resolveCnPlayerControlAt(control,time,
    contract.independentPrograms?.policy==='preloaded-shared-world-reference'?[time/slot.stepMs,1,scenario.actions.length]:null)?.actorId!==action.actorId))return null;
  return {...slot,inputGesture:{...createCnNormalTapReference({downTimeMs,pressTimeMs:timeMs,stepMs:slot.stepMs}),downCast:'rejected-no-skill'}};
}

// EventBridgeBehavior.OnEvent resolves a zero movement vector independently
// of target lock. Directional input remains outside this scene reference.
export function resolveCnSourceInterruptTarget(fields,scenePolicy){
  if(!Number.isSafeInteger(fields?.skillId)||fields.skillId<=0||
      !Number.isSafeInteger(fields.skillIndex)||fields.skillIndex<0)return null;
  if(fields.baseOnInput){
    if(!['stationary-single-target-assumed-hit','source-keyframe-contact-admission'].includes(scenePolicy))return null;
    return {targetSkillId:fields.skillId+(fields.inputToIndex?0:4),targetSkillIndex:fields.inputToIndex?4:0,
      inputTargetReference:{policy:'source-zero-movement-input',movementInput:{x:0,y:0},inputToIndex:fields.inputToIndex===true}};
  }
  return {targetSkillId:fields.skillId,targetSkillIndex:fields.skillIndex};
}

// InterruptSkill windows configure input permissions. They are not the
// ContinuousAttack successor protocol below; skillId also supplies UI notice.
export function projectCnInterruptWindows(operations=[]) {
  const groups=new Map();
  for(const op of operations)if(op.instruction?.behaviorType==='ConfigEventBridgeBehaviorData'&&op.instruction.fields.bridge?.rawValue===3) {
    const key=JSON.stringify([op.actionId,op.ordinal,op.formIndex,op.independentInstanceId??null]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(op);
  }
  return [...groups].map(([id,ops])=>{
    const start=ops.find(o=>o.phase==='start'),end=ops.find(o=>o.phase==='end'),i=ops[0].instruction,f=i.fields;
    return {id,actionId:ops[0].actionId,ordinal:i.ordinal,formIndex:ops[0].formIndex,sourceKey:i.sourceKey,
      startFrame:i.startFrame,endFrame:i.endFrame,startMs:start?.timeMs??null,endMs:end?.timeMs??null,
      heavyInputAllowed:f.allowSkill1===true,heavySlot:2,interruptBehavior:f.interruptBehavior?.rawValue,
      inputPermissions:Object.fromEntries(Object.entries({normalAttack:f.allowAttack,heavy:f.allowSkill1,skill2:f.allowSkill2,skill3:f.allowSkill3,
        move:f.allowMove,jump:f.allowJump,dodge:f.allowDodge,joint:f.allowJointStrikeSkill,counter:f.allowCountermeasuresSkill}).filter(([,v])=>typeof v==='boolean')),
      dispatchKind:f.interruptBehavior?.rawValue===0?'stop-current-skill':f.interruptBehavior?.rawValue===1?'cast-source-skill':'unbound',
      nextSkillFromWindow:f.interruptBehavior?.rawValue===1,
      releaseCheckBypassed:f.interruptBehavior?.rawValue===1,sourceSkillId:f.skillId,sourceSkillIndex:f.skillIndex,
      observedUpdateTimes:ops.filter(o=>o.phase==='update'&&o.executionAllowed).map(o=>o.timeMs),
      observedUpdateFrames:ops.filter(o=>o.phase==='update'&&o.executionAllowed).map(o=>o.frameIndex),
      status:'observed-interrupt-window',successorExecutionPending:true};
  });
}

import {isCnRuntimeBuild} from '../compiler/cnSourceSnapshot';

export function bindCnProgramBridges({scenario,operations,binding}) {
  if(typeof binding?.initialReady!=='boolean'||!Array.isArray(binding.inputs))
    throw new Error('CN automatic bridges require explicit initial readiness and routed inputs');
  const groups=new Map(),handled=new Set(),used=new Set(),bridges=[];
  const continuousInputs=binding.inputs.filter(i=>i.skillEventType!==3&&i.skillEventType!==4).map(input=>{
    if(input.routing==null)return input;
    if(input.routing!=='active-continuous-bridge'||input.ordinal!=null)
      throw new Error('CN semantic normal input requires active continuous routing without ordinal');
    const observed=operations.filter(o=>o.actionId===input.actionId&&o.timeMs===input.timeMs&&o.phase==='update'&&o.executionAllowed&&
      o.instruction?.behaviorType==='ConfigEventBridgeBehaviorData'&&o.instruction.fields.bridge?.rawValue===0);
    const ordinals=[...new Set(observed.map(o=>o.ordinal))];
    if(ordinals.length!==1){
      const windows=new Map();
      for(const operation of operations)if(operation.actionId===input.actionId&&operation.phase==='update'&&operation.executionAllowed&&
        operation.instruction?.behaviorType==='ConfigEventBridgeBehaviorData'&&operation.instruction.fields.bridge?.rawValue===0){
        if(!windows.has(operation.ordinal))windows.set(operation.ordinal,[]);windows.get(operation.ordinal).push(operation.timeMs);
      }
      const ranges=[...windows].map(([ordinal,times])=>`${ordinal}:${Math.min(...times)}..${Math.max(...times)}ms`).join(', ')||'none';
      throw new Error(`CN semantic normal input requires one observed active bridge (${input.actionId}@${input.timeMs}ms; observed ${ranges})`);
    }
    return {...input,ordinal:ordinals[0]};
  });
  const interruptRequests=compileCnHeavyInterruptRequests({scenario,operations,inputs:binding.inputs.filter(i=>i.skillEventType===3),cooldownSources:binding.cooldownSources,
    scenePolicy:binding.scenePolicy});
  const charging=compileCnChargingInputRequests({scenario,operations,inputs:binding.inputs.filter(i=>i.skillEventType===4)});
  for(const op of operations) if(op.instruction?.behaviorType==='ConfigEventBridgeBehaviorData'&&op.instruction.fields.bridge?.rawValue===0) {
    const key=JSON.stringify([op.actionId,op.ordinal]);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(op);
  }
  for(const [key,ops] of groups) {
    const starts=ops.filter(o=>o.phase==='start'),ends=ops.filter(o=>o.phase==='end');
    if(starts.length!==1||ends.length!==1) throw new Error('CN automatic bridge requires observed Start and End/interrupt');
    const start=starts[0],end=ends[0],i=start.instruction,f=i.fields;
    const action=scenario.actions.find(a=>a.id===start.actionId);
    if(!action||!start.executionAllowed) throw new Error('CN automatic bridge requires admitted action start');
    const split=i.sourceKey.lastIndexOf('|'),events=[];
    let first=true;
    for(const op of ops.filter(o=>o.phase==='update')) {
      if(!op.executionAllowed) throw new Error('CN automatic bridge suspended update routing is not bound');
      const base={timeMs:op.timeMs,frame:op.frameIndex};
      events.push({...base,kind:'update-begin',sourceSequencePath:[...op.sourceSequencePath,0]});
      continuousInputs.forEach((input,index)=>{
        if(input.actionId!==action.id||input.ordinal!==i.ordinal||input.timeMs!==op.timeMs||used.has(index)) return;
        if(continuousInputs.some((v,j)=>j!==index&&v.actionId===input.actionId&&v.ordinal===input.ordinal&&v.timeMs===input.timeMs))
          throw new Error('CN automatic bridge duplicate routed input');
        events.push({...base,kind:'input',skillEventType:0,sourceSequencePath:[...op.sourceSequencePath,1,index]});used.add(index);
      });
      if(first) events.push({kind:'update-end',timeMs:op.timeMs,sourceSequencePath:[...op.sourceSequencePath,2]});
      first=false;
    }
    events.push({kind:'end',timeMs:end.timeMs,sourceSequencePath:end.sourceSequencePath});
    bridges.push({id:cnProgramBridgeId(action.id,i.ordinal),build:scenario.build??'2160028',actorId:action.actorId,actionId:action.id,startMs:start.timeMs,
      initialReady:binding.initialReady,formIndex:start.formIndex,
      behavior:{source:{type:i.behaviorType,assetPath:i.sourceKey.slice(0,split),localId:i.sourceKey.slice(split+1)},data:{fields:f}},
      occurrence:{sourceKey:i.sourceKey,formIndices:[start.formIndex],trackMuted:false,startFrame:i.startFrame,endFrame:i.endFrame},events});
    ops.forEach(op=>handled.add(op));
  }
  if(used.size!==continuousInputs.length) throw new Error('CN routed input has no observed active bridge update');
  return {bridges,interruptRequests,chargingRequests:charging.requests,chargingJournal:charging.journal,
    unhandled:operations.filter(op=>!handled.has(op))};
}

// Charging shares the input instance lifecycle, but its Update uses > rather
// than ContinuousAttack's ==. Dispatch follows native initialization order;
// the first synchronous SkillStop retires the other active bridge instances.
export function compileCnChargingInputRequests({scenario,operations,inputs=[]}) {
  const requests=[],journal=[],seen=new Set();
  for(const [inputIndex,input]of inputs.entries()){
    const action=scenario.actions.find(action=>action.id===input.actionId);
    if(!action||seen.has(action.id)||input.skillEventType!==4||input.ordinal!=null||
        !Number.isSafeInteger(input.timeMs)||input.timeMs<action.startMs||input.timeMs>scenario.time.durationMs)
      throw new Error('Charging需要当前动作的一次原生蓄力事件，不允许手选桥接序号');
    seen.add(action.id);
    const ops=operations.filter(op=>op.actionId===action.id&&op.executionAllowed!==false&&
      op.instruction?.behaviorType==='ConfigEventBridgeBehaviorData'&&op.instruction.fields.bridge?.rawValue===4);
    // The last native frame may contain only an early End for this bridge.
    // Use the complete parent's frame position, not its last Charging update,
    // or an input after the window could incorrectly run the previous frame.
    const anchor=operations.filter(op=>op.actionId===action.id&&op.timeMs===input.timeMs&&op.executionAllowed!==false)
      .sort((a,b)=>compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath)).at(-1);
    const path=input.sourceSequencePath??(anchor?[...anchor.sourceSequencePath.slice(0,-2),1,Number.MAX_SAFE_INTEGER,inputIndex]:
      [Math.floor(input.timeMs/20),1,Number.MAX_SAFE_INTEGER,inputIndex]);
    if(!Array.isArray(path)||!path.length||path.some(value=>!Number.isSafeInteger(value)||value<0))
      throw new Error('Charging事件需要明确来源序');
    const records=[...ops,{phase:'input',timeMs:input.timeMs,sourceSequencePath:path}]
      .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
    const active=new Map();let released=false;
    for(const op of records){
      if(op.phase==='input'){
        released=true;
        if(!active.size)journal.push({actionId:action.id,kind:'charging-input',timeMs:input.timeMs,sourceSequencePath:path,
          status:'no-active-source-window'});
        for(const entry of [...active.values()].sort((a,b)=>a.instruction.ordinal-b.instruction.ordinal)){
          const state=dispatchBufferedActionInput(entry.instance,{instanceId:entry.instance.instanceId,kind:'input'});
          entry.instance=state.instance;entry.result=state;
          journal.push({actionId:action.id,kind:'charging-input',ordinal:entry.instruction.ordinal,timeMs:input.timeMs,
            sourceSequencePath:path,frameIndex:state.executionFrame??entry.instance.buffer.currentFrame,
            executionFrame:state.executionFrame,status:state.executionFrame==null?'buffered':'executed'});
          if(state.executionFrame!=null){
            requests.push(chargingRequest(entry,action,op,state.executionFrame,inputIndex));break;
          }
        }
      }else{
        const instruction=op.instruction,f=instruction.fields,key=instruction.ordinal;
        if(op.phase==='start'){
          if(f.baseOnInput!==false||f.inputToIndex!==false||!Number.isSafeInteger(f.frameIndex)||f.frameIndex<0||
              !Number.isSafeInteger(f.skillId)||f.skillId<=0||!Number.isSafeInteger(f.skillIndex)||f.skillIndex<0||
              !Array.isArray(f.elementList)||f.elementList.length)
            throw new Error('Charging来源含尚未绑定的目标或附加效果');
          const state=createBufferedActionInputInstance({instanceId:'charging:'+action.id+':'+key,startFrame:op.frameIndex,
            bufferUntilFrame:f.frameIndex,initialReady:false,consumeAttackPreInputOnUpdate:false,
            updateAfterThreshold:true,allowFrameRewind:true});
          if(state.status!=='resolved')throw new Error(state.reason);
          active.set(key,{instruction,instance:state.instance,formIndex:op.formIndex});
        }else if(active.has(key)){
          const entry=active.get(key),state=dispatchBufferedActionInput(entry.instance,{instanceId:entry.instance.instanceId,
            kind:op.phase==='end'?'end':'update',...(op.phase==='update'?{frame:op.frameIndex}:{})});
          if(state.status==='unresolved')throw new Error(state.reason);
          entry.instance=state.instance;
          if(op.phase==='end')active.delete(key);
          if(state.executionFrame!=null){
            requests.push(chargingRequest(entry,action,op,state.executionFrame,inputIndex));
            journal.push({actionId:action.id,kind:'charging-buffer-executed',ordinal:key,timeMs:op.timeMs,
              sourceSequencePath:op.sourceSequencePath,frameIndex:state.executionFrame});
          }
        }
      }
      if(requests.at(-1)?.sourceActionId===action.id)break;
    }
    if(!released)throw new Error('Charging事件未进入来源时间线');
    const request=requests.find(request=>request.sourceActionId===action.id);
    if(request){request.chargingInputTimeMs=input.timeMs;request.chargingInputSourceSequencePath=[...path];}
  }
  return {requests,journal};
}

function chargingRequest(entry,action,op,frameIndex,inputIndex){
  const instruction=entry.instruction,f=instruction.fields,split=instruction.sourceKey.lastIndexOf('|');
  return {bridgeId:'charging:'+action.id+':'+instruction.ordinal,actorId:action.actorId,sourceActionId:action.id,
    targetSkillId:f.skillId,targetSkillIndex:f.skillIndex,frameIndex,timeMs:op.timeMs,
    sourceSequencePath:[...op.sourceSequencePath,1,inputIndex],
    source:{type:instruction.behaviorType,assetPath:instruction.sourceKey.slice(0,split),localId:instruction.sourceKey.slice(split+1)},
    requestKind:'charging-release-skill',stopNormalAttack:true,lockSkillCast:false,
    inputDispatch:'after-post-update-before-late-reference',sourceFormIndex:entry.formIndex};
}

// Choose a real release input for the final admitted stage of the initial
// source pass. The same dispatcher generates the actual successor request.
export function canCnLiveDispatchCharging({skill,requirePressTrigger,transformed=false,alreadyDispatched=false}){
  return !transformed&&!alreadyDispatched&&skill!=null&&
    (!requirePressTrigger||skill.inputTriggerType===1)&&String(skill.skillTag).split('|').some(tag=>['23','2','1'].includes(tag));
}

export function compileCnAutomaticChargingInputs({scenario,operations,lifecycles=[],programs=[],journal:programJournal=[],binding,
  isControllingAt,skillLogicRows=[],authoredChargingRequests=[]}){
  if(!binding)return {requests:[],journal:[],plans:[]};
  if(binding.policy!=='source-semantic-charging-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||!Array.isArray(binding.inputs))
    throw new Error('语义蓄力需要当前来源与明确输入');
  const requests=[],journal=[],plans=[],seen=new Set();
  const live=isCnLive35102511Build(scenario.build);
  const inputs=[...binding.inputs,...(scenario.cnTriggeredSkillDerivations??[])
    .filter(d=>d.triggerPhase==='input-press').map(d=>({actionId:d.actionId,durationMs:0}))];
  for(const input of inputs){
    if(!input.actionId||seen.has(input.actionId)||input.durationMs!=null&&(!Number.isSafeInteger(input.durationMs)||input.durationMs<0||input.durationMs%20))
      throw new Error('蓄力时长必须为空或非负20ms网格值');
    seen.add(input.actionId);
    const sourceInput=scenario.actions.find(action=>action.id===input.actionId);if(!sourceInput)continue;
    const player=action=>{const life=lifecycles.find(life=>life.actionId===action.id);
      return {action,life,program:programs.find(p=>p.controlId===life?.controlId&&p.formIndex===life?.formIndex)};};
    const charging=player=>player.program?.instructions.some(i=>i.behaviorType==='ConfigEventBridgeBehaviorData'&&i.fields.bridge?.rawValue===4);
    let selected=player(sourceInput);
    if(!charging(selected)){
      // A timed/element-triggered main skill can enter the actual charging
      // player after the public input. Keep the original held-key origin;
      // do not restart its duration, or send one release to every successor.
      const children=(scenario.cnTriggeredSkillDerivations??[]).filter(d=>d.semanticActionId===sourceInput.id&&
        !['charging','input-press'].includes(d.triggerPhase)).map(d=>scenario.actions.find(action=>action.id===d.actionId&&action.actorId===sourceInput.actorId))
        .filter(Boolean).map(player).filter(charging).sort((a,b)=>a.action.startMs-b.action.startMs);
      if(!children.length)continue;
      const consumed=(scenario.cnTriggeredSkillDerivations??[]).find(d=>d.triggerPhase==='charging'&&d.semanticActionId===sourceInput.id);
      const releaseTime=input.durationMs==null?null:sourceInput.startMs+input.durationMs;
      selected=consumed?children.find(child=>child.action.id===consumed.sourceActionId):
        releaseTime==null?children[0]:children.filter(child=>child.action.startMs<=releaseTime).at(-1);
      if(!selected){
        if(consumed)throw new Error('派生蓄力松手缺少实际来源播放器');
        // SkillEvent only reaches a currently started bridge. Releasing
        // before this child exists is a real no-op, not a future buffered key.
        plans.push({actionId:sourceInput.id,actorId:sourceInput.actorId,mode:'explicit-duration',durationMs:input.durationMs,
          status:'source-release-ignored',reason:'no-active-source-window',requestedReleaseMs:releaseTime,inputTimeMs:releaseTime,
          stoppedAtMs:player(sourceInput).life.stoppedAtMs});
        continue;
      }
    }
    const {action,life,program}=selected;
    const consumed=scenario.cnTriggeredSkillDerivations?.find(d=>d.triggerPhase==='charging'&&d.sourceActionId===action.id);
    const base={actionId:action.id,actorId:action.actorId,mode:input.durationMs==null?'automatic-source-final-stage':'explicit-duration',durationMs:input.durationMs,
      ...(action.id!==sourceInput.id?{semanticActionId:sourceInput.id,semanticInputStartMs:sourceInput.startMs}:{})};
    // Finite heavies can execute their last charge tier in the current
    // program. An earlier release may cancel it or select a weaker tier.
    // Preserve that source body by default; explicit releases still follow
    // the actual Charging windows. Pure charging loops need their successor.
    const finiteBody=!program.instructions.some(i=>i.behaviorType==='ConfigLoopBehaviorData')&&
      program.instructions.some(i=>i.opcode==='spawn-bullets'||i.targetElements?.some(ref=>ref.resolved&&ref.type==='ConfigTDamageElementParams'));
    const heldBody=input.durationMs==null&&finiteBody;
    if(heldBody){plans.push({...base,mode:'automatic-source-hold',status:'source-hold-body',stoppedAtMs:life.stoppedAtMs,sourceFrame:life.finalFrame});continue;}
    if(!consumed&&life?.playerStopApplied&&!life.sourceConfiguredStopReached&&life.stoppedAtMs<scenario.time.durationMs){
      const requestedReleaseMs=input.durationMs==null?null:sourceInput.startMs+input.durationMs;
      const followup=life.termination==='source-input-interruption'&&Number.isSafeInteger(requestedReleaseMs)&&requestedReleaseMs>life.stoppedAtMs?
        scenario.cnTriggeredSkillDerivations?.find(d=>d.sourceActionId===action.id&&d.semanticActionId===sourceInput.id&&
          !['charging','input-press'].includes(d.triggerPhase)&&d.timeMs===life.stoppedAtMs&&
          scenario.actions.some(next=>next.id===d.actionId&&next.actorId===action.actorId&&next.startMs===d.timeMs)):null;
      if(followup){
        // A source event already handed this held input to its own successor.
        // The later key-up cannot cancel that completed handoff.
        plans.push({...base,status:'source-release-ignored',reason:'source-followup-started-before-release',
          requestedReleaseMs,inputTimeMs:requestedReleaseMs,stoppedAtMs:life.stoppedAtMs,
          sourceFollowupActionId:followup.actionId,sourceFollowupStartedAtMs:followup.timeMs});continue;
      }
      plans.push({...base,status:'cancelled-before-release',stoppedAtMs:life.stoppedAtMs});continue;
    }
    let releaseTime=consumed?.chargingInputTimeMs??(input.durationMs==null?null:sourceInput.startMs+input.durationMs),result;
    if(live&&!consumed){
      const logic=skillLogicRows.find(row=>row.skillId===life?.controlId);
      if(!canCnLiveDispatchCharging({skill:logic,requirePressTrigger:input.durationMs!=null,
        transformed:input.transformed===true,
        alreadyDispatched:authoredChargingRequests.some(row=>row.sourceActionId===action.id)})){
        plans.push({...base,status:'source-release-ignored',reason:'source-charging-dispatch-not-eligible',
          requestedReleaseMs:releaseTime});continue;
      }
    }
    const execute=timeMs=>compileCnChargingInputRequests({scenario,operations,inputs:[{actionId:action.id,timeMs,skillEventType:4}]});
    if(releaseTime==null){
      const firstLoop=programJournal.find(row=>row.actionId===action.id&&row.kind==='source-count-loop');
      const starts=operations.filter(op=>op.actionId===action.id&&op.phase==='start'&&op.executionAllowed!==false&&
        op.instruction?.behaviorType==='ConfigEventBridgeBehaviorData'&&op.instruction.fields.bridge?.rawValue===4&&
        (!firstLoop||op.timeMs<firstLoop.timeMs||op.timeMs===firstLoop.timeMs&&compareSourceSequencePaths(op.sourceSequencePath,firstLoop.sourceSequencePath)<0));
      const last=starts.sort((a,b)=>b.instruction.startFrame-a.instruction.startFrame||a.ordinal-b.ordinal)[0];
      if(last){
        const candidates=[...new Set(operations.filter(op=>op.actionId===action.id&&['start','end'].includes(op.phase)&&
          (!firstLoop||op.timeMs<=firstLoop.timeMs)).map(op=>op.timeMs))].sort((a,b)=>a-b);
        for(const time of candidates){
          const candidate=execute(time),request=candidate.requests[0],f=last.instruction.fields;
          if(request?.targetSkillId===f.skillId&&request.targetSkillIndex===f.skillIndex){releaseTime=time;result=candidate;break;}
        }
      }
    }
    if(releaseTime==null||releaseTime>scenario.time.durationMs){
      plans.push({...base,status:'source-release-unresolved',requestedReleaseMs:releaseTime});continue;
    }
    result??=execute(releaseTime);
    const request=result.requests[0];journal.push(...result.journal);
    if(!request){
      const ignored=input.durationMs!=null&&finiteBody&&life?.sourceConfiguredStopReached===true&&
        result.journal.some(entry=>entry.kind==='charging-input'&&entry.status==='no-active-source-window');
      plans.push({...base,status:ignored?'source-release-ignored':'source-release-unresolved',requestedReleaseMs:releaseTime,
        ...(ignored?{reason:'no-active-source-window',inputTimeMs:releaseTime,stoppedAtMs:life.stoppedAtMs}:{})});continue;
    }
    if(typeof isControllingAt==='function'&&!isControllingAt(action.actorId,releaseTime,request.chargingInputSourceSequencePath,action)){
      plans.push({...base,status:'cancelled-before-release',requestedReleaseMs:releaseTime,reason:'input-owner-not-controlling'});continue;
    }
    if(consumed&&(request.targetSkillId!==consumed.skillId||request.targetSkillIndex!==consumed.formIndex||request.timeMs!==consumed.timeMs))
      throw new Error('蓄力后继与实际前缀来源不一致');
    requests.push({...request,chargingInputTimeMs:releaseTime,chargingMode:base.mode});
    plans.push({...base,status:'source-release-resolved',inputTimeMs:releaseTime,timeMs:request.timeMs,
      sourceFrame:request.frameIndex,targetSkillId:request.targetSkillId,targetSkillIndex:request.targetSkillIndex});
  }
  return {requests,journal,plans};
}

export function compileCnHeavyInterruptRequests({scenario,operations,inputs=[],cooldownSources,scenePolicy}) {
  const used=new Set();
  return inputs.map((originalInput,index)=>{
    let input=originalInput;
    if(input.routing!=null) {
      if(input.routing!=='active-cast-skill'||input.ordinal!=null)throw new Error('CN semantic heavy input requires active cast routing without ordinal');
      const eligible=operation=>operation.actionId===input.actionId&&operation.phase==='update'&&operation.executionAllowed&&
        operation.instruction?.behaviorType==='ConfigEventBridgeBehaviorData'&&operation.instruction.fields.bridge?.rawValue===3&&
        operation.instruction.fields[({1:'allowAttack',2:'allowSkill1',3:'allowSkill2',4:'allowSkill3'})[input.inputType]]===true;
      const active=operations.filter(o=>o.timeMs===input.timeMs&&eligible(o));
      const casts=active.filter(o=>o.instruction.fields.interruptBehavior?.rawValue===1);
      const ordinals=[...new Set(casts.map(o=>o.ordinal))];
      let chosen=ordinals.length===1?ordinals[0]:null;
      if(ordinals.length>1&&active.every(o=>o.formIndex===active[0].formIndex&&Number.isSafeInteger(o.frameIndex)&&
          o.ordinal===o.instruction.ordinal&&Array.isArray(o.sourceSequencePath))){
        // ISubSkillPlayer visits started event behaviors in their source
        // registration order. CastSkill synchronously stops the old player;
        // StopAllBehaviors clears isStart before Dispatch visits a sibling.
        const observed=[...active].sort((a,b)=>compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath))[0];
        const first=active.filter(o=>o.frameIndex===observed.frameIndex).reduce((a,b)=>a.ordinal<=b.ordinal?a:b);
        if(first.instruction.fields.interruptBehavior?.rawValue===1)chosen=first.ordinal;
      }
      if(chosen==null){
        const windows=new Map();
        for(const operation of operations)if(eligible(operation)&&operation.instruction.fields.interruptBehavior?.rawValue===1){
          if(!windows.has(operation.ordinal))windows.set(operation.ordinal,[]);windows.get(operation.ordinal).push(operation.timeMs);
        }
        const ranges=[...windows].map(([ordinal,times])=>`${ordinal}:${Math.min(...times)}..${Math.max(...times)}ms`).join(', ')||'none';
        throw new Error(`CN semantic heavy input requires a sourced active CastSkill window (${input.actionId}@${input.timeMs}ms; observed ${ranges})`);
      }
      input={...input,ordinal:chosen};
    }
    const action=scenario.actions.find(a=>a.id===input.actionId);
    const matches=operations.filter(o=>o.actionId===input.actionId&&o.ordinal===input.ordinal&&
      o.phase==='update'&&o.executionAllowed&&o.timeMs===input.timeMs&&o.instruction?.behaviorType==='ConfigEventBridgeBehaviorData');
    if(!action||input.skillEventType!==3||![1,2,3,4].includes(input.inputType)||!matches.length||used.has(input.actionId)||
        matches.some(o=>o.instruction.sourceKey!==matches[0].instruction.sourceKey||o.formIndex!==matches[0].formIndex))
      throw new Error('CN heavy interrupt requires one routed input on an observed active window');
    // As with continuous input routing, dispatch one world input on the first
    // admitted native update at that time, even if the frame budget yields twice.
    const op=[...matches].sort((a,b)=>compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath))[0],i=op.instruction,f=i.fields;
    const target=resolveCnSourceInterruptTarget(f,scenePolicy);
    if(f.bridge?.rawValue!==3||f.interruptBehavior?.rawValue!==1||
        f[({1:'allowAttack',2:'allowSkill1',3:'allowSkill2',4:'allowSkill3'})[input.inputType]]!==true||!target)
      throw new Error('CN heavy interrupt requires fixed CastSkill source with allowed heavy input');
    used.add(input.actionId);
    const split=i.sourceKey.lastIndexOf('|');
    const cooldownResolution=resolveCnInterruptCooldownNoOp(action.skillId,target.targetSkillId,cooldownSources);
    return {bridgeId:`interrupt:${input.actionId}:${i.ordinal}`,actorId:action.actorId,sourceActionId:action.id,
      ...target,frameIndex:op.frameIndex,timeMs:op.timeMs,
      sourceSequencePath:[...op.sourceSequencePath,1,index],source:{type:i.behaviorType,assetPath:i.sourceKey.slice(0,split),localId:i.sourceKey.slice(split+1)},
      requestKind:'interrupt-cast-skill',stopNormalAttack:true,lockSkillCast:true,
      inputObservationCount:matches.length,inputDispatch:'first-observed-update-at-time',
      cooldownResetPending:cooldownResolution.status!=='source-verified-no-op',cooldownResolution};
  });
}

function resolveCnInterruptCooldownNoOp(sourceSkillId,targetSkillId,binding) {
  const pending={status:'runtime-binding-required',sourceSkillId,targetSkillId};
  if(!binding)return pending;
  if(!isCnRuntimeBuild(binding.build)||!Array.isArray(binding.skillRows)||!Array.isArray(binding.logicRows)||!Array.isArray(binding.levelRows))
    throw new Error('CN interrupt cooldown evidence requires native skill, logic and level rows');
  const skills=binding.skillRows.filter(r=>r.id===sourceSkillId),logic=binding.logicRows.filter(r=>r.skillId===targetSkillId),levels=binding.levelRows.filter(r=>r.skillId===targetSkillId);
  if(skills.length!==1||logic.length!==1||!levels.length||!Number.isInteger(skills[0].skillShowResponse))
    throw new Error('CN interrupt cooldown evidence missing or ambiguous');
  const zeroFields=['coolDown','coolDownDefault','rndCoolDownMax','rndCoolDownDefaultMax','coolDownCount','coolDownCountDefault','selfCD','selfCDGroup','publicCD','publicCDGroup','GCD'];
  if(skills[0].skillShowResponse!==0||zeroFields.some(k=>logic[0][k]!==0)||levels.some(r=>r.coolDown!==0))return pending;
  return {status:'source-verified-no-op',sourceSkillId,targetSkillId,sourceSkillShowResponse:0,
    sourceCooldownOperation:'skipped-by-source-flag',targetCooldownOperation:'already-zero',dataBuild:binding.dataBuild};
}

export function compileCnActionBridges({scenario,bridges=[],actionExecutionPlan=null}) {
  if(!Array.isArray(bridges)) throw new Error('CN bridges must be an array');
  const requests=[],journal=[],seen=new Set();
  for(const binding of bridges) {
    const f=binding.behavior?.data?.fields,s=binding.behavior?.source,o=binding.occurrence;
    const action=scenario.actions.find(a=>a.id===binding.actionId&&a.actorId===binding.actorId);
    if(!binding.id||seen.has(binding.id)||binding.build!==(scenario.build??'2160028')||!action||s?.type!=='ConfigEventBridgeBehaviorData'||
        !s.assetPath||typeof s.localId!=='string'||f?.bridge?.rawValue!==0||![0,1].includes(f.type?.rawValue)||
        !Number.isInteger(f.frameIndex)||f.frameIndex<0||!Number.isInteger(f.skillId)||f.skillId<=0||
        !Number.isInteger(f.skillIndex)||f.skillIndex<0||f.baseOnInput||f.inputToIndex||o?.sourceKey!==`${s.assetPath}|${s.localId}`||
        !o.formIndices?.includes(binding.formIndex)||o.trackMuted!==false||o.startFrame!==f.startFrame||o.endFrame!==f.startFrame+f.frameCount||
        !Number.isInteger(binding.startMs)||binding.startMs<0||binding.startMs>scenario.time.durationMs||
        !Array.isArray(binding.events)) throw new Error('CN bridge requires a bound current continuous-input source/form');
    seen.add(binding.id);
    if(actionExecutionPlan?.actions?.some(a=>(a.actionId??a.id)===binding.actionId&&a.execute===false)) {
      if(binding.successorActionId) throw new Error('CN successor cannot use a non-executed predecessor bridge');
      journal.push({bridgeId:binding.id,status:'action-not-executed'});continue;
    }
    let state=createBufferedActionInputInstance({instanceId:binding.id,startFrame:f.startFrame,bufferUntilFrame:f.frameIndex,
      initialReady:binding.initialReady,consumeAttackPreInputOnUpdate:true});
    if(state.status!=='resolved') throw new Error(state.reason);
    let instance=state.instance,last=null;const local=[];
    for(const event of binding.events) {
      if(!Number.isInteger(event.timeMs)||event.timeMs<binding.startMs||event.timeMs>scenario.time.durationMs||
          !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||!event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
          last&&(event.timeMs<last.timeMs||event.timeMs===last.timeMs&&compareSourceSequencePaths(event.sourceSequencePath,last.sourceSequencePath)<=0))
        throw new Error('CN bridge events require native time and source ordering');
      last=event;
      if(event.frame!=null&&(!Number.isInteger(event.frame)||event.frame<f.startFrame||event.frame>o.endFrame))
        throw new Error('CN bridge frame outside native active window');
      if(event.kind==='input'&&event.skillEventType!==0) throw new Error('CN continuous bridge requires routed native event zero');
      if(event.kind==='input'&&event.frame!=null&&event.frame!==instance.buffer.currentFrame)
        throw new Error('CN bridge input frame must match the observed native update');
      const e={...event,instanceId:binding.id};
      if(event.kind==='update-begin') state=beginBufferedActionInputUpdate(instance,{...e,kind:'update'});
      else if(event.kind==='update-end') state=finishBufferedActionInputUpdate(instance,e);
      else if(['input','end','reset'].includes(event.kind)) state=dispatchBufferedActionInput(instance,e);
      else throw new Error('unsupported CN bridge event phase');
      if(state.status==='unresolved') throw new Error(state.reason);
      instance=state.instance;
      journal.push({bridgeId:binding.id,kind:event.kind,timeMs:event.timeMs,status:state.status,executionFrame:state.executionFrame??null});
      if(state.executionFrame!=null) {
        const request={bridgeId:binding.id,actorId:binding.actorId,sourceActionId:binding.actionId,
          targetSkillId:f.skillId,targetSkillIndex:f.skillIndex,frameIndex:state.executionFrame,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,source:s};
        local.push(request);requests.push(request);
      }
    }
    if(instance.pendingUpdateFrame!=null) throw new Error('CN bridge pre-input phase was not finished');
    if(binding.successorActionId) {
      const next=scenario.actions.find(a=>a.id===binding.successorActionId&&a.actorId===binding.actorId);
      if(local.length!==1||!next||next.startMs!==local[0].timeMs||binding.successorSkillId!==f.skillId)
        throw new Error('CN successor action does not match the native bridge execution');
    }
  }
  return {requests,journal};
}
