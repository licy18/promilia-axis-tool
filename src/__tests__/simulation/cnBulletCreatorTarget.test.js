import {it,expect} from 'vitest';
import xiao from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {createCnBulletReferenceBinding} from '../../simulation/mechanics/cnBulletReferenceBinding';
import {resolveCnStaticShooterPose} from '../../simulation/mechanics/cnBulletShootClock';
import {createCnBulletMovementClock} from '../../simulation/mechanics/cnBulletConditions';

const actorId='actor-101010',owner={actorId,sourceSnapshotId:xiao.sourceSnapshotId,unitBinding:xiao.bundle.unitBinding};
const binding=(value=owner)=>createCnBulletReferenceBinding({bulletGraph:xiao.bulletGraph,targetObjects:xiao.objects,owner:value});
const definition=xiao.bulletGraph.bullets.find(b=>b.bulletId===101010003);
const shooter=xiao.programs.programs.find(p=>p.controlId===10101003&&p.formIndex===0).instructions
  .find(i=>i.opcode==='spawn-bullets').fields.bulletShootDataConfigs[0].fields;
const changed=definition.branches[1].actions[0].movement;
const center={x:0,y:Math.fround(Math.fround(1.7)/2),z:Math.fround(.05)};
const reference={policy:'stationary-owner-local-unit-scale-reference',sourceSnapshotId:xiao.sourceSnapshotId,initialDistanceMeters:2,
  targetPoint:{policy:'declared-stationary-enemy-point-reference',id:'boss',position:{x:0,y:0,z:2},alive:true,selectable:true}};
const pose=(target=binding().creatorTargetsByActorId?.[actorId],id=actorId)=>resolveCnStaticShooterPose({
  request:{shooter,actorId:id},definition,reference:{...reference,creatorTarget:target},sourceSnapshotId:xiao.sourceSnapshotId});

it('binds the real current runtime capsule row by unit ID, without upgrading collision readiness',()=>{
  expect(binding().creatorTargetsByActorId?.[actorId]).toMatchObject({policy:'source-stationary-creator-collider-reference',
    sourceSnapshotId:xiao.sourceSnapshotId,actorId,unitId:104018,colliderIndex:0,localCenter:center,geometryObserved:false});
  expect(xiao.bundle.unitBinding.colliderRuntimeReady).toBe(false);
});

it('binds actual A3 line-to-Creator at the source capsule center rather than the Boss or ground origin',()=>{
  const result=pose();expect(result).not.toBeNull();
  expect(result.position).toEqual({x:0,y:1.5,z:3});
  expect(result.creatorTarget).toMatchObject({actorId,position:center,geometryObserved:false});
  expect(result.creatorTarget.position).not.toEqual(reference.targetPoint.position);
  expect(result.creatorTarget.position).not.toEqual({x:0,y:0,z:0});
});

it('retains the source motion boundary when runtime collider or model evidence is absent',()=>{
  for(const field of ['runtimeCollider','modelColliderSource']){
    const value=structuredClone(owner);delete value.unitBinding[field];
    expect(binding(value).creatorTargetsByActorId).toBeUndefined();
    expect(pose(binding(value).creatorTargetsByActorId?.[actorId]??null)).toBeNull();
  }
  expect(pose(null)).toBeNull();expect(pose(undefined,'another-actor')).toBeNull();
});

it('does not use a pre-existing model collider or non-unit scale as the generated capsule',()=>{
  for(const mutate of [v=>v.unitBinding.modelColliderSource.colliderCount=1,
    v=>v.unitBinding.modelColliderSource.initialTriggerCount=1,v=>v.unitBinding.unit.modelScale='2|2|2']){
    const value=structuredClone(owner);mutate(value);
    expect(binding(value).creatorTargetsByActorId).toBeUndefined();
  }
});

it('rejects mismatched current owner/model/runtime identities rather than borrowing another capsule',()=>{
  for(const mutate of [v=>v.unitBinding.runtimeCollider.id=101010,v=>v.unitBinding.modelColliderSource.unitId=104029,
    v=>v.unitBinding.modelColliderSource.sourceSnapshotId='old-client']){
    const value=structuredClone(owner);mutate(value);expect(()=>binding(value)).toThrow('creator collider');
  }
});

it('uses the real Creator type when changing movement and keeps tracking without an enemy lock',()=>{
  const queried=[],clock=createCnBulletMovementClock({parameters:definition.initialMovement,initialPosition:{x:0,y:1.5,z:3},
    direction:{x:0,y:0,z:1},resolveTargetPosition:type=>{queried.push(type);return type===3?center:null;}});
  const before=clock.advance(.36);clock.change(changed);
  expect(clock.snapshot()).toMatchObject({position:before.position,bornPosition:before.position,bulletTargetType:3,
    currentMoveLifeTimeSeconds:0,trackMode:'dynamic-target',trajectoryPending:false});
  clock.advance(.02);const after=clock.advance(.02);
  expect(queried.every(type=>type===3)).toBe(true);
  expect(after.steering.direction.z).toBeLessThan(0);
  expect(after.steering.direction.y).toBeLessThan(0);
  expect(after.trackState).toBe('tracking');
});
