import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-special-heavy-wind-2302423.json';
import {createCnWindConsumeObserver} from '../../simulation/mechanics/cnWindConsumeObserver';
import {compileCnWindMarkGains} from '../../simulation/mechanics/cnMarkEventCompiler';
const element=source.objects.find(o=>o.data.fields.elementConfigId===101010219);
const application={id:'listener',actorId:'a',actionId:'heavy',element};
const delta=(id,oldPoint,newPoint,controllingActorId='a')=>({id,oldPoint,newPoint,controllingActorId});

describe('CN native accumulated wind-consumption listener',()=>{
  it('keeps an explicitly identified external controlled hero separate from a missing control receipt',()=>{
    const observer=createCnWindConsumeObserver();observer.apply(application);
    expect(observer.consume({...delta('external',3,1),controllingActorId:null,controllingEntityId:'external-hero',
      controlSource:'source-player-switch-state-reference'})).toEqual([]);
    expect(()=>observer.consume({...delta('missing-external',3,1),controllingActorId:null,controllingEntityId:'external-hero'})).toThrow('controlling hero');
    expect(observer.consume(delta('controlled',3,1))).toHaveLength(1);
  });
  it('expires after scaled float updates and unregisters only at late update',()=>{
    const observer=createCnWindConsumeObserver();observer.apply(application);
    const update={actorId:'a',admitted:true,deltaSeconds:0.02,timeScale:1};
    for(let i=0;i<7;i++)observer.update({...update,timeMs:(i+1)*20});
    expect(observer.journal.at(-1).pendingRemoval).toBe(false);
    observer.update({...update,timeMs:160});
    expect(observer.journal.at(-1).pendingRemoval).toBe(true);
    expect(observer.consume(delta('before-late',2,0))).toHaveLength(1);
    observer.lateUpdate({actorId:'a',timeMs:160});
    expect(observer.consume(delta('after-late',2,0))).toEqual([]);
  });
  it('respects pause, time scale and a replacement before late cleanup',()=>{
    const observer=createCnWindConsumeObserver();observer.apply(application);
    observer.update({actorId:'a',admitted:false,deltaSeconds:1,timeScale:1});
    observer.update({actorId:'a',admitted:true,deltaSeconds:1,timeScale:0});
    expect(observer.journal.at(-1).duration).toBe(0);
    observer.update({actorId:'a',admitted:true,deltaSeconds:0.3,timeScale:0.5});
    expect(observer.journal.at(-1).pendingRemoval).toBe(true);
    observer.apply({...application,id:'fresh'});
    observer.lateUpdate({actorId:'a',timeMs:300});
    expect(observer.consume(delta('fresh-consume',2,0))).toMatchObject([{listenerId:'fresh'}]);
    expect(()=>observer.update({actorId:'a',admitted:true,deltaSeconds:1,timeScale:NaN})).toThrow('time scale');
  });
  it('replaces a covered listener without carrying its effect counter or retaining a second subscription',()=>{
    const observer=createCnWindConsumeObserver();observer.apply(application);
    expect(observer.consume(delta('old-one',3,2))).toEqual([]);
    observer.apply({...application,id:'replacement'});
    expect(observer.journal.find(j=>j.kind==='listener-covered')).toMatchObject({id:'listener',replacementId:'replacement',discardedEffectCount:1});
    expect(observer.consume(delta('new-one',2,1))).toEqual([]);
    expect(observer.consume(delta('new-two',1,0))).toMatchObject([{listenerId:'replacement'}]);
    expect(observer.triggers).toHaveLength(1);
    expect(()=>observer.remove('listener')).toThrow('active listener');
    observer.remove('replacement');
    expect(observer.consume(delta('after-remove',2,0))).toEqual([]);
  });
  it('derives runtime enablement from the effect list and accumulates two separate consumptions',()=>{
    expect(element.data.fields.isConsumeCount).toBe(false);
    const observer=createCnWindConsumeObserver();observer.apply(application);
    expect(observer.consume(delta('one',3,2))).toEqual([]);
    expect(observer.consume(delta('two',2,1))).toMatchObject([{elementId:750,amount:1,targetScope:'team',status:'pending-element-injection'}]);
    expect(observer.journal.at(-1).remaining).toBe(0);
  });
  it('emits only once per callback and preserves the remainder',()=>{
    const observer=createCnWindConsumeObserver();observer.apply(application);
    expect(observer.consume(delta('five',5,0))).toHaveLength(1);
    expect(observer.journal.at(-1).remaining).toBe(3);
    expect(observer.consume(delta('next',1,0))).toHaveLength(1);
    expect(observer.journal.at(-1).remaining).toBe(2);
  });
  it('does not count gains, off-field callbacks, removed listeners or duplicate callbacks',()=>{
    const observer=createCnWindConsumeObserver();observer.apply(application);
    expect(observer.consume(delta('gain',1,3))).toEqual([]);
    expect(observer.consume(delta('off-field',3,1,'b'))).toEqual([]);
    observer.remove('listener');
    expect(observer.consume(delta('removed',3,1))).toEqual([]);
    expect(()=>observer.consume(delta('removed',3,1))).toThrow('callback');
  });
  it('requires observed controlling hero and a real source target',()=>{
    const observer=createCnWindConsumeObserver();observer.apply(application);
    expect(()=>observer.consume({...delta('missing',3,1),controllingActorId:undefined})).toThrow('controlling hero');
    const changed=structuredClone(application);changed.id='bad';
    changed.element.data.fields.effectList[0].fields.targetElementUID.assetPath='other';
    expect(()=>observer.apply(changed)).toThrow('source');
  });
  it('runs in shared-stock source order but does not grant a pending queued injection',()=>{
    const scenario={actors:[{id:'a'}],actions:[{id:'heavy',actorId:'a'}],time:{durationMs:1000}};
    const gains=[0,1].map(i=>({id:`g${i}`,actorId:'a',actionId:'heavy',amount:1,timeMs:i,
      sourceSequencePath:[0,i],sourceIdentity:{assetPath:'explicit-gain',localId:'0'}}));
    const request={id:'consume',actorId:'a',actionId:'heavy',timeMs:10,sourceSequencePath:[1,1],admitted:true,grade:6,
      formulas:source.formulas,consumeElement:source.objects.find(o=>o.data.fields.elementConfigId===101010218)};
    const binding={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{g0:true,g1:true},
      refundObserver:{lifecycleEvents:[{...application,kind:'listener-apply',timeMs:10,sourceSequencePath:[1,0]}],
        controllingActorByConsumptionId:{consume:'a'}}};
    const result=compileCnWindMarkGains({scenario,gains,requests:[request],binding});
    expect(result.refundTriggers).toHaveLength(1);
    expect(result.journal.at(-1).after).toBe(0);
    binding.refundObserver.lifecycleEvents.push({id:'expiry',listenerId:'listener',kind:'listener-remove',timeMs:10,sourceSequencePath:[1,0,1]});
    expect(compileCnWindMarkGains({scenario,gains,requests:[request],binding}).refundTriggers).toEqual([]);
  });
  it('applies an admitted refund at its receipt position so a later consumption can use it',()=>{
    const scenario={actors:[{id:'a'}],actions:[{id:'heavy',actorId:'a'}],time:{durationMs:1000}};
    const gains=[0,1].map(i=>({id:`g${i}`,actorId:'a',actionId:'heavy',amount:1,timeMs:i,
      sourceSequencePath:[0,i],sourceIdentity:{assetPath:'explicit-gain',localId:'0'}}));
    const request={id:'first',actorId:'a',actionId:'heavy',timeMs:10,sourceSequencePath:[1,1],admitted:true,grade:6,
      formulas:source.formulas,consumeElement:source.objects.find(o=>o.data.fields.elementConfigId===101010218)};
    const second={...request,id:'second',timeMs:20,sourceSequencePath:[2,0]};
    const receipt={id:'returned',triggerId:'listener:refund:first',timeMs:10,sourceSequencePath:[1,2],admitted:true};
    const binding={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{g0:true,g1:true},
      refundObserver:{lifecycleEvents:[{...application,kind:'listener-apply',timeMs:10,sourceSequencePath:[1,0]}],
        controllingActorByConsumptionId:{first:'a',second:'a'},injectionReceipts:[receipt],
        stackSource:source.objects.find(o=>o.data.fields.elementConfigId===750)}};
    const run=()=>compileCnWindMarkGains({scenario,gains,requests:[request,second],binding});
    const result=run();
    expect(result.resolvedConsumptions.map(r=>r.count)).toEqual([2,1]);
    expect(result.transitions.map(t=>t.count)).toEqual([1,2,0,1,0]);
    expect(result.refundTriggers).toMatchObject([{status:'injected',injectionReceiptId:'returned',injectionTimeMs:10}]);
    receipt.admitted=false;
    expect(run().resolvedConsumptions.map(r=>r.count)).toEqual([2]);
    expect(run().refundTriggers[0].status).toBe('injection-rejected');
    receipt.admitted=true;receipt.sourceSequencePath=[1,0,1];
    expect(run).toThrow('must follow');
    receipt.sourceSequencePath=[1,2];
    binding.refundObserver.injectionReceipts.push({...receipt,id:'duplicate',sourceSequencePath:[1,3]});
    expect(run).toThrow('unconsumed trigger');
    binding.refundObserver.injectionReceipts=[];
    binding.refundObserver.injectionPolicy='native-synchronous-execute';
    binding.refundObserver.admissionByTriggerId={'listener:refund:first':true};
    const automatic=run();
    expect(automatic.transitions.map(t=>t.count)).toEqual([1,2,0,1,0]);
    expect(automatic.refundTriggers[0]).toMatchObject({status:'injected',injectionTimeMs:10,
      injectionReceiptId:'listener:refund:first:injection'});
    expect(automatic.journal.find(j=>j.kind==='refund-injection').sourceSequencePath).toEqual([1,1,0]);
    delete binding.refundObserver.admissionByTriggerId;
    expect(run).toThrow('explicit injection admission');
  });
});
