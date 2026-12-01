import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const sources=[luluka,xiaoyu].map(raw=>createImmutableRuntimeSource(raw,data=>[
  data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]));
function run({switchMs=600,skillLevel=1}={}){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:108002},{characterId:101010}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,grade:0,firstPassiveStartup:0,initialEnergy:0,skillLevel},actions:[
      createCnPlanningActionDraft({catalog,id:'luluka-E',characterId:108002,skillId:10800212,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:108002,targetCharacterId:101010,startMs:switchMs}),
      createCnPlanningActionDraft({catalog,id:'xiaoyu-E',characterId:101010,skillId:10101012,startMs:14000}),
    ]},sources));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('executes the E-created moving Item in the original final-HP core after the owner leaves',()=>{
  const report=run();writeFileSync('work/cn-team-switch/luluka-moving-E-core-result.json',JSON.stringify(report,null,2));
  const item=report.summonedItems.find(item=>item.unitId===480061);
  expect(item).toBeDefined();expect(item.sourceSkillId).toBe(10800212);
  expect(item.motionJournal.filter(row=>row.kind==='summoned-motion-start')).toHaveLength(20);
  expect(item.finalPose.position.z).toBeCloseTo(2.1,3);expect(item.motionReference.position.z).toBe(3);
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.deltas.some(delta=>delta.actionId==='luluka-E'&&delta.trackKey==='enemyHpDamage'&&delta.timeMs>18000&&delta.delta>0)).toBe(true);
  const marker=report.effects.sourceBuffs.find(event=>event.operation==='apply'&&event.effectId.includes('ast_510003.')&&event.id.startsWith(`${item.instanceId}:marker:`));
  expect(marker.timeMs).toBe(1760); // The Item player resumes after Xiaoyu's incoming Cull.
  expect(marker?.targetId).toBe('actor-101010');
  expect(report.passiveStartup.some(event=>[event.skillId,event.controlId].includes(10800262))).toBe(false);
  expect(parseCnHeadlessReport(report)).toBe(report);
  expect(parseCnHeadlessReport({...report,summonedItems:report.summonedItems.map(row=>row===item?{...row,finalPose:null}:row)})).toBeNull();
},30000);
it('retains the Item creation skill level and owning actor independently of the newly controlling hero',()=>{
  const report=run({switchMs:6000,skillLevel:12});writeFileSync('work/cn-team-switch/luluka-moving-E-level12-result.json',JSON.stringify(report,null,2));
  expect(report.summonedItems.find(item=>item.unitId===480061)).toMatchObject({actorId:'actor-108002',sourceSkillId:10800212,skillLevel:12});
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.effects.sourceBuffs.some(event=>event.targetId==='actor-108002'&&event.effectId.includes('ast_510003.')&&event.timeMs<1000)).toBe(true);
},30000);
