import {describeCnNativeProperty,formatCnNativePropertyDelta} from '../../data/cnBattlePropertyDisplay';
import {resolveCnChargeSkillCooldown} from '../mechanics/cnSkillCooldown';
import {resolveCnOwnedSkillLevel} from '../mechanics/cnSkillLevels';
import {CN_PRELOADED_OWNER_PROPERTY_POLICY} from '../mechanics/cnAutomaticLoadoutElements';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {projectCnSemanticMainSkillGroups,projectCnStableDamageIdentities,projectCnCompletionStops,projectCnFullReportActionCompletions,projectCnHandoffSourceContexts} from './cnActionCompletions';
import {NATIVE_OVERLYING_PAYLOAD_POLICY} from '../runtime/effectRuntimeTimeline';
import {projectCnFixedBossMetrics,sumCnAppliedTotals} from './projectCnFixedBossMetrics';
import {computeCnDamageAttribution} from './cnDamageAttribution';
import {projectCnTimelineOverlays,projectCnResourceCurves} from './cnTimelineOverlayProjection';
import {integerizeCnCombatValue} from '../mechanics/cnCombatCalculations';
import {projectCnHeroSpecialResources,projectCnStanceWindows} from './projectCnHeroSpecialResources';
import {resolveCnSpecialHitLabel} from '../../domain/cnSpecialHitLabels';

export function projectCnDamageCurve(source){
  const windowMs=source?.observationEndMs??source?.compilation?.scenario?.time?.durationMs??0;
  const rawDeltas=source?.deltas??source?.trace?.cnCombat?.threeValue?.runtimeDeltas??[];
  const hpDeltas=rawDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  let cumulativeDamage=0;
  const curve=[];
  const pushPoint=(timeMs,val)=>{
    const last=curve.at(-1);
    if(last&&last.timeMs===timeMs){last.cumulativeDamage=val;return;}
    curve.push({timeMs,cumulativeDamage:val});
  };
  if(!hpDeltas.length||hpDeltas[0].timeMs>0)pushPoint(0,0);
  for(const d of hpDeltas){
    cumulativeDamage+=Math.max(0,Number.isFinite(d.delta)?d.delta:0);
    pushPoint(d.timeMs,cumulativeDamage);
  }
  const total=cumulativeDamage;
  const dps=windowMs>0?total/(windowMs/1000):0;
  return {total,dps,windowMs,curve};
}

export function projectCnNonCriticalReference(source){
  return projectCnDamageCurve(source);
}

function deriveFallbackNonCriticalReference(report){
  const windowMs=report.observationEndMs??0;
  const snapByHit=new Map((report.snapshots??[]).filter(s=>s.trackKey==='enemyHpDamage').map(s=>[s.hitKey,s]));
  const hpDeltas=(report.deltas??[]).filter(d=>d.trackKey==='enemyHpDamage');
  let cumulativeDamage=0;
  const curve=[];
  const pushPoint=(timeMs,val)=>{
    const last=curve.at(-1);
    if(last&&last.timeMs===timeMs){last.cumulativeDamage=val;return;}
    curve.push({timeMs,cumulativeDamage:val});
  };
  if(!hpDeltas.length||hpDeltas[0].timeMs>0)pushPoint(0,0);
  for(const d of hpDeltas){
    let nonCrit=Math.max(0,Number.isFinite(d.delta)?d.delta:0);
    const snap=snapByHit.get(d.hitKey);
    const trace=snap?.calculationTrace??[];
    const critIdx=trace.findIndex(t=>t.name==='ordinary-critical');
    if(critIdx>0&&nonCrit>0){
      const prevVal=trace[critIdx-1]?.value;
      const critVal=trace[critIdx]?.value;
      if(Number.isFinite(prevVal)&&prevVal>0&&Number.isFinite(critVal)&&critVal>prevVal){
        const mult=critVal/prevVal;
        if(mult>1)nonCrit=integerizeCnCombatValue(nonCrit/mult);
      }
    }
    cumulativeDamage+=nonCrit;
    pushPoint(d.timeMs,cumulativeDamage);
  }
  const total=cumulativeDamage;
  const dps=windowMs>0?total/(windowMs/1000):0;
  return {total,dps,windowMs,curve};
}
const pick=(value,keys)=>Object.fromEntries(keys.filter(k=>value?.[k]!==undefined).map(k=>[k,value[k]]));
const eventKeys=['id','eventId','hitKey','actionId','actorId','sourceActionId','parentId','receiptId','elementId','element','targetId','timeMs','endMs','sourceSequencePath','kind','operation','reason','status','sourceKey','type','ordinal','index','before','after','consumed','count','amount','admitted','valueRaw','grade','elapsedSeconds','triggered','listenerId','skillId','formIndex','executionStatus','layerCount','layerControlSource','layerEvaluation','elementIds','policy','serverReceiptObserved','calculationPhase','affectsTriggeringOutput','damageElementId','eventType','passed','trigger','sourcePolicy','slot','baseSkillId','expiresAtMs','durationMs','phase','stepMs','totalSeconds'];
const event=value=>({...pick(value,eventKeys),...pick(value,['entityId','characterId','playerControl','switchRequestId','applied','declared','randomSample','effectName','sourceEffectName','attributeId','parentElementId','acquisitionKind','combineType','presentationKind','presentationRendered','numericalSideEffects','controllingActorId','allLayers','ownDeadRemove','recentElementId','comparisonPassed','comparisonCount','candidates','selectedElementId','recordPolicy','recordPlayerResonance','sourceSpecialElementId','causedByHitKey']),...(value?.storageScope?{storageScope:value.storageScope}:{}),...(value?.lifecycleApplied!=null?{lifecycleApplied:value.lifecycleApplied}:{}),...(value?.evaluation?{conditionValue:value.evaluation.value}:{}),
  ...pick(value,['damageType','damageElementalType','damageSkillId','skillTags','selfEntityId','sourceEntityId','sourceListenerId','admissionCondition','targetSlot',
    'slotPolicy','timeTrigger','listenerOpenedAtMs','listenerEndMs','nativeAcquisition','nativeMarkerEvent','nativeDamageChainEvent','nativeDefeat','teamProperty','teamBuff','teamSpCopy','stackAfter','delivery','holderActorId','holderControlled','holderInField','shieldInstanceId']),
  ...pick(value,['attackerEntityId','executorEntityId','creatorEntityId','ownerActorId','independentInstanceId','sourceActorId','receiverActorId',
    'healerEntityId','healerEntityKind','healingReceiverKind','receiverEntityId','nativeSkillId','healingSkillId','elementSource']),
  ...pick(value,['sourceAreaInstanceId','areaGeometryPolicy','targetIds','checkOrdinal','geometryObserved']),
  ...pick(value,['targetInSkill','logicalStatePolicy','eventElementId','nativeLossPhase','skillSlot']),
  ...pick(value,['nativeBehaviorWindow','immunityTagIds','dispelExisting','presentationUnitId']),
  ...(value?.kind==='native-timed-type-filter'?pick(value,['nativePetCastId','nativePetInstanceId','immunityElementTypes']):{}),
  ...(value?.nativePetCastId&&(value.kind==='native-accumulated-consume'||value.receiverPolicy==='source-ruby-grade-consume')?
    pick(value,['nativePetCastId','nativePetInstanceId','nativePetBulletInstanceId']):{}),
  ...pick(value,['layerTargets']),
  ...(value?.kind==='native-player-heal-execution'?pick(value,['appliedHealing']):{}),
  ...(['native-source-exit-property-clear','native-behavior-element-free','native-owned-property-remove','native-owned-buff-remove'].includes(value?.kind)?
    pick(value,['clearTrigger','sourceActorId']):{}),
  ...(['native-friendly-overlap','native-item-friendly-overlap'].includes(value?.kind)?{...pick(value,['targetEntityIds','targetEntityInstanceIds','entityContacts','bossAdmitted','box','sourceEmitterInstanceId','nativeSkillId']),
    ...(value.reference?{reference:structuredClone(value.reference)}:{})}:{}),
  ...(['native-mutually-exclusive-buff-replaced','native-mutually-exclusive-buff-rejected'].includes(value?.kind)?
    pick(value,['previousNativeEndTimeSeconds','nativeEndTimeSeconds']):{}),
  ...(value?.kind==='native-team-buff-application'&&value.receiverPolicy==='source-coffin-own-player-reference'?
    pick(value,['instructionSourceKey','summonedItemInstanceId']):{}),
  ...(value?.listenerPolicy==='source-owner-element-event-main-skill-cast-reference'?pick(value,['conditionMode','conditionElementIds']):{}),
  ...pick(value,['configuredDurationMs','deferredSkillIds','deferredSustainElementId','executionDeferred']),
  ...pick(value,['nativePassiveCastId','triggerSourceActorId','triggerTargetActorId','listenerPolicy','mainSkillInterrupted','loadPolicy',
    'stopPolicy','termination','stoppedAtMs','startedAtMs','stopSourceSequencePath','finalFrame','observationIncomplete','hostPhaseObserved']),
  ...(value?.admission?{admission:{...pick(value.admission,['admitted','randomSample','randomSource']),
    probability:value.admission.evaluation?.value??value.admission.probability,formulaId:value.admission.evaluation?.formulaId,
    ...pick(value.admission,['probabilityQ16','thresholdQ16'])}}:{}),
  ...pick(value,['targetEntityId','levelBinding','destroyCount','removedLayers','remaining','filteredByElementId','nativeSkillId','fieldExitReference','pendingReason','affectsActorFreeze','freezeFrameCount','freezeElementIds']),
  ...(value?.contactAdmission?{contactAdmission:pick(value.contactAdmission,['eligible','pending','status','policy','geometryObserved','reason','pendingReason','evidenceGap','expectedTargetId','admittedTargetId','localFrame'])}:{}),
  ...(value?.lifetime?{lifetime:structuredClone(value.lifetime)}:{}),...(value?.lifetimeReference?{lifetimeReference:structuredClone(value.lifetimeReference)}:{}),
  ...(value?.kind==='native-source-player-shield'&&value.nativeCombineType===4?
    pick(value,['targetActorId','nativeCombineType','sourceCombineNumber','requestedAddition','addedAmount','maximum','capacity','maximumFormula']):{}),
  ...(value?.kind==='native-source-player-shield-transfer'?pick(value,['targetActorId','oldShieldId','newShieldId']):{}),
  ...(value?.kind==='native-source-shield'&&value.nativePetCastId?
    pick(value,['nativePetCastId','nativePetInstanceId','nativeShieldInstanceId','capacity','propertyValues']):{}),
  ...(value?.elementalCondition?pick(value,['nativePetCastId','nativePetInstanceId','elementalCondition']):{}),
  ...(value?.nativePetDamage?pick(value,['nativePetCastId','nativePetInstanceId','nativePetDamage','conditionSkillIds']):{}),
  ...(['native-pet-before-element','native-pet-hp-on-acquire'].includes(value?.kind)?pick(value,['nativePetCastId','nativePetInstanceId']):{}),
  ...pick(value,['layerPolicy','sourceDispelCount','triggerCount','maxStacks','instanceId','skillLevel','executionPending','resourceCallbackObserved','geometryObserved','properties','fromActorId','inheritType','blocked','hp','maxHp','checks','attempted',
    'counted','consumedCount','totalCount','credit','controlledActorId','causedByConsumptionId','consumingActorId','consumingActionId',
    'calculationCondition','conditionElementId','beforeHp','causedByActionId','receiverPolicy',
    'nativeElementEventId','holderEntityId','holderKind','sourceActorId','holderOnField','holderAlive','replicationPolicy','elementTimeSeconds','elementTypes'])});

export const projectCnControlBindings=actions=>actions.map(action=>({actionId:action.id,actorId:action.actorId,skillId:action.skillId,
  controlId:action.source?.controlId??null,legacySubSkillId:action.source?.skill?.subSkillId??null,
  policy:action.source?.controlLookup?.policy??'source-bound-control-definition'}));

function projectCnPetTerrainDeployments({contacts,spawns,stops,friendlyContacts}){
  const firstContacts=new Map();
  for(const contact of contacts)if(contact.nativePetInstanceId&&!firstContacts.has(contact.bulletInstanceId))
    firstContacts.set(contact.bulletInstanceId,contact);
  if(firstContacts.size===0)return [];
  const stopById=new Map(stops.map(stop=>[stop.bulletInstanceId,stop]));
  const childrenByParent=new Map();
  for(const spawn of spawns)if(spawn.parentBulletInstanceId&&spawn.nativePetInstanceId){
    const children=childrenByParent.get(spawn.parentBulletInstanceId)??[];
    children.push(spawn);
    childrenByParent.set(spawn.parentBulletInstanceId,children);
  }
  const descendants=parentId=>(childrenByParent.get(parentId)??[]).flatMap(child=>[child,...descendants(child.instanceId)]);
  return [...firstContacts.values()].map(contact=>{
    const children=descendants(contact.bulletInstanceId).map(child=>{
      const stop=stopById.get(child.instanceId);
      return {...pick(child,['bulletId','instanceId','parentBulletInstanceId','bornTimeMs']),
        stoppedAtMs:stop?.timeMs??null,stopCause:stop?.stopCause??null,
        bound:child.birthTimePending===false&&child.poseBindingPending===false};
    });
    const childIds=new Set(children.map(child=>child.instanceId));
    const receivers=[...new Set(friendlyContacts.filter(row=>childIds.has(row.nativePetBulletInstanceId)).map(row=>row.targetId))];
    const stop=stopById.get(contact.bulletInstanceId);
    const resolved=stop?.timeMs===contact.timeMs&&stop.stopCause==='terrain'&&children.length>0&&
      children.every(child=>child.bound&&child.stoppedAtMs!=null);
    return {...pick(contact,['nativePetInstanceId','nativePetCastId','bulletInstanceId','bulletId','timeMs']),
      children,receivers,resolved};
  });
}

function projectPostHpPropertyExpiries(journal,timeline,observationEndMs){
  const key=(target,source,path)=>`${target}|${source}|${(path??[]).join('.')}`;
  const applications=new Map(journal.filter(row=>row.kind==='native-property-layer-injection'&&row.applied&&
    row.recordPolicy==='source-after-hp-property-injection').map(row=>[
      key(row.targetEntityId??row.actorId,row.sourceKey,row.sourceSequencePath),row]));
  const ends=new Set(journal.filter(row=>row.kind==='native-element-expiry'&&row.applied)
    .map(row=>`${row.targetEntityId??row.actorId}|${row.elementId}|${row.timeMs}`)),rows=[];
  for(const expired of timeline.events??[]){
    if(expired.type!=='EFFECT_EXPIRED'||expired.stackAfter!==0||expired.timeMs>observationEndMs)continue;
    const identity=expired.sourceIdentity,source=identity?`${identity.targetAsset??identity.asset}|${identity.targetLocalId??identity.localId}`:null;
    const application=applications.get(key(expired.targetId,source,expired.sourceSequencePath));if(!application)continue;
    const end=`${expired.targetId}|${application.elementId}|${expired.timeMs}`;if(ends.has(end))continue;ends.add(end);
    rows.push({id:expired.eventId,kind:'native-element-expiry',actorId:application.actorId,actionId:application.actionId,
      targetEntityId:expired.targetId,elementId:application.elementId,sourceKey:application.sourceKey,timeMs:expired.timeMs,
      sourceSequencePath:expired.sourceSequencePath,applied:true,recordPolicy:'source-effect-runtime-expired-projection',
      sourceListenerId:application.sourceListenerId,causedByHitKey:application.causedByHitKey});
  }
  return rows;
}

export function projectCnNormalInputGestures({scenario}){
  return (scenario.cnTriggeredSkillDerivations??[]).filter(d=>d.triggerPhase==='input-press')
    .map(d=>({actionId:d.semanticActionId,pressActionId:d.actionId,actorId:d.actorId,skillId:d.skillId,formIndex:d.formIndex,
      timeMs:d.timeMs,...structuredClone(d.inputGesture)}));
}

export function projectCnTriggeredSkillGroups({scenario,lifecycles=[]}){
  return projectCnSemanticMainSkillGroups({scenario,lifecycles});
}

export function projectCnTriggeredSkillFragments({scenario,lifecycles=[]}){
  return (scenario.cnTriggeredSkillDerivations??[]).filter(d=>d.interruptedSemanticActionId&&d.interruptedSemanticActionId!==d.semanticActionId).map(d=>{
    const action=scenario.actions.find(action=>action.id===d.actionId),origin=scenario.actions.find(action=>action.id===d.semanticActionId);
    const life=lifecycles.find(life=>life.actionId===d.actionId);
    return {actionId:action.id,sourceInputActionId:d.semanticActionId,interruptedActionId:d.sourceActionId,
      characterId:action.actor.characterId,inputSkillId:origin.requestedSkillId??origin.skillId,skillId:action.skillId,
      startMs:action.startMs,stoppedAtMs:life?.stoppedAtMs??null,policy:'source-triggered-main-fragment'};
  });
}

export const projectCnSummonedItems=journal=>(journal??[]).filter(entry=>entry.kind==='summoned-item-cast').map(entry=>pick(entry,
  ['id','instanceId','actorId','actionId','skillId','skillLevel','sourceSkillId','unitId','timeMs','sourceKey','sourceSequencePath',
    'expiresAtMs','destroyedAtMs','destructionReason','counterId','counterType','capacity','clockPolicy','hostPhaseObserved','policy',
    'attributeSnapshotPolicy','attributeSnapshot','finalFrame','playerStopped','playerStoppedAtMs','observationIncomplete','capacityDeathSkillPending',
    'nativeAgent','receiverPolicy','geometryObserved','followTarget','broadcastDeathPolicy','motionReference','motionJournal','finalPose','lifecyclePending','lifecycleEvidence',
    'releasedAtMs','releaseSourceSequencePath','friendlyPlacementReference','summonLifetimeReference','origin','level','attributeOverrides','graphDestroyAtMs']));

export function projectCnTeamSwitches(scenario){
  const team=scenario.cnTeamSwitchState;
  if(!team)return null;
  return {policy:team.policy,foregroundWindows:structuredClone(team.controlTimeline.intervals),
    initialActorId:team.controlTimeline.initialActor?.actorId??null,
    releases:team.releases.map(release=>({...release,characterName:team.state.roster.find(member=>member.actorId===release.actorId)?.displayName,
      actualStartMs:scenario.actions.find(action=>action.id===release.actionId)?.startMs??null})),
    requests:team.state.requests.map(request=>pick(request,['id','timeMs','accepted','reason','sourceActorId','targetActorId'])),
    hostPhaseObserved:false};
}

const elementIdFromSourceIdentity=identity=>{
  if(!identity)return null;
  if(Number.isSafeInteger(identity.elementConfigId))return identity.elementConfigId;
  if(Number.isSafeInteger(identity.elementId))return identity.elementId;
  const match=/ast_(\d+)\.asset$/i.exec(identity.asset??identity.targetAsset??'');
  return match?Number(match[1]):null;
};

const elementIdFromEffectEvent=(event,sourceIdentity)=>{
  const fromIdentity=elementIdFromSourceIdentity(sourceIdentity);
  if(fromIdentity!=null)return fromIdentity;
  const markMatch=/^cn-mark-container:(\d+)$/.exec(String(event?.effectId??''));
  if(markMatch)return Number(markMatch[1]);
  const assetMatch=/ast_(\d+)\.asset/i.exec(String(event?.effectId??event?.instanceKey??''));
  return assetMatch?Number(assetMatch[1]):null;
};

const isCalculatorProxyMarkEvent=e=>Boolean(
  (typeof e?.effectId==='string'&&/^cn-mark:[^:]+:(?:holding|consumed(?::|$))/.test(e.effectId))||
  ((e?.sourceStatus??e?.after?.sourceStatus)==='verified-tuning-mark-generated'&&
    String(e?.effectId??'').startsWith('cn-mark:'))
);

function projectCnBuffLifecycles({effectTimeline,observationEndMs,petRuntime,nativeLoadoutExpiries}){
  const events=[];
  const openIntervalSeqByKey=new Map();
  const petById=new Map((petRuntime?.instances??[]).map(inst=>[inst.instanceId,inst]));
  for(const e of effectTimeline?.events??[]){
    if(!e||e.timeMs>observationEndMs)continue;
    if(isCalculatorProxyMarkEvent(e))continue;
    if(!['EFFECT_APPLIED','EFFECT_INHERITED','EFFECT_REFRESHED','EFFECT_REMOVED','EFFECT_EXPIRED'].includes(e.type))continue;
    const baseInstanceKey=e.instanceKey||`${e.targetKind??'unknown'}|${e.targetId??'unknown'}|${e.effectId??'unknown'}`;
    let seq=openIntervalSeqByKey.get(baseInstanceKey)??0;
    let operation=null;
    const sourceIdentity=e.sourceIdentity??e.after?.sourceIdentity??e.before?.sourceIdentity??null;
    if(e.type==='EFFECT_APPLIED'||e.type==='EFFECT_INHERITED'){
      seq+=1;
      openIntervalSeqByKey.set(baseInstanceKey,seq);
      operation='apply';
    }else if(e.type==='EFFECT_REFRESHED'){
      if(seq===0){seq=1;openIntervalSeqByKey.set(baseInstanceKey,seq);}
      operation=(e.stackAfter??0)>(e.stackBefore??0)?'stack':'refresh';
    }else if(e.type==='EFFECT_EXPIRED'){
      if(seq===0){seq=1;openIntervalSeqByKey.set(baseInstanceKey,seq);}
      operation='expiry';
    }else if(e.type==='EFFECT_REMOVED'){
      if(seq===0){seq=1;openIntervalSeqByKey.set(baseInstanceKey,seq);}
      const isConsumeContainerExpiry=Boolean(
        typeof e.effectId==='string'&&
        e.effectId.startsWith('cn-mark-container:')&&
        e.commandId===`cn-mark:${e.effectId.slice('cn-mark-container:'.length)}:container:expire`&&
        Number.isFinite(sourceIdentity?.elementLifetime?.expiresAtMs)&&
        e.timeMs===sourceIdentity.elementLifetime.expiresAtMs
      );
      const isLifetimeExpiry=sourceIdentity?.targetRemovalReason==='source-lifetime'||
        isConsumeContainerExpiry||
        nativeLoadoutExpiries.has(`${e.targetId}|${e.effectId}|${e.timeMs}`)||
        Boolean(sourceIdentity?.nativeLoadoutPolicy&&nativeLoadoutExpiries.has(`${e.targetId}|${sourceIdentity.ownedParentEffectId}|${e.timeMs}`));
      operation=isLifetimeExpiry?'expiry':'remove';
    }
    const elementId=elementIdFromEffectEvent(e,sourceIdentity);
    const rawTargetId=e.targetId??e.after?.targetId??e.before?.targetId??null;
    const petInst=petById.get(rawTargetId)??null;
    const targetKind=e.targetKind??e.after?.targetKind??e.before?.targetKind??(petInst?'kibo':null);
    const exposedType=operation==='expiry'&&e.type==='EFFECT_REMOVED'?'EFFECT_EXPIRED':e.type;
    events.push({
      eventId:e.eventId??null,
      timeMs:e.timeMs,
      operation,
      type:exposedType,
      ...(operation==='expiry'&&e.type==='EFFECT_REMOVED'?{sourceEventType:e.type}:{}),
      elementId,
      effectId:e.effectId??null,
      effectName:e.effectName??null,
      instanceId:`${baseInstanceKey}|interval:${seq}`,
      instanceKey:baseInstanceKey,
      targetKind,
      targetId:rawTargetId,
      ...(petInst?{ownerActorId:petInst.ownerActorId,petId:petInst.petId}:{}),
      targetName:e.targetName??petInst?.name??null,
      sourceActorId:e.sourceActorId??e.actorId??sourceIdentity?.sourceActorId??null,
      actorId:e.actorId??e.sourceActorId??null,
      actionId:e.actionId??sourceIdentity?.sourceActionId??null,
      stackBefore:e.stackBefore??null,
      stackAfter:e.stackAfter??null,
      appliedToCalculators:Boolean(e.appliedToCalculators),
      ...(e.sourceSequencePath?.length?{sourceSequencePath:e.sourceSequencePath}:{}),
      ...(sourceIdentity?{sourceIdentity:pick(sourceIdentity,['elementConfigId','skillId','asset','nativeLoadoutPolicy','nativePetCastId','nativePetInstanceId','targetRemovalReason','elementLifetime'])}:{}),
    });
  }
  return events;
}

const extractHitTraceDiagnostics=({snapshot,delta,petSource,actionSkillId,petCastSkillId})=>{
  const trace=snapshot?.runtimeCalculatorInvocation?.output?.calculationTrace??[];
  const tagStep=trace.find(t=>t.name==='source-property-tags');
  const formulaStep=trace.find(t=>t.name==='native-base-formula');
  const ordinaryCrit=trace.find(t=>t.name==='source-ordinary-critical');
  const sourceIdentity=(petSource||tagStep?.sourceIdentity||tagStep?.tags)
    ?{...(petSource??{}),...(tagStep?.sourceIdentity??{}),...(tagStep?.tags?{tags:[...tagStep.tags]}:{})}
    :null;
  const elementId=elementIdFromSourceIdentity(sourceIdentity)??delta?.valueSource?.sourceIds?.elementConfigIds?.[0]??null;
  const skillId=sourceIdentity?.skillId??petCastSkillId??actionSkillId??null;
  const stepValue=name=>trace.find(t=>t.name===name)?.value??null;
  const trackKey=snapshot?.trackKey??delta?.trackKey;
  const compactTrace=trace.map(t=>t.name==='native-base-formula'
    ?{name:t.name,formulaId:t.formulaId,value:t.value,diagnostics:structuredClone(t.diagnostics??[]),
      ...(t.skillMultiplierAvailability?{skillMultiplierAvailability:t.skillMultiplierAvailability}:{}),
      ...(t.skillMultiplierBasisPoints!=null?{skillMultiplierBasisPoints:t.skillMultiplierBasisPoints}:{}),
      ...(t.skillMultiplierRatio!=null?{skillMultiplierRatio:t.skillMultiplierRatio}:{}),
      ...(t.skillMultiplierReason?{skillMultiplierReason:t.skillMultiplierReason}:{}),
      ...(t.bucketInputs?{bucketInputs:structuredClone(t.bucketInputs)}:{}),
      ...(t.stepContext?{stepContext:structuredClone(t.stepContext)}:{})}
    :structuredClone(t));
  const calculationBreakdown=trackKey==='enemyHpDamage'&&trace.length?{
    nativeBaseFormula:formulaStep?{formulaId:formulaStep.formulaId,value:formulaStep.value,diagnostics:structuredClone(formulaStep.diagnostics??[])}:null,
    baseMinimum:stepValue('base-minimum'),
    world:stepValue('world'),
    unifiedDefense:stepValue('unified-defense'),
    element:stepValue('element'),
    general:stepValue('general'),
    mastery:stepValue('mastery'),
    hitLocation:stepValue('hit-location'),
    ordinaryCritical:stepValue('ordinary-critical'),
    ordinaryCriticalDecision:ordinaryCrit?(() => { const {name,...rest}=ordinaryCrit; return structuredClone(rest); })():null,
    hpLevelPressure:stepValue('hp-level-pressure'),
    restraint:stepValue('restraint'),
    break:stepValue('break'),
    postMinimum:stepValue('post-minimum'),
    miscellaneous:stepValue('miscellaneous'),
    propertyTags:tagStep?{tags:[...(tagStep.tags??[])],scope:tagStep.scope}:null,
  }:null;
  return {
    sourceIdentity,
    elementId,
    skillId,
    targetId:snapshot?.targetEnemyId??null,
    critical:ordinaryCrit?Boolean(ordinaryCrit.critical):trackKey==='enemyHpDamage'&&trace.some(t=>t.name==='ordinary-critical')?false:null,
    calculationBreakdown,
    calculationTrace:compactTrace,
  };
};

function resolveCnCriticalConfiguration(result, options = null) {
  const explicit = options?.criticalConfiguration;
  if (explicit && ['none', 'seed', 'expected'].includes(explicit.critMode)) {
    const mode = explicit.critMode === 'expected' ? 2 : explicit.critMode === 'seed' ? 1 : 0;
    const seed = explicit.critMode === 'seed' && Number.isSafeInteger(explicit.seed) ? explicit.seed : null;
    return {
      mode,
      critMode: explicit.critMode,
      seed,
      policy: explicit.policy ?? (mode === 2 ? 'expected-critical-reference' : mode === 1 ? 'native-random-sample' : 'non-critical-reference'),
      source: explicit.source ?? 'options',
    };
  }
  const actors = result?.compilation?.scenario?.actors ?? result?.compilation?.scenario?.sourceProject?.actors ?? [];
  let hasExpected = false;
  let hasSeed = false;
  let seedValue = null;
  let hasNonCritical = false;
  for (const actor of actors) {
    const policy = actor?.loadoutCriticalPolicy;
    if (policy === 'expected-critical-reference') {
      hasExpected = true;
    } else if (policy === 'native-random-sample') {
      hasSeed = true;
      if (seedValue == null && Number.isSafeInteger(actor.ordinaryCriticalSeed)) {
        seedValue = actor.ordinaryCriticalSeed;
      }
    } else if (policy === 'non-critical-reference') {
      hasNonCritical = true;
    }
  }
  if (hasExpected) {
    return { mode: 2, critMode: 'expected', seed: null, policy: 'expected-critical-reference', source: 'scenario-actors' };
  }
  if (hasSeed) {
    return { mode: 1, critMode: 'seed', seed: seedValue, policy: 'native-random-sample', source: 'scenario-actors' };
  }
  if (hasNonCritical) {
    return { mode: 0, critMode: 'none', seed: null, policy: 'non-critical-reference', source: 'scenario-actors' };
  }
  return null;
}

function attachTimelineProjections(report,result,options) {
  report.timelineOverlays=projectCnTimelineOverlays(report,{
    timelineCooldownReview:result.simulation?.timelineCooldownReview,
    effectTimeline:result.simulation?.effectTimeline,
    groundDodge:result.simulation?.cnActionProgramRuns?.groundDodge,
  });
  report.resourceCurves=projectCnResourceCurves(report,{
    runtimeStateSnapshots:result.simulation?.threeValueRuntimeProjection?.runtimeStateSnapshots,
    teamSlots:options.teamSlots,
  });
  report.damageCurve=projectCnDamageCurve(report);
}

function projectCnTimelineEffects(result,cn,petRuntime,isLoadoutEffect,nativeLoadoutExpiries) {
  return {
    wind:(cn.cnWindMarkGains?.journal??[]).map(event),
    light:(cn.cnLightConsumptions?.journal??[]).map(event),
    cooldownModifications:structuredClone(cn.cnCooldownModifications??[]),
    ownSpRecovery:structuredClone(cn.cnOwnSpRecovery??[]),
    commonMarks:(cn.cnCommonMarkAcquisitions??[]).map(event),
    commonMarkContainers:result.simulation.effectTimeline.events.filter(e=>e.effectId?.startsWith('cn-mark-container:')&&
      e.timeMs<=result.compilation.scenario.time.durationMs).map(e=>({...pick(e,['eventId','actionId','actorId','timeMs','sourceSequencePath','type','targetId','stackAfter']),
        elementId:e.sourceIdentity?.elementConfigId})),
    buffLifecycles:projectCnBuffLifecycles({
      effectTimeline:result.simulation.effectTimeline,
      observationEndMs:result.compilation.scenario.time.durationMs,
      petRuntime,
      nativeLoadoutExpiries,
    }),
    loadoutLifecycle:result.simulation.effectTimeline.events.filter(e=>isLoadoutEffect(e)&&e.timeMs<=result.compilation.scenario.time.durationMs)
      .map(e=>({...pick(e,['eventId','actionId','actorId','targetId','targetKind','timeMs','type','effectId','effectName','stackBefore','stackAfter',
        'sourceSequencePath','ownership','modifiers','sourceIdentity','appliedToCalculators']),
          ...(e.type==='EFFECT_REFRESHED'&&e.after?.sourceIdentity?.stackPayloadPolicy===NATIVE_OVERLYING_PAYLOAD_POLICY?{activeStack:{
            sourceActorId:e.after.sourceActorId,skillLevel:e.after.sourceIdentity.skillLevel,modifiers:e.after.modifiers,
            expiresAtMs:e.after.sourceIdentity.elementLifetime?.expiresAtMs??e.after.expiresAtMs}}:{}),
         ...(e.type==='EFFECT_REMOVED'&&(e.sourceIdentity?.targetRemovalReason==='source-lifetime'||
           nativeLoadoutExpiries.has(`${e.targetId}|${e.effectId}|${e.timeMs}`)||
          e.sourceIdentity?.nativeLoadoutPolicy&&nativeLoadoutExpiries.has(`${e.targetId}|${e.sourceIdentity.ownedParentEffectId}|${e.timeMs}`))?
          {type:'EFFECT_EXPIRED',sourceEventType:e.type}:{} )})),
  };
}

export function createCnResultReport(result,inputPath,options={}) {
  const cn=result.trace.cnCombat,states=cn.threeValue;
  const petRuntime=cn.cnActionProgramRuns?.nativePetCommands;
  const {scenario}=result.compilation;
  const {editFast=false}=options;
  const observationEndMs=scenario.time?.durationMs;
  const targetEnemyPreset=scenario.sourceProject?.metadata?.targetEnemyPreset;
  const layerJournal=cn.cnLayerInjections??[];
  const playerSwitchState=cn.cnActionProgramRuns?.playerSwitchState;
  const stanceWindows=projectCnStanceWindows(scenario,cn.cnBuffSkillIndices?.elementWindows);
  const specialResources=projectCnHeroSpecialResources(scenario,cn.cnNativeCounters);
  const actions=scenario.actions.map(a=>pick(a,['id','actorId','skillId','skillLevel','startMs','endMs','durationMs']));
  const mainSkillLifecycles=structuredClone(cn.cnActionProgramRuns?.mainSkillLifecycles??[]);
  const triggeredSkillGroups=projectCnTriggeredSkillGroups({scenario,lifecycles:mainSkillLifecycles});
  const triggeredSkillFragments=projectCnTriggeredSkillFragments({scenario,lifecycles:mainSkillLifecycles});
  const chargingInputs=structuredClone(cn.cnActionBridges?.chargingPlans??[]);
  const normalInputGestures=projectCnNormalInputGestures({scenario});
  const teamSwitches=projectCnTeamSwitches(scenario);
  const playerSwitchExits=cn.cnActionProgramRuns?.playerSwitchExits?structuredClone(cn.cnActionProgramRuns.playerSwitchExits):null;
  const windowMs=options.requestedWindowMs;
  const sharedSkillProperty=e=>['source-skill-property-graph-reference','source-fixed-boss-effect-graph-reference'].includes(e.sourceIdentity?.nativeLoadoutPolicy)&&
    (e.sourceIdentity.nativeBeforeSkillEffectsEventId||e.sourceIdentity.nativeAfterSkillEffectsEventId||
      e.sourceIdentity.timeTrigger?.policy==='source-companion-time-loop-property-reference');
  const isLoadoutEffect=e=>e.effectId?.startsWith('cn-equipment:')||sharedSkillProperty(e)||
    e.sourceIdentity?.nativeLoadoutPolicy===CN_PRELOADED_OWNER_PROPERTY_POLICY||
    e.sourceIdentity?.nativeLoadoutPolicy==='source-after-heal-effect-graph-reference'&&!!e.sourceIdentity.nativeAfterHealEventId||
    e.sourceIdentity?.nativeLoadoutPolicy==='source-switch-enter-property-graph-reference'&&!!e.sourceIdentity.nativeSwitchEventId||
    e.sourceIdentity?.nativeLoadoutPolicy==='source-after-element-get-property-reference'&&!!e.sourceIdentity.nativeElementEventId||
    e.sourceIdentity?.nativeLoadoutPolicy==='source-before-critical-property-reference'&&!!e.sourceIdentity.nativeBeforeCriticalEventId||
    e.sourceIdentity?.nativeLoadoutPolicy==='source-owner-damage-property-graph-reference'&&!!e.sourceIdentity.nativeDamagePropertyEventId||
    e.sourceIdentity?.nativeLoadoutPolicy==='source-owner-time-loop-target-break-reference'&&!!e.sourceIdentity.nativeTargetBreakEventId||
    ['source-self-owned-buff-before-skill-reference','source-after-damage-self-property-reference','source-self-owned-buff-after-damage-reference','source-before-damage-self-property-reference','source-before-damage-party-property-reference','source-before-skill-party-effects-reference','source-before-skill-self-property-reference','source-after-skill-party-effects-reference','source-controlled-hero-shared-consume-reference','source-timed-owner-damage-window-reference','source-timed-owner-property-reference','source-owner-acquisition-property-reference','source-owner-marker-consumption-reference','source-owner-damage-chain-reference','source-fixed-battle-owner-property-reference'].includes(e.sourceIdentity?.nativeLoadoutPolicy)&&
    e.sourceIdentity.nativeDurationMs!==undefined;
  const nativeLoadoutExpiries=new Set(layerJournal.filter(e=>e.kind==='native-element-expiry'&&e.applied&&e.sourceKey)
    .map(e=>`${e.targetEntityId??e.actorId}|${e.sourceKey}|${e.timeMs}`));
  const totals=Object.fromEntries(['enemyHpDamage','enemyToughnessDamage','selfEnergyChange'].map(track=>[track,
    states.runtimeDeltas.filter(d=>d.trackKey===track).reduce((sum,d)=>sum+d.delta,0)]));
  const appliedTotals=sumCnAppliedTotals(states.snapshots);
  const fixedBossMetrics=projectCnFixedBossMetrics(result.compilation.scenario,states,{programs:cn.cnActionProgramRuns,
    requestedWindows:Number.isSafeInteger(windowMs)&&windowMs>0?[windowMs]:[]});
  const timelineEffects=projectCnTimelineEffects(result,cn,petRuntime,isLoadoutEffect,nativeLoadoutExpiries);
  if(editFast){
    // Raw runtime rows provide the curve evidence, without cloning traces or
    // constructing the full snapshot, effects and provenance audit tables.
    const timelineInput={observationEndMs,stanceWindows,specialResources,actions,targetEnemyPreset,
      playerSwitchState,nativePets:petRuntime,targetWeakBreak:cn.cnActionProgramRuns?.targetWeakBreak,
      cooldownReadiness:cn.cnCooldownReadiness,effects:timelineEffects,
      snapshots:states.snapshots,deltas:states.runtimeDeltas};
    attachTimelineProjections(timelineInput,result,options);
    const rawPlanningAdapter=scenario.sourceProject?.metadata?.planningAdapter;
    const executedSkillIds=rawPlanningAdapter?.actionPresentations?new Set([
      ...actions.map(a=>a.skillId),...mainSkillLifecycles.map(l=>l.skillId),
    ]):null;
    const editPlanningAdapter=rawPlanningAdapter?{
      ...(Array.isArray(rawPlanningAdapter.actions)?{actions:rawPlanningAdapter.actions}:{}),
      ...(executedSkillIds?{actionPresentations:Object.fromEntries([...executedSkillIds]
        .filter(id=>rawPlanningAdapter.actionPresentations[id]!=null)
        .map(id=>[id,rawPlanningAdapter.actionPresentations[id]]))}:{}),
    }:null;
    const sourceHandoffContexts=projectCnHandoffSourceContexts(scenario,cn.cnActionProgramRuns?.mainSkillLifecycles);
    const interruptWindows=(cn.cnActionProgramRuns?.interruptWindows??[]).flatMap(row=>{
      const inputPermissions=row.inputPermissions
        ?Object.fromEntries(Object.entries(row.inputPermissions).filter(([,allowed])=>allowed===true))
        :null;
      if(!inputPermissions||!Object.keys(inputPermissions).length)return [];
      return [{
        actionId:row.actionId,
        formIndex:row.formIndex,
        ...(row.dispatchKind&&row.dispatchKind!=='stop-current-skill'?{dispatchKind:row.dispatchKind}:{}),
        inputPermissions,
        startMs:row.startMs,
        endMs:row.endMs,
      }];
    });
    return {schemaVersion:1,kind:'cn-edit-fast-report',inputPath,identity:cn.identity,observationEndMs,actions,mainSkillLifecycles,
      interruptWindows,
      triggeredSkillGroups,triggeredSkillFragments,chargingInputs,normalInputGestures,teamSwitches,playerSwitchExits,
      sourceHandoffContexts,...(editPlanningAdapter?{planningAdapter:editPlanningAdapter}:{}),
      stanceWindows,specialResources,totals,appliedTotals,
      ...(fixedBossMetrics?{clockTrace:fixedBossMetrics.clockTrace,metricsByBasis:fixedBossMetrics.metricsByBasis}:{}),
      timelineOverlays:timelineInput.timelineOverlays,resourceCurves:timelineInput.resourceCurves,
      damageCurve:timelineInput.damageCurve,
      // The state accumulator emits one snapshot and one applied delta for
      // each packet, in the same order. The applied delta carries its actor.
      hitMarkers:states.snapshots.flatMap((row,index)=>{
        if(row.trackKey!=='enemyHpDamage')return [];
        const deltaRow=states.runtimeDeltas[index];
        const trace=row.runtimeCalculatorInvocation?.output?.calculationTrace;
        const tagIdentity=Array.isArray(trace)?trace.find(t=>t.name==='source-property-tags')?.sourceIdentity:null;
        const hitLabel=resolveCnSpecialHitLabel(tagIdentity??row.sourceIdentity??deltaRow?.sourceIdentity);
        return [{
          timeMs:row.timeMs,actionId:row.actionId??null,actorId:deltaRow?.actorId??null,
          targetId:row.targetEnemyId??null,
          ...(hitLabel?{hitLabel}:{}),
        }];
      }),
      ...(options.includeNonCriticalReference?{nonCriticalReference:options.nonCriticalReference??timelineInput.damageCurve}:{}),
    };
  }

  const values=state=>({
    ...Object.fromEntries(['enemyHp','enemyToughness','selfEnergy','actorHp'].filter(k=>state?.[k]).map(k=>[k,
      pick(state[k],['currentValue','maxValue','initialValue'])])),
    ...(state?.enemyHpBar ? { enemyHpBar: pick(state.enemyHpBar,['index','maxHp','remainingHp']) } : {}),
  });
  const unknownPrograms=(cn.cnActionProgramRuns?.unhandled??[]).filter(op=>!(op.executionAllowed===true&&
    op.instruction?.behaviorType==='ConfigCullEntityTimeScaleData'&&cn.cnActionProgramRuns?.worldTimeScale)).map(op=>({...event(op),
    instruction:pick(op.instruction,['opcode','ordinal','behaviorType','startFrame','endFrame'])}));
  const postHpExpiries=projectPostHpPropertyExpiries(layerJournal,result.simulation.effectTimeline,observationEndMs);
  const targetJournal=cn.cnTargetElementJournal??[],loadoutTargetBreaks=targetJournal.filter(e=>
    e.kind==='target-source-event-trigger'&&e.nativeTargetBreakEventId);
  const activeEffects=result.simulation?.effectTimeline?.activeEffects??[];
  const unboundPetContacts=(cn.cnBulletRuns?.unhandled??[]).filter(row=>row.reason==='pet-bullet-receiving-camp-unbound')
    .map(row=>pick(row,['nativePetInstanceId','nativePetCastId','bulletId','bulletInstanceId','timeMs','bulletFilterType','skillTargetType']));
  const unboundPetDirectContacts=(cn.cnActionProgramRuns?.unhandled??[]).filter(row=>row.reason==='pet-v2-contact-field-unbound')
    .map(row=>pick(row,['nativePetInstanceId','nativePetCastId','sourceKey','timeMs','unboundTargetIds','reason']));
  const friendlyPetContacts=(cn.cnBulletRuns?.friendlyEvents??[]).map(row=>
    pick(row,['id','nativePetInstanceId','nativePetCastId','bulletId','targetId','targetKind','timeMs']));
  const bulletSpawns=[...(cn.cnActionProgramRuns?.spawns??[]),...(cn.cnBulletRuns?.spawns??[])];
  const bulletStops=cn.cnBulletRuns?.stops??[];
  const bulletTerrainContacts=(cn.cnBulletRuns?.geometrySamples??[]).filter(row=>row.contactBasis==='source-fixed-terrain-swept-sphere-reference');
  const terrainDeployments=projectCnPetTerrainDeployments({contacts:bulletTerrainContacts,spawns:bulletSpawns,stops:bulletStops,
    friendlyContacts:cn.cnBulletRuns?.friendlyEvents??[]});
  const petPacketSources=petRuntime?new Map([...petRuntime.hitSources,...(petRuntime.directRecoverySources??[])]
    .map(packet=>[packet.hitKey,packet.sourceIdentity])):null;
  const actionSkillById=new Map((result.compilation.scenario.actions??[]).map(a=>[a.id,a.skillId]));
  const petCastSkillById=petRuntime?new Map((petRuntime.casts??[]).map(c=>[c.id,c.controlId??c.skillId??null])):null;
  const snapshotByHitTrack=new Map(states.snapshots.map(s=>[`${s.hitKey}|${s.trackKey}`,s]));
  const deltaByHitTrack=new Map();
  for(const d of states.runtimeDeltas){
    const key=`${d.hitKey}|${d.trackKey}`;
    if(!deltaByHitTrack.has(key))deltaByHitTrack.set(key,d);
  }
  const traceDiagnosticsByHitTrack=new Map(states.snapshots.map(s=>{
    const key=`${s.hitKey}|${s.trackKey}`;
    const petSource=petPacketSources?.get(s.hitKey)??null;
    const delta=deltaByHitTrack.get(key);
    const diag=extractHitTraceDiagnostics({
      snapshot:s,delta,petSource,
      actionSkillId:actionSkillById.get(s.actionId)??null,
      petCastSkillId:petSource?.nativePetCastId?petCastSkillById?.get(petSource.nativePetCastId)??null:null,
    });
    return [key,diag];
  }));
  const summonedItems=projectCnSummonedItems(cn.cnActionProgramRuns?.journal);
  const summonedItemSettlements=summonedItems.filter(item=>item.actionId===null).flatMap(item=>{
    const deltas=states.runtimeDeltas.filter(delta=>delta.actionId===null&&delta.actorId===item.actorId&&
      delta.hitKey?.startsWith(`${item.instanceId}:`));
    if(!deltas.length)return [];
    return [{instanceId:item.instanceId,actorId:item.actorId,nativeAgent:item.nativeAgent,
      ...(item.origin?.nativePetInstanceId?{sourceEntityId:item.origin.nativePetInstanceId}:{}),
      firstTimeMs:Math.min(...deltas.map(delta=>delta.timeMs)),lastTimeMs:Math.max(...deltas.map(delta=>delta.timeMs)),
      hitCount:new Set(deltas.map(delta=>delta.hitKey)).size,
      totals:Object.fromEntries(['enemyHpDamage','enemyToughnessDamage','selfEnergyChange'].map(track=>[track,
        deltas.filter(delta=>delta.trackKey===track).reduce((sum,delta)=>sum+delta.delta,0)]))}];
  });
  const markPacketDeltas=new Map();
  for(const delta of states.runtimeDeltas){
    const key=`${delta.hitKey}|${delta.trackKey}`;markPacketDeltas.set(key,(markPacketDeltas.get(key)??0)+delta.delta);
  }
  const templates=result.compilation.input?.cnCombatContract?.automaticActionPrograms?.templates??[];
  const instructionCoverage=result.compilation.scenario.actions.map(action=>{
    const form=cn.cnActionProgramRuns?.formSelections?.find(s=>s.actionId===action.id);
    const owner=result.compilation.scenario.actors?.find(a=>a.id===action.actorId);
    const candidates=templates.filter(t=>t.skillId===action.skillId&&t.ownerKey===`hero:${owner?.characterId}`&&(!form||t.program.formIndex===form.formIndex));
    if(candidates.length!==1) return {actionId:action.id,status:'template-selection-unavailable'};
    const template=candidates[0],instructions=template.program.instructions;
    const selected=new Set(template.selectionPolicy==='source-injections'?instructions.filter(i=>['inject-own','inject-window'].includes(i.opcode)).map(i=>i.ordinal):template.selectedOrdinals??[]);
    return {actionId:action.id,formIndex:template.program.formIndex,selectedCount:selected.size,totalCount:instructions.length,
      unselected:instructions.filter(i=>!selected.has(i.ordinal)).map(i=>pick(i,['ordinal','opcode','behaviorType','startFrame','endFrame']))};
  });
  const planningAdapter=result.compilation.scenario.sourceProject?.metadata?.planningAdapter?
    structuredClone(result.compilation.scenario.sourceProject.metadata.planningAdapter):null;
  const gradeSkillReplacements=result.compilation.scenario.actions.flatMap(action=>{
    const actor=action.actor,grade=actor.cnCultivationAttributes?.gradeAttributes??actor.cnGradeAttributes;
    const pair=grade?.skillReplacements?.find(pair=>pair.targetSkillId===action.skillId);
    if(!pair)return [];
    const owned=resolveCnOwnedSkillLevel({skillId:action.skillId,parentSkillId:pair.sourceSkillId,owned:actor.nativeOwnedSkills});
    const contract=result.compilation.input.cnCombatContract,bundle=contract.nativeSkillBindings.catalog;
    const hero=bundle.heroesByActorId?.[actor.id]??bundle.hero;
    const slot=String(hero.skillList??'').split('|').map(token=>token.split('#').map(Number))
      .find(entry=>entry[1]===pair.sourceSkillId||entry[1]===action.skillId)?.[0];
    const cooldown=resolveCnChargeSkillCooldown({scenario:result.compilation.scenario,contract:result.compilation.input.cnCombatContract,
      actor,skillId:action.skillId,controlId:action.source.controlId,timeMs:action.startMs,effectTimeline:result.simulation.effectTimeline,slot,
      modifications:(cn.cnCooldownModifications??[]).filter(event=>event.actorId===actor.id&&(event.slot<0||event.slot===slot))});
    return [{actionId:action.id,actorId:actor.id,timeMs:action.startMs,...pair,configurationLevel:action.skillLevel,
      effectiveLevel:owned.level,levelSourceSkillId:owned.levelSourceSkillId,chargeBefore:cooldown.count,chargeAfter:cooldown.count-1,
      maximum:cooldown.maximum,cooldownMs:cooldown.cooldownMs,initialReference:cooldown.initialReference,serverStateObserved:false}];
  });
  if(playerSwitchState&&planningAdapter?.initialEntry)planningAdapter.initialEntry={...planningAdapter.initialEntry,
    policy:'source-player-switch-qualified-reference',prerequisitesAssumedSatisfied:false,validatedPlayerStateReference:true,
    requestId:playerSwitchState.releases.find(r=>r.actionId===result.compilation.scenario.actions[0]?.id)?.requestId??playerSwitchState.requests[0]?.id,
    serverReceiptObserved:false,
    scope:'已按声明玩家状态核对切人资格、两套CD和资源；外部控制/空间为参考，完整队伍与实战尚未验收'};
  const contactAdmissionMeta=result.compilation.scenario.sourceProject?.metadata?.contactAdmission;
  const criticalConfiguration=resolveCnCriticalConfiguration(result,options);
  const report={schemaVersion:1,kind:'cn-headless-result-report',inputPath,identity:cn.identity,observationEndMs:result.compilation.scenario.time?.durationMs,
    stanceWindows,
    specialResources,
    ...(targetEnemyPreset?{targetEnemyPreset:structuredClone(targetEnemyPreset)}:{}),
    ...(contactAdmissionMeta?{contactAdmission:structuredClone(contactAdmissionMeta)}:{}),
    ...(fixedBossMetrics?{fixedBossMetrics,clockTrace:fixedBossMetrics.clockTrace,metricsByBasis:fixedBossMetrics.metricsByBasis}:{}),
    ...(criticalConfiguration?{criticalConfiguration}:{}),
    ordinaryCriticalHits:states.snapshots.filter(s=>s.trackKey==='enemyHpDamage').flatMap(s=>{
      const decision=s.runtimeCalculatorInvocation?.output?.calculationTrace?.find(t=>t.name==='source-ordinary-critical');
      if(!decision)return [];const {name,...details}=decision;return [{...pick(s,['hitKey','actionId','actorId','timeMs']),...details}];}),
    sourceContentReuse:result.compilation.scenario.sourceSnapshot?.contentReuse??null,
    activeHeroGradeEffects:(result.simulation?.effectTimeline?.activeEffects??[]).filter(e=>e.effectName==='六弦超限会心').map(e=>pick(e,
      ['effectId','effectName','targetId','expiresAtMs','stacks'])),
    activeLoadoutEffects:activeEffects.filter(isLoadoutEffect).map(e=>{
      const nativeLifetime=e.sourceIdentity?.nativeLoadoutPolicy?(activeEffects.find(p=>
        p.effectId===e.sourceIdentity.ownedParentEffectId&&p.targetId===e.targetId)??e).sourceIdentity?.elementLifetime:null;
      return {
      ...pick(e,['effectId','effectName','sourceActorId','targetId','targetKind','expiresAtMs','stacks']),
      ...(e.sourceIdentity?.nativeElementEventId||e.sourceIdentity?.nativeOwnerConditionEventId||e.sourceIdentity?.nativeAfterDamagePropertyEventId?{expiresAtMs:e.sourceIdentity.elementLifetime?.expiresAtMs??null}:{}),
      permanent:e.sourceIdentity?.nativeDurationMs==null,
      ...(e.sourceIdentity?.nativeLoadoutPolicy?{permanent:[CN_PRELOADED_OWNER_PROPERTY_POLICY,'source-controlled-hero-shared-consume-reference','source-fixed-battle-owner-property-reference'].includes(e.sourceIdentity.nativeLoadoutPolicy)&&nativeLifetime?.sourceDurationMs===-1,
        expiresAtMs:nativeLifetime?.expiresAtMs??null}:{} )};}),
    ...(planningAdapter?{planningAdapter}:{}),
    ...(cn.cnSourceLight?{sourceLight:structuredClone(cn.cnSourceLight)}:{}),
    scope:(planningAdapter?.genericCharacter?((cn.cnPassiveStartup?.length?
      '该角色仍在接入；开场第一被动按下方来源处理，第二被动未接线。':
      '该角色仍在接入；开场被动与外来效果未接，当前按无预置效果参考。')+
      '以下仅为已执行部分，不代表完整伤害、Buff和资源。'):'')+'已选择来源指令的计算报告；不代表完整角色验收'+
      ((cn.cnActionProgramRuns?.journal??[]).some(j=>j.kind==='independent-skill-request'&&j.instancePending)?'；独立实例尚未创建，尾段时钟与取消行为未验收':'')+
      ((cn.cnActionProgramRuns?.journal??[]).some(j=>j.lifecycle?.entityDestructionPending)?'；独立尾段为参考执行，实体销毁尚未验收':'')+
      (cn.cnSourceLight?'；光追加按实际源伤害事件与获取技能身份处理，计时采用全新零初值和来源事件后的更新参考':'')+
      (cn.cnSourcePlayer?'；玩家共享效果按声明的英雄队伍、无来袭与空初态参考处理，额外单位和真实宿主状态尚未验收':'')+
      ((cn.cnTargetElementJournal??[]).some(event=>event.kind==='target-control-reference')?'；控制按假想固定目标无额外免疫、未启用抗控衰减参考，不代表具体Boss配置':'')+
      (cn.cnWindMarkGains?.refundClock?'；返还监听按本次来源倍率计时，更新位于同刻来源事件之后':'')+
      (cn.cnActionProgramRuns?.worldClock?(cn.cnActionProgramRuns.worldClock.attributeSnapshotPolicy?
        '；独立实例使用创建时属性快照，实体顺序为共享世界参考假设':'；主动作与独立实例使用固定面板、显式实体顺序的共享世界参考调度'):''),wholeCharacterAccepted:false,
    independentWorldClock:cn.cnActionProgramRuns?.worldClock?{...pick(cn.cnActionProgramRuns.worldClock,
      ['policy','stepMs','entityOrder','scope','independentInstanceCount','attributeSnapshotPolicy']),phaseCount:cn.cnActionProgramRuns.worldClock.phases.length}:null,
    worldTimeScale:cn.cnActionProgramRuns?.worldTimeScale?structuredClone(pick(cn.cnActionProgramRuns.worldTimeScale,
      ['policy','sourceSnapshotId','scope','hostOrderObserved','connectedTimeDomains','cooldownPolicy','sources','localScaleChanges'])):null,
    refundClock:cn.cnWindMarkGains?.refundClock??null,
    hashes:result.compilation.hashes,
    actions,
    controlBindings:projectCnControlBindings(result.compilation.scenario.actions),
    instructionCoverage,
    interruptWindows:cn.cnActionProgramRuns?.interruptWindows??[],
    handoffGuides:result.handoffGuides??Object.freeze([]),
    inputControls:cn.cnActionProgramRuns?.inputControls?structuredClone(cn.cnActionProgramRuns.inputControls):null,
    groundDodge:cn.cnActionProgramRuns?.groundDodge?structuredClone(cn.cnActionProgramRuns.groundDodge):null,
    playerSwitchState:playerSwitchState?structuredClone(playerSwitchState):null,
    teamSwitches,
    playerSwitchExits,
    mainSkillLifecycles,
    damageIdentities:projectCnStableDamageIdentities(result.simulation?.cnBulletRuns?.journal),
    completionStops:projectCnCompletionStops(result.compilation.scenario,cn.cnActionProgramRuns?.mainSkillLifecycles),
    sourceHandoffContexts:projectCnHandoffSourceContexts(result.compilation.scenario,cn.cnActionProgramRuns?.mainSkillLifecycles),
    targetWeakBreak:cn.cnActionProgramRuns?.targetWeakBreak?structuredClone(cn.cnActionProgramRuns.targetWeakBreak):null,
    actorShields:structuredClone(cn.cnActorShieldSettlement??{}),
    enemyShields:structuredClone(cn.cnShieldSettlement??{finalState:[],history:[]}),
    sourcePlayer:cn.cnSourcePlayer?structuredClone(cn.cnSourcePlayer):null,
    playerReceiveListeners:structuredClone(layerJournal.filter(event=>event.kind==='native-deferred-receive-listener'&&event.receiverPolicy==='source-player-native-entity-reference')),
    cooldownReadiness:structuredClone(cn.cnCooldownReadiness??[]),
    bulletShooters:structuredClone(cn.cnActionProgramRuns?.bulletShooters??[]),
    bulletPoses:structuredClone((cn.cnBulletRuns?.journal??[]).filter(event=>event.kind==='source-shooter-pose-reference')),
    bulletRotationResets:structuredClone((cn.cnBulletRuns?.journal??[]).filter(event=>event.kind==='native-bullet-rotation-reset')),
    bulletCreatorTargets:structuredClone((cn.cnBulletRuns?.journal??[]).filter(event=>event.kind==='source-creator-collider-target-reference')),
    bulletMovementChanges:(cn.cnBulletRuns?.movementChanges??[]).map(event=>({bulletInstanceId:event.bulletInstanceId,timeMs:event.timeMs,
      bulletMoveType:event.parameters?.bulletMoveType?.rawValue,bulletTargetType:event.parameters?.bulletTargetType?.rawValue,
      speedAtChange:structuredClone(event.speedAtChange),trajectoryPending:event.trajectoryPending,
      ...(event.referenceState?{referenceState:structuredClone(event.referenceState)}:{})})),
    bulletSpatialConditions:structuredClone((cn.cnBulletRuns?.conditionSamples??[]).filter(event=>
      ['stationary-owner-local-unit-scale-reference','source-fixed-boss-native-lock-point-distance-reference',
        'source-fixed-boss-registered-capsule-ray','source-fixed-boss-range-cylinder','source-fixed-terrain-ray-reference'].includes(event.policy)||
      event.policy==='source-pet-owner-capsule-probe'&&event.passed)),
    bulletControllerContacts:structuredClone((cn.cnBulletRuns?.geometrySamples??[]).filter(event=>
      ['source-pet-controller-box-on-fixed-scene','source-pet-controller-sphere-on-fixed-scene'].includes(event.contactBasis))),
    bulletSweptContacts:structuredClone((cn.cnBulletRuns?.geometrySamples??[]).filter(event=>event.contactBasis==='source-fixed-camp-swept-sphere-reference')),
    bulletTerrainContacts:structuredClone(bulletTerrainContacts),
    bulletRangeLinks:structuredClone((cn.cnBulletRuns?.journal??[]).filter(event=>event.kind==='native-bullet-range-link')),
    bulletStops:structuredClone(bulletStops),
    bulletTargetQueries:structuredClone((cn.cnBulletRuns?.journal??[]).filter(event=>event.kind==='target-acquisition')),
    recoveryItems:structuredClone(cn.cnRecoveryBallItems??[]),
    recoveryPickups:structuredClone(cn.cnRecoveryBallPickups??[]),
    bulletEmissions:[...(cn.cnActionProgramRuns?.spawns??[]),...(cn.cnBulletRuns?.spawns??[])].filter(s=>s.shooterEmission).map(s=>pick(s,
      ['id','actionId','actorId','skillId','sourceKey','bulletId','bornIndex','shootSlotId','requestTimeMs','sourceSequencePath','shooterEmission'])),
    postCounterInputs:result.compilation.scenario.cnPostCounterInputDerivations??[],
    gradeSkillReplacements,
    triggeredSkillCasts:structuredClone(cn.cnTriggeredSkillCasts??[]),
    triggeredSkillGroups,
    triggeredSkillFragments,
    interruptRequests:(cn.cnActionBridges?.requests??[]).filter(r=>r.requestKind==='interrupt-cast-skill'),
    chargingInputs,
    normalInputGestures,
    independentSkillRequests:(cn.cnActionProgramRuns?.journal??[]).filter(j=>j.kind==='independent-skill-request').map(j=>pick(j,
      ['id','kind','actorId','actionId','skillId','formIndex','independentSkillGroup','startFrame','independentInstructionOrdinals','timeMs','sourceKey','sourceSequencePath','instancePending','instanceId','executionPolicy','creationPanel','creationPanelMeaning','attributeSnapshot','lifecycle','scope','sourceScope'])),
    bulletSpawns:bulletSpawns.map(s=>pick(s,
      ['id','actorId','actionId','skillId','bulletId','parentBulletInstanceId','requestTimeMs','sourceSequencePath',
        'instanceId','bornTimeMs','runningTimeMs','birthTimePending','poseBindingPending','scenarioPolicy','nativeLinkShot','nativeRangeTargetId'])),
    protocolAttributes:(result.compilation.scenario.actors??[]).filter(a=>a.cnProtocolAttributes).map(a=>({
      actorId:a.id,...structuredClone(a.cnProtocolAttributes)})),
    ...(petRuntime?{nativePets:{...petRuntime,...(unboundPetContacts.length?{unboundContacts:unboundPetContacts}:{}),
      ...(unboundPetDirectContacts.length?{unboundDirectContacts:unboundPetDirectContacts}:{}),
      ...(terrainDeployments.length?{terrainDeployments}:{}),
      ...(friendlyPetContacts.length?{friendlyContacts:friendlyPetContacts}:{})}}:{}),
    cultivationAttributes:(result.compilation.scenario.actors??[]).filter(a=>a.cnCultivationAttributes).map(a=>({
      actorId:a.id,...structuredClone(a.cnCultivationAttributes)})),
    gradeAttributes:(result.compilation.scenario.actors??[]).flatMap(a=>{
      const grade=a.cnCultivationAttributes?.gradeAttributes??a.cnGradeAttributes;
      return grade&&Object.keys(grade.attributes).length?[{actorId:a.id,...structuredClone(grade),
        attributeDisplay:Object.fromEntries(Object.entries(grade.attributes).map(([id,value])=>[id,{
          name:describeCnNativeProperty({attributeId:id,calculateType:1}),value:formatCnNativePropertyDelta({attributeId:id,calculateType:1,valueRaw:value})}]))}]:[];
    }),
    skippedSourceInputs:cn.cnSkippedSourceInputs??{runs:[],ownReceipts:[],targetEvents:[]},
    passiveStartup:structuredClone(cn.cnPassiveStartup??[]),
    spatialProjections:structuredClone(cn.cnBulletRuns?.spatialProjections??[]),
    pendingDamageActions:structuredClone(cn.cnPendingDamageActions??[]),
    summonedItems,summonedItemSettlements,
    summonedEnemies:(cn.cnActionProgramRuns?.journal??[]).filter(row=>row.kind==='native-enemy-outcome'),
    rejectedDamageHits:structuredClone(cn.cnRejectedTargetDamageHits??[]),
    supersededDamageHits:structuredClone(cn.cnSupersededDamageHits??[]),
    totals,appliedTotals,totalsNote:'totals为运行时delta合计；appliedTotals为状态实际变化，体现上限裁剪。',
    deltas:states.runtimeDeltas.map(d=>{
      const diag=traceDiagnosticsByHitTrack.get(`${d.hitKey}|${d.trackKey}`);
      const petSource=petPacketSources?.get(d.hitKey);
      const sourceIdentity=diag?.sourceIdentity??petSource??null;
      const snapshot=snapshotByHitTrack.get(`${d.hitKey}|${d.trackKey}`);
      return {
        ...pick(d,['id','hitKey','actionId','actorId','timeMs','trackKey','delta','status','sourceKind','sourceSequencePath']),
        ...(sourceIdentity?{sourceIdentity}:{}),
        ...(diag?.elementId!=null?{elementId:diag.elementId}:{}),
        ...(diag?.skillId!=null?{skillId:diag.skillId}:{}),
        ...(snapshot?.targetEnemyId!=null?{targetId:snapshot.targetEnemyId}:{}),
        ...(d.trackKey==='enemyHpDamage'&&diag?.critical!=null?{critical:diag.critical}:{}),
      };
    }),
    snapshots:states.snapshots.map(s=>{
      const diag=traceDiagnosticsByHitTrack.get(`${s.hitKey}|${s.trackKey}`);
      return {
        ...pick(s,['id','hitKey','actionId','actorId','timeMs','trackKey']),
        before:values(s.before),
        after:values(s.after),
        ...(s.targetEnemyId!=null?{targetId:s.targetEnemyId}:{}),
        ...(diag?.sourceIdentity?{sourceIdentity:diag.sourceIdentity}:{}),
        ...(diag?.elementId!=null?{elementId:diag.elementId}:{}),
        ...(diag?.skillId!=null?{skillId:diag.skillId}:{}),
        ...(s.trackKey==='enemyHpDamage'&&diag?.critical!=null?{critical:diag.critical}:{}),
        ...(diag?.calculationBreakdown?{calculationBreakdown:diag.calculationBreakdown}:{}),
        ...(diag?.calculationTrace?.length?{calculationTrace:diag.calculationTrace}:{}),
      };
    }),
    effects:{wind:timelineEffects.wind,light:timelineEffects.light,
      cooldownModifications:timelineEffects.cooldownModifications,
      targetElements:structuredClone(targetJournal),
      ...(petRuntime?{petModifiers:result.simulation.effectTimeline.events.filter(e=>e.sourceIdentity?.nativePetCastId&&
        e.appliedToCalculators&&['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type)&&e.modifiers.some(modifier=>modifier.valueRaw!==0))
        .map(e=>({...pick(e,['eventId','timeMs','actorId','targetId','targetKind','effectName','modifiers']),
          nativePetCastId:e.sourceIdentity.nativePetCastId,nativePetInstanceId:e.sourceIdentity.nativePetInstanceId}))}:{}),
      targetTimeHits:(cn.cnTargetElementJournal??[]).filter(event=>event.kind==='target-time-damage-packet').map(packet=>{
        const snapshot=snapshotByHitTrack.get(`${packet.hitKey}|enemyHpDamage`);
        return {...structuredClone(packet),enemyHpDamage:markPacketDeltas.get(`${packet.hitKey}|enemyHpDamage`)??0,
          appliedHpDamage:snapshot?Math.max(0,(snapshot.before.enemyHp?.currentValue??0)-(snapshot.after.enemyHp?.currentValue??0)):0,
          enemyToughnessDamage:markPacketDeltas.get(`${packet.hitKey}|enemyToughnessDamage`)??0,
          selfEnergyChange:markPacketDeltas.get(`${packet.hitKey}|selfEnergyChange`)??0};
      }),
      summonTriggers:structuredClone(cn.cnSummonTriggers??[]),
      ownSpRecovery:timelineEffects.ownSpRecovery,
      actorHealing:structuredClone(cn.cnActorHealing??[]).sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath)),
      commonMarks:timelineEffects.commonMarks,
      sourceLightHits:structuredClone(cn.cnSourceLight?.hits??[]),
      commonMarkContainers:timelineEffects.commonMarkContainers,
      commonMarkHits:(cn.cnCommonMarkPackets??[]).map(packet=>({...packet,
        enemyHpDamage:markPacketDeltas.get(`${packet.hitKey}|enemyHpDamage`)??0,
        selfEnergyChange:markPacketDeltas.get(`${packet.hitKey}|selfEnergyChange`)??0}))
        .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath)),
      elementFilters:structuredClone(cn.cnElementFilters??[]),
      consumePacks:(cn.cnSourceConsumePacks??[]).map(row=>({...event(row),...pick(row,
        ['inventory','selectedElementId','selectedCount','consumedCount','canConsume','injectedElementIds',
          'hasExecutedTarget','resolvedBranchElementIds','executeTarget','receiverPolicy','unreadElementIds','suppressedPassiveSkillId','suppressionPolicy',
          'nativePetInstanceId','nativePetCastId','nativePetBulletInstanceId'])})),
      sourceDamageEvents:(cn.cnSourceDamageEvents??[]).map(row=>pick(row,
        ['id','hitKey','actorId','actionId','skillId','sourceListenerId','triggerElementId','acquisitionActionId','triggerActorId','triggerActionId','causedByHitKey','nativePassiveCastId','timeMs','sourceSequencePath','packetSourceSequencePath','elementId','tags','targetId','sourceKey','policy'])),
      afterDamageTriggers:(cn.cnLayerInjections??[]).filter(row=>row.kind==='native-after-damage-marker').map(row=>({...event(row),
        ...pick(row,['causedByHitKey','damageElementId','injectedElementIds'])})),
      counters:(cn.cnNativeCounters??[]).map(event),
      independentAttributeSnapshots:cn.cnIndependentAttributeSnapshots??[],
      windRefundTriggers:(cn.cnWindMarkGains?.refundTriggers??[]).map(r=>pick(r,
        ['id','listenerId','consumptionId','actorId','actionId','timeMs','sourceSequencePath','targetScope','elementId','amount','status','injectionReceiptId','injectionTimeMs'])),
      independentOwnInjections:(cn.cnActionProgramRuns?.receipts??[]).filter(r=>r.independentInstanceId&&r.ownElementCount>0).map(r=>pick(r,
        ['id','actorId','actionId','controlId','formIndex','ordinal','frameIndex','timeMs','sourceSequencePath','independentInstanceId','injectionTargetActorId','injectionOwnerRouting','ownElementCount','ownInjectionAdmitted'])),
      sourceBuffs:(cn.cnSourceBuffLifecycles??[]).map(c=>({...pick(c,['id','effectId','sourceActionId','sourceActorId','targetId','timeMs','durationMs','operation','stackMode','sourceIdentity']),
        ...(c.sourceIdentity?.elementLifetime?{durationMs:c.sourceIdentity.elementLifetime.durationMs,runtimeHoldDurationMs:c.durationMs}:{})})),
      sourceBuffAcquisitions:(cn.cnSourceBuffAcquisitions??[]).map(e=>pick(e,['id','actorId','actionId','timeMs','eventType','acquiredElementId','eventSource','sourceSequencePath'])),
      bond:(cn.cnBuffSkillIndices?.journal??[]).map(event),actorProperties:(cn.cnActorPropertyEffects??[]).map(event),
      skillIndices:(cn.cnSkillIndices??[]).map(event),layers:[...layerJournal,...postHpExpiries].map(event),counterTriggers:(cn.cnCounterTriggers?.journal??[]).map(event),
      entryConditions:(cn.cnEntryGradeConditions??[]).map(event),
      heroGradeElements:(cn.cnHeroGradeElements??[]).map(event),
      heroGradeLifecycle:(result.simulation.effectTimeline.events??[]).filter(e=>e.effectName==='六弦超限会心').map(e=>pick(e,
        ['eventId','actionId','actorId','timeMs','type','effectName','stackBefore','stackAfter','sourceSequencePath'])),
      entryLifecycle:(cn.cnEntryGradeConditions?.length?result.simulation.effectTimeline.events:[]).filter(e=>
        ['小玉攻击力被动','入场定弦Buff包'].includes(e.effectName)).map(e=>pick(e,
          ['eventId','actionId','actorId','timeMs','type','effectId','effectName','stackBefore','stackAfter','sourceSequencePath'])),
      counterDispels:(cn.cnCounterDispels?.journal??[]).map(event),equipment:[...(cn.cnEquipmentEvents??[]),...loadoutTargetBreaks].map(row=>({...event(row),
        ...pick(row,['stoppedSkillId','stoppedSkillSlot','skillTermination','nativeSkillStopPolicy']),
         ...(row.nativeOwnedBuffEventId||row.nativeBeforeSkillEffectsEventId||row.nativeAfterSkillEffectsEventId||row.nativeAfterHealEventId||row.nativeSwitchEventId||row.nativeElementEventId||row.nativeBeforeCriticalEventId||row.nativeDamagePropertyEventId||row.nativeAfterDamageOwnedBuffEventId?
           pick(row,['nativeOwnedBuffEventId','nativeBeforeSkillEffectsEventId','nativeAfterSkillEffectsEventId','nativeAfterHealEventId','nativeSwitchEventId',
             'nativeBeforeCriticalEventId','nativeDamagePropertyEventId','nativeAfterDamageOwnedBuffEventId','triggeringSkillId','skillEntryId','setId','level']):{}),
        ...(row.nativeAcquisition?pick(row,['skillEntryId','level','nativeAcquisition']):{}),
        ...(row.nativeMarkerEvent?pick(row,['skillEntryId','level','nativeMarkerEvent']):{}),
        ...(row.nativeDamageChainEvent?pick(row,['skillEntryId','level','nativeDamageChainEvent']):{}),
        ...(row.nativeDefeat?pick(row,['skillEntryId','level','nativeDefeat']):{}),
         ...(row.nativeTargetBreakEventId?pick(row,['skillEntryId','level','nativeTargetBreakEventId','targetBreakListenerId','registeredAtMs','registeredUntilMs']):{}),
        ...(row.targetElementChecks?{targetElementChecks:structuredClone(row.targetElementChecks)}:{}),
        ...(row.ownerElementChecks?{ownerElementChecks:structuredClone(row.ownerElementChecks)}:{}),
        ...(row.damageSlotChecks?{damageSlotChecks:structuredClone(row.damageSlotChecks)}:{})})),
      buffLifecycles:timelineEffects.buffLifecycles,
      loadoutLifecycle:timelineEffects.loadoutLifecycle,
      freezeAdmissions:(cn.cnActionProgramRuns?.journal??[]).filter(row=>row.kind==='source-freeze-admission').map(row=>({...event(row),
        ...pick(row,['attackerEntityId','executorEntityId','sourceEntityId','creatorEntityId','injectionKind','controlSourceSequencePath','hostPhaseObserved'])})),
      freeze:(cn.cnActionProgramRuns?.freezeRequests??[]).map(r=>pick(r,['eventId','timeMs','sourceKey','kind','id','accepted','reason','remaining','scale',
        'actorId','actionId','elementId','attackerEntityId','executorEntityId','sourceEntityId','creatorEntityId','injectionKind','ignoreGlobalScale',
        'configuredInterpolateFrameCount','interpolateFrameCount','controlSourceSequencePath','sourceSequencePath']))},
    unhandled:{actionEffects:(cn.cnUnhandledActionEffects??[]).map(event),programOperations:unknownPrograms,
      passiveStartup:structuredClone(cn.cnPassiveStartupUnhandled??[]),
      gradeElements:cn.cnUnhandledHeroGradeElements??[],
      interruptCooldownResets:(cn.cnActionBridges?.requests??[]).filter(r=>r.cooldownResetPending).map(r=>pick(r,['bridgeId','sourceActionId','timeMs','cooldownResetPending'])),
      windRefundInjections:(cn.cnWindMarkGains?.refundTriggers??[]).filter(t=>t.status==='pending-element-injection').map(event),
      targetEffects:(cn.cnUnhandledTargetEffects??[]).map(event),buffChildren:(cn.cnBuffSkillIndices?.unhandled??[]).map(event),
      counterDispels:(cn.cnCounterDispels?.unhandled??[]).map(event),bullets:(cn.cnBulletRuns?.unhandled??[]).map(event)},
    pendingCounterCasts:(cn.cnCounterTriggers?.pendingExecutions??[]).map(p=>pick(p,['actorId','skillId','controlId','formIndex','startMs','executionPending']))};
  if(result.compilation.scenario.cnTimelineDisplayFacts){
    report.displayFacts=structuredClone(result.compilation.scenario.cnTimelineDisplayFacts);
    report.actionCompletions=projectCnFullReportActionCompletions(report);
  }
  report.damageAttribution=computeCnDamageAttribution(report);
  attachTimelineProjections(report,result,options);
  report.nonCriticalReference=options?.nonCriticalReference
    ??(report.damageAttribution.critMode==='none'
      ?report.damageCurve
      :deriveFallbackNonCriticalReference(report));
  return report;
}
