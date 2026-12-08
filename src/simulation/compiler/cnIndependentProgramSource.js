import {compileCnIndependentStopLifecycle} from '../mechanics/cnIndependentSkillLifecycle';

export function prepareCnIndependentRun({request,original,scenario,contract,policy,withTicks=true}) {
  const ids=request.independentInstructionOrdinals;
  if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(n=>!original.selectedOrdinals.includes(n))||
      original.program.instructions.some(i=>ids.includes(i.ordinal)&&i.startFrame<request.startFrame))
    throw new Error('CN independent source group must preserve selected instructions after birth');
  const context=contract.targetInjections?.contextsByActor?.[request.actorId];
  if(!Number.isFinite(context?.damage?.attack)||Object.keys(context.damage).some(k=>k.endsWith('Source')))
    throw new Error('CN independent reference requires explicit creation-time attack panel');
  const controls=contract.nativeSkillBindings?.catalog?.controls?.filter(c=>c.skillId===original.program.controlId)??[];
  const counts=controls.length===1?controls[0].players?.[request.formIndex]?.frameCountDict?.filter(c=>c.key===0):[];
  if(counts?.length!==1||!Number.isSafeInteger(counts[0].frameCount)||counts[0].frameCount<=0)
    throw new Error('CN independent lifetime requires source player frame count');
  // Native independent creation forwards the whole authored group to the same
  // player. Own injections, emitters and presentation instructions retain their
  // opcodes; unhandled ones remain visible in the child's diagnostics.
  const lastEndFrame=Math.max(request.startFrame,...original.program.instructions.filter(i=>ids.includes(i.ordinal)).map(i=>i.endFrame));
  // SetupFrameCount 1732a70 uses max(authored behavior end + 1,
  // configured frame count) for Independent entities. Main actors keep their
  // own configured stop; their behavior tails do not extend the main player.
  const nativeFrameCount=Math.max(lastEndFrame+1,counts[0].frameCount),instanceId=`${request.id}:instance`,ticks=[];
  if(withTicks)for(let previous=request.timeMs;previous<scenario.time.durationMs;) {
    const timeMs=Math.min(previous+policy.stepMs,scenario.time.durationMs),deltaSeconds=(timeMs-previous)/1000;
    ticks.push({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds,...(original.clock.freezeFeedback?{}:{entityScale:1}),globalScale:1,globalDeltaSeconds:deltaSeconds,
      localDeltaSeconds:deltaSeconds,maxFixedUpdateFrame:1,fixedDeltaSeconds:1/scenario.time.fps,executionAllowed:true,
      sourceSequencePath:[...request.sourceSequencePath,3,ticks.length]});
    previous=timeMs;
  }
  const child={...original,selectedOrdinals:ids,executionEntityId:instanceId,formSelection:undefined,interruptAtEnd:true,
    clock:{...original.clock,initialFramePolicy:'independent-source-frame',stopAfterFrame:nativeFrameCount-1,
      initialFrame:{timeMs:request.timeMs,battleTimeSeconds:request.timeMs/1000,frameIndex:request.startFrame,
        fixedDeltaSeconds:1/scenario.time.fps,executionAllowed:true,sourceSequencePath:[...request.sourceSequencePath,2]},ticks,remainderSeconds:0}};
  delete child.clock.mainPlayerLifetime;
  const frame=contract.automaticBulletBirths?.fixedOwnerFrame;
  const staticEmitters=original.program.instructions.filter(instruction=>ids.includes(instruction.ordinal)).every(instruction=>
    instruction.opcode==='spawn-bullets'||['ConfigEffectBehaviorData','ConfigAudioBehaviorData'].includes(instruction.behaviorType));
  const ownerFrameReference=frame?.policy==='stationary-owner-local-unit-scale-reference'&&frame.sourceSnapshotId===scenario.sourceSnapshot?.id&&staticEmitters?
    {policy:'native-stationary-independent-owner-frame-reference',instanceId,actorId:request.actorId,sourceSnapshotId:frame.sourceSnapshotId}:null;
  const reference=original.freezeEntityReference;
  // CreateIndependentSkill keeps its actual creating entity as owner. Only a
  // direct Hero program proves a Hero owner; an Item or nested player does not.
  const heroOwnerId=!request.independentInstanceId&&(!original.executionEntityId||original.executionEntityId===original.actorId)&&
    request.actorId===original.actorId&&reference?.policy==='source-direct-behavior-owner-control-reference'&&
    reference.ownerActorId===request.actorId&&reference.heroActorIds?.includes(request.actorId)&&
    scenario.actors.some(actor=>actor.id===request.actorId)?request.actorId:null;
  // AliveData.SetOwner unwraps an Independent's owner when a bullet is born.
  // Program Own Self remains Independent; only this bullet owner is unwrapped.
  const bulletOwnerReference=heroOwnerId?{policy:'native-independent-bullet-owner-reference',
    instanceId,ownerActorId:heroOwnerId}:null;
  return {child,instanceId,context,lastEndFrame,nativeFrameCount,configuredFrameCount:counts[0].frameCount,ownerFrameReference,heroOwnerId,bulletOwnerReference};
}

export function resolveCnIndependentOwnExecution(prepared,receipt) {
  const instruction=prepared.child.program.instructions.find(i=>i.ordinal===receipt.ordinal),f=instruction?.fields;
  if(!prepared.heroOwnerId||!prepared.child.selectedOrdinals.includes(receipt.ordinal)||instruction?.opcode!=='inject-own'||
      ![0,1].includes(f.directInjectTargetType?.rawValue)||typeof f.useSelfSource!=='boolean')return null;
  const controlling=f.directInjectTargetType.rawValue===1;
  if(controlling&&receipt.injectionReceiver?.kind!=='controlling-hero')return null;
  const attacker=f.useSelfSource?prepared.instanceId:prepared.heroOwnerId;
  // SetExecutor(attacker, target, owner): Self stays Independent; target 1 is
  // the observed current Hero. Neither changes the owner/attacker identity.
  return {policy:'native-independent-own-executor-reference',ownerActorId:prepared.heroOwnerId,
    attackerEntityId:attacker,executorEntityId:controlling?receipt.injectionReceiver.actorId:prepared.instanceId,
    sourceEntityId:prepared.heroOwnerId,creatorEntityId:attacker};
}

export function finishCnIndependentRequest({request,prepared,clock,scenario,contract,policy,scope}) {
  const {instanceId,context,lastEndFrame,nativeFrameCount,configuredFrameCount}=prepared;
  const finalFrame=clock?.finalFrame;
  const completedAt=clock?.journal.find(s=>s.frameIndex>=lastEndFrame)?.timeMs??null;
  const stopAtMs=clock?.journal.find(s=>s.frameIndex===nativeFrameCount-1)?.timeMs??null;
  const lifecycle=compileCnIndependentStopLifecycle({rulesetId:contract.rulesetId,build:contract.build,stopAtMs});
  Object.assign(request,{instancePending:false,instanceId,executionPolicy:policy.policy,creationPanel:structuredClone(context),scope,
    lifecycle:{observedUntilMs:scenario.time.durationMs,finalFrame,lastSelectedEndFrame:lastEndFrame,configuredFrameCount,nativeFrameCount,
      skillStopFrame:nativeFrameCount-1,skillStopThresholdReached:finalFrame===nativeFrameCount-1,skillStopThresholdAtMs:stopAtMs,
      selectedProgramCompleted:Number.isInteger(finalFrame)&&finalFrame>=lastEndFrame,selectedProgramCompletedAtMs:completedAt,...lifecycle,
      status:lifecycle.playerStopApplied?'player-stopped-entity-update-pending':completedAt==null?
        'scenario-ended-before-selected-program-completion':'selected-program-complete-entity-lifetime-unresolved'}});
}
