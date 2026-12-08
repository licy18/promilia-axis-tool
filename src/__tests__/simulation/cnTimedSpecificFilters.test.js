import {it,expect} from 'vitest';
import lily from '../../data/generated/cn-character-sources/cnCharacterSource_102001.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const objects=[...new Map([...lily.objects,...lily.summonSource.objects].map(object=>[object.key,object])).values()];
const element=id=>objects.find(object=>object.data.fields.elementConfigId===id);
const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:lily.sourceSnapshotId},time:{durationMs:2000,fps:60},
  actors:[{id:'owner',characterId:102001},{id:'receiver',characterId:101010}],enemy:{id:'boss'},
  actions:[{id:'cast',actorId:'owner',skillId:10200122,type:'skill',startMs:0,endMs:2000}]};
const binding={objects,formulas:lily.formulas,nativeLayerState:{policy:'declared-empty-source-effect-reference',
  sourceSnapshotId:lily.sourceSnapshotId,actorIds:['owner','receiver'],updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:lily.sourceSnapshotId,stepMs:20}}};
const application=(id,timeMs,order)=>({id:`${id}:${timeMs}:${order}`,actorId:'owner',targetEntityId:'receiver',actionId:'cast',
  timeMs,sourceSequencePath:[Math.floor(timeMs/20),5,order],element:element(id),randomSample:0,propertyChildSamples:{'injectElementDataList:0':0}});
const layers=(state,id,timeMs)=>{const parameters=Array(26).fill(0);parameters[12]=id;
  return state.resolveProperty({actorId:'receiver',timeMs,sourceSequencePath:[Math.floor(timeMs/20),9],parameters,
    item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0}});};
it('frees the old Coexist property instance when the Cover parent is replaced',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(480122002,0,0),application(480122002,100,0)]}});
  expect(state.unhandled).toEqual([]);
  expect(layers(state,480122002,120)).toBe(1);expect(layers(state,480122004,120)).toBe(1);
  expect(state.journal.some(row=>row.kind==='native-owned-property-remove'&&row.timeMs===100)).toBe(true);
});
it('uses the source shared removal budget and stops filtering after the remaining two layers are consumed',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(480122002,0,0),
    ...[1,2,3].map(order=>application(480122002,200,order))],nativeTimedFilterApplications:[application(480122006,200,0)]}});
  const sweep=state.journal.find(row=>row.kind==='native-timed-specific-filter');
  expect(sweep).toMatchObject({destroyCount:3,removedLayers:1,remaining:2});
  expect(state.journal.filter(row=>row.kind==='native-timed-element-filtered')).toHaveLength(2);
  expect(layers(state,480122002,200)).toBe(1);expect(layers(state,480122004,200)).toBe(1);
});
it('expires the actual one-millisecond source filter on the declared native grid instead of treating it as one second',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(480122002,0,0),application(480122002,220,0)],
    nativeTimedFilterApplications:[application(480122006,200,0)]}});
  expect(state.journal.find(row=>row.kind==='native-timed-specific-filter').expiresAtMs).toBe(220);
  expect(layers(state,480122002,200)).toBe(0);expect(layers(state,480122004,200)).toBe(0);
  expect(layers(state,480122002,220)).toBe(1);expect(layers(state,480122004,220)).toBe(1);
});
