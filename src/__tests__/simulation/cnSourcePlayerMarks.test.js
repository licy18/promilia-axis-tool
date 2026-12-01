import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {resolveCnCommonStackSource} from '../../domain/cnCommonMarks';
const mark=source.objects.find(o=>o.key==='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_350.asset|0');
function run({player=true,id='player-ref',element=mark}={}){
 const snapshot=source.roster.sourceSnapshotId;
 const scenario={sourceSnapshot:{id:snapshot},time:{durationMs:1000,fps:60},actors:[{id:'a',characterId:108002}],enemy:{id:'boss'},
  actions:[{id:'Q',actorId:'a',skillId:10800213,type:'skill',startMs:0}]};
 return compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,simpleCommonAcquisition:true,
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a'],
   ...(player?{sourcePlayer:{policy:'single-observed-controlled-player-no-incoming-reference',id:'player-ref',actorId:'a',initialElementState:'declared-empty'}}:{}),
   updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},bound:{nativeStackApplications:[
    {id:'Q-player-ice',element,actorId:'a',actionId:'Q',nativeSkillId:10800213,timeMs:200,sourceSequencePath:[10,0],
     playerId:id,receiverPolicy:'source-player-common-stack-reference',randomSample:5000}]}});
}
it('uses the exact canonical ice source and emits one shared gain with its original actor and action',()=>{
 const state=run();expect(state.unhandled).toEqual([]);expect(state.commonMarkGains).toEqual([
  expect.objectContaining({element:'ice',amount:1,actorId:'a',actionId:'Q',timeMs:200,playerId:'player-ref',receiverPolicy:'source-player-common-stack-reference'})]);
 expect(state.commonMarkGains[0].sourceIdentity).toBe(mark.source);
});
it('refuses a missing or mismatched player instead of adding an actor-local duplicate',()=>{
 expect(()=>run({player:false})).toThrow('SourcePlayer共享状态');expect(()=>run({id:'other-player'})).toThrow('SourcePlayer共同印记');
});
it('does not mistake a different 350 definition for the receipt source',()=>{
 const other=source.objects.find(o=>o.data.fields.elementConfigId===350&&o!==mark);expect(other).toBeDefined();
 expect(resolveCnCommonStackSource(other)).toBeNull();expect(()=>run({element:other})).toThrow('来源共鸣子元素未解析');
});
