import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import scene from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {prepareCnRuntimeDefinitions} from '../../domain/cnRuntimeDefinitions';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createDeterministicCriticalRandomSource} from '../../simulation/runtime/criticalRandomSource';

const immutable=x=>createImmutableRuntimeSource(x,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.runtimeElementDependencies]);
const source=immutable(raw),misa=immutable(misaRaw),planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const draft=(id,characterId,skillId,startMs,chargeDurationMs=null)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs,chargeDurationMs});
const projection=(r,track)=>r.deltas.filter(d=>d.trackKey===track).map(d=>[d.hitKey,d.timeMs,d.delta]);
const capture=(name,value)=>{
 if(process.env.PROMILIA_CAPTURE_TEAM_TARGET_DAMAGE==='1')
  writeFileSync(`work/cn-team-switch/team-target-damage-${name}.json`,JSON.stringify(value,null,2)+'\n');
};
function run({grade=0,neutral=false,burst=false,heroGrade=1,criticalSeed=null,hold=1800,repeatE=true}={}){
 const loadout={...attributes,effects:neutral?structuredClone(effects):effects};
 if(neutral)for(const p of loadout.effects.gradeSkills.filter(p=>p.skillId===1901040)){
  for(const row of p.overrides)row.valueParam=row.valueParam.split('|').map(v=>v.startsWith('1#')?'1#0':v).join('|');
  for(const r of p.rules)for(const e of r.effects)for(const m of e.modifiers)m.valueRaw=0;
 }
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,firstPassiveStartup:1,initialEnergy:100,
  maxHp:1000000,targetToughness:100000,grade:heroGrade,soulessenceId:10255,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade};
 if(criticalSeed!=null)Object.assign(baseline,{ordinaryCritical:1,ordinaryCriticalSeed:criticalSeed});
 const options={planning,observationMs:burst?75000:50000,teamSlots:(burst?[112001,107002]:[112001]).map(characterId=>({characterId})),baseline,
  ...(burst?{baselinesByCharacter:{112001:baseline,107002:{...baseline,nativeLoadout:0,soulessenceId:null,grade:0,firstPassiveStartup:0}}}:{}),
  actions:burst?[draft('E1',112001,11200112,0),...(repeatE?[draft('E2',112001,11200112,20000)]:[]),draft('Q',112001,11200113,25000),
   createCnPlanningSwitchDraft({catalog,id:'to-M',actorCharacterId:112001,targetCharacterId:107002,startMs:35000}),
   draft('M-live',107002,10700201,38000),draft('M-expired',107002,10700201,65000)]:
   [draft('E',112001,11200112,0),draft('H',112001,11200110,1480,hold),draft('A-live',112001,11200101,10000),draft('A-expired',112001,11200101,35000)]};
 const input=prepareCnRuntimeDefinitions(applyCnBossReleaseScope(burst?createCnTeamPlanningInput(options,[source,misa],loadout,scene.cnCombatContract.automaticBulletBirths):
  createCnCharacterPlanningInput(options,source,loadout,scene.cnCombatContract.automaticBulletBirths)));
 const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
 return {options,report,result};
}

it.each([0,1,2,3,4])('uses actual thunder/dark heavy consumption for soul copy %i and modifies only subsequent weakness',grade=>{
 const a=run({grade}),z=run({grade,neutral:true});
 const passed=a.report.effects.equipment.filter(e=>e.skillId===1901040&&e.passed);
 expect(passed.length).toBeGreaterThan(0);
 expect(passed.every(e=>e.kind==='native-loadout-damage-property-trigger'&&e.eventType===2&&e.skillTags.includes(2)&&e.targetElementChecks[0].count>0)).toBe(true);
 expect(new Set(passed.flatMap(e=>e.targetElementChecks.map(c=>c.elementId)))).toEqual(new Set([299,499]));
 const profile=effects.gradeSkills.find(p=>p.skillId===1901040&&p.level===grade+1),
  valueRaw=profile.rules[0].effects[0].modifiers[0].valueRaw,
  life=a.report.effects.loadoutLifecycle.filter(e=>e.effectId.includes('19010402'));
 expect(life.filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type)).every(e=>e.targetId==='actor-112001'&&
  e.modifiers.some(m=>m.attributeId===222&&m.valueRaw===valueRaw))).toBe(true);
 const last=life.filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type)).at(-1);
 expect(last.sourceIdentity).toMatchObject({nativeDamagePropertyEventId:passed.at(-1).eventId,causedByHitKey:passed.at(-1).hitKey});
 expect(life.find(e=>e.type==='EFFECT_EXPIRED').timeMs).toBe(last.sourceIdentity.elementLifetime.expiresAtMs);
 const weak=projection(a.report,'enemyToughnessDamage'),neutralWeak=projection(z.report,'enemyToughnessDamage');
 expect(weak.filter(w=>w[1]<=passed[0].timeMs)).toEqual(neutralWeak.filter(w=>w[1]<=passed[0].timeMs));
 for(const id of ['A-live','A-expired']){
  const sum=(r,id)=>r.deltas.filter(d=>d.trackKey==='enemyToughnessDamage'&&d.actionId===id).reduce((n,d)=>n+d.delta,0);
  if(id==='A-live')expect(sum(a.report,id)).toBeGreaterThan(sum(z.report,id));else expect(sum(a.report,id)).toBe(sum(z.report,id));
 }
 expect(a.report.totals.enemyToughnessDamage).toBeGreaterThan(z.report.totals.enemyToughnessDamage);
 expect(projection(a.report,'enemyHpDamage')).toEqual(projection(z.report,'enemyHpDamage'));
 expect(projection(a.report,'selfEnergyChange')).toEqual(projection(z.report,'selfEnergyChange'));
 expect(a.report.pendingDamageActions).toEqual([]);
 capture(`heavy-${grade}`,{passed,life,weak:weak.filter(w=>w[1]>=passed[0].timeMs),neutralWeak:neutralWeak.filter(w=>w[1]>=passed[0].timeMs)});
},90000);

it('uses actual two-stack burst consumption and retains both team recipients through switching and expiry',()=>{
 const a=run({burst:true});
 const passed=a.report.effects.equipment.filter(e=>e.skillId===1901040&&e.passed);
 expect(passed.length).toBeGreaterThan(0);expect(passed.every(e=>e.skillTags.includes(4))).toBe(true);
 expect(a.report.effects.loadoutLifecycle.filter(e=>e.type==='EFFECT_APPLIED'&&e.effectId.includes('19010405')).map(e=>e.targetId).sort())
  .toEqual(['actor-107002','actor-112001']);
 expect(a.report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'to-M',accepted:true}));
 expect(a.report.pendingDamageActions).toEqual([]);
 expect(a.report.wholeCharacterAccepted).toBe(false);
 const life=a.report.effects.loadoutLifecycle.filter(e=>e.effectId.includes('19010405'));
 expect(life.filter(e=>e.type==='EFFECT_EXPIRED')).toHaveLength(2);
 expect(life.filter(e=>e.type==='EFFECT_APPLIED').every(e=>e.sourceIdentity.nativeDamagePropertyEventId===passed[0].eventId)).toBe(true);
 capture('party',{passed,life});
},120000);

it('changes a real ally critical outcome under an explicitly declared native seed and stops at the original expiry',()=>{
 const key='M-live:emitter:6:0:bullet:1:1:damage:0',criticalSeed=Array.from({length:1000},(_,i)=>i+1).find(seed=>{
  const value=createDeterministicCriticalRandomSource({seed:`${seed}|${key}`}).nextSample().value;
  return value>=500&&value<1100;
 });
 expect(criticalSeed).toBeDefined();
 const a=run({burst:true,criticalSeed}),z=run({burst:true,criticalSeed,neutral:true}),
  sum=(r,id)=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.actionId===id).reduce((n,d)=>n+d.delta,0);
 expect(sum(a.report,'M-live')).toBeGreaterThan(sum(z.report,'M-live'));
 expect(sum(a.report,'M-expired')).toBe(sum(z.report,'M-expired'));
 expect(projection(a.report,'enemyToughnessDamage')).toEqual(projection(z.report,'enemyToughnessDamage'));
 expect(projection(a.report,'selfEnergyChange')).toEqual(projection(z.report,'selfEnergyChange'));
 capture('ally-critical',{criticalSeed,actual:sum(a.report,'M-live'),neutral:sum(z.report,'M-live'),late:sum(a.report,'M-expired')});
},120000);

it('does not mistake shared mark inventory for a target consumption container on an early release or insufficient burst stock',()=>{
 for(const options of [{hold:600},{burst:true,repeatE:false}]){
  const {report}=run(options);
  expect(report.effects.commonMarks.some(e=>e.kind==='gain'&&e.after>0)).toBe(true);
  expect(report.effects.commonMarkHits.filter(e=>e.kind==='consumed')).toEqual([]);
  expect(report.effects.equipment.filter(e=>e.skillId===1901040&&e.passed)).toEqual([]);
  expect(report.effects.loadoutLifecycle.filter(e=>e.effectId.includes('1901040'))).toEqual([]);
 }
},120000);

it('binds all five enabled copy levels to the real source override rows',()=>{
 const profiles=effects.gradeSkills.filter(p=>p.skillId===1901040);expect(profiles).toHaveLength(5);
 for(const p of profiles){
  expect(p).toMatchObject({supported:true,automaticSupported:true,controlledAutomaticSupported:true});
  for(const rule of p.rules)for(const effect of rule.effects){
   const override=p.overrides.find(row=>row.elementId===effect.elementId),
    source=attributes.tables.skillsub_ele_value.find(row=>row.id===override.id);
   expect(source).toMatchObject({skillId:1901040,elementId:effect.elementId,level:p.level,valueParam:override.valueParam});
   expect(effect.modifiers[0].valueRaw).toBe(Number(source.valueParam.split('|').find(v=>v.startsWith('1#')).slice(2)));
  }
 }
});
