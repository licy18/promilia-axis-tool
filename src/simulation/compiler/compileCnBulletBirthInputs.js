// Offline reference policy: resources are ready and activation has no latency.
// This is not a claim about client asynchronous loading or world bone poses.
import {bindCnBulletBirths,compileCnBulletInjectionRuns,supportsCnFreeSpaceTravelSegment} from '../mechanics/cnBulletConditions';
import {resolveCnStaticShooterPose,getCnBulletShootBorn,isCnBulletShootSourceSupported} from '../mechanics/cnBulletShootClock';
import {compileCnBulletShootRequests} from './compileCnBulletShootRequests';
import {snapshotRuntimeDefinition} from '../../domain/immutableRuntimeData';
import {isCnRuntimeIdentity} from './cnSourceSnapshot';

export function compileCnBulletDescendants({scenario,result,binding}) {
  if(binding?.descendants==null)return result;
  const {maxDepth,maxInstances}=binding.descendants;
  if(!Number.isSafeInteger(maxDepth)||maxDepth<1||!Number.isSafeInteger(maxInstances)||maxInstances<1)
    throw new Error('CN descendant birth limits required');
  const output={...structuredClone(result),shooters:[]},seen=new Set();
  let frontier=result.spawns,depth=0;
  while(frontier.length) {
    if(++depth>maxDepth||seen.size+frontier.length>maxInstances)throw new Error('CN descendant birth limit exceeded');
    for(const spawn of frontier) {
      if(seen.has(spawn.id))throw new Error('CN descendant spawn identity repeated');
      seen.add(spawn.id);
    }
    const emitters=frontier.filter(request=>request.firingPending),pendingIds=new Set(emitters.map(request=>request.id));
    if(emitters.length){
      const firing=compileCnBulletShootRequests({scenario,requests:emitters,binding:binding.shooterClock});
      output.shooters.push(...firing.shooters);
      const emitted=firing.spawns.map(({firingPending,...spawn})=>spawn);
      frontier=[...frontier.filter(request=>!pendingIds.has(request.id)),...emitted];
      output.spawns=[...output.spawns.filter(request=>!pendingIds.has(request.id)),...emitted];
      if(seen.size+emitted.length>maxInstances)throw new Error('CN descendant birth limit exceeded');
    }
    const births=bindCnBulletBirths({scenario,spawns:frontier,binding:compileCnBulletBirthInputs({scenario,spawns:frontier,binding})});
    const bound=new Map(births.spawns.map(s=>[s.id,s]));
    output.spawns=output.spawns.map(s=>bound.get(s.id)??s);
    const next=compileCnBulletInjectionRuns(births.runs,scenario.enemy.id);
    for(const key of Object.keys(next))output[key].push(...next[key]);
    frontier=next.spawns;
  }
  return output;
}

export function compileCnBulletBirthInputs({scenario,spawns,binding,incremental=false}) {
  if(!binding) return undefined;
  if(!isCnRuntimeIdentity(scenario)||binding.catalog?.build!==scenario.build||
      binding.policy!=='preloaded-stationary-reference'||!Array.isArray(binding.templates)||
      !Number.isSafeInteger(binding.stepMs)||binding.stepMs<=0)
    throw new Error('CN automatic birth requires explicit current preloaded reference policy');
  const births=spawns.map(request=>{
    const templates=binding.templates.filter(t=>t.bulletId===request.bulletId);
    if(templates.length!==1) throw new Error(`CN automatic birth template missing or ambiguous: bullet ${request.bulletId}, action ${request.actionId}, matches ${templates.length}`);
    const t=request.nativePetOwnerFrame?{...templates[0],contactPolicy:'source-stationary-point-contact-reference'}:templates[0];
    const born=getCnBulletShootBorn(request.shooter,request.bornIndex??0);
    const petDefaultHit=request.nativePetContactPolicy==='stationary-assumed-contact-reference';
    const definitions=binding.fixedOwnerFrame?binding.catalog.bullets?.filter(bullet=>bullet.bulletId===request.bulletId)??[]:[];
    const sourcePose=definitions.length===1?resolveCnStaticShooterPose({request,definition:definitions[0],
      reference:{...binding.fixedOwnerFrame,creatorTarget:binding.creatorTargetsByActorId?.[request.actorId]},sourceSnapshotId:scenario.sourceSnapshot?.id}):null;
    const definition=definitions[0];
    const petTravelDistance=!sourcePose&&petDefaultHit&&supportsCnFreeSpaceTravelSegment(definition?.initialMovement)&&
      definition.branches.some(branch=>branch.conditions.some(condition=>condition.conditionType?.rawValue===2))&&
      definition.branches.every(branch=>branch.actions.filter(action=>action.actionType===4).every(action=>supportsCnFreeSpaceTravelSegment(action.movement)));
    const nativeShot=request.shooterEmission?.policy==='native-shooter-global-grid-reference'&&
      Number.isSafeInteger(request.bornIndex)&&request.shooterEmission.bornIndex===request.bornIndex&&
      request.shooterEmission.bulletId===request.bulletId&&request.shooterEmission.createdTimeMs<=request.requestTimeMs;
    const link=request.nativeLinkShot;
    const linkedShot=link&&nativeShot&&petDefaultHit&&request.parentBulletInstanceId&&request.shooter.buildLink===true&&
      link.emitterId===request.shooterEmission.emitterId&&link.linkBulletId===request.shooter.linkBulletId&&
      (link.role==='endpoint'&&request.bornIndex>=0&&link.shotIndex===request.bornIndex||link.role==='link'&&request.bornIndex===-1);
    const conditionsOnly=t.contactPolicy==='source-condition-reference';
    const assumedContact=t.contactPolicy==='stationary-assumed-contact-reference';
    const boundPoint=t.contactPolicy==='source-stationary-point-contact-reference';
    // Hit assumption is for damage delivery. A contact that can interrupt
    // the projectile program must read its bound trajectory and collider.
    const movementContactBranches=assumedContact&&sourcePose?.nativeDescendantPose&&sourcePose.targetPoint?.body&&
      definition.collision?.geometry?.collision===true&&definition.branches.filter(branch=>
        branch.conditions.some(condition=>condition.conditionType?.rawValue===12)&&branch.actions.some(action=>[2,3,4,9,10].includes(action.actionType)));
    const controllerBox=movementContactBranches?.length>0&&definition.collision.geometry.collisionType?.rawValue===0;
    const controllerSphere=movementContactBranches?.length>0&&definition.collision.geometry.collisionType?.rawValue===1&&
      definition.collision.geometry.bulletCollisionState?.rawValue===1&&movementContactBranches.some(branch=>
        branch.conditions.some(condition=>condition.conditionType?.rawValue===2));
    const controllerContact=controllerBox||controllerSphere;
    const boxContact=controllerBox||boundPoint&&definition?.collision?.geometry?.collisionType?.rawValue===0;
    const withoutGeometry=conditionsOnly||assumedContact||boundPoint;
    if(boundPoint&&(!nativeShot||sourcePose?.emitterOwner?.kind!=='pet'||sourcePose.targetPoint?.id!==scenario.enemy.id||
        !Number.isSafeInteger(t.entityTypeMask)||t.entityTypeMask<=0||t.entityTypeMask>0xffffffff))
      throw new Error('CN source point contact requires the current Pet shooter and declared target');
    const ring=request.shooter?.shotLayoutType?.rawValue===4;
    if(ring&&(!nativeShot||!withoutGeometry||!isCnBulletShootSourceSupported(request.shooter)||
        request.shooterEmission.ring?.policy!=='seeded-per-emitter-local-ring-reference'||
        request.shooterEmission.ring.seed!==binding.shooterClock?.ringReference?.seed||
        request.shooterEmission.ring.worldPoseObserved!==false||request.shooterEmission.ring.randomStateObserved!==false||
        !['x','y','z'].every(k=>Number.isFinite(request.shooterEmission.ring.localPoint?.[k]))))
      throw new Error('CN Ring birth requires its native firing and explicit local-frame reference without world geometry');
    if(t.contactPolicy!=null&&!withoutGeometry)throw new Error('CN bullet reference contact policy unsupported');
    if(withoutGeometry&&(!t.conditions||t.pose||t.contactGeometry||t.motion&&(t.motion.clockOnly!==true||
        t.motion.phaseOrder!=='before-logic'||['initialPosition','direction','targetPosition'].some(key=>t.motion[key]!=null))))
      throw new Error('CN condition reference requires explicit conditions without geometric inputs');
    if(t.conditionState!=null&&t.conditionState!=='source-bullet-instance')throw new Error('CN bullet condition state policy unsupported');
    if(assumedContact&&(!Number.isSafeInteger(t.entityTypeMask)||t.entityTypeMask<=0||t.entityTypeMask>0xffffffff))throw new Error('CN assumed contact requires target entity mask');
    if(!(ring&&withoutGeometry||request.shooter?.shotLayoutType?.rawValue===2||request.shooter?.shotLayoutType?.rawValue===3&&withoutGeometry||request.shooter?.shotLayoutType?.rawValue===1&&
        (request.parentBulletInstanceId||born?.shootSlotId===0||nativeShot&&withoutGeometry))||
        !nativeShot&&(request.shooter?.bulletCount!==1||born?.delayTime!==0)||
        nativeShot&&request.shooter.bulletCount>1&&!withoutGeometry||
        (request.shooter?.linkBulletId!==0||request.shooter?.buildLink===true)&&!linkedShot||born?.bulletId!==request.bulletId||
        !withoutGeometry&&(!t.pose||!t.motion||!t.contactGeometry)||!t.recoveryIdsBySource||
        t.contactGeometry?.target?.targetId!=null&&t.contactGeometry.target.targetId!==scenario.enemy.id||
        !Number.isFinite(t.logicIntervalSeconds)||t.logicIntervalSeconds<=0)
      throw new Error('CN automatic birth requires bound native firing or single zero-delay source and explicit reference scene');
    const updates=[];
    let previous=request.requestTimeMs;
    while(!incremental&&previous<scenario.time.durationMs) {
      const timeMs=Math.min(previous+binding.stepMs,scenario.time.durationMs);
      updates.push({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:(timeMs-previous)/1000,
        entityScale:1,fixedDeltaSeconds:1/scenario.time.fps,
        sourceSequencePath:[...request.sourceSequencePath,2,updates.length],conditions:structuredClone(t.conditions??{}),
        ...(assumedContact&&!controllerContact?{contacts:[scenario.enemy.id]}:{})});
      previous=timeMs;
    }
    return {requestId:request.id,instanceId:`${request.id}:bullet`,timeMs:request.requestTimeMs,
      sourceSequencePath:[...request.sourceSequencePath,0],
      activation:{timeMs:request.requestTimeMs,sourceSequencePath:[...request.sourceSequencePath,1]},
      ...(petTravelDistance?{motion:{clockOnly:true,phaseOrder:'before-logic',initialMoveLifeTimeSeconds:0,petTravelDistanceReference:true}}:
        withoutGeometry&&(t.motion||petDefaultHit)?{motion:structuredClone(t.motion??{
        clockOnly:true,phaseOrder:'before-logic',initialMoveLifeTimeSeconds:0})}:{}),
      ...(sourcePose?{pose:{position:sourcePose.position,direction:sourcePose.direction},
        motion:{phaseOrder:'before-logic',initialMoveLifeTimeSeconds:0},sourcePoseReference:sourcePose}:{}),
      ...(t.targetAcquisition?{targetAcquisition:structuredClone(t.targetAcquisition)}:{}),
      ...(sourcePose?.targetPoint||sourcePose?.creatorTarget?{targetAcquisition:{policy:'stationary-point-query-from-source-motion-reference',
        initialLockTargetId:sourcePose.targetPoint?.id??null,
        ...(sourcePose.targetPoint?{targetPoint:sourcePose.targetPoint}:{}),
        ...(sourcePose.creatorTarget?{creatorTarget:sourcePose.creatorTarget}:{})}}:{}),
      ...(assumedContact?{contactTargetId:scenario.enemy.id,contactEntityTypeMask:t.entityTypeMask}:{}),
       ...(boundPoint||controllerContact?{contactTargetId:scenario.enemy.id,contactGeometry:{
         policy:boxContact?'stationary-box-sweep-reference':controllerSphere?'stationary-sphere-sweep-reference':'stationary-sphere-overlap-reference',
         initialSeconds:0,
         target:{targetId:scenario.enemy.id,shape:'point',center:structuredClone(sourcePose.targetPoint.position),radius:0,entityTypeMask:t.entityTypeMask,
           ...((boxContact||controllerSphere)&&sourcePose.targetPoint.body?{body:sourcePose.targetPoint.body,rotation:sourcePose.targetPoint.rotation}:{})}}}:{}),
      ...(!withoutGeometry?{pose:structuredClone(t.pose),motion:structuredClone(t.motion),contactTargetId:scenario.enemy.id,
      contactGeometry:{...structuredClone(t.contactGeometry),target:{...structuredClone(t.contactGeometry.target),targetId:scenario.enemy.id}}}:{}),
      recoveryIdsBySource:snapshotRuntimeDefinition(t.recoveryIdsBySource),
      lifetimeClock:{initialSeconds:0},logicClock:{initialSeconds:0,intervalSeconds:t.logicIntervalSeconds},
      fixedClock:{remainderSeconds:0,contextPolicy:'constant-within-update',maxFixedUpdateFrame:binding.shooterClock?.maxFixedUpdateFrame??1,updates},
      scenarioPolicy:{id:binding.policy,birthTimingBasis:'scenario-assumption',poseBasis:sourcePose?'source-shooter-fixed-owner-reference':withoutGeometry?'unbound-condition-reference':'explicit-world-pose',
        ...(petDefaultHit?{petContactReference:request.nativePetContactPolicy,sceneryRaycastReference:'no-scene-obstacle',
          initialPetLockTargetId:request.nativePetLockTargetId??null}:{}),
        ...(nativeShot?{firingClockPolicy:request.shooterEmission.policy,firingHostPhaseObserved:false}:{}),
        ...(t.conditionState?{conditionState:t.conditionState}:{}),
        ...(assumedContact?{contactBasis:controllerBox?'source-pet-controller-box-on-fixed-scene':
          controllerSphere?'source-pet-controller-sphere-on-fixed-scene':'assumed-overlap-with-native-repeat-admission'}:{}),
         ...(boundPoint?{contactBasis:'source-projectile-sphere-on-declared-target-point'}:{}),
        constantConditions:structuredClone(t.conditions??{})}};
  });
  return {catalog:binding.catalog,births};
}
