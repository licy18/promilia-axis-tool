import {it,expect} from 'vitest';
import role from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {compileCnRecoveryBallItems} from '../../simulation/compiler/compileCnRecoveryBallItems';
const instruction=role.programs.programs.find(program=>program.controlId===10700213&&program.formIndex===0)
  .instructions.find(instruction=>instruction.behaviorType==='ConfigSummonBehaviorData'&&instruction.fields.summonUnitId===480042);

function input(times=[0],durationMs=17000){
  return {scenario:{sourceSnapshot:{id:role.summonSource.sourceSnapshotId},time:{durationMs,fps:60},
    actors:[{id:'a',characterId:107002,cultivation:{grade:0}}],enemy:{id:'target'}},
    formulas:role.formulas,objects:role.objects,ownEvents:[],
    binding:{policy:'preloaded-native-recovery-ball-reference',source:role.summonSource,
      randomSource:{policy:'seeded-reference',seed:12345},effectRandomSource:{policy:'seeded-reference',seed:12345},
      reference:{policy:'stationary-owner-local-unit-scale-reference',groundHeight:0,initialDistanceMeters:2,
        targetPoint:{id:'target',position:{x:0,y:0,z:2},rotation:{x:0,y:1,z:0,w:0}}}},
    behaviorRequests:times.map((timeMs,index)=>({id:`birth:${index}`,actorId:'a',actionId:`Q${index}`,skillId:10700213,
      timeMs,sourceSequencePath:[index,0],sourceKey:instruction.sourceKey,instruction}))};
}

it('creates all three actual linear self-relative points without consuming a random point choice or inventing a pickup',()=>{
  const result=compileCnRecoveryBallItems(input());
  expect(result.requests.map(item=>item.position)).toEqual([{x:2,y:0,z:4.5},{x:2,y:0,z:-3.5},{x:-4.5,y:0,z:0}]);
  expect(result.requests.every(item=>item.unitId===480042&&item.counterType===1&&item.pointSample===null)).toBe(true);
  expect(result.requests.every(item=>item.pickupAtMs===null&&item.stopReason==='native-life-time'&&item.removed)).toBe(true);
  expect(result.pickups).toEqual([]);expect(result.handled.has('birth:0')).toBe(true);
  const other=input();other.binding.randomSource.seed=1;
  expect(compileCnRecoveryBallItems(other).requests.map(item=>item.position)).toEqual(result.requests.map(item=>item.position));
});

it('replaces the oldest three at the actual six-instance SummonId cap and detaches counters before corpse removal',()=>{
  const result=compileCnRecoveryBallItems(input([0,20,40],1000));
  expect(result.requests).toHaveLength(9);
  expect(result.requests.slice(0,3).every(item=>item.stopReason==='native-capacity-replacement'&&item.dyingAtMs===40&&
    item.counterReleasedAtMs===40&&item.removedAtMs===540&&item.counterDetached&&item.removed)).toBe(true);
  expect(result.requests.slice(3).every(item=>!item.counterDetached&&item.dyingAtMs===null)).toBe(true);
});

it('routes an explicit contact fixture through the original pickup effects, scanning and corpse lifetime',()=>{
  const options=input([0],1000);options.objects=structuredClone(options.objects);
  const field=options.objects.find(object=>object.key===instruction.sourceKey).data.fields;
  for(const point of field.spawnVector3s)for(const axis of ['x','y','z'])point[axis]._serializedValue='0';
  const result=compileCnRecoveryBallItems(options);
  // Float32 .02 accumulation reaches the native .1f threshold on tick six.
  expect(result.requests.every(item=>item.pickupAtMs===120&&item.counterReleasedAtMs===620&&item.stopReason==='native-die-with-inject')).toBe(true);
  expect(result.pickups).toHaveLength(9);
  expect(new Set(result.pickups.map(event=>event.elementId))).toEqual(new Set([480042001,480042003,480042006]));
  expect(result.spApplications.length+result.nativeBuffApplications.length+result.nativePropertyApplications.length).toBe(9);
});

it('keeps unsupported point search unresolved instead of interpreting it as a stationary linear summon',()=>{
  const options=input();options.objects=structuredClone(options.objects);
  options.objects.find(object=>object.key===instruction.sourceKey).data.fields.useFindPoint=true;
  const result=compileCnRecoveryBallItems(options);
  expect(result.requests).toEqual([]);expect(result.handled.size).toBe(0);
});
