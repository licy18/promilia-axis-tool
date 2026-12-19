import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {resolveCnPlayerControlAt} from './cnPlayerSwitchState';
import {isCnHeroLeavingOnField} from './cnPlayerSwitchExit';
import {resolveCnElementReferenceLifetime} from './cnElementReferenceLifetime';
import {resolveCnGradeSkillId} from './cnGradeAttributes';
import {resolveCnNativeSkillInfo} from './cnSkillLevels';
import {isCnLive35102511Build} from '../compiler/cnSourceSnapshot';

const liveChiyoFollowups={
  104001502:[10400102,0],104001538:[10400103,0],104001617:[10400103,1],104001543:[10400103,2],
  104001545:[10400103,3],104001546:[10400103,4],104001549:[10400103,5],104001552:[10400104,0],
  104001553:[10400105,0],104001619:[10400105,1],
};

// Current DamageEventTriggerUtility.OnAfterAttack carries the executed element
// tags even when HP does not decrease. This finite owner listener only injects
// empty Buff markers; damage/skill casts retain their separate source paths.
export function resolveCnAfterDamageMarkerProfile(element,objects){
  const f=element?.data?.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==2||f.triggerParam2!==0||
      f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.combineType?.rawValue!==3||
      f.triggerCounter!==-1||f.triggerInv!==0||f.triggerIntervalTimes!==1||f.triggerConditionType?.rawValue!==0||
      !Number.isSafeInteger(f.duration)||f.duration<=0||['zeroEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
      !Array.isArray(f.triggerConditionList)||!f.triggerConditionList.length||f.triggerConditionList.some(condition=>{
        const c=condition.fields;return c.conditionParam1!==8||!Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<0||
          c.conditionParam3!==0||c.conditionParam4!==0||!Array.isArray(c.conditionParamList)||c.conditionParamList.length;
      })||!Array.isArray(f.triggerEffectList)||!f.triggerEffectList.length)return null;
  const children=[];
  for(const effect of f.triggerEffectList){
    const e=effect.fields,ref=e.targetElementUID;
    const matches=objects.filter(object=>!ref?.null&&object.source.assetPath===ref?.assetPath&&object.source.localId===ref?.localId);
    if(e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||matches.length!==1||e.considerInterrupt!==false||
        e.bParam1!==false||e.bParam2!==false||e.bParam3!==false||['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
    const child=matches[0],cf=child.data.fields;
    if(child.source.type!=='ConfigTBuffElementParams'||['injectElementDataList','notDelElementDataList','conditionElements'].some(key=>
        !Array.isArray(cf[key])||cf[key].length))return null;
    children.push(child);
  }
  return {children,tags:f.triggerConditionList.map(condition=>condition.fields.conditionParam2),durationMs:f.duration,
    policy:'source-after-damage-self-marker-reference'};
}

// EventTriggerHandler -> SkillCasterExecutor. This profile admits a finite,
// one-shot owner/source cast, not an independent program or a second engine.
export function resolveCnAfterDamageSkillCastProfile(element){
  const f=element?.data?.fields,e=f?.triggerEffectList?.[0]?.fields;
  const targetConditions=f?.triggerConditionList?.length>0&&f.triggerConditionList.every(condition=>{
    const c=condition.fields;return c?.conditionParam1===10&&Number.isSafeInteger(c.conditionParam2)&&c.conditionParam2>0&&
      c.conditionParam3===0&&c.conditionParam4===0&&Array.isArray(c.conditionParamList)&&!c.conditionParamList.length;
  });
  if(element?.source?.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==2||
      ![0,2].includes(f.triggerTargetType?.rawValue)||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||
      f.triggerCounter!==1||(targetConditions?!Number.isSafeInteger(f.triggerInv)||f.triggerInv<0:f.triggerInv!==0)||f.triggerIntervalTimes!==1||f.triggerConditionType?.rawValue!==0||
      !Array.isArray(f.triggerConditionList)||f.triggerConditionList.length&&!targetConditions||
      ['zeroEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
      targetConditions&&(!Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<0||f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||
        f.executeTargetType?.rawValue!==0||f.snapshot!==false||typeof f.deleteChildElement!=='boolean')||
      f.sustainElement!==0||f.combineType?.rawValue!==3||
      !Number.isSafeInteger(f.duration)||f.duration<=0||!Array.isArray(f.triggerEffectList)||f.triggerEffectList.length!==1||
      e.effectType?.rawValue!==1||![0,2].includes(e.targetType?.rawValue)||!Number.isSafeInteger(e.param1)||e.param1<=0||
      !Number.isSafeInteger(e.param3)||e.param3<0||e.bParam1!==false||e.bParam2!==false||e.bParam3!==false||e.considerInterrupt!==true||
      ['param2','param4','param5','fParam1'].some(key=>e[key]!==0)||!Array.isArray(e.canInterruptSkillSlotTypes)||
      e.canInterruptSkillSlotTypes.some(slot=>slot.enumType!=='ESkillSlotType'||!Number.isSafeInteger(slot.rawValue)))return null;
  return {skillId:e.param1,formIndex:e.param3,durationMs:f.duration,
    interruptSlots:e.canInterruptSkillSlotTypes.map(slot=>slot.rawValue),costHint:e.bParam1,
    ...(targetConditions?{targetElementConditionIds:f.triggerConditionList.map(condition=>condition.fields.conditionParam2)}:{}),
    policy:'source-after-damage-main-skill-cast-reference'};
}

export function resolveCnPetAfterDamageCastProfile(element){
  const f=element?.data.fields,e=f?.triggerEffectList?.[0]?.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==2||f.triggerParam2!==0||
      f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.triggerConditionType?.rawValue!==0||
      f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.snapshot!==false||
      ![1,3].includes(f.combineType?.rawValue)||f.combineType.rawValue===1&&f.combineNumber>0||
      !Number.isSafeInteger(f.duration)||f.duration<=0||!Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||
      !Number.isSafeInteger(f.triggerCounter)||f.triggerCounter< -1||f.triggerIntervalTimes!==1||
      ['zeroEffectList','finishEffectList','cancelWithTags'].some(key=>f[key]?.length!==0)||
      !f.triggerConditionList?.length||f.triggerConditionList.some(({fields:c})=>c.conditionParam1!==5||
        !Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<=0||c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length)||
      f.triggerEffectList.length!==1||e.effectType?.rawValue!==1||e.targetType?.rawValue!==0||e.considerInterrupt||
      e.bParam1||e.bParam2||e.bParam3||!Number.isSafeInteger(e.param1)||e.param1<=0||!Number.isSafeInteger(e.param3)||e.param3<0||
      ['param2','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
  return {skillId:e.param1,requestedIndex:e.param3,conditionSkillIds:f.triggerConditionList.map(({fields:c})=>c.conditionParam2),
    policy:'source-pet-settled-damage-skill-trigger'};
}

// TriggerElement.Execute synchronously evaluates Zero after base.Execute.
// None (1000) has no event callback; duration never delays this request.
function resolveCnZeroSource(element,{allowInstant=false}={}){
  const f=element?.data?.fields,e=f?.zeroEffectList?.[0]?.fields;
  if(element?.source?.type!=='ConfigTTriggerElementParams'||![0,1,2].includes(f.triggerType?.rawValue)||f.triggerParam1!==1000||f.triggerParam2!==0||
      f.timeExeFirstFrame!==false||f.triggerTargetType?.rawValue!==0||![0,2].includes(f.zeroTriggerTargetType?.rawValue)||
      f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.zeroTriggerTargetParam1!==0||f.zeroTriggerTargetParam2!==0||
      ![0,1].includes(f.zeroTriggerConditionType?.rawValue)||![0,1].includes(f.triggerCounter)||f.triggerInv!==0||f.triggerIntervalTimes!==1||
      ![1,3].includes(f.combineType?.rawValue)||f.clearType?.rawValue!==0||f.snapshot!==false||f.executeTargetType?.rawValue!==0||f.sustainElement!==0||
      !Number.isSafeInteger(f.duration)||f.duration<(allowInstant?0:1)||
      ['triggerConditionList','finishTriggerConditionList','triggerEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
      !Array.isArray(f.zeroTriggerConditionList)||f.zeroTriggerConditionList.some(condition=>{
        const c=condition.fields;return c?.conditionParam1!==1||!Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<=0||
          c.conditionParam3!==0||c.conditionParam4!==0||!Array.isArray(c.conditionParamList)||c.conditionParamList.length;
      })||
      !Array.isArray(f.zeroEffectList)||f.zeroEffectList.length!==1||
      e.considerInterrupt!==false||e.bParam1!==false||e.bParam2!==false||e.bParam3!==false)return null;
  return {f,e,conditionElementIds:f.zeroTriggerConditionList.map(condition=>condition.fields.conditionParam2)};
}
export function resolveCnImmediateSkillCastProfile(element){
  const zero=resolveCnZeroSource(element);if(!zero)return null;const {f,e,conditionElementIds}=zero;
  if(![1,2].includes(f.triggerType.rawValue)||f.zeroTriggerConditionType.rawValue!==0||e.effectType?.rawValue!==1||![0,2].includes(e.targetType?.rawValue)||
      !Number.isSafeInteger(e.param1)||e.param1<=0||!Number.isSafeInteger(e.param3)||e.param3<0||
      ['param2','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
  return {skillId:e.param1,formIndex:e.param3,durationMs:f.duration,considerInterrupt:false,costHint:e.bParam1,
    conditionElementIds,
    triggerPhase:'zero',policy:'source-zero-execute-main-skill-cast-reference'};
}

// TimeTriggerHandler.UpdateTimerEvent frees a zero-delay timer after its first
// positive update even when the ordinary HasElementId condition is false.
export function resolveCnTimedSkillCastProfile(element){
  const f=element?.data.fields,e=f?.triggerEffectList?.[0]?.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==0||f.triggerParam1!==0||f.triggerParam2!==0||
    f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.triggerConditionType?.rawValue!==0||
    ![1,3].includes(f.combineType?.rawValue)||f.clearType?.rawValue!==0||f.snapshot!==false||f.executeTargetType?.rawValue!==0||f.sustainElement!==0||
    f.deleteChildElement!==false||!Number.isSafeInteger(f.duration)||f.duration<=0||
    ['zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
    !Array.isArray(f.triggerConditionList)||f.triggerConditionList.some(condition=>{const c=condition.fields;
      return c.conditionParam1!==1||!Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<=0||c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length;})||
    f.triggerEffectList?.length!==1||e.effectType?.rawValue!==1||e.targetType?.rawValue!==0||
    !Number.isSafeInteger(e.param1)||e.param1<=0||!Number.isSafeInteger(e.param3)||e.param3<0||
    e.considerInterrupt!==false||e.bParam1!==false||e.bParam2!==false||e.bParam3!==false||
    ['param2','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
  return {skillId:e.param1,formIndex:e.param3,durationMs:f.duration,considerInterrupt:false,costHint:e.bParam1,
    conditionElementIds:f.triggerConditionList.map(condition=>condition.fields.conditionParam2),
    triggerPhase:'time',policy:'source-time-once-main-skill-cast-reference'};
}

export function resolveCnZeroElementInjectionProfile({element,objects,targetReference=false}){
  const zero=resolveCnZeroSource(element,{allowInstant:targetReference});
  if(!zero)return null;
  const {f,e,conditionElementIds}=zero,ref=e.targetElementUID;
  if(f.triggerType.rawValue!==(targetReference?2:0)||f.zeroTriggerTargetType.rawValue!==0||f.combineType.rawValue!==3||f.deleteChildElement!==false||
      e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
  const children=objects.filter(child=>!ref?.null&&child.source.assetPath===ref?.assetPath&&child.source.localId===ref?.localId);
  const supportedType=targetReference?'ConfigTChangePropertyElementParams':'ConfigTSwitchSkillIndexElementParams';
  if(children.length!==1||children[0].source.type!==supportedType||targetReference&&conditionElementIds.length)return null;
  return {zeroElement:true,eventType:null,element:children[0],conditionMode:f.zeroTriggerConditionType.rawValue,
    conditionElementIds,policy:'source-zero-execute-element-reference'};
}
// A finite owner event listener casts on the actual element event, not after
// triggerParam2 milliseconds. EventTriggerHandler does not use that operand.
export function resolveCnOwnerEventSkillCastProfile(element,sourceBuild){
  const f=element?.data.fields,e=f?.triggerEffectList?.[0]?.fields;
  const chiyoForm=liveChiyoFollowups[f?.elementConfigId];
  const chiyoCast=isCnLive35102511Build(sourceBuild)&&chiyoForm&&element.source.assetPath.endsWith(`/ast_${f.elementConfigId}.asset`)&&
    element.source.localId==='0'&&f.triggerParam1===10&&f.triggerParam2===20000&&f.triggerFrequency===1&&f.deleteChildElement===true&&
    f.triggerConditionType?.rawValue===0&&f.triggerConditionList?.length===1&&
    f.triggerConditionList[0].fields.conditionParam2===104001491&&e?.param1===chiyoForm[0]&&e.param3===chiyoForm[1];
  const chiyoBeforeAcquire=isCnLive35102511Build(sourceBuild)&&f?.elementConfigId===104001620&&
    element.source.assetPath.endsWith('/ast_104001620.asset')&&element.source.localId==='0'&&
    f.triggerParam1===9&&f.triggerParam2===20000&&f.duration===-1&&f.triggerCounter===999&&
    f.triggerConditionType?.rawValue===0&&f.triggerConditionList?.length===1&&
    f.triggerConditionList[0].fields.conditionParam2===400093999&&e?.param1===10400147&&e.param3===3;
  const rubyConsumeTargets={103002459:10300203,103002461:10300201};
  const rubyConsumeTarget=rubyConsumeTargets[f?.elementConfigId];
  const rubyConsume=rubyConsumeTarget!=null&&element.source.assetPath.endsWith(`/ast_${f.elementConfigId}.asset`)&&
    String(element.source.localId)==='0'&&f.triggerParam1===10&&f.triggerFrequency===0&&f.deleteChildElement===true&&
    f.triggerConditionType?.rawValue===0&&f.triggerConditionList?.length===1&&
    f.triggerConditionList[0].fields.conditionParam2===103002460&&e?.param1===rubyConsumeTarget;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||!chiyoBeforeAcquire&&![10,12].includes(f.triggerParam1)||
      !Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<0||f.triggerTargetType?.rawValue!==(chiyoCast||chiyoBeforeAcquire?2:0)||
    f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||![1,3].includes(f.combineType?.rawValue)||
    f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.snapshot!==false||
      f.sustainElement!==0||!rubyConsume&&!chiyoCast&&(f.deleteChildElement!==false||f.triggerFrequency!==1)||
    !chiyoBeforeAcquire&&(!Number.isSafeInteger(f.duration)||f.duration<=0||f.triggerCounter!==1)||f.triggerIntervalTimes!==1||f.triggerInv!==0||
    ![0,2].includes(f.triggerConditionType?.rawValue)||!Array.isArray(f.triggerConditionList)||f.triggerConditionList.some(condition=>{
      const c=condition.fields;return c.conditionParam1!==(rubyConsume||chiyoCast||chiyoBeforeAcquire?13:7)||!Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<=0||
        c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length;})||
    ['zeroEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
    f.triggerEffectList?.length!==1||e.effectType?.rawValue!==1||e.targetType?.rawValue!==(chiyoCast?2:0)||e.targetElementUID?.null!==true||
    e.considerInterrupt!==false||e.bParam1!==false||e.bParam2!==false||e.bParam3!==false||
    !Number.isSafeInteger(e.param1)||e.param1<=0||!Number.isSafeInteger(e.param3)||e.param3<0||
    ['param2','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
  return {eventType:f.triggerParam1,conditionMode:f.triggerConditionType.rawValue,
    conditionElementIds:f.triggerConditionList.map(condition=>condition.fields.conditionParam2),
    ...(rubyConsume||chiyoCast||chiyoBeforeAcquire?{matchEventElement:true}:{}),
    skillId:e.param1,formIndex:e.param3,durationMs:f.duration,considerInterrupt:false,costHint:e.bParam1,
    triggerPhase:'event',policy:'source-owner-element-event-main-skill-cast-reference'};
}
export const supportsCnTriggeredSkillCast=(element,sourceBuild)=>resolveCnAfterDamageSkillCastProfile(element)!=null||
  resolveCnImmediateSkillCastProfile(element)!=null||resolveCnTimedSkillCastProfile(element)!=null||resolveCnOwnerEventSkillCastProfile(element,sourceBuild)!=null;

export function resolveCnNativeActionSlot(action){
  const hero=action.actor.source?.character;
  if(!hero||hero.id!==action.actor.characterId)throw new Error('触发技能缺少当前角色技能槽来源');
  if(action.skillId===resolveCnGradeSkillId(action.actor,hero.attackSkill))return 1;
  const slots=String(hero.skillList??'').split('|').filter(Boolean).map(value=>value.split('#').map(Number));
  return slots.find(([,id])=>resolveCnGradeSkillId(action.actor,id)===action.skillId)?.[0]??0;
}

export function resolveCnDamageSkillReference({packet,action,actor,skillTagsByControlId,skillLogicRows,skillBindings}){
  const skillId=packet?.sourceIdentity?.skillId??action?.source?.controlId,
    info=resolveCnNativeSkillInfo({skillId,skillTagsByControlId,skillLogicRows});
  // Item skill identity is independent of its owner's Hero slots.
  const instanceId=packet?.sourceIdentity?.summonedItemInstanceId,item=skillBindings?.instanceOwnedById?.[instanceId];
  if(info.hasSkillInfo&&instanceId&&item?.actorId===actor.id&&Array.isArray(item.skillSlots)){
    const skillSlot=item.skillSlots.find(([,id])=>id===skillId)?.[0]??0;
    return {...info,skillSlot,slotPolicy:'source-native-item-damage-skill-slot-reference'};
  }
  const actorSkill=info.hasSkillInfo&&!instanceId;
  const actionSlot=action?.source?.controlId===skillId&&Number.isSafeInteger(action?.sourceSlot)?action.sourceSlot:null;
  const skillSlot=actorSkill?(actionSlot??resolveCnNativeActionSlot({actor,skillId})):0;
  return {...info,skillSlot,slotPolicy:actorSkill?'source-native-damage-skill-slot-reference':'source-damage-without-hero-slot-reference'};
}

export function compileCnAfterDamageSkillCasts({scenario,contract,listeners=[],immediate=[],packets,lifecycles=[],playerSwitchExits,readTargetElement,onTargetCondition}){
  // Input continuations share semantic grouping, but are validated by their
  // native input/Charging routes rather than an element's damage listener.
  const elementDerivations=(scenario.cnTriggeredSkillDerivations??[]).filter(d=>!['charging','input-press'].includes(d.triggerPhase));
  if(!listeners.length&&!immediate.length){
    if(elementDerivations.length)throw new Error('自动追击丢失来源监听');
    return [];
  }
  const binding=contract.automaticSkillCasts;
  if(!['source-after-damage-main-skill-cast-reference','source-triggered-main-skill-cast-reference'].includes(binding?.policy)||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id)
    throw new Error('命中触发技能需要当前来源主技能切换合同');
  const sourceExits=playerSwitchExits?.policy==='source-hero-main-owned-leave-skill-reference'?playerSwitchExits.exits:undefined;
  const fired=new Set(),requests=[];
  const events=packets.filter(packet=>packet.damage&&packet.sourceDamageEventsEnabled!==false&&
      !(packet.sourceIdentity?.summonedItemInstanceId&&packet.sourceIdentity.nativePetCastId))
    .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  const occurrences=[];
  for(const packet of events)for(const listener of listeners){
    if(fired.has(listener.id)||packet.actorId!==listener.actorId||packet.timeMs<listener.timeMs||
        packet.timeMs===listener.timeMs&&compareSourceSequencePaths(packet.sourceSequencePath,listener.sourceSequencePath)<=0)continue;
    const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:listener.timeMs,totalMs:listener.profile.durationMs,
      clock:contract.actionLayerBindings.nativeLayerState.updateClock});
    if(packet.timeMs>=listener.timeMs+lifetime.durationMs)continue;
    if(listener.profile.targetElementConditionIds?.length){
      if(typeof readTargetElement!=='function')throw new Error('伤后追击条件需要实际目标元素状态');
      const sourceSequencePath=[...packet.sourceSequencePath,1],checks=[];
      for(const elementId of listener.profile.targetElementConditionIds){
        const count=readTargetElement({packet,elementId,sourceSequencePath});
        if(!Number.isSafeInteger(count)||count<0)throw new Error('伤后追击目标元素状态未解析');
        checks.push({elementId,count});if(count===0)break;
      }
      const passed=checks.every(check=>check.count>0);
      onTargetCondition?.({listener,packet,sourceSequencePath,checks,passed});
      if(!passed)continue;
    }
    fired.add(listener.id);occurrences.push({packet,listener,lifetime});
  }
  for(const listener of immediate){
    if(!['zero','time','event'].includes(listener.profile.triggerPhase))throw new Error('即时派生缺少真实Zero、Time或元素事件来源');
    occurrences.push({listener,packet:{actorId:listener.actorId,timeMs:listener.timeMs,sourceSequencePath:listener.sourceSequencePath},
      lifetime:resolveCnElementReferenceLifetime({scenario,timeMs:listener.timerAcquiredAtMs??listener.elementAcquiredAtMs??listener.timeMs,totalMs:listener.profile.durationMs,
        clock:contract.actionLayerBindings.nativeLayerState.updateClock})});
  }
  occurrences.sort((a,b)=>a.packet.timeMs-b.packet.timeMs||compareSourceSequencePaths(a.packet.sourceSequencePath,b.packet.sourceSequencePath));
  for(const {packet,listener,lifetime}of occurrences){
    const zero=['zero','time','event'].includes(listener.profile.triggerPhase);
    const previous=scenario.actions.filter(action=>action.actorId===listener.actorId&&action.startMs<=packet.timeMs&&
      !scenario.cnTriggeredSkillDerivations?.some(d=>d.actionId===action.id&&d.timeMs===packet.timeMs&&
        (zero?d.causedByOwnEventId===listener.id:d.causedByHitKey===packet.hitKey)))
      .at(-1);
    const life=lifecycles.find(life=>life.actionId===previous?.id);
    const busy=previous&&packet.timeMs<=(life?.stoppedAtMs??previous.endMs);
    const slot=busy?resolveCnNativeActionSlot(previous):-1;
    const control=contract.teamSwitchState?resolveCnPlayerControlAt(contract.teamSwitchState.state,packet.timeMs,packet.sourceSequencePath):null;
    let backgroundBlocked=false;
    // StartSkill checks the formation visibility flag. Control already belongs
    // to the next hero while the outgoing hero's exit graph still keeps it on field.
    if(control&&control.actorId!==listener.actorId&&
        !isCnHeroLeavingOnField({exits:sourceExits,actorId:listener.actorId,timeMs:packet.timeMs})){
      const actor=scenario.actors.find(actor=>actor.id===listener.actorId),hero=actor.source.character;
      const isLeave=String(hero.skillList).split('|').map(token=>token.split('#').map(Number)).some(([slot,id])=>slot===201&&resolveCnGradeSkillId(actor,id)===listener.profile.skillId);
      const target=contract.nativeSkillBindings.catalog.skills.find(skill=>skill.skillId===listener.profile.skillId);
      const passive=contract.automaticActionBridges?.cooldownSources?.logicRows.some(row=>row.skillId===target?.levels[0]?.controlId&&row.skillLogicType===6);
      backgroundBlocked=!isLeave&&!passive;
    }
    const admitted=!backgroundBlocked&&(slot===-1||listener.profile.considerInterrupt===false||listener.profile.interruptSlots.includes(slot));
    const derivation=scenario.cnTriggeredSkillDerivations?.find(d=>d.listenerId===listener.id&&
      (zero?d.causedByOwnEventId===listener.id:d.causedByHitKey===packet.hitKey));
    const request={id:zero?`${listener.id}:${listener.profile.triggerPhase}:0`:`${listener.id}:after-damage:${packet.hitKey}`,listenerId:listener.id,listenerActionId:listener.actionId,
      actorId:listener.actorId,sourceActionId:previous?.id,...(zero?{causedByOwnEventId:listener.id}:{causedByHitKey:packet.hitKey}),timeMs:packet.timeMs,
      sourceSequencePath:[...packet.sourceSequencePath,zero?0:1],elementId:listener.element.data.fields.elementConfigId,
      ...(listener.profile.triggerPhase==='event'?{sourceEventId:listener.causedBySourceEventId,triggeringElementId:listener.triggeringElementId}:{}),
      ...listener.profile,currentSlot:slot,castAdmitted:admitted,
      ...(zero?{costHint:slot===-1?true:listener.profile.costHint,castCommand:slot===-1?'SkillStart':'SkillStop',lockSkillCast:slot!==-1}:{}),
      executionStatus:backgroundBlocked?'rejected-background-owner':admitted?(derivation?'expanded-action':'pending-main-skill-cast'):'rejected-current-slot',
      ...(derivation?{actionId:derivation.actionId}:{}),lifetime:lifetime.reference};
    if(derivation&&(derivation.skillId!==request.skillId||derivation.formIndex!==request.formIndex||derivation.timeMs!==request.timeMs||
        derivation.sourceActionId!==request.sourceActionId||!admitted))throw new Error('命中触发技能派生与实际命中/技能槽不符');
    requests.push(request);
  }
  for(const d of elementDerivations)if(!requests.some(request=>request.actionId===d.actionId))
    throw new Error('自动追击没有被其来源监听和真实命中重新验证');
  return requests;
}
