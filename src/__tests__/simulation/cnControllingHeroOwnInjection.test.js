import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCnV2ProgramRunner} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {compileCnSkillIndexState} from '../../simulation/mechanics/cnSkillIndexState';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
const program=source.programs.programs.find(p=>p.controlId===10700213&&p.formIndex===0);
const element=source.objects.find(o=>o.data.fields.elementConfigId===107002276);
const control={actionPolicy:'source-team-controlled-actions-reference',worldUpdatePhase:'after-main-before-independent-reference',
  initial:{controlledSlot:0},roster:[{slot:0,actorId:'a',entityId:1,characterId:107002},{slot:1,actorId:'b',entityId:2,characterId:107001}],
  requests:[{id:'swap',accepted:true,timeMs:2040,sourceActorId:'a',after:{controlledSlot:1}}]};
const frame=phase=>({frameIndex:102,timeMs:2040,battleTimeSeconds:2.04,sourceSequencePath:[102,phase,0],executionAllowed:true,fixedDeltaSeconds:1/60});
const runner=(declared=true)=>createCnV2ProgramRunner({program,selectedOrdinals:[36],actorId:'a',actionId:'Q',skillId:10700213,
  scenePolicy:'stationary-single-target-assumed-hit',...(declared?{
    sourcePlayerReceiver:{policy:'source-team-controlled-player-no-incoming-reference',id:'player',actorIds:['a','b']},
    freezeEntityReference:{policy:'source-direct-behavior-owner-control-reference',heroActorIds:['a','b'],playerControlState:control}}:{})});
const injectAt=(phase,declared=true)=>{
  const instance=runner(declared);let output;
  for(let index=0;index<=102;index++)output=instance.advanceFrame({...frame(phase),frameIndex:index,timeMs:index*20,
    battleTimeSeconds:index*.02,sourceSequencePath:[index,phase,0]});
  return output;
};
it('reads the declared current Hero on each side of a same-time source switch while preserving the caster',()=>{
  expect(injectAt(1).receipts).toMatchObject([{actorId:'a',actionId:'Q',ordinal:36,
    injectionReceiver:{kind:'controlling-hero',actorId:'a',timeMs:2040}}]);
  expect(injectAt(3).receipts).toMatchObject([{actorId:'a',actionId:'Q',ordinal:36,
    injectionReceiver:{kind:'controlling-hero',actorId:'b',timeMs:2040}}]);
  expect(injectAt(1,false).receipts).toEqual([]);
});
const scenario={actors:[{id:'a',characterId:107002},{id:'b',characterId:107001}],actions:[{id:'Q',actorId:'a',startMs:0}],time:{durationMs:3000}};
const apply={id:'switch-index',build:'2160028',actorId:'a',targetEntityId:'b',sourceEntityId:'a',actionId:'Q',timeMs:100,
  sourceSequencePath:[5,2,0],operation:'apply',admitted:true,skillAvailable:true,element,receiverPolicy:'source-direct-own-controlling-hero-reference'};
it('does not create a target skill when the receiving Hero does not own it',()=>{
  const r=compileCnSkillIndexState({scenario,events:[{...apply,skillAvailable:false}]});
  expect(r.changes).toEqual([]);expect(r.journal).toContainEqual(expect.objectContaining({applied:false,actorId:'b',sourceActorId:'a',reason:'source-owned-skill-unavailable'}));
});
it('stores and restores a declared receiver index without moving the caster index',()=>{
  const r=compileCnSkillIndexState({scenario,events:[apply,{...apply,id:'remove',operation:'remove-source',timeMs:200,sourceSequencePath:[10,2,0]}]});
  expect(r.changes.map(c=>[c.actorId,c.sourceActorId,c.index])).toEqual([['b','a',1],['b','a',0]]);
  expect(r.resolve({actorId:'a',skillId:10700210,timeMs:150,sourceSequencePath:[9]})).toBe(0);
  expect(r.resolve({actorId:'b',skillId:10700210,timeMs:150,sourceSequencePath:[9]})).toBe(1);
  expect(r.resolve({actorId:'b',skillId:10700210,timeMs:250,sourceSequencePath:[9]})).toBe(0);
});
it('binds actual Misa index admission to the source grade and availability to the receiving Hero',()=>{
  for(const [sourceGrade,targetGrade]of [[2,0],[0,6]]){
    const bound=bindCnActionLayerInjections({scenario,binding:{catalog:source.programs,objects:source.objects,formulas:source.formulas,
      receipts:injectAt(3).receipts,gradeByActor:{a:sourceGrade,b:targetGrade},skillAvailabilityByActor:{a:{10700210:true},b:{10700110:true}},
      nativeLayerState:{sourcePlayer:{id:'player'}},randomSource:{policy:'seeded-reference',seed:12345}}});
    expect(bound.skillIndexEvents).toMatchObject([{actorId:'a',targetEntityId:'b',sourceEntityId:'a',skillAvailable:false,admitted:sourceGrade>=2}]);
    expect(bound.unhandled).toEqual([]);
    expect(compileCnSkillIndexState({scenario,events:bound.skillIndexEvents}).changes).toEqual([]);
  }
});
const nativeScenario={...scenario,sourceSnapshot:{id:source.sourceSnapshotId}};
const timers={policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId};
it('resets a receiver index on its element update after the actual source field exit',()=>{
  const r=compileCnSkillIndexState({scenario:nativeScenario,events:[apply],timers,
    playerSwitchExits:{exits:[{requestId:'leave-a',actorId:'a',timeMs:300,leftAtMs:400,entityLeft:true}],journal:[]}});
  const at=path=>r.resolve({actorId:'b',skillId:10700210,timeMs:400,sourceSequencePath:path});
  expect(at([20,2,0])).toBe(1);expect(at([20,4,1,0])).toBe(1);expect(at([20,4,1,2])).toBe(0);
  expect(r.changes.at(-1)).toMatchObject({actorId:'b',sourceActorId:'a',index:0,timeMs:400,
    fieldExitReference:{requestId:'leave-a',sourceActorId:'a',leftAtMs:400,phase:'receiver-element-update'}});
});
it('retains source-exit elements while the source stays and when only the receiver leaves',()=>{
  for(const exits of [[{requestId:'stay-a',actorId:'a',timeMs:300,entityLeft:false}],
    [{requestId:'leave-b',actorId:'b',timeMs:300,leftAtMs:400,entityLeft:true}]]){
    const switched={...nativeScenario,actions:[...scenario.actions,{id:'switch',type:'switch',actorId:'a',targetActorId:'b',startMs:300,sourceSequencePath:[15,3,0]}]};
    const r=compileCnSkillIndexState({scenario:switched,events:[apply],timers,playerSwitchExits:{exits,journal:[]}});
    expect(r.resolve({actorId:'b',skillId:10700210,timeMs:500,sourceSequencePath:[25,4]})).toBe(1);
  }
});
