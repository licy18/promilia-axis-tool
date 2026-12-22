import {evaluateCnNativeFormula} from './cnNativeFormula';
import {compileCnEntryBuffEffects} from './cnEntryBuffEffects';
import {CN_LIVE_ACTOR_BATTLE_CLEAR_POLICY,CN_PET_BATTLE_CLEAR_POLICY,compileCnNativeActorPropertyInjection,supportsCnNativeActorPropertySource} from './cnActorPropertyEffects';
import {resolveActiveEffectsAt} from '../runtime/effectRuntimeTimeline';
import {qFromFloat,qFromInt,qDiv} from './verifiedCombatFormulaRuntime';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {evaluateCnElementProbability} from './cnElementProbability';
import {supportsCnOwnSpSource,supportsCnOwnCooldownSource,bindCnOwnSpLevelParameters,resolveCnOwnSpSharingActors,resolveCnPetElementLevelParameters} from './cnSpRecovery';
import {resolveCnCommonStackSource} from '../../domain/cnCommonMarks';
import {supportsCnOwnCommonMarkCheck,supportsCnTargetCommonMarkCheck,supportsCnSourceCommonConsumption,supportsCnPetBulletCommonMarkPack} from './cnMarkEventCompiler';
import {createCnAccumulatedConsumeProfile} from './cnAccumulatedConsume';
import {resolveCnNativeAreaSource} from './cnNativeAreaElement';
import {isImmutableRuntimeDefinition} from '../../domain/immutableRuntimeData';
import {resolveCnLocalHeroRecipients} from './cnPlayerSwitchState';
import {supportsCnCoverValueShield} from './cnActorHpReactions';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../compiler/cnSourceSnapshot';
import {resolveCnPetOutput,pickCnPetOutputIdentity} from './cnPetCommandRuntime';
import {acceptsCnBulletElementRecipient} from './cnBulletReferenceBinding';

const actionLayerSourceIndexes=new WeakMap();
const formulaIndexCache=new WeakMap();
const programIndexCache=new WeakMap();
const skillDefinitionIndexCache=new WeakMap();
const mergedSourceObjectTrie=new WeakMap();
const mergedSourceObjectLeaf=new WeakMap();
const mergedImmutableObjectArrays=new WeakSet();

export function isCnIndexedSourceObjects(objects){
  return isImmutableRuntimeDefinition(objects)||mergedImmutableObjectArrays.has(objects);
}

export function getCnFormulaIndex(formulas){
  if(!Array.isArray(formulas))return new Map();
  if(isImmutableRuntimeDefinition(formulas)){
    let cached=formulaIndexCache.get(formulas);
    if(cached)return cached;
    cached=buildFormulaIndex(formulas);
    formulaIndexCache.set(formulas,cached);
    return cached;
  }
  return buildFormulaIndex(formulas);
}

function buildFormulaIndex(formulas){
  const map=new Map();
  for(let i=0;i<formulas.length;i++){
    const f=formulas[i];
    let list=map.get(f.id);
    if(!list){list=[];map.set(f.id,list);}
    list.push(f);
  }
  return map;
}

function getProgramIndex(programs){
  if(!Array.isArray(programs))return new Map();
  if(isImmutableRuntimeDefinition(programs)){
    let cached=programIndexCache.get(programs);
    if(cached)return cached;
    cached=buildProgramIndex(programs);
    programIndexCache.set(programs,cached);
    return cached;
  }
  return buildProgramIndex(programs);
}

function buildProgramIndex(programs){
  const map=new Map();
  for(let i=0;i<programs.length;i++){
    const program=programs[i];
    const key=`${program.controlId}|${program.formIndex}`;
    let entry=map.get(key);
    if(!entry){
      const byOrdinal=new Map();
      entry={programs:[],byOrdinal};
      map.set(key,entry);
    }
    entry.programs.push(program);
    if(entry.programs.length===1){
      for(let j=0;j<program.instructions.length;j++){
        const inst=program.instructions[j];
        let list=entry.byOrdinal.get(inst.ordinal);
        if(!list){list=[];entry.byOrdinal.set(inst.ordinal,list);}
        list.push(inst);
      }
    }else{
      entry.byOrdinal=null;
    }
  }
  return map;
}

function getSkillDefinitionIndex(definitions){
  if(!Array.isArray(definitions))return null;
  if(isImmutableRuntimeDefinition(definitions)){
    let cached=skillDefinitionIndexCache.get(definitions);
    if(cached)return cached;
    cached=buildSkillDefinitionIndex(definitions);
    skillDefinitionIndexCache.set(definitions,cached);
    return cached;
  }
  return buildSkillDefinitionIndex(definitions);
}

function buildSkillDefinitionIndex(definitions){
  const map=new Map();
  for(let i=0;i<definitions.length;i++){
    const row=definitions[i];
    let list=map.get(row.id);
    if(!list){list=[];map.set(row.id,list);}
    list.push(row);
  }
  return map;
}

export function getCnActionLayerSourceNodes(objects){
  if(!Array.isArray(objects))return new Map();
  const immutable=isCnIndexedSourceObjects(objects);
  let nodes=immutable?actionLayerSourceIndexes.get(objects):null;
  if(!nodes){
    nodes=new Map();
    for(const object of objects){
      const key=`${object.source?.assetPath}|${object.source?.localId}`;
      if(nodes.has(key))throw new Error('CN duplicate action effect source');
      nodes.set(key,object);
    }
    if(immutable)actionLayerSourceIndexes.set(objects,nodes);
  }
  return nodes;
}

export function mergeCnImmutableSourceObjects(baseObjects,extraObjects){
  if(!extraObjects?.length)return baseObjects;
  if(isCnIndexedSourceObjects(baseObjects)){
    let allImmutable=true;
    for(let i=0;i<extraObjects.length;i++){
      const o=extraObjects[i];
      if(!o||typeof o!=='object'||!isImmutableRuntimeDefinition(o)){allImmutable=false;break;}
    }
    if(allImmutable){
      let node=mergedSourceObjectTrie.get(baseObjects);
      if(!node){node=new WeakMap();mergedSourceObjectTrie.set(baseObjects,node);}
      for(let i=0;i<extraObjects.length;i++){
        const o=extraObjects[i];
        let next=node.get(o);
        if(!next){next=new WeakMap();node.set(o,next);}
        node=next;
      }
      let cached=mergedSourceObjectLeaf.get(node);
      if(cached)return cached;
      const map=new Map(getCnActionLayerSourceNodes(baseObjects));
      for(let i=0;i<extraObjects.length;i++){
        const o=extraObjects[i];
        map.set(`${o.source.assetPath}|${o.source.localId}`,o);
      }
      cached=Object.freeze([...map.values()]);
      mergedImmutableObjectArrays.add(cached);
      actionLayerSourceIndexes.set(cached,map);
      mergedSourceObjectLeaf.set(node,cached);
      return cached;
    }
    const map=new Map(getCnActionLayerSourceNodes(baseObjects));
    for(let i=0;i<extraObjects.length;i++){
      const o=extraObjects[i];
      map.set(`${o.source.assetPath}|${o.source.localId}`,o);
    }
    const merged=Object.freeze([...map.values()]);
    mergedImmutableObjectArrays.add(merged);
    actionLayerSourceIndexes.set(merged,map);
    return merged;
  }
  const map=new Map();
  for(let i=0;i<baseObjects.length;i++){
    const o=baseObjects[i];
    map.set(`${o.source.assetPath}|${o.source.localId}`,o);
  }
  for(let i=0;i<extraObjects.length;i++){
    const o=extraObjects[i];
    map.set(`${o.source.assetPath}|${o.source.localId}`,o);
  }
  return [...map.values()];
}

export function supportsCnOwnHealingSource({element,formulas,formulaIndex,immediateSnapshot=false,recipientMaxHpReference=false,sourcePermanentMaxHpReference=false,
  coincidentSourceAttacker=false,petSourceGrade}){
  const f=element?.data?.fields,p=f?.formulaParams?.fields;
  if(element?.source.type!=='ConfigTDamageElementParams'||f.damageType?.rawValue!==5||f.isLasting!==false||
      !(f.snapshot===false||immediateSnapshot&&f.snapshot===true)||f.minimunHpValue!==0||
      !(f.damageSourceType?.rawValue===0||coincidentSourceAttacker&&f.damageSourceType?.rawValue===2)||
      !p||!Array.isArray(p.formulaParamValues)||!Array.isArray(f.types)||recipientMaxHpReference&&
      (p.function_2!==108||f.recoverSP!==0||f.executeTargetType?.rawValue!==0||
        f.clearType?.rawValue!==0||f.inheritType?.rawValue!==0))return false;
  const hasSourceGrade=Number.isInteger(petSourceGrade)&&petSourceGrade>=0&&petSourceGrade<=6;
  const idx=formulaIndex??getCnFormulaIndex(formulas);
  return [p.function_1,p.function_2].every((id,index)=>{
    const matches=idx.get(id)??[];
    return matches.length===1&&matches[0].formula.every(item=>item.elementType!==1||item.prefix===1&&item.isFilter===0&&
      (index===0?[1,3].includes(item.targetType)&&item.typeInt===-19&&item.customInt===0:
        recipientMaxHpReference?item.targetType===2&&item.typeInt===5&&item.customInt===0:
        sourcePermanentMaxHpReference?item.targetType===3&&item.typeInt===5&&item.customInt===4:
        item.customInt===0&&(item.targetType===1&&[1,5].includes(item.typeInt)||hasSourceGrade&&item.targetType===3&&item.typeInt===-19)));
  });
}

export function supportsCnSourceCameraShake(element){
  const f=element?.data?.fields;
  return element?.source.type==='ConfigTFxElementParams'&&f.fxElementType?.rawValue===0&&
    f.executeTargetType?.rawValue===0&&f.mutuallyExclusiveId===0&&!f.cancelWithTags?.length;
}

export function supportsCnOwnedImmunity(element,{target=false}={}){
  const f=element?.data.fields,p=f?.formulaParams?.fields;
  const selector=f?.elementImmuneType?.rawValue;
  const specific=selector===1&&Array.isArray(f.elementDataList)&&(target||f.elementDataList.length>0)&&
    f.elementDataList.every(ref=>!ref.null);
  const typed=selector===4&&f.immuneLayerType?.rawValue===1&&!f.elementDataList?.length&&
    f.immuneElementTypes?.length>0&&f.immuneElementTypes.every(type=>Number.isSafeInteger(type)&&type>0);
  return element?.source.type==='ConfigTImmuneElementParams'&&(specific||typed)&&
    f.immuneType?.rawValue===2&&[0,1].includes(f.immuneLayerType?.rawValue)&&f.immuneCampType?.rawValue===0&&
    f.executeTargetType?.rawValue===0&&f.clearType?.rawValue===0&&f.inheritType?.rawValue===0&&f.snapshot===false&&
    (f.combineType?.rawValue===3||target&&f.combineType?.rawValue===1&&Number.isSafeInteger(f.combineNumber))&&!f.cancelWithTags?.length&&
    Number.isSafeInteger(f.destroySelf)&&(f.destroySelf===-1||f.destroySelf>0)&&
    p?.function_1===1&&p.formulaParamValues?.[6]===10000;
}

export function supportsCnSpecificImmunity(element,scope){
  return element?.data.fields.elementImmuneType?.rawValue===1&&supportsCnOwnedImmunity(element,scope);
}

export function supportsCnNativeTrackGroupSource(element){
  const f=element?.data?.fields;
  return element?.source.type==='ConfigTTrackGroupSelectElementParams'&&f.elementType?.rawValue===31&&
    f.executeTargetType?.rawValue===0&&[3,4].includes(f.combineType?.rawValue)&&
    (f.combineType.rawValue!==4||Number.isSafeInteger(f.combineNumber)&&f.combineNumber>0)&&
    Number.isSafeInteger(f.time)&&f.time>=-1&&Number.isInteger(f.priority)&&
    Number.isInteger(f.whitelistTrackGroups)&&f.whitelistTrackGroups>=-2147483648&&f.whitelistTrackGroups<=2147483647&&
    Array.isArray(f.skillSubSkillPairs)&&f.skillSubSkillPairs.every(pair=>Number.isSafeInteger(pair.fields?.skillId)&&pair.fields.skillId>0&&
      Number.isInteger(pair.fields.subSkillIndex)&&pair.fields.subSkillIndex>=-1)&&
    !f.cancelWithTags?.length&&f.mutuallyExclusiveId===0&&!!f.formulaParams?.fields;
}

// Parse 5a3e8d5..5a3e954 copies destroySelf to the native removal count.
// Formula 2 is the lifetime (5a3ddb6..5a3de6b), never that count.
export function supportsCnSingleLayerDispel(element,targets) {
  const f=element?.data.fields,p=f?.formulaParams?.fields;
  return element?.source.type==='ConfigTImmuneElementParams'&&f.immuneType?.rawValue===1&&f.elementImmuneType?.rawValue===1&&
    f.immuneLayerType?.rawValue===0&&f.immuneCampType?.rawValue===0&&f.executeTargetType?.rawValue===0&&
    Number.isSafeInteger(f.destroySelf)&&(f.destroySelf===-1||f.destroySelf>0)&&
    p?.function_1===1&&p.formulaParamValues[6]===10000&&!f.tags?.length&&!f.immuneCustomInt?.length&&!f.immuneElementTypes?.length&&
    targets.length>0&&targets.every(target=>{
      const field=target.data.fields;
      return target.source.type==='ConfigTBuffElementParams'&&field.combineType?.rawValue===4&&(field.time===-1||field.time>0)&&field.frequency===0&&
        Number.isSafeInteger(field.combineNumber)&&field.combineNumber>0&&
        ['notDelElementDataList','conditionElements','elementEffectsList','cancelWithTags'].every(key=>!field[key]?.length);
    });
}

// Native Cover and Block targets have one layer. SingleLayer removes that one
// layer from each match; no partial state or target-order budget is needed.
export function supportsCnSingleCoverDispel(element,targets) {
  const f=element?.data.fields;
  return element?.source.type==='ConfigTImmuneElementParams'&&f.immuneLayerType?.rawValue===0&&
    Number.isSafeInteger(f.destroySelf)&&(f.destroySelf===-1||f.destroySelf>0)&&targets.length>0&&
    targets.every(target=>(target.source.type==='ConfigTSwitchSkillIndexElementParams'||target.source.type==='ConfigTBuffElementParams'||supportsCnNativeActorPropertySource(target))&&
      [3,5].includes(target.data.fields.combineType?.rawValue));
}

// SpecificElement + DispelExist + AllLayer (5a3cf40 / 5a3d6ff).
// These are admitted execution events; this handler does not grant new immunity.
import {CN_PUBLIC_BETA_BUILD,CN_LIVE_35102511_SOURCE_ID,isCnLive35102511Build,isCnRuntimeBuild} from '../compiler/cnSourceSnapshot';

export function compileCnCounterDispels({scenario,events=[],actionExecutionPlan,allowCoverBuffs=false,allowCoverProperties=false,allowCoverTriggers=false,allowPassiveSources=false}) {
  const commands=[],journal=[],unhandled=[],skillIndexResets=[],triggerRemovals=[],seen=new Set();
  for(const event of events) {
    const source=event.element?.source,f=event.element?.data?.fields;
    const receiver=event.targetEntityId??event.actorId;
    const singleCover=supportsCnSingleCoverDispel(event.element,event.targets??[]);
    if(event.build!==(scenario.build??'2160028')||!event.id||seen.has(event.id)||typeof event.admitted!=='boolean'||
        !scenario.actions.some(a=>a.id===event.actionId&&a.actorId===event.actorId)&&!(allowPassiveSources&&event.actionId===null&&
          typeof event.passiveSourceId==='string'&&/^(grade-initial:|passive:)/.test(event.passiveSourceId)&&scenario.actors.some(actor=>actor.id===event.actorId))||receiver!==event.actorId&&!scenario.actors?.some(actor=>actor.id===receiver)||
        !Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
        !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||
        !event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
        source?.type!=='ConfigTImmuneElementParams'||f.elementImmuneType?.rawValue!==1||f.immuneType?.rawValue!==1||
        (f.immuneLayerType?.rawValue!==1&&!singleCover)||f.immuneCampType?.rawValue!==0||!singleCover&&![-1,1].includes(f.destroySelf)||
        !Array.isArray(f.elementDataList))
      throw new Error('CN counter dispel requires admitted specific-element all-layer source');
    seen.add(event.id);
    if(!event.admitted||actionExecutionPlan?.actions?.some(a=>(a.actionId??a.id)===event.actionId&&a.execute===false)) {
      journal.push({id:event.id,applied:false});continue;
    }
    const elementIds=[];
    for(const [index,ref] of f.elementDataList.entries()) {
      if(ref.null) continue;
      const targets=event.targets?.filter(o=>o.source.assetPath===ref.assetPath&&o.source.localId===ref.localId)??[];
      if(targets.length!==1) throw new Error('CN dispel target missing or ambiguous');
      const target=targets[0],fields=target.data.fields,sourceKey=`${ref.assetPath}|${ref.localId}`;
      if(target.source.type==='ConfigTSwitchSkillIndexElementParams') {
        elementIds.push(fields.elementConfigId);
        skillIndexResets.push({id:`${event.id}:${index}:skill-reset`,build:event.build,actorId:event.actorId,sourceActorId:event.actorId,actionId:event.actionId,
          ...(event.targetEntityId!=null?{targetEntityId:receiver,receiverPolicy:event.receiverPolicy}:{}),
          timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,index],operation:'remove-source',element:target});continue;
      }
      // Current ImmuneElement.AllLayer removes the designated instance,
      // including its Overlying count; it is not limited to Cover/Block.
      const property=allowCoverProperties&&supportsCnNativeActorPropertySource(target)&&
        ([3,5].includes(fields.combineType?.rawValue)||fields.combineType?.rawValue===4&&f.immuneLayerType?.rawValue===1);
      const trigger=allowCoverTriggers&&f.immuneLayerType?.rawValue===1&&target.source.type==='ConfigTTriggerElementParams'&&fields.combineType?.rawValue===3;
      if(!property&&!trigger&&(target.source.type!=='ConfigTBuffElementParams'||!(fields.combineType?.rawValue===4||allowCoverBuffs&&fields.combineType?.rawValue===3))) {
        unhandled.push({eventId:event.id,index,sourceKey,type:target.source.type});continue;
      }
      const sequence=[...event.sourceSequencePath,index];
      elementIds.push(fields.elementConfigId);
      if(trigger)triggerRemovals.push({actorId:receiver,sourceKey,elementId:fields.elementConfigId,timeMs:event.timeMs,sourceSequencePath:sequence});
      commands.push({id:`${event.id}:${index}`,effectId:`cn-native-counter:${sourceKey}`,operation:'remove',
        stackMode:'replace',
        timeMs:event.timeMs,targetKind:'actor',targetId:receiver,sourceActorId:event.actorId,sourceActionId:event.actionId,
        sourceSequencePath:sequence,sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
        sourceIdentity:{asset:source.assetPath,localId:source.localId,targetAsset:ref.assetPath,targetLocalId:ref.localId,
          sourceSequencePath:sequence,sameFrameVisibility:'strict-source-sequence'}});
    }
    journal.push({id:event.id,applied:true,kind:'native-counter-dispel',actorId:event.actorId,actionId:event.actionId,
      targetEntityId:receiver,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,elementId:f.elementConfigId,elementIds,
      disposedAfterSweep:f.destroySelf===1,layerPolicy:singleCover?
      event.targets.every(target=>target.source.type==='ConfigTSwitchSkillIndexElementParams')?'single-cover-index':'single-cover-property':'all-layers'});
  }
  return {commands,journal,unhandled,skillIndexResets,...(triggerRemovals.length?{triggerRemovals}:{})};
}

// InjectToTargetBehaviorV2.InjectToTargets 16c2aea..16c2b6d. The max count
// controls a loop for EACH admitted own phase; it is not a lifetime counter.
// Initialize divides the authored integer milliseconds by float32(1000).
export function createCnV2OwnInjectionPhase({instruction,actorId,actionId,controlId,formIndex,lastInjectTimeSeconds,nativeSkillId}) {
  const fields=instruction?.fields;
  if(instruction?.behaviorType!=='ConfigInjectToTargetBehaviorV2Data'||instruction.opcode!=='inject-window'||
      !Number.isSafeInteger(fields?.toOwnInterval)||fields.toOwnInterval<0||!Number.isSafeInteger(fields.toOwnMaxCount)||fields.toOwnMaxCount<0||
      !Number.isFinite(lastInjectTimeSeconds)) throw new Error('CN V2 own phase requires interval source and initial clock');
  let last=Math.fround(lastInjectTimeSeconds),observedFrame=-1;
  const interval=Math.fround(Math.fround(fields.toOwnInterval)/1000);
  const seen=new Set();
  return ({id,frameIndex,timeMs,sourceSequencePath,fixedDeltaSeconds,reachedOwnPhase})=>{
    if(!id||seen.has(id)||!Number.isInteger(frameIndex)||frameIndex<observedFrame||
        frameIndex<instruction.startFrame||frameIndex>instruction.endFrame||
        !Number.isFinite(fixedDeltaSeconds)||Math.fround(fixedDeltaSeconds)<=0||
        !Number.isInteger(timeMs)||timeMs<0||typeof reachedOwnPhase!=='boolean'||
        !Array.isArray(sourceSequencePath)||!sourceSequencePath.length||
        !sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN V2 own phase requires a unique ordered execution position');
    seen.add(id);observedFrame=frameIndex;
    if(!reachedOwnPhase) return {receipts:[],lastInjectTimeSeconds:last};
    const now=Math.fround(Math.fround(frameIndex)*Math.fround(fixedDeltaSeconds));
    if(!Number.isFinite(now)) throw new Error('CN V2 own phase clock overflow');
    if(Math.fround(now-last)<interval&&last>=0) return {receipts:[],lastInjectTimeSeconds:last};
    last=now;
    return {lastInjectTimeSeconds:last,receipts:Array.from({length:fields.toOwnMaxCount},(_,index)=>({
      id:`${id}:own:${index}`,actorId,actionId,controlId,formIndex,ordinal:instruction.ordinal,frameIndex,
      timeMs,sourceSequencePath:[...sourceSequencePath,index],ownInjectionAdmitted:true,consumePackCanConsume:true,
      ...(nativeSkillId!=null?{nativeSkillId}:{})}))};
  };
}

// Overlap queries supply eligible targets in order. The native clock only
// advances targets visited before the frame's successful-admission cap.
export function createCnV2SingleTargetInjection(binding) {
  const {instruction}=binding,f=instruction?.fields;
  // InjectOnce (0) and ContinuousInject (2) both run overlap ->
  // InjectToTargets during Update (16c3c8c/16c5d54). Their pose selection is
  // different; this handler consumes an already admitted single target.
  // InjectDirectly (1) executes in Start and is a separate native path.
  // InjectToTargets applies the native target cap only when it is positive.
  const mode=f?.injectType?.rawValue;
  if(!([0,2].includes(mode)||mode===3&&binding.assumedTransformOverlap)||!Number.isSafeInteger(f.interval)||f.interval<0||
      !Number.isSafeInteger(f.maxTargetCount))
    throw new Error('CN V2 single-target step requires native collision injection source');
  const own=createCnV2OwnInjectionPhase(binding);
  const interval=Math.fround(Math.fround(f.interval)/1000);
  const elapsedByTarget=new Map();
  const singleTarget={id:'default'};
  return update=>{
    if(typeof update.targetEligible!=='boolean'||typeof update.reachedOwnPhase!=='boolean') throw new Error('CN V2 target eligibility and own-phase admission required');
    // InjectToTargets 16c2289..16c228c jumps to cleanup when localLockTargets
    // is empty. A target rejected only by the per-target interval still leaves
    // that list nonempty, so it must not suppress the own phase.
    const ownPhaseReached=update.reachedOwnPhase&&update.targetEligible;
    const ownResult=own({...update,reachedOwnPhase:ownPhaseReached});
    const admittedTargets=[];
    if(ownPhaseReached)for(const target of update.eligibleTargets??[singleTarget]){
      if(f.maxTargetCount>0&&admittedTargets.length>=f.maxTargetCount)break;
      const elapsed=elapsedByTarget.get(target.id);
      if(elapsed!==undefined&&elapsed<interval){
        elapsedByTarget.set(target.id,Math.fround(elapsed+Math.fround(update.fixedDeltaSeconds)));
        continue;
      }
      elapsedByTarget.set(target.id,elapsed===undefined?0:Math.fround(elapsed-interval));
      admittedTargets.push(target);
    }
    const targetAdmitted=admittedTargets.length>0;
    return {targetAdmitted,targetElapsedSeconds:elapsedByTarget.get(singleTarget.id)??null,ownPhaseReached,
      ...(update.eligibleTargets?{admittedTargets}:{}),
      ...(mode===3?{posePolicy:'fixed-target-assumed-overlap-at-bind-transform'}:{}),
      targetElements:targetAdmitted?structuredClone(instruction.targetElements):[],
      ownReceipts:ownResult.receipts.map(receipt=>({...receipt,consumePackTargetAdmitted:targetAdmitted})),lastOwnInjectTimeSeconds:ownResult.lastInjectTimeSeconds};
  };
}

// SkillCasterExecutor reads param1 for the owned skill and writes param3 to
// OnSkillStartTransmitArgs.subSkillIndex (1615e5b / 161574f / 161575d).
export function resolveCnTriggeredProgram({request,actor,catalog,ownedSkillControls}) {
  const f=request?.fields;
  if(request?.kind!=='cast-skill'||request.actorId!==actor?.id||!isCnRuntimeBuild(catalog?.build)||
      catalog.kind!=='cn-native-action-programs'||(catalog.ownerKeysByActorId?.[actor.id]??catalog.ownerKey)!==`hero:${actor.characterId}`||
      f?.effectType?.rawValue!==1||f.targetType?.rawValue!==0||f.considerInterrupt!==false||
      f.bParam1!==false||f.bParam2!==false||f.bParam3!==false||
      !Number.isInteger(f.param1)||f.param1<=0||!Number.isInteger(f.param3)||f.param3<0)
    throw new Error('CN triggered program requires a supported self cast and source owner');
  const controlId=ownedSkillControls?.[String(f.param1)];
  if(!Number.isSafeInteger(controlId)) throw new Error('CN triggered skill is not bound in owned skill state');
  const programs=catalog.programs.filter(p=>p.controlId===controlId&&p.formIndex===f.param3);
  if(programs.length!==1) throw new Error('CN triggered skill form missing or ambiguous');
  return {actorId:actor.id,skillId:f.param1,controlId,formIndex:f.param3,startMs:request.timeMs,
    sourceSequencePath:[...request.sourceSequencePath],triggerSource:request.source,
    program:structuredClone(programs[0]),executionPending:true};
}

// EventTriggerHandler matches TriggerParam1, then CanTriggerCondition checks
// cooldown and formula. Param2 is not an event selector or a timer delay here.
export function createCnCounterTrigger({element,actorId,startMs,endMs,lastTriggerTimeSeconds,evaluateCondition}) {
  const fields=element?.data?.fields;
  if(element?.source?.type!=='ConfigTTriggerElementParams'||fields.triggerType?.rawValue!==1||
      fields.triggerParam1!==10||fields.triggerFrequency!==-1||fields.triggerCounter!==-1||
      fields.triggerIntervalTimes!==1||fields.triggerConditionList?.length!==1||
      fields.triggerConditionList[0].fields.conditionParam1!==10000||
      !Number.isInteger(fields.triggerInv)||fields.triggerInv<0||!Number.isFinite(lastTriggerTimeSeconds)||
      !Number.isInteger(startMs)||!Number.isInteger(endMs)||startMs<0||endMs<startMs||typeof evaluateCondition!=='function')
    throw new Error('CN counter trigger requires supported source and bound listener lifecycle');
  let last=qFromFloat(lastTriggerTimeSeconds),observed=null;
  const cooldown=qDiv(qFromInt(fields.triggerInv),qFromInt(1000));
  return event=>{
    if(!Number.isFinite(event.battleTimeSeconds)||!Number.isInteger(event.timeMs)||
        !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||
        !event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN counter trigger requires ordered event clock');
    const now=qFromFloat(event.battleTimeSeconds);
    if(observed!==null&&now<observed) throw new Error('CN counter trigger clock regressed');
    observed=now;
    if(event.actorId!==actorId||event.eventType!==fields.triggerParam1||event.timeMs<startMs||event.timeMs>=endMs)
      return {triggered:false,reason:'listener-or-event'};
    if(now-last<cooldown) return {triggered:false,reason:'cooldown'};
    const condition=evaluateCondition({actorId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
      formulaId:fields.triggerConditionList[0].fields.conditionParam2,
      parameters:fields.formulaParams.fields.formulaParamValues});
    if(!condition.passed) return {triggered:false,reason:'condition',condition};
    // Preserve native source payload until the opcode executor binds CastSkill.
    const requests=fields.triggerEffectList.map((effect,index)=>{
      const f=effect.fields;
      if(![0,1].includes(f.effectType?.rawValue)||f.targetType?.rawValue!==0)
        throw new Error('CN counter trigger effect requires supported self injection/cast');
      return {kind:f.effectType.rawValue===0?'inject-element':'cast-skill',source:element.source,
        index,fields:structuredClone(f),actorId,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,index]};
    });
    last=now;
    return {triggered:true,condition,requests,lastTriggerTimeQ16:last.toString()};
  };
}

// Trigger condition 10000 evaluates a native formula against live counters.
// customInt < 0 is a zero-based index into formulaParamValues (e.g. -9 -> J).
export function evaluateCnCounterCondition({effectTimeline,timeMs,sourceSequencePath,actorId,program,parameters,objects}) {
  const effects=resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'actor',targetId:actorId,
    calculatorOnly:true,settlingSourceSequencePath:sourceSequencePath});
  const queries=[];
  const evaluation=evaluateCnNativeFormula({program,parameters,resolveProperty:item=>{
    if(item.typeInt!==-1||item.targetType!==1||item.prefix!==1||item.isFilter||
        !Number.isInteger(item.customInt)||item.customInt>=0)
      throw new Error('CN counter condition requires native self layer selector');
    const elementId=parameters[-item.customInt];
    if(!Number.isSafeInteger(elementId)||elementId<=0) throw new Error('CN counter condition element parameter missing');
    const candidates=objects.filter(o=>o.data?.fields?.elementConfigId===elementId);
    if(candidates.length!==1) throw new Error('CN counter condition source missing or ambiguous');
    const object=candidates[0];
    if(object.source?.type!=='ConfigTBuffElementParams'||object.data.fields.combineType?.rawValue!==4)
      throw new Error('CN counter condition requires bound Overlying Buff');
    const sourceKey=`${object.source.assetPath}|${object.source.localId}`;
    const count=effects.filter(e=>e.effectId===`cn-native-counter:${sourceKey}`).reduce((sum,e)=>sum+e.stacks,0);
    queries.push({elementId,sourceKey,count});return count;
  }});
  return {...evaluation,queries,passed:evaluation.value>0};
}

// Internal action executor receipts supply the admitted own-injection occurrence.
// Resolving references here removes hand-authored per-element resource events.
// Non-layer effects remain explicit work for the other opcode handlers.
export function createCnElementReferenceRandom(seed) {
  if(!Number.isSafeInteger(seed)||seed<1||seed>0xffffffff)throw new Error('CN reference random requires a nonzero uint32 seed');
  let state=seed;
  return (maxExclusive=10000)=>{state^=state<<13;state^=state>>>17;state^=state<<5;state>>>=0;return Math.floor(state/4294967296*maxExclusive);};
}

export function resolveCnPermanentSpecificFilter(element,nodes){
  const f=element?.data?.fields,p=f?.formulaParams?.fields;
  if(element?.source?.type!=='ConfigTImmuneElementParams'||![0,2].includes(f.immuneType?.rawValue)||
      f.elementImmuneType?.rawValue!==1||f.immuneLayerType?.rawValue!==1||f.immuneCampType?.rawValue!==0||
      f.destroySelf!==-1||f.combineType?.rawValue!==3||f.clearType?.rawValue!==0||f.executeTargetType?.rawValue!==0||
      f.snapshot!==false||!Array.isArray(f.elementDataList)||!f.elementDataList.length||
      p?.function_2!==5||p.formulaParamValues?.[0]!==-1)return null;
  const targets=f.elementDataList.filter(ref=>!ref.null).map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`));
  if(targets.length!==f.elementDataList.length||targets.some(target=>target?.source.type!=='ConfigTSwitchSkillIndexElementParams'||
      target.data.fields.autoGenerateTags!==false||!Array.isArray(target.data.fields.types)||
      !target.data.fields.types.every(Number.isSafeInteger)))return null;
  return {elementId:f.elementConfigId,immuneType:f.immuneType.rawValue,
    targetElementIds:targets.map(target=>target.data.fields.elementConfigId),
    policy:'source-preloaded-permanent-specific-filter-reference'};
}

// Form and track reads consume the same own receipts as final settlement.
// A registered listener is not an unknown element mutation in a prefix.
export function resolveCnActionLayerSkillStateBinding(contract) {
  return {
    counterTriggerListeners:contract.counterTriggers?.listenerSource==='action-own-receipts',
    buffSkillIndices:contract.automaticBuffSkillIndices===true,
  };
}

// Use the same admitted Own receipts for prefix state and final settlement.
export function resolveCnActionLayerBulletOwnBinding({contract,events,catalog}){
  const explicit=contract.automaticBulletOwnInjections;
  if(explicit)return {bulletOwnEvents:events,bulletOwnAdmissionById:explicit.admissionById,bulletCatalog:explicit.catalog??catalog};
  if(!contract.actionLayerBindings?.nativeLayerState)return {};
  const own=events.filter(event=>event.ownReceiverPolicy==='main-hero-owner');
  return own.length?{bulletOwnEvents:own,bulletCatalog:catalog,
    bulletOwnAdmissionById:Object.fromEntries(own.map(event=>[event.id,true]))}:{};
}

export function bindCnActionLayerInjections({scenario,binding}) {
  if(!binding) return {events:[],unhandled:[],dispels:[],skillIndexEvents:[]};
  const {catalog,objects,formulas,receipts,gradeByActor,randomSamples}=binding;
  const nativeFriendlyOverlaps=[];
  const nativeActorDamageApplications=[];
  const randomSource=binding.randomSource;
  if(randomSource&&(randomSource.policy!=='seeded-reference'||!Number.isSafeInteger(randomSource.seed)||randomSource.seed<1||randomSource.seed>0xffffffff||randomSamples!=null))
    throw new Error('CN seeded layer samples require a nonzero uint32 seed without manual samples');
  const sample=randomSource?createCnElementReferenceRandom(randomSource.seed):null;
  if(catalog?.kind!=='cn-native-action-programs'||catalog.build!==(scenario.build??'2160028')||
      !Array.isArray(objects)||!Array.isArray(formulas)||!Array.isArray(receipts))
    throw new Error('CN action layer binding requires current action program and source objects');
  const nodes=getCnActionLayerSourceNodes(objects);
  const formulaIndex=getCnFormulaIndex(formulas);
  const programIndex=getProgramIndex(catalog.programs);
  const skillDefIndex=getSkillDefinitionIndex(binding.ownSpRecovery?.skillDefinitions);
  const actorById=new Map(scenario.actors.map(actor=>[actor.id,actor]));
  const actionById=new Map(scenario.actions.map(action=>[action.id,action]));
  const events=[],unhandled=[],dispels=[],skillIndexEvents=[],commonMarkGains=[],windConsumeRequests=[],refundListenerApplications=[],lightConsumeRequests=[],lightMarkGains=[],lightAcquisitionConditions=[],actorPropertyEvents=[],buffSkillApplications=[],counterTriggerApplications=[],buffLifecycleCommands=[],sourceBuffAcquisitions=[],pendingBuffEffects=[],entryGradeConditions=[],nativeBuffApplications=[],nativePropertyApplications=[],nativeTriggerApplications=[],nativeAccumulatedApplications=[],nativeDispelApplications=[],seen=new Set();
  const nativeSkillIndexApplications=[];
  const nativeSpApplications=[],nativeHealingApplications=[],nativeShieldApplications=[],nativeCooldownApplications=[],nativeTrackGroupApplications=[],nativeInitialFilterApplications=[],nativeConsumePackApplications=[],nativeStackApplications=[],nativePlayerBuffApplications=[],nativePlayerTriggerApplications=[],nativeFxApplications=[],nativeAreaApplications=[],nativeTimedFilterApplications=[],nativeSpecialStackApplications=[],elementFilterJournal=[],permanentFilters=[],bulletInstructions=new Map();
  const bulletReceipts=(binding.bulletOwnEvents??[]).map(event=>{
    const bullets=binding.bulletCatalog?.bullets?.filter(b=>b.bulletId===event.bulletId);
    if(binding.bulletCatalog?.build!==catalog.build||binding.bulletCatalog.ownerKey!==catalog.ownerKey||bullets?.length!==1)
      throw new Error('CN bullet own binding requires current owner source catalog');
    const actions=bullets[0].branches.flatMap(b=>b.actions.map(a=>({branchIndex:b.index,action:a})));
    const selected=actions[event.actionIndex];
    if(!selected||selected.branchIndex!==event.branchIndex||selected.action.actionType!==1||
        !Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
        !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||!event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN bullet own event source action mismatch');
    const ownElements=selected.action.elements.map(e=>{
      if(e.status!=='unique'||e.sources?.length!==1)throw new Error('CN bullet own element source ambiguous');
      const s=e.sources[0];return {elementId:e.elementId,type:s.type,sourceKey:`${s.assetPath}|${s.localId}`,resolved:true};
    });
    if(JSON.stringify(ownElements)!==JSON.stringify(event.ownElements))throw new Error('CN bullet own event element order mismatch');
    bulletInstructions.set(event,{opcode:'bullet-inject-own',ownElements});
    return {...event,bulletEvent:event,ownInjectionAdmitted:binding.bulletOwnAdmissionById?.[event.id]};
  });
  for(const receipt of [...receipts,...bulletReceipts]) {
    const controlPhase=receipt.controlSourceSequencePath?{controlSourceSequencePath:receipt.controlSourceSequencePath}:{};
    if(!receipt.id||seen.has(receipt.id)||typeof receipt.ownInjectionAdmitted!=='boolean')
      throw new Error(`CN action receipt requires unique own-injection admission: ${JSON.stringify({id:receipt.id,duplicate:seen.has(receipt.id),admission:receipt.ownInjectionAdmitted})}`);
    seen.add(receipt.id);
    if(['native-pet-own-receipt','native-pet-friendly-bullet-receipt','native-pet-friendly-v2-receipt','native-pet-own-bullet-receipt'].includes(receipt.kind)){
      const friendlyBullet=receipt.kind==='native-pet-friendly-bullet-receipt';
      const friendlyDirect=receipt.kind==='native-pet-friendly-v2-receipt';
      const ownBullet=receipt.kind==='native-pet-own-bullet-receipt';
      const contact=friendlyBullet||friendlyDirect;
      const runtime=binding.nativePetCommands,pet=runtime?.instances.get(receipt.nativePetInstanceId),
        cast=runtime?.casts.get(receipt.nativePetCastId),receiver=contact?
          {entityIds:[receipt.targetId],sourceEntityId:pet?.id,attackerEntityId:pet?.id}:ownBullet?
            {entityIds:[pet?.id],sourceEntityId:pet?.id,attackerEntityId:pet?.id}:receipt.injectionReceiver;
      const instruction=cast?.control.program.instructions.find(row=>row.ordinal===receipt.ordinal);
      const validContactTarget=receipt.targetKind==='pet'?runtime?.instances.has(receipt.targetId):
        receipt.targetKind==='hero'&&scenario.actors.some(actor=>actor.id===receipt.targetId);
      let refs=instruction?.ownElements;
      if(friendlyBullet||ownBullet){
        const execution=resolveCnPetOutput(receipt,runtime),birth=cast?.projectileBirths.get(receipt.nativePetBulletInstanceId);
        const bullet=pet?.bulletGraph?.bullets.find(row=>row.bulletId===receipt.bulletId);
        const action=bullet?.branches.flatMap(branch=>branch.actions.map(action=>({branchIndex:branch.index,action})))[receipt.actionIndex];
        if(!execution||birth?.bulletId!==receipt.bulletId||!receipt.ownInjectionAdmitted||action?.branchIndex!==receipt.branchIndex||
           action?.action.actionType!==(ownBullet?1:0)||!ownBullet&&!validContactTarget)
          throw new Error('奇波弹体元素缺少实际发射、接收者或子弹行为来源');
        refs=ownBullet?receipt.ownElements:receipt.targetElements;
        if(!Array.isArray(refs)||refs.length!==action.action.elements.length||refs.some((ref,index)=>{
          const source=action.action.elements[index],object=source.sources?.[0];
          return source.status!=='unique'||source.sources.length!==1||ref.elementId!==source.elementId||ref.type!==object.type||
            ref.sourceKey!==`${object.assetPath}|${object.localId}`;
        }))throw new Error('奇波弹体元素与实际行为不符');
      }else if(friendlyDirect){
        if(!resolveCnPetOutput(receipt,runtime)||!validContactTarget||!receipt.ownInjectionAdmitted||
            receipt.injectionReceiver?.policy!=='source-pet-v2-contact-reference'||receipt.controlId!==cast.controlId||
            receipt.formIndex!==cast.control.program.formIndex||instruction?.opcode!=='inject-window'||
            instruction.behaviorType!=='ConfigInjectToTargetBehaviorV2Data'||instruction.fields.targetType?.rawValue!==2||
            instruction.sourceKey!==receipt.sourceKey||receipt.frameIndex<instruction.startFrame||receipt.frameIndex>instruction.endFrame)
          throw new Error('友方技能元素缺少实际奇波施法、接触者或范围指令');
        refs=instruction.targetElements;
      }else if(!pet||!cast||cast.instanceId!==pet.id||receipt.actorId!==pet.ownerActorId||receipt.actionId!==null||
          receipt.skillId!==cast.skillId||receipt.controlId!==cast.controlId||!receipt.id.startsWith(`${cast.id}:`)||
          instruction?.opcode!=='inject-own'||receiver?.kind!=='pet-direct-own'||receiver.sourceEntityId!==pet.id||receiver.attackerEntityId!==pet.id||
          receiver.targetType!==instruction.fields.directInjectTargetType?.rawValue||!Array.isArray(receiver.entityIds))
        throw new Error('奇波自身元素回执缺少可核对的原生施法来源');
      const window=receipt.nativeBehaviorWindow;
      if(!contact&&!ownBullet&&(instruction.fields.removeElementOnEnd!==Boolean(window)||window&&(window.sourceKey!==instruction.sourceKey||
        window.endMs<receipt.timeMs||window.endMs===receipt.timeMs&&compareSourceSequencePaths(window.endSourceSequencePath,receipt.sourceSequencePath)<=0)))
        throw new Error('奇波临时自身元素需要实际结束回执');
      if(!receipt.ownInjectionAdmitted)continue;
      const ownedLevelParameters=resolveCnPetElementLevelParameters({instance:pet,cast});
      for(const [index,ref] of refs.entries()){
        const element=nodes.get(ref.sourceKey),fields=element?.data.fields;
        if(!ref.resolved||element?.source.type!==ref.type||fields?.elementConfigId!==ref.elementId)
          throw new Error('奇波自身元素缺少原生引用');
        if(friendlyBullet&&receipt.nativePetMixedContact&&!acceptsCnBulletElementRecipient(element,receipt.targetKind)){
          elementFilterJournal.push({kind:'bullet-element-recipient-filter',eventId:receipt.id,elementId:ref.elementId,
            nativePetCastId:cast.id,bulletInstanceId:receipt.bulletInstanceId,actorId:receipt.actorId,timeMs:receipt.timeMs,
            sourceSequencePath:[...receipt.sourceSequencePath,index],targetEntityId:receipt.targetId,targetKind:receipt.targetKind});
          continue;
        }
        if(runtime.handledOwnSources.has(`${receipt.id}|${ref.sourceKey}`))continue;
        if(!ownBullet&&['ConfigTFxElementParams','ConfigTFreezeFrameElementParams'].includes(ref.type))continue;
        for(const [targetIndex,targetEntityId] of receiver.entityIds.entries()){
          const isPet=runtime.instances.has(targetEntityId);
          if(!isPet&&!scenario.actors.some(actor=>actor.id===targetEntityId))throw new Error('奇波自身元素缺少有效接收者');
          const event={...controlPhase,id:`${receipt.id}:element:${index}:${targetIndex}`,receiptId:receipt.id,sourceKey:ref.sourceKey,index,
            actorId:receipt.actorId,actionId:null,nativeSkillId:cast.controlId,ownedLevelParameters,
            nativePetInstanceId:pet.id,nativePetCastId:cast.id,
            ...(cast.command?.id?{nativePetCommandId:cast.command.id}:{}),
            ...(cast.passive?{nativePetPassive:true}:{}),
            ...(cast.geneProvenance?{nativePetGene:cast.geneProvenance}:{}),
            fixedBattleReference:binding.fixedBattleReference,
            ...(window?{nativeBehaviorWindow:window}:{}),
            targetEntityId,executorEntityId:targetEntityId,selfEntityId:receiver.attackerEntityId,sourceEntityId:receiver.sourceEntityId,
            ...(isPet?{nativeCompanionReceiver:targetEntityId}:{}),
            receiverPolicy:friendlyDirect?'source-pet-v2-contact-reference':friendlyBullet?
              'source-pet-bullet-contact-reference':'source-pet-direct-own-reference',
            timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index,targetIndex],element,
            randomSample:sample?.(),selfHeroGrade:0,sourceHeroGrade:0};
          if(ownBullet&&supportsCnPetBulletCommonMarkPack(element,formulas,nodes)){
            const targets=receipt.consumePackContactTargetIds;
            if(!Array.isArray(targets)||targets.length>1||targets.some(id=>id!==scenario.enemy.id)||
              typeof receipt.consumePackTargetAdmitted!=='boolean'||receipt.consumePackCanConsume!==true)
              throw new Error('奇波弹体印记包缺少实际命中名单与消费权限');
            nativeConsumePackApplications.push({...event,...pickCnPetOutputIdentity(receipt),controlId:cast.controlId,
              sharedInventoryActorId:pet.ownerActorId,targetAdmitted:receipt.consumePackTargetAdmitted,canConsume:receipt.consumePackCanConsume,
              receiverPolicy:'source-pet-bullet-executed-targets-reference'});
            continue;
          }
          if(ownBullet){
            unhandled.push({receiptId:receipt.id,index,sourceKey:ref.sourceKey,type:ref.type,reason:'source-pet-bullet-own-payload-unimplemented'});
            continue;
          }
          if(isPet&&ref.type==='ConfigTImmuneElementParams'){
            const {element:immune,...levelBinding}=bindCnOwnSpLevelParameters({element,...ownedLevelParameters});
            const f=immune.data.fields,mode=f.immuneType?.rawValue,layer=f.immuneLayerType?.rawValue;
            const dispelOnly=mode===1,byTags=f.elementImmuneType?.rawValue===0;
            const targets=f.elementDataList?.map(ref=>!ref.null&&nodes.get(`${ref.assetPath}|${ref.localId}`));
            if([0,1,2].includes(mode)&&[0,1].includes(layer)&&f.immuneCampType?.rawValue===0&&f.executeTargetType?.rawValue===0&&
                f.snapshot===false&&[0,2,64,66].includes(f.clearType?.rawValue)&&f.inheritType?.rawValue===0&&f.mutuallyExclusiveId===0&&
                !f.cancelWithTags?.length&&!f.immuneCustomInt?.length&&!f.immuneElementTypes?.length&&
                (f.combineType?.rawValue===3||f.combineType?.rawValue===1&&f.combineNumber===1)&&
                Number.isSafeInteger(f.destroySelf)&&f.destroySelf>=-1&&f.destroySelf!==0&&
                f.formulaParams?.fields?.function_1===1&&f.formulaParams.fields.formulaParamValues[6]===10000&&
                (!window||dispelOnly)&&Array.isArray(targets)&&
                (byTags?!dispelOnly&&!targets.length&&f.tags?.length&&f.tags.every(tag=>Number.isSafeInteger(tag)&&tag>0):
                  mode!==0&&f.elementImmuneType?.rawValue===1&&targets.length&&targets.every(target=>target&&target.source.type!=='ConfigTSwitchSkillIndexElementParams'))){
              nativeTimedFilterApplications.push({...event,element:immune,ownedLevelParameters:null,levelBinding,dispelOnly,
                nativePetDirectImmunity:true,...(byTags?{tagImmunity:{tags:new Set(f.tags),dispelExisting:mode===2}}:{})});
              continue;
            }
          }
          if(ref.type==='ConfigTBuffElementParams'){
            const children=Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>
              (fields[name]??[]).map((_,childIndex)=>[`${name}:${childIndex}`,sample?.()])));
            nativeBuffApplications.push({...event,propertyChildSamples:children});
          }else if(supportsCnNativeActorPropertySource(element,1,null,binding.fixedBattleReference?.battleActive===true&&CN_PET_BATTLE_CLEAR_POLICY,
            formulas,[CN_PUBLIC_BETA_SOURCE_ID,CN_LIVE_35102511_SOURCE_ID].includes(scenario.sourceSnapshot?.id),!!cast.geneProvenance))
            nativePropertyApplications.push(event);
          else if(ref.type==='ConfigTTriggerElementParams'&&(!window||fields.triggerParam1===1000&&fields.zeroEffectList?.length))
            nativeTriggerApplications.push(event);
          else if(!window&&supportsCnCoverValueShield(element)&&fields.clearType?.rawValue===0&&fields.inheritType?.rawValue===0&&
              fields.mutuallyExclusiveId===0&&!fields.cancelWithTags?.length)nativeShieldApplications.push(event);
          else if(isPet&&!contact&&binding.nativeLayerState&&resolveCnNativeAreaSource(element)?.mode==='stationary-friendly-owned')
            nativeAreaApplications.push(event);
          else if(!isPet&&ref.type==='ConfigTStackElementParams'&&resolveCnCommonStackSource(element))nativeStackApplications.push(event);
          else if(supportsCnOwnHealingSource({element,formulas,immediateSnapshot:true,
            petSourceGrade:isPet&&event.sourceEntityId===pet.id?event.sourceHeroGrade:undefined})){
            const level=bindCnOwnSpLevelParameters({element,...ownedLevelParameters});
            nativeHealingApplications.push({...event,element:level.element,
              healingExecutionPolicy:'source-direct-own-heal-reference',
              healingSnapshotPolicy:fields.snapshot?'source-immediate-own-execution-reference':null,
              levelBinding:{skillId:level.skillId,effectiveLevel:level.effectiveLevel,levelSourceSkillId:level.levelSourceSkillId,overrideRowIds:level.overrideRowIds}});
          }else unhandled.push({receiptId:receipt.id,index,elementId:element.data?.fields?.elementConfigId??null,sourceKey:ref.sourceKey,type:ref.type,reason:'source-pet-own-payload-unimplemented'});
        }
      }
      continue;
    }
    const actor=actorById.get(receipt.actorId);
    const passive=receipt.kind==='native-first-passive-startup'&&receipt.actionId===null&&binding.passiveStartup?.entries?.some(entry=>
      entry.actorId===receipt.actorId&&entry.skillId===receipt.passiveSkillId&&entry.controlId===receipt.controlId&&entry.formIndex===receipt.formIndex);
    const grade=actor?.cnCultivationAttributes?.gradeAttributes??actor?.cnGradeAttributes;
    const initialGrade=receipt.kind==='native-grade-initialization'&&receipt.actionId===null&&receipt.timeMs===0&&
      binding.gradeInitialization?.policy==='source-current-grade-initial-elements-reference'&&
      binding.gradeInitialization.sourceSnapshotId===scenario.sourceSnapshot?.id&&grade?.source.grade===receipt.grade&&
      Array.isArray(receipt.initialElementRefs)&&receipt.initialElementRefs.map(ref=>ref.elementId).join('|')===grade.initialElementIds.join('|');
    const sourceAction=receipt.actionId!=null?actionById.get(receipt.actionId):null;
    if(!actor||`hero:${actor.characterId}`!==(catalog.ownerKeysByActorId?.[actor.id]??catalog.ownerKey)||
        !passive&&!initialGrade&&sourceAction?.actorId!==receipt.actorId)
      throw new Error('CN action receipt owner mismatch');
    if(receipt.injectionTargetActorId!=null&&(receipt.injectionTargetActorId!==receipt.actorId||
        receipt.injectionOwnerRouting!=='native-owner-or-self'||!receipt.independentInstanceId))
      throw new Error('CN independent own receipt target must match its resolved owner');
    const progEntry=initialGrade?null:programIndex.get(`${receipt.controlId}|${receipt.formIndex}`);
    const programs=progEntry?.programs??[];
    const instructions=programs.length===1?(progEntry.byOrdinal?(progEntry.byOrdinal.get(receipt.ordinal)??[]):programs[0].instructions.filter(i=>i.ordinal===receipt.ordinal)):[];
    const instruction=initialGrade?{ownElements:receipt.initialElementRefs}:receipt.bulletEvent?bulletInstructions.get(receipt.bulletEvent):instructions[0];
    const specialState=receipt.kind==='native-special-state-element';
    if(specialState){
      const end=receipt.nativeBehaviorWindow,path=end?.endSourceSequencePath;
      if(!binding.nativeLayerState||instructions.length!==1||instruction.behaviorType!=='ConfigSpecialStateBehaviorData'||
          instruction.fields.specialStateType?.rawValue!==2||!Number.isSafeInteger(instruction.fields.intParam)||instruction.fields.intParam<=0||
          end?.sourceKey!==instruction.sourceKey||!Number.isSafeInteger(end.endMs)||end.endMs<receipt.timeMs||end.endMs>scenario.time.durationMs||
          !Array.isArray(path)||!path.length||!path.every(n=>Number.isSafeInteger(n)&&n>=0)||
          end.endMs===receipt.timeMs&&compareSourceSequencePaths(receipt.sourceSequencePath,path)>=0)
        throw new Error('CN SpecialState receipt requires its native element and observed End/interrupt');
    }
    if(!initialGrade&&!receipt.bulletEvent&&(instructions.length!==1||!specialState&&!['inject-window','inject-own'].includes(instruction.opcode)||
        !Number.isInteger(receipt.frameIndex)||receipt.frameIndex<instruction.startFrame||receipt.frameIndex>instruction.endFrame)
      )throw new Error('CN action receipt outside source instruction');
    const playerOwn=instruction.opcode==='inject-own'&&instruction.fields.directInjectTargetType?.rawValue===15&&
      instruction.fields.useSelfSource===false&&receipt.injectionReceiver?.kind==='player'&&
      receipt.injectionReceiver.id===binding.nativeLayerState?.sourcePlayer?.id&&receipt.injectionReceiver.actorId===receipt.actorId;
    const sourcePartyTarget=instruction.fields?.directInjectTargetType?.rawValue;
    const partyOwn=instruction.opcode==='inject-own'&&[3,16].includes(sourcePartyTarget)&&
      instruction.fields.useSelfSource===false&&receipt.injectionReceiver?.kind==='all-heroes'&&
      (receipt.injectionReceiver.sourceTargetType??3)===sourcePartyTarget&&
      receipt.injectionReceiver.playerId===binding.nativeLayerState?.sourcePlayer?.id&&
      Array.isArray(receipt.injectionReceiver.actorIds)&&receipt.injectionReceiver.actorIds.length===scenario.actors.length&&
      receipt.injectionReceiver.actorIds.every((id,idx)=>id===scenario.actors[idx].id);
    const controllingOwn=instruction.opcode==='inject-own'&&instruction.fields.directInjectTargetType?.rawValue===1&&
      instruction.fields.useSelfSource===false&&receipt.injectionReceiver?.kind==='controlling-hero'&&
      receipt.injectionReceiver.policy==='source-observed-controlling-hero-reference'&&receipt.injectionReceiver.timeMs===receipt.timeMs&&
      receipt.injectionReceiver.playerId===binding.nativeLayerState?.sourcePlayer?.id&&
      actorById.has(receipt.injectionReceiver.actorId);
    const heroOwn=partyOwn||controllingOwn;
    const heroRecipients=()=>controllingOwn?[receipt.injectionReceiver.actorId]:resolveCnLocalHeroRecipients(scenario.actors);
    const heroReceiverPolicy=controllingOwn?'source-direct-own-controlling-hero-reference':'source-direct-own-all-heroes-reference';
    const controllingMetadata=controllingOwn?{targetEntityId:receipt.injectionReceiver.actorId,executorEntityId:receipt.injectionReceiver.actorId,
      selfEntityId:receipt.actorId,sourceEntityId:receipt.actorId,receiverPolicy:heroReceiverPolicy}:{};
    const friendly=receipt.friendlyTargetInjection===true&&instruction.behaviorType==='ConfigInjectToTargetBehaviorV2Data'&&
      instruction.fields.targetType?.rawValue===2&&receipt.injectionReceiver?.kind==='native-v2-friendly-overlap'&&
      receipt.injectionReceiver.policy==='source-active-standing-hero-capsules-reference'&&receipt.injectionReceiver.bossAdmitted===false&&
      Array.isArray(receipt.injectionReceiver.actorIds)&&receipt.injectionReceiver.actorIds.length>0&&
      receipt.injectionReceiver.actorIds.every(id=>actorById.has(id));
    if(receipt.friendlyTargetInjection&&!friendly)throw new Error('友方注入回执必须绑定真实源指令和英雄接收者');
    let deliveryLevelParameters;
    const publicPartyDelivery=partyOwn&&scenario.build===CN_PUBLIC_BETA_BUILD&&!passive&&!receipt.independentInstanceId;
    if(friendly||publicPartyDelivery){
      const skillId=receipt.nativeSkillId??sourceAction?.skillId;
      const definitions=skillDefIndex?.get(skillId);
      if(!Array.isArray(binding.ownSpRecovery?.parameterRows)||definitions?.length!==1)throw new Error('队员注入缺少实际来源技能等级与参数表');
      deliveryLevelParameters={action:{skillId},rows:binding.ownSpRecovery.parameterRows,skillDefinition:definitions[0],owned:actor.nativeOwnedSkills};
    }
    if(friendly){
      nativeFriendlyOverlaps.push({id:`${receipt.id}:targets`,actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,
        sourceSequencePath:[...receipt.sourceSequencePath,0],sourceKey:instruction.sourceKey,reference:receipt.injectionReceiver,
        elements:instruction.targetElements,ownedLevelParameters:deliveryLevelParameters});
    }
    if(instruction.opcode==='inject-own'&&(!playerOwn&&!partyOwn&&!controllingOwn&&instruction.fields.directInjectTargetType?.rawValue!==0||instruction.fields.removeElementOnEnd!==false))
      throw new Error('CN own receipt requires self target without deferred removal');
    if(!receipt.ownInjectionAdmitted) continue;
    let ownElements=instruction.ownElements;
    if(specialState){
      const elementId=instruction.fields.intParam,sourceKey=`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${elementId}.asset|0`;
      const element=nodes.get(sourceKey);
      ownElements=[{elementId,sourceKey,type:element?.source.type,resolved:!!element}];
    }
    for(const [index,ref] of (friendly?instruction.targetElements:ownElements).entries()) {
      const element=nodes.get(ref.sourceKey);
      if(!ref.resolved||!element||element.data.fields.elementConfigId!==ref.elementId||element.source.type!==ref.type)
        throw new Error('CN action element reference mismatch');
      const fields=element.data.fields;
      const behaviorOwnedBuff=element.source.type==='ConfigTBuffElementParams'&&fields.combineType?.rawValue===3&&
        fields.clearType?.rawValue===0&&fields.inheritType?.rawValue===0&&fields.time===-1;
      const liveSpecialStateTrigger=isCnLive35102511Build(scenario.build)&&
        element.source.type==='ConfigTTriggerElementParams'&&fields.combineType?.rawValue===3&&
        fields.clearType?.rawValue===0&&fields.inheritType?.rawValue===0&&fields.duration===-1;
      if(specialState&&!behaviorOwnedBuff&&!liveSpecialStateTrigger&&!supportsCnNativeActorPropertySource(element)){
        unhandled.push({receiptId:receipt.id,index,sourceKey:ref.sourceKey,type:ref.type,reason:'source-special-state-element-payload-unimplemented'});continue;
      }
      if(friendly&&!['ConfigTBuffElementParams','ConfigTChangePropertyElementParams'].includes(element.source.type)){
        unhandled.push({receiptId:receipt.id,index,sourceKey:ref.sourceKey,type:ref.type,reason:'source-friendly-payload-unimplemented'});continue;
      }
      const directOwnInstruction=instruction.opcode==='inject-own'||instruction.opcode==='inject-window'&&
        instruction.behaviorType==='ConfigInjectToTargetKeyFrameBehaviorData';
      // Keyframe Own executes its damage element on the caster, even when
      // the same collision supplies an enemy to preceding consume packs.
      if(binding.nativeLayerState&&!initialGrade&&!passive&&!receipt.independentInstanceId&&!receipt.bulletEvent&&
          !friendly&&!heroOwn&&!playerOwn&&instruction.behaviorType==='ConfigInjectToTargetKeyFrameBehaviorData'&&
          element.source.type==='ConfigTDamageElementParams'&&fields.damageType?.rawValue===1&&
          fields.executeTargetType?.rawValue===0&&fields.types?.includes(22)){
        nativeActorDamageApplications.push({...controlPhase,id:`${receipt.id}:native-actor-damage:${index}`,receiptId:receipt.id,sourceKey:ref.sourceKey,
          actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,targetEntityId:receipt.actorId,
          sourceSequencePath:[...receipt.sourceSequencePath,index],element});
        continue;
      }
      if(binding.nativeLayerState&&!initialGrade&&!passive&&!receipt.independentInstanceId&&!receipt.bulletEvent&&
          directOwnInstruction&&!playerOwn&&supportsCnOwnHealingSource({element,formulas,formulaIndex,immediateSnapshot:true})){
        const skillId=receipt.nativeSkillId??sourceAction?.skillId;
        const definitions=skillDefIndex?.get(skillId);
        if(definitions?.length!==1)throw new Error('直接治疗缺少实际施放技能定义与等级来源');
        const levelBinding=bindCnOwnSpLevelParameters({element,action:{...sourceAction,skillId},rows:binding.ownSpRecovery.parameterRows,
          skillDefinition:definitions[0],owned:actor.nativeOwnedSkills});
        const recipients=heroOwn?heroRecipients():[receipt.actorId];
        for(const [recipientIndex,receiver]of recipients.entries())nativeHealingApplications.push({...controlPhase,
          id:`${receipt.id}:native-heal:${index}:hero:${receiver}`,receiptId:receipt.id,sourceKey:ref.sourceKey,
          actorId:receipt.actorId,actionId:receipt.actionId,targetEntityId:receiver,selfEntityId:receipt.actorId,sourceEntityId:receipt.actorId,
          ...(controllingOwn?{receiverPolicy:heroReceiverPolicy}:{}),
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index,recipientIndex],element:levelBinding.element,
          randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
          selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId],
          healingExecutionPolicy:'source-direct-own-heal-reference',healingSnapshotPolicy:fields.snapshot?'source-immediate-own-execution-reference':null,
          levelBinding:{skillId:levelBinding.skillId,effectiveLevel:levelBinding.effectiveLevel,levelSourceSkillId:levelBinding.levelSourceSkillId,overrideRowIds:levelBinding.overrideRowIds}});
        continue;
      }
      const partyTime=partyOwn&&binding.nativeLayerState&&element.source.type==='ConfigTTriggerElementParams'&&
        fields.triggerType?.rawValue===0&&fields.triggerParam1===1;
      const partyCamera=partyOwn&&!receipt.independentInstanceId&&supportsCnSourceCameraShake(element);
      const partyIndexDispel=partyOwn&&element.source.type==='ConfigTImmuneElementParams'&&fields.immuneType?.rawValue===1&&
        fields.elementImmuneType?.rawValue===1&&fields.immuneLayerType?.rawValue===1&&fields.immuneCampType?.rawValue===0&&
        fields.elementDataList?.length>0&&fields.elementDataList.every(ref=>!ref.null&&nodes.get(`${ref.assetPath}|${ref.localId}`)?.source.type==='ConfigTSwitchSkillIndexElementParams');
      if(partyOwn&&(!partyTime&&!partyCamera&&!partyIndexDispel&&!['ConfigTLayerControlElementParams','ConfigTChangePropertyElementParams','ConfigTBuffElementParams'].includes(element.source.type)||
          ![0,1023].includes(instruction.fields.elementalType?.rawValue))){unhandled.push({receiptId:receipt.id,index,sourceKey:ref.sourceKey,type:ref.type,
        reason:'source-all-hero-own-payload-unimplemented'});continue;}
      if(element.source.type==='ConfigTFreezeFrameElementParams'&&receipt.clockHandledFreezeSources?.includes(ref.sourceKey))continue;
      const ownIdentity=receipt.independentOwnExecution;
      const heroOwnedCamera=receipt.independentInstanceId&&instruction.opcode==='inject-own'&&
        (instruction.fields.directInjectTargetType?.rawValue===0||controllingOwn)&&instruction.fields.useSelfSource===false&&
        ownIdentity?.policy==='native-independent-own-executor-reference'&&ownIdentity.ownerActorId===receipt.actorId&&
        ownIdentity.attackerEntityId===receipt.actorId&&ownIdentity.sourceEntityId===receipt.actorId&&
        ownIdentity.creatorEntityId===receipt.actorId&&
        ownIdentity.executorEntityId===(controllingOwn?receipt.injectionReceiver.actorId:receipt.independentInstanceId);
      if(binding.nativeLayerState&&!initialGrade&&(!receipt.independentInstanceId||heroOwnedCamera)&&supportsCnSourceCameraShake(element)){
        const recipients=heroOwn?heroRecipients():[null];
        for(const [recipientIndex,receiver]of recipients.entries())nativeFxApplications.push({...controlPhase,
          id:`${receipt.id}:camera-shake:${index}${receiver?`:hero:${receiver}`:''}`,receiptId:receipt.id,element,sourceKey:ref.sourceKey,
          ...(heroOwnedCamera?{independentOwnExecution:ownIdentity,independentInstanceId:receipt.independentInstanceId}:{}),
          actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,
          sourceSequencePath:[...receipt.sourceSequencePath,index,...(receiver?[recipientIndex]:[])],
          ...(receiver?{targetEntityId:receiver,executorEntityId:receiver,sourceEntityId:receipt.actorId,
            receiverPolicy:heroReceiverPolicy}:{})});
        continue;
      }
      const area=resolveCnNativeAreaSource(element),areaChild=area&&nodes.get(area.sourceKey),areaParams=areaChild?.data.fields.formulaParams?.fields;
      if(binding.nativeLayerState&&!partyOwn&&!initialGrade&&!receipt.independentInstanceId&&area?.mode==='stationary-friendly'&&
          supportsCnNativeActorPropertySource(areaChild)&&areaParams&&[areaParams.function_1,areaParams.function_2].every(id=>{
            const matches=formulaIndex.get(id);
            return matches?.length===1&&matches[0].formula.every(item=>item.elementType!==1);
          })){
        nativeAreaApplications.push({...controlPhase,id:`${receipt.id}:native-area:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element,sourceEntityId:receipt.actorId,
          nativeSkillId:receipt.nativeSkillId??sourceAction?.skillId,
          randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index]});continue;
      }
      if(playerOwn){
        if(element.source.type==='ConfigTTriggerElementParams'){
          nativePlayerTriggerApplications.push({...controlPhase,id:`${receipt.id}:player-trigger:${index}`,receiptId:receipt.id,element,
            actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],
            nativeSkillId:receipt.nativeSkillId??receipt.passiveSkillId,playerId:receipt.injectionReceiver.id,
            targetEntityId:receipt.injectionReceiver.id,receiverKind:'player',receiverPolicy:'source-player-native-entity-reference',
            randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index]});continue;
        }
        const mark=binding.simpleCommonAcquisition===true?resolveCnCommonStackSource(element):null;
        if(mark&&!mark.additionalHit){
          nativeStackApplications.push({...controlPhase,id:`${receipt.id}:player-mark:${index}`,receiptId:receipt.id,element,
            actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],
            playerId:receipt.injectionReceiver.id,receiverPolicy:'source-player-common-stack-reference',
            nativeSkillId:receipt.nativeSkillId??scenario.actions.find(action=>action.id===receipt.actionId)?.skillId,
            randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
            selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});continue;
        }
        if(element.source.type!=='ConfigTBuffElementParams'){unhandled.push({receiptId:receipt.id,index,sourceKey:ref.sourceKey,type:ref.type,reason:'source-player-own-payload-unimplemented'});continue;}
        nativePlayerBuffApplications.push({...controlPhase,id:`${receipt.id}:player-buff:${index}`,receiptId:receipt.id,element,
          actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],
          nativeSkillId:receipt.nativeSkillId,playerId:receipt.injectionReceiver.id,
          randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
          selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});continue;
      }
      // InjectToTargetKeyFrameBehavior sends its Own list to the same Hero
      // as attacker and executor. Target displacement rejects that receiver
      // in BeforeExecute when its camp selector is Enemy, before any physics.
      if(binding.nativeLayerState&&!initialGrade&&!receipt.independentInstanceId&&!receipt.bulletEvent&&
          instruction.opcode==='inject-window'&&scenario.actors.some(actor=>actor.id===receipt.actorId&&Number.isSafeInteger(actor.characterId))&&
          element.source.type==='ConfigTDisplacementElementParams'&&fields.displacementType?.rawValue===1&&
          fields.targetType?.rawValue===1&&fields.executeTargetType?.rawValue===0){
        elementFilterJournal.push({id:`${receipt.id}:own-camp-rejected:${index}`,kind:'source-own-before-execute-rejected',
          actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],
          elementId:fields.elementConfigId,sourceKey:ref.sourceKey,operation:'reject',applied:false,reason:'source-target-camp-rejected',
          attackerId:receipt.actorId,executorId:receipt.actorId,attackerCampType:2,executorCampType:2,targetType:1,
          beforeExecuteAccepted:false,physicsExecuted:false,positionApplied:false,sourcePolicy:'source-hero-own-enemy-camp-reference'});
        continue;
      }
      const filterProfile=initialGrade&&binding.nativeLayerState?.policy==='declared-empty-source-effect-reference'?
        resolveCnPermanentSpecificFilter(element,nodes):null;
      if(filterProfile){
        if(skillIndexEvents.some(event=>event.actorId===receipt.actorId))throw new Error('初始免疫必须在声明空初态中先于技能槽事件预载');
        const application={id:`${receipt.id}:element-filter:${index}`,actorId:receipt.actorId,actionId:null,timeMs:0,
          sourceSequencePath:[...receipt.sourceSequencePath,index],element,profile:filterProfile};
        permanentFilters.push(application);nativeInitialFilterApplications.push(application);
        elementFilterJournal.push({id:application.id,actorId:receipt.actorId,actionId:null,timeMs:0,operation:'register',
          elementId:fields.elementConfigId,targetElementIds:filterProfile.targetElementIds,
          clearedExistingCount:0,policy:filterProfile.policy});continue;
      }
      if(receipt.bulletEvent&&binding.bulletOwnSpOnly&&element.source.type!=='ConfigTSpElementParams')continue;
      if(binding.actorPropertyEffects===true&&element.source.type==='ConfigTBuffElementParams'&&fields.elementConfigId===101010215) {
        const entry=compileCnEntryBuffEffects({receipt,index,element,nodes,formulas,grade:gradeByActor?.[receipt.actorId]});
        entryGradeConditions.push(entry.condition);actorPropertyEvents.push(...entry.properties);
        commonMarkGains.push(...entry.gains);buffLifecycleCommands.push(...entry.commands);continue;
      }
      if(binding.windRefundListeners===true&&fields.elementConfigId===101010219&&element.source.type==='ConfigTAccumulatedConsumeElementParams') {
        refundListenerApplications.push({id:`${receipt.id}:listener:${index}`,kind:'listener-apply',actorId:receipt.actorId,actionId:receipt.actionId,
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element});
        continue;
      }
      if(binding.buffLifecycles===true&&[510003,510005,510008,510009,510010].includes(fields.elementConfigId)) {
        if(element.source.type!=='ConfigTBuffElementParams'||element.source.localId!=='0'||
            element.source.assetPath!==`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${fields.elementConfigId}.asset`||
            fields.combineType?.rawValue!==3||fields.clearType?.rawValue!==0||fields.executeTargetType?.rawValue!==0||fields.pauseWhenExecutorLeave!==false||
            !Number.isInteger(fields.time)||fields.time<=0||fields.frequency!==0||fields.formulaParams?.fields.function_1!==1||fields.formulaParams.fields.function_2!==0||
            fields.formulaParams.fields.formulaParamValues[6]!==10000||
            ['injectElementDataList','notDelElementDataList','elementEffectsList','conditionElements','injectElementList','notDelElementList','cancelWithTags'].some(k=>fields[k]?.length))
          throw new Error('CN source buff lifecycle requires current isolated Cover source');
        const path=[...receipt.sourceSequencePath,index],id=`${receipt.id}:buff-lifecycle:${index}`;
        buffLifecycleCommands.push({id,effectId:`cn-source-buff:${ref.sourceKey}`,effectName:`源Buff ${fields.elementConfigId}`,operation:'apply',
          sourceActionId:receipt.actionId,sourceActorId:receipt.actorId,targetKind:'actor',targetId:receipt.actorId,timeMs:receipt.timeMs,durationMs:fields.time,
          sourceSequencePath:path,stackMode:'replace',stackDelta:1,maxStacks:1,modifiers:[],sourceStatus:'verified-battle-effect-generated',
          generatedVerified:true,appliedToCalculators:true,sourceIdentity:{asset:element.source.assetPath,localId:element.source.localId,sourceSequencePath:path,sameFrameVisibility:'strict-source-sequence'}});
        pendingBuffEffects.push({id,receiptId:receipt.id,sourceKey:ref.sourceKey,timeMs:receipt.timeMs,actorId:receipt.actorId,
          reason:'presentation-and-remaining-observer-events-unimplemented',lifecycleApplied:true});
        sourceBuffAcquisitions.push({id:`${id}:after-get`,actorId:receipt.actorId,actionId:receipt.actionId,eventType:10,timeMs:receipt.timeMs,
          battleTimeSeconds:receipt.timeMs/1000,sourceSequencePath:[...path,0],acquiredElementId:fields.elementConfigId,eventSource:'source-buff-acquisition'});
        unhandled.push(pendingBuffEffects.at(-1));continue;
      }
      if(binding.lightMarkAcquisition===true&&fields.elementConfigId===101010221) {
        const fp=fields.formulaParams?.fields,ref=fields.notDelElementDataList?.[0],grade=gradeByActor?.[receipt.actorId];
        if(element.source.type!=='ConfigTBuffElementParams'||element.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010221.asset'||element.source.localId!=='0'||
            fields.combineType?.rawValue!==3||fields.time!==50||fields.injectElementDataList?.length||fields.elementEffectsList?.length||fields.conditionElements?.length||
            fields.notDelElementDataList?.length!==1||ref.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_950.asset'||ref.localId!=='0'||
            fp?.function_1!==120001||fp.formulaParamValues[11]!==4||fp.formulaParamValues[6]!==10000||!Number.isInteger(grade)||grade<0||grade>6)
          throw new Error('CN Q light acquisition requires current grade-four buff source');
        const conditions=formulaIndex.get(120001)??[];
        if(conditions.length!==1) throw new Error('CN Q light acquisition condition formula missing');
        const result=evaluateCnNativeFormula({program:conditions[0],parameters:fp.formulaParamValues,resolveProperty:p=>{
          if(p.typeInt!==-19||p.targetType!==1||p.prefix!==1||p.isFilter) throw new Error('CN light acquisition grade operand unsupported');
          return grade;
        }});
        lightAcquisitionConditions.push({receiptId:receipt.id,elementId:101010221,grade,evaluation:result});
        if(result.value===0) continue;
        if(result.value!==1) throw new Error('CN light acquisition condition must be boolean');
        const leaf=nodes.get(`${ref.assetPath}|${ref.localId}`),lf=leaf?.data?.fields;
        if(leaf?.source.type!=='ConfigTStackElementParams'||lf.elementConfigId!==950||lf.combineType?.rawValue!==4||lf.combineNumber!==5||
            lf.formulaParams?.fields.function_1!==1||lf.formulaParams.fields.formulaParamValues[6]!==10000)
          throw new Error('CN light acquisition stack source missing');
        lightMarkGains.push({id:`${receipt.id}:light:${index}`,element:'light',amount:1,actorId:receipt.actorId,actionId:receipt.actionId,
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index,1,0],sourceIdentity:leaf.source});continue;
      }
      if(binding.lightConsumptionContexts&&fields.elementConfigId===101010209&&element.source.type==='ConfigTConsumePackElementParams') {
        const context=binding.lightConsumptionContexts[receipt.actorId];
        if(context?.damage?.mode!=='overlimit'||context?.realDamage?.mode!=='real') throw new Error('CN light consume requires both damage contexts');
        lightConsumeRequests.push({id:`${receipt.id}:consume:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,
          sourceSequencePath:[...receipt.sourceSequencePath,index],consumeElement:element,
          damage:structuredClone(context.damage),realDamage:structuredClone(context.realDamage)});continue;
      }
      if(binding.counterTriggerListeners===true&&element.source.type==='ConfigTTriggerElementParams'&&fields.elementConfigId===101010118) {
        if(element.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010118.asset'||element.source.localId!=='0'||
            fields.duration!==100||fields.combineType?.rawValue!==3||fields.clearType?.rawValue!==2||fields.formulaParams?.fields.function_1!==1||
            fields.formulaParams.fields.formulaParamValues[6]!==10000)
          throw new Error('CN counter listener requires current short-lived trigger source');
        counterTriggerApplications.push({id:`${receipt.id}:listener:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,
          startMs:receipt.timeMs,endMs:Math.min(scenario.time.durationMs,receipt.timeMs+fields.duration),
          sourceSequencePath:[...receipt.sourceSequencePath,index],element});continue;
      }
      if(binding.buffSkillIndices===true&&element.source.type==='ConfigTBuffElementParams'&&fields.elementConfigId===101010129) {
        buffSkillApplications.push({id:`${receipt.id}:buff:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,
          sourceSequencePath:[...receipt.sourceSequencePath,index],element});continue;
      }
      if(binding.actorPropertyEffects===true&&element.source.type==='ConfigTChangePropertyElementParams'&&fields.elementConfigId===101010207) {
        actorPropertyEvents.push({id:`${receipt.id}:property:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element,formulas,grade:gradeByActor?.[receipt.actorId]});
        continue;
      }
      if(binding.windConsumptionContexts&&element.source.type==='ConfigTConsumePackElementParams'&&[101010210,101010218,101010220].includes(fields.elementConfigId)) {
        const damage=binding.windConsumptionContexts[receipt.actorId];
        if(damage?.mode!=='overlimit') throw new Error('CN automatic wind consumption requires actor overlimit context');
        windConsumeRequests.push({id:`${receipt.id}:consume:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],admitted:true,consumeElement:element,damage:structuredClone(damage),
          ...(fields.elementConfigId===101010210?{}:{grade:gradeByActor?.[receipt.actorId],formulas})});
        continue;
      }
      const nativeHeroOwn=!receipt.independentInstanceId||receipt.injectionTargetActorId===receipt.actorId&&
        receipt.injectionOwnerRouting==='native-owner-or-self';
      const sourceHeroBullet=receipt.bulletEvent?.ownReceiverPolicy==='main-hero-owner';
      const ownCommonCheck=binding.nativeLayerState?.sourceConsumePacks?.ownChecksPolicy==='source-shared-common-check-reference'&&
        (!receipt.bulletEvent||sourceHeroBullet)&&nativeHeroOwn&&supportsCnOwnCommonMarkCheck(element,formulas);
      const targetCommonCheck=binding.nativeLayerState?.sourceConsumePacks?.targetChecksPolicy==='source-executed-target-common-check-reference'&&
        (!receipt.bulletEvent||sourceHeroBullet)&&nativeHeroOwn&&supportsCnTargetCommonMarkCheck(element,formulas,nodes);
      const commonConsumption=binding.nativeLayerState?.sourceConsumePacks?.consumptionPolicy==='source-common-consumption-reference'&&
        (!receipt.bulletEvent||sourceHeroBullet)&&nativeHeroOwn&&supportsCnSourceCommonConsumption(element,formulas,nodes,
          binding.nativeLayerState.sourceConsumePacks.suppressedPassiveSkillsByActor?.[receipt.actorId]??[]);
      if(['source-wind-thunder-pack-reference','source-shared-common-pack-reference'].includes(binding.nativeLayerState?.sourceConsumePacks?.policy)&&
          (ownCommonCheck||targetCommonCheck||commonConsumption||element.source.type==='ConfigTConsumePackElementParams'&&fields.checkTarget===1&&fields.executeTarget===0&&
          fields.elementArr?.length===2&&fields.elementArr[0]===750&&fields.elementArr[1]===250)){
        if(typeof receipt.consumePackCanConsume!=='boolean')throw new Error('印记包缺少实际注入回执的消费权限');
        let ownedLevelParameters;
        if(ownCommonCheck||targetCommonCheck||commonConsumption){
          const parameters=binding.nativeLayerState.sourceConsumePacks.ownedParameters,action=scenario.actions.find(action=>action.id===receipt.actionId);
          const definitions=parameters?.skillDefinitions?.filter(row=>row.id===action?.skillId);
          if(!Array.isArray(parameters?.rows)||definitions?.length!==1){
            unhandled.push({receiptId:receipt.id,index,sourceKey:ref.sourceKey,type:ref.type,reason:'native-common-check-owned-parameters-unimplemented'});continue;
          }
          ownedLevelParameters={action:{skillId:action.skillId},rows:parameters.rows,skillDefinition:definitions[0],owned:actor.nativeOwnedSkills};
        }
        if((targetCommonCheck||commonConsumption)&&typeof receipt.consumePackTargetAdmitted!=='boolean'){
          unhandled.push({receiptId:receipt.id,index,sourceKey:ref.sourceKey,type:ref.type,reason:'native-common-check-executed-targets-unimplemented'});continue;
        }
        nativeConsumePackApplications.push({...controlPhase,id:`${receipt.id}:consume-pack:${index}`,receiptId:receipt.id,sourceKey:ref.sourceKey,
          nativeSkillId:receipt.nativeSkillId??(passive?receipt.passiveSkillId:scenario.actions.find(action=>action.id===receipt.actionId)?.skillId),
          ...(ownedLevelParameters?{ownedLevelParameters}:{}),
          ...(targetCommonCheck||commonConsumption?{targetAdmitted:receipt.consumePackTargetAdmitted,receiverPolicy:'source-own-executed-targets-reference'}:{}),
          controlId:receipt.controlId,...(ownCommonCheck?{sourceEntityId:receipt.actorId,receiverPolicy:'direct-hero-owner-reference'}:{}),
          actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],
          element,canConsume:receipt.consumePackCanConsume,randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
          selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});continue;
      }
      const commonSource=binding.simpleCommonAcquisition===true?resolveCnCommonStackSource(element):null;
      if(commonSource?.additionalHit&&binding.nativeLayerState?.sourceLight?.policy==='source-native-after-damage-reference'){
        const nativeSkillId=receipt.nativeSkillId??(passive?receipt.passiveSkillId:scenario.actions.find(action=>action.id===receipt.actionId)?.skillId);
        if(!Number.isSafeInteger(nativeSkillId)||nativeSkillId<0)throw new Error('光印记获取缺少原生技能身份');
        nativeStackApplications.push({...controlPhase,id:`${receipt.id}:source-light:${index}`,element,actorId:receipt.actorId,actionId:receipt.actionId,
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],nativeSkillId,
          randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
          selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});continue;
      }
      if(commonSource&&!commonSource.additionalHit&&commonSource.element!=='wind'){
        commonMarkGains.push({id:`${receipt.id}:mark:${index}`,element:commonSource.element,amount:1,actorId:receipt.actorId,actionId:receipt.actionId,
          ...(controllingOwn?{receiverActorId:receipt.injectionReceiver.actorId,receiverPolicy:heroReceiverPolicy}:{}),
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],sourceIdentity:element.source});continue;
      }
      if(binding.commonMarkAcquisition===true&&element.source.type==='ConfigTStackElementParams'&&
          (fields.elementConfigId===750||fields.elementConfigId===250&&binding.nativeLayerState?.sourceConsumePacks?.policy==='source-wind-thunder-pack-reference')) {
        if(element.source.assetPath!==`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${fields.elementConfigId}.asset`||element.source.localId!=='0'||
            fields.combineType?.rawValue!==4||fields.combineNumber!==5||fields.baseIntParams?.[0]!==1||fields.baseIntParams?.[1]!==5||
            fields.formulaParams?.fields?.function_1!==1||fields.formulaParams.fields.formulaParamValues[6]!==10000)
          throw new Error('CN shared mark acquisition source is not bound');
        commonMarkGains.push({id:`${receipt.id}:mark:${index}`,element:fields.elementConfigId===750?'wind':'thunder',amount:1,actorId:receipt.actorId,actionId:receipt.actionId,
          ...(controllingOwn?{receiverActorId:receipt.injectionReceiver.actorId,receiverPolicy:heroReceiverPolicy}:{}),
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],sourceIdentity:element.source});
        continue;
      }
      if(element.source.type==='ConfigTSwitchSkillIndexElementParams') {
        const params=fields.formulaParams?.fields;
        const indexActorId=controllingOwn?receipt.injectionReceiver.actorId:receipt.actorId;
        const availableSkills=binding.skillAvailabilityByActor?.[indexActorId];
        const skillAvailable=controllingOwn&&availableSkills&&!Object.hasOwn(availableSkills,fields.skillID)?false:availableSkills?.[fields.skillID];
        if(typeof skillAvailable!=='boolean') throw new Error('CN automatic skill-index requires owned skill availability');
        const skillEvent={id:`${receipt.id}:own:${index}`,build:catalog.build,actorId:receipt.actorId,actionId:receipt.actionId,
          ...controllingMetadata,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],operation:'apply',skillAvailable,element};
        let admission;
        if(params?.function_1!==1||params.formulaParamValues[6]!==10000) {
          const candidates=formulaIndex.get(params?.function_1)??[];
          if(candidates.length!==1)throw new Error('CN automatic skill-index admission formula missing or ambiguous');
          const randomSample=randomSource?sample():randomSamples?.[receipt.id]?.[index];
          if(!Number.isSafeInteger(randomSample)||randomSample<0||randomSample>=10000)
            throw new Error('CN automatic skill-index admission requires a bound source sample');
          if(binding.nativeLayerState&&candidates[0].formula.some(item=>item.elementType===1&&item.typeInt===-1&&item.customInt<0)){
            // Layer operands observe commands in the same element update, including earlier siblings.
            nativeSkillIndexApplications.push({...skillEvent,...controlPhase,randomSample,
              selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});
            continue;
          }
          const evaluation=evaluateCnNativeFormula({program:candidates[0],parameters:params.formulaParamValues,resolveProperty:item=>{
            if(item.typeInt!==-19||![1,3].includes(item.targetType)||item.prefix!==1||item.isFilter||item.customInt!==0)
              throw new Error('CN automatic skill-index admission operand is not a bound hero grade');
            const grade=gradeByActor?.[receipt.actorId];
            if(!Number.isInteger(grade)||grade<0||grade>6)throw new Error('CN automatic skill-index admission hero grade missing');
            return grade;
          }});
          // BeforeExecute 161bd70..161be32 rejects sample > probability*10000.
          // Keep the zero boundary rather than treating this as a boolean gate.
          admission={evaluation,...evaluateCnElementProbability({probability:evaluation.value,randomSample}),
            randomSource:randomSource??{policy:'explicit-native-sample'}};
        }
        const filter=(admission?.admitted??true)&&skillAvailable&&permanentFilters.find(filter=>filter.actorId===indexActorId&&
          filter.profile.targetElementIds.includes(fields.elementConfigId)&&!fields.types.some(tag=>[10000,501].includes(tag)));
        if(filter)elementFilterJournal.push({id:`${receipt.id}:filtered:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],operation:'filter',
          elementId:filter.profile.elementId,targetElementId:fields.elementConfigId,applied:false,reason:'source-permanent-element-filter'});
        skillIndexEvents.push({...skillEvent,admitted:admission?.admitted??true,
          ...(filter?{filteredBy:filter.profile.elementId}:{}),...(admission?{admission}:{})});
        continue;
      }
      const singleLayerTargets=binding.nativeLayerState&&element.source.type==='ConfigTImmuneElementParams'?
        (fields.elementDataList??[]).filter(ref=>!ref.null).map(ref=>nodes.get(`${ref.assetPath}|${ref.localId}`)):[];
      if(binding.nativeLayerState&&(scenario.build===CN_PUBLIC_BETA_BUILD||
          isCnLive35102511Build(scenario.build)&&fields.elementConfigId===101014088)&&element.source.type==='ConfigTImmuneElementParams'&&
          instruction.opcode==='inject-own'&&!heroOwn&&!playerOwn&&!receipt.independentInstanceId&&
          fields.immuneType?.rawValue===1&&fields.elementImmuneType?.rawValue===1&&fields.immuneLayerType?.rawValue===1&&
          fields.immuneCampType?.rawValue===1&&fields.formulaParams?.fields?.function_1===1&&fields.formulaParams.fields.formulaParamValues[6]===10000&&
          singleLayerTargets.length>0&&singleLayerTargets.every(target=>target?.source.type==='ConfigTBuffElementParams'&&target.data.fields.combineType?.rawValue===3)){
        nativeTimedFilterApplications.push({...controlPhase,id:`${receipt.id}:ally-dispel:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,
          sourceKey:ref.sourceKey,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element,
          dispelOnly:true,nativeExecutorPolicy:'source-direct-own-ally-dispel-reference'});
        continue;
      }
      if(binding.nativeLayerState&&element.source.type==='ConfigTImmuneElementParams'&&fields.immuneType?.rawValue===2&&
          fields.elementImmuneType?.rawValue===1&&fields.immuneLayerType?.rawValue===0&&fields.immuneCampType?.rawValue===0&&
          fields.executeTargetType?.rawValue===0&&fields.snapshot===false&&Number.isSafeInteger(fields.destroySelf)&&
          (fields.destroySelf===-1||fields.destroySelf>0)&&fields.formulaParams?.fields?.function_1===1&&
          fields.formulaParams.fields.formulaParamValues[6]===10000&&singleLayerTargets.length===fields.elementDataList.length&&
          singleLayerTargets.length>0&&singleLayerTargets.every(Boolean)){
        nativeTimedFilterApplications.push({...controlPhase,id:`${receipt.id}:timed-specific-filter:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,
          sourceKey:ref.sourceKey,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element,
          selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});
        continue;
      }
      if(singleLayerTargets.every(Boolean)&&supportsCnSingleLayerDispel(element,singleLayerTargets)){
        nativeDispelApplications.push({...controlPhase,id:`${receipt.id}:single-layer-dispel:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element,targets:singleLayerTargets});continue;
      }
      const singleCoverIndices=singleLayerTargets.every(Boolean)&&supportsCnSingleCoverDispel(element,singleLayerTargets);
      if(element.source.type==='ConfigTImmuneElementParams'&&fields.immuneType?.rawValue===1&&
          (fields.immuneLayerType?.rawValue===1||singleCoverIndices||fields.elementConfigId===101010114)) {
        if(fields.formulaParams?.fields?.function_1!==1||fields.formulaParams.fields.formulaParamValues[6]!==10000)
          throw new Error('CN automatic dispel admission condition unsupported');
        const targets=fields.elementDataList.filter(r=>!r.null).map(r=>{
          const target=nodes.get(`${r.assetPath}|${r.localId}`);
          if(!target) throw new Error('CN action dispel target missing');
          return target;
        });
        for(const [recipientIndex,receiver]of (heroOwn?heroRecipients():[receipt.actorId]).entries())dispels.push({
          id:`${receipt.id}:own:${index}${heroOwn?`:hero:${receiver}`:''}`,build:catalog.build,actorId:receipt.actorId,actionId:receipt.actionId,
          ...(heroOwn?{targetEntityId:receiver,receiverPolicy:heroReceiverPolicy}:{}),
          timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index,...(heroOwn?[recipientIndex]:[])],admitted:true,element,targets:[...new Set(targets)]});
        continue;
      }
      if(element.source.type!=='ConfigTLayerControlElementParams') {
        if(binding.nativeLayerState&&supportsCnNativeTrackGroupSource(element)){
          nativeTrackGroupApplications.push({...controlPhase,id:`${receipt.id}:native-track:${index}`,receiptId:receipt.id,sourceKey:ref.sourceKey,
            actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element,
            randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
            selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});continue;
        }
        const ordinarySp=element.source.type==='ConfigTSpElementParams'&&binding.ownSpRecovery?.ordinaryPolicy==='source-own-zero-interval-reference'&&!receipt.bulletEvent&&
          scenario.actions.some(action=>action.id===receipt.actionId);
        if(ordinarySp&&supportsCnOwnCooldownSource({element,formulas,playerSharingReference:!!binding.nativeLayerState?.sourcePlayer})){
          const action=scenario.actions.find(action=>action.id===receipt.actionId),parameters=binding.ownSpRecovery;
          const definition=parameters.skillDefinitions?.find(row=>row.id===action.skillId);
          const levelBinding=bindCnOwnSpLevelParameters({element,action,rows:parameters.parameterRows,skillDefinition:definition,owned:actor.nativeOwnedSkills});
          nativeCooldownApplications.push({...controlPhase,id:`${receipt.id}:cooldown:${index}`,receiptId:receipt.id,sourceKey:ref.sourceKey,
            actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element:levelBinding.element,
            randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId],
            levelBinding:{skillId:levelBinding.skillId,effectiveLevel:levelBinding.effectiveLevel,overrideRowIds:levelBinding.overrideRowIds}});continue;
        }
        const soleActorSharingReference=ordinarySp&&scenario.actors.length===1&&
          binding.ownSpRecovery.sharingPolicy==='single-observed-hero-no-external-allies-reference';
        const sharingActors=ordinarySp?resolveCnOwnSpSharingActors({scenario,actorId:receipt.actorId,
          sourcePlayer:binding.nativeLayerState?.sourcePlayer,recovery:binding.ownSpRecovery}):null;
        const teamSharingReference=sharingActors!=null;
        // Keyframe Own first resolves an Independent's owner. Direct Own may
        // instead execute on the Independent itself. Bullet Own has its own
        // resolved hero-owner route.
        const heroActionRecovery=ordinarySp&&directOwnInstruction&&(!receipt.independentInstanceId||instruction.opcode==='inject-window');
        const enhancedExecutorReference=scenario.build===CN_PUBLIC_BETA_BUILD&&fields.enhanceable===true&&fields.shareType?.rawValue===0&&
          nativeHeroOwn&&!playerOwn&&!heroOwn&&(heroActionRecovery||sourceHeroBullet);
        if(binding.nativeLayerState&&(receipt.bulletEvent||ordinarySp)&&binding.ownSpRecovery?.policy==='source-hero-owner-reference'&&
            supportsCnOwnSpSource({element,formulas,soleActorSharingReference,teamSharingReference,enhancedExecutorReference})) {
          const sourceAction=ordinarySp?scenario.actions.find(action=>action.id===receipt.actionId):null;
          const definitions=ordinarySp?binding.ownSpRecovery.skillDefinitions?.filter(row=>row.id===sourceAction.skillId):null;
          if(ordinarySp&&definitions?.length!==1)throw new Error('普通自身回能技能定义缺失或不唯一');
          const levelBinding=ordinarySp?bindCnOwnSpLevelParameters({element,action:sourceAction,rows:binding.ownSpRecovery.parameterRows,
            skillDefinition:definitions[0],owned:scenario.actors.find(actor=>actor.id===receipt.actorId)?.nativeOwnedSkills}):null;
          const id=ordinarySp?String(receipt.controlId):receipt.bulletEvent.recoveryIdsBySource?.[ref.sourceKey];
          const battleTimeSeconds=ordinarySp?receipt.timeMs/1000:receipt.battleTimeSeconds;
          if(typeof id!=='string'||!Number.isFinite(battleTimeSeconds)||
              !Number.isFinite(binding.ownSpRecovery.lockGetTimerSeconds))throw new Error('CN own SP recovery context missing');
          const recipients=teamSharingReference&&fields.shareType.rawValue===2?sharingActors:[receipt.actorId];
          const admissionSample=randomSource?sample():randomSamples?.[receipt.id]?.[index];
          for(const receiver of recipients)nativeSpApplications.push({...controlPhase,
            id:`${receipt.id}:native-sp:${index}${recipients.length>1?`:receiver:${receiver}`:''}`,receiptId:receipt.id,sourceKey:ref.sourceKey,actorId:receipt.actorId,actionId:receipt.actionId,
            timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element:levelBinding?.element??element,
            ...(soleActorSharingReference&&fields.shareType.rawValue!==0?{soleActorSharingReference:true}:{}),
            ...(enhancedExecutorReference?{enhancedExecutorReference:true}:{}),
            ...(teamSharingReference&&fields.shareType.rawValue===2?{teamSharingReference:true,resourceReceiverActorId:receiver,
              executorGrade:gradeByActor?.[receipt.actorId]}:{}),
            ...(levelBinding?{levelBinding:{skillId:levelBinding.skillId,effectiveLevel:levelBinding.effectiveLevel,levelSourceSkillId:levelBinding.levelSourceSkillId,overrideRowIds:levelBinding.overrideRowIds},
              recoveryPolicy:'source-own-opaque-control-zero-interval-reference'}:{}),
            grade:gradeByActor?.[receipt.actorId],randomSample:admissionSample,
            recovery:{id,battleTimeSeconds,intervalMs:0,lockGetTimerSeconds:binding.ownSpRecovery.lockGetTimerSeconds}});
          continue;
        }
        if(binding.nativeLayerState&&createCnAccumulatedConsumeProfile({element,objects,
          sourceSnapshotId:(initialGrade||receipt.kind==='native-first-passive-startup')?scenario.sourceSnapshot?.id:undefined})){
          nativeAccumulatedApplications.push({...controlPhase,id:`${receipt.id}:accumulated-consume:${index}`,actorId:receipt.actorId,actionId:receipt.actionId,
            timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element,
            randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
            selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});continue;
        }
        if(binding.nativeLayerState&&element.source.type==='ConfigTTriggerElementParams'){
          const recipients=controllingOwn?heroRecipients():partyTime?scenario.actors.map(actor=>actor.id):[receipt.actorId];
          for(const [recipientIndex,receiver]of recipients.entries())nativeTriggerApplications.push({...controlPhase,
            id:`${receipt.id}:native-trigger:${index}${partyTime?`:hero:${receiver}`:''}`,receiptId:receipt.id,index,sourceKey:ref.sourceKey,
            nativeSkillId:receipt.nativeSkillId??(passive?receipt.passiveSkillId:sourceAction?.skillId),
            actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,
            ...(specialState?{nativeBehaviorWindow:receipt.nativeBehaviorWindow}:{}),
            sourceSequencePath:[...receipt.sourceSequencePath,index,...(partyTime?[recipientIndex]:[])],element,
            ...(partyTime||controllingOwn?{receiverPolicy:heroReceiverPolicy,targetEntityId:receiver,executorEntityId:receiver,selfEntityId:receipt.actorId,sourceEntityId:receipt.actorId}:{}),
            randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
            selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});continue;
        }
        if(binding.nativeLayerState&&supportsCnNativeActorPropertySource(element)){
          const params=fields.formulaParams.fields;
          const supportedFormulas=[params.function_1,params.function_2].every(id=>{
            const candidates=formulaIndex.get(id)??[];
            return candidates.length===1&&candidates[0].formula.every(item=>item.elementType!==1||
              item.prefix===1&&item.isFilter===0&&([1,3].includes(item.targetType)&&item.typeInt===-19&&item.customInt===0||
                [1,3].includes(item.targetType)&&item.typeInt===-1&&Number.isSafeInteger(item.customInt)&&item.customInt<0));
          });
          if(supportedFormulas){
            const recipients=friendly?receipt.injectionReceiver.actorIds:heroOwn?heroRecipients():[receipt.actorId];
            for(const [recipientIndex,receiver]of recipients.entries())nativePropertyApplications.push({...controlPhase,
              id:`${receipt.id}:native-property:${index}${partyOwn||friendly?`:hero:${receiver}`:''}`,actorId:receipt.actorId,actionId:receipt.actionId,
              ...(specialState?{nativeBehaviorWindow:receipt.nativeBehaviorWindow}:{}),
              ...(heroOwn||friendly?{targetEntityId:receiver,...(friendly||controllingOwn?{executorEntityId:receiver}:{}),selfEntityId:receipt.actorId,sourceEntityId:receipt.actorId,
                receiverPolicy:friendly?'source-v2-friendly-overlap-reference':heroReceiverPolicy}:{}),
              timeMs:receipt.timeMs,sourceSequencePath:friendly?[...receipt.sourceSequencePath,1,index,recipientIndex]:[...receipt.sourceSequencePath,index,...(partyOwn?[recipientIndex]:[])],element,
              ...(deliveryLevelParameters?{ownedLevelParameters:deliveryLevelParameters}:{}),
              randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
              selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});continue;
          }
        }
        if(binding.nativeLayerState?.runtimeElementCatalog&&element.source.type==='ConfigTSpecialElementParams'&&[8,9].includes(fields.specialElementType?.rawValue)){
          nativeSpecialStackApplications.push({...controlPhase,id:`${receipt.id}:native-special-stack:${index}`,receiptId:receipt.id,sourceKey:ref.sourceKey,
            actorId:receipt.actorId,actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index],element,
            nativeSkillId:receipt.nativeSkillId??scenario.actions.find(action=>action.id===receipt.actionId)?.skillId,
            selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});continue;
        }
        if(binding.nativeLayerState&&element.source.type==='ConfigTBuffElementParams'){
          const recipients=friendly?receipt.injectionReceiver.actorIds:heroOwn?heroRecipients():[receipt.actorId];
          for(const [recipientIndex,receiver]of recipients.entries()){
          const randomSample=randomSource?sample():randomSamples?.[receipt.id]?.[index];
          const propertyChildSamples={};
          for(const name of ['injectElementDataList','notDelElementDataList'])for(const [childIndex,childRef] of (fields[name]??[]).entries()){
            const child=nodes.get(`${childRef.assetPath}|${childRef.localId}`);
            const sourceExitReference=binding.nativeLayerState.updateClock?.policy==='source-unscaled-grid-reference';
            if(supportsCnNativeActorPropertySource(child,1,name==='injectElementDataList'&&!partyOwn?element:null,sourceExitReference)||
                binding.nativeActorHealing===true&&supportsCnOwnHealingSource({element:child,formulas})||supportsCnNativeTrackGroupSource(child)||
                ['ConfigTSwitchSkillIndexElementParams','ConfigTStackElementParams','ConfigTTriggerElementParams'].includes(child?.source.type))propertyChildSamples[`${name}:${childIndex}`]=randomSource?sample():
              binding.buffChildRandomSamples?.[receipt.id]?.[index]?.[name]?.[childIndex];
          }
          nativeBuffApplications.push({...controlPhase,id:`${receipt.id}:native-buff:${index}${partyOwn||friendly?`:hero:${receiver}`:''}`,actorId:receipt.actorId,actionId:receipt.actionId,
            ...(specialState?{nativeBehaviorWindow:receipt.nativeBehaviorWindow}:{}),
            ...(heroOwn||friendly?{targetEntityId:receiver,...(friendly||controllingOwn?{executorEntityId:receiver}:{}),selfEntityId:receipt.actorId,sourceEntityId:receipt.actorId,
              receiverPolicy:friendly?'source-v2-friendly-overlap-reference':heroReceiverPolicy}:{}),
            nativeSkillId:receipt.nativeSkillId??(passive?receipt.passiveSkillId:initialGrade?0:scenario.actions.find(action=>action.id===receipt.actionId)?.skillId),
            timeMs:receipt.timeMs,sourceSequencePath:friendly?[...receipt.sourceSequencePath,1,index,recipientIndex]:[...receipt.sourceSequencePath,index,...(partyOwn?[recipientIndex]:[])],element,
            ...(deliveryLevelParameters?{ownedLevelParameters:deliveryLevelParameters}:{}),
            randomSample,propertyChildSamples,
            selfHeroGrade:gradeByActor?.[receipt.actorId],sourceHeroGrade:gradeByActor?.[receipt.actorId]});
          }
          continue;
        }
        unhandled.push({receiptId:receipt.id,index,sourceKey:ref.sourceKey,type:ref.type});continue;
      }
      const targets=element.data.fields.injectElementDataList.filter(r=>!r.null).map(r=>{
        const target=nodes.get(`${r.assetPath}|${r.localId}`);
        if(!target) throw new Error('CN action layer target missing');
        return target;
      });
      if(partyOwn&&!targets.every(target=>target.source.type==='ConfigTChangePropertyElementParams'&&supportsCnNativeActorPropertySource(target))){
        unhandled.push({receiptId:receipt.id,index,sourceKey:ref.sourceKey,type:ref.type,reason:'source-all-hero-layer-payload-unimplemented'});continue;
      }
      // Repeated target references are preserved in the source; object inventory is unique.
      const recipients=heroOwn?heroRecipients():[receipt.actorId];
      for(const [recipientIndex,receiver]of recipients.entries())events.push({id:`${receipt.id}:own:${index}${partyOwn?`:hero:${receiver}`:''}`,build:catalog.build,actorId:receipt.actorId,
        nativeSkillId:receipt.nativeSkillId??(passive?receipt.passiveSkillId:scenario.actions.find(action=>action.id===receipt.actionId)?.skillId),
        actionId:receipt.actionId,timeMs:receipt.timeMs,sourceSequencePath:[...receipt.sourceSequencePath,index,...(partyOwn?[recipientIndex]:[])],
        ...(heroOwn?{targetEntityId:receiver}:{}),...(controllingOwn?controllingMetadata:{}),
        element,targets:[...new Set(targets)],formulas,selfHeroGrade:gradeByActor?.[receipt.actorId],
        sourceActorId:receipt.actorId,sourceHeroGrade:gradeByActor?.[receipt.actorId],
        randomSample:randomSource?sample():randomSamples?.[receipt.id]?.[index],
        targetRandomSamples:Object.fromEntries(fields.injectElementDataList.map((ref,targetIndex)=>{
          const target=nodes.get(`${ref.assetPath}|${ref.localId}`);
            return [targetIndex,['ConfigTChangePropertyElementParams','ConfigTStackElementParams','ConfigTBuffElementParams'].includes(target?.source.type)?
            randomSource?sample():binding.childRandomSamples?.[receipt.id]?.[index]?.[targetIndex]:undefined];
        }).filter(([,value])=>value!=null)),
        ...(randomSource?{randomSource:{...randomSource}}:{})});
    }
  }
  const pendingGrade=unhandled.filter(event=>event.receiptId?.startsWith('grade-initial:'));
  if(pendingGrade.length)throw new Error(`定弦初始化元素尚未接入：${pendingGrade.map(event=>`${event.type} ${event.sourceKey}`).join('；')}`);
  return {events,unhandled,dispels,skillIndexEvents,nativeSkillIndexApplications,commonMarkGains,windConsumeRequests,refundListenerApplications,lightConsumeRequests,lightMarkGains,lightAcquisitionConditions,actorPropertyEvents,buffSkillApplications,counterTriggerApplications,buffLifecycleCommands,sourceBuffAcquisitions,pendingBuffEffects,entryGradeConditions,nativeBuffApplications,nativePropertyApplications,nativeTriggerApplications,nativeAccumulatedApplications,nativeDispelApplications,nativeSpApplications,nativeHealingApplications,nativeShieldApplications,nativeActorDamageApplications,nativeCooldownApplications,nativeTrackGroupApplications,nativeInitialFilterApplications,nativeConsumePackApplications,nativeStackApplications,nativePlayerBuffApplications,nativePlayerTriggerApplications,nativeFxApplications,nativeAreaApplications,nativeTimedFilterApplications,nativeSpecialStackApplications,nativeFriendlyOverlaps,elementFilterJournal};
}

// LayerControlElement: function_1 admission; function_2 supplies injected
// layer count (5a3fdb0 / 5a401e0). Admission compares random > probability*10000,
// so even the zero-probability boundary must preserve the sampled value.
// positive Layers injection into a permanent Overlying counter Buff.
export function compileCnLayerInjections({scenario,events=[],actionExecutionPlan,immunityWindows=[],resolveProperty,commonMarkAcquisition=false,elementClock,effectTimeline,executeTeamProperty,fixedBattleReference}) {
  const commands=[],journal=[],commonMarkGains=[],buffApplications=[],seen=new Set();
  for(const event of events) {
    const {source,data}=event.element??{},fields=data?.fields;
    const params=fields?.formulaParams?.fields;
    if(event.build!==(scenario.build??'2160028')||!event.id||seen.has(event.id)||
        !scenario.actions.some(a=>a.id===event.actionId&&a.actorId===event.actorId)||
        !Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
        !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||
        !event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
        source?.type!=='ConfigTLayerControlElementParams'||!source.assetPath||typeof source.localId!=='string'||
        fields.injectType!==0||fields.intParams?.length||fields.injectElementList?.length||
        !Array.isArray(fields.injectElementDataList)||!params)
      throw new Error('CN layer injection requires ordered current native Layers source');
    seen.add(event.id);
    const provenance={actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
      sourceSequencePath:event.sourceSequencePath,layerControlSource:source,
      ...(event.targetEntityId?{targetEntityId:event.targetEntityId}:{})};
    const controller={...provenance,kind:'native-layer-control',elementId:fields.elementConfigId,
      sourceKey:`${source.assetPath}|${source.localId}`,layerTargets:fields.injectElementDataList.filter(ref=>!ref.null).map(ref=>{
        const target=event.targets?.find(node=>node.source.assetPath===ref.assetPath&&node.source.localId===ref.localId);
        return {sourceKey:`${ref.assetPath}|${ref.localId}`,elementId:target?.data.fields.elementConfigId,effectName:target?.data.fields.elementNameVS?.value};
      })};
    if(actionExecutionPlan?.actions?.some(a=>(a.actionId??a.id)===event.actionId&&a.execute===false)) {
      journal.push({...controller,id:event.id,applied:false,reason:'action-not-executed'});continue;
    }
    const evaluate=(id,parameters=params.formulaParamValues)=>{
      const program=event.formulas?.find(p=>p.id===id);
      if(!program||event.formulas.filter(p=>p.id===id).length!==1) throw new Error('CN layer formula missing or ambiguous');
      return evaluateCnNativeFormula({program,parameters,resolveProperty:item=>{
        if(item.typeInt===-1&&typeof resolveProperty==='function')return resolveProperty({item,event,parameters});
        if(item.typeInt!==-19||![1,3].includes(item.targetType)||item.prefix!==1||item.isFilter||item.customInt!==0)
          throw new Error('CN layer formula entity operand is not a bound hero grade');
        // An own receipt's native source is its verified owner. Keep the
        // source operand separate: a caller must not substitute target grade.
        const grade=item.targetType===1?event.selfHeroGrade:event.sourceHeroGrade;
        if(!Number.isInteger(grade)||grade<0||grade>6)
          throw new Error(`CN layer condition requires bound ${item.targetType===1?'self':'source'} hero grade`);
        return grade;
      }});
    };
    const condition=evaluate(params.function_1);
    if(!Number.isInteger(event.randomSample)||event.randomSample<0||event.randomSample>=10000)
      throw new Error('CN layer admission requires native random sample in [0,10000)');
    const admission=evaluateCnElementProbability({probability:condition.value,randomSample:event.randomSample});
    if(!admission.admitted) {
      journal.push({...controller,id:event.id,applied:false,reason:'condition',condition,randomSample:event.randomSample,
        randomSource:event.randomSource??{policy:'explicit-native-sample'}});continue;
    }
    const amount=evaluate(params.function_2);
    if(!Number.isSafeInteger(amount.value)||amount.value<=0) throw new Error('CN layer count requires supported positive integer');
    const commandStart=commands.length,gainStart=commonMarkGains.length,buffStart=buffApplications.length;
    let teamPropertyApplied=false;
    for(const [index,ref] of fields.injectElementDataList.entries()) {
      if(ref.null) continue;
      const target=event.targets?.find(o=>o.source.assetPath===ref.assetPath&&o.source.localId===ref.localId);
      const b=target?.data?.fields;
      if(!target||event.targets.filter(o=>o.source.assetPath===ref.assetPath&&o.source.localId===ref.localId).length!==1)
        throw new Error('CN layer destination source missing or ambiguous');
      const effectId=`cn-native-counter:${ref.assetPath}|${ref.localId}`;
      const sequence=[...event.sourceSequencePath,index];
      const immune=immunityWindows.find(w=>w.actorId===(event.targetEntityId??event.actorId)&&w.targetAsset===ref.assetPath&&w.targetLocalId===ref.localId&&
        (event.timeMs>w.startMs||event.timeMs===w.startMs&&compareSourceSequencePaths(sequence,w.startSourceSequencePath)>0)&&
        (event.timeMs<w.endMs||event.timeMs===w.endMs&&w.endSourceSequencePath&&compareSourceSequencePaths(sequence,w.endSourceSequencePath)<0));
      if(immune) {
        journal.push({...provenance,id:event.id,index,applied:false,reason:'immune-new-element',parentId:immune.parentId,
          sourceAsset:immune.sourceAsset,targetAsset:ref.assetPath,timeMs:event.timeMs,sourceSequencePath:sequence});
        continue;
      }
      if(target.source.type==='ConfigTChangePropertyElementParams') {
        const shared=executeTeamProperty?.({event,element:target,layerCount:amount.value,index});
        if(shared!=null){
          teamPropertyApplied||=shared;
          continue;
        }
        const liveBattleProperty=isCnLive35102511Build(scenario.build)&&fixedBattleReference?.battleActive&&
          [104001597,104001605].includes(b.elementConfigId);
        const property=compileCnNativeActorPropertyInjection({scenario,event:liveBattleProperty?{...event,fixedBattleReference}:event,
          element:target,layerCount:amount.value,index,evaluate,clock:elementClock,effectTimeline,
          ...(liveBattleProperty?{sourceExitReference:CN_LIVE_ACTOR_BATTLE_CLEAR_POLICY}:{})});
        if(property.command)commands.push(property.command);
        journal.push({...provenance,...property.journal});continue;
      }
      if(target.source.type==='ConfigTStackElementParams') {
        if(!commonMarkAcquisition)throw new Error('CN Stack layer destination requires the shared mark acquisition runtime');
        const common=resolveCnCommonStackSource(target),symbol=common?.element??'wind';
        if(common?.additionalHit||!common&&(target.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_750.asset'||target.source.localId!=='0'||
            b.elementConfigId!==750||b.combineType?.rawValue!==4||b.combineNumber!==5||b.baseIntParams?.[0]!==1||b.baseIntParams?.[1]!==5||
            b.hasAdditionalHit!==false||b.formulaParams?.fields?.function_1!==1||b.formulaParams.fields.formulaParamValues[6]!==10000))
          throw new Error('CN Stack layer destination source is not the bound wind resource');
        const randomSample=event.targetRandomSamples?.[index];
        if(!Number.isSafeInteger(randomSample)||randomSample<0||randomSample>=10000)
          throw new Error('CN Stack layer admission requires a separate source sample');
        // 5a40bdd sets child.numberLayers before injection. The native wind
        // Stack source's constant admission is 1; its actual inventory goes
        // through the existing shared-team mark compiler, not a Buff counter.
        commonMarkGains.push({id:`${event.id}:${index}:${symbol}`,element:symbol,amount:amount.value,actorId:event.actorId,actionId:event.actionId,
          timeMs:event.timeMs,sourceSequencePath:sequence,sourceIdentity:target.source,
          layerControlSource:source,randomSample});
        journal.push({...provenance,id:`${event.id}:${index}`,kind:'native-stack-layer-injection',element:'wind',elementId:750,
          actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:sequence,amount:amount.value,applied:true});
        continue;
      }
      if(elementClock&&target.source.type==='ConfigTBuffElementParams'&&(b.time>0||b.injectElementDataList?.length)){
        const randomSample=event.targetRandomSamples?.[index];
        if(!Number.isSafeInteger(randomSample))throw new Error('原生层数Buff需要独立来源采样');
        buffApplications.push({...event,id:`${event.id}:${index}:buff`,element:target,randomSample,layerCount:amount.value,
          sourceSequencePath:sequence,layerControlSource:source});
        journal.push({...provenance,id:event.id,index,kind:'native-layer-controlled-buff',elementId:b.elementConfigId,amount:amount.value,applied:true,
          sourceSequencePath:sequence});continue;
      }
      if(target.source.type!=='ConfigTBuffElementParams'||b.combineType?.rawValue!==4||b.time!==-1||
          !Number.isSafeInteger(b.combineNumber)||b.combineNumber<=0||b.elementEffectsList?.length||
          b.injectElementDataList?.length||b.conditionElements?.length)
        throw new Error('CN layer destination requires permanent native counter Buff');
      commands.push({id:`${event.id}:${index}`,effectId,effectName:b.elementNameVS?.value??String(b.elementConfigId),
        operation:'apply',timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,
        sourceActorId:event.actorId,sourceActionId:event.actionId,targetKind:'actor',targetId:event.actorId,
        stackMode:'stack',maxStacks:b.combineNumber,stackDelta:amount.value,
        sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
        confidence:'verified',trackingStatus:'applied',tags:['cn-native-counter'],modifiers:[],
        sourceSequencePath:sequence,sourceIdentity:{asset:source.assetPath,localId:source.localId,
          targetAsset:ref.assetPath,targetLocalId:ref.localId,sourceSequencePath:sequence,sameFrameVisibility:'strict-source-sequence'}});
    }
    journal.push({...controller,id:event.id,applied:teamPropertyApplied||commands.length>commandStart||commonMarkGains.length>gainStart||buffApplications.length>buffStart,condition,amount,randomSample:event.randomSample,
      randomSource:event.randomSource??{policy:'explicit-native-sample'}});
  }
  return {commands,journal,commonMarkGains,buffApplications};
}
