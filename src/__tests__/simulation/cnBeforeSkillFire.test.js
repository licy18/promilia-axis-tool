import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-before-skill-fire-2451868.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {compileCnSimpleMarkAcquisitions} from '../../simulation/mechanics/cnMarkEventCompiler';
import {createCnBeforeSkillMarkTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {compileCnCounterDispels} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnSkillIndexState} from '../../simulation/mechanics/cnSkillIndexState';

const fire=source.objects.find(object=>object.data.fields.elementConfigId===150);
const roots=source.objects.filter(object=>object.source.type==='ConfigTTriggerElementParams');
const action=(id,startMs,controlId=10300241)=>({id,type:'skill',actorId:'a',startMs,endMs:startMs+100,source:{controlId,skill:{subSkillId:controlId}}});
const run=(actions,grade=0)=>{
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:20000},actors:[{id:'a',characterId:103002}],actions,enemy:{id:'e'}};
  const binding={objects:source.objects,formulas:source.formulas,simpleCommonAcquisition:true,skillLogicRows:source.logicRows,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a'],initialFireCount:0,
      updateClock:{stepMs:20}}};
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeTriggerApplications:roots.map((element,i)=>({
    id:`startup:${i}`,actorId:'a',actionId:null,timeMs:0,sourceSequencePath:[0,0,0,i],sourceKey:element.key,element,
    selfHeroGrade:grade,sourceHeroGrade:grade,randomSample:5000}))}});
  const ledger=compileCnSimpleMarkAcquisitions({scenario,gains:state.commonMarkGains,binding:{policy:'source-admitted-before-first-decay-reference',initialFireCount:0}});
  return {state,ledger};
};
it('uses the source skill tags, first admission and six-second cooldown in an actual source event stream',()=>{
  const {state,ledger}=run([action('normal',0,10300201),action('first',300),action('early',6280),action('ready',6300)]);
  expect(state.unhandled).toEqual([]);
  expect(ledger.journal.map(({actionId,before,after})=>({actionId,before,after}))).toEqual([
    {actionId:'first',before:0,after:1},{actionId:'ready',before:1,after:2}]);
  expect(state.journal.filter(event=>event.kind==='native-before-skill-trigger').map(event=>event.reason??'passed'))
    .toEqual(['condition','passed','cooldown','passed']);
  const parameters=Array(26).fill(0);parameters[12]=150;
  const query=timeMs=>state.resolveProperty({item:{elementType:1,targetType:1,prefix:1,isFilter:0,typeInt:-1,customInt:-12},
    parameters,actorId:'a',timeMs,sourceSequencePath:[9999]});
  expect(query(299)).toBe(0);expect(query(301)).toBe(1);expect(query(6301)).toBe(2);
});
it('selects the unlocked two-stack source listener and shares the native five-stack cap',()=>{
  const {state,ledger}=run([0,8000,16000].map((time,index)=>action(`heavy:${index}`,time)),1);
  expect(state.unhandled).toEqual([]);
  expect(ledger.journal.map(event=>event.after)).toEqual([1,2,3,4,5,5]);
  expect(state.journal.filter(event=>event.kind==='native-before-skill-trigger').every(event=>event.elementId===103002407)).toBe(true);
});
it('does not replace unimplemented payloads with fire gains or bypass native trigger counters',()=>{
  const root=structuredClone(roots[0]);root.data.fields.triggerCounter=1;
  const trigger=createCnBeforeSkillMarkTrigger({element:root,objects:source.objects});
  const event={id:'heavy',actorId:'a',actionId:'heavy',timeMs:0,battleTimeSeconds:0,skillTags:[2],sourceSequencePath:[0,1]};
  expect(trigger.execute(event)).toMatchObject({passed:true,triggerCount:1,gains:[{sourceIdentity:fire.source}]});
  expect(trigger.execute({...event,timeMs:10000,battleTimeSeconds:10})).toMatchObject({passed:false,reason:'counter-complete'});
  root.data.fields.triggerEffectList[0].fields.param1=1;
  expect(createCnBeforeSkillMarkTrigger({element:root,objects:source.objects})).toBeNull();
});
it('uses the actual removal count independently of the lifetime formula and consumes only one ammunition layer',()=>{
  const element=id=>source.objects.find(object=>object.data.fields.elementConfigId===id);
  const targets=[103002047,103002087,103002411,103002412].map(element);
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:1000},actors:[{id:'a',characterId:103002}],
    actions:[action('heavy',0)],enemy:{id:'e'}};
  const dispel={id:'cleanup',build:'2160028',admitted:true,actorId:'a',actionId:'heavy',timeMs:200,sourceSequencePath:[10,1],element:element(103002049),targets};
  const application=(id,timeMs,path)=>({id:`element:${id}`,element:element(id),actorId:'a',actionId:'heavy',timeMs,
    sourceSequencePath:path,selfHeroGrade:0,sourceHeroGrade:0,randomSample:5000});
  const state=compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a']}},
    bound:{nativeDispelApplications:[dispel],events:[{...application(103002048,100,[5,1]),build:'2160028',targets,formulas:source.formulas}]}});
  const parameters=Array(26).fill(0);parameters[12]=103002047;
  const query=timeMs=>state.resolveProperty({item:{elementType:1,targetType:1,prefix:1,isFilter:0,typeInt:-1,customInt:-12},
    parameters,actorId:'a',timeMs,sourceSequencePath:[9999]});
  expect(query(199)).toBe(12);expect(query(201)).toBe(11);
  expect(state.journal.filter(event=>event.kind==='native-single-layer-dispel'&&event.elementId===103002047))
    .toMatchObject([{before:12,after:11,amount:1,sourceDispelCount:1}]);
});
it('removes the previous Cover switch before its timer can erase a later shooting stage',()=>{
  const element=id=>source.objects.find(object=>object.data.fields.elementConfigId===id);
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:6000},actors:[{id:'a',characterId:source.hero.id,source:{character:source.hero}}],
    actions:[action('shoot',0)],enemy:{id:'e'}};
  const event=(id,timeMs,path)=>({id:`${id}:${timeMs}`,build:'2160028',actorId:'a',actionId:'shoot',timeMs,sourceSequencePath:path,
    operation:'apply',admitted:true,skillAvailable:true,element:element(id)});
  const clear={...event(103002231,100,[5,1]),targets:[element(103002208),element(103002209)]};
  const dispel=compileCnCounterDispels({scenario,events:[clear]});
  const state=compileCnSkillIndexState({scenario,events:[event(103002208,0,[0,1]),...dispel.skillIndexResets,event(103002210,160,[8,1])],
    timers:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId}});
  expect(state.resolve({actorId:'a',skillId:10300201,timeMs:4100,sourceSequencePath:[9999]})).toBe(element(103002210).data.fields.subSkillIndex);
  expect(state.journal.some(event=>event.operation==='expire-source'&&event.sourceKey===element(103002208).key&&event.applied)).toBe(false);
});
