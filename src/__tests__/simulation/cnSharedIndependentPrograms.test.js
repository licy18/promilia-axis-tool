import {it,expect} from 'vitest';
import normal from '../../data/cnPlanningSupportedNormal.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const input=()=>createCnPlanningCalculationInput({planning:createCurrentCnPlanning(),template:normal,
  actions:[0,600,1500,2600,3500].map((startMs,i)=>createCnPlanningActionDraft({id:`a${i+1}`,skillId:10101001,startMs})),
  teamSlots:[{characterId:101010}],baseline:{...CN_PLANNING_REFERENCE_BASELINE}});
const enable=x=>{x.cnCombatContract.independentPrograms={policy:'preloaded-shared-world-reference',stepMs:20,maxInstances:4,
  entityOrder:'main-before-independent-birth-order'};return x;};
const damage=run=>run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
it('dynamically creates the real A5 instance and preserves the terminal reference totals',()=>{
  const x=input(),core=createCanonicalHeadlessCombatCore({gameData:x.gameData});
  const previous=core.simulate(x),run=core.simulate(enable(x)),cn=run.trace.cnCombat;
  expect(damage(run).reduce((s,d)=>s+d.delta,0)).toBe(damage(previous).reduce((s,d)=>s+d.delta,0));
  expect(cn.cnWindMarkGains.journal.map(e=>e.after)).toEqual([1]);
  const request=cn.cnActionProgramRuns.journal.find(j=>j.kind==='independent-skill-request');
  expect(request.instancePending).toBe(false);expect(request.lifecycle.playerStopApplied).toBe(true);
  expect(cn.cnActionProgramRuns.worldClock.independentInstanceCount).toBe(1);
  expect(cn.cnActionProgramRuns.worldClock.phases).toHaveLength(500);
});
it('keeps A5 hits alive after an explicit main stop while a later main action executes',()=>{
  const x=enable(input()),c=x.cnCombatContract;
  c.automaticActionBridges.successors.at(-1).durationMs=600;
  x.project.actions.push({...x.project.actions[0],id:'later-a1',startMs:4300,durationMs:2000});
  const run=createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x),cn=run.trace.cnCombat;
  const hits=damage(run),tail=hits.filter(h=>h.actionId==='a5'),later=hits.filter(h=>h.actionId==='later-a1');
  expect(tail).toHaveLength(8);expect(later.map(h=>h.delta)).toEqual([200]);
  expect(tail.some(h=>h.timeMs>4300)).toBe(true);
  expect(hits.reduce((s,d)=>s+d.delta,0)).toBe(3620);
  expect(cn.cnWindMarkGains.journal).toHaveLength(1);
  const world=cn.cnActionProgramRuns.worldClock;
  for(const phase of world.phases)expect(new Set(phase.freezeTicks.map(f=>`${f.kind}|${f.id}`)).size).toBe(phase.freezeTicks.length);
  // Direct TargetV2 uses the independent entity's top owner as attacker.
  // Its source freeze therefore delays the Hero, while the child keeps its
  // own clock and continues delivering the already-created eight hits.
  expect(cn.cnActionProgramRuns.freezeRequests.filter(f=>f.elementId===101010100))
    .toMatchObject([{kind:'actor',id:'actor-101010',attackerEntityId:'actor-101010'},
      {kind:'enemy',id:'target',attackerEntityId:'actor-101010'}]);
  expect(cn.cnActionProgramRuns.freezeRequests.some(f=>f.kind==='actor'&&f.id.includes(':instance'))).toBe(false);
  const bad=structuredClone(x);bad.cnCombatContract.independentPrograms.maxInstances=0;
  expect(()=>createCanonicalHeadlessCombatCore({gameData:bad.gameData}).simulate(bad)).toThrow('instance bound');
});
it('keeps two overlapping A5 instances distinct while attributing both wind gains to their owner',()=>{
  const x=enable(input()),c=x.cnCombatContract;
  c.automaticActionBridges.successors.at(-1).durationMs=600;
  x.project.actions.push({...x.project.actions[0],id:'second-a5',skillId:10101005,startMs:4300,durationMs:600});
  c.automaticWindMarks.admissionById['second-a5:frame:31:instruction:8:own:0:mark:0']=true;
  const run=createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x),cn=run.trace.cnCombat;
  expect(damage(run).filter(e=>e.actionId==='second-a5')).toHaveLength(8);
  expect(damage(run).reduce((s,e)=>s+e.delta,0)).toBe(4700);
  expect(cn.cnWindMarkGains.journal.map(e=>e.after)).toEqual([1,2]);
  const requests=cn.cnActionProgramRuns.journal.filter(j=>j.kind==='independent-skill-request');
  expect(new Set(requests.map(r=>r.instanceId)).size).toBe(2);
  expect(requests.every(r=>r.lifecycle.playerStopApplied)).toBe(true);
  expect(cn.cnActionProgramRuns.worldClock.independentInstanceCount).toBe(2);
  c.independentPrograms.maxInstances=1;
  expect(()=>createCanonicalHeadlessCombatCore({gameData:x.gameData}).simulate(x)).toThrow('bound violated');
});
