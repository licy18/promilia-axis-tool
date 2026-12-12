import { afterAll, beforeAll, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildCnAgentSearch } from '../../../scripts/run-cn-agent-search.mjs';

const execute = promisify(execFile);
const root = fileURLToPath(new URL('../../../', import.meta.url));
let built;

beforeAll(async () => {
  // Exercise the public release profile without importing and transforming
  // all 23 full source bundles in the Vitest process.
  built = await buildCnAgentSearch(undefined, 'src/__tests__/domain/cnAllHeroesGradeSmokeFixture.js');
}, 30000);

afterAll(async () => { await built?.cleanup(); });

async function run(mode, timeout) {
  const response = await execute(process.execPath, [built.entry, root, String(mode)], { timeout });
  return JSON.parse(response.stdout);
}

it('replays all four equipped Xiaoyu inputs through the public Workbench Worker', async () => {
  const damage = await run('xiaoyu', 110000);
  expect(Object.keys(damage)).toEqual(['普攻', '重击', '星鸣技 E', '星决技 R']);
  expect(Object.values(damage).every(value => value > 0)).toBe(true);
}, 120000);

it('simulates all 966 public hero, grade and input combinations', async () => {
  const roster = await run('roster', 30000);
  expect(new Set(roster).size).toBe(23);
  const results = new Map();
  const errors = [];
  let next = 0;
  // Isolate one hero per process so that large source documents are released
  // between heroes. Limit concurrent native runtimes on Windows.
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (next < roster.length) {
      const characterId = roster[next++];
      try {
        const rows = await run(characterId, 180000);
        results.set(characterId, rows);
        for (const row of rows) {
          if (row.legal !== true || row.issues?.length !== 0) errors.push({ characterId, ...row });
        }
      } catch (error) {
        errors.push({ characterId, error: error.stderr || error.message });
      }
    }
  }));
  expect(errors.slice(0, 12), `${errors.length} unexpected public hero/grade/action results`).toEqual([]);
  expect(results.size).toBe(roster.length);
  for (const rows of results.values()) expect(rows).toHaveLength(7 * 6);
}, 600000);
