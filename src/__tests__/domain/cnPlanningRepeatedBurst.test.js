import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

it('recharges through ordinary A5 and executes a second burst before the next semantic normal input',()=>{
  const sequence=[[10101010,0],[10101010,1400],[10101010,2800],
    [10101001,5400],[10101001,6700],[10101001,8140],[10101010,9040],
    [10101001,10140],[10101001,11440],[10101001,12880],[10101010,13780],
    [10101001,14880],[10101001,15680],[10101001,16280],
    // A5's special-heavy window now ends at 18200ms; wait one update for
    // its ordinary-heavy source window rather than changing the input kind.
    [10101010,18220],[10101010,19620],[10101010,21020],[10101001,23620]];
  const request={planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,baseline:{...CN_PLANNING_REFERENCE_BASELINE},
    actions:sequence.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:`cycle-${i}`,skillId,startMs}))};
  const input=createCnPlanningCalculationInput(request);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),cn=run.trace.cnCombat;
  expect(run.compilation.scenario.cnCounterDerivations).toHaveLength(2);
  expect(cn.cnCounterTriggers.pendingExecutions).toHaveLength(0);
  expect(cn.cnCounterTriggers.requests.filter(r=>r.kind==='cast-skill').every(r=>r.executionStatus==='expanded-action')).toBe(true);
  expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:'cycle-17',skillId:10101001,startMs:23620});
  expect(run.compilation.scenario.actions.filter(a=>['cycle-14','cycle-15','cycle-16'].includes(a.id)).map(a=>a.skillId))
    .toEqual([10101010,10101010,10101010]);
  expect(cn.cnActionProgramRuns.formSelections.at(-1).formIndex).toBe(1);
  expect(cn.cnLayerInjections.filter(j=>j.applied).reduce((sum,j)=>sum+j.amount.value,0)).toBe(210);
  expect(cn.cnIndependentAttributeSnapshots).toHaveLength(5);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(3);
  expect(resolveActiveEffectsAt(run.simulation.effectTimeline,23640,{targetKind:'actor',targetId:'actor-101010',calculatorOnly:true})
    .filter(e=>e.effectId.startsWith('cn-native-counter:'))).toHaveLength(0);
  writeFileSync(new URL('../../../work/visual-continuation/planning-repeated-burst-evidence-20261016.json',import.meta.url),JSON.stringify({
    damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0),
    wind:cn.cnWindMarkGains.journal.at(-1).after,bursts:run.compilation.scenario.cnCounterDerivations,
    actions:run.compilation.scenario.actions.map(a=>({id:a.id,skillId:a.skillId,startMs:a.startMs,endMs:a.endMs})),
    forms:cn.cnActionProgramRuns.formSelections.map(s=>({actionId:s.actionId,formIndex:s.formIndex}))},null,2));
  expect(request.actions).toHaveLength(18);
  request.actions.at(-1).startMs=run.compilation.scenario.cnCounterDerivations.at(-1).timeMs;
  const simultaneous=createCnPlanningCalculationInput(request);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:simultaneous.gameData}).simulate(simultaneous))
    .toThrow('simultaneous input and counter cast');
},120000);
