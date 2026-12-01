import { expect, it } from 'vitest';
import { getCnEnemyPresets, getCnEnemyPresetLevels, resolveCnEnemyPreset } from '../../data/cnEnemyPresets';

const source = 'cn-pc-3217420-planning';

it('resolves a level against the actual enemy pack template and splits native multi-bar HP', () => {
  expect(resolveCnEnemyPreset(source, { enemyId: 311004, packId: 311004, level: 50 })).toMatchObject({
    name: '角斗蜥', growthTemplateId: 3003050, phaseCount: 1,
    stats: { maxHp: 66169, targetDefense: 750, targetToughness: 10714 },
    jointStrikeTarget: { largeThreshold: 2500, points: [7000], pointWindowMs: 10000 },
  });
  expect(resolveCnEnemyPreset(source, { enemyId: 400069, packId: 400069, level: 50 })).toMatchObject({
    name: '角斗蜥', phaseCount: 2, totalHp: 66552.78125,
    stats: { maxHp: 26621, targetDefense: 862.5, targetToughness: 10714 },
    jointStrikeTarget: { largeThreshold: 2750, points: [7000] },
  });
  expect(resolveCnEnemyPreset(source, { enemyId: 400069, packId: 6, level: 80 }).growthTemplateId).toBe(3010080);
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
  expect(() => resolveCnEnemyPreset('cn-pc-2451868-planning', good)).toThrow('公测 3217420');
  expect(resolveCnEnemyPreset('cn-pc-2451868-planning', null)).toBeNull();
});
