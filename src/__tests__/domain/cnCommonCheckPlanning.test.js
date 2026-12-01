import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_199003.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

function run(enabled=true){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,characterId=199003;
  const actions=[[19900312,0,'E'],[19900313,6000,'Q']].map(([skillId,startMs,id])=>
    createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}));
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,teamSlots:[{characterId}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0}},source));
  if(!enabled)delete input.cnCombatContract.actionLayerBindings.nativeLayerState.sourceConsumePacks.ownChecksPolicy;
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('settles the actual earth check and its source-count-scaled 222 buff through the production core',()=>{
  const actual=run(),without=run(false);
  expect(actual.wholeCharacterAccepted).toBe(false);
  expect(actual.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:199003239,selectedElementId:650,selectedCount:1,consumedCount:0,targetEntityId:'actor-199003'}));
  expect(actual.effects.layers).toContainEqual(expect.objectContaining({elementId:199003245,attributeId:222,valueRaw:2000,applied:true}));
  expect(actual.unhandled.actionEffects.some(row=>row.elementId===199003240||row.sourceKey?.includes('ast_199003239.asset'))).toBe(false);
  expect(actual.totals.enemyHpDamage).toBe(without.totals.enemyHpDamage);
  expect(actual.totals.enemyToughnessDamage).toBeGreaterThan(without.totals.enemyToughnessDamage);
},30000);
