import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import v2 from '../../../fixtures/client-intake/cn-v2-once-injection-2451868.json';
import {supportsCnTargetCommonMarkCheck,resolveCnSourceConsumePack} from '../../simulation/mechanics/cnMarkEventCompiler';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createCnV2SingleTargetInjection} from '../../simulation/mechanics/cnLayerInjections';

const nodes=new Map(source.objects.map(object=>[object.key,object]));
const element=source.objects.find(object=>object.source.localId==='0'&&object.data.fields.elementConfigId===101008181);
const formulas=source.formulas.map(formula=>formula.nativeProgram??formula);
function replay({earth=0,light=0,targetAdmitted=true,unknownLight=false}={}){
  const scenario={build:source.bundle.build,sourceSnapshot:{id:source.roster.sourceSnapshotId},time:{durationMs:2000,fps:60},
    actors:[{id:'a',characterId:101008}],enemy:{id:'boss'},actions:[{id:'A1',actorId:'a',skillId:10100801,type:'skill',startMs:0,endMs:2000}]};
  const node=id=>source.objects.find(object=>object.source.localId==='0'&&object.data.fields.elementConfigId===id);
  const receipt={id:'unhandled-light',actorId:'a',actionId:'A1',timeMs:50,sourceSequencePath:[2,0]};
  const binding={objects:source.objects,formulas,receipts:[receipt],commonMarkAcquisition:true,simpleCommonAcquisition:true,
    randomSource:{policy:'seeded-reference',seed:12345},
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.roster.sourceSnapshotId,actorIds:['a'],
      initialWindCount:0,initialFireCount:0,initialCommonCounts:{fire:0,thunder:0,ice:0,dark:0,wood:0,earth:0,water:0,light:0},
      sourceConsumePacks:{policy:'source-shared-common-pack-reference',targetChecksPolicy:'source-executed-target-common-check-reference'},
      updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.roster.sourceSnapshotId}}};
  const bound={commonMarkGains:[[650,'earth',earth],[950,'light',light]].filter(([, ,amount])=>amount>0).map(([id,element,amount],index)=>({
    id:`gain${id}`,actorId:'a',actionId:'A1',element,amount,timeMs:100,sourceSequencePath:[5,index],sourceIdentity:node(id).source})),
    nativeConsumePackApplications:[{id:'check',element,actorId:'a',actionId:'A1',controlId:10100801,timeMs:500,
      sourceSequencePath:[25,1],targetAdmitted,receiverPolicy:'source-own-executed-targets-reference',canConsume:true,randomSample:100}],
    unhandled:unknownLight?[{receiptId:receipt.id,sourceKey:node(950).key,index:0}]:[]};
  return compileCnNativeLayerState({scenario,binding,bound});
}
it('uses the actual no-mark and two-stack branches without consuming shared marks',()=>{
  expect(supportsCnTargetCommonMarkCheck(element,formulas,nodes)).toBe(true);
  const empty=replay(),earth=replay({earth:2}),light=replay({light:2});
  expect(empty.consumePackEvents[0].targetElements[0].elementId).toBe(101008102);
  expect(earth.consumePackEvents[0].targetElements[0].elementId).toBe(101008182);
  expect(light.consumePackEvents[0].targetElements[0].elementId).toBe(101008182);
  expect(earth.commonMarkConsumptions).toEqual([]);
  expect(earth.journal.find(row=>row.kind==='native-consume-pack')).toMatchObject({selectedElementId:650,selectedCount:2,consumedCount:0,hasExecutedTarget:true,unreadElementIds:[950]});
});
it('preserves a selected count when the real executed-target list is empty, without generating damage',()=>{
  const state=replay({earth:2,targetAdmitted:false});
  expect(state.consumePackEvents).toEqual([]);
  expect(state.journal.find(row=>row.kind==='native-consume-pack')).toMatchObject({selectedCount:2,consumedCount:0,
    hasExecutedTarget:false,injectedElementIds:[],resolvedBranchElementIds:[101008182]});
  expect(()=>replay({targetAdmitted:null})).toThrow('本轮实际执行目标');
});
it('reads only the source-required prefix and retains unknown light when that prefix actually needs it',()=>{
  const observed=[];
  const result=resolveCnSourceConsumePack({element,canConsume:true,admitted:true,resolveCount:id=>{
    observed.push(id);if(id===950)throw new Error('unknown light');return 2;
  }});
  expect(observed).toEqual([650]);expect(result).toMatchObject({inventory:{650:2},unreadElementIds:[950]});
  expect(replay({earth:2,unknownLight:true}).consumePackEvents).toHaveLength(1);
  const blocked=replay({earth:0,unknownLight:true});
  expect(blocked.consumePackEvents).toEqual([]);
  expect(blocked.unhandled).toContainEqual(expect.objectContaining({elementId:101008181,reason:'native-common-check-resource-unimplemented'}));
});
it('carries V2 actual target rejection while its admitted own phase still runs',()=>{
  const original=v2.entries[1].instructions.find(instruction=>instruction.ownElements.length>0);
  const instruction=structuredClone(original);instruction.fields.interval=100;instruction.fields.toOwnInterval=0;
  const step=createCnV2SingleTargetInjection({instruction,actorId:'a',actionId:'Q',controlId:11200213,formIndex:0,lastInjectTimeSeconds:-1});
  const update=(id,index)=>({id,frameIndex:instruction.startFrame+index,timeMs:100+index*20,sourceSequencePath:[index],fixedDeltaSeconds:1/60,targetEligible:true,reachedOwnPhase:true});
  expect(step(update('first',0)).ownReceipts[0]).toMatchObject({consumePackCanConsume:true,consumePackTargetAdmitted:true});
  expect(step(update('interval',1)).ownReceipts[0]).toMatchObject({consumePackCanConsume:true,consumePackTargetAdmitted:false});
});
