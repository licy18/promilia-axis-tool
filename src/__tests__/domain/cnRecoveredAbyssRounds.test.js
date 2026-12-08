import { afterEach, expect, it, vi } from 'vitest';
import { alignCnRecoveredCalculationActions } from '../../domain/cnRecoveredBattleAxis';
import { parseCnWorkbenchBattleReport } from '../../domain/cnRecoveredAbyssRounds';
import { compileCnObservedBattleProperties } from '../../domain/cnObservedBattleProperties';
import { selectCnObservedAbyssContacts } from '../../domain/cnObservedAbyssDamage';
import { createEffectRuntimeTimeline, resolveActiveEffectsAt } from '../../simulation/runtime/effectRuntimeTimeline';
import publicPlanningCatalog from '../../data/cn3217420PlanningCatalog.json';
import publicCultivationCatalog from '../../data/cn3217420CultivationCatalog.json';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const catalog = { sourceSnapshotId: 'cn-pc-3217420-planning', characters: [{ characterId: 101010, name: '涂山小玉' }] };

it('uses round-local appearance receipts when the same entity IDs identify different Abyss enemies', () => {
  const timeline = [];
  const append = (kind, data, expanded) => timeline.push({
    kind, data, expanded, source: { line: timeline.length + 1, direction: expanded ? 'c2s' : 's2c' },
    captureOffsetMs: 40 * timeline.length,
  });
  const room = (mainPack, mainHp, addPack, addHp) => {
    append('SceneModeChange', { mode: 16 });
    append('SCHeroAttrInfoSync', { heros: [{ hero_guid: '30', hero_conf_id: 101010, type: 30 }] });
    const units = [[mainPack, mainHp, 9500], ...Array.from({ length: 4 }, () => [addPack, addHp, 5500])];
    append('SCBatchObjAppear', { obj: units.map(([enemy_pack, max_hp, max_val], index) => ({
      lv: 65, obj: { obj_id: 1500006, obj_data: [{ obj_index: index, cli_battle_data: {
        mon_base_data: { enemy_pack, break_info: { max_val }, info: { uuid: String(index + 1), max_hp, phase: 0 } },
      } }] },
    })) });
    for (const [index] of units.entries()) append('element_info', null, {
      op: 1, tar_id: String(index + 1), buff: { cfg_id: 17001102 },
    });
  };
  room(20001022, 199098, 20000001, 61234);
  room(20001009, 192908, 20000204, 63333);
  const report = { schemaVersion: 1, recording: { id: 'test', startOffset: 1, endOffset: 2 },
    battle: { mode: 'recording' }, configurationSnapshot: { participants: [] }, timeline };
  const log = parseCnWorkbenchBattleReport(report, catalog);
  expect(log.abyssRounds.map(round => ({
    room: round.recoveredAbyss.room.roomId, target: round.targets.find(target => target.unitId === '1'),
  }))).toEqual([
    { room: 34850, target: { unitId: '1', name: '烈豹', level: 65, maxHp: 199098 } },
    { room: 34860, target: { unitId: '1', name: '风剪鹰', level: 65, maxHp: 192908 } },
  ]);
  timeline.at(-1).expanded.buff.cfg_id = 1;
  expect(parseCnWorkbenchBattleReport(report, catalog).abyssRounds).toBeUndefined();
});

it('keeps logged cast, switch and entry in packet order even when they share a rounded tick', () => {
  const actions = [
    { id: 'entry', type: 'skill', startMs: 25244 },
    { id: 'switch', type: 'switch', startMs: 25246 },
    { id: 'outgoing', type: 'skill', startMs: 25239 },
    { id: 'later', type: 'skill', startMs: 25601 },
  ];
  const replay = { blocks: actions.map((row, index) => ({ ...row, eventSequence: [3, 2, 1, 4][index] })) };
  const ordered = alignCnRecoveredCalculationActions(actions, replay);
  expect(ordered.map(row => [row.id, row.startMs, row.recoveredInputTiming.originalStartMs])).toEqual([
    ['outgoing', 25240, 25239], ['switch', 25260, 25246], ['entry', 25280, 25244], ['later', 25600, 25601],
  ]);
  expect(actions[1].startMs).toBe(25246);
});

it('settles the recorded team property and target defense on the same shared timeline and removes exactly the reported instance', () => {
  const source = { actorId: 'actor-199008', skills: { 1901280: 1 } };
  function row(sequence, targetId, instanceId, buffId, op, skillId = null) {
    return { type: 'buff', targetId, attackerId: '30', instanceId, buffId, axisMs: sequence * 20, sequence,
      sourceLine: sequence + 100, skillId, payload: { op, buff: { source_id: '30', layer: 1 } } };
  }
  const properties = compileCnObservedBattleProperties({
    sourceSnapshotId: catalog.sourceSnapshotId, target: { unitId: '40' },
    units: { '30': source, '31': { actorId: 'actor-101010' } },
    events: [row(1, '31', '100', 19012804, 1, 1901280), row(2, '40', '100', 101008219, 1),
      row(3, '31', '100', null, 2)],
  });
  const scenario = { time: { fps: 60, durationMs: 100 }, actors: [{id:'actor-101010'}, source],
    enemy: { id: 'target' }, cnObservedPropertyEffects: properties };
  const timeline = createEffectRuntimeTimeline({ scenario });
  expect(properties.pending).toEqual([]);
  expect(resolveActiveEffectsAt(timeline, 50, { targetKind: 'actor', targetId: 'actor-101010', calculatorOnly: true })
    .flatMap(effect => effect.modifiers)).toMatchObject([{ attributeId: 21, valueRaw: 450 }]);
  expect(resolveActiveEffectsAt(timeline, 20, { targetKind: 'actor', targetId: 'actor-101010', calculatorOnly: true,
    settlingSourceSequencePath: [1, 0, 0] })).toEqual([]);
  expect(resolveActiveEffectsAt(timeline, 60, { targetKind: 'actor', targetId: 'actor-101010', calculatorOnly: true,
    settlingSourceSequencePath: [3, 0, 2] })).toHaveLength(1);
  expect(resolveActiveEffectsAt(timeline, 80, { targetKind: 'actor', targetId: 'actor-101010', calculatorOnly: true })).toEqual([]);
  expect(resolveActiveEffectsAt(timeline, 80, { targetKind: 'enemy', targetId: 'target', calculatorOnly: true })
    .flatMap(effect => effect.modifiers)).toMatchObject([{ attributeId: 3, valueRaw: -2000, bucket: 'dynamicPercent' }]);
});

const publicPropertyBounds = Object.fromEntries(publicCultivationCatalog.tables.battle_info.map(row => [row.attrVal, {
  ratio: row.isCalRatio === 1 ? 10000 : row.isCalRatio === 2 ? 1000 : 1,
  useMin: Boolean(row.useMininumValue), min: Number(row.minimumValue ?? 0),
  useMax: Boolean(row.useMaximumValue), max: Number(row.maximumValue ?? 0),
}]));

function makeFloat32Panel(entries, sourceSnapshotId = publicPlanningCatalog.sourceSnapshotId, precision = 'float32') {
  const f = Math.fround;
  const elementPropertyIds = { 0: 51, 1: 52, 2: 53, 3: 54, 4: 55, 5: 56, 6: 57, 7: 58, 8: 59, 9: 60 };
  const attributes = Object.entries(entries).map(([idText, spec]) => {
    const id = Number(idText);
    const { baseValue = 0, percent = 0, extraValue = 0 } = typeof spec === 'number' ? { baseValue: spec } : spec;
    const baseRaw = f(f(f(baseValue) * f(1 + f(percent))) + f(extraValue));
    const bound = precision === 'float32' ? publicPropertyBounds[id] : null;
    const ratio = bound?.ratio ?? 1;
    let effective = f(baseRaw / (id === 8 ? ratio : 1));
    if (bound?.useMin) effective = Math.max(effective, f(bound.min / ratio));
    if (bound?.useMax) effective = Math.min(effective, f(bound.max / ratio));
    return { id, baseValue, percent, extraValue, baseRawValue: baseRaw, effectiveValue: effective };
  });
  return {
    kind: 'captured-opening-panel',
    source: { kind: 'captured-opening-snapshot', sourceSnapshotId, line: 1 },
    ...(precision ? { propertyPrecision: precision, propertyBounds: publicPropertyBounds } : {}),
    attributes, elementPropertyIds,
  };
}

function makeContactEvent({ sequence, sourceLine, entryIndex = 0, targetId, attackerId, skillId = null, instanceId, elementId,
  hpDamage, hpAfter = 1000, criticalRollRaw = 9999, dmgIncId = sequence, hpLocked = false, originLine = sourceLine - 1 }) {
  return {
    type: 'damage', targetId, attackerId, skillId, axisMs: sequence * 20, sequence, sourceLine, entryIndex,
    hpDamage, hpAfter, hpLocked,
    damageElement: {
      instanceId, configurationId: elementId, criticalRollRaw,
      evidence: { damageElementConfigId: { observations: [{ source: { line: originLine } }] } },
    },
    payload: { is_break: false, real_damage: -hpDamage, ...(dmgIncId == null ? {} : { dmg_inc_id: dmgIncId }) },
  };
}

async function runObservedAudit({ characterId = 101010, heroPanel, extraActors = {}, companions = [], observedProperties, contacts }) {
  vi.stubEnv('MODE', 'cn-boss-public-beta');
  vi.resetModules();
  try {
    const [
      { normalizeCnPlanning },
      { loadCnCharacterRuntimeSource },
      { createCnObservedAbyssDamageInput, projectCnObservedAbyssDamageAudit },
      { createCanonicalHeadlessCombatCore },
    ] = await Promise.all([
      import('../../domain/cnPlanningDraft'),
      import('../../data/cnCharacterRuntimeSource'),
      import('../../domain/cnObservedAbyssDamage'),
      import('../../simulation/headless/canonicalHeadlessCombatCore'),
    ]);
    const actorPanels = { [characterId]: heroPanel, ...extraActors };
    const actorIds = Object.keys(actorPanels).map(Number);
    const sources = await Promise.all(actorIds.map(id => loadCnCharacterRuntimeSource(id, publicPlanningCatalog.sourceSnapshotId)));
    const baselinesByCharacter = {};
    const actors = {};
    for (const id of actorIds) {
      const panel = actorPanels[id];
      const val = attrId => panel.attributes.find(row => row.id === attrId)?.effectiveValue ?? 0;
      baselinesByCharacter[id] = {
        attack: Math.max(1, val(1)), actorDefense: Math.max(0, val(3)), actorMaxHp: Math.max(1, val(5) || 10000),
        mastery: Math.max(0, val(229)), breakValue: Math.max(1, val(230) || 100), skillBaseLevels: {}, skillLevel: 1,
        referenceCharacterLevel: 80, initialEnergy: 0, nativePanel: 0, nativeLoadout: 0, firstPassiveStartup: 0,
      };
      actors[id] = { skills: {}, effectSkills: {}, grade: 0, panel, referenceCharacterLevel: 80, levelSource: 'recorded' };
    }
    const options = {
      planning: normalizeCnPlanning({ mode: 'cn-current-source-planning', source: publicPlanningCatalog }),
      teamSlots: actorIds.map((id, index) => ({ characterId: id, slotId: `slot-${index + 1}` })),
      baselinesByCharacter,
      baseline: { targetEnemyPreset: { enemyId: 310052, packId: 310052, level: 68 } },
      observationMs: 2000,
      observedDamageContacts: contacts,
      recoveredAbyssCasts: {
        actors,
        companions,
        observedProperties,
        targetRestraint: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 },
      },
    };
    const input = createCnObservedAbyssDamageInput(options, sources);
    const core = createCanonicalHeadlessCombatCore({ gameData: input.gameData });
    const result = core.simulateForCnReport({ project: input.project, cnCombatContract: input.cnCombatContract });
    return projectCnObservedAbyssDamageAudit({ result, options, pending: input.pending });
  } finally {
    vi.unstubAllEnvs();
    vi.resetModules();
  }
}

it('enforces checkType=2 leaf-tag, active-cast skillTag, entity isolation and removal on observed battle properties', async () => {
  const pet0Panel = makeFloat32Panel({ 1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 58: 0, 59: 0, 107: 0, 229: 0, 230: 100 });
  const pet1Panel = makeFloat32Panel({ 1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 58: 0, 59: 0, 107: 0, 229: 0, 230: 100 });
  const heroPanel = makeFloat32Panel({ 1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 58: 0, 59: 0, 107: 0, 229: 0, 230: 100 });
  const buff = (sequence, targetId, instanceId, buffId, op, sourceId = targetId, skillId = null) => ({
    type: 'buff', targetId, attackerId: sourceId, instanceId, buffId, axisMs: sequence * 20, sequence,
    sourceLine: sequence * 10, skillId, payload: { op, buff: { source_id: sourceId, layer: 1 } },
  });
  const cast = (sequence, type, attackerId, skillId) => ({
    type, attackerId, skillId, axisMs: sequence * 20, sequence, sourceLine: sequence * 10, nativeKind: type === 'cast-start' ? 'CSSkillStart' : 'CSSkillStop',
  });
  const events = [
    // Pet 0 gets 510121301 (checkType=2, attr=21, tag=309, +10% dmg on tag-309 leaves only)
    buff(1, 'pet0', 'p510121', 510121301, 1, 'pet0', 5101213),
    // Pet 1 gets 510164205 (checkType=2, attr=1, dynamicPercent, active skillTag=14)
    buff(2, 'pet1', 'p510164', 510164205, 1, 'pet1', 5101642),
    // Pet 1 starts active skill 50093301 (skillTag=[14]), passive 5101642 ([21]) fires and must NOT overwrite curSkillId
    cast(3, 'cast-start', 'pet1', 50093301),
    cast(4, 'cast-start', 'pet1', 5101642),
    // Hits at seq 5..8:
    // seq 5: pet0 50802601 (has tag 309) -> boosted by 510121301
    // seq 6: pet0 500933000 (no tag 309) -> NOT boosted
    // seq 7: pet1 50802601 (has tag 309, different pet) -> NOT boosted by pet0's 510121301, boosted by pet1's 510164205 (active tag 14)
    // seq 8: pet1 500933000 while 50093301 active -> boosted by 510164205 (+20% ATK)
    cast(9, 'cast-stop', 'pet1', 50093301),
    cast(10, 'cast-start', 'pet1', 508011), // skillTag=[13] != 14
    // seq 11: pet1 500933000 while 508011 active -> NOT boosted by 510164205
    buff(12, 'pet0', 'p510121', null, 2, 'pet0'),
    buff(13, 'pet1', 'p510164', null, 2, 'pet1'),
    cast(14, 'cast-start', 'pet1', 50093301),
    // seq 15: pet0 50802601 after 510121301 removed -> NOT boosted
    // seq 16: pet1 500933000 after 510164205 removed -> NOT boosted
  ];
  const properties = compileCnObservedBattleProperties({
    sourceSnapshotId: publicPlanningCatalog.sourceSnapshotId,
    target: { unitId: 'enemy1' },
    units: {
      hero1: { actorId: 'actor-101010', panel: heroPanel, skills: {}, grade: 0 },
      pet0: { actorId: 'recorded-companion:0', panel: pet0Panel, skills: { 5101213: 1 }, grade: 0 },
      pet1: { actorId: 'recorded-companion:1', panel: pet1Panel, skills: { 5101642: 1 }, grade: 0 },
    },
    events,
  });
  expect(properties.pending).toEqual([]);
  expect(properties.seen).toEqual({ 510121301: 1, 510164205: 1 });
  expect(properties.observedCasts.map(c => [c.entityId, c.skillId, c.skillTags])).toEqual([
    ['recorded-companion:1', 50093301, [14]],
    ['recorded-companion:1', 508011, [13]],
    ['recorded-companion:1', 50093301, [14]],
  ]);

  const mkContact = (id, sequence, companionIndex, elementId, skillId) => ({
    id, sourceLine: sequence * 10, entryIndex: 0, timeMs: sequence * 20, sequence, hitOriginLine: sequence * 10 - 1,
    actorCharacterId: null, companionIndex, sourceKind: 'companion',
    sourceActorCharacterId: null, sourceCompanionIndex: companionIndex, sourceEntityKind: 'companion',
    skillId, elementId, criticalRollRaw: 9999, hpBefore: 50000, hpAfterReceipt: 49000, hpLocked: false,
    breakState: 'none', nativeInBreak: false, hpDamage: 100, realDamage: 100,
  });
  const audit = await runObservedAudit({
    heroPanel,
    companions: [
      { ownerCharacterId: 101010, entityId: 'recorded-companion:0', level: 80, skills: { 508026: 1, 50093301: 1 }, panel: pet0Panel },
      { ownerCharacterId: 101010, entityId: 'recorded-companion:1', level: 80, skills: { 508026: 1, 50093301: 1 }, panel: pet1Panel },
    ],
    observedProperties: properties,
    contacts: [
      mkContact('pet0-309-on', 5, 0, 50802601, 508026),
      mkContact('pet0-no309', 6, 0, 500933000, 50093301),
      mkContact('pet1-309-no-bleed-tag14-on', 7, 1, 50802601, 508026),
      mkContact('pet1-tag14-on', 8, 1, 500933000, 50093301),
      mkContact('pet1-tag13-off', 11, 1, 500933000, 50093301),
      mkContact('pet0-309-removed', 15, 0, 50802601, 508026),
      mkContact('pet1-tag14-removed', 16, 1, 500933000, 50093301),
    ],
  });
  expect(audit.pending).toEqual([]);
  const byId = Object.fromEntries(audit.rows.map(row => [row.id, row.calculatedDamage]));
  // 510121301 boosts tag-309 hit on pet0, stops after removal, does not boost non-309 hit
  expect(byId['pet0-309-on']).toBeGreaterThan(byId['pet0-309-removed']);
  // 510164205 boosts pet1 during tag-14 cast (even after passive 5101642), not during tag-13 cast, not after removal
  expect(byId['pet1-tag14-on']).toBeGreaterThan(byId['pet1-tag13-off']);
  expect(byId['pet1-tag13-off']).toBe(byId['pet1-tag14-removed']);
  expect(byId['pet0-no309']).toBe(byId['pet1-tag14-removed']);
  // Cross-pet isolation: pet1 gets only +20% ATK from 510164205, NOT pet0's 510121301 +15% dmgUp
  expect(Math.round(byId['pet1-309-no-bleed-tag14-on'] / byId['pet0-309-removed'] * 10)).toBe(12);
});

it('binds formula 119 (951) and 107205 (796/996/997) element layers and 407 consume counts with native provenance and window lifetime, rejecting hijacks, missing/conflicting sources, stale or ambiguous states', async () => {
  const heroPanel = makeFloat32Panel({ 1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 59: 0, 107: 0, 229: 0, 230: 100, 231: 0 });
  const allyPanel = makeFloat32Panel({ 1: 2000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 59: 0, 107: 0, 229: 0, 230: 100, 231: 0 });
  const petPanel = makeFloat32Panel({ 1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 59: 0, 107: 0, 229: 0, 230: 100, 231: 0 });
  const buff = (sequence, sourceLine, targetId, instanceId, buffId, op, layer, sourceId = '1001', attackerId = '1001', extra = {}) => {
    const { axisMs = sequence * 20, fromType, fromParams, skillIndex, verifySourceId, verifyRelatedIndex, verifyBattleIndex, sourceBehaviorId, parentUniqueId } = extra;
    const hasVerify = verifySourceId != null || verifyRelatedIndex != null || verifyBattleIndex != null;
    return {
      type: 'buff', targetId, attackerId, instanceId, buffId, axisMs, sequence, sourceLine,
      skillId: fromType === 1 ? fromParams : null,
      payload: {
        op,
        ...(parentUniqueId != null ? { parentUniqueId } : {}),
        buff: {
          source_id: sourceId, attacker_id: attackerId, layer,
          ...(fromType != null ? { from_type: fromType } : {}),
          ...(fromParams != null ? { from_params: fromParams } : {}),
          ...(skillIndex != null ? { skill_index: skillIndex } : {}),
          ...(sourceBehaviorId != null ? { source_behavior_id: sourceBehaviorId } : {}),
        },
        ...(hasVerify ? {
          verify_info: {
            ...(verifySourceId != null ? { source_id: verifySourceId, source_type: 2 } : {}),
            ...(verifyBattleIndex != null ? { battle_index: verifyBattleIndex } : {}),
            ...(verifyRelatedIndex != null ? { related_index: verifyRelatedIndex } : {}),
          },
        } : {}),
      },
    };
  };
  const s21 = { fromType: 1, fromParams: 10101021, skillIndex: 2 };
  const s26 = { fromType: 1, fromParams: 10101026, skillIndex: 2 };
  const s21Idx0 = { fromType: 1, fromParams: 10101021, skillIndex: 0 };
  const round = {
    combatants: [{ unitId: '1001', configurationId: 101010 }, { unitId: '1002', configurationId: 199008 }],
    companions: [{ unitId: '3001', configurationId: 500933 }],
    enemies: [{ unitId: '2001', maxHp: 50000 }],
    log: {
      events: [
        // 1) 950 layers on 1001: apply 2, ignore op=7 combine, modify to 3 -> 951 hit must see layer=3
        buff(1, 10, '1001', 'm950', 950, 1, 2),
        buff(2, 11, '1001', 'm950', 950, 7, 1),
        buff(3, 12, '1001', 'm950', null, 3, 3),
        buff(4, 19, '2001', 'd951_ok', 951, 1, 1),
        makeContactEvent({ sequence: 5, sourceLine: 20, targetId: '2001', attackerId: '1001', instanceId: 'd951_ok', elementId: 951, hpDamage: 16 }),
        // 2) Valid cross-entity source_id != attacker_id for 951: attacker=1001 (ATK=1000), source=1002 (ATK=2000, 950 layer=2)
        buff(6, 21, '1002', 'm950_ally', 950, 1, 2, '1002', '1002'),
        buff(7, 23, '2001', 'd951_cross', 951, 1, 1, '1002', '1001'),
        makeContactEvent({ sequence: 8, sourceLine: 24, targetId: '2001', attackerId: '1001', instanceId: 'd951_cross', elementId: 951, hpDamage: 22 }),
        // 3) Non-407 decay of 750 (3->2) must NOT populate consumePackCount -> 796 stays pending
        buff(9, 25, '1001', 'm750', 750, 1, 3),
        buff(10, 26, '1001', 'm750', null, 3, 2),
        buff(11, 29, '2001', 'd796_no407', 796, 1, 1, '1001', '1001', { ...s21, verifySourceId: 799 }),
        makeContactEvent({ sequence: 12, sourceLine: 30, targetId: '2001', attackerId: '1001', instanceId: 'd796_no407', elementId: 796, hpDamage: 100 }),
        // 4) Valid 407 consume window (skill 10101021 idx=2, verify node 101010210) with synchronous same-line drops + same-source cross-packet follow-up:
        buff(13, 31, '1001', 'c407_1', 407, 1, 1, '1001', '1001', { axisMs: 1000, ...s21, verifySourceId: 101010210 }),
        buff(14, 31, '1001', 'm750', null, 2, 0, '1001', '1001', { axisMs: 1000 }),
        buff(15, 31, '1001', 'm950', null, 3, 1, '1001', '1001', { axisMs: 1000 }),
        // Derived wrapper 799 & 999 on target 2001 pointing back to 101010210 -> cross-packet (line 39, dt=20ms) 796/997/996 succeed!
        buff(16, 39, '2001', 'w799_ok', 799, 1, 1, '1001', '1001', { axisMs: 1020, ...s21, verifySourceId: 101010210 }),
        buff(17, 39, '2001', 'd796_ok', 796, 1, 1, '1001', '1001', { axisMs: 1020, ...s21, verifySourceId: 799 }),
        makeContactEvent({ sequence: 18, sourceLine: 40, targetId: '2001', attackerId: '1001', instanceId: 'd796_ok', elementId: 796, hpDamage: 435 }),
        buff(19, 49, '2001', 'w999_ok', 999, 1, 1, '1001', '1001', { axisMs: 1030, ...s21, verifySourceId: 101010210 }),
        buff(20, 49, '2001', 'd997_ok', 997, 1, 1, '1001', '1001', { axisMs: 1030, ...s21, verifySourceId: 999 }),
        makeContactEvent({ sequence: 21, sourceLine: 50, targetId: '2001', attackerId: '1001', instanceId: 'd997_ok', elementId: 997, hpDamage: 435 }),
        buff(22, 59, '2001', 'd996_ok', 996, 1, 1, '1001', '1001', { axisMs: 1030, ...s21, verifySourceId: 999 }),
        makeContactEvent({ sequence: 23, sourceLine: 60, targetId: '2001', attackerId: '1001', instanceId: 'd996_ok', elementId: 996, hpDamage: 600, criticalRollRaw: null }),
        // 4b) Different skill (10101026) tries to hijack still-open 10101021 407 window -> MUST stay pending!
        buff(24, 61, '2001', 'd796_hijack_skill', 796, 1, 1, '1001', '1001', { axisMs: 1035, ...s26, verifySourceId: 799 }),
        makeContactEvent({ sequence: 25, sourceLine: 62, targetId: '2001', attackerId: '1001', instanceId: 'd796_hijack_skill', elementId: 796, hpDamage: 100 }),
        // 4c) Conflicting skill_index (0 vs 2) -> MUST stay pending!
        buff(26, 63, '2001', 'd796_bad_idx', 796, 1, 1, '1001', '1001', { axisMs: 1035, ...s21Idx0, verifySourceId: 799 }),
        makeContactEvent({ sequence: 27, sourceLine: 64, targetId: '2001', attackerId: '1001', instanceId: 'd796_bad_idx', elementId: 796, hpDamage: 100 }),
        // 4d) Missing from_params/skill_index on hit -> MUST stay pending!
        buff(28, 65, '2001', 'd796_no_prov', 796, 1, 1, '1001', '1001', { axisMs: 1035 }),
        makeContactEvent({ sequence: 29, sourceLine: 66, targetId: '2001', attackerId: '1001', instanceId: 'd796_no_prov', elementId: 796, hpDamage: 100 }),
        // 4e) Unlinked verify_info.source_id (888 != 101010210 and not a derived wrapper) -> MUST stay pending!
        buff(30, 67, '2001', 'd796_bad_verify', 796, 1, 1, '1001', '1001', { axisMs: 1035, ...s21, verifySourceId: 888 }),
        makeContactEvent({ sequence: 31, sourceLine: 68, targetId: '2001', attackerId: '1001', instanceId: 'd796_bad_verify', elementId: 796, hpDamage: 100 }),
        // 4f) Pet-source 796 inside hero 1001's 407 window lacks pet-bound 407 evidence -> stays pending (explicit input gap)
        buff(32, 69, '2001', 'd796_petgap', 796, 1, 1, '3001', '3001', { axisMs: 1035, ...s21, verifySourceId: 799 }),
        makeContactEvent({ sequence: 33, sourceLine: 70, targetId: '2001', attackerId: '3001', instanceId: 'd796_petgap', elementId: 796, hpDamage: 100 }),
        // 4g) Same open 407 + alive wrapper >200ms later (dt=400ms, no close/cast-stop) -> MUST STILL bind (P2: no arbitrary 200ms cutoff)!
        buff(34, 71, '2001', 'd796_over200ms', 796, 1, 1, '1001', '1001', { axisMs: 1400, ...s21, verifySourceId: 799 }),
        makeContactEvent({ sequence: 35, sourceLine: 72, targetId: '2001', attackerId: '1001', instanceId: 'd796_over200ms', elementId: 796, hpDamage: 435 }),
        // 4h) After wrapper w799_ok is removed (op=2) while 407 is still open -> leaf citing 799 MUST be rejected!
        buff(36, 72, '2001', 'w799_ok', null, 2, 0, '1001', '1001', { axisMs: 1405 }),
        buff(37, 73, '2001', 'd796_after_wrap_close', 796, 1, 1, '1001', '1001', { axisMs: 1406, ...s21, verifySourceId: 799 }),
        makeContactEvent({ sequence: 38, sourceLine: 73, entryIndex: 1, originLine: 73, targetId: '2001', attackerId: '1001', instanceId: 'd796_after_wrap_close', elementId: 796, hpDamage: 100 }),
        // 4i) Competing wrapper instance conflict (foreign unrelated 799 alive alongside own 799, and explicit parentUniqueId pointing to foreign wrapper) -> MUST be rejected!
        buff(39, 73, '2001', 'w799_own2', 799, 1, 1, '1001', '1001', { axisMs: 1407, ...s21, verifySourceId: 101010210, verifyBattleIndex: '9000001' }),
        buff(40, 73, '2001', 'w799_foreign', 799, 1, 1, '1002', '1002', { axisMs: 1407, ...s21, verifySourceId: 888888, verifyBattleIndex: '9000002' }),
        buff(41, 73, '2001', 'd796_wrap_conflict', 796, 1, 1, '1001', '1001', { axisMs: 1408, ...s21, verifySourceId: 799 }),
        makeContactEvent({ sequence: 42, sourceLine: 73, entryIndex: 2, originLine: 73, targetId: '2001', attackerId: '1001', instanceId: 'd796_wrap_conflict', elementId: 796, hpDamage: 100 }),
        buff(43, 73, '2001', 'd796_wrong_parent', 796, 1, 1, '1001', '1001', { axisMs: 1408, ...s21, verifySourceId: 799, parentUniqueId: '9000002' }),
        makeContactEvent({ sequence: 44, sourceLine: 73, entryIndex: 3, originLine: 73, targetId: '2001', attackerId: '1001', instanceId: 'd796_wrong_parent', elementId: 796, hpDamage: 100 }),
        buff(45, 73, '2001', 'w799_own2', null, 2, 0, '1001', '1001', { axisMs: 1409 }),
        buff(46, 73, '2001', 'w799_foreign', null, 2, 0, '1002', '1002', { axisMs: 1409 }),
        buff(47, 73, '2001', 'w999_ok', null, 2, 0, '1001', '1001', { axisMs: 1409 }),
        buff(48, 73, '1001', 'c407_1', null, 2, 0, '1001', '1001', { axisMs: 1410 }),
        // 4j) After 407 itself is closed (op=2) -> leaf MUST be rejected!
        buff(49, 73, '2001', 'd796_after_407_close', 796, 1, 1, '1001', '1001', { axisMs: 1411, ...s21, verifySourceId: 101010210 }),
        makeContactEvent({ sequence: 50, sourceLine: 73, entryIndex: 4, originLine: 73, targetId: '2001', attackerId: '1001', instanceId: 'd796_after_407_close', elementId: 796, hpDamage: 100 }),
        // 4k) P1: both 407 and 796 missing verify_info.source_id (null/null) -> MUST NOT bind by skill triple alone!
        buff(51, 73, '1001', 'm750_nullv', 750, 1, 3, '1001', '1001', { axisMs: 1450 }),
        buff(52, 73, '1001', 'c407_nullv', 407, 1, 1, '1001', '1001', { axisMs: 1450, ...s21 }),
        buff(53, 73, '1001', 'm750_nullv', null, 3, 1, '1001', '1001', { axisMs: 1450 }),
        buff(54, 73, '2001', 'd796_nullv', 796, 1, 1, '1001', '1001', { axisMs: 1460, ...s21 }),
        makeContactEvent({ sequence: 55, sourceLine: 73, entryIndex: 5, originLine: 73, targetId: '2001', attackerId: '1001', instanceId: 'd796_nullv', elementId: 796, hpDamage: 100 }),
        buff(56, 73, '1001', 'c407_nullv', null, 2, 0, '1001', '1001', { axisMs: 1470 }),
        // 5) Consecutive second 407 without deduction evidence (only later-line natural decay) -> MUST NOT reuse stale delta=2!
        buff(57, 74, '1001', 'm750_2', 750, 1, 3, '1001', '1001', { axisMs: 1500 }),
        buff(58, 75, '1001', 'c407_stale', 407, 1, 1, '1001', '1001', { axisMs: 1520, ...s21, verifySourceId: 101010210 }),
        buff(59, 76, '1001', 'm750_2', null, 3, 2, '1001', '1001', { axisMs: 1540 }), // different line 76 != openLine 75
        buff(60, 77, '2001', 'w799_stale', 799, 1, 1, '1001', '1001', { axisMs: 1540, ...s21, verifySourceId: 101010210 }),
        buff(61, 79, '2001', 'd796_stale', 796, 1, 1, '1001', '1001', { axisMs: 1540, ...s21, verifySourceId: 799 }),
        makeContactEvent({ sequence: 62, sourceLine: 80, targetId: '2001', attackerId: '1001', instanceId: 'd796_stale', elementId: 796, hpDamage: 100 }),
        buff(63, 81, '1001', 'c407_stale', null, 2, 0, '1001', '1001', { axisMs: 1550 }),
        // 6) Unrelated entity (pet 3001 / non-consumer 1002) drops 750 in same line while consumer 1001 has no drop -> pending
        buff(64, 82, '1002', 'm750_other', 750, 1, 3, '1002', '1002', { axisMs: 1600 }),
        buff(65, 83, '3001', 'm750_pet', 750, 1, 3, '3001', '3001', { axisMs: 1600 }),
        buff(66, 84, '1001', 'c407_unrel', 407, 1, 1, '1001', '1001', { axisMs: 1620, ...s21, verifySourceId: 101010210 }),
        buff(67, 84, '1002', 'm750_other', null, 3, 2, '1002', '1002', { axisMs: 1620 }),
        buff(68, 84, '3001', 'm750_pet', null, 3, 2, '3001', '3001', { axisMs: 1620 }),
        buff(69, 89, '2001', 'd796_unrel', 796, 1, 1, '1001', '1001', { axisMs: 1620, ...s21, verifySourceId: 101010210 }),
        makeContactEvent({ sequence: 70, sourceLine: 90, targetId: '2001', attackerId: '1001', instanceId: 'd796_unrel', elementId: 796, hpDamage: 100 }),
        buff(71, 91, '1001', 'c407_unrel', null, 2, 0, '1001', '1001', { axisMs: 1630 }),
        // 7) Two same-cfg same-delta candidate drops on consumer 1001 in same 407 packet -> MUST mark ambiguous -> pending
        buff(72, 92, '1001', 'm750_dupA', 750, 1, 2, '1001', '1001', { axisMs: 1700 }),
        buff(73, 93, '1001', 'm750_dupB', 750, 1, 2, '1001', '1001', { axisMs: 1700 }),
        buff(74, 94, '1001', 'c407_dup', 407, 1, 1, '1001', '1001', { axisMs: 1720, ...s21, verifySourceId: 101010210 }),
        buff(75, 94, '1001', 'm750_dupA', null, 3, 1, '1001', '1001', { axisMs: 1720 }),
        buff(76, 94, '1001', 'm750_dupB', null, 3, 1, '1001', '1001', { axisMs: 1720 }),
        buff(77, 99, '2001', 'd796_dup', 796, 1, 1, '1001', '1001', { axisMs: 1720, ...s21, verifySourceId: 101010210 }),
        makeContactEvent({ sequence: 78, sourceLine: 100, targetId: '2001', attackerId: '1001', instanceId: 'd796_dup', elementId: 796, hpDamage: 100 }),
        buff(79, 101, '1001', 'c407_dup', null, 2, 0, '1001', '1001', { axisMs: 1730 }),
        // 8) Conflicting party deltas inside same 407 packet -> ambiguous -> 997 stays pending
        buff(80, 102, '1000', 'm950_p', 950, 1, 3, '1001', '1001', { axisMs: 1800 }),
        buff(81, 103, '1001', 'm950', null, 3, 3, '1001', '1001', { axisMs: 1800 }),
        buff(82, 104, '1001', 'c407_2', 407, 1, 1, '1001', '1001', { axisMs: 1820, ...s21, verifySourceId: 101010210 }),
        buff(83, 104, '1000', 'm950_p', null, 3, 2, '1001', '1001', { axisMs: 1820 }),
        buff(84, 104, '1001', 'm950', null, 3, 1, '1001', '1001', { axisMs: 1820 }),
        buff(85, 109, '2001', 'd997_conflict', 997, 1, 1, '1001', '1001', { axisMs: 1820, ...s21, verifySourceId: 101010210 }),
        makeContactEvent({ sequence: 86, sourceLine: 110, targetId: '2001', attackerId: '1001', instanceId: 'd997_conflict', elementId: 997, hpDamage: 100 }),
        buff(87, 111, '1001', 'c407_2', null, 2, 0, '1001', '1001', { axisMs: 1830 }),
        // 9) cast-stop closes open 407 immediately even before op=2 -> subsequent same-skill hit stays pending
        buff(88, 112, '1001', 'm750_stop', 750, 1, 3, '1001', '1001', { axisMs: 1850 }),
        buff(89, 113, '1001', 'c407_stop', 407, 1, 1, '1001', '1001', { axisMs: 1860, ...s21, verifySourceId: 101010210 }),
        buff(90, 113, '1001', 'm750_stop', null, 3, 1, '1001', '1001', { axisMs: 1860 }),
        { type: 'cast-stop', attackerId: '1001', skillId: 10101021, axisMs: 1870, sequence: 91, sourceLine: 114 },
        buff(92, 115, '2001', 'd796_after_stop', 796, 1, 1, '1001', '1001', { axisMs: 1880, ...s21, verifySourceId: 101010210 }),
        makeContactEvent({ sequence: 93, sourceLine: 116, targetId: '2001', attackerId: '1001', instanceId: 'd796_after_stop', elementId: 796, hpDamage: 100 }),
        // 10) 950 removed before 951 -> missing layer -> 951 stays pending
        buff(94, 117, '1001', 'm950', null, 2, 0, '1001', '1001', { axisMs: 1900 }),
        buff(95, 119, '2001', 'd951_missing', 951, 1, 1, '1001', '1001', { axisMs: 1920 }),
        makeContactEvent({ sequence: 96, sourceLine: 120, targetId: '2001', attackerId: '1001', instanceId: 'd951_missing', elementId: 951, hpDamage: 10 }),
        // 11) Unmapped source_id on damageSourceType=2 -> stays pending
        buff(97, 129, '2001', 'd951_unmapped', 951, 1, 1, '9999', '1001', { axisMs: 1940 }),
        makeContactEvent({ sequence: 98, sourceLine: 130, targetId: '2001', attackerId: '1001', instanceId: 'd951_unmapped', elementId: 951, hpDamage: 10 }),
      ],
    },
  };
  const contacts = selectCnObservedAbyssContacts(round, { unitId: '2001', maxHp: 50000, native: { break_info: { weak_state: 0 } } });
  const audit = await runObservedAudit({
    heroPanel, extraActors: { 199008: allyPanel },
    companions: [{ ownerCharacterId: 101010, entityId: 'recorded-companion:0', level: 80, skills: {}, panel: petPanel }],
    observedProperties: null, contacts,
  });
  const calcByLine = Object.fromEntries(audit.rows.map(row => [row.sourceLine, row.calculatedDamage]));
  const pendingByLine = Object.fromEntries(audit.pending.map(row => [row.sourceLine, row.reason]));

  // Enemy 310052 lv68 has DEF=756; hero lv80 -> 900/(900+756)=900/1656=0.54347825
  expect(calcByLine[20]).toBe(16);
  expect(calcByLine[24]).toBe(22);
  // Same-source cross-packet follow-ups via verified wrapper chain (799/999 -> 796/997/996) succeed,
  // including >200ms later while the same 407 and wrapper instances remain open (P2):
  expect(calcByLine[40]).toBe(435);
  expect(calcByLine[50]).toBe(435);
  expect(calcByLine[60]).toBe(600);
  expect(calcByLine[72]).toBe(435);

  const pendingById = Object.fromEntries(audit.pending.map(row => [row.id, row.reason]));
  for (const line of [30, 62, 64, 66, 68, 70, 80, 90, 100, 110, 116]) {
    expect(pendingByLine[line], `line ${line}`).toBe('伤害公式缺少唯一的消耗包层数上下文');
  }
  for (const entryIndex of [1, 2, 3, 4, 5]) {
    expect(pendingById[`recorded-hurt:73:${entryIndex}`], `line 73:${entryIndex}`).toBe('伤害公式缺少唯一的消耗包层数上下文');
  }
  expect(pendingByLine[120]).toBe('伤害公式缺少唯一的元素层数上下文');
  expect(pendingByLine[130]).toBe('伤害来源实体尚未映射到已记录面板');
});

it('jointly validates parentUniqueId and expanded related_index on 407 wrapper chains and rejects contradictory provenance', async () => {
  const heroPanel = makeFloat32Panel({ 1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 59: 0, 107: 0, 229: 0, 230: 100 });
  const runCase = ({ leafParentUniqueId, leafRelatedIndex }) => {
    const round = {
      combatants: [{ unitId: '1001', configurationId: 101010 }],
      companions: [],
      enemies: [{ unitId: '2001', maxHp: 50000 }],
      log: {
        events: [
          {
            type: 'buff', targetId: '1001', attackerId: '1001', instanceId: 'm750', buffId: 750,
            axisMs: 100, sequence: 1, sourceLine: 1, skillId: null,
            payload: { op: 1, buff: { source_id: '1001', attacker_id: '1001', layer: 3 } },
          },
          // Open 407 window and consume 750 (3 -> 0) in the same packet (line 2)
          {
            type: 'buff', targetId: '1001', attackerId: '1001', instanceId: 'c407', buffId: 407,
            axisMs: 120, sequence: 2, sourceLine: 2, skillId: null,
            payload: {
              op: 1,
              buff: { source_id: '1001', attacker_id: '1001', layer: 1, from_type: 1, from_params: 10101021, skill_index: 0, source_behavior_id: 17179959794 },
              verify_info: { source_id: 101010210, source_type: 2, battle_index: '9000000', related_index: 23 },
            },
          },
          {
            type: 'buff', targetId: '1001', attackerId: '1001', instanceId: 'm750', buffId: null,
            axisMs: 120, sequence: 3, sourceLine: 2, skillId: null,
            payload: { op: 2, buff: { source_id: '1001', attacker_id: '1001', layer: 0 } },
          },
          // Wrapper 7991 owned by c407 (battle_index='9000001')
          {
            type: 'buff', targetId: '2001', attackerId: '1001', instanceId: '7991', buffId: 799,
            axisMs: 120, sequence: 4, sourceLine: 2, skillId: null,
            payload: {
              op: 1,
              buff: { source_id: '1001', attacker_id: '1001', layer: 1, from_type: 1, from_params: 10101021, skill_index: 0, source_behavior_id: 17179959794 },
              verify_info: { source_id: 101010210, source_type: 2, battle_index: '9000001', related_index: 23 },
            },
          },
          // Foreign wrapper 7992 on the same (target, cfgId=799) from an unrelated source (battle_index='9000002')
          {
            type: 'buff', targetId: '2001', attackerId: '1001', instanceId: '7992', buffId: 799,
            axisMs: 120, sequence: 5, sourceLine: 2, skillId: null,
            payload: {
              op: 1,
              buff: { source_id: '1001', attacker_id: '1001', layer: 1, from_type: 1, from_params: 10101026, skill_index: 1, source_behavior_id: 99999 },
              verify_info: { source_id: 101010260, source_type: 2, battle_index: '9000002', related_index: 24 },
            },
          },
          // Leaf 796 referencing wrapper 799 with explicit parentUniqueId & related_index
          {
            type: 'buff', targetId: '2001', attackerId: '1001', instanceId: 'leaf796', buffId: 796,
            axisMs: 140, sequence: 6, sourceLine: 3, skillId: null,
            payload: {
              op: 1,
              parentUniqueId: leafParentUniqueId,
              buff: { source_id: '1001', attacker_id: '1001', layer: 1, from_type: 1, from_params: 10101021, skill_index: 0, source_behavior_id: 12884902687 },
              verify_info: { source_id: 799, source_type: 2, battle_index: '9000003', related_index: leafRelatedIndex },
            },
          },
          makeContactEvent({
            sequence: 7, sourceLine: 4, originLine: 3, targetId: '2001', attackerId: '1001',
            instanceId: 'leaf796', elementId: 796, hpDamage: 652,
          }),
        ],
      },
    };
    return selectCnObservedAbyssContacts(round, { unitId: '2001', maxHp: 50000, native: { break_info: { weak_state: 0 } } });
  };

  // Positive 1: parentUniqueId='7991' and expanded related_index='9000001' agree -> binds { 750: 3 }
  const consistentContacts = runCase({ leafParentUniqueId: '7991', leafRelatedIndex: '9000001' });
  expect(consistentContacts[0].sourceConsumePackCounts).toEqual({ 750: 3 });
  const consistentAudit = await runObservedAudit({ heroPanel, observedProperties: null, contacts: consistentContacts });
  expect(consistentAudit.pending).toEqual([]);
  expect(consistentAudit.rows).toHaveLength(1);

  // Negative 1 (Reviewer P1 counterexample): parentUniqueId='7991' contradicts expanded related_index='9000002' (pointing to 7992) -> rejected!
  const contradictoryContacts = runCase({ leafParentUniqueId: '7991', leafRelatedIndex: '9000002' });
  expect(contradictoryContacts[0].sourceConsumePackCounts).toEqual({});
  const contradictoryAudit = await runObservedAudit({ heroPanel, observedProperties: null, contacts: contradictoryContacts });
  expect(contradictoryAudit.rows).toEqual([]);
  expect(contradictoryAudit.pending[0].reason).toBe('伤害公式缺少唯一的消耗包层数上下文');

  // Negative 2 (Reverse contradiction): parentUniqueId='7992' contradicts expanded related_index='9000001' -> rejected!
  const reverseContradiction = runCase({ leafParentUniqueId: '7992', leafRelatedIndex: '9000001' });
  expect(reverseContradiction[0].sourceConsumePackCounts).toEqual({});

  // Positive 2: compact numeric related_index (packet-local) with valid parentUniqueId='7991' still binds { 750: 3 }
  const compactContacts = runCase({ leafParentUniqueId: '7991', leafRelatedIndex: 48 });
  expect(compactContacts[0].sourceConsumePackCounts).toEqual({ 750: 3 });
});

it('reconstructs out-of-order post-defeat final-batch HP only for a single verifiable hurt batch with monotonic dmg_inc_id, rejecting missing IDs and cross-packet cur_hp=0 through production recovery', async () => {
  const heroPanel = makeFloat32Panel({ 1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 59: 0, 107: 0, 229: 0, 230: 100 });
  const mkRound = events => ({
    combatants: [{ unitId: '1001', configurationId: 101010 }],
    companions: [],
    enemies: [{ unitId: '2001', maxHp: 1000 }],
    log: { events },
  });
  const target = { unitId: '2001', maxHp: 1000, native: { break_info: { weak_state: 0 } } };
  const origin = (sequence, sourceLine, instanceId) => ({
    type: 'buff', targetId: '2001', attackerId: '1001', instanceId, buffId: 101010026,
    axisMs: sequence * 20, sequence, sourceLine, skillId: null, payload: { op: 1, buff: { source_id: '1001', layer: 1 } },
  });
  const defeat = (sequence, sourceLine) => ({ type: 'defeat', targetId: '2001', hpAfter: 0, axisMs: sequence * 20, sequence, sourceLine });
  const hit = (sequence, sourceLine, entryIndex, hpDamage, dmgIncId, originLine, extra = {}) => makeContactEvent({
    sequence, sourceLine, entryIndex, originLine, targetId: '2001', attackerId: '1001', instanceId: `i${sequence}`,
    elementId: 101010026, hpDamage, hpAfter: 0, dmgIncId, ...extra,
  });

  // Positive: single hurt_info batch (line 20, entryIndex 0..2, dmg_inc_id 10..12) summing to preDefeatHp=1000
  const okContacts = selectCnObservedAbyssContacts(mkRound([
    origin(1, 10, 'i5'), origin(2, 11, 'i6'), origin(3, 12, 'i7'),
    defeat(4, 15),
    hit(5, 20, 0, 600, 10, 10), hit(6, 20, 1, 400, 11, 11), hit(7, 20, 2, 0, 12, 12),
  ]), target);
  expect(okContacts.map(row => row.hpBefore)).toEqual([1000, 400, 0]);
  const okAudit = await runObservedAudit({ heroPanel, observedProperties: null, contacts: okContacts });
  expect(okAudit.rows).toHaveLength(2);
  expect(okAudit.pending).toHaveLength(1);
  expect(okAudit.pending[0].reason).toBe('扣血前的生命或破韧状态未闭合');

  // Negative 1: missing dmg_inc_id -> rejected through production recovery
  const missingIncContacts = selectCnObservedAbyssContacts(mkRound([
    origin(1, 10, 'i4'), origin(2, 11, 'i5'),
    defeat(3, 15),
    hit(4, 20, 0, 600, null, 10), hit(5, 20, 1, 400, 11, 11),
  ]), target);
  expect(missingIncContacts.map(row => row.hpBefore)).toEqual([0, 0]);
  const missingIncAudit = await runObservedAudit({ heroPanel, observedProperties: null, contacts: missingIncContacts });
  expect(missingIncAudit.rows).toHaveLength(0);
  expect(missingIncAudit.pending.map(row => row.reason)).toEqual(['扣血前的生命或破韧状态未闭合', '扣血前的生命或破韧状态未闭合']);

  // Negative 2: cross-packet cur_hp=0 hits (line 20 and line 30) -> ambiguous batch boundary -> rejected
  const crossPacketContacts = selectCnObservedAbyssContacts(mkRound([
    origin(1, 10, 'i4'), origin(2, 11, 'i5'),
    defeat(3, 15),
    hit(4, 20, 0, 600, 10, 10), hit(5, 30, 0, 400, 11, 11),
  ]), target);
  expect(crossPacketContacts.map(row => row.hpBefore)).toEqual([0, 0]);
  const crossPacketAudit = await runObservedAudit({ heroPanel, observedProperties: null, contacts: crossPacketContacts });
  expect(crossPacketAudit.rows).toHaveLength(0);
  expect(crossPacketAudit.pending).toHaveLength(2);

  // Negative 3: post-defeat dmg_inc_id not exceeding pre-defeat dmg_inc_id -> rejected
  const staleIncContacts = selectCnObservedAbyssContacts(mkRound([
    hit(1, 5, 0, 100, 10, 4, { hpAfter: 900 }),
    defeat(2, 15),
    hit(3, 20, 0, 900, 10, 19),
  ]), target);
  expect(staleIncContacts.at(-1).hpBefore).toBe(0);

  // Negative 4: duplicate defeat (before or after full-sum prefix) rejects the entire ambiguous defeat window
  const dupDefeatAfterPrefix = selectCnObservedAbyssContacts(mkRound([
    origin(1, 10, 'i4'), origin(2, 11, 'i5'),
    defeat(3, 15),
    hit(4, 20, 0, 600, 10, 10), hit(5, 20, 1, 400, 11, 11),
    defeat(6, 25),
  ]), target);
  expect(dupDefeatAfterPrefix.map(row => row.hpBefore)).toEqual([0, 0]);
  const dupDefeatAudit = await runObservedAudit({ heroPanel, observedProperties: null, contacts: dupDefeatAfterPrefix });
  expect(dupDefeatAudit.rows).toHaveLength(0);
  expect(dupDefeatAudit.pending).toHaveLength(2);

  // Negative 5: duplicate defeat before hits, sum mismatch, positive after zero, non-monotonic dmg_inc_id, hpLocked -> all rejected
  for (const events of [
    [defeat(1, 15), defeat(2, 16), hit(3, 20, 0, 600, 10, 10), hit(4, 20, 1, 400, 11, 11)],
    [defeat(1, 15), hit(2, 20, 0, 600, 10, 10), hit(3, 20, 1, 300, 11, 11)],
    [defeat(1, 15), hit(2, 20, 0, 0, 10, 10), hit(3, 20, 1, 1000, 11, 11)],
    [defeat(1, 15), hit(2, 20, 0, 600, 11, 10), hit(3, 20, 1, 400, 10, 11)],
    [defeat(1, 15), hit(2, 20, 0, 600, 10, 10, { hpLocked: true }), hit(3, 20, 1, 400, 11, 11)],
  ]) {
    expect(selectCnObservedAbyssContacts(mkRound(events), target).every(row => row.hpBefore === 0)).toBe(true);
  }
});

it('isolates checkType=2 and propertyTags across enemy, separate-source, real-damage, layer-change and same-packet order, and rejects unknown policies', async () => {
  const heroPanel = makeFloat32Panel({ 1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 59: 0, 107: 0, 229: 0, 230: 100, 231: 0 });
  const allyPanel = makeFloat32Panel({ 1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 59: 0, 107: 0, 229: 0, 230: 100, 231: 0 });
  const buff = (sequence, targetId, instanceId, buffId, op, layer = 1, sourceId = targetId, skillId = null) => ({
    type: 'buff', targetId, attackerId: sourceId, instanceId, buffId, axisMs: 100, sequence,
    sourceLine: 50, skillId, payload: { op, buff: { source_id: sourceId, layer } },
  });
  // 1) Enemy-side checkType=2 is explicitly rejected by compiler (never leaks as unconditional target buff)
  const enemyCheck2 = compileCnObservedBattleProperties({
    sourceSnapshotId: publicPlanningCatalog.sourceSnapshotId,
    target: { unitId: '2001' },
    units: { '1001': { actorId: 'actor-101010', panel: heroPanel, skills: { 5101213: 1 }, grade: 0 } },
    events: [buff(1, '2001', 'e_chk2', 510121301, 1, 1, '1001', 5101213)],
  });
  expect(enemyCheck2.commands).toEqual([]);
  expect(enemyCheck2.pending).toEqual([{ elementId: 510121301, sourceLine: 50, reason: '敌方计算期属性条件未闭合' }]);

  // 2) Same-packet order + layer change (op=3: 1 -> 2) on checkType=2 + real damage isolation + separate source isolation
  const observed = compileCnObservedBattleProperties({
    sourceSnapshotId: publicPlanningCatalog.sourceSnapshotId,
    target: { unitId: '2001' },
    units: {
      '1001': { actorId: 'actor-101010', panel: heroPanel, skills: { 5101213: 1, 5101642: 1 }, grade: 0 },
      '1002': { actorId: 'actor-199008', panel: allyPanel, skills: { 5101642: 1 }, grade: 0 },
    },
    events: [
      // Same tick (axisMs=100): seq 2 applies 510121301 (1 layer), seq 5 bumps to 2 layers
      buff(2, '1001', 'self_309', 510121301, 1, 1, '1001', 5101213),
      buff(5, '1001', 'self_309', null, 3, 2, '1001'),
      // Separate source (1002) gets checkType=0 ATK +20% (101008207) at seq 3 AND checkType=2 (510164205) at seq 4 with active tag-14 cast
      buff(3, '1002', 'ally_atk0', 101008207, 1, 1, '1002'),
      buff(4, '1002', 'ally_chk2', 510164205, 1, 1, '1002', 5101642),
      { type: 'cast-start', attackerId: '1002', skillId: 50093301, axisMs: 100, sequence: 1, sourceLine: 50, nativeKind: 'CSSkillStart' },
    ],
  });
  // Also inject a direct enemy checkType=2 modifier and an enemy propertyTag-scoped checkType=0 modifier
  // to verify collectTargetModifiers blocks enemy checkType=2 and filters enemy propertyTags.
  const withEnemyMods = {
    ...observed,
    commands: [
      ...observed.commands,
      {
        id: 'enemy-chk2-direct', effectId: 'enemy-chk2-direct', effectName: '敌方计算期护甲', operation: 'apply',
        targetKind: 'enemy', targetId: 'target', sourceActorId: null, timeMs: 0, durationMs: null,
        sourceSequencePath: [0, 0, 0], stackMode: 'replace', stackDelta: 1, maxStacks: 1,
        sourceIdentity: { asset: 'test', localId: 'e1', sourceSequencePath: [0, 0, 0], sameFrameVisibility: 'strict-source-sequence' },
        sourceStatus: 'verified-battle-effect-generated', generatedVerified: true, appliedToCalculators: true,
        modifiers: [{ kind: 'battle-property', attributeId: 22, bucket: 'dynamicExtra', valueRaw: 5000, propertyTags: [], scaleWithStacks: true,
          calculationCondition: { policy: 'source-tagged-damage-calculation' } }],
      },
      {
        id: 'enemy-tag309-down', effectId: 'enemy-tag309-down', effectName: '敌方仅309减伤', operation: 'apply',
        targetKind: 'enemy', targetId: 'target', sourceActorId: null, timeMs: 0, durationMs: null,
        sourceSequencePath: [0, 0, 0], stackMode: 'replace', stackDelta: 1, maxStacks: 1,
        sourceIdentity: { asset: 'test', localId: 'e2', sourceSequencePath: [0, 0, 0], sameFrameVisibility: 'strict-source-sequence' },
        sourceStatus: 'verified-battle-effect-generated', generatedVerified: true, appliedToCalculators: true,
        modifiers: [{ kind: 'battle-property', attributeId: 22, bucket: 'dynamicExtra', valueRaw: 5000, propertyTags: [309], scaleWithStacks: true }],
      },
    ],
  };
  const mkHit = (id, sequence, elementId, extra = {}) => ({
    id, sourceLine: 50, entryIndex: sequence, timeMs: 100, sequence, hitOriginLine: 50,
    actorCharacterId: 101010, sourceKind: 'hero', sourceActorCharacterId: 101010, sourceEntityKind: 'hero',
    skillId: null, elementId, criticalRollRaw: 9999, hpBefore: 50000, hpAfterReceipt: 49000, hpLocked: false,
    breakState: 'none', nativeInBreak: false, hpDamage: 100, realDamage: 100, ...extra,
  });
  const audit = await runObservedAudit({
    heroPanel, extraActors: { 199008: allyPanel },
    observedProperties: withEnemyMods,
    contacts: [
      mkHit('same-pkt-before', 1, 50802601), // before seq 2 apply -> 0 layers of 510121301 (still sees enemy tag-309 dmgDown)
      mkHit('same-pkt-1layer', 3, 50802601), // after seq 2 apply -> 1 layer of 510121301
      mkHit('same-pkt-2layer', 6, 50802601), // after seq 5 op=3 -> 2 layers of 510121301
      mkHit('enemy-tag-mismatch', 7, 500933000), // no tag 309 -> neither self 510121301 nor enemy tag-309 dmgDown nor enemy checkType=2 applies!
      mkHit('real-dmg-isolated', 8, 996, { criticalRollRaw: null, sourceConsumePackCounts: { 950: 2 } }), // real dmg ignores attr 21 & enemy attr 22
      // Cross-entity source=199008 (ally) on 951: gets ally's checkType=0 +20% ATK (1000->1200), NOT ally's checkType=2 510164205!
      mkHit('separate-source-951', 9, 951, { sourceActorCharacterId: 199008, sourceEntityKind: 'hero', sourceElementLayers: { 950: 5 } }),
    ],
  });
  const byId = Object.fromEntries(audit.rows.map(row => [row.id, row]));
  expect(byId['same-pkt-1layer'].calculatedDamage).toBeGreaterThan(byId['same-pkt-before'].calculatedDamage);
  expect(byId['same-pkt-2layer'].calculatedDamage).toBeGreaterThan(byId['same-pkt-1layer'].calculatedDamage);
  // Enemy checkType=2 (50% dmgDown) and tag-309 dmgDown MUST NOT apply to non-309 hit (general multiplier stays 1.0)
  const nonTagElem = byId['enemy-tag-mismatch'].factors.find(row => row.name === 'element').value;
  const nonTagGen = byId['enemy-tag-mismatch'].factors.find(row => row.name === 'general').value;
  expect(nonTagGen).toBeCloseTo(nonTagElem, 4);
  // Real damage 996: 2 * 1000 * 3000 / 10000 = 600 (unaffected by checkType=2 attr=21 or enemy attr=22)
  expect(byId['real-dmg-isolated'].calculatedDamage).toBe(600);
  // Separate source 951: ally ATK = 1000 * 1.2 = 1200 (checkType=0 ONLY, NOT 1400 from checkType=2!)
  // base = 5 * 1200 * 100 / 10000 = 60 -> 60 * 900 / 1656 = 32.6087 -> 33 (would be 38 if checkType=2 leaked!)
  expect(byId['separate-source-951'].calculatedDamage).toBe(33);

  // 3) Unknown calculationCondition policy throws explicitly (never defaults) on actor, enemy, and separate source
  for (const [targetKind, targetId, contact] of [
    ['actor', 'actor-101010', mkHit('unk-actor', 6, 50802601)],
    ['enemy', 'target', mkHit('unk-enemy', 6, 50802601)],
    ['actor', 'actor-199008', mkHit('unk-src', 6, 951, { sourceActorCharacterId: 199008, sourceEntityKind: 'hero', sourceElementLayers: { 950: 1 } })],
  ]) {
    const badObserved = {
      commands: [{
        id: 'unk', effectId: 'unk', effectName: '未知策略', operation: 'apply',
        targetKind, targetId, sourceActorId: null, timeMs: 0, durationMs: null,
        sourceSequencePath: [0, 0, 0], stackMode: 'replace', stackDelta: 1, maxStacks: 1,
        sourceIdentity: { asset: 'test', localId: 'u1', sourceSequencePath: [0, 0, 0], sameFrameVisibility: 'strict-source-sequence' },
        sourceStatus: 'verified-battle-effect-generated', generatedVerified: true, appliedToCalculators: true,
        modifiers: [{ kind: 'battle-property', attributeId: targetKind === 'enemy' ? 22 : 1, bucket: 'dynamicExtra', valueRaw: 100,
          propertyTags: [], scaleWithStacks: true, calculationCondition: { policy: 'unknown-future-policy' } }],
      }],
      replaced: [],
    };
    await expect(runObservedAudit({
      heroPanel, extraActors: { 199008: allyPanel }, observedProperties: badObserved, contacts: [contact],
    })).rejects.toThrow(/不支持的.*计算期属性条件策略/);
  }
});

it('evaluates public-beta 3217420 captured opening panels in native float32 without Q16 truncation and preserves signed baseValue with TDBattleInfo read-time clamp', async () => {
  // 1) Fractional ATK + elementUp (785/10000 -> 0.0785f vs Q16 5144/65536)
  const attrs = {
    1: { baseValue: 993.96337890625, percent: 0.3043000102043152, extraValue: 80 },
    3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 785, 59: 785, 107: 0, 229: 180, 230: 100,
  };
  const float32Panel = makeFloat32Panel(attrs, publicPlanningCatalog.sourceSnapshotId, 'float32');
  const q16Panel = makeFloat32Panel(attrs, publicPlanningCatalog.sourceSnapshotId, null);
  const contact = {
    id: 'f32-boundary', sourceLine: 100, entryIndex: 0, timeMs: 100, sequence: 5, hitOriginLine: 99,
    actorCharacterId: 101010, companionIndex: undefined, sourceKind: 'hero',
    sourceActorCharacterId: 101010, sourceCompanionIndex: undefined, sourceEntityKind: 'hero',
    skillId: null, elementId: 101010026, criticalRollRaw: 9999, hpBefore: 50000, hpAfterReceipt: 49000,
    hpLocked: false, breakState: 'none', nativeInBreak: false, hpDamage: 100, realDamage: 100,
  };
  const f32Audit = await runObservedAudit({ heroPanel: float32Panel, observedProperties: null, contacts: [contact] });
  const q16Audit = await runObservedAudit({ heroPanel: q16Panel, observedProperties: null, contacts: [contact] });
  const f32Elem = f32Audit.rows[0].factors.find(row => row.name === 'element').value;
  const q16Elem = q16Audit.rows[0].factors.find(row => row.name === 'element').value;
  expect(f32Elem).toBeGreaterThan(q16Elem);

  // 2) Negative attributes (21=-2000, 53=-1500, 107=-100) must NOT be clamped to 0 at RefreshBaseProperty,
  //    and unclamped baseRawValue (-12000 on attr 21) + dynamicExtra (+6000) yields -0.6f rather than clamping base first to -1.0f!
  const negPanel = makeFloat32Panel({
    1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: -2000, 29: 0, 53: -1500, 59: 0, 107: -100, 229: 0, 230: 100,
  });
  const zeroPanel = makeFloat32Panel({
    1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: 0, 29: 0, 53: 0, 59: 0, 107: 0, 229: 0, 230: 100,
  });
  const negAudit = await runObservedAudit({ heroPanel: negPanel, observedProperties: null, contacts: [contact] });
  const zeroAudit = await runObservedAudit({ heroPanel: zeroPanel, observedProperties: null, contacts: [contact] });
  // Negative flatPenetration (-100) raises effective DEF from 756 to 856 -> lower unified-defense output
  expect(negAudit.rows[0].factors.find(row => row.name === 'unified-defense').value)
    .toBeLessThan(zeroAudit.rows[0].factors.find(row => row.name === 'unified-defense').value);
  // Negative elementUp (-0.15) & damageUp (-0.20) reduce damage strictly below 0-bonus baseline
  expect(negAudit.rows[0].factors.find(row => row.name === 'element').value)
    .toBeCloseTo(negAudit.rows[0].factors.find(row => row.name === 'unified-defense').value * 0.85, 3);
  expect(negAudit.rows[0].factors.find(row => row.name === 'general').value)
    .toBeCloseTo(negAudit.rows[0].factors.find(row => row.name === 'element').value * 0.8, 3);

  // Extreme negative baseRawValue (-12000) + dynamicExtra (+6000) = -6000 / 10000 = -0.6f -> general factor = 0.4
  const deepNegPanel = makeFloat32Panel({
    1: 1000, 3: 100, 5: 10000, 7: 0, 8: 15000, 21: -12000, 29: 0, 53: 0, 59: 0, 107: 0, 229: 0, 230: 100,
  });
  expect(deepNegPanel.attributes.find(a => a.id === 21).baseRawValue).toBe(-12000);
  expect(deepNegPanel.attributes.find(a => a.id === 21).effectiveValue).toBe(-1); // GetPropertyValue clamps to -10000/10000
  const plus6000 = {
    commands: [{
      id: 'dmg-up-6000', effectId: 'dmg-up-6000', effectName: '增伤+60%', operation: 'apply',
      targetKind: 'actor', targetId: 'actor-101010', sourceActorId: 'actor-101010', timeMs: 0, durationMs: null,
      sourceSequencePath: [0, 0, 0], stackMode: 'replace', stackDelta: 1, maxStacks: 1,
      sourceIdentity: { asset: 'test', localId: 'd6000', sourceSequencePath: [0, 0, 0], sameFrameVisibility: 'strict-source-sequence' },
      sourceStatus: 'verified-battle-effect-generated', generatedVerified: true, appliedToCalculators: true,
      modifiers: [{ kind: 'battle-property', attributeId: 21, bucket: 'dynamicExtra', valueRaw: 6000, propertyTags: [], scaleWithStacks: true }],
    }],
    replaced: [],
  };
  const deepAudit = await runObservedAudit({ heroPanel: deepNegPanel, observedProperties: plus6000, contacts: [contact] });
  const deepElem = deepAudit.rows[0].factors.find(row => row.name === 'element').value;
  const deepGen = deepAudit.rows[0].factors.find(row => row.name === 'general').value;
  // Unclamped RefreshBaseProperty (-12000) + 6000 = -6000 -> -0.6 -> 1 + (-0.6) = 0.4
  // (If baseValue had been clamped to -10000 before dynamicExtra, 1 + (-0.4) = 0.6 instead!)
  expect(deepGen / deepElem).toBeCloseTo(0.4, 4);
});
