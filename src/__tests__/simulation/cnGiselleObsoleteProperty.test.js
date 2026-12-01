import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import abi from '../../data/generated/cn-character-sources/cnCharacterSource_107003.json';
import {createCnTargetElementState} from '../../simulation/mechanics/cnTargetElementState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const objects=[...new Map([...source.objects,...source.gradeSource.objects].map(o=>[o.key,o])).values()],element=objects.find(o=>o.data.fields.elementConfigId===112001283);
const scenario={sourceSnapshot:{id:source.sourceSnapshotId},actors:[{id:'a',characterId:112001}],enemy:{id:'boss'},
  actions:[{id:'H',actorId:'a',skillId:11200141}],time:{durationMs:40000,fps:60,unit:'ms'}};
const make=grade=>createCnTargetElementState({scenario,objects,formulas:source.formulas.map(f=>f.nativeProgram??f),
  binding:{policy:'declared-empty-target-element-reference',sourceSnapshotId:source.sourceSnapshotId,targetId:'boss',abnormalResistance:0,
    randomSource:{policy:'seeded-reference',seed:12345},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20}},
  resolveActorProperty:({item})=>{if(item.targetType===3&&item.typeInt===-19)return grade;throw new Error('fixture only binds the source grade operand');}});
const event=(id,timeMs,index)=>({id,actorId:'a',actionId:'H',timeMs,sourceSequencePath:[Math.floor(timeMs/20),2,index]});
it('keeps the actual grade-three condition false rather than silently granting the obsolete field',()=>{
  const state=make(3);expect(state.inject(event('below',0,0),element)).toMatchObject({handled:true,admitted:false});
  expect(state.commands).toEqual([]);expect(state.pending).toEqual([]);
});
it('stores five real 500-point layers at the source cap and removes them at expiry',()=>{
  const state=make(4);for(let i=0;i<7;i++)expect(state.inject(event(`layer-${i}`,0,i),element)).toMatchObject({handled:true,admitted:true});
  state.advance(event('after-expiry',15100,0));state.finish();
  const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:state.commands}),at=t=>resolveActiveEffectsAt(timeline,t,
    {targetKind:'enemy',targetId:'boss',calculatorOnly:true,settlingSourceSequencePath:[Math.floor(t/20),3]});
  expect(at(100)).toHaveLength(1);expect(at(100)[0].stacks).toBe(5);
  expect(at(100)[0].modifiers).toContainEqual(expect.objectContaining({attributeId:203,valueRaw:500}));
  expect(at(14980)).toHaveLength(1);expect(at(15100)).toEqual([]);expect(state.pending).toEqual([]);
  expect(state.journal.filter(e=>e.kind==='target-property-apply').map(e=>e.after)).toEqual([1,2,3,4,5,5,5]);
});
it('keeps the Abi earth-parent physical and obsolete children separate and removes both with their real parent',()=>{
  const abiScenario={...scenario,actors:[{id:'a',characterId:107003}],actions:[{id:'H',actorId:'a',skillId:10700310}]};
  const state=createCnTargetElementState({scenario:abiScenario,objects:abi.objects,formulas:abi.formulas.map(f=>f.nativeProgram??f),
    binding:{policy:'declared-empty-target-element-reference',sourceSnapshotId:abi.sourceSnapshotId,targetId:'boss',abnormalResistance:0,
      randomSource:{policy:'seeded-reference',seed:12345},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:abi.sourceSnapshotId,stepMs:20}},
    resolveActorProperty:()=>0});
  const earth=abi.objects.find(o=>o.data.fields.elementConfigId===616);
  expect(state.inject(event('earth-parent',0,0),earth)).toMatchObject({handled:true,admitted:true});
  state.advance(event('after-earth',5100,0));state.finish();
  const timeline=createEffectRuntimeTimeline({scenario:abiScenario,generatedCommands:state.commands});
  const active=t=>resolveActiveEffectsAt(timeline,t,{targetKind:'enemy',targetId:'boss',calculatorOnly:true});
  const modifiers=active(100).flatMap(e=>e.modifiers);
  expect(modifiers).toContainEqual(expect.objectContaining({attributeId:202,valueRaw:1800}));
  expect(modifiers).toContainEqual(expect.objectContaining({attributeId:203,valueRaw:1800}));
  expect(active(5100)).toEqual([]);expect(state.pending).toEqual([]);
});
