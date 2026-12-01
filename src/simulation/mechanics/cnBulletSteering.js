// Track/GetDir/GetCurCaptureDistance source rules, with a float32 reference
// rotation implementation. Unity Quaternion/Vector3 rounding is not calibrated.
const f=Math.fround,axes=['x','y','z'];
const dot=(a,b)=>f(f(f(a.x*b.x)+f(a.y*b.y))+f(a.z*b.z));
const cross=(a,b)=>({x:f(f(a.y*b.z)-f(a.z*b.y)),y:f(f(a.z*b.x)-f(a.x*b.z)),z:f(f(a.x*b.y)-f(a.y*b.x))});
const normalize=a=>{const length=f(Math.sqrt(dot(a,a)));return length>1e-5?Object.fromEntries(axes.map(k=>[k,f(a[k]/length)])):{x:0,y:0,z:0};};
export const normalizeCnBulletVector=normalize;
export function supportsCnCreatorFollow(move){
  return move?.bulletMoveType?.rawValue===6&&move.bulletTargetType?.rawValue===3&&move.speedType?.rawValue===0&&move.speed===0&&
    move.baseShooter===false&&move.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue===0;
}

export function supportsCnInertialParabola(move){
  const ground=move?.bulletAdGroundParameter?.fields?.adhereGroundType?.rawValue;
  return move?.bulletMoveType?.rawValue===1&&move.bulletTargetType?.rawValue===0&&move.baseShooter===false&&
    (ground===0||ground===1&&move.horizontal===true)&&Number.isFinite(move.g)&&Number.isFinite(f(move.g));
}

export function signedAngleCnBulletVectors(a,b,axis={x:0,y:1,z:0}){
  const denominator=f(Math.sqrt(f(dot(a,a)*dot(b,b))));
  if(denominator<1e-15)return 0;
  const angle=f(Math.acos(Math.max(-1,Math.min(1,f(dot(a,b)/denominator))))*f(180/Math.PI));
  return f(angle*(dot(axis,cross(a,b))<0?-1:1));
}
export function lerpCnGroundQuaternionForward(a,b,t){
  const yawA=f(Math.atan2(a.x,a.z)),yawB=f(Math.atan2(b.x,b.z));
  const qa={y:f(Math.sin(f(yawA/2))),w:f(Math.cos(f(yawA/2)))},qb={y:f(Math.sin(f(yawB/2))),w:f(Math.cos(f(yawB/2)))};
  const sign=f(f(qa.y*qb.y)+f(qa.w*qb.w))<0?-1:1;
  let y=f(f(qa.y*f(1-t))+f(f(qb.y*sign)*t)),w=f(f(qa.w*f(1-t))+f(f(qb.w*sign)*t));
  const magnitude=f(Math.sqrt(f(f(y*y)+f(w*w))));
  if(magnitude<=1e-10)throw new Error('地面四元数插值退化');
  y=f(y/magnitude);w=f(w/magnitude);
  return normalize({x:f(f(2*y)*w),y:0,z:f(1-f(2*f(y*y)))});
}
export function distanceCnBulletPositions(a,b){
  const delta=Object.fromEntries(axes.map(k=>[k,f(f(a[k])-f(b[k]))]));return f(Math.sqrt(dot(delta,delta)));
}
export function advanceCnBulletTrackDirection({position,direction,targetPosition,speed,deltaSeconds,rotationSpeed,rotationAcceleration,captureDistance,horizontal=false}) {
  if(![speed,deltaSeconds,rotationSpeed,rotationAcceleration,captureDistance,...axes.flatMap(k=>[position?.[k],direction?.[k],targetPosition?.[k]])]
    .every(v=>Number.isFinite(v)&&Number.isFinite(f(v)))||deltaSeconds<0||captureDistance<0||rotationSpeed<0)
    throw new Error('CN track steering requires finite native bindings');
  const desired=Object.fromEntries(axes.map(k=>[k,f(f(targetPosition[k])-f(position[k]))]));
  const distance=f(Math.sqrt(dot(desired,desired)));
  const radius=Math.max(f(f(f(speed)*f(deltaSeconds))*1.5),f(captureDistance));
  const captured=radius>distance;
  const nextRotationSpeed=captured?3.4028234663852886e38:f(f(rotationSpeed)+f(f(rotationAcceleration)*f(deltaSeconds)));
  const current=normalize(direction),target=normalize(horizontal?{...desired,y:0}:desired),axis=cross(current,target);
  let next=current,angleDegrees=0;
  if(dot(axis,axis)>=f(1e-10)) {
    const angle=f(Math.acos(Math.max(-1,Math.min(1,dot(current,target))))*180/Math.PI);
    angleDegrees=Math.min(angle,f(nextRotationSpeed*f(deltaSeconds)));
    const radians=angleDegrees*Math.PI/180,c=f(Math.cos(radians)),s=f(Math.sin(radians)),unit=normalize(axis);
    const perpendicular=cross(unit,current),parallel=dot(unit,current);
    next=normalize(Object.fromEntries(axes.map(k=>[k,f(f(f(current[k]*c)+f(perpendicular[k]*s))+f(f(unit[k]*parallel)*f(1-c)))])));
  }
  return {direction:next,rotationSpeed:nextRotationSpeed,captureRadius:radius,captured,angleDegrees,
    method:'float32-track-steering-reference'};
}
