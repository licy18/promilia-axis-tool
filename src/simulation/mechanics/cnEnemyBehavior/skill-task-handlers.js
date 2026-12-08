import {resolveEntityWrap} from './entity-task-handlers.js';
const f=Math.fround;

// AI graph task to the one shared world. The world owns skill objects,
// native cooldown pools, target/range admission and program execution.
export function createSkillTaskHandlers({world,random}){
  const self=context=>world.getEntity(world.selfId,context);
  const target=(source,bindings,context)=>resolveEntityWrap(bindings.read(source.target,null),world,context);
  return (source,bindings,control)=>{
    const type=source.$type?.split('.').at(-1);
    if(type==='CheckSkillCastCondition')return {onCheck(context){
      const selectedSource=resolveEntityWrap(bindings.read(source.source,null),world,context)??self(context);
      const slots=world.getSkillSlots(selectedSource,context);
      if(!slots)return false;
      const mode=source.checkType??0,ignoreMask=source.IgnoreCheckMask??0;
      if(ignoreMask!==0||![0,1,2].includes(mode))throw new Error('技能检查mask或tag分支尚未接入');
      const current=world.currentSkill(selectedSource,context),targetEntity=target(source,bindings,context);
      const allow=slot=>world.checkAiSkill({entity:selectedSource,skill:slots.get(slot)??null,target:targetEntity,source,context}).admitted;
      let selected=-1;
      if(mode===0){const slot=bindings.read(source.slot);if(allow(slot))selected=slot;}
      else{
        const ordered=[...slots].sort((a,b)=>b[1].aiCastPriority-a[1].aiCastPriority),candidates=[];
        let priority=-1,total=0;
        for(const [slot,skill]of ordered){
          if(!(mode===1?slot!==0&&slot<=(source.maxSlot??100):(source.list??[]).includes(slot)))continue;
          if(skill.aiCastPriority<priority||!allow(slot))continue;
          priority=skill.aiCastPriority;candidates.push([slot,skill]);total=f(total+f(skill.aiCastWeight));
        }
        if(candidates.length===1)selected=candidates[0][0];
        else if(candidates.length>1){
          const sample=f(random());if(sample<0||sample>1)throw new Error('技能选择随机值越界');
          let die=f(sample*total);
          for(const [slot,skill]of candidates){die=f(die-f(skill.aiCastWeight));if(die<=0){selected=slot;break;}}
        }
      }
      if(selected<=0)return false;
      if(source.isNormalAttackInterruptCheck&&current?.skillId>0&&!world.isNormalAttackInterrupt(selectedSource,context))return false;
      bindings.write(source.skillCheckResult,selected);return true;
    }};
    if(type!=='CastSkill')return null;
    if(source.isPassiveSkill)throw new Error('AI被动施法分支尚未接入');
    let skill=null,canInterrupt=true,groupCdFailed=false;
    const stop=context=>world.stopSkill({entity:self(context),context,reason:'source-ai-task-stop'});
    return {onStart(context){
      const entity=self(context),slot=bindings.read(source.slot);
      skill=world.getSkillSlots(entity,context)?.get(slot)??null;groupCdFailed=false;canInterrupt=true;
      if(!skill)return;
      const targetEntity=target(source,bindings,context);
      const positionTarget=skill.targetType===2?world.getControllingEntity(context):targetEntity;
      const targetPosition=world.resolveAiTargetPosition({entity,target:positionTarget,offset:source.offset??{x:0,y:0,z:0},context});
      if(source.isNormalAttackInterruptCheck){
        const current=world.currentSkill(entity,context);
        canInterrupt=!current||current.skillId<0||world.isNormalAttackInterrupt(entity,context);
        if(!canInterrupt)return;
        stop(context);
      }
      // Native CastSkill clears lock data before checking cast conditions.
      world.setLockTarget(entity,null,context);world.setLockPosition(entity,{x:0,y:0,z:0},context);
      if(targetEntity)world.setLockTarget(entity,targetEntity,context);
      if(targetPosition&&['x','y','z'].some(axis=>targetPosition[axis]!==0))world.setLockPosition(entity,targetPosition,context);
      const admission=world.admitAiCast({entity,skill,target:targetEntity,source,context});
      groupCdFailed=admission.reason==='source-ai-group-cooldown';
      if(!admission.admitted)return;
      world.startSkill({entity,skill,target:targetEntity,slot,context,origin:{kind:'source-ai-cast',nodeId:bindings.nodeId,
        ignoreSkillCd:true,ignoreCheckSkillCondition:true,isRotateToTarget:false}});
    },onUpdate(context){
      if(!skill||source.isNormalAttackInterruptCheck&&!canInterrupt){control.end(false);return;}
      if(source.isJudgleCD&&groupCdFailed){groupCdFailed=false;control.end(false);return;}
      if(world.currentSkill(self(context),context)?.skillId!==skill.id)control.end(true);
    },onStop(context){if(source.isEndActionStopSkilling!==false)stop(context);}};
  };
}
