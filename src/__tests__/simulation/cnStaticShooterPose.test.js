import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import {resolveCnStaticShooterPose} from '../../simulation/mechanics/cnBulletShootClock';
import {createCnBulletMovementClock} from '../../simulation/mechanics/cnBulletConditions';
import {createCnBulletReferenceBinding} from '../../simulation/mechanics/cnBulletReferenceBinding';
const definition=source.bulletGraph.bullets.find(bullet=>bullet.bulletId===101008001);
const instruction=source.programs.programs.find(program=>program.controlId===10100813&&program.formIndex===0).instructions
  .find(instruction=>instruction.opcode==='spawn-bullets'&&instruction.fields.bulletShootDataConfigs?.some(shooter=>
    shooter.fields.bullets.some(born=>born.fields.bulletId===101008001)));
const shooter=instruction.fields.bulletShootDataConfigs.find(shooter=>shooter.fields.bullets.some(born=>born.fields.bulletId===101008001)).fields;
const reference={policy:'stationary-owner-local-unit-scale-reference',sourceSnapshotId:source.sourceSnapshotId,initialDistanceMeters:2};
const resolve=(request={shooter},world=reference)=>resolveCnStaticShooterPose({request,definition,reference:world,sourceSnapshotId:source.sourceSnapshotId});

it('uses the native no-bone single-shot pose and owner offset without substituting Boss distance',()=>{
  const pose=resolve();expect(pose.position).toEqual({x:0,y:8,z:0});
  expect(pose.direction.y).toBeCloseTo(-0.6247,3);expect(pose.direction.z).toBeCloseTo(0.7809,3);
  expect(pose.conditionTargets).toEqual({'0:0':{x:0,y:0,z:10}});
  expect(resolve({shooter:{...shooter,boneNameVS:{value:'unused-name'}}})).toEqual(pose);
  expect(resolve({shooter},{...reference,initialDistanceMeters:20}).conditionTargets).toEqual(pose.conditionTargets);
});

it('does not bind missing, mismatched, bone-driven, LookAt or independent-owner poses',()=>{
  expect(resolveCnStaticShooterPose({request:{shooter},definition,sourceSnapshotId:source.sourceSnapshotId})).toBeNull();
  expect(()=>resolve({shooter},{...reference,sourceSnapshotId:'old'})).toThrow('current owner-frame');
  for(const fields of [{bindBone:true},{lookAtType:{rawValue:1}},{shootDir:{x:0,y:0,z:1}}])
    expect(resolve({shooter:{...shooter,...fields}})).toBeNull();
  expect(resolve({shooter,independentInstanceId:'item'})).toBeNull();
});

it('binds each grounded Pet sector slot and holds position after the native Stable transition',()=>{
  const petFrame={instanceId:'pet',actorId:'actor',sourceSnapshotId:source.sourceSnapshotId,
    position:{x:0,y:0,z:0},rotationEuler:{x:0,y:0,z:0}};
  const targetPoint={policy:'declared-stationary-enemy-point-reference',id:'boss',alive:true,selectable:true,position:{x:0,y:0,z:2}};
  const world={...reference,groundHeight:0,targetPoint};
  const petShooter={...shooter,bindBone:false,worldCenter:false,isLocalRotation:false,horizontalY:false,
    lookAtType:{rawValue:0},positionType:{rawValue:0},shotLayoutType:{rawValue:2},bulletCount:3,angle:60,radius:2,
    shootDir:{x:0,y:0,z:0},shootOffset:{x:0,y:1,z:0}};
  const movement={bulletMoveType:{rawValue:0},bulletTargetType:{rawValue:0},baseShooter:false,speedType:{rawValue:0},speed:4,
    bulletAdGroundParameter:{fields:{adhereGroundType:{rawValue:3},groundHeight:0,groundHeightUpRange:.1,groundHeightDownRange:.1,
      allowGroundHeightDifference:2,adhereToTheGroundVecSpeed:.3,forceAdGroundIgnoreRot:false}}};
  const petBullet={initialMovement:movement,branches:[]};
  const poses=[0,1,2].map(shootSlotId=>resolveCnStaticShooterPose({request:{shootSlotId,shooter:petShooter,actorId:'actor',
    nativePetInstanceId:'pet',nativePetContactPolicy:'stationary-assumed-contact-reference',nativePetPlacement:petFrame},
    definition:petBullet,reference:world,sourceSnapshotId:source.sourceSnapshotId}));
  expect(poses.map(p=>p.sectorSlot.yawDegrees)).toEqual([-60,0,60]);
  expect(poses[0].position.x).toBeCloseTo(-Math.sqrt(3),5);
  expect(poses[2].direction.x).toBeCloseTo(Math.sqrt(3)/2,5);
  const pose=poses[1],clock=createCnBulletMovementClock({parameters:movement,initialPosition:pose.position,direction:pose.direction,
    resolveTargetPosition:()=>null,flatGroundHeight:pose.groundHeight});
  expect(clock.snapshot()).toMatchObject({position:{x:0,y:0,z:2},curMoveDistance:1});
  expect(clock.advance(.25)).toMatchObject({position:{x:0,y:0,z:3},curMoveDistance:2});
  clock.change({...movement,bulletMoveType:{rawValue:7},bulletAdGroundParameter:{fields:{adhereGroundType:{rawValue:0}}}});
  expect(clock.advance(.25)).toMatchObject({position:{x:0,y:0,z:3},curMoveDistance:0,currentMoveLifeTimeSeconds:.25});
});

it('binds the actual Aeniss delayed SkillTarget tracker with its left and right source yaw',()=>{
  const definition=aeniss.bulletGraph.bullets.find(b=>b.bulletId===112002002);
  const emitters=aeniss.programs.programs.find(p=>p.controlId===11200201&&p.formIndex===0).instructions
    .filter(i=>i.opcode==='spawn-bullets').flatMap(i=>i.fields.bulletShootDataConfigs.map(s=>s.fields));
  const world={...reference,targetPoint:{policy:'declared-stationary-enemy-point-reference',id:'boss',
    alive:true,selectable:true,position:{x:0,y:0,z:2}}};
  const poses=emitters.map(shooter=>resolveCnStaticShooterPose({request:{shooter},definition,reference:world,sourceSnapshotId:aeniss.sourceSnapshotId}));
  expect(poses).toHaveLength(2);expect(poses.every(Boolean)).toBe(true);
  expect(poses.map(p=>p.position)).toEqual(emitters.map(s=>s.shootOffset));
  expect(poses[0].direction.x).toBeCloseTo(-Math.sqrt(3)/2,6);expect(poses[1].direction.x).toBeCloseTo(Math.sqrt(3)/2,6);
  expect(poses.every(p=>Math.abs(p.direction.z-.5)<1e-6&&p.targetPoint.id==='boss')).toBe(true);
  expect(()=>resolveCnStaticShooterPose({request:{shooter:emitters[0]},definition,reference,sourceSnapshotId:aeniss.sourceSnapshotId})).toThrow('target point');
  const invalid=structuredClone(definition);invalid.branches[2].actions[0].movement.bulletTargetType.rawValue=3;
  expect(resolveCnStaticShooterPose({request:{shooter:emitters[0]},definition:invalid,reference:world,sourceSnapshotId:aeniss.sourceSnapshotId})).toBeNull();
});

it('binds the actual Lan heavy curve-driven line before its SkillTarget tracking transition',()=>{
  const definition=lan.bulletGraph.bullets.find(b=>b.bulletId===101014010);
  const shooter=lan.programs.programs.find(p=>p.controlId===10101410&&p.formIndex===0).instructions
    .find(i=>i.opcode==='spawn-bullets').fields.bulletShootDataConfigs[0].fields;
  const targetPoint={policy:'declared-stationary-enemy-point-reference',id:'boss',alive:true,selectable:true,position:{x:0,y:0,z:2}};
  const pose=resolveCnStaticShooterPose({request:{shooter},definition,reference:{...reference,targetPoint},sourceSnapshotId:lan.sourceSnapshotId});
  expect(pose).not.toBeNull();expect(pose.position).toEqual(shooter.shootOffset);
  expect(pose.direction.y).toBeCloseTo(-Math.sin(Math.PI/12),6);
  const movement=createCnBulletMovementClock({parameters:definition.initialMovement,initialPosition:pose.position,direction:pose.direction,
    resolveTargetPosition:()=>targetPoint.position});
  for(let i=0;i<4;i++)movement.advance(.02);
  const before=movement.snapshot();expect(before.currentMoveLifeTimeSeconds).toBeGreaterThan(0);
  expect(before.position.z).toBeGreaterThan(pose.position.z);
  const change=definition.branches.flatMap(b=>b.actions).find(a=>a.actionType===4).movement;
  movement.change(change);
  const changed=movement.snapshot();expect(changed.position).toEqual(before.position);
  expect(changed.currentMoveLifeTimeSeconds).toBe(0);expect(changed.trackMode).toBe('dynamic-target');
  const missingCurve=structuredClone(definition);missingCurve.initialMovement.speedCurve.fields.keys=[];
  expect(resolveCnStaticShooterPose({request:{shooter},definition:missingCurve,reference:{...reference,targetPoint},sourceSnapshotId:lan.sourceSnapshotId})).toBeNull();
});

it('binds the actual Lan sector slots at SkillLockTarget using the parent current and prior-LateUpdate frames',()=>{
  const parent=lan.bulletGraph.bullets.find(b=>b.bulletId===101014010),
    definition=createCnBulletReferenceBinding({bulletGraph:lan.bulletGraph,targetObjects:[]}).catalog.bullets.find(b=>b.bulletId===101014033),
    shooter=parent.branches.flatMap(b=>b.actions).flatMap(a=>a.summon?.bulletShootDataConfigs??[]).find(s=>s.fields.bulletCount===3).fields;
  const targetPoint={policy:'declared-stationary-enemy-point-reference',id:'boss',alive:true,selectable:true,position:{x:0,y:0,z:2}},
    frame={policy:'native-parent-bullet-fixed-line-frame-reference',bulletInstanceId:'parent',actorId:'actor',actionId:'H',timeMs:580,
      sourceSnapshotId:lan.sourceSnapshotId,position:{x:0,y:1,z:4},transformPosition:{x:0,y:1.1,z:3.6},rotationEuler:{x:15,y:0,z:0},targetPoint};
  const request={shooter,actorId:'actor',actionId:'H',parentBulletInstanceId:'parent',requestTimeMs:580,parentShootFrame:frame};
  const poses=[0,1,2].map(bornIndex=>resolveCnStaticShooterPose({request:{...request,bornIndex},definition,
    reference:{...reference,targetPoint},sourceSnapshotId:lan.sourceSnapshotId}));
  expect(poses.every(Boolean)).toBe(true);
  const sin=Math.sin(Math.PI/12),cos=Math.cos(Math.PI/12);
  expect(poses[0].position.x).toBeCloseTo(-Math.sqrt(3)/4,6);expect(poses[1].position.x).toBeCloseTo(Math.sqrt(3)/4,6);
  expect(poses[2].position.x).toBeCloseTo(0,6);expect(poses[2].position.y).toBeCloseTo(-.1+sin/2,6);
  expect(poses[0].position.z).toBeCloseTo(3.4+cos/4,6);expect(poses[2].position.z).toBeCloseTo(3.4-cos/2,6);
  expect(poses[0].direction.x).toBeCloseTo(-Math.sqrt(3)/2,6);expect(poses[1].direction.x).toBeCloseTo(Math.sqrt(3)/2,6);
  expect(poses[2].direction.z).toBeCloseTo(-cos,6);
  for(const patch of [{bulletInstanceId:'wrong'},{actorId:'wrong'},{timeMs:600},{rotationEuler:{x:15,y:0,z:1}}])expect(resolveCnStaticShooterPose({
    request:{...request,bornIndex:0,parentShootFrame:{...frame,...patch}},definition,reference:{...reference,targetPoint},sourceSnapshotId:lan.sourceSnapshotId})).toBeNull();
});
