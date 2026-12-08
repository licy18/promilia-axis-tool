import {Status} from './behavior-tree-runtime.js';
const {Failure,Success,Running,Resting,Optional}=Status;

// Lifecycle wrappers around actual world handlers. No damage, targets,
// movement, resources or hero rules are implemented in this layer.
export function createBehaviorTaskFactory({createHandler,onEvent=()=>{}}){
  if(typeof createHandler!=='function')throw new Error('行为任务需要真实世界处理器');
  return function taskFactory(specification,bindings){
    const build=source=>{
      const type=source.$type?.split('.').at(-1),enabled=source._isDisabled!==true;
      let status=Resting,latch=false,runtimeEnabled=false,yieldValue=-1,current,startMs=0;
      const children=(source.actions??source.conditions??[]).map(build);
      let actionIndex=0,finished=[];
      const notify=(kind,extra={})=>onEvent({kind,nodeId:bindings.nodeId,taskType:source.$type,...current,...extra});
      const stop=(success=null)=>{
        if(status!==Running){if(success==null)latch=false;return;}
        latch=success!=null;status=success==null?Resting:success?Success:Failure;
        handler?.onStop?.(current,success==null);
        if(type==='ActionList')for(const child of children)if(child.enabled)child.reset(current);
        notify('task-stop',{interrupted:success==null,status});
      };
      const controls={end:stop,elapsedSeconds:()=>Math.fround((current.timeMs-startMs)/1000),
        yieldReturn:value=>{if(runtimeEnabled)yieldValue=value?1:0;},read:bindings.read,write:bindings.write};
      const handler=['ActionList','ConditionList'].includes(type)?null:createHandler(source,bindings,controls);
      if(!handler&&type!=='ActionList'&&type!=='ConditionList')throw new Error(`尚未绑定行为任务：${source.$type}`);
      const update=()=>{
        if(type!=='ActionList'){handler.onUpdate?.(current);return;}
        if(!children.length){stop(true);return;}
        if((source.executionMode??0)===1){
          for(let i=0;i<children.length;i++){
            if(finished[i])continue;
            if(!children[i].enabled){finished[i]=true;continue;}
            const result=children[i].execute(current);
            if(result===Failure){stop(false);return;}
            if(result===Success)finished[i]=true;
          }
          if(finished.every(Boolean))stop(true);
        }else for(let i=actionIndex;i<children.length;i++){
          if(children[i].enabled){
            const result=children[i].execute(current);
            if(result===Failure){stop(false);return;}
            if(result===Running){actionIndex=i;return;}
          }
          if(i===children.length-1)stop(true);
        }
      };
      return {enabled,
        execute(context){
          current=context;if(!enabled)return Optional;
          if(status===Running){update();latch=false;return status;}
          if(latch){latch=false;return status;}
          startMs=context.timeMs;status=Running;notify('task-start');
          if(type==='ActionList'){actionIndex=0;finished=children.map(()=>false);}else handler.onStart?.(context);
          if(status===Running)update();latch=false;return status;
        },
        reset(context){current=context;stop(null);},
        enable(context){
          current=context;if(runtimeEnabled||!enabled)return;runtimeEnabled=true;handler?.onEnable?.(context);
        },
        disable(context){
          current=context;if(!runtimeEnabled||!enabled)return;runtimeEnabled=false;handler?.onDisable?.(context);
          if(type==='ConditionList')for(const child of children)child.disable(context);
        },
        check(context){
          current=context;if(!enabled)return false;
          let result;
          if(yieldValue!==-1){result=yieldValue===1;yieldValue=-1;}
          else if(type==='ConditionList'){
            let passed=0;const all=(source.checkMode??0)===0;
            for(const child of children){
              if(!child.enabled){passed++;continue;}
              child.enable(context);
              if(child.check(context)){if(!all){result=true;break;}passed++;}
              else if(all){result=false;break;}
            }
            result??=passed===children.length;
          }else result=handler.onCheck?.(context)??false;
          return (source._invert??source.invert)===true?!result:result;
        },
        // The native YieldReturn coroutine expires on its host frame, not
        // when an arbitrary later AI tick finally observes the condition.
        expireYield(){yieldValue=-1;},
        snapshot(){return {status,runtimeEnabled,yieldValue,startMs};},
      };
    };
    return build(specification);
  };
}
