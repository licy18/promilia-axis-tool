import { describe, expect, it } from 'vitest';
import { parseCnOfficialBattleLog, summarizeCnOfficialBattleLog } from '../../domain/cnOfficialBattleLog';
import { summarizeCnRecoveredBattleReport } from '../../domain/cnRecoveredBattleReport';
import { alignCnRecoveredCalculationActions, createCnRecoveredBattleAxis, projectCnRecoveredActionBlocks } from '../../domain/cnRecoveredBattleAxis';
import { createRecoveredSkillLabel, describeRecoveredEvent, summarizeRecoveredEvent } from '../../domain/cnRecoveredBattleEvents';

it('restores one held input for a source-linked charging release', () => {
  const skillId = 11200210, attackerId = '31';
  const start = (sequence, axisMs, index, battleIndex, related, sourceType = related && related !== '0' ? 1 : 0) => ({
    sequence, axisMs, protocolMs: axisMs, type: 'cast-start', skillId, attackerId,
    payload: { skill: { index }, verify_info: { battle_index: battleIndex, related_index: related, source_type: sourceType } },
  });
  const stop = (sequence, axisMs, related) => ({
    sequence, axisMs, protocolMs: axisMs, type: 'cast-stop', skillId, attackerId,
    payload: { verify_info: { related_index: related } },
  });
  const hero = { characterId: 112002, name: '艾妮丝', actions: [{
    skillId, controlId: skillId, inputType: 2, actionKind: 'charged-attack', standardName: '重击', planningDurationFrames: 30,
  }] };
  const catalog = { sourceSnapshotId: 'test', characters: [hero] };
  const log = { roster: [{ kind: 'hero', configurationId: 112002, unitId: attackerId }],
    events: [start(1, 11711, 3, '1001', '1000', 1), stop(2, 11808, '1001'), start(3, 11810, 2, '1002', '1001'),
      stop(4, 12141, '1002'), start(5, 30000, 3, '1003', '0'), stop(6, 30500, '1003'),
      start(7, 30502, 2, '1004', '9999')], skillNames: new Map(), battle: { captureMs: 40000 },
    pauseWindows: [], source: { dataBuild: '3217420' },
  };
  const programs = new Map([[112002, new Map([[skillId, [{ controlId: skillId, formIndex: 3, instructions: [{
    behaviorType: 'ConfigEventBridgeBehaviorData', fields: { bridge: { rawValue: 4 }, skillId, skillIndex: 2,
      baseOnInput: false, inputToIndex: false, elementList: [] },
  }] }]]])]]);
  const restored = createCnRecoveredBattleAxis(log, catalog, 'charge-test', programs);
  expect(restored.actions.map(({ id, chargeDurationMs }) => [id, chargeDurationMs ?? null])).toEqual([
    ['log-cast-1', 100], ['log-cast-5', null],
  ]);
  expect(restored.replay.blocks.find(block => block.eventSequence === 3)).toMatchObject({
    editable: false, chargeReleaseOf: 'log-cast-1', stopSequence: 4,
  });
  expect(restored.replay.blocks.find(block => block.eventSequence === 7)).toMatchObject({
    editable: false,
    provenance: { kind: 'unverified-connect-cast', relatedIndex: '9999', parentBlockId: null },
    observationEvidence: { evidenceGaps: expect.arrayContaining(['missing-parent-cast-for-connect-source']) },
  });
});

it('uses the recorded slot replacement as the held input and keeps its native normal return read-only', () => {
  const attackerId = '31', characterId = 101008, normalId = 10100801, heavyId = 10100810, heldId = 10100842;
  const start = (sequence, axisMs, skillId, battleIndex, relatedIndex = 0) => ({
    sequence, axisMs, type: 'cast-start', skillId, attackerId,
    payload: { skill: { index: 0 }, verify_info: { battle_index: battleIndex, related_index: relatedIndex,
      source_type: relatedIndex ? 1 : 0 } },
  });
  const log = { roster: [{ kind: 'hero', configurationId: characterId, unitId: attackerId }],
    events: [start(1, 20817, heldId, '1001'),
      { sequence: 2, axisMs: 20935, type: 'cast-stop', skillId: heldId, attackerId,
        payload: { verify_info: { related_index: '1001' } } },
      start(3, 20939, normalId, '1002', '1001'), start(4, 20947, 10100813, '1003')],
    skillNames: new Map(), battle: { captureMs: 40000 }, pauseWindows: [], source: { dataBuild: '3217420' },
  };
  const catalog = { sourceSnapshotId: 'test', characters: [{ characterId, name: '佩佩',
    normalChain: { entrySkillId: normalId, normalSkillIds: [normalId] },
    actions: [[normalId, 1, 'normal-attack'], [heavyId, 2, 'charged-attack'], [10100813, 4, 'ultimate']]
      .map(([skillId, inputType, actionKind]) => ({ skillId, inputType, actionKind, controlId: skillId, planningDurationFrames: 30 })),
  }] };
  const programs = new Map([[characterId, new Map([[heldId, [{ controlId: heldId, formIndex: 0, instructions: [{
    behaviorType: 'ConfigEventBridgeBehaviorData', fields: { bridge: { rawValue: 4 }, skillId: normalId, skillIndex: 0,
      baseOnInput: false, inputToIndex: false, elementList: [] },
  }] }]]])]]);
  const restored = createCnRecoveredBattleAxis(log, catalog, 'slot-replacement', programs);
  expect(restored.actions.map(({ skillId, startMs, chargeDurationMs }) => [skillId, startMs, chargeDurationMs])).toEqual([
    [heavyId, 20817, 120], [10100813, 20947, undefined],
  ]);
  expect(restored.replay.blocks.find(block => block.eventSequence === 3)).toMatchObject({
    editable: false, actionKind: 'normal-attack', chargeReleaseOf: 'log-cast-1',
  });
  const aligned = alignCnRecoveredCalculationActions(restored.actions, restored.replay);
  expect(aligned.map(({ startMs, chargeDurationMs }) => [startMs, chargeDurationMs])).toEqual([[20820, 120], [20960, undefined]]);
});

const header = {
  kind: 'cn-official-battle-log', schemaVersion: 1, observationMs: 10_000,
  source: { region: 'cn', channel: 'official-server', dataBuild: '3371141', encounterId: 'contract-test' },
  target: { enemyId: 400069, hpBars: [40, 60], initialBarIndex: 0 },
};
const events = [
  { timeMs: 100, sequence: 1, type: 'damage', barIndex: 0, hpBefore: 40, hpAfter: 0, hpDamage: 40 },
  { timeMs: 100, sequence: 2, type: 'hp-bar', fromIndex: 0, toIndex: 1, remainingHp: 60 },
  { timeMs: 120, sequence: 3, type: 'toughness', before: 90, after: 0 },
  { timeMs: 120, sequence: 4, type: 'break-state', state: 'breaking' },
  { timeMs: 8000, sequence: 5, type: 'damage', barIndex: 1, hpBefore: 60, hpAfter: 0, hpDamage: 60 },
];

describe('CN official log import contract', () => {
  it('preserves the ordered observed events and keeps the timing window half open', () => {
    const log = parseCnOfficialBattleLog([header, ...events].map(row => JSON.stringify(row)).join('\n'), { jsonLines: true });
    expect(log.events.map(row => row.sequence)).toEqual([1, 2, 3, 4, 5]);
    expect(summarizeCnOfficialBattleLog(log, 8000)).toEqual({
      hpDamage: 40, dps: 5, toughnessDamage: 90, firstBreakMs: 120, firstLethalMs: 8000,
    });
    expect(summarizeCnOfficialBattleLog(log).dps).toBe(10);
  });

  it('does not infer defeat from draining an intermediate bar or absent HP evidence', () => {
    const log = parseCnOfficialBattleLog(JSON.stringify({ ...header, events: events.slice(0, 4) }));
    expect(summarizeCnOfficialBattleLog(log).firstLethalMs).toBeNull();
    expect(summarizeCnOfficialBattleLog(log, 12_000).dps).toBeNull();
  });

  it('rejects contradictory applied damage, out-of-order receipts, and private-server source declarations', () => {
    const read = input => parseCnOfficialBattleLog(JSON.stringify(input));
    expect(() => read({ ...header, events: [{ ...events[0], hpDamage: 50 }] })).toThrow('结算回执');
    expect(() => read({ ...header, events: [events[0], { ...events[1], sequence: 1 }] })).toThrow('回执顺序');
    expect(() => read({ ...header, source: { ...header.source, channel: 'private-server' }, events }))
      .toThrow('官方服务器来源');
  });
});

describe('CN recovered server capture report', () => {
  const enemy = '100000000000000001';
  const secondEnemy = '100000000000000002';
  const hero = '100000000000000003';
  const receipt = (line, kind, data) => ({ kind, captureOffsetMs: line * 10.5, source: { line, direction: 's2c' }, data });
  const hit = (line, tar_id, hp_change, direction = 's2c') => ({
    kind: 'hurt_info', captureOffsetMs: line * 10.5, source: { line, direction, entryIndex: 0 },
    expanded: { from_id: hero, tar_id, hp_change, cur_hp: 0, real_damage: -9999 },
  });
  const report = {
    format: 'promilia-battle-recovery', schemaVersion: 1, complete: false,
    battle: { dungeonId: 123, stageId: 456, serverClearanceTimeMs: 60, captureStartToFinishMs: 105.5,
      finishEvidence: { direction: 's2c' }, serverResultRaw: { dungeon_player_num: 1, clearance_time: 60 } },
    staticConfigurationReference: { clientBuild: '3371141', captureClientBuildVerified: false },
    configurationSnapshot: { participants: [
      { kind: 'hero', unitId: hero, name: '角色' },
      { kind: 'enemy', unitId: enemy, name: '目标', appearanceSnapshots: [
        { source: { direction: 's2c' }, data: { mon_base_data: { info: { uuid: enemy, phase: 0 } } } },
      ] },
      { kind: 'enemy', unitId: secondEnemy, name: '目标' },
    ] },
    timeline: [
      hit(1, enemy, -40),
      receipt(2, 'SCObjBattlePhaseInfoSync', { infos: [{ uuid: enemy, phase: 1, max_hp: 60 }] }),
      receipt(3, 'SCFightBreak', { infos: [{ tarId: enemy, val: { val: 0, max_val: 90, weak_state: 1 } }] }),
      hit(4, enemy, -30, 'c2s'),
      hit(5, hero, -15),
      hit(6, secondEnemy, -20),
      receipt(7, 'SCObjBattleInfoSync', { infos: [{ uuid: secondEnemy, hp: 0, alive_state: 1 }] }),
      receipt(8, 'SCPlayerDmgInfoSync', { info: [{ sum_dmg: 60 }] }),
    ],
  };
  const read = value => parseCnOfficialBattleLog(JSON.stringify(value));

  it('uses only server-confirmed enemy HP loss and the server clearance duration', () => {
    const log = read(report);
    expect(log.source).toEqual({ complete: false, dataBuild: null, referenceBuild: '3371141' });
    expect(log.battle).toMatchObject({ clearMs: 60, captureMs: 105.5, serverDamage: 60 });
    expect(summarizeCnRecoveredBattleReport(log)).toMatchObject({
      hpDamage: 60, averageDps: 1000, confirmed: 3, unconfirmed: 1, damageMatchesServer: true, defeated: 1,
    });
    expect(log.events[3]).toMatchObject({ type: 'unconfirmed-damage', hpDamage: null, reportedHpChange: -30 });
  });

  it('isolates same-template targets and uses explicit phase and death receipts', () => {
    const log = read(report);
    expect(log.events[1]).toMatchObject({ type: 'hp-bar', targetId: enemy, fromIndex: 0, toIndex: 1,
      maxHp: 60, sourceLine: 2, entryIndex: 0 });
    expect(summarizeCnRecoveredBattleReport(log, enemy)).toMatchObject({
      hpDamage: 40, firstBreakMs: 31.5, firstLethalMs: null, defeated: 0, phaseChanges: 1, averageDps: null,
    });
    expect(summarizeCnRecoveredBattleReport(log, secondEnemy)).toMatchObject({
      hpDamage: 20, firstBreakMs: null, firstLethalMs: 73.5, defeated: 1, phaseChanges: 0,
    });
  });

  it('rejects duplicate hit receipts and reports a differing server total', () => {
    expect(() => read({ ...report, timeline: [report.timeline[0], ...report.timeline] })).toThrow('重复的伤害记录');
    const log = read({ ...report, timeline: [...report.timeline.slice(0, -1),
      receipt(8, 'SCPlayerDmgInfoSync', { info: [{ sum_dmg: 61 }] })] });
    expect(summarizeCnRecoveredBattleReport(log).damageMatchesServer).toBe(false);
  });

  it('retains campaign pauses on the elapsed axis and imports editable casts and switching evidence', () => {
    const nextHero = '100000000000000004';
    const battle = { ...report.battle, serverStartTimeMs: 1000 };
    const pause = (line, sync_time_ms, now_ms, total_paused_ms, paused) => receipt(line, 'SCPausableClockSync', {
      name: 'campaign', sync_time_ms, now_ms, total_paused_ms, paused,
    });
    const cast = (line, owner, skill, at) => ({ kind: 'CSSkillStart', captureOffsetMs: at - 990,
      source: { line, direction: 'c2s' }, data: { unit_id: owner, skill: { skill_id: skill, begin_time: at } } });
    const stop = { kind: 'CSSkillStop', captureOffsetMs: 130, source: { line: 2, direction: 'c2s' },
      data: { unit_id: hero, skill_id: 101, op_time: 1120 } };
    const switchInput = { kind: 'CSSwitchGroupControl', captureOffsetMs: 425, source: { line: 7, direction: 'c2s' },
      data: { control: nextHero } };
    const buff = { kind: 'element_info', captureOffsetMs: 480.5, packetBaseTimeMs: 1480,
      source: { line: 9, direction: 'c2s', entryIndex: 1 },
      expanded: { op: 7, tar_id: secondEnemy, uniqueId: '100000000000000005',
        buff: { cfg_id: 77, from_type: 1, from_params: 201, layer: 3 } }, raw: { op: 7, uniqueId: 2 } };
    const team = [
      { kind: 'hero', unitId: hero, configurationId: 11, slot: 1 },
      { kind: 'hero', unitId: nextHero, configurationId: 22, slot: 2 },
    ];
    const firstCast = cast(1, hero, 101, 1100);
    const serverEcho = { ...firstCast, kind: 'SyncSSkillStart', source: { line: 1, direction: 's2c' } };
    const log = read({ ...report, battle,
      configurationSnapshot: { selectedFormation: { control: hero }, participants: [...team, ...report.configurationSnapshot.participants.slice(1)] },
      timeline: [firstCast, serverEcho, stop, pause(3, 1200, 1200, 0, true),
        pause(4, 1200, 1200, 0, true), pause(5, 1400, 1200, 200, true), pause(6, 1400, 1200, 200, false),
        switchInput, cast(8, nextHero, 201, 1460), buff, cast(10, nextHero, 999, 1500)] });
    expect(log.pauseWindows).toEqual([{ startMs: 200, endMs: 400, startLine: 3, endLine: 6 }]);
    expect(log.battle.pauseDurationMs).toBe(200);
    expect(log.events.find(row => row.type === 'buff')).toMatchObject({
      axisMs: 480, timeSource: 'packet-clock', label: '组合', skillId: 201,
      instanceId: '100000000000000005', compressedPayload: { op: 7, uniqueId: 2 },
    });
    const catalog = { sourceSnapshotId: 'test', characters: [11, 22].map((characterId, index) => ({ characterId,
      name: String(characterId), actions: [{ skillId: (index + 1) * 100 + 1, controlId: 1, name: '参考技',
        standardName: '星鸣技', actionKind: 'star-skill', planningDurationFrames: 30 }],
    })) };
    const draft = createCnRecoveredBattleAxis(log, catalog, 'test');
    expect(draft.actions.map(row => [row.type, row.startMs])).toEqual([['skill', 100], ['switch', 425], ['skill', 460]]);
    expect(draft.replay).toMatchObject({ editableCastCount: 2, switchCount: 1, readOnlyCastCount: 1 });
    const first = draft.actions[0];
    const blocks = projectCnRecoveredActionBlocks([{ ...first, inputSkillId: first.skillId, startMs: 140 }], draft.replay);
    expect(blocks[0]).toMatchObject({ startMs: 140, originalStartMs: 100, durationMs: 20 });
    expect(blocks[1]).toMatchObject({ startMs: 500, durationMs: 0, sourceTriggeredFragment: true });
  });

  it('formats recovered event timestamps to 3 decimals (N4) and avoids bare fallback ids (N6)', () => {
    const buffEvent = {
      type: 'buff',
      direction: 's2c',
      nativeKind: 'element_info',
      sourceLine: 15,
      entryIndex: 0,
      timeMs: 16519.999999999996,
      axisMs: 16520,
      timeSource: 'packet-clock',
      protocolMs: 916520,
      attackerId: '101',
      targetId: '201',
      label: '添加',
      buffId: 51010101,
      skillId: 999888,
      payload: { buff: { layer: 2 }, rawFloat: 16519.999999999996 },
    };
    const fields = Object.fromEntries(describeRecoveredEvent(buffEvent, new Map([['101', '佩佩'], ['201', '木桩']])));
    expect(fields['到包时间']).toBe('16.520 秒');
    expect(fields['轴上时间']).toBe('16.520 秒 · 包内时刻');
    expect(fields['技能']).toBe('未命名技能 #999888');
    expect(summarizeRecoveredEvent(buffEvent)).toContain('未命名技能 #999888');
    expect(buffEvent.payload.rawFloat).toBe(16519.999999999996);
    expect(createRecoveredSkillLabel({ category: '奇波轨', skillId: 510101 })).toEqual({
      category: '奇波轨',
      skillId: 510101,
    });
  });
});
