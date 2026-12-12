import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {createControlledActorTimeline} from '../runtime/controlledActorTimeline';
import {resolveCnGradeSkillId} from './cnGradeAttributes';
import {cnElementUpdateDelta,createCnNativeTimeTriggerClock} from './cnElementReferenceLifetime';
import {createCnEventTriggerController} from './cnBeforeSkillTriggers';
import {qDiv,qFromInt,qToNumber} from './verifiedCombatFormulaRuntime';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../compiler/cnSourceSnapshot';

// Only the native consumption dispatcher can bind these ordered applications.
// The identity stays on internal expiry events and is absent from project input.
const petGradeConsumption=Symbol('pet-grade-consumption');
export function bindCnPetGradeConsumeSkillIndex(event,consumption){
  return {...event,[petGradeConsumption]:{
    actionId:null,causedByConsumptionId:consumption.id,
    nativePetCastId:consumption.nativePetCastId,nativePetInstanceId:consumption.nativePetInstanceId,
    nativePetBulletInstanceId:consumption.nativePetBulletInstanceId,
  }};
}

// switchOriginalSkill=false: SwitchSkill writes the configured index;
// ResetSkill writes zero, not the index of the preceding active element.
export function compileCnSkillIndexState({scenario,events=[],actionExecutionPlan,timers,lookupContext,playerSwitchExits}) {
  const active=new Map(),journal=[],changes=[],slotChanges=[],cooldownModifications=[],seen=new Set(),baseSlots=new Map();
  const sourceBaseSkill=(actorId,slot)=>{
    if(!baseSlots.has(actorId)){
      const actor=scenario.actors.find(actor=>actor.id===actorId),hero=actor?.source?.character;
      if(!hero||hero.id!==actor.characterId||!Number.isSafeInteger(hero.attackSkill))throw new Error('CN original skill slot requires the actual actor hero source');
      const slots=new Map([[1,resolveCnGradeSkillId(actor,hero.attackSkill)]]);
      for(const token of String(hero.skillList??'').split('|').filter(Boolean)){
        if(!/^[1-9]\d*#[1-9]\d*$/.test(token))throw new Error('CN original skill slot source cannot be parsed');
        const [key,value]=token.split('#').map(Number);
        const mapped=resolveCnGradeSkillId(actor,value);
        if(slots.has(key)&&slots.get(key)!==mapped)throw new Error('CN original skill slot source is ambiguous');
        slots.set(key,mapped);
      }
      baseSlots.set(actorId,slots);
    }
    const id=baseSlots.get(actorId).get(slot);
    if(!Number.isSafeInteger(id))throw new Error('CN original skill slot is not declared by this hero');return id;
  };
  const emit=(event,sourceKey,skillId,index,suffix='',extra={})=>{
    const change={id:event.id+suffix,actorId:event.targetEntityId??event.actorId,skillId,index,timeMs:event.timeMs,
      ...(event.targetEntityId?{sourceActorId:event.actorId,targetEntityId:event.targetEntityId,receiverPolicy:event.receiverPolicy}:{}),
      ...(event.fieldExitReference?{fieldExitReference:event.fieldExitReference,sourcePolicy:'source-field-exit-element-update-reference'}:{}),
      sourceSequencePath:event.sourceSequencePath,sourceKey,operation:event.operation,
      ...event[petGradeConsumption],
      ...(event.admission?{admission:event.admission}:{}),...extra};
    changes.push(change);journal.push({...change,applied:true});return change;
  };
  const setCooldown=(event,skillId,valueMs,useBasePeriod,suffix)=>{
    const f=event.element.data.fields;
    cooldownModifications.push({id:`${event.id}:cooldown:${suffix}`,actorId:event.targetEntityId??event.actorId,sourceActorId:event.actorId,
      actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,1],skillId,
      slot:f.skillSlot?.rawValue??-1,value:valueMs/1000,setCurrent:true,useBasePeriod,proportional:false,
      elementId:f.elementConfigId,receiverPolicy:'source-skill-index-set-current-cooldown'});
  };
  const reset=(applied,event)=>{
    const field=applied.element.data.fields,source=applied.element.source,key=`${source.assetPath}|${source.localId}`;
    if(applied.targetEntityId!=null)event={...event,targetEntityId:applied.targetEntityId,receiverPolicy:event.receiverPolicy??applied.receiverPolicy};
    if(field.switchOriginalSkill){
      slotChanges.push(emit(event,key,applied.baseSkillId,0,':original',{slot:field.skillSlot.rawValue,
        baseSkillId:applied.baseSkillId,sourcePolicy:'native-base-slot-restore'}));
    }
    emit(event,key,field.skillID,0);
    if(field.setSkillCDOnFree)setCooldown({...event,element:applied.element},applied.baseSkillId??field.skillID,
      field.useCustomSkillCDOnFree?field.customSkillCDOnFree:0,!field.useCustomSkillCDOnFree,'free');
  };
  const expiry=event=>{
    if(timers?.policy!=='source-unscaled-grid-reference'||!Number.isSafeInteger(timers.stepMs)||timers.stepMs<1||
        timers.stepMs>1000||timers.sourceSnapshotId!==scenario.sourceSnapshot?.id)
      throw new Error('CN timed original skill replacement requires a declared native update clock');
    const total=Math.fround(Math.fround(event.element.data.fields.duration)/1000);
    let elapsed=0,previous=event.timeMs;
    const endMs=Math.min(scenario.time.durationMs,lookupContext?.timeMs??Infinity);
    for(let timeMs=(Math.floor(previous/timers.stepMs)+1)*timers.stepMs;timeMs<=endMs;timeMs+=timers.stepMs){
      elapsed=Math.fround(elapsed+cnElementUpdateDelta(timers,timeMs,(timeMs-previous)/1000));previous=timeMs;
      if(elapsed>=total)return {...event,id:`${event.id}:expiry`,operation:'expire-source',expectedApplicationId:event.id,timeMs,
        sourceSequencePath:[Math.floor(timeMs/timers.stepMs),4,scenario.actors.findIndex(actor=>actor.id===event.actorId),1,0],
        expiryReference:{policy:timers.policy,stepMs:timers.stepMs,elapsedSeconds:elapsed,totalSeconds:total,phase:'after-source-actions-reference'}};
    }
    return null;
  };
  const actualExits=(playerSwitchExits?.exits??[]).filter(e=>e.entityLeft&&Number.isSafeInteger(e.leftAtMs)).map(e=>({...e,timeMs:e.leftAtMs}));
  const exitKeys=new Set(actualExits.map(e=>`${e.requestId}|${e.actorId}`));
  // An explicitly external Hero has no modeled actor or skill-index state.
  // Retain validation for any non-null actor identity that should be modeled.
  const nativeExits=[...actualExits,...(playerSwitchExits?.journal??[]).filter(e=>e.operation==='hero-left'&&!exitKeys.has(`${e.requestId}|${e.actorId}`))]
    .filter(e=>e.actorId!==null);
  const exits=playerSwitchExits!=null?nativeExits.map((e,index)=>{
    if(timers?.policy!=='source-unscaled-grid-reference'||!Number.isSafeInteger(timers.stepMs)||timers.stepMs<1||
        timers.sourceSnapshotId!==scenario.sourceSnapshot?.id||e.timeMs%timers.stepMs||!scenario.actors.some(a=>a.id===e.actorId))
      throw new Error('CN skill-index source exit requires the actual Hero field-exit clock');
    return {id:`skill-index-field-exit:${e.requestId}:${e.actorId}`,actorId:e.actorId,timeMs:e.timeMs,
      sourceSequencePath:[e.timeMs/timers.stepMs,3,4,scenario.actors.findIndex(a=>a.id===e.actorId),index],
      operation:'source-exit-battlefield',nativeFieldExit:true,requestId:e.requestId};
  }):createControlledActorTimeline({scenario,actionExecutionPlan}).transitions.filter(t=>t.applied).map(t=>({
    id:t.transitionId,actorId:t.beforeActor.actorId,actionId:t.actionId,timeMs:t.timeMs,sourceSequencePath:t.sourceSequencePath,
    operation:'source-exit-battlefield'}));
  const ordered=[...events,...exits].sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  const insertAfter=(event,cursor)=>{
    let index=cursor+1;
    while(index<ordered.length&&(ordered[index].timeMs<event.timeMs||ordered[index].timeMs===event.timeMs&&
      compareSourceSequencePaths(ordered[index].sourceSequencePath,event.sourceSequencePath)<=0))index++;
    ordered.splice(index,0,event);
  };
  for(let cursor=0;cursor<ordered.length;cursor++) {
    const event=ordered[cursor];
    if(event.operation==='source-exit-battlefield') {
      let ordinal=0;
      for(const [key,applied] of active) {
        const fields=applied.element.data.fields;
        if((applied.sourceEntityId??applied.actorId)!==event.actorId||(fields.clearType?.rawValue&8)===0) continue;
        if(event.nativeFieldExit){
          const receiver=applied.targetEntityId??applied.actorId,index=ordinal++;
          // BaseElement marks free on ExitBattleField. OnReset runs during
          // the receiving Hero's subsequent element update, not key-down.
          insertAfter({...applied,id:`${event.id}:${index}`,operation:'source-field-exit-dispose',expectedApplicationId:applied.id,
            timeMs:event.timeMs,sourceSequencePath:[event.timeMs/timers.stepMs,4,scenario.actors.findIndex(a=>a.id===receiver),1,index],
            fieldExitReference:{requestId:event.requestId,sourceActorId:event.actorId,leftAtMs:event.timeMs,phase:'receiver-element-update'}},cursor);
          continue;
        }
        reset(applied,{...event,id:`${event.id}:${ordinal}`,sourceSequencePath:[...event.sourceSequencePath,ordinal++]});
        active.delete(key);
      }
      continue;
    }
    const f=event.element?.data?.fields,s=event.element?.source;
    const actionExists=scenario.actions.some(a=>a.id===event.actionId&&a.actorId===event.actorId);
    const petGradeSource=event[petGradeConsumption]&&event.actionId===null&&
      event.receiverPolicy==='source-ruby-grade-consume'&&
      scenario.sourceSnapshot?.id===CN_PUBLIC_BETA_SOURCE_ID&&
      scenario.actors.some(actor=>actor.id===event.targetEntityId&&actor.characterId===103002);
    if(!event.id||seen.has(event.id)||event.build!==(scenario.build??'2160028')||!['apply','remove-source','expire-source','source-field-exit-dispose'].includes(event.operation)||
        !(actionExists||petGradeSource)||
        !Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
        !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||
        !event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
        s?.type!=='ConfigTSwitchSkillIndexElementParams'||typeof f.switchOriginalSkill!=='boolean'||
        typeof f.setSkillCDOnFree!=='boolean'||typeof f.overrideSkillCDOnExecute!=='boolean'||
        f.overrideSkillCDOnExecute&&(!Number.isSafeInteger(f.customSkillCDOnExecute)||f.customSkillCDOnExecute<0)||
        f.setSkillCDOnFree&&(typeof f.useCustomSkillCDOnFree!=='boolean'||f.useCustomSkillCDOnFree&&(!Number.isSafeInteger(f.customSkillCDOnFree)||f.customSkillCDOnFree<0))||
        !Number.isSafeInteger(f.skillID)||!Number.isInteger(f.subSkillIndex)||f.subSkillIndex<0)
      throw Object.assign(new Error('CN skill-index event requires supported ordered source'),{details:{
        id:event.id,duplicateId:seen.has(event.id),operation:event.operation,actionId:event.actionId,actorId:event.actorId,
        actionExists,timeMs:event.timeMs,
        observationEndMs:scenario.time.durationMs,sourceSequencePath:event.sourceSequencePath,sourceType:s?.type,
        elementId:f?.elementConfigId,skillId:f?.skillID,subSkillIndex:f?.subSkillIndex,lookupContext}});
    seen.add(event.id);
    if(actionExecutionPlan?.actions?.some(a=>(a.actionId??a.id)===event.actionId&&a.execute===false)) continue;
    const receiver=event.targetEntityId??event.actorId;
    if(!scenario.actors.some(actor=>actor.id===receiver))throw new Error('CN skill-index receiving Hero is not in this scenario');
    const sourceKey=`${s.assetPath}|${s.localId}`,key=`${receiver}|${sourceKey}`;
    if(event.operation==='apply') {
      if(typeof event.skillAvailable!=='boolean'||typeof event.admitted!=='boolean') throw new Error('CN switch requires skill availability and admission');
      if(!event.skillAvailable||!event.admitted||event.filteredBy!=null) {journal.push({id:event.id,applied:false,
        ...(event.targetEntityId?{actorId:receiver,sourceActorId:event.actorId,targetEntityId:receiver,receiverPolicy:event.receiverPolicy,
          skillId:f.skillID,timeMs:event.timeMs,...(!event.skillAvailable?{reason:'source-owned-skill-unavailable'}:{})}:{}),
        ...(event.filteredBy!=null?{reason:'source-permanent-element-filter',elementId:f.elementConfigId,filteredBy:event.filteredBy,
          actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath}:{}),
        ...(petGradeSource?{...event[petGradeConsumption],sourceKey,slot:f.skillSlot.rawValue}:{}),
        ...(event.admission?{admission:event.admission,actorId:event.actorId,actionId:event.actionId,
          timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,skillId:f.skillID}: {})});continue;}
      let baseSkillId;
      if(f.switchOriginalSkill){
        if(!Number.isSafeInteger(f.skillSlot?.rawValue)||f.skillSlot.rawValue<1||!Number.isSafeInteger(f.duration)||
            !(f.duration>0||f.duration===-1)||![3,4].includes(f.combineType?.rawValue)||f.combineType.rawValue===4&&f.duration!==-1)
          throw new Error('CN original skill replacement mode or lifetime is not bound');
        baseSkillId=sourceBaseSkill(receiver,f.skillSlot.rawValue);
      }
      const applied={...event,...(baseSkillId?{baseSkillId}:{})};
      active.set(key,applied);
      if(f.overrideSkillCDOnExecute)setCooldown(event,f.skillID,f.customSkillCDOnExecute,false,'execute');
      const change=emit(event,sourceKey,f.skillID,f.subSkillIndex,'',f.switchOriginalSkill?
        {slot:f.skillSlot.rawValue,baseSkillId,sourcePolicy:'native-base-slot-replacement'}:{});
      if(f.switchOriginalSkill){
        slotChanges.push({...change,slot:f.skillSlot.rawValue,baseSkillId,sourcePolicy:'native-base-slot-replacement'});
        if(f.duration>0){
          const end=expiry(event);
          if(end){
            insertAfter(end,cursor);
            journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
              kind:'source-original-skill-duration',durationMs:f.duration,expiresAtMs:end.timeMs,...end.expiryReference});
          }
        }
      }
    } else {
      if(!active.has(key)) {journal.push({id:event.id,applied:false,reason:'not-active'});continue;}
      const applied=active.get(key);
      if(event.expectedApplicationId!=null&&event.expectedApplicationId!==applied.id){journal.push({id:event.id,applied:false,reason:'superseded-application'});continue;}
      reset(applied,event);active.delete(key);
    }
  }
  const resolveChange=({actorId,skillId,timeMs,sourceSequencePath})=>changes.findLast(change=>
    change.actorId===actorId&&change.skillId===skillId&&
    (change.timeMs<timeMs||change.timeMs===timeMs&&compareSourceSequencePaths(change.sourceSequencePath,sourceSequencePath)<0));
  return {journal,changes,slotChanges,cooldownModifications,resolveChange,resolveSlot({actorId,slot,fallbackSkillId,timeMs,sourceSequencePath}){
    let skillId=resolveCnGradeSkillId(scenario.actors.find(actor=>actor.id===actorId),fallbackSkillId);
    for(const change of slotChanges)if(change.actorId===actorId&&change.slot===slot&&
        (change.timeMs<timeMs||change.timeMs===timeMs&&compareSourceSequencePaths(change.sourceSequencePath,sourceSequencePath)<0))skillId=change.skillId;
    return skillId;
  },resolve(position) {
    return resolveChange(position)?.index??0;
  }};
}

// A Pet's AfterSkill callback is raised by its own player. Keep its index and
// trigger lifetime in that entity's clock so the following input can use it.
export function createCnPetSkillForms({source,objects,record,setCooldown}) {
  const forms=source.alternateForms??[];
  if(!forms.length)return null;
  const listeners=new Map(),timers=new Map(),markers=new Map(),active=new Map(),finiteSelectors=new Map();
  const sourceKey=element=>`${element.source.assetPath}|${element.source.localId}`;
  const byRef=ref=>ref&&!ref.null&&objects.get(`${ref.assetPath}|${ref.localId}`);
  const guaranteed=f=>f?.formulaParams?.fields?.function_1===1&&f.formulaParams.fields.formulaParamValues[6]>=10000;
  const livingBattleClear=f=>[0,2,64,66].includes(f.clearType?.rawValue)&&f.inheritType?.rawValue===0;
  const selector=element=>{
    const f=element?.data.fields;
    if(element?.source.type!=='ConfigTSwitchSkillIndexElementParams')return null;
    const coexisting=f.switchOriginalSkill===false&&[1,5].includes(f.combineType?.rawValue)&&f.combineNumber===1;
    const cover=f.combineType?.rawValue===3&&livingBattleClear(f)&&
      (f.switchOriginalSkill===false||source.slots[f.skillSlot?.rawValue]?.skillId===f.skillID);
    const finite=!f.switchOriginalSkill&&f.combineType?.rawValue===5&&livingBattleClear(f)&&
      Number.isSafeInteger(f.duration)&&f.duration>0;
    return guaranteed(f)&&f.executeTargetType?.rawValue===0&&
      (coexisting||cover)&&(f.duration===-1||finite)&&f.setSkillCDOnFree===false&&
      (!f.overrideSkillCDOnExecute||Number.isSafeInteger(f.customSkillCDOnExecute)&&f.customSkillCDOnExecute>=0)&&
      forms.some(form=>form.skillId===f.skillID&&((cover||finite)&&f.subSkillIndex===0||form.requestedSkillIndex===f.subSkillIndex))?f:null;
  };
  const isAfterSkill=element=>{
    const f=element?.data.fields;
    return element?.source.type==='ConfigTTriggerElementParams'&&guaranteed(f)&&f.triggerType?.rawValue===1&&f.triggerParam1===6&&
      f.triggerTargetType?.rawValue===2&&f.combineType?.rawValue===5;
  };
  const markerProfile=(element,parents=new Set())=>{
    const f=element?.data.fields,type=element?.source.type;
    // The fixed field does not dispatch a source battlefield exit on hiding
    // a deployed Pet. Pure marker Buffs can also carry that source-clear bit.
    if(!element||!guaranteed(f)||f.executeTargetType?.rawValue!==0||
        !(livingBattleClear(f)||type==='ConfigTBuffElementParams'&&f.clearType?.rawValue===74&&f.inheritType?.rawValue===0)||f.combineType?.rawValue!==3||
        f.time!==-1||f.snapshot!==false||f.mutuallyExclusiveId!==0||f.cancelWithTags?.length||parents.has(sourceKey(element)))return null;
    if(type==='ConfigStealthElementParamas'&&!f.cannotBeSelected&&!f.ignoreCollision&&!f.hitExitStealth&&
        !f.threatDisabled&&!f.alertDisabled)return {owned:[],independent:[]};
    if(type!=='ConfigTBuffElementParams'||f.frequency!==0||f.pauseWhenExecutorLeave!==false||f.stateType!==0||f.types?.includes(203)||
        f.conditionElements?.length||f.injectElementList?.length||f.notDelElementList?.length||
        !Array.isArray(f.injectElementDataList)||!Array.isArray(f.notDelElementDataList)||
        f.elementEffectsList?.some(row=>row.sourceType!=='ConfigBuffElementEffect'||row.fields?.effectExecutionEnvironment?.rawValue!==3))return null;
    const owned=f.injectElementDataList.map(byRef),independent=f.notDelElementDataList.map(byRef);
    const path=new Set([...parents,sourceKey(element)]);
    if(![...owned,...independent].every(child=>selector(child)||markerProfile(child,path)||dispel(child,path)))return null;
    return {owned,independent};
  };
  const dispel=(element,parents=new Set())=>{
    const f=element?.data.fields;
    if(element?.source.type!=='ConfigTImmuneElementParams'||!guaranteed(f)||!Array.isArray(f.elementDataList)||
        f.elementImmuneType?.rawValue!==1||f.executeTargetType?.rawValue!==0||f.immuneCampType?.rawValue!==0||
        f.cancelWithTags?.length||f.tags?.length||f.immuneCustomInt?.length||f.immuneElementTypes?.length||parents.has(sourceKey(element)))return null;
    const direct=f.immuneType?.rawValue===1;
    const consumesImmediately=direct&&f.immuneLayerType?.rawValue===1&&f.destroySelf===1;
    // Native AllLayer decrements the filter on its execution even when the recipient has no matching layer.
    if(!livingBattleClear(f)&&!(consumesImmediately&&f.inheritType?.rawValue===0))return null;
    if(direct?!(consumesImmediately||[0,1].includes(f.immuneLayerType?.rawValue)&&f.destroySelf===-1):
      f.immuneType?.rawValue!==2||f.immuneLayerType?.rawValue!==1||f.destroySelf!==-1||f.combineType?.rawValue!==3||
        f.formulaParams.fields.function_2!==5||!Number.isSafeInteger(f.formulaParams.fields.formulaParamValues[0])||
        f.formulaParams.fields.formulaParamValues[0]<=0)return null;
    const targets=f.elementDataList.map(byRef);
    const path=new Set([...parents,sourceKey(element)]);
    if(!targets.every(target=>selector(target)||isAfterSkill(target)||markerProfile(target,path)||dispel(target,path)))return null;
    return {targets,ms:direct?0:f.formulaParams.fields.formulaParamValues[0]};
  };
  const injectedElements=fields=>{
    if(!fields.triggerEffectList?.length)return null;
    const children=[];
    for(const {fields:e} of fields.triggerEffectList){
      const child=byRef(e.targetElementUID);
      if(!child||e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||e.considerInterrupt||e.bParam1||e.bParam2||e.bParam3||
          ['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
      children.push(child);
    }
    return children;
  };
  const clear=(element,event,ownedBy)=>{
    const key=sourceKey(element),fields=selector(element),marker=markers.get(key);
    if(marker&&(!ownedBy||ownedBy===marker.ownedBy)){
      markers.delete(key);
      for(const child of marker.owned??[])clear(child,event,marker.event.id);
      record({...event,kind:'native-pet-form-element-removed',elementId:element.data.fields.elementConfigId});
    }
    if(!ownedBy)listeners.delete(key);
    const finite=finiteSelectors.get(key);
    const selected=fields&&active.get(fields.skillID);
    const removesFinite=finite&&(!ownedBy||ownedBy===finite.ownedBy);
    if(removesFinite)finiteSelectors.delete(key);
    if(removesFinite||selected?.sourceKey===key&&(!ownedBy||ownedBy===selected.ownedBy)){
      active.delete(fields.skillID);
      record({...event,kind:'native-pet-skill-form-reset',skillId:fields.skillID,requestedSkillIndex:0,elementId:fields.elementConfigId});
    }
  };
  const isBlocked=fields=>!fields.types?.some(tag=>tag===10000||tag===501)&&[...markers.values()].some(marker=>
    marker.blockedIds?.has(fields.elementConfigId));
  const apply=(element,event,ownedBy=null)=>{
    const f=selector(element),immunity=f?null:dispel(element);
    if(f){
      if(isBlocked(f))return true;
      const key=sourceKey(element);
      if(f.combineType.rawValue===5&&(active.get(f.skillID)?.sourceKey===key||finiteSelectors.has(key)))return true;
      active.set(f.skillID,{sourceKey:key,requestedSkillIndex:f.subSkillIndex,ownedBy});
      if(f.duration>0)finiteSelectors.set(key,{element,event,ownedBy,elapsedSeconds:0,
        durationSeconds:qToNumber(qDiv(qFromInt(f.duration),qFromInt(1000)))});
      if(f.overrideSkillCDOnExecute)setCooldown(f.skillID,event.timeMs+f.customSkillCDOnExecute,event);
      record({...event,kind:'native-pet-skill-form-selected',skillId:f.skillID,requestedSkillIndex:f.subSkillIndex,elementId:f.elementConfigId});
    }else if(immunity){
      if(isBlocked(element.data.fields))return true;
      const targets=immunity.targets.filter(target=>!target.data.fields.types?.some(tag=>tag===10000||tag===501));
      for(const target of targets)clear(target,event);
      const ids=targets.map(target=>target.data.fields.elementConfigId);
      if(immunity.ms>0)markers.set(sourceKey(element),{event,elapsedSeconds:0,
        durationSeconds:qToNumber(qDiv(qFromInt(immunity.ms),qFromInt(1000))),blockedIds:new Set(ids)});
      record({...event,kind:'native-pet-form-dispel',elementId:element.data.fields.elementConfigId,filteredElementIds:ids});
    }
    return Boolean(f||immunity);
  };
  const afterSkillProfile=element=>{
    if(!isAfterSkill(element))return null;
    const f=element.data.fields;
    if(f.executeTargetType?.rawValue!==0||f.triggerParam2!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||
        f.deleteChildElement||f.sustainElement!==0||![0,1].includes(f.triggerConditionType?.rawValue)||f.triggerConditionList?.length!==1||
        f.zeroEffectList?.length||f.finishEffectList?.length||!Number.isSafeInteger(f.duration)||f.duration<=0||
        !Number.isSafeInteger(f.triggerIntervalTimes)||f.triggerIntervalTimes<1||!Number.isSafeInteger(f.triggerCounter)||
        !Number.isSafeInteger(f.triggerInv)||f.triggerInv<0)return null;
    const condition=f.triggerConditionList[0].fields;
    if(condition.conditionParam1!==5||!Number.isSafeInteger(condition.conditionParam2)||condition.conditionParam3!==0||
        condition.conditionParam4!==0||condition.conditionParamList?.length)return null;
    const children=injectedElements(f);
    if(!children||!children.some(selector)||!children.every(child=>selector(child)||dispel(child)))return null;
    return {f,skillId:condition.conditionParam2,effects:children.map(element=>({element}))};
  };
  const timerProfile=element=>{
    const f=element?.data.fields;
    if(element?.source.type!=='ConfigTTriggerElementParams'||!guaranteed(f)||f.triggerType?.rawValue!==0||
        f.triggerParam1!==0||!Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<0||
        !Number.isSafeInteger(f.duration)||f.duration!==-1&&f.duration<=0||f.combineType?.rawValue!==3||
        ![0,2,64,66].includes(f.clearType?.rawValue)||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
        f.snapshot!==false||f.triggerTargetType?.rawValue!==0||f.deleteChildElement||
        f.zeroEffectList?.length||f.finishEffectList?.length||f.cancelWithTags?.length)return null;
    const children=injectedElements(f);
    if(!children||!children.every(child=>afterSkillProfile(child)||selector(child)||markerProfile(child)||dispel(child)))return null;
    const clock=createCnNativeTimeTriggerClock(f);
    if(!clock||!f.triggerConditionList.every(({fields:c})=>[...objects.values()].some(node=>
      node.data.fields.elementConfigId===c.conditionParam2&&afterSkillProfile(node))))return null;
    return {clock,children,duration:f.duration};
  };
  const install=(element,event,ownedBy=null)=>{
    if(apply(element,event,ownedBy))return true;
    const marker=markerProfile(element);
    if(marker){
      const elementId=element.data.fields.elementConfigId;
      if(isBlocked(element.data.fields))return true;
      const key=sourceKey(element),application={...event,id:`${event.id}:form-element:${key}`};
      clear(element,application);
      markers.set(key,{...marker,event:application,ownedBy});
      record({...application,kind:'native-pet-form-element-applied',elementId});
      for(const [index,child] of [...marker.owned,...marker.independent].entries())install(child,
        {...application,sourceSequencePath:[...application.sourceSequencePath,index]},index<marker.owned.length?application.id:null);
      return true;
    }
    const afterSkill=afterSkillProfile(element);
    if(!afterSkill){
      const timer=timerProfile(element);
      if(!timer)return false;
      timers.set(sourceKey(element),{...timer,elementId:element.data.fields.elementConfigId,event});
      return true;
    }
    const {f,skillId,effects}=afterSkill;
    const key=sourceKey(element),existing=listeners.get(key);
    if(!existing||event.timeMs>=existing.endMs)listeners.set(key,{elementId:f.elementConfigId,endMs:event.timeMs+f.duration,
      handler:createCnEventTriggerController({f,eventType:6,matches:stop=>stop.skillId===skillId,effects})});
    return true;
  };
  return {install,selected:skillId=>active.get(skillId)?.requestedSkillIndex,
    update({timeMs,sourceSequencePath,deltaSeconds}){
      const expiring=[];
      for(const [key,marker] of markers){
        if(!marker.blockedIds||marker.event.timeMs>=timeMs)continue;
        marker.elapsedSeconds=Math.fround(marker.elapsedSeconds+deltaSeconds);
        if(marker.elapsedSeconds>=marker.durationSeconds)expiring.push([key,marker]);
      }
      const expiringSelectors=[];
      for(const [key,selector] of finiteSelectors){
        if(selector.event.timeMs>=timeMs)continue;
        selector.elapsedSeconds=Math.fround(selector.elapsedSeconds+deltaSeconds);
        if(selector.elapsedSeconds>=selector.durationSeconds)expiringSelectors.push([key,selector]);
      }
      for(const [index,[key,timer]] of [...timers].entries()){
        if(timer.event.timeMs>=timeMs)continue;
        const result=timer.clock.update({deltaSeconds,hasElement:elementId=>[...listeners.values()].some(listener=>
          listener.elementId===elementId&&timeMs<listener.endMs)});
        if(!result.attempted&&!(timer.duration>0&&result.elapsedSeconds>=timer.duration/1000))continue;
        timers.delete(key);
        if(!result.attempted)continue;
        const event={...timer.event,id:`${timer.event.id}:form-timer:${timer.elementId}`,timeMs,
          sourceSequencePath:[...sourceSequencePath,index]};
        record({...event,kind:'native-pet-form-timer',elementId:timer.elementId,...result});
        if(result.passed)timer.children.forEach((child,order)=>install(child,{...event,sourceSequencePath:[...event.sourceSequencePath,order]}));
      }
      for(const [key,marker] of expiring)if(markers.get(key)===marker)markers.delete(key);
      for(const [key,selector] of expiringSelectors)if(finiteSelectors.get(key)===selector)
        clear(selector.element,{...selector.event,timeMs,id:`${selector.event.id}:form-expiry`,
          sourceSequencePath:[...sourceSequencePath.slice(0,-1),1],reason:'source-lifetime'});
    },
    afterSkill(event){
      for(const [key,listener] of [...listeners]){
        if(event.timeMs>=listener.endMs){listeners.delete(key);continue;}
        const result=listener.handler.execute({...event,battleTimeSeconds:event.timeMs/1000});
        for(const action of result.injections??[])apply(action.element,{...event,id:action.id,sourceSequencePath:action.sourceSequencePath});
        if(result.finished)listeners.delete(key);
      }
    }};
}
