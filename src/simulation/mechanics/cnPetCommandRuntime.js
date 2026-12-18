import {createCnFeedbackProgramSession} from './cnActionProgramLifecycle';
import {parseCnNativeAttributePairs} from './cnNativeActorBaseAttributes';
import {resolveCnPlayerControlAt} from './cnPlayerSwitchState';
import {settleCnHitSp} from './cnCombatCalculations';
import {createCnBulletReferenceBinding} from './cnBulletReferenceBinding';
import {CN_PET_BONE_WORLD_REFERENCE,CN_PET_ROOT_SHOOT_REFERENCE,CN_PET_ANIMATED_SHOOT_REFERENCE} from './cnBulletShootClock';
import {evaluateCnAnimationCurve,evaluateCnNativeCurve} from './cnNativeCurve';
import {qFromFloat,qMul,qToNumber} from './verifiedCombatFormulaRuntime';
import {lerpCnGroundQuaternionForward,normalizeCnBulletVector,signedAngleCnBulletVectors} from './cnBulletSteering';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import historicalFieldSource from '../../data/cnPetFieldSource.json';
import publicPetPlacement from '../../data/cn3217420PetPlacementReference.json';
import fixedAreaAnchors from '../../data/generated/cn3217420PetFixedAreaAnchors.json';
import geneSkillGraphs from '../../data/generated/cn3217420PetGeneSkills.json';
import livePetPlacement from '../../data/cn35102511PetPlacementReference.json';
import liveFixedAreaAnchors from '../../data/generated/cn35102511PetFixedAreaAnchors.json';
import liveGeneSkillGraphs from '../../data/generated/cn35102511PetGeneSkills.json';
import {CN_PET_JOINT_STRIKE_SLOT,inspectCnPetPanel} from '../../domain/cnPetPlanning';
import {getCnPanelCultivationCatalog,resolveCnPetFavorabilityEffects,resolveCnPetPotentialAttributes,resolveCnPetGeneEffects,resolveCnPetCodexBonus} from '../../domain/cnPanelCultivation';
import {compileCnClientAttributeModules} from './cnProtocolAttributes';
import {resolveCnCommonStackSource} from '../../domain/cnCommonMarks';
import {createDeterministicCriticalRandomSource} from '../runtime/criticalRandomSource';
import {bindCnOwnedElementLevelParameters,resolveCnPetElementLevelParameters,supportsCnOwnSpSource} from './cnSpRecovery';
import {evaluateCnNativeFormula} from './cnNativeFormula';
import {createCnPetSkillForms} from './cnSkillIndexState';
import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_SOURCE_ID,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';
import {isCnHandoffProbeInput} from './cnHandoffProbe';
import {cnActionRejection} from '../../domain/cnActionRejection';

function createCnPetTimedFormTreeFallback({source,objects,record}){
  const forms=source.alternateForms??[];
  if(!forms.length)return null;
  const timers=new Map(),markers=new Map(),active=new Map(),finiteRequests=new Map();
  const keyOf=element=>`${element.source.assetPath}|${element.source.localId}`;
  const byRef=ref=>ref&&!ref.null&&objects.get(`${ref.assetPath}|${ref.localId}`);
  const guaranteed=f=>f?.formulaParams?.fields?.function_1===1&&f.formulaParams.fields.formulaParamValues[6]>=10000;
  const battleClear=f=>[0,2,64,66,74].includes(f.clearType?.rawValue)&&f.inheritType?.rawValue===0;
  const isSelector=element=>{
    const f=element?.data.fields;
    return element?.source.type==='ConfigTSwitchSkillIndexElementParams'&&guaranteed(f)&&f.executeTargetType?.rawValue===0&&
      f.combineType?.rawValue===3&&battleClear(f)&&f.duration===-1&&f.setSkillCDOnFree===false&&
      (f.switchOriginalSkill===false||source.slots[f.skillSlot?.rawValue]?.skillId===f.skillID)&&
      forms.some(form=>form.skillId===f.skillID&&form.requestedSkillIndex===f.subSkillIndex)?f:null;
  };
  const isDispel=element=>{
    const f=element?.data.fields;
    return element?.source.type==='ConfigTImmuneElementParams'&&guaranteed(f)&&f.elementImmuneType?.rawValue===1&&
      f.executeTargetType?.rawValue===0&&f.immuneCampType?.rawValue===0&&f.immuneType?.rawValue===2&&
      f.immuneLayerType?.rawValue===1&&f.destroySelf===-1&&f.combineType?.rawValue===3&&battleClear(f)&&
      f.formulaParams?.fields?.function_2===5&&Number.isSafeInteger(f.formulaParams.fields.formulaParamValues[0])&&
      f.formulaParams.fields.formulaParamValues[0]>0&&Array.isArray(f.elementDataList)&&
      f.elementDataList.map(byRef).every(target=>target?.source.type==='ConfigTBuffElementParams')?
      {targets:f.elementDataList.map(byRef),ms:f.formulaParams.fields.formulaParamValues[0]}:null;
  };
  const isMarkerBuff=(element,parents=new Set())=>{
    const f=element?.data.fields;
    if(element?.source.type!=='ConfigTBuffElementParams'||!guaranteed(f)||f.executeTargetType?.rawValue!==0||
        !battleClear(f)||f.combineType?.rawValue!==3||f.time!==-1||f.snapshot!==false||f.frequency!==0||
        f.pauseWhenExecutorLeave!==false||f.stateType!==0||f.mutuallyExclusiveId!==0||f.cancelWithTags?.length||
        f.conditionElements?.length||f.injectElementList?.length||f.notDelElementList?.length||
        parents.has(keyOf(element)))return null;
    const nextParents=new Set([...parents,keyOf(element)]);
    const owned=(f.injectElementDataList??[]).map(byRef),independent=(f.notDelElementDataList??[]).map(byRef);
    const children=[...owned,...independent];
    if(children.some(child=>!child||(!isTimer(child,nextParents)&&!isMarkerBuff(child,nextParents)&&!isSelector(child)&&!isDispel(child))))return null;
    return {owned,independent};
  };
  const isTimer=(element,parents=new Set())=>{
    const f=element?.data.fields;
    if(element?.source.type!=='ConfigTTriggerElementParams'||!guaranteed(f)||f.triggerType?.rawValue!==0||
        f.triggerParam1!==0||!Number.isSafeInteger(f.triggerParam2)||f.triggerParam2<=0||f.duration!==-1||
        f.combineType?.rawValue!==3||!battleClear(f)||f.executeTargetType?.rawValue!==0||f.snapshot!==false||
        f.triggerTargetType?.rawValue!==0||f.triggerConditionList?.length||f.zeroEffectList?.length||
        f.finishEffectList?.length||!f.triggerEffectList?.length||parents.has(keyOf(element)))return null;
    const nextParents=new Set([...parents,keyOf(element)]);
    const children=[];
    for(const {fields:e}of f.triggerEffectList){
      const child=byRef(e.targetElementUID);
      if(!child||e.effectType?.rawValue!==0||e.targetType?.rawValue!==0||e.considerInterrupt||e.bParam1||e.bParam2||e.bParam3||
          (!isMarkerBuff(child,nextParents)&&!isSelector(child)&&!isDispel(child)))return null;
      children.push(child);
    }
    return {delaySeconds:qToNumber(qFromFloat(f.triggerParam2/1000)),children,elementId:f.elementConfigId};
  };
  const isBlocked=f=>!f.types?.some(tag=>tag===10000||tag===501)&&
    [...markers.values()].some(m=>m.blockedIds?.has(f.elementConfigId));
  const clear=(element,event,ownedBy=null)=>{
    const k=keyOf(element),m=markers.get(k);
    if(m&&(!ownedBy||ownedBy===m.ownedBy)){
      markers.delete(k);
      for(const child of m.owned??[])clear(child,event,m.event.id);
      record({...event,kind:'native-pet-form-element-removed',elementId:element.data.fields.elementConfigId});
    }
    if(!ownedBy)timers.delete(k);
  };
  const installNode=(element,event,ownedBy=null)=>{
    const sel=isSelector(element);
    if(sel){
      if(isBlocked(sel))return true;
      active.set(sel.skillID,sel.subSkillIndex);
      finiteRequests.delete(sel.skillID);
      record({...event,kind:'native-pet-skill-form-selected',skillId:sel.skillID,requestedSkillIndex:sel.subSkillIndex,elementId:sel.elementConfigId});
      return true;
    }
    const disp=isDispel(element);
    if(disp){
      if(isBlocked(element.data.fields))return true;
      const targets=disp.targets.filter(t=>!t.data.fields.types?.some(tag=>tag===10000||tag===501));
      for(const t of targets)clear(t,event);
      const ids=targets.map(t=>t.data.fields.elementConfigId);
      markers.set(keyOf(element),{event,elapsedSeconds:0,durationSeconds:qToNumber(qFromFloat(disp.ms/1000)),blockedIds:new Set(ids)});
      record({...event,kind:'native-pet-form-dispel',elementId:element.data.fields.elementConfigId,filteredElementIds:ids});
      return true;
    }
    const timer=isTimer(element);
    if(timer){
      timers.set(keyOf(element),{...timer,elapsedSeconds:0,event,ownedBy});
      return true;
    }
    const buf=isMarkerBuff(element);
    if(!buf)return false;
    const k=keyOf(element),app={...event,id:`${event.id}:form-element:${k}`};
    clear(element,app);
    markers.set(k,{...buf,event:app,ownedBy});
    record({...app,kind:'native-pet-form-element-applied',elementId:element.data.fields.elementConfigId});
    for(const [index,child]of [...buf.owned,...buf.independent].entries())
      installNode(child,{...app,sourceSequencePath:[...app.sourceSequencePath,index]},index<buf.owned.length?app.id:null);
    return true;
  };
  return {
    install:(element,event)=>{
      const f=element?.data.fields;
      if(element?.source.type!=='ConfigTBuffElementParams'||!f?.injectElementDataList?.some(ref=>isTimer(byRef(ref))))return false;
      return installNode(element,event);
    },
    installRequest(request){
      const element=objects.get(request.sourceKey),f=element?.data.fields;
      const {targetSkillId,formIndex,durationMs,targetSlot}=request;
      if(element?.source.type!=='ConfigTSwitchSkillIndexElementParams'||f.elementConfigId!==request.elementId||
          !guaranteed(f)||f.executeTargetType?.rawValue!==0||f.combineType?.rawValue!==3||
          f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0||f.snapshot!==false||
          f.switchOriginalSkill!==false||f.setSkillCDOnFree!==false||f.overrideSkillCDOnExecute!==false||
          f.skillID!==targetSkillId||f.subSkillIndex!==formIndex||f.duration!==durationMs||durationMs<=0||
          source.slots[targetSlot]?.skillId!==targetSkillId||
          !forms.some(row=>row.skillId===targetSkillId&&row.requestedSkillIndex===formIndex))
        throw new Error('奇波换形请求与实际拥有技能及原生元素不一致');
      active.set(targetSkillId,formIndex);
      finiteRequests.set(targetSkillId,{request,elapsedSeconds:0,durationSeconds:qToNumber(qFromFloat(durationMs/1000))});
      record({...request,kind:'native-pet-skill-form-selected',skillId:targetSkillId,requestedSkillIndex:formIndex});
    },
    selected:skillId=>active.get(skillId),
    update({timeMs,sourceSequencePath,deltaSeconds}){
      for(const [skillId,window]of finiteRequests){
        if(window.request.timeMs>=timeMs)continue;
        window.elapsedSeconds=Math.fround(window.elapsedSeconds+deltaSeconds);
        if(window.elapsedSeconds<window.durationSeconds)continue;
        finiteRequests.delete(skillId);
        active.delete(skillId);
        record({...window.request,id:`${window.request.id}:form-expiry`,timeMs,sourceSequencePath,
          kind:'native-pet-skill-form-reset',skillId,requestedSkillIndex:0,reason:'source-lifetime'});
      }
      const expiring=[];
      for(const [k,m]of markers){
        if(!m.blockedIds||m.event.timeMs>=timeMs)continue;
        m.elapsedSeconds=Math.fround(m.elapsedSeconds+deltaSeconds);
        if(m.elapsedSeconds>=m.durationSeconds)expiring.push([k,m]);
      }
      for(const [index,[k,timer]]of [...timers].entries()){
        if(timer.event.timeMs>=timeMs)continue;
        timer.elapsedSeconds=Math.fround(timer.elapsedSeconds+deltaSeconds);
        if(timer.elapsedSeconds<=timer.delaySeconds)continue;
        timers.delete(k);
        const event={...timer.event,id:`${timer.event.id}:form-timer:${timer.elementId}`,timeMs,
          sourceSequencePath:[...sourceSequencePath,index]};
        record({...event,kind:'native-pet-form-timer',elementId:timer.elementId,attempted:true,passed:true,count:1,elapsedSeconds:timer.elapsedSeconds});
        timer.children.forEach((child,order)=>installNode(child,{...event,sourceSequencePath:[...event.sourceSequencePath,order]}));
      }
      for(const [k,m]of expiring)if(markers.get(k)===m)markers.delete(k);
    },
  };
}

export const CN_PET_COMMAND_REFERENCE='source-fixed-boss-received-pet-command-reference';
// Cast-only scope is for source candidates without a validated world pose.
// The default workbench uses the projectile path only with a ready source.
export const CN_PET_ORDINARY_CAST_REFERENCE='source-fixed-boss-pet-ordinary-cast-reference';
export const CN_PET_ORDINARY_PROJECTILE_REFERENCE='source-fixed-boss-pet-ordinary-projectile-reference';
const projectileSourceReady=source=>source.binding==='normal-companion-signature-blink-and-ordinary'&&
  source.ordinaryResponseSource?.runtimeReady===true&&source.ordinaryResponseSource.contactPolicy==='source-stationary-point-contact-reference';
const isBatchPetSource=source=>source.binding==='normal-companion-source-slot-catalogue';
const supportsPetBanish=element=>{
  const fields=element?.data.fields,formula=fields?.formulaParams?.fields;
  return element?.source.type==='ConfigTSpecialElementParams'&&fields.specialElementType?.rawValue===2&&
    fields.intParam1===1&&fields.intParam2===1&&fields.intParam3===1&&fields.intParam4===0&&fields.snapshot===false&&
    fields.combineType?.rawValue===3&&fields.executeTargetType?.rawValue===0&&fields.clearType?.rawValue===0&&
    Number.isSafeInteger(fields.time)&&fields.time>0&&formula?.function_1===1&&formula.formulaParamValues[6]===10000;
};

function sampleCnPetLaunchMotion({bake,prefix,frame,fps,placement,target,controllingHeroPosition,groundHeight,objects}){
  const f=Math.fround,axes=['x','y','z'];
  const animation=prefix.filter(op=>op.behaviorType==='ConfigAnimationBehaviorData');
  const rotations=prefix.filter(op=>op.behaviorType==='ConfigRotateBehaviorData');
  const translations=prefix.filter(op=>op.behaviorType==='ConfigTranslateBehaviorV2Data');
  if(!animation.length||animation[0].startFrame!==0||!placement||!target?.selectable||!Number.isFinite(fps)||fps<=0||bake.rootScale!==1)return null;
  const usesRootMotion=animation[0].fields.rootmotion;
  if(typeof usesRootMotion!=='boolean'||animation.some(op=>op.fields.rootmotion!==usesRootMotion))return null;
  const flatRoot=bake.clips.every(clip=>clip.hasPositionRecord===false||
    clip.positionCurves.y.keys.every(key=>key.value===0&&key.inTangent===0&&key.outTangent===0));
  const stationaryEffects=(key,path=[])=>{
    const object=objects.get(key),fields=object?.data?.fields;
    if(!fields||path.includes(key))return false;
    const type=object.source.type;
    if(type==='ConfigTFxElementParams')return [0,1].includes(fields.fxElementType?.rawValue);
    if(type==='ConfigTImmuneElementParams')return true;
    if(type==='ConfigTSwitchSkillIndexElementParams')return true;
    if(type==='ConfigTTriggerElementParams'){
      return fields.triggerType?.rawValue===1&&fields.triggerParam1===6&&
        !fields.zeroEffectList?.length&&!fields.finishEffectList?.length&&
        (fields.triggerEffectList??[]).every(effect=>{
          const f=effect.fields,ref=f?.targetElementUID;
          return f?.effectType?.rawValue===0&&ref?.assetPath&&ref.localId!=null&&!ref.null&&
            stationaryEffects(`${ref.assetPath}|${ref.localId}`,[...path,key]);
        });
    }
    if(type==='ConfigTChangePropertyElementParams')return fields.attributeID?.rawValue===8&&
      !fields.changePeopertyConditionArrayDatas?.length;
    if(type==='ConfigTStackElementParams')return !!resolveCnCommonStackSource(object);
    if(type!=='ConfigTBuffElementParams')return false;
    // Holder buffs can start child elements. Keep the actual child scope
    // in the root-motion proof rather than trusting a display name.
    const children=Object.values(fields).filter(Array.isArray).flat().filter(ref=>ref?.assetPath&&ref.localId!=null&&!ref.null);
    return children.every(ref=>stationaryEffects(`${ref.assetPath}|${ref.localId}`,[...path,key]));
  };
  const supported=prefix.every(op=>{
    const fields=op.fields;
    if(op.behaviorType==='ConfigRotateBehaviorData'){
      if(!(fields.targetType?.rawValue===0||
        fields.targetType?.rawValue===1&&axes.every(axis=>Number.isFinite(controllingHeroPosition?.[axis])))||
        fields.offsetAngle!==0||fields.checkMinDisThreshold!==false||fields.enableIK!==false)return false;
      if(fields.rotateType?.rawValue===0)return fields.checkOnce===false&&Number.isFinite(fields.maxRotateSpeed)&&fields.maxRotateSpeed>=0;
      return fields.rotateType?.rawValue===1&&fields.checkOnce===true&&fields.recordFacing===false&&
        Number.isSafeInteger(fields.frameCount)&&fields.frameCount>0&&fields.curve?.fields?.warpMode?.rawValue===2;
    }
    if(op.behaviorType==='ConfigSpecialStateBehaviorData')return !fields.elementList?.length&&
      (fields.specialStateType?.rawValue===5||fields.specialStateType?.rawValue===1&&fields.battlePropertyType?.rawValue===113||
        flatRoot&&[3,7].includes(fields.specialStateType?.rawValue)||
        fields.specialStateType?.rawValue===14&&fields.bindBoneNameVS?.value!==bake.boneName);
    if(op.behaviorType==='ConfigMoveControlBehaviorData'){
      // New MoveControl enables input without replacing the skill's root or
      // facing mode when these three explicit overrides are disabled.
      return fields.useNewMoveControl===true&&fields.canMove===true&&fields.canRotate===true&&
        [fields.translationMethod,fields.moveSpeed,fields.rotationAngleSpeed].every(value=>value?.fields?.toggled===false);
    }
    if(op.behaviorType==='ConfigTranslateBehaviorV2Data'){
      const common=flatRoot&&Number.isFinite(groundHeight)&&placement.position.y===groundHeight&&
        fields.targetAxis?.rawValue===0&&fields.orientationType?.rawValue===0&&fields.accumulatedVelocity===true&&
        fields.customSpace===false&&fields.m_angleOffset===0&&axes.every(axis=>fields.offsetPosition?.[axis]===0)&&
        Number.isFinite(fields.spacing)&&Number.isFinite(fields.maxDistance)&&fields.maxDistance>=0&&
        fields.distanceCurve?.fields?.warpMode?.rawValue===2&&op.endFrame>op.startFrame;
      if(!common)return false;
      if(fields.type?.rawValue===1&&fields.targetType?.rawValue===0&&fields.ground===true&&fields.toGround===true&&
          fields.awayFrom===false&&target.position.y===groundHeight)return true;
      if(bake.creatorFollowInitialization!==true||fields.maxHeight!==0||fields.followForward!==false||
          fields.ground!==false||fields.toGround!==false)return false;
      return fields.type?.rawValue===0&&Number.isFinite(fields.moveDistance)&&fields.moveDistance>=0&&fields.awayFrom===false||
        fields.type?.rawValue===1&&fields.targetType?.rawValue===3&&fields.awayFrom===true&&
          controllingHeroPosition?.y===groundHeight&&axes.every(axis=>Number.isFinite(controllingHeroPosition?.[axis]));
    }
    // Casting to the caster's Pet from a Pet does not select a target.
    if(op.behaviorType==='ConfigBoardCastBehaviorData')return fields.boardCastType?.rawValue===2&&fields.eventType?.rawValue===1&&
      !fields.elementList?.length;
    // The actual cast has already reached its injection frame. The input
    // window starting here cannot change the earlier root motion prefix.
    if(op.behaviorType==='ConfigEventBridgeBehaviorData')return op.startFrame===frame&&fields.bridge?.rawValue===3;
    if(op.opcode==='inject-own')return op.ownElements.every(ref=>ref.resolved&&stationaryEffects(ref.sourceKey));
    if(op.opcode==='inject-window')return fields.targetType?.rawValue===1;
    return ['ConfigAnimationBehaviorData','ConfigCreateBulletBehaviorData','ConfigEffectBehaviorData','ConfigFxBehaviorData',
      'ConfigCameraBehaviorData','ConfigAudioBehaviorData','ConfigEmoteBehaviorData'].includes(op.behaviorType);
  });
  if(!supported)return null;
  const clips=animation.map(op=>{
    const fields=op.fields,clip=bake.clips.find(row=>row.name===fields.selectedStateNameVS?.value);
    const fade=f(fields.fadeTime/1000),speed=fields.segmentedAnimation?fields.aniPlaySpeed:1;
    if(!clip||fields.useBlendTree!==false||!Number.isFinite(fade)||fade<0||
        !Number.isFinite(speed)||speed<=0||!Number.isFinite(clip.duration)||clip.duration<=0||
        fields.segmentedAnimation&&fade===0&&!(fields.defaultAniLength>0))return null;
    const from=fields.segmentedAnimation?fields.aniStartFrame*(fade===0?clip.duration/fields.defaultAniLength:1/fps):0;
    return {clip,op,from:f(from),fade,speed:f(speed)};
  });
  if(clips.some((clip,index)=>!clip||index>0&&(clip.op.startFrame-clips[index-1].op.startFrame)/fps<clips[index-1].fade))return null;
  let position={...placement.position},active=0;
  const angle=placement.rotationEuler.y*Math.PI/180;
  let forward={x:f(Math.sin(angle)),y:0,z:f(Math.cos(angle))};
  const fixedTimeStarts=new Map(),followStarts=new Map(),stepSeconds=f(1/fps);
  const sample=(state,axis,time)=>{
    const {clip}=state,start=clip.positionCurves[axis].keys[0].value,end=clip.positionCurves[axis].keys.at(-1).value;
    const loops=clip.loop?Math.floor(time/clip.duration):0;
    const cursor=clip.loop?f(time-loops*clip.duration):Math.min(time,clip.duration);
    return f(evaluateCnAnimationCurve(clip.positionCurves[axis],cursor).value+f(loops*f(end-start)));
  };
  const delta=(state,axis,step)=>{
    if(!state||!usesRootMotion||state.clip.hasPositionRecord===false)return 0;
    const from=f(state.from+f((step-state.op.startFrame)/fps*state.speed));
    const to=f(from+state.speed/fps);
    return f(sample(state,axis,to)-sample(state,axis,from));
  };
  for(let step=0;step<frame;step++){
    if(clips[active+1]?.op.startFrame===step)active++;
    for(const op of rotations)if(step>=op.startFrame&&step<op.startFrame+op.fields.frameCount){
      const toward=op.fields.targetType.rawValue===1?controllingHeroPosition:target.position;
      const desired=normalizeCnBulletVector({x:f(toward.x-position.x),y:0,z:f(toward.z-position.z)});
      if(op.fields.rotateType.rawValue===1){
        // FixedTime snapshots the starting facing and target position. With
        // recordFacing disabled it re-aims at that point from the current root.
        if(step===op.startFrame)fixedTimeStarts.set(op,forward);
        if(desired.x||desired.z){
          const progress=qFromFloat(f((step-op.startFrame)/op.fields.frameCount));
          const weight=evaluateCnNativeCurve(op.fields.curve.fields,progress).value;
          forward=lerpCnGroundQuaternionForward(fixedTimeStarts.get(op),desired,Math.max(0,Math.min(1,weight)));
        }
        continue;
      }
      if(desired.x||desired.z){
        const degrees=Math.abs(signedAngleCnBulletVectors(forward,desired));
        forward=lerpCnGroundQuaternionForward(forward,desired,degrees>0?Math.min(1,f(op.fields.maxRotateSpeed/degrees)):1);
      }
    }
    const clip=clips[active];
    // Like the fixed Enemy reference, sample the current authored fade at
    // the start of the frame. The initial field stance has no displacement.
    const weight=clip.fade>0?Math.min(1,f((step-clip.op.startFrame)/fps/clip.fade)):1;
    const local=Object.fromEntries(axes.map(axis=>[axis,f(f(delta(clip,axis,step)*weight)+
      (weight<1?f(delta(clips[active-1],axis,step)*f(1-weight)):0))]));
    let translateX=0,translateZ=0;
    for(const op of translations)if(step>=op.startFrame&&step<op.endFrame){
      const fields=op.fields;
      const fixedDistance=fields.type.rawValue===0;
      const targetPosition=fields.targetType.rawValue===3?controllingHeroPosition:target.position;
      if(step===op.startFrame){
        if(fixedDistance){
          followStarts.set(op,{x:qFromFloat(f(forward.x*fields.moveDistance)),z:qFromFloat(f(forward.z*fields.moveDistance)),
            length:f(fields.moveDistance),progress:0n});
        }else{
          // FollowTarget records its destination once before evaluating the source curve.
          const away=normalizeCnBulletVector({x:f(position.x-targetPosition.x),y:0,z:f(position.z-targetPosition.z)});
          const x=f(f(targetPosition.x+f(away.x*fields.spacing))-position.x);
          const z=f(f(targetPosition.z+f(away.z*fields.spacing))-position.z);
          const length=f(Math.hypot(x,z)),scale=length>fields.maxDistance?f(fields.maxDistance/length):1;
          followStarts.set(op,{x:qFromFloat(f(x*scale)),z:qFromFloat(f(z*scale)),length:f(length*scale),progress:0n,
            ...(fields.awayFrom?{destination:{x:f(position.x+f(x*scale)),z:f(position.z+f(z*scale))}}:{})});
        }
      }
      const source=followStarts.get(op);
      if(source.destination){
        const facing=f(f(forward.x*f(source.destination.x-position.x))+f(forward.z*f(source.destination.z-position.z)));
        const distance=f(Math.hypot(f(position.x-targetPosition.x),f(position.z-targetPosition.z)));
        if(facing<=0||distance<=f(fields.spacing+f(.3)))source.length=0;
      }
      const age=f(f((step-op.startFrame)*stepSeconds)/f((op.endFrame-op.startFrame)*stepSeconds));
      const evaluated=BigInt(evaluateCnNativeCurve(fields.distanceCurve.fields,qFromFloat(age)).rawQ16);
      const progress=evaluated>65536n?65536n:evaluated;
      const x=qToNumber(qMul(source.x,progress)-qMul(source.x,source.progress));
      const z=qToNumber(qMul(source.z,progress)-qMul(source.z,source.progress));
      source.progress=progress;
      const length=f(Math.hypot(x,z)),scale=length>source.length?f(source.length/length):1;
      source.length=f(source.length-f(length*scale));
      translateX=f(translateX+f(x*scale));translateZ=f(translateZ+f(z*scale));
    }
    position={x:f(position.x+f(f(f(forward.z*local.x)+f(forward.x*local.z))+translateX)),y:f(position.y+local.y),
      z:f(position.z+f(f(-f(forward.x*local.x)+f(forward.z*local.z))+translateZ))};
  }
  return {...placement,position,rotationEuler:{x:0,y:f(Math.atan2(forward.x,forward.z)*180/Math.PI),z:0}};
}
const isOrdinarySlot=slot=>Number.isSafeInteger(slot)&&slot>0&&slot<200;
const one=(rows,predicate,name)=>{
  const found=rows.filter(predicate);
  if(found.length!==1)throw new Error(`奇波${name}来源缺失或不唯一`);
  return found[0];
};

// Module 5 uses the same native control program and element dispatcher as
// other passive pet sources. Captured and manual declarations share identity.
function compileCnCapturedModuleSkill({skillId,skillLv,subModuleId,origin},hasStatic533814,graphCatalog){
  const graph=graphCatalog.controls[skillId];
  if(!graph||graph.level!==skillLv||graph.executionStatus!=='executable'&&!graph.registerWhenInactive)return null;
  const program=skillId===533814&&hasStatic533814?withoutDuplicateGeneProperty(graph.program,533814002):graph.program;
  const control={controlId:skillId,playerSkillId:skillId,playerCount:1,frameCount:graph.frameCount,fps:graph.fps,
    source:graph.nativeControlSource,program,noIncomingTracks:[]};
  const row={level:skillLv,controlId:skillId,bindings:[]};
  const profile={skillId,slot:500+subModuleId,definition:{id:skillId,parentSkill:0},levels:[row],initialPassive:true};
  const logic={...graph.logic,skillId,skillValidityCondition:graph.skillValidityCondition};
  return {slot:profile.slot,profile,row,control,logic,ownedLevel:skillLv,initialPassive:true,moduleSkill:true,
    rootElementId:program.instructions[0]?.ownElements[0]?.elementId,
    objects:graph.objectKeys.map(key=>graphCatalog.elementsByKey[key]),levelOverrides:graph.levelOverrides,
    provenance:{origin,geneId:skillId,level:skillLv,subModuleId,sourceSnapshotId:graphCatalog.sourceSnapshotId,control:graph.nativeControlSource}};
}

function withoutDuplicateGeneProperty(program,elementId){
  // Attrup and the L1 override carry the same raw contribution.
  return {...program,instructions:program.instructions.map(instruction=>{
    const duplicate=instruction.ownElements.find(row=>row.elementId===elementId);
    if(!duplicate)return instruction;
    return {...instruction,
      ownElements:instruction.ownElements.filter(row=>row!==duplicate),
      fields:{...instruction.fields,elementDataList:instruction.fields.elementDataList.filter(
        ref=>`${ref.assetPath}|${ref.localId}`!==duplicate.sourceKey)},
    };
  })};
}

function withPetGeneLevelRows(source,geneRows){
  const rows=[...(source.sourceTables.skillsub_ele_value??[])];
  const byIdentity=new Map(rows.map(row=>[`${row.skillId}|${row.level}|${row.elementId}`,row]));
  for(const row of geneRows){
    const key=`${row.skillId}|${row.level}|${row.elementId}`,previous=byIdentity.get(key);
    if(previous){
      if(previous.id!==row.id||previous.overrideDuration!==row.overrideDuration||previous.valueParam!==row.valueParam)
        throw new Error('奇波因子等级参数与物种来源冲突');
      continue;
    }
    rows.push(row);byIdentity.set(key,row);
  }
  return {...source,sourceTables:{...source.sourceTables,skillsub_ele_value:rows}};
}

// DataPropertyUtility.InitPetData's local default template branch.
// Real server attributes replace this panel; the owner's Hero stats do not.
export function compileCnPetTemplatePanel(source){
  const {baseTemplate,difficultyTemplate,ratioFilter,skillAttrUp,battleInfo}=source.attributeSource;
  if(skillAttrUp.length||difficultyTemplate.id!==5001001)throw new Error('奇波模板附加属性尚未绑定');
  const base=parseCnNativeAttributePairs(baseTemplate.baseAttribute),difficulty=parseCnNativeAttributePairs(difficultyTemplate.baseAttribute);
  const values=new Map(),f=Math.fround;
  for(const row of battleInfo){
    const id=row.attrVal;
    if(base.has(id)&&difficulty.has(id)&&Number.isFinite(base.get(id))&&Number.isFinite(difficulty.get(id))){
      values.set(id,f(f(f(base.get(id))*f(difficulty.get(id)))/(ratioFilter.includes(id)?10000:1)));
    }else if(Number.isFinite(row.attrDefault)&&row.attrDefault!==-10000)values.set(id,row.attrDefault);
  }
  for(const id of [1,3,5,6,7,8,21,29,52,107,222,229,230]){
    if(!Number.isFinite(values.get(id)))throw new Error(`奇波模板属性 ${id} 尚未绑定`);
  }
  return values;
}

function compileCnPetCultivatedPanel({owner,deployment,source,cnPetCodex,linkedSkills,sourceSnapshotId=source.sourceSnapshotId}){
  const live=sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID;
  if(sourceSnapshotId!==source.sourceSnapshotId||(!live&&sourceSnapshotId!==CN_PUBLIC_BETA_SOURCE_ID)||deployment.capturedOpeningPanel||
      owner.cnReferenceAttributes?.kind==='captured-opening-panel')return null;
  const {petId,petLevel,potentialLevelsByAttrId,geneSlots,petFavorabilityLevel}=deployment;
  const genes=resolveCnPetGeneEffects({geneSlots,sourceSkillIds:[...linkedSkills.keys()],sourceSnapshotId});
  if(live)return genes.slots.length?{
    potential:{active:false},genes,favorability:{petInheritAttributes:{},petInheritRatioBps:0},codex:{attributes:{},claimedRewardIds:[]},
  }:null;
  const codex=resolveCnPetCodexBonus({petId,cnPetCodex});
  if(!Object.keys(potentialLevelsByAttrId??{}).length&&!geneSlots?.length&&petFavorabilityLevel==null&&!codex.claimedRewardIds.length)return null;
  const explicit=owner.cnReferenceAttributes?.kind==='explicit-actor-reference-attributes'
    ?Object.fromEntries(owner.cnReferenceAttributes.attributes.map(row=>[row.id,row.baseValue])):null;
  const favorability=resolveCnPetFavorabilityEffects({petId,level:petFavorabilityLevel,
    heroUpstreamAttributes:owner.cnCultivationAttributes?.heroUpstreamAttributes??explicit});
  const potential=resolveCnPetPotentialAttributes({petId,petLevel,potentialLevelsByAttrId});
  return {potential,genes,favorability,codex};
}

function applyCnPetCultivatedPanel(panel,attributeSource,cultivation){
  const {potential,genes,favorability,codex}=cultivation;
  const contributions=[favorability.petInheritAttributes,genes.staticAttributes,codex.attributes];
  const definitions=new Map(Object.entries(getCnPanelCultivationCatalog().attributeLabels)
    .map(([id,definition])=>[Number(id),{attrVal:Number(id),...definition}]));
  for(const row of attributeSource.battleInfo)definitions.set(row.attrVal,row);
  const affected=new Set(Object.keys(potential.active?potential.baseAttributesByAttrId:{}).map(Number));
  for(const attributes of contributions)for(const key of Object.keys(attributes)){
    const id=Number(key);
    const group=definitions.get(id)?.attrGroup;
    affected.add(group?Number(group.split('|')[0]):id);
  }
  if(!affected.size)return;
  const base=parseCnNativeAttributePairs(attributeSource.baseTemplate.baseAttribute);
  const growth=parseCnNativeAttributePairs(attributeSource.difficultyTemplate.baseAttribute);
  const templateValue=id=>{
    if(panel.has(id))return panel.get(id);
    if(base.has(id)&&growth.has(id)){
      const f=Math.fround;
      return f(f(f(base.get(id))*f(growth.get(id)))/(attributeSource.ratioFilter.includes(id)?10000:1));
    }
    return Math.max(0,definitions.get(id)?.attrDefault??0);
  };
  const baseAttributes=Object.fromEntries([...affected].map(id=>[
    id,potential.active&&Object.hasOwn(potential.baseAttributesByAttrId,id)?potential.baseAttributesByAttrId[id]:templateValue(id),
  ]));
  const modules=[baseAttributes,...contributions].map((attributes,moduleType)=>({moduleType,
    subModules:[{id:0,skills:[],attributes:Object.entries(attributes).map(([attrId,attrVal])=>({attrId:Number(attrId),attrVal}))}]}));
  const compiled=compileCnClientAttributeModules({battleInfo:[...definitions.values()],binding:{kind:'cn-client-attribute-modules',
    source:{kind:'cn-pet-panel-cultivation-reference'},modules}});
  for(const row of compiled.attributes){
    if(affected.has(row.id))panel.set(row.id,row.id===8?row.baseValue:row.effectiveValue);
  }
}

export function inspectCnPetPanelAttributes({owner={},deployment,source,cnPetCodex,
  linkedSkills=new Map((source.linkedSkills??[]).map(row=>[row.skillId,row])),
  cultivation=compileCnPetCultivatedPanel({owner,deployment,source,cnPetCodex,linkedSkills})}) {
  const panel=compileCnPetTemplatePanel(source);
  if(cultivation)applyCnPetCultivatedPanel(panel,source.attributeSource,cultivation);
  const declaredPanel=Object.entries(deployment.combatAttributes??{});
  for(const [key,value] of declaredPanel){
    const id=Number(key);
    if(!panel.has(id))throw new Error(`奇波战斗面板属性 ${id} 尚未接入`);
    panel.set(id,Math.fround(value));
  }
  const panelSource=declaredPanel.length?'declared-combat-panel':cultivation?'cultivation-reference':'default-template-reference';
  return {panel,panelSource,cultivation};
}

export function prepareCnPetCommands({scenario,binding,stepMs}){
  if(!binding)return null;
  const live=isCnLive35102511Build(scenario.build);
  const graphCatalog=live?liveGeneSkillGraphs:geneSkillGraphs;
  const placementCatalog=live?livePetPlacement:publicPetPlacement;
  const scene=scenario.sourceProject?.metadata?.cnBossScenario;
  const fieldSource=binding.sources?.[0]?.fieldSource??historicalFieldSource;
  const legacyCastOnly=binding.ordinaryCastReference===CN_PET_ORDINARY_CAST_REFERENCE;
  const ordinaryProjectiles=!legacyCastOnly&&binding.sources?.some(source=>projectileSourceReady(source)||isBatchPetSource(source)&&source.bulletGraph);
  const ordinaryCast=Boolean(ordinaryProjectiles||legacyCastOnly||binding.sources?.some(isBatchPetSource));
  const fixedOwnerFrame=binding.fixedOwnerFrame;
  if(binding.policy!==CN_PET_COMMAND_REFERENCE||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      binding.sourceSnapshotId!==fieldSource.sourceSnapshotId||
      !scene||scene.enemyAttacks!==false||scene.enemyMoves!==false||scene.defaultHit!==true||
      scene.initialDistanceMeters!==2||!Array.isArray(binding.deployments)||!binding.deployments.length||
      !Array.isArray(binding.commands)||!Array.isArray(binding.sources)||stepMs!==20||binding.ordinaryCastReference!=null&&!ordinaryCast||
      !Number.isSafeInteger(binding.observationMs)||binding.observationMs<=0)
    throw new Error('奇波指挥需要当前固定 Boss 与真实搭档来源');
  const byId=new Map(),byOwner=new Map(),objects=new Map();
  for(const deployment of binding.deployments){
    const {ownerActorId,petId,petLevel,initialSp,signatureLevel,capturedModuleSkills=[]}=deployment;
    if(!Array.isArray(capturedModuleSkills)||capturedModuleSkills.some(entry=>!entry||!Number.isSafeInteger(entry.moduleType)||
        !Number.isSafeInteger(entry.subModuleId??0)||!Number.isSafeInteger(entry.skillId)||entry.skillId<=0||
        !Number.isSafeInteger(entry.skillLv)||entry.skillLv<=0))
      throw new Error('奇波附属模块技能声明格式无效');
    const owner=scenario.actors.find(a=>a.id===ownerActorId&&a.initialHp!==0);
    const source=one(binding.sources,s=>s.pet.id===petId,'实体');
    if(!owner||byOwner.has(ownerActorId)||!Number.isSafeInteger(petLevel)||petLevel<1||petLevel>(source.pet.maxLevel??100))
      throw new Error('奇波需要一个有效的队伍搭档与等级');
    const batch=isBatchPetSource(source),ready=!legacyCastOnly&&projectileSourceReady(source);
    const hasOrdinary=ready||legacyCastOnly||batch;
    const expectedBinding=ready?'normal-companion-signature-blink-and-ordinary':
      legacyCastOnly?'normal-companion-ordinary-source-candidate':'normal-companion-signature-and-blink';
    if(source.kind!=='cn-pet-command-reference-source'||!batch&&source.binding!==expectedBinding||
        source.sourceSnapshotId!==binding.sourceSnapshotId||source.pet.petStayType!==1)
      throw new Error('奇波必须使用当前普通搭档特技来源');
    const authoredOrdinary=source.ordinaryResponseSource;
    if(hasOrdinary&&!batch&&(authoredOrdinary?.runtimeReady!==ready||
        authoredOrdinary.slots?.length!==1||authoredOrdinary.slots[0]!==1||
        !/^\d+#\d+#\d+$/.test(authoredOrdinary.skillList)||Number(authoredOrdinary.skillList.split('#')[1])!==source.slots[1]?.skillId))
      throw new Error('普通奇波响应需要当前真实槽位及未结算弹体声明');
    if(batch&&(authoredOrdinary?.contactPolicy!=='stationary-assumed-contact-reference'||
        !Array.isArray(authoredOrdinary.slots)||authoredOrdinary.slots.some(slot=>!isOrdinarySlot(slot)||!source.slots[slot])))
      throw new Error('公测奇波缺少批量编译的真实普通技能槽');
    const panelIssue=inspectCnPetPanel(deployment);
    if(panelIssue)throw new Error(panelIssue);
    const level=signatureLevel??Math.max(1,...source.sourceTables.pet_skill.filter(r=>r.petLevel<=petLevel).map(r=>r.skillLevel));
    const slots=new Map();
    if(live&&!source.slots[206])throw new Error('正式版奇波特技缺少槽 206');
    const signatureSlots=live&&!source.slots[205]?[206]:[205,206];
    const sourceSlots=[...signatureSlots,...(hasOrdinary?authoredOrdinary.slots:[]),...(source.slots[CN_PET_JOINT_STRIKE_SLOT]?[CN_PET_JOINT_STRIKE_SLOT]:[])];
    for(const slot of sourceSlots){
      // Slot fallback in InitBaseSkillDataBySlot is one when the
      // server has not supplied this slot's owned skill. Do not copy slot 206's level.
      const profile=source.slots[slot],ownedLevel=slot===206?level:1;
      const row=one(profile.levels,l=>l.level===ownedLevel,`槽 ${slot} 等级`);
      const control=one(source.controls,c=>c.controlId===row.controlId,`槽 ${slot} 控制`);
      const logic=one(source.sourceTables.skillsub_logic,l=>l.skillId===control.controlId,`槽 ${slot} 逻辑`);
      if(control.program.controlId!==row.controlId||control.program.formIndex!==0||!Number.isSafeInteger(control.frameCount)||control.frameCount<=0||
          !Number.isSafeInteger(logic.spCost)||logic.spCost<0||logic.coolDownCount!==0||
          !batch&&(logic.coolDownDefault!==0||logic.selfCDGroup!==0||logic.publicCDGroup!==0)||
          (slot===205?logic.spCost!==0:slot===206?String(logic.skillTag)!=='14'||!(batch?[1,2,3]:[1,3]).includes(logic.targetType):
            slot===CN_PET_JOINT_STRIKE_SLOT?(!batch&&(logic.spCost!==0||String(logic.skillTag)!=='15')||
              batch&&!['14','15'].includes(String(logic.skillTag)))||logic.targetType!==1||
              !Number.isSafeInteger(logic.coolDown)||logic.coolDown<0:
            logic.spCost!==0||logic.skillLogicType!==0||!(batch?[1,2]:[1]).includes(logic.targetType)||!Number.isSafeInteger(logic.coolDown)||logic.coolDown<0||
            !/^\d+(?:\|\d+)*$/.test(logic.petSkillLogicTag)))
        throw new Error('奇波槽位费用、冷却或目标形状尚未绑定');
      slots.set(slot,{slot,profile,row,control,logic,ownedLevel,...(isOrdinarySlot(slot)?{responseTags:logic.petSkillLogicTag.split('|').map(Number)}:{})});
    }
    const linkedSkills=new Map();
    for(const profile of source.linkedSkills??[]){
      const {slot,skillId,initialPassive}=profile,ownedLevel=1;
      const row=one(profile.levels,level=>level.level===ownedLevel,'触发施法等级');
      const control=one(source.controls,c=>c.controlId===row.controlId,'触发施法控制');
      const logic=one(source.sourceTables.skillsub_logic,l=>l.skillId===control.controlId,'触发施法逻辑');
      const validity=initialPassive&&typeof logic.skillValidityCondition==='string'?logic.skillValidityCondition.split('|'):[];
      const validPassive=validity.length===new Set(validity).size&&validity.length>0&&validity.every(value=>['2','3','4'].includes(value));
      const validFrameCount=Number.isSafeInteger(control.frameCount)&&(control.frameCount>0||
        initialPassive&&control.frameCount===0&&control.program.instructions.length>0&&
        control.program.instructions.every(op=>op.startFrame===0&&op.opcode==='inject-own'&&op.fields?.removeElementOnEnd===false));
      if(!(batch||initialPassive&&source.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID)||linkedSkills.has(skillId)||profile.definition?.id!==skillId||
          !Number.isSafeInteger(slot)||slot<0||
          (initialPassive?logic.skillLogicType!==6||!validPassive:logic.skillLogicType!==0)||
          !validFrameCount||control.program.formIndex!==0||
          !Number.isSafeInteger(logic.spCost)||logic.spCost<0||logic.coolDownCount!==0)
        throw new Error('奇波附属技能缺少当前拥有等级、槽位或原生控制');
      linkedSkills.set(skillId,{slot,profile,row,control,logic,ownedLevel,initialPassive,
        ...(validity.some(value=>value!=='3')?{fieldValidity:{inBattle:validity.includes('2'),onField:validity.includes('4')}}:{})});
    }
    const cultivation=compileCnPetCultivatedPanel({owner,deployment,source,cnPetCodex:binding.cnPetCodex,linkedSkills});
    // An explicit combat attribute replaces the calculated panel value.
    // A captured skill on its own does not supply that attribute.
    const hasStatic533814=Object.keys(deployment.combatAttributes??{}).some(key=>Number(key)===222)||
      cultivation?.genes.slots.some(({geneId})=>geneId===533814)&&Object.hasOwn(cultivation.genes.staticAttributes,222);
    const capturedSkillIds=new Set(capturedModuleSkills.filter(entry=>entry.moduleType===5).map(entry=>entry.skillId));
    const configuredGeneSlots=cultivation?.genes.slots??[];
    const configuredModuleSkills=configuredGeneSlots.flatMap(({slot,geneId})=>{
      const graph=graphCatalog.controls[geneId];
      const supported=live?graph?.executionStatus==='executable':cultivation?.genes.supportedSkillIds.includes(geneId);
      return (supported||graph?.registerWhenInactive)&&!capturedSkillIds.has(geneId)
        ?[{moduleType:5,subModuleId:slot,skillId:geneId,skillLv:1,origin:'geneSlots'}]:[];
    });
    const capturedModuleSkillRecords=[],pendingCapturedModuleSkills=[],moduleObjects=[],geneLevelRows=[];
    const moduleAdmissions=new Map();
    for(const rawEntry of [...capturedModuleSkills,...configuredModuleSkills]){
      const entry={moduleType:rawEntry.moduleType,subModuleId:rawEntry.subModuleId??0,skillId:rawEntry.skillId,skillLv:rawEntry.skillLv,
        origin:rawEntry.origin??'capturedModuleSkills'};
      const moduleKey=entry.moduleType===5?`5|${entry.skillId}`:`${entry.moduleType}|${entry.skillId}|${entry.skillLv}`;
      const admittedLevel=moduleAdmissions.get(moduleKey);
      if(admittedLevel!=null){
        if(admittedLevel!==entry.skillLv)throw new Error('同一奇波因子的捕获技能等级冲突');
        continue;
      }
      moduleAdmissions.set(moduleKey,entry.skillLv);
      const nativeGraph=entry.moduleType===5?graphCatalog.controls[entry.skillId]:null;
      if(linkedSkills.has(entry.skillId)){
        const previous=linkedSkills.get(entry.skillId);
        const matched=previous.ownedLevel===entry.skillLv&&(!nativeGraph||
          previous.control.source.assetPath===nativeGraph.nativeControlSource.assetPath&&
          previous.control.source.localId===nativeGraph.nativeControlSource.localId);
        capturedModuleSkillRecords.push({...entry,status:matched?'already-in-source':'source-conflict'});
        if(!matched)pendingCapturedModuleSkills.push({...entry,status:'pending',reason:'pet-gene-declaration-conflict'});
        continue;
      }
      const compiled=source.sourceSnapshotId===graphCatalog.sourceSnapshotId&&entry.moduleType===5?
        compileCnCapturedModuleSkill(entry,hasStatic533814,graphCatalog):null;
      if(compiled){
        linkedSkills.set(entry.skillId,compiled);
        moduleObjects.push(...compiled.objects);
        geneLevelRows.push(...compiled.levelOverrides);
        capturedModuleSkillRecords.push({...entry,status:nativeGraph.registerWhenInactive?'fixed-boss-inactive':'modeled',
          ...(nativeGraph.registerWhenInactive?{reason:nativeGraph.unavailableReason,listenerRegistered:true}:{}),
          rootElementId:compiled.rootElementId,provenance:compiled.provenance});
      }else{
        const pending={...entry,status:nativeGraph?.executionStatus==='fixed-boss-inactive'?'fixed-boss-inactive':'pending',
          reason:nativeGraph?.unavailableReason??'captured-module-skill-unmodeled'};
        capturedModuleSkillRecords.push(pending);
        pendingCapturedModuleSkills.push(pending);
      }
    }
    const {panel,panelSource}=inspectCnPetPanelAttributes({deployment,source,cultivation});
    const maxSp=panel.get(6);
    if(!Number.isFinite(initialSp)||initialSp<0||initialSp>maxSp||slots.get(206).logic.spCost>maxSp||
        (slots.get(CN_PET_JOINT_STRIKE_SLOT)?.logic.spCost??0)>maxSp)
      throw new Error('奇波初始能量超出当前实体上限');
    const id=`pet:${ownerActorId}:${petId}`;
    const sp=settleCnHitSp({currentValue:0,maxValue:maxSp,generated:initialSp}).after;
    const bulletGraph=batch?source.bulletGraph:ready?source.ordinaryBulletGraph:null;
    const runtimeSource=geneLevelRows.length?withPetGeneLevelRows(source,geneLevelRows):source;
    const instance={id,ownerActorId,petId,petLevel,source:runtimeSource,panel,panelSource,maxSp,initialSp:sp,sp,slots,batch,bulletGraph,linkedSkills,passives:[],
      capturedModuleSkills:capturedModuleSkillRecords,pendingCapturedModuleSkills,panelCultivation:cultivation,
      ...(owner.loadoutCriticalPolicy==='native-random-sample'&&Number.isSafeInteger(owner.ordinaryCriticalSeed)?
        {ownerLoadoutCriticalPolicy:owner.loadoutCriticalPolicy,ownerOrdinaryCriticalSeed:owner.ordinaryCriticalSeed}:
        owner.loadoutCriticalPolicy==='expected-critical-reference'?
        {ownerLoadoutCriticalPolicy:owner.loadoutCriticalPolicy}:{}),
      ordinarySlots:[...slots.values()].filter(row=>isOrdinarySlot(row.slot)).sort((a,b)=>a.slot-b.slot),
      cooldownUntil:new Map([...slots.values()].filter(row=>batch&&row.logic.coolDownDefault>0)
        .map(row=>[row.slot,row.logic.coolDownDefault])),selfCooldownUntil:new Map(),gcdUntil:0,active:null,
      ...(source.aiSource?.policy==='source-ready-facing-fixed-target'?{aiRandom:createDeterministicCriticalRandomSource({
        seed:`pet-ai:${source.aiSource.seed}:${ownerActorId}:${petId}`})}:{})};
    if(batch&&source.sourceSnapshotId===placementCatalog.sourceSnapshotId&&fixedOwnerFrame?.targetPoint){
      const point=fixedOwnerFrame.targetPoint.position,position=Object.fromEntries(Object.entries(placementCatalog.enterOffsetQ16)
        .map(([axis,value])=>[axis,Math.fround(value/65536)]));
      const yaw=Math.atan2(point.x-position.x,point.z-position.z)*180/Math.PI;
      instance.placement={sourceSnapshotId:source.sourceSnapshotId,instanceId:id,actorId:ownerActorId,
        position,rotationEuler:{x:0,y:yaw,z:0}};
    }
    if(ready){
      const pose=(source.fieldSource??fieldSource).ordinaryProjectilePoses?.[petId],point=fixedOwnerFrame?.targetPoint,
        ordinary=slots.get(1),graph=source.ordinaryBulletGraph;
      const states=ordinary.control.program.instructions.filter(op=>op.behaviorType==='ConfigAnimationBehaviorData')
        .map(op=>op.fields.selectedStateNameVS?.value);
      if(!pose||pose.unitId!==source.pet.unitId||pose.controlId!==ordinary.control.controlId||pose.fixedRootAndBoneDuringCast!==true||
          JSON.stringify(states)!==JSON.stringify(pose.animationStates)||graph?.ownerKey!==`pet:${petId}`||graph.build!==scenario.build||
          graph.bullets?.length!==1||graph.bullets[0].bulletId!==pose.bulletId||
          fixedOwnerFrame?.policy!=='stationary-owner-local-unit-scale-reference'||fixedOwnerFrame.sourceSnapshotId!==binding.sourceSnapshotId||
          fixedOwnerFrame.initialDistanceMeters!==2||fixedOwnerFrame.groundHeight!==0||point?.id!==scenario.enemy.id||
          point.position?.x!==0||point.position?.y!==0||point.position?.z!==2)
        throw new Error('奇波普通弹体需要当前模型挂点和固定 Boss 参考');
      const position=Object.fromEntries(Object.entries(pose.enterOffsetQ16).map(([key,value])=>[key,Math.fround(value/65536)]));
      const yaw=Math.atan2(point.position.x-position.x,point.position.z-position.z)*180/Math.PI;
      instance.bulletOwnerFrame={policy:CN_PET_BONE_WORLD_REFERENCE,sourceSnapshotId:binding.sourceSnapshotId,instanceId:id,actorId:ownerActorId,
        targetId:point.id,bulletId:pose.bulletId,sourcePrefab:pose.sourcePrefab,boneName:pose.boneName,boneLocalPosition:pose.boneLocalPosition,
        position,rotationEuler:{x:0,y:yaw,z:0},geometryObserved:false};
    }
    byId.set(id,instance);byOwner.set(ownerActorId,instance);
    for(const object of [...source.objects,...moduleObjects]){
      const previous=objects.get(object.key);
      if(previous&&previous.source.pointer!==object.source.pointer&&!String(object.source.pointer).startsWith('cn-mod5:'))
        throw new Error('奇波元素引用不唯一');
      if(!previous)objects.set(object.key,object);
    }
  }
  const commands=new Map(),ids=new Set();
  for(const [ordinal,command] of binding.commands.entries()){
    const {id,ownerActorId,timeMs}=command;
    if(typeof id!=='string'||!id||ids.has(id)||!byOwner.has(ownerActorId)||!Number.isSafeInteger(timeMs)||
        timeMs<0||timeMs>=binding.observationMs||timeMs%stepMs)
      throw new Error('奇波指挥需要唯一回执、搭档和有效网格时点');
    ids.add(id);
    // Source-form probes intentionally replay a shorter prefix of the axis.
    // Future valid commands remain in the full contract for the final run.
    if(timeMs>scenario.time.durationMs)continue;
    const rows=commands.get(timeMs)??[];
    rows.push({id,ownerActorId,timeMs,ordinal});commands.set(timeMs,rows);
  }
  return {byId,byOwner,objects,commands,ordinaryCast,ordinaryProjectiles,fixedOwnerFrame,fieldSource};
}

export function bindCnPetOrdinaryBulletSources(prepared,binding){
  if(!prepared?.ordinaryProjectiles)return binding;
  const owners={},sources=new Map();
  for(const pet of prepared.byId.values()){
    if(!pet.bulletGraph)continue;
    const frame=pet.bulletOwnerFrame;
    owners[pet.id]={actorId:pet.ownerActorId,bulletIds:pet.bulletGraph.bullets.map(bullet=>bullet.bulletId),frame,placement:pet.placement,
      ...(pet.batch?{contactPolicy:pet.source.ordinaryResponseSource.contactPolicy}:{})};
    if(!sources.has(pet.petId))sources.set(pet.petId,createCnBulletReferenceBinding({bulletGraph:pet.bulletGraph,targetObjects:pet.source.objects}));
  }
  const newBindings=[...sources.values()],base=binding??newBindings[0];
  if(!base)return binding;
  const bullets=new Map((binding?.catalog.bullets??[]).map(bullet=>[bullet.bulletId,bullet]));
  const templates=new Map((binding?.templates??[]).map(template=>[template.bulletId,template]));
  for(const source of newBindings){
    for(const bullet of source.catalog.bullets){
      const previous=bullets.get(bullet.bulletId);
      if(previous&&(previous.source.assetPath!==bullet.source.assetPath||previous.source.pointer!==bullet.source.pointer))
        throw new Error('奇波弹体 ID 对应了不同来源');
      if(!previous)bullets.set(bullet.bulletId,bullet);
    }
    for(const template of source.templates){
      const previous=templates.get(template.bulletId);
      templates.set(template.bulletId,previous?{...previous,recoveryIdsBySource:{...template.recoveryIdsBySource,...previous.recoveryIdsBySource}}:template);
    }
  }
  return {...base,fixedOwnerFrame:prepared.fixedOwnerFrame,
    catalog:{...base.catalog,bullets:[...bullets.values()],petOwnersByInstanceId:owners},templates:[...templates.values()]};
}

export const compareCnPetEnergyPositions=(a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath);

function applyCnPetHitRecovery(instances,receipt,{mainPetSharePercent,petShareEnergyPercent,shareEnergyPercent},report){
  const recipients=[...instances.values()],own=recipients.find(pet=>pet.ownerActorId===receipt.actorId);
  for(const pet of [...(own?[own]:[]),...(shareEnergyPercent>0?recipients.filter(pet=>pet!==own):[])]){
    const shared=Math.fround(receipt.petDelta*(pet===own?mainPetSharePercent:petShareEnergyPercent));
    const generated=Math.fround(shared*Math.fround(1+(receipt.petGeneRecoveryBonus?.[pet.id]??0)));
    const before=pet.sp,settled=settleCnHitSp({currentValue:before,maxValue:pet.maxSp,generated});
    pet.sp=settled.after;
    if(report)report.push({kind:'native-pet-hit-sp',hitKey:receipt.hitKey,recoveryId:receipt.recoveryId,
      timeMs:receipt.timeMs,sourceSequencePath:receipt.sourceSequencePath,sourceActorId:receipt.actorId,
      nativePetInstanceId:pet.id,ownerActorId:pet.ownerActorId,shared:pet!==own,
      petRecoverSp:receipt.petRecoverSp,generated,applied:pet.sp-before,before,after:pet.sp,maxSp:pet.maxSp});
  }
}

// The full combat pass owns the definitive recovery receipts. Reconstruct the
// public ledger from those receipts and the actual command/spend positions.
export function finalizeCnPetHitRecovery(runtime,recoveries){
  if(!runtime)return;
  const states=new Map([...runtime.instances].map(([id,pet])=>[id,{id,ownerActorId:pet.ownerActorId,maxSp:pet.maxSp,sp:pet.initialSp}]));
  const directRecovery=[];
  const entries=[...recoveries.map(row=>({kind:'recover',row})),
    ...runtime.directSpRecoveries.filter(row=>row.receiverKind==='pet').map(row=>({kind:'direct-recover',row})),
    ...runtime.receipts.filter(row=>['native-hero-pet-energy-gate','native-pet-command-receipt','native-pet-skill-start'].includes(row.kind))
      .map(row=>({kind:row.kind,row}))].sort((a,b)=>compareCnPetEnergyPositions(a.row,b.row));
  const hitRecovery=[];
  for(const {kind,row} of entries){
    if(kind==='recover'){applyCnPetHitRecovery(states,row,runtime.attackSpSharing,hitRecovery);continue;}
    const pet=states.get(row.nativePetInstanceId);
    if(kind==='direct-recover'){
      const before=pet.sp;
      pet.sp=settleCnHitSp({currentValue:before,maxValue:pet.maxSp,generated:row.generated}).after;
      directRecovery.push({...row,before,after:pet.sp,applied:pet.sp-before,maxSp:pet.maxSp});
    }else if(kind==='native-pet-skill-start'){
      // The final ledger fills the actual SP for free casts and the synthetic command.
      const probeCast=(row.slot===205||row.slot===206)&&isCnHandoffProbeInput(row.nativePetCommandId);
      if(probeCast||isOrdinarySlot(row.slot)||row.slot===CN_PET_JOINT_STRIKE_SLOT&&row.spCost===0){
        if(row.spCost!==0)throw new Error('奇波槽位尚未绑定能量费用');
        row.energyBefore=row.energyAfter=pet.sp;
        continue;
      }
      const after=settleCnHitSp({currentValue:pet.sp,maxValue:pet.maxSp,generated:-row.spCost}).after;
      if(pet.sp<row.spCost||row.energyBefore!==pet.sp||row.energyAfter!==after)
        throw new Error('奇波实际施技费用与最终命中回能顺序不一致');
      pet.sp=after;
    }else{
      if(!isCnHandoffProbeInput(row.id)&&((row.admitted||kind==='native-hero-pet-energy-gate')&&pet.sp<pet.maxSp||
          row.reason==='pet-energy-not-full'&&pet.sp>=pet.maxSp))
        throw new Error('奇波指挥准入与最终命中回能顺序不一致');
      row.energy=pet.sp;
    }
  }
  for(const pet of runtime.report.instances){
    pet.remainingSp=states.get(pet.instanceId).sp;
    runtime.instances.get(pet.instanceId).sp=pet.remainingSp;
  }
  runtime.report.hitRecovery=hitRecovery;
  if(directRecovery.length)runtime.report.directRecovery=directRecovery;
}

// Runs after the main Hero phase in the same world used by other entities.
// Input is a native command received, not a fabricated Hero slot-5 skill.
export function projectCnLivePetUltimateCooldown({slots,cooldownUntil,cooldownDurationBySlot,timeMs,inUltimate=false}){
  const special=slots.get(206);
  if(!special)return {totalMs:0,remainingMs:0};
  const duration=slot=>cooldownDurationBySlot?.get(slot)??slots.get(slot)?.logic.coolDown??0;
  const totalMs=Math.max(duration(206),slots.has(205)?duration(205):0);
  const remainingMs=Math.max(0,(cooldownUntil.get(206)??0)-timeMs);
  return {totalMs,remainingMs:remainingMs===0&&inUltimate?totalMs:remainingMs};
}

export function selectCnPetGeneCooldownSlots(cooldownUntil,change,build){
  if(!isCnLive35102511Build(build))return [...cooldownUntil];
  if(![1,2].includes(change.targetSlot))throw new Error('正式版奇波因子冷却需要明确普通槽位');
  const endMs=cooldownUntil.get(change.targetSlot);
  return endMs==null?[]:[[change.targetSlot,endMs]];
}

export function createCnPetCommandRuntime({prepared,scenario,contract,world,freezeConfig,stepMs,output,energyContext,emitProjectile,observeTimeScale,resolveFriendlyTargets,elementDeltaAt,captureCnTimelineReview=false}){
  if(!prepared)return null;
  const settledRecoveries=[...(energyContext?.settledHits??[]),...(energyContext?.settledDirectSp??[])]
    .sort(compareCnPetEnergyPositions);
  let recoveryCursor=0,pendingEnergyGate=null;
  const recoverBefore=(timeMs,sourceSequencePath)=>{
    while(recoveryCursor<settledRecoveries.length&&compareCnPetEnergyPositions(settledRecoveries[recoveryCursor],{timeMs,sourceSequencePath})<0){
      const receipt=settledRecoveries[recoveryCursor++];
      if(receipt.receiverKind==='pet'){
        const pet=prepared.byId.get(receipt.nativePetInstanceId);
        if(!pet)throw new Error('派生回能缺少实际奇波接收者');
        pet.sp=settleCnHitSp({currentValue:pet.sp,maxValue:pet.maxSp,generated:receipt.generated}).after;
      }else applyCnPetHitRecovery(prepared.byId,receipt,prepared.fieldSource.attackSpSharing);
    }
  };
  const probeEnergy=(command,reason,sourceSequencePath)=>{
    if(reason!=='pet-energy-not-full'||!energyContext||energyContext.checkedGates.has(command.id))return false;
    pendingEnergyGate={id:command.id,timeMs:command.timeMs,sourceSequencePath};
    return true;
  };
  const {byId,byOwner,objects,commands,ordinaryCast,ordinaryProjectiles,fieldSource,fixedOwnerFrame}=prepared;
  const targetAvailableAtMs=Number.isFinite(contract.targetAvailableAtMs)&&contract.targetAvailableAtMs>0?contract.targetAvailableAtMs:
    (Number.isFinite(fixedOwnerFrame?.targetPoint?.availableAtMs)&&fixedOwnerFrame.targetPoint.availableAtMs>0?fixedOwnerFrame.targetPoint.availableAtMs:0);
  const cooldownWindows=[];
  const observedCooldowns=captureCnTimelineReview?new Map():null;
  const setLocalCooldown=(instance,slot,skillId,timeMs,endMs,{kind,actionId,sourceKey})=>{
    const poolKey=slot||skillId;
    const previousEndMs=instance.cooldownUntil.get(poolKey)??0;
    instance.cooldownUntil.set(poolKey,endMs);
    if(!observedCooldowns)return;
    const traceKey=instance.id+':'+poolKey;
    const previous=observedCooldowns.get(traceKey);
    const transition={kind,timeMs,actionId,sourceKey,skillId,
      before:{mode:'default',remainingMs:Math.max(0,previousEndMs-timeMs)},
      after:{mode:'default',remainingMs:Math.max(0,endMs-timeMs)}};
    if(previous&&previousEndMs>timeMs){
      previous.endMs=timeMs;
      previous.closed=true;
      previous.transitions.push(transition);
    }
    const observationEndMs=scenario.time.durationMs;
    if(endMs<=timeMs||timeMs>observationEndMs)return;
    const window={actorId:instance.ownerActorId,ownerKind:'kibo',ownerId:instance.id,skillId,slot,actionId,
      startMs:timeMs,endMs:Math.min(endMs,observationEndMs),closed:endMs<=observationEndMs,transitions:[transition]};
    cooldownWindows.push(window);
    observedCooldowns.set(traceKey,window);
  };
  const state=contract.teamSwitchState?.state;
  const controlledAt=(timeMs,path)=>state?resolveCnPlayerControlAt(state,timeMs,path)?.actorId:scenario.actors[0]?.id;
  const ownReceiverFor=(instance,instruction,sample)=>{
    const target=instruction.fields.directInjectTargetType?.rawValue;
    const heroes=scenario.actors.filter(actor=>actor.initialHp!==0).map(actor=>actor.id);
    const companions=[...byId.keys()];
    const foreground=controlledAt(sample.timeMs,sample.sourceSequencePath);
    const targets=target===0?[instance.id]:target===1?[foreground]:target===2?[byOwner.get(foreground)?.id]:
      [3,16].includes(target)?heroes:[4,5].includes(target)?companions:target===7?[instance.ownerActorId]:
        target===21?[...heroes,...companions]:null;
    if(!targets)return null;
    // A deployed Pet is attached through PetData.heroEntity. Its AliveData.owner is unset.
    return {kind:'pet-direct-own',targetType:target,entityIds:targets.filter(Boolean),
      attackerEntityId:instance.id,sourceEntityId:instance.id};
  };
  const receipts=[],ownReceipts=[],stops=[],fieldEvents=[],banishEvents=[],pendingProjectiles=[],casts=new Map(),heroCommands=new Map(),bulletBoardCasts=new Map();
  const skillTriggersByTime=new Map();
  for(const trigger of energyContext?.triggeredSkills??[]){
    const rows=skillTriggersByTime.get(trigger.timeMs)??[];
    rows.push(trigger);skillTriggersByTime.set(trigger.timeMs,rows);
  }
  const directSpRecoveries=[],handledOwnSources=new Set(),formStates=new Map(),timedFormStates=new Map(),formEvents=[];
  const indexRequests=[...(energyContext?.skillIndexRequests??[])].sort(compareCnPetEnergyPositions);
  if(new Set(indexRequests.map(row=>row.id)).size!==indexRequests.length)
    throw new Error('奇波换形请求重复');
  let indexRequestCursor=0;
  const applyIndexRequestsBefore=(timeMs,sourceSequencePath)=>{
    while(indexRequestCursor<indexRequests.length&&
        compareCnPetEnergyPositions(indexRequests[indexRequestCursor],{timeMs,sourceSequencePath})<0){
      const request=indexRequests[indexRequestCursor++],instance=byId.get(request.nativePetInstanceId);
      const origin=casts.get(request.nativePetCastId),forms=timedFormStates.get(request.nativePetInstanceId);
      if(!forms||!origin?.passive||origin.instanceId!==instance?.id||origin.slot!==request.slot||
          instance.ownerActorId!==request.actorId||!request.formAvailable||!request.causeEventId)
        throw new Error('奇波换形请求缺少实际被动来源和已拥有形态');
      forms.installRequest(request);
    }
  };
  for(const instance of byId.values()){
    if(observedCooldowns)for(const [slot,endMs]of instance.cooldownUntil){
      setLocalCooldown(instance,slot,instance.slots.get(slot)?.profile.skillId,0,endMs,{kind:'initial'});
    }
    const recordFormEvent=event=>{
      const row={...event,actorId:instance.ownerActorId,nativePetInstanceId:instance.id};
      formEvents.push(row);output.journal.push(row);
    };
    const forms=createCnPetSkillForms({source:instance.source,objects,
      setCooldown:(skillId,endMs,event)=>{
        applyCooldownChangesBefore(event.timeMs,event.sourceSequencePath);
        for(const [slot,profile] of instance.slots)if(profile.profile.skillId===skillId)
          setLocalCooldown(instance,slot,skillId,event.timeMs,endMs,{kind:'modify',actionId:event.actionId,sourceKey:event.sourceKey});
      },record:recordFormEvent});
    if(forms)formStates.set(instance.id,forms);
    const timedForms=createCnPetTimedFormTreeFallback({source:instance.source,objects,record:recordFormEvent});
    if(timedForms)timedFormStates.set(instance.id,timedForms);
  }
  const publicCooldownUntil=new Map();
  const castingUltimate=instance=>[205,206].includes(instance.active?.cast.slot)||!!instance.active?.cast.command.signatureOrigin;
  const cooldownChanges=[...(energyContext?.cooldownAdjustments?.values()??[])].sort(compareCnPetEnergyPositions);
  let cooldownCursor=0;
  const applyCooldownChangesBefore=(timeMs,sourceSequencePath)=>{
    while(cooldownCursor<cooldownChanges.length&&
        compareCnPetEnergyPositions(cooldownChanges[cooldownCursor],{timeMs,sourceSequencePath})<0){
      const change=cooldownChanges[cooldownCursor++],pet=byId.get(change.nativePetInstanceId);
      if(!pet)throw new Error('奇波因子冷却缺少实际接收者');
      for(const [slot,endMs] of selectCnPetGeneCooldownSlots(pet.cooldownUntil,change,scenario.build)){
        if(endMs<=change.timeMs)continue;
        const remainingMs=endMs-change.timeMs;
        const nextEndMs=change.timeMs+Math.fround(remainingMs+Math.fround(remainingMs*change.ratio));
        setLocalCooldown(pet,slot,pet.slots.get(slot)?.profile.skillId,change.timeMs,nextEndMs,
          {kind:'modify',actionId:change.id,sourceKey:change.sourceKey});
      }
    }
  };
  const groupReady=(instance,slot,timeMs,path)=>{
    applyCooldownChangesBefore(timeMs,path);
    const logic=instance.slots.get(slot)?.logic;
    return logic&&(instance.cooldownUntil.get(slot)??0)<=timeMs&&
      (instance.selfCooldownUntil.get(logic.selfCDGroup)??0)<=timeMs&&(publicCooldownUntil.get(logic.publicCDGroup)??0)<=timeMs;
  };
  const initialActorId=contract.teamSwitches?.initialActorId??scenario.actors[0]?.id;
  for(const instance of byId.values()){
    const present=instance.ownerActorId===initialActorId;
    instance.field={visible:present,stay:present,queue:[],ignoredExitRequestId:null};
    instance.fieldPassives=new Map();
  }
  const switchesAt=new Map();
  for(const request of state?.requests??[])if(request.accepted){
    const rows=switchesAt.get(request.timeMs)??[];
    rows.push(request);switchesAt.set(request.timeMs,rows);
  }
  const noteField=(instance,kind,timeMs,path,fields={})=>{
    fieldEvents.push({id:`${instance.id}:field:${fieldEvents.length}`,kind,actorId:instance.ownerActorId,nativePetInstanceId:instance.id,
      timeMs,sourceSequencePath:path,visible:instance.field.visible,isStay:instance.field.stay,...fields});
  };
  const noteBanish=(instance,active,timeMs,path,reason)=>{
    const {id,elementId,nativePetCastId}=instance.banish;
    const event={id:`${id}:${active?'apply':'free'}`,kind:'native-pet-banish',timeMs,sourceSequencePath:path,
      actorId:instance.ownerActorId,nativePetInstanceId:instance.id,nativePetCastId,elementId,
      canBeSelected:!active,canBeCollided:!active,canShowHpBar:!active,reason};
    banishEvents.push(event);output.journal.push(event);
    if(!active)instance.banish=null;
  };
  const queueField=(instance,mode,{requestId,readyAtMs,reason})=>{
    instance.field.queue.push({mode,requestId,readyAtMs,reason,startMs:null,showOnEnter:mode==='enter'&&!instance.field.stay});
  };
  const handleSwitches=(timeMs,index)=>{
    for(const [requestIndex,request] of (switchesAt.get(timeMs)??[]).entries()){
      // PlayerSwitchSystem.SwitchPet transmits enter before exit. In an
      // active PetUltimate queue both ordinary transmissions are ignored.
      for(const [order,mode,ownerId] of [[0,'enter',request.targetActorId],[1,'exit',request.sourceActorId]]){
        const instance=byOwner.get(ownerId);
        if(!instance)continue;
        const path=[index,5,0,requestIndex,order];
        if(castingUltimate(instance)){
          if(mode==='exit')instance.field.ignoredExitRequestId=request.id;
          noteField(instance,'native-pet-switch-ignored-during-ultimate',timeMs,path,{requestId:request.id,mode,
            nativePetCastId:instance.active.cast.id});
          continue;
        }
        queueField(instance,mode,{requestId:request.id,readyAtMs:timeMs,reason:'source-player-switch-pet'});
      }
    }
  };
  const advanceField=(instance,timeMs,path)=>{
    const next=instance.field.queue[0];
    if(!next||next.readyAtMs>timeMs)return;
    const {mode,requestId,reason}=next;
    if(next.startMs==null){
      next.startMs=timeMs;
      instance.field.stay=mode==='enter';
      if(next.showOnEnter)instance.field.visible=true;
      noteField(instance,`native-pet-${mode}-start`,timeMs,[...path,0],{requestId,reason});
    }
    const elapsed=Math.fround(Math.fround(timeMs/1000)-Math.fround(next.startMs/1000));
    const finished=mode==='exit'?elapsed>=fieldSource.ordinaryExitDurationMs/1000:
      !next.showOnEnter||elapsed>fieldSource.ordinaryEnterEffectDurationMs/1000;
    if(finished){
      if(mode==='exit')instance.field.visible=false;
      noteField(instance,`native-pet-${mode}-finish`,timeMs,[...path,1],{requestId,reason,
        ...(mode==='exit'?{exitBattleFieldObserved:false,effectsCleared:false}:{})});
      instance.field.queue.shift();
    }
  };
  const rejectReason=(instance,command,path)=>!instance?'no-pet':
    controlledAt(command.timeMs,path)!==instance.ownerActorId?'owner-not-controlled':
    castingUltimate(instance)||instance.jointStrike?'pet-in-skill':
    isCnHandoffProbeInput(command.id)?null:instance.sp<instance.maxSp?'pet-energy-not-full':
    (isCnLive35102511Build(scenario.build)&&!instance.slots.has(205)?[206]:[205,206])
      .some(slot=>!groupReady(instance,slot,command.timeMs,path))?'pet-skill-cooldown':null;
  const decorate=(instance,cast,row)=>({...row,actorId:instance.ownerActorId,skillId:row.skillId??cast.skillId,nativePetInstanceId:instance.id,nativePetCastId:cast.id,
    ...(isOrdinarySlot(cast.slot)&&!cast.passive&&!cast.skillTrigger?{nativePetResponseId:cast.command.id,heroSourceActionId:cast.command.heroActionId??null,
      ...(cast.command.ai?{nativePetAi:true}:{})}:{nativePetCommandId:cast.command.id}),
    ...(cast.passive?{nativePetPassive:true}:{}),
    ...(cast.skillTrigger?{nativePetSkillTrigger:cast.skillTrigger}:{}),
    ...(cast.slot===CN_PET_JOINT_STRIKE_SLOT?{heroSourceActionId:cast.command.heroActionId}:{}),
    executionEntityId:instance.id,selfEntityId:instance.id,sourceEntityId:instance.id});
  const recordDirectSp=(instance,cast,receipt,refs,receiverIds)=>{
    if(!receipt.ownInjectionAdmitted)return;
    const formulas=contract.actionLayerBindings?.formulas??[];
    for(const [index,ref] of refs.entries()){
      const element=objects.get(ref.sourceKey);
      if(!ref.resolved||element?.data.fields.elementConfigId!==ref.elementId||!supportsCnOwnSpSource({element,formulas}))continue;
      const {element:bound,...levelBinding}=bindCnOwnedElementLevelParameters({element,action:{skillId:cast.skillId},
        skillDefinition:cast.profile.definition,owned:{complete:true,levels:{[cast.skillId]:cast.ownedLevel}},
        rows:instance.source.sourceTables.skillsub_ele_value??[]});
      const p=bound.data.fields.formulaParams.fields,condition=formulas.find(row=>row.id===p.function_1),amount=formulas.find(row=>row.id===p.function_2);
      if([condition,amount].some(program=>program.formula.some(item=>item.elementType===1)))continue;
      const admission=evaluateCnNativeFormula({program:condition,parameters:p.formulaParamValues});
      if(admission.value<1)continue;
      const evaluation=evaluateCnNativeFormula({program:amount,parameters:p.formulaParamValues});
      handledOwnSources.add(`${receipt.id}|${ref.sourceKey}`);
      for(const [targetIndex,receiverId] of receiverIds.entries()){
        const target=byId.get(receiverId),sourceSequencePath=[...receipt.sourceSequencePath,index,targetIndex];
        if(target){
          recoverBefore(receipt.timeMs,sourceSequencePath);
          target.sp=settleCnHitSp({currentValue:target.sp,maxValue:target.maxSp,generated:evaluation.value}).after;
        }
        directSpRecoveries.push({id:`${receipt.id}:sp:${index}:${targetIndex}`,timeMs:receipt.timeMs,sourceSequencePath,
          sourceActorId:instance.ownerActorId,sourcePetInstanceId:instance.id,nativePetCastId:cast.id,
          receiverKind:target?'pet':'hero',receiverId,...(target?{nativePetInstanceId:target.id}:{}),
          elementId:ref.elementId,source:element.source,generated:evaluation.value,levelBinding});
      }
    }
  };
  const append=(instance,cast,delta)=>{
    if((isOrdinarySlot(cast.slot)&&!cast.passive&&!cast.skillTrigger)||instance.batch){
      if(!instance.batch&&delta.events.length)throw new Error('普通奇波施法参考只绑定弹体请求，未绑定直接命中');
      for(const request of delta.spawns){
        const launch=decorate(instance,cast,{...request,kind:'native-pet-projectile-request'});
        if(!instance.bulletGraph)pendingProjectiles.push({...launch,reason:'pet-projectile-world-pose-required'});
        else{
          if(typeof emitProjectile!=='function'||cast.projectileRequests.has(launch.id))throw new Error('奇波普通弹体需要共享世界及唯一发射请求');
          cast.projectileRequests.set(launch.id,launch);
          const targetType=cast.logic.targetType;
          emitProjectile({...launch,...(instance.batch?{nativePetContactPolicy:instance.source.ordinaryResponseSource.contactPolicy,
            nativePetSkillTargetType:targetType,nativePetLockTargetId:targetType===1?scenario.enemy.id:null,nativePetPlacement:instance.placement}:
            {nativePetOwnerFrame:instance.bulletOwnerFrame})});
        }
      }
    }else if(delta.spawns.length)throw new Error('当前奇波弹体尚未绑定');
    for(const key of ['events','journal','freezeRequests'])output[key].push(...delta[key].map(row=>decorate(instance,cast,row)));
    // Own immunity and visual/placement-only instructions are retained as
    // diagnostics and never sent to the Hero's own-element executor.
    for(const row of delta.receipts){
      if(row.injectionReceiver?.kind==='pet-v2-contact'){
        ownReceipts.push(decorate(instance,cast,{...row,kind:'native-pet-friendly-v2-receipt'}));
        continue;
      }
      const receipt=decorate(instance,cast,{...row,kind:'native-pet-own-receipt'});
      if(row.injectionReceiver?.kind==='pet-direct-own'){
        const forms=formStates.get(instance.id),timedForms=timedFormStates.get(instance.id);
        const instruction=cast.control.program.instructions.find(op=>op.ordinal===receipt.ordinal);
        const refs=instruction?.ownElements??[];
        if(receipt.ownInjectionAdmitted&&row.injectionReceiver.entityIds.length===1&&row.injectionReceiver.entityIds[0]===instance.id){
          for(const [index,ref] of refs.entries()){
            const element=ref.resolved&&objects.get(ref.sourceKey),event={id:receipt.id,timeMs:receipt.timeMs,nativePetCastId:cast.id,
              sourceSequencePath:[...receipt.sourceSequencePath,index]};
            const f=element?.data.fields,p=f?.formulaParams?.fields;
            if(cast.passive&&cast.skillId===500111&&element?.source.type==='ConfigTSpecialElementParams'&&
                f.specialElementType?.rawValue===5&&f.executeTargetType?.rawValue===0&&f.time===-1&&f.snapshot===false&&
                p?.function_1===1&&p.formulaParamValues[6]===10000&&
                scenario.sourceProject?.metadata?.cnBossScenario?.enemyAttacks===false){
              receipts.push({...receipt,...event,id:`${receipt.id}:hp-lock:${index}`,kind:'native-pet-hp-lock-fixed-scene',
                slot:cast.slot,elementId:f.elementConfigId,sourceKey:ref.sourceKey,lockHpPercent:f.lockHpPercent,
                lockHpFullPercent:f.lockHpFullPercent,reason:'fixed-boss-no-pet-incoming-hp-change'});
              handledOwnSources.add(`${receipt.id}|${ref.sourceKey}`);
            }else if(element&&(forms?.install(element,event)||timedForms?.install(element,event)))
              handledOwnSources.add(`${receipt.id}|${ref.sourceKey}`);
          }
        }
        recordDirectSp(instance,cast,receipt,refs,receipt.injectionReceiver.entityIds);
        ownReceipts.push(receipt);
      }
      else receipts.push(receipt);
    }
    for(const row of delta.unhandled){
      const i=row.instruction,f=i?.fields;
      if((instance.batch||cast.passive||cast.skillTrigger)&&i?.opcode==='inject-own'&&f?.removeElementOnEnd===true){
        if(row.phase==='start'){
          const receiver=ownReceiverFor(instance,i,row);
          if(receiver){
            cast.temporaryOwn.set(row.ordinal,{row,receiver});
            if(row.executionAllowed&&receiver.entityIds.length===1&&receiver.entityIds[0]===instance.id){
              const receiptId=`${cast.id}:temporary-own:${row.ordinal}`;
              for(const [index,ref]of i.ownElements.entries()){
                const element=objects.get(ref.sourceKey);
                if(!ref.resolved||!supportsPetBanish(element))continue;
                const path=[...row.sourceSequencePath,index];
                if(instance.banish)noteBanish(instance,false,row.timeMs,[...path,0],'cover');
                instance.banish={id:`${receiptId}:banish:${index}`,receiptId,elementId:ref.elementId,nativePetCastId:cast.id,
                  remaining:Math.fround(element.data.fields.time/1000)};
                noteBanish(instance,true,row.timeMs,[...path,1],'source-apply');
                handledOwnSources.add(`${receiptId}|${ref.sourceKey}`);
              }
            }
            continue;
          }
        }else if(cast.temporaryOwn.has(row.ordinal)){
          if(row.phase==='end'){
            const {row:start,receiver}=cast.temporaryOwn.get(row.ordinal);
            cast.temporaryOwn.delete(row.ordinal);
            if(instance.banish?.receiptId===`${cast.id}:temporary-own:${row.ordinal}`)
              noteBanish(instance,false,row.timeMs,row.sourceSequencePath,'source-behavior-end');
            if(start.executionAllowed&&i.ownElements.length)ownReceipts.push(decorate(instance,cast,{
              id:`${cast.id}:temporary-own:${row.ordinal}`,kind:'native-pet-own-receipt',actionId:null,controlId:cast.controlId,
              ordinal:row.ordinal,frameIndex:start.frameIndex,timeMs:start.timeMs,sourceSequencePath:start.sourceSequencePath,
              ownInjectionAdmitted:true,injectionReceiver:receiver,nativeBehaviorWindow:{sourceKey:i.sourceKey,endMs:row.timeMs,
                endSourceSequencePath:row.sourceSequencePath,endReason:row.reason??'source-end',clearPolicy:'source-direct-own-temp-id-reference'},
            }));
          }
          continue;
        }
      }
      if((instance.batch||cast.passive||cast.skillTrigger)&&i?.behaviorType==='ConfigBulletBoardCastBehaviorData'){
        if(row.phase==='start'&&row.executionAllowed!==false){
          if(!Number.isSafeInteger(f.bulletCastType))throw new Error('奇波弹体广播缺少来源事件类型');
          const key=`${instance.id}|${cast.controlId}|${f.bulletCastType}`;
          const events=bulletBoardCasts.get(key)??[];
          events.push({timeMs:row.timeMs,sourceSequencePath:row.sourceSequencePath});
          bulletBoardCasts.set(key,events);
          output.journal.push(decorate(instance,cast,{kind:'native-pet-bullet-board-cast',timeMs:row.timeMs,
            sourceSequencePath:row.sourceSequencePath,controlId:cast.controlId,bulletCastType:f.bulletCastType,sourceKey:i.sourceKey}));
        }
        continue;
      }
      if((cast.slot===CN_PET_JOINT_STRIKE_SLOT||cast.slot===206&&cast.controlId===50053701)&&
          i?.behaviorType==='ConfigCullEntityTimeScaleData'){
        observeTimeScale(decorate(instance,cast,{...row,actionId:cast.command.heroActionId??row.actionId}));
        continue;
      }
      if(cast.slot===CN_PET_JOINT_STRIKE_SLOT&&i?.behaviorType==='ConfigInputIgnoreData'){
        output.unhandled.push(decorate(instance,cast,{...row,actionId:cast.command.heroActionId}));
        continue;
      }
      const referenceMovement=cast.slot!==1&&i?.behaviorType==='ConfigTranslateBehaviorV2Data';
      const scopeOnly=referenceMovement||['ConfigAnimationBehaviorData','ConfigAudioBehaviorData','ConfigEffectBehaviorData',
        'ConfigRotateBehaviorData','ConfigPetUltimateConfigCustomBehaviorData','ConfigSpecialCameraBehaviorData'].includes(i?.behaviorType)||
         i?.behaviorType==='ConfigSpecialStateBehaviorData'&&[1,2,...(instance.bulletGraph&&isOrdinarySlot(cast.slot)&&!cast.passive&&!cast.skillTrigger?[3,7]:[])].includes(f.specialStateType?.rawValue)&&f.elementList?.length===0;
      if(scopeOnly)receipts.push(decorate(instance,cast,{...row,kind:'native-pet-nonnumeric-source',
        ...(referenceMovement?{geometryPolicy:'source-fixed-position-pet-reference'}:{})}));
      else output.unhandled.push(decorate(instance,cast,row));
    }
  };
  const start=(instance,command,slot,timeMs,path,selection)=>{
    const current=selection??instance.slots.get(slot),{logic,profile,ownedLevel,initialPassive:passive}=current;
    if(!passive){
      applyCooldownChangesBefore(timeMs,path);
      applyIndexRequestsBefore(timeMs,path);
      if(!isOrdinarySlot(slot))recoverBefore(timeMs,path);
    }
    const requestedIndex=timedFormStates.get(instance.id)?.selected(profile.skillId)??
      formStates.get(instance.id)?.selected(profile.skillId)??command.skillTrigger?.requestedIndex;
    const formIndex=requestedIndex===0||command.skillTrigger&&current.control.playerCount===1?null:requestedIndex;
    const forms=command.skillTrigger?[...(instance.source.triggeredSkillForms??[]),...(instance.source.alternateForms??[])]:
      instance.source.alternateForms;
    const alternate=formIndex==null?null:forms.find(form=>form.skillId===profile.skillId&&
      form.controlId===current.control.controlId&&form.requestedSkillIndex===formIndex);
    if(formIndex!=null&&!alternate)throw new Error('奇波形态切换缺少当前技能控制和等级来源');
    const control=alternate??current.control,row=alternate?one(alternate.levels,level=>level.level===ownedLevel,'形态档位'):current.row;
    const id=`${instance.id}:${command.id}:${slot}`,before=instance.sp;
    const spCost=slot===206&&isCnHandoffProbeInput(command.id)?0:logic.spCost;
    const cooldownKey=`${id}@${timeMs}`;
    if(!passive){
      if(before<spCost)throw new Error('奇波实际起手前能量不足');
      instance.sp=settleCnHitSp({currentValue:before,maxValue:instance.maxSp,generated:-spCost}).after;
      const durationMs=energyContext?.cooldownPeriods?.get(cooldownKey)??logic.coolDown;
      if(isCnLive35102511Build(scenario.build)&&(slot===205||slot===206)){
        instance.cooldownDurationBySlot??=new Map();
        instance.cooldownDurationBySlot.set(slot,durationMs);
      }
      setLocalCooldown(instance,slot,profile.skillId,timeMs,timeMs+durationMs,
        {kind:'cast',actionId:command.heroSourceActionId??command.heroActionId??command.id});
    }
    if(!passive&&instance.batch){
      if(logic.selfCDGroup>0&&logic.selfCD>0)instance.selfCooldownUntil.set(logic.selfCDGroup,timeMs+logic.selfCD);
      if(logic.publicCDGroup>0&&logic.publicCD>0)publicCooldownUntil.set(logic.publicCDGroup,timeMs+logic.publicCD);
      if(logic.GCD>0)instance.gcdUntil=timeMs+logic.GCD;
    }
    const cast={id,command,slot,skillId:profile.skillId,controlId:control.controlId,control,ownedLevel,row,profile,logic,
      passive,skillTrigger:command.skillTrigger,startedAtMs:timeMs,startSequencePath:path,cooldownKey,
      sourceLockTargetId:!passive&&logic.targetType===1&&timeMs>=targetAvailableAtMs?scenario.enemy.id:null,
      ...(current.provenance?{geneProvenance:current.provenance}:{}),
      stopAtMs:null,instanceId:instance.id,ownerActorId:instance.ownerActorId,
      ...(instance.batch?{temporaryOwn:new Map()}:{}),
      ...(instance.bulletGraph?{projectileRequests:new Map(),projectileBirths:new Map()}: {})};
    if(slot===205){
      command.lastIsPresent=instance.field.stay&&instance.field.visible;
      // A native ultimate clears prior switch behaviours before queueing its
      // own actions; it does not complete a canceled PetExitFinish.
      if(instance.field.queue.length)noteField(instance,'native-pet-switch-canceled-by-ultimate',timeMs,path,
        {nativePetCastId:cast.id,canceled:instance.field.queue.map(move=>({mode:move.mode,requestId:move.requestId}))});
      instance.field.queue.length=0;
      instance.field.ignoredExitRequestId=null;
      instance.field.stay=true;
    }else if(slot===206&&!instance.field.visible){
      instance.field.visible=true;
      noteField(instance,'native-pet-show-for-ultimate',timeMs,path,{nativePetCastId:cast.id});
    }
    const omitted=new Set(control.noIncomingTracks.map(track=>track.sourceKey));
    const program=control.program,selected=program.instructions.filter(i=>!omitted.has(i.sourceKey));
    const passiveFrameCount=passive&&control.frameCount===0?
      Math.max(1,...control.program.instructions.map(op=>op.endFrame)):control.frameCount;
    const run={actorId:instance.ownerActorId,actionId:null,executionEntityId:instance.id,executionInstanceId:id,
      skillId:profile.skillId,nativeSkillId:control.controlId,program,selectedOrdinals:selected.map(i=>i.ordinal),
      ...(instance.batch||selection?{resolveDirectOwnReceiver:(instruction,sample)=>ownReceiverFor(instance,instruction,sample),assumedTransformOverlap:true}:{}),
      ...(targetAvailableAtMs>0?{targetAvailableAtMs}:{}),
      scenePolicy:'stationary-single-target-assumed-hit',interruptAtEnd:true,
      initialOwnClockByOrdinal:Object.fromEntries(selected.filter(i=>i.opcode==='inject-window').map(i=>[i.ordinal,-1])),
      recoveryIdsBySource:{},clock:{...(passive?{initialFramePolicy:'passive-source-frame',stopAfterFrame:passiveFrameCount,
        passivePlayerLifetime:{configuredFrameCount:passiveFrameCount}}:
        {initialFramePolicy:'main-source-frame',stopAfterFrame:control.frameCount-1,
          mainPlayerLifetime:{configuredFrameCount:control.frameCount,stopAfterFrame:control.frameCount-1}}),remainderSeconds:0,
        initialFrame:{timeMs,battleTimeSeconds:timeMs/1000,frameIndex:0,executionAllowed:true,
          fixedDeltaSeconds:1/scenario.time.fps,sourceSequencePath:path},
        freezeFeedback:{...freezeConfig,objects:[...objects.values()]}}};
    const session=createCnFeedbackProgramSession(run,undefined,{freezeWorld:world,
      resolveFriendlyTargets:(instance.batch||selection)&&resolveFriendlyTargets?sample=>resolveFriendlyTargets({...sample,instance}):undefined});
    if(passive)instance.passives.push({cast,session});else instance.active={cast,session};
    casts.set(id,cast);
    receipts.push(decorate(instance,cast,{kind:passive?'native-pet-passive-start':'native-pet-skill-start',timeMs,sourceSequencePath:path,
      slot,skillId:profile.skillId,controlId:control.controlId,skillLevel:ownedLevel,sourceTag:logic.skillTag,
      ...(alternate?{formIndex:control.program.formIndex,playerSkillId:control.playerSkillId}:{}),
      energyBefore:before,energyAfter:instance.sp,spCost,maxSp:instance.maxSp}));
    append(instance,cast,session.drain());
  };
  const advancePassive=(instance,entry,tick,phase,path)=>{
    const {cast,session}=entry;
    if(cast.stopAtMs!==null)return;
    append(instance,cast,session.advance({...tick,sourceSequencePath:path},phase));
    if(session.snapshot().stopThresholdReached){
      session.finish();append(instance,cast,session.drain());
      cast.stopAtMs=tick.timeMs;
    }
  };
  const advanceFieldPassives=(instance,tick,phase,path)=>{
    const {timeMs}=tick;
    for(const [order,row]of [...instance.linkedSkills.values()].filter(row=>row.fieldValidity).entries()){
      const {inBattle,onField}=row.fieldValidity,skillId=row.profile.skillId;
      const allowed=instance.panel.get(5)>0&&(!inBattle||timeMs>=targetAvailableAtMs)&&
        (!onField||instance.field.visible&&instance.field.stay);
      const entry=instance.fieldPassives.get(skillId),position=[...path,order];
      if(!allowed){
        if(entry&&entry.cast.stopAtMs===null){
          entry.session.finish();append(instance,entry.cast,entry.session.drain());
          entry.cast.stopAtMs=timeMs;
        }
        instance.fieldPassives.delete(skillId);
      }else if(entry){
        advancePassive(instance,entry,tick,phase,position);
      }else{
        // These controls can start again on the next false-to-true transition.
        const id=timeMs===0?`pet-initial-passive:${skillId}`:`pet-field-passive:${skillId}:${timeMs}`;
        start(instance,{id},row.slot,timeMs,position,row);
        instance.fieldPassives.set(skillId,instance.passives.at(-1));
      }
    }
  };
  const stop=(instance,timeMs,path,termination)=>{
    const {cast,session}=instance.active;
    session.finish();append(instance,cast,session.drain());
    const stopped={kind:'native-pet-after-skill',id:`${cast.id}:stop`,eventType:6,slot:cast.slot,skillId:cast.skillId,
      skillControlId:cast.controlId,skillTags:String(cast.logic.skillTag).split('|').map(Number),
      eventEntityId:instance.id,timeMs,sourceSequencePath:path,...(isOrdinarySlot(cast.slot)||cast.skillTrigger||termination==='element-skill-trigger'?{termination}:{})};
    cast.stopAtMs=timeMs;cast.stopSequencePath=path;stops.push(decorate(instance,cast,stopped));instance.active=null;
    formStates.get(instance.id)?.afterSkill({...stopped,nativePetCastId:cast.id});
    return stopped;
  };
  const stopOrdinaryForCommand=(instance,timeMs,path)=>{
    if(isOrdinarySlot(instance.active?.cast.slot))stop(instance,timeMs,path,'manual-command');
  };
  const finishSignature=(instance,cast,timeMs,path,stopPath)=>{
    const controlled=controlledAt(timeMs,stopPath);
    const lastIsPresent=cast.command.lastIsPresent&&controlled===instance.ownerActorId;
    noteField(instance,'native-pet-ultimate-finish',timeMs,path,
      {nativePetCastId:cast.id,lastIsPresent,requestId:instance.field.ignoredExitRequestId});
    if(!lastIsPresent)queueField(instance,'exit',{requestId:instance.field.ignoredExitRequestId,
      readyAtMs:timeMs+stepMs,reason:'source-pet-ultimate-finish-unstay-exit'});
    instance.field.ignoredExitRequestId=null;
  };
  const beginJointStrike=(request,path)=>{
    const instance=byOwner.get(request.actorId);
    if(!instance||instance.id!==request.petInstanceId||!instance.slots.has(CN_PET_JOINT_STRIKE_SLOT)||
        instance.jointStrike||castingUltimate(instance)||
        !groupReady(instance,CN_PET_JOINT_STRIKE_SLOT,request.timeMs,path))
      throw cnActionRejection('星结合击需要实际就绪的出战搭档',request.actionId,'pet-unavailable',{
        actorId:request.actorId,timeMs:request.timeMs,sourceEvidence:'source-pet-joint-strike-readiness',
      });
    if(isOrdinarySlot(instance.active?.cast.slot))stop(instance,request.timeMs,[...path,0],'joint-strike');
    instance.jointStrike=request;
    instance.field.visible=instance.field.stay=true;
    instance.field.queue.length=0;
    noteField(instance,'native-pet-joint-strike-begin',request.timeMs,path,{heroActionId:request.actionId});
  };
  const castJointStrike=(request,path)=>{
    const instance=byOwner.get(request.actorId);
    if(instance?.jointStrike?.actionId!==request.actionId||instance.active)
      throw new Error('奇波合击需要已执行的配对预动作');
    start(instance,{id:`joint-strike:${request.actionId}`,heroActionId:request.actionId},CN_PET_JOINT_STRIKE_SLOT,request.castAtMs,path);
  };
  const advanceAi=(instance,timeMs,path)=>{
    if(timeMs<targetAvailableAtMs)return;
    if(!instance.aiRandom||instance.active||instance.jointStrike||instance.gcdUntil>timeMs||
        !instance.field.visible||!instance.field.stay||controlledAt(timeMs,path)!==instance.ownerActorId)return;
    const ai=instance.source.aiSource;
    const checked=instance.ordinarySlots.filter(row=>groupReady(instance,row.slot,timeMs,path)&&
      (row.logic.targetType!==1||row.logic.lockRange>=fixedOwnerFrame.initialDistanceMeters));
    const slotChecks=ai.selectors.filter(row=>row.checkType!==3);
    const slotted=checked.filter(row=>slotChecks.some(rule=>rule.checkType===1?row.slot<=rule.maxSlot:rule.list.includes(row.slot)));
    if(!slotted.length)return;
    const eligible=ai.responseTag==null?slotted:checked.filter(row=>row.responseTags.includes(ai.responseTag));
    const priority=Math.max(...eligible.map(row=>row.logic.castPriority));
    const weighted=eligible.filter(row=>row.logic.castPriority===priority);
    if(!weighted.length)return;
    const total=weighted.reduce((sum,row)=>sum+row.logic.castPriorityWeight,0);
    let sample=weighted.length>1&&total>0?instance.aiRandom.nextInt(10000,{timeMs})*total/10000:0;
    const selected=weighted.find(row=>(sample-=row.logic.castPriorityWeight)<=0)??weighted.at(-1);
    const command={id:`pet-ai:${instance.id}:${timeMs}`,heroActionId:null,ai:true};
    start(instance,command,selected.slot,timeMs,path);
  };
  const update=(tick,phase,index)=>{
    const {timeMs}=tick;
    handleSwitches(timeMs,index);
    for(const [rank,instance] of [...byId.values()].entries()){
      if(timeMs>0&&instance.banish){
        instance.banish.remaining=Math.fround(instance.banish.remaining-Math.fround(elementDeltaAt(timeMs)));
        if(instance.banish.remaining<=0)noteBanish(instance,false,timeMs,[index,4,scenario.actors.length+rank,0],'source-expiry');
      }
      if(timeMs>0){
        const seq=[index,4,scenario.actors.length+rank,0],dt=elementDeltaAt(timeMs);
        applyIndexRequestsBefore(timeMs,seq);
        formStates.get(instance.id)?.update({timeMs,sourceSequencePath:seq,deltaSeconds:dt});
        timedFormStates.get(instance.id)?.update({timeMs,sourceSequencePath:seq,deltaSeconds:dt});
      }
      if(timeMs===0){
        let order=0;
        for(const row of instance.linkedSkills.values())if(row.initialPassive&&!row.fieldValidity)
          start(instance,{id:`pet-initial-passive:${row.profile.skillId}`},row.slot,timeMs,[index,5,0,rank,order++],row);
        for(const [pendingIdx,pending] of (instance.pendingCapturedModuleSkills??[]).entries())
          output.unhandled.push({kind:'native-pet-captured-module-skill-pending',
            id:`${instance.id}:mod5-pending:${pending.skillId}:${pendingIdx}`,
            actorId:instance.ownerActorId,nativePetInstanceId:instance.id,petId:instance.petId,
            moduleType:pending.moduleType,subModuleId:pending.subModuleId,skillId:pending.skillId,skillLv:pending.skillLv,
            timeMs:0,sourceSequencePath:[index,5,0,rank,order++],reason:pending.reason});
      }else{
        for(const [order,entry] of instance.passives.entries()){
          if(!instance.fieldPassives.has(entry.cast.skillId))
            advancePassive(instance,entry,tick,phase,[index,5,0,rank,order]);
        }
      }
      const running=instance.active;
      if(!running||isOrdinarySlot(running.cast.slot)){
        advanceField(instance,timeMs,[index,5,1,rank,0]);
      }
      advanceFieldPassives(instance,tick,phase,[index,5,1,rank,0,2]);
      if(!running||running.cast.startedAtMs>=timeMs)continue;
      const path=[index,5,1,rank,1];
      const {cast,session}=running;
      append(instance,cast,session.advance({...tick,sourceSequencePath:path},phase));
      if(session.snapshot().stopThresholdReached){
        const stopped=stop(instance,timeMs,[...path,Number.MAX_SAFE_INTEGER],'natural-end');
        if(cast.slot===205)start(instance,cast.command,206,timeMs,[index,5,1,rank,2]);
        else if(cast.slot===CN_PET_JOINT_STRIKE_SLOT){
          instance.jointStrike=null;
        }else if(cast.slot===206||cast.command.signatureOrigin)
          finishSignature(instance,cast.command.signatureOrigin??cast,timeMs,[index,5,1,rank,2],stopped.sourceSequencePath);
      }
    }
    for(const command of commands.get(timeMs)??[]){
      if(pendingEnergyGate)break;
      const instance=byOwner.get(command.ownerActorId),path=[index,5,2,command.ordinal];
      recoverBefore(timeMs,path);
      const reason=rejectReason(instance,command,command.heroSourceSequencePath??path);
      if(probeEnergy(command,reason,path))break;
      if(reason&&command.heroActionId)throw cnActionRejection(`奇波指挥 ${command.heroActionId} 未由搭档接收：${reason}`,
        command.heroActionId,'pet-unavailable',{actorId:command.ownerActorId,timeMs:command.timeMs,
          available:instance?.sp,required:instance?.maxSp,sourceEvidence:reason});
      receipts.push({kind:'native-pet-command-receipt',id:command.id,actorId:instance.ownerActorId,nativePetInstanceId:instance.id,
        ...(command.heroActionId?{heroActionId:command.heroActionId,heroSourceSequencePath:command.heroSourceSequencePath}:{}),
        timeMs,sourceSequencePath:path,admitted:reason==null,reason,energy:instance.sp,maxSp:instance.maxSp});
      if(reason==null){
        const interrupt=isOrdinarySlot(instance.active?.cast.slot);
        if(interrupt)stopOrdinaryForCommand(instance,timeMs,[...path,0,0]);
        const firstSlot=isCnLive35102511Build(scenario.build)&&!instance.slots.has(205)?206:205;
        start(instance,command,firstSlot,timeMs,interrupt?[...path,0,1]:[...path,0]);
      }
    }
    if(!pendingEnergyGate)for(const [rank,instance] of [...byId.values()].entries())advanceAi(instance,timeMs,[index,5,3,rank]);
  };
  const applySkillTriggers=(timeMs,index)=>{
    for(const [order,request] of (skillTriggersByTime.get(timeMs)??[]).entries()){
      const instance=byId.get(request.nativePetInstanceId),origin=casts.get(request.originCastId);
      const linked=instance?.linkedSkills.get(request.skillId);
      const row=linked??Array.from(instance?.slots.values()??[]).find(slot=>slot.profile.skillId===request.skillId);
      const path=[index,7,order];
      if(!instance||!origin||origin.instanceId!==instance.id||!row||row.initialPassive||
          request.actorId!==instance.ownerActorId||compareSourceSequencePaths(request.sourceSequencePath,path)>=0)
        throw new Error('奇波触发施法需要同一实例、技能来源和严格前序回执');
      // SkillCasterExecutor stops an active player before AliveSkillSystem
      // checks readiness of the queued late-update skill.
      const active=instance.active?.cast;
      const signatureOrigin=active?.command.signatureOrigin??(active?.slot===206?active:null);
      if(active)stop(instance,timeMs,[...path,0],'element-skill-trigger');
      recoverBefore(timeMs,path);
      applyCooldownChangesBefore(timeMs,path);
      const blocked=(instance.cooldownUntil.get(row.slot||row.profile.skillId)??0)>timeMs?'pet-skill-cooldown':
        instance.sp<row.logic.spCost?'pet-energy-not-full':null;
      receipts.push({kind:'native-pet-triggered-cast-receipt',id:request.id,timeMs,sourceSequencePath:[...path,1],
        actorId:instance.ownerActorId,nativePetInstanceId:instance.id,originCastId:origin.id,skillId:request.skillId,
        elementId:request.elementId,admitted:blocked==null,reason:blocked});
      if(!blocked)start(instance,{id:request.id,skillTrigger:request,signatureOrigin},row.slot,timeMs,[...path,2],row);
      else if(signatureOrigin)finishSignature(instance,signatureOrigin,timeMs,[...path,2],[...path,0]);
    }
    // Close the frame even when the pet is off field and nobody checks readiness.
    applyCooldownChangesBefore(timeMs,[Infinity]);
    applyIndexRequestsBefore(timeMs,[Infinity]);
  };
  const receiveHeroCommand=({action,ordinal,path})=>{
    const command={id:`hero-pet-command:${action.id}`,heroActionId:action.id,ownerActorId:action.actorId,timeMs:action.startMs,
      heroSourceSequencePath:path,ordinal};
    if(pendingEnergyGate){heroCommands.set(action.id,{...command,probeOnly:true});return;}
    recoverBefore(command.timeMs,path);
    const instance=byOwner.get(action.actorId),reason=rejectReason(instance,command,path);
    if(probeEnergy(command,reason,path)){heroCommands.set(action.id,{...command,probeOnly:true});return;}
    if(reason)throw cnActionRejection(`奇波指挥 ${action.id} 未通过：${({
      'no-pet':'角色未出战奇波','owner-not-controlled':'角色不在前台','pet-in-skill':'奇波仍在施技',
      'pet-energy-not-full':'奇波能量未满','pet-skill-cooldown':'奇波技能未冷却'
    })[reason]}`,action.id,'pet-unavailable',{actorId:action.actorId,timeMs:action.startMs,
      available:instance?.sp,required:instance?.maxSp,sourceEvidence:reason});
    const entries=commands.get(command.timeMs)??[];
    const concurrent=entries.find(row=>row.ownerActorId===action.actorId);
    if(heroCommands.has(action.id)||concurrent)
      throw cnActionRejection('同一搭档不能在同一时刻接收两次指挥',heroCommands.has(action.id)?null:action.id,
        'duplicate-timestamp',{actorId:action.actorId,timeMs:action.startMs,
          relatedActionIds:[concurrent?.heroActionId??concurrent?.id],sourceEvidence:'native-pet-command-order'});
    stopOrdinaryForCommand(instance,command.timeMs,[...path,0]);
    commands.set(command.timeMs,[...entries,command]);heroCommands.set(action.id,command);
    receipts.push({kind:'native-hero-pet-energy-gate',timeMs:command.timeMs,sourceSequencePath:path,
      heroActionId:action.id,nativePetInstanceId:instance.id,energy:instance.sp,maxSp:instance.maxSp});
  };
  const observeHeroCommandFrame=operation=>{
    const command=heroCommands.get(operation.actionId),fields=operation.instruction?.fields;
    if(!command||operation.instruction?.behaviorType!=='ConfigBoardCastBehaviorData'||
        fields?.boardCastType?.rawValue!==1||fields.eventType?.rawValue!==3)return false;
    if(!command.probeOnly&&operation.phase==='start'&&operation.executionAllowed!==false)receipts.push({kind:'native-hero-command-keyframe',
      id:`${command.id}:keyframe:${operation.ordinal}`,heroActionId:operation.actionId,actorId:command.ownerActorId,
      nativePetInstanceId:byOwner.get(command.ownerActorId).id,timeMs:operation.timeMs,sourceSequencePath:operation.sourceSequencePath,
      eventType:3,sourceKey:operation.instruction.sourceKey});
    return true;
  };
  const observeHeroResponseFrame=(operation,actorId)=>{
    if(!ordinaryCast)return false;
    const instance=byOwner.get(actorId),instruction=operation.instruction,f=instruction?.fields;
    if(!instance?.ordinarySlots.length||instruction?.behaviorType!=='ConfigBoardCastBehaviorData'||f?.boardCastType?.rawValue!==2||
        f.eventType?.rawValue!==1||!Number.isSafeInteger(f.value)||!instance.batch&&f.value!==10)return false;
    if(operation.phase!=='start'||operation.executionAllowed!==true||pendingEnergyGate)return true;
    const timeMs=operation.timeMs,path=operation.sourceSequencePath,active=instance.active?.cast;
    const matching=instance.ordinarySlots.filter(row=>row.responseTags.includes(f.value));
    const selected=matching.find(row=>groupReady(instance,row.slot,timeMs,path)&&active?.skillId!==row.profile.skillId);
    const reason=controlledAt(timeMs,path)!==actorId?'owner-not-controlled':!instance.field.stay||!instance.field.visible?'pet-not-present':
      !matching.length?'pet-response-tag-unbound':castingUltimate(instance)?'pet-in-ultimate':instance.jointStrike?'pet-in-joint-strike':
      active&&(!instance.batch||f.value<=(active.command.responseTag??-2)||!selected&&matching.some(row=>row.profile.skillId===active.skillId))?
        'pet-ordinary-skill-active':!selected?'pet-ordinary-cooldown':null;
    const command={id:`hero-pet-response:${operation.actionId}:${timeMs}:${path.join('.')}:${operation.ordinal}`,
      heroActionId:operation.actionId,responseTag:f.value};
    receipts.push({kind:'native-pet-ordinary-response',id:command.id,heroSourceActionId:command.heroActionId,actorId,
      nativePetInstanceId:instance.id,timeMs,sourceSequencePath:path,sourceKey:instruction.sourceKey,eventType:1,
      responseTag:f.value,admitted:reason==null,reason});
    if(reason==null){
      if(active)stop(instance,timeMs,[...path,0,0],'higher-priority-hero-response');
      start(instance,command,selected.slot,timeMs,active?[...path,0,1]:[...path,0]);
    }
    return true;
  };
  const projectProjectile=(row,context)=>{
    const request=context.emitterRootRequest;
    if(!request?.nativePetInstanceId)return row;
    const cast=casts.get(request.nativePetCastId),instance=byId.get(request.nativePetInstanceId),born=context.currentBornRequest??context.rootBornRequest;
    if(!cast?.projectileRequests.has(request.id)||!instance||context.ownerEntityId!==instance.id||context.depth!==0&&!instance.batch)
      throw new Error('奇波弹体需要同一实际施法与发射来源');
    if(born&&!cast.projectileBirths.has(born.instanceId))cast.projectileBirths.set(born.instanceId,{requestId:request.id,timeMs:born.bornTimeMs,
      nativePetBulletInstanceId:born.instanceId,nativePetCastId:cast.id,frameIndex:request.frameIndex,bulletId:born.bulletId,
      actorId:instance.ownerActorId,nativePetInstanceId:instance.id,heroSourceActionId:cast.command.heroActionId,
      sourceSequencePath:born.sourceSequencePath});
    return decorate(instance,cast,{...row,actionId:null,nativePetProjectileRequestId:request.id,
      ...(born?{nativePetBulletInstanceId:born.instanceId,projectileOriginTimeMs:born.bornTimeMs}:{})});
  };
  const applyFriendlyBulletResources=receipt=>{
    const instance=byId.get(receipt.nativePetInstanceId),cast=casts.get(receipt.nativePetCastId);
    if(!instance||cast?.instanceId!==instance.id||!cast.projectileBirths.has(receipt.nativePetBulletInstanceId)||
      !(receipt.targetKind==='hero'&&scenario.actors.some(actor=>actor.id===receipt.targetId)||
        receipt.targetKind==='pet'&&byId.has(receipt.targetId)))return;
    recordDirectSp(instance,cast,receipt,receipt.targetElements,[receipt.targetId]);
  };
  const isCastStopped=(castId,timeMs)=>{
    const cast=casts.get(castId);
    return cast?cast.stopAtMs!=null&&cast.stopAtMs<=timeMs:undefined;
  };
  const readLaunchPose=(request,shot,{localAnchor=false,atCreation=false}={})=>{
    const instance=byId.get(request.nativePetInstanceId),entry=instance?.active;
    if(!entry||entry.cast.id!==request.nativePetCastId)return null;
    const control=entry.cast.control,frame=atCreation?request.frameIndex:entry.session.snapshot().frameIndex;
    const prefix=control.program.instructions.filter(op=>op.startFrame<=frame);
    const animations=prefix.filter(op=>op.behaviorType==='ConfigAnimationBehaviorData');
    const states=animations.map(op=>op.fields.selectedStateNameVS?.value);
    const boneName=request.shooter.boneNameVS?.value;
    const matching=poses=>poses?.find(pose=>pose.unitId===instance.source.pet.unitId&&pose.boneName===boneName&&
      states.length>0&&states.every(state=>state&&pose.animationStates.includes(state))&&
      pose.shooterSources.some(shooter=>shooter.controlId===control.controlId&&shooter.formIndex===control.program.formIndex&&
        shooter.sourceKey===request.sourceKey&&shooter.frame===request.frameIndex&&shooter.bulletId===shot.bulletId));
    const anchors=isCnLive35102511Build(scenario.build)?liveFixedAreaAnchors:fixedAreaAnchors;
    const localPoses=anchors.build===instance.source.dataBuild?
      anchors.anchorsByPet[instance.petId]?.filter(pose=>pose.fixedBoneInAnimatorFrame):null;
    const bone=request.shooter.bindBone?matching(localPoses):null;
    if(localAnchor)return bone??null;
    const bake=instance.source.launchRootCurves?.find(row=>row.build===instance.source.dataBuild&&row.unitId===instance.source.pet.unitId&&
      (row.creatorFollowInitialization===true&&row.boneName===null||row.boneName===(request.shooter.bindBone?boneName:null))&&
      states.length>0&&states.every(state=>row.animationStates.includes(state))&&
      row.shooterSources.some(shooter=>shooter.controlId===control.controlId&&shooter.formIndex===control.program.formIndex&&
        shooter.sourceKey===request.sourceKey&&shooter.frame===request.frameIndex&&shooter.bulletId===shot.bulletId));
    if(bake&&instance.source.unitSource?.modelScale==='1|1|1'){
      const cached=entry.cast.sampledLaunchRoot;
      const sampled=cached?.bake===bake&&cached.frame===frame?cached.ownerFrame:
        sampleCnPetLaunchMotion({bake,prefix,frame,fps:scenario.time.fps,placement:instance.placement,
          target:fixedOwnerFrame?.targetPoint,controllingHeroPosition:fixedOwnerFrame?.controllingHeroPosition,groundHeight:fixedOwnerFrame?.groundHeight,objects});
      entry.cast.sampledLaunchRoot={bake,frame,ownerFrame:sampled};
      if(sampled)return {policy:CN_PET_ANIMATED_SHOOT_REFERENCE,castId:entry.cast.id,sourceKey:request.sourceKey,frame,
        ownerFrame:sampled,boneName:bake.boneName,boneLocalPosition:bake.boneLocalPosition,
        ...(bake.creatorFollowInitialization===true?{creatorFollowInitialization:true}:{}),
        animationStates:states,clipSources:bake.clips.map(clip=>({name:clip.name,rootMotionId:clip.rootMotionId,assetPath:clip.assetPath}))};
    }
    if((request.shooter.bindBone===false||bone)&&instance.source.unitSource?.modelScale==='1|1|1'){
      let covered=0;
      for(const op of animations){
        if(op.startFrame>covered||op.fields.rootmotion!==false)break;
        covered=Math.max(covered,op.startFrame+op.fields.frameCount);
      }
      // AnimationBehavior uses Translate while rootmotion is off in a regular fight.
      // The fixed-facing scene binds that root only while the source prefix has no displacement.
      const anchored=covered>frame&&animations.every(op=>op.fields.rootmotion===false)&&prefix.every(op=>{
        if(op.behaviorType==='ConfigRotateBehaviorData')return op.fields.targetType?.rawValue===0&&op.fields.rotateType?.rawValue===0&&op.fields.offsetAngle===0;
        if(op.behaviorType==='ConfigSpecialStateBehaviorData')return !op.fields.elementList?.length&&
          (op.fields.specialStateType?.rawValue===1||op.fields.specialStateType?.rawValue===14&&(!bone||op.fields.bindBoneNameVS?.value!==boneName));
        // A zero-delay shot is sampled in BulletShotAgent.Init; FixedDistance writes velocity for the movement step.
        if(op.behaviorType==='ConfigTranslateBehaviorV2Data')return atCreation&&op.startFrame===frame&&
          request.shooter.bullets[shot.bornIndex]?.fields.delayTime===0&&op.fields.type?.rawValue===0&&op.fields.accumulatedVelocity===true;
        if(op.opcode==='inject-own'){
          const dispatched=ownReceipts.filter(row=>row.nativePetCastId===entry.cast.id&&row.ordinal===op.ordinal);
          // The Pet runtime handles form changes and SP in the cast; other elements can affect the pose.
          return dispatched.length>0&&dispatched.every(row=>row.ownInjectionAdmitted===false||
            op.ownElements.every(ref=>handledOwnSources.has(`${row.id}|${ref.sourceKey}`)));
        }
        return ['ConfigAnimationBehaviorData','ConfigCreateBulletBehaviorData','ConfigEffectBehaviorData','ConfigFxBehaviorData',
          'ConfigCameraBehaviorData','ConfigAudioBehaviorData'].includes(op.behaviorType);
      });
      if(anchored)return {policy:CN_PET_ROOT_SHOOT_REFERENCE,castId:entry.cast.id,sourceKey:request.sourceKey,
        controlId:control.controlId,formIndex:control.program.formIndex,frame,
        ...(bone?{boneName,boneLocalPosition:bone.boneLocalPosition}:{})};
    }
    return matching(instance.source.launchPoses?.filter(pose=>pose.build===instance.source.dataBuild&&pose.fixedRootAndBoneDuringCast))??null;
  };
  const hasBulletBoardCast=(castId,bulletCastType,birth)=>{
    const cast=casts.get(castId);
    if(!cast||!Number.isSafeInteger(bulletCastType))return undefined;
    const events=bulletBoardCasts.get(`${cast.instanceId}|${cast.controlId}|${bulletCastType}`)??[];
    return events.some(event=>compareCnPetEnergyPositions(event,birth)>0);
  };
  return {update,applySkillTriggers,receiveHeroCommand,observeHeroCommandFrame,observeHeroResponseFrame,
    projectProjectile,applyFriendlyBulletResources,beginJointStrike,castJointStrike,isCastStopped,hasBulletBoardCast,readLaunchPose,
    readFixedAreaAnchor:(request,shot)=>readLaunchPose(request,shot,{localAnchor:true}),finish(){
    for(const instance of byId.values())if(instance.active){
      instance.active.session.finish();append(instance,instance.active.cast,instance.active.session.drain());
    }
    const contactBody=prepared.fixedOwnerFrame?.targetPoint?.body;
    const hasBoxContact=contactBody&&[...byId.values()].some(pet=>pet.source.ordinaryBulletGraph?.bullets.some(b=>
      b.collision?.geometry?.collisionType?.rawValue===0));
    const friendlyDirectContacts=ownReceipts.filter(row=>row.kind==='native-pet-friendly-v2-receipt').map(row=>({
      id:row.id,timeMs:row.timeMs,frameIndex:row.frameIndex,controlId:row.controlId,sourceKey:row.sourceKey,
      nativePetInstanceId:row.nativePetInstanceId,nativePetCastId:row.nativePetCastId,
      targetId:row.targetId,targetKind:row.targetKind,area:row.injectionReceiver.area
    }));
    const panelDescription=[...byId.values()].some(pet=>pet.panelCultivation)?'公测奇波培养与装配参考':
      [...byId.values()].some(pet=>pet.panelSource==='declared-combat-panel')?'按出战奇波配置使用实填或模板面板':'客户端初始模板';
    const report={policy:CN_PET_COMMAND_REFERENCE,instances:[...byId.values()].map(pet=>({
      instanceId:pet.id,petId:pet.petId,name:pet.source.pet.name,ownerActorId:pet.ownerActorId,
       petLevel:pet.petLevel,attack:pet.panel.get(1),maxSp:pet.maxSp,initialSp:pet.initialSp,remainingSp:pet.sp,
        panelSource:pet.panelSource,heroPanelInherited:Object.keys(pet.panelCultivation?.favorability.petInheritAttributes??{}).length>0,
        visible:pet.field.visible,isStay:pet.field.stay,
        ...(isCnLive35102511Build(scenario.build)?{ultimateCooldown:projectCnLivePetUltimateCooldown({
          slots:pet.slots,cooldownUntil:pet.cooldownUntil,cooldownDurationBySlot:pet.cooldownDurationBySlot,
          timeMs:scenario.time.durationMs,inUltimate:castingUltimate(pet),
        })}:{}),
        ...(pet.panelCultivation?{panelCultivation:{potential:pet.panelCultivation.potential.active,
          petFavorabilityLevel:pet.panelCultivation.favorability.level,
          petInheritAttributes:pet.panelCultivation.favorability.petInheritAttributes,
          petInheritScope:pet.panelCultivation.favorability.scopeNotice,
          claimedRewardIds:pet.panelCultivation.codex.claimedRewardIds,codexScope:pet.panelCultivation.codex.scopeNotice,
          diagnostics:[...pet.panelCultivation.genes.issues,...pet.panelCultivation.genes.pendingSkillGenes]}}:{}),
        ...(pet.capturedModuleSkills?.length?{capturedModuleSkills:pet.capturedModuleSkills}:{})})),
       receipts:receipts.filter(row=>['native-pet-command-receipt','native-pet-skill-start','native-hero-command-keyframe','native-pet-ordinary-response',
         'native-pet-triggered-cast-receipt','native-pet-passive-start','native-pet-hp-lock-fixed-scene'].includes(row.kind)),stops,fieldEvents,
       ...(banishEvents.length?{banishEvents}:{}),
       ...(formEvents.length?{formEvents}:{}),
       ...(friendlyDirectContacts.length?{friendlyDirectContacts}:{}),
       ...(ordinaryCast?{ordinaryCastReference:ordinaryProjectiles?CN_PET_ORDINARY_PROJECTILE_REFERENCE:CN_PET_ORDINARY_CAST_REFERENCE,pendingProjectiles}:{}),
       ...(ordinaryProjectiles?{projectiles:[...casts.values()].flatMap(cast=>[...(cast.projectileBirths?.values()??[])])}:{}),
       scope:panelDescription+'。'+([...byId.values()].some(pet=>pet.batch)?'固定不暴击。奇波 AI 按到位面向参考选槽，已接入的范围弹体按固定阵位与胶囊体结算':
          hasBoxContact?`固定不暴击。箱形弹体按 ${contactBody.name} 的登记胶囊体结算`:
         ordinaryProjectiles?'固定不暴击。普通弹体按到位面向与固定 Boss 锁点参考结算':ordinaryCast?'奇波普通施法与发射已跟随实际普攻，弹体命中及伤害尚未结算':
         '固定不暴击。角色命中回能、前台指挥和独立特技，奇波普通攻击未计算')};
    return {instances:byId,objects:[...objects.values()],casts,receipts,ownReceipts,directSpRecoveries,handledOwnSources,stops,stepMs,report,pendingEnergyGate,
      attackSpSharing:fieldSource.attackSpSharing,cooldownWindows};
  }};
}

export function resolveCnPetOutput(output,petCommands){
  const identity=output.sourceIdentity??output;
  if(!identity.nativePetInstanceId)return null;
  const instance=petCommands?.instances.get(identity.nativePetInstanceId),
    cast=petCommands?.casts.get(identity.nativePetCastId);
  const controlOrigin=identity.sourceControlRelease?.controllerOrigin;
  const projectile=controlOrigin??identity;
  const birth=cast?.projectileBirths?.get(projectile.nativePetBulletInstanceId);
  const ordinary=isOrdinarySlot(cast?.slot)&&!cast.passive&&!cast.skillTrigger;
  const matchingCast=cast&&(ordinary?identity.nativePetResponseId:identity.nativePetCommandId)===cast.command.id;
  const passiveDamageCast=cast?.passive&&output.nativePetDamage?.castId?petCommands?.casts.get(output.nativePetDamage.castId):null;
  const deferredOrigin=controlOrigin??identity.sourceTimeTrigger?.controllerOrigin??
    (passiveDamageCast&&passiveDamageCast.instanceId===instance?.id?output.sourceListenerOrigin:null);
  const acquisition=deferredOrigin??output;
  const afterBirth=birth&&(acquisition.timeMs>birth.timeMs||acquisition.timeMs===birth.timeMs&&
    compareSourceSequencePaths(acquisition.sourceSequencePath,birth.sourceSequencePath)>0);
  const validOutput=matchingCast&&(projectile.nativePetProjectileRequestId?
    afterBirth&&birth.requestId===projectile.nativePetProjectileRequestId&&birth.timeMs===projectile.projectileOriginTimeMs:
    (instance?.batch||[206,CN_PET_JOINT_STRIKE_SLOT].includes(cast.slot)||cast.passive||cast.skillTrigger)&&(cast.stopAtMs==null||acquisition.timeMs<=cast.stopAtMs));
  if(output.actionId!==null||!instance||!cast||!validOutput||cast.instanceId!==instance.id||
      instance.ownerActorId!==output.actorId||cast.skillId!==identity.skillId||!Number.isSafeInteger(output.timeMs)||output.timeMs<cast.startedAtMs||
      deferredOrigin&&(!Number.isSafeInteger(acquisition.timeMs)||acquisition.timeMs<cast.startedAtMs||
        acquisition.timeMs>output.timeMs||acquisition.timeMs===output.timeMs&&
        compareSourceSequencePaths(output.sourceSequencePath,acquisition.sourceSequencePath)<=0))
    throw new Error(`奇波输出缺少实际搭档、施法或弹体出生回执（${JSON.stringify({action:output.actionId,slot:cast?.slot,
      actor:output.actorId,expectedActor:instance?.ownerActorId,skill:identity.skillId,expectedSkill:cast?.skillId,
      receipt:matchingCast,time:output.timeMs,birth:birth?.timeMs,stopped:cast?.stopAtMs,
      projectile:identity.nativePetProjectileRequestId??null})}）`);
  return {instance,cast};
}

export function pickCnPetOutputIdentity(output){
  const keys=['skillId','nativePetInstanceId','nativePetCastId','nativePetBulletInstanceId','nativePetProjectileRequestId',
    'projectileOriginTimeMs','nativePetResponseId','nativePetCommandId','nativePetAi','heroSourceActionId','nativePetSkillTrigger','nativePetPassive'];
  return Object.fromEntries(keys.filter(key=>output[key]!=null).map(key=>[key,output[key]]));
}

export function bindCnPetDamagePanel(original,instance,elementType,packet=null){
  const panel=instance.panel,elementUp=panel.get(51+elementType);
  if(!Number.isInteger(elementType)||elementType<0||elementType>9||!Number.isFinite(elementUp))
    throw new Error('奇波伤害缺少实际元素属性');
  const damage={...original,attack:panel.get(1),actorDefense:panel.get(3),attackerLevel:instance.petLevel,mastery:panel.get(229),
    damageUp:panel.get(21)/10000,elementUp:elementUp/10000,penetration:panel.get(29)/10000,flatPenetration:panel.get(107),
    critical:false,criticalPolicy:'non-critical-reference',criticalChance:panel.get(7)/10000,criticalDamage:panel.get(8)/10000,
    formulaContext:{selfActorId:instance.id,sourceActorId:instance.id,sourceHeroGrade:0},
    basePanelBinding:{kind:instance.panelSource==='declared-combat-panel'?'source-declared-pet-combat-panel':
      instance.panelSource==='cultivation-reference'?'source-pet-cultivation-reference':'source-default-pet-template-reference',instanceId:instance.id,petId:instance.petId,
      templateId:instance.source.attributeSource.baseTemplate.id,difficultyId:instance.source.attributeSource.difficultyId}};
  for(const key of ['attackSource','masterySource','criticalStatsSource','cultivationAttributeBinding','ordinaryCriticalSample','criticalRandom'])
    delete damage[key];
  if(damage.mode==='normal'&&instance.ownerLoadoutCriticalPolicy==='native-random-sample'&&
      Number.isSafeInteger(instance.ownerOrdinaryCriticalSeed)&&packet?.hitKey){
    const random=createDeterministicCriticalRandomSource({seed:`${instance.ownerOrdinaryCriticalSeed}|${packet.hitKey}`}),
      sample=random.nextSample(10000,{actionId:packet.actionId,hitIdentity:packet.hitKey});
    damage.criticalPolicy='native-random-sample';
    damage.criticalRandom=sample.value/10000;
    damage.ordinaryCriticalChanceRaw=panel.get(7);
    damage.ordinaryCriticalDamageRaw=panel.get(8);
    damage.ordinaryCriticalSample={seed:instance.ownerOrdinaryCriticalSeed,randomRaw:sample.value,sampleKey:packet.hitKey,
      algorithm:random.algorithm,reference:'seeded-hit-identity-reference',clientRandomObserved:false};
  }else if(damage.mode==='normal'&&instance.ownerLoadoutCriticalPolicy==='expected-critical-reference'){
    damage.criticalPolicy='expected-critical-reference';
    damage.ordinaryCriticalChanceRaw=panel.get(7);
    damage.ordinaryCriticalDamageRaw=panel.get(8);
  }
  if(damage.mode==='overlimit'){
    delete damage.masteryCriticalChance;
    damage.masteryCriticalChanceRaw=0;
    damage.criticalRandom=1;
  }
  return damage;
}

export function bindCnPetDamagePacket({packet,execution,sourceKey,element}){
  const {instance,cast}=execution,f=element.data.fields,p=instance.panel;
  const matches=b=>b.sourceKey===sourceKey&&b.formulaIds.includes(packet.damage.nativeFormula.id);
  const timeSource=packet.sourceIdentity.sourceTimeTrigger;
  const targetTimer=!!timeSource?.controllerOrigin||!!timeSource?.dotSnapshot;
  let formulaParameters,overrideRowIds;
  if(targetTimer&&!cast.row.bindings.some(matches)){
    // The target timer executes a resolved child of the original injection in the same skill namespace.
    const {element:bound,overrideRowIds:rows}=bindCnOwnedElementLevelParameters({element,...resolveCnPetElementLevelParameters(execution)});
    formulaParameters=bound.data.fields.formulaParams.fields.formulaParamValues;
    overrideRowIds=rows;
  }else{
    const profile=one(cast.row.bindings,matches,'伤害档位');
    formulaParameters=profile.formulaParameters;
    overrideRowIds=profile.overrideRows.map(row=>row.id);
  }
  const elementType=f.damageElementalType?.rawValue;
  const sourceType=f.damageSourceType?.rawValue,identity=packet.sourceIdentity;
  // A Source leaf from the same Pet uses its existing panel. Bullet target
  // injection passes the owning Pet separately as the attacker and source.
  const samePetSource=sourceType===2&&identity.attackerEntityId===instance.id&&identity.sourceEntityId===instance.id;
  if(sourceType!==0&&!samePetSource||f.recoverSP!==0||f.petRecoverSP!==0||!['normal','zero'].includes(packet.damage.mode))
    throw new Error('奇波伤害属性或非零回能尚未绑定');
  const damage={...bindCnPetDamagePanel(packet.damage,instance,elementType,packet),formulaParameters:[...formulaParameters],useNativeSkillLevel:false};
  const weakness=packet.weakness?{...packet.weakness,breakValue:p.get(230),skillMultiplier:p.get(222)/10000,skillMultiplierRaw:p.get(222)}:null;
  if(weakness)delete weakness.breakValueSource;
  const {energy,...result}=packet;
  return {...result,damage,...(weakness?{weakness}:{}),sourceIdentity:{...packet.sourceIdentity,skillLevel:cast.ownedLevel,
    levelSourceSkillId:cast.skillId,overrideRowIds}};
}
