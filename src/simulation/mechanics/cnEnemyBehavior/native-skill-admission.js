import {signedAngleCnBulletVectors} from '../cnBulletSteering';
const f=Math.fround;

// Remaining CheckSkillCastCondition checks after the instance's own CD and
// current-skill checks. Player-camp summons do not use monster attack tokens.
export function createNativeEnemySkillAdmission({request,world}){
  const distanceCache=new WeakMap();
  return args=>{
    if(request.policy!=='source-enemy-preloaded-no-incoming-reference'||request.sceneReference?.enemyAttacks!==false)
      throw new Error('Enemy施法检查需要明确预载/无来袭参考');
    const {skill,source,instance,target,context}=args,row=skill.row;
    if(instance.campType!=='player')throw new Error('该施法条件绑定只覆盖继承玩家阵营的召唤实例');
    if(row.spCost!==0||row.conditionType!==0||row.conditionValue!=='0'||row.skillValidityCondition||
        row.publicCDGroup||row.selfCDGroup||row.GCD)
      throw new Error('Enemy资源或条件分支需要原生接线');
    // ControlProperty starts canSkillCounter=0. In this no-incoming slice,
    // the known authored self-control is bounded by the current skill, which
    // was already rejected. No second passive or incoming lock is invented.
    if([1,2].includes(row.targetType)){
      if(!target)return {admitted:false,reason:'source-no-ai-target'};
      const delta=Object.fromEntries(['x','y','z'].map(axis=>[axis,f(target.position[axis]-instance.position[axis])]));
      const angle=signedAngleCnBulletVectors(instance.forward,delta),behind=source.isAngleBehind&&(source.behindList??[]).includes(skill.slot);
      if(behind?(angle<0&&angle>row.attackCheckAngleL||angle>0&&angle<row.attackCheckAngleR):
        angle<row.attackCheckAngleL||angle>row.attackCheckAngleR)
        return {admitted:false,reason:'source-out-of-skill-angle',angle};
      const absolute=f(f(f(delta.x*delta.x)+f(delta.y*delta.y))+f(delta.z*delta.z)),previous=distanceCache.get(source);
      const min=row.attackCheckMinDirection,max=row.attackCheckMaxDirection;
      let distance=previous?.distance;
      const shift=previous?Math.abs(f(absolute-previous.absolute)):Infinity;
      const recalculate=!previous||target.id!==previous.targetId||
        (distance<=max&&distance>=min?shift>.04:distance>max?shift>=Math.abs(Math.sqrt(distance)-Math.sqrt(max)):
          shift>=Math.abs(Math.sqrt(distance)-Math.sqrt(min)));
      if(recalculate){
        distance=f(Math.sqrt(world.queryEntityDistanceSquared({self:instance,target,kind:2,context})));
        distanceCache.set(source,{distance,absolute,targetId:target.id});
      }
      if(distance>max||distance<min)return {admitted:false,reason:'source-out-of-skill-distance',distance};
    }
    return {admitted:true,policy:'source-player-camp-preloaded-no-incoming-admission',geometryObserved:false,resourceCallbackObserved:false};
  };
}
