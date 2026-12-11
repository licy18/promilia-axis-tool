import { describe, expect, it } from 'vitest';
import { projectCnTimelineOverlays, projectCnResourceCurves } from '../../simulation/projection/cnTimelineOverlayProjection';

describe('cnTimelineOverlayProjection overlays and resourceCurves', () => {
  it('assembles buffBars with greedy subRow packing, refreshes, endReasons, category/providerKey and separates enemyDebuffs', () => {
    const report = {
      observationEndMs: 10000,
      targetEnemyPreset: { abyss: { roomId: 34870 } },
      nativePets: { instances: [{ instanceId: 'pet:actor-101010:500933', ownerActorId: 'actor-101010', petId: 500933 }] },
      effects: {
        buffLifecycles: [
          // Self buff [1000, 5000] with refresh at 3000 and expiry at 5000
          { eventId: 'e1', timeMs: 1000, operation: 'apply', instanceId: 'self-1', instanceKey: 'k-self-1', effectId: 'cn-native-counter:self', effectName: '自我增伤', targetKind: 'actor', targetId: 'actor-101010', sourceActorId: 'actor-101010', actionId: 'a1', stackBefore: 0, stackAfter: 1 },
          { eventId: 'e2', timeMs: 3000, operation: 'stack', instanceId: 'self-1', instanceKey: 'k-self-1', effectId: 'cn-native-counter:self', effectName: '自我增伤', targetKind: 'actor', targetId: 'actor-101010', sourceActorId: 'actor-101010', actionId: 'a2', stackBefore: 1, stackAfter: 2 },
          { eventId: 'e3', timeMs: 5000, operation: 'expiry', instanceId: 'self-1', instanceKey: 'k-self-1', effectId: 'cn-native-counter:self', effectName: '自我增伤', targetKind: 'actor', targetId: 'actor-101010', sourceActorId: 'actor-101010', actionId: 'a1', stackBefore: 2, stackAfter: 0 },
          // Overlapping kibo buff on actor-101010 [2000, 6000] removed early -> must get subRow 1!
          { eventId: 'e4', timeMs: 2000, operation: 'apply', instanceId: 'kibo-1', instanceKey: 'k-kibo-1', effectId: 'cn-pet-passive:500933', effectName: '浮云光环', targetKind: 'actor', targetId: 'actor-101010', sourceActorId: 'actor-101010', stackBefore: 0, stackAfter: 1, sourceIdentity: { nativePetInstanceId: 'pet:actor-101010:500933' } },
          { eventId: 'e5', timeMs: 6000, operation: 'remove', instanceId: 'kibo-1', instanceKey: 'k-kibo-1', effectId: 'cn-pet-passive:500933', effectName: '浮云光环', targetKind: 'actor', targetId: 'actor-101010', sourceActorId: 'actor-101010', stackBefore: 1, stackAfter: 0, sourceIdentity: { nativePetInstanceId: 'pet:actor-101010:500933' } },
          // Non-overlapping abyss env [5500, 10000] -> reuses subRow 0!
          { eventId: 'e6', timeMs: 5500, operation: 'apply', instanceId: 'env-1', instanceKey: 'k-env-1', effectId: 'abyss:17001301', effectName: '深渊增伤', targetKind: 'actor', targetId: 'actor-101010', stackBefore: 0, stackAfter: 1, sourceIdentity: { roomId: 34870 } },
          // Enemy debuff [1500, 7500] -> goes to enemyDebuffs
          { eventId: 'e7', timeMs: 1500, operation: 'apply', instanceId: 'deb-1', instanceKey: 'k-deb-1', effectId: 'cn-native-counter:shred', effectName: '碎甲', targetKind: 'enemy', targetId: 'enemy-1', sourceActorId: 'actor-109002', stackBefore: 0, stackAfter: 1 },
          { eventId: 'e8', timeMs: 7500, operation: 'expiry', instanceId: 'deb-1', instanceKey: 'k-deb-1', effectId: 'cn-native-counter:shred', effectName: '碎甲', targetKind: 'enemy', targetId: 'enemy-1', sourceActorId: 'actor-109002', stackBefore: 1, stackAfter: 0 },
          // Independent enemy mark-consume container is excluded from buffBars and projected to enemyDebuffs (never as shared mark inventory)
          { eventId: 'e9', timeMs: 1000, operation: 'apply', instanceId: 'mc-1', instanceKey: 'k-mc-1', effectId: 'cn-mark-container:999', effectName: '光消费容器', targetKind: 'enemy', targetId: 'enemy-1', stackBefore: 0, stackAfter: 1 },
          { eventId: 'e10', timeMs: 1100, operation: 'remove', instanceId: 'mc-1', instanceKey: 'k-mc-1', effectId: 'cn-mark-container:999', effectName: '光消费容器', targetKind: 'enemy', targetId: 'enemy-1', stackBefore: 1, stackAfter: 0 },
        ],
        loadoutLifecycle: [],
        cooldownModifications: [],
        commonMarkContainers: [],
        commonMarks: [],
        wind: [],
        light: [],
      },
      cooldownReadiness: [],
    };

    const overlays = projectCnTimelineOverlays(report, {
      effectTimeline: {
        events: [
          { eventId: 'e7', targetId: 'enemy-1', effectId: 'cn-native-counter:shred', timeMs: 1500, modifiers: [{ attributeId: 3, bucket: 'dynamicPercent', valueRaw: -1800 }] },
        ],
      },
    });

    expect(overlays.buffBars).toHaveLength(3);
    const selfBar = overlays.buffBars.find(b => b.instanceId === 'self-1');
    const kiboBar = overlays.buffBars.find(b => b.instanceId === 'kibo-1');
    const envBar = overlays.buffBars.find(b => b.instanceId === 'env-1');

    expect(selfBar).toMatchObject({
      targetKind: 'hero',
      category: 'self',
      providerKey: 'hero:101010',
      startMs: 1000,
      endMs: 5000,
      stacks: 2,
      refreshTimesMs: [3000],
      endReason: 'expiry',
      subRow: 0,
    });
    expect(kiboBar).toMatchObject({
      targetKind: 'hero',
      category: 'kibo',
      providerKey: 'kibo:500933',
      startMs: 2000,
      endMs: 6000,
      endReason: 'remove',
      subRow: 1,
    });
    expect(envBar).toMatchObject({
      targetKind: 'hero',
      category: 'env',
      providerKey: 'abyss:34870',
      startMs: 5500,
      endMs: 10000,
      endReason: 'end',
      subRow: 0,
    });

    expect(overlays.enemyDebuffs).toHaveLength(2);
    const shredDebuff = overlays.enemyDebuffs.find(d => d.instanceId === 'deb-1');
    expect(shredDebuff).toMatchObject({
      targetKind: 'enemy',
      category: 'debuff',
      providerKey: 'hero:109002',
      label: '碎甲',
      startMs: 1500,
      endMs: 7500,
      endReason: 'expiry',
    });
    expect(shredDebuff.effectSummary).toContain('18');
    const containerDebuff = overlays.enemyDebuffs.find(d => d.instanceId === 'mc-1');
    expect(containerDebuff).toMatchObject({
      targetKind: 'enemy',
      category: 'debuff',
      startMs: 1000,
      endMs: 1100,
      endReason: 'remove',
    });
  });

  it('assembles cooldownBars with CD reduction modifications and conflict detection', () => {
    const report = {
      observationEndMs: 20000,
      actions: [
        { id: 'e-1', actorId: 'actor-101010', skillId: 10101012, startMs: 1000 },
        { id: 'e-2', actorId: 'actor-101010', skillId: 10101012, startMs: 8000 },
      ],
      cooldownReadiness: [],
      effects: {
        buffLifecycles: [],
        loadoutLifecycle: [],
        cooldownModifications: [
          { actorId: 'actor-101010', skillId: 10101012, slot: 3, timeMs: 4000, value: -2, reason: '被动减CD' },
        ],
        commonMarkContainers: [],
        commonMarks: [],
        wind: [],
        light: [],
      },
    };
    const timelineCooldownReview = {
      windows: [
        {
          actorId: 'actor-101010',
          ownerId: 'actor-101010',
          ownerKind: 'hero',
          actionId: 'e-1',
          skillId: 10101012,
          slot: 3,
          startMs: 1000,
          endMs: 11000,
          closed: true,
          baseDurationMs: 12000,
          transitions: [
            { kind: 'cast', timeMs: 1000, actionId: 'e-1', before: { count: 1, maximum: 1, remainingMs: 0 }, after: { count: 0, maximum: 1, remainingMs: 12000 } },
            { kind: 'modify', timeMs: 4000, before: { count: 0, maximum: 1, remainingMs: 9000 }, after: { count: 0, maximum: 1, remainingMs: 7000 }, sourceKey: 'passive-cd' },
          ],
        },
      ],
    };

    const overlays = projectCnTimelineOverlays(report, { timelineCooldownReview });
    expect(overlays.cooldownBars).toHaveLength(1);
    expect(overlays.cooldownBars[0]).toMatchObject({
      actorId: 'actor-101010',
      petId: null,
      actionId: 'e-1',
      skillId: 10101012,
      skillSlot: 3,
      startMs: 1000,
      baseEndMs: 13000,
      readyMs: 11000,
      chargesBefore: 1,
      chargesAfter: 0,
      modifications: [{ timeMs: 4000, deltaMs: -2000, reason: '被动减CD' }],
      conflict: { detected: true, remainingMs: 3000 },
    });

    // Also verify standalone cooldownReadiness fallback
    const fallbackOverlays = projectCnTimelineOverlays({
      observationEndMs: 15000,
      cooldownReadiness: [{
        actorId: 'actor-101010',
        actionId: 'e-1',
        skillId: 10101012,
        slot: 3,
        fromMs: 1000,
        cooldownMs: 10000,
        nextReadyAtMs: 9000,
        count: 0,
        maximum: 1,
        ready: false,
        remainingMs: 2500,
      }],
      effects: {
        cooldownModifications: [{ actorId: 'actor-101010', skillId: 10101012, slot: 3, timeMs: 3000, deltaMs: -2000, reason: '定弦减CD' }],
      },
    });
    expect(fallbackOverlays.cooldownBars).toHaveLength(1);
    expect(fallbackOverlays.cooldownBars[0]).toMatchObject({
      startMs: 1000,
      baseEndMs: 11000,
      readyMs: 9000,
      modifications: [{ timeMs: 3000, deltaMs: -2000, reason: '定弦减CD' }],
      conflict: { detected: true, remainingMs: 2500 },
    });
  });

  it('keeps real shared mark inventory when commonMarkContainers coexist, never cross-derives appliers, and distinguishes consume/expiry/remove/change', () => {
    // Repro: light cfg 950 gains 0->1->2 at 100/200ms while independent enemy consume container cfg 999
    // applies/removes at 1000/1200ms, plus wind journal with gain -> consume -> gain -> decay -> remove.
    const report = {
      observationEndMs: 15000,
      effects: {
        commonMarkContainers: [
          { eventId: 'c1', timeMs: 1000, type: 'EFFECT_APPLIED', elementId: 999, targetId: 'enemy-1', actorId: 'actor-109002', actionId: 'a-consume', stackAfter: 1 },
          { eventId: 'c2', timeMs: 1200, type: 'EFFECT_REMOVED', elementId: 999, targetId: 'enemy-1', actorId: 'actor-109002', actionId: 'a-consume', stackAfter: 0 },
        ],
        light: [
          // No actorId on light journal rows -> must NOT borrow actor-109002 from container 999 or another element!
          { id: 'l1', kind: 'gain', elementId: 950, timeMs: 100, before: 0, after: 1, admitted: true },
          { id: 'l2', kind: 'gain', elementId: 950, timeMs: 200, before: 1, after: 2, admitted: true },
          // Rejected gain must be ignored
          { id: 'l-rej', kind: 'gain', elementId: 950, timeMs: 250, before: 2, after: 2, admitted: false },
          // No-op decay tick (before === after) must not split segment
          { id: 'l-noop', kind: 'decay-update', elementId: 950, timeMs: 1000, before: 2, after: 2 },
        ],
        wind: [
          { id: 'w1', kind: 'gain', element: 'wind', timeMs: 1000, before: 0, after: 1, actorId: 'actor-101010', actionId: 'a1', admitted: true },
          { id: 'w2', kind: 'gain', element: 'wind', timeMs: 2500, before: 1, after: 3, actorId: 'actor-101010', actionId: 'a2', admitted: true },
          { id: 'w3', kind: 'consume', element: 'wind', timeMs: 4000, before: 3, after: 0, consumed: 3, actorId: 'actor-109002', actionId: 'a3' },
          { id: 'w4', kind: 'gain', element: 'wind', timeMs: 8000, before: 0, after: 2, actorId: 'actor-101010', actionId: 'a4', admitted: true },
          { id: 'w5', kind: 'decay-update', element: 'wind', timeMs: 10000, before: 2, after: 1 },
          { id: 'w6', kind: 'remove', element: 'wind', timeMs: 12000, before: 1, after: 0 },
        ],
        commonMarks: [],
      },
    };
    const overlays = projectCnTimelineOverlays(report);

    // 1. Light shared inventory (cfg 950) is preserved and NEVER replaced by container cfg 999
    expect(overlays.markTracks.some(t => t.elementId === 999)).toBe(false);
    const lightTrack = overlays.markTracks.find(t => t.elementId === 950);
    expect(lightTrack).toBeTruthy();
    expect(lightTrack.element).toBe('light');
    expect(lightTrack.segments).toHaveLength(2);
    expect(lightTrack.segments[0]).toMatchObject({
      startMs: 100, endMs: 200, stacks: 1, applierActorId: null, providerKey: null, endKind: 'change', consumedStacks: 0,
    });
    expect(lightTrack.segments[1]).toMatchObject({
      startMs: 200, endMs: 15000, stacks: 2, applierActorId: null, providerKey: null, endKind: 'end', consumedStacks: 0,
    });

    // 2. Independent enemy consume container cfg 999 is retained in enemyDebuffs with endReason='remove' (NEVER 'consume')
    const containerBar = overlays.enemyDebuffs.find(d => d.elementId === 999);
    expect(containerBar).toBeTruthy();
    expect(containerBar).toMatchObject({
      startMs: 1000, endMs: 1200, endReason: 'remove', providerKey: 'hero:109002',
    });

    // 3. Wind shared inventory distinguishes change -> consume -> expiry (decay) -> remove (clear)
    const windTrack = overlays.markTracks.find(t => t.elementId === 750);
    expect(windTrack).toBeTruthy();
    expect(windTrack.element).toBe('wind');
    expect(windTrack.maxStacks).toBe(3);
    expect(windTrack.segments).toHaveLength(4);
    expect(windTrack.segments[0]).toMatchObject({
      startMs: 1000, endMs: 2500, stacks: 1, applierActorId: 'actor-101010', providerKey: 'hero:101010', delta: 1, endKind: 'change', consumedStacks: 0,
    });
    expect(windTrack.segments[1]).toMatchObject({
      startMs: 2500, endMs: 4000, stacks: 3, applierActorId: 'actor-101010', providerKey: 'hero:101010', delta: 2, endKind: 'consume', consumedStacks: 3,
    });
    expect(windTrack.segments[2]).toMatchObject({
      startMs: 8000, endMs: 10000, stacks: 2, applierActorId: 'actor-101010', providerKey: 'hero:101010', delta: 2, endKind: 'expiry', consumedStacks: 0,
    });
    // Surviving 1 stack after partial decay retains original applier (actor-101010), and clear ends as 'remove' (NOT 'consume')
    expect(windTrack.segments[3]).toMatchObject({
      startMs: 10000, endMs: 12000, stacks: 1, applierActorId: 'actor-101010', providerKey: 'hero:101010', delta: -1, endKind: 'remove', consumedStacks: 0,
    });
  });

  it('orders same-frame toughness recovery BEFORE same-frame toughness hit while preserving standalone recovery frames', () => {
    const report = {
      observationEndMs: 20000,
      actions: [{ id: 'a1', actorId: 'actor-101010', skillId: 10101012, startMs: 0 }],
      snapshots: [
        // Same frame t=12000: runtime runs advanceToughness(12000) resetting 0->100, then hit reduces 100->80
        { hitKey: 't-break', timeMs: 4000, trackKey: 'enemyToughnessDamage', before: { enemyToughness: { currentValue: 100, maxValue: 100, initialValue: 100 } }, after: { enemyToughness: { currentValue: 0, maxValue: 100, initialValue: 100 } } },
        { hitKey: 't-same-frame', timeMs: 12000, trackKey: 'enemyToughnessDamage', before: { enemyToughness: { currentValue: 100, maxValue: 100, initialValue: 100 } }, after: { enemyToughness: { currentValue: 80, maxValue: 100, initialValue: 100 } } },
        { hitKey: 't-break-2', timeMs: 14000, trackKey: 'enemyToughnessDamage', before: { enemyToughness: { currentValue: 80, maxValue: 100, initialValue: 100 } }, after: { enemyToughness: { currentValue: 0, maxValue: 100, initialValue: 100 } } },
      ],
      deltas: [],
      effects: { ownSpRecovery: [] },
    };
    const curves = projectCnResourceCurves(report, {
      runtimeStateSnapshots: {
        baseline: { enemy: { toughness: { maxValue: 100, initialValue: 100 } }, selfEnergyByActor: [] },
        stateAdvances: [
          { timeMs: 12000, metric: 'enemyToughness', before: 0, after: 100 },
          // Standalone recovery at t=18000 with no hit at that frame
          { timeMs: 18000, metric: 'enemyToughness', before: 0, after: 100 },
        ],
      },
    });
    expect(curves.toughness.points).toEqual([
      { timeMs: 0, value: 100 },
      { timeMs: 4000, value: 0 },
      { timeMs: 12000, value: 80 },
      { timeMs: 14000, value: 0 },
      { timeMs: 18000, value: 100 },
    ]);
  });

  it('projects toughness curve with breakWindows/thresholds and per-actor SP series with events', () => {
    const report = {
      observationEndMs: 20000,
      actions: [
        { id: 'a1', actorId: 'actor-101010', skillId: 10101012, startMs: 0 },
        { id: 'a2', actorId: 'actor-109002', skillId: 10900213, startMs: 5000 },
      ],
      targetWeakBreak: {
        transitions: [
          { timeMs: 4000, from: 'none', to: 'breaking' },
          { timeMs: 12000, from: 'breaking', to: 'ending' },
        ],
        gaugeUpdates: [
          { timeMs: 12000, value: 5000, kind: 'breaking-recovery' },
        ],
      },
      deltas: [
        { hitKey: 'h1', actionId: 'a1', actorId: 'actor-101010', timeMs: 1000, trackKey: 'selfEnergyChange', delta: 18 },
        { hitKey: 'h2', actionId: 'a2', actorId: 'actor-109002', timeMs: 5000, trackKey: 'selfEnergyChange', delta: -100, sourceKind: 'cn-source-base-cost-policy' },
      ],
      snapshots: [
        { hitKey: 't1', timeMs: 2000, trackKey: 'enemyToughnessDamage', before: { enemyToughness: { currentValue: 5000, maxValue: 5000, initialValue: 5000 } }, after: { enemyToughness: { currentValue: 2000, maxValue: 5000, initialValue: 5000 } } },
        { hitKey: 't2', timeMs: 4000, trackKey: 'enemyToughnessDamage', before: { enemyToughness: { currentValue: 2000, maxValue: 5000, initialValue: 5000 } }, after: { enemyToughness: { currentValue: 0, maxValue: 5000, initialValue: 5000 } } },
        { hitKey: 'h1', actionId: 'a1', actorId: 'actor-101010', timeMs: 1000, trackKey: 'selfEnergyChange', before: { selfEnergy: { currentValue: 20, maxValue: 100, initialValue: 20 } }, after: { selfEnergy: { currentValue: 38, maxValue: 100, initialValue: 20 } } },
        { hitKey: 'h2', actionId: 'a2', actorId: 'actor-109002', timeMs: 5000, trackKey: 'selfEnergyChange', before: { selfEnergy: { currentValue: 100, maxValue: 100, initialValue: 100 } }, after: { selfEnergy: { currentValue: 0, maxValue: 100, initialValue: 100 } } },
      ],
      effects: { ownSpRecovery: [] },
    };

    const curves = projectCnResourceCurves(report);
    expect(curves.durationMs).toBe(20000);
    expect(curves.toughness.max).toBe(5000);
    expect(curves.toughness.thresholds).toEqual({ jointStrike: 0.7, critical: 0.25 });
    expect(curves.toughness.breakWindows).toEqual([{ startMs: 4000, endMs: 12000 }]);
    expect(curves.toughness.points).toEqual([
      { timeMs: 0, value: 5000 },
      { timeMs: 2000, value: 2000 },
      { timeMs: 4000, value: 0 },
      { timeMs: 12000, value: 5000 },
    ]);
    expect(curves.sp.max).toBe(100);
    expect(curves.sp.series).toHaveLength(2);
    const s1 = curves.sp.series.find(s => s.actorId === 'actor-101010');
    expect(s1.points).toEqual([{ timeMs: 0, value: 20 }, { timeMs: 1000, value: 38 }]);
    expect(s1.events).toEqual([{ timeMs: 1000, delta: 18, label: '命中回能', actionId: 'a1' }]);
    const s2 = curves.sp.series.find(s => s.actorId === 'actor-109002');
    expect(s2.events).toEqual([{ timeMs: 5000, delta: -100, label: '技能耗能', actionId: 'a2' }]);
  });

  it('filters presentation noise, strips 【通用】 prefix, drops internal enemy placeholders, and merges adjacent short enemy debuffs', () => {
    const report = {
      observationEndMs: 12000,
      effects: {
        buffLifecycles: [
          // Non-combat presentation noise (no combat modifiers) -> filtered out
          { eventId: 'n1', timeMs: 100, operation: 'apply', instanceId: 'noise-1', effectId: 'cn-prop:1', effectName: '【通用】手柄震动', targetKind: 'actor', targetId: 'actor-101010', stackAfter: 1 },
          { eventId: 'n2', timeMs: 500, operation: 'expiry', instanceId: 'noise-1', effectId: 'cn-prop:1', effectName: '【通用】手柄震动', targetKind: 'actor', targetId: 'actor-101010', stackAfter: 0 },
          { eventId: 'n3', timeMs: 200, operation: 'apply', instanceId: 'noise-2', effectId: 'cn-prop:2', effectName: '镜头拉近特效表现', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 1 },
          { eventId: 'n4', timeMs: 600, operation: 'remove', instanceId: 'noise-2', effectId: 'cn-prop:2', effectName: '镜头拉近特效表现', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 0 },
          // Real buff with 【通用】 prefix -> kept with cleaned label
          { eventId: 'b1', timeMs: 1000, operation: 'apply', instanceId: 'real-b', effectId: 'cn-prop:3', effectName: '【通用】攻击力提升', targetKind: 'actor', targetId: 'actor-101010', stackAfter: 1 },
          { eventId: 'b2', timeMs: 5000, operation: 'expiry', instanceId: 'real-b', effectId: 'cn-prop:3', effectName: '【通用】攻击力提升', targetKind: 'actor', targetId: 'actor-101010', stackAfter: 0 },
          // Pure internal enemy placeholder (no modifiers, generic numeric/placeholder label) -> filtered out
          { eventId: 'p1', timeMs: 1000, operation: 'apply', instanceId: 'ph-1', effectId: 'cn-target-element:999001', effectName: '999001', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 1 },
          { eventId: 'p2', timeMs: 1040, operation: 'remove', instanceId: 'ph-1', effectId: 'cn-target-element:999001', effectName: '999001', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 0 },
          // Three adjacent short enemy debuffs (same effectId, gaps <= 200ms) -> merged into one clean interval
          { eventId: 'd1a', timeMs: 1000, operation: 'apply', instanceId: 'shred-1', effectId: 'cn-debuff:shred', effectName: '【通用】碎甲', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 1 },
          { eventId: 'd1b', timeMs: 1400, operation: 'expiry', instanceId: 'shred-1', effectId: 'cn-debuff:shred', effectName: '【通用】碎甲', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 0 },
          { eventId: 'd2a', timeMs: 1500, operation: 'apply', instanceId: 'shred-2', effectId: 'cn-debuff:shred', effectName: '【通用】碎甲', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 2 },
          { eventId: 'd2b', timeMs: 2200, operation: 'expiry', instanceId: 'shred-2', effectId: 'cn-debuff:shred', effectName: '【通用】碎甲', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 0 },
          { eventId: 'd3a', timeMs: 2350, operation: 'apply', instanceId: 'shred-3', effectId: 'cn-debuff:shred', effectName: '【通用】碎甲', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 2 },
          { eventId: 'd3b', timeMs: 3600, operation: 'expiry', instanceId: 'shred-3', effectId: 'cn-debuff:shred', effectName: '【通用】碎甲', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 0 },
          // Separate debuff after > 200ms gap stays distinct
          { eventId: 'd4a', timeMs: 5000, operation: 'apply', instanceId: 'shred-4', effectId: 'cn-debuff:shred', effectName: '碎甲', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 1 },
          { eventId: 'd4b', timeMs: 7000, operation: 'expiry', instanceId: 'shred-4', effectId: 'cn-debuff:shred', effectName: '碎甲', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 0 },
        ],
        loadoutLifecycle: [],
        cooldownModifications: [],
        commonMarkContainers: [],
        commonMarks: [],
        wind: [],
        light: [],
      },
      cooldownReadiness: [],
    };

    const overlays = projectCnTimelineOverlays(report);
    expect(overlays.buffBars).toHaveLength(1);
    expect(overlays.buffBars[0].label).toBe('攻击力提升');

    expect(overlays.enemyDebuffs).toHaveLength(2);
    expect(overlays.enemyDebuffs[0]).toMatchObject({
      label: '碎甲',
      startMs: 1000,
      endMs: 3600,
      durationMs: 2600,
      stacks: 2,
      refreshTimesMs: [1500, 2350],
      endReason: 'expiry',
    });
    expect(overlays.enemyDebuffs[1]).toMatchObject({
      label: '碎甲',
      startMs: 5000,
      endMs: 7000,
      durationMs: 2000,
    });
  });
});
