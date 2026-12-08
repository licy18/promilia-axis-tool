import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-combo-bridge-2160028.json';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
describe('Xiaoyu native continuous attack bridge binding',()=>{
  const scenario={time:{durationMs:2000},enemy:{id:'e'},actors:[{id:'a'}],actions:[
    {id:'first',actorId:'a',type:'skill',startMs:0},{id:'second',actorId:'a',type:'skill',startMs:400}]};
  const event=(kind,path,frame=20)=>({kind,timeMs:400,frame,sourceSequencePath:[path],...(kind==='input'?{skillEventType:0}:{})});
  const bridge=()=>({id:'combo',build:'2160028',actorId:'a',actionId:'first',startMs:330,
    behavior:source.object,occurrence:source.occurrence,formIndex:0,initialReady:false,
    events:[event('update-begin',0),event('input',1),{kind:'update-end',timeMs:400,sourceSequencePath:[2]},event('end',3)],
    successorActionId:'second',successorSkillId:10101002});
  const run=b=>createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],actionBridges:[b]}});
  it('reuses native pre-input ordering and binds the actual A2 request',()=>{
    const result=run(bridge());
    expect(result.actionBridges.requests).toHaveLength(1);
    expect(result.actionBridges.requests[0]).toMatchObject({targetSkillId:10101002,targetSkillIndex:0,frameIndex:20,timeMs:400});
  });
  it('distinguishes input before End from input after End on the same ending frame',()=>{
    const b=bridge();delete b.successorActionId;
    b.events=[event('update-begin',0,65),event('input',1,65),{kind:'update-end',timeMs:400,sourceSequencePath:[2]},event('end',3,65)];
    expect(run(b).actionBridges.requests[0].frameIndex).toBe(65);
    b.events=[event('update-begin',0,65),{kind:'update-end',timeMs:400,sourceSequencePath:[1]},event('end',2,65),event('input',3,65)];
    expect(run(b).actionBridges.requests).toHaveLength(0);
  });
  it('rejects wrong successors, incomplete phases and mismatched input frames',()=>{
    const a=bridge();a.successorSkillId=10101003;expect(()=>run(a)).toThrow('successor');
    const b=bridge();b.events=b.events.slice(0,2);expect(()=>run(b)).toThrow('not finished');
    const c=bridge();c.events[1].frame=21;expect(()=>run(c)).toThrow('observed native update');
  });
});
