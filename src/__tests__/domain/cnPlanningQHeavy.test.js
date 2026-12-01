import {it,expect} from 'vitest';
import template from '../../data/cnPlanningSupportedQHeavy.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const make=()=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},actions:[
    createCnPlanningActionDraft({id:'edited-q',skillId:10101013,startMs:500}),
    createCnPlanningActionDraft({id:'edited-heavy',skillId:10101010,startMs:5700})]});
it('maps shifted Q/heavy IDs to one enhanced successor and carries Q wind into consumption',()=>{
  const args=make(),input=createCnPlanningCalculationInput(args);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),cn=run.trace.cnCombat;
  expect(run.compilation.scenario.actions.map(a=>[a.id,a.skillId,a.startMs])).toEqual([
    ['edited-q',10101013,500],['edited-heavy',10101042,5700]]);
  expect(cn.cnActionBridges.requests).toHaveLength(1);
  expect(cn.cnActionBridges.requests[0].inputObservationCount).toBeGreaterThan(1);
  expect(cn.cnActionProgramRuns.formSelections.find(f=>f.actionId==='edited-heavy').formIndex).toBe(1);
  expect(cn.cnWindMarkGains.journal.filter(e=>e.kind==='gain').map(e=>e.timeMs)).toEqual([5180,5180]);
  expect(cn.cnWindMarkGains.resolvedConsumptions.map(e=>[e.actionId,e.count])).toEqual([['edited-heavy',1]]);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(1);
  expect(cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='selfEnergyChange'&&d.delta===-100)).toHaveLength(1);
  expect(args.actions[1].skillId).toBe(10101010);
});
it('requires Q starting energy and rejects an input outside its observed window',()=>{
  const args=make();args.baseline.initialEnergy=0;
  expect(inspectCnPlanningCalculation(args).supported).toBe(false);
  args.baseline.initialEnergy=100;args.actions[1].startMs=600;
  const input=createCnPlanningCalculationInput(args);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('active window');
});
