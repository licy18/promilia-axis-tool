import { describe, expect, it } from 'vitest';
import {
  alignCnRecoveredCalculationActions,
  createCnRecoveredBattleAxis,
} from '../../domain/cnRecoveredBattleAxis';
import { createRecoveredBattleEventDetails } from '../../domain/cnRecoveredBattleEvents';

function makeBridgeInstruction(ordinal, bridge, skillId, skillIndex = 0, interruptBehavior = 0) {
  return {
    ordinal,
    behaviorType: 'ConfigEventBridgeBehaviorData',
    fields: {
      bridge: { rawValue: bridge },
      interruptBehavior: { rawValue: interruptBehavior },
      skillId,
      skillIndex,
      baseOnInput: false,
      inputToIndex: false,
      elementList: [],
    },
  };
}

describe('cnRecoveredBattleAxis provenance cleanup and evidence fidelity', () => {
  const heroUnit = '1001';
  const nextHeroUnit = '1002';
  const petUnit = '2001';
  const summonUnit = '3001';
  const enemyUnit = '9001';

  const hero1 = {
    characterId: 101008,
    name: '佩佩',
    normalChain: {
      entrySkillId: 10100801,
      normalSkillIds: [10100801, 10100802],
      sequenceBySkill: { 10100801: 1, 10100802: 2 },
    },
    actions: [
      { skillId: 10100801, controlId: 10100801, inputType: 1, actionKind: 'normal-attack', standardName: '普攻', planningDurationFrames: 30 },
      { skillId: 10100810, controlId: 10100810, inputType: 2, actionKind: 'charged-attack', standardName: '重击', planningDurationFrames: 30 },
      { skillId: 10100812, controlId: 10100812, inputType: 3, actionKind: 'star-skill', standardName: '星鸣技', planningDurationFrames: 30 },
    ],
    deferredInputs: [
      { slot: 101, skillId: 10100814, reason: 'counter-or-movement-outside-current-scene' },
    ],
  };

  const hero2 = {
    characterId: 109002,
    name: '夏儿',
    normalChain: {
      entrySkillId: 10900201,
      normalSkillIds: [10900201],
      sequenceBySkill: { 10900201: 1 },
    },
    actions: [
      { skillId: 10900201, controlId: 10900201, inputType: 1, actionKind: 'normal-attack', standardName: '普攻', planningDurationFrames: 30 },
      { skillId: 10900212, controlId: 10900212, inputType: 3, actionKind: 'star-skill', standardName: '星鸣技', planningDurationFrames: 30 },
      { skillId: 10900226, controlId: 10900226, inputType: 11, actionKind: 'joint-attack', standardName: '星结合击', planningDurationFrames: 45 },
    ],
  };

  const catalog = { sourceSnapshotId: 'cn-pc-3217420-planning', characters: [hero1, hero2] };

  const makePrograms = () => {
    const hero1Map = new Map([
      [10100842, [{ controlId: 10100842, formIndex: 0, instructions: [makeBridgeInstruction(5, 4, 10100801, 0)] }]],
      [10100801, [{ controlId: 10100801, formIndex: 0, instructions: [makeBridgeInstruction(2, 0, 10100802, 0)] }]],
      [10100812, [{ controlId: 10100812, formIndex: 0, instructions: [makeBridgeInstruction(4, 3, 10100801, 1, 1)] }]],
      // 10100899 has NO input bridge (only TriggerElement follow-up in game)
    ]);
    hero1Map.chargingSkillIds = new Set([10100810, 10100842]);
    hero1Map.freezeElements = new Map([[101008999, { elementId: 101008999, freezeSource: true, freezeTarget: true }]]);
    const hero2Map = new Map();
    return new Map([[101008, hero1Map], [109002, hero2Map]]);
  };

  it('pairs >20ms charging releases, marks interrupted unreleased holds with explicit gap, and filters auto/element/system follow-ups', () => {
    const castStart = (seq, ms, attackerId, skillId, bi, ri = '0', st = 0, idx = 0, meta = {}) => ({
      sequence: seq, axisMs: ms, timeMs: ms, sourceLine: seq * 10, type: 'cast-start', timeSource: 'skill-clock',
      attackerId, skillId,
      skillMeta: { index: idx, segment: 0, lockTargetId: meta.targetId ?? null, position: meta.pos ?? null, angle: meta.angle ?? null },
      payload: { skill: { index: idx, segment: 0 }, verify_info: { battle_index: bi, related_index: ri, source_type: st, source_id: meta.sourceId ?? 0 } },
    });
    const castStop = (seq, ms, attackerId, skillId, ri) => ({
      sequence: seq, axisMs: ms, timeMs: ms, sourceLine: seq * 10, type: 'cast-stop', timeSource: 'skill-clock',
      attackerId, skillId, payload: { verify_info: { related_index: ri } },
    });

    const log = {
      roster: [
        { kind: 'hero', configurationId: 101008, unitId: heroUnit, slot: 1, exitSkillId: 10100822 },
        { kind: 'hero', configurationId: 109002, unitId: nextHeroUnit, slot: 2, entrySkillId: 10900221 },
        { kind: 'pet', configurationId: 500399, unitId: petUnit, slot: 1, level: 30 },
      ],
      skillNames: new Map(),
      battle: { captureMs: 12000 },
      pauseWindows: [],
      source: { dataBuild: '3217420' },
      initialControlId: heroUnit,
      events: [
        // 1. Paired charging hold + release 21ms after castStop (would fail old 20ms gate)
        castStart(1, 1005, heroUnit, 10100842, '101', '0', 0, 0, { pos: { x: 1, y: 0, z: 2 }, angle: 45, targetId: enemyUnit }),
        castStop(2, 1263, heroUnit, 10100842, '101'),
        castStart(3, 1284, heroUnit, 10100801, '102', '101', 1, 0),
        castStop(4, 1500, heroUnit, 10100801, '102'),

        // 2. Manual normal + ContinuousAttack bridge 0 continuation -> BOTH remain manual
        castStart(5, 2003, heroUnit, 10100801, '103', '0', 0, 0),
        { sequence: 6, axisMs: 2120, timeMs: 2120, sourceLine: 60, type: 'damage', attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 500, verifyInfo: { relatedIndex: '103' }, payload: { verify_info: { related_index: '103' } }, damageElement: { configurationId: 101008101 } },
        { sequence: 7, axisMs: 2120, timeMs: 2120, sourceLine: 61, type: 'buff', buffId: 101008999, skillId: 10100801, attackerId: heroUnit, executorId: enemyUnit, verifyInfo: { relatedIndex: '103' }, payload: { op: 1, verify_info: { related_index: '103' }, buff: { cfg_id: 101008999, from_type: 1, from_params: 10100801 } } },
        castStart(8, 2241, heroUnit, 10100802, '104', '103', 1, 0),
        castStop(9, 2500, heroUnit, 10100802, '104'),

        // 3. Auto follow-up & element/system triggers targeting hero normal/E IDs -> MUST be filtered out of actions!
        castStart(10, 3000, heroUnit, 10100812, '105', '0', 0, 0), // E (manual)
        // Parent 10100812 only bridges idx=1 10100801, NOT 10100802 idx=0 -> auto-follow-up!
        castStart(11, 3200, heroUnit, 10100802, '106', '105', 1, 0),
        // Element-triggered (st=2) & system-triggered (st=5) casting 10100801 -> MUST NOT become manual input!
        castStart(12, 3400, heroUnit, 10100801, '107', '105', 2, 0, { sourceId: 101008413 }),
        castStart(13, 3600, heroUnit, 10100812, '108', '0', 5, 0),
        // Valid bridge=3 interrupt=1 input (10100812 -> 10100801 idx=1) -> MUST stay manual!
        castStart(14, 3800, heroUnit, 10100801, '109', '105', 1, 1),

        // 4. Read-only dodge (101), pet cast, hero summon cast, and unreleased heavy hold before switch
        castStart(15, 4200, heroUnit, 10100814, '110', '0', 0, 0),
        castStart(16, 4400, petUnit, 50039901, '201', '0', 0, 0),
        { sequence: 17, axisMs: 4500, timeMs: 4500, sourceLine: 170, type: 'summon-create', attackerId: heroUnit, targetId: summonUnit, skillId: 10100812 },
        castStart(18, 4510, summonUnit, 10100812, '301', '0', 0, 0),
        castStart(19, 5000, heroUnit, 10100842, '111', '0', 0, 0),

        // 5. Switch to Hero 2 (with exit star-carry & entry star-carry + switch-end departure)
        { sequence: 20, axisMs: 5400, timeMs: 5400, sourceLine: 200, type: 'switch-request', targetId: nextHeroUnit, position: { x: 3, y: 0, z: 4 }, angle: 90, switchType: 57 },
        castStop(21, 5410, heroUnit, 10100842, '111'),
        castStart(22, 5420, heroUnit, 10100822, '112', '0', 5, 0),
        castStart(23, 5430, nextHeroUnit, 10900221, '113', '0', 0, 0),
        { sequence: 24, axisMs: 5900, timeMs: 5900, sourceLine: 240, type: 'switch-end', attackerId: heroUnit },
        castStart(25, 6200, nextHeroUnit, 10900212, '114', '0', 0, 0),
      ],
    };

    const axis = createCnRecoveredBattleAxis(log, catalog, 'stage2b-test', makePrograms());

    // Only real manual inputs + switch are in actions (NO auto-follow-ups, NO st=2/5, NO dodge, NO pet, NO summon, NO unreleased heavy hold)
    expect(axis.actions.map(a => [a.id, a.type, a.skillId, a.startMs, a.chargeDurationMs ?? null])).toEqual([
      ['log-cast-1', 'skill', 10100810, 1005, 280],
      ['log-cast-5', 'skill', 10100801, 2003, null],
      ['log-cast-8', 'skill', 10100801, 2241, null],
      ['log-cast-10', 'skill', 10100812, 3000, null],
      ['log-cast-14', 'skill', 10100801, 3800, null],
      ['log-switch-20', 'switch', 10900101, 5400, null],
      ['log-cast-25', 'skill', 10900212, 6200, null],
    ]);

    const blockById = new Map(axis.replay.blocks.map(b => [b.id, b]));

    // 21ms charging release paired & recorded cleanly
    expect(blockById.get('log-cast-1')).toMatchObject({
      editable: true,
      rawStartMs: 1005,
      snappedStartMs: 1000,
      chargePhase: {
        status: 'paired',
        pressMs: 1005,
        releaseStopMs: 1263,
        releaseCastMs: 1284,
        chargeDurationMs: 280,
      },
    });
    expect(blockById.get('log-cast-3')).toMatchObject({
      editable: false,
      chargeReleaseOf: 'log-cast-1',
      provenance: { kind: 'charging-release', parentBlockId: 'log-cast-1', bridgeKind: 4 },
    });

    // Contact & freeze evidence preserved on log-cast-5
    expect(blockById.get('log-cast-5').observationEvidence).toMatchObject({
      contactHits: { count: 1, totalHpDamage: 500, targetIds: [enemyUnit], damageElementIds: [101008101] },
      freezeFrames: { count: 1, elementIds: [101008999], sourceFrozen: true, targetFrozen: true },
      evidenceStatus: 'observed-contact-and-freeze',
    });

    // Auto follow-up & st=2/5 & dodge & pet & summon & star-carry remain read-only with accurate provenance
    expect(blockById.get('log-cast-11')).toMatchObject({ editable: false, actionKind: 'auto-follow-up', provenance: { kind: 'auto-follow-up', parentBlockId: 'log-cast-10' } });
    expect(blockById.get('log-cast-12')).toMatchObject({ editable: false, actionKind: 'auto-follow-up', provenance: { kind: 'element-triggered-cast', sourceType: 2 } });
    expect(blockById.get('log-cast-13')).toMatchObject({ editable: false, provenance: { kind: 'system-or-ai-cast', sourceType: 5 } });
    expect(blockById.get('log-cast-15')).toMatchObject({ editable: false, actionKind: 'dodge', provenance: { kind: 'player-dodge-observed' } });
    expect(blockById.get('log-cast-16')).toMatchObject({ editable: false, type: 'kiboEvent', actionKind: 'pet-response', actorId: 'actor-101008', provenance: { kind: 'pet-cast' } });
    expect(blockById.get('log-cast-18')).toMatchObject({ editable: false, type: 'skill', actionKind: 'summon-skill', actorId: 'actor-101008', provenance: { kind: 'hero-summon-cast', ownerUnitId: heroUnit } });
    expect(blockById.get('log-cast-19')).toMatchObject({
      editable: false,
      actionKind: 'charged-attack',
      provenance: { kind: 'charging-hold-interrupted-without-release' },
      chargePhase: { status: 'stopped-without-release', pressMs: 5000, releaseStopMs: 5410, chargeDurationMs: null },
    });
    expect(blockById.get('log-cast-19').observationEvidence.evidenceGaps).toContain('missing-charging-release-cast');
    expect(blockById.get('log-cast-22')).toMatchObject({ editable: false, actionKind: 'star-carry', provenance: { kind: 'exit-star-carry' } });
    expect(blockById.get('log-cast-23')).toMatchObject({ editable: false, actionKind: 'star-carry', provenance: { kind: 'entry-star-carry' } });

    // Switch retains request pose + switch-end departure timing
    expect(blockById.get('log-switch-20')).toMatchObject({
      editable: true,
      type: 'switch',
      rawStartMs: 5400,
      snappedStartMs: 5400,
      switchPhase: {
        kind: 'client-request-followed',
        requestMs: 5400,
        endMs: 5900,
        exitDurationMs: 500,
        requestAngle: 90,
        requestPosition: { x: 3, y: 0, z: 4 },
        evidenceGap: null,
      },
    });

    // Alignment preserves provenance & phase metadata on recoveredInputTiming
    const aligned = alignCnRecoveredCalculationActions(axis.actions, axis.replay);
    expect(aligned[0].recoveredInputTiming).toMatchObject({
      originalStartMs: 1005,
      snappedMs: 1000,
      alignedMs: 1000,
      provenance: { kind: 'charging-hold' },
      chargePhase: { status: 'paired', chargeDurationMs: 280 },
    });
    expect(aligned[5].recoveredInputTiming).toMatchObject({
      originalStartMs: 5400,
      alignedMs: 5400,
      switchPhase: { endMs: 5900, exitDurationMs: 500 },
    });
  });

  it('extracts structured verify_info, pose and switch fields in createRecoveredBattleEventDetails without fabricating absent data', () => {
    const details = createRecoveredBattleEventDetails({
      kind: 'CSSkillStart',
      data: { unit_id: heroUnit, skill: { skill_id: 10100801, index: 1, segment: 0, target_id: enemyUnit }, verify_info: { battle_index: '55', related_index: '0', source_type: 0 } },
    });
    expect(details.verifyInfo).toEqual({ battleIndex: '55', relatedIndex: null, sourceType: 0, sourceId: null });
    expect(details.skillMeta).toEqual({ index: 1, segment: 0, lockTargetId: enemyUnit, position: null, angle: null });

    const sw = createRecoveredBattleEventDetails({
      kind: 'CSSwitchGroupControl',
      data: { control: nextHeroUnit, switch_type: 57 },
    });
    expect(sw.position).toBeNull();
    expect(sw.angle).toBeNull();
    expect(sw.switchType).toBe(57);
  });

  it('keeps missing-parent source_type=1 casts read-only with gap when program index exists while preserving historical draft compat', () => {
    const start = (seq, ms, battleIndex, relatedIndex, sourceType) => ({
      sequence: seq, axisMs: ms, timeMs: ms, sourceLine: seq, type: 'cast-start', timeSource: 'skill-clock',
      attackerId: heroUnit, skillId: 10100812,
      payload: { skill: { index: 0, segment: 0 }, verify_info: { battle_index: battleIndex, related_index: relatedIndex, source_type: sourceType } },
    });
    const log = {
      roster: [{ kind: 'hero', configurationId: 101008, unitId: heroUnit, slot: 1 }],
      skillNames: new Map(),
      battle: { captureMs: 6000 },
      pauseWindows: [],
      source: { dataBuild: '3217420' },
      initialControlId: heroUnit,
      events: [
        start(1, 1000, '101', '0', 0),
        start(6, 2000, '106', '999', 1),
      ],
    };

    const strictAxis = createCnRecoveredBattleAxis(log, catalog, 'missing-parent-strict', new Map([[101008, new Map()]]));
    expect(strictAxis.actions.map(a => [a.id, a.skillId, a.startMs])).toEqual([
      ['log-cast-1', 10100812, 1000],
    ]);
    const strictReadOnly = strictAxis.replay.blocks.find(b => b.id === 'log-cast-6');
    expect(strictReadOnly).toMatchObject({
      editable: false,
      actionKind: 'observed-skill',
      provenance: { kind: 'unverified-connect-cast', sourceType: 1, relatedIndex: '999', parentBlockId: null },
    });
    expect(strictReadOnly.observationEvidence.evidenceGaps).toContain('missing-parent-cast-for-connect-source');

    // Historical draft without program index retains compatibility while noting missing parent gap
    const historicalAxis = createCnRecoveredBattleAxis(log, catalog, 'missing-parent-historical');
    expect(historicalAxis.actions.map(a => a.id)).toEqual(['log-cast-1', 'log-cast-6']);
    expect(historicalAxis.replay.blocks.find(b => b.id === 'log-cast-6').observationEvidence.evidenceGaps)
      .toContain('missing-parent-cast-for-connect-source');
  });

  it('attributes late damage and freeze receipts to the verified origin cast and leaves ambiguous candidates pending', () => {
    const start = (seq, line, ms, battleIndex) => ({
      sequence: seq, axisMs: ms, timeMs: ms, sourceLine: line, type: 'cast-start', timeSource: 'skill-clock',
      attackerId: heroUnit, skillId: 10100801,
      payload: { skill: { index: 0, segment: 0 }, verify_info: { battle_index: battleIndex, related_index: '0', source_type: 0 } },
    });
    const stop = (seq, line, ms, relatedIndex) => ({
      sequence: seq, axisMs: ms, timeMs: ms, sourceLine: line, type: 'cast-stop', timeSource: 'skill-clock',
      attackerId: heroUnit, skillId: 10100801,
      payload: { verify_info: { related_index: relatedIndex } },
    });

    const lateVerifiedLog = {
      roster: [{ kind: 'hero', configurationId: 101008, unitId: heroUnit, slot: 1 }],
      skillNames: new Map(),
      battle: { captureMs: 8000 },
      pauseWindows: [],
      source: { dataBuild: '3217420' },
      initialControlId: heroUnit,
      events: [
        start(1, 1, 1000, '101'),
        stop(2, 2, 1200, '101'),
        start(3, 3, 1500, '103'),
        stop(4, 5, 1700, '103'),
        // Late element injection at line 4 / seq 5 with explicit related_index='101' after cast2 started
        {
          sequence: 5, axisMs: 1600, timeMs: 1600, sourceLine: 4, entryIndex: 1, type: 'buff',
          attackerId: heroUnit, targetId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008101, instanceId: '501',
          verifyInfo: { battleIndex: '5001', relatedIndex: '101', sourceType: 1, sourceId: 1 },
          payload: { op: 1, uniqueId: '501', verify_info: { related_index: '101' }, buff: { cfg_id: 101008101, from_type: 1, from_params: 10100801 } },
        },
        // Late damage receipt pointing via instanceId='501' and line 4 back to cast1 ('101')
        {
          sequence: 6, axisMs: 1750, timeMs: 1750, sourceLine: 6, type: 'damage',
          attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 888,
          damageElement: {
            instanceId: '501',
            configurationId: 101008101,
            evidence: { damageElementConfigId: { observations: [{ source: { line: 4, entryIndex: 1 } }] } },
          },
        },
        // Late freeze receipt pointing via bullet-create -> related_index='101'
        {
          sequence: 7, axisMs: 1760, timeMs: 1760, sourceLine: 7, type: 'bullet-create', attackerId: heroUnit,
          payload: { bullet_info: [{ bullet_id: '701', skill_id: 10100801, creator_id: heroUnit, verify_info: { battle_index: '7001', related_index: '101' } }] },
        },
        {
          sequence: 8, axisMs: 1780, timeMs: 1780, sourceLine: 8, type: 'buff',
          attackerId: heroUnit, executorId: enemyUnit, creatorId: '701', skillId: 10100801,
          buffId: 101008999, instanceId: '502',
          payload: { op: 1, uniqueId: '502', buff: { cfg_id: 101008999, creator_id: '701', from_type: 1, from_params: 10100801 } },
        },
      ],
    };

    const resolvedAxis = createCnRecoveredBattleAxis(lateVerifiedLog, catalog, 'late-verified', makePrograms());
    const resolvedById = new Map(resolvedAxis.replay.blocks.map(b => [b.id, b]));
    expect(resolvedById.get('log-cast-1').observationEvidence).toMatchObject({
      contactHits: { count: 1, totalHpDamage: 888 },
      freezeFrames: { count: 1, elementIds: [101008999], sourceFrozen: true, targetFrozen: true },
      evidenceStatus: 'observed-contact-and-freeze',
    });
    expect(resolvedById.get('log-cast-3').observationEvidence).toMatchObject({
      contactHits: { count: 0, totalHpDamage: 0 },
      freezeFrames: { count: 0 },
    });
    expect(resolvedAxis.replay.pendingObservations).toEqual([]);

    // Missing-evidence counterexample: same 2 casts, late damage & freeze without verifiable cast link
    const ambiguousLog = {
      ...lateVerifiedLog,
      events: [
        start(1, 1, 1000, '101'),
        stop(2, 2, 1200, '101'),
        start(3, 3, 1500, '103'),
        stop(4, 4, 1700, '103'),
        {
          sequence: 5, axisMs: 1750, timeMs: 1750, sourceLine: 5, type: 'buff',
          attackerId: heroUnit, targetId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008101, instanceId: '501',
          payload: { op: 1, uniqueId: '501', buff: { cfg_id: 101008101, from_type: 1, from_params: 10100801 } },
        },
        {
          sequence: 6, axisMs: 1760, timeMs: 1760, sourceLine: 6, type: 'damage',
          attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 888,
          damageElement: { instanceId: '501', configurationId: 101008101 },
        },
        {
          sequence: 7, axisMs: 1780, timeMs: 1780, sourceLine: 7, type: 'buff',
          attackerId: heroUnit, executorId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008999, instanceId: '502',
          payload: { op: 1, uniqueId: '502', buff: { cfg_id: 101008999, from_type: 1, from_params: 10100801 } },
        },
      ],
    };

    const pendingAxis = createCnRecoveredBattleAxis(ambiguousLog, catalog, 'ambiguous-pending', makePrograms());
    const pendingById = new Map(pendingAxis.replay.blocks.map(b => [b.id, b]));
    expect(pendingById.get('log-cast-1').observationEvidence.contactHits.count).toBe(0);
    expect(pendingById.get('log-cast-1').observationEvidence.freezeFrames.count).toBe(0);
    expect(pendingById.get('log-cast-3').observationEvidence.contactHits.count).toBe(0);
    expect(pendingById.get('log-cast-3').observationEvidence.freezeFrames.count).toBe(0);
    expect(pendingById.get('log-cast-3').observationEvidence.evidenceGaps).toContain('ambiguous-observation-attribution');
    expect(pendingAxis.replay.pendingObservations.map(p => [p.kind, p.sourceLine])).toEqual([
      ['damage', 6],
      ['freeze-frame', 7],
    ]);
  });

  it('keeps unlinked receipts inside a subsequent closed cast B pending, rejects contradictory instance vs source line, and handles cyclic parentUniqueId without crashing', () => {
    const start = (seq, line, ms, battleIndex) => ({
      sequence: seq, axisMs: ms, timeMs: ms, sourceLine: line, type: 'cast-start', timeSource: 'skill-clock',
      attackerId: heroUnit, skillId: 10100801,
      payload: { skill: { index: 0, segment: 0 }, verify_info: { battle_index: battleIndex, related_index: '0', source_type: 0 } },
    });
    const stop = (seq, line, ms, relatedIndex) => ({
      sequence: seq, axisMs: ms, timeMs: ms, sourceLine: line, type: 'cast-stop', timeSource: 'skill-clock',
      attackerId: heroUnit, skillId: 10100801,
      payload: { verify_info: { related_index: relatedIndex } },
    });

    // 1. Cast A (101, seq 1..2) + Cast B (103, seq 3..7): seq 5 freeze & seq 6 damage lack native link -> B MUST NOT swallow them
    const unlinkedInsideB = createCnRecoveredBattleAxis({
      roster: [{ kind: 'hero', configurationId: 101008, unitId: heroUnit, slot: 1 }],
      skillNames: new Map(), battle: { captureMs: 6000 }, pauseWindows: [], source: { dataBuild: '3217420' },
      initialControlId: heroUnit,
      events: [
        start(1, 1, 1000, '101'),
        stop(2, 2, 1200, '101'),
        start(3, 3, 1500, '103'),
        {
          sequence: 5, axisMs: 1600, timeMs: 1600, sourceLine: 5, type: 'buff',
          attackerId: heroUnit, executorId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008999, instanceId: '901',
          payload: { op: 1, uniqueId: '901', buff: { cfg_id: 101008999, from_type: 1, from_params: 10100801 } },
        },
        {
          sequence: 6, axisMs: 1620, timeMs: 1620, sourceLine: 6, type: 'damage',
          attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 500,
          damageElement: { configurationId: 101008101 },
        },
        stop(7, 7, 1800, '103'),
      ],
    }, catalog, 'round2-unlinked-inside-b', makePrograms());
    const unlinkedById = new Map(unlinkedInsideB.replay.blocks.map(b => [b.id, b]));
    expect(unlinkedById.get('log-cast-1').observationEvidence.contactHits.count).toBe(0);
    expect(unlinkedById.get('log-cast-3').observationEvidence.contactHits.count).toBe(0);
    expect(unlinkedById.get('log-cast-3').observationEvidence.freezeFrames.count).toBe(0);
    expect(unlinkedInsideB.replay.pendingObservations.map(p => [p.kind, p.sequence, p.reason])).toEqual([
      ['damage', 6, 'multi-cast-without-native-link'],
      ['freeze-frame', 5, 'multi-cast-without-native-link'],
    ]);

    // 2. Contradictory instanceId ('502') vs evidence source line (line 4 has '501' -> cast 101):
    // '501' attaches to A, while contradictory '502' MUST stay pending instead of falling back to line 4
    const conflictAxis = createCnRecoveredBattleAxis({
      roster: [{ kind: 'hero', configurationId: 101008, unitId: heroUnit, slot: 1 }],
      skillNames: new Map(), battle: { captureMs: 6000 }, pauseWindows: [], source: { dataBuild: '3217420' },
      initialControlId: heroUnit,
      events: [
        start(1, 1, 1000, '101'),
        stop(2, 2, 1200, '101'),
        start(3, 3, 1500, '103'),
        {
          sequence: 4, axisMs: 1550, timeMs: 1550, sourceLine: 4, entryIndex: 0, type: 'buff',
          attackerId: heroUnit, targetId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008101, instanceId: '501',
          verifyInfo: { battleIndex: '5001', relatedIndex: '101', sourceType: 1, sourceId: 1 },
          payload: { op: 1, uniqueId: '501', verify_info: { related_index: '101' }, buff: { cfg_id: 101008101, from_type: 1, from_params: 10100801 } },
        },
        {
          sequence: 5, axisMs: 1600, timeMs: 1600, sourceLine: 5, type: 'damage',
          attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 300,
          damageElement: {
            instanceId: '501',
            configurationId: 101008101,
            evidence: { damageElementConfigId: { observations: [{ source: { line: 4, entryIndex: 0 } }] } },
          },
        },
        {
          sequence: 6, axisMs: 1620, timeMs: 1620, sourceLine: 6, type: 'damage',
          attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 999,
          damageElement: {
            instanceId: '502',
            configurationId: 101008101,
            evidence: { damageElementConfigId: { observations: [{ source: { line: 4, entryIndex: 0 } }] } },
          },
        },
        stop(7, 7, 1800, '103'),
      ],
    }, catalog, 'round2-conflict-inst-vs-line', makePrograms());
    const conflictById = new Map(conflictAxis.replay.blocks.map(b => [b.id, b]));
    expect(conflictById.get('log-cast-1').observationEvidence.contactHits).toMatchObject({ count: 1, totalHpDamage: 300 });
    expect(conflictById.get('log-cast-3').observationEvidence.contactHits.count).toBe(0);
    expect(conflictAxis.replay.pendingObservations).toEqual([
      expect.objectContaining({
        kind: 'damage', sourceLine: 6, instanceId: '502', reason: 'conflicting-element-instance-and-source-line',
      }),
    ]);

    // 3. Self-cycle & two-node cyclic parentUniqueId must never crash, leave cyclic receipts pending,
    // keep valid receipts recovering normally, and preserve unique valid branch across multi-entry instances
    const cycleAxis = createCnRecoveredBattleAxis({
      roster: [{ kind: 'hero', configurationId: 101008, unitId: heroUnit, slot: 1 }],
      skillNames: new Map(), battle: { captureMs: 6000 }, pauseWindows: [], source: { dataBuild: '3217420' },
      initialControlId: heroUnit,
      events: [
        start(1, 1, 1000, '101'),
        stop(2, 2, 1200, '101'),
        start(3, 3, 1500, '103'),
        // Self-cycle on 501
        {
          sequence: 4, axisMs: 1550, timeMs: 1550, sourceLine: 4, type: 'buff',
          attackerId: heroUnit, targetId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008101, instanceId: '501',
          payload: { op: 1, uniqueId: '501', parentUniqueId: '501', buff: { cfg_id: 101008101 } },
        },
        {
          sequence: 5, axisMs: 1560, timeMs: 1560, sourceLine: 5, type: 'damage',
          attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 111,
          damageElement: { instanceId: '501', configurationId: 101008101 },
        },
        // Two-node mutual cycle 502 <-> 503
        {
          sequence: 6, axisMs: 1570, timeMs: 1570, sourceLine: 6, type: 'buff',
          attackerId: heroUnit, targetId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008101, instanceId: '502',
          payload: { op: 1, uniqueId: '502', parentUniqueId: '503', buff: { cfg_id: 101008101 } },
        },
        {
          sequence: 7, axisMs: 1580, timeMs: 1580, sourceLine: 7, type: 'buff',
          attackerId: heroUnit, targetId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008101, instanceId: '503',
          payload: { op: 1, uniqueId: '503', parentUniqueId: '502', buff: { cfg_id: 101008101 } },
        },
        {
          sequence: 8, axisMs: 1590, timeMs: 1590, sourceLine: 8, type: 'damage',
          attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 222,
          damageElement: { instanceId: '502', configurationId: 101008101 },
        },
        // Multi-branch unique source: '600' has one cyclic entry + one authentic '101' entry, child '601' resolves to A
        {
          sequence: 9, axisMs: 1600, timeMs: 1600, sourceLine: 9, type: 'buff',
          attackerId: heroUnit, targetId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008101, instanceId: '600',
          payload: { op: 1, uniqueId: '600', parentUniqueId: '600', buff: { cfg_id: 101008101 } },
        },
        {
          sequence: 10, axisMs: 1605, timeMs: 1605, sourceLine: 10, type: 'buff',
          attackerId: heroUnit, targetId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008101, instanceId: '600',
          verifyInfo: { battleIndex: '6001', relatedIndex: '101', sourceType: 1, sourceId: 1 },
          payload: { op: 1, uniqueId: '600', verify_info: { related_index: '101' }, buff: { cfg_id: 101008101 } },
        },
        {
          sequence: 11, axisMs: 1610, timeMs: 1610, sourceLine: 11, type: 'buff',
          attackerId: heroUnit, targetId: enemyUnit, creatorId: heroUnit, skillId: 10100801,
          buffId: 101008101, instanceId: '601',
          payload: { op: 1, uniqueId: '601', parentUniqueId: '600', buff: { cfg_id: 101008101 } },
        },
        {
          sequence: 12, axisMs: 1620, timeMs: 1620, sourceLine: 12, type: 'damage',
          attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 444,
          damageElement: { instanceId: '601', configurationId: 101008101 },
        },
        // Independent valid hit for cast B ('103') recovers normally alongside cycles
        {
          sequence: 13, axisMs: 1630, timeMs: 1630, sourceLine: 13, type: 'damage',
          attackerId: heroUnit, targetId: enemyUnit, skillId: 10100801, hpDamage: 555,
          verifyInfo: { relatedIndex: '103' },
          payload: { verify_info: { related_index: '103' } },
        },
        stop(14, 14, 1800, '103'),
      ],
    }, catalog, 'round2-cyclic-parent', makePrograms());
    const cycleById = new Map(cycleAxis.replay.blocks.map(b => [b.id, b]));
    expect(cycleById.get('log-cast-1').observationEvidence.contactHits).toMatchObject({ count: 1, totalHpDamage: 444 });
    expect(cycleById.get('log-cast-3').observationEvidence.contactHits).toMatchObject({ count: 1, totalHpDamage: 555 });
    expect(cycleAxis.replay.pendingObservations.map(p => [p.sourceLine, p.instanceId, p.reason])).toEqual([
      [5, '501', 'cyclic-element-parent-chain'],
      [8, '502', 'cyclic-element-parent-chain'],
    ]);
  });

  it('parses public-beta lock_id and posx/posy/posz with legacy fallback and distinguishes joint-strike target-mismatch vs window-not-opened', () => {
    const heroUnit = '2161728214018022031';
    const rolladilloUnit = '216172790705218409';
    const moltenUnit = '216172782115283819';

    // 1) Public-beta lock_id + posx/posy/posz take priority when both new and legacy fields coexist, keeping target_id/pos fallback
    const pbDetails = createRecoveredBattleEventDetails({
      kind: 'CSSkillStart',
      data: {
        unit_id: heroUnit,
        skill: {
          skill_id: 10900201, index: 0, segment: 0,
          lock_id: moltenUnit, target_id: rolladilloUnit,
          posx: 12292, posy: 23047, posz: 17998, pos: { x: 1, y: 2, z: 3 },
          angle: -6400,
        },
        verify_info: { battle_index: '101', related_index: '0', source_type: 0 },
      },
    });
    expect(pbDetails.skillMeta).toEqual({
      index: 0, segment: 0, lockTargetId: moltenUnit,
      position: { x: 12292, y: 23047, z: 17998 }, angle: -6400,
    });

    const zeroLockFallback = createRecoveredBattleEventDetails({
      kind: 'SyncSSkillStart',
      data: {
        unit_id: heroUnit,
        skill: { skill_id: 10900201, index: 0, segment: 0, lock_id: 0, target_id: rolladilloUnit, pos: { x: 1, y: 2, z: 3 } },
      },
    });
    expect(zeroLockFallback.skillMeta).toEqual({
      index: 0, segment: 0, lockTargetId: rolladilloUnit, position: { x: 1, y: 2, z: 3 }, angle: null,
    });

    // 2) Joint-strike cast locking moltenUnit while selected target is rolladilloUnit -> explicit target-mismatch
    const baseLog = {
      roster: [{ kind: 'hero', configurationId: 109002, unitId: heroUnit, slot: 1 }],
      skillNames: new Map([[10900226, '星结合击']]),
      battle: { captureMs: 12000 },
      pauseWindows: [],
      targets: [
        { unitId: rolladilloUnit, name: '滚地犰' },
        { unitId: moltenUnit, name: '熔岩犰' },
      ],
      recoveredAbyss: {
        enemies: [
          { unitId: rolladilloUnit, enemyId: 310055, name: '滚地犰', appearanceMs: 7489, targetAvailableAtMs: 7489 },
          { unitId: moltenUnit, enemyId: 310057, name: '熔岩犰', appearanceMs: 103387, targetAvailableAtMs: 103387 },
        ],
      },
      source: { dataBuild: catalog.dataBuild },
      events: [
        {
          sequence: 1, axisMs: 1000, timeMs: 1000, sourceLine: 1, type: 'cast-start', timeSource: 'skill-clock',
          attackerId: heroUnit, skillId: 10900226,
          skillMeta: { index: 0, segment: 0, lockTargetId: moltenUnit, position: { x: 10, y: 20, z: 30 }, angle: 0 },
          verifyInfo: { battleIndex: '201', relatedIndex: null, sourceType: 0, sourceId: 1 },
          payload: { skill: { index: 0, segment: 0, lock_id: moltenUnit }, verify_info: { battle_index: '201', source_type: 0 } },
        },
        {
          sequence: 2, axisMs: 2500, timeMs: 2500, sourceLine: 2, type: 'cast-stop', timeSource: 'skill-clock',
          attackerId: heroUnit, skillId: 10900226,
          verifyInfo: { battleIndex: null, relatedIndex: '201', sourceType: null, sourceId: null },
          payload: { verify_info: { related_index: '201' } },
        },
      ],
    };

    const mismatchAxis = createCnRecoveredBattleAxis(baseLog, catalog, 'lock-mismatch');
    const mismatchBlock = mismatchAxis.replay.blocks.find(b => b.id === 'log-cast-1');
    expect(mismatchBlock.provenance).toMatchObject({
      lockTargetId: moltenUnit,
      lockTargetSource: 'skill.lock_id',
      targetMatchStatus: 'target-mismatch',
      lockTarget: { unitId: moltenUnit, enemyId: 310057, name: '熔岩犰', appearanceMs: 103387 },
    });
    expect(mismatchBlock.jointStrikeDiagnosis).toMatchObject({
      status: 'target-mismatch',
      targetMismatch: true,
      selectedTargetId: rolladilloUnit,
      selectedTargetEnemyId: 310055,
      lockTargetId: moltenUnit,
      lockTargetEnemyId: 310057,
    });
    expect(mismatchAxis.replay.targetLockSummary.mismatchedBlockIds).toEqual(['log-cast-1']);

    // 3) Same selected target (moltenUnit) with NO toughness record and NO CSComboStart -> threshold pending
    const pendingNoComboAxis = createCnRecoveredBattleAxis(baseLog, catalog, 'lock-matched-pending-no-combo', new Map(), {
      selectedTargetUnitId: moltenUnit,
    });
    const pendingNoComboBlock = pendingNoComboAxis.replay.blocks.find(b => b.id === 'log-cast-1');
    expect(pendingNoComboBlock.provenance.targetMatchStatus).toBe('matched');
    expect(pendingNoComboBlock.jointStrikeDiagnosis).toMatchObject({
      status: 'joint-strike-threshold-pending',
      windowEvidenceSource: 'insufficient-log-threshold-evidence',
      targetMismatch: false,
      selectedTargetId: moltenUnit,
      lockTargetId: moltenUnit,
      comboStartObserved: false,
      comboRequestHasTarget: false,
    });
    expect(pendingNoComboBlock.observationEvidence.evidenceGaps).toContain('joint-strike-threshold-evidence-pending');
    expect(pendingNoComboAxis.replay.targetLockSummary.mismatchedBlockIds).toEqual([]);

    // 4) Same selected target WITH recent targetless CSComboStart { payload: {} } and NO toughness record:
    // MUST NOT falsely claim window opened; only records combo request observed and keeps status pending.
    const emptyComboAxis = createCnRecoveredBattleAxis({
      ...baseLog,
      events: [
        { sequence: 0, axisMs: 900, timeMs: 900, sourceLine: 0, type: 'combo-start', payload: {} },
        ...baseLog.events,
      ],
    }, catalog, 'lock-matched-empty-combo', new Map(), { selectedTargetUnitId: moltenUnit });
    const emptyComboBlock = emptyComboAxis.replay.blocks.find(b => b.id === 'log-cast-1');
    expect(emptyComboBlock.jointStrikeDiagnosis).toMatchObject({
      status: 'joint-strike-threshold-pending',
      windowEvidenceSource: 'insufficient-log-threshold-evidence',
      targetMismatch: false,
      comboStartObserved: true,
      comboRequestHasTarget: false,
      comboStartMs: 900,
    });
    expect(emptyComboBlock.observationEvidence.evidenceGaps).toContain('joint-strike-threshold-evidence-pending');

    // 5) Same-target toughness state='none' & point>0 WITH recent empty CSComboStart {} -> STILL threshold-pending
    // (cnWeakBreakRuntime only opens under state==='none' && point>0 when a threshold/timer is active,
    // which the log cannot prove from raw state='none' + targetless CSComboStart {} alone).
    const sameTargetNonePendingAxis = createCnRecoveredBattleAxis({
      ...baseLog,
      events: [
        { sequence: 0, axisMs: 850, timeMs: 850, sourceLine: 0, type: 'toughness', targetId: moltenUnit, after: 611, toughnessMax: 1000, state: 'none' },
        { sequence: 0, axisMs: 900, timeMs: 900, sourceLine: 0, type: 'combo-start', payload: {} },
        ...baseLog.events,
      ],
    }, catalog, 'lock-matched-same-target-none', new Map(), { selectedTargetUnitId: moltenUnit });
    const nonePendingBlock = sameTargetNonePendingAxis.replay.blocks.find(b => b.id === 'log-cast-1');
    expect(nonePendingBlock.jointStrikeDiagnosis).toMatchObject({
      status: 'joint-strike-threshold-pending',
      windowEvidenceSource: 'same-target-toughness-none-requires-threshold-timer',
      targetToughnessStateAtCast: 'none',
      targetToughnessRatioAtCast: 0.611,
      comboStartObserved: true,
      comboRequestHasTarget: false,
    });
    expect(nonePendingBlock.observationEvidence.evidenceGaps).toContain('joint-strike-threshold-evidence-pending');

    // 6) Same-target toughness state='little-breaking' / 'breaking' -> cnWeakBreakRuntime closes joint-strike window -> NOT opened
    const sameTargetLittleBreakingAxis = createCnRecoveredBattleAxis({
      ...baseLog,
      events: [
        { sequence: 0, axisMs: 900, timeMs: 900, sourceLine: 0, type: 'toughness', targetId: moltenUnit, after: 200, toughnessMax: 1000, state: 'little-breaking' },
        ...baseLog.events,
      ],
    }, catalog, 'lock-matched-same-target-little-breaking', new Map(), { selectedTargetUnitId: moltenUnit });
    expect(sameTargetLittleBreakingAxis.replay.blocks.find(b => b.id === 'log-cast-1').jointStrikeDiagnosis).toMatchObject({
      status: 'joint-strike-window-not-opened',
      windowEvidenceSource: 'same-target-toughness-closed-state',
      targetToughnessStateAtCast: 'little-breaking',
    });

    const sameTargetBreakingAxis = createCnRecoveredBattleAxis({
      ...baseLog,
      events: [
        { sequence: 0, axisMs: 900, timeMs: 900, sourceLine: 0, type: 'toughness', targetId: moltenUnit, after: 0, toughnessMax: 1000, state: 'breaking' },
        ...baseLog.events,
      ],
    }, catalog, 'lock-matched-same-target-breaking', new Map(), { selectedTargetUnitId: moltenUnit });
    expect(sameTargetBreakingAxis.replay.blocks.find(b => b.id === 'log-cast-1').jointStrikeDiagnosis).toMatchObject({
      status: 'joint-strike-window-not-opened',
      windowEvidenceSource: 'same-target-toughness-closed-state',
      targetToughnessStateAtCast: 'breaking',
    });
  });

  it('produces fact-grounded structured skillLabel tags for unnamed pet and external casts (N6)', () => {
    const heroUnit = '1001', petUnit = '2001', summonUnit = '3001';
    const catalog = {
      sourceSnapshotId: 'test',
      characters: [{
        characterId: 101008,
        name: '佩佩',
        actions: [{ skillId: 10100801, controlId: 1, actionKind: 'normal-attack', standardName: '普攻' }],
      }],
    };
    const log = {
      roster: [
        { kind: 'hero', unitId: heroUnit, configurationId: 101008, slot: 1, name: '佩佩' },
        { kind: 'pet', unitId: petUnit, configurationId: 500467, ownerUnitId: heroUnit, name: '丝绒' },
      ],
      initialControlId: heroUnit,
      pauseWindows: [],
      battle: { name: '技能标签测试', captureMs: 5000, pauseDurationMs: 0 },
      source: { dataBuild: '3217420' },
      skillNames: new Map(),
      events: [
        { sequence: 1, axisMs: 100, timeMs: 100, sourceLine: 1, type: 'cast-start', attackerId: heroUnit, skillId: 10100801, payload: { skill: {} } },
        { sequence: 2, axisMs: 200, timeMs: 200, sourceLine: 2, type: 'cast-stop', attackerId: heroUnit, skillId: 10100801, payload: {} },
        { sequence: 3, axisMs: 300, timeMs: 300, sourceLine: 3, type: 'cast-start', attackerId: petUnit, skillId: 510999, payload: { skill: {} } },
        { sequence: 4, axisMs: 500, timeMs: 500, sourceLine: 4, type: 'cast-start', attackerId: heroUnit, skillId: 999777, payload: { skill: {} } },
        { sequence: 5, axisMs: 600, timeMs: 600, sourceLine: 5, type: 'summon-create', attackerId: heroUnit, targetId: summonUnit, payload: {} },
        { sequence: 6, axisMs: 700, timeMs: 700, sourceLine: 6, type: 'cast-start', attackerId: summonUnit, skillId: 888666, payload: { skill: {} } },
      ],
    };

    const draft = createCnRecoveredBattleAxis(log, catalog, 'n6-skill-label');
    const heroBlock = draft.replay.blocks.find(b => b.skillId === 10100801);
    const petBlock = draft.replay.blocks.find(b => b.skillId === 510999);
    const unknownHeroBlock = draft.replay.blocks.find(b => b.skillId === 999777);
    const summonBlock = draft.replay.blocks.find(b => b.skillId === 888666);

    expect(heroBlock.skillLabel).toEqual({ name: '普攻', skillId: 10100801 });
    expect(petBlock.skillLabel).toEqual({ category: '奇波轨', skillId: 510999 });
    expect(petBlock.skillLabel.name).toBeUndefined();
    expect(unknownHeroBlock.skillLabel).toEqual({ category: '未命名技能', skillId: 999777 });
    expect(unknownHeroBlock.skillLabel.name).toBeUndefined();
    expect(summonBlock.skillLabel).toEqual({ name: '召唤物施放', category: '召唤物', skillId: 888666 });
  });
});
