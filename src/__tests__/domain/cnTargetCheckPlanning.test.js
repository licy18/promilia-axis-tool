import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {compileCnTargetInjectionPackets} from '../../simulation/mechanics/cnTargetInjectionPackets';
import {compileCnScenarioSkillBindings} from '../../simulation/mechanics/cnSkillLevels';

function run(steps,enabled=true){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,characterId=101008;
  const actions=steps.map(([skillId,startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}));
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,teamSlots:[{characterId}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0}},source));
  if(!enabled)delete input.cnCombatContract.actionLayerBindings.nativeLayerState.sourceConsumePacks.targetChecksPolicy;
  const raw=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return {report:createCnResultReport(raw),owned:raw.compilation.scenario.actors[0].nativeOwnedSkills,raw};
}
function selectedPacket(actual){
  const check=actual.report.effects.consumePacks.find(row=>row.elementId===101008189),compilation=actual.raw.compilation;
  const contract=compilation.input.cnCombatContract,id=check.injectedElementIds[0];
  const node=source.objects.find(object=>object.source.localId==='0'&&object.data.fields.elementConfigId===id),sourceKey=node.key;
  const event={id:`${check.id}:inject:0`,actorId:check.actorId,actionId:check.actionId,skillId:10100813,timeMs:check.timeMs,
    sourceSequencePath:[...check.sourceSequencePath,1,0],battleTimeSeconds:check.timeMs/1000,targetAdmitted:true,
    targetElements:[{sourceKey,elementId:id,resolved:true,type:node.source.type}],recoveryIdsBySource:{[sourceKey]:'10100813'}};
  return compileCnTargetInjectionPackets({scenario:compilation.scenario,binding:{...contract.targetInjections,events:[event]},
    skillBindings:compileCnScenarioSkillBindings({scenario:compilation.scenario,binding:contract.nativeSkillBindings})}).packets.find(packet=>packet.damage);
}
it('executes the source below-threshold Q branch after the real Q earth gain and final settlement',()=>{
  const steps=[[10100813,0,'Q']],actual=run(steps),without=run(steps,false);
  expect(actual.report.wholeCharacterAccepted).toBe(false);
  expect(actual.report.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:101008189,
    selectedCount:0,consumedCount:0,hasExecutedTarget:true,injectedElementIds:[101008084],inventory:{650:1,950:0}}));
  expect(actual.report.effects.commonMarks).toContainEqual(expect.objectContaining({element:'earth',before:0,after:1}));
  expect(selectedPacket(actual).sourceIdentity).toMatchObject({skillId:10100813,skillLevel:3,overrideRowIds:[10635]});
  expect(selectedPacket(actual).damage.formulaParameters[0]).toBe(36000);
  expect(actual.report.totals.enemyHpDamage).toBeGreaterThan(without.report.totals.enemyHpDamage);
  expect(actual.report.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_101008189.asset'))).toBe(false);
});
it('selects the actual two-earth Q payload without consuming marks and uses the owned Q level',()=>{
  const steps=[[10100812,0,'E'],[10100813,8000,'Q']],actual=run(steps),without=run(steps,false);
  expect(actual.owned.levels[10100813]).toBe(3);
  expect(actual.report.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:101008189,
    selectedElementId:650,selectedCount:2,consumedCount:0,hasExecutedTarget:true,injectedElementIds:[101008190],inventory:{650:2},unreadElementIds:[950]}));
  const packet=selectedPacket(actual);
  expect(packet.sourceIdentity).toMatchObject({skillId:10100813,skillLevel:3,overrideRowIds:[10647]});
  expect(packet.damage.formulaParameters[0]).toBe(70560);
  expect(actual.report.totals.enemyHpDamage).toBeGreaterThan(without.report.totals.enemyHpDamage);
  expect(actual.report.totals.enemyToughnessDamage).toBeGreaterThan(without.report.totals.enemyToughnessDamage);
  expect(actual.report.totals.selfEnergyChange).toBe(without.report.totals.selfEnergyChange);
},30000);
