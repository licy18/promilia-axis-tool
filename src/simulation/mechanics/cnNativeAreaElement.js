// AreaElement.Execute/OnUpdate/Check lifecycle on the existing entity phase.
// Geometry and effects remain supplied by that world; this is not a second
// collision or element engine. BaseElement lifetime stays with the world.
// WithDelete children retain their owner; WithoutDelete children do not.
export function resolveCnNativeAreaSource(element){
  const f=element?.data.fields,withDelete=f?.ElementAddListWithDelete,withoutDelete=f?.ElementAddListWithoutDelete;
  if(element?.source.type!=='ConfigTAreaElementParams'||f.ShapeType?.rawValue!==0||f.executeTargetType?.rawValue!==0||f.snapshot!==false||
      f.InjectOnEnter!==false||f.combineType?.rawValue!==3||!Number.isSafeInteger(f.CheckInterval)||f.CheckInterval<=0||
      !Number.isFinite(f.Radius)||f.Radius<=0||!Number.isFinite(f.Height)||f.Height<=0||
      !Array.isArray(withDelete)||!Array.isArray(withoutDelete))return null;
  const following=f.Duration===-1&&f.OnGround===false&&f.FollowWithXZ===true&&f.FollowWithY===true&&
    ['x','y','z'].every(axis=>f.Offset?.[axis]===0)&&withDelete.length===1&&!withoutDelete.length&&withDelete[0].fields.CampType?.rawValue===1;
  const fixed=Number.isSafeInteger(f.Duration)&&f.Duration>0&&f.OnGround===true&&f.FollowWithXZ===false&&f.FollowWithY===false&&
    ['x','y','z'].every(axis=>Number.isFinite(f.Offset?.[axis]));
  const stationary=fixed&&f.TargetType==='2'&&!withDelete.length&&withoutDelete.length===1&&withoutDelete[0].fields.CampType?.rawValue===2;
  const ownedFriendly=fixed&&typeof f.TargetType==='string'&&/^\d+$/.test(f.TargetType)&&
    (BigInt(f.TargetType)&2050n)!==0n&&withDelete.length>0&&!withoutDelete.length&&withDelete.every(row=>row.fields.CampType?.rawValue===2);
  if(ownedFriendly){
    const children=withDelete.map(row=>row.fields.ElementParamsUID);
    if(children.some(uid=>!uid||uid.null||uid.localId==null||!uid.assetPath))return null;
    return {children:children.map(uid=>`${uid.assetPath}|${uid.localId}`),targetMask:f.TargetType,withDelete:true,
      mode:'stationary-friendly-owned',campType:2};
  }
  if(!following&&!stationary)return null;
  const row=(following?withDelete:withoutDelete)[0].fields,uid=row.ElementParamsUID;
  if(!uid||uid.null||uid.localId==null||!uid.assetPath)return null;
  return {sourceKey:`${uid.assetPath}|${uid.localId}`,withDelete:following,mode:following?'following-enemy':'stationary-friendly',campType:row.CampType.rawValue};
}
export function createCnNativeAreaElement({element,origin,queryTargets,emit}){
  const f=element?.data.fields,float=Math.fround,profile=resolveCnNativeAreaSource(element);
  if(!profile||typeof queryTargets!=='function'||typeof emit!=='function')throw new Error('区域需要当前已解析Cylinder和明确世界重叠查询');
  const {sourceKey}=profile,children=profile.children??[sourceKey],id=`${origin.id}:area`;
  let lastTime=origin.timeMs,remaining=0,started=false,stopped=false,checkOrdinal=0,targets=new Set();
  const journal=[];
  const send=(context,targetId,operation,index)=>{
    for(const child of children){
      emit({...origin,id:`${id}:${operation}:${checkOrdinal}:${index}`,timeMs:context.timeMs,
        sourceSequencePath:[...context.sourceSequencePath,index],sourceAreaInstanceId:id,
        sourceAreaOperation:operation,sourceAreaOwned:profile.withDelete,targetId,sourceKey:child});
      index++;
    }
    return index;
  };
  const check=context=>{
    remaining=float(f.CheckInterval/1000);
    const query=queryTargets({element,origin,context,shape:'cylinder',radius:f.Radius,height:f.Height,campType:profile.campType});
    if(query?.policy!=='stationary-default-hit-area-overlap-reference'||query.geometryObserved!==false||
        !Array.isArray(query.targetIds)||new Set(query.targetIds).size!==query.targetIds.length)
      throw new Error('区域必须声明默认命中重叠参考，不能冒充实测碰撞');
    const next=new Set(query.targetIds);let index=0;
    if(profile.withDelete)for(const targetId of targets)if(!next.has(targetId))index=send(context,targetId,'clear',index);
    // InjectOnEnter=false means every check applies/refreshes the child.
    for(const targetId of next)index=send(context,targetId,'apply',index);
    targets=next;journal.push({kind:'native-area-check',timeMs:context.timeMs,checkOrdinal:checkOrdinal++,
      targetIds:[...targets],policy:query.policy,geometryObserved:false});
  };
  const clear=(context,reason)=>{let index=0;
    if(profile.withDelete)for(const targetId of targets)index=send(context,targetId,'clear',index);
    targets.clear();journal.push({kind:'native-area-clear',timeMs:context.timeMs,reason});};
  return {
    id,
    start(context){if(started)throw new Error('区域不能重复Execute');started=true;lastTime=context.timeMs;check(context);},
    update(context){
      if(!started||stopped||context.timeMs<=lastTime)return;
      remaining=float(remaining-float((context.timeMs-lastTime)/1000));lastTime=context.timeMs;
      if(remaining<=0)check(context);
    },
    clear(context){if(!stopped)clear(context,'source-executor-left-field');},
    stop(context){if(stopped)return;stopped=true;clear(context,'source-executor-removed');},
    snapshot(){return {id,elementId:f.elementConfigId,...(sourceKey?{childSourceKey:sourceKey}:{childSourceKeys:children}),started,stopped,remainingSeconds:remaining,
      targetIds:[...targets],journal:[...journal],geometryObserved:false,hostPhaseObserved:false};},
  };
}
