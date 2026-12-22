import {evaluateCnNativeFormula} from './cnNativeFormula';
import {evaluateCnElementProbability} from './cnElementProbability';
import {CN_COMPANION_EXECUTOR_CLEAR_POLICY,CN_PET_BATTLE_CLEAR_POLICY,compileCnNativeActorPropertyInjection,supportsCnNativeActorPropertySource} from './cnActorPropertyEffects';
import {compileCnCounterDispels,supportsCnSingleCoverDispel,createCnElementReferenceRandom,supportsCnOwnHealingSource,
  supportsCnSpecificImmunity} from './cnLayerInjections';
import {resolveActiveEffectsAt} from '../runtime/effectRuntimeTimeline';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {qFromFloat,qFromInt,qDiv,qToNumber} from './verifiedCombatFormulaRuntime';
import {supportsCnOwnSpSource} from './cnSpRecovery';
import {cnElementUpdateDelta,createCnNativeTimeTriggerClock,createCnTimeLoopClock} from './cnElementReferenceLifetime';
import {resolveCnCommonStackSource,resolveCnSelfStackOperandId} from '../../domain/cnCommonMarks';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';
import {createCnEventTriggerController} from './cnBeforeSkillTriggers';

export {createCnTimeLoopClock} from './cnElementReferenceLifetime';

export function createCnTargetTimeDamageProfile({element,objects,fixedBattle}){
  const f=element?.data.fields,once=f?.triggerParam1===0;
  // TriggerElement.Execute skips ZeroEffectList when TimeExeFirstFrame is
  // active. The first periodic child still comes from TimeTriggerHandler.
  const appliesZero=f?.timeExeFirstFrame===false;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==0||![0,1].includes(f.triggerParam1)||
      ![1,3].includes(f.combineType?.rawValue)||f.combineType?.rawValue===1&&!Number.isSafeInteger(f.combineNumber)||
      f.clearType?.rawValue!==0&&!(f.clearType?.rawValue===64&&fixedBattle)||
      f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.snapshot!==false||
      ![0,1].includes(f.triggerTargetType?.rawValue)||
      (!once||f.triggerTargetType.rawValue!==0)&&(f.triggerTargetParam1!==0||f.triggerTargetParam2!==0)||
      f.triggerCounter!==0||f.triggerIntervalTimes!==1||f.triggerInv!==0||typeof f.deleteChildElement!=='boolean'||!once&&f.sustainElement!==0||
      !Number.isSafeInteger(f.duration)||!(f.duration===-1||f.duration>0)||
      !once&&(!Number.isSafeInteger(f.triggerFrequency)||f.triggerFrequency<0||f.triggerFrequency===0&&f.duration<=0)||
      !Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<0||
      typeof f.timeExeFirstFrame!=='boolean'||
      ['zeroTriggerConditionList','finishTriggerConditionList','cancelWithTags'].some(key=>!Array.isArray(f[key])||f[key].length)||
      !Array.isArray(f.triggerEffectList)||!f.triggerEffectList.length||!Array.isArray(f.finishEffectList)||
      !Array.isArray(f.zeroEffectList)||appliesZero&&f.zeroEffectList.length&&(f.zeroTriggerTargetType?.rawValue!==0||
        f.zeroTriggerTargetParam1!==0||f.zeroTriggerTargetParam2!==0||f.zeroTriggerConditionType?.rawValue!==0)||
      f.finishEffectList.length&&(![0,1].includes(f.finishTriggerTargetType?.rawValue)||f.finishTriggerTargetParam1!==0||
        f.finishTriggerTargetParam2!==0||f.finishTriggerConditionType?.rawValue!==0))return null;
  const lower=(effect,atAcquisition=false)=>{
    const e=effect.fields,ref=e.targetElementUID;
    const found=objects.filter(object=>!ref?.null&&object.source.assetPath===ref?.assetPath&&object.source.localId===ref?.localId);
    if(e.effectType?.rawValue!==0||![0,1].includes(e.targetType?.rawValue)||found.length!==1||
        e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
    const child=found[0],c=child.data.fields;
    const damage=child.source.type==='ConfigTDamageElementParams'&&[0,1,2,3,4,6,7].includes(c.damageType?.rawValue)&&
      c.snapshot===false&&c.minimunHpValue===0;
    const fx=child.source.type==='ConfigTFxElementParams'&&[0,1].includes(c.fxElementType?.rawValue)&&c.stateType===0;
    const immunity=supportsCnSpecificImmunity(child,{target:true})&&c.destroySelf===-1;
    if(atAcquisition?!immunity||f.deleteChildElement:
      !damage&&!fx&&!(once&&immunity)||f.deleteChildElement&&c.isLasting!==false)return null;
    return {element:child,effectTargetType:e.targetType.rawValue};
  };
  const children=f.triggerEffectList.map(effect=>lower(effect)),
    finishChildren=f.finishEffectList.map(effect=>lower(effect)),zeroChildren=appliesZero?f.zeroEffectList.map(effect=>lower(effect,true)):[];
  if([...children,...finishChildren,...zeroChildren].some(child=>!child))return null;
  const clock=createCnNativeTimeTriggerClock(f);
  if(!clock)return null;
  return {...clock,children,finishChildren,zeroChildren,
    policy:once?'source-target-time-once-reference':'source-target-time-loop-damage-reference'};
}

export function createCnTargetDotProfile({element,fixedBattle}){
  const f=element?.data.fields,params=f?.formulaParams?.fields;
  const curse=f?.dotType?.rawValue===3&&f.combineType?.rawValue===5&&f.mutuallyExclusiveId===f.elementConfigId&&
    f.endDamageFunctionId===2&&Array.isArray(f.endDamageFunctionParams)&&f.endDamageFunctionParams.every(Number.isSafeInteger);
  if(element?.source.type!=='ConfigTDotDamageElementParams'||f.dotTimeType?.rawValue!==2||!([0,1,2].includes(f.dotType?.rawValue)||curse)||
      !([3,4].includes(f.combineType?.rawValue)||curse)||f.combineType.rawValue===4&&(!Number.isSafeInteger(f.combineNumber)||f.combineNumber<1)||
      f.damageType?.rawValue!==9||f.damageSourceType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
      f.inheritType?.rawValue!==0||f.clearType?.rawValue!==0&&!(f.clearType?.rawValue===64&&fixedBattle)||
      f.snapshot!==true||f.startExecute!==false||!curse&&f.endDamageFunctionId!==0||f.recoverSP!==0||f.petRecoverSP!==0||
      f.minimunHpValue!==0||!Number.isSafeInteger(f.weakBreakDamageRate)||f.weakBreakDamageRate<0||f.useOneBreak!==false||f.mercy!==false||
      !curse&&f.mutuallyExclusiveId!==0||f.cancelWithTags?.length||f.collectionDamage!==false||
      !Number.isSafeInteger(f.time)||f.time<=0||!Number.isSafeInteger(f.timeInterval)||f.timeInterval<=0||
      !Number.isSafeInteger(f.executeCount)||f.executeCount<0||f.baseIntParams?.[1]!==params?.function_2)return null;
  const clock=createCnTimeLoopClock({intervalMs:f.timeInterval,frequency:f.executeCount,timeExeFirstFrame:false});
  const totalSeconds=Math.fround(qToNumber(qDiv(qFromInt(f.time),qFromInt(1000))));
  return {children:[{element}],maximumCount:f.executeCount,policy:'source-target-dot-loop-reference',totalSeconds,elapsedSeconds:0,update:clock.update,
    ...(curse?{terminalDamage:true}: {})};
}

export function createCnPetHealingTimerProfile({element,objects,formulas,livingSource}){
  const f=element?.data.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==0||![0,1].includes(f.triggerParam1)||
      ![0,8].includes(f.triggerTargetType?.rawValue)||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||
      ![1,3].includes(f.combineType?.rawValue)||f.combineType.rawValue===1&&f.combineNumber>0||
      f.clearType?.rawValue!==0&&!(f.clearType?.rawValue===2&&livingSource)||
      f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.snapshot!==false||
      !Number.isSafeInteger(f.triggerCounter)||f.triggerIntervalTimes!==1||f.triggerInv!==0||f.triggerConditionType?.rawValue!==0||
      ['triggerConditionList','zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList','cancelWithTags']
        .some(key=>f[key]?.length!==0)||!f.triggerEffectList?.length||!Number.isSafeInteger(f.duration)||f.duration<=0||
      !Number.isSafeInteger(f.triggerFrequency)||f.triggerFrequency<0||!Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<=0||
      typeof f.timeExeFirstFrame!=='boolean')return null;
  const children=[];
  for(const {fields:e}of f.triggerEffectList){
    const ref=e.targetElementUID,child=!ref?.null&&objects.find(row=>row.source.assetPath===ref?.assetPath&&row.source.localId===ref?.localId);
    const c=child?.data.fields;
    // Self and ElementOwner are the same receiver in a TimeEvent; the
    // target-selection conditions are empty. ElementInjector keeps Pet attacker/Source.
    if(!child||e.effectType?.rawValue!==0||![0,11].includes(e.targetType?.rawValue)||![0,c.elementConfigId].includes(e.param1)||
        e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||['param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0)||
        !supportsCnOwnHealingSource({element:child,formulas,coincidentSourceAttacker:true})||
        c.snapshot!==false||c.recoverSP!==0||c.petRecoverSP!==0)
      return null;
    children.push({element:child,kind:'actor-heal',effectTargetType:e.targetType.rawValue});
  }
  // TriggerCounter reads triggerFrequency for TimeEvent. A one-shot timer
  // instead frees on its first eligible update, regardless of that field.
  const loop=f.triggerParam1===1;
  const clock=createCnTimeLoopClock({intervalMs:f.triggerParam2,frequency:loop?f.triggerFrequency:1,timeExeFirstFrame:loop&&f.timeExeFirstFrame});
  return {timeEvent:true,eventType:null,children,nativePetHealTime:true,policy:loop?'source-pet-time-loop-heal-reference':'source-pet-time-once-heal-reference',
    update({deltaSeconds}){
      const result=clock.update({deltaSeconds});
      return {...result,passed:result.attempted,finished:result.attempted&&clock.complete()};
    }};
}

// A fixed Pet passive can register an EnterBattle edge and install ordinary
// one-shot native timers. The same owner receives the children of both phases.
export function createCnPetBattleTriggerProfile({element,objects,formulas}){
  const f=element?.data.fields,battleEntry=f?.triggerType?.rawValue===1&&f.triggerParam1===47;
  const timer=f?.triggerType?.rawValue===0&&f.triggerParam1===0;
  if(element?.source.type!=='ConfigTTriggerElementParams'||!battleEntry&&!timer||f.duration!==-1||
      f.combineType?.rawValue!==3||f.clearType?.rawValue!==(battleEntry?0:66)||f.inheritType?.rawValue!==0||
      f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||
      f.executeTargetType?.rawValue!==0||f.snapshot!==false||f.timeExeFirstFrame!==false||f.deleteChildElement!==false||
      f.triggerInv!==0||f.triggerIntervalTimes!==1||f.triggerConditionType?.rawValue!==0||
      ['triggerConditionList','zeroEffectList','finishEffectList','cancelWithTags'].some(key=>f[key]?.length!==0)||
      !Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<0||!f.triggerEffectList?.length)return null;
  const children=[];
  for(const {fields:e}of f.triggerEffectList){
    const ref=e.targetElementUID,node=!ref?.null&&objects.find(object=>object.source.assetPath===ref?.assetPath&&object.source.localId===ref?.localId);
    if(!node||e.effectType?.rawValue!==0||![0,11].includes(e.targetType?.rawValue)||
        e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||['param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
    const c=node.data.fields;
    const kind=battleEntry&&node.source.type==='ConfigTTriggerElementParams'?'pending-trigger':
      timer&&supportsCnNativeActorPropertySource(node,1,null,CN_PET_BATTLE_CLEAR_POLICY,formulas)?'property':
      timer&&node.source.type==='ConfigTImmuneElementParams'&&c.immuneType?.rawValue===1&&c.elementImmuneType?.rawValue===1&&
        c.immuneCampType?.rawValue===0&&[0,1].includes(c.immuneLayerType?.rawValue)&&c.destroySelf>0?'timed-specific-filter':null;
    if(!kind)return null;
    children.push({element:node,kind,effectTargetType:e.targetType.rawValue});
  }
  if(battleEntry)return {nativePetBattleEntry:true,eventType:47,children,policy:'source-pet-enter-battle-edge-reference'};
  const clock=createCnTimeLoopClock({intervalMs:f.triggerParam2,frequency:1,timeExeFirstFrame:false});
  return {nativePetBattleTimer:true,timeEvent:true,eventType:null,children,policy:'source-pet-battle-once-timer-reference',
    update({deltaSeconds}){const result=clock.update({deltaSeconds});return {...result,passed:result.attempted,finished:result.attempted};}};
}

// Fixed trait controls register on the companion itself. Skill events use
// the executed companion skill, including its native tag and owned level.
export function createCnPetSkillTriggerProfile({element,objects,formulas}){
  const f=element?.data.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.combineType?.rawValue!==3||
      f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.snapshot!==false||
      f.deleteChildElement!==false||f.cancelWithTags?.length||f.finishEffectList?.length||
      !Number.isSafeInteger(f.duration)||f.duration!==-1&&f.duration<=0)return null;
  const instant=f.triggerType?.rawValue===2;
  const eventType=f.triggerParam1;
  const tag=f.triggerConditionList?.[0]?.fields;
  if(instant){
    if(![0,2,64,66].includes(f.clearType?.rawValue)||f.zeroTriggerTargetType?.rawValue!==0||
        f.zeroTriggerConditionList?.length||f.triggerEffectList?.length)return null;
  }else if(f.triggerType?.rawValue!==1||![5,6].includes(eventType)||f.clearType?.rawValue!==0||
      f.triggerTargetType?.rawValue!==0||f.triggerConditionType?.rawValue!==0||f.zeroEffectList?.length||
      f.triggerConditionList?.length!==1||tag?.conditionParam1!==11||tag.conditionParam2<=0||
      tag.conditionParam3||tag.conditionParam4||tag.conditionParamList?.length||
      !Number.isSafeInteger(f.triggerCounter)||f.triggerCounter< -1||
      !Number.isSafeInteger(f.triggerIntervalTimes)||f.triggerIntervalTimes<1||
      !Number.isSafeInteger(f.triggerInv)||f.triggerInv<0)return null;
  const effects=[];
  for(const {fields:child} of (instant?f.zeroEffectList:f.triggerEffectList)){
    const ref=child.targetElementUID;
    const target=!ref?.null&&objects.find(row=>row.source.assetPath===ref?.assetPath&&row.source.localId===ref?.localId);
    const receiver=child.targetType?.rawValue;
    if(!target||![0,...(instant?[8]:[])].includes(receiver)||child.effectType?.rawValue!==0||
        child.considerInterrupt||child.bParam1||child.bParam2||child.bParam3||
        ['param1','param2','param3','param4','param5','fParam1'].some(key=>child[key]!==0))return null;
    const kind=supportsCnNativeActorPropertySource(target,1,null,CN_PET_BATTLE_CLEAR_POLICY,formulas)?'property':
      target.source.type==='ConfigTBuffElementParams'?'buff':
        !instant&&target.source.type==='ConfigTTriggerElementParams'&&target.data.fields.triggerType?.rawValue===2?'pending-trigger':null;
    if(!kind)return null;
    effects.push({element:target,kind,effectTargetType:receiver});
  }
  if(!effects.length)return null;
  if(instant)return {nativePetInstant:true,children:effects,policy:'source-pet-instant-injection'};
  return {...createCnEventTriggerController({f,eventType,matches:event=>event.skillTags.includes(tag.conditionParam2),effects}),
    nativePetSkill:true,eventType,policy:'source-pet-skill-event-injection'};
}

export function createCnPetOnAcquireCastProfile(element){
  const f=element?.data.fields,e=f?.zeroEffectList?.[0]?.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==0||f.triggerParam1!==0||f.triggerParam2!==0||
      f.timeExeFirstFrame!==false||f.snapshot!==false||f.executeTargetType?.rawValue!==0||f.clearType?.rawValue!==0||
      f.inheritType?.rawValue!==0||f.combineType?.rawValue!==3||f.deleteChildElement!==false||f.zeroTriggerTargetType?.rawValue!==0||
      f.zeroTriggerConditionType?.rawValue!==0||f.zeroTriggerTargetParam1!==0||f.zeroTriggerTargetParam2!==0||
      !Array.isArray(f.zeroTriggerConditionList)||f.zeroTriggerConditionList.some(({fields:c})=>c.conditionParam1!==1||
        !Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<=0||c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length)||
      !Number.isSafeInteger(f.duration)||f.duration<=0||['triggerEffectList','finishEffectList','cancelWithTags'].some(key=>f[key]?.length!==0)||
      f.zeroEffectList?.length!==1||e.effectType?.rawValue!==1||e.targetType?.rawValue!==0||e.considerInterrupt||
      e.bParam1||e.bParam2||e.bParam3||!Number.isSafeInteger(e.param1)||e.param1<=0||!Number.isSafeInteger(e.param3)||e.param3<0||
      ['param2','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
  const clock=createCnTimeLoopClock({intervalMs:0,frequency:1,timeExeFirstFrame:false});
  return {nativePetCastOnAcquire:true,timeEvent:true,eventType:null,children:[],skillId:e.param1,requestedIndex:e.param3,
    conditionElementIds:f.zeroTriggerConditionList.map(({fields:c})=>c.conditionParam2),policy:'source-pet-acquire-skill-trigger',
    update({deltaSeconds}){const result=clock.update({deltaSeconds});return {...result,finished:result.attempted};}};
}

export function createCnPetElementalTriggerProfile({element,objects,formulas}){
  const f=element?.data.fields;
  const onAcquire=f?.triggerType?.rawValue===2&&f.timeExeFirstFrame===false&&f.triggerEffectList?.length===0;
  const timed=f?.triggerType?.rawValue===0&&f.triggerParam1===0&&f.zeroEffectList?.length===0&&
    Number.isSafeInteger(f.triggerParam2)&&f.triggerParam2>=0;
  if(element?.source.type!=='ConfigTTriggerElementParams'||!onAcquire&&!timed||
      f.executeTargetType?.rawValue!==0||f.combineType?.rawValue!==3||f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||
      f.snapshot!==false||f.deleteChildElement!==false||f.finishEffectList?.length!==0||f.cancelWithTags?.length||
      !Number.isSafeInteger(f.duration)||f.duration<0)return null;
  const conditions=onAcquire?f.zeroTriggerConditionList:f.triggerConditionList;
  const conditionMode=onAcquire?f.zeroTriggerConditionType?.rawValue:f.triggerConditionType?.rawValue;
  const payload=onAcquire?f.zeroEffectList:f.triggerEffectList;
  const checkTarget=onAcquire?f.zeroTriggerTargetType?.rawValue:f.triggerTargetType?.rawValue;
  if(conditionMode!==0||checkTarget!==0||!Array.isArray(conditions)||!payload?.length||
      conditions.some(({fields})=>fields.conditionParam1!==10||!Number.isSafeInteger(fields.conditionParam2)||
        fields.conditionParam2<=0||fields.conditionParam3!==0||fields.conditionParam4!==0))return null;
  const children=[];
  for(const {fields:e}of payload){
    const ref=e.targetElementUID,child=!ref?.null&&objects.find(row=>row.source.assetPath===ref?.assetPath&&row.source.localId===ref?.localId);
    if(!child||e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||
        e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))
      return null;
    const kind=child.source.type==='ConfigTBuffElementParams'?'buff':
      supportsCnNativeActorPropertySource(child,1,null,false,formulas)?'property':null;
    if(!kind)return null;
    children.push({element:child,kind});
  }
  const masks=conditions.map(({fields})=>fields.conditionParam2);
  if(onAcquire)return {nativePetElementalTrigger:true,onAcquire,children,masks,policy:'source-pet-on-acquire-elemental-reference'};
  const clock=createCnTimeLoopClock({intervalMs:f.triggerParam2,frequency:1,timeExeFirstFrame:false});
  return {nativePetElementalTrigger:true,timeEvent:true,children,masks,policy:'source-pet-once-elemental-reference',
    update({deltaSeconds}){const result=clock.update({deltaSeconds});return {...result,finished:result.attempted};}};
}

export function createCnPetElementAdmissionProfile({element,objects,formulas}){
  const f=element?.data.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.combineType?.rawValue!==1||f.combineNumber>0||
      f.triggerTargetType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.snapshot!==false||
      f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.deleteChildElement!==false||f.cancelWithTags?.length||
      f.finishEffectList?.length!==0||!Number.isSafeInteger(f.duration)||f.duration<=0)return null;
  const inert=f.triggerParam1===1000&&f.triggerEffectList?.length===0;
  if(inert&&f.zeroEffectList?.length===0)
    return {petElementMarker:true,policy:'source-pet-marker-reference'};
  const onAcquire=inert&&f.timeExeFirstFrame===false&&f.zeroEffectList?.length===1&&f.zeroTriggerConditionList?.length===1&&
    f.zeroTriggerTargetType?.rawValue===0&&f.zeroTriggerConditionType?.rawValue===0;
  const beforeGet=f.triggerParam1===9&&f.triggerParam2===0&&f.triggerInv===0&&f.triggerIntervalTimes===1&&
    f.triggerConditionType?.rawValue===0&&f.triggerConditionList?.length===2&&f.triggerEffectList?.length===1&&f.zeroEffectList?.length===0&&
    Number.isSafeInteger(f.triggerCounter)&&f.triggerCounter>=1;
  if(!beforeGet&&!onAcquire)return null;
  const checks=(onAcquire?f.zeroTriggerConditionList:f.triggerConditionList).map(row=>row.fields);
  const hp=checks.find(row=>row.conditionParam1===10000),marker=checks.find(row=>row.conditionParam1===13);
  const program=formulas.find(row=>row.id===hp?.conditionParam2);
  const operands=program?.formula.filter(item=>item.elementType===1);
  if(beforeGet&&(!Number.isSafeInteger(marker?.conditionParam2)||marker.conditionParam2<=0)||
      !checks.every(row=>row.conditionParam3===0&&row.conditionParam4===0)||
      operands?.map(item=>item.typeInt).join('|')!=='-2|5'||
      !operands.every(item=>item.targetType===2&&item.prefix===1&&item.customInt===0&&item.isFilter===0))return null;
  const effect=(onAcquire?f.zeroEffectList:f.triggerEffectList)[0].fields,ref=effect.targetElementUID;
  const child=!ref?.null&&objects.find(row=>row.source.assetPath===ref?.assetPath&&row.source.localId===ref?.localId);
  if(!supportsCnNativeActorPropertySource(child,1,null,false,formulas)||effect.effectType?.rawValue!==0||
      ![0,11].includes(effect.targetType?.rawValue)||effect.bParam1||effect.bParam2||effect.bParam3||effect.considerInterrupt||
      ['param2','param3','param4','param5','fParam1'].some(key=>effect[key]!==0))return null;
  return onAcquire?{petHpOnAcquire:true,program,child,policy:'source-pet-on-acquire-hp-reference'}:
    {petBeforeGet:true,eventType:9,elementId:marker.conditionParam2,program,child,policy:'source-pet-before-element-hp-reference'};
}

export function createCnPetAfterElementProfile({element,objects,formulas,targetReference=false}){
  const f=element?.data.fields,parameters=f?.formulaParams?.fields?.formulaParamValues;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==10||f.triggerParam2!==0||
      f.triggerTargetType?.rawValue!==0||f.triggerIntervalTimes!==1||f.triggerInv!==0||
      (targetReference?!Number.isSafeInteger(f.triggerCounter)||f.triggerCounter<0:f.triggerCounter!==1)||
      f.triggerConditionType?.rawValue!==0||!(targetReference?[3,5]:[3]).includes(f.combineType?.rawValue)||f.executeTargetType?.rawValue!==0||
      f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.snapshot!==false||f.deleteChildElement!==false||
      f.cancelWithTags?.length||f.zeroEffectList?.length!==0||f.finishEffectList?.length!==0||
      !Number.isSafeInteger(f.duration)||f.duration<-1||!f.triggerConditionList?.length||!f.triggerEffectList?.length||
      !Array.isArray(parameters))return null;
  const hasSource=id=>Number.isSafeInteger(id)&&id>0&&objects.some(row=>row.data.fields.elementConfigId===id);
  const checks=[];
  for(const {fields:c}of f.triggerConditionList){
    if(c.conditionParam3!==0||c.conditionParam4!==0)return null;
    if(c.conditionParam1===7&&hasSource(c.conditionParam2))checks.push(event=>event.hasSelfElement(c.conditionParam2));
    else if(c.conditionParam1===13&&hasSource(c.conditionParam2))checks.push(event=>event.elementId===c.conditionParam2);
    else if(c.conditionParam1===10000){
      const [formula,...duplicates]=formulas.filter(row=>row.id===c.conditionParam2);
      const operands=formula?.formula.filter(item=>item.elementType===1);
      if(duplicates.length||!operands?.length||!operands.every(item=>item.targetType===1&&item.typeInt===-1&&
          Number.isSafeInteger(item.customInt)&&item.customInt<0&&item.prefix===1&&item.isFilter===0&&hasSource(parameters[-item.customInt])))return null;
      checks.push(event=>event.evaluateTriggerCondition(c.conditionParam2,parameters)>0);
    }else return null;
  }
  const effects=[];
  for(const {fields:e}of f.triggerEffectList){
    const ref=e.targetElementUID,child=!ref?.null&&objects.find(row=>row.source.assetPath===ref?.assetPath&&row.source.localId===ref?.localId);
    if(!child||!['ConfigTBuffElementParams','ConfigTTriggerElementParams'].includes(child.source.type)||
        e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||
        ['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
    effects.push({element:child,effectTargetType:0});
  }
  return {petAfterGet:true,eventType:10,policy:'source-pet-after-element-reference',effects,matches:event=>checks.every(check=>check(event))};
}

// Current TimeTriggerHandler: strict elapsed > interval * count, at most one
// attempt per native Update; a false condition still advances the timer count.
export function createCnActorTimeTriggerProfile({element,objects,formulas,resolveDamageListener,resolveEnemyBreakListener,propertyLayerSources=[],
  markerDispelSources=[],battleLifetimeReference=false,persistentSourceExitReference=false,sourceBuild}){
  if(element?.data.fields.triggerParam1===0)return createCnActorBuffTimerProfile({element,objects,formulas});
  return createCnActorStateTriggerProfile({element,objects,formulas,hpEvent:false,resolveDamageListener,resolveEnemyBreakListener,propertyLayerSources,
    markerDispelSources,battleLifetimeReference,persistentSourceExitReference,sourceBuild});
}

// TimeTriggerHandler.UpdateTimerEvent uses the same element update clock,
// attempts once after a strict interval, then frees even if its check fails.
function createCnActorBuffTimerProfile({element,objects,formulas}){
  const f=element?.data.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==0||f.triggerParam1!==0||
    !Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<0||f.combineType?.rawValue!==3||f.clearType?.rawValue!==0||
    f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.triggerTargetType?.rawValue!==0||
    f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.triggerCounter!==1||f.triggerFrequency!==1||
    f.triggerIntervalTimes!==1||f.triggerInv!==0||f.deleteChildElement!==false||f.sustainElement!==0||f.timeExeFirstFrame!==false||
    !Number.isSafeInteger(f.duration)||!(f.duration===-1||f.duration>0)||f.triggerConditionType?.rawValue!==0||
    ['triggerConditionList','zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
    !Array.isArray(f.triggerEffectList)||!f.triggerEffectList.length)return null;
  const resolve=ref=>objects.filter(o=>!ref?.null&&o.source.assetPath===ref?.assetPath&&o.source.localId===ref?.localId);
  const marker=(node,visited=new Set())=>{
    const c=node?.data.fields,p=c?.formulaParams?.fields,key=node&&`${node.source.assetPath}|${node.source.localId}`;
    if(node?.source.type!=='ConfigTBuffElementParams'||visited.has(key)||c.combineType?.rawValue!==3||c.clearType?.rawValue!==0||
      c.inheritType?.rawValue!==0||c.executeTargetType?.rawValue!==0||c.frequency!==0||c.pauseWhenExecutorLeave!==false||c.snapshot!==false||
      !Number.isSafeInteger(c.time)||!(c.time===-1||c.time>0)||c.stateType!==0||c.mutuallyExclusiveId!==0||
      ['notDelElementDataList','conditionElements','elementEffectsList','injectElementList','notDelElementList','cancelWithTags','types'].some(key=>!Array.isArray(c[key])||c[key].length)||
      p?.function_1!==1||p.function_2!==0||p.formulaParamValues?.[6]!==10000||formulas.filter(row=>row.id===1).length!==1||
      !Array.isArray(c.injectElementDataList))return false;
    const next=new Set([...visited,key]);return c.injectElementDataList.every(ref=>{const children=resolve(ref);return children.length===1&&marker(children[0],next);});
  };
  const children=[];
  for(const effect of f.triggerEffectList){const e=effect.fields,nodes=resolve(e.targetElementUID);
    if(e.effectType?.rawValue!==0||![0,2].includes(e.targetType?.rawValue)||nodes.length!==1||!marker(nodes[0])||
      e.bParam1!==false||e.bParam2!==false||e.bParam3!==false||e.considerInterrupt!==false||
      ['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
    children.push({element:nodes[0],kind:'buff',effectTargetType:e.targetType.rawValue});
  }
  const interval=qDiv(qFromInt(f.triggerParam2),qFromInt(1000));let elapsed=0,finished=false;
  return {timeEvent:true,eventType:null,nativeBuffTime:true,nativeOneShot:true,sameHeroSource:true,children,
    policy:'source-owner-time-once-buff-reference',update({deltaSeconds}){
      if(!Number.isFinite(deltaSeconds)||deltaSeconds<0)throw new Error('一次计时元素需要实际非负更新');
      if(finished)return {attempted:false,count:1,elapsedSeconds:elapsed};
      elapsed=Math.fround(elapsed+Math.fround(deltaSeconds));
      if(qFromFloat(elapsed)<=interval)return {attempted:false,count:0,elapsedSeconds:elapsed};
      finished=true;return {attempted:true,passed:true,finished:true,count:1,elapsedSeconds:elapsed,checks:[]};
    }};
}

export function createCnActorHpTriggerProfile({element,objects,formulas}){
  return createCnActorStateTriggerProfile({element,objects,formulas,hpEvent:true});
}

// The native loop ignores the event-trigger sustain flag. The two original
// injections resolve to the same actual SelfPet on each attempted update.
export function createCnCompanionTimeTriggerProfile({element,objects,formulas}){
  const f=element?.data?.fields,p=f?.formulaParams?.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==0||f.triggerParam1!==1||
      !Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<=0||f.triggerFrequency!==0||f.timeExeFirstFrame!==true||
      f.triggerTargetType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.inheritType?.rawValue!==0||f.clearType?.rawValue!==0||
      f.duration!==-1||f.combineType?.rawValue!==3||f.deleteChildElement!==true||f.snapshot!==false||f.mutuallyExclusiveId!==0||
      f.stateType!==0||f.cancelWithTags?.length||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||
      f.triggerConditionType?.rawValue!==0||f.triggerConditionList?.length!==0||f.triggerEffectList?.length!==2||
      ['zeroEffectList','finishEffectList','zeroTriggerConditionList','finishTriggerConditionList'].some(key=>f[key]?.length)||
      p?.function_1!==1||p.formulaParamValues?.[6]!==10000)return null;
  const children=[];
  for(const effect of f.triggerEffectList){
    const e=effect.fields,ref=e.targetElementUID;
    const matches=objects.filter(o=>o.source.assetPath===ref?.assetPath&&o.source.localId===ref?.localId);
    if(e.effectType?.rawValue!==0||e.targetType?.rawValue!==13||!ref||ref.null||matches.length!==1||
        e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||
        ['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
    const child=matches[0],c=child.data.fields,cp=c.formulaParams?.fields;
    const property=supportsCnNativeActorPropertySource(child,1,null,CN_COMPANION_EXECUTOR_CLEAR_POLICY)&&
      c.clearType?.rawValue===80&&c.combineType?.rawValue===3&&c.time>0&&c.snapshot===false&&c.stateType===0&&
      c.defaultConditions?.length===0&&c.changePeopertyConditionArrayDatas?.length===0&&
      [cp.function_1,cp.function_2].every(id=>formulas.filter(program=>program.id===id).length===1&&
        formulas.find(program=>program.id===id).formula.every(item=>item.elementType!==1));
    const marker=child.source.type==='ConfigTBuffElementParams'&&c.combineType?.rawValue===5&&c.time===-1&&c.frequency===0&&
      c.clearType?.rawValue===0&&c.inheritType?.rawValue===0&&c.executeTargetType?.rawValue===0&&c.snapshot===false&&c.pauseWhenExecutorLeave===false&&
      ['injectElementDataList','notDelElementDataList','conditionElements','elementEffectsList','cancelWithTags'].every(key=>c[key]?.length===0);
    if(!(property||marker)||cp?.function_1!==1||cp.formulaParamValues?.[6]!==10000)return null;
    children.push({element:child,kind:property?'property':'buff',effectTargetType:13});
  }
  if(children.map(child=>child.kind).join('|')!=='property|buff')return null;
  const clock=createCnTimeLoopClock({intervalMs:f.triggerParam2,frequency:f.triggerFrequency,timeExeFirstFrame:f.timeExeFirstFrame});
  return {timeEvent:true,eventType:null,children,nativePropertyTime:true,companionTime:true,
    policy:'source-companion-time-loop-property-reference',update({deltaSeconds}){
      const timing=clock.update({deltaSeconds});
      return {...timing,passed:timing.attempted,checks:[]};
    }};
}

// Keep the native Player subscription in the already-declared no-incoming
// reference. Its HP operands are not evaluated without a receive event.
export function createCnPlayerReceiveListenerProfile({element,objects,formulas,playerId,noIncomingReference=false}){
  const f=element?.data?.fields,p=f?.formulaParams?.fields;
  if(!noIncomingReference||!playerId||f?.clearType?.rawValue!==66||f.duration!==-1||f.timeExeFirstFrame!==false||
      p?.function_1!==1||p.formulaParamValues?.[6]!==10000||
      !createCnActorHpTriggerProfile({element,objects,formulas}))return null;
  return {eventType:4,playerElement:true,playerReceive:true,deferredReceiveDamage:true,children:[],
    deferredSkillIds:[],deferredSustainElementId:0,sourceEffects:f.triggerEffectList,
    policy:'source-player-receive-listener-no-incoming-reference',execute:event=>{
      if(event.receiverKind!=='player'||event.playerId!=null&&event.playerId!==playerId||event.eventType!==4)
        return {passed:false,reason:'receiver-or-event-type',injections:[]};
      throw new Error('当前Player参考声明不受击；执行受击条件需要真实Player状态与事件，不能使用英雄状态');
    }};
}

function createCnActorStateTriggerProfile({element,objects,formulas,hpEvent,resolveDamageListener,resolveEnemyBreakListener,propertyLayerSources=[],
  markerDispelSources=[],battleLifetimeReference,persistentSourceExitReference,sourceBuild}){
  const f=element?.data.fields,p=f?.formulaParams?.fields;
  const eventShape=hpEvent?f?.triggerType?.rawValue===1&&f.triggerParam1===4&&f.triggerCounter===-1&&
    f.triggerIntervalTimes===1&&f.triggerInv===0:f?.triggerType?.rawValue===0&&f.triggerParam1===1;
  if(element?.source.type!=='ConfigTTriggerElementParams'||!eventShape||
    !Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<0||f.combineType?.rawValue!==3||f.executeTargetType?.rawValue!==0||
    f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||typeof f.deleteChildElement!=='boolean'||!persistentSourceExitReference&&f.sustainElement!==0||
    !Number.isSafeInteger(f.duration)||!(f.duration===-1||f.duration>0)||!Number.isSafeInteger(f.triggerFrequency)||
    typeof f.timeExeFirstFrame!=='boolean'||![0,1,2,3].includes(f.triggerConditionType?.rawValue)||
    ['zeroEffectList','finishEffectList','zeroTriggerConditionList','finishTriggerConditionList'].some(key=>f[key]?.length)||
    !p||!Array.isArray(f.triggerConditionList)||!Array.isArray(f.triggerEffectList)||!f.triggerEffectList.length)return null;
  const program=id=>formulas.filter(row=>row.id===id);
  const commonOperand=item=>{
    const id=resolveCnSelfStackOperandId(item,p.formulaParamValues);
    return id!=null&&objects.some(object=>object.data.fields.elementConfigId===id&&resolveCnCommonStackSource(object));
  };
  const ownedPropertyOperand=item=>{
    const id=item.customInt<0?resolveCnSelfStackOperandId(item,p.formulaParamValues):null;
    return id!=null&&propertyLayerSources.some(ref=>objects.some(object=>object.source.type==='ConfigTChangePropertyElementParams'&&
      object.source.assetPath===ref.assetPath&&object.source.localId===ref.localId&&object.data.fields.elementConfigId===id&&
      object.data.fields.combineType?.rawValue===4));
  };
  let usesCommon=false,usesLiveHp=false,usesOwnedProperty=false;
  for(const condition of f.triggerConditionList){const c=condition.fields;
    if(![1,10000].includes(c.conditionParam1)||!Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<=0||
      c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length)return null;
    if(c.conditionParam1===1&&!objects.some(object=>object.data.fields.elementConfigId===c.conditionParam2))return null;
    if(c.conditionParam1===10000){
      const programs=program(c.conditionParam2);if(programs.length!==1)return null;
      for(const item of programs[0].formula){
        if(item.elementType!==1)continue;
        if(item.targetType!==1||item.prefix!==1||item.isFilter!==0)return null;
        if([-2,5].includes(item.typeInt)&&item.customInt===0)usesLiveHp=true;
        else if(!hpEvent&&commonOperand(item))usesCommon=true;
        else if(!hpEvent&&ownedPropertyOperand(item))usesOwnedProperty=true;
        else return null;
      }
    }
  }
  const children=[];
  for(const effect of f.triggerEffectList){const e=effect.fields,ref=e.targetElementUID;
    const matches=objects.filter(object=>object.source.assetPath===ref?.assetPath&&object.source.localId===ref?.localId);
    if(e.effectType?.rawValue!==0||![0,15].includes(e.targetType?.rawValue)||!ref||ref.null||matches.length!==1||
      e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
    const child=matches[0],c=child.data.fields,cp=c.formulaParams?.fields;
    if(e.targetType.rawValue===0&&resolveEnemyBreakListener?.(child)?.registeredEnemyBreak){
      children.push({element:child,kind:'enemy-break-listener',effectTargetType:0});continue;
    }
    const damageListener=usesCommon&&e.targetType.rawValue===0&&child.source.type==='ConfigTTriggerElementParams'&&
        Number.isSafeInteger(c.duration)&&c.duration>0&&c.clearType?.rawValue===0&&c.inheritType?.rawValue===0&&
        c.executeTargetType?.rawValue===0&&c.snapshot===false&&!c.cancelWithTags?.length&&
        resolveDamageListener?.(child);
    if(damageListener?.actorDamage&&damageListener.effectTargets.every(type=>[0,15].includes(type))){
      children.push({element:child,kind:'damage-listener',effectTargetType:0});continue;
    }
    const persistentProperty=persistentSourceExitReference&&e.targetType.rawValue===0&&c.time===-1&&c.combineType?.rawValue===3&&c.clearType?.rawValue===74;
    const timedProperty=!hpEvent&&!usesLiveHp&&supportsCnNativeActorPropertySource(child,1,null,persistentProperty)&&
      ([3,4].includes(c.combineType?.rawValue)||usesOwnedProperty&&e.targetType.rawValue===0&&c.combineType?.rawValue===5)&&
      (c.time>0||persistentProperty)&&c.frequency===0&&c.stateType===0&&c.mutuallyExclusiveId===0&&!c.cancelWithTags?.length&&
      !c.defaultConditions?.length&&!c.changePeopertyConditionArrayDatas?.length&&cp?.function_1===1&&cp.formulaParamValues[6]===10000&&
      [cp.function_1,cp.function_2].every(id=>program(id).length===1&&program(id)[0].formula.every(item=>item.elementType!==1));
    if(timedProperty){
      children.push({element:child,kind:'property',effectTargetType:e.targetType.rawValue});continue;
    }
    const targets=(c.elementDataList??[]).filter(ref=>!ref.null).map(ref=>objects.find(o=>o.source.assetPath===ref.assetPath&&o.source.localId===ref.localId));
    const property=supportsCnNativeActorPropertySource(child)&&c.combineType?.rawValue===(hpEvent?3:5)&&c.time===-1;
    const dispel=!hpEvent&&targets.every(Boolean)&&supportsCnSingleCoverDispel(child,targets)&&c.elementImmuneType?.rawValue===1&&
      c.immuneType?.rawValue===1&&c.immuneCampType?.rawValue===0&&c.executeTargetType?.rawValue===0&&[-1,1].includes(c.destroySelf);
    const markerDispel=dispel&&usesCommon&&e.targetType.rawValue===0&&targets.every(target=>
      markerDispelSources.some(ref=>ref.assetPath===target.source.assetPath&&ref.localId===target.source.localId));
    const enhancedExecutorReference=(sourceBuild===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(sourceBuild))&&c.shareType?.rawValue===0;
    const sp=!hpEvent&&supportsCnOwnSpSource({element:child,formulas,enhancedExecutorReference});
    const healChildren=(c.injectElementDataList??[]).map(ref=>objects.find(o=>o.source.assetPath===ref.assetPath&&o.source.localId===ref.localId));
    const healingBuff=!hpEvent&&child.source.type==='ConfigTBuffElementParams'&&e.targetType.rawValue===0&&
      c.combineType?.rawValue===3&&Number.isSafeInteger(c.time)&&c.time>0&&c.frequency===0&&c.snapshot===false&&
      c.pauseWhenExecutorLeave===false&&c.executeTargetType?.rawValue===0&&c.clearType?.rawValue===0&&c.inheritType?.rawValue===0&&
      ['notDelElementDataList','injectElementList','notDelElementList','conditionElements','elementEffectsList','cancelWithTags'].every(key=>!c[key]?.length)&&
      healChildren.length>0&&healChildren.every(element=>supportsCnOwnHealingSource({element,formulas})&&
        element.data.fields.executeTargetType?.rawValue===0&&element.data.fields.autoGenerateTags===false);
    if(!property&&!dispel&&!sp&&!healingBuff||!sp&&e.targetType.rawValue!==0||!cp||(healingBuff?[cp.function_1]:[cp.function_1,cp.function_2]).some(id=>program(id).length!==1)||
      cp.function_1!==1||cp.formulaParamValues[6]!==10000)return null;
    children.push({element:child,targets,...(sp?{kind:'sp',effectTargetType:e.targetType.rawValue}:healingBuff?{kind:'healing-buff',effectTargetType:0}:
      markerDispel?{kind:'marker-dispel',effectTargetType:0}:{})});
  }
  // Unconditional SP and healing-Buff timers run in the native event queue.
  // Live-HP conditions retain the original calculator-phase observer.
  const nativeResourceTime=children.some(child=>child.kind==='sp');
  const nativeBuffTime=children.some(child=>child.kind==='healing-buff');
  const nativeDamageWindowTime=children.some(child=>child.kind==='damage-listener');
  const nativeEnemyBreakTime=children.some(child=>child.kind==='enemy-break-listener');
  const nativePropertyTime=children.some(child=>child.kind==='property');
  const nativeMarkerDispelTime=children.some(child=>child.kind==='marker-dispel');
  const persistentPropertyTime=nativePropertyTime&&children.some(child=>child.element.data.fields.time===-1);
  const nativeTimedKind=nativeDamageWindowTime?'damage-listener':nativePropertyTime?'property':nativeMarkerDispelTime?'marker-dispel':null;
  const nativeTimedEffect=!!nativeTimedKind,clear=f.clearType?.rawValue;
  if(persistentPropertyTime&&(!persistentSourceExitReference||!battleLifetimeReference||clear!==66||!f.deleteChildElement||
    f.triggerParam2<=0||f.triggerFrequency<0||f.triggerConditionType.rawValue!==0||f.triggerConditionList.length||
    children.some(child=>child.kind!=='property'||child.element.data.fields.time!==-1)))return null;
  if(usesOwnedProperty&&(!nativePropertyTime||usesCommon)||usesCommon&&!nativeTimedEffect||nativeTimedEffect&&(usesLiveHp||
    f.duration!==-1||!persistentPropertyTime&&f.triggerFrequency!==0||![-1,0].includes(f.triggerCounter)||
    !(persistentPropertyTime?[0,1]:[1]).includes(f.triggerIntervalTimes)||f.triggerInv!==0||
    (clear!==0&&!(nativePropertyTime&&clear===66&&battleLifetimeReference))||
    f.inheritType?.rawValue!==0||f.snapshot!==false||f.mutuallyExclusiveId!==0||f.stateType!==0||f.cancelWithTags?.length||
    children.some(child=>child.kind!==nativeTimedKind)||
    f.triggerConditionList.some(c=>c.fields.conditionParam1!==10000)||
    (nativeDamageWindowTime&&(!usesCommon||!f.deleteChildElement||f.triggerCounter!==-1))||
    (nativeMarkerDispelTime&&(f.deleteChildElement||f.triggerParam2<=0||clear!==0||!usesCommon))))return null;
  // TriggerElement.SetChildElement tracks only live, lasting children. An
  // instant SpElement leaves nothing to delete even when this flag is true.
  // Buff.Parse forces isLasting=true; its actual instance is owned separately.
  if(nativeEnemyBreakTime&&(!battleLifetimeReference||f.duration!==-1||f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||
    f.snapshot!==false||f.stateType!==0||f.mutuallyExclusiveId!==0||f.cancelWithTags?.length||f.exitBattleClear!==false||
    !f.deleteChildElement||f.triggerParam2<=0||f.triggerCounter!==-1||f.triggerFrequency!==0||![0,1].includes(f.triggerIntervalTimes)||
    !Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||f.triggerConditionType.rawValue!==0||f.triggerConditionList.length||
    children.some(child=>child.kind!=='enemy-break-listener')))return null;
  if(f.deleteChildElement&&!nativeBuffTime&&!nativeTimedEffect&&!nativeEnemyBreakTime&&(!nativeResourceTime||children.some(child=>child.element.data.fields.isLasting!==false)))return null;
  if(nativeResourceTime||nativeBuffTime?(children.some(child=>child.kind!==(nativeBuffTime?'healing-buff':'sp'))||f.triggerConditionList.length!==0||f.triggerConditionType.rawValue!==0||
    f.triggerCounter!==0||f.triggerIntervalTimes!==1||f.triggerInv!==0||f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||
    f.mutuallyExclusiveId!==0||f.stateType!==0||f.cancelWithTags?.length):
    !nativePropertyTime&&!nativeEnemyBreakTime&&!f.triggerConditionList.length)return null;
  const clock=hpEvent?null:createCnTimeLoopClock({intervalMs:f.triggerParam2,frequency:f.triggerFrequency,timeExeFirstFrame:f.timeExeFirstFrame});
  let elapsed=0,count=0;
  return {timeEvent:!hpEvent,hpEvent,eventType:hpEvent?4:null,children,...(nativeResourceTime?{nativeResourceTime:true}:{}),...(nativeBuffTime?{nativeBuffTime:true}:{}),
    ...(nativeDamageWindowTime?{nativeDamageWindowTime:true}:{}),
     ...(nativeEnemyBreakTime?{nativeEnemyBreakTime:true}:{}),
    ...(nativePropertyTime?{nativePropertyTime:true}:{}),
    ...(nativeMarkerDispelTime?{nativeMarkerDispelTime:true}:{}),
    policy:hpEvent?'source-owner-after-receive-damage-reference':nativeResourceTime?'source-owner-time-loop-sp-reference':nativeBuffTime?'source-owner-time-loop-healing-buff-reference':
      nativeDamageWindowTime?'source-owner-time-loop-damage-listener-reference':
      nativeEnemyBreakTime?'source-owner-time-loop-target-break-reference':
      nativePropertyTime?'source-owner-time-loop-property-reference':nativeMarkerDispelTime?
        'source-owner-time-loop-marker-dispel-reference':'source-owner-time-loop-live-hp-reference',
    update({deltaSeconds,evaluateFormula,hasElement}){
      if(!hpEvent){
        const timing=clock.update({deltaSeconds});
        if(!timing.attempted)return timing;
        count=timing.count;elapsed=timing.elapsedSeconds;
      }
      else count++;
      const checks=[];
      for(const condition of f.triggerConditionList){const c=condition.fields;
        if(c.conditionParam1===1){if(typeof hasElement!=='function')throw new Error('CN timed condition needs the actual target element state');checks.push({passed:hasElement(c.conditionParam2),elementId:c.conditionParam2});}
        else{if(typeof evaluateFormula!=='function')throw new Error('CN timed condition needs live formula operands');
          const evaluation=evaluateFormula(c.conditionParam2,p.formulaParamValues);checks.push({passed:evaluation.value>0,evaluation});}
        const passed=checks.at(-1).passed,mode=f.triggerConditionType.rawValue;
        if(mode===0&&!passed||mode===1&&passed||mode===2&&passed||mode===3&&!passed)break;
      }
      const passed=f.triggerConditionType.rawValue===0?checks.every(c=>c.passed):f.triggerConditionType.rawValue===1?checks.some(c=>c.passed):
        f.triggerConditionType.rawValue===2?checks.every(c=>!c.passed):checks.some(c=>!c.passed);
      return {attempted:true,passed,count,elapsedSeconds:elapsed,checks,
        ...(persistentPropertyTime&&clock.complete()?{finished:true}:{})};
    }};
}

// Runs in the original calculator phase. HP comes from the canonical afterApply
// snapshots; this module neither calculates healing nor owns a second HP pool.
export function createCnActorTimeTriggerRuntime({scenario,listeners=[],binding,actorHpBaselines,effectTimeline,journal,onCommands,requireKnownElementState}){
  if(!listeners.length)return {advanceBefore(){},observeHp(){},finish(){}};
  const clock=binding.nativeLayerState.updateClock,random=createCnElementReferenceRandom(binding.randomSource.seed);
  if(clock?.policy!=='source-unscaled-grid-reference'||clock.sourceSnapshotId!==scenario.sourceSnapshot.id)throw new Error('CN timed actor condition needs the declared original update clock');
  const hp=new Map(),queue=[];
  for(const listener of listeners){const id=listener.command.targetId,actor=scenario.actors.find(actor=>actor.id===id);
    const panel=actor?.cnCultivationAttributes??actor?.cnProtocolAttributes??actor?.cnReferenceAttributes;
    if(!actorHpBaselines[id]){const row=panel?.attributes?.find(row=>row.id===5),maxHp=row?.effectiveValue??row?.baseValue;
      if(!Number.isFinite(maxHp)||maxHp<=0)throw new Error('CN timed HP condition needs an explicit actor HP baseline');
      actorHpBaselines[id]={initialHp:maxHp,maxHp,source:'source-panel-full-health-reference'};
    }
    const b=actorHpBaselines[id];hp.set(id,{actorId:id,currentValue:b.initialHp,maxValue:b.maxHp});
    if(listener.runtime.hpEvent)continue;
    let previous=listener.origin.timeMs;
    for(let timeMs=(Math.floor(previous/clock.stepMs)+1)*clock.stepMs;timeMs<=scenario.time.durationMs&&timeMs<=listener.endMs;timeMs+=clock.stepMs){
      queue.push({listener,timeMs,deltaSeconds:(timeMs-previous)/1000,sourceSequencePath:[Math.floor(timeMs/clock.stepMs),4,scenario.actors.findIndex(a=>a.id===id),0,listener.order]});previous=timeMs;
    }
  }
  queue.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));let cursor=0;
  const active=(id,event)=>resolveActiveEffectsAt(effectTimeline,event.timeMs,{targetKind:'actor',targetId:id,calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath});
  const execute=event=>{const {listener}=event,{origin,runtime}=listener,id=listener.command.targetId;
    if(event.timeMs<origin.timeMs||event.timeMs===origin.timeMs&&compareSourceSequencePaths(origin.sourceSequencePath,event.sourceSequencePath)>=0||
      event.timeMs>listener.endMs||event.timeMs===listener.endMs&&listener.endSourceSequencePath&&
        compareSourceSequencePaths(event.sourceSequencePath,listener.endSourceSequencePath)>=0)return;
    const current=active(id,event);if(!current.some(effect=>effect.effectId===listener.command.effectId))return;
    const state=hp.get(id);
    const evaluate=(programId,parameters)=>{const programs=binding.formulas.filter(p=>p.id===programId);if(programs.length!==1)throw new Error('CN timed formula missing or ambiguous');
      return evaluateCnNativeFormula({program:programs[0],parameters,resolveProperty:item=>{
        if(item.elementType!==1||item.targetType!==1||item.prefix!==1||item.isFilter!==0||item.customInt!==0||![-2,5].includes(item.typeInt))throw new Error('CN timed HP formula operand is not bound');
        return item.typeInt===-2?state.currentValue:state.maxValue;
      }});};
    const result=runtime.update({deltaSeconds:runtime.hpEvent?event.deltaSeconds:cnElementUpdateDelta(clock,event.timeMs,event.deltaSeconds),evaluateFormula:evaluate,hasElement:elementId=>{
      if(typeof requireKnownElementState!=='function')throw new Error('CN timed element condition needs the original unknown-dependency resolver');
      requireKnownElementState({entityId:id,elementId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
      return current.some(effect=>binding.objects.some(o=>o.data.fields.elementConfigId===elementId&&`${o.source.assetPath}|${o.source.localId}`===`${effect.sourceIdentity?.targetAsset??effect.sourceIdentity?.asset}|${effect.sourceIdentity?.targetLocalId??effect.sourceIdentity?.localId}`));
    }});
    if(!result.attempted)return;
    const eventId=`${origin.id}:${runtime.hpEvent?'hp':'time'}:${result.count}`,f=origin.element.data.fields;
    journal.push({id:eventId,kind:runtime.hpEvent?'native-owner-receive-damage-trigger':'native-owner-time-trigger',actorId:origin.actorId,
      targetEntityId:id,actionId:origin.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
      elementId:f.elementConfigId,hp:state.currentValue,maxHp:state.maxValue,...result,
      ...(runtime.hpEvent?{eventType:4,beforeHp:event.beforeHp,causedByHitKey:event.hitKey,causedByActionId:event.actionId}:{} )});
    if(!result.passed)return;
    for(const [index,child]of runtime.children.entries()){
      const element=child.element,fields=element.data.fields,p=fields.formulaParams.fields;
      const injected={...origin,id:`${eventId}:child:${index}`,timeMs:event.timeMs,targetEntityId:id,sourceSequencePath:[...event.sourceSequencePath,index]};
      if(element.source.type==='ConfigTChangePropertyElementParams'){
        const output=compileCnNativeActorPropertyInjection({scenario,event:{...injected,targetRandomSamples:{0:random()}},element,layerCount:1,index:0,
          evaluate,clock,effectTimeline});
        if(output.command)onCommands([output.command]);journal.push({...output.journal,
          acquisitionKind:runtime.hpEvent?'source-after-receive-damage-property':'source-time-loop-property',
          ...(runtime.hpEvent?{causedByHitKey:event.hitKey,causedByActionId:event.actionId}:{} )});
      }else{
        const condition=evaluate(p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:random()});
        const output=compileCnCounterDispels({scenario,events:[{...injected,element,targets:child.targets,build:scenario.build,admitted:admission.admitted,
          passiveSourceId:origin.id}],allowCoverProperties:true,allowPassiveSources:true});
        if(output.unhandled.length)throw new Error('CN timed actor dispel target is not implemented');
        onCommands(output.commands);journal.push({id:injected.id,kind:'native-counter-dispel',actorId:origin.actorId,targetEntityId:id,actionId:origin.actionId,
          timeMs:event.timeMs,sourceSequencePath:injected.sourceSequencePath,elementId:fields.elementConfigId,elementIds:child.targets.map(o=>o.data.fields.elementConfigId),admitted:admission.admitted});
      }
    }
  };
  return {advanceBefore(packet){while(cursor<queue.length&&(queue[cursor].timeMs<packet.timeMs||queue[cursor].timeMs===packet.timeMs&&compareSourceSequencePaths(queue[cursor].sourceSequencePath,packet.sourceSequencePath)<0))execute(queue[cursor++]);},
    observeHp(state,event){
      if(!state||!hp.has(state.actorId))return;
      hp.set(state.actorId,{...state});
      const relevant=listeners.filter(listener=>listener.runtime.hpEvent&&listener.command.targetId===state.actorId);
      if(!relevant.length)return;
      if(!event?.before||event.before.actorId!==state.actorId||!Number.isFinite(event.before.currentValue))
        throw new Error('CN HP trigger requires the canonical pre-change snapshot');
      if(!Number.isFinite(event.timeMs)||!Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||!event.hitKey)
        throw new Error('CN HP trigger requires the actual settled hit and source order');
      // hpEvent is the historic name for this HP-conditioned listener. Its
      // source event is AfterReceiveDamage=4, never OnHpChange=13 or Heal=17.
      // Keep all HP updates above for timers, but dispatch only a real receipt;
      // a fully shielded hit can emit event 4 without changing HP.
      const received=event.afterReceiveDamage;
      if(received==null){if(event.incomingDamage)throw new Error('角色受击事件缺少原生回执');return;}
      if(typeof received.emitted!=='boolean')throw new Error('角色受击事件的准入状态未绑定');
      if(!received.emitted)return;
      if(event.healing||!Number.isFinite(received.battleTimeSeconds)||received.battleTimeSeconds<0||
          !Array.isArray(received.sourceSequencePath)||!received.sourceSequencePath.length||
          !received.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
          compareSourceSequencePaths(received.sourceSequencePath,event.sourceSequencePath)<=0)
        throw new Error('角色受击事件需要治疗隔离、原生时钟与结算后来源顺序');
      for(const listener of relevant)execute({...event,sourceSequencePath:received.sourceSequencePath,listener,beforeHp:event.before.currentValue});
    },
    finish(){while(cursor<queue.length)execute(queue[cursor++]);}};
}
