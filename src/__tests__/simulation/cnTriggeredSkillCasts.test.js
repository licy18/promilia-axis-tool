import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101007.json';
import falan from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import {resolveCnAfterDamageSkillCastProfile,compileCnAfterDamageSkillCasts} from '../../simulation/mechanics/cnTriggeredSkillCasts';

const element=source.objects.find(object=>object.data.fields.elementConfigId===101007167);
const actor={id:'hero',characterId:101007,source:{character:source.bundle.hero}};
const action={id:'A1',actorId:actor.id,actor,skillId:10100701,startMs:0,endMs:3000};
const contract={automaticSkillCasts:{policy:'source-after-damage-main-skill-cast-reference',sourceSnapshotId:source.sourceSnapshotId},
  actionLayerBindings:{nativeLayerState:{updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20}}}};
function run(times,extra={},options={}){
  return compileCnAfterDamageSkillCasts({contract,scenario:{sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:5000},actions:[action],...extra},
    listeners:[{id:'listener',actionId:action.id,actorId:actor.id,timeMs:100,sourceSequencePath:[5,2],element,
      profile:resolveCnAfterDamageSkillCastProfile(element)}],
    packets:times.map((timeMs,i)=>({hitKey:`hit${i}`,actorId:actor.id,actionId:action.id,timeMs,sourceSequencePath:[i,2],damage:{mode:'normal'},sourceDamageEventsEnabled:true})),
    ...options});
}
it('requires an actual eligible hit inside the source listener lifetime and consumes its one-shot counter',()=>{
  expect(run([])).toEqual([]);expect(run([80,1000])).toEqual([]);
  expect(run([160,200])).toMatchObject([{timeMs:160,skillId:10100702,currentSlot:1,castAdmitted:true,
    executionStatus:'pending-main-skill-cast',causedByHitKey:'hit0'}]);
});
it('honors the actual interrupt slot list and does not substitute an empty list for missing source',()=>{
  const changed={...action,skillId:10100712};
  expect(run([160],{actions:[changed]})).toMatchObject([{currentSlot:3,castAdmitted:false,executionStatus:'rejected-current-slot'}]);
  const incomplete=structuredClone(element);delete incomplete.data.fields.triggerEffectList[0].fields.canInterruptSkillSlotTypes;
  expect(resolveCnAfterDamageSkillCastProfile(incomplete)).toBeNull();
  for(const key of ['triggerConditionList','zeroEffectList','finishEffectList','triggerEffectList']){
    const missing=structuredClone(element);delete missing.data.fields[key];
    expect(resolveCnAfterDamageSkillCastProfile(missing)).toBeNull();
  }
});

it('admits an automatic cast during the executed exit graph and rejects it once the hero leaves',()=>{
  const teamContract={...contract,nativeSkillBindings:{catalog:{skills:[]}},teamSwitchState:{state:{
    initial:{controlledSlot:1},roster:[{slot:1,actorId:actor.id},{slot:2,actorId:'partner'}],
    requests:[{timeMs:120,accepted:true,sourceActorId:actor.id,after:{controlledSlot:2}}],
  }}};
  const result=leftAtMs=>run([160],{actors:[actor]}, {contract:teamContract,playerSwitchExits:{
    policy:'source-hero-main-owned-leave-skill-reference',exits:[{actorId:actor.id,timeMs:120,leftAtMs}],
  }});
  expect(result(180)).toMatchObject([{castAdmitted:true,executionStatus:'pending-main-skill-cast'}]);
  expect(result(160)).toMatchObject([{castAdmitted:false,executionStatus:'rejected-background-owner'}]);
});

const returnListener=falan.objects.find(object=>object.data.fields.elementConfigId===111001125);
function runReturn(times,readTargetElement,options={}){
  const actor={id:'hero',characterId:111001,source:{character:falan.bundle.hero}};
  return compileCnAfterDamageSkillCasts({contract,scenario:{sourceSnapshot:{id:falan.sourceSnapshotId},time:{durationMs:5000},
    actions:[{...action,actor,skillId:options.skillId??11100101}]},
    listeners:[{id:'return-listener',actionId:'entry',actorId:'hero',timeMs:100,sourceSequencePath:[5,2],element:returnListener,
      profile:resolveCnAfterDamageSkillCastProfile(returnListener)}],readTargetElement,onTargetCondition:options.onTargetCondition,
    packets:times.map((timeMs,i)=>({hitKey:`hit${i}`,actorId:'hero',targetId:'boss',actionId:'A1',timeMs,
      sourceSequencePath:[Math.floor(timeMs/20),2],damage:{mode:'normal'},sourceDamageEventsEnabled:true}))});
}
it('uses the current return listener target marker and decoded interrupt slots without spending its counter on a failed condition',()=>{
  expect(resolveCnAfterDamageSkillCastProfile(returnListener)).toMatchObject({skillId:11100141,durationMs:400,
    targetElementConditionIds:[111001111],interruptSlots:[1,2]});
  const checks=[];
  const result=runReturn([160,200,240],({packet,elementId})=>{expect(elementId).toBe(111001111);return packet.timeMs===160?0:1;},
    {onTargetCondition:check=>checks.push(check)});
  expect(checks.map(check=>check.passed)).toEqual([false,true]);
  expect(result).toMatchObject([{timeMs:200,skillId:11100141,currentSlot:1,castAdmitted:true,causedByHitKey:'hit1'}]);
  expect(result).toHaveLength(1);
});
it('keeps a missing target-state binding unresolved and ignores expired or rejected return listeners',()=>{
  expect(()=>runReturn([160])).toThrow('实际目标元素状态');
  expect(()=>runReturn([160],()=>undefined)).toThrow('目标元素状态未解析');
  expect(runReturn([80,520],()=>{throw new Error('expired listener must not query');})).toEqual([]);
  expect(runReturn([160],()=>0)).toEqual([]);
  expect(runReturn([160,200],()=>1,{skillId:11100112})).toMatchObject([{castAdmitted:false,currentSlot:3,executionStatus:'rejected-current-slot'}]);
  const missing=structuredClone(returnListener);delete missing.data.fields.triggerEffectList[0].fields.canInterruptSkillSlotTypes;
  expect(resolveCnAfterDamageSkillCastProfile(missing)).toBeNull();
});
