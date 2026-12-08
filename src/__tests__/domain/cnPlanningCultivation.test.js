import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import e from '../../data/cnPlanningSupportedE.json';
import heavy from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const request=(template,actions)=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,talentRunes:[24,35]},actions});
it('uses cultivated attack and talent skill levels in the actual E calculation',()=>{
  const r=request(e,[createCnPlanningActionDraft({id:'cultivated-e',skillId:10101012,startMs:0})]);
  const input=createCnPlanningCalculationInput(r),run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const panel=run.compilation.scenario.actors[0].cnCultivationAttributes;
  expect(input.project.actors[0].cultivation.runeIds).not.toBe(r.baseline.talentRunes);
  expect(run.compilation.scenario.actions[0].skillLevel).toBe(3);
  expect(panel.source).toMatchObject({level:50,talentRank:5,runeIds:[24,35]});
  expect(input.cnCombatContract.targetInjections.contextsByActor['actor-101010'].damage.attack).toBe(1000);
  writeFileSync(new URL('../../../work/visual-continuation/planning-cultivation-evidence-20261016.json',import.meta.url),JSON.stringify({
    attack:panel.attributes.find(a=>a.id===1).effectiveValue,mastery:panel.attributes.find(a=>a.id===229).effectiveValue,
    damage:run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
  r.baseline.talentRank=9;r.baseline.characterLevel=100;r.baseline.talentRunes=[];
  const maximum=createCnPlanningCalculationInput(r),high=createCanonicalHeadlessCombatCore({gameData:maximum.gameData}).simulate(maximum);
  expect(high.compilation.scenario.actors[0].level).toBe(100);
  expect(high.compilation.scenario.actors[0].cnCultivationAttributes.sources.some(s=>s.source==='template_hero:100')).toBe(true);
  r.baseline.skillLevel=12;
  expect(inspectCnPlanningCalculation(r).supported).toBe(false);
});
it('carries the cultivated base through a burst and independent tail creation',()=>{
  const r=request(heavy,[0,1400,2800,5400,6700,8140].map((startMs,i)=>createCnPlanningActionDraft({id:`cult-${i}`,skillId:i<3?10101010:10101001,startMs})));
  const input=createCnPlanningCalculationInput(r),run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  expect(run.compilation.scenario.actors[0].nativeOwnedSkills.levels[10101001]).toBe(5);
  expect(run.trace.cnCombat.cnIndependentAttributeSnapshots).toHaveLength(2);
  expect(run.trace.cnCombat.cnCounterTriggers.pendingExecutions).toHaveLength(0);
});
