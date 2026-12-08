import catalog from './cn3217420EnemyCatalog.json';
import abyss from './cn3217420AbyssRooms.json';
import { scaleCnEnemyTemplateAttribute } from '../simulation/mechanics/cnNativeActorBaseAttributes';

const enemiesById = new Map(catalog.enemies.map(enemy => [enemy.id, enemy]));
const levelsByTemplate = Object.fromEntries(Object.entries(catalog.growthTemplates)
  .map(([id, growth]) => [id, Object.keys(growth).map(Number)]));
const abyssRooms = abyss.floors.flatMap(({ floorId, name, environment, rooms }) =>
  rooms.map(room => ({ ...room, floorId, name, environment })));

export function getCnEnemyPresets(sourceSnapshotId) {
  return sourceSnapshotId === catalog.sourceSnapshotId ? catalog.enemies : [];
}

export function getCnAbyssRooms(sourceSnapshotId) {
  return sourceSnapshotId === abyss.sourceSnapshotId ? abyssRooms : [];
}

export function getCnEnemyPresetLevels(sourceSnapshotId, enemyId, packId) {
  if (sourceSnapshotId !== catalog.sourceSnapshotId) return [];
  const pack = enemiesById.get(enemyId)?.configurations.find(row => row.packId === packId);
  return levelsByTemplate[pack?.templateType] ?? [];
}

export function resolveCnEnemyPreset(sourceSnapshotId, selection) {
  if (selection == null) return null;
  if (sourceSnapshotId !== catalog.sourceSnapshotId) throw new Error('该敌人配置只接受公测 3217420 来源');

  const { enemyId, packId, level, abyssRoomId, spawnObjectId } = selection;
  const enemy = enemiesById.get(enemyId);
  const pack = enemy?.configurations.find(row => row.packId === packId);
  const growth = pack && catalog.growthTemplates[pack.templateType][level];
  if (!pack || !Number.isSafeInteger(level) || !growth) throw new Error('所选敌人缺少对应配置包或等级行，请重选敌人配置');

  const room = abyssRoomId == null ? null : getCnAbyssRooms(sourceSnapshotId).find(row => row.id === abyssRoomId);
  const waves = room?.waves.filter(row => (spawnObjectId == null || spawnObjectId === row.spawnObjectId) &&
    row.enemies.some(enemy => enemy.enemyId === enemyId && enemy.packId === packId)) ?? [];
  const wave = waves.length === 1 ? waves[0] : null;
  const roomEnemy = wave?.enemies.find(row => row.enemyId === enemyId && row.packId === packId);
  if (abyssRoomId != null && (!roomEnemy || level !== room.level)) throw new Error('敌人配置与深渊房间的刷怪组或等级不匹配');
  const applyRoomMultiplier = (value, attributeId) => {
    const ratio = wave?.attributeMultipliers[attributeId];
    return ratio == null ? value : Math.fround(value * Math.fround(ratio / 10000));
  };
  const base = catalog.baseTemplates[pack.baseTemplateId];
  const [totalHp, targetDefense, targetToughness] = base.slice(0, catalog.panelIds.length).map((value, index) =>
    applyRoomMultiplier(scaleCnEnemyTemplateAttribute(value, growth[index], 10000), catalog.panelIds[index]));
  const weakBreakProperties = catalog.breakIds.map((id, index) => {
    const column = catalog.panelIds.length + index;
    // 17001314 forces attribute 221 itself. Native HP settlement uses 1 + 221.
    const breakUp = room?.environment.breakDamageUpBasisPoints;
    const rawValue = breakUp != null && id === 221 ? breakUp
      : scaleCnEnemyTemplateAttribute(base[column], growth[column], 1);
    return { id, rawValue,
      isCalRatio: catalog.breakRatioKinds[index] };
  });
  const weights = enemy.hpWeights;
  let maxHp = totalHp;
  let hpBars;
  if (weights.length === 1 || (room && !weights.length)) maxHp = Math.trunc(totalHp);
  if (weights.length > 1) {
    // MultipleHpInfoHandler allocates whole points, with the remainder in the last bar.
    const f = Math.fround;
    const sum = weights.reduce((total, weight) => total + weight);
    hpBars = weights.slice(0, -1).map(weight => Math.trunc(f(totalHp * f(f(weight) / f(sum)))));
    hpBars.push(Math.trunc(totalHp) - hpBars.reduce((total, hp) => total + hp, 0));
    maxHp = hpBars[0];
  }
  if (!Number.isFinite(maxHp) || maxHp < 1 || hpBars?.some(hp => hp < 1) ||
      !Number.isFinite(targetToughness) || targetToughness <= 0)
    throw new Error('所选等级的生命或韧性无法用于当前参考场景');

  return {
    sourceSnapshotId, enemyId, name: enemy.name, packId, level,
    propertyId: pack.propertyId,
    baseTemplateId: pack.baseTemplateId,
    growthTemplateId: (3000 + pack.templateType) * 1000 + level,
    totalHp, phaseCount: weights.length || 1,
    ...(hpBars ? { hpBars } : {}),
    stats: { maxHp, targetDefense, targetToughness },
    restraintByElement: Object.fromEntries(Object.entries(catalog.restraint).map(([attack,values])=>
      [attack,enemy.elementTypes.reduce((sum,defense)=>sum+(values[defense]??0),0)/10000])),
    ...(room ? {
      enemyAttack: applyRoomMultiplier(scaleCnEnemyTemplateAttribute(...roomEnemy.attackTemplate, 10000), 1),
      abyss: { floorId: room.floorId, name: room.name, roomId: room.id, sceneId: room.sceneId,
        spawnObjectId: wave.spawnObjectId, spawnGroupId: wave.spawnGroupId,
        attributeMultipliers: wave.attributeMultipliers, environment: room.environment },
    } : {}),
    weakBreak: { isCanBreak: enemy.isCanBreak, properties: weakBreakProperties },
    jointStrikeTarget: enemy.jointStrike && {
      ...enemy.jointStrike, enemyId, name: enemy.name, sourceSnapshotId, pointWindowMs: catalog.pointWindowMs,
    },
  };
}
