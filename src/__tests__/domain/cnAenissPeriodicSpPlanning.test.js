import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const source=id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
async function run({zero=false,switched=false,grade=0,atCap=false,gradeTarget}={}) {
  const raw=source(112002);
  if(gradeTarget){
    // Identity counterfactual, not a claim that the client uses a grade-based
    // SP formula: distinguish attacker(Self), receiver(Executor) and Source.
    const id=999991,f=raw.objects.find(row=>row.data.fields.elementConfigId===112002001).data.fields;
    const item=structuredClone(raw.formulas.find(row=>row.id===104).formula[0]);item.typeInt=-19;item.targetType=gradeTarget;
    raw.formulas.push({id,formula:[item],usedEntityProperty:[-19],build:raw.bundle.build});
    f.formulaParams.fields.function_2=id;f.baseIntParams[1]=id;
  }
  if(zero){const f=raw.objects.find(row=>row.data.fields.elementConfigId===112002001).data.fields;
    f.functionParams[0]=0;f.formulaParams.fields.formulaParamValues[0]=0;}
  const sources=new Map([[112002,raw],[101008,source(101008)],[101010,source(101010)]]);
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),
    loadCharacterSource:id=>sources.get(id)});
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade,firstPassiveStartup:1,initialEnergy:100};
  const result=await runtime({id:'aeniss-periodic',kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs:24000,
    teamSlots:[{characterId:112002},{characterId:101008},{characterId:101010}],baseline,
    baselinesByCharacter:{101008:{...baseline,grade:6,firstPassiveStartup:0,initialEnergy:atCap?100:0},101010:{...baseline,grade:0,firstPassiveStartup:0,initialEnergy:atCap?100:0}},
    actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId:112002,skillId:11200213,startMs:0}),
      ...(switched?[createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:112002,targetCharacterId:101008,startMs:5000})]:[])]}});
  expect(result.ok,result.error).toBe(true);return result.report;
}
const sp=report=>report.effects.ownSpRecovery.filter(row=>row.elementId===112002001&&row.timeTrigger?.elementId===112002107);

it('executes the authored Q AllHero timers once per actual receiver through the original SP pools',async()=>{
  const actual=await run(),zero=await run({zero:true}),rows=sp(actual);
  expect(rows).toHaveLength(30);
  for(const actorId of ['actor-112002','actor-101008','actor-101010'])expect(rows.filter(row=>row.actorId===actorId)).toHaveLength(10);
  expect(rows.every(row=>row.sourceActorId==='actor-112002'&&row.amount===1&&row.delta===1&&row.levelBinding.skillId===11200213)).toBe(true);
  expect(actual.totals.enemyHpDamage).toBe(zero.totals.enemyHpDamage);
  expect(actual.totals.enemyToughnessDamage).toBe(zero.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange-zero.totals.selfEnergyChange).toBe(30);
  expect(actual.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_112002107.asset'))).toBe(false);
  expect(actual.wholeCharacterAccepted).toBe(false);
  writeFileSync('work/cn-team-switch/aeniss-periodic-sp-proof.json',JSON.stringify({actual,zero},null,2)+'\n');
},90000);

it('continues the clear-zero recipient clocks after a real team switch and stops each at its own native expiry',async()=>{
  const actual=await run({switched:true,grade:6}),rows=sp(actual);
  expect(rows).toHaveLength(30);expect(rows.some(row=>row.timeMs>5000&&row.actorId==='actor-112002')).toBe(true);
  const timers=actual.effects.layers.filter(row=>row.kind==='native-owner-time-trigger'&&row.elementId===112002107);
  expect(timers).toHaveLength(30);
  for(const target of ['actor-112002','actor-101008','actor-101010']){
    const events=timers.filter(row=>row.targetEntityId===target);
    expect(events).toHaveLength(10);expect(events.every(row=>row.count>=1&&row.count<=10)).toBe(true);
  }
  expect(actual.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/aeniss-periodic-sp-switch-proof.json',JSON.stringify(actual,null,2)+'\n');
},90000);

it('preserves receiver caps without inventing a second shared recovery pass',async()=>{
  const rows=sp(await run({atCap:true}));expect(rows).toHaveLength(30);
  expect(rows.filter(row=>row.actorId!=='actor-112002').every(row=>row.delta===0&&row.amount===1)).toBe(true);
},90000);

it('retains the actual attacker as formula Self while the AllHero timer executes on another Hero',async()=>{
  const rows=sp(await run({grade:6,gradeTarget:1}));expect(rows).toHaveLength(30);
  expect(rows.every(row=>row.amount===6&&row.delta===6)).toBe(true);
},90000);

it('uses the actual recipient for Executor formula operands rather than replacing it with the attacker',async()=>{
  const rows=sp(await run({grade:6,gradeTarget:2}));expect(rows).toHaveLength(30);
  expect(rows.filter(row=>row.actorId==='actor-101010').every(row=>row.amount===0&&row.delta===0)).toBe(true);
  expect(rows.filter(row=>row.actorId!=='actor-101010').every(row=>row.amount===6&&row.delta===6)).toBe(true);
},90000);
