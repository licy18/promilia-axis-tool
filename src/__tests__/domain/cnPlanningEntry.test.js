import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedEntry.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,inspectCnPlanningCalculation,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const request=(grade=2,nativePanel=0)=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,grade,nativePanel},
  actions:[createCnPlanningActionDraft({id:'edited-entry',skillId:10101021,startMs:500})]});
it.each([[0,2080,1],[1,2080,1],[2,3552,4]])('binds an edited source entry, grade %i, and independent child lifetimes',(grade,damage,stacks)=>{
  const r=request(grade),before=JSON.stringify(r),input=createCnPlanningCalculationInput(r);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(run,'edited-entry');
  expect(report.planningAdapter).toMatchObject({sourceSlot:203,prerequisitesAssumedSatisfied:true});
  expect(report.planningAdapter.scope).toContain('实际切人资格与调度尚未验收');
  expect(report.totals.enemyHpDamage).toBe(damage);
  expect(report.effects.entryConditions).toMatchObject([{actionId:'edited-entry',actorId:'actor-101010',timeMs:520,grade,admitted:grade>=2}]);
  const at=time=>resolveActiveEffectsAt(run.simulation.effectTimeline,time,{targetKind:'actor',targetId:'actor-101010',calculatorOnly:true});
  expect(at(700).find(e=>e.effectName==='小玉攻击力被动').stacks).toBe(stacks);
  expect(at(700).some(e=>e.effectName==='入场定弦Buff包')).toBe(false);
  expect(at(9000).some(e=>e.effectName==='小玉攻击力被动')).toBe(false);
  expect(report.effects.entryLifecycle).toContainEqual(expect.objectContaining({effectName:'小玉攻击力被动',timeMs:8520,stackBefore:stacks,stackAfter:0}));
  expect(report.effects.wind.filter(e=>e.kind==='gain')).toHaveLength(grade>=2?1:0);
  expect(report.effects.wind.filter(e=>e.kind==='gain').every(e=>e.id.startsWith('edited-entry:')&&e.id.includes(':entry-wind:'))).toBe(true);
  expect(report.wholeCharacterAccepted).toBe(false);
  expect(JSON.stringify(r)).toBe(before);
  writeFileSync(new URL(`../../../work/visual-continuation/planning-entry-grade-${grade}-20261016.json`,import.meta.url),JSON.stringify(report,null,2));
});
it('uses the source skill-system entry slot for cultivated levels and damage',()=>{
  const r=request(2,1),input=createCnPlanningCalculationInput(r),actor=input.project.actors[0];
  expect(actor.nativeOwnedSkills.levels[10101021]).toBe(4);
  expect(input.project.actions[0].skillLevel).toBe(4);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(run,'cultivated-entry');
  expect(report.cultivationAttributes[0].source).toMatchObject({grade:2,level:50,talentRank:5});
  expect(report.totals.enemyHpDamage).toBe(3540);
  writeFileSync(new URL('../../../work/visual-continuation/planning-entry-cultivation-20261016.json',import.meta.url),JSON.stringify(report,null,2));
});
it('keeps repeated entry dependent on real switch scheduling',()=>{
  const r=request();r.actions.push(createCnPlanningActionDraft({id:'re-enter',skillId:10101021,startMs:7500}));
  expect(inspectCnPlanningCalculation(r).issues.join('；')).toContain('实际切人调度');
  expect(()=>createCnPlanningCalculationInput(r)).toThrow('实际切人调度');
  r.actions=r.actions.slice(0,1);r.baseline.grade=7;
  expect(inspectCnPlanningCalculation(r).issues.join('；')).toContain('零至六弦');
});
