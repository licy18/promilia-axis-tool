// EntityWrap.entity resolves ControllingEntity at read time when isMain=true.
// Owner references retain their own entity ID independently of that switch.
export function entityWrap(entityId,{tag=0,isMain=false,unitId=0}={}){
  return {policy:'source-entity-wrap',entityId:entityId??null,tag,isMain,unitId};
}
export function resolveEntityWrap(value,world,context){
  if(value==null)return null;
  if(value.policy!=='source-entity-wrap')throw new Error('Entity任务需要来源EntityWrap');
  return value.isMain?world.getControllingEntity(context):world.getEntity(value.entityId,context);
}

export function createEntityTaskHandlers({world}){
  if(world?.entityKind!=='enemy'||typeof world.getEntity!=='function'||typeof world.getControllingEntity!=='function'||!world.selfId)
    throw new Error('Entity任务需要同一世界的实例与主控查询');
  return (source,bindings,control)=>{
    if(!source.$type?.endsWith('.SelectEntity'))return null;
    let lastResultTimeMs=0;
    return {onStart(context){
      const rule=source.rule??0;
      if(![0,1,2,3,4].includes(rule))throw new Error(`尚未接入Entity选择规则：${rule}`);
      let entity=null;
      if(rule===0)entity=world.getControllingEntity(context);
      if(rule===1){
        if(typeof world.getMainPlayerTarget!=='function')throw new Error('缺少实际玩家目标查询');
        entity=world.getMainPlayerTarget(context);
      }
      if(rule===2){
        const origin=resolveEntityWrap(bindings.read(source.entityParam,null),world,context);
        if(!origin)throw new Error('EntityCurrentTarget来源实体为空');
        if(typeof world.getLockTarget!=='function')throw new Error('缺少实体锁目标查询');
        entity=world.getLockTarget(origin,context);
      }
      if(rule===3)entity=world.getEntity(world.selfId,context);
      if(rule===4)entity=world.getEntity(world.ownerId,context);
      const selected=entityWrap(entity?.id,{tag:rule,isMain:rule===0,unitId:rule===3?world.worldUnitId??0:0});
      if(rule===1||rule===2){
        const unlockTime=bindings.read(source.unlockTimeOpen,false),unlockDistance=bindings.read(source.unlockDisOpen,false);
        let replace=!!entity||!unlockTime&&!unlockDistance;
        if(!entity&&unlockTime&&Math.fround((context.timeMs-lastResultTimeMs)/1000)>=bindings.read(source.unlockTime))replace=true;
        if(!entity&&unlockDistance){
          const prior=resolveEntityWrap(bindings.read(source.result,null),world,context);
          if(prior){
            if(typeof world.distanceSquared!=='function')throw new Error('缺少实际实体距离查询');
            const distance=bindings.read(source.unlockDis),self=world.getEntity(world.selfId,context);
            if(world.distanceSquared(self,prior,context)>=Math.fround(distance*distance))replace=true;
          }
        }
        if(replace){bindings.write(source.result,selected);lastResultTimeMs=context.timeMs;}
        // Native Counterattack only registers PetEntity/Pet handlers. This
        // Q summon is an Enemy Monster; it must not acquire a Pet callback.
      }else bindings.write(source.result,selected);
      control.end(rule===4&&!entity?false:true);
    }};
  };
}
