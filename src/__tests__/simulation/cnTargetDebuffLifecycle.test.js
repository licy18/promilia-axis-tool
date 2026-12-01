import {it,expect} from 'vitest';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCnTargetElementState} from '../../simulation/mechanics/cnTargetElementState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const objects=[...new Map([...luluka.objects,...misa.objects].map(object=>[object.key,object])).values()];
const formulas=[...new Map([...luluka.formulas,...misa.formulas].map(formula=>{const row=formula.nativeProgram??formula;return [row.id,row];})).values()];
const node=id=>objects.find(object=>object.data.fields.elementConfigId===id),snapshot=luluka.sourceSnapshotId;
const scenario={sourceSnapshot:{id:snapshot},actors:[{id:'luluka',characterId:108002},{id:'misa',characterId:107002}],enemy:{id:'boss'},
  actions:[{id:'luluka-H',actorId:'luluka'},{id:'misa-H',actorId:'misa'}],time:{durationMs:65000,unit:'ms',fps:60}};
const binding={policy:'declared-empty-target-element-reference',sourceSnapshotId:snapshot,targetId:'boss',abnormalResistance:0,
  randomSource:{policy:'seeded-reference',seed:12345},updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:snapshot},
  battleLifecycleReference:{policy:'fixed-target-living-source-battle-reference',targetId:'boss',battleActive:true,sourceActorIds:['luluka','misa']}};
const event=(id,timeMs,actorId)=>({id,timeMs,actorId,sourceEntityId:actorId,actionId:`${actorId}-H`,sourceSequencePath:[timeMs/20,2]});
const make=(policy=binding)=>createCnTargetElementState({scenario,binding:policy,objects,formulas,resolveActorProperty:({item})=>{
  if(item.typeInt===-19&&item.targetType===3)return 1;
  throw new Error('测试未绑定该实际源操作数');
}});
const active=(state,timeMs,phase=3)=>resolveActiveEffectsAt(createEffectRuntimeTimeline({scenario,generatedCommands:state.commands}),timeMs,
  {targetKind:'enemy',targetId:'boss',calculatorOnly:true,settlingSourceSequencePath:[timeMs/20,phase]});
const defense=(state,timeMs,phase=3)=>active(state,timeMs,phase).filter(effect=>effect.modifiers.some(modifier=>modifier.attributeId===3));

it('executes the real Luluka Cover child on the target, replaces it once and removes its permanent child at parent expiry',()=>{
  const state=make(),buff=node(108002239);
  expect(state.inject(event('water-first',100,'luluka'),buff)).toMatchObject({handled:true,admitted:true});
  expect(state.inject(event('water-refresh',1000,'luluka'),buff)).toMatchObject({handled:true,admitted:true});state.finish();
  expect(defense(state,1200)).toHaveLength(1);expect(defense(state,1200)[0].stacks).toBe(1);
  expect(defense(state,1200)[0].modifiers[0]).toMatchObject({attributeId:3,bucket:'dynamicPercent',scaleWithStacks:true});
  expect(defense(state,1200)[0].modifiers[0].valueRaw).toBeCloseTo(-2000,0);
  expect(defense(state,24200)).toHaveLength(1);expect(defense(state,25000,5)).toEqual([]);
  expect(state.journal).toContainEqual(expect.objectContaining({elementId:108002239,kind:'target-buff-apply',clearType:66,inheritType:1}));
  expect(state.journal).toContainEqual(expect.objectContaining({elementId:108002235,kind:'target-element-remove',reason:'owned-parent-remove',parentRemovalReason:'source-lifetime',timeMs:25000}));
  expect(state.commands.every(command=>command.targetKind==='enemy'&&command.targetId==='boss')).toBe(true);expect(state.pending).toEqual([]);
});

it('uses the actual Misa parent and child two-layer limits and refreshes both even at the cap',()=>{
  const state=make(),buff=node(107002296);
  for(const timeMs of [100,1000,5000])expect(state.inject(event(`thorn-${timeMs}`,timeMs,'misa'),buff).handled).toBe(true);
  state.finish();
  expect(state.journal.filter(row=>row.elementId===107002297&&row.kind==='target-property-apply').map(row=>row.after)).toEqual([1,2,2]);
  expect(defense(state,200)[0].stacks).toBe(1);expect(defense(state,1200)[0].stacks).toBe(2);expect(defense(state,5020)[0].stacks).toBe(2);
  expect(defense(state,25020)).toHaveLength(1);expect(defense(state,29000,3)).toHaveLength(1);expect(defense(state,29000,5)).toEqual([]);
  expect(state.pending).toEqual([]);
});

it('keeps the two source debuffs independent on the same Boss',()=>{
  const state=make();state.inject(event('water',100,'luluka'),node(108002239));
  state.inject(event('thorn-one',200,'misa'),node(107002296));state.inject(event('thorn-two',400,'misa'),node(107002296));
  const effects=defense(state,500);
  expect(effects.map(effect=>effect.stacks).sort()).toEqual([1,2]);
  expect(effects.reduce((sum,effect)=>sum+effect.modifiers[0].valueRaw*effect.stacks,0)).toBeCloseTo(-6000,0);
});

it('does not invent a living-source lifecycle or permit unknown source-clear flags',()=>{
  const {battleLifecycleReference,...policy}=binding;
  expect(make(policy).inject(event('unknown-life',100,'luluka'),node(108002239))).toMatchObject({handled:false});
  const source=structuredClone(node(107002296));source.data.fields.clearType.rawValue=8;
  expect(make().inject(event('unknown-clear',100,'misa'),source)).toMatchObject({handled:false});
  expect(make({...binding,battleLifecycleReference:{...battleLifecycleReference,sourceActorIds:['misa']}})
    .inject(event('wrong-source',100,'luluka'),node(108002239))).toMatchObject({handled:false});
});
