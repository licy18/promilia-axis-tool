import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import aenissRaw from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import hanRaw from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import luluRaw from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import lanRaw from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import attrs from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import scene from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {prepareCnRuntimeDefinitions} from '../../domain/cnRuntimeDefinitions';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const immutable=x=>createImmutableRuntimeSource(x,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.runtimeElementDependencies]);
const sources=new Map([aenissRaw,hanRaw,luluRaw,lanRaw,misaRaw].map(x=>[x.bundle.hero.id,immutable(x)])),planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const skill=(id,c,s,t)=>createCnPlanningActionDraft({catalog,id,characterId:c,skillId:s,startMs:t});
const projection=(r,track)=>r.deltas.filter(d=>d.trackKey===track).map(d=>[d.hitKey,d.timeMs,d.delta]);
const save=(name,value)=>{if(process.env.PROMILIA_CAPTURE_AFTER_GET_PROOFS==='1')
 writeFileSync(`work/cn-team-switch/${name}-proof.json`,JSON.stringify(value,null,2)+'\n');};
function run({id=112002,soul=10052,grade=0,neutral=false,actions,party=null,soulOnSecond=false,bothWearers=false,initialHp=10,firstPassive=false,observationMs=39000,characterGrade=0}={}){
 const data={...attrs,effects:neutral?structuredClone(effects):effects},entry=soul===10052?1900910:1901000;
 if(neutral)for(const p of data.effects.gradeSkills.filter(p=>p.skillId===entry))for(const row of p.overrides)
   row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,(_,prefix)=>prefix+'1#0');
 const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:firstPassive?1:0,nativeLoadout:1,initialEnergy:100,
  maxHp:1000000,targetToughness:100000,actorInitialHpPercent:initialHp,grade:characterGrade,soulessenceId:soul,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade},
  bare={...base,nativeLoadout:0,soulessenceId:null,grade:0},ids=party?[id,party]:[id],
  options={planning,observationMs,teamSlots:ids.map(characterId=>({characterId})),baseline:base,
   ...(party?{baselinesByCharacter:{[id]:soulOnSecond?bare:base,[party]:soulOnSecond||bothWearers?base:bare}}:{}),
   actions:actions??[skill('E',id,id*100+12,0),skill('Q',id,id*100+13,5000)]},
  input=prepareCnRuntimeDefinitions(applyCnBossReleaseScope(party?createCnTeamPlanningInput(options,ids.map(i=>sources.get(i)),data,scene.cnCombatContract.automaticBulletBirths):
   createCnCharacterPlanningInput(options,sources.get(id),data,scene.cnCombatContract.automaticBulletBirths))),
  result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
 expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(report)))).not.toBeNull();
 return {report,result,options};
}
it.each([0,1,2,3,4])('uses actual shared mark acquisition for Wood copy %i and restores healing after expiry',grade=>{
 const a=run({grade}),z=run({grade,neutral:true});
 save(`after-get-wood-copy-${grade}`,{actual:a.report,neutral:z.report,options:a.options});
 expect(a.report.effects.equipment.some(e=>e.skillId===1900910&&e.passed)).toBe(true);
 expect(a.report.effects.actorHealing.some((h,i)=>h.generated>z.report.effects.actorHealing[i].generated)).toBe(true);
 for(const track of ['enemyHpDamage','enemyToughnessDamage','selfEnergyChange'])expect(projection(a.report,track)).toEqual(projection(z.report,track));
 expect(a.report.pendingDamageActions).toEqual([]);
 const expired=a.report.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_EXPIRED'&&e.effectId.includes('19009102'));
 expect(expired).toBeDefined();expect(expired.timeMs).toBe(12080);
 const aHeals=a.report.effects.actorHealing,zHeals=z.report.effects.actorHealing;
 expect(aHeals.filter(h=>h.timeMs>expired.timeMs).every(h=>h.generated===zHeals.find(z=>z.hitKey===h.hitKey).generated)).toBe(true);
},90000);
it.each([0,4])('uses real ice acquisition for Dream copy%i, modifies overlimit HP and preserves weakness/SP',grade=>{
 const actions=[skill('E',101014,10101412,0),skill('Q',101014,10101413,5000),
  createCnPlanningSwitchDraft({catalog,id:'to-lulu',actorCharacterId:101014,targetCharacterId:108002,startMs:14000}),
  skill('L-E',108002,10800212,18000),skill('L-Q',108002,10800213,25000)],
  args={id:101014,soul:10083,grade,firstPassive:true,party:108002,observationMs:70000,actions},a=run(args),z=run({...args,neutral:true});
 save(`after-get-dream-copy-${grade}`,{actual:a.report,neutral:z.report,options:a.options});
 expect(a.report.effects.equipment.some(e=>e.skillId===1901000&&e.passed)).toBe(true);
 expect(a.report.totals.enemyHpDamage).toBeGreaterThan(z.report.totals.enemyHpDamage);
 for(const track of ['enemyToughnessDamage','selfEnergyChange'])expect(projection(a.report,track)).toEqual(projection(z.report,track));
 expect(a.report.pendingDamageActions).toEqual([]);
 const applications=a.report.effects.loadoutLifecycle.filter(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes('19010002'));
 expect(applications).toHaveLength(2);expect(applications.every(e=>e.sourceIdentity.skillLevel===grade+1)).toBe(true);
 const snapshots=a.report.effects.independentAttributeSnapshots;
 expect(snapshots.some(s=>s.timeMs===100&&!s.modifiers.some(m=>m.attributeId===229))).toBe(true);
 expect(snapshots.some(s=>s.timeMs>100&&s.modifiers.some(m=>m.attributeId===229))).toBe(true);
},90000);
it('keeps one shared inventory while two actual equipped Hero copies stack the same team effect',()=>{
 const args={id:101014,soul:10083,party:101003,bothWearers:true,firstPassive:true,observationMs:20000,actions:[skill('E',101014,10101412,0)]},
  a=run(args),single=run({...args,bothWearers:false}),state=resolveActiveEffectsAt(a.result.simulation.effectTimeline,200,
   {targetKind:'actor',targetId:'actor-101014',calculatorOnly:true}).filter(e=>e.effectId.includes('19010002'));
 expect(state).toHaveLength(1);expect(state[0].stacks).toBe(2);
 expect(a.report.effects.commonMarks).toEqual(single.report.effects.commonMarks);
 expect(a.report.effects.equipment.some(e=>e.skillId===1901000&&e.actorId==='actor-101003'&&e.passed&&e.holderOnField===false)).toBe(true);
 save('after-get-dream-two-wearers',{options:a.options,actual:a.report,inventoryUnchanged:true,
   backgroundObservedInClient:false,sourceOnlyReference:true});
},90000);
it('keeps the real healing Item snapshot and applies the mark buff to Hero and friendly Enemy healing',()=>{
 const actions=[skill('Q',108002,10800213,0),...[9000,9380,9880].map((t,i)=>({...skill(`A${i}`,108002,10800201,t),normalInputMode:'tap'})),
  createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:108002,targetCharacterId:107002,startMs:12000})],
  args={id:108002,soul:10052,party:107002,characterGrade:6,firstPassive:true,observationMs:49000,actions},a=run(args),z=run({...args,neutral:true});
 save('after-get-wood-item-enemy',{options:a.options,actual:a.report,neutral:z.report});
 const npc=a.report.effects.actorHealing.filter(h=>h.targetEntityId&&h.hpPolicy==='source-created-full-hp-no-incoming-reference');
 expect(npc.length).toBeGreaterThan(0);
 expect(a.report.summonedEnemies.length).toBeGreaterThan(0);
 expect(a.report.effects.independentAttributeSnapshots.some(s=>s.kind==='summoned-item-cast'&&s.modifiers.some(m=>m.attributeId===23&&m.valueRaw===450))).toBe(true);
 expect(a.report.effects.actorHealing.some(h=>h.generated>z.report.effects.actorHealing.find(v=>v.hitKey===h.hitKey).generated)).toBe(true);
 for(const h of a.report.effects.actorHealing.filter(h=>h.hpPolicy))expect(h.generated).toBeGreaterThan(z.report.effects.actorHealing.find(v=>v.hitKey===h.hitKey).generated);
 const end=a.report.effects.loadoutLifecycle.find(e=>e.type==='EFFECT_EXPIRED'&&e.effectId.includes('19009102')).timeMs;
 expect(npc.some(h=>h.timeMs>end)).toBe(true);
 expect(a.report.pendingDamageActions).toEqual([]);
},120000);
it('does not confuse the fire source character with an ice acquisition because of its name',()=>{
 const {report}=run({id:101003,soul:10083});
 expect(report.effects.commonMarks.some(e=>e.kind==='gain'&&e.element==='fire')).toBe(true);
 expect(report.effects.equipment.filter(e=>e.skillId===1901000&&e.passed)).toEqual([]);
});
it('does not substitute AfterHeal for a missing mark acquisition',()=>{
 const {report}=run({actions:[skill('Q',112002,11200213,0)]});
 expect(report.effects.actorHealing.length).toBeGreaterThan(0);
 expect(report.effects.commonMarks.filter(e=>e.kind==='gain')).toEqual([]);
 expect(report.effects.equipment.filter(e=>e.skillId===1900910&&e.passed)).toEqual([]);
},90000);
