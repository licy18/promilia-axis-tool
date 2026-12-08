import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-shared-bullet-conditions-2451868.json';
import {evaluateCnBulletBranch,compileCnBulletInjectionRuns,createCnBulletMovementClock,createCnBulletContactAdmission} from '../../simulation/mechanics/cnBulletConditions';
import {compileCnBulletBirthInputs} from '../../simulation/compiler/compileCnBulletBirthInputs';
import {bindCnBulletBirths} from '../../simulation/mechanics/cnBulletConditions';

it('uses the proved independent Hero bullet owner while keeping unbound and mismatched owners unknown',()=>{
  const bullet=source.movementTimer,scenario={time:{durationMs:200,fps:60},actors:[{id:'a',characterId:107002}],enemy:{id:'e'}},
    spawn={id:'spawn',actorId:'a',actionId:'Q',skillId:10700213,bulletId:bullet.bulletId,requestTimeMs:0,sourceSequencePath:[0,0],independentInstanceId:'independent'},
    binding={catalog:{kind:'cn-hero-bullet-source',build:'2160028',ownerKey:'hero:107002',bullets:[bullet]},
      births:[{requestId:'spawn',instanceId:'bullet',timeMs:0,sourceSequencePath:[0,1],ticks:[]}]},
    owner={policy:'native-independent-bullet-owner-reference',instanceId:'independent',ownerActorId:'a'},
    read=patch=>bindCnBulletBirths({scenario,spawns:[{...spawn,...patch}],binding}).runs[0].ownReceiverPolicy;
  expect(read({})).toBeNull();expect(read({independentBulletOwner:owner})).toBe('main-hero-owner');
  expect(read({independentBulletOwner:{...owner,instanceId:'other'}})).toBeNull();
  expect(read({independentBulletOwner:{...owner,ownerActorId:'other'}})).toBeNull();
  expect(read({independentBulletOwner:owner,parentBulletInstanceId:'parent'})).toBeNull();
  expect(read({independentBulletOwner:owner,parentBulletInstanceId:'parent',ownReceiverPolicy:'main-hero-owner'})).toBe('main-hero-owner');
});

it('determines the real removal OR from assumed contact while keeping distance unknown',()=>{
  const branch=source.defaultHitRemoval.branches[0],resolveCondition=condition=>condition.conditionType.rawValue===12?true:undefined;
  const result=evaluateCnBulletBranch({build:'2160028',branch,lifeTimeSeconds:0,resolveCondition,allowUnboundSpatialConditions:true});
  expect(result.passed).toBe(true);expect(result.trace[0]).toMatchObject({type:2,passed:null});
  expect(()=>evaluateCnBulletBranch({build:'2160028',branch,lifeTimeSeconds:0,resolveCondition})).toThrow('explicit boolean');
  expect(()=>evaluateCnBulletBranch({build:'2160028',branch,lifeTimeSeconds:0,allowUnboundSpatialConditions:true,
    resolveCondition:condition=>condition.conditionType.rawValue===12?false:undefined})).toThrow('outcome requires bound spatial');
});
it('updates real per-element target counts after cached conditions, without counting own injections',()=>{
  const run={id:'lan',actorId:'a',actionId:'E',skillId:10101412,definition:source.countGate,
    scenarioPolicy:{conditionState:'source-bullet-instance'},contactTargetId:'e',contactEntityTypeMask:1,
    ticks:[0,500].map((timeMs,index)=>({timeMs,lifeTimeSeconds:timeMs/1000,battleTimeSeconds:timeMs/1000,
      deltaSeconds:.5,logicUpdateAllowed:true,sourceSequencePath:[index],contacts:['e'],conditions:{'2:2':true}}))};
  const result=compileCnBulletInjectionRuns([run],'e');
  expect(result.conditionSamples.filter(s=>s.type===8).map(s=>s.value)).toEqual([0,1]);
  expect(result.events.map(e=>e.targetElements.map(t=>t.elementId))).toEqual([[101014078,101014085,101014031],[101014032]]);
  const manual=structuredClone(run);manual.ticks[0].conditions['2:1']=true;
  expect(()=>compileCnBulletInjectionRuns([manual],'e')).toThrow('without manual override');
});
it('uses the current movement clock and resets it on the real movement-change action',()=>{
  const definition={...source.movementTimer,branches:source.movementTimer.branches.filter(b=>b.index===2)};
  const run={id:'misa',actorId:'a',actionId:'E',definition,scenarioPolicy:{conditionState:'source-bullet-instance'},
    motion:{clockOnly:true,phaseOrder:'before-logic',initialMoveLifeTimeSeconds:0},
    lifetimeClock:{initialSeconds:0},logicClock:{initialSeconds:0,intervalSeconds:.02},
    ticks:Array.from({length:10},(_,index)=>({timeMs:(index+1)*20,battleTimeSeconds:(index+1)*.02,
      sourceSequencePath:[index],fixedDeltaSeconds:1/60,lifetimeSteps:1,motionUpdateAllowed:true,motionDeltaSeconds:1/60}))};
  const result=compileCnBulletInjectionRuns([run],'e');
  expect(result.movementChanges).toMatchObject([{timeMs:120,currentMoveLifeTimeSeconds:0}]);
  const after=result.conditionSamples.find(s=>s.timeMs===160);
  expect(after.value).toBeCloseTo(1000/30,4);
});
it('carries the declared position-free clock through automatic birth without claiming a world pose',()=>{
  const bullet=source.movementTimer;
  const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',time:{durationMs:200,fps:60},actors:[{id:'a',characterId:107002}],enemy:{id:'e'}};
  const spawn={id:'spawn',actorId:'a',actionId:'E',skillId:10700212,bulletId:bullet.bulletId,requestTimeMs:0,sourceSequencePath:[0],
    shooter:{shotLayoutType:{rawValue:2},bulletCount:1,linkBulletId:0,bullets:[{fields:{bulletId:bullet.bulletId,delayTime:0}}]}};
  const binding={policy:'preloaded-stationary-reference',stepMs:20,catalog:{kind:'cn-hero-bullet-source',build:'2160028',ownerKey:'hero:107002',bullets:[bullet]},
    templates:[{bulletId:bullet.bulletId,contactPolicy:'stationary-assumed-contact-reference',entityTypeMask:1,conditions:{},
      conditionState:'source-bullet-instance',motion:{clockOnly:true,phaseOrder:'before-logic',initialMoveLifeTimeSeconds:0},logicIntervalSeconds:.02,recoveryIdsBySource:{}}]};
  const births=compileCnBulletBirthInputs({scenario,spawns:[spawn],binding});
  const result=bindCnBulletBirths({scenario,spawns:[spawn],binding:births});
  expect(result.runs[0].motion).toMatchObject({clockOnly:true});expect(result.runs[0].motion.initialPosition).toBeUndefined();
  expect(result.runs[0].scenarioPolicy).toMatchObject({poseBasis:'unbound-condition-reference',conditionState:'source-bullet-instance'});
});
it('advances the real parabola bullet timer and admits the extra hit at the native repeat boundary',()=>{
  const run={id:'lan-clock',actorId:'a',actionId:'A',skillId:10101402,definition:source.countGate,
    scenarioPolicy:{conditionState:'source-bullet-instance'},contactTargetId:'e',contactEntityTypeMask:1,
    motion:{clockOnly:true,phaseOrder:'before-logic',initialMoveLifeTimeSeconds:0},
    lifetimeClock:{initialSeconds:0},logicClock:{initialSeconds:0,intervalSeconds:.02},
    ticks:Array.from({length:20},(_,index)=>({timeMs:(index+1)*20,battleTimeSeconds:(index+1)*.02,
      sourceSequencePath:[index],fixedDeltaSeconds:1/60,lifetimeSteps:1,motionUpdateAllowed:true,motionDeltaSeconds:1/60,contacts:['e']}))};
  const result=compileCnBulletInjectionRuns([run],'e');
  expect(result.events.find(event=>event.targetElements.some(element=>element.elementId===101014032)).timeMs).toBe(200);
  expect(result.movementSamples.every(sample=>sample.position===null&&sample.trajectoryPending)).toBe(true);
  expect(()=>createCnBulletMovementClock({parameters:source.countGate.initialMovement})).toThrow('line/track');
  expect(()=>createCnBulletMovementClock({parameters:source.countGate.initialMovement,clockOnly:true,initialPosition:{x:0,y:0,z:0}})).toThrow('cannot claim a trajectory');
});
it('respects the real initial collider-off state before enabling contact on the next logic update',()=>{
  const run={id:'aeniss',actorId:'a',actionId:'A',skillId:11200201,definition:source.colliderToggle,
    scenarioPolicy:{conditionState:'source-bullet-instance'},contactTargetId:'e',contactEntityTypeMask:1,
    lifetimeClock:{initialSeconds:0},logicClock:{initialSeconds:0,intervalSeconds:.02},
    ticks:Array.from({length:8},(_,index)=>({timeMs:(index+1)*20,battleTimeSeconds:(index+1)*.02,
      sourceSequencePath:[index],fixedDeltaSeconds:1/60,lifetimeSteps:1,contacts:['e']}))};
  const result=compileCnBulletInjectionRuns([run],'e');
  expect(result.colliderChanges).toMatchObject([{timeMs:40,enabled:true,geometryReplaced:false}]);
  expect(result.events.map(event=>event.timeMs)).toEqual([80]);
  expect(result.contacts[0].admitted).toEqual([]);
});
it('clears the native repeat-admission records on collider disable',()=>{
  const contact=createCnBulletContactAdmission({repeatTime:2000,repeatCount:1});
  expect(contact({lifeTimeSeconds:0,contacts:['e']}).admitted).toEqual(['e']);
  expect(contact({lifeTimeSeconds:.01,contacts:['e']}).admitted).toEqual([]);
  contact.clear();expect(contact({lifeTimeSeconds:.02,contacts:['e']}).admitted).toEqual(['e']);
});
