import { describe,it,expect } from 'vitest';
import { compileCnMarkEvents,compileCnFireTimerUpdates,compileCnWindMarkGains,compileCnLightAdditionalHits,compileCnLightConsumeRequests } from '../../simulation/mechanics/cnMarkEventCompiler';
import eSource from '../../../fixtures/client-intake/cn-xiaoyu-e-source-2160028.json';
import lightSource from '../../../fixtures/client-intake/cn-xiaoyu-light-acquisition-2160028.json';
import { createCnCombatTimelineAdapter } from '../../simulation/mechanics/cnCombatTimelineAdapter';
import { createThreeValueRuntimeStateSnapshots } from '../../simulation/runtime/threeValueRuntimeStateSnapshots';
import { createEffectRuntimeTimeline,resolveActiveEffectsAt } from '../../simulation/runtime/effectRuntimeTimeline';
import tagSources from '../../../fixtures/client-intake/cn-common-mark-tag-leaves-2160028.json';
const sourceIdentity={asset:'current/trigger.asset',localId:'42'};
const scenario={time:{durationMs:20000},actors:[{id:'a',stats:{maxSp:100},initialEnergy:0}],
  enemy:{id:'e',stats:{maxHp:10000}},actions:[{id:'act',actorId:'a',startMs:0,durationMs:20000}]};
const damage={mode:'overlimit',attack:1000,attackerLevel:50,targetDefense:500,mastery:40,masteryCriticalChance:0,criticalRandom:1};
const event=(element,extra={})=>({id:element,element,count:5,timeMs:100,actionId:'act',actorId:'a',sourceIdentity,sourceSequencePath:[0],damage,...extra});
describe('CN mark event compilation',()=>{
  it('binds elemental properties to the mark leaf rather than its parent skill damage context',()=>{
    const elementPropertyIds={'element-up:wind':53,'element-down:wind':63};
    const result=compileCnMarkEvents({scenario,elementPropertyIds,consumptions:[event('wind',{
      damage:{...damage,elementPropertyId:56,elementDownPropertyId:66}})]});
    expect(result.packets[0].damage).toMatchObject({elementType:2,elementPropertyId:53,elementDownPropertyId:63});
    expect(()=>compileCnMarkEvents({scenario,elementPropertyIds:{'element-up:wind':53},consumptions:[event('wind')]}))
      .toThrow('both current battle_info');
  });
  it('shares the wind cap across actors without turning routing into receipt admission',()=>{
    const team={...scenario,actors:[...scenario.actors,{id:'b'}],actions:[...scenario.actions,{id:'other',actorId:'b'}]};
    const gains=Array.from({length:6},(_,i)=>({id:`g${i}`,actorId:i%2?'b':'a',actionId:i%2?'other':'act',
      timeMs:i*100,sourceSequencePath:[i],element:'wind',amount:1,sourceIdentity:{assetPath:'current/wind',localId:'0'}}));
    const binding={policy:'admitted-acquisition-before-first-decay',initialWindCount:0,admissionById:Object.fromEntries(gains.map(g=>[g.id,true]))};
    const consumptions=[{id:'consume-team',actorId:'b',actionId:'other',timeMs:1000,sourceSequencePath:[7],element:'wind',count:5,sourceIdentity}];
    const result=compileCnWindMarkGains({scenario:team,gains,binding,consumptions});
    expect(result.storageScope).toBe('team');
    expect(result.journal.map(j=>j.after)).toEqual([1,2,3,4,5,5,0]);
    expect(result.journal.every(j=>j.storageScope==='team')).toBe(true);
    expect(()=>compileCnWindMarkGains({scenario:team,gains,binding:{...binding,admissionById:{}}})).toThrow('native admission');
    expect(()=>compileCnWindMarkGains({scenario:team,gains,binding:{...binding,storageScope:'actor'}})).toThrow('shared team');
    expect(()=>compileCnWindMarkGains({scenario:team,gains:[{...gains[0],actorId:'missing'}],binding})).toThrow('actor/action mismatch');
  });
  it('decays light at 40 seconds without resetting its clock on partial consumption',()=>{
    const stack=lightSource.objects.find(o=>o.data.fields.elementConfigId===950);
    const gains=[0,1].map(i=>({id:`gain-${i}`,amount:1,actorId:'a',actionId:'act',timeMs:0,sourceSequencePath:[0,i],sourceIdentity:stack.source}));
    const updates=[{id:'u1',timeMs:20000,deltaSeconds:20},{id:'u2',timeMs:40000,deltaSeconds:20},{id:'u3',timeMs:80000,deltaSeconds:40}]
      .map((u,i)=>({...u,admitted:true,sourceSequencePath:[2,i]}));
    const result=compileCnLightConsumeRequests({scenario:{...scenario,time:{durationMs:90000}},gains,
      binding:{policy:'admitted-acquisition-with-decay-updates',initialLightCount:0,decaySource:stack,updates,admissionById:{'gain-0':true,'gain-1':true}},
      requests:[{id:'E',actorId:'a',actionId:'act',timeMs:30000,sourceSequencePath:[1],consumeElement:eSource.objects.find(o=>o.data.fields.elementConfigId===101010209)}]});
    expect(result.transitions.map(t=>[t.timeMs,t.count])).toEqual([[0,1],[0,2],[30000,1],[40000,0]]);
    expect(result.journal.at(-1).after).toBe(0);
    const delayed=compileCnLightConsumeRequests({scenario:{...scenario,time:{durationMs:90000}},gains,
      binding:{policy:'admitted-acquisition-with-decay-updates',initialLightCount:0,decaySource:stack,
        updates:[{id:'delayed',timeMs:80000,deltaSeconds:80,admitted:true,sourceSequencePath:[2]}],admissionById:{'gain-0':true,'gain-1':true}}});
    expect(delayed.transitions.at(-1).count).toBe(1);
    const autoBinding={policy:'admitted-acquisition-with-decay-updates',initialLightCount:0,decaySource:stack,
      clock:{policy:'stationary-unscaled-reference',stepMs:1000},admissionById:{'gain-0':true,'gain-1':true,late:false}};
    const late={...gains[0],id:'late',timeMs:20000,sourceSequencePath:[0,2]};
    const denied=compileCnLightConsumeRequests({scenario:{...scenario,time:{durationMs:90000}},gains:[...gains,late],binding:autoBinding});
    expect(denied.transitions.find(t=>t.id.startsWith('decay:')).timeMs).toBe(40000);
    autoBinding.admissionById.late=true;
    const refreshed=compileCnLightConsumeRequests({scenario:{...scenario,time:{durationMs:90000}},gains:[...gains,late],binding:autoBinding});
    expect(refreshed.transitions.find(t=>t.id.startsWith('decay:')).timeMs).toBe(60000);
  });
  it('rearms light on updates but emits only on AfterDamage with source and target deduplication',()=>{
    const source=lightSource.objects.find(o=>o.data.fields.elementConfigId===950);
    const step=(timeMs,kind,extra)=>({timeMs,kind,sourceSequencePath:[timeMs],...extra});
    const hit=(timeMs,damageEventId,targetId='e')=>step(timeMs,'after-damage',{damageEventId,targetId});
    const result=compileCnLightAdditionalHits({source,initialIntervalSeconds:0,initialReady:true,steps:[
      hit(100,'first'),hit(110,'first'),hit(200,'first','another'),hit(300,'second'),
      step(5000,'update',{deltaSeconds:5}),hit(5100,'third'),hit(5200,'fourth')]});
    expect(result.ticks.map(t=>t.timeMs)).toEqual([100,200,5100]);
    expect(compileCnLightAdditionalHits({source,initialIntervalSeconds:0,initialReady:true,
      steps:[step(5000,'update',{deltaSeconds:5}),step(10000,'update',{deltaSeconds:5})]}).ticks).toEqual([]);
    expect(()=>compileCnMarkEvents({scenario,periodicWindows:[event('light',{firstTickTimeMs:5100,endTimeMs:15100,includeEndTick:false})]}))
      .toThrow('AfterDamage-triggered');
  });
  it('uses native leaf types without inventing an Overdrive tag for every mastery-formula packet',()=>{
    const result=compileCnMarkEvents({scenario,propertyTagSource:'element-types',elementSources:tagSources.objects,
      consumptions:[event('wind'),event('fire',{timerUpdates:[{timeMs:1200,elapsedRawQ16:'72089',active:true,canTrigger:true}],dotDamage:damage})]});
    const wind=result.packets.find(p=>p.generatedMarkKind==='consumed'&&p.sourceIdentity.asset.endsWith('ast_796.asset'));
    const dot=result.packets.find(p=>p.generatedMarkKind==='fire-dot');
    expect(wind.damage.propertyTags).toEqual([22,32,43,307]);
    expect(dot.damage.propertyTags).toEqual([22,31]);
    expect(dot.damage.mode).toBe('overlimit');
    expect(()=>compileCnMarkEvents({scenario,propertyTagSource:'element-types',elementSources:[],consumptions:[event('wind')]})).toThrow('exact current damage leaf');
  });
  it('keeps elapsed decay time after consuming part of the wind stack',()=>{
    const gains=[0,1].map(i=>({id:`g${i}`,timeMs:0,sourceSequencePath:[0,i],amount:1,element:'wind',actorId:'a',actionId:'act',
      sourceIdentity:{assetPath:'current/wind',localId:'0'}}));
    const updates=[20000,40000].map((timeMs,i)=>({id:`u${i}`,timeMs,sourceSequencePath:[1],deltaSeconds:20,admitted:true}));
    const consumptions=[{id:'consume',timeMs:30000,sourceSequencePath:[1],count:1,element:'wind',actorId:'a',actionId:'act',sourceIdentity}];
    const result=compileCnWindMarkGains({scenario:{...scenario,time:{durationMs:40000}},gains,consumptions,
      binding:{policy:'admitted-acquisition-with-decay-updates',initialWindCount:0,admissionById:{g0:true,g1:true},updates}});
    expect(result.transitions.map(t=>[t.timeMs,t.count])).toEqual([[0,1],[0,2],[30000,1],[40000,0]]);
    expect(result.journal.find(j=>j.kind==='consume').elapsedSeconds).toBe(20);
  });
  it('decays one wind stack at the inclusive Q16 boundary and never catches up multiple times per update',()=>{
    const gains=Array.from({length:3},(_,i)=>({id:`g${i}`,timeMs:0,sourceSequencePath:[0,i],amount:1,element:'wind',actorId:'a',actionId:'act',
      sourceIdentity:{assetPath:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_750.asset',localId:'0'}}));
    const updates=[{timeMs:20000,deltaSeconds:20},{timeMs:40000,deltaSeconds:20},{timeMs:120000,deltaSeconds:80},{timeMs:160000,deltaSeconds:40}]
      .map((u,i)=>({...u,id:`u${i}`,admitted:true,sourceSequencePath:[1,i]}));
    const result=compileCnWindMarkGains({scenario:{...scenario,time:{durationMs:160000}},gains,binding:{
      policy:'admitted-acquisition-with-decay-updates',initialWindCount:0,admissionById:{g0:true,g1:true,g2:true},updates}});
    expect(result.transitions.map(t=>[t.timeMs,t.count])).toEqual([[0,1],[0,2],[0,3],[40000,2],[120000,1],[160000,0]]);
    expect(result.journal.filter(j=>j.kind==='update').map(j=>j.elapsedSeconds)).toEqual([20,0,0,0]);
  });
  it('refreshes wind decay only on an admitted merge',()=>{
    const gain=(id,timeMs)=>({id,timeMs,sourceSequencePath:[2],amount:1,element:'wind',actorId:'a',actionId:'act',sourceIdentity:{assetPath:'current/wind',localId:'0'}});
    const updates=[{timeMs:20000,deltaSeconds:20},{timeMs:30000,deltaSeconds:10},{timeMs:69000,deltaSeconds:39},{timeMs:70000,deltaSeconds:1}]
      .map((u,i)=>({...u,id:`u${i}`,admitted:true,sourceSequencePath:[1]}));
    const result=compileCnWindMarkGains({scenario:{...scenario,time:{durationMs:70000}},gains:[gain('first',0),gain('merge',30000),gain('rejected',69000)],
      binding:{policy:'admitted-acquisition-with-decay-updates',initialWindCount:0,admissionById:{first:true,merge:true,rejected:false},updates}});
    expect(result.transitions.map(t=>[t.timeMs,t.count])).toEqual([[0,1],[30000,2],[70000,1]]);
  });
  it('binds current damage leaves and native penetration overrides',()=>{
    const result=compileCnMarkEvents({scenario,consumptions:[event('water')]});
    expect(result.packets[0]).toMatchObject({sourceIdentity:{localId:'0'},damage:{armerPenetration:5000,damageType:10,elementType:6}});
    expect(result.packets[0].sourceIdentity.asset).toContain('ast_897.asset');
    expect(result.commands[0]).toMatchObject({targetKind:'enemy',durationMs:15000,modifiers:[{attributeId:3,bucket:'dynamicPercent',valueRaw:-250}]});
  });
  it('emits direct source SP without enhancement or sharing and settles it',()=>{
    const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[],markConsumptions:[event('wind')]};
    const binding=createCnCombatTimelineAdapter({scenario,contract});
    const packet=binding.packets.find(p=>p.energy);
    const delta={id:'sp',actionId:'act',actorId:'a',hitKey:packet.hitKey,timeMs:100,trackKey:'selfEnergyChange',delta:0,applied:true,
      mechanismContext:{action:{actionId:'act',actorId:'a'},hit:{hitKey:packet.hitKey,timeMs:100},ownership:{energyOwnerActorId:'a',targetEnemyId:'e'}}};
    const result=createThreeValueRuntimeStateSnapshots({scenario,appliedDeltas:[delta],threeValueMechanicsAdapterRegistry:binding.registry});
    expect(result.snapshots[0].after.selfEnergy.currentValue).toBe(1.5);
  });
  it('emits source mastery percent and independent enemy weakness modifications',()=>{
    const result=compileCnMarkEvents({scenario,consumptions:[event('wood'),event('earth')]});
    expect(result.commands.map(c=>[c.targetKind,c.modifiers[0].attributeId,c.modifiers[0].valueRaw])).toEqual([
      ['actor',229,300],['enemy',202,100],
    ]);
  });
  it('compiles light periodic windows and rejects unknown first tick or first-frame fire',()=>{
    const result=compileCnMarkEvents({scenario,periodicWindows:[event('light',{
      firstTickTimeMs:5100,endTimeMs:15100,includeEndTick:false,timingPolicy:'fixed-interval-reference',
    })]});
    expect(result.packets.map(p=>p.timeMs)).toEqual([5100,10100]);
    expect(result.packets[0].damage.attackRatioBasisPoints).toBe(500);
    expect(()=>compileCnMarkEvents({scenario,consumptions:[event('fire',{dotDamage:damage})]})).toThrow('first tick');
    expect(()=>compileCnMarkEvents({scenario,consumptions:[event('fire',{
      dotDamage:damage,firstTickTimeMs:100,endTimeMs:6100,includeEndTick:true,
    })]})).toThrow('first frame');
  });
  it('requires ice eligibility and real context',()=>{
    for (const element of ['ice','light']) expect(()=>compileCnMarkEvents({scenario,consumptions:[event(element)]})).toThrow('requires');
  });
  it('covers source Buffs by replacing value and restarting the new instance lifetime',()=>{
    const result=compileCnMarkEvents({scenario,consumptions:[event('wood'),event('wood',{id:'second',timeMs:500,count:1})]});
    const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:result.commands});
    const active=resolveActiveEffectsAt(timeline,600,{calculatorOnly:true});
    expect(active).toHaveLength(1);expect(active[0].modifiers[0].valueRaw).toBe(60);
    expect(resolveActiveEffectsAt(timeline,15200,{calculatorOnly:true})).toHaveLength(1);
    expect(resolveActiveEffectsAt(timeline,15600,{calculatorOnly:true})).toHaveLength(0);
  });
  it('keeps five independent coexist instances and evicts the oldest across sources',()=>{
    const s={...scenario,actors:[...scenario.actors,{id:'b'}],actions:[...scenario.actions,{id:'act-b',actorId:'b'}]};
    const consumptions=[1,2,3,4,5,1].map((count,i)=>event('water',{id:`water-${i}`,timeMs:100+i*100,count,
      sourceSequencePath:[i],...(i===5?{actorId:'b',actionId:'act-b'}:{})}));
    const result=compileCnMarkEvents({scenario:s,consumptions});
    const timeline=createEffectRuntimeTimeline({scenario:s,generatedCommands:result.commands});
    const active=resolveActiveEffectsAt(timeline,700,{calculatorOnly:true});
    expect(active).toHaveLength(5);
    expect(active.reduce((n,e)=>n+e.modifiers[0].valueRaw,0)).toBe(-750);
    expect(active.some(e=>e.effectId.endsWith('water-0'))).toBe(false);
    expect(resolveActiveEffectsAt(timeline,15350,{calculatorOnly:true})).toHaveLength(3);
  });
  it('replaces a previous fire timer without erasing damage already executed',()=>{
    const first=event('fire',{id:'first',count:1,dotDamage:damage,firstTickTimeMs:1100,endTimeMs:6100,includeEndTick:true});
    const second=event('fire',{id:'second',count:2,timeMs:1500,sourceSequencePath:[1],dotDamage:damage,
      firstTickTimeMs:2500,endTimeMs:7500,includeEndTick:true});
    const result=compileCnMarkEvents({scenario,consumptions:[second,first]});
    const ticks=result.packets.filter(p=>p.generatedMarkKind==='fire-dot');
    expect(ticks.map(p=>p.timeMs)).toEqual([1100,2500,3500,4500,5500,6500,7500]);
    expect(ticks[0].damage.attackRatioBasisPoints).toBe(1000);
    expect(ticks[1].damage.attackRatioBasisPoints).toBe(2000);
    expect(result.supersededDamageHits.map(hit=>hit.timeMs)).toEqual([2100,3100,4100,5100,6100]);
    expect(result.supersededDamageHits.every(hit=>hit.actionId==='act'&&hit.reason==='source-fire-timer-replaced'&&
      hit.replacement.id==='second'&&hit.replacement.timeMs===1500)).toBe(true);
  });
  it('keeps exact same-tick source order when recording a retired fire tick',()=>{
    const first=event('fire',{id:'first',count:1,dotDamage:damage,firstTickTimeMs:1100,endTimeMs:6100,includeEndTick:true});
    for(const [sourceSequencePath,keepsOldTick]of[[[1],true],[[0,0],false]]){
      const second=event('fire',{id:'second',timeMs:1100,count:2,sourceSequencePath,dotDamage:damage,
        firstTickTimeMs:2100,endTimeMs:7100,includeEndTick:true});
      const result=compileCnMarkEvents({scenario,consumptions:[first,second]});
      expect(result.packets.some(p=>p.generatedMarkKind==='fire-dot'&&p.timeMs===1100)).toBe(keepsOldTick);
      expect(result.supersededDamageHits.some(p=>p.timeMs===1100)).toBe(!keepsOldTick);
    }
  });
  it('records the original owner when a different hero replaces the victim fire timer',()=>{
    const team={...scenario,actors:[...scenario.actors,{id:'b'}],actions:[...scenario.actions,{id:'other',actorId:'b'}]};
    const first=event('fire',{id:'first',count:1,dotDamage:damage,firstTickTimeMs:1100,endTimeMs:6100,includeEndTick:true});
    const second=event('fire',{id:'second',actionId:'other',actorId:'b',timeMs:1500,count:2,sourceSequencePath:[1],dotDamage:damage,
      firstTickTimeMs:2500,endTimeMs:7500,includeEndTick:true});
    const result=compileCnMarkEvents({scenario:team,consumptions:[first,second]});
    expect(result.supersededDamageHits).toHaveLength(5);
    expect(result.supersededDamageHits.every(p=>p.actorId==='a'&&p.actionId==='act'&&p.targetId==='e'&&
      p.replacement.actorId==='b'&&p.replacement.actionId==='other')).toBe(true);
    expect(result.packets.filter(p=>p.generatedMarkKind==='fire-dot').map(p=>[p.timeMs,p.actorId]))
      .toEqual([[1100,'a'],[2500,'b'],[3500,'b'],[4500,'b'],[5500,'b'],[6500,'b'],[7500,'b']]);
  });
  it('does not let a skipped action evict an accepted earlier Buff',()=>{
    const s={...scenario,actions:[...scenario.actions,{id:'skip',actorId:'a',startMs:500}]};
    const binding=createCnCombatTimelineAdapter({scenario:s,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',
      shieldPolicy:'none',packets:[],markConsumptions:[event('wood'),event('wood',{id:'skipped',actionId:'skip',timeMs:500,count:1})]},
      actionExecutionPlan:{actions:[{actionId:'act',execute:true},{actionId:'skip',execute:false}],executedActionIds:['act'],skippedActionIds:['skip']}});
    const active=resolveActiveEffectsAt(binding.effectTimeline,600,{calculatorOnly:true});
    expect(active).toHaveLength(1);expect(active[0].modifiers[0].valueRaw).toBe(300);
    expect(binding.packets).toHaveLength(1);
  });
  it('uses strict native timer thresholds, one attempt per update and counts failed conditions',()=>{
    const update=(timeMs,elapsed,canTrigger=true)=>({timeMs,elapsedRawQ16:String(elapsed),active:true,canTrigger});
    const result=compileCnFireTimerUpdates([
      update(1000,65536),update(1001,65537,false),update(2000,131072),
      update(3001,196609),update(3002,196610),
    ]);
    expect(result.ticks).toEqual([3001,3002]);
    expect(result.attempts.map(a=>a.count)).toEqual([1,2,3]);
    expect(()=>compileCnFireTimerUpdates([update(10,100),update(20,50)])).toThrow('reset');
  });
  it('generates fire damage only for successful active timer updates',()=>{
    const result=compileCnMarkEvents({scenario,consumptions:[event('fire',{
      dotDamage:damage,timerUpdates:[
        {timeMs:1100,elapsedRawQ16:'65536',active:true,canTrigger:true},
        {timeMs:1117,elapsedRawQ16:'66650',active:true,canTrigger:true},
        {timeMs:2117,elapsedRawQ16:'132186',active:true,canTrigger:false},
        {timeMs:3117,elapsedRawQ16:'197722',active:false,canTrigger:true},
      ],
    })]});
    expect(result.packets.map(p=>p.timeMs)).toEqual([100,1117]);
    expect(result.packets[1].sourceIdentity.asset).toContain('ast_197.asset');
  });
});
