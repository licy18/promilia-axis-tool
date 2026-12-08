import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

function run({checks=true,burst=true}={}){
  const current=structuredClone(source);
  if(!checks)for(const object of current.objects){
    const f=object.data.fields;
    if([108005427,108005175].includes(f.elementConfigId)){f.formulaParams.fields.function_1=5;f.baseIntParams[0]=5;}
  }
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const actions=(burst?[[10800513,0,'Q'],[10800512,6000,'E']]:[[10800512,0,'E']]).map(([skillId,startMs,id])=>
    createCnPlanningActionDraft({catalog,id,characterId:108005,skillId,startMs}));
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,teamSlots:[{characterId:108005}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100}},current));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return {report:createCnResultReport(result),result};
}
it('routes the actual Player-target Q receipt, settles shared shield capacity and opens the source shield condition before E',()=>{
  const {report,result}=run(),without=run({checks:false}).report;
  writeFileSync('work/cn-team-switch/cull-player-shield-observed.json',JSON.stringify({report,without},null,2)+'\n');
  expect(result.trace.cnCombat.cnActionProgramRuns.receipts).toContainEqual(expect.objectContaining({actionId:'Q',ordinal:19,
    injectionReceiver:{kind:'player',id:'cn-source-player:actor-108005',actorId:'actor-108005'}}));
  const shields=report.actorShields['actor-108005'];
  expect(shields.history[0]).toMatchObject({operation:'grant',timeMs:0,after:[expect.objectContaining({remaining:344})]});
  // The source 24-second shield holds through the owner's burst Cull.
  expect(shields.history.at(-1)).toMatchObject({operation:'remove',timeMs:27140});
  expect(report.sourcePlayer.elements).toContainEqual(expect.objectContaining({elementId:108005160,count:1,timeMs:0}));
  expect(report.sourcePlayer.elements).toContainEqual(expect.objectContaining({elementId:108005160,count:0,timeMs:27140}));
  expect(report.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:108005427,selectedElementId:650,selectedCount:1,consumedCount:0}));
  expect(report.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:108005175,selectedElementId:650,selectedCount:1,consumedCount:1}));
  expect(report.effects.cooldownModifications).toContainEqual(expect.objectContaining({elementId:108005180,slot:3,value:-1}));
  expect(report.unhandled.actionEffects.some(row=>row.elementId===108005179)).toBe(false);
  expect(report.totals.enemyHpDamage).toBeGreaterThan(without.totals.enemyHpDamage);
  expect(report.totals.enemyToughnessDamage).toBe(without.totals.enemyToughnessDamage);
  expect(report.totals.selfEnergyChange).toBe(without.totals.selfEnergyChange);
  expect(parseCnHeadlessReport(report)).not.toBeNull();expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('keeps the ordinary no-shield E branch false instead of substituting an actor shield count',()=>{
  const {report}=run({burst:false});
  expect(report.actorShields).toEqual({});
  const checks=report.effects.consumePacks.filter(row=>[108005427,108005175].includes(row.elementId));
  expect(checks).toHaveLength(2);expect(checks.every(row=>!row.admission.admitted)).toBe(true);
});
