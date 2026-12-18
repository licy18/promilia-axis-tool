import {runCnSummonedSkill as runSummonedSkill} from '../mechanics/cnSummonedSkillProgram';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {compileCnNativeLayerState} from '../mechanics/cnNativeLayerState';
import {resolveCnElementReferenceLifetime} from '../mechanics/cnElementReferenceLifetime';
import {supportsCnSimpleFireStackSource} from '../mechanics/cnBeforeSkillTriggers';
import {supportsCnSimpleMarkAcquisitionScope} from '../mechanics/cnMarkEventCompiler';
import {resolveCnOwnedSkillLevel} from '../mechanics/cnSkillLevels';
import {createCnV2SingleTargetInjection,createCnElementReferenceRandom} from '../mechanics/cnLayerInjections';
import {resolveCnPlayerControlAt} from '../mechanics/cnPlayerSwitchState';
import {createCnKeyFrameSingleTargetInjection} from '../mechanics/cnKeyFrameInjection';
import {createCnActorSourceTrigger} from '../mechanics/cnBeforeSkillTriggers';
import {supportsCnSummonedFollowTarget} from '../mechanics/cnSummonedEntityMotion';
import {evaluateCnNativeFormula} from '../mechanics/cnNativeFormula';
import {evaluateCnElementProbability} from '../mechanics/cnElementProbability';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build,isCnRuntimeBuild} from './cnSourceSnapshot';
import {resolveCnPetOutput} from '../mechanics/cnPetCommandRuntime';

const commonCastGraph='Config/Battle/Graph/ast_battle_common_only_cast_skill.asset';

function bindPetSummonBehavior({scenario,reference,source,event,fields,petCommands}){
  const pet=resolveCnPetOutput(event,petCommands);
  const declaration=source.creationSources?.find(row=>row.sourceKey===event.sourceKey&&row.startFrame===event.frameIndex);
  if(!pet||source.petId!==pet.instance.petId||source.ownerKey!==`pet:${pet.instance.petId}`||!declaration||
      declaration.fields.summonUnitId!==fields.summonUnitId||declaration.fields.behaviorIndex!==fields.behaviorIndex||
      event.instruction.behaviorType!=='ConfigSummonBehaviorData'||event.controlId!==pet.cast.controlId||
      scenario.build!==CN_PUBLIC_BETA_BUILD&&!isCnLive35102511Build(scenario.build)||reference?.policy!=='stationary-owner-local-unit-scale-reference'||
      reference.sourceSnapshotId!==scenario.sourceSnapshot?.id||reference.targetPoint?.id!==scenario.enemy.id||
      source.graphSource?.path!==commonCastGraph||source.graphSource.packageBuild!==scenario.build||
      !Number.isSafeInteger(source.graphDelayMs)||source.graphDelayMs<0||
      fields.summonEntityType?.rawValue!==1||fields.summonDelayTime!==0||fields.summonInheritType?.rawValue!==0||
      fields.summonPointType?.rawValue!==0||fields.summonPositionType?.rawValue!==0||fields.summonInheritTargetType?.rawValue!==2||
      fields.summonCount!==1||![0,1].includes(fields.summonCountType?.rawValue)||
      !Number.isSafeInteger(fields.summonTotalMaxCount)||fields.summonTotalMaxCount<1||
      !Number.isSafeInteger(fields.summonLifeTime)||fields.summonLifeTime<=0||fields.useFindPoint!==false||
      fields.dieWithChangeHero!==false||fields.dieWithOwnerSkill!==0||fields.dieWithChangeHeroSkill!==0||
      fields.dieOutMaxCountSkill!==0||fields.dieOutTimeSkill!==0||!Array.isArray(fields.attributeData))
    throw new Error('奇波通用施技召唤物缺少实际施法、队伍参考或出生配置');
  // GenerateAttribute overlays per-property source values onto the untagged copy.
  const attributeOverrides=fields.attributeData.map(row=>{
    const parts=['x','y','z'].map(axis=>row[axis]?.fractionalBits===16?Number(row[axis]._serializedValue)/65536:NaN);
    const [mode,attributeId,value]=parts;
    if(!parts.every(Number.isSafeInteger)||![0,1].includes(mode)||!pet.instance.panel.has(attributeId))
      throw new Error('奇波召唤物属性覆盖缺少原生数值或施放者属性');
    return {attributeId,mode:mode===0?'owner-multiplier':'constant',value:value/1000};
  });
  return {origin:{kind:'source-pet-summon-behavior',skillId:pet.cast.skillId,receiptId:event.id,
    nativePetInstanceId:pet.instance.id,nativePetCastId:pet.cast.id},attributeOverrides,skillLevel:pet.cast.ownedLevel,
    level:pet.instance.petLevel};
}

function lowerFriendlySummonProgram({scenario,binding,source,program,result,request,output,nodes,nativeBinding,playerControlState,playerSwitchExits,followed,sample}){
  const reference=binding.reference;
  if(reference?.policy!=='stationary-owner-local-unit-scale-reference'||reference.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      reference.partyMoves!==false||reference.enemyAttacks!==false||followed&&source.nativeFollowed?.bornSlot!==1||
      !Array.isArray(source.elementParameterOverrides)||!Array.isArray(source.skillDefinitions)||!sample)
    throw new Error('FollowedItem需要明确的静止队伍、不攻击Boss和完整Item等级参数来源');
  const actions=new Map(result.journal.filter(row=>Number.isInteger(row.frameIndex)).map(row=>[row.id,row]));
  const steps=new Map(),skillDefinition=source.skillDefinitions.find(row=>row.id===request.skillId);
  const owned={complete:true,levels:Object.fromEntries(source.skills.map(skill=>[skill.skillId,request.skillLevel]))};
  const ownerGrade=nativeBinding.gradeByActor[request.actorId];
  const base=(id,timeMs,path,element,targetEntityId)=>({id,actorId:request.actorId,actionId:request.actionId,targetEntityId,
    selfEntityId:request.instanceId,sourceEntityId:request.actorId,timeMs,sourceSequencePath:path,element,
    summonedItemInstanceId:request.instanceId,sourceKey:element.key,randomSample:sample(),selfHeroGrade:0,sourceHeroGrade:ownerGrade,
    ownedLevelParameters:{action:{skillId:request.skillId},skillDefinition,owned,rows:source.elementParameterOverrides},
    propertyChildSamples:Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>(element.data.fields[name]??[]).map((_,i)=>[`${name}:${i}`,sample()]))),
    receiverPolicy:'source-active-standing-party-overlap-reference',geometryObserved:false});
  for(const receipt of result.receipts){
    const instruction=program.instructions.find(row=>row.ordinal===receipt.ordinal);
    if(instruction?.opcode!=='inject-own')continue;
    if(instruction.fields.directInjectTargetType?.rawValue!==0||instruction.fields.removeElementOnEnd!==false)
      throw new Error('友方召唤监听需要真实的Item自身持有者');
    for(const [index,ref]of instruction.ownElements.entries()){
      const element=nodes.get(ref.sourceKey);
      if(!createCnActorSourceTrigger({element,objects:[...nodes.values()],formulas:nativeBinding.formulas,
        sourceBuild:scenario.build,partyHealReference:true}))
        throw new Error('友方召唤物包含未接入的自身触发器');
      output.nativeTriggerApplications.push({...base(`${receipt.id}:listener:${index}`,receipt.timeMs,[...receipt.sourceSequencePath,index],element,request.instanceId),
        receiverPolicy:'source-party-receive-heal-listener-reference',scopeEndMs:request.destroyedAtMs});
    }
  }
  const active=(actorId,timeMs,path)=>!playerControlState?scenario.actors.length===1:
    resolveCnPlayerControlAt(playerControlState,timeMs,path)?.actorId===actorId||
      (playerSwitchExits?.exits??[]).some(exit=>exit.actorId===actorId&&exit.timeMs<=timeMs&&timeMs<(exit.leftAtMs??Infinity));
  for(const event of result.events){
    const ordinal=event.sourceSequencePath.at(-2),instruction=program.instructions.find(row=>row.ordinal===ordinal);
    const frame=actions.get(event.id)?.frameIndex,fields=instruction?.fields;
    const v2=instruction?.behaviorType==='ConfigInjectToTargetBehaviorV2Data',keyframe=instruction?.behaviorType==='ConfigInjectToTargetKeyFrameBehaviorData';
    if(!Number.isInteger(frame)||!(v2||keyframe)||fields.targetType?.rawValue!==2||
        !(v2?fields.collisionLayer?.rawValue===5&&fields.useRaycast===false&&fields.maxTargetCount===0:
          fields.collisionLayer?.rawValue===15&&fields.maxTotalCount===0&&(fields.maxTargetCount===0||fields.maxTargetCount>=scenario.actors.length))||instruction.ownElements?.length)
      throw new Error('FollowedItem友方光环需要已绑定的原生V2范围与注入顺序');
    output.nativeFriendlyItemRequests.push({...event,id:`${event.id}:native-friends`,frameIndex:frame,instruction,
      actorId:request.actorId,actionId:request.actionId,nativeSkillId:request.skillId,sourceEmitterInstanceId:request.instanceId,
      emitterCreatedAtMs:request.timeMs,emitterCreatedSourceSequencePath:request.sourceSequencePath,emitterEndMs:request.destroyedAtMs,
      sourceHeroGrade:ownerGrade,selfHeroGrade:0,selfEntityId:request.instanceId,sourceEntityId:request.actorId,
      ownedLevelParameters:{action:{skillId:request.skillId},skillDefinition,owned,rows:source.elementParameterOverrides},
      sourceSequencePath:[...event.sourceSequencePath,Number.MAX_SAFE_INTEGER,0]});
    for(const [receiverIndex,actor]of scenario.actors.entries()){
      const key=`${ordinal}|${actor.id}`;
      if(!steps.has(key))steps.set(key,(v2?createCnV2SingleTargetInjection:createCnKeyFrameSingleTargetInjection)({instruction,actorId:request.actorId,actionId:request.actionId,
        controlId:program.controlId,formIndex:0,lastInjectTimeSeconds:-1,nativeSkillId:request.skillId}));
      const id=`${event.id}:friend:${actor.id}`,path=[...event.sourceSequencePath,receiverIndex];
      const step=steps.get(key)({id,frameIndex:frame,timeMs:event.timeMs,sourceSequencePath:path,fixedDeltaSeconds:1/scenario.time.fps,
        reachedOwnPhase:true,targetEligible:active(actor.id,event.timeMs,path)&&actor.initialHp!==0});
      for(const [index,ref]of step.targetElements.entries()){
        const element=nodes.get(ref.sourceKey);if(!element||element.data.fields.elementConfigId!==ref.elementId)throw new Error('FollowedItem光环元素来源不完整');
        const application=base(`${id}:element:${index}`,event.timeMs,[...path,index],element,actor.id);
        if(element.source.type==='ConfigTBuffElementParams')output.nativeBuffApplications.push(application);
        else if(element.source.type==='ConfigTImmuneElementParams')output.nativeTimedFilterApplications.push(application);
        else if(element.source.type==='ConfigTDamageElementParams'&&element.data.fields.damageType?.rawValue===5)
          output.nativeHealingApplications.push(application);
        else if(element.source.type==='ConfigTSpElementParams')output.nativeTargetSpApplications.push(application);
        else throw new Error('FollowedItem友方光环含未接入的注入类型');
      }
    }
  }
  Object.assign(request,{nativeAgent:followed?'FollowedItem':'SkillCast',receiverPolicy:'source-active-standing-party-overlap-reference',
    geometryObserved:false,...(followed?{followTarget:'current-controlled-hero',broadcastDeathPolicy:'no-incoming-damage-no-external-broadcast-reference'}:{})});
}

function bindOwnSource({program,nodes,scenario,binding,ownerAction,simpleCommonMarks}) {
  const own=new Map();
  for(const instruction of program.instructions){
    if(!instruction.ownElements?.length)continue;
    if(instruction.opcode!=='inject-own'||![0,1].includes(instruction.fields.directInjectTargetType?.rawValue)||
        instruction.fields.useSelfSource!==false)return null;
    const triggers=[],markers=[];
    for(const ref of instruction.ownElements){
      const element=nodes.get(ref.sourceKey),f=element?.data.fields;
      if(element?.source.type==='ConfigTFxElementParams'&&f.fxElementType?.rawValue===0)continue;
      if(element?.source.type==='ConfigTBuffElementParams'&&f.types?.length===0&&f.frequency===0&&f.formulaParams?.fields.function_1===1&&
          f.formulaParams.fields.formulaParamValues[6]===10000&&
          ['injectElementDataList','notDelElementDataList','conditionElements','elementEffectsList','cancelWithTags'].every(key=>Array.isArray(f[key])&&!f[key].length)){
        if(instruction.fields.directInjectTargetType.rawValue===1)markers.push(element);continue;
      }
      if(instruction.fields.directInjectTargetType.rawValue!==0)return null;
      const condition=f?.triggerConditionList?.[0]?.fields;
      if(element?.source.type!=='ConfigTTriggerElementParams'||f.combineType?.rawValue!==3||f.triggerType?.rawValue!==1||f.triggerParam1!==2||
          f.triggerTargetType?.rawValue!==0||f.triggerConditionType?.rawValue!==0||f.triggerConditionList?.length!==1||
          condition.conditionParam1!==13||!Number.isSafeInteger(condition.conditionParam2)||condition.conditionParam2<1||
          condition.conditionParam3!==0||condition.conditionParam4!==0||condition.conditionParamList?.length||
          // A one-shot listener starts at native LastTriggerTime = -1111s.
          // An interval no greater than that offset admits its first matching hit.
          f.triggerCounter!==1||!Number.isSafeInteger(f.triggerInv)||f.triggerInv<0||f.triggerInv>1111000||
          ![0,1].includes(f.triggerIntervalTimes)||f.deleteChildElement!==false||
          !Number.isSafeInteger(f.duration)||f.duration<1||f.zeroEffectList?.length||f.finishEffectList?.length||
          f.formulaParams?.fields.function_1!==1||f.formulaParams.fields.formulaParamValues[6]!==10000||
          !f.triggerEffectList?.length||!binding?.nativeLayerState)return null;
      const effects=[];
      for(const effect of f.triggerEffectList){
        const field=effect.fields,ref=field.targetElementUID;
        if(field.effectType?.rawValue!==0||![0,3,15,23].includes(field.targetType?.rawValue)||!ref||ref.null||field.param2!==0)return null;
        const child=nodes.get(`${ref.assetPath}|${ref.localId}`),cf=child?.data.fields;
        if(supportsCnSimpleFireStackSource(child)&&field.targetType.rawValue!==0&&binding.simpleCommonAcquisition===true&&
            supportsCnSimpleMarkAcquisitionScope(scenario,simpleCommonMarks)){
          effects.push({sourceKey:child.key,targetType:field.targetType.rawValue,kind:'fire',displayName:'火共鸣 +1'});continue;
        }
        if(!['ConfigTBuffElementParams','ConfigTChangePropertyElementParams'].includes(child?.source.type))return null;
        const involved=[child,...(cf.injectElementDataList??[]).map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`)),
          ...(cf.notDelElementDataList??[]).map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`))];
        if(field.targetType.rawValue===0&&involved.some(object=>object?.source.type==='ConfigTChangePropertyElementParams'&&
            (object.data.fields.calculateType?.rawValue!==1||object.data.fields.attributeID?.rawValue<51||object.data.fields.attributeID?.rawValue>60)))return null;
        if(involved.some(object=>!object||![object.data.fields.formulaParams?.fields?.function_1,
          ...(object.source.type==='ConfigTChangePropertyElementParams'?[object.data.fields.formulaParams?.fields?.function_2]:[])]
          .every(id=>binding.formulas.some(formula=>formula.id===id&&formula.formula.every(item=>item.elementType!==1)))))return null;
        const event={id:'summon-source-preflight',actorId:ownerAction.actorId,actionId:ownerAction.id,timeMs:ownerAction.startMs,
          sourceSequencePath:[0],element:child,...(field.targetType.rawValue===0?{targetEntityId:'preflight:item'}:{}),randomSample:0,propertyChildSamples:Object.fromEntries(
            ['injectElementDataList','notDelElementDataList'].flatMap(name=>(cf[name]??[]).map((_,index)=>[`${name}:${index}`,0])))};
        let displayName;
        try{
          // This validates the intrinsic child handler, not a second combat
          // world. Keep the resolved owner panel, but do not initialize its
          // unrelated equipped passives without their real event binding.
          const sourceScenario={...scenario,actors:scenario.actors.map(actor=>actor.cnCultivationAttributes?.loadout?
            {...actor,cnCultivationAttributes:{...actor.cnCultivationAttributes,loadout:{...actor.cnCultivationAttributes.loadout,resolvedEffects:[]}}}:actor)};
          const test=compileCnNativeLayerState({scenario:sourceScenario,binding,bound:child.source.type==='ConfigTBuffElementParams'
            ?{nativeBuffApplications:[event]}:{nativePropertyApplications:[event]}});
          if(test.unhandled.length)return null;
          displayName=test.journal.filter(event=>event.kind==='native-property-layer-injection').map(event=>event.effectName).join('、');
        }catch{return null;}
        effects.push({sourceKey:child.key,targetType:field.targetType.rawValue,kind:child.source.type==='ConfigTBuffElementParams'?'buff':'property',displayName});
      }
      triggers.push({sourceKey:ref.sourceKey,elementId:f.elementConfigId,conditionElementId:condition.conditionParam2,
        durationMs:f.duration,effects});
    }
    own.set(instruction.ordinal,{instruction,triggers,markers});
  }
  return own;
}

// Preloaded reference for the source common-only-cast graph. The graph casts
// slot 1 immediately; its Delay port is after Finished. Item actors never
// become editable player actions, and their output remains on the source cast.
export function compileCnSummonedItemCasts({scenario,binding,bulletEvents,ownEvents=[],objects,nativeBinding,behaviorRequests=[],playerControlState,playerSwitchExits,simpleCommonMarks,petCommands}) {
  const worldTimeScale=nativeBinding?.nativeLayerState?.updateClock?.worldTimeScale;
  // AliveEntity.UpdateSummonAgent passes cached TimeManager.localDeltaTime.
  // It is separate from Item player delta and subtracts a float32 remainder.
  const summonLifetime=(timeMs,totalMs,legacyEnd)=>{
    if(!worldTimeScale)return {destroyedAtMs:legacyEnd};
    const f=Math.fround,step=20,end=scenario.time.durationMs;
    let remaining=f(totalMs/1000),next=(Math.floor(timeMs/step)+1)*step,count=0;
    while(remaining>0){
      remaining=f(remaining-(next<=end?worldTimeScale.localDeltaAt(next):f(step/1000)));
      if(++count>1000000)throw new Error('召唤寿命超出当前参考时钟');
      if(remaining<=0)break;next+=step;
    }
    return {destroyedAtMs:next,summonLifetimeReference:{policy:'source-cached-local-delta-remaining-float32-reference',sourceDurationMs:totalMs,
      expiresAtMs:next<=end?next:null,postObservationPolicy:'unit-delta-continuation-reference'}};
  };
  const output={events:[],requests:[],listeners:[],markerApplications:[],nativeBuffApplications:[],nativeTimedFilterApplications:[],
    nativeHealingApplications:[],nativeTargetSpApplications:[],nativeTriggerApplications:[],nativeFriendlyItemRequests:[],nativeCoffinApplications:[],nativeEnemyApplications:[],handled:new Set()};
  if(!binding)return output;
  const petSources=new Map([...petCommands?.instances??[]].filter(([,instance])=>instance.source.summonSource)
    .map(([id,instance])=>[id,instance.source.summonSource]));
  const sources=[...(binding.sourcesByActorId?Object.values(binding.sourcesByActorId):binding.source?[binding.source]:[]),...petSources.values()];
  const build=scenario.build??'2160028',snapshotId=scenario.sourceSnapshot?.id;
  if(binding.policy!=='preloaded-common-item-cast-reference'||!isCnRuntimeBuild(build)||
      sources.some(source=>source?.build!==build||snapshotId&&source.sourceSnapshotId!==snapshotId))
    throw new Error('CN summoned item cast requires the current preloaded graph reference');
  const nodes=new Map(objects.map(o=>[o.key??`${o.source.assetPath}|${o.source.localId}`,o]));
  const ownNodes=new Map([...nodes,...sources.flatMap(source=>source.objects.map(object=>[object.key,object]))]);
  const sample=nativeBinding?.randomSource?.policy==='seeded-reference'?createCnElementReferenceRandom(nativeBinding.randomSource.seed):null;
  const counters=new Map(),clocks=new Map();
  const ordered=[...[...bulletEvents,...ownEvents].flatMap(event=>event.ownElements.map((ref,elementIndex)=>({event,ref,elementIndex}))),
    ...behaviorRequests.map(event=>({event,behavior:true,elementIndex:0,ref:{sourceKey:event.sourceKey,type:'ConfigSummonBehaviorData',elementId:event.instruction.fields.summonUnitId}}))]
    .sort((a,b)=>a.event.timeMs-b.event.timeMs||compareSourceSequencePaths(a.event.sourceSequencePath,b.event.sourceSequencePath)||a.elementIndex-b.elementIndex);
  for(const {event,ref,elementIndex,behavior=false}of ordered) {
    if(!behavior&&ref.type!=='ConfigTSummonElementParams')continue;
    const petSource=event.nativePetInstanceId!=null;
    const source=petSource?petSources.get(event.nativePetInstanceId):
      binding.sourcesByActorId?.[event.actorId]??(!binding.sourcesByActorId?binding.source:null);
    if(!source||petSource&&!behavior)continue;
    const element=nodes.get(ref.sourceKey),f=petSource?event.instruction.fields:element?.data.fields;
    const enemySource=source.enemySources?.[String(f?.summonUnitId)];
    if(behavior&&enemySource?.nativeEntityKind==='enemy'&&f.summonEntityType?.rawValue===0){
      const reference=binding.reference,ownerAction=scenario.actions.find(action=>action.id===event.actionId&&action.actorId===event.actorId);
      const fixedPlacement=f.useFindPoint===true&&reference?.npcCombatFrame?.policy==='stationary-assumed-arrival-facing-target-reference'&&
        Number.isFinite(reference.groundHeight)&&f.ground===false&&f.summonDelayTime===0;
      if(f.useFindPoint===true&&!fixedPlacement)continue;
      if(reference?.policy!=='stationary-owner-local-unit-scale-reference'||reference.sourceSnapshotId!==scenario.sourceSnapshot?.id||
          reference.partyMoves!==false||reference.enemyAttacks!==false||!reference.targetPoint||!ownerAction||
          enemySource.sourceSnapshotId!==scenario.sourceSnapshot.id||enemySource.enemy.id!==f.summonUnitId||
          f.summonCount!==1||f.summonTotalMaxCount!==1||f.summonCountType?.rawValue!==0||f.summonInheritType?.rawValue!==0||
          f.summonInheritTargetType?.rawValue!==2||f.summonPointType?.rawValue!==0||f.summonPositionType?.rawValue!==2||
          f.useFindPoint!==false&&!fixedPlacement||f.dieWithOwner!==false||f.dieWithChangeHero!==false||f.followOwnerControl!==true||
          f.dieOutMaxCountSkill!==0||f.dieOutTimeSkill!==0||f.spawnVector3s?.length!==1||!Number.isSafeInteger(f.summonLifeTime)||f.summonLifeTime<=0)
        throw new Error('Enemy召唤需要实际创建配置、来源与明确参考世界');
      const authoredPoint=Object.fromEntries(['x','y','z'].map(axis=>{
        const value=f.spawnVector3s[0][axis];if(value?.fractionalBits!==16)throw new Error('Enemy出生位置缺少源Q16向量');
        return [axis,Number(BigInt(value._serializedValue))/65536];
      }));
      // Native FindPointOnCompleted uses SelfPoint when search fails. The fixed
      // arrival reference takes that source fallback within the declared plane.
      const position=fixedPlacement?{x:0,y:reference.groundHeight,z:0}:authoredPoint;
      let remaining=Math.fround(f.summonLifeTime/1000),ticks=0;
      while(remaining>0){remaining=Math.fround(remaining-Math.fround(.02));if(++ticks>100000)throw new Error('Enemy寿命超出当前参考');}
      const request={id:`${event.id}:enemy`,creationRequestId:event.id,instanceId:`${event.id}:enemy`,nativeEntityKind:'enemy',
        actorId:event.actorId,actionId:event.actionId,sourceSkillId:event.skillId,sourceSkillLevel:ownerAction.skillLevel,
        ownerLevel:scenario.actors.find(actor=>actor.id===event.actorId).level,ownerGrade:nativeBinding.gradeByActor[event.actorId],
        skillLevel:1,unitId:f.summonUnitId,source:enemySource,timeMs:event.timeMs,sourceKey:ref.sourceKey,
        sourceSequencePath:[...event.sourceSequencePath,elementIndex,1],sourceDurationMs:f.summonLifeTime,
        ...summonLifetime(event.timeMs,f.summonLifeTime,event.timeMs+ticks*20),destructionReason:'source-lifetime',followOwnerControl:true,
        sourceInheritTargetType:2,initialLockTargetId:event.actorId,initialPose:{position,geometryObserved:false,
          ...(fixedPlacement?{placementPolicy:'stationary-summon-self-point-reference',authoredIterationOffset:authoredPoint}:{})},
        inheritance:{kind:'source-attribute-data-unresolved',attributeData:f.attributeData,ownerActorId:event.actorId},
        sceneReference:reference,geometryObserved:false,resourceCallbackObserved:false,
        policy:'source-enemy-preloaded-no-incoming-reference',mechanicsComplete:false};
      const prior=output.nativeEnemyApplications.findLast(row=>row.actorId===event.actorId&&row.sourceSkillId===event.skillId&&row.destroyedAtMs>event.timeMs);
      if(prior){prior.destroyedAtMs=event.timeMs;prior.destructionReason='source-capacity';prior.destructionSourceSequencePath=[...event.sourceSequencePath,0];}
      output.nativeEnemyApplications.push(request);
      continue;
    }
    const item=source.items.find(item=>item.id===f?.summonUnitId);
    if(behavior&&item?.itemType===5&&source.nativeCoffin?.agent==='CoffinItem'){
      const action=scenario.actions.find(action=>action.id===event.actionId&&action.actorId===event.actorId&&action.skillId===event.skillId);
      if(!action||f.summonEntityType?.rawValue!==1||f.summonInheritType?.rawValue!==0||f.summonCountType?.rawValue!==1||
          f.summonCount!==1||f.summonTotalMaxCount!==1||!Number.isSafeInteger(f.summonLifeTime)||f.summonLifeTime<=0||
          f.dieWithChangeHero!==false||!Number.isSafeInteger(action.skillLevel)||action.skillLevel<1)
        throw new Error('CoffinItem needs its actual creation, lifetime and owner binding');
      const prior=output.nativeCoffinApplications.findLast(request=>request.actorId===event.actorId&&request.unitId===item.id&&request.destroyedAtMs>event.timeMs);
      const owner=scenario.actors.find(actor=>actor.id===event.actorId),ownerSkill=binding.ownerSkillCatalog?.skills.find(skill=>skill.skillId===event.skillId);
      const effectiveLevel=owner.nativeOwnedSkills?resolveCnOwnedSkillLevel({skillId:event.skillId,
        parentSkillId:ownerSkill?.levelResolution?.parentSkillId??0,owned:owner.nativeOwnedSkills}).level:action.skillLevel;
      let friendlyPlacementReference;
      if(source.nativeCoffin.friendlyCollisionSource&&binding.reference?.policy==='stationary-owner-local-unit-scale-reference'&&
          binding.reference.partyMoves===false&&f.useFindPoint===true&&f.ground===true&&f.summonPointType?.rawValue===0){
        const points=(f.spawnVector3s??[]).map(point=>Object.fromEntries(['x','y','z'].map(axis=>{
          const value=point[axis];if(value?.fractionalBits!==16)throw new Error('棺材查点候选缺少实际Q16位置');
          return [axis,Number(BigInt(value._serializedValue))/65536];})));
        // StartFindPoint begins at SelfPoint; its iteration callback first
        // uses authored points, then the native radius-2 ring. No NavMesh
        // success point is invented in this stationary, flat reference.
        friendlyPlacementReference={policy:'source-grounded-findpoint-candidate-envelope-reference',
          groundPolicy:'declared-flat-owner-plane-reference',groundY:0,sourceKey:event.sourceKey,geometryObserved:false,
          authoredPoints:points,fallback:{x:0,y:0,z:0},iterationRadius:2,
          min:{x:Math.min(-2,...points.map(p=>p.x)),y:0,z:Math.min(-2,...points.map(p=>p.z))},
          max:{x:Math.max(2,...points.map(p=>p.x)),y:0,z:Math.max(2,...points.map(p=>p.z))}};
      }
      if(prior){prior.destroyedAtMs=event.timeMs;prior.destructionReason='source-capacity';prior.destructionSourceSequencePath=[...event.sourceSequencePath,0];}
      output.nativeCoffinApplications.push({id:`${event.id}:coffin`,creationRequestId:event.id,instanceId:`${event.id}:coffin`,actorId:event.actorId,actionId:event.actionId,
        timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,1],sourceKey:event.sourceKey,unitId:item.id,item,source,
        sourceSkillId:event.skillId,skillLevel:effectiveLevel,grade:nativeBinding.gradeByActor[event.actorId],
        ...summonLifetime(event.timeMs,f.summonLifeTime,event.timeMs+f.summonLifeTime),destructionReason:'source-lifetime',
        timeoutSkillId:f.dieOutTimeSkill,capacitySkillId:f.dieOutMaxCountSkill,
        lifecycleElementSources:source.nativeCoffin.lifecycleElementSources,
        ...(friendlyPlacementReference?{friendlyPlacementReference}:{}),
        resourceReadyAtMs:event.timeMs,resourceCallbackObserved:false,geometryObserved:false,
        policy:'source-coffin-preloaded-no-incoming-reference'});
      // Program execution remains explicitly pending until these requests are
      // consumed by the shared runner; source discovery alone never handles it.
      continue;
    }
    if(!behavior&&item?.itemType===11&&source.nativeElf?.agent==='ElfItem'){
      const owner=scenario.actors.find(actor=>actor.id===event.actorId),system=String(owner?.source.character.skillSystem).split('|').map(Number);
      if(event.kind!=='native-first-passive-startup'||event.skillId!==system[4]||event.actionId!==null||source.graphSource?.path!==item.path||
          f.summonType?.rawValue!==1||f.summonInheritType?.rawValue!==0||f.summonPropertyType?.rawValue!==0||
          f.summonCountType?.rawValue!==2||f.summonCount!==1||f.summonTotalMaxCount!==1||f.summonInheritTargetType?.rawValue!==0||
          f.summonPointType!==0||f.summonPositionType?.rawValue!==0||f.useFindPoint!==false||f.isGetTargetList!==false||
          f.attributeData?.length!==1||f.attributeData[0].x!==0||f.attributeData[0].y!==1||f.attributeData[0].z!==1000||
          f.dieWithOwner!==true||f.dieWithChangeHero!==true||f.followOwnerControl!==true||f.isLasting!==false||
          !Number.isSafeInteger(f.summonLifeTime)||f.summonLifeTime<=0||f.dieWithChangeHeroSkill!==0||f.dieWithOwnerSkill!==0||
          f.dieOutMaxCountSkill!==0||f.dieOutTimeSkill!==0||f.formulaParams?.fields.function_1!==1||!sample)
        throw new Error('ElfItem requires its actual passive owner, summon profile and loaded source');
      const formula=nativeBinding.formulas.find(row=>row.id===f.formulaParams.fields.function_1);
      const condition=evaluateCnNativeFormula({program:formula,parameters:f.formulaParams.fields.formulaParamValues,
        resolveProperty(){throw new Error('ElfItem summon admission has an unresolved property');}});
      const admission=evaluateCnElementProbability({probability:condition.value,randomSample:sample()});
      if(!admission.admitted)throw new Error('ElfItem selected passive summon was not admitted');
      const prior=output.nativeCoffinApplications.findLast(request=>request.actorId===event.actorId&&request.unitId===item.id&&request.destroyedAtMs>event.timeMs);
      // SummonTempData clamps the new count instead of replacing the old Item.
      if(prior){output.handled.add(`${event.id}|${ref.sourceKey}`);continue;}
      const ownerSkill=binding.ownerSkillCatalog.skills.find(skill=>skill.skillId===event.skillId);
      const effectiveLevel=resolveCnOwnedSkillLevel({skillId:event.skillId,parentSkillId:ownerSkill?.levelResolution?.parentSkillId??0,
        owned:owner.nativeOwnedSkills}).level;
      const ownerSwitch=playerControlState?.requests?.find(request=>request.accepted&&request.sourceActorId===event.actorId&&request.timeMs>event.timeMs);
      const reference=binding.reference;
      const switchObserved=reference?.elfOwnerSwitchLifecycle?.policy==='user-observed-immediate-owner-switch-reference';
      if(reference?.policy!=='stationary-owner-local-unit-scale-reference'||reference.sourceSnapshotId!==scenario.sourceSnapshot.id||
          reference.partyMoves!==false||reference.enemyAttacks!==false||reference.groundHeight!==0||
          reference.targetPoint?.id!==scenario.enemy.id||reference.targetPoint.alive!==true||reference.targetPoint.selectable!==true||
          !source.nativeElf.followOffset||!Number.isFinite(source.nativeElf.followRotationSpeed))
        throw new Error('ElfItem运动需要当前静止队伍、目标点与原生跟随来源');
      const elfLifetime=summonLifetime(event.timeMs,f.summonLifeTime,event.timeMs+f.summonLifeTime);
      output.nativeCoffinApplications.push({id:`${event.id}:elf`,instanceId:`${event.id}:elf`,creationRequestId:event.id,
        actorId:event.actorId,actionId:null,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,elementIndex,1],
        sourceKey:ref.sourceKey,unitId:item.id,item,source,sourceSkillId:event.skillId,skillLevel:effectiveLevel,
        grade:nativeBinding.gradeByActor[event.actorId],nativeAgent:'ElfItem',condition,admission,
        origin:{kind:'source-first-passive-startup',skillId:event.skillId,receiptId:event.id},
        ...elfLifetime,destroyedAtMs:Math.min(elfLifetime.destroyedAtMs,ownerSwitch?.timeMs??Infinity),
        destructionReason:ownerSwitch?(switchObserved?'observed-owner-switch':'pending-owner-switch-lifecycle'):'source-lifetime',
        lifecyclePending:!!ownerSwitch&&!switchObserved,
        ...(ownerSwitch&&switchObserved?{lifecycleEvidence:reference.elfOwnerSwitchLifecycle.evidence,
          destructionSourceSequencePath:[Math.floor(ownerSwitch.timeMs/20),4,0]}:{}),
        motionReference:{policy:'source-elf-fixed-distance-standing-reference',sourceSnapshotId:scenario.sourceSnapshot.id,
          position:{x:0,y:0,z:0},forward:{x:0,y:0,z:1},followPoint:{...source.nativeElf.followOffset},
          followRotationSpeed:source.nativeElf.followRotationSpeed,targetId:scenario.enemy.id,targetPosition:{...reference.targetPoint.position},
          cameraRotationReference:'identity-unobserved-reference',geometryObserved:false,
          ground:{policy:'declared-flat-ground-no-obstacles-reference',height:0}},
        timeoutSkillId:0,capacitySkillId:0,resourceReadyAtMs:event.timeMs,resourceCallbackObserved:false,geometryObserved:false,
        policy:'source-elf-preloaded-no-incoming-reference'});
      continue;
    }
    const followed=item?.itemType===4&&source.nativeFollowed?.agent==='FollowedItem'&&source.graphSource?.path===item.path;
    if(!item||!followed&&(item.path!==commonCastGraph||!(petSource?[1,2]:[1]).includes(item.itemType)))continue;
    const petCreation=petSource?bindPetSummonBehavior({scenario,reference:binding.petReference,source,event,fields:f,petCommands}):null;
    if(behavior&&!petCreation){
      const attrs=f.attributeData?.map(row=>Object.fromEntries(['x','y','z'].map(key=>[key,Number(BigInt(row[key]._serializedValue)/65536n)])));
      if(f.summonEntityType?.rawValue!==1||f.summonInheritType?.rawValue!==0||f.summonCount!==1||f.useFindPoint!==false||
          ![0,1].includes(f.summonCountType?.rawValue)||!Number.isSafeInteger(f.summonLifeTime)||f.summonLifeTime<1||
          !Number.isSafeInteger(f.summonTotalMaxCount)||f.summonTotalMaxCount<1||f.dieWithOwner!==false||f.dieWithChangeHero!==false||
          f.dieWithOwnerSkill!==0||f.dieWithChangeHeroSkill!==0||f.dieOutTimeSkill!==0||attrs?.length!==1||attrs[0].x!==0||attrs[0].y!==1||attrs[0].z!==1000)continue;
    }else if(!behavior&&(f.summonType?.rawValue!==1||f.summonInheritType?.rawValue!==0||f.summonPropertyType?.rawValue!==0||
        f.summonCountType?.rawValue!==0||!Number.isSafeInteger(f.summonTotalMaxCount)||f.summonTotalMaxCount<1||
        f.attributeData?.length!==1||f.attributeData[0].x!==0||f.attributeData[0].y!==1||f.attributeData[0].z!==1000||
        f.summonCount!==1||f.useFindPoint!==false||f.isGetTargetList!==false||
        f.dieWithOwner!==false||f.dieWithChangeHero!==false||f.dieWithOwnerSkill!==0||f.dieWithChangeHeroSkill!==0||
        f.dieOutMaxCountSkill!==0||f.dieOutTimeSkill!==0||
        f.isLasting!==false||f.baseIntParams?.[0]!==1||f.formulaParams?.fields?.function_1!==1||
        f.formulaParams.fields.formulaParamValues[0]!==10000||!Number.isSafeInteger(f.summonLifeTime)||f.summonLifeTime<=0))
      throw new Error('CN item summon source needs its admission, lifetime or cancellation implementation');
    const slots=String(item.skillList).split('|').filter(Boolean).map(token=>token.split('#').map(Number));
    const firstSlot=slots.filter(pair=>pair[0]===1);
    if(firstSlot.length!==1)throw new Error('CN common item graph requires its actual slot 1');
    const skillId=firstSlot[0][1],programs=source.programs.filter(p=>p.controlId===skillId&&p.formIndex===0);
    const controls=source.controls.filter(c=>c.skillId===skillId),count=controls[0]?.players?.[0]?.frameCountDict?.filter(c=>c.key===0);
    if(petCreation){
      const logic=source.sourceTables?.skillsub_logic?.filter(row=>row.skillId===skillId)??[];
      if(logic.length!==1||logic[0].skillLogicType!==0||logic[0].spCost!==0||logic[0].targetType!==1||logic[0].coolDown!==0)
        throw new Error('奇波召唤物通用图需要当前槽 1 的免费主动技能来源');
    }
    if(programs.length!==1||controls.length!==1||count?.length!==1||!Number.isSafeInteger(count[0].frameCount)||count[0].frameCount<=1)
      throw new Error('CN item initial player and frame count missing');
    const program=programs[0];
    const translations=program.instructions.filter(instruction=>instruction.behaviorType==='ConfigTranslateBehaviorV2Data');
    const motionReference=translations.length&&behavior&&binding.reference?.policy==='stationary-owner-local-unit-scale-reference'&&
      binding.reference.sourceSnapshotId===scenario.sourceSnapshot?.id&&binding.reference.partyMoves===false&&binding.reference.enemyAttacks===false&&
      binding.reference.groundHeight===0&&binding.reference.targetPoint?.id===scenario.enemy.id&&
      binding.reference.targetPoint.alive===true&&binding.reference.targetPoint.selectable===true&&
      f.summonInheritTargetType?.rawValue===1&&f.summonPointType?.rawValue===0&&f.summonPositionType?.rawValue===0&&
      f.spawnVector3s?.length===1&&f.yOffset===0&&f.xAxisRotFreeze===false&&f.yAxisRotFreeze===false&&f.zAxisRotFreeze===false&&
      translations.every(supportsCnSummonedFollowTarget)?{
        policy:'source-follow-target-flat-ground-reference',geometryObserved:false,
        position:Object.fromEntries(['x','y','z'].map(axis=>[axis,Number(BigInt(f.spawnVector3s[0][axis]._serializedValue))/65536])),
        targetId:scenario.enemy.id,targetPosition:{...binding.reference.targetPoint.position},
        targetBinding:'source-inherited-lock-target-preserved-by-position-cast',
        ground:{policy:'declared-flat-ground-no-obstacles-reference',height:0}}:null;
    const targets=program.instructions.filter(instruction=>instruction.targetElements?.length);
    const friendly=followed||targets.length>0&&targets.every(instruction=>instruction.behaviorType==='ConfigInjectToTargetKeyFrameBehaviorData'&&instruction.fields.targetType?.rawValue===2);
    const ownerAction=scenario.actions.find(action=>action.id===event.actionId&&action.actorId===event.actorId&&action.skillId===event.skillId);
    if(!petCreation&&(!ownerAction||!Number.isSafeInteger(ownerAction.skillLevel)||ownerAction.skillLevel<1))
      throw new Error('CN item creation requires its original owner skill level');
    if(petCreation&&(friendly||!targets.length||targets.some(i=>i.behaviorType!=='ConfigInjectToTargetBehaviorV2Data'||
        i.fields.targetType?.rawValue!==1||i.fields.useSelfSource!==false||i.ownElements?.length||
        i.targetElements.some(ref=>ref.type!=='ConfigTDamageElementParams'))))continue;
    if(program.instructions.some(i=>!['ConfigEffectBehaviorData','ConfigAudioBehaviorData','ConfigInjectToTargetKeyFrameBehaviorData',...(followed||petCreation?['ConfigInjectToTargetBehaviorV2Data']:[]),...(behavior?['ConfigRotateBehaviorData']:[]),
        'ConfigInjectToOwnElementBehaviorData',...(motionReference?['ConfigTranslateBehaviorV2Data']:[])].includes(i.behaviorType)||i.fields.independentUse===true||
        i.targetElements?.some(ref=>!['ConfigTDamageElementParams','ConfigTBuffElementParams','ConfigTChangePropertyElementParams',...(friendly?['ConfigTImmuneElementParams','ConfigTSpElementParams']:[])].includes(ref.type)||
          ownNodes.get(ref.sourceKey)?.source.type!==ref.type||ownNodes.get(ref.sourceKey)?.data.fields.elementConfigId!==ref.elementId)))continue;
    const hasOwn=program.instructions.some(instruction=>instruction.ownElements?.length);
    const own=hasOwn&&!friendly?bindOwnSource({program,nodes:ownNodes,scenario,ownerAction,simpleCommonMarks,
      binding:{...nativeBinding,objects:[...ownNodes.values()]}}):new Map();
    if(!own)continue;
    if(petCreation&&[...own.values()].some(entry=>entry.triggers.length||entry.markers.length))continue;
    if(hasOwn&&!petCreation&&!friendly&&(binding.controlPolicy!=='single-controlled-hero-no-external-allies-reference'||scenario.actors?.length!==1||
        scenario.actors[0].id!==event.actorId)){
      const markerOnly=playerControlState?.actionPolicy==='source-team-controlled-actions-reference'&&[...own.values()].every(entry=>
        !entry.triggers.length&&entry.instruction.ownElements.every(ref=>{
          const node=ownNodes.get(ref.sourceKey);return entry.markers.includes(node)||
            node.source.type==='ConfigTFxElementParams'&&node.data.fields.fxElementType?.rawValue===0;
        }));
      const sourceParty=nativeBinding?.nativeLayerState?.sourcePlayer;
      const closedParty=playerControlState?.actionPolicy==='source-team-controlled-actions-reference'&&
        sourceParty?.policy==='source-team-controlled-player-no-incoming-reference'&&
        JSON.stringify(sourceParty.actorIds)===JSON.stringify(scenario.actors.map(actor=>actor.id))&&
        binding.reference?.policy==='stationary-owner-local-unit-scale-reference'&&binding.reference.partyMoves===false&&
        binding.reference.enemyAttacks===false&&binding.reference.sourceSnapshotId===scenario.sourceSnapshot?.id&&
        [...own.values()].every(entry=>entry.triggers.every(trigger=>trigger.effects.every(effect=>[0,3,15,23].includes(effect.targetType))));
      if(!markerOnly&&!closedParty)continue;
    }
    const owner=scenario.actors?.find(actor=>actor.id===event.actorId),ownerSkill=binding.ownerSkillCatalog?.skills.find(skill=>skill.skillId===event.skillId);
    const definition=owner?.nativeOwnedSkills;
    const effectiveOwnerLevel=petCreation?.skillLevel??(definition?resolveCnOwnedSkillLevel({skillId:event.skillId,
      parentSkillId:ownerSkill?.levelResolution?.parentSkillId??0,owned:definition}).level:ownerAction.skillLevel);
    const rank=output.requests.length,instanceId=`${event.id}:item:${elementIndex}:${ref.elementId}`;
    const born=event.timeMs;
    const request={id:instanceId,kind:'summoned-item-cast',instanceId,actorId:event.actorId,actionId:event.actionId,
      timeMs:born,sourceSequencePath:[...event.sourceSequencePath,elementIndex,1],sourceKey:ref.sourceKey,unitId:item.id,skillId,skillSlots:slots,
      skillLevel:effectiveOwnerLevel,sourceSkillId:event.skillId,
      ...summonLifetime(born,f.summonLifeTime,born+f.summonLifeTime),destructionReason:'source-lifetime',
      counterId:behavior&&f.summonCountType.rawValue!==0?f.summonUnitId:event.skillId,counterType:f.summonCountType.rawValue,
      capacity:f.summonTotalMaxCount,capacityDeathSkill:f.dieOutMaxCountSkill,
      clockPolicy:'birth-relative-20ms-expiry-before-skill-reference',hostPhaseObserved:false,
      policy:binding.policy,attributeSnapshotPolicy:'creation-untagged-owner-properties',instancePending:false,
      ...(petCreation??{})};
    request.expiresAtMs=request.destroyedAtMs;
    if(motionReference)request.motionReference=motionReference;
    const counterKey=`${request.origin?.nativePetInstanceId??event.actorId}|${request.counterType}|${request.counterId}`;
    const living=(counters.get(counterKey)??[]).filter(item=>item.destroyedAtMs>born);
    while(living.length>=f.summonTotalMaxCount){
      const oldest=living.shift();oldest.destroyedAtMs=born;oldest.destructionReason='source-capacity';
      if(oldest.capacityDeathSkill)oldest.capacityDeathSkillPending=oldest.capacityDeathSkill;
      oldest.destructionSourceSequencePath=[...request.sourceSequencePath];
    }
    living.push(request);counters.set(counterKey,living);
    const result=runSummonedSkill({scenario,source,program,frameCount:count[0].frameCount,request,rank,timeScaleClock:worldTimeScale});
    if(petCreation){
      const stopped=result.clocks[0].journal.find(tick=>tick.frameIndex===count[0].frameCount-1);
      if(stopped){
        request.graphDestroyAtMs=stopped.timeMs+source.graphDelayMs;
        if(request.graphDestroyAtMs<request.destroyedAtMs){
          request.destroyedAtMs=request.graphDestroyAtMs;
          request.destructionReason='source-graph-finished-delay';
        }
      }
    }
    if(motionReference){
      request.motionJournal=result.journal.filter(row=>row.kind?.startsWith('summoned-motion-'));
      request.finalPose=request.motionJournal.at(-1)?.pose??{position:{...motionReference.position},geometryObserved:false};
    }
    const gameplay=result.unhandled.filter(o=>!['ConfigEffectBehaviorData','ConfigAudioBehaviorData',...(behavior?['ConfigRotateBehaviorData']:[])].includes(o.instruction.behaviorType)&&!own.has(o.ordinal));
    if(gameplay.length)throw new Error('CN item cast contains unhandled gameplay');
    for(const [ordinal,entry] of own){
      const start=result.unhandled.find(op=>op.ordinal===ordinal&&op.phase==='start')??result.receipts.find(receipt=>receipt.ordinal===ordinal);
      if(!start||start.executionAllowed===false||start.ownInjectionAdmitted===false)continue;
      for(const [index,marker]of (entry.markers??[]).entries())output.markerApplications.push({id:`${instanceId}:marker:${ordinal}:${index}`,
        element:marker,summonedItemInstanceId:instanceId,actorId:event.actorId,actionId:event.actionId,nativeSkillId:skillId,timeMs:start.timeMs,
        ...(playerControlState?.actionPolicy==='source-team-controlled-actions-reference'?{
          targetEntityId:resolveCnPlayerControlAt(playerControlState,start.timeMs,start.sourceSequencePath).actorId}:{}),
        sourceSequencePath:[...start.sourceSequencePath,index],randomSample:0,propertyChildSamples:{},
        markerPolicy:'source-certain-controlling-hero-marker-reference'});
      const stop=entry.instruction.fields.removeElementOnEnd?result.unhandled.find(op=>op.ordinal===ordinal&&op.phase==='end'):null;
      for(const [index,trigger] of entry.triggers.entries()){
        const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:start.timeMs,totalMs:trigger.durationMs,clock:nativeBinding.nativeLayerState.updateClock});
        output.listeners.push({...trigger,id:`${instanceId}:listener:${ordinal}:${index}`,instanceId,actorId:event.actorId,actionId:event.actionId,
          timeMs:start.timeMs,sourceSequencePath:[...start.sourceSequencePath,index],
          endMs:Math.min(stop?.timeMs??Infinity,lifetime.reference?.expiresAtMs??Infinity,request.destroyedAtMs),
          endSourceSequencePath:stop?.timeMs<=(lifetime.reference?.expiresAtMs??Infinity)?stop.sourceSequencePath:
            [Math.floor((lifetime.reference?.expiresAtMs??request.destroyedAtMs)/20),4,rank]});
      }
    }
    if(friendly)lowerFriendlySummonProgram({scenario,binding,source,program,result,request,output,nodes:ownNodes,nativeBinding,playerControlState,playerSwitchExits,followed,sample});
    else output.events.push(...result.events.map(e=>({...e,independentInstanceId:instanceId,summonedItemInstanceId:instanceId})));
    clocks.set(instanceId,{...result.clocks[0],stopAfterFrame:count[0].frameCount-1});
    output.requests.push(request);output.handled.add(`${event.id}|${ref.sourceKey}`);
    if(behavior)output.handled.add(event.id);
  }
  const instances=new Map(output.requests.map(request=>[request.instanceId,request]));
  for(const listener of output.listeners){
    const request=instances.get(listener.instanceId);
    if(request.destroyedAtMs<=listener.endMs){listener.endMs=request.destroyedAtMs;
      listener.endSourceSequencePath=request.destructionSourceSequencePath??[Math.floor(request.destroyedAtMs/20),4];}
  }
  const beforeDestruction=event=>{
    const request=instances.get(event.summonedItemInstanceId);
    return event.timeMs<request.destroyedAtMs||event.timeMs===request.destroyedAtMs&&
      request.destructionSourceSequencePath&&compareSourceSequencePaths(event.sourceSequencePath,request.destructionSourceSequencePath)<0;
  };
  output.events=output.events.filter(beforeDestruction);
  output.markerApplications=output.markerApplications.filter(beforeDestruction);
  output.nativeBuffApplications=output.nativeBuffApplications.filter(beforeDestruction);
  output.nativeTimedFilterApplications=output.nativeTimedFilterApplications.filter(beforeDestruction);
  output.nativeHealingApplications=output.nativeHealingApplications.filter(beforeDestruction);
  output.nativeTargetSpApplications=output.nativeTargetSpApplications.filter(beforeDestruction);
  for(const application of output.nativeTriggerApplications)application.scopeEndMs=instances.get(application.summonedItemInstanceId).destroyedAtMs;
  for(const request of output.requests){
    if(request.motionReference){
      request.motionJournal=request.motionJournal.filter(row=>beforeDestruction({...row,summonedItemInstanceId:request.instanceId}));
      request.finalPose=request.motionJournal.at(-1)?.pose??{position:{...request.motionReference.position},geometryObserved:false};
    }
    const clock=clocks.get(request.instanceId),observed=clock.journal.filter(tick=>tick.timeMs<request.destroyedAtMs);
    request.finalFrame=observed.at(-1)?.frameIndex??0;
    request.playerStopped=request.finalFrame===clock.stopAfterFrame;
    request.playerStoppedAtMs=request.playerStopped?observed.at(-1).timeMs:null;
    request.observationIncomplete=!!request.capacityDeathSkillPending||!request.playerStopped&&scenario.time.durationMs<request.destroyedAtMs;
  }
  return output;
}
