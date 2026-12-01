import {it,expect} from 'vitest';
import template from '../../data/cnPlanningSupportedNormalHeavy.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const args=(offset=0)=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE},actions:[0,600,1500,2600,3500,4360].map((t,i)=>
    createCnPlanningActionDraft({id:`edited-${i+1}`,skillId:i===5?10101010:10101001,startMs:t+offset}))});
it('keeps the shipped five-normal heavy source contract executable without the planning adapter',()=>{
  const input=structuredClone(template),run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:'normal-heavy',startMs:4360});
  expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((sum,d)=>sum+d.delta,0)).toBe(5500);
});
it('binds edited five normals plus heavy through the actual A5 window and shared snapshot policy',()=>{
  const request=args(500),input=createCnPlanningCalculationInput(request);
  expect(inspectCnPlanningCalculation(request).normalHeavyChain).toBe(true);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),cn=run.trace.cnCombat;
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101001,10101002,10101003,10101004,10101005,10101042]);
  expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:'edited-6',startMs:4860});
  const hits=cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  expect(hits.reduce((s,d)=>s+d.delta,0)).toBe(5500);
  expect(hits.filter(d=>d.actionId==='edited-5').map(d=>d.delta)).toEqual(Array(8).fill(160));
  expect(cn.cnWindMarkGains.resolvedConsumptions.map(e=>[e.actionId,e.count])).toEqual([['edited-6',1]]);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(0);
  expect(request.actions.at(-1).skillId).toBe(10101010);
});
it('rejects misaligned reference times and heavy input before the actual A5 window',()=>{
  const request=args();request.actions[5].startMs=4201;
  expect(inspectCnPlanningCalculation(request).supported).toBe(false);
  request.actions[5].startMs=3600;
  const input=createCnPlanningCalculationInput(request);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('active window');
  request.actions[5].startMs=4200;
  const previous=createCnPlanningCalculationInput(request);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:previous.gameData}).simulate(previous)).toThrow('active window');
});
