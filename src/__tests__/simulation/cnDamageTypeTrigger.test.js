import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import giselle from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {compileCnNativeActorPropertyInjection} from '../../simulation/mechanics/cnActorPropertyEffects';
import {evaluateCnNativeFormula} from '../../simulation/mechanics/cnNativeFormula';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const objects=[...new Map([...source.objects,...source.gradeSource.objects].map(row=>[row.key,row])).values()];
const formulas=[...new Map([...source.formulas,...source.gradeSource.formulas].map(row=>[row.id,{...(row.nativeProgram??row),build:source.bundle.build}])).values()];
const object=id=>objects.find(row=>row.data.fields.elementConfigId===id);
const create=(rows=objects,programs=formulas)=>createCnActorSourceTrigger({element:rows.find(row=>row.key===object(199003409).key),objects:rows,formulas:programs,actorDamageReference:true});
const event=(extra={})=>({id:'actual-earth-overlimit',eventType:2,tags:[22,33,43,307],elementId:697,damageType:10,damageElementalType:3,
 battleTimeSeconds:1,sourceSequencePath:[50,2],...extra});

it('matches the actual damage payload AND the overlimit tag, using the native damage wildcard',()=>{
 const runtime=create();expect(runtime).not.toBeNull();
 expect(runtime.execute(event()).injections).toEqual([expect.objectContaining({effectTargetType:15,element:object(199003410)})]);
 expect(runtime.execute(event({id:'another-native-type',damageType:2})).passed).toBe(true);
 for(const extra of [{damageElementalType:1},{damageElementalType:2},{tags:[22,33,41]},{eventType:44}])expect(runtime.execute(event(extra)).passed).toBe(false);
});

it('does not replace missing damage metadata with the character element or an invented zero',()=>{
 const runtime=create();expect(runtime).not.toBeNull();
 expect(()=>runtime.execute(event({damageElementalType:undefined,characterElement:3}))).toThrow('实际伤害类型和元素');
 expect(()=>runtime.execute(event({damageType:undefined}))).toThrow('实际伤害类型和元素');
});

it('keeps an unbound HP-selector chance unsupported while accepting the actual Self marker condition',()=>{
 expect(create()).not.toBeNull();const programs=structuredClone(formulas),chance=programs.find(row=>row.id===102100);
 chance.formula[0].typeInt=-2;expect(create(objects,programs)).toBeNull();
});

it('uses Giselle Target Vitals existence and one actual AfterDamage event to grant the independent all-hero critical-damage property',()=>{
 const trigger=createCnActorSourceTrigger({element:giselle.objects.find(row=>row.data.fields.elementConfigId===112001271),
  objects:giselle.objects,formulas:giselle.formulas.map(row=>row.nativeProgram??row),actorDamageReference:true});
 expect(trigger).not.toBeNull();
 expect(()=>trigger.execute(event())).toThrow('实际目标状态');
 expect(trigger.execute(event({hasTargetElement:()=>false}))).toMatchObject({passed:false,reason:'condition'});
 expect(trigger.snapshot().count).toBe(0);
 const seen=[],result=trigger.execute(event({hasTargetElement:id=>{seen.push(id);return id===40;}}));
 expect(seen).toEqual([40]);expect(result).toMatchObject({passed:true,count:1,finished:true});
 expect(result.injections).toEqual([expect.objectContaining({effectTargetType:15,element:expect.objectContaining({
  data:expect.objectContaining({fields:expect.objectContaining({elementConfigId:112001272,attributeID:expect.objectContaining({rawValue:8}),
   combineType:expect.objectContaining({rawValue:1}),time:15000})})})})]);
 expect(trigger.execute(event({id:'later-hit',hasTargetElement:()=>true})).passed).toBe(false);
});

const scenario={build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:30000,fps:60},
 actors:[{id:'nono',characterId:199003},{id:'ally',characterId:112002}],enemy:{id:'e'},actions:[]};
const clock={policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId};
const state=()=>compileCnNativeLayerState({scenario,binding:{objects,formulas,gradeByActor:{nono:6,ally:0},
 randomSource:{policy:'seeded-reference',seed:12345},nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,
 actorIds:['nono','ally'],actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:clock}},bound:{nativeBuffApplications:[{
 id:'grade-initial:nono:408',element:object(199003408),actorId:'nono',actionId:null,timeMs:0,sourceSequencePath:[0,0],randomSample:5000,
 propertyChildSamples:{'injectElementDataList:0':5000},selfHeroGrade:6,sourceHeroGrade:6}]}});
it('registers the actual grade marker and preserves caster Self when the property recipient is a different zero-grade ally',()=>{
 const native=state();expect(native.unhandled).toEqual([]);expect(native.actorDamageListeners).toHaveLength(1);
 const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:[...native.commands,...native.buffCommands]});
 const params=Array(26).fill(0);params[12]=199003408;
 const query=actorId=>native.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters:params,
  actorId,timeMs:1000,sourceSequencePath:[50,2],effectTimeline:timeline});
 expect(query('nono')).toBe(1);expect(query('ally')).toBe(0);
 const propertyEvent={id:'after-real-hp',actorId:'nono',selfEntityId:'nono',sourceEntityId:'nono',targetEntityId:'ally',
  actionId:null,timeMs:1000,sourceSequencePath:[50,3],targetRandomSamples:{0:5000}};
 const result=compileCnNativeActorPropertyInjection({scenario,event:propertyEvent,element:object(199003410),layerCount:1,index:0,clock,effectTimeline:timeline,
  evaluate:(id,parameters)=>evaluateCnNativeFormula({program:formulas.find(row=>row.id===id),parameters,
   resolveProperty:item=>native.resolveProperty({item,event:propertyEvent,parameters,actorId:'ally',effectTimeline:timeline})})});
 expect(result.journal.admission.admitted).toBe(true);expect(result.command).toMatchObject({sourceActorId:'nono',targetId:'ally',modifiers:[{attributeId:1,bucket:'dynamicPercent',valueRaw:500}]});
});

it('reads the actual post-HP timeline when a source marker has been removed rather than an old preparation snapshot',()=>{
 const native=state();expect(native.unhandled).toEqual([]);
 const root=native.buffCommands.find(row=>row.effectId===`cn-native-counter:${object(199003408).key}`);
 const timeline=createEffectRuntimeTimeline({scenario,generatedCommands:[...native.commands,...native.buffCommands,
  {...root,id:'actual-marker-removed',operation:'remove',timeMs:500,sourceSequencePath:[25,2],stackDelta:0}]});
 const params=Array(26).fill(0);params[12]=199003408;
 const count=native.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters:params,
  actorId:'nono',timeMs:1000,sourceSequencePath:[50,2],effectTimeline:timeline});
 expect(count).toBe(0);expect(resolveActiveEffectsAt(timeline,1000,{targetKind:'actor',targetId:'nono'}).some(row=>row.effectId===root.effectId)).toBe(false);
});

it('checks three-stack cap, refresh and superseded expiry through controlled property applications in the original native queue',()=>{
 const binding={objects,formulas,gradeByActor:{nono:6,ally:0},randomSource:{policy:'seeded-reference',seed:12345},
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['nono','ally'],
   actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:clock}};
 const root={id:'grade-initial:nono:408',element:object(199003408),actorId:'nono',actionId:null,timeMs:0,sourceSequencePath:[0,0],
  randomSample:5000,propertyChildSamples:{'injectElementDataList:0':5000},selfHeroGrade:6,sourceHeroGrade:6};
 const applications=[1000,2000,3000,4000].map(timeMs=>({id:`controlled-property-${timeMs}`,element:object(199003410),actorId:'nono',
  targetEntityId:'ally',selfEntityId:'nono',sourceEntityId:'nono',actionId:null,timeMs,sourceSequencePath:[timeMs/20,2],randomSample:5000}));
 const native=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[root],nativePropertyApplications:applications}});
 expect(native.unhandled).toEqual([]);const parameters=Array(26).fill(0);parameters[12]=199003410;
 const count=timeMs=>native.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,
  actorId:'ally',timeMs,sourceSequencePath:[Math.floor(timeMs/20),3]});
 expect([1100,2100,3100,4100,27000,28100].map(count)).toEqual([1,2,3,3,3,0]);
});
