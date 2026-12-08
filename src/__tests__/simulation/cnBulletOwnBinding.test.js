import {describe,it,expect} from 'vitest';
import bullet from '../../../fixtures/client-intake/cn-xiaoyu-special-heavy-bullet-2160028.json';
import source from '../../../fixtures/client-intake/cn-xiaoyu-special-heavy-wind-2302423.json';
import qSource from '../../../fixtures/client-intake/cn-xiaoyu-q-injection-objects-2160028.json';
import {compileCnBulletInjectionRuns} from '../../simulation/mechanics/cnBulletConditions';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnWindMarkGains} from '../../simulation/mechanics/cnMarkEventCompiler';

describe('CN special-heavy bullet own binding',()=>{
  it.each([0,6])('binds the real bullet source into listener, grade %i consumption and buff lifecycle',grade=>{
    const scenario={actors:[{id:'a',characterId:101010}],actions:[{id:'heavy',actorId:'a'}],time:{durationMs:1000}};
    const output=compileCnBulletInjectionRuns([{id:'bullet',actorId:'a',actionId:'heavy',skillId:10101042,definition:bullet,
      ticks:[{timeMs:100,battleTimeSeconds:.1,lifeTimeSeconds:.1,deltaSeconds:.02,sourceSequencePath:[1],logicUpdateAllowed:true,conditions:{'1:0':true}}]}],'e');
    const event=output.ownEvents[0];
    const binding={catalog:{kind:'cn-native-action-programs',build:'2160028',ownerKey:'hero:101010',programs:[]},receipts:[],
      objects:[...source.objects,qSource.objects.find(o=>o.data.fields.elementConfigId===510010)],formulas:source.formulas,
      bulletOwnEvents:output.ownEvents,bulletCatalog:{build:'2160028',ownerKey:'hero:101010',bullets:[bullet]},
      bulletOwnAdmissionById:{[event.id]:true},gradeByActor:{a:grade},windRefundListeners:true,buffLifecycles:true,
      windConsumptionContexts:{a:{mode:'overlimit',attack:1000}}};
    const bound=bindCnActionLayerInjections({scenario,binding});
    expect(bound.refundListenerApplications).toHaveLength(1);
    expect(bound.windConsumeRequests.map(r=>r.consumeElement.data.fields.elementConfigId)).toEqual([101010218,101010220]);
    expect(bound.buffLifecycleCommands).toHaveLength(1);
    const listener=bound.refundListenerApplications[0],consume=bound.windConsumeRequests[0];
    const gains=[0,1].map(i=>({id:`gain${i}`,actorId:'a',actionId:'heavy',amount:1,timeMs:i,sourceSequencePath:[0,i],sourceIdentity:{assetPath:'explicit-prior-wind',localId:'0'}}));
    const wind=compileCnWindMarkGains({scenario,gains,requests:bound.windConsumeRequests,binding:{
      policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{gain0:true,gain1:true},
      refundObserver:{lifecycleEvents:bound.refundListenerApplications,
        controllingActorByConsumptionId:Object.fromEntries(bound.windConsumeRequests.map(r=>[r.id,'a'])),
        injectionPolicy:'native-synchronous-execute',stackSource:source.objects.find(o=>o.data.fields.elementConfigId===750),
        admissionByTriggerId:{[`${listener.id}:refund:${consume.id}`]:true}}}});
    expect(wind.resolvedConsumptions.map(r=>r.count)).toEqual([grade===6?2:1]);
    expect(wind.journal.at(-1).after).toBe(1);
    expect(wind.refundTriggers).toHaveLength(grade===6?1:0);
    const reference={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:{gain0:true,gain1:true},
      refundObserver:{lifecycleEvents:bound.refundListenerApplications,controllingActorPolicy:'single-actor-reference',
        clock:{policy:'stationary-unscaled-reference',stepMs:20,phaseOrder:'after-source-events'},
        injectionPolicy:'native-synchronous-execute',stackSource:source.objects.find(o=>o.data.fields.elementConfigId===750),
        admissionByTriggerId:{[`${listener.id}:refund:${consume.id}`]:true}}};
    const timed=compileCnWindMarkGains({scenario,gains,requests:bound.windConsumeRequests,binding:reference});
    expect(timed.journal.at(-1).after).toBe(1);
    expect(timed.refundClock.basis).toBe('scenario-reference');
    expect(timed.refundObserverJournal.filter(e=>e.kind==='listener-expired')).toMatchObject([{id:listener.id,timeMs:240}]);
    expect(timed.refundObserverJournal.filter(e=>e.kind==='listener-updated')).toHaveLength(8);
    expect(()=>compileCnWindMarkGains({scenario:{...scenario,actors:[...scenario.actors,{id:'b'}]},gains,
      requests:bound.windConsumeRequests,binding:reference})).toThrow('one actor');
    const bad=structuredClone(binding);bad.bulletOwnEvents[0].ownElements.reverse();
    expect(()=>bindCnActionLayerInjections({scenario,binding:bad})).toThrow('element order');
    delete binding.bulletOwnAdmissionById[event.id];
    expect(()=>bindCnActionLayerInjections({scenario,binding})).toThrow('admission');
  });
});
