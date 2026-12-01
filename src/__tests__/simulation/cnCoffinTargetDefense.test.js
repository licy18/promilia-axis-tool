import {it,expect} from 'vitest';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import {createCnTargetElementState} from '../../simulation/mechanics/cnTargetElementState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const objects=[...new Map([...lan.objects,...lan.summonSource.objects].map(object=>[object.key,object])).values()];
const element=objects.find(object=>object.data.fields.elementConfigId===480141022);
it('uses the original enemy state for the source three-layer defense reduction and refreshed expiry',()=>{
  const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:lan.sourceSnapshotId},
    time:{durationMs:60000,fps:60},actors:[{id:'owner',characterId:101014}],enemy:{id:'boss'},
    actions:[{id:'E',type:'skill',actorId:'owner',skillId:10101412,startMs:0,endMs:60000}]};
  const binding={policy:'declared-empty-target-element-reference',sourceSnapshotId:lan.sourceSnapshotId,targetId:'boss',
    randomSource:{policy:'seeded-reference',seed:142},abnormalResistance:0,
    updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:lan.sourceSnapshotId,stepMs:20}};
  const state=createCnTargetElementState({scenario,binding,objects,formulas:lan.formulas});
  for(const timeMs of [0,100,200,300])state.inject({id:`after-hit:${timeMs}`,actorId:'owner',actionId:'E',skillId:48014105,
    timeMs,sourceSequencePath:[Math.floor(timeMs/20),5,0,1],summonedItemInstanceId:'coffin'},element);
  state.finish();
  expect(state.pending).toEqual([]);
  const applies=state.journal.filter(event=>event.kind==='target-property-apply');
  expect(applies.map(event=>event.after)).toEqual([1,2,3,3]);
  expect(applies.every(event=>event.attributeId===3&&event.valueRaw===-400)).toBe(true);
  const expiry=applies.at(-1).lifetime.expiresAtMs;
  expect(applies.at(-1).lifetime.sourceDurationMs).toBe(24000);expect(expiry).toBeGreaterThanOrEqual(24300);
  expect(expiry).toBeLessThanOrEqual(24320);
  const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:state.commands});
  const at=timeMs=>resolveActiveEffectsAt(timeline,timeMs,{targetKind:'enemy',targetId:'boss',calculatorOnly:true,
    settlingSourceSequencePath:[Number.MAX_SAFE_INTEGER]}).filter(effect=>effect.effectId.includes('ast_480141022.'));
  expect(at(320)[0].stacks).toBe(3);expect(at(expiry-1)[0].stacks).toBe(3);expect(at(expiry)).toEqual([]);
  expect(state.commands.every(command=>command.targetKind==='enemy'&&command.targetId==='boss')).toBe(true);
});
it('executes the actual fixed-duration frozen control, preserves Block and identifies its camera-only child',()=>{
  const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:lan.sourceSnapshotId},
    time:{durationMs:4000,fps:60},actors:[{id:'owner',characterId:101014}],enemy:{id:'boss'},
    actions:[{id:'exit',type:'skill',actorId:'owner',skillId:10101422,startMs:0,endMs:4000}]};
  const binding={policy:'declared-empty-target-element-reference',sourceSnapshotId:lan.sourceSnapshotId,targetId:'boss',
    randomSource:{policy:'seeded-reference',seed:142},abnormalResistance:0,
    controlReference:{policy:'stationary-hypothetical-target-no-extra-immunity',diminishingReturns:false},
    updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:lan.sourceSnapshotId,stepMs:20}};
  const state=createCnTargetElementState({scenario,binding,objects,formulas:lan.formulas});
  const frozen=objects.find(object=>object.data.fields.elementConfigId===101014095);
  for(const timeMs of [0,500,1200])state.inject({id:`frozen:${timeMs}`,actorId:'owner',actionId:'exit',skillId:10101422,
    timeMs,sourceSequencePath:[Math.floor(timeMs/20),2]},frozen);
  state.finish();expect(state.pending).toEqual([]);
  const admitted=state.journal.filter(event=>event.kind==='target-control-reference');
  expect(admitted.map(event=>event.timeMs)).toEqual([0,1200]);
  expect(admitted.every(event=>event.lifetime.sourceDurationMs===1000&&event.durationMs===1020)).toBe(true);
  expect(state.journal.some(event=>event.kind==='target-control-blocked-existing'&&event.timeMs===500)).toBe(true);
  const presentation=state.journal.filter(event=>event.elementId===101014107);
  expect(presentation).toHaveLength(2);expect(presentation.every(event=>event.presentationRendered===false&&event.executed===false)).toBe(true);
  expect(state.commands.every(command=>command.targetKind==='enemy'&&command.modifiers.length===0)).toBe(true);
});
