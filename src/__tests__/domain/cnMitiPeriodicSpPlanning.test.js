import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const raw=id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
async function run({startup=true,switched=false,zero=false,third=false,energy=0,receiverEnergy=energy,receiverGrade=0,ultimate=false,ultimateTimeMs=10000,expectSuccess=true,nativePanel=1}={}){
 const miti=raw(108003);
 if(zero){const f=miti.objects.find(n=>n.data.fields.elementConfigId===108003164).data.fields;
  f.functionParams[0]=0;f.formulaParams.fields.formulaParamValues[0]=0;}
 const sources=new Map([[108003,miti],[101008,raw(101008)],...(third?[[199001,raw(199001)]]:[])]);
 const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),
  loadCharacterSource:id=>sources.get(id)});
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel,grade:0,firstPassiveStartup:startup?1:0,initialEnergy:energy};
 const result=await runtime({id:'miti-periodic',kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs:20000,
  teamSlots:[{characterId:108003},{characterId:101008},...(third?[{characterId:199001}]:[])],baseline,
  baselinesByCharacter:{101008:{...baseline,firstPassiveStartup:0,initialEnergy:receiverEnergy,grade:receiverGrade},199001:{...baseline,firstPassiveStartup:0}},
  actions:[createCnPlanningActionDraft({catalog,id:'miti-E',characterId:108003,skillId:10800312,startMs:0}),
   ...(switched?[createCnPlanningSwitchDraft({catalog,id:'to-pepe',actorCharacterId:108003,targetCharacterId:101008,startMs:5000})]:[]),
   ...(ultimate?[createCnPlanningActionDraft({catalog,id:'pepe-Q',characterId:101008,skillId:10100813,startMs:ultimateTimeMs})]:[])]}});
 if(!expectSuccess)return result;
 expect(result.ok,result.error).toBe(true);return result.report;
}
const recoveries=report=>report.effects.ownSpRecovery.filter(e=>e.elementId===108003164);
it('settles the current timer through original per-actor SP pools and preserves source/receiver identities',async()=>{
 const actual=await run(),zero=await run({zero:true}),sp=recoveries(actual);
 writeFileSync('work/cn-team-switch/miti-periodic-first-real-proof.json',JSON.stringify({totals:actual.totals,zeroTotals:zero.totals,
  recoveries:sp,zeroRecoveries:recoveries(zero),unhandled:actual.unhandled.actionEffects},null,2)+'\n');
 expect(sp).toHaveLength(20);expect(new Set(sp.map(e=>e.actorId))).toEqual(new Set(['actor-108003','actor-101008']));
 expect(sp.every(e=>e.amount===1&&e.delta===1)).toBe(true);expect(actual.pendingDamageActions).toEqual([]);
 expect(sp.every(e=>e.sourceActorId==='actor-108003'&&e.timeTrigger.elementId===108003163&&e.levelBinding.skillId===10800312)).toBe(true);
 expect(sp.every(e=>e.sourceKey.endsWith('ast_108003164.asset|0'))).toBe(true);
 expect(actual.totals.enemyHpDamage).toBe(zero.totals.enemyHpDamage);expect(actual.totals.enemyToughnessDamage).toBe(zero.totals.enemyToughnessDamage);
 expect(actual.totals.selfEnergyChange-zero.totals.selfEnergyChange).toBe(20);
 expect(actual.unhandled.actionEffects.some(e=>e.elementId===108003163)).toBe(false);
 expect(actual.wholeCharacterAccepted).toBe(false);
},90000);
it('recovers once per actual receiver in a three-hero team without adding another ShareAll pass',async()=>{
 const report=await run({third:true,receiverGrade:6}),sp=recoveries(report);
 expect(sp).toHaveLength(30);expect(sp.every(e=>e.delta===1&&e.amount===1)).toBe(true);
 expect(new Set(sp.map(e=>e.actorId))).toEqual(new Set(['actor-108003','actor-101008','actor-199001']));
},90000);
it('caps each real pool separately and does not transfer the full caster overflow to an empty teammate',async()=>{
 const report=await run({energy:100,receiverEnergy:0}),sp=recoveries(report);
 expect(sp.filter(e=>e.actorId==='actor-108003').every(e=>e.amount===1&&e.delta===0)).toBe(true);
 expect(sp.filter(e=>e.actorId==='actor-101008').map(e=>e.delta)).toEqual(Array(10).fill(1));
},90000);
it('makes the switched hero ultimate legal only after actual periodic SP has reached its original pool',async()=>{
 const actual=await run({switched:true,energy:92,ultimate:true});
 expect(actual.pendingDamageActions).toEqual([]);
 expect(actual.deltas.some(e=>e.actionId==='pepe-Q'&&e.trackKey==='enemyHpDamage'&&e.delta>0)).toBe(true);
 const zero=await run({switched:true,energy:92,ultimate:true,zero:true,expectSuccess:false});
 expect(zero.ok).toBe(false);expect(zero.error).toContain('insufficient SP for action pepe-Q');
},90000);
it('retains actual periodic SP in manual reference-panel mode',async()=>{
 const report=await run({nativePanel:0});expect(recoveries(report)).toHaveLength(20);
 expect(recoveries(report).every(e=>e.amount===1&&e.delta===1&&e.sourceActorId==='actor-108003')).toBe(true);
},90000);
it('requires the actual first passive and keeps both front and back heroes in the timer recipient set',async()=>{
 const off=await run({startup:false}),switched=await run({switched:true});
 expect(recoveries(off)).toEqual([]);expect(recoveries(switched)).toHaveLength(20);
 expect(new Set(recoveries(switched).filter(e=>e.timeMs>5000).map(e=>e.actorId))).toEqual(new Set(['actor-108003','actor-101008']));
 expect(switched.pendingDamageActions).toEqual([]);
},90000);
it('does not borrow the final same-frame tick before its actual update phase',async()=>{
 const observed=await run({switched:true}),ticks=recoveries(observed).filter(e=>e.actorId==='actor-101008');
 expect(ticks).toHaveLength(10);
 // Incoming Pepe carries a real Cull: use the observed final timer update as
 // the phase boundary, rather than assuming ten unscaled seconds after E.
 const boundary=ticks.at(-1).timeMs;expect(boundary).toBeGreaterThan(10020);
 const zero=await run({switched:true,zero:true});
 const entryEnergy=zero.deltas.filter(e=>e.actorId==='actor-101008'&&e.trackKey==='selfEnergyChange'&&e.timeMs<boundary).reduce((sum,e)=>sum+e.delta,0);
 const full=await run({switched:true,energy:100,ultimate:true,ultimateTimeMs:boundary+20});
 const cost=-full.deltas.filter(e=>e.actionId==='pepe-Q'&&e.trackKey==='selfEnergyChange'&&e.delta<0).reduce((sum,e)=>sum+e.delta,0);
 const energy=Math.ceil(cost-entryEnergy)-10;expect(energy).toBeGreaterThanOrEqual(0);
 const early=await run({switched:true,energy,ultimate:true,ultimateTimeMs:boundary,expectSuccess:false});
 expect(early.ok).toBe(false);expect(early.error).toContain('insufficient SP for action pepe-Q');
 const late=await run({switched:true,energy,ultimate:true,ultimateTimeMs:boundary+20});
 expect(late.pendingDamageActions).toEqual([]);
 expect(late.deltas.some(e=>e.actionId==='pepe-Q'&&e.trackKey==='enemyHpDamage'&&e.delta>0)).toBe(true);
 writeFileSync('work/cn-team-switch/miti-periodic-update-removal-boundary-proof.json',JSON.stringify({energy,cost,entryEnergy,boundary,ticks,
  worldTimeScale:observed.worldTimeScale,earlyError:early.error,lateTotals:late.totals,lateRecoveries:recoveries(late).filter(e=>e.timeMs>=boundary)},null,2)+'\n');
},90000);
