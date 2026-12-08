import {it,expect} from 'vitest';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import star from '../../data/generated/cn-character-sources/cnCharacterSource_199002.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const immutable=source=>createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,
 s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
function run({neutral=false,exitMs=8000,beforeBirth=false,replace=false}={}){
 const source=structuredClone(star);
 if(neutral){const f=source.objects.find(o=>o.data.fields.elementConfigId===199002266).data.fields;
  f.formulaParams.fields.formulaParamValues[0]=0;f.functionParams[0]=0;
  for(const row of source.sourceTables.skillsub_ele_value)if(row.elementId===199002266)
   row.valueParam=row.valueParam.split('|').map(v=>v.startsWith('1#')?'1#0':v).join('|');}
 const sources=[lan,source,misa].map(immutable),swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
 const skill=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:101014,skillId,startMs});
 const actions=beforeBirth?[swap('star-out',199002,101014,0),skill('E',10101412,5000),swap('lan-out',101014,107002,11000)]:[
  skill('E',10101412,0),swap('to-star',101014,199002,6000),swap('star-out',199002,107002,exitMs),
  ...(replace?[swap('back',107002,101014,12000),skill('Q',10101413,15000)]:[])];
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:49000,
  teamSlots:[{characterId:101014},{characterId:199002},{characterId:107002}],
  ...(beforeBirth?{initialActorId:'actor-199002'}:{}),baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100},actions},sources));
 return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
const received=r=>r.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===199002266);
const hp=(r,id)=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.hitKey.startsWith(id+':'));
it('adds to a live Item panel, keeps its birth inheritance and clears owned properties at actual release',()=>{
 const actual=run(),zero=run({neutral:true}),item=actual.summonedItems[0],control=zero.summonedItems[0];
 expect(item.attributeSnapshot).toEqual(control.attributeSnapshot);
 expect(received(actual).find(e=>e.targetEntityId===item.instanceId)).toMatchObject({valueRaw:1400,levelBinding:{effectiveLevel:4},timeMs:8740});
 expect(received(actual).some(e=>e.targetEntityId==='actor-101014')).toBe(false);
 expect(item).toMatchObject({destroyedAtMs:21100,releasedAtMs:21260});
 expect(actual.effects.layers.find(e=>e.kind==='native-owned-property-remove'&&e.elementId===199002266&&e.targetEntityId===item.instanceId))
  .toMatchObject({timeMs:21260,sourcePolicy:'source-native-item-release-reference'});
 const byId=new Map(hp(zero,item.instanceId).map(h=>[h.hitKey,h]));
 expect(hp(actual,item.instanceId).some(h=>h.timeMs>8740&&h.delta>byId.get(h.hitKey)?.delta)).toBe(true);
 expect(hp(actual,item.instanceId).filter(h=>h.timeMs<8740)).toEqual(hp(zero,item.instanceId).filter(h=>h.timeMs<8740));
 expect(actual.pendingDamageActions).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
},60000);
it('receives during the real death skill but never after the instance has released',()=>{
 const tail=run({exitMs:20380}),late=run({exitMs:24000}),item=tail.summonedItems[0];
 const property=received(tail).find(e=>e.targetEntityId===item.instanceId);
 expect(property.timeMs).toBe(21120);expect(property.timeMs).toBeGreaterThan(item.destroyedAtMs);expect(property.timeMs).toBeLessThan(item.releasedAtMs);
 expect(received(late).some(e=>late.summonedItems.some(item=>item.instanceId===e.targetEntityId))).toBe(false);
},60000);
it('does not directly buff an unborn Item while preserving the actual Owner buff inherited at birth',()=>{
 const r=run({beforeBirth:true}),item=r.summonedItems[0];
 expect(r.effects.layers.find(e=>e.kind==='native-friendly-overlap').targetEntityInstanceIds).toBeUndefined();
 expect(received(r).some(e=>e.targetEntityId===item.instanceId)).toBe(false);
 expect(item.attributeSnapshot.modifiers.some(m=>m.attributeId===1&&m.valueRaw===1400)).toBe(true);
 expect(item.timeMs).toBeGreaterThan(740);expect(r.pendingDamageActions).toEqual([]);
},60000);
it('cleans the replaced receiver after its death skill without removing the next Item birth inheritance',()=>{
 const r=run({replace:true}),old=r.summonedItems.find(i=>i.actionId==='E'),next=r.summonedItems.find(i=>i.actionId==='Q');
 expect(old.destructionReason).toBe('source-capacity');expect(old.releasedAtMs).toBeGreaterThan(old.destroyedAtMs);
 expect(r.effects.layers.find(e=>e.kind==='native-owned-property-remove'&&e.targetEntityId===old.instanceId&&e.elementId===199002266)?.timeMs).toBe(old.releasedAtMs);
 expect(received(r).some(e=>e.targetEntityId===next.instanceId)).toBe(false);
 expect(next.attributeSnapshot.modifiers.some(m=>m.attributeId===1&&m.valueRaw===1400)).toBe(true);
 expect(r.pendingDamageActions).toEqual([]);
},120000);
