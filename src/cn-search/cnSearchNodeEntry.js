import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../simulation/compiler/cnSourceSnapshot';
import { createImmutableRuntimeSource } from '../domain/immutableRuntimeData';
import { createCnSearchEvaluator } from './cnSearchEvaluator';
import { createCnSearchWorkerPool } from './cnSearchWorkerPool';
export { createCnSearchDraft, exportCnSearchWorkbenchProject } from './cnWorkbenchExport';
export { searchCnAxis } from './cnAxisSearchEngine';

const sourceCache = new Map();

export function createCnNodeSources(root) {
  function load(filename) {
    const path = resolve(root, 'src/data', filename);
    if (!sourceCache.has(path)) sourceCache.set(path, readFile(path, 'utf8').then(JSON.parse).catch(error => {
      sourceCache.delete(path);
      throw error;
    }));
    return sourceCache.get(path);
  }
  return async ({ characterIds, petIds, needsLoadout }) => {
    if ([...characterIds, ...petIds].some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('静态来源 ID 无效');
    const [characters, pets, loadout] = await Promise.all([
      Promise.all(characterIds.map(id => load(`generated/cn-character-sources/${CN_PUBLIC_BETA_SOURCE_ID}/cnCharacterSource_${id}.json`)
        .then(raw => createImmutableRuntimeSource(raw, source => [source.bundle, source.programs, source.objects,
          source.formulas, source.bulletGraph, source.sourceTables, source.roster, source.summonSource,
          source.actionPresentations, source.gradeSource, source.runtimeElementDependencies])))),
      Promise.all(petIds.map(id => load(`generated/cn-pet-sources/${CN_PUBLIC_BETA_SOURCE_ID}/pet-source-${id}.json`))),
      needsLoadout ? Promise.all([load('cn3217420LoadoutCatalog.json'), load('cn3217420LoadoutEffects.json')])
        .then(([attributes, effects]) => ({ ...attributes, effects })) : null,
    ]);
    return { characters, pets, loadout };
  };
}

export function createCnNodeSearchPool({ root, draft, concurrency, reuseStaticContext = true }) {
  return createCnSearchWorkerPool({ concurrency,
    createEvaluator: () => createCnSearchEvaluator({ draft, startSources: createCnNodeSources(root), reuseStaticContext }),
    workerUrl: new URL(import.meta.url), workerData: { cnSearch: true, root, draft, reuseStaticContext } });
}

if (!isMainThread && workerData?.cnSearch) {
  const { draft, root, reuseStaticContext } = workerData;
  const evaluate = await createCnSearchEvaluator({ draft, startSources: createCnNodeSources(root), reuseStaticContext });
  parentPort.on('message', actions => parentPort.postMessage(evaluate(actions)));
}
