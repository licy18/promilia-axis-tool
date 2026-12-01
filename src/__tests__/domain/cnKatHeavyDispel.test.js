import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
function run(nativePanel=1,actorDefense=1000,chargeDurationMs=1000){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:108005}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel,actorDefense,grade:0,firstPassiveStartup:1,initialEnergy:100},
  actions:[createCnPlanningActionDraft({catalog,id:'kat-heavy',characterId:108005,skillId:10800510,startMs:0,chargeDurationMs})]},source));
 return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('holds the real zero-grade Kat guard for one second and clears all Cover triggers on release',()=>{
 const report=run(),removals=report.effects.layers.filter(row=>row.kind==='native-source-listener-dispel');
 writeFileSync('work/cn-team-switch/kat-zero-heavy-dispel-result.json',JSON.stringify(report,null,2));
 expect(removals.map(row=>row.elementId).sort()).toEqual([108005109,108005110,108005171]);
 expect(removals.every(row=>row.actionId==='kat-heavy'&&row.actorId==='actor-108005')).toBe(true);
 expect(report.totals.enemyHpDamage).toBe(0);
 expect(report.totals.enemyToughnessDamage).toBe(0);
 expect(report.pendingDamageActions).toEqual([]);
 expect(report.passiveStartup.some(row=>row.skillId===10800562)).toBe(false);
 expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('does not fabricate a counter hit from the guard action when the static Boss never attacks',()=>{
 const low=run(0,1000),high=run(0,2000);
 expect(low.totals.enemyHpDamage).toBe(0);expect(high.totals.enemyHpDamage).toBe(0);
 expect(low.pendingDamageActions).toEqual([]);expect(high.pendingDamageActions).toEqual([]);
 expect(high.totals.enemyToughnessDamage).toBe(low.totals.enemyToughnessDamage);
},30000);
