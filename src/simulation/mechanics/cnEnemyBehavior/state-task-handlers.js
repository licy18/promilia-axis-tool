import {resolveEntityWrap} from './entity-task-handlers.js';
const f=Math.fround;

export function createStateTaskHandlers({world}){
  const self=context=>world.getEntity(world.selfId,context);
  const byRule=(rule,context)=>{
    if(rule===0)return world.getControllingEntity(context);
    if(rule===1)return world.getMainPlayerTarget(context);
    if(rule===2)return world.getLockTarget(self(context),context);
    if(rule===3)return self(context);
    if(rule===4)return world.getEntity(world.ownerId,context);
    throw new Error(`未接入的元素检查选择规则：${rule}`);
  };
  return (source,bindings,control)=>{
    const type=source.$type?.split('.').at(-1);
    if(type==='CheckEntityStatus')return {onCheck(context){
      const entity=resolveEntityWrap(bindings.read(source.target,null),world,context);if(!entity)return false;
      const state=world.entityState(entity,context);
      if(!state||!['valid','alive','active'].every(key=>typeof state[key]==='boolean'))throw new Error('Entity状态缺少实际世界证据');
      return state.valid&&state.alive&&(source.checkActive===false||state.active);
    }};
    if(type==='CheckElementExist')return {onCheck(context){
      const entity=byRule(source.rule??3,context);if(!entity)return false;
      return world.hasElement(entity,bindings.read(source.elementId),context);
    }};
    if(type==='SetEntityPropertyToBB')return {onUpdate(context){
      const entity=self(context),kind=source.propertySource??0;let value;
      if(kind===0)value=world.getBattleProperty(entity,source.battlePropertyTypeID??0,context);
      else if(kind===1){if((source.unitPropertyType??0)!==0)throw new Error('未接入的Unit属性');value=world.getUnitProperty(entity,'confrontDistance',context);}
      else if(kind===2)value=world.getAnimatorOverrideType(entity,context);
      else if(kind===3)value=world.getCurrentMoveType(entity,context);
      else if(kind===4)value=world.getWorldEnemyGroupType(entity,context);
      else throw new Error('未接入的属性来源');
      if(!Number.isFinite(value))throw new Error('缺少实际Entity属性，不以零补齐');
      bindings.write(source.BBVariable,f(value));control.end(true);
    }};
    if(type==='SkillPropertyExtractor')return {onStart(context){
      const skill=world.getSkillSlots(self(context),context)?.get(bindings.read(source.skillSlot));
      if(!skill){control.end(false);return;}
      if(source.skillPropertyType===1){
        if(!Number.isFinite(skill.skillDistance))throw new Error('技能施放距离尚未绑定');
        bindings.write(source.floatResult,f(skill.skillDistance));
      }else if(source.skillPropertyType===2)bindings.write(source.intResult,skill.id);
      control.end(true);
    }};
    if(type==='StopSkill')return {onStart(context){
      world.stopSkill({entity:self(context),context,reason:'source-ai-stop-node',stopNormalAttack:true});control.end(true);
    }};
    return null;
  };
}
