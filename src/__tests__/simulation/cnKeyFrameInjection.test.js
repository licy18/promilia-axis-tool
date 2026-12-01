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
