import {it,expect} from 'vitest';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {compileCnBulletInjectionRuns} from '../../simulation/mechanics/cnBulletConditions';
import {createCnTargetElementState} from '../../simulation/mechanics/cnTargetElementState';
it('keeps the triggering collision targets on a delayed Own actuator after contact has ended',()=>{
  const definition=structuredClone(xiaoyu.bulletGraph.bullets.find(bullet=>bullet.bulletId===101010212));definition.build='2160028';
  const branch=definition.branches.find(branch=>branch.index===1);branch.actions=branch.actions.filter(action=>action.actionType===1);
  branch.actions[0].delay=20;definition.branches=[branch];
  const result=compileCnBulletInjectionRuns([{id:'entry-child',actorId:'xiaoyu',actionId:'entry',skillId:10101021,
    definition,ownReceiverPolicy:'main-hero-owner',contactTargetId:'boss',contactEntityTypeMask:1,
    scenarioPolicy:{conditionState:'source-bullet-instance',contactBasis:'assumed-overlap-with-native-repeat-admission'},
    ticks:[100,120].map((timeMs,index)=>({timeMs,battleTimeSeconds:timeMs/1000,lifeTimeSeconds:timeMs/1000,deltaSeconds:.02,
      sourceSequencePath:[index+5],logicUpdateAllowed:true,contacts:index===0?['boss']:[]}))}],'boss');
  expect(result.ownEvents).toHaveLength(1);expect(result.ownEvents[0]).toMatchObject({timeMs:120,
    ownReceiverPolicy:'main-hero-owner',consumePackCanConsume:true,consumePackTargetAdmitted:true});
});
it('parses the actual displacement without a probability formula and keeps fixed position an explicit scene policy',()=>{
  const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:xiaoyu.sourceSnapshotId},
    time:{durationMs:1000,fps:60},actors:[{id:'xiaoyu',characterId:101010}],enemy:{id:'boss'},
    actions:[{id:'E',type:'skill',actorId:'xiaoyu',skillId:10101012,startMs:0,endMs:1000}]};
  const binding={policy:'declared-empty-target-element-reference',sourceSnapshotId:xiaoyu.sourceSnapshotId,targetId:'boss',
    abnormalResistance:0,randomSource:{policy:'seeded-reference',seed:142},
    updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:xiaoyu.sourceSnapshotId,stepMs:20}};
  const event={id:'pull',actorId:'xiaoyu',actionId:'E',timeMs:0,sourceSequencePath:[0,2]};
  const element=xiaoyu.objects.find(object=>object.data.fields.elementConfigId===101010133);
  const unbound=createCnTargetElementState({scenario,binding,objects:xiaoyu.objects,formulas:xiaoyu.formulas});
  unbound.inject(event,element);expect(unbound.pending[0].reason).toBe('target-displacement-reference-required');
  const state=createCnTargetElementState({scenario,binding:{...binding,displacementReference:{policy:'fixed-target-position-reference',
    targetId:'boss',position:{x:0,y:0,z:2},positionApplied:false,geometryObserved:false}},objects:xiaoyu.objects,formulas:xiaoyu.formulas});
  state.inject(event,element);state.finish();expect(state.pending).toEqual([]);
  expect(state.journal[0]).toMatchObject({kind:'target-displacement-fixed-reference',elementId:101010133,sourceDurationMs:150,
    speed:-8,positionApplied:false,geometryObserved:false});
  expect(state.commands.every(command=>command.modifiers.length===0&&command.targetKind==='enemy')).toBe(true);
});
