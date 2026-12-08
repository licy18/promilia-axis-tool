import {it,expect,vi} from 'vitest';
import {createCnPlanningWorkerClient} from '../../features/workbench/cnHeadlessWorkerClient';

function harness(){
  const workers=[],onPerformance=vi.fn();
  const client=createCnPlanningWorkerClient({createWorker:()=>{
    const worker={postMessage:vi.fn(),terminate:vi.fn()};workers.push(worker);return worker;
  },onPerformance});
  const reply=(worker,index,report={kind:'full-report'})=>{
    const request=worker.postMessage.mock.calls[index][0];worker.onmessage({data:{id:request.id,ok:true,report,performance:{compileMs:2}}});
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
  const a=client.start({value:1},'a');const aError=a.promise.catch(e=>e);
  a.cancel();const b=client.start({value:2},'b');const bError=b.promise.catch(e=>e);
  const c=client.start({value:3},'c');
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
  expect(workers[0].postMessage).toHaveBeenCalledTimes(2);
  expect(workers[0].postMessage.mock.calls[1][0].resultMode).toBe('full');
  reply(workers[0],1,{kind:'cn-headless-result-report'});await expect(full.promise).resolves.toHaveProperty('kind','cn-headless-result-report');client.dispose();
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
  const drag=client.start({position:20},'drag'),error=drag.promise.catch(value=>value);drag.cancel();await error;
  const pending=client.start({position:400},'pending'),pendingError=pending.promise.catch(value=>value);
  pending.cancel({terminateActive:true});await pendingError;expect(workers[0].terminate).not.toHaveBeenCalled();
  drag.cancel({terminateActive:true});expect(workers[0].terminate).toHaveBeenCalledOnce();
  const current=client.start({position:800},'current');reply(workers[0],0,{stale:true});reply(workers[1],0,{fresh:true});
  await expect(current.promise).resolves.toEqual({fresh:true});client.dispose();
});
it('rejects active and pending jobs on failure, can recover a worker, and disposes without late overwrites',async()=>{
  const {client,workers,reply}=harness();
  const first=client.start({value:1},'a'),firstError=first.promise.catch(e=>e);
  const pending=client.start({value:2},'b'),pendingError=pending.promise.catch(e=>e);
  workers[0].onerror({message:'load failed'});
  expect((await firstError).message).toBe('load failed');expect((await pendingError).message).toBe('load failed');
  const fresh=client.start({value:3},'c');expect(workers).toHaveLength(2);
  reply(workers[0],0,{late:true});reply(workers[1],0,{fresh:true});await expect(fresh.promise).resolves.toEqual({fresh:true});
  const canceled=client.start({value:4},'d'),error=canceled.promise.catch(e=>e);client.dispose();client.dispose();
  expect((await error).name).toBe('AbortError');expect(workers[1].terminate).toHaveBeenCalledOnce();
  const closed=client.start({},'closed');await expect(closed.promise).rejects.toMatchObject({name:'AbortError'});expect(workers).toHaveLength(2);
});
