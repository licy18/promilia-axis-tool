import { expect, it } from 'vitest';
import { getCnAbyssRooms, getCnEnemyPresets, getCnEnemyPresetLevels, resolveCnEnemyPreset } from '../../data/cnEnemyPresets';

const source = 'cn-pc-3217420-planning';

it('resolves a level against the actual enemy pack template and splits native multi-bar HP', () => {
  expect(resolveCnEnemyPreset(source, { enemyId: 311004, packId: 311004, level: 50 })).toMatchObject({
    name: '角斗蜥', growthTemplateId: 3003050, phaseCount: 1,
    stats: { maxHp: 66169, targetDefense: 750, targetToughness: 10714 },
    jointStrikeTarget: { largeThreshold: 2500, points: [7000], pointWindowMs: 10000 },
  });
  expect(resolveCnEnemyPreset(source, { enemyId: 400069, packId: 400069, level: 50 })).toMatchObject({
    name: '角斗蜥', phaseCount: 2, totalHp: 66552.78125,
    hpBars: [26621, 39931],
    stats: { maxHp: 26621, targetDefense: 862.5, targetToughness: 10714 },
    jointStrikeTarget: { largeThreshold: 2750, points: [7000] },
  });
  expect(resolveCnEnemyPreset(source, { enemyId: 400069, packId: 6, level: 80 }).growthTemplateId).toBe(3010080);
});

it('uses each enemy template for break and recovery parameters', () => {
  expect(resolveCnEnemyPreset(source, { enemyId: 400084, packId: 400084, level: 80 }).weakBreak)
    .toMatchObject({ isCanBreak: true, properties: expect.arrayContaining([{ id: 219, rawValue: 19000, isCalRatio: 2 }]) });
  expect(resolveCnEnemyPreset(source, { enemyId: 300032, packId: 300032, level: 50 }).weakBreak.isCanBreak).toBe(false);
});

it('applies the verified Abyss object attributes and replaces only the break multiplier', () => {
  const target = { enemyId: 310032, packId: 20001009, level: 65 };
  const plain = resolveCnEnemyPreset(source, target);
  const stage = resolveCnEnemyPreset(source, { ...target, abyssRoomId: 34860 });
  expect(stage.stats).toEqual({ maxHp: 192908, targetDefense: plain.stats.targetDefense, targetToughness: 9500 });
  expect(stage.enemyAttack).toBeCloseTo(1548.708, 3);
  expect(stage.weakBreak.properties.find(row => row.id === 221).rawValue).toBe(22000);
  expect(plain.weakBreak.properties.find(row => row.id === 221).rawValue).toBe(5000);
  expect(() => resolveCnEnemyPreset(source, { ...target, abyssRoomId: 34850 })).toThrow('刷怪组');
});

it('binds room 34870 mastery and the chosen enemy’s compound elemental matchup', () => {
  const selection = { enemyId: 310787, packId: 20000240, level: 68, spawnObjectId: 1500011 };
  const plain = resolveCnEnemyPreset(source, selection);
  const stage = resolveCnEnemyPreset(source, { ...selection, abyssRoomId: 34870 });
  expect(stage.abyss.environment).toMatchObject({
    actorBuffId: 17001007, actorPropertyElementId: 17001311,
    actorModifier: { attributeId: 229, bucket: 'dynamicExtra', valueRaw: 200 },
  });
  expect(stage.restraintByElement).toEqual(plain.restraintByElement);
  expect(stage.restraintByElement).toMatchObject({ 2: 0.5, 6: 0.25, 7: -0.5 });
});

it('keeps every original enemy row and checks every advertised configuration and level', () => {
  const roster = getCnEnemyPresets(source);
  expect(roster).toHaveLength(390);
  expect(roster.filter(row => row.configurations.length)).toHaveLength(378);
  const missing = [];
  for (const enemy of roster) for (const { packId } of enemy.configurations) {
    const levels = getCnEnemyPresetLevels(source, enemy.id, packId);
    if (!levels.length) missing.push({ id: enemy.id, packId });
    for (const level of levels) {
      try {
        resolveCnEnemyPreset(source, { enemyId: enemy.id, packId, level });
      } catch (error) {
        missing.push({ id: enemy.id, packId, level, error: error.message });
      }
    }
  }
  expect(missing).toEqual([]);
});

it('rejects a mismatched enemy pack, a missing level, and a stale source', () => {
  const good = { enemyId: 311004, packId: 311004, level: 50 };
  expect(() => resolveCnEnemyPreset(source, { ...good, packId: 400069 })).toThrow('配置包或等级行');
  expect(() => resolveCnEnemyPreset(source, { ...good, level: 111 })).toThrow('配置包或等级行');
  expect(() => resolveCnEnemyPreset('cn-pc-2451868-planning', good)).toThrow('该敌人配置缺少对应版本来源');
  expect(resolveCnEnemyPreset('cn-pc-2451868-planning', null)).toBeNull();
});

it('resolves all Mode 1 & Mode 2 Abyss rooms and disambiguates multi-wave duplicate enemies such as 34900 310027 by spawnObjectId', () => {
  const rooms = getCnAbyssRooms(source);
  expect(rooms).toHaveLength(21);
  expect(new Set(rooms.map(room => room.floorId)).size).toBe(14);
  for (const room of rooms) {
    for (const wave of room.waves) {
      for (const enemy of wave.enemies) {
        const resolved = resolveCnEnemyPreset(source, {
          enemyId: enemy.enemyId, packId: enemy.packId, level: room.level,
          abyssRoomId: room.id, spawnObjectId: wave.spawnObjectId,
        });
        expect(resolved.abyss.roomId).toBe(room.id);
        expect(resolved.abyss.spawnObjectId).toBe(wave.spawnObjectId);
        expect(resolved.stats.maxHp).toBeGreaterThan(0);
      }
    }
  }
  const wave1 = resolveCnEnemyPreset(source, {
    enemyId: 310027, packId: 20000067, level: 70, abyssRoomId: 34900, spawnObjectId: 1500009,
  });
  const wave2 = resolveCnEnemyPreset(source, {
    enemyId: 310027, packId: 20000067, level: 70, abyssRoomId: 34900, spawnObjectId: 1500011,
  });
  expect(wave1.stats).toMatchObject({ maxHp: 110455, targetToughness: 5857 });
  expect(wave2.stats).toMatchObject({ maxHp: 152938, targetToughness: 5857 });
  expect(wave1.abyss.environment).toMatchObject({
    id: 1020004, actorBuffId: 17001107, name: '星馈',
    runtimeCoverage: 'trigger-event-modeled', triggerElementIds: [17001328],
  });
  expect(() => resolveCnEnemyPreset(source, {
    enemyId: 310027, packId: 20000067, level: 70, abyssRoomId: 34900,
  })).toThrow('刷怪组');
  const floor10004 = rooms.find(room => room.floorId === 10004);
  expect(floor10004.environment.actorModifiers).toEqual([
    { elementId: 17001304, attributeId: 7, bucket: 'dynamicExtra', valueRaw: 1500 },
    { elementId: 17001305, attributeId: 8, bucket: 'dynamicExtra', valueRaw: 3000 },
  ]);
  const floorsById = new Map(rooms.map(room => [room.floorId, room.environment]));
  const staticFloors = [...floorsById.entries()].filter(([, env]) => env.runtimeCoverage === 'static-property-modeled').map(([id]) => id);
  const triggerModeledFloors = [...floorsById.entries()].filter(([, env]) => env.runtimeCoverage === 'trigger-event-modeled').map(([id]) => id);
  const triggerFloors = [...floorsById.entries()].filter(([, env]) => env.runtimeCoverage === 'trigger-event-unmodeled').map(([id]) => id);
  expect(staticFloors).toEqual([10001, 10002, 10003, 10004, 20001, 20002, 20003]);
  expect(triggerModeledFloors).toEqual([20004]);
  expect(triggerFloors).toEqual([10005, 10006, 10007, 20005, 20006, 20007]);
  for (const id of triggerFloors) expect(floorsById.get(id).triggerElementIds?.length).toBeGreaterThan(0);
});

it('resolves all Mode 1, Mode 2, and both Mode 3 rotating Abyss seasons (28 floors / 49 rooms) on 35102511', () => {
  const liveSource = 'cn-pc-35102511-planning';
  const rooms = getCnAbyssRooms(liveSource);
  expect(rooms).toHaveLength(49);
  expect(new Set(rooms.map(room => room.floorId)).size).toBe(28);
  const season1Rooms = rooms.filter(room => room.seasonId === 1);
  const season2Rooms = rooms.filter(room => room.seasonId === 2);
  expect(season1Rooms).toHaveLength(14);
  expect(season2Rooms).toHaveLength(14);
  for (const room of rooms) {
    for (const wave of room.waves) {
      for (const enemy of wave.enemies) {
        const resolved = resolveCnEnemyPreset(liveSource, {
          enemyId: enemy.enemyId,
          packId: enemy.packId,
          level: room.level,
          abyssRoomId: room.id,
          spawnObjectId: wave.spawnObjectId,
        });
        expect(resolved.abyss.roomId).toBe(room.id);
        expect(resolved.abyss.spawnObjectId).toBe(wave.spawnObjectId);
        expect(resolved.stats.maxHp).toBeGreaterThan(0);
        expect(resolved.stats.targetToughness).toBeGreaterThan(0);
        expect(resolved.enemyAttack).toBeGreaterThan(0);
      }
    }
  }
  const s1Floor7Lower = season1Rooms.find(room => room.id === 35250);
  expect(s1Floor7Lower).toMatchObject({ floorId: 101007, name: '汐变圜影Ⅶ', halfLabel: '下半', level: 85, seasonId: 1, seasonLabel: '第 1 期' });
  const s1Boss = resolveCnEnemyPreset(liveSource, {
    enemyId: s1Floor7Lower.waves[0].enemies[0].enemyId,
    packId: s1Floor7Lower.waves[0].enemies[0].packId,
    level: 85,
    abyssRoomId: 35250,
    spawnObjectId: s1Floor7Lower.waves[0].spawnObjectId,
  });
  expect(s1Boss.name).toBe('柯瑞夏');
  expect(s1Boss.abyss.attributeMultipliers).toMatchObject({ 5: 40000 });

  const s2Floor7Lower = season2Rooms.find(room => room.id === 35400);
  expect(s2Floor7Lower).toMatchObject({ floorId: 101107, name: '汐变圜影Ⅶ', halfLabel: '下半', level: 100, seasonId: 2, seasonLabel: '第 2 期' });
  const s2Boss = resolveCnEnemyPreset(liveSource, {
    enemyId: 400121,
    packId: 20002019,
    level: 100,
    abyssRoomId: 35400,
    spawnObjectId: 5,
  });
  expect(s2Boss.name).toBe('森彩灵蝶');
  expect(s2Boss.abyss.attributeMultipliers).toMatchObject({ 5: 56000 });
});
