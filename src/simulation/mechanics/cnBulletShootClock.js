import {advanceCnNativeFrameBudget} from './cnNativeCurve';
import {normalizeCnBulletVector,distanceCnBulletPositions,supportsCnCreatorFollow,supportsCnInertialParabola} from './cnBulletSteering';
import {createDeterministicCriticalRandomSource} from '../runtime/criticalRandomSource';

const poseAxes=['x','y','z'],f32=Math.fround;
function rotateSourceVector(vector,euler,inverse=false) {
  let v={...vector};
  const rotations=inverse?[['y',-euler.y],['x',-euler.x],['z',-euler.z]]:[['z',euler.z],['x',euler.x],['y',euler.y]];
  for(const [axis,degrees]of rotations){
    const r=f32(f32(degrees)*f32(Math.PI/180)),c=f32(Math.cos(r)),s=f32(Math.sin(r)),{x,y,z}=v;
    v=axis==='x'?{x,y:f32(f32(y*c)-f32(z*s)),z:f32(f32(y*s)+f32(z*c))}:
      axis==='y'?{x:f32(f32(x*c)+f32(z*s)),y,z:f32(f32(z*c)-f32(x*s))}:
        {x:f32(f32(x*c)-f32(y*s)),y:f32(f32(x*s)+f32(y*c)),z};
  }
  return v;
}

export function transformCnBulletFrameOffset(frame,offset) {
  if(!poseAxes.every(k=>Number.isFinite(f32(frame?.position?.[k]))&&Number.isFinite(f32(frame?.rotationEuler?.[k]))&&Number.isFinite(f32(offset?.[k]))))
    throw new Error('CN bullet owner offset requires its finite source transform');
  const rotated=rotateSourceVector(offset,frame.rotationEuler);
  return Object.fromEntries(poseAxes.map(k=>[k,f32(f32(frame.position[k])+rotated[k])]));
}

export function cnBulletFacingEuler(direction){
  const horizontal=Math.hypot(direction.x,direction.z);
  return {x:f32(Math.atan2(-direction.y,horizontal)*180/Math.PI),
    y:horizontal>1e-6?f32(Math.atan2(direction.x,direction.z)*180/Math.PI):0,z:0};
}

export const CN_PET_BONE_WORLD_REFERENCE='source-stationary-pet-bone-frame-reference';
export const CN_PET_ROOT_SHOOT_REFERENCE='source-pet-root-motion-off-shooter-reference';
export const CN_PET_ANIMATED_SHOOT_REFERENCE='source-pet-sampled-animation-shooter-reference';

function rotateAroundAxis(vector,axis,degrees){
  const a=f32(degrees*Math.PI/180),c=f32(Math.cos(a)),s=f32(Math.sin(a));
  const dot=f32(f32(f32(axis.x*vector.x)+f32(axis.y*vector.y))+f32(axis.z*vector.z));
  const cross={x:f32(axis.y*vector.z-axis.z*vector.y),y:f32(axis.z*vector.x-axis.x*vector.z),z:f32(axis.x*vector.y-axis.y*vector.x)};
  return Object.fromEntries(poseAxes.map(k=>[k,f32(f32(vector[k]*c+cross[k]*s)+f32(axis[k]*dot*(1-c)))]));
}

function resolveCnCircularShotSlot(shooter,slot){
  if(!Number.isSafeInteger(slot)||slot<0||slot>=shooter.bulletCount||
     ![shooter.angle,shooter.radius,shooter.bulletCircleAngle].every(Number.isFinite)||
     typeof shooter.isLocalRotation!=='boolean')return null;
  const degrees=f32(shooter.angle*slot),radians=f32(degrees*f32(Math.PI/180));
  const sine=f32(Math.sin(radians)),cosine=f32(Math.cos(radians));
  const axis={x:cosine,y:-sine,z:0};
  return {spread:{x:f32(shooter.radius*sine),y:f32(shooter.radius*cosine),z:0},rotate:vector=>
    rotateAroundAxis(shooter.isLocalRotation?rotateSourceVector(vector,{x:0,y:0,z:-degrees}):vector,axis,shooter.bulletCircleAngle)};
}

function sourceRotationEuler(rotate,direction){
  const facing=cnBulletFacingEuler(direction),right=rotate({x:1,y:0,z:0});
  if(Math.hypot(direction.x,direction.z)<=1e-6){
    facing.y=f32(Math.atan2(-right.z,right.x)*180/Math.PI);
  }else{
    const up=rotate({x:0,y:1,z:0});
    facing.z=f32(Math.atan2(right.y,up.y)*180/Math.PI);
  }
  return facing;
}

export function resolveCnBulletRotationReset(current,reset){
  const space=reset?.rotationSpace?.rawValue,mode=reset?.modifyType?.rawValue;
  const adjustment={x:reset?.pitch,y:reset?.yaw,z:reset?.roll};
  if(![0,1].includes(space)||![0,1].includes(mode)||!poseAxes.every(axis=>Number.isFinite(f32(adjustment[axis]))))
    throw new Error('CN bullet rotation reset requires its native angles and space');
  const forward={x:0,y:0,z:1};
  // BulletTriggerResetRotation.OnDoAction, public build 3217420.
  if(space===1&&mode===1)return {rotationEuler:adjustment,direction:normalizeCnBulletVector(rotateSourceVector(forward,adjustment))};
  if(!poseAxes.every(axis=>Number.isFinite(f32(current?.[axis]))))
    throw new Error('CN relative bullet rotation reset requires the current rotation');
  const rotate=vector=>space===0?rotateSourceVector(rotateSourceVector(vector,adjustment),current):
    rotateSourceVector(rotateSourceVector(vector,current),adjustment);
  const direction=normalizeCnBulletVector(rotate(forward));
  return {rotationEuler:sourceRotationEuler(rotate,direction),direction};
}

function captureOwnerDistancePoints(definition,ownerFrame){
  const entries=[];
  for(const branch of definition?.branches??[])for(const [index,condition] of branch.conditions.entries()){
    if(condition.conditionType?.rawValue===7&&condition.realTarget===false&&condition.useBulletTarget===false){
      entries.push([`${branch.index}:${index}`,transformCnBulletFrameOffset(ownerFrame,condition.offset)]);
    }
  }
  return Object.fromEntries(entries);
}

function resolveCnPetAnimatedShooterPose({request,definition,reference,sourceSnapshotId}){
  const root=request.nativePetLaunchPose,s=request.shooter,frame=root.ownerFrame,point=reference.targetPoint;
  const layout=s?.shotLayoutType?.rawValue,slot=request.shootSlotId,rotation=definition?.initialRotation;
  const creator=request.nativePetCreatorFrame;
  const moves=[definition?.initialMovement,...(definition?.branches??[]).flatMap(branch=>branch.actions)
    .filter(action=>action.actionType===4).map(action=>action.movement)];
  const creatorFollow=supportsCnCreatorFollow(moves[0])&&moves.slice(1).every(supportsCnInertialParabola)&&
    definition.collision?.geometry?.collision===false&&root.creatorFollowInitialization===true&&root.boneName===null&&creator&&
    poseAxes.every(axis=>Number.isFinite(creator.position?.[axis])&&Number.isFinite(creator.rotationEuler?.[axis]));
  if(root.castId!==request.nativePetCastId||root.sourceKey!==request.sourceKey||frame?.instanceId!==request.nativePetInstanceId||
      frame.actorId!==request.actorId||frame.sourceSnapshotId!==sourceSnapshotId||!point?.alive||!point.selectable||
      !Number.isFinite(reference.groundHeight)||!isCnBulletShootSourceSupported(s)||![1,2,3,4].includes(layout)||
      s.positionType?.rawValue!==0||s.worldCenter!==false||s.lookAtType?.rawValue!==0||typeof s.horizontalY!=='boolean'||layout!==1&&s.horizontalY||
      layout!==4&&(!Number.isSafeInteger(slot)||slot<0||slot>=s.bulletCount)||s.bindBone&&(
        s.isBakeBones!==false||!creatorFollow&&(root.boneName!==s.boneNameVS?.value||!poseAxes.every(k=>Number.isFinite(root.boneLocalPosition?.[k]))))||
      !poseAxes.every(k=>Number.isFinite(s.shootDir?.[k])&&Number.isFinite(s.shootOffset?.[k]))||
      rotation?.bulletRotateTargetType?.rawValue!==0||rotation.angularSpeedType?.rawValue!==0||rotation.angularSpeed!==0||
      !creatorFollow&&!moves.every(move=>([0,2,3].includes(move?.bulletMoveType?.rawValue)||supportsCnInertialParabola(move))&&
        ([0,1].includes(move.bulletTargetType?.rawValue)||creator&&move.bulletMoveType.rawValue===2&&move.bulletTargetType?.rawValue===3)&&
        (move.baseShooter===false||move.baseShooter===true&&layout===1&&move.bulletMoveType.rawValue===2)&&
        move.followMainControl!==true&&([0,2,3].includes(move.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue)||
          move.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue===1&&move.horizontal===true)))return null;
  if(creatorFollow){
    // BulletFollowMove.Init replaces the visual launch pose before the first collision query.
    const {position,rotationEuler}=creator;
    const direction=normalizeCnBulletVector(rotateSourceVector({x:0,y:0,z:1},rotationEuler));
    return {policy:reference.policy,sourceSnapshotId,initialDistanceMeters:reference.initialDistanceMeters,
      emitterOwner:{kind:'pet',...frame},movementOwnerFrame:frame,targetPoint:structuredClone(point),
      creatorTarget:{...creator,actorId:request.actorId},nativeCreatorFollow:true,nativeDescendantPose:true,
      groundHeight:reference.groundHeight,groundPolicy:'source-bullet-ground-decorator-plane-reference',
      launchRoot:root,position,direction,rotationEuler,conditionTargets:captureOwnerDistancePoints(definition,frame)};
  }
  const anchor=s.bindBone?transformCnBulletFrameOffset(frame,root.boneLocalPosition):frame.position;
  const origin=transformCnBulletFrameOffset({...frame,position:anchor},s.shootOffset);
  const launcherRotate=vector=>rotateSourceVector(rotateSourceVector(vector,s.shootDir),frame.rotationEuler);
  let spread,forward={x:0,y:0,z:1},slotRotate=vector=>vector;
  if(layout===1){
    if(!Number.isFinite(s.horDistance))return null;
    spread={x:f32((slot-(s.bulletCount-1)/2)*s.horDistance),y:0,z:0};
  }else if(layout===2){
    if(!Number.isFinite(s.angle)||!Number.isFinite(s.radius))return null;
    const sector=resolveCnSectorSlot(s,slot);
    spread=sector.offset;
    slotRotate=vector=>rotateSourceVector(vector,{x:0,y:sector.yawDegrees,z:0});
  }else if(layout===3){
    // CirularBulletShoot rotates around the slot's tangent. Preserve roll:
    // a later local Euler offset can turn the cylinder's axis away from forward.
    const circular=resolveCnCircularShotSlot(s,slot);
    if(!circular)return null;
    spread=circular.spread;
    slotRotate=circular.rotate;
  }else{
    const ring=request.shooterEmission?.ring,angle=s.ringShootDataConfig?.fields?.angleOfCenter;
    if(ring?.policy!=='seeded-per-emitter-local-ring-reference'||ring.localPoint?.z!==0||!Number.isFinite(angle)||
        !poseAxes.every(axis=>Number.isFinite(ring.localPoint?.[axis])))return null;
    spread=ring.localPoint;
    forward=ringForward(spread,angle);
  }
  const offset=launcherRotate(spread),rotate=vector=>launcherRotate(slotRotate(vector));
  const aimedDirection=normalizeCnBulletVector(rotate(forward));
  const aimedRotation=sourceRotationEuler(rotate,aimedDirection);
  // ParallelBulletShoot preserves the pre-flatten yaw even if normalizing
  // the horizontal projection of a vertical shot produces a zero vector.
  const direction=s.horizontalY?normalizeCnBulletVector({...aimedDirection,y:0}):aimedDirection;
  const rotationEuler=s.horizontalY?{x:0,y:aimedRotation.y,z:0}:aimedRotation;
  return {policy:reference.policy,sourceSnapshotId,initialDistanceMeters:reference.initialDistanceMeters,
    emitterOwner:{kind:'pet',...frame},movementOwnerFrame:frame,targetPoint:structuredClone(point),
    ...(creator?{creatorTarget:{...creator,actorId:request.actorId}}:{}),
    ...(creator&&definition.initialMovement?.bulletMoveType?.rawValue===3&&point.hitPoint?
      {nativeLockPoint:structuredClone(point.hitPoint)}:{}),
    // A parallel shot records the attachment matrix before flattening its rotation.
    ...(moves.some(move=>move.baseShooter)?{movementShooterFrame:{position:origin,rotationEuler:aimedRotation}}:{}),
    nativeDescendantPose:true,groundHeight:reference.groundHeight,groundPolicy:'source-bullet-ground-decorator-plane-reference',launchRoot:root,
    position:Object.fromEntries(poseAxes.map(k=>[k,f32(origin[k]+offset[k])])),direction,rotationEuler,
    conditionTargets:captureOwnerDistancePoints(definition,frame)};
}

function resolveCnSectorSlot(shooter,slot){
  const yawDegrees=f32(f32(shooter.angle)*f32(f32(-(shooter.bulletCount-1)/2)+slot));
  const radians=f32(yawDegrees*f32(Math.PI/180)),radius=f32(shooter.radius);
  return {yawDegrees,offset:{x:f32(radius*f32(Math.sin(radians))),y:0,z:f32(radius*f32(Math.cos(radians)))},
    direction:rotateSourceVector({x:0,y:0,z:1},{x:0,y:yawDegrees,z:0})};
}

// SectorBulletShoot rotates each source slot by the configured angle step.
// BulletShootOwner uses the Pet transform when bindBone is disabled.
function resolveCnPetRootShooterPose({request,definition,reference,sourceSnapshotId,petFrame,targets,changes}){
  const shooter=request.shooter,initial=definition?.initialMovement;
  const movement=[initial,...changes],groundType=move=>move?.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue;
  const point=reference.targetPoint,slot=request.shootSlotId,layout=shooter?.shotLayoutType?.rawValue;
  const grounded=movement.some(move=>[2,3].includes(groundType(move)));
  const root=request.nativePetLaunchPose;
  const fixedRoot=root?.policy===CN_PET_ROOT_SHOOT_REFERENCE&&root.castId===request.nativePetCastId&&root.sourceKey===request.sourceKey;
  const staticAnchor=root?.fixedRootAndBoneDuringCast===true&&
    root.shooterSources?.some(row=>row.bulletId===request.bulletId&&row.sourceKey===request.sourceKey&&row.frame===request.frameIndex);
  const fixedBone=(fixedRoot||staticAnchor)&&root.boneName===shooter.boneNameVS?.value&&shooter.isBakeBones===false&&
    poseAxes.every(axis=>Number.isFinite(root.boneLocalPosition?.[axis]));
  if((grounded?!Number.isFinite(reference.groundHeight):!fixedRoot)||
      !movement.every(move=>(grounded?[0,2,7]:[0,2]).includes(move?.bulletMoveType?.rawValue)&&[0,1].includes(move.bulletTargetType?.rawValue)&&
        [0,2,3].includes(groundType(move))&&move.baseShooter===false&&move.followMainControl!==true)||
      point?.policy!=='declared-stationary-enemy-point-reference'||!point.id||!point.alive||!point.selectable||
      movement.some(move=>move.bulletTargetType.rawValue===1)&&request.nativePetLockTargetId!==point.id||
      shooter.bindBone!==false&&!fixedBone||shooter.worldCenter!==false||shooter.isLocalRotation!==false||
      shooter.lookAtType?.rawValue!==0||shooter.positionType?.rawValue!==0||typeof shooter.horizontalY!=='boolean'||
      !(layout===2||layout===1&&shooter.bulletCount===1)||!Number.isSafeInteger(shooter.bulletCount)||shooter.bulletCount<1||
      !Number.isSafeInteger(slot)||slot<0||slot>=shooter.bulletCount||
      !Number.isFinite(shooter.radius)||shooter.radius<0||layout===2&&!Number.isFinite(shooter.angle)||
      !poseAxes.every(axis=>Number.isFinite(shooter.shootDir?.[axis])&&Number.isFinite(shooter.shootOffset?.[axis])&&
        Number.isFinite(point.position?.[axis]))||
      targets.some(({condition:c})=>typeof c.realTarget!=='boolean'||c.useBulletTarget!==false||
        ![0,1].includes(c.targePosDistanceType?.rawValue)||!poseAxes.every(axis=>Number.isFinite(c.offset?.[axis]))))return null;
  const sector=layout===2?resolveCnSectorSlot(shooter,slot):null;
  const localOrbit=sector?rotateSourceVector(sector.offset,shooter.shootDir):{x:0,y:0,z:0};
  const offset=Object.fromEntries(poseAxes.map(axis=>[axis,f32(shooter.shootOffset[axis]+localOrbit[axis])]));
  const direction=rotateSourceVector(rotateSourceVector(sector?.direction??{x:0,y:0,z:1},shooter.shootDir),petFrame.rotationEuler);
  const launchFrame=fixedBone?{...petFrame,position:transformCnBulletFrameOffset(petFrame,root.boneLocalPosition)}:petFrame;
  if(shooter.horizontalY)direction.y=0;
  return {policy:reference.policy,sourceSnapshotId,initialDistanceMeters:reference.initialDistanceMeters,
    emitterOwner:{kind:'pet',...petFrame},movementOwnerFrame:petFrame,targetPoint:structuredClone(point),
    ...(grounded?{groundHeight:reference.groundHeight,groundPolicy:'source-bullet-ground-decorator-plane-reference'}:{launchRoot:root}),
    ...(grounded&&staticAnchor&&fixedBone?{nativeDescendantPose:true,launchRoot:root,rotationEuler:cnBulletFacingEuler(direction)}:{}),
    ...(sector?{sectorSlot:{slot,count:shooter.bulletCount,yawDegrees:sector.yawDegrees}}:{}),
    position:transformCnBulletFrameOffset(launchFrame,offset),direction:normalizeCnBulletVector(direction),
    conditionTargets:Object.fromEntries(targets.filter(({condition})=>!condition.realTarget).map(({branchIndex,index,condition})=>[
      `${branchIndex}:${index}`,transformCnBulletFrameOffset(petFrame,condition.offset)]))};
}

function ringForward(local,angle){
  const radius=Math.sqrt(f32(f32(local.x*local.x)+f32(local.y*local.y)));
  const theta=f32(angle*f32(Math.PI/180));
  // RingBulletShoot rotates around cross(forward, -radial).
  return radius>0?{x:f32(-local.x/radius*Math.sin(theta)),y:f32(-local.y/radius*Math.sin(theta)),z:f32(Math.cos(theta))}:{x:0,y:0,z:1};
}

function resolveCnPetBoneShooterPose({request,definition,reference,sourceSnapshotId}) {
  const frame=request.nativePetOwnerFrame,point=reference.targetPoint,s=request.shooter,p=definition?.initialMovement;
  const born=getCnBulletShootBorn(s,request.bornIndex??0);
  const changes=definition?.branches.flatMap(branch=>branch.actions).filter(action=>action.actionType===4).map(action=>action.movement)??[];
  const parallel=s?.shotLayoutType?.rawValue===1&&s.bulletCount===1&&s.radius===0&&born?.delayTime===0;
  const circular=s?.shotLayoutType?.rawValue===3&&s.bulletCircleAngle===0&&s.isLocalRotation===false&&
    Number.isFinite(f32(s.angle))&&Number.isFinite(f32(s.radius))&&s.radius>=0;
  const aimedLine=p?.bulletMoveType?.rawValue===0&&p.bulletTargetType?.rawValue===1;
  const validMovement=move=>move&&move.baseShooter===false&&move.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue===0&&
    (move.bulletMoveType?.rawValue===0&&[0,1].includes(move.bulletTargetType?.rawValue)||move.bulletMoveType?.rawValue===2&&
      move.bulletTargetType?.rawValue===1&&move.horizontal===false&&move.forceToDecoyTarget===false);
  if(frame?.policy!==CN_PET_BONE_WORLD_REFERENCE||frame.sourceSnapshotId!==sourceSnapshotId||
      frame.instanceId!==request.nativePetInstanceId||frame.actorId!==request.actorId||request.actionId!==null||
      frame.bulletId!==request.bulletId||frame.bulletId!==definition?.bulletId||frame.targetId!==point?.id||
      point?.policy!=='declared-stationary-enemy-point-reference'||!point.alive||!point.selectable||
      request.parentBulletInstanceId||request.independentInstanceId||!isCnBulletShootSourceSupported(s)||
      s.bindBone!==true||s.boneNameVS?.value!==frame.boneName||typeof s.followBindRot!=='boolean'||s.followBinePos!==true||s.isBakeBones!==false||
      s.worldCenter!==false||s.positionType?.rawValue!==0||s.lookAtType?.rawValue!==0||s.horizontalY!==false||
      !(parallel||circular)||born?.bulletId!==definition.bulletId||
      !validMovement(p)||p.bulletMoveType.rawValue!==0||!aimedLine&&!changes.some(m=>m?.bulletMoveType?.rawValue===2)||!changes.every(validMovement)||
      definition.branches.some(branch=>branch.conditions.some(c=>c.conditionType?.rawValue===7))||
      !poseAxes.every(k=>Number.isFinite(s.shootDir?.[k])&&Number.isFinite(point.position?.[k])))
    throw new Error('CN Pet shooter requires the current owned bone, lock point and free-space line/track source');
  const movementOwnerFrame={position:{...frame.position},rotationEuler:{...frame.rotationEuler}};
  // The fixed Pet pose proves identity rotation relative to the animator root.
  // Following that launch bone yields the same orientation as the owner frame.
  const bonePosition=transformCnBulletFrameOffset(movementOwnerFrame,frame.boneLocalPosition);
  const origin=transformCnBulletFrameOffset({position:bonePosition,rotationEuler:frame.rotationEuler},s.shootOffset);
  const rotate=v=>rotateSourceVector(rotateSourceVector(v,s.shootDir),frame.rotationEuler);
  // CircularBulletShoot places each born slot in the shoot matrix's XY plane.
  const angle=circular?f32(f32(s.angle*born.shootSlotId)*f32(Math.PI/180)):0;
  const offset=circular?rotate({x:f32(s.radius*Math.sin(angle)),y:f32(s.radius*Math.cos(angle)),z:0}):null;
  const position=offset?Object.fromEntries(poseAxes.map(axis=>[axis,f32(origin[axis]+offset[axis])])):origin;
  // BulletMoveSystem retargets a line's born direction when it has a lock point.
  const direction=normalizeCnBulletVector(aimedLine?Object.fromEntries(
    poseAxes.map(axis=>[axis,f32(point.position[axis]-position[axis])])):rotate({x:0,y:0,z:1}));
  return {policy:reference.policy,sourceSnapshotId,initialDistanceMeters:reference.initialDistanceMeters,
    emitterOwner:{kind:'pet',...structuredClone(frame)},movementOwnerFrame,targetPoint:structuredClone(point),position,direction,conditionTargets:{}};
}

function resolveCnPetRingPose({request,definition,reference,sourceSnapshotId,petFrame}){
  const s=request.shooter,p=definition?.initialMovement,bone=request.nativePetLaunchPose,point=reference.targetPoint;
  const emission=request.shooterEmission?.ring,local=emission?.localPoint;
  const track=p?.bulletMoveType?.rawValue===2&&p.bulletTargetType?.rawValue===1&&p.horizontal===false&&p.forceToDecoyTarget===false;
  const freeSpace=move=>move?.baseShooter===false&&move.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue===0;
  const targets=(definition?.branches??[]).flatMap(branch=>branch.conditions.map((condition,index)=>({branchIndex:branch.index,index,condition})))
    .filter(({condition})=>condition.conditionType?.rawValue===7);
  const angle=s?.ringShootDataConfig?.fields?.angleOfCenter;
  if(!bone?.fixedRootAndBoneDuringCast||s.shotLayoutType?.rawValue!==4||s.bindBone!==true||s.boneNameVS?.value!==bone.boneName||
      s.followBinePos!==true||s.isBakeBones!==false||s.worldCenter!==false||s.positionType?.rawValue!==0||s.lookAtType?.rawValue!==0||s.horizontalY!==false||
      !track||!freeSpace(p)||!point?.selectable||!point.alive||request.nativePetLockTargetId!==point.id||!Number.isFinite(angle)||
      emission?.policy!=='seeded-per-emitter-local-ring-reference'||local?.z!==0||!targets.length||
      targets.some(({condition:c})=>c.realTarget!==false||c.useBulletTarget!==false||![0,1].includes(c.targePosDistanceType?.rawValue))||
      definition.branches.some(branch=>branch.actions.some(action=>action.actionType===4&&
        (!freeSpace(action.movement)||action.movement.bulletMoveType?.rawValue!==0||action.movement.bulletTargetType?.rawValue!==0)))||
      !poseAxes.every(axis=>s.boneOffsetPosition?.[axis]===0&&[bone.boneLocalPosition?.[axis],local?.[axis],s.shootDir?.[axis],s.shootOffset?.[axis],point.position?.[axis]]
        .every(Number.isFinite)))return null;
  const bonePosition=transformCnBulletFrameOffset(petFrame,bone.boneLocalPosition);
  const origin=transformCnBulletFrameOffset({position:bonePosition,rotationEuler:petFrame.rotationEuler},s.shootOffset);
  const rotate=vector=>rotateSourceVector(rotateSourceVector(vector,s.shootDir),petFrame.rotationEuler);
  const offset=rotate(local),localDirection=ringForward(local,angle);
  return {policy:reference.policy,sourceSnapshotId,initialDistanceMeters:reference.initialDistanceMeters,
    emitterOwner:{kind:'pet',...petFrame},movementOwnerFrame:petFrame,targetPoint:structuredClone(point),
    position:Object.fromEntries(poseAxes.map(axis=>[axis,f32(origin[axis]+offset[axis])])),direction:normalizeCnBulletVector(rotate(localDirection)),
    conditionTargets:Object.fromEntries(targets.map(({branchIndex,index,condition})=>[`${branchIndex}:${index}`,transformCnBulletFrameOffset(petFrame,condition.offset)]))};
}

function resolveCnPetChildShooterPose({request,definition,reference,sourceSnapshotId}){
  const parent=request.nativePetParentShootFrame,owner=request.nativePetBulletOwnerFrame;
  const s=request.shooter,layout=s?.shotLayoutType?.rawValue,point=reference.targetPoint;
  const rayPlane=reference.groundHeight,rotation=definition?.initialRotation;
  const motions=[definition?.initialMovement,...(definition?.branches??[]).flatMap(branch=>branch.actions)
    .filter(action=>action.actionType===4).map(action=>action.movement)];
  const rangeTarget=!!point?.id&&request.nativePetRangeLineageTargetId===point.id;
  const inheritsBossLock=!!point?.id&&parent?.lockTargetId===point.id;
  const ownerDistance=definition?.branches?.some(branch=>branch.conditions.some(condition=>
    condition.conditionType?.rawValue===7&&condition.realTarget===false&&condition.useBulletTarget===false));
  const skillOwner=request.nativePetSkillOwnerFrame;
  const geometry=definition?.collision?.geometry;
  // A zero-offset sphere does not read the visual spin. A local movement or
  // removal condition may read its position, but no child may inherit that spin.
  const independentSpin=rangeTarget&&rotation?.angularSpeedType?.rawValue===0&&Number.isFinite(rotation.angularSpeed)&&
    geometry?.collisionType?.rawValue===1&&poseAxes.every(axis=>geometry.colliderOffset?.[axis]===0)&&
    definition.branches.every(branch=>branch.conditions.every(c=>[3,5,7,12,13].includes(c.conditionType?.rawValue))&&
      branch.actions.every(action=>[2,4,7,11].includes(action.actionType)));
  const creator=rangeTarget?request.nativePetCreatorFrame:null;
  const poseValid=pose=>poseAxes.every(axis=>Number.isFinite(pose?.position?.[axis])&&Number.isFinite(pose?.rotationEuler?.[axis]));
  if(!parent||parent.bulletInstanceId!==request.parentBulletInstanceId||parent.actorId!==request.actorId||
      parent.petInstanceId!==request.nativePetInstanceId||parent.castId!==request.nativePetCastId||parent.sourceSnapshotId!==sourceSnapshotId||
      !Number.isSafeInteger(parent.timeMs)||parent.timeMs>request.requestTimeMs||!poseValid(parent.current)||!poseValid(parent.transform)||!poseValid(owner)||
      ownerDistance&&(!poseValid(skillOwner)||skillOwner.instanceId!==request.nativePetInstanceId||skillOwner.sourceSnapshotId!==sourceSnapshotId)||
      !point?.alive||!point.selectable||!Number.isFinite(rayPlane)||!isCnBulletShootSourceSupported(s)||
      ![1,3,4].includes(layout)||s.bindBone!==false||s.worldCenter!==false||s.lookAtType?.rawValue!==0||
      typeof s.horizontalY!=='boolean'||layout!==1&&s.horizontalY||s.isLocalRotation!==false||
      !([0,1].includes(s.positionType?.rawValue)||rangeTarget&&s.positionType?.rawValue===3&&point.hitPoint)||
      !poseAxes.every(axis=>Number.isFinite(s.shootDir?.[axis])&&Number.isFinite(s.shootOffset?.[axis]))||
      rotation?.bulletRotateTargetType?.rawValue!==0||rotation.angularSpeedType?.rawValue!==0||rotation.angularSpeed!==0&&!independentSpin||
      !motions.every(move=>([0,2].includes(move?.bulletMoveType?.rawValue)||rangeTarget&&move?.bulletMoveType?.rawValue===3)&&
        (move.bulletTargetType?.rawValue===0||move.bulletTargetType?.rawValue===1&&(move.bulletMoveType.rawValue===0||rangeTarget||ownerDistance||inheritsBossLock)||
         creator&&move.bulletTargetType?.rawValue===3)&&
        move.baseShooter===false&&move.followMainControl!==true&&[0,3].includes(move.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue)))return null;
  let local=s.shootOffset;
  if([1,3].includes(s.positionType.rawValue)&&parent.lockTargetId===point.id){
    const target=s.positionType.rawValue===3?point.hitPoint:point.position;
    const relative=Object.fromEntries(poseAxes.map(axis=>[axis,f32(f32(target[axis]+local[axis])-parent.transform.position[axis])]));
    local=rotateSourceVector(relative,parent.transform.rotationEuler,true);
  }
  const origin=transformCnBulletFrameOffset(parent.current,local);
  const rotate=vector=>rotateSourceVector(rotateSourceVector(vector,s.shootDir),parent.current.rotationEuler);
  let spread,forward={x:0,y:0,z:1},slotRotate=vector=>vector;
  if(layout===1){
    const slot=request.shootSlotId;
    if(!Number.isSafeInteger(slot)||slot<0||slot>=s.bulletCount||!Number.isFinite(s.horDistance))return null;
    spread={x:f32((slot-(s.bulletCount-1)/2)*s.horDistance),y:0,z:0};
  }else if(layout===3){
    const circular=resolveCnCircularShotSlot(s,request.shootSlotId);
    if(!circular)return null;
    spread=circular.spread;
    slotRotate=circular.rotate;
  }else{
    const draw=request.shooterEmission?.ring;
    if(draw?.policy!=='seeded-per-emitter-local-ring-reference'||draw.localPoint?.z!==0||
      !poseAxes.every(axis=>Number.isFinite(draw.localPoint[axis])))return null;
    spread=draw.localPoint;
    forward=ringForward(spread,s.ringShootDataConfig.fields.angleOfCenter);
  }
  const offset=rotate(spread),rotateSlot=vector=>rotate(slotRotate(vector)),shotDirection=rotateSlot(forward);
  const preserveRotation=layout===3||layout===1&&(rangeTarget||s.shootDir.z!==0||parent.current.rotationEuler.z!==0||
    parent.current.rotationEuler.x!==0&&s.shootDir.y!==0);
  const sourceRotation=preserveRotation?sourceRotationEuler(rotateSlot,normalizeCnBulletVector(shotDirection)):null;
  if(s.horizontalY)shotDirection.y=0;
  const direction=normalizeCnBulletVector(shotDirection);
  return {policy:reference.policy,sourceSnapshotId,initialDistanceMeters:reference.initialDistanceMeters,
    emitterOwner:{kind:'bullet',...parent},movementOwnerFrame:owner,targetPoint:structuredClone(point),
    ...(creator?{creatorTarget:{...creator,actorId:request.actorId}}:{}),
    ...(rangeTarget&&point.hitPoint?{nativeLockPoint:structuredClone(point.hitPoint)}:{}),
    ...(independentSpin?{visualSpinNotEvaluated:true}:{}),
    nativeDescendantPose:true,groundHeight:rayPlane,groundPolicy:'source-bullet-ground-decorator-plane-reference',
    position:Object.fromEntries(poseAxes.map(axis=>[axis,f32(origin[axis]+offset[axis])])),
    direction,rotationEuler:sourceRotation?(s.horizontalY?{x:0,y:sourceRotation.y,z:0}:sourceRotation):cnBulletFacingEuler(direction),
    conditionTargets:ownerDistance?captureOwnerDistancePoints(definition,skillOwner):{}};
}

function resolveParentShooterPose({request,definition,reference,sourceSnapshotId}) {
  const frame=request.parentShootFrame,s=request.shooter,p=definition?.initialMovement,
    born=s?.bullets?.[request.bornIndex]?.fields,point=reference.targetPoint;
  if(frame?.policy!=='native-parent-bullet-fixed-line-frame-reference'||frame.bulletInstanceId!==request.parentBulletInstanceId||
      !request.actorId||!request.actionId||frame.actorId!==request.actorId||frame.actionId!==request.actionId||
      frame.sourceSnapshotId!==sourceSnapshotId||frame.timeMs!==request.requestTimeMs||
      point?.policy!=='declared-stationary-enemy-point-reference'||point.alive!==true||point.selectable!==true||!point.id||
      JSON.stringify(frame.targetPoint)!==JSON.stringify(point)||
      !Number.isInteger(request.bornIndex)||born?.bulletId!==definition.bulletId||
      !isCnBulletShootSourceSupported(s)||s.bindBone!==false||s.worldCenter!==false||s.followBinePos!==false||
      s.positionType?.rawValue!==1||s.lookAtType?.rawValue!==0||s.horizontalY!==false||s.shotLayoutType?.rawValue!==2||
      s.bullets.some(b=>b.fields.delayTime!==0)||s.shootDir?.z!==0||frame.rotationEuler?.z!==0||
      !Number.isFinite(f32(s.radius))||s.radius<0||!Number.isFinite(f32(s.angle))||
      p?.bulletMoveType?.rawValue!==2||![0,1].includes(p.bulletTargetType?.rawValue)||p.horizontal!==false||p.baseShooter!==false||
      p.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue!==0||typeof p.forceToDecoyTarget!=='boolean'||
      definition.branches.some(b=>b.conditions.some(c=>c.conditionType?.rawValue===7))||
      definition.branches.flatMap(b=>b.actions).filter(a=>a.actionType===4).some(a=>a.movement?.bulletMoveType?.rawValue!==2||
        ![0,1].includes(a.movement.bulletTargetType?.rawValue)||a.movement.horizontal!==false||a.movement.baseShooter!==false||
        a.movement.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue!==0||typeof a.movement.forceToDecoyTarget!=='boolean'))return null;
  if(!poseAxes.every(k=>[frame.position?.[k],frame.transformPosition?.[k],frame.rotationEuler?.[k],point.position?.[k],s.shootDir?.[k],s.shootOffset?.[k],p.shooterOffset?.[k]]
      .every(v=>Number.isFinite(v)&&Number.isFinite(f32(v)))))throw new Error('CN parent shooter frame is incomplete');
  // GetBulletShootMatrix uses the parent's last entity Transform for the
  // target inverse, while BulletShootOwner uses current curPos/curRotation.
  const targetOffset=Object.fromEntries(poseAxes.map(k=>[k,f32(f32(point.position[k])+f32(s.shootOffset[k])-f32(frame.transformPosition[k]))])),
    local=rotateSourceVector(targetOffset,frame.rotationEuler,true),
    origin=transformCnBulletFrameOffset({position:frame.position,rotationEuler:frame.rotationEuler},local),
    sector=resolveCnSectorSlot(s,born.shootSlotId),
    rotate=v=>rotateSourceVector(rotateSourceVector(v,s.shootDir),frame.rotationEuler),offset=rotate(sector.offset),
    direction=normalizeCnBulletVector(rotate(sector.direction));
  return {policy:reference.policy,sourceSnapshotId,initialDistanceMeters:reference.initialDistanceMeters,
    emitterOwner:{kind:'bullet',...structuredClone(frame)},movementOwnerFrame:{position:structuredClone(frame.transformPosition),rotationEuler:structuredClone(frame.rotationEuler)},
    targetPoint:structuredClone(point),position:Object.fromEntries(poseAxes.map(k=>[k,f32(origin[k]+offset[k])])),direction,conditionTargets:{}};
}

// BulletShootOwner: bindBone=false / Self / no LookAt uses owner TRS times
// shootOffset + Euler(shootDir). The declared stationary owner frame has unit
// scale; single-shot zero-radius layouts need no bone or spread transform.
export function resolveCnStaticShooterPose({request,definition,reference,sourceSnapshotId}) {
  if(reference==null)return null;
  if(reference.policy!=='stationary-owner-local-unit-scale-reference'||reference.sourceSnapshotId!==sourceSnapshotId||
      !Number.isFinite(reference.initialDistanceMeters)||reference.initialDistanceMeters<=0)
    throw new Error('CN static shooter requires an explicit current owner-frame reference');
  const petBatch=request.nativePetContactPolicy==='stationary-assumed-contact-reference';
  if(petBatch&&request.nativePetLaunchPose?.policy===CN_PET_ANIMATED_SHOOT_REFERENCE)
    return resolveCnPetAnimatedShooterPose({request,definition,reference,sourceSnapshotId});
  if(petBatch&&request.parentBulletInstanceId)return resolveCnPetChildShooterPose({request,definition,reference,sourceSnapshotId});
  if(request.nativePetInstanceId&&!petBatch)return resolveCnPetBoneShooterPose({request,definition,reference,sourceSnapshotId});
  const petFrame=petBatch?request.nativePetPlacement:null;
  if(petBatch&&(!petFrame||petFrame.sourceSnapshotId!==sourceSnapshotId||petFrame.instanceId!==request.nativePetInstanceId||
      petFrame.actorId!==request.actorId||request.parentBulletInstanceId))return null;
  if(petFrame&&request.nativePetLaunchPose){
    const ringPose=resolveCnPetRingPose({request,definition,reference,sourceSnapshotId,petFrame});
    if(ringPose)return ringPose;
  }
  if(request.parentBulletInstanceId)return resolveParentShooterPose({request,definition,reference,sourceSnapshotId});
  const s=request.shooter,p=definition?.initialMovement;
  const targets=(definition?.branches??[]).flatMap(branch=>branch.conditions.map((condition,index)=>({branchIndex:branch.index,index,condition})))
    .filter(entry=>entry.condition.conditionType?.rawValue===7);
  const creator=petBatch?null:reference.creatorTarget,creatorBound=creator?.policy==='source-stationary-creator-collider-reference'&&
    creator.sourceSnapshotId===sourceSnapshotId&&creator.actorId===request.actorId&&creator.colliderIndex===0&&creator.geometryObserved===false&&
    ['x','y','z'].every(axis=>Number.isFinite(creator.localCenter?.[axis]));
  const initialTrack=p?.bulletMoveType?.rawValue===2&&p.horizontal===false&&p.forceToDecoyTarget===false&&
    (p.bulletTargetType?.rawValue===1&&definition?.branches?.some(branch=>branch.actions.some(action=>action.actionType===6))||
      p.bulletTargetType?.rawValue===3&&creatorBound);
  const changes=(definition?.branches??[]).flatMap(branch=>branch.actions).filter(action=>action.actionType===4).map(action=>action.movement);
  if(petFrame){
    const rootPose=resolveCnPetRootShooterPose({request,definition,reference,sourceSnapshotId,petFrame,targets,changes});
    if(rootPose)return rootPose;
  }
  const sourceLineSpeed=p?.speedType?.rawValue===0?Number.isFinite(Math.fround(p.speed)):
    p?.speedType?.rawValue===1&&Array.isArray(p.speedCurve?.fields?.keys)&&p.speedCurve.fields.keys.length>0;
  const delayedTrack=p?.bulletMoveType?.rawValue===0&&p.bulletTargetType?.rawValue===0&&sourceLineSpeed&&
    changes.length>0&&changes.every(move=>move?.bulletMoveType?.rawValue===2&&
      (move.bulletTargetType?.rawValue===1||move.bulletTargetType?.rawValue===3&&creatorBound)&&
      move.horizontal===false&&move.baseShooter===false&&move.forceToDecoyTarget===false&&
      move.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue===0);
  const track=initialTrack||delayedTrack;
  const independentFrame=request.independentOwnerFrame;
  const independentBound=independentFrame?.policy==='native-stationary-independent-owner-frame-reference'&&
    independentFrame.instanceId===request.independentInstanceId&&independentFrame.actorId===request.actorId&&independentFrame.sourceSnapshotId===sourceSnapshotId;
  if((!targets.length&&!track)||targets.some(({condition:c})=>c.realTarget!==false||petBatch&&c.useBulletTarget||
      !(petBatch?[0,1]:[0]).includes(c.targePosDistanceType?.rawValue))||
      (request.independentInstanceId&&!independentBound)||request.parentBulletInstanceId||s?.bindBone!==false||s.worldCenter!==false||
      s.positionType?.rawValue!==0||s.lookAtType?.rawValue!==0||s.horizontalY!==false||
      ![1,2].includes(s.shotLayoutType?.rawValue)||s.bulletCount!==1||s.radius!==0||
      s.shootDir?.z!==0||(!track&&(p?.bulletMoveType?.rawValue!==0||p.bulletTargetType?.rawValue!==0))||
      p.baseShooter!==false||p.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue!==0)return null;
  const axes=['x','y','z'];
  if(![s.shootDir.x,s.shootDir.y,...axes.map(axis=>s.shootOffset?.[axis]),...targets.flatMap(({condition})=>axes.map(axis=>condition.offset?.[axis]))]
      .every(value=>typeof value==='number'&&Number.isFinite(Math.fround(value))))throw new Error('CN shooter source pose is incomplete');
  const f=Math.fround,radians=f(f(s.shootDir.x)*f(Math.PI/180)),yaw=f(f(s.shootDir.y)*f(Math.PI/180));
  const trackingParameters=delayedTrack?changes:[p];
  const needsEnemy=track&&trackingParameters.some(move=>move.bulletTargetType?.rawValue===1);
  if(track&&(needsEnemy&&(reference.targetPoint?.policy!=='declared-stationary-enemy-point-reference'||!reference.targetPoint.id||
      reference.targetPoint.alive!==true||reference.targetPoint.selectable!==true||
      !axes.every(axis=>Number.isFinite(reference.targetPoint.position?.[axis])))||
      trackingParameters.some(move=>!axes.every(axis=>Number.isFinite(move.shooterOffset?.[axis])))))
    throw new Error('CN source tracking pose requires its declared target point and fallback offset');
  const direction={x:f(Math.sin(yaw)*Math.cos(radians)),y:f(-Math.sin(radians)),z:f(Math.cos(yaw)*Math.cos(radians))};
  return {policy:reference.policy,sourceSnapshotId,initialDistanceMeters:reference.initialDistanceMeters,
    ...(independentBound?{emitterOwner:{kind:'independent',...independentFrame}}:{}),
    ...(petFrame?{emitterOwner:{kind:'pet',...petFrame},movementOwnerFrame:petFrame}:{}),
    ...(track&&reference.targetPoint?{targetPoint:structuredClone(reference.targetPoint)}:{}),
    ...(track&&trackingParameters.some(move=>move.bulletTargetType.rawValue===3)?
      {creatorTarget:{...structuredClone(creator),position:structuredClone(creator.localCenter)}}:{}),
    position:petFrame?transformCnBulletFrameOffset(petFrame,s.shootOffset):Object.fromEntries(axes.map(axis=>[axis,f(s.shootOffset[axis])])),
    // Native Quaternion.Euler applies Z, X, Y. Roll remains excluded; yaw
    // rotates the pitched forward vector in the declared stationary frame.
    direction:petFrame?rotateSourceVector(direction,petFrame.rotationEuler):direction,
    conditionTargets:Object.fromEntries(targets.map(({branchIndex,index,condition})=>[`${branchIndex}:${index}`,
      petFrame?transformCnBulletFrameOffset(petFrame,condition.offset):Object.fromEntries(axes.map(axis=>[axis,f(condition.offset[axis])]))]))};
}

export function isCnBulletShootSourceSupported(source,{linked=false}={}) {
  if(source?.shotLayoutType?.rawValue===4){
    const r=source.ringShootDataConfig?.fields,integer=v=>Number.isSafeInteger(v)&&v>=0&&v<=2147483647;
    return !linked&&source.linkBulletId===0&&source.buildLink!==true&&!!r&&[0,1].includes(r.shotMode?.rawValue)&&
      integer(r.shotTimeInterval)&&(r.shotMode.rawValue!==0||r.shotTimeInterval>0)&&integer(r.shotTotalTime)&&
      integer(r.shotRoundCount)&&integer(r.shotOnceBulletCount)&&Number.isSafeInteger(r.pointLifeTime)&&
      r.pointLifeTime>=-2147483648&&r.pointLifeTime<=2147483647&&Number.isSafeInteger(r.bulletId)&&r.bulletId>0&&
      ['outerRadius','innerRadius','startAngle','endAngle','angleOfCenter','pointMinDistance'].every(k=>Number.isFinite(f32(r[k])))&&
      r.innerRadius>=0&&r.outerRadius>=r.innerRadius&&r.pointMinDistance>0;
  }
  // Parallel/Sector/Circular all emit one born record for each admitted slot.
  // Their spatial transforms remain the birth policy's responsibility.
  const sourceLink=linked?source?.buildLink===true&&Number.isSafeInteger(source.linkBulletId)&&source.linkBulletId>0:
    source?.linkBulletId===0&&source.buildLink!==true;
  return !!source&&[1,2,3].includes(source.shotLayoutType?.rawValue)&&sourceLink&&
    Number.isSafeInteger(source.bulletCount)&&source.bulletCount>0&&
    Array.isArray(source.bullets)&&source.bullets.length===source.bulletCount&&source.bullets.some(b=>b.fields?.bulletId>0)&&source.bullets.every(b=>
      Number.isSafeInteger(b.fields?.bulletId)&&b.fields.bulletId>=0&&
      Number.isSafeInteger(b.fields.delayTime)&&b.fields.delayTime>=0&&b.fields.delayTime<=2147483647&&
      Number.isSafeInteger(b.fields.shootSlotId)&&b.fields.shootSlotId>=-2147483648&&b.fields.shootSlotId<=2147483647);
}

// Ring ignores the ordinary born array (which may contain bulletId=0).
export function getCnBulletShootBorn(source,index){
  if(index===-1&&source?.buildLink===true)return {bulletId:source.linkBulletId,shootSlotId:null,delayTime:0};
  return source?.shotLayoutType?.rawValue===4?{bulletId:source.ringShootDataConfig?.fields?.bulletId,shootSlotId:null,delayTime:0}:
    (index==null?source?.bullets?.find(b=>b.fields?.bulletId>0):source?.bullets?.[index])?.fields;
}
export function getCnBulletShootEmissionId(request,shot){
  if(shot.bornIndex===-1)return `${request.id}:link`;
  return request.shooter.shotLayoutType.rawValue===4?`${request.id}:ring-born:${shot.bornIndex}`:
    request.shooter.bulletCount===1?request.id:`${request.id}:born:${shot.bornIndex}`;
}
export function getCnBulletShootCounts(source){
  if(source.shotLayoutType.rawValue!==4){
    const liveSlots=source.bullets.filter(b=>b.fields.bulletId>0);
    return {bornCount:liveSlots.length,delayedBornCount:liveSlots.filter(b=>b.fields.delayTime>0).length};
  }
  const r=source.ringShootDataConfig.fields,rounds=Math.max(1,r.shotMode.rawValue===0?Math.trunc(r.shotTotalTime/r.shotTimeInterval):r.shotRoundCount);
  return {bornCount:rounds*r.shotOnceBulletCount,delayedBornCount:(rounds-1)*r.shotOnceBulletCount};
}

// Current RingBulletShoot, with an explicit local orthonormal frame and
// per-emitter reference RNG. Neither the actual world matrix nor Unity's
// globally shared Random state is claimed to have been observed.
function createCnRingShootState(source,reference){
  if(reference?.policy!=='seeded-per-emitter-local-ring-reference'||!Number.isSafeInteger(reference.seed)||reference.seed<0||reference.seed>0xffffffff||
      reference.worldPoseObserved!==false||reference.randomStateObserved!==false)
    throw new Error('CN Ring requires an explicit local-frame and random-state reference');
  const f=f32,r=source.ringShootDataConfig.fields,rng=createDeterministicCriticalRandomSource({seed:reference.seed});
  const totalRounds=r.shotMode.rawValue===0?Math.trunc(r.shotTotalTime/r.shotTimeInterval):r.shotRoundCount;
  const cell=f(f(r.pointMinDistance)/f(Math.sqrt(2))),size=Math.min(30,100,Math.ceil(f(f(f(r.outerRadius)*2)/cell)));
  let roundCount=0,last=0,bornIndex=0,draws=0,points=[];
  const range=(lo,hi)=>{draws++;if(lo>hi)[lo,hi]=[hi,lo];const u=f(rng.nextInt(0x100000000)/0xffffffff);return f(f(lo)+f(f(f(hi)-f(lo))*u));};
  const key=p=>[Math.floor(f(f(p.x+f(r.outerRadius))/cell)),Math.floor(f(f(p.y+f(r.outerRadius))/cell))];
  const add=(grid,p)=>{const [x,y]=key(p);if(x>=0&&x<size&&y>=0&&y<size)grid.set(`${x}|${y}`,p);};
  const valid=(p,grid)=>{
    const radius=f(Math.sqrt(f(f(p.x*p.x)+f(p.y*p.y)))),angle=f(f(Math.atan2(p.y,p.x))*f(57.29578));
    if(radius<f(r.innerRadius)||radius>f(r.outerRadius)||angle<f(r.startAngle)||angle>f(r.endAngle))return false;
    const [x,y]=key(p),neighbours=Math.ceil(f(f(r.pointMinDistance)/cell));
    for(let i=Math.max(0,x-neighbours);i<=Math.min(size-1,x+neighbours);i++)for(let j=Math.max(0,y-neighbours);j<=Math.min(size-1,y+neighbours);j++){
      const old=grid.get(`${i}|${j}`);
      if(old&&f(f(old.x*old.x)+f(old.y*old.y))>=f(1e-10)&&distanceCnBulletPositions(p,old)<f(r.pointMinDistance))return false;
    }
    return true;
  };
  return {
    complete:()=>roundCount>=totalRounds,
    shot(current,fixedUpdates,initial=false){
      points=points.filter(p=>f(f(current-p.time)*1000)<=f(r.pointLifeTime));
      const elapsed=f(f(current-last)*1000);
      if(!initial&&(roundCount>=totalRounds||elapsed<f(r.shotTimeInterval)))return [];
      last=current;const roundIndex=roundCount++,grid=new Map(),used=new Set(),emitted=[];
      for(const p of points)add(grid,p.localPoint);
      for(let i=0;i<r.shotOnceBulletCount;i++){
        let angleIndex=0;for(let n=0;n<r.shotOnceBulletCount;n++)if(!used.has(n))angleIndex=n;
        const sector=f(f(f(r.endAngle)-f(r.startAngle))/f(r.shotOnceBulletCount));
        const lo=f(f(r.startAngle)+f(sector*f(angleIndex))),hi=f(f(r.startAngle)+f(sector*f(angleIndex+1)));
        let localPoint=null,attempts=0;
        while(attempts<30){
          attempts++;const radius=f(Math.sqrt(range(f(f(r.innerRadius)*f(r.innerRadius)),f(f(r.outerRadius)*f(r.outerRadius)))));
          const angle=f(range(lo,hi)*f(Math.PI/180)),candidate={x:f(radius*f(Math.cos(angle))),y:f(radius*f(Math.sin(angle))),z:0};
          if(valid(candidate,grid)){localPoint=candidate;break;}
        }
        if(!localPoint)break;
        points.push({time:current,localPoint});add(grid,localPoint);used.add(angleIndex);
        emitted.push({bornIndex:bornIndex++,bulletId:r.bulletId,shootSlotId:null,currentTimeSeconds:current,fixedUpdates,
          ring:{roundIndex,pointIndex:i,angleIndex,localPoint:{...localPoint},attempts,randomDraws:draws,
            intervalElapsedMs:elapsed,policy:reference.policy,seed:reference.seed,worldPoseObserved:false,randomStateObserved:false}});
      }
      return emitted;
    },
    snapshot:()=>({roundCount,totalRounds,actualBornCount:bornIndex,randomDraws:draws,
      points:structuredClone(points),policy:reference.policy,seed:reference.seed,worldPoseObserved:false,randomStateObserved:false}),
  };
}

// BulletShotAgent.Init 5906140, UpdateTime 59063e0; BulletShoot.Shot 5905860.
// Caller supplies the global timer and the skill owner's camp/entity scale.
// Animation speed, self hitstop and the parent action's End are not this clock.
export function createCnBulletShootAgent(source,{ringReference,linked=false}={}) {
  if(!isCnBulletShootSourceSupported(source,{linked}))throw new Error('CN bullet shooter source layout, count, link or born entries unsupported');
  const f=Math.fround,slots=new Set();
  const ring=source.shotLayoutType.rawValue===4?createCnRingShootState(source,ringReference):null;
  const complete=()=>ring?ring.complete():slots.size>=source.bulletCount;
  let current=0,remainder=0,timer=0,fixedUpdates=0,initialized=false;
  const shot=()=>{
    if(ring)return ring.shot(current,fixedUpdates);
    const emitted=[];
    if(slots.size>=source.bulletCount)return emitted;
    for(let bornIndex=0;bornIndex<source.bulletCount;bornIndex++) {
      const born=source.bullets[bornIndex].fields,threshold=f(f(born.delayTime)/f(1000));
      if(slots.has(born.shootSlotId)||current<threshold)continue;
      slots.add(born.shootSlotId);
      // Native BulletShoot consumes the slot before EntityManager.CreateBullet checks its ID.
      if(born.bulletId===0)continue;
      emitted.push({bornIndex,bulletId:born.bulletId,shootSlotId:born.shootSlotId,delayTimeMs:born.delayTime,
        thresholdSeconds:threshold,currentTimeSeconds:current,fixedUpdates});
    }
    return emitted;
  };
  return {
    init() {
      if(initialized)throw new Error('CN bullet shooter already initialized');
      initialized=true;return ring?ring.shot(current,fixedUpdates,true):shot();
    },
    advance({globalTimeSeconds,globalScale,ignoreGlobalTimeScale,canShoot,skillOwnerValid,fixedDeltaSeconds,maxFixedUpdateFrame,linkWaiting=false}) {
      if(!initialized)throw new Error('CN bullet shooter requires initialization');
      if(![globalTimeSeconds,globalScale].every(value=>Number.isFinite(f(value))&&value>=0)||
          [ignoreGlobalTimeScale,canShoot,skillOwnerValid].some(value=>typeof value!=='boolean'))
        throw new Error('CN bullet shooter requires explicit global timer, owner state and scale');
      if(complete()&&!linkWaiting||!canShoot||!skillOwnerValid)return {emitted:[],steps:0,ownerUpdateSkipped:true};
      const now=f(globalTimeSeconds);
      if(now<timer)throw new Error('CN bullet shooter global timer regressed');
      // LiteTimer.Update 1b98a32..1b98a69: zero is the reset sentinel. The
      // first successful manager update seeds it and contributes no delta.
      const delta=timer===0?0:f(now-timer);timer=now;
      const budget=advanceCnNativeFrameBudget({kind:'shooter',deltaSeconds:delta,remainderSeconds:remainder,
        entityScale:ignoreGlobalTimeScale?1:globalScale,fixedDeltaSeconds,maxFixedUpdateFrame});
      if(budget.steps>10000)throw new Error('CN bullet shooter update exceeds supported step count');
      remainder=budget.remainderSeconds;
      const emitted=[];
      for(let index=0;index<budget.steps;index++) {
        current=f(current+f(fixedDeltaSeconds));fixedUpdates++;
        emitted.push(...shot().map(item=>({...item,updateStepIndex:index})));
      }
      return {...budget,deltaSeconds:delta,emitted,ownerUpdateSkipped:false};
    },
    snapshot:()=>({currentTimeSeconds:current,remainderSeconds:remainder,timerSeconds:timer,fixedUpdates,
      shotSlots:[...slots],complete:complete(),...(ring?{ring:ring.snapshot()}:{})}),
  };
}
