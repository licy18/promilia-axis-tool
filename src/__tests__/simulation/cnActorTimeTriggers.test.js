import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108001.json';
import {createCnActorTimeTriggerProfile,createCnActorTimeTriggerRuntime,createCnTimeLoopClock} from '../../simulation/mechanics/cnActorTimeTriggers';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {compileCnCounterDispels} from '../../simulation/mechanics/cnLayerInjections';

const objects=[...new Map([...source.objects,...source.gradeSource.objects].map(o=>[o.key,o])).values()];
const formulas=[...new Map([...source.formulas,...source.gradeSource.formulas].map(p=>[p.id,{...(p.nativeProgram??p),build:'2160028'}])).values()];
const node=id=>objects.find(o=>o.data.fields.elementConfigId===id);
it('retains one native overdue attempt per update even when the current world delta is zero',()=>{
  const clock=createCnTimeLoopClock({intervalMs:100,frequency:4,timeExeFirstFrame:false});
  expect(clock.update({deltaSeconds:0})).toMatchObject({attempted:false,count:0});
  expect(clock.update({deltaSeconds:.6})).toMatchObject({attempted:true,count:1});
  for(const count of [2,3,4])expect(clock.update({deltaSeconds:0})).toMatchObject({attempted:true,count});
  expect(clock.complete()).toBe(true);expect(clock.update({deltaSeconds:0}).attempted).toBe(false);
});
it('uses actual looping time conditions and one Block instance across strict HP thresholds',()=>{
  const actorId='actor-108001',scenario={build:'2160028',sourceSnapshot:{id:source.roster.sourceSnapshotId},time:{durationMs:5500},
    actors:[{id:actorId,cnReferenceAttributes:{attributes:[{id:5,effectiveValue:10000}]}}],actions:[{id:'E',actorId}]};
  const commands=[],journal=[],listeners=[108001274,108001275].map((id,order)=>{
    const element=node(id),s=element.source,effectId=`cn-native-counter:${s.assetPath}|${s.localId}`;
    const command={id:`listener-${id}`,effectId,sourceActorId:actorId,sourceActionId:null,targetKind:'actor',targetId:actorId,timeMs:0,durationMs:5501,
      operation:'apply',stackMode:'replace',stackDelta:1,maxStacks:1,modifiers:[],sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
      sourceIdentity:{asset:s.assetPath,localId:s.localId,targetAsset:s.assetPath,targetLocalId:s.localId}};
    commands.push(command);return {command,origin:{id:`grade-initial:${id}`,element,actorId,actionId:null,timeMs:0,sourceSequencePath:[0,order]},
      runtime:createCnActorTimeTriggerProfile({element,objects,formulas}),endMs:5501,order};
  });
  expect(listeners.every(l=>l.runtime?.timeEvent)).toBe(true);
  const effectTimeline=createEffectRuntimeTimeline({scenario,generatedCommands:commands});
  const runtime=createCnActorTimeTriggerRuntime({scenario,listeners,binding:{objects,formulas,randomSource:{seed:12345},nativeLayerState:{
    updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:scenario.sourceSnapshot.id,stepMs:20}}},
    actorHpBaselines:{[actorId]:{initialHp:10000,maxHp:10000}},effectTimeline,journal,requireKnownElementState:()=>{},
    onCommands:extra=>{commands.push(...extra);Object.assign(effectTimeline,createEffectRuntimeTimeline({scenario,generatedCommands:commands}));}});
  const at=timeMs=>runtime.advanceBefore({timeMs,sourceSequencePath:[timeMs/20,0]});
  const gains=()=>journal.filter(e=>e.elementId===108001273&&e.applied===true);
  at(1500);expect(gains().map(e=>e.timeMs)).toEqual([20]);expect(journal.some(e=>e.blocked&&e.timeMs===1020)).toBe(true);
  runtime.observeHp({actorId,currentValue:8000,maxValue:10000});at(2500);
  expect(gains()).toHaveLength(1);expect(journal.filter(e=>e.kind==='native-counter-dispel')).toHaveLength(0);
  runtime.observeHp({actorId,currentValue:7900,maxValue:10000});at(3500);
  expect(journal.find(e=>e.kind==='native-counter-dispel')).toMatchObject({timeMs:3020,elementId:108001276});
  runtime.observeHp({actorId,currentValue:8000,maxValue:10000});at(4500);expect(gains()).toHaveLength(1);
  runtime.observeHp({actorId,currentValue:8100,maxValue:10000});runtime.finish();
  expect(gains().map(e=>e.timeMs)).toEqual([20,5020]);
  const active=resolveActiveEffectsAt(effectTimeline,5500,{targetKind:'actor',targetId:actorId,calculatorOnly:true});
  expect(active.filter(e=>e.modifiers.some(m=>m.attributeId===1))).toHaveLength(1);
  const checks=journal.filter(e=>e.kind==='native-owner-time-trigger'&&e.elementId===108001274);
  expect(checks.map(e=>e.timeMs)).toEqual([20,1020,2020,3020,4020,5020]);
  expect(checks.map(e=>e.passed)).toEqual([true,true,false,false,false,true]);
});
it('does not accept an actionless dispel as a passive without the explicit initialized source context',()=>{
  const scenario={build:'2160028',actors:[{id:'actor'}],actions:[],time:{durationMs:1000}};
  const event={id:'clear',actorId:'actor',actionId:null,timeMs:20,sourceSequencePath:[1],build:'2160028',admitted:true,element:node(108001276),targets:[node(108001273)]};
  expect(()=>compileCnCounterDispels({scenario,events:[event],allowCoverProperties:true})).toThrow();
  expect(()=>compileCnCounterDispels({scenario,events:[event],allowCoverProperties:true,allowPassiveSources:true})).toThrow();
});

it('updates a finite HP timer before the native removal sweep on its final frame',()=>{
  const actorId='actor-108001',snapshot=source.roster.sourceSnapshotId;
  const scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:2200},actors:[{id:actorId}],actions:[]};
  const element=structuredClone(node(108001274));element.data.fields.duration=2000;
  const s=element.source,effectId=`cn-native-counter:${s.assetPath}|${s.localId}`;
  const expiryPath=[101,4,0,1,0],command={id:'finite-apply',effectId,targetKind:'actor',targetId:actorId,sourceActorId:actorId,sourceActionId:null,
    timeMs:0,durationMs:2201,operation:'apply',stackMode:'replace',stackDelta:1,maxStacks:1,modifiers:[],
    sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
    sourceIdentity:{asset:s.assetPath,localId:s.localId,targetAsset:s.assetPath,targetLocalId:s.localId}};
  // The current f32 lifetime reaches two seconds at 2020ms. Native Update
  // runs before the explicit removal, rather than suppressing this last call.
  const commands=[command,{...command,id:'finite-expiry',timeMs:2020,operation:'remove',sourceSequencePath:expiryPath,
    sourceIdentity:{...command.sourceIdentity,sourceSequencePath:expiryPath,sameFrameVisibility:'strict-source-sequence'}}],journal=[];
  const effectTimeline=createEffectRuntimeTimeline({scenario,generatedCommands:commands});
  const listener={command,origin:{id:'grade-initial:finite',element,actorId,actionId:null,timeMs:0,sourceSequencePath:[0,0]},
    runtime:createCnActorTimeTriggerProfile({element,objects,formulas}),endMs:2020,order:0};
  const runtime=createCnActorTimeTriggerRuntime({scenario,listeners:[listener],binding:{objects,formulas,randomSource:{seed:12345},
    nativeLayerState:{updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
    actorHpBaselines:{[actorId]:{initialHp:10000,maxHp:10000}},effectTimeline,journal,requireKnownElementState:()=>{},
    onCommands:extra=>{commands.push(...extra);Object.assign(effectTimeline,createEffectRuntimeTimeline({scenario,generatedCommands:commands}));}});
  runtime.finish();
  const ticks=journal.filter(e=>e.kind==='native-owner-time-trigger');
  expect(ticks.map(e=>e.timeMs)).toEqual([20,1020,2020]);
  expect(ticks.at(-1).sourceSequencePath.slice(0,4)).toEqual([101,4,0,0]);
});
