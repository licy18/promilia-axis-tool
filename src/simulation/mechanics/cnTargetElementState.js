import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {evaluateCnNativeFormula} from './cnNativeFormula';
import {evaluateCnElementProbability} from './cnElementProbability';
import {resolveCnElementReferenceLifetime,bindCnMutuallyExclusiveDeadline,compareCnMutuallyExclusiveDeadlines,cnElementUpdateDelta} from './cnElementReferenceLifetime';
import {CN_TARGET_BATTLE_CLEAR_POLICY,compileCnNativeActorPropertyInjection,supportsCnNativeActorPropertySource} from './cnActorPropertyEffects';
import {createCnActorSourceTrigger,createCnEventTriggerController} from './cnBeforeSkillTriggers';
import {createCnPetAfterElementProfile,createCnTargetDotProfile,createCnTargetTimeDamageProfile} from './cnActorTimeTriggers';
import {annotateCnNativeLoadoutEffect} from './cnAutomaticLoadoutElements';
import {bindCnOwnedElementLevelParameters,supportsCnOwnSpSource} from './cnSpRecovery';
import {supportsCnSpecificImmunity} from './cnLayerInjections';
import {resolveCnZeroElementInjectionProfile} from './cnTriggeredSkillCasts';

const isTargetLayerOperand=item=>item.elementType===1&&item.targetType===2&&item.typeInt===-1&&item.prefix===1&&item.isFilter===0&&
  Number.isSafeInteger(item.customInt)&&item.customInt<0;

// Current FxElement dispatches CameraShake/Flash as presentation, separate
// from its control-capable kinds. The workbench identifies but does not render.
export function projectCnTargetPresentationSource(event,element){
  const f=element?.data?.fields,type=f?.fxElementType?.rawValue;
  if(element?.source.type!=='ConfigTFxElementParams'||![0,1].includes(type)||f.stateType!==0)return null;
  return {id:event.id,kind:'target-presentation-source',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
    sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,sourceKey:element.key??`${element.source.assetPath}|${element.source.localId}`,
    effectName:f.elementNameVS?.value,presentationKind:type===0?'camera-shake':'hit-flash',presentationRendered:false,executed:false,numericalSideEffects:false,
    reason:type===0?'camera-shake-source-identified-not-rendered':'hit-flash-source-identified-not-rendered'};
}

// Source-ordered state for an explicitly empty, stationary single enemy.
// Actor/source operands still use the actor runtime; a summon is not its owner.
export function createCnTargetElementState({scenario,binding,objects,formulas,resolveActorProperty,bindElementParameters,breakSubscriptions=[],
  onTimeElementEnd,onFrozenEnd}) {
  if(!binding)return null;
  if(binding.policy!=='declared-empty-target-element-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      binding.targetId!==scenario.enemy.id||binding.randomSource?.policy!=='seeded-reference'||
      !Number.isSafeInteger(binding.randomSource.seed)||binding.randomSource.seed<1||binding.randomSource.seed>0xffffffff||
      binding.abnormalResistance!==0||binding.updateClock?.policy!=='source-unscaled-grid-reference')
    throw new Error('CN target state requires current empty enemy state, a declared probability stream and resistance baseline');
  const nodes=new Map(objects.map(object=>[object.key??`${object.source.assetPath}|${object.source.localId}`,object]));
  const life=binding.battleLifecycleReference;
  const fixedBattle=life?.policy==='fixed-target-living-source-battle-reference'&&life.targetId===scenario.enemy.id&&life.battleActive===true;
  const targetUpdateOrder=binding.updateClock.entityOrderIndex??scenario.actors.length;
  if(!Number.isSafeInteger(targetUpdateOrder)||targetUpdateOrder<0)throw new Error('目标元素更新次序缺少实际实体参考');
  const active=new Map(),registeredRuntime=new Map(),unknown=[],commands=[],journal=[],pending=[],rejectedDamageHits=[];
  const dispelledThisTick=new Map();
  let dispelTimeMs=-1;
  let random=binding.randomSource.seed,expiryOrdinal=0;
  const earlier=(a,b)=>a.timeMs<b.timeMs||a.timeMs===b.timeMs&&compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath)<0;
  const idOf=object=>object.data.fields.elementConfigId;
  const keyOf=object=>object.key??`${object.source.assetPath}|${object.source.localId}`;
  const fixedPetEvidence=(event,element)=>event.nativeFixedPetPassive?{
    nativePetInstanceId:event.nativePetInstanceId,nativePetCastId:event.nativePetCastId,
    slot:event.nativeFixedPetPassive.slot,sourceKey:keyOf(element),
    ...(event.nativeFixedPetPassive.causeHitKey?{causedByHitKey:event.nativeFixedPetPassive.causeHitKey}:
      {nativePetStopEventId:event.nativeFixedPetPassive.causeStopId}),
  }:{};
  const sample=()=>{random^=random<<13;random^=random>>>17;random^=random<<5;return (random>>>0)%10000;};
  const changedIds=element=>{
    const ids=new Set(),seen=new Set();
    const walk=value=>{
      if(!value||typeof value!=='object')return;
      if(value.assetPath&&value.localId!=null&&!value.null){
        const key=`${value.assetPath}|${value.localId}`,child=nodes.get(key);
        if(child&&!seen.has(key)){seen.add(key);ids.add(idOf(child));walk(child.data.fields);}
      }
      for(const child of Object.values(value))walk(child);
    };
    ids.add(idOf(element));walk(element.data.fields);return ids;
  };
  const remove=(key,entry,event,reason,parentRemovalReason)=>{
    active.delete(key);
    commands.push({...entry.command,id:`${entry.command.id}:${reason}`,operation:'remove',timeMs:event.timeMs,
      sourceSequencePath:event.sourceSequencePath,
      sourceIdentity:{...entry.command.sourceIdentity,sourceSequencePath:event.sourceSequencePath,
        ...(entry.command.sourceIdentity.nativeDamagePropertyEventId||entry.command.sourceIdentity.nativeTargetBreakEventId?{targetRemovalReason:reason}:{})},modifiers:[],stackDelta:0});
    journal.push({id:`${entry.command.id}:${reason}`,actionId:entry.command.sourceActionId,actorId:entry.command.sourceActorId,
      timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:entry.elementId,effectId:entry.command.effectId,
      kind:'target-element-remove',reason,...(parentRemovalReason?{parentRemovalReason}:{})});
    for(const [childKey,child] of [...active])if(child.parentKey===key)
      remove(childKey,child,event,'owned-parent-remove',parentRemovalReason??reason);
    if(entry.timeRuntime?.finishChildren?.length)onTimeElementEnd?.({entry,event,reason:parentRemovalReason??reason});
    if(entry.frozenOrigin){
      const origin=entry.frozenOrigin,releaseReason=parentRemovalReason??reason;
      journal.push({id:`${entry.command.id}:frozen-end`,kind:'target-frozen-end',elementId:entry.elementId,controlEventId:entry.command.id,
        actorId:origin.actorId,actionId:origin.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,reason:releaseReason,
        nativePetInstanceId:origin.nativePetInstanceId,nativePetCastId:origin.nativePetCastId});
      if(entry.frozenChildren.length)onFrozenEnd({entry,event,reason:releaseReason});
    }
  };
  const advance=event=>{
    if(event.timeMs!==dispelTimeMs){dispelTimeMs=event.timeMs;dispelledThisTick.clear();}
    for(const [key,entry] of [...active])if(active.get(key)===entry&&entry.expiry&&earlier(entry.expiry,event))
      remove(key,entry,entry.expiry,'source-lifetime');
  };
  const admitCoexistingElement=(event,element)=>{
    const cap=element.data.fields.combineNumber;
    if(cap<=0)return;
    const existing=[...active].filter(([,entry])=>entry.elementId===idOf(element));
    if(existing.length>=cap)remove(existing[0][0],existing[0][1],event,'coexist-capacity');
  };
  const currentLayerCount=(event,elementId)=>{
    if(!Number.isSafeInteger(elementId)||elementId<1||!objects.some(object=>idOf(object)===elementId))
      throw new Error(`CN target layer source missing: ${elementId}`);
    const blocker=unknown.find(entry=>entry.ids.has(elementId)&&earlier(entry,event)&&
      (!entry.ownedParentKey||active.get(entry.ownedParentKey)?.command.id===entry.ownedParentApplicationId));
    if(blocker)throw new Error(`CN target layer ${elementId} depends on unimplemented target effects: ${blocker.sourceKey} (${blocker.reason})`);
    return [...active.values()].filter(entry=>entry.elementId===elementId).reduce((sum,entry)=>sum+entry.layers,0);
  };
  const evaluate=(event,programId,parameters)=>{
    advance(event);
    const programs=formulas.filter(program=>program.id===programId);
    if(programs.length!==1)throw new Error('CN target formula missing or ambiguous');
    return evaluateCnNativeFormula({program:programs[0],parameters,resolveProperty:item=>{
      if(isTargetLayerOperand(item))return currentLayerCount(event,parameters[-item.customInt]);
      if(event.summonedItemInstanceId)throw new Error('CN summon source condition requires its own instance element state');
      if(typeof resolveActorProperty!=='function')throw new Error('CN target condition actor/source state missing');
      return resolveActorProperty({item,event,parameters,actorId:event.actorId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
    }});
  };
  const admit=(event,element,parameters=element.data.fields.formulaParams?.fields?.formulaParamValues)=>{
    const formula=element.data.fields.formulaParams?.fields?.function_1;
    const supplied=event.sourceAdmissions?.[event.elementIndex];
    let evaluation,admission;
    if(supplied){
      const program=formulas.find(program=>program.id===formula),indices=new Set();
      for(const item of program?.formula??[]){
        if(item.elementType===3)indices.add(item.typeInt);
        if(item.elementType===1&&item.customInt<0)indices.add(-item.customInt);
      }
      if(element.source.type!=='ConfigTDamageElementParams'||supplied.sourceKey!==keyOf(element)||supplied.elementId!==idOf(element)||
          supplied.programId!==formula||supplied.timeMs!==event.timeMs||
          compareSourceSequencePaths(supplied.sourceSequencePath,event.sourceSequencePath)!==0||
          [...indices].some(index=>supplied.parameters?.[index]!==parameters?.[index])||
          typeof supplied.admission?.admitted!=='boolean'||!Number.isFinite(supplied.evaluation?.value))
        throw new Error('伤害事件准入账本与实际目标包不一致');
      // Replays can add target-side effects at the same time. Verify the
      // original target reads without rerolling the committed admission.
      if(program?.formula.some(isTargetLayerOperand)){
        advance(event);
        for(const [index,item]of program.formula.entries())if(isTargetLayerOperand(item)&&
            currentLayerCount(event,parameters[-item.customInt])!==supplied.evaluation.trace?.[index]?.value)
          throw new Error('有序伤害准入与结算时的实际目标层数不一致');
      }
      evaluation=supplied.evaluation;admission=supplied.admission;
    }else{
      evaluation=evaluate(event,formula,parameters);
      admission=evaluateCnElementProbability({probability:evaluation.value-binding.abnormalResistance,randomSample:sample()});
    }
    journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
      elementId:idOf(element),kind:'target-element-admission',admitted:admission.admitted,evaluation,admission,
      ...fixedPetEvidence(event,element),
      randomSource:binding.randomSource,abnormalResistance:binding.abnormalResistance});
    if(supplied)journal.at(-1).admissionPolicy='source-ordered-damage-admission-reference';
    return admission;
  };
  const unresolved=(event,element,reason)=>{
    const record={eventId:event.id,index:event.elementIndex,sourceKey:keyOf(element),type:element.source.type,
      elementId:idOf(element),actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,reason,
      ...fixedPetEvidence(event,element)};
    unknown.push({...event,ids:changedIds(element),sourceKey:record.sourceKey,reason});
    pending.push(record);return {handled:false,pending:record};
  };
  const apply=(event,element,parentKey=null,depth=0)=>{
    if(depth>16)throw new Error('CN target element child graph is recursive');
    if(event.sourceAreaOperation==='clear'){
      advance(event);
      for(const [key,entry]of [...active])if(entry.sourceAreaInstanceId===event.sourceAreaInstanceId&&entry.elementId===idOf(element))
        remove(key,entry,event,'source-area-clear');
      return {handled:true,admitted:false};
    }
    if(parentKey)event={...event,ownedParentKey:parentKey,ownedParentApplicationId:active.get(parentKey)?.command.id};
    let levelBinding;
    const hitProperty=event.nativeDamageProperty?.targetId!=null,registeredBreak=event.nativeTargetBreak;
    const loadoutProperty=hitProperty||!!registeredBreak;
    if(loadoutProperty){
      const {element:bound,...identity}=bindCnOwnedElementLevelParameters({element,...event.ownedLevelParameters});
      element=bound;levelBinding=identity;
    }else if(bindElementParameters){const bound=bindElementParameters({event,element});element=bound.element;levelBinding=bound.levelBinding;}
    let f=element.data.fields;
    const presentation=projectCnTargetPresentationSource(event,element);
    if(presentation){
      journal.push(presentation);
      return {handled:true,presentationRendered:false};
    }
    if(element.source.type==='ConfigTDisplacementElementParams'){
      const reference=binding.displacementReference;
      const type=f.displacementType?.rawValue,mask=f.entityFilterData==null?0n:/^-?\d+$/.test(String(f.entityFilterData))?BigInt(f.entityFilterData):null;
      const targetFilter=type!==1||reference?.entityType==='Monster'&&f.targetType?.rawValue===1&&
        mask!=null&&(mask===0n?f.entityType?.rawValue===0:(mask&16384n)!==0n);
      if(reference?.policy!=='fixed-target-position-reference'||reference.targetId!==scenario.enemy.id||reference.positionApplied!==false||
          reference.geometryObserved!==false||![0,1].includes(type)||!targetFilter||![0,1].includes(f.moveType?.rawValue)||
          !Number.isFinite(f.speed)||!Number.isSafeInteger(f.durationTime)||f.durationTime<=0||f.combineType?.rawValue!==3||
          f.executeTargetType?.rawValue!==0||f.snapshot!==false||!Array.isArray(f.baseIntParams)||!f.baseIntParams.every(Number.isSafeInteger)||
          type===1&&f.useBindPoint===true)
        return unresolved(event,element,'target-displacement-reference-required');
      // DisplacementElement.BeforeExecute checks entity/type, not function_1.
      // The fixed Monster target is valid; this declared scene keeps its pose.
      advance(event);const key=keyOf(element),previous=active.get(key);
      if(previous)remove(key,previous,event,'cover-replaced');
      const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:f.durationTime,clock:binding.updateClock});
      const source=element.source,command={id:event.id,effectId:`cn-native-target:${key}`,effectName:'目标位移（固定位置参考）',
        operation:'apply',timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,sourceActionId:event.actionId,
        sourceActorId:event.actorId,targetKind:'enemy',targetId:scenario.enemy.id,sourceSequencePath:event.sourceSequencePath,
        stackMode:'replace',maxStacks:1,stackDelta:1,modifiers:[],tags:['cn-native-target','cn-target-displacement-reference'],
        generatedVerified:true,sourceStatus:'verified-battle-effect-generated',appliedToCalculators:true,
        sourceIdentity:{asset:source.assetPath,localId:source.localId,sourceSequencePath:event.sourceSequencePath,
          sameFrameVisibility:'strict-source-sequence',elementLifetime:lifetime.reference,displacementReference:reference}};
      const expiresAtMs=lifetime.reference.expiresAtMs,expiry=expiresAtMs==null?null:{timeMs:expiresAtMs,
        sourceSequencePath:[Math.floor(expiresAtMs/binding.updateClock.stepMs),4,targetUpdateOrder,expiryOrdinal++]};
      active.set(key,{elementId:idOf(element),layers:1,command,expiry,parentKey});commands.push(command);
      journal.push({id:event.id,kind:'target-displacement-fixed-reference',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:idOf(element),sourceDurationMs:f.durationTime,lifetime:lifetime.reference,
        displacementType:type,sourceEntityFilter:mask?.toString()??null,interruptPriority:f.interruptPriority,
        speed:f.speed,positionApplied:false,movementStateApplied:false,geometryObserved:false,reference});
      return {handled:true,admitted:true,positionApplied:false};
    }
    let admission;
    try{admission=admit(event,element);}catch(error){return unresolved(event,element,error.message);}
    if(!admission.admitted)return {handled:true,admitted:false};
    const immuneBypass=f.types?.some(tag=>tag===10000||tag===501);
    const filter=!immuneBypass&&[...active.values()].find(entry=>entry.immunityIds?.has(idOf(element)));
    if(filter){
      journal.push({id:event.id,kind:'target-element-filtered',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:idOf(element),filteredByElementId:filter.elementId,...fixedPetEvidence(event,element)});
      return {handled:true,admitted:false};
    }
    if(event.nativePetInstanceId&&supportsCnSpecificImmunity(element,{target:true})&&f.destroySelf===-1){
      const definitions=f.elementDataList.map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`));
      if(definitions.some(node=>!['ConfigTBuffElementParams','ConfigTImmuneElementParams'].includes(node?.source.type)))
        return unresolved(event,element,'target-specific-immunity-unsupported-recipient-elements');
      const coexist=f.combineType.rawValue===1;
      const immunityIds=new Set(definitions.map(idOf)),key=coexist?`${keyOf(element)}:${event.id}`:keyOf(element),params=f.formulaParams.fields;
      const totalMs=evaluate(event,params.function_2,params.formulaParamValues).value;
      const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs,clock:binding.updateClock}).reference;
      if(active.has(key))remove(key,active.get(key),event,'cover-replaced');
      if(coexist)admitCoexistingElement(event,element);
      for(const blockedId of immunityIds){
        currentLayerCount(event,blockedId);
        const match=[...active].find(([,entry])=>entry.elementId===blockedId);
        if(!match)continue;
        const [matchKey,entry]=match,identity=entry.command.sourceIdentity;
        if(nodes.get(`${identity.asset}|${identity.localId}`)?.data.fields.types?.some(tag=>tag===10000||tag===501))continue;
        const alreadyFreed=dispelledThisTick.get(blockedId);
        if(alreadyFreed&&earlier(alreadyFreed,entry.command))continue;
        // Unlimited specific dispel removes all layers of the first instance.
        // Its presence remains observable to Self checks until the late sweep.
        dispelledThisTick.set(blockedId,entry.command);
        remove(matchKey,entry,event,'source-specific-dispel');
      }
      const command={id:event.id,effectId:`cn-native-target:${key}`,effectName:f.elementNameVS?.value,operation:'apply',
        sourceActorId:event.actorId,sourceActionId:event.actionId,timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,
        targetKind:'enemy',targetId:scenario.enemy.id,sourceSequencePath:event.sourceSequencePath,stackMode:'replace',maxStacks:1,stackDelta:1,
        modifiers:[],tags:['cn-native-target','cn-native-filter'],generatedVerified:true,sourceStatus:'verified-battle-effect-generated',
        appliedToCalculators:true,sourceIdentity:{asset:element.source.assetPath,localId:element.source.localId,
          sourceSequencePath:event.sourceSequencePath,sameFrameVisibility:'strict-source-sequence',elementLifetime:lifetime}};
      const end=lifetime.expiresAtMs,expiry=end==null?null:{timeMs:end,sourceSequencePath:[end/binding.updateClock.stepMs,4,targetUpdateOrder,1,expiryOrdinal++]};
      active.set(key,{elementId:idOf(element),layers:1,command,expiry,parentKey,immunityIds});commands.push(command);
      journal.push({id:event.id,kind:'target-specific-immunity',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:idOf(element),filteredElementIds:[...immunityIds],lifetime,
        nativePetCastId:event.nativePetCastId,nativePetInstanceId:event.nativePetInstanceId,...fixedPetEvidence(event,element)});
      return {handled:true,admitted:true};
    }
    if(element.source.type==='ConfigTSpElementParams'){
      const target=binding.displacementReference,life=binding.battleLifecycleReference;
      if(target?.policy!=='fixed-target-position-reference'||target.entityType!=='Monster'||target.targetId!==scenario.enemy.id||
          life?.policy!=='fixed-target-living-source-battle-reference'||life.targetId!==scenario.enemy.id||life.battleActive!==true||
          !supportsCnOwnSpSource({element,formulas}))
        return unresolved(event,element,'target-sp-receiver-unimplemented');
      // SpElement transmits RecoverSP to its executor. The fixed Monster has
      // no SPSystem, so this cannot generate a resource packet for the source.
      const params=f.formulaParams.fields,amount=evaluate(event,params.function_2,params.formulaParamValues).value;
      journal.push({id:`${event.id}:transmit`,kind:'target-sp-no-receiver-system',actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:idOf(element),targetId:scenario.enemy.id,
        amount,admission,reason:'source-recover-sp-no-receiver-system'});
      return {handled:true,admitted:true};
    }
    if(element.source.type==='ConfigTTriggerElementParams'){
      if(event.nativeFixedPetPassive?.skillId===5101643&&idOf(element)===520201031&&
          f.triggerType?.rawValue===2&&f.zeroTriggerConditionType?.rawValue===3&&
          f.zeroTriggerConditionList.length===1&&f.zeroTriggerConditionList[0].fields.conditionParam1===1){
        const markerId=f.zeroTriggerConditionList[0].fields.conditionParam2;
        if(currentLayerCount(event,markerId)>0)return {handled:true,admitted:false};
        const scheduledExpirations=[];
        for(const [index,{fields:effect}]of f.zeroEffectList.entries()){
          const ref=effect.targetElementUID,child=nodes.get(`${ref.assetPath}|${ref.localId}`);
          if(effect.effectType.rawValue!==0||effect.targetType.rawValue!==0||!child)
            throw new Error('极寒王威的零帧效果缺少真实目标或元素');
          const result=inject({...event,id:`${event.id}:on-acquire:${index}`,
            sourceSequencePath:[...event.sourceSequencePath,index]},child,null,depth+1);
          scheduledExpirations.push(...(result.scheduledExpirations??[]));
        }
        return {handled:true,admitted:true,scheduledExpirations};
      }
      const runtime=createCnActorSourceTrigger({element,objects,formulas,targetBreakReference:true});
      const timeRuntime=createCnTargetTimeDamageProfile({element,objects,fixedBattle});
      const acquire=event.nativePetInstanceId?createCnPetAfterElementProfile({element,objects,formulas,targetReference:true}):null;
      const zero=resolveCnZeroElementInjectionProfile({element,objects,targetReference:true});
      const bossScene=scenario.sourceProject?.metadata?.cnBossScenario;
      const dormantDamageListener=event.nativePetInstanceId&&bossScene?.enemyAttacks===false&&bossScene.enemyMoves===false&&
        f.triggerType?.rawValue===1&&f.triggerParam1===2&&f.triggerTargetType?.rawValue===0&&f.combineType?.rawValue===3&&
        f.duration>0&&f.snapshot===false&&f.inheritType?.rawValue===0&&
        ['zeroEffectList','finishEffectList'].every(name=>f[name]?.length===0)&&[0,2].includes(f.clearType?.rawValue);
      if((!runtime||!runtime.targetBreak)&&!timeRuntime&&!dormantDamageListener&&!acquire&&!zero||f.executeTargetType?.rawValue!==0||
          !dormantDamageListener&&![0,64].includes(f.clearType?.rawValue)||
          !timeRuntime&&f.deleteChildElement!==false||f.cancelWithTags?.length)
        return unresolved(event,element,'target-event-handler-unimplemented');
      const coexist=timeRuntime&&f.combineType?.rawValue===1;
      if(coexist)admitCoexistingElement(event,element);
      const sourceKey=keyOf(element),key=coexist?`${sourceKey}:${event.id}`:sourceKey,previous=active.get(key);
      if(previous&&acquire&&f.combineType?.rawValue===5)return {handled:true,admitted:false};
      if(previous)remove(key,previous,event,'cover-replaced');
      const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:f.duration,clock:binding.updateClock});
      const command={id:event.id,effectId:`cn-native-target:${key}`,effectName:f.elementNameVS?.value??String(idOf(element)),
        operation:'apply',timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,
        sourceActionId:event.actionId,sourceActorId:event.actorId,targetKind:'enemy',targetId:scenario.enemy.id,
        sourceSequencePath:event.sourceSequencePath,stackMode:'replace',maxStacks:1,stackDelta:1,modifiers:[],
        generatedVerified:true,sourceStatus:'verified-battle-effect-generated',appliedToCalculators:true,tags:['cn-native-target','cn-native-trigger'],
        sourceIdentity:{asset:element.source.assetPath,localId:element.source.localId,sourceSequencePath:event.sourceSequencePath,
          sameFrameVisibility:'strict-source-sequence',elementLifetime:lifetime.reference}};
      const expiresAtMs=lifetime.reference?.expiresAtMs??null,expiry=expiresAtMs==null?null:{timeMs:expiresAtMs,
        sourceSequencePath:[Math.floor(expiresAtMs/binding.updateClock.stepMs),4,targetUpdateOrder,expiryOrdinal++]};
      if(timeRuntime&&expiry)expiry.sourceSequencePath=[Math.floor(expiresAtMs/binding.updateClock.stepMs),4,targetUpdateOrder,1,expiryOrdinal++];
      const acquireRuntime=acquire?createCnEventTriggerController({f,eventType:acquire.eventType,matches:acquire.matches,effects:acquire.effects}):null;
      const entry={elementId:idOf(element),layers:1,command,expiry,parentKey,runtime,timeRuntime,acquireRuntime,origin:event};
      const ending=!!timeRuntime?.finishChildren?.length;
      const parentExpiry=ending&&parentKey?active.get(parentKey)?.expiry:null;
      if(parentExpiry)parentExpiry.sourceSequencePath=[Math.floor(parentExpiry.timeMs/binding.updateClock.stepMs),4,targetUpdateOrder,1,expiryOrdinal++];
      active.set(key,entry);commands.push(command);
      journal.push({id:event.id,kind:'target-event-listener',elementId:idOf(element),actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,eventType:runtime?.eventType??acquire?.eventType??(dormantDamageListener?2:null),lifetime:lifetime.reference,
        ...(dormantDamageListener?{policy:'source-fixed-target-no-outgoing-damage-listener'}:{}),
        ...(zero?{policy:zero.policy,triggerPhase:'zero'}:{}),
        ...(timeRuntime?{policy:timeRuntime.policy,intervalMs:f.triggerParam2,maximumCount:timeRuntime.maximumCount}:{})});
      for(const [index,child]of (timeRuntime?.zeroChildren??(zero?[zero]:[])).entries())inject({...event,id:`${event.id}:on-acquire:${index}`,
        sourceSequencePath:[...event.sourceSequencePath,index]},child.element,null,depth+1);
      return {handled:true,admitted:true,...(timeRuntime?{timeTrigger:{key,entry,
        ...(ending?{scheduledExpirations:[expiry,parentExpiry].filter(Boolean)}:{})}}:{})};
    }
    if(element.source.type==='ConfigTControlElementParams'){
      const control=binding.controlReference,params=f.formulaParams?.fields;
      const controlFlags=f.eControlType?.rawValue;
      // CannotPetCatch has no input in the fixed-target combat reference.
      const tauntDisablesCatch=controlFlags===(8|0x2000);
      const directPet=event.nativePetInstanceId&&event.selfEntityId===event.nativePetInstanceId&&event.sourceEntityId===event.nativePetInstanceId;
      const customPetControl=directPet&&f.eControlPreset?.rawValue===0&&f.clearType?.rawValue===0&&
        f.inheritType?.rawValue===0&&f.mutuallyExclusiveId===0&&!f.cancelWithTags?.length;
      const taunt=(controlFlags===8||tauntDisablesCatch)&&params?.function_2===5&&
        (customPetControl||f.eControlPreset?.rawValue===1&&f.clearType?.rawValue===66);
      // These flags constrain the fixed Monster without freezing animation.
      const movementMask=2|0x100|0x200|0x800|0x2000;
      const root=customPetControl&&(controlFlags&2)!==0&&(controlFlags&~movementMask)===0&&[5,11].includes(params?.function_2);
      if((taunt||root)&&f.combineType?.rawValue===3&&f.snapshot===false&&f.executeTargetType?.rawValue===0&&
          params?.function_1===1&&!f.injectElementAfterFrozen?.length&&f.animationType?.rawValue===0){
        const summonedTaunt=event.areaOverlapPolicy==='stationary-default-hit-area-overlap-reference'&&event.sourceAreaInstanceId&&
          event.selfEntityId===event.nativeEnemyInstanceId&&event.sourceEntityId;
        if(control?.policy!=='stationary-hypothetical-target-no-extra-immunity'||control.diminishingReturns!==false||
            !customPetControl&&!summonedTaunt)
          return unresolved(event,element,'target-taunt-entity-reference-required');
        const value=evaluate(event,params.function_2,params.formulaParamValues).value;
        if(!Number.isSafeInteger(value)||value<=0)return unresolved(event,element,'target-control-duration-unimplemented');
        const key=keyOf(element),previous=active.get(key);
        if(previous)remove(key,previous,event,'cover-replaced');
        const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:value,clock:binding.updateClock});
        const tauntTarget=taunt?{tauntTargetId:event.selfEntityId}:{};
        const petControl=customPetControl?{nativePetInstanceId:event.nativePetInstanceId,nativePetCastId:event.nativePetCastId,controlFlags}:{};
        const command={id:event.id,effectId:`cn-native-target:${key}`,effectName:taunt?'嘲讽':'束缚',operation:'apply',timeMs:event.timeMs,
          durationMs:scenario.time.durationMs-event.timeMs+1,targetKind:'enemy',targetId:scenario.enemy.id,
          sourceActorId:event.actorId,sourceActionId:event.actionId,sourceSequencePath:event.sourceSequencePath,
          stackMode:'replace',maxStacks:1,stackDelta:1,modifiers:[],
          tags:['cn-native-target','cn-control-reference',...(taunt?['cn-taunt-reference']:[])],
          generatedVerified:true,sourceStatus:'verified-battle-effect-generated',appliedToCalculators:true,
          sourceIdentity:{asset:element.source.assetPath,localId:element.source.localId,sourceSequencePath:event.sourceSequencePath,
            sameFrameVisibility:'strict-source-sequence',elementLifetime:lifetime.reference,controlReference:control,
            nativeEnemyInstanceId:event.nativeEnemyInstanceId,attackerEntityId:event.selfEntityId,sourceEntityId:event.sourceEntityId,
            ...tauntTarget,...petControl,sourceAreaInstanceId:event.sourceAreaInstanceId,geometryObserved:false,
            ...(tauntDisablesCatch?{disablesPetCatch:true}:{})}};
        const expiresAtMs=lifetime.reference?.expiresAtMs??null,expiry=expiresAtMs==null?null:{timeMs:expiresAtMs,
          sourceSequencePath:[Math.floor(expiresAtMs/binding.updateClock.stepMs),4,targetUpdateOrder,expiryOrdinal++]};
        active.set(key,{elementId:idOf(element),layers:1,command,expiry,parentKey,sourceAreaInstanceId:event.sourceAreaInstanceId});
        commands.push(command);journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,elementId:idOf(element),kind:taunt?'target-taunt-reference':'target-control-reference',
          ...tauntTarget,...petControl,
          sourceAreaInstanceId:event.sourceAreaInstanceId,durationMs:lifetime.durationMs,lifetime:lifetime.reference,
          areaOverlapPolicy:event.areaOverlapPolicy,geometryObserved:false,presentationRendered:false,
          ...(tauntDisablesCatch?{disablesPetCatch:true}:{})});
        return {handled:true,admitted:true};
      }
      const children=(f.injectElementAfterFrozen??[]).filter(ref=>!ref.null).map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`));
      const presentationChild=child=>child?.source.type==='ConfigTFxElementParams'&&child.data.fields.fxElementType?.rawValue===0;
      const flatFrozen=f.frozenCurve?.fields?.keys?.length>0&&f.frozenCurve.fields.keys.every(key=>
        key.value?._serializedValue==='0'&&key.inSlope?._serializedValue==='0'&&key.outSlope?._serializedValue==='0');
      const frozenFlags=f.eControlType?.rawValue;
      const disablesPetCatch=frozenFlags===(23|8192);
      const fixedFrozen=params?.function_2===5&&flatFrozen&&(frozenFlags===23||disablesPetCatch)&&f.animationType?.rawValue===0&&
        f.frozenCd===0&&f.frozenHit===false&&f.frozenShake===false&&f.frozenFadeEnable===false&&
        children.every(presentationChild);
      const commonFrozen=f.elementConfigId===394&&!f.injectElementAfterFrozen?.length&&params?.function_2===107207;
      // These control flags affect the frozen entity's behavior and presentation.
      // ControlElement.Update reads the camp/world scale independently of the
      // frozen entity's animation curve. This reference has a stationary Boss.
      const stationaryFrozenMask=0x2ff7;
      const petFrozen=fixedBattle&&directPet&&params?.function_2===5&&f.combineType?.rawValue===3&&
        Number.isSafeInteger(frozenFlags)&&(frozenFlags&0x13)===0x13&&(frozenFlags&~stationaryFrozenMask)===0&&
        f.animationType?.rawValue===0&&f.executeTargetType?.rawValue===0&&f.clearType?.rawValue===0&&f.inheritType?.rawValue===0&&
        f.mutuallyExclusiveId===0&&!f.cancelWithTags?.length&&f.frozenCd===0&&f.frozenCurve?.fields?.keys?.length>0&&
        typeof onFrozenEnd==='function'&&children.every(child=>presentationChild(child)||
          child?.source.type==='ConfigTDamageElementParams'&&child.data.fields.damageType?.rawValue===12);
      const frostGate=event.nativeFixedPetPassive?.skillId===5101643&&idOf(element)===520201029&&params?.function_1===1006;
      if(control?.policy!=='stationary-hypothetical-target-no-extra-immunity'||control.diminishingReturns!==false||
          f.eControlPreset?.rawValue!==3||f.snapshot!==false||!params||(params.function_1!==1&&!frostGate)||
          !(petFrozen||f.combineType?.rawValue===5&&(commonFrozen||fixedFrozen)))
        return unresolved(event,element,'target-control-reference-unimplemented');
      const key=keyOf(element),previous=active.get(key);
      if(previous&&!petFrozen){journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:idOf(element),kind:'target-control-blocked-existing',controlReference:control});return {handled:true,admitted:false};}
      const value=evaluate(event,params.function_2,params.formulaParamValues).value;
      if(!Number.isSafeInteger(value)||value<=0) return unresolved(event,element,'target-control-duration-unimplemented');
      if(petFrozen){
        if(previous)remove(key,previous,{...event,sourceSequencePath:[...event.sourceSequencePath,0]},'cover-replaced');
        event={...event,sourceSequencePath:[...event.sourceSequencePath,1]};
      }
      const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:value,clock:binding.updateClock});
      const petControl=petFrozen?{nativePetInstanceId:event.nativePetInstanceId,nativePetCastId:event.nativePetCastId,controlFlags:frozenFlags}:{};
      const source=element.source,command={id:event.id,effectId:`cn-native-target:${key}`,effectName:'冻结',operation:'apply',
        timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,sourceActionId:event.actionId,sourceActorId:event.actorId,
        targetKind:'enemy',targetId:scenario.enemy.id,sourceSequencePath:event.sourceSequencePath,stackMode:'replace',maxStacks:1,stackDelta:1,
        generatedVerified:true,sourceStatus:'verified-battle-effect-generated',appliedToCalculators:true,tags:['cn-native-target','cn-control-reference'],modifiers:[],
        sourceIdentity:{asset:source.assetPath,localId:source.localId,sourceSequencePath:event.sourceSequencePath,
          sameFrameVisibility:'strict-source-sequence',elementLifetime:lifetime.reference,controlReference:control,...petControl,
          ...(disablesPetCatch?{disablesPetCatch:true}:{})}};
      const expiresAtMs=lifetime.reference?.expiresAtMs??null;
      const expiry=expiresAtMs==null?null:{timeMs:expiresAtMs,sourceSequencePath:[Math.floor(expiresAtMs/binding.updateClock.stepMs),4,scenario.actors.length,expiryOrdinal++]};
      active.set(key,{elementId:idOf(element),layers:1,command,expiry,parentKey,
        ...(petFrozen?{frozenOrigin:event,frozenChildren:children}:{})});commands.push(command);
      journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
        elementId:idOf(element),kind:'target-control-reference',durationMs:lifetime.durationMs,lifetime:lifetime.reference,controlReference:control,
        ...fixedPetEvidence(event,element),
        presentationRendered:false,...petControl,...(petFrozen?{controlPreset:'frozen'}:{}),
        ...(disablesPetCatch?{disablesPetCatch:true}:{})});
      if(petFrozen)return {handled:true,admitted:true,...(expiry?{scheduledExpirations:[expiry]}:{})};
      for(const [index,child]of children.entries())journal.push({id:`${event.id}:presentation:${index}`,actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,index],elementId:idOf(child),parentElementId:idOf(element),
        kind:'target-control-presentation-source',sourceKey:keyOf(child),presentationRendered:false,executed:false,
        reason:'camera-shake-source-identified-not-rendered'});
      return {handled:true,admitted:true};
    }
    const controlImmunity=element.source.type==='ConfigTImmuneElementParams'&&
      binding.controlReference?.policy==='stationary-hypothetical-target-no-extra-immunity'&&
      f.immuneType?.rawValue===0&&f.elementImmuneType?.rawValue===0&&f.immuneCampType?.rawValue===0&&
      f.tags?.length===1&&f.tags[0]===55&&!f.elementDataList?.length&&!f.immuneElementTypes?.length&&
      Array.isArray(f.immuneCustomInt)&&f.immuneCustomInt.length>0&&f.immuneCustomInt.every(Number.isSafeInteger)&&
      f.destroySelf===-1&&f.snapshot===false;
    if(controlImmunity){
      const duration=evaluate(event,f.formulaParams.fields.function_2,f.formulaParams.fields.formulaParamValues).value;
      if(!Number.isSafeInteger(duration)||duration<=0)return unresolved(event,element,'target-control-immunity-duration-unimplemented');
      f={...f,time:duration,frequency:0};
    }
    const isBuff=element.source.type==='ConfigTBuffElementParams';
    const sourceId=event.sourceEntityId??event.actorId;
    // SourceDead|ExitBattle is dormant only in this explicit living-source
    // fixed battle. InheritType describes a later copy, not this injection.
    const heroSourceDeathClear=f.clearType?.rawValue===66&&life?.sourceActorIds?.includes(sourceId)&&
      scenario.actors.some(actor=>actor.id===sourceId&&actor.initialHp!==0);
    const petSourceDeathClear=[2,66].includes(f.clearType?.rawValue)&&event.nativePetInstanceId&&sourceId===event.nativePetInstanceId&&
      scenario.sourceProject?.metadata?.cnBossScenario?.enemyAttacks===false;
    const sourceDeathClear=fixedBattle&&(heroSourceDeathClear||petSourceDeathClear);
    const battleExitClear=f.clearType?.rawValue===64&&fixedBattle;
    const dot=event.nativePetInstanceId?createCnTargetDotProfile({element,fixedBattle}):null;
    const combine=f.combineType?.rawValue,sourceKey=keyOf(element);
    let property;
    if(!isBuff&&!controlImmunity&&!dot){
      const sourceExitReference=(sourceDeathClear||battleExitClear)&&CN_TARGET_BATTLE_CLEAR_POLICY;
      if(!supportsCnNativeActorPropertySource(element,1,null,sourceExitReference,formulas,false,!!event.nativePetGene))return unresolved(event,element,'target-element-opcode-unimplemented');
      property=compileCnNativeActorPropertyInjection({scenario,event:{...event,targetEntityId:scenario.enemy.id,targetRandomSamples:{0:admission.randomSample},
        ...(sourceDeathClear||battleExitClear?{fixedBattleReference:life}:{})},
        element,layerCount:1,index:0,evaluate:(id,parameters)=>evaluate(event,id,parameters),clock:binding.updateClock,sourceExitReference,
        existingBlockProperty:active.get(sourceKey)?.command??null});
      if(property.journal.calculationCondition)return unresolved(event,element,'target-owned-calculation-condition-unimplemented');
      if(property.journal.blocked){
        journal.push({...property.journal,id:event.id,kind:'target-property-blocked-existing',sourceSequencePath:event.sourceSequencePath});
        return {handled:true,admitted:false};
      }
    }
    const coexist=combine===1&&!isBuff;
    const exclusive=isBuff&&combine===2&&f.time>0&&(f.mutuallyExclusiveId===0||
      event.nativeFixedPetPassive?.skillId===5101643&&idOf(element)===520201030&&f.mutuallyExclusiveId===idOf(element));
    const block=combine===5&&(isBuff||property||dot?.terminalDamage);
    if(![3,4].includes(combine)&&!exclusive&&!coexist&&!block||combine===4&&(!Number.isSafeInteger(f.combineNumber)||f.combineNumber<1)||
        !Number.isSafeInteger(f.time)||!(f.time>0||f.time===-1)||
        !dot&&!(f.frequency<=0||f.frequency>0&&f.frequencyType?.rawValue===0)||
        isBuff&&f.pauseWhenExecutorLeave!==false||f.executeTargetType?.rawValue!==0||!sourceDeathClear&&![0,64].includes(f.clearType?.rawValue)||
        ['conditionElements','cancelWithTags','injectElementList','notDelElementList'].some(key=>f[key]?.length))
      return unresolved(event,element,'target-buff-lifecycle-unimplemented');
    const key=coexist?`${sourceKey}:${event.id}`:sourceKey,previous=active.get(key);
    if(block&&(isBuff||dot)&&previous){
      journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
        elementId:idOf(element),sourceKey,kind:'target-buff-blocked-existing',before:previous.layers,after:previous.layers});
      return {handled:true,admitted:false};
    }
    if(coexist)admitCoexistingElement(event,element);
    let lifetime=property?{durationMs:property.command.durationMs,reference:property.journal.lifetime}:
      resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:f.time,clock:binding.updateClock});
    if(exclusive){
      lifetime=bindCnMutuallyExclusiveDeadline(lifetime,event.timeMs,binding.updateClock);
      if(previous){
        const decision=compareCnMutuallyExclusiveDeadlines(previous.command.sourceIdentity.elementLifetime,lifetime.reference,{timeMs:event.timeMs,clock:binding.updateClock});
        journal.push({id:`event:${event.id}:mutual`,kind:decision.replace?'target-mutually-exclusive-replaced':'target-mutually-exclusive-rejected',
          actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:idOf(element),...decision});
        if(!decision.replace)return {handled:true,admitted:false};
        remove(key,previous,event,'mutually-exclusive-longer');
      }
    }
    if(combine===3&&previous)remove(key,previous,event,'cover-replaced');
    const beforeLayers=previous?.layers??0;
    const layers=combine===4?Math.min(beforeLayers+1,f.combineNumber):1;
    const source=element.source,command=annotateCnNativeLoadoutEffect({id:event.id,effectId:`cn-native-target:${key}`,effectName:f.elementNameVS?.value??String(idOf(element)),
      operation:'apply',timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,
      sourceActionId:event.actionId,sourceActorId:event.actorId,targetKind:'enemy',targetId:scenario.enemy.id,
      sourceSequencePath:event.sourceSequencePath,stackMode:combine===4?'stack':'replace',maxStacks:combine===4?f.combineNumber:1,stackDelta:1,
      generatedVerified:true,sourceStatus:'verified-battle-effect-generated',appliedToCalculators:true,tags:['cn-native-target'],
      modifiers:property?.command.modifiers??[],
      sourceIdentity:{asset:source.assetPath,localId:source.localId,sourceSequencePath:event.sourceSequencePath,
        ...(event.nativePetCastId?{nativePetCastId:event.nativePetCastId,nativePetInstanceId:event.nativePetInstanceId}:{}),
        sameFrameVisibility:'strict-source-sequence',elementLifetime:lifetime.reference,
        ...(sourceDeathClear||battleExitClear?{battleLifecycleReference:life,clearType:f.clearType.rawValue,inheritType:f.inheritType?.rawValue}:{}),
        ...(parentKey?{ownedParentEffectId:`cn-native-target:${parentKey}`}:{})}},loadoutProperty?{...event,kind:'property',element}:null);
    const expiresAtMs=lifetime.reference?.expiresAtMs??(f.time===-1?null:event.timeMs+lifetime.durationMs);
    const expiry=dot||expiresAtMs==null?null:{timeMs:expiresAtMs,
      sourceSequencePath:[Math.floor(expiresAtMs/binding.updateClock.stepMs),4,targetUpdateOrder,expiryOrdinal++]};
    let timeTrigger;
    if(dot&&combine===4&&previous){
      // DotDamageElement.Combine retains the first application, snapshot and tick count.
      const current=previous.timeRuntime;
      if(dot.totalSeconds>Math.fround(current.totalSeconds-current.elapsedSeconds))
        current.totalSeconds=Math.fround(current.elapsedSeconds+dot.totalSeconds);
      previous.layers=layers;
    }else{
      const entry={elementId:idOf(element),layers,command,expiry,parentKey};
      if(dot){
        entry.origin=event;entry.timeRuntime=dot;
        entry.dotSnapshot={timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath};
        timeTrigger={key,entry};
      }
      active.set(key,entry);
    }
    commands.push(command);
    journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
      elementId:idOf(element),effectId:command.effectId,sourceKey,kind:dot?'target-dot-apply':property?'target-property-apply':controlImmunity?'target-control-immunity-fixed-reference':'target-buff-apply',
      ...fixedPetEvidence(event,element),
      before:beforeLayers,after:layers,
      ...(levelBinding?{levelBinding}:{}),
      ...(hitProperty?{targetEntityId:scenario.enemy.id,causedByHitKey:event.nativeDamageProperty.hitKey,
        nativeDamagePropertyEventId:event.nativeDamageProperty.id}:{}),
      ...(registeredBreak?{targetEntityId:scenario.enemy.id,causedByHitKey:registeredBreak.hitKey,nativeTargetBreakEventId:registeredBreak.id,
        targetBreakListenerId:registeredBreak.listenerId}:{}),
      ...(sourceDeathClear||battleExitClear?{battleLifecycleReference:life,clearType:f.clearType.rawValue,inheritType:f.inheritType?.rawValue}:{}),
      ...(property?{effectName:property.journal.effectName,attributeId:f.attributeID.rawValue,valueRaw:property.journal.valueRaw,
        ...(property.journal.properties?{properties:property.journal.properties}:{})}:{}),lifetime:lifetime.reference,
      presentationRendered:false});
    const timeTriggers=[];
    for(const [listIndex,name] of ['injectElementDataList','notDelElementDataList'].entries())for(const [index,ref] of (f[name]??[]).entries()){
      if(ref.null)continue;
      const child=nodes.get(`${ref.assetPath}|${ref.localId}`);
      if(!child)throw new Error('CN target Buff child source missing');
      const childResult=inject({...event,id:`${event.id}:child:${listIndex}:${index}`,sourceSequencePath:[...event.sourceSequencePath,listIndex,index]},
        child,listIndex===0?key:null,depth+1);
      if(childResult.timeTrigger)timeTriggers.push(childResult.timeTrigger);
      timeTriggers.push(...(childResult.timeTriggers??[]));
    }
    return {handled:true,admitted:true,timeTrigger,timeTriggers};
  };
  const inject=(event,element,parentKey=null,depth=0)=>{
    const result=apply(event,element,parentKey,depth);
    if(!result.admitted||element.source.type!=='ConfigTBuffElementParams')return result;
    const timeTriggers=[...(result.timeTriggers??[])],elementId=idOf(element);
    for(const [index,[key,entry]]of [...active].entries()){
      if(!entry.acquireRuntime)continue;
      const position={...event,id:`${event.id}:after-get:${index}`,eventType:10,elementId,battleTimeSeconds:event.timeMs/1000,
        sourceSequencePath:[...event.sourceSequencePath,Number.MAX_SAFE_INTEGER,index]};
      const afterGet=entry.acquireRuntime.execute({...position,
        hasSelfElement:id=>currentLayerCount(position,id)>0,
        evaluateTriggerCondition:(id,parameters)=>evaluateCnNativeFormula({program:formulas.find(row=>row.id===id),
          parameters,resolveProperty:item=>currentLayerCount(position,parameters[-item.customInt])}).value});
      if(!afterGet.passed)continue;
      journal.push({id:position.id,kind:'target-after-element-trigger',timeMs:event.timeMs,sourceSequencePath:position.sourceSequencePath,
        actorId:entry.origin.actorId,targetEntityId:scenario.enemy.id,elementId:entry.elementId,eventElementId:elementId,count:afterGet.count});
      for(const effect of afterGet.injections){
        const child={...entry.origin,id:`${entry.origin.id}:${effect.id}`,timeMs:event.timeMs,sourceSequencePath:effect.sourceSequencePath};
        const applied=inject(child,effect.element,null,depth+1);
        if(applied.timeTrigger)timeTriggers.push(applied.timeTrigger);
        timeTriggers.push(...(applied.timeTriggers??[]));
      }
      if(afterGet.finished)remove(key,entry,position,'source-trigger-counter-complete');
    }
    return {...result,timeTriggers};
  };
  const dispatch=event=>{
    advance(event);
    const listeners=[...active].filter(([,entry])=>entry.runtime?.eventType===event.eventType&&earlier(entry.origin,event));
    const registered=event.eventType===27?breakSubscriptions.filter(s=>s.targetId===event.targetId&&earlier(s.origin,event)&&
      (event.timeMs<s.endMs||event.timeMs===s.endMs&&s.endSourceSequencePath&&
        compareSourceSequencePaths(event.sourceSequencePath,s.endSourceSequencePath)<0)):[];
    for(const subscription of registered){
      const {origin}=subscription;
      if(!event.causedByHitKey||event.targetId!==scenario.enemy.id||origin.targetEntityId!==origin.actorId||
        binding.battleLifecycleReference?.policy!=='fixed-target-living-source-battle-reference'||
        !binding.battleLifecycleReference.sourceActorIds?.includes(origin.actorId))
        throw new Error('登记的敌方监听需要同一场战斗的实际击破和佩戴者');
      let runtime=registeredRuntime.get(origin.id);
      if(!runtime){
        runtime=createCnActorSourceTrigger({element:origin.element,objects,formulas,targetBreakReference:'owner-registered-enemy-reference'});
        if(!runtime?.registeredEnemyBreak)throw new Error('登记的敌方监听缺少当前来源定义');
        registeredRuntime.set(origin.id,runtime);
      }
      listeners.push([null,{origin,runtime,subscription,elementId:idOf(origin.element),command:{id:origin.id}}]);
    }
    // The enemy invokes its registered handlers in registration order. Keep
    // every handler's leaves inside event 27, before this hit's AfterDamage.
    if(registered.length)listeners.sort(([,a],[,b])=>a.origin.timeMs-b.origin.timeMs||
      compareSourceSequencePaths(a.origin.sourceSequencePath,b.origin.sourceSequencePath));
    for(const [ordinal,[key,entry]]of listeners.entries()){
      const callback=registered.length?{...event,id:`${event.id}:listener:${ordinal}`,
        sourceSequencePath:[...event.sourceSequencePath,0,ordinal]}:event;
      const result=entry.runtime.execute({...callback,battleTimeSeconds:event.timeMs/1000,
        ...(binding.updateClock.localTimeAt?{elementTimeSeconds:binding.updateClock.localTimeAt(event.timeMs)}:{})});
      journal.push({id:`${entry.command.id}:event:${event.id}`,kind:'target-source-event-trigger',elementId:entry.elementId,
        actorId:entry.origin.actorId,actionId:entry.subscription?event.actionId:entry.origin.actionId,timeMs:event.timeMs,sourceSequencePath:callback.sourceSequencePath,
        eventType:event.eventType,passed:result.passed,reason:result.reason,causedByHitKey:event.causedByHitKey,
        attackerEntityId:event.attackerEntityId,triggerCount:result.count,
        ...(entry.subscription?{nativeTargetBreakEventId:event.id,targetBreakListenerId:entry.origin.id,registeredAtMs:entry.origin.timeMs,
          registeredUntilMs:entry.subscription.endMs,targetEntityId:event.targetId,hitKey:event.causedByHitKey,
          skillId:entry.origin.loadoutActivation.skillId,skillEntryId:entry.origin.loadoutActivation.skillEntryId,
          level:entry.origin.loadoutActivation.level,sourcePolicy:entry.origin.sourceTimeTrigger.policy}:{})});
      for(const injection of result.injections??[])inject({...entry.origin,...injection,timeMs:event.timeMs,
        ...(entry.subscription?{actionId:event.actionId,targetEntityId:event.targetId,selfEntityId:event.targetId,
          nativeTargetBreak:{id:event.id,hitKey:event.causedByHitKey,listenerId:entry.origin.id}}:{}),
        causedByHitKey:event.causedByHitKey,breakAttackerEntityId:event.attackerEntityId},injection.element);
      if(result.finished&&key!=null)remove(key,entry,{...callback,id:`${callback.id}:listener-finished`,
        sourceSequencePath:[...callback.sourceSequencePath,result.injections.length]},'source-trigger-counter-complete');
    }
  };
  const updateTime=(timer,event)=>{
    advance(event);
    const entry=active.get(timer.key);
    if(entry!==timer.entry||!entry.timeRuntime)return {active:false};
    const result=entry.timeRuntime.update({deltaSeconds:cnElementUpdateDelta(binding.updateClock,event.timeMs,(event.timeMs-event.previousTimeMs)/1000),
      hasElement:elementId=>currentLayerCount(event,elementId)>0||dispelledThisTick.has(elementId)});
    entry.timeRuntime.elapsedSeconds=result.elapsedSeconds;
    entry.timeRuntime.count=result.count;
    let finished;
    if(entry.dotSnapshot){
      // The native element system ticks first, then frees expired elements.
      finished=result.elapsedSeconds>=entry.timeRuntime.totalSeconds;
    }else finished=result.attempted&&entry.timeRuntime.complete();
    if(result.attempted)journal.push({id:`${entry.command.id}:time:${result.count}`,kind:entry.timeRuntime.once?'target-time-once-trigger':'target-time-loop-trigger',
      actorId:entry.origin.actorId,actionId:entry.origin.actionId,elementId:entry.elementId,timeMs:event.timeMs,
      sourceSequencePath:event.sourceSequencePath,count:result.count,elapsedSeconds:result.elapsedSeconds,
      targetEntityId:scenario.enemy.id,policy:entry.timeRuntime.policy,
      ...(entry.origin.nativePetCastId?{nativePetCastId:entry.origin.nativePetCastId,nativePetInstanceId:entry.origin.nativePetInstanceId}:{}),
      ...(result.checks?.length?{checks:result.checks,passed:result.passed}:{})});
    return {...result,active:!finished,origin:entry.origin,elementId:entry.elementId,
      effectName:entry.command.effectName,maximumCount:entry.timeRuntime.maximumCount,
      finished,policy:entry.timeRuntime.policy,dotSnapshot:entry.dotSnapshot,
      ...(finished&&entry.timeRuntime.terminalDamage?{terminalChildren:entry.timeRuntime.children}:{}),
      children:result.attempted&&result.passed!==false?entry.timeRuntime.children:[]};
  };
  const finishTime=(timer,event)=>{
    advance(event);
    if(active.get(timer.key)===timer.entry)
      remove(timer.key,timer.entry,event,timer.entry.dotSnapshot?'source-lifetime':'source-trigger-counter-complete');
  };
  const readElementCountAt=({elementId,timeMs,sourceSequencePath,activeEffects})=>{
    const definitions=[...nodes.values()].filter(element=>idOf(element)===elementId);
    if(!Number.isSafeInteger(elementId)||!definitions.length||!Array.isArray(activeEffects)||!Array.isArray(sourceSequencePath))
      throw new Error('目标元素读取需要当前来源定义与实际时点状态');
    const event={timeMs,sourceSequencePath};
    for(const entry of unknown){
      if(!entry.ids.has(elementId)||!earlier(entry,event))continue;
      if(entry.ownedParentKey){
        const parent=commands.find(command=>command.id===entry.ownedParentApplicationId);
        if(!parent)throw new Error('目标未知子项缺少实际父级应用历史');
        if(!activeEffects.some(effect=>effect.effectId===parent.effectId&&
            compareSourceSequencePaths(effect.sourceSequencePath,parent.sourceSequencePath)===0))continue;
      }
      throw new Error(`目标元素条件${elementId}依赖未接入的目标效果`);
    }
    const keys=new Set(definitions.map(keyOf));
    return activeEffects.filter(effect=>{
      const identity=effect.sourceIdentity??{};
      return effect.targetKind==='enemy'&&effect.targetId===scenario.enemy.id&&
        keys.has(`${identity.targetAsset??identity.asset}|${identity.targetLocalId??identity.localId}`);
    }).reduce((sum,effect)=>sum+effect.stacks,0);
  };
  return {commands,journal,pending,rejectedDamageHits,inject,admit,evaluate,dispatch,updateTime,finishTime,readElementCountAt,advance,
    clear(event,reason='entity-removed'){advance(event);for(const [key,entry]of [...active])if(active.get(key)===entry)remove(key,entry,event,reason);},
    finish(){advance({timeMs:scenario.time.durationMs,sourceSequencePath:[Number.MAX_SAFE_INTEGER]});}};
}
