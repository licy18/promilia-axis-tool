import {describe,it,expect,vi} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-a3-branches-2160028.json';
import a4Parent from '../../../fixtures/client-intake/cn-xiaoyu-a4-parent-bullet-2160028.json';
import a4Child from '../../../fixtures/client-intake/cn-xiaoyu-a4-child-bullet-2160028.json';
import {compileCnBulletDescendants} from '../../simulation/compiler/compileCnBulletBirthInputs';
import specialHeavy from '../../../fixtures/client-intake/cn-xiaoyu-special-heavy-bullet-2160028.json';
import specialHeavyParent from '../../../fixtures/client-intake/cn-xiaoyu-special-heavy-parent-2160028.json';
import {evaluateCnBulletBranch,createCnBulletActionScheduler,createCnBulletLogicRuntime,createCnBulletContactAdmission,compileCnBulletInjectionRuns,createCnBulletMovementClock,advanceCnBulletLinePosition,createCnBulletFixedClockSession,createCnBulletInjectionSession} from '../../simulation/mechanics/cnBulletConditions';
import {acceptsCnBulletElementRecipient} from '../../simulation/mechanics/cnBulletReferenceBinding';

it('selects each mixed-camp projectile element by the actual receiver mask',()=>{
  const accepted=(mask,kind)=>acceptsCnBulletElementRecipient({data:{fields:{affectedEntityTypeData:mask}}},kind);
  expect(['hero','pet','enemy'].filter(kind=>accepted('2048',kind))).toEqual(['pet']);
  expect(['hero','pet','enemy'].filter(kind=>accepted(278532,kind))).toEqual(['enemy']);
  expect(['hero','pet','enemy'].every(kind=>accepted(0,kind)&&accepted('-1',kind))).toBe(true);
  expect(()=>accepted(null,'pet')).toThrow('source mask');
});

describe('CN A3 native bullet conditions',()=>{
  it('disables the real special-heavy parent collider while still summoning its child',()=>{
    const run={id:'heavy-parent',actorId:'a',actionId:'heavy',skillId:10101042,definition:specialHeavyParent,
      ticks:[800,900,920,940].map((t,i)=>({timeMs:t,battleTimeSeconds:t/1000,lifeTimeSeconds:t/1000,
        deltaSeconds:.02,sourceSequencePath:[i],logicUpdateAllowed:true,conditions:{'1:0':true}}))};
    const result=compileCnBulletInjectionRuns([run],'e');
    expect(result.events.map(e=>e.timeMs)).toEqual([800,900,920]);
    expect(result.colliderChanges).toMatchObject([{timeMs:920,enabled:false,geometryReplaced:false}]);
    expect(result.spawns).toMatchObject([{bulletId:101010017,requestTimeMs:920}]);
    expect(result.journal[2].requests.map(r=>r.action.actionType)).toEqual([0,9,3]);
    expect(result.unhandled).toEqual([]);
    const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',time:{durationMs:1500,fps:60},
      actors:[{id:'a',characterId:101010}],enemy:{id:'e'}};
    const closure=compileCnBulletDescendants({scenario,result,binding:{policy:'preloaded-stationary-reference',stepMs:20,
      descendants:{maxDepth:2,maxInstances:2},catalog:{kind:'cn-hero-bullet-source',build:'2160028',ownerKey:'hero:101010',bullets:[specialHeavy]},
      templates:[{bulletId:101010017,contactPolicy:'source-condition-reference',conditions:{'1:0':true},logicIntervalSeconds:.02,recoveryIdsBySource:{}}]}});
    expect(closure.ownEvents).toHaveLength(1);
    expect(closure.ownEvents[0].ownElements.map(e=>e.elementId)).toEqual([101010219,101010218,101010220,510010]);
    expect(closure.ownEvents[0].timeMs).toBeGreaterThan(920);
    expect(closure.colliderChanges).toHaveLength(1);
    const changed=structuredClone(run);changed.definition.branches[2].actions[0].colliderModification.modifyColliderInfo=true;
    const ignored=compileCnBulletInjectionRuns([changed],'e');
    expect(ignored.colliderChanges).toMatchObject([{enabled:false,geometryReplaced:false}]);
    expect(ignored.events.map(event=>event.timeMs)).toEqual([800,900,920]);
  });
  it('emits the real special-heavy own elements once after target injection',()=>{
    const run={id:'heavy-bullet',actorId:'a',actionId:'heavy',skillId:10101042,definition:specialHeavy,
      ticks:[0,1].map(i=>({timeMs:100+i*20,battleTimeSeconds:.1+i*.02,lifeTimeSeconds:.1+i*.02,
        deltaSeconds:.02,sourceSequencePath:[i],logicUpdateAllowed:true,conditions:{'1:0':true}}))};
    const result=compileCnBulletInjectionRuns([run],'e');
    expect(result.ownEvents).toHaveLength(1);
    expect(result.ownEvents[0].ownElements.map(e=>e.elementId)).toEqual([101010219,101010218,101010220,510010]);
    expect(result.ownEvents[0]).toMatchObject({actorId:'a',actionId:'heavy',bulletId:101010017,status:'own-element-binding-pending'});
    expect(result.events[0].targetElements.map(e=>e.elementId)).toEqual([101010157]);
    expect(result.journal[0].requests.map(r=>r.action.actionType)).toEqual([0,1]);
    expect(result.unhandled).toHaveLength(1);
    expect(result.unhandled[0].reason).toBe('bullet-own-element-binding-required');
  });
  it('summons the real A4 child before removing its parent on the same contact',()=>{
    const run={id:'a4-parent',actorId:'a',actionId:'a4',skillId:10101004,definition:a4Parent,
      ticks:[0,1].map(i=>({timeMs:100+i*20,battleTimeSeconds:.1+i*.02,lifeTimeSeconds:.1+i*.02,
        deltaSeconds:.02,sourceSequencePath:[i],logicUpdateAllowed:true,conditions:{'0:0':false,'0:1':true,'1:0':true}}))};
    const result=compileCnBulletInjectionRuns([run],'e');
    expect(result.spawns).toHaveLength(1);
    expect(result.spawns[0]).toMatchObject({bulletId:101010002,parentBulletInstanceId:'a4-parent',actorId:'a',actionId:'a4',
      skillId:10101004,birthTimePending:true,poseBindingPending:true});
    expect(result.stops).toHaveLength(1);
    expect(result.journal.at(-1).status).toBe('stopped-running');
    expect(result.events).toHaveLength(0); // Damage belongs to the summoned child.
    const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',time:{durationMs:800,fps:60},actors:[{id:'a',characterId:101010}],enemy:{id:'e'}};
    const binding={policy:'preloaded-stationary-reference',stepMs:20,descendants:{maxDepth:2,maxInstances:4},
      catalog:{kind:'cn-hero-bullet-source',build:'2160028',ownerKey:'hero:101010',bullets:[a4Child]},
      templates:[{bulletId:101010002,logicIntervalSeconds:.02,
        pose:{position:{x:0,y:0,z:0},direction:{x:0,y:0,z:1}},motion:{phaseOrder:'before-logic'},
        contactGeometry:{policy:'stationary-sphere-overlap-reference',initialSeconds:0,target:{shape:'sphere',center:{x:0,y:0,z:0},radius:.5,entityTypeMask:1}},
        recoveryIdsBySource:{}}]};
    const closure=compileCnBulletDescendants({scenario,result,binding});
    expect(closure.spawns).toHaveLength(1);
    expect(closure.spawns[0].birthTimePending).toBe(false);
    expect(closure.events).toHaveLength(1);
    expect(closure.events[0]).toMatchObject({actorId:'a',actionId:'a4',skillId:10101004,targetElements:[{elementId:101010107}]});
    expect(closure.events[0].timeMs).toBeGreaterThan(result.spawns[0].requestTimeMs);
    expect(result.spawns[0].birthTimePending).toBe(true);
    const excluded=structuredClone(binding);excluded.templates[0].contactGeometry.target.entityTypeMask=8;
    expect(compileCnBulletDescendants({scenario,result,binding:excluded}).events).toHaveLength(0);
    expect(()=>compileCnBulletDescendants({scenario,result,binding:{...binding,templates:[]}})).toThrow('template missing');
    const oversized={...result,spawns:[...result.spawns,{...result.spawns[0],id:'extra-request'}]};
    expect(()=>compileCnBulletDescendants({scenario,result:oversized,binding:{...binding,descendants:{maxDepth:1,maxInstances:1}}})).toThrow('limit exceeded');
    const runtime=createCnBulletLogicRuntime(a4Parent),order=[];
    runtime.tick({id:'contact',lifeTimeSeconds:.1,deltaSeconds:.02,resolveCondition:()=>true,onAction:r=>order.push(r.action.actionType)});
    expect(order).toEqual([3,2]);
  });
  it('expands a selected update budget into individual bullet steps before logic scheduling',()=>{
    const run={id:'fixed',actorId:'a',actionId:'a3',skillId:10101003,definition:source,
      lifetimeClock:{initialSeconds:0},logicClock:{initialSeconds:0,intervalSeconds:.03},
      fixedClock:{remainderSeconds:0,contextPolicy:'constant-within-update',updates:[
        {timeMs:100,battleTimeSeconds:.1,sourceSequencePath:[0],deltaSeconds:.05,entityScale:1,fixedDeltaSeconds:.02,conditions:{'0:0':false,'2:1':false}},
        {timeMs:120,battleTimeSeconds:.12,sourceSequencePath:[1],deltaSeconds:.02,entityScale:0,fixedDeltaSeconds:.02,conditions:{'0:0':false,'2:1':false}},
      ]}};
    const result=compileCnBulletInjectionRuns([run],'e');
    expect(result.fixedClockPlans[0].updates.map(s=>s.steps)).toEqual([2,0]);
    expect(result.logicSamples.map(s=>s.execute)).toEqual([false,true,false]);
    expect(result.lifetimeSamples.at(-1).after).toBe(Math.fround(.04));
    expect(result.fixedClockPlans[0].remainderSeconds).toBeCloseTo(.01,6);
    run.motion={phaseOrder:'before-logic',initialPosition:{x:0,y:1.5,z:3},direction:{x:0,y:0,z:1}};
    const moving=compileCnBulletInjectionRuns([run],'e');
    expect(moving.movementSamples).toHaveLength(2);
    expect(moving.movementSamples[1].currentMoveLifeTimeSeconds).toBe(Math.fround(.04));
    run.ticks=[];expect(()=>compileCnBulletInjectionRuns([run],'e')).toThrow('no manual ticks');
  });
  it('advances lifetime each fixed step but dispatches logic only at its accumulated threshold',()=>{
    const run={id:'clocked',actorId:'a',actionId:'a3',skillId:10101003,definition:source,
      lifetimeClock:{initialSeconds:0},logicClock:{initialSeconds:0,intervalSeconds:.03},
      ticks:Array.from({length:6},(_,i)=>({timeMs:(i+1)*20,battleTimeSeconds:(i+1)*.02,sourceSequencePath:[i],
        lifetimeSteps:i===2?0:1,fixedDeltaSeconds:.02,conditions:{'0:0':false,'2:1':false}}))};
    const result=compileCnBulletInjectionRuns([run],'e');
    expect(result.logicSamples.map(s=>s.execute)).toEqual([false,true,false,false,true,false]);
    expect(result.logicSamples.filter(s=>s.execute).map(s=>s.deltaSeconds)).toEqual([Math.fround(.04),Math.fround(.04)]);
    expect(result.logicSamples[1].after).toBe(0);
    expect(result.lifetimeSamples.at(-1).after).toBeCloseTo(.1,6);
    run.ticks[0].logicUpdateAllowed=true;
    expect(()=>compileCnBulletInjectionRuns([run],'e')).toThrow('without manual logic fields');
  });
  it('keeps the real A3 lifetime, motion and logic paused during a streamed zero-scale update',()=>{
    const input={id:'streamed-a3',actorId:'a',actionId:'a3',skillId:10101003,definition:source,
      lifetimeClock:{initialSeconds:0},logicClock:{initialSeconds:0,intervalSeconds:.03},
      motion:{phaseOrder:'before-logic',initialPosition:{x:0,y:1.5,z:3},direction:{x:0,y:0,z:1}},
      fixedClock:{remainderSeconds:0,contextPolicy:'constant-within-update'}};
    const session=createCnBulletFixedClockSession(input),{fixedClock,...run}=input,bullet=createCnBulletInjectionSession(run,'e');
    const advance=(timeMs,deltaSeconds,entityScale)=>{
      const update=session.advance({timeMs,battleTimeSeconds:timeMs/1000,sourceSequencePath:[timeMs],deltaSeconds,
        entityScale,fixedDeltaSeconds:.02,conditions:{'0:0':false,'2:1':false}});
      for(const tick of update.ticks)bullet.advance(tick);
      return bullet.drain();
    };
    const first=advance(100,.05,1);expect(first.movementSamples).toHaveLength(2);
    expect(session.snapshot().updateCount).toBe(1);expect(session.snapshot().lastTimeMs).toBe(100);
    // No future update array is provided; the caller chooses the next scale
    // only after the preceding update has actually been consumed.
    const paused=advance(120,.02,0);expect(paused.movementSamples).toHaveLength(0);
    expect(paused.logicSamples).toMatchObject([{execute:false}]);
    advance(140,.02,1);
    const plan=session.finish();expect(plan.updates.map(update=>update.steps)).toEqual([2,0,1]);
    expect(()=>advance(160,.02,1)).toThrow('finished');
    const result=bullet.finish();
    expect(result.logicSamples.map(sample=>sample.execute)).toEqual([false,true,false,false]);
    expect(result.lifetimeSamples.map(sample=>sample.steps)).toEqual([1,1,0,1]);
    expect(result.lifetimeSamples.at(-1).after).toBe(Math.fround(Math.fround(.04)+Math.fround(.02)));
    expect(result.movementSamples).toHaveLength(3);
    expect(result.movementSamples.at(-1).currentMoveLifeTimeSeconds).toBe(result.lifetimeSamples.at(-1).after);
    expect(()=>createCnBulletFixedClockSession({...input,ticks:[]})).toThrow('no manual ticks');
  });
  it('keeps the real A4 parent birth and stop state between incremental updates without emitting the child twice',()=>{
    const session=createCnBulletInjectionSession({id:'streamed-parent',actorId:'a',actionId:'a4',skillId:10101004,definition:a4Parent},'e');
    const tick=timeMs=>({timeMs,battleTimeSeconds:timeMs/1000,lifeTimeSeconds:timeMs/1000,deltaSeconds:.02,
      sourceSequencePath:[timeMs],logicUpdateAllowed:true,conditions:{'0:0':false,'0:1':true,'1:0':true}});
    session.advance(tick(100));const first=session.drain();
    expect(first.spawns).toMatchObject([{bulletId:101010002,parentBulletInstanceId:'streamed-parent'}]);
    expect(first.stops).toHaveLength(1);expect(session.snapshot()).toMatchObject({running:false,tickCount:1,closed:false});
    session.advance(tick(120));const second=session.drain();
    expect(second.spawns).toHaveLength(0);expect(second.stops).toHaveLength(0);
    expect(second.journal).toMatchObject([{status:'stopped-running'}]);
    const result=session.finish();expect(result.spawns).toHaveLength(1);expect(session.finish()).toBe(result);
    expect(session.drain().spawns).toHaveLength(0);expect(()=>session.advance(tick(140))).toThrow('finished');
  });
  it('preserves signed BulletEntity time debt and defers a native substep without inventing movement while time is negative',()=>{
    const session=createCnBulletFixedClockSession({id:'signed-bullet',lifetimeClock:{initialSeconds:0},
      logicClock:{initialSeconds:0,intervalSeconds:.02},fixedClock:{contextPolicy:'constant-within-update',remainderSeconds:0,maxFixedUpdateFrame:1}});
    const step=(timeMs,entityScale)=>session.advance({timeMs,sourceSequencePath:[timeMs],deltaSeconds:.02,entityScale,fixedDeltaSeconds:1/60});
    const negative=step(20,-.25);expect(negative.update.remainderSeconds).toBeLessThan(0);
    expect(negative.ticks.map(tick=>tick.lifetimeSteps)).toEqual([0]);
    expect(step(40,1).update.steps).toBe(0);
    const resumed=step(60,1);expect(resumed.update.steps).toBe(1);
    expect(resumed.update.remainderSeconds).toBeGreaterThan(1/60);
  });
  it('integrates the current line position instead of repeatedly starting at the born position',()=>{
    expect(advanceCnBulletLinePosition({position:{x:1,y:2,z:3},direction:{x:0,y:0,z:1},speed:10,deltaSeconds:.25}))
      .toEqual({x:1,y:2,z:5.5});
    const clock=createCnBulletMovementClock({parameters:source.initialMovement,initialPosition:{x:0,y:1.5,z:3},direction:{x:0,y:0,z:1}});
    const first=clock.advance(.1),second=clock.advance(.1);
    expect(first.position.z).toBeGreaterThan(3);expect(second.position.z).toBeGreaterThan(first.position.z);
    expect(second.position.y).toBe(1.5);
    expect(clock.change(source.branches[1].actions[0].movement).position).toEqual(second.position);
    expect(clock.advance(.02).position).toBeNull(); // Never present a stationary guess for unbound Track integration.
  });
  it('advances motion time before sampling and resets only motion time on a mode change',()=>{
    const clock=createCnBulletMovementClock({parameters:source.initialMovement,initialMoveLifeTimeSeconds:0});
    expect(clock.snapshot().speed.value).toBe(30);
    expect(clock.advance(.25).speed.value).toBeLessThan(30);
    expect(clock.change(source.branches[1].actions[0].movement)).toMatchObject({currentMoveLifeTimeSeconds:0,bulletMoveType:2,speed:{value:12}});
    expect(clock.advance(.15).speed.value).toBeCloseTo(20.9625,5);
  });
  it('retains explicit move-versus-logic phase and does not advance a stopped bullet',()=>{
    const ticks=[.4,.42,2.1,2.2].map((lifeTimeSeconds,i)=>({timeMs:lifeTimeSeconds*1000,battleTimeSeconds:lifeTimeSeconds,lifeTimeSeconds,
      deltaSeconds:.02,sourceSequencePath:[i],logicUpdateAllowed:true,conditions:{'0:0':false,'2:1':false},motionUpdateAllowed:true,motionDeltaSeconds:.02}));
    const run={id:'b',definition:source,motion:{phaseOrder:'after-logic',initialMoveLifeTimeSeconds:0},ticks};
    const result=compileCnBulletInjectionRuns([run]);
    expect(result.movementSamples).toHaveLength(2);
    expect(result.movementSamples[0]).toMatchObject({bulletMoveType:2,currentMoveLifeTimeSeconds:Math.fround(.02)});
    expect(result.movementChanges[0].bulletLifeTimeSeconds).toBe(.4);
  });
  it('does not collapse multiple same-tick accepted colliders into one damage event',()=>{
    expect(()=>compileCnBulletInjectionRuns([{id:'b',contactTargetId:'e',definition:{...source,collision:{repeatTime:0,repeatCount:0}},
      ticks:[{timeMs:0,lifeTimeSeconds:0,logicUpdateAllowed:true,sourceSequencePath:[0],contacts:['e','e']}]}],'e'))
      .toThrow('multi-contact');
  });
  it('uses source 80ms repeat admission, preserving rejected-contact timestamps and zero unlimited count',()=>{
    const admit=createCnBulletContactAdmission(source.collision);
    const results=[0,.079,.08,.1,.16].map(lifeTimeSeconds=>admit({lifeTimeSeconds,contacts:['e']}).admitted.length);
    expect(results).toEqual([1,0,1,0,1]);
    const capped=createCnBulletContactAdmission({...source.collision,repeatCount:1});
    expect(capped({lifeTimeSeconds:0,contacts:['e']}).admitted).toEqual(['e']);
    expect(capped({lifeTimeSeconds:1,contacts:['e']}).trace[0].reason).toBe('repeat-count');
  });
  it('caches conditions before executing and runs removal after ordinary actions',()=>{
    const branches=[source.branches[2],source.branches[0],source.branches[1]];
    const runtime=createCnBulletLogicRuntime({build:source.build,branches});
    let contact=true;const order=[];
    const result=runtime.tick({id:'tick',lifeTimeSeconds:2.1,deltaSeconds:.02,
      resolveCondition:()=>contact,onAction:r=>{order.push(r.action.actionType);contact=false;}});
    expect(order).toEqual([0,4,2]);
    expect(result.conditions.find(c=>c.index===0).passed).toBe(true);
    const next=runtime.tick({id:'next',lifeTimeSeconds:2.2,deltaSeconds:.02,resolveCondition:()=>true,onAction:()=>{}});
    expect(next.requests.map(r=>r.action.actionType)).toEqual([0]);
    runtime.dispose();
    expect(()=>runtime.tick({id:'dead',lifeTimeSeconds:3,deltaSeconds:.02,onAction:()=>{}})).toThrow('live ordered');
  });
  it('spends the movement action cap at admission and runs zero delay on the first actuator update',()=>{
    const scheduler=createCnBulletActionScheduler({build:source.build,action:source.branches[1].actions[0]});
    expect(scheduler.trigger({id:'early',conditionPassed:false,payload:{}}).count).toBe(0);
    expect(scheduler.trigger({id:'first',conditionPassed:true,payload:{targetId:'e'}}).admitted).toBe(true);
    expect(scheduler.trigger({id:'again',conditionPassed:true,payload:{}}).admitted).toBe(false);
    expect(scheduler.actuate(0)[0]).toMatchObject({id:'first',action:{actionType:4},elapsedMs:0});
    expect(scheduler.actuate(.02)).toEqual([]);
  });
  it('tests delay before increment and does not refund cancelled admitted triggers',()=>{
    const scheduler=createCnBulletActionScheduler({build:source.build,action:{...source.branches[1].actions[0],delay:20}});
    scheduler.trigger({id:'delayed',conditionPassed:true,payload:{}});
    expect(scheduler.actuate(.02)).toEqual([]);
    expect(scheduler.actuate(0)).toHaveLength(1);
    const unlimited=createCnBulletActionScheduler({build:source.build,action:source.branches[0].actions[0]});
    unlimited.trigger({id:'a',conditionPassed:true,payload:{}});unlimited.trigger({id:'b',conditionPassed:true,payload:{}});
    expect(unlimited.dispose()).toEqual({cancelled:['a','b'],count:2});
    expect(unlimited.actuate(1)).toEqual([]);
    expect(unlimited.trigger({id:'c',conditionPassed:true,payload:{}}).admitted).toBe(false);
  });
  const check=(branch,lifeTimeSeconds,resolveCondition)=>evaluateCnBulletBranch({build:source.build,
    branch:source.branches[branch],lifeTimeSeconds,resolveCondition});
  it('requires strict lifetime threshold for the actual movement-change branch',()=>{
    expect(check(1,.355).passed).toBe(false);
    expect(check(1,.356).passed).toBe(false);
    expect(check(1,.357).passed).toBe(true);
  });
  it('uses raycast at exactly two seconds, then short-circuits once lifetime exceeds it',()=>{
    const raycast=vi.fn(()=>false);
    expect(check(2,2,raycast).passed).toBe(false);expect(raycast).toHaveBeenCalledTimes(1);
    raycast.mockClear();expect(check(2,2.001,raycast).passed).toBe(true);expect(raycast).not.toHaveBeenCalled();
    expect(check(2,1,()=>true).passed).toBe(true);
  });
  it('never turns an unbound contact predicate into default lifetime damage',()=>{
    expect(()=>check(0,.1)).toThrow('bound runtime');
    expect(check(0,.1,condition=>condition.collisionEntityType===15).passed).toBe(true);
    expect(()=>check(0,.1,()=>1)).toThrow('boolean');
  });
});
