import {it,expect} from 'vitest';
import {buildQHeavyReferenceInput} from '../../../work/cb3-cn-2302423/build-special-heavy-input.mjs';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {writeFile} from 'node:fs/promises';

it('carries Q cost, bond form and wind state into the sourced enhanced heavy successor',async()=>{
  const input=await buildQHeavyReferenceInput(),c=input.cnCombatContract;
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const preview=core.simulate(input);
  const window=preview.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.sourceSkillId===10101042);
  expect(window.sourceSkillIndex).toBe(1);
  c.automaticActionBridges.inputs=[{actionId:'Q',ordinal:window.ordinal,timeMs:window.observedUpdateTimes[0],skillEventType:3,inputType:2}];
  c.automaticActionBridges.successors=[{sourceActionId:'Q',actionId:'enhanced-heavy',durationMs:4000,skillLevel:1}];
  const first=core.simulate(input);
  const events=first.trace.cnCombat.cnBulletRuns.ownEvents;
  expect(events).toHaveLength(1);
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(events.map(e=>[e.id,true]))};
  const result=core.simulate(input),cn=result.trace.cnCombat;
  expect(result.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101013,10101042]);
  expect(cn.cnActionProgramRuns.formSelections.find(f=>f.actionId==='enhanced-heavy').formIndex).toBe(1);
  expect(cn.cnActionProgramRuns.spawns.map(s=>s.bulletId)).toEqual([101010016]);
  expect(cn.cnBulletRuns.spawns.map(s=>s.bulletId)).toEqual([101010018]);
  expect(cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='selfEnergyChange'&&d.delta===-100)).toHaveLength(1);
  expect(cn.cnWindMarkGains.journal.some(e=>e.kind==='gain'&&e.after>0)).toBe(true);
  expect(cn.cnBulletRuns.ownEvents[0].status).toBe('bound-to-own-effect-handlers');
  expect(cn.cnWindMarkGains.refundObserverJournal.some(e=>e.kind==='listener-expired')).toBe(true);
  expect(cn.cnWindMarkGains.resolvedConsumptions.map(e=>({actionId:e.actionId,count:e.count}))).toEqual([{actionId:'enhanced-heavy',count:1}]);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(1);
  expect(cn.cnWindMarkGains.refundTriggers).toEqual([]);
  await writeFile(new URL('../../../work/visual-continuation/q-heavy-resource-evidence-20261016.json',import.meta.url),JSON.stringify({startMs:result.compilation.scenario.actions[1].startMs,
    consumptions:cn.cnWindMarkGains.resolvedConsumptions.map(e=>({actionId:e.actionId,timeMs:e.timeMs,count:e.count})),
    wind:cn.cnWindMarkGains.journal.map(e=>({kind:e.kind,actionId:e.actionId,timeMs:e.timeMs,before:e.before,after:e.after})),
    damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2)+'\n');
});
