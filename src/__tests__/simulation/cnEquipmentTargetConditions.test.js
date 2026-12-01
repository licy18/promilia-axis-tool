import {it,expect,vi} from 'vitest';
import catalog from '../../data/cnPlanningLoadoutEffects.json';
import {createCnEquipmentEventRuntime} from '../../simulation/mechanics/cnEquipmentEvents';
import canEat from '../../../fixtures/client-intake/cn-can-eat-soul-2451868.json';
const profile=catalog.gradeSkills.find(p=>p.skillEntryId===1901060&&p.level===1);
const scenario={time:{durationMs:1000},actors:[{id:'hero'}],enemy:{id:'boss'},actions:[{id:'A',type:'skill',actorId:'hero',startMs:0}]};
const packet={hitKey:'real-hit',actionId:'A',actorId:'hero',targetId:'boss',timeMs:100,sourceSequencePath:[5],damage:{mode:'normal'}};
const event={id:'native-event',eventType:1,ownerActorId:'hero',sourceActionId:'A',hitKey:packet.hitKey,timeMs:100,battleTimeSeconds:0.1,
  sourceSequencePath:[5,0],targetId:'boss',targetKind:'enemy',calculationPhase:'before-output'};
event.elementSourceActorId='hero';
const runtime=reader=>createCnEquipmentEventRuntime({scenario,catalog,packets:new Map([[packet.hitKey,packet]]),
  activationsByActor:new Map([['hero',[{skillId:profile.skillId,skillEntryId:profile.skillEntryId,level:profile.level,subSkillId:profile.subSkillId}]]]),readTargetElementCountAt:reader});
it.each([0,1])('uses the live native target count %i instead of a caller-supplied list',count=>{
  const reader=vi.fn(()=>count),result=runtime(reader).dispatch({...event,targetElementIds:count?[]:[40]});
  expect(reader).toHaveBeenCalledExactlyOnceWith({elementId:40,targetId:'boss',timeMs:100,sourceSequencePath:[5,0]});
  expect(result.journal.find(row=>row.targetElementChecks)).toMatchObject({passed:count===1,
    targetElementChecks:[{elementId:40,targetId:'boss',count,passed:count===1}]});
  expect(result.commands).toHaveLength(count);
});
it('preserves explicit source-event fixtures when no automatic native reader is bound',()=>{
  expect(runtime().dispatch({...event,targetElementIds:[40]}).commands).toHaveLength(1);
});
it('keeps unknown native target state as an error rather than interpreting it as absence',()=>{
  expect(()=>runtime(()=>{throw new Error('native target effect unimplemented');}).dispatch(event)).toThrow('native target effect unimplemented');
  expect(()=>runtime(()=>undefined).dispatch(event)).toThrow('count is unresolved');
});
it('keeps both current after-damage target rules distinct when their source states coexist',()=>{
  const profile=canEat.profiles.find(p=>p.level===1),effects={...catalog,sets:[],gradeSkills:[profile]},
    reader=vi.fn(()=>1),runtime=createCnEquipmentEventRuntime({scenario,catalog:effects,packets:new Map([[packet.hitKey,packet]]),
      activationsByActor:new Map([['hero',[{skillId:profile.skillId,skillEntryId:profile.skillEntryId,level:profile.level,subSkillId:profile.subSkillId}]]]),
      readTargetElementCountAt:reader}),result=runtime.dispatch({...event,eventType:2,calculationPhase:undefined,sourceSequencePath:[5,2],skillTags:[2]});
  expect(result.journal.filter(e=>e.passed)).toHaveLength(2);expect(reader.mock.calls.map(([q])=>q.elementId)).toEqual([899,599]);
  expect(result.journal.map(e=>e.targetElementChecks[0].name)).toEqual(['水属性overdrive','木属性overdrive']);
  expect(result.commands).toHaveLength(2);expect(new Set(result.commands.map(c=>c.id)).size).toBe(2);
  expect(new Set(result.commands.map(c=>c.effectId)).size).toBe(1);
  for(const c of result.commands){expect(c).toMatchObject({stackMode:'replace',maxStacks:1,clearType:74,
    modifiers:[{attributeId:222,valueRaw:850,propertyTags:[]}]});
    expect(c.sourceIdentity).toMatchObject({nativeAfterDamagePropertyEventId:event.id,causedByHitKey:packet.hitKey});}
});
it('does not replace the actual heavy condition with a satisfied target-state check',()=>{
  const profile=canEat.profiles.find(p=>p.level===1),effects={...catalog,sets:[],gradeSkills:[profile]},
    runtime=createCnEquipmentEventRuntime({scenario,catalog:effects,packets:new Map([[packet.hitKey,packet]]),
      activationsByActor:new Map([['hero',[{skillId:profile.skillId,skillEntryId:profile.skillEntryId,level:profile.level,subSkillId:profile.subSkillId}]]]),
      readTargetElementCountAt:()=>1}),result=runtime.dispatch({...event,eventType:2,calculationPhase:undefined,sourceSequencePath:[5,2],skillTags:[3]});
  expect(result.commands).toEqual([]);expect(result.journal).toHaveLength(2);
  expect(result.journal.every(e=>!e.passed&&e.targetElementChecks[0].passed)).toBe(true);
});
