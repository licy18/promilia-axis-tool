import {it,expect} from 'vitest';
import {writeFile} from 'node:fs/promises';
import {buildQNormalHeavyReferenceInput} from '../../../work/cb3-cn-2302423/build-special-heavy-input.mjs';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';

it('keeps enhanced independent tails alive when the real A5 window casts enhanced heavy',async()=>{
  const x=await buildQNormalHeavyReferenceInput(),c=x.cnCombatContract;
  const core=createCanonicalHeadlessCombatCore({gameData:x.gameData});
  const before=core.simulate(x);
  const window=before.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId==='enhanced-a5'&&w.sourceSkillId===10101042);
  expect(window).toBeDefined();
  const timeMs=window.observedUpdateTimes[0];
  c.automaticActionBridges.inputs.push({actionId:'enhanced-a5',ordinal:window.ordinal,timeMs,skillEventType:3,inputType:2});
  c.automaticActionBridges.successors.push({sourceActionId:'enhanced-a5',actionId:'enhanced-heavy',durationMs:4000,skillLevel:1});
  const unbound=core.simulate(x);
  c.automaticBulletOwnInjections={admissionById:Object.fromEntries(unbound.trace.cnCombat.cnBulletRuns.ownEvents.map(e=>[e.id,true]))};
  const run=core.simulate(x),cn=run.trace.cnCombat;
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101013,10101001,10101004,10101005,10101042]);
  expect(cn.cnActionProgramRuns.formSelections.at(-1).formIndex).toBe(1);
  const hits=cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  const previousHits=before.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  for(const id of ['enhanced-a4','enhanced-a5'])
    expect(hits.filter(d=>d.actionId===id).map(d=>d.delta)).toEqual(previousHits.filter(d=>d.actionId===id).map(d=>d.delta));
  expect(hits.some(d=>d.actionId==='enhanced-a5'&&d.timeMs>timeMs)).toBe(true);
  expect(cn.cnIndependentAttributeSnapshots).toHaveLength(2);
  expect(cn.cnWindMarkGains.resolvedConsumptions.map(e=>[e.actionId,e.count])).toEqual([['enhanced-heavy',1]]);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(1);
  expect(cn.cnActionProgramRuns.journal.filter(j=>j.kind==='independent-skill-request').every(j=>j.lifecycle.playerStopApplied)).toBe(true);
  await writeFile(new URL('../../../work/visual-continuation/enhanced-a5-heavy-evidence-20261016.json',import.meta.url),JSON.stringify({
    timeMs,damage:hits.reduce((s,d)=>s+d.delta,0),windAfter:cn.cnWindMarkGains.journal.at(-1).after,
    actions:run.compilation.scenario.actions.map(a=>({id:a.id,skillId:a.skillId,startMs:a.startMs,endMs:a.endMs})),
    tail:hits.filter(d=>d.actionId==='enhanced-a5').map(d=>({timeMs:d.timeMs,delta:d.delta}))},null,2)+'\n');
});
