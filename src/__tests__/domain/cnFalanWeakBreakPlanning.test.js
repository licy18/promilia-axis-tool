import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
function run(targetToughness=76,data=source){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:111001}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,targetToughness},
    actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:111001,skillId:11100112,startMs:0})]},data));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('settles the real Falan break callback after its breaking HP result and changes later HP through the original target property',()=>{
  const actual=run(),data=structuredClone(source),field=data.objects.find(row=>row.data.fields.elementConfigId===111001510).data.fields;
  field.formulaParams.fields.formulaParamValues[6]=0;field.functionParams[6]=0;
  const disabled=run(76,data),entry=actual.targetWeakBreak.transitions[0];
  expect(entry).toMatchObject({timeMs:520,from:'none',to:'breaking'});
  const hit=(report,id)=>report.deltas.find(row=>row.hitKey===id&&row.trackKey==='enemyHpDamage');
  expect(hit(actual,entry.causedByHitKey).delta).toBe(hit(disabled,entry.causedByHitKey).delta);
  expect(actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.timeMs<=520)
    .every(row=>row.delta===hit(disabled,row.hitKey).delta)).toBe(true);
  expect(actual.totals.enemyHpDamage).toBe(2049);expect(disabled.totals.enemyHpDamage).toBe(1820);
  expect(actual.totals.enemyToughnessDamage).toBe(102);expect(disabled.totals.enemyToughnessDamage).toBe(102);
  expect(actual.effects.targetElements.find(row=>row.kind==='target-property-apply'&&row.elementId===111001512))
    .toMatchObject({timeMs:520,valueRaw:-1500,lifetime:{expiresAtMs:10520}});
  expect(actual.unhandled.targetEffects.some(row=>row.elementId===111001510)).toBe(false);
  expect(actual.targetWeakBreak).toMatchObject({state:'none',currentPoint:76});
  expect(actual.wholeCharacterAccepted).toBe(false);
  expect(parseCnHeadlessReport(actual)).toBe(actual);
  expect(parseCnHeadlessReport({...actual,targetWeakBreak:{...actual.targetWeakBreak,currentPoint:'76'}})).toBeNull();
  expect(parseCnHeadlessReport({...actual,targetWeakBreak:{...actual.targetWeakBreak,parameters:{breakSeconds:'11',endSeconds:1}}})).toBeNull();
  writeFileSync('work/cn-team-switch/falan-break-hp-proof.json',JSON.stringify({threshold:76,breakingHit:{actual:hit(actual,entry.causedByHitKey),
    disabled:hit(disabled,entry.causedByHitKey)},actualTotals:actual.totals,disabledTotals:disabled.totals,transitions:actual.targetWeakBreak.transitions,
    trigger:actual.effects.targetElements.filter(row=>row.kind==='target-source-event-trigger'),wholeCharacterAccepted:false},null,2));
},30000);
it('keeps the source listener registered without injecting its property before a real break',()=>{
  const report=run(10000);expect(report.targetWeakBreak.transitions).toEqual([]);
  expect(report.effects.targetElements.some(row=>row.kind==='target-event-listener'&&row.elementId===111001510)).toBe(true);
  expect(report.effects.targetElements.some(row=>row.kind==='target-property-apply'&&row.elementId===111001512)).toBe(false);
  expect(report.unhandled.targetEffects.some(row=>row.elementId===111001510)).toBe(false);
},30000);
