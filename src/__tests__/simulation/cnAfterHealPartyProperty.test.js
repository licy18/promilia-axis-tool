import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import cold from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {supportsCnNativeActorPropertySource} from '../../simulation/mechanics/cnActorPropertyEffects';

const objects=[...new Map([...source.objects,...source.gradeSource.objects].map(row=>[row.key,row])).values()];
const formulas=[...new Map([...source.formulas,...source.gradeSource.formulas].map(row=>[row.id,{...(row.nativeProgram??row),build:source.bundle.build}])).values()];
const object=id=>objects.find(row=>row.data.fields.elementConfigId===id);
const create=()=>createCnActorSourceTrigger({element:object(112002410),objects,formulas,ownerHealReference:true});
const event=(id,timeMs,eventType=44)=>({id,eventType,timeMs,battleTimeSeconds:timeMs/1000,sourceSequencePath:[Math.floor(timeMs/20),1]});
const heal=(id,timeMs,targetEntityId='b',actorId='a')=>({...event(id,timeMs),actorId,targetEntityId,actionId:'heal',element:object(112002041),randomSample:5000});
const run=(heals,rows=objects,layers=[])=>compileCnNativeLayerState({scenario:{build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},
 time:{durationMs:30000,fps:60},enemy:{id:'e'},actors:[{id:'a',characterId:112002,initialHp:100},{id:'b',characterId:101008,initialHp:100},
 {id:'c',characterId:101010,initialHp:100}],actions:[{id:'layers',actorId:'a',type:'skill',startMs:0,endMs:30000}]},binding:{objects:rows,formulas,nativeActorHealing:true,
 randomSource:{policy:'seeded-reference',seed:12345},gradeByActor:{a:4,b:0,c:6},nativeLayerState:{
 policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a','b','c'],
 actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},
 updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId}}},bound:{
 nativeBuffApplications:[{id:'grade-initial:402',element:object(112002402),actorId:'a',actionId:null,timeMs:0,
 sourceSequencePath:[0,0],randomSample:5000,propertyChildSamples:{'injectElementDataList:0':5000},selfHeroGrade:4,sourceHeroGrade:4}],
 nativeHealingApplications:heals,events:layers}});
const count=(state,actorId,timeMs)=>{const parameters=Array(26).fill(0);parameters[12]=112002411;return state.resolveProperty({
 item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,actorId,timeMs,
 sourceSequencePath:[Math.floor(timeMs/20),3]});};

it('keeps the actual zero stack limit without discarding the initial injected layer count',()=>{
 expect(object(112002411).data.fields.combineNumber).toBe(0);
 expect(supportsCnNativeActorPropertySource(object(112002411))).toBe(true);
 expect(supportsCnNativeActorPropertySource(object(112002411),2)).toBe(true);
});

it('uses AfterHeal 44 with the source empty AND and 17ms cooldown, independently of a received-heal notification',()=>{
 expect(createCnActorSourceTrigger({element:object(112002410),objects,formulas})).toBeNull();
 const trigger=create();expect(trigger).not.toBeNull();expect(trigger.ownerHeal).toBe(true);
 expect(trigger.execute(event('received',0,17))).toMatchObject({passed:false,reason:'event-type'});
 const result=trigger.execute({...event('healed',0),appliedHealing:0});expect(result.passed).toBe(true);
 expect(result.injections).toEqual([expect.objectContaining({effectTargetType:15,element:object(112002411)})]);
 expect(trigger.execute(event('same-frame-target',0))).toMatchObject({passed:false,reason:'cooldown'});
 expect(trigger.execute(event('before-cooldown',16))).toMatchObject({passed:false,reason:'cooldown'});
 expect(trigger.execute(event('at-cooldown',17))).toMatchObject({passed:true,count:2});
});

it('emits healer then receiver events and shares the source cooldown across real party recipients',()=>{
 // Independent recipient executions are siblings, as in the actual AllHero
 // binder. A parent/descendant path would put the second execution inside
 // the first execution's post-HP notification branch.
 const state=run([{...heal('a-to-b',20),sourceSequencePath:[1,1,0]},
  {...heal('a-to-c',20,'c'),sourceSequencePath:[1,1,1]}]);
 expect(state.unhandled).toEqual([]);expect(state.healingApplications).toHaveLength(2);
 const notices=state.journal.filter(row=>['native-after-heal-event','native-receive-heal-event'].includes(row.kind));
 expect(notices.map(row=>[row.eventType,row.actorId])).toEqual([[44,'a'],[17,'b'],[44,'a'],[17,'c']]);
 const changes=state.journal.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===112002411);
 expect(changes.map(row=>row.targetEntityId)).toEqual(['a','b','c']);expect(changes.every(row=>row.actorId==='a'&&row.valueRaw===1000)).toBe(true);
 for(const id of ['a','b','c'])expect(count(state,id,40)).toBe(1);
});

it('refreshes a single layer for 24 seconds and ignores the superseded expiry',()=>{
 const state=run([heal('first',20),heal('refresh',40)]);expect(state.unhandled).toEqual([]);
 for(const id of ['a','b','c']){expect(count(state,id,60)).toBe(1);expect(count(state,id,24030)).toBe(1);expect(count(state,id,24100)).toBe(0);}
 const applications=state.commands.filter(row=>row.operation==='apply'&&row.sourceIdentity?.asset===object(112002411).source.assetPath);
 expect(applications).toHaveLength(6);expect(applications.every(row=>row.maxStacks===1&&row.sourceActorId==='a')).toBe(true);
});

it('does not treat a teammate healing the listener owner as the owner performing a heal',()=>{
 const state=run([heal('b-heals-a',20,'a','b')]);expect(state.unhandled).toEqual([]);
 expect(state.journal.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===112002411)).toEqual([]);
 for(const id of ['a','b','c'])expect(count(state,id,40)).toBe(0);
});

it('does not emit successful heal notifications when the actual child probability rejects execution',()=>{
 const rows=structuredClone(objects),element=rows.find(row=>row.key===object(112002041).key);
 element.data.fields.formulaParams.fields.formulaParamValues[6]=0;
 const state=run([{...heal('failed',20),element}],rows);expect(state.healingApplications).toEqual([]);
 expect(state.journal.some(row=>['native-after-heal-event','native-receive-heal-event'].includes(row.kind))).toBe(false);
});

it('preserves an initial injected count above the limit and only prevents later growth in the actual native queue',()=>{
 // Explicitly retargeted source fixture: the real LayerControl shape injects
 // three layers into 411 to exercise generic native first-injection semantics.
 for(const limit of [0,2]){
  const rows=structuredClone(objects),property=rows.find(row=>row.key===object(112002411).key);property.data.fields.combineNumber=limit;
  const layer=structuredClone([...cold.objects,...cold.gradeSource.objects].find(row=>row.data.fields.elementConfigId===101003204));
  layer.data.fields.injectElementDataList=[{assetPath:property.source.assetPath,localId:property.source.localId,null:false}];rows.push(layer);
  const events=[100,200].map(timeMs=>({id:`layers-${timeMs}`,build:'2160028',element:layer,targets:[property],formulas,
   actorId:'a',actionId:'layers',timeMs,sourceSequencePath:[timeMs/20,1],selfHeroGrade:4,sourceHeroGrade:4,
   randomSample:5000,targetRandomSamples:{0:5000}}));
  const state=run([],rows,events);expect(state.unhandled).toEqual([]);
  expect(count(state,'a',120)).toBe(3);expect(count(state,'a',220)).toBe(3);
 }
});
