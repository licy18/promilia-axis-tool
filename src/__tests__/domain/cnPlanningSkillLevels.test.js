import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import qe from '../../data/cnPlanningSupportedQE.json';
import heavy from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import qNormal from '../../data/cnPlanningSupportedQNormal.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,inspectCnPlanningCalculation,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {inspectCnPlanningCultivation} from '../../domain/cnPlanningCultivation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const bases={10101001:3,10101012:5,10101013:7,10101021:2};
const request=(nativePanel=0)=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template:qe,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel,initialEnergy:100,skillBaseLevels:{...bases}},
  actions:[[10101013,0],[10101012,9500]].map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:`separate-${i}`,skillId,startMs}))});
const simulate=r=>{const x=createCnPlanningCalculationInput(r);return {x,run:createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x)};};
it.each([0,1])('uses separate E and Q levels with native cultivation %i',nativePanel=>{
  const r=request(nativePanel),before=JSON.stringify(r),{x,run}=simulate(r),report=createCnResultReport(run,'separate-levels');
  const offset=nativePanel?2:0;
  expect(report.actions.map(a=>a.skillLevel)).toEqual([7+offset,5+offset]);
  expect(report.planningAdapter.skillConfiguration.baseLevels).toEqual(bases);
  expect(report.planningAdapter.skillConfiguration.levels[10101021]).toBe(nativePanel?5:2);
  expect(JSON.stringify(r)).toBe(before);
  r.baseline.skillBaseLevels[10101012]=6;
  const changed=createCnResultReport(simulate(r).run,'changed-e-only');
  const damage=(value,id)=>value.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.actionId===id).map(d=>d.delta);
  expect(damage(changed,'separate-0')).toEqual(damage(report,'separate-0'));
  expect(damage(changed,'separate-1').reduce((s,n)=>s+n,0)).toBeGreaterThan(damage(report,'separate-1').reduce((s,n)=>s+n,0));
  expect(x.project.metadata.planningAdapter.skillConfiguration.baseLevels).not.toBe(r.baseline.skillBaseLevels);
  writeFileSync(new URL(`../../../work/visual-continuation/planning-separate-levels-${nativePanel}-20261017.json`,import.meta.url),JSON.stringify({
    configuration:report.planningAdapter.skillConfiguration,totals:report.totals,actions:report.actions},null,2));
});
it('inherits the normal root level into enhanced subskills while Q keeps its own level',()=>{
  const r=request(1);r.template=qNormal;r.actions=[0,9500,10800,12240].map((startMs,i)=>createCnPlanningActionDraft({id:`mixed-${i}`,skillId:i===0?10101013:10101001,startMs}));
  const {run}=simulate(r);
  expect(run.compilation.scenario.actors[0].nativeOwnedSkills.levels).toMatchObject({10101001:6,10101013:9});
  const report=createCnResultReport(run,'separate-enhanced');
  expect(report.actions.map(a=>a.skillLevel)).toEqual([9,6,1,1]);
  expect(report.deltas.filter(d=>d.actionId==='mixed-3'&&d.trackKey==='enemyHpDamage')).toHaveLength(5);
});
it('retains level-one ordinary-heavy controls and binds damage to the owned normal skill',()=>{
  const r=request();r.template=heavy;r.actions=[createCnPlanningActionDraft({id:'heavy-level',skillId:10101010,startMs:0})];
  r.baseline.skillLevel=12;
  const {x,run}=simulate(r);expect(x.project.actions[0].skillLevel).toBe(1);
  expect(run.compilation.scenario.actors[0].nativeOwnedSkills.levels[10101001]).toBe(3);
  r.baseline.skillBaseLevels={};
  const uniform=simulate(r);
  expect(uniform.x.project.actions[0].skillLevel).toBe(1);
  expect(uniform.run.compilation.scenario.actors[0].nativeOwnedSkills.levels[10101001]).toBe(12);
});
it('checks rune-adjusted caps separately, rejects foreign subskill settings and keeps uniform old drafts',()=>{
  const r=request(1);r.baseline.skillBaseLevels={10101001:9,10101012:10,10101013:10,10101021:9};
  expect(inspectCnPlanningCalculation(r).supported).toBe(true);
  expect(inspectCnPlanningCultivation(r.baseline).levels).toEqual({10101001:12,10101012:12,10101013:12,10101021:12});
  r.baseline.skillBaseLevels[10101001]=10;
  expect(inspectCnPlanningCalculation(r).issues.join('；')).toContain('普攻星赋加级后超过');
  r.baseline.skillBaseLevels={10101010:3};
  expect(inspectCnPlanningCalculation(r).issues.join('；')).toContain('内部派生动作不能独立升级');
  delete r.baseline.skillBaseLevels;r.baseline.skillLevel=1;
  expect(inspectCnPlanningCultivation(r.baseline).levels).toEqual({10101001:4,10101012:3,10101013:3,10101021:4});
});
