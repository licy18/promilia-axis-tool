import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-first-collision-2160028.json';
import {resolveCnBoxContacts,createCnBulletSphereContacts,createCnBulletBoxContacts,createCnBulletSweptSphereVolume,intersectsCnContactRay,intersectsCnSweptContactSphere,intersectsCnFlatGroundSphere,queryCnBulletRangeCylinder,queryCnRegisteredEntityBox,queryCnRegisteredItemBox,queryCnRegisteredEntitySphere,queryCnRegisteredItemSphere} from '../../simulation/mechanics/cnCollisionGeometry';
import bullet from '../../../fixtures/client-intake/cn-xiaoyu-a3-branches-2160028.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import sif from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
it('composes the cylinder rotation in the projectile frame and tests target origins',()=>{
 const inputs={pose:{position:{x:3,y:2,z:0},rotationEuler:{x:0,y:0,z:90}},
  eulerOffset:{x:90,y:0,z:0},offset:{x:1,y:0,z:0},height:4,radius:1};
 const inside=queryCnBulletRangeCylinder({...inputs,point:{x:4.9,y:3,z:.9}});
 expect(inside).toMatchObject({inside:true});
 expect(inside.center.y).toBeCloseTo(3);
 expect(inside.axis.x).toBeCloseTo(1);
 expect(queryCnBulletRangeCylinder({...inputs,point:{x:5.1,y:3,z:0}}).inside).toBe(false);
 expect(queryCnBulletRangeCylinder({...inputs,point:{x:4,y:3,z:1.1}}).inside).toBe(false);
});
it('adheres to the native forward-ray range and skips a capsule containing its origin',()=>{
 const capsule={start:{x:0,y:0,z:2},end:{x:0,y:2,z:2},radius:.5};
 const ray={origin:{x:0,y:1,z:0},direction:{x:0,y:0,z:1},maxDistance:1.5};
 expect(intersectsCnContactRay(ray,[capsule])).toBe(true);
 expect(intersectsCnContactRay({...ray,maxDistance:1.49},[capsule])).toBe(false);
 expect(intersectsCnContactRay({...ray,origin:{x:0,y:1,z:2}},[capsule])).toBe(false);
 expect(intersectsCnContactRay({...ray,origin:{x:0,y:3,z:0},maxDistance:5},[capsule])).toBe(false);
 expect(intersectsCnContactRay({origin:{x:.25,y:-1,z:2},direction:{x:0,y:1,z:0},maxDistance:2},[capsule])).toBe(true);
});
it('sweeps the projectile sphere between admitted positions and keeps initial overlaps',()=>{
 const capsule={start:{x:0,y:0,z:2},end:{x:0,y:1,z:2},radius:.25};
 const sphere={start:{x:0,y:.5,z:0},center:{x:0,y:.5,z:4},radius:.1};
 expect(intersectsCnSweptContactSphere(sphere,[capsule])).toBe(true);
 expect(intersectsCnSweptContactSphere({...sphere,start:{x:.5,y:.5,z:0},center:{x:.5,y:.5,z:4}},[capsule])).toBe(false);
 expect(intersectsCnSweptContactSphere({...sphere,start:{x:0,y:.5,z:2},center:{x:0,y:.5,z:2}},[capsule])).toBe(true);
});
it('tests the swept rotated sphere against ground, without sweeping an in-place rotation',()=>{
 const pose={position:{x:0,y:.3,z:0},rotationEuler:{x:90,y:0,z:0}};
 const sweep=createCnBulletSweptSphereVolume({radius:.1,offset:{x:0,y:0,z:.4},initialPose:pose});
 const turned=sweep({...pose,rotationEuler:{x:-90,y:0,z:0}});
 expect(turned.start).toEqual(turned.center);
 expect(intersectsCnFlatGroundSphere(turned,0)).toBe(false);
 const crossed=sweep({position:{x:0,y:-.8,z:0},rotationEuler:{x:-90,y:0,z:0}});
 expect(crossed.start.y).toBeGreaterThan(.1);
 expect(crossed.center.y).toBeLessThan(-.1);
 expect(intersectsCnFlatGroundSphere(crossed,0)).toBe(true);
});
it('sweeps a keyframed sphere using its current radius and preceding transformed centre',()=>{
 const zero={x:0,y:0,z:0};
 const target={shape:'point',targetId:'boss',radius:0,center:{x:.4,y:0,z:2},rotation:{...zero,w:1},
  body:{modelScale:1,enemyId:311004,capsules:[{center:zero,radius:.1,height:1,axis:1}]}};
 const key=(time,radius,z)=>({fields:{time,radius,offset:{x:0,y:0,z}}});
 const geometry={collision:true,collisionType:{rawValue:1},bulletCollisionState:{rawValue:1},
  radius:.1,colliderOffset:zero,keyBulletCollisionInfos:[key(0,.1,.5),key(1000,.6,1)]};
 const pose={position:zero,rotationEuler:zero};
 const clock=createCnBulletSphereContacts({geometry,target,initialSeconds:0,initialPose:pose});
 expect(clock({...pose,deltaSeconds:.5})).toMatchObject({contacts:[],center:{x:0,y:0,z:.5}});
 const moved={...pose,position:{x:0,y:0,z:4},deltaSeconds:.5};
 const swept=clock(moved);
 expect(swept).toMatchObject({contacts:['boss'],start:{x:0,y:0,z:.5},center:{x:0,y:0,z:4.75},targetBodyEnemyId:311004});
 expect(swept.radius).toBeCloseTo(.35);
 const turned=clock({...moved,rotationEuler:{x:0,y:90,z:0},deltaSeconds:0});
 expect(turned.start).toEqual(turned.center);
 expect(turned.contacts).toEqual([]);
});
it('extends the native fixed Box along the move axis only when compensation is active',()=>{
 const zero={x:0,y:0,z:0},direction={x:0,y:0,z:1};
 const target={shape:'point',targetId:'boss',radius:0,center:{x:0,y:0,z:.5}};
 const geometry={collision:true,collisionType:{rawValue:0},bulletCollisionState:{rawValue:0},keyBulletCollisionInfos:[],
   collisionSize:{x:.4,y:.4,z:.4},colliderOffset:zero,colliderDir:zero,freezeColliderRotX:false,freezeColliderRotY:false,
   freezeColliderRotZ:false,closeColliderCompensation:false};
 const initialPose={position:zero,direction},next={position:{x:0,y:0,z:1},direction,deltaSeconds:.02};
 expect(createCnBulletBoxContacts({geometry,target,initialSeconds:0,initialPose})(next))
   .toMatchObject({contacts:['boss'],swept:true,method:'stationary-box-sweep-reference'});
 expect(createCnBulletBoxContacts({geometry:{...geometry,closeColliderCompensation:true},target,initialSeconds:0,initialPose})(next))
   .toMatchObject({contacts:[],swept:false});
 const vertical={position:zero,direction:{x:0,y:-1,z:0}};
 const longBox={...geometry,collisionSize:{x:.4,y:.4,z:2}};
 const verticalTarget={...target,center:{x:0,y:-.5,z:0}};
 expect(createCnBulletBoxContacts({geometry:longBox,target:verticalTarget,initialSeconds:0,initialPose:vertical})(
   {...vertical,deltaSeconds:.02})).toMatchObject({contacts:['boss'],swept:false});
 const body={enemyId:311004,modelScale:1,capsules:[{center:zero,radius:.8,height:2,axis:1}]};
 const bodyTarget={...target,body,rotation:{x:0,y:0,z:0,w:1},center:{x:1,y:0,z:0}};
 const stationary={...initialPose,deltaSeconds:.02};
 expect(createCnBulletBoxContacts({geometry,target:bodyTarget,initialSeconds:0,initialPose})(stationary))
   .toMatchObject({contacts:['boss'],targetBodyEnemyId:311004});
 expect(createCnBulletBoxContacts({geometry,target:{...bodyTarget,center:{x:1,y:0,z:1}},initialSeconds:0,initialPose})(stationary))
   .toMatchObject({contacts:[]});
});
it('excludes a source-verified unregistered Elf from both overlap queries and still rejects missing collision evidence',()=>{
 const source=sif.summonSource,box={pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},offset:{x:0,y:2,z:0},size:{x:15,y:5,z:15}};
 expect(queryCnRegisteredItemBox({source,box})).toMatchObject({overlaps:false,registeredColliderCount:0});
 expect(queryCnRegisteredItemSphere({source,sphere:{center:{x:0,y:0,z:0},radius:15}})).toMatchObject({overlaps:false,registeredColliderCount:0});
 const unknown=structuredClone(source);delete unknown.nativeElf.friendlyCollisionSource;
 expect(()=>queryCnRegisteredItemBox({source:unknown,box})).toThrow('实际注册Box');
 expect(()=>queryCnRegisteredItemSphere({source:unknown,sphere:{center:{x:0,y:0,z:0},radius:15}})).toThrow('注册Box');
});
it('uses the registered Enemy capsule for a sphere and keeps ambiguous coffin placement explicit',()=>{
 const source=luluka.summonSource.enemySources['310283'],instance={position:{x:0,y:0,z:6},forward:{x:0,y:0,z:-1}};
 expect(queryCnRegisteredEntitySphere({source,instance,sphere:{center:{x:0,y:0,z:0},radius:10}}).overlaps).toBe(true);
 expect(queryCnRegisteredEntitySphere({source,instance,sphere:{center:{x:0,y:0,z:0},radius:2.5}}).overlaps).toBe(false);
 const placement={policy:'source-grounded-findpoint-candidate-envelope-reference',groundPolicy:'declared-flat-owner-plane-reference',groundY:0,
  fallback:{x:0,y:0,z:0},authoredPoints:[{x:0,y:0,z:6}],iterationRadius:2,min:{x:-2,y:0,z:-2},max:{x:2,y:0,z:6}};
 expect(queryCnRegisteredItemSphere({source:lan.summonSource,placement,sphere:{center:{x:0,y:0,z:0},radius:10}}).overlaps).toBe(true);
 expect(()=>queryCnRegisteredItemSphere({source:lan.summonSource,placement,sphere:{center:{x:0,y:0,z:0},radius:2.5}})).toThrow('实际FindPoint结果');
});
it('proves the registered coffin Box contact for all authored, fallback and radius-two candidates without inventing a NavMesh point',()=>{
  const box={pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},offset:{x:0,y:2,z:0},size:{x:50,y:4,z:50}};
  const placement={policy:'source-grounded-findpoint-candidate-envelope-reference',groundPolicy:'declared-flat-owner-plane-reference',
    min:{x:-2,y:0,z:-2},max:{x:2,y:0,z:6}};
  const query=box=>queryCnRegisteredItemBox({box,source:lan.summonSource,placement});
  expect(query(box)).toMatchObject({overlaps:true,geometryObserved:false,checks:[{allOverlap:true}]});
  expect(query({...box,pose:{...box.pose,position:{x:100,y:0,z:0}}})).toMatchObject({overlaps:false});
  expect(()=>query({...box,size:{x:1,y:4,z:1}})).toThrow('需要实际FindPoint结果');
});
it('uses the current Enemy registered capsules and model scale for a friendly Box reference',()=>{
  const source=luluka.summonSource.enemySources['310283'];
  const box={pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
    offset:{x:0,y:2,z:0},size:{x:50,y:4,z:50}};
  const instance={position:{x:0,y:0,z:6},forward:{x:0,y:0,z:-1}};
  const inside=queryCnRegisteredEntityBox({box,source,instance});
  expect(inside).toMatchObject({overlaps:true,scale:1.5,geometryObserved:false});expect(inside.capsules).toHaveLength(2);
  expect(inside.capsules[0].radius).toBeCloseTo(1.05,6);expect(inside.capsules[0].height).toBeCloseTo(2.7,6);
  expect(queryCnRegisteredEntityBox({box,source,instance:{...instance,position:{x:40,y:0,z:6}}}).overlaps).toBe(false);
  expect(queryCnRegisteredEntityBox({box,source,instance:{...instance,position:{x:0,y:10,z:6}}}).overlaps).toBe(false);
});
describe('current constant box query geometry',()=>{
  it('samples the authored sphere radius before advancing its independent collision clock',()=>{
    const clock=createCnBulletSphereContacts({geometry:bullet.collision.geometry,initialSeconds:0,
      target:{targetId:'e',shape:'sphere',center:{x:4,y:0,z:0},radius:.25}});
    const step=deltaSeconds=>clock({position:{x:0,y:0,z:0},deltaSeconds});
    const first=step(.05),second=step(.05),third=step(.7),last=step(0);
    expect(first.radius).toBe(2.5);expect(first.contacts).toEqual([]);
    expect(second.radius).toBe(3.75);expect(second.contacts).toEqual(['e']);
    expect(third.radius).toBe(5);expect(last.radius).toBeCloseTo(1,5);
  });
  const pose={position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1};
  const target=(x,y=1,z=2)=>({targetId:'e',shape:'sphere',center:{x,y,z},radius:.5,hitKeys:['h']});
  const query=(t,p=pose,behavior=source.object)=>resolveCnBoxContacts({behavior,geometry:{pose:p,targets:[t]}});
  it('uses half dimensions and includes nominal tangency',()=>{
    expect(query(target(2)).contacts).toHaveLength(1);
    expect(query(target(2.01)).contacts).toHaveLength(0);
    expect(query(target(0,3)).contacts).toHaveLength(0);
  });
  it('rotates the offset and query into the actor orientation',()=>{
    const result=query(target(2,1,0),{...pose,rotation:{x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2}});
    expect(result.box.center.x).toBeCloseTo(2,5);expect(result.box.center.z).toBeCloseTo(0,5);
    expect(result.contacts).toHaveLength(1);
  });
  it('scales offset and extent, and requires frameIndex or localFrame for varying box keyframes',()=>{
    expect(query(target(0,2,4),{...pose,scale:2}).box.halfExtents).toEqual({x:3,y:1.5,z:4});
    const b=structuredClone(source.object);b.data.fields.keyFrameDatas[1].fields.position.x=1;
    expect(()=>query(target(0),pose,b)).toThrow('frameIndex or localFrame');
  });
});
