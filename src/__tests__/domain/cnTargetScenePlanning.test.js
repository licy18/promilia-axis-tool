import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import falan from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {readFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
it.each([[103002,10300213,ruby,[103002258,103002206]],[111001,11100112,falan,[111001040]]])('executes %s public action with its actual target pull and full damage in the fixed Boss scene',(characterId,skillId,source,ids)=>{
  const actions=[createCnPlanningActionDraft({catalog,id:'public',characterId,skillId,startMs:0})];
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId}],actions,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:0,initialEnergy:100,maxHp:1000000}},source));
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  writeFileSync(`work/cn-team-switch/target-scene-${characterId}-proof.json`,JSON.stringify({actions,report},null,2)+'\n');
  expect(parseCnHeadlessReport(report)).toBe(report);expect(report.pendingDamageActions).toEqual([]);
  const events=report.effects.targetElements.filter(row=>row.kind==='target-displacement-fixed-reference');
  expect(new Set(events.map(row=>row.elementId))).toEqual(new Set(ids));expect(events.every(row=>row.positionApplied===false&&row.movementStateApplied===false)).toBe(true);
  expect(report.unhandled.targetEffects.some(row=>ids.some(id=>row.sourceKey?.includes(`ast_${id}.asset`)))).toBe(false);
  expect(report.totals.enemyHpDamage).toBeGreaterThan(0);expect(report.wholeCharacterAccepted).toBe(false);
},60000);

it.each([10101010,10101013])('identifies the real Xiaoyu %s shake through the existing optimized Worker path',async skillId=>{
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:async()=>JSON.parse(readFileSync('src/data/cnPlanningSupportedFreeInput.json','utf8')),
    loadCharacterSource:async()=>xiaoyu});
  const actions=[createCnPlanningActionDraft({catalog,id:'xiaoyu',characterId:101010,skillId,startMs:0})];
  const result=await runtime({id:'xiaoyu-fx',kind:'cn-planning',resultMode:'full',bossScope:true,options:{planning,teamSlots:[{characterId:101010}],actions,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100}}});
  expect(result.ok,result.error).toBe(true);writeFileSync(`work/cn-team-switch/target-scene-${skillId}-proof.json`,JSON.stringify(result.report,null,2)+'\n');
  expect(result.report.unhandled.targetEffects.some(row=>row.type==='ConfigTFxElementParams')).toBe(false);
  expect(result.report.effects.targetElements.some(row=>row.kind==='target-presentation-source'&&row.presentationRendered===false)).toBe(true);
},60000);
