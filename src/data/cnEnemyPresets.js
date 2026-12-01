import catalog from './cn3217420EnemyCatalog.json';
import { scaleCnEnemyTemplateAttribute } from '../simulation/mechanics/cnNativeActorBaseAttributes';

const enemiesById = new Map(catalog.enemies.map(enemy => [enemy.id, enemy]));
const levelsByTemplate = Object.fromEntries(Object.entries(catalog.growthTemplates)
  .map(([id, growth]) => [id, Object.keys(growth).map(Number)]));

export function getCnEnemyPresets(sourceSnapshotId) {
  return sourceSnapshotId === catalog.sourceSnapshotId ? catalog.enemies : [];
}

export function getCnEnemyPresetLevels(sourceSnapshotId, enemyId, packId) {
  if (sourceSnapshotId !== catalog.sourceSnapshotId) return [];
  const pack = enemiesById.get(enemyId)?.configurations.find(row => row.packId === packId);
  return levelsByTemplate[pack?.templateType] ?? [];
}

export function resolveCnEnemyPreset(sourceSnapshotId, selection) {
  if (selection == null) return null;
  if (sourceSnapshotId !== catalog.sourceSnapshotId) throw new Error('该敌人配置只接受公测 3217420 来源');

  const { enemyId, packId, level } = selection;
  const enemy = enemiesById.get(enemyId);
  const pack = enemy?.configurations.find(row => row.packId === packId);
  const growth = pack && catalog.growthTemplates[pack.templateType][level];
  if (!pack || !Number.isSafeInteger(level) || !growth) throw new Error('所选敌人缺少对应配置包或等级行，请重选敌人配置');

  const base = catalog.baseTemplates[pack.baseTemplateId];
  const [totalHp, targetDefense, targetToughness] = base.map((value, index) =>
    scaleCnEnemyTemplateAttribute(value, growth[index], 10000));
  const weights = enemy.hpWeights;
  const f = Math.fround;
  let maxHp = totalHp;
  // Multi-phase HP truncates each weighted bar. The last bar gets the remainder.
  if (weights.length === 1) maxHp = Math.trunc(totalHp);
  if (weights.length > 1) {
    const sum = weights.reduce((total, weight) => total + weight);
    maxHp = Math.trunc(f(totalHp * f(f(weights[0]) / f(sum))));
  }
  if (!Number.isFinite(maxHp) || maxHp < 1 || !Number.isFinite(targetToughness) || targetToughness <= 0)
    throw new Error('所选等级的生命或韧性无法用于当前参考场景');

  return {
    sourceSnapshotId, enemyId, name: enemy.name, packId, level,
    propertyId: pack.propertyId,
    baseTemplateId: pack.baseTemplateId,
    growthTemplateId: (3000 + pack.templateType) * 1000 + level,
    totalHp, phaseCount: weights.length || 1,
    stats: { maxHp, targetDefense, targetToughness },
    jointStrikeTarget: enemy.jointStrike && {
      ...enemy.jointStrike, enemyId, name: enemy.name, sourceSnapshotId, pointWindowMs: catalog.pointWindowMs,
    },
  };
}
