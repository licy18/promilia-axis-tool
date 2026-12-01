import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import entry from '../../data/cnPlanningSupportedEntry.json';
import heavy from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import e from '../../data/cnPlanningSupportedE.json';
import qe from '../../data/cnPlanningSupportedQE.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const build=(grade,template,actions,baseline={})=>createCnPlanningCalculationInput({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,grade,nativePanel:1,...baseline},actions});
it.each([[10101012,e,1691],[10101013,qe,9191]])('supports source grade-six skill %i with its own native damage tags',(skillId,template,total)=>{
  const x=build(6,template,[createCnPlanningActionDraft({id:'six-skill',skillId,startMs:0})],{initialEnergy:skillId===10101013?100:0});
  const run=createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x),cn=run.trace.cnCombat;
  writeFileSync(`work/cn-team-switch/before-damage-grade-six-skill-${skillId}.json`,JSON.stringify({
    damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0),triggers:cn.cnHeroGradeElements,
    hits:cn.threeValue.snapshots.filter(s=>s.trackKey==='enemyHpDamage').map(s=>({hitKey:s.hitKey,timeMs:s.timeMs,
      trace:s.runtimeCalculatorInvocation.output.calculationTrace}))},null,2));
  expect(cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)).toBe(total);
  const triggers=cn.cnHeroGradeElements.filter(j=>j.operation==='before-damage');
  if(skillId===10101012)expect(triggers).toHaveLength(0);
  else {
    expect(triggers).toMatchObject([{timeMs:4680,damageElementId:997,affectsTriggeringOutput:true,calculationPhase:'before-output'}]);
    const trace=cn.threeValue.snapshots.find(s=>s.hitKey===triggers[0].hitKey&&s.trackKey==='enemyHpDamage').runtimeCalculatorInvocation.output.calculationTrace;
    expect(trace.find(t=>t.name==='general').value/trace.find(t=>t.name==='element').value).toBeCloseTo(1.53,4);
    expect(trace.find(t=>t.name==='native-mastery-critical-property').value).toBe(0.1999969482421875);
  }
});
it('applies the grade-six BeforeDamage property before the entry hit critical decision',()=>{
  const runs=[0.3,0.1].map(sample=>{
    const x=build(6,entry,[createCnPlanningActionDraft({id:'six-entry',skillId:10101021,startMs:0})]);
    x.cnCombatContract.automaticWindConsumption.damageByActor['actor-101010'].criticalRandom=sample;
    return createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x);
  });
  const total=run=>run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0);
  expect(total(runs[1])).toBeGreaterThan(total(runs[0]));
  const triggers=runs[1].trace.cnCombat.cnHeroGradeElements.filter(j=>j.operation==='before-damage');
  expect(triggers).toMatchObject([{admitted:true,affectsTriggeringOutput:true,calculationPhase:'before-output'}]);
  const hitKey=triggers[0].hitKey,values=runs.map(run=>run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')),
    traces=runs.map(run=>run.trace.cnCombat.threeValue.snapshots.find(s=>s.hitKey===hitKey&&s.trackKey==='enemyHpDamage').runtimeCalculatorInvocation.output.calculationTrace);
  writeFileSync('work/cn-team-switch/before-damage-grade-six-entry-causal.json',JSON.stringify({diagnosticOnly:true,samples:[0.3,0.1],hitKey,
    runs:runs.map(run=>({deltas:run.trace.cnCombat.threeValue.runtimeDeltas,triggers:run.trace.cnCombat.cnHeroGradeElements,
      hits:run.trace.cnCombat.threeValue.snapshots.filter(s=>s.trackKey==='enemyHpDamage').map(s=>({hitKey:s.hitKey,timeMs:s.timeMs,
        hp:s.runtimeCalculatorInvocation.output.hpDelta,steps:s.runtimeCalculatorInvocation.output.calculationTrace}))}))},null,2)+'\n');
  expect(traces.map(trace=>trace.find(t=>t.name==='mastery-critical').value/trace.find(t=>t.name==='mastery').value)).toEqual([1,2]);
  // Invocation metadata contains the deliberately different input sample even
  // on other packets. Compare their actual identities, clocks and values.
  const semantic=rows=>rows.map(row=>[row.hitKey,row.timeMs,row.trackKey,row.delta]);
  expect(semantic(values[1].filter(row=>row.hitKey!==hitKey))).toEqual(semantic(values[0].filter(row=>row.hitKey!==hitKey)));
  const otherTracks=run=>run.trace.cnCombat.threeValue.runtimeDeltas.filter(row=>row.trackKey!=='enemyHpDamage');
  expect(semantic(otherTracks(runs[1]))).toEqual(semantic(otherTracks(runs[0])));
  expect(total(runs[1])-total(runs[0])).toBe(values[1].find(row=>row.hitKey===hitKey).delta-values[0].find(row=>row.hitKey===hitKey).delta);
  const trigger=triggers[0],timeline=runs[1].simulation.effectTimeline;
  expect(resolveActiveEffectsAt(timeline,trigger.timeMs+20,{targetKind:'actor',targetId:'actor-101010',calculatorOnly:true})
    .find(e=>e.effectName==='六弦超限会心')?.modifiers[0].valueRaw).toBe(1500);
});
it('consumes two wind marks, refunds one and applies the bond overlimit modifier in the source input chain',()=>{
  const sequence=[[10101010,0],[10101010,1400],[10101001,4000],[10101001,5300],[10101001,6740],[10101010,7640]];
  const x=build(6,heavy,sequence.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:`six-${i}`,skillId,startMs})));
  const run=createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x),cn=run.trace.cnCombat;
  expect(cn.cnWindMarkGains.resolvedConsumptions.map(c=>c.count)).toContain(2);
  expect(cn.cnWindMarkGains.refundTriggers).toHaveLength(1);
  expect(cn.cnWindMarkGains.refundTriggers[0].status).toBe('injected');
  expect(cn.cnHeroGradeElements.filter(j=>j.operation==='before-damage').length).toBeGreaterThan(0);
  const modifiers=run.simulation.effectTimeline.input.commands.filter(c=>c.effectName==='结缘超限增伤').flatMap(c=>c.modifiers);
  expect(modifiers).toContainEqual(expect.objectContaining({attributeId:21,valueRaw:3000,propertyTags:[307]}));
  writeFileSync('work/cn-team-switch/before-damage-grade-six-heavy.json',JSON.stringify({
    wind:cn.cnWindMarkGains.journal,refund:cn.cnWindMarkGains.refundTriggers,grade:cn.cnHeroGradeElements,
    snapshots:cn.cnIndependentAttributeSnapshots,damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
});
it('inherits a dynamically acquired critical buff into later independent tails and refreshes it on later linked damage',()=>{
  const sequence=[[10101010,0],[10101010,1400],[10101001,4000],[10101001,5300],[10101001,6740],[10101010,7640]];
  const actions=sequence.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:`inherit-${i}`,skillId,startMs}));
  const simulate=(horizon)=>{
    const x=build(6,heavy,actions);x.cnCombatContract.automaticWindConsumption.damageByActor['actor-101010'].criticalRandom=0.1;
    if(horizon)x.project.time.durationMs=horizon;
    return createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x);
  };
  let run=simulate(),parent=actions.at(-1).id;
  for(let i=0;i<3;i++) {
    const bridge=run.trace.cnCombat.cnActionBridges.journal.find(j=>j.kind==='update-begin'&&j.bridgeId.includes(`"${parent}"`)&&j.timeMs%100===0);
    expect(bridge).toBeDefined();parent=`inherit-follow-${i}`;
    actions.push(createCnPlanningActionDraft({id:parent,skillId:10101001,startMs:bridge.timeMs}));run=simulate();
  }
  const firstTrigger=run.trace.cnCombat.cnHeroGradeElements.find(j=>j.operation==='before-damage');
  const snapshots=run.trace.cnCombat.cnIndependentAttributeSnapshots;
  expect(snapshots).toHaveLength(4);
  expect(snapshots.filter(s=>s.timeMs<firstTrigger.timeMs).every(s=>!s.modifiers.some(m=>m.attributeId===231))).toBe(true);
  expect(snapshots.filter(s=>s.timeMs>firstTrigger.timeMs).every(s=>s.modifiers.some(m=>m.attributeId===231&&m.valueRaw===1500))).toBe(true);
  const window=run.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId===parent&&w.sourceSkillId===10101042);
  expect(window).toBeDefined();
  actions.push(createCnPlanningActionDraft({id:'inherit-next-heavy',skillId:10101010,startMs:window.observedUpdateTimes.find(t=>t%100===0)}));
  run=simulate(35000);const cn=run.trace.cnCombat,triggers=cn.cnHeroGradeElements.filter(j=>j.operation==='before-damage');
  expect(triggers.length).toBeGreaterThan(1);
  const refreshed=resolveActiveEffectsAt(run.simulation.effectTimeline,firstTrigger.timeMs+15020,{targetKind:'actor',targetId:'actor-101010',calculatorOnly:true});
  expect(refreshed.some(e=>e.effectName==='六弦超限会心')).toBe(true);
  expect(resolveActiveEffectsAt(run.simulation.effectTimeline,triggers.at(-1).timeMs+15000,
    {targetKind:'actor',targetId:'actor-101010',calculatorOnly:true}).some(e=>e.effectName==='六弦超限会心')).toBe(false);
  const critical=triggers.map(t=>cn.threeValue.snapshots.find(s=>s.trackKey==='enemyHpDamage'&&s.hitKey===t.hitKey)
    .runtimeCalculatorInvocation.output.calculationTrace);
  expect(critical.map(trace=>trace.find(t=>t.name==='native-mastery-critical-property').value)).toEqual([0.1999969482421875,0.1999969482421875]);
  expect(critical.map(trace=>trace.find(t=>t.name==='mastery-critical').value/trace.find(t=>t.name==='mastery').value)).toEqual([2,2]);
  writeFileSync('work/cn-team-switch/before-damage-grade-six-inheritance.json',JSON.stringify({
    inputs:actions.map(a=>({skillId:a.skillId,startMs:a.startMs})),triggers,snapshots:cn.cnIndependentAttributeSnapshots,
    wind:cn.cnWindMarkGains.journal,damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
},60000);
