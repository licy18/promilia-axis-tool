import {runCnSummonedSkill} from './cnSummonedSkillProgram';
import {normalizeCnBulletVector,signedAngleCnBulletVectors,lerpCnGroundQuaternionForward} from './cnBulletSteering';
import {createCnBulletReferenceBinding} from './cnBulletReferenceBinding';
import {compileCnBulletShootRequests} from '../compiler/compileCnBulletShootRequests';
import {compileCnBulletBirthInputs,compileCnBulletDescendants} from '../compiler/compileCnBulletBirthInputs';
import {bindCnBulletBirths,compileCnBulletInjectionRuns} from './cnBulletConditions';
import {evaluateCnAnimationCurve} from './cnNativeCurve';

export function runCnEnemyProjectiles({scenario,source,requests}){
  const binding=createCnBulletReferenceBinding({bulletGraph:{...source.bulletGraph,sourceSnapshotId:source.sourceSnapshotId},targetObjects:source.objects});
  const firing=compileCnBulletShootRequests({scenario,requests,binding:binding.shooterClock});
  const births=bindCnBulletBirths({scenario,spawns:firing.spawns,binding:compileCnBulletBirthInputs({scenario,spawns:firing.spawns,binding})});
  const bullets=compileCnBulletDescendants({scenario,binding,result:compileCnBulletInjectionRuns(births.runs,scenario.enemy.id)});
  const rootIds=new Set(births.spawns.map(spawn=>spawn.instanceId)),byId=new Map([...births.spawns,...bullets.spawns].map(spawn=>[spawn.instanceId,spawn]));
  const events=bullets.events.map(event=>{
    let id=event.bulletInstanceId;const seen=new Set();
    while(!rootIds.has(id)){
      if(seen.has(id)||!byId.get(id)?.parentBulletInstanceId)throw new Error('Enemy子弹体缺少唯一出生父链');
      seen.add(id);id=byId.get(id).parentBulletInstanceId;
    }
    return {...event,rootBulletInstanceId:id};
  });
  return {...bullets,events,rootSpawns:births.spawns,shooters:[...firing.shooters,...(bullets.shooters??[])]};
}

// Execute the Enemy's actual authored program on the shared skill runner.
// Returned damage/Own still need the instance property and Native binders.
export function runCnEnemySkillProgram({scenario,request,cast,rank,instance,feedbackClock,incremental=false}){
  const source=request.source,programs=source.programs.filter(row=>row.controlId===cast.skillId&&row.formIndex===0);
  const controls=source.controls.filter(row=>row.skillId===cast.skillId),counts=controls[0]?.players[0]?.frameCountDict.filter(row=>row.key===0);
  if(programs.length!==1||controls.length!==1||counts?.length!==1)throw new Error('Enemy实际程序或帧数来源不唯一');
  const program=programs[0],frameCount=counts[0].frameCount;
  let position={...instance.instance.position},forward={...instance.instance.forward},rotationApplied=false;
  let animation=null;
  const active=new Map(),pose=()=>({position:{...position},forward:{...forward},geometryObserved:false,orientationApplied:rotationApplied,
    policy:'source-enemy-program-flat-ground-reference'});
  const rotate=instruction=>{
    const fields=instruction.fields;
    if(fields.rotateType?.rawValue!==0||fields.targetType?.rawValue!==0||fields.offsetAngle!==0||fields.checkOnce!==false||
        fields.checkMinDisThreshold!==false||fields.enableIK!==false||fields.maxRotateSpeed<0)
      throw new Error('Enemy旋转需要当前FixedSpeed/LockTarget来源');
    // Current FindTarget falls back to self + forward*50, not the Boss.
    const target=instance.instance.lockTargetId===scenario.enemy.id?request.sceneReference.targetPoint.position:null;
    if(!target)return;
    const delta={x:Math.fround(target.x-position.x),y:0,z:Math.fround(target.z-position.z)},desired=normalizeCnBulletVector(delta);
    if(!desired.x&&!desired.z)return;
    const angle=Math.abs(signedAngleCnBulletVectors(forward,desired));
    const t=angle===0?1:Math.min(1,Math.max(0,Math.fround(fields.maxRotateSpeed/angle)));
    forward=lerpCnGroundQuaternionForward(forward,desired,t);rotationApplied=true;
  };
  const motion={supports:instruction=>instruction.behaviorType==='ConfigTranslateBehaviorV2Data'&&instruction.fields.type?.rawValue===0||
      instruction.behaviorType==='ConfigRotateBehaviorData'||instruction.behaviorType==='ConfigAnimationBehaviorData'||instance.supportsProgramState?.(instruction),
    pose,start(instruction,sample){
      if(instruction.behaviorType==='ConfigSpecialStateBehaviorData')return instance.applyProgramState(instruction,'start',sample,cast);
      if(instruction.behaviorType==='ConfigAnimationBehaviorData'){
        const stateName=instruction.fields.selectedStateNameVS?.value;
        if(instruction.fields.rootmotion===false&&stateName){
          animation=null;
          return {kind:'native-enemy-animation-start',timeMs:sample.timeMs,frameIndex:sample.frameIndex,stateName,pose:pose()};
        }
        const data=source.movementSource.skillRootMotionSpeeds?.[cast.skillId];
        const fsm=source.movementSource.fsm.states.find(state=>state.stateType===3)?.movementDirectionData.find(data=>data.movementDirectionTypeFlags&8);
        if(!data||stateName!==data.stateName||!data.rotationIdentity&&!data.rotationConstant||data.playSpeed!==1||
            instruction.fields.segmentedAnimation!==false||fsm?.calculationVelocityType!==1)
          throw new Error('Enemy根运动需要当前单段动画、实际曲线和AI技能FSM');
        animation={instruction,data};
        return {kind:'native-enemy-animation-start',timeMs:sample.timeMs,frameIndex:sample.frameIndex,stateName:data.stateName,pose:pose()};
      }
      if(instruction.behaviorType==='ConfigRotateBehaviorData'){
        rotate(instruction);active.set(instruction.ordinal,{rotation:instruction});
        return {kind:'native-enemy-motion-update',id:`${cast.id}:rotate:${instruction.ordinal}:start`,timeMs:sample.timeMs,
          frameIndex:sample.frameIndex,instanceId:request.instanceId,sourceSequencePath:[...sample.sourceSequencePath,0,instruction.ordinal],pose:pose()};
      }
      const value=instance.createBirthMotion(instruction,query=>({policy:'declared-flat-ground-no-obstacles-reference',
        geometryObserved:false,hit:true,position:{...query.position,y:request.sceneReference.groundHeight}}),position);
      active.set(instruction.ordinal,value);
      return {kind:'native-enemy-motion-start',id:`${cast.id}:motion:${instruction.ordinal}`,timeMs:sample.timeMs,frameIndex:sample.frameIndex,
        instanceId:request.instanceId,sourceKey:instruction.sourceKey,sourceSequencePath:[...sample.sourceSequencePath,0,instruction.ordinal],pose:pose()};
    },beforeFrame(sample){
      const rows=[];
      for(const [ordinal,value]of active){
        if(value.rotation){rotate(value.rotation);rows.push({kind:'native-enemy-motion-update',id:`${cast.id}:rotate:${ordinal}:${sample.frameIndex}`,
          timeMs:sample.timeMs,frameIndex:sample.frameIndex,instanceId:request.instanceId,
          sourceSequencePath:[...sample.sourceSequencePath,0,ordinal],pose:pose()});continue;}
        const previous=value.snapshot().position,moved=value.update(sample.frameIndex);
        position=Object.fromEntries(['x','y','z'].map(axis=>[axis,Math.fround(position[axis]+Math.fround(moved.position[axis]-previous[axis]))]));
        rows.push({kind:'native-enemy-motion-update',id:`${cast.id}:motion:${ordinal}:${sample.frameIndex}`,timeMs:sample.timeMs,
          frameIndex:sample.frameIndex,instanceId:request.instanceId,sourceSequencePath:[...sample.sourceSequencePath,0,ordinal],...moved,pose:pose()});}
      if(animation?.data.rootMotionEnabled&&animation.data.hasRootMotion){
        const f=Math.fround,{data,instruction}=animation;
        const step=f(sample.fixedDeltaSeconds),elapsed=f(f(sample.frameIndex-instruction.startFrame)*step),from=f(elapsed-step);
        if(from<0||!Number.isFinite(data.duration)||data.duration<step)throw new Error('Enemy根运动缺少可采样的源动画时域');
        if(!data.loop&&from>=data.duration)return rows;
        const clipFrom=data.loop?f(from%data.duration):from,clipTo=data.loop?f(clipFrom+step):elapsed;
        const end=Math.min(clipTo,data.duration),wrapped=data.loop&&clipTo>data.duration;
        // State movement reads the animation's current blend weight before
        // animator.Update advances that source frame. Previous idle is zero.
        const weight=data.fadeTimeMs>0?f(Math.max(0,Math.min(1,f(from/f(data.fadeTimeMs/1000))))):1;
        const scale=f(Number(source.unit.modelScale.split('|')[0])*source.movementSource.rootMotionController.offsetValue);
        const local=Object.fromEntries(['x','y','z'].map(axis=>{
          const curve=data.positionCurves[axis],at=time=>evaluateCnAnimationCurve(curve,time).value;
          // RootMotion samples through the clip end, then adds the next loop's prefix.
          const delta=f(at(end)-at(clipFrom));
          const next=wrapped?f(at(f(clipTo-data.duration))-at(0)):0;
          return [axis,f(f(delta+next)*f(scale*weight))];
        }));
        const right={x:forward.z,y:0,z:-forward.x},delta={x:f(f(right.x*local.x)+f(forward.x*local.z)),y:local.y,
          z:f(f(right.z*local.x)+f(forward.z*local.z))};
        position=Object.fromEntries(['x','y','z'].map(axis=>[axis,f(position[axis]+delta[axis])]));
        rows.push({kind:'native-enemy-motion-update',id:`${cast.id}:root:${sample.frameIndex}`,timeMs:sample.timeMs,frameIndex:sample.frameIndex,
          instanceId:request.instanceId,sourceSequencePath:[...sample.sourceSequencePath,0,Number.MAX_SAFE_INTEGER-1],pose:pose(),
          rootMotion:{stateName:data.stateName,fromSeconds:clipFrom,toSeconds:end,weight,delta,rootMotionRid:data.rootMotionRid,
            ...(wrapped?{loopContinuationSeconds:f(clipTo-data.duration)}:{}),
            policy:'source-root-curve-zero-idle-linear-fade-reference',hostPhaseObserved:false}});
      }
      return rows;
    },end(instruction,sample){
      if(instruction.behaviorType==='ConfigSpecialStateBehaviorData')return instance.applyProgramState(instruction,'end',sample,cast);
      if(instruction.behaviorType==='ConfigAnimationBehaviorData')animation=null;
      active.get(instruction.ordinal)?.end?.();active.delete(instruction.ordinal);
      return {kind:'native-enemy-motion-end',id:`${cast.id}:motion-end:${instruction.ordinal}`,timeMs:sample.timeMs,pose:pose()};},
  };
  const run=runCnSummonedSkill({scenario,source,program,frameCount,rank,entityMotion:motion,feedbackClock,incremental,
    request:{...request,skillId:cast.skillId,timeMs:cast.timeMs,sourceSequencePath:cast.sourceSequencePath,programInstanceId:cast.id}});
  const project=run=>{
  const own=[...run.receipts.filter(row=>program.instructions.find(i=>i.ordinal===row.ordinal)?.opcode==='inject-own'),
    ...run.unhandled.filter(row=>row.phase==='start'&&row.instruction?.opcode==='inject-own')];
  const unhandled=run.unhandled.filter(row=>row.phase==='start'&&row.instruction.opcode!=='inject-own'&&
    !['ConfigEffectBehaviorData','ConfigAudioBehaviorData','ConfigAnimationBehaviorData'].includes(row.instruction.behaviorType));
  const clock=run.clocks[0],complete=clock.finalFrame===frameCount-1;
  return {...run,journal:[...run.journal,...run.unhandled.flatMap(row=>row.motionTermination?[row.motionTermination]:[])],own,unhandled,program,frameCount,programCompleted:complete,
    programStoppedAtMs:complete?clock.journal.at(-1)?.timeMs??clock.timeMs??cast.timeMs:null};
  };
  if(incremental){
    const projectDelta=delta=>project({...delta,clocks:[{finalFrame:run.session.snapshot().frameIndex,
      journal:delta.clockJournal,timeMs:run.session.snapshot().lastTime}]});
    return {session:run.session,drain:()=>projectDelta(run.session.drain()),
      advance:(tick,phase)=>projectDelta(run.session.advance(tick,phase))};
  }
  return project(run);
}
