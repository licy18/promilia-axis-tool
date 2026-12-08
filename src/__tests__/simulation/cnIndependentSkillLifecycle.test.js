import { it, expect } from 'vitest';
import { buildCurrentIndependentA4Input } from '../../../work/cb3-cn-2302423/build-independent-a4.mjs';
import { createCanonicalHeadlessCombatCore } from '../../simulation/headless/canonicalHeadlessCombatCore';
import { createCnResultReport } from '../../simulation/projection/cnHeadlessResultReport';
import { compileCnIndependentStopLifecycle } from '../../simulation/mechanics/cnIndependentSkillLifecycle';

it.each([[1, 1600], [12, 3360]])('binds current-source A4 level %i and distinguishes Stop=0 from world removal', async (level, damage) => {
  const input = await buildCurrentIndependentA4Input(level);
  const core = createCanonicalHeadlessCombatCore({ gameData: input.gameData });
  const report = createCnResultReport(core.simulate(input), 'current-independent-a4');
  expect(report.identity.dataBuild).toBe('2302423');
  expect(report.totals.enemyHpDamage).toBe(damage);
  expect(report.independentSkillRequests).toHaveLength(1);
  const lifecycle = report.independentSkillRequests[0].lifecycle;
  expect(lifecycle).toMatchObject({
    finalFrame: 269, playerStopApplied: true,
    playerStateAfterStop: { skillState: 0, frameIndex: 0, running: false },
    stopRequest: { transmitType: 21, stopNormalAttack: true, nextSkillId: 0, nextSkillIndex: 0 },
    entityRemovalEligible: true,
    entityRemoval: { requestObserved: false, entityUpdatePending: true, worldDrainVerified: false },
    entityDestructionPending: true, status: 'player-stopped-entity-update-pending',
  });
  expect(lifecycle.playerStoppedAtMs).toBe(lifecycle.skillStopThresholdAtMs);
  expect(lifecycle.playerStoppedAtMs).toBeGreaterThan(lifecycle.selectedProgramCompletedAtMs);
  expect(report.wholeCharacterAccepted).toBe(false);
  const short = structuredClone(input);
  short.project.time.durationMs = 1200;
  const pending = createCnResultReport(core.simulate(short), 'short').independentSkillRequests[0].lifecycle;
  expect(pending).toMatchObject({ playerStopApplied: false, playerStoppedAtMs: null,
    playerStateAfterStop: null, entityRemovalEligible: false, entityDestructionPending: true });
});

it('retains the independent tail when native SetupFrameCount extends a shorter configured lifetime', async () => {
  const input = await buildCurrentIndependentA4Input();
  const control = input.cnCombatContract.nativeSkillBindings.catalog.controls.find(c => c.skillId === 10101004);
  control.players[1].frameCountDict.find(c => c.key === 0).frameCount = 100;
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  const lifecycle=report.independentSkillRequests[0].lifecycle;
  // Current native 1732dec..1732e04 selects max(last behavior end + 1,
  // configured count). This used to reject the legal tail before SetupFrameCount.
  expect(lifecycle.configuredFrameCount).toBe(100);
  expect(lifecycle.nativeFrameCount).toBeGreaterThan(100);
  expect(lifecycle.nativeFrameCount).toBe(lifecycle.lastSelectedEndFrame+1);
  expect(lifecycle.selectedProgramCompleted).toBe(true);
  expect(report.totals.enemyHpDamage).toBe(1600);
  control.players[1].frameCountDict.find(c=>c.key===0).frameCount=0;
  expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('source player frame count');
});

it('rejects unbound mechanics and invalid stop times', () => {
  expect(() => compileCnIndependentStopLifecycle({ rulesetId: 'cn-pc-0.3.0.6', build: '2302423', stopAtMs: 2000 })).toThrow('source profile mismatch');
  expect(() => compileCnIndependentStopLifecycle({ rulesetId: 'cn-pc-0.3.0.6', build: '2160028', stopAtMs: -1 })).toThrow('integer clock time');
});
