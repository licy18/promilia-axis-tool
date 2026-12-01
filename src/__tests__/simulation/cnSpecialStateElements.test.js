import {it,expect} from 'vitest';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import publicXiaoyu from '../../data/generated/cn-character-sources/cn-pc-3217420-planning/cnCharacterSource_101010.json';
import {bindCnProgramElementWindows} from '../../simulation/mechanics/cnActionProperties';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

const scenario={sourceSnapshot:{id:raw.sourceSnapshotId},time:{durationMs:1000},enemy:{id:'boss'},
  actors:[{id:'a',characterId:101008}],actions:[{id:'H1',actorId:'a',skillId:10100843},{id:'H2',actorId:'a',skillId:10100843}]};
const program=raw.programs.programs.find(p=>p.controlId===10100843&&p.formIndex===0);
const instruction=program.instructions.find(i=>i.behaviorType==='ConfigSpecialStateBehaviorData'&&i.fields.specialStateType.rawValue===2);
const element=id=>[...raw.objects,...raw.gradeSource.objects].find(o=>o.source.assetPath===`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset`&&o.source.localId==='0');
const behaviorOperations=(program,instruction,actionId,start,end,allowed=true)=>['start','end'].map((phase,index)=>({actionId,phase,timeMs:index?end:start,
  frameIndex:index?instruction.endFrame:instruction.startFrame,sourceSequencePath:[index?end:start,1],executionAllowed:allowed,
  controlId:program.controlId,formIndex:program.formIndex,ordinal:instruction.ordinal,sourceKey:instruction.sourceKey,instruction}));
const operations=(...args)=>behaviorOperations(program,instruction,...args);
const binding={catalog:raw.programs,objects:[...raw.objects,...(raw.objects.includes(element(101008206))?[]:[element(101008206)])],formulas:raw.formulas,gradeByActor:{a:6},
  randomSource:{policy:'seeded-reference',seed:123456789},nativeLayerState:{policy:'declared-empty-source-effect-reference',
    sourceSnapshotId:raw.sourceSnapshotId,actorIds:['a'],updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:raw.sourceSnapshotId,stepMs:20}}};
function run(ops,grade=6,{watch=false,lostControl=false}={}){
  const generated=bindCnProgramElementWindows({scenario,operations:ops}),b={...binding,receipts:generated.receipts};
  const bound=bindCnActionLayerInjections({scenario,binding:b});
  if(watch){
    // A test-only watcher derived from the current owner-Lost listener. The
    // positive control proves that an erroneous Lost dispatch is observable.
    const watcher=structuredClone(element(101008194));
    watcher.data.fields.triggerConditionList=watcher.data.fields.triggerConditionList.filter(c=>c.fields.conditionParam1===13);
    watcher.data.fields.triggerConditionList[0].fields.conditionParam2=101008211;
    watcher.data.fields.triggerEffectList[0].fields.targetElementUID={assetPath:element(101008206).source.assetPath,localId:'0',null:false};
    b.objects=b.objects.map(o=>o.key===watcher.key?watcher:o);
    b.mainSkillLifecycles=[];b.nativeLayerState={...b.nativeLayerState,actorSourceEvents:{policy:'source-owner-element-and-damage-reference'}};
    bound.nativeTriggerApplications=[{id:'test-lost-watcher',actorId:'a',actionId:null,timeMs:0,sourceSequencePath:[0,1],element:watcher,randomSample:5000}];
    if(lostControl)bound.actorElementEvents=[{id:'test-lost-control',actorId:'a',actionId:'H1',timeMs:400,sourceSequencePath:[400,2],eventType:12,elementId:101008211}];
  }
  if(grade===6)bound.nativeBuffApplications=[{id:'grade-initial:206',actorId:'a',actionId:null,timeMs:0,sourceSequencePath:[0],element:element(101008206),randomSample:0}];
  return {generated,bound,state:compileCnNativeLayerState({scenario,binding:b,bound})};
}
const has=(state,timeMs)=>state.hasExecutedElement({entityId:'a',elementId:101008211,timeMs,sourceSequencePath:[timeMs,9]});
it('binds the actual SpecialState instruction, resolves its default element and frees it at the observed End',()=>{
  const {generated,bound,state}=run(operations('H1',100,400));
  expect(generated.unhandled).toEqual([]);expect(bound.unhandled).toEqual([]);
  expect(bound.nativePropertyApplications[0].element).toBe(element(101008211));
  expect(has(state,99)).toBe(false);expect(has(state,101)).toBe(true);expect(has(state,401)).toBe(false);
  expect(state.commands.filter(c=>c.sourceActionId==='H1').map(c=>[c.operation,c.timeMs])).toEqual([['apply',100],['remove',400]]);
  expect(state.journal).toContainEqual(expect.objectContaining({kind:'native-behavior-element-free',elementId:101008211,timeMs:400,applied:true}));
});
it('does not emit the natural Lost event when End frees its tempId',()=>{
  const {state}=run(operations('H1',100,400),6,{watch:true});
  expect(state.unhandled).toEqual([]);
  expect(state.journal.some(row=>row.kind==='native-owner-event-trigger'&&row.elementId===101008194)).toBe(false);
  const positive=run(operations('H1',100,400),6,{watch:true,lostControl:true}).state;
  expect(positive.journal).toContainEqual(expect.objectContaining({kind:'native-owner-event-trigger',elementId:101008194,passed:true}));
});
it('uses the real six-chord marker condition and does not grant the property at zero chords',()=>{
  const {state}=run(operations('H1',100,400),0);
  expect(has(state,200)).toBe(false);expect(state.commands).toEqual([]);
  expect(state.journal).toContainEqual(expect.objectContaining({elementId:101008211,applied:false,condition:expect.objectContaining({value:0})}));
});
it('keeps the newer Cover instance alive when the previous behavior ends',()=>{
  const {state}=run([...operations('H1',100,300),...operations('H2',200,600)]);
  expect(has(state,400)).toBe(true);expect(has(state,601)).toBe(false);
  expect(state.commands.filter(c=>c.operation==='remove').map(c=>c.timeMs)).toEqual([600]);
  expect(state.journal).toContainEqual(expect.objectContaining({applied:false,reason:'superseded-element-expiry'}));
});
it('does not execute rejected Starts and refuses a missing End or a bundled alias substitution',()=>{
  expect(run(operations('H1',100,400,false)).bound.nativePropertyApplications).toEqual([]);
  expect(()=>run(operations('H1',100,400).slice(0,1))).toThrow('observed Start and End');
  const receipts=bindCnProgramElementWindows({scenario,operations:operations('H1',100,400)}).receipts;
  const root=element(101008211),alias={...root,source:{...root.source,assetPath:'bundled-alias'}};
  expect(()=>bindCnActionLayerInjections({scenario,binding:{...binding,receipts,objects:[...raw.objects.filter(o=>o!==root),alias]}})).toThrow('reference mismatch');
});

const xiaoyuProgram=publicXiaoyu.programs.programs.find(p=>p.controlId===10101012&&p.formIndex===0);
const immunityInstruction=xiaoyuProgram.instructions.find(i=>i.behaviorType==='ConfigSpecialStateBehaviorData'&&i.fields.intParam===700000);
const immunityOperations=(...args)=>behaviorOperations(xiaoyuProgram,immunityInstruction,...args);
const publicScenario={...scenario,build:publicXiaoyu.programs.build,sourceSnapshot:{id:publicXiaoyu.sourceSnapshotId},actors:[{id:'a',characterId:101010}],
  actions:['E1','E2'].map(id=>({id,actorId:'a',skillId:10101012}))};
function runPublicWindows(operations,probes=[]){
  const {receipts}=bindCnProgramElementWindows({scenario:publicScenario,operations});
  const b={...binding,receipts,catalog:publicXiaoyu.programs,formulas:publicXiaoyu.formulas,
    objects:[...publicXiaoyu.objects,...new Set(probes.map(probe=>probe.element))],
    nativeLayerState:{...binding.nativeLayerState,sourceSnapshotId:publicXiaoyu.sourceSnapshotId,
      updateClock:{...binding.nativeLayerState.updateClock,sourceSnapshotId:publicXiaoyu.sourceSnapshotId}}};
  const bound=bindCnActionLayerInjections({scenario:publicScenario,binding:b});
  expect(bound.unhandled).toEqual([]);
  bound.nativeBuffApplications.push(...probes);
  const state=compileCnNativeLayerState({scenario:publicScenario,binding:b,bound});
  expect(state.unhandled).toEqual([]);
  return state;
}

it('releases the newer public immunity Buff and all of its children at its own End',()=>{
  const state=runPublicWindows([...immunityOperations('E1',100,400),...immunityOperations('E2',200,600)]);
  const active=timeMs=>[700000,700001,700002,700003].map(elementId=>
    state.hasExecutedElement({entityId:'a',elementId,timeMs,sourceSequencePath:[timeMs,9]}));
  expect(active(99)).toEqual([false,false,false,false]);
  expect(active(101)).toEqual([true,true,true,true]);
  expect(active(401)).toEqual([true,true,true,true]);
  expect(active(601)).toEqual([false,false,false,false]);
  expect(state.journal.filter(row=>row.kind==='native-behavior-element-free').map(row=>[row.actionId,row.elementId,row.timeMs]))
    .toEqual([['E2',700000,600]]);
  expect(state.journal.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===700002).map(row=>row.valueRaw))
    .toEqual([998,998]);
  expect(state.buffCommands.filter(row=>row.effectId.endsWith('ast_700000.asset|0')).map(row=>[row.operation,row.timeMs]))
    .toEqual([['apply',100],['remove',200],['apply',200],['remove',600]]);
});

it('dispels existing control tags and gates new applications in strict source order',()=>{
  // These probe Buffs exercise the receiver's element filter. The fixed Boss
  // scenario itself supplies no incoming attack or control events.
  const marker=(elementConfigId,types)=>{
    const template=publicXiaoyu.objects.find(row=>row.data.fields.elementConfigId===700000);
    return {...template,source:{...template.source,assetPath:`test-filter/${elementConfigId}`},
      data:{...template.data,fields:{...template.data.fields,elementConfigId,types,injectElementDataList:[]}}};
  };
  const control=marker(799991,[55]),bypass=marker(799992,[55,501]),nonDamage=marker(799993,[22]);
  const probe=(id,element,timeMs,phase)=>({id,element,actorId:'a',actionId:null,timeMs,sourceSequencePath:[timeMs,phase],randomSample:0});
  const state=runPublicWindows(immunityOperations('E1',100,400),[
    probe('control-before',control,0,0),probe('control-inside',control,100,2),
    probe('control-exempt',bypass,100,3),probe('non-damage',nonDamage,100,4),
    probe('control-after',control,400,2),
  ]);
  const active=(elementId,timeMs)=>state.hasExecutedElement({entityId:'a',elementId,timeMs,sourceSequencePath:[timeMs,9]});
  expect(active(799991,99)).toBe(true);
  expect(active(799991,100)).toBe(false);
  expect(active(799992,100)).toBe(true);
  expect(active(799993,100)).toBe(true);
  expect(active(799991,400)).toBe(true);
  expect(state.journal.find(row=>row.kind==='native-timed-tag-filter'&&row.elementId===700003))
    .toMatchObject({removedLayers:1,immunityTagIds:[55],dispelExisting:true});
  expect(state.journal.filter(row=>row.kind==='native-timed-element-filtered').map(row=>[row.id,row.filteredByElementId]))
    .toEqual([['control-inside',700003]]);
});
