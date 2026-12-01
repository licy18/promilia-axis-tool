import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {buildA4Input} from '../../../work/cb3-cn-2243147/build-a4-input.mjs';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

it.each([[1,200],[12,420]])('executes four A4 parent/child chains using owned parent skill level %i',async(level,damage)=>{
  const input=await buildA4Input(level);
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const run=core.simulate(input),cn=run.trace.cnCombat;
  expect(cn.cnActionProgramRuns.spawns).toHaveLength(4);
  expect(cn.cnActionProgramRuns.spawns.every(s=>!s.birthTimePending&&s.poseBindingPending)).toBe(true);
  expect(cn.cnBulletRuns.spawns).toHaveLength(4);
  expect(cn.cnBulletRuns.spawns.every(s=>s.bulletId===101010002&&!s.birthTimePending&&!s.poseBindingPending)).toBe(true);
  expect(new Set(cn.cnBulletRuns.spawns.map(s=>s.parentBulletInstanceId)).size).toBe(4);
  expect(createCnResultReport(run,'a4-test').bulletSpawns).toHaveLength(8);
  expect(createCnResultReport(run,'a4-test').effects.sourceBuffs).toHaveLength(1);
  expect(cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual(Array(4).fill(damage));
  expect(cn.threeValue.snapshots.filter(s=>s.trackKey==='enemyHpDamage').at(-1).after.enemyHp.currentValue).toBe(100000-4*damage);
  const miss=structuredClone(input);miss.cnCombatContract.automaticBulletBirths.templates[1].contactGeometry.target.center.x=100;
  expect(core.simulate(miss).trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(0);
});

it.each([[1,300,50],[12,630,105]])('runs enhanced A4 windows and source freeze at parent level %i',async(level,first,tail)=>{
  const input=await buildA4Input(level,1),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const report=createCnResultReport(core.simulate(input),'enhanced-a4-test');
  const hits=report.deltas.filter(d=>d.trackKey==='enemyHpDamage');
  expect(hits.map(d=>d.delta)).toEqual([...Array(4).fill(first),...Array(8).fill(tail)]);
  expect(hits.map(d=>d.timeMs)).toEqual([140,220,460,540,960,1240,1340,1440,1540,1640,1740,1840]);
  expect(report.effects.freeze.map(r=>[r.kind,r.accepted])).toEqual([['actor',true],['enemy',true]]);
  expect(report.effects.sourceBuffs).toHaveLength(3);
  expect(report.bulletSpawns).toHaveLength(0);
  expect(report.instructionCoverage[0]).toMatchObject({selectedCount:19,totalCount:62});
  expect(report.independentSkillRequests).toMatchObject([{skillId:10101004,independentSkillGroup:0,startFrame:55,
    independentInstructionOrdinals:[40,41,42,43,44,45,46,47],instancePending:true}]);
  expect(report.wholeCharacterAccepted).toBe(false);
});

it('keeps one independent tail after parent interruption and none before its creation',async()=>{
  const input=await buildA4Input(1,1);
  input.cnCombatContract.independentPrograms={policy:'preloaded-static-panel-reference',stepMs:20};
  input.project.actions[0].durationMs=1000;
  writeFileSync('work/cn-team-switch/aeniss-p1-a4-legacy-input.json.gz',gzipSync(JSON.stringify(input)));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const run=core.simulate(input),report=createCnResultReport(run,'independent-test');
  expect(report.deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual([...Array(4).fill(300),...Array(8).fill(50)]);
  expect(report.independentSkillRequests).toMatchObject([{instancePending:false}]);
  // The independent player retains its Hero attacker; the virtual skill
  // instance is tracked separately and is not the frozen AliveEntity.
  expect(report.effects.freeze.find(r=>r.kind==='actor').id).toBe(input.project.actors[0].id);
  expect(report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.timeMs>1000)).toHaveLength(7);
  expect(report.independentSkillRequests[0].lifecycle).toMatchObject({selectedProgramCompleted:true,entityDestructionPending:true,lastSelectedEndFrame:100});
  expect(report.independentSkillRequests[0].lifecycle).toMatchObject({configuredFrameCount:270,nativeFrameCount:270,skillStopFrame:269,skillStopThresholdReached:false});
  expect(report.independentSkillRequests[0].lifecycle.selectedProgramCompletedAtMs).toBeGreaterThan(report.deltas.filter(d=>d.trackKey==='enemyHpDamage').at(-1).timeMs);
  const short=structuredClone(input);short.project.time.durationMs=1200;
  const unfinished=createCnResultReport(core.simulate(short),'short-scenario');
  expect(unfinished.independentSkillRequests[0].lifecycle).toMatchObject({selectedProgramCompleted:false,selectedProgramCompletedAtMs:null,
    entityDestructionPending:true,status:'scenario-ended-before-selected-program-completion'});
  const long=structuredClone(input);long.project.time.durationMs=6000;
  const stopped=createCnResultReport(core.simulate(long),'long-scenario');
  expect(stopped.independentSkillRequests[0].lifecycle).toMatchObject({finalFrame:269,skillStopThresholdReached:true,entityDestructionPending:true});
  expect(stopped.independentSkillRequests[0].lifecycle.skillStopThresholdAtMs).toBeGreaterThan(4000);
  expect(stopped.deltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(12);
  input.project.actions[0].durationMs=900;
  const early=createCnResultReport(core.simulate(input),'before-create');
  expect(early.independentSkillRequests).toHaveLength(0);
  expect(early.deltas.filter(d=>d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual(Array(4).fill(300));
});
