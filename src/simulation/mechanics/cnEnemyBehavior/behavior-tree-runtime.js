// Current client NodeCanvas subset. Game tasks delegate to the shared world.
export const Status=Object.freeze({Failure:0,Success:1,Running:2,Resting:3,Error:4,Optional:5});
const {Failure,Success,Running,Resting,Optional}=Status,f=Math.fround;
const allowed=new Set(['Parallel','Selector','Sequencer','ConditionalEvaluator','Remapper','Interruptor',
  'ProbabilitySelector','Repeater','BinarySelector','ActionNode','ConditionNode']);

export function createBehaviorTreeRuntime({graph,createTask,random,onEvent=()=>{}}){
  if(!graph?.nodes?.length||!Array.isArray(graph.connections)||typeof createTask!=='function'||typeof random!=='function')
    throw new Error('行为树需要当前图、真实任务工厂及显式随机来源');
  const blackboard=new Map(),variableNames=new Map();let frameContext;
  for(const [name,value]of Object.entries(graph.localBlackboard?._variables??{})){
    const type=value.$type??'',empty=type.includes('Boolean')?false:type.includes('Single')||type.includes('Int32')?0:null;
    blackboard.set(name,structuredClone(value._value??empty));if(value._id)variableNames.set(value._id,name);
  }
  const read=(parameter,fallback=0)=>{
    const name=parameter?._name||variableNames.get(parameter?._targetVariableID);
    if(name){
      if(!blackboard.has(name)){
        // Current BBParameter<T>.value tries a live named binding and then
        // returns default(T), not its configured literal, if no getter binds.
        const value=typeof fallback==='boolean'?false:typeof fallback==='number'?0:structuredClone(fallback);
        onEvent({kind:'source-blackboard-unbound-default',name,value,...frameContext});return value;
      }
      return blackboard.get(name);
    }
    return parameter?._value??fallback;
  };
  const write=(parameter,value)=>{
    const name=typeof parameter==='string'?parameter:parameter?._name||variableNames.get(parameter?._targetVariableID);
    if(!name||!blackboard.has(name))throw new Error('行为树不能写入不存在的黑板变量');blackboard.set(name,value);
  };
  const nodes=new Map(graph.nodes.map(source=>{
    const type=source.$type?.split('.').at(-1),id=String(source.$id);
    if(!allowed.has(type))throw new Error(`未接入的行为树节点：${type}`);
    return [id,{id,type,source,status:Resting,children:[],index:0,iteration:1,selected:0,accessed:false,
      lastIndex:-1,repeats:0,task:null,enabled:false,finished:new Set(),weights:[],failed:new Set()}];
  }));
  if(nodes.size!==graph.nodes.length)throw new Error('行为树节点ID重复');
  for(const [index,source]of graph.connections.entries()){
    const from=nodes.get(String(source._sourceNode?.$ref)),to=nodes.get(String(source._targetNode?.$ref));
    if(!from||!to)throw new Error('行为树连接目标缺失');
    from.children.push({id:index,to,status:Resting,active:source._isDisabled!==true});
  }
  let running=true,rootStatus=Resting;
  const root=nodes.get(String(graph.primeNode?.$ref??graph.nodes[0].$id));
  const emit=(node,kind,extra={})=>onEvent({nodeId:node.id,nodeType:node.type,kind,...frameContext,...extra});
  const task=node=>{
    if(!node.task){const specification=node.source._action??node.source._condition;
      if(specification)node.task=createTask(specification,{nodeId:node.id,read,write,blackboard});}
    return node.task;
  };
  const enable=node=>{if(!node.enabled){task(node)?.enable?.(frameContext);node.enabled=true;}};
  const check=node=>{enable(node);return task(node)?.check(frameContext)??false;};
  const resetConnection=(edge,recursively=true)=>{
    if(edge.status===Resting)return;edge.status=Resting;if(recursively)resetNode(edge.to,recursively);
  };
  const resetNode=(node,recursively=true)=>{
    if(node.status===Resting||node.resetting)return;
    if(node.type==='ActionNode')task(node)?.reset?.(frameContext);
    if(['ConditionNode','ConditionalEvaluator','Interruptor','BinarySelector'].includes(node.type)){
      if(node.enabled)task(node)?.disable?.(frameContext);node.enabled=false;
    }
    node.index=0;node.iteration=1;node.accessed=false;node.finished.clear();node.failed.clear();node.weights=[];
    if(node.source.random===true){
      for(let i=node.children.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[node.children[i],node.children[j]]=[node.children[j],node.children[i]];}
    }
    node.status=Resting;node.resetting=true;emit(node,'node-reset');
    for(const edge of node.children)resetConnection(edge,recursively);
    node.resetting=false;
  };
  const executeConnection=edge=>{
    if(!edge||!edge.active)return Optional;
    return edge.status=executeNode(edge.to);
  };
  const resetRunning=node=>{for(const edge of node.children)if(edge.status===Running)resetConnection(edge);};
  const executeNode=node=>{
    if(!running)return node.status;
    try{
    const a=node.source,edges=node.children,old=node.status;
    let result;
    if(node.type==='ActionNode'){
      result=!a._action?Optional:old===Resting||old===Running?task(node).execute(frameContext):old;
    }else if(node.type==='ConditionNode')result=!a._condition?Optional:check(node)?Success:Failure;
    else if(node.type==='Selector'||node.type==='Sequencer'){
      const sequence=node.type==='Sequencer',terminal=sequence?Failure:Success;
      result=sequence?Success:Failure;
      for(let i=a.dynamic?0:node.index;i<edges.length;i++){
        const status=executeConnection(edges[i]);
        if(status===Running||status===terminal){
          if(a.dynamic&&i<node.index)for(let j=i+1;j<=node.index;j++)resetConnection(edges[j]);
          if(status===Running)node.index=i;
          if(status===terminal&&sequence){node.index=0;if(a.reset)for(const edge of edges)resetConnection(edge);}
          result=status;break;
        }
      }
      if(sequence&&result===Success){node.index=0;if(a.reset)for(const edge of edges)resetConnection(edge);}
    }else if(node.type==='Parallel'){
      result=Resting;
      for(let i=0;i<edges.length;i++){
        const done=node.finished.has(i),edge=edges[i];
        if(!a.dynamic&&done)continue;
        if(edge.status!==Running&&done)resetConnection(edge);
        const status=executeConnection(edge);
        if(result===Resting&&status===Failure&&[0,2].includes(a.policy??0))result=Failure;
        if(result===Resting&&status===Success&&[1,2].includes(a.policy??0))result=Success;
        if(status!==Running&&!done)node.finished.add(i);
      }
      if(result!==Resting)resetRunning(node);
      else if(node.finished.size===edges.length){
        resetRunning(node);result=(a.policy??0)===0?Success:(a.policy??0)===1?Failure:Running;
      }else result=Running;
    }else if(node.type==='ConditionalEvaluator'){
      if(!edges[0])result=Optional;
      else if(!a._condition)result=executeConnection(edges[0]);
      else if(a.isDynamic){if(check(node))result=executeConnection(edges[0]);else{resetConnection(edges[0]);result=a.conditionFailReturn??0;}}
      else{if(old!==Running)node.accessed=check(node);result=node.accessed?executeConnection(edges[0]):a.conditionFailReturn??0;}
    }else if(node.type==='Interruptor'){
      if(!edges[0])result=Optional;
      else if(!a._condition||!check(node))result=executeConnection(edges[0]);
      else{if(edges[0].status===Running)resetConnection(edges[0]);result=Failure;}
    }else if(node.type==='BinarySelector'){
      if(!a._condition||edges.length<2)result=Optional;
      else{if(a.dynamic||old===Resting){const prior=node.selected;node.selected=check(node)?0:1;if(node.selected!==prior)resetConnection(edges[prior]);}
        result=executeConnection(edges[node.selected]);}
    }else if(node.type==='Remapper'){
      const status=executeConnection(edges[0]);result=status===Success?a.successRemap??1:status===Failure?a.failureRemap??0:status;
    }else if(node.type==='Repeater'){
      if(!edges[0])result=Optional;
      else{
        if(edges[0].status!==Running)resetConnection(edges[0]);
        const status=executeConnection(edges[0]),mode=a.repeaterMode??0;
        if([Resting,Running].includes(status))result=Running;
        else if(mode===0){result=node.iteration>=read(a.repeatTimes,1)?status:Running;if(result===Running)node.iteration++;}
        else if(mode===1)result=status===(a.repeatUntilStatus??1)?status:Running;
        else result=Running;
      }
    }else if(node.type==='ProbabilitySelector'){
      if(old===Resting){
        node.dice=f(random());node.failWeight=f(read(a.failChance));node.total=node.failWeight;
        node.weights=edges.map((_,i)=>f(read(a.childWeights?.[i],1)));
        for(const [i,value]of node.weights.entries())if(!a.withoutRepeat||i!==node.lastIndex||node.repeats<read(a.repeatMaxCount))node.total=f(node.total+value);
      }
      let probability=f(node.failWeight/node.total);result=Failure;
      if(!(node.dice<probability))for(let i=0;i<edges.length;i++){
        if(node.failed.has(i)||a.withoutRepeat&&node.lastIndex===i&&node.repeats>=read(a.repeatMaxCount))continue;
        probability=f(probability+f(node.weights[i]/node.total));if(!(node.dice<=probability))continue;
        const status=executeConnection(edges[i]);
        if([Success,Running].includes(status)){
          if(a.withoutRepeat&&status===Success){node.repeats=node.lastIndex===i?node.repeats+1:0;node.lastIndex=i;}
          result=status;break;
        }
        if(status===Failure){node.failed.add(i);node.total=f(node.total-node.weights[i]);result=Running;break;}
      }
    }
    if(!Number.isInteger(result)||result<0||result>5)throw new Error(`行为树任务返回无效状态：${node.id}`);
    node.status=result;emit(node,'node-status',{before:old,after:result});return result;
    }catch(error){node.status=Status.Error;emit(node,'node-error',{message:error.message});return Status.Error;}
  };
  // Actual graph start initialises selectors and random ordering before Tick.
  for(const node of nodes.values())if(node.source.random===true){node.status=Success;resetNode(node);}
  return {read,write,blackboard,nodes,
    tick(context){frameContext=context;if(rootStatus!==Running)resetNode(root);return rootStatus=executeNode(root);},
    reset(context){frameContext=context;resetNode(root);rootStatus=Resting;},
    stop(context){frameContext=context;resetNode(root);rootStatus=Resting;running=false;},
    snapshot(){return {rootStatus,running,nodeStates:Object.fromEntries([...nodes].map(([id,node])=>[id,node.status]))};},
  };
}

// BehaviourTree.OnGraphUpdate checks the previous counter, resets it to zero,
// then adds this host update's Unity delta. It is not an exact interval timer.
export function createBehaviorTreeHost({tree,updateInterval,repeat=true}){
  if(!tree||!Number.isFinite(updateInterval)||updateInterval<0)throw new Error('AI宿主需要明确更新间隔');
  const interval=f(updateInterval);let counter=interval,last=-1,stopped=false;
  return {
    advance(context){
      if(!Number.isSafeInteger(context.timeMs)||context.timeMs<=last||!Number.isFinite(context.deltaSeconds)||context.deltaSeconds<0)
        throw new Error('AI宿主时钟必须单调，且不能重放同一帧');
      last=context.timeMs;if(stopped)return {timeMs:context.timeMs,ticked:false,stopped};
      let status,ticked=false;
      if(counter>=interval){counter=0;status=tree.tick(context);ticked=true;if(status!==Running&&!repeat){tree.stop(context);stopped=true;}}
      if(interval>0)counter=f(counter+f(context.deltaSeconds));
      return {timeMs:context.timeMs,ticked,status,counterSeconds:counter,stopped,hostPhaseObserved:false};
    },
    stop(context){if(!stopped)tree.stop(context);stopped=true;},
  };
}
