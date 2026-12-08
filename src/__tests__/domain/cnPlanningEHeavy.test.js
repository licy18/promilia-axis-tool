import {it,expect} from 'vitest';
import template from '../../data/cnPlanningSupportedEHeavy.json';
import freeTemplate from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const make=(offset=0,level=1,heavyTime=1600)=>{
  const planning=createCurrentCnPlanning(),teamSlots=[{characterId:101010}],baseline={...CN_PLANNING_REFERENCE_BASELINE,skillLevel:level};
  const actions=[createCnPlanningActionDraft({id:'edited-e',skillId:10101012,startMs:offset}),
    createCnPlanningActionDraft({id:'edited-heavy',skillId:10101010,startMs:offset+heavyTime})];
  return {planning,teamSlots,baseline,actions,template};
};
it('turns edited heavy input into the sourced E successor and preserves edited IDs after a time shift',()=>{
  const args=make(500),input=createCnPlanningCalculationInput(args);
  expect(inspectCnPlanningCalculation(args).heavyChain).toBe(true);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  expect(run.compilation.scenario.actions.map(a=>[a.id,a.skillId,a.startMs])).toEqual([
    ['edited-e',10101012,500],['edited-heavy',10101042,2100]]);
  expect(run.trace.cnCombat.cnBulletRuns.ownEvents[0].status).toBe('bound-to-own-effect-handlers');
  expect(args.actions[1].skillId).toBe(10101010);
  expect(run.trace.cnCombat.cnWindMarkGains.refundObserverJournal.some(e=>e.kind==='listener-expired')).toBe(true);
});
it('checks the real interrupt window and preserves parent skill levels',()=>{
  const early=createCnPlanningCalculationInput(make(0,1,100));
  expect(()=>createCanonicalHeadlessCombatCore({gameData:early.gameData}).simulate(early)).toThrow('active window');
  const low=createCnPlanningCalculationInput(make()),high=createCnPlanningCalculationInput(make(0,12));
  const damage=input=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input).trace.cnCombat.threeValue.runtimeDeltas
    .filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0);
  expect(damage(high)).toBeGreaterThan(damage(low));
  const reversed=make();reversed.actions.reverse();reversed.actions[0].startMs=0;reversed.actions[1].startMs=1600;reversed.template=freeTemplate;
  expect(inspectCnPlanningCalculation(reversed)).toMatchObject({supported:true,freeInputChain:true});
  const source=createCnPlanningCalculationInput(reversed),result=createCanonicalHeadlessCombatCore({gameData:source.gameData}).simulate(source);
  expect(result.compilation.scenario.actions.map(a=>[a.skillId,a.startMs,a.endMs])).toEqual([[10101010,0,1600],[10101012,1600,6220]]);
  expect(result.trace.cnCombat.cnActionProgramRuns.mainSkillLifecycles.find(l=>l.actionId==='edited-e'))
    .toMatchObject({configuredFrameCount:260,finalFrame:259,sourceConfiguredStopReached:true});
});
