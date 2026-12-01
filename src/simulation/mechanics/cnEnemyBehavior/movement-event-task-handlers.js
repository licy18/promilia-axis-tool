import {resolveEntityWrap} from './entity-task-handlers.js';
const f=Math.fround;

// The shared world owns movement integration, terrain/path queries and
// resource/state gates. Task lifecycle only configures and retires handles.
export function createMovementEventTaskHandlers({world}){
  const resolve=(p,b,c)=>resolveEntityWrap(b.read(p,null),world,c);
  return (source,bindings,control)=>{
    const type=source.$type?.split('.').at(-1);
    if(type==='OnEntityCastSkill'){
      let unsubscribe=null,monitor=null;
      return {onEnable(context){
        monitor=resolve(source.targetEntity,bindings,context);
        if(monitor)unsubscribe=world.subscribeCastSkill(monitor,skill=>{
          const own=world.getSkillSlots(monitor,world.currentContext())?.get(bindings.read(source.skillSlot));
          if(!own)throw new Error('被监听实体缺少来源技能槽');
          if(own.id===skill.id)control.yieldReturn(true);
        },context);
      },onDisable(){unsubscribe?.();unsubscribe=null;monitor=null;},onCheck(){return false;}};
    }
    if(!['EngageMove','EngageMove4','MoveToPosition','MoveTowards'].includes(type))return null;
    let handle=null,timer=0,autoFinish=false;
    const self=context=>world.getEntity(world.selfId,context);
    return {onStart(context){
      const settings=world.resolveMovementParameters({entity:self(context),source,bindings,context});
      if(!settings||settings.sourceTaskType!==type)throw new Error('缺少来源移动参数解析，不以原地空动作替代');
      handle=world.startMovement({entity:self(context),sourceTaskType:type,settings,context});
      if(!handle)throw new Error('原世界未创建移动处理器');
      if(['EngageMove','EngageMove4'].includes(type)){
        const duration=source.duration==null?-1:bindings.read(source.duration,0);
        if(duration>=0)timer=world.globalTimeSeconds(context);
        autoFinish=type==='EngageMove'&&[2,4].includes(source.moveType)&&source.autoFinish===true;
      }
    },onUpdate(context){
      if(!handle||!world.movementValid(handle,context)){control.end(true);return;}
      if(['EngageMove','EngageMove4'].includes(type)){
        const duration=source.duration==null?-1:bindings.read(source.duration,0);
        if(timer>0&&f(world.globalTimeSeconds(context)-timer)>f(duration)){timer=0;control.end(true);return;}
        if((autoFinish||type==='EngageMove4')&&world.movementFinished(handle,context)){control.end(true);return;}
      }
      // Native MoveToPosition always refreshes its target, Engage variants
      // refresh target/direction each update, MoveTowards only when requested.
      if(type!=='MoveTowards'||source.keepUpdateDir)world.updateMovementTarget({handle,source,bindings,context});
      if(type==='MoveToPosition'&&(source.positionType??0)===1&&!resolve(source.targetEntity,bindings,context)){
        control.end(true);return;
      }
      const target=type==='MoveToPosition'?resolve(source.targetEntity,bindings,context):type==='MoveTowards'?
        (source.IsLookAtIk?resolve(source.targetEntity,bindings,context):null):source.lookAtEntity?resolve(source.lookAtEntity,bindings,context):null;
      if(type==='MoveToPosition'?!source.disableLookAtIk:type!=='MoveTowards'||source.IsLookAtIk)world.setAiTarget(self(context),target,context);
    },onStop(context){
      if(handle)world.killMovement(handle,context);world.setAiTarget(self(context),null,context);
      handle=null;timer=0;autoFinish=false;
    }};
  };
}
