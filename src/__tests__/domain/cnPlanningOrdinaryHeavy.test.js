import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
it('continues a full post-burst normal chain into heavy without losing counter derivation or independent tails',()=>{
  const request={planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,baseline:{...CN_PLANNING_REFERENCE_BASELINE},
    actions:[0,1400,2800,5400].map((startMs,i)=>createCnPlanningActionDraft({id:`chain-${i}`,skillId:i===3?10101001:10101010,startMs}))};
  const simulate=()=>{const x=createCnPlanningCalculationInput(request);return createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x);};
  let run=simulate(),parent='chain-3';const times=[];
  for(let i=0;i<2;i++) {
    const bridge=run.trace.cnCombat.cnActionBridges.journal.find(j=>j.kind==='update-begin'&&j.bridgeId.includes(`"${parent}"`)&&j.timeMs%100===0);
    expect(bridge).toBeDefined();times.push(bridge.timeMs);
    const id=`continued-${i}`;
    request.actions.push(createCnPlanningActionDraft({id,skillId:10101001,startMs:bridge.timeMs}));
    run=simulate();parent=id;
  }
  const hits=run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  expect(hits.filter(d=>d.actionId===parent)).toHaveLength(5);
  const window=run.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId===parent&&w.sourceSkillId===10101042);
  const time=window.observedUpdateTimes.find(t=>t%100===0);times.push(time);
  request.actions.push(createCnPlanningActionDraft({id:'continued-heavy',skillId:10101010,startMs:time}));
  run=simulate();
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101010,10101010,10101010,10101010,10101001,10101004,10101005,10101042]);
  expect(run.compilation.scenario.cnCounterDerivations).toHaveLength(1);
  expect(run.compilation.scenario.cnBridgeDerivations).toHaveLength(5);
  expect(run.trace.cnCombat.cnActionProgramRuns.formSelections.map(s=>s.formIndex)).toEqual([0,1,0,2,1,1,1,1]);
  expect(run.trace.cnCombat.cnIndependentAttributeSnapshots).toHaveLength(2);
  expect(run.trace.cnCombat.cnWindMarkGains.journal.at(-1).after).toBe(1);
  expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.actionId===parent&&d.trackKey==='enemyHpDamage')).toHaveLength(5);
  writeFileSync(new URL('../../../work/visual-continuation/planning-post-burst-chain-evidence-20261016.json',import.meta.url),JSON.stringify({times,
    damage:run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0),
    actions:run.compilation.scenario.actions.map(a=>({id:a.id,skillId:a.skillId,startMs:a.startMs,endMs:a.endMs}))},null,2));
  request.actions[4].startMs=5500;
  expect(()=>simulate()).toThrow('observed active bridge');
},30000);
it('binds the edited normal after an automatic burst, preserving current-state form selection',()=>{
  const request={planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,baseline:{...CN_PLANNING_REFERENCE_BASELINE},
    actions:[0,1400,2800,5400].map((startMs,i)=>createCnPlanningActionDraft({id:`edit-${i}`,skillId:i===3?10101001:10101010,startMs}))};
  const input=createCnPlanningCalculationInput(request),core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),run=core.simulate(input);
  expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:'edit-3',skillId:10101001,startMs:5400});
  expect(run.trace.cnCombat.cnActionProgramRuns.formSelections.at(-1).formIndex).toBe(1);
  expect(run.trace.cnCombat.cnWindMarkGains.journal.at(-1).after).toBe(2);
  writeFileSync(new URL('../../../work/visual-continuation/planning-post-burst-normal-evidence-20261016.json',import.meta.url),JSON.stringify({
    damage:run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0),
    inputs:run.compilation.scenario.cnPostCounterInputDerivations},null,2));
  request.actions[3].startMs=5300;
  expect(()=>core.simulate(createCnPlanningCalculationInput(request))).toThrow('attack permission window');
},30000);
it.each([1,2,3])('binds %i ordinary heavy inputs and only expands the actually full counter',count=>{
  const request={planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE},actions:[500,1900,3300].slice(0,count).map((startMs,i)=>
      createCnPlanningActionDraft({id:`edit-${i}`,skillId:10101010,startMs}))};
  const input=createCnPlanningCalculationInput(request);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),cn=run.trace.cnCombat;
  expect(cn.cnActionProgramRuns.formSelections.map(s=>s.formIndex)).toEqual(count===3?[0,1,0,2]:[0,1].slice(0,count));
  expect(cn.cnLayerInjections.filter(j=>j.applied).reduce((sum,j)=>sum+j.amount.value,0)).toBe(35*count);
  if(count===3) {
    expect(cn.cnCounterTriggers.pendingExecutions).toHaveLength(0);
    expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:'auto-burst-edit-2',startMs:4580});
    expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(2);
    expect(cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)).toBe(6263);
  }
});
