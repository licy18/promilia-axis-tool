import {cnHandoffNextActionKey} from '../../simulation/projection/cnHandoffGuides';

const handoffStatuses=new Set(['verified','candidate','unknown','blocked']);

function matchesHandoffVerification(data,queries){
  const guides=data.report?.handoffGuides;
  return data.resultMode==='verify-handoff'&&Array.isArray(queries)&&queries.length>0&&Array.isArray(guides)&&guides.length===queries.length&&
    queries.every((query,index)=>{
      const guide=guides[index];
      return query?.next&&typeof guide?.prefixKey==='string'&&guide.prefixKey.length>0&&
        guide.actorId===query.actorId&&guide.actionId===query.actionId&&
        (guide.anchorMs??null)===(query.anchorMs??null)&&guide.nextActionKey===cnHandoffNextActionKey(query.next)&&
        handoffStatuses.has(guide.status)&&(guide.status!=='verified'||Number.isFinite(guide.safe?.inputAtMs));
    });
}

export function startCnHeadlessWorker(input,fileName) {
  const worker=new Worker(new URL('./cnHeadlessWorker.js',import.meta.url),{type:'module'});
  let rejectPending,settled=false;
  const finish=()=>{settled=true;worker.terminate();};
  const promise=new Promise((resolve,reject)=>{
    rejectPending=reject;
    worker.onmessage=({data})=>{if(settled)return;finish();data.ok?resolve(data.report):reject(new Error(data.error));};
    worker.onerror=event=>{if(settled)return;finish();reject(new Error(event.message||'三测计算 worker 失败'));};
    try {worker.postMessage({input,fileName});} catch(error) {finish();reject(error);}
  });
  return {promise,cancel(){if(!settled){finish();rejectPending(new Error('三测计算已取消'));}}};
}

const canceled=()=>{
  const error=new Error('三测计算已取消或被较新输入替代');error.name='AbortError';return error;
};

// One running request and one latest pending request, as in Endaxis's worker
// service. Canceling an edit does not discard an already loaded worker realm.
export function createCnPlanningWorkerClient({createWorker=()=>new Worker(new URL('./cnHeadlessWorker.js',import.meta.url),{type:'module'}),onPerformance=()=>{}}={}){
  let worker=null,active=null,pending=null,last=null,sequence=0,disposed=false;
  const settle=(task,error,report)=>{
    if(task.settled)return;
    task.settled=true;error?task.reject(error):task.resolve(report);
  };
  function fail(error){
    const previous=worker;worker=null;previous?.terminate();
    for(const task of [active,pending])if(task)settle(task,error);
    active=null;pending=null;last=null;
  }
  function ensureWorker(){
    if(worker)return worker;
    const instance=createWorker();worker=instance;
    instance.onmessage=({data})=>{
      if(worker!==instance||!active||data.id!==active.id)return;
      const task=active;active=null;
      const sample={...data.performance,roundTripMs:performance.now()-task.postedAt,queueMs:task.postedAt-task.queuedAt,postMessageMs:task.postMessageMs,canceled:task.settled};
      if(data.ok&&task.resultMode==='verify-handoff'&&!matchesHandoffVerification(data,task.options.handoffQueries)){
        const error=new Error('当前计算 Worker 未返回匹配的衔接验证回执');
        error.code='CN_HANDOFF_VERIFICATION_UNAVAILABLE';
        settle(task,error);
      }else if(data.ok){
        if(!task.settled)last={key:task.key,report:data.report};
        settle(task,null,data.report);
      }else settle(task,new Error(data.error||'三测计算失败'));
      onPerformance(sample);pump();
    };
    instance.onerror=event=>{if(worker===instance)fail(new Error(event.message||'三测计算 worker 失败'));};
    instance.onmessageerror=()=>{if(worker===instance)fail(new Error('三测计算结果无法读取'));};
    return instance;
  }
  function pump(){
    if(active||!pending||disposed)return;
    const task=pending;pending=null;
    if(last?.key===task.key){
      settle(task,null,{...last.report,inputPath:task.fileName});
      onPerformance({cacheHit:true,roundTripMs:0,queueMs:performance.now()-task.queuedAt,postMessageMs:0});
      return;
    }
    active=task;
    try{
      const instance=ensureWorker();task.postedAt=performance.now();
      instance.postMessage({id:task.id,kind:'cn-planning',options:task.options,bossScope:task.bossScope,resultMode:task.resultMode,fileName:task.fileName});
      task.postMessageMs=performance.now()-task.postedAt;
    }catch(error){fail(error);}
  }
  const client={
    start(options,fileName,{bossScope=false,resultMode='full',handoffQueries}={}){
      const suppliedOptions=handoffQueries===undefined?options:{...options,handoffQueries};
      // Bind the cache key, outgoing request and reply validation to the input at enqueue time.
      const requestOptions=resultMode==='verify-handoff'?structuredClone(suppliedOptions):suppliedOptions;
      const task={id:++sequence,options:requestOptions,fileName,bossScope,resultMode,queuedAt:performance.now(),settled:false,
        key:JSON.stringify({options:requestOptions,bossScope,resultMode})};
      const promise=new Promise((resolve,reject)=>{task.resolve=resolve;task.reject=reject;});
      if(disposed)settle(task,canceled());
      else{
        if(pending)settle(pending,canceled());
        pending=task;pump();
      }
      return {promise,cancel({terminateActive=false}={}){
        if(task.settled&&!(terminateActive&&active===task))return;
        if(pending===task)pending=null;
        settle(task,canceled());
        // A completed gesture must not leave an obsolete synchronous replay
        // in front of its committed axis. Ordinary edit cancellation keeps
        // the warm realm; only an explicitly abandoned active job tears down.
        if(terminateActive&&active===task){
          const previous=worker;worker=null;active=null;previous?.terminate();pump();
        }
      }};
    },
    verifyHandoff(options,fileName,{bossScope=false,query}={}){
      return client.start(options,fileName,{bossScope,resultMode:'verify-handoff',handoffQueries:[query]});
    },
    dispose(){if(disposed)return;disposed=true;fail(canceled());},
  };
  return client;
}
