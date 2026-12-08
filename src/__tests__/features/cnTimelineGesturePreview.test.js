import {it,expect,vi} from 'vitest';
import {flushPromises} from '@vue/test-utils';
import {createCnTimelineGesturePreview} from '../../features/workbench/cnTimelineGesturePreview';

function harness(){
  const jobs=[],changes=[];
  const worker={start:vi.fn(options=>{
    let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});
    const job={promise,resolve,reject,options,cancel:vi.fn(()=>reject(new Error('canceled')))};
    jobs.push(job);return job;
  })};
  return {jobs,changes,worker,preview:createCnTimelineGesturePreview({getWorker:async()=>worker,onChange:value=>changes.push(value)})};
}
const request=n=>({key:String(n),options:{actions:[{id:'a',startMs:n}]},actionIds:['a'],issues:[]});
it('keeps an exact cached result when the pointer returns while an older position is still calculating',async()=>{
  const h=harness();h.preview.update(request(20));await flushPromises();h.jobs[0].resolve({at:20});await flushPromises();
  h.preview.update(request(40));await flushPromises();h.preview.update(request(20));
  expect(h.changes.at(-1)).toMatchObject({status:'ready',report:{at:20}});
  h.jobs[1].resolve({at:40});await flushPromises();expect(h.changes.at(-1)).toMatchObject({status:'ready',report:{at:20}});
  expect(h.jobs).toHaveLength(2);h.preview.dispose();
});
it('publishes completed lifetimes during motion without starving, coalesces pending positions and keeps the newest pointer',async()=>{
  const h=harness();h.preview.update(request(20));await flushPromises();
  h.preview.update(request(40));h.preview.update(request(60));expect(h.jobs).toHaveLength(1);
  const report={actions:[{id:'a',startMs:20}],mainSkillLifecycles:[{actionId:'a',stoppedAtMs:220}]};
  h.jobs[0].resolve(report);await flushPromises();
  expect(h.changes.at(-1)).toMatchObject({key:'60',status:'running',reportKey:'20',report});
  expect(h.jobs).toHaveLength(2);expect(h.jobs[1].options.actions[0].startMs).toBe(60);
  h.jobs[1].resolve({actions:[]});await flushPromises();expect(h.changes.at(-1)).toMatchObject({key:'60',status:'ready',reportKey:'60'});
  h.preview.dispose();
});
it('cancels the transaction and ignores an old response after another gesture starts',async()=>{
  const h=harness();h.preview.update(request(20));await flushPromises();
  h.preview.clear();h.preview.update(request(100));await flushPromises();
  expect(h.jobs[0].cancel).toHaveBeenCalledWith({terminateActive:true});
  h.jobs[0].resolve({old:true});await flushPromises();expect(h.changes.at(-1)).toMatchObject({key:'100',status:'running',report:null});
  h.jobs[1].resolve({new:true});await flushPromises();expect(h.changes.at(-1).report).toEqual({new:true});
  h.preview.dispose();expect(h.changes.at(-1)).toBeNull();
});
it('shows current preflight and core conflicts, never paints a stale error onto a new position, and recovers',async()=>{
  const h=harness();h.preview.update(request(20));await flushPromises();h.preview.update(request(40));
  h.jobs[0].reject(new Error('old conflict'));await flushPromises();expect(h.changes.at(-1).error).toBe('');
  expect(h.changes.at(-1)).toMatchObject({status:'running',pendingError:'old conflict'});
  h.jobs[1].reject(new Error('input window'));await flushPromises();expect(h.changes.at(-1)).toMatchObject({status:'blocked',error:'input window'});
  h.preview.update({...request(60),issues:['cooldown']});await flushPromises();expect(h.jobs).toHaveLength(2);
  expect(h.changes.at(-1)).toMatchObject({status:'blocked',error:'cooldown'});
  h.preview.update(request(80));await flushPromises();h.jobs[2].resolve({valid:true});await flushPromises();
  expect(h.changes.at(-1)).toMatchObject({status:'ready',error:''});h.preview.dispose();
});
