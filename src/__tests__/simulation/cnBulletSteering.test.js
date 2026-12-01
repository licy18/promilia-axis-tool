import {describe,it,expect} from 'vitest';
import {advanceCnBulletTrackDirection} from '../../simulation/mechanics/cnBulletSteering';
import {createCnBulletMovementClock} from '../../simulation/mechanics/cnBulletConditions';
import source from '../../../fixtures/client-intake/cn-xiaoyu-a3-branches-2160028.json';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';

describe('CN non-horizontal creator track reference',()=>{
  const input={position:{x:0,y:0,z:0},direction:{x:0,y:0,z:1},targetPosition:{x:10,y:0,z:0},
    speed:12,deltaSeconds:.1,rotationSpeed:360,rotationAcceleration:540,captureDistance:2};
  it('accelerates angular speed and limits each step without snapping outside capture',()=>{
    const result=advanceCnBulletTrackDirection(input);
    expect(result.rotationSpeed).toBe(414);expect(result.angleDegrees).toBeCloseTo(41.4,4);
    expect(result.captured).toBe(false);expect(result.direction.x).toBeCloseTo(Math.sin(41.4*Math.PI/180),5);
  });
  it('uses strict capture boundary and preserves the near-collinear branch',()=>{
    expect(advanceCnBulletTrackDirection({...input,targetPosition:{x:2,y:0,z:0}}).captured).toBe(false);
    const inside=advanceCnBulletTrackDirection({...input,targetPosition:{x:1.99,y:0,z:0}});
    expect(inside.captured).toBe(true);expect(inside.direction.x).toBeCloseTo(1,5);
    expect(advanceCnBulletTrackDirection({...input,targetPosition:{x:0,y:0,z:-10}}).direction).toEqual(input.direction);
  });
  it('keeps a computed position when changing from A3 line to bound creator tracking',()=>{
    const clock=createCnBulletMovementClock({parameters:source.initialMovement,initialPosition:{x:0,y:1.5,z:3},
      direction:{x:0,y:0,z:1},targetPosition:{x:0,y:0,z:0}});
    const before=clock.advance(.1);
    clock.change(source.branches[1].actions[0].movement);
    const after=clock.advance(.02);
    expect(after.position).not.toBeNull();expect(after.position).not.toEqual(before.position);
    expect(after.steering.method).toBe('float32-track-steering-reference');
  });
});

it('resets current rotation and forward together while retaining the bullet position',()=>{
  const position={x:2,y:1,z:3};
  const clock=createCnBulletMovementClock({parameters:source.initialMovement,initialPosition:position,
    direction:{x:1,y:0,z:0},initialRotationEuler:{x:0,y:90,z:0}});
  const result=clock.resetRotation({rotationSpace:{rawValue:1},modifyType:{rawValue:1},pitch:-90,yaw:0,roll:0});
  expect(result.rotationEuler).toEqual({x:-90,y:0,z:0});
  expect(result.direction.y).toBeCloseTo(1,6);
  expect(result.direction.z).toBeCloseTo(0,6);
  expect(clock.readContactPose()).toEqual({position,...result});
});

it('updates distance from the decorated parabola displacement on the fixed terrain plane',()=>{
  const movement={bulletMoveType:{rawValue:1},bulletTargetType:{rawValue:0},speedType:{rawValue:0},speed:10,
    baseShooter:false,g:12.5,horizontal:true,
    bulletAdGroundParameter:{fields:{adhereGroundType:{rawValue:1},groundHeight:4,groundHeightUpRange:4.1,
      groundHeightDownRange:3.9,allowGroundHeightDifference:2,adhereToTheGroundVecSpeed:.3,forceAdGroundIgnoreRot:false}}};
  const clock=createCnBulletMovementClock({parameters:movement,initialPosition:{x:0,y:2,z:0},direction:{x:0,y:0,z:1},
    initialRotationEuler:{x:0,y:0,z:0},resolveTargetPosition:()=>null,flatGroundHeight:0});
  const first=clock.advance(.02),second=clock.advance(.02);
  expect(first.position.y).toBe(4);
  expect(second.position).toMatchObject({x:0,y:4});
  expect(second.position.z).toBeCloseTo(.4,6);
  expect(second.curMoveDistance).toBeCloseTo(Math.hypot(2,.2)+.2,5);
  expect(clock.readContactPose().direction).toEqual({x:0,y:0,z:1});
});

const aenissBullet=aeniss.bulletGraph.bullets.find(b=>b.bulletId===112002002);
const aenissTrack=aenissBullet.branches.flatMap(b=>b.actions).find(a=>a.actionType===4).movement;
const nativeTrackInput={initialPosition:{x:Math.fround(-1.3),y:Math.fround(1.1),z:Math.fround(1.3)},direction:{x:-Math.sqrt(3)/2,y:0,z:.5},
  resolveTargetPosition:()=>({x:0,y:0,z:2})};
it('supports the native Aeniss stationary line before its source-triggered tracking change',()=>{
  const clock=createCnBulletMovementClock({...nativeTrackInput,parameters:aenissBullet.initialMovement});
  expect(clock.advance(.1).position).toEqual(nativeTrackInput.initialPosition);
  expect(clock.change(aenissTrack)).toMatchObject({position:nativeTrackInput.initialPosition,trackMode:'dynamic-target',currentMoveLifeTimeSeconds:0});
  const after=clock.advance(.02);expect(after.position).not.toEqual(nativeTrackInput.initialPosition);
  expect(after.trajectoryPending).toBe(false);expect(after.steering).not.toBeNull();
});
it('keeps the current position when the native Aeniss tracker changes movement again',()=>{
  const clock=createCnBulletMovementClock({...nativeTrackInput,parameters:aenissTrack});
  const before=clock.advance(.2);expect(before.position).not.toEqual(nativeTrackInput.initialPosition);
  const changed=clock.change(aenissTrack);expect(changed.position).toEqual(before.position);
  expect(changed.bornPosition).toEqual(before.position);expect(changed.currentMoveLifeTimeSeconds).toBe(0);
});

it('retains the actual lock target when the Lan child changes from SkillTarget to None',()=>{
  const bullet=lan.bulletGraph.bullets.find(b=>b.bulletId===101014033),raw=bullet.data.fields,
    parameters={...bullet.initialMovement,shooterOffset:raw.shooterOffset,forceToDecoyTarget:raw.forceToDecoyTarget},
    next=bullet.branches.flatMap(b=>b.actions).find(a=>a.actionType===4).movement;
  let target={x:0,y:0,z:2};
  const clock=createCnBulletMovementClock({parameters,initialPosition:{x:0,y:1,z:3},direction:{x:0,y:0,z:1},
    resolveTargetPosition:()=>target,shooterOwnerFrame:{position:{x:2,y:0,z:0},rotationEuler:{x:0,y:90,z:0}}});
  clock.advance(.02);const position=clock.snapshot().position;
  expect(clock.change(next)).toMatchObject({trackMode:'dynamic-target',position,currentMoveLifeTimeSeconds:0});
  expect(clock.advance(.02).trajectoryPending).toBe(false);
  target=null;expect(clock.change({...next,shooterOffset:{x:0,y:0,z:4}})).toMatchObject({trackMode:'static-point'});
  const lost=clock.advance(.02);expect(lost.steering).not.toBeNull();
  expect(lost.steering.direction.x).toBeGreaterThan(0); // The owner's yaw puts the fallback at x=6, not world z=4.
});
