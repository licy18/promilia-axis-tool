import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import {buildEntryReferenceInput} from '../../../work/cb3-cn-2302423/build-entry-input.mjs';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
it.each([0,1,2])('executes the source entry skill and its conditional package at grade %i',async grade=>{
  const x=await buildEntryReferenceInput(grade),core=createCanonicalHeadlessCombatCore({gameData:x.gameData});
  const preview=core.simulate(x);
  x.cnCombatContract.automaticBulletOwnInjections={admissionById:Object.fromEntries(preview.trace.cnCombat.cnBulletRuns.ownEvents.map(e=>[e.id,true]))};
  const run=core.simulate(x),cn=run.trace.cnCombat;
  expect(cn.cnEntryGradeConditions).toMatchObject([{grade,admitted:grade>=2}]);
  const effects=resolveActiveEffectsAt(run.simulation.effectTimeline,200,{targetKind:'actor',targetId:'xiaoyu',calculatorOnly:true});
  const atk=effects.find(e=>e.effectName==='小玉攻击力被动');
  expect(atk.stacks).toBe(grade>=2?4:1);
  expect(effects.some(e=>e.effectName==='入场定弦Buff包')).toBe(false);
  expect(cn.cnWindMarkGains.journal.filter(j=>j.kind==='gain')).toHaveLength(grade>=2?1:0);
  expect(cn.cnWindMarkGains.resolvedConsumptions).toHaveLength(grade>=2?1:0);
  expect(cn.cnBulletRuns.spawns.some(s=>s.bulletId===101010212)).toBe(true);
  writeFileSync(new URL(`../../../work/visual-continuation/entry-grade-${grade}-evidence-20261016.json`,import.meta.url),JSON.stringify({
    grade,damage:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0),
    atkStacks:atk.stacks,wind:cn.cnWindMarkGains.journal,properties:cn.cnActorPropertyEffects,
    hits:cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>({timeMs:d.timeMs,delta:d.delta}))},null,2));
});
