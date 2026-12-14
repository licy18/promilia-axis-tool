import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const repository = fileURLToPath(new URL('../', import.meta.url));
const sourceSnapshotId = 'cn-pc-3217420-planning';
const successorKinds = ['normal-attack', 'charged-attack', 'star-skill', 'ultimate', 'switch'];
const observationMs = 30000;
const stepMs = 20;
const rejectedTiming = [
  /来源许可窗口|受到来源输入屏蔽限制|未通过：|前台窗口释放|同刻释放|冷却尚未恢复/,
  /cooldown .* is not ready|已有切人派生技能|离场过程尚未结束|CN owner switch is blocked by its executed source/,
  /CN source input requires an active predecessor or a source-stopped main player|CN insufficient SP for action/,
];
const unavailableTiming = /存在未证实接触的卡肉冻结|已触发爆发|同帧，需要明确先后顺序|自动追击还缺少主技能切换顺序/;
const unboundReplay = error => error.name === 'Error' &&
  (/^CN /.test(error.message) || error.message === '队伍退场派生未在真实切人数量内收敛');

async function sources() {
  const [{ createCnNodeSources }, { CN_CURRENT_PLANNING_CATALOG: catalog }, draft, calculation, character, team, boss, engine, handoff, definitions, compiler, completion] =
    await Promise.all([
      import('../src/cn-search/cnSearchNodeEntry.js'), import('../src/data/cnCurrentPlanningCatalog.js'),
      import('../src/domain/cnPlanningDraft.js'), import('../src/domain/cnPlanningCalculation.js'),
      import('../src/domain/cnCharacterPlanning.js'), import('../src/domain/cnTeamPlanning.js'),
      import('../src/domain/cnBossRelease.js'), import('../src/simulation/headless/canonicalHeadlessCombatCore.js'),
      import('../src/simulation/projection/cnHandoffGuides.js'), import('../src/domain/immutableRuntimeData.js'),
      import('../src/simulation/compiler/compileCnProject.js'),
      import('../src/simulation/projection/cnActionCompletions.js'),
    ]);
  assert.equal(catalog.sourceSnapshotId, sourceSnapshotId);
  return { catalog, draft, base: calculation.CN_PLANNING_REFERENCE_BASELINE,
    ...character, ...team, ...boss, ...engine, ...handoff, ...definitions, ...compiler, ...completion,
    load: createCnNodeSources(workerData.root) };
}

function relativePoint(entry, key, point, startMs) {
  entry[`${key}DeltaMs`] = point?.inputAtMs == null ? null : point.inputAtMs - startMs;
  if (point?.effectiveAtMs != null && point.effectiveAtMs !== point.inputAtMs)
    entry[`${key}EffectiveDeltaMs`] = point.effectiveAtMs - startMs;
}

function compactGuide(guide, startMs) {
  const row = { status: guide?.status ?? 'unknown' };
  relativePoint(row, 'earliest', guide?.earliest, startMs);
  if (guide?.earliest) row.earliestRoute = guide.earliest.route;
  relativePoint(row, 'sustained', guide?.sustained, startMs);
  if (guide?.sustained) row.sustainedGesture = guide.sustained.gesture;
  relativePoint(row, 'safe', guide?.status === 'verified' ? guide.safe : null, startMs);
  if (row.safeDeltaMs != null) row.safeRoute = guide.safe.route;
  if (guide?.holdAttackConditions?.length) row.holdAttackConditions = guide.holdAttackConditions.map(condition => ({
    ordinal: condition.ordinal, frame: condition.frame, updateCount: condition.updateCount,
    firstUpdateDeltaMs: condition.firstUpdateMs - startMs, conditionalDeltaMs: condition.conditionalAtMs - startMs,
    dispatchKind: condition.dispatchKind, targetSkillId: condition.targetSkillId, targetFormIndex: condition.targetFormIndex,
  }));
  if (guide?.reasons?.length) row.reasons = [...new Set(guide.reasons)];
  if (guide?.tailContinues === true) row.tailContinues = true;
  return row;
}

function createRunner(api, bind, runOptions = {}) {
  let core, count = 0;
  return {
    get count() { return count; },
    run(actions, extra = {}) {
      const input = bind(actions, extra);
      core ??= api.createCanonicalHeadlessCombatCore({ gameData: input.gameData });
      count++;
      return core.replayCnHandoffInput(input, runOptions);
    },
  };
}

const lifeFor = (result, id) => result.simulation.cnActionProgramRuns.mainSkillLifecycles.find(row => row.actionId === id);

async function generateHero(api, characterId) {
  const hero = api.catalog.characters.find(row => row.characterId === characterId);
  assert(hero, `未找到公测角色 ${characterId}`);
  const actorId = `actor-${characterId}`;
  const partner = characterId === 199001 ? 101003 : 199001;
  const { characters: [source, partnerSource] } = await api.load({ characterIds: [characterId, partner], petIds: [] });
  const standard = successorKinds.slice(0, 4).map(kind => hero.actions.find(row => row.actionKind === kind));
  assert(standard.every(Boolean), `角色 ${characterId} 缺少四个标准输入入口`);
  const [normal] = standard;
  const options = {
    planning: api.draft.createCurrentCnPlanning(), observationMs,
    baseline: { ...api.base, initialEnergy: 100, grade: 0 },
    teamSlots: [{ characterId }],
  };
  const draft = (skillId, id, startMs, tap = false) => api.draft.createCnPlanningActionDraft({
    catalog: api.catalog, characterId, skillId, id, startMs, ...(tap ? { normalInputMode: 'tap' } : {}),
  });
  const solo = createRunner(api, (actions, extra) => api.applyCnBossReleaseScope(
    api.createCnCharacterPlanningInput({ ...options, ...extra, actions }, source)));
  const teamOptions = { ...options, teamSlots: [{ characterId }, { characterId: partner }] };
  const members = [source, partnerSource];
  const teamBase = api.snapshotRuntimeDefinition(api.prepareCnTeamPlanningBase({ ...teamOptions, actions: [] }, members));
  const compileProject = api.createCnStaticProjectCompiler(teamBase.project, teamBase.gameData);
  const team = createRunner(api, actions => api.applyCnBossReleaseScope(
    api.bindCnTeamPlanningActions({ ...teamOptions, actions }, teamBase, members, compileProject)),
  { batchTeamNormals: true, compileProject, trustedContract: true });
  const entries = [];
  const seen = new Set();
  const replayErrors = new Set();

  async function emit(prefix, kind, result = solo.run(prefix)) {
    const predecessor = prefix.at(-1);
    const life = lifeFor(result, predecessor.id);
    assert(life && Number.isSafeInteger(life.formIndex), `${hero.name}/${predecessor.id} 未获得执行形态`);
    const identity = `${characterId}:${life.skillId}:${life.controlId}:${life.formIndex}:${kind}`;
    if (seen.has(identity)) return;
    seen.add(identity);
    const { startedAtMs: startMs } = life;
    const transitions = {};
    async function guideFor(next, base, runner, anchorMs) {
      const stops = new Map();
      const unavailable = new Set();
      const guide = await api.verifyCnHandoffGuide({
        result: base, prefixKey: identity,
        query: { actorId, actionId: predecessor.id, next, ...(anchorMs != null ? { anchorMs } : {}) },
        replay(point) {
          const actionId = 'next';
          const input = next.inputType === 'switch'
            ? api.draft.createCnPlanningSwitchDraft({
              catalog: api.catalog, id: actionId, actorCharacterId: characterId, targetCharacterId: partner, startMs: point.inputAtMs,
            })
            : draft(next.skillId, actionId, point.inputAtMs, next.inputType === 1);
          let result;
          try { result = runner.run([...prefix, input]); }
          catch (error) {
            // An unresolved native ordering cannot rule the candidate out.
            if (error.message === 'CN healing source ATK is missing') {
              unavailable.add('source-healing-attack-unbound');
              return {};
            }
            if (unavailableTiming.test(error.message)) return {};
            if (rejectedTiming.some(pattern => pattern.test(error.message)))
              return { rejected: true, ...(error.message === `CN insufficient SP for action ${actionId}` ? { reason: 'insufficient-sp' } : {}) };
            if (unboundReplay(error)) {
              unavailable.add(next.inputType === 'switch' ? 'source-switch-lifecycle-unresolved' : 'source-replay-unresolved');
              return {};
            }
            // A candidate runtime failure is missing evidence for this input.
            // Baseline and generator errors outside this replay still fail the run.
            replayErrors.add(`${identity} → ${next.inputType}: ${error.message}`);
            unavailable.add(error.message === 'sharedShieldOrdinal is not defined'
              ? 'source-shield-order-unavailable' : 'source-replay-runtime-error');
            return {};
          }
          const lives = result.simulation.cnActionProgramRuns.mainSkillLifecycles;
          const group = api.projectCnSemanticMainSkillGroups({ scenario: result.compilation.scenario, lifecycles: lives })
            .find(row => row.actionId === predecessor.id);
          stops.set(point.inputAtMs, group ? group.stoppedAtMs : lifeFor(result, predecessor.id)?.stoppedAtMs);
          return { actionId, result };
        },
      });
      return { guide, stoppedAtMs: stops.get(guide?.safe?.inputAtMs), unavailable };
    }
    let naturalStopDeltaMs = null;
    function record(successorKind, { guide, stoppedAtMs, unavailable }) {
      const row = compactGuide(guide, startMs);
      if (unavailable.size) row.reasons = [...new Set([...(row.reasons ?? []), ...unavailable])];
      if (row.safeDeltaMs != null) {
        const observedStop = Number.isSafeInteger(stoppedAtMs);
        if (observedStop) row.predecessorStopDeltaMs = stoppedAtMs - startMs;
        row.stopsPredecessor = observedStop && stoppedAtMs <= guide.safe.inputAtMs &&
          naturalStopDeltaMs != null && row.predecessorStopDeltaMs < naturalStopDeltaMs;
      }
      transitions[successorKind] = row;
    }
    for (const [index, next] of standard.entries()) {
      const measured = await guideFor({
        actorId, inputType: index + 1, skillId: next.skillId,
        ...(index === 1 ? { heldSinceMs: startMs } : {}),
      }, result, solo);
      naturalStopDeltaMs ??= measured.guide?.naturalStopMs == null ? null : measured.guide.naturalStopMs - startMs;
      record(successorKinds[index], measured);
    }
    let teamResult;
    try { teamResult = team.run(prefix); }
    catch (error) { if (!unboundReplay(error)) throw error; }
    const teamLife = teamResult && lifeFor(teamResult, predecessor.id);
    const sameForm = teamLife && teamLife.controlId === life.controlId &&
      teamLife.formIndex === life.formIndex && teamLife.startedAtMs === startMs;
    const switched = sameForm
      ? await guideFor({ actorId, inputType: 'switch', targetActorId: `actor-${partner}` }, teamResult, team, startMs + stepMs)
      : { guide: null, unavailable: new Set(['source-switch-prefix-unresolved']) };
    record('switch', switched);
    const cutoffs = Object.values(transitions).filter(row => row.status === 'verified' && row.stopsPredecessor &&
      Number.isSafeInteger(row.safeDeltaMs) && row.safeDeltaMs > 0).map(row => row.safeDeltaMs);
    const bestCutoffDeltaMs = naturalStopDeltaMs == null || !cutoffs.length ? null : Math.min(naturalStopDeltaMs, ...cutoffs);
    const deltas = result.simulation.threeValueRuntimeProjection.runtimeStateSnapshots.runtimeDeltas;
    const damageTimes = deltas.filter(row => row.actorId === actorId && row.trackKey === 'enemyHpDamage' && row.timeMs >= startMs);
    const lastDamageDeltaMs = damageTimes.length ? Math.max(...damageTimes.map(row => row.timeMs)) - startMs : null;
    entries.push({ characterId, skillId: life.skillId, inputSkillId: predecessor.skillId, actionKind: kind,
      controlId: life.controlId, formIndex: life.formIndex, naturalStopDeltaMs, bestCutoffDeltaMs, lastDamageDeltaMs, transitions });
  }

  const chain = hero.normalChain;
  const chainIds = Array.from({ length: chain.maxInputs }, (_, index) => `normal-${index + 1}`);
  const seed = draft(normal.skillId, chainIds[0], 0, true);
  const planned = solo.run([seed], { normalChainAuto: { seedActionId: seed.id, ids: chainIds,
    ...(chain.repeatCounters?.length ? {} : { policy: 'source-window-bounded-normal-inputs' }) } });
  const actualNormals = planned.compilation.scenario.actions.filter(row => chainIds.includes(row.id));
  assert(actualNormals.length, `${hero.name} 未跑出普攻`);
  const prefix = [];
  for (const action of actualNormals) {
    prefix.push(draft(normal.skillId, action.id, action.startMs, true));
    await emit(prefix, normal.actionKind);
  }
  for (const move of standard.slice(1)) await emit([draft(move.skillId, 'first', 0)], move.actionKind);
  return { characterId, entries, replays: solo.count + team.count, replayErrors: [...replayErrors] };
}

function runInThread(bundle, root, ids, onResult) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(bundle, { workerData: { root, ids } });
    worker.on('message', onResult);
    worker.once('error', reject);
    worker.once('exit', code => code === 0 ? resolve() : reject(new Error(`生成线程退出 ${code}`)));
  });
}

async function main() {
  const { values } = parseArgs({ options: {
    jobs: { type: 'string' }, character: { type: 'string', multiple: true },
    output: { type: 'string' }, check: { type: 'boolean' },
  } });
  const jobs = Number(values.jobs ?? Math.min(8, availableParallelism()));
  assert(Number.isSafeInteger(jobs) && jobs >= 1, '--jobs 必须为正整数');
  assert(!values.character || values.output, '--character 抽样需要提供独立的 --output');
  const catalogPath = resolve(repository, 'src/data/cn3217420HandoffCatalog.json');
  const output = values.output ? resolve(values.output) : catalogPath;
  assert(!values.character || output !== catalogPath, '抽样不能覆盖完整目录');
  const frozen = JSON.parse(await readFile(resolve(repository, 'src/data/cn3217420PlanningCatalog.json'), 'utf8'));
  assert.equal(frozen.sourceSnapshotId, sourceSnapshotId);
  const roster = frozen.characters.map(row => row.characterId).sort((a, b) => a - b);
  assert.equal(roster.length, 23);
  const ids = values.character ? [...new Set(values.character.map(Number))].sort((a, b) => a - b) : roster;
  assert(ids.every(id => roster.includes(id)), '包含未知公测角色');
  const started = performance.now();
  const temporary = await mkdtemp(resolve(tmpdir(), 'azpr-handoff-catalog-'));
  const bundle = resolve(temporary, 'generate.mjs');
  try {
    const { build } = await import('esbuild');
    await build({ entryPoints: [fileURLToPath(import.meta.url)], outfile: bundle,
      bundle: true, platform: 'node', format: 'esm', logLevel: 'error',
      define: { 'import.meta.env': JSON.stringify({ MODE: 'cn-boss-public-beta' }) },
      alias: { '@': resolve(repository, 'src') },
      external: ['esbuild', '../../data/generated/cn-pet-sources/*', '*cnPlanningSupportedFreeInput.json'],
    });
    const lanes = Array.from({ length: Math.min(ids.length, jobs) }, () => []);
    ids.forEach((id, index) => lanes[index % lanes.length].push(id));
    const completed = new Map();
    const errors = [];
    const runs = await Promise.allSettled(lanes.map(lane => runInThread(bundle, repository, lane, result => {
      if (result.error) {
        errors.push(result.error);
        console.error(result.error);
        return;
      }
      completed.set(result.characterId, result);
      if (result.replayErrors.length) console.error(result.replayErrors.join('\n'));
      console.error(`${completed.size}/${ids.length} ${result.characterId} · ${result.entries.length} 形态 · ${result.replays} 次回放`);
    })));
    for (const run of runs) if (run.status === 'rejected') errors.push(run.reason);
    assert(!errors.length, `已完成 ${completed.size}/${ids.length}，剩余角色生成失败`);
    assert.equal(completed.size, ids.length);
    const entries = ids.flatMap(id => completed.get(id).entries);
    const header = { schemaVersion: 1, sourceSnapshotId: 'cn-pc-3217420',
      reference: { planningSourceSnapshotId: sourceSnapshotId, observationMs, stepMs, attackSpeed: 1, initialEnergy: 100, grade: 0 },
      characterIds: ids };
    const serialized = `${JSON.stringify(header).slice(0, -1)},\n"entries":[\n${entries.map(row => JSON.stringify(row)).join(',\n')}\n]}\n`;
    if (values.check) {
      const existing = (await readFile(output, 'utf8')).replaceAll('\r\n', '\n');
      assert.equal(existing, serialized, '生成结果与冻结目录不同');
    } else {
      await mkdir(dirname(output), { recursive: true });
      const pending = `${output}.${process.pid}.tmp`;
      await writeFile(pending, serialized, { encoding: 'utf8', flag: 'wx' });
      await rename(pending, output);
    }
    const statuses = Object.fromEntries(['verified', 'candidate', 'unknown', 'blocked'].map(value => [value, 0]));
    for (const entry of entries) for (const guide of Object.values(entry.transitions)) statuses[guide.status]++;
    console.log(JSON.stringify({ output, characters: ids.length, entries: entries.length, statuses,
      bytes: Buffer.byteLength(serialized), elapsedMs: Math.round(performance.now() - started) }));
  } finally {
    await unlink(bundle).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(temporary);
  }
}

if (isMainThread) await main();
else {
  const api = await sources();
  for (const id of workerData.ids) {
    try {
      parentPort.postMessage(await generateHero(api, id));
    } catch (error) {
      parentPort.postMessage({ error: `角色 ${id}：${error.message}${error.cause ? '\n' + error.cause.message : ''}` });
    }
  }
}
