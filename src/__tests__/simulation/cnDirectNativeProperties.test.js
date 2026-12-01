import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-direct-native-properties-2451868.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {resolveCnElementReferenceLifetime} from '../../simulation/mechanics/cnElementReferenceLifetime';

const clock={policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId};
const setup=(entry,times)=>{
  const element=entry.objects.find(object=>object.data.fields.elementConfigId===(entry.characterId===102001?102001107:109001316));
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:12000},actors:[{id:'a',characterId:entry.characterId}],
    actions:[{id:'skill',actorId:'a',type:'skill',startMs:0}],enemy:{id:'e'}};
  const state=compileCnNativeLayerState({scenario,binding:{objects:entry.objects,formulas:entry.formulas,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a'],updateClock:clock}},
    bound:{nativePropertyApplications:times.map((timeMs,index)=>({id:`native-property-${index}`,actorId:'a',actionId:'skill',
      timeMs,sourceSequencePath:[timeMs/20,1,index],element,selfHeroGrade:0,sourceHeroGrade:0,randomSample:5000}))}});
  const query=(timeMs,path=[999,9])=>{
    const parameters=Array(26).fill(0);parameters[12]=element.data.fields.elementConfigId;
    return state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
      actorId:'a',timeMs,sourceSequencePath:path,parameters});
  };
  return {state,query,scenario};
};
it('keeps real Coexist property instances separate and expires them after source actions on the native reference grid',()=>{
  const {state,query}=setup(source.entries[0],[0,1000]);
  expect(query(2000)).toBe(2);expect(query(7000)).toBe(2);
  expect(query(7020,[351,1])).toBe(2);expect(query(7020,[351,5])).toBe(1);
  expect(query(8020,[401,5])).toBe(0);
  const properties=state.commands.filter(command=>command.operation==='apply');
  expect(properties).toHaveLength(2);expect(new Set(properties.map(command=>command.effectId)).size).toBe(2);
  expect(properties[0].modifiers).toMatchObject([{attributeId:113,valueRaw:99}]);
});
it('uses real Cover semantics without stacking permanent overdrive property instances',()=>{
  const {state,query}=setup(source.entries[1],[0,1000]);
  expect(query(2000)).toBe(1);expect(query(11000)).toBe(1);
  expect(state.commands.filter(command=>command.operation==='apply').map(command=>command.modifiers[0])).toMatchObject([
    {attributeId:21,valueRaw:2000,propertyTags:[307]},{attributeId:21,valueRaw:2000,propertyTags:[307]},
  ]);
});
it('keeps the new lifetime calculation explicit and preserves legacy authored-duration calls',()=>{
  const {scenario}=setup(source.entries[0],[]);
  expect(resolveCnElementReferenceLifetime({scenario,timeMs:0,totalMs:7000,clock}).reference.expiresAtMs).toBe(7020);
  expect(resolveCnElementReferenceLifetime({scenario,timeMs:0,totalMs:600,clock}).reference.expiresAtMs).toBe(600);
  expect(resolveCnElementReferenceLifetime({scenario,timeMs:0,totalMs:7000}).durationMs).toBe(7000);
  expect(()=>resolveCnElementReferenceLifetime({scenario,timeMs:0,totalMs:7000,clock:{...clock,sourceSnapshotId:'wrong'}})).toThrow('declared source update clock');
});
