import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import legacy from '../../data/cnPlanningSupportedEntry.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,inspectCnPlanningCalculation,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const request=(actions,grade=2)=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,inputPolicy:'source-windows',
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100,grade},actions:actions.map(([skillId,startMs],i)=>
    createCnPlanningActionDraft({id:`entry-sequence-${i}`,skillId,startMs}))});
const simulate=r=>{const input=createCnPlanningCalculationInput(r);return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);};

it.each([0,2])('migrates initial entry grade %i to source stopping without changing its damage or conditional effects',grade=>{
  const r=request([[10101021,0]],grade),run=simulate(r),old=simulate({...r,template:legacy,inputPolicy:'auto'});
  const report=createCnResultReport(run),previous=createCnResultReport(old);
  expect(report.totals).toEqual(previous.totals);
  expect(report.mainSkillLifecycles).toMatchObject([{skillId:10101021,configuredFrameCount:295,finalFrame:294,
    termination:'configured-frame-count',entityRemovalApplicable:false}]);
  expect(report.planningAdapter.initialEntry).toMatchObject({sourceSlot:203,prerequisitesAssumedSatisfied:true});
  expect(report.effects.entryConditions).toMatchObject([{grade,admitted:grade>=2}]);
  expect(run.compilation.scenario.actions[0].endMs).toBe(report.mainSkillLifecycles[0].stoppedAtMs);
  writeFileSync(new URL(`../../../work/visual-continuation/planning-entry-sequence-grade-${grade}-20261017.json`,import.meta.url),JSON.stringify({
    total:report.totals,life:report.mainSkillLifecycles,conditions:report.effects.entryConditions,
    windows:report.interruptWindows.map(w=>({ordinal:w.ordinal,start:w.startMs,end:w.endMs,inputPermissions:w.inputPermissions,
      first:w.observedUpdateTimes[0],last:w.observedUpdateTimes.at(-1)}))},null,2));
});

it('continues initial entry through actual E/Q permission and keeps its attack buff across cancellation',()=>{
  const run=simulate(request([[10101021,0],[10101012,2500],[10101013,2520]])),report=createCnResultReport(run);
  expect(run.compilation.scenario.actions.map(a=>[a.skillId,a.startMs,a.endMs]).slice(0,2)).toEqual([[10101021,0,2500],[10101012,2500,2520]]);
  expect(report.postCounterInputs).toMatchObject([{inputType:3,skillId:10101012,policy:'standing-source-permission-reference'},
    {inputType:4,skillId:10101013,policy:'standing-source-permission-reference'}]);
  const active=resolveActiveEffectsAt(run.simulation.effectTimeline,2600,{targetKind:'actor',targetId:'actor-101010',calculatorOnly:true});
  expect(active.find(e=>e.effectName==='小玉攻击力被动').stacks).toBe(4);
  expect(report.mainSkillLifecycles[0]).toMatchObject({termination:'source-input-interruption',stoppedAtMs:2500});
  expect(report.effects.wind.some(e=>e.kind==='gain'&&e.id.includes(':entry-wind:'))).toBe(true);
  expect(report.wholeCharacterAccepted).toBe(false);
  writeFileSync(new URL('../../../work/visual-continuation/planning-entry-mixed-20261017.json',import.meta.url),JSON.stringify(report,null,2));
});

it('allows a normal after natural entry stop and still requires the source permission before it',()=>{
  expect(()=>simulate(request([[10101021,0],[10101001,100]]))).toThrow('来源输入屏蔽');
  const run=simulate(request([[10101021,0],[10101001,7000]]));
  expect(run.compilation.scenario.actions.at(-1).skillId).toBe(10101001);
  expect(run.compilation.scenario.cnPostCounterInputDerivations[0]).toMatchObject({inputType:1,policy:'standing-main-player-stopped-reference'});
});

it('does not treat an explicit initial entry as permission to re-enter or to bypass its precondition declaration',()=>{
  const after=request([[10101012,0],[10101021,2500]]),repeat=request([[10101021,0],[10101021,7000]]);
  expect(inspectCnPlanningCalculation(after).issues.join('；')).toContain('实际切人调度');
  expect(()=>simulate(repeat)).toThrow('实际切人调度');
  const input=createCnPlanningCalculationInput(request([[10101021,0]]));
  delete input.cnCombatContract.sourceInputSequence.initialEntry;
  expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('explicit entry precondition');
});

it('checks live energy and the normal E cooldown after entry instead of admitting paid casts from the entry reference',()=>{
  const unpaid=request([[10101021,0],[10101013,20]]);unpaid.baseline.initialEnergy=0;
  expect(()=>simulate(unpaid)).toThrow('insufficient SP');
  expect(()=>simulate(request([[10101021,0],[10101012,2500],[10101012,6000]]))).toThrow('冷却');
});

it('keeps source input ignore separate from an open permission, and releases its handles at the terminal frame',()=>{
  const alone=simulate(request([[10101021,0]])),report=createCnResultReport(alone),window=report.inputControls.ignoreWindows[0];
  expect(report.interruptWindows.some(w=>w.inputPermissions.skill2&&w.observedUpdateTimes.includes(1600))).toBe(true);
  expect(window).toMatchObject({startFrame:0,endFrame:100,endMs:1680,firstBlockedAtMs:0,lastBlockedAtMs:1660});
  expect(window.playerInputTypes).toContain(5);expect(window.playerInputTypes).not.toContain(6);
  expect(()=>simulate(request([[10101021,0],[10101012,1600]]))).toThrow('来源输入屏蔽');
  const released=simulate(request([[10101021,0],[10101012,1680],[10101013,1700]]));
  expect(released.compilation.scenario.actions[1].startMs).toBe(1680);
  expect(released.compilation.scenario.cnPostCounterInputDerivations[0]).toMatchObject({inputType:3,timeMs:1680});
  writeFileSync(new URL('../../../work/visual-continuation/input-controls-binding-20261017.json',import.meta.url),JSON.stringify({
    runtimeBound:true,asynchronousCameraAcquisitionObserved:false,controls:report.inputControls,
    releasedActions:released.compilation.scenario.actions.map(({id,skillId,startMs,endMs})=>({id,skillId,startMs,endMs}))},null,2));
});

it('applies source camera skipping without deleting input-ignore sources, and lets an unsuppressed Q interrupt the camera',()=>{
  const skipped=request([[10101021,0],[10101012,1600]]);skipped.baseline.skillTimelineEnabled=0;
  const report=createCnResultReport(simulate(skipped));
  expect(report.inputControls.cameraPolicy).toBe('disabled-skill-timeline-reference');
  expect(report.inputControls.ignoreWindows[0].blockedUpdateTimes).toEqual([]);
  expect(report.inputControls.ignoreWindows[0].playerInputTypes).toContain(5);
  const interrupted=createCnResultReport(simulate(request([[10101021,0],[10101013,20],[10101012,9000]])));
  expect(interrupted.inputControls.ignoreWindows.find(w=>w.skillId===10101021)).toMatchObject({endMs:20,endReason:'interrupted'});
  expect(interrupted.actions.at(-1)).toMatchObject({skillId:10101012,startMs:9000});
});

it('rejects omitted source ignore instructions and direct bridge routes that would bypass the native input checks',()=>{
  const root=createCnPlanningCalculationInput(request([[10101021,0]])),missing=structuredClone(root);
  const t=missing.cnCombatContract.automaticActionPrograms.templates.find(t=>t.skillId===10101021);
  t.selectedOrdinals=t.selectedOrdinals.filter(n=>n!==8);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:missing.gameData}).simulate(missing)).toThrow('complete source input-ignore');
  delete root.cnCombatContract.sourceInputSequence;
  root.cnCombatContract.automaticActionBridges.inputs=[{actionId:root.project.actions[0].id,timeMs:1600,skillEventType:3,inputType:3,routing:'active-cast-skill'}];
  expect(()=>createCanonicalHeadlessCombatCore({gameData:root.gameData}).simulate(root)).toThrow('来源输入屏蔽');
});
