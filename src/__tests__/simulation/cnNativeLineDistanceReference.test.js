import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import {createCnBulletReferenceBinding} from '../../simulation/mechanics/cnBulletReferenceBinding';
import {createCnBulletMovementClock,compileCnBulletInjectionRuns} from '../../simulation/mechanics/cnBulletConditions';

const definition=source.bulletGraph.bullets.find(b=>b.bulletId===107001031);
const binding=bullet=>createCnBulletReferenceBinding({bulletGraph:{...source.bulletGraph,bullets:[bullet]},targetObjects:source.objects});
function run(){
  return {id:'sif-A3-line',actorId:'actor-107001',actionId:'A3',skillId:10700103,definition:{...definition,build:source.bulletGraph.build},
    contactTargetId:'boss',contactEntityTypeMask:1,scenarioPolicy:{conditionState:'source-bullet-instance',contactBasis:'assumed-overlap-with-native-repeat-admission'},
    motion:binding(definition).templates[0].motion,lifetimeClock:{initialSeconds:0},logicClock:{initialSeconds:0,intervalSeconds:.02},
    ticks:Array.from({length:200},(_,i)=>({timeMs:(i+1)*20,battleTimeSeconds:(i+1)*.02,sourceSequencePath:[i],
      fixedDeltaSeconds:1/60,lifetimeSteps:1,contacts:['boss'],motionUpdateAllowed:true,motionDeltaSeconds:1/60}))};
}
it('accumulates the real Sif line controller distance without claiming a world trajectory',()=>{
  expect(definition.initialMovement).toMatchObject({bulletMoveType:{rawValue:0},speedType:{rawValue:0},speed:45,baseShooter:false});
  const clock=createCnBulletMovementClock({parameters:definition.initialMovement,clockOnly:true,lineDistanceReference:true});
  for(let i=0;i<66;i++)clock.advance(1/60);
  expect(clock.snapshot()).toMatchObject({position:null,trajectoryPending:true,distanceReferencePolicy:'source-free-space-line-distance-reference'});
  expect(clock.snapshot().curMoveDistance).toBeCloseTo(49.5,4);
  expect(clock.advance(1/60).curMoveDistance).toBeCloseTo(50.25,4);
  expect(clock.advance(0).curMoveDistance).toBeCloseTo(50.25,4);
});
it('resolves the native 50-metre condition at the actual fixed-step boundary while preserving source damage',()=>{
  const result=compileCnBulletInjectionRuns([run()],'boss'),samples=result.conditionSamples.filter(s=>s.type===2);
  writeFileSync('work/cn-team-switch/sif-line-distance-clock-proof.json',JSON.stringify({bulletId:107001031,
    firstPassed:samples.find(s=>s.passed),samples,events:result.events.map(e=>({timeMs:e.timeMs,elements:e.targetElements.map(t=>t.elementId)})),
    movementSamples:result.movementSamples},null,2)+'\n');
  // Distance reaches 50m on fixed step 67 (1340ms). The native 20ms
  // logic interval next runs on step 68, so it observes the crossing at 1360.
  expect(samples.find(s=>s.passed)).toMatchObject({timeMs:1360,policy:'source-free-space-line-distance-reference',trajectoryAccepted:false});
  expect(samples.filter(s=>s.timeMs<1360).every(s=>!s.passed)).toBe(true);
  expect(result.events.length).toBeGreaterThan(0);
  expect(result.spatialProjections).toEqual([]);
  expect(result.movementSamples.every(s=>s.position===null&&s.trajectoryPending)).toBe(true);
});
it('keeps strict rejection when the distance reference is missing or a predicate is manually overridden',()=>{
  const unbound=run();delete unbound.motion;
  expect(()=>compileCnBulletInjectionRuns([unbound],'boss')).toThrow('later combat output is not invariant');
  const overridden=run();overridden.ticks[1].conditions={'0:0':true};
  expect(()=>compileCnBulletInjectionRuns([overridden],'boss')).toThrow('source threshold');
});
it('does not treat a tracking controller or a source controller change as a free line',()=>{
  const track=structuredClone(definition);track.initialMovement.bulletMoveType.rawValue=2;
  expect(binding(track).templates[0].motion).toBeUndefined();
  expect(()=>createCnBulletMovementClock({parameters:track.initialMovement,clockOnly:true,lineDistanceReference:true})).toThrow('free-space source line');
  const changing=structuredClone(definition);changing.branches[0].actions.push({actionType:4,maxCount:1});
  expect(binding(changing).templates[0].motion).toBeUndefined();
});
