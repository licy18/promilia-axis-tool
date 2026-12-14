import {it,expect,vi} from 'vitest';
import {createCnPlanningWorkerClient} from '../../features/workbench/cnHeadlessWorkerClient';
import {cnHandoffNextActionKey} from '../../simulation/projection/cnHandoffGuides';

function verification(query,status='verified',prefixKey='axis'){
  return {handoffGuides:[{actorId:query.actorId,actionId:query.actionId,anchorMs:query.anchorMs??null,
    nextActionKey:cnHandoffNextActionKey(query.next),status,prefixKey,
    safe:status==='verified'?{inputAtMs:1480,effectiveAtMs:1480,evidence:'replayed'}:null}]};
}

function harness(){
  const workers=[],onPerformance=vi.fn();
  const client=createCnPlanningWorkerClient({createWorker:()=>{
    const worker={postMessage:vi.fn(),terminate:vi.fn()};workers.push(worker);return worker;
  },onPerformance});
  const reply=(worker,index,report={kind:'full-report'},resultMode)=>{
    const request=worker.postMessage.mock.calls[index][0];worker.onmessage({data:{id:request.id,requestKey:request.requestKey,ok:true,report,resultMode,performance:{compileMs:2}}});
  };
  return {client,workers,reply,onPerformance};
}
it('reuses one worker and only returns a cached report for the identical semantic input',async()=>{
  const {client,workers,reply}=harness();
  const first=client.start({actions:[{id:'a',startMs:0}]},'preview',{bossScope:true});reply(workers[0],0,{kind:'full-report',inputPath:'preview',totals:{damage:7}});
  await expect(first.promise).resolves.toMatchObject({totals:{damage:7}});expect(workers[0].terminate).not.toHaveBeenCalled();
  const same=client.start({actions:[{id:'a',startMs:0}]},'manual',{bossScope:true});
  await expect(same.promise).resolves.toMatchObject({inputPath:'manual',totals:{damage:7}});
  expect(workers[0].postMessage).toHaveBeenCalledTimes(1);
  const changed=client.start({actions:[{id:'a',startMs:20}]},'changed',{bossScope:true});
  expect(workers).toHaveLength(1);expect(workers[0].postMessage).toHaveBeenCalledTimes(2);
  const payload=workers[0].postMessage.mock.calls[1][0];expect(payload).not.toHaveProperty('input');expect(payload).toHaveProperty('options.actions.0.startMs',20);
  reply(workers[0],1);await changed.promise;client.dispose();expect(workers[0].terminate).toHaveBeenCalledOnce();
});
it('drops intermediate pending requests and never tears down the running realm on edit cancellation',async()=>{
  const {client,workers,reply}=harness();
  const settings={resultMode:'timeline'};
  const a=client.start({value:1},'a',settings);const aError=a.promise.catch(e=>e);
  a.cancel();const b=client.start({value:2},'b',settings);const bError=b.promise.catch(e=>e);
  const c=client.start({value:3},'c',settings);
  expect((await aError).name).toBe('AbortError');expect((await bError).name).toBe('AbortError');
  expect(workers[0].postMessage).toHaveBeenCalledTimes(1);expect(workers[0].terminate).not.toHaveBeenCalled();
  reply(workers[0],0,{stale:true});expect(workers[0].postMessage).toHaveBeenCalledTimes(2);
  expect(workers[0].postMessage.mock.calls[1][0].options).toEqual({value:3});
  reply(workers[0],1,{current:true});await expect(c.promise).resolves.toEqual({current:true});client.dispose();
});
it('does not reuse a timing-only response as a full combat report',async()=>{
  const {client,workers,reply}=harness();
  const preview=client.start({actions:[]},'preview',{resultMode:'timeline'});
  reply(workers[0],0,{kind:'cn-headless-timeline-preview'});await preview.promise;
  const full=client.start({actions:[]},'full');
  expect(workers).toHaveLength(2);
  expect(workers[0].postMessage).toHaveBeenCalledTimes(1);
  expect(workers[1].postMessage.mock.calls[0][0].resultMode).toBe('full');
  reply(workers[1],0,{kind:'cn-headless-result-report'});await expect(full.promise).resolves.toHaveProperty('kind','cn-headless-result-report');client.dispose();
});

it('cancels obsolete full work without waiting for it or accepting a mismatched key',async()=>{
  const {client,workers,reply,onPerformance}=harness();
  const a=client.start({value:1},'full-a'),obsolete=expect(a.promise).rejects.toHaveProperty('name','AbortError');
  const preview=client.start({value:2},'timeline-b',{resultMode:'timeline'});
  await obsolete;
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  expect(workers[1].postMessage).toHaveBeenCalledOnce();
  reply(workers[0],0,{obsolete:true});
  reply(workers[1],0,{preview:'b'});
  await expect(preview.promise).resolves.toEqual({preview:'b'});
  const b=client.start({value:2},'full-b');
  const payload=workers[2].postMessage.mock.lastCall[0];
  workers[2].onmessage({data:{id:payload.id,requestKey:'different',ok:true,report:{obsolete:true}}});
  reply(workers[2],0,{full:'b'});
  await expect(b.promise).resolves.toEqual({full:'b'});
  expect(onPerformance).toHaveBeenCalledWith(expect.objectContaining({resultMode:'timeline',queueMs:expect.any(Number)}));
  client.dispose();
});

it('posts a timeline of the same edit while its full report is still running',async()=>{
  const {client,workers,reply}=harness(),options={actions:[{id:'E',startMs:0}]};
  const full=client.start(options,'full');
  const timeline=client.start({...options,handoffQueries:[]},'timeline',{resultMode:'timeline'});
  expect(workers).toHaveLength(2);
  expect(workers[0].terminate).not.toHaveBeenCalled();
  expect(workers[1].postMessage).toHaveBeenCalledOnce();
  reply(workers[1],0,{timeline:true});
  await expect(timeline.promise).resolves.toEqual({timeline:true});
  reply(workers[0],0,{full:true});
  await expect(full.promise).resolves.toEqual({full:true});
  client.dispose();
});

it('stops an abandoned gesture calculation and immediately runs the committed axis without losing the pending job',async()=>{
  const {client,workers,reply}=harness();
  const drag=client.start({position:20},'drag',{resultMode:'timeline'}),error=drag.promise.catch(value=>value);
  const committed=client.start({position:400},'committed',{resultMode:'timeline'});
  drag.cancel({terminateActive:true});
  expect((await error).name).toBe('AbortError');expect(workers[0].terminate).toHaveBeenCalledOnce();
  expect(workers).toHaveLength(2);expect(workers[1].postMessage.mock.calls[0][0].options).toEqual({position:400});
  reply(workers[0],0,{stale:true});reply(workers[1],0,{current:true});
  await expect(committed.promise).resolves.toEqual({current:true});client.dispose();
});

it('can interrupt an already soft-canceled active gesture, but never terminates another active job for a canceled pending one',async()=>{
  const {client,workers,reply}=harness();
  const settings={resultMode:'timeline'};
  const drag=client.start({position:20},'drag',settings),error=drag.promise.catch(value=>value);drag.cancel();await error;
  const pending=client.start({position:400},'pending',settings),pendingError=pending.promise.catch(value=>value);
  pending.cancel({terminateActive:true});await pendingError;expect(workers[0].terminate).not.toHaveBeenCalled();
  drag.cancel({terminateActive:true});expect(workers[0].terminate).toHaveBeenCalledOnce();
  const current=client.start({position:800},'current',settings);reply(workers[0],0,{stale:true});reply(workers[1],0,{fresh:true});
  await expect(current.promise).resolves.toEqual({fresh:true});client.dispose();
});
it('rejects active and pending jobs on failure, can recover a worker, and disposes without late overwrites',async()=>{
  const {client,workers,reply}=harness();
  const settings={resultMode:'timeline'};
  const first=client.start({value:1},'a',settings),firstError=first.promise.catch(e=>e);
  const pending=client.start({value:2},'b',settings),pendingError=pending.promise.catch(e=>e);
  workers[0].onerror({message:'load failed'});
  expect((await firstError).message).toBe('load failed');expect((await pendingError).message).toBe('load failed');
  const fresh=client.start({value:3},'c',settings);expect(workers).toHaveLength(2);
  reply(workers[0],0,{late:true});reply(workers[1],0,{fresh:true});await expect(fresh.promise).resolves.toEqual({fresh:true});
  const canceled=client.start({value:4},'d',settings),error=canceled.promise.catch(e=>e);client.dispose();client.dispose();
  expect((await error).name).toBe('AbortError');expect(workers[1].terminate).toHaveBeenCalledOnce();
  const closed=client.start({},'closed');await expect(closed.promise).rejects.toMatchObject({name:'AbortError'});expect(workers).toHaveLength(2);
});

it('forwards timeline queries and separates cached full, preview, and verify-handoff responses',async()=>{
  const {client,workers,reply}=harness();
  const options={actions:[{id:'lead',startMs:0}]};
  const query={actorId:'actor-101010',actionId:'lead',next:{actorId:'actor-101010',inputType:4,skillId:10101013}};
  const preview=client.start(options,'preview',{bossScope:true,resultMode:'timeline',handoffQueries:[query]});
  const request=()=>workers[0].postMessage.mock.lastCall[0];
  expect(request()).toMatchObject({kind:'cn-planning',resultMode:'timeline',options:{handoffQueries:[query]}});
  expect(options).not.toHaveProperty('handoffQueries');
  reply(workers[0],0,{handoffGuides:[{status:'candidate'}]});
  await expect(preview.promise).resolves.toHaveProperty('handoffGuides.0.status','candidate');
  const verify=client.verifyHandoff(options,'verify',{bossScope:true,query});
  expect(request()).toMatchObject({kind:'cn-planning',resultMode:'verify-handoff',options:{handoffQueries:[query]}});
  reply(workers[0],1,verification(query),'verify-handoff');
  await expect(verify.promise).resolves.toHaveProperty('handoffGuides.0.status','verified');
  const cached=client.verifyHandoff(options,'verify again',{bossScope:true,query});
  await expect(cached.promise).resolves.toHaveProperty('handoffGuides.0.status','verified');
  expect(workers[0].postMessage).toHaveBeenCalledTimes(2);
  const changed=client.verifyHandoff(options,'new anchor',{bossScope:true,query:{...query,anchorMs:20}});
  expect(request()).toHaveProperty('options.handoffQueries.0.anchorMs',20);
  reply(workers[0],2,verification({...query,anchorMs:20}),'verify-handoff');await changed.promise;
  const full=client.start({...options,handoffQueries:[query]},'full',{bossScope:true});
  expect(workers[1].postMessage.mock.lastCall[0]).toMatchObject({resultMode:'full',options:{handoffQueries:[query]}});
  reply(workers[1],0);await full.promise;client.dispose();
});

it('drops an obsolete verification response and keeps its result out of the cache',async()=>{
  const {client,workers,reply}=harness();
  const query={actorId:'actor-101010',actionId:'lead',next:{actorId:'actor-101010',inputType:4,skillId:10101013}};
  const old=client.verifyHandoff({},'old',{query});
  const canceled=expect(old.promise).rejects.toHaveProperty('name','AbortError');
  old.cancel();await canceled;
  const latest=client.verifyHandoff({},'latest',{query});
  const [worker]=workers;
  const oldId=worker.postMessage.mock.calls[0][0].id;
  reply(worker,0,verification(query,'verified','old'),'verify-handoff');
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
  worker.onmessage({data:{id:oldId,ok:true,resultMode:'verify-handoff',report:verification(query,'verified','old')}});
  reply(worker,1,verification(query,'verified','current'),'verify-handoff');
  await expect(latest.promise).resolves.toHaveProperty('handoffGuides.0.prefixKey','current');
  expect(worker.terminate).not.toHaveBeenCalled();
  client.dispose();
});

it.each(['unknown','blocked','candidate'])('accepts a matching dedicated %s report',async status=>{
  const {client,workers,reply}=harness();
  const query={actorId:'actor-101010',actionId:null,anchorMs:0,next:{actorId:'actor-101010',inputType:4,skillId:10101013}};
  const task=client.verifyHandoff({},'verify',{query});
  reply(workers[0],0,verification(query,status),'verify-handoff');
  await expect(task.promise).resolves.toHaveProperty('handoffGuides.0.status',status);
  client.dispose();
});

it('rejects missing mode, empty guides and mismatched queries without caching the report',async()=>{
  const {client,workers,reply}=harness();
  const query={actorId:'actor-101010',actionId:'lead',anchorMs:0,next:{actorId:'actor-101010',inputType:4,skillId:10101013}};
  const invalid=[
    [verification(query),undefined],
    [{handoffGuides:[]},'verify-handoff'],
    [{handoffGuides:verification(query).handoffGuides.map(guide=>({...guide,safe:null}))},'verify-handoff'],
    [verification({...query,anchorMs:20}),'verify-handoff'],
    [verification({...query,next:{...query.next,skillId:10101012}}),'verify-handoff'],
  ];
  for(const [index,[report,mode]] of invalid.entries()){
    const task=client.verifyHandoff({},'verify',{query});
    const rejected=expect(task.promise).rejects.toHaveProperty('code','CN_HANDOFF_VERIFICATION_UNAVAILABLE');
    reply(workers[0],index,report,mode);
    await rejected;
  }
  const valid=client.verifyHandoff({},'verify',{query});
  reply(workers[0],invalid.length,verification(query),'verify-handoff');
  await expect(valid.promise).resolves.toHaveProperty('handoffGuides.0.status','verified');
  expect(workers[0].postMessage).toHaveBeenCalledTimes(invalid.length+1);
  client.dispose();
});

it('rejects a legacy Worker full-report downgrade and preserves its timeline path',async()=>{
  const posted=[],legacyWorker={terminate:vi.fn(),postMessage:vi.fn(data=>{
    posted.push(data);
    const isTimeline=data.resultMode==='timeline';
    legacyWorker.onmessage({data:{id:data.id,ok:true,
      report:{kind:isTimeline?'cn-headless-timeline-preview':'cn-headless-result-report',handoffGuides:[]}}});
  })};
  const client=createCnPlanningWorkerClient({createWorker:()=>legacyWorker});
  try{
    const options={actions:[{id:'E',startMs:0}]};
    const query={actorId:'actor-101010',actionId:'E',next:{actorId:'actor-101010',inputType:4,skillId:10101013}};
    for(let i=0;i<2;i++)await expect(client.verifyHandoff(options,'verify',{bossScope:true,query}).promise)
      .rejects.toHaveProperty('code','CN_HANDOFF_VERIFICATION_UNAVAILABLE');
    expect(legacyWorker.postMessage).toHaveBeenCalledTimes(2);
    expect(await client.start(options,'preview',{bossScope:true,resultMode:'timeline'}).promise)
      .toMatchObject({kind:'cn-headless-timeline-preview',handoffGuides:[]});
  }finally{
    client.dispose();
  }
});

it('completes real Worker verifyHandoff verification with caching and preserves its timeline path',async()=>{
  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  let client;
  try{
    const [{createCnPlanningWorkerRuntime},{createCurrentCnPlanning,createCnPlanningActionDraft,resolveCnPlanningSource},
      {CN_PLANNING_REFERENCE_BASELINE}]=await Promise.all([
      import('../../features/workbench/cnPlanningWorkerRuntime'),import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
    ]);
    const runtime=createCnPlanningWorkerRuntime(),planning=createCurrentCnPlanning();
    expect(planning.source.sourceSnapshotId).toBe('cn-pc-3217420-planning');
    const catalog=resolveCnPlanningSource(planning).catalog;
    const options={planning,teamSlots:[{characterId:101010}],observationMs:10000,
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
      actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:101010,skillId:10101012,startMs:0})]};
    const query={actorId:'actor-101010',actionId:'E',next:{actorId:'actor-101010',inputType:4,skillId:10101013}};
    const responses=[];
    const worker={terminate:vi.fn(),postMessage:vi.fn(async data=>{
      const response=await runtime(data);
      responses.push(response);
      worker.onmessage({data:response});
    })};
    client=createCnPlanningWorkerClient({createWorker:()=>worker});
    const first=await client.verifyHandoff(options,'verify',{bossScope:true,query}).promise;
    const second=await client.verifyHandoff(options,'verify',{bossScope:true,query}).promise;
    expect(first.handoffGuides[0]).toMatchObject({status:'verified',safe:{inputAtMs:1480}});
    expect(second.handoffGuides[0]).toMatchObject({status:'verified',safe:{inputAtMs:1480}});
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    expect(responses).toMatchObject([{ok:true,resultMode:'verify-handoff',report:{kind:'cn-handoff-verification-report'}}]);
    expect(await client.start(options,'preview',{bossScope:true,resultMode:'timeline'}).promise)
      .toMatchObject({kind:'cn-headless-timeline-preview',handoffGuides:[]});
  }finally{
    client?.dispose();
    vi.unstubAllEnvs();
  }
});

it.each([
  ['anchor',(_options,query)=>{query.anchorMs=1480;}],
  ['nested next input',(_options,query)=>{query.next.inputType=3;query.next.skillId=10101012;}],
  ['action prefix',options=>{options.actions[0].startMs=1200;}],
])('uses the queued verification snapshot when the caller mutates the %s',async(_name,mutate)=>{
  const posted=[],onPerformance=vi.fn();
  const worker={terminate:vi.fn(),postMessage:data=>posted.push(structuredClone(data))};
  const client=createCnPlanningWorkerClient({createWorker:()=>worker,onPerformance});
  try{
    const busy=client.start({actions:[]},'busy',{resultMode:'timeline'});
    const options={actions:[{id:'lead',startMs:0}]};
    const query={actorId:'actor-101010',actionId:'lead',anchorMs:20,next:{actorId:'actor-101010',inputType:4,skillId:10101013}};
    const original=structuredClone({options,query});
    const queued=client.verifyHandoff(options,'queued',{bossScope:true,query});
    expect(posted).toHaveLength(1);
    mutate(options,query);
    worker.onmessage({data:{id:posted[0].id,ok:true,report:{kind:'cn-headless-timeline-preview'}}});
    await busy.promise;

    const sent=posted[1],sentQuery=sent.options.handoffQueries[0];
    const report=verification(sentQuery,'verified',`start-${sent.options.actions[0].startMs}`);
    report.handoffGuides[0].safe={inputAtMs:sentQuery.anchorMs,effectiveAtMs:sentQuery.anchorMs,evidence:'replayed'};
    worker.onmessage({data:{id:sent.id,ok:true,resultMode:'verify-handoff',report}});
    const resolved=await queued.promise;
    const repeated=await client.verifyHandoff(original.options,'same queued input',{bossScope:true,query:original.query}).promise;
    const expectedGuide={status:'verified',anchorMs:20,prefixKey:'start-0',
      nextActionKey:cnHandoffNextActionKey(original.query.next),safe:{inputAtMs:20,effectiveAtMs:20,evidence:'replayed'}};
    expect({sent:sent.options,resolved:resolved.handoffGuides[0],repeated:repeated.handoffGuides[0]}).toMatchObject({
      sent:{...original.options,handoffQueries:[original.query]},resolved:expectedGuide,repeated:expectedGuide,
    });
    expect(onPerformance).toHaveBeenLastCalledWith(expect.objectContaining({cacheHit:true}));
    expect(posted).toHaveLength(2);
  }finally{
    client.dispose();
  }
});
