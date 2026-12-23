import {createEffectRuntimeTimeline,resolveActiveEffectsAt,snapshotEffectRuntimeQueryCommand} from '../runtime/effectRuntimeTimeline';
import {compileCnLayerInjections,compileCnCounterDispels,supportsCnNativeTrackGroupSource,createCnElementReferenceRandom,supportsCnSingleLayerDispel,supportsCnSourceCameraShake,supportsCnOwnHealingSource,
  supportsCnOwnedImmunity} from './cnLayerInjections';
import {evaluateCnNativeFormula} from './cnNativeFormula';
import {countCnBoundElementLayersAt} from './cnBuffSkillIndices';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {annotateCnNativeLoadoutEffect,CN_AFTER_DAMAGE_OWNED_BUFF_POLICY,CN_PRELOADED_OWNER_PROPERTY_POLICY,cnLoadoutElementKey,createCnNativeLoadoutSkillStopRuntime,resolveCnNativeLoadoutTriggerPlan} from './cnAutomaticLoadoutElements';
import {CN_FIXED_SCENE_LOADOUT_POLICY} from './cnLoadoutAttributes';
import {compileCnWindMarkGains,compileCnSimpleMarkAcquisitions,resolveCnSourceConsumePack,supportsCnOwnCommonMarkCheck,supportsCnTargetCommonMarkCheck,supportsCnSourceCommonConsumption,supportsCnPetBulletCommonMarkPack,resolveCnCommonConsumeSource,compileCnSourceFireUpdates,createCnLightAdditionalHitRuntime,resolveCnSourceSpecialStack} from './cnMarkEventCompiler';
import {pickCnPetOutputIdentity} from './cnPetCommandRuntime';
import {CN_COMPANION_EXECUTOR_CLEAR_POLICY,CN_LIVE_ACTOR_BATTLE_CLEAR_POLICY,CN_OWNER_CONSUME_BATTLE_CLEAR_POLICY,CN_OWNER_DAMAGE_BATTLE_CLEAR_POLICY,CN_PET_BATTLE_CLEAR_POLICY,CN_SKILL_BATTLE_CLEAR_POLICY,CN_SWITCH_BATTLE_CLEAR_POLICY,compileCnNativeActorPropertyInjection,supportsCnNativeActorPropertySource,
  isCnSourceBasePropertyOperand as isSourceBaseAttributeOperand} from './cnActorPropertyEffects';
import {resolveCnElementReferenceLifetime,bindCnMutuallyExclusiveDeadline,compareCnMutuallyExclusiveDeadlines,cnElementUpdateDelta,createCnTimeLoopClock} from './cnElementReferenceLifetime';
import {evaluateCnElementProbability} from './cnElementProbability';
import {createCnBeforeSkillMarkTrigger,createCnActorSourceTrigger,createCnPetAfterDamageTrigger,createCnEventTriggerController,resolveCnActorAfterSkillEvents} from './cnBeforeSkillTriggers';
import {createCnActorTimeTriggerProfile,createCnActorHpTriggerProfile,createCnPlayerReceiveListenerProfile,createCnCompanionTimeTriggerProfile,
  createCnPetHealingTimerProfile,createCnPetElementalTriggerProfile,createCnPetElementAdmissionProfile,
  createCnPetAfterElementProfile,createCnPetBattleTriggerProfile,createCnPetSkillTriggerProfile,createCnPetOnAcquireCastProfile} from './cnActorTimeTriggers';
import {bindCnPetGradeConsumeSkillIndex,compileCnSkillIndexState} from './cnSkillIndexState';
import {resolveCnAfterDamageSkillCastProfile,resolveCnPetAfterDamageCastProfile,resolveCnAfterDamageMarkerProfile,resolveCnImmediateSkillCastProfile,resolveCnTimedSkillCastProfile,resolveCnNativeActionSlot,resolveCnZeroElementInjectionProfile,resolveCnOwnerEventSkillCastProfile} from './cnTriggeredSkillCasts';
import {resolveCnShieldCapacity,supportsCnCoverValueShield,supportsCnNativeOverlyingTeamShield} from './cnActorHpReactions';
import publicBetaRoster from '../../data/cn3217420PlanningCatalog.json';
import {resolveCnCommonStackSource,resolveCnSelfStackOperandId} from '../../domain/cnCommonMarks';
import {CN_MARK_ELEMENT_NAMES} from '../../domain/cnCommonMarks';
import {createCnAccumulatedConsumeProfile} from './cnAccumulatedConsume';
import {bindCnOwnedElementLevelParameters,resolveCnPetElementLevelParameters,supportsCnOwnSpSource,supportsCnOwnCooldownSource,resolveCnOwnSpSharingActors} from './cnSpRecovery';
import {CN_PUBLIC_BETA_BUILD,CN_LIVE_35102511_SOURCE_ID,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';
import {resolveCnNativeSkillInfo} from './cnSkillLevels';
import {qFromFloat,qFromInt,qDiv,qToNumber,qAdd,qMul,qMax} from './verifiedCombatFormulaRuntime';
import {resolveCnLocalHeroRecipients,resolveCnPlayerControlAt} from './cnPlayerSwitchState';
import {resolveCnHeroFieldExitEvents,resolveCnHeroSwitchEnterEvents} from './cnPlayerSwitchExit';
import {createCnCoffinItemAgent} from './cnCoffinItemAgent';
import {createCnElfItemAgent} from './cnElfItemAgent';
import {createCnNativeEnemyAgent} from './cnNativeEnemyAgent';
import {inspectCnEnemyDamageAttributes,resolveCnEnemyAttribute} from './cnEnemyAttributes';
import {calculateCnDamage,calculateCnHealing,roundCnNativeCombatInt,CN_NATIVE_MISCELLANEOUS_BLOCKED_FORMULA_IDS} from './cnCombatCalculations';
import {createCnKeyFrameSingleTargetInjection} from './cnKeyFrameInjection';
import {createCnV2SingleTargetInjection} from './cnLayerInjections';
import {runCnEnemySkillProgram} from './cnEnemySkillProgram';
import {signedAngleCnBulletVectors} from './cnBulletSteering';
import {createCnNativeAreaElement,resolveCnNativeAreaSource} from './cnNativeAreaElement';
import {intersectsCnFixedV2ContactArea,queryCnSourceCapsuleBoundsDistance,queryCnRegisteredEntityBox,queryCnRegisteredItemBox,queryCnRegisteredEntitySphere,queryCnRegisteredItemSphere} from './cnCollisionGeometry';
import {transformCnBulletFrameOffset} from './cnBulletShootClock';
import {createCnTargetElementState} from './cnTargetElementState';
import {runCnCoffinSkillProgram} from './cnCoffinSkillProgram';
import {createCnSummonedEntityMotion} from './cnSummonedEntityMotion';
import {createCnSharedFreezeWorld} from './cnFreezeClock';
import {compileCnBulletInjectionRuns} from './cnBulletConditions';
import {createCnSharedBulletRuntime,CN_BULLET_WORLD_TIME_FLAGS} from '../compiler/cnSharedBulletRuntime';
import {createCnBulletReferenceBinding} from './cnBulletReferenceBinding';
import {createCnTriggeredPassiveProgramSession} from './cnActionProgramLifecycle';
import {isImmutableRuntimeDefinition} from '../../domain/immutableRuntimeData';
import {getCnFormulaIndex,isCnIndexedSourceObjects,mergeCnImmutableSourceObjects} from './cnLayerInjections';

export function resolveCnAbyssSkillKind({action=null,controlId=null,skillTags=[]}={}){
  const explicit=action?.actionKind??action?.kind;
  if(explicit)return explicit;
  if(skillTags.includes(1))return 'normal-attack';
  if(skillTags.includes(4))return 'charged-attack';
  if(skillTags.includes(2))return 'star-skill';
  if(skillTags.includes(3))return 'ultimate';
  const skillId=Number(action?.skillId??controlId),suffix=Number.isSafeInteger(skillId)?skillId%100:null;
  if(suffix===1)return 'normal-attack';
  if(suffix===10)return 'charged-attack';
  if(suffix===12)return 'star-skill';
  if(suffix===13)return 'ultimate';
  return null;
}

export function isCnAbyssOverlimitHit({hitKey='',elementId=null,damage=null,mode=null,damageType=null}={}){
  if(damage?.mode==='overlimit'||mode==='overlimit'||damageType==='overlimit')return true;
  return String(hitKey).startsWith('cn-mark:')&&[796,197,951].includes(elementId);
}

const before=(event,timeMs,path)=>event.timeMs<timeMs||event.timeMs===timeMs&&compareSourceSequencePaths(event.sourceSequencePath,path)<0;
const nativeLayerSourceIndexes=new WeakMap();
const publicBetaHeroById=new Map(publicBetaRoster.characters.map(row=>[row.characterId,row]));
export function resolveCnAbyssTriggerTargetIds({chain={},abyssEnvironment=null,sourceSnapshotId=null,build=null,actorId,heroIds=[]}={}){
  const targetPolicy=chain.target??(
    (chain.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID||sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID||isCnLive35102511Build(build))
      ? abyssEnvironment?.targetPolicy : null);
  return targetPolicy==='all-heroes'?heroIds.filter(Boolean):actorId==null?[]:[actorId];
}
const propertyValueFormulaIds=field=>[field.formulaParams?.fields?.function_2,
  ...(field.changePeopertyConditionArrayDatas??[]).map(row=>row.fields?.changeProperty?.fields?.functionId).filter(id=>id!==0)];

function readOwnedTagImmunity(element) {
  const fields=element?.data.fields,params=fields?.formulaParams?.fields;
  if(element?.source.type!=='ConfigTImmuneElementParams'||fields.elementImmuneType?.rawValue!==0||
      ![0,2].includes(fields.immuneType?.rawValue)||![0,1].includes(fields.immuneLayerType?.rawValue)||
      fields.immuneCampType?.rawValue!==0||fields.destroySelf!==-1||fields.combineType?.rawValue!==3||
      fields.clearType?.rawValue!==0||fields.inheritType?.rawValue!==0||fields.executeTargetType?.rawValue!==0||
      fields.snapshot!==false||fields.types?.length||fields.elementDataList?.length||fields.immuneCustomInt?.length||
      fields.immuneElementTypes?.length||!fields.tags?.length||!fields.tags.every(tag=>Number.isSafeInteger(tag)&&tag>0)||
      params?.function_1!==1||params.formulaParamValues[6]!==10000||
      params.function_2!==5||params.formulaParamValues[0]!==-1)return null;
  return {tags:new Set(fields.tags),dispelExisting:fields.immuneType.rawValue===2};
}

function matchesTimedImmunity(element,ids,tagImmunity,elementTypes) {
  const fields=element?.data.fields,tags=fields?.types??[];
  if(!fields||tags.includes(10000)||tags.includes(501))return false;
  if(elementTypes)return elementTypes.has(fields.elementType?.rawValue);
  if(!tagImmunity)return ids.has(fields.elementConfigId);
  const match=tags.find(tag=>tagImmunity.tags.has(tag));
  // ImmuneElement.SelectElement validates the actual damage class for tag 22.
  return match!==undefined&&(match!==22||element.source.type==='ConfigTDamageElementParams');
}

// Formula 266 reads the receiving companion's resource cap, then multiplies by P1 / 10000.
function petGeneMaxSpElement(element,formulas){
  const f=element.data.fields,p=f.formulaParams.fields;
  return p.function_1===1&&p.function_2===266&&formulas.some(row=>row.id===266)&&
    f.elementType.rawValue===9&&f.recoverType.rawValue===0&&f.executeTargetType.rawValue===0&&
    f.combineType.rawValue===3&&f.inheritType.rawValue===0&&f.shareType.rawValue===0&&
    f.petShareType.rawValue===0&&f.mainPetShareType.rawValue===0&&[-1,0].includes(f.maxCount)&&
    f.mutuallyExclusiveId===0&&f.stateType===0&&!f.cancelWithTags.length&&
    f.enhanceable===false&&f.snapshot===false&&f.isLasting===false;
}

function createCnPetExtendedPassiveProfile({element,objects,formulas,battleActive,geneSource,fixedPassive,fixedBond,enemyId,live}){
  const f=element?.data.fields,p=f?.formulaParams?.fields;
  if(element?.source.type!=='ConfigTTriggerElementParams'||f.inheritType?.rawValue!==0||
      f.executeTargetType?.rawValue!==0||f.snapshot!==false||!(f.combineType?.rawValue===3||geneSource&&f.combineType?.rawValue===1)||
      ![0,2,64,66].includes(f.clearType?.rawValue)||f.cancelWithTags?.length||f.finishEffectList?.length||
      !Number.isSafeInteger(f.duration)||!(f.duration===-1||f.duration>0||geneSource&&f.duration===0)||p?.function_1!==1)return null;
  const resolveChildren=(list,allowTargets)=>{
    if(!Array.isArray(list)||!list.length)return null;
    const out=[];
    for(const {fields:e}of list){
      const ref=e?.targetElementUID;
      const child=!ref?.null&&objects.find(row=>row.source.assetPath===ref?.assetPath&&row.source.localId===ref?.localId);
      const receiver=e?.targetType?.rawValue;
      if(!child||e.effectType?.rawValue!==0||!allowTargets.includes(receiver)||
          e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||
          ['param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0))return null;
      const cf=child.data.fields;
      let kind=null;
      if(supportsCnNativeActorPropertySource(child,1,null,battleActive&&CN_PET_BATTLE_CLEAR_POLICY,formulas,true,!!geneSource))kind='property';
      else if(child.source.type==='ConfigTBuffElementParams')kind='buff';
      else if(geneSource&&[47,50].includes(f.triggerParam1)&&child.source.type==='ConfigTTriggerElementParams'&&
          cf.triggerType.rawValue===1&&cf.triggerParam1===13)
        kind='pending-trigger';
      else if(geneSource&&receiver===0&&child.source.type==='ConfigTImmuneElementParams'&&
          cf.immuneType.rawValue===1&&cf.elementImmuneType.rawValue===1&&cf.immuneLayerType.rawValue===1&&
          cf.destroySelf===1&&cf.elementDataList.length)
        kind='timed-specific-filter';
      else if(geneSource&&receiver===0&&child.source.type==='ConfigTDamageElementParams'&&
          cf.damageType.rawValue===6&&cf.damageSourceType.rawValue===1&&cf.formulaParams.fields.function_2===108)
        kind='pet-gene-self-damage';
      else if(geneSource&&receiver===19&&child.source.type==='ConfigTConditionalSelectionElementParams'&&
          cf.conditionalSelectionType.rawValue===1&&cf.executeTargetType.rawValue===0&&cf.snapshot===false)
        kind='pet-gene-selection';
      else if(fixedPassive&&[1,19].includes(receiver)&&child.source.type==='ConfigTConditionalSelectionElementParams'&&
          cf.conditionalSelectionType?.rawValue===1&&cf.executeTargetType?.rawValue===0&&cf.snapshot===false)
        kind='pet-fixed-selection';
      else if(fixedPassive&&[1,19].includes(receiver)&&(
          ['ConfigTDotDamageElementParams','ConfigTControlElementParams','ConfigTTriggerElementParams'].includes(child.source.type)||
          child.source.type==='ConfigTDamageElementParams'&&cf.damageType?.rawValue===9&&cf.damageSourceType?.rawValue===0&&
            cf.snapshot===false&&cf.recoverSP===0&&cf.petRecoverSP===0))
        kind='pet-fixed-target';
      else if(fixedBond&&child.source.type==='ConfigTTriggerElementParams'&&cf.triggerParam1===10&&
          cf.triggerTargetType?.rawValue===0&&cf.elementConfigId>=520174005&&cf.elementConfigId<=520174008)
        kind='pending-trigger';
      else if(fixedBond&&receiver===0&&child.source.type==='ConfigTSwitchSkillIndexElementParams'&&
          cf.subSkillIndex===1&&cf.duration>0&&cf.switchOriginalSkill===false)
        kind='fixed-pet-form-request';
      else if(child.source.type==='ConfigTSpElementParams'){
        if(geneSource&&receiver===0&&cf.recoverType.rawValue===3&&cf.cdRecoveryType.rawValue===1&&
            (live?[1,2].includes(cf.slot):cf.slot===-1)&&
            cf.stopSharing===true&&cf.shareType.rawValue===0&&cf.executeTargetType.rawValue===0&&cf.isLasting===false&&
            cf.snapshot===false&&cf.formulaParams.fields.function_1===1&&cf.formulaParams.fields.function_2===3)
          kind='pet-gene-cooldown';
        const ratioOfMaxSp=geneSource&&receiver===0&&petGeneMaxSpElement(child,formulas);
        const spNormalized=cf.maxCount===-1?{...child,data:{...child.data,fields:{...cf,maxCount:0}}}:child;
        if(ratioOfMaxSp||supportsCnOwnSpSource({element:spNormalized,formulas,soleActorSharingReference:true})||
            cf.shareType?.rawValue===2&&supportsCnOwnSpSource({element:spNormalized,formulas,teamSharingReference:true}))
          kind='actor-sp';
      }
      else if(child.source.type==='ConfigTImmuneElementParams'&&cf.elementImmuneType?.rawValue===4&&
          cf.immuneType?.rawValue===1&&cf.immuneLayerType?.rawValue===1&&cf.immuneCampType?.rawValue===0&&
          cf.destroySelf===-1&&cf.immuneElementTypes?.length)kind='timed-type-filter';
      else if(child.source.type==='ConfigTDamageElementParams'&&cf.damageType?.rawValue===5&&(
          fixedPassive&&cf.elementConfigId===510140302&&[15,16].includes(receiver)&&cf.snapshot===false&&
          cf.minimunHpValue===0&&cf.formulaParams?.fields?.function_1===1&&cf.formulaParams.fields.function_2===2&&cf.function_3===201||
          supportsCnOwnHealingSource({element:child,formulas,recipientMaxHpReference:cf.formulaParams?.fields?.function_2===108})))kind='actor-heal';
      if(!kind)return null;
      out.push({element:child,kind,effectTargetType:receiver});
    }
    return out;
  };
  const stayCondition=f.triggerConditionList?.length===1&&
    f.triggerConditionList[0]?.fields?.conditionParam1===8&&
    [0,1,2,3].includes(f.triggerConditionList[0]?.fields?.conditionParam2)&&
    !f.triggerConditionList[0]?.fields?.conditionParam3&&!f.triggerConditionList[0]?.fields?.conditionParam4&&
    !f.triggerConditionList[0]?.fields?.conditionParamList?.length?
    f.triggerConditionList[0].fields.conditionParam2:null;
  if(f.triggerType?.rawValue===0&&[0,1].includes(f.triggerParam1)&&f.triggerTargetType?.rawValue===0&&
      (!f.triggerConditionList?.length||stayCondition!=null)&&!f.zeroEffectList?.length&&
      Number.isSafeInteger(f.triggerParam2)&&f.triggerParam2>=0&&Number.isSafeInteger(f.triggerFrequency)&&f.triggerFrequency>=0){
    const children=resolveChildren(f.triggerEffectList,[0,8,11,15,16,...(geneSource?[19]:[])]);
    if(!children)return null;
    const loop=f.triggerParam1===1;
    const clock=createCnTimeLoopClock({intervalMs:f.triggerParam2,frequency:loop?f.triggerFrequency:1,timeExeFirstFrame:loop&&f.timeExeFirstFrame===true});
    return {nativePetExtendedTimer:true,timeEvent:true,eventType:null,children,
      ...(stayCondition!=null?{requiredSelfStayType:stayCondition}:{}),
      policy:loop?'source-pet-time-loop-extended-reference':'source-pet-time-once-extended-reference',
      update({deltaSeconds,selfStayTypeMatches=true}){
        const result=clock.update({deltaSeconds});
        const passed=result.attempted&&(stayCondition==null||selfStayTypeMatches);
        return {...result,passed,finished:result.attempted&&clock.complete()};
      }};
  }
  if(f.triggerType?.rawValue===2&&f.triggerTargetType?.rawValue===0&&f.zeroTriggerTargetType?.rawValue===0&&
      !f.zeroTriggerConditionList?.length&&!f.triggerEffectList?.length){
    const children=resolveChildren(f.zeroEffectList,[0,8,11,15,16]);
    return children?{nativePetInstant:true,children,policy:'source-pet-instant-extended-injection'}:null;
  }
  if(f.triggerType?.rawValue!==1)return null;
  const eventType=f.triggerParam1,mode=f.triggerConditionType?.rawValue;
  if((eventType===47||geneSource&&eventType===50)&&battleActive&&f.triggerTargetType?.rawValue===0&&
      !f.triggerConditionList?.length&&!f.zeroEffectList?.length){
    const children=resolveChildren(f.triggerEffectList,[0,8,11,15,16]);
    return children?{nativePetBattleEntry:true,eventType,children,
      policy:eventType===47?'source-pet-enter-battle-extended-reference':'source-kibo-battle-enter-excluded-in-fixed-boss'}:null;
  }
  if(eventType===34&&f.triggerTargetType?.rawValue===0&&!f.triggerConditionList?.length&&!f.zeroEffectList?.length){
    const children=resolveChildren(f.triggerEffectList,[0,8,11,15,16]);
    if(!children)return null;
    return {...createCnEventTriggerController({f,eventType:34,matches:event=>event.eventType===34,effects:children}),
      nativePetSwitchEnter:true,eventType:34,children,policy:'source-pet-switch-enter-reference'};
  }
  if(![0,1].includes(mode)||!Number.isSafeInteger(f.triggerCounter)||f.triggerCounter< -1||
      !Number.isSafeInteger(f.triggerIntervalTimes)||f.triggerIntervalTimes<0||!Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||
      f.zeroEffectList?.length&&!(geneSource&&eventType===13))return null;
  const conditions=f.triggerConditionList??[];
  const evalConds=predicate=>!conditions.length||(mode===0?conditions.every(predicate):conditions.some(predicate));
  const supportedCondition=c=>(geneSource||fixedPassive)&&c.conditionParam1===10000&&c.conditionParam2===200001;
  const bondCondition=c=>fixedBond&&([7,13].includes(c.conditionParam1)||c.conditionParam1===10000&&c.conditionParam2===1007);
  if(fixedBond&&eventType===10&&f.triggerTargetType?.rawValue===0&&conditions.length&&
      conditions.every(({fields:c})=>bondCondition(c)&&!c.conditionParam3&&!c.conditionParam4&&!c.conditionParamList?.length)){
    const children=resolveChildren(f.triggerEffectList,[0]);
    if(!children)return null;
    const matches=event=>evalConds(({fields:c})=>c.conditionParam1===13?
      event.nativeElementGet?.elementId===c.conditionParam2:event.testFixedBondCondition(c,p.formulaParamValues));
    return {...createCnEventTriggerController({f,eventType,matches,effects:children}),
      nativeFixedPetGet:true,eventType,children,policy:'source-fixed-pet-bond-after-get-reference'};
  }
  if(geneSource&&eventType===13&&f.triggerTargetType.rawValue===0){
    const supportsHpConditions=list=>list.every(({fields:c})=>
      (c.conditionParam1===10||c.conditionParam1===10000&&[211,222,225,226].includes(c.conditionParam2))&&
      !c.conditionParam3&&!c.conditionParam4&&!c.conditionParamList.length);
    if(!supportsHpConditions(conditions)||!supportsHpConditions(f.zeroTriggerConditionList))return null;
    const children=resolveChildren(f.triggerEffectList,[0,15,16,26]);
    const zeroChildren=f.zeroEffectList.length?resolveChildren(f.zeroEffectList,[0]):[];
    if(!children||!zeroChildren||f.zeroEffectList.length&&(f.zeroTriggerTargetType.rawValue!==0||f.timeExeFirstFrame))return null;
    const matches=event=>evalConds(({fields:c})=>event.matchesPetHpCondition(c));
    return {...createCnEventTriggerController({f,eventType,matches,effects:children}),
      nativePetHpChange:true,eventType,children,zeroChildren,conditions:f.zeroTriggerConditionList,
      zeroMode:f.zeroTriggerConditionType.rawValue,policy:'source-pet-hp-change-reference'};
  }
  if([5,6].includes(eventType)&&f.triggerTargetType?.rawValue===0&&(conditions.length||fixedBond)&&
      conditions.every(({fields:c})=>([5,11].includes(c.conditionParam1)||supportedCondition(c)||bondCondition(c))&&
        c.conditionParam2>0&&!c.conditionParam3&&!c.conditionParam4&&!c.conditionParamList?.length)){
    const children=resolveChildren(f.triggerEffectList,[0,3,8,11,15,16,...(geneSource||fixedPassive?[19]:[])]);
    if(!children)return null;
    const matches=event=>evalConds(({fields:c})=>supportedCondition(c)?
      event.testPetRandomCondition(c.conditionParam2,p.formulaParamValues):
      bondCondition(c)?event.testFixedBondCondition(c,p.formulaParamValues):
      c.conditionParam1===5?event.skillId===c.conditionParam2:event.skillTags.includes(c.conditionParam2));
    return {...createCnEventTriggerController({f,eventType,matches,effects:children}),
      nativePetSkill:true,eventType,children,policy:'source-pet-skill-extended-injection'};
  }
  if(eventType===10&&[8,...(geneSource?[11]:[])].includes(f.triggerTargetType?.rawValue)&&conditions.length&&
      conditions.every(({fields:c})=>[8,13].includes(c.conditionParam1)&&c.conditionParam2>0&&!c.conditionParam3&&!c.conditionParam4&&!c.conditionParamList?.length)){
    const children=resolveChildren(f.triggerEffectList,[0,8,11,15,16]);
    if(!children)return null;
    const matches=event=>event.nativeElementGet?.holderKind==='hero'&&event.nativeElementGet.id===event.id&&
      evalConds(({fields:c})=>c.conditionParam1===8?event.nativeElementGet.elementTypes.includes(c.conditionParam2):event.nativeElementGet.elementId===c.conditionParam2);
    return {...createCnEventTriggerController({f,eventType:10,matches,effects:children}),
      nativePetOwnerElementGet:true,nativePetTeamElementGet:f.triggerTargetType.rawValue===11,eventType:10,children,
      policy:f.triggerTargetType.rawValue===11?'source-pet-team-after-element-get-reference':'source-pet-owner-after-element-get-reference'};
  }
  if([1,2,25].includes(eventType)&&f.triggerTargetType?.rawValue===0&&
      conditions.every(({fields:c})=>([8,11].includes(c.conditionParam1)||geneSource&&c.conditionParam1===2||supportedCondition(c))&&
        c.conditionParam2>0&&!c.conditionParam3&&!c.conditionParam4&&!c.conditionParamList?.length)){
    const children=resolveChildren(f.triggerEffectList,[0,8,11,15,16,...(geneSource?[2]:[]),
      ...(fixedPassive?[1,19]:eventType===2?[19]:[])]);
    if(!children||children.some(child=>!fixedPassive&&child.effectTargetType===19&&child.kind!=='property'))return null;
    const matches=event=>Boolean(event.nativePetDamage)&&evalConds(({fields:c})=>{
      if(supportedCondition(c))return event.testPetRandomCondition(c.conditionParam2,p.formulaParamValues);
      if(c.conditionParam1===2)return c.conditionParam2===14&&event.nativePetDamage.targetId===enemyId;
      return c.conditionParam1===11?event.skillTags?.includes(c.conditionParam2):event.tags?.includes(c.conditionParam2);
    });
    return {...createCnEventTriggerController({f,eventType,matches,effects:children}),
      nativePetDamageListener:true,petDamage:true,actualSettlementOnly:true,damageElementIds:[],eventType,children,
      policy:'source-pet-damage-event-reference'};
  }
  return null;
}

// Replay admitted source occurrences into the existing effect timeline. This
// is a declared empty-initial-state reference, not an inferred client state.
export function compileCnNativeLayerState({scenario,binding,bound,baseCommands=[],immunityWindows=[],elementWindows=[],actionExecutionPlan,loadoutElements,actorHpBaselines={},actualOwnerReceipts=[],abyssEnvironment=null}={}){
  const policy=binding?.nativeLayerState;
  if(policy?.policy!=='declared-empty-source-effect-reference'||policy.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      !Array.isArray(policy.actorIds)||scenario.actors.some(actor=>!policy.actorIds.includes(actor.id)))
    throw new Error('CN native layer queries require declared initial actor effect state');
  const actorById=new Map(scenario.actors.map(row=>[row.id,row]));
  const formulaIndex=getCnFormulaIndex(binding.formulas);
  const petRuntime=binding.nativePetCommands,petInstances=petRuntime?.instances??new Map();
  const petBattleProperty=event=>event.fixedBattleReference?.battleActive===true&&petRuntime?.casts.has(event.nativePetCastId);
  const readElementalMask=entityId=>{
    // Player's ElementProperty starts with no bits. Local copies check each
    // Hero or Pet's own mask, independently of the owning Player container.
    if(sourcePlayer&&entityId===sourcePlayer.id)return 0;
    const pet=petInstances.get(entityId),actor=actorById.get(entityId);
    const hero=publicBetaHeroById.get(actor?.characterId);
    const packed=pet?.source.pet.element;
    const elements=typeof packed==='string'&&/^\d+(?:\|\d+)*$/.test(packed)?packed.split('|').map(Number):
      hero?[hero.elementId,...(hero.subElementId==null?[]:[hero.subElementId])]:null;
    if(elements?.length&&elements.every(id=>Number.isSafeInteger(id)&&id>=0&&id<32))
      return elements.reduce((mask,id)=>mask|1<<id,0);
  };
  const lockedPetEnemyAt=(instanceId,event)=>{
    const cast=[...(petRuntime?.casts.values()??[])].findLast(cast=>cast.instanceId===instanceId&&cast.sourceLockTargetId&&
      before({timeMs:cast.startedAtMs,sourceSequencePath:cast.startSequencePath},event.timeMs,event.sourceSequencePath));
    return cast?.sourceLockTargetId??null;
  };
  const readActiveSkillTags=(instanceId,event)=>{
    const current=[...(petRuntime?.casts.values()??[])].find(cast=>!cast.passive&&cast.instanceId===instanceId&&
      before({timeMs:cast.startedAtMs,sourceSequencePath:cast.startSequencePath},event.timeMs,event.sourceSequencePath)&&
      (cast.stopAtMs===null||!before({timeMs:cast.stopAtMs,sourceSequencePath:cast.stopSequencePath},event.timeMs,event.sourceSequencePath)));
    return current?String(current.logic.skillTag).split('|').map(Number):[];
  };
  const petsByOwner=new Map([...petInstances.values()].map(pet=>[pet.ownerActorId,pet]));
  const petElementOrder=new Map([...petInstances.keys()].map((id,index)=>[id,scenario.actors.length+index]));
  const initialControlledActorId=binding.playerControlState?.initialActorId??scenario.actors[0]?.id??null;
  const petFieldTimeline=new Map([...petInstances.entries()].map(([petId,pet])=>[petId,{
    startPresent:pet.ownerActorId===initialControlledActorId,
    events:(petRuntime?.report?.fieldEvents??[]).filter(row=>row.nativePetInstanceId===petId),
  }]));
  const abyssTriggerChains=Array.isArray(abyssEnvironment?.actorTriggerChains)?abyssEnvironment.actorTriggerChains:[];
  const abyssTriggerStates=abyssTriggerChains.map(chain=>({chain,armedUntilByActor:new Map(),cooldownUntilByActor:new Map(),stacksByActor:new Map()}));
  const nativeOwnedLoadouts=scenario.actors.flatMap(actor=>(actor.cnCultivationAttributes?.loadout?.resolvedEffects??[]).flatMap(activation=>{
    const {roots,numbered}=resolveCnNativeLoadoutTriggerPlan(activation.profile,binding.targetElementState,{hasCompanion:petsByOwner.has(actor.id)});
    return roots.length?[{actorId:actor.id,activation,roots,numbered}]:[];
  }));
  const scopedLoadouts=scenario.actors.flatMap(actor=>(actor.cnCultivationAttributes?.loadout?.resolvedEffects??[])
    .filter(activation=>activation.profile.nativeFixedSceneEffects||activation.fixedSceneLoadoutReference?.alreadyInField)
    .map(activation=>({actorId:actor.id,activation})));
  const petSkillLogicRows=[...new Map([...petInstances.values()].flatMap(pet=>pet.source.sourceTables.skillsub_logic)
    .map(row=>[row.skillId,row])).values()];
  const fixedScene= scenario.sourceProject?.metadata?.cnBossScenario,scope=binding.fixedSceneLoadoutReference;
  if(scopedLoadouts.length&&!(scope?.policy===CN_FIXED_SCENE_LOADOUT_POLICY&&scope.scopeId===fixedScene?.scopeId&&scope.petInstanceCount===petInstances.size&&
      fixedScene.enemyAttacks===false&&fixedScene.enemyMoves===false&&fixedScene.defaultHit===true&&
      scope.actorIds?.length===scenario.actors.length&&scenario.actors.every(actor=>scope.actorIds.includes(actor.id))&&
      scopedLoadouts.every(({activation})=>activation.fixedSceneLoadoutReference?.policy===scope.policy&&
        activation.fixedSceneLoadoutReference.scopeId===scope.scopeId&&activation.fixedSceneLoadoutReference.petInstanceCount===petInstances.size&&
        (!activation.fixedSceneLoadoutReference.alreadyInField||scenario.actors.length===1&&!binding.playerControlState))))
    throw new Error('这组装配只绑定到当前不攻击的固定 Boss 与实际搭档声明');
  const nativeAccumulatedLoadouts=scenario.actors.flatMap(actor=>(actor.cnCultivationAttributes?.loadout?.resolvedEffects??[])
    .filter(a=>a.profile.nativeAccumulatedConsume?.policy==='source-controlled-hero-shared-consume-reference')
    .flatMap(activation=>activation.profile.nativeAccumulatedConsume.rootSources.map(rootSource=>({actorId:actor.id,activation,rootSource}))));
  const stayCheckedOwners=new Set(scenario.actors.filter(actor=>(actor.cnCultivationAttributes?.loadout?.resolvedEffects??[])
    .some(a=>a.profile.rules?.some(r=>r.conditions.some(c=>c.conditionParam1===14)))).map(actor=>actor.id));
  const hasNativeOwnerConditions=scenario.actors.some(a=>a.cnCultivationAttributes?.loadout?.resolvedEffects.some(e=>
    (e.profile.nativeOwnerQuerySources?.length||e.profile.nativeAfterSkillProperty)&&e.profile.rules?.some(r=>[1,6].includes(r.eventType))));
  const hasNativeAfterDamageProperties=scenario.actors.some(a=>a.cnCultivationAttributes?.loadout?.resolvedEffects.some(e=>
    e.profile.nativeAfterDamageProperty?.policy==='source-after-damage-self-property-reference'||e.profile.nativeOwnedBuff?.policy==='source-self-owned-buff-after-damage-reference'));
  const loadoutDefinitions=loadoutElements?.catalog?.nativeElementDefinitions??[],
    needsMergedLoadout=loadoutDefinitions.length&&(nativeOwnedLoadouts.length||nativeAccumulatedLoadouts.length||scopedLoadouts.length||scenario.actors.some(a=>a.cnCultivationAttributes?.loadout?.resolvedEffects.some(e=>
      e.profile.rules?.some(r=>r.eventType===10)||e.profile.nativeOwnerQuerySources?.length||e.profile.nativeAfterSkillProperty||e.profile.nativeAfterDamageProperty||
      e.profile.nativeOwnedBuff?.policy==='source-self-owned-buff-after-damage-reference'))),
    objects=needsMergedLoadout?mergeCnImmutableSourceObjects(binding.objects,loadoutDefinitions):binding.objects,
    immutable=isCnIndexedSourceObjects(objects);
  let sourceIndex=immutable?nativeLayerSourceIndexes.get(objects):null;
  if(!sourceIndex){
    const nodes=new Map();
    const elementsById=new Map();
    const entityEffectNodes=new Map();
    const trackGroupObjects=[];
    const damageElements=[];
    const buffOrStackElementIds=new Set();
    const stackElementIds=new Set();
    const immunityByElementType=new Map();
    const immunityByTag=new Map();
    for(const object of objects){
      nodes.set(`${object.source.assetPath}|${object.source.localId}`,object);
      const f=object.data?.fields;
      const id=f?.elementConfigId;
      if(!elementsById.has(id))elementsById.set(id,[]);
      elementsById.get(id).push(object);
      entityEffectNodes.set(id,object);
      const srcType=object.source.type;
      if(srcType==='ConfigTDamageElementParams')damageElements.push(object);
      if(srcType==='ConfigTBuffElementParams'||srcType==='ConfigTStackElementParams')buffOrStackElementIds.add(id);
      if(srcType==='ConfigTStackElementParams')stackElementIds.add(id);
      if(supportsCnNativeTrackGroupSource(object))trackGroupObjects.push(object);
      const tags=f?.types;
      if(f&&!(tags?.includes(10000)||tags?.includes(501))){
        const et=f.elementType?.rawValue;
        let etList=immunityByElementType.get(et);
        if(!etList){etList=[];immunityByElementType.set(et,etList);}
        etList.push(object);
        if(tags?.length){
          for(let ti=0;ti<tags.length;ti++){
            const tag=tags[ti];
            if(tag===22&&srcType!=='ConfigTDamageElementParams')continue;
            let tList=immunityByTag.get(tag);
            if(!tList){tList=[];immunityByTag.set(tag,tList);}
            if(tList[tList.length-1]!==object)tList.push(object);
          }
        }
      }
    }
    sourceIndex={nodes,elementsById,entityEffectNodes,trackGroupObjects,damageElements,buffOrStackElementIds,stackElementIds,mutationIdsCache:new WeakMap(),immunityByElementType,immunityByTag};
    if(immutable)nativeLayerSourceIndexes.set(objects,sourceIndex);
  }
  const {nodes,elementsById,entityEffectNodes,trackGroupObjects,damageElements,buffOrStackElementIds,stackElementIds,mutationIdsCache,immunityByElementType,immunityByTag}=sourceIndex;
  const scopeExclusions=new Map();
  for(const {activation} of scopedLoadouts){
    const program=activation.profile.nativeFixedSceneEffects;
    if(!program)continue;
    if(program.skillDefinition?.id!==activation.skillId||!program.elementSources.every(ref=>
        nodes.get(`${ref.assetPath}|${ref.localId}`)?.source.type===ref.type))
      throw new Error('固定场景装配的当前原生定义不完整');
    const exclusions=new Map();
    for(const row of program.excluded){
      const key=`${row.source.assetPath}|${row.source.localId}`,element=nodes.get(key),f=element?.data.fields;
      const target=f?.triggerTargetType?.rawValue,targets=f?.triggerEffectList?.map(e=>e.fields.targetType?.rawValue),
        pet=target=>target===9||target===13,event=f?.triggerType?.rawValue===1?f.triggerParam1:null;
      const valid=element?.source.type==='ConfigTTriggerElementParams'&&targets?.length>0&&(
        row.reason==='pet-listener-without-receiver'&&event!=null&&pet(target)||
        row.reason==='pet-effects-without-receiver'&&target===0&&targets.every(pet)||
        row.reason==='pet-effect-suffix-without-receiver'&&target===0&&[5,6].includes(event)&&
          row.keptEffectCount>0&&row.keptEffectCount<targets.length&&targets.slice(0,row.keptEffectCount).every(t=>!pet(t))&&targets.slice(row.keptEffectCount).every(pet)||
        row.reason==='enemy-does-not-attack'&&target===0&&event===4||
        row.reason==='parry-success-excluded'&&target===0&&event===10&&f.triggerConditionType?.rawValue===0&&
          f.triggerConditionList.some(c=>c.fields.conditionParam1===13&&c.fields.conditionParam2===62));
      if(!valid||exclusions.has(key))throw new Error('固定场景装配排除条件与当前来源不符');
      exclusions.set(key,row);
    }
    scopeExclusions.set(activation,exclusions);
  }
  const scopedExclusion=(event,element)=>element?scopeExclusions.get(event.loadoutActivation)?.get(`${element.source.assetPath}|${element.source.localId}`):null;
  const parryExcluded=scopedLoadouts.some(({activation})=>activation.profile.nativeFixedSceneEffects?.excluded.some(r=>r.reason==='parry-success-excluded'));
  const commands=[...baseCommands],buffCommands=[],layerCommands=[],commonMarkGains=[],commonMarkConsumptions=[],markExecutions=[],consumePackEvents=[],sourceDamageEvents=[],shieldEvents=[],journal=[],buffJournal=[],healingApplications=[],unhandled=[],unknown=[],skillIndexEvents=[];
  const nativeLoadoutEvents=[],elementGetOwners=new Set();
  const actorAreas=new Map(),inFieldActors=new Set(),acquisitionEventTypes=new Set(),markerGetOwners=new Set(),markerStayOwners=new Set();let areaOrdinal=0;
  const eventSample=binding.randomSource?.policy==='seeded-reference'?createCnElementReferenceRandom(binding.randomSource.seed):null;
  // Normal combat uses BuffService's synchronized MyRandom for Hero
  // elements; the Enemy ProbabilitySelector instead reads Unity Random.
  // Keep a separate seeded reference stream even when replay adds receipts.
  const enemyBehaviorSample=eventSample?createCnElementReferenceRandom((binding.randomSource.seed^0x454e4d59)>>>0||1):null;
  let timeline;
  const queryCommands=[];
  const consumeCounts=new Map(),nativeSpApplications=[],petGeneSpRecoveries=[],petGeneCooldownAdjustments=[],cooldownModifications=[],playerShieldHistory=[],playerShieldInstances=new Map();let shieldOrdinal=0;
  const timedElementFilters=[],accumulatedListeners=new Map();
  const coffinAgents=new Map(),nativeCoffinCasts=[],coffinCastById=new Map(),coffinDamageListeners=[];
  const nativeEnemyAgents=new Map(),nativeEnemyJournal=[],nativeEnemyCasts=[],nativeEnemySkillSubscriptions=new Map(),nativeEnemyOwnEffects=[],nativeEnemyTargetEvents=[],enemyDamageListeners=[],nativeEnemyBulletRuns=[],nativeEnemyFreezeRequests=[];
  const nativeElementUpdateOrders=new Map();
  const friendlyItemSteps=new Map(),entityHealingJournal=[],entityHealingStates=new Map();
  const registerElementUpdateOrder=id=>{if(!nativeElementUpdateOrders.has(id))nativeElementUpdateOrders.set(id,scenario.actors.length+nativeElementUpdateOrders.size);
    return nativeElementUpdateOrders.get(id);};
  const flushEntityEffects=entry=>{
    if(!entry.propertyEffects)return;
    for(const record of entry.propertyEffects.journal.slice(entry.propertyJournalCursor??0)){
      const element=entityEffectNodes.get(record.elementId),property=element?.source.type==='ConfigTChangePropertyElementParams';
      let kind=record.kind;
      if(kind==='target-property-apply'){kind='native-property-layer-injection';entry.propertyApplications.set(record.elementId,record);}
      else if(kind==='target-element-remove'&&property)kind='native-owned-property-remove';
      else if(kind==='target-mutually-exclusive-replaced')kind='native-mutually-exclusive-buff-replaced';
      else if(kind==='target-mutually-exclusive-rejected')kind='native-mutually-exclusive-buff-rejected';
      else kind=`native-entity-${kind}`;
      const propertyChange=property&&['native-property-layer-injection','native-owned-property-remove'].includes(kind);
      const original=propertyChange?entry.propertyApplications.get(record.elementId):null;
      journal.push({...record,id:`${entry.request.instanceId}:${record.id}`,kind,targetEntityId:entry.request.instanceId,
        instanceId:entry.request.instanceId,nativeEntityKind:'enemy',ownerActorId:entry.request.actorId,
        ...(propertyChange?{attributeId:element.data.fields.attributeID.rawValue,effectName:original?.effectName,valueRaw:original?.valueRaw,
          sourceKey:original?.sourceKey,levelBinding:original?.levelBinding,layerCount:1,applied:true,combineType:element.data.fields.combineType.rawValue}:{}),
        ...(kind==='native-owned-property-remove'?{sourcePolicy:record.parentRemovalReason??record.reason}: {})});
    }
    entry.propertyJournalCursor=entry.propertyEffects.journal.length;
  };
  const entityModifiersAt=(entry,event)=>{
    const globalEffects=resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:entry.request.instanceId,
      calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath});
    if(entry.propertyEffects){entry.propertyEffects.advance(event);flushEntityEffects(entry);}
    if(entry.propertyEffects&&entry.propertyCommandCount!==entry.propertyEffects.commands.length){
      entry.propertyCommandCount=entry.propertyEffects.commands.length;
      entry.propertyTimeline=createEffectRuntimeTimeline({scenario:entry.propertyScenario,generatedCommands:entry.propertyEffects.commands});
    }
    const localEffects=entry.propertyEffects?resolveActiveEffectsAt(entry.propertyTimeline,event.timeMs,{targetKind:'enemy',targetId:entry.request.instanceId,
      calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath}):[];
    const modifiers=[...localEffects,...globalEffects].flatMap(effect=>(effect.modifiers??[]).map(modifier=>({
        ...modifier,valueRaw:modifier.valueRaw*(modifier.scaleWithStacks?effect.stacks:1),effectId:effect.effectId,
        sourceActorId:effect.sourceActorId,sourceActionId:effect.sourceActionId,sourceIdentity:effect.sourceIdentity})));
    for(const modifier of modifiers)if(modifier.kind!=='battle-property'||modifier.propertyTags?.length||modifier.calculationCondition||
        !['dynamicPercent','dynamicExtra'].includes(modifier.bucket)||![1,3,7,8,21,29,105,107,222,229,230,...Array.from({length:10},(_,i)=>51+i)].includes(modifier.attributeId))
      throw new Error('Enemy友方Buff的非伤害属性接收尚未接入');
    return modifiers.filter(modifier=>modifier.valueRaw!==0);
  };
  const nativeCoffinPrograms={events:[],spawns:[],receipts:[],unhandled:[]};
  const nativeCoffinBulletRuns=[];
  const nativeCoffinFreezeRequests=[];
  const triggeredTargetEvents=[],nativePassiveCasts=[],nativePassivePrograms={events:[],receipts:[],unhandled:[],journal:[],freezeRequests:[]},activePassivePlayers=new Map();
  const passiveFeedback=binding.passiveFreezeFeedback;
  const createEntityWorld=({entityFlags,initialTimeMs=0,executionEntityId,executionEntityType})=>createCnSharedFreezeWorld({entityFlags,initialTimeMs,
    timeScaleClock:policy.updateClock?.worldTimeScale,readEntityTimeReference:({kind,id})=>{
      // Native ECampType / EEntityType enum indices, not hit-query masks.
      const entityType=kind==='bullet'?20:kind==='enemy'?14:scenario.actors.some(actor=>actor.id===id)?1:petInstances.has(id)?11:
        id===executionEntityId?executionEntityType:null;
      if(entityType==null)throw new Error('CN native clock entity identity is not bound');
      return {campType:kind==='enemy'?1:2,entityType};
    }});
  const passiveWorld=binding.triggeredPassivePrograms?.length&&passiveFeedback?
    createEntityWorld({entityFlags:passiveFeedback.entityFlags}):null;
  let passiveWorldPhase;const passiveUpdates=new Set();
  const sourcePlayer=policy.sourcePlayer;
  const teamPlayer=sourcePlayer?.policy==='source-team-controlled-player-no-incoming-reference'&&binding.playerControlState;
  const requireSourcePlayer=actorId=>{
    const admitted=teamPlayer?sourcePlayer.actorIds.includes(actorId)&&scenario.actors.some(actor=>actor.id===actorId):
      sourcePlayer?.policy==='single-observed-controlled-player-no-incoming-reference'&&sourcePlayer.actorId===actorId&&scenario.actors.length===1;
    if(!admitted||sourcePlayer.initialElementState!=='declared-empty'||!sourcePlayer.id||sourcePlayer.id===actorId)
      throw new Error('SourcePlayer共享状态需要明确的主控玩家与空初态');
    return sourcePlayer;
  };
  const playerHeroIds=player=>teamPlayer?player.actorIds:[player.actorId];
  const livingHeroRecipients=player=>resolveCnLocalHeroRecipients(scenario.actors,{
    actorIds:player?playerHeroIds(player):undefined,actorHpBaselines});
  const effects=()=>{
    if(!timeline){
      while(queryCommands.length<commands.length)queryCommands.push(snapshotEffectRuntimeQueryCommand(commands[queryCommands.length]));
      timeline=createEffectRuntimeTimeline({scenario,actionExecutionPlan,generatedCommands:queryCommands,captureEventEvidence:false});
    }
    return timeline;
  };
  const readActorPermanentQ16=(actorId,attributeId,defaults)=>{
    const petValue=petInstances.get(actorId)?.panel.get(attributeId);
    if(Number.isFinite(petValue))return qFromFloat(petValue);
    const actor=scenario.actors.find(row=>row.id===actorId),panel=actor?.cnCultivationAttributes??actor?.cnProtocolAttributes??actor?.cnReferenceAttributes;
    const property=panel?.attributes.find(row=>row.id===attributeId);
    const fallback=defaults?.[attributeId];
    if(!property&&!Number.isFinite(fallback)||property&&![property.baseValue,property.percent,property.extraValue].every(Number.isFinite))return undefined;
    return property?qMax(0n,qAdd(qMul(qFromFloat(property.baseValue),qAdd(qFromInt(1),qFromFloat(property.percent))),qFromFloat(property.extraValue))):qFromFloat(fallback);
  };
  const resolveActorUntaggedAttributeQ16=(actorId,attributeId,activeEffects)=>{
    const raw=readActorPermanentQ16(actorId,attributeId,policy.healingPropertyDefaults);
    if(raw===undefined)return undefined;
    let percent=0,extra=0;
    for(const effect of activeEffects)
      for(const modifier of effect.modifiers??[]){
        if(modifier.attributeId!==attributeId||modifier.propertyTags?.length||modifier.calculationCondition)continue;
        const value=modifier.valueRaw*(modifier.scaleWithStacks?effect.stacks:1);if(modifier.bucket==='dynamicPercent')percent+=value;else extra+=value;}
    return qAdd(qMul(raw,qAdd(qFromInt(1),qDiv(qFromFloat(percent),qFromInt(10000)))),qFromFloat(extra));
  };
  const readActorAttributeAt=(actorId,attributeId,creation)=>{
    const result=resolveActorUntaggedAttributeQ16(actorId,attributeId,resolveActiveEffectsAt(effects(),creation.timeMs,
      {targetKind:'actor',targetId:actorId,calculatorOnly:true,settlingSourceSequencePath:creation.sourceSequencePath}));
    if(result===undefined)return undefined;
    return attributeId===5?Math.trunc(qToNumber(result)):qToNumber(result);
  };
  const healNativeEntity=(event,entry,kind)=>{
    const pet=kind==='pet',id=pet?entry.id:entry.request.instanceId;
    const actorId=pet?id:entry.request.actorId;
    if(!entityHealingStates.has(id)){
      const snapshot=kind==='enemy'?entry.agent.snapshot().attributeSnapshot:null;
      const initialAttribute=propertyId=>pet?entry.panel.get(propertyId)??policy.healingPropertyDefaults?.[propertyId]:
        readActorAttributeAt(actorId,propertyId,entry.request);
      const pendingIds=[5,23,24].filter(propertyId=>kind==='enemy'?!snapshot.attributes.some(row=>row.id===propertyId):
        !Number.isFinite(initialAttribute(propertyId)));
      if(pendingIds.length){unhandled.push({id:event.id,actorId:event.actorId,actionId:event.actionId,targetEntityId:id,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:event.element.data.fields.elementConfigId,type:event.element.source.type,
        unresolvedAttributeIds:pendingIds,reason:'native-entity-healing-attributes-incomplete'});return false;}
      const attrs=Object.fromEntries([5,23,24].map(propertyId=>[propertyId,kind==='enemy'?
        resolveCnEnemyAttribute({snapshot:entry.agent.snapshot().attributeSnapshot,source:entry.request.source,attributeId:propertyId}):
        initialAttribute(propertyId)]));
      if(![attrs[5],attrs[23],attrs[24]].every(Number.isFinite)||attrs[5]<=0)throw new Error(`友方实体治疗缺少出生生命与治疗属性：${actorId}/${id} 5=${attrs[5]},23=${attrs[23]},24=${attrs[24]}`);
      entityHealingStates.set(id,{maxHp:attrs[5],currentHp:attrs[5],attributes:attrs});
    }
    const state=entityHealingStates.get(id),f=event.element.data.fields,p=f.formulaParams.fields;
    let receivedHealingUp=state.attributes[24]/10000;
    for(const effect of resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:id,calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath}))
      for(const m of effect.modifiers??[]){
        if(m.attributeId===5&&m.valueRaw!==0)throw new Error('NPC动态MAXHP与治疗生命状态尚未绑定');
        if(m.attributeId!==24)continue;
        if(m.propertyTags?.length||m.calculationCondition||!['dynamicExtra','dynamicForce'].includes(m.bucket))throw new Error('NPC被治疗属性桶尚未绑定');
        const raw=m.valueRaw*(m.scaleWithStacks?effect.stacks:1)/10000;
        receivedHealingUp=m.bucket==='dynamicForce'?raw:receivedHealingUp+raw;
      }
    const created={timeMs:event.emitterCreatedAtMs,sourceSequencePath:event.emitterCreatedSourceSequencePath};
    const healerId=pet?event.selfEntityId:event.actorId;
    const healingUp=readActorAttributeAt(healerId,23,pet?event:created);
    if(!Number.isFinite(healingUp))throw new Error('施法Item治疗缺少出生时治疗增幅');
    const program=binding.formulas.find(program=>program.id===p.function_2);
    const formula=evaluateCnNativeFormula({program,parameters:p.formulaParamValues,resolveProperty:item=>{
      if(item.targetType===3&&item.typeInt===5&&item.prefix===1&&item.customInt===4&&!item.isFilter){
        const sourceId=event.sourceEntityId??event.actorId;
        const raw=readActorPermanentQ16(sourceId,5);
        const maxHp=raw===undefined?actorHpBaselines[sourceId]?.maxHp:qToNumber(raw);
        if(!Number.isFinite(maxHp))throw new Error('NPC友方治疗缺少Source常驻生命上限');
        return maxHp;
      }
      if(pet&&item.targetType===1&&[1,5].includes(item.typeInt)&&item.prefix===1&&item.customInt===0&&!item.isFilter){
        const attribute=readActorAttributeAt(healerId,item.typeInt,event)??(item.typeInt===5?actorHpBaselines[healerId]?.maxHp:undefined);
        if(!Number.isFinite(attribute))throw new Error('奇波治疗缺少实际施加者的攻击力或生命上限');
        return attribute;
      }
      if(pet&&petInstances.has(event.sourceEntityId)&&item.targetType===3&&item.typeInt===-19&&
        item.prefix===1&&item.customInt===0&&!item.isFilter){
        const grade=event.healingExecutionPolicy==='source-fixed-pet-attack-heal-reference'?0:event.sourceHeroGrade;
        if(!Number.isInteger(grade)||grade<0||grade>6)throw new Error('奇波治疗缺少实际来源的弦阶操作数');
        return grade;
      }
      if(item.targetType!==2||item.typeInt!==5||item.prefix!==1||item.customInt!==0||item.isFilter)throw new Error('NPC友方治疗需要真实目标MAXHP公式');
      return state.maxHp;
    }});
    const calculation=calculateCnHealing({baseHealing:formula.value,currentHp:state.currentHp,maxHp:state.maxHp,
      healingUp:healingUp/10000,receivedHealingUp,systemHeal:f.types?.includes(10000)??false,hpProtectionPolicy:'none',miscellaneous:1,
      miscellaneousApplies:!CN_NATIVE_MISCELLANEOUS_BLOCKED_FORMULA_IDS.includes(program.id)});
    const applied=Math.min(calculation.value,state.maxHp-state.currentHp),before=state.currentHp;state.currentHp+=applied;
    if(pet&&applied>0)publishPetHpChange(event,id,state);
    entityHealingJournal.push({hitKey:event.id,actorId:id,targetEntityId:id,sourceActorId:event.actorId,actionId:event.actionId,
      timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,sourceInstanceId:event.sourceEmitterInstanceId,
      ...(event.nativePetCastId?{nativePetHealingCastId:event.nativePetCastId,nativePetHealingInstanceId:event.nativePetInstanceId}:{}),
      ...(event.sourceTimeTrigger?{timeTrigger:event.sourceTimeTrigger}:{}),
      nativeEntityKind:kind,beforeHp:before,afterHp:state.currentHp,maxHp:state.maxHp,generated:calculation.generated,
      requestedHealing:calculation.value,appliedHealing:applied,overHeal:calculation.overHeal,formula,trace:calculation.trace,
      hpPolicy:'source-created-full-hp-no-incoming-reference'});
    if(event.levelBinding)entityHealingJournal.at(-1).levelBinding=event.levelBinding;
    return true;
  };
  const commonMarkById={150:'fire',250:'thunder',350:'ice',450:'dark',550:'wood',650:'earth',750:'wind',850:'water',950:'light'};
  const readSharedMarkCount=(element,timeMs,sourceSequencePath)=>{
    if(element==='wind'){
      if(policy.initialWindCount!==0||binding.commonMarkAcquisition!==true)
        throw new Error('CN native wind layer query requires declared shared empty mark state');
      const gains=[...(bound.commonMarkGains??[]),...commonMarkGains].filter(gain=>gain.element==='wind'&&before(gain,timeMs,sourceSequencePath)&&
        !actionExecutionPlan?.actions?.some(action=>(action.actionId??action.id)===gain.actionId&&action.execute===false));
      const clock=policy.sharedMarkClock,scope=clock?{...scenario,time:{...scenario.time,durationMs:timeMs}}:scenario;
      const wind=compileCnWindMarkGains({scenario:scope,gains,petRuntime,binding:{policy:clock?'source-admitted-with-stack-decay-reference':'admitted-acquisition-before-first-decay',
        ...(clock?{clock,endSourceSequencePath:sourceSequencePath}:{}),initialWindCount:0,
        storageScope:'team',admissionById:Object.fromEntries(gains.map(gain=>[gain.id,true]))},
        playerSwitchState:binding.playerControlState,
        requests:(bound.windConsumeRequests??[]).filter(event=>!skipped.has(event.actionId)&&before(event,timeMs,sourceSequencePath)),
        consumptions:commonMarkConsumptions.filter(event=>event.element==='wind'&&before(event,timeMs,sourceSequencePath))});
      return wind.transitions.at(-1)?.count??0;
    }
    const initial=policy.initialCommonCounts?.[element]??(element==='fire'?policy.initialFireCount:element==='thunder'?policy.sourceConsumePacks?.initialThunderCount:undefined);
    if(initial!==0||!(binding.simpleCommonAcquisition||element==='thunder'&&binding.commonMarkAcquisition))
      throw new Error('通用共鸣层数查询需要声明共享空初态');
    const gains=[...(bound.commonMarkGains??[]),...commonMarkGains].filter(event=>event.element===element&&before(event,timeMs,sourceSequencePath));
    const clock=policy.sharedMarkClock,scope=clock?{...scenario,time:{...scenario.time,durationMs:timeMs}}:scenario;
    const state=compileCnSimpleMarkAcquisitions({scenario:scope,gains,petRuntime,binding:{policy:clock?'source-admitted-with-stack-decay-reference':'source-admitted-before-first-decay-reference',
      ...(clock?{clock,endSourceSequencePath:sourceSequencePath}:{}),initialFireCount:0,
      initialThunderCount:0,initialCounts:policy.initialCommonCounts},
      consumptions:commonMarkConsumptions.filter(event=>event.element===element&&before(event,timeMs,sourceSequencePath))});
    return state.transitions.at(-1)?.count??0;
  };
  const resolveProperty=({item,event,parameters,timeMs=event?.timeMs,sourceSequencePath=event?.sourceSequencePath,actorId=event?.actorId,effectTimeline:queryTimeline})=>{
    if(isSourceBaseAttributeOperand(item)||item.elementType===1&&item.targetType===1&&
        [1,3,5,7,229,230].includes(item.typeInt)&&item.customInt===4&&item.prefix===1&&item.isFilter===0){
      const sourceId=item.targetType===1?(event?.selfEntityId??event?.targetEntityId??actorId):(event?.sourceEntityId??actorId);
      const actor=scenario.actors.find(row=>row.id===sourceId);
      const panel=actor?.cnCultivationAttributes??actor?.cnProtocolAttributes??actor?.cnReferenceAttributes;
      const panelAttr=panel?.attributes.find(row=>row.id===item.typeInt);
      const value=petInstances.get(sourceId)?.panel.get(item.typeInt)??
        (isCnLive35102511Build(scenario.build)?(panelAttr?.effectiveValue??panelAttr?.baseValue):panelAttr?.baseValue);
      if(!Number.isFinite(value))throw new Error(`来源基础属性查询缺少实际来源面板：${item.typeInt}`);
      return value;
    }
    if(item.targetType===4){
      const sourceId=event?.sourceEntityId??actorId;
      const player=requireSourcePlayer(petInstances.get(sourceId)?.ownerActorId??sourceId);
      if(item.elementType===1&&item.typeInt===-1&&item.prefix===1&&item.isFilter===0&&
          Number.isSafeInteger(item.customInt)&&Number.isSafeInteger(timeMs)&&Array.isArray(sourceSequencePath)&&
          Object.hasOwn(commonMarkById,item.customInt))
        return readSharedMarkCount(commonMarkById[item.customInt],timeMs,sourceSequencePath);
      const elementId=parameters[-item.customInt];
      const sources=elementsById.get(elementId)??[];
      if(item.elementType!==1||item.typeInt!==-1||item.prefix!==1||item.isFilter!==0||!Number.isSafeInteger(item.customInt)||item.customInt>=0||
          !Number.isSafeInteger(timeMs)||!Array.isArray(sourceSequencePath)||!sources.length||
          sources.some(object=>object.source.type!=='ConfigTShieldElementParams'||object.data.fields.teamShield!==true))
        throw new Error('SourcePlayer查询的共享盾来源尚未接入');
      if(unknown.some(entry=>playerHeroIds(player).includes(entry.actorId)&&before(entry,timeMs,sourceSequencePath)&&entry.elementIds.has(elementId)))
        throw new Error(`SourcePlayer native layer ${elementId} depends on unimplemented Buff effects`);
      return playerShieldHistory.filter(row=>row.playerId===player.id&&row.elementId===elementId&&before(row,timeMs,sourceSequencePath)).at(-1)?.count??0;
    }
    const literalId=item.customInt>0?resolveCnSelfStackOperandId(item,parameters):null;
    const literalCommon=literalId!=null&&(elementsById.get(literalId)??[]).some(resolveCnCommonStackSource);
    if(item.elementType!==1||![1,2,3].includes(item.targetType)||item.prefix!==1||item.isFilter!==0||
        ![-1,-15].includes(item.typeInt)||!Number.isSafeInteger(item.customInt)||item.customInt>=0&&!literalCommon||
        !Number.isSafeInteger(timeMs)||!Array.isArray(sourceSequencePath))
      throw new Error(`CN native layer query operand is not bound (${item.targetType}/${item.typeInt}/${item.customInt}/${item.prefix})`);
    if(item.targetType===1)actorId=event?.selfEntityId??actorId;
    if(item.targetType===2)actorId=event?.targetEntityId??actorId;
    if(item.targetType===3)actorId=event?.sourceEntityId??actorId;
    if(item.typeInt===-15){
      const elementId=parameters[-item.customInt];
      if(!Number.isSafeInteger(elementId)||elementId<=0)throw new Error('印记检查计数缺少实际元素ID');
      const rows=consumeCounts.get(`${actorId}|${elementId}`)??[];
      const known=rows.filter(row=>before(row,timeMs,sourceSequencePath)).at(-1);
      const pending=unknown.find(entry=>{
        const source=entry.element??elementsById.get(entry.sourceElementId)?.[0];
        return entry.actorId===actorId&&before(entry,timeMs,sourceSequencePath)&&source?.source.type==='ConfigTConsumePackElementParams'&&
          source.data.fields.elementArr?.includes(elementId)&&(!known||before(known,entry.timeMs,entry.sourceSequencePath));
      });
      if(pending)throw new Error(`源消费计数${elementId}依赖尚未执行的印记包`);
      return known?.count??0;
    }
    const elementId=literalCommon?literalId:parameters[-item.customInt],candidates=elementsById.get(elementId)??[];
    if(!Number.isSafeInteger(elementId)||elementId<=0||!candidates.length||candidates.some(candidate=>!Number.isSafeInteger(candidate.data.fields.elementType?.rawValue)))
      throw new Error(`CN native layer query source is missing or ambiguous: ${elementId} (${candidates.map(candidate=>candidate.source.type).join(',')||'missing'})`);
    const pending=unknown.find(entry=>(entry.targetEntityId??entry.actorId)===actorId&&before(entry,timeMs,sourceSequencePath)&&entry.elementIds.has(elementId));
    if(pending)throw new Error(`CN native layer ${elementId} depends on unimplemented Buff effects (${pending.element?.data?.fields?.elementConfigId??pending.sourceElementId??pending.id})`);
    const keys=new Set(candidates.map(object=>`${object.source.assetPath}|${object.source.localId}`));
    const effectIds=new Set([...keys].map(key=>`cn-native-counter:${key}`));
    const stack=candidates.map(resolveCnCommonStackSource).find(Boolean);
    const mark=elementId===150?'fire':elementId===250?'thunder':elementId===750?'wind':stack?.element;
    const resourceCount=mark&&candidates.some(object=>object.source.type==='ConfigTStackElementParams')?
      readSharedMarkCount(mark,timeMs,sourceSequencePath):0;
    const active=resolveActiveEffectsAt(queryTimeline??effects(),timeMs,{targetKind:'actor',targetId:actorId,calculatorOnly:true,settlingSourceSequencePath:sourceSequencePath});
    const activeIds=new Set(active.map(effect=>effect.effectId));
    const parentLayers=elementWindows.length?countCnBoundElementLayersAt(elementWindows,{actorId,elementId,timeMs,sourceSequencePath}):0;
    return resourceCount+parentLayers+active
      .filter(effect=>effectIds.has(effect.effectId)||
        keys.has(`${effect.sourceIdentity?.targetAsset}|${effect.sourceIdentity?.targetLocalId}`))
      .filter(effect=>!effect.sourceIdentity?.ownedParentEffectId||activeIds.has(effect.sourceIdentity.ownedParentEffectId))
      .reduce((sum,effect)=>sum+effect.stacks,0);
  };
  const evaluate=(event,id,parameters,sourceBaseAttack=false)=>{
    const formulas=formulaIndex.get(id)??[];
    if(formulas.length!==1)throw new Error('CN native Buff formula missing or ambiguous');
    return evaluateCnNativeFormula({program:formulas[0],parameters,resolveProperty:item=>{
      if(sourceBaseAttack&&item.elementType===1&&item.targetType===3&&item.typeInt===1&&item.customInt===4&&item.prefix===1&&item.isFilter===0){
        const value=actorById.get(event.sourceEntityId??event.actorId)?.cnCultivationAttributes?.attributes.find(row=>row.id===1)?.effectiveValue;
        if(!Number.isFinite(value))throw new Error('来源基础攻击查询缺少真实培养属性');return value;
      }
      if(item.typeInt===-19&&[1,2,3].includes(item.targetType)&&item.prefix===1&&item.isFilter===0&&item.customInt===0){
        const grade=item.targetType===1?event.selfHeroGrade:item.targetType===2?
          binding.gradeByActor?.[event.targetEntityId??event.actorId]:event.sourceHeroGrade;
        if(!Number.isInteger(grade)||grade<0||grade>6)throw new Error('CN native Buff grade operand missing');return grade;
      }
      return resolveProperty({item,event,parameters});
    }});
  };
  const requireKnownElementState=({entityId,elementId,timeMs,sourceSequencePath})=>{
    if(!Number.isSafeInteger(elementId)||elementId<=0)throw new Error('存在检查需要实际元素ID');
    const pending=unknown.find(entry=>(entry.targetEntityId??entry.actorId)===entityId&&before(entry,timeMs,sourceSequencePath)&&entry.elementIds.has(elementId));
    if(pending)throw new Error(`元素存在性${elementId}依赖未接入的源效果${pending.element?.data?.fields?.elementConfigId??pending.sourceElementId??''} (${pending.id})`);
  };
  const hasExecutedElement=({entityId,elementId,timeMs,sourceSequencePath})=>{
    requireKnownElementState({entityId,elementId,timeMs,sourceSequencePath});
    const active=resolveActiveEffectsAt(effects(),timeMs,{targetKind:'actor',targetId:entityId,calculatorOnly:true,
      settlingSourceSequencePath:sourceSequencePath}),activeIds=new Set(active.map(effect=>effect.effectId));
    return active.some(effect=>{
      if(effect.sourceIdentity?.ownedParentEffectId&&!activeIds.has(effect.sourceIdentity.ownedParentEffectId))return false;
      const identity=effect.sourceIdentity,key=`${identity?.targetAsset??identity?.asset}|${identity?.targetLocalId??identity?.localId}`;
      return nodes.get(key)?.data.fields.elementConfigId===elementId;
    });
  };
  const mutationIds=element=>{
    if(immutable){
      const cached=mutationIdsCache.get(element);
      if(cached)return cached;
    }
    const ids=new Set(),seen=new Set(),queue=[element];
    while(queue.length){
      const object=queue.pop(),key=`${object.source.assetPath}|${object.source.localId}`;
      if(seen.has(key))continue;seen.add(key);ids.add(object.data.fields.elementConfigId);
      if(object.source.type==='ConfigTTriggerElementParams'){
        const fields=object.data.fields,effects=['triggerEffectList','zeroEffectList','finishEffectList'].flatMap(name=>fields[name]??[]);
        const resolvedInjections=effects.length>0&&effects.every(effect=>{
          const field=effect.fields,ref=field?.targetElementUID;
          return field?.effectType?.rawValue===0&&ref&&!ref.null&&nodes.has(`${ref.assetPath}|${ref.localId}`);
        });
        // A resolved injected-element graph has exact dependencies. Unknown
        // casts/opcodes can still mutate any source Buff and stay conservative.
        if(!resolvedInjections)for(const id of buffOrStackElementIds)ids.add(id);
      }
      // A check with no cast cannot remove arbitrary shared stock. Its exact
      // injected graph below still carries any real Stack mutations; -15
      // selected-count writes are tracked independently in resolveProperty.
      if(object.source.type==='ConfigTConsumePackElementParams'&&(object.data.fields.consume!==false||
          object.data.fields.skillId_1!==0||object.data.fields.skillId_2!==0))for(const id of stackElementIds)ids.add(id);
      const visit=value=>{
        if(!value||typeof value!=='object')return;
        if(object.source.type==='ConfigTTriggerElementParams'&&value.sourceType==='ConfigTriggerElementEffect'&&
            [1,19].includes(value.fields?.targetType?.rawValue))return;
        if(value.assetPath&&value.localId!=null&&!value.null&&nodes.has(`${value.assetPath}|${value.localId}`))queue.push(nodes.get(`${value.assetPath}|${value.localId}`));
        for(const child of Object.values(value))visit(child);
      };
      visit(object.data.fields);
    }
    if(immutable)mutationIdsCache.set(element,ids);
    return ids;
  };
  const sourceReceipts=new Map((binding.receipts??[]).map(receipt=>[receipt.id,receipt]));
  for(const pending of bound.unhandled??[]){
    const receipt=sourceReceipts.get(pending.receiptId),element=nodes.get(pending.sourceKey);
    if(receipt&&element)for(const receiver of receipt.injectionReceiver?.kind==='all-heroes'?
      receipt.injectionReceiver.actorIds:[receipt.targetEntityId??receipt.actorId])unknown.push({...receipt,targetEntityId:receiver,
        sourceSequencePath:Number.isSafeInteger(pending.index)?[...receipt.sourceSequencePath,pending.index]:receipt.sourceSequencePath,
        sourceElementId:element.data.fields.elementConfigId,elementIds:mutationIds(element)});
  }
  const skipped=new Set((actionExecutionPlan?.actions??[]).filter(action=>action.execute===false).map(action=>action.actionId??action.id));
  const beforeSkillListeners=new Map(),skillCastListeners=[],immediateSkillCasts=[],afterDamageListeners=new Map(),actorSourceListeners=new Map(),ownedSourceListeners=new Map(),timedActorListeners=[];
  const petSkillRequests=[],petSkillIndexRequests=[];
  const actorDamageListeners=[],actualOwnerListeners=[],targetBreakSubscriptions=[];
  const endActorSourceListener=(listener,event)=>{
    listener.endMs=event.timeMs;listener.endSourceSequencePath=[...event.sourceSequencePath];
    if(listener.targetBreakSubscription)Object.assign(listener.targetBreakSubscription,
      {endMs:listener.endMs,endSourceSequencePath:listener.endSourceSequencePath});
  };
  const closeActorSourceListener=(key,event)=>{
    const listener=actorSourceListeners.get(key);
    if(listener&&(listener.runtime.actorDamage||listener.runtime.actualSettlementOnly||listener.runtime.hpEvent||listener.runtime.timeEvent||
        listener.runtime.playerReceive||listener.runtime.registeredEnemyBreak||listener.runtime.petAfterGet))endActorSourceListener(listener,event);
    return actorSourceListeners.delete(key);
  };
  const sourceLightEnabled=policy.sourceLight?.policy==='source-native-after-damage-reference';
  if(sourceLightEnabled&&(policy.sourceLight.initialClockPolicy!=='fresh-zero-interval-reference'||
      scenario.actors.length!==1&&policy.sourceLight.controlPolicy!=='source-team-controlled-actions-reference'))
    throw new Error('光原生事件参考需要单观察英雄与明确全新计时初态');
  const actorSourceEnabled=policy.actorSourceEvents?.policy==='source-owner-element-and-damage-reference'||sourceLightEnabled||nativeOwnedLoadouts.length>0||hasNativeOwnerConditions||hasNativeAfterDamageProperties;
  // Current StackElement registers ONE Player instance with every Hero child.
  // Acquisition identity and the five-second clock survive gains by teammates.
  let playerLightInstance;
  const lightAdditionalHits=[],targetAdmissions={};let listenerOrdinal=0;
  const targetSample=sourceLightEnabled?createCnElementReferenceRandom(policy.sourceLight.targetSeed):null;
  const targetConditionFormulas=new Set(sourceLightEnabled?binding.formulas.filter(formula=>
    formula.formula.some(item=>item.elementType===1&&item.targetType===2)).map(formula=>formula.id):[]);
  // Shared Light needs the admission before damage callbacks run. Replay the
  // same target element rules here for scopes with an enemy-state operand.
  const orderedTargetState=targetConditionFormulas.size&&damageElements.some(object=>
    targetConditionFormulas.has(object.data.fields.formulaParams?.fields?.function_1))?
    createCnTargetElementState({scenario,binding:binding.targetElementState,objects,formulas:binding.formulas,
      resolveActorProperty:query=>{
        if(query.item.targetType===2)throw new Error('敌方伤害条件缺少可执行的目标查询');
        return resolveProperty(query);
      }}):null;
  const lightUpdates=sourceLightEnabled?Array.from({length:Math.floor(scenario.time.durationMs/policy.updateClock.stepMs)},(_,index)=>({
    kind:'source-light-update',id:`source-light-update:${index}`,timeMs:(index+1)*policy.updateClock.stepMs,
    sourceSequencePath:[index+1,4,scenario.actors.length,Number.MAX_SAFE_INTEGER]})):[];
  // Shared-world phase 0 updates precede incoming phase 1 action starts.
  // Reserve the final phase-0 slot for the declared BeforeSkill reference,
  // so even an ordinal-zero start hit sees its acquired holding properties.
  const beforeSkills=binding.simpleCommonAcquisition||nativeOwnedLoadouts.length||abyssTriggerChains.length?scenario.actions.filter(action=>action.type==='skill'&&!skipped.has(action.id)).map(action=>({
    kind:'before-skill',id:`${action.id}:native-before-skill`,actorId:action.actorId,actionId:action.id,timeMs:action.startMs,
    sourceSequencePath:[Math.floor(action.startMs/(policy.updateClock?.stepMs??20)),0,Number.MAX_SAFE_INTEGER,scenario.actions.indexOf(action),0],action})):[];
  const afterSkills=actorSourceEnabled?resolveCnActorAfterSkillEvents({scenario,lifecycles:binding.mainSkillLifecycles,objects}):[];
  const fieldExits=resolveCnHeroFieldExitEvents({scenario,playerSwitchExits:binding.playerSwitchExits,stepMs:policy.updateClock?.stepMs});
  const switchEnters=actorSourceEnabled?resolveCnHeroSwitchEnterEvents({scenario,playerControlState:binding.playerControlState,
    playerSwitchExits:binding.playerSwitchExits,stepMs:policy.updateClock?.stepMs}):[];
  const events=[...(passiveWorld?(binding.observedFreezeRequests??[]).filter(request=>['actor','enemy'].includes(request.kind)).map((request,index)=>({
      ...request,id:`source-passive-freeze:${index}`,entityId:request.id,kind:'source-passive-freeze',entityKind:request.kind})):[]),
    ...fieldExits,...(binding.playerControlState?binding.playerControlState.requests.filter(request=>request.accepted).map((request,index)=>({
    id:`source-player-switch:${request.id}`,kind:'source-player-control-change',timeMs:request.timeMs,
    actorId:request.targetActorId,sourceActorId:request.sourceActorId,sourceSequencePath:[Math.floor(request.timeMs/policy.updateClock.stepMs),3,3,index],requestId:request.id,
  })):[]),...baseCommands.filter(command=>command.operation==='remove'&&command.targetKind==='actor'&&Array.isArray(command.sourceSequencePath))
    .map(command=>({kind:'native-parent-dispose',id:`${command.id}:owned-dispose`,timeMs:command.timeMs,
      actorId:command.targetId,actionId:command.sourceActionId,sourceSequencePath:command.sourceSequencePath,
      key:`${command.targetId}|${command.effectId}`,command})),
    ...(bound.nativeCoffinApplications??[]).map(request=>({...request,kind:'native-coffin-born'})),
    ...(bound.nativeEnemyApplications??[]).map(request=>({...request,kind:'native-enemy-born'})),
    ...(binding.actorBroadcastEvents??[]).map(event=>({...event,kind:'native-item-broadcast'})),
    ...beforeSkills,...afterSkills,...switchEnters,
    ...(petRuntime?.receipts??[]).filter(receipt=>receipt.kind==='native-pet-skill-start').map(receipt=>({
      ...receipt,id:`${receipt.nativePetCastId}:before-skill`,kind:'source-pet-before-skill',eventType:5,actionId:null,
      eventEntityId:receipt.nativePetInstanceId,skillSlot:receipt.slot,skillTags:String(receipt.sourceTag).split('|').map(Number),
    })),
    ...(petRuntime?.stops??[]).map(stop=>({...stop,kind:'source-pet-after-skill',
      actionId:null,skillSlot:stop.slot,termination:'configured-frame-count',controlSourceSequencePath:stop.sourceSequencePath})),
    ...lightUpdates,...actualOwnerReceipts.map(event=>({...event,kind:'owner-settlement-receipt',actualOwnerReceipt:true})),
    // Both prefix reads and the full replay receive autonomous Pet target events.
    // The native Pet target path settles those events separately from Hero listeners.
    ...(actorSourceEnabled?binding.targetDamageEvents??[]:[]).filter(event=>!event.nativePetInstanceId)
      .map(event=>({...event,kind:'target-execution'})),
    ...(bound.nativeStackApplications??[]).map(event=>({...event,kind:'common-mark'})),
    ...(bound.nativePlayerBuffApplications??[]).map(event=>({...event,kind:'source-player-buff'})),
    ...(bound.nativePlayerTriggerApplications??[]).map(event=>({...event,kind:'source-player-trigger'})),
    ...(bound.nativeCooldownApplications??[]).map(event=>({...event,kind:'cooldown'})),
    ...(bound.actorElementEvents??[]).map(event=>({...event,kind:'actor-element-event'})),
    ...(bound.nativeFriendlyOverlaps??[]).map(event=>({...event,kind:'friendly-overlap-check'})),
    ...(bound.nativeFriendlyItemRequests??[]).map(event=>({...event,kind:'friendly-item-overlap-check'})),
    ...(bound.nativeBuffApplications??[]).map(event=>({...event,kind:'buff'})),
    ...(bound.nativeFxApplications??[]).map(event=>({...event,kind:'presentation-fx'})),
    ...(bound.nativeAreaApplications??[]).map(event=>({...event,kind:'actor-area'})),
    ...(bound.nativeAreaApplications?.some(event=>event.nativePetInstanceId)?(petRuntime?.report?.fieldEvents??[])
      .filter(event=>event.kind==='native-pet-exit-finish'&&!event.visible)
      .map(event=>({...event,kind:'actor-area-pet-exit'})):[]),
    ...(bound.commonMarkGains??[]).flatMap(gain=>{
      const source=gain.sourceIdentity,element=source?nodes.get(`${source.assetPath??source.asset}|${source.localId}`):null;
      // Bare inventory references are useful for formula tests but are not
      // physical acquisitions. Only an executed, source-bound Stack emits 10.
      if(!resolveCnCommonStackSource(element))return [];
      return [{...gain,element,kind:'observed-common-mark-get'}];
    }),
    ...(bound.nativeSpecialStackApplications??[]).map(event=>({...event,kind:'special-stack'})),
    ...(bound.nativeInitialFilterApplications??[]).map(event=>({...event,kind:'initial-element-filter'})),
    ...(bound.nativeTimedFilterApplications??[]).map(event=>({...event,kind:'timed-specific-filter'})),
    ...(bound.nativeHealingApplications??[]).map(event=>({...event,kind:'actor-heal'})),
    ...(bound.nativeShieldApplications??[]).map(event=>({...event,kind:'shield'})),
    ...(bound.nativeActorDamageApplications??[]).map(event=>({...event,kind:'actor-damage'})),
    ...(bound.nativeTargetSpApplications??[]).map(event=>({...event,kind:'actor-sp'})),
    ...(bound.nativeTrackGroupApplications??[]).map(event=>({...event,kind:'track-group'})),
    ...(bound.nativeSkillIndexApplications??[]).map(event=>({...event,kind:'skill-index-injection'})),
    ...(bound.nativeDispelApplications??[]).map(event=>({...event,kind:'single-layer-dispel'})),
    ...(isCnLive35102511Build(scenario.build)?(bound.dispels??[]).filter(event=>
      event.targets?.length&&event.targets.every(target=>resolveCnOwnerEventSkillCastProfile(target,scenario.build)?.conditionElementIds.includes(104001491)))
      .map(event=>({...event,kind:'counter-dispel',admittedDirectDispel:true})):[]),
    ...(bound.nativeConsumePackApplications??[]).map(event=>({...event,kind:'consume-pack'})),
    ...(bound.nativeTriggerApplications??[]).map(event=>({...event,kind:'pending-trigger'})),
    ...nativeOwnedLoadouts.flatMap(({actorId,activation,roots,numbered},index)=>roots.map(({ref,program},rootIndex)=>{
      const element=nodes.get(cnLoadoutElementKey(ref)),
        id=`passive:loadout:${actorId}:${activation.skillEntryId??`set:${activation.setId}:${activation.skillId}`}${numbered?`:root:${rootIndex}`:''}`;
      const rootBuff=(activation.profile.nativeAcquisitionEffects===program||activation.profile.nativeFixedSceneEffects===program)&&
        element?.source.type==='ConfigTBuffElementParams';
       const initialProperty=program.policy===CN_PRELOADED_OWNER_PROPERTY_POLICY;
       const rootType=initialProperty?'ConfigTChangePropertyElementParams':rootBuff?'ConfigTBuffElementParams':'ConfigTTriggerElementParams';
      const direct=program.directSkillLevel,validLevel=direct?program.skillDefinition==null&&direct.skillId===activation.skillId&&
        direct.level===activation.level&&direct.subSkillId===activation.profile.subSkillId:program.skillDefinition?.id===activation.skillId;
       if(element?.source.type!==rootType||!program.elementSources.every(s=>nodes.has(cnLoadoutElementKey(s)))||
          !validLevel)throw new Error('原生装配需要完整当前图与实际技能等级来源');
       return {id,passiveSourceId:id,kind:initialProperty?'property':rootBuff?'buff':'pending-trigger',actorId,actionId:null,sourceEntityId:actorId,targetEntityId:actorId,timeMs:0,
         // A proved certain preload does not take a reference sample away
         // from later battle events. Validate certainty after level binding.
         sourceSequencePath:[0,0,0,index,...(numbered?[rootIndex]:[])],element,randomSample:initialProperty?9999:eventSample(),loadoutActivation:activation,loadoutProgram:program,
        nativeSkillId:activation.skillId,ownedLevelParameters:{action:{skillId:activation.skillId},rows:activation.profile.overrides,
          skillDefinition:program.skillDefinition,directSkillLevel:direct,owned:{complete:true,levels:{[activation.skillId]:activation.level}}}};
    })),
    ...(bound.nativeAccumulatedApplications??[]).map(event=>({...event,kind:'accumulated-consume'})),
    ...nativeAccumulatedLoadouts.map(({actorId,activation,rootSource},index)=>{
      const program=activation.profile.nativeAccumulatedConsume,element=nodes.get(`${rootSource.assetPath}|${rootSource.localId}`),
        id=`passive:loadout:${actorId}:${activation.skillEntryId}:consume:${index}`;
      if(element?.source.type!=='ConfigTAccumulatedConsumeElementParams'||!program.elementSources.every(s=>nodes.has(`${s.assetPath}|${s.localId}`))||
          program.skillDefinition?.id!==activation.skillId)throw new Error('装配累计消费需要完整当前图与实际技能定义');
      return {id,passiveSourceId:id,kind:'accumulated-consume',actorId,actionId:null,sourceEntityId:actorId,targetEntityId:actorId,timeMs:0,
        sourceSequencePath:[0,0,1,index],element,randomSample:eventSample(),loadoutActivation:activation,loadoutProgram:program,
        nativeSkillId:activation.skillId,ownedLevelParameters:{action:{skillId:activation.skillId},rows:activation.profile.overrides,
          skillDefinition:program.skillDefinition,owned:{complete:true,levels:{[activation.skillId]:activation.level}}}};
    }),
    ...(bound.nativePropertyApplications??[]).map(event=>({...event,kind:'property'})),...(bound.events??[]).map(event=>({...event,kind:'layers'}))]
    .filter(event=>!skipped.has(event.actionId)).sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  const expiryApplications=new Map(),ownedChildren=new Map(),ownedSkillChildren=new Map(),sourceInheritApplications=new Map();
  let cursor=0,expiryOrdinal=0;
  const insertQueuedEvent=child=>{
    // The unprocessed suffix is ordered by time and source sequence. Insert
    // after equal entries, retaining the original stable dispatch order.
    let low=cursor+1,high=events.length;
    while(low<high){
      const middle=Math.floor((low+high)/2),next=events[middle];
      if(next.timeMs<child.timeMs||next.timeMs===child.timeMs&&
          compareSourceSequencePaths(next.sourceSequencePath,child.sourceSequencePath)<=0)low=middle+1;
      else high=middle;
    }
    events.splice(low,0,child);
  };
  const enqueue=child=>{
    const parent=events[cursor];
    if(child.timeMs===parent?.timeMs&&parent.controlSourceSequencePath&&
        child.controlSourceSequencePath?.[0]!==child.timeMs/policy.updateClock.stepMs)
      child={...child,controlSourceSequencePath:parent.controlSourceSequencePath};
    insertQueuedEvent(child);
  };
  // Live abyss environments use the same ordered command/effect timeline as
  // native character effects.  This small adapter keeps the environment
  // trigger contract data-driven and never fabricates a damage result.
  const fireAbyssTrigger=(state,event,reason)=>{
    const chain=state.chain;
    const actorId=event.actorId??petInstances.get(event.eventEntityId)?.ownerActorId;
    if(actorId==null)return;
    const durationMs=Number.isFinite(chain.windowDurationMs)?chain.windowDurationMs:0;
    // 35102511 chains inherit the verified environment target policy. 3217420
    // deliberately keeps the historical owner-only fallback when old chain
    // rows omit an explicit target policy.
    const targets=resolveCnAbyssTriggerTargetIds({chain,abyssEnvironment,sourceSnapshotId:scenario.sourceSnapshot?.id,build:scenario.build,
      actorId,heroIds:livingHeroRecipients(null)});
    const prior=state.stacksByActor.get(actorId)??0;
    const next=Math.min(chain.maxStacks??1,prior+1);
    for(const targetId of targets)state.stacksByActor.set(targetId,next);
    const modifiers=chain.modifiers??(chain.modifier?[chain.modifier]:[]);
    if(durationMs>0){
      for(const [targetIndex,targetId] of targets.entries()){
        const command={id:`abyss-trigger:${chain.elementId}:${event.id}:${targetId}`,
          effectId:`abyss:${chain.windowElementId??chain.elementId}`,effectName:chain.name??abyssEnvironment?.name,
          operation:'apply',targetKind:'actor',targetId,sourceActorId:actorId,sourceActionId:event.actionId??null,
          timeMs:event.timeMs,durationMs,stackMode:(chain.maxStacks??1)>1?'stack':'replace',stackDelta:1,maxStacks:chain.maxStacks??1,clearType:0,
          sourceSequencePath:[...event.sourceSequencePath,900,0,targetIndex],sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:!chain.displayOnly,
          effectSummary:chain.effectSummary,modifiers,sourceIdentity:{asset:`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${chain.windowElementId??chain.elementId}.asset`,localId:'0',elementConfigId:chain.windowElementId??chain.elementId,parentElementId:chain.elementId}};
        commands.push(command);buffCommands.push(command);
      }
      timeline=null;
    }
    if(chain.spEffect){
      const params=[chain.spEffect.amount,0,0,0,0,0,10000,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
      const spElement={source:{assetPath:`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${chain.spEffect.elementId??chain.elementId}.asset`,localId:'0',type:'ConfigTSpElementParams'},data:{fields:{elementConfigId:chain.spEffect.elementId??chain.elementId,elementType:{rawValue:9},recoverType:{rawValue:0},cdRecoveryType:{rawValue:0},executeTargetType:{rawValue:0},enhanceable:chain.spEffect.enhanceable===true,shareType:{rawValue:chain.spEffect.shareType??0},recoverTagType:{rawValue:chain.spEffect.recoverTagType??1},petShareType:{rawValue:0},mainPetShareType:{rawValue:0},switchEnergyPointType:{rawValue:0},combineType:{rawValue:3},clearType:{rawValue:0},inheritType:{rawValue:0},snapshot:false,isLasting:false,stopSharing:false,exitBattleClear:false,autoGenerateTags:false,mutuallyExclusiveId:0,stateType:0,maxCount:0,slot:0,types:[9001],cancelWithTags:[],baseIntParams:[1,5],functionParams:params,formulaParams:{fields:{function_1:1,function_2:5,formulaParamValues:params}}}}};
      enqueue({id:`abyss-trigger-sp:${chain.elementId}:${event.id}`,kind:'actor-sp',actorId,targetEntityId:actorId,actionId:event.actionId??null,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,900,1],element:spElement,randomSample:0,selfEntityId:actorId,sourceEntityId:actorId,selfHeroGrade:binding.gradeByActor?.[actorId],sourceHeroGrade:binding.gradeByActor?.[actorId]});
    }
    journal.push({id:`abyss-trigger-fire:${chain.elementId}:${event.id}`,kind:'native-abyss-trigger-fire',actorId,actionId:event.actionId??null,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,900,2],elementId:chain.elementId,windowElementId:chain.windowElementId??null,reason,stacks:next,durationMs,applied:true});
  };
  const releaseAtBehaviorEnd=(event,command,lifetime)=>{
    const window=event.nativeBehaviorWindow;
    enqueue({id:`${command.id}:behavior-end`,kind:'native-source-free',behaviorElementKind:event.kind,key:`${command.targetId}|${command.effectId}`,
      expectedApplicationId:command.id,command,actorId:event.actorId,actionId:event.actionId,elementId:event.element.data.fields.elementConfigId,
      timeMs:window.endMs,sourceSequencePath:[...window.endSourceSequencePath,0],lifetime,
      clearTrigger:window.endReason,sourcePolicy:window.clearPolicy??'source-special-state-temp-id-reference'});
  };
  const enqueueLayerControl=application=>{
    const targets=application.element.data.fields.injectElementDataList.filter(ref=>!ref.null)
      .map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`));
    if(targets.some(target=>!target)||!eventSample)throw new Error('层数控制缺少当前目标来源或随机参考');
    enqueue({...application,kind:'layers',build:scenario.build,formulas:binding.formulas,targets,
      targetRandomSamples:Object.fromEntries(targets.map((_,index)=>[index,eventSample()]))});
  };
  const controlledAt=event=>{
    const current=events[cursor],path=event.controlSourceSequencePath??
      (current?.timeMs===event.timeMs?current.controlSourceSequencePath:null)??event.sourceSequencePath;
    if(!binding.playerControlState)return scenario.actors.length===1?scenario.actors[0].id:null;
    try{return resolveCnPlayerControlAt(binding.playerControlState,event.timeMs,path)?.actorId;}
    catch(error){throw new Error(`${error.message}: ${JSON.stringify({id:event.id,eventType:event.eventType,kind:event.kind,
      timeMs:event.timeMs,sourcePath:event.sourceSequencePath,controlPath:event.controlSourceSequencePath,currentKind:current?.kind,currentControl:current?.controlSourceSequencePath})}`,{cause:error});}
  };
  const companionAt=(actorId,targetType,event)=>{
    const own=petsByOwner.get(actorId);
    // Native Pet(9) falls back to the controlling Hero's companion;
    // SelfPet(13) is strictly the indicated Hero's own entity.
    return own??(targetType===9?petsByOwner.get(controlledAt(event)):undefined);
  };
  const initialFieldActor=controlledAt({timeMs:0,sourceSequencePath:[0,0],controlSourceSequencePath:[0,0]});
  if(initialFieldActor!=null)inFieldActors.add(initialFieldActor);
  else if(events.some(event=>event.kind==='actor-area'||event.loadoutActivation?.profile.nativeAcquisitionEffects||event.loadoutActivation?.profile.nativeMarkerEffects))
    throw new Error('角色区域或获取事件缺少初始在场参考');
  const flushArea=(entry,event)=>{
    const rows=entry.agent.snapshot().journal;
    for(let index=entry.journalIndex;index<rows.length;index++)journal.push({...event,...rows[index],id:`${entry.id}:journal:${index}`,
      actorId:entry.origin.actorId,actionId:entry.origin.actionId,elementId:entry.origin.element.data.fields.elementConfigId,
      sourceSequencePath:event.sourceSequencePath,sourceAreaInstanceId:entry.id});
    entry.journalIndex=rows.length;
  };
  const enqueueDamageEvent=event=>{
    if(!event.nativeEnemyInstanceId&&[...actorSourceListeners.values()].some(listener=>listener.runtime.eventType===1&&listener.origin.actorId===event.actorId)){
      if(!Array.isArray(event.packetSourceSequencePath))throw new Error('伤害前事件缺少实际输出来源顺序');
      enqueue({...event,id:`${event.id}:before-output-hp`,kind:'before-damage',sourceSequencePath:[...event.packetSourceSequencePath,0,0],
        calculationPhase:'before-output',affectsTriggeringOutput:true});
    }
    enqueue(event);
  };
  const admitTargetDamage=(event,ref,index)=>{
    const element=nodes.get(ref.sourceKey),f=element?.data.fields,p=f?.formulaParams?.fields;
    const fixedExtra=event.nativeFixedPetPassive?.skillId===5101204&&event.causedByHitKey&&
      ref.elementId===510120402&&f?.damageType?.rawValue===9;
    if(!ref.resolved||f?.elementConfigId!==ref.elementId||!([1,2,3,4,6].includes(f.damageType?.rawValue)||fixedExtra)||f.snapshot!==false||
        typeof f.ignoreDamageEvent!=='boolean'||!Array.isArray(f.types))
      throw new Error('普通伤害的条件事件仍需来源准入绑定');
    const enemyOperand=targetConditionFormulas.has(p.function_1);
    if(enemyOperand&&!orderedTargetState)throw new Error('伤害条件需要同一目标元素执行器');
    const evaluation=enemyOperand?orderedTargetState.evaluate(event,p.function_1,p.formulaParamValues):
      evaluate(event,p.function_1,p.formulaParamValues);
    const admission=evaluateCnElementProbability({probability:evaluation.value,randomSample:targetSample()});
    (targetAdmissions[event.id]??={})[index]={sourceKey:ref.sourceKey,elementId:ref.elementId,programId:p.function_1,
      parameters:[...p.formulaParamValues],timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,evaluation,admission};
    if(!admission.admitted||f.ignoreDamageEvent)return;
    enqueueDamageEvent({...event,eventType:2,skillId:event.nativeSkillId??event.skillId,kind:'after-damage',
      id:`${event.id}:after-damage:${index}`,hitKey:`${event.id}:damage:${index}`,elementId:ref.elementId,tags:[...f.types],
      sourceKey:ref.sourceKey,targetId:scenario.enemy.id,sourceSequencePath:[...event.sourceSequencePath,1],
      packetSourceSequencePath:event.sourceSequencePath,policy:'source-ordered-damage-admission-reference'});
  };
  const admit=(command,detail,sourceEvent)=>{
    command=annotateCnNativeLoadoutEffect(command,sourceEvent);
    if(sourceEvent?.nativePetGene)command={...command,sourceIdentity:{...command.sourceIdentity,petGene:sourceEvent.nativePetGene}};
    if(sourceEvent?.actionId===null&&sourceEvent.timeMs===0&&/^(grade-initial:|passive:)/.test(sourceEvent.id??'')){
      const sourceIdentity={...command.sourceIdentity,initializationPolicy:'preloaded-before-p1-and-actions-reference'};
      delete sourceIdentity.sameFrameVisibility;
      command={...command,sourceIdentity};
    }
    const lifetime=detail?.lifetime;
    if(!lifetime)return command;
    const key=`${command.targetId}|${command.effectId}`;
    const keptExpiry=detail.retainedStack?.lifetime?.expiresAtMs;
    const keepsEarlierApplication=expiryApplications.has(key)&&keptExpiry!=null&&lifetime.expiresAtMs!=null&&keptExpiry>=lifetime.expiresAtMs;
    if(!keepsEarlierApplication)expiryApplications.set(key,command.id);
    if(!keepsEarlierApplication&&lifetime.expiresAtMs!=null){
      const receiver=sourceEvent.executorEntityId??sourceEvent.actorId;
      const order=expiryOrdinal++,actorIndex=sourceEvent.receiverElementUpdateOrder??(petInstances.has(receiver)?registerElementUpdateOrder(receiver):
        scenario.actors.findIndex(actor=>actor.id===receiver));
      const expiry={kind:'native-expiry',id:`${command.id}:expiry`,key,expectedApplicationId:command.id,
        actorId:sourceEvent.actorId,actionId:sourceEvent.actionId,timeMs:lifetime.expiresAtMs,lifetime,
        elementId:nodes.get(`${command.sourceIdentity?.targetAsset??command.sourceIdentity?.asset}|${command.sourceIdentity?.targetLocalId??command.sourceIdentity?.localId}`)?.data.fields.elementConfigId??command.sourceIdentity?.elementConfigId,
        sourceSequencePath:[Math.floor(lifetime.expiresAtMs/policy.updateClock.stepMs),4,actorIndex,1,order],command};
      insertQueuedEvent(expiry);
    }
    // Explicit native-phase removal controls expiry. A refreshed Cover/stack
    // supersedes its previous removal; Coexist has its own instance key.
    return {...command,durationMs:scenario.time.durationMs-command.timeMs+1,
      sourceIdentity:{...command.sourceIdentity,elementLifetime:{...lifetime,durationMs:command.durationMs}}};
  };
  const localTeamReceiver=(event,{id,kind,ordinal})=>({...event,targetEntityId:id,executorEntityId:id,
    selfEntityId:event.selfEntityId??event.actorId,sourceEntityId:event.sourceEntityId??event.actorId,
    sourceSequencePath:[...event.sourceSequencePath,ordinal],
    receiverElementUpdateOrder:kind==='player'?scenario.actors.length:kind==='pet'?petElementOrder.get(id):
      scenario.actors.findIndex(actor=>actor.id===id)});
  // CheckTeamElement / AfterTeamElement: a local Hero arrival is redirected to
  // Player, then copied in formation order. The payload decides when the
  // original is admitted and which executor kinds it can actually support.
  const planLocalTeamElementCopies=(event,field,{allowPets=false,allowSoloHero=false,allowPlayerArrival=false,allowPetArrival=false}={})=>{
    const receiver=event.targetEntityId??event.actorId,tags=field?.types,
      petOrigin=allowPetArrival?petInstances.get(receiver):null,
      receiverActorId=petOrigin?petOrigin.ownerActorId:
        allowPlayerArrival&&event.receiverKind==='player'&&receiver===sourcePlayer?.id?event.actorId:receiver,
      includeHeroes=tags?.includes(1000)||tags?.includes(1001),
      includePets=tags?.includes(1000)||allowPets&&tags?.includes(1002),
      singleObserved=sourcePlayer?.policy==='single-observed-controlled-player-no-incoming-reference'&&
        (allowSoloHero||allowPets&&includePets&&petInstances.size>0);
    if((!teamPlayer&&!singleObserved)||!scenario.actors.some(actor=>actor.id===receiverActorId)||
        (!includeHeroes&&!includePets)||(includePets&&!allowPets)||tags?.some(tag=>[1003,1004].includes(tag)))return null;
    const player=requireSourcePlayer(receiverActorId),heroIds=resolveCnLocalHeroRecipients(scenario.actors,
      {actorIds:playerHeroIds(player),livingOnly:false});
    const copies=[];
    if(includeHeroes)for(const id of heroIds)copies.push({id,kind:'hero',ordinal:copies.length+1});
    if(includePets)for(const [id,pet]of petInstances)if(heroIds.includes(pet.ownerActorId))
      copies.push({id,kind:'pet',ordinal:copies.length+1});
    return {player,receiver,receiverActorId,original:{id:player.id,kind:'player',ordinal:0},copies};
  };
  // Copy the incoming number of layers, not the Player's accumulated count.
  const executeLocalTeamProperty=(event,{element=event.element,randomSample=event.randomSample,sourceBaseAttack=false,layerCount=1,
    levelBinding=event.levelBinding,parentElementId=event.parentElementId,owningBuff=null,parentTeamBuff=null}={})=>{
    const f=element?.data.fields;
    const petBattle=petBattleProperty(event);
    const clearRaw=f?.clearType?.rawValue;
    const allowedClear=clearRaw===0||petBattle&&[2,64,66,72].includes(clearRaw);
    if(!allowedClear||(f.time<=0&&f.time!==-1)||
        ![1,3,4].includes(f.combineType?.rawValue)||event.nativeBehaviorWindow||event.sourceAcquisitionParent||
        event.sourceTimerParent||event.sourceBuffParent)return null;
    const delivery=planLocalTeamElementCopies(event,f,{allowPets:true,allowSoloHero:!!parentTeamBuff,allowPlayerArrival:!!parentTeamBuff,allowPetArrival:true});
    if(!delivery)return null;
    const {player,receiver}=delivery,rootId=`${event.id}:team-property`;
    // CopyTo registers new unique IDs on a self-owned parent. Its reset
    // sends those IDs only to the parent's executor, so only that Hero's
    // Cover copy is removed. The Player original and other copies live on.
    if(owningBuff&&(f.combineType.rawValue!==3||owningBuff.targetId!==receiver||event.actorId!==receiver||
        (event.selfEntityId??receiver)!==receiver||event.summonedItemInstanceId||event.nativeEnemyInstanceId))return null;
    // A validated independent leaf has constant formulas and applies once to
    // each distinct executor. Its copies can read the same pre-grant state.
    const sharedPropertyState=parentTeamBuff?effects():null;
    const apply=recipient=>{
      const {id,kind}=recipient;
      const isPlayer=kind==='player',isPet=kind==='pet';
      const scope={...localTeamReceiver(event,recipient),id:`${rootId}:${id}`,element,targetRandomSamples:{0:randomSample},
        ...(levelBinding?{levelBinding}:{})};
      const result=compileCnNativeActorPropertyInjection({scenario,event:scope,element,layerCount,index:0,
        evaluate:(formula,parameters)=>evaluate(scope,formula,parameters,sourceBaseAttack),clock:policy.updateClock,effectTimeline:sharedPropertyState??effects(),
        ...(event.receiverPolicy==='source-pet-direct-own-reference'&&
            [publicBetaRoster.sourceSnapshotId,CN_LIVE_35102511_SOURCE_ID].includes(scenario.sourceSnapshot?.id)?
          {readElementalMask,readActiveSkillTags,formulas:binding.formulas}:{}),
        ...(petBattle?{sourceExitReference:CN_PET_BATTLE_CLEAR_POLICY}:{})});
      const probability=result.journal.admission?.probability;
      if(probability!==0&&probability!==1)throw new Error('共享英雄属性需要已绑定的确定性准入');
      const teamProperty={id:rootId,playerId:player.id,receivedFromActorId:delivery.receiverActorId,copiedToHero:kind==='hero',
        ...(parentTeamBuff?{receivedFromEntityId:receiver,parentTeamBuffId:parentTeamBuff.id}:{}),
        ...(isPet?{copiedToPet:true}:{})};
      if(result.command){
        const localParent=!isPlayer&&id===receiver?owningBuff:null;
        const command=admit({...result.command,sourceIdentity:{...result.command.sourceIdentity,teamProperty,
          ...(localParent?{ownedParentEffectId:localParent.effectId,ownedBuffApplicationId:localParent.id}:{})}},result.journal,scope);
        if(localParent){
          const key=`${localParent.targetId}|${localParent.effectId}`;
          if(!ownedChildren.has(key))ownedChildren.set(key,new Map());
          ownedChildren.get(key).set(`${id}|${command.effectId}`,command);
        }
        commands.push(command);layerCommands.push(command);timeline=null;
        enqueue({...scope,id:`${command.id}:after-get`,kind:'actor-element-event',eventType:10,receiverKind:kind,
          actorId:isPlayer?event.actorId:id,selfEntityId:id,elementSourceActorId:event.actorId,elementId:f.elementConfigId,
          replicationPolicy:isPlayer?'source-shared-hero-property-player-reference':isPet?'source-shared-pet-property-copy-reference':'source-shared-hero-property-copy-reference',
          sourceSequencePath:[...command.sourceSequencePath,1]});
      }
      journal.push({...result.journal,kind:isPlayer?'native-player-property-execution':'native-property-layer-injection',
        teamProperty,acquisitionKind:isPlayer?'team-property-player':'team-property-copy',
        ...(parentTeamBuff?{teamBuff:parentTeamBuff,stackAfter:result.stackAfter}:{}),
        ...(event.layerControlSource?{layerControlSource:event.layerControlSource}:{}),
        ...(parentElementId!=null?{parentElementId}:{}),...(levelBinding?{levelBinding}:{})});
      return !!result.command;
    };
    if(!apply(delivery.original))return false;
    delivery.copies.forEach(apply);
    return true;
  };
  const isInstantOwnedHeal=(element,sample)=>{
    const f=element?.data.fields,p=f?.formulaParams?.fields;
    return binding.nativeActorHealing===true&&Number.isSafeInteger(sample)&&
      supportsCnOwnHealingSource({element,formulas:binding.formulas})&&p.function_1===1&&p.formulaParamValues[6]===10000&&
      f.autoGenerateTags===false&&f.recoverSP===0&&f.executeTargetType?.rawValue===0&&f.clearType?.rawValue===0&&
      f.inheritType?.rawValue===0&&!f.types.some(t=>t>=1000&&t<=1004);
  };
  const isStaticSharedBuffProperty=child=>{
    const f=child?.data.fields,p=f?.formulaParams?.fields;
    return supportsCnNativeActorPropertySource(child,1)&&f.snapshot===false&&f.inheritType?.rawValue===0&&
      !f.defaultConditions?.length&&p.function_1===1&&p.formulaParamValues[6]===10000&&
      propertyValueFormulaIds(f).every(id=>binding.formulas.find(formula=>formula.id===id)?.formula.every(item=>
        item.elementType!==1||isSourceBaseAttributeOperand(item)));
  };
  const conditionKeepsSource=id=>binding.formulas.find(f=>f.id===id)?.formula.every(item=>item.elementType!==1||[1,3].includes(item.targetType));
  // Shared parents support owned leaves or independent conditional properties.
  // Explicit party deliveries already have their actual recipient.
  const planLocalTeamBuff=(event,field,params,admission)=>{
    // The native shared-mark check binds Self/Source to one verified Hero.
    // A recovery pickup is also a single Hero arrival, possibly on a different executor.
    const pickupDelivery=event.receiverPolicy==='source-recovery-pickup-hero-reference';
    const coffinPlayerDelivery=event.receiverPolicy==='source-coffin-own-player-reference';
    const ownerDelivery=(event.receiverPolicy==null||event.receiverPolicy==='direct-hero-owner-reference')&&
      (event.targetEntityId??event.actorId)===event.actorId;
    const selfCover=field.inheritType?.rawValue===1&&field.combineType?.rawValue===3;
    if(!field.types?.includes(1001)||event.teamBuff||event.element.source.type!=='ConfigTBuffElementParams'||
        !(ownerDelivery||pickupDelivery||coffinPlayerDelivery)||
        event.inheritedLifetime&&!(selfCover&&event.sharedSelfInheritance)||event.sourceBuffParent||
        field.time<0||field.clearType?.rawValue!==0||
        field.inheritType?.rawValue!==0&&!selfCover||field.snapshot!==false||![1,3,4].includes(field.combineType?.rawValue)||
        field.elementEffectsList?.length||field.notDelElementDataList?.length||
        // Native conditions may saturate above one. Only genuinely fractional
        // admission would need independent recipient probability samples here.
        admission.probability>0&&admission.probability<1)return null;
    const conditions=field.conditionElements??[],hasConditionalChildren=conditions.some(row=>row.fields.Elements?.length||row.fields.NoDelElements?.length);
    const independentProperties=field.combineType.rawValue===3&&field.inheritType.rawValue===0&&!field.injectElementDataList?.length&&
      !!eventSample&&hasConditionalChildren&&conditions.every(({fields:c})=>!c.Elements.length&&c.NoDelElements.length>0&&
        c.ConditionList.every(item=>conditionKeepsSource(item.y))&&c.NoDelElements.every(ref=>{
          const child=nodes.get(`${ref.assetPath}|${ref.localId}`),f=child?.data.fields;
          return !ref.null&&isStaticSharedBuffProperty(child)&&f.time>0&&f.combineType.rawValue===4&&
            f.types?.includes(1001)&&!f.types.some(t=>[1000,1002,1003,1004].includes(t));
        }));
    if(!independentProperties&&(hasConditionalChildren||!field.injectElementDataList?.length))return null;
    const hasHeal=!independentProperties&&[1,3].includes(field.combineType.rawValue)&&(field.combineType.rawValue!==1||field.combineNumber<=0)&&
      field.injectElementDataList.every((ref,index)=>!ref.null&&
        isInstantOwnedHeal(nodes.get(`${ref.assetPath}|${ref.localId}`),event.propertyChildSamples?.[`injectElementDataList:${index}`]));
    if((pickupDelivery||field.time===0)&&!hasHeal)return null;
    if(!hasHeal&&(field.combineType.rawValue===1||event.sourceTimerParent)||
        event.sourceTimerParent&&event.sourceTimerParent.targetId!==event.actorId||selfCover&&hasHeal)return null;
    const delivery=planLocalTeamElementCopies(event,field,{
      allowSoloHero:hasHeal||selfCover||independentProperties||coffinPlayerDelivery,allowPlayerArrival:coffinPlayerDelivery});
    if(!delivery)return null;
    if(!conditionKeepsSource(params.function_1))return null;
    if(!hasHeal&&!independentProperties&&field.injectElementDataList.some((ref,index)=>{
      const child=nodes.get(`${ref.assetPath}|${ref.localId}`),f=child?.data.fields;
      // An Overlying parent can own an independently timed Overlying child.
      // For this shape both use the same receiver clock, duration and cap.
      const timedOwnedStacks=field.combineType.rawValue===4&&f?.combineType?.rawValue===4&&
        f.time===field.time&&f.combineNumber===field.combineNumber;
      return ref.null||!isStaticSharedBuffProperty(child)||!Number.isSafeInteger(event.propertyChildSamples?.[`injectElementDataList:${index}`])||
        (f.time!==-1&&!timedOwnedStacks)||f.types?.some(t=>t>=1000&&t<=1004)||
        field.combineType.rawValue===4&&(f.combineType.rawValue!==4||f.combineNumber!==field.combineNumber);
    }))return null;
    return {...delivery,origin:event,independentProperties,pickupDelivery};
  };
  const readLoadoutOwnerElementCountAt=({ownerActorId,operand,parameters,elementId,source,timeMs,sourceSequencePath})=>{
      const definition=nodes.get(`${source.assetPath}|${source.localId}`);
      if(!scenario.actors.some(a=>a.id===ownerActorId)||resolveCnCommonStackSource(definition)?.elementId!==elementId)
        throw new Error('装配原生Self查询需要当前共同Stack来源和真实角色');
      return resolveProperty({item:operand,parameters,event:{actorId:ownerActorId,selfEntityId:ownerActorId,timeMs,sourceSequencePath}});
    };
  const loadoutSkillStop=createCnNativeLoadoutSkillStopRuntime({scenario,binding:loadoutElements,journal:nativeLoadoutEvents,
    readOwnerElementCountAt:readLoadoutOwnerElementCountAt});
  const applyNativeLoadoutCommands=(event,result)=>{
    for(const command of result.commands){
      const totalMs=command.sourceIdentity.nativeDurationMs,
        life=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs,clock:policy.updateClock}),
        actual=admit({...command,durationMs:life.durationMs,sourceIdentity:{...command.sourceIdentity,
          ...(command.sourceIdentity.nativeSkillStopEventId?{nativeOwnerConditionEventId:command.sourceIdentity.nativeSkillStopEventId}:{})}},
          {lifetime:life.reference},{...event,id:`native-loadout-get:${event.id}`,executorEntityId:command.targetId});
      commands.push(actual);layerCommands.push(actual);timeline=null;
      const element=nodes.get(`${actual.sourceIdentity.asset}|${actual.sourceIdentity.localId}`);
      if(!element)throw new Error('原生装配属性缺少当前原始元素定义');
      enqueue({...event,id:`${command.id}:after-get`,kind:'actor-element-event',eventType:10,element,elementId:element.data.fields.elementConfigId,
           actorId:command.targetId,selfEntityId:command.targetId,elementSourceActorId:command.sourceActorId,
        ...(command.sourceIdentity.nativeSkillStopEventId?{nativeSkillId:command.sourceIdentity.skillId}:{}),
        sourceSequencePath:[...command.sourceSequencePath,1],replicationPolicy:'source-loadout-property-execution'});
    }
  };
  const observeElementGet=event=>{
    const f=event.element?.data.fields,holder=event.receiverKind==='player'?sourcePlayer?.id:event.selfEntityId??event.actorId;
    if(!f||f.elementConfigId!==event.elementId||!Array.isArray(f.types)||!holder)throw new Error('获取元素事件缺少实际接收者与配置');
    const actor=scenario.actors.find(a=>a.id===holder),initialHp=actorHpBaselines[holder]?.initialHp??actor?.initialHp??
      actor?.cnCultivationAttributes?.attributes?.find(a=>a.id===5)?.effectiveValue;
    const holderKind=scenario.actors.some(a=>a.id===holder)?'hero':holder===sourcePlayer?.id?'player':petInstances.has(holder)?'pet':'other',
      receipt={id:event.id,kind:'native-element-get-event',actionId:event.actionId??null,actorId:event.actorId,
        timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath],elementId:f.elementConfigId,
        elementSource:{asset:event.element.source.assetPath,localId:event.element.source.localId},elementTypes:[...f.types],
        holderEntityId:holder,holderKind,sourceActorId:event.elementSourceActorId??event.sourceActorId??event.actorId,
        holderOnField:holderKind==='hero'&&(binding.playerControlState||scenario.actors.length===1)?controlledAt(event)===holder:null,
        ...(stayCheckedOwners.has(holder)?{holderAlive:Number.isFinite(initialHp)?initialHp>0:null}:{}),
        ...(markerStayOwners.has(holder)?{holderInField:inFieldActors.has(holder)}:{}),
        replicationPolicy:event.replicationPolicy??'source-direct-element-execution',
        elementTimeSeconds:policy.updateClock?.localTimeAt?policy.updateClock.localTimeAt(event.timeMs):Math.fround(event.timeMs/1000)};
    journal.push(receipt);
    return receipt;
  };
  const enqueueCommonElementGet=(event,afterGet=true)=>{
    const beforeGet=acquisitionEventTypes.has(9);
    if(!afterGet&&!beforeGet)return;
    if(!sourcePlayer){if(elementGetOwners.size||beforeGet)throw new Error('共同印记获取需要已声明的共享玩家');return;}
    const player=requireSourcePlayer(event.actorId),elementId=event.element.data.fields.elementConfigId;
    if(!event.element.data.fields.types.includes(1001))throw new Error('共享印记缺少向Hero复制的原生标签');
    if(afterGet)enqueue({...event,id:`${event.id}:after-get:player`,kind:'actor-element-event',receiverKind:'player',eventType:10,
      elementId,sourceSequencePath:[...event.sourceSequencePath,1,0]});
    const members=teamPlayer?player.actorIds:[player.actorId];
    for(const [index,id]of members.entries())if(scenario.actors.find(a=>a.id===id)?.initialHp!==0){
      const path=[...event.sourceSequencePath,1,1,index],delivery={...event,kind:'actor-element-event',receiverKind:'hero',
        actorId:id,selfEntityId:id,elementSourceActorId:event.actorId,elementId,replicationPolicy:'source-shared-player-hero-copy-reference'};
      if(beforeGet)enqueue({...delivery,id:`${event.id}:before-get:hero:${id}`,eventType:9,acquisitionDelivery:'shared-mark-copy',sourceSequencePath:[...path,0]});
      if(afterGet)enqueue({...delivery,id:`${event.id}:after-get:hero:${id}`,eventType:10,sourceSequencePath:beforeGet?[...path,1]:path});
    }
  };
  const enqueueExistingMarkReceipts=gain=>{
    const afterGet=markerGetOwners.size>0;
    if(!acquisitionEventTypes.has(9)&&!afterGet)return;
    const ref=gain.sourceIdentity,element=nodes.get(`${ref?.assetPath??ref?.asset}|${ref?.localId}`);
    if(!resolveCnCommonStackSource(element))throw new Error('印记获取前回执缺少实际共享Stack定义');
    enqueueCommonElementGet({...gain,element},afterGet);
  };
  const markerCommand=(event,lifetime,options={})=>{
    const s=event.element.source,{identity,...overrides}=options;
    return admit({id:event.id,effectId:`cn-native-counter:${s.assetPath}|${s.localId}`,effectName:event.element.data.fields.elementNameVS?.value,
      operation:'apply',timeMs:event.timeMs,durationMs:lifetime.durationMs,sourceActorId:event.actorId,sourceActionId:event.actionId,
      targetKind:'actor',targetId:event.actorId,sourceSequencePath:event.sourceSequencePath,stackMode:'replace',maxStacks:1,stackDelta:1,modifiers:[],
      tags:['cn-native-counter'],sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,...overrides,
      sourceIdentity:{asset:s.assetPath,localId:s.localId,targetAsset:s.assetPath,targetLocalId:s.localId,sourceSequencePath:event.sourceSequencePath,
        sameFrameVisibility:'strict-source-sequence',...identity}},{lifetime:lifetime.reference},event);
  };
  const clearOwned=(key,event)=>{
    const area=actorAreas.get(key);if(area){area.agent.stop(event);flushArea(area,event);actorAreas.delete(key);}
    sourceInheritApplications.delete(key);
    for(const listenerKey of ownedSourceListeners.get(key)??[])closeActorSourceListener(listenerKey,event);
    ownedSourceListeners.delete(key);
    for(const child of ownedSkillChildren.get(key)?.values()??[])skillIndexEvents.push({...child,id:`${event.id}:remove-skill:${child.id}`,
      operation:'remove-source',timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,0,0]});
    ownedSkillChildren.delete(key);
    let index=0;
    for(const child of ownedChildren.get(key)?.values()??[]){
      // TriggerElement frees unique child instances. An expired/replaced Buff
      // must never remove a newer application of the same config on this Hero.
      const ownedApplication=child.sourceIdentity?.ownedTriggerApplicationId??child.sourceIdentity?.ownedBuffApplicationId;
      if((ownedApplication||child.sourceIdentity?.clearPolicy==='owned-source-field-exit-reference')&&
          expiryApplications.get(`${child.targetId}|${child.effectId}`)!==child.id)continue;
      const path=[...event.sourceSequencePath,0,index++],id=`${event.id}:owned:${index}`;
      const command={...child,id,operation:'remove',timeMs:event.timeMs,sourceSequencePath:path,modifiers:[],
        stackMode:'replace',stackDelta:0,sourceIdentity:{...child.sourceIdentity,sourceSequencePath:path,sameFrameVisibility:'strict-source-sequence',
          ...(event.clearTrigger?{clearTrigger:event.clearTrigger,clearSourceActorId:event.clearSourceActorId}:{} )}};
      delete command.sourceIdentity.initializationPolicy;
      commands.push(command);layerCommands.push(command);expiryApplications.delete(`${child.targetId}|${child.effectId}`);
      const identity=child.sourceIdentity??{},element=nodes.get(`${identity.targetAsset??identity.asset}|${identity.targetLocalId??identity.localId}`);
      const ownedBuffRemoval=ownedApplication&&element?.source.type!=='ConfigTChangePropertyElementParams';
      journal.push({id,actorId:child.sourceActorId??event.actorId,targetEntityId:child.targetId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:path,
        kind:ownedBuffRemoval?'native-owned-buff-remove':'native-owned-property-remove',elementId:element?.data.fields.elementConfigId,sourceKey:child.effectId,applied:true,
        ...(identity.immunityTagIds?{effectName:child.effectName,immunityTagIds:identity.immunityTagIds}:{}),
        ...(identity.teamProperty?{teamProperty:identity.teamProperty}:{}),
        ...(identity.teamBuff?{teamBuff:identity.teamBuff}:{}),
        ...(event.sourcePolicy?{sourcePolicy:event.sourcePolicy}:{} )});
    }
    ownedChildren.delete(key);timeline=null;
  };
  const clearFriendlyEntityRoots=(entry,event,kind)=>{
    journal.push({id:`${event.id}:entity-release`,kind:'native-entity-release',actorId:entry.request.actorId,
      actionId:entry.request.actionId,targetEntityId:entry.request.instanceId,nativeEntityKind:kind,
      timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath],sourcePolicy:`source-native-${kind}-release-reference`});
    for(const [index,key]of [...(entry.friendlyRootKeys??[])].entries()){
      const applicationId=expiryApplications.get(key),command=commands.findLast(c=>c.id===applicationId);if(!command)continue;
      const identity=command.sourceIdentity,element=nodes.get(`${identity.targetAsset??identity.asset}|${identity.targetLocalId??identity.localId}`);
      enqueue({id:`${event.id}:friendly-remove:${index}`,kind:'native-expiry',key,expectedApplicationId:applicationId,command,
        actorId:command.sourceActorId,actionId:command.sourceActionId,targetEntityId:entry.request.instanceId,executorEntityId:entry.request.instanceId,
        selfEntityId:command.sourceActorId,sourceEntityId:command.sourceActorId,elementId:element.data.fields.elementConfigId,
        timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,2,index],lifetime:identity.elementLifetime,
        clearTrigger:`source-native-${kind}-release`,sourcePolicy:`source-native-${kind}-release-reference`});
    }
  };
  const injectTrack=(event,parentCommand=null)=>{
    if(!supportsCnNativeTrackGroupSource(event.element))throw new Error('动作分组元素的当前来源尚未绑定');
    const f=event.element.data.fields,s=event.element.source,p=f.formulaParams.fields,type=f.combineType.rawValue;
    const condition=evaluate(event,p.function_1,p.formulaParamValues);
    const admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
    journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,elementId:f.elementConfigId,
      kind:'native-track-group-element',admission,condition});
    if(!admission.admitted)return;
    const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:f.time,clock:policy.updateClock});
    let command={id:event.id,effectId:`cn-native-counter:${s.assetPath}|${s.localId}${parentCommand?':owned:'+parentCommand.effectId:''}`,
      effectName:f.elementNameVS?.value??String(f.elementConfigId),operation:'apply',timeMs:event.timeMs,durationMs:lifetime.durationMs,
      sourceActorId:event.actorId,sourceActionId:event.actionId,targetKind:'actor',targetId:event.targetEntityId??event.actorId,
      sourceSequencePath:event.sourceSequencePath,stackMode:type===3?'replace':'stack',maxStacks:type===3?1:f.combineNumber,stackDelta:1,
      sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,tags:['cn-native-counter','cn-native-track-group'],modifiers:[],
      sourceIdentity:{asset:s.assetPath,localId:s.localId,targetAsset:s.assetPath,targetLocalId:s.localId,sourceSequencePath:event.sourceSequencePath,
        sameFrameVisibility:'strict-source-sequence',...(parentCommand?{ownedParentEffectId:parentCommand.effectId}:{})}};
    command=admit(command,{lifetime:lifetime.reference},event);
    if(parentCommand){const key=`${parentCommand.targetId}|${parentCommand.effectId}`;
      if(!ownedChildren.has(key))ownedChildren.set(key,new Map());ownedChildren.get(key).set(command.effectId,command);}
    commands.push(command);layerCommands.push(command);timeline=null;
  };
  const scheduleActorTime=(listener,previousTimeMs)=>{
    const clock=policy.updateClock;
    if(clock?.policy!=='source-unscaled-grid-reference')throw new Error('周期元素需要原生更新时钟');
    const timeMs=(Math.floor(previousTimeMs/clock.stepMs)+1)*clock.stepMs;
    if(timeMs>scenario.time.durationMs||timeMs>listener.endMs)return;
    // AliveElementSystem updates every element before its removal sweep.
    // A live timer can therefore execute on the frame reaching totalTime.
    const receiver=listener.command.targetId;
    const order=petElementOrder.get(receiver)??scenario.actors.findIndex(actor=>actor.id===receiver);
    const sourceSequencePath=[timeMs/clock.stepMs,4,order,0,listener.order];
    enqueue({id:`${listener.origin.id}:time-update:${timeMs}`,kind:'actor-time-update',listener,previousTimeMs,timeMs,
      actorId:listener.origin.actorId,actionId:listener.origin.actionId,sourceSequencePath,controlSourceSequencePath:sourceSequencePath});
  };
  const listensToActor=(listener,event)=>!listener.runtime.petSkill&&!listener.runtime.nativePetSkill&&!listener.runtime.petBeforeGet&&
    !event.nativePetDamage?.fixedPassiveLineage?.includes(listener.origin.nativeFixedPetPassive?.skillId)&&
    !!listener.runtime.actualSettlementOnly===!!event.actualOwnerReceipt&&
    (listener.runtime.petDamage?listener.command.targetId===event.nativePetDamage?.instanceId:!event.nativePetDamage)&&
    (!listener.registeredBreakEntityId||listener.registeredBreakEntityId===event.nativeDealBreak?.attackerEntityId)&&
    (!listener.partyBreakTargetId||listener.partyBreakTargetId===event.nativeTargetBreak?.targetId)&&
    !(listener.runtime.ownerHeal&&event.eventType===44&&['enemy','pet'].includes(event.healerEntityKind))&&
    (listener.runtime.nativePetOwnerElementGet?event.eventType===10&&(listener.runtime.nativePetTeamElementGet||listener.origin.actorId===(event.nativeElementGet?.holderEntityId??event.actorId)):
    listener.runtime.nativePetSwitchEnter?event.eventType===34&&listener.origin.actorId===event.actorId:
    listener.runtime.petAfterGet?event.eventType===10&&listener.command.targetId===event.actorId:
    listener.runtime.nativeFixedPetGet?event.eventType===10&&listener.command.targetId===event.nativeElementGet?.holderEntityId:
    listener.runtime.partyDamage?scenario.actors.some(actor=>actor.id===event.actorId):
    listener.runtime.ownerAcquisition?listener.origin.actorId===event.nativeAcquisition?.holderActorId&&listener.runtime.eventType===event.eventType&&
      (!listener.runtime.acquisitionElementIds.length||listener.runtime.acquisitionElementIds.includes(event.elementId)):
      listener.origin.actorId===(listener.runtime.ownerElementGet||listener.runtime.markerPhase&&listener.runtime.eventType===10?
        event.nativeElementGet?.holderEntityId:event.actorId));
  const executeSourceTrigger=(runtime,event,origin)=>{
    if(runtime.nativeFixedPetGet||origin?.nativeFixedPetPassive)event={...event,testFixedBondCondition:(condition,parameters)=>{
      const holder=origin.targetEntityId;
      if(condition.conditionParam1===7)return hasExecutedElement({entityId:holder,elementId:condition.conditionParam2,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
      return evaluate({...origin,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
        selfEntityId:holder,targetEntityId:holder,sourceEntityId:origin.nativePetInstanceId},condition.conditionParam2,parameters).value>0;
    }};
    const clockEvent=policy.updateClock.localTimeAt?{...event,elementTimeSeconds:policy.updateClock.localTimeAt(event.timeMs)}:event;
    if(!runtime.ownerLayerConditions)return runtime.execute({...clockEvent,testPetRandomCondition:(id,parameters)=>{
      const program=binding.formulas.find(row=>row.id===id);
      if(id!==200001||program?.formula[0]?.elementType!==0||program?.formula[0]?.typeInt!==5)
        throw new Error('奇波随机条件缺少原生公式 200001');
      // InnerCalculate function 5 draws an integer in [0, 10000).
      // Substitute that single draw and evaluate the remaining original RPN.
      const [random,...rest]=program.formula;
      const sample=eventSample();
      return evaluateCnNativeFormula({program:{...program,
        formula:[{...random,elementType:4,customMyFloat:{_serializedValue:sample*65536}},...rest]},parameters}).value>0;
    }});
    const ownerElementChecks=[],ownerActorId=event.actorId;
    const result=runtime.execute({...clockEvent,evaluateOwnerLayerCondition:(binding,parameters)=>{
      if(!scenario.actors.some(actor=>actor.id===ownerActorId))throw new Error('技能持有条件缺少实际英雄');
      const {formulaId,index,...identity}=binding;
      const evaluation=evaluate({...event,selfEntityId:ownerActorId},formulaId,parameters);
      const count=evaluation.trace.find(item=>item.index===index&&item.itemType===1)?.value;
      if(!Number.isSafeInteger(count)||count<0)throw new Error('技能持有条件缺少实际层数');
      const passed=qFromFloat(evaluation.value)>0n;
      ownerElementChecks.push({...identity,ownerActorId,count,conditionFormula:formulaId,formulaValue:evaluation.value,passed});
      return passed;
    }});
    return ownerElementChecks.length?{...result,ownerElementChecks}:result;
  };
  const sourceTriggerEvent=(event,runtime)=>{
    const current=['before-skill-build','before-skill-window'].includes(runtime.damageChainPhase)&&event.eventType===5?{...event,
      skillSlot:event.skillSlot??event.action?.sourceSlot??resolveCnNativeActionSlot({
        actor:scenario.actors.find(actor=>actor.id===event.actorId),skillId:event.skillControlId??event.skillId})}:runtime.partyDamage?{...event,
      skillSlot:event.skillSlot??resolveCnNativeActionSlot({actor:scenario.actors.find(actor=>actor.id===event.actorId),skillId:event.nativeSkillId??event.skillId}),
      isControlling:controlledAt(event)===event.actorId}:event;
    if(!runtime.targetSkillStateCondition||runtime.eventType!==event.eventType)return current;
    const targetActorId=event.eventTargetActorId;
    if(!scenario.actors.some(actor=>actor.id===targetActorId))throw new Error('Target逻辑状态缺少实际触发目标角色');
    const targetInSkill=binding.mainSkillLifecycles.some(life=>{
      if(life.actorId!==targetActorId)return false;
      if(!Number.isSafeInteger(life.startedAtMs)||!Array.isArray(life.startSourceSequencePath))throw new Error('Target主技能状态缺少实际开始时点');
      if(life.startedAtMs>event.timeMs||life.startedAtMs===event.timeMs&&compareSourceSequencePaths(life.startSourceSequencePath,event.sourceSequencePath)>0)return false;
      if(!life.playerStopApplied)return true;
      if(!Number.isSafeInteger(life.stoppedAtMs)||!Array.isArray(life.stopSourceSequencePath))throw new Error('Target主技能状态缺少实际结束顺序');
      if(event.timeMs!==life.stoppedAtMs)return event.timeMs<life.stoppedAtMs;
      // Lost-element callbacks run in the native element phase, after the
      // standing main player's stop/Idle phase in this reference scene.
      return compareSourceSequencePaths(event.sourceSequencePath,life.stopSourceSequencePath)<=0;
    });
    return {...current,targetInSkill,logicalStatePolicy:'source-standing-main-player-fsm-reference'};
  };
  const executePetElementalTrigger=(origin,runtime,position)=>{
    const receiver=origin.targetEntityId??origin.actorId;
    const actualMask=readElementalMask(receiver);
    if(!Number.isSafeInteger(actualMask))throw new Error('周期元素条件缺少实际接收者属性');
    const passed=runtime.masks.every(mask=>(mask&actualMask)!==0);
    const id=`${origin.id}:elemental:${position.timeMs}`;
    journal.push({id,kind:'native-pet-elemental-trigger',policy:runtime.policy,actorId:origin.actorId,targetEntityId:receiver,
      actionId:origin.actionId,timeMs:position.timeMs,sourceSequencePath:position.sourceSequencePath,
      elementId:origin.element.data.fields.elementConfigId,nativePetCastId:origin.nativePetCastId,
      nativePetInstanceId:origin.nativePetInstanceId,elementalCondition:{entityId:receiver,actualMask,requiredMasks:runtime.masks,passed}});
    if(!passed)return;
    for(const [index,child]of runtime.children.entries())enqueue({...origin,id:`${id}:child:${index}`,kind:child.kind,
      element:child.element,sourceKey:`${child.element.source.assetPath}|${child.element.source.localId}`,
      timeMs:position.timeMs,sourceSequencePath:[...position.sourceSequencePath,index],
      targetEntityId:receiver,randomSample:eventSample(),
      ...(child.kind==='buff'?{propertyChildSamples:sampleBuffChildren(child.element)}:{})});
  };
  const publishPetHpChange=(event,instanceId,state)=>enqueue({
    id:`${event.id}:pet-hp-change`,kind:'source-pet-hp-change',eventType:13,actorId:event.actorId,
    eventEntityId:instanceId,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,0],
    hp:state.currentHp,maxHp:state.maxHp,
  });
  const petHpConditions=(origin,position)=>c=>{
    const pet=petInstances.get(origin.targetEntityId),hpState=entityHealingStates.get(origin.targetEntityId);
    if(c.conditionParam1===10)return hasExecutedElement({entityId:pet.id,elementId:c.conditionParam2,
      timeMs:position.timeMs,sourceSequencePath:position.sourceSequencePath});
    const program=binding.formulas.find(row=>row.id===c.conditionParam2);
    const maximum=position.maxHp??hpState?.maxHp??pet.panel.get(5);
    const current=position.hp??hpState?.currentHp??maximum;
    return evaluateCnNativeFormula({program,parameters:origin.element.data.fields.formulaParams.fields.formulaParamValues,
      resolveProperty:item=>{
        if(item.targetType!==1||![-2,5].includes(item.typeInt)||item.customInt!==0||item.prefix!==1||item.isFilter!==0)
          throw new Error('奇波生命条件缺少实际生命属性');
        return item.typeInt===-2?current:maximum;
      }}).value>0;
  };
  const evaluatePetTargetHp=(origin,program)=>{
    const receiver=origin.targetEntityId,pet=petInstances.get(receiver),state=entityHealingStates.get(receiver);
    const maximum=state?.maxHp??pet?.panel.get(5),current=state?.currentHp??maximum;
    if(!Number.isFinite(maximum)||maximum<=0||!Number.isFinite(current))throw new Error('奇波受元素时的生命状态缺少来源');
    const evaluation=evaluateCnNativeFormula({program,parameters:origin.element.data.fields.formulaParams.fields.formulaParamValues,
      resolveProperty:item=>item.typeInt===-2?current:maximum});
    return {hp:current,maxHp:maximum,evaluation};
  };
  const enqueuePetHpProperty=(origin,child,position,id)=>enqueue({...origin,id:`${id}:property`,kind:'property',element:child,
    nativeBehaviorWindow:undefined,sourceKey:`${child.source.assetPath}|${child.source.localId}`,
    timeMs:position.timeMs,sourceSequencePath:[...position.sourceSequencePath,0],randomSample:eventSample()});
  const dispatchPetBeforeElement=event=>{
    const receiver=event.targetEntityId,elementId=event.element.data.fields.elementConfigId;
    const position={...event,eventType:9,battleTimeSeconds:event.timeMs/1000,
      sourceSequencePath:[...event.sourceSequencePath,0]};
    const active=resolveActiveEffectsAt(effects(),position.timeMs,{targetKind:'actor',targetId:receiver,calculatorOnly:true,
      settlingSourceSequencePath:position.sourceSequencePath});
    for(const listener of actorSourceListeners.values()){
      const {origin,runtime,command}=listener;
      if(!runtime.petBeforeGet||command.targetId!==receiver||runtime.elementId!==elementId||
          !active.some(effect=>effect.effectId===command.effectId))continue;
      const health=evaluatePetTargetHp(origin,runtime.program);
      const result=runtime.controller.execute({...position,hpPassed:health.evaluation.value>0});
      const id=`${origin.id}:before-get:${event.id}`;
      journal.push({id,kind:'native-pet-before-element',policy:runtime.policy,actorId:origin.actorId,targetEntityId:receiver,actionId:origin.actionId,
        timeMs:position.timeMs,sourceSequencePath:position.sourceSequencePath,elementId,nativePetCastId:origin.nativePetCastId,
        nativePetInstanceId:receiver,passed:result.passed,count:result.count,...health});
      if(!result.passed)continue;
      enqueuePetHpProperty(origin,runtime.child,position,id);
      if(result.finished)enqueue({kind:'source-listener-finished',id:`${id}:finished`,actorId:origin.actorId,actionId:origin.actionId,
        timeMs:position.timeMs,sourceSequencePath:[...position.sourceSequencePath,1],listener});
    }
  };
  const enqueuePetBattleChild=(origin,child,id,timeMs,path,sourceEvent=null)=>{
    const sourceKey=`${child.element.source.assetPath}|${child.element.source.localId}`;
    const tgt=child.effectTargetType;
    if(tgt===19||tgt===1&&origin.nativeFixedPetPassive){
      const targetId=origin.nativeFixedPetPassive?
        (tgt===1?sourceEvent?.nativePetDamage?.targetId:
          sourceEvent?.nativePetLockTargetId??petRuntime.casts.get(sourceEvent?.nativePetDamage?.castId)?.sourceLockTargetId??
            lockedPetEnemyAt(origin.nativePetInstanceId,sourceEvent??origin)):
        sourceEvent?.nativePetDamage?.targetId??sourceEvent?.nativePetLockTargetId;
      if(!['property','pet-gene-selection','pet-fixed-selection','pet-fixed-target'].includes(child.kind)||!Number.isSafeInteger(origin.nativeSkillId))
        throw new Error('奇波对敌属性缺少实际来源技能');
      if(targetId!==scenario.enemy.id)return;
      const selection=['pet-gene-selection','pet-fixed-selection'].includes(child.kind);
      const listenerOrigin={timeMs:origin.timeMs,sourceSequencePath:origin.sourceSequencePath};
      enqueue({...origin,id,kind:selection?child.kind:'triggered-target',element:child.element,actionId:null,timeMs,sourceSequencePath:path,
        ...(selection?{randomSample:eventSample()}:{}),
        ...(origin.nativeFixedPetPassive?{nativeFixedPetPassive:{...origin.nativeFixedPetPassive,listenerOrigin,
          ...(sourceEvent?.nativePetDamage?{causeHitKey:sourceEvent.nativePetDamage.hitKey}:
            {causeStopId:sourceEvent?.id,causeStopCastId:sourceEvent?.nativePetCastId}),
          lineage:[...(sourceEvent?.nativePetDamage?.fixedPassiveLineage??[]),origin.nativeFixedPetPassive.skillId]}}:{}),
        targetId,selfEntityId:origin.nativePetInstanceId,sourceEntityId:origin.nativePetInstanceId,
        ...(sourceEvent?.nativePetDamage?{causedByHitKey:sourceEvent.nativePetDamage.hitKey,nativePetDamage:sourceEvent.nativePetDamage}:{}),
        sourceListenerOrigin:listenerOrigin,
        triggerElementId:origin.element.data.fields.elementConfigId,acquisitionActionId:origin.actionId});
      return;
    }
    const controlled=tgt===3?controlledAt({timeMs,sourceSequencePath:path,controlSourceSequencePath:path}):null;
    const receivers=tgt===0?[origin.targetEntityId]:
      tgt===2?[sourceEvent?.nativePetDamage?.instanceId].filter(Boolean):
      tgt===8?[origin.actorId]:
      tgt===11?[petRuntime.casts.get(origin.nativePetCastId)?.geneProvenance?origin.targetEntityId:
        sourceEvent?.nativeElementGet?.holderEntityId??sourceEvent?.actorId??origin.targetEntityId]:
      tgt===3?(controlled?[controlled]:[]):
      tgt===15?livingHeroRecipients(null):
      // AllyKiBoBattle (26) queries the duel's KiBoCardProperty.State.Battle. This fixed scene has no such entities.
      tgt===16?[...petInstances.keys()]:[];
    for(const [idx,targetEntityId]of receivers.entries()){
      const recId=receivers.length>1?`${id}:tgt:${targetEntityId}`:id;
      const recPath=receivers.length>1?[...path,idx]:path;
      const order=petElementOrder.get(targetEntityId)??scenario.actors.findIndex(actor=>actor.id===targetEntityId);
      const isHero=scenario.actors.some(actor=>actor.id===targetEntityId);
      const healFn2=child.kind==='actor-heal'?child.element.data.fields.formulaParams?.fields?.function_2:null;
      const spContext=child.kind==='actor-sp'&&sourceEvent?.nativeElementGet?{
        actorId:sourceEvent.nativeElementGet.sourceActorId??sourceEvent.actorId,
        actionId:sourceEvent.actionId??null,
        nativeElementGet:sourceEvent.nativeElementGet,
        causedByHitKey:sourceEvent.hitKey??sourceEvent.causedByHitKey,
        selfHeroGrade:binding.gradeByActor?.[targetEntityId],
        sourceHeroGrade:binding.gradeByActor?.[origin.actorId],
      }:{};
      enqueue({...origin,id:recId,kind:child.kind,element:child.element,timeMs,sourceSequencePath:recPath,sourceKey,
        nativePetBattleChain:true,randomSample:eventSample(),targetEntityId,selfEntityId:targetEntityId,executorEntityId:targetEntityId,
        sourceEntityId:origin.nativePetInstanceId,
        ...(origin.nativeFixedPetPassive?{fixedPetTriggerEventId:sourceEvent?.id??null}:{}),
        ...(order>=0?{receiverElementUpdateOrder:order}:{}),
        ...(child.kind==='buff'?{propertyChildSamples:sampleBuffChildren(child.element)}:{}),
        ...(child.kind==='timed-specific-filter'?{ownedLevelParameters:null,nativePetDirectImmunity:true,dispelOnly:true}:{}),
        ...(child.kind==='timed-type-filter'?{ownedLevelParameters:null,nativePetDirectImmunity:true,dispelOnly:true}:{}),
        ...(child.kind==='actor-heal'&&isHero&&healFn2===108?{healingExecutionPolicy:'source-after-skill-party-recipient-heal-reference'}:{}),
        ...(child.kind==='actor-heal'&&healFn2===2&&origin.nativeFixedPetPassive?
          {selfEntityId:origin.nativePetInstanceId,healingExecutionPolicy:'source-fixed-pet-attack-heal-reference',
            ownedLevelParameters:resolveCnPetElementLevelParameters({instance:petInstances.get(origin.nativePetInstanceId),
              cast:petRuntime.casts.get(origin.nativePetCastId)})}:{}),
        ...spContext});
    }
  };
  const petSkillRequest=(origin,profile,position,id)=>({
    id,actorId:origin.actorId,nativePetInstanceId:origin.nativePetInstanceId,originCastId:origin.nativePetCastId,
    skillId:profile.skillId,requestedIndex:profile.requestedIndex,elementId:origin.element.data.fields.elementConfigId,
    sourceKey:origin.sourceKey,timeMs:position.timeMs,sourceSequencePath:position.sourceSequencePath,policy:profile.policy
  });
  const registerActorTrigger=(event,parent=null,sourceRuntime=null)=>{
    const scopeExclusion=scopedExclusion(event,event.element);
    let petSkillReceiver=null,companionSkillReference=false,companionTimer=false;
    if(scopeExclusion){
      const element=event.element,fields=element.data.fields;
      if(scopeExclusion.reason==='pet-listener-without-receiver'){
        // Listener enum 9 is SelfPet, unlike effect enum 9 (Pet).
        if(fields.triggerTargetType.rawValue!==9)throw new Error('奇波停技监听必须使用来源 SelfPet');
        petSkillReceiver=petsByOwner.get(event.actorId);
        if(!petSkillReceiver)return true;
        if(fields.triggerParam1!==6)throw new Error('当前仅绑定奇波实际停技监听');
        companionSkillReference=true;
        // Use the common Self skill recognizer after binding the actual Pet
        // receiver; never dispatch the event as the wearing Hero's stop.
        event={...event,targetEntityId:petSkillReceiver.id,element:{...element,data:{...element.data,fields:{...fields,
          triggerTargetType:{...fields.triggerTargetType,rawValue:0}}}}};
      }else if(scopeExclusion.reason==='pet-effect-suffix-without-receiver'){
        if(petInstances.size)companionSkillReference=true;
        else event={...event,element:{...element,data:{...element.data,fields:{...fields,
          triggerEffectList:fields.triggerEffectList.slice(0,scopeExclusion.keptEffectCount)}}}};
      }else if(scopeExclusion.reason==='pet-effects-without-receiver'){
        if(!petsByOwner.has(event.actorId))return true;
        // Ordinary PetExitFinish changes display/collision only. SelfPet
        // still resolves this bound living executor; ExitBattleField is
        // emitted by SwitchHeroFinish, not by the companion's hide.
        companionTimer=true;
      }else return true;
    }
    if(!actorSourceEnabled)return false;
    const fixedScene=scenario.sourceProject?.metadata?.cnBossScenario;
    const program=event.loadoutProgram,profile=event.loadoutActivation?.profile,battle=binding.fixedBattleReference;
    const fixedBattleProgram=program&&program===profile?.nativeFixedBattleEffects?program:null,
      breakProgram=program&&program===profile?.nativeTimedTargetBreak?program:null,timedPropertyProgram=profile?.nativeTimedProperty;
    const ownsPropertyLayerTimer=timedPropertyProgram?.propertyLayerSources?.length&&
      cnLoadoutElementKey(timedPropertyProgram.rootSource)===cnLoadoutElementKey(event.element.source);
    const livingBattle=fixedScene?.enemyAttacks===false&&fixedScene.enemyMoves===false&&fixedScene.defaultHit===true&&
      battle?.policy==='fixed-target-living-source-battle-reference'&&battle.targetId===scenario.enemy.id&&battle.battleActive===true&&
      battle.sourceActorIds?.includes(event.actorId);
    if((fixedBattleProgram||breakProgram||program?.requiresBattleLifecycle)&&!livingBattle)
      throw new Error('在战装配需要当前固定 Boss 在战、存活且无来袭参考');
    const breakTimer=breakProgram?.rootSources.some(ref=>cnLoadoutElementKey(ref)===cnLoadoutElementKey(event.element.source)),
      breakListener=breakProgram&&event.sourceTimeTrigger?.policy===breakProgram.policy&&event.sourceTimerParent&&
        cnLoadoutElementKey(breakProgram.listenerSource)===cnLoadoutElementKey(event.element.source);
    const triggerFields=event.element.data.fields;
    const partyBreakListener=event.actionId!=null&&livingBattle&&scenario.build===CN_PUBLIC_BETA_BUILD&&
      triggerFields.triggerParam1===27&&triggerFields.triggerTargetType?.rawValue===17&&triggerFields.triggerCounter===1&&
      (event.targetEntityId??event.actorId)===event.actorId&&(event.sourceEntityId??event.actorId)===event.actorId;
    const markerTimer=program?.timerSource&&program===profile?.nativeMarkerEffects&&
      cnLoadoutElementKey(program.timerSource)===cnLoadoutElementKey(event.element.source);
    const resolveEnemyBreakListener=element=>cnLoadoutElementKey(element.source)===cnLoadoutElementKey(breakProgram.listenerSource)?
      createCnActorSourceTrigger({element,objects,formulas:binding.formulas,targetBreakReference:'owner-registered-enemy-reference'}):null;
    const itemSkill=event.nativeExecutorPolicy==='source-coffin-executor-reference'&&event.targetEntityId===event.summonedItemInstanceId&&
      event.element.data.fields.triggerParam1===6;
    const itemDamage=event.element.data.fields.triggerParam1===2&&(event.nativeExecutorPolicy==='source-coffin-executor-reference'&&
      event.targetEntityId===event.summonedItemInstanceId||binding.coffinTargetTriggerSources?.includes(`${event.element.source.assetPath}|${event.element.source.localId}`));
    const enemyDamage=event.nativeExecutorPolicy==='source-enemy-executor-reference'&&event.targetEntityId===event.nativeEnemyInstanceId&&
      event.element.data.fields.triggerParam1===2;
    if(event.nativeExecutorPolicy==='source-coffin-executor-reference'&&event.targetEntityId!==event.actorId&&!itemSkill&&!itemDamage)return false;
    const resolveDamageListener=element=>createCnActorSourceTrigger({element,objects,
      skillLogicRows:binding.skillLogicRows,formulas:binding.formulas,actorDamageReference:true});
    const companionProfile=companionTimer?createCnCompanionTimeTriggerProfile({element:event.element,objects,formulas:binding.formulas}):null;
    if(companionTimer&&!companionProfile)throw new Error('实际奇波周期效果来源形状未绑定');
    const directPetSource=event.receiverPolicy==='source-pet-direct-own-reference'&&petInstances.has(event.nativePetInstanceId)&&
      event.sourceEntityId===event.nativePetInstanceId&&event.selfEntityId===event.nativePetInstanceId;
    const versionedPetSource=scenario.sourceSnapshot?.id===publicBetaRoster.sourceSnapshotId||
      isCnLive35102511Build(scenario.build)&&scenario.sourceSnapshot?.id===CN_LIVE_35102511_SOURCE_ID;
    const directPetReceiver=directPetSource&&event.targetEntityId===event.nativePetInstanceId&&versionedPetSource;
    const petBattleTrigger=directPetReceiver&&battle?.battleActive===true&&(event.nativePetPassive||event.nativePetBattleChain)?
      createCnPetBattleTriggerProfile({element:event.element,objects,formulas:binding.formulas}):null;
    const petSkillTrigger=directPetReceiver&&(event.nativePetPassive||event.nativePetBattleChain)?
      createCnPetSkillTriggerProfile({element:event.element,objects,formulas:binding.formulas}):null;
    const petAcquireCast=directPetReceiver?createCnPetOnAcquireCastProfile(event.element):null;
    const petDamageCastProfile=directPetReceiver?resolveCnPetAfterDamageCastProfile(event.element):null;
    const petDamageCast=petDamageCastProfile?{
      ...createCnEventTriggerController({f:event.element.data.fields,eventType:2,
        matches:source=>petDamageCastProfile.conditionSkillIds.every(id=>id===source.skillId),effects:[petDamageCastProfile]}),
      eventType:2,petDamage:true,petDamageCast:petDamageCastProfile,actualSettlementOnly:true,
      policy:petDamageCastProfile.policy
    }:null;
    const petHealingTimer=directPetSource?
      createCnPetHealingTimerProfile({element:event.element,objects,formulas:binding.formulas,
        livingSource:fixedScene?.enemyAttacks===false&&battle?.battleActive===true}):null;
    const petElementalTrigger=directPetSource&&versionedPetSource?
      createCnPetElementalTriggerProfile({element:event.element,objects,formulas:binding.formulas}):null;
    const petElementAdmission=directPetSource&&event.targetEntityId===event.nativePetInstanceId&&fixedScene?.enemyAttacks===false?
      createCnPetElementAdmissionProfile({element:event.element,objects,formulas:binding.formulas}):null;
    const petAfterElement=directPetSource?createCnPetAfterElementProfile({element:event.element,objects,formulas:binding.formulas}):null;
    const contactZero=['source-pet-bullet-contact-reference','source-pet-v2-contact-reference'].includes(event.receiverPolicy)?
      resolveCnZeroElementInjectionProfile({element:event.element,objects,targetReference:true}):null;
    const petAfterDamage=directPetSource&&event.targetEntityId===event.nativePetInstanceId&&fixedScene?.enemyAttacks===false&&
      battle?.battleActive===true?createCnPetAfterDamageTrigger({element:event.element,objects,formulas:binding.formulas}):null;
    const petCast=petRuntime?.casts.get(event.nativePetCastId),geneSource=petCast?.geneProvenance;
    const fixedPassive=!geneSource&&versionedPetSource&&event.nativePetPassive===true&&petCast?.passive===true;
    if(fixedPassive)event={...event,nativeFixedPetPassive:{skillId:petCast.skillId,slot:petCast.slot,sourceKey:event.sourceKey}};
    const fixedBond=fixedPassive&&[520174,520189,520190].includes(petCast.skillId)&&
      event.element.data.fields.elementConfigId>=520174001&&event.element.data.fields.elementConfigId<=520174027;
    const petExtended=(directPetReceiver||fixedBond&&event.nativePetBattleChain)&&(event.nativePetPassive||event.nativePetBattleChain)?
      createCnPetExtendedPassiveProfile({element:event.element,objects,formulas:binding.formulas,battleActive:battle?.battleActive===true,
        geneSource,fixedPassive,fixedBond,enemyId:scenario.enemy.id,live:isCnLive35102511Build(scenario.build)}):null;
    const resolveNativeLayerControlTimeTrigger=element=>{
      const tf=element?.data.fields,tp=tf?.formulaParams?.fields;
      if(element?.source.type!=='ConfigTTriggerElementParams'||tf.triggerType?.rawValue!==0||tf.triggerParam1!==1||
        !Number.isSafeInteger(tf.triggerParam2)||tf.triggerParam2<=0||!Number.isSafeInteger(tf.duration)||!(tf.duration===-1||tf.duration>0)||
        !Number.isSafeInteger(tf.triggerFrequency)||tf.triggerFrequency<0||tf.combineType?.rawValue!==3||tf.clearType?.rawValue!==0||
        tf.inheritType?.rawValue!==0||tf.executeTargetType?.rawValue!==0||tf.triggerTargetType?.rawValue!==0||
        tf.triggerTargetParam1!==0||tf.triggerTargetParam2!==0||tf.triggerConditionType?.rawValue!==0||
        tf.snapshot!==false||tf.deleteChildElement!==false||tf.sustainElement!==0||tf.mutuallyExclusiveId!==0||tf.stateType!==0||
        typeof tf.timeExeFirstFrame!=='boolean'||tf.triggerIntervalTimes!==1||
        ['triggerConditionList','zeroEffectList','finishEffectList','zeroTriggerConditionList','finishTriggerConditionList','cancelWithTags'].some(key=>!Array.isArray(tf[key])||tf[key].length)||
        tp?.function_1!==1||tp.formulaParamValues?.[6]!==10000||(formulaIndex.get(1)??[]).length!==1||
        !Array.isArray(tf.triggerEffectList)||!tf.triggerEffectList.length||
        (event.targetEntityId??event.actorId)!==event.actorId||!scenario.actors.some(actor=>actor.id===event.actorId))return null;
      const children=[];
      for(const effect of tf.triggerEffectList){
        const e=effect.fields,ref=e?.targetElementUID,child=!ref?.null&&nodes.get(`${ref?.assetPath}|${ref?.localId}`),cf=child?.data.fields;
        if(!child||e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||e.bParam1||e.bParam2||e.bParam3||e.considerInterrupt||
          ['param1','param2','param3','param4','param5','fParam1'].some(key=>e[key]!==0)||
          child.source.type!=='ConfigTLayerControlElementParams'||cf.injectType!==0||cf.intParams?.length||cf.injectElementList?.length||
          !Array.isArray(cf.injectElementDataList)||cf.injectElementDataList.some(item=>!item?.null&&!nodes.has(`${item.assetPath}|${item.localId}`)))return null;
        children.push({element:child,kind:'layers',effectTargetType:0});
      }
      const clock=createCnTimeLoopClock({intervalMs:tf.triggerParam2,frequency:tf.triggerFrequency,timeExeFirstFrame:tf.timeExeFirstFrame});
      return {timeEvent:true,eventType:null,nativeLayerControlTime:true,children,
        policy:'source-owner-time-loop-layer-control-reference',
        update({deltaSeconds}){
          const timing=clock.update({deltaSeconds});
          if(!timing.attempted)return timing;
          return {...timing,passed:true,...(clock.complete()?{finished:true}:{})};
        }};
    };
    const timed=companionProfile??petHealingTimer??petElementalTrigger??(scenario.actors.some(actor=>actor.id===(event.targetEntityId??event.actorId))?
      createCnActorTimeTriggerProfile({element:event.element,objects,formulas:binding.formulas,resolveDamageListener,sourceBuild:scenario.build,
         ...(breakTimer?{resolveEnemyBreakListener}:{}),
         ...(ownsPropertyLayerTimer?{propertyLayerSources:timedPropertyProgram.propertyLayerSources}:{}),
        ...(markerTimer?{markerDispelSources:program.markerSources}:{}),
        battleLifetimeReference:fixedScene?.enemyAttacks===false&&fixedScene.enemyMoves===false&&fixedScene.defaultHit===true,
        persistentSourceExitReference:!!fixedBattleProgram&&event.element.source.assetPath===fixedBattleProgram.timerSource.assetPath&&
          event.element.source.localId===fixedBattleProgram.timerSource.localId})??resolveNativeLayerControlTimeTrigger(event.element):null);
    const hpTriggered=scenario.actors.some(actor=>actor.id===(event.targetEntityId??event.actorId))?
      createCnActorHpTriggerProfile({element:event.element,objects,formulas:binding.formulas}):null;
    const damagePropertyProgram=program&&program===profile?.nativeDamageProperties?program:null,
      damagePropertyRoot=damagePropertyProgram?.rootSources.some(ref=>ref.assetPath===event.element.source.assetPath&&ref.localId===event.element.source.localId),
      ownerDamageProperty=(damagePropertyRoot||event.element.data.fields.triggerParam1===25)&&
        (event.targetEntityId??event.actorId)===event.actorId&&scenario.actors.some(actor=>actor.id===event.actorId);
    if(damagePropertyRoot&&!damagePropertyProgram.rootClearFlags.includes(event.element.data.fields.clearType.rawValue))
      throw new Error('伤害属性监听清除标记与已绑定来源不一致');
    const selfDamageTrigger=!ownerDamageProperty&&event.element.data.fields.triggerParam1===2&&(event.targetEntityId??event.actorId)===event.actorId&&
      scenario.actors.some(actor=>actor.id===event.actorId)&&event.element.data.fields.triggerEffectList?.length>0&&
      event.element.data.fields.triggerEffectList.every(effect=>effect.fields.targetType?.rawValue===0&&objects.some(child=>
        child.source.type==='ConfigTChangePropertyElementParams'&&child.source.assetPath===effect.fields.targetElementUID?.assetPath&&
        child.source.localId===effect.fields.targetElementUID?.localId))&&
      resolveDamageListener(event.element);
    let runtime=sourceRuntime??petBattleTrigger??petSkillTrigger??petAcquireCast??petDamageCast??petElementAdmission??petAfterElement??petAfterDamage??petExtended??contactZero??resolveCnZeroElementInjectionProfile({element:event.element,objects})??timed??hpTriggered??
      (breakListener?resolveEnemyBreakListener(event.element):null)??
      (event.sourceTimeTrigger?.policy==='source-owner-time-loop-damage-listener-reference'?resolveDamageListener(event.element):null)??
      (selfDamageTrigger||createCnActorSourceTrigger({element:event.element,objects,
      skillLogicRows:companionSkillReference?[...binding.skillLogicRows,...petSkillLogicRows]:binding.skillLogicRows,formulas:binding.formulas,
      coffinSkillReference:itemSkill,ownerBuffReference:!!event.loadoutActivation,
      settledDamageBuffReference:program?.policy===CN_AFTER_DAMAGE_OWNED_BUFF_POLICY,
      sourceExitPropertyReference:event.loadoutActivation?.profile.sourceLifetimeReference?.policy==='source-owner-clear-flags-reference',
      skillBattleClearReference:livingBattle&&(event.targetEntityId??event.actorId)===event.actorId&&
        (event.sourceEntityId??event.actorId)===event.actorId,
      ownerSkillReference:event.element.data.fields.triggerParam1===6&&(petSkillReceiver||(event.targetEntityId??event.actorId)===event.actorId),
      companionSkillReference,
      ownerStateReference:Array.isArray(binding.mainSkillLifecycles)&&(event.targetEntityId??event.actorId)===event.actorId&&scenario.actors.some(actor=>actor.id===event.actorId),
      deferredReceiveDamageReference:fixedScene?.enemyAttacks===false&&fixedScene.enemyMoves===false&&fixedScene.defaultHit===true&&
        (event.targetEntityId??event.actorId)===event.actorId&&(event.sourceEntityId??event.actorId)===event.actorId&&scenario.actors.some(actor=>actor.id===event.actorId),
      ownerHealReference:event.element.data.fields.triggerParam1===44&&(event.targetEntityId??event.actorId)===event.actorId&&
        scenario.actors.some(actor=>actor.id===event.actorId),
      ownerSwitchReference:event.element.data.fields.triggerParam1===34&&(event.targetEntityId??event.actorId)===event.actorId&&
        scenario.actors.some(actor=>actor.id===event.actorId),
       ownerDamagePropertyReference:ownerDamageProperty,
      coffinDamageReference:itemDamage,
      nativeEnemyDamageReference:enemyDamage,
      playerCooldownReference:!!sourcePlayer,
      partyCooldownReference:!!sourcePlayer,
      partyBeforeSkillReference:!!sourcePlayer,
      partyAfterSkillReference:!!sourcePlayer,
      partyDamageReference:!!sourcePlayer,
      playerShieldReference:!!sourcePlayer,
      ...(partyBreakListener?{targetBreakReference:'owner-registered-enemy-reference'}:{}),
      ownerAcquisitionReference:fixedScene?.enemyAttacks===false&&fixedScene.enemyMoves===false&&fixedScene.defaultHit===true,
      ownerMarkerProgram:program===profile?.nativeMarkerEffects?program:null,
      ownerDamageChainProgram:program===profile?.nativeDamageChainEffects?program:null,
      ownerDefeatProgram:fixedScene?.enemyAttacks===false&&fixedScene.enemyMoves===false&&fixedScene.defaultHit===true?
        program===profile?.nativeOnDefeatEffects?program:null:null,
      ownerFixedBattleProgram:fixedBattleProgram,
      controllingHeroReference:scenario.actors.length===1||!!binding.playerControlState,
      actorDamageReference:!itemDamage&&!enemyDamage&&event.element.data.fields.triggerEffectList?.some(effect=>[1,15].includes(effect.fields.targetType?.rawValue)),
      partyHealReference:event.receiverPolicy==='source-party-receive-heal-listener-reference',
        sourceBuild:scenario.build,
        singleHeroAllHeroReference:scenario.actors.length===1&&binding.ownSpRecovery?.sharingPolicy==='single-observed-hero-no-external-allies-reference'}));
    if(breakTimer&&!runtime?.nativeEnemyBreakTime||breakListener&&!runtime?.registeredEnemyBreak)
      throw new Error('敌方击破登记缺少实际计时器、子监听或目标属性');
    if(ownsPropertyLayerTimer&&!timed?.nativePropertyTime)
      throw new Error('计时属性缺少同一佩戴者的实际属性层数来源');
    if(markerTimer&&!timed?.nativeMarkerDispelTime)
      throw new Error('定时清除需要实际佩戴者和原生印记读层来源');
    if(program?.policy===CN_AFTER_DAMAGE_OWNED_BUFF_POLICY&&!runtime?.settledDamageBuff)
      throw new Error('伤后自有 Buff 需要实际伤害回执与有限原生载荷');
    if(!runtime)return false;
    if(runtime.petElementMarker){
      dispatchPetBeforeElement(event);
      event={...event,sourceSequencePath:[...event.sourceSequencePath,1]};
    }
    if(runtime.petBeforeGet)runtime={...runtime,controller:createCnEventTriggerController({f:triggerFields,
      eventType:runtime.eventType,matches:event=>event.hpPassed,effects:[]})};
    if(runtime.petAfterGet)runtime={...runtime,...createCnEventTriggerController({f:triggerFields,
      eventType:runtime.eventType,matches:runtime.matches,effects:runtime.effects})};
    if(program?.policy==='source-after-element-get-property-reference'&&!runtime.ownerElementProperty)
      throw new Error('获取元素属性需要受支持的原生监听与载荷');
    if((damagePropertyRoot||program?.policy==='source-before-critical-property-reference')&&!runtime.ownerDamageProperty)
      throw new Error('伤害属性需要实际回执、原生监听与载荷');
    if(runtime.ownerDamageProperty&&runtime.registrationTargetType===2&&event.sourceEntityId!==event.actorId)
      throw new Error('伤害属性 Source 监听需要与持有者一致的实际英雄来源');
    if(petSkillReceiver)runtime={...runtime,petSkill:true};
    const partyResourceTimer=runtime.nativeResourceTime&&event.receiverPolicy==='source-direct-own-all-heroes-reference'&&
      event.sourceEntityId===event.actorId&&scenario.actors.some(actor=>actor.id===event.targetEntityId);
    if(runtime.sameHeroSource&&((event.selfEntityId??event.actorId)!==event.actorId||(event.sourceEntityId??event.actorId)!==event.actorId))return false;
    const nativeTimedUpdate=runtime.nativeResourceTime||runtime.nativeBuffTime||runtime.nativeDamageWindowTime||runtime.nativePropertyTime||
      runtime.nativeEnemyBreakTime||runtime.nativeMarkerDispelTime||runtime.nativeLayerControlTime||runtime.nativePetHealTime||runtime.nativePetBattleTimer||runtime.nativePetExtendedTimer||runtime.nativePetCastOnAcquire||
      runtime.nativePetElementalTrigger&&runtime.timeEvent;
    if(runtime.registeredEnemyBreak&&(event.targetEntityId!==event.actorId||event.sourceEntityId!==event.actorId))
      throw new Error('敌方击破订阅必须仍由佩戴者持有');
    if((runtime.ownerBuff||nativeTimedUpdate||runtime.zeroElement)&&
      ((event.targetEntityId??event.actorId)!==event.actorId&&!contactZero&&!partyResourceTimer&&!runtime.nativePetHealTime&&
        !runtime.nativePetElementalTrigger&&!runtime.nativePetBattleTimer&&!runtime.nativePetExtendedTimer&&!runtime.nativePetCastOnAcquire||
        !scenario.actors.some(actor=>actor.id===event.actorId)))return false;
    const f=event.element.data.fields,p=f.formulaParams.fields,s=event.element.source;
    const registeredBreakEntityId=runtime.dealBreakRegistrationTarget===0?event.actorId:
      runtime.dealBreakRegistrationTarget===9?petsByOwner.get(event.actorId)?.id:null;
    if(runtime.dealBreakRegistrationTarget===9&&!registeredBreakEntityId){
      journal.push({id:event.id,kind:'native-owner-listener',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        elementId:f.elementConfigId,eventType:54,reason:'source-self-pet-absent'});
      return true;
    }
    if(runtime.eventType===5&&f.triggerCounter>0&&timedPropertyProgram?.propertyLayerSources?.length&&
        event.loadoutActivation.profile.nativeSkillProperties?.rootSources.some(ref=>cnLoadoutElementKey(ref)===cnLoadoutElementKey(s)))
      runtime={...runtime,finiteOwnedSkillProperty:true};
    const condition=evaluate(event,p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
    journal.push({id:event.id,kind:'native-owner-listener',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
      elementId:f.elementConfigId,admission,condition,eventType:runtime.eventType,
      ...(registeredBreakEntityId?{registeredBreakEntityId}:{}),
      ...(runtime.registeredEnemyBreak||runtime.partyEnemyBreak?{registeredEnemyId:battle.targetId,sourceSequencePath:event.sourceSequencePath}: {})});
    if(!admission.admitted)return true;
    const boundedEntity=runtime.partyHeal||runtime.itemSkill||runtime.entityDamage&&(event.summonedItemInstanceId??event.nativeEnemyInstanceId)!=null;
    const totalMs=boundedEntity?Math.min(f.duration<0?Infinity:f.duration,event.scopeEndMs-event.timeMs):f.duration;
    const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:totalMs,clock:policy.updateClock});
    const coexistListener=(runtime.entityDamage||runtime.ownerMainSkillCast||runtime.nativePetHealTime||runtime.petDamageCast||
      runtime.petBeforeGet||runtime.petElementMarker||runtime.petHpOnAcquire)&&f.combineType.rawValue===1;
    if(runtime.nativeBuffTime)clearOwned(`${event.targetEntityId??event.actorId}|cn-native-counter:${s.assetPath}|${s.localId}`,event);
    const command=markerCommand(event,lifetime,{effectId:`cn-native-counter:${s.assetPath}|${s.localId}${coexistListener?':'+event.id:''}`,
      targetId:runtime.petSkill||runtime.itemSkill||runtime.entityDamage||runtime.playerElement||runtime.timeEvent||runtime.partyDamage||
        runtime.nativePetElementalTrigger||runtime.nativePetBattleEntry||runtime.nativePetSkill||runtime.nativeFixedPetGet||runtime.nativePetHpChange||runtime.nativePetInstant||runtime.petBeforeGet||runtime.petElementMarker||runtime.petHpOnAcquire||runtime.petAfterGet||runtime.petDamage||contactZero?
        event.targetEntityId??event.actorId:runtime.partyHeal?event.selfEntityId:event.actorId,
      tags:['cn-native-trigger'],identity:{...(event.nativeEnemyInstanceId?{nativeEnemyInstanceId:event.nativeEnemyInstanceId}:{}),...(parent?{ownedParentEffectId:parent.effectId}:{}),
        ...(event.nativeBehaviorWindow?{nativeBehaviorWindow:event.nativeBehaviorWindow}:{})}});
    commands.push(command);buffCommands.push(command);timeline=null;
    if(runtime.nativePetHpChange&&runtime.zeroChildren.length){
      const check=petHpConditions(event,event);
      const passes=runtime.zeroMode===0?runtime.conditions.every(({fields})=>check(fields)):
        runtime.conditions.some(({fields})=>check(fields));
      if(passes)runtime.zeroChildren.forEach((child,index)=>enqueuePetBattleChild(event,child,`${event.id}:zero-hp:${index}`,
        event.timeMs,[...event.sourceSequencePath,index]));
    }
    if(runtime.nativePetInstant){
      runtime.children.forEach((child,index)=>enqueuePetBattleChild(event,child,`${event.id}:zero:${index}`,
        event.timeMs,[...event.sourceSequencePath,index]));
      return true;
    }
    if(runtime.nativePetBattleEntry){
      if(runtime.eventType===50)return true;
      // The fixed encounter starts with the passive installed before battle.
      // The first observed combat update supplies the entry edge.
      const stepMs=policy.updateClock.stepMs,timeMs=stepMs;
      if(event.timeMs===0&&timeMs<=scenario.time.durationMs){
        const path=[1,4,petElementOrder.get(event.nativePetInstanceId),0,listenerOrdinal++];
        journal.push({id:`${event.id}:battle-enter`,kind:'native-pet-battle-enter',actorId:event.actorId,
          targetEntityId:event.targetEntityId,nativePetInstanceId:event.nativePetInstanceId,timeMs,sourceSequencePath:path,
          elementId:f.elementConfigId,policy:runtime.policy});
        runtime.children.forEach((child,i)=>enqueuePetBattleChild(event,child,`${event.id}:battle-child:${i}`,timeMs,[...path,i]));
      }
      return true;
    }
    if(runtime.nativePetCastOnAcquire){
      const checks=runtime.conditionElementIds.map(elementId=>({elementId,passed:hasExecutedElement({
        entityId:event.targetEntityId,elementId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath})}));
      const id=`${event.id}:cast-skill`,passed=checks.every(check=>check.passed);
      const request=petSkillRequest(event,runtime,event,id);
      journal.push({...request,kind:'native-pet-acquire-cast-condition',targetEntityId:event.targetEntityId,checks,passed});
      if(passed)petSkillRequests.push(request);
    }
    if(runtime.petElementMarker)return true;
    if(runtime.petHpOnAcquire){
      const health=evaluatePetTargetHp(event,runtime.program),passed=health.evaluation.value>0,id=`${event.id}:hp-on-acquire`;
      journal.push({id,kind:'native-pet-hp-on-acquire',actorId:event.actorId,targetEntityId:event.targetEntityId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,policy:runtime.policy,
        nativePetCastId:event.nativePetCastId,nativePetInstanceId:event.nativePetInstanceId,passed,...health});
      if(passed)enqueuePetHpProperty(event,runtime.child,event,id);
      if(event.nativeBehaviorWindow)releaseAtBehaviorEnd(event,command,lifetime.reference);
      return true;
    }
    if(runtime.nativePetElementalTrigger&&runtime.onAcquire){
      executePetElementalTrigger(event,runtime,{...event,sourceSequencePath:[...event.sourceSequencePath,0]});
      return true;
    }
    if(runtime.deferredReceiveDamage)journal.push({id:`event:${event.id}:deferred`,kind:'native-deferred-receive-listener',actorId:event.actorId,actionId:event.actionId,
      timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,effectName:f.elementNameVS?.value,
      eventType:runtime.eventType,policy:runtime.policy,configuredDurationMs:f.duration,lifetime:lifetime.reference,deferredSkillIds:runtime.deferredSkillIds,
      deferredSustainElementId:runtime.deferredSustainElementId,
      executionDeferred:true,receiverPolicy:runtime.playerReceive?'source-player-native-entity-reference':'source-element-source-same-hero-reference',
      ...(runtime.playerReceive?{targetEntityId:sourcePlayer.id,playerId:sourcePlayer.id,conditionEvaluationDeferred:true}:{} )});
    if(runtime.zeroElement){
      const checks=[];
      for(const elementId of runtime.conditionElementIds){checks.push({elementId,passed:hasExecutedElement({entityId:contactZero?event.targetEntityId:event.actorId,elementId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath})});
        if(runtime.conditionMode===0&&!checks.at(-1).passed||runtime.conditionMode===1&&checks.at(-1).passed)break;}
      const passed=runtime.conditionMode===0?checks.every(check=>check.passed):checks.some(check=>check.passed);
      journal.push({id:event.id,kind:'native-zero-element-trigger',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,checks,passed,policy:runtime.policy});
      if(passed)enqueue({...event,id:`${event.id}:zero`,kind:contactZero?'property':'skill-index-injection',element:runtime.element,
        sourceSequencePath:[...event.sourceSequencePath,0],randomSample:eventSample()});
      return true;
    }
    const key=`${command.targetId}|${s.assetPath}|${s.localId}${coexistListener?':'+event.id:''}`;
    if((runtime.entityDamage||runtime.actorDamage||runtime.actualSettlementOnly||runtime.timeEvent||runtime.hpEvent||runtime.partyDamage||runtime.petAfterGet||
        runtime.damageChainPhase==='before-skill-window'||
        runtime.playerReceive||runtime.registeredEnemyBreak)&&actorSourceListeners.has(key))endActorSourceListener(actorSourceListeners.get(key),event);
    const listener={key,origin:event,runtime,command,endMs:event.nativeBehaviorWindow?Math.min(event.nativeBehaviorWindow.endMs,event.timeMs+lifetime.durationMs):boundedEntity?event.scopeEndMs:event.timeMs+lifetime.durationMs,order:listenerOrdinal++,
      ...(runtime.partyEnemyBreak?{partyBreakTargetId:battle.targetId}:{}),
      ...(registeredBreakEntityId?{registeredBreakEntityId}:{})};
    if(runtime.registeredEnemyBreak){
      listener.targetBreakSubscription={origin:event,targetId:battle.targetId,endMs:listener.endMs};
      targetBreakSubscriptions.push(listener.targetBreakSubscription);
    }
    actorSourceListeners.set(key,listener);if(runtime.itemDamage)coffinDamageListeners.push(listener);
    if(event.nativeBehaviorWindow)releaseAtBehaviorEnd(event,command,lifetime.reference);
    if(runtime.ownerElementGet){elementGetOwners.add(event.actorId);if(runtime.ownerElementStay)stayCheckedOwners.add(event.actorId);}
    if(runtime.nativeFixedPetGet)elementGetOwners.add(event.targetEntityId);
    if(runtime.ownerAcquisition)acquisitionEventTypes.add(runtime.eventType);
    if(runtime.nativePetTeamElementGet)for(const actorId of livingHeroRecipients(null))markerGetOwners.add(actorId);
    else if(runtime.eventType===10&&(runtime.markerPhase||runtime.nativePetOwnerElementGet||runtime.damageChainPhase==='after-get-open-window'))markerGetOwners.add(event.actorId);
    if(runtime.markerPhase==='after-get-stack'){markerStayOwners.add(event.actorId);stayCheckedOwners.add(event.actorId);}
    if(nativeTimedUpdate)scheduleActorTime(listener,event.timeMs);
    else if(runtime.timeEvent||runtime.hpEvent)timedActorListeners.push(listener);
    if(runtime.enemyDamage)enemyDamageListeners.push(listener);
    if(runtime.actorDamage)actorDamageListeners.push(listener);
    if(runtime.actualSettlementOnly)actualOwnerListeners.push(listener);
    if(parent){const parentKey=`${parent.targetId}|${parent.effectId}`;
      if(!ownedSourceListeners.has(parentKey))ownedSourceListeners.set(parentKey,new Set());ownedSourceListeners.get(parentKey).add(key);
      if(!ownedChildren.has(parentKey))ownedChildren.set(parentKey,new Map());ownedChildren.get(parentKey).set(command.effectId,command);
    }
    return true;
  };
  const sampleBuffChildren=element=>Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>
    (element.data.fields[name]??[]).map((_,index)=>[`${name}:${index}`,eventSample()])));
  const markerEventIdentity=(runtime,source)=>({id:source.id,phase:runtime.markerPhase,eventType:source.eventType,
    ...(source.skillId==null?{}:{skillId:source.skillId,skillSlot:source.skillSlot,skillTermination:source.termination}),
    ...(source.nativeElementGet?{acquired:source.nativeElementGet}:{})});
  const damageChainEventIdentity=(runtime,source)=>({id:source.id,phase:runtime.damageChainPhase,eventType:source.eventType,
    ...(source.skillId==null?{}:{skillId:source.skillId,skillSlot:source.skillSlot}),
    ...(source.nativeElementGet?{elementGet:source.nativeElementGet}:{}),
    ...(source.nativeDealBreak?{nativeDealBreak:source.nativeDealBreak}:{}),
    ...(source.actualOwnerReceipt?{hitKey:source.hitKey,elementId:source.elementId,
      ...(source.targetElementCounts?{targetElementCounts:source.targetElementCounts}:{}),
      ...(source.holderInField==null?{}:{holderInField:source.holderInField})}:{} )});
  const loadoutSkillReceipt=(origin,eventType,eventId)=>{
    const program=origin.loadoutProgram,p=origin.loadoutActivation?.profile;
    if(!program||!p)return {};
    const skillProperty=program===p.nativeSkillProperties||program===p.nativeFixedSceneEffects;
    if(eventType===5&&(skillProperty||program===p.nativeBeforeSkillEffects))return {nativeBeforeSkillEffectsEventId:eventId};
    if(eventType===6&&(skillProperty||program===p.nativeAfterSkillEffects))return {nativeAfterSkillEffectsEventId:eventId};
    return {};
  };
  const recordLoadoutSkill=(origin,event,receipt,result,id=event.id)=>{
    const a=origin.loadoutActivation,identity=loadoutSkillReceipt(origin,receipt.eventType,event.id);
    nativeLoadoutEvents.push({id,kind:'native-owned-loadout-skill-trigger',actorId:event.actorId,actionId:event.actionId,
      ...(identity.nativeBeforeSkillEffectsEventId||identity.nativeAfterSkillEffectsEventId?identity:{nativeOwnedBuffEventId:event.id}),
      timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,eventType:receipt.eventType,
      skillId:a.skillId,skillEntryId:a.skillEntryId,...(a.setId==null?{}:{setId:a.setId}),level:a.level,triggeringSkillId:receipt.skillId,
      ...(identity.nativeAfterSkillEffectsEventId?{stoppedSkillId:receipt.skillId,stoppedSkillSlot:receipt.skillSlot,
        skillTermination:receipt.termination,nativeSkillStopPolicy:'source-main-player-stop-reference'}:{}),
      passed:result.passed,reason:result.reason,triggerCount:result.count,
      ...(result.ownerElementChecks?{eventId:receipt.id,trigger:origin.element.source.assetPath,ownerElementChecks:result.ownerElementChecks}:{}),
      sourcePolicy:origin.loadoutProgram?.policy});
  };
  const recordLoadoutDamageBuff=(origin,receipt,result,sourceSequencePath)=>{
    const a=origin.loadoutActivation;
    nativeLoadoutEvents.push({id:`${origin.id}:event:${receipt.id}`,kind:'native-loadout-after-damage-owned-buff-trigger',
      eventId:receipt.id,nativeAfterDamageOwnedBuffEventId:receipt.id,actorId:receipt.ownerActorId,actionId:receipt.actionId,
      timeMs:receipt.timeMs,sourceSequencePath,eventType:receipt.eventType,hitKey:receipt.hitKey,
      calculationPhase:'after-hp-and-weakness',damageSkillId:receipt.damageSkillId,skillTags:receipt.skillTags,
      skillId:a.skillId,skillEntryId:a.skillEntryId,...(a.setId==null?{}:{setId:a.setId}),level:a.level,
      trigger:'source-trigger',passed:result.passed,reason:result.reason,triggerCount:result.count,sourcePolicy:origin.loadoutProgram.policy});
  };
  const recordLoadoutAfterHeal=(origin,receipt,result,sourceSequencePath)=>{
    const a=origin.loadoutActivation;
    if(!a?.profile.nativeAfterHealEffects||!receipt)return;
    nativeLoadoutEvents.push({id:`${origin.id}:event:${receipt.id}`,kind:'native-loadout-after-heal-trigger',
      actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath,eventType:44,
      nativeAfterHealEventId:receipt.id,hitKey:receipt.hitKey,healerEntityId:receipt.healerEntityId,
      receiverEntityId:receipt.targetEntityId,healingReceiverKind:receipt.healingReceiverKind,
      healingSkillId:receipt.nativeSkillId??null,...(receipt.skillTags?{skillTags:receipt.skillTags}:{}),
      skillId:a.skillId,skillEntryId:a.skillEntryId,...(a.setId==null?{}:{setId:a.setId}),level:a.level,
      passed:result.passed,reason:result.reason,triggerCount:result.count,calculationPhase:'after-heal-execution',
      sourcePolicy:a.profile.nativeAfterHealEffects.policy});
  };
  const recordLoadoutSwitchEnter=(origin,receipt,result,sourceSequencePath)=>{
    const a=origin.loadoutActivation;
    if(!a?.profile.nativeSwitchProperties||!receipt)return;
    nativeLoadoutEvents.push({id:`${origin.id}:event:${receipt.id}`,kind:'native-loadout-switch-enter-trigger',
      actorId:receipt.ownerActorId,actionId:receipt.sourceActionId,timeMs:receipt.timeMs,sourceSequencePath,eventType:34,
      nativeSwitchEventId:receipt.id,switchRequestId:receipt.switchRequestId,skillId:a.skillId,skillEntryId:a.skillEntryId,
      ...(a.setId==null?{}:{setId:a.setId}),level:a.level,passed:result.passed,reason:result.reason,triggerCount:result.count,
      sourcePolicy:a.profile.nativeSwitchProperties.policy});
  };
  const recordLoadoutElementGet=(origin,receipt,result,sourceSequencePath)=>{
    const a=origin.loadoutActivation;if(!a?.profile.nativeAfterGetEffects||!receipt)return;
    nativeLoadoutEvents.push({...receipt,id:`${origin.id}:event:${receipt.id}`,kind:'native-loadout-after-element-get-trigger',
      actorId:receipt.holderEntityId,nativeElementEventId:receipt.id,sourceSequencePath,eventType:10,
      skillId:a.skillId,skillEntryId:a.skillEntryId,...(a.setId==null?{}:{setId:a.setId}),level:a.level,
      trigger:'source-trigger',passed:result.passed,reason:result.reason,triggerCount:result.count,
      calculationPhase:'after-element-get',sourcePolicy:a.profile.nativeAfterGetEffects.policy});
  };
  const recordLoadoutDamageProperty=(origin,receipt,result,sourceSequencePath)=>{
    const a=origin.loadoutActivation,critical=receipt.eventType===25,
      program=critical?a?.profile.nativeCriticalProperties:a?.profile.nativeDamageProperties;
    if(!program)return;
    const conditions=origin.element.data.fields.triggerConditionList.map(c=>c.fields);
    const targetElementChecks=conditions.filter(c=>c.conditionParam1===12).map(c=>{
      const elementId=c.conditionParam2,count=receipt.targetElementCounts[elementId],
        source=program.targetElementSources?.find(ref=>ref.elementId===elementId)?.source,
        name=source&&nodes.get(cnLoadoutElementKey(source))?.data.fields.elementNameVS?.value;
      return {elementId,targetId:receipt.targetId,count,passed:count>0,...(name?{name}:{})};
    });
    const damageSlotChecks=conditions.filter(c=>c.conditionParam1===6).map(c=>({skillId:receipt.damageSkillId,
      skillSlot:receipt.skillSlot,expectedSlot:c.conditionParam2,passed:receipt.skillSlot===c.conditionParam2,policy:receipt.slotPolicy}));
    nativeLoadoutEvents.push({id:`${origin.id}:event:${receipt.id}`,eventId:receipt.id,
      kind:critical?'native-loadout-before-critical-trigger':'native-loadout-damage-property-trigger',
      actorId:receipt.ownerActorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath,eventType:receipt.eventType,
      [critical?'nativeBeforeCriticalEventId':'nativeDamagePropertyEventId']:receipt.id,hitKey:receipt.hitKey,
      ...(critical?{criticalOutcome:receipt.criticalOutcome}:{}),
      calculationPhase:receipt.calculationPhase??'after-hp-and-weakness',damageSkillId:receipt.damageSkillId,skillTags:receipt.skillTags,
      skillId:a.skillId,skillEntryId:a.skillEntryId,...(a.setId==null?{}:{setId:a.setId}),level:a.level,
      trigger:'source-trigger',passed:result.passed,reason:result.reason,triggerCount:result.count,
      ...(result.ownerElementChecks?{ownerElementChecks:result.ownerElementChecks}:{}),
      ...(targetElementChecks.length?{targetElementChecks}:{}),...(damageSlotChecks.length?{damageSlotChecks}:{}),sourcePolicy:program.policy});
  };
  const actionElementLevels=origin=>{
    const skillId=origin.nativeSkillId??scenario.actions.find(action=>action.id===origin.actionId)?.skillId;
    const recovery=binding.ownSpRecovery,definitions=recovery?.skillDefinitions?.filter(row=>row.id===skillId);
    if(!Array.isArray(recovery?.parameterRows)||definitions?.length!==1)throw new Error('元素注入缺少实际施放技能与等级来源');
    return {action:{skillId},rows:recovery.parameterRows,skillDefinition:definitions[0],
      owned:scenario.actors.find(actor=>actor.id===origin.actorId).nativeOwnedSkills};
  };
  const enqueueActorInjection=(origin,runtime,event,injection,sourceEvent=event,childrenFirst=false,sourceTrigger=null)=>{
    if(runtime.liveFlantaFollowup){
      const {id,element,sourceSequencePath}=injection;
      const dispel=element.data.fields.elementConfigId===111001609;
      enqueue({...origin,id,element,timeMs:event.timeMs,sourceSequencePath,actionId:event.actionId,
        sourceKey:`${element.source.assetPath}|${element.source.localId}`,randomSample:eventSample(),targetEntityId:origin.actorId,
        ...(dispel?{kind:'timed-specific-filter',dispelOnly:true,nativeExecutorPolicy:'source-direct-own-ally-dispel-reference'}:
          {kind:'buff',propertyChildSamples:sampleBuffChildren(element)})});
      return;
    }
    if(runtime.liveChiyoLayerLoss){
      const {id,element,sourceSequencePath,liveLayerLossKind:kind}=injection;
      const application={...origin,id,element,timeMs:event.timeMs,sourceSequencePath,actionId:sourceEvent.actionId??origin.actionId,
        sourceKey:`${element.source.assetPath}|${element.source.localId}`,randomSample:eventSample(),targetEntityId:origin.actorId,
        selfEntityId:origin.actorId,sourceEntityId:origin.actorId,fixedBattleReference:binding.fixedBattleReference,liveChiyoLayerLoss:true};
      if(kind==='layers')enqueueLayerControl(application);
      else enqueue({...application,kind,...(kind==='timed-specific-filter'?{dispelOnly:true}:{})});
      return;
    }
    if(injection.mainSkill){
      immediateSkillCasts.push({...origin,id:`${origin.id}:event-cast:${injection.id}`,timeMs:event.timeMs,
        sourceSequencePath:injection.sourceSequencePath,profile:injection.mainSkill,elementAcquiredAtMs:origin.timeMs,
        causedBySourceEventId:sourceEvent.id,triggeringElementId:sourceEvent.elementId});return;
    }
    const damageTarget=runtime.ownerDamageProperty&&injection.effectTargetType===1;
    if(damageTarget&&(!sourceEvent.actualOwnerReceipt||sourceEvent.targetKind!=='enemy'||sourceEvent.targetId!==scenario.enemy.id))
      throw new Error('伤后属性缺少本次实际受击目标');
    const partySkill=runtime.partyBeforeSkill||runtime.partyAfterSkill,
      type=injection.element.source.type,partyHeal=partySkill&&type==='ConfigTDamageElementParams'&&injection.element.data.fields.damageType?.rawValue===5,
      kind=partyHeal||runtime.ownerDefeat?'actor-heal':type==='ConfigTDamageElementParams'||damageTarget?'triggered-target':type==='ConfigTTriggerElementParams'?'pending-trigger':
      type==='ConfigTBuffElementParams'?'buff':type==='ConfigTShieldElementParams'?'shield':type==='ConfigTImmuneElementParams'?'counter-dispel':
      type==='ConfigTStackElementParams'?'common-mark':type==='ConfigTSpElementParams'?(injection.element.data.fields.recoverType?.rawValue===0?'actor-sp':'cooldown'):'property';
    const party=injection.effectTargetType===15&&(kind==='cooldown'||(runtime.ownerHeal||runtime.ownerSwitch||partySkill||runtime.ownerAcquisition||runtime.partyEnemyBreak||
      runtime.ownerElementProperty||runtime.ownerDamageProperty||runtime.markerPhase||runtime.damageChainPhase)&&kind==='property'||partyHeal);
    const elementGet=runtime.ownerElementSp?sourceEvent.nativeElementGet:null;
    const propertyGet=runtime.ownerElementProperty?sourceEvent.nativeElementGet:null;
    const damageProperty=runtime.ownerDamageProperty?sourceEvent:null;
    const damageBuff=runtime.settledDamageBuff?sourceEvent:null;
    const skillBattle=runtime.skillBattleClear&&kind==='property'&&injection.element.data.fields.clearType?.rawValue===66?
      {id:sourceEvent.id,eventType:sourceEvent.eventType,ownerActorId:origin.actorId}:null;
    const acquisition=runtime.ownerAcquisition?sourceEvent.nativeAcquisition:null;
    const marker=runtime.markerPhase?markerEventIdentity(runtime,sourceEvent):null;
    const damageChain=runtime.damageChainPhase?damageChainEventIdentity(runtime,sourceEvent):null;
    const playerShield=kind==='shield'&&injection.effectTargetType===100;
    const player=playerShield||party&&(partySkill||(runtime.ownerSwitch||propertyGet||damageProperty)&&sourcePlayer)?
      requireSourcePlayer(origin.actorId):null;
    const companionRouting=runtime.companionSkillTargets&&kind==='property';
    const targetType=injection.effectTargetType,healReceipt=sourceEvent.nativeAfterHeal,switchReceipt=runtime.ownerSwitch?sourceEvent.nativeSwitchEnter:null,
      healTarget=runtime.ownerHeal&&targetType===1?healReceipt?.targetEntityId:null;
    const receipt=runtime.ownerHeal&&healReceipt||switchReceipt||propertyGet||damageProperty||damageBuff;
    const injectionId=receipt?`${receipt.id}:effect:${origin.id}:${injection.sourceSequencePath.at(-1)}`:injection.id;
    if(runtime.ownerHeal&&targetType===1&&!healTarget)throw new Error('治疗后效果缺少实际受疗目标');
    const companionRecipient=companionRouting?(targetType===0?(runtime.petSkill?sourceEvent.eventEntityId:origin.actorId):targetType===3?controlledAt(sourceEvent):
      [9,13].includes(targetType)?companionAt(origin.actorId,targetType,sourceEvent)?.id:null):null;
    const markRecipient=runtime.ownerElementMark?controlledAt(sourceEvent):null;
    const breakLevelParameters=runtime.partyEnemyBreak?(origin.ownedLevelParameters??actionElementLevels(origin)):null;
    const petReceiver=runtime.petAfterGet||runtime.petDamage;
    const receivers=petReceiver?[origin.targetEntityId]:playerShield?[player.id]:companionRouting?(companionRecipient?[companionRecipient]:[]):
      runtime.ownerElementMark?(markRecipient?[markRecipient]:[]):party?livingHeroRecipients(player):
      [healTarget??elementGet?.holderEntityId??propertyGet?.holderEntityId??(damageTarget?sourceEvent.targetId:marker?origin.actorId:event.actorId)];
    for(const [index,receiver]of receivers.entries()){
      // Preserve the two existing entry points' native sample order.
      let randomSample;if(!childrenFirst)randomSample=eventSample();
      const propertyChildSamples=kind==='buff'?sampleBuffChildren(injection.element):null;
      if(childrenFirst)randomSample=eventSample();
      const healedEntity=healTarget?(coffinAgents.get(receiver)??nativeEnemyAgents.get(receiver)):null;
      enqueue({...origin,...injection,id:injectionId,kind,actorId:elementGet?.sourceActorId??(runtime.partyDamage||marker||companionRouting?origin.actorId:event.actorId),
        actionId:elementGet?(event.actionId??null):runtime.partyEnemyBreak||runtime.partyDamage&&origin.actorId!==event.actorId?origin.actionId:event.actionId,timeMs:event.timeMs,randomSample,
        ...(petReceiver?{id:`${origin.id}:${runtime.petDamage?'after-damage':'after-get'}:${injection.id}`,
          actorId:origin.actorId,actionId:origin.actionId,targetEntityId:receiver}:{}),
        ...(playerShield?{targetEntityId:receiver,executorEntityId:receiver,sourceEntityId:origin.actorId}:{}),
        // Acquisition + registered listener identifies this grant even if a
        // replay inserts another receipt before it and changes trigger count.
        ...(elementGet?{id:`${elementGet.id}:sp:${origin.id}`,nativeElementGet:elementGet,
          sourceKey:`${injection.element.source.assetPath}|${injection.element.source.localId}`,selfEntityId:receiver,executorEntityId:receiver,
          sourceEntityId:origin.sourceEntityId??origin.actorId,selfHeroGrade:binding.gradeByActor?.[receiver],
          sourceHeroGrade:binding.gradeByActor?.[origin.sourceEntityId??origin.actorId]}:{}),
        ...(runtime.ownerElementMark?{targetEntityId:receiver,executorEntityId:receiver,sourceEntityId:origin.actorId}:{}),
         ...(propertyGet?{nativeLoadoutElementGet:propertyGet,targetEntityId:receiver,selfEntityId:receiver,executorEntityId:receiver,sourceEntityId:origin.actorId,
           receiverPolicy:'source-after-element-get-self-property-reference'}:{}),
         ...(damageProperty?{nativeDamageProperty:{id:damageProperty.id,hitKey:damageProperty.hitKey,ownerActorId:damageProperty.ownerActorId,
            eventType:damageProperty.eventType,effectTargetType:targetType,
            calculationPhase:damageProperty.calculationPhase??'after-hp-and-weakness',policy:runtime.policy,
            ...(damageTarget?{targetId:damageProperty.targetId,damageSkillId:damageProperty.damageSkillId}:{})},
           targetEntityId:receiver,selfEntityId:receiver,executorEntityId:receiver,sourceEntityId:origin.actorId,
            ...(damageTarget&&damageProperty.summonedItemInstanceId?{summonedItemInstanceId:damageProperty.summonedItemInstanceId}:{}),
            receiverPolicy:damageTarget?'source-damage-actual-target-reference':'source-damage-actual-hero-reference'}:{}),
        ...(damageBuff?{nativeAfterDamageOwnedBuffEventId:damageBuff.id,causedByHitKey:damageBuff.hitKey}:{}),
        ...(propertyChildSamples?{propertyChildSamples}:{}),
        ...(kind==='actor-sp'||kind==='cooldown'||party||companionRouting||healTarget?{targetEntityId:receiver}:{}),
        ...(healReceipt?{nativeAfterHeal:healReceipt}:{}),
        ...(switchReceipt?{nativeSwitchEnter:switchReceipt}:{}),
        ...(healTarget?{selfEntityId:receiver,executorEntityId:receiver,sourceEntityId:origin.actorId,
          receiverPolicy:'source-after-heal-actual-target-reference',
          ...(healedEntity?{receiverElementUpdateOrder:healedEntity.elementUpdateOrder}:receiver===sourcePlayer?.id?
            {receiverElementUpdateOrder:scenario.actors.length}:{})}:{}),
        ...(partySkill?{selfEntityId:event.actorId,sourceEntityId:origin.sourceEntityId??origin.actorId}:{}),
        ...(breakLevelParameters?{ownedLevelParameters:breakLevelParameters,selfEntityId:origin.actorId,
          sourceEntityId:origin.sourceEntityId??origin.actorId}:{}),
        ...(skillBattle?{nativeSkillBattleClear:skillBattle,targetEntityId:receiver,sourceEntityId:origin.sourceEntityId??origin.actorId}:{}),
        ...(companionRouting?{selfEntityId:receiver,sourceEntityId:origin.sourceEntityId??origin.actorId,
          receiverPolicy:'source-companion-skill-property-target-reference'}:{}),
        ...(petElementOrder.has(receiver)?{executorEntityId:receiver,receiverElementUpdateOrder:petElementOrder.get(receiver)}:{}),
        ...(partyHeal?{healingExecutionPolicy:runtime.partyAfterSkill?
          injection.element.data.fields.formulaParams.fields.function_2===104?'source-after-skill-party-source-heal-reference':'source-after-skill-party-recipient-heal-reference':
          'source-before-skill-party-heal-reference'}:{}),
        ...loadoutSkillReceipt(origin,sourceEvent.eventType,event.id),
        ...(runtime.ownerDefeat?{nativeDefeat:sourceEvent.nativeDefeat,targetEntityId:receiver,
          selfEntityId:origin.actorId,sourceEntityId:origin.actorId,
          healingExecutionPolicy:'source-owner-settled-defeat-heal-reference'}:{}),
        ...(acquisition?{nativeAcquisition:acquisition,selfEntityId:acquisition.holderActorId,sourceEntityId:origin.actorId,
          ...(sourceTrigger&&origin.element.data.fields.deleteChildElement?{sourceAcquisitionParent:sourceTrigger}:{})}:{}),
        ...(marker?{nativeMarkerEvent:marker,selfEntityId:origin.actorId,sourceEntityId:origin.actorId,targetEntityId:receiver,
          ...(sourceTrigger&&origin.element.data.fields.deleteChildElement?(kind==='buff'?{sourceBuffParent:sourceTrigger}:
            kind==='property'?{sourceAcquisitionParent:sourceTrigger}:{}):{})}:{}),
        ...(damageChain?{nativeDamageChainEvent:damageChain,selfEntityId:origin.actorId,sourceEntityId:origin.actorId,targetEntityId:receiver,
          ...(sourceTrigger&&origin.element.data.fields.deleteChildElement&&kind==='pending-trigger'?{sourceDamageChainParent:sourceTrigger}:{})}:{}),
         ...(runtime.finiteOwnedSkillProperty&&sourceTrigger&&origin.element.data.fields.deleteChildElement&&kind==='property'?
           {sourceSkillPropertyParent:sourceTrigger}:{}),
        ...(party?{id:`${injectionId}:hero:${receiver}`,sourceSequencePath:[...injection.sourceSequencePath,index],
           receiverPolicy:runtime.partyEnemyBreak?'source-target-break-all-hero-property-reference':damageProperty?'source-damage-all-hero-property-reference':propertyGet?'source-after-element-get-all-hero-property-reference':switchReceipt?'source-switch-enter-all-hero-property-reference':damageChain?'source-owner-damage-chain-all-hero-property-reference':marker?'source-owner-marker-all-hero-property-reference':acquisition?'source-owner-acquisition-all-hero-property-reference':runtime.partyAfterSkill?(partyHeal?'source-owner-after-skill-all-hero-heal-reference':'source-owner-after-skill-all-hero-property-reference'):
          partyHeal?'source-owner-before-skill-all-hero-heal-reference':runtime.partyBeforeSkill?'source-owner-before-skill-all-hero-property-reference':runtime.ownerHeal?
            'source-owner-after-heal-all-hero-property-reference':'source-all-hero-cooldown-effect-reference'}:{}),
        ...(kind==='triggered-target'?{targetId:sourceEvent.targetId,triggerElementId:origin.element.data.fields.elementConfigId,acquisitionActionId:origin.actionId}:{}),
        ...(runtime.partyDamage?{id:`${injection.id}:listener:${origin.id}`,triggerActorId:event.actorId,triggerActionId:event.actionId,selfEntityId:origin.actorId,sourceEntityId:origin.sourceEntityId??origin.actorId}:{}),
        causedByHitKey:sourceEvent.hitKey??sourceEvent.causedByHitKey,sourceListenerId:origin.id});
    }
  };
  const dispatchAccumulatedConsume=(consumption,oldCount)=>{
    if(!accumulatedListeners.size)return;
    const controlled=controlledAt(consumption);
    if(controlled==null)throw new Error('累计消耗缺少实际前台角色状态');
    const elementType=CN_MARK_ELEMENT_NAMES.indexOf(consumption.element);
    for(const listener of accumulatedListeners.values()){
      const {origin,profile,command,endMs}=listener;
      if(!before(origin,consumption.timeMs,consumption.sourceSequencePath)||consumption.timeMs>=endMs||
        expiryApplications.get(`${command.targetId}|${command.effectId}`)!==command.id)continue;
      const result=profile.onBurst({ownerActorId:origin.actorId,controlledActorId:controlled,elementType,
        oldCount,newCount:oldCount-consumption.count});
      journal.push({id:`${origin.id}:burst:${consumption.id}`,kind:'native-accumulated-consume',actorId:origin.actorId,actionId:origin.actionId,
        timeMs:consumption.timeMs,sourceSequencePath:consumption.sourceSequencePath,elementId:origin.element.data.fields.elementConfigId,
        effectName:origin.element.data.fields.elementNameVS?.value,
        causedByConsumptionId:consumption.id,consumingActorId:consumption.actorId,consumingActionId:consumption.actionId,
        ...(profile.rubyGradeBuff&&consumption.nativePetCastId?pickCnPetOutputIdentity(consumption):{}),
        controlledActorId:controlled,element:consumption.element,...result});
      if(profile.rubyGradeBuff){
        for(let index=0;index<(result.triggerCount??0);index++){
          const element=profile.children[0];
          enqueue({...origin,kind:'buff',element,id:`${origin.id}:consume:${consumption.id}:${index}`,
            actionId:consumption.actionId,timeMs:consumption.timeMs,
            sourceSequencePath:[...consumption.sourceSequencePath,index],randomSample:eventSample(),
            propertyChildSamples:sampleBuffChildren(element),rubyGradeConsume:consumption});
        }
        continue;
      }
      if(result.triggered)for(const [index,element]of profile.children.entries()){
        const target=profile.effectTargets[index],party=target===15,player=party||target===100?requireSourcePlayer(origin.actorId):null,
          receivers=party?livingHeroRecipients(player):[origin.actorId];
        for(const [recipientIndex,receiver]of receivers.entries())enqueue({...origin,element,
          kind:target===100?'common-mark':'property',
          ...(target===100?{receiverPolicy:'source-player-common-stack-reference',playerId:player.id}:{}),
          ...(party?{receiverPolicy:'source-owner-consume-all-hero-property-reference'}:{}),
          id:`${origin.id}:consume:${consumption.id}:${index}${party?`:hero:${receiver}`:''}`,timeMs:consumption.timeMs,targetEntityId:receiver,
          sourceSequencePath:party?[...consumption.sourceSequencePath,index,recipientIndex]:[...consumption.sourceSequencePath,index],randomSample:eventSample(),
          causedByConsumptionId:consumption.id,consumingActorId:consumption.actorId,consumingActionId:consumption.actionId});
      }
    }
  };
  const observeHeroAcquisition=event=>{
    const holder=scenario.actors.find(actor=>actor.id===event.actorId),element=event.element;
    const hp=actorHpBaselines[event.actorId]?.initialHp??holder?.initialHp??
      (holder?.cnCultivationAttributes??holder?.cnProtocolAttributes??holder?.cnReferenceAttributes)?.attributes?.find(a=>a.id===5)?.effectiveValue;
    const isShield=event.eventType===40&&element?.source.type==='ConfigTShieldElementParams'&&
      typeof event.shieldInstanceId==='string'&&['personal-shield','shared-shield-grant','shared-shield-transfer'].includes(event.acquisitionDelivery);
    const isMark=event.eventType===9&&event.acquisitionDelivery==='shared-mark-copy'&&resolveCnCommonStackSource(element);
    const controller=controlledAt(event);
    if(!holder||!Number.isFinite(hp)||controller==null||!(isShield||isMark)||element.data.fields.elementConfigId!==event.elementId)
      throw new Error('英雄获取事件缺少实际收件人、在场状态或源元素');
    const receipt={id:event.id,eventType:event.eventType,elementId:event.elementId,delivery:event.acquisitionDelivery,
      holderActorId:holder.id,sourceActorId:event.elementSourceActorId??holder.id,
      holderAlive:hp>0,holderControlled:holder.id===controller,holderInField:inFieldActors.has(holder.id),
      ...(isShield?{shieldInstanceId:event.shieldInstanceId}:{}),...(event.switchRequestId?{switchRequestId:event.switchRequestId}:{})};
    journal.push({...receipt,kind:'native-hero-acquisition-event',actorId:holder.id,actionId:event.actionId,
      timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
    return receipt;
  };
  const recordLoadoutAcquisition=(origin,event,result)=>{
    const a=origin.loadoutActivation,receipt=event.nativeAcquisition;if(!a||!receipt)return;
    nativeLoadoutEvents.push({id:`${origin.id}:event:${receipt.id}`,kind:'native-loadout-acquisition-trigger',
      nativeAcquisition:receipt,actorId:origin.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
      eventType:event.eventType,skillId:a.skillId,skillEntryId:a.skillEntryId,level:a.level,
      passed:result.passed,reason:result.reason,triggerCount:result.count,sourcePolicy:'source-owner-acquisition-property-reference'});
  };
  const recordLoadoutMarker=(origin,runtime,event,result)=>{
    const a=origin.loadoutActivation;
    if(!a||runtime.eventType!==event.eventType||!result.passed&&
        !(runtime.markerPhase==='after-get-stack'&&event.nativeElementGet&&
          runtime.markerElementTags.every(tag=>event.nativeElementGet.elementTypes.includes(tag))))return;
    nativeLoadoutEvents.push({id:`${origin.id}:event:${event.id}`,kind:'native-loadout-marker-trigger',nativeMarkerEvent:markerEventIdentity(runtime,event),
      actorId:origin.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
      eventType:event.eventType,skillId:a.skillId,skillEntryId:a.skillEntryId,level:a.level,
      passed:result.passed,reason:result.reason,triggerCount:result.count,sourcePolicy:runtime.policy});
  };
  const recordLoadoutDamageChain=(origin,runtime,event,result)=>{
    const a=origin.loadoutActivation;if(!a||runtime.eventType!==event.eventType||!result.passed&&!event.actualOwnerReceipt)return;
    nativeLoadoutEvents.push({id:`${origin.id}:event:${event.id}`,kind:'native-loadout-damage-chain-trigger',
      nativeDamageChainEvent:damageChainEventIdentity(runtime,event),actorId:origin.actorId,actionId:event.actionId,timeMs:event.timeMs,
      sourceSequencePath:event.sourceSequencePath,eventType:event.eventType,skillId:a.skillId,skillEntryId:a.skillEntryId,level:a.level,
      passed:result.passed,reason:result.reason,triggerCount:result.count,sourcePolicy:runtime.policy});
  };
  const recordLoadoutDefeat=(origin,runtime,event,result)=>{
    const a=origin.loadoutActivation;if(!a||!event.nativeDefeat||runtime.eventType!==event.eventType)return;
    nativeLoadoutEvents.push({id:`${origin.id}:event:${event.id}`,kind:'native-loadout-defeat-trigger',nativeDefeat:event.nativeDefeat,
      actorId:origin.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
      eventType:event.eventType,skillId:a.skillId,skillEntryId:a.skillEntryId,level:a.level,
      passed:result.passed,reason:result.reason,triggerCount:result.count,sourcePolicy:runtime.policy});
  };
  const dispatchActorEvent=event=>{
    if(event.kind==='source-pet-hp-change'){
      for(const listener of actorSourceListeners.values()){
        const {origin,runtime,endMs}=listener;
        if(!runtime.nativePetHpChange||origin.targetEntityId!==event.eventEntityId||event.timeMs>=endMs||
            !before(origin,event.timeMs,event.sourceSequencePath))continue;
        const result=executeSourceTrigger(runtime,{...event,battleTimeSeconds:event.timeMs/1000,
          matchesPetHpCondition:petHpConditions(origin,event)});
        journal.push({id:`${origin.id}:hp:${event.id}`,kind:'native-pet-hp-trigger',actorId:origin.actorId,
          targetEntityId:event.eventEntityId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          elementId:origin.element.data.fields.elementConfigId,eventType:13,passed:result.passed,hp:event.hp,maxHp:event.maxHp});
        for(const injection of result.injections??[])
          enqueuePetBattleChild(origin,injection,`${event.id}:${injection.id}`,event.timeMs,injection.sourceSequencePath,event);
        if(result.finished)enqueue({kind:'source-listener-finished',id:`${origin.id}:finished:${event.id}`,
          actorId:origin.actorId,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,result.injections.length],listener});
      }
      return;
    }
    if(event.kind==='source-pet-after-skill'||event.kind==='source-pet-before-skill'){
      if(!petInstances.has(event.eventEntityId))throw new Error('奇波施法事件缺少实际搭档实体');
      for(const listener of actorSourceListeners.values()){
        const {origin,runtime,endMs}=listener;
        if(!(runtime.petSkill||runtime.nativePetSkill)||runtime.eventType!==event.eventType||origin.targetEntityId!==event.eventEntityId||
            !before(origin,event.timeMs,event.sourceSequencePath)||event.timeMs>=endMs)continue;
        const result=executeSourceTrigger(runtime,{...event,battleTimeSeconds:event.timeMs/1000},origin);
        const id=`${origin.id}:event:${event.id}`;
        if(runtime.nativePetSkill){
          journal.push({id,kind:'native-pet-skill-trigger',actorId:origin.actorId,instanceId:event.eventEntityId,
            actionId:null,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
            ...(origin.nativeFixedPetPassive?{...pickCnPetOutputIdentity(origin),slot:origin.nativeFixedPetPassive.slot,sourceKey:origin.sourceKey}:{}),
            elementId:origin.element.data.fields.elementConfigId,eventType:event.eventType,skillId:event.skillId,passed:result.passed,reason:result.reason});
          const cast=petRuntime.casts.get(event.nativePetCastId);
          for(const injection of result.injections??[])
            enqueuePetBattleChild(origin,injection,`${id}:${injection.id}`,event.timeMs,injection.sourceSequencePath,
              {...event,nativePetLockTargetId:cast?.sourceLockTargetId??lockedPetEnemyAt(event.eventEntityId,event)});
          continue;
        }
        recordLoadoutSkill(origin,{...event,actorId:origin.actorId},event,result,`${origin.id}:event:${event.id}`);
        journal.push({id:`${origin.id}:event:${event.id}`,kind:'native-pet-after-skill-trigger',actorId:origin.actorId,
          actionId:null,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,instanceId:event.eventEntityId,
          elementId:origin.element.data.fields.elementConfigId,skillId:event.skillId,passed:result.passed,reason:result.reason});
        for(const injection of result.injections??[])enqueueActorInjection(origin,runtime,event,injection,event,false,listener.command);
      }
      return;
    }
    if(event.eventType===10){
      if(parryExcluded&&event.elementId===62)throw new Error('当前装配的固定场景声明不允许实际弹反成功回执');
      const receipt=observeElementGet(event);
      if(receipt.holderKind==='hero'&&(elementGetOwners.has(receipt.holderEntityId)||markerGetOwners.has(receipt.holderEntityId))||
          receipt.holderKind==='pet'&&elementGetOwners.has(receipt.holderEntityId))
        event={...event,nativeElementGet:receipt};
    }
    if(event.acquisitionDelivery&&acquisitionEventTypes.has(event.eventType))event={...event,nativeAcquisition:observeHeroAcquisition(event)};
    if(event.receiverKind==='player'){
      journal.push({id:event.id,kind:'native-source-player-event',playerId:sourcePlayer.id,actorId:event.actorId,
        actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:event.elementId,eventType:event.eventType});
      for(const listener of [...actorSourceListeners.values()].filter(listener=>listener.runtime.playerElement&&listener.runtime.eventType===event.eventType).sort((a,b)=>a.order-b.order)){
        const {runtime,origin,endMs}=listener;
        if(!before(origin,event.timeMs,event.sourceSequencePath)||event.timeMs>=endMs)continue;
        requireSourcePlayer(origin.actorId);
        const current={...event,actorId:origin.actorId,sourceEntityId:origin.actorId,battleTimeSeconds:event.timeMs/1000,
          hasTriggerTargetElement:id=>{const parameters=Array(26).fill(0);parameters[12]=id;
            return resolveProperty({item:{elementType:1,targetType:4,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
              event:{...event,actorId:origin.actorId,sourceEntityId:origin.actorId},parameters})>0;}};
        const result=executeSourceTrigger(runtime,current);
        journal.push({id:`${origin.id}:player-event:${event.id}`,kind:'native-player-element-trigger',actorId:origin.actorId,
          targetEntityId:origin.targetEntityId??origin.actorId,actionId:origin.actionId??event.actionId,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,elementId:origin.element.data.fields.elementConfigId,eventType:event.eventType,
          passed:result.passed,reason:result.reason,triggerCount:result.count,playerId:sourcePlayer.id});
        for(const injection of result.injections??[]){
          const controlled=controlledAt(event);
          const receivers=injection.effectTargetType===3?[controlled]:scenario.actors.map(actor=>actor.id);
          for(const [index,receiver]of receivers.entries()){
            if(!scenario.actors.some(actor=>actor.id===receiver))throw new Error('Player盾触发效果缺少实际前台或队伍接收者');
            const buff=injection.element.source.type==='ConfigTBuffElementParams';
            const propertyChildSamples=buff?sampleBuffChildren(injection.element):{};
            enqueue({...origin,...injection,id:`${origin.id}:${injection.id}:receiver:${receiver}`,kind:buff?'buff':'counter-dispel',
              actorId:origin.actorId,targetEntityId:receiver,actionId:origin.actionId??event.actionId,timeMs:event.timeMs,
              sourceSequencePath:[...injection.sourceSequencePath,index],randomSample:eventSample(),propertyChildSamples,
              sourceEntityId:origin.actorId,sourceHeroGrade:binding.gradeByActor?.[origin.actorId],selfHeroGrade:binding.gradeByActor?.[origin.actorId],
              receiverPolicy:'source-player-shield-current-hero-and-party-clear-reference'});
          }
        }
      }
      return;
    }
    for(const entry of coffinAgents.values())if(!event.actualOwnerReceipt&&!entry.released&&entry.request.actorId===event.actorId){
      entry.currentEvent=event;entry.agent.ownerElementEvent?.(event);
    }
    if(event.eventType===6&&event.eventEntityId&&event.eventEntityId!==event.actorId){
      for(const listener of actorSourceListeners.values()){
        const {origin,runtime,endMs}=listener;
        if(!runtime.itemSkill||origin.targetEntityId!==event.eventEntityId||!before(origin,event.timeMs,event.sourceSequencePath)||event.timeMs>=endMs)continue;
        const result=executeSourceTrigger(runtime,{...event,battleTimeSeconds:event.timeMs/1000});
        journal.push({id:`${origin.id}:event:${event.id}`,kind:'native-item-after-skill-trigger',actorId:origin.actorId,actionId:origin.actionId,
          instanceId:event.eventEntityId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          elementId:origin.element.data.fields.elementConfigId,skillId:event.skillId,eventType:6,passed:result.passed,reason:result.reason,triggerCount:result.count});
        for(const injection of result.injections??[])for(const [index,receiver]of scenario.actors.entries()){
          if(receiver.initialHp===0)continue;
          enqueue({...origin,...injection,id:`${injection.id}:hero:${receiver.id}`,kind:'actor-sp',targetEntityId:receiver.id,timeMs:event.timeMs,
            sourceSequencePath:[...injection.sourceSequencePath,index],randomSample:eventSample(),sourceListenerId:origin.id,
            receiverPolicy:'source-item-after-skill-party-sp-reference'});
        }
      }
      return;
    }
    if(event.eventType===44){
      const id=event.levelBinding?.skillId??event.nativeSkillId??event.skillId;
      const tagsByControl=loadoutElements?.catalog?.skillTagsByControlId,logic=binding.skillLogicRows??[];
      const skill=binding.healingSkillCatalog?.skills?.find(row=>row.skillId===id);
      const controlIds=skill?[...new Set(skill.levels.map(row=>row.controlId))]:[];
      const controlId=event.skillControlId??(controlIds.length===1?controlIds[0]:id);
      const info=id===0?{skillTags:[],hasSkillInfo:false}:tagsByControl?.[controlId]?
        resolveCnNativeSkillInfo({skillId:controlId,skillTagsByControlId:tagsByControl}):
        logic.some(row=>row.skillId===controlId)?resolveCnNativeSkillInfo({skillId:controlId,skillLogicRows:logic}):null;
      const nativeAfterHeal={id:event.id,actorId:event.actorId,actionId:event.actionId??null,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:event.elementId,eventType:44,
        targetEntityId:event.targetId,healerEntityId:event.healerEntityId,healerEntityKind:event.healerEntityKind,
        healingReceiverKind:event.healingReceiverKind,hitKey:event.hitKey,
        elementSource:{asset:event.element.source.assetPath,localId:event.element.source.localId},
        nativeSkillId:id,...(event.teamBuff?{teamBuff:event.teamBuff,parentElementId:event.parentElementId}:{}),...(info??{})};
      journal.push({...nativeAfterHeal,kind:'native-after-heal-event',causedByHitKey:event.hitKey});
      event={...event,nativeAfterHeal,...(info?{skillTags:info.skillTags,hasSkillInfo:info.hasSkillInfo}:{})};
    }
    if(event.eventType===17){
      journal.push({id:event.id,kind:'native-receive-heal-event',actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:event.elementId,eventType:17});
      for(const listener of actorSourceListeners.values()){
        const {origin,runtime,endMs}=listener;
        if(!runtime.partyHeal||!before(origin,event.timeMs,event.sourceSequencePath)||event.timeMs>=endMs||
            !scenario.actors.some(actor=>actor.id===event.actorId))continue;
        const result=executeSourceTrigger(runtime,{...event,battleTimeSeconds:event.timeMs/1000});
        journal.push({id:`${origin.id}:event:${event.id}`,kind:'native-party-receive-heal-trigger',actorId:origin.actorId,
          targetEntityId:event.actorId,actionId:origin.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          elementId:origin.element.data.fields.elementConfigId,eventType:17,passed:result.passed,reason:result.reason,triggerCount:result.count,
          causedByHitKey:event.hitKey??event.causedByHitKey});
        for(const injection of result.injections??[])for(const [index,receiver]of scenario.actors.entries()){
          if(receiver.initialHp===0)continue;
          enqueue({...origin,...injection,id:`${injection.id}:hero:${receiver.id}`,kind:'actor-sp',targetEntityId:receiver.id,
            timeMs:event.timeMs,sourceSequencePath:[...injection.sourceSequencePath,index],randomSample:eventSample(),
            receiverPolicy:'source-all-hero-receive-heal-effect-reference',sourceListenerId:origin.id,
            causedByHitKey:event.hitKey??event.causedByHitKey});
        }
      }
    }
    const actorOrdered=[5,25,34,44].includes(event.eventType)||event.actualOwnerReceipt&&[1,2,27,54].includes(event.eventType)||
      isCnLive35102511Build(scenario.build)&&event.eventType===12&&event.elementId===104001132||
      event.eventType===10&&(elementGetOwners.has(event.nativeElementGet?.holderEntityId)||
        [...actorSourceListeners.values()].some(entry=>(entry.runtime.petAfterGet||entry.runtime.nativePetOwnerElementGet||
          isCnLive35102511Build(scenario.build)&&entry.runtime.ownerElementCheck&&
          entry.runtime.ownerCastProfile?.policy==='source-owner-element-event-main-skill-cast-reference')&&listensToActor(entry,event)))||
      event.eventType===6&&[...actorSourceListeners.values()].some(entry=>entry.runtime.ownerLayerConditions&&entry.runtime.eventType===6&&listensToActor(entry,event));
    if(sourceLightEnabled||actorOrdered){
      const needsController=[...actorSourceListeners.values()].some(entry=>entry.runtime.controllingHero);
      const controlled=needsController?controlledAt(event):null;
      const snapshot=[...[...actorSourceListeners.values()].filter(entry=>!entry.runtime.timeEvent&&!entry.runtime.hpEvent&&!entry.runtime.partyHeal&&!entry.runtime.itemSkill&&!entry.runtime.entityDamage&&!entry.runtime.actorDamage&&!entry.runtime.playerElement&&!entry.runtime.registeredEnemyBreak&&
        !!entry.runtime.actualSettlementOnly===!!event.actualOwnerReceipt&&
        (entry.runtime.controllingHero?controlled===event.actorId:listensToActor(entry,event))&&
        (!actorOrdered||entry.runtime.eventType===event.eventType)&&
        before(entry.origin,event.timeMs,event.sourceSequencePath)&&event.timeMs<entry.endMs).map(entry=>({type:'actor',entry,order:entry.order})),
        ...(event.eventType===5?[...beforeSkillListeners.values()].filter(entry=>entry.actorId===event.actorId)
          .map(entry=>({type:'before-skill',entry,order:entry.order})):[]),
        ...(event.eventType===2&&!event.actualOwnerReceipt?[...afterDamageListeners.values()].filter(entry=>entry.actorId===event.actorId&&
          before(entry,event.timeMs,event.sourceSequencePath)&&event.timeMs<entry.endMs).map(entry=>({type:'marker',entry,order:entry.order})):[])];
      const light=playerLightInstance;
      if(event.eventType===2&&light&&!event.actualOwnerReceipt)snapshot.push({type:'light',entry:light,order:light.order});
      snapshot.sort((a,b)=>a.order-b.order);
      for(const [index,callback]of snapshot.entries())enqueue({kind:'source-callback',id:`${event.id}:callback:${index}`,
        actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,index],
        callback,sourceEvent:event});
      return;
    }
    for(const listener of [...actorSourceListeners.values()]){
      const {origin,runtime,endMs}=listener;
      if(runtime.timeEvent||runtime.hpEvent||runtime.partyHeal||runtime.itemSkill||runtime.entityDamage||runtime.actorDamage||runtime.playerElement||runtime.registeredEnemyBreak)continue;
      if(!listensToActor(listener,event)||!before(origin,event.timeMs,event.sourceSequencePath)||event.timeMs>=endMs)continue;
      const current=sourceTriggerEvent(event,runtime),result=executeSourceTrigger(runtime,{...current,battleTimeSeconds:event.timeMs/1000,
        evaluateTriggerCondition:(id,parameters)=>evaluate({...event,selfEntityId:origin.actorId,sourceEntityId:origin.actorId},id,parameters).value,hasSelfElement:id=>{
        if(runtime.ownerMainSkillCast)return hasExecutedElement({entityId:event.actorId,elementId:id,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
        const parameters=Array(26).fill(0);parameters[12]=id;
        return resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},event,parameters})>0;
      }});
      if(runtime.markerPhase)recordLoadoutMarker(origin,runtime,event,result);
      if(runtime.damageChainPhase)recordLoadoutDamageChain(origin,runtime,current,result);
      if(runtime.ownerDefeat)recordLoadoutDefeat(origin,runtime,current,result);
      const reportSkillCondition=!!loadoutSkillReceipt(origin,event.eventType,event.id).nativeAfterSkillEffectsEventId;
      if(result.reason==='event-type'||result.reason==='condition'&&!reportSkillCondition&&!runtime.targetSkillStateCondition&&!runtime.ownerElementCheck&&!runtime.ownerElementSp&&!runtime.ownerAcquisition)continue;
      if(runtime.ownerAcquisition)recordLoadoutAcquisition(origin,event,result);
      if(origin.loadoutActivation&&(reportSkillCondition||loadoutSkillReceipt(origin,event.eventType,event.id).nativeBeforeSkillEffectsEventId))
        recordLoadoutSkill(origin,event,event,result,`${origin.id}:event:${event.id}`);
      journal.push({id:`${origin.id}:event:${event.id}`,kind:'native-owner-event-trigger',actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:origin.element.data.fields.elementConfigId,
        effectName:origin.element.data.fields.elementNameVS?.value,eventElementId:event.elementId,
        ...(runtime.ownerElementSp?{nativeElementGetId:event.nativeElementGet.id}:{}),
        ...(runtime.ownerAcquisition?{nativeAcquisition:event.nativeAcquisition}:{}),
        ...(runtime.damageChainPhase?{nativeDamageChainEvent:damageChainEventIdentity(runtime,current)}:{}),
        ...(runtime.ownerMainSkillCast?{listenerPolicy:runtime.policy,conditionMode:runtime.ownerCastProfile.conditionMode,conditionElementIds:runtime.ownerCastProfile.conditionElementIds}:{}),
        ...(runtime.targetSkillStateCondition?{targetEntityId:event.eventTargetActorId,targetInSkill:current.targetInSkill,logicalStatePolicy:current.logicalStatePolicy}:{}),
        eventType:event.eventType,...(event.eventType===1?{calculationPhase:'before-output',affectsTriggeringOutput:true}:{}),
        causedByHitKey:event.hitKey??event.causedByHitKey,passed:result.passed,reason:result.reason,triggerCount:result.count});
      for(const injection of result.injections??[])enqueueActorInjection(origin,runtime,event,injection,current,false,listener.command);
      if(result.finished)enqueue({kind:'source-listener-finished',id:`${origin.id}:finished:${event.id}`,actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,result.injections.length],listener});
    }
  };
  const shieldPermanentProperty=(actorId,id)=>{
    const panel=scenario.actors.find(actor=>actor.id===actorId)?.cnCultivationAttributes;
    if(panel)return panel.attributes.find(row=>row.id===id)?.effectiveValue??([3,5].includes(id)?undefined:0);
    const raw=readActorPermanentQ16(actorId,id,policy.shieldPropertyDefaults);
    return raw===undefined?undefined:qToNumber(raw);
  };
  const actorProperty=(event,id)=>{
    const base=shieldPermanentProperty(event.actorId,id);
    if(!Number.isFinite(base))throw new Error(`本人来源护盾属性${id}未解析`);
    let percent=0,extra=0;
    for(const effect of resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:event.actorId,calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath}))
      for(const modifier of effect.modifiers??[])if(modifier.attributeId===id&&!modifier.calculationCondition){
        if(modifier.propertyTags?.length)throw new Error('本人护盾的条件属性标签尚未绑定');
        const value=modifier.valueRaw*(modifier.scaleWithStacks?effect.stacks:1);
        if(modifier.bucket==='dynamicPercent')percent+=value;else extra+=value;
      }
    return Math.fround(base*(1+percent/10000)+extra);
  };
  const sharedShieldSource=element=>{
    const f=element?.data.fields;
    return supportsCnNativeOverlyingTeamShield(element,scenario.build)||element?.source.type==='ConfigTShieldElementParams'&&f.teamShield===true&&f.combineType?.rawValue===1&&
      f.combineNumber===1&&f.calculateType?.rawValue===0&&f.snapshot===false&&f.executeTargetType?.rawValue===0&&
      f.mutuallyExclusiveId===0&&f.stateType===0&&!(f.cancelWithTags?.length);
  };
  const passiveTick=event=>({timeMs:event.timeMs,battleTimeSeconds:event.timeMs/1000,deltaSeconds:policy.updateClock.stepMs/1000,globalScale:1,
    globalDeltaSeconds:policy.updateClock.stepMs/1000,localDeltaSeconds:policy.updateClock.stepMs/1000,fixedDeltaSeconds:1/scenario.time.fps,
    maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:event.sourceSequencePath});
  const advancePassiveWorld=event=>{
    while(passiveWorld.snapshot().timeMs<event.timeMs){
      const state=passiveWorld.snapshot(),timeMs=state.active?Math.min(event.timeMs,state.timeMs+policy.updateClock.stepMs):event.timeMs;
      passiveWorldPhase=passiveWorld.beginFrame(passiveTick({...event,timeMs}));
    }
  };
  const schedulePassive=(actorId,timeMs)=>{
    const key=`${actorId}|${timeMs}`;
    if(timeMs>scenario.time.durationMs||passiveUpdates.has(key))return;
    passiveUpdates.add(key);enqueue({id:`source-passive-update:${key}`,kind:'source-passive-player-update',actorId,timeMs,
      sourceSequencePath:[timeMs/policy.updateClock.stepMs,2,Number.MAX_SAFE_INTEGER,scenario.actors.findIndex(actor=>actor.id===actorId)]});
  };
  const consumePassive=(entry,delta)=>{
    const {cast,run}=entry,bind=row=>({...row,nativePassiveCastId:cast.id,triggerSourceActorId:cast.triggerSourceActorId,
      causedByHitKey:cast.causedByHitKey,selfEntityId:cast.actorId,sourceEntityId:cast.actorId});
    nativePassivePrograms.events.push(...delta.events.map(bind));nativePassivePrograms.receipts.push(...delta.receipts.map(bind));
    nativePassivePrograms.unhandled.push(...delta.unhandled.map(bind));nativePassivePrograms.journal.push(...delta.journal.map(bind));
    nativePassivePrograms.freezeRequests.push(...delta.freezeRequests.map(bind));
    if(delta.spawns.length)throw new Error('手动逻辑被动弹体尚未接入原世界队列');
    for(const hit of delta.events)enqueue({...bind(hit),kind:'target-execution'});
    for(const own of delta.own)for(const [index,ref]of own.instruction.ownElements.entries()){
      const element=nodes.get(ref.sourceKey);
      if(!own.ownInjectionAdmitted)continue;
      if(!ref.resolved||!element||element.data.fields.elementConfigId!==ref.elementId||!supportsCnSourceCameraShake(element))
        throw new Error('手动逻辑被动自身元素需要原生执行接线');
      enqueue({...bind(own),id:`${own.id}:element:${index}`,kind:'presentation-fx',element,actorId:cast.actorId,actionId:cast.actionId,
        timeMs:own.timeMs,targetEntityId:cast.actorId,sourceSequencePath:[...own.sourceSequencePath,index],randomSample:eventSample()});
    }
    cast.finalFrame=run.session.snapshot().frameIndex;
  };
  const closePassive=(entry,event,reason)=>{
    entry.run.session.finish({interruptSample:{timeMs:event.timeMs,battleTimeSeconds:event.timeMs/1000,sourceSequencePath:event.sourceSequencePath}});
    consumePassive(entry,entry.run.drain());activePassivePlayers.delete(`${entry.cast.actorId}|${entry.cast.skillId}`);
    Object.assign(entry.cast,{stoppedAtMs:event.timeMs,stopSourceSequencePath:event.sourceSequencePath,termination:reason});
    journal.push({...entry.cast,kind:'native-passive-skill-stop',timeMs:event.timeMs,startedAtMs:entry.cast.timeMs,
      sourceSequencePath:event.sourceSequencePath});
  };
  for(;cursor<events.length;cursor++){
    let event=events[cursor];
    // Prefix queries may include a teammate's later passive preload/exit
    // receipts. They cannot execute beyond this observed world window.
    if(event.timeMs>scenario.time.durationMs)break;
    if(event.kind==='actor-time-update'){
      const {listener}=event,{origin,runtime,command}=listener;
      if(actorSourceListeners.get(listener.key)!==listener||event.timeMs>listener.endMs)continue;
      const current=resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:command.targetId,calculatorOnly:true,
        settlingSourceSequencePath:event.sourceSequencePath});
      if(!current.some(effect=>effect.effectId===command.effectId))continue;
      const petStayMatch=runtime.requiredSelfStayType==null?true:(()=>{
        const pet=petInstances.get(command.targetId);
        if(!pet)return false;
        const info=petFieldTimeline.get(command.targetId);
        let visible=info?.startPresent??false,isStay=info?.startPresent??false;
        for(const row of info?.events??[]){
          if(row.timeMs>event.timeMs||(row.timeMs===event.timeMs&&compareSourceSequencePaths(row.sourceSequencePath,event.sourceSequencePath)>0))break;
          if(typeof row.visible==='boolean')visible=row.visible;
          if(typeof row.isStay==='boolean')isStay=row.isStay;
        }
        const present=visible&&isStay;
        const ctrl=controlledAt({timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,controlSourceSequencePath:event.sourceSequencePath})===pet.ownerActorId&&present;
        return runtime.requiredSelfStayType===0?ctrl:runtime.requiredSelfStayType===1?!ctrl:
          runtime.requiredSelfStayType===2?present:!present;
      })();
      const result=runtime.update({deltaSeconds:cnElementUpdateDelta(policy.updateClock,event.timeMs,(event.timeMs-event.previousTimeMs)/1000),
        selfStayTypeMatches:petStayMatch,
        ...(runtime.nativeDamageWindowTime||runtime.nativePropertyTime||runtime.nativeMarkerDispelTime?{evaluateFormula:(id,parameters)=>evaluate({...origin,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,selfEntityId:command.targetId,targetEntityId:command.targetId},id,parameters)}:{})});
      if(result.attempted){
        const id=`${origin.id}:time:${result.count}`,elementId=origin.element.data.fields.elementConfigId;
        journal.push({id,kind:'native-owner-time-trigger',actorId:origin.actorId,targetEntityId:command.targetId,
          actionId:origin.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId,
          effectName:origin.element.data.fields.elementNameVS?.value,...result,policy:runtime.policy});
        if(runtime.nativePetElementalTrigger)executePetElementalTrigger(origin,runtime,event);
        if(result.passed&&(runtime.nativePetBattleTimer||runtime.nativePetExtendedTimer))runtime.children.forEach((child,childIndex)=>
          enqueuePetBattleChild(origin,child,`${id}:battle-timer-child:${childIndex}`,event.timeMs,[...event.sourceSequencePath,childIndex],
            child.effectTargetType===19?{...event,nativePetLockTargetId:lockedPetEnemyAt(origin.nativePetInstanceId,event)}:null));
        if(result.passed&&!runtime.nativePetBattleTimer&&!runtime.nativePetExtendedTimer)for(const [childIndex,child]of runtime.children.entries()){
          const buffChild=child.kind==='healing-buff'||child.kind==='buff',listenerChild=['damage-listener','enemy-break-listener'].includes(child.kind),propertyChild=child.kind==='property';
          const ownedLevelParameters=origin.ownedLevelParameters??actionElementLevels(origin);
          const petReceiver=runtime.companionTime?companionAt(origin.actorId,child.effectTargetType,event)?.id:null;
          const receivers=runtime.companionTime?(petReceiver?[petReceiver]:[]):child.effectTargetType===15?
            livingHeroRecipients(null):[command.targetId];
          for(const [receiverIndex,receiver]of receivers.entries()){
            const childEvent={...origin,id:`${id}:child:${childIndex}:hero:${receiver}`,
              kind:listenerChild?'pending-trigger':buffChild?'buff':propertyChild?'property':
                runtime.nativePetHealTime?'actor-heal':child.kind==='marker-dispel'?'counter-dispel':'actor-sp',
              element:child.element,ownedLevelParameters,timeMs:event.timeMs,targetEntityId:receiver,
              ...(runtime.nativePetHealTime?{healingExecutionPolicy:'source-pet-periodic-heal-reference'}:{}),
              ...(buffChild?{propertyChildSamples:sampleBuffChildren(child.element)}:{}),
              ...((buffChild||listenerChild||propertyChild)&&origin.element.data.fields.deleteChildElement?{sourceTimerParent:command}:{}),
              sourceKey:`${child.element.source.assetPath}|${child.element.source.localId}`,
              selfEntityId:runtime.nativePetHealTime?origin.selfEntityId:petReceiver??origin.actorId,
              sourceEntityId:origin.sourceEntityId??origin.actorId,
              ...(petReceiver?{nativeCompanionReceiver:petReceiver,executorEntityId:petReceiver,
                receiverElementUpdateOrder:petElementOrder.get(petReceiver),receiverPolicy:'source-own-companion-timer-target-reference'}:{}),
              selfHeroGrade:runtime.nativePetHealTime?origin.selfHeroGrade:binding.gradeByActor?.[origin.actorId],
              sourceHeroGrade:runtime.nativePetHealTime?origin.sourceHeroGrade:binding.gradeByActor?.[origin.sourceEntityId??origin.actorId],
              sourceSequencePath:[...event.sourceSequencePath,childIndex,receiverIndex],controlSourceSequencePath:event.sourceSequencePath,
              randomSample:eventSample(),sourceListenerId:origin.id,
              sourceTimeTrigger:{elementId,listenerId:origin.id,count:result.count,elapsedSeconds:result.elapsedSeconds,
                effectTargetType:child.effectTargetType,phase:'update-before-lifetime-removal',policy:runtime.policy}};
            if(child.kind==='layers')enqueueLayerControl(childEvent);
            else enqueue(childEvent);
          }
        }
      }
      if(result.finished){
        enqueue({id:`${origin.id}:timer-free`,kind:'native-expiry',actorId:origin.actorId,actionId:origin.actionId,timeMs:event.timeMs,
          key:`${command.targetId}|${command.effectId}`,expectedApplicationId:command.id,command,
          elementId:origin.element.data.fields.elementConfigId,
          lifetime:{...command.sourceIdentity.elementLifetime,expiresAtMs:event.timeMs,freePolicy:'source-timer-after-attempt'},
          sourceSequencePath:[event.timeMs/policy.updateClock.stepMs,4,event.sourceSequencePath[2],1,expiryOrdinal++]});
        continue;
      }
      scheduleActorTime(listener,event.timeMs);continue;
    }
    if(event.kind==='source-passive-freeze'){
      advancePassiveWorld(event);
      const element=nodes.get(event.sourceKey),f=element?.data.fields;
      if(element?.source.type!=='ConfigTFreezeFrameElementParams')throw new Error('逻辑被动的冻结反馈缺少当前元素');
      passiveWorld.start({kind:event.entityKind,id:event.entityId,
        frameCount:f.freezeFrameCount,curve:f.timeScaleCurve?.fields,ignoreGlobalScale:event.ignoreGlobalScale,
        interpolateFrameCount:event.interpolateFrameCount??-1});
      continue;
    }
    if(event.kind==='source-passive-player-update'){
      advancePassiveWorld(event);
      for(const entry of [...activePassivePlayers.values()].filter(entry=>entry.cast.actorId===event.actorId)){
        consumePassive(entry,entry.run.advance(passiveTick(event),passiveWorldPhase));
        if(!entry.run.session.snapshot().stopThresholdReached)continue;
        if(isCnLive35102511Build(scenario.build)&&entry.cast.loopOnCompletion){
          entry.run.session.finish();
          consumePassive(entry,entry.run.drain());
          entry.loopCount=(entry.loopCount??0)+1;
          const restart={...entry.cast,id:`${entry.cast.id}:loop:${entry.loopCount}`,timeMs:event.timeMs,
            sourceSequencePath:[...event.sourceSequencePath,1]};
          entry.run=createCnTriggeredPassiveProgramSession({scenario,template:entry.template,cast:restart,
            freezeWorld:passiveWorld,freezeFeedback:passiveFeedback});
          consumePassive(entry,entry.run.drain());
        }else closePassive(entry,event,'source-passive-frame-count');
      }
      if([...activePassivePlayers.values()].some(entry=>entry.cast.actorId===event.actorId))schedulePassive(event.actorId,event.timeMs+policy.updateClock.stepMs);
      continue;
    }
    if(event.kind==='source-passive-skill-cast'){
      const formIndex=isCnLive35102511Build(scenario.build)?event.formIndex??0:0;
      const templates=binding.triggeredPassivePrograms?.filter(template=>template.actorId===event.triggerSourceActorId&&template.skillId===event.skillId&&template.program.formIndex===formIndex)??[];
      if(!passiveWorld||templates.length!==1)throw new Error('混合触发逻辑被动缺少实际来源程序');
      const key=`${event.actorId}|${event.skillId}`,previous=activePassivePlayers.get(key);
      if(previous)closePassive(previous,event,'source-passive-restart');
      const cast={...event,kind:'native-passive-skill-start',skillLevel:1,mainSkillInterrupted:false,
        loadPolicy:'source-logic-six-load-passive-level-one',
        stopPolicy:isCnLive35102511Build(scenario.build)&&event.keepRunningAfterStart?
          'source-passive-explicit-stop':'source-empty-validity-control-change',hostPhaseObserved:false};
      advancePassiveWorld(event);
      const run=createCnTriggeredPassiveProgramSession({scenario,template:templates[0],cast,freezeWorld:passiveWorld,freezeFeedback:passiveFeedback});
      const entry={cast,run,template:templates[0]};nativePassiveCasts.push(cast);journal.push(cast);activePassivePlayers.set(key,entry);consumePassive(entry,run.drain());
      const phasePath=[event.timeMs/policy.updateClock.stepMs,2,Number.MAX_SAFE_INTEGER,scenario.actors.findIndex(actor=>actor.id===event.actorId)];
      schedulePassive(event.actorId,event.timeMs>0&&compareSourceSequencePaths(event.controlSourceSequencePath??event.sourceSequencePath,phasePath)<0?event.timeMs:event.timeMs+policy.updateClock.stepMs);
      continue;
    }
    if(event.kind==='source-timed-skill-cast'){
      const passed=event.timeMs<event.timerEndMs&&event.profile.conditionElementIds.every(elementId=>hasExecutedElement({entityId:event.actorId,elementId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath}));
      if(passed)immediateSkillCasts.push(event);
      journal.push({id:event.id,kind:'native-time-skill-cast',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        elementId:event.element.data.fields.elementConfigId,sourceSequencePath:event.sourceSequencePath,passed,
        policy:event.profile.policy,skillId:event.profile.skillId,formIndex:event.profile.formIndex});continue;
    }
    if(event.kind==='before-skill')for(const callback of nativeEnemySkillSubscriptions.get(event.actorId)??[])callback({id:event.action.skillId});
    if(event.kind==='native-enemy-born'){
      if(!enemyBehaviorSample)throw new Error('Enemy AI需要显式随机参考流');
      const order=nativeEnemyAgents.size,request={...event,random:()=>enemyBehaviorSample()/10000},entry={agent:null,request,order,currentEvent:event,areas:[]};
      entry.elementUpdateOrder=registerElementUpdateOrder(event.instanceId);
      const config=binding.coffinFreezeFeedback??{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',
        entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}};
      const entityFlags={...config.entityFlags,bullet:CN_BULLET_WORLD_TIME_FLAGS};
      const enemyWorld=createEntityWorld({entityFlags,initialTimeMs:event.timeMs,executionEntityId:event.instanceId,executionEntityType:14});
      entry.feedbackClock={config:{...config,entityFlags,objects:request.source.objects,enemyId:scenario.enemy.id},world:enemyWorld,
        phase(tick){
          if(entry.lastProgramPhase?.timeMs===tick.timeMs)return entry.lastProgramPhase;
          entry.lastProgramPhase=enemyWorld.beginFrame(tick);entry.bulletRuntime?.beginFrame(tick,entry.lastProgramPhase);return entry.lastProgramPhase;
        }};
      entry.bulletTicks=new Set();entry.bulletAggregate={...compileCnBulletInjectionRuns([],scenario.enemy.id),shooters:[],instanceId:request.instanceId};
      nativeEnemyBulletRuns.push(entry.bulletAggregate);
      entry.scheduleBullets=timeMs=>{
        if(timeMs>scenario.time.durationMs||entry.bulletTicks.has(timeMs))return;
        entry.bulletTicks.add(timeMs);enqueue({id:`${request.id}:bullets:${timeMs}`,kind:'native-enemy-bullet-update',instanceId:request.instanceId,timeMs,
          sourceSequencePath:[Math.floor(timeMs/20),5,order,1]});
      };
      entry.consumeBullets=()=>{
        const delta=entry.bulletRuntime.drain(),feedback=entry.bulletRuntime.drainFeedback();
        if(feedback){nativeEnemyFreezeRequests.push(...feedback.freezeRequests);nativeEnemyJournal.push(...feedback.journal);}
        if(!delta)return;
        if(delta.result.ownEvents.length)throw new Error('Enemy弹体Own需要真实接收者接线');
        for(const hit of delta.result.events)enqueue({...hit,kind:'native-enemy-target',instanceId:request.instanceId,castId:hit.nativeEnemyCastId});
        for(const [key,rows]of Object.entries(delta.result))if(key!=='events'&&Array.isArray(entry.bulletAggregate[key]))entry.bulletAggregate[key].push(...rows);
        entry.bulletAggregate.spawns.push(...delta.rootSpawns);
        for(const root of delta.rootSpawns){const cast=nativeEnemyCasts.find(cast=>cast.id===root.nativeEnemyCastId);
          if(cast)cast.projectileExecution={...cast.projectileExecution,spawnedRoots:(cast.projectileExecution?.spawnedRoots??0)+1};}
      };
      const bulletBinding=createCnBulletReferenceBinding({bulletGraph:{...request.source.bulletGraph,sourceSnapshotId:request.source.sourceSnapshotId},targetObjects:request.source.objects});
      entry.bulletRuntime=createCnSharedBulletRuntime({scenario,binding:bulletBinding,freezeWorld:enemyWorld,freezeConfig:entry.feedbackClock.config,
        readOwnerState:entityId=>({exists:entityId===request.instanceId,valid:entry.agent?.instance.active===true,
          active:entry.agent?.instance.active===true,entityType:'Enemy',ownerEntityId:request.actorId}),
        readFreezeReference:()=>({policy:'source-direct-behavior-owner-control-reference',ownerActorId:request.actorId,
          heroActorIds:scenario.actors.map(actor=>actor.id),playerControlState:binding.playerControlState,
          ...(scenario.actors.length===1?{singleControlledActorId:scenario.actors[0].id}:{}),nonHeroBackground:false}),
        isEmitterAdmitted:(root,timeMs)=>{const cast=nativeEnemyCasts.find(cast=>cast.id===root.nativeEnemyCastId);
          return cast?.interruptedAtMs==null||timeMs<cast.interruptedAtMs;},
        projectOutput:(row,context)=>{const root=context.rootBornRequest??context.emitterRootRequest;
          return {...row,nativeEnemyInstanceId:request.instanceId,nativeEnemyCastId:root.nativeEnemyCastId,
            rootBulletInstanceId:root.instanceId,projectileOriginTimeMs:root.requestTimeMs,projectileOriginSequencePath:root.sourceSequencePath};}});
      entry.scheduleProgram=(cast,timeMs)=>{
        if(timeMs>scenario.time.durationMs)return;
        enqueue({id:`${cast.id}:program:${timeMs}`,kind:'native-enemy-program-update',instanceId:request.instanceId,castId:cast.id,timeMs,
          sourceSequencePath:[Math.floor(timeMs/20),5,order,0]});
      };
      entry.consumeProgram=(run,cast)=>{
        nativeEnemyFreezeRequests.push(...run.freezeRequests.map(row=>({...row,nativeEnemyInstanceId:request.instanceId,nativeEnemyCastId:cast.id})));
        cast.programCompleted=run.programCompleted;cast.programStoppedAtMs=run.programStoppedAtMs;
        cast.sourceFrameCount=run.frameCount;cast.programEvents=(cast.programEvents??0)+run.events.length;
        cast.ownInjections=(cast.ownInjections??0)+run.own.length;cast.projectileRequests=(cast.projectileRequests??0)+run.spawns.length;
        cast.mechanicPending=cast.mechanicPending===true||run.unhandled.length>0;
        cast.unhandled=[...(cast.unhandled??[]),...run.unhandled.map(row=>({phase:row.phase,sourceKey:row.sourceKey,
          type:row.instruction.behaviorType,timeMs:row.timeMs}))];
        for(const hit of run.events)enqueue({...hit,kind:'native-enemy-target',instanceId:request.instanceId,castId:cast.id});
        if(run.spawns.length){
          for(const root of run.spawns)entry.bulletRuntime.addEmitter({...root,nativeEnemyCastId:cast.id},request.instanceId);
          entry.consumeBullets();entry.scheduleBullets(entry.currentEvent.timeMs+20);
        }
        for(const own of run.own){
          const instruction=run.program.instructions.find(row=>row.ordinal===own.ordinal);
          enqueue({...own,id:`${cast.id}:own:${own.ordinal}`,kind:'native-enemy-own',instanceId:request.instanceId,castId:cast.id,
            actorId:request.actorId,actionId:request.actionId,instruction,skillId:cast.skillId,sourceSequencePath:[...own.sourceSequencePath,1,own.ordinal]});
        }
        for(const moved of run.journal.filter(row=>row.kind==='native-enemy-motion-update'))
          enqueue({...moved,kind:'native-enemy-pose-update',castId:cast.id,instanceId:request.instanceId});
        if(run.programCompleted&&entry.programSession?.cast===cast){
          if(!cast.completionDrained){cast.completionDrained=true;const active=entry.programSession;
            active.run.session.finish();entry.consumeProgram(active.run.drain(),cast);}
          entry.agent.markSourceSkillStopped(cast.skillId,cast.programStoppedAtMs);entry.programSession=null;
        }
      };
      entry.closeProgram=context=>{
        const active=entry.programSession;if(!active)return;
        active.cast.interruptedAtMs=context.timeMs;active.cast.interruptionSourceSequencePath=[...context.sourceSequencePath];
        active.run.session.finish({interruptSample:{timeMs:context.timeMs,battleTimeSeconds:context.timeMs/1000,sourceSequencePath:context.sourceSequencePath}});
        entry.consumeProgram(active.run.drain(),active.cast);entry.programSession=null;
      };
      const worldBindings={
        readOwnerAttribute:readActorAttributeAt,
        getActorSkillSlots:entity=>{
          const slots=binding.actorSkillSlots?.[entity.id];
          if(slots)return new Map(Object.entries(slots).map(([slot,id])=>[Number(slot),{id}]));
          throw new Error('Enemy事件监听缺少主控角色真实技能槽');
        },
        subscribeCastSkill:(entity,callback)=>{
          if(!nativeEnemySkillSubscriptions.has(entity.id))nativeEnemySkillSubscriptions.set(entity.id,new Set());
          nativeEnemySkillSubscriptions.get(entity.id).add(callback);
          return ()=>nativeEnemySkillSubscriptions.get(entity.id)?.delete(callback);
        },
        hasElement:(entity,elementId,context)=>hasExecutedElement({entityId:entity.id,elementId,timeMs:context.timeMs,sourceSequencePath:context.sourceSequencePath}),
        queryEntityDistanceSquared:args=>{
          const kind=args.kind??0;
          if(![0,1,2].includes(kind))throw new Error('Enemy距离类型尚未绑定');
          const contactPolicy=request.sceneReference.npcTargetContactPolicy;
          if(kind===1&&args.target.id===scenario.enemy.id&&contactPolicy){
            const query=queryCnSourceCapsuleBoundsDistance({source:request.source,position:args.self.position,forward:args.self.forward,
              target:args.target.position,policy:contactPolicy});
            nativeEnemyJournal.push({kind:'native-enemy-query-reference',instanceId:request.instanceId,timeMs:args.context.timeMs,
              sourcePolicy:'source-CollisionDistanceWith-declared-target-hit-point',...query});
            return query.distanceSquared;
          }
          const value=['x','y','z'].reduce((sum,axis)=>{const d=Math.fround(args.self.position[axis]-args.target.position[axis]);return Math.fround(sum+Math.fround(d*d));},0);
          if(kind!==0)nativeEnemyJournal.push({kind:'native-enemy-query-reference',instanceId:request.instanceId,timeMs:args.context.timeMs,
            sourcePolicy:kind===2?'source-HitDistanceWith-no-target-ray-hit-fallback':'source-CollisionDistanceWith-no-target-ray-hit-fallback',queryPolicy:'declared-no-collider-point-reference',
            sourceEntityId:args.self.id,targetEntityId:args.target.id,distanceSquared:value,geometryObserved:false});
          return value;
        },
        queryEntityVectorAngle:args=>{
          const delta=(a,b)=>Object.fromEntries(['x','y','z'].map(axis=>[axis,Math.fround(b.position[axis]-a.position[axis])]));
          return signedAngleCnBulletVectors(delta(args.start1,args.end1),delta(args.start2,args.end2),args.axis);
        },
        queryEightDirectionLayer:args=>{
          if(request.sceneReference.policy!=='stationary-owner-local-unit-scale-reference'||args.layer!==1024)
            throw new Error('Enemy八方向查询需要明确无障碍空气墙参考');
          return {hit:false,geometryObserved:false,policy:'declared-flat-ground-no-obstacles-reference'};
        },
        admitAiCast:args=>{
          if(!request.source.skills.some(row=>row.skillId===args.skill.id)||args.skill.row.spCost!==0||args.skill.row.conditionType!==0||
              args.skill.row.publicCDGroup||args.skill.row.selfCDGroup||args.skill.row.GCD)
            throw new Error('Enemy普通技能施放准入尚未接全');
          return {admitted:true,policy:'source-player-camp-preloaded-no-incoming-cast-reference'};
        },
        startSkill:args=>{
          const origin=entry.currentEvent,cast={id:`${request.id}:cast:${nativeEnemyCasts.length}`,kind:'native-enemy-cast-request',
            instanceId:request.instanceId,actorId:request.actorId,actionId:request.actionId,skillId:args.skill.id,skillLevel:1,
            slot:args.slot,timeMs:args.context.timeMs,sourceSequencePath:[...origin.sourceSequencePath,0,nativeEnemyCasts.length]};
          if(entry.programSession)entry.closeProgram(args.context);
          if(entry.feedbackClock.world.snapshot().timeMs<cast.timeMs)entry.feedbackClock.phase({
            timeMs:cast.timeMs,battleTimeSeconds:cast.timeMs/1000,deltaSeconds:.02,globalScale:1,
            globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:1});
          const run=runCnEnemySkillProgram({scenario,request,cast,rank:order,instance:entry.agent,feedbackClock:entry.feedbackClock,incremental:true});
          cast.damageSettlementPending=true;cast.directDamage={boundEvents:0,attributePendingEvents:0,settledHits:[]};
          nativeEnemyCasts.push(cast);nativeEnemyJournal.push(cast);entry.programSession={run,cast,born:cast.timeMs};
          entry.consumeProgram(run.drain(),cast);
          if(entry.programSession)entry.scheduleProgram(cast,cast.timeMs+20);
          return {started:true,stopAtMs:cast.programStoppedAtMs};
        },stopSkill:args=>{
          if(entry.programSession){entry.closeProgram(args.context);return;}
          const cast=nativeEnemyCasts.findLast(row=>row.instanceId===request.instanceId&&row.interruptedAtMs==null&&
            (row.programStoppedAtMs==null||row.programStoppedAtMs>args.context.timeMs));
          if(cast){cast.interruptedAtMs=args.context.timeMs;cast.interruptionSourceSequencePath=[...args.context.sourceSequencePath];}
        },
      };
      const agent=createCnNativeEnemyAgent({scenario,request,playerControlState:binding.playerControlState,worldBindings});entry.agent=agent;
      nativeEnemyAgents.set(event.instanceId,entry);
      const context={timeMs:event.timeMs,deltaSeconds:.02,hostFrame:Math.floor(event.timeMs/20)+1,sourceSequencePath:event.sourceSequencePath};
      agent.start(context);
      for(let timeMs=event.timeMs+20;timeMs<event.destroyedAtMs&&timeMs<=scenario.time.durationMs;timeMs+=20)
        enqueue({id:`${event.id}:tick:${timeMs}`,kind:'native-enemy-update',instanceId:event.instanceId,timeMs,
          sourceSequencePath:[Math.floor(timeMs/20),5,order,2]});
      if(event.destroyedAtMs<=scenario.time.durationMs)enqueue({id:`${event.id}:die`,kind:'native-enemy-die',instanceId:event.instanceId,
        timeMs:event.destroyedAtMs,sourceSequencePath:event.destructionSourceSequencePath??[Math.floor(event.destroyedAtMs/20),4,order]});
      continue;
    }
    if(event.kind==='native-enemy-bullet-update'){
      const entry=nativeEnemyAgents.get(event.instanceId);if(!entry?.bulletRuntime)continue;
      entry.bulletTicks.delete(event.timeMs);entry.currentEvent=event;
      const tick={timeMs:event.timeMs,battleTimeSeconds:event.timeMs/1000,deltaSeconds:.02,globalScale:1,
        globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:1};
      entry.bulletRuntime.advance(tick,entry.feedbackClock.phase(tick));entry.consumeBullets();
      const active=entry.bulletRuntime.snapshot();
      if(active.activeBulletCount||active.activeEmitterCount)entry.scheduleBullets(event.timeMs+20);
      continue;
    }
    if(event.kind==='native-enemy-program-update'){
      const entry=nativeEnemyAgents.get(event.instanceId),active=entry?.programSession;
      if(!active||active.cast.id!==event.castId||!entry.agent.instance.alive)continue;
      entry.currentEvent=event;
      const tick={timeMs:event.timeMs,battleTimeSeconds:event.timeMs/1000,deltaSeconds:.02,globalScale:1,
        globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:1,
        executionAllowed:true,sourceSequencePath:event.sourceSequencePath};
      entry.consumeProgram(active.run.advance(tick,entry.feedbackClock.phase(tick)),active.cast);
      if(entry.programSession)entry.scheduleProgram(entry.programSession.cast,event.timeMs+20);
      continue;
    }
    if(event.kind==='native-enemy-own'){
      const entry=nativeEnemyAgents.get(event.instanceId),request=entry.request,cast=nativeEnemyCasts.find(row=>row.id===event.castId);
      if(event.timeMs>=request.destroyedAtMs||cast.interruptedAtMs!=null&&(event.timeMs>cast.interruptedAtMs||
          event.timeMs===cast.interruptedAtMs&&compareSourceSequencePaths(event.sourceSequencePath,cast.interruptionSourceSequencePath)>=0))continue;
      const instruction=event.instruction,f=instruction.fields;
      if(f.removeElementOnEnd!==false||![0,1].includes(f.directInjectTargetType?.rawValue)||typeof f.useSelfSource!=='boolean')
        throw new Error('Enemy Own需要明确原始来源、接收者与持久注入配置');
      const target=f.directInjectTargetType.rawValue===0?event.instanceId:binding.playerControlState?
        resolveCnPlayerControlAt(binding.playerControlState,event.timeMs,event.sourceSequencePath).actorId:event.actorId;
      for(const [index,ref]of instruction.ownElements.entries()){
        const element=nodes.get(ref.sourceKey),fields=element?.data.fields;
        if(!element||!ref.resolved||fields.elementConfigId!==ref.elementId)throw new Error('Enemy Own实际UID对象缺失');
        const id=`${event.id}:element:${index}`,path=[...event.sourceSequencePath,index],record={id,instanceId:event.instanceId,
          actorId:event.actorId,actionId:event.actionId,castId:event.castId,elementId:ref.elementId,sourceKey:ref.sourceKey,
          timeMs:event.timeMs,sourceSequencePath:path,targetEntityId:target,selfEntityId:f.useSelfSource?event.instanceId:event.actorId,
          executionEntityId:event.instanceId,sourceEntityId:event.actorId,useSelfSource:f.useSelfSource};
        if(element.source.type==='ConfigTFxElementParams'&&fields.fxElementType?.rawValue===0){
          nativeEnemyOwnEffects.push({...record,status:'presentation-source-recorded',presentationRendered:false});continue;
        }
        if(element.source.type==='ConfigTTriggerElementParams'&&target===event.instanceId){
          nativeEnemyOwnEffects.push({...record,status:'scheduled-to-shared-native-trigger'});
          enqueue({...record,kind:'pending-trigger',element,randomSample:eventSample(),nativeSkillId:event.skillId,
            nativeEnemyInstanceId:event.instanceId,nativeExecutorPolicy:'source-enemy-executor-reference',
            selfHeroGrade:f.useSelfSource?0:request.ownerGrade,sourceHeroGrade:request.ownerGrade,
            scopeEndMs:request.destroyedAtMs});continue;
        }
        if(element.source.type==='ConfigTAreaElementParams'&&target===event.instanceId){
          const area=createCnNativeAreaElement({element,origin:record,queryTargets:query=>{
            if(request.sceneReference.policy!=='stationary-owner-local-unit-scale-reference'||query.radius!==20||query.height!==5)
              throw new Error('该区域重叠参考只覆盖当前固定目标来源');
            return {policy:'stationary-default-hit-area-overlap-reference',geometryObserved:false,
              targetIds:[scenario.enemy.id]};
          },emit:injection=>{
            const child=nodes.get(injection.sourceKey);
            if(child?.source.type!=='ConfigTControlElementParams')throw new Error('区域实际子控制对象缺失');
            nativeEnemyTargetEvents.push({...injection,actorId:event.actorId,actionId:event.actionId,skillId:event.skillId,
              nativeEnemyInstanceId:event.instanceId,targetAdmitted:true,targetElements:[{sourceKey:injection.sourceKey,
                resolved:true,elementId:child.data.fields.elementConfigId,type:child.source.type}],
              areaOverlapPolicy:'stationary-default-hit-area-overlap-reference',geometryObserved:false});
          }});
          entry.areas.push(area);area.start(event);
          nativeEnemyOwnEffects.push({...record,status:'bound-to-shared-native-area',areaInstanceId:area.id,geometryObserved:false});continue;
        }
        if(element.source.type!=='ConfigTBuffElementParams'||target===event.instanceId){
          nativeEnemyOwnEffects.push({...record,status:'pending-native-entity-effect',type:element.source.type});continue;
        }
        nativeEnemyOwnEffects.push({...record,status:'scheduled-to-shared-native-buff'});
        enqueue({...record,kind:'buff',element,randomSample:eventSample(),propertyChildSamples:{},targets:[],targetRandomSamples:{},
          selfHeroGrade:f.useSelfSource?0:request.ownerGrade,sourceHeroGrade:request.ownerGrade,nativeSkillId:event.skillId,
          nativeEnemyInstanceId:event.instanceId,nativeExecutorPolicy:'source-enemy-executor-reference',
          markerPolicy:'source-certain-controlling-hero-marker-reference',scopeEndMs:scenario.time.durationMs+1});
      }
      continue;
    }
    if(event.kind==='native-enemy-target'){
      const entry=nativeEnemyAgents.get(event.instanceId),cast=nativeEnemyCasts.find(row=>row.id===event.castId);
      const sourceTime=event.projectileOriginTimeMs??event.timeMs,sourcePath=event.projectileOriginSequencePath??event.sourceSequencePath;
      if(sourceTime>=entry.request.destroyedAtMs||cast.interruptedAtMs!=null&&(sourceTime>cast.interruptedAtMs||
          sourceTime===cast.interruptedAtMs&&compareSourceSequencePaths(sourcePath,cast.interruptionSourceSequencePath)>=0))continue;
      if(event.timeMs>=entry.request.destroyedAtMs){nativeEnemyJournal.push({...event,kind:'native-enemy-damage-pending',
        reason:'native-enemy-projectile-owner-removal-reference-required'});continue;}
      const snapshot=entry.agent.snapshot().attributeSnapshot;
      const readiness=inspectCnEnemyDamageAttributes(snapshot,{nonCritical:binding.enemyDamageContexts?.[entry.request.actorId]?.damage?.criticalPolicy==='non-critical-reference'});
      if(!readiness.complete){
        cast.directDamage.attributePendingEvents++;
        nativeEnemyJournal.push({...event,kind:'native-enemy-damage-pending',reason:'native-enemy-inherited-attributes-incomplete',
          unresolvedAttributeIds:readiness.unresolvedAttributeIds});continue;
      }
      cast.directDamage.boundEvents++;
      const modifiers=entityModifiersAt(entry,event);
      if(modifiers.length&&(event.targetElements??[]).some(ref=>{
        const damage=entry.request.source.objects.find(object=>object.key===ref.sourceKey);
        return damage?.source.type==='ConfigTDamageElementParams'&&damage.data.fields.snapshot!==false;
      }))throw new Error('友方Enemy属性修正的快照伤害时点尚未绑定');
      nativeEnemyTargetEvents.push({...event,...(entry.propertyEffects||entry.receivedFriendlyProperties?{nativeEnemyPropertyReference:{policy:'source-live-enemy-element-properties-reference',
        instanceId:event.instanceId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,modifiers:structuredClone(modifiers)}}:{}),
        nativeEnemyInstanceId:event.instanceId,nativeEnemyCastId:event.castId,selfEntityId:event.instanceId,
        sourceEntityId:event.instanceId,nativeEntityKind:'enemy'});
      continue;
    }
    if(event.kind==='native-enemy-pose-update'){
      const entry=nativeEnemyAgents.get(event.instanceId),cast=nativeEnemyCasts.find(row=>row.id===event.castId);
      if(event.timeMs<entry.request.destroyedAtMs&&(cast?.interruptedAtMs==null||event.timeMs<cast.interruptedAtMs)){
        entry.agent.applyPose(event.pose.position,event.pose.forward);nativeEnemyJournal.push(event);
      }
      continue;
    }
    if(event.kind==='native-enemy-update'||event.kind==='native-enemy-die'){
      const entry=nativeEnemyAgents.get(event.instanceId),context={timeMs:event.timeMs,deltaSeconds:.02,
        hostFrame:Math.floor(event.timeMs/20)+1,sourceSequencePath:event.sourceSequencePath};
      entry.currentEvent=event;
      if(event.kind==='native-enemy-die'){
        entry.closeProgram(context);
        if(entry.propertyEffects){entry.propertyEffects.clear(event,'entity-removed');flushEntityEffects(entry);}
        clearFriendlyEntityRoots(entry,event,'enemy');
        for(const area of entry.areas)area.stop(context);entry.agent.die(context);
      }else{
        entry.feedbackClock.phase({timeMs:event.timeMs,battleTimeSeconds:event.timeMs/1000,deltaSeconds:.02,globalScale:1,
          globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:1});
        entry.agent.update(context);for(const area of entry.areas)area.update(context);
      }
      continue;
    }
    if(event.nativeCoffinCastId){
      const cast=coffinCastById.get(event.nativeCoffinCastId);
      if(cast.interruptedAtMs!=null&&(event.timeMs>cast.interruptedAtMs||event.timeMs===cast.interruptedAtMs&&
          compareSourceSequencePaths(event.sourceSequencePath,cast.interruptionSourceSequencePath)>=0))continue;
    }
    if(event.kind==='native-item-broadcast'){
      if(event.eventType!==0||event.boardCastType!==0)throw new Error('Item广播需要实际Item列表与PetSkillFire来源');
      for(const entry of coffinAgents.values())if(!entry.released&&entry.request.nativeAgent==='ElfItem'){
        entry.currentEvent=event;
        const triggered=entry.agent.broadcast(event);
        journal.push({id:`${event.id}:${entry.request.instanceId}`,kind:'native-elf-broadcast',actorId:entry.request.actorId,
          actionId:event.actionId,instanceId:entry.request.instanceId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          eventType:event.eventType,value:event.value,triggered});
      }
      continue;
    }
    if(event.kind==='native-coffin-born'){
      const elf=event.nativeAgent==='ElfItem';
      if(event.policy!==(elf?'source-elf-preloaded-no-incoming-reference':'source-coffin-preloaded-no-incoming-reference')||event.resourceCallbackObserved!==false||event.geometryObserved!==false)
        throw new Error('CoffinItem requires the declared preloaded stationary reference');
      const entry={request:event,currentEvent:event,agent:null,order:coffinAgents.size,activeCast:null,cast:null,released:false};
      entry.elementUpdateOrder=registerElementUpdateOrder(event.instanceId);
      if(elf)entry.motion=createCnSummonedEntityMotion({reference:event.motionReference,instanceId:event.instanceId,actionId:event.actionId});
      const itemGraph=event.source?.bulletGraph;
      const bulletBinding=scenario.build===CN_PUBLIC_BETA_BUILD&&itemGraph?.bullets?.length?
        createCnBulletReferenceBinding({bulletGraph:{...itemGraph,sourceSnapshotId:event.source.sourceSnapshotId},targetObjects:event.source.objects}):
        binding.coffinBulletBinding;
      if(event.source){
        const config=binding.coffinFreezeFeedback;
        if(!config)throw new Error('CoffinItem requires the original explicit feedback clock reference');
        const entityFlags={...config.entityFlags,...(bulletBinding?{bullet:CN_BULLET_WORLD_TIME_FLAGS}:{})};
        const world=createEntityWorld({entityFlags,initialTimeMs:event.timeMs,executionEntityId:event.instanceId,executionEntityType:6}),phases=new Map(),scales=new Map();
        entry.feedbackClock={config:{...config,entityFlags,objects,enemyId:scenario.enemy.id},world,
          phase(tick){
            if(phases.has(tick.timeMs))return phases.get(tick.timeMs);
            const phase=world.beginFrame(tick);phases.set(tick.timeMs,phase);
            entry.bulletRuntime?.beginFrame(tick,phase);
            scales.set(tick.timeMs,world.entityScale({kind:'actor',id:event.instanceId,globalScale:tick.globalScale,...config.entityFlags.actor}));
            return phase;
          },
          scaleAt(timeMs){
            if(!scales.has(timeMs))this.phase({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:.02,globalScale:1,
              globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:1});
            if(world.snapshot().timeMs===timeMs)scales.set(timeMs,world.entityScale({kind:'actor',id:event.instanceId,globalScale:1,...config.entityFlags.actor}));
            return scales.get(timeMs);
          }};
      }
      entry.scheduleBullets=timeMs=>{
        if(timeMs>scenario.time.durationMs||entry.bulletTicks.has(timeMs))return;
        entry.bulletTicks.add(timeMs);enqueue({id:`${event.id}:bullets:${timeMs}`,kind:'native-coffin-bullet-update',
          instanceId:event.instanceId,timeMs,sourceSequencePath:[Math.floor(timeMs/policy.updateClock.stepMs),5,entry.order,0,Number.MAX_SAFE_INTEGER]});
      };
      entry.bulletTicks=new Set();
      entry.consumeBullets=()=>{
        const delta=entry.bulletRuntime?.drain(),feedback=entry.bulletRuntime?.drainFeedback();
        if(feedback){nativeCoffinFreezeRequests.push(...feedback.freezeRequests);journal.push(...feedback.journal);}
        if(!delta)return;
        const bullets=delta.result;
        if(bullets.ownEvents.length)throw new Error('CoffinItem projectile Own receiver requires integration');
        nativeCoffinPrograms.events.push(...bullets.events);
        for(const [key,rows]of Object.entries(bullets))if(key!=='events'&&Array.isArray(entry.bulletAggregate[key]))entry.bulletAggregate[key].push(...rows);
        entry.bulletAggregate.spawns.push(...delta.rootSpawns);
      };
      if(event.source&&bulletBinding){
        entry.bulletAggregate={...compileCnBulletInjectionRuns([],scenario.enemy.id),shooters:[]};
        nativeCoffinBulletRuns.push(entry.bulletAggregate);
        entry.bulletRuntime=createCnSharedBulletRuntime({scenario,binding:bulletBinding,freezeWorld:entry.feedbackClock.world,
          freezeConfig:entry.feedbackClock.config,
          readOwnerState:entityId=>({exists:entityId===event.instanceId&&!entry.released,valid:!entry.released,active:!entry.released,
            entityType:'Item',ownerEntityId:event.actorId}),
          readFreezeReference:()=>({policy:'source-direct-behavior-owner-control-reference',ownerActorId:event.actorId,
            heroActorIds:scenario.actors.map(actor=>actor.id),playerControlState:binding.playerControlState,
            ...(scenario.actors.length===1?{singleControlledActorId:scenario.actors[0].id}:{}),nonHeroBackground:false}),
          isEmitterAdmitted:(root,timeMs)=>{
            const cast=coffinCastById.get(root.nativeCoffinCastId);return cast?.interruptedAtMs==null||timeMs<cast.interruptedAtMs;
          },
          projectOutput:(row,context)=>{
            const root=context.rootBornRequest??context.emitterRootRequest;
            return {...row,nativeCoffinCastId:root.nativeCoffinCastId,nativeSkillId:root.nativeSkillId,
              summonedItemInstanceId:event.instanceId,independentInstanceId:event.instanceId,
              nativeCoffinProjectileOriginTimeMs:root.requestTimeMs,nativeCoffinProjectileOriginSequencePath:root.sourceSequencePath};
          }});
      }
      entry.emitStoppedSkill=(cast,origin)=>{
        if(!cast||cast.afterSkillDelivered)return;
        cast.afterSkillDelivered=true;
        enqueue({id:`cast-stop:${cast.id}`,kind:'actor-element-event',actorId:event.actorId,actionId:event.actionId,eventEntityId:event.instanceId,
          skillId:cast.skillId,slot:cast.slot,eventType:6,timeMs:origin.timeMs,sourceSequencePath:[...origin.sourceSequencePath,1,1]});
        if(entry.activeCast===cast)entry.activeCast=null;
      };
      const queueSkillElement=(origin,instruction,ref,elementIndex)=>{
        const element=nodes.get(ref.sourceKey),field=element?.data.fields;
        if(!element||field.elementConfigId!==ref.elementId)throw new Error('CoffinItem Own source missing');
        if(instruction.fields.removeElementOnEnd!==false||instruction.fields.useSelfSource!==false)
          throw new Error('CoffinItem Own execution requires its source owner and persistent injection');
        const direct=instruction.fields.directInjectTargetType.rawValue;
        // In the fixed-Boss camp, InjectToOwnElementBehavior resolves Player
        // to MainPlayer and uses the item's owner as attacker/source.
        const coffinPlayer=direct===15&&!elf&&isCnLive35102511Build(scenario.build)&&
          [48014107,48014108].includes(origin.nativeSkillId)&&field.elementConfigId===101014139&&
          element.source.type==='ConfigTBuffElementParams'&&instruction.behaviorType==='ConfigInjectToOwnElementBehaviorData';
        const receivers=coffinPlayer?[requireSourcePlayer(event.actorId).id]:direct===0?[event.instanceId]:direct===1?[binding.playerControlState?
          resolveCnPlayerControlAt(binding.playerControlState,origin.timeMs,origin.sourceSequencePath).actorId:event.actorId]:
          direct===3?scenario.actors.map(actor=>actor.id):null;
        if(!receivers)throw new Error('CoffinItem Own receiver is not implemented');
        for(const [receiverIndex,receiver]of receivers.entries()){
          const randomSample=eventSample(),path=[...origin.sourceSequencePath,elementIndex,receiverIndex];
          if(element.source.type==='ConfigTFxElementParams'&&field.fxElementType?.rawValue===0)continue;
          const kind={ConfigTBuffElementParams:'buff',ConfigTTriggerElementParams:'pending-trigger',ConfigTImmuneElementParams:'timed-specific-filter',
            ConfigTLayerControlElementParams:'layers',ConfigTStackElementParams:'common-mark',ConfigTChangePropertyElementParams:'property'}[element.source.type];
          if(!kind){unhandled.push({id:`${origin.id}:${elementIndex}`,actorId:event.actorId,actionId:event.actionId,timeMs:origin.timeMs,
            sourceKey:ref.sourceKey,type:element.source.type,reason:'native-coffin-own-effect-unimplemented'});continue;}
          const propertyChildSamples=Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>
            (field[name]??[]).map((_,index)=>[`${name}:${index}`,eventSample()])));
          const targets=(field.injectElementDataList??[]).map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`));
          enqueue({id:`${origin.id}:own:${elementIndex}:${receiverIndex}`,kind,actorId:event.actorId,actionId:event.actionId,
            timeMs:origin.timeMs,sourceSequencePath:path,element,sourceKey:ref.sourceKey,randomSample,propertyChildSamples,
            build:scenario.build,formulas:binding.formulas,targets,targetRandomSamples:Object.fromEntries(targets.map((_,index)=>[index,eventSample()])),
            selfEntityId:event.actorId,sourceEntityId:event.actorId,targetEntityId:receiver,selfHeroGrade:event.grade,sourceHeroGrade:event.grade,
            ...(coffinPlayer?{receiverKind:'player',receiverPolicy:'source-coffin-own-player-reference',instructionSourceKey:instruction.sourceKey}:{}),
            nativeExecutorPolicy:'source-coffin-executor-reference',nativeSkillId:origin.nativeSkillId,summonedItemInstanceId:event.instanceId,
            scopeEndMs:scenario.time.durationMs+1,
            nativeCoffinCastId:origin.nativeCoffinCastId,...(kind==='timed-specific-filter'?{dispelOnly:true}:{} )});
        }
      };
      const executeCast=request=>{
        const cast={...request,id:`${event.id}:cast:${nativeCoffinCasts.length}`,kind:'native-coffin-cast-request',
          actorId:event.actorId,actionId:event.actionId,instanceId:event.instanceId,sourceSkillId:event.sourceSkillId,
          sourceSequencePath:[...entry.currentEvent.sourceSequencePath,2],skillLevel:event.skillLevel,executionPending:request.admitted,
          ...(elf?{nativeAgent:'ElfItem',triggerActionId:entry.currentEvent.actionId}:{} )};
        if(elf&&entry.activeCast?.skillId===request.skillId){
          cast.admitted=false;cast.executionPending=false;cast.reason='source-item-same-skill-start-blocked';
          nativeCoffinCasts.push(cast);coffinCastById.set(cast.id,cast);journal.push(cast);return;
        }
        if(request.admitted&&entry.activeCast){const previous=entry.activeCast;previous.interruptedAtMs=request.timeMs;
          previous.interruptionSourceSequencePath=entry.currentEvent.sourceSequencePath;
          entry.closeProgram?.(entry.currentEvent);entry.emitStoppedSkill(previous,entry.currentEvent);}
        nativeCoffinCasts.push(cast);coffinCastById.set(cast.id,cast);journal.push(cast);
        if(!request.admitted)return;
        if(!event.source){unhandled.push({...cast,reason:'native-coffin-skill-program-pending'});return;}
        if(entry.feedbackClock&&entry.feedbackClock.world.snapshot().timeMs<cast.timeMs)entry.feedbackClock.scaleAt(cast.timeMs);
        const run=runCnCoffinSkillProgram({scenario,source:event.source,request:event,cast,rank:entry.order,feedbackClock:entry.feedbackClock,
          entityMotion:entry.motion,incremental:true});
        entry.activeCast=cast;
        entry.programSession={run,cast,born:cast.timeMs};
        consumeRun(run.drain(),cast);
        if(!elf&&entry.programSession?.cast===cast)scheduleProgram(cast,cast.timeMs+policy.updateClock.stepMs);
      };
      const scheduleProgram=(cast,timeMs)=>{
        if(timeMs>scenario.time.durationMs)return;
        enqueue({id:`${cast.id}:program:${timeMs}`,kind:'native-coffin-program-update',instanceId:event.instanceId,castId:cast.id,timeMs,
          sourceSequencePath:[Math.floor(timeMs/policy.updateClock.stepMs),5,entry.order,0]});
      };
      entry.scheduleProgram=scheduleProgram;
      const consumeRun=(run,cast)=>{
        nativeCoffinFreezeRequests.push(...run.freezeRequests.map(row=>({...row,actorId:event.actorId,actionId:event.actionId,
          instanceId:event.instanceId,nativeCoffinCastId:cast.id})));
        const bind=row=>({...row,nativeCoffinCastId:cast.id,nativeSkillId:cast.skillId,
          summonedItemInstanceId:event.instanceId,independentInstanceId:event.instanceId});
        if(elf)journal.push(...run.journal.filter(row=>row.kind?.startsWith('summoned-motion-')||row.kind?.startsWith('summoned-rotation-')||
          row.kind==='native-item-model-visibility').map(row=>({...bind(row),actorId:event.actorId,actionId:event.actionId,instanceId:event.instanceId})));
        const targetEvents=[];
        for(const hit of run.events){
          if(!elf){targetEvents.push(hit);continue;}
          const remaining=[];
          for(const [elementIndex,ref]of hit.targetElements.entries()){
            const element=nodes.get(ref.sourceKey);
            if(!elf||!hit.targetAdmitted||!supportsCnTargetCommonMarkCheck(element,binding.formulas,nodes)){remaining.push(ref);continue;}
            enqueue({...bind(hit),id:`${hit.id}:item-pack:${elementIndex}`,kind:'consume-pack',element,sourceKey:ref.sourceKey,
              targetAdmitted:true,receiverPolicy:'source-item-executed-targets-reference',canConsume:false,
              sourceSequencePath:[...hit.sourceSequencePath,elementIndex],controlId:run.program.controlId,
              selfEntityId:event.instanceId,sourceEntityId:event.actorId,targetEntityId:scenario.enemy.id,
              sharedInventoryActorId:event.actorId,randomSample:eventSample(),selfHeroGrade:0,sourceHeroGrade:event.grade});
          }
          if(remaining.length||hit.targetElements.length===0)targetEvents.push({...hit,targetElements:remaining});
        }
        nativeCoffinPrograms.events.push(...targetEvents.map(bind));nativeCoffinPrograms.spawns.push(...run.spawns.map(bind));
        nativeCoffinPrograms.receipts.push(...run.receipts.map(bind));nativeCoffinPrograms.unhandled.push(...run.unhandled.map(bind));
        for(const own of run.own){const origin=bind({...own,id:own.id??`${cast.id}:instruction:${own.ordinal}`});
          for(const [index,ref]of own.instruction.ownElements.entries())queueSkillElement(origin,own.instruction,ref,index);}
        let projectilePending=run.spawns.length>0,projectileUnknown=projectilePending;
        if(run.spawns.length&&entry.bulletRuntime){
          for(const request of run.spawns)entry.bulletRuntime.addEmitter(bind(request),event.instanceId);
          entry.consumeBullets();entry.scheduleBullets(entry.currentEvent.timeMs+policy.updateClock.stepMs);
          cast.hasIncrementalProjectiles=true;projectilePending=true;projectileUnknown=false;
        }
        cast.programCompleted=run.clocks[0].finalFrame===run.frameCount-1;
        cast.programStoppedAtMs=cast.programCompleted?run.clocks[0].journal.at(-1)?.timeMs??run.clocks[0].timeMs??cast.timeMs:null;
        if(cast.programCompleted){
          if(!cast.completionDrained&&entry.programSession){
            cast.completionDrained=true;
            const active=entry.programSession;active.run.session.finish();consumeRun(active.run.drain(),cast);
          }
          const stopped=elf?entry.currentEvent:{...entry.currentEvent,sourceSequencePath:[Math.floor(cast.programStoppedAtMs/policy.updateClock.stepMs),5,entry.order,0,Number.MAX_SAFE_INTEGER,0]};
          entry.emitStoppedSkill(cast,stopped);entry.programSession=null;
          if(cast.deathSkill&&!cast.releaseQueued){cast.releaseQueued=true;
            enqueue({id:`${cast.id}:release`,kind:'native-coffin-release',instanceId:event.instanceId,
              timeMs:cast.programStoppedAtMs,sourceSequencePath:[Math.floor(cast.programStoppedAtMs/policy.updateClock.stepMs),5,entry.order,0,Number.MAX_SAFE_INTEGER,1]});}
        }
        cast.mechanicPending=cast.mechanicPending===true||projectileUnknown||run.unhandled.length>0;
        const observedAtMs=run.clocks[0].journal.at(-1)?.timeMs??run.clocks[0].timeMs??cast.timeMs;
        cast.observationIncomplete=!elf&&cast.interruptedAtMs==null&&observedAtMs>=scenario.time.durationMs&&
          (!cast.programCompleted||projectilePending&&!projectileUnknown);
        cast.executionPending=cast.mechanicPending||cast.observationIncomplete;
        if(cast.executionPending&&!cast.pendingRecorded){cast.pendingRecorded=true;unhandled.push({...cast,reason:cast.mechanicPending?
          run.spawns.length?'native-coffin-projectiles-pending':'native-coffin-skill-program-pending':'native-coffin-program-observation-incomplete'});}
      };
      entry.closeProgram=origin=>{
        const active=entry.programSession;if(!active)return;
        active.run.session.finish({interruptSample:{timeMs:origin.timeMs,battleTimeSeconds:origin.timeMs/1000,
          sourceSequencePath:origin.sourceSequencePath}});
        consumeRun(active.run.drain(),active.cast);entry.programSession=null;
      };
      entry.advanceProgram=origin=>{
        const active=entry.programSession;if(!active||active.born>=origin.timeMs)return;
        const tick={timeMs:origin.timeMs,battleTimeSeconds:origin.timeMs/1000,deltaSeconds:.02,globalScale:1,
          globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:1,
          executionAllowed:true,sourceSequencePath:origin.sourceSequencePath};
        consumeRun(active.run.advance(tick,entry.feedbackClock.phase(tick)),active.cast);
      };
      entry.cast=executeCast;
      const inject=({elementId,target,timeMs,reason})=>{
        const key=event.lifecycleElementSources[String(elementId)],element=nodes.get(key);
        if(!element||element.data.fields.elementConfigId!==elementId)throw new Error('CoffinItem lifecycle source missing');
        const receiver=target==='owner'?event.actorId:event.instanceId,origin=entry.currentEvent;
        const kind={ConfigTBuffElementParams:'buff',ConfigTTriggerElementParams:'pending-trigger',ConfigTImmuneElementParams:'timed-specific-filter'}[element.source.type];
        if(!kind)throw new Error('CoffinItem lifecycle effect type unsupported');
        const randomSample=eventSample?.();
        const propertyChildSamples=Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>
          (element.data.fields[name]??[]).map((_,index)=>[`${name}:${index}`,eventSample?.()])));
        const ownedLevelParameters=isCnLive35102511Build(scenario.build)&&binding.ownSpRecovery&&event.sourceSkillId!=null
          ? actionElementLevels({actorId:event.actorId,actionId:event.actionId,nativeSkillId:event.sourceSkillId}):undefined;
        enqueue({id:`${origin.id}:coffin:${elementId}`,kind,actorId:event.actorId,actionId:event.actionId,timeMs,
          sourceSequencePath:[...origin.sourceSequencePath,1],element,sourceKey:key,randomSample,propertyChildSamples,
          selfEntityId:event.instanceId,sourceEntityId:event.actorId,targetEntityId:receiver,selfHeroGrade:0,sourceHeroGrade:event.grade,
          nativeExecutorPolicy:'source-coffin-executor-reference',nativeSkillId:event.sourceSkillId,summonedItemInstanceId:event.instanceId,
          ...(ownedLevelParameters?{ownedLevelParameters}:{}),
          scopeEndMs:scenario.time.durationMs+1,
          ...(element.source.type==='ConfigTImmuneElementParams'?{dispelOnly:true}:{}),reason});
      };
      entry.agent=elf?createCnElfItemAgent({item:event.item,profile:event.source.nativeElf,bornTimeMs:event.timeMs,
        inBattle:true,animatorAvailable:true,
        readOwnerSlot:timeMs=>{
          const action=scenario.actions.filter(action=>action.actorId===event.actorId&&action.startMs<=timeMs&&
            timeMs<(binding.mainSkillLifecycles?.find(life=>life.actionId===action.id)?.stoppedAtMs??action.endMs)).at(-1);
          return action?resolveCnNativeActionSlot(action):-1;
        },readTarget:()=>scenario.enemy.id,cast:executeCast,
        teleport:sample=>journal.push({...entry.motion.resetFollowPoint({...sample,sourceSequencePath:entry.currentEvent.sourceSequencePath}),actorId:event.actorId}),
        follow:sample=>{const row=entry.motion.followTick({...sample,sourceSequencePath:entry.currentEvent.sourceSequencePath},sample.deltaSeconds);
          if(row)journal.push({...row,actorId:event.actorId});}}):createCnCoffinItemAgent({item:event.item,grade:event.grade,bornTimeMs:event.timeMs,resourceReadyAtMs:event.resourceReadyAtMs,
        readOwnerLayer:(elementId,timeMs)=>resolveProperty({actorId:event.actorId,timeMs,
          sourceSequencePath:entry.currentEvent.sourceSequencePath,parameters:[0,elementId],
          item:{elementType:1,targetType:1,typeInt:-1,customInt:-1,prefix:1,isFilter:0}}),
        // FindTarget falls back to the owner's lock target. The existing
        // stationary/default-hit scene declares that single Boss target.
        findTarget:()=>true,inject,cast:executeCast});
      coffinAgents.set(event.instanceId,entry);entry.agent.start();
      for(let timeMs=event.timeMs+policy.updateClock.stepMs;timeMs<event.destroyedAtMs&&timeMs<=scenario.time.durationMs;timeMs+=policy.updateClock.stepMs)
        enqueue({id:`${event.id}:tick:${timeMs}`,kind:'native-coffin-update',instanceId:event.instanceId,timeMs,
          sourceSequencePath:[Math.floor(timeMs/policy.updateClock.stepMs),5,entry.order,1]});
      if(event.destroyedAtMs<=scenario.time.durationMs)enqueue({id:`${event.id}:die`,kind:'native-coffin-die',instanceId:event.instanceId,
        timeMs:event.destroyedAtMs,sourceSequencePath:event.destructionSourceSequencePath??[Math.floor(event.destroyedAtMs/policy.updateClock.stepMs),4,0],
        reason:event.destructionReason});
      journal.push({id:event.id,kind:'native-coffin-born',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,instanceId:event.instanceId,grade:event.grade,resourceCallbackObserved:false,geometryObserved:false});
      continue;
    }
    if(event.kind==='native-coffin-bullet-update'){
      const entry=coffinAgents.get(event.instanceId);if(!entry?.bulletRuntime)continue;
      entry.bulletTicks.delete(event.timeMs);entry.currentEvent=event;
      const tick={timeMs:event.timeMs,battleTimeSeconds:event.timeMs/1000,deltaSeconds:.02,globalScale:1,
        globalDeltaSeconds:.02,localDeltaSeconds:.02,fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:1};
      const phase=entry.feedbackClock.phase(tick);entry.bulletRuntime.advance(tick,phase);entry.consumeBullets();
      const active=entry.bulletRuntime.snapshot();
      if(active.activeBulletCount||active.activeEmitterCount)entry.scheduleBullets(event.timeMs+policy.updateClock.stepMs);
      continue;
    }
    if(event.kind==='native-coffin-program-update'){
      const entry=coffinAgents.get(event.instanceId);
      if(!entry||entry.released||entry.programSession?.cast.id!==event.castId)continue;
      entry.currentEvent=event;entry.advanceProgram(event);
      if(entry.programSession)entry.scheduleProgram(entry.programSession.cast,event.timeMs+policy.updateClock.stepMs);
      continue;
    }
    if(event.kind==='native-coffin-skill-stop'){
      const entry=coffinAgents.get(event.instanceId),cast=coffinCastById.get(event.castId);
      if(cast.interruptedAtMs==null||event.timeMs<=cast.interruptedAtMs)entry.emitStoppedSkill(cast,event);
      continue;
    }
    if(event.kind==='native-coffin-release'){
      const entry=coffinAgents.get(event.instanceId);entry.released=true;
      entry.releasedAtMs=event.timeMs;entry.releaseSourceSequencePath=[...event.sourceSequencePath];
      clearFriendlyEntityRoots(entry,event,'item');
      for(const listener of actorSourceListeners.values())if(listener.origin.summonedItemInstanceId===event.instanceId){
        listener.endMs=event.timeMs;
        listener.endSourceSequencePath=event.sourceSequencePath;
        enqueue({id:`${event.id}:listener:${listener.command.id}`,kind:'source-listener-finished',actorId:entry.request.actorId,
          actionId:entry.request.actionId,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,0,listener.order],listener});
      }
      continue;
    }
    if(event.kind==='native-coffin-update'||event.kind==='native-coffin-die'){
      const entry=coffinAgents.get(event.instanceId);entry.currentEvent=event;
      if(event.kind==='native-coffin-die'){
        entry.agent.startDie(event.timeMs);
        if(entry.request.nativeAgent==='ElfItem'){
          if(entry.activeCast){entry.activeCast.interruptedAtMs=event.timeMs;
            entry.activeCast.interruptionSourceSequencePath=event.sourceSequencePath;entry.closeProgram(event);entry.emitStoppedSkill(entry.activeCast,event);}
          entry.released=true;
        }
        const skillId=event.reason==='source-capacity'?entry.request.capacitySkillId:entry.request.timeoutSkillId;
        if(skillId)entry.cast({slot:null,skillId,timeMs:event.timeMs,admitted:true,reason:event.reason,deathSkill:true});
      }else{
        if(entry.request.nativeAgent==='ElfItem')entry.advanceProgram(event);
        entry.agent.update(event.timeMs,entry.feedbackClock?Math.fround(.02*entry.feedbackClock.scaleAt(event.timeMs)):undefined);
      }
      continue;
    }
    if(event.kind==='source-hero-field-exit'){
      // SourceExit on an owned loadout Buff marks the real parent free. Use
      // the existing receiving-Hero update/expiry path to dispose its children.
      if(nativeOwnedLoadouts.length)for(const effect of resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:event.actorId,
        calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath})){
        const identity=effect.sourceIdentity,element=nodes.get(`${identity?.asset}|${identity?.localId}`);
        if(identity?.nativeLoadoutPolicy!=='source-self-owned-buff-before-skill-reference'||
            element?.source.type!=='ConfigTBuffElementParams'||!(element.data.fields.clearType.rawValue&8)||effect.sourceActorId!==event.actorId)continue;
        const key=`${effect.targetId}|${effect.effectId}`;
        const applicationId=expiryApplications.get(key),command=commands.findLast(c=>c.id===applicationId);
        if(!command)continue;
        const clock=policy.updateClock,actorIndex=scenario.actors.findIndex(actor=>actor.id===effect.targetId);
        let tick=Math.ceil(event.timeMs/clock.stepMs);
        if(tick*clock.stepMs===event.timeMs&&compareSourceSequencePaths(event.sourceSequencePath,[tick,4,actorIndex,1])>=0)tick++;
        enqueue({kind:'native-expiry',id:`${event.id}:source-buff:${applicationId}`,key,expectedApplicationId:applicationId,
          actorId:effect.sourceActorId,actionId:effect.sourceActionId,timeMs:tick*clock.stepMs,
          sourceSequencePath:[tick,4,actorIndex,1,expiryOrdinal++],command,elementId:element.data.fields.elementConfigId,
          lifetime:identity.elementLifetime,clearTrigger:'source-hero-field-exit',clearSourceActorId:event.actorId,switchRequestId:event.requestId});
      }
      inFieldActors.delete(event.actorId);
      for(const area of actorAreas.values())if(area.origin.actorId===event.actorId&&!area.origin.nativePetInstanceId){area.agent.clear(event);flushArea(area,event);}
      const active=resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:event.actorId,calculatorOnly:true,
        settlingSourceSequencePath:event.sourceSequencePath});
      for(const [index,effect]of active.entries()){
        const identity=effect.sourceIdentity??{},element=nodes.get(`${identity.targetAsset??identity.asset}|${identity.targetLocalId??identity.localId}`);
        const inherited=element?.source.type==='ConfigTBuffElementParams'&&[1,2].includes(identity.nativeBuffInheritType??element.data.fields.inheritType?.rawValue);
        if(element?.source.type!=='ConfigTBuffElementParams'||!inherited&&!(element.data.fields.clearType?.rawValue&16))continue;
        const path=[...event.sourceSequencePath,index],key=`${event.actorId}|${effect.effectId}`;
        const original=sourceInheritApplications.get(key)?.event;
        const command={id:`${event.id}:clear:${index}`,effectId:effect.effectId,effectName:effect.effectName,operation:'remove',
          timeMs:event.timeMs,sourceSequencePath:path,targetKind:'actor',targetId:event.actorId,sourceActorId:original?.actorId??event.actorId,
          sourceActionId:original?.actionId??event.actionId,stackMode:'replace',stackDelta:0,modifiers:[],sourceStatus:'verified-battle-effect-generated',
          generatedVerified:true,appliedToCalculators:true,sourceIdentity:{...identity,sourceSequencePath:path,
            clearType:element.data.fields.clearType?.rawValue??0,clearTrigger:inherited?'inherited-source-owner-exit':'executor-exit-battle-field',switchRequestId:event.requestId,
            clearPolicy:'source-hero-exit-before-independent-reference',sameFrameVisibility:'strict-source-sequence'}};
        commands.push(command);layerCommands.push(command);timeline=null;expiryApplications.delete(key);
        const ownedCount=ownedChildren.get(key)?.size??0;
        clearOwned(key,{...event,sourceSequencePath:path});
        if(!inherited)enqueue({...event,id:`${command.id}:after-lost`,kind:'actor-element-event',eventType:12,elementId:element.data.fields.elementConfigId,
          eventTargetActorId:effect.sourceActorId,
          sourceSequencePath:[...path,1]});
        journal.push({id:command.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:path,
          kind:inherited?'native-inherited-owner-exit-clear':'native-executor-exit-buff-clear',targetEntityId:event.actorId,elementId:element.data.fields.elementConfigId,effectName:effect.effectName,count:ownedCount,applied:true,
          sourcePolicy:command.sourceIdentity.clearPolicy,switchRequestId:event.requestId});
      }
      // BaseElement's source-exit callback marks the child free. The receiving
      // Hero's native element update removes it; clearing the old inherited
      // parent above must not leave its copied child on another Hero.
      for(const [key,applicationId]of expiryApplications){
        const child=commands.findLast(command=>command.id===applicationId);
        const identity=child.sourceIdentity;
        if(identity?.clearPolicy!=='owned-source-field-exit-reference'||identity.clearSourceActorId!==event.actorId)continue;
        if(expiryApplications.get(key)!==child.id)continue;
        const clock=policy.updateClock,actorIndex=scenario.actors.findIndex(actor=>actor.id===child.targetId);
        let tick=Math.ceil(event.timeMs/clock.stepMs);
        if(tick*clock.stepMs===event.timeMs&&compareSourceSequencePaths(event.sourceSequencePath,[tick,4,actorIndex,1])>=0)tick++;
        const timeMs=tick*clock.stepMs;if(timeMs>scenario.time.durationMs)continue;
        const element=nodes.get(`${identity.targetAsset}|${identity.targetLocalId}`);
        enqueue({kind:'native-expiry',id:`${event.id}:source-property:${child.id}`,key,expectedApplicationId:child.id,
          actorId:child.sourceActorId,actionId:child.sourceActionId,timeMs,elementId:element.data.fields.elementConfigId,
          sourceSequencePath:[tick,4,actorIndex,1,expiryOrdinal++],command:child,lifetime:identity.elementLifetime,
          clearTrigger:'source-hero-field-exit',clearSourceActorId:event.actorId,switchRequestId:event.requestId});
      }
      const exitingPet=petsByOwner.get(event.actorId);
      if(exitingPet){
        const petActive=resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:exitingPet.id,
          calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath});
        for(const [petEffIndex,effect]of petActive.entries()){
          const identity=effect.sourceIdentity??{},element=nodes.get(`${identity.targetAsset??identity.asset}|${identity.targetLocalId??identity.localId}`);
          const clearRaw=element?.data?.fields?.clearType?.rawValue??0;
          if(element?.source?.type!=='ConfigTChangePropertyElementParams'||!(clearRaw&8))continue;
          const path=[...event.sourceSequencePath,1000,petEffIndex],key=`${exitingPet.id}|${effect.effectId}`;
          const removeCmd={id:`${event.id}:pet-exit-clear:${petEffIndex}`,effectId:effect.effectId,effectName:effect.effectName,
            operation:'remove',timeMs:event.timeMs,sourceSequencePath:path,targetKind:'actor',targetId:exitingPet.id,
            sourceActorId:effect.sourceActorId??event.actorId,sourceActionId:effect.sourceActionId??event.actionId,
            stackMode:'replace',stackDelta:0,modifiers:[],sourceStatus:'verified-battle-effect-generated',generatedVerified:true,
            appliedToCalculators:true,sourceIdentity:{...identity,sourceSequencePath:path,clearType:clearRaw,
              clearTrigger:'source-pet-exit-battle-field',switchRequestId:event.requestId,
              clearPolicy:CN_PET_BATTLE_CLEAR_POLICY,sameFrameVisibility:'strict-source-sequence'}};
          commands.push(removeCmd);layerCommands.push(removeCmd);timeline=null;expiryApplications.delete(key);
          journal.push({id:removeCmd.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:path,
            kind:'native-pet-exit-property-clear',targetEntityId:exitingPet.id,nativePetInstanceId:exitingPet.id,
            elementId:element.data.fields.elementConfigId,effectName:effect.effectName,clearType:clearRaw,applied:true,
            switchRequestId:event.requestId});
        }
      }
      continue;
    }
    if(event.kind==='source-player-control-change'){
      for(const entry of [...activePassivePlayers.values()]){
        if(!isCnLive35102511Build(scenario.build)||!entry.cast.keepRunningAfterStart)
          closePassive(entry,event,'source-empty-validity-control-change');
      }
      const target=resolveCnPlayerControlAt(binding.playerControlState,event.timeMs,event.sourceSequencePath)?.actorId;
      if(target!==event.actorId)throw new Error('SourcePlayer盾转移与主控窗口不一致');
      inFieldActors.add(target);
      for(const current of playerShieldInstances.values()){
        if(!current.active||!current.physical||current.targetActorId===target)continue;
        const oldActorId=current.targetActorId,oldShieldId=current.physicalId;
        const ordinal=++shieldOrdinal,newId=`${current.instanceId}:switch:${event.requestId}`;
        shieldEvents.push({id:`${event.id}:remove:${oldShieldId}`,operation:'remove',targetKind:'actor',targetId:oldActorId,
          timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,ordinal,0],shieldId:oldShieldId});
        const shield={...current.shield,id:newId,nativeOrder:{...current.shield.nativeOrder,
          endTimeQ16:qFromFloat(Math.fround(Math.fround(event.timeMs/1000)+current.nativeTotal)).toString(),instanceId:ordinal}};
        shieldEvents.push({id:`${event.id}:grant:${newId}`,operation:'grant',targetKind:'actor',targetId:target,
          timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,ordinal,2],combineMode:'cover',shield});
        current.physicalId=newId;current.targetActorId=target;current.shield=shield;
        enqueue({...current.sourceEvent,id:`${event.id}:got-shield:${ordinal}`,kind:'actor-element-event',actorId:target,
          selfEntityId:target,targetEntityId:target,elementSourceActorId:current.sourceEvent.actorId,sourceEntityId:current.sourceEvent.actorId,
          elementId:current.sourceEvent.element.data.fields.elementConfigId,eventType:40,
          acquisitionDelivery:'shared-shield-transfer',shieldInstanceId:newId,switchRequestId:event.requestId,
          timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,ordinal,1]});
        journal.push({id:`${event.id}:${ordinal}`,kind:'native-source-player-shield-transfer',playerId:sourcePlayer.id,
          actorId:current.sourceEvent.actorId,fromActorId:oldActorId,targetActorId:target,amount:shield.remaining,
          timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,oldShieldId,newShieldId:newId,
          ...(shield.sourceIdentity.nativeCombineType===4?{nativeCombineType:4}:{}),
          elementId:current.sourceEvent.element.data.fields.elementConfigId});
      }
      if(event.sourceActorId&&event.sourceActorId!==target){
        const active=resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:event.sourceActorId,calculatorOnly:true,
          settlingSourceSequencePath:event.sourceSequencePath});
        for(const [index,effect]of active.entries()){
          const previous=sourceInheritApplications.get(`${event.sourceActorId}|${effect.effectId}`);
          if(!previous)continue;
          const original=previous.event,element=original.element,fields=element.data.fields;
          const selfInheritance=fields.inheritType.rawValue===1;
          const inheritedActorId=selfInheritance?target:original.actorId;
          const sharedSelfInheritance=selfInheritance&&original.teamBuff?.copiedToHero?{
            fromActorId:event.sourceActorId,previousTeamBuffId:original.teamBuff.id,switchRequestId:event.requestId}:null;
          let ownedLevelParameters=original.ownedLevelParameters;
          if(selfInheritance){
            const skillId=original.nativeSkillId??scenario.actions.find(action=>action.id===original.actionId)?.skillId;
            // Grade initialization has no active skill. Native InitSkillLevelValue
            // starts at one and skips GetSkill when skillId is zero.
            const definitions=skillId===0?[{id:0,parentSkill:0}]:binding.ownSpRecovery?.skillDefinitions?.filter(row=>row.id===skillId);
            if(!Array.isArray(binding.ownSpRecovery?.parameterRows)||definitions?.length!==1)
              throw new Error('Self继承需要原技能参数表与新Source的拥有技能映射');
            ownedLevelParameters={action:{skillId},rows:binding.ownSpRecovery.parameterRows,skillDefinition:definitions[0],
              owned:scenario.actors.find(actor=>actor.id===target).nativeOwnedSkills};
          }
          const propertyChildSamples=Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>
            (fields[name]??[]).map((_,childIndex)=>[`${name}:${childIndex}`,eventSample()])));
          enqueue({...original,id:`${event.id}:inherit-source:${index}`,kind:'buff',timeMs:event.timeMs,targetEntityId:target,
            // CopyTo retains base parameters; Execute reparses only the children.
            element:nodes.get(`${element.source.assetPath}|${element.source.localId}`),copiedParentParameters:true,
            // FreshInheritElement uses CopyTo, not CopyAllDataTo. Use a fresh
            // clone's routing identity in the fixed-scene reference.
            ...(sharedSelfInheritance?{teamBuff:undefined,sharedSelfInheritance}:{}),
            actorId:inheritedActorId,executorEntityId:target,
            selfEntityId:selfInheritance?target:original.selfEntityId??original.actorId,
            sourceEntityId:selfInheritance?target:original.sourceEntityId??original.actorId,
            creatorEntityId:selfInheritance?target:original.creatorEntityId??original.actorId,
            selfHeroGrade:selfInheritance?binding.gradeByActor?.[target]:original.selfHeroGrade,
            sourceHeroGrade:selfInheritance?binding.gradeByActor?.[target]:original.sourceHeroGrade,
            controlSourceSequencePath:event.controlSourceSequencePath??event.sourceSequencePath,ownedLevelParameters,
            sourceSequencePath:[...event.sourceSequencePath,Number.MAX_SAFE_INTEGER,index],randomSample:eventSample(),propertyChildSamples,
            inheritedLifetime:previous.lifetime,layerCount:effect.stacks??1});
          if(!sharedSelfInheritance)journal.push({id:`${event.id}:inherit-record:${index}`,kind:'native-source-element-inherited',actorId:original.actorId,
            targetEntityId:target,fromActorId:event.sourceActorId,actionId:original.actionId,timeMs:event.timeMs,
            sourceSequencePath:event.sourceSequencePath,elementId:fields.elementConfigId,effectName:fields.elementNameVS?.value,inheritType:fields.inheritType.rawValue,
            expiresAtMs:previous.lifetime.expiresAtMs??null,
            attackerEntityId:inheritedActorId,executorEntityId:target,sourceEntityId:selfInheritance?target:original.sourceEntityId??original.actorId,
            policy:selfInheritance?'self-attacker-rebound-copy-before-old-owner-field-exit':'source-attacker-preserved-copy-before-old-owner-field-exit'});
        }
      }
      continue;
    }
    if(event.ownedLevelParameters&&event.element&&!event.copiedParentParameters){
      const {element,...levelBinding}=bindCnOwnedElementLevelParameters({element:event.element,...event.ownedLevelParameters});
      event={...event,element,levelBinding};
    }
    if(['timed-specific-filter','timed-tag-filter','timed-type-filter'].includes(event.kind)){
      const field=event.element.data.fields,params=field.formulaParams?.fields,receiver=event.targetEntityId??event.actorId;
      const tagImmunity=event.tagImmunity;
      const elementTypes=event.kind==='timed-type-filter'?new Set(field.immuneElementTypes):null;
      const allLayers=field.immuneLayerType?.rawValue===1;
      const petDirect=event.nativePetDirectImmunity===true&&petInstances.has(receiver)&&petRuntime.casts.has(event.nativePetCastId);
      const dispelOnly=event.dispelOnly===true&&field.immuneType?.rawValue===1&&(allLayers||petDirect);
      const directAllyDispel=event.nativeExecutorPolicy==='source-direct-own-ally-dispel-reference'&&receiver===event.actorId;
      const sameTeamDispel=dispelOnly&&field.immuneCampType?.rawValue===1&&(directAllyDispel||event.nativeExecutorPolicy==='source-coffin-executor-reference')&&
        scenario.actors.some(actor=>actor.id===event.actorId)&&scenario.actors.some(actor=>actor.id===receiver);
      const invalidSpecific=!tagImmunity&&!elementTypes&&((!dispelOnly&&field.immuneType?.rawValue!==2)||field.elementImmuneType?.rawValue!==1||
        (!dispelOnly&&![0,1].includes(field.immuneLayerType?.rawValue)));
      if(invalidSpecific||
          field.immuneCampType?.rawValue!==0&&!sameTeamDispel||field.executeTargetType?.rawValue!==0||field.snapshot!==false||
          !Number.isSafeInteger(field.destroySelf)||field.destroySelf===0||field.destroySelf< -1||!params||
          !Array.isArray(field.elementDataList)||field.elementDataList.some(ref=>ref.null)||
          !scenario.actors.some(actor=>actor.id===receiver)&&!petDirect&&!(tagImmunity&&petInstances.has(receiver)))
        throw new Error('有限指定元素免疫需要当前来源的单层驱散与明确接收者');
      let targets;
      if(elementTypes){
        const set=new Set();
        for(const et of elementTypes)for(const el of (immunityByElementType.get(et)??[]))set.add(el);
        targets=[...set];
      }else if(tagImmunity){
        if(tagImmunity.dispelExisting){
          const set=new Set();
          for(const tag of tagImmunity.tags)for(const el of (immunityByTag.get(tag)??[]))set.add(el);
          targets=[...set];
        }else targets=[];
      }else{
        targets=field.elementDataList.map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`));
      }
      if(targets.some(target=>!target))throw new Error('有限免疫缺少实际元素目录');
      const ids=new Set(targets.map(target=>target.data.fields.elementConfigId));
      const lifetime=evaluate(event,params.function_2,params.formulaParamValues);
      const liveFractionalImmunity=isCnLive35102511Build(scenario.build)&&field.elementConfigId===104001246&&
        params.function_2===3;
      const life=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:lifetime.value,clock:policy.updateClock,
        nativeFractionalMilliseconds:liveFractionalImmunity});
      const pending=unknown.filter(entry=>(entry.targetEntityId??entry.actorId)===receiver&&before(entry,event.timeMs,event.sourceSequencePath)&&
          [...entry.elementIds].some(id=>ids.has(id)));
      if(pending.length)throw new Error(`有限免疫依赖未接入的指定元素层：${pending.map(entry=>`${entry.id}:${[...entry.elementIds].filter(id=>ids.has(id)).join(',')}`).join(';')}`);
      const active=targets.length?resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:receiver,calculatorOnly:true,
        settlingSourceSequencePath:event.sourceSequencePath}):[],existing=[];
      const sourceElement=effect=>{
        const identity=effect.sourceIdentity??{};
        return nodes.get(`${identity.targetAsset??identity.asset}|${identity.targetLocalId??identity.localId}`);
      };
      // DispelExistElements finds the first live instance for EACH authored ID.
      // The tag path scans every live instance instead.
      if(tagImmunity||elementTypes)existing.push(...active.filter(effect=>matchesTimedImmunity(sourceElement(effect),ids,tagImmunity,elementTypes)));
      else for(const target of targets){
        if(!matchesTimedImmunity(target,ids,null))continue;
        const first=active.find(effect=>sourceElement(effect)===target);
        if(first&&!existing.includes(first)&&(!directAllyDispel||scenario.actors.some(actor=>actor.id===first.sourceActorId)))existing.push(first);
      }
      const indexTargets=targets.filter(target=>target.source.type==='ConfigTSwitchSkillIndexElementParams');
      const indexState=indexTargets.length?compileCnSkillIndexState({scenario,
        events:[...(bound.skillIndexEvents??[]),...skillIndexEvents],actionExecutionPlan,playerSwitchExits:binding.playerSwitchExits,timers:policy.updateClock}):null;
      const existingIndices=indexTargets.filter(target=>{
        const key=`${target.source.assetPath}|${target.source.localId}`;
        const last=indexState.changes.filter(change=>change.actorId===receiver&&change.sourceKey===key&&
          (change.timeMs<event.timeMs||change.timeMs===event.timeMs&&compareSourceSequencePaths(change.sourceSequencePath,event.sourceSequencePath)<0)).at(-1);
        return last?.operation==='apply';
      });
      const maximum=Math.max(0,...existing.map(effect=>effect.stacks??1),...existingIndices.map(()=>1)),count=field.destroySelf;
      const removed=allLayers?maximum:count>0?Math.min(count,maximum):maximum;
      for(const [index,effect]of existing.entries())if(removed>0){
        const after=Math.max(0,(effect.stacks??1)-removed),path=[...event.sourceSequencePath,0,index];
        const command={id:`${event.id}:dispel:${index}`,effectId:effect.effectId,operation:after>0?'apply':'remove',
          timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,targetKind:'actor',targetId:receiver,
          sourceActorId:event.actorId,sourceActionId:event.actionId,sourceSequencePath:path,stackMode:'replace',stackDelta:after||1,
          maxStacks:effect.maxStacks??1,modifiers:effect.modifiers??[],sourceStatus:'verified-battle-effect-generated',
          generatedVerified:true,appliedToCalculators:true,sourceIdentity:{...effect.sourceIdentity,
            dispelAsset:event.element.source.assetPath,sourceSequencePath:path,sameFrameVisibility:'strict-source-sequence'}};
        commands.push(command);layerCommands.push(command);timeline=null;
        if(after===0){
          const key=`${receiver}|${effect.effectId}`;
          clearOwned(key,{...event,actorId:receiver,sourceSequencePath:path});
          expiryApplications.delete(key);
        }
        if(after===0&&dispelOnly){
          const identity=effect.sourceIdentity,removed=nodes.get(`${identity.targetAsset??identity.asset}|${identity.targetLocalId??identity.localId}`);
          enqueue({...event,id:`${event.id}:after-lost:${index}`,kind:'actor-element-event',actorId:receiver,
            timeMs:event.timeMs,eventType:12,elementId:removed.data.fields.elementConfigId,eventTargetActorId:effect.sourceActorId,sourceSequencePath:[...path,1]});
        }
      }
      if(removed>0)for(const [index,element]of existingIndices.entries())skillIndexEvents.push({
        id:`${event.id}:index-dispel:${index}`,build:scenario.build,operation:'remove-source',actorId:receiver,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,0,existing.length+index],element});
      const registrationConsumesCount=allLayers&&(!tagImmunity||tagImmunity.dispelExisting);
      const remaining=registrationConsumesCount?count-1:count>0?count-removed:count;
      if(petDirect&&!dispelOnly)for(const filter of timedElementFilters){
        if(filter.receiver===receiver&&filter.sourceKey===event.sourceKey)filter.remaining=0;
      }
      let controllerKey,applicationId;
      if(event.parentCommand&&!dispelOnly&&remaining!==0){
        const parent=event.parentCommand,s=event.element.source;
        if(parent.targetId!==receiver||field.combineType?.rawValue!==3)throw new Error('Buff免疫子项需要相同携带者和实际Cover来源');
        const command=admit({id:event.id,effectId:`cn-native-counter:${s.assetPath}|${s.localId}`,
          effectName:field.elementNameVS?.value,operation:'apply',timeMs:event.timeMs,durationMs:life.durationMs,
          sourceActorId:event.actorId,sourceActionId:event.actionId,targetKind:'actor',targetId:receiver,
          sourceSequencePath:event.sourceSequencePath,stackMode:'replace',maxStacks:1,stackDelta:1,modifiers:[],
          sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,tags:['cn-native-filter'],
          sourceIdentity:{asset:s.assetPath,localId:s.localId,targetAsset:s.assetPath,targetLocalId:s.localId,
            ownedParentEffectId:parent.effectId,ownedBuffApplicationId:parent.id,
            ...(tagImmunity?{immunityTagIds:[...tagImmunity.tags]}:{}),
            ...(elementTypes?{immunityElementTypes:[...elementTypes]}:{}),
            sourceSequencePath:event.sourceSequencePath,sameFrameVisibility:'strict-source-sequence'}},
          {lifetime:life.reference},event);
        const key=`${receiver}|${parent.effectId}`;
        if(!ownedChildren.has(key))ownedChildren.set(key,new Map());ownedChildren.get(key).set(command.effectId,command);
        commands.push(command);layerCommands.push(command);timeline=null;
        controllerKey=`${receiver}|${command.effectId}`;applicationId=command.id;
      }
      if(!dispelOnly&&remaining!==0)timedElementFilters.push({...event,receiver,ids,elementTypes,remaining,allLayers,
        expiresAtMs:life.reference.expiresAtMs,controllerKey,applicationId});
      journal.push({id:event.id,kind:elementTypes?'native-timed-type-filter':tagImmunity?'native-timed-tag-filter':'native-timed-specific-filter',
        actorId:event.actorId,targetEntityId:receiver,
        actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:field.elementConfigId,
        destroyCount:count,removedLayers:removed,remaining,expiresAtMs:life.reference.expiresAtMs,lifetime:life.reference,
        ...(event.nativePetCastId?{nativePetCastId:event.nativePetCastId,nativePetInstanceId:event.nativePetInstanceId}:{}),
        ...(tagImmunity?{effectName:field.elementNameVS?.value,immunityTagIds:[...tagImmunity.tags],dispelExisting:tagImmunity.dispelExisting,applied:true}:{}),
        ...(elementTypes?{effectName:field.elementNameVS?.value,immunityElementTypes:[...elementTypes],dispelExisting:true,applied:true}:{}),
        ...(event.parentCommand?{parentElementId:nodes.get(`${event.parentCommand.sourceIdentity.asset}|${event.parentCommand.sourceIdentity.localId}`)?.data.fields.elementConfigId}:{}),allLayers});
      continue;
    }
    if(event.element&&['buff','property','pending-trigger','accumulated-consume','shield','common-mark','layers','single-layer-dispel','track-group','actor-heal','actor-damage','actor-sp','pet-gene-self-damage','pet-gene-cooldown'].includes(event.kind)){
      const receiver=event.targetEntityId??event.actorId,field=event.element.data.fields;
      const filter=timedElementFilters.find(filter=>filter.receiver===receiver&&filter.remaining!==0&&
        (!filter.controllerKey||expiryApplications.get(filter.controllerKey)===filter.applicationId)&&
        (filter.expiresAtMs==null||event.timeMs<filter.expiresAtMs)&&before(filter,event.timeMs,event.sourceSequencePath)&&
        matchesTimedImmunity(event.element,filter.ids,filter.tagImmunity,filter.elementTypes));
      if(filter){
        if(filter.allLayers||filter.remaining>0)filter.remaining--;
        journal.push({id:event.id,kind:'native-timed-element-filtered',actorId:event.actorId,targetEntityId:receiver,
          actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:field.elementConfigId,
          ...(event.kind==='actor-damage'?{sourceKey:event.sourceKey,effectName:filter.element.data.fields.elementNameVS?.value,
            ...(filter.tagImmunity?{immunityTagIds:[...filter.tagImmunity.tags]}:{})}:{}),
          filteredByElementId:filter.element.data.fields.elementConfigId,remaining:filter.remaining});continue;
      }
    }
    if(event.kind==='pet-gene-self-damage'){
      const pet=petInstances.get(event.targetEntityId),f=event.element.data.fields,p=f.formulaParams.fields;
      if(!pet||pet.id!==event.nativePetInstanceId||!event.nativePetGene||!f.mercy||f.snapshot||
          f.damageMinimunValueType.rawValue!==0||!scenario.cnDamageProfile)throw new Error('奇波因子自耗缺少实际真伤来源');
      const state=entityHealingStates.get(pet.id)??{
        maxHp:pet.panel.get(5),currentHp:pet.panel.get(5),
        attributes:Object.fromEntries([5,23,24].map(id=>[id,pet.panel.get(id)??policy.healingPropertyDefaults?.[id]])),
      };
      const condition=evaluate(event,p.function_1,p.formulaParamValues);
      const admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      if(!admission.admitted)continue;
      const program=binding.formulas.find(row=>row.id===p.function_2);
      const base=evaluateCnNativeFormula({program,parameters:p.formulaParamValues,resolveProperty:item=>{
        if(item.targetType!==2||item.typeInt!==5||item.customInt!==0||item.prefix!==1||item.isFilter!==0)
          throw new Error('奇波因子真伤公式需要实际目标最大生命');
        return state.maxHp;
      }});
      const active=resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:pet.id,
        calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath});
      let percent=0,extra=0;
      for(const effect of active)for(const m of effect.modifiers){
        if(m.attributeId===5||m.attributeId===113)throw new Error('奇波因子自耗暂缺动态最大生命或护盾全链路');
        if(m.attributeId!==229||m.propertyTags?.length||m.calculationCondition)continue;
        const value=m.valueRaw*(m.scaleWithStacks?effect.stacks:1);
        if(m.bucket==='dynamicPercent')percent+=value;
        if(m.bucket==='dynamicExtra')extra+=value;
      }
      const mastery=Math.fround(Math.fround(pet.panel.get(229)*Math.fround(1+percent/10000))+extra);
      const output=calculateCnDamage({mode:'real',baseDamage:base.value,mastery},scenario.cnDamageProfile);
      const beforeHp=state.currentHp,applied=Math.min(roundCnNativeCombatInt(output.value),Math.abs(beforeHp-1));
      state.currentHp-=applied;
      entityHealingStates.set(pet.id,state);
      journal.push({id:event.id,kind:'native-pet-gene-self-damage',timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
        actorId:event.actorId,targetEntityId:pet.id,elementId:f.elementConfigId,beforeHp,afterHp:state.currentHp,applied,
        base,trace:output.trace,provenance:event.nativePetGene});
      if(applied>0)publishPetHpChange(event,pet.id,state);
      continue;
    }
    if(event.kind==='actor-damage'){
      unhandled.push({id:event.id,receiptId:event.receiptId,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,sourceKey:event.sourceKey,type:event.element.source.type,
        elementId:event.element.data.fields.elementConfigId,reason:'native-actor-damage-unimplemented'});continue;
    }
    if(event.kind==='actor-heal'){
      const f=event.element.data.fields,p=f.formulaParams?.fields,receiver=event.targetEntityId;
      const npc=coffinAgents.get(receiver)??nativeEnemyAgents.get(receiver)??petInstances.get(receiver),
        npcKind=coffinAgents.has(receiver)?'item':nativeEnemyAgents.has(receiver)?'enemy':'pet';
      const hero=scenario.actors.find(actor=>actor.id===receiver),
        player=event.receiverKind==='player'&&event.teamBuff?.copiedToHero===false&&receiver===sourcePlayer?.id;
      const immediateSnapshot=event.healingSnapshotPolicy==='source-immediate-own-execution-reference'&&
        event.healingExecutionPolicy==='source-direct-own-heal-reference'&&!event.summonedItemInstanceId&&
        supportsCnOwnHealingSource({element:event.element,formulas:binding.formulas,immediateSnapshot:true});
      if(event.element.source.type!=='ConfigTDamageElementParams'||f.damageType?.rawValue!==5||!(f.snapshot===false||immediateSnapshot)||
          f.minimunHpValue!==0||!p||!npc&&!hero&&!player)throw new Error('友方治疗需要实际治疗元素与存活接收者');
      if(event.teamBuff?.copiedToHero&&hero&&(actorHpBaselines[receiver]?.initialHp??hero.initialHp)===0)continue;
      const condition=evaluate(event,p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      journal.push({id:event.id,kind:'native-friendly-heal-admission',actorId:event.actorId,targetEntityId:receiver,
        actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,admission,condition,
        ...(event.teamBuff?{teamBuff:event.teamBuff,parentElementId:event.parentElementId}:{})});
      if(admission.admitted){
        // A local Player in this declared-empty battle has no positive HP
        // capacity. The native heal still executes and publishes AfterHeal.
        if(player)journal.push({id:`${event.id}:player-execution`,kind:'native-player-heal-execution',actorId:event.actorId,targetEntityId:receiver,
          actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,
          parentElementId:event.parentElementId,teamBuff:event.teamBuff,appliedHealing:0,reason:'source-player-zero-reference-hp'});
        else if(npc){if(!healNativeEntity(event,npc,npcKind))continue;}
        else healingApplications.push({...event,healingExecutionPolicy:event.healingExecutionPolicy??'source-friendly-summoned-heal-reference'});
        // AliveElementSystem calls OnAfterHeal then OnAfterReceiveHeal after
        // execution, regardless of the capped HP delta. Item healing relays
        // the owner notification before its item-local notification.
        enqueue({...event,id:`${event.id}:after-heal`,kind:'actor-element-event',actorId:event.actorId,eventType:44,
          ...(player?{receiverKind:'hero'}:{}),
          elementId:f.elementConfigId,targetId:receiver,healerEntityId:event.summonedItemInstanceId??event.nativeEnemyInstanceId??
            (event.nativePetCastId?event.selfEntityId:event.actorId),
          healerEntityKind:event.summonedItemInstanceId?'item':event.nativeEnemyInstanceId?'enemy':petInstances.has(event.selfEntityId)?'pet':'hero',
          healingReceiverKind:player?'player':npc?npcKind:'hero',
          hitKey:event.id,sourceSequencePath:[...event.sourceSequencePath,1]});
        enqueue({...event,id:`${event.id}:receive-heal`,kind:'actor-element-event',actorId:player?event.actorId:receiver,eventType:17,
          elementId:f.elementConfigId,hitKey:event.id,sourceSequencePath:[...event.sourceSequencePath,2]});
      }
      continue;
    }
    if(event.kind==='pet-gene-cooldown'){
      const pet=petInstances.get(event.targetEntityId),provenance=petRuntime.casts.get(event.nativePetCastId)?.geneProvenance;
      if(!pet||!provenance)throw new Error('奇波相对冷却缺少实际接收者或因子来源');
      const element=event.element,f=element.data.fields,p=f.formulaParams.fields;
      const condition=evaluate(event,p.function_1,p.formulaParamValues);
      const admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      if(admission.admitted){
        const amount=evaluate(event,p.function_2,p.formulaParamValues);
        if(amount.value< -1||amount.value>0)throw new Error('奇波相对冷却超出已绑定的原生范围');
        const modification={id:event.id,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          nativePetInstanceId:pet.id,elementId:f.elementConfigId,sourceKey:event.sourceKey,ratio:amount.value,provenance,
          ...(isCnLive35102511Build(scenario.build)?{targetSlot:f.slot}:{})};
        petGeneCooldownAdjustments.push(modification);
        journal.push({...modification,kind:'native-pet-gene-cooldown',valueRaw:amount.value,amount,admission});
      }
      continue;
    }
    if(event.kind==='actor-sp'){
      const receiver=scenario.actors.find(actor=>actor.id===event.targetEntityId);
      const petReceiver=petInstances.get(event.targetEntityId);
      const gene=petRuntime?.casts.get(event.nativePetCastId)?.geneProvenance;
      if(petReceiver&&gene){
        const element=event.element,f=element.data.fields,p=f.formulaParams.fields;
        const normalized=f.maxCount===-1?{...element,data:{...element.data,fields:{...f,maxCount:0}}}:element;
        const maxSpRatio=petGeneMaxSpElement(element,binding.formulas);
        if(!(maxSpRatio||supportsCnOwnSpSource({element:normalized,formulas:binding.formulas}))||f.shareType.rawValue!==0||
            f.petShareType.rawValue!==0||f.mainPetShareType.rawValue!==0)
          throw new Error('奇波因子回能缺少实际接收者或明确的不共享来源');
        const condition=evaluate(event,p.function_1,p.formulaParamValues);
        const admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
        const amount=!admission.admitted?null:maxSpRatio?evaluateCnNativeFormula({
          program:binding.formulas.find(row=>row.id===266),parameters:p.formulaParamValues,resolveProperty:item=>{
            if(item.targetType!==1||item.typeInt!==6||item.prefix!==1||item.customInt!==0||item.isFilter!==0)
              throw new Error('奇波最大能量公式包含未接入的操作数');
            return petReceiver.maxSp;
          }}):evaluate(event,p.function_2,p.formulaParamValues);
        journal.push({id:event.id,kind:'native-pet-gene-sp',actorId:event.actorId,targetEntityId:petReceiver.id,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,condition,admission,amount,provenance:gene});
        if(amount)petGeneSpRecoveries.push({id:event.id,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          receiverKind:'pet',receiverId:petReceiver.id,nativePetInstanceId:petReceiver.id,sourceActorId:event.actorId,
          sourcePetInstanceId:event.nativePetInstanceId,nativePetCastId:event.nativePetCastId,elementId:f.elementConfigId,
          source:element.source,generated:amount.value,levelBinding:event.levelBinding,provenance:gene});
        continue;
      }
      if(!receiver){
        const p=event.element.data.fields.formulaParams.fields,condition=evaluate(event,p.function_1,p.formulaParamValues),
          admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample}),
          enemy=admission.admitted&&nativeEnemyAgents.get(event.targetEntityId)?.agent.instance,
          item=admission.admitted&&coffinAgents.get(event.targetEntityId),
          kind=enemy?.alive&&enemy.active?'enemy':item&&!item.released?'item':null;
        // SpElement.Execute transmits RecoverSP on the actual executor.
        // MonsterEntity and ItemEntity have no SPSystem; CommonSummonAgent
        // does not forward this event to their owners. Keep admission, even
        // for sample zero at p=0, without emitting a Hero resource packet.
        const noResourceReceiver=kind&&supportsCnOwnSpSource({element:event.element,formulas:binding.formulas});
        if(noResourceReceiver)evaluate(event,p.function_2,p.formulaParamValues);
        journal.push({id:event.id,kind:'native-entity-sp-admission',actorId:event.actorId,targetEntityId:event.targetEntityId,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,elementId:event.element.data.fields.elementConfigId,condition,admission,
          ...(noResourceReceiver?{nativeEntityKind:kind,reason:'source-recover-sp-no-receiver-system'}:{})});
        if(!admission.admitted||noResourceReceiver)continue;
        throw new Error(`NPC直接SP执行尚未绑定，不可转给Owner（${event.element.data.fields.elementConfigId} → ${event.targetEntityId}，${event.timeMs}ms，概率 ${condition.value}，样本 ${event.randomSample}）`);
      }
      const spSource=event.element.data.fields;
      const normalizedSpElement=event.nativePetBattleChain&&spSource.maxCount===-1?
        {...event.element,data:{...event.element.data,fields:{...spSource,maxCount:0}}}:event.element;
      const recovery=binding.ownSpRecovery;
      const soleActorSharingReference=scenario.actors.length===1&&recovery?.sharingPolicy==='single-observed-hero-no-external-allies-reference';
      const sharingActors=resolveCnOwnSpSharingActors({scenario,sourcePlayer,actorId:receiver.id,recovery}),teamSharingReference=sharingActors!=null;
      const enhancedExecutorReference=(scenario.build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(scenario.build)&&
        [19010221,101003208,101010217,108001286,480066000,480066001].includes(spSource.elementConfigId))&&spSource.enhanceable===true&&spSource.shareType?.rawValue===0;
      if(!supportsCnOwnSpSource({element:normalizedSpElement,formulas:binding.formulas,soleActorSharingReference,teamSharingReference,enhancedExecutorReference}))
        throw new Error('友方回能缺少可执行的SP来源与实际接收者');
      const shareAllHeroes=teamSharingReference&&spSource.shareType?.rawValue===2;
      const recipients=shareAllHeroes?sharingActors:[receiver.id];
      for(const [recipientIndex,targetActorId]of recipients.entries()){
        nativeSpApplications.push({...event,
          id:recipients.length>1?`${event.id}:receiver:${targetActorId}`:event.id,
          sourceSequencePath:recipients.length>1?[...event.sourceSequencePath,recipientIndex]:event.sourceSequencePath,
          element:normalizedSpElement,grade:event.selfHeroGrade,sourceGrade:event.sourceHeroGrade,
          ...(soleActorSharingReference&&spSource.shareType?.rawValue!==0?{soleActorSharingReference:true}:{}),
          ...(shareAllHeroes?{teamSharingReference:true}:{}),
          ...(enhancedExecutorReference?{enhancedExecutorReference:true}:{}),
          executorGrade:binding.gradeByActor?.[targetActorId],executorBoundReference:true,resourceReceiverActorId:targetActorId,
          recoveryPolicy:event.nativeElementGet?'source-after-element-get-sp-reference':event.nativeAfterHeal?'source-after-heal-sp-reference':
            event.sourceTimeTrigger?'source-time-loop-target-zero-interval-reference':'source-friendly-target-zero-interval-reference',
          // Trigger timing uses the element clock; SPSystem.OnTransmit uses the
          // same shared battle clock as normal attack recovery.
          recovery:{id:String(event.element.data.fields.elementConfigId),battleTimeSeconds:event.timeMs/1000,intervalMs:0,lockGetTimerSeconds:0}});
        journal.push({id:recipients.length>1?`${event.id}:receiver:${targetActorId}`:event.id,
          kind:'native-target-sp-request',actorId:event.actorId,targetEntityId:targetActorId,actionId:event.actionId,
          timeMs:event.timeMs,sourceSequencePath:recipients.length>1?[...event.sourceSequencePath,recipientIndex]:event.sourceSequencePath,
          elementId:event.element.data.fields.elementConfigId});
      }
      continue;
    }
    if(event.kind==='source-player-trigger'){
      const player=requireSourcePlayer(event.actorId),fixed=scenario.sourceProject?.metadata?.cnBossScenario;
      const runtime=event.playerId===player.id&&event.targetEntityId===player.id&&event.receiverKind==='player'?
        createCnPlayerReceiveListenerProfile({element:event.element,objects,formulas:binding.formulas,playerId:player.id,
          noIncomingReference:fixed?.enemyAttacks===false&&fixed.enemyMoves===false&&fixed.defaultHit===true}):null;
      if(!runtime||!registerActorTrigger(event,null,runtime)){
        unknown.push({...event,elementIds:mutationIds(event.element)});
        unhandled.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          sourceKey:`${event.element.source.assetPath}|${event.element.source.localId}`,elementId:event.element.data.fields.elementConfigId,
          reason:'native-source-player-trigger-unimplemented'});
      }
      continue;
    }
    if(event.kind==='source-player-buff'){
      const player=requireSourcePlayer(event.actorId),f=event.element.data.fields,p=f.formulaParams?.fields;
      const branches=f.conditionElements??[];
      if(event.playerId!==player.id||f.combineType?.rawValue!==3||!Number.isSafeInteger(f.time)||f.time<0||f.frequency!==0||
          f.pauseWhenExecutorLeave!==false||f.snapshot!==false||f.executeTargetType?.rawValue!==0||f.types?.length||
          ['injectElementDataList','notDelElementDataList','injectElementList','notDelElementList','elementEffectsList','cancelWithTags'].some(key=>f[key]?.length)||
          !p||!branches.every(row=>row.fields.ConditionType?.rawValue===0&&row.fields.Elements?.length===0&&
            Array.isArray(row.fields.NoDelElements)&&row.fields.NoDelElements.every(ref=>sharedShieldSource(nodes.get(`${ref.assetPath}|${ref.localId}`)))&&
            row.fields.ConditionList?.every(item=>item.x===10000&&item.z===0))){
        unknown.push({...event,elementIds:mutationIds(event.element)});
        unhandled.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceKey:`${event.element.source.assetPath}|${event.element.source.localId}`,
          elementId:f.elementConfigId,type:event.element.source.type,reason:'native-source-player-buff-children-unimplemented'});continue;
      }
      const condition=evaluate(event,p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      if(!admission.admitted)continue;
      const key=`${event.element.source.assetPath}|${event.element.source.localId}`,old=playerShieldInstances.get(key),instanceId=`${event.id}:instance`;
      if(old?.active)old.active=false;
      playerShieldInstances.set(key,{active:true,instanceId,physical:false});
      playerShieldHistory.push({id:event.id,playerId:player.id,actorId:event.actorId,actionId:event.actionId,elementId:f.elementConfigId,
        instanceId,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,0],count:1});
      const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:f.time,clock:policy.updateClock});
      if(lifetime.reference.expiresAtMs!=null)enqueue({...event,id:`${event.id}:expiry`,kind:'source-player-shield-expiry',key,instanceId,
        timeMs:lifetime.reference.expiresAtMs,sourceSequencePath:[Math.floor(lifetime.reference.expiresAtMs/policy.updateClock.stepMs),4,0,3,expiryOrdinal++]});
      for(const [branchIndex,row]of branches.entries()){
        const checks=row.fields.ConditionList.map(item=>evaluate(event,item.y,p.formulaParamValues)),passed=checks.every(check=>check.value>0);
        journal.push({id:`${event.id}:condition:${branchIndex}`,kind:'native-source-player-buff-condition',actorId:event.actorId,actionId:event.actionId,
          playerId:player.id,elementId:f.elementConfigId,timeMs:event.timeMs,passed,checks});
        if(passed)for(const [index,ref]of row.fields.NoDelElements.entries())enqueue({...event,id:`${event.id}:shield:${branchIndex}:${index}`,
          kind:'shield',element:nodes.get(`${ref.assetPath}|${ref.localId}`),sourceSequencePath:[...event.sourceSequencePath,1,branchIndex,index]});
      }
      enqueue({...event,id:`${event.id}:after-get`,kind:'actor-element-event',receiverKind:'player',eventType:10,elementId:f.elementConfigId,sourceSequencePath:[...event.sourceSequencePath,2]});
      journal.push({id:event.id,kind:'native-source-player-buff',actorId:event.actorId,actionId:event.actionId,playerId:player.id,
        elementId:f.elementConfigId,timeMs:event.timeMs,lifetime:lifetime.reference});continue;
    }
    if(event.kind==='special-stack'){
      const catalog=policy.runtimeElementCatalog;
      if(catalog?.sourceSnapshotId!==scenario.sourceSnapshot?.id||catalog?.build!==(scenario.build??'2160028'))
        throw new Error('特殊调谐运行来源与场景不匹配');
      const sourceGains=[...(bound.commonMarkGains??[]),...commonMarkGains].filter(gain=>gain.recordPlayerResonance!==false&&
        before(gain,event.timeMs,event.sourceSequencePath)&&gain.amount>0&&scenario.actors.some(actor=>actor.id===gain.actorId))
        .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
      const last=sourceGains.at(-1);
      const recent=last?catalog.resonanceElementIds.find(id=>resolveCnCommonStackSource(nodes.get(`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset|0`))?.element===last.element):0;
      const result=resolveCnSourceSpecialStack({element:event.element,catalog,objects,recentElementId:recent??0,randomSample:eventSample,
        readCount:id=>resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-1,prefix:1,isFilter:0},
          event,parameters:[0,id],timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath})});
      journal.push({id:event.id,kind:'native-special-stack',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:event.element.data.fields.elementConfigId,
        recentElementId:result.recentElementId??null,comparisonPassed:result.comparisonPassed,comparisonCount:result.before,
        candidates:result.draw?.candidates,randomSample:result.draw?.randomSample,selectedElementId:result.draw?.selectedElementId,
        recordPolicy:'source-same-player-last-admitted-add-reference',initialRecord:0});
      for(const [index,addition]of result.additions.entries())enqueue({...event,id:`${event.id}:addition:${index}`,kind:'common-mark',
        element:addition.element,layerCount:addition.amount,sourceSequencePath:[...event.sourceSequencePath,index],
        nativeSkillId:addition.skillId??event.nativeSkillId,recordPlayerResonance:addition.recordPlayerResonance,sourceSpecialElementId:addition.sourceSpecialElementId,
        randomSample:eventSample?.()});
      continue;
    }
    if(event.kind==='observed-common-mark-get'){enqueueCommonElementGet(event);continue;}
    if(event.kind==='common-mark'){
      const profile=resolveCnCommonStackSource(event.element),params=event.element.data.fields.formulaParams?.fields;
      if(!profile)throw new Error('来源共鸣子元素未解析');
      if(event.receiverPolicy==='source-player-common-stack-reference'){
        const player=requireSourcePlayer(event.actorId);
        if(event.playerId!==player.id||binding.simpleCommonAcquisition!==true||profile.additionalHit)
          throw new Error('SourcePlayer共同印记需要当前共享玩家和已接入的Stack来源');
      }
      const condition=evaluate(event,params.function_1,params.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      if(!admission.admitted)continue;
      const gain={id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
        element:profile.element,amount:event.layerCount??1,sourceIdentity:event.element.source,nativeSkillId:event.nativeSkillId,
        ...(event.nativePetCastId?{nativePetInstanceId:event.nativePetInstanceId,nativePetCastId:event.nativePetCastId}:{}),
        ...(event.receiverPolicy==='source-player-common-stack-reference'?{receiverPolicy:event.receiverPolicy,playerId:event.playerId}:{}),
        ...(event.recordPlayerResonance===false?{recordPlayerResonance:false}:{}),sourceSpecialElementId:event.sourceSpecialElementId};
      commonMarkGains.push(gain);
      if(profile.additionalHit){
        if(!sourceLightEnabled)throw new Error('光获取缺少真实事件策略');
        if(!playerLightInstance){
          if(!Number.isSafeInteger(event.nativeSkillId)||event.nativeSkillId<0)throw new Error('光实例缺少获取技能身份');
          playerLightInstance={origin:event,order:listenerOrdinal++,lastUpdateMs:event.timeMs,
            runtime:createCnLightAdditionalHitRuntime({source:event.element,initialIntervalSeconds:0,initialReady:true})};
        }
      }
      journal.push({id:event.id,kind:'native-common-mark-acquisition',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:profile.elementId,admission,condition,nativeSkillId:event.nativeSkillId,
        ...(event.targetEntityId?{targetEntityId:event.targetEntityId}:{}),
        ...(event.receiverPolicy==='source-player-common-stack-reference'?{receiverPolicy:event.receiverPolicy,playerId:event.playerId}: {})});
      for(const state of abyssTriggerStates)
        if(state.chain.triggerKind==='mark-gain')fireAbyssTrigger(state,event,'mark-gain');
      enqueueCommonElementGet(event);
      continue;
    }
    if(event.kind==='source-light-update'){
      if(playerLightInstance){
        const instance=playerLightInstance,actorId=instance.origin.actorId;
        const parameters=Array(26).fill(0);parameters[12]=950;
        const count=resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,
          actorId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
        if(!count){playerLightInstance=undefined;continue;}
        instance.runtime.advance({kind:'update',timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          deltaSeconds:cnElementUpdateDelta(policy.updateClock,event.timeMs,(event.timeMs-instance.lastUpdateMs)/1000)});instance.lastUpdateMs=event.timeMs;
      }
      continue;
    }
    if(event.kind==='source-listener-finished'){
      const listener=event.listener,command={...listener.command,id:event.id,operation:'remove',timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,modifiers:[],stackDelta:0};
      commands.push(command);layerCommands.push(command);timeline=null;
      expiryApplications.delete(`${command.targetId}|${command.effectId}`);
      for(const [key,entry]of actorSourceListeners)if(entry===listener)closeActorSourceListener(key,event);
      continue;
    }
    if(event.kind==='source-callback'){
      const {callback,sourceEvent}=event;
      if(callback.type==='actor'){
        const {origin,runtime}=callback.entry,current=sourceTriggerEvent(sourceEvent,runtime),result=executeSourceTrigger(runtime,{...current,sourceSequencePath:event.sourceSequencePath,battleTimeSeconds:event.timeMs/1000,
          evaluateTriggerCondition:(id,parameters)=>evaluate({...sourceEvent,sourceSequencePath:event.sourceSequencePath,
            selfEntityId:event.actorId,sourceEntityId:origin.sourceEntityId??origin.actorId,
            selfHeroGrade:binding.gradeByActor?.[event.actorId],sourceHeroGrade:binding.gradeByActor?.[origin.sourceEntityId??origin.actorId]},id,parameters).value,
          hasSelfElement:id=>{
            if(runtime.ownerMainSkillCast)return hasExecutedElement({entityId:event.actorId,elementId:id,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
            const parameters=Array(26).fill(0);parameters[12]=id;
            return resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},event:{...sourceEvent,sourceSequencePath:event.sourceSequencePath},parameters})>0;}},origin);
        if(runtime.nativeFixedPetGet){
          // The same acquisition can notify multiple listeners with identical local counters.
          for(const [index,child]of (result.injections??[]).entries())
            enqueuePetBattleChild(origin,child,`${event.id}:${index}`,event.timeMs,child.sourceSequencePath,sourceEvent);
          if(result.finished)enqueue({kind:'source-listener-finished',id:`${origin.id}:finished:${event.id}`,actorId:origin.actorId,
            timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,result.injections.length],listener:callback.entry});
          continue;
        }
        if(runtime.markerPhase)recordLoadoutMarker(origin,runtime,sourceEvent,result);
        if(runtime.damageChainPhase)recordLoadoutDamageChain(origin,runtime,current,result);
        if(runtime.ownerDefeat)recordLoadoutDefeat(origin,runtime,current,result);
        if(runtime.ownerHeal&&sourceEvent.eventType===44)
          recordLoadoutAfterHeal(origin,sourceEvent.nativeAfterHeal,result,event.sourceSequencePath);
        if(runtime.ownerSwitch&&sourceEvent.eventType===34)
          recordLoadoutSwitchEnter(origin,sourceEvent.nativeSwitchEnter,result,event.sourceSequencePath);
        if(runtime.ownerElementProperty&&sourceEvent.eventType===10)
          recordLoadoutElementGet(origin,sourceEvent.nativeElementGet,result,event.sourceSequencePath);
        if(runtime.ownerDamageProperty&&sourceEvent.eventType===runtime.eventType)
          recordLoadoutDamageProperty(origin,sourceEvent,result,event.sourceSequencePath);
        if(runtime.settledDamageBuff)
          recordLoadoutDamageBuff(origin,sourceEvent,result,event.sourceSequencePath);
        const reportSkillCondition=!!loadoutSkillReceipt(origin,sourceEvent.eventType,event.id).nativeAfterSkillEffectsEventId;
        if(result.reason==='event-type'||result.reason==='condition'&&sourceEvent.eventType!==5&&!reportSkillCondition&&!runtime.targetSkillStateCondition&&!runtime.ownerElementCheck&&!runtime.ownerElementSp&&!runtime.ownerAcquisition&&!runtime.petDamageCast)continue;
        if(runtime.ownerAcquisition)recordLoadoutAcquisition(origin,sourceEvent,result);
        else if(origin.loadoutActivation&&!runtime.ownerElementGet&&!runtime.markerPhase&&!runtime.damageChainPhase&&!runtime.ownerDefeat&&!runtime.ownerHeal&&!runtime.ownerSwitch&&!runtime.ownerDamageProperty&&!runtime.settledDamageBuff)
          recordLoadoutSkill(origin,event,sourceEvent,result);
        journal.push({id:event.id,kind:'native-owner-event-trigger',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,elementId:origin.element.data.fields.elementConfigId,eventType:sourceEvent.eventType,
          effectName:origin.element.data.fields.elementNameVS?.value,eventElementId:sourceEvent.elementId,
          ...(runtime.ownerElementGet?{nativeElementGetId:sourceEvent.nativeElementGet.id}:{}),
          ...(runtime.ownerAcquisition?{nativeAcquisition:sourceEvent.nativeAcquisition}:{}),
          ...(runtime.damageChainPhase?{nativeDamageChainEvent:damageChainEventIdentity(runtime,current)}:{}),
          ...(runtime.ownerMainSkillCast?{listenerPolicy:runtime.policy,conditionMode:runtime.ownerCastProfile.conditionMode,conditionElementIds:runtime.ownerCastProfile.conditionElementIds}:{}),
          ...(runtime.targetSkillStateCondition?{targetEntityId:sourceEvent.eventTargetActorId,targetInSkill:current.targetInSkill,logicalStatePolicy:current.logicalStatePolicy}:{}),
          ...(runtime.controllingHero?{triggerSourceActorId:origin.actorId,triggerTargetActorId:event.actorId,listenerPolicy:runtime.policy}:{}),
          ...(runtime.petDamage?{targetEntityId:origin.targetEntityId,nativePetInstanceId:origin.nativePetInstanceId,
            nativePetCastId:origin.nativePetCastId,nativePetDamage:sourceEvent.nativePetDamage}:{}),
          ...(origin.nativeFixedPetPassive?{slot:origin.nativeFixedPetPassive.slot,sourceKey:origin.sourceKey}:{}),
          ...(runtime.petDamageCast?{conditionSkillIds:runtime.petDamageCast.conditionSkillIds,damageSkillId:sourceEvent.skillId}:{}),
          ...(sourceEvent.eventType===1?{calculationPhase:'before-output',affectsTriggeringOutput:true}:{}),
          causedByHitKey:sourceEvent.hitKey,passed:result.passed,reason:result.reason,triggerCount:result.count,intervalCount:result.intervalCount});
        for(const injection of result.injections??[]){
          if(runtime.petDamageCast){
            petSkillRequests.push({...petSkillRequest(origin,runtime.petDamageCast,{...event,sourceSequencePath:injection.sourceSequencePath},
              `${origin.id}:cast:${sourceEvent.hitKey}`),causedByHitKey:sourceEvent.hitKey});
            continue;
          }
          if(runtime.controllingHero){
            if(injection.passiveSkillId){
              enqueue({...injection,kind:'source-passive-skill-cast',skillId:injection.passiveSkillId,actorId:event.actorId,actionId:event.actionId,
                timeMs:event.timeMs,triggerSourceActorId:origin.actorId,sourceListenerId:origin.id,
                ...(sourceEvent.controlSourceSequencePath?{controlSourceSequencePath:sourceEvent.controlSourceSequencePath}:{}),
                sourceKey:`${origin.element.source.assetPath}|${origin.element.source.localId}`,
                elementId:origin.element.data.fields.elementConfigId,causedByHitKey:sourceEvent.hitKey});
            }else for(const [index,actor]of scenario.actors.entries()){
              if(actor.initialHp===0)continue;
              enqueue({...origin,...injection,id:`${injection.id}:hero:${actor.id}`,kind:'buff',actorId:origin.actorId,actionId:event.actionId,
                targetEntityId:actor.id,selfEntityId:event.actorId,sourceEntityId:origin.sourceEntityId??origin.actorId,timeMs:event.timeMs,
                selfHeroGrade:binding.gradeByActor?.[event.actorId],sourceHeroGrade:binding.gradeByActor?.[origin.sourceEntityId??origin.actorId],
                propertyChildSamples:sampleBuffChildren(injection.element),randomSample:eventSample(),sourceSequencePath:[...injection.sourceSequencePath,index],
                sourceListenerId:origin.id,causedByHitKey:sourceEvent.hitKey,receiverPolicy:runtime.policy});
            }
            continue;
          }
          if(runtime.nativePetOwnerElementGet||runtime.nativePetSwitchEnter||runtime.nativePetDamageListener){
            enqueuePetBattleChild(origin,injection,`${origin.id}:${sourceEvent.id}:${injection.element.data.fields.elementConfigId}`,
              event.timeMs,injection.sourceSequencePath,sourceEvent);
            continue;
          }
          enqueueActorInjection(origin,runtime,event,injection,runtime.damageChainPhase?current:sourceEvent,true,callback.entry.command);
        }
        if(result.finished){
          if(runtime.finiteOwnedSkillProperty){
            // The source marks the listener free during the last callback.
            // Its effect can still settle before the owner's removal sweep.
            const command=callback.entry.command,tick=Math.ceil(event.timeMs/policy.updateClock.stepMs);
            enqueue({kind:'native-expiry',id:`${event.id}:counter-free`,actorId:event.actorId,actionId:event.actionId,
              timeMs:tick*policy.updateClock.stepMs,key:`${command.targetId}|${command.effectId}`,expectedApplicationId:command.id,command,
              sourceSequencePath:[tick,4,scenario.actors.findIndex(actor=>actor.id===command.targetId),1,expiryOrdinal++],
              elementId:origin.element.data.fields.elementConfigId,lifetime:command.sourceIdentity.elementLifetime,
              clearTrigger:'source-trigger-counter-complete'});
          }else enqueue({kind:'source-listener-finished',id:`${event.id}:finished`,actorId:event.actorId,actionId:event.actionId,
            timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,result.injections.length],listener:callback.entry});
        }
      }else if(callback.type==='before-skill'){
        enqueue({...sourceEvent,id:`${event.id}:before-skill`,kind:'before-skill-callback',sourceSequencePath:event.sourceSequencePath,listener:callback.entry});
      }else if(callback.type==='marker'){
        const listener=callback.entry;
        if(!listener.profile.tags.every(tag=>sourceEvent.tags.includes(tag)))continue;
        for(const [index,child]of listener.profile.children.entries())enqueue({...listener,kind:'buff',element:child,
          id:`${listener.id}:after:${sourceEvent.hitKey}:${index}`,timeMs:event.timeMs,randomSample:eventSample(),propertyChildSamples:{},
          sourceSequencePath:[...event.sourceSequencePath,index],causedByHitKey:sourceEvent.hitKey});
      }else{
        const instance=callback.entry;
        const result=instance.runtime.advance({kind:'after-damage',timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          damageEventId:sourceEvent.sourceParamReference??sourceEvent.hitKey,targetId:sourceEvent.targetId});
        if(!result.triggered)continue;
        const parameters=Array(26).fill(0);parameters[12]=950;
        const count=resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,
          actorId:event.actorId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
        const source=nodes.get('Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_951.asset|0'),f=source?.data.fields;
        if(source?.source.type!=='ConfigTDamageElementParams'||f.elementConfigId!==951||typeof f.ignoreDamageEvent!=='boolean'||f.damageType?.rawValue!==10||!Array.isArray(f.types))
          throw new Error('光追加951事件来源缺失');
        const hit={id:event.id,actorId:event.actorId,actionId:event.actionId,skillId:instance.origin.nativeSkillId,nativeSkillId:instance.origin.nativeSkillId,
          element:'light',count,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          sourceIdentity:{asset:instance.origin.element.source.assetPath,localId:instance.origin.element.source.localId},
          causedByHitKey:sourceEvent.hitKey,acquisitionId:instance.origin.id,acquisitionActorId:instance.origin.actorId};lightAdditionalHits.push(hit);
        if(f.ignoreDamageEvent)continue;
        enqueueDamageEvent({kind:'after-damage',id:`event:${event.id}:951`,actorId:event.actorId,actionId:event.actionId,skillId:hit.skillId,
          ...(sourceEvent.controlSourceSequencePath?{controlSourceSequencePath:sourceEvent.controlSourceSequencePath}:{}),
          hitKey:`cn-mark:${hit.id}:light-held:0`,elementId:951,timeMs:event.timeMs,tags:[...f.types],targetId:sourceEvent.targetId,
          sourceKey:`${source.source.assetPath}|${source.source.localId}`,packetSourceSequencePath:[...event.sourceSequencePath,0],
          sourceSequencePath:[...event.sourceSequencePath,0,1],sourceParamReference:`element:950:${instance.origin.id}`,
          policy:'source-native-light-after-damage-reference'});
      }
      continue;
    }
    if(event.kind==='skill-index-injection'){
      const f=event.element.data.fields,p=f.formulaParams.fields;
      const condition=evaluate(event,p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      const receiver=event.targetEntityId??event.actorId;
      const skillAvailable=event.skillAvailable??binding.skillAvailabilityByActor?.[receiver]?.[f.skillID];
      if(typeof skillAvailable!=='boolean')throw new Error('零触发技能槽缺少实际技能拥有状态');
      const filter=event.skillAvailable!=null&&admission.admitted&&skillAvailable&&(bound.nativeInitialFilterApplications??[]).find(filter=>
        filter.actorId===receiver&&filter.profile.targetElementIds.includes(f.elementConfigId)&&!f.types.some(tag=>[10000,501].includes(tag)));
      const application={...event,operation:'apply',build:scenario.build,skillAvailable,admitted:admission.admitted,
        ...(event.skillAvailable!=null?{admission:{...admission,evaluation:condition}}:{}),...(filter?{filteredBy:filter.profile.elementId}:{})};
      const consume=event.rubyGradeConsume;
      // Pet output identity comes only from the checked bullet/pack receipt.
      skillIndexEvents.push(consume?.actionId===null&&consume.nativePetCastId&&consume.nativePetBulletInstanceId?
        bindCnPetGradeConsumeSkillIndex(application,consume):application);
      continue;
    }
    if(event.kind==='pet-gene-selection'||event.kind==='pet-fixed-selection'){
      const element=event.element,f=element.data.fields,p=f.formulaParams.fields;
      const condition=evaluate(event,p.function_1,p.formulaParamValues);
      const admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      if(!admission.admitted)continue;
      const branches=f.triggerDataList.map(row=>row.fields);
      const total=branches.reduce((sum,branch)=>sum+branch.selectionParam1*10000,0);
      if(!Number.isSafeInteger(total)||total<=0||branches.some(branch=>!Number.isSafeInteger(branch.selectionParam1)||
          branch.selectionParam1<=0||branch.triggerConditionList.length))
        throw new Error('奇波对敌随机选择缺少原生权重');
      const sample=eventSample(total);
      let remaining=sample;
      const selected=branches.find(branch=>(remaining-=branch.selectionParam1*10000)<0);
      const children=selected.triggerEffectList.map(row=>{
        const ref=row.fields.targetElementUID;
        const child=nodes.get(`${ref.assetPath}|${ref.localId}`);
        const types=event.kind==='pet-fixed-selection'?
          ['ConfigTDotDamageElementParams','ConfigTControlElementParams','ConfigTBuffElementParams']:['ConfigTChangePropertyElementParams'];
        if(!types.includes(child?.source.type))throw new Error('奇波随机选择缺少实际原生来源');
        return child;
      });
      const candidates=branches.map(branch=>({weight:branch.selectionParam1*10000,elementIds:branch.triggerEffectList.map(({fields})=>{
        const ref=fields.targetElementUID;
        return nodes.get(`${ref.assetPath}|${ref.localId}`)?.data.fields.elementConfigId;
      })}));
      journal.push({id:event.id,kind:event.kind==='pet-fixed-selection'?'native-pet-fixed-target-selection':'native-pet-gene-target-selection',
        ...(event.nativeFixedPetPassive?{...pickCnPetOutputIdentity(event),sourceKey:`${element.source.assetPath}|${element.source.localId}`,
          slot:event.nativeFixedPetPassive.slot}:{}),timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
        actorId:event.actorId,targetEntityId:event.targetId,elementId:f.elementConfigId,randomSample:sample,candidates,
        elementIds:children.map(child=>child.data.fields.elementConfigId),admission,provenance:event.nativePetGene});
      for(const [index,child]of children.entries()){
        const suffix=event.kind==='pet-fixed-selection'?`:${child.data.fields.elementConfigId}`:'';
        enqueue({...event,id:`${event.id}:selection:${index}${suffix}`,kind:'triggered-target',
          element:child,sourceSequencePath:[...event.sourceSequencePath,index]});
      }
      continue;
    }
    if(event.kind==='fixed-pet-form-request'){
      const f=event.element.data.fields,instance=petInstances.get(event.nativePetInstanceId);
      if(!instance||event.targetEntityId!==instance.id||!event.nativeFixedPetPassive)
        throw new Error('固定被动换形请求缺少实际奇波接收者');
      const slot=Object.entries(instance.source.slots).find(([,skill])=>skill.skillId===f.skillID)?.[0];
      const formAvailable=slot!=null&&(instance.source.alternateForms??[]).some(form=>
        form.skillId===f.skillID&&form.requestedSkillIndex===f.subSkillIndex);
      const request={id:event.id,kind:'native-pet-skill-form-request',...pickCnPetOutputIdentity(event),
        actorId:event.actorId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,sourceKey:event.sourceKey,
        slot:event.nativeFixedPetPassive.slot,targetSlot:slot==null?null:Number(slot),targetSkillId:f.skillID,
        elementId:f.elementConfigId,formIndex:f.subSkillIndex,durationMs:f.duration,formAvailable,
        causeEventId:event.fixedPetTriggerEventId};
      journal.push(request);
      if(formAvailable)petSkillIndexRequests.push(request);
      continue;
    }
    if(event.kind==='triggered-target'){
      if(event.targetId!==scenario.enemy.id||!Number.isSafeInteger(event.nativeSkillId))throw new Error('伤后追加元素需要实际敌方目标与来源技能');
      const s=event.element.source,key=`${s.assetPath}|${s.localId}`,elementId=event.element.data.fields.elementConfigId;
      const target={...event,skillId:event.nativeSkillId,targetAdmitted:true,battleTimeSeconds:event.timeMs/1000,
        recoveryIdsBySource:{[key]:String(elementId)},targetElements:[{resolved:true,sourceKey:key,elementId,type:s.type}]};
      triggeredTargetEvents.push(target);enqueue({...target,kind:'target-execution'});continue;
    }
    if(event.kind==='target-execution'){
      if(!event.targetAdmitted)continue;
      if(!sourceLightEnabled){
        for(const [index,ref]of event.targetElements.entries())if(ref.type==='ConfigTDamageElementParams')
          enqueue({id:`${event.id}:owner-damage-probe:${index}`,kind:'owner-damage-probe',actorId:event.actorId,actionId:event.actionId,
            timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,index],sourceEvent:event,ref,index});
        continue;
      }
      for(const [index,ref]of event.targetElements.entries()){
        const sourceSequencePath=[...event.sourceSequencePath,index];
        // A native callback can fall between two leaves of one injection.
        if(orderedTargetState)enqueue({...event,kind:'ordered-target-element',ref,index,sourceSequencePath});
        else if(ref.type==='ConfigTDamageElementParams')admitTargetDamage({...event,sourceSequencePath},ref,index);
      }
      continue;
    }
    if(event.kind==='ordered-target-element'){
      const {ref,index,...sourceEvent}=event;
      if(ref.type==='ConfigTDamageElementParams')admitTargetDamage(sourceEvent,ref,index);
      else if(!event.clockHandledFreezeSources?.includes(ref.sourceKey)){
        const element=nodes.get(ref.sourceKey);
        if(!ref.resolved||element?.data.fields.elementConfigId!==ref.elementId||element.source.type!==ref.type)
          throw new Error('有序目标元素缺少实际来源');
        orderedTargetState.inject({...sourceEvent,id:`${event.id}:element:${index}`,elementIndex:index},element);
      }
      continue;
    }
    if(event.kind==='owner-damage-probe'){
      const {sourceEvent,ref,index}=event,element=nodes.get(ref.sourceKey),f=element?.data.fields,p=f?.formulaParams?.fields;
      const candidate={...sourceEvent,eventType:2,skillId:sourceEvent.nativeSkillId??sourceEvent.skillId,elementId:ref.elementId,tags:f?.types,
        sourceSequencePath:[...sourceEvent.sourceSequencePath,index,1]};
      candidate.hasSelfElement=id=>{const parameters=Array(26).fill(0);parameters[12]=id;
        return resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},event:candidate,parameters})>0;};
      const listeners=[...actorSourceListeners.values()].filter(listener=>!listener.runtime.entityDamage&&!listener.runtime.actorDamage&&
        listensToActor(listener,candidate)&&[1,2].includes(listener.runtime.eventType));
      if(!listeners.some(listener=>listener.runtime.matches(sourceTriggerEvent({...candidate,eventType:listener.runtime.eventType},listener.runtime))))continue;
      if(policy.actorSourceEvents.targetAdmissionPolicy!=='constant-one-no-extra-immunity-reference'||
          !ref.resolved||f?.elementConfigId!==ref.elementId||![1,2,3,4,6].includes(f.damageType?.rawValue)||f.snapshot!==false||
          p?.function_1!==1||p.formulaParamValues[6]!==10000||typeof f.ignoreDamageEvent!=='boolean'||!Array.isArray(f.types))
        throw new Error('普通伤害的条件事件仍需来源准入绑定');
      if(!f.ignoreDamageEvent)enqueueDamageEvent({...candidate,kind:'after-damage',id:`${sourceEvent.id}:after-damage:${index}`,hitKey:`${sourceEvent.id}:damage:${index}`,
        sourceKey:ref.sourceKey,targetId:scenario.enemy.id,packetSourceSequencePath:[...sourceEvent.sourceSequencePath,index],
        policy:policy.actorSourceEvents.targetAdmissionPolicy});
      continue;
    }
    if(event.kind==='source-pet-hp-change'){dispatchActorEvent(event);continue;}
    if(event.kind==='actor-element-event'){
      if(event.nativeLossPhase)journal.push({id:event.id,kind:'native-dispel-element-lost',actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:event.elementId,targetEntityId:event.eventTargetActorId,
        nativeLossPhase:event.nativeLossPhase});
      dispatchActorEvent(event);continue;
    }
    if(event.kind==='owner-settlement-receipt'){
      const actor=scenario.actors.find(a=>a.id===event.actorId),panel=actor?.cnCultivationAttributes??actor?.cnProtocolAttributes??actor?.cnReferenceAttributes;
      const hp=actorHpBaselines[event.actorId]?.initialHp??actor?.initialHp??panel?.attributes?.find(a=>a.id===5)?.effectiveValue;
      if(!actor||!Number.isFinite(hp))throw new Error('实际结算回执缺少角色在场与生命参考');
      if(event.nativeDefeat)journal.push({id:event.id,kind:'native-settled-defeat-receipt',actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,eventType:event.eventType,nativeDefeat:event.nativeDefeat});
      if(event.eventType===25&&event.criticalOutcome===true&&event.damage?.mode!=='overlimit')
        for(const state of abyssTriggerStates)
          if(state.chain.triggerKind==='critical')fireAbyssTrigger(state,event,'critical');
      dispatchActorEvent({...event,holderAlive:hp>0,holderInField:inFieldActors.has(event.actorId)});continue;
    }
    if(event.kind==='before-damage'){
      dispatchActorEvent({...event,eventType:1});continue;
    }
    if(event.kind==='after-damage'){
      sourceDamageEvents.push(event);
      if(event.critical===true||event.criticalOutcome===true||event.damage?.critical===true)
        for(const state of abyssTriggerStates)
          if(state.chain.triggerKind==='critical')fireAbyssTrigger(state,event,'critical');
      const hasNativeOverlimitContext=isCnAbyssOverlimitHit(event);
      if(hasNativeOverlimitContext)
        for(const state of abyssTriggerStates)
          if(state.chain.triggerKind==='element-overdrive'&&
            (!state.chain.overdriveElementIds?.length||state.chain.overdriveElementIds.includes(event.elementId)))
            fireAbyssTrigger(state,event,'element-overdrive');
      dispatchActorEvent({...event,eventType:2});
      for(const listener of sourceLightEnabled?[]:afterDamageListeners.values()){
        if(listener.actorId!==event.actorId||!before(listener,event.timeMs,event.sourceSequencePath)||
            event.timeMs>=listener.endMs||!listener.profile.tags.every(tag=>event.tags.includes(tag)))continue;
        for(const [index,child]of listener.profile.children.entries())enqueue({...listener,kind:'buff',element:child,
          id:`${listener.id}:after:${event.hitKey}:${index}`,timeMs:event.timeMs,randomSample:eventSample(),propertyChildSamples:{},
          sourceSequencePath:[...event.sourceSequencePath,index],causedByHitKey:event.hitKey});
        journal.push({id:`${listener.id}:after:${event.hitKey}`,kind:'native-after-damage-marker',actorId:listener.actorId,
          actionId:listener.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          elementId:listener.element.data.fields.elementConfigId,causedByHitKey:event.hitKey,
          damageElementId:event.elementId,injectedElementIds:listener.profile.children.map(child=>child.data.fields.elementConfigId),
          effectName:listener.profile.children.map(child=>child.data.fields.elementNameVS?.value??'Buff').join('、'),
          policy:listener.profile.policy});
      }
      continue;
    }
    if(event.kind==='counter-dispel'){
      const f=event.element.data.fields,targets=(f.elementDataList??[]).filter(ref=>!ref.null).map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`));
      if(targets.some(target=>!target))throw new Error('来源驱散目标未解析');
      const p=f.formulaParams.fields;
      const admission=event.admittedDirectDispel?{admitted:event.admitted}:
        evaluateCnElementProbability({probability:evaluate(event,p.function_1,p.formulaParamValues).value,randomSample:event.randomSample});
      const marker=event.nativeMarkerEvent;
      const markerTimer=event.sourceTimeTrigger?.policy==='source-owner-time-loop-marker-dispel-reference';
      // The owner listener can react to an acquisition caused by an ally.
      // Attribute the effect to the passive and retain the real cause in the journal.
      const dispelActionId=(marker||markerTimer)&&!scenario.actions.some(a=>a.id===event.actionId&&a.actorId===event.actorId)?null:event.actionId;
      const result=compileCnCounterDispels({scenario,events:[{...event,actionId:dispelActionId,build:scenario.build,admitted:admission.admitted,targets}],
        allowCoverBuffs:true,allowCoverProperties:true,allowCoverTriggers:true,allowPassiveSources:!!marker||markerTimer});
      if(result.unhandled.length)throw new Error('来源元素失去事件的驱散目标尚未接入');
      for(const removal of result.triggerRemovals??[]){
        const key=`${removal.actorId}|${removal.sourceKey}`;
        const removed={actor:closeActorSourceListener(key,event),beforeSkill:beforeSkillListeners.delete(key),afterDamage:afterDamageListeners.delete(key)};
        expiryApplications.delete(`${removal.actorId}|cn-native-counter:${removal.sourceKey}`);
        journal.push({...removal,id:`${event.id}:listener-remove:${removal.elementId}`,actionId:event.actionId,
          kind:'native-source-listener-dispel',effectName:nodes.get(removal.sourceKey)?.data.fields.elementNameVS?.value,
          removed,policy:'source-specific-cover-trigger-all-layers'});
      }
      skillIndexEvents.push(...result.skillIndexResets);
      const lostBuffs=new Map();
      if(actorSourceEnabled)for(const command of result.commands){
        const identity=command.sourceIdentity,element=nodes.get(`${identity.targetAsset}|${identity.targetLocalId}`);
        if(command.operation!=='remove'||element?.source.type!=='ConfigTBuffElementParams')continue;
        const active=resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:command.targetId,calculatorOnly:true,
          settlingSourceSequencePath:command.sourceSequencePath}).find(effect=>effect.effectId===command.effectId);
        if(active)lostBuffs.set(`${command.targetId}|${command.effectId}`,{command,element,targetActorId:active.sourceActorId});
      }
      commands.push(...result.commands);layerCommands.push(...result.commands);
      for(const command of result.commands){
        const identity=command.sourceIdentity,element=nodes.get(`${identity.targetAsset}|${identity.targetLocalId}`);
        if(element?.source.type==='ConfigTBuffElementParams'){
          const key=`${command.targetId}|${command.effectId}`;
          buffCommands.push(command);clearOwned(key,{...event,actorId:command.targetId,sourceSequencePath:command.sourceSequencePath});expiryApplications.delete(key);
        }
        if(element?.source.type==='ConfigTChangePropertyElementParams')expiryApplications.delete(`${command.targetId}|${command.effectId}`);
      }
      // ImmuneElement.DecreaseLayer marks free; AliveElementSystem emits
      // AfterLostElement in its native late phase. An absent target emits none.
      for(const {command,element,targetActorId}of lostBuffs.values()){
        const clock=policy.updateClock,actorIndex=scenario.actors.findIndex(actor=>actor.id===command.targetId);
        if(clock?.policy!=='source-unscaled-grid-reference'||!Number.isSafeInteger(clock.stepMs)||actorIndex<0)throw new Error('驱散失去事件需要原生元素更新时钟');
        let tick=Math.ceil(event.timeMs/clock.stepMs);
        if(tick*clock.stepMs===event.timeMs&&compareSourceSequencePaths(event.sourceSequencePath,[tick,4,actorIndex,1])>=0)tick++;
        const timeMs=tick*clock.stepMs;
        if(timeMs>scenario.time.durationMs)continue;
        enqueue({...event,id:`${command.id}:after-lost`,kind:'actor-element-event',actorId:command.targetId,timeMs,eventType:12,
          elementId:element.data.fields.elementConfigId,eventTargetActorId:targetActorId,
          sourceSequencePath:[tick,4,actorIndex,1,expiryOrdinal++],nativeLossPhase:'after-native-element-update'});
      }
      journal.push(...result.journal.map(row=>({...row,kind:'native-counter-dispel',actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,targetEntityId:event.targetEntityId??event.actorId,sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,
        elementIds:targets.map(target=>target.data.fields.elementConfigId),...(marker?{nativeMarkerEvent:marker}:{}),
        ...(event.nativeDamageChainEvent?{nativeDamageChainEvent:event.nativeDamageChainEvent}:{})})));
      timeline=null;continue;
    }
    if(event.kind==='shield'){
      // ShieldElement.Parse overrides the raw isLasting flag to true.
      const f=event.element.data.fields,p=f.formulaParams?.fields,s=event.element.source;
      if(sharedShieldSource(event.element)){
        const player=requireSourcePlayer(event.actorId),overlying=supportsCnNativeOverlyingTeamShield(event.element,scenario.build),
          key=`${s.assetPath}|${s.localId}`,old=playerShieldInstances.get(key),refresh=overlying&&old?.active;
        if(event.effectTargetType===100&&event.targetEntityId!==player.id)
          throw new Error('公测共享盾缺少实际 Player 接收者');
        const current=controlledAt(event),targetId=refresh?old.targetActorId:current;
        if(!targetId||!overlying&&binding.playerControlState&&targetId!==event.actorId)
          throw new Error('共享盾的实际主控受盾者尚未接入');
        // ShieldElement.Combine evaluates the already registered instance, with
        // its original source/level and the currently attached Hero as Target.
        const original=refresh?old.sourceEvent:event,parameters=original.element.data.fields.formulaParams.fields;
        const calculate=id=>{const formula=binding.formulas.find(row=>row.id===id);if(!formula)throw new Error('共享盾原生公式缺失');
          return evaluateCnNativeFormula({program:formula,parameters:parameters.formulaParamValues,resolveProperty:item=>{
            if(overlying&&item.typeInt===5&&item.customInt===0&&item.prefix===1&&item.isFilter===0){
              if(id===108&&item.targetType===2)return actorProperty({...event,actorId:targetId},5);
              if((id===305||id===263)&&item.targetType===1)return actorProperty({...event,actorId:original.actorId},5);
            }
            if(item.targetType===3&&item.typeInt===3&&item.customInt===4&&item.prefix===1&&item.isFilter===0){
              const base=shieldPermanentProperty(original.actorId,3);
              if(!Number.isFinite(base))throw new Error('共享盾Source常驻防御未解析');return base;
            }
            throw new Error('共享盾容量公式操作数尚未接入');
          }});};
        const capacity=calculate(p.function_1),lifetime=calculate(p.function_2),forever=[-1,114514].includes(lifetime.value);
        if(!Number.isSafeInteger(lifetime.value)||!forever&&lifetime.value<0||!Array.isArray(f.shieldParams)||!f.shieldParams.length||f.shieldParams.length!==1&&f.shieldParams.length%2)
          throw new Error('共享盾寿命或类型过滤未解析');
        const life=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:forever?-1:lifetime.value,clock:policy.updateClock});
        const propertyValues=Object.fromEntries([122,123,124].map(id=>[id,actorProperty({...event,actorId:id===122?original.actorId:targetId},id)/10000]));
        const {amount,amountRawQ16}=resolveCnShieldCapacity({capacity:capacity.value,propertyValues});
        const instanceId=refresh?old.instanceId:`${event.id}:instance`;
        const record=(count,path,recordInstanceId=instanceId)=>playerShieldHistory.push({id:`${event.id}:count:${count}`,playerId:player.id,actorId:event.actorId,
          actionId:event.actionId,elementId:f.elementConfigId,instanceId:recordInstanceId,timeMs:event.timeMs,sourceSequencePath:path,count});
        const payloadIdentity=overlying?{targetActorId:targetId,sourceActorId:original.actorId,
          ...(original.levelBinding?{levelBinding:original.levelBinding}:{}),
          ...(original.loadoutActivation?{effectName:original.loadoutActivation.displayName}:{} )}:{};
        if(refresh){
          if(!old.physical||!old.shield||!forever)throw new Error('叠加盾需要同一有效永久共享盾实例');
          const maximumFormula=calculate(f.combineMaxShieldFuncId),maximum=Math.trunc(maximumFormula.value),before=old.shield.remaining;
          if(!Number.isSafeInteger(maximum)||maximum<=0||maximum>2147483647)throw new Error('共享盾叠加上限公式无效');
          // Combine refreshes the physical sort deadline to BaseElement.endTime
          // (now + 1s for forever); it does not make a new shield or emit GotShield.
          const nativeEndTimeQ16=qFromFloat(Math.fround(Math.fround(event.timeMs/1000)+1)).toString();
          const remaining=Math.min(before+amount,maximum);
          shieldEvents.push({id:event.id,operation:'overlie',targetKind:'actor',targetId,timeMs:event.timeMs,
            sourceSequencePath:[...event.sourceSequencePath,3],shieldId:old.physicalId,added:amount,maximum,nativeEndTimeQ16});
          old.shield={...old.shield,remaining,nativeOrder:{...old.shield.nativeOrder,endTimeQ16:nativeEndTimeQ16}};
          record(1,[...event.sourceSequencePath,1]);
          enqueue({...event,id:`${event.id}:after-get`,kind:'actor-element-event',receiverKind:'player',eventType:10,elementId:f.elementConfigId,
            elementSourceActorId:original.actorId,sourceSequencePath:[...event.sourceSequencePath,4]});
          journal.push({id:event.id,kind:'native-source-player-shield',operation:'overlie',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
            sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,playerId:player.id,instanceId,amount:remaining,amountRawQ16,
            requestedAddition:amount,addedAmount:remaining-before,maximum,maximumFormula,capacity,lifetime,propertyValues,lifetimeReference:life.reference,
            nativeCombineType:4,sourceCombineNumber:f.combineNumber,...payloadIdentity});continue;
        }
        if(old?.active){
          old.active=false;
          shieldEvents.push({id:`${event.id}:replace-old`,operation:'remove',targetKind:'actor',targetId:old.targetActorId??event.actorId,
            timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,0],shieldId:old.physicalId??old.instanceId});
          record(0,[...event.sourceSequencePath,0],old.instanceId);
        }
        const ordinal=++shieldOrdinal;
        const nativeTotal=Math.fround(qToNumber(qDiv(qFromInt(forever?114514:lifetime.value),qFromInt(1000))));
        const all=f.shieldParams.length===1,sourceIdentity={asset:s.assetPath,localId:s.localId,elementId:f.elementConfigId,
          nativeExecutorKind:'player',nativeExecutorId:player.id,
          ...(overlying?{nativeCombineType:4,sourceCombineNumber:f.combineNumber}:{nativeCombineType:1,combineMaximum:1})};
        shieldEvents.push({id:event.id,operation:'grant',targetKind:'actor',targetId,timeMs:event.timeMs,
          sourceSequencePath:[...event.sourceSequencePath,3],combineMode:'cover',shield:{id:instanceId,kind:'value',remaining:amount,
            nativeOrder:{endTimeQ16:qFromFloat(Math.fround(Math.fround(event.timeMs/1000)+nativeTotal)).toString(),elementId:f.elementConfigId,instanceId:ordinal},
            damageTypes:all?[-1]:f.shieldParams.filter((_,index)=>index%2===0),elementTypes:all?[-1]:f.shieldParams.filter((_,index)=>index%2===1),sourceIdentity}});
        record(1,[...event.sourceSequencePath,1]);
        playerShieldInstances.set(key,{instanceId,active:true,physical:true,physicalId:instanceId,targetActorId:targetId,
          shield:shieldEvents.at(-1).shield,nativeTotal,sourceEvent:event});
        if(life.reference.expiresAtMs!=null)enqueue({...event,id:`${event.id}:expiry`,kind:'source-player-shield-expiry',key,instanceId,
          timeMs:life.reference.expiresAtMs,sourceSequencePath:[Math.floor(life.reference.expiresAtMs/policy.updateClock.stepMs),4,0,2,ordinal]});
        enqueue({...event,id:`${event.id}:got-shield`,kind:'actor-element-event',eventType:40,elementId:f.elementConfigId,
          actorId:targetId,selfEntityId:targetId,targetEntityId:targetId,elementSourceActorId:original.actorId,
          acquisitionDelivery:'shared-shield-grant',shieldInstanceId:instanceId,sourceSequencePath:[...event.sourceSequencePath,2]});
        enqueue({...event,id:`${event.id}:after-get`,kind:'actor-element-event',receiverKind:'player',eventType:10,elementId:f.elementConfigId,sourceSequencePath:[...event.sourceSequencePath,4]});
        journal.push({id:event.id,kind:'native-source-player-shield',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,playerId:player.id,instanceId,amount,amountRawQ16,capacity,lifetime,
          propertyValues,lifetimeReference:life.reference,...(overlying?{operation:'grant',nativeCombineType:4,sourceCombineNumber:f.combineNumber,...payloadIdentity}:
            {nativeCombineType:1,combineMaximum:1})});continue;
      }
      const petShield=['source-pet-direct-own-reference','source-pet-bullet-contact-reference','source-pet-v2-contact-reference'].includes(event.receiverPolicy)&&
        petInstances.has(event.nativePetInstanceId)&&
        event.selfEntityId===event.nativePetInstanceId&&event.sourceEntityId===event.nativePetInstanceId;
      if(policy.actorSourceEvents?.shieldPolicy!=='source-permanent-cover-no-incoming-reference'||!supportsCnCoverValueShield(event.element))
        throw new Error('本人来源护盾形态尚未绑定');
      const targetId=petShield?event.targetEntityId:event.actorId,attackerId=petShield?event.selfEntityId:event.actorId;
      const petReceiver=petInstances.has(targetId);
      const calculate=id=>{const formula=binding.formulas.find(formula=>formula.id===id);if(!formula)throw new Error('护盾原生公式缺失');
        return evaluateCnNativeFormula({program:formula,parameters:p.formulaParamValues,resolveProperty:item=>{
          const permanentSource=petShield&&isSourceBaseAttributeOperand(item);
          if(![1,...(petShield?[2,3]:[])].includes(item.targetType)||item.prefix!==1||item.isFilter!==0||
            item.typeInt<1||item.customInt!==0&&!permanentSource)
            throw new Error('护盾公式属性操作数尚未绑定');
          if(permanentSource)return resolveProperty({item,event,parameters:p.formulaParamValues});
          return actorProperty({...event,actorId:item.targetType===2?targetId:attackerId},item.typeInt);
        }});};
      const capacity=calculate(p.function_1),lifetime=calculate(p.function_2);
      const life=petShield?resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:lifetime.value,clock:policy.updateClock}):null;
      if(!petShield&&lifetime.value!==-1)throw new Error('本人来源护盾当前需要原生永久寿命');
      const propertyValues=Object.fromEntries([122,123,124].map(id=>[id,
        actorProperty({...event,actorId:id===122?attackerId:targetId},id)/10000]));
      const {amount,amountRawQ16}=resolveCnShieldCapacity({capacity:capacity.value,propertyValues});
      const shieldInstanceId=`${event.id}:instance`,needGotShield=acquisitionEventTypes.has(40);
      const petIdentity=petShield?{nativePetCastId:event.nativePetCastId,nativePetInstanceId:event.nativePetInstanceId,
        nativeShieldInstanceId:shieldInstanceId,attackerEntityId:attackerId}:null;
      const all=f.shieldParams.length===1,sourceIdentity={asset:s.assetPath,localId:s.localId,elementId:f.elementConfigId,...petIdentity};
      const nativeTotal=Math.fround((lifetime.value===-1?114514:lifetime.value)/1000);
      const nativeOrder={endTimeQ16:qFromFloat(Math.fround(Math.fround(event.timeMs/1000)+nativeTotal)).toString(),
        elementId:f.elementConfigId,instanceId:++shieldOrdinal};
      const receiverEvent=petShield?{...event,actorId:targetId,selfEntityId:targetId,receiverKind:petReceiver?'pet':'hero'}:event;
      if(needGotShield)enqueue({...receiverEvent,id:`${event.id}:got-shield`,kind:'actor-element-event',eventType:40,elementId:f.elementConfigId,
        selfEntityId:targetId,elementSourceActorId:event.sourceEntityId??event.actorId,acquisitionDelivery:'personal-shield',
        shieldInstanceId,sourceSequencePath:[...event.sourceSequencePath,0]});
      shieldEvents.push({id:event.id,operation:'grant',targetKind:'actor',targetId,timeMs:event.timeMs,
        sourceSequencePath:needGotShield?[...event.sourceSequencePath,1]:event.sourceSequencePath,combineMode:'cover',shield:{id:shieldInstanceId,kind:'value',remaining:amount,
          damageTypes:all?[-1]:f.shieldParams.filter((_,index)=>index%2===0),elementTypes:all?[-1]:f.shieldParams.filter((_,index)=>index%2===1),
          sourceIdentity,nativeOrder}});
      const command=admit({id:event.id,effectId:`cn-native-counter:${s.assetPath}|${s.localId}`,effectName:f.elementNameVS?.value,
        operation:'apply',timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,sourceActionId:event.actionId,
        sourceActorId:event.actorId,targetKind:'actor',targetId,sourceSequencePath:event.sourceSequencePath,
        stackMode:'replace',maxStacks:1,stackDelta:1,modifiers:[],tags:['cn-native-shield'],sourceStatus:'verified-battle-effect-generated',
        generatedVerified:true,appliedToCalculators:true,sourceIdentity:{...sourceIdentity,targetAsset:s.assetPath,targetLocalId:s.localId,
          sourceSequencePath:event.sourceSequencePath,sameFrameVisibility:'strict-source-sequence'}},{lifetime:life?.reference},event);
      commands.push(command);buffCommands.push(command);timeline=null;
      enqueue({...receiverEvent,kind:'actor-element-event',id:`${event.id}:after-get`,elementId:f.elementConfigId,eventType:10,
        sourceSequencePath:[...event.sourceSequencePath,needGotShield?2:1]});
      journal.push({id:event.id,kind:'native-source-shield',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,targetEntityId:targetId,amount,amountRawQ16,capacity,lifetime,propertyValues,
        ...(petIdentity?{...petIdentity,lifetimeReference:life.reference}:{}),causedByHitKey:event.causedByHitKey});continue;
    }
    if(event.kind==='source-player-shield-expiry'){
      const current=playerShieldInstances.get(event.key);
      if(!current?.active||current.instanceId!==event.instanceId)continue;
      current.active=false;
      playerShieldHistory.push({id:event.id,playerId:sourcePlayer.id,actorId:event.actorId,actionId:event.actionId,
        elementId:event.element.data.fields.elementConfigId,instanceId:event.instanceId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,count:0});
      if(current.physical)shieldEvents.push({id:event.id,operation:'remove',targetKind:'actor',targetId:current.targetActorId??event.actorId,timeMs:event.timeMs,
        sourceSequencePath:[...event.sourceSequencePath,1],shieldId:current.physicalId??event.instanceId});
      enqueue({...event,id:`${event.id}:after-lost`,kind:'actor-element-event',receiverKind:'player',eventType:12,
        elementId:event.element.data.fields.elementConfigId,sourceSequencePath:[...event.sourceSequencePath,2]});continue;
    }
    if(event.kind==='consume-pack'){
      if(!['source-wind-thunder-pack-reference','source-shared-common-pack-reference'].includes(policy.sourceConsumePacks?.policy))throw new Error('通用印记包缺少共享资源策略');
      const f=event.element.data.fields,p=f.formulaParams?.fields;
      const suppressedPassiveSkillIds=policy.sourceConsumePacks.suppressedPassiveSkillsByActor?.[event.actorId]??[];
      const targetCheck=policy.sourceConsumePacks.targetChecksPolicy==='source-executed-target-common-check-reference'&&
        supportsCnTargetCommonMarkCheck(event.element,binding.formulas,nodes);
      const petBulletPack=event.receiverPolicy==='source-pet-bullet-executed-targets-reference';
      if(petBulletPack&&(!petInstances.has(event.nativePetInstanceId)||event.selfEntityId!==event.nativePetInstanceId||
          event.sharedInventoryActorId!==event.actorId||!supportsCnPetBulletCommonMarkPack(event.element,binding.formulas,nodes)))
        throw new Error('奇波弹体印记包缺少实际奇波与所属玩家');
      if(petBulletPack)requireSourcePlayer(event.sharedInventoryActorId);
      const sourceConsumption=policy.sourceConsumePacks.consumptionPolicy==='source-common-consumption-reference'&&
        (petBulletPack||supportsCnSourceCommonConsumption(event.element,binding.formulas,nodes,suppressedPassiveSkillIds));
      if((targetCheck||sourceConsumption)&&(typeof event.targetAdmitted!=='boolean'||
          !['source-own-executed-targets-reference','source-item-executed-targets-reference','source-pet-bullet-executed-targets-reference'].includes(event.receiverPolicy)))throw new Error('目标型检查缺少本轮实际执行目标');
      const condition=evaluate(event,p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      const petOrigin=petBulletPack?pickCnPetOutputIdentity(event):{};
      if(!admission.admitted){journal.push({...petOrigin,id:event.id,kind:'native-consume-pack',actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,condition,admission});continue;}
      let inventory,result;
      const readCount=id=>{
          const parameters=Array(26).fill(0);parameters[12]=id;
          // ConsumePackElement explicitly resolves an Item's owner Player;
          // checkTarget does not change this shared-stock query in mode 0.
          const stockEvent=event.sharedInventoryActorId?{...event,selfEntityId:event.sharedInventoryActorId}:event;
          return resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},event:stockEvent,parameters});
      };
      try{
        if(targetCheck||sourceConsumption){result=resolveCnSourceConsumePack({element:event.element,resolveCount:readCount,canConsume:event.canConsume,admitted:admission.admitted,suppressedPassiveSkillIds});inventory=result.inventory;}
        else{inventory=Object.fromEntries(f.elementArr.map(id=>[id,readCount(id)]));
          result=resolveCnSourceConsumePack({element:event.element,inventory,canConsume:event.canConsume,admitted:admission.admitted});}
      }catch(error){
        if(!(targetCheck||sourceConsumption||supportsCnOwnCommonMarkCheck(event.element,binding.formulas))||!error.message.includes('depends on unimplemented Buff effects'))throw error;
        // Earlier unimplemented consumption can change this branch. Preserve
        // that numerical gap without inventing an unspent-stock result.
        unknown.push({...event,elementIds:mutationIds(event.element)});
        unhandled.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          elementId:f.elementConfigId,sourceKey:`${event.element.source.assetPath}|${event.element.source.localId}`,
          type:event.element.source.type,reason:'native-common-check-resource-unimplemented',detail:error.message});
        continue;
      }
      const branchChildren=result.injections.map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`));
      if(branchChildren.some(child=>!child))throw new Error('印记包分支对象未解析');
      if(result.selectedElementId!=null){
        const countOwner=petBulletPack?event.selfEntityId:event.actorId;
        const key=`${countOwner}|${result.selectedElementId}`,rows=consumeCounts.get(key)??[];
        rows.push({timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,count:result.selectedCount});consumeCounts.set(key,rows);
        if(event.summonedItemInstanceId)consumeCounts.set(`${event.summonedItemInstanceId}|${result.selectedElementId}`,rows);
      }
      const sourceIdentity={asset:event.element.source.assetPath,localId:event.element.source.localId};
      const symbol=(elementsById.get(result.selectedElementId)??[]).map(resolveCnCommonStackSource).find(Boolean)?.element??
        (result.selectedElementId===750?'wind':result.selectedElementId===250?'thunder':null);
      if(result.consumedCount){const consumption={...petOrigin,id:`${event.id}:remove`,actorId:event.actorId,actionId:event.actionId,
        element:symbol,count:result.consumedCount,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,0],
        sourceIdentity:{...sourceIdentity,assetPath:sourceIdentity.asset}};
        commonMarkConsumptions.push(consumption);dispatchAccumulatedConsume(consumption,result.selectedCount);
      }
      const children=(targetCheck||sourceConsumption)&&!event.targetAdmitted?[]:branchChildren;
      if(children.some(child=>!child))throw new Error('印记包分支对象未解析');
      const ownCheck=supportsCnOwnCommonMarkCheck(event.element,binding.formulas)&&policy.sourceConsumePacks.ownChecksPolicy==='source-shared-common-check-reference';
      if(ownCheck){
        const receiverId=f.executeTarget===1?event.actorId:event.sourceEntityId;
        if(event.receiverPolicy!=='direct-hero-owner-reference'||receiverId!==event.actorId)throw new Error('共享印记检查缺少实际本人接收者');
        for(const [index,child]of children.entries()){
          const type=child.source.type,path=[...event.sourceSequencePath,1,index],id=`${event.id}:inject:${index}`;
          const childEvent={...event,id,element:child,targetEntityId:receiverId,sourceSequencePath:path,randomSample:eventSample?.(),propertyChildSamples:{}};
          if(type==='ConfigTBuffElementParams'){
            for(const name of ['injectElementDataList','notDelElementDataList'])for(const [ordinal,ref]of (child.data.fields[name]??[]).entries()){
              const source=nodes.get(`${ref.assetPath}|${ref.localId}`);
              if(supportsCnNativeActorPropertySource(source)||supportsCnNativeTrackGroupSource(source)||
                  ['ConfigTSwitchSkillIndexElementParams','ConfigTStackElementParams','ConfigTTriggerElementParams'].includes(source?.source.type))
                childEvent.propertyChildSamples[`${name}:${ordinal}`]=eventSample?.();
            }
            enqueue({...childEvent,kind:'buff'});
          }else if(type==='ConfigTChangePropertyElementParams')enqueue({...childEvent,kind:'property'});
          else if(type==='ConfigTSpElementParams')enqueue({...childEvent,kind:'own-sp'});
          else if(type==='ConfigTLayerControlElementParams')enqueueLayerControl(childEvent);
          else if(type==='ConfigTStackElementParams'){
            const common=resolveCnCommonStackSource(child),p=child.data.fields.formulaParams?.fields;
            if(!common||common.additionalHit&&!sourceLightEnabled)throw new Error('检查型印记包的共享获取尚未接入');
            if(common.additionalHit){enqueue({...childEvent,kind:'common-mark'});continue;}
            const condition=evaluate(childEvent,p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:childEvent.randomSample});
            if(admission.admitted){
              const gain={id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
                sourceSequencePath:path,element:common.element,amount:1,sourceIdentity:child.source,acquisitionKind:'non-consuming-pack-child'};
              commonMarkGains.push(gain);enqueueExistingMarkReceipts(gain);
            }
            journal.push({id,kind:'native-pack-common-acquisition',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
              sourceSequencePath:path,elementId:common.elementId,condition,admission});
          }else throw new Error('检查型印记包的本人载荷尚未接入');
        }
      }
      for(const [index,child]of children.entries()){
        if(ownCheck)break;
        const cf=child.data.fields,path=[...event.sourceSequencePath,1,index],id=`${event.id}:inject:${index}`;
        const commonPayload=sourceConsumption?resolveCnCommonConsumeSource(child,nodes):null;
        if(commonPayload||child.source.type==='ConfigTBuffElementParams'&&[799,299].includes(cf.elementConfigId)){
          const leaf=commonPayload?commonPayload.children.find(node=>node.source.type==='ConfigTDamageElementParams').data.fields.elementConfigId:result.selectedElementId===750?796:296;
          if(commonPayload&&commonPayload.element!==symbol)throw new Error('消耗类型与共同载荷不匹配');
          if(!commonPayload){
          if(cf.elementConfigId!==(symbol==='wind'?799:299)||cf.time!==100||cf.combineType?.rawValue!==1||cf.snapshot!==false||
              cf.formulaParams?.fields?.function_1!==1||cf.formulaParams.fields.formulaParamValues[6]!==10000||
              cf.injectElementDataList?.length||cf.notDelElementDataList?.length!==2||
              cf.notDelElementDataList.some((ref,index)=>ref.assetPath!==`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${index===0?leaf:leaf-2}.asset`||ref.localId!=='0'||ref.null))
            throw new Error('共享印记引爆包来源不匹配');
          }
          const damageOrdinal=commonPayload?.element==='ice'?1:0;
          const sourceProperties=commonPayload&&['thunder','wood','earth','water','dark'].includes(symbol);
          if(sourceProperties){
            let properties=commonPayload.children.slice(1),pathPrefix=[...path,1];
            if(['thunder','wood'].includes(symbol)){
              const trigger=properties[0],tf=trigger?.data.fields,ref=tf?.zeroEffectList?.[0]?.fields?.targetElementUID;
              const property=nodes.get(`${ref?.assetPath}|${ref?.localId}`);
              if(trigger?.source.type!=='ConfigTTriggerElementParams'||tf.triggerType?.rawValue!==1||tf.triggerParam1!==1000||
                  tf.timeExeFirstFrame!==false||tf.zeroEffectList?.length!==1||tf.zeroEffectList[0].fields.targetType?.rawValue!==2||
                  property?.source.type!=='ConfigTChangePropertyElementParams')throw new Error('共同源属性零分支未解析');
              enqueue({...event,id:`${id}:source-property`,kind:'property',element:property,targetEntityId:event.actorId,
                timeMs:event.timeMs,sourceSequencePath:[...pathPrefix,0],randomSample:eventSample?.()});
            }else for(const [ordinal,property]of properties.entries()){
              if(property.source.type!=='ConfigTChangePropertyElementParams')throw new Error('共同目标属性来源未闭合');
              consumePackEvents.push({id:`${id}:target-property:${ordinal}`,actorId:event.actorId,actionId:event.actionId,
                skillId:scenario.actions.find(action=>action.id===event.actionId)?.skillId,timeMs:event.timeMs,
                sourceSequencePath:[...path,ordinal+1],targetAdmitted:true,
                targetElements:[{sourceKey:`${property.source.assetPath}|${property.source.localId}`,resolved:true,
                  elementId:property.data.fields.elementConfigId,type:property.source.type}]});
            }
          }
          if(commonPayload?.element==='ice'){
            const control=commonPayload.children[0],key=`${control.source.assetPath}|${control.source.localId}`;
            consumePackEvents.push({id:`${id}:control`,actorId:event.actorId,actionId:event.actionId,
              skillId:scenario.actions.find(action=>action.id===event.actionId)?.skillId,timeMs:event.timeMs,
              sourceSequencePath:[...path,0],targetAdmitted:true,
              targetElements:[{sourceKey:key,resolved:true,elementId:394,type:control.source.type}]});
          }
          markExecutions.push({...petOrigin,id,actorId:event.actorId,actionId:event.actionId,element:symbol,count:result.selectedCount,
            skillId:petBulletPack?event.skillId:scenario.actions.find(action=>action.id===event.actionId)?.skillId,
            timeMs:event.timeMs,sourceSequencePath:path,sourceIdentity:{...petOrigin,asset:child.source.assetPath,localId:child.source.localId},
            consumedCount:result.consumedCount,consumeElementId:f.elementConfigId,
            ...(symbol==='ice'?{controlSourceBound:true,commonDamageOrdinal:damageOrdinal}:{}),
            ...(sourceProperties?{extraPropertiesSourceBound:true}:{}),
            ...(symbol==='fire'?{timerUpdates:compileCnSourceFireUpdates({scenario,timeMs:event.timeMs,clock:policy.updateClock,
              trigger:commonPayload.children.find(child=>child.data.fields.elementConfigId===198)}),
              countSourcePolicy:'source-latest-consume-record-reference'}:{})});
          if(!petBulletPack&&policy.sourceConsumePacks.damageEventPolicy==='source-common-pack-no-extra-immunity-reference'){
            const source=nodes.get(`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${leaf}.asset|0`),df=source?.data.fields;
            if(source?.source.type!=='ConfigTDamageElementParams'||df.damageType?.rawValue!==10||df.snapshot!==false||
                typeof df.ignoreDamageEvent!=='boolean'||!Array.isArray(df.types)||df.formulaParams?.fields?.function_1!==1||
                df.formulaParams.fields.formulaParamValues[6]!==10000)throw new Error('共同引爆的执行/事件来源不完整');
            if(!df.ignoreDamageEvent)enqueueDamageEvent({kind:'after-damage',id:`${id}:after-damage`,hitKey:`cn-mark:${id}:consumed:${damageOrdinal}`,
              skillId:scenario.actions.find(action=>action.id===event.actionId)?.skillId,
              actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:[...path,damageOrdinal,1],
              packetSourceSequencePath:[...path,damageOrdinal],sourceKey:`${source.source.assetPath}|${source.source.localId}`,
              elementId:leaf,tags:[...df.types],targetId:scenario.enemy.id,
              policy:policy.sourceConsumePacks.damageEventPolicy});
            if(commonPayload?.element==='light'){
              const real=commonPayload.children[1],rf=real.data.fields;
              if(rf.damageType?.rawValue!==6||rf.ignoreDamageEvent!==false||rf.snapshot!==false||!Array.isArray(rf.types))
                throw new Error('光真伤的实际事件来源不完整');
              enqueueDamageEvent({kind:'after-damage',id:`${id}:real-after-damage`,hitKey:`cn-mark:${id}:light-real:1`,
                skillId:scenario.actions.find(action=>action.id===event.actionId)?.skillId,actorId:event.actorId,actionId:event.actionId,
                timeMs:event.timeMs,sourceSequencePath:[...path,1,1],packetSourceSequencePath:[...path,1],
                sourceKey:`${real.source.assetPath}|${real.source.localId}`,elementId:996,tags:[...rf.types],targetId:scenario.enemy.id,
                policy:policy.sourceConsumePacks.damageEventPolicy});
            }
          }
          continue;
        }
        if(!['ConfigTDamageElementParams','ConfigTChangePropertyElementParams',...(sourceConsumption?['ConfigTBuffElementParams','ConfigTSpElementParams']:[])].includes(child.source.type))throw new Error('印记包载荷尚未接入');
        const action=scenario.actions.find(action=>action.id===event.actionId),controlId=event.controlId??sourceReceipts.get(event.receiptId)?.controlId;
        const item=event.summonedItemInstanceId?coffinAgents.get(event.summonedItemInstanceId):null;
        const itemSkill=event.nativeCoffinCastId?coffinCastById.get(event.nativeCoffinCastId):null;
        if((!action&&!(item?.request.actorId===event.actorId&&itemSkill?.skillId===event.skillId))||!Number.isSafeInteger(controlId))
          throw new Error('印记包缺少实际技能与回能实例');
        const targetEvent={id,actorId:event.actorId,actionId:event.actionId,skillId:action?.skillId??itemSkill.skillId,timeMs:event.timeMs,
          battleTimeSeconds:event.timeMs/1000,sourceSequencePath:path,targetAdmitted:true,
          ...(item?{summonedItemInstanceId:event.summonedItemInstanceId,independentInstanceId:event.summonedItemInstanceId,
            nativeCoffinCastId:event.nativeCoffinCastId,selfEntityId:event.selfEntityId,sourceEntityId:event.sourceEntityId}:{}),
          recoveryIdsBySource:Object.fromEntries(objects.map(object=>[`${object.source.assetPath}|${object.source.localId}`,String(controlId)])),
          targetElements:[{sourceKey:`${child.source.assetPath}|${child.source.localId}`,resolved:true,elementId:cf.elementConfigId,type:child.source.type}]};
        consumePackEvents.push(targetEvent);
        if(targetCheck||sourceConsumption)enqueue({...targetEvent,kind:'target-execution'});
      }
      journal.push({...petOrigin,id:event.id,kind:'native-consume-pack',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,inventory,selectedElementId:result.selectedElementId,
        selectedCount:result.selectedCount,consumedCount:result.consumedCount,canConsume:result.canConsume,
        ...(result.suppressedPassiveSkillId?{suppressedPassiveSkillId:result.suppressedPassiveSkillId,suppressionPolicy:result.suppressionPolicy}:{}),
        injectedElementIds:children.map(child=>child.data.fields.elementConfigId),
        ...(targetCheck||sourceConsumption?{hasExecutedTarget:event.targetAdmitted,resolvedBranchElementIds:branchChildren.map(child=>child?.data.fields.elementConfigId),
          executeTarget:0,receiverPolicy:event.receiverPolicy,unreadElementIds:result.unreadElementIds}:{}),
        ...(ownCheck?{executeTarget:f.executeTarget,targetEntityId:event.actorId,receiverPolicy:event.receiverPolicy}:{}),condition,admission});continue;
    }
    if(event.kind==='conditional-selection'){
      const f=event.element.data.fields,p=f.formulaParams?.fields;
      if(f.conditionalSelectionType?.rawValue!==0||!p||!Array.isArray(f.triggerDataList))
        throw new Error('条件选择元素的分支类型尚未接入');
      const condition=evaluate(event,p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      if(!admission.admitted)continue;
      for(const [branchIndex,branch] of f.triggerDataList.entries()){
        const b=branch.fields,mode=b.conditionType?.rawValue;
        if(![0,1,2,3].includes(mode)||!Array.isArray(b.triggerConditionList)||!Array.isArray(b.triggerEffectList))
          throw new Error('条件选择分支来源缺失');
        const checks=b.triggerConditionList.map(condition=>{
          const c=condition.fields;
          if([1,2,5].includes(c.conditionParam1)&&c.conditionParam3===0&&c.conditionParam4===0&&!c.conditionParamList?.length){
            // ConditionalSelectionElement passes its executor as both Self and Target.
            return hasExecutedElement({entityId:event.targetEntityId??event.actorId,elementId:c.conditionParam2,
              timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
          }
          if(c.conditionParam1<5000)throw new Error('条件选择固定操作数尚未绑定');
          return evaluate(event,c.conditionParam2,f.functionParams).value>0;
        });
        const passed=mode===0?checks.every(Boolean):mode===1?checks.some(Boolean):mode===2?checks.every(value=>!value):checks.some(value=>!value);
        journal.push({id:`${event.id}:branch:${branchIndex}`,kind:'native-conditional-selection',actorId:event.actorId,
          actionId:event.actionId,timeMs:event.timeMs,elementId:f.elementConfigId,branchIndex,passed});
        if(!passed)continue;
        for(const [index,effect]of b.triggerEffectList.entries()){
          const ref=effect.fields.targetElementUID,child=nodes.get(`${ref?.assetPath}|${ref?.localId}`);
          if(!ref||ref.null||!child||!eventSample)throw new Error('条件选择目标来源未闭合');
          // TriggerEffect creates the selected child with the selector's
          // executor as attacker, while retaining the original Source.
          const receiver=event.targetEntityId??event.actorId;
          const application={...event,id:`${event.id}:selected:${branchIndex}:${index}`,element:child,
            selfEntityId:receiver,selfHeroGrade:binding.gradeByActor?.[receiver]??(receiver===(event.selfEntityId??event.actorId)?event.selfHeroGrade:0),
            randomSample:eventSample(),sourceSequencePath:[...event.sourceSequencePath,branchIndex,index]};
          if(child.source.type==='ConfigTLayerControlElementParams')enqueueLayerControl(application);
          else{
            if(!supportsCnNativeTrackGroupSource(child))throw new Error('条件选择目标分组来源未闭合');
            enqueue({...application,kind:'track-group'});
          }
        }
        break;
      }
      continue;
    }
    if(event.kind==='initial-element-filter'){
      const s=event.element.source,f=event.element.data.fields;
      const command=admit({id:event.id,effectId:`cn-native-filter:${s.assetPath}|${s.localId}`,
        effectName:f.elementNameVS?.value??String(f.elementConfigId),operation:'apply',timeMs:0,durationMs:scenario.time.durationMs+1,
        sourceActorId:event.actorId,sourceActionId:null,targetKind:'actor',targetId:event.actorId,
        sourceSequencePath:event.sourceSequencePath,stackMode:'replace',maxStacks:1,stackDelta:1,
        sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,modifiers:[],
        tags:['cn-native-filter'],sourceIdentity:{asset:s.assetPath,localId:s.localId,targetAsset:s.assetPath,targetLocalId:s.localId,
          sourceSequencePath:event.sourceSequencePath,filterPolicy:event.profile.policy}}, {},event);
      commands.push(command);layerCommands.push(command);timeline=null;
      journal.push({id:event.id,actorId:event.actorId,timeMs:0,kind:'native-permanent-element-filter',elementId:f.elementConfigId,
        targetElementIds:event.profile.targetElementIds,applied:true});continue;
    }
    if(event.kind==='track-group'){injectTrack(event);continue;}
    if(event.kind==='cooldown'){
      if(!supportsCnOwnCooldownSource({element:event.element,formulas:binding.formulas,playerSharingReference:!!sourcePlayer}))throw new Error('自身或Player共享冷却增量来源尚未接入');
      const f=event.element.data.fields,p=f.formulaParams.fields,condition=evaluate(event,p.function_1,p.formulaParamValues);
      const admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      const amount=admission.admitted?evaluate(event,p.function_2,p.formulaParamValues):null;
      const receiverId=event.targetEntityId??event.actorId;
      if(!scenario.actors.some(actor=>actor.id===receiverId))throw new Error('冷却增量缺少实际英雄接收者');
      const shared=amount&&f.stopSharing===false;
      const player=shared?requireSourcePlayer(receiverId):null,memberIds=player?(teamPlayer?player.actorIds:[player.actorId]):[];
      const receivers=shared?[scenario.actors.find(actor=>actor.id===receiverId),...scenario.actors.filter(actor=>actor.id!==receiverId&&memberIds.includes(actor.id))]:[{id:receiverId}];
      for(const [index,receiver]of receivers.entries()){
        const id=shared?`${event.id}:receiver:${receiver.id}`:event.id,path=shared?[...event.sourceSequencePath,index]:event.sourceSequencePath;
        if(amount)cooldownModifications.push({id,actorId:receiver.id,sourceActorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          sourceSequencePath:path,slot:f.slot,onlyInCooldown:f.slot<0,value:amount.value,proportional:false,
          elementId:f.elementConfigId,levelBinding:event.levelBinding});
        journal.push({id,kind:'native-cooldown-modification',actorId:event.actorId,targetEntityId:receiver.id,actionId:event.actionId,timeMs:event.timeMs,
          elementId:f.elementConfigId,sourceSequencePath:path,admission,condition,amount:amount?.value,slot:f.slot,
          receiverPolicy:shared?'source-player-observed-hero-cooldown-reference':event.receiverPolicy??'source-owner-cooldown-reference'});
      }
      continue;
    }
    if(event.kind==='own-sp'){
      const recovery=binding.ownSpRecovery;
      const soleActorSharingReference=scenario.actors.length===1&&recovery?.sharingPolicy==='single-observed-hero-no-external-allies-reference';
      const sharingActors=resolveCnOwnSpSharingActors({scenario,sourcePlayer,actorId:event.actorId,recovery}),teamSharingReference=sharingActors!=null;
      if(recovery?.policy!=='source-hero-owner-reference'||recovery.ordinaryPolicy!=='source-own-zero-interval-reference'||
          event.targetEntityId!==event.actorId||!Number.isSafeInteger(event.controlId)||event.controlId<0||
          !Number.isFinite(recovery.lockGetTimerSeconds)||!supportsCnOwnSpSource({element:event.element,formulas:binding.formulas,soleActorSharingReference,teamSharingReference}))
        throw new Error('检查包自身回能缺少已接来源与实际接收者');
      const f=event.element.data.fields,p=f.formulaParams.fields;
      // A tagged, instantaneous element is executed by Player and copied.
      // Player has no normal SP pool; only the actual Hero copies recover SP.
      // This is distinct from forwarding a Hero's RecoverSP by sharePercent.
      const localCopy=event.receiverPolicy==='direct-hero-owner-reference'&&f.shareType.rawValue===0&&f.clearType?.rawValue===0&&
        p.function_1===1&&p.formulaParamValues[6]===10000&&
        binding.formulas.find(formula=>formula.id===p.function_2)?.formula.every(item=>item.elementType!==1)?
        planLocalTeamElementCopies(event,f):null;
      const player=localCopy?.player,
        teamSpCopy=player?{id:`${event.id}:team-sp`,playerId:player.id}:null,
        percentageShare=teamSharingReference&&f.shareType.rawValue===2;
      const recipients=localCopy?.copies??(percentageShare?sharingActors:[event.actorId]).map(id=>({id}));
      const enqueueGet=(scope,kind,holder)=>enqueue({...scope,id:`${scope.id}:after-get`,kind:'actor-element-event',eventType:10,
        receiverKind:kind,actorId:kind==='player'?event.actorId:holder,selfEntityId:holder,elementSourceActorId:event.actorId,
        elementId:f.elementConfigId,replicationPolicy:kind==='player'?'source-tagged-sp-player-reference':'source-tagged-sp-hero-copy-reference',
        sourceSequencePath:[...scope.sourceSequencePath,1]});
      if(player){
        const scope={...localTeamReceiver(event,localCopy.original),id:`${teamSpCopy.id}:player`};
        journal.push({id:scope.id,kind:'native-team-sp-player-execution',actorId:event.actorId,targetEntityId:player.id,
          actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:scope.sourceSequencePath,elementId:f.elementConfigId,
          teamSpCopy,reason:'player-has-no-ordinary-sp-pool'});
        enqueueGet(scope,'player',player.id);
      }
      for(const recipient of recipients){
        const receiver=recipient.id,scope=player?{...localTeamReceiver(event,recipient),id:`${teamSpCopy.id}:${receiver}`}:{
          ...event,id:`${event.id}${recipients.length>1?`:receiver:${receiver}`:''}`};
        nativeSpApplications.push({...scope,
          sourceKey:`${event.element.source.assetPath}|${event.element.source.localId}`,grade:event.selfHeroGrade,soleActorSharingReference,
          ...(percentageShare?{teamSharingReference:true,resourceReceiverActorId:receiver,executorGrade:binding.gradeByActor?.[event.actorId]}:{}),
          ...(teamSpCopy?{teamSpCopy,executorBoundReference:true,resourceReceiverActorId:receiver,
            executorGrade:binding.gradeByActor?.[receiver],sourceGrade:event.sourceHeroGrade}:{}),
          recoveryPolicy:teamSpCopy?'source-tagged-hero-sp-copy-reference':'source-own-opaque-control-zero-interval-reference',
          recovery:{id:String(event.controlId),battleTimeSeconds:event.timeMs/1000,intervalMs:0,lockGetTimerSeconds:recovery.lockGetTimerSeconds}});
        if(player)enqueueGet(scope,'hero',receiver);
      }
      journal.push({id:event.id,kind:'native-pack-own-sp',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:event.element.data.fields.elementConfigId,levelBinding:event.levelBinding});
      continue;
    }
    if(event.kind==='single-layer-dispel'){
      const active=resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:event.actorId,calculatorOnly:true,
        settlingSourceSequencePath:event.sourceSequencePath});
      const matches=event.targets.map(target=>{
        const unresolved=unknown.find(entry=>entry.actorId===event.actorId&&before(entry,event.timeMs,event.sourceSequencePath)&&entry.elementIds.has(target.data.fields.elementConfigId));
        if(unresolved)throw new Error(`CN single-layer dispel depends on unresolved source counter state: ${target.data.fields.elementConfigId} at ${event.timeMs}ms (${event.actorId}/${event.actionId}); source ${unresolved.sourceElementId??unresolved.element?.data.fields.elementConfigId??unresolved.sourceKey??unresolved.id} at ${unresolved.timeMs}ms`);
        const effectId=`cn-native-counter:${target.source.assetPath}|${target.source.localId}`;
        return {target,effectId,current:active.find(effect=>effect.effectId===effectId)};
      });
      const maximum=Math.max(0,...matches.map(match=>match.current?.stacks??0)),limit=event.element.data.fields.destroySelf;
      const amount=limit>0?Math.min(maximum,limit):maximum;
      for(const [index,{target,effectId,current}]of matches.entries()){
        const prior=current?.stacks??0,after=Math.max(0,prior-amount),path=[...event.sourceSequencePath,index];
        if(prior>0&&amount>0){
          const command={id:`${event.id}:${index}`,effectId,effectName:target.data.fields.elementNameVS?.value??String(target.data.fields.elementConfigId),
            operation:after>0?'apply':'remove',timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,
            sourceActionId:event.actionId,sourceActorId:event.actorId,targetKind:'actor',targetId:event.actorId,sourceSequencePath:path,
            stackMode:'replace',stackDelta:after||1,maxStacks:target.data.fields.combineNumber,modifiers:[],tags:['cn-native-counter'],
            sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
            sourceIdentity:{asset:event.element.source.assetPath,localId:event.element.source.localId,targetAsset:target.source.assetPath,
              targetLocalId:target.source.localId,sourceSequencePath:path,sameFrameVisibility:'strict-source-sequence'}};
          commands.push(command);layerCommands.push(command);timeline=null;
          if(after===0){
            clearOwned(`${event.actorId}|${effectId}`,{...event,sourceSequencePath:path});
            if(isCnLive35102511Build(scenario.build)&&target.data.fields.elementConfigId===104001132)
              enqueue({...event,id:`${event.id}:${index}:after-lost`,kind:'actor-element-event',elementId:104001132,eventType:12,
                eventTargetActorId:current.sourceActorId,sourceSequencePath:[...path,1]});
          }
        }
        journal.push({id:`${event.id}:${index}`,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:path,
          kind:'native-single-layer-dispel',elementId:target.data.fields.elementConfigId,before:prior,after,amount:Math.min(prior,amount),
          sourceDispelCount:limit,layerPolicy:'native-single-layer-each-match',applied:prior!==after});
      }
      continue;
    }
    if(event.kind==='source-pet-after-skill'||event.kind==='source-pet-before-skill'){
      if(event.kind==='source-pet-before-skill')
        for(const state of abyssTriggerStates)
          if(state.chain.triggerKind==='pet-command')fireAbyssTrigger(state,event,'pet-command');
      dispatchActorEvent(event);continue;
    }
    if(event.kind==='source-actor-after-skill'){
      journal.push({...event,kind:'native-owner-after-skill-event'});
      applyNativeLoadoutCommands(event,loadoutSkillStop.observeSkillStop(event));
      dispatchActorEvent(event);continue;
    }
    if(event.kind==='before-skill'){
      if(abyssTriggerStates.length){
        const controlId=event.action?.source?.controlId;
        const logicRows=binding.skillLogicRows?.filter(row=>row.skillId===controlId)??[];
        const skillTags=logicRows.length===1&&/^\d+(?:\|\d+)*$/.test(String(logicRows[0].skillTag))?
          String(logicRows[0].skillTag).split('|').map(Number):[];
        const resolvedSkillKind=resolveCnAbyssSkillKind({action:event.action,controlId,skillTags});
        const isForeground=(binding.playerControlState?
          resolveCnPlayerControlAt(binding.playerControlState,event.timeMs)?.actorId:
          scenario.actors[0]?.id)===event.actorId;
        for(const [chainIndex,state]of abyssTriggerStates.entries()){
          const {chain,armedUntilByActor,cooldownUntilByActor}=state;
          if(chain.eventType===5&&chain.followUpEventType===5&&skillTags.includes(chain.followUpSkillTag)){
            const armed=armedUntilByActor.get(event.actorId);
            const cdUntil=cooldownUntilByActor.get(event.actorId)??-Infinity;
            if(armed&&event.timeMs>=armed.armedAtMs&&event.timeMs<armed.expiresAtMs&&event.timeMs>=cdUntil){
              const cdLifetime=policy.updateClock?
                resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:chain.cooldownDurationMs,clock:policy.updateClock}):
                {durationMs:chain.cooldownDurationMs,reference:{expiresAtMs:event.timeMs+chain.cooldownDurationMs}};
              const cdExpiresAtMs=cdLifetime.reference?.expiresAtMs??(event.timeMs+chain.cooldownDurationMs);
              const cdTargets=chain.cooldownTarget==='all-heroes'?livingHeroRecipients(null):[event.actorId];
              for(const [heroIdx,heroId]of cdTargets.entries()){
                cooldownUntilByActor.set(heroId,cdExpiresAtMs);
                const cdCmd={id:`abyss-trigger-cd:${chain.cooldownElementId}:${event.actionId}:${heroId}`,
                  effectId:`abyss:${chain.cooldownElementId}`,effectName:`${abyssEnvironment.name}冷却`,
                  operation:'apply',targetKind:'actor',targetId:heroId,sourceActorId:event.actorId,sourceActionId:event.actionId,
                  timeMs:event.timeMs,durationMs:cdLifetime.durationMs??chain.cooldownDurationMs,
                  stackMode:'replace',stackDelta:1,maxStacks:1,clearType:0,
                  sourceSequencePath:[...event.sourceSequencePath,900,chainIndex,1,heroIdx],
                  sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
                  sourceIdentity:{asset:`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${chain.cooldownElementId}.asset`,
                    localId:'0',elementConfigId:chain.cooldownElementId,parentElementId:chain.windowElementId},
                  modifiers:[]};
                commands.push(cdCmd);buffCommands.push(cdCmd);timeline=null;
              }
              if(chain.spEffect){
                const params=[chain.spEffect.amount,0,0,0,0,0,10000,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
                const spElement={
                  source:{assetPath:`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${chain.spEffect.elementId}.asset`,
                    localId:'0',type:'ConfigTSpElementParams'},
                  data:{fields:{elementConfigId:chain.spEffect.elementId,elementType:{rawValue:9},recoverType:{rawValue:0},
                    cdRecoveryType:{rawValue:0},executeTargetType:{rawValue:0},enhanceable:chain.spEffect.enhanceable===true,
                    shareType:{rawValue:chain.spEffect.shareType},recoverTagType:{rawValue:chain.spEffect.recoverTagType??1},
                    petShareType:{rawValue:0},mainPetShareType:{rawValue:0},switchEnergyPointType:{rawValue:0},
                    combineType:{rawValue:3},clearType:{rawValue:0},inheritType:{rawValue:0},snapshot:false,isLasting:false,
                    stopSharing:false,exitBattleClear:false,autoGenerateTags:false,mutuallyExclusiveId:0,stateType:0,maxCount:0,slot:0,
                    types:[9001],cancelWithTags:[],baseIntParams:[1,5],functionParams:params,
                    formulaParams:{fields:{function_1:1,function_2:5,formulaParamValues:params}}}},
                };
                enqueue({id:`abyss-trigger-sp:${chain.spEffect.elementId}:${event.actionId}:${chainIndex}`,
                  kind:'actor-sp',actorId:event.actorId,targetEntityId:event.actorId,actionId:event.actionId,
                  timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,900,chainIndex,0],
                  element:spElement,randomSample:0,selfEntityId:event.actorId,sourceEntityId:event.actorId,
                  selfHeroGrade:binding.gradeByActor?.[event.actorId],sourceHeroGrade:binding.gradeByActor?.[event.actorId]});
              }
              journal.push({id:`abyss-trigger-fire:${chain.windowElementId}:${event.actionId}:${chainIndex}`,
                kind:'native-abyss-trigger-fire',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
                sourceSequencePath:[...event.sourceSequencePath,900,chainIndex,2],
                elementId:chain.windowElementId,spElementId:chain.spEffect?.elementId??null,
                cooldownElementId:chain.cooldownElementId,spAmount:chain.spEffect?.amount??0,
                cooldownExpiresAtMs:cdExpiresAtMs,applied:true});
            }
          }
          if(chain.triggerKind==='skill'&&!chain.followUpEventType){
            const kindMatch=!chain.skillKinds?.length||chain.skillKinds.includes(resolvedSkillKind);
            const tagMatch=!chain.skillTags?.length||chain.skillTags.some(tag=>skillTags.includes(tag));
            const exactTag=chain.skillTag==null||skillTags.includes(chain.skillTag);
            if(kindMatch&&tagMatch&&exactTag&&(!chain.requireForeground||isForeground))
              fireAbyssTrigger(state,event,'skill');
          }
          if(chain.eventType===5&&skillTags.includes(chain.skillTag)&&(!chain.requireForeground||isForeground)){
            const winLifetime=policy.updateClock?
              resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:chain.windowDurationMs,clock:policy.updateClock}):
              {durationMs:chain.windowDurationMs,reference:{expiresAtMs:event.timeMs+chain.windowDurationMs}};
            const expiresAtMs=winLifetime.reference?.expiresAtMs??(event.timeMs+chain.windowDurationMs);
            armedUntilByActor.set(event.actorId,{armedAtMs:event.timeMs,expiresAtMs,sourceActionId:event.actionId,windowElementId:chain.windowElementId});
            journal.push({id:`abyss-trigger-arm:${chain.elementId}:${event.actionId}:${chainIndex}`,
              kind:'native-abyss-trigger-arm',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
              sourceSequencePath:[...event.sourceSequencePath,900,chainIndex,3],
              elementId:chain.elementId,windowElementId:chain.windowElementId,expiresAtMs,applied:true});
          }
        }
      }
      dispatchActorEvent({...event,eventType:5,skillId:event.action.skillId,skillControlId:event.action.source?.controlId,
        battleTimeSeconds:event.timeMs/1000});continue;
    }
    if(event.kind==='before-skill-callback'){
      const listeners=[event.listener];
      const controlId=event.action.source?.controlId;
      const rows=binding.skillLogicRows?.filter(row=>row.skillId===controlId)??[];
      if(rows.length!==1||!/^\d+(?:\|\d+)*$/.test(String(rows[0].skillTag)))
        throw new Error('CN BeforeSkill requires the executed control source skill tags');
      for(const listener of listeners){
          const result=executeSourceTrigger(listener.runtime,{...event,kind:'before-skill',originEventId:listener.origin.id,
          sourceSequencePath:event.sourceSequencePath,
          skillTags:String(rows[0].skillTag).split('|').map(Number),skillId:event.action.skillId,battleTimeSeconds:event.timeMs/1000,
          evaluateTriggerCondition:(id,parameters)=>evaluate({...event,selfEntityId:event.actorId,
            sourceEntityId:listener.origin.sourceEntityId??event.actorId,selfHeroGrade:listener.origin.selfHeroGrade,
            sourceHeroGrade:listener.origin.sourceHeroGrade},id,parameters).value});
        commonMarkGains.push(...result.gains);
        result.gains.forEach(enqueueExistingMarkReceipts);
        for(const injection of result.injections??[]){
          if(!eventSample)throw new Error('原生触发注入需要声明参考随机流');
          const field=injection.element.data.fields,propertyChildSamples={};
          for(const name of ['injectElementDataList','notDelElementDataList'])for(const [index,ref] of (field[name]??[]).entries()){
            const child=nodes.get(`${ref.assetPath}|${ref.localId}`);
            if(supportsCnNativeActorPropertySource(child)||supportsCnNativeTrackGroupSource(child))propertyChildSamples[`${name}:${index}`]=eventSample();
          }
          const kind=injection.element.source.type==='ConfigTBuffElementParams'?'buff':
            injection.element.source.type==='ConfigTTrackGroupSelectElementParams'?'track-group':
            injection.element.source.type==='ConfigTConditionalSelectionElementParams'?'conditional-selection':
            injection.element.source.type==='ConfigTImmuneElementParams'?'single-layer-dispel':'property';
          const targets=kind==='single-layer-dispel'?(field.elementDataList??[]).filter(ref=>!ref.null).map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`)):[];
          if(kind==='single-layer-dispel'&&(!targets.every(Boolean)||!supportsCnSingleLayerDispel(injection.element,targets)))
            throw new Error('施法前驱散载荷尚未接入');
          const child={...listener.origin,...injection,kind,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
            randomSample:eventSample(),propertyChildSamples,...(targets.length?{targets}:{}),selfHeroGrade:listener.origin.selfHeroGrade,sourceHeroGrade:listener.origin.sourceHeroGrade};
          insertQueuedEvent(child);
        }
        journal.push({id:`${event.id}:${listener.elementId}`,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,kind:'native-before-skill-trigger',elementId:listener.elementId,
          applied:result.passed,reason:result.reason,triggerCount:result.triggerCount});
      }
      continue;
    }
    if(event.kind==='accumulated-consume'){
      requireSourcePlayer(event.actorId);
      if((event.targetEntityId??event.actorId)!==event.actorId)throw new Error('累计消耗只接入实际英雄本人记录器');
      const battleLifetime=event.loadoutProgram?.requiresBattleLifecycle===true;
      const life=binding.targetElementState?.battleLifecycleReference;
      if(battleLifetime&&(life?.policy!=='fixed-target-living-source-battle-reference'||life.battleActive!==true||
          life.targetId!==scenario.enemy.id||!life.sourceActorIds?.includes(event.actorId)||fixedScene?.enemyAttacks!==false))
        throw new Error('累计消耗装配需要当前不攻击的固定目标战斗');
      const profile=createCnAccumulatedConsumeProfile({element:event.element,objects,
        sourceSnapshotId:(event.id.startsWith('grade-initial:')||event.id.startsWith('passive:'))?scenario.sourceSnapshot?.id:undefined,
        allHeroReference:event.loadoutActivation?.profile.nativeAccumulatedConsume?.policy==='source-controlled-hero-shared-consume-reference',
        battleLifetime}),
        f=event.element.data.fields,p=f.formulaParams.fields,s=event.element.source;
      if(!profile)throw new Error('累计消耗来源形状尚未接入');
      const condition=evaluate(event,p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      journal.push({id:event.id,kind:'native-accumulated-listener',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,condition,admission});
      if(!admission.admitted)continue;
      const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:f.time,clock:policy.updateClock});
      const command=markerCommand(event,lifetime,{tags:['cn-native-accumulated-consume']});
      commands.push(command);buffCommands.push(command);timeline=null;
      accumulatedListeners.set(`${event.actorId}|${s.assetPath}|${s.localId}`,{origin:event,profile,command,endMs:event.timeMs+lifetime.durationMs});
      continue;
    }
    if(event.kind==='pending-trigger'){
      let admission,condition,pendingReason;
      try{
        const params=event.element.data.fields.formulaParams.fields;
        condition=evaluate(event,params.function_1,params.formulaParamValues);
        admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      }catch(error){pendingReason=error.message;}
      // TriggerElement.BeforeExecute 16249b1..1624a66 checks this chance
      // before registering its event handler. A rejected grade-six listener
      // cannot mutate grade-zero state; an admitted unknown handler still can.
      if(admission&&!admission.admitted){
        journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          kind:'native-trigger-admission',elementId:event.element.data.fields.elementConfigId,applied:false,admission,condition});continue;
      }
      if(admission?.admitted&&registerActorTrigger(event,event.sourceTimerParent??event.sourceDamageChainParent??null))continue;
      const program=event.loadoutProgram,p=event.loadoutActivation?.profile;
      if(program&&p&&[p.nativeSkillProperties,p.nativeFixedSceneEffects,p.nativeAfterGetEffects,p.nativeCriticalProperties,p.nativeDamageProperties].includes(program))
        throw new Error('已绑定的装配图缺少原生监听或载荷执行能力');
      const timedCast=admission?.admitted&&event.actionId!=null&&(event.targetEntityId??event.actorId)===event.actorId&&scenario.actors.some(actor=>actor.id===event.actorId)?
        resolveCnTimedSkillCastProfile(event.element):null;
      if(timedCast){
        if(policy.updateClock?.policy!=='source-unscaled-grid-reference')throw new Error('一次计时转段需要原生更新时钟');
        const tick=(Math.floor(event.timeMs/policy.updateClock.stepMs)+1)*policy.updateClock.stepMs;
        const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:timedCast.durationMs,clock:policy.updateClock});
        if(tick<=scenario.time.durationMs)enqueue({...event,id:`${event.id}:time-once`,kind:'source-timed-skill-cast',timeMs:tick,
          sourceSequencePath:[Math.floor(tick/policy.updateClock.stepMs),4,scenario.actors.findIndex(actor=>actor.id===event.actorId),3,expiryOrdinal++],
          profile:timedCast,timerAcquiredAtMs:event.timeMs,timerEndMs:event.timeMs+lifetime.durationMs});
        journal.push({id:event.id,kind:'native-trigger-admission',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          elementId:event.element.data.fields.elementConfigId,sourceSequencePath:event.sourceSequencePath,applied:true,admission,condition,handler:timedCast.policy});continue;
      }
      const immediateProfile=admission?.admitted&&event.actionId!=null?resolveCnImmediateSkillCastProfile(event.element):null;
      if(immediateProfile){
        const zeroConditionPassed=immediateProfile.conditionElementIds.every(elementId=>hasExecutedElement({entityId:event.actorId,elementId,
          timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath}));
        if(zeroConditionPassed)immediateSkillCasts.push({...event,profile:immediateProfile});
        else{
          // With no event/finish effects this rejected Zero only leaves its
          // ordinary short-lived element; it must remain visible to queries.
          const s=event.element.source,lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,
            totalMs:immediateProfile.durationMs,clock:policy.updateClock});
          const command=admit({id:event.id,effectId:`cn-native-counter:${s.assetPath}|${s.localId}${event.element.data.fields.combineType.rawValue===1?':'+event.id:''}`,
            effectName:event.element.data.fields.elementNameVS?.value,operation:'apply',timeMs:event.timeMs,durationMs:lifetime.durationMs,
            sourceActorId:event.actorId,sourceActionId:event.actionId,targetKind:'actor',targetId:event.actorId,sourceSequencePath:event.sourceSequencePath,
            stackMode:'replace',maxStacks:1,stackDelta:1,modifiers:[],
            tags:['cn-native-counter','cn-native-trigger'],sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
            sourceIdentity:{asset:s.assetPath,localId:s.localId,targetAsset:s.assetPath,targetLocalId:s.localId,
              sourceSequencePath:event.sourceSequencePath,sameFrameVisibility:'strict-source-sequence'}},{lifetime:lifetime.reference},event);
          commands.push(command);layerCommands.push(command);timeline=null;
        }
        journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,kind:'native-trigger-admission',elementId:event.element.data.fields.elementConfigId,
          applied:true,admission,condition,handler:immediateProfile.policy,triggerPhase:'zero',zeroConditionPassed,
          conditionElementIds:immediateProfile.conditionElementIds});continue;
      }
      const skillCastProfile=admission?.admitted&&event.actionId!=null?resolveCnAfterDamageSkillCastProfile(event.element):null;
      if(skillCastProfile){
        skillCastListeners.push({...event,profile:skillCastProfile});
        if(skillCastProfile.targetElementConditionIds?.length){
          const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:skillCastProfile.durationMs,clock:policy.updateClock});
          const command=markerCommand(event,lifetime,{tags:['cn-native-trigger']});
          commands.push(command);buffCommands.push(command);timeline=null;
        }
        journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          sourceSequencePath:event.sourceSequencePath,kind:'native-trigger-admission',elementId:event.element.data.fields.elementConfigId,
          applied:true,admission,condition,handler:skillCastProfile.policy});continue;
      }
      const markerProfile=admission?.admitted&&policy.sourceConsumePacks?.damageEventPolicy==='source-common-pack-no-extra-immunity-reference'?
        resolveCnAfterDamageMarkerProfile(event.element,objects):null;
      if(markerProfile&&eventSample){
        const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:markerProfile.durationMs,clock:policy.updateClock});
        const s=event.element.source,path=event.sourceSequencePath;
        const marker=markerCommand(event,lifetime,{tags:['cn-native-counter','cn-native-trigger']});
        commands.push(marker);buffCommands.push(marker);timeline=null;
        afterDamageListeners.set(`${event.actorId}|${s.assetPath}|${s.localId}`,{...event,profile:markerProfile,endMs:event.timeMs+lifetime.durationMs,order:listenerOrdinal++});
        journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          kind:'native-trigger-admission',elementId:event.element.data.fields.elementConfigId,applied:true,admission,condition,
          handler:markerProfile.policy});continue;
      }
      const runtime=admission?.admitted&&event.actionId==null&&binding.simpleCommonAcquisition?
        createCnBeforeSkillMarkTrigger({element:event.element,objects,formulas:binding.formulas}):null;
      if(runtime){
        beforeSkillListeners.set(`${event.actorId}|${event.sourceKey}`,{actorId:event.actorId,elementId:event.element.data.fields.elementConfigId,runtime,origin:event,order:listenerOrdinal++});
        journal.push({id:event.id,actorId:event.actorId,actionId:null,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
          kind:'native-trigger-admission',elementId:event.element.data.fields.elementConfigId,applied:true,admission,condition});continue;
      }
      unknown.push({...event,elementIds:mutationIds(event.element)});
      unhandled.push({id:event.id,receiptId:event.receiptId,index:event.index,sourceKey:event.sourceKey,actorId:event.actorId,
        actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:event.element.data.fields.elementConfigId,
        type:event.element.source.type,reason:'native-trigger-handler-unimplemented',admission,pendingReason});continue;
    }
    if(event.kind==='native-parent-dispose'){
      clearOwned(event.key,event);expiryApplications.delete(event.key);continue;
    }
    if(event.kind==='native-expiry'||event.kind==='native-source-free'){
      if(expiryApplications.get(event.key)!==event.expectedApplicationId){
        journal.push({id:event.id,applied:false,reason:'superseded-element-expiry'});continue;
      }
      const command={...event.command,id:event.id,operation:'remove',timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,modifiers:[],stackMode:'replace',stackDelta:0,
        sourceIdentity:{...event.command.sourceIdentity,sourceSequencePath:event.sourceSequencePath,elementLifetime:event.lifetime,
          ...(event.clearTrigger?{clearTrigger:event.clearTrigger,clearSourceActorId:event.clearSourceActorId}:{} )}};
      const output=event.behaviorElementKind==='buff'||event.behaviorElementKind==='pending-trigger'?buffCommands:layerCommands;
      commands.push(command);output.push(command);timeline=null;expiryApplications.delete(event.key);
      const shieldId=command.sourceIdentity.nativeShieldInstanceId;
      if(shieldId)shieldEvents.push({id:event.id,operation:'remove',targetKind:'actor',targetId:command.targetId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,shieldId});
      for(const [key,listener]of actorSourceListeners)if(listener.command.id===event.expectedApplicationId)closeActorSourceListener(key,event);
      clearOwned(event.key,event);
      // SpecialStateBehavior.End calls FreeElement(tempId), which directly
      // frees this instance; it does not run BaseElement's natural Lost event.
      if(actorSourceEnabled&&event.kind!=='native-source-free'){
        if(!Number.isSafeInteger(event.elementId))throw new Error('来源到期失去事件缺少实际元素身份');
        const isSharedPlayer=(event.command.sourceIdentity?.teamBuff||event.command.sourceIdentity?.teamProperty)&&event.command.targetId===sourcePlayer?.id;
        enqueue({...event,id:`${event.id}:after-lost`,kind:'actor-element-event',actorId:isSharedPlayer?event.actorId:event.command.targetId,
          ...(isSharedPlayer?{receiverKind:'player'}:{}),
          eventType:12,eventTargetActorId:event.command.sourceActorId,sourceSequencePath:[...event.sourceSequencePath,1]});
      }
      journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
        kind:event.clearTrigger==='source-trigger-counter-complete'?'native-trigger-counter-free':
          event.kind==='native-source-free'?'native-behavior-element-free':['source-native-item-release','source-native-enemy-release'].includes(event.clearTrigger)?'native-owned-property-remove':event.clearTrigger==='source-hero-field-exit'?'native-source-exit-property-clear':'native-element-expiry',
        ...(event.sourcePolicy?{sourcePolicy:event.sourcePolicy}:{}),
        ...(event.clearTrigger?{clearTrigger:event.clearTrigger,sourceActorId:event.clearSourceActorId,switchRequestId:event.switchRequestId}:{}),
        elementId:event.elementId,targetEntityId:event.command.targetId,applied:true,sourceKey:event.command.effectId,lifetime:event.lifetime,
        ...(command.sourceIdentity.teamBuff?{teamBuff:command.sourceIdentity.teamBuff}:{})});continue;
    }
    if(event.kind==='actor-area'){
      const f=event.element.data.fields,s=event.element.source,p=f.formulaParams.fields;
      const areaSource=resolveCnNativeAreaSource(event.element),owned=areaSource?.mode==='stationary-friendly-owned';
      const pet=owned?petInstances.get(event.nativePetInstanceId):null;
      let readTargets;
      if(owned){
        const reference=petRuntime?.areaContactReference;
        if(!pet?.placement||pet.id!==event.sourceEntityId||pet.id!==event.targetEntityId||!Number.isFinite(reference?.groundHeight))
          throw new Error('奇波区域缺少创建者或定点地面参考');
        const ground=transformCnBulletFrameOffset(pet.placement,f.Offset),halfHeight=Math.fround(f.Height*.5);
        const area={kind:'ring',radius:f.Radius,halfHeight,center:{x:ground.x,y:Math.fround(reference.groundHeight+halfHeight),z:ground.z}};
        const mask=BigInt(areaSource.targetMask);
        const candidates=reference.candidates.filter(({kind})=>(mask&(1n<<(kind==='hero'?1n:11n)))!==0n);
        readTargets=({context})=>candidates.filter(candidate=>{
          const visible=candidate.kind==='hero'?inFieldActors.has(candidate.id):
            (petRuntime.report.fieldEvents.findLast(row=>row.nativePetInstanceId===candidate.id&&before(row,context.timeMs,context.sourceSequencePath))?.visible??
              (petInstances.get(candidate.id)?.ownerActorId===initialFieldActor));
          const banish=petRuntime.report.banishEvents?.findLast(row=>row.nativePetInstanceId===candidate.id&&before(row,context.timeMs,context.sourceSequencePath));
          if(!visible||banish?.canBeCollided===false)return false;
          if(!candidate.capsules)throw new Error('奇波区域接收者缺少当前登记胶囊');
          return intersectsCnFixedV2ContactArea(area,candidate.capsules);
        }).map(candidate=>candidate.id);
      }else readTargets=()=>Math.hypot(f.Offset.x,f.Offset.z)<=f.Radius?
        [...inFieldActors].filter(id=>scenario.actors.find(actor=>actor.id===id)?.initialHp!==0):[];
      const condition=evaluate(event,p.function_1,p.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
      if(!admission.admitted)continue;
      const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:f.Duration,clock:policy.updateClock});
      const executorId=pet?.id??event.actorId,effectId=`cn-native-area:${s.assetPath}|${s.localId}`,key=`${executorId}|${effectId}`;
      clearOwned(key,event);
      const command=markerCommand(event,lifetime,{effectId,tags:['cn-native-area'],targetId:executorId});
      commands.push(command);buffCommands.push(command);timeline=null;
      if(event.nativeBehaviorWindow)releaseAtBehaviorEnd(event,command,lifetime.reference);
      const entry={id:event.id,origin:event,rank:areaOrdinal++,journalIndex:0,agent:null};
      entry.agent=createCnNativeAreaElement({element:event.element,origin:event,queryTargets:query=>({
        policy:'stationary-default-hit-area-overlap-reference',geometryObserved:false,targetIds:readTargets(query)}),
        emit:injection=>{
          const parent={id:entry.id,targetId:injection.targetId,effectId:`${entry.id}:child:${injection.sourceKey}`};
          if(injection.sourceAreaOperation==='clear'){
            clearOwned(`${parent.targetId}|${parent.effectId}`,{...injection,clearTrigger:'source-area-child-clear'});
            return;
          }
          const child=nodes.get(injection.sourceKey),sample=eventSample();
          const next={...event,...injection,element:child,targetEntityId:injection.targetId,parentElementId:f.elementConfigId,
            targetRandomSamples:{0:sample},randomSample:sample,areaGeometryPolicy:'stationary-owner-origin-ground-reference'};
          if(!owned){enqueue({...next,kind:'property'});return;}
          const {element,...levelBinding}=bindCnOwnedElementLevelParameters({element:child,...event.ownedLevelParameters});
          const scoped={...next,element,levelBinding,executorEntityId:injection.targetId};
          if(supportsCnNativeActorPropertySource(element,1,null,false,binding.formulas)){
            enqueue({...scoped,kind:'property',sourceAcquisitionParent:parent});
          }else if(element.source.type==='ConfigTBuffElementParams'){
            enqueue({...scoped,kind:'buff',sourceBuffParent:parent});
          }else if(supportsCnOwnHealingSource({element,formulas:binding.formulas,sourcePermanentMaxHpReference:true})){
            enqueue({...scoped,kind:'actor-heal',healingExecutionPolicy:'source-direct-own-heal-reference'});
          }else throw new Error(`奇波区域子元素 ${element.data.fields.elementConfigId} 未绑定`);
        }});
      entry.id=entry.agent.id;actorAreas.set(key,entry);entry.agent.start(event);flushArea(entry,event);
      entry.schedule=timeMs=>{if(lifetime.expiresAtMs!=null&&timeMs>lifetime.expiresAtMs||timeMs>scenario.time.durationMs)return;
        enqueue({id:`${event.id}:area-update:${timeMs}`,kind:'actor-area-update',actorId:event.actorId,actionId:event.actionId,timeMs,entry,key,
          sourceSequencePath:[Math.floor(timeMs/policy.updateClock.stepMs),4,pet?petElementOrder.get(pet.id):scenario.actors.findIndex(actor=>actor.id===event.actorId),0,entry.rank]});};
      entry.schedule(event.timeMs+policy.updateClock.stepMs);
      enqueue({...event,id:`${event.id}:after-get`,kind:'actor-element-event',eventType:10,elementId:f.elementConfigId,
        sourceSequencePath:[...event.sourceSequencePath,1]});continue;
    }
    if(event.kind==='actor-area-pet-exit'){
      for(const entry of actorAreas.values())if(entry.origin.nativePetInstanceId===event.nativePetInstanceId){
        entry.agent.clear(event);flushArea(entry,event);
      }
      continue;
    }
    if(event.kind==='actor-area-update'){
      if(actorAreas.get(event.key)!==event.entry)continue;
      event.entry.agent.update(event);flushArea(event.entry,event);event.entry.schedule(event.timeMs+policy.updateClock.stepMs);continue;
    }
    if(event.kind==='presentation-fx'){
      if(!supportsCnSourceCameraShake(event.element))throw new Error('相机表现记录需要实际CameraShake来源');
      const controlled=controlledAt(event);
      if(controlled==null)throw new Error('相机表现记录缺少实际前台角色状态');
      const identity=event.independentOwnExecution;
      const admitted=controlled===(identity?.attackerEntityId??event.actorId);
      journal.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,kind:'native-presentation-source',elementId:event.element.data.fields.elementConfigId,
        ...(identity?{...identity,independentInstanceId:event.independentInstanceId}:{}),
        ...(['source-direct-own-all-heroes-reference','source-direct-own-controlling-hero-reference'].includes(event.receiverPolicy)?{targetEntityId:event.targetEntityId,
          executorEntityId:event.executorEntityId,sourceEntityId:event.sourceEntityId,receiverPolicy:event.receiverPolicy}:{}),
        sourceKey:event.sourceKey,presentationKind:'camera-shake',admitted,presentationRendered:false,numericalSideEffects:false,
        controllingActorId:controlled,reason:admitted?'presentation-renderer-unimplemented':'source-attacker-not-controlling'});
      continue;
    }
    if(event.kind==='property'){
      const companionTime=event.sourceTimeTrigger?.policy==='source-companion-time-loop-property-reference';
      const timedProperty=companionTime||event.sourceTimeTrigger?.policy==='source-owner-time-loop-property-reference';
      const preloaded=event.loadoutProgram?.policy===CN_PRELOADED_OWNER_PROPERTY_POLICY;
      const sourceExit=event.loadoutActivation?.profile.sourceLifetimeReference?.policy==='source-owner-clear-flags-reference';
      if(companionTime&&!petInstances.has(event.nativeCompanionReceiver))throw new Error('周期属性缺少实际奇波实例');
      if(executeLocalTeamProperty(event)!==null)continue;
      const result=compileCnNativeActorPropertyInjection({scenario,element:event.element,layerCount:1,index:0,
        event:{...event,targetRandomSamples:{0:event.randomSample}},evaluate:(id,parameters)=>evaluate(event,id,parameters),clock:policy.updateClock,effectTimeline:effects(),
        ...(event.receiverPolicy==='source-pet-direct-own-reference'&&
            [publicBetaRoster.sourceSnapshotId,CN_LIVE_35102511_SOURCE_ID].includes(scenario.sourceSnapshot?.id)?
          {readElementalMask,readActiveSkillTags,formulas:binding.formulas}:{}),
        sourceExitReference:event.liveChiyoLayerLoss?CN_LIVE_ACTOR_BATTLE_CLEAR_POLICY:
          companionTime?CN_COMPANION_EXECUTOR_CLEAR_POLICY:event.nativeSwitchEnter?CN_SWITCH_BATTLE_CLEAR_POLICY:
          event.nativeDamageProperty&&event.element.data.fields.clearType?.rawValue===66?CN_OWNER_DAMAGE_BATTLE_CLEAR_POLICY:
          event.nativeSkillBattleClear?CN_SKILL_BATTLE_CLEAR_POLICY:
            event.loadoutProgram?.requiresBattleLifecycle&&event.causedByConsumptionId?CN_OWNER_CONSUME_BATTLE_CLEAR_POLICY:
            petBattleProperty(event)?CN_PET_BATTLE_CLEAR_POLICY:sourceExit});
      if(preloaded&&result.journal.admission?.probability!==1)
        throw new Error('开场常驻属性需要实际拥有等级的确定准入');
      if(result.command){
        const window=event.nativeBehaviorWindow,parent=event.sourceSkillPropertyParent??(timedProperty?event.sourceTimerParent:event.sourceAcquisitionParent);
        const command=admit(window||parent?{...result.command,sourceIdentity:{...result.command.sourceIdentity,
          ...(window?{nativeBehaviorWindow:window,clearPolicy:window.clearPolicy??'source-special-state-temp-id-reference'}:{}),
          ...(event.sourceSkillPropertyParent?{ownedParentEffectId:parent.effectId}:{}),
          ...(parent?{ownedTriggerApplicationId:parent.id}:{})}}:result.command,result.journal,event);
        commands.push(command);layerCommands.push(command);timeline=null;
        if(event.receiverPolicy==='source-after-heal-actual-target-reference'){
          const entry=coffinAgents.get(command.targetId)??nativeEnemyAgents.get(command.targetId);
          if(entry){entry.friendlyRootKeys??=new Set();entry.friendlyRootKeys.add(`${command.targetId}|${command.effectId}`);}
        }
        if(parent){const key=`${parent.targetId}|${parent.effectId}`;
          if(!ownedChildren.has(key))ownedChildren.set(key,new Map());ownedChildren.get(key).set(`${command.targetId}|${command.effectId}`,command);}
         if(timedProperty||event.nativeAcquisition||event.nativeDamageChainEvent||event.nativeLoadoutElementGet||event.nativeDamageProperty||markerGetOwners.has(command.targetId)||event.nativeAfterDamagePropertyEventId||event.nativeBeforeDamagePropertyEventId||event.nativeAfterSkillEffectsEventId||
            (event.nativeAfterHeal||event.nativeSwitchEnter)&&scenario.actors.some(actor=>actor.id===command.targetId))enqueue({...event,id:`${command.id}:after-get`,kind:'actor-element-event',eventType:10,
          actorId:command.targetId,selfEntityId:command.targetId,elementSourceActorId:result.journal.retainedStack?.sourceActorId??command.sourceActorId,
          elementId:event.element.data.fields.elementConfigId,sourceSequencePath:[...command.sourceSequencePath,1]});
        if(window)releaseAtBehaviorEnd(event,command,result.journal.lifetime);
      }
      journal.push({...result.journal,acquisitionKind:event.nativeBehaviorWindow?'special-state-element':event.sourceAreaInstanceId?(event.sourceAreaOwned?'area-with-delete-property':'area-without-delete-property'):event.receiverPolicy==='source-direct-own-all-heroes-reference'?'direct-all-hero-property':'direct-own-property',
        ...(event.nativeBehaviorWindow?{nativeBehaviorWindow:event.nativeBehaviorWindow}:{}),
        ...(event.sourceAreaInstanceId?{sourceAreaInstanceId:event.sourceAreaInstanceId,parentElementId:event.parentElementId,areaGeometryPolicy:event.areaGeometryPolicy}:{}),
        ...(event.receiverPolicy?{receiverPolicy:event.receiverPolicy,selfEntityId:event.selfEntityId,sourceEntityId:event.sourceEntityId}:{}),
        ...(event.levelBinding?{levelBinding:event.levelBinding}:{}),
        ...(timedProperty?{timeTrigger:event.sourceTimeTrigger}:{}),
        ...(event.nativeAcquisition?{nativeAcquisition:event.nativeAcquisition}:{}),
        ...(event.nativeMarkerEvent?{nativeMarkerEvent:event.nativeMarkerEvent}:{}),
        ...(event.nativeDamageChainEvent?{nativeDamageChainEvent:event.nativeDamageChainEvent}:{}),
        ...(event.nativeSwitchEnter?{nativeSwitchEventId:event.nativeSwitchEnter.id,switchRequestId:event.nativeSwitchEnter.switchRequestId}:{}),
        ...(event.causedByHitKey?{causedByHitKey:event.causedByHitKey}:{}),...(event.sourceListenerId?{sourceListenerId:event.sourceListenerId}:{}),
        ...(event.causedByConsumptionId?{causedByConsumptionId:event.causedByConsumptionId,consumingActorId:event.consumingActorId,consumingActionId:event.consumingActionId}:{})});continue;
    }
    if(event.kind==='layers'){
      const result=compileCnLayerInjections({scenario,events:[event],actionExecutionPlan,immunityWindows,resolveProperty,
        commonMarkAcquisition:binding.commonMarkAcquisition===true,elementClock:policy.updateClock,effectTimeline:effects(),
        fixedBattleReference:binding.fixedBattleReference,
        executeTeamProperty:({event:origin,element,layerCount,index})=>executeLocalTeamProperty({
          ...origin,id:`${origin.id}:${index}`,element,sourceSequencePath:[...origin.sourceSequencePath,index],layerControlSource:origin.element.source
        },{layerCount,randomSample:origin.targetRandomSamples?.[index]??null})});
      const admitted=result.commands.map(command=>admit(command,result.journal.find(entry=>entry.id===command.id),event));
      commands.push(...admitted);layerCommands.push(...admitted);commonMarkGains.push(...result.commonMarkGains);
      result.commonMarkGains.forEach(enqueueExistingMarkReceipts);
      journal.push(...result.journal);timeline=null;
      for(const application of result.buffApplications??[]){
        const layeredChiyo=isCnLive35102511Build(scenario.build)&&application.element.data.fields.elementConfigId===104001132;
        const child={...application,kind:'buff',propertyChildSamples:layeredChiyo?sampleBuffChildren(application.element):{}};
        insertQueuedEvent(child);
      }
      continue;
    }
    if(event.kind==='friendly-item-overlap-check'){
      if(event.timeMs>=event.emitterEndMs)continue;
      const recipients=[...[...coffinAgents.values()].filter(e=>!e.released).map(entry=>({entry,kind:'item'})),
        ...[...nativeEnemyAgents.values()].filter(e=>{const i=e.agent.snapshot().instance;return i.active&&i.alive;}).map(entry=>({entry,kind:'enemy'}))];
      if(!recipients.length)continue;
      const fields=event.instruction.fields,v2=event.instruction.behaviorType==='ConfigInjectToTargetBehaviorV2Data';
      const vector=value=>Object.fromEntries(['x','y','z'].map(axis=>[axis,value[axis]?.fractionalBits===16?Number(BigInt(value[axis]._serializedValue))/65536:value[axis]]));
      const continuous=v2&&fields.injectType?.rawValue===2,frames=(!v2||continuous)?fields.keyFrameDatas?.map(frame=>frame.fields):null,first=frames?.[0],lock=v2?fields.lockType?.rawValue:fields.lockType;
      if(![0,1].includes(lock)||frames&&(!frames.length||frames.some(f=>f.angle!==0||['x','y','z'].some(axis=>
          vector(f.position)[axis]!==vector(first.position)[axis]||vector(f.size)[axis]!==vector(first.size)[axis]))))
        throw new Error('NPC施法Item接触需要当前常量Box/Sphere来源');
      const size=vector(first?first.size:fields.size),offset=vector(first?first.position:fields.offset);
      const box={size,offset,
        pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1}},contacts=[];
      for(const {entry,kind}of recipients){
        const id=entry.request.instanceId;let contact;
        try{contact=kind==='item'?(lock===0?queryCnRegisteredItemBox({box,source:entry.request.source,placement:entry.request.friendlyPlacementReference}):
            queryCnRegisteredItemSphere({sphere:{center:offset,radius:size.x},source:entry.request.source,placement:entry.request.friendlyPlacementReference})):
          (lock===0?queryCnRegisteredEntityBox({box,source:entry.request.source,instance:entry.agent.snapshot().instance}):
            queryCnRegisteredEntitySphere({sphere:{center:offset,radius:size.x},source:entry.request.source,instance:entry.agent.snapshot().instance}));
        }catch(error){if(!/^棺材查点候选跨.*需要实际FindPoint结果/.test(error.message))throw error;
          unhandled.push({id:`${event.id}:contact:${id}`,actorId:event.actorId,actionId:event.actionId,targetEntityId:id,timeMs:event.timeMs,
            sourceSequencePath:event.sourceSequencePath,reason:'native-friendly-placement-result-required',detail:error.message});continue;}
        const key=`${event.sourceEmitterInstanceId}|${event.instruction.ordinal}|${id}`;
        if(!friendlyItemSteps.has(key))friendlyItemSteps.set(key,(v2?createCnV2SingleTargetInjection:createCnKeyFrameSingleTargetInjection)({
          instruction:event.instruction,actorId:event.actorId,actionId:event.actionId,controlId:event.nativeSkillId,formIndex:0,lastInjectTimeSeconds:-1,nativeSkillId:event.nativeSkillId}));
        const step=friendlyItemSteps.get(key)({id:`${event.id}:receiver:${id}`,frameIndex:event.frameIndex,timeMs:event.timeMs,
          sourceSequencePath:[...event.sourceSequencePath,entry.elementUpdateOrder],fixedDeltaSeconds:1/scenario.time.fps,reachedOwnPhase:true,targetEligible:contact.overlaps});
        if(step.targetElements.length)contacts.push({instanceId:id,kind,...contact});
        for(const [index,ref]of step.targetElements.entries()){
          const element=nodes.get(ref.sourceKey),type=element?.source.type,kindByType={ConfigTBuffElementParams:'buff',ConfigTDamageElementParams:'actor-heal',
            ConfigTSpElementParams:'actor-sp',ConfigTImmuneElementParams:'timed-specific-filter'};
          if(!element||!kindByType[type])throw new Error('NPC施法Item载荷尚未绑定');
          const bound=bindCnOwnedElementLevelParameters({element,...event.ownedLevelParameters}),randomSample=eventSample();
          if(type==='ConfigTBuffElementParams'){
            entry.friendlyRootKeys??=new Set();entry.friendlyRootKeys.add(`${id}|cn-native-counter:${element.source.assetPath}|${element.source.localId}`);
            entry.receivedFriendlyProperties=true;
          }
          enqueue({...event,id:`${event.id}:receiver:${id}:element:${index}`,kind:kindByType[type],element:bound.element,sourceKey:ref.sourceKey,
            targetEntityId:id,executorEntityId:id,receiverElementUpdateOrder:entry.elementUpdateOrder,
            sourceSequencePath:[...event.sourceSequencePath,entry.elementUpdateOrder,index],randomSample,targetRandomSamples:{0:randomSample},
            propertyChildSamples:sampleBuffChildren(element),summonedItemInstanceId:event.sourceEmitterInstanceId,
            ...(type==='ConfigTImmuneElementParams'?{dispelOnly:true}:{}),
            receiverPolicy:'source-item-friendly-native-entity-overlap-reference',levelBinding:Object.fromEntries(Object.entries(bound).filter(([key])=>key!=='element'))});
        }
      }
      journal.push({...event,id:event.id,kind:'native-item-friendly-overlap',entityContacts:contacts,targetEntityInstanceIds:contacts.map(c=>c.instanceId),box,
        geometryObserved:false});continue;
    }
    if(event.kind==='friendly-overlap-check'){
      const contacts=[];
      for(const entry of coffinAgents.values()){
        if(entry.released||entry.request.timeMs>event.timeMs)continue;
        const contact=queryCnRegisteredItemBox({box:event.reference.box,source:entry.request.source,placement:entry.request.friendlyPlacementReference});
        if(!contact.overlaps)continue;
        for(const [index,ref]of event.elements.entries()){
          const element=nodes.get(ref.sourceKey),kind={ConfigTBuffElementParams:'buff',ConfigTChangePropertyElementParams:'property'}[element?.source.type];
          if(!ref.resolved||!element||element.source.type!==ref.type||!kind)throw new Error('Item友方载荷缺少真实Buff/属性源对象');
          const randomSample=eventSample();
          entry.friendlyRootKeys??=new Set();entry.friendlyRootKeys.add(`${entry.request.instanceId}|cn-native-counter:${element.source.assetPath}|${element.source.localId}`);
          enqueue({...event,id:`${event.id}:item:${entry.request.instanceId}:${index}`,kind,element,sourceKey:ref.sourceKey,
            targetEntityId:entry.request.instanceId,executorEntityId:entry.request.instanceId,selfEntityId:event.actorId,sourceEntityId:event.actorId,
            receiverElementUpdateOrder:entry.elementUpdateOrder,receiverPolicy:'source-v2-friendly-item-overlap-reference',
            sourceSequencePath:[...event.sourceSequencePath,1,entry.elementUpdateOrder,index],randomSample,targetRandomSamples:{0:randomSample},
            propertyChildSamples:sampleBuffChildren(element),nativeSkillId:event.ownedLevelParameters.action.skillId,
            selfHeroGrade:binding.gradeByActor[event.actorId],sourceHeroGrade:binding.gradeByActor[event.actorId]});
        }
        entry.receivedFriendlyProperties=true;contacts.push({instanceId:entry.request.instanceId,ownerActorId:entry.request.actorId,
          unitId:entry.request.unitId,nativeEntityKind:'item',...contact});
      }
      for(const entry of nativeEnemyAgents.values()){
        const instance=entry.agent.snapshot().instance;
        if(!instance.active||!instance.alive)continue;
        const contact=queryCnRegisteredEntityBox({box:event.reference.box,source:entry.request.source,instance});
        if(!contact.overlaps)continue;
        if(!entry.propertyEffects){
          entry.propertyScenario={...scenario,actions:scenario.actions.map(action=>({...action,effectCommands:[]})),enemy:{...scenario.enemy,id:instance.id}};entry.propertyApplications=new Map();
          entry.propertyEffects=createCnTargetElementState({scenario:entry.propertyScenario,objects,formulas:binding.formulas,
            binding:{policy:'declared-empty-target-element-reference',sourceSnapshotId:scenario.sourceSnapshot.id,targetId:instance.id,
              abnormalResistance:0,randomSource:binding.randomSource,updateClock:{...policy.updateClock,entityOrderIndex:entry.elementUpdateOrder}},
            resolveActorProperty:query=>resolveProperty(query),bindElementParameters:({event:application,element})=>{
              if(!application.ownedLevelParameters)return {element};
              const bound=bindCnOwnedElementLevelParameters({element,...application.ownedLevelParameters}),{element:result,...levelBinding}=bound;
              return {element:result,levelBinding};
            }});
        }
        for(const [index,ref]of event.elements.entries()){
          const element=nodes.get(ref.sourceKey);
          if(!ref.resolved||!element||element.source.type!==ref.type)throw new Error('Enemy友方载荷缺少真实源对象');
          entry.propertyEffects.inject({...event,id:`${event.id}:entity:${instance.id}:${index}`,elementIndex:index,
            sourceSequencePath:[...event.sourceSequencePath,index],sourceEntityId:event.actorId},element);
        }
        if(entry.propertyEffects.pending.length)throw new Error(`Enemy友方Buff子项尚未接入：${entry.propertyEffects.pending.map(row=>row.elementId+':'+row.reason).join(',')}`);
        flushEntityEffects(entry);contacts.push({instanceId:instance.id,unitId:entry.request.unitId,...contact});
      }
      journal.push({...event,kind:'native-friendly-overlap',targetEntityIds:event.reference.actorIds,bossAdmitted:false,
        ...(contacts.length?{targetEntityInstanceIds:contacts.map(contact=>contact.instanceId),entityContacts:contacts}:{})});continue;
    }
    const field=event.element.data.fields,params=field.formulaParams?.fields,type=field.combineType?.rawValue;
    // frequency is an event-count removal limit, not a periodic timer.
    // OnValidatorEvent 5a0f2f6 matches frequencyType before counting; None=0
    // has no native combat callback (CauseDmg/Attack/ReceiveDmg/SkillUse
    // emit 1/2/3/4). External Lua callbacks are outside this reference scene.
    const noCountRemoval=Number.isSafeInteger(field.frequency)&&(field.frequency<=0||field.frequencyType?.rawValue===0);
    const liveChiyoMarker=isCnLive35102511Build(scenario.build)&&field.elementConfigId===104001132&&
      event.element.source.assetPath.endsWith('/Hero/104001.asset')&&field.time===15000&&field.combineNumber===1;
    const coexist=type===1&&(binding.coexistBuffs===true||liveChiyoMarker);
    const exclusive=type===2&&field.mutuallyExclusiveId===0&&Number.isSafeInteger(field.time)&&field.time>0;
    const blockMarker=type===5&&['injectElementDataList','notDelElementDataList','conditionElements'].every(key=>Array.isArray(field[key])&&!field[key].length);
    const conditionalSupported=(field.conditionElements??[]).every(condition=>{
      const f=condition.fields;
      return [0,1,2,3].includes(f?.ConditionType?.rawValue)&&Array.isArray(f.ConditionList)&&f.ConditionList.every(item=>item.x===10000&&item.z===0&&
        formulaIndex.get(item.y)?.length===1)&&Array.isArray(f.Elements)&&Array.isArray(f.NoDelElements);
    });
    const presentation=(field.elementEffectsList??[]),presentationSupported=presentation.every(effect=>{
      const f=effect.fields;
      return effect.sourceType==='ConfigBuffElementEffect'&&Number.isSafeInteger(f?.unitId)&&f.unitId>=0&&Number.isSafeInteger(f.layer)&&f.layer>=0&&Number.isSafeInteger(f.duration)&&f.duration>=-1&&
        [0,1].includes(f.effectBindTarget?.rawValue)&&f.effectExecutionEnvironment?.rawValue===3&&typeof f.ownDeadRemove==='boolean';
    });
    // Public grade FX Buffs execute their model effects on acquisition and
    // expire on the native update clock, even when their configured time is 0.
    const gradePresentationSource=scenario.sourceSnapshot?.id===publicBetaRoster.sourceSnapshotId||isCnLive35102511Build(scenario.build);
    const instantGradePresentation=gradePresentationSource&&
      event.id.startsWith('grade-initial:')&&type===3&&field.time===0&&presentation.length>0&&
      ['injectElementDataList','notDelElementDataList','conditionElements'].every(key=>Array.isArray(field[key])&&!field[key].length);
    if((![3,4].includes(type)&&!exclusive&&!coexist&&!blockMarker)||!Number.isSafeInteger(field.time)||
        field.time!==-1&&(field.time<0||field.time===0&&!coexist&&!instantGradePresentation)||!noCountRemoval||
        field.pauseWhenExecutorLeave!==false||field.executeTargetType?.rawValue!==0||type===4&&(!Number.isSafeInteger(field.combineNumber)||field.combineNumber<1)||
        ['injectElementList','notDelElementList','cancelWithTags'].some(key=>field[key]?.length)||!presentationSupported||!conditionalSupported||!params){
      unknown.push({...event,elementIds:mutationIds(event.element)});
      unhandled.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,elementId:field.elementConfigId,
        sourceSequencePath:event.sourceSequencePath,type:event.element.source.type,reason:'native-buff-lifecycle-or-children-unimplemented'});continue;
    }
    const condition=evaluate(event,params.function_1,params.formulaParamValues);
    const admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
    const share=planLocalTeamBuff(event,field,params,admission);
    if(event.receiverPolicy==='source-coffin-own-player-reference'&&!event.teamBuff&&!share)
      throw new Error('CoffinItem Player Own requires its source team-buff delivery');
    if(event.sharedSelfInheritance){
      if(!share)throw new Error('共享继承缺少原始标签与实际接收队伍');
      const previous=event.sharedSelfInheritance;
      journal.push({id:`${event.id}:inherit`,kind:admission.admitted?'native-source-element-inherited':'native-team-buff-inherit-rejected',
        actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
        fromActorId:previous.fromActorId,targetEntityId:event.actorId,executorEntityId:share.player.id,
        sourceEntityId:event.sourceEntityId,attackerEntityId:event.actorId,elementId:field.elementConfigId,
        inheritType:1,effectName:field.elementNameVS?.value,expiresAtMs:event.inheritedLifetime.expiresAtMs??null,
        applied:admission.admitted,admission,condition,switchRequestId:previous.switchRequestId,
        policy:'source-fresh-inherit-copy-without-running-team-id-reference'});
    }
    if(share){
      const id=`${event.id}:team-buff`;
      event={...localTeamReceiver(event,share.original),id:`${id}:${share.player.id}`,receiverKind:'player',
        sourceTimerParent:undefined,independentTeamProperties:share.independentProperties,
        teamBuff:{id,playerId:share.player.id,copiedToHero:false,
          ...(share.pickupDelivery?{receivedFromActorId:share.receiverActorId}:{}),
          ...(event.sharedSelfInheritance?{inheritedFromTeamBuffId:event.sharedSelfInheritance.previousTeamBuffId}:{})}};
    }
    if(!admission.admitted){buffJournal.push({id:event.id,admitted:false,condition,admission});continue;}
    let exclusiveLifetime=exclusive?(event.inheritedLifetime?{durationMs:(event.inheritedLifetime.expiresAtMs??scenario.time.durationMs+1)-event.timeMs,
      reference:{...event.inheritedLifetime,inheritanceTimeMs:event.timeMs,inheritancePolicy:'source-preserved-absolute-expiry'}}:
      resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:field.time,clock:policy.updateClock})):null;
    if(exclusive)exclusiveLifetime=bindCnMutuallyExclusiveDeadline(exclusiveLifetime,event.timeMs,policy.updateClock);
    const existingExclusive=exclusive?resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:event.targetEntityId??event.actorId,
      calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath}).find(effect=>effect.effectId===`cn-native-counter:${event.element.source.assetPath}|${event.element.source.localId}`):null;
    let replaceExclusive=false;
    if(existingExclusive){
      const decision=compareCnMutuallyExclusiveDeadlines(existingExclusive.sourceIdentity?.elementLifetime,exclusiveLifetime.reference,{timeMs:event.timeMs,clock:policy.updateClock});
      replaceExclusive=decision.replace;
      journal.push({id:event.id,kind:replaceExclusive?'native-mutually-exclusive-buff-replaced':'native-mutually-exclusive-buff-rejected',
        actorId:event.actorId,targetEntityId:event.targetEntityId??event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,elementId:field.elementConfigId,applied:replaceExclusive,...decision});
      if(!replaceExclusive){buffJournal.push({id:event.id,admitted:false,condition,admission,reason:'source-existing-longer-or-equal-mutually-exclusive-buff'});continue;}
    }
    if(blockMarker&&resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:event.targetEntityId??event.actorId,
        calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath}).some(effect=>effect.effectId===`cn-native-counter:${event.element.source.assetPath}|${event.element.source.localId}`)){
      buffJournal.push({id:event.id,admitted:false,condition,admission,reason:'source-existing-block-marker'});continue;
    }
    const parentEffectId=`cn-native-counter:${event.element.source.assetPath}|${event.element.source.localId}`;
    const parentKey=`${event.targetEntityId??event.actorId}|${parentEffectId}`;
    if((type===3||replaceExclusive)&&(ownedChildren.has(parentKey)||ownedSourceListeners.has(parentKey)||ownedSkillChildren.has(parentKey))){
      // AliveElementSystem Cover frees the old Buff before Execute creates its
      // children. Coexist property children therefore never accumulate across
      // refreshes of the same Cover parent.
      const path=event.sourceSequencePath,receiver=event.targetEntityId??event.actorId;
      const remove={id:`${event.id}:cover-remove`,effectId:parentEffectId,operation:'remove',timeMs:event.timeMs,
        targetKind:'actor',targetId:receiver,sourceActorId:event.actorId,sourceActionId:event.actionId,
        sourceSequencePath:[...path,0],stackMode:'replace',stackDelta:0,modifiers:[],
        sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
        sourceIdentity:{asset:event.element.source.assetPath,localId:event.element.source.localId,
          sourceSequencePath:[...path,0],sameFrameVisibility:'strict-source-sequence'}};
      commands.push(remove);buffCommands.push(remove);timeline=null;
      clearOwned(parentKey,{...event,actorId:receiver,sourceSequencePath:[...path,0]});expiryApplications.delete(parentKey);
      // Cover/FreeElementByUniqueID directly pool the old instances. They do
      // not enter m_toRemoveElement's late AfterLostElement notification path.
      event={...event,sourceSequencePath:[...path,1]};
    }
    const lifetime=exclusiveLifetime??(event.inheritedLifetime?{durationMs:(event.inheritedLifetime.expiresAtMs??scenario.time.durationMs+1)-event.timeMs,
      reference:{...event.inheritedLifetime,inheritanceTimeMs:event.timeMs,inheritancePolicy:'source-preserved-absolute-expiry'}}:
      resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:field.time,clock:policy.updateClock}));
    const source=event.element.source,command={id:event.id,effectId:`cn-native-counter:${source.assetPath}|${source.localId}${coexist?':'+event.id:''}`,
      effectName:field.elementNameVS?.value??String(field.elementConfigId),operation:'apply',timeMs:event.timeMs,
      durationMs:lifetime.durationMs,
      sourceActionId:event.actionId,sourceActorId:event.actorId,targetKind:'actor',targetId:event.targetEntityId??event.actorId,
      sourceSequencePath:event.sourceSequencePath,stackMode:type===3||exclusive||coexist||blockMarker?'replace':'stack',maxStacks:type===3||exclusive||coexist||blockMarker?1:field.combineNumber,stackDelta:event.layerCount??1,
      sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,tags:['cn-native-counter'],modifiers:[],
      sourceIdentity:{asset:source.assetPath,localId:source.localId,targetAsset:source.assetPath,targetLocalId:source.localId,
        ...(event.nativeBehaviorWindow?{nativeBehaviorWindow:event.nativeBehaviorWindow,
          clearPolicy:event.nativeBehaviorWindow.clearPolicy??'source-special-state-temp-id-reference'}:{}),
        ...(event.teamBuff?{teamBuff:event.teamBuff}:{}),
        ...(event.nativeBuffInheritType!=null?{nativeBuffInheritType:event.nativeBuffInheritType}:{}),
        ...(event.sourceTimerParent?{ownedParentEffectId:event.sourceTimerParent.effectId,ownedTriggerApplicationId:event.sourceTimerParent.id}:{}),
        ...(event.sourceBuffParent?{ownedParentEffectId:event.sourceBuffParent.effectId,ownedBuffApplicationId:event.sourceBuffParent.id}:{}),
        sourceSequencePath:event.sourceSequencePath,sameFrameVisibility:'strict-source-sequence'}};
    const admitted=admit(command,{lifetime:lifetime.reference},event);
    if(event.nativeBehaviorWindow)releaseAtBehaviorEnd(event,admitted,lifetime.reference);
    if(event.sourceTimerParent||event.sourceBuffParent){const parent=event.sourceTimerParent??event.sourceBuffParent,key=`${parent.targetId}|${parent.effectId}`;
      if(!ownedChildren.has(key))ownedChildren.set(key,new Map());ownedChildren.get(key).set(admitted.effectId,admitted);}
    if([1,2].includes(event.nativeBuffInheritType??field.inheritType?.rawValue))sourceInheritApplications.set(`${command.targetId}|${command.effectId}`,{event,lifetime:lifetime.reference});
    commands.push(admitted);buffCommands.push(admitted);buffJournal.push({id:event.id,admitted:true,condition,
      ...(lifetime.reference?{lifetime:lifetime.reference}: {}),
      ...(field.frequency>0?{frequency:field.frequency,frequencyType:0,countEventPolicy:'native-combat-events-only-reference'}:{})});timeline=null;
    if(event.teamBuff){
      const layers=event.independentTeamProperties&&command.stackMode==='replace'&&command.stackDelta===1?1:
        resolveActiveEffectsAt(effects(),event.timeMs,{targetKind:'actor',targetId:command.targetId,calculatorOnly:true,
          settlingSourceSequencePath:[...command.sourceSequencePath,0]}).find(e=>e.effectId===command.effectId)?.stacks;
      journal.push({id:event.id,kind:'native-team-buff-application',actorId:event.actorId,targetEntityId:command.targetId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:command.sourceSequencePath,elementId:field.elementConfigId,layerCount:layers,
        applied:true,teamBuff:event.teamBuff,lifetime:lifetime.reference,admission,
        ...(event.receiverPolicy==='source-coffin-own-player-reference'?{sourceKey:event.sourceKey,instructionSourceKey:event.instructionSourceKey,
          receiverPolicy:event.receiverPolicy,nativeSkillId:event.nativeSkillId,summonedItemInstanceId:event.summonedItemInstanceId}:{}),
        ...(event.nativeBuffInheritType!=null?{inheritType:event.nativeBuffInheritType}:{})});
    }
    for(const [index,effect]of presentation.entries())journal.push({id:`${event.id}:presentation:${index}`,kind:'native-buff-presentation-source',
      actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
      elementId:field.elementConfigId,parentElementId:field.elementConfigId,presentationRendered:false,ownDeadRemove:effect.fields.ownDeadRemove,
      ...(effect.fields.unitId>0?{presentationUnitId:effect.fields.unitId}:{}),
        sourceKey:`${source.assetPath}|${source.localId}`,presentationKind:'buff-model-effect',durationMs:effect.fields.duration,sourceIssues:structuredClone(effect.issues??[])});
    const pendingChildren=[],childLists=[{name:'injectElementDataList',refs:field.injectElementDataList??[],owned:true},
      {name:'notDelElementDataList',refs:field.notDelElementDataList??[],owned:false}];
    for(const [index,condition] of (field.conditionElements??[]).entries()){
      const cf=condition.fields,mode=cf.ConditionType.rawValue;
      const evaluations=cf.ConditionList.map(item=>evaluate(event,item.y,field.functionParams));
      const checks=evaluations.map(result=>result.value>0),passed=checks.length===0||
        (mode===0?checks.every(Boolean):mode===1?checks.some(Boolean):mode===2?checks.every(value=>!value):checks.some(value=>!value));
      journal.push({id:`${event.id}:condition:${index}`,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
        sourceSequencePath:event.sourceSequencePath,kind:'native-conditional-buff-injection',elementId:field.elementConfigId,passed,evaluations});
      if(passed){childLists.push({name:`condition:${index}:Elements`,refs:cf.Elements,owned:true,conditional:true},
        {name:`condition:${index}:NoDelElements`,refs:cf.NoDelElements,owned:false,conditional:true});}
    }
    for(const [listIndex,list] of childLists.entries())for(const [index,ref] of list.refs.entries()){
      if(ref.null)continue;
      let child=nodes.get(`${ref.assetPath}|${ref.localId}`),childLevelBinding;
      if(event.ownedLevelParameters&&child?.data.fields.formulaParams){
        const resolved=bindCnOwnedElementLevelParameters({element:child,...event.ownedLevelParameters});
        child=resolved.element;const {element,...levelBinding}=resolved;childLevelBinding=levelBinding;
      }
      const cf=child?.data.fields,owned=list.owned;
      const sample=event.propertyChildSamples?.[`${list.name}:${index}`]??(list.conditional&&eventSample?eventSample():undefined);
      const params=cf?.formulaParams?.fields;
      if(isCnLive35102511Build(scenario.build)&&field.elementConfigId===104001641&&!owned&&
          [104001597,104001581].includes(cf?.elementConfigId)){
        const application={...event,id:`${event.id}:chiyo-consume:${index}`,element:child,
          sourceKey:ref.assetPath+'|'+ref.localId,sourceSequencePath:[...event.sourceSequencePath,listIndex,index],
          randomSample:sample??eventSample(),fixedBattleReference:binding.fixedBattleReference};
        if(cf.elementConfigId===104001597){
          enqueue({...application,kind:'property',liveChiyoLayerLoss:true});
        }else{
          const targets=cf.elementDataList.filter(target=>!target.null).map(target=>nodes.get(`${target.assetPath}|${target.localId}`));
          if(targets.length!==1||targets[0]?.data.fields.elementConfigId!==104001132||!supportsCnSingleLayerDispel(child,targets))
            throw new Error('业火消耗缺少原生单层驱散和资源目标');
          enqueue({...application,kind:'single-layer-dispel',targets});
        }
        continue;
      }
      if(!owned&&child?.source.type==='ConfigTConditionalSelectionElementParams'&&cf.conditionalSelectionType?.rawValue===0&&eventSample){
        enqueue({...event,id:`${event.id}:selection:${listIndex}:${index}`,kind:'conditional-selection',element:child,
          timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,listIndex,index],randomSample:sample??eventSample(),
          sourceEntityId:event.selfEntityId??event.actorId,sourceHeroGrade:event.selfHeroGrade});continue;
      }
      const tagImmunity=owned&&readOwnedTagImmunity(child);
      if(owned&&petBattleProperty(event)&&supportsCnOwnedImmunity(child)){
        const byType=cf.elementImmuneType.rawValue===4;
        enqueue({...event,id:`${event.id}:${byType?'owned-type-filter':'owned-specific-filter'}:${listIndex}:${index}`,
          kind:byType?'timed-type-filter':'timed-specific-filter',element:child,
          sourceKey:ref.assetPath+'|'+ref.localId,ownedLevelParameters:null,levelBinding:childLevelBinding,parentCommand:admitted,
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index],randomSample:sample,
          nativePetDirectImmunity:petInstances.has(admitted.targetId)});continue;
      }
      if(tagImmunity){
        enqueue({...event,id:`${event.id}:owned-filter:${listIndex}:${index}`,kind:'timed-tag-filter',element:child,tagImmunity,
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index],parentCommand:admitted});continue;
      }
      if(owned&&event.nativeFixedPetPassive&&[520174015,520174016].includes(cf?.elementConfigId)&&
          child.source.type==='ConfigTImmuneElementParams'&&cf.immuneType?.rawValue===2&&cf.immuneLayerType?.rawValue===1&&
          cf.elementImmuneType?.rawValue===1&&cf.immuneCampType?.rawValue===0&&params?.function_1===1&&
          params.formulaParamValues[6]===10000){
        enqueue({...event,id:`${event.id}:owned-filter:${listIndex}:${index}`,kind:'timed-specific-filter',element:child,
          nativePetDirectImmunity:petInstances.has(admitted.targetId),sourceSequencePath:[...event.sourceSequencePath,listIndex,index],
          parentCommand:admitted});
        continue;
      }
      if(owned&&child?.source.type==='ConfigTImmuneElementParams'&&cf.immuneType?.rawValue===2&&cf.immuneLayerType?.rawValue===1&&
          cf.elementImmuneType?.rawValue===1&&cf.immuneCampType?.rawValue===0&&cf.destroySelf===-1&&cf.combineType?.rawValue===3&&
          cf.executeTargetType?.rawValue===0&&cf.snapshot===false&&params?.function_1===1&&params.formulaParamValues[6]===10000){
        enqueue({...event,id:`${event.id}:owned-filter:${listIndex}:${index}`,kind:'timed-specific-filter',element:child,
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index],parentCommand:admitted});continue;
      }
      if(!owned&&child?.source.type==='ConfigTBuffElementParams'&&eventSample){
        const randomSample=eventSample(),propertyChildSamples=Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>
          (cf[name]??[]).map((_,childIndex)=>[`${name}:${childIndex}`,eventSample()])));
        enqueue({...event,id:`${event.id}:independent-buff:${listIndex}:${index}`,kind:'buff',element:child,
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index],randomSample,propertyChildSamples,layerCount:1,
          sourceEntityId:event.selfEntityId??event.actorId,sourceHeroGrade:event.selfHeroGrade});continue;
      }
      const ownedMarker=owned&&child?.source.type==='ConfigTBuffElementParams'&&cf.combineType?.rawValue===3&&cf.time===-1&&cf.frequency===0&&
        [0,...(petBattleProperty(event)?[2,64,66]:[])].includes(cf.clearType?.rawValue)&&cf.inheritType?.rawValue===0&&cf.types?.length===0&&
        ['conditionElements','injectElementDataList','notDelElementDataList','elementEffectsList','cancelWithTags'].every(key=>Array.isArray(cf[key])&&!cf[key].length);
      if(owned&&child?.source.type==='ConfigTBuffElementParams'&&
          (ownedMarker||event.sourceTimeTrigger?.policy==='source-owner-time-once-buff-reference')&&eventSample){
        // This timer profile has already validated the finite marker tree.
        // Keep the real Buff parent's instance ownership, not the timer's.
        enqueue({...event,id:`${event.id}:owned-buff:${listIndex}:${index}`,kind:'buff',element:child,
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index],randomSample:sample??eventSample(),
          propertyChildSamples:sampleBuffChildren(child),sourceBuffParent:admitted,layerCount:1});continue;
      }
      if(!owned&&sharedShieldSource(child)&&sourcePlayer){
        enqueue({...event,id:`${event.id}:shared-shield:${listIndex}:${index}`,kind:'shield',element:child,
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index]});continue;
      }
      if(fixedScene?.enemyAttacks===false&&child?.source.type==='ConfigTLockHpElementParams'){
        journal.push({id:`${event.id}:lock-hp-inert:${listIndex}:${index}`,kind:'native-lock-hp-inert',
          actorId:event.actorId,targetEntityId:event.targetEntityId??event.actorId,actionId:event.actionId,
          timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,listIndex,index],
          elementId:cf.elementConfigId,parentElementId:field.elementConfigId,hpPercent:cf.hpPercent,
          applied:true,reason:'enemy-attacks-disabled-no-hp-loss'});continue;
      }
      if(child?.source.type==='ConfigTTriggerElementParams'){
        if(registerActorTrigger({...event,
          id:`${event.id}:${owned?'owned':'independent'}-trigger:${listIndex}:${index}`,element:child,
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index],randomSample:sample??eventSample?.()},owned?admitted:null))continue;
        if(fixedScene?.enemyAttacks===false&&cf.triggerType?.rawValue===1&&cf.triggerParam1===10&&
            cf.triggerConditionType?.rawValue===0&&
            (cf.triggerConditionList??[]).some(c=>c?.fields?.conditionParam1===8&&c?.fields?.conditionParam2===22)){
          journal.push({id:`${event.id}:receive-damage-trigger-inert:${listIndex}:${index}`,kind:'native-receive-damage-trigger-inert',
            actorId:event.actorId,targetEntityId:event.targetEntityId??event.actorId,actionId:event.actionId,
            timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,listIndex,index],
            elementId:cf.elementConfigId,parentElementId:field.elementConfigId,
            applied:true,reason:'enemy-attacks-disabled-no-incoming-damage-element'});continue;
        }
        if(event.loadoutActivation?.profile.nativeFixedSceneEffects)throw new Error('固定场景装配的可达子监听器尚未绑定');
      }
      if(!owned&&binding.commonMarkAcquisition===true&&child?.source.type==='ConfigTStackElementParams'&&cf.elementConfigId===750){
        if(child.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_750.asset'||child.source.localId!=='0'||
          cf.combineType?.rawValue!==4||cf.combineNumber!==5||cf.baseIntParams?.[0]!==1||cf.baseIntParams?.[1]!==5||
          params?.function_1!==1||params.formulaParamValues[6]!==10000)throw new Error('Buff子风印记不是当前来源资源');
        const randomSample=sample??eventSample?.();
        const condition=evaluate(event,params.function_1,params.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample});
        if(admission.admitted){
          const gain={id:`${event.id}:wind-child:${listIndex}:${index}`,actorId:event.actorId,
            actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,listIndex,index],
            ...(event.nativePetCastId?{nativePetInstanceId:event.nativePetInstanceId,nativePetCastId:event.nativePetCastId}:{}),
            element:'wind',amount:1,sourceIdentity:child.source,acquisitionKind:'independent-buff-child'};
          commonMarkGains.push(gain);enqueueExistingMarkReceipts(gain);
        }
        journal.push({id:`${event.id}:wind-admission:${listIndex}:${index}`,kind:'native-buff-wind-child',actorId:event.actorId,
          actionId:event.actionId,timeMs:event.timeMs,elementId:750,parentElementId:field.elementConfigId,admission});continue;
      }
      const commonChild=!owned&&binding.simpleCommonAcquisition?resolveCnCommonStackSource(child):null;
      if(commonChild?.additionalHit&&sourceLightEnabled){
        enqueue({...event,id:`${event.id}:light-child:${listIndex}:${index}`,kind:'common-mark',element:child,
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index],randomSample:sample??eventSample?.()});continue;
      }
      if(commonChild&&!commonChild.additionalHit&&commonChild.element!=='wind'){
        const randomSample=sample??eventSample?.(),condition=evaluate(event,params.function_1,params.formulaParamValues);
        const admission=evaluateCnElementProbability({probability:condition.value,randomSample});
        if(admission.admitted){
          const gain={id:`${event.id}:mark-child:${listIndex}:${index}`,actorId:event.actorId,actionId:event.actionId,
            timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,listIndex,index],element:commonChild.element,amount:1,
            ...(event.nativePetCastId?{nativePetInstanceId:event.nativePetInstanceId,nativePetCastId:event.nativePetCastId}:{}),
            sourceIdentity:child.source,acquisitionKind:'independent-buff-child'};
          commonMarkGains.push(gain);enqueueExistingMarkReceipts(gain);
        }
        journal.push({id:`${event.id}:mark-admission:${listIndex}:${index}`,kind:'native-buff-common-child',actorId:event.actorId,
          actionId:event.actionId,timeMs:event.timeMs,elementId:commonChild.elementId,parentElementId:field.elementConfigId,admission});continue;
      }
      if(event.rubyGradeConsume&&!owned&&child?.source.type==='ConfigTSwitchSkillIndexElementParams'){
        const consume=event.rubyGradeConsume;
        enqueue({...event,id:`${event.id}:independent-skill:${listIndex}:${index}`,kind:'skill-index-injection',
          actorId:consume.actorId,selfEntityId:event.actorId,targetEntityId:event.actorId,receiverPolicy:'source-ruby-grade-consume',
          element:child,sourceSequencePath:[...event.sourceSequencePath,listIndex,index],
          skillAvailable:binding.skillAvailabilityByActor?.[event.actorId]?.[cf.skillID],randomSample:sample});
        continue;
      }
      if(owned&&child?.source.type==='ConfigTSwitchSkillIndexElementParams'&&params&&event.actionId!=null){
        const randomSample=sample??eventSample?.();
        const condition=evaluate(event,params.function_1,params.formulaParamValues),admission=evaluateCnElementProbability({probability:condition.value,randomSample});
        const skillAvailable=binding.skillAvailabilityByActor?.[event.actorId]?.[cf.skillID];
        if(typeof skillAvailable!=='boolean')throw new Error('Buff技能槽子元素缺少拥有状态');
        const filter=admission.admitted&&skillAvailable&&(bound.nativeInitialFilterApplications??[]).find(filter=>filter.actorId===event.actorId&&
          filter.profile.targetElementIds.includes(cf.elementConfigId)&&!cf.types.some(tag=>[10000,501].includes(tag)));
        const skillEvent={id:`${event.id}:owned-skill:${listIndex}:${index}`,build:scenario.build,actorId:event.actorId,
          actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,listIndex,index],operation:'apply',
          element:child,admitted:admission.admitted,skillAvailable,admission:{...admission,evaluation:condition},
          ...(filter?{filteredBy:filter.profile.elementId}:{})};
        skillIndexEvents.push(skillEvent);
        if(admission.admitted&&skillAvailable&&!filter){
          const key=`${admitted.targetId}|${admitted.effectId}`;
          if(!ownedSkillChildren.has(key))ownedSkillChildren.set(key,new Map());
          ownedSkillChildren.get(key).set(`${child.source.assetPath}|${child.source.localId}`,skillEvent);
        }
        journal.push({id:skillEvent.id,kind:'native-owned-skill-index',actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
          elementId:cf.elementConfigId,parentElementId:field.elementConfigId,applied:admission.admitted&&skillAvailable&&!filter});continue;
      }
      if(supportsCnNativeTrackGroupSource(child)&&Number.isSafeInteger(sample)){
        injectTrack({...event,id:`${event.id}:track-child:${listIndex}:${index}`,element:child,
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index],randomSample:sample},owned?admitted:null);continue;
      }
      if(binding.nativeActorHealing===true&&child?.source.type==='ConfigTDamageElementParams'&&cf.damageType?.rawValue===5&&
          cf.snapshot===false&&cf.autoGenerateTags===false&&params&&Number.isSafeInteger(sample)){
        enqueue({...event,id:`${event.id}:heal:${listIndex}:${index}`,kind:'actor-heal',element:child,
          targetEntityId:event.targetEntityId??event.actorId,randomSample:sample,
          ...(childLevelBinding?{levelBinding:childLevelBinding}:{}),
          healingExecutionPolicy:'source-owned-buff-heal-reference',
          sourceSequencePath:[...event.sourceSequencePath,listIndex,index],parentElementId:field.elementConfigId});
        continue;
      }
      const sourceBaseAttack=cf?.snapshot===true&&field.snapshot===false&&cf.attributeID?.rawValue===1&&cf.calculateType?.rawValue===1&&cf.frequency===0;
      const supportedFormulas=params&&[params.function_1,...propertyValueFormulaIds(cf)].every(id=>{
        const matches=formulaIndex.get(id)??[];
        return matches.length===1&&matches[0].formula.every(item=>item.elementType!==1||cf?.snapshot===false&&isSourceBaseAttributeOperand(item)||item.prefix===1&&item.isFilter===0&&
          [1,3].includes(item.targetType)&&(item.typeInt===-19&&item.customInt===0||[-1,-15].includes(item.typeInt)&&item.customInt<0||
            sourceBaseAttack&&item.targetType===3&&item.typeInt===1&&item.customInt===4));
      });
      const stackedOwned=type===4&&owned&&cf?.combineType?.rawValue===4;
      const parentClearsOnFieldExit=field.inheritType?.rawValue===0&&
        (field.clearType?.rawValue===(2|4|8|16)||event.loadoutActivation&&field.clearType?.rawValue===(2|8|64));
      const sourceExitReference=petBattleProperty(event)?CN_PET_BATTLE_CLEAR_POLICY:
        owned&&(field.inheritType?.rawValue===2||parentClearsOnFieldExit)&&policy.updateClock?.policy==='source-unscaled-grid-reference'&&
        scenario.actors.some(actor=>actor.id===(event.sourceEntityId??event.actorId))&&scenario.actors.some(actor=>actor.id===(event.targetEntityId??event.actorId));
      const propertyClearParent=owned&&(sourceExitReference||(event.targetEntityId??event.actorId)===event.actorId&&(event.sourceEntityId??event.actorId)===event.actorId)?event.element:null;
      if((type!==3&&!exclusive&&!coexist&&!stackedOwned)||
          !supportsCnNativeActorPropertySource(child,1,propertyClearParent,sourceExitReference,binding.formulas)||!supportedFormulas||!Number.isSafeInteger(sample)||
          owned&&(![1,3,4,5].includes(cf.combineType.rawValue)||(cf.time>0||field.time>0)&&!policy.updateClock)){
        pendingChildren.push(ref);continue;
      }
      const parentTeamBuff=!owned&&list.conditional&&event.independentTeamProperties?event.teamBuff:null;
      const childEvent={...event,id:`${event.id}:${owned?'owned':'independent'}-property:${index}${list.conditional?`:condition:${listIndex}`:''}`,
        // NoDelElements are freshly parsed, with the attacker's identity as Source.
        ...(parentTeamBuff?{sourceEntityId:event.selfEntityId??event.actorId}:{}),
        sourceSequencePath:[...event.sourceSequencePath,listIndex,index],targetRandomSamples:{0:sample}};
      if(executeLocalTeamProperty(childEvent,{element:child,randomSample:sample,sourceBaseAttack,
        levelBinding:childLevelBinding,parentElementId:field.elementConfigId,owningBuff:owned?admitted:null,parentTeamBuff})!==null)continue;
      const property=compileCnNativeActorPropertyInjection({scenario,event:childEvent,element:child,layerCount:1,index:0,
        evaluate:(id,parameters)=>evaluate(event,id,parameters,sourceBaseAttack),clock:policy.updateClock,effectTimeline:effects(),
        ownedParent:propertyClearParent,sourceExitReference,formulas:binding.formulas});
      if(childLevelBinding)property.journal.levelBinding=childLevelBinding;
      if(property.command){
        let childCommand=admit(property.command,property.journal,event);
        if(owned){
          childCommand={...childCommand,sourceIdentity:{...childCommand.sourceIdentity,ownedParentEffectId:command.effectId,
            ...(cf.combineType.rawValue===3?{ownedBuffApplicationId:admitted.id}:{}),
            ...(event.teamBuff?{teamBuff:event.teamBuff}:{})}};
          const parentKey=`${command.targetId}|${command.effectId}`;
          if(!ownedChildren.has(parentKey))ownedChildren.set(parentKey,new Map());
          ownedChildren.get(parentKey).set(childCommand.effectId,childCommand);
        }
        commands.push(childCommand);layerCommands.push(childCommand);timeline=null;
      }
      journal.push({...property.journal,parentElementId:field.elementConfigId,
        ...(event.teamBuff?{teamBuff:event.teamBuff,...(event.receiverKind==='player'?{kind:'native-player-property-execution'}:{})}:{}),
        ...(event.teamBuff&&stackedOwned?{stackAfter:property.stackAfter}:{}),
        acquisitionKind:owned?'owned-buff-property':'independent-buff-property'});
    }
    if(pendingChildren.length){
      const childIds=new Set();
      for(const ref of pendingChildren){
        const child=nodes.get(`${ref.assetPath}|${ref.localId}`);
        if(child)for(const id of mutationIds(child))childIds.add(id);
        else for(const node of objects)if(Number.isSafeInteger(node.data.fields.elementConfigId))childIds.add(node.data.fields.elementConfigId);
      }
      unknown.push({...event,id:`${event.id}:children`,elementIds:childIds});
      unhandled.push({id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,elementId:field.elementConfigId,
        sourceSequencePath:event.sourceSequencePath,type:event.element.source.type,reason:'native-buff-child-effects-unimplemented',lifecycleApplied:true});
    }
    const fixedBondBuff=event.nativeFixedPetPassive&&field.elementConfigId>=520174004&&field.elementConfigId<=520174012;
    enqueue({...event,id:`${event.id}:after-get`,kind:'actor-element-event',
      actorId:event.receiverKind==='player'?event.actorId:event.targetEntityId??event.actorId,
      ...(event.teamBuff?{elementSourceActorId:event.actorId}:fixedBondBuff?{elementSourceActorId:event.sourceEntityId??event.actorId}:{}),
      selfEntityId:event.targetEntityId??event.actorId,sourceEntityId:event.sourceEntityId??event.actorId,
      selfHeroGrade:binding.gradeByActor?.[event.targetEntityId??event.actorId],
      eventType:10,elementId:field.elementConfigId,
      sourceSequencePath:[...event.sourceSequencePath,childLists.length]});
    if(share&&!pendingChildren.length)share.copies.forEach(recipient=>enqueue({
      ...localTeamReceiver(share.origin,recipient),id:`${event.teamBuff.id}:${recipient.id}`,receiverKind:recipient.kind,
      independentTeamProperties:share.independentProperties,
      // The trigger frees its child IDs only on its own executor.
      sourceTimerParent:share.origin.sourceTimerParent?.targetId===recipient.id?share.origin.sourceTimerParent:undefined,
      // FreshInheritElement restores elapsed time and inheritance on the
      // input instance only, after it has already dispatched fresh copies.
      ...(share.origin.sharedSelfInheritance?{inheritedLifetime:undefined,sharedSelfInheritance:undefined,nativeBuffInheritType:0}:{}),
      teamBuff:{...event.teamBuff,copiedToHero:true}}));
  }
  const pendingGrade=unhandled.filter(event=>event.id?.startsWith('grade-initial:'));
  if(binding.playerControlState&&!teamPlayer)for(const request of binding.playerControlState.requests.filter(row=>row.accepted)){
    if(resolveCnPlayerControlAt(binding.playerControlState,request.timeMs)?.actorId===sourcePlayer?.actorId)continue;
    const current=new Map();
    for(const row of playerShieldHistory.filter(row=>row.timeMs<=request.timeMs))current.set(row.elementId,row);
    if([...current.values()].some(row=>row.count>0&&(elementsById.get(row.elementId)??[]).some(object=>sharedShieldSource(object))))
      throw new Error('共享盾持有期间切换到外部角色的盾转移尚未接入');
  }
  if(pendingGrade.length)throw new Error(`定弦初始效果的子项尚未接入：${pendingGrade.map(event=>event.sourceKey??event.elementId??event.id).join('；')}`);
  const resolveTrackGroups=({actorId,skillId,subSkillIndex,timeMs,sourceSequencePath})=>{
    const matches=f=>f.skillSubSkillPairs.some(pair=>pair.fields.skillId===skillId&&(pair.fields.subSkillIndex===-1||pair.fields.subSkillIndex===subSkillIndex));
    const pendingTrack=trackGroupObjects.length?unknown.find(entry=>entry.actorId===actorId&&(before(entry,timeMs,sourceSequencePath)||entry.actionId===null&&entry.timeMs===0)&&
      trackGroupObjects.some(object=>entry.elementIds.has(object.data.fields.elementConfigId)&&matches(object.data.fields))):null;
    if(pendingTrack)throw new Error(`动作分组依赖尚未接入的效果（${pendingTrack.element?.data.fields.elementConfigId??pendingTrack.sourceElementId??pendingTrack.id}）`);
    const active=resolveActiveEffectsAt(effects(),timeMs,{targetKind:'actor',targetId:actorId,calculatorOnly:true,settlingSourceSequencePath:sourceSequencePath});
    const activeIds=new Set(active.map(effect=>effect.effectId)),selected=[];
    for(const effect of active){
      if(effect.sourceIdentity?.ownedParentEffectId&&!activeIds.has(effect.sourceIdentity.ownedParentEffectId))continue;
      const object=nodes.get(`${effect.sourceIdentity?.targetAsset}|${effect.sourceIdentity?.targetLocalId}`);
      if(supportsCnNativeTrackGroupSource(object)&&matches(object.data.fields))selected.push(object);
    }
    if(!selected.length)return null;
    const priority=Math.max(...selected.map(object=>object.data.fields.priority));
    const highest=selected.filter(object=>object.data.fields.priority===priority);
    const whitelist=highest.reduce((mask,object)=>mask|object.data.fields.whitelistTrackGroups,0);
    return {forbiddenGroupMask:whitelist?~whitelist:0,locked:whitelist!==0,priority,whitelistTrackGroups:whitelist,
      sources:highest.map(object=>`${object.source.assetPath}|${object.source.localId}`)};
  };
  for(const entry of coffinAgents.values())if(entry.bulletRuntime){
    entry.bulletRuntime.finish();entry.consumeBullets();
    for(const cast of nativeCoffinCasts.filter(cast=>cast.instanceId===entry.request.instanceId&&cast.hasIncrementalProjectiles)){
      const rows=entry.bulletAggregate.unhandled.filter(row=>row.nativeCoffinCastId===cast.id);
      const unknownProjectile=rows.some(row=>row.reason!=='spatial-predicate-unbound-branch-outcome-known'&&
        !(row.reason==='bullet-presentation-not-rendered'&&row.kind==='native-bullet-presentation-source'&&row.action?.actionType===7&&
          row.presentationRendered===false&&row.numericalSideEffects===false)&&
        !(row.reason==='spatial-outcome-pending-combat-output-invariant'&&
          row.proof?.policy==='assumed-contact-injection-before-possible-stop'&&row.proof.childSpawnCount===0));
      const incomplete=entry.bulletAggregate.shooters.some(shooter=>shooter.nativeCoffinCastId===cast.id&&!shooter.complete&&!shooter.cancelled)||
        entry.bulletAggregate.spawns.some(spawn=>spawn.nativeCoffinCastId===cast.id&&spawn.birthTimePending);
      cast.mechanicPending=cast.mechanicPending===true||unknownProjectile;
      cast.observationIncomplete=cast.observationIncomplete===true||incomplete;
      cast.executionPending=cast.mechanicPending||cast.observationIncomplete;
      if(cast.executionPending&&!cast.pendingRecorded){cast.pendingRecorded=true;unhandled.push({...cast,
        reason:cast.mechanicPending?'native-coffin-projectiles-pending':'native-coffin-program-observation-incomplete'});}
    }
  }
  for(const entry of nativeEnemyAgents.values())if(entry.bulletRuntime){
    entry.bulletRuntime.finish();entry.consumeBullets();
    for(const cast of nativeEnemyCasts.filter(cast=>cast.instanceId===entry.request.instanceId&&cast.projectileRequests>0)){
      cast.projectileExecution={spawnedRoots:cast.projectileExecution?.spawnedRoots??0,
        unhandled:entry.bulletAggregate.unhandled.filter(row=>row.nativeEnemyCastId===cast.id),
        shooterPending:entry.bulletAggregate.shooters.some(row=>row.nativeEnemyCastId===cast.id&&!row.complete&&!row.cancelled)};
    }
  }
  const coffinOutputAdmitted=row=>{
    const cast=coffinCastById.get(row.nativeCoffinCastId),timeMs=row.nativeCoffinProjectileOriginTimeMs??row.timeMs??row.requestTimeMs;
    return cast.interruptedAtMs==null||timeMs<cast.interruptedAtMs||timeMs===cast.interruptedAtMs&&
      compareSourceSequencePaths(row.nativeCoffinProjectileOriginSequencePath??row.sourceSequencePath,cast.interruptionSourceSequencePath)<0;
  };
  for(const key of Object.keys(nativeCoffinPrograms))nativeCoffinPrograms[key]=nativeCoffinPrograms[key].filter(coffinOutputAdmitted);
  const nativeCoffinOutcomes=[...coffinAgents.values()].map(entry=>{
    const casts=nativeCoffinCasts.filter(cast=>cast.instanceId===entry.request.instanceId&&cast.admitted);
    const mechanicsComplete=!!entry.request.source&&!entry.request.lifecyclePending&&casts.every(cast=>cast.mechanicPending===false)&&
      !unhandled.some(row=>row.id?.startsWith(entry.request.id)&&row.reason!=='native-coffin-program-observation-incomplete');
    return {instanceId:entry.request.instanceId,creationRequestId:entry.request.creationRequestId,actorId:entry.request.actorId,
      actionId:entry.request.actionId,sourceKey:entry.request.sourceKey,mechanicsComplete,
      ...(entry.releasedAtMs!=null?{releasedAtMs:entry.releasedAtMs,releaseSourceSequencePath:entry.releaseSourceSequencePath}:{}),
      ...(entry.request.friendlyPlacementReference?{friendlyPlacementReference:entry.request.friendlyPlacementReference}:{}),
      observationIncomplete:entry.request.nativeAgent==='ElfItem'?false:!entry.released||casts.some(cast=>cast.observationIncomplete===true),
      ...(entry.request.nativeAgent==='ElfItem'?{nativeAgent:'ElfItem',state:entry.agent.snapshot(),
        finalPose:entry.motion.pose(),lifecyclePending:entry.request.lifecyclePending,continuousObservation:true}:{} )};
  });
  const nativeEnemyOutcomes=[...nativeEnemyAgents.values()].map(entry=>{
    const {agent,request,areas}=entry;
    if(entry.propertyEffects){entry.propertyEffects.finish();flushEntityEffects(entry);}
    const state=agent.snapshot();
    for(const row of agent.journal())nativeEnemyJournal.push(row);
    return {instanceId:request.instanceId,actorId:request.actorId,actionId:request.actionId,creationRequestId:request.creationRequestId,
      sourceKey:request.sourceKey,unitId:request.unitId,nativeEntityKind:'enemy',timeMs:request.timeMs,
      destroyedAtMs:request.destroyedAtMs,destructionReason:request.destructionReason,initialPose:request.initialPose,
      ...(request.summonLifetimeReference?{summonLifetimeReference:request.summonLifetimeReference}:{}),
      sourceSkillId:request.sourceSkillId,sourceSkillLevel:request.sourceSkillLevel,skillLevel:1,
      casts:nativeEnemyCasts.filter(cast=>cast.instanceId===request.instanceId),ownEffects:nativeEnemyOwnEffects.filter(effect=>effect.instanceId===request.instanceId).map(effect=>{
        if(effect.status!=='scheduled-to-shared-native-trigger')return effect;
        const listener=enemyDamageListeners.find(listener=>listener.origin.id===effect.id),evaluation=journal.find(row=>row.id===effect.id&&row.admission);
        return {...effect,status:listener?'registered-source-enemy-after-damage':evaluation?.admission.admitted===false?
          'source-trigger-admission-rejected':'pending-native-entity-effect',...(evaluation?{admission:evaluation.admission,condition:evaluation.condition}:{}),
          ...(listener?{eventType:listener.runtime.eventType,listenerEndMs:listener.endMs}:{} )};
      }),
      areas:areas.map(area=>area.snapshot()),sceneReference:request.sceneReference,
      lifecyclePending:request.lifecyclePending===true,
      ...(entry.propertyEffects?{propertyEffects:{policy:'source-instance-target-state-reference',journal:entry.propertyEffects.journal,
        commands:entry.propertyEffects.commands,pending:entry.propertyEffects.pending}}:{}),
      mechanicsComplete:false,combatWorldIntegrated:false,observationIncomplete:!state.dead,state};
  });
  for(const {cast}of activePassivePlayers.values()){
    cast.observationIncomplete=true;
    unhandled.push({...cast,reason:'native-passive-program-observation-incomplete'});
  }
  loadoutSkillStop.assertComplete();
  return {commands:layerCommands,journal,nativeLoadoutEvents,commonMarkGains,commonMarkConsumptions,markExecutions,consumePackEvents,sourceDamageEvents,shieldEvents,buffCommands,buffJournal,healingApplications,entityHealingJournal,entityHealingStates,unhandled,resolveProperty,resolveTrackGroups,skillCastListeners,immediateSkillCasts,skillIndexEvents,timedActorListeners,
    nativePassiveCasts,nativePassivePrograms,triggeredTargetEvents,targetBreakSubscriptions,
    lightAdditionalHits,targetAdmissions,nativeSpApplications,petGeneSpRecoveries,petGeneCooldownAdjustments,cooldownModifications,nativeCoffinCasts,nativeCoffinPrograms,nativeCoffinBulletRuns,nativeCoffinFreezeRequests,nativeEnemyFreezeRequests,nativeCoffinOutcomes,coffinDamageListeners,
    nativeEnemyOutcomes,nativeEnemyJournal,nativeEnemyTargetEvents,enemyDamageListeners,actorDamageListeners,actualOwnerListeners,nativeEnemyBulletRuns,hasExecutedElement,requireKnownElementState,readLoadoutOwnerElementCountAt,resolveActorUntaggedAttributeQ16,sourcePlayerElements:playerShieldHistory,petSkillRequests,petSkillIndexRequests,initialStatePolicy:policy.policy};
}
