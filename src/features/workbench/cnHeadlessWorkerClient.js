import {cnHandoffNextActionKey} from '../../simulation/projection/cnHandoffGuides';
import {unpackCnEditFastResponse} from '../../simulation/projection/cnEditOverlayProjection';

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

export function createCnPlanningWorkerClient({createWorker=()=>new Worker(new URL('./cnHeadlessWorker.js',import.meta.url),{type:'module'}),onPerformance=()=>{}}={}){
  const interactive=createCnPlanningWorkerLane({createWorker,onPerformance});
  const settlement=createCnPlanningWorkerLane({createWorker,onPerformance,settlement:true});
  return {
    start(options,fileName,settings={}){
      const resultMode=settings.resultMode??'full';
      const policy=settings.policy??options?.policy??'strict';
      const isSettlementMode=resultMode==='full'||resultMode==='edit-fast';
      if(isSettlementMode||resultMode==='timeline')
        settlement.cancelObsolete(editIdentity(options,settings.bossScope??false,policy));
      return (isSettlementMode?settlement:interactive).start(options,fileName,settings);
    },
    verifyHandoff:interactive.verifyHandoff,
    dispose(){interactive.dispose();settlement.dispose();},
  };
}

function editIdentity(options,bossScope,policy='strict'){
  const {handoffQueries,...edit}=options??{};
  return JSON.stringify({edit,bossScope,policy});
}

// Each lane has one active request and one latest pending request.
function createCnPlanningWorkerLane({createWorker,onPerformance,settlement=false}){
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
      if(worker!==instance||!active||data.id!==active.id||
          settlement&&(data.ok||data.requestKey!==undefined)&&data.requestKey!==active.key)return;
      const task=active;active=null;
      if(task.resultMode==='edit-fast'){
        try{data=unpackCnEditFastResponse(data);}
        catch(error){settle(task,error);pump();return;}
      }
      const sample={...data.performance,resultMode:task.resultMode,roundTripMs:performance.now()-task.postedAt,queueMs:task.postedAt-task.queuedAt,postMessageMs:task.postMessageMs,canceled:task.settled};
      if(data.ok&&task.resultMode==='verify-handoff'&&!matchesHandoffVerification(data,task.options.handoffQueries)){
        const error=new Error('当前计算 Worker 未返回匹配的衔接验证回执');
        error.code='CN_HANDOFF_VERIFICATION_UNAVAILABLE';
        settle(task,error);
      }else if(data.ok&&data.partial===true&&data.editOverlay){
        settle(task,null,{
          kind:'cn-edit-partial-result',
          partial:true,
          policy:data.policy??task.policy,
          report:null,
          error:data.error??'',
          editOverlay:data.editOverlay,
        });
      }else if(data.ok){
        if(!task.settled&&!data.partial&&data.report)last={key:task.key,report:data.report};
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
      instance.postMessage({id:task.id,kind:'cn-planning',options:task.options,bossScope:task.bossScope,resultMode:task.resultMode,
        policy:task.policy,...(task.revision!==undefined?{revision:task.revision}:{}),fileName:task.fileName,
        ...(settlement?{requestKey:task.key}:{})});
      task.postMessageMs=performance.now()-task.postedAt;
    }catch(error){fail(error);}
  }
  const client={
    start(options,fileName,{bossScope=false,resultMode='full',handoffQueries,policy,revision}={}){
      const resolvedPolicy=policy??options?.policy??'strict';
      const resolvedRevision=revision!==undefined?revision:options?.revision;
      const suppliedOptions=handoffQueries===undefined?options:{...options,handoffQueries};
      // Bind the cache key, outgoing request and reply validation to the input at enqueue time.
      const requestOptions=resultMode==='verify-handoff'?structuredClone(suppliedOptions):suppliedOptions;
      const task={id:++sequence,options:requestOptions,fileName,bossScope,resultMode,policy:resolvedPolicy,
        ...(resolvedRevision!==undefined?{revision:resolvedRevision}:{}),queuedAt:performance.now(),settled:false,
        ...(settlement?{editKey:editIdentity(requestOptions,bossScope,resolvedPolicy)}:{}),
        key:JSON.stringify({options:requestOptions,bossScope,resultMode,policy:resolvedPolicy})};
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
    cancelObsolete(editKey){
      if(active&&active.editKey!==editKey)fail(canceled());
      else if(pending&&pending.editKey!==editKey){settle(pending,canceled());pending=null;}
    },
    dispose(){if(disposed)return;disposed=true;fail(canceled());},
  };
  return client;
}
