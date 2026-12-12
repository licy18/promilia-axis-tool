import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Apply the display-only projection to an existing 3217420 loadout catalog.
// Usage: node enrich-loadout-description-parameters.mjs [frozen tables] [catalog input] [catalog output]
const source = process.argv[2] ?? 'C:/Codex/AzPr Extractor/outputs/cn-pc-3217420-text-tables';
const catalogPath = process.argv[3] ?? new URL('../../src/data/cn3217420LoadoutCatalog.json', import.meta.url);
const output = process.argv[4] ?? catalogPath;
const read = path => JSON.parse(readFileSync(path, 'utf8'), (_key, value, context) =>
  typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value) ? context.source : value);

const catalog = read(catalogPath);
const { packageVersion, tableData } = read(resolve(source, 'sources.json'));
if (packageVersion !== '3217420' || tableData.packageVersion !== packageVersion ||
    catalog.build !== packageVersion || catalog.sourceSnapshotId !== 'cn-pc-3217420-planning') {
  throw new Error('Expected the 3217420 loadout catalog and frozen table snapshot');
}

const entries = new Map(read(resolve(source, 'delivery/ResourcesAssets/Config/NewTable/skill_entry.json')).rows.map(row => [row.Id, row]));
const texts = new Map(read(resolve(source, 'delivery/ResourcesLang/chs/Table/lang_skill_entry.json')).rows
  .map(row => [String(row.id), row.value]));
for (const row of catalog.tables.skill_entry) {
  const original = entries.get(row.Id);
  if (!original || ['skillEntryId', 'skillLv', 'skillParam', 'skillDesc'].some(field => original[field] !== row[field]) ||
      texts.get(row.skillDesc) !== row.displayDescription) {
    throw new Error('Frozen skill entry does not match catalog row ' + row.Id);
  }
  const indices = [...row.displayDescription.matchAll(/\{(\d+)\}/gu)].map(([, index]) => Number(index));
  if (!indices.length) continue;
  const paramIds = row.skillParam.split('|');
  row.displayParameters = Array.from({ length: Math.max(...indices) + 1 }, (_, index) => texts.get(paramIds[index]) ?? '');
  if (indices.some(index => !row.displayParameters[index].trim())) {
    throw new Error('Frozen description parameter is missing for catalog row ' + row.Id);
  }
}
writeFileSync(output, JSON.stringify(catalog) + '\n');
