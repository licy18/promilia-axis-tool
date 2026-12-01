import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-native-layer-state-2451868.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createCnV2ProgramRunner} from '../../simulation/mechanics/cnActionProgramLifecycle';

const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},
  time:{durationMs:5000,fps:60},actors:[{id:'a',characterId:103002}],enemy:{id:'e'},
  actions:[{id:'E',actorId:'a',startMs:0,endMs:5000,type:'skill'}]};
const element=id=>source.objects.find(object=>object.data.fields.elementConfigId===id);
const binding={objects:source.objects,formulas:source.formulas,nativeLayerState:{policy:'declared-empty-source-effect-reference',
  sourceSnapshotId:source.sourceSnapshotId,actorIds:['a']}};
const application=(id,timeMs,sequence)=>({id:`${id}-${timeMs}`,element:element(id),actorId:'a',actionId:'E',timeMs,
  sourceSequencePath:[0,sequence],selfHeroGrade:0,sourceHeroGrade:0,randomSample:5000});
const query=(state,id,timeMs,sequence=9)=>{
  const parameters=Array(26).fill(0);parameters[12]=id;
  return state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
    parameters,actorId:'a',timeMs,sourceSequencePath:[0,sequence]});
};
it('replays the real ammunition layers with strict same-frame ordering and native caps',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(103002047,0,0)],
    events:[{...application(103002048,100,1),build:'2160028',targets:[element(103002047),element(103002087)],formulas:source.formulas}]}});
  expect(query(state,103002047,100,1)).toBe(1);
  expect(query(state,103002047,100,2)).toBe(12);
  expect(query(state,103002087,100,2)).toBe(12);
});
it('uses the actual Cover lifetime and skips actions rejected by the execution plan',()=>{
  const bound={nativeBuffApplications:[application(103002084,0,0)],events:[]};
  const state=compileCnNativeLayerState({scenario,binding,bound});
  expect(query(state,103002084,299)).toBe(1);expect(query(state,103002084,301)).toBe(0);
  const skipped=compileCnNativeLayerState({scenario,binding,bound,actionExecutionPlan:{actions:[{actionId:'E',execute:false}]}});
  expect(query(skipped,103002084,100)).toBe(0);
});
it('requires an explicit initial-state declaration and retains unknown Buff dependencies',()=>{
  expect(()=>compileCnNativeLayerState({scenario,binding:{...binding,nativeLayerState:null},bound:{}})).toThrow('declared initial');
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(199,100,0)]}});
  expect(query(state,199,0)).toBe(0);
  expect(()=>query(state,199,200)).toThrow('unimplemented Buff effects');
  expect(state.unhandled).toHaveLength(1);
});
it('checks actual executed element existence without requiring a definition or inventing a missing marker',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(103002084,100,2)]}});
  const exists=(id,timeMs,sequence=9)=>state.hasExecutedElement({entityId:'a',elementId:id,timeMs,sourceSequencePath:[0,sequence]});
  expect(exists(44,100)).toBe(false);
  expect(exists(103002084,100,1)).toBe(false);expect(exists(103002084,100,3)).toBe(true);
  expect(exists(103002084,401)).toBe(false);
  expect(()=>query(state,44,100)).toThrow('source is missing');
});
it('does not turn a prior unknown mutation into an absent element in the AI existence interface',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(199,100,0)]}});
  expect(state.hasExecutedElement({entityId:'a',elementId:199,timeMs:0,sourceSequencePath:[0,9]})).toBe(false);
  expect(()=>state.hasExecutedElement({entityId:'a',elementId:199,timeMs:200,sourceSequencePath:[0,9]})).toThrow('依赖未接入');
});
it('counts live instances by element ID without instantiating an alternative definition',()=>{
  const alternative=structuredClone(element(103002047));alternative.source.assetPath='current-client-library-alias';
  alternative.key='current-client-library-alias|0';
  const state=compileCnNativeLayerState({scenario,binding:{...binding,objects:[...binding.objects,alternative,source.nonBuffQueryTarget]},
    bound:{nativeBuffApplications:[application(103002047,0,0)]}});
  expect(query(state,103002047,100)).toBe(1);
  expect(query(state,111001551,100)).toBe(0);
});
it('does not report an unimplemented non-Buff element as absent after its acquisition',()=>{
  const property=source.propertyQueryTarget,key=property.key;
  const state=compileCnNativeLayerState({scenario,binding:{...binding,objects:[...binding.objects,property],
    receipts:[{id:'property',actorId:'a',actionId:'E',timeMs:0,sourceSequencePath:[0,0]}]},
    bound:{unhandled:[{receiptId:'property',sourceKey:key,index:0,type:property.source.type}]}});
  expect(()=>query(state,property.data.fields.elementConfigId,100)).toThrow('unimplemented Buff effects');
});
it('tracks the real parent Buff lifetime without pretending its property children are executed',()=>{
  const objects=source.parentWithPropertyChildren,parent=objects.find(object=>object.data.fields.elementConfigId===109001270);
  const state=compileCnNativeLayerState({scenario:{...scenario,time:{durationMs:10000}},binding:{...binding,objects:[...binding.objects,...objects]},
    bound:{nativeBuffApplications:[{...application(103002084,0,0),id:'moyin-parent',element:parent}]}});
  expect(query(state,109001270,100)).toBe(1);expect(query(state,109001270,8001)).toBe(0);
  expect(state.unhandled).toMatchObject([{elementId:109001270,lifecycleApplied:true,reason:'native-buff-child-effects-unimplemented'}]);
  expect(()=>query(state,109001365,100)).toThrow('unimplemented Buff effects');
});
it('makes earlier own starts visible to a same-frame selector and emits each receipt once',()=>{
  const own=ordinal=>({ordinal,sourceKey:`own-${ordinal}`,startFrame:0,endFrame:1,opcode:'inject-own',behaviorType:'ConfigInjectToOwnElementBehaviorData',
    fields:{directInjectTargetType:{rawValue:0},removeElementOnEnd:false},ownElements:[]});
  const selector={ordinal:1,sourceKey:'selector',startFrame:0,endFrame:1,opcode:'track-groups',behaviorType:'ConfigTrackGroupSelectBehaviorData',
    fields:{defaultSelectGroup:0,functionParam:[],conditions:[{x:1,y:0,z:0}]}};
  const seen=[];
  const runner=createCnV2ProgramRunner({actorId:'a',actionId:'A',skillId:1,scenePolicy:'stationary-single-target-assumed-hit',
    program:{controlId:1,formIndex:0,instructions:[own(0),selector,own(2)]},selectedOrdinals:[0,1,2],
    trackGroupSelection:{includeCurrentReceipts:true,formulas:[{id:1,build:'2160028',formula:[{elementType:1}]}],
      resolveProperty:({receipts})=>{seen.push(receipts.map(receipt=>receipt.ordinal));return 0;}}});
  const result=runner.advanceFrame({frameIndex:0,timeMs:0,battleTimeSeconds:0,executionAllowed:true,fixedDeltaSeconds:1/60,sourceSequencePath:[0]});
  expect(seen).toEqual([[0]]);expect(result.receipts.map(receipt=>receipt.ordinal)).toEqual([0,2]);
});
