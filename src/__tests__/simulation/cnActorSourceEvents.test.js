import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import kat from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {resolveCnShieldCapacity} from '../../simulation/mechanics/cnActorHpReactions';
const objects=[...new Map([...source.objects,...source.gradeSource.objects].map(object=>[object.key,object])).values()];
const formulas=[...new Map([...source.formulas,...source.gradeSource.formulas].map(formula=>[formula.id,{...(formula.nativeProgram??formula),build:source.bundle.build}])).values()];
const object=id=>objects.find(object=>object.data.fields.elementConfigId===id);
const scenario={build:'2160028',sourceSnapshot:{id:source.roster.sourceSnapshotId},time:{durationMs:2000,fps:60},
 actors:[{id:'a',characterId:111001}],enemy:{id:'e'},actions:[{id:'act',actorId:'a',skillId:11100105,type:'skill',startMs:0,endMs:2000}]};
const binding={objects,formulas,randomSource:{policy:'seeded-reference',seed:12345},nativeLayerState:{
 policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.roster.sourceSnapshotId,actorIds:['a'],
 actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},
 updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.roster.sourceSnapshotId}}};
const event=(id,timeMs=0)=>({id:`element-${id}-${timeMs}`,element:object(id),actorId:'a',actionId:'act',timeMs,
 sourceSequencePath:[Math.floor(timeMs/20),1],randomSample:5000});
const query=(state,id,timeMs)=>{const parameters=Array(26).fill(0);parameters[12]=id;return state.resolveProperty({
 item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,actorId:'a',timeMs,sourceSequencePath:[Math.floor(timeMs/20),3]});};
it('binds the actual Luluka AfterSkill listener and its single-layer original-slot cleanup only to the matching skill',()=>{
 const element=luluka.objects.find(object=>object.data.fields.elementConfigId===108002285);
 const runtime=createCnActorSourceTrigger({element,objects:luluka.objects,ownerSkillReference:true});
 expect(runtime).not.toBeNull();
 const event={id:'actual-water-pillar-stop',eventType:6,skillId:10800242,battleTimeSeconds:2,sourceSequencePath:[100,2,0]};
 expect(runtime.execute({...event,skillId:10800210})).toMatchObject({passed:false,reason:'condition'});
 expect(runtime.execute(event).injections.map(row=>row.element.data.fields.elementConfigId)).toEqual([108002286]);
 expect(runtime.execute({...event,battleTimeSeconds:2.01})).toMatchObject({passed:false,reason:'cooldown'});
});
it('matches Luluka grade-two cleanup by the actual slot OR source skill Tag and preserves its event counter',()=>{
 const element=luluka.objects.find(object=>object.data.fields.elementConfigId===108002276);
 const runtime=createCnActorSourceTrigger({element,objects:luluka.objects,skillLogicRows:luluka.sourceTables.skillsub_logic,ownerSkillReference:true});
 expect(runtime).not.toBeNull();
 const event={id:'water-pillar-stop',eventType:6,skillId:10800242,skillSlot:1,battleTimeSeconds:2,sourceSequencePath:[100,2,0]};
 expect(runtime.execute(event).injections.map(row=>row.element.data.fields.elementConfigId)).toEqual([108002277]);
 expect(runtime.execute({...event,id:'heavy-slot-stop',skillId:10800201,skillSlot:2,battleTimeSeconds:2.2}).passed).toBe(true);
 expect(runtime.execute({...event,id:'ordinary-normal-stop',skillId:10800201,skillSlot:1,battleTimeSeconds:2.4}))
   .toMatchObject({passed:false,reason:'condition'});
 expect(runtime.execute({...event,id:'backup-normal-stop',skillId:10800202,skillSlot:0,battleTimeSeconds:2.6}))
   .toMatchObject({passed:false,reason:'condition'});
 expect(()=>runtime.execute({...event,id:'missing-slot',skillId:10800202,skillSlot:undefined,battleTimeSeconds:2.8})).toThrow('技能槽');
 expect(runtime.snapshot()).toMatchObject({count:2,maximum:999});
});
it('uses source event 10/12 and the exact element-id operand to apply and remove the real 222 property',()=>{
 const state=compileCnNativeLayerState({scenario,binding,bound:{nativeTriggerApplications:[event(111001562),event(111001564)],
  actorElementEvents:[{...event(111001561,100),id:'native-acquired-561',elementId:111001561,eventType:10},
   {...event(111001561,300),id:'native-lost-561',elementId:111001561,eventType:12}]}});
 expect(query(state,111001563,200)).toBe(1);expect(query(state,111001563,400)).toBe(0);
 expect(state.journal.filter(row=>row.kind==='native-property-layer-injection')).toMatchObject([{attributeId:222,valueRaw:2000}]);
 expect(state.unhandled).toEqual([]);
});
it('disposes parent-owned listeners while leaving their independently injected property intact',()=>{
 const root={...event(111001571),id:'grade-initial:571',actionId:null,propertyChildSamples:{'injectElementDataList:0':5000,
  'injectElementDataList:1':5000,'injectElementDataList:2':5000}};
 const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[root],actorElementEvents:[
  {...event(111001561,100),id:'acquired-before-parent-remove',elementId:111001561,eventType:10},
  {...event(111001561,300),id:'lost-after-parent-remove',elementId:111001561,eventType:12}]},baseCommands:[{
   id:'source-parent-remove',effectId:`cn-native-counter:${object(111001571).key}`,operation:'remove',targetKind:'actor',targetId:'a',
   sourceActionId:'act',sourceActorId:'a',timeMs:200,sourceSequencePath:[10,0],modifiers:[],stackDelta:0,stackMode:'replace',
   sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,sourceIdentity:{asset:'declared-source-removal',localId:'0'}}]});
 expect(query(state,111001563,400)).toBe(1);
 expect(state.journal.some(row=>row.elementId===111001564&&row.passed)).toBe(false);
});
it('removes the specified Cover trigger listener from future source events without deleting its independent child property',()=>{
 const build=disabled=>{
  const trigger=structuredClone(object(111001564)),clear=structuredClone(kat.objects.find(row=>row.data.fields.elementConfigId===108005113));
  const ref=element=>({assetPath:element.source.assetPath,localId:element.source.localId,null:false});
  trigger.data.fields.triggerEffectList[0].fields.targetElementUID=ref(clear);
  clear.data.fields.elementDataList=[ref(object(111001562))];
  const changed=[...objects.filter(row=>row.key!==trigger.key),trigger,clear];
  return compileCnNativeLayerState({scenario,binding:{...binding,objects:changed},bound:{nativeTriggerApplications:[event(111001562),
   {...event(111001564),element:trigger}],actorElementEvents:[
    {...event(111001561,100),id:'gain-before-dispel',elementId:111001561,eventType:10},
    ...(!disabled?[{...event(111001561,200),id:'loss-dispels-listener',elementId:111001561,eventType:12}]:[]),
    {...event(111001561,400),id:'gain-after-dispel',elementId:111001561,eventType:10}]}});
 };
 const actual=build(false),disabled=build(true);
 const applications=state=>state.journal.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===111001563);
 expect(actual.journal.find(row=>row.kind==='native-source-listener-dispel')).toMatchObject({elementId:111001562,removed:{actor:true}});
 expect(applications(actual)).toHaveLength(1);expect(applications(disabled)).toHaveLength(2);
 expect(query(actual,111001563,600)).toBe(1);
 expect(actual.unhandled).toEqual([]);
});
it('keeps the native source cooldown and rejects missing shield-property values',()=>{
 const runtime=createCnActorSourceTrigger({element:object(111001560),objects});
 const native=(id,timeMs)=>({id,eventType:2,actorId:'a',actionId:'act',skillId:11100105,timeMs,battleTimeSeconds:timeMs/1000,sourceSequencePath:[timeMs,1]});
 expect(runtime.execute(native('first',100))).toMatchObject({passed:true,count:1});
 expect(runtime.execute(native('early',10000))).toMatchObject({passed:false,reason:'cooldown'});
 expect(runtime.execute(native('ready',10120))).toMatchObject({passed:true,count:2});
 expect(()=>resolveCnShieldCapacity({capacity:100,propertyValues:{122:0,123:0}})).toThrow('124');
 expect(resolveCnShieldCapacity({capacity:100.9,propertyValues:{122:0,123:0,124:0}}).amount).toBe(100);
});
