import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const request=(nativePanel=0)=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,grade:1,nativePanel},
  actions:[0,1400,4000].map((startMs,i)=>createCnPlanningActionDraft({id:`grade-one-${i}`,skillId:i===2?10101001:10101010,startMs}))});
it.each([0,1])('naturally bursts after two heavies at grade one with native panel %i',nativePanel=>{
  const r=request(nativePanel),input=createCnPlanningCalculationInput(r);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),cn=run.trace.cnCombat;
  expect(run.compilation.scenario.cnCounterDerivations).toMatchObject([{sourceActionId:'grade-one-1',timeMs:2680}]);
  expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:'grade-one-2',skillId:10101001,startMs:4000});
  expect(cn.cnCounterTriggers.pendingExecutions).toHaveLength(0);
  expect(cn.cnLayerInjections.filter(j=>j.applied).reduce((sum,j)=>sum+j.amount.value,0)).toBe(112);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(2);
  expect(cn.cnActionProgramRuns.formSelections.map(s=>s.formIndex)).toEqual([0,1,2,1]);
  const effects=resolveActiveEffectsAt(run.simulation.effectTimeline,4020,{targetKind:'actor',targetId:'actor-101010',calculatorOnly:true});
  expect(effects.find(e=>e.effectName==='结缘定弦增伤')?.modifiers).toMatchObject([{attributeId:21,valueRaw:2000}]);
  writeFileSync(new URL(`../../../work/visual-continuation/planning-grade-one-${nativePanel}-evidence-20261016.json`,import.meta.url),JSON.stringify({
    damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0),
    burst:run.compilation.scenario.cnCounterDerivations,grade:run.compilation.scenario.actors[0].cultivation.grade,
    actorPanel:run.compilation.scenario.actors[0].cnCultivationAttributes?.source},null,2));
});
it('does not replay the old third heavy through the already-triggered grade-one burst',()=>{
  const r=request();r.actions[2]=createCnPlanningActionDraft({id:'old-third-heavy',skillId:10101010,startMs:2800});
  const input=createCnPlanningCalculationInput(r);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('资源已触发爆发');
});
