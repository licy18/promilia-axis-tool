import {evaluateCnNativeFormula} from './cnNativeFormula';
import {resolveCnElementReferenceLifetime} from './cnElementReferenceLifetime';
import {describeCnNativeProperty} from '../../data/cnBattlePropertyDisplay';
import {evaluateCnElementProbability} from './cnElementProbability';
import {NATIVE_OVERLYING_PAYLOAD_POLICY,resolveActiveEffectsAt} from '../runtime/effectRuntimeTimeline';

const propertyAttributes={
  0:[24,113],
  2:[1,3,4,5,8,21,35,115,222,229],
  1:[1,3,4,7,8,21,22,23,24,29,31,45,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,105,107,113,115,118,202,203,
    205,206,207,208,209,210,211,212,213,214,222,227,228,229,230,231],
};
export const isCnSourceBasePropertyOperand=item=>item.elementType===1&&item.targetType===3&&
  [1,3,5,7,229,230].includes(item.typeInt)&&item.customInt===4&&item.prefix===1&&item.isFilter===0;
export function resolveCnDamagePropertyCondition(element){
  const f=element?.data?.fields,conditions=f?.defaultConditions,checkType=f?.checkType?.rawValue;
  if(!Array.isArray(conditions))return null;
  // ChangePropertyElement.OnUpdate evaluates checkType=1 (Away) continuously.
  if(checkType===1){
    if(conditions.length!==1)return null;
    const c=conditions[0]?.fields;
    if(c?.conditionType?.rawValue===5&&c.targetType?.rawValue===0&&Number.isSafeInteger(c.skillTag?.rawValue)&&c.skillTag.rawValue>0)
      return {policy:'source-continuous-active-skill-tag',skillTag:c.skillTag.rawValue};
    return null;
  }
  if(checkType!==2)return null;
  if(!conditions.length&&f.defaultPropertyTags?.length&&(f.frequency<=0||f.frequencyType?.rawValue===1))
    return {policy:'source-tagged-damage-calculation'};
  if(conditions.length!==1)return null;
  const c=conditions[0]?.fields,condType=c?.conditionType?.rawValue,targetType=c?.targetType?.rawValue;
  if(condType===1&&[0,1].includes(targetType)&&Number.isSafeInteger(c.entityElementalType?.rawValue)&&c.entityElementalType.rawValue>0)
    return {policy:'source-entity-element-mask-on-damage',targetType,elementMask:c.entityElementalType.rawValue};
  if(condType===3&&[0,1].includes(targetType)&&Number.isSafeInteger(c.elementTag?.rawValue)&&c.elementTag.rawValue>0&&
      Number.isSafeInteger(c.maxChangeCount)&&c.maxChangeCount>0)
    return {policy:'source-element-tag-count-on-damage',targetType,elementTag:c.elementTag.rawValue,maxChangeCount:c.maxChangeCount};
  if(condType===4&&[0,1].includes(targetType)&&[0,1].includes(c.subConditionType_Element?.rawValue)&&
      Number.isSafeInteger(c.elementId)&&c.elementId>0&&Number.isSafeInteger(c.maxChangeCount)&&c.maxChangeCount>0){
    if(targetType===1&&c.subConditionType_Element.rawValue===1)
      return {policy:'source-target-element-count-on-damage',elementId:c.elementId,maxChangeCount:c.maxChangeCount};
    return {policy:'source-element-id-on-damage',targetType,elementId:c.elementId,
      subConditionType:c.subConditionType_Element.rawValue,maxChangeCount:c.maxChangeCount};
  }
  if(condType===5&&targetType===0&&Number.isSafeInteger(c.skillTag?.rawValue)&&c.skillTag.rawValue>0)
    return {policy:'source-active-skill-tag-on-damage',skillTag:c.skillTag.rawValue};
  if(condType===7&&[0,1].includes(targetType)&&Number.isSafeInteger(c.targetMonsterTypeMask)&&c.targetMonsterTypeMask>0)
    return {policy:'source-target-monster-type-on-damage',targetType,monsterTypeMask:c.targetMonsterTypeMask};
  return null;
}
function nativePropertyEntries(element,formulas,allowElementalCondition,allowPetGene=false){
  const f=element?.data?.fields,p=f?.formulaParams?.fields;
  const calculationCondition=resolveCnDamagePropertyCondition(element);
  const condition=allowElementalCondition&&f?.defaultConditions?.length===1?f.defaultConditions[0].fields:null;
  const elementalCondition=condition?.conditionType?.rawValue===1&&f.checkType?.rawValue===0&&[3,4].includes(f.combineType?.rawValue)&&
    [0,1].includes(condition.targetType?.rawValue)&&Number.isSafeInteger(condition.entityElementalType?.rawValue)&&condition.entityElementalType.rawValue>0?
    {targetType:condition.targetType.rawValue,elementMask:condition.entityElementalType.rawValue}:null;
  // checkType=0 evaluates these conditions while acquiring the element.
  const targetTypeCondition=f?.defaultConditions?.length===1?f.defaultConditions[0].fields:null;
  const unfilteredTarget=allowPetGene&&f?.checkType?.rawValue===0&&(
    targetTypeCondition?.conditionType?.rawValue===0||
    targetTypeCondition?.conditionType?.rawValue===6&&targetTypeCondition.targetType?.rawValue===1&&
      String(targetTypeCondition.targetEntityTypeFilter)==='0');
  const conditionalSkillTag=allowPetGene&&condition?.conditionType?.rawValue===5&&f.checkType?.rawValue===0&&
    condition.targetType?.rawValue===0&&condition.skillTag?.rawValue>0?condition.skillTag.rawValue:null;
  if(!p||!Array.isArray(f.defaultPropertyTags)||f.defaultConditions?.length&&
      !calculationCondition&&!elementalCondition&&!unfilteredTarget&&!conditionalSkillTag)return null;
  const arrays=f.changePeopertyConditionArrayDatas??[];
  const entries=[{attributeID:f.attributeID,calculateType:f.calculateType,changeType:f.changeType,checkType:f.checkType,
    specialPropertyType:f.specialPropertyType,frequency:f.frequency,frequencyType:f.frequencyType,
    propertyTags:f.defaultPropertyTags,functionId:p.function_2,functionParams:p.formulaParamValues,
    defaultNone:f.attributeID?.rawValue===0&&arrays.length>0,...(calculationCondition?{calculationCondition}:{}),
    ...(elementalCondition?{elementalCondition}:{}),...(conditionalSkillTag?{conditionalSkillTag}:{})}];
  if(allowPetGene&&f.changeType?.rawValue===2&&f.specialPropertyType?.rawValue===2&&f.calculateType?.rawValue===1&&
      f.checkType?.rawValue===0&&!f.defaultConditions?.length&&!arrays.length){
    const [row]=entries;
    // Native ALL_PROPERTY_DEFENSE expands to the ten 61..70 resistance attributes.
    return Array.from({length:10},(_,index)=>({...row,changeType:{rawValue:0},attributeID:{rawValue:61+index}}));
  }
  for(const array of arrays){
    const row=array?.fields,property=row?.changeProperty?.fields;
    if(!row||!Array.isArray(row.conditions)||row.conditions.length||row.conditionOperate?.rawValue!==0||!property)return null;
    if(property.functionId===0)continue;
    entries.push(property);
  }
  const continuousStatic=row=>row.checkType?.rawValue===1&&row.frequency<=0&&
    formulas?.some(program=>program.id===row.functionId&&program.formula.every(item=>
      item.elementType!==1||isCnSourceBasePropertyOperand(item)));
  // ChangePropertyConditionArrayObject.OnValidatorEvent skips decrement whenever frequency <= 0
  // (e.g. -1 with frequencyType=1), and checkType=2 (OnCalculateDamage) never registers it.
  const frequencySupported=row=>Number.isSafeInteger(row.frequency)&&
    (row.frequency<=0||row.frequencyType?.rawValue===0||row.checkType?.rawValue===2);
  return entries.every(row=>[0,1,2].includes(row.calculateType?.rawValue)&&
    (row.defaultNone||propertyAttributes[row.calculateType.rawValue].includes(row.attributeID?.rawValue)||
      allowPetGene&&row!==entries[0]&&row.calculateType.rawValue===0&&row.attributeID?.rawValue===21)&&
    row.changeType?.rawValue===0&&(row.checkType?.rawValue===0||continuousStatic(row)||
      row.checkType?.rawValue===1&&row.calculationCondition?.policy==='source-continuous-active-skill-tag'||
      row.checkType?.rawValue===2&&row.calculationCondition)&&
    frequencySupported(row)&&
    Number.isSafeInteger(row.functionId)&&row.functionId>0&&Array.isArray(row.functionParams)&&
    Array.isArray(row.propertyTags)&&row.propertyTags.every(Number.isSafeInteger)&&
    (row.calculateType.rawValue!==0||row.propertyTags.length===0&&row.checkType.rawValue===0))?entries:null;
}

function nativePropertyModifier(output) {
  return {kind:'battle-property',attributeId:output.attributeId,
    bucket:output.calculateType===0?'dynamicForce':output.calculateType===2?'dynamicPercent':'dynamicExtra',
    valueRaw:output.valueRaw,propertyTags:output.propertyTags,scaleWithStacks:true,
    ...(output.calculationCondition?{calculationCondition:output.calculationCondition}:{}),
    ...(output.attributeId===231?{requiresRawPropertyBaseline:true}:{})};
}

export const CN_CALCULATION_CONDITION_POLICIES=Object.freeze([
  'source-tagged-damage-calculation',
  'source-active-skill-tag-on-damage',
  'source-target-element-count-on-damage',
  'source-entity-element-mask-on-damage',
  'source-element-tag-count-on-damage',
  'source-element-id-on-damage',
  'source-target-monster-type-on-damage',
  'source-continuous-active-skill-tag',
]);
const observedCalculationConditions=new Set(CN_CALCULATION_CONDITION_POLICIES);

export function compileCnObservedNativePropertyModifiers({element,formulas,evaluate}) {
  const entries=nativePropertyEntries(element,formulas,false);
  if(!entries||entries.some(row=>![0,1,2].includes(row.checkType?.rawValue)||
    (row.checkType.rawValue===2||row.checkType.rawValue===1&&row.calculationCondition)&&!observedCalculationConditions.has(row.calculationCondition?.policy)||
    (row.frequency>0||row.checkType.rawValue===1||row.checkType.rawValue===2)&&formulas.some(program=>program.id===row.functionId&&
      program.formula.some(item=>item.elementType===1&&!isCnSourceBasePropertyOperand(item)))))return null;
  return entries.filter(row=>!row.defaultNone).map(row=>{
    const value=evaluate(row.functionId,row.functionParams).value;
    return nativePropertyModifier({attributeId:row.attributeID.rawValue,calculateType:row.calculateType.rawValue,
      valueRaw:row.calculateType.rawValue===2?Math.fround(value*10000):value,propertyTags:[...row.propertyTags],
      ...(row.calculationCondition?{calculationCondition:row.calculationCondition}:{})});
  });
}

// LayerControlElement.Execute sets the child's numberLayers before injection
// (5a40bdd..5a40c54). ChangeProperty preserves its own admission/value formulas;
// AliveData.ChangeProperty applies output * counts in the native bucket.
export const CN_COMPANION_EXECUTOR_CLEAR_POLICY='source-companion-executor-field-exit-reference';
export const CN_SWITCH_BATTLE_CLEAR_POLICY='source-switch-battle-lifetime-reference';
export const CN_SKILL_BATTLE_CLEAR_POLICY='source-skill-battle-lifetime-reference';
export const CN_OWNER_DAMAGE_BATTLE_CLEAR_POLICY='source-owner-damage-battle-lifetime-reference';
export const CN_OWNER_CONSUME_BATTLE_CLEAR_POLICY='source-owner-consume-battle-lifetime-reference';
export const CN_TARGET_BATTLE_CLEAR_POLICY='source-target-living-source-battle-reference';
export const CN_PET_BATTLE_CLEAR_POLICY='source-pet-battle-lifetime-reference';
export const CN_LIVE_ACTOR_BATTLE_CLEAR_POLICY='source-live-actor-battle-lifetime-reference';
function ownedPropertyClearPolicy(element,parent,sourceExitReference=false){
  const f=element?.data?.fields,p=parent?.data?.fields;
  if(sourceExitReference===CN_LIVE_ACTOR_BATTLE_CLEAR_POLICY)
    return !parent&&f?.clearType?.rawValue===64&&f.inheritType?.rawValue===0?sourceExitReference:null;
  if(sourceExitReference===CN_COMPANION_EXECUTOR_CLEAR_POLICY)
    return !parent&&f?.clearType?.rawValue===(16|64)&&f.inheritType?.rawValue===0?CN_COMPANION_EXECUTOR_CLEAR_POLICY:null;
  if(sourceExitReference===CN_TARGET_BATTLE_CLEAR_POLICY)
    return !parent&&[2,64,2|64].includes(f?.clearType?.rawValue)&&f.inheritType?.rawValue===0?sourceExitReference:null;
  if(sourceExitReference===CN_PET_BATTLE_CLEAR_POLICY)
    // EElementClearType: 2=sourceDeadClear, 8=sourceExitBattleFieldClear, 64=ExitBattleClear (72=8|64).
    return [2,64,2|64,8|64].includes(f?.clearType?.rawValue)&&f.inheritType?.rawValue===0?sourceExitReference:null;
  if([CN_SWITCH_BATTLE_CLEAR_POLICY,CN_SKILL_BATTLE_CLEAR_POLICY,CN_OWNER_DAMAGE_BATTLE_CLEAR_POLICY,
      CN_OWNER_CONSUME_BATTLE_CLEAR_POLICY].includes(sourceExitReference))
    return !parent&&f?.clearType?.rawValue===(2|64)&&f.inheritType?.rawValue===0?sourceExitReference:null;
  if(sourceExitReference&&!parent&&[2|8|64,8|64].includes(f?.clearType?.rawValue)&&f.inheritType?.rawValue===0)
    return 'owned-source-field-exit-reference';
  if(f?.clearType?.rawValue!==(2|8|64)||parent?.source.type!=='ConfigTBuffElementParams'||
      p.executeTargetType?.rawValue!==0||f.inheritType?.rawValue!==0||
      !p.injectElementDataList?.some(ref=>!ref.null&&ref.assetPath===element.source.assetPath&&ref.localId===element.source.localId))return null;
  if(f.attributeID?.rawValue===113&&f.calculateType?.rawValue===0&&p.clearType?.rawValue===(2|4|8|16|64)&&p.inheritType?.rawValue===0)
    return 'owned-parent-superset-self-source-reference';
  // Source inheritance preserves p_source while changing the executor.
  // Only the native runtime that schedules that source's exit may enable this.
  return sourceExitReference&&(p.inheritType?.rawValue===2||
    p.inheritType?.rawValue===0&&[(2|4|8|16),(2|8|64)].includes(p.clearType?.rawValue))?'owned-source-field-exit-reference':null;
}
export function supportsCnNativeActorPropertySource(element,layerCount=1,ownedParent=null,sourceExitReference=false,formulas,allowElementalCondition=false,allowPetGene=false) {
  const f=element?.data?.fields,s=element?.source,params=f?.formulaParams?.fields,combine=f?.combineType?.rawValue;
  return !(s?.type!=='ConfigTChangePropertyElementParams'||!nativePropertyEntries(element,formulas,allowElementalCondition,allowPetGene)||
      f.clearType?.rawValue!==0&&!ownedPropertyClearPolicy(element,ownedParent,sourceExitReference)||f.mutuallyExclusiveId!==0||
      ![1,3,4,5].includes(combine)||combine===4&&(!Number.isSafeInteger(f.combineNumber)||f.combineNumber<0)||combine!==4&&layerCount!==1||
      f.calculateType?.rawValue===0&&![3,5].includes(combine)||
      !Number.isSafeInteger(f.time)||!(f.time>0||f.time===-1||allowPetGene&&f.time===0)||!Number.isSafeInteger(f.frequency)||
      !(f.frequency<=0||f.frequencyType?.rawValue===0||f.checkType?.rawValue===2)||
      f.executeTargetType?.rawValue!==0||
      f.cancelWithTags?.length||
      !Array.isArray(f.defaultPropertyTags)||!f.defaultPropertyTags.every(Number.isSafeInteger)||!params||
      !Number.isSafeInteger(layerCount)||layerCount<1);
}
export function compileCnNativeActorPropertyInjection({scenario,event,element,layerCount,index,evaluate,clock,effectTimeline,ownedParent=null,sourceExitReference=false,
  formulas,readElementalMask,readActiveSkillTags,existingBlockProperty}) {
  if(!supportsCnNativeActorPropertySource(element,layerCount,ownedParent,sourceExitReference,formulas,!!readElementalMask,!!event.nativePetGene))
    throw new Error('CN native property layers require a supported unconditional additive actor property source');
  const f=element.data.fields,s=element.source,params=f.formulaParams.fields,entries=nativePropertyEntries(element,formulas,!!readElementalMask,!!event.nativePetGene);
  const clearPolicy=ownedPropertyClearPolicy(element,ownedParent,sourceExitReference),clearSourceActorId=event.sourceEntityId??event.actorId;
  if(clearPolicy==='owned-parent-superset-self-source-reference'&&((event.targetEntityId??event.actorId)!==event.actorId||clearSourceActorId!==event.actorId))
    throw new Error('属性清除委托需要同源自身的真实owned父元素');
  if(clearPolicy==='owned-source-field-exit-reference'&&(clock?.policy!=='source-unscaled-grid-reference'||
      !scenario.actors.some(actor=>actor.id===clearSourceActorId)||!scenario.actors.some(actor=>actor.id===(event.targetEntityId??event.actorId))))
    throw new Error('来源离场属性清理需要实际来源角色、接收者与元素更新时钟');
  if(clearPolicy===CN_SWITCH_BATTLE_CLEAR_POLICY&&(event.nativeSwitchEnter?.ownerActorId!==event.actorId||
      (event.targetEntityId??event.actorId)!==event.actorId||clearSourceActorId!==event.actorId))
    throw new Error('切入自身属性需要实际入场角色与清除来源');
  if(clearPolicy===CN_SKILL_BATTLE_CLEAR_POLICY&&(!event.nativeSkillBattleClear?.id||
      ![5,6].includes(event.nativeSkillBattleClear.eventType)||event.nativeSkillBattleClear.ownerActorId!==clearSourceActorId||
      clearSourceActorId!==event.actorId||clock?.policy!=='source-unscaled-grid-reference'||
      ![clearSourceActorId,event.targetEntityId??event.actorId].every(id=>scenario.actors.some(actor=>actor.id===id&&actor.initialHp!==0))))
    throw new Error('技能属性需要实际技能回执、存活来源和接收者');
  if(clearPolicy===CN_OWNER_DAMAGE_BATTLE_CLEAR_POLICY&&(event.nativeDamageProperty?.ownerActorId!==event.actorId||
      (event.targetEntityId??event.actorId)!==event.actorId||clearSourceActorId!==event.actorId))
    throw new Error('伤害自身属性需要实际回执接收者与清除来源');
  if(clearPolicy===CN_OWNER_CONSUME_BATTLE_CLEAR_POLICY&&(!event.causedByConsumptionId||
      (event.targetEntityId??event.actorId)!==event.actorId||clearSourceActorId!==event.actorId))
    throw new Error('消耗属性需要实际消耗回执、本人接收者与清除来源');
  const livingPetSource=event.nativePetCastId&&clearSourceActorId===event.nativePetInstanceId&&
    event.fixedBattleReference?.battleActive===true&&scenario.sourceProject?.metadata?.cnBossScenario?.enemyAttacks===false;
  if(clearPolicy===CN_LIVE_ACTOR_BATTLE_CLEAR_POLICY&&(event.fixedBattleReference?.battleActive!==true||
      (event.targetEntityId??event.actorId)!==event.actorId||clearSourceActorId!==event.actorId||
      !scenario.actors.some(actor=>actor.id===event.actorId&&actor.initialHp!==0)))
    throw new Error('正式版自身属性清除需要实际战斗中的存活来源');
  if(clearPolicy===CN_TARGET_BATTLE_CLEAR_POLICY&&(event.targetEntityId!==scenario.enemy.id||
      (f.clearType.rawValue===64?event.fixedBattleReference?.battleActive!==true:
        !livingPetSource&&!scenario.actors.some(actor=>actor.id===clearSourceActorId&&actor.initialHp!==0))))
    throw new Error('目标属性清除需要实际战斗目标和有效生命周期');
  if(clearPolicy===CN_PET_BATTLE_CLEAR_POLICY&&(!event.nativePetCastId||event.fixedBattleReference?.battleActive!==true||
      clearSourceActorId!==event.nativePetInstanceId||(f.clearType.rawValue&2)!==0&&!livingPetSource))
    throw new Error('奇波属性需要实际施法、存活来源与有效战斗生命周期');
  if(clearPolicy===CN_COMPANION_EXECUTOR_CLEAR_POLICY&&(!event.nativeCompanionReceiver||
      event.nativeCompanionReceiver!==event.targetEntityId||event.targetEntityId===event.actorId))
    throw new Error('奇波携带者清除属性需要实际搭档接收者');
  const calculation=f.calculateType.rawValue,attributeId=f.attributeID.rawValue,combine=f.combineType.rawValue;
  if(combine===5){
    if(existingBlockProperty===undefined&&!effectTimeline)throw new Error('CN Block property requires the actual receiving element state');
    const effectId=`cn-native-counter:${s.assetPath}|${s.localId}`;
    const existing=existingBlockProperty===undefined?resolveActiveEffectsAt(effectTimeline,event.timeMs,{targetKind:'actor',targetId:event.targetEntityId??event.actorId,
      calculatorOnly:true,settlingSourceSequencePath:[...event.sourceSequencePath,index]}).find(effect=>effect.effectId===effectId):existingBlockProperty;
    if(existing)
      return {journal:{id:`${event.id}:${index}`,kind:'native-property-layer-injection',actorId:event.actorId,targetEntityId:event.targetEntityId??event.actorId,
        actionId:event.actionId,timeMs:event.timeMs,elementId:f.elementConfigId,sourceKey:`${s.assetPath}|${s.localId}`,
        sourceSequencePath:[...event.sourceSequencePath,index],combineType:5,attributeId,layerCount:1,effectName:existing.effectName,
        applied:false,blocked:true,reason:'source-existing-block-property'}};
  }
  const condition=evaluate(params.function_1,params.formulaParamValues),randomSample=event.targetRandomSamples?.[index];
  if(!Number.isSafeInteger(randomSample)||randomSample<0||randomSample>=10000)
    throw new Error('CN native property admission requires a separate source sample');
  const admission=evaluateCnElementProbability({probability:condition.value,randomSample});
  const path=[...event.sourceSequencePath,index],id=`${event.id}:${index}`;
  const journal={id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:path,
    ...(event.targetEntityId?{targetEntityId:event.targetEntityId}:{}),
    ...(event.nativePetCastId?{nativePetCastId:event.nativePetCastId,nativePetInstanceId:event.nativePetInstanceId}:{}),
    elementId:f.elementConfigId,effectName:entries.length>1?(f.elementNameVS?.value??'多属性效果'):
      describeCnNativeProperty({attributeId,calculateType:calculation,propertyTags:f.defaultPropertyTags}),
    sourceEffectName:f.elementNameVS?.value,attributeId,combineType:combine,
    sourceKey:`${s.assetPath}|${s.localId}`,layerCount,condition,randomSample,
    applied:admission.admitted,admission,kind:'native-property-layer-injection',
    ...(entries[0].calculationCondition?{calculationCondition:entries[0].calculationCondition}:{})};
  if(!journal.applied)return {journal};
  const outputs=entries.map((row,index)=>{
    if(row.conditionalSkillTag){
      if(!readActiveSkillTags)throw new Error('奇波获取属性缺少当前原生技能标签');
      const passed=readActiveSkillTags(clearSourceActorId,event).includes(row.conditionalSkillTag);
      journal.acquisitionSkillTag={entityId:clearSourceActorId,requiredTag:row.conditionalSkillTag,passed};
      if(!passed)return {index,attributeId:row.attributeID.rawValue,calculateType:row.calculateType.rawValue,valueRaw:0,
        propertyTags:[...row.propertyTags],ignored:true,reason:'source-acquisition-skill-tag-unmet'};
    }
    const required=row.elementalCondition;
    if(required){
      const entityId=required.targetType===0?clearSourceActorId:event.targetEntityId??event.actorId;
      const actualMask=readElementalMask(entityId);
      if(!Number.isSafeInteger(actualMask))throw new Error('属性元素条件缺少当前实体属性来源');
      const passed=(actualMask&required.elementMask)!==0;
      journal.elementalCondition={entityId,requiredMask:required.elementMask,actualMask,passed};
      if(!passed)return {index,attributeId:row.attributeID.rawValue,calculateType:row.calculateType.rawValue,valueRaw:0,
        propertyTags:[...row.propertyTags],ignored:true,reason:'source-elemental-condition-unmet'};
    }
    const evaluation=evaluate(row.functionId,row.functionParams),calculateType=row.calculateType.rawValue;
    const valueRaw=calculateType===2?Math.fround(evaluation.value*10000):evaluation.value;
    if(!Number.isFinite(valueRaw))throw new Error('CN native property output is non-finite');
    return {index,attributeId:row.attributeID.rawValue,calculateType,valueRaw,evaluation,propertyTags:[...row.propertyTags],
      ...(row.calculationCondition?{calculationCondition:row.calculationCondition}:{}),
      // Current AliveProperty.ChangeProperty rejects unregistered property 0
      // after formula evaluation, independently of its output; real array rows continue.
      ...(row.defaultNone?{ignored:true,reason:'native-none-property-unregistered'}:{})};
  });
  const {evaluation,valueRaw}=outputs[0],properties=outputs.filter(output=>!output.ignored);
  if(!properties.length&&journal.acquisitionSkillTag)return {journal};
  const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:f.time,clock});
  const effectName=entries.length===1?describeCnNativeProperty({attributeId,calculateType:calculation,valueRaw,propertyTags:f.defaultPropertyTags}):
    f.elementNameVS?.value??properties.map(output=>describeCnNativeProperty(output)).join('；');
  const existing=combine===4&&effectTimeline?resolveActiveEffectsAt(effectTimeline,event.timeMs,{
    targetKind:'actor',targetId:event.targetEntityId??event.actorId,calculatorOnly:true,settlingSourceSequencePath:path})
    .find(effect=>effect.effectId===`cn-native-counter:${s.assetPath}|${s.localId}`):null;
  const keepNativePayload=combine===4&&f.time>0&&f.clearType.rawValue===0&&f.inheritType?.rawValue===0&&
    !f.types?.includes(1001)&&!ownedParent&&!event.nativeBehaviorWindow&&!event.sourceSkillPropertyParent&&!event.sourceAcquisitionParent&&
    !(event.sourceTimeTrigger?.policy==='source-owner-time-loop-property-reference'&&event.sourceTimerParent)&&
    entries.every(row=>row.frequency<=0)&&properties.length>0&&properties.every(row=>!row.calculationCondition&&
      Array.isArray(row.evaluation.trace)&&row.evaluation.trace.every(operand=>operand.itemType!==1));
  const retainedStack=keepNativePayload&&existing?.sourceIdentity?.stackPayloadPolicy===NATIVE_OVERLYING_PAYLOAD_POLICY?
    {sourceActorId:existing.sourceActorId,lifetime:existing.sourceIdentity.elementLifetime}:null;
  // AliveElementSystem executes the first injected layer count unchanged.
  // Only a later Combine clamps growth; an existing count above the configured
  // limit is retained. This also preserves the initial layer for limit zero.
  const stackLimit=combine===4?Math.max(f.combineNumber,existing?.stacks??layerCount):1;
  const command={id,effectId:`cn-native-counter:${s.assetPath}|${s.localId}${combine===1?`:${id}`:''}`,
    effectName,operation:'apply',timeMs:event.timeMs,
    durationMs:lifetime.durationMs,
    sourceActionId:event.actionId,sourceActorId:event.actorId,targetKind:'actor',targetId:event.targetEntityId??event.actorId,
    sourceSequencePath:path,stackMode:combine===4?'stack':combine===5?'block':'replace',stackDelta:layerCount,maxStacks:stackLimit,
    sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
    tags:['cn-native-counter','cn-native-property'],
    sourceIdentity:{asset:s.assetPath,localId:s.localId,targetAsset:s.assetPath,targetLocalId:s.localId,
      sourceSequencePath:path,sameFrameVisibility:'strict-source-sequence',
      ...(event.nativePetCastId?{nativePetCastId:event.nativePetCastId,nativePetInstanceId:event.nativePetInstanceId}:{}),
       ...(keepNativePayload?{stackPayloadPolicy:NATIVE_OVERLYING_PAYLOAD_POLICY}:{}),
      ...(f.clearType.rawValue!==0?{clearType:f.clearType.rawValue,clearPolicy,
        ...(clearPolicy===CN_COMPANION_EXECUTOR_CLEAR_POLICY?{clearExecutorEntityId:event.targetEntityId}:{}),
        ...(ownedParent?{clearParentElementId:ownedParent.data.fields.elementConfigId}:{}),
        ...([CN_SKILL_BATTLE_CLEAR_POLICY,'owned-source-field-exit-reference'].includes(clearPolicy)||
          clearPolicy===CN_PET_BATTLE_CLEAR_POLICY&&(f.clearType.rawValue&8)!==0?{clearSourceActorId}:{})}:{})},
    modifiers:properties.map(nativePropertyModifier)};
  const stackAfter=combine===4&&effectTimeline?Math.min((existing?.stacks??0)+layerCount,stackLimit):undefined;
  return {command,stackAfter,journal:{...journal,...(event.targetEntityId?{targetEntityId:event.targetEntityId}:{}),effectName,valueRaw,evaluation,
     ...(retainedStack?{retainedStack}:{}),
    ...(f.clearType.rawValue!==0?{sourcePolicy:clearPolicy}:{}),
    ...(entries.length>1?{properties:outputs.map(output=>({...output,effectName:output.ignored?'空默认属性':describeCnNativeProperty(output)}))}:{}),
    ...(lifetime.reference?{lifetime:lifetime.reference}: {})}};
}

export function compileCnActorPropertyEffects({scenario,events=[]}) {
  const commands=[],journal=[],seen=new Set();
  for(const event of events) {
    if(!event.id||seen.has(event.id)||!Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
        !scenario.actions.some(a=>a.id===event.actionId&&a.actorId===event.actorId)||!Array.isArray(event.sourceSequencePath)||
        !event.sourceSequencePath.length||!event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN actor property requires a unique admitted action event');
    seen.add(event.id);
    const f=event.element?.data?.fields,s=event.element?.source;
    const matches=event.formulas?.filter(p=>p.id===f?.formulaParams?.fields?.function_2)??[];
    if(s?.type!=='ConfigTChangePropertyElementParams'||s.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010207.asset'||s.localId!=='0'||
        f.elementConfigId!==101010207||f.attributeID?.rawValue!==1||f.calculateType?.rawValue!==2||f.changeType?.rawValue!==0||
        f.combineType?.rawValue!==4||f.combineNumber!==4||f.time!==8000||f.executeTargetType?.rawValue!==0||
        f.defaultPropertyTags?.length||f.defaultConditions?.length||f.changePeopertyConditionArrayDatas?.length||
        f.formulaParams?.fields?.function_1!==1||f.formulaParams.fields.formulaParamValues[6]!==10000||matches.length!==1||
        !Number.isInteger(event.grade)||event.grade<0||event.grade>6||!scenario.actors.some(a=>a.id===event.actorId))
      throw new Error('CN actor ATK passive requires current source formula and explicit grade');
    const evaluation=evaluateCnNativeFormula({program:matches[0],parameters:f.formulaParams.fields.formulaParamValues,resolveProperty:item=>{
      if(item.typeInt!==-19||item.targetType!==1||item.prefix!==1||item.isFilter) throw new Error('CN ATK passive operand not bound');
      return event.grade;
    }});
    const valueRaw=Math.fround(evaluation.value*10000);
    let layerCount=1,layerEvaluation;
    if(event.layerControl) {
      const layer=event.layerControl,lf=layer.data?.fields,lp=lf?.formulaParams?.fields,ref=lf?.injectElementDataList?.[0];
      if(layer.source?.type!=='ConfigTLayerControlElementParams'||layer.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010214.asset'||
          layer.source.localId!=='0'||lf.elementConfigId!==101010214||lf.injectType!==0||lf.intParams?.length||lf.injectElementList?.length||
          lf.injectElementDataList?.length!==1||ref.assetPath!==s.assetPath||ref.localId!==s.localId||ref.null!==false||
          lp?.function_1!==1||lp.function_2!==5||lp.formulaParamValues[6]!==10000)
        throw new Error('CN ATK bulk layers require the native entry Layers controller');
      const programs=event.formulas.filter(p=>p.id===lp.function_2);
      if(programs.length!==1)throw new Error('CN ATK layer amount formula missing');
      layerEvaluation=evaluateCnNativeFormula({program:programs[0],parameters:lp.formulaParamValues});
      layerCount=layerEvaluation.value;
      if(!Number.isSafeInteger(layerCount)||layerCount<1)throw new Error('CN ATK injected layer count invalid');
    }
    if(!Number.isFinite(valueRaw)||valueRaw<0) throw new Error('CN ATK passive value invalid');
    commands.push({id:event.id,effectId:`cn-actor-property:${s.assetPath}|${s.localId}`,effectName:'小玉攻击力被动',
      operation:'apply',timeMs:event.timeMs,durationMs:f.time,sourceActionId:event.actionId,sourceActorId:event.actorId,
      targetKind:'actor',targetId:event.actorId,stackMode:'stack',stackDelta:layerCount,maxStacks:f.combineNumber,
      sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,confidence:'verified',trackingStatus:'applied',
      sourceSequencePath:event.sourceSequencePath,sourceIdentity:{asset:s.assetPath,localId:s.localId,sourceSequencePath:event.sourceSequencePath,sameFrameVisibility:'strict-source-sequence'},
      modifiers:[{kind:'battle-property',attributeId:1,bucket:'dynamicPercent',valueRaw,propertyTags:[],scaleWithStacks:true}]});
    journal.push({id:event.id,actorId:event.actorId,timeMs:event.timeMs,valueRaw,grade:event.grade,evaluation,
      ...(event.layerControl?{layerCount,layerEvaluation,layerControlSource:event.layerControl.source}:{})});
  }
  return {commands,journal};
}
