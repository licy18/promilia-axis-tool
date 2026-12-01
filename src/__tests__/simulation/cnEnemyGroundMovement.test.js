import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createNativeGroundMovement} from '../../simulation/mechanics/cnEnemyBehavior/native-ground-movement';
import {entityWrap} from '../../simulation/mechanics/cnEnemyBehavior/entity-task-handlers';
import {compileCnEnemyAttributes} from '../../simulation/mechanics/cnEnemyAttributes';
import {sampleCnEnemyEngageSpeed} from '../../simulation/mechanics/cnEnemyBehavior/engage-blend-speed';
const enemy=source.summonSource.enemySources['310283'];
const request={sceneReference:{policy:'stationary-owner-local-unit-scale-reference',groundHeight:0,enemyAttacks:false}};
function setup(){
  const instance={id:'summon',campType:'player',position:{x:0,y:0,z:3.05},forward:{x:0,y:0,z:1}},owner={id:'owner',position:{x:0,y:0,z:0}};
  const attributes=compileCnEnemyAttributes({source:enemy,level:50,attributeData:[],readOwnerAttribute:()=>undefined});
  let skill={skillId:31028304};const journal=[];
  const world={getEntity:id=>id==='owner'?owner:instance,getControllingEntity:()=>owner};
  const movement=createNativeGroundMovement({source:enemy,request,instance,attributes,world,currentSkill:()=>skill,onEvent:row=>journal.push(row)});
  const task=enemy.aiGraph.nodes.find(node=>node.$id==='36')._action;
  const bindings={read:(parameter,fallback)=>parameter?._name==='Master'?entityWrap('owner'):parameter?._value??fallback};
  const context=timeMs=>({timeMs,deltaSeconds:.02});
  const settings=movement.resolveMovementParameters({entity:instance,source:task,bindings,context:context(0)});
  const handle=movement.startMovement({sourceTaskType:'MoveToPosition',settings,context:context(0)});
  return {instance,owner,movement,journal,handle,context,task,bindings,release:()=>{skill=null;}};
}
it('uses the actual Run animation, root-controller factor and model scale while an authored skill keeps pose authority',()=>{
  const s=setup(),initial={...s.instance.position};
  for(let timeMs=20;timeMs<=600;timeMs+=20)s.movement.update(s.context(timeMs));
  expect(s.instance.position).toEqual(initial);
  expect(s.journal.find(row=>row.kind==='native-enemy-movement-update').targetSpeed).toBeCloseTo(6.787705898284912*1.5,5);
  expect(s.movement.snapshot().speed).toBeGreaterThan(0);
  expect(s.journal.at(-1)).toMatchObject({applied:false,blockedBySkill:31028304,geometryObserved:false,animatorPhaseObserved:false});
  s.release();s.movement.update(s.context(620));
  expect(s.instance.position).not.toEqual(initial);expect(s.journal.at(-1).applied).toBe(true);
});
it('preserves precision zero and handler cancellation instead of introducing a minimum arrival length',()=>{
  const s=setup();s.instance.position={x:0,y:0,z:.5};
  expect(s.handle.precision).toBe(0);expect(s.movement.movementFinished(s.handle)).toBe(false);
  s.movement.killMovement(s.handle,s.context(20));
  expect(s.movement.movementValid(s.handle)).toBe(false);
  s.movement.stop(s.context(40));
  expect(s.journal.filter(row=>row.kind==='native-enemy-movement-stop')).toHaveLength(1);
});
it('refreshes the source entity destination and retains explicit unresolved geometry rather than snapping to its owner',()=>{
  const s=setup();s.owner.position={x:0,y:0,z:8};
  s.movement.updateMovementTarget({handle:s.handle,source:s.task,bindings:s.bindings,context:s.context(20)});
  expect(s.handle.destination).toEqual(s.owner.position);
  s.release();s.movement.update(s.context(20));
  expect(s.instance.position.z).toBeGreaterThan(3.05);expect(s.instance.position.z).toBeLessThan(8);
  expect(s.movement.snapshot()).toMatchObject({geometryObserved:false,animatorPhaseObserved:false});
});
it('samples actual five-leaf root speeds and blends the side/back corner using the source barycentric rule',()=>{
  const blend=enemy.movementSource.engageBlend;
  expect(sampleCnEnemyEngageSpeed(blend,{x:0,y:0}).speed).toBe(0);
  expect(sampleCnEnemyEngageSpeed(blend,{x:0,y:1}).speed).toBeCloseTo(.48,6);
  expect(sampleCnEnemyEngageSpeed(blend,{x:0,y:-1}).speed).toBeCloseTo(.672,6);
  expect(sampleCnEnemyEngageSpeed(blend,{x:1,y:0}).speed).toBeCloseTo(.971562,6);
  const corner=sampleCnEnemyEngageSpeed(blend,{x:.5,y:-.5});
  expect(corner.weights).toEqual([.5,0,0,.5,0]);expect(corner.speed).toBeCloseTo((.9715620279+.6719999909)/2,6);
});
it('uses the actual skill clip while pose is skill-owned, then moves/turns with source Engage parameters and Player heat-map exclusion',()=>{
  const s=setup(),task=enemy.aiGraph.nodes.find(node=>node.$id==='140')._action;
  const bindings={read:(parameter,fallback)=>parameter?._name==='Target'?entityWrap('owner'):
    parameter?._name==='angularVelocity'?2:parameter?._name==='dirChangeSlerpTime'?10:parameter?._value??fallback};
  const settings=s.movement.resolveMovementParameters({entity:s.instance,source:task,bindings,context:s.context(0)});
  expect(settings.heatMapPolicy).toBe('source-player-camp-allies-skipped');
  const handle=s.movement.startMovement({sourceTaskType:'EngageMove',settings,context:s.context(0)});
  s.movement.update(s.context(20));
  expect(s.journal.at(-1)).toMatchObject({applied:false,fsmStateType:12,animationSpeed:{
    speed:enemy.movementSource.skillRootMotionSpeeds['31028304'].averageSpeed}});
  const before={...s.instance.position};s.release();
  for(let timeMs=40;timeMs<=600;timeMs+=20){
    s.movement.updateMovementTarget({handle,source:task,bindings,context:s.context(timeMs)});
    s.movement.update(s.context(timeMs));
  }
  expect(s.instance.position).not.toEqual(before);expect(s.instance.forward.z).toBeLessThan(1);
  expect(s.journal.at(-1)).toMatchObject({applied:true,animationSpeed:{policy:'source-simple-directional-average-speed-reference'},animatorPhaseObserved:false});
});
