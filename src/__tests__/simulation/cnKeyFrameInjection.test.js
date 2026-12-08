import {it,expect} from 'vitest';
import {createCnKeyFrameSingleTargetInjection} from '../../simulation/mechanics/cnKeyFrameInjection';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

it('uses authored nonzero Q16 own intervals without suppressing independent target hits',()=>{
  const instruction={behaviorType:'ConfigInjectToTargetKeyFrameBehaviorData',opcode:'inject-window',ordinal:0,startFrame:0,endFrame:40,
    fields:{interval:0,maxTargetCount:99,maxTotalCount:0,toOwnMaxCount:2,toOwnInterval:100},targetElements:[]};
  const step=createCnKeyFrameSingleTargetInjection({instruction,actorId:'actor',actionId:'action',controlId:1,formIndex:0,lastInjectTimeSeconds:-1});
  const own=[],target=[];
  for(let frame=0;frame<20;frame++){
    const result=step({id:'frame-'+frame,frameIndex:frame,timeMs:frame*20,fixedDeltaSeconds:1/60,
      targetEligible:true,reachedOwnPhase:true,sourceSequencePath:[frame]});
    if(result.ownReceipts.length)own.push([frame,result.ownReceipts.length]);
    if(result.targetAdmitted)target.push(frame);
  }
  expect(own).toEqual([[0,1],[6,1],[12,1],[18,1]]);
  expect(target).toEqual([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19]);
});
it('places every target element and its execution callbacks before the later own injection',()=>{
  const instruction={behaviorType:'ConfigInjectToTargetKeyFrameBehaviorData',opcode:'inject-window',ordinal:0,startFrame:0,endFrame:1,
    fields:{interval:0,maxTargetCount:1,maxTotalCount:0,toOwnMaxCount:1,toOwnInterval:0},targetElements:[{},{}]};
  const result=createCnKeyFrameSingleTargetInjection({instruction,actorId:'a',actionId:'act',controlId:1,formIndex:0,lastInjectTimeSeconds:-1})({
    id:'actual-frame',frameIndex:0,timeMs:0,fixedDeltaSeconds:1/60,targetEligible:true,reachedOwnPhase:true,sourceSequencePath:[0,2,0,1,0]});
  const targetPath=[0,2,0,1,0,0];
  for(let index=0;index<2;index++)expect(compareSourceSequencePaths([...targetPath,index,1],result.ownReceipts[0].sourceSequencePath)).toBeLessThan(0);
});
it('skips contact admission, interval consumption and own clock updates on early misses and before first keyframe so later frames still hit',()=>{
  const instruction={behaviorType:'ConfigInjectToTargetKeyFrameBehaviorData',opcode:'inject-window',ordinal:0,startFrame:10,endFrame:20,
    fields:{interval:999,maxTargetCount:1,maxTotalCount:1,toOwnMaxCount:1,toOwnInterval:500,
      keyFrameDatas:[{fields:{frame:2,position:{x:0,y:1,z:2},size:{x:2,y:2,z:2},angle:0}}]},targetElements:[{elementId:101}]};
  const step=createCnKeyFrameSingleTargetInjection({instruction,actorId:'a',actionId:'act',controlId:1,formIndex:0,lastInjectTimeSeconds:-1});
  // Frame 11 is localFrame=1 < firstFrame=2 -> skipped even if targetEligible=true
  const beforeFirst=step({id:'f11',frameIndex:11,timeMs:100,fixedDeltaSeconds:1/60,targetEligible:true,reachedOwnPhase:true,sourceSequencePath:[1,0]});
  expect(beforeFirst).toMatchObject({targetAdmitted:false,beforeFirstKeyframe:true,totalCount:0,targetElapsedQ16:null,lastOwnInjectTimeSeconds:-1});
  expect(beforeFirst.ownReceipts).toEqual([]);
  // Frames 12..14 miss -> no hit, no interval/count spent, own clock untouched
  for(const [idx,frameIndex] of [12,13,14].entries()){
    const miss=step({id:`f${frameIndex}`,frameIndex,timeMs:120+idx*20,fixedDeltaSeconds:1/60,targetEligible:false,reachedOwnPhase:true,sourceSequencePath:[2+idx,0]});
    expect(miss).toMatchObject({targetAdmitted:false,totalCount:0,targetElapsedQ16:null,lastOwnInjectTimeSeconds:-1});
    expect(miss.ownReceipts).toEqual([]);
  }
  // Frame 15 hits -> admits target + own receipt
  const hit=step({id:'f15',frameIndex:15,timeMs:180,fixedDeltaSeconds:1/60,targetEligible:true,reachedOwnPhase:true,sourceSequencePath:[5,0]});
  expect(hit).toMatchObject({targetAdmitted:true,totalCount:1,targetElapsedQ16:'0'});
  expect(hit.targetElements).toEqual([{elementId:101}]);
  expect(hit.ownReceipts).toHaveLength(1);
});
