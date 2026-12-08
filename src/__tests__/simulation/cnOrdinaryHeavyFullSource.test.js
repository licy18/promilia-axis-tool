import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import {buildOrdinaryHeavyReferenceInput} from '../../../work/cb3-cn-2302423/build-ordinary-heavy-input.mjs';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
it('executes full ordinary-heavy sources including spawned bullets and natural counter burst',async()=>{
  const x=await buildOrdinaryHeavyReferenceInput();
  const core=createCanonicalHeadlessCombatCore({gameData:x.gameData});
  let run=core.simulate(x);
  x.cnCombatContract.automaticBulletOwnInjections={admissionById:Object.fromEntries(run.trace.cnCombat.cnBulletRuns.ownEvents.map(e=>[e.id,true]))};
  run=core.simulate(x);
  const request=run.trace.cnCombat.cnCounterTriggers.requests.find(r=>r.kind==='cast-skill');
  expect(request).toBeDefined();
  x.cnCombatContract.counterTriggers.successors=[{sourceActionId:request.sourceActionId,actionId:'burst',durationMs:4000,skillLevel:1}];
  run=core.simulate(x);const cn=run.trace.cnCombat;
  expect(cn.cnCounterTriggers.pendingExecutions).toHaveLength(0);
  expect(request.sourceActionId).toBe('ordinary-heavy-3');
  expect(cn.cnActionProgramRuns.formSelections.map(s=>s.formIndex)).toEqual([0,1,0,2]);
  const gains=cn.cnLayerInjections.filter(j=>j.applied);
  for(const action of x.project.actions)expect(gains.filter(j=>j.id.startsWith(action.id+':')).reduce((sum,j)=>sum+j.amount.value,0)).toBe(35);
  expect(cn.cnBulletRuns.ownEvents).toHaveLength(6);
  expect(cn.threeValue.runtimeDeltas.filter(d=>d.actionId==='burst'&&d.trackKey==='enemyHpDamage')).toHaveLength(5);
  expect(resolveActiveEffectsAt(run.simulation.effectTimeline,request.timeMs+20,{targetKind:'actor',targetId:'xiaoyu',calculatorOnly:true})
    .filter(e=>e.effectId.startsWith('cn-native-counter:'))).toHaveLength(0);
  expect(cn.cnBuffSkillIndices.journal.some(j=>j.operation==='apply-partial'&&j.timeMs===request.timeMs)).toBe(true);
  writeFileSync(new URL('../../../work/visual-continuation/ordinary-heavy-full-source-evidence-20261016.json',import.meta.url),JSON.stringify({
    trigger:request,forms:cn.cnActionProgramRuns.formSelections,
    gains:cn.cnLayerInjections.filter(j=>j.applied).map(j=>({id:j.id,value:j.amount.value})),
    bulletOwn:cn.cnBulletRuns.ownEvents.map(e=>e.id)},null,2));
});
