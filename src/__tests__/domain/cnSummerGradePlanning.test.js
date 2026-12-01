import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
// Recorded through the original public E -> whole-normal append -> Q flow.
const skills=[10900212,...Array(6).fill(10900201),10900213];
const times=[0,5320,5700,6060,6860,7780,8940,13500];
function run(targetToughness=25,disabled=[]){
  const raw=structuredClone(source);
  for(const object of [...raw.objects,...raw.gradeSource.objects])if(disabled.includes(object.data.fields.elementConfigId)){
    object.data.fields.formulaParams.fields.formulaParamValues[0]=0;object.data.fields.functionParams[0]=0;}
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:109002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6,targetToughness},
    actions:skills.map((skillId,i)=>createCnPlanningActionDraft({catalog,id:`summer-${i}`,characterId:109002,skillId,startMs:times[i]}))},raw));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
const hpAt=(r,time)=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.timeMs===time).reduce((n,d)=>n+d.delta,0);
it('uses the actual target Vitals for each output, retaining the consuming hit bonus and clearing subsequent hits',()=>{
  const actual=run(),neutral=run(25,[109002410]);
  expect(actual.pendingDamageActions).toEqual([]);expect(parseCnHeadlessReport(actual)).toBe(actual);
  expect(actual.targetWeakBreak.elementTransitions.map(e=>[e.timeMs,e.operation])).toEqual([[340,'apply'],[5420,'consume'],[15760,'apply'],[26760,'remove']]);
  for(const at of [200,320,5520,5840,15740])expect(hpAt(actual,at)).toBe(hpAt(neutral,at));
  for(const at of [420,520,5420,16100])expect(hpAt(actual,at)).toBeGreaterThan(hpAt(neutral,at));
  expect(actual.totals.enemyToughnessDamage).toBe(neutral.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(neutral.totals.selfEnergyChange);
  const checks=actual.effects.layers.filter(e=>e.kind==='native-damage-property-condition');
  expect(checks.find(e=>e.timeMs===5420)).toMatchObject({elementId:109002410,conditionElementId:40,count:1,passed:true});
  expect(checks.find(e=>e.timeMs===5520)).toMatchObject({count:0,passed:false});
  for(const id of [43,41]){
    expect(actual.effects.targetElements.filter(e=>e.elementId===id&&['target-property-apply','target-control-immunity-fixed-reference'].includes(e.kind)))
      .toEqual([expect.objectContaining({timeMs:5420,lifetime:expect.objectContaining({expiresAtMs:8440})})]);
  }
  expect(actual.unhandled.targetEffects.some(e=>[40,41,43].includes(e.elementId))).toBe(false);
  expect(actual.passiveStartup.some(e=>e.skillId===10900262)).toBe(false);
  writeFileSync('work/cn-team-switch/summer-six-conditional-proof.json',JSON.stringify({skills,times,targetToughness:25,
    actual:{totals:actual.totals,point:actual.targetWeakBreak,deltas:actual.deltas,checks,
      target:actual.effects.targetElements.filter(e=>[41,43].includes(e.elementId))},
    neutral:{totals:neutral.totals,deltas:neutral.deltas},wholeCharacterAccepted:false},null,2)+'\n');
},60000);
it('keeps the conditional extra inactive without a real break while the separate permanent chord-six extra remains active',()=>{
  const actual=run(100000),noConditional=run(100000,[109002410]),noPermanent=run(100000,[109002413]);
  expect(actual.targetWeakBreak.transitions).toEqual([]);expect(actual.totals).toEqual(noConditional.totals);
  expect(actual.effects.layers.filter(e=>e.kind==='native-damage-property-condition').every(e=>!e.passed&&e.count===0)).toBe(true);
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(noPermanent.totals.enemyHpDamage);
  expect(actual.totals.enemyToughnessDamage).toBe(noPermanent.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(noPermanent.totals.selfEnergyChange);
  writeFileSync('work/cn-team-switch/summer-six-no-break-proof.json',JSON.stringify({actual:actual.totals,noConditional:noConditional.totals,
    noPermanent:noPermanent.totals,wholeCharacterAccepted:false},null,2)+'\n');
},60000);
