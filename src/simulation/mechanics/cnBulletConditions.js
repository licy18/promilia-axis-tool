import {evaluateCnAnimationCurve,advanceCnNativeFrameBudget} from './cnNativeCurve';
import {advanceCnBulletTrackDirection,normalizeCnBulletVector,distanceCnBulletPositions,supportsCnCreatorFollow,supportsCnInertialParabola} from './cnBulletSteering';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {createCnBulletBoxContacts,createCnBulletSphereContacts,createCnBulletSweptSphereVolume,intersectsCnContactRay,intersectsCnFlatGroundSphere,projectCnContactCapsules,queryCnBulletRangeCylinder,queryCnStationaryTargetPoint} from './cnCollisionGeometry';
import {createCnBulletTargetState} from './cnBulletTargetState';
import {cnBulletFacingEuler,resolveCnStaticShooterPose,isCnBulletShootSourceSupported,transformCnBulletFrameOffset,getCnBulletShootBorn,resolveCnBulletRotationReset} from './cnBulletShootClock';
import {isImmutableRuntimeDefinition} from '../../domain/immutableRuntimeData';

const bulletCatalogIndexCache = new WeakMap();
function getBulletCatalogIndex(bullets) {
  if (!Array.isArray(bullets)) return new Map();
  if (isImmutableRuntimeDefinition(bullets)) {
    let cached = bulletCatalogIndexCache.get(bullets);
    if (cached) return cached;
    cached = buildBulletIndex(bullets);
    bulletCatalogIndexCache.set(bullets, cached);
    return cached;
  }
  return buildBulletIndex(bullets);
}
function buildBulletIndex(bullets) {
  const map = new Map();
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    let list = map.get(b.bulletId);
    if (!list) { list = []; map.set(b.bulletId, list); }
    list.push(b);
  }
  return map;
}

export function compileCnBulletFixedClock(run) {
  const clock=run.fixedClock;
  if(!clock) return {run,plan:null};
  if(!Array.isArray(clock.updates))throw new Error('CN fixed clock requires lifetime/logic clocks, selected update context and no manual ticks');
  const session=createCnBulletFixedClockSession(run),ticks=[];
  for(const update of clock.updates)ticks.push(...session.advance(update).ticks);
  return {run:{...run,ticks},plan:session.finish()};
}

// The batch entry above uses this same clock. A shared world can supply each
// update's current scale after earlier output, without precomputing its future.
// Element admission and the shared-world connection are separate consumers.
export function createCnBulletFixedClockSession(run) {
  const clock=run.fixedClock;
  if(!clock)throw new Error('CN fixed clock session requires its native clock policy');
  if(run.ticks!=null||!run.lifetimeClock||!run.logicClock||clock.contextPolicy!=='constant-within-update'||
      clock.updates!=null&&!Array.isArray(clock.updates)||!Number.isFinite(clock.remainderSeconds))
    throw new Error('CN fixed clock requires lifetime/logic clocks, selected update context and no manual ticks');
  if(run.motion&&run.motion.phaseOrder!=='before-logic') throw new Error('CN automatic fixed motion must precede logic');
  const updates=[];
  let remainder=clock.remainderSeconds,last=-1,closed=false;
  const advance=update=>{
    if(closed)throw new Error('CN fixed clock session is finished');
    const {deltaSeconds,entityScale,...context}=update;
    if(!Number.isInteger(update.timeMs)||update.timeMs<last||!Array.isArray(update.sourceSequencePath)||
        !update.sourceSequencePath.length||!update.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
        ['lifetimeSteps','lifeTimeSeconds','logicUpdateAllowed','motionUpdateAllowed','motionDeltaSeconds'].some(k=>update[k]!=null))
      throw new Error('CN fixed clock update identity/order or manual fields invalid');
    if(run.activation&&(update.timeMs<run.activation.timeMs||update.timeMs===run.activation.timeMs&&
        compareSourceSequencePaths(update.sourceSequencePath,run.activation.sourceSequencePath)<=0))
      throw new Error('CN fixed clock updates must follow activation');
    const result=advanceCnNativeFrameBudget({kind:'bullet',deltaSeconds,entityScale,
      fixedDeltaSeconds:update.fixedDeltaSeconds,remainderSeconds:remainder,
      maxFixedUpdateFrame:update.maxFixedUpdateFrame??clock.maxFixedUpdateFrame});
    if(result.steps>10000) throw new Error('CN fixed clock update exceeds supported step count');
    remainder=result.remainderSeconds;last=update.timeMs;
    const sampled={timeMs:update.timeMs,...result},ticks=[];updates.push(sampled);
    for(let i=0;i<Math.max(1,result.steps);i++) ticks.push({...context,
      ...(run.motion?{motionUpdateAllowed:result.steps>0,motionDeltaSeconds:Math.fround(update.fixedDeltaSeconds)}:{}),
      lifetimeSteps:result.steps>0?1:0,sourceSequencePath:[...update.sourceSequencePath,i]});
    return {ticks,update:sampled};
  };
  return {advance,snapshot:()=>({remainderSeconds:remainder,lastTimeMs:last,updateCount:updates.length,closed}),
    finish(){closed=true;return {bulletInstanceId:run.id,updates:[...updates],remainderSeconds:remainder,
      contextPolicy:clock.contextPolicy,scope:'generated-input-plan'};}};
}

import {isCnRuntimeBuild} from '../compiler/cnSourceSnapshot';

export function bindCnBulletBirths({scenario,spawns,binding}) {
  if(!binding) return {runs:[],spawns:structuredClone(spawns),pending:spawns.map(s=>s.id)};
  const {catalog,births}=binding;
  if(catalog?.kind!=='cn-hero-bullet-source'||catalog.build!==(scenario.build??'2160028')||!Array.isArray(catalog.bullets)||!Array.isArray(births))
    throw new Error('CN births require current bullet catalog and birth records');
  const requests=new Map(spawns.map(s=>[s.id,s])),matched=new Map(),instances=new Set(),runs=[];
  if(requests.size!==spawns.length) throw new Error('CN spawn request identity ambiguous');
  const actorById=new Map(scenario.actors.map(a=>[a.id,a]));
  const bulletById=getBulletCatalogIndex(catalog.bullets);
  const path=p=>Array.isArray(p)&&p.length&&p.every(n=>Number.isSafeInteger(n)&&n>=0);
  for(const birth of births) {
    const birthTicks=birth.fixedClock?.updates??birth.ticks;
    const request=requests.get(birth.requestId),actor=actorById.get(request?.actorId);
    const pet=request?.nativePetInstanceId&&catalog.petOwnersByInstanceId?.[request.nativePetInstanceId];
    const petContactBasis=birth.scenarioPolicy?.contactBasis;
    const boundControllerBox=petContactBasis==='source-pet-controller-box-on-fixed-scene'&&request?.parentBulletInstanceId&&
      birth.sourcePoseReference?.nativeDescendantPose===true&&birth.contactGeometry?.policy==='stationary-box-sweep-reference'&&
      birth.contactGeometry.target?.targetId===scenario.enemy.id&&birth.contactGeometry.target.body;
    const boundControllerSphere=petContactBasis==='source-pet-controller-sphere-on-fixed-scene'&&
      birth.sourcePoseReference?.nativeDescendantPose===true&&birth.contactGeometry?.policy==='stationary-sphere-sweep-reference'&&
      birth.contactGeometry.target?.targetId===scenario.enemy.id&&birth.contactGeometry.target.body;
    const ownerBound=request?.nativePetInstanceId?pet?.actorId===actor?.id&&request.executionEntityId===request.nativePetInstanceId&&
      typeof request.nativePetCastId==='string'&&request.actionId===null&&pet?.bulletIds.includes(request.bulletId)&&
      (pet.contactPolicy?pet.contactPolicy===request.nativePetContactPolicy&&
        (petContactBasis==='assumed-overlap-with-native-repeat-admission'||boundControllerBox||boundControllerSphere)&&
        (!request.nativePetPlacement||JSON.stringify(pet.placement)===JSON.stringify(request.nativePetPlacement)):
        JSON.stringify(pet.frame)===JSON.stringify(request.nativePetOwnerFrame)&&birth.sourcePoseReference?.emitterOwner?.kind==='pet'):
      (catalog.ownerKeysByActorId?.[actor?.id]??catalog.ownerKey)===`hero:${actor?.characterId}`;
    if(!request||matched.has(birth.requestId)||!birth.instanceId||instances.has(birth.instanceId)||
        !actor||!ownerBound||!Number.isInteger(birth.timeMs)||
        birth.timeMs<request.requestTimeMs||birth.timeMs>scenario.time.durationMs||!path(birth.sourceSequencePath)||
        birth.timeMs===request.requestTimeMs&&compareSourceSequencePaths(birth.sourceSequencePath,request.sourceSequencePath)<=0||
        !Array.isArray(birthTicks)||birth.fixedClock&&birth.ticks!=null||['actorId','actionId','skillId','definition'].some(k=>birth[k]!=null))
      throw new Error('CN birth record identity or source ordering invalid');
    const definitions=bulletById.get(request.bulletId)??[];
    if(definitions.length!==1) throw new Error('CN born bullet definition missing or ambiguous');
    if(birth.sourcePoseReference){
      const expected=resolveCnStaticShooterPose({request,definition:definitions[0],reference:birth.sourcePoseReference,
        sourceSnapshotId:scenario.sourceSnapshot?.id});
      if(!expected||JSON.stringify(expected)!==JSON.stringify(birth.sourcePoseReference)||
          JSON.stringify(birth.pose)!==JSON.stringify({position:expected.position,direction:expected.direction}))
        throw new Error('CN source shooter pose differs from its current source');
    }
    if(birthTicks.some(t=>!Number.isInteger(t.timeMs)||t.timeMs>scenario.time.durationMs||t.timeMs<birth.timeMs||t.timeMs===birth.timeMs&&(!path(t.sourceSequencePath)||
        compareSourceSequencePaths(t.sourceSequencePath,birth.sourceSequencePath)<=0))) throw new Error('CN bullet tick precedes birth');
    if(birth.pose&&!['position','direction'].every(k=>['x','y','z'].every(axis=>Number.isFinite(birth.pose[k]?.[axis])&&Number.isFinite(Math.fround(birth.pose[k][axis])))))
      throw new Error('CN birth pose must bind finite world position and direction');
    if(birth.motion&&!birth.pose&&(birth.motion.clockOnly!==true||birth.motion.phaseOrder!=='before-logic'||
        birth.scenarioPolicy?.poseBasis!=='unbound-condition-reference'||
        ['initialPosition','direction','targetPosition'].some(key=>birth.motion[key]!=null)))
      throw new Error('CN born movement requires resolved world pose or an explicit position-free clock');
    if(birth.activation && (!Number.isInteger(birth.activation.timeMs)||birth.activation.timeMs<birth.timeMs||
        birth.activation.timeMs>scenario.time.durationMs||!path(birth.activation.sourceSequencePath)||
        birth.activation.timeMs===birth.timeMs&&compareSourceSequencePaths(birth.activation.sourceSequencePath,birth.sourceSequencePath)<=0))
      throw new Error('CN bullet activation must follow creation in source order');
    const owner=request.independentBulletOwner,heroOwner=!pet&&(!request.independentInstanceId||
      owner?.policy==='native-independent-bullet-owner-reference'&&owner.instanceId===request.independentInstanceId&&owner.ownerActorId===request.actorId);
    runs.push({id:birth.instanceId,actorId:request.actorId,actionId:request.actionId,skillId:request.skillId,
      ownReceiverPolicy:heroOwner&&(!request.parentBulletInstanceId||request.ownReceiverPolicy==='main-hero-owner')?'main-hero-owner':null,
      definition:{...structuredClone(definitions[0]),build:catalog.build},
       ...(birth.sourcePoseReference&&!pet&&!request.parentBulletInstanceId&&!request.independentInstanceId?{sourceShooterEuler:structuredClone(request.shooter.shootDir)}:{}),
      ...(birth.fixedClock?{fixedClock:structuredClone(birth.fixedClock)}:{ticks:structuredClone(birth.ticks)}),
      ...(birth.activation?{activation:structuredClone(birth.activation)}:{}),
      ...(birth.lifetimeClock?{lifetimeClock:structuredClone(birth.lifetimeClock)}:{}),
      ...(birth.logicClock?{logicClock:structuredClone(birth.logicClock)}:{}),
      ...(birth.contactGeometry?{contactGeometry:structuredClone(birth.contactGeometry)}:{}),
      recoveryIdsBySource:birth.recoveryIdsBySource,contactTargetId:birth.contactTargetId,contactEntityTypeMask:birth.contactEntityTypeMask,
      ...(birth.scenarioPolicy?{scenarioPolicy:structuredClone(birth.scenarioPolicy)}:{}),
      ...(birth.sourcePoseReference?{sourcePoseReference:structuredClone(birth.sourcePoseReference)}:{}),
      ...(birth.motion?{motion:{...birth.motion,...(birth.pose?{initialPosition:birth.pose.position,direction:birth.pose.direction}:{})}}:{})});
    if(birth.targetAcquisition)runs.at(-1).targetAcquisition=structuredClone(birth.targetAcquisition);
    matched.set(birth.requestId,birth);instances.add(birth.instanceId);
  }
  return {runs,pending:spawns.filter(s=>!matched.has(s.id)).map(s=>s.id),spawns:spawns.map(s=>{
    const b=matched.get(s.id);return b?{...s,birthTimePending:false,poseBindingPending:!b.pose,instanceId:b.instanceId,bornTimeMs:b.timeMs,
      ...(b.activation?{runningTimeMs:b.activation.timeMs}: {}),
      ...(b.scenarioPolicy?{scenarioPolicy:structuredClone(b.scenarioPolicy)}:{})}:structuredClone(s);
  })};
}

export function advanceCnBulletLinePosition({position,direction,speed,deltaSeconds}) {
  const f=Math.fround,axes=['x','y','z'];
  if(![speed,deltaSeconds,...axes.map(k=>position?.[k]),...axes.map(k=>direction?.[k])]
    .every(v=>Number.isFinite(v)&&Number.isFinite(f(v)))||deltaSeconds<0)
    throw new Error('CN line movement requires finite bound position/direction and delta');
  const distance=f(f(speed)*f(deltaSeconds));
  const next=Object.fromEntries(axes.map(k=>[k,f(f(position[k])+f(f(direction[k])*distance))]));
  if(!Object.values(next).every(Number.isFinite)) throw new Error('CN line position overflow');
  return next;
}

export function supportsCnFreeSpaceTravelSegment(p) {
  return [0,2].includes(p?.bulletMoveType?.rawValue)&&p.speedType?.rawValue===0&&Number.isFinite(Math.fround(p.speed))&&
    p.baseShooter===false&&p.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue===0;
}

export function createCnBulletMovementClock({parameters,initialMoveLifeTimeSeconds=0,initialPosition,direction,initialRotationEuler,targetPosition,clockOnly=false,resolveTargetPosition,readCreatorFollowFrame,lineDistanceReference=false,petTravelDistanceReference=false,shooterOwnerFrame,shooterFrame,flatGroundHeight}) {
  if(clockOnly&&[initialPosition,direction,targetPosition].some(value=>value!=null))throw new Error('CN position-free movement clock cannot claim a trajectory');
  let current=structuredClone(parameters),time=Math.fround(initialMoveLifeTimeSeconds);
  let position=initialPosition?structuredClone(initialPosition):null;
  let boundDirection=direction?structuredClone(direction):null,rotationSpeed=parameters?.startRotateSpeed,steering=null;
  let rotationEuler=initialRotationEuler?{...initialRotationEuler}:null;
  const nativeTracking=typeof resolveTargetPosition==='function';
  const nativeLineDistance=lineDistanceReference===true,nativeScalarTravel=nativeLineDistance||petTravelDistanceReference;
  const nativeDistanceReference=nativeTracking||nativeScalarTravel;
  const distanceReferencePolicy=petTravelDistanceReference?'source-free-space-line-track-distance-reference':'source-free-space-line-distance-reference';
  let bornPosition=initialPosition?structuredClone(initialPosition):null,curMoveDistance=0,controllerMoveDistance=0,trackMode=null,trackState=null,trackPosition=null;
  let terrainStopped=false,parabolaDirection=null;
  const f=Math.fround,flatGround=nativeTracking&&Number.isFinite(flatGroundHeight);
  const groundFields=p=>p.bulletAdGroundParameter?.fields;
  const groundMode=p=>groundFields(p)?.adhereGroundType?.rawValue;
  const hasMoveOrigin=p=>p.baseShooter===false||p.baseShooter===true&&p.bulletMoveType?.rawValue===2&&
    ['x','y','z'].every(axis=>Number.isFinite(shooterFrame?.position?.[axis])&&Number.isFinite(shooterFrame?.rotationEuler?.[axis]));
  const supportsGround=p=>{
    if(groundMode(p)===0)return true;
    const g=groundFields(p);
    const mode=groundMode(p);
    return flatGround&&([2,3].includes(mode)||mode===1&&p.horizontal===true)&&
      [g.groundHeight,g.groundHeightUpRange,g.groundHeightDownRange,g.allowGroundHeightDifference,g.adhereToTheGroundVecSpeed]
        .every(value=>Number.isFinite(f(value)))&&typeof g.forceAdGroundIgnoreRot==='boolean';
  };
  const planeInRayRange=pointY=>{
    const distance=f(f(pointY+10)-flatGroundHeight);
    return distance>=0&&distance<=30;
  };
  const validate=p=>{
    const moveType=p?.bulletMoveType?.rawValue;
    if(!([0,2].includes(moveType)||rotationEuler&&moveType===3||nativeTracking&&rotationEuler&&supportsCnInertialParabola(p)||
        readCreatorFollowFrame&&supportsCnCreatorFollow(p)||
        flatGround&&moveType===7&&groundMode(p)===0||clockOnly&&[1,3,4,5,6,7].includes(moveType))||
        ![0,1].includes(p.speedType?.rawValue)||!Number.isInteger(p.bulletTargetType?.rawValue)||
        p.speedType.rawValue===0&&!Number.isFinite(Math.fround(p.speed)))
      throw new Error('CN movement clock requires supported line/track curve configuration');
    if(p.speedType.rawValue===1)evaluateCnAnimationCurve(p.speedCurve?.fields,0);
  };
  validate(current);
  const validateNativeLine=p=>{
    if(nativeTracking||!clockOnly||position||p.bulletMoveType.rawValue!==0||p.bulletTargetType.rawValue!==0||p.speedType.rawValue!==0||
        p.baseShooter!==false||p.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue!==0)
      throw new Error('CN native line distance requires a position-free constant-speed free-space source line');
  };
  if(nativeLineDistance)validateNativeLine(current);
  if(petTravelDistanceReference&&(!clockOnly||nativeTracking||!supportsCnFreeSpaceTravelSegment(current)))
    throw new Error('CN pet travel distance requires a constant-speed free-space source segment');
  if(position) {
    if(!hasMoveOrigin(current)||!supportsGround(current))
      throw new Error('CN line path requires source free-space configuration or a declared supported terrain plane');
    position=advanceCnBulletLinePosition({position,direction:boundDirection,speed:0,deltaSeconds:0});
  }
  if(!Number.isFinite(time)||time<0) throw new Error('CN movement initial lifetime invalid');
  const initNativeTrack=()=>{
    if(!position||clockOnly||current.bulletMoveType.rawValue!==2||![0,1,3].includes(current.bulletTargetType.rawValue)||
        typeof current.horizontal!=='boolean'||
        !hasMoveOrigin(current)||typeof current.forceToDecoyTarget!=='boolean'||
        !supportsGround(current)||
        !['x','y','z'].every(axis=>Number.isFinite(current.shooterOffset?.[axis])))
      throw new Error('CN native tracking requires source target configuration and a bound owner-frame position');
    const target=resolveTargetPosition(current.bulletTargetType.rawValue);
    if(target&&!['x','y','z'].every(axis=>Number.isFinite(target[axis])))throw new Error('CN native tracking target is incomplete');
    const fallbackFrame=current.baseShooter?shooterFrame:shooterOwnerFrame;
    trackPosition=target&&!current.forceToDecoyTarget?structuredClone(target):fallbackFrame?
      transformCnBulletFrameOffset(fallbackFrame,current.shooterOffset):structuredClone(current.shooterOffset);
    trackMode=target&&!current.forceToDecoyTarget?'dynamic-target':Object.values(current.shooterOffset).every(value=>value===0)?'none':'static-point';
    trackState=trackMode==='none'?'none':'tracking';controllerMoveDistance=0;position=structuredClone(bornPosition);
  };
  const initNativeTransfer=()=>{
    // BulletTransferMove.Init applies its destination once. In this source
    // shape GetTargetMatrix4x4 uses the actual lock, even when the move's
    // tracking target mode is None. Both authored offsets here are zero.
    if(!rotationEuler||current.bulletTransformTargetType?.rawValue!==0||current.bulletRotateTargetType?.rawValue!==0||
        !['x','y','z'].every(axis=>current.targetOffset?.[axis]===0&&current.targetEur?.[axis]===0)||
        !Number.isFinite(current.maxTransformDistance)||!Number.isFinite(current.decoyTargetDistance)||
        current.baseShooter!==false||!supportsGround(current))throw new Error('CN transfer requires a bound native target matrix and source offsets');
    const target=resolveTargetPosition(1),delta=target&&Object.fromEntries(['x','y','z'].map(axis=>[axis,f(target[axis]-bornPosition[axis])]));
    const clamped=!target||current.maxTransformDistance>0&&distanceCnBulletPositions(target,bornPosition)>f(current.maxTransformDistance);
    const scanDirection=delta?normalizeCnBulletVector(delta):boundDirection;
    position=clamped?advanceCnBulletLinePosition({position:bornPosition,direction:scanDirection,speed:current.decoyTargetDistance,deltaSeconds:1}):{...target};
    rotationEuler=cnBulletFacingEuler(boundDirection);
    trackMode='none';trackState='none';trackPosition=target??null;controllerMoveDistance=curMoveDistance=0;
  };
  const initNativeMove=()=>{
    parabolaDirection=supportsCnInertialParabola(current)?{...boundDirection}:null;
    if(current.bulletMoveType.rawValue===3)initNativeTransfer();
    else if(readCreatorFollowFrame&&supportsCnCreatorFollow(current)){
      trackMode='none';trackState='none';trackPosition=null;controllerMoveDistance=0;position=structuredClone(bornPosition);
    }else if([0,7].includes(current.bulletMoveType.rawValue)||parabolaDirection){
      if(clockOnly||!position||![0,1].includes(current.bulletTargetType.rawValue)||current.baseShooter!==false||
          !supportsGround(current))
        throw new Error('CN native line-to-track requires a bound free-space source line');
      trackMode='none';trackState='none';trackPosition=null;controllerMoveDistance=0;position=structuredClone(bornPosition);
    }else initNativeTrack();
    // BulletGroundMoveDecorator.Decorator can apply an immediate position or
    // direction change and writes that displacement to curMoveDistance.
    const mode=groundMode(current);
    if(mode===3){
      const previous=position;
      if(planeInRayRange(position.y))position={...position,y:f(flatGroundHeight)};
      controllerMoveDistance=curMoveDistance=distanceCnBulletPositions(previous,position);
      if(rotationEuler&&!groundFields(current).forceAdGroundIgnoreRot)rotationEuler=cnBulletFacingEuler(boundDirection);
    }else if([1,2].includes(mode)&&current.horizontal){
      boundDirection=normalizeCnBulletVector({...boundDirection,y:0});
      if(mode===1&&rotationEuler)rotationEuler=cnBulletFacingEuler(boundDirection);
      curMoveDistance=0;
    }
  };
  if(nativeTracking)initNativeMove();
  const speedAt=()=>current.speedType.rawValue===0?{value:Math.fround(current.speed)}:evaluateCnAnimationCurve(current.speedCurve.fields,time);
  const snapshot=()=>({currentMoveLifeTimeSeconds:time,bulletMoveType:current.bulletMoveType.rawValue,
    bulletTargetType:current.bulletTargetType.rawValue,speed:speedAt(),
    position:position?structuredClone(position):null,trajectoryPending:!nativeTracking,
    ...(nativeTracking?{curMoveDistance,controllerMoveDistance,trackMode,trackState,bornPosition:structuredClone(bornPosition)}:{}),
    ...(flatGround?{groundHeight:flatGroundHeight,groundMode:groundMode(current),terrainStopped}:{}),
    ...(nativeScalarTravel?{curMoveDistance,controllerMoveDistance,distanceReferencePolicy}:{})});
  return {
    clockOnly,nativeTracking,nativeDistanceReference,
    readContactPose:()=>({position,direction:boundDirection,...(rotationEuler?{rotationEuler}:{})}),
    resetRotation(source){
      const reset=resolveCnBulletRotationReset(rotationEuler,source);
      rotationEuler=reset.rotationEuler;
      boundDirection=reset.direction;
      return reset;
    },
    advance(deltaSeconds) {
      if(!Number.isFinite(deltaSeconds)||deltaSeconds<0||!Number.isFinite(Math.fround(time+Math.fround(deltaSeconds))))
        throw new Error('CN movement delta invalid');
      if(terrainStopped)return {...snapshot(),steering:null};
      time=Math.fround(time+Math.fround(deltaSeconds));
      if(nativeTracking&&current.bulletMoveType.rawValue===3)return {...snapshot(),steering:null};
      if(nativeScalarTravel){
        // Line and Track both advance by speed along a unit direction in free space.
        // This binds travelled distance only; no point or overlap is inferred.
        const distance=Math.abs(Math.fround(Math.fround(deltaSeconds)*Math.fround(speedAt().value)));
        controllerMoveDistance=Math.fround(controllerMoveDistance+distance);curMoveDistance=controllerMoveDistance;
      }
      if(position) {
        const speed=speedAt().value;
        const previous=structuredClone(position);
        if(nativeTracking){
          steering=null;
          if(trackState==='tracking'){
            const target=trackMode==='dynamic-target'?resolveTargetPosition(current.bulletTargetType.rawValue):trackPosition;
            if(!target)trackState='stop-track';
            else {
              trackPosition=structuredClone(target);
              const next=advanceCnBulletTrackDirection({position,direction:boundDirection,targetPosition:target,speed,deltaSeconds,
                rotationSpeed,rotationAcceleration:current.rotateAcceleratedSpeed,captureDistance:current.captureDistance,horizontal:current.horizontal});
              rotationSpeed=next.rotationSpeed;
              if(trackMode==='static-point'&&next.captured)trackState='stop-track';else boundDirection=next.direction;
              steering={...next,direction:structuredClone(boundDirection),angleDegrees:trackState==='stop-track'?0:next.angleDegrees,trackState};
            }
          }
        } else if(current.bulletMoveType.rawValue===2) {
          if(!targetPosition) position=null;
          else {
            if(current.horizontal!==false||current.bulletTargetType.rawValue!==3) throw new Error('CN bound track path supports non-horizontal creator target only');
            steering=advanceCnBulletTrackDirection({position,direction:boundDirection,targetPosition,speed,deltaSeconds,
              rotationSpeed,rotationAcceleration:current.rotateAcceleratedSpeed,captureDistance:current.captureDistance});
            boundDirection=steering.direction;rotationSpeed=steering.rotationSpeed;
          }
        }
        if(position){
          // StableMove holds its initialized position and direction, even
          // when ChangeMoveType leaves a previous speed configured.
          if(readCreatorFollowFrame&&supportsCnCreatorFollow(current)){
            const frame=readCreatorFollowFrame();
            if(frame){
              position={...frame.position};rotationEuler={...frame.rotationEuler};
              boundDirection=normalizeCnBulletVector(transformCnBulletFrameOffset({position:{x:0,y:0,z:0},rotationEuler},{x:0,y:0,z:1}));
            }
          }else if(parabolaDirection){
            // Untargeted BulletParabolaMove uses the original launch vector
            // for velocity and subtracts gravity at the current move lifetime.
            const travel=f(f(deltaSeconds)*speed),down=f(f(deltaSeconds)*f(time*current.g));
            position={x:f(previous.x+f(parabolaDirection.x*travel)),
              y:f(f(previous.y-down)+f(parabolaDirection.y*travel)),
              z:f(previous.z+f(parabolaDirection.z*travel))};
            if(f(time-f(deltaSeconds))>0)boundDirection=normalizeCnBulletVector({
              x:f(position.x-previous.x),y:f(position.y-previous.y),z:f(position.z-previous.z)});
            rotationEuler=cnBulletFacingEuler(boundDirection);
          }else position=current.bulletMoveType.rawValue===7?structuredClone(bornPosition):
              advanceCnBulletLinePosition({position,direction:boundDirection,speed,deltaSeconds});
          const mode=groundMode(current);
          if(flatGround&&mode!==0){
            const g=groundFields(current),height=f(flatGroundHeight+g.groundHeight),difference=f(previous.y-height);
            const reached=planeInRayRange(position.y)&&Math.abs(difference)<=f(g.allowGroundHeightDifference);
            if(mode===1){
              // ForwardFollowGround samples the flat terrain ray, then
              // snaps height unless its second ray rejects a jump over 5 m.
              const lower=f(g.groundHeight-g.groundHeightDownRange),upper=f(g.groundHeight+g.groundHeightUpRange);
              const followsPlane=planeInRayRange(position.y)&&(!(difference<lower||difference>upper)||Math.abs(difference)<=5);
              // The decorated parabola supplies the ground probe point. The
              // decorator then advances using its horizontal movement heading.
              if(parabolaDirection){
                boundDirection=normalizeCnBulletVector({...boundDirection,y:0});
                position=advanceCnBulletLinePosition({position:previous,direction:boundDirection,speed,deltaSeconds});
              }
              if(followsPlane)position.y=height;
            }
            if(mode===2&&reached){
              const correction=f(f(f(deltaSeconds)*speed)*g.adhereToTheGroundVecSpeed);
              if(difference>=f(g.groundHeightUpRange))position.y=f(position.y-correction);
              if(difference<=f(-g.groundHeightDownRange))position.y=f(position.y+correction);
            }
            if(mode===3){
              if(!g.forceAdGroundIgnoreRot)boundDirection=normalizeCnBulletVector({...boundDirection,y:0});
              position=advanceCnBulletLinePosition({position:previous,direction:boundDirection,speed,deltaSeconds});
              if(reached&&(difference<f(g.groundHeight-g.groundHeightDownRange)||difference>f(g.groundHeight+g.groundHeightUpRange)))
                position.y=f(height+g.groundHeight);
              terrainStopped=!reached;
            }
          }
        }
        if(nativeTracking){controllerMoveDistance=Math.fround(controllerMoveDistance+distanceCnBulletPositions(previous,position));curMoveDistance=controllerMoveDistance;
          boundDirection=normalizeCnBulletVector(boundDirection);
          if(rotationEuler&&(groundMode(current)===1||groundMode(current)===3&&!groundFields(current).forceAdGroundIgnoreRot||
            groundMode(current)===0&&current.bulletMoveType.rawValue===2))rotationEuler=cnBulletFacingEuler(boundDirection);
        }
      }
      return {...snapshot(),steering};
    },
    change(next,previousTransform) {
      validate(next);
      if(nativeLineDistance)validateNativeLine(next);
      if(petTravelDistanceReference){
        if(!supportsCnFreeSpaceTravelSegment(next))throw new Error('CN pet travel change requires another free-space source segment');
        controllerMoveDistance=0;
      }
      if(position&&next.bulletMoveType.rawValue===0&&(next.baseShooter!==false||!supportsGround(next)))
        throw new Error('CN line path requires source free-space configuration or a declared supported terrain plane');
      current=structuredClone(next);time=0;rotationSpeed=next.startRotateSpeed;steering=null;terrainStopped=false;
      if(nativeTracking){
        // BulletMoveSystem.ChangeMoveType rebases the next controller on the
        // current transform and direction, never the original spawn point.
        bornPosition=structuredClone(previousTransform?.position??position);
        if(rotationEuler&&previousTransform)rotationEuler={...previousTransform.rotationEuler};
        initNativeMove();
      }
      else if(nativeLineDistance)controllerMoveDistance=0;
      return snapshot();
    },
    changeTarget(){
      if(!nativeTracking)throw new Error('CN movement target update requires its native tracking binding');
      // BulletChangeTarget updates born data only for a non-null lock; it does
      // not restart BulletTrackMove's stopped tracker or overwrite curDir.
      if(resolveTargetPosition(current.bulletTargetType.rawValue))bornPosition=structuredClone(position);
      return snapshot();
    },
    snapshot,
  };
}

// BulletConditionLifeTime 58af690: float32(lifeTime*1000) > float32(cfg.lifeTime).
// BulletLogic.CheckCondition 58bfe70: AND/OR short circuit in source order.
export function evaluateCnBulletBranch({build,branch,lifeTimeSeconds,resolveCondition,allowUnboundSpatialConditions=false,deferUnresolvedSpatialOutcomes=false,sourceBulletId}) {
  if(!isCnRuntimeBuild(build)||!Array.isArray(branch?.conditions)||![0,1].includes(branch.conditionMode)||
      !Number.isFinite(lifeTimeSeconds)||lifeTimeSeconds<0||!Number.isFinite(Math.fround(lifeTimeSeconds)))
    throw new Error('CN bullet branch requires current source and native lifetime');
  const trace=[];
  for(const [index,condition] of branch.conditions.entries()) {
    const type=condition.conditionType?.rawValue;
    let passed;
    if(type===3) {
      if(!Number.isSafeInteger(condition.lifeTime)) throw new Error('CN lifetime threshold missing');
      passed=Math.fround(Math.fround(lifeTimeSeconds)*1000)>Math.fround(condition.lifeTime);
    } else {
      if(typeof resolveCondition!=='function') throw new Error(`CN bullet condition ${type} requires bound runtime state`);
      passed=resolveCondition(condition,index);
      if(passed===undefined&&allowUnboundSpatialConditions&&[2,4,7,18].includes(type)){
        // These predicates only read spatial state. Keep them unknown; an OR
        // with a known true or an AND with a known false is still determined.
        trace.push({index,type,passed:null,reason:'unbound-spatial-predicate'});continue;
      }
      if(typeof passed!=='boolean') throw new Error(`CN bullet condition ${type} must return explicit boolean (bullet ${sourceBulletId??'unbound'})`);
    }
    trace.push({index,type,passed});
    if(branch.conditionMode===0&&!passed) return {passed:false,trace};
    if(branch.conditionMode===1&&passed) return {passed:true,trace};
  }
  if(trace.some(item=>item.passed===null)){
    if(deferUnresolvedSpatialOutcomes&&trace.filter(item=>item.passed===null).every(item=>[2,4,7].includes(item.type)))return {passed:null,trace};
    throw new Error(`CN bullet branch outcome requires bound spatial runtime state (bullet ${sourceBulletId??'unbound'}, branch ${branch.index})`);
  }
  return {passed:branch.conditionMode===0,trace};
}

// Trigger increments m_curDoActionCount before OnAddActionActuator (58c2596).
// Actuator.Update tests elapsed milliseconds before adding this tick (58ae54a).
export function createCnBulletActionScheduler({build,action}) {
  if(!isCnRuntimeBuild(build)||!Number.isInteger(action?.maxCount)||action.maxCount< -1||
      !Number.isInteger(action.delay)||action.delay<0||!Number.isInteger(action.actionType))
    throw new Error('CN bullet scheduler requires current action count and delay source');
  let count=0,closed=false;
  const pending=[],ids=new Set();
  return {
    trigger({id,conditionPassed,payload}) {
      if(!id||ids.has(id)||typeof conditionPassed!=='boolean') throw new Error('CN bullet trigger requires unique event and condition');
      ids.add(id);
      if(closed||!conditionPassed||action.maxCount!==-1&&count>=action.maxCount)
        return {admitted:false,count};
      count++;
      pending.push({id,elapsedMs:0,payload:structuredClone(payload)});
      return {admitted:true,count};
    },
    actuate(deltaSeconds) {
      if(!Number.isFinite(deltaSeconds)||deltaSeconds<0||!Number.isFinite(Math.fround(Math.fround(deltaSeconds)*1000)))
        throw new Error('CN bullet actuator requires finite native delta');
      const requests=[];
      for(let index=0;index<pending.length;) {
        const entry=pending[index];
        const due=entry.elapsedMs>=Math.fround(action.delay);
        if(due) requests.push({id:entry.id,action:structuredClone(action),payload:structuredClone(entry.payload),elapsedMs:entry.elapsedMs});
        entry.elapsedMs=Math.fround(entry.elapsedMs+Math.fround(Math.fround(deltaSeconds)*1000));
        if(due) pending.splice(index,1);else index++;
      }
      return requests;
    },
    dispose() {closed=true;const cancelled=pending.map(e=>e.id);pending.length=0;return {cancelled,count};},
    snapshot() {return {count,closed,pending:pending.map(e=>({id:e.id,elapsedMs:e.elapsedMs}))};},
  };
}

// BulletLogicSystem.UpdateLogic caches every condition first, then calls
// Trigger/Actuator per sorted action. Current A3 types: inject=1, move=1,
// remove=2 priority; ties use the flattened native InitActionMaps index.
export function createCnBulletLogicRuntime({build,branches,allowUnboundSpatialConditions=false,deferUnresolvedSpatialOutcomes=false,bulletId,petDefaultHit=false}) {
  if(!isCnRuntimeBuild(build)||!Array.isArray(branches)||new Set(branches.map(b=>b.index)).size!==branches.length)
    throw new Error('CN bullet logic requires unique current branches');
  const definitions=structuredClone(branches),actions=[];
  for(const branch of definitions) for(const action of branch.actions) {
    if(![0,1,2,3,4,6,7,9,11,12].includes(action.actionType)&&!(petDefaultHit&&[8,10,16].includes(action.actionType)))
      throw new Error(`CN bullet action priority is not bound (bullet ${bulletId??'unbound'}, action ${action.actionType})`);
    actions.push({branchIndex:branch.index,index:actions.length,priority:action.actionType===6?0:action.actionType===2?2:1,
      scheduler:createCnBulletActionScheduler({build,action})});
  }
  actions.sort((a,b)=>a.priority-b.priority||a.index-b.index);
  let closed=false,lastLife=-1;
  const seen=new Set();
  return {
    tick({id,lifeTimeSeconds,deltaSeconds,resolveCondition,onAction,payload}) {
      if(closed||!id||seen.has(id)||!Number.isFinite(lifeTimeSeconds)||lifeTimeSeconds<lastLife||
          !Number.isFinite(deltaSeconds)||deltaSeconds<0||typeof onAction!=='function')
        throw new Error('CN bullet tick requires live ordered clock and action executor');
      seen.add(id);lastLife=lifeTimeSeconds;
      const conditions=new Map(definitions.map(branch=>[branch.index,evaluateCnBulletBranch({build,branch,lifeTimeSeconds,allowUnboundSpatialConditions,deferUnresolvedSpatialOutcomes,sourceBulletId:bulletId,
        resolveCondition:typeof resolveCondition==='function'?(condition,index)=>resolveCondition(condition,index,branch.index):undefined})]));
      const requests=[];
      for(const action of actions) {
        const passed=conditions.get(action.branchIndex).passed;
        if(passed!==null)action.scheduler.trigger({id:`${id}:${action.index}`,conditionPassed:passed,payload});
        for(const request of action.scheduler.actuate(deltaSeconds)) {
          const execution={...request,branchIndex:action.branchIndex,actionIndex:action.index,priority:action.priority,executionIndex:requests.length};
          requests.push(execution);onAction(execution);
        }
      }
      return {conditions:[...conditions].map(([index,result])=>({index,...result})),requests};
    },
    dispose() {closed=true;return actions.map(a=>({actionIndex:a.index,...a.scheduler.dispose()}));},
  };
}

export function createCnBulletContactAdmission({repeatTime,repeatCount}) {
  const requireLimits=(interval,count)=>{
    if(!Number.isFinite(interval)||interval<0||!Number.isInteger(count))throw new Error('CN bullet contact source missing');
  };
  requireLimits(repeatTime,repeatCount);
  const records=new Map();let observed=-1;
  const admit=({lifeTimeSeconds,contacts})=>{
    const now=Math.fround(lifeTimeSeconds);
    if(!Number.isFinite(now)||now<0||now<observed||!Array.isArray(contacts)||contacts.some(id=>typeof id!=='string'||!id))
      throw new Error('CN bullet contacts require ordered lifetime and entity IDs');
    observed=now;const admitted=[],trace=[];
    for(const id of contacts) {
      const old=records.get(id),elapsedMs=old&&old.time!==null?Math.fround(Math.fround(now-old.time)*1000):null;
      const reason=elapsedMs!==null&&elapsedMs<Math.fround(repeatTime)?'repeat-interval':
        old&&repeatCount>0&&old.count>=repeatCount?'repeat-count':null;
      if(!reason) {records.set(id,{time:now,count:(old?.count??0)+1});admitted.push(id);}
      trace.push({id,admitted:!reason,reason,elapsedMs,count:records.get(id)?.count??0});
    }
    return {admitted,trace};
  };
  admit.clear=()=>records.clear();
  admit.setLimits=(interval,count)=>{
    requireLimits(interval,count);
    repeatTime=interval;repeatCount=count;
  };
  // BulletLogicSystem.ClearTargetTime / BulletConditionHitInfo.RemoveCollisionTime
  // remove only the timestamp. The accumulated repeat count is independent.
  admit.removeCollisionTime=id=>{
    if(id===null)return false;
    if(typeof id!=='string'||!id)throw new Error('CN collision-time removal requires a target ID or null');
    const record=records.get(id);if(!record||record.time===null)return false;
    record.time=null;return true;
  };
  return admit;
}

function createCnBulletRunResult() {
  return {events:[],ownEvents:[],friendlyEvents:[],unhandled:[],journal:[],stops:[],contacts:[],colliderChanges:[],movementChanges:[],
    movementSamples:[],lifetimeSamples:[],logicSamples:[],fixedClockPlans:[],geometrySamples:[],spawns:[],conditionSamples:[],spatialProjections:[]};
}

export function compileCnBulletInjectionRuns(runs=[],enemyId) {
  if(!Array.isArray(runs)) throw new Error('CN bullet runs must be an array');
  const output=createCnBulletRunResult();
  for(const inputRun of runs) {
    const {run,plan}=compileCnBulletFixedClock(inputRun);
    if(!Array.isArray(run.ticks))throw new Error('CN bullet run requires instance and ticks');
    const session=createCnBulletInjectionSession(run,enemyId);
    for(const tick of run.ticks)session.advance(tick);
    const result=session.finish();
    if(plan)output.fixedClockPlans.push(plan);
    for(const key of Object.keys(result))output[key].push(...result[key]);
  }
  return output;
}

// One native instance, using the same conditions, schedulers, motion and
// injection handlers as the batch entry. No future ticks are required here.
export function createCnBulletInjectionSession(run,enemyId,{readCreatorCollider,hasOwnerBulletBoardCast,readAreaContacts,readOwnerContacts,readCreatorEmitterFrame,canBindLinkedShooter,readChildDefinition,targetAvailableAtMs=0}={}) {
    const output=createCnBulletRunResult();
    const {events,ownEvents,friendlyEvents,unhandled,journal,stops,contacts,colliderChanges,movementChanges,movementSamples,
      lifetimeSamples,logicSamples,geometrySamples,spawns,conditionSamples,spatialProjections}=output;
    let collisionDisabled=run.definition.collision?.geometry?.collision===false;
    const customVariables=new Map();
    const nativeConditions=run.scenarioPolicy?.conditionState==='source-bullet-instance';
    const allowUnboundSpatialConditions=nativeConditions&&run.scenarioPolicy.contactBasis==='assumed-overlap-with-native-repeat-admission';
    const deferUnresolvedSpatialOutcomes=allowUnboundSpatialConditions&&!run.contactGeometry;
    const petDefaultHit=run.scenarioPolicy?.petContactReference==='stationary-assumed-contact-reference';
    const runtime=createCnBulletLogicRuntime({...run.definition,allowUnboundSpatialConditions,deferUnresolvedSpatialOutcomes,petDefaultHit});
    const deferredSpatial=new Map(),outputStart=events.length,ownStart=ownEvents.length,spawnStart=spawns.length,stopStart=stops.length;
    const injectedElements=new Map(),notedSpatialBranches=new Set(),loopConditions=new Map();
    if(run.motion&&!['before-logic','after-logic'].includes(run.motion.phaseOrder)) throw new Error('CN movement phase order required');
    const targetBinding=run.targetAcquisition;
    const pointQuery=targetBinding?.policy==='stationary-point-query-from-source-motion-reference';
    const lastConditionTargets=pointQuery&&targetBinding.targetPoint?new Map():null;
    if(pointQuery){
      if(!run.sourcePoseReference?.targetPoint&&!run.sourcePoseReference?.creatorTarget||
          targetBinding.initialLockTargetId!==(run.sourcePoseReference.targetPoint?enemyId:null)||
          JSON.stringify(targetBinding.targetPoint)!==JSON.stringify(run.sourcePoseReference.targetPoint)||
          JSON.stringify(targetBinding.creatorTarget)!==JSON.stringify(run.sourcePoseReference.creatorTarget)||
          targetBinding.creatorTarget&&targetBinding.creatorTarget.actorId!==run.actorId)
        throw new Error('CN source-motion query requires its declared enemy or creator reference point');
    }else if(targetBinding&&(targetBinding.policy!=='explicit-filtered-sphere-query-reference'||!Array.isArray(targetBinding.queries)||
        targetBinding.queries.some((query,index)=>!Number.isInteger(query.timeMs)||query.timeMs<0||
          !Number.isFinite(query.radius)||query.radius<0||!Array.isArray(query.candidates)||
          index>0&&query.timeMs<=targetBinding.queries[index-1].timeMs)))
      throw new Error('CN target acquisition requires ordered explicit filtered sphere queries');
    if(targetBinding&&!pointQuery&&run.motion&&run.motion.clockOnly!==true)
      throw new Error('CN target changes with a geometric trajectory require a bound movement-target update');
    const targetState=targetBinding?createCnBulletTargetState(targetBinding):null;
    let referenceTick={timeMs:run.activation?.timeMs??0,sourceSequencePath:run.activation?.sourceSequencePath??[0]},lastCreatorState=null;
    const creatorFrame=()=>{
      const reference=targetBinding?.creatorTarget;if(!reference)return null;
      const state=readCreatorCollider?readCreatorCollider({actorId:reference.actorId,...referenceTick}):
        {valid:true,enabled:true,policy:'declared-constant-creator-collider-reference'};
      if(!state||typeof state.valid!=='boolean'||typeof state.enabled!=='boolean'||
          !['source-formation-field-collider-reference','declared-constant-creator-collider-reference'].includes(state.policy))
        throw new Error('CN creator collider requires explicit native validity and formation state');
      // Collider.bounds is empty while disabled. GetTarget still returns true
      // for a valid owner, so this remains a dynamic target at Vector3.zero.
      const position=state.valid?(state.enabled?state.position??reference.position:{x:0,y:0,z:0}):null;
      const key=JSON.stringify([state.valid,state.enabled,position]);
      if(key!==lastCreatorState){
        journal.push({kind:'source-creator-collider-target-reference',actorId:run.actorId,actionId:run.actionId,
          bulletInstanceId:run.id,timeMs:referenceTick.timeMs,sourceSequencePath:[...referenceTick.sourceSequencePath],
          targetActorId:reference.actorId,valid:state.valid,colliderEnabled:state.enabled,position:structuredClone(position),
          policy:state.policy,geometryObserved:false,
          ...(state.sourceSequencePath?{colliderStateSourceSequencePath:[...state.sourceSequencePath],hostPhaseObserved:false}:{})});lastCreatorState=key;
      }
      return position?{position,rotationEuler:state.rotationEuler??reference.rotationEuler}:null;
    };
    const movement=run.motion?createCnBulletMovementClock({parameters:run.definition.initialMovement,
      clockOnly:run.motion.clockOnly===true,
      lineDistanceReference:run.motion.lineDistanceReference===true,
      petTravelDistanceReference:run.motion.petTravelDistanceReference===true,
      initialMoveLifeTimeSeconds:run.motion.initialMoveLifeTimeSeconds,initialPosition:run.motion.initialPosition,direction:run.motion.direction,
      initialRotationEuler:run.sourcePoseReference?.rotationEuler,
      targetPosition:run.motion.targetPosition,shooterOwnerFrame:run.sourcePoseReference?.movementOwnerFrame,
      shooterFrame:run.sourcePoseReference?.movementShooterFrame,
      flatGroundHeight:run.sourcePoseReference?.groundHeight,...(pointQuery?{resolveTargetPosition:type=>
        type===3?creatorFrame()?.position??null:
          type===1&&targetBinding.targetPoint&&targetState.snapshot().lockTargetId===targetBinding.targetPoint.id?
            run.sourcePoseReference.nativeLockPoint??targetBinding.targetPoint.position:null}:{}),
      ...(run.sourcePoseReference?.nativeCreatorFollow?{readCreatorFollowFrame:creatorFrame}:{})}):null;
    if(run.sourcePoseReference){
      if(run.sourcePoseReference.policy!=='stationary-owner-local-unit-scale-reference'||!movement||movement.clockOnly)
        throw new Error('CN source shooter pose requires a bound trajectory');
      journal.push({kind:'source-shooter-pose-reference',actorId:run.actorId,actionId:run.actionId,bulletInstanceId:run.id,
        bulletId:run.definition.bulletId,timeMs:run.activation?.timeMs??0,...run.sourcePoseReference,geometryObserved:false});
    }
    const rawMovement=run.definition.initialRotation;
    let parentFrameEligible=!!run.sourceShooterEuler&&run.definition.initialMovement.bulletMoveType?.rawValue===0&&
      run.definition.initialMovement.bulletTargetType?.rawValue===0&&rawMovement?.bulletRotateTargetType?.rawValue===0&&
      rawMovement.angularSpeedType?.rawValue===0&&rawMovement.angularSpeed===0;
    let transformFrameTime=null,transformPosition=null,transformPose=null;
    const readPetShootFrame=(synchronized=false)=>{
      if(!run.sourcePoseReference?.nativeDescendantPose)return null;
      const {position,rotationEuler}=movement.readContactPose();
      const current={position:{...position},rotationEuler:{...rotationEuler}};
      return {current,transform:synchronized?current:transformPose??current,lockTargetId:targetState.snapshot().lockTargetId,
        sourceSnapshotId:run.sourcePoseReference.sourceSnapshotId};
    };
    if(run.petAreaContact&&typeof readAreaContacts!=='function')throw new Error('奇波范围接触缺少当前出战实体');
    const contactAdmission=run.contactTargetId||run.petAreaContact?createCnBulletContactAdmission(run.definition.collision??{}):null;
    if(!run.petAreaContact&&contactAdmission&&run.contactTargetId!==enemyId) throw new Error('CN single-target bullet contact owner mismatch');
    const boxContact=run.contactGeometry?.policy==='stationary-box-sweep-reference';
    const controllerSphere=run.contactGeometry?.policy==='stationary-sphere-sweep-reference';
    if(run.contactGeometry&&(!movement||run.motion.phaseOrder!=='before-logic'||run.contactGeometry.target?.targetId!==run.contactTargetId||
        !boxContact&&!controllerSphere&&run.contactGeometry.policy!=='stationary-sphere-overlap-reference')) throw new Error('CN geometric contact requires bound before-logic movement and target policy');
    const geometryContact=run.contactGeometry?(boxContact?createCnBulletBoxContacts({geometry:run.definition.collision?.geometry,
      ...run.contactGeometry,initialPose:movement.readContactPose()}):
      createCnBulletSphereContacts({geometry:run.definition.collision?.geometry,...run.contactGeometry,
        ...(controllerSphere?{initialPose:movement.readContactPose()}:{})})):null;
    const point=run.sourcePoseReference?.targetPoint;
    const effectiveTargetAvailableAtMs=Math.max(
      Number.isFinite(targetAvailableAtMs)&&targetAvailableAtMs>0?targetAvailableAtMs:0,
      Number.isFinite(point?.availableAtMs)&&point.availableAtMs>0?point.availableAtMs:0,
      Number.isFinite(targetBinding?.targetPoint?.availableAtMs)&&targetBinding.targetPoint.availableAtMs>0?targetBinding.targetPoint.availableAtMs:0,
    );
    const isTargetAvailableAt=timeMs=>!(effectiveTargetAvailableAtMs>0&&timeMs<effectiveTargetAvailableAtMs);
    const liveTargetPointAt=(targetPoint,timeMs)=>!targetPoint||isTargetAvailableAt(timeMs)?targetPoint:{...targetPoint,alive:false,selectable:false};
    const rangeBound=run.sourcePoseReference?.nativeDescendantPose===true&&point?.policy==='declared-stationary-enemy-point-reference'&&
      point.id===enemyId&&run.definition.branches.some(branch=>branch.conditions.some(condition=>condition.conditionType?.rawValue===11));
    const rangeChecks=new Map();
    const rayCapsules=run.sourcePoseReference?.nativeDescendantPose&&point?.body&&
      run.scenarioPolicy?.initialPetLockTargetId===enemyId&&run.definition.branches.some(branch=>
        branch.conditions.some(condition=>condition.conditionType?.rawValue===4))?
      projectCnContactCapsules({capsules:point.body.capsules,position:point.position,rotation:point.rotation,scale:point.body.modelScale}):null;
    const terrainRayHeight=run.sourcePoseReference?.nativeDescendantPose?run.sourcePoseReference.groundHeight:undefined;
    if(!run.id||run.ticks!=null&&!Array.isArray(run.ticks)) throw new Error('CN bullet run requires instance and ticks');
    if(run.activation&&(!Number.isInteger(run.activation.timeMs)||run.activation.timeMs<0||
        !Array.isArray(run.activation.sourceSequencePath)||!run.activation.sourceSequencePath.length||
        !run.activation.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)))
      throw new Error('CN bullet activation requires explicit native time/source sequence');
    let lifetime=run.lifetimeClock?.initialSeconds;
    if(run.lifetimeClock&&(!Number.isFinite(lifetime)||lifetime<0||!Number.isFinite(Math.fround(lifetime))))
      throw new Error('CN lifetime clock requires explicit initial lifetime without manual tick lifetimes');
    if(run.lifetimeClock) lifetime=Math.fround(lifetime);
    let logicTime=run.logicClock?.initialSeconds;
    const interval=Math.fround(run.logicClock?.intervalSeconds);
    if(run.logicClock&&(!run.lifetimeClock||!Number.isFinite(logicTime)||logicTime<0||!Number.isFinite(Math.fround(logicTime))||
        !Number.isFinite(interval)||interval<=0))
      throw new Error('CN logic clock requires explicit interval/initial time and individual fixed steps without manual logic fields');
    if(run.logicClock) logicTime=Math.fround(logicTime);
    const controllerContact=run.scenarioPolicy?.contactBasis==='source-pet-controller-box-on-fixed-scene'||controllerSphere;
    const sweptAreaContact=run.petAreaContact?.policy==='source-fixed-camp-swept-sphere-reference';
    const terrainContact=run.petTerrainContact;
    const sweptSphere=sweptAreaContact||terrainContact?createCnBulletSweptSphereVolume({
      ...(terrainContact??run.petAreaContact),initialPose:movement.readContactPose()}):null;
    let lastTerrainContact=null;
    let firstSpatialLogic=controllerContact||rangeBound||!!sweptSphere;
    let lastTime=-1,running=true,tickCount=0,closed=false,finishError=null;
    const advance=(sourceTick,initialLogic=false)=>{
      if(closed)throw new Error('CN bullet injection session is finished');
      if(run.lifetimeClock&&sourceTick.lifeTimeSeconds!=null)
        throw new Error('CN lifetime clock requires explicit initial lifetime without manual tick lifetimes');
      if(run.logicClock&&(sourceTick.logicUpdateAllowed!=null||sourceTick.deltaSeconds!=null||![0,1].includes(sourceTick.lifetimeSteps)))
        throw new Error('CN logic clock requires explicit interval/initial time and individual fixed steps without manual logic fields');
      // BulletEntity executes UpdateLogic(0) before consuming its first
      // movement step. A controller's box/ray can already act in that pass.
      if(firstSpatialLogic&&sourceTick.lifetimeSteps===1){
        firstSpatialLogic=false;
        advance({...sourceTick,sourceSequencePath:[...sourceTick.sourceSequencePath,0],lifetimeSteps:0,motionUpdateAllowed:false},true);
        if(!running)return;
        sourceTick={...sourceTick,sourceSequencePath:[...sourceTick.sourceSequencePath,1]};
      }
      const tickIndex=tickCount++;
      let tick=sourceTick;
      if(!Number.isInteger(tick.timeMs)||tick.timeMs<lastTime||!run.logicClock&&typeof tick.logicUpdateAllowed!=='boolean'||
          !Array.isArray(tick.sourceSequencePath)||!tick.sourceSequencePath.length||
          !tick.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error('CN bullet run tick binding invalid');
      lastTime=tick.timeMs;
      referenceTick={timeMs:tick.timeMs,sourceSequencePath:tick.sourceSequencePath};
      if(run.activation&&(tick.timeMs<run.activation.timeMs||tick.timeMs===run.activation.timeMs&&
          compareSourceSequencePaths(tick.sourceSequencePath,run.activation.sourceSequencePath)<=0)) {
        journal.push({bulletInstanceId:run.id,timeMs:tick.timeMs,status:'awaiting-running-state'});return;
      }
      if(!running) {journal.push({bulletInstanceId:run.id,timeMs:tick.timeMs,status:'stopped-running'});return;}
      if(run.lifetimeClock) {
        if(!Number.isSafeInteger(tick.lifetimeSteps)||tick.lifetimeSteps<0||tick.lifetimeSteps>10000||
            !Number.isFinite(tick.fixedDeltaSeconds)||tick.fixedDeltaSeconds<=0||!Number.isFinite(Math.fround(tick.fixedDeltaSeconds)))
          throw new Error('CN lifetime requires admitted fixed steps and fixed delta');
        const before=lifetime;
        // BulletEntity.OnUpdate: for each admitted fixed update, addss lifeTime
        // + fixedDeltaTime before movement and the separately throttled logic.
        for(let n=0;n<tick.lifetimeSteps;n++) lifetime=Math.fround(lifetime+Math.fround(tick.fixedDeltaSeconds));
        if(!Number.isFinite(lifetime)) throw new Error('CN bullet lifetime overflow');
        tick={...tick,lifeTimeSeconds:lifetime};
        lifetimeSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,before,after:lifetime,steps:tick.lifetimeSteps});
      }
      if(run.logicClock) {
        const before=logicTime;
        if(tick.lifetimeSteps===1) logicTime=Math.fround(logicTime+Math.fround(tick.fixedDeltaSeconds));
        if(!Number.isFinite(logicTime)) throw new Error('CN logic time overflow');
        const execute=initialLogic||tick.lifetimeSteps===1&&logicTime>=interval;
        tick={...tick,logicUpdateAllowed:execute,deltaSeconds:execute?logicTime:0};
        if(execute) logicTime=0; // Native resets to zero, not accumulated minus threshold.
        logicSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,before,after:logicTime,execute,deltaSeconds:tick.deltaSeconds});
      }
      if(movement&&transformFrameTime!==tick.timeMs){
        transformFrameTime=tick.timeMs;
        const pose=movement.readContactPose();
        transformPosition=pose.position?{...pose.position}:null;
        if(pose.rotationEuler)transformPose={position:{...pose.position},rotationEuler:{...pose.rotationEuler}};
      }
      const move=()=>{
        if(typeof tick.motionUpdateAllowed!=='boolean') throw new Error('CN movement update admission required');
        if(tick.motionUpdateAllowed) movementSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,phase:run.motion.phaseOrder,
          ...movement.advance(tick.motionDeltaSeconds)});
      };
      if(movement&&run.motion.phaseOrder==='before-logic') move();
      if(!tick.logicUpdateAllowed) {if(movement&&run.motion.phaseOrder==='after-logic') move();return;}
      if(geometryContact&&!collisionDisabled) {
        if(tick.contacts!=null) throw new Error('CN generated geometry contacts cannot mix manual contacts');
        const sample=geometryContact({...movement.readContactPose(),deltaSeconds:tick.deltaSeconds});
        geometrySamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,...sample,
          ...(controllerContact?{contactBasis:run.scenarioPolicy.contactBasis,initialLogic}:{})});tick={...tick,contacts:sample.contacts};
      }
      if(collisionDisabled)tick={...tick,contacts:[]};
      const volume=sweptSphere&&!collisionDisabled?sweptSphere(movement.readContactPose()):undefined;
      const terrainTouched=terrainContact&&volume&&intersectsCnFlatGroundSphere(volume,terrainContact.groundHeight)&&
        (lastTerrainContact==null||Math.fround(Math.fround(tick.lifeTimeSeconds-lastTerrainContact)*1000)>=terrainContact.repeatMs);
      if(terrainTouched){
        lastTerrainContact=tick.lifeTimeSeconds;
        geometrySamples.push({bulletInstanceId:run.id,bulletId:run.definition.bulletId,timeMs:tick.timeMs,
          sourceSequencePath:tick.sourceSequencePath,contactBasis:terrainContact.policy,groundHeight:terrainContact.groundHeight,...volume});
      }
      const areaTargets=run.petAreaContact&&!collisionDisabled?readAreaContacts(tick.timeMs,sweptAreaContact?volume:undefined):[];
      if(run.petAreaContact){
        if(!collisionDisabled&&tick.contacts!=null)throw new Error('奇波范围接触不得使用默认Boss接触');
        tick={...tick,contacts:areaTargets.map(target=>target.id)};
      }
      const admitted=contactAdmission?contactAdmission({lifeTimeSeconds:tick.lifeTimeSeconds,contacts:tick.contacts}):null;
      if(sweptAreaContact&&volume&&admitted?.admitted.length)geometrySamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,
        contactBasis:run.petAreaContact.policy,...volume,contacts:[...admitted.admitted]});
      if(admitted) {
        if(!run.petAreaContact&&tick.contacts.some(id=>id!==run.contactTargetId)) throw new Error('CN bullet contacts must be prefiltered single-target entities');
        if(!run.petAreaContact&&admitted.admitted.length>1) throw new Error('CN repeated same-tick target instances require multi-contact injection binding');
        contacts.push({bulletInstanceId:run.id,timeMs:tick.timeMs,...admitted});
      }
      const rangeTargetIds=[];
      const result=runtime.tick({id:`${run.id}:${tickIndex}`,lifeTimeSeconds:tick.lifeTimeSeconds,deltaSeconds:tick.deltaSeconds,
        payload:{contactTargetIds:[...(admitted?.admitted??[])],...(run.petAreaContact?{
          areaTargets:areaTargets.filter(target=>admitted.admitted.includes(target.id))}: {}),...(rangeBound?{rangeTargetIds}:{})},
        resolveCondition:(condition,index,branchIndex)=>{
          const type=condition.conditionType?.rawValue,key=`${branchIndex}:${index}`;
          if(nativeConditions&&petDefaultHit&&type===6)
            return (targetState?targetState.snapshot().lockTargetId:run.scenarioPolicy.initialPetLockTargetId)==null;
          if(nativeConditions&&petDefaultHit&&type===10&&typeof tick.ownerCastStopped==='boolean')return tick.ownerCastStopped;
          const terrainRay=condition.eCollisionLayer===256&&Number.isFinite(terrainRayHeight);
          if(nativeConditions&&type===4&&condition.useHeightCheck===false&&(terrainRay||condition.eCollisionLayer===12&&rayCapsules)){
            const maxDistance=condition.rayCastDistance;
            if(!transformPose||tick.conditions?.[key]!=null||!Number.isFinite(maxDistance)||maxDistance<0)
              throw new Error('CN native ray requires the committed projectile transform and source distance');
            const direction=transformCnBulletFrameOffset({position:{x:0,y:0,z:0},rotationEuler:transformPose.rotationEuler},{x:0,y:0,z:1});
            const origin=transformPose.position,terrainDistance=terrainRay&&direction.y<0?
              Math.fround(Math.fround(terrainRayHeight-origin.y)/direction.y):null;
            const passed=terrainRay?terrainDistance!=null&&terrainDistance>=0&&terrainDistance<=maxDistance:
              isTargetAvailableAt(tick.timeMs)&&intersectsCnContactRay({origin,direction,maxDistance},rayCapsules);
            conditionSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,branchIndex,index,type,passed,
              policy:terrainRay?'source-fixed-terrain-ray-reference':'source-fixed-boss-registered-capsule-ray',
              origin:{...origin},direction,maxDistance,...(terrainRay?{groundHeight:terrainRayHeight,terrainDistance}:{})});
            return passed;
          }
          if(nativeConditions&&type===18&&condition.campType?.rawValue===4&&readOwnerContacts){
            const distance=condition.rayCastDistance;
            if(!transformPose||tick.conditions?.[key]!=null||!Number.isFinite(distance)||distance<=0)
              throw new Error('CN owner ray requires the committed projectile transform and source distance');
            // RayCastTargetEntityType queries a capsule with axial endpoints
            // at a quarter and three quarters of the source ray distance.
            const radius=Math.fround(distance*.25);
            const volume={start:transformCnBulletFrameOffset(transformPose,{x:0,y:0,z:radius}),
              center:transformCnBulletFrameOffset(transformPose,{x:0,y:0,z:Math.fround(distance*.75)}),radius};
            const ownerContacts=readOwnerContacts(volume,tick.timeMs);
            const passed=ownerContacts.length>0;
            conditionSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,branchIndex,index,type,passed,
              policy:'source-pet-owner-capsule-probe',targetIds:ownerContacts.map(row=>row.id),...volume});
            return passed;
          }
          if(nativeConditions&&type===11&&rangeBound&&condition.campType?.rawValue===1){
            if(!transformPose||tick.conditions?.[key]!=null||![condition.injectCount,condition.intervalTime].every(Number.isSafeInteger))
              throw new Error('CN native range requires its committed transform, count and interval');
            const sample=queryCnBulletRangeCylinder({pose:transformPose,point:point.position,eulerOffset:condition.eulerOffset,
              offset:condition.offset,radius:condition.radius,height:condition.heightDistance});
            const receiverKey=`${key}|${point.id}`,prior=rangeChecks.get(receiverKey);
            const ageMs=Math.fround(Math.fround(tick.lifeTimeSeconds)*1000);
            const elapsedMs=prior?Math.fround(ageMs-prior.ageMs):null;
            const livePoint=liveTargetPointAt(point,tick.timeMs);
            const admitted=livePoint.alive&&livePoint.selectable&&sample.inside&&
              (!prior||prior.count<condition.injectCount&&elapsedMs>=condition.intervalTime);
            if(admitted){
              rangeChecks.set(receiverKey,{ageMs,count:(prior?.count??0)+1});
              if(!rangeTargetIds.includes(point.id))rangeTargetIds.push(point.id);
            }
            const passed=rangeTargetIds.length>0;
            conditionSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,branchIndex,index,type,passed,
              policy:'source-fixed-boss-range-cylinder',targetId:point.id,ageMs,elapsedMs,admitted,count:rangeChecks.get(receiverKey)?.count??0,
              targetPosition:{...point.position},...sample});
            return passed;
          }
          if(nativeConditions&&petDefaultHit&&type===14&&hasOwnerBulletBoardCast){
            const passed=hasOwnerBulletBoardCast(condition.skillBoardType);
            if(typeof passed==='boolean'){
              conditionSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,branchIndex,index,type,passed,
                skillBoardType:condition.skillBoardType,policy:'same-owner-skill-broadcast-after-birth'});
              return passed;
            }
          }
          if(nativeConditions&&type===16){
            const {delayTime,totalTime,loopInterval,loopCount}=condition,mode=condition.loopType?.rawValue;
            if(![delayTime,totalTime,loopInterval,loopCount].every(Number.isSafeInteger)||![0,1].includes(mode))
              throw new Error('CN bullet loop requires its native count and interval');
            const state=loopConditions.get(key)??{count:0,ended:false};
            loopConditions.set(key,state);
            const ageMs=Math.fround(Math.fround(tick.lifeTimeSeconds)*1000);
            if(state.ended||delayTime>0&&ageMs<delayTime)return false;
            if(state.count===0){state.count=1;return true;}
            const elapsed=Math.trunc(Math.fround(ageMs-delayTime));
            state.ended=mode===0?elapsed>=totalTime:state.count>=loopCount;
            if(elapsed<=state.count*loopInterval)return false;
            state.count++;
            return true;
          }
          if(nativeConditions&&type===17){
            if(!Array.isArray(condition.customVariables))throw new Error('CN bullet variable condition has no native comparison list');
            return condition.customVariables.length>0&&condition.customVariables.every(({fields})=>{
              const key=fields?.variableKey,mode=fields?.mathOperatorType?.rawValue,value=Math.fround(fields?.variableValue);
              if(!Number.isSafeInteger(key)||!Number.isFinite(value)||![0,1,2,3].includes(mode))
                throw new Error('CN bullet variable comparison has invalid source operands');
              const current=customVariables.get(key)??0;
              // Unity 2022.3 Mathf.Approximately compares the float32 difference against a relative epsilon.
              const equal=Math.abs(Math.fround(current-value))<Math.max(Math.fround(Math.fround(1e-6)*Math.max(Math.abs(current),Math.abs(value))),2**-146);
              return mode===0?equal:mode===1?!equal:mode===2?current>value:current<value;
            });
          }
          if(nativeConditions&&type===2&&movement?.nativeDistanceReference){
            const range=petDefaultHit&&condition.moveValueType?.rawValue===1;
            const min=range?condition.moveInfo?.fields?.minDistance:condition.moveDistance,max=condition.moveInfo?.fields?.maxDistance;
            if(!range&&condition.moveValueType?.rawValue!==0||!Number.isFinite(min)||range&&!Number.isFinite(max)||tick.conditions?.[key]!=null)
              throw new Error('CN native movement-distance condition requires its source threshold');
            const {curMoveDistance:value,distanceReferencePolicy}=movement.snapshot(),passed=value>=Math.fround(min)&&(!range||value<=Math.fround(max));
            conditionSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,branchIndex,index,type,value,passed,
              policy:distanceReferencePolicy??run.sourcePoseReference?.policy??'source-free-space-line-distance-reference',
              ...(!movement.nativeTracking?{trajectoryAccepted:false}:{})});return passed;
          }
          if(nativeConditions&&type===7&&run.sourcePoseReference){
            const readsLockPoint=condition.realTarget===true&&condition.useBulletTarget===false&&lastConditionTargets!==null;
            if(readsLockPoint&&targetBinding.targetPoint&&targetState.snapshot().lockTargetId===targetBinding.targetPoint.id)
              lastConditionTargets.set(key,run.sourcePoseReference.nativeLockPoint??targetBinding.targetPoint.position);
            const target=readsLockPoint?lastConditionTargets.get(key)??{x:0,y:0,z:0}:run.sourcePoseReference.conditionTargets[key];
            const position=run.sourcePoseReference.nativeDescendantPose?transformPosition:movement.snapshot().position,f=Math.fround;
            const range=petDefaultHit&&condition.targePosDistanceType?.rawValue===1;
            const rangeLimits=condition.targePosDistanceInfo?.fields;
            if(condition.realTarget!==false&&!readsLockPoint||!range&&condition.targePosDistanceType?.rawValue!==0||!target||!position||
                (range?![rangeLimits?.minDistance,rangeLimits?.maxDistance].every(value=>Number.isFinite(f(value))):
                  !Number.isFinite(f(condition.targetPosDistance)))||tick.conditions?.[key]!=null)
              throw new Error('CN target-position distance requires its source-captured owner-relative point');
            const delta=['x','y','z'].map(axis=>f(f(position[axis])-f(target[axis])));
            const distance=f(Math.sqrt(f(f(f(delta[0]*delta[0])+f(delta[1]*delta[1]))+f(delta[2]*delta[2]))));
            const passed=range?distance>=f(rangeLimits.minDistance)&&distance<=f(rangeLimits.maxDistance):
              distance<=f(condition.targetPosDistance);
            conditionSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,branchIndex,index,type,value:distance,passed,
              targetPosition:{...target},policy:readsLockPoint?'source-fixed-boss-native-lock-point-distance-reference':run.sourcePoseReference.policy});
            return passed;
          }
          if(nativeConditions&&type===8){
            if(tick.conditions?.[key]!=null||!Number.isSafeInteger(condition.elementId)||condition.elementId<=0||
                !Number.isSafeInteger(condition.injectCount)||typeof condition.sumInjectCount!=='boolean')
              throw new Error('CN native element-inject count requires source parameters without manual override');
            const counts=[...(injectedElements.get(condition.elementId)?.values()??[])];
            const value=condition.sumInjectCount?counts.reduce((sum,count)=>sum+count,0):Math.max(0,...counts);
            conditionSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,branchIndex,index,type,value,elementId:condition.elementId});
            return value>=condition.injectCount;
          }
          if(nativeConditions&&type===5&&movement){
            if(tick.conditions?.[key]!=null||!Number.isSafeInteger(condition.lifeTime))
              throw new Error('CN current-movement lifetime requires source threshold without manual override');
            const value=Math.fround(Math.fround(movement.snapshot().currentMoveLifeTimeSeconds)*1000);
            conditionSamples.push({bulletInstanceId:run.id,timeMs:tick.timeMs,branchIndex,index,type,value});
            return value>=Math.fround(condition.lifeTime);
          }
          if(collisionDisabled&&condition.conditionType?.rawValue===12)return false;
          if(type===12&&terrainTouched&&(condition.collisionEntityType&8)!==0)return true;
          if(run.petAreaContact&&type===12)return (condition.collisionEntityType&1)!==0&&admitted.admitted.length>0;
          if(admitted&&type===13&&run.scenarioPolicy?.petContactReference==='stationary-assumed-contact-reference'){
            return (condition.collisionEntityType&run.contactEntityTypeMask)!==0&&admitted.admitted.length>condition.collisionEntityTypeCount;
          }
          if(admitted&&condition.conditionType?.rawValue===12) {
            const targetMask=run.contactGeometry?.target?.entityTypeMask??run.contactEntityTypeMask;
            if((targetMask!=null&&(!Number.isSafeInteger(targetMask)||targetMask<=0||targetMask>0xffffffff))||
                (condition.collisionEntityType!==15&&targetMask==null)||tick.conditions?.[`${branchIndex}:${index}`]!=null)
              throw new Error('CN bullet contact condition requires source mask15 and no manual override');
            return (targetMask==null||(condition.collisionEntityType&targetMask)!==0)&&admitted.admitted.includes(run.contactTargetId);
          }
          return tick.conditions?.[`${branchIndex}:${index}`];
        },
        onAction:request=>{
          if(request.action.actionType===6) {
            parentFrameEligible=false;
            const radius=request.action.targetAcquisition?.radius;
            const query=pointQuery?(targetBinding.targetPoint?queryCnStationaryTargetPoint({center:movement.snapshot().position,radius,target:liveTargetPointAt(targetBinding.targetPoint,tick.timeMs)}):null):
              targetBinding?.queries.find(query=>query.timeMs===tick.timeMs&&Math.fround(query.radius)===Math.fround(radius));
            if(!targetState||!query||!Number.isFinite(radius)||radius<0)
              throw new Error(`CN bullet target acquisition requires bound target state (bullet ${run.definition.bulletId}, branch ${request.branchIndex})`);
            const result=targetState.acquire(query.candidates);
            const collisionTimeRemoved=contactAdmission?.removeCollisionTime(result.collisionTimeTargetId)??false;
            const movementTargetUpdate=pointQuery?movement.changeTarget():null;
            journal.push({id:request.id,kind:'target-acquisition',actorId:run.actorId,actionId:run.actionId,bulletInstanceId:run.id,
              timeMs:tick.timeMs,sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex],
              radius,...result,collisionTimeRemoved,queryPolicy:targetBinding.policy,geometryObserved:false,
              ...(pointQuery?{query,movementTargetUpdate}:{})});
            return;
          }
          if(request.action.actionType===9) {
            const p=request.action.colliderModification;
            const replacement=p?.collider&&p.modifyColliderInfo;
            const assumedReplacement=petDefaultHit&&contactAdmission&&!geometryContact&&p?.bulletCollisionState?.rawValue===0&&
              Number.isSafeInteger(p?.collisionType?.rawValue)&&Array.isArray(p?.keyBulletCollisionInfos);
            if(typeof p?.collider!=='boolean'||typeof p.modifyColliderInfo!=='boolean'||replacement&&!assumedReplacement)
              throw new Error('CN bullet collider change requires source state without geometry replacement');
            collisionDisabled=!p.collider;
            if(collisionDisabled)contactAdmission?.clear();
            if(replacement)contactAdmission.setLimits(p.repeatTime,p.repeatCount);
            colliderChanges.push({id:request.id,bulletInstanceId:run.id,timeMs:tick.timeMs,
              sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex],enabled:p.collider,
              geometryReplaced:replacement,actionIndex:request.actionIndex,
              ...(replacement?{geometryObserved:false,repeatTime:p.repeatTime,repeatCount:p.repeatCount,
                contactPolicy:run.scenarioPolicy.petContactReference}:{})});
            return;
          }
          if(request.action.actionType===12){
            if(!Array.isArray(request.action.customVariableChanges))throw new Error('CN bullet variable change requires its source list');
            for(const {fields}of request.action.customVariableChanges){
              const key=fields?.variableKey,mode=fields?.modifyType?.rawValue,value=Math.fround(fields?.variableValue);
              if(!Number.isSafeInteger(key)||!Number.isFinite(value)||![0,1].includes(mode))
                throw new Error('CN bullet variable change has invalid source operands');
              const before=customVariables.get(key)??0,after=mode===1?Math.fround(before+value):value;
              if(!Number.isFinite(after))throw new Error('CN bullet variable overflow');
              customVariables.set(key,after);
              journal.push({id:`${request.id}:${key}`,kind:'native-bullet-custom-variable',bulletInstanceId:run.id,
                actionId:run.actionId,actorId:run.actorId,timeMs:tick.timeMs,before,after,variableKey:key,
                sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex]});
            }
            return;
          }
          if(request.action.actionType===3) {
            const shooters=request.action.summon?.bulletShootDataConfigs;
            if(!Array.isArray(shooters)||!shooters.length||shooters.some(s=>!isCnBulletShootSourceSupported(s.fields)&&
                !(petDefaultHit&&canBindLinkedShooter?.(s.fields)))) {
              unhandled.push({...request,bulletInstanceId:run.id,timeMs:tick.timeMs,reason:'summoned-shooter-configuration-unbound'});return;
            }
            const parentPosition=parentFrameEligible&&movement?.nativeTracking?movement.snapshot().position:null,
              point=run.sourcePoseReference?.targetPoint,lock=targetState?.snapshot().lockTargetId;
            const parentShootFrame=parentPosition&&transformPosition&&point?.id===lock?{
              policy:'native-parent-bullet-fixed-line-frame-reference',bulletInstanceId:run.id,actorId:run.actorId,actionId:run.actionId,
              timeMs:tick.timeMs,sourceSnapshotId:run.sourcePoseReference.sourceSnapshotId,position:parentPosition,
              transformPosition:structuredClone(transformPosition),rotationEuler:structuredClone(run.sourceShooterEuler),targetPoint:structuredClone(point)}:null;
            const creatorFrame=readCreatorEmitterFrame?.();
            const petShootFrame=readPetShootFrame();
            for(const [index,shooter] of shooters.entries()) {
              const born=getCnBulletShootBorn(shooter.fields);
              if(!Number.isSafeInteger(born.bulletId)||born.bulletId<=0) throw new Error('CN summoned bullet source ID missing');
              spawns.push({id:`${run.id}:summon:${request.id}:${index}`,actorId:run.actorId,actionId:run.actionId,skillId:run.skillId,
                parentBulletInstanceId:run.id,bulletId:born.bulletId,shootSlotId:born.shootSlotId,
                ...(request.payload.rangeTargetIds?.length?{nativeRangeTargetId:request.payload.rangeTargetIds[0]}:{}),
                ownReceiverPolicy:run.ownReceiverPolicy,
                ...(parentShootFrame?{parentShootFrame:structuredClone(parentShootFrame)}:{}),
                ...(creatorFrame?{nativePetParentEmitterFrame:{bulletInstanceId:run.id,...creatorFrame}}:{}),
                ...(petShootFrame?{nativePetParentShootFrame:petShootFrame,nativePetBulletOwnerFrame:petShootFrame.transform}:{}),
                requestTimeMs:tick.timeMs,sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex,index],
                shooter:structuredClone(shooter.fields),birthTimePending:true,poseBindingPending:true,
                ...(shooter.fields.buildLink===true||shooter.fields.shotLayoutType.rawValue===4||shooter.fields.bulletCount!==1||born.delayTime!==0?
                  {firingPending:true}:{}),sourceKey:run.definition.source.assetPath+'|'+run.definition.source.localId});
            }
            return;
          }
          if(request.action.actionType===16){
            if(!movement)throw new Error('CN bullet rotation reset requires its current movement state');
            parentFrameEligible=false;
            const reset=movement.resetRotation(request.action.rotationReset);
            journal.push({id:request.id,kind:'native-bullet-rotation-reset',bulletId:run.definition.bulletId,bulletInstanceId:run.id,
              actorId:run.actorId,actionId:run.actionId,timeMs:tick.timeMs,branchIndex:request.branchIndex,
              sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex],...reset});
            return;
          }
          if(request.action.actionType===4) {
            parentFrameEligible=false;
            const parameters=request.action.movement;
            if(!([0,2].includes(parameters?.bulletMoveType?.rawValue)||
                run.sourcePoseReference?.groundPolicy&&parameters?.bulletMoveType?.rawValue===7||
                run.sourcePoseReference?.rotationEuler&&parameters?.bulletMoveType?.rawValue===3||
                movement?.nativeTracking&&run.sourcePoseReference?.nativeCreatorFollow&&supportsCnInertialParabola(parameters)||
                movement?.clockOnly&&[1,3,4,5,6,7].includes(parameters?.bulletMoveType?.rawValue))||
                ![0,1].includes(parameters.speedType?.rawValue)||parameters.speedType.rawValue===0&&!Number.isFinite(Math.fround(parameters.speed))||
                parameters.speedType.rawValue===1&&(!Array.isArray(parameters.speedCurve?.fields?.keys)||parameters.speedCurve.fields.keys.length===0))
              throw new Error('CN bullet movement switch requires bound line/track speed parameters');
            if(movement) movement.change(parameters,run.sourcePoseReference?.nativeDescendantPose?transformPose:undefined);
            movementChanges.push({bulletInstanceId:run.id,timeMs:tick.timeMs,bulletLifeTimeSeconds:tick.lifeTimeSeconds,
              currentMoveLifeTimeSeconds:0,speedAtChange:parameters.speedType.rawValue===0?{value:Math.fround(parameters.speed)}:evaluateCnAnimationCurve(parameters.speedCurve.fields,0),
              parameters:structuredClone(parameters),trajectoryPending:!movement?.nativeTracking,
              ...(movement?.nativeTracking?{referenceState:movement.snapshot(),geometryObserved:false}:{})});
            if(!movement?.nativeTracking)unhandled.push({...request,bulletInstanceId:run.id,timeMs:tick.timeMs,reason:'movement-trajectory-required'});
            return;
          }
          if(request.action.actionType===2) {
            const remove=request.action.remove;
            if(!Number.isInteger(remove?.delay)||remove.delay<0||typeof remove.disableDeadEffect!=='boolean')
              throw new Error('CN bullet removal requires bound destruction parameters');
            running=false;
            const conditions=run.definition.branches.find(branch=>branch.index===request.branchIndex)?.conditions??[];
            const stopCause=conditions.length&&conditions.every(condition=>condition.conditionType?.rawValue===3)?'lifetime':
              terrainTouched&&conditions.some(condition=>condition.conditionType?.rawValue===12&&(condition.collisionEntityType&8))?'terrain':null;
            stops.push({bulletInstanceId:run.id,timeMs:tick.timeMs,actionIndex:request.actionIndex,state:2,
              ...(stopCause?{stopCause}:{}),
              sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex],
              destructionDelayMs:remove.delay,disableDeadEffect:remove.disableDeadEffect,destructionPending:true});
            return;
          }
          if(request.action.actionType===8&&run.scenarioPolicy?.sceneryRaycastReference==='no-scene-obstacle'){
            journal.push({id:request.id,kind:'source-bullet-reflection-no-scene-contact',actorId:run.actorId,actionId:run.actionId,
              bulletInstanceId:run.id,timeMs:tick.timeMs,sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex]});
            return;
          }
          if(request.action.actionType===10&&run.scenarioPolicy?.petContactReference==='stationary-assumed-contact-reference'){
            const state=request.action.preColliderModification;
            if(typeof state?.preCollider!=='boolean'||typeof state.modifyPreColliderInfo!=='boolean')
              throw new Error('CN bullet pre-collider source flags are missing');
            journal.push({id:request.id,kind:'source-pre-collider-reference',actorId:run.actorId,actionId:run.actionId,
              bulletInstanceId:run.id,timeMs:tick.timeMs,enabled:state.preCollider,configuredGeometry:state.modifyPreColliderInfo,
              sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex]});
            return;
          }
          if([7,11].includes(request.action.actionType)) {
            // PlayEffect inherits normal priority (58c2730) and dispatches
            // presentation/SendBulletChange (58cbc40), not an element hit.
            unhandled.push({...request,actorId:run.actorId,actionId:run.actionId,bulletInstanceId:run.id,timeMs:tick.timeMs,
              sourceKey:`${run.definition.source.assetPath}|${run.definition.source.localId}`,
              reason:'bullet-presentation-not-rendered',kind:'native-bullet-presentation-source',
              presentationKind:request.action.actionType===11?'bullet-early-warning':'bullet-effect',
              presentationRendered:false,numericalSideEffects:false,presentation:structuredClone(request.action.presentation)});
            return;
          }
          if(![0,1].includes(request.action.actionType)) {unhandled.push({...request,bulletInstanceId:run.id,timeMs:tick.timeMs});return;}
          const targetElements=request.action.elements.map(e=>{
            if(e.status!=='unique'||e.sources?.length!==1) throw new Error('CN bullet injected element source ambiguous');
            const s=e.sources[0];
            return {elementId:e.elementId,type:s.type,sourceKey:`${s.assetPath}|${s.localId}`,resolved:true};
          });
          if(request.action.actionType===1) {
            if(rangeBound&&request.action.nativeRangeLinks?.length&&request.payload.rangeTargetIds?.length===1&&
                request.payload.rangeTargetIds[0]===enemyId){
              for(const [index,link] of request.action.nativeRangeLinks.entries()){
                const id=`${request.id}:link:${index}`,sourceSequencePath=[...tick.sourceSequencePath,request.priority,request.actionIndex,index];
                const receipt={id,actorId:run.actorId,actionId:run.actionId,skillId:run.skillId,bulletInstanceId:run.id,
                  timeMs:tick.timeMs,sourceSequencePath};
                // LinkElement.Execute injects the first selected endpoint
                // immediately. The endpoint list is separate from overlap.
                events.push({...receipt,battleTimeSeconds:tick.battleTimeSeconds,targetAdmitted:true,targetElements:link.targets,
                  recoveryIdsBySource:run.recoveryIdsBySource});
                journal.push({...receipt,kind:'native-bullet-range-link',elementId:link.elementId,targetId:enemyId,
                  durationMs:link.durationMs,targetElementIds:link.targets.map(element=>element.elementId)});
              }
              return;
            }
            if(petDefaultHit&&targetElements.length&&targetElements.every(element=>element.type==='ConfigTFxElementParams'&&
                run.definition.presentationElementIds?.includes(element.elementId))){
              journal.push({id:request.id,kind:'native-bullet-presentation-source',actorId:run.actorId,actionId:run.actionId,
                bulletInstanceId:run.id,timeMs:tick.timeMs,sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex],
                presentationKind:'bullet-own-fx',presentationRendered:false,numericalSideEffects:false});
              return;
            }
            const ownEvent={id:request.id,actorId:run.actorId,actionId:run.actionId,skillId:run.skillId,
              bulletId:run.definition.bulletId,bulletInstanceId:run.id,branchIndex:request.branchIndex,actionIndex:request.actionIndex,
              ownReceiverPolicy:run.ownReceiverPolicy,
              ...(request.payload.rangeTargetIds?{rangeTargetIds:[...request.payload.rangeTargetIds]}:{}),
              consumePackContactTargetIds:[...request.payload.contactTargetIds],
              consumePackCanConsume:true,consumePackTargetAdmitted:run.definition.branches.find(branch=>branch.index===request.branchIndex)
                .conditions.some(condition=>condition.conditionType?.rawValue===12)&&request.payload.contactTargetIds.includes(enemyId),
              timeMs:tick.timeMs,battleTimeSeconds:tick.battleTimeSeconds,
              sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex],
              ownElements:targetElements,recoveryIdsBySource:run.recoveryIdsBySource,status:'own-element-binding-pending'};
            ownEvents.push(ownEvent);
            unhandled.push({...ownEvent,reason:'bullet-own-element-binding-required'});
            return;
          }
          // The native target injector iterates the collision snapshot. The
          // cylinder list can activate this action without a collision victim.
          if(rangeBound&&!request.payload.contactTargetIds.includes(enemyId))return;
          const event={id:request.id,bulletInstanceId:run.id,actorId:run.actorId,actionId:run.actionId,skillId:run.skillId,timeMs:tick.timeMs,
            battleTimeSeconds:tick.battleTimeSeconds,sourceSequencePath:[...tick.sourceSequencePath,request.priority,request.actionIndex],
            targetAdmitted:true,targetElements,recoveryIdsBySource:run.recoveryIdsBySource,
            ...(run.petAreaContact?.camp.startsWith('any')?{nativePetMixedContact:true}:{})};
          const targets=run.petAreaContact?request.payload.areaTargets:[{id:enemyId,kind:'enemy'}];
          for(const [index,target]of targets.entries()){
            const delivery=run.petAreaContact?{...event,id:`${event.id}:contact:${index}`,sourceSequencePath:[...event.sourceSequencePath,index]}:event;
            if(target.kind==='enemy')events.push(delivery);
            else friendlyEvents.push({...delivery,kind:'native-pet-friendly-bullet-receipt',targetId:target.id,targetKind:target.kind,
              bulletId:run.definition.bulletId,branchIndex:request.branchIndex,actionIndex:request.actionIndex,ownInjectionAdmitted:true});
            if(nativeConditions)for(const element of targetElements){
              let counts=injectedElements.get(element.elementId);
              if(!counts){counts=new Map();injectedElements.set(element.elementId,counts);}
              counts.set(target.id,(counts.get(target.id)??0)+1);
            }
          }
        }});
      for(const branch of result.conditions)if(branch.trace.some(item=>item.passed===null)&&!notedSpatialBranches.has(branch.index)){
        notedSpatialBranches.add(branch.index);
        if(branch.passed===null){
          const definition=run.definition.branches.find(definition=>definition.index===branch.index);
          const active=definition.actions.filter(action=>action.maxCount!==0);
          // These switches only change the projectile's own later contacts.
          // The completion proof also requires a separately known stop.
          const closesCollider=action=>petDefaultHit&&(
            action.actionType===9&&action.colliderModification?.collider===false&&action.colliderModification.modifyColliderInfo===false||
            action.actionType===10&&action.preColliderModification?.preCollider===false&&action.preColliderModification.modifyPreColliderInfo===false);
          if(active.some(action=>action.elements?.length||action.summon||
              !(closesCollider(action)||[2,4,7].includes(action.actionType)&&!action.colliderModification)))
            throw new Error(`CN unresolved spatial branch can change combat output (bullet ${run.definition.bulletId}, branch ${branch.index})`);
          const sourceActions=run.definition.branches.flatMap(definition=>definition.actions.map(action=>({branchIndex:definition.index,action})))
            .map((entry,index)=>({...entry,index})).filter(entry=>entry.branchIndex===branch.index&&entry.action.maxCount!==0);
          const firstEffect=sourceActions.map(entry=>[...tick.sourceSequencePath,entry.action.actionType===2?2:1,entry.index])
            .sort(compareSourceSequencePaths)[0]??[...tick.sourceSequencePath,Number.MAX_SAFE_INTEGER];
          deferredSpatial.set(branch.index,{firstTimeMs:tick.timeMs,tickSourceSequencePath:tick.sourceSequencePath,
            firstEffectSourceSequencePath:firstEffect,trace:branch.trace,
            actionTypes:[...new Set(active.map(action=>action.actionType))],
          });continue;
        }
        unhandled.push({bulletInstanceId:run.id,timeMs:tick.timeMs,branchIndex:branch.index,
          reason:'spatial-predicate-unbound-branch-outcome-known',passed:branch.passed,trace:branch.trace});
      }
      journal.push({bulletInstanceId:run.id,timeMs:tick.timeMs,...result});
      if(movement&&running&&run.motion.phaseOrder==='after-logic') move();
    };
    const finish=()=>{
    if(finishError)throw finishError;
    if(closed)return output;
    closed=true;
    try{
    for(const [branchIndex,pending]of deferredSpatial){
      const outputs=events.slice(outputStart),owns=ownEvents.slice(ownStart),children=spawns.slice(spawnStart);
      const delivered=[...outputs,...owns];
      const knownStop=stops.slice(stopStart).find(stop=>stop.timeMs===pending.firstTimeMs&&
        compareSourceSequencePaths(stop.sourceSequencePath.slice(0,-2),pending.tickSourceSequencePath)===0);
      // Conditions are cached before actuators; target injection has priority
      // 1 and removal priority 2. Under immutable assumed contacts, an unknown
      // removal can only truncate later outputs. A movement change is harmless
      // only if a separately known stop already ends logic on that same tick.
      // Inspect the entire reference observation, not just two chosen outcomes.
      const motionOnly=petDefaultHit&&knownStop&&pending.actionTypes.length===1&&pending.actionTypes[0]===4;
      // A zero-delay child is emitted at its own action, before a later
      // motion switch can change the parent. The known stop ends that tick.
      const birthsAlreadyCommitted=motionOnly&&children.every(child=>{
        const definition=readChildDefinition?.(child.bulletId);
        const independentLine=motion=>motion?.bulletMoveType?.rawValue===0&&motion.bulletTargetType?.rawValue===0&&
          motion.baseShooter===false&&motion.followMainControl!==true;
        return !child.firingPending&&child.shooter.bindBone===false&&independentLine(definition?.initialMovement)&&
          definition.branches.every(branch=>branch.actions.every(action=>action.actionType!==4||independentLine(action.movement)))&&
          child.requestTimeMs===pending.firstTimeMs&&compareSourceSequencePaths(child.sourceSequencePath,pending.firstEffectSourceSequencePath)<0;
      });
      const unsupportedInjection=outputs.some(event=>event.targetElements.some(element=>element.type!=='ConfigTDamageElementParams'&&
        !(petDefaultHit&&knownStop&&element.type==='ConfigTFreezeFrameElementParams'&&event.clockHandledFreezeSources?.includes(element.sourceKey))&&
        !(motionOnly&&element.type==='ConfigTFxElementParams'&&run.definition.presentationElementIds?.includes(element.elementId))));
      if(children.length&&!birthsAlreadyCommitted||delivered.some(event=>event.timeMs>pending.firstTimeMs||event.timeMs===pending.firstTimeMs&&
          compareSourceSequencePaths(event.sourceSequencePath,pending.firstEffectSourceSequencePath)>=0)||
          unsupportedInjection||pending.actionTypes.some(type=>[4,9,10].includes(type))&&!knownStop)
        throw new Error(`CN bullet branch outcome requires bound spatial runtime state (bullet ${run.definition.bulletId}, branch ${branchIndex}); later combat output is not invariant`);
      const projection={id:`${run.id}:spatial-projection:${branchIndex}`,bulletInstanceId:run.id,bulletId:run.definition.bulletId,
        actorId:run.actorId,actionId:run.actionId,timeMs:pending.firstTimeMs,branchIndex,passed:null,trace:pending.trace,
        reason:'spatial-outcome-pending-combat-output-invariant',pendingActionTypes:pending.actionTypes,
        proof:{policy:'assumed-contact-injection-before-possible-stop',observationEndMs:lastTime,
          targetEventCount:outputs.length,lastTargetEventMs:outputs.at(-1)?.timeMs??null,
          ownEventCount:owns.length,lastOwnEventMs:owns.at(-1)?.timeMs??null,childSpawnCount:children.length,knownStopMs:knownStop?.timeMs??null,
          ...(children.length?{sameTickMotionSwitchAfterChildEmission:true}:{}),
          ...(outputs.some(event=>event.clockHandledFreezeSources?.length)?{appliedFreezeReceipts:outputs.flatMap(event=>event.clockHandledFreezeSources??[])}:{}),
          firstEffectSourceSequencePath:pending.firstEffectSourceSequencePath,
          scope:'当前目标及自身注入事件；不包括召唤实体行为和销毁时序',
          spatialOutcomeResolved:false,trajectoryAccepted:false,entityBehaviorAccepted:false}};
      unhandled.push(projection);spatialProjections.push(projection);
    }
    return output;
    }catch(error){finishError=error;throw error;}
  };
  const offsets=Object.fromEntries(Object.keys(output).map(key=>[key,0]));
  return {advance,finish,readPetShootFrame,
    drain:()=>Object.fromEntries(Object.entries(output).map(([key,items])=>{
      const delta=items.slice(offsets[key]);offsets[key]=items.length;return [key,delta];
    })),
    snapshot:()=>({running,lastTimeMs:lastTime,tickCount,closed,lifetimeSeconds:lifetime,logicTimeSeconds:logicTime})};
}
