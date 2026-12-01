import {createBehaviorTreeRuntime,createBehaviorTreeHost} from './behavior-tree-runtime.js';
import {createBehaviorTaskFactory} from './behavior-task-runtime.js';
import {createBlackboardTaskHandlers} from './blackboard-task-handlers.js';
import {createEntityTaskHandlers} from './entity-task-handlers.js';
import {createSkillTaskHandlers} from './skill-task-handlers.js';
import {createStateTaskHandlers} from './state-task-handlers.js';
import {createSpatialTaskHandlers} from './spatial-task-handlers.js';
import {createMovementEventTaskHandlers} from './movement-event-task-handlers.js';

// A single behavior agent is intended to be driven by the existing Native
// world phase. The injected world remains the only entity/effect/skill owner.
export function createEnemyBehaviorAgent({graph,world,random}){
  let current=null,stopped=false;
  const journal=[],errors=[],tasks=new Set(),worldApi={...world,currentContext:()=>current};
  const record=event=>{journal.push(event);if(event.kind==='node-error')errors.push(event);};
  const factories=[createBlackboardTaskHandlers({random}),createEntityTaskHandlers({world:worldApi}),
    createSkillTaskHandlers({world:worldApi,random}),createStateTaskHandlers({world:worldApi}),
    createSpatialTaskHandlers({world:worldApi}),createMovementEventTaskHandlers({world:worldApi})];
  const createTask=createBehaviorTaskFactory({createHandler:(source,bindings,control)=>{
    for(const factory of factories){const handler=factory(source,bindings,control);if(handler)return handler;}
    throw new Error(`尚未接入的Enemy行为任务：${source.$type}`);
  },onEvent:record});
  const tree=createBehaviorTreeRuntime({graph,random,createTask:(source,bindings)=>{
    const task=createTask(source,bindings);tasks.add(task);return task;
  },onEvent:record});
  const host=createBehaviorTreeHost({tree,updateInterval:graph.derivedData?.updateInterval??0,repeat:graph.derivedData?.repeat??true});
  return {
    advance(context){
      if(stopped)throw new Error('已经销毁的Enemy Agent不能继续执行');
      current=context;const result=host.advance(context);journal.push({kind:'source-ai-host-update',...result});return result;
    },
    expireConditionYields(){for(const task of tasks)task.expireYield();},
    hasUnresolved(){return errors.length>0;},
    stop(context){if(stopped)return;current=context;host.stop(context);stopped=true;},
    snapshot(){return {...tree.snapshot(),stopped,blackboard:Object.fromEntries(tree.blackboard),
      unresolved:[...errors],hostPhaseObserved:false};},
    journal,
  };
}
