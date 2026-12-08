import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {buildQHeavyReferenceInput,buildQNormalHeavyReferenceInput} from '../../../work/cb3-cn-2302423/build-special-heavy-input.mjs';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const programs=JSON.parse(readFileSync(new URL('../../../work/visual-continuation/xiaoyu-track-groups-20261016/action-programs.json',import.meta.url),'utf8'));
it('continues the real enhanced A5 heavy chain through the active normal bridge',async()=>{
  const x=await buildQNormalHeavyReferenceInput(),c=x.cnCombatContract,core=createCanonicalHeadlessCombatCore({gameData:x.gameData});
  let run=core.simulate(x);
  writeFileSync('work/cn-team-switch/aeniss-p1-heavy-window-input.json.gz',gzipSync(JSON.stringify(x)));
  writeFileSync('work/cn-team-switch/aeniss-p1-heavy-window-proof.json',JSON.stringify(run.trace.cnCombat.cnActionProgramRuns.interruptWindows
    .filter(w=>w.actionId==='enhanced-a5'),null,2)+'\n');
  const window=run.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId==='enhanced-a5'&&w.sourceSkillId===10101042);
  expect(window.observedUpdateTimes[0]).toBe(13140);
  c.automaticActionBridges.inputs.push({actionId:'enhanced-a5',ordinal:window.ordinal,timeMs:13140,skillEventType:3,inputType:2});
  c.automaticActionBridges.successors.push({sourceActionId:'enhanced-a5',actionId:'heavy',durationMs:4000,skillLevel:1});
  run=core.simulate(x);
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(run.trace.cnCombat.cnBulletRuns.ownEvents.map(e=>[e.id,true]))};
  const bridge=run.trace.cnCombat.cnActionBridges.journal.find(j=>j.kind==='update-begin'&&j.bridgeId.includes('"heavy"'));
  expect(JSON.parse(bridge.bridgeId.slice('program-bridge:'.length))[1]).toBe(40);
  c.automaticActionBridges.inputs.push({actionId:'heavy',ordinal:40,timeMs:bridge.timeMs});
  c.automaticActionBridges.successors.push({sourceActionId:'heavy',actionId:'continued-normal',durationMs:3600,skillLevel:1});
  run=core.simulate(x);
  expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:'continued-normal',skillId:10101001,startMs:bridge.timeMs});
  expect(run.trace.cnCombat.cnActionProgramRuns.formSelections.at(-1)).toMatchObject({formIndex:1,basis:'bridge-request'});
  expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.actionId==='continued-normal'&&d.trackKey==='enemyHpDamage')).toHaveLength(9);
  expect(run.trace.cnCombat.cnWindMarkGains.journal.at(-1).after).toBe(1);
});

it.each([[12800,2,40],[14000,4,39]])('queries real Q bond lifecycle during heavy starting at %i',async(startMs,mask,ordinal)=>{
  const x=await buildQHeavyReferenceInput(),c=x.cnCombatContract;
  const t=c.automaticActionPrograms.templates.find(t=>t.skillId===10101042);
  t.program=programs.programs.find(p=>p.controlId===10101042&&p.formIndex===1);
  t.selectedOrdinals.push(38,39,40);t.trackGroupSelection='prior-bond-lifecycle';
  c.actionLayerBindings.catalog.programs=c.actionLayerBindings.catalog.programs.map(p=>p.controlId===10101042?t.program:p);
  // Explicit root cast isolates selection/expiry, not legal Q-to-heavy input.
  x.project.actions.push({...x.project.actions[0],id:'heavy',skillId:10101042,startMs,durationMs:4000});
  x.project.time.durationMs=20000;
  const run=createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x),cn=run.trace.cnCombat;
  const selection=cn.cnActionProgramRuns.journal.find(j=>j.kind==='track-group-selection');
  expect(selection.forbiddenGroupMask).toBe(mask);
  expect(cn.cnActionProgramRuns.formSelections.find(s=>s.actionId==='heavy').formIndex).toBe(1);
  const bridgeIds=[...new Set(cn.cnActionBridges.journal.filter(j=>j.kind==='update-begin'&&j.bridgeId.includes('"heavy"')).map(j=>j.bridgeId))];
  expect(bridgeIds).toHaveLength(1);
  expect(JSON.parse(bridgeIds[0].slice('program-bridge:'.length))[1]).toBe(ordinal);
});
