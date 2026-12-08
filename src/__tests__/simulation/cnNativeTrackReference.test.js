import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import {createCnBulletMovementClock} from '../../simulation/mechanics/cnBulletConditions';
import {distanceCnBulletPositions} from '../../simulation/mechanics/cnBulletSteering';
import {queryCnStationaryTargetPoint} from '../../simulation/mechanics/cnCollisionGeometry';
const bullet=source.bulletGraph.bullets.find(bullet=>bullet.bulletId===10800310);
const parameters={...bullet.initialMovement,shooterOffset:bullet.data.fields.shooterOffset,forceToDecoyTarget:bullet.data.fields.forceToDecoyTarget};
const change=bullet.branches.flatMap(branch=>branch.actions).find(action=>action.actionType===4).movement;

it('keeps moving after target loss and does not restart tracking on reacquisition',()=>{
  let target={x:5,y:0,z:0};
  const clock=createCnBulletMovementClock({parameters,initialPosition:{x:0,y:1,z:10},direction:{x:0,y:0,z:1},resolveTargetPosition:()=>target});
  expect(clock.advance(.02).trackState).toBe('tracking');
  target=null;clock.changeTarget();const lost=clock.advance(.02);expect(lost.trackState).toBe('stop-track');
  target={x:0,y:0,z:2};clock.changeTarget();const born=clock.snapshot().bornPosition;
  const later=clock.advance(.02);expect(later.trackState).toBe('stop-track');expect(later.position).not.toEqual(lost.position);
  expect(later.steering).toBeNull();const oldDistance=later.curMoveDistance;
  const restarted=clock.change(change);expect(restarted).toMatchObject({trackState:'tracking',trackMode:'dynamic-target',controllerMoveDistance:0});
  // Current BulletMoveSystem.ChangeMoveType sets bornPosition from the current
  // transform before InitMoveControl, not the earlier reacquisition snapshot.
  expect(restarted.position).toEqual(later.position);expect(restarted.bornPosition).toEqual(later.position);
  expect(restarted.position).not.toEqual(born);expect(restarted.curMoveDistance).toBe(oldDistance);
  expect(clock.advance(.02).curMoveDistance).toBeCloseTo(1.32,4);
});

it('stops turning at a captured fallback point and accumulates travelled distance along turns',()=>{
  const staticClock=createCnBulletMovementClock({parameters:{...parameters,shooterOffset:{x:0,y:0,z:1},captureDistance:15},
    initialPosition:{x:0,y:0,z:0},direction:{x:1,y:0,z:0},resolveTargetPosition:()=>null});
  const captured=staticClock.advance(.02);expect(captured).toMatchObject({trackMode:'static-point',trackState:'stop-track'});
  expect(captured.position.x).toBeCloseTo(1.32,4);expect(captured.position.z).toBe(0);
  const initial={x:0,y:1,z:10},curved=createCnBulletMovementClock({parameters,initialPosition:initial,direction:{x:0,y:0,z:1},
    resolveTargetPosition:()=>({x:5,y:0,z:0})});
  let last;for(let i=0;i<20;i++)last=curved.advance(.02);
  expect(last.curMoveDistance).toBeCloseTo(26.4,3);expect(last.curMoveDistance).toBeGreaterThan(distanceCnBulletPositions(initial,last.position));
});

it('uses the shot point matrix and counts the height change when tracking along the ground',()=>{
  const origin={x:0,y:0,z:0};
  const movement={...parameters,bulletTargetType:{rawValue:0},speedType:{rawValue:0},speed:2,startRotateSpeed:360,
    rotateAcceleratedSpeed:0,captureDistance:0,baseShooter:true,horizontal:true,shooterOffset:{x:0,y:0,z:10},
    bulletAdGroundParameter:{fields:{adhereGroundType:{rawValue:1},groundHeight:.1,groundHeightUpRange:.1,groundHeightDownRange:.1,
      allowGroundHeightDifference:.5,adhereToTheGroundVecSpeed:1,forceAdGroundIgnoreRot:false}}};
  const clock=createCnBulletMovementClock({parameters:movement,initialPosition:{x:0,y:1,z:0},direction:{x:0,y:0,z:1},
    initialRotationEuler:origin,flatGroundHeight:0,resolveTargetPosition:()=>null,
    shooterFrame:{position:origin,rotationEuler:{x:0,y:90,z:0}},shooterOwnerFrame:{position:origin,rotationEuler:origin}});
  const state=clock.advance(.5);
  expect(state.trackMode).toBe('static-point');
  expect(state.position.x).toBeCloseTo(1);
  expect(state.position.y).toBeCloseTo(.1);
  expect(state.position.z).toBeCloseTo(0);
  expect(state.curMoveDistance).toBeCloseTo(Math.hypot(1,.9));
});

it('queries around the moving center, keeps owner distance for ranking and excludes ineligible points',()=>{
  const target={policy:'declared-stationary-enemy-point-reference',id:'boss',position:{x:0,y:0,z:2},alive:true,selectable:true};
  expect(queryCnStationaryTargetPoint({center:{x:0,y:0,z:10},radius:8,target}).candidates)
    .toEqual([{id:'boss',ownerDistanceRawQ16:'131072'}]);
  expect(queryCnStationaryTargetPoint({center:{x:0,y:0,z:30},radius:15,target}).candidates).toEqual([]);
  expect(queryCnStationaryTargetPoint({center:target.position,radius:15,target:{...target,alive:false}}).candidates).toEqual([]);
  expect(queryCnStationaryTargetPoint({center:target.position,radius:15,target:{...target,selectable:false}}).candidates).toEqual([]);
});
