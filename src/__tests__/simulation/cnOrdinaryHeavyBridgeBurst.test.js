import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import {buildOrdinaryHeavyReferenceInput} from '../../../work/cb3-cn-2302423/build-ordinary-heavy-input.mjs';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
it('chains actual heavy windows into a terminal resource-triggered burst',async()=>{
  const x=await buildOrdinaryHeavyReferenceInput(),c=x.cnCombatContract;
  x.project.actions=x.project.actions.slice(0,1);
  const core=createCanonicalHeadlessCombatCore({gameData:x.gameData});
  let run=core.simulate(x),parent=x.project.actions[0].id;const times=[];
  for(let i=2;i<=3;i++) {
    const window=run.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId===parent&&w.sourceSkillId===10101010);
    const timeMs=window.observedUpdateTimes.find(t=>t%100===0);expect(timeMs).toBeDefined();times.push(timeMs);
    const next=`ordinary-heavy-${i}`;
    c.automaticActionBridges.inputs.push({actionId:parent,routing:'active-cast-skill',skillEventType:3,inputType:2,timeMs});
    c.automaticActionBridges.successors.push({sourceActionId:parent,actionId:next,durationMs:4000,skillLevel:1});
    run=core.simulate(x);parent=next;
  }
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(run.trace.cnCombat.cnBulletRuns.ownEvents.map(e=>[e.id,true]))};
  run=core.simulate(x);
  const request=run.trace.cnCombat.cnCounterTriggers.requests.find(r=>r.kind==='cast-skill');
  expect(request.sourceActionId).toBe(parent);
  c.counterTriggers.successors=[{sourceActionId:parent,actionId:'burst',durationMs:4000,skillLevel:1}];
  run=core.simulate(x);
  expect(run.compilation.scenario.cnBridgeDerivations).toHaveLength(2);
  expect(run.compilation.scenario.cnCounterDerivations).toHaveLength(1);
  expect(run.trace.cnCombat.cnActionProgramRuns.formSelections.map(s=>s.formIndex)).toEqual([0,1,0,2]);
  expect(run.trace.cnCombat.cnCounterTriggers.pendingExecutions).toHaveLength(0);
  expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.actionId==='burst'&&d.trackKey==='enemyHpDamage')).toHaveLength(5);
  expect(run.compilation.scenario.actions.find(a=>a.id===parent).endMs).toBe(request.timeMs);
  const recovery=run.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId==='burst'&&w.ordinal===82);
  expect(recovery).toMatchObject({startFrame:64,dispatchKind:'stop-current-skill',nextSkillFromWindow:false,
    inputPermissions:{normalAttack:true,heavy:false,move:true,skill2:true,skill3:true}});
  expect(recovery.observedUpdateTimes[0]).toBeGreaterThan(request.timeMs);
  writeFileSync(new URL('../../../work/visual-continuation/ordinary-heavy-bridge-burst-evidence-20261016.json',import.meta.url),JSON.stringify({times,
    burstTime:request.timeMs,normalInputRecovery:recovery,actions:run.compilation.scenario.actions.map(a=>({id:a.id,skillId:a.skillId,startMs:a.startMs,endMs:a.endMs})),
    totalDamage:run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
  c.counterTriggers.successors[0].sourceActionId='ordinary-heavy-2';
  expect(()=>core.simulate(x)).toThrow('terminal source');
},30000);
