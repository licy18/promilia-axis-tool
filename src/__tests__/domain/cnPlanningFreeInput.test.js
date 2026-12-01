import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const request=actions=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},actions:actions.map(([skillId,startMs],i)=>
    createCnPlanningActionDraft({id:`free-${i}`,skillId,startMs}))});
const simulate=r=>{const input=createCnPlanningCalculationInput(r);return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);};
it('preserves Q enhancement when a source-permitted normal interrupts its reference window',()=>{
  const result=simulate(request([[10101013,0],[10101001,6000]])),cn=result.trace.cnCombat;
  writeFileSync(new URL('../../../work/visual-continuation/planning-free-q-normal-window-20261017.json',import.meta.url),JSON.stringify({
    forms:cn.cnActionProgramRuns.formSelections,windows:cn.cnActionProgramRuns.interruptWindows,
    bridges:cn.cnActionBridges.journal},null,2));
  expect(cn.cnActionProgramRuns.formSelections.find(s=>s.actionId==='free-1').formIndex).toBe(1);
});
it('cancels E through its source Q permission instead of waiting the 4800ms reference',()=>{
  const r=request([[10101012,0],[10101013,20]]);
  expect(inspectCnPlanningCalculation(r).issues).toEqual([]);
  expect(inspectCnPlanningCalculation(r).freeInputChain).toBe(true);
  const run=simulate(r);
  writeFileSync(new URL('../../../work/visual-continuation/planning-free-e-q20-20261017.json',import.meta.url),JSON.stringify({
    damage:run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
  expect(run.compilation.scenario.actions.map(a=>[a.skillId,a.startMs,a.endMs])).toEqual([[10101012,0,20],[10101013,20,7820]]);
  expect(run.trace.cnCombat.cnActionProgramRuns.mainSkillLifecycles.find(l=>l.actionId==='free-1'))
    .toMatchObject({configuredFrameCount:455,finalFrame:454,sourceConfiguredStopReached:true,entityRemovalApplicable:false});
  expect(run.compilation.scenario.cnPostCounterInputDerivations[0]).toMatchObject({inputType:4,skillSelection:'hero-skillList-input-slot'});
});
it('routes Q, normals, E and heavy through current forms and actual windows while a tail remains alive',()=>{
  const r=request([[10101013,0],[10101001,6000],[10101001,7300],[10101012,8480],[10101001,10800],[10101010,11300]]);
  const run=simulate(r),cn=run.trace.cnCombat;
  writeFileSync(new URL('../../../work/visual-continuation/planning-free-input-first-20261017.json',import.meta.url),JSON.stringify({
    actions:run.compilation.scenario.actions.map(({id,skillId,startMs,endMs})=>({id,skillId,startMs,endMs})),
    forms:cn.cnActionProgramRuns.formSelections,permissions:run.compilation.scenario.cnPostCounterInputDerivations,
    bond:run.simulation.effectTimeline.events.filter(e=>e.effectName?.includes('结缘')).map(({type,timeMs,effectName,sourceIdentity})=>({type,timeMs,effectName,sourceIdentity})),
    independent:cn.cnIndependentAttributeSnapshots,damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
  // Plain A1 has no fixed special-heavy cast window at 500ms: its mode-zero
  // permission restarts the hero's ordinary heavy slot instead.
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101013,10101001,10101004,10101012,10101001,10101010]);
  expect(cn.cnIndependentAttributeSnapshots.length).toBeGreaterThan(0);
  expect(cn.cnActionProgramRuns.formSelections.find(s=>s.actionId==='free-1').formIndex).toBe(1);
  // Q grants bond at 4680ms, not at cast start. Its ten seconds remain
  // active at 10800ms even though Q's animation was interrupted at 6000ms.
  expect(cn.cnActionProgramRuns.formSelections.find(s=>s.actionId==='free-4').formIndex).toBe(1);
  expect(run.simulation.effectTimeline.events.find(e=>e.effectName==='结缘超限强度'&&e.type==='EFFECT_APPLIED').timeMs).toBe(4680);
  expect(run.simulation.effectTimeline.events.find(e=>e.effectName==='结缘超限强度'&&e.type==='EFFECT_REMOVED').timeMs).toBe(14680);
  expect(run.compilation.scenario.cnPostCounterInputDerivations.at(-1)).toMatchObject({inputType:2,skillId:10101010});
});
it('restarts the source normal slot after A5 and continues a second normal chain',()=>{
  const run=simulate(request([0,600,1500,2600,3500,6500,7100].map(t=>[10101001,t])));
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101001,10101002,10101003,10101004,10101005,10101001,10101002]);
  expect(run.trace.cnCombat.cnWindMarkGains.journal).toEqual(expect.arrayContaining([expect.objectContaining({actionId:'free-4',before:0,after:1})]));
});
it('shares cultivation and Flower snapshots across Q cancellation and an E cast after independent birth',()=>{
  const r=request([[10101013,0],[10101001,6000],[10101001,7300],[10101012,8480],[10101001,10800],[10101010,11300]]);
  r.loadoutCatalog={...attributes,effects};
  Object.assign(r.baseline,{nativePanel:1,nativeLoadout:1,grade:6,soulessenceId:10122,soulessenceLevel:50,soulessenceRank:2,
    nativeEquipment:[1370111,1370211,1370311,1370411].map(id=>({id,level:0,quality:0,grade:0}))});
  const result=simulate(r),cn=result.trace.cnCombat,snapshot=cn.cnIndependentAttributeSnapshots.find(s=>s.timeMs===8220);
  expect(snapshot).toBeTruthy();
  expect(snapshot.modifiers.find(m=>m.effectId?.includes('ast_19005704.asset'))).toMatchObject({attributeId:231,valueRaw:350,stacks:2});
  expect(snapshot.modifiers.find(m=>m.effectId?.includes('ast_101010223.asset'))).toMatchObject({attributeId:231,valueRaw:1500});
  expect(cn.cnEquipmentEvents.some(e=>e.eventType===5&&e.timeMs===8480&&e.passed)).toBe(true);
  expect(result.compilation.scenario.actions.find(a=>a.id==='free-3').skillLevel).toBe(3);
});
it('rejects a Q-normal input before the actual restored permission and an unpaid Q',()=>{
  const freezeGap=request([[10101013,0],[10101001,6000],[10101001,7300],[10101012,8400]]);
  expect(()=>simulate(freezeGap)).toThrow('下个已观测许可时点为8480ms');
  const early=request([[10101013,0],[10101001,1000]]);
  expect(()=>simulate(early)).toThrow('未经过来源许可窗口');
  const unpaid=request([[10101012,0],[10101013,20]]);unpaid.baseline.initialEnergy=0;
  expect(()=>simulate(unpaid)).toThrow('insufficient SP');
});
