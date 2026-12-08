import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const sources=[misa,xiaoyu].map(raw=>createImmutableRuntimeSource(raw,data=>[
  data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]));
function run(skillId){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:107002},{characterId:101010}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,grade:0,firstPassiveStartup:0,initialEnergy:100},actions:[
      createCnPlanningActionDraft({catalog,id:'misa-source',characterId:107002,skillId,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:107002,targetCharacterId:101010,startMs:6000}),
      createCnPlanningActionDraft({catalog,id:'xiaoyu-E',characterId:101010,skillId:10101012,startMs:14000}),
    ]},sources));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('inherits the real Hero owner through entry child bullets and consumes a sourced shared wind layer',()=>{
  const report=run(10700212);writeFileSync('work/cn-team-switch/xiaoyu-entry-positive-wind-result.json',JSON.stringify(report,null,2));
  const pack=report.effects.consumePacks.find(event=>event.elementId===101010210);
  expect(pack).toMatchObject({actorId:'actor-101010',actionId:'swap:enter',selectedElementId:750,consumedCount:1,hasExecutedTarget:true});
  expect(pack.selectedCount).toBeGreaterThanOrEqual(1);
  const boom=report.effects.commonMarkHits.find(event=>event.actionId==='swap:enter'&&event.element==='wind'&&event.kind==='consumed');
  expect(boom.enemyHpDamage).toBeGreaterThan(0);
  expect(report.deltas.some(delta=>delta.hitKey===boom.hitKey&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
  expect(report.effects.commonMarkHits.some(event=>event.actionId==='swap:enter'&&event.element==='wind'&&event.kind==='consumed-sp'&&event.selfEnergyChange>0)).toBe(true);
  expect(report.unhandled.bullets.some(event=>event.reason==='bullet-own-element-binding-required')).toBe(false);
  expect(report.unhandled.actionEffects.some(event=>event.sourceKey?.includes('ast_101010210.'))).toBe(false);
  expect(report.effects.sourceBuffs.some(event=>event.targetId==='actor-101010'&&event.effectId.includes('ast_510010.'))).toBe(true);
  expect(report.unhandled.targetEffects).toEqual([]);
  expect(report.effects.targetElements.some(event=>event.kind==='target-displacement-fixed-reference'&&event.positionApplied===false)).toBe(true);
  expect(report.effects.targetElements.some(event=>event.elementId===107002080&&event.kind==='target-presentation-source'&&event.presentationRendered===false)).toBe(true);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);
it('does not invent wind stock or consumption when the source normal did not grant a wind layer',()=>{
  const report=run(10700201);
  const pack=report.effects.consumePacks.find(event=>event.elementId===101010210);
  expect(pack).toMatchObject({selectedElementId:null,selectedCount:0,consumedCount:0,hasExecutedTarget:true});
  expect(report.effects.commonMarkHits.some(event=>event.actionId==='swap:enter'&&event.element==='wind'&&event.kind==='consumed')).toBe(false);
  expect(report.unhandled.bullets.some(event=>event.reason==='bullet-own-element-binding-required')).toBe(false);
},30000);
