import {it,expect} from 'vitest';
import template from '../../data/cnPlanningSupportedE.json';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {compileCnHeavyInterruptRequests} from '../../simulation/mechanics/cnActionBridges';
import {buildSpecialHeavyInput,loadSpecialHeavyCooldownSources} from '../../../work/cb3-cn-2302423/build-special-heavy-input.mjs';

it('expands E into its sourced special-heavy successor through the production core',async()=>{
  const input=await buildSpecialHeavyInput(0),c=input.cnCombatContract,e=structuredClone(template);
  const t=e.cnCombatContract.automaticActionPrograms.templates[0];
  const bridge=t.program.instructions.find(i=>i.fields?.skillId===10101042);
  t.selectedOrdinals=[...t.program.instructions.filter(i=>['inject-own','inject-window'].includes(i.opcode)).map(i=>i.ordinal),bridge.ordinal];
  delete t.selectionPolicy;
  c.automaticActionPrograms.templates.unshift(t);
  c.automaticActionPrograms.formRouting='skill-index-state';
  c.actionLayerBindings.catalog.programs.unshift(t.program);
  const objects=[...new Map([...e.cnCombatContract.actionLayerBindings.objects,...c.actionLayerBindings.objects].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])).values()];
  c.actionLayerBindings.objects=objects;c.targetInjections.objects=objects;
  input.project.actions=e.project.actions;input.project.time.durationMs=10000;
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const preview=core.simulate(input);
  const window=preview.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.ordinal===bridge.ordinal);
  const timeMs=window.observedUpdateTimes[0];
  c.automaticActionBridges={initialReady:false,inputs:[{actionId:'E',ordinal:bridge.ordinal,timeMs,skillEventType:3,inputType:2}],
    successors:[{sourceActionId:'E',actionId:'special-heavy',durationMs:4000,skillLevel:1}]};
  const run=core.simulate(input);
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101012,10101042]);
  expect(run.compilation.scenario.actions[0].endMs).toBe(timeMs);
  expect(run.compilation.scenario.actions[1].startMs).toBe(timeMs);
  expect(run.trace.cnCombat.cnBulletRuns.ownEvents).toHaveLength(1);
  expect(run.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.ordinal===bridge.ordinal)).toMatchObject({
    successorExecutionPending:false,successorActionId:'special-heavy',cooldownResetPending:true});
  expect(createCnResultReport(run).unhandled.interruptCooldownResets).toHaveLength(1);
  c.automaticActionBridges.cooldownSources=await loadSpecialHeavyCooldownSources();
  const resolved=core.simulate(input);
  expect(resolved.trace.cnCombat.cnActionBridges.requests[0]).toMatchObject({cooldownResetPending:false,
    cooldownResolution:{status:'source-verified-no-op',sourceCooldownOperation:'skipped-by-source-flag',targetCooldownOperation:'already-zero'}});
  expect(resolved.compilation.scenario.actions[0].cooldownMs).toBe(16000);
  expect(createCnResultReport(resolved).unhandled.interruptCooldownResets).toEqual([]);
  c.automaticActionBridges.cooldownSources.skillRows.find(r=>r.id===10101012).skillShowResponse=1;
  expect(core.simulate(input).trace.cnCombat.cnActionBridges.requests[0].cooldownResetPending).toBe(true);
});

it('observes the real E interrupt window without inventing a continuous-attack successor',()=>{
  const input=structuredClone(template),t=input.cnCombatContract.automaticActionPrograms.templates[0];
  const bridge=t.program.instructions.find(i=>i.behaviorType==='ConfigEventBridgeBehaviorData'&&i.fields.skillId===10101042);
  expect(bridge.fields.bridge.rawValue).toBe(3);
  t.selectedOrdinals=[...t.program.instructions.filter(i=>['inject-own','inject-window'].includes(i.opcode)).map(i=>i.ordinal),bridge.ordinal];
  delete t.selectionPolicy;
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const window=run.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.ordinal===bridge.ordinal);
  expect(window).toMatchObject({startFrame:86,endFrame:120,heavyInputAllowed:true,heavySlot:2,
    sourceSkillId:10101042,sourceSkillIndex:0,releaseCheckBypassed:true,successorExecutionPending:true});
  expect(window.observedUpdateTimes.length).toBeGreaterThan(0);
  expect(Math.max(...window.observedUpdateFrames)).toBeLessThan(120);
  expect(window.endMs).toBeGreaterThan(window.startMs);
  expect(run.compilation.scenario.actions).toHaveLength(1);
  expect(createCnResultReport(run).interruptWindows).toContainEqual(window);
  const operations=run.trace.cnCombat.cnActionProgramRuns.unhandled;
  const inputEvent={actionId:input.project.actions[0].id,ordinal:bridge.ordinal,timeMs:window.observedUpdateTimes[0],skillEventType:3,inputType:2};
  const bind=inputs=>compileCnHeavyInterruptRequests({scenario:run.compilation.scenario,operations,inputs});
  expect(bind([inputEvent])).toMatchObject([{targetSkillId:10101042,targetSkillIndex:0,requestKind:'interrupt-cast-skill',
    stopNormalAttack:true,lockSkillCast:true,cooldownResetPending:true}]);
  expect(()=>bind([{...inputEvent,timeMs:0}])).toThrow('active window');
  // Normal input is supported by CastSkill windows only when their actual
  // allowAttack flag is true. This E window permits heavy input instead.
  expect(()=>bind([{...inputEvent,inputType:1}])).toThrow('fixed CastSkill source');
  expect(()=>bind([inputEvent,inputEvent])).toThrow('one routed input');
});
