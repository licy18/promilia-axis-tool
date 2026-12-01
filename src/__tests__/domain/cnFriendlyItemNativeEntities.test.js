import {it,expect} from 'vitest';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import lulu from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import sif from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import star from '../../data/generated/cn-character-sources/cnCharacterSource_199002.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const immutable=source=>createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
function run({grade=6,enemy=false,zero=false,elf=false}={}){
 const owner=structuredClone(lulu);
 if(zero){for(const o of [...owner.objects,...owner.summonSource.objects])if(o.data.fields.elementConfigId===480066002){
  o.data.fields.formulaParams.fields.formulaParamValues[0]=0;o.data.fields.functionParams[0]=0;}
  for(const row of [...owner.sourceTables.skillsub_ele_value,...owner.summonSource.elementParameterOverrides])if(row.elementId===480066002)
   row.valueParam=row.valueParam.split('|').map(p=>p.startsWith('1#')?'1#0':p).join('|');}
 const sources=(elf?[owner,sif]:enemy?[owner,misa]:[lan,owner,misa]).map(immutable);
 const action=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
 const swap=(id,from,to,time)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs:time});
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100};
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:49000,teamSlots:sources.map(s=>({characterId:s.bundle.hero.id})),baseline,
  baselinesByCharacter:{108002:{...baseline,grade}},actions:[...(elf?[]:enemy?[action('Q',108002,10800213,0)]:[
   action('E',101014,10101412,0),swap('to-lulu',101014,108002,6000)]),action('A',108002,10800201,9000),swap('out',108002,elf?107001:107002,12000),
   ...(elf?[action('sif-E',107001,10700112,16000)]:[])]},sources));
 for(const actor of input.project.actors)actor.loadoutCriticalPolicy='native-random-sample';
 for(const context of Object.values(input.cnCombatContract.targetInjections.contextsByActor))Object.assign(context.damage,{criticalPolicy:'native-random-sample',criticalRandom:0});
 const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});return createCnResultReport(core.simulate(input));
}
const hp=(r,id)=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.hitKey.startsWith(id+':'));
it('keeps a newly active Elf alive and attacking while the persistent healing Item only affects registered recipients',()=>{
 const r=run({elf:true}),item=r.summonedItems.find(item=>item.nativeAgent==='ElfItem');
 expect(item).toMatchObject({timeMs:12020,unitId:480056,lifecyclePending:false});
 expect(hp(r,item.instanceId).length).toBeGreaterThan(0);
 const contacts=r.effects.layers.filter(event=>event.kind==='native-item-friendly-overlap');
 expect(contacts.length).toBeGreaterThan(0);expect(contacts.every(event=>event.targetEntityInstanceIds.length===0)).toBe(true);
 expect(r.effects.actorHealing.filter(event=>event.targetEntityId===item.instanceId)).toEqual([]);
 expect(r.effects.actorHealing.filter(event=>event.actorId==='actor-107001'&&event.elementId===108002071)).toHaveLength(6);
 expect(r.effects.layers.filter(event=>event.kind==='native-property-layer-injection'&&event.targetEntityId===item.instanceId)).toEqual([]);
 expect(r.effects.layers.some(event=>event.kind==='native-property-layer-injection'&&event.elementId===480066002&&event.targetEntityId==='actor-107001')).toBe(true);
 expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);expect(r.unhandled.targetEffects).toEqual([]);
},90000);
it('keeps the real protagonist friendly carry on the new foreground Hero without manufacturing an Elf body',()=>{
 const sources=[star,sif].map(immutable),baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100};
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:8000,teamSlots:[{characterId:199002},{characterId:107001}],baseline,
  actions:[createCnPlanningSwitchDraft({catalog,id:'to-sif',actorCharacterId:199002,targetCharacterId:107001,startMs:0}),
   createCnPlanningActionDraft({catalog,id:'sif-E',characterId:107001,skillId:10700112,startMs:2000})]},sources));
 const r=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)),item=r.summonedItems.find(item=>item.nativeAgent==='ElfItem');
 // A switch at zero is an actual entry. The incoming Hero P1 starts on the
 // next native update; it is not the initial foreground preload at zero.
 const startup=r.passiveStartup.find(p=>p.actorId==='actor-107001'&&p.admitted);
 expect(startup).toMatchObject({controlPolicy:'source-team-first-passive-foreground-reference',foregroundStartMs:0,timeMs:20});
 expect(item).toMatchObject({timeMs:startup.timeMs,actorId:'actor-107001',actionId:null,sourceSkillId:10700161});
 expect(r.summonedItems.filter(i=>i.nativeAgent==='ElfItem')).toHaveLength(1);expect(hp(r,item.instanceId).length).toBeGreaterThan(0);
 expect(r.effects.layers.some(event=>event.kind==='native-property-layer-injection'&&event.elementId===199002266&&event.targetEntityId==='actor-107001')).toBe(true);
 expect(r.effects.layers.filter(event=>event.kind==='native-property-layer-injection'&&event.targetEntityId===item.instanceId)).toEqual([]);
 expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);expect(r.unhandled.targetEffects).toEqual([]);
},30000);
it('heals the actual Coffin using the native max-HP formula and adds the real grade-six critical damage to its own panel',()=>{
 const actual=run(),zero=run({zero:true}),item=actual.summonedItems.find(i=>i.unitId===480141);
 const heals=actual.effects.actorHealing.filter(h=>h.actorId===item.instanceId);
 expect(heals).toHaveLength(5);expect(heals.every(h=>h.maxHp===2174&&h.generated===105&&h.appliedHealing===0&&h.overHeal===105)).toBe(true);
 expect(heals.every(h=>h.timeMs<item.releasedAtMs&&h.levelBinding.effectiveLevel===4)).toBe(true);
 expect(item.attributeSnapshot).toEqual(zero.summonedItems.find(i=>i.instanceId===item.instanceId).attributeSnapshot);
 const properties=actual.effects.layers.filter(p=>p.kind==='native-property-layer-injection'&&p.elementId===480066002);
 expect(properties.filter(p=>p.targetEntityId===item.instanceId)).toHaveLength(5);expect(properties.some(p=>p.targetEntityId==='actor-101014')).toBe(false);
 const a=hp(actual,item.instanceId),z=hp(zero,item.instanceId);expect(a.map(h=>[h.hitKey,h.timeMs])).toEqual(z.map(h=>[h.hitKey,h.timeMs]));
 expect(a.reduce((n,h)=>n+h.delta,0)).toBe(2572);expect(z.reduce((n,h)=>n+h.delta,0)).toBe(2464);
 expect(actual.effects.layers.some(p=>p.targetEntityId===item.instanceId&&p.elementId===480066002&&p.timeMs===item.releasedAtMs&&p.kind==='native-owned-property-remove')).toBe(true);
 expect(actual.pendingDamageActions).toEqual([]);expect(actual.passiveStartup.some(p=>p.skillId===10800262)).toBe(false);expect(actual.wholeCharacterAccepted).toBe(false);
 expect(parseCnHeadlessReport(JSON.stringify(actual))?.effects.actorHealing).toEqual(actual.effects.actorHealing);
},90000);
it.each([0,2,4])('keeps the real first-passive20 percent branch at grade%i while the second passive stays unwired',grade=>{
 const r=run({grade}),item=r.summonedItems.find(i=>i.unitId===480141);
 expect(r.effects.layers.filter(p=>p.kind==='native-property-layer-injection'&&p.targetEntityId===item.instanceId&&p.elementId===108002118)
  .every(p=>p.attributeId===8&&p.valueRaw===2000)).toBe(true);
 expect(r.effects.layers.some(p=>p.kind==='native-property-layer-injection'&&p.targetEntityId===item.instanceId&&p.elementId===108002118)).toBe(true);
 expect(r.effects.layers.some(p=>p.kind==='native-property-layer-injection'&&p.targetEntityId===item.instanceId&&p.elementId===480066002)).toBe(false);
 expect(r.passiveStartup.some(p=>p.skillId===10800262)).toBe(false);
 expect(r.effects.layers.filter(p=>p.kind==='native-entity-sp-admission').every(p=>!p.admission.admitted)).toBe(true);
 expect(r.pendingDamageActions).toEqual([]);
},90000);
it('applies the same foreign Item effect to the living Enemy and clears its global receiving roots when it dies',()=>{
 const r=run({enemy:true}),zero=run({enemy:true,zero:true}),item=r.summonedEnemies.find(i=>i.destroyedAtMs>i.timeMs);
 expect(r.effects.actorHealing.filter(h=>h.actorId===item.instanceId)).toHaveLength(6);
 expect(item.state.attributeSnapshot).toEqual(zero.summonedEnemies.find(i=>i.instanceId===item.instanceId).state.attributeSnapshot);
 // Isolate the property on the same independently seeded attack schedule;
 // historical totals depended on the now removed shared AI/Buff stream.
 const actualHits=hp(r,item.instanceId),zeroHits=hp(zero,item.instanceId);
 expect(actualHits.map(h=>[h.hitKey,h.timeMs])).toEqual(zeroHits.map(h=>[h.hitKey,h.timeMs]));
 expect(actualHits.every((h,i)=>h.delta>=zeroHits[i].delta)).toBe(true);
 expect(actualHits.some((h,i)=>h.delta>zeroHits[i].delta)).toBe(true);
 expect(r.effects.layers.some(p=>p.kind==='native-owned-property-remove'&&p.elementId===480066002&&p.targetEntityId===item.instanceId&&p.timeMs===item.destroyedAtMs)).toBe(true);
 expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.targetEffects).toEqual([]);
 expect(parseCnHeadlessReport(JSON.stringify(r))?.effects.actorHealing).toEqual(r.effects.actorHealing);
},120000);
