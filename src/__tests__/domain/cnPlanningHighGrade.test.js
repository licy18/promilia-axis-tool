import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import e from '../../data/cnPlanningSupportedE.json';
import heavy from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import entry from '../../data/cnPlanningSupportedEntry.json';
import qe from '../../data/cnPlanningSupportedQE.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const request=(grade,nativePanel,template=e)=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,grade,nativePanel},actions:[createCnPlanningActionDraft({id:'high-e',skillId:10101012,startMs:0})]});
it.each([0,1])('executes grade three and five source static bonuses with native panel %i',nativePanel=>{
  const runs=[2,3,5].map(grade=>{
    const input=createCnPlanningCalculationInput(request(grade,nativePanel));
    return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  });
  const reports=runs.map(r=>createCnResultReport(r,'high-grade-e'));
  expect(reports[1].totals.enemyHpDamage).toBeGreaterThan(reports[0].totals.enemyHpDamage);
  expect(reports[2].totals.enemyHpDamage).toBe(reports[1].totals.enemyHpDamage);
  expect(reports[2].gradeAttributes[0].attributes).toMatchObject({229:100,53:800,59:800,231:500});
  expect(reports[2].wholeCharacterAccepted).toBe(false);
  writeFileSync(new URL(`../../../work/visual-continuation/planning-high-grade-e-${nativePanel}-20261016.json`,import.meta.url),JSON.stringify(reports.map(r=>({
    grade:r.gradeAttributes[0]?.source.grade??2,totals:r.totals,gradeAttributes:r.gradeAttributes,cultivationAttributes:r.cultivationAttributes})),null,2));
});
it('runs grade-four bond SP through the production resource state and independent-tail chain',()=>{
  const runs=[3,4].map(grade=>{
    const r=request(grade,1,heavy);r.actions=[0,1400,4000,5300,6740].map((startMs,i)=>createCnPlanningActionDraft({id:`four-${i}`,skillId:i<2?10101010:10101001,startMs}));
    const input=createCnPlanningCalculationInput(r);
    return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  });
  const cn=runs[1].trace.cnCombat,timers=cn.cnBuffSkillIndices.journal.filter(j=>j.operation==='timer-sp');
  expect(timers).toHaveLength(10);expect(timers.reduce((s,j)=>s+j.amount,0)).toBe(30);
  const reports=runs.map(r=>createCnResultReport(r,'grade-four-burst'));
  expect(reports[1].snapshots.at(-1).after.selfEnergy.currentValue-reports[0].snapshots.at(-1).after.selfEnergy.currentValue).toBe(30);
  expect(cn.cnIndependentAttributeSnapshots).toHaveLength(2);
  writeFileSync(new URL('../../../work/visual-continuation/planning-grade-four-timer-20261016.json',import.meta.url),JSON.stringify({
    timers,totals:reports.map(r=>r.totals),snapshots:reports.map(r=>r.snapshots.at(-1)),gradeAttributes:reports[1].gradeAttributes},null,2));
},30000);
it('uses grade-five mastery critical probability on actual wind-mark damage',()=>{
  const damage=[0.04,0.06].map(criticalRandom=>{
    const r=request(5,1,entry);r.actions=[createCnPlanningActionDraft({id:'critical-entry',skillId:10101021,startMs:0})];
    const input=createCnPlanningCalculationInput(r);
    input.cnCombatContract.automaticWindConsumption.damageByActor['actor-101010'].criticalRandom=criticalRandom;
    const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(run,'grade-five-critical');
    const mark=report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.hitKey.startsWith('cn-mark:'));
    expect(mark).toHaveLength(1);
    return mark[0].delta;
  });
  expect(damage[0]).toBeGreaterThan(damage[1]);expect(Math.abs(damage[0]-2*damage[1])).toBeLessThanOrEqual(1);
});
it('acquires the grade-four light mark from the source Q and produces actual light additional damage',()=>{
  const reports=[3,4,5].map(grade=>{
    const r=request(grade,1,qe);r.baseline.initialEnergy=100;
    r.actions=[createCnPlanningActionDraft({id:'high-q',skillId:10101013,startMs:0})];
    const input=createCnPlanningCalculationInput(r);
    const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(run,'high-grade-q');
    const gain=report.effects.light.filter(j=>j.kind==='gain');
    expect(gain).toHaveLength(grade>=4?1:0);
    const extra=report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.hitKey.includes('light-after-damage')&&d.delta>0);
    expect(extra.length>0).toBe(grade>=4);
    return {grade,totals:report.totals,gain,extra,bond:report.effects.bond};
  });
  expect(reports[2].extra.reduce((s,d)=>s+d.delta,0)).toBeGreaterThan(reports[1].extra.reduce((s,d)=>s+d.delta,0));
  writeFileSync(new URL('../../../work/visual-continuation/planning-high-grade-q-light-20261016.json',import.meta.url),JSON.stringify(reports,null,2));
});
