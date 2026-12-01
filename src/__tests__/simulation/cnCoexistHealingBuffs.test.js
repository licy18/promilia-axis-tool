import {it,expect} from 'vitest';
import role from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const source=role.summonSource;
const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:30000,fps:60},actors:[{id:'a',characterId:107002}],
  enemy:{id:'target'},actions:[{id:'E',actorId:'a',type:'skill',startMs:0}]};
const objects=[...new Map([...role.objects,...source.objects].map(object=>[`${object.source.assetPath}|${object.source.localId}`,object])).values()];
const binding={objects,formulas:role.formulas,coexistBuffs:true,nativeActorHealing:true,nativeLayerState:{
  policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a'],
  updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20}}};
const element=id=>objects.find(object=>object.data.fields.elementConfigId===id);
const application=(id,timeMs,order)=>({id:`buff-${id}-${order}`,element:element(id),actorId:'a',actionId:'E',timeMs,
  sourceSequencePath:[timeMs/20,3,order],randomSample:500,propertyChildSamples:{'injectElementDataList:0':500}});

it('keeps independent coexist copies and emits instant heal children before the next-tick expiry',()=>{
  const result=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(480042006,100,0),application(480042006,100,1)]}});
  expect(result.unhandled).toEqual([]);expect(result.healingApplications).toHaveLength(2);
  expect(result.healingApplications.every(event=>event.timeMs===100&&event.element.data.fields.elementConfigId===107002216)).toBe(true);
  const parents=result.buffCommands.filter(command=>command.operation==='apply');expect(new Set(parents.map(command=>command.effectId)).size).toBe(2);
  const expires=result.commands.filter(command=>command.operation==='remove');expect(expires).toHaveLength(2);
  expect(expires.every(command=>command.timeMs===120)).toBe(true);
});
it('does not grant the conditional pickup properties without the passive marker',()=>{
  const result=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(480042003,100,0)]}});
  expect(result.buffJournal[0].admitted).toBe(false);expect(result.commands).toEqual([]);expect(result.healingApplications).toEqual([]);
});
