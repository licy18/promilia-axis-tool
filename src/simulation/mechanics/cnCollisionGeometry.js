import {qFromFloat,qFromInt,qMul,qDiv,qToNumber} from './verifiedCombatFormulaRuntime';
import {distanceCnBulletPositions,normalizeCnBulletVector} from './cnBulletSteering';
import {transformCnBulletFrameOffset} from './cnBulletShootClock';
const f=Math.fround;
const vector=v=>v&&['x','y','z'].every(k=>typeof v[k]==='number'&&Number.isFinite(f(v[k])));
const add=(a,b)=>f(f(a)+f(b));
const mul=(a,b)=>f(f(a)*f(b));

function emptyRegisteredItemContact(source){
  const shape=source?.nativeElf?.friendlyCollisionSource;
  if(source?.nativeElf?.agent==='ElfItem'&&shape?.policy==='source-registered-prefab-empty-reference'&&
      shape.colliderCount===0&&Array.isArray(shape.registeredColliderIds)&&shape.registeredColliderIds.length===0)
    return {overlaps:false,policy:shape.policy,registeredColliderCount:0,geometryObserved:false};
  return null;
}

export function createCnStandingHeroCapsule(collider){
  const shape=String(collider?.colliderList).split('|')[0].split('#').map(Number);
  if(shape.length!==5||shape.some(value=>!Number.isFinite(value))||shape[3]<=0||shape[4]<2*shape[3])
    throw new Error('静止英雄需要当前单位的真实胶囊来源');
  const [x,y,z,radius,height]=shape.map(f);
  return {radius,height,rootTransformOffset:{x,y:f(y-f(height*.5)),z},
    pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1}}};
}

export function projectCnContactCapsules({capsules,position,rotation,scale=1}){
  const axes=['x','y','z'];
  return capsules.map(capsule=>{
    const half=mul(Math.max(0,capsule.height*.5-capsule.radius),scale);
    const endpoint=sign=>{
      const centered=Object.fromEntries(axes.map((axis,index)=>[axis,
        add(mul(capsule.center[axis],scale),index===capsule.axis?mul(sign,half):0)]));
      const world=rotate(centered,rotation);
      return Object.fromEntries(axes.map(axis=>[axis,add(position[axis],world[axis])]));
    };
    return {start:endpoint(-1),end:endpoint(1),radius:mul(capsule.radius,scale)};
  });
}

export function intersectsCnContactSphere({center,radius},capsules){
  const axes=['x','y','z'];
  const dot=(a,b)=>axes.reduce((sum,axis)=>add(sum,mul(a[axis],b[axis])),0);
  return capsules.some(capsule=>{
    const span=Object.fromEntries(axes.map(axis=>[axis,add(capsule.end[axis],-capsule.start[axis])]));
    const relative=Object.fromEntries(axes.map(axis=>[axis,add(center[axis],-capsule.start[axis])]));
    const lengthSquared=dot(span,span);
    const t=lengthSquared>0?f(Math.min(1,Math.max(0,dot(relative,span)/lengthSquared))):0;
    const delta=Object.fromEntries(axes.map(axis=>[axis,add(relative[axis],-mul(t,span[axis]))]));
    const limit=add(radius,capsule.radius);
    return dot(delta,delta)<=mul(limit,limit);
  });
}

export function queryCnBulletRangeCylinder({pose,point,eulerOffset,offset,radius,height}){
  if(!vector(pose?.position)||!vector(pose?.rotationEuler)||!vector(point)||!vector(eulerOffset)||!vector(offset)||
      ![radius,height].every(value=>Number.isFinite(f(value))&&value>=0))
    throw new Error('CN range cylinder requires source transform, dimensions and target position');
  const localFrame={position:{x:0,y:0,z:0},rotationEuler:eulerOffset};
  const center=transformCnBulletFrameOffset(pose,transformCnBulletFrameOffset(localFrame,offset));
  const axis=transformCnBulletFrameOffset({...pose,position:localFrame.position},
    transformCnBulletFrameOffset(localFrame,{x:0,y:0,z:1}));
  const x=add(point.x,-center.x),y=add(point.y,-center.y),z=add(point.z,-center.z);
  const axial=add(add(mul(x,axis.x),mul(y,axis.y)),mul(z,axis.z));
  const rx=add(x,-mul(axial,axis.x)),ry=add(y,-mul(axial,axis.y)),rz=add(z,-mul(axial,axis.z));
  const radial=f(Math.sqrt(add(add(mul(rx,rx),mul(ry,ry)),mul(rz,rz))));
  return {inside:Math.abs(axial)<=mul(height,.5)&&radial<=f(radius),center,axis,axial,radial};
}

function segmentCapsulesOverlap({start,span,radius},capsules,excludeInsideStart=false){
  const axes=['x','y','z'],dot=(a,b)=>axes.reduce((sum,k)=>sum+a[k]*b[k],0);
  const delta=(a,b)=>Object.fromEntries(axes.map(k=>[k,a[k]-b[k]]));
  const clamp=x=>Math.max(0,Math.min(1,x));
  const length=dot(span,span);
  if(length===0)return !excludeInsideStart&&intersectsCnContactSphere({center:start,radius},capsules);
  return capsules.some(capsule=>{
    if(excludeInsideStart&&intersectsCnContactSphere({center:start,radius:0},[capsule]))return false;
    const spine=delta(capsule.end,capsule.start),offset=delta(start,capsule.start);
    const squared=dot(spine,spine),over=dot(span,spine),along=dot(span,offset),axial=dot(spine,offset);
    const denominator=length*squared-over*over;
    let rayTime=denominator>1e-12?clamp((over*axial-along*squared)/denominator):0;
    const spineTime=squared>0?clamp((over*rayTime+axial)/squared):0;
    rayTime=clamp((over*spineTime-along)/length);
    const distance=axes.reduce((sum,k)=>sum+(offset[k]+span[k]*rayTime-spine[k]*spineTime)**2,0);
    return distance<=(capsule.radius+radius)**2;
  });
}

// Unity Physics.Raycast skips a collider containing the ray origin.
export function intersectsCnContactRay({origin,direction,maxDistance},capsules){
  if(!vector(origin)||!vector(direction)||!Number.isFinite(maxDistance)||maxDistance<0)
    throw new Error('CN ray contact requires a finite source ray');
  const unit=normalizeCnBulletVector(direction);
  const span=Object.fromEntries(['x','y','z'].map(k=>[k,unit[k]*maxDistance]));
  return segmentCapsulesOverlap({start:origin,span,radius:0},capsules,true);
}

export function intersectsCnSweptContactSphere({start,center,radius},capsules){
  if(!vector(start)||!vector(center)||!Number.isFinite(radius)||radius<=0)
    throw new Error('CN swept sphere contact requires actual prior and current poses');
  const span=Object.fromEntries(['x','y','z'].map(k=>[k,center[k]-start[k]]));
  return segmentCapsulesOverlap({start,span,radius},capsules);
}

export function createCnBulletSweptSphereVolume({radius,offset,initialPose}){
  let previousPosition=initialPose.position;
  let previousCenter=transformCnBulletFrameOffset(initialPose,offset);
  return (pose,shape)=>{
    const center=transformCnBulletFrameOffset(pose,shape?.offset??offset);
    // BulletHitParameter selects capsule overlap only after the projectile
    // position changes. A rotation in place updates the sphere immediately.
    const start=distanceCnBulletPositions(previousPosition,pose.position)>=f(1e-5)?previousCenter:center;
    previousPosition=pose.position;
    previousCenter=center;
    return {start,center,radius:shape?.radius??radius};
  };
}

export function intersectsCnFlatGroundSphere({start,center,radius},height){
  return Math.min(start.y,center.y)<=f(height+radius)&&Math.max(start.y,center.y)>=f(height-radius);
}

export function createCnFixedV2ContactArea({instruction,placement,groundHeight}){
  const fields=instruction.fields,lock=fields.lockType?.rawValue;
  const keys=fields.keyFrameDatas?.map(key=>key.fields);
  if(fields.injectType?.rawValue!==2||fields.positionType?.rawValue!==0||![1,4].includes(lock)||
      fields.verticalFollowTarget!==false||fields.useRaycast!==false||fields.preventRemote!==false||
      fields.detectCountStructs?.length||![0,1023].includes(fields.elementalType?.rawValue)||
      fields.toGround&&(fields.onGroundMinHeight!==0||fields.onGroundMaxHeight!==0||groundHeight!==0)||
      !keys?.length||keys[0].frame!==0||keys.some((key,index)=>!Number.isSafeInteger(key.frame)||
        index>0&&key.frame<=keys[index-1].frame||lock===4&&(key.angle!==keys[0].angle||!(key.angle<=0||key.angle>=360)))||
      !placement||!vector(placement.position)||!vector(placement.rotationEuler)||
      placement.rotationEuler.x!==0||placement.rotationEuler.z!==0)
    throw new Error('友方V2注入需要可解析的固定阵位球形或全角环形来源');
  const axes=['x','y','z'];
  const read=value=>Object.fromEntries(axes.map(axis=>{
    const component=value?.[axis];
    if(component?.fractionalBits!==16||!/^[-]?\d+$/.test(component._serializedValue))
      throw new Error('友方V2注入缺少关键帧Q16几何');
    return [axis,BigInt(component._serializedValue)];
  }));
  const frames=keys.map(key=>({frame:key.frame,position:read(key.position),size:read(key.size)}));
  if(frames.some(({size})=>size.x<0n||lock===4&&(size.y<=0n||size.z!==0n)))
    throw new Error('友方V2注入缺少受支持的范围尺寸');
  const yaw=placement.rotationEuler.y*Math.PI/360;
  const rotation={x:0,y:f(Math.sin(yaw)),z:0,w:f(Math.cos(yaw))};
  return frameIndex=>{
    const frame=frameIndex-instruction.startFrame;
    const nextIndex=frames.findIndex(key=>key.frame>frame);
    const before=frames.at(nextIndex<0?-1:nextIndex-1),next=frames[nextIndex];
    const ratio=next?qFromFloat(f((frame-before.frame)/(next.frame-before.frame))):0n;
    const interpolate=(key,axis)=>f(qToNumber(before[key][axis]+(next?qMul(next[key][axis]-before[key][axis],ratio):0n)));
    const offset=Object.fromEntries(axes.map(axis=>[axis,interpolate('position',axis)]));
    const worldOffset=rotate(offset,rotation);
    const center=Object.fromEntries(axes.map(axis=>[axis,add(placement.position[axis],worldOffset[axis])]));
    if(fields.toGround)center.y=add(groundHeight,offset.y);
    return {kind:lock===4?'ring':'sphere',center,radius:interpolate('size','x'),
      ...(lock===4?{halfHeight:mul(interpolate('size','y'),.5)}:{})};
  };
}

export function intersectsCnFixedV2ContactArea(area,capsules){
  if(area.kind==='sphere')return intersectsCnContactSphere(area,capsules);
  const {center,radius,halfHeight}=area;
  const bottom=add(center.y,-halfHeight),top=add(center.y,halfHeight);
  // CheckRingCollision uses a vertical capsule overlap followed by CastCylinder.
  // The latter checks collider bounds corners, with a strict radial comparison.
  return capsules.some(capsule=>{
    const {start,end,radius:targetRadius}=capsule;
    const minY=Math.min(start.y,end.y),maxY=Math.max(start.y,end.y);
    const distanceY=Math.max(0,add(bottom,-maxY),add(minY,-top));
    const x=add(start.x,-center.x),z=add(start.z,-center.z),limit=add(radius,targetRadius);
    if(add(add(mul(x,x),mul(z,z)),mul(distanceY,distanceY))>mul(limit,limit))return false;
    const hasCornerY=[add(minY,-targetRadius),add(maxY,targetRadius)].some(y=>y>=bottom&&y<=top);
    const cornerX=Math.abs(add(Math.abs(x),-targetRadius)),cornerZ=Math.abs(add(Math.abs(z),-targetRadius));
    return hasCornerY&&add(mul(cornerX,cornerX),mul(cornerZ,cornerZ))<mul(radius,radius);
  });
}

function registeredEntityCapsules({source,instance}){
  const scale=Math.fround(Number(source?.unit?.modelScale?.split('|')[0]));
  const capsules=source?.movementSource?.registeredCapsules?.filter(capsule=>capsule.enabled);
  if(!capsules?.length||!Number.isFinite(scale)||scale<=0||!vector(instance?.position)||!vector(instance?.forward)||
      capsules.some(capsule=>capsule.direction!==1||!vector(capsule.center)||!Number.isFinite(capsule.radius)||!Number.isFinite(capsule.height)))
    throw new Error('友方Enemy范围需要当前注册胶囊、单位缩放与实际实例姿态');
  const yaw=Math.atan2(instance.forward.x,instance.forward.z),rotation={x:0,y:Math.fround(Math.sin(yaw/2)),z:0,w:Math.fround(Math.cos(yaw/2))};
  const samples=capsules.map(capsule=>({radius:mul(capsule.radius,scale),height:mul(capsule.height,scale),
    rootTransformOffset:{x:mul(capsule.center.x,scale),y:mul(capsule.center.y-capsule.height*.5,scale),z:mul(capsule.center.z,scale)},
    pose:{position:{...instance.position},rotation}}));
  return {scale,capsules:samples};
}
export function queryCnRegisteredEntityBox({box,source,instance}){
  const result=registeredEntityCapsules({source,instance});
  return {...result,overlaps:result.capsules.some(capsule=>intersectsCnRecoverBallBoxCapsule({box,capsule})),geometryObserved:false};
}
export function queryCnRegisteredEntitySphere({sphere,source,instance}){
  if(!vector(sphere?.center)||!Number.isFinite(sphere.radius)||sphere.radius<0)throw new Error('NPC球形接触需要实际中心和半径');
  const result=registeredEntityCapsules({source,instance}),checks=result.capsules.map(capsule=>{
    const offset=rotate(capsule.rootTransformOffset,capsule.pose.rotation),position=capsule.pose.position;
    const x=add(position.x,offset.x),z=add(position.z,offset.z),bottom=add(position.y,offset.y);
    const y=Math.max(add(bottom,capsule.radius),Math.min(add(bottom,add(capsule.height,-capsule.radius)),sphere.center.y));
    const distanceSquared=['x','y','z'].reduce((sum,axis)=>add(sum,mul(({x,y,z}[axis]-sphere.center[axis]),({x,y,z}[axis]-sphere.center[axis]))),0);
    return {distanceSquared,overlaps:distanceSquared<=mul(add(sphere.radius,capsule.radius),add(sphere.radius,capsule.radius))};
  });
  return {...result,checks,overlaps:checks.some(check=>check.overlaps),geometryObserved:false};
}
export function queryCnRegisteredItemSphere({sphere,source,placement}){
  const empty=emptyRegisteredItemContact(source);if(empty)return empty;
  const shapes=source?.nativeCoffin?.friendlyCollisionSource?.boxes;
  if(!shapes?.length||!vector(sphere?.center)||!Number.isFinite(sphere.radius)||sphere.radius<0||
      placement?.policy!=='source-grounded-findpoint-candidate-envelope-reference')throw new Error('Item球形接触需要注册Box及来源查点候选');
  const ranges=[{min:placement.fallback,max:placement.fallback},...placement.authoredPoints.map(point=>({
    min:{x:point.x,y:placement.groundY,z:point.z},max:{x:point.x,y:placement.groundY,z:point.z}})),
    {min:{x:-placement.iterationRadius,y:placement.groundY,z:-placement.iterationRadius},max:{x:placement.iterationRadius,y:placement.groundY,z:placement.iterationRadius}}];
  const checks=ranges.map(range=>{
    const boxes=shapes.map(shape=>{
      let minimum=0,maximum=0;for(const axis of ['x','y','z']){
        const low=add(range.min[axis],shape.center[axis]),high=add(range.max[axis],shape.center[axis]),half=mul(shape.size[axis],.5),c=sphere.center[axis];
        const close=Math.max(low,Math.min(high,c)),near=Math.max(0,Math.abs(close-c)-half),far=Math.max(0,Math.abs(low-c)-half,Math.abs(high-c)-half);
        minimum=add(minimum,mul(near,near));maximum=add(maximum,mul(far,far));}
      return {allOverlap:maximum<=mul(sphere.radius,sphere.radius),allSeparated:minimum>mul(sphere.radius,sphere.radius)};
    });return {allOverlap:boxes.some(box=>box.allOverlap),allSeparated:boxes.every(box=>box.allSeparated)};
  });
  const overlaps=checks.every(check=>check.allOverlap);if(!overlaps&&!checks.every(check=>check.allSeparated))throw new Error('棺材查点候选跨球形友方范围边界，需要实际FindPoint结果');
  return {overlaps,checks,placement,geometryObserved:false,animatorPoseObserved:false};
}

// Current fixed owner frame and registered prefab rest Box. Prove contact
// for every native FindPoint candidate; a partially covered candidate range
// needs a real placement result, never a guessed centre or sphere collider.
export function queryCnRegisteredItemBox({box,source,placement}){
  const empty=emptyRegisteredItemContact(source);if(empty)return empty;
  const shapes=source?.nativeCoffin?.friendlyCollisionSource,identity=q=>q&&q.x===0&&q.y===0&&q.z===0&&Math.abs(q.w)===1;
  if(shapes?.policy!=='source-registered-prefab-box-rest-reference'||!shapes.boxes?.length||
      placement?.policy!=='source-grounded-findpoint-candidate-envelope-reference'||placement.groundPolicy!=='declared-flat-owner-plane-reference'||
      !vector(placement.min)||!vector(placement.max)||!vector(box?.size)||!vector(box.offset)||!vector(box.pose?.position)||
      !identity(box.pose.rotation)||box.pose.scale!==1||shapes.boxes.some(s=>s.shape!=='box'||!s.enabled||s.layer!==7||
        !vector(s.center)||!vector(s.size)||['x','y','z'].some(axis=>s.size[axis]<=0)))
    throw new Error('友方Item范围需要实际注册Box与静止平地查点候选参考');
  const axes=['x','y','z'],min={},max={};
  for(const axis of axes){const center=add(box.pose.position[axis],box.offset[axis]),half=mul(box.size[axis],.5);
    min[axis]=add(center,-half);max[axis]=add(center,half);}
  const checks=shapes.boxes.map(shape=>{
    const lower={},upper={},half={};for(const axis of axes){lower[axis]=add(placement.min[axis],shape.center[axis]);
      upper[axis]=add(placement.max[axis],shape.center[axis]);half[axis]=mul(shape.size[axis],.5);}
    return {colliderLocalId:shape.colliderLocalId,centerMin:lower,centerMax:upper,halfExtents:half,
      allOverlap:axes.every(axis=>add(lower[axis],half[axis])>=min[axis]&&add(upper[axis],-half[axis])<=max[axis]),
      allSeparated:axes.some(axis=>add(upper[axis],half[axis])<min[axis]||add(lower[axis],-half[axis])>max[axis])};
  });
  const overlaps=checks.some(check=>check.allOverlap);
  if(!overlaps&&!checks.every(check=>check.allSeparated))throw new Error('棺材查点候选跨友方范围边界，需要实际FindPoint结果');
  return {overlaps,policy:'source-all-findpoint-candidates-box-contact-reference',placement,checks,
    geometryObserved:false,animatorPoseObserved:false};
}

// DistanceExtensions.CollisionDistanceWith hit branch: largest registered
// self Bounds. The target ray hit is explicitly declared at the target point;
// no Boss radius or animated collider pose is invented.
export function queryCnSourceCapsuleBoundsDistance({source,position,forward,target,policy}){
  if(policy!=='declared-target-hit-point-source-self-bounds-reference'||!vector(position)||!vector(forward)||!vector(target))
    throw new Error('碰撞距离需要明确目标命中点和自身源Bounds参考');
  const capsules=source.movementSource?.registeredCapsules,scale=f(Number(source.unit.modelScale.split('|')[0]));
  const roots=capsules?.filter(c=>c.enabled&&c.isRoot&&c.direction===1);
  if(roots?.length!==1||!Number.isFinite(scale)||scale<=0)throw new Error('自身注册根胶囊来源不唯一');
  const root=roots[0],rootVolume=f(f(f(root.radius*2)*f(root.radius*2))*Math.max(root.height,root.radius*2));
  // Other registered capsule is a sphere; its rest-pose scale is unit.
  if(capsules.some(c=>c.enabled&&!c.isRoot&&(c.height!==c.radius*2||f((c.radius*2)**3)>=rootVolume)))
    throw new Error('最大注册Bounds需要其它形状的实际姿态');
  const radius=f(root.radius*scale),height=f(Math.max(root.height,root.radius*2)*scale),right={x:forward.z,y:0,z:-forward.x};
  const center={x:f(position.x+f(f(right.x*root.center.x+forward.x*root.center.z)*scale)),
    y:f(position.y+f(root.center.y*scale)),z:f(position.z+f(f(right.z*root.center.x+forward.z*root.center.z)*scale))};
  const half={x:radius,y:f(height/2),z:radius};
  const closest=Object.fromEntries(['x','y','z'].map(axis=>[axis,Math.max(f(center[axis]-half[axis]),Math.min(f(center[axis]+half[axis]),target[axis]))]));
  const distance=distanceCnBulletPositions(target,closest);
  return {distanceSquared:f(distance*distance),closestPoint:closest,center,halfExtents:half,
    sourceColliderLocalId:root.colliderLocalId,policy,geometryObserved:false,animatedPoseObserved:false};
}

// A declared eligible point is a reference world query, not NPC collider data.
export function queryCnStationaryTargetPoint({center,radius,target}){
  if(!vector(center)||!Number.isFinite(f(radius))||radius<0||target?.policy!=='declared-stationary-enemy-point-reference'||
      typeof target.id!=='string'||!target.id||!vector(target.position)||typeof target.alive!=='boolean'||typeof target.selectable!=='boolean')
    throw new Error('CN target sphere query requires an explicit stationary eligible point');
  const distance=distanceCnBulletPositions(center,target.position),ownerDistance=distanceCnBulletPositions({x:0,y:0,z:0},target.position);
  return {center:{...center},radius:f(radius),distance,targetPosition:{...target.position},
    candidates:target.alive&&target.selectable&&distance<=f(radius)?[{id:target.id,ownerDistanceRawQ16:qFromFloat(ownerDistance).toString()}]:[]};
}

// Native UpdateCollision samples its own clock before adding delta. A
// controller with a registered target body sweeps the current radius from
// the preceding collider centre to the newly rotated keyframed centre.
export function createCnBulletSphereContacts({geometry,target,initialSeconds,initialPose}) {
  const fixed=geometry?.bulletCollisionState?.rawValue===0;
  const body=target?.body,axes=['x','y','z'];
  const radiusValid=target?.shape==='point'?target.radius===0:target?.shape==='sphere'&&Number.isFinite(f(target.radius))&&target.radius>0;
  const keys=fixed&&geometry.keyBulletCollisionInfos?.length===0?
    [{time:0,radius:geometry.radius,offset:geometry.colliderOffset}]:geometry?.keyBulletCollisionInfos?.map(k=>k.fields);
  if(geometry?.collision!==true||geometry.collisionType?.rawValue!==1||![0,1].includes(geometry.bulletCollisionState?.rawValue)||
      fixed&&geometry.keyBulletCollisionInfos?.length!==0||
      !keys?.length||keys[0].time!==0||keys.some((k,i)=>!Number.isInteger(k.time)||k.time<0||i>0&&k.time<=keys[i-1].time||
        !Number.isFinite(f(k.radius))||k.radius<0||!vector(k.offset)||(body?k.radius===0:axes.some(axis=>k.offset[axis]!==0)))||
      !radiusValid||!target.targetId||!vector(target.center)||
      body&&(!body.capsules?.length||!vector(initialPose?.position)||!vector(initialPose?.rotationEuler)||!vector(geometry.colliderOffset))||
      !Number.isFinite(f(initialSeconds))||initialSeconds<0)
    throw new Error('CN sphere contact requires source keys, initial pose and stationary target');
  const capsules=body?projectCnContactCapsules({capsules:body.capsules,position:target.center,
    rotation:target.rotation,scale:body.modelScale}):null;
  const sweep=body?createCnBulletSweptSphereVolume({radius:geometry.radius,offset:geometry.colliderOffset,initialPose}):null;
  let time=f(initialSeconds);
  return ({position,rotationEuler,deltaSeconds})=>{
    if(!vector(position)||!Number.isFinite(deltaSeconds)||deltaSeconds<0) throw new Error('CN sphere contact requires resolved position and collision delta');
    const ms=mul(time,1000),right=keys.findIndex(k=>k.time>ms);
    const a=keys.at(right>0?right-1:-1),b=keys[right]??a;
    const t=right>0?f(Math.min(1,Math.max(0,f(f(ms-f(a.time))/f(b.time-a.time))))):0;
    const interpolate=(start,end)=>add(start,mul(f(end-start),t));
    const radius=interpolate(a.radius,b.radius),sampledTimeSeconds=time;
    const targetReady=!(Number.isFinite(target.availableAtMs)&&target.availableAtMs>0&&Number.isFinite(target.birthTimeMs)&&
      target.birthTimeMs+Math.round(sampledTimeSeconds*1000)<target.availableAtMs);
    time=add(time,deltaSeconds);
    if(!Number.isFinite(time))throw new Error('CN sphere contact overflow');
    if(sweep){
      const offset=Object.fromEntries(axes.map(axis=>[axis,interpolate(a.offset[axis],b.offset[axis])]));
      const volume=sweep({position,rotationEuler},{radius,offset});
      const overlaps=targetReady&&intersectsCnSweptContactSphere(volume,capsules);
      return {contacts:overlaps?[target.targetId]:[],...volume,position:{...position},offset,sampledTimeSeconds,nextTimeSeconds:time,
        method:'stationary-sphere-sweep-reference',targetBodyEnemyId:body.enemyId};
    }
    let distanceSquared=0;
    for(const axis of ['x','y','z']) {const d=add(position[axis],-target.center[axis]);distanceSquared=add(distanceSquared,mul(d,d));}
    const limit=add(radius,target.radius),overlaps=targetReady&&distanceSquared<=mul(limit,limit);
    if(!Number.isFinite(distanceSquared)) throw new Error('CN sphere contact overflow');
    return {contacts:overlaps?[target.targetId]:[],radius,position:{...position},sampledTimeSeconds,nextTimeSeconds:time,
      method:'stationary-sphere-overlap-reference',distanceSquared};
  };
}

function segmentBoxDistanceSquared(start,end,halfExtents){
  const axes=['x','y','z'],direction=Object.fromEntries(axes.map(axis=>[axis,end[axis]-start[axis]]));
  const cuts=[0,1];
  for(const axis of axes)if(direction[axis]!==0){
    for(const sign of [-1,1]){
      const t=(sign*halfExtents[axis]-start[axis])/direction[axis];
      if(t>0&&t<1)cuts.push(t);
    }
  }
  cuts.sort((a,b)=>a-b);
  const distanceAt=t=>axes.reduce((sum,axis)=>sum+
    Math.max(0,Math.abs(start[axis]+t*direction[axis])-halfExtents[axis])**2,0);
  let best=Infinity;
  for(let i=1;i<cuts.length;i++){
    const left=cuts[i-1],right=cuts[i],middle=(left+right)/2;
    let quadratic=0,linear=0;
    for(const axis of axes){
      const p=start[axis]+middle*direction[axis],half=halfExtents[axis];
      if(Math.abs(p)<=half)continue;
      quadratic+=direction[axis]**2;
      linear+=direction[axis]*(start[axis]-Math.sign(p)*half);
    }
    const t=quadratic>0?Math.max(left,Math.min(right,-linear/quadratic)):middle;
    best=Math.min(best,distanceAt(t));
  }
  return best;
}

// Native GetColliderRotation and CalculateSweptBoxWithMoveAxis on the fixed
// target pose. The overlap evaluates the selected point or registered body.
export function createCnBulletBoxContacts({geometry,target,initialSeconds,initialPose}){
  const axes=['x','y','z'];
  if(geometry?.collision!==true||geometry.collisionType?.rawValue!==0||geometry.bulletCollisionState?.rawValue!==0||
      geometry.keyBulletCollisionInfos?.length!==0||!vector(geometry.collisionSize)||!vector(geometry.colliderOffset)||
      !vector(geometry.colliderDir)||axes.some(axis=>geometry.collisionSize[axis]<=0||geometry.colliderDir[axis]!==0)||
      [geometry.freezeColliderRotX,geometry.freezeColliderRotY,geometry.freezeColliderRotZ].some(flag=>flag!==false)||
      typeof geometry.closeColliderCompensation!=='boolean'||target?.shape!=='point'||target.radius!==0||
      !target.targetId||!vector(target.center)||!Number.isFinite(f(initialSeconds))||initialSeconds<0)
    throw new Error('CN box contact requires a fixed forward collider and a declared stationary point');
  const extents=Object.fromEntries(axes.map(axis=>[axis,mul(geometry.collisionSize[axis],.5)]));
  const body=target.body;
  const capsules=body?projectCnContactCapsules({capsules:body.capsules,position:target.center,
    rotation:target.rotation,scale:body.modelScale}):[];
  const dot=(a,b)=>axes.reduce((sum,axis)=>add(sum,mul(a[axis],b[axis])),0);
  const transform=({position,direction,rotationEuler})=>{
    if(!vector(position)||!vector(direction))throw new Error('CN box contact requires the resolved bullet orientation');
    let forward=normalizeCnBulletVector(direction);
    if(forward.x===0&&forward.y===0&&forward.z===0)forward={x:0,y:0,z:1};
    const horizontal=f(Math.sqrt(add(mul(forward.x,forward.x),mul(forward.z,forward.z))));
    // Unity LookRotation uses the forward-only rotation when up is collinear.
    let right=horizontal===0?{x:1,y:0,z:0}:{x:f(forward.z/horizontal),y:0,z:f(-forward.x/horizontal)};
    let up={x:mul(forward.y,right.z),y:add(mul(forward.z,right.x),-mul(forward.x,right.z)),z:-mul(forward.y,right.x)};
    if(rotationEuler){
      const frame={position:{x:0,y:0,z:0},rotationEuler};
      right=transformCnBulletFrameOffset(frame,{x:1,y:0,z:0});
      up=transformCnBulletFrameOffset(frame,{x:0,y:1,z:0});
      forward=transformCnBulletFrameOffset(frame,{x:0,y:0,z:1});
    }
    const offset=geometry.colliderOffset;
    const center=Object.fromEntries(axes.map(axis=>[axis,add(position[axis],
      add(add(mul(right[axis],offset.x),mul(up[axis],offset.y)),mul(forward[axis],offset.z)))]));
    return {center,position,right,up,forward};
  };
  let previous=transform(initialPose),time=f(initialSeconds);
  return ({position,direction,rotationEuler,deltaSeconds})=>{
    if(!Number.isFinite(deltaSeconds)||deltaSeconds<0)throw new Error('CN box contact requires the actual collision update delta');
    const current=transform({position,direction,rotationEuler});
    const local=value=>({x:dot(current.right,value),y:dot(current.up,value),z:dot(current.forward,value)});
    let center=current.center,halfExtents=extents,swept=false;
    if(!geometry.closeColliderCompensation&&axes.some(axis=>position[axis]!==previous.position[axis])){
      const delta=Object.fromEntries(axes.map(axis=>[axis,add(center[axis],-previous.center[axis])]));
      const length=distanceCnBulletPositions(center,previous.center);
      if(length>=.001){
        const localAxis=normalizeCnBulletVector(local(delta));
        const absolute=Object.fromEntries(axes.map(axis=>[axis,Math.abs(localAxis[axis])]));
        const extra=add(length,-mul(2,dot(absolute,extents)));
        if(extra>0){
          const extension=mul(.5,extra);
          halfExtents=Object.fromEntries(axes.map(axis=>[axis,add(extents[axis],mul(extension,absolute[axis]))]));
          center=Object.fromEntries(axes.map(axis=>[axis,add(center[axis],-mul(f(delta[axis]/length),extension))]));
          swept=true;
        }
      }
    }
    const relative=position=>local(Object.fromEntries(axes.map(axis=>[axis,add(position[axis],-center[axis])])));
    const point=relative(target.center);
    const sampledTimeSeconds=time;
    const targetReady=!(Number.isFinite(target.availableAtMs)&&target.availableAtMs>0&&Number.isFinite(target.birthTimeMs)&&
      target.birthTimeMs+Math.round(sampledTimeSeconds*1000)<target.availableAtMs);
    const overlaps=targetReady&&(body?capsules.some(capsule=>
      segmentBoxDistanceSquared(relative(capsule.start),relative(capsule.end),halfExtents)<=capsule.radius**2):
      axes.every(axis=>Math.abs(point[axis])<=halfExtents[axis]));
    previous=current;
    time=add(time,deltaSeconds);
    return {contacts:overlaps?[target.targetId]:[],position:{...position},center,halfExtents,sampledTimeSeconds,nextTimeSeconds:time,
      method:'stationary-box-sweep-reference',swept,...(body?{targetBodyEnemyId:body.enemyId}:{})};
  };
}
function rotate(v,q) {
  const x=mul(q.x,2),y=mul(q.y,2),z=mul(q.z,2);
  const xx=mul(q.x,x),yy=mul(q.y,y),zz=mul(q.z,z),xy=mul(q.x,y),xz=mul(q.x,z),yz=mul(q.y,z);
  const wx=mul(q.w,x),wy=mul(q.w,y),wz=mul(q.w,z);
  return {x:add(add(mul(add(1,-add(yy,zz)),v.x),mul(add(xy,-wz),v.y)),mul(add(xz,wy),v.z)),
    y:add(add(mul(add(xy,wz),v.x),mul(add(1,-add(xx,zz)),v.y)),mul(add(yz,-wx),v.z)),
    z:add(add(mul(add(xz,-wy),v.x),mul(add(yz,wx),v.y)),mul(add(1,-add(xx,yy)),v.z))};
}

// MiShaRecoverBall.IsBoxIntersectWithCapsule: endpoints plus a segment/slab
// test against the box expanded by the movement capsule's world radius.
// Preserve this source algorithm; it is not a replacement PhysX query.
export function intersectsCnRecoverBallBoxCapsule({box,capsule}) {
  const pose=box?.pose,actor=capsule?.pose,radius=capsule?.radius,height=capsule?.height;
  const quaternion=q=>vector(q)&&Number.isFinite(f(q.w))&&Math.abs(q.x*q.x+q.y*q.y+q.z*q.z+q.w*q.w-1)<=1e-6;
  if(!vector(pose?.position)||!quaternion(pose?.rotation)||!Number.isFinite(f(pose.scale))||pose.scale<=0||
      !vector(box.size)||!vector(box.offset)||['x','y','z'].some(axis=>box.size[axis]<0)||
      !vector(actor?.position)||!quaternion(actor?.rotation)||!vector(capsule.rootTransformOffset)||
      !Number.isFinite(f(radius))||radius<0||!Number.isFinite(f(height))||height<2*radius)
    throw new Error('CN recovery-ball contact requires explicit source box, transforms and movement capsule');
  const axes=['x','y','z'],root=rotate(capsule.rootTransformOffset,actor.rotation);
  const origin=Object.fromEntries(axes.map(axis=>[axis,add(actor.position[axis],root[axis])]));
  const inverse={x:-pose.rotation.x,y:-pose.rotation.y,z:-pose.rotation.z,w:pose.rotation.w};
  const local=y=>{
    const point={...origin,y:add(origin.y,y)};
    const rotated=rotate(Object.fromEntries(axes.map(axis=>[axis,add(point[axis],-pose.position[axis])])),inverse);
    return Object.fromEntries(axes.map(axis=>[axis,add(f(rotated[axis]/f(pose.scale)),-box.offset[axis])]));
  };
  const a=local(radius),b=local(add(height,-radius));
  const half=Object.fromEntries(axes.map(axis=>[axis,add(mul(box.size[axis],.5),radius)]));
  const inside=p=>axes.every(axis=>Math.abs(p[axis])<=half[axis]);
  if(inside(a)||inside(b))return true;
  let enter=0,exit=1;
  for(const axis of axes){
    const direction=add(b[axis],-a[axis]),position=a[axis],extent=half[axis];
    if(Math.abs(direction)<f(1e-6)){
      if(position < -extent||position>extent)return false;
      continue;
    }
    const inverseDirection=f(1/direction);
    let first=mul(add(-extent,-position),inverseDirection),last=mul(add(extent,-position),inverseDirection);
    if(first>last)[first,last]=[last,first];
    enter=Math.max(enter,first);exit=Math.min(exit,last);if(enter>exit)return false;
  }
  return true;
}

function quatMul(a,b){
  return {
    x:add(add(mul(a.w,b.x),mul(a.x,b.w)),add(mul(a.y,b.z),-mul(a.z,b.y))),
    y:add(add(mul(a.w,b.y),-mul(a.x,b.z)),add(mul(a.y,b.w),mul(a.z,b.x))),
    z:add(add(mul(a.w,b.z),mul(a.x,b.y)),add(-mul(a.y,b.x),mul(a.z,b.w))),
    w:add(add(mul(a.w,b.w),-mul(a.x,b.x)),add(-mul(a.y,b.y),-mul(a.z,b.z))),
  };
}
function eulerY(degrees){
  const half=f(f(degrees)*f(Math.PI/360));
  return {x:0,y:f(Math.sin(half)),z:0,w:f(Math.cos(half))};
}
function normalizePoseQuaternion(q){
  if(!vector(q)||!Number.isFinite(f(q.w)))return null;
  const lenSq=q.x*q.x+q.y*q.y+q.z*q.z+q.w*q.w;
  if(Math.abs(lenSq-1)>1e-6)return null;
  return {x:f(q.x),y:f(q.y),z:f(q.z),w:f(q.w)};
}
function resolvePoseRotation(pose){
  if(pose?.rotation)return normalizePoseQuaternion(pose.rotation);
  if(vector(pose?.rotationEuler)&&pose.rotationEuler.x===0&&pose.rotationEuler.z===0)return eulerY(pose.rotationEuler.y);
  if(vector(pose?.forward)){
    const len=Math.hypot(pose.forward.x,pose.forward.z);
    if(len>1e-6)return eulerY(f(Math.atan2(pose.forward.x,pose.forward.z)*180/Math.PI));
  }
  return null;
}
function obbOverlapsObb(a,b){
  const axes=['x','y','z'],basis=q=>[rotate({x:1,y:0,z:0},q),rotate({x:0,y:1,z:0},q),rotate({x:0,y:0,z:1},q)];
  const dot=(u,v)=>u.x*v.x+u.y*v.y+u.z*v.z;
  const A=basis(a.rotation),B=basis(b.rotation);
  const aE=[a.halfExtents.x,a.halfExtents.y,a.halfExtents.z],bE=[b.halfExtents.x,b.halfExtents.y,b.halfExtents.z];
  const tWorld={x:b.center.x-a.center.x,y:b.center.y-a.center.y,z:b.center.z-a.center.z};
  const t=[dot(tWorld,A[0]),dot(tWorld,A[1]),dot(tWorld,A[2])];
  const R=[[0,0,0],[0,0,0],[0,0,0]],absR=[[0,0,0],[0,0,0],[0,0,0]];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){R[i][j]=dot(A[i],B[j]);absR[i][j]=Math.abs(R[i][j])+1e-6;}
  for(let i=0;i<3;i++)if(Math.abs(t[i])>aE[i]+bE[0]*absR[i][0]+bE[1]*absR[i][1]+bE[2]*absR[i][2])return false;
  for(let j=0;j<3;j++)if(Math.abs(t[0]*R[0][j]+t[1]*R[1][j]+t[2]*R[2][j])>bE[j]+aE[0]*absR[0][j]+aE[1]*absR[1][j]+aE[2]*absR[2][j])return false;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const i1=(i+1)%3,i2=(i+2)%3,j1=(j+1)%3,j2=(j+2)%3;
    const ra=aE[i1]*absR[i2][j]+aE[i2]*absR[i1][j];
    const rb=bE[j1]*absR[i][j2]+bE[j2]*absR[i][j1];
    if(Math.abs(t[i2]*R[i1][j]-t[i1]*R[i2][j])>ra+rb)return false;
  }
  return true;
}

// Native InjectToTargetKeyFrameBehavior.Update / GetLockTargets / GetCurrent*:
// linearly interpolates MyVector3 position, size, angle and vec3Param in Q16
// between authored keyframes, applies entity rotation + angle + vec3.x yaw.
export function sampleCnKeyFrameVolume({fields,localFrame,pose}){
  const lockType=fields?.lockType?.rawValue??fields?.lockType;
  const keys=fields?.keyFrameDatas?.map(k=>k.fields);
  const scale=pose?.scale??1;
  const q=resolvePoseRotation(pose);
  if(!keys?.length||keys.some((k,i)=>!Number.isSafeInteger(k?.frame)||k.frame<0||i>0&&k.frame<=keys[i-1].frame||
      !vector(k.position)||!vector(k.size)||!Number.isFinite(f(k.angle??0))))
    return {active:false,pending:true,reason:'keyframe-geometry-source-invalid'};
  if(!Number.isSafeInteger(localFrame))return {active:false,pending:true,reason:'local-frame-missing'};
  const firstFrame=keys[0].frame;
  if(localFrame<0||localFrame<firstFrame)return {active:false,pending:false,reason:'before-first-keyframe',localFrame,firstFrame};
  if(!vector(pose?.position)||!q||!Number.isFinite(f(scale))||scale<=0)
    return {active:false,pending:true,reason:'source-transform-missing'};
  if(fields.verticalFollowTarget&&!pose.verticalTargetOffsetRotation)
    return {active:false,pending:true,reason:'vertical-follow-target-unbound'};
  const verticalRot=pose.verticalTargetOffsetRotation?normalizePoseQuaternion(pose.verticalTargetOffsetRotation):{x:0,y:0,z:0,w:1};
  if(!verticalRot)return {active:false,pending:true,reason:'vertical-follow-rotation-invalid'};
  if(![0,1].includes(lockType))return {active:false,pending:true,reason:`unsupported-lock-type:${String(lockType)}`};
  const axes=['x','y','z'];
  const vec3Of=k=>vector(k.vecParam)?k.vecParam:vector(k.vec3Param)?k.vec3Param:{x:0,y:0,z:0};
  const varying=keys.length>1&&keys.some(k=>k.angle!==keys[0].angle||
    axes.some(a=>k.position[a]!==keys[0].position[a]||k.size[a]!==keys[0].size[a]||vec3Of(k)[a]!==vec3Of(keys[0])[a]));
  let a=keys[0],b=keys[0],ratioQ16=0n;
  if(keys.length>1){
    if(localFrame>=keys.at(-1).frame){a=keys.at(-1);b=a;}
    else{
      let idx=0;
      for(let i=0;i<keys.length-1;i++){
        idx=i;
        if(localFrame>=keys[i].frame&&localFrame<keys[i+1].frame)break;
      }
      a=keys[idx];b=keys[idx+1];
      ratioQ16=qDiv(qFromInt(localFrame-a.frame),qFromInt(b.frame-a.frame));
    }
  }
  const lerpQ16=(v0,v1)=>{
    const q0=qFromFloat(v0),q1=qFromFloat(v1);
    return ratioQ16===0n?q0:q0+qMul(q1-q0,ratioQ16);
  };
  const scaleQ16=qFromFloat(scale);
  const offsetQ16=Object.fromEntries(axes.map(axis=>[axis,qMul(lerpQ16(a.position[axis],b.position[axis]),scaleQ16)]));
  const sizeQ16=Object.fromEntries(axes.map(axis=>[axis,qMul(lerpQ16(a.size[axis],b.size[axis]),scaleQ16)]));
  const angle=f(qToNumber(lerpQ16(a.angle??0,b.angle??0)));
  const aV3=vec3Of(a),bV3=vec3Of(b);
  const vec3=Object.fromEntries(axes.map(axis=>[axis,f(qToNumber(lerpQ16(aV3[axis],bV3[axis])))]));
  const offset=Object.fromEntries(axes.map(axis=>[axis,f(qToNumber(offsetQ16[axis]))]));
  const size=Object.fromEntries(axes.map(axis=>[axis,f(qToNumber(sizeQ16[axis]))]));
  const mRot=quatMul(verticalRot,quatMul(q,eulerY(angle)));
  const rotated=rotate(offset,mRot);
  const center=Object.fromEntries(axes.map(axis=>[axis,add(pose.position[axis],rotated[axis])]));
  if(lockType===0){
    const halfExtents=Object.fromEntries(axes.map(axis=>[axis,f(qToNumber(qDiv(sizeQ16[axis],qFromInt(2))))]));
    if(Object.values(halfExtents).some(x=>x<=0))return {active:false,pending:true,reason:'box-extents-nonpositive'};
    const boxRotation=vec3.x!==0?quatMul(mRot,eulerY(vec3.x)):mRot;
    return {active:true,pending:false,kind:'box',lockType:0,localFrame,varying,center,halfExtents,rotation:boxRotation,offset,size,angle,vec3};
  }
  const radius=size.x;
  if(!Number.isFinite(radius)||radius<=0)return {active:false,pending:true,reason:'sphere-radius-nonpositive'};
  return {active:true,pending:false,kind:'sphere',lockType:1,localFrame,varying,center,radius,rotation:mRot,offset,size,angle,vec3};
}

function targetCapsulesOf(target){
  if(Array.isArray(target.capsules)&&target.capsules.length){
    if(target.capsules.every(c=>vector(c.start)&&vector(c.end)&&Number.isFinite(f(c.radius))&&c.radius>=0))return target.capsules;
    if(vector(target.center)){
      const rot=resolvePoseRotation(target)??{x:0,y:0,z:0,w:1};
      return projectCnContactCapsules({capsules:target.capsules,position:target.center,rotation:rot,scale:target.scale??1});
    }
  }
  if(target.body?.capsules?.length&&vector(target.center)){
    const rot=resolvePoseRotation(target)??{x:0,y:0,z:0,w:1};
    return projectCnContactCapsules({capsules:target.body.capsules,position:target.center,rotation:rot,scale:target.body.modelScale??1});
  }
  if(vector(target.start)&&vector(target.end)&&Number.isFinite(f(target.radius))&&target.radius>=0)
    return [{start:target.start,end:target.end,radius:f(target.radius)}];
  if(vector(target.center)&&Number.isFinite(f(target.radius))&&target.radius>=0&&Number.isFinite(f(target.height))&&target.height>=2*target.radius){
    const rot=resolvePoseRotation(target)??{x:0,y:0,z:0,w:1};
    return projectCnContactCapsules({capsules:[{center:{x:0,y:0,z:0},radius:target.radius,height:target.height,axis:target.axis??1}],
      position:target.center,rotation:rot,scale:target.scale??1});
  }
  return null;
}

export function intersectsCnKeyFrameVolume(volume,target){
  const axes=['x','y','z'];
  const inv=q=>({x:-q.x,y:-q.y,z:-q.z,w:q.w});
  if(target.shape==='sphere'){
    if(!vector(target.center)||!Number.isFinite(f(target.radius))||f(target.radius)<=0)
      throw new Error('CN geometry sphere target requires center and positive radius');
    if(volume.kind==='sphere'){
      let d2=0;for(const a of axes){const d=add(target.center[a],-volume.center[a]);d2=add(d2,mul(d,d));}
      const limit=add(volume.radius,target.radius);
      return {overlaps:d2<=mul(limit,limit),distanceSquared:d2};
    }
    const local=rotate(Object.fromEntries(axes.map(k=>[k,add(target.center[k],-volume.center[k])])),inv(volume.rotation));
    let distance2=0;
    for(const axis of axes){const d=Math.max(0,add(Math.abs(local[axis]),-volume.halfExtents[axis]));distance2=add(distance2,mul(d,d));}
    return {overlaps:distance2<=mul(target.radius,target.radius),distanceSquared:distance2};
  }
  if(target.shape==='point'){
    if(!vector(target.center))throw new Error('CN geometry point target requires center');
    if(volume.kind==='sphere'){
      let d2=0;for(const a of axes){const d=add(target.center[a],-volume.center[a]);d2=add(d2,mul(d,d));}
      return {overlaps:d2<=mul(volume.radius,volume.radius),distanceSquared:d2};
    }
    const local=rotate(Object.fromEntries(axes.map(k=>[k,add(target.center[k],-volume.center[k])])),inv(volume.rotation));
    let distance2=0;
    for(const axis of axes){const d=Math.max(0,add(Math.abs(local[axis]),-volume.halfExtents[axis]));distance2=add(distance2,mul(d,d));}
    return {overlaps:distance2===0,distanceSquared:distance2};
  }
  if(target.shape==='capsule'){
    const capsules=targetCapsulesOf(target);
    if(!capsules)throw new Error('CN geometry capsule target requires explicit endpoints or center/radius/height');
    if(volume.kind==='sphere'){
      return {overlaps:intersectsCnContactSphere({center:volume.center,radius:volume.radius},capsules)};
    }
    const qInv=inv(volume.rotation);
    const toLocal=p=>rotate(Object.fromEntries(axes.map(k=>[k,add(p[k],-volume.center[k])])),qInv);
    let best=Infinity,overlaps=false;
    for(const c of capsules){
      const d2=segmentBoxDistanceSquared(toLocal(c.start),toLocal(c.end),volume.halfExtents);
      if(d2<best)best=d2;
      if(d2<=c.radius*c.radius)overlaps=true;
    }
    return {overlaps,distanceSquared:f(best)};
  }
  if(target.shape==='box'){
    const half=vector(target.halfExtents)?target.halfExtents:vector(target.size)?
      Object.fromEntries(axes.map(k=>[k,mul(target.size[k],.5)])):null;
    const targetRot=resolvePoseRotation(target)??{x:0,y:0,z:0,w:1};
    if(!vector(target.center)||!half||axes.some(k=>half[k]<=0))
      throw new Error('CN geometry box target requires center and positive extents');
    if(volume.kind==='sphere'){
      const local=rotate(Object.fromEntries(axes.map(k=>[k,add(volume.center[k],-target.center[k])])),inv(targetRot));
      let d2=0;for(const axis of axes){const d=Math.max(0,add(Math.abs(local[axis]),-half[axis]));d2=add(d2,mul(d,d));}
      return {overlaps:d2<=mul(volume.radius,volume.radius),distanceSquared:d2};
    }
    return {overlaps:obbOverlapsObb(volume,{center:target.center,halfExtents:half,rotation:targetRot})};
  }
  throw new Error(`CN geometry unsupported target collider shape: ${String(target.shape)}`);
}

// Upstream contact admission for InjectToTargetKeyFrameBehavior before target
// element injection. Samples constant or varying Box/Sphere keyframes; marks
// fixed-reference or pending explicitly when geometry evidence is absent.
export function resolveCnKeyFrameContactAdmission({instruction,frameIndex,geometry,expectedTargetId=null,fallbackPolicy='source-keyframe-geometry-pending',targetAvailableAtMs=0,timeMs=null}){
  const fields=instruction?.fields,startFrame=instruction?.startFrame;
  const targetMeta=expectedTargetId!=null?{expectedTargetId}:{};
  if(Number.isFinite(targetAvailableAtMs)&&targetAvailableAtMs>0&&Number.isFinite(timeMs)&&timeMs<targetAvailableAtMs){
    return {eligible:false,pending:false,status:'miss',policy:'target-not-yet-available',geometryObserved:false,
      reason:'target-before-available-time',targetAvailableAtMs,timeMs,...targetMeta,
      admittedTargetId:null,admittedTargetIds:[],checks:[]};
  }
  if(instruction?.behaviorType!=='ConfigInjectToTargetKeyFrameBehaviorData'||!fields||!Number.isSafeInteger(startFrame)||!Number.isSafeInteger(frameIndex)){
    const assumed=fallbackPolicy==='stationary-single-target-assumed-hit';
    return {eligible:assumed,pending:!assumed,status:assumed?'assumed-hit':'pending',
      policy:fallbackPolicy,geometryObserved:false,reason:'non-keyframe-or-missing-frame',
      ...(!assumed?{pendingReason:'non-keyframe-or-missing-frame'}:{}),
      evidenceGap:'non-keyframe-or-missing-frame',
      ...targetMeta,...(expectedTargetId!=null?{admittedTargetId:assumed?expectedTargetId:null}:{})};
  }
  const localFrame=frameIndex-startFrame;
  const firstFrame=fields.keyFrameDatas?.[0]?.fields?.frame;
  // Native InjectToTargetKeyFrameBehavior never invokes GetLockTargets before firstFrame:
  // frames before the first authored keyframe do not require contact geometry and must not mark pending.
  if(Number.isSafeInteger(firstFrame)&&firstFrame>=0&&(localFrame<0||localFrame<firstFrame)){
    return {eligible:false,pending:false,status:'before-first-keyframe',beforeFirstKeyframe:true,
      policy:'source-keyframe-before-first-frame',geometryObserved:false,localFrame,firstFrame,
      reason:'before-first-keyframe',...targetMeta,admittedTargetId:null,admittedTargetIds:[],checks:[]};
  }
  if(!geometry||!geometry.pose||(!geometry.target&&!Array.isArray(geometry.targets))){
    const assumed=fallbackPolicy==='stationary-single-target-assumed-hit';
    return {eligible:assumed,pending:!assumed,status:assumed?'assumed-hit':'pending',
      policy:fallbackPolicy,geometryObserved:false,localFrame,
      reason:assumed?'assumed-hit-fixed-reference':'contact-geometry-missing',
      ...(!assumed?{pendingReason:'contact-geometry-missing'}:{}),
      evidenceGap:'contact-geometry-missing',
      ...targetMeta,...(expectedTargetId!=null?{admittedTargetId:assumed?expectedTargetId:null}:{})};
  }
  const targets=Array.isArray(geometry.targets)?geometry.targets:[geometry.target];
  if(!targets.length){
    if(expectedTargetId!=null){
      return {eligible:false,pending:true,status:'pending',policy:'source-keyframe-geometry-pending',
        geometryObserved:false,localFrame,reason:'expected-target-collider-missing',
        pendingReason:'expected-target-collider-missing',evidenceGap:'expected-target-collider-missing',
        expectedTargetId,observedTargetIds:[],admittedTargetId:null};
    }
    return {eligible:false,pending:false,status:'miss',policy:'source-keyframe-geometry-sampled',geometryObserved:true,localFrame,
      reason:'no-targets',admittedTargetId:null,admittedTargetIds:[],checks:[]};
  }
  if(expectedTargetId!=null&&!targets.some(target=>target?.targetId===expectedTargetId)){
    return {eligible:false,pending:true,status:'pending',policy:'source-keyframe-geometry-pending',
      geometryObserved:false,localFrame,reason:'expected-target-collider-missing',
      pendingReason:'expected-target-collider-missing',evidenceGap:'expected-target-collider-missing',
      expectedTargetId,observedTargetIds:targets.map(target=>target?.targetId??null),admittedTargetId:null};
  }
  const volume=sampleCnKeyFrameVolume({fields,localFrame,pose:geometry.pose});
  if(!volume.active){
    if(volume.pending){
      const assumed=fallbackPolicy==='stationary-single-target-assumed-hit';
      return {eligible:assumed,pending:!assumed,status:assumed?'assumed-hit':'pending',
        policy:fallbackPolicy,geometryObserved:false,localFrame,
        reason:volume.reason,...(!assumed?{pendingReason:volume.reason}:{}),evidenceGap:volume.reason,
        ...targetMeta,...(expectedTargetId!=null?{admittedTargetId:assumed?expectedTargetId:null}:{})};
    }
    return {eligible:false,pending:false,status:'miss',policy:'source-keyframe-geometry-sampled',geometryObserved:true,localFrame,
      reason:volume.reason,...targetMeta,admittedTargetId:null,admittedTargetIds:[],checks:[]};
  }
  const checks=[],admittedTargetIds=[];
  for(const target of targets){
    if(!target?.targetId||!target.shape){
      const assumed=fallbackPolicy==='stationary-single-target-assumed-hit';
      return {eligible:assumed,pending:!assumed,status:assumed?'assumed-hit':'pending',
        policy:fallbackPolicy,geometryObserved:false,localFrame,
        reason:'target-collider-missing',...(!assumed?{pendingReason:'target-collider-missing'}:{}),
        evidenceGap:'target-collider-missing',volume,
        ...targetMeta,...(expectedTargetId!=null?{admittedTargetId:assumed?expectedTargetId:null}:{})};
    }
    const test=intersectsCnKeyFrameVolume(volume,target);
    checks.push({targetId:target.targetId,shape:target.shape,...test});
    if(test.overlaps)admittedTargetIds.push(target.targetId);
  }
  const eligible=expectedTargetId!=null?admittedTargetIds.includes(expectedTargetId):admittedTargetIds.length>0;
  const admittedTargetId=expectedTargetId!=null?(eligible?expectedTargetId:null):(admittedTargetIds.length===1?admittedTargetIds[0]:null);
  return {eligible,pending:false,status:eligible?'hit':'miss',policy:'source-keyframe-geometry-sampled',geometryObserved:true,localFrame,
    reason:eligible?'geometry-hit':'geometry-miss',...targetMeta,admittedTargetId,admittedTargetIds,volume,checks};
}

// Constant and varying Box/Sphere keyframes. Native GetLockTargets samples
// keyframed position/size/angle/vec3Param, rotates offset and divides size by 2.
export function resolveCnBoxContacts({behavior,geometry,frameIndex=null}) {
  const fields=behavior.data.fields,keys=fields.keyFrameDatas?.map(k=>k.fields),pose=geometry?.pose;
  const lockType=fields.lockType?.rawValue??fields.lockType;
  if(![0,1].includes(lockType)||fields.verticalFollowTarget&&!pose?.verticalTargetOffsetRotation||!keys?.length||
      !vector(pose?.position)||!resolvePoseRotation(pose)||
      !Number.isFinite(pose?.scale??1)||(pose?.scale??1)<=0||!Array.isArray(geometry?.targets))
    throw new Error('CN geometry requires native box/sphere keyframes, explicit pose/scale and targets');
  const axes=['x','y','z'];
  const vec3Of=k=>vector(k.vecParam)?k.vecParam:vector(k.vec3Param)?k.vec3Param:{x:0,y:0,z:0};
  const varying=keys.length>1&&keys.some(k=>k.angle!==keys[0].angle||
    axes.some(a=>k.position[a]!==keys[0].position[a]||k.size[a]!==keys[0].size[a]||vec3Of(k)[a]!==vec3Of(keys[0])[a]));
  const localFrame=Number.isSafeInteger(geometry.localFrame)?geometry.localFrame:
    Number.isSafeInteger(frameIndex)&&Number.isSafeInteger(fields.startFrame)?frameIndex-fields.startFrame:
    !varying?keys[0].frame:null;
  if(localFrame==null)throw new Error('CN geometry requires frameIndex or localFrame to sample varying native box keyframes');
  const volume=sampleCnKeyFrameVolume({fields,localFrame,pose});
  if(!volume.active)throw new Error(`CN geometry sample invalid: ${volume.reason}`);
  const contacts=[],checks=[],seen=new Set();
  for(const target of geometry.targets) {
    if(!target.targetId||seen.has(target.targetId)||!Array.isArray(target.hitKeys)||!target.hitKeys.length)
      throw new Error('CN geometry supports one explicit collider per target');
    seen.add(target.targetId);
    const test=intersectsCnKeyFrameVolume(volume,target);
    checks.push({targetId:target.targetId,shape:target.shape,...test,hitKeys:target.hitKeys});
    if(test.overlaps) contacts.push({targetId:target.targetId,hitKeys:target.hitKeys});
  }
  return {contacts,checks,volume,
    ...(volume.kind==='box'?{box:{center:volume.center,halfExtents:volume.halfExtents,rotation:{...volume.rotation}}}:{})};
}
