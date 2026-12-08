import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-direct-native-properties-2451868.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

const clock={policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId};
const setup=(characterId,parentId,times,removeAt,grade=0)=>{
  const entry=source.entries.find(entry=>entry.characterId===characterId),object=id=>entry.objects.find(object=>object.data.fields.elementConfigId===id);
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:12000},actors:[{id:'a',characterId}],
    actions:[{id:'skill',actorId:'a',type:'skill',startMs:0}],enemy:{id:'e'}};
  const parent=object(parentId),effectId=`cn-native-counter:${parent.source.assetPath}|${parent.source.localId}`;
  const baseCommands=removeAt==null?[]:[{id:'source-dispel',effectId,operation:'remove',timeMs:removeAt,targetKind:'actor',targetId:'a',
    sourceActorId:'a',sourceActionId:'skill',sourceSequencePath:[removeAt/20,2],sourceStatus:'verified-battle-effect-generated',
    generatedVerified:true,appliedToCalculators:true,stackMode:'replace',
    sourceIdentity:{asset:'native-parent-dispel',localId:'0',sourceSequencePath:[removeAt/20,2],sameFrameVisibility:'strict-source-sequence'}}];
  const state=compileCnNativeLayerState({scenario,baseCommands,binding:{objects:entry.objects,formulas:entry.formulas,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a'],updateClock:clock}},
    bound:{nativeBuffApplications:times.map((timeMs,index)=>({id:`parent-${index}`,actorId:'a',actionId:'skill',timeMs,
      sourceSequencePath:[timeMs/20,1,index],element:parent,randomSample:5000,selfHeroGrade:grade,sourceHeroGrade:grade,
      propertyChildSamples:{'injectElementDataList:0':5000,'notDelElementDataList:0':5000}}))}});
  const query=(id,timeMs,path=[999,9])=>{
    const parameters=Array(26).fill(0);parameters[12]=id;
    return state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
      actorId:'a',timeMs,sourceSequencePath:path,parameters});
  };
  return {state,query};
};
it('refreshes the real Lily parent and keeps its owned permanent ATK property until the refreshed native expiry',()=>{
  const {state,query}=setup(102001,102001137,[0,1000]);
  expect(query(102001119,2000)).toBe(1);expect(query(102001119,6020)).toBe(1);
  expect(query(102001119,7020,[351,1])).toBe(1);expect(query(102001119,7020,[351,5])).toBe(0);
  expect(state.journal.some(event=>event.reason==='superseded-element-expiry')).toBe(true);
  expect(state.unhandled).toEqual([]);
});
it('removes the owned child on a same-frame parent dispel with source ordering',()=>{
  const {query}=setup(102001,102001137,[0],2000);
  expect(query(102001119,2000,[100,1])).toBe(1);
  expect(query(102001119,2000,[100,3])).toBe(0);
});
it('keeps real notDel property children independent of parent removal',()=>{
  const {query,state}=setup(109001,109001270,[0],2000,6);
  expect(query(109001365,1000)).toBe(1);expect(query(109001372,1000)).toBe(1);
  expect(query(109001365,2001)).toBe(0);expect(query(109001372,2001)).toBe(1);
  expect(query(109001372,8020,[401,5])).toBe(0);
  expect(state.unhandled).toEqual([]);
});
