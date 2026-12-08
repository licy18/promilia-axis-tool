// Current FixedDistance / toGround subset used by Q's source birth skill.
// The original runner must call start after this frame's pre-update, then
// update on later pre-frames including the terminal frame before end.
export function createSpawnSkillMotion({instruction,position,forward,fixedDeltaSeconds,groundQuery,math}){
  const a=instruction.fields,f=Math.fround,axes=['x','y','z'];
  if(a.type?.rawValue!==0||a.followForward!==false||a.toGround!==true||a.maxHeight!==0||a.heightDiff!==0||
      a.m_angleOffset!==0||a.ignoreEntityCollision!==false||a.accumulatedVelocity!==false&&a.accumulatedVelocity!==true||
      instruction.endFrame<=instruction.startFrame||!Number.isFinite(a.moveDistance)||a.moveDistance<0||
      typeof groundQuery!=='function'||!math?.evaluateCnNativeCurve)
    throw new Error('出生位移需要当前FixedDistance、明确地面查询与原Native数学');
  const {qFromFloat,qMul,qToNumber,evaluateCnNativeCurve,normalizeCnBulletVector,distanceCnBulletPositions}=math;
  const start=Object.fromEntries(axes.map(axis=>[axis,qFromFloat(position[axis])]));
  const direction=normalizeCnBulletVector({x:forward.x,y:0,z:forward.z});
  const target=Object.fromEntries(axes.map(axis=>[axis,f(position[axis]+f(direction[axis]*f(a.moveDistance)))]));
  // Native GetDynamicHeight checks the configured horizontal target point,
  // down 50m, layer4097, and changes m_maxHeight only on a successful query.
  const ground=groundQuery({position:{...target},direction:{x:0,y:-1,z:0},distance:50,layer:4097});
  if(ground?.policy!=='declared-flat-ground-no-obstacles-reference'||ground.geometryObserved!==false)
    throw new Error('出生落地查询必须保留明确参考，不冒充实机地形命中');
  const maxHeight=ground.hit?f(ground.position.y-position.y):0;
  const targetQ=Object.fromEntries(axes.map(axis=>[axis,qFromFloat(target[axis])]));
  const duration=f(f(instruction.endFrame-instruction.startFrame)*f(fixedDeltaSeconds));
  let current={...position},remaining=f(a.moveDistance),lastFrame=null,closed=false;
  const sample=frame=>{
    const time=qFromFloat(f(f(f(frame-instruction.startFrame)*f(fixedDeltaSeconds))/duration));
    const distance=BigInt(evaluateCnNativeCurve(a.distanceCurve.fields,time).rawQ16);
    const t=distance<0n?0n:distance>65536n?65536n:distance;
    const height=BigInt(evaluateCnNativeCurve(a.heightCurve.fields,time).rawQ16);
    return {x:start.x+qMul(targetQ.x-start.x,t),y:start.y+qMul(height,qFromFloat(maxHeight)),z:start.z+qMul(targetQ.z-start.z,t)};
  };
  return {
    update(frame){
      if(closed||frame<=instruction.startFrame||frame>instruction.endFrame||lastFrame!=null&&frame!==lastFrame+1)
        throw new Error('出生位移必须在源预帧顺序内推进');
      const next=sample(frame),previous=lastFrame==null?start:sample(lastFrame);
      let delta=Object.fromEntries(axes.map(axis=>[axis,f(qToNumber(next[axis]-previous[axis]))]));
      const length=distanceCnBulletPositions({x:delta.x,y:0,z:delta.z},{x:0,y:0,z:0}),vertical=delta.y;
      if(length>remaining){const unit=normalizeCnBulletVector({x:delta.x,y:0,z:delta.z});delta={x:f(unit.x*remaining),y:vertical,z:f(unit.z*remaining)};}
      remaining=f(remaining-distanceCnBulletPositions({x:delta.x,y:0,z:delta.z},{x:0,y:0,z:0}));
      // UpdateFixedDistance adds Y only once GetDynamicHeight made it nonzero.
      if(maxHeight===0)delta.y=0;
      current=Object.fromEntries(axes.map(axis=>[axis,f(current[axis]+f(f(delta[axis]/f(fixedDeltaSeconds))*f(fixedDeltaSeconds)))]));
      lastFrame=frame;return {frame,delta,position:{...current},remaining,geometryObserved:false,ground};
    },
    end(){closed=true;return {position:{...current},gravityRestored:true,geometryObserved:false};},
    snapshot(){return {position:{...current},target,maxHeight,lastFrame,remaining,closed,ground};},
  };
}
