import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createCnSummonedEntityMotion} from '../../simulation/mechanics/cnSummonedEntityMotion';
import {compileCnSummonedItemCasts} from '../../simulation/compiler/compileCnSummonedItemCasts';
import {runCnSummonedSkill} from '../../simulation/mechanics/cnSummonedSkillProgram';

const program=source.summonSource.programs.find(program=>program.controlId===48006101);
const translation=program.instructions.find(instruction=>instruction.behaviorType==='ConfigTranslateBehaviorV2Data');
const reference={policy:'source-follow-target-flat-ground-reference',geometryObserved:false,
  position:{x:0,y:0,z:3},targetId:'boss',targetPosition:{x:0,y:0,z:2},
  ground:{policy:'declared-flat-ground-no-obstacles-reference',height:0}};
const sample=frameIndex=>({frameIndex,timeMs:frameIndex*20,fixedDeltaSeconds:1/60,executionAllowed:true,sourceSequencePath:[frameIndex,5,0]});

it('keeps source FollowTarget movement nonzero despite moveDistance zero and clamps toward the inherited Boss',()=>{
  const motion=createCnSummonedEntityMotion({reference,instanceId:'item',actionId:'normal5'});
  expect(motion.beforeFrame(sample(translation.startFrame))).toEqual([]);
  expect(motion.start(translation,sample(translation.startFrame))).toMatchObject({from:{z:3},target:{z:expect.closeTo(2.8,5)}});
  expect(motion.pose().position.z).toBe(3);
  for(let frame=translation.startFrame+1;frame<=translation.endFrame;frame++)motion.beforeFrame(sample(frame));
  expect(motion.pose().position.z).toBeCloseTo(2.8,4);
  expect(motion.end(translation,sample(translation.endFrame)).pose.geometryObserved).toBe(false);
});

it('runs motion before post-frame hits while preserving the start and terminal frame boundaries',()=>{
  const hit=program.instructions.find(instruction=>instruction.targetElements?.length);
  const cast={...program,instructions:[translation,{...hit,ordinal:500,startFrame:translation.startFrame,endFrame:translation.startFrame,
    fields:{...hit.fields,startFrame:translation.startFrame,frameCount:0}},
    {...hit,ordinal:501,startFrame:translation.endFrame,endFrame:translation.endFrame,
      fields:{...hit.fields,startFrame:translation.endFrame,frameCount:0}}]};
  const result=runCnSummonedSkill({scenario:{time:{fps:60,durationMs:2000}},source:source.summonSource,program:cast,frameCount:100,rank:0,
    request:{timeMs:0,destroyedAtMs:2000,actorId:'a',actionId:'normal5',skillId:48006101,instanceId:'item',sourceSequencePath:[0,5,0],motionReference:reference}});
  const hits=result.events.filter(event=>event.targetAdmitted);
  expect(hits).toHaveLength(2);expect(hits[0].executionPose.position.z).toBe(3);expect(hits[1].executionPose.position.z).toBeCloseTo(2.8,4);
  expect(result.unhandled.some(row=>row.instruction.behaviorType==='ConfigTranslateBehaviorV2Data')).toBe(false);
});

function input(){
  const node=source.objects.find(object=>object.data.fields.summonUnitId===480061);
  return {scenario:{sourceSnapshot:{id:source.sourceSnapshotId},actors:[{id:'a',characterId:108002}],enemy:{id:'boss'},
    actions:[{id:'normal5',actorId:'a',skillId:10800212,skillLevel:1}],time:{fps:60,durationMs:25000}},
    binding:{policy:'preloaded-common-item-cast-reference',source:source.summonSource,
      controlPolicy:'single-controlled-hero-no-external-allies-reference',reference:{policy:'stationary-owner-local-unit-scale-reference',
        sourceSnapshotId:source.sourceSnapshotId,partyMoves:false,enemyAttacks:false,groundHeight:0,
        targetPoint:{id:'boss',position:{x:0,y:0,z:2},alive:true,selectable:true}}},objects:[node],bulletEvents:[],
    behaviorRequests:[{id:'spawn',actorId:'a',actionId:'normal5',skillId:10800212,timeMs:0,sourceSequencePath:[0,0],
      sourceKey:node.key,instruction:{fields:node.data.fields}}]};
}
it('executes the actual twenty source movement windows and keeps its real source hits and controlling marker',()=>{
  const result=compileCnSummonedItemCasts(input());
  expect(result.requests).toHaveLength(1);const request=result.requests[0];
  expect(request.motionJournal.filter(row=>row.kind==='summoned-motion-start')).toHaveLength(20);
  expect(request.finalPose.position.z).toBeCloseTo(2.1,3);
  expect(request.playerStopped).toBe(true);expect(request.observationIncomplete).toBe(false);
  expect(result.events.filter(event=>event.targetAdmitted).length).toBeGreaterThan(40);
  expect(result.events.every(event=>event.executionPose?.geometryObserved===false)).toBe(true);
  expect(result.markerApplications.some(event=>event.element.data.fields.elementConfigId===510003)).toBe(true);
});
it('does not claim the same moving summon without its actual inherited target or explicit world reference',()=>{
  const x=input();delete x.binding.reference;
  expect(compileCnSummonedItemCasts(x).requests).toEqual([]);
  const y=input();y.objects=structuredClone(y.objects);y.objects[0].data.fields.summonInheritTargetType.rawValue=0;
  expect(compileCnSummonedItemCasts(y).requests).toEqual([]);
});
it('clips cancelled instance motion and future damage at the actual source capacity boundary',()=>{
  const x=input(),first=x.behaviorRequests[0];
  x.behaviorRequests=[0,1000,2000].map((timeMs,index)=>({...first,id:`spawn-${index}`,timeMs,sourceSequencePath:[timeMs/20,0,index]}));
  const result=compileCnSummonedItemCasts(x),item=result.requests[0];
  expect(item).toMatchObject({destroyedAtMs:2000,destructionReason:'source-capacity',playerStopped:false});
  expect(item.motionJournal.every(row=>row.timeMs<2000)).toBe(true);
  expect(item.finalPose.position.z).toBeGreaterThan(2.5);
  expect(result.events.filter(event=>event.summonedItemInstanceId===item.instanceId).every(event=>event.timeMs<2000)).toBe(true);
});
