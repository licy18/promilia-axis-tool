import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import {createCnActorHpTriggerProfile,createCnActorTimeTriggerProfile,createCnActorTimeTriggerRuntime} from '../../simulation/mechanics/cnActorTimeTriggers';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const objects=source.objects,formulas=source.formulas,node=id=>objects.find(o=>o.data.fields.elementConfigId===id);
function setup(){
 const actorId='actor-112002',scenario={build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:3500},
  actors:[{id:actorId}],actions:[{id:'E',actorId}]},journal=[],commands=[];
 const listeners=[112002129,112002130].map((id,order)=>{
  const element=node(id),s=element.source,command={id:`listener-${id}`,effectId:`cn-native-counter:${s.assetPath}|${s.localId}`,
   sourceActorId:actorId,sourceActionId:null,targetKind:'actor',targetId:actorId,timeMs:0,durationMs:3501,
   operation:'apply',stackMode:'replace',stackDelta:1,maxStacks:1,modifiers:[],sourceStatus:'verified-battle-effect-generated',
   generatedVerified:true,appliedToCalculators:true,sourceIdentity:{asset:s.assetPath,localId:s.localId}};
  commands.push(command);return {command,origin:{id:`passive:${id}`,element,actorId,actionId:null,timeMs:0,sourceSequencePath:[0,order]},
   runtime:id===112002129?createCnActorHpTriggerProfile({element,objects,formulas}):createCnActorTimeTriggerProfile({element,objects,formulas}),endMs:3501,order};
 });
 expect(listeners.every(l=>l.runtime)).toBe(true);
 const effectTimeline=createEffectRuntimeTimeline({scenario,generatedCommands:commands});
 const runtime=createCnActorTimeTriggerRuntime({scenario,listeners,binding:{objects,formulas,randomSource:{seed:12345},nativeLayerState:{
  updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:scenario.sourceSnapshot.id,stepMs:20}}},
  actorHpBaselines:{[actorId]:{initialHp:4000,maxHp:10000}},effectTimeline,journal,requireKnownElementState:()=>{},
  onCommands:extra=>{commands.push(...extra);Object.assign(effectTimeline,createEffectRuntimeTimeline({scenario,generatedCommands:commands}));}});
 let hp=4000;
 const change=(timeMs,value,{received=false,healing=false,emitted=true}={})=>{
  const sourceSequencePath=[timeMs/20,3,0];runtime.advanceBefore({timeMs,sourceSequencePath});
  runtime.observeHp({actorId,currentValue:value,maxValue:10000},{before:{actorId,currentValue:hp,maxValue:10000},
   timeMs,sourceSequencePath,hitKey:`settled-${timeMs}`,actionId:'E',healing,incomingDamage:received,
   ...(received?{afterReceiveDamage:{emitted,...(emitted?{battleTimeSeconds:timeMs/1000,sourceSequencePath:[...sourceSequencePath,1]}:{})}}:{})});hp=value;
 };
 const active=timeMs=>resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'actor',targetId:actorId,calculatorOnly:true})
  .filter(e=>e.modifiers.some(m=>m.attributeId===24));
 return {runtime,journal,commands,change,active,receive:(timeMs,value,emitted=true)=>change(timeMs,value,{received:true,emitted})};
}

it('uses the real receive event, excludes healing and HP-only changes, and preserves the exact 50 percent boundary',()=>{
 const t=setup();t.runtime.advanceBefore({timeMs:100,sourceSequencePath:[5,0]});expect(t.active(100)).toHaveLength(0);
 t.change(100,4500,{healing:true});expect(t.active(100)).toHaveLength(0);
 t.change(120,4300);expect(t.active(120)).toHaveLength(0);
 t.receive(200,4000);expect(t.active(200)).toHaveLength(1);
 const gained=t.journal.find(e=>e.acquisitionKind==='source-after-receive-damage-property');
 expect(gained).toMatchObject({elementId:112002128,causedByHitKey:'settled-200',timeMs:200,valueRaw:3000});
 t.receive(220,4000);expect(t.journal.filter(e=>e.kind==='native-owner-receive-damage-trigger')).toHaveLength(2);
 t.change(300,5000);t.runtime.advanceBefore({timeMs:1100,sourceSequencePath:[55,0]});expect(t.active(1100)).toHaveLength(1);
 expect(t.journal.filter(e=>e.kind==='native-owner-receive-damage-trigger').map(e=>e.passed)).toEqual([true,true]);
 t.change(1200,5001);t.runtime.advanceBefore({timeMs:2100,sourceSequencePath:[105,0]});expect(t.active(2100)).toHaveLength(0);
 expect(t.journal.find(e=>e.kind==='native-counter-dispel')).toMatchObject({elementId:112002131,timeMs:2020});
 t.receive(2200,5000);expect(t.active(2200)).toHaveLength(0);t.receive(2300,4999);expect(t.active(2300)).toHaveLength(1);
});

it('does not treat event param2 as cooldown and rejects an unbound receive-event source shape',()=>{
 expect(node(112002129).data.fields.triggerParam2).toBe(100);const t=setup();t.receive(100,3900);t.receive(120,3880);
 expect(t.journal.filter(e=>e.kind==='native-owner-receive-damage-trigger'&&e.passed)).toHaveLength(2);
 const element=structuredClone(node(112002129));element.data.fields.triggerInv=100;
 expect(createCnActorHpTriggerProfile({element,objects,formulas})).toBeNull();
 expect(()=>t.runtime.observeHp({actorId:'actor-112002',currentValue:4300,maxValue:10000})).toThrow('pre-change snapshot');
});

it('does not substitute a missing or un-emitted receive receipt with a changed HP snapshot',()=>{
 const t=setup();t.receive(100,3900,false);expect(t.active(100)).toHaveLength(0);
 expect(t.journal.filter(e=>e.kind==='native-owner-receive-damage-trigger')).toEqual([]);
 expect(()=>t.runtime.observeHp({actorId:'actor-112002',currentValue:3800,maxValue:10000},{
  before:{actorId:'actor-112002',currentValue:3900,maxValue:10000},timeMs:200,sourceSequencePath:[10,3,0],
  hitKey:'unbound',actionId:'E',incomingDamage:true})).toThrow('受击事件');
});
