import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-trigger-admission-2451868.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const root=source.objects.find(object=>object.key===source.rootKey);
const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:3000},actors:[{id:'a',characterId:101014}],
  actions:[],enemy:{id:'e'}};
const run=(grade,sample=5000)=>compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a']}},
  bound:{nativeTriggerApplications:[{id:'source-trigger',actorId:'a',actionId:null,timeMs:0,sourceSequencePath:[0,0],
    element:root,sourceKey:root.key,randomSample:sample,selfHeroGrade:grade,sourceHeroGrade:grade}]}});
const injectedRef=root.data.fields.triggerEffectList[0].fields.targetElementUID;
const injected=source.objects.find(object=>object.key===`${injectedRef.assetPath}|${injectedRef.localId}`);
const query=(state,elementId=source.queryId)=>{const parameters=Array(26).fill(0);parameters[12]=elementId;
  return state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,
    actorId:'a',timeMs:100,sourceSequencePath:[1,1]});};
it('does not invent a six-grade listener before its source admission succeeds',()=>{
  const zero=run(0);expect(zero.unhandled).toEqual([]);expect(query(zero)).toBe(0);
  expect(zero.journal[0]).toMatchObject({kind:'native-trigger-admission',applied:false,admission:{probability:0,admitted:false}});
});
it('keeps admitted but unimplemented handlers unknown, including the native zero boundary',()=>{
  for(const state of [run(6),run(0,0)]){
    expect(state.unhandled).toHaveLength(1);
    expect(()=>query(state,injected.data.fields.elementConfigId)).toThrow('unimplemented Buff effects');
    // This separate Buff appears only in unused sustainElement metadata, not
    // in the actual injected-property dependency graph.
    expect(query(state)).toBe(0);
  }
});
