import {resolveEntityWrap} from './entity-task-handlers';
import {normalizeCnBulletVector,distanceCnBulletPositions} from '../cnBulletSteering';
import {resolveCnEnemyAttribute} from '../cnEnemyAttributes';
import {qFromFloat,qMul,qAdd,qToNumber} from '../verifiedCombatFormulaRuntime';
import {sampleCnEnemyEngageSpeed} from './engage-blend-speed';

const f=Math.fround,axes=['x','y','z'],zero=()=>({x:0,y:0,z:0});
const vector=value=>Object.fromEntries(axes.map(axis=>[axis,f(value?.[axis]??0)]));
const sub=(a,b)=>Object.fromEntries(axes.map(axis=>[axis,f(a[axis]-b[axis])]));
const scale=(a,n)=>Object.fromEntries(axes.map(axis=>[axis,f(a[axis]*n)]));
const length=a=>distanceCnBulletPositions(a,zero());
const squared=a=>f(f(f(a.x*a.x)+f(a.y*a.y))+f(a.z*a.z));
const yaw=a=>Math.atan2(a.x,a.z);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const rotate=(a,r)=>({x:f(f(a.x*f(Math.cos(r)))+f(a.z*f(Math.sin(r)))),y:a.y,
  z:f(f(a.z*f(Math.cos(r)))-f(a.x*f(Math.sin(r))))});

// Ground-plane Vector3.Slerp/Quaternion.Slerp numerical reference. The
// client pipeline/order is preserved; Unity's native rounding is unmeasured.
function slerp(a,b,t){
  const ma=length(a),mb=length(b);
  if(ma<1e-5||mb<1e-5)return Object.fromEntries(axes.map(axis=>[axis,f(a[axis]+f(f(b[axis]-a[axis])*t))]));
  const angle=wrap(yaw(b)-yaw(a)),m=f(ma+f(f(mb-ma)*t)),r=f(yaw(a)+f(angle*t));
  return {x:f(Math.sin(r)*m),y:0,z:f(Math.cos(r)*m)};
}

// The existing Native world drives this motor. It has no damage, skill
// scheduler, alternate entity store or implicit physical collision engine.
export function createNativeGroundMovement({source,request,instance,attributes,world,currentSkill,onEvent=()=>{}}){
  const handles=new Map();let nextId=0,speed=0,direction=zero(),velocity=zero(),lastFsm=0;
  const animatorDirection={x:0,y:0};
  const policy='declared-flat-ground-no-obstacles-reference',reference=source.movementSource;
  const read=(id,ratio=false)=>resolveCnEnemyAttribute({snapshot:attributes,source,attributeId:id,isRatio:ratio});
  const requireSource=()=>{
    if(reference?.policy!=='source-DoMove-AI-translate-parameters'||reference.sourceSnapshotId!==source.sourceSnapshotId||
        reference.geometryObserved!==false||reference.animatorPhaseObserved!==false||
        request.sceneReference?.policy!=='stationary-owner-local-unit-scale-reference'||source.enemy.defaultMoveType!==1)
      throw new Error('Enemy移动需要当前源及明确平地/AI地面参考');
  };
  const resolve=(parameter,bindings,context)=>resolveEntityWrap(bindings.read(parameter,null),world,context);
  const resolveTarget=({source:s,bindings,context,entity=instance})=>{
    if(s.$type.endsWith('.MoveToPosition')){
      const target=(s.positionType??0)===1?resolve(s.targetEntity,bindings,context):null;
      return {destination:vector(target?.position??((s.positionType??0)===0?bindings.read(s.targetPosition,zero()):entity.position)),target};
    }
    if(s.$type.endsWith('.MoveTowards')){
      const space=s.spaceType??0,local=vector(bindings.read(s.direction,zero())),target=resolve(s.targetEntity,bindings,context);
      if(![0,1,2].includes(space))throw new Error('Enemy移动方向空间尚未接入');
      return {direction:space===0?rotate(local,yaw(entity.forward)):space===1?local:
        target?rotate(local,yaw(sub(target.position,entity.position))):zero(),target};
    }
    if(s.$type.endsWith('.EngageMove')&&s.moveType===1){
      const target=resolve(s.lookAtEntity,bindings,context);
      return {direction:rotate(vector(bindings.read(s.direction,zero())),yaw(entity.forward)),target};
    }
    throw new Error('Enemy接战移动动画权重尚未接入');
  };
  const offsetDestination=handle=>{
    const start=instance.position,end=handle.destination,delta=sub(start,end),distance=length(delta);
    return distance>handle.offset?Object.fromEntries(axes.map(axis=>[axis,f(end[axis]+f(normalizeCnBulletVector(delta)[axis]*handle.offset))])):
      {...start};
  };
  const finished=handle=>{
    if(!handle.valid)return true;
    if(handle.sourceTaskType!=='MoveToPosition')return false;
    const delta=sub(instance.position,offsetDestination(handle));delta.y=0;
    // Source precision=0 stays strict; do not invent a minimum arrival radius.
    return squared(delta)<f(handle.precision*handle.precision);
  };
  const kill=(handle,context,reason='source-task-stop')=>{
    if(!handle?.valid)return;handle.valid=false;
    onEvent({kind:'native-enemy-movement-stop',instanceId:instance.id,timeMs:context.timeMs,handleId:handle.id,reason});
  };
  const runSpeed=()=>{
    const configured=read(reference.propertyIds.runSpeed),ratio=qToNumber(qAdd(qFromFloat(1),qFromFloat(read(reference.propertyIds.speedRatio,true))));
    const model=f(Number(source.unit.modelScale.split('|')[0]));
    if(configured!==-1)return f(f(read(reference.propertyIds.runSpeed,true)*ratio)*model);
    const run=reference.animation.states.filter(row=>row.stateName==='Run'),worldRun=reference.animation.states.filter(row=>row.stateName==='Run_World');
    // These actual current assets agree, so no unobserved battle flag is
    // needed to choose between their otherwise distinct source branches.
    if(run.length!==1||worldRun.length!==1||run[0].speed!==worldRun[0].speed||run[0].overrideAnimationStateDatas.length)
      throw new Error('Enemy跑动动画选择或覆盖来源未绑定');
    return f(f(f(run[0].speed*reference.rootMotionController.offsetValue)*model)*ratio);
  };
  const engageSpeed=()=>{
    const ratio=qToNumber(qAdd(qFromFloat(1),qFromFloat(read(reference.propertyIds.speedRatio,true))));
    if(read(reference.propertyIds.engageSpeed)!==-1)
      return {speed:f(f(read(reference.propertyIds.engageSpeed,true)*ratio)*Number(source.unit.modelScale.split('|')[0])),policy:'source-configured-engage-speed'};
    const skill=currentSkill(),clip=skill?reference.skillRootMotionSpeeds?.[skill.skillId]:null;
    if(skill&&!clip)throw new Error('当前技能接战速度缺少实际动画叶');
    const sample=clip?{speed:clip.hasRootMotion?clip.averageSpeed:0,policy:'declared-current-source-animation-full-weight-reference'}:
      sampleCnEnemyEngageSpeed(reference.engageBlend,animatorDirection);
    const amount=f(f(sample.speed*reference.rootMotionController.offsetValue)*ratio);
    return {...sample,speed:amount<.0001?1:amount,hostPhaseObserved:false};
  };
  return {
    resolveMovementParameters(args){
      requireSource();const s=args.source,type=s.$type.split('.').at(-1),{bindings}=args;
      if(!['MoveToPosition','MoveTowards','EngageMove'].includes(type)||type==='EngageMove'&&(s.moveType!==1||s.IsRootMotionMove))
        throw new Error('Enemy接战移动分支尚未接入');
      if(s.IsHeatMapAvoid&&instance.campType!=='player'||s.IsAvoidBarrier||bindings.read(s.offsetAngle,0)!==0)
        throw new Error('Enemy移动避让或偏移角需要单独来源接线');
      return {sourceTaskType:type,...resolveTarget(args),angularVelocity:bindings.read(s.angularVelocity,0),
        dirChangeSlerpTime:bindings.read(s.dirChangeSlerpTime,0),offset:bindings.read(s.offset,0),precision:s.precision??.1,
        autoFinish:s.autoFinish===true,isFindPath:s.isFindPath!==false,duration:type==='MoveTowards'?bindings.read(s.duration,-1):-1,
        ...(s.IsHeatMapAvoid?{heatMapPolicy:'source-player-camp-allies-skipped'}:{})};
    },
    startMovement({sourceTaskType,settings,context}){
      const handle={...settings,id:`${instance.id}:move:${nextId++}`,sourceTaskType,valid:true,pathReached:false,
        lastFindMs:null,remaining:settings.duration};
      for(const previous of handles.values())if(previous.valid)kill(previous,context,'source-replaced-behavior');
      handles.set(handle.id,handle);
      onEvent({kind:'native-enemy-movement-start',instanceId:instance.id,timeMs:context.timeMs,handleId:handle.id,
        sourceTaskType,settings,policy,geometryObserved:false,animatorPhaseObserved:false});
      return handle;
    },
    movementValid:handle=>handle?.valid===true,movementFinished:finished,killMovement:kill,
    updateMovementTarget(args){
      const next=resolveTarget(args),handle=args.handle;
      if(next.destination&&squared(sub(next.destination,handle.destination))>.01){
        handle.destination=next.destination;handle.pathReached=false;handle.lastFindMs=null;
      }
      if(next.direction)handle.direction=next.direction;handle.target=next.target;
    },
    update(context){
      requireSource();const dt=f(context.deltaSeconds);
      for(const handle of handles.values())if(handle.valid){
        if(handle.remaining>=0){handle.remaining=f(handle.remaining-dt);if(handle.remaining<=0)kill(handle,context,'source-movement-timer');}
        if(handle.valid&&handle.autoFinish&&finished(handle))kill(handle,context,'source-auto-finish');
      }
      const handle=[...handles.values()].findLast(row=>row.valid),fsm=handle?handle.sourceTaskType==='EngageMove'?12:20:0;
      let targetDirection=zero(),targetSpeed=0,targetRotation=yaw(instance.forward),animationSpeed=null;
      if(handle){
        if(handle.sourceTaskType==='EngageMove'){
          if(!handle.target){kill(handle,context,'source-invalid-look-target');return;}
          targetDirection=handle.direction;animationSpeed=engageSpeed();targetSpeed=animationSpeed.speed;
          const look=sub(handle.target.position,instance.position);look.y=0;
          if(length(look)>1e-5)targetRotation=yaw(look);
        }else if(handle.sourceTaskType==='MoveToPosition'){
          const destination=offsetDestination(handle);
          if(handle.isFindPath&&!handle.pathReached){
            if(handle.lastFindMs==null||context.timeMs-handle.lastFindMs>=500){
              handle.pathPoint={...destination,y:request.sceneReference.groundHeight};handle.lastFindMs=context.timeMs;
            }
            if(distanceCnBulletPositions(instance.position,handle.pathPoint)<1.5)handle.pathReached=true;
            else{const delta=sub(handle.pathPoint,instance.position);delta.y=0;targetDirection=normalizeCnBulletVector(delta);targetSpeed=runSpeed();}
          }else{const delta=sub(destination,instance.position);delta.y=0;targetDirection=normalizeCnBulletVector(delta);targetSpeed=runSpeed();}
        }else{targetDirection=normalizeCnBulletVector(handle.direction);targetSpeed=runSpeed();}
        // LookAtMoveDir decorates BEFORE the post-pipeline and reads the
        // previous current velocity/direction, not the desired direction.
        const facing=length(velocity)>1e-5?velocity:direction;
        if(handle.sourceTaskType!=='EngageMove'&&length(facing)>1e-5)targetRotation=yaw(facing);
      }
      const targetVelocity=scale(targetDirection,targetSpeed),rotation=yaw(instance.forward),rate=f(handle?.dirChangeSlerpTime||source.unit.moveDirAngularVelocity);
      const t=f(1-f(Math.exp(f(-rate*dt)))),angle=Math.abs(wrap(targetRotation-rotation));
      const orientationCorrected=handle&&angle>Math.PI/6&&fsm===20;
      // DoMoveState.RebuildState sets None before Run: LastFsmStateType is
      // None at this correction, including later Run updates.
      if(orientationCorrected){targetRotation=rotation;velocity=scale(instance.forward,length(velocity));direction={...instance.forward};}
      if(speed===0&&targetSpeed>0){if(fsm===20)direction={...instance.forward};}else direction=slerp(direction,targetDirection,t);
      velocity=slerp(velocity,targetVelocity,t);
      const angular=f(handle?.angularVelocity||source.unit.rotationAngularVelocity);
      const nextYaw=f(rotation+f(wrap(targetRotation-rotation)*f(1-f(Math.exp(f(-angular*dt))))));
      const acceleration=qMul(qFromFloat(source.unit.moveSpeedAcceleration),qFromFloat(dt));
      speed=speed<targetSpeed?Math.min(targetSpeed,qToNumber(qAdd(qFromFloat(speed),acceleration))):
        speed>targetSpeed?Math.max(targetSpeed,qToNumber(qAdd(qFromFloat(speed),-acceleration))):speed;
      const skill=currentSkill(),state=reference.fsm.states.find(row=>row.stateType===fsm);
      if(fsm!==20){
        const local=rotate(normalizeCnBulletVector(direction),-rotation),smoothing=f(1-f(Math.exp(f(-10*dt))));
        for(const [key,target]of [['x',local.x],['y',local.z]]){
          const next=f(animatorDirection[key]+f(f(target-animatorDirection[key])*smoothing));
          if(Math.abs(f(animatorDirection[key]-next))>.001)animatorDirection[key]=next;
        }
      }
      const ai=state?.movementDirectionData.find(row=>row.movementDirectionTypeFlags===8);
      // Explicit immediate locomotion-state reference only after the authored
      // skill ends. Its actual pre-frame Translate remains the pose authority.
      const canApply=!skill&&ai?.calculationVelocityType===8;
      const before={...instance.position};
      if(canApply){instance.position=Object.fromEntries(axes.map(axis=>[axis,f(before[axis]+f(velocity[axis]*dt))]));
        instance.forward={x:f(Math.sin(nextYaw)),y:0,z:f(Math.cos(nextYaw))};}
      if(handle||length(velocity)>.0001||lastFsm!==fsm)onEvent({kind:'native-enemy-movement-update',instanceId:instance.id,
        timeMs:context.timeMs,handleId:handle?.id??null,position:{...instance.position},velocity:{...velocity},direction:{...direction},
        speed,targetSpeed,fsmStateType:fsm,applied:canApply,blockedBySkill:skill?.skillId??null,orientationCorrected:!!orientationCorrected,
        ...(animationSpeed?{animationSpeed,animatorDirection:{...animatorDirection}}:{}),
        geometryObserved:false,animatorPhaseObserved:false,policy});
      lastFsm=fsm;
    },
    stop(context){for(const handle of handles.values())kill(handle,context,'source-entity-die');},
    snapshot(){return {speed,direction:{...direction},velocity:{...velocity},animatorDirection:{...animatorDirection},handles:[...handles.values()].map(handle=>({...handle})),
      policy,geometryObserved:false,animatorPhaseObserved:false};},
  };
}
