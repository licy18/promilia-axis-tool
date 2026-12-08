import { describe, expect, it } from 'vitest';
import { projectEffectRuntimeIntervals } from '../../simulation/projection/projectEffectIntervals';
import { projectCnTimelineReview } from '../../simulation/projection/projectCnTimelineReview';

describe('effect interval projection', () => {
  it('draws actual stack changes through consumption and expiration in CN review', () => {
    const events = [
      ['EFFECT_APPLIED', 100, 0, 1],
      ['EFFECT_REFRESHED', 200, 1, 2],
      ['EFFECT_REFRESHED', 200, 2, 3],
      ['EFFECT_REFRESHED', 320, 3, 2],
      ['EFFECT_EXPIRED', 640, 2, 0],
    ].map(([type, timeMs, stackBefore, stackAfter], runtimeSequenceIndex) => {
      const state = stacks => stacks > 0 ? createState({ stacks, maxStacks: 3, expiresAtMs: 640 }) : null;
      return createEvent({ eventId: 'focus-' + runtimeSequenceIndex, type, timeMs, stackBefore, stackAfter,
        before: state(stackBefore), after: state(stackAfter), runtimeSequenceIndex,
        instanceKey: 'actor|actor-001|focus', effectId: 'focus', targetKind: 'actor', targetId: 'actor-001' });
    });
    const review = projectCnTimelineReview({
      compilation: { scenario: { time: { durationMs: 1000 }, enemy: { id: 'boss' }, actors: [], actions: [] } },
      simulation: { effectTimeline: { events }, threeValueRuntimeProjection: { runtimeStateSnapshots: {
        baseline: { enemy: {}, selfEnergyByActor: [] }, snapshots: [], runtimeDeltas: [],
      } } },
    }, {});
    expect(review.effectIntervals.map(row => [row.startMs, row.endMs, row.finalStacks])).toEqual([
      [100, 200, 1], [200, 320, 3], [320, 640, 2],
    ]);
    expect(review.details[review.effectIntervals[1].reviewId].lifecycle).toHaveLength(5);
  });

  it('splits one inherited effect instance into target intervals at the exact switch frame', () => {
    const oldState = createState({
      stacks: 1,
      expiresAtMs: 600,
      instanceKey: 'actor|actor-old|source-buff',
      targetKind: 'actor',
      targetId: 'actor-old',
      effectInstanceId: 'source-buff|action|100',
      inheritType: 'source',
      formulaSourceActorId: 'actor-source',
    });
    const newState = {
      ...oldState,
      instanceKey: 'actor|actor-new|source-buff',
      targetId: 'actor-new',
    };
    const projection = projectEffectRuntimeIntervals({
      effectTimeline: {
        events: [
          createEvent({
            eventId: 'source-buff-applied',
            type: 'EFFECT_APPLIED',
            timeMs: 100,
            instanceKey: oldState.instanceKey,
            effectId: 'source-buff',
            targetKind: 'actor',
            targetId: 'actor-old',
            after: oldState,
          }),
          createEvent({
            eventId: 'source-buff-transferred',
            type: 'EFFECT_TRANSFERRED',
            timeMs: 200,
            previousInstanceKey: oldState.instanceKey,
            instanceKey: newState.instanceKey,
            effectId: 'source-buff',
            targetKind: 'actor',
            targetId: 'actor-new',
            previousTargetId: 'actor-old',
            nextTargetId: 'actor-new',
            before: oldState,
            after: newState,
          }),
          createEvent({
            eventId: 'source-buff-expired',
            type: 'EFFECT_EXPIRED',
            timeMs: 600,
            instanceKey: newState.instanceKey,
            effectId: 'source-buff',
            targetKind: 'actor',
            targetId: 'actor-new',
            before: newState,
          }),
        ],
      },
      durationMs: 1000,
      frameRate: 60,
    });

    expect(projection.intervals).toEqual([
      expect.objectContaining({
        instanceKey: oldState.instanceKey,
        targetId: 'actor-old',
        startMs: 100,
        endMs: 200,
        terminationType: 'EFFECT_TRANSFERRED',
        lifecycleEventIds: [
          'source-buff-applied',
          'source-buff-transferred',
        ],
      }),
      expect.objectContaining({
        instanceKey: newState.instanceKey,
        targetId: 'actor-new',
        startMs: 200,
        endMs: 600,
        terminationType: 'EFFECT_EXPIRED',
        lifecycleEventIds: [
          'source-buff-transferred',
          'source-buff-expired',
        ],
      }),
    ]);
  });

  it('projects inherited effects from the new scenario origin', () => {
    const projection = projectEffectRuntimeIntervals({
      effectTimeline: {
        events: [
          createEvent({
            eventId: 'focus-inherited',
            type: 'EFFECT_INHERITED',
            timeMs: 0,
            instanceKey: 'actor|actor-001|focus',
            effectId: 'focus',
            effectName: '专注',
            targetKind: 'actor',
            targetId: 'actor-001',
            stackAfter: 2,
            after: createState({ stacks: 2, maxStacks: 3, expiresAtMs: 750 }),
          }),
          createEvent({
            eventId: 'focus-expired',
            type: 'EFFECT_EXPIRED',
            timeMs: 750,
            instanceKey: 'actor|actor-001|focus',
            effectId: 'focus',
            targetKind: 'actor',
            targetId: 'actor-001',
            stackBefore: 2,
            before: createState({ stacks: 2, maxStacks: 3, expiresAtMs: 750 }),
          }),
        ],
      },
      durationMs: 2000,
      frameRate: 60,
    });

    expect(projection.intervals).toEqual([
      expect.objectContaining({
        intervalId: 'actor|actor-001|focus|interval-1',
        startMs: 0,
        endMs: 750,
        startFrame: 0,
        endFrame: 45,
        lifecycleEventIds: ['focus-inherited', 'focus-expired'],
        terminationType: 'EFFECT_EXPIRED',
        initialStacks: 2,
      }),
    ]);
  });

  it('groups apply, refresh, stack, remove, and expiry events into target intervals', () => {
    const projection = projectEffectRuntimeIntervals({
      effectTimeline: {
        events: [
          createEvent({
            eventId: 'focus-applied',
            type: 'EFFECT_APPLIED',
            timeMs: 0,
            instanceKey: 'actor|actor-001|focus',
            effectId: 'focus',
            effectName: '专注',
            targetKind: 'actor',
            targetId: 'actor-001',
            targetName: '末音',
            actionId: 'action-apply',
            stackAfter: 1,
            after: createState({ stacks: 1, maxStacks: 3, expiresAtMs: 1000 }),
          }),
          createEvent({
            eventId: 'focus-refreshed',
            type: 'EFFECT_REFRESHED',
            timeMs: 500,
            instanceKey: 'actor|actor-001|focus',
            effectId: 'focus',
            effectName: '专注',
            targetKind: 'actor',
            targetId: 'actor-001',
            targetName: '末音',
            actionId: 'action-refresh',
            stackBefore: 1,
            stackAfter: 2,
            before: createState({ stacks: 1, maxStacks: 3, expiresAtMs: 1000 }),
            after: createState({ stacks: 2, maxStacks: 3, expiresAtMs: 2000 }),
          }),
          createEvent({
            eventId: 'mark-applied',
            type: 'EFFECT_APPLIED',
            timeMs: 1200,
            instanceKey: 'enemy|enemy-001|mark',
            effectId: 'mark',
            effectName: '标记',
            targetKind: 'enemy',
            targetId: 'enemy-001',
            targetName: '训练假人',
            actionId: 'action-mark',
            stackAfter: 1,
            appliedToCalculators: true,
            after: createState({
              stacks: 1,
              maxStacks: 1,
              expiresAtMs: null,
              appliedToCalculators: true,
            }),
          }),
          createEvent({
            eventId: 'focus-expired',
            type: 'EFFECT_EXPIRED',
            timeMs: 2000,
            instanceKey: 'actor|actor-001|focus',
            effectId: 'focus',
            effectName: '专注',
            targetKind: 'actor',
            targetId: 'actor-001',
            targetName: '末音',
            actionId: 'action-refresh',
            stackBefore: 2,
            before: createState({ stacks: 2, maxStacks: 3, expiresAtMs: 2000 }),
          }),
          createEvent({
            eventId: 'mark-removed',
            type: 'EFFECT_REMOVED',
            timeMs: 2500,
            instanceKey: 'enemy|enemy-001|mark',
            effectId: 'mark',
            effectName: '标记',
            targetKind: 'enemy',
            targetId: 'enemy-001',
            targetName: '训练假人',
            actionId: 'action-remove',
            stackBefore: 1,
            appliedToCalculators: true,
            before: createState({
              stacks: 1,
              maxStacks: 1,
              expiresAtMs: null,
              appliedToCalculators: true,
            }),
          }),
        ],
      },
      durationMs: 4000,
      frameRate: 60,
    });

    expect(projection).toMatchObject({
      contractName: 'AzPrEffectIntervalProjection',
      status: 'effect-interval-projection-ready',
      summary: {
        eventCount: 5,
        intervalCount: 2,
        actorTargetIntervalCount: 1,
        enemyTargetIntervalCount: 1,
        completedIntervalCount: 2,
        activeAtScenarioEndCount: 0,
        calculatorAppliedIntervalCount: 1,
        appliedToCalculators: false,
      },
    });
    expect(projection.intervals[0]).toMatchObject({
      intervalId: 'actor|actor-001|focus|interval-1',
      effectName: '专注',
      targetKind: 'actor',
      targetId: 'actor-001',
      startMs: 0,
      endMs: 2000,
      startFrame: 0,
      endFrame: 120,
      sourceActionIds: ['action-apply', 'action-refresh'],
      lifecycleEventIds: ['focus-applied', 'focus-refreshed', 'focus-expired'],
      selectionEventId: 'focus-expired',
      terminationType: 'EFFECT_EXPIRED',
      peakStacks: 2,
      maxStacks: 3,
      refreshCount: 1,
      appliedToCalculators: false,
    });
    expect(projection.intervals[1]).toMatchObject({
      intervalId: 'enemy|enemy-001|mark|interval-1',
      targetKind: 'enemy',
      startMs: 1200,
      endMs: 2500,
      terminationType: 'EFFECT_REMOVED',
      sourceActionIds: ['action-mark', 'action-remove'],
      appliedToCalculators: true,
    });
  });

  it('keeps stable window ids for repeated and scenario-end active effects', () => {
    const projection = projectEffectRuntimeIntervals({
      effectTimeline: {
        events: [
          createEvent({
            eventId: 'first-apply',
            type: 'EFFECT_APPLIED',
            timeMs: 0,
            instanceKey: 'actor|actor-001|focus',
            effectId: 'focus',
            targetKind: 'actor',
            targetId: 'actor-001',
            stackAfter: 1,
            after: createState({ stacks: 1, expiresAtMs: null }),
          }),
          createEvent({
            eventId: 'first-remove',
            type: 'EFFECT_REMOVED',
            timeMs: 500,
            instanceKey: 'actor|actor-001|focus',
            effectId: 'focus',
            targetKind: 'actor',
            targetId: 'actor-001',
            stackBefore: 1,
            before: createState({ stacks: 1, expiresAtMs: null }),
          }),
          createEvent({
            eventId: 'second-apply',
            type: 'EFFECT_APPLIED',
            timeMs: 700,
            instanceKey: 'actor|actor-001|focus',
            effectId: 'focus',
            targetKind: 'actor',
            targetId: 'actor-001',
            stackAfter: 1,
            after: createState({ stacks: 1, expiresAtMs: null }),
          }),
        ],
      },
      durationMs: 2000,
    });

    expect(projection.intervals.map(interval => interval.intervalId)).toEqual([
      'actor|actor-001|focus|interval-1',
      'actor|actor-001|focus|interval-2',
    ]);
    expect(projection.intervals[1]).toMatchObject({
      startMs: 700,
      endMs: 2000,
      activeAtScenarioEnd: true,
      persistent: true,
      selectionEventId: 'second-apply',
    });
    expect(projection.summary).toMatchObject({
      intervalCount: 2,
      timelineIntervalCount: 2,
      timelineHiddenResourceMirrorCount: 0,
      activeAtScenarioEndCount: 1,
      persistentIntervalCount: 1,
    });
  });

  it('keeps team tuning-mark calculator copies auditable without drawing duplicate bars', () => {
    const projection = projectEffectRuntimeIntervals({
      effectTimeline: {
        events: [
          ...['actor-001', 'actor-002', 'actor-003'].map((targetId, index) =>
            createEvent({
              eventId: `fire-mark-${index + 1}`,
              type: 'EFFECT_APPLIED',
              timeMs: 1000,
              instanceKey: `calculator|actor|${targetId}|tuning-mark:150:persistent`,
              effectId: 'tuning-mark:150:persistent',
              effectName: '火调谐印记',
              targetKind: 'actor',
              targetId,
              sourceStatus: 'verified-tuning-mark-generated',
              tags: ['verified-tuning-mark', 'tuning-mark-resource-mirror'],
              stackAfter: 1,
              appliedToCalculators: true,
              after: createState({
                stacks: 1,
                maxStacks: 5,
                expiresAtMs: null,
                appliedToCalculators: true,
              }),
            })
          ),
          createEvent({
            eventId: 'fire-held-effect',
            type: 'EFFECT_APPLIED',
            timeMs: 1200,
            instanceKey: 'calculator|actor|actor-001|tuning-held:150:attack',
            effectId: 'tuning-held:150:attack',
            effectName: '火印记持有效果',
            targetKind: 'actor',
            targetId: 'actor-001',
            sourceStatus: 'verified-tuning-mark-generated',
            tags: ['verified-tuning-mark'],
            stackAfter: 1,
            appliedToCalculators: true,
            after: createState({
              stacks: 1,
              expiresAtMs: 1800,
              appliedToCalculators: true,
            }),
          }),
          createEvent({
            eventId: 'fire-held-effect-expired',
            type: 'EFFECT_EXPIRED',
            timeMs: 1800,
            instanceKey: 'calculator|actor|actor-001|tuning-held:150:attack',
            effectId: 'tuning-held:150:attack',
            effectName: '火印记持有效果',
            targetKind: 'actor',
            targetId: 'actor-001',
            sourceStatus: 'verified-tuning-mark-generated',
            tags: ['verified-tuning-mark'],
            stackBefore: 1,
            appliedToCalculators: true,
            before: createState({
              stacks: 1,
              expiresAtMs: 1800,
              appliedToCalculators: true,
            }),
          }),
        ],
      },
      durationMs: 3000,
      frameRate: 60,
    });

    expect(projection.intervals).toHaveLength(4);
    expect(projection.timelineIntervals).toEqual([
      expect.objectContaining({ effectId: 'tuning-held:150:attack' }),
    ]);
    expect(projection.summary).toMatchObject({
      intervalCount: 4,
      timelineIntervalCount: 1,
      timelineHiddenResourceMirrorCount: 3,
      calculatorAppliedIntervalCount: 4,
    });
  });
});

function createEvent(overrides) {
  return {
    runtimeSequenceIndex: 0,
    effectName: overrides.effectId,
    targetName: overrides.targetId,
    actionId: null,
    actorId: 'actor-source',
    stackBefore: 0,
    stackAfter: 0,
    before: null,
    after: null,
    appliedToCalculators: false,
    ...overrides,
  };
}

function createState({
  stacks,
  maxStacks = 1,
  expiresAtMs,
  appliedToCalculators = false,
  ...rest
}) {
  return {
    ...rest,
    active: true,
    stacks,
    maxStacks,
    expiresAtMs,
    tags: [],
    modifiers: [],
    appliedToCalculators,
  };
}
