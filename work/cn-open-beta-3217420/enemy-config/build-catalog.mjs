import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCnNativeAttributePairs } from '../../../src/simulation/mechanics/cnNativeActorBaseAttributes.js';

const input = process.argv[2];
if (!input) throw new Error('请传入公测 3217420 的原表导出目录');
const read = (...parts) => JSON.parse(readFileSync(join(input, ...parts), 'utf8'));
const verification = read('verification.json');
if (verification.packageVersion !== '3217420' || !verification.sha256AndJsonReadbackPassed)
  throw new Error('敌人目录需要已回读校验的 3217420 原表');

function table(name, path = ['ResourcesAssets', 'Config', 'NewTable']) {
  const source = read('delivery', ...path, name + '.json');
  const rows = Object.values(source.rows);
  const byId = new Map(rows.map(row => [row.id, row]));
  if (byId.size !== source.rowCount || byId.size !== rows.length)
    throw new Error('原表行标识重复或缺失：' + name);
  return byId;
}

const enemy = table('enemy');
const packs = table('enemy_pack');
const unitProperty = table('unit_property');
const templateValue = table('template_value');
const names = table('lang_enemy', ['ResourcesLang', 'chs', 'Table']);
const { rows: game } = read('delivery', 'ResourcesAssets', 'Config', 'NewTable', 'game.json');
const pointWindowMs = Number(Object.values(game).find(row => row.title === 'PET_BREAKSKILL_TIMER')?.value);
if (!Number.isSafeInteger(pointWindowMs) || pointWindowMs <= 0) throw new Error('合击点计时来源缺失');

// These three ids use the 10000 divisor from the public client.
const panelIds = [5, 3, 201];
const baseTemplates = {};
const growthTemplates = {};
const readPanel = row => {
  if (!row) return null;
  const pairs = parseCnNativeAttributePairs(row.baseAttribute);
  const values = panelIds.map(id => pairs.get(id));
  return values.every(value => Number.isFinite(value) && value >= 0) ? values : null;
};

function compilePack(row, pack) {
  const propertyId = pack.propertyId || row.propertyId;
  const baseTemplateId = unitProperty.get(propertyId)?.baseAttributeId;
  const base = baseTemplates[baseTemplateId] ?? readPanel(templateValue.get(baseTemplateId));
  if (!base || base[0] <= 0 || base[2] <= 0) return null;
  const templateType = pack.templateID || row.enemyType;
  const growth = growthTemplates[templateType] ?? Object.fromEntries(
    [...templateValue.values()].filter(value => Math.floor(value.id / 1000) === 3000 + templateType)
      .map(value => [value.id % 1000, readPanel(value)])
      .filter(([level, panel]) => level > 0 && panel && panel[0] > 0 && panel[2] > 0)
  );
  if (!Object.keys(growth).length) return null;
  baseTemplates[baseTemplateId] = base;
  growthTemplates[templateType] = growth;
  return { packId: pack.id, propertyId, baseTemplateId, templateType };
}

const enemies = [...enemy.values()].sort((a, b) => a.id - b.id).map(row => {
  const name = names.get(Number(row.name))?.value;
  if (!name) throw new Error('公测敌人名称缺失：' + row.id);
  const nativePacks = [...packs.values()].filter(pack => pack.enemyId === row.id)
    .sort((a, b) => Number(b.id === row.id) - Number(a.id === row.id) || a.id - b.id);
  const configurations = nativePacks.map(pack => compilePack(row, pack)).filter(Boolean);
  const hpWeights = row.hpIndex ? row.hpIndex.split('|').map(Number) : [];
  if (hpWeights.some(weight => !Number.isSafeInteger(weight) || weight <= 0))
    throw new Error('多血条阶段来源无效：' + row.id);
  const points = row.kinsAtkPoint ? row.kinsAtkPoint.split('|').map(Number) : [];
  const jointStrike = row.breakPoint > 0 && row.breakPoint < 10000 && row.kinsHitTime > 0 &&
    points.every(value => Number.isSafeInteger(value) && value > row.breakPoint && value < 10000)
    ? { largeThreshold: row.breakPoint, points, littleWeakMs: row.kinsHitTime }
    : null;
  return { id: row.id, name, hpWeights, jointStrike, configurations,
    ...(!configurations.length ? { unavailable: nativePacks.length ? 'missing-attributes' : 'missing-pack' } : {}) };
});

const catalog = { sourceSnapshotId: 'cn-pc-3217420-planning', dataBuild: '3217420',
  panelIds, pointWindowMs, enemies, baseTemplates, growthTemplates };
const destination = new URL('../../../src/data/cn3217420EnemyCatalog.json', import.meta.url);
writeFileSync(destination, JSON.stringify(catalog) + '\n', 'utf8');
process.stdout.write(JSON.stringify({
  enemies: enemies.length,
  supported: enemies.filter(row => row.configurations.length).length,
  unsupported: enemies.filter(row => row.unavailable).map(({ id, name, unavailable }) => ({ id, name, unavailable })),
  configurations: enemies.reduce((sum, row) => sum + row.configurations.length, 0),
  growthTemplates: Object.keys(growthTemplates).length,
}) + '\n');
