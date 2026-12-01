import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import aenissRaw from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import luluRaw from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import katRaw from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import scene from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {prepareCnRuntimeDefinitions} from '../../domain/cnRuntimeDefinitions';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const immutable=x=>createImmutableRuntimeSource(x,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.runtimeElementDependencies]);
const sources=new Map([aenissRaw,luluRaw,misaRaw,katRaw].map(x=>[x.bundle.hero.id,immutable(x)])),
 planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const skill=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const sp=r=>{
 const ids=new Set(r.effects.ownSpRecovery.filter(e=>e.kind==='native-after-heal-sp').map(e=>e.id));
 return r.deltas.filter(d=>d.trackKey==='selfEnergyChange'&&ids.has(d.hitKey));
};
const unchanged=(a,z)=>{
 for(const track of ['enemyHpDamage','enemyToughnessDamage','actorHpDamage'])expect(a.deltas.filter(d=>d.trackKey===track)).toEqual(z.deltas.filter(d=>d.trackKey===track));
 expect(a.effects.actorHealing).toEqual(z.effects.actorHealing);
};
function run({grade=0,chord=0,gear=[],id=112002,neutral=false,energy=0,team=false,actions,firstPassive=true,sourceOverride,loadoutAttributes=attributes,observationMs=39000}={}){
 const data={...loadoutAttributes,effects:neutral?structuredClone(effects):effects};
 if(neutral)for(const p of data.effects.gradeSkills.filter(p=>p.skillId===1901150))
  for(const row of p.overrides)row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/g,(_,prefix)=>`${prefix}1#0`);
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,initialEnergy:energy,firstPassiveStartup:firstPassive?1:0,
  grade:chord,nativeEquipment:gear,
  maxHp:1000000,targetToughness:100000,soulessenceId:10223,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade};
 const options={planning,observationMs,teamSlots:(team?[id,107002]:[id]).map(characterId=>({characterId})),baseline,
  ...(team?{baselinesByCharacter:{[id]:baseline,107002:{...baseline,nativeLoadout:0,soulessenceId:null,initialEnergy:0,firstPassiveStartup:0}}}:{}),
  actions:actions??[skill('E',id,id*100+12,0)]};
 const input=prepareCnRuntimeDefinitions(applyCnBossReleaseScope(team?createCnTeamPlanningInput(options,[sourceOverride??sources.get(id),sources.get(107002)],data,scene.cnCombatContract.automaticBulletBirths):
  createCnCharacterPlanningInput(options,sourceOverride??sources.get(id),data,scene.cnCombatContract.automaticBulletBirths)));
 const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
 return {options,report,result};
}
it.each([0,1,2,3,4])('recovers actual Self SP after the native heal for copy %i, including full-health overheal',grade=>{
 const a=run({grade}),z=run({grade,neutral:true}),packets=sp(a.report);
 writeFileSync(`work/cn-team-switch/after-heal-sp-copy-${grade}-proof.json`,JSON.stringify({options:a.options,actual:a.report,neutral:z.report},null,2)+'\n');
 expect(packets.length).toBeGreaterThan(0);expect(packets.every(p=>p.delta===grade+1)).toBe(true);
 expect(a.report.effects.equipment.filter(e=>e.skillId===1901150&&e.passed)).toHaveLength(packets.length);
 expect(a.report.effects.actorHealing.every(h=>h.appliedHealing===0&&h.overHeal>0)).toBe(true);
 expect(a.report.totals.selfEnergyChange-z.report.totals.selfEnergyChange).toBe(packets.length*(grade+1));
 unchanged(a.report,z.report);expect(a.report.pendingDamageActions).toEqual([]);
},60000);
it('caps at the actual owner limit without sharing surplus to the other low-energy team member',()=>{
 const a=run({energy:100,team:true}),z=run({energy:100,team:true,neutral:true});
 expect(sp(a.report).length).toBeGreaterThan(0);expect(sp(a.report).every(p=>p.delta===0&&p.actorId==='actor-112002')).toBe(true);
 expect(a.report.totals).toEqual(z.report.totals);unchanged(a.report,z.report);
},60000);
it('keeps no-heal and rejected-heal sources from generating any equipment SP packet',()=>{
 const no=run({id:108005});expect(sp(no.report)).toEqual([]);
 const raw=structuredClone(aenissRaw),f=raw.objects.find(o=>o.data.fields.elementConfigId===112002099).data.fields;
 f.formulaParams.fields.formulaParamValues[6]=0;f.functionParams[6]=0;
 const rejected=run({sourceOverride:immutable(raw)});expect(rejected.report.effects.actorHealing).toEqual([]);expect(sp(rejected.report)).toEqual([]);
},60000);
it('shares the real six-second soul throttle across Player and Hero receipts from periodic Q',()=>{
 const args={team:true,energy:100,actions:[skill('Q',112002,11200213,0)]},a=run(args),z=run({...args,neutral:true});
 writeFileSync('work/cn-team-switch/after-heal-sp-periodic-proof.json',JSON.stringify({options:a.options,actual:a.report,neutral:z.report},null,2)+'\n');
 const rows=a.report.effects.equipment.filter(e=>e.skillId===1901150),passed=rows.filter(e=>e.passed);
 expect(passed.length).toBeGreaterThan(1);expect(rows.some(e=>!e.passed)).toBe(true);
 const first=rows.filter(e=>e.timeMs===rows[0].timeMs);
 expect(first.map(e=>e.receiverEntityId)).toEqual(['cn-source-player:actor-112002','actor-112002','actor-107002']);
 expect(first.map(e=>e.passed)).toEqual([true,false,false]);
 for(let i=1;i<passed.length;i++)expect(passed[i].timeMs-passed[i-1].timeMs).toBeGreaterThanOrEqual(6000);
 expect(rows.find(e=>e.timeMs===8160)).toMatchObject({passed:true});
 expect(rows.find(e=>e.timeMs===14140)).toMatchObject({passed:false,reason:'cooldown'});
 expect(sp(a.report)).toHaveLength(passed.length);
 expect(sp(a.report).every(e=>e.actorId==='actor-112002')).toBe(true);unchanged(a.report,z.report);
},60000);
it('retains Item healing ownership after switching and gives SP to the healer rather than the recipient',()=>{
 const args={id:108002,team:true,actions:[skill('A',108002,10800201,0),
  createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:108002,targetCharacterId:107002,startMs:6000}),skill('M-A',107002,10700201,14000)]},
  a=run(args),z=run({...args,neutral:true});
 writeFileSync('work/cn-team-switch/after-heal-sp-item-proof.json',JSON.stringify({options:a.options,actual:a.report,neutral:z.report},null,2)+'\n');
 const rows=sp(a.report);expect(rows.length).toBeGreaterThan(0);expect(rows.every(r=>r.actorId==='actor-108002')).toBe(true);
 const simultaneous=a.report.effects.equipment.filter(e=>e.skillId===1901150&&e.timeMs===7100);
 expect(simultaneous).toHaveLength(2);expect(simultaneous.filter(e=>e.passed)).toHaveLength(1);
 expect(a.report.effects.equipment.some(e=>e.skillId===1901150&&e.passed&&e.receiverEntityId==='actor-107002')).toBe(true);
 unchanged(a.report,z.report);
},90000);
it('settles a fractional cap through the same Q16 owner resource accumulator',()=>{
 const {report}=run({energy:99.5});expect(sp(report)).toHaveLength(1);expect(sp(report)[0].delta).toBe(0.5);
},60000);
it('makes the subsequent real Q affordable and refuses to borrow an equipment recovery from the future',()=>{
 const args={energy:98,actions:[skill('E',112002,11200212,0),skill('Q',112002,11200213,5000)]},a=run(args);
 expect(a.report.deltas).toContainEqual(expect.objectContaining({actionId:'Q',trackKey:'selfEnergyChange',delta:-100,timeMs:5000}));
 expect(()=>run({...args,neutral:true})).toThrow(/insufficient SP/);
 expect(()=>run({energy:98,actions:[skill('Q',112002,11200213,0),skill('future-E',112002,11200212,20000)]})).toThrow(/insufficient SP/);
 writeFileSync('work/cn-team-switch/after-heal-sp-q-admission-proof.json',JSON.stringify({options:a.options,actual:a.report,
  neutralRejected:true,futureRecoveryRejected:true},null,2)+'\n');
},90000);

it('settles role, four-piece and soul effects from the same real team healing receipts',()=>{
 const gear=[1465911,1466011,1466111,1466411].map(id=>({id,level:0,quality:0,grade:0}));
 // Isolate the real four-piece trigger from the slot's unrelated and still
 // unsupported static 115. Production must keep rejecting that attribute.
 const loadoutAttributes=structuredClone(attributes);
 const cooldown=loadoutAttributes.tables.accessory_main.find(row=>row.id===4391);
 expect([cooldown.battleInfo,cooldown.value]).toEqual(['115',125]);
 expect(()=>run({team:true,chord:4,gear})).toThrow('冷却缩减尚未参与动作调度');
 cooldown.value=0;
 const {report}=run({team:true,chord:4,gear,loadoutAttributes,observationMs:30000});
 const heals=report.effects.actorHealing.filter(h=>h.elementId===112002099&&h.appliedHealing===0);
 const receivers=['actor-107002','actor-112002'];
 expect(heals.map(h=>h.actorId).sort()).toEqual(receivers);
 const layers=id=>report.effects.layers.filter(r=>r.kind==='native-property-layer-injection'&&r.elementId===id&&r.applied);
 expect(layers(112002411).map(r=>r.targetEntityId).sort()).toEqual(receivers);
 expect(layers(112002411).every(r=>r.causedByHitKey===heals[0].hitKey)).toBe(true);
 const set=report.effects.loadoutLifecycle.filter(r=>r.type==='EFFECT_APPLIED'&&r.sourceIdentity.setId===15);
 expect(set.map(r=>r.targetId).sort()).toEqual(receivers);
 for(const effect of set){
  expect(effect.modifiers).toContainEqual(expect.objectContaining({attributeId:1,bucket:'dynamicPercent',valueRaw:1200}));
  expect(effect.sourceIdentity).toMatchObject({nativeDurationMs:24000,
    causedByHitKey:heals.find(h=>h.actorId===effect.targetId).hitKey});
 }
 const recovery=report.effects.ownSpRecovery.filter(e=>e.kind==='native-after-heal-sp');
 expect(recovery).toEqual([expect.objectContaining({actorId:'actor-112002',amount:1,delta:1,causedByHitKey:heals[0].hitKey})]);
 expect(sp(report)).toHaveLength(1);
 expect(report.effects.equipment.filter(e=>e.skillId===1901150).map(e=>e.passed)).toEqual([true,false]);
 expect(report.pendingDamageActions).toEqual([]);
},90000);
