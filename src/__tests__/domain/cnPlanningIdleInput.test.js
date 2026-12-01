import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import normalLegacy from '../../data/cnPlanningSupportedNormal.json';
import heavyLegacy from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import eLegacy from '../../data/cnPlanningSupportedE.json';
import qLegacy from '../../data/cnPlanningSupportedQE.json';
import eHeavyLegacy from '../../data/cnPlanningSupportedEHeavy.json';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const request=actions=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},actions:actions.map(([skillId,startMs],i)=>
    createCnPlanningActionDraft({id:`idle-${i}`,skillId,startMs}))});
const run=r=>{const input=createCnPlanningCalculationInput(r);return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);};
it('stops E at its own source frame count and admits a later paid E/Q cast across a real idle gap',()=>{
  const result=run(request([[10101012,0],[10101012,16000],[10101013,16100]])),cn=result.trace.cnCombat;
  const lifecycle=cn.cnActionProgramRuns.mainSkillLifecycles.find(l=>l.actionId==='idle-0');
  expect(lifecycle).toMatchObject({configuredFrameCount:260,finalFrame:259,sourceConfiguredStopReached:true,
    termination:'configured-frame-count',playerStopApplied:true,entityRemovalApplicable:false});
  expect(lifecycle.stoppedAtMs).toBeLessThan(4800);
  expect(result.compilation.scenario.actions[0].endMs).toBe(lifecycle.stoppedAtMs);
  expect(result.compilation.scenario.cnPostCounterInputDerivations.find(d=>d.actionId==='idle-1'))
    .toMatchObject({policy:'standing-main-player-stopped-reference',predecessorStoppedAtMs:lifecycle.stoppedAtMs});
  writeFileSync(new URL('../../../work/visual-continuation/planning-idle-main-stop-20261017.json',import.meta.url),JSON.stringify({
    lifecycles:cn.cnActionProgramRuns.mainSkillLifecycles,actions:result.compilation.scenario.actions.map(({id,skillId,startMs,endMs})=>({id,skillId,startMs,endMs})),
    idle:result.compilation.scenario.cnPostCounterInputDerivations,
    damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
});
it('keeps the heavy alive beyond the old 4000ms reference until its 310-frame source stop',()=>{
  const result=run(request([[10101010,0],[10101012,6000],[10101013,6100]]));
  const life=result.trace.cnCombat.cnActionProgramRuns.mainSkillLifecycles.find(l=>l.actionId==='idle-0');
  expect(life).toMatchObject({configuredFrameCount:310,finalFrame:309,sourceConfiguredStopReached:true});
  expect(life.stoppedAtMs).toBeGreaterThan(4000);expect(life.stoppedAtMs).toBeLessThan(6000);
  expect(result.compilation.scenario.actions[0].endMs).toBe(life.stoppedAtMs);
});
it('uses the expired Q bond state when casting a new normal from idle',()=>{
  const result=run(request([[10101013,0],[10101001,16000],[10101012,16500]]));
  expect(result.trace.cnCombat.cnActionProgramRuns.formSelections.find(s=>s.actionId==='idle-1').formIndex).toBe(0);
  expect(result.compilation.scenario.cnPostCounterInputDerivations.find(d=>d.actionId==='idle-1').policy).toBe('standing-main-player-stopped-reference');
});
it('rejects an unresolved differing frame-group count instead of guessing a lifetime',()=>{
  const input=createCnPlanningCalculationInput(request([[10101012,0],[10101013,20]]));
  const control=input.cnCombatContract.nativeSkillBindings.catalog.controls.find(c=>c.skillId===10101012);
  control.players[0].frameCountDict.push({key:1,frameCount:261});
  expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('unbound group');
});
it('releases the stopped player before a cast on the same world tick and still enforces source cooldown',()=>{
  const same=run(request([[10101012,0],[10101013,4620]]));
  expect(same.compilation.scenario.actions[0].endMs).toBe(4620);
  expect(same.compilation.scenario.cnPostCounterInputDerivations[0]).toMatchObject({predecessorStoppedAtMs:4620,
    policy:'standing-main-player-stopped-reference'});
  const unpaid=request([[10101012,0],[10101012,15900],[10101013,16000]]);
  expect(()=>run(unpaid)).toThrow('冷却');
});
it('observes E cast windows through the unified shared source clock',()=>{
  const r=request([[10101012,0]]);r.inputPolicy='source-windows';const current=run(r);
  const previous=run({...request([[10101012,0],[10101010,1600]]),template:eHeavyLegacy});
  const windows=result=>result.trace.cnCombat.cnActionProgramRuns.interruptWindows.filter(w=>w.actionId==='idle-0'&&w.heavyInputAllowed)
    .map(w=>({mode:w.interruptBehavior,source:w.sourceKey,start:w.startMs,end:w.endMs,first:w.observedUpdateTimes[0],last:w.observedUpdateTimes.at(-1)}));
  writeFileSync(new URL('../../../work/visual-continuation/main-lifetime-e-window-comparison-20261017.json',import.meta.url),JSON.stringify({
    current:windows(current),previous:windows(previous),
    oldFreezeFeedback:Boolean(eHeavyLegacy.cnCombatContract.automaticActionPrograms.freezeFeedback),
    currentFreezeFeedback:Boolean(template.cnCombatContract.automaticActionPrograms.freezeFeedback)},null,2));
  expect(windows(current).some(w=>w.mode===1)).toBe(true);
  expect(windows(current).find(w=>w.mode===1).first).toBe(1740);
  expect(()=>run({...request([[10101012,0],[10101010,1600]]),inputPolicy:'source-windows'})).toThrow('未经过来源许可窗口');
  const later=run({...request([[10101012,0],[10101010,1800]]),inputPolicy:'source-windows'});
  expect(later.compilation.scenario.actions.at(-1).skillId).toBe(10101042);
});
it.each([
  ['heavy restarts from an enhanced A5 permission',[[10101013,0],[10101001,9500],[10101001,10800],[10101001,12240],[10101010,12340]],10101010],
  ['heavy restarts from an A5 permission',[[10101001,0],[10101001,600],[10101001,1500],[10101001,2600],[10101001,3500],[10101010,3600]],10101010],
])('uses a permitted generic input when the fixed continuation is inactive: %s',(name,actions,skillId)=>{
  const r=request(actions);r.inputPolicy='source-windows';const result=run(r);
  expect(result.compilation.scenario.actions.at(-1).skillId).toBe(skillId);
  const last=result.compilation.scenario.actions.at(-1);
  const permission=result.compilation.scenario.cnPostCounterInputDerivations?.find(d=>d.actionId===last.id);
  const cast=result.compilation.scenario.cnBridgeDerivations?.find(d=>d.actionId===last.id);
  if(permission)expect(permission).toMatchObject({skillId,policy:'standing-source-permission-reference'});
  else expect(cast).toMatchObject({targetSkillId:skillId,requestKind:'interrupt-cast-skill'});
});
it.each([
  ['single E',[[10101012,0]],eLegacy],
  ['single Q',[[10101013,0]],qLegacy],
  ['single normal',[[10101001,0]],normalLegacy],
  ['single heavy',[[10101010,0]],heavyLegacy],
  ['five normals',[[10101001,0],[10101001,600],[10101001,1500],[10101001,2600],[10101001,3500]],normalLegacy],
  ['burst normals heavy',[[10101010,0],[10101010,1400],[10101010,2800],[10101001,5400],[10101001,6700],[10101001,8140],[10101010,9040]],heavyLegacy],
  ['two paid E casts',[[10101012,0],[10101012,16000]],eLegacy],
])('migrates the accepted %s reference through one general source-input adapter',(name,actions,legacy)=>{
  const r=request(actions),old={...r,template:legacy},previous=run(old);
  r.inputPolicy='source-windows';
  const current=run(r),damage=result=>result.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0);
  expect(damage(current)).toBe(damage(previous));
  expect(current.compilation.scenario.actions.map(a=>a.skillId)).toEqual(previous.compilation.scenario.actions.map(a=>a.skillId));
  const report=createCnResultReport(current);
  expect(report.mainSkillLifecycles.length).toBeGreaterThan(0);
  expect(report.mainSkillLifecycles.every(l=>l.entityRemovalApplicable===false)).toBe(true);
},30000);
