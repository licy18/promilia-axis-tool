import { describe, expect, it } from 'vitest';
import { frameToMs } from '../../domain/timebase';
import { resolveAzPrActionInputBinding } from '../../domain/azprInputCommandProfile';
import mechanicsPackage from '../../data/generated/verified-combat-mechanics-package.json';
import { installVerifiedCombatMechanicsPackage } from '../../data/verifiedCombatMechanicsPackage';
import {
  layoutTimelineOperationMarkers,
  projectTimelineOperationInputs,
} from '../../simulation/projection/projectTimelineOperationInputs';

describe('projectTimelineOperationInputs', () => {
  beforeAll(() => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
  });

  it('projects a contextual input marker independently from action execution', () => {
    const projection = projectTimelineOperationInputs({
      actions: [
        {
          id: 'buffered-derived-action',
          type: 'skill',
          actionKind: 'charged-attack',
          name: '特殊重击',
          actorId: 'actor-jade',
          startMs: frameToMs(120),
          contextualInputScheduling: {
            inputTimeMs: frameToMs(86),
            executionStartMs: frameToMs(120),
            predecessorEffectiveEndMs: frameToMs(120),
            applied: true,
          },
        },
      ],
      actors: [{ id: 'actor-jade', characterId: 101010 }],
      durationMs: 10_000,
      resolveActionMapping: () => ({
        actionKind: 'charged-attack',
        inputTrigger: { mode: 'press' },
      }),
    });

    expect(projection.markers[0]).toMatchObject({
      actionId: 'buffered-derived-action',
      startMs: frameToMs(86),
      executionStartMs: frameToMs(120),
      predecessorEffectiveEndMs: frameToMs(120),
    });
  });

  it('projects one press for every independent normal attack input segment', () => {
    const actions = Array.from({ length: 5 }, (_, index) =>
      createAction({
        id: `lilly-a${index + 1}`,
        name: `A${index + 1}`,
        actionKind: 'normal-attack',
        attackSequenceIndex: index + 1,
        startMs: index * 400,
      })
    );
    const projection = projectTimelineOperationInputs({
      actions,
      durationMs: 3000,
    });

    expect(projection.markers).toHaveLength(5);
    expect(
      projection.markers.map(marker => [
        marker.actionId,
        marker.keyLabel,
        marker.mode,
        marker.startMs,
      ])
    ).toEqual([
      ['lilly-a1', 'LMB', 'press', 0],
      ['lilly-a2', 'LMB', 'press', 400],
      ['lilly-a3', 'LMB', 'press', 800],
      ['lilly-a4', 'LMB', 'press', 1200],
      ['lilly-a5', 'LMB', 'press', 1600],
    ]);
  });

  it('moves and removes only the marker derived from the edited attack input', () => {
    const actions = Array.from({ length: 3 }, (_, index) =>
      createAction({
        id: `attack-a${index + 1}`,
        name: `A${index + 1}`,
        actionKind: 'normal-attack',
        attackSequenceIndex: index + 1,
        startMs: index * 500,
      })
    );
    const baseline = projectTimelineOperationInputs({
      actions,
      durationMs: 3000,
    });
    const edited = projectTimelineOperationInputs({
      actions: actions
        .filter(action => action.id !== 'attack-a3')
        .map(action =>
          action.id === 'attack-a2' ? { ...action, startMs: 1250 } : action
        ),
      durationMs: 3000,
    });

    expect(
      baseline.markers.map(marker => [marker.actionId, marker.startMs])
    ).toEqual([
      ['attack-a1', 0],
      ['attack-a2', 500],
      ['attack-a3', 1000],
    ]);
    expect(
      edited.markers.map(marker => [marker.actionId, marker.startMs])
    ).toEqual([
      ['attack-a1', 0],
      ['attack-a2', 1250],
    ]);
  });

  it('uses the verified hold input window instead of the action animation duration', () => {
    const projection = projectTimelineOperationInputs({
      actions: [
        createAction({
          id: 'charged-attack',
          name: '重击',
          actionKind: 'charged-attack',
          startMs: 1000,
          durationMs: 1800,
        }),
      ],
      durationMs: 3000,
      resolveActionMapping: () => ({
        inputTrigger: {
          mode: 'hold',
          holdTriggerTimeMs: 250,
          sourceKind: 'azpr-skillsub-logic-input-trigger',
          sourceIdentity: 'skillsub_logic[skillId=10100310]',
          confidence: 'high',
        },
      }),
    });
    const [marker] = projection.markers;
    const layout = layoutTimelineOperationMarkers(projection.markers, {
      durationMs: 3000,
      trackWidthPx: 900,
    });

    expect(marker).toMatchObject({
      mode: 'hold',
      startMs: 1000,
      endMs: 1250,
      durationMs: 250,
      applied: true,
    });
    expect(layout.markers[0].widthPx).toBe(75);
    expect(layout.markers[0].intervalWidthPx).toBe(75);
  });

  it('maps actor and energy-consuming kibo inputs through the central PC profile', () => {
    const actors = [
      {
        id: 'actor-a',
        characterId: 101003,
        name: '角色一',
        loadout: { kiboId: 500001 },
      },
      { id: 'actor-b', characterId: 101004, name: '角色二' },
      { id: 'actor-c', characterId: 101005, name: '角色三' },
    ];
    const actions = [
      createAction({
        id: 'skill',
        name: '星鸣技',
        actionKind: 'star-skill',
        startMs: 100,
      }),
      createAction({
        id: 'ultimate',
        name: '星决技',
        actionKind: 'ultimate',
        startMs: 200,
      }),
      createAction({
        id: 'actor-combo',
        name: '星结合击',
        actionKind: 'star-combo',
        actorId: 'actor-a',
        startMs: 250,
      }),
      {
        id: 'kibo-energy-skill',
        type: 'kiboEvent',
        skillId: 50000102,
        actorId: 'actor-a',
        kiboId: 500001,
        eventType: 'signature',
        name: '奇波能量技',
        startMs: 300,
      },
      {
        id: 'kibo-active-zero-cost',
        type: 'kiboEvent',
        skillId: 504004,
        actorId: 'actor-a',
        kiboId: 500001,
        eventType: 'active',
        name: '奇波普通主动动作',
        startMs: 350,
      },
      {
        id: 'kibo-combo',
        type: 'kiboEvent',
        skillId: 50000112,
        actorId: 'actor-a',
        kiboId: 500001,
        eventType: 'break',
        name: '奇波合击',
        startMs: 250,
      },
      ...actors.map((actor, index) => ({
        id: `switch-${index + 1}`,
        type: 'switch',
        targetActorId: actor.id,
        startMs: 500 + index * 100,
        name: '切人',
      })),
      createAction({
        id: 'automatic-star-carry',
        name: '星携技',
        actionKind: 'star-carry',
        startMs: 900,
      }),
    ];
    const projection = projectTimelineOperationInputs({
      actions,
      actors,
      durationMs: 3000,
      resolveActionMapping(action) {
        if (action.id === 'kibo-energy-skill') {
          return {
            actionKind: 'signature',
            controlLogic: { spCost: 100 },
          };
        }
        if (action.id === 'kibo-active-zero-cost') {
          return {
            actionKind: 'active',
            controlLogic: { spCost: 0 },
          };
        }
        if (action.id === 'kibo-combo') {
          return {
            identity: 'kibo:500001:break:50000112',
            ownerKind: 'kibo',
            ownerId: 500001,
            actionKind: 'break',
            sourceSkillId: 50000112,
            controlVariantSourceIdentity:
              'NewTable/pet.rows[id=500001].breakSkillList',
            controlLogic: {
              spCost: 0,
              skillTag: 15,
              sourceIdentity: 'kibo-control-binding.rows[id=50000112].skillTag',
            },
          };
        }
        return null;
      },
    });

    expect(
      projection.markers.map(marker => [marker.actionId, marker.keyLabel])
    ).toEqual([
      ['skill', 'E'],
      ['ultimate', 'R'],
      ['actor-combo', 'F'],
      ['kibo-energy-skill', 'Q'],
      ['switch-1', '1'],
      ['switch-2', '2'],
      ['switch-3', '3'],
    ]);
    expect(
      projection.markers.some(
        marker => marker.actionId === 'kibo-active-zero-cost'
      )
    ).toBe(false);
    expect(
      projection.markers.find(marker => marker.actionId === 'actor-combo')
        ?.relatedActionIds
    ).toEqual(['actor-combo', 'kibo-combo']);
    expect(
      projection.markers.some(marker => marker.actionId === 'kibo-combo')
    ).toBe(false);
  });

  it('uses declared, anchored and trigger hold evidence in that order', () => {
    const effectiveHoldEvidence = {
      inputActionId: 'h', actorId: 'actor-109002', inputSkillId: 10900210, inputStartMs: 500, source: 'source-release',
    };
    const cases = [
      [{ chargeDurationMs: 120, effectiveHoldDurationMs: 1560, effectiveHoldEvidence }, 120, 'declared'],
      [{ chargeDurationMs: null, effectiveHoldDurationMs: 1560, effectiveHoldEvidence,
        compoundHandoff: { tailStartDeltaMs: 1800 } }, 1560, 'auto-full-charge'],
      [{ chargeDurationMs: null, compoundHandoff: { tailStartDeltaMs: 1560 } }, null, null],
      [{ chargeDurationMs: null, effectiveHoldDurationMs: 1560 }, null, null],
      [{ chargeDurationMs: null, inputTrigger: { mode: 'hold', holdTriggerTimeMs: 250 } }, 250, 'trigger'],
      [{ chargeDurationMs: null, effectiveHoldDurationMs: 0, durationMs: 3400 }, null, null],
    ];
    for (const [evidence, holdMs, holdDurationSource] of cases) {
      const inputTrigger = holdDurationSource === 'trigger' || holdMs == null ? undefined : { holdTriggerTimeMs: 250 };
      const action = { id: 'h', type: 'skill', actorId: 'actor-109002', skillId: 10900210, actionKind: 'charged-attack',
        startMs: 500, inputTrigger, ...evidence };
      const durationMs = holdDurationSource === 'trigger' ? 700 : 3000;
      const endMs = holdMs == null ? null : Math.min(durationMs, action.startMs + holdMs);
      const { markers } = projectTimelineOperationInputs({ actions: [action], durationMs, planningMode: true });
      expect(markers[0]).toMatchObject({ endMs, durationMs: endMs == null ? 0 : endMs - action.startMs, holdDurationSource });
      const layout = layoutTimelineOperationMarkers(markers, { durationMs, compact: true });
      expect(layout.markers[0].hasHoldInterval).toBe(holdMs != null);
    }
  });

  it('projects only planned manual keys, including hold windows, pet slots and a single joint strike', () => {
    const actors = [{ id: 'hero', characterId: 101010 }, null, { id: 'next', characterId: 109002, name: '夏儿' }];
    const pet = { type: 'kiboEvent', actorId: 'hero', actionKind: 'pet-command' };
    const actions = [
      { id: 'normal', type: 'skill', actionKind: 'normal-attack', actorId: 'hero', startMs: 0 },
      { id: 'hold', type: 'skill', actionKind: 'charged-attack', chargeDurationMs: 420, startMs: 100 },
      { id: 'skill', type: 'skill', actionKind: 'star-skill', startMs: 620 },
      { id: 'ultimate', type: 'skill', actionKind: 'ultimate', startMs: 700 },
      { id: 'summon', ...pet, slot: 205, startMs: 1000 },
      { id: 'manual-signature', ...pet, slot: 206, startMs: 1200 },
      { id: 'combo', type: 'skill', actionKind: 'joint-attack', startMs: 1400 },
      { id: 'companion-combo', ...pet, slot: 601, sourceTriggeredFragment: true, startMs: 1400 },
      { id: 'switch', type: 'switch', actorId: 'hero', targetCharacterId: 109002, startMs: 1600 },
      { id: 'enter', type: 'skill', actionKind: 'ultimate', sourceSwitchTriggerPhase: 'on-enter', startMs: 1600 },
      { id: 'exit', type: 'skill', actionKind: 'star-carry', startMs: 1600 },
      { id: 'derived-binding', type: 'skill', actionKind: 'star-skill', startMs: 1650,
        derivedAction: { kind: 'switch-triggered-star-carry' } },
      { id: 'ai', ...pet, slot: 206, nativePetAi: true, startMs: 1700 },
      { id: 'readonly', ...pet, slot: 205, derivedReadonly: true, startMs: 1800 },
    ];
    const { markers, summary } = projectTimelineOperationInputs({ planningMode: true, actors, actions, durationMs: 2000 });
    expect(markers.map(({ actionId, displayLabel }) => [actionId, displayLabel])).toEqual([
      ['normal', 'LMB'], ['hold', 'LMB (Hold)'], ['skill', 'E'], ['ultimate', 'R'],
      ['summon', 'Z'], ['manual-signature', 'Q'], ['combo', 'F'], ['switch', '3'],
    ]);
    expect(summary.jointAttackCount).toBe(1);
    expect(markers.find(row => row.actionId === 'hold')).toMatchObject({ startMs: 100, endMs: 520, applied: true });
    const layout = layoutTimelineOperationMarkers(markers, { durationMs: 2000, trackWidthPx: 1000 });
    expect(layout.markers.find(row => row.actionId === 'hold').intervalWidthPx).toBe(210);
    expect(resolveAzPrActionInputBinding({ ...pet, eventType: 'recall' })).toMatchObject({ keyCode: 'KeyZ' });
    expect(resolveAzPrActionInputBinding({ ...pet, slot: 601 })).toMatchObject({ keyCode: 'KeyF' });
    expect(resolveAzPrActionInputBinding({ ...pet, jointStrike: true })).toMatchObject({ keyCode: 'KeyF' });
    expect(resolveAzPrActionInputBinding({ ...pet, isVerifiedKiboJointAttack: true })).toMatchObject({ keyCode: 'KeyF' });
    expect(resolveAzPrActionInputBinding(actions.find(action => action.id === 'switch'), null, { actors: [actors[2], actors[0]] }))
      .toMatchObject({ keyCode: 'Digit1' });
  });

  it('layers nearby inputs without changing their exact timeline starts', () => {
    const projection = projectTimelineOperationInputs({
      actions: [
        createAction({ id: 'a', startMs: 100 }),
        createAction({ id: 'b', startMs: 105 }),
        createAction({ id: 'c', startMs: 300 }),
      ],
      durationMs: 1000,
    });
    const layout = layoutTimelineOperationMarkers(projection.markers, {
      durationMs: 1000,
      trackWidthPx: 1000,
      pressWidthPx: 30,
    });

    expect(layout.rowCount).toBe(2);
    expect(layout.markers.map(marker => marker.leftPx)).toEqual([
      100, 105, 300,
    ]);
    for (let rowIndex = 0; rowIndex < layout.rowCount; rowIndex += 1) {
      const row = layout.markers.filter(marker => marker.rowIndex === rowIndex);
      for (let index = 1; index < row.length; index += 1) {
        expect(row[index].leftPx).toBeGreaterThanOrEqual(
          row[index - 1].rightPx + 3
        );
      }
    }
  });

  it('packs the 8-key A1-A5+H+E+H sequence into 2 / 1 / 1 rows at 0.5x / 1.25x / 2.75x in compact mode (ImplCompactOperationAxis)', () => {
    const actors = [{ id: 'actor-xiaoyu', characterId: 101010, name: '涂山小玉' }];
    const actions = [
      { id: 'a1', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A1', startMs: 0, durationMs: 360 },
      { id: 'a2', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A2', startMs: 360, durationMs: 620 },
      { id: 'a3', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A3', startMs: 980, durationMs: 800 },
      { id: 'a4', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A4', startMs: 1780, durationMs: 520 },
      { id: 'a5', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A5', startMs: 2300, durationMs: 860 },
      { id: 'h1', type: 'skill', actionKind: 'charged-attack', actorId: 'actor-xiaoyu', name: '重击', startMs: 3160, durationMs: 1120 },
      { id: 'e1', type: 'skill', actionKind: 'star-skill', actorId: 'actor-xiaoyu', name: '星鸣技', startMs: 4280, durationMs: 1480 },
      { id: 'h2', type: 'skill', actionKind: 'charged-attack', actorId: 'actor-xiaoyu', name: '重击', startMs: 6020, durationMs: 1120 },
    ];
    const { markers } = projectTimelineOperationInputs({
      planningMode: true,
      actors,
      actions,
      durationMs: 30_000,
    });
    expect(markers).toHaveLength(8);

    const compactOpts = trackWidthPx => ({
      durationMs: 30_000,
      trackWidthPx,
      compact: true,
      pressWidthPx: 14,
      denseMousePressWidthPx: 9,
      holdLabelMinWidthPx: 14,
      gapPx: 1,
      maxRows: 2,
    });

    // 0.5x => 360px track: 2 rows, exact 1-based rows 1,2,1,2,1,1,2,1
    const layout05 = layoutTimelineOperationMarkers(markers, compactOpts(360));
    expect(layout05.rowCount).toBe(2);
    expect(layout05.densityMode).toBe('dense');
    expect(layout05.clusters).toHaveLength(0);
    expect(layout05.markers.map(m => m.rowIndex + 1)).toEqual([1, 2, 1, 2, 1, 1, 2, 1]);

    // 1.25x => 900px track: 1 row (26px), dense mouse press (9px), hold/E remain 14px
    const layout125 = layoutTimelineOperationMarkers(markers, compactOpts(900));
    expect(layout125.rowCount).toBe(1);
    expect(layout125.densityMode).toBe('dense');
    expect(layout125.clusters).toHaveLength(0);
    expect(layout125.markers.every(m => m.rowIndex === 0)).toBe(true);
    expect(layout125.markers.find(m => m.actionId === 'a1').bodyWidthPx).toBe(9);
    expect(layout125.markers.find(m => m.actionId === 'h1').bodyWidthPx).toBe(14);
    expect(layout125.markers.find(m => m.actionId === 'e1').bodyWidthPx).toBe(14);
    // Hit zones on the same row never overlap
    for (let i = 1; i < layout125.markers.length; i += 1) {
      const prev = layout125.markers[i - 1];
      const curr = layout125.markers[i];
      expect(prev.hitLeftPx + prev.hitWidthPx).toBeLessThanOrEqual(curr.hitLeftPx + 0.001);
    }

    // 2.75x => 1980px track: 1 row on pass 1 => stays normal 14px without running pass 2
    const layout275 = layoutTimelineOperationMarkers(markers, compactOpts(1980));
    expect(layout275.rowCount).toBe(1);
    expect(layout275.densityMode).toBe('normal');
    expect(layout275.clusters).toHaveLength(0);
    expect(layout275.markers.every(m => m.bodyWidthPx === 14)).toBe(true);
  });

  it('applies second-pass mouse narrowing only when it strictly reduces total row count', () => {
    // Two keyboard keys E & R 100ms apart at 1.25x (3px gap) + one distant LMB => pass 1 has 2 rows, pass 2 still has 2 rows => must keep normal 14px
    const { markers } = projectTimelineOperationInputs({
      planningMode: true,
      actions: [
        { id: 'e1', type: 'skill', actionKind: 'star-skill', startMs: 0 },
        { id: 'r1', type: 'skill', actionKind: 'ultimate', startMs: 100 },
        { id: 'a1', type: 'skill', actionKind: 'normal-attack', startMs: 5000 },
      ],
      durationMs: 30_000,
    });
    const layout = layoutTimelineOperationMarkers(markers, {
      durationMs: 30_000,
      trackWidthPx: 900,
      compact: true,
    });
    expect(layout.rowCount).toBe(2);
    expect(layout.densityMode).toBe('normal');
    expect(layout.markers.find(m => m.actionId === 'a1').bodyWidthPx).toBe(14);
  });

  it('clusters only local >2-row conflicts (120ms bursts, same-frame mixed keys, 99+ cap) while keeping order and distant markers intact', () => {
    // 1) 120ms 3-click burst + distant E at 4000ms
    const burst = projectTimelineOperationInputs({
      planningMode: true,
      actions: [
        { id: 'a1', type: 'skill', actionKind: 'normal-attack', name: 'A1', startMs: 0 },
        { id: 'a2', type: 'skill', actionKind: 'normal-attack', name: 'A2', startMs: 120 },
        { id: 'a3', type: 'skill', actionKind: 'normal-attack', name: 'A3', startMs: 240 },
        { id: 'e1', type: 'skill', actionKind: 'star-skill', name: '星鸣技', startMs: 4000 },
      ],
      durationMs: 30_000,
    });
    const burstLayout = layoutTimelineOperationMarkers(burst.markers, {
      durationMs: 30_000,
      trackWidthPx: 900,
      compact: true,
      maxRows: 2,
    });
    expect(burstLayout.rowCount).toBeLessThanOrEqual(2);
    expect(burstLayout.clusters).toHaveLength(1);
    expect(burstLayout.clusters[0]).toMatchObject({
      singleKey: true,
      keyCode: 'Mouse0',
      count: 3,
      labelText: '×3',
    });
    expect(burstLayout.clusters[0].widthPx).toBeGreaterThanOrEqual(24);
    expect(burstLayout.clusters[0].items.map(m => m.actionId)).toEqual(['a1', 'a2', 'a3']);
    expect(burstLayout.clusters[0].tickLeftsPx).toEqual([0, 3.6, 7.2]);
    expect(burstLayout.markers.map(m => m.actionId)).toEqual(['e1']);

    // 2) Same-frame mixed keys (E, Q, 2) => mixed cluster "3 次"
    const mixed = projectTimelineOperationInputs({
      planningMode: true,
      actors: [
        { id: 'hero-1', characterId: 101010, name: '小玉' },
        { id: 'hero-2', characterId: 109002, name: '夏儿' },
      ],
      actions: [
        { id: 'k-e', type: 'skill', actionKind: 'star-skill', actorId: 'hero-1', startMs: 1000 },
        { id: 'k-q', type: 'kiboEvent', actionKind: 'pet-command', actorId: 'hero-1', slot: 206, startMs: 1000 },
        { id: 'k-2', type: 'switch', actorId: 'hero-1', targetCharacterId: 109002, startMs: 1000 },
      ],
      durationMs: 30_000,
    });
    const mixedLayout = layoutTimelineOperationMarkers(mixed.markers, {
      durationMs: 30_000,
      trackWidthPx: 900,
      compact: true,
      maxRows: 2,
    });
    expect(mixedLayout.clusters).toHaveLength(1);
    expect(mixedLayout.clusters[0]).toMatchObject({
      singleKey: false,
      count: 3,
      labelText: '3 次',
    });
    expect(mixedLayout.clusters[0].items).toHaveLength(3);

    // 3) >99 rapid inputs cap display at 99+ without dropping items
    const hugeActions = Array.from({ length: 105 }, (_, i) => ({
      id: `tap-${String(i).padStart(3, '0')}`,
      type: 'skill',
      actionKind: 'normal-attack',
      startMs: 500,
    }));
    const huge = projectTimelineOperationInputs({
      planningMode: true,
      actions: hugeActions,
      durationMs: 30_000,
    });
    const hugeLayout = layoutTimelineOperationMarkers(huge.markers, {
      durationMs: 30_000,
      trackWidthPx: 900,
      compact: true,
      maxRows: 2,
    });
    expect(hugeLayout.clusters).toHaveLength(1);
    expect(hugeLayout.clusters[0].count).toBe(105);
    expect(hugeLayout.clusters[0].countText).toBe('99+');
    expect(hugeLayout.clusters[0].labelText).toBe('×99+');
    expect(hugeLayout.clusters[0].items).toHaveLength(105);
  });

  it('decouples hold interval bars from body width, suppresses bars for unknown endMs, splits overlapping same-row holds, and retracts end-of-track markers', () => {
    const knownHold = projectTimelineOperationInputs({
      planningMode: true,
      actions: [
        { id: 'h-420', type: 'skill', actionKind: 'charged-attack', chargeDurationMs: 420, startMs: 1000, durationMs: 1800 },
        { id: 'h-unknown', type: 'skill', actionKind: 'charged-attack', startMs: 4000, durationMs: 1800 },
        { id: 'end-key', type: 'skill', actionKind: 'star-skill', startMs: 30_000, durationMs: 600 },
      ],
      durationMs: 30_000,
    });

    for (const [trackWidthPx, expectedHoldWidth] of [
      [360, 5.04],
      [900, 12.6],
      [1980, 27.72],
    ]) {
      const layout = layoutTimelineOperationMarkers(knownHold.markers, {
        durationMs: 30_000,
        trackWidthPx,
        compact: true,
      });
      const h420 = layout.markers.find(m => m.actionId === 'h-420');
      const hUnknown = layout.markers.find(m => m.actionId === 'h-unknown');
      const endKey = layout.markers.find(m => m.actionId === 'end-key');

      expect(h420.bodyWidthPx).toBe(14);
      expect(h420.widthPx).toBe(14);
      expect(h420.hasHoldInterval).toBe(true);
      expect(h420.intervalWidthPx).toBeCloseTo(expectedHoldWidth, 5);
      expect(layout.holdIntervals).toHaveLength(1);
      expect(layout.holdIntervals[0].widthPx).toBeCloseTo(expectedHoldWidth, 5);
      expect(layout.holdIntervals[0].yOffsetPx).toBe(20);
      expect(layout.holdIntervals[0].heightPx).toBe(2);

      // Unknown endMs: no hold interval bar, never borrows 1800ms action duration
      expect(hUnknown.hasHoldInterval).toBe(false);
      expect(hUnknown.intervalWidthPx).toBe(0);

      // End-of-track retraction keeps body inside track with visible 4px leader gap to true anchor
      expect(endKey.isEndClamped).toBe(true);
      expect(endKey.anchorLeftPx).toBe(trackWidthPx);
      expect(endKey.leftPx).toBe(trackWidthPx - 18);
      expect(endKey.rightPx).toBe(trackWidthPx - 4);
      expect(endKey.anchorLeftPx - endKey.rightPx).toBe(4);
      expect(endKey.hitWidthPx).toBe(24);
      expect(endKey.hitLeftPx).toBe(trackWidthPx - 24);
      expect(endKey.hitLeftPx + endKey.hitWidthPx).toBeLessThanOrEqual(trackWidthPx + 0.001);
    }

    // Exact 30s / 1x (720px) end-clamped marker (29980ms -> anchor 719.52px) & end-clamped cluster
    const end29980 = projectTimelineOperationInputs({
      planningMode: true,
      actions: [
        { id: 'e0', type: 'skill', actionKind: 'star-skill', startMs: 0 },
        { id: 'r-end', type: 'skill', actionKind: 'ultimate', startMs: 29_980 },
      ],
      durationMs: 30_000,
    });
    const endLayout = layoutTimelineOperationMarkers(end29980.markers, {
      durationMs: 30_000,
      trackWidthPx: 720,
      compact: true,
    });
    const rEnd = endLayout.markers.find(m => m.actionId === 'r-end');
    expect(rEnd.isEndClamped).toBe(true);
    expect(rEnd.anchorLeftPx).toBeCloseTo(719.52, 5);
    expect(rEnd.rightPx).toBeCloseTo(715.52, 5);
    expect(rEnd.anchorLeftPx - rEnd.rightPx).toBeCloseTo(4, 5);
    expect(rEnd.hitLeftPx).toBe(696);
    expect(rEnd.hitWidthPx).toBe(24);

    const endBurst = projectTimelineOperationInputs({
      planningMode: true,
      actions: [
        { id: 'b1', type: 'skill', actionKind: 'normal-attack', startMs: 29_980 },
        { id: 'b2', type: 'skill', actionKind: 'normal-attack', startMs: 29_980 },
        { id: 'b3', type: 'skill', actionKind: 'normal-attack', startMs: 29_980 },
      ],
      durationMs: 30_000,
    });
    const endBurstLayout = layoutTimelineOperationMarkers(endBurst.markers, {
      durationMs: 30_000,
      trackWidthPx: 720,
      compact: true,
      maxRows: 2,
    });
    expect(endBurstLayout.clusters).toHaveLength(1);
    expect(endBurstLayout.clusters[0].isEndClamped).toBe(true);
    expect(endBurstLayout.clusters[0].anchorLeftPx).toBeCloseTo(719.52, 5);
    expect(endBurstLayout.clusters[0].rightPx).toBeCloseTo(715.52, 5);
    expect(endBurstLayout.clusters[0].anchorLeftPx - endBurstLayout.clusters[0].rightPx).toBeCloseTo(4, 5);

    // Two overlapping holds on the same row split to y=19 and y=21 (1px each)
    const overlapHolds = projectTimelineOperationInputs({
      planningMode: true,
      actions: [
        { id: 'h-a', type: 'skill', actionKind: 'charged-attack', chargeDurationMs: 2000, startMs: 1000 },
        { id: 'h-b', type: 'skill', actionKind: 'charged-attack', chargeDurationMs: 1500, startMs: 2000 },
      ],
      durationMs: 30_000,
    });
    const overlapLayout = layoutTimelineOperationMarkers(overlapHolds.markers, {
      durationMs: 30_000,
      trackWidthPx: 900,
      compact: true,
    });
    expect(overlapLayout.rowCount).toBe(1);
    expect(overlapLayout.holdIntervals).toHaveLength(2);
    expect(overlapLayout.holdIntervals.map(b => [b.isOverlapped, b.yOffsetPx, b.heightPx])).toEqual([
      [true, 19, 1],
      [true, 21, 1],
    ]);
  });
});

function createAction({
  id,
  name = '普通攻击',
  actionKind = 'normal-attack',
  attackSequenceIndex = null,
  actorId = null,
  startMs = 0,
  durationMs = 500,
}) {
  return {
    id,
    type: 'skill',
    actionKind,
    attackSequenceIndex,
    actorId,
    name,
    startMs,
    durationMs,
  };
}
