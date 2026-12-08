import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnTargetElementState} from '../../simulation/mechanics/cnTargetElementState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199001.json','utf8'));
const element=source.objects.find(node=>node.data.fields.elementConfigId===199001217);
const scenario={sourceSnapshot:{id:source.sourceSnapshotId},actors:[{id:'a',characterId:199001}],enemy:{id:'boss'},
  actions:[{id:'E',actorId:'a',skillId:19900112}],time:{durationMs:30000,fps:60}};
const event=(id,timeMs)=>({id,actorId:'a',actionId:'E',timeMs,sourceSequencePath:[timeMs/20,2]});
const make=(grade=0)=>createCnTargetElementState({scenario,objects:source.objects,formulas:source.formulas,
  binding:{policy:'declared-empty-target-element-reference',sourceSnapshotId:source.sourceSnapshotId,targetId:'boss',
    abnormalResistance:0,randomSource:{policy:'seeded-reference',seed:12345},
    updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20}},
  resolveActorProperty:({item})=>{if(item.typeInt!==-19||item.targetType!==3)throw new Error('unexpected source operand');return grade;}});
const active=(state,timeMs,path=[timeMs/20,9])=>resolveActiveEffectsAt(createEffectRuntimeTimeline({scenario,generatedCommands:state.commands}),timeMs,
  {targetKind:'enemy',targetId:'boss',calculatorOnly:true,settlingSourceSequencePath:path});

it.each([0,3])('applies all ten real target property rows at grade %i under one lifetime, without adding a property-0 modifier',grade=>{
  const state=make(grade);expect(state.inject(event('first',100),element)).toMatchObject({handled:true,admitted:true});
  const [effect]=active(state,120);
  expect(effect.modifiers.map(row=>[row.attributeId,row.valueRaw,row.bucket])).toEqual(
    Array.from({length:10},(_,i)=>[61+i,-2000,'dynamicExtra']));
  expect(state.journal.find(row=>row.kind==='target-property-apply').properties[0]).toMatchObject({attributeId:0,valueRaw:0,ignored:true});
  state.inject(event('refresh',5000),element);
  expect(active(state,5000,[250,1])).toHaveLength(1);
  expect(active(state,5000,[250,3])).toHaveLength(1);
  expect(active(state,25000)).toHaveLength(1);expect(active(state,25000)[0].modifiers).toHaveLength(10);
  const expiry=state.journal.filter(row=>row.kind==='target-property-apply').at(-1).lifetime.expiresAtMs;
  state.finish();expect(active(state,expiry,[expiry/20,3])).toHaveLength(1);
  expect(active(state,expiry,[expiry/20,5])).toEqual([]);
  expect(active(state,30000)).toEqual([]);expect(state.pending).toEqual([]);
});
it('keeps the actual grade-four root condition ahead of its otherwise unconditional children',()=>{
  const state=make(4);expect(state.inject(event('rejected',100),element)).toMatchObject({handled:true,admitted:false});
  expect(state.commands).toEqual([]);expect(state.pending).toEqual([]);
});
it('does not partially apply an array when a real condition is added to one child',()=>{
  const conditional=structuredClone(element);
  conditional.data.fields.changePeopertyConditionArrayDatas[0].fields.conditions=[{fields:{conditionType:{rawValue:1}}}];
  const state=make();expect(state.inject(event('conditional',100),conditional)).toMatchObject({handled:false});
  expect(state.commands).toEqual([]);expect(state.pending[0]).toMatchObject({elementId:199001217,reason:'target-element-opcode-unimplemented'});
});
