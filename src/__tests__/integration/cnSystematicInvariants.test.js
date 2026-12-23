import { describe, expect, it } from 'vitest';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import liveCultivationCatalog from '../../data/cn35102511CultivationCatalog.json';
import { CN_LIVE_35102511_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import {
  CN_PLANNING_MODE,
  createCnPlanningActionDraft,
  normalizeCnPlanning,
  resolveCnPlanningSource,
} from '../../domain/cnPlanningDraft';
import {
  getCnPlanningActionPresentation,
  resolveCnPlanningAppendSuggestion,
  resolveCnStaticHandoffGuide,
  resolveCnStaticNormalChainPlan,
} from '../../domain/cnPlanningTimeline';
import { lookupCnStaticCompoundHandoffEntry } from '../../domain/cnStaticHandoffCatalog';
import { buildCnNewHeroDefaultBaseline } from '../../domain/cnLoadoutDefaults';
import { createCnPlanningWorkerRuntime } from '../../features/workbench/cnPlanningWorkerRuntime';
import { projectCnFullReportActionCompletions } from '../../simulation/projection/cnActionCompletions';
import { packCnEditFastResponse } from '../../simulation/projection/cnEditOverlayProjection';

const liveCatalog = CN_PLANNING_CATALOGS.find(
  row => row.sourceSnapshotId === CN_LIVE_35102511_SOURCE_ID,
);
const planning = normalizeCnPlanning({ mode: CN_PLANNING_MODE, source: liveCatalog });
const source = resolveCnPlanningSource(planning);
const heroById = new Map(source.heroes.map(hero => [hero.characterId, hero]));

const KIND = {
  A: 'normal-attack',
  H: 'charged-attack',
  E: 'star-skill',
  R: 'ultimate',
  dodge: 'dodge',
  parry: 'perfect-parry',
  plunge: 'plunging-attack',
};

function getSkill(hero, key) {
  return hero.actions.find(
    action => action.actionKind === KIND[key] && !action.autoTriggeredOnly && !action.libraryHidden,
  );
}

function makeDraft(hero, id, key, startMs) {
  return createCnPlanningActionDraft({
    catalog: liveCatalog,
    id,
    characterId: hero.characterId,
    skillId: getSkill(hero, key).skillId,
    startMs,
    ...(key === 'A' ? { normalInputMode: 'tap' } : {}),
  });
}

function makeBaseline(characterId, grade = 0) {
  return buildCnNewHeroDefaultBaseline(liveCultivationCatalog, characterId, {
    grade,
    initialEnergy: 100,
    maxHp: 1e8,
    targetToughness: 100000,
    ordinaryCritical: 0,
  });
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isResourceOrCooldownRejection(error) {
  const msg = String(error ?? '');
  return /能量|SP|冷却|CD|充能|资源不足|消耗不足/u.test(msg);
}

function controlSignature(report) {
  return (report?.mainSkillLifecycles ?? []).map(life => [
    life.actionId,
    life.controlId,
    life.formIndex,
    life.startedAtMs,
    life.stoppedAtMs,
  ]);
}

function totalDamageOf(report) {
  return Number(report?.damageCurve?.total ?? report?.summary?.totalDamage ?? 0);
}

function endEnergyOf(report) {
  const series = report?.resourceCurves?.sp?.series?.[0];
  if (!series?.points?.length) return null;
  return series.points.at(-1)?.value ?? null;
}

describe('35102511 systematic planning & runtime invariants (r62-A)', () => {
  const worker = createCnPlanningWorkerRuntime();

  it('P0-2: all 24 heroes support 0ms open normal-chain across grades 0/4/6 on 20ms grid while keeping Chiyo C1+ E route conservative', () => {
    expect(source.heroes).toHaveLength(24);
    for (const hero of source.heroes) {
      const cid = hero.characterId;
      const g0 = resolveCnStaticNormalChainPlan({
        planning,
        actions: [],
        teamSlots: [{ characterId: cid }],
        characterId: cid,
        baseline: makeBaseline(cid, 0),
        observationMs: 30000,
        ids: Array.from({ length: 12 }, (_, i) => `open-${cid}-0-${i}`),
      });
      expect(g0?.status, `hero ${cid} g0`).toBe('ready');
      expect(g0.actions.length).toBeGreaterThanOrEqual(3);
      for (const grade of [4, 6]) {
        const gx = resolveCnStaticNormalChainPlan({
          planning,
          actions: [],
          teamSlots: [{ characterId: cid }],
          characterId: cid,
          baseline: makeBaseline(cid, grade),
          observationMs: 30000,
          ids: Array.from({ length: 12 }, (_, i) => `open-${cid}-${grade}-${i}`),
        });
        expect(gx?.status, `hero ${cid} g${grade}`).toBe('ready');
        expect(gx.actions.map(a => a.startMs)).toEqual(g0.actions.map(a => a.startMs));
        for (const action of gx.actions) {
          expect(action.startMs % 20).toBe(0);
        }
      }
    }

    // Chiyo C1+ E->normal-chain has genuine grade routing change (10400103) and must NOT blindly reuse g0 route
    const chiyo = heroById.get(104001);
    const chiyoE = makeDraft(chiyo, 'e0', 'E', 0);
    expect(
      resolveCnStaticNormalChainPlan({
        planning,
        actions: [chiyoE],
        teamSlots: [{ characterId: 104001 }],
        characterId: 104001,
        baseline: makeBaseline(104001, 0),
        observationMs: 30000,
        ids: Array.from({ length: 12 }, (_, i) => `ce0-${i}`),
      })?.status,
    ).toBe('ready');
    for (const grade of [1, 4, 6]) {
      expect(
        resolveCnStaticNormalChainPlan({
          planning,
          actions: [chiyoE],
          teamSlots: [{ characterId: 104001 }],
          characterId: 104001,
          baseline: makeBaseline(104001, grade),
          observationMs: 30000,
          ids: Array.from({ length: 12 }, (_, i) => `ce${grade}-${i}`),
        }),
      ).toBeNull();
    }
  });

  it('P1-3 & P1-4: Summer 109002 opening H->A (2040ms) and H->dodge (20ms) hold across grades 0/4/6 while 108001 stays strict, and MoYin 10900143:0 renders follow-up name on 35102511', () => {
    const summer = heroById.get(109002);
    const h0 = makeDraft(summer, 'h0', 'H', 0);
    for (const grade of [0, 4, 6]) {
      const baseline = makeBaseline(109002, grade);
      const guideA = resolveCnStaticHandoffGuide({
        actions: [h0],
        baseline,
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        handoffQuery: {
          actorId: 'actor-109002',
          next: { skillId: 10900201, actionKind: 'normal-attack', inputType: 1 },
        },
        observationMs: 30000,
      });
      expect(guideA, `Summer g${grade} H->A`).toMatchObject({
        status: 'verified',
        earliest: { inputAtMs: 2040 },
        safe: { inputAtMs: 2040 },
      });

      const guideDodge = resolveCnStaticHandoffGuide({
        actions: [h0],
        baseline,
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        handoffQuery: {
          actorId: 'actor-109002',
          next: { skillId: 10900214, actionKind: 'dodge', inputType: 101 },
        },
        observationMs: 30000,
      });
      expect(guideDodge, `Summer g${grade} H->dodge`).toMatchObject({
        earliest: { inputAtMs: 20 },
      });
    }

    // Differing multi-grade compound (108001) remains strictly rejected across grades
    expect(
      lookupCnStaticCompoundHandoffEntry(
        108001,
        {
          inputControlId: 10800110,
          inputFormIndex: 0,
          tailControlId: 10800110,
          tailFormIndex: 1,
          tailStartDeltaMs: 20,
          grade: 4,
          chargeDurationMs: null,
        },
        CN_LIVE_35102511_SOURCE_ID,
      ),
    ).toBeNull();

    // P1-4: MoYin 10900143:0 presentation on 35102511
    const moyinFollow = getCnPlanningActionPresentation(
      10900143,
      0,
      null,
      CN_LIVE_35102511_SOURCE_ID,
      10900143,
    );
    expect(moyinFollow).toMatchObject({
      name: '追击',
      standardName: '普攻',
      actionKind: 'normal-attack',
      display: {
        familyName: '普攻',
        variantName: '普攻 · 追击',
        variantKey: 'normal-follow-up',
        evidence: { sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID, controlId: 10900143, formIndex: 0 },
      },
    });
  });

  it('P1-1 & P1-5: representative multi-step sequences settle with 0 rejections, 0 missing hits, and clean Worker displayFacts cache isolation', async () => {
    const chiyo = heroById.get(104001);
    const chiyoBase = makeBaseline(104001, 0);

    // 1. 104001 R + normal-chain + E
    const r0 = makeDraft(chiyo, 'r0', 'R', 0);
    const rNc = resolveCnStaticNormalChainPlan({
      planning,
      actions: [r0],
      teamSlots: [{ characterId: 104001 }],
      characterId: 104001,
      baseline: chiyoBase,
      observationMs: 35000,
      ids: Array.from({ length: 12 }, (_, i) => `rnc-${i}`),
    });
    const rSeq = [r0, ...rNc.actions];
    const rESugg = resolveCnPlanningAppendSuggestion({
      actions: rSeq,
      actorId: 'actor-104001',
      skillId: 10400112,
      actionKind: 'star-skill',
      sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
      baseline: chiyoBase,
      observationMs: 35000,
      staticHandoffCatalog: true,
    });
    expect(rESugg.source).toBe('safe');
    const rEActions = [...rSeq, makeDraft(chiyo, 'tail-e', 'E', rESugg.startMs)];
    const rEFull = await worker({
      kind: 'cn-planning',
      bossScope: true,
      resultMode: 'full',
      options: { planning, observationMs: 35000, baseline: chiyoBase, teamSlots: [{ characterId: 104001 }], actions: rEActions },
    });
    expect(rEFull.ok, rEFull.error).toBe(true);
    for (const c of rEFull.report.actionCompletions ?? []) {
      expect(c.status, `R+nc+E ${c.actionId}`).not.toBe('damage-interrupted');
      expect(c.confirmedMissingCount, `R+nc+E ${c.actionId}`).toBe(0);
    }

    // 2. 104001 E + normal-chain + H
    const e0 = makeDraft(chiyo, 'e0', 'E', 0);
    const eNc = resolveCnStaticNormalChainPlan({
      planning,
      actions: [e0],
      teamSlots: [{ characterId: 104001 }],
      characterId: 104001,
      baseline: chiyoBase,
      observationMs: 35000,
      ids: Array.from({ length: 12 }, (_, i) => `enc-${i}`),
    });
    const eSeq = [e0, ...eNc.actions];
    const eHSugg = resolveCnPlanningAppendSuggestion({
      actions: eSeq,
      actorId: 'actor-104001',
      skillId: 10400110,
      actionKind: 'charged-attack',
      sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
      baseline: chiyoBase,
      observationMs: 35000,
      staticHandoffCatalog: true,
    });
    expect(eHSugg.source).toBe('safe');
    const eHFull = await worker({
      kind: 'cn-planning',
      bossScope: true,
      resultMode: 'full',
      options: {
        planning,
        observationMs: 35000,
        baseline: chiyoBase,
        teamSlots: [{ characterId: 104001 }],
        actions: [...eSeq, makeDraft(chiyo, 'tail-h', 'H', eHSugg.startMs)],
      },
    });
    expect(eHFull.ok, eHFull.error).toBe(true);
    for (const c of eHFull.report.actionCompletions ?? []) {
      expect(c.status, `E+nc+H ${c.actionId}`).not.toBe('damage-interrupted');
      expect(c.confirmedMissingCount, `E+nc+H ${c.actionId}`).toBe(0);
    }

    // 3. 109002 dodge@0 -> dodge@500 -> A@520 -> R (10900215 dodge-attack proved, 0 missing hits)
    const summer = heroById.get(109002);
    const summerBase = makeBaseline(109002, 0);
    const f6Prefix = [
      makeDraft(summer, 'd0', 'dodge', 0),
      makeDraft(summer, 'd1', 'dodge', 500),
      makeDraft(summer, 'a2', 'A', 520),
    ];
    const f6RSugg = resolveCnPlanningAppendSuggestion({
      actions: f6Prefix,
      actorId: 'actor-109002',
      skillId: 10900213,
      actionKind: 'ultimate',
      sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
      baseline: summerBase,
      observationMs: 35000,
      staticHandoffCatalog: true,
    });
    expect(f6RSugg.source).toBe('safe');
    const f6Full = await worker({
      kind: 'cn-planning',
      bossScope: true,
      resultMode: 'full',
      options: {
        planning,
        observationMs: 35000,
        baseline: summerBase,
        teamSlots: [{ characterId: 109002 }],
        actions: [...f6Prefix, makeDraft(summer, 'r3', 'R', f6RSugg.startMs)],
      },
    });
    expect(f6Full.ok, f6Full.error).toBe(true);
    for (const c of f6Full.report.actionCompletions ?? []) {
      expect(c.status, `summer dodge->dodge->A->R ${c.actionId}`).not.toBe('damage-interrupted');
      expect(c.confirmedMissingCount, `summer dodge->dodge->A->R ${c.actionId}`).toBe(0);
    }

    // 4. 101010 H@0 -> dodge@1120 -> dodge@1620 -> A@1720 -> A (10101015 dodge-attack -> 2100ms, 0 rejections)
    const yu = heroById.get(101010);
    const yuBase = makeBaseline(101010, 0);
    const f0Prefix = [
      makeDraft(yu, 'h0', 'H', 0),
      makeDraft(yu, 'd1', 'dodge', 1120),
      makeDraft(yu, 'd2', 'dodge', 1620),
      makeDraft(yu, 'a3', 'A', 1720),
    ];
    const f0ASugg = resolveCnPlanningAppendSuggestion({
      actions: f0Prefix,
      actorId: 'actor-101010',
      skillId: 10101001,
      actionKind: 'normal-attack',
      sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
      baseline: yuBase,
      observationMs: 35000,
      staticHandoffCatalog: true,
    });
    expect(f0ASugg).toMatchObject({ startMs: 2100, source: 'safe' });
    const f0Full = await worker({
      kind: 'cn-planning',
      bossScope: true,
      resultMode: 'full',
      options: {
        planning,
        observationMs: 35000,
        baseline: yuBase,
        teamSlots: [{ characterId: 101010 }],
        actions: [...f0Prefix, makeDraft(yu, 'a4', 'A', f0ASugg.startMs)],
      },
    });
    expect(f0Full.ok, f0Full.error).toBe(true);
    for (const c of f0Full.report.actionCompletions ?? []) {
      expect(c.status, `xiaoyu fuzz-0 ${c.actionId}`).not.toBe('damage-interrupted');
      expect(c.confirmedMissingCount, `xiaoyu fuzz-0 ${c.actionId}`).toBe(0);
    }

    // 5. P1-5: Worker internal cache (timeline preview with displayFacts -> same-key edit-fast -> full)
    const isolatedWorker = createCnPlanningWorkerRuntime();
    const cacheOpts = {
      planning,
      observationMs: 20000,
      baseline: chiyoBase,
      teamSlots: [{ characterId: 104001 }],
      actions: [e0, makeDraft(chiyo, 'r1', 'R', 400)],
    };
    const tlRes = await isolatedWorker({ kind: 'cn-planning', bossScope: true, resultMode: 'timeline', options: cacheOpts });
    expect(tlRes.ok, tlRes.error).toBe(true);
    expect(Array.isArray(tlRes.report.displayFacts)).toBe(true);
    const efRes = await isolatedWorker({ kind: 'cn-planning', bossScope: true, resultMode: 'edit-fast', options: cacheOpts });
    expect(efRes.ok, efRes.error).toBe(true);
    expect(efRes.report.actionCompletions).toBeUndefined();
    const flRes = await isolatedWorker({ kind: 'cn-planning', bossScope: true, resultMode: 'full', options: cacheOpts });
    expect(flRes.ok, flRes.error).toBe(true);
    expect(flRes.report.actionCompletions?.find(c => c.actionId === 'e0')).toMatchObject({
      status: 'complete-follow-through',
      confirmedMissingCount: 0,
    });
  }, 120000);

  it('Fixed-seed mixed fuzzer: 0 non-resource rejections, 0 unexpected missing hits, and 100% edit-fast vs full parity', async () => {
    // Includes 103002 (Ruby 103002440 fix from r62-B) across grades 0 & 4
    const targets = [
      { cid: 101010, grade: 0 },
      { cid: 101010, grade: 4 },
      { cid: 103002, grade: 0 },
      { cid: 103002, grade: 4 },
      { cid: 104001, grade: 0 },
      { cid: 104001, grade: 4 },
      { cid: 109002, grade: 0 },
      { cid: 101014, grade: 0 },
      { cid: 101007, grade: 0 },
      { cid: 101008, grade: 0 },
      { cid: 111001, grade: 0 },
      { cid: 112001, grade: 0 },
      { cid: 199001, grade: 0 },
    ];
    const rng = mulberry32(0x35102511);
    const pool = ['A', 'A', 'normal-chain', 'H', 'E', 'R', 'dodge', 'parry', 'plunge'];
    const rejections = [];
    const missingHits = [];
    const parityMismatches = [];

    for (let runIdx = 0; runIdx < targets.length; runIdx += 1) {
      const target = targets[runIdx];
      const hero = heroById.get(target.cid);
      const baseline = makeBaseline(target.cid, target.grade);
      const steps = 6 + Math.floor(rng() * 3); // 6..8 steps per hero
      const seq = [];
      let usedR = false;

      for (let s = 0; s < steps; s += 1) {
        let pick = pool[Math.floor(rng() * pool.length)];
        if (pick === 'R' && usedR) pick = 'H';
        if (pick === 'R') usedR = true;
        if (pick === 'normal-chain') {
          const nc = resolveCnStaticNormalChainPlan({
            planning,
            actions: seq,
            teamSlots: [{ characterId: target.cid }],
            characterId: target.cid,
            baseline,
            observationMs: 36000,
            ids: Array.from({ length: 12 }, (_, i) => `fz-${runIdx}-${s}-${i}`),
          });
          if (nc?.status === 'ready' && nc.actions?.length) {
            seq.push(...nc.actions);
            continue;
          }
          pick = 'A';
        }
        const skill = getSkill(hero, pick);
        const startMs = seq.length === 0
          ? 0
          : resolveCnPlanningAppendSuggestion({
              actions: seq,
              actorId: `actor-${target.cid}`,
              skillId: skill.skillId,
              actionKind: KIND[pick],
              sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
              baseline,
              observationMs: 36000,
              staticHandoffCatalog: true,
            })?.startMs;
        if (!Number.isSafeInteger(startMs) || startMs >= 32000) break;
        const lastStart = seq.at(-1)?.startMs ?? -1;
        if (startMs <= lastStart) break;
        seq.push(makeDraft(hero, `fz-${runIdx}-${s}-${pick}`, pick, startMs));
      }

      const opts = {
        planning,
        observationMs: 36000,
        baseline,
        teamSlots: [{ characterId: target.cid }],
        actions: seq,
      };
      const [fastRes, fullRes] = await Promise.all([
        worker({ kind: 'cn-planning', bossScope: true, resultMode: 'edit-fast', options: opts }),
        worker({ kind: 'cn-planning', bossScope: true, resultMode: 'full', options: opts }),
      ]);
      if (!fastRes.ok || !fullRes.ok) {
        if (fastRes.ok !== fullRes.ok) {
          parityMismatches.push({ runIdx, cid: target.cid, grade: target.grade, fastOk: fastRes.ok, fullOk: fullRes.ok });
        } else if (!isResourceOrCooldownRejection(fullRes.error)) {
          rejections.push({ runIdx, cid: target.cid, grade: target.grade, error: fullRes.error, seq: seq.map(a => `${a.id}@${a.startMs}`) });
        }
        continue;
      }

      const fastSig = controlSignature(fastRes.report);
      const fullSig = controlSignature(fullRes.report);
      const fastDmg = totalDamageOf(fastRes.report);
      const fullDmg = totalDamageOf(fullRes.report);
      const fastSp = endEnergyOf(fastRes.report);
      const fullSp = endEnergyOf(fullRes.report);
      if (JSON.stringify(fastSig) !== JSON.stringify(fullSig) || fastDmg !== fullDmg || fastSp !== fullSp) {
        parityMismatches.push({ runIdx, cid: target.cid, grade: target.grade, fastDmg, fullDmg, fastSp, fullSp });
      }

      const completions = projectCnFullReportActionCompletions(fullRes.report) ?? fullRes.report.actionCompletions ?? [];
      for (const comp of completions) {
        if (comp.status === 'damage-interrupted' && comp.confirmedMissingCount > 0) {
          missingHits.push({ runIdx, cid: target.cid, grade: target.grade, actionId: comp.actionId, missing: comp.confirmedMissingCount });
        }
      }
    }

    expect(rejections, `non-resource rejections: ${JSON.stringify(rejections)}`).toEqual([]);
    expect(missingHits, `damage-interrupted hits: ${JSON.stringify(missingHits)}`).toEqual([]);
    expect(parityMismatches, `edit-fast vs full mismatches: ${JSON.stringify(parityMismatches)}`).toEqual([]);
  }, 120000);

  it('r62-R2: Xiaoyu 101010 H@0 -> normal-chain (grades 0 & 4) and representative heroes {H, E, R, dodge} -> normal-chain settle cleanly with zero internal errors', async () => {
    // 1. Xiaoyu 101010 H@0 -> normal-chain (grades 0 & 4): UI click path auto-advances past 1320..1720ms heavy window to 1740ms
    const xiaoyu = heroById.get(101010);
    const xiaoyuIds = Array.from({ length: xiaoyu.normalChain.maxInputs }, (_, i) => `xy-h-nc-${i}`);
    for (const grade of [0, 4]) {
      const baseline = makeBaseline(101010, grade);
      const h0 = makeDraft(xiaoyu, 'op-h0', 'H', 0);
      const sugg = resolveCnPlanningAppendSuggestion({
        actions: [h0],
        actorId: 'actor-101010',
        skillId: 10101001,
        actionKind: 'normal-attack',
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        baseline,
        observationMs: 30000,
        staticHandoffCatalog: true,
      });
      expect(sugg.startMs).toBe(1320);

      const handoffQuery = {
        actorId: 'actor-101010',
        actionId: 'op-h0',
        next: { actorId: 'actor-101010', inputType: 1, skillId: 10101001, gesture: 'tap' },
      };
      const ncRes = await worker({
        kind: 'cn-planning',
        bossScope: true,
        resultMode: 'normal-chain',
        options: {
          planning,
          teamSlots: [{ characterId: 101010 }],
          actions: [h0],
          observationMs: 30000,
          baseline,
          normalChain: {
            ids: xiaoyuIds,
            characterId: 101010,
            skillId: 10101001,
            startMs: sugg.startMs,
            handoffQuery,
          },
        },
      });
      expect(ncRes.ok, `Xiaoyu g${grade} H@0 click normal-chain: ${ncRes.error}`).toBe(true);
      expect(ncRes.report.normalChainPlan.actions.map(a => a.startMs)).toEqual([1740, 2100, 2720, 3520, 4040]);

      const fullActions = [h0, ...ncRes.report.normalChainPlan.actions];
      const [fastRes, fullRes] = await Promise.all([
        worker({
          kind: 'cn-planning',
          bossScope: true,
          resultMode: 'edit-fast',
          options: { planning, teamSlots: [{ characterId: 101010 }], actions: fullActions, observationMs: 30000, baseline },
        }),
        worker({
          kind: 'cn-planning',
          bossScope: true,
          resultMode: 'full',
          options: { planning, teamSlots: [{ characterId: 101010 }], actions: fullActions, observationMs: 30000, baseline },
        }),
      ]);
      expect(fastRes.ok, `Xiaoyu g${grade} edit-fast: ${fastRes.error}`).toBe(true);
      expect(fullRes.ok, `Xiaoyu g${grade} full: ${fullRes.error}`).toBe(true);
      for (const comp of fullRes.report.actionCompletions ?? []) {
        expect(comp.status, `Xiaoyu g${grade} ${comp.actionId}`).not.toBe('damage-interrupted');
        expect(comp.confirmedMissingCount ?? 0, `Xiaoyu g${grade} ${comp.actionId}`).toBe(0);
      }

      // Explicit drop onto 1320ms (without handoffQuery) must return a readable Chinese rejection, never English internal error
      const dropRes = await worker({
        kind: 'cn-planning',
        bossScope: true,
        resultMode: 'normal-chain',
        options: {
          planning,
          teamSlots: [{ characterId: 101010 }],
          actions: [h0],
          observationMs: 30000,
          baseline,
          normalChain: { ids: xiaoyuIds, characterId: 101010, skillId: 10101001, startMs: 1320 },
        },
      });
      expect(dropRes.ok).toBe(false);
      expect(dropRes.error).not.toMatch(/CN resource chain seed/i);
      expect(dropRes.error).toContain('派生重击');
      expect(dropRes.error).toContain('1.74s');
    }

    // 2. Representative heroes {H, E, R, dodge} -> normal-chain across heavy-deriving and repeat-counter dodge-attack heroes
    const representativeCases = [
      [101010, ['R', 'E', 'dodge']],
      [103002, ['H', 'E', 'dodge']],
      [111001, ['H', 'E', 'dodge']],
      [107001, ['H', 'E', 'dodge']],
      [199003, ['H', 'E', 'R', 'dodge']],
      [104001, ['H', 'E', 'dodge']],
      [109002, ['H', 'E', 'dodge']],
    ];
    for (const [cid, opKeys] of representativeCases) {
      const hero = heroById.get(cid);
      const baseline = makeBaseline(cid, 0);
      const entrySkillId = hero.normalChain.entrySkillId;
      const ids = Array.from({ length: hero.normalChain.maxInputs }, (_, i) => `rep-${cid}-${i}`);
      for (const opKey of opKeys) {
        const op = makeDraft(hero, `op-${cid}-${opKey}`, opKey, 0);
        const staticPlan = resolveCnStaticNormalChainPlan({
          planning,
          actions: [op],
          teamSlots: [{ characterId: cid }],
          characterId: cid,
          baseline,
          observationMs: 30000,
          ids,
        });
        let plannedActions;
        if (staticPlan?.status === 'ready') {
          plannedActions = staticPlan.actions;
        } else {
          const sugg = resolveCnPlanningAppendSuggestion({
            actions: [op],
            actorId: `actor-${cid}`,
            skillId: entrySkillId,
            actionKind: 'normal-attack',
            sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
            baseline,
            observationMs: 30000,
            staticHandoffCatalog: true,
          });
          const startMs = sugg?.source === 'safe' || sugg?.source === 'cooldown-aligned' ? sugg.startMs : undefined;
          const handoffQuery = {
            actorId: `actor-${cid}`,
            actionId: op.id,
            next: { actorId: `actor-${cid}`, inputType: 1, skillId: entrySkillId, gesture: 'tap' },
          };
          const ncRes = await worker({
            kind: 'cn-planning',
            bossScope: true,
            resultMode: 'normal-chain',
            options: {
              planning,
              teamSlots: [{ characterId: cid }],
              actions: [op],
              observationMs: 30000,
              baseline,
              normalChain: {
                ids,
                characterId: cid,
                skillId: entrySkillId,
                ...(startMs != null ? { startMs } : {}),
                handoffQuery,
              },
            },
          });
          expect(ncRes.ok, `hero ${cid} ${opKey}->normal-chain: ${ncRes.error}`).toBe(true);
          plannedActions = ncRes.report.normalChainPlan.actions;
        }
        expect(plannedActions.length, `hero ${cid} ${opKey} chain length`).toBeGreaterThanOrEqual(1);
        const fullRes = await worker({
          kind: 'cn-planning',
          bossScope: true,
          resultMode: 'full',
          options: {
            planning,
            teamSlots: [{ characterId: cid }],
            actions: [op, ...plannedActions],
            observationMs: 30000,
            baseline,
          },
        });
        expect(fullRes.ok, `hero ${cid} ${opKey} full: ${fullRes.error}`).toBe(true);
        for (const comp of fullRes.report.actionCompletions ?? []) {
          expect(comp.status, `hero ${cid} ${opKey} ${comp.actionId}`).not.toBe('damage-interrupted');
          expect(comp.confirmedMissingCount ?? 0, `hero ${cid} ${opKey} ${comp.actionId}`).toBe(0);
        }
      }
    }
  }, 120000);

  it('r62-R3: calibrates hitstop-stretched 35102511 static handoff guide (Xiaoyu g4 H@0->A1..A5->dodge@4540->E@4860) in both edit-fast and full while keeping un-frozen baselines and size budget intact', async () => {
    const xiaoyu = heroById.get(101010);
    const baseline = makeBaseline(101010, 4);
    const prefixActions = [
      makeDraft(xiaoyu, 'h0', 'H', 0),
      ...[1740, 2100, 2720, 3520, 4040].map((ms, i) => makeDraft(xiaoyu, `a${i + 1}`, 'A', ms)),
      makeDraft(xiaoyu, 'd1', 'dodge', 4540),
    ];

    const [fastPrefix, fullPrefix] = await Promise.all([
      worker({
        kind: 'cn-planning',
        bossScope: true,
        resultMode: 'edit-fast',
        options: { planning, teamSlots: [{ characterId: 101010 }], actions: prefixActions, observationMs: 30000, baseline },
      }),
      worker({
        kind: 'cn-planning',
        bossScope: true,
        resultMode: 'full',
        options: { planning, teamSlots: [{ characterId: 101010 }], actions: prefixActions, observationMs: 30000, baseline },
      }),
    ]);
    expect(fastPrefix.ok, fastPrefix.error).toBe(true);
    expect(fullPrefix.ok, fullPrefix.error).toBe(true);
    expect(Array.isArray(fastPrefix.report.interruptWindows)).toBe(true);
    expect(fastPrefix.report.interruptWindows.length).toBeGreaterThan(0);
    const wireBytes = Buffer.byteLength(JSON.stringify(packCnEditFastResponse(fastPrefix)));
    expect(wireBytes).toBeLessThan(128 * 1024);

    for (const [label, rep] of [['edit-fast', fastPrefix.report], ['full', fullPrefix.report]]) {
      const guide = resolveCnStaticHandoffGuide({
        actions: prefixActions,
        report: rep,
        current: true,
        actorId: 'actor-101010',
        skillId: 10101012,
        actionKind: 'star-skill',
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        baseline,
        observationMs: 30000,
      });
      expect(guide, `${label} guide`).toMatchObject({
        status: 'verified',
        naturalStopMs: 6100,
        earliest: { inputAtMs: 4860 },
        safe: { inputAtMs: 4860 },
      });

      const sugg = resolveCnPlanningAppendSuggestion({
        actions: prefixActions,
        report: rep,
        current: true,
        actorId: 'actor-101010',
        skillId: 10101012,
        actionKind: 'star-skill',
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        baseline,
        observationMs: 30000,
        staticHandoffCatalog: true,
      });
      expect(sugg, `${label} suggestion`).toMatchObject({ startMs: 4860, source: 'safe' });
    }

    const withE = [...prefixActions, makeDraft(xiaoyu, 'e1', 'E', 4860)];
    const [fastWithE, fullWithE] = await Promise.all([
      worker({
        kind: 'cn-planning',
        bossScope: true,
        resultMode: 'edit-fast',
        policy: 'edit-partial-v1',
        options: { planning, teamSlots: [{ characterId: 101010 }], actions: withE, observationMs: 30000, baseline },
      }),
      worker({
        kind: 'cn-planning',
        bossScope: true,
        resultMode: 'full',
        policy: 'edit-partial-v1',
        options: { planning, teamSlots: [{ characterId: 101010 }], actions: withE, observationMs: 30000, baseline },
      }),
    ]);
    expect(fastWithE, fastWithE.error).toMatchObject({ ok: true, partial: false, editOverlay: null });
    expect(fullWithE, fullWithE.error).toMatchObject({ ok: true, partial: false, editOverlay: null });
    for (const comp of fullWithE.report.actionCompletions ?? []) {
      expect(comp.status, `withE ${comp.actionId}`).not.toBe('damage-interrupted');
      expect(comp.confirmedMissingCount ?? 0, `withE ${comp.actionId}`).toBe(0);
    }

    // Un-frozen dodge@0 -> E (100ms) and dodge@0 -> dodge (500ms) remain untouched
    const dodgeOnly = [makeDraft(xiaoyu, 'd0', 'dodge', 0)];
    const dodgeFast = await worker({
      kind: 'cn-planning',
      bossScope: true,
      resultMode: 'edit-fast',
      options: { planning, teamSlots: [{ characterId: 101010 }], actions: dodgeOnly, observationMs: 30000, baseline },
    });
    expect(dodgeFast.ok, dodgeFast.error).toBe(true);
    expect(
      resolveCnPlanningAppendSuggestion({
        actions: dodgeOnly,
        report: dodgeFast.report,
        current: true,
        actorId: 'actor-101010',
        skillId: 10101012,
        actionKind: 'star-skill',
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        baseline,
        observationMs: 30000,
        staticHandoffCatalog: true,
      }),
    ).toMatchObject({ startMs: 100, source: 'safe' });
    expect(
      resolveCnPlanningAppendSuggestion({
        actions: dodgeOnly,
        report: dodgeFast.report,
        current: true,
        actorId: 'actor-101010',
        skillId: 10101014,
        actionKind: 'dodge',
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        baseline,
        observationMs: 30000,
        staticHandoffCatalog: true,
      }),
    ).toMatchObject({ startMs: 500, source: 'safe' });
  }, 90000);
});
