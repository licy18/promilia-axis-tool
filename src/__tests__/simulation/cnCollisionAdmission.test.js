import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-first-collision-2160028.json';
import freeze from '../../../fixtures/client-intake/cn-xiaoyu-first-freeze-2160028.json';
import {compileCnCollisionCandidates} from '../../simulation/mechanics/cnCollisionAdmission';
import {resolveCnBoxContacts,resolveCnKeyFrameContactAdmission} from '../../simulation/mechanics/cnCollisionGeometry';

describe('CN collision admission from native filtered contacts',()=>{
  function fixture(interval=999,maxTotalCount=0) {
    const behavior=structuredClone(source.object);behavior.data.fields.interval=interval;behavior.data.fields.maxTotalCount=maxTotalCount;
    const scenario={enemy:{id:'e'},actors:[{id:'hero'}],time:{durationMs:5000},actions:[{id:'a',actorId:'hero'}]};
    const instances=[{id:'instance',actorId:'hero',actionId:'a',build:'2160028',behavior,
      occurrence:source.occurrence,formIndex:0,startedAtFrame:12}];
    const candidates=[0,1,2,3].map(i=>({hitKey:`hit${i}`,timeMs:200+i*17,sourceSequencePath:[i,1],
      collisionInstanceId:'instance',actorId:'hero',actionId:'a',targetId:'e',
      sourceIdentity:{asset:behavior.data.fields.elementBaseDatas[0].assetPath,localId:'0'}}));
    const updates=candidates.map((p,i)=>({id:`update${i}`,instanceId:'instance',updateIndex:i,timeMs:p.timeMs,
      frameIndex:12+i,sourceSequencePath:[i,0],fixedDeltaSeconds:1/60,contacts:[{targetId:'e',hitKeys:[p.hitKey]}]}));
    return {scenario,instances,candidates,updates};
  }
  it('admits only first contact during the real short first-attack window',()=>{
    const args=fixture();args.instances[0].freezeElements=[freeze.object];
    const result=compileCnCollisionCandidates(args);
    expect(result.packets.map(p=>p.hitKey)).toEqual(['hit0']);
    expect(result.journal.map(j=>j.reason)).toEqual(['admitted','contact-interval','contact-interval','contact-interval']);
    expect(result.freezeRequests).toHaveLength(1);
    expect(result.freezeRequests[0]).toMatchObject({frameCount:2,curveAtProgressZero:{rawQ16:'6553'},
      freezeSource:true,freezeTarget:true,sourceIgnoreGlobalScale:true,targetIgnoreGlobalScale:false,appliedToClock:false});
  });
  it('adds fixed delta only on denied repeated contact, then subtracts the interval on admission',()=>{
    // Synthetic short interval exercises the recovered algorithm, not Xiaoyu's config.
    const result=compileCnCollisionCandidates(fixture(17));
    expect(result.packets.map(p=>p.hitKey)).toEqual(['hit0','hit3']);
    expect(result.journal.map(j=>j.elapsedQ16)).toEqual(['0','1092','2184','1070']);
  });
  it('limits total injections independently from the zero/unlimited configuration',()=>{
    const result=compileCnCollisionCandidates(fixture(0,1));
    expect(result.packets).toHaveLength(1);
    expect(result.journal.slice(1).every(j=>j.reason==='total-count')).toBe(true);
    expect(compileCnCollisionCandidates(fixture(0,0)).packets).toHaveLength(4);
  });
  it('keeps recreated native behavior instances independent',()=>{
    const args=fixture();args.instances.push({...args.instances[0],id:'new-instance'});
    args.updates[1].instanceId='new-instance';args.updates[1].updateIndex=0;args.candidates[1].collisionInstanceId='new-instance';
    args.updates[2].updateIndex=1;args.updates[3].updateIndex=2;
    expect(compileCnCollisionCandidates(args).packets.map(p=>p.hitKey)).toEqual(['hit0','hit1']);
  });
  it('rejects orphan candidates, forged source identity and reordered updates',()=>{
    const a=fixture();a.updates.pop();expect(()=>compileCnCollisionCandidates(a)).toThrow('no contact update');
    const b=fixture();b.candidates[0].sourceIdentity.localId='wrong';expect(()=>compileCnCollisionCandidates(b)).toThrow('native contact/source');
    const c=fixture();c.updates[1].updateIndex=9;expect(()=>compileCnCollisionCandidates(c)).toThrow('contiguous');
  });
  it('requires form membership and keeps the ending frame inside the update window',()=>{
    const a=fixture();a.instances[0].formIndex=1;expect(()=>compileCnCollisionCandidates(a)).toThrow('selected native form');
    const b=fixture();b.updates[3].frameIndex=16;expect(()=>compileCnCollisionCandidates(b)).not.toThrow();
    b.updates[3].frameIndex=17;expect(()=>compileCnCollisionCandidates(b)).toThrow('frame window');
    const c=fixture();c.instances[0].startedAtFrame=13;expect(()=>compileCnCollisionCandidates(c)).toThrow('Start frame');
  });
  it('derives the action frame from native scaled delta and suppresses contacts when no frame advanced',()=>{
    const args=fixture();args.instances[0].actionClock={frameIndex:11,remainderSeconds:0};
    args.updates=args.updates.map((u,i)=>{
      const {frameIndex,...rest}=u;
      return {...rest,nativeClock:{deltaSeconds:1/60,entityScale:i>=2?.1:1}};
    });
    const result=compileCnCollisionCandidates(args);
    expect(result.packets.map(p=>p.hitKey)).toEqual(['hit1']);
    expect(result.journal.filter(j=>j.reason==='action-frame-budget').map(j=>j.frameIndex)).toEqual([11,12,13,13]);
    expect(result.journal.some(j=>j.reason==='no-action-frame')).toBe(true);
  });
  it('feeds admitted hit freeze back into following action frames with explicit native phase ordering',()=>{
    const args=fixture();args.freezeClock={controlEffects:'none'};
    args.instances[0].actionClock={frameIndex:11,remainderSeconds:0};args.instances[0].freezeElements=[freeze.object];
    args.updates=args.updates.map(u=>{
      const {frameIndex,...rest}=u;
      return {...rest,nativeClock:{deltaSeconds:.02,globalScale:1,ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}};
    });
    const tick=(id,timeMs)=>({kind:'freeze-tick',id,timeMs,sourceSequencePath:[0],entityKind:'actor',entityId:'hero',
      globalDeltaSeconds:1/60,localDeltaSeconds:0,ignoreEntityGlobalScale:false,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1});
    args.updates.splice(1,0,tick('freeze-one',210));args.updates.splice(3,0,tick('freeze-two',230));
    const result=compileCnCollisionCandidates(args);
    expect(result.journal.filter(j=>j.reason==='action-frame-budget').map(j=>j.frameIndex)).toEqual([12,12,13,14]);
    expect(result.freezeRequests[0].appliedToClock).toBe(true);
    expect(result.journal.filter(j=>j.reason==='freeze-tick').map(j=>j.scale)).toEqual([12995/65536,1]);
    expect(result.packets.map(p=>p.hitKey)).toEqual(['hit0']);
  });
  it('generates contacts from box/sphere geometry and does not spend count on misses',()=>{
    const args=fixture();
    args.updates=args.updates.map((u,i)=>{
      const {contacts,...rest}=u;
      return {...rest,geometry:{pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        targets:[{targetId:'e',shape:'sphere',center:{x:i===0?10:0,y:1,z:2},radius:.5,hitKeys:contacts[0].hitKeys}]}};
    });
    const result=compileCnCollisionCandidates(args);
    expect(result.packets.map(p=>p.hitKey)).toEqual(['hit1']);
    expect(result.journal.find(j=>j.reason==='box-query').box.halfExtents).toEqual({x:1.5,y:.75,z:2});
    expect(result.journal.find(j=>j.reason==='geometry-miss').totalCount).toBe(0);
  });
  it('samples varying box keyframes across frames and supports capsule/box target colliders without spending misses',()=>{
    const args=fixture(999,1);
    const behavior=args.instances[0].behavior;
    behavior.data.fields.keyFrameDatas=[
      {fields:{frame:0,position:{x:0,y:1,z:2},size:{x:2,y:2,z:2},angle:0,vecParam:{x:0,y:0,z:0}}},
      {fields:{frame:3,position:{x:0,y:1,z:8},size:{x:4,y:2,z:4},angle:0,vecParam:{x:0,y:0,z:0}}},
    ];
    args.updates=args.updates.map(u=>{
      const {contacts,...rest}=u;
      return {...rest,geometry:{pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
        targets:[{targetId:'e',shape:'capsule',start:{x:0,y:0.5,z:7.5},end:{x:0,y:1.5,z:7.5},radius:0.5,hitKeys:contacts[0].hitKeys}]}};
    });
    const result=compileCnCollisionCandidates(args);
    // Frames 12 (local 0, z=2, halfZ=1) and 13 (local 1, z=4, halfZ=1.333) miss z=7.5 (radius 0.5);
    // Frame 14 (local 2, z=6, halfZ=1.667 -> reaches 7.667 + 0.5) hits!
    expect(result.packets.map(p=>p.hitKey)).toEqual(['hit2']);
    expect(result.journal.filter(j=>j.targetId==='e').map(j=>j.reason)).toEqual(['geometry-miss','geometry-miss','admitted','total-count']);
    // OBB target box collider and explicit missing-frame error on varying box:
    const boxCheck=resolveCnBoxContacts({behavior,frameIndex:15,geometry:{pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
      targets:[{targetId:'e',shape:'box',center:{x:0,y:1,z:10.5},size:{x:1,y:1,z:2},hitKeys:['hit3']}]}});
    expect(boxCheck.contacts).toHaveLength(1);
    expect(()=>resolveCnBoxContacts({behavior,geometry:{pose:{position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0,w:1},scale:1},
      targets:[{targetId:'e',shape:'sphere',center:{x:0,y:1,z:2},radius:0.5,hitKeys:['hit0']}]}})).toThrow('frameIndex or localFrame');
    // Missing geometry evidence explicitly marks pending vs fixed reference:
    const instruction={behaviorType:'ConfigInjectToTargetKeyFrameBehaviorData',startFrame:12,fields:behavior.data.fields};
    expect(resolveCnKeyFrameContactAdmission({instruction,frameIndex:12,geometry:null}))
      .toMatchObject({eligible:false,pending:true,geometryObserved:false,policy:'source-keyframe-geometry-pending',reason:'contact-geometry-missing'});
    expect(resolveCnKeyFrameContactAdmission({instruction,frameIndex:12,geometry:null,fallbackPolicy:'stationary-single-target-assumed-hit'}))
      .toMatchObject({eligible:true,pending:false,geometryObserved:false,policy:'stationary-single-target-assumed-hit'});
  });
});
