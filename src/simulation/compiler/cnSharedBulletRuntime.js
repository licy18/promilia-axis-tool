import {createCnBulletShootAgent,getCnBulletShootEmissionId,getCnBulletShootCounts,isCnBulletShootSourceSupported} from '../mechanics/cnBulletShootClock';
import {bindCnBulletBirths,compileCnBulletInjectionRuns,createCnBulletFixedClockSession,createCnBulletInjectionSession} from '../mechanics/cnBulletConditions';
import {compileCnBulletBirthInputs} from './compileCnBulletBirthInputs';
import {createCnFreezeElementConsumer} from '../mechanics/cnActionProgramLifecycle';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {resolveCnStationaryPetBulletContact,resolveCnSweptPetBulletContact,resolveCnPetTerrainContact} from '../mechanics/cnBulletReferenceBinding';
import {supportsCnCreatorFollow} from '../mechanics/cnBulletSteering';

// Explicit local-player, stationary reference, matching the existing default
// BaseData time policy. It is not a measurement of the host's global phases.
export const CN_BULLET_WORLD_TIME_FLAGS=Object.freeze({ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false});

// This scheduler owns no skill, condition or damage implementation. Existing
// native agents/sessions advance inside the caller's current freeze phase.
export function createCnSharedBulletRuntime({scenario,binding,freezeWorld,freezeConfig,readOwnerState,readFreezeReference,projectOutput,isEmitterAdmitted,readCreatorCollider,readOwnerCastStopped,readOwnerBulletBoardCast,readPetLaunchPose,readPetContactScene,readPetFixedAreaAnchor,readPetCreatorFrame,applyFriendlyBulletResources}){
  const clock=binding?.shooterClock,limits=binding?.descendants;
  const targetAvailableAtMs=Number.isFinite(binding?.fixedOwnerFrame?.targetPoint?.availableAtMs)&&
    binding.fixedOwnerFrame.targetPoint.availableAtMs>0?binding.fixedOwnerFrame.targetPoint.availableAtMs:0;
  if(binding?.policy!=='preloaded-stationary-reference'||clock&&(clock.policy!=='native-shooter-global-grid-reference'||
      clock.phaseOrder!=='next-world-update-after-creation'||clock.globalTimePolicy!=='float32-world-seconds-reference'||
      clock.ownerPolicy!=='valid-alive-reference'||clock.campEntityGlobalScale!==1||clock.ignoreGlobalTimeScale!==false||
      clock.maxFixedUpdateFrame!==1||clock.stepMs!==binding.stepMs)||!Number.isSafeInteger(binding.stepMs)||binding.stepMs<=0||
      limits&&(!Number.isSafeInteger(limits.maxDepth)||limits.maxDepth<1||!Number.isSafeInteger(limits.maxInstances)||limits.maxInstances<1)||
      typeof readOwnerState!=='function'||typeof readFreezeReference!=='function')
    throw new Error('CN shared bullets require the current native shooter/grid, source limits and entity readers');
  freezeWorld.assertClockPolicy(freezeConfig.entityFlags);
  const result={...compileCnBulletInjectionRuns([],scenario.enemy.id),shooters:[]},feedback={journal:[],freezeRequests:[]};
  const rootSpawns=[],emitters=[],bullets=[],seen=new Set(),consumers=new Map();
  let childCount=0,currentTime=freezeWorld.snapshot().timeMs,closed=false,lastPhase=null,advancedAtMs=-1,feedbackJournalOffset=0,feedbackRequestOffset=0;
  const outputOffsets=Object.fromEntries(Object.keys(result).map(key=>[key,0]));let rootOffset=0;
  const project=(row,context)=>projectOutput?projectOutput(row,context):row;
  const ownerAt=(id,timeMs)=>{
    const state=readOwnerState(id,timeMs);
    if(!state||[state.exists,state.valid,state.active].some(value=>typeof value!=='boolean'))
      throw new Error('CN bullet owner requires explicit presence, validity and active state');
    return state;
  };
  const linkedDefinition=shooter=>{
    if(!clock||!limits||!isCnBulletShootSourceSupported(shooter,{linked:true})||shooter.bulletCount!==2||
        !shooter.bullets.every(({fields},index)=>fields.bulletId>0&&fields.shootSlotId===index&&fields.delayTime===0))return null;
    const definition=binding.catalog.bullets.find(row=>row.bulletId===shooter.linkBulletId);
    const link=definition?.linkBulletInfo;
    // FirstBullet, parallel Box links under the existing fixed Boss default-contact policy.
    if(link?.startPointType?.rawValue!==2||link.linkType?.rawValue!==0||link.collisionType?.rawValue!==1||
        ![0,1].includes(link.forkedTargetDeadProcess?.rawValue)||definition.bulletFilterType?.rawValue!==1)return null;
    return definition;
  };
  const consumeFor=request=>{
    const key=JSON.stringify([request.actorId,request.actionId]);
    if(!consumers.has(key))consumers.set(key,createCnFreezeElementConsumer({run:{actorId:request.actorId,actionId:request.actionId,
      freezeEntityReference:readFreezeReference(request.actorId,request.nativePetInstanceId)},config:freezeConfig,freezeWorld,output:feedback}));
    return consumers.get(key);
  };
  const close=entry=>{
    if(entry.closed)return;
    entry.session.finish();collect(entry,entry.session.drain());entry.closed=true;
    result.fixedClockPlans.push(project({...entry.budget.finish(),scope:'shared-world-incremental-clock'},entry.context));
  };
  const born=(request,context,link=null)=>{
    if(context.depth>0&&++childCount>limits.maxInstances)throw new Error('CN descendant birth limit exceeded');
    const launchPlacement=request.nativePetLaunchPose?.ownerFrame;
    const definition=request.nativePetInstanceId&&binding.catalog.bullets.find(row=>row.bulletId===request.bulletId);
    const tracksCreator=launchPlacement&&definition&&[definition.initialMovement,...definition.branches.flatMap(branch=>
      branch.actions.filter(action=>action.actionType===4).map(action=>action.movement))]
      .some(move=>move?.bulletMoveType?.rawValue===2&&move.bulletTargetType?.rawValue===3||
        request.nativePetLaunchPose.creatorFollowInitialization===true&&supportsCnCreatorFollow(move));
    const capturesSkillOwner=context.depth>0&&definition&&definition.branches.some(branch=>branch.conditions.some(condition=>
      condition.conditionType?.rawValue===7&&condition.realTarget===false&&condition.useBulletTarget===false));
    if(capturesSkillOwner&&context.rootBornRequest){
      // A child is fired by its parent projectile, but BulletData.owner is
      // the skill owner. Capture that owner's transform at this birth.
      const rootShot=context.rootBornRequest;
      const frame=readPetLaunchPose?.(rootShot,{bulletId:rootShot.bulletId})?.ownerFrame;
      if(frame)request={...request,nativePetSkillOwnerFrame:frame};
    }
    const creatorPlacement=request.nativePetRangeLineageTargetId?context.rootBornRequest?.nativePetLaunchPose?.ownerFrame:
      tracksCreator?launchPlacement:null;
    if(request.nativePetRangeLineageTargetId||tracksCreator){
      const frame=readPetCreatorFrame?.(context.ownerEntityId,creatorPlacement);
      if(frame)request={...request,nativePetCreatorFrame:frame};
    }
    let latestCreatorPlacement=creatorPlacement,placementTime=null;
    const readCreatorPlacement=tracksCreator?timeMs=>{
      if(placementTime!==timeMs){
        latestCreatorPlacement=readPetLaunchPose?.(request,{bulletId:request.bulletId})?.ownerFrame??latestCreatorPlacement;
        placementTime=timeMs;
      }
      return latestCreatorPlacement;
    }:undefined;
    const births=bindCnBulletBirths({scenario,spawns:[request],binding:compileCnBulletBirthInputs({scenario,spawns:[request],binding,incremental:true})});
    const run=births.runs[0];if(!run)throw new Error('CN shared bullet birth did not bind its current source');
    if(targetAvailableAtMs>0){
      if(run.contactGeometry?.target)run.contactGeometry.target={...run.contactGeometry.target,availableAtMs:targetAvailableAtMs,birthTimeMs:request.requestTimeMs};
    }
    const state=ownerAt(context.ownerEntityId,currentTime);
    const boundContext={...context,rootBornRequest:context.rootBornRequest??births.spawns[0],currentBornRequest:births.spawns[0]};
    let contactReference,readAreaContacts;
    if(request.nativePetContactPolicy==='stationary-assumed-contact-reference'){
      const terrainContact=resolveCnPetTerrainContact(run.definition,run.sourcePoseReference);
      if(terrainContact)run.petTerrainContact=terrainContact;
      // BulletHitParameter.GetCampTypeFilter lets the bullet override the
      // skill's target camp. A Boss contact is insufficient in other camps.
      const filter=run.definition.bulletFilterType?.rawValue,targetType=request.nativePetSkillTargetType;
      const enemyOnly=filter===1||filter===0&&targetType===1;
      const canChangeCollider=run.definition.branches.some(branch=>branch.actions.some(action=>[9,10].includes(action.actionType)));
      const rangeOnly=run.sourcePoseReference?.nativeDescendantPose===true&&run.definition.collision?.geometry?.collision===false&&
        !canChangeCollider&&run.definition.branches.some(branch=>branch.conditions.some(condition=>condition.conditionType?.rawValue===11));
      const needsEntityContacts=!rangeOnly&&(run.definition.collision?.geometry?.collision!==false||canChangeCollider||
        run.definition.branches.some(branch=>branch.actions.some(action=>[0,6].includes(action.actionType))));
      if(!enemyOnly&&needsEntityContacts){
        contactReference=resolveCnStationaryPetBulletContact({request,definition:run.definition,fieldFrame:binding.fixedOwnerFrame})??
          resolveCnSweptPetBulletContact({request,definition:run.definition,sourcePose:run.sourcePoseReference});
        readAreaContacts=contactReference&&readPetContactScene?.({camp:contactReference.camp,instanceId:context.ownerEntityId,
          creatorPlacement,readCreatorPlacement});
        if(!readAreaContacts){
          const reason='pet-bullet-receiving-camp-unbound';
          const unbound={...births.spawns[0],contactBindingPending:true,reason};
          (context.depth===0?rootSpawns:result.spawns).push(project(unbound,boundContext));
          result.unhandled.push(project({id:request.id,actorId:request.actorId,actionId:request.actionId,timeMs:request.requestTimeMs,
            sourceKey:request.sourceKey,sourceSequencePath:request.sourceSequencePath,bulletId:request.bulletId,bulletInstanceId:run.id,
            bulletFilterType:filter,skillTargetType:targetType,reason},boundContext));
          return;
        }
        run.petAreaContact=contactReference;
      }
    }
    const hasOwnerBulletBoardCast=request.nativePetCastId&&readOwnerBulletBoardCast?
      type=>readOwnerBulletBoardCast(request.nativePetCastId,type,{timeMs:boundContext.currentBornRequest.bornTimeMs,
        sourceSequencePath:boundContext.currentBornRequest.sourceSequencePath}):undefined;
    const movement=run.definition.initialMovement,rotation=run.definition.initialRotation;
    const creatorCollider=run.sourcePoseReference?.creatorTarget&&request.nativePetCreatorFrame?({timeMs})=>{
      const owner=ownerAt(context.ownerEntityId,timeMs);
      const frame=readPetCreatorFrame?.(context.ownerEntityId,readCreatorPlacement?.(timeMs)??creatorPlacement);
      return {valid:owner.exists&&owner.valid,enabled:!!frame,position:frame?.position,
        rotationEuler:frame?.rotationEuler??creatorPlacement?.rotationEuler,policy:'source-formation-field-collider-reference'};
    }:readCreatorCollider;
    const ownerContacts=run.sourcePoseReference?.creatorTarget&&run.definition.branches.some(branch=>branch.conditions.some(condition=>
      condition.conditionType?.rawValue===18&&condition.campType?.rawValue===4))?
      readPetContactScene?.({camp:'self',instanceId:context.ownerEntityId,creatorPlacement,readCreatorPlacement}):null;
    // BulletFollowMove copies the creator collider's bounds centre and yaw
    // with zero default offsets. Movement changes need their own child pose.
    const followsCreator=request.nativePetContactPolicy==='stationary-assumed-contact-reference'&&
      movement.bulletMoveType?.rawValue===6&&movement.bulletTargetType?.rawValue===3&&movement.followMainControl===false&&
      rotation?.bulletRotateTargetType?.rawValue===0&&rotation.angularSpeedType?.rawValue===0&&rotation.angularSpeed===0&&
      run.definition.branches.every(branch=>!branch.actions.some(action=>action.actionType===4));
    const entry={run,request,context:boundContext,birth:request.requestTimeMs,lastTime:request.requestTimeMs,updateCount:0,
      rank:bullets.length,closed:false,link,budget:createCnBulletFixedClockSession(run),
      session:createCnBulletInjectionSession(run,scenario.enemy.id,{readCreatorCollider:creatorCollider,hasOwnerBulletBoardCast,canBindLinkedShooter:linkedDefinition,
        targetAvailableAtMs,
        readChildDefinition:bulletId=>binding.catalog.bullets.find(definition=>definition.bulletId===bulletId),
        ...(ownerContacts?{readOwnerContacts:(volume,timeMs)=>ownerContacts(volume,timeMs,[Math.floor(timeMs/binding.stepMs),5,entry.rank])}:{}),
        ...(followsCreator?{readCreatorEmitterFrame:()=>readPetCreatorFrame?.(context.ownerEntityId)}:{}),
        ...(readAreaContacts?{readAreaContacts:(timeMs,volume=contactReference)=>readAreaContacts(volume,timeMs,[Math.floor(timeMs/binding.stepMs),5,entry.rank])}:{})}),
      sourceEntityId:state.entityType==='Item'?state.ownerEntityId:context.ownerEntityId};
    if(!entry.sourceEntityId)throw new Error('CN Item bullet requires its source owner identity');
    (context.depth===0?rootSpawns:result.spawns).push(...births.spawns.map(row=>project(row,boundContext)));
    bullets.push(entry);collect(entry,entry.session.drain());
    return entry;
  };
  const emit=(entry,shots,timeMs,path,phase)=>{
    for(const shot of shots){
      const {firingPending,...original}=entry.request;
      if(phase==='fixed-update'&&original.nativePetParentShootFrame&&original.shooter.followBinePos&&
          entry.context.parentSession?.snapshot().running){
        original.nativePetParentShootFrame={...original.nativePetParentShootFrame,...entry.context.parentSession.readPetShootFrame(true),timeMs};
      }
      const launchPose=original.nativePetInstanceId?readPetLaunchPose?.(original,shot,{atCreation:phase==='init'}):null;
      const areaAnchor=original.nativePetInstanceId&&original.shooter.bindBone?readPetFixedAreaAnchor?.(original,shot):null;
      const linked=entry.link;
      const endpoint=born({...original,id:getCnBulletShootEmissionId(original,shot),
        ...(launchPose?{nativePetLaunchPose:launchPose}:{}),
        ...(areaAnchor?{nativePetAreaAnchor:areaAnchor}:{}),
        bulletId:shot.bulletId,shootSlotId:shot.shootSlotId,bornIndex:shot.bornIndex,requestTimeMs:timeMs,
        sourceSequencePath:[...path,shot.updateStepIndex??0,shot.bornIndex],
        ...(linked?{nativeLinkShot:{emitterId:original.id,role:'endpoint',linkBulletId:linked.definition.bulletId,shotIndex:shot.bornIndex}}:{}),
        shooterEmission:{...shot,emitterId:original.id,createdTimeMs:original.requestTimeMs,phase,
          policy:clock.policy,hostPhaseObserved:false,ownerPolicy:clock.ownerPolicy}},entry.context);
      if(linked&&endpoint)linked.nodes.push(endpoint);
    }
  };
  const emitLink=(entry,timeMs,path)=>{
    const link=entry.link,{firingPending,...original}=entry.request;
    link.emitted=true;
    if(link.nodes[0].closed)return;
    const shot={bornIndex:-1,shootSlotId:null,bulletId:link.definition.bulletId,delayTimeMs:0};
    born({...original,...shot,id:getCnBulletShootEmissionId(original,shot),requestTimeMs:timeMs,sourceSequencePath:[...path,0],
      nativeLinkShot:{emitterId:original.id,role:'link',linkBulletId:shot.bulletId,startId:link.nodes[0].run.id,
        targetIds:link.nodes.slice(1).map(node=>node.run.id)},
      shooterEmission:{...shot,emitterId:original.id,createdTimeMs:original.requestTimeMs,phase:'fixed-update',
        policy:clock.policy,hostPhaseObserved:false,ownerPolicy:clock.ownerPolicy}},entry.context,link);
  };
  const add=(request,context)=>{
    if(closed||seen.has(request.id)||request.requestTimeMs!==currentTime||limits&&context.depth>limits.maxDepth)
      throw new Error('CN shared bullet emitter identity, current birth time or descendant limit invalid');
    seen.add(request.id);
    if(context.depth>0&&!limits){result.spawns.push(project(request,context));return;}
    if(!clock){
      if(request.shooter.shotLayoutType.rawValue===4||request.shooter.bulletCount!==1||request.shooter.bullets[0].fields.delayTime!==0)
        throw new Error('CN delayed/batch firing requires an explicit native shooter clock reference');
      const {firingPending,...single}=request;born(single,context);return;
    }
    if(context.depth>0&&!request.firingPending){born(request,context);return;}
    const definition=request.nativePetContactPolicy==='stationary-assumed-contact-reference'&&linkedDefinition(request.shooter);
    const link=definition?{definition,nodes:[],emitted:false}:null;
    const entry={request,context,link,createdAtMs:currentTime,rank:emitters.length,
      agent:createCnBulletShootAgent(request.shooter,{ringReference:clock.ringReference,linked:link!==null}),updates:[]};
    emitters.push(entry);emit(entry,entry.agent.init(),currentTime,[...request.sourceSequencePath,0],'init');
  };
  // A raw request ID addresses the receipt. Its tick never enters the
  // source path. The flattened action index uniquely binds its branch.
  function sourceActuation(entry, id, kind) {
    if (!id.startsWith(entry.run.id + ':')) return null;
    const match = /^\d+:(\d+)(?::contact:\d+)?$/.exec(id.slice(entry.run.id.length + 1));
    if (!match) return null;
    const root = entry.context.rootBornRequest, born = entry.context.currentBornRequest;
    const lineage = entry.context.depth ? entry.context.sourceLineage : rootLineage(root,entry.context.ownerEntityId);
    if (!lineage || !born.sourceKey) return null;
    const action = Number(match[1]), key = kind + ':' + action;
    const counts = entry.sourceActuatorCounts ??= new Map(), last = counts.get(key);
    const request = id.replace(/:contact:\d+$/, '');
    const ordinal = last?.id === request ? last.ordinal : (last?.ordinal ?? -1) + 1;
    counts.set(key, {id:request,ordinal});
    return [[lineage,born.sourceKey,born.bulletId,born.shootSlotId,born.bornIndex??0],action,ordinal];
  }
  function rootLineage(root,ownerEntityId){
    if(!root?.sourceKey||typeof root.actionId!=='string')return null;
    const cast=root.nativeCoffinCastId??root.nativeEnemyCastId;
    const instance=root.summonedItemInstanceId??ownerEntityId;
    const prefix=(cast??root.actionId)+':emitter:';
    const emission=root.id.startsWith(prefix)?root.id.slice(prefix.length):'';
    if(!/^\d+:\d+(?::(?:ring-born|born):\d+)?$/.test(emission))return null;
    const shot=[root.sourceKey,emission,root.bulletId,root.shootSlotId,root.bornIndex??0];
    if(!cast)return shot;
    if(typeof instance!=='string'||!instance.startsWith(root.actionId+':')||!cast.startsWith(instance+':cast:'))return null;
    const birth=instance.slice(root.actionId.length+1),castOrdinal=cast.slice(instance.length+6);
    if(!/^(?:loop:\d+:)?summon:\d+:(?:coffin|elf|enemy)$/.test(birth)||!/^\d+$/.test(castOrdinal))return null;
    return ['summon',birth,Number(castOrdinal),root.skillId,shot];
  }
  function collect(entry,delta){
    for (const event of delta.events) {
      if (!event.targetAdmitted) continue;
      const leaves = event.targetElements.flatMap((ref, index) =>
        ref.type==='ConfigTDamageElementParams' && ref.resolved && Number.isSafeInteger(ref.elementId)
          ? [{index, elementId:ref.elementId}] : []);
      if (!leaves.length) continue;
      const sourceIdentityPath = sourceActuation(entry,event.id,'damage');
      if (sourceIdentityPath) result.journal.push({kind:'source-bullet-actuation-identity',id:event.id,actorId:event.actorId,
        actionId:event.actionId,skillId:event.skillId,targetId:scenario.enemy.id,leaves,sourceIdentityPath});
    }
    // Both Xiaoyu grade branches inject the same wind payload (ast_799,
    // damage leaf ast_796) from a descendant bullet's own-element action.
    // Record the possible addresses. Only settled hits enter completion facts.
    for (const event of delta.ownEvents ?? []) {
      const items=event.ownElements.flatMap((ref,index)=>
        ref.type==='ConfigTSummonElementParams'&&ref.resolved&&Number.isSafeInteger(ref.elementId)&&ref.sourceKey
          ?[{index,elementId:ref.elementId,sourceKey:ref.sourceKey}]:[]);
      const itemSource=items.length&&sourceActuation(entry,event.id,'item-creation');
      if(itemSource)result.journal.push({kind:'source-bullet-item-identity',id:event.id,actorId:event.actorId,
        actionId:event.actionId,skillId:event.skillId,targetId:scenario.enemy.id,items,sourceIdentityPath:itemSource});
      if (event.skillId !== 10101042 || event.consumePackTargetAdmitted !== true) continue;
      const leaves = event.ownElements.flatMap((ref, index) =>
        ref.type === 'ConfigTConsumePackElementParams' && ref.resolved &&
        [101010218, 101010220].includes(ref.elementId) &&
        ref.sourceKey === `Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${ref.elementId}.asset|0`
          ? [{index, elementId:796, consumeElementId:ref.elementId}] : []);
      if (!leaves.length) continue;
      const sourceIdentityPath = sourceActuation(entry, event.id, 'wind-consume');
      if (sourceIdentityPath) result.journal.push({kind:'source-bullet-actuation-identity',id:event.id,actorId:event.actorId,
        actionId:event.actionId,skillId:event.skillId,targetId:scenario.enemy.id,leaves,sourceIdentityPath});
    }
    for(const row of delta.ownEvents??[])row.controlSourceSequencePath=[Math.floor(row.timeMs/binding.stepMs),5,entry.rank];
    for(const row of delta.friendlyEvents??[])row.controlSourceSequencePath=[Math.floor(row.timeMs/binding.stepMs),5,entry.rank];
    const injections=[...delta.events.map(event=>({event,own:false})),...(delta.ownEvents??[]).filter(event=>event.ownReceiverPolicy==='main-hero-owner').map(event=>({event,own:true}))]
      .sort((a,b)=>a.event.timeMs-b.event.timeMs||compareSourceSequencePaths(a.event.sourceSequencePath,b.event.sourceSequencePath));
    for(const {event,own}of injections){
      // Birth/branch paths retain causal identity. Controller queries need
      // the actual shared-world phase at this execution, including switches.
      event.controlSourceSequencePath=[Math.floor(event.timeMs/binding.stepMs),5,entry.rank];
      if(!own&&!event.targetAdmitted)continue;
      for(const ref of own?event.ownElements:event.targetElements)if(ref.type==='ConfigTFreezeFrameElementParams'){
        const journalStart=feedback.journal.length,requestStart=feedback.freezeRequests.length;
        const admitted=consumeFor(entry.request)(event,ref,{timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath},null,{
          policy:own?'source-bullet-own-owner-control-reference':'source-bullet-owner-control-reference',attackerEntityId:entry.context.ownerEntityId,
          ...(entry.request.nativePetInstanceId?{nativePetInstanceId:entry.request.nativePetInstanceId}:{}),
          ...(own?{executorEntityId:entry.context.ownerEntityId}:{}),
          sourceEntityId:entry.sourceEntityId,creatorEntityId:entry.run.id,
          controlSourceSequencePath:event.controlSourceSequencePath});
        if(admitted)event.clockHandledFreezeSources=[...(event.clockHandledFreezeSources??[]),ref.sourceKey];
        if(projectOutput){
          for(let index=journalStart;index<feedback.journal.length;index++)feedback.journal[index]=project(feedback.journal[index],entry.context);
          for(let index=requestStart;index<feedback.freezeRequests.length;index++)feedback.freezeRequests[index]=project(feedback.freezeRequests[index],entry.context);
        }
      }
    }
    for(const key of Object.keys(delta))if(key!=='spawns'){
      const rows=delta[key].map(row=>project(row,entry.context));
      if(key==='friendlyEvents')for(const row of rows)applyFriendlyBulletResources?.(row);
      result[key].push(...rows);
    }
    const emitter=entry.context.emitterRootRequest;
    const petOwner=emitter.nativePetContactPolicy?{nativePetContactPolicy:emitter.nativePetContactPolicy,
      nativePetSkillTargetType:emitter.nativePetSkillTargetType,
      nativePetLockTargetId:entry.request.nativePetLockTargetId??emitter.nativePetLockTargetId,
      nativePetInstanceId:emitter.nativePetInstanceId,nativePetCastId:emitter.nativePetCastId,executionEntityId:emitter.executionEntityId}:{};
    for(const request of delta.spawns){
      const frame=request.nativePetParentShootFrame;
      const rangeTarget=request.nativeRangeTargetId??entry.request.nativePetRangeLineageTargetId;
      const prefix = entry.run.id + ':summon:';
      const tail = request.id.startsWith(prefix) ? request.id.slice(prefix.length) : '';
      const slot = /:(\d+)$/.exec(tail);
      const parentRequest = slot ? tail.slice(0, slot.index) : '';
      const parentPath = slot ? sourceActuation(entry,parentRequest,'descendant') : null;
      add({...request,...petOwner,...(request.nativeRangeTargetId?{nativePetLockTargetId:request.nativeRangeTargetId}:{}),
        ...(rangeTarget?{nativePetRangeLineageTargetId:rangeTarget}:{}),
        ...(frame?{nativePetParentShootFrame:{...frame,timeMs:request.requestTimeMs,
        bulletInstanceId:entry.run.id,actorId:request.actorId,petInstanceId:petOwner.nativePetInstanceId,castId:petOwner.nativePetCastId}}:{})},
      {...entry.context,depth:entry.context.depth+1,sourceLineage:parentPath&&[parentPath,Number(slot[1])],
        ...(frame?{parentSession:entry.session}:{})});
    }
  }
  return {
    addEmitter(request,ownerEntityId){add(request,{ownerEntityId,depth:0,emitterRootRequest:request});},
    readOwnEvents:()=>result.ownEvents,
    beginFrame(tick,phase){
      if(closed||tick.timeMs<=currentTime)throw new Error('CN shared bullet runtime requires an increasing live world frame');
      freezeWorld.readPhase(phase,tick);currentTime=tick.timeMs;lastPhase=phase;
    },
    advance(tick,phase){
      if(closed||currentTime!==tick.timeMs||phase!==lastPhase||advancedAtMs===currentTime)
        throw new Error('CN shared bullet runtime requires its current unconsumed world frame');
      freezeWorld.readPhase(phase,tick);advancedAtMs=currentTime;
      for(const entry of emitters){
        const linkReady=entry.link?.emitted===false&&entry.link.nodes.length>=2;
        if(entry.createdAtMs>=currentTime||entry.cancelled||entry.agent.snapshot().complete&&!linkReady)continue;
        const state=ownerAt(entry.context.ownerEntityId,currentTime);
        const admittedRoot=entry.context.rootBornRequest??entry.context.emitterRootRequest;
        const admittedTime=entry.context.rootBornRequest?.requestTimeMs??currentTime;
        if(!state.exists||!state.valid||isEmitterAdmitted&&!isEmitterAdmitted(admittedRoot,admittedTime)){
          entry.cancelled=true;entry.cancelledAtMs=currentTime;
          result.journal.push(project({kind:'bullet-emitter-cancelled',id:entry.request.id,timeMs:currentTime,
            reason:!state.exists||!state.valid?'source-owner-invalid':'source-cast-interrupted'},entry.context));continue;
        }
        const update=entry.agent.advance({globalTimeSeconds:Math.fround(currentTime/1000),
          globalScale:freezeWorld.entityGlobalScale?.({kind:'actor',id:entry.context.ownerEntityId,
            ignoreEntityGlobalScale:clock.ignoreGlobalTimeScale})??clock.campEntityGlobalScale,
          ignoreGlobalTimeScale:clock.ignoreGlobalTimeScale,canShoot:state.exists&&state.valid&&state.active,
          skillOwnerValid:state.exists&&state.valid,fixedDeltaSeconds:1/scenario.time.fps,maxFixedUpdateFrame:clock.maxFixedUpdateFrame,
          linkWaiting:linkReady});
        const {emitted,...sample}=update;entry.updates.push({timeMs:currentTime,...sample});
        const path=[currentTime/binding.stepMs,4,entry.rank,...(entry.request.parentBulletInstanceId?entry.request.sourceSequencePath:[])];
        // The separate link agent runs before any newly shot endpoints enter its queue.
        if(linkReady&&update.steps>0)emitLink(entry,currentTime,path);
        emit(entry,emitted,currentTime,path,'fixed-update');
      }
      for(const entry of bullets)if(!entry.closed&&entry.birth<currentTime){
        const link=entry.link;
        if(link?.nodes[0].closed){
          result.stops.push(project({bulletInstanceId:entry.run.id,timeMs:currentTime,reason:'source-link-start-removed',
            sourceSequencePath:[currentTime/binding.stepMs,5,entry.rank]},entry.context));
          close(entry);continue;
        }
        const linkedTarget=!link||link.nodes.slice(1).some(node=>!node.closed||link.definition.linkBulletInfo.forkedTargetDeadProcess.rawValue===0);
        const targetAvailable=currentTime>=targetAvailableAtMs;
        const owner=ownerAt(entry.context.ownerEntityId,currentTime);
        const update=entry.budget.advance({timeMs:currentTime,battleTimeSeconds:tick.battleTimeSeconds,
          deltaSeconds:(currentTime-entry.lastTime)/1000,
          entityScale:freezeWorld.entityScale({kind:'bullet',id:entry.run.id,globalScale:tick.globalScale,...freezeConfig.entityFlags.bullet}),
          fixedDeltaSeconds:tick.fixedDeltaSeconds,maxFixedUpdateFrame:tick.maxFixedUpdateFrame,
          sourceSequencePath:[...entry.request.sourceSequencePath,2,entry.updateCount++],
          conditions:entry.run.scenarioPolicy.constantConditions,
          ...(entry.request.nativePetCastId&&readOwnerCastStopped?{ownerCastStopped:readOwnerCastStopped(entry.request.nativePetCastId,currentTime)}:{}),
          ...(!entry.run.petAreaContact&&entry.run.scenarioPolicy.contactBasis==='assumed-overlap-with-native-repeat-admission'?
            {contacts:linkedTarget&&targetAvailable?[scenario.enemy.id]:[]}: {})});
        entry.lastTime=currentTime;
        for(const step of update.ticks){
          if(step.lifetimeSteps===1&&(!owner.exists||!owner.valid||!owner.active)){
            result.stops.push(project({bulletInstanceId:entry.run.id,timeMs:currentTime,reason:'source-owner-not-valid-active',
              ownerEntityId:entry.context.ownerEntityId,sourceSequencePath:[currentTime/binding.stepMs,5,entry.rank]},entry.context));
            close(entry);break;
          }
          entry.session.advance(step);collect(entry,entry.session.drain());
        }
        if(!entry.session.snapshot().running)close(entry);
      }
    },
    drainFeedback(){
      if(feedback.journal.length===feedbackJournalOffset&&feedback.freezeRequests.length===feedbackRequestOffset)return null;
      const delta={journal:feedback.journal.slice(feedbackJournalOffset),freezeRequests:feedback.freezeRequests.slice(feedbackRequestOffset)};
      feedbackJournalOffset=feedback.journal.length;feedbackRequestOffset=feedback.freezeRequests.length;return delta;
    },
    drain(){
      if(rootOffset===rootSpawns.length&&Object.entries(result).every(([key,items])=>outputOffsets[key]===items.length))return null;
      const delta=Object.fromEntries(Object.entries(result).map(([key,items])=>{
        const rows=items.slice(outputOffsets[key]);outputOffsets[key]=items.length;return [key,rows];
      }));
      const roots=rootSpawns.slice(rootOffset);rootOffset=rootSpawns.length;return {result:delta,rootSpawns:roots};
    },
    finish(){
      if(closed)return {result,rootSpawns,feedback};
      for(const entry of bullets)close(entry);
      for(const entry of emitters)result.shooters.push(project({id:entry.request.id,actionId:entry.request.actionId,actorId:entry.request.actorId,
        sourceKey:entry.request.sourceKey,createdTimeMs:entry.createdAtMs,...getCnBulletShootCounts(entry.request.shooter),
        policy:clock.policy,phaseOrder:clock.phaseOrder,hostPhaseObserved:false,ownerPolicy:clock.ownerPolicy,
        ...entry.agent.snapshot(),...(entry.cancelled?{cancelled:true,cancelledAtMs:entry.cancelledAtMs}:{}),updates:entry.updates},entry.context));
      closed=true;return {result,rootSpawns,feedback};
    },
    snapshot:()=>({timeMs:currentTime,emitterCount:emitters.length,bulletCount:bullets.length,closed,hasWorldPhase:lastPhase!=null,
      activeBulletCount:bullets.filter(entry=>!entry.closed).length,
      activeEmitterCount:emitters.filter(entry=>!entry.cancelled&&!entry.agent.snapshot().complete).length}),
  };
}
