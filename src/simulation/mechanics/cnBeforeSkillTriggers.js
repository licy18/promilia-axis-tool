import {qFromInt,qFromFloat,qDiv} from './verifiedCombatFormulaRuntime';
import {CN_OWNER_DAMAGE_BATTLE_CLEAR_POLICY,CN_PET_BATTLE_CLEAR_POLICY,CN_SKILL_BATTLE_CLEAR_POLICY,CN_SWITCH_BATTLE_CLEAR_POLICY,CN_TARGET_BATTLE_CLEAR_POLICY,supportsCnNativeActorPropertySource} from './cnActorPropertyEffects';
import {resolveCnCommonStackSource,resolveCnSelfStackOperandId} from '../../domain/cnCommonMarks';
import {supportsCnOwnCooldownSource,supportsCnOwnSpSource} from './cnSpRecovery';
import {supportsCnSingleCoverDispel,supportsCnOwnHealingSource} from './cnLayerInjections';
import {resolveCnOwnerEventSkillCastProfile} from './cnTriggeredSkillCasts';
import {supportsCnNativeOverlyingTeamShield} from './cnActorHpReactions';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';

// Actor and equipment callbacks share the executed main-player stop receipt.
// An observation cutoff, a last hit, or a UI duration is not StopSkill.
export function resolveCnActorAfterSkillEvents({scenario,lifecycles=[],objects=[]}){
  return lifecycles.filter(life=>life.playerStopApplied).map(life=>{
    if(!Number.isSafeInteger(life.stoppedAtMs)||!Array.isArray(life.stopSourceSequencePath))
      throw new Error('角色AfterSkill需要实际停止时点与来源顺序');
    const action=scenario.actions.find(action=>action.id===life.actionId),actor=scenario.actors.find(actor=>actor.id===life.actorId);
    const input=[...(scenario.cnPostCounterInputDerivations??[]),...(scenario.cnBridgeDerivations??[])]
      .find(input=>input.actionId===life.actionId);
    const hero=actor?.source?.character;
    const grade=actor?.cnCultivationAttributes?.gradeAttributes??actor?.cnGradeAttributes;
    const baseSkillId=grade?.skillReplacements?.find(pair=>pair.targetSkillId===life.skillId)?.sourceSkillId??life.skillId;
    const heroSlot=hero?[[1,hero.attackSkill],...String(hero.skillList).split('|').filter(Boolean).map(token=>token.split('#').map(Number))]
      .find(([,skillId])=>skillId===baseSkillId)?.[0]:undefined;
    let skillSlot=action?.sourceSlot??input?.sourceSlot??([1,2,3,4].includes(input?.inputType)?input.inputType:heroSlot);
    if(skillSlot==null&&hero&&actor&&hero.id===actor.characterId&&input?.targetSkillId===life.skillId&&
        input.source?.type==='ConfigEventBridgeBehaviorData'){
      // Preserve GetSlotBySkillID's real zero for configured continuations;
      // dynamically installed skill slots still require their own evidence.
      const mayReplaceSlot=objects.some(object=>object.source.type==='ConfigTSwitchSkillIndexElementParams'&&
        object.data.fields.switchOriginalSkill&&[life.skillId,baseSkillId].includes(object.data.fields.skillID));
      if(!mayReplaceSlot)skillSlot=0;
    }
    return {kind:'source-actor-after-skill',id:`${life.actionId}:native-after-skill`,actorId:life.actorId,actionId:life.actionId,
      eventEntityId:life.actorId,skillId:life.skillId,eventType:6,timeMs:life.stoppedAtMs,
      ...(Number.isSafeInteger(life.controlId)?{skillControlId:life.controlId}:{}),
      ...(Number.isSafeInteger(skillSlot)?{skillSlot}:{}),sourceSequencePath:life.stopSourceSequencePath,termination:life.termination};
  });
}

// Source graphs can register several listeners on one owner. Their markers
// still live in the native element ledger and use the same event controller.
function createCnOwnerMarkerTrigger({element,objects,skillLogicRows,formulas,program,sourceExitPropertyReference}){
  const f=element.data.fields,p=f.formulaParams?.fields,eventType=f.triggerParam1;
  if(element.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||![5,6,10].includes(eventType)||
      f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.combineType?.rawValue!==3||
      f.duration!==-1||f.triggerCounter!==-1||!Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||
      !Number.isSafeInteger(f.triggerIntervalTimes)||f.triggerIntervalTimes<0||f.triggerConditionType?.rawValue!==0||
      f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.snapshot!==false||
      f.stateType!==0||f.mutuallyExclusiveId!==0||
      ['zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList','cancelWithTags'].some(k=>!Array.isArray(f[k])||f[k].length)||
      p?.function_1!==1||p.formulaParamValues[6]!==10000||!Array.isArray(f.triggerConditionList)||!Array.isArray(f.triggerEffectList))return null;
  const key=ref=>`${ref.assetPath}|${ref.localId}`;
  const read=ref=>ref&&!ref.null?objects.find(o=>key(o.source)===key(ref)):null;
  const markerKeys=new Set(program.markerSources.map(key)),markers=program.markerSources.map(read);
  if(markers.some(m=>!m))return null;
  const conditions=f.triggerConditionList.map(c=>c.fields);
  if(conditions.some(c=>!Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<=0||
      c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length))return null;
  const effects=[];
  for(const entry of f.triggerEffectList){
    const e=entry.fields,child=read(e.targetElementUID);
    if(!child||e.effectType?.rawValue!==0||![0,15].includes(e.targetType?.rawValue)||
        e.considerInterrupt||e.bParam1||e.bParam2||e.bParam3||['param1','param2','param3','param4','param5','fParam1'].some(k=>e[k]!==0))return null;
    effects.push({element:child,effectTargetType:e.targetType.rawValue});
  }
  const knownMarker=(e,combine,owned=false)=>{
    const o=e?.element,c=o?.data.fields,cp=c?.formulaParams?.fields;
    const children=c?.injectElementDataList??[];
    return e?.effectTargetType===0&&o?.source.type==='ConfigTBuffElementParams'&&markerKeys.has(key(o.source))&&
      c.combineType?.rawValue===combine&&c.time===-1&&c.frequency===0&&c.stateType===0&&c.mutuallyExclusiveId===0&&
      c.snapshot===false&&c.pauseWhenExecutorLeave===false&&c.clearType?.rawValue===0&&c.inheritType?.rawValue===0&&c.executeTargetType?.rawValue===0&&
      (owned?children.length>0&&children.every(ref=>{
        const child=read(ref),fields=child?.data.fields;
        return supportsCnNativeActorPropertySource(child)&&fields.time===-1&&fields.combineType?.rawValue===4&&fields.combineNumber===1;
      }):children.length===0)&&
      ['notDelElementDataList','conditionElements','elementEffectsList','cancelWithTags','types'].every(k=>!c[k]?.length)&&
      cp?.function_1===1&&cp.formulaParamValues[6]===10000&&(combine!==4||Number.isSafeInteger(c.combineNumber)&&c.combineNumber>0);
  };
  const property=(e,target,sourceExit=false)=>e?.effectTargetType===target&&supportsCnNativeActorPropertySource(e.element,1,null,sourceExit)&&
    e.element.data.fields.combineType?.rawValue===3&&e.element.data.fields.time>0&&e.element.data.fields.snapshot===false&&
    e.element.data.fields.inheritType?.rawValue===0&&!e.element.data.fields.defaultConditions?.length&&
    !e.element.data.fields.changePeopertyConditionArrayDatas?.length&&
    e.element.data.fields.formulaParams.fields.function_1===1&&e.element.data.fields.formulaParams.fields.formulaParamValues[6]===10000;
  const dispel=(e,layerType)=>{
    const o=e?.element,c=o?.data.fields,cp=c?.formulaParams?.fields;
    if(e?.effectTargetType!==0||o?.source.type!=='ConfigTImmuneElementParams'||c.immuneLayerType?.rawValue!==layerType||
        c.elementImmuneType?.rawValue!==1||c.immuneType?.rawValue!==1||c.immuneCampType?.rawValue!==0||c.destroySelf!==-1||
        c.executeTargetType?.rawValue!==0||c.snapshot!==false||cp?.function_1!==1||cp.formulaParamValues[6]!==10000||
        !c.elementDataList?.length||c.elementDataList.some(ref=>ref.null||!markerKeys.has(key(ref))))return null;
    const targets=c.elementDataList.map(read);
    return layerType===0&&!supportsCnSingleCoverDispel(o,targets)?null:targets;
  };
  const hasTag=(event,tag)=>skillLogicRows.some(r=>r.skillId===(event.skillControlId??event.skillId)&&String(r.skillTag).split('|').map(Number).includes(tag));
  const holderReceipt=event=>event.nativeElementGet?.holderKind==='hero'&&event.nativeElementGet.id===event.id;
  const matchingFormula=id=>{const rows=formulas.filter(r=>r.id===id);return rows.length===1?rows[0].formula:null;};
  let phase,matches,markerElementTags,ownerLayerConditions;
  const tag=conditions.length===1&&conditions[0].conditionParam1===11?conditions[0].conditionParam2:null;
  if(eventType===6&&tag&&effects.length===1&&knownMarker(effects[0],3)){
    phase='after-skill-marker';matches=event=>event.eventEntityId===event.actorId&&hasTag(event,tag);
  }else if(eventType===10&&conditions.filter(c=>c.conditionParam1===14&&c.conditionParam2===2).length===1&&
      conditions.every(c=>c.conditionParam1===8||c.conditionParam1===14&&c.conditionParam2===2)&&conditions.some(c=>c.conditionParam1===8)&&
      effects.length===1&&knownMarker(effects[0],4)){
    markerElementTags=conditions.filter(c=>c.conditionParam1===8).map(c=>c.conditionParam2);
    phase='after-get-stack';matches=event=>holderReceipt(event)&&event.nativeElementGet.holderAlive===true&&
      event.nativeElementGet.holderInField===true&&markerElementTags.every(tag=>event.nativeElementGet.elementTypes.includes(tag));
  }else if(program.timerSource&&eventType===10&&conditions.length===2&&conditions.some(c=>c.conditionParam1===13)&&
      conditions.some(c=>c.conditionParam1===10000)&&effects.length===1&&knownMarker(effects[0],3,true)){
    const elementId=conditions.find(c=>c.conditionParam1===13).conditionParam2;
    const layer=bindCnOwnerLayerCondition(conditions.find(c=>c.conditionParam1===10000),objects,formulas,p.formulaParamValues);
    if(!layer?.element||layer.elementId!==elementId)return null;
    ownerLayerConditions=new Map([[layer.formulaId,layer]]);
    phase='after-get-owned-property';matches=event=>holderReceipt(event)&&event.nativeElementGet.elementId===elementId&&
      event.evaluateOwnerLayerCondition(layer,p.formulaParamValues);
  }else if(eventType===5&&tag&&effects.length===2&&property(effects[0],15)){
    const targets=dispel(effects[1],1),cp=effects[0].element.data.fields.formulaParams.fields;
    const formula=matchingFormula(cp.function_2),[count,coefficient,multiply]=formula??[];
    if(targets?.length!==1||targets[0].data.fields.combineType?.rawValue!==4||formula?.length!==3||
        count.elementType!==1||count.targetType!==1||count.typeInt!==-1||count.customInt>=0||count.prefix!==1||count.isFilter!==0||
        cp.formulaParamValues[-count.customInt]!==targets[0].data.fields.elementConfigId||
        coefficient.elementType!==3||coefficient.typeInt!==0||coefficient.prefix!==1||multiply.elementType!==2||multiply.typeInt!==8)return null;
    phase='before-skill-consume-stack';matches=event=>hasTag(event,tag);
  }else if(eventType===10&&conditions.length&&conditions.every(c=>c.conditionParam1===7)&&effects.length===2&&
      property(effects[1],0,sourceExitPropertyReference)){
    const targets=dispel(effects[0],0),ids=new Set(conditions.map(c=>c.conditionParam2));
    const formula=matchingFormula(effects[1].element.data.fields.formulaParams.fields.function_2);
    if(!targets||ids.size!==conditions.length||targets.length!==ids.size||
        targets.some(t=>!ids.has(t.data.fields.elementConfigId))||!formula||formula.some(item=>item.elementType===1))return null;
    phase='after-get-consume-markers';matches=event=>holderReceipt(event)&&conditions.every(c=>event.hasSelfElement(c.conditionParam2));
  }else return null;
  return {...createCnEventTriggerController({f,eventType,matches,effects}),eventType,markerPhase:phase,markerElementTags,
    ...(ownerLayerConditions?{ownerLayerConditions}:{}),
    children:effects.map(e=>e.element),effectTargets:effects.map(e=>e.effectTargetType),policy:'source-owner-marker-consumption-reference'};
}

function createCnOwnerDamageChainTrigger({element,objects,skillLogicRows,formulas,program,sourceBuild}){
  const f=element.data.fields,p=f.formulaParams?.fields,eventType=f.triggerParam1;
  const breakChain=program.dealBreak===true,markWindow=program.markWindow===true,registrationTarget=f.triggerTargetType?.rawValue;
  const finite=eventType===1||markWindow&&eventType===5;
  if(element.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||
      !(breakChain?[5,54]:markWindow?[5,10]:[1,2,5]).includes(eventType)||
      (registrationTarget!==0&&!(breakChain&&eventType===54&&registrationTarget===9))||
      f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.combineType?.rawValue!==3||
      (finite?!(f.duration>0):f.duration!==-1)||f.triggerCounter!==-1||
      !(breakChain?[0,1]:[1]).includes(f.triggerIntervalTimes)||
      !Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||
      f.executeTargetType?.rawValue!==0||f.snapshot!==false||f.stateType!==0||f.mutuallyExclusiveId!==0||
      ['zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList','cancelWithTags'].some(k=>!Array.isArray(f[k])||f[k].length)||
      p?.function_1!==1||p.formulaParamValues[6]!==10000||!Array.isArray(f.triggerConditionList)||!Array.isArray(f.triggerEffectList))return null;
  const read=ref=>!ref?.null?objects.find(o=>o.source.assetPath===ref?.assetPath&&o.source.localId===ref?.localId):null;
  const conditions=f.triggerConditionList.map(c=>c.fields);
  if(conditions.some(c=>!Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<=0||
      c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length))return null;
  const effects=[];
  for(const entry of f.triggerEffectList){
    const e=entry.fields,child=read(e.targetElementUID);
    if(!child||e.effectType?.rawValue!==0||![0,15].includes(e.targetType?.rawValue)||
        e.considerInterrupt||e.bParam1||e.bParam2||e.bParam3||['param1','param2','param3','param4','param5','fParam1'].some(k=>e[k]!==0))return null;
    effects.push({element:child,effectTargetType:e.targetType.rawValue});
  }
  const property=(e,target,combine)=>{
    const c=e?.element.data.fields,cp=c?.formulaParams?.fields;
    return e?.effectTargetType===target&&supportsCnNativeActorPropertySource(e.element)&&c.combineType?.rawValue===combine&&
      c.time>0&&c.snapshot===false&&c.inheritType?.rawValue===0&&!c.defaultConditions?.length&&!c.changePeopertyConditionArrayDatas?.length&&
      cp?.function_1===1&&cp.formulaParamValues[6]===10000&&[3,5].includes(cp.function_2);
  };
  const hasTag=(event,tag)=>Array.isArray(event.skillTags)?event.skillTags.includes(tag):
    skillLogicRows.some(r=>r.skillId===(event.skillControlId??event.skillId)&&String(r.skillTag).split('|').map(Number).includes(tag));
  const mode=f.triggerConditionType.rawValue,tag=conditions.find(c=>c.conditionParam1===11)?.conditionParam2;
  let phase,matches,damageTags,targetElementIds,damageSkillTag;
  if(markWindow&&eventType===10&&mode===1&&f.deleteChildElement&&conditions.length>0&&conditions.every(c=>c.conditionParam1===13)&&
      effects.length===1&&effects[0].effectTargetType===0&&effects[0].element.source.type==='ConfigTTriggerElementParams'&&
      effects[0].element.data.fields.triggerParam1===5&&program.listenerSources.some(ref=>
        ref.assetPath===effects[0].element.source.assetPath&&ref.localId===effects[0].element.source.localId)){
    const markIds=new Set(conditions.map(c=>c.conditionParam2));
    phase='after-get-open-window';matches=event=>event.nativeElementGet?.holderKind==='hero'&&markIds.has(event.nativeElementGet.elementId);
  }else if(markWindow&&eventType===5&&mode===1&&!f.deleteChildElement&&conditions.length===2&&tag&&
      conditions.some(c=>c.conditionParam1===6)&&effects.length===1&&property(effects[0],15,3)){
    const slot=conditions.find(c=>c.conditionParam1===6).conditionParam2;
    phase='before-skill-window';matches=event=>event.skillSlot===slot||hasTag(event,tag);
  }else if(breakChain&&eventType===54&&mode===0&&conditions.length===0&&effects.length===1&&property(effects[0],15,3)){
    phase='deal-break';matches=event=>event.nativeDealBreak?.policy==='source-settled-deal-break-reference';
  }else if(breakChain&&eventType===5&&mode===0&&conditions.length===1&&conditions[0].conditionParam1===6&&
      effects.length===1&&effects[0].effectTargetType===0&&effects[0].element.source.type==='ConfigTTriggerElementParams'&&
      effects[0].element.data.fields.triggerParam1===54&&effects[0].element.data.fields.triggerTargetType?.rawValue===9&&
      program.listenerSources.some(ref=>ref.assetPath===effects[0].element.source.assetPath&&ref.localId===effects[0].element.source.localId)){
    phase='before-skill-build';matches=event=>event.skillSlot===conditions[0].conditionParam2;
  }else if(eventType===5&&mode===1&&conditions.length===2&&tag&&conditions.some(c=>c.conditionParam1===6)&&
      effects.length===1&&property(effects[0],0,4)){
    const slot=conditions.find(c=>c.conditionParam1===6).conditionParam2;
    phase='before-skill-build';matches=event=>event.skillSlot===slot||hasTag(event,tag);
  }else if(eventType===2&&mode===0&&conditions.length===4&&conditions.filter(c=>c.conditionParam1===8).length===2&&
      conditions.some(c=>c.conditionParam1===14&&c.conditionParam2===2)&&effects.length===2&&
      (property(effects[0],0,3)||sourceBuild===CN_PUBLIC_BETA_BUILD&&property(effects[0],15,3))){
    const formulaId=conditions.find(c=>c.conditionParam1===10000)?.conditionParam2,
      rows=formulas.filter(row=>row.id===formulaId),cf=effects[1].element.data.fields,
      target=cf.elementDataList?.length===1?read(cf.elementDataList[0]):null;
    if(rows.length!==1||effects[1].effectTargetType!==0||effects[1].element.source.type!=='ConfigTImmuneElementParams'||
        cf.immuneLayerType?.rawValue!==1||cf.elementImmuneType?.rawValue!==1||cf.immuneType?.rawValue!==1||
        cf.immuneCampType?.rawValue!==0||cf.destroySelf!==-1||cf.executeTargetType?.rawValue!==0||cf.snapshot!==false||
        cf.formulaParams?.fields?.function_1!==1||cf.formulaParams.fields.formulaParamValues[6]!==10000||
        !target||!supportsCnNativeActorPropertySource(target)||target.data.fields.combineType?.rawValue!==4||
        !rows[0].formula.some(item=>item.elementType===1)||rows[0].formula.some(item=>item.elementType===1&&
          (item.targetType!==1||item.typeInt!==-1||item.prefix!==1||item.isFilter!==0||item.customInt>=0||
            p.formulaParamValues[-item.customInt]!==target.data.fields.elementConfigId)))return null;
    damageTags=conditions.filter(c=>c.conditionParam1===8).map(c=>c.conditionParam2);
    phase='after-damage-consume';matches=event=>event.holderInField===true&&event.holderAlive===true&&
      damageTags.every(tag=>event.tags.includes(tag))&&event.evaluateTriggerCondition(formulaId,p.formulaParamValues)>0;
  }else if(eventType===2&&mode===1&&conditions.length&&conditions.every(c=>c.conditionParam1===12&&
      program.commonTargetElementIds.includes(c.conditionParam2))&&effects.length===1&&effects[0].effectTargetType===0&&
      effects[0].element.source.type==='ConfigTTriggerElementParams'&&effects[0].element.data.fields.triggerParam1===1&&
      program.listenerSources.some(ref=>ref.assetPath===effects[0].element.source.assetPath&&ref.localId===effects[0].element.source.localId)){
    targetElementIds=conditions.map(c=>c.conditionParam2);
    phase='after-damage-open-window';matches=event=>targetElementIds.some(id=>event.targetElementCounts?.[id]>0);
  }else if(eventType===1&&mode===0&&conditions.length===1&&tag&&effects.length===1&&property(effects[0],15,3)){
    phase='before-damage-party';damageSkillTag=tag;matches=event=>hasTag(event,tag);
  }else return null;
  return {...createCnEventTriggerController({f,eventType,matches,effects}),eventType,damageChainPhase:phase,
    actualSettlementOnly:[1,2,54].includes(eventType),damageTags,targetElementIds,damageSkillTag,
    ...(phase==='after-get-open-window'?{ownerElementGet:true}:{}),
    ...(phase==='deal-break'?{dealBreakRegistrationTarget:registrationTarget}:{}),
    children:effects.map(e=>e.element),effectTargets:effects.map(e=>e.effectTargetType),policy:'source-owner-damage-chain-reference'};
}

function createCnOwnerDefeatTrigger({element,objects,formulas,program}){
  const f=element?.data.fields,p=f?.formulaParams?.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==32||
      f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.combineType?.rawValue!==3||
      f.duration!==-1||f.triggerCounter!==-1||![0,1].includes(f.triggerIntervalTimes)||f.triggerInv!==0||
      f.triggerConditionType?.rawValue!==0||f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
      f.snapshot!==false||f.stateType!==0||f.mutuallyExclusiveId!==0||f.deleteChildElement!==false||
      ['triggerConditionList','zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList','cancelWithTags'].some(k=>!Array.isArray(f[k])||f[k].length)||
      p?.function_1!==1||p.formulaParamValues[6]!==10000||f.triggerEffectList?.length!==1)return null;
  const e=f.triggerEffectList[0].fields,ref=e.targetElementUID,
    child=objects.find(o=>!ref?.null&&o.source.assetPath===ref?.assetPath&&o.source.localId===ref?.localId);
  if(e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||e.considerInterrupt||e.bParam1||e.bParam2||e.bParam3||
      ['param1','param2','param3','param4','param5','fParam1'].some(k=>e[k]!==0)||
      !program.elementSources.some(s=>s.assetPath===ref?.assetPath&&s.localId===ref?.localId)||
      !supportsCnOwnHealingSource({element:child,formulas})||child.data.fields.formulaParams.fields.function_2!==104)return null;
  const matches=event=>event.nativeDefeat?.policy==='source-local-settled-death-reference'&&
    event.nativeDefeat.killerActorId===event.actorId&&event.nativeDefeat.beforeHp>0&&event.nativeDefeat.afterHp===0;
  return {...createCnEventTriggerController({f,eventType:32,matches,effects:[{element:child,effectTargetType:0}]}),
    eventType:32,ownerDefeat:true,actualSettlementOnly:true,children:[child],effectTargets:[0],policy:program.policy};
}

function createCnFixedBattleReceiveReset({element,objects,program}){
  const f=element?.data.fields,p=f?.formulaParams?.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==4||
      f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.combineType?.rawValue!==3||
      f.duration!==-1||f.triggerCounter!==-1||![0,1].includes(f.triggerIntervalTimes)||f.triggerInv<0||
      f.triggerConditionType?.rawValue!==0||f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
      f.snapshot!==false||f.stateType!==0||f.mutuallyExclusiveId!==0||f.deleteChildElement!==false||
      ['triggerConditionList','zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList','cancelWithTags'].some(k=>!Array.isArray(f[k])||f[k].length)||
      p?.function_1!==1||p.formulaParamValues[6]!==10000||f.triggerEffectList?.length!==1)return null;
  const e=f.triggerEffectList[0].fields,ref=e.targetElementUID,
    child=objects.find(o=>!ref?.null&&o.source.assetPath===ref?.assetPath&&o.source.localId===ref?.localId),c=child?.data.fields,cp=c?.formulaParams?.fields;
  const target=c?.elementDataList?.[0];
  if(e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||e.considerInterrupt||e.bParam1||e.bParam2||e.bParam3||
      ['param1','param2','param3','param4','param5','fParam1'].some(k=>e[k]!==0)||child?.source.type!=='ConfigTImmuneElementParams'||
      c.immuneType?.rawValue!==2||c.elementImmuneType?.rawValue!==1||c.immuneLayerType?.rawValue!==1||c.immuneCampType?.rawValue!==0||
      c.destroySelf!==-1||c.snapshot!==false||c.executeTargetType?.rawValue!==0||cp?.function_1!==1||cp.function_2!==5||
      cp.formulaParamValues[6]!==10000||!(cp.formulaParamValues[0]>0)||c.elementDataList?.length!==1||target?.null||
      target?.assetPath!==program.propertySource.assetPath||target?.localId!==program.propertySource.localId)return null;
  return {eventType:4,deferredReceiveDamage:true,deferredSkillIds:[],deferredSustainElementId:0,sourceEffects:f.triggerEffectList,
    policy:'source-fixed-battle-receive-reset-no-incoming-reference',execute:event=>{
      if(event.eventType===4)throw new Error('当前固定 Boss 参考不包含来袭，不能执行受击重置');
      return {passed:false,reason:'event-type',injections:[]};
    }};
}

// Permanent owner listeners with exact source event operands. The dispatcher
// executes the returned source objects; this controller owns only conditions
// and the native trigger clock, not shields, attributes or damage.
function createCnOwnerDamagePropertyTrigger({element,objects,formulas,sourceExitPropertyReference}){
  const f=element.data.fields,p=f.formulaParams?.fields,eventType=f.triggerParam1,critical=eventType===25,
    mode=f.triggerConditionType?.rawValue,registrationTargetType=f.triggerTargetType?.rawValue,
    constantFormula=id=>{const programs=formulas.filter(program=>program.id===id);
      return programs.length===1&&!programs[0].formula.some(item=>item.elementType===1);};
  if(element.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||![1,2,25].includes(eventType)||
      !(critical?[0]:[0,2]).includes(registrationTargetType)||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.combineType?.rawValue!==3||
      f.duration!==-1||f.triggerCounter!==-1||![0,1].includes(f.triggerIntervalTimes)||!Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||
      !(critical?[0]:[0,1]).includes(mode)||!(critical?[0]:[0,2]).includes(f.clearType?.rawValue)||
      f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.exitBattleClear!==false||
      f.stateType!==0||f.mutuallyExclusiveId!==0||p?.function_1!==1||p.formulaParamValues[6]!==10000||
      ['zeroTriggerConditionList','finishTriggerConditionList','zeroEffectList','finishEffectList','cancelWithTags'].some(k=>!Array.isArray(f[k])||f[k].length)||
      !Array.isArray(f.triggerConditionList)||!Array.isArray(f.triggerEffectList)||!f.triggerEffectList.length)return null;
  const conditions=f.triggerConditionList.map(c=>c.fields),effects=[],ownerLayerConditions=new Map();
  const targetWindow=eventType===2&&conditions.some(c=>c.conditionParam1===12)&&
    conditions.every(c=>[11,12].includes(c.conditionParam1));
  // A snapshot can only be elided for the checked event/target predicates
  // and constant admission and child values. Reset tracks lasting children.
  if(f.snapshot!==false&&!(f.snapshot===true&&targetWindow&&constantFormula(p.function_1)))return null;
  for(const c of conditions){
    const type=c.conditionParam1;
    if(!Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<(critical||![6,11].includes(type)?1:0)||
        (type!==8&&c.conditionParam3!==0)||c.conditionParam4!==0||!Array.isArray(c.conditionParamList)||c.conditionParamList.length)return null;
    if((critical?[11]:[6,8,11,12,13]).includes(type))continue;
    if(type!==10000||eventType!==1||mode!==0||registrationTargetType!==0||conditions.some(c=>![11,10000].includes(c.conditionParam1)))return null;
    const bound=bindCnOwnerLayerCondition(c,objects,formulas,p.formulaParamValues);
    if(!bound)return null;
    ownerLayerConditions.set(c,bound);
  }
  for(const entry of f.triggerEffectList){
    const e=entry.fields,ref=e.targetElementUID,target=e.targetType?.rawValue,
      child=ref&&!ref.null?objects.find(o=>o.source.assetPath===ref.assetPath&&o.source.localId===ref.localId):null,
      c=child?.data.fields,cp=c?.formulaParams?.fields;
    const targetProperty=eventType===2&&target===1&&c?.attributeID?.rawValue===202&&c.calculateType?.rawValue===1&&
      c.defaultPropertyTags?.length===0;
    const sourceExit=sourceExitPropertyReference&&targetWindow&&target===0&&c?.clearType?.rawValue===74;
    if(!(critical?[0]:[0,15]).includes(target)&&!targetProperty||e.effectType?.rawValue!==0||e.considerInterrupt!==false||
        ['bParam1','bParam2','bParam3'].some(k=>e[k]!==false)||['param1','param2','param3','param4','param5','fParam1'].some(k=>e[k]!==0)||
        !supportsCnNativeActorPropertySource(child,1,null,targetProperty?CN_TARGET_BATTLE_CLEAR_POLICY:
          target===0&&(sourceExit||CN_OWNER_DAMAGE_BATTLE_CLEAR_POLICY))||
        ![3,4].includes(c.combineType.rawValue)||c.combineType.rawValue===4&&c.combineNumber<1||c.time<=0||
        c.snapshot!==false||c.isLasting!==false||c.stateType!==0||c.checkType?.rawValue!==0||c.inheritType?.rawValue!==0||
        c.defaultConditions?.length||c.changePeopertyConditionArrayDatas?.length||c.types?.includes(41)||
        cp?.function_1!==1||cp.formulaParamValues[6]!==10000||![3,5].includes(cp.function_2)||
        ![cp.function_1,cp.function_2].every(constantFormula))return null;
    effects.push({element:child,effectTargetType:target});
  }
  const matches=event=>{
    if(event.actualOwnerReceipt!==true||event.actorId!==event.ownerActorId||!event.hitKey||
        critical&&(event.criticalOutcome!==true||event.calculationPhase!=='before-critical-multiplier'))return false;
    const check=c=>{
      const ownerLayer=ownerLayerConditions.get(c);
      if(ownerLayer){
        if(typeof event.evaluateOwnerLayerCondition!=='function')throw new Error('来源持有条件缺少实际角色元素状态');
        return event.evaluateOwnerLayerCondition(ownerLayer,p.formulaParamValues);
      }
      const value=c.conditionParam2;
      if(c.conditionParam1===8)return event.tags.includes(value);
      if(c.conditionParam1===11)return value===0?event.hasSkillInfo:event.skillTags.includes(value);
      if(c.conditionParam1===13)return event.elementId===value;
      if(c.conditionParam1===6){
        if(!Number.isSafeInteger(event.skillSlot))throw new Error('普通伤害属性缺少实际命中的技能槽');
        return event.skillSlot===value;
      }
      const count=event.targetElementCounts?.[value];
      if(!Number.isFinite(count))throw new Error('普通伤害属性缺少实际目标的元素层数');
      return count>0;
    };
    // The native AND evaluator short-circuits in source order.
    if(ownerLayerConditions.size)return conditions.every(check);
    const checks=conditions.map(check);
    return mode===1?checks.some(Boolean):checks.every(Boolean);
  };
  // A leading skill-tag gate does not read state or advance counters on a miss.
  // Let the settlement dispatcher skip replay when no listener can use the hit.
  const first=conditions[0],damageSkillTag=ownerLayerConditions.size&&first.conditionParam1===11&&first.conditionParam2>0?
    first.conditionParam2:null;
  const leaf=effects[0].element.data.fields;
  const constantPartyProperty=eventType===1&&mode===0&&conditions.length===1&&first.conditionParam1===8&&
    f.clearType.rawValue===0&&effects.length===1&&effects[0].effectTargetType===15&&
    leaf.attributeID.rawValue===229&&leaf.calculateType.rawValue===1&&leaf.combineType.rawValue===3&&
    leaf.clearType.rawValue===0&&leaf.defaultPropertyTags.length===0&&leaf.formulaParams.fields.function_2===5;
  return {...createCnEventTriggerController({f,eventType,matches,effects}),eventType,ownerDamageProperty:true,ownerCritical:critical,registrationTargetType,
    actualSettlementOnly:true,targetElementIds:conditions.filter(c=>c.conditionParam1===12).map(c=>c.conditionParam2),
    ...(ownerLayerConditions.size?{ownerLayerConditions:true}:{}),
    ...(damageSkillTag==null?{}:{damageSkillTag}),
    ...(constantPartyProperty?{constantPartyProperty:true,damageTags:[first.conditionParam2]}:{}),
    needsDamageSlot:conditions.some(c=>c.conditionParam1===6),children:effects.map(e=>e.element),effectTargets:effects.map(e=>e.effectTargetType),
    policy:critical?'source-before-critical-property-reference':'source-owner-damage-property-graph-reference'};
}

function bindCnOwnerLayerCondition(condition,objects,formulas,parameters){
  const formulaId=condition.conditionParam2,programs=formulas.filter(program=>program.id===formulaId);
  if(programs.length!==1||!Array.isArray(parameters))return null;
  const operands=programs[0].formula.flatMap((item,index)=>item.elementType===1?[{item,index}]:[]);
  if(operands.length!==1)return null;
  const {item,index}=operands[0],elementId=resolveCnSelfStackOperandId(item,parameters);
  if(item.customInt>=0||elementId==null)return null;
  const sources=objects.filter(object=>object.data.fields.elementConfigId===elementId);
  // The client also stores inline templates with a common mark's numeric
  // ID. Use the independently verified shared Stack, like resolveProperty,
  // and keep the normal active/unknown-state checks at the event read.
  const common=sources.map(resolveCnCommonStackSource).filter(Boolean);
  if(common.length===1&&sources.every(source=>source.source.type==='ConfigTStackElementParams'))
    return {formulaId,index,elementId,element:common[0].element};
  if(sources.length!==1)return null;
  const source=sources[0];
  if(!supportsCnNativeActorPropertySource(source))return null;
  const f=source.data.fields;
  return {formulaId,index,elementId,attributeId:f.attributeID.rawValue,calculateType:f.calculateType.rawValue};
}

export function createCnActorSourceTrigger({element,objects,skillLogicRows=[],formulas=[],sourceBuild,singleHeroAllHeroReference=false,partyHealReference=false,ownerHealReference=false,ownerSwitchReference=false,ownerDamagePropertyReference=false,coffinSkillReference=false,coffinDamageReference=false,nativeEnemyDamageReference=false,ownerSkillReference=false,companionSkillReference=false,ownerStateReference=false,deferredReceiveDamageReference=false,targetBreakReference=false,actorDamageReference=false,playerCooldownReference=false,partyCooldownReference=false,partyBeforeSkillReference=false,partyAfterSkillReference=false,partyDamageReference=false,playerShieldReference=false,controllingHeroReference=false,ownerBuffReference=false,settledDamageBuffReference=false,sourceExitPropertyReference=false,skillBattleClearReference=false,ownerAcquisitionReference=false,ownerMarkerProgram=null,ownerDamageChainProgram=null,ownerDefeatProgram=null,ownerFixedBattleProgram=null}){
  if(ownerMarkerProgram?.rootSources.some(s=>s.assetPath===element?.source.assetPath&&s.localId===element?.source.localId))
    return createCnOwnerMarkerTrigger({element,objects,skillLogicRows,formulas,program:ownerMarkerProgram,sourceExitPropertyReference});
  if(ownerDamageChainProgram?.listenerSources.some(s=>s.assetPath===element?.source.assetPath&&s.localId===element?.source.localId)&&
      (!(ownerDamageChainProgram.dealBreak||ownerDamageChainProgram.markWindow)||sourceBuild===CN_PUBLIC_BETA_BUILD))
    return createCnOwnerDamageChainTrigger({element,objects,skillLogicRows,formulas,program:ownerDamageChainProgram,sourceBuild});
  if(ownerDefeatProgram?.rootSource.assetPath===element?.source.assetPath&&ownerDefeatProgram.rootSource.localId===element?.source.localId)
    return createCnOwnerDefeatTrigger({element,objects,formulas,program:ownerDefeatProgram});
  if(ownerFixedBattleProgram?.receiveSource.assetPath===element?.source.assetPath&&ownerFixedBattleProgram.receiveSource.localId===element?.source.localId)
    return createCnFixedBattleReceiveReset({element,objects,program:ownerFixedBattleProgram});
  if(ownerDamagePropertyReference)return createCnOwnerDamagePropertyTrigger({element,objects,formulas,sourceExitPropertyReference});
  const f=element?.data.fields,eventType=f?.triggerParam1;
  if(ownerStateReference&&isCnLive35102511Build(sourceBuild)&&[104001541,104001601].includes(f?.elementConfigId)){
    const chiyoLoss=bindCnLiveChiyoLayerLoss({element,objects});
    if(chiyoLoss)return chiyoLoss;
  }
  if(isCnLive35102511Build(sourceBuild)&&eventType===5&&
      (f.elementConfigId>=111001591&&f.elementConfigId<=111001596||f.elementConfigId===111001611)){
    const flanta=bindCnLiveFlantaFollowupBuff({element,objects,formulas});
    if(flanta)return flanta;
  }
  const ownerCast=ownerStateReference&&resolveCnOwnerEventSkillCastProfile(element,sourceBuild);
  if(ownerCast&&(!ownerCast.matchEventElement||sourceBuild===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(sourceBuild))){
    const matches=event=>{
      if(event.eventType!==ownerCast.eventType)return false;
      if(ownerCast.matchEventElement)return ownerCast.conditionElementIds.every(id=>id===event.elementId);
      if(typeof event.hasSelfElement!=='function')throw new Error('元素事件施放需要实际自身元素状态');
      const checks=ownerCast.conditionElementIds.map(event.hasSelfElement);
      return ownerCast.conditionMode===0?checks.every(Boolean):checks.every(value=>!value);
    };
    return {...createCnEventTriggerController({f,eventType,matches,effects:[{mainSkill:ownerCast}]}),
      eventType,ownerMainSkillCast:true,ownerElementCheck:true,ownerCastProfile:ownerCast,children:[],policy:ownerCast.policy};
  }
  if(deferredReceiveDamageReference&&eventType===3&&f.triggerTargetType?.rawValue===2)
    return createCnDeferredReceiveDamageTrigger({element,objects,sourceBuild});
  if(deferredReceiveDamageReference&&isCnLive35102511Build(sourceBuild)&&f?.elementConfigId===104001638){
    const passive=bindCnLiveReceivePassiveOverride({element,objects,skillLogicRows});
    if(passive)return {...passive,deferredReceiveDamage:true,deferredSkillIds:[passive.skillId],deferredSustainElementId:0,
      policy:'source-live-receive-passive-override-reference'};
  }
  if(deferredReceiveDamageReference&&eventType===4&&f.triggerTargetType?.rawValue===0)
    return createCnDeferredOwnerReceiveDamageTrigger({element,objects});
  if(controllingHeroReference&&f?.triggerTargetType?.rawValue===3)
    return createCnControllingHeroSourceTrigger({element,objects,skillLogicRows,formulas,sourceBuild});
  const partyHeal=partyHealReference&&eventType===17&&f.triggerTargetType?.rawValue===11;
  const partyDamage=partyDamageReference&&eventType===2&&f.triggerTargetType?.rawValue===11;
  const ownerHeal=ownerHealReference&&eventType===44&&f.triggerTargetType?.rawValue===0;
  const ownerSwitch=ownerSwitchReference&&eventType===34&&f.triggerTargetType?.rawValue===0;
  const ownerAcquisition=ownerAcquisitionReference&&[9,40].includes(eventType)&&f.triggerTargetType?.rawValue===0;
  const itemSkill=coffinSkillReference&&eventType===6&&f.triggerTargetType?.rawValue===0;
  const ownerSkill=ownerSkillReference&&eventType===6&&f.triggerTargetType?.rawValue===0;
  const partyAfterSkill=ownerSkill&&partyAfterSkillReference;
  const ownerState=ownerStateReference&&eventType===12&&f.triggerTargetType?.rawValue===0;
  const beforeSkill=eventType===5&&f.triggerTargetType?.rawValue===0;
  const ownerLayerConditions=new Map(),formulaConditions=(beforeSkill||ownerSkill)&&!companionSkillReference?
    (f.triggerConditionList??[]).filter(row=>row.fields.conditionParam1===10000):[];
  const conditionParameters=f?.formulaParams?.fields?.formulaParamValues;
  if(formulaConditions.length){
    if(f.triggerConditionType?.rawValue!==0||f.duration!==-1||f.triggerCounter!==-1)return null;
    for(const condition of formulaConditions){
      const bound=bindCnOwnerLayerCondition(condition.fields,objects,formulas,conditionParameters);
      if(!bound)return null;
      ownerLayerConditions.set(condition,bound);
    }
  }
  const resolveChild=e=>{const ref=e.targetElementUID;return objects.find(object=>!ref?.null&&
    object.source.assetPath===ref?.assetPath&&object.source.localId===ref?.localId);};
  const supportsDirectSp=child=>supportsCnOwnSpSource({element:child,formulas,
    enhancedExecutorReference:(sourceBuild===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(sourceBuild)&&(
      f?.elementConfigId===19010220&&child?.data.fields.elementConfigId===19010221||
      f?.elementConfigId===101003210&&child?.data.fields.elementConfigId===101003208||
      f?.elementConfigId===108001287&&child?.data.fields.elementConfigId===108001286||
      f?.elementConfigId===108002117&&child?.data.fields.elementConfigId===480066000))&&
      child?.data.fields.shareType?.rawValue===0});
  // Property and SP leaves listen to the same actually received Hero element.
  // Immediate SP stays unthrottled: replay may append a real receipt but may
  // not revoke a grant already settled in the resource queue.
  const afterGet=eventType===10&&f.triggerTargetType?.rawValue===0&&f.duration===-1&&f.triggerCounter===-1&&
    f.clearType?.rawValue===0&&f.inheritType?.rawValue===0&&f.executeTargetType?.rawValue===0&&f.deleteChildElement===false;
  const ownerElementSp=afterGet&&f.triggerIntervalTimes===1&&f.triggerInv===0&&f.sustainElement===0&&f.triggerEffectList?.length===1&&
    f.triggerConditionList?.some(c=>[8,14].includes(c.fields.conditionParam1))&&
    resolveChild(f.triggerEffectList[0].fields)?.source.type==='ConfigTSpElementParams';
  // The acquisition-window route owns timed properties. A permanent property
  // paired with a separate loss listener still uses the ordinary owner event.
  const ownerElementProperty=afterGet&&[0,1].includes(f.triggerIntervalTimes)&&f.triggerConditionType?.rawValue===0&&
    f.exitBattleClear===false&&f.snapshot===false&&f.stateType===0&&f.mutuallyExclusiveId===0&&!f.cancelWithTags?.length&&
    !f.zeroTriggerConditionList?.length&&!f.finishTriggerConditionList?.length&&
    f.triggerConditionList?.some(c=>[8,13].includes(c.fields.conditionParam1))&&f.triggerEffectList?.length>0&&
    f.triggerEffectList.every(effect=>{
      const child=resolveChild(effect.fields);
      return child?.source.type==='ConfigTChangePropertyElementParams'&&child.data.fields.time>0;
    });
  const ownerElementMark=sourceBuild===CN_PUBLIC_BETA_BUILD&&controllingHeroReference&&afterGet&&
    f.triggerIntervalTimes>=1&&f.triggerInv>=0&&f.sustainElement===0&&f.triggerConditionType?.rawValue===0&&
    f.triggerConditionList?.length===1&&f.triggerConditionList[0].fields.conditionParam1===13&&
    f.triggerEffectList?.length===1&&f.triggerEffectList[0].fields.targetType?.rawValue===3&&
    !!resolveCnCommonStackSource(resolveChild(f.triggerEffectList[0].fields));
  const ownerElementGet=ownerElementSp||ownerElementProperty||ownerElementMark;
  const registeredEnemyBreak=targetBreakReference==='owner-registered-enemy-reference'&&eventType===27&&f.triggerTargetType?.rawValue===17;
  const partyEnemyBreak=registeredEnemyBreak&&sourceBuild===CN_PUBLIC_BETA_BUILD&&f.triggerCounter===1&&
    f.triggerIntervalTimes===1&&f.clearType?.rawValue===0&&f.exitBattleClear===false&&f.deleteChildElement===false;
  const targetBreak=targetBreakReference&&eventType===27&&(f.triggerTargetType?.rawValue===0||registeredEnemyBreak);
  if(registeredEnemyBreak&&(!Number.isSafeInteger(f.duration)||f.duration<=0||f.triggerInv!==0||
      !partyEnemyBreak&&(f.triggerCounter!==-1||![0,1].includes(f.triggerIntervalTimes)||f.clearType?.rawValue!==66||
        f.exitBattleClear!==true||f.deleteChildElement!==true)||
      f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
      f.snapshot!==false||f.sustainElement!==0||f.triggerConditionType?.rawValue!==0||
      f.stateType!==0||f.mutuallyExclusiveId!==0||f.cancelWithTags?.length||f.zeroTriggerConditionList?.length||f.finishTriggerConditionList?.length))return null;
  const itemDamage=coffinDamageReference&&eventType===2&&f.triggerTargetType?.rawValue===0;
  const enemyDamage=nativeEnemyDamageReference&&eventType===2&&f.triggerTargetType?.rawValue===0;
  const entityDamage=itemDamage||enemyDamage;
  const actorDamage=actorDamageReference&&eventType===2&&f.triggerTargetType?.rawValue===0&&
    !f.triggerEffectList?.every(effect=>objects.some(child=>child.source.type==='ConfigTDamageElementParams'&&
      child.source.assetPath===effect.fields.targetElementUID?.assetPath&&child.source.localId===effect.fields.targetElementUID?.localId));
  const conditionalOwnerDamage=[1,2,5].includes(eventType)&&!entityDamage&&!actorDamage;
  const unconditionalDamage=[1,2].includes(eventType)&&f.triggerConditionType?.rawValue===0;
  const playerElement=playerShieldReference&&[10,12].includes(eventType)&&f.triggerTargetType?.rawValue===20;
  // DamageTag is the same native predicate for any source. The admitted finite
  // owner Buff must observe a settled hit; precomputed damage candidates
  // must not open it, even if they carry the same damage element ID.
  const damageBuffTag=settledDamageBuffReference?f?.triggerConditionList?.[0]?.fields.conditionParam2:null;
  if(settledDamageBuffReference&&(eventType!==2||entityDamage||actorDamage||f.triggerTargetType?.rawValue!==0||
      f.triggerConditionType?.rawValue!==0||f.triggerConditionList?.length!==1||
      f.triggerConditionList[0].fields.conditionParam1!==8||!Number.isSafeInteger(damageBuffTag)||damageBuffTag<=0||
      f.triggerEffectList?.length!==1||f.duration!==-1||f.triggerCounter!==-1||f.deleteChildElement!==false||
      f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
      f.snapshot!==false||f.exitBattleClear!==false||f.zeroTriggerConditionList?.length||f.finishTriggerConditionList?.length))return null;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||!([1,2,10,12].includes(eventType)||beforeSkill||partyHeal||ownerHeal||ownerSwitch||ownerAcquisition||itemSkill||ownerSkill||targetBreak)||
      !Number.isSafeInteger(f.triggerParam2)||!partyHeal&&!partyDamage&&!playerElement&&!registeredEnemyBreak&&f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||!partyHeal&&f.triggerTargetParam2!==0||
      !(entityDamage?[1,3]:[3]).includes(f.combineType?.rawValue)||!Number.isSafeInteger(f.duration)||!(f.duration===-1||f.duration>0)||
      !Number.isSafeInteger(f.triggerCounter)||f.triggerCounter< -1||!Number.isSafeInteger(f.triggerIntervalTimes)||f.triggerIntervalTimes<(ownerHeal||ownerSwitch||ownerElementProperty||itemSkill||entityDamage||actorDamage||partyAfterSkill||registeredEnemyBreak||settledDamageBuffReference||(beforeSkill||ownerSkill)&&ownerBuffReference?0:1)||
      !Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||!(playerElement?[0,1,2,3]:partyDamage?[2]:ownerSkill?[0,1,2]:[0,1]).includes(f.triggerConditionType?.rawValue)||
      ['zeroEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
      !Array.isArray(f.triggerConditionList)||!f.triggerConditionList.length&&!enemyDamage&&!targetBreak&&!unconditionalDamage&&!ownerHeal&&!ownerSwitch||
      (ownerHeal||ownerSwitch)&&f.triggerConditionType.rawValue!==0||(targetBreak||ownerSwitch)&&f.triggerConditionList.length>0||f.triggerConditionList.some(condition=>{
        const c=condition.fields;return !ownerLayerConditions.has(condition)&&
          !(ownerHeal?[11]:ownerAcquisition?(eventType===9?[13,14]:[14]):ownerElementGet?[8,13,14]:playerElement?[10]:partyDamage?[6,14]:actorDamage?[4,5,6,8,11,12,13]:beforeSkill?[5,11]:partyHeal||entityDamage?[13]:itemSkill?[5]:ownerSkill?[5,6,7,11]:ownerState?[7,13,18]:[1,2].includes(eventType)?[5,7,8,11,13]:[7,13]).includes(c.conditionParam1)||
          playerElement&&!objects.some(object=>object.source.type==='ConfigTShieldElementParams'&&object.data.fields.elementConfigId===c.conditionParam2&&object.data.fields.teamShield===true)||
          partyHeal&&!objects.some(object=>object.source.type==='ConfigTDamageElementParams'&&object.data.fields.elementConfigId===c.conditionParam2&&object.data.fields.damageType?.rawValue===5)||
          !Number.isSafeInteger(c.conditionParam2)||(ownerAcquisition&&c.conditionParam1===14?c.conditionParam2!==(eventType===9?0:2):
            ownerElementGet&&c.conditionParam1===14?c.conditionParam2!==0:c.conditionParam2<([4,11,18].includes(c.conditionParam1)||actorDamage&&c.conditionParam1===6?0:1))||
          (c.conditionParam1===4?!Number.isSafeInteger(c.conditionParam3)||c.conditionParam3<0:!settledDamageBuffReference&&c.conditionParam3!==0)||c.conditionParam4!==0||
          !Array.isArray(c.conditionParamList)||(c.conditionParam1===18?c.conditionParam2!==0||c.conditionParamList.length!==1||c.conditionParamList[0]!==3:
            partyDamage&&c.conditionParam1===14?c.conditionParam2!==1||c.conditionParamList.length!==1||c.conditionParamList[0]!==0:c.conditionParamList.length);
      })||!Array.isArray(f.triggerEffectList)||!f.triggerEffectList.length)return null;
  if((actorDamage||partyDamage)&&(f.deleteChildElement!==false||f.sustainElement!==0))return null;
  // These preloaded listeners have no reset/clear path during the fight.
  // A finite owner-child graph needs its
  // disposal semantics before it can use this route.
  if((ownerHeal||ownerSwitch)&&(f.duration!==-1||f.triggerCounter!==-1||f.exitBattleClear!==false||f.snapshot!==false||
      f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
      f.stateType!==0||f.mutuallyExclusiveId!==0||f.cancelWithTags?.length||
      f.zeroTriggerConditionList?.length||f.finishTriggerConditionList?.length))return null;
  if(ownerAcquisition&&(f.duration!==-1||f.triggerCounter!==-1||f.triggerInv!==0||f.triggerIntervalTimes!==1||
      f.triggerConditionType.rawValue!==0||f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||
      f.executeTargetType?.rawValue!==0||f.snapshot!==false||f.stateType!==0||f.mutuallyExclusiveId!==0||f.sustainElement!==0||
      f.cancelWithTags?.length||f.zeroTriggerConditionList?.length||f.finishTriggerConditionList?.length||
      !f.triggerConditionList.some(c=>c.fields.conditionParam1===14)||
      eventType===9&&!f.triggerConditionList.some(c=>c.fields.conditionParam1===13)))return null;
  const children=[],effectTargets=[];
  let skillBattleClear=false;
  for(const effect of f.triggerEffectList){
    const e=effect.fields,child=resolveChild(e);
    const teamShield=beforeSkill&&(e.targetType?.rawValue===0||
      sourceBuild===CN_PUBLIC_BETA_BUILD&&e.targetType?.rawValue===100&&playerShieldReference)&&
      supportsCnNativeOverlyingTeamShield(child,sourceBuild);
    if(ownerLayerConditions.size&&(![0,15].includes(e.targetType?.rawValue)||child?.source.type!=='ConfigTChangePropertyElementParams'))return null;
    if(ownerElementSp&&(e.targetType?.rawValue!==0||!supportsDirectSp(child)))return null;
    if(ownerElementProperty&&![0,15].includes(e.targetType?.rawValue))return null;
    // The child is registered by the same native dispatcher when this event
    // fires. Validate its finite handler here instead of treating a Trigger as
    // an attribute; neither listener owns/disposes its independently injected
    // children in this supported source shape.
    const nested=beforeSkill&&e.targetType?.rawValue===0&&child?.source.type==='ConfigTTriggerElementParams'&&
      f.deleteChildElement===false&&f.sustainElement===0&&child.data.fields.triggerParam1===2&&child.data.fields.duration>0&&
      child.data.fields.deleteChildElement===false&&child.data.fields.sustainElement===0&&
      createCnActorSourceTrigger({element:child,objects,skillLogicRows,formulas});
    const ownerMarker=([2,10,12].includes(eventType)||beforeSkill&&ownerBuffReference)&&!entityDamage&&!actorDamage&&e.targetType?.rawValue===0&&child?.source.type==='ConfigTBuffElementParams';
    const partyBeforeHeal=beforeSkill&&partyBeforeSkillReference&&e.targetType?.rawValue===15&&
      supportsCnOwnHealingSource({element:child,formulas,recipientMaxHpReference:true});
    const partyAfterHeal=partyAfterSkill&&e.targetType?.rawValue===15&&
      [104,108].includes(child?.data.fields.formulaParams?.fields.function_2)&&
      supportsCnOwnHealingSource({element:child,formulas,recipientMaxHpReference:child.data.fields.formulaParams.fields.function_2===108});
    const partySkill=(beforeSkill&&partyBeforeSkillReference||partyAfterSkill)&&e.targetType?.rawValue===15&&
      (child?.source.type==='ConfigTChangePropertyElementParams'||partyBeforeHeal||partyAfterHeal);
    const companionProperty=ownerSkill&&companionSkillReference&&[0,3,9,13].includes(e.targetType?.rawValue)&&
      child?.source.type==='ConfigTChangePropertyElementParams';
    const acquisitionProperty=ownerAcquisition&&[0,15].includes(e.targetType?.rawValue)&&child?.source.type==='ConfigTChangePropertyElementParams';
    const ownerHealPayload=ownerHeal&&([1,15].includes(e.targetType?.rawValue)&&child?.source.type==='ConfigTChangePropertyElementParams'||
      e.targetType?.rawValue===0&&supportsDirectSp(child));
    const ownerSwitchPayload=ownerSwitch&&[0,15].includes(e.targetType?.rawValue)&&child?.source.type==='ConfigTChangePropertyElementParams';
    const partyBreakProperty=partyEnemyBreak&&e.targetType?.rawValue===15&&child?.source.type==='ConfigTChangePropertyElementParams';
    const directDamage=eventType===2&&!entityDamage&&!actorDamage&&e.targetType?.rawValue===1&&child?.source.type==='ConfigTDamageElementParams'&&
      child.data.fields.damageType?.rawValue===6&&child.data.fields.snapshot===false&&child.data.fields.recoverSP===0&&
      child.data.fields.weakBreakDamageRate===0&&child.data.fields.minimunHpValue===0&&
      (child.data.fields.ignoreDamageEvent===true||child.data.fields.ignoreDamageEvent===false&&f.triggerInv>0)&&
      child.data.fields.formulaParams?.fields.function_1===1&&child.data.fields.formulaParams.fields.formulaParamValues[6]===10000;
    if(partyDamage&&!directDamage)return null;
    if(!child||e.effectType?.rawValue!==0||partyEnemyBreak&&!partyBreakProperty||
        !(ownerAcquisition?acquisitionProperty:partyBreakProperty||ownerElementProperty||ownerElementMark||directDamage||partySkill||companionProperty||teamShield|| (ownerSwitch?ownerSwitchPayload:ownerHeal?ownerHealPayload:playerElement?(eventType===10?e.targetType?.rawValue===3&&child.source.type==='ConfigTBuffElementParams':e.targetType?.rawValue===15&&child.source.type==='ConfigTImmuneElementParams'):actorDamage?[0,1,15].includes(e.targetType?.rawValue)&&child.source.type==='ConfigTChangePropertyElementParams'&&
        [1,3,8,51,52,53,54,55,56,57,58,59,60].includes(child.data.fields.attributeID?.rawValue):entityDamage?e.targetType?.rawValue===1&&child.source.type==='ConfigTChangePropertyElementParams':
        partyHeal||itemSkill?e.targetType?.rawValue===15&&child.source.type==='ConfigTSpElementParams':
        e.targetType?.rawValue===0||e.targetType?.rawValue===15&&child.source.type==='ConfigTSpElementParams'&&(singleHeroAllHeroReference||
          partyCooldownReference&&eventType===10&&child.data.fields.recoverType?.rawValue===3&&child.data.fields.stopSharing===true)))||e.considerInterrupt!==false||
        e.bParam1!==false||e.bParam2!==false||e.bParam3!==false||['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0)||
        !['ConfigTShieldElementParams','ConfigTChangePropertyElementParams','ConfigTImmuneElementParams','ConfigTStackElementParams','ConfigTSpElementParams',...(directDamage||partyBeforeHeal||partyAfterHeal?['ConfigTDamageElementParams']:[]),...(playerElement||ownerMarker?['ConfigTBuffElementParams']:[]),...(nested?['ConfigTTriggerElementParams']:[])].includes(child.source.type)||
        targetBreak&&child.source.type!=='ConfigTChangePropertyElementParams')return null;
    const c=child.data.fields,p=c.formulaParams?.fields;
    if(settledDamageBuffReference&&(!ownerMarker||c.time<=0||c.combineType?.rawValue!==3||
        c.clearType?.rawValue!==0||c.snapshot!==false))return null;
    if(child.source.type==='ConfigTBuffElementParams'&&(!(ownerMarker?[3,4]:[3]).includes(c.combineType?.rawValue)||
        c.combineType?.rawValue===4&&(!Number.isSafeInteger(c.combineNumber)||c.combineNumber<1)||c.frequency!==0||c.pauseWhenExecutorLeave!==false||
        c.executeTargetType?.rawValue!==0||!p||formulas.filter(formula=>formula.id===p.function_1).length!==1||
        (playerElement?c.time!==-1||c.inheritType?.rawValue!==2:!ownerMarker||c.inheritType?.rawValue!==0||
          !Number.isSafeInteger(c.time)||!(c.time===-1||c.time>0)||['injectElementDataList','notDelElementDataList','conditionElements'].some(key=>!Array.isArray(c[key])))))return null;
    if(child.source.type==='ConfigTShieldElementParams'&&!teamShield&&
       (c.teamShield!==false||c.snapshot!==false||c.calculateType?.rawValue!==0||
        c.combineType?.rawValue!==3||c.executeTargetType?.rawValue!==0||p?.function_1!==104||p.function_2!==12||p.formulaParamValues[1]!==-1))return null;
    const skillBattleProperty=skillBattleClearReference&&(beforeSkill||ownerSkill)&&!companionSkillReference&&
      f.duration===-1&&f.triggerCounter===-1&&[0,15].includes(e.targetType?.rawValue)&&
      child.source.type==='ConfigTChangePropertyElementParams'&&c.clearType?.rawValue===66&&c.combineType?.rawValue===3&&
      c.time>0&&c.isLasting===false&&!c.types?.some(tag=>[1000,1001,1002,1003,1004].includes(tag));
    const sourceExit=skillBattleProperty?CN_SKILL_BATTLE_CLEAR_POLICY:
      e.targetType?.rawValue===0&&(ownerSwitch?CN_SWITCH_BATTLE_CLEAR_POLICY:beforeSkill&&sourceExitPropertyReference);
    if(child.source.type==='ConfigTChangePropertyElementParams'&&(!supportsCnNativeActorPropertySource(child,1,null,sourceExit)||
        !conditionalOwnerDamage&&!actorDamage&&(p?.function_1!==1||p.formulaParamValues[6]!==10000)||!(entityDamage?[3]:[3,5]).includes(p.function_2)))return null;
    if(ownerSwitchPayload&&(c.time<=0||c.combineType.rawValue!==3||c.snapshot!==false||c.isLasting!==false||
        c.inheritType?.rawValue!==0||c.defaultConditions?.length||c.changePeopertyConditionArrayDatas?.length))return null;
    if(partyBreakProperty&&(c.time<=0||c.snapshot!==false||c.clearType?.rawValue!==0||c.inheritType?.rawValue!==0||
        c.defaultConditions?.length||c.changePeopertyConditionArrayDatas?.length||c.types?.some(tag=>tag>=1000&&tag<=1004)||
        ![p.function_1,p.function_2].every(id=>formulas.filter(program=>program.id===id).length===1&&
          formulas.find(program=>program.id===id).formula.every(item=>item.elementType!==1))))return null;
    if(ownerElementProperty&&(![3,4].includes(c.combineType.rawValue)||c.combineType.rawValue===4&&c.combineNumber<1||
        c.snapshot!==false||c.isLasting!==false||c.stateType!==0||c.checkType?.rawValue!==0||c.inheritType?.rawValue!==0||
        c.defaultConditions?.length||c.changePeopertyConditionArrayDatas?.length))return null;
    if(companionProperty&&(c.snapshot!==false||c.inheritType?.rawValue!==0||c.time<=0||c.clearType?.rawValue!==0||
      c.frequency>0&&c.frequencyType?.rawValue!==0||c.defaultConditions?.length||c.changePeopertyConditionArrayDatas?.length))return null;
    if(acquisitionProperty&&(c.time<=0||c.combineType?.rawValue!==3||c.frequency!==0||c.inheritType?.rawValue!==0||
        c.defaultConditions?.length||c.cancelWithTags?.length||c.mutuallyExclusiveId!==0))return null;
    // The property executor already handles unconditional native rows.
    // Team skill recipients can use the same rows with ordinary formulas.
    const extraRows=c.changePeopertyConditionArrayDatas??[];
    if(child.source.type==='ConfigTChangePropertyElementParams'&&(actorDamage||ownerHeal||partySkill||acquisitionProperty||ownerElementProperty)&&(extraRows.some(row=>{
      const value=row.fields?.changeProperty?.fields;
      return !partySkill||value?.frequency!==0||![3,5].includes(value.functionId)||formulas.filter(program=>program.id===value.functionId).length!==1;
    })||![p.function_1,p.function_2].every((id,index)=>{
      const matches=formulas.filter(program=>program.id===id);
      return matches.length===1&&matches[0].formula.every(item=>item.elementType!==1||(actorDamage||partySkill)&&index===0&&[0,15].includes(e.targetType.rawValue)&&
        [1,2,3].includes(item.targetType)&&item.prefix===1&&item.isFilter===0&&item.typeInt===-1&&Number.isSafeInteger(item.customInt)&&item.customInt<0&&
        Number.isSafeInteger(p.formulaParamValues[-item.customInt])&&p.formulaParamValues[-item.customInt]>0&&
        objects.some(object=>object.data.fields.elementConfigId===p.formulaParamValues[-item.customInt]&&Number.isSafeInteger(object.data.fields.elementType?.rawValue)));
    })))return null;
    const indexTargets=child.source.type==='ConfigTImmuneElementParams'?(c.elementDataList??[]).filter(ref=>!ref.null)
      .map(ref=>objects.find(object=>object.source.assetPath===ref.assetPath&&object.source.localId===ref.localId)):[];
    const singleCover=(ownerSkill||eventType===12)&&indexTargets.every(Boolean)&&supportsCnSingleCoverDispel(child,indexTargets);
    if(child.source.type==='ConfigTImmuneElementParams'&&(c.elementImmuneType?.rawValue!==1||c.immuneType?.rawValue!==1||
        c.immuneLayerType?.rawValue!==1&&!singleCover||c.immuneCampType?.rawValue!==0||c.executeTargetType?.rawValue!==0||![-1,1].includes(c.destroySelf)||
        p?.function_1!==1||p.formulaParamValues[6]!==10000||!Array.isArray(c.elementDataList)))return null;
    if(child.source.type==='ConfigTStackElementParams'&&!resolveCnCommonStackSource(child))return null;
    if(child.source.type==='ConfigTSpElementParams'&&!(partyHeal||itemSkill?supportsDirectSp(child):
        supportsCnOwnCooldownSource({element:child,formulas,playerSharingReference:playerCooldownReference})||supportsDirectSp(child)))return null;
    skillBattleClear||=skillBattleProperty;
    children.push(child);effectTargets.push(e.targetType.rawValue);
  }
  const matches=event=>{if(event.eventType!==eventType)return false;
    if(partyEnemyBreak&&(!event.actualOwnerReceipt||!event.nativeTargetBreak||!event.causedByHitKey))return false;
    if(settledDamageBuffReference&&(!event.actualOwnerReceipt||event.actorId!==event.ownerActorId||!event.hitKey))return false;
    if(ownerSwitch&&(!event.nativeSwitchEnter||event.nativeSwitchEnter.id!==event.id||event.nativeSwitchEnter.ownerActorId!==event.actorId))return false;
    if(ownerElementGet&&(event.nativeElementGet?.holderKind!=='hero'||event.nativeElementGet.id!==event.id||
        event.nativeElementGet.holderEntityId!==event.actorId))return false;
    if(ownerAcquisition&&(!event.nativeAcquisition||event.nativeAcquisition.id!==event.id||
      event.nativeAcquisition.holderActorId!==event.actorId||event.nativeAcquisition.eventType!==eventType))return false;
    const check=condition=>{const c=condition.fields,layerCondition=ownerLayerConditions.get(condition);
    if(layerCondition){
      if(typeof event.evaluateOwnerLayerCondition!=='function')throw new Error('技能持有条件缺少实际角色元素状态');
      return event.evaluateOwnerLayerCondition(layerCondition,conditionParameters);
    }
    if(ownerAcquisition){
      const receipt=event.nativeAcquisition;
      return c.conditionParam1===13?receipt.elementId===c.conditionParam2:
        receipt.holderAlive&&(c.conditionParam2===0?receipt.holderControlled:receipt.holderInField);
    }
    if(ownerElementGet){
      const receipt=event.nativeElementGet;
      if(c.conditionParam1===8)return receipt.elementTypes.includes(c.conditionParam2);
      if(c.conditionParam1===13)return receipt.elementId===c.conditionParam2;
      if(typeof receipt.holderOnField!=='boolean'||typeof receipt.holderAlive!=='boolean')
        throw new Error('获取元素效果缺少实际存活及前台状态');
      return receipt.holderOnField&&receipt.holderAlive;
    }
    if(c.conditionParam1===4){
      if(!Number.isSafeInteger(event.damageType)||!Number.isSafeInteger(event.damageElementalType))
        throw new Error('伤后类型条件需要实际伤害类型和元素');
      return (c.conditionParam2===9||event.damageType===c.conditionParam2)&&
        (c.conditionParam3===10||event.damageElementalType===c.conditionParam3);
    }
    if(c.conditionParam1===10){
      if(typeof event.hasTriggerTargetElement!=='function')throw new Error('Player持有元素条件缺少真实触发目标状态');
      return event.hasTriggerTargetElement(c.conditionParam2);
    }
    if(c.conditionParam1===7){
      if(typeof event.hasSelfElement!=='function')throw new Error('角色持有元素条件缺少真实自身状态');
      return event.hasSelfElement(c.conditionParam2);
    }
    if(c.conditionParam1===12){
      if(typeof event.hasTargetElement!=='function')throw new Error('角色Target元素条件缺少实际目标状态');
      return event.hasTargetElement(c.conditionParam2);
    }
    if(c.conditionParam1===6){
      if(!Number.isSafeInteger(event.skillSlot))throw new Error('技能槽位条件需要实际事件的技能槽');
      return event.skillSlot===c.conditionParam2;
    }
    if(c.conditionParam1===14){
      if(typeof event.isControlling!=='boolean')throw new Error('全队伤后驻场条件缺少实际主控状态');
      return !event.isControlling;
    }
    if(c.conditionParam1===18){
      if(typeof event.targetInSkill!=='boolean')throw new Error('Target逻辑状态条件需要实际主技能状态参考');
      return !event.targetInSkill;
    }
    if(c.conditionParam1===11&&ownerHeal&&!Array.isArray(event.skillTags))throw new Error('治疗后条件缺少实际施疗技能的 SkillInfo');
    if(c.conditionParam1===11&&(actorDamage||ownerHeal)&&Array.isArray(event.skillTags))
      return c.conditionParam2===0?event.hasSkillInfo:event.skillTags.includes(c.conditionParam2);
    return c.conditionParam1===5?event.skillId===c.conditionParam2:c.conditionParam1===8?
      event.tags?.includes(c.conditionParam2):c.conditionParam1===11?
        skillLogicRows.filter(row=>row.skillId===(event.skillControlId??event.skillId)).some(row=>c.conditionParam2===0||String(row.skillTag).split('|').map(Number).includes(c.conditionParam2)):
        event.elementId===c.conditionParam2;};
    // Formula conditions can follow a failed tag gate. The source evaluator
    // short-circuits AND, so a skipped query is neither false nor zero layers.
    if(ownerLayerConditions.size)return f.triggerConditionList.every(check);
    const checks=f.triggerConditionList.map(check);
    return f.triggerConditionType.rawValue===0?checks.every(Boolean):f.triggerConditionType.rawValue===1?checks.some(Boolean):
      f.triggerConditionType.rawValue===2?checks.every(value=>!value):checks.some(value=>!value);
  };
  return {...createCnEventTriggerController({f,eventType,matches,effects:children.map((element,index)=>({element,effectTargetType:effectTargets[index]}))}),
    eventType,children,matches,partyHeal,partyDamage,ownerHeal,ownerSwitch,itemSkill,ownerSkill,targetBreak,itemDamage,enemyDamage,entityDamage,actorDamage,playerElement,effectTargets,
    ...(partyEnemyBreak?{partyEnemyBreak:true,actualSettlementOnly:true}:registeredEnemyBreak?{registeredEnemyBreak:true}:{}),
    ...(companionSkillReference?{companionSkillTargets:true}:{}),
    ...(ownerLayerConditions.size?{ownerLayerConditions:true}:{}),
    ...(skillBattleClear?{skillBattleClear:true}:{}),
    ...(actorDamage&&f.triggerConditionList.some(c=>c.fields.conditionParam1===6)?{damageSkillSlot:true}:{}),
    ...(ownerElementGet?{ownerElementGet:true,ownerElementSp,ownerElementProperty,ownerElementMark,
      ownerElementStay:f.triggerConditionList.some(c=>c.fields.conditionParam1===14)}:{}),
    ...(ownerAcquisition?{ownerAcquisition:true,acquisitionElementIds:f.triggerConditionList.filter(c=>c.fields.conditionParam1===13).map(c=>c.fields.conditionParam2)}:{}),
    targetSkillStateCondition:ownerState&&f.triggerConditionList.some(condition=>condition.fields.conditionParam1===18),
    ownerElementCheck:ownerSkill&&f.triggerConditionType.rawValue===2&&f.triggerConditionList.some(condition=>condition.fields.conditionParam1===7),
    partyBeforeSkill:beforeSkill&&partyBeforeSkillReference&&effectTargets.includes(15),
    ...(partyAfterSkill&&effectTargets.includes(15)?{partyAfterSkill:true}:{}),
    ownerBuff:!playerElement&&children.some(child=>child.source.type==='ConfigTBuffElementParams'),
    ...(settledDamageBuffReference?{actualSettlementOnly:true,settledDamageBuff:true,damageTags:[damageBuffTag]}:{}),
    policy:ownerAcquisition?'source-owner-acquisition-property-reference':ownerSwitch?'source-owner-switch-enter-properties-reference':ownerHeal?'source-owner-after-heal-effects-reference':playerElement?'source-player-shield-element-events-reference':actorDamage?'source-owner-after-damage-numeric-property-reference':partyHeal?'source-all-hero-receive-heal-reference':itemSkill?'source-item-after-skill-party-sp-reference':enemyDamage?
      'source-enemy-after-damage-target-property-reference':itemDamage?'source-coffin-after-damage-target-property-reference':ownerSkill?
      'source-owner-after-skill-reference':targetBreak?'source-target-enter-break-reference':'source-owner-damage-and-element-trigger-reference'};
}

// Retain the live source listener in the explicit fixed/no-incoming scene.
// Its counter payload is preserved, never treated as an implemented cast.
function createCnDeferredOwnerReceiveDamageTrigger({element,objects}){
  const f=element?.data.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==4||f.triggerParam2!==0||
    f.triggerTargetType?.rawValue!==0||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.combineType?.rawValue!==3||
    f.clearType?.rawValue!==122||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.duration!==-1||
    ![1,-1].includes(f.triggerCounter)||f.triggerFrequency!==0||f.triggerIntervalTimes!==1||f.triggerInv!==0||
    f.deleteChildElement!==false||f.sustainElement!==0||
    ['zeroEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
    !Array.isArray(f.triggerConditionList)||!(f.triggerConditionType?.rawValue===0&&f.triggerConditionList.length===0||
      f.triggerConditionType?.rawValue===2&&f.triggerConditionList.length===1&&f.triggerConditionList.every(condition=>{const c=condition.fields;
        return c.conditionParam1===7&&c.conditionParam3===0&&c.conditionParam4===0&&c.conditionParamList?.length===0&&
          objects.some(o=>o.data.fields.elementConfigId===c.conditionParam2);}))||
    !Array.isArray(f.triggerEffectList)||!f.triggerEffectList.length||f.triggerEffectList.some(effect=>{const e=effect.fields;
      return e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||!objects.some(o=>!e.targetElementUID?.null&&
        o.source.assetPath===e.targetElementUID?.assetPath&&o.source.localId===e.targetElementUID?.localId);}))return null;
  return {eventType:4,deferredReceiveDamage:true,deferredSkillIds:[],deferredSustainElementId:0,sourceEffects:f.triggerEffectList,
    policy:'source-receive-damage-listener-no-incoming-reference',execute:event=>{
      if(event.eventType===4)throw new Error('当前固定场景暂缓受伤反击执行；收到受伤事件后需要扩展对应机制');
      return {passed:false,reason:'event-type',injections:[]};
    }};
}

function createCnDeferredReceiveDamageTrigger({element,objects,sourceBuild}){
  const f=element?.data.fields,c=f?.triggerConditionList?.[0]?.fields;
  const classicGuard=f?.combineType?.rawValue===4&&f.triggerConditionType?.rawValue===2&&c?.conditionParam1===10;
  const publicGuard=(sourceBuild===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(sourceBuild))&&f?.triggerFrequency===1&&
    (f.combineType?.rawValue===4&&f.triggerConditionType?.rawValue===0&&c?.conditionParam1===10||
      f.combineType?.rawValue===3&&f.triggerConditionType?.rawValue===2&&c?.conditionParam1===7);
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam2!==0||
      f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||!(classicGuard||publicGuard)||f.combineNumber!==1||
      f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
      !Number.isSafeInteger(f.duration)||!(f.duration>0||f.duration===-1)||f.triggerCounter!==1||f.triggerIntervalTimes!==1||f.triggerInv!==0||
      f.deleteChildElement!==false||!Number.isSafeInteger(f.sustainElement)||f.sustainElement<0||
      f.sustainElement>0&&!objects.some(object=>object.data.fields.elementConfigId===f.sustainElement)||f.triggerConditionList.length!==1||
      !Number.isSafeInteger(c.conditionParam2)||c.conditionParam2<=0||c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length!==0||
      !objects.some(object=>object.data.fields.elementConfigId===c.conditionParam2)||
      ['zeroEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
      !Array.isArray(f.triggerEffectList)||!f.triggerEffectList.length)return null;
  const skills=[];
  for(const effect of f.triggerEffectList){const e=effect.fields;
    if(e.effectType?.rawValue===1&&e.targetType?.rawValue===2&&Number.isSafeInteger(e.param1)&&e.param1>0)skills.push(e.param1);
    else if(e.effectType?.rawValue!==0||!(publicGuard?[0,15]:[0]).includes(e.targetType?.rawValue)||e.targetElementUID?.null||
      !objects.some(object=>object.source.assetPath===e.targetElementUID?.assetPath&&object.source.localId===e.targetElementUID?.localId))return null;
  }
  if(!skills.length)return null;
  return {eventType:3,deferredReceiveDamage:true,deferredSkillIds:skills,deferredSustainElementId:f.sustainElement,sourceEffects:f.triggerEffectList,
    policy:'source-receive-damage-listener-no-incoming-reference',execute:event=>{
      if(event.eventType===3)throw new Error('当前固定场景暂缓受伤反击执行；收到受伤事件后需要扩展对应机制');
      return {passed:false,reason:'event-type',injections:[]};
    }};
}

function bindCnLiveChiyoLayerLoss({element,objects}){
  const f=element.data.fields,condition=f.triggerConditionList?.[0]?.fields;
  const expected=f.elementConfigId===104001541?[[104001597,'property']]:[[104001602,'layers'],[104001603,'timed-specific-filter']];
  if(element.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==12||
      f.triggerTargetType?.rawValue!==2||f.triggerConditionType?.rawValue!==0||f.triggerCounter!==1||
      f.triggerConditionList.length!==1||condition?.conditionParam1!==13||condition.conditionParam2!==104001132||
      f.triggerEffectList?.length!==expected.length)return null;
  const effects=f.triggerEffectList.map(({fields:effect},index)=>{
    const ref=effect.targetElementUID;
    const child=objects.find(node=>node.source.assetPath===ref?.assetPath&&node.source.localId===ref?.localId);
    const [id,kind]=expected[index];
    return effect.effectType?.rawValue===0&&effect.targetType?.rawValue===0&&child?.data.fields.elementConfigId===id?
      {element:child,liveLayerLossKind:kind}:null;
  });
  if(effects.some(effect=>!effect))return null;
  return {...createCnEventTriggerController({f,eventType:12,matches:event=>event.elementId===104001132,effects}),
    eventType:12,liveChiyoLayerLoss:true,policy:'source-live-chiyo-layer-loss-reference'};
}

function bindCnLiveFlantaFollowupBuff({element,objects,formulas}){
  const f=element.data.fields,conditions=f.triggerConditionList?.map(row=>row.fields);
  const level=f.elementConfigId===111001611?7:f.elementConfigId-111001590;
  if(element.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerTargetType?.rawValue!==0||
      f.triggerConditionType?.rawValue!==0||f.duration!==-1||f.triggerCounter!==-1||conditions?.length!==3||
      conditions[0].conditionParam1!==5||conditions[0].conditionParam2!==11100105||
      (level===1?conditions[1].conditionParam1!==10000||conditions[1].conditionParam2!==102200:
        conditions[1].conditionParam1!==7||conditions[1].conditionParam2!==111001601+level)||
      conditions[2].conditionParam1!==10000||conditions[2].conditionParam2!==102211||
      conditions.some(c=>c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList.length))return null;
  const params=f.formulaParams?.fields?.formulaParamValues;
  if(!params||!conditions.filter(c=>c.conditionParam1===10000).every(c=>
    formulas.filter(program=>program.id===c.conditionParam2).length===1))return null;
  const expected=[...(level===1?[]:[111001609]),111001602+Math.min(level,6),111001054,111001610];
  if(f.triggerEffectList?.length!==expected.length)return null;
  const effects=f.triggerEffectList.map(({fields:e},index)=>{
    const ref=e.targetElementUID;
    const child=objects.find(row=>row.source.assetPath===ref?.assetPath&&row.source.localId===ref?.localId);
    return e.effectType?.rawValue===0&&e.targetType?.rawValue===0&&child?.data.fields.elementConfigId===expected[index]?
      {element:child,effectTargetType:0}:null;
  });
  if(effects.some(effect=>!effect))return null;
  const matches=event=>event.skillId===11100105&&conditions.slice(1).every(c=>
    c.conditionParam1===7?event.hasSelfElement(c.conditionParam2):event.evaluateTriggerCondition(c.conditionParam2,params)>0);
  return {...createCnEventTriggerController({f,eventType:5,matches,effects}),eventType:5,liveFlantaFollowup:true,
    policy:'source-live-flanta-followup-crit-reference'};
}

export function resolveCnLivePassivePlayback({element,skill,playIndex,subSkillCount}){
  if(skill?.skillLogicType!==6||!Number.isSafeInteger(playIndex)||!Number.isSafeInteger(subSkillCount)||subSkillCount<1)
    throw new Error('正式版被动播放缺少原生技能、索引或形态数');
  const useOverride=element.data.fields.elementConfigId===104001638;
  const keepRunningAfterStart=String(skill.skillValidityCondition).split('|').includes('6');
  return {formIndex:Math.min(subSkillCount-1,Math.max(0,playIndex)),switchSkillIndex:!useOverride,
    ...(useOverride?{playIndexOverride:playIndex}:{}),keepRunningAfterStart,loopOnCompletion:keepRunningAfterStart};
}

export function bindCnLiveReceivePassiveOverride({element,objects,skillLogicRows}){
  const f=element?.data.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.elementConfigId!==104001638||f.triggerType?.rawValue!==1||
      f.triggerParam1!==4||f.triggerTargetType?.rawValue!==0||f.triggerConditionType?.rawValue!==3||
      f.triggerConditionList?.length!==1||f.triggerEffectList?.length!==2)return null;
  const [condition]=f.triggerConditionList.map(row=>row.fields);
  const [cast,displace]=f.triggerEffectList.map(row=>row.fields);
  const ref=displace.targetElementUID;
  const child=objects.find(row=>row.source.assetPath===ref?.assetPath&&row.source.localId===ref?.localId);
  const skill=skillLogicRows.find(row=>row.skillId===cast.param1);
  if(condition.conditionParam1!==4||condition.conditionParam2!==7||condition.conditionParam3!==10||
      cast.effectType?.rawValue!==1||cast.targetType?.rawValue!==0||cast.param1!==10400161||cast.param3!==1||cast.param4!==1||
      skill?.skillLogicType!==6||displace.effectType?.rawValue!==0||displace.targetType?.rawValue!==0||
      child?.source.type!=='ConfigTDisplacementElementParams'||child.data.fields.elementConfigId!==104001639)return null;
  const playback=resolveCnLivePassivePlayback({element,skill,playIndex:cast.param3,subSkillCount:2});
  const controller=createCnEventTriggerController({f,eventType:4,
    matches:event=>event.damageType===condition.conditionParam2&&Number.isSafeInteger(event.damageElementalType),
    effects:[{passiveSkillId:cast.param1,effectTargetType:0,...playback},{element:child,effectTargetType:0}]});
  return {...controller,eventType:4,skillId:cast.param1,sourceEffects:f.triggerEffectList};
}

export function createCnEventTriggerController({f,eventType,matches,effects}){
  const interval=qDiv(qFromInt(f.triggerInv),qFromInt(1000));let last=qFromInt(-1111),count=0,intervalCount=0;
  const maximum=f.triggerCounter===0?1:f.triggerCounter;
  return {snapshot(){return {count,maximum,intervalCount,lastTriggerQ16:last.toString(),intervalQ16:interval.toString()};},execute(event){
    if(event.eventType!==eventType)return {passed:false,reason:'event-type'};
    if(maximum>=0&&count>=maximum)return {passed:false,reason:'count',count};
    if(!Number.isFinite(event.battleTimeSeconds)||!Array.isArray(event.sourceSequencePath))throw new Error('来源触发缺少实际事件时钟');
    const now=qFromFloat(event.elementTimeSeconds??event.battleTimeSeconds);
    if(now-last<interval)return {passed:false,reason:'cooldown'};
    if(!matches(event))return {passed:false,reason:'condition'};
    intervalCount++;
    if(intervalCount<f.triggerIntervalTimes)return {passed:false,reason:'interval-count',count,intervalCount};
    intervalCount=0;
    last=now;count++;
    return {passed:true,count,finished:maximum>=0&&count>=maximum,injections:effects.map((effect,index)=>({...effect,id:`${event.id}:${count}:${index}`,
      sourceSequencePath:[...event.sourceSequencePath,index]}))};
  }};
}

// DamageEventTriggerUtility dispatches AfterDamage to the actual attacker.
// This works for companion properties with native element-ID filters.
export function createCnPetAfterDamageTrigger({element,objects,formulas}){
  const f=element?.data.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==2||
      f.triggerTargetType?.rawValue!==0||f.triggerConditionType?.rawValue!==0||f.combineType?.rawValue!==3||
      ![0,2,64,66].includes(f.clearType?.rawValue)||f.inheritType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
      f.snapshot!==false||f.deleteChildElement!==false||f.sustainElement!==0||f.cancelWithTags?.length||
      !Number.isSafeInteger(f.duration)||f.duration<=0||!Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||
      !Number.isSafeInteger(f.triggerCounter)||f.triggerCounter< -1||!Number.isSafeInteger(f.triggerIntervalTimes)||f.triggerIntervalTimes<1||
      ['zeroEffectList','finishEffectList'].some(key=>f[key]?.length!==0)||!f.triggerConditionList?.length||!f.triggerEffectList?.length)return null;
  const damageElementIds=[];
  for(const {fields:c}of f.triggerConditionList){
    if(c.conditionParam1!==13||c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length!==0||
        !objects.some(object=>object.source.type==='ConfigTDamageElementParams'&&object.data.fields.elementConfigId===c.conditionParam2))return null;
    damageElementIds.push(c.conditionParam2);
  }
  const effects=[];
  for(const {fields:e}of f.triggerEffectList){
    const ref=e.targetElementUID,child=objects.find(object=>!ref?.null&&object.source.assetPath===ref?.assetPath&&object.source.localId===ref?.localId);
    if(e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||e.considerInterrupt!==false||e.bParam1||e.bParam2||e.bParam3||
        ['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0)||
        !supportsCnNativeActorPropertySource(child,1,null,CN_PET_BATTLE_CLEAR_POLICY,formulas))return null;
    effects.push({element:child,effectTargetType:0});
  }
  return {...createCnEventTriggerController({f,eventType:2,matches:event=>
    !!event.nativePetDamage&&damageElementIds.every(id=>id===event.elementId),effects}),
  eventType:2,petDamage:true,actualSettlementOnly:true,damageElementIds};
}

// ControllingHero follows the Player's current Hero. One native event handler
// owns the ordered Inject/CastSkill effects and their common counter/interval.
function createCnControllingHeroSourceTrigger({element,objects,skillLogicRows,formulas,sourceBuild}){
  const f=element?.data.fields,eventType=f?.triggerParam1;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||eventType!==2||f.triggerParam2!==0||
      f.triggerTargetType?.rawValue!==3||f.triggerTargetParam1!==0||f.triggerTargetParam2!==0||f.combineType?.rawValue!==3||
      !Number.isSafeInteger(f.duration)||f.duration<=0||f.deleteChildElement!==false||f.sustainElement!==0||
      !Number.isSafeInteger(f.triggerCounter)||f.triggerCounter< -1||!Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||
      !Number.isSafeInteger(f.triggerIntervalTimes)||f.triggerIntervalTimes<1||f.triggerConditionType?.rawValue!==0||
      ['zeroEffectList','finishEffectList'].some(key=>!Array.isArray(f[key])||f[key].length)||
      !Array.isArray(f.triggerConditionList)||!f.triggerConditionList.length||!Array.isArray(f.triggerEffectList)||!f.triggerEffectList.length)return null;
  for(const condition of f.triggerConditionList){
    const c=condition.fields,programs=formulas.filter(program=>program.id===c.conditionParam2);
    if(c.conditionParam1!==10000||c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length!==0||programs.length!==1||
        programs[0].formula.some(item=>item.elementType===1&&!(item.targetType===1&&item.typeInt===-1&&item.prefix===1&&item.isFilter===0&&
          Number.isSafeInteger(item.customInt)&&item.customInt<0&&objects.some(object=>object.data.fields.elementConfigId===f.formulaParams?.fields.formulaParamValues[-item.customInt]))))return null;
  }
  const effects=[];
  for(const effect of f.triggerEffectList){
    const e=effect.fields,ref=e.targetElementUID;
    if(e.bParam1!==false||e.bParam2!==false||e.bParam3!==false||['param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
    if(e.effectType?.rawValue===1){
      const logic=skillLogicRows.find(row=>row.skillId===e.param1&&row.skillLogicType===6);
      if(e.targetType?.rawValue!==0||!ref?.null||!Number.isSafeInteger(e.param1)||e.param1<=0||typeof e.considerInterrupt!=='boolean'||
          !logic)return null;
      const playback=isCnLive35102511Build(sourceBuild)?resolveCnLivePassivePlayback({
        element,skill:logic,playIndex:e.param3,subSkillCount:1,
      }):null;
      effects.push({passiveSkillId:e.param1,effectTargetType:0,...playback});continue;
    }
    const child=objects.find(object=>!ref?.null&&object.source.assetPath===ref?.assetPath&&object.source.localId===ref?.localId),c=child?.data.fields;
    if(e.effectType?.rawValue!==0||e.targetType?.rawValue!==15||e.param1!==0||e.considerInterrupt!==false||child?.source.type!=='ConfigTBuffElementParams'||
        c.combineType?.rawValue!==3||!Number.isSafeInteger(c.time)||c.time<=0||c.frequency!==0||c.pauseWhenExecutorLeave!==false||
        c.executeTargetType?.rawValue!==0||c.inheritType?.rawValue!==0||
        ['injectElementDataList','notDelElementDataList','conditionElements'].some(key=>!Array.isArray(c[key])||c[key].length))return null;
    effects.push({element:child,effectTargetType:15});
  }
  const matches=event=>event.eventType===eventType&&f.triggerConditionList.every(condition=>{
    if(typeof event.evaluateTriggerCondition!=='function')throw new Error('当前英雄混合触发缺少实际条件公式状态');
    return event.evaluateTriggerCondition(condition.fields.conditionParam2,f.formulaParams.fields.formulaParamValues)>0;
  });
  return {...createCnEventTriggerController({f,eventType,matches,effects}),eventType,matches,controllingHero:true,
    children:effects.flatMap(effect=>effect.element?[effect.element]:[]),policy:'source-controlling-hero-mixed-passive-trigger-reference'};
}

export function supportsCnSimpleFireStackSource(child) {
  const f=child?.data?.fields;
  return child?.source.type==='ConfigTStackElementParams'&&f.elementConfigId===150&&f.combineType?.rawValue===4&&
    f.combineNumber===5&&f.baseIntParams?.[0]===1&&f.baseIntParams?.[1]===5&&f.hasAdditionalHit===false&&
    f.formulaParams?.fields.function_1===1&&f.formulaParams.fields.formulaParamValues[6]===10000&&
    f.formulaParams.fields.function_2===5&&f.formulaParams.fields.formulaParamValues[0]===-1&&
    f.layerInfoList?.every(info=>info.fields.layerDisperseTime?._serializedValue==='2621440'&&info.fields.layerDisperse===1);
}

// Fixed-owner event-5 profiles with source skill-tag predicates and self
// injection. Numeric event values follow the native event/condition tables;
// effect payloads are resolved from actual UObject IDs, never skill labels.
export function createCnBeforeSkillMarkTrigger({element,objects,formulas=[]}) {
  const f=element?.data?.fields,parameters=f?.formulaParams?.fields?.formulaParamValues;
  const supportsFormulaCondition=formulaId=>{
    const programs=formulas.filter(program=>program.id===formulaId);
    if(programs.length!==1||!Array.isArray(parameters))return false;
    return programs[0].formula.every(item=>item.elementType!==1||
      item.typeInt===-19&&[1,2,3].includes(item.targetType)&&item.prefix===1&&item.isFilter===0&&item.customInt===0||
      item.targetType===4&&item.typeInt===-1&&item.prefix===1&&item.isFilter===0&&Number.isSafeInteger(item.customInt)&&item.customInt<0&&
        Number.isSafeInteger(parameters[-item.customInt])&&parameters[-item.customInt]>0&&
        objects.some(object=>object.data.fields.elementConfigId===parameters[-item.customInt])&&
        objects.filter(object=>object.data.fields.elementConfigId===parameters[-item.customInt])
          .every(object=>object.source.type==='ConfigTShieldElementParams'&&object.data.fields.teamShield===true));
  };
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.triggerType?.rawValue!==1||f.triggerParam1!==5||
      f.triggerTargetType?.rawValue!==0||f.combineType?.rawValue!==3||f.duration!==-1||f.sustainElement!==0||
      f.triggerFrequency!==0||f.triggerIntervalTimes!==1||f.zeroEffectList?.length||f.finishEffectList?.length||
      ![0,1].includes(f.triggerConditionType?.rawValue)||!Array.isArray(f.triggerConditionList)||!Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||
      !Number.isSafeInteger(f.triggerCounter)||!(f.triggerCounter===-1||f.triggerCounter>0)||
      f.triggerConditionList?.some(condition=>!(condition.fields.conditionParam1===10000?supportsFormulaCondition(condition.fields.conditionParam2):[5,11].includes(condition.fields.conditionParam1))||
        condition.fields.conditionParam3!==0||condition.fields.conditionParam4!==0||condition.fields.conditionParamList?.length))return null;
  const children=[];
  for(const effect of f.triggerEffectList??[]){
    const e=effect.fields,ref=e.targetElementUID;
    const matches=objects.filter(object=>object.source.assetPath===ref?.assetPath&&object.source.localId===ref?.localId);
    if(e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||!ref||ref.null||matches.length!==1||
        e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
    const child=matches[0],field=child.data.fields;
    if(!supportsCnSimpleFireStackSource(child)&&!['ConfigTBuffElementParams','ConfigTChangePropertyElementParams','ConfigTTrackGroupSelectElementParams',
      'ConfigTImmuneElementParams','ConfigTConditionalSelectionElementParams'].includes(child.source.type))return null;
    children.push(child);
  }
  if(!children.length)return null;
  // BeforeExecute 1624412 initializes a newly admitted listener to -1111.
  // Context/EventHandler reset writes -1, but precedes this initialization.
  let last=qFromInt(-1111),count=0;
  const interval=qDiv(qFromInt(f.triggerInv),qFromInt(1000));
  return {source:element.source,execute(event){
    if(!Array.isArray(event.skillTags)||!Number.isFinite(event.battleTimeSeconds))throw new Error('CN BeforeSkill requires source logic tags and native reference clock');
    if(f.triggerCounter>0&&count>=f.triggerCounter)return {passed:false,reason:'counter-complete',gains:[]};
    const now=qFromFloat(event.elementTimeSeconds??event.battleTimeSeconds);
    if(now-last<interval)return {passed:false,reason:'cooldown',gains:[]};
    const check=condition=>{
      const c=condition.fields;
      if(c.conditionParam1===10000){
        if(typeof event.evaluateTriggerCondition!=='function')throw new Error('施法前公式条件缺少实际条件公式求值');
        return event.evaluateTriggerCondition(c.conditionParam2,parameters)>0;
      }
      return c.conditionParam1===5?event.skillId===c.conditionParam2:event.skillTags.includes(c.conditionParam2);
    };
    const matched=!f.triggerConditionList.length||(f.triggerConditionType.rawValue===0?
      f.triggerConditionList.every(check):f.triggerConditionList.some(check));
    if(!matched)return {passed:false,reason:'condition',gains:[]};
    last=now;count++;
    return {passed:true,triggerCount:count,gains:children.filter(supportsCnSimpleFireStackSource).map((child,index)=>({
      id:`${event.id}:${element.data.fields.elementConfigId}:${count}:${index}`,element:'fire',amount:1,
      actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
      sourceSequencePath:[...event.sourceSequencePath,0,index],sourceIdentity:child.source,triggerSource:element.source})),
      injections:children.filter(child=>!supportsCnSimpleFireStackSource(child)).map((child,index)=>({
        id:`${event.originEventId??event.id}:triggered:${count}:${index}:${event.id}`,element:child,
        sourceSequencePath:[...event.sourceSequencePath,0,index]}))};
  }};
}
