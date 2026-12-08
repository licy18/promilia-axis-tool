import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-first-freeze-2160028.json';
import heavy from '../../../fixtures/client-intake/cn-xiaoyu-heavy-target-packets-2160028.json';
import {createCnSharedFreezeWorld} from '../../simulation/mechanics/cnFreezeClock';
import {createCnFeedbackProgramSession} from '../../simulation/mechanics/cnActionProgramLifecycle';
const flags={actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}};
const curve=source.object.data.fields.timeScaleCurve.fields;
it('advances a creator bullet once per world frame using its local-clock freeze flag',()=>{
  const world=createCnSharedFreezeWorld({entityFlags:{...flags,bullet:{...flags.actor}}});
  world.start({kind:'actor',id:'hero',frameCount:2,curve,ignoreGlobalScale:true});
  world.start({kind:'bullet',id:'creator',frameCount:2,curve,ignoreGlobalScale:false});
  const first=world.beginFrame({...tick(20),localDeltaSeconds:0});
  expect(first.freezeTicks.map(row=>[row.kind,row.id,row.remaining])).toEqual([['actor','hero',1],['bullet','creator',2]]);
  world.readPhase(first,{...tick(20),localDeltaSeconds:0});world.readPhase(first,{...tick(20),localDeltaSeconds:0});
  const second=world.beginFrame(tick(40));expect(second.freezeTicks.find(row=>row.kind==='bullet').remaining).toBe(1);
  const missing=createCnSharedFreezeWorld({entityFlags:flags});
  expect(()=>missing.start({kind:'bullet',id:'creator',frameCount:2,curve,ignoreGlobalScale:false})).toThrow('explicit clock flags');
});
const tick=t=>({timeMs:t,battleTimeSeconds:t/1000,deltaSeconds:.02,globalDeltaSeconds:.02,localDeltaSeconds:.02,
  globalScale:1,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:[t]});
const run=id=>({actorId:'a',actionId:id,executionEntityId:id,skillId:10101005,
  program:{controlId:10101005,formIndex:0,instructions:[]},selectedOrdinals:[],scenePolicy:'stationary-single-target-assumed-hit',interruptAtEnd:true,
  clock:{initialFrame:{frameIndex:0,timeMs:0,battleTimeSeconds:0,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[0]},
    remainderSeconds:0,ticks:[],freezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',objects:[],enemyId:'e',entityFlags:flags}}});
it('merges freezes emitted by two real hit programs without double-ticking their common enemy',()=>{
  const world=createCnSharedFreezeWorld({entityFlags:flags});
  const create=id=>{
    const r=run(id);r.skillId=10101010;r.program={controlId:10101010,formIndex:0,instructions:[heavy.instruction]};
    r.selectedOrdinals=[heavy.instruction.ordinal];r.initialOwnClockByOrdinal={[heavy.instruction.ordinal]:-1};
    r.clock.freezeFeedback.objects=heavy.objects;
    return createCnFeedbackProgramSession(r,undefined,{freezeWorld:world});
  };
  const a=create('main'),b=create('independent');
  for(let t=20;t<=1000;t+=20){
    const sample=tick(t),phase=world.beginFrame(sample);
    a.advance({...sample,sourceSequencePath:[0,t]},phase);
    b.advance({...sample,sourceSequencePath:[1,t]},phase);
  }
  const first=a.finish(),second=b.finish();
  expect(first.events.filter(e=>e.targetAdmitted)).toHaveLength(1);
  expect(second.events.filter(e=>e.targetAdmitted)).toHaveLength(1);
  expect(first.freezeRequests.map(f=>[f.kind,f.id])).toEqual([['actor','main'],['enemy','e']]);
  expect(second.freezeRequests.map(f=>[f.kind,f.id])).toEqual([['actor','independent'],['enemy','e']]);
  const enemy=world.journal().flatMap(p=>p.freezeTicks.filter(f=>f.kind==='enemy'));
  expect(enemy.map(f=>f.remaining)).toEqual([3,2,1,0,0]);
  expect(enemy.at(-1).complete).toBe(true);
  expect(first.events[0].actorId).toBe('a');expect(second.events[0].actorId).toBe('a');
});
it('advances shared enemy freeze once while main and independent sessions read separate actor scales',()=>{
  const world=createCnSharedFreezeWorld({entityFlags:flags});
  world.start({kind:'actor',id:'main',frameCount:4,curve,ignoreGlobalScale:true});
  world.start({kind:'enemy',id:'e',frameCount:4,curve,ignoreGlobalScale:false});
  const main=createCnFeedbackProgramSession(run('main'),undefined,{freezeWorld:world});
  const independent=createCnFeedbackProgramSession(run('independent'),undefined,{freezeWorld:world});
  const sample=tick(20),phase=world.beginFrame(sample);
  main.advance(sample,phase);independent.advance(sample,phase);
  expect(world.journal()[0].freezeTicks.find(f=>f.kind==='enemy').remaining).toBe(3);
  expect(world.snapshot().phaseCount).toBe(1);
  expect(main.snapshot().frameIndex).toBe(0);
  expect(independent.snapshot().frameIndex).toBe(1);
  expect(main.finish().clockJournal[0].freezeTicks).toEqual(independent.finish().clockJournal[0].freezeTicks);
  expect(()=>world.beginFrame(sample)).toThrow('strictly increasing');
});
it('does not age a freeze created after the shared phase until the next world tick',()=>{
  const world=createCnSharedFreezeWorld({entityFlags:flags}),phase=world.beginFrame(tick(20));
  world.start({kind:'enemy',id:'e',frameCount:4,curve,ignoreGlobalScale:false});
  expect(world.readPhase(phase,tick(20))).toEqual([]);
  expect(world.beginFrame(tick(40)).freezeTicks[0].remaining).toBe(3);
  for(const t of [60,80,100,120])world.beginFrame(tick(t));
  expect(world.snapshot().active).toBe(0);
  expect(world.start({kind:'enemy',id:'e',frameCount:4,curve,ignoreGlobalScale:false}).accepted).toBe(true);
});
it('rejects foreign/stale phases and mismatched context without consuming a session step',()=>{
  const world=createCnSharedFreezeWorld({entityFlags:flags}),other=createCnSharedFreezeWorld({entityFlags:flags});
  const session=createCnFeedbackProgramSession(run('main'),undefined,{freezeWorld:world});
  const phase=world.beginFrame(tick(20)),foreign=other.beginFrame(tick(20));
  expect(()=>session.advance(tick(20),foreign)).toThrow('matching world phase');
  expect(()=>session.advance({...tick(20),globalScale:2},phase)).toThrow('matching world phase');
  session.advance(tick(20),phase);
  expect(()=>session.advance({...tick(20),sourceSequencePath:[21]},phase)).toThrow('already observed');
  world.beginFrame(tick(40));
  expect(()=>world.readPhase(phase,tick(20))).toThrow('matching world phase');
  expect(()=>createCnFeedbackProgramSession(run('late'),undefined,{freezeWorld:world})).toThrow('birth');
  const changed=structuredClone(run('changed'));changed.clock.initialFrame.timeMs=40;
  changed.clock.freezeFeedback.entityFlags.actor.ignoreSelfTimeScale=true;
  expect(()=>createCnFeedbackProgramSession(changed,undefined,{freezeWorld:world})).toThrow('policy mismatch');
});
