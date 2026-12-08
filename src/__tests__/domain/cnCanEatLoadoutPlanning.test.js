import {it,expect} from 'vitest';
import abi from '../../data/generated/cn-character-sources/cnCharacterSource_107003.json';
import sif from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import nono from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import falan from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import character112001 from '../../data/generated/cn-character-sources/cnCharacterSource_112001.json';
import loadout from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
 sources=new Map([abi,sif,nono,falan,character112001].map(s=>[s.bundle.hero.id,createImmutableRuntimeSource(s,
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies])])),
 baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:0,initialEnergy:100,maxHp:100000000,
  targetToughness:100000,nativeLoadout:0,nativeEquipment:[],soulessenceId:null},
 wearer={...baseline,nativeLoadout:1,soulessenceId:10008,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0},
 skill=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs,
  ...(slot===10?{chargeDurationMs:null}:{})}),
 swap=(id,from,to,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:from,targetCharacterId:to,startMs});
const weak=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyToughnessDamage').reduce((n,d)=>n+d.delta,0);
const worker=data=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id),loadLoadout:()=>data,loadTemplate:()=>template});
async function simulate(options,data){const runtime=worker(data),request={kind:'cn-planning',bossScope:true,options},preview=await runtime({...request,resultMode:'timeline'});
 expect(preview.ok,preview.error).toBe(true);const full=await runtime({...request,resultMode:'full'});expect(full.ok,full.error).toBe(true);return full.report;}
async function run({wood=false,exit=false}={}){
 const start=wood?42000:5400,donor=wood?107001:199003,
  actions=[...(wood?[swap('wood1-out',107003,107001,0),swap('wood1-back',107001,107003,6000),
    swap('wood2-out',107003,107001,30000),swap('wood2-back',107001,107003,36000)]:[skill('E',107003,12,0)]),
   ...[0,580,1160].map((offset,i)=>({...skill(`A${i+1}`,107003,1,start+offset),normalInputMode:'tap'})),
   skill('H',107003,10,start+1680),
   ...(exit?[swap('out',107003,199003,15400),swap('back',199003,107003,18400),skill('return-A',107003,1,21100)]:[skill('active-A',107003,1,wood?48400:18000)]),
   skill('late-H',107003,10,wood?63000:33400)],
  options={planning,baseline,baselinesByCharacter:{107003:wearer,[donor]:baseline},teamSlots:[107003,donor].map(characterId=>({characterId})),
    observationMs:wood?80000:50000,actions},data={...loadout,effects},zero=structuredClone(data);
 for(const p of zero.effects.gradeSkills.filter(p=>p.skillEntryId===1900120))for(const row of p.overrides.filter(row=>row.elementId===19001108))
  row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
 return {actual:await simulate(options,data),neutral:await simulate(options,zero)};
}
function verify({actual,neutral},elementId){
 expect(actual.pendingDamageActions).toEqual([]);expect(actual.teamSwitches.requests.every(r=>r.accepted)).toBe(true);
 expect(actual.mainSkillLifecycles.find(l=>l.actionId==='H').formIndex).toBe(2);
 const checks=actual.effects.equipment.filter(e=>e.skillId===1900120),index=checks.findIndex(e=>e.passed),first=checks[index];
 expect(index).toBeGreaterThanOrEqual(0);expect(first.targetElementChecks).toMatchObject([{elementId,count:1,passed:true}]);
 expect(checks.every(e=>e.kind==='native-loadout-damage-property-trigger'&&e.eventType===2&&e.nativeDamagePropertyEventId===e.eventId)).toBe(true);
 const early=new Set(checks.slice(0,index+1).map(e=>e.hitKey)),base=new Map(neutral.deltas.filter(d=>d.trackKey==='enemyToughnessDamage').map(d=>[d.hitKey,d.delta]));
 const earlyWeak=actual.deltas.filter(d=>d.trackKey==='enemyToughnessDamage'&&early.has(d.hitKey));expect(earlyWeak.length).toBeGreaterThan(0);
 for(const d of earlyWeak)expect(d.delta).toBe(base.get(d.hitKey));
 expect(actual.totals.enemyToughnessDamage).toBeGreaterThan(neutral.totals.enemyToughnessDamage);
 expect(actual.totals.enemyHpDamage).toBe(neutral.totals.enemyHpDamage);expect(actual.totals.selfEnergyChange).toBe(neutral.totals.selfEnergyChange);
 const life=actual.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1900120),applied=life.find(e=>e.type==='EFFECT_APPLIED');
 expect(applied.timeMs).toBe(first.timeMs);expect(applied.modifiers).toMatchObject([{attributeId:222,valueRaw:850,propertyTags:[]}]);
 expect(applied.sourceIdentity).toMatchObject({nativeDamagePropertyEventId:first.eventId,causedByHitKey:first.hitKey,clearSourceActorId:'actor-107003'});
 expect(applied.sourceIdentity).not.toHaveProperty('clearParentElementId');expect(weak(actual,'late-H')).toBe(weak(neutral,'late-H'));
 return {life,applied};
}
it('executes the actual water consumption callback after settlement and benefits later ordinary hits only',async()=>{
 const pair=await run(),{actual,neutral}=pair,{life}=verify(pair,899);
 expect(actual.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:107003190,selectedElementId:850,consumedCount:2}));
 expect(weak(actual,'active-A')).toBeGreaterThan(weak(neutral,'active-A'));
 expect(life).toContainEqual(expect.objectContaining({type:'EFFECT_EXPIRED',timeMs:22740}));
},120000);
it('uses two real Sif entries to supply wood and executes the other original target condition',async()=>{
 const pair=await run({wood:true}),{actual,neutral}=pair;verify(pair,599);
 expect(actual.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:107003190,selectedElementId:550,consumedCount:2}));
 expect(actual.effects.commonMarks.filter(e=>e.element==='wood'&&e.kind==='gain')).toHaveLength(2);
 expect(weak(actual,'active-A')).toBeGreaterThan(weak(neutral,'active-A'));
},150000);
it('clears a direct property on actual SourceExit and removes its numeric benefit before its original deadline',async()=>{
 const pair=await run({exit:true}),{actual,neutral}=pair,{life,applied}=verify(pair,899),left=actual.playerSwitchExits.exits.find(e=>e.requestId==='out'),
  removed=life.find(e=>e.type==='EFFECT_REMOVED'),returned=actual.mainSkillLifecycles.find(e=>e.actionId==='return-A');
 expect(removed.timeMs).toBeGreaterThanOrEqual(left.leftAtMs);expect(removed.timeMs).toBeLessThanOrEqual(left.leftAtMs+20);
 expect(returned.startedAtMs).toBeLessThan(applied.sourceIdentity.elementLifetime.expiresAtMs);
 expect(weak(actual,'return-A')).toBeGreaterThan(0);expect(weak(actual,'return-A')).toBe(weak(neutral,'return-A'));
 expect(life.filter(e=>e.type==='EFFECT_APPLIED')).toHaveLength(1);
},120000);
it.each([111001,112001,199003])('binds the shared target definitions for eligible wearer %s without preloading their state',async characterId=>{
 const options={planning,baseline:wearer,teamSlots:[{characterId}],observationMs:40000,actions:[skill('E',characterId,12,0),
  {...skill('H',characterId,10,10000),chargeDurationMs:0}]},report=await simulate(options,{...loadout,effects}),
  checks=report.effects.equipment.filter(e=>e.skillId===1900120);
 expect(report.pendingDamageActions).toEqual([]);expect(report.totals.enemyHpDamage).toBeGreaterThan(0);
 expect(checks.some(e=>e.actionId==='E')).toBe(true);expect(checks.every(e=>!e.passed&&e.targetElementChecks[0].count===0)).toBe(true);
 expect(report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1900120)).toEqual([]);
 expect(report.effects.targetElements.filter(e=>[599,899].includes(e.elementId))).toEqual([]);
},90000);
it('rejects an unbound shared definition instead of using a false zero count from a different character',async()=>{
 const invalid={...loadout,effects:structuredClone(effects)};
 invalid.effects.nativeElementDefinitions=invalid.effects.nativeElementDefinitions.filter(o=>o.data.fields.elementConfigId!==899);
 const runtime=worker(invalid),request={kind:'cn-planning',bossScope:true,options:{planning,baseline:wearer,teamSlots:[{characterId:111001}],
   observationMs:20000,actions:[skill('E',111001,12,0)]}},preview=await runtime({...request,resultMode:'timeline'}),
  result=preview.ok?await runtime({...request,resultMode:'full'}):preview;
 expect(result.ok).toBe(false);expect(result.error).toContain('当前有限来源定义');
},60000);
