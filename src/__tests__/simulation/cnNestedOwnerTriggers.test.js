import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

const objects=[...new Map([...source.objects,...source.gradeSource.objects].map(row=>[row.key,row])).values()];
const formulas=[...new Map([...source.formulas,...source.gradeSource.formulas].map(row=>[row.id,{...(row.nativeProgram??row),build:source.bundle.build}])).values()];
const object=id=>objects.find(row=>row.data.fields.elementConfigId===id);
const create=(element=object(112001290),rows=objects)=>createCnActorSourceTrigger({element,objects:rows,formulas,skillLogicRows:source.sourceTables.skillsub_logic});
const event=(id,eventType,timeMs,skillId,elementId)=>({id,eventType,timeMs,skillId,elementId,actorId:'a',actionId:'act',
 sourceSequencePath:[Math.floor(timeMs/20),1],battleTimeSeconds:timeMs/1000});
const run=(events,light=false,rows=objects)=>compileCnNativeLayerState({scenario:{build:source.bundle.build,
 sourceSnapshot:{id:source.roster.sourceSnapshotId},time:{durationMs:23000,fps:60},actors:[{id:'a',characterId:112001}],
 enemy:{id:'e'},actions:[]},binding:{objects:rows,formulas,randomSource:{policy:'seeded-reference',seed:12345},
 nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.roster.sourceSnapshotId,actorIds:['a'],
 actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},
 ...(light?{sourceLight:{policy:'source-native-after-damage-reference',initialClockPolicy:'fresh-zero-interval-reference',targetSeed:12345}}:{}),
 updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.roster.sourceSnapshotId}}},
 bound:{nativeTriggerApplications:[{id:'initial-290',element:rows.find(row=>row.key===object(112001290).key),actorId:'a',actionId:null,
 timeMs:0,sourceSequencePath:[0,0],randomSample:5000,selfHeroGrade:2,sourceHeroGrade:2}],actorElementEvents:events}});
const count=(state,id,timeMs)=>{const parameters=Array(26).fill(0);parameters[12]=id;return state.resolveProperty({
 item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,actorId:'a',timeMs,
 sourceSequencePath:[Math.floor(timeMs/20),3]});};

it('uses the actual BeforeSkill -> finite AfterDamage source graph and accepts either skill or damage-element identity once',()=>{
 const parent=create();expect(parent).not.toBeNull();
 expect(parent.execute(event('wrong-skill',5,100,11200101)).passed).toBe(false);
 expect(parent.execute(event('right-skill',5,200,11200121)).injections.map(row=>row.element.data.fields.elementConfigId)).toEqual([112001278]);
 const child=create(object(112001278));expect(child).not.toBeNull();
 expect(child.execute(event('unrelated-damage',2,220,11200101,112001101)).passed).toBe(false);
 expect(child.execute(event('source-element',2,240,11200101,112001163))).toMatchObject({passed:true,finished:true,count:1});
 expect(child.execute(event('second-hit',2,260,11200121,112001163))).toMatchObject({passed:false,reason:'count'});
});

it('keeps unsupported nested handlers and child disposal semantics unimplemented',()=>{
 for(const change of [row=>{row.data.fields.triggerParam1=44;},row=>{row.data.fields.deleteChildElement=true;},
  row=>{row.data.fields.duration=-1;},row=>{row.data.fields.triggerEffectList[0].fields.bParam1=true;}]){
  const rows=structuredClone(objects),child=rows.find(row=>row.key===object(112001278).key);change(child);
  expect(create(rows.find(row=>row.key===object(112001290).key),rows)).toBeNull();
 }
});

for(const light of [false,true])it(`registers nested listeners in the original dispatcher, stacks at most three and expires owned properties (light=${light})`,()=>{
 const events=[];
 for(const [index,time]of [1000,2000,3000,4000].entries())events.push(
  event(`start-${index}`,5,time,11200121),
  event(`hit-${index}`,2,time+120,index===2?11200101:11200121,112001163),
  event(`repeat-${index}`,2,time+140,11200121,112001163));
 const state=run(events,light);expect(state.unhandled).toEqual([]);
 expect(count(state,112001288,1100)).toBe(0);
 expect([1200,2200,3200,4200].map(time=>count(state,112001288,time))).toEqual([1,2,3,3]);
 expect(count(state,112001288,20000)).toBe(0);
 for(const id of [112001277,112001289]){
  expect(count(state,id,4200)).toBe(3);expect(count(state,id,20000)).toBe(0);
 }
 const hits=state.journal.filter(row=>row.kind==='native-owner-event-trigger'&&row.elementId===112001278&&row.passed);
 expect(hits.map(row=>row.timeMs)).toEqual([1120,2120,3120,4120]);
});

it('does not gain a Buff from an unrelated skill, a miss or damage after the two-second listener has expired',()=>{
 const state=run([event('unrelated-start',5,200,11200101),event('unarmed-hit',2,300,11200121,112001163),
  event('start-but-miss',5,1000,11200121),event('unrelated-hit',2,1100,11200101,112001101),
  event('too-late',2,3040,11200121,112001163),event('new-start',5,4000,11200112),event('new-hit',2,4120,11200112,112001163)]);
 expect(state.unhandled).toEqual([]);expect(count(state,112001288,3900)).toBe(0);expect(count(state,112001288,4200)).toBe(1);
});

it('refreshes an unconsumed listener without letting its old expiry close the new window',()=>{
 const state=run([event('first-start',5,1000,11200121),event('new-start',5,2000,11200112),event('late-in-new-window',2,3500,11200112,112001163)]);
 expect(state.unhandled).toEqual([]);expect(count(state,112001288,3400)).toBe(0);expect(count(state,112001288,3600)).toBe(1);
 expect(state.journal.filter(row=>row.kind==='native-owner-event-trigger'&&row.elementId===112001278&&row.passed).map(row=>row.timeMs)).toEqual([3500]);
});
