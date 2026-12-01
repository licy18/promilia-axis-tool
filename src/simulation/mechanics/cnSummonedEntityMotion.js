import {evaluateCnNativeCurve} from './cnNativeCurve';
import {normalizeCnBulletVector,distanceCnBulletPositions,signedAngleCnBulletVectors,lerpCnGroundQuaternionForward} from './cnBulletSteering';
import {qFromFloat,qMul,qToNumber} from './verifiedCombatFormulaRuntime';

const f=Math.fround,axes=['x','y','z'];
const zero=v=>v&&axes.every(axis=>v[axis]===0);
const vector=v=>v&&axes.every(axis=>Number.isFinite(v[axis]));

// Current FollowTarget subset. Ground/collider resolution is an explicit
// reference; the authored Q16 curve and the program clock remain shared.
export function supportsCnSummonedFollowTarget(instruction){
  const a=instruction?.fields;
  return instruction?.behaviorType==='ConfigTranslateBehaviorV2Data'&&instruction.endFrame>instruction.startFrame&&
    a.type?.rawValue===1&&a.targetType?.rawValue===0&&a.targetAxis?.rawValue===0&&
    a.angleOffsetType?.rawValue===0&&a.posOffsetType?.rawValue===0&&a.orientationType?.rawValue===0&&
    a.independentUse===false&&a.followForward===false&&a.awayFrom===false&&a.customSpace===false&&
    a.ignoreLookAt===false&&a.translateInCamera===false&&a.ignoreEntityCollision===false&&
    a.accumulatedVelocity===true&&a.m_angleOffset===0&&a.maxHeight===0&&a.heightDiff===0&&
    a.moveDistance===0&&a.moveSpeed===0&&a.followItemId===0&&a.maxReboundCount===0&&
    Number.isFinite(a.maxDistance)&&a.maxDistance>=0&&Number.isFinite(a.spacing)&&a.spacing>=0&&
    zero(a.offsetPosition)&&Array.isArray(a.reboundElementDataList)&&!a.reboundElementDataList.length&&
    Array.isArray(a.randomPositions)&&!a.randomPositions.length&&a.distanceCurve?.fields?.warpMode?.rawValue===2&&
    a.heightCurve?.fields?.keys?.every(key=>key.value?._serializedValue==='0'&&key.inSlope?._serializedValue==='0'&&key.outSlope?._serializedValue==='0');
}

export function supportsCnSummonedFixedDistance(instruction){
  const a=instruction?.fields;
  return instruction?.behaviorType==='ConfigTranslateBehaviorV2Data'&&instruction.endFrame>instruction.startFrame&&
    a.type?.rawValue===0&&a.targetType?.rawValue===0&&a.targetAxis?.rawValue===0&&
    a.angleOffsetType?.rawValue===0&&a.posOffsetType?.rawValue===0&&a.orientationType?.rawValue===0&&
    a.independentUse===false&&a.awayFrom===false&&a.customSpace===false&&a.toGround===false&&
    a.ignoreLookAt===false&&a.translateInCamera===false&&a.ignoreEntityCollision===true&&
    a.accumulatedVelocity===false&&typeof a.followForward==='boolean'&&typeof a.ground==='boolean'&&
    a.moveSpeed===0&&a.followItemId===0&&a.maxReboundCount===0&&a.heightDiff===0&&
    [a.moveDistance,a.m_angleOffset,a.maxHeight].every(Number.isFinite)&&a.maxHeight>=0&&
    zero(a.offsetPosition)&&Array.isArray(a.reboundElementDataList)&&!a.reboundElementDataList.length&&
    Array.isArray(a.randomPositions)&&!a.randomPositions.length&&a.distanceCurve?.fields?.warpMode?.rawValue===2&&
    a.heightCurve?.fields?.warpMode?.rawValue===2;
}

export function supportsCnSummonedLockRotate(instruction){
  const a=instruction?.fields;
  return instruction?.behaviorType==='ConfigRotateBehaviorData'&&a.rotateType?.rawValue===0&&a.targetType?.rawValue===0&&
    a.independentUse===false&&a.enableIK===false&&a.checkMinDisThreshold===false&&a.checkOnce===false&&
    a.ignoreLookAt===false&&Number.isFinite(a.maxRotateSpeed)&&a.maxRotateSpeed>=0&&Number.isFinite(a.offsetAngle)&&
    Array.isArray(a.elementList)&&!a.elementList.length;
}

const rotateYaw=(v,degrees)=>{
  const radians=f(f(degrees)*f(Math.PI/180)),s=f(Math.sin(radians)),c=f(Math.cos(radians));
  return {x:f(f(v.x*c)+f(v.z*s)),y:v.y,z:f(f(v.z*c)-f(v.x*s))};
};

export function createCnSummonedEntityMotion({reference,instanceId,actionId}){
  const elf=reference?.policy==='source-elf-fixed-distance-standing-reference';
  if(!['source-follow-target-flat-ground-reference','source-elf-fixed-distance-standing-reference'].includes(reference?.policy)||reference.geometryObserved!==false||
      !vector(reference.position)||!vector(reference.targetPosition)||!reference.targetId||
      reference.ground?.policy!=='declared-flat-ground-no-obstacles-reference'||reference.ground.height!==0||
      !elf&&(reference.position.y!==0||reference.targetPosition.y!==0)||
      elf&&(!vector(reference.forward)||!vector(reference.followPoint)||reference.cameraRotationReference!=='identity-unobserved-reference'||
        !Number.isFinite(reference.followRotationSpeed)||reference.followRotationSpeed<=0))
    throw new Error('召唤物位移需要真实锁目标和明确的平地无障碍参考');
  let position=elf?Object.fromEntries(axes.map(axis=>[axis,f(reference.position[axis])])):{...reference.position};
  let forward=elf?normalizeCnBulletVector({...reference.forward,y:0}):null;
  const active=new Map();
  const pose=()=>({position:{...position},targetId:reference.targetId,geometryObserved:false,
    policy:reference.policy,ground:reference.ground,orientationApplied:elf,
    ...(elf?{forward:{...forward},cameraRotationReference:reference.cameraRotationReference}:{} )});
  const stamp=(kind,instruction,sample,extra={})=>({id:`${instanceId}:motion:${instruction.ordinal}:${sample.frameIndex}:${kind}`,
    kind,actionId,instanceId,ordinal:instruction.ordinal,sourceKey:instruction.sourceKey,
    timeMs:sample.timeMs,frameIndex:sample.frameIndex,sourceSequencePath:[...sample.sourceSequencePath,0,instruction.ordinal],...extra});
  const simulated=(state,frame)=>{
    const dt=f(state.fixedDeltaSeconds),time=f(f(f(frame-state.instruction.startFrame)*dt)/state.durationSeconds);
    const progress=BigInt(evaluateCnNativeCurve(state.instruction.fields.distanceCurve.fields,qFromFloat(time)).rawQ16);
    const t=progress<0n?0n:progress>65536n?65536n:progress;
    const point=Object.fromEntries(axes.map(axis=>[axis,state.start[axis]+qMul(state.target[axis]-state.start[axis],t)]));
    if(state.kind==='fixed')point.y=state.start.y+qMul(BigInt(evaluateCnNativeCurve(state.instruction.fields.heightCurve.fields,qFromFloat(time)).rawQ16),qFromFloat(state.instruction.fields.maxHeight));
    return point;
  };
  const rotate=(instruction,sample)=>{
    const target=normalizeCnBulletVector({x:f(reference.targetPosition.x-position.x),y:0,z:f(reference.targetPosition.z-position.z)});
    if(target.x===0&&target.z===0)return null;
    const desired=rotateYaw(target,instruction.fields.offsetAngle),angle=Math.abs(signedAngleCnBulletVectors(forward,desired));
    forward=lerpCnGroundQuaternionForward(forward,desired,angle===0?1:Math.min(1,f(instruction.fields.maxRotateSpeed/angle)));
    return stamp('summoned-rotation-update',instruction,sample,{pose:pose()});
  };
  const supports=instruction=>elf?(supportsCnSummonedFixedDistance(instruction)||supportsCnSummonedLockRotate(instruction)):supportsCnSummonedFollowTarget(instruction);
  return {supports,pose,
    resetFollowPoint(sample){
      if(!elf)throw new Error('跟随点复位需要ElfItem来源');
      position=Object.fromEntries(axes.map(axis=>[axis,f(reference.followPoint[axis])]));
      return {kind:'summoned-motion-teleport',instanceId,actionId,...sample,pose:pose()};
    },
    followTick(sample,deltaSeconds){
      if(!elf)return null;
      if(distanceCnBulletPositions(position,reference.followPoint)>f(.2))throw new Error('ElfItem静止跟随参考需要未移动的源跟随点');
      const target=normalizeCnBulletVector({x:f(reference.targetPosition.x-position.x),y:0,z:f(reference.targetPosition.z-position.z)});
      const angle=signedAngleCnBulletVectors(forward,target);
      if(Math.abs(angle)<=.1||deltaSeconds===0)return null;
      forward=normalizeCnBulletVector(rotateYaw(forward,f(angle*Math.max(0,Math.min(1,f(reference.followRotationSpeed*deltaSeconds))))));
      return {kind:'summoned-rotation-follow',instanceId,actionId,...sample,pose:pose()};
    },
    start(instruction,sample){
      if(!supports(instruction))throw new Error('未绑定的召唤物运动类型');
      if(elf&&supportsCnSummonedLockRotate(instruction)){
        active.set(instruction.ordinal,{kind:'rotate',instruction});
        return rotate(instruction,sample)??stamp('summoned-rotation-start',instruction,sample,{pose:pose()});
      }
      if(elf){
        const a=instruction.fields,target=Object.fromEntries(axes.map(axis=>[axis,f(position[axis]+f(forward[axis]*a.moveDistance))]));
        const durationSeconds=f(f(instruction.endFrame-instruction.startFrame)*f(sample.fixedDeltaSeconds));
        active.set(instruction.ordinal,{kind:'fixed',instruction,start:Object.fromEntries(axes.map(axis=>[axis,qFromFloat(position[axis])])),
          target:Object.fromEntries(axes.map(axis=>[axis,qFromFloat(target[axis])])),remaining:f(a.moveDistance),lastFrame:null,
          fixedDeltaSeconds:sample.fixedDeltaSeconds,durationSeconds,leftTime:durationSeconds});
        return stamp('summoned-motion-start',instruction,sample,{from:{...position},target,remaining:a.moveDistance,pose:pose()});
      }
      const a=instruction.fields,direction=normalizeCnBulletVector({x:f(position.x-reference.targetPosition.x),y:0,z:f(position.z-reference.targetPosition.z)});
      let target=Object.fromEntries(axes.map(axis=>[axis,f(reference.targetPosition[axis]+f(direction[axis]*a.spacing))]));
      const distance=distanceCnBulletPositions(position,target);
      if(distance>f(a.maxDistance)){
        const delta=normalizeCnBulletVector(Object.fromEntries(axes.map(axis=>[axis,f(target[axis]-position[axis])])));
        target=Object.fromEntries(axes.map(axis=>[axis,f(position[axis]+f(delta[axis]*f(a.maxDistance)))]));
      }
      const state={instruction,start:Object.fromEntries(axes.map(axis=>[axis,qFromFloat(position[axis])])),
        target:Object.fromEntries(axes.map(axis=>[axis,qFromFloat(target[axis])])),lastFrame:null,
        remaining:distanceCnBulletPositions(position,target),fixedDeltaSeconds:sample.fixedDeltaSeconds,
        durationSeconds:f(f(instruction.endFrame-instruction.startFrame)*f(sample.fixedDeltaSeconds))};
      active.set(instruction.ordinal,state);
      return stamp('summoned-motion-start',instruction,sample,{from:{...position},target,remaining:state.remaining,pose:pose()});
    },
    beforeFrame(sample){
      const rows=[],velocities=[];
      for(const state of active.values()){
        if(!sample.executionAllowed)continue;
        if(state.kind==='rotate'){const row=rotate(state.instruction,sample);if(row)rows.push(row);continue;}
        const current=simulated(state,sample.frameIndex),previous=state.lastFrame==null?state.start:simulated(state,state.lastFrame);
        let delta=Object.fromEntries(axes.map(axis=>[axis,f(qToNumber(current[axis]-previous[axis]))]));
        if(state.kind==='fixed'&&state.instruction.fields.followForward){
          const t=Math.max(0,Math.min(1,f(f(sample.fixedDeltaSeconds)/state.leftTime)));
          for(const axis of ['x','z']){
            const target=f(position[axis]+f(forward[axis]*state.remaining));
            delta[axis]=f(f(position[axis]+f(f(target-position[axis])*t))-position[axis]);
          }
        }
        const height=delta.y;
        if(state.kind==='fixed')delta.y=0;
        const length=distanceCnBulletPositions(delta,{x:0,y:0,z:0});
        if(state.kind==='fixed'?f(length*length)>f(state.remaining*state.remaining):length>state.remaining){
          const normalized=normalizeCnBulletVector(delta);
          delta=Object.fromEntries(axes.map(axis=>[axis,f(normalized[axis]*state.remaining)]));
        }
        state.remaining=f(state.remaining-distanceCnBulletPositions(delta,{x:0,y:0,z:0}));state.lastFrame=sample.frameIndex;
        if(state.kind==='fixed'){
          state.leftTime=f(state.leftTime-f(sample.fixedDeltaSeconds));delta=rotateYaw(delta,state.instruction.fields.m_angleOffset);
          if(state.instruction.fields.maxHeight!==0)delta.y=height;
        }
        velocities.push(Object.fromEntries(axes.map(axis=>[axis,f(delta[axis]/f(sample.fixedDeltaSeconds))])));
        rows.push(stamp('summoned-motion-pre-frame',state.instruction,sample,{delta,remaining:state.remaining}));
      }
      const before={...position};
      const speed={x:0,y:0,z:0};
      for(const velocity of velocities)for(const axis of axes)speed[axis]=f(speed[axis]+velocity[axis]);
      position=Object.fromEntries(axes.map(axis=>[axis,f(position[axis]+f(speed[axis]*f(sample.fixedDeltaSeconds)))]));
      for(const row of rows)Object.assign(row,{before,pose:pose()});
      return rows;
    },
    end(instruction,sample){active.delete(instruction.ordinal);return stamp('summoned-motion-end',instruction,sample,{pose:pose()});},
  };
}
