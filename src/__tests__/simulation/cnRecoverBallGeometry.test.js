import {it,expect} from 'vitest';
import {intersectsCnRecoverBallBoxCapsule} from '../../simulation/mechanics/cnCollisionGeometry';
const rotation={x:0,y:0,z:0,w:1};
const box={size:{x:1.2,y:1.2,z:1.2},offset:{x:0,y:.6,z:0},pose:{position:{x:0,y:0,z:0},rotation,scale:1}};
const capsule={radius:.4,height:1.8,rootTransformOffset:{x:0,y:0,z:.05},pose:{position:{x:0,y:0,z:0},rotation}};

it('uses the native expanded-box inclusive boundary rather than a sphere distance shortcut',()=>{
  expect(intersectsCnRecoverBallBoxCapsule({box,capsule})).toBe(true);
  expect(intersectsCnRecoverBallBoxCapsule({box:{...box,pose:{...box.pose,position:{x:1,y:.3,z:1}}},capsule})).toBe(true);
  expect(intersectsCnRecoverBallBoxCapsule({box:{...box,pose:{...box.pose,position:{x:1.0001,y:.3,z:1}}},capsule})).toBe(false);
  expect(intersectsCnRecoverBallBoxCapsule({box:{...box,pose:{...box.pose,position:{x:2,y:0,z:0}}},capsule})).toBe(false);
});

it('detects a crossing capsule segment when both endpoints lie outside the box',()=>{
  const tall={...capsule,radius:.2,height:4,rootTransformOffset:{x:0,y:0,z:0},pose:{position:{x:0,y:-2,z:0},rotation}};
  expect(intersectsCnRecoverBallBoxCapsule({box:{...box,offset:{x:0,y:0,z:0}},capsule:tall})).toBe(true);
  expect(intersectsCnRecoverBallBoxCapsule({box:{...box,offset:{x:0,y:0,z:0}},capsule:{...tall,pose:{...tall.pose,position:{x:2,y:-2,z:0}}}})).toBe(false);
});

it('applies the item inverse transform and the actor root offset, with explicit missing-shape refusal',()=>{
  const shifted={...box,pose:{...box.pose,position:{x:10,y:0,z:0}}};
  expect(intersectsCnRecoverBallBoxCapsule({box:shifted,capsule:{...capsule,rootTransformOffset:{x:10,y:0,z:.05}}})).toBe(true);
  expect(intersectsCnRecoverBallBoxCapsule({box:shifted,capsule})).toBe(false);
  expect(()=>intersectsCnRecoverBallBoxCapsule({box,capsule:{...capsule,radius:undefined}})).toThrow('explicit source box');
});
