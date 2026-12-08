import {it,expect} from 'vitest';
import reference from '../../data/cnWeakBreakReference.json';
import jointStrikeSource from '../../data/cn3217420JointStrikeTargets.json';
import {createCnWeakBreakRuntime} from '../../simulation/mechanics/cnWeakBreakRuntime';

function setup(clock,weakPointElement=reference.weakPointElement,jointStrikeTarget,build){
  const events=[];let runtime;
  const sourceSnapshotId=jointStrikeTarget?.sourceSnapshotId??reference.sourceSnapshotId;
  const scenario={build,sourceSnapshot:{id:sourceSnapshotId},enemy:{id:'boss',stats:{maxToughness:100,initialToughness:100}}};
  runtime=createCnWeakBreakRuntime({scenario,clock,binding:{policy:'source-template-weak-break-reference',sourceSnapshotId,jointStrikeTarget,
    properties:reference.properties,weakPointElement,stepMs:20,localControl:true,grounded:true,rage:false,isCanBreak:true},
    onEnter:event=>events.push({...event,stateDuringCallback:runtime.inBreak()})});
  const hit=(timeMs=20)=>({hitKey:`hit-${timeMs}`,actorId:'hero',actionId:'E',timeMs,sourceSequencePath:[timeMs/20,2,0],sourceIdentity:{attackerEntityId:'actual-attacker'}});
  const enter=(timeMs=20)=>runtime.afterWeakness({delta:{delta:100},before:{enemyToughness:{currentValue:100}},after:{enemyToughness:{currentValue:0}}},hit(timeMs));
  return {runtime,events,enter};
}

const jointStrikeTarget={...jointStrikeSource.targets[0],sourceSnapshotId:jointStrikeSource.sourceSnapshotId,
  pointWindowMs:jointStrikeSource.pointWindowMs};
it('keeps public-beta little break out of the HP damage multiplier',()=>{
  const {runtime}=setup(undefined,null,jointStrikeTarget,'3217420');
  const threshold=jointStrikeTarget.points[0]/100;
  runtime.advance({timeMs:20,currentPoint:100});
  runtime.advance({timeMs:40,currentPoint:threshold});
  runtime.afterJointStrikeHit({hitKey:'joint',timeMs:40});
  expect(runtime.snapshot().state).toBe('little-breaking');
  expect(runtime.inBreak()).toBe(false);
});
it('opens both authored target windows and closes the large joint strike at actual weakness break',()=>{
  const {runtime,enter}=setup(undefined,null,jointStrikeTarget);
  runtime.advance({timeMs:20,currentPoint:100});
  runtime.advance({timeMs:40,currentPoint:70});
  runtime.advance({timeMs:60,currentPoint:25});
  runtime.advance({timeMs:80,currentPoint:25});
  enter(80);
  expect(runtime.snapshot().jointStrike.windows).toMatchObject([
    {kind:'point',pointIndex:0,threshold:70,openedAtMs:40,closedAtMs:60,closeReason:'replaced'},
    {kind:'break',pointIndex:null,threshold:25,openedAtMs:60,closedAtMs:80,closeReason:'weak-break'}
  ]);
  runtime.advance({timeMs:100,currentPoint:0});
  expect(runtime.snapshot().jointStrike.windows).toHaveLength(2);
});

it('samples the gauge once per tick and does not open an intermediate point skipped by the final gauge',()=>{
  const {runtime}=setup(undefined,null,jointStrikeTarget);
  runtime.advance({timeMs:20,currentPoint:100});
  runtime.advance({timeMs:20,currentPoint:68});
  runtime.advance({timeMs:40,currentPoint:22});
  expect(runtime.snapshot().jointStrike.windows).toMatchObject([{kind:'break',openedAtMs:40,closedAtMs:null}]);
  runtime.noteDamage({timeMs:60,targetHp:0});
  runtime.advance({timeMs:60,currentPoint:22});
  expect(runtime.snapshot().jointStrike.windows).toMatchObject([{kind:'break',closedAtMs:60,closeReason:'defeated'}]);
});

it('uses the cached local clock for the ten-second point window',()=>{
  const clock={localDeltaAt:timeMs=>timeMs>1000&&timeMs<=3000?0:Math.fround(.02)};
  const {runtime}=setup(clock,null,jointStrikeTarget);
  runtime.advance({timeMs:20,currentPoint:100});
  runtime.advance({timeMs:1000,currentPoint:60});
  const remaining=runtime.snapshot().jointStrike.pointWindowRemainingMs;
  runtime.advance({timeMs:3000,currentPoint:60});
  expect(runtime.snapshot().jointStrike.pointWindowRemainingMs).toBe(remaining);
  runtime.advance({timeMs:11980,currentPoint:60});
  expect(runtime.snapshot().jointStrike.windows[0].closedAtMs).toBeNull();
  runtime.advance({timeMs:12060,currentPoint:60});
  expect(runtime.snapshot().jointStrike.windows[0]).toMatchObject({kind:'point',closeReason:'timer-ended'});
  expect(runtime.snapshot().jointStrike.pointWindowRemainingMs).toBe(0);
});

it('holds both native break recovery and its ending timer when cached localDelta is zero',()=>{
  const {runtime,enter}=setup({localDeltaAt:timeMs=>timeMs>1000&&timeMs<=3000?0:Math.fround(.02)});
  runtime.advance({timeMs:20,currentPoint:100});enter();runtime.advance({timeMs:1000,currentPoint:0});
  const before=runtime.snapshot();runtime.advance({timeMs:3000,currentPoint:before.currentPoint});
  expect(runtime.snapshot().elapsedSeconds).toBe(before.elapsedSeconds);
  runtime.advance({timeMs:13020,currentPoint:before.currentPoint});expect(runtime.snapshot().state).toBe('ending');
  runtime.advance({timeMs:14040,currentPoint:100});expect(runtime.snapshot().state).toBe('none');
});
it('dispatches native event 27 synchronously before the break flag, retaining the real attacker',()=>{
  const {runtime,events,enter}=setup();runtime.advance({timeMs:20,currentPoint:100});enter();
  expect(events).toHaveLength(1);expect(events[0]).toMatchObject({eventType:27,timeMs:20,targetId:'boss',attackerEntityId:'actual-attacker',stateDuringCallback:false});
  expect(runtime.inBreak()).toBe(true);expect(runtime.canLosePoint()).toBe(false);
});
it('recovers over the actual float32 eleven-second clock and keeps the one-second ending rounding boundary',()=>{
  const {runtime,enter}=setup();runtime.advance({timeMs:20,currentPoint:100});enter();
  const changes=runtime.advance({timeMs:11020,currentPoint:0});
  expect(changes.at(-1).value).toBe(100);expect(runtime.snapshot().state).toBe('ending');
  expect(runtime.canLosePoint()).toBe(false);
  runtime.advance({timeMs:12020,currentPoint:100});expect(runtime.snapshot().state).toBe('ending');
  runtime.advance({timeMs:12040,currentPoint:100});expect(runtime.snapshot().state).toBe('none');
  expect(runtime.canLosePoint()).toBe(true);
  expect(runtime.snapshot().transitions.map(row=>[row.timeMs,row.to])).toEqual([[20,'breaking'],[11020,'ending'],[12040,'none']]);
});
it('uses the native Q16 no-damage delay instead of starting idle recovery at an assumed sixty seconds',()=>{
  const {runtime}=setup();expect(runtime.advance({timeMs:60000,currentPoint:50})).toEqual([]);
  expect(runtime.advance({timeMs:60020,currentPoint:50})).toEqual([]);
  expect(runtime.advance({timeMs:60040,currentPoint:50})[0].value).toBeGreaterThan(50);
  expect(runtime.snapshot().gaugeUpdates[0].timeMs).toBe(60040);
});
it('can enter a second break after the previous state has fully ended',()=>{
  const {runtime,events,enter}=setup();runtime.advance({timeMs:20,currentPoint:100});enter();
  runtime.advance({timeMs:13000,currentPoint:0});expect(runtime.inBreak()).toBe(false);
  enter(13000);expect(events).toHaveLength(2);expect(runtime.inBreak()).toBe(true);
});
it('creates Vitals at the next native performance update and consumes it once using the actual damage skill Tag',()=>{
  const {runtime,enter}=setup();runtime.advance({timeMs:20,currentPoint:100});enter();
  expect(runtime.elementCount(40)).toBe(0);runtime.advance({timeMs:40,currentPoint:0});expect(runtime.elementCount(40)).toBe(1);
  const packet={hitKey:'normal',actorId:'hero',actionId:'A',timeMs:40,sourceSequencePath:[2,2,0],sourceIdentity:{skillId:10900201}};
  expect(runtime.consumePointElement(packet,[3])).toBeNull();expect(runtime.elementCount(40)).toBe(1);
  expect(runtime.consumePointElement(packet,[1])).toMatchObject({operation:'consume',childElementIds:[43,41],beforeConsumeEventType:22,afterConsumeEventType:23});
  expect(runtime.elementCount(40)).toBe(0);expect(runtime.consumePointElement(packet,[1])).toBeNull();
  runtime.advance({timeMs:60,currentPoint:0});expect(runtime.elementCount(40)).toBe(0);
});
it('keeps Vitals until the performance update after the end transition, while the generic break flag retains its own ending phase',()=>{
  const {runtime,enter}=setup();runtime.advance({timeMs:20,currentPoint:100});enter();
  runtime.advance({timeMs:11020,currentPoint:0});expect(runtime.snapshot().state).toBe('ending');expect(runtime.elementCount(40)).toBe(1);
  runtime.advance({timeMs:11040,currentPoint:100});expect(runtime.elementCount(40)).toBe(0);expect(runtime.inBreak()).toBe(true);
  expect(runtime.snapshot().elementTransitions.map(e=>[e.timeMs,e.operation])).toEqual([[40,'apply'],[11040,'remove']]);
});

it('keeps raw Target existence after consumption until the same-frame late cleanup without allowing a second consumption',()=>{
  const {runtime,enter}=setup(),count=(timeMs,phase=2)=>runtime.readElementCountAt({elementId:40,timeMs,sourceSequencePath:[timeMs/20,phase,1]});
  runtime.advance({timeMs:20,currentPoint:100});enter();expect(count(20)).toBe(0);
  runtime.advance({timeMs:40,currentPoint:0});expect(count(40)).toBe(1);
  const packet={hitKey:'consume',actorId:'hero',actionId:'A',timeMs:40,sourceSequencePath:[2,2,0],sourceIdentity:{skillId:10900201}};
  expect(runtime.consumePointElement(packet,[1])).not.toBeNull();
  expect(runtime.elementCount(40)).toBe(0);expect(runtime.consumePointElement({...packet,hitKey:'second'},[1])).toBeNull();
  expect(count(40)).toBe(1);expect(count(40,5)).toBe(1);expect(count(40,Number.MAX_SAFE_INTEGER)).toBe(0);
  runtime.advance({timeMs:60,currentPoint:0});expect(count(60)).toBe(0);expect(runtime.inBreak()).toBe(true);
});

it('removes raw Target existence after natural cleanup even while the break ending flag remains true',()=>{
  const {runtime,enter}=setup(),count=timeMs=>runtime.readElementCountAt({elementId:40,timeMs,sourceSequencePath:[timeMs/20,2,0]});
  runtime.advance({timeMs:20,currentPoint:100});enter();runtime.advance({timeMs:11020,currentPoint:0});
  expect(count(11020)).toBe(1);runtime.advance({timeMs:11040,currentPoint:100});
  expect(runtime.elementCount(40)).toBe(0);expect(count(11040)).toBe(1);
  runtime.advance({timeMs:11060,currentPoint:100});expect(count(11060)).toBe(0);expect(runtime.inBreak()).toBe(true);
  expect(runtime.readElementCountAt({elementId:999,timeMs:11060,sourceSequencePath:[553,2]})).toBeUndefined();
});

it('in the public-beta transition, exposes Vitals to later same-frame sources and frees it on entry to ending',()=>{
  const point={...reference.weakPointElement,policy:'source-local-weak-performance-state-change-reference'};
  const {runtime,events,enter}=setup(undefined,point);
  const count=(timeMs,sourceSequencePath)=>runtime.readElementCountAt({elementId:40,timeMs,sourceSequencePath});
  runtime.advance({timeMs:20,currentPoint:100});
  enter();
  expect(count(20,[1,2,0,0,2])).toBe(0);
  expect(count(20,events[0].sourceSequencePath)).toBe(0);
  expect(count(20,[1,2,1,0,2])).toBe(1);
  expect(runtime.elementCount(40)).toBe(1);
  runtime.advance({timeMs:11020,currentPoint:0});
  expect(runtime.elementCount(40)).toBe(0);
  expect(count(11020,[551,2,0])).toBe(1);
  expect(count(11020,[551,Number.MAX_SAFE_INTEGER])).toBe(0);
  expect(runtime.snapshot().elementTransitions.map(e=>[e.timeMs,e.operation])).toEqual([[20,'apply'],[11020,'remove']]);
});
