import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { buildA4Input } from '../cb3-cn-2243147/build-a4-input.mjs';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const read = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const rows = async name => {
  const table = await read(`work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/${name}.json`);
  return table.rows ?? table;
};

export async function buildCurrentIndependentA4Input(level = 1) {
  const input = await buildA4Input(level, 1);
  const [heroes, levels, current] = await Promise.all([rows('hero'), rows('skill_level'), read('src/data/cnPlanningSupportedE.json')]);
  const bundle = input.gameData.heroBundles[0];
  if (!isDeepStrictEqual(bundle.hero, heroes.find(row => row.id === 101010))) throw new Error('Current A4 hero source changed');
  for (const skill of bundle.skills) for (const binding of skill.levels) {
    if (!isDeepStrictEqual(binding.sourceRow, levels.find(row => row.id === binding.sourceRow.id))) throw new Error('Current A4/E level source changed');
  }
  // Intake already proved AzurConfig/SoData byte-identical to the previous
  // snapshot. Preserve its mechanics profile while explicitly binding CN3 data.
  const snapshot = structuredClone(current.gameData.sourceSnapshot);
  snapshot.id = 'cn-pc-2302423-xiaoyu-independent-a4';
  snapshot.scope = 'current same-content enhanced A4; preloaded fixed-panel reference; no world removal or full-character parity';
  snapshot.evidence.push('work/cb3-cn-2302423/INDEPENDENT_LIFECYCLE.md');
  input.gameData.sourceSnapshot = snapshot;
  bundle.sourceSnapshotId = snapshot.id;
  input.cnCombatContract.sourceSnapshotId = snapshot.id;
  input.project.id = `xiaoyu-2302423-independent-a4-level-${level}`;
  input.project.name = '小玉增强A4独立尾段参考';
  input.project.actions[0].durationMs = 1000;
  input.project.time.durationMs = 6000;
  input.cnCombatContract.independentPrograms = { policy: 'preloaded-static-panel-reference', stepMs: 20 };
  input.project.metadata = {
    scope: '独立尾段与原生播放器停止参考；实体更新/移除调度及完整小玉仍未验收',
    assumptions: ['预加载零延迟创建', 'ATK1000固定面板，无动态Buff继承', '主动作1000ms结束，独立尾段继续', '无多动作共享冻结验收'],
  };
  return input;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const level of [1, 12]) {
    const path = resolve(root, `work/visual-continuation/independent-a4-2302423-level-${level}-input.json`);
    await writeFile(path, JSON.stringify(await buildCurrentIndependentA4Input(level))+'\n', { flag: 'wx' });
    console.log(path);
  }
}
