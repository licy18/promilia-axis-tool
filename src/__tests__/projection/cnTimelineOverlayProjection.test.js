import { describe, expect, it } from 'vitest';
import { projectCnTimelineOverlays, projectCnResourceCurves } from '../../simulation/projection/cnTimelineOverlayProjection';

describe('cnTimelineOverlayProjection overlays and resourceCurves', () => {
  it('projects committed pet SP values in frame order, with independent caps and original formation slots', () => {
    const pet = 'pet:actor-101010:500537';
    const partner = 'pet:actor-109002:500933';
    const petCommands = {
      instances: [
        { instanceId: pet, petId: 500537, name: '柯瑞夏', ownerActorId: 'actor-101010', initialSp: 50, maxSp: 100,
          capturedModuleSkills: [{ moduleType: 5, skillId: 532079 }] },
        { instanceId: partner, petId: 500933, name: '浮云', ownerActorId: 'actor-109002', initialSp: 20, maxSp: 80 },
      ],
      hitRecovery: [
        { nativePetInstanceId: pet, timeMs: 500, sourceSequencePath: [1], before: 50, after: 70, generated: 20, applied: 20 },
        { nativePetInstanceId: partner, timeMs: 500, sourceSequencePath: [2], before: 20, after: 24, shared: true, applied: 4 },
      ],
      directRecovery: [
        { nativePetInstanceId: pet, nativePetCastId: 'gene-cast', receiverKind: 'pet', timeMs: 1000,
          sourceSequencePath: [7], before: 70, after: 100, generated: 80, applied: 30 },
        { receiverKind: 'hero', nativePetInstanceId: pet, timeMs: 1200, before: 0, after: 100, applied: 100 },
      ],
      receipts: [
        { kind: 'native-pet-passive-start', nativePetInstanceId: pet, nativePetCastId: 'gene-cast', skillId: 532079 },
        { kind: 'native-pet-command-receipt', nativePetInstanceId: pet, timeMs: 900, admitted: false },
        { kind: 'native-pet-skill-start', nativePetInstanceId: pet, timeMs: 1000, slot: 206,
          sourceSequencePath: [8], spCost: 100, energyBefore: 100, energyAfter: 0 },
      ],
    };
    const report = { petCommands, playerSwitchState: { roster: [{ actorId: 'actor-109002', slot: 1 }] } };
    const [lead, sharing] = projectCnResourceCurves(report, {
      teamSlots: [{ characterId: 101010 }, { characterId: null }, { characterId: 109002 }],
    }).petSp.series;
    expect(lead.points).toEqual([{ timeMs: 0, value: 50 }, { timeMs: 500, value: 70 }, { timeMs: 1000, value: 0 }]);
    expect(lead.events).toEqual([
      { timeMs: 500, delta: 20, label: '命中回能', valueBefore: 50, valueAfter: 70 },
      { timeMs: 1000, delta: 30, label: '因子回能', valueBefore: 70, valueAfter: 100 },
      { timeMs: 1000, delta: -100, label: 'Q 奇波特技耗能', valueBefore: 100, valueAfter: 0 },
    ]);
    expect(sharing).toMatchObject({ petInstanceId: partner, slotIndex: 2, initialSp: 20, maxSp: 80,
      points: [{ timeMs: 0, value: 20 }, { timeMs: 500, value: 24 }],
      events: [{ label: '分享回能', delta: 4 }],
    });
    expect(projectCnResourceCurves({ ...report, petCommands: undefined, nativePets: petCommands }).petSp.series[1].slotIndex).toBe(1);
    expect(projectCnResourceCurves({}).petSp).toEqual({ series: [] });
  });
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

    // Empty authoritative review windows (e.g. Chiyo solo R with coolDown=0) must NOT fall through
    // to idle post-action cooldownReadiness snapshots, and standalone fallback must ignore idle rows.
    const idleReadinessReport = {
      observationEndMs: 20000,
      cooldownReadiness: [
        { actorId: 'actor-104001', skillId: 10400112, slot: 3, fromMs: 6240, cooldownMs: 10000, nextReadyAtMs: 6240, count: 0, maximum: 0, ready: true, remainingMs: 0 },
        { actorId: 'actor-104001', skillId: 10400113, slot: 4, fromMs: 6240, cooldownMs: 0, nextReadyAtMs: 6240, count: 0, maximum: 0, ready: true, remainingMs: 0 },
      ],
      effects: { cooldownModifications: [] },
    };
    expect(projectCnTimelineOverlays(idleReadinessReport, { timelineCooldownReview: { windows: [] } }).cooldownBars).toEqual([]);
    expect(projectCnTimelineOverlays(idleReadinessReport).cooldownBars).toEqual([]);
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
          // Displacement / fixed-position reference placeholder without combat modifiers -> filtered out of enemyDebuffs
          { eventId: 'disp-1a', timeMs: 1000, operation: 'apply', instanceId: 'disp-1', effectId: 'cn-enemy-move:1', effectName: '目标位移（固定位置参考）', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 1 },
          { eventId: 'disp-1b', timeMs: 2500, operation: 'expiry', instanceId: 'disp-1', effectId: 'cn-enemy-move:1', effectName: '目标位移（固定位置参考）', targetKind: 'enemy', targetId: 'enemy-1', stackAfter: 0 },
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

  it('enriches buffBars and enemyDebuffs with structured sourceKind, sourceKindLabel, sourceSkillId, sourceItemName, isDebuff, and functional effect fallback', () => {
    const report = {
      observationEndMs: 10000,
      targetEnemyPreset: { name: '熔岩犰', abyss: { roomId: 34900, name: '恒溯圜影·九' } },
      actions: [
        { id: 'act-skill', actorId: 'actor-112002', skillId: 11200212, startMs: 400, durationMs: 800 },
        { id: 'act-pet', actorId: 'actor-101010', skillId: 50053710, startMs: 1200, durationMs: 600 },
      ],
      nativePets: {
        instances: [{ instanceId: 'pet:actor-101010:500537', ownerActorId: 'actor-101010', petId: 500537, name: '柯瑞夏' }],
      },
      effects: {
        buffLifecycles: [
          {
            eventId: 'ev-skill', timeMs: 500, operation: 'apply', instanceId: 'i-skill', effectId: 'cn-native:112002:buff',
            effectName: '星潮护佑', targetKind: 'actor', targetId: 'actor-112002', sourceActorId: 'actor-112002', actionId: 'act-skill', stackAfter: 1,
          },
          {
            eventId: 'ev-kibo-passive', timeMs: 0, operation: 'apply', instanceId: 'i-kp', effectId: 'cn-pet-passive:500537',
            effectName: '柯瑞夏被动暴击', targetKind: 'actor', targetId: 'actor-101010', sourceActorId: 'actor-101010', stackAfter: 1,
            sourceIdentity: { nativePetInstanceId: 'pet:actor-101010:500537', skillId: 5101218 },
          },
          {
            eventId: 'ev-kibo-skill', timeMs: 1200, operation: 'apply', instanceId: 'i-ks', effectId: 'cn-pet-cmd:500537',
            effectName: '奇波战吼', targetKind: 'actor', targetId: 'actor-101010', sourceActorId: 'actor-101010', actionId: 'act-pet', stackAfter: 1,
            sourceIdentity: { nativePetInstanceId: 'pet:actor-101010:500537', nativePetCastId: 'cast-1', skillId: 50053710 },
          },
          {
            eventId: 'ev-soul', timeMs: 1000, operation: 'apply', instanceId: 'i-soul', effectId: 'soulessence:10122:element:9001',
            effectName: '青羽灵枢·迅风', targetKind: 'actor', targetId: 'actor-101010', sourceActorId: 'actor-101010', stackAfter: 1,
            sourceSoulEssenceId: 10122,
          },
          {
            eventId: 'ev-set', timeMs: 0, operation: 'apply', instanceId: 'i-set', effectId: 'cn-equipment:set7',
            effectName: '四件套 流光之音', targetKind: 'actor', targetId: 'actor-112002', sourceActorId: 'actor-112002', stackAfter: 1,
          },
          {
            eventId: 'ev-grade', timeMs: 0, operation: 'apply', instanceId: 'i-grade', effectId: 'cn-equipment:grade1',
            effectName: '品阶词条 2011 Lv.3', targetKind: 'actor', targetId: 'actor-112002', sourceActorId: 'actor-112002', stackAfter: 1,
          },
          {
            eventId: 'ev-abyss', timeMs: 0, operation: 'apply', instanceId: 'i-abyss', effectId: 'abyss:34900',
            effectName: '星渊共鸣', targetKind: 'actor', targetId: 'actor-101010', stackAfter: 1,
            sourceIdentity: { roomId: 34900 },
          },
          {
            eventId: 'ev-debuff', timeMs: 600, operation: 'apply', instanceId: 'i-debuff', effectId: 'cn-debuff:ice-vuln',
            effectName: '寒霜易伤', targetKind: 'enemy', targetId: 'enemy-1', sourceActorId: 'actor-112002', actionId: 'act-skill', stackAfter: 1,
          },
        ],
        loadoutLifecycle: [
          {
            eventId: 'ev-set', effectId: 'cn-equipment:set7', targetId: 'actor-112002', timeMs: 0,
            sourceIdentity: { setId: 7, skillId: 77001, nativeLoadoutPolicy: 'source-fixed-battle-owner-property-reference' },
          },
          {
            eventId: 'ev-grade', effectId: 'cn-equipment:grade1', targetId: 'actor-112002', timeMs: 0,
            sourceIdentity: { skillEntryId: 2011, skillId: 78001, nativeLoadoutPolicy: 'source-fixed-battle-owner-property-reference' },
          },
        ],
        commonMarks: [
          { id: 'm1', kind: 'gain', elementId: 750, timeMs: 400, before: 0, after: 1, actorId: 'actor-112002', actionId: 'act-skill', admitted: true },
        ],
      },
    };

    const overlays = projectCnTimelineOverlays(report);

    expect(overlays.buffBars.find(b => b.instanceId === 'i-skill')).toMatchObject({
      sourceKind: 'skill',
      sourceKindLabel: '角色技能',
      sourceSkillId: 11200212,
      sourceItemName: '星潮护佑',
      isDebuff: false,
      hasDirectAttributeModifiers: false,
    });
    expect(overlays.buffBars.find(b => b.instanceId === 'i-skill').effectSummary).toContain('无直接属性修正');

    expect(overlays.buffBars.find(b => b.instanceId === 'i-kp')).toMatchObject({
      sourceKind: 'kibo-passive',
      sourceKindLabel: '奇波被动',
      sourceSkillId: 5101218,
      isDebuff: false,
    });
    expect(overlays.buffBars.find(b => b.instanceId === 'i-ks')).toMatchObject({
      sourceKind: 'kibo-skill',
      sourceKindLabel: '奇波技能',
      sourceSkillId: 50053710,
      actionId: 'act-pet',
    });
    expect(overlays.buffBars.find(b => b.instanceId === 'i-soul')).toMatchObject({
      sourceKind: 'soulessence',
      sourceKindLabel: '灵子效果',
      sourceItemName: '青羽灵枢·迅风',
      category: 'loadout',
    });
    expect(overlays.buffBars.find(b => b.instanceId === 'i-set')).toMatchObject({
      sourceKind: 'equipment-set',
      sourceKindLabel: '装备套装',
      sourceSkillId: 77001,
    });
    expect(overlays.buffBars.find(b => b.instanceId === 'i-grade')).toMatchObject({
      sourceKind: 'equipment-grade',
      sourceKindLabel: '装备词条',
      sourceSkillId: 78001,
    });
    expect(overlays.buffBars.find(b => b.instanceId === 'i-abyss')).toMatchObject({
      sourceKind: 'abyss',
      sourceKindLabel: '深渊环境',
      sourceItemName: '恒溯圜影·九',
    });

    expect(overlays.enemyDebuffs[0]).toMatchObject({
      sourceKind: 'skill',
      sourceKindLabel: '角色技能',
      sourceSkillId: 11200212,
      actionId: 'act-skill',
      isDebuff: true,
    });
    expect(overlays.markTracks[0].segments[0].actionId).toBe('act-skill');
  });

  it('PrototypeParity-H [P1-1]: cleans mechanical affixes with rawLabel preserved and flags isInternalControl for pure control or attr-113-only states', () => {
    const report = {
      observationEndMs: 10000,
      effects: {
        buffLifecycles: [
          {
            eventId: 'ev-clean',
            timeMs: 100,
            operation: 'apply',
            instanceId: 'clean-1',
            effectId: 'cn-buff:golden',
            effectName: '专属特性-黄金丰穗-主控角色BUFF',
            targetKind: 'actor',
            targetId: 'actor-101010',
            stackAfter: 1,
          },
          {
            eventId: 'ev-invul',
            timeMs: 200,
            operation: 'apply',
            instanceId: 'invul-1',
            effectId: 'cn-buff:invul',
            effectName: '技能—无敌状态（免疫伤害）',
            targetKind: 'actor',
            targetId: 'actor-101010',
            stackAfter: 1,
          },
          {
            eventId: 'ev-int',
            timeMs: 300,
            operation: 'apply',
            instanceId: 'int-1',
            effectId: 'cn-buff:interrupt-only',
            effectName: '霸体强化',
            targetKind: 'actor',
            targetId: 'actor-101010',
            stackAfter: 1,
            modifiers: [{ attributeId: 113, bucket: 'dynamicFlat', valueRaw: 998 }],
          },
          {
            eventId: 'ev-mixed',
            timeMs: 400,
            operation: 'apply',
            instanceId: 'mix-1',
            effectId: 'cn-buff:mixed-atk',
            effectName: '强攻霸体',
            targetKind: 'actor',
            targetId: 'actor-101010',
            stackAfter: 1,
            modifiers: [
              { attributeId: 113, bucket: 'dynamicFlat', valueRaw: 98 },
              { attributeId: 1, bucket: 'dynamicPercent', valueRaw: 1200 },
            ],
          },
        ],
      },
    };

    const overlays = projectCnTimelineOverlays(report);
    const cleanBar = overlays.buffBars.find(b => b.instanceId === 'clean-1');
    const invulBar = overlays.buffBars.find(b => b.instanceId === 'invul-1');
    const intOnlyBar = overlays.buffBars.find(b => b.instanceId === 'int-1');
    const mixedBar = overlays.buffBars.find(b => b.instanceId === 'mix-1');

    expect(cleanBar).toMatchObject({
      label: '黄金丰穗',
      rawLabel: '专属特性-黄金丰穗-主控角色BUFF',
      isInternalControl: false,
    });
    expect(invulBar.isInternalControl).toBe(true);
    expect(intOnlyBar.isInternalControl).toBe(true);
    expect(intOnlyBar.effectSummary).toContain('基础打断优先级');
    expect(mixedBar.isInternalControl).toBe(false);
  });

  it('flags hero native counters without modifiers and retains the stance and attribute buffs',()=>{
    const actorId='actor-101010';
    const wind={effectId:'cn-native-counter:source/ast_101010219.asset|0',instanceId:'wind-refund',
      effectName:'6弦 消耗2风 返还1',targetKind:'actor',targetId:actorId,stackAfter:1};
    const light={...wind,effectId:'cn-native-counter:Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010221.asset|0',
      instanceId:'light-refund',effectName:'4弦 放大招回光印记',elementId:101010221};
    const sustained={...wind,instanceId:'sustained',effectName:'6弦 持续属性',
      modifiers:[{attributeId:1,bucket:'dynamicPercent',valueRaw:1200}]};
    const mastery={...wind,effectId:'cn-buff-property:stance:property:0',instanceId:'bond-mastery',
      effectName:'结缘超限强度',modifiers:[{attributeId:229,bucket:'dynamicPercent',valueRaw:2500}]};
    const events=[{...wind,operation:'apply',timeMs:0},{...wind,operation:'expiry',timeMs:160},
      {...light,operation:'apply',timeMs:200},{...light,operation:'expiry',timeMs:360},
      {...sustained,operation:'apply',timeMs:0},{...sustained,operation:'expiry',timeMs:3000},
      {...mastery,operation:'apply',timeMs:400},{...mastery,operation:'expiry',timeMs:3400}];
    const overlay=projectCnTimelineOverlays({observationEndMs:5000,effects:{buffLifecycles:events},
      stanceWindows:[{actorId,elementId:101010129,applicationId:'stance',label:'与君结缘',startMs:400,endMs:3400}]});
    expect(overlay.buffBars).toEqual(expect.arrayContaining([
      expect.objectContaining({instanceId:'wind-refund',isInternalControl:true,durationMs:160}),
      expect.objectContaining({instanceId:'light-refund',rawLabel:'4弦 放大招回光印记',isInternalControl:true}),
      expect.objectContaining({instanceId:'sustained',isInternalControl:false,hasDirectAttributeModifiers:true}),
      expect.objectContaining({instanceId:'bond-mastery',label:'结缘超限强度',isInternalControl:false,
        hasDirectAttributeModifiers:true,effectSummary:'超限强度 +25%'}),
      expect.objectContaining({label:'与君结缘',isStance:true,isInternalControl:false}),
    ]));
    expect(events).toHaveLength(8);
  });

  it('flags enemy overdrive containers by their source and retains actual enemy debuffs',()=>{
    const wind={type:'EFFECT_APPLIED',targetId:'enemy',timeMs:0,elementId:799,effectName:'风属性overdrive'};
    const fire={...wind,elementId:199,effectName:'火属性overdrive'};
    const windPack={...wind,elementId:undefined,effectId:'cn-mark-container:a0:wind:consume-pack:0:inject:0'};
    const lightPack={...wind,elementId:undefined,effectName:'光属性overdrive',
      effectId:'cn-mark-container:a0:light:consume-pack:0:inject:0'};
    const debuff={effectId:'cn-mark-container:a0:consume-pack:0:inject:1',instanceId:'shred',targetKind:'enemy',
      targetId:'enemy',effectName:'防御降低',stackAfter:1,
      modifiers:[{attributeId:3,bucket:'dynamicPercent',valueRaw:-1800}]};
    const report={observationEndMs:5000,effects:{
      commonMarkContainers:[wind,fire,windPack,lightPack].flatMap(container=>[
        container,{...container,type:'EFFECT_REMOVED',timeMs:100},
      ]),
      buffLifecycles:[{...debuff,timeMs:20,operation:'apply'},{...debuff,timeMs:3220,operation:'expiry'}],
    }};
    const {enemyDebuffs}=projectCnTimelineOverlays(report);
    expect(enemyDebuffs).toEqual(expect.arrayContaining([
      expect.objectContaining({elementId:799,isInternalControl:true,durationMs:100}),
      expect.objectContaining({elementId:199,isInternalControl:true,durationMs:100}),
      expect.objectContaining({effectId:windPack.effectId,isInternalControl:true,durationMs:100}),
      expect.objectContaining({effectId:lightPack.effectId,isInternalControl:true,durationMs:100}),
      expect.objectContaining({instanceId:'shred',isInternalControl:false,hasDirectAttributeModifiers:true}),
    ]));
    expect(report.effects.commonMarkContainers).toHaveLength(8);
  });
});
