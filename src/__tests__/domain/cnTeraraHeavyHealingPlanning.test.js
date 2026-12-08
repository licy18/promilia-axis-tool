import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import terara from '../../data/generated/cn-character-sources/cnCharacterSource_108001.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {supportsCnOwnHealingSource} from '../../simulation/mechanics/cnLayerInjections';

const source=createImmutableRuntimeSource(terara,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,
  data.sourceTables,data.roster,data.summonSource,data.actionPresentations,data.gradeSource,data.runtimeElementDependencies]);
const partner=createImmutableRuntimeSource(misa,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,
  data.sourceTables,data.roster,data.summonSource,data.actionPresentations,data.gradeSource,data.runtimeElementDependencies]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const draft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:108001,skillId,startMs});
const healTimes=[5740,5920,6060,6220,6360,6520,6660,6820,6960,7120,7260,7420,8000,8360,8420,8480];
const healRows=report=>report.effects.actorHealing.filter(row=>row.elementId===108001192);
it('admits the actual direct Self ATK healing definition and its live receipt',()=>{
  const input=createCnCharacterPlanningInput({planning,teamSlots:[{characterId:108001}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,
    nativePanel:1,firstPassiveStartup:1,initialEnergy:100},actions:[draft('E',10800112,0),draft('H',10800110,5400)]},source);
  const binding=input.cnCombatContract.actionLayerBindings;
  const element=binding.objects.find(object=>object.data.fields.elementConfigId===108001192);
  const supported=supportsCnOwnHealingSource({element,formulas:binding.formulas,immediateSnapshot:true});
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const receipt=result.trace.cnCombat.cnActionProgramRuns.receipts.find(row=>row.id.includes(':instruction:42:own:0'));
  writeFileSync('work/cn-team-switch/terara-heavy-heal-admission-diagnostic.json',JSON.stringify({supported,receipt,
    cnKeys:Object.keys(result.trace.cnCombat)},null,2)+'\n');
  expect(supported).toBe(true);
  expect(result.trace.cnCombat.cnActorHealing).toHaveLength(16);
});
async function run({percent=50,grade=0,healing=true,switched=false,high=false}={}){
  let selectedSource=source;
  if(!healing){
    const raw=structuredClone(terara),element=raw.objects.find(object=>object.data.fields.elementConfigId===108001192);
    element.data.fields.formulaParams.fields.formulaParamValues[6]=0;element.data.fields.functionParams[6]=0;
    selectedSource=createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,
      data.sourceTables,data.roster,data.summonSource,data.actionPresentations,data.gradeSource,data.runtimeElementDependencies]);
  }
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===108001?selectedSource:partner});
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,observationMs:14000,
    teamSlots:(switched?[108001,107002]:[108001]).map(characterId=>({characterId})),
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,
      initialEnergy:100,grade,actorInitialHpPercent:percent,...(high?{characterLevel:100,talentRank:12,skillLevel:2,
        talentRunes:cultivation.tables.talent_rank.find(row=>row.heroId===108001&&row.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})},
    actions:[draft('E',10800112,0),draft('H',10800110,5400),...(switched?[createCnPlanningSwitchDraft({catalog,id:'leave',
      actorCharacterId:108001,targetCharacterId:107002,startMs:6600})]:[])]}});
  expect(result.ok,result.error).toBe(true);return result.report;
}

it('executes every authored attack-scaled self heal in the real derived heavy instead of only accepting its damage',async()=>{
  const report=await run();
  writeFileSync('work/cn-team-switch/terara-heavy-heal-injured-proof.json',JSON.stringify(report,null,2)+'\n');
  const heals=healRows(report);
  expect(heals.map(row=>row.timeMs)).toEqual(healTimes);
  expect(heals.map(row=>row.generated)).toEqual([...Array(13).fill(8),7,7,7]);
  expect(heals.every(row=>row.actorId==='actor-108001'&&row.sourceActorId==='actor-108001'&&row.generated>0&&row.appliedHealing>0)).toBe(true);
  expect(report.unhandled.actionEffects.filter(row=>row.sourceKey?.includes('ast_108001192.asset'))).toEqual([]);
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.passiveStartup.some(row=>row.skillId===10800162||row.controlId===10800162)).toBe(false);
  expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(report))).effects.actorHealing).toEqual(report.effects.actorHealing);
  expect(report.wholeCharacterAccepted).toBe(false);
},90000);

it('stops hit-owned healing with the actual heavy on switching instead of healing the new foreground ally',async()=>{
  const report=await run({switched:true}),heals=healRows(report);
  writeFileSync('work/cn-team-switch/terara-heavy-heal-switch-proof.json',JSON.stringify(report,null,2)+'\n');
  const life=report.mainSkillLifecycles.find(row=>row.controlId===10800110&&row.formIndex===1);
  expect(life.termination).toBe('source-player-switch-stop');
  expect(life.stoppedAtMs).toBe(6600);
  expect(heals.map(row=>row.timeMs)).toEqual(healTimes.filter(time=>time<6600));
  expect(heals.every(row=>row.actorId==='actor-108001'&&row.sourceActorId==='actor-108001')).toBe(true);
  expect(report.effects.actorHealing.some(row=>row.elementId===108001192&&row.actorId==='actor-107002')).toBe(false);
  expect(report.pendingDamageActions).toEqual([]);
},90000);

it('uses current maximum cultivation and inherited heavy skill levels without enabling the second passive',async()=>{
  const report=await run({high:true,grade:6}),heals=healRows(report);
  writeFileSync('work/cn-team-switch/terara-heavy-heal-high-proof.json',JSON.stringify(report,null,2)+'\n');
  expect(heals.map(row=>row.timeMs)).toEqual(healTimes);
  expect(heals.every(row=>row.generated>8&&row.maxHp>2099&&row.levelBinding.levelSourceSkillId===10800101&&row.levelBinding.effectiveLevel===12)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.passiveStartup.some(row=>row.skillId===10800162||row.controlId===10800162)).toBe(false);
},90000);

it('keeps all sixteen real executions at full HP as overhealing and preserves enemy damage, toughness and SP',async()=>{
  const report=await run({percent:100}),heals=healRows(report);
  writeFileSync('work/cn-team-switch/terara-heavy-heal-full-proof.json',JSON.stringify(report,null,2)+'\n');
  expect(heals.map(row=>row.timeMs)).toEqual(healTimes);
  expect(heals.every(row=>row.generated>0&&row.overHeal===row.generated&&row.appliedHealing===0&&row.beforeHp===row.afterHp)).toBe(true);
  const neutral=await run({percent:100,healing:false});
  writeFileSync('work/cn-team-switch/terara-heavy-heal-neutral-proof.json',JSON.stringify(neutral,null,2)+'\n');
  expect(healRows(neutral)).toEqual([]);
  expect(report.totals).toEqual(neutral.totals);
  const combatDeltas=value=>value.deltas.filter(row=>row.trackKey!=='actorHpDamage').map(({id,...row})=>row);
  // The global delta ordinal changes when real HP executions are inserted.
  // Every semantic field, including hitKey and source sequence, stays exact.
  expect(combatDeltas(report)).toEqual(combatDeltas(neutral));
  expect(report.mainSkillLifecycles).toEqual(neutral.mainSkillLifecycles);
},90000);

it('feeds actual self healing across the grade-one HP threshold and uses the new ATK only in later healing and damage',async()=>{
  const report=await run({percent:79,grade:1}),heals=healRows(report);
  writeFileSync('work/cn-team-switch/terara-heavy-heal-threshold-proof.json',JSON.stringify(report,null,2)+'\n');
  expect(heals.map(row=>row.timeMs)).toEqual(healTimes);
  const crossing=heals.find(row=>row.beforeHp/row.maxHp<=.8&&row.afterHp/row.maxHp>.8);
  expect(crossing).toBeDefined();
  const gains=report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===108001273&&row.applied);
  expect(gains).toHaveLength(1);expect(gains[0].timeMs).toBeGreaterThan(crossing.timeMs);
  const attack=row=>row.formula.trace.find(item=>item.itemType===1&&item.code===1).value;
  const afterGain=heals.filter(row=>row.timeMs>gains[0].timeMs);
  expect(afterGain.length).toBeGreaterThan(0);
  expect(afterGain.every(row=>attack(row)>attack(heals[0]))).toBe(true);
  const below=await run({percent:50,grade:1});
  expect(below.effects.layers.some(row=>row.elementId===108001273&&row.applied)).toBe(false);
  expect(report.totals.enemyHpDamage).toBeGreaterThan(below.totals.enemyHpDamage);
  expect(report.totals.enemyToughnessDamage).toBe(below.totals.enemyToughnessDamage);
  expect(report.totals.selfEnergyChange).toBe(below.totals.selfEnergyChange);
},90000);
