import {it,expect} from 'vitest';
import ordinary from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import enhanced from '../../data/cnPlanningSupportedQNormal.json';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
it('stops the burst at an actual normal-input permission window and resolves the current attack form',()=>{
  const x=structuredClone(ordinary),c=x.cnCombatContract;
  const t=enhanced.cnCombatContract.automaticActionPrograms.templates.find(t=>t.skillId===10101001);
  if(!c.automaticActionPrograms.templates.some(t=>t.skillId===10101001)) {
    c.automaticActionPrograms.templates.push(structuredClone(t));c.actionLayerBindings.catalog.programs.push(structuredClone(t.program));
  }
  c.postCounterInputs={policy:'standing-source-permission-reference',inputs:[{sourceActionId:'burst',actionId:'after-burst',inputType:1,timeMs:5400,durationMs:3600}]};
  const core=createCanonicalHeadlessCombatCore({gameData:x.gameData}),run=core.simulate(x);
  expect(run.compilation.scenario.actions.find(a=>a.id==='burst').endMs).toBe(5400);
  expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:'after-burst',skillId:10101001,startMs:5400});
  expect(run.trace.cnCombat.cnActionProgramRuns.formSelections.at(-1)).toMatchObject({formIndex:1,basis:'skill-index-state'});
  expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.actionId==='after-burst'&&d.trackKey==='enemyHpDamage')).toHaveLength(9);
  expect(run.trace.cnCombat.cnCounterTriggers.pendingExecutions).toHaveLength(0);
  c.postCounterInputs.inputs[0].timeMs=5300;
  expect(()=>core.simulate(x)).toThrow('attack permission window');
  c.postCounterInputs.inputs[0].timeMs=5400;c.postCounterInputs.inputs[0].inputType=2;
  expect(()=>core.simulate(x)).toThrow('terminal burst');
});
