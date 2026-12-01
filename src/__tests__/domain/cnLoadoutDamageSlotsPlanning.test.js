import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

const data=name=>JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'));
const attributes=data('cnPlanningLoadoutCatalog'),effects=data('cnPlanningLoadoutEffects'),template=data('cnPlanningSupportedFreeInput');
const pepe=101008,abi=107003,starborn=199001;
const sources=new Map([pepe,abi,starborn].map(id=>[id,createImmutableRuntimeSource(data(`generated/cn-character-sources/cnCharacterSource_${id}`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies])]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:0,ordinaryCritical:0,targetToughness:1e5,maxHp:1e8};
const gear=(soulessenceId,soulessenceGrade)=>({...base,nativeLoadout:1,soulessenceId,soulessenceGrade,soulessenceLevel:1,soulessenceRank:1});
const skill=(id,characterId,skillId,startMs,extra={})=>({...createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}),...extra});
const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
const attacks=(prefix,offset=0)=>[0,580,1160,1860].map((t,i)=>skill(`${prefix}${i+1}`,abi,10700301,t+offset,{normalInputMode:'tap'}));
const lifetime=(report,element)=>report.effects.loadoutLifecycle.filter(e=>e.effectId.includes(`ast_${element}.asset`));
const weaknesses=(report,id)=>report.deltas.filter(d=>d.trackKey==='enemyToughnessDamage'&&d.actionId===id).map(d=>d.delta);
const total=values=>values.reduce((n,x)=>n+x,0);

async function run({ids,actions,baseline=base,baselinesByCharacter},zeroEntry){
  const current=zeroEntry?structuredClone(effects):effects;
  if(zeroEntry)current.gradeSkills.find(p=>p.skillEntryId===zeroEntry&&p.level===5).overrides[0].valueParam='1#0|7#10000';
  const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>template,loadCharacterSource:id=>sources.get(id),loadLoadout:()=>({...attributes,effects:current})});
  const result=await worker({kind:'cn-planning',bossScope:true,resultMode:'full',options:{planning,observationMs:24000,baseline,
    teamSlots:ids.map(characterId=>({characterId})),baselinesByCharacter,actions}});
  expect(result.ok,result.error).toBe(true);expect(result.report.pendingDamageActions).toEqual([]);return result.report;
}

it('applies the before-skill weakness to that cast, clears on source departure, and does not restore on re-entry',async()=>{
  const options={ids:[pepe,starborn],baselinesByCharacter:{[pepe]:gear(10224,4),[starborn]:base},
    actions:[skill('E',pepe,10100812,0),swap('leave',pepe,starborn,4200),swap('return',starborn,pepe,10000),
      skill('A-return',pepe,10100801,12160,{normalInputMode:'tap'})]};
  const actual=await run(options),zero=await run(options,1901170),life=lifetime(actual,19011702);
  const exit=actual.playerSwitchExits.exits.find(e=>e.actorId==='actor-101008');
  expect(exit).toMatchObject({timeMs:4200,leftAtMs:4660,entityLeft:true});
  expect(life.map(e=>[e.type,e.actionId,e.timeMs])).toEqual([['EFFECT_APPLIED','E',0],['EFFECT_REMOVED','E',4660]]);
  expect(life[0]).toMatchObject({modifiers:[expect.objectContaining({attributeId:222,valueRaw:1200})]});
  expect(life[1].sourceIdentity.clearTrigger).toBe('source-hero-field-exit');
  expect([total(weaknesses(zero,'E')),total(weaknesses(actual,'E'))]).toEqual([197,220]);
  for(const id of ['return:enter','A-return'])expect(weaknesses(actual,id)).toEqual(weaknesses(zero,id));
  expect(actual.totals.enemyHpDamage).toBe(zero.totals.enemyHpDamage);
  expect(actual.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);
},90000);

it('uses actual slot OR skill tag, never changes the triggering hit, and excludes a star skill within the window',async()=>{
  const options={ids:[abi],baseline:gear(10101,4),actions:[...attacks('A'),skill('E-other',abi,10700312,3200)]};
  const actual=await run(options),zero=await run(options,1900200),life=lifetime(actual,19002002);
  const checks=actual.effects.equipment.filter(e=>e.skillId===1900200);
  expect(checks.find(e=>e.actionId==='A1')).toMatchObject({passed:true,damageSkillId:10700301,
    damageSlotChecks:[expect.objectContaining({skillSlot:1,expectedSlot:1,passed:true})]});
  expect(checks.find(e=>e.actionId==='A2')).toMatchObject({passed:true,damageSkillId:10700302,skillTags:[1],
    damageSlotChecks:[expect.objectContaining({skillSlot:0,expectedSlot:1,passed:false})]});
  const unrelated=checks.filter(e=>e.actionId==='E-other');
  expect(unrelated.length).toBeGreaterThan(0);expect(unrelated.every(e=>!e.passed&&e.skillTags.join()==='3')).toBe(true);
  expect(weaknesses(actual,'A1')[0]).toBe(weaknesses(zero,'A1')[0]);
  expect(weaknesses(actual,'A2')[0]).toBeGreaterThan(weaknesses(zero,'A2')[0]);
  expect(weaknesses(actual,'E-other')).toEqual(weaknesses(zero,'E-other'));
  expect(life[0]).toMatchObject({type:'EFFECT_APPLIED',timeMs:160,stackAfter:1});
  expect(life.at(-1)).toMatchObject({type:'EFFECT_EXPIRED',timeMs:6580,stackAfter:0});
  expect(actual.totals.enemyHpDamage).toBe(zero.totals.enemyHpDamage);
  expect(actual.totals.selfEnergyChange).toBe(zero.totals.selfEnergyChange);
},90000);

it('binds all five actual gear levels on both phases',async()=>{
  for(const [id,soul,element,skillId,values] of [[pepe,10224,19011702,10100812,[600,750,900,1050,1200]],
    [abi,10101,19002002,10700301,[50,62,75,87,100]]]){
    for(const [grade,valueRaw] of values.entries()){
      const r=await run({ids:[id],baseline:gear(soul,grade),actions:[skill('first',id,skillId,0)]});
      expect(lifetime(r,element)[0]).toMatchObject({type:'EFFECT_APPLIED',modifiers:[expect.objectContaining({attributeId:222,valueRaw})]});
    }
  }
},90000);

it('caps 42 real qualifying hits at 30 layers, then expires after the last refresh',async()=>{
  const report=await run({ids:[abi],baseline:gear(10101,4),actions:[0,4000,8000].flatMap((time,index)=>attacks(`B${index}A`,time))});
  const life=lifetime(report,19002002);
  expect(life.filter(e=>['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type))).toHaveLength(42);
  expect(Math.max(...life.map(e=>e.stackAfter))).toBe(30);
  expect(life.at(-2)).toMatchObject({timeMs:10560,stackAfter:30});
  expect(life.at(-1)).toMatchObject({type:'EFFECT_EXPIRED',timeMs:14580,stackAfter:0});
},90000);
