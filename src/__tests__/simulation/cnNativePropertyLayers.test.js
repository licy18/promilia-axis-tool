import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-native-property-layers-2451868.json';
import canEat from '../../../fixtures/client-intake/cn-can-eat-soul-2451868.json';
import {compileCnNativeActorPropertyInjection} from '../../simulation/mechanics/cnActorPropertyEffects';
import {evaluateCnNativeFormula} from '../../simulation/mechanics/cnNativeFormula';
import {compileCnLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createThreeValueRuntimeStateSnapshots} from '../../simulation/runtime/threeValueRuntimeStateSnapshots';

const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:30000,fps:60},
  actors:[{id:'a',characterId:103002}],enemy:{id:'e'},actions:[{id:'Q',actorId:'a',type:'skill',startMs:0}]};
const object=id=>source.objects.find(object=>object.data.fields.elementConfigId===id);
const event=(id,grade=0)=>({id:`layers-${id}`,build:'2160028',actorId:'a',sourceActorId:'a',actionId:'Q',
  timeMs:100,sourceSequencePath:[1],element:object(id),targets:source.objects.filter(object=>
    object.source.type==='ConfigTChangePropertyElementParams'),formulas:source.formulas,
  selfHeroGrade:grade,sourceHeroGrade:grade,randomSample:5000,targetRandomSamples:{0:5000,1:6000}});
const compile=events=>compileCnLayerInjections({scenario,events});
const active=(result,timeMs,path=[999])=>resolveActiveEffectsAt(createEffectRuntimeTimeline({scenario,generatedCommands:result.commands}),timeMs,
  {targetKind:'actor',targetId:'a',calculatorOnly:true,settlingSourceSequencePath:path});

it('keeps a direct current after-damage source-clear property without inventing an owned parent',()=>{
  const element=canEat.records.find(o=>o.data.fields.elementConfigId===19001108),
    options={scenario,event:{id:'settled-heavy-property',actorId:'a',sourceEntityId:'a',targetEntityId:'a',actionId:'Q',timeMs:100,
      sourceSequencePath:[5,2],targetRandomSamples:{0:5000}},element,layerCount:1,index:0,
      evaluate:(id,parameters)=>evaluateCnNativeFormula({program:source.formulas.find(p=>p.id===id),parameters}),
      clock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20}};
  expect(()=>compileCnNativeActorPropertyInjection(options)).toThrow('supported unconditional additive');
  const result=compileCnNativeActorPropertyInjection({...options,sourceExitReference:true});
  expect(result.command.sourceIdentity).toMatchObject({clearType:74,clearPolicy:'owned-source-field-exit-reference',clearSourceActorId:'a'});
  expect(result.command.sourceIdentity).not.toHaveProperty('clearParentElementId');
  expect(result.command.modifiers).toMatchObject([{attributeId:222,valueRaw:5240,propertyTags:[]}]);
  expect(result.journal.lifetime.sourceDurationMs).toBe(12000);
  expect(()=>compileCnNativeActorPropertyInjection({...options,sourceExitReference:true,clock:null})).toThrow('实际来源角色');
});

it('injects the real six-layer critical property, respecting admission, cap and lifetime',()=>{
  const result=compile([event(103002255)]),effects=active(result,100);
  expect(effects).toHaveLength(1);expect(effects[0].stacks).toBe(6);
  expect(effects[0].modifiers).toMatchObject([{attributeId:7,bucket:'dynamicExtra',valueRaw:800,scaleWithStacks:true}]);
  expect(active(result,100,[1,0])).toHaveLength(0);
  expect(active(result,22101)).toHaveLength(0);
  expect(compile([event(103002255,4)]).commands).toHaveLength(0);
});
it('executes both native grade-four destinations and keeps property filters separate from element tags',()=>{
  const result=compile([event(103002286,4)]),effects=active(result,200);
  expect(effects.map(effect=>effect.stacks)).toEqual([9,9]);
  expect(effects.flatMap(effect=>effect.modifiers)).toMatchObject([
    {attributeId:7,valueRaw:800,propertyTags:[]},{attributeId:21,valueRaw:200,propertyTags:[]},
  ]);
  expect(compile([event(103002286,0)]).commands).toEqual([]);
});
it('uses actual layer state for queries, rather than treating an executed property as absent',()=>{
  const state=compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a']}},
    bound:{events:[event(103002255)]}});
  const parameters=Array(26).fill(0);parameters[12]=103002276;
  const query=timeMs=>state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
    parameters,actorId:'a',timeMs,sourceSequencePath:[999]});
  expect(query(101)).toBe(6);expect(query(22101)).toBe(0);
});
it('applies the native nine-layer damage property to actual HP settlement and removes it at expiry',()=>{
  const targetScenario={...scenario,enemy:{id:'e',stats:{maxHp:100000,initialToughness:1000,maxToughness:1000}},
    actors:[{...scenario.actors[0],stats:{maxSp:100},initialEnergy:100}]};
  const packets=[99,101,15200].map((timeMs,index)=>({hitKey:`hit-${index}`,timeMs,sourceSequencePath:[2,index],
    actorId:'a',actionId:'Q',targetId:'e',sourceIdentity:{asset:'current-source-hit',localId:'0'},
    damage:{mode:'normal',baseDamage:1000,attackerLevel:50,targetDefense:0,critical:false,criticalPolicy:'non-critical-reference'}}));
  const binding=createCnCombatTimelineAdapter({scenario:targetScenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',
    shieldPolicy:'none',packets,layerInjections:[event(103002286,4)]}});
  const appliedDeltas=packets.map(packet=>({id:packet.hitKey,actionId:'Q',actorId:'a',hitKey:packet.hitKey,timeMs:packet.timeMs,
    sourceSequencePath:packet.sourceSequencePath,trackKey:'enemyHpDamage',delta:999,hpDelta:999,applied:true,
    mechanismContext:{action:{actionId:'Q',actorId:'a',targetId:'e'},hit:{hitKey:packet.hitKey,timeMs:packet.timeMs},
      ownership:{energyOwnerActorId:'a',targetEnemyId:'e'}}}));
  const result=createThreeValueRuntimeStateSnapshots({scenario:targetScenario,appliedDeltas,threeValueMechanicsAdapterRegistry:binding.registry});
  expect(result.snapshots.map(snapshot=>snapshot.before.enemyHp.currentValue-snapshot.after.enemyHp.currentValue)).toEqual([1000,1180,1000]);
});
it('keeps source and self grade distinct, and requires separate child sampling',()=>{
  expect(compile([{...event(103002255,4),sourceHeroGrade:0}]).commands).toHaveLength(1);
  expect(()=>compile([{...event(103002255),targetRandomSamples:{}}])).toThrow('separate source sample');
  const invalid=structuredClone(event(103002255));invalid.targets.find(object=>object.data.fields.elementConfigId===103002276)
    .data.fields.defaultConditions=[1];
  expect(()=>compile([invalid])).toThrow('supported unconditional additive');
});
