import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('cnHeadlessResultReport per-hit trace and source exposure', () => {
  it('exposes the applied damage and DPS through the first lethal receipt without changing the fixed window', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    const [
      { createCurrentCnPlanning, createCnPlanningActionDraft },
      { CN_PLANNING_REFERENCE_BASELINE },
      { createCnPlanningWorkerRuntime },
    ] = await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
    ]);
    const worker = createCnPlanningWorkerRuntime();
    const characterId = 101010;
    const response = await worker({
      kind: 'cn-planning', resultMode: 'full', bossScope: true,
      options: {
        planning: createCurrentCnPlanning(), teamSlots: [{ characterId }], observationMs: 6000,
        baseline: { ...CN_PLANNING_REFERENCE_BASELINE, initialEnergy: 100, maxHp: 25 },
        actions: [createCnPlanningActionDraft({ id: 'E', characterId, skillId: 10101012, startMs: 0 })],
      },
    });
    expect(response.ok, response.error).toBe(true);
    const { report } = response;
    const { singleBarKill, fixedWindowDps } = report.fixedBossMetrics;
    expect(singleBarKill).toMatchObject({ status: 'killed', appliedTotals: { enemyHpDamage: 25 } });
    expect(fixedWindowDps.windows.at(-1)).toEqual({ durationMs: 6000, hpDamage: 25, dps: 25 / 6 });
    expect(report.metricsByBasis).toBe(report.fixedBossMetrics.metricsByBasis);
    for (const [basis, metrics] of Object.entries(report.metricsByBasis)) {
      const killMs = metrics.firstLethal[basis === 'campaign' ? 'campaignMs' : 'elapsedMs'];
      expect(killMs).toBeGreaterThan(0);
      expect(metrics.firstLethal).toMatchObject({
        elapsedMs: singleBarKill.firstLethal.timeMs, runtimeSequenceIndex: singleBarKill.firstLethal.runtimeSequenceIndex,
      });
      expect(metrics).toMatchObject({ killHpDamage: 25, killDps: 25 / (killMs / 1000) });
    }
  });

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

  it('exposes damageAttribution v2 (with standalone kibo row & conservation), timelineOverlays, resourceCurves, and expected-crit nonCriticalReference on real public-beta hero+pet runs', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    const [
      { createCurrentCnPlanning, createCnPlanningActionDraft },
      { CN_PLANNING_REFERENCE_BASELINE },
      { loadCnCharacterRuntimeSource },
      { CN_PUBLIC_BETA_SOURCE_ID },
      { CN_CURRENT_PLANNING_CATALOG },
      { createCnPlanningWorkerRuntime },
    ] = await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
      import('../../data/cnCharacterRuntimeSource'),
      import('../../simulation/compiler/cnSourceSnapshot'),
      import('../../data/cnCurrentPlanningCatalog'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
    ]);

    const heroId = 109002;
    const hero = CN_CURRENT_PLANNING_CATALOG.characters.find(c => c.characterId === heroId);
    const source = await loadCnCharacterRuntimeSource(heroId, CN_PUBLIC_BETA_SOURCE_ID);
    const petSource = JSON.parse(readFileSync(`src/data/generated/cn-pet-sources/${CN_PUBLIC_BETA_SOURCE_ID}/pet-source-500537.json`, 'utf8'));

    const actions = [
      createCnPlanningActionDraft({ catalog: CN_CURRENT_PLANNING_CATALOG, id: 'a-hero', characterId: heroId, skillId: hero.actions[0].skillId, startMs: 0 }),
    ];
    const petDeployment = { ownerActorId: `actor-${heroId}`, petId: 500537, petLevel: 30, initialSp: 100, signatureLevel: 1 };
    const worker = createCnPlanningWorkerRuntime({
      loadCharacterSource: async () => source,
      loadPetSource: async () => petSource,
    });
    const baseOpts = {
      planning: createCurrentCnPlanning(),
      teamSlots: [{ characterId: heroId }],
      baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, characterLevel: 50, talentRank: 1, initialEnergy: 100, ordinaryCritical: 2 },
      actions,
      petDeployments: [petDeployment],
      petCommands: [{ id: 'cmd-1', ownerActorId: `actor-${heroId}`, timeMs: 100 }],
    };
    const [expRun, nonCritRun] = await Promise.all([
      worker({ kind: 'cn-planning', resultMode: 'full', bossScope: true, options: baseOpts }),
      worker({ kind: 'cn-planning', resultMode: 'full', bossScope: true, options: { ...baseOpts, baseline: { ...baseOpts.baseline, ordinaryCritical: 0 } } }),
    ]);
    expect(expRun.ok, expRun.error).toBe(true);
    expect(nonCritRun.ok, nonCritRun.error).toBe(true);
    const { report } = expRun;

    // Expected critical applies to BOTH hero and pet hits
    expect(report.ordinaryCriticalHits.some(h => h.policy === 'expected-critical-reference' && h.receiverEntityId === `actor-${heroId}`)).toBe(true);
    expect(report.ordinaryCriticalHits.some(h => h.policy === 'expected-critical-reference' && h.receiverEntityId === `pet:actor-${heroId}:500537`)).toBe(true);
    expect(report.totals.enemyHpDamage).toBeGreaterThan(nonCritRun.report.totals.enemyHpDamage);
    expect(report.damageCurve).toMatchObject({
      total: report.totals.enemyHpDamage,
      windowMs: report.observationEndMs,
    });
    expect(report.damageCurve.dps).toBeCloseTo(report.totals.enemyHpDamage / (report.observationEndMs / 1000), 6);
    expect(report.damageCurve.curve.length).toBeGreaterThan(0);
    expect(report.damageCurve.curve.at(-1).cumulativeDamage).toBe(report.totals.enemyHpDamage);
    expect(report.nonCriticalReference).toEqual(nonCritRun.report.nonCriticalReference);
    expect(report.nonCriticalReference.total).toBe(nonCritRun.report.totals.enemyHpDamage);

    // Real Worker full shield absorption repro: Xiaoyu 10101012, nativePanel=1, ordinaryCritical=2, targetShieldValue=100000, 13000ms
    const xiaoyuSource = await loadCnCharacterRuntimeSource(101010, CN_PUBLIC_BETA_SOURCE_ID);
    const shieldWorker = createCnPlanningWorkerRuntime({
      loadCharacterSource: async () => xiaoyuSource,
    });
    const shieldRun = await shieldWorker({
      kind: 'cn-planning',
      resultMode: 'full',
      bossScope: true,
      options: {
        planning: createCurrentCnPlanning(),
        teamSlots: [{ characterId: 101010 }],
        observationMs: 13000,
        baseline: {
          ...CN_PLANNING_REFERENCE_BASELINE,
          nativePanel: 1,
          characterLevel: 50,
          talentRank: 1,
          initialEnergy: 100,
          ordinaryCritical: 2,
          targetShieldValue: 100000,
        },
        actions: [
          createCnPlanningActionDraft({ catalog: CN_CURRENT_PLANNING_CATALOG, id: 'e-shield', characterId: 101010, skillId: 10101012, startMs: 0 }),
        ],
      },
    });
    expect(shieldRun.ok, shieldRun.error).toBe(true);
    const absorbedSnapshots = shieldRun.report.snapshots.filter(
      s => s.trackKey === 'enemyHpDamage' && s.calculationTrace?.some(st => st.name === 'hp-settlement' && st.shieldAbsorbed > 0),
    );
    expect(absorbedSnapshots.length).toBeGreaterThan(0);
    expect(shieldRun.report.totals.enemyHpDamage).toBe(0);
    expect(shieldRun.report.damageAttribution.diagnostics.filter(d => d.reason === 'shield-absorbed').length).toBe(absorbedSnapshots.length);
    expect(shieldRun.report.damageAttribution.conservation).toEqual({ providerSum: 0, total: 0, ok: true });

    // Conservative damageAttribution v2 with standalone kibo:500537 row
    expect(report.damageAttribution.version).toBe(2);
    expect(report.damageAttribution.critMode).toBe('expected');
    expect(report.damageAttribution.conservation).toEqual({
      providerSum: report.totals.enemyHpDamage,
      total: report.totals.enemyHpDamage,
      ok: true,
    });
    expect(report.damageAttribution.byProvider.some(p => p.providerKey === 'kibo:500537' && p.kind === 'kibo' && p.ownerActorId === `actor-${heroId}`)).toBe(true);

    // Timeline overlays & resourceCurves
    expect(report.timelineOverlays).toMatchObject({
      buffBars: expect.any(Array),
      cooldownBars: expect.any(Array),
      markTracks: expect.any(Array),
      enemyDebuffs: expect.any(Array),
    });
    expect(report.timelineOverlays.buffBars.length).toBeGreaterThan(0);
    expect(report.resourceCurves).toMatchObject({
      durationMs: report.observationEndMs,
      toughness: {
        max: expect.any(Number),
        points: expect.any(Array),
        breakWindows: expect.any(Array),
        thresholds: { jointStrike: expect.any(Number), critical: expect.any(Number) },
      },
      sp: {
        max: 100,
        series: expect.any(Array),
      },
    });
    expect(report.resourceCurves.toughness.points.length).toBeGreaterThan(0);
    expect(report.resourceCurves.sp.series.some(s => s.actorId === `actor-${heroId}`)).toBe(true);
  }, 45000);

  it('preserves explicit criticalConfiguration for zero-damage public-beta axes across modes 0/2/1 without fabricating hits', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    const [
      { createCurrentCnPlanning, createCnPlanningActionDraft },
      { CN_PLANNING_REFERENCE_BASELINE },
      { CN_CURRENT_PLANNING_CATALOG },
      { createCnPlanningWorkerRuntime },
      { resolveCnFullReportViewState },
    ] = await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../domain/cnPlanningCalculation'),
      import('../../data/cnCurrentPlanningCatalog'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../features/workbench/cnWorkbenchStateHelpers'),
    ]);

    const worker = createCnPlanningWorkerRuntime();
    const runMode = async (ordinaryCritical, ordinaryCriticalSeed = 12345) => worker({
      id: `fengtang-zero-${ordinaryCritical}-${ordinaryCriticalSeed}`,
      kind: 'cn-planning',
      resultMode: 'full',
      bossScope: true,
      fileName: `fengtang-zero-${ordinaryCritical}`,
      options: {
        planning: createCurrentCnPlanning(),
        teamSlots: [{ characterId: 199008 }],
        observationMs: 13000,
        baseline: {
          ...CN_PLANNING_REFERENCE_BASELINE,
          nativePanel: 1,
          characterLevel: 50,
          talentRank: 1,
          initialEnergy: 100,
          ordinaryCritical,
          ordinaryCriticalSeed,
        },
        actions: [
          createCnPlanningActionDraft({
            catalog: CN_CURRENT_PLANNING_CATALOG,
            id: 'ft-e-0',
            characterId: 199008,
            skillId: 19900812,
            startMs: 0,
          }),
        ],
      },
    });

    const [res0, res2, res1] = await Promise.all([
      runMode(0),
      runMode(2),
      runMode(1, 424242),
    ]);

    for (const [mode, res, expectedLabel, expectedSeed] of [
      [0, res0, 'none', null],
      [2, res2, 'expected', null],
      [1, res1, 'seed', 424242],
    ]) {
      expect(res.ok, res.error).toBe(true);
      const rep = res.report;
      // Zero damage and zero ordinary-critical hits: nothing fabricated.
      expect(rep.totals.enemyHpDamage).toBe(0);
      expect(rep.ordinaryCriticalHits).toEqual([]);
      // Real light mark 950 from 880ms is present in timelineOverlays.
      const lightTrack = rep.timelineOverlays.markTracks.find(t => t.elementId === 950);
      expect(lightTrack).toBeTruthy();
      expect(lightTrack.segments.some(seg => seg.startMs === 880 && seg.stacks >= 1)).toBe(true);
      // Explicit executed critical metadata propagated to report and damageAttribution.
      expect(rep.criticalConfiguration).toMatchObject({
        mode,
        critMode: expectedLabel,
        seed: expectedSeed,
      });
      expect(rep.damageAttribution.critMode).toBe(expectedLabel);
      expect(rep.damageAttribution.seed).toBe(expectedSeed);

      // Matching key + critMode (+ seed) displays the real zero-damage report with marks & curves.
      const matchingKey = `key-mode-${mode}`;
      const viewState = resolveCnFullReportViewState({
        inputKey: matchingKey,
        report: rep,
        reportKey: matchingKey,
        timelineStatus: 'ready',
        supportSupported: true,
        actionCount: 1,
        critMode: mode,
        critSeed: mode === 1 ? 424242 : 12345,
      });
      expect(viewState).toMatchObject({ status: 'ready', stale: false });
      expect(viewState.displayReport).toBe(rep);
    }

    // Mismatched critMode, mismatched seed, or mismatched inputKey still resolves to stale / null.
    expect(resolveCnFullReportViewState({
      inputKey: 'k-expected',
      report: res2.report,
      reportKey: 'k-expected',
      timelineStatus: 'ready',
      supportSupported: true,
      actionCount: 1,
      critMode: 0,
    })).toMatchObject({ status: 'stale', displayReport: null, stale: true });

    expect(resolveCnFullReportViewState({
      inputKey: 'k-seed',
      report: res1.report,
      reportKey: 'k-seed',
      timelineStatus: 'ready',
      supportSupported: true,
      actionCount: 1,
      critMode: 1,
      critSeed: 99999,
    })).toMatchObject({ status: 'stale', displayReport: null, stale: true });

    expect(resolveCnFullReportViewState({
      inputKey: 'k-new',
      report: res2.report,
      reportKey: 'k-old',
      timelineStatus: 'ready',
      supportSupported: true,
      actionCount: 1,
      critMode: 2,
    })).toMatchObject({ status: 'stale', displayReport: null, stale: true });

    // Legacy report without criticalConfiguration still falls back to damageAttribution.critMode
    const legacyNoCfg = { ...res0.report };
    delete legacyNoCfg.criticalConfiguration;
    expect(resolveCnFullReportViewState({
      inputKey: 'k-legacy',
      report: legacyNoCfg,
      reportKey: 'k-legacy',
      timelineStatus: 'ready',
      supportSupported: true,
      actionCount: 1,
      critMode: 0,
    })).toMatchObject({ status: 'ready', displayReport: legacyNoCfg });
    expect(resolveCnFullReportViewState({
      inputKey: 'k-legacy',
      report: legacyNoCfg,
      reportKey: 'k-legacy',
      timelineStatus: 'ready',
      supportSupported: true,
      actionCount: 1,
      critMode: 2,
    })).toMatchObject({ status: 'stale', displayReport: null });
  }, 45000);
});
