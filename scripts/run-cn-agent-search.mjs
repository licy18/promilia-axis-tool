import { mkdtemp, readFile, writeFile, mkdir, unlink, rmdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));

export async function buildCnAgentSearch(temporaryRoot = tmpdir(), sourceEntry = 'src/cn-search/cnSearchNodeEntry.js') {
  const directory = await mkdtemp(resolve(temporaryRoot, 'azpr-cn-search-'));
  const entry = resolve(directory, 'search.mjs');
  const cleanup = async () => {
    await unlink(entry).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(directory);
  };
  try {
    await build({ entryPoints: [resolve(root, sourceEntry)], outfile: entry,
      bundle: true, platform: 'node', format: 'esm', logLevel: 'silent',
      external: ['../../data/generated/cn-pet-sources/*', '*cnPlanningSupportedFreeInput.json'],
      define: { 'import.meta.env': JSON.stringify({ MODE: 'cn-boss-public-beta' }) }, alias: { '@': resolve(root, 'src') } });
    return { entry, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

const readJson = async path => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));

async function main() {
  const strings = ['objective', 'window-ms', 'enemy-hp', 'preset', 'seed-project', 'budget', 'beam-width', 'concurrency',
    'guidance', 'out', 'export-best', 'ordinary-critical', 'cycle-ms', 'cycles', 'measure-cycle', 'clock-basis'];
  const { values } = parseArgs({ options: { ...Object.fromEntries(strings.map(key => [key, { type: 'string' }])),
    help: { type: 'boolean' }, 'no-static-context': { type: 'boolean' } } });
  if (values.help) {
    console.log('npm run search:cn-agent -- --objective fastest-kill|fixed-window-dps|steady-state-cyclic-dps [--clock-basis elapsed|campaign] [--window-ms MS | --cycle-ms MS --cycles N --measure-cycle N] [--enemy-hp HP | --preset PRESET_JSON] [--seed-project FILE] [--budget N] [--beam-width N] [--concurrency N] [--guidance FILE] [--out FILE] [--export-best FILE] [--no-static-context]');
    return;
  }
  const objective = values.objective ?? 'fixed-window-dps';
  const clockBasis = values['clock-basis'] ?? 'elapsed';
  const number = (key, fallback) => values[key] === undefined ? fallback : Number(values[key]);
  const inputs = [values['seed-project'], values.guidance, values.preset].filter(Boolean).map(path => resolve(path).toLowerCase());
  const outputs = [values.out, values['export-best']].filter(Boolean).map(path => resolve(path).toLowerCase());
  if (outputs.some(path => inputs.includes(path)) || new Set(outputs).size !== outputs.length) throw new Error('输入和输出路径须相互独立');
  if (values.preset && values['enemy-hp']) throw new Error('--preset 与 --enemy-hp 只能选其一');
  const concurrency = number('concurrency', 2);
  const budget = number('budget', 100);
  const beamWidth = number('beam-width', 5);
  if (![concurrency, budget, beamWidth].every(value => Number.isSafeInteger(value) && value > 0)) throw new Error('预算、束宽和并发数需为正整数');
  const cyclic = objective === 'steady-state-cyclic-dps';
  if (!['fixed-window-dps', 'fastest-kill', 'steady-state-cyclic-dps'].includes(objective)) throw new Error(`未知搜索目标：${objective}`);
  if (!cyclic && ['cycle-ms', 'cycles', 'measure-cycle'].some(key => values[key] !== undefined))
    throw new Error('循环参数仅适用于 steady-state-cyclic-dps');
  const [seedProject, preset, guidanceFile] = await Promise.all([values['seed-project'], values.preset, values.guidance]
    .map(path => path ? readJson(path) : undefined));
  const { seedAxes, guidance = guidanceFile } = guidanceFile ?? {};
  const built = await buildCnAgentSearch();
  let pool;
  try {
    const { createCnNodeSearchPool, createCnSearchDraft, exportCnSearchWorkbenchProject, searchCnAxis } = await import(pathToFileURL(built.entry).href);
    const draft = createCnSearchDraft({ seedProject, preset, enemyHp: number('enemy-hp'), ordinaryCritical: number('ordinary-critical'),
      clockBasis, extendCampaignWindow: objective === 'fixed-window-dps',
      windowMs: number('window-ms', cyclic || seedProject ? undefined : objective === 'fastest-kill' ? 30000 : 15000),
      ...(cyclic ? { cycle: { cycleMs: number('cycle-ms'), cycles: number('cycles'), measureCycle: number('measure-cycle') } } : {}) });
    pool = createCnNodeSearchPool({ root, draft, concurrency: Math.min(concurrency, budget), reuseStaticContext: !values['no-static-context'] });
    const report = await searchCnAxis({ draft, pool, objective, budget, beamWidth, seedAxes, guidance });
    report.concurrency = Math.min(concurrency, budget);
    async function write(path, data) {
      await mkdir(dirname(resolve(path)), { recursive: true });
      await writeFile(path, data + '\n', 'utf8');
    }
    if (values.out) await write(values.out, JSON.stringify(report, null, 2));
    if (values['export-best'] && report.best) await write(values['export-best'], exportCnSearchWorkbenchProject(draft, report.best));
    console.log(JSON.stringify(values.out ? { objective, clockBasis, clockWindowMs: report.clockWindowMs,
      out: resolve(values.out), best: report.best && {
      totalDamage: report.best.totalDamage, fixedWindowDps: report.best.fixedWindowDps, singleBarKill: report.best.singleBarKill,
      scoreWindow: report.best.scoreWindow, campaignFirstLethal: report.best.metricsByBasis.campaign.firstLethal,
      clockSource: report.best.clockTrace.source,
      ...(cyclic ? { cycleClosure: report.best.cycleClosure } : {}),
    }, statistics: report.statistics } : report, null, 2));
    if (!report.best) throw new Error(report.baseline?.issues?.join('；') ||
      (report.unranked?.length ? '候选计分口径不可用或观察窗不完整' : '预算内没有通过验证的候选轴'));
  } finally {
    try { await pool?.close(); }
    finally { await built.cleanup(); }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
