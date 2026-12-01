import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-first-passive-startup-2451868.json';
import {compileCnPassiveStartup} from '../../simulation/mechanics/cnPassiveStartup';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import {createCnPlayerReceiveListenerProfile} from '../../simulation/mechanics/cnActorTimeTriggers';

const setup=entry=>{
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:8000},
    actors:[{id:'a',characterId:entry.characterId,source:{character:entry.hero}}],actions:[],enemy:{id:'e'}};
  const binding={policy:'source-controlled-first-passive-preload-reference',sourceSnapshotId:source.sourceSnapshotId,
    initializedAtMs:0,controllingActorId:'a',aliveReference:true,entries:[{actorId:'a',skillId:entry.skillId,skillLevel:1,
      controlId:entry.controlId,formIndex:0,logicType:entry.logic.skillLogicType,validityConditions:entry.logic.skillValidityCondition.split('|').map(Number)}]};
  return {scenario,binding};
};
it.each(source.entries.filter(entry=>entry.characterId!==112002))('executes $characterId first-passive own effects without creating or borrowing a timeline action',entry=>{
  const {scenario,binding}=setup(entry),startup=compileCnPassiveStartup({scenario,binding,catalog:entry.catalog});
  expect(scenario.actions).toEqual([]);expect(startup.receipts.every(receipt=>receipt.actionId===null)).toBe(true);
  expect(startup.journal).toMatchObject([{skillId:entry.skillId,admitted:true,serverReceiptObserved:false,secondPassive:'uniformly-unwired'}]);
  const own={catalog:entry.catalog,objects:entry.objects,formulas:entry.formulas,receipts:startup.receipts,passiveStartup:binding,
    gradeByActor:{a:0},randomSource:{policy:'seeded-reference',seed:12345},
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a']}};
  const bound=bindCnActionLayerInjections({scenario,binding:own});
  const result=compileCnNativeLayerState({scenario,binding:own,bound});
  expect(result.commands.length+result.buffCommands.length).toBeGreaterThan(0);
  expect([...result.commands,...result.buffCommands].every(command=>command.sourceActionId===null)).toBe(true);
  if(entry.characterId===109001)expect(result.commands[0].modifiers).toMatchObject([{attributeId:21,valueRaw:2000,propertyTags:[307]}]);
});
it('keeps the real Aeniss Player target separate from Hero self injection',()=>{
  const entry=source.entries.find(entry=>entry.characterId===112002),{scenario,binding}=setup(entry);
  const startup=compileCnPassiveStartup({scenario,binding,catalog:entry.catalog});
  expect(startup.receipts.map(receipt=>receipt.ordinal)).toEqual([0]);
  expect(startup.unhandled).toMatchObject([{ordinal:1,targetScope:'native-player-entity',reason:'passive-player-target-binding-unimplemented'}]);
  expect(startup.journal[0].pendingCount).toBe(1);expect(scenario.actions).toEqual([]);
});
it('routes a declared Player startup occurrence into the existing isolated receive-listener namespace',()=>{
 const entry=source.entries.find(entry=>entry.characterId===112002),{scenario,binding}=setup(entry);
 scenario.sourceProject={metadata:{cnBossScenario:{enemyAttacks:false,enemyMoves:false,defaultHit:true}}};
 const player={policy:'single-observed-controlled-player-no-incoming-reference',id:'p',actorId:'a',initialElementState:'declared-empty'},
  startup=compileCnPassiveStartup({scenario,binding,catalog:entry.catalog,sourcePlayer:player});
 expect(startup.receipts.map(r=>r.ordinal)).toEqual([0,1]);expect(startup.unhandled).toEqual([]);
 expect(startup.receipts[1].injectionReceiver).toEqual({kind:'player',id:'p',actorId:'a'});
 // The historical startup fixture intentionally contains only root objects;
 // validate the condition and child against the current complete closure.
 expect(aeniss.sourceSnapshotId).toBe(source.sourceSnapshotId);
 const own={catalog:entry.catalog,objects:aeniss.objects,formulas:aeniss.formulas,receipts:startup.receipts.filter(r=>r.ordinal===1),passiveStartup:binding,
  gradeByActor:{a:0},randomSource:{policy:'seeded-reference',seed:12345},nativeLayerState:{policy:'declared-empty-source-effect-reference',
   sourceSnapshotId:source.sourceSnapshotId,actorIds:['a'],sourcePlayer:player,actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},
   updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId}}};
 const bound=bindCnActionLayerInjections({scenario,binding:own});expect(bound.nativePlayerTriggerApplications).toHaveLength(1);
 const result=compileCnNativeLayerState({scenario,binding:own,bound});
 expect(result.unhandled).toEqual([]);expect(result.journal).toContainEqual(expect.objectContaining({kind:'native-deferred-receive-listener',
  targetEntityId:'p',playerId:'p',eventType:4,receiverPolicy:'source-player-native-entity-reference',conditionEvaluationDeferred:true}));
 expect(result.timedActorListeners).toEqual([]);
 expect(result.commands.filter(c=>c.modifiers?.some(m=>m.attributeId===24))).toEqual([]);
 expect(()=>compileCnPassiveStartup({scenario,binding,catalog:entry.catalog,sourcePlayer:{...player,id:'a'}})).toThrow('不能使用英雄');
});
it('never aliases Hero or HP-change events to the declared deferred Player receive event',()=>{
 const element=aeniss.objects.find(o=>o.data.fields.elementConfigId===112002129),args={element,objects:aeniss.objects,formulas:aeniss.formulas,playerId:'p'};
 expect(createCnPlayerReceiveListenerProfile(args)).toBeNull();
 const profile=createCnPlayerReceiveListenerProfile({...args,noIncomingReference:true});expect(profile).not.toBeNull();
 expect(profile.execute({receiverKind:'actor',eventType:4,playerId:'p'}).passed).toBe(false);
 expect(profile.execute({receiverKind:'player',eventType:13,playerId:'p'}).passed).toBe(false);
 expect(()=>profile.execute({receiverKind:'player',eventType:4,playerId:'p'})).toThrow('真实Player状态');
 const other=structuredClone(element);other.data.fields.timeExeFirstFrame=true;
 expect(createCnPlayerReceiveListenerProfile({...args,element:other,noIncomingReference:true})).toBeNull();
});
it('rejects second-passive substitution, unknown validity and undeclared alive/control state',()=>{
  const entry=source.entries[0],{scenario,binding}=setup(entry);
  for(const patch of [{aliveReference:false},{controllingActorId:'other'}])
    expect(()=>compileCnPassiveStartup({scenario,binding:{...binding,...patch},catalog:entry.catalog})).toThrow('controlling-actor');
  const other=structuredClone(binding);other.entries[0].skillId=Number(entry.hero.skillSystem.split('|')[5]);
  expect(()=>compileCnPassiveStartup({scenario,binding:other,catalog:entry.catalog})).toThrow('second-passive exclusion');
  const unknown=structuredClone(binding);unknown.entries[0].validityConditions=[1,4];
  expect(()=>compileCnPassiveStartup({scenario,binding:unknown,catalog:entry.catalog})).toThrow('validity');
});
