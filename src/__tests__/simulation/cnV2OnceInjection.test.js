import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-v2-once-injection-2451868.json';
import {createCnV2SingleTargetInjection} from '../../simulation/mechanics/cnLayerInjections';

const instruction=source.entries[1].instructions.find(instruction=>instruction.ownElements.length>0);
const create=()=>createCnV2SingleTargetInjection({instruction,actorId:'a',actionId:'Q',controlId:11200213,formIndex:0,lastInjectTimeSeconds:-1});
const update=(id,extra={})=>({id,frameIndex:instruction.startFrame,timeMs:100,sourceSequencePath:[0],fixedDeltaSeconds:1/60,
  reachedOwnPhase:true,targetEligible:true,...extra});
it('uses the native common target path for actual InjectOnce sources with uncapped zero maxTargetCount',()=>{
  const step=create(),result=step(update('contact'));
  expect(instruction.fields.maxTargetCount).toBe(0);
  expect(result.targetAdmitted).toBe(true);expect(result.targetElements.map(element=>element.elementId)).toEqual([112002105]);
  expect(result.ownReceipts).toHaveLength(1);
  expect(result.ownReceipts[0].consumePackCanConsume).toBe(true);
  expect(step(update('again',{frameIndex:instruction.startFrame+1,timeMs:120,sourceSequencePath:[1]})).targetAdmitted).toBe(true);
});
it('keeps empty candidate and rejected execution separate from the own phase',()=>{
  const step=create();
  expect(step(update('empty',{targetEligible:false}))).toMatchObject({targetAdmitted:false,ownReceipts:[],lastOwnInjectTimeSeconds:-1});
  expect(step(update('blocked',{reachedOwnPhase:false}))).toMatchObject({targetAdmitted:false,ownReceipts:[]});
  expect(step(update('arrived')).targetAdmitted).toBe(true);
});
it('advances independent intervals only for contacts visited before the frame cap',()=>{
  const area={...instruction,ownElements:[],fields:{...instruction.fields,injectType:{rawValue:2},interval:40,maxTargetCount:1}};
  const step=createCnV2SingleTargetInjection({instruction:area,actorId:'a',actionId:null,controlId:11200213,formIndex:0,
    lastInjectTimeSeconds:-1});
  const a={id:'hero',kind:'hero'},b={id:'pet',kind:'pet'};
  const run=(timeMs,eligibleTargets)=>step(update(`frame-${timeMs}`,{timeMs,sourceSequencePath:[timeMs],
    fixedDeltaSeconds:.02,targetEligible:eligibleTargets.length>0,eligibleTargets})).admittedTargets;
  expect(run(0,[a,b])).toEqual([a]);
  expect(run(20,[])).toEqual([]);
  expect(run(40,[a])).toEqual([]);
  expect(run(60,[a,b])).toEqual([b]);
  expect(run(80,[a,b])).toEqual([a]);
  expect(run(100,[b])).toEqual([]);
  expect(run(120,[b])).toEqual([]);
  expect(run(140,[b])).toEqual([b]);
});
it('keeps actual Han multi-window injections and unsupported direct/transform paths distinct',()=>{
  for(const instruction of source.entries[0].instructions){
    const step=createCnV2SingleTargetInjection({instruction,actorId:'a',actionId:'E',controlId:10100312,formIndex:0,lastInjectTimeSeconds:-1});
    const result=step({...update(`han-${instruction.ordinal}`),frameIndex:instruction.startFrame});
    expect(result.targetAdmitted).toBe(true);expect(result.ownReceipts).toEqual([]);
  }
  for(const type of [1,3]){
    const other=structuredClone(instruction);other.fields.injectType.rawValue=type;
    expect(()=>createCnV2SingleTargetInjection({instruction:other})).toThrow('native collision injection source');
  }
});
