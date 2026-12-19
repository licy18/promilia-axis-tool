import { describe, expect, it } from 'vitest';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { loadCnCharacterRuntimeSource } from '../../data/cnCharacterRuntimeSource';
import { applyCnBossReleaseScope } from '../../domain/cnBossRelease';
import { createCnCharacterPlanningInput } from '../../domain/cnCharacterPlanning';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import {
  CN_PLANNING_MODE,
  createCnPlanningActionDraft,
  createCnPlanningSwitchDraft,
  normalizeCnPlanning,
} from '../../domain/cnPlanningDraft';
import { createCnTeamPlanningInput } from '../../domain/cnTeamPlanning';
import {
  CN_LIVE_35102511_SOURCE_ID as live,
  CN_PUBLIC_BETA_SOURCE_ID as beta,
} from '../../simulation/compiler/cnSourceSnapshot';
import { createCanonicalHeadlessCombatCore } from '../../simulation/headless/canonicalHeadlessCombatCore';
import { createCnResultReport } from '../../simulation/projection/cnHeadlessResultReport';

const liveCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === live);
const betaCatalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === beta);
const livePlanning = normalizeCnPlanning({ mode: CN_PLANNING_MODE, source: liveCatalog });
const betaPlanning = normalizeCnPlanning({ mode: CN_PLANNING_MODE, source: betaCatalog });
const base = { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, initialEnergy: 100, maxHp: 1e8, targetToughness: 100000 };

async function runLiveSolo(characterId, slots, { baseline = {}, observationMs = 14000 } = {}) {
  const source = await loadCnCharacterRuntimeSource(characterId, live);
  const actions = slots.map(([slot, startMs, id, chargeDurationMs]) => createCnPlanningActionDraft({
    catalog: liveCatalog,
    id,
    characterId,
    skillId: characterId * 100 + slot,
    startMs,
    chargeDurationMs,
    normalInputMode: slot === 1 ? 'tap' : null,
  }));
  const input = applyCnBossReleaseScope(createCnCharacterPlanningInput({
    planning: livePlanning,
    teamSlots: [{ characterId }],
    observationMs,
    baseline: { ...base, ...baseline },
    actions,
  }, source));
  const core = createCanonicalHeadlessCombatCore({ gameData: input.gameData });
  const result = core.simulateForCnReport(input);
  return { source, result, report: createCnResultReport(result) };
}

describe('live 35102511 all-24-heroes always-on first passive (P1)', () => {
  it('activates P1 automatically across all 24 heroes in solo combat while keeping P2 uniformly unwired', async () => {
    expect(liveCatalog.characters).toHaveLength(24);
    const failures = [];
    for (const hero of liveCatalog.characters) {
      const cid = hero.characterId;
      try {
        const { report } = await runLiveSolo(cid, [
          [12, 0, 'E'],
          [10, 6000, 'H'],
          [13, 12000, 'R'],
        ], { observationMs: 20000 });
        expect(report.passiveStartup?.length).toBeGreaterThanOrEqual(1);
        const p1 = report.passiveStartup[0];
        expect(p1.admitted).toBe(true);
        expect(p1.skillId).toBe(hero.skillSystem[4]);
        expect(p1.skillId).not.toBe(hero.skillSystem[5]);
        expect(p1.secondPassive).toBe('uniformly-unwired');
        expect(report.mainSkillLifecycles.some(row => row.skillId === hero.skillSystem[5])).toBe(false);
        if (cid === 101003) {
          expect(p1.emptyNativeProgram).toBe(true);
          expect(p1.receiptCount).toBe(0);
        } else {
          expect(p1.receiptCount).toBeGreaterThanOrEqual(1);
        }
        if (cid === 101014) {
          expect(p1.validityConditions).toEqual([{ type: 3, passed: true }]);
        }
      } catch (err) {
        failures.push(`${cid} (${hero.name}): ${err.message}`);
      }
    }
    expect(failures).toEqual([]);
  }, 120000);

  it('settles Ruby (103002) P1 grade-0 and grade-2 mark-consumption buffs (103002451/452 & 103002422/442) cleanly', async () => {
    const g0 = await runLiveSolo(103002, [[12, 0, 'E'], [10, 3500, 'H'], [13, 8000, 'R']], { baseline: { grade: 0 }, observationMs: 16000 });
    const g2 = await runLiveSolo(103002, [[12, 0, 'E'], [10, 3500, 'H'], [13, 8000, 'R']], { baseline: { grade: 2 }, observationMs: 16000 });
    expect(g0.report.passiveStartup[0]).toMatchObject({ characterId: 103002, skillId: 10300261, admitted: true });
    expect(g2.report.passiveStartup[0]).toMatchObject({ characterId: 103002, skillId: 10300261, admitted: true });
    expect(g0.report.totals.enemyHpDamage).toBeGreaterThan(0);
    expect(g2.report.totals.enemyHpDamage).toBeGreaterThan(0);
  }, 60000);

  it('activates off-field always-valid P1 (Lanxiangzi 101014) once at t=0 and foreground P1s on entry in 3-hero team', async () => {
    const teamIds = [103002, 101014, 101003];
    const sources = await Promise.all(teamIds.map(id => loadCnCharacterRuntimeSource(id, live)));
    const actions = [
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'r-e', characterId: 103002, skillId: 10300212, startMs: 0 }),
      createCnPlanningSwitchDraft({ catalog: liveCatalog, id: 'sw-1', actorCharacterId: 103002, targetCharacterId: 101014, startMs: 2500 }),
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'l-e', characterId: 101014, skillId: 10101412, startMs: 4500 }),
      createCnPlanningSwitchDraft({ catalog: liveCatalog, id: 'sw-2', actorCharacterId: 101014, targetCharacterId: 101003, startMs: 7500 }),
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'h-e', characterId: 101003, skillId: 10100312, startMs: 9500 }),
      createCnPlanningSwitchDraft({ catalog: liveCatalog, id: 'sw-3', actorCharacterId: 101003, targetCharacterId: 101014, startMs: 12000 }),
    ];
    const input = applyCnBossReleaseScope(createCnTeamPlanningInput({
      planning: livePlanning,
      teamSlots: teamIds.map(characterId => ({ characterId })),
      initialActorId: 'actor-103002',
      baseline: base,
      actions,
      observationMs: 16000,
    }, sources));
    const report = createCnResultReport(createCanonicalHeadlessCombatCore({ gameData: input.gameData }).simulateForCnReport(input));
    const lanEntries = report.passiveStartup.filter(row => row.characterId === 101014);
    expect(lanEntries).toHaveLength(1);
    expect(lanEntries[0]).toMatchObject({ timeMs: 0, admitted: true });
    expect(report.passiveStartup.some(row => row.characterId === 103002 && row.timeMs === 0 && row.admitted)).toBe(true);
    expect(report.passiveStartup.some(row => row.characterId === 101003 && row.timeMs > 7500 && row.emptyNativeProgram)).toBe(true);
  }, 60000);

  it('settles all 24 heroes across switch-out and switch-in team rotations with P1 always-on', async () => {
    const failures = [];
    for (const hero of liveCatalog.characters) {
      const cid = hero.characterId;
      const partnerId = cid === 109002 ? 103002 : 109002;
      try {
        const sources = await Promise.all([cid, partnerId].map(id => loadCnCharacterRuntimeSource(id, live)));
        const actions = [
          createCnPlanningActionDraft({ catalog: liveCatalog, id: 'h-e', characterId: cid, skillId: cid * 100 + 12, startMs: 0 }),
          createCnPlanningSwitchDraft({ catalog: liveCatalog, id: 'sw-out', actorCharacterId: cid, targetCharacterId: partnerId, startMs: 4000 }),
          createCnPlanningActionDraft({ catalog: liveCatalog, id: 'p-e', characterId: partnerId, skillId: partnerId * 100 + 12, startMs: 7500 }),
          createCnPlanningSwitchDraft({ catalog: liveCatalog, id: 'sw-in', actorCharacterId: partnerId, targetCharacterId: cid, startMs: 11000 }),
          createCnPlanningActionDraft({ catalog: liveCatalog, id: 'h-r', characterId: cid, skillId: cid * 100 + 13, startMs: 14500 }),
        ];
        const input = applyCnBossReleaseScope(createCnTeamPlanningInput({
          planning: livePlanning,
          teamSlots: [{ characterId: cid }, { characterId: partnerId }],
          initialActorId: `actor-${cid}`,
          baseline: base,
          actions,
          observationMs: 20000,
        }, sources));
        const report = createCnResultReport(createCanonicalHeadlessCombatCore({ gameData: input.gameData }).simulateForCnReport(input));
        expect(report.passiveStartup.some(row => row.characterId === cid && row.admitted)).toBe(true);
        expect(report.passiveStartup.some(row => row.characterId === partnerId && row.admitted)).toBe(true);
      } catch (err) {
        failures.push(`${cid} (${hero.name}): ${err.message}`);
      }
    }
    expect(failures).toEqual([]);
  }, 180000);

  it('evaluates Kata (108005) P1 exit-skill track-group triggers (108005441/443) for grade 0 and grade 6 with shield and Lulu (108002) grade-2 rabbit SP trigger', async () => {
    const [kataSrc, luluSrc, summerSrc] = await Promise.all([
      loadCnCharacterRuntimeSource(108005, live),
      loadCnCharacterRuntimeSource(108002, live),
      loadCnCharacterRuntimeSource(109002, live),
    ]);
    for (const grade of [0, 6]) {
      const actions = [
        createCnPlanningActionDraft({ catalog: liveCatalog, id: 'k-r', characterId: 108005, skillId: 10800513, startMs: 0 }),
        createCnPlanningSwitchDraft({ catalog: liveCatalog, id: 'k-sw', actorCharacterId: 108005, targetCharacterId: 109002, startMs: 5500 }),
      ];
      const input = applyCnBossReleaseScope(createCnTeamPlanningInput({
        planning: livePlanning,
        teamSlots: [{ characterId: 108005 }, { characterId: 109002 }],
        initialActorId: 'actor-108005',
        baseline: { ...base, grade },
        actions,
        observationMs: 10000,
      }, [kataSrc, summerSrc]));
      const report = createCnResultReport(createCanonicalHeadlessCombatCore({ gameData: input.gameData }).simulateForCnReport(input));
      const layers = report.effects?.layers ?? [];
      const expectedTrigger = grade < 6 ? 108005441 : 108005443;
      const expectedTrack = grade < 6 ? 108005440 : 108005442;
      expect(layers.some(row => row.kind === 'native-before-skill-trigger' && row.elementId === expectedTrigger && row.applied === true)).toBe(true);
      expect(layers.some(row => row.kind === 'native-track-group-element' && row.elementId === expectedTrack && row.admission?.admitted === true)).toBe(true);
    }
    const luluActions = [
      createCnPlanningActionDraft({ catalog: liveCatalog, id: 'lu-e', characterId: 108002, skillId: 10800212, startMs: 0 }),
      createCnPlanningSwitchDraft({ catalog: liveCatalog, id: 'lu-sw', actorCharacterId: 108002, targetCharacterId: 109002, startMs: 3500 }),
    ];
    const luluInput = applyCnBossReleaseScope(createCnTeamPlanningInput({
      planning: livePlanning,
      teamSlots: [{ characterId: 108002 }, { characterId: 109002 }],
      initialActorId: 'actor-108002',
      baseline: { ...base, grade: 2 },
      actions: luluActions,
      observationMs: 10000,
    }, [luluSrc, summerSrc]));
    const luluReport = createCnResultReport(createCanonicalHeadlessCombatCore({ gameData: luluInput.gameData }).simulateForCnReport(luluInput));
    expect(luluReport.passiveStartup.some(row => row.characterId === 108002 && row.admitted)).toBe(true);
  }, 60000);

  it('keeps historical 3217420 explicit firstPassiveStartup: 0 off by default', async () => {
    const source = await loadCnCharacterRuntimeSource(109002, beta);
    const input = applyCnBossReleaseScope(createCnCharacterPlanningInput({
      planning: betaPlanning,
      teamSlots: [{ characterId: 109002 }],
      observationMs: 6000,
      baseline: { ...base, firstPassiveStartup: 0 },
      actions: [createCnPlanningActionDraft({ catalog: betaCatalog, id: 'e', characterId: 109002, skillId: 10900212, startMs: 0 })],
    }, source));
    const report = createCnResultReport(createCanonicalHeadlessCombatCore({ gameData: input.gameData }).simulateForCnReport(input));
    expect(report.passiveStartup ?? []).toHaveLength(0);
  }, 30000);
});
