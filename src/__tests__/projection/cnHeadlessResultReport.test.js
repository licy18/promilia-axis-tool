import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('cnHeadlessResultReport per-hit trace and source exposure', () => {
  it('exposes hero and pet hit elementId, skillId, critical status, source-property-tags, and breakdown while keeping existing fields intact', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    const [
      { createCurrentCnPlanning, createCnPlanningActionDraft },
      { CN_PLANNING_REFERENCE_BASELINE },
      { loadCnCharacterRuntimeSource },
      { CN_PUBLIC_BETA_SOURCE_ID },
      { CN_CURRENT_PLANNING_CATALOG },
      { createCnCharacterPlanningInput },
      { applyCnBossReleaseScope },
      { createCanonicalHeadlessCombatCore },
      { createCnResultReport },
    ] = await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
      import('../../data/cnCharacterRuntimeSource'),
      import('../../simulation/compiler/cnSourceSnapshot'),
      import('../../data/cnCurrentPlanningCatalog'),
      import('../../domain/cnCharacterPlanning'),
      import('../../domain/cnBossRelease'),
      import('../../simulation/headless/canonicalHeadlessCombatCore'),
      import('../../simulation/projection/cnHeadlessResultReport'),
    ]);

    const heroId = 109002;
    const hero = CN_CURRENT_PLANNING_CATALOG.characters.find(c => c.characterId === heroId);
    const source = await loadCnCharacterRuntimeSource(heroId, CN_PUBLIC_BETA_SOURCE_ID);
    const petSource = JSON.parse(readFileSync(`src/data/generated/cn-pet-sources/${CN_PUBLIC_BETA_SOURCE_ID}/pet-source-500537.json`, 'utf8'));

    const actions = [
      createCnPlanningActionDraft({ catalog: CN_CURRENT_PLANNING_CATALOG, id: 'a-hero', characterId: heroId, skillId: hero.actions[0].skillId, startMs: 0 }),
    ];
    const petDeployment = { ownerActorId: `actor-${heroId}`, petId: 500537, petLevel: 30, initialSp: 100, signatureLevel: 1 };
    const options = {
      planning: createCurrentCnPlanning(),
      teamSlots: [{ characterId: heroId }],
      baseline: { ...CN_PLANNING_REFERENCE_BASELINE, initialEnergy: 100, ordinaryCritical: 0 },
      actions,
      petDeployments: [petDeployment],
      petCommands: [{ id: 'cmd-1', ownerActorId: `actor-${heroId}`, timeMs: 100 }],
      petCatalogue: [petSource.pet],
    };
    const input = applyCnBossReleaseScope(
      createCnCharacterPlanningInput(options, source),
      { deployments: [petDeployment], commands: options.petCommands, sources: [petSource] },
    );
    const sim = createCanonicalHeadlessCombatCore({ gameData: input.gameData })
      .simulateForCnReport({ project: input.project, cnCombatContract: input.cnCombatContract }, { batchTeamNormals: true });
    const report = createCnResultReport(sim, 'test-report');

    const hpDeltas = report.deltas.filter(d => d.trackKey === 'enemyHpDamage' && d.delta > 0);
    const hpSnapshots = report.snapshots.filter(s => s.trackKey === 'enemyHpDamage');
    expect(hpDeltas.length).toBeGreaterThan(0);
    expect(hpSnapshots.length).toBe(hpDeltas.length);

    for (const d of hpDeltas) {
      expect(Number.isSafeInteger(d.elementId)).toBe(true);
      expect(Number.isSafeInteger(d.skillId)).toBe(true);
      expect(d.targetId).toBe(input.project.enemy.id);
      expect(typeof d.critical).toBe('boolean');
      expect(d.sourceIdentity).toBeTruthy();
    }

    const petDelta = hpDeltas.find(d => d.sourceIdentity?.nativePetCastId);
    expect(petDelta).toBeTruthy();
    expect(Number.isSafeInteger(petDelta.elementId)).toBe(true);

    const firstSnap = hpSnapshots.find(s => s.hitKey === hpDeltas[0].hitKey);
    expect(firstSnap.calculationBreakdown).toMatchObject({
      nativeBaseFormula: { formulaId: expect.any(Number), value: expect.any(Number) },
      unifiedDefense: expect.any(Number),
      element: expect.any(Number),
      general: expect.any(Number),
      ordinaryCritical: expect.any(Number),
      propertyTags: { tags: expect.any(Array), scope: 'parsed-element-types' },
    });
    expect(firstSnap.calculationTrace.some(step => step.name === 'native-base-formula')).toBe(true);
    expect(firstSnap.calculationTrace.some(step => step.name === 'source-property-tags')).toBe(true);

    // Expose complete effects.buffLifecycles with elementId, real actor vs kibo targetId, interval-scoped instanceId, operation, stackBefore/stackAfter, sourceActorId & actionId
    expect(Array.isArray(report.effects.buffLifecycles)).toBe(true);
    expect(report.effects.buffLifecycles.length).toBeGreaterThan(0);
    for (const row of report.effects.buffLifecycles) {
      expect(['apply', 'refresh', 'stack', 'remove', 'expiry']).toContain(row.operation);
      expect(typeof row.instanceId).toBe('string');
      expect(Number.isFinite(row.timeMs)).toBe(true);
      expect('stackBefore' in row && 'stackAfter' in row).toBe(true);
      expect('sourceActorId' in row && 'actionId' in row).toBe(true);
      if (row.targetKind === 'kibo') {
        expect(row.targetId).toMatch(/^pet:actor-109002:500537$/);
        expect(row.targetId).not.toBe('actor-109002');
      }
    }
    expect(report.effects.buffLifecycles.some(e => Number.isSafeInteger(e.elementId))).toBe(true);
  }, 30000);

  it('projects apply, refresh, stack, remove, and expiry operations distinctly into effects.buffLifecycles without mutating kibo targetId', async () => {
    const { createCnResultReport } = await import('../../simulation/projection/cnHeadlessResultReport');
    const mockResult = {
      compilation: {
        hashes: {},
        scenario: {
          time: { durationMs: 5000 },
          actors: [{ id: 'actor-109002', name: '夏儿' }],
          actions: [],
        },
        input: { cnCombatContract: { automaticActionPrograms: { templates: [] }, nativeSkillBindings: { catalog: { heroesByActorId: {} } } } },
      },
      simulation: {
        effectTimeline: {
          activeEffects: [],
          events: [
            {
              eventId: 'ev-1',
              timeMs: 100,
              type: 'EFFECT_APPLIED',
              effectId: 'cn-native-counter:ast_700029.asset/0',
              effectName: '测试效果',
              targetKind: 'kibo',
              targetId: 'pet:actor-109002:500537',
              instanceKey: 'kibo|pet:actor-109002:500537|700029',
              sourceActorId: 'actor-109002',
              actionId: 'a1',
              stackBefore: 0,
              stackAfter: 1,
              sourceIdentity: { elementConfigId: 700029 },
              appliedToCalculators: true,
            },
            {
              eventId: 'ev-2',
              timeMs: 200,
              type: 'EFFECT_REFRESHED',
              effectId: 'cn-native-counter:ast_700029.asset/0',
              effectName: '测试效果',
              targetKind: 'kibo',
              targetId: 'pet:actor-109002:500537',
              instanceKey: 'kibo|pet:actor-109002:500537|700029',
              sourceActorId: 'actor-109002',
              actionId: 'a2',
              stackBefore: 1,
              stackAfter: 1,
              sourceIdentity: { elementConfigId: 700029 },
              appliedToCalculators: true,
            },
            {
              eventId: 'ev-3',
              timeMs: 300,
              type: 'EFFECT_REFRESHED',
              effectId: 'cn-native-counter:ast_700029.asset/0',
              effectName: '测试效果',
              targetKind: 'kibo',
              targetId: 'pet:actor-109002:500537',
              instanceKey: 'kibo|pet:actor-109002:500537|700029',
              sourceActorId: 'actor-109002',
              actionId: 'a3',
              stackBefore: 1,
              stackAfter: 2,
              sourceIdentity: { elementConfigId: 700029 },
              appliedToCalculators: true,
            },
            {
              eventId: 'ev-4',
              timeMs: 400,
              type: 'EFFECT_REMOVED',
              effectId: 'cn-native-counter:ast_700029.asset/0',
              effectName: '测试效果',
              targetKind: 'kibo',
              targetId: 'pet:actor-109002:500537',
              instanceKey: 'kibo|pet:actor-109002:500537|700029',
              sourceActorId: 'actor-109002',
              actionId: 'a3',
              stackBefore: 2,
              stackAfter: 0,
              sourceIdentity: { elementConfigId: 700029, targetRemovalReason: 'source-lifetime' },
              appliedToCalculators: true,
            },
            {
              eventId: 'ev-5',
              timeMs: 500,
              type: 'EFFECT_APPLIED',
              effectId: 'cn-mark-container:88001',
              effectName: '敌方印记',
              targetKind: 'enemy',
              targetId: 'enemy-1',
              instanceKey: 'enemy|enemy-1|cn-mark-container:88001',
              commandId: 'cn-mark:88001:container',
              sourceActorId: 'actor-109002',
              actionId: 'a4',
              stackBefore: 0,
              stackAfter: 1,
              sourceIdentity: { elementConfigId: 999, elementLifetime: { expiresAtMs: 900 } },
            },
            {
              eventId: 'ev-6',
              timeMs: 900,
              type: 'EFFECT_REMOVED',
              effectId: 'cn-mark-container:88001',
              effectName: '敌方印记',
              targetKind: 'enemy',
              targetId: 'enemy-1',
              instanceKey: 'enemy|enemy-1|cn-mark-container:88001',
              commandId: 'cn-mark:88001:container:expire',
              sourceActorId: 'actor-109002',
              actionId: 'a4',
              stackBefore: 1,
              stackAfter: 0,
              sourceIdentity: { elementConfigId: 999, elementLifetime: { expiresAtMs: 900 } },
            },
            // External removal at the exact same expiresAtMs must stay 'remove' (NOT expiry)
            {
              eventId: 'ev-7',
              timeMs: 550,
              type: 'EFFECT_APPLIED',
              effectId: 'cn-mark-container:88002',
              effectName: '敌方印记2',
              targetKind: 'enemy',
              targetId: 'enemy-1',
              instanceKey: 'enemy|enemy-1|cn-mark-container:88002',
              commandId: 'cn-mark:88002:container',
              sourceActorId: 'actor-109002',
              actionId: 'a5',
              stackBefore: 0,
              stackAfter: 1,
              sourceIdentity: { elementConfigId: 999, elementLifetime: { expiresAtMs: 900 } },
            },
            {
              eventId: 'ev-8',
              timeMs: 900,
              type: 'EFFECT_REMOVED',
              effectId: 'cn-mark-container:88002',
              effectName: '敌方印记2',
              targetKind: 'enemy',
              targetId: 'enemy-1',
              instanceKey: 'enemy|enemy-1|cn-mark-container:88002',
              commandId: 'external-dispel-at-900',
              sourceActorId: 'actor-109002',
              actionId: 'a5',
              stackBefore: 1,
              stackAfter: 0,
              sourceIdentity: { elementConfigId: 999, elementLifetime: { expiresAtMs: 900 } },
            },
            // Calculator holding proxy (cn-mark:wind:holding) must stay out of effects.buffLifecycles while timelineReview keeps it for UI
            {
              eventId: 'proxy-wind-1',
              timeMs: 600,
              type: 'EFFECT_APPLIED',
              effectId: 'cn-mark:wind:holding',
              effectName: '风印记',
              targetKind: 'actor',
              targetId: 'actor-109002',
              instanceKey: 'actor|actor-109002|cn-mark:wind:holding',
              sourceStatus: 'verified-tuning-mark-generated',
              sourceActorId: 'actor-109002',
              actionId: 'a6',
              stackBefore: 0,
              stackAfter: 1,
              sourceIdentity: { asset: 'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_750.asset' },
              appliedToCalculators: true,
            },
          ],
        },
      },
      trace: {
        cnCombat: {
          identity: { build: 'test' },
          threeValue: { runtimeDeltas: [], snapshots: [] },
        },
      },
    };
    const report = createCnResultReport(mockResult, 'synthetic');
    expect(report.effects.buffLifecycles.map(e => ({
      op: e.operation,
      el: e.elementId,
      kind: e.targetKind,
      tid: e.targetId,
      inst: e.instanceId,
      sb: e.stackBefore,
      sa: e.stackAfter,
      src: e.sourceActorId,
      act: e.actionId,
    }))).toEqual([
      { op: 'apply', el: 700029, kind: 'kibo', tid: 'pet:actor-109002:500537', inst: 'kibo|pet:actor-109002:500537|700029|interval:1', sb: 0, sa: 1, src: 'actor-109002', act: 'a1' },
      { op: 'refresh', el: 700029, kind: 'kibo', tid: 'pet:actor-109002:500537', inst: 'kibo|pet:actor-109002:500537|700029|interval:1', sb: 1, sa: 1, src: 'actor-109002', act: 'a2' },
      { op: 'stack', el: 700029, kind: 'kibo', tid: 'pet:actor-109002:500537', inst: 'kibo|pet:actor-109002:500537|700029|interval:1', sb: 1, sa: 2, src: 'actor-109002', act: 'a3' },
      { op: 'expiry', el: 700029, kind: 'kibo', tid: 'pet:actor-109002:500537', inst: 'kibo|pet:actor-109002:500537|700029|interval:1', sb: 2, sa: 0, src: 'actor-109002', act: 'a3' },
      { op: 'apply', el: 999, kind: 'enemy', tid: 'enemy-1', inst: 'enemy|enemy-1|cn-mark-container:88001|interval:1', sb: 0, sa: 1, src: 'actor-109002', act: 'a4' },
      { op: 'expiry', el: 999, kind: 'enemy', tid: 'enemy-1', inst: 'enemy|enemy-1|cn-mark-container:88001|interval:1', sb: 1, sa: 0, src: 'actor-109002', act: 'a4' },
      { op: 'apply', el: 999, kind: 'enemy', tid: 'enemy-1', inst: 'enemy|enemy-1|cn-mark-container:88002|interval:1', sb: 0, sa: 1, src: 'actor-109002', act: 'a5' },
      { op: 'remove', el: 999, kind: 'enemy', tid: 'enemy-1', inst: 'enemy|enemy-1|cn-mark-container:88002|interval:1', sb: 1, sa: 0, src: 'actor-109002', act: 'a5' },
    ]);
  });
});
