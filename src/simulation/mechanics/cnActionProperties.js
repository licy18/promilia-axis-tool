import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

// SpecialStateBehavior.InjectElement owns the exact tempId created at Start.
// Bind observed End/interrupt rather than using the element's authored lifetime.
export function bindCnProgramElementWindows({scenario,operations}) {
  const groups=new Map(),handled=new Set(),receipts=[];
  for(const op of operations) {
    if(op.instruction?.behaviorType!=='ConfigSpecialStateBehaviorData'||op.instruction.fields?.specialStateType?.rawValue!==2)continue;
    const key=JSON.stringify([op.actionId,op.controlId,op.formIndex,op.ordinal,op.sourceKey]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(op);
  }
  const path=p=>Array.isArray(p)&&p.length&&p.every(n=>Number.isSafeInteger(n)&&n>=0);
  for(const [key,ops] of groups) {
    const starts=ops.filter(op=>op.phase==='start'),ends=ops.filter(op=>op.phase==='end');
    if(starts.length!==1||ends.length!==1)throw new Error('CN SpecialState element requires one observed Start and End/interrupt');
    const start=starts[0],end=ends[0],action=scenario.actions.find(a=>a.id===start.actionId);
    if(!action||typeof start.executionAllowed!=='boolean'||!Number.isSafeInteger(start.instruction.fields.intParam)||start.instruction.fields.intParam<=0||
        !Number.isSafeInteger(start.timeMs)||!Number.isSafeInteger(end.timeMs)||start.timeMs<0||end.timeMs<start.timeMs||end.timeMs>scenario.time.durationMs||
        !path(start.sourceSequencePath)||!path(end.sourceSequencePath)||
        start.timeMs===end.timeMs&&compareSourceSequencePaths(start.sourceSequencePath,end.sourceSequencePath)>=0)
      throw new Error('CN SpecialState element requires native source and ordered Start/End binding');
    receipts.push({id:`program-element:${key}`,kind:'native-special-state-element',actorId:action.actorId,actionId:action.id,
      controlId:start.controlId,formIndex:start.formIndex,ordinal:start.ordinal,frameIndex:start.frameIndex,
      timeMs:start.timeMs,sourceSequencePath:start.sourceSequencePath,ownInjectionAdmitted:start.executionAllowed,nativeSkillId:action.skillId,
      nativeBehaviorWindow:{sourceKey:start.sourceKey,endMs:end.timeMs,endSourceSequencePath:end.sourceSequencePath,endReason:end.reason??'source-end'}});
    for(const op of ops)handled.add(op);
  }
  return {receipts,unhandled:operations.filter(op=>!handled.has(op))};
}

export function bindCnProgramPropertyWindows({scenario,operations,statesByActor}) {
  const groups=new Map(),handled=new Set(),windows=[];
  for(const op of operations) {
    const f=op.instruction?.fields;
    if(op.instruction?.behaviorType!=='ConfigSpecialStateBehaviorData'||f?.specialStateType?.rawValue!==1||f.boolParam!==false) continue;
    const key=JSON.stringify([op.actionId,op.ordinal]);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(op);
  }
  for(const [key,ops] of groups) {
    const starts=ops.filter(o=>o.phase==='start'),ends=ops.filter(o=>o.phase==='end');
    if(starts.length!==1||ends.length!==1) throw new Error('CN automatic property requires one observed Start and End/interrupt');
    const start=starts[0],end=ends[0],action=scenario.actions.find(a=>a.id===start.actionId);
    if(!action) throw new Error('CN automatic property action missing');
    if(start.executionAllowed) {
      const split=start.sourceKey.lastIndexOf('|');
      windows.push({id:`program-property:${key}`,build:scenario.build??'2160028',actorId:action.actorId,actionId:action.id,
        startMs:start.timeMs,endMs:end.timeMs,startPath:start.sourceSequencePath,endPath:end.sourceSequencePath,
        behavior:{source:{type:start.instruction.behaviorType,assetPath:start.sourceKey.slice(0,split),localId:start.sourceKey.slice(split+1)},
          data:{fields:structuredClone(start.instruction.fields)}},
        propertyState:statesByActor?.[action.actorId]?.[start.instruction.fields.battlePropertyType?.rawValue]});
    }
    for(const op of ops) handled.add(op);
  }
  return {windows,unhandled:operations.filter(op=>!handled.has(op))};
}

// SpecialStateBehavior ChangeProperty, boolParam=false: Start adds intParam to
// dynamic extra and End subtracts it (16f7439 / 16f5348). The caller binds the
// real End/interrupt time; a long source window must not outlive the action.
export function compileCnActionPropertyWindows({scenario,windows=[],actionExecutionPlan=null}) {
  if(!Array.isArray(windows)) throw new Error('CN action property windows must be an array');
  const commands=[],journal=[],seen=new Set();
  const path=p=>Array.isArray(p)&&p.length&&p.every(n=>Number.isSafeInteger(n)&&n>=0);
  for(const window of windows) {
    const {source,data}=window.behavior??{},fields=data?.fields;
    const action=scenario.actions.find(a=>a.id===window.actionId&&a.actorId===window.actorId);
    if(!window.id||seen.has(window.id)||window.build!==(scenario.build??'2160028')||!action||source?.type!=='ConfigSpecialStateBehaviorData'||
        !source.assetPath||typeof source.localId!=='string'||fields?.specialStateType?.rawValue!==1||fields.boolParam!==false||
        !Number.isSafeInteger(fields.battlePropertyType?.rawValue)||!Number.isSafeInteger(fields.intParam)||
        !Number.isInteger(window.startMs)||!Number.isInteger(window.endMs)||window.startMs<0||window.endMs<window.startMs||
        window.endMs>scenario.time.durationMs||!path(window.startPath)||!path(window.endPath)||
        window.startMs===window.endMs&&compareSourceSequencePaths(window.startPath,window.endPath)>=0)
      throw new Error('CN property window requires native source and ordered Start/End binding');
    seen.add(window.id);
    if(actionExecutionPlan?.actions?.some(a=>(a.actionId??a.id)===window.actionId&&a.execute===false)) {
      journal.push({id:window.id,applied:false,reason:'action-not-executed'});continue;
    }
    if(!window.propertyState||typeof window.propertyState.exists!=='boolean'||typeof window.propertyState.readOnly!=='boolean'||
        window.propertyState.stableThroughEnd!==true)
      throw new Error('CN property window requires bound stable property existence/write state');
    if(!window.propertyState.exists||window.propertyState.readOnly) {
      journal.push({id:window.id,applied:false,reason:'property-unavailable-or-read-only'});continue;
    }
    const effectId=`cn-action-property:${window.id}`;
    const common={effectId,effectName:'动作属性状态',sourceActorId:window.actorId,sourceActionId:window.actionId,
      targetKind:'actor',targetId:window.actorId,stackMode:'replace',maxStacks:1,stackDelta:1,
      sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,confidence:'verified',trackingStatus:'applied',
      tags:['cn-action-property'],modifiers:[{kind:'battle-property',attributeId:fields.battlePropertyType.rawValue,
        bucket:'dynamicExtra',valueRaw:fields.intParam,propertyTags:[],scaleWithStacks:false}]};
    for(const [operation,timeMs,sequence] of [['apply',window.startMs,window.startPath],['remove',window.endMs,window.endPath]]) {
      commands.push({...common,id:`${effectId}:${operation}`,operation,timeMs,durationMs:scenario.time.durationMs-window.startMs+1,
        sourceSequencePath:sequence,sourceIdentity:{asset:source.assetPath,localId:source.localId,
          sourceSequencePath:sequence,sameFrameVisibility:'strict-source-sequence',nativePropertyId:fields.battlePropertyType.rawValue}});
    }
    journal.push({id:window.id,applied:true,attributeId:fields.battlePropertyType.rawValue,delta:fields.intParam,startMs:window.startMs,endMs:window.endMs});
  }
  return {commands,journal};
}
