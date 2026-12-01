import {it,expect} from 'vitest';
import fixture from '../../../fixtures/client-intake/cn-spatial-projection-2451868.json';
import {compileCnBulletInjectionRuns,createCnBulletLogicRuntime} from '../../simulation/mechanics/cnBulletConditions';
import {compileCnV2ProgramRuns} from '../../simulation/mechanics/cnActionProgramLifecycle';
const definition=id=>fixture.bullets.find(bullet=>bullet.bulletId===id);
const run=(id,conditions)=>({id:'b',actorId:'a',actionId:'skill',skillId:1,definition:definition(id),contactTargetId:'e',contactEntityTypeMask:1,
  scenarioPolicy:{conditionState:'source-bullet-instance',contactBasis:'assumed-overlap-with-native-repeat-admission'},
  lifetimeClock:{initialSeconds:0},logicClock:{initialSeconds:0,intervalSeconds:.02},
  ticks:Array.from({length:60},(_,index)=>({timeMs:(index+1)*20,battleTimeSeconds:(index+1)*.02,lifetimeSteps:1,
    fixedDeltaSeconds:1/60,sourceSequencePath:[index],contacts:['e'],...(conditions?{conditions:conditions(index)}:{})}))});
it('retains unresolved movement while proving the current Han damage precedes the known same-tick stop',()=>{
  const result=compileCnBulletInjectionRuns([run(101003014)],'e');
  expect(result.events).toHaveLength(1);expect(result.events[0].targetElements).toMatchObject([{elementId:101003037}]);
  const proof=result.unhandled.find(event=>event.reason==='spatial-outcome-pending-combat-output-invariant');
  expect(proof).toMatchObject({branchIndex:3,passed:null,pendingActionTypes:[4],proof:{targetEventCount:1,
    spatialOutcomeResolved:false,trajectoryAccepted:false,knownStopMs:result.events[0].timeMs}});
  expect(result.movementChanges).toEqual([]);expect(result.stops[0].timeMs).toBe(result.events[0].timeMs);
});
it('preserves earlier creator injections while keeping summoned entity behavior explicitly pending',()=>{
  const result=compileCnBulletInjectionRuns([run(101003016)],'e');
  expect(result.ownEvents).toHaveLength(1);expect(result.ownEvents[0].ownElements.map(element=>element.elementId)).toEqual([101003181,101003208]);
  expect(result.spatialProjections).toMatchObject([{branchIndex:1,passed:null,proof:{ownEventCount:1,
    lastOwnEventMs:result.ownEvents[0].timeMs,entityBehaviorAccepted:false}}]);
  const delayed=run(107001154);delayed.definition=structuredClone(delayed.definition);
  delayed.definition.branches[1].actions.push({...structuredClone(definition(101003016).branches[0].actions[1]),delay:100});
  expect(()=>compileCnBulletInjectionRuns([delayed],'e')).toThrow('later combat output is not invariant');
});
it('projects Xifu target output identically for every possible monotonic stop crossing in this observation',()=>{
  const projected=compileCnBulletInjectionRuns([run(107001154)],'e');
  expect(projected.events).toHaveLength(1);
  expect(projected.unhandled).toContainEqual(expect.objectContaining({branchIndex:0,passed:null,
    reason:'spatial-outcome-pending-combat-output-invariant'}));
  for(let crossing=0;crossing<=60;crossing++){
    const bound=compileCnBulletInjectionRuns([run(107001154,index=>({'0:0':index>=crossing}))],'e');
    expect(bound.events).toEqual(projected.events);
  }
});
it('rejects unresolved stops that can truncate later repeated damage',()=>{
  expect(()=>compileCnBulletInjectionRuns([run(101008001)],'e')).toThrow('later combat output is not invariant');
  const delayed=run(107001154);delayed.definition=structuredClone(delayed.definition);
  delayed.definition.branches[1].actions[0].delay=100;
  expect(()=>compileCnBulletInjectionRuns([delayed],'e')).toThrow('later combat output is not invariant');
  const sameTime=run(107001154);sameTime.definition=structuredClone(sameTime.definition);
  sameTime.definition.branches[1].actions[0].maxCount=-1;sameTime.definition.collision.repeatTime=0;
  delete sameTime.lifetimeClock;delete sameTime.logicClock;
  sameTime.ticks=[0,1].map(index=>({timeMs:40,battleTimeSeconds:.04,lifeTimeSeconds:.04+index*.02,logicUpdateAllowed:true,
    deltaSeconds:.02,sourceSequencePath:[index],contacts:['e']}));
  expect(()=>compileCnBulletInjectionRuns([sameTime],'e')).toThrow('later combat output is not invariant');
});
it('does not ignore a movement change without a same-tick stop or before target injection',()=>{
  const later=run(101003014);later.definition=structuredClone(later.definition);
  later.definition.branches[0].actions[0].maxCount=0;
  expect(()=>compileCnBulletInjectionRuns([later],'e')).toThrow('later combat output is not invariant');
  const before=run(101003014);before.definition=structuredClone(before.definition);
  before.definition.branches.unshift(before.definition.branches.pop());
  expect(()=>compileCnBulletInjectionRuns([before],'e')).toThrow('later combat output is not invariant');
});
it('actually emits the current single parallel source while rejecting an unsupported count',()=>{
  const instruction=fixture.emitter,frames=Array.from({length:instruction.endFrame+1},(_,frameIndex)=>({frameIndex,timeMs:frameIndex*20,
    battleTimeSeconds:frameIndex*.02,sourceSequencePath:[frameIndex],fixedDeltaSeconds:1/60,executionAllowed:true}));
  const input={program:{controlId:10100301,formIndex:0,instructions:[instruction]},selectedOrdinals:[instruction.ordinal],actorId:'a',actionId:'A',skillId:10100301,
    scenePolicy:'stationary-single-target-assumed-hit',frames};
  const emitted=compileCnV2ProgramRuns([input]);expect(emitted.spawns).toHaveLength(1);
  expect(emitted.spawns[0]).toMatchObject({bulletId:101003011,shootSlotId:0,requestTimeMs:instruction.startFrame*20});
  const multiple=structuredClone(input);multiple.program.instructions[0].fields.bulletShootDataConfigs[0].fields.bulletCount=2;
  expect(compileCnV2ProgramRuns([multiple]).spawns).toEqual([]);expect(compileCnV2ProgramRuns([multiple]).unhandled.length).toBeGreaterThan(0);
});
it('uses native target-acquisition priority zero and only rejects it if actually executed',()=>{
  const source=definition(19996298),runtime=createCnBulletLogicRuntime(source),actions=[];
  runtime.tick({id:'first',lifeTimeSeconds:.1,deltaSeconds:.02,resolveCondition:condition=>condition.conditionType.rawValue===12,
    onAction:event=>actions.push(event.action.actionType)});
  expect(actions).toEqual([6,4,0]);
  expect(()=>compileCnBulletInjectionRuns([run(19996298)],'e')).toThrow('target acquisition requires bound target state');
  const inactive=run(19996298);inactive.definition=structuredClone(inactive.definition);
  inactive.definition.branches[1].conditions[0].collisionEntityType=8;
  expect(compileCnBulletInjectionRuns([inactive],'e').events.length).toBeGreaterThan(0);
});
