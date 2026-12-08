import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const filename = process.argv[2];
if (!filename) throw new Error('请传入原始战报路径');
const raw = readFileSync(filename);
const payload = JSON.parse(raw);
const vite = await createServer({
  mode: 'cn-boss-public-beta', server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom',
});
try {
  const { CN_CURRENT_PLANNING_CATALOG: catalog } = await vite.ssrLoadModule('/src/data/cnCurrentPlanningCatalog.js');
  const { createCnRecoveredAbyssRounds } = await vite.ssrLoadModule('/src/domain/cnRecoveredAbyssRounds.js');
  const { prepareCnRecoveredAbyssOptions } = await vite.ssrLoadModule('/src/domain/cnRecoveredAbyssCalculation.js');
  const { default: cultivation } = await vite.ssrLoadModule('/src/data/cn3217420CultivationCatalog.json');
  const { loadCnPlanningSourceLoadout } = await vite.ssrLoadModule('/src/data/cnPlanningSourceData.js');
  const { summarizeCnRecoveredBattleReport } = await vite.ssrLoadModule('/src/domain/cnRecoveredBattleReport.js');
  const { inspectCnTeamPlanning } = await vite.ssrLoadModule('/src/domain/cnCharacterPlanning.js');
  const { createCnPlanningWorkerRuntime } = await vite.ssrLoadModule('/src/features/workbench/cnPlanningWorkerRuntime.js');
  const { tables: { skill_entry: skillEntries } } = await loadCnPlanningSourceLoadout(catalog.sourceSnapshotId);
  const runtime = createCnPlanningWorkerRuntime();
  const rounds = [];
  for (const round of createCnRecoveredAbyssRounds(payload, catalog)) {
    const selected = { room: round.room, startLine: round.startLine, targets: [] };
    const options = prepareCnRecoveredAbyssOptions({ round, catalog, cultivation, skillEntries });
    selected.observed = summarizeCnRecoveredBattleReport(round.log);
    selected.inputValidation = inspectCnTeamPlanning(options).issues;
    selected.switches = options.actions.filter(action => action.type === 'switch').map(({id, startMs, recoveredInputTiming}) =>
      ({ id, startMs, ...recoveredInputTiming, sourceLine: round.log.events[recoveredInputTiming.sourceSequence - 1]?.sourceLine }));
    selected.actionsWithCollision = options.recoveredAbyssCasts.casts.filter(cast => cast.startMs !== cast.recoveredInputTiming.snappedMs);
    selected.actorEvidence = Object.entries(options.recoveredAbyssCasts.actors)
      .map(([id, { referenceCharacterLevel, levelSource, initialEnergySource }]) => ({
        id: Number(id), levelSource, referenceCharacterLevel, initialEnergySource, baseline: options.baselinesByCharacter[id],
      }));
    for (const target of round.enemies.filter((enemy, index, all) => all.findIndex(item => item.packId === enemy.packId) === index)) {
      const { enemyId, packId, level, name, maxHp, toughness, objectIndex, source } = target;
      const targetOptions = { ...options,
        baseline: { ...options.baseline, targetEnemyPreset: { enemyId, packId, level, abyssRoomId: round.room.roomId } } };
      const result = await runtime({ kind: 'cn-planning', bossScope: true, options: targetOptions, fileName: '深渊战报复算' });
      const { report, performance } = result;
      const entry = { name, enemyId, packId, maxHp, toughness, sourceLine: source.line, objectIndex,
        observed: summarizeCnRecoveredBattleReport(round.log, target.unitId), performance,
        ...(report ? { reference: { appliedTotals: report.appliedTotals, rawTotals: report.totals, actions: report.actions.length,
          computedHits: report.deltas.filter(delta => delta.trackKey === 'enemyHpDamage').length,
          identity: report.identity, effectiveCasts: report.mainSkillLifecycles.length, evidence: report.recoveredAbyssCalculation,
          weakBreakParams: report.targetWeakBreak?.parameters,
          breakTransitions: report.targetWeakBreak?.transitions,
          unmatchedPredictedTriggers: report.triggeredSkillCasts.filter(cast => cast.executionStatus === 'pending-main-skill-cast').length,
          skippedByRuntime: report.skippedSourceInputs?.runs?.length,
          defense: report.targetEnemyPreset.stats.targetDefense,
        } } : { error: result.error }),
      };
      console.log(round.room.roomId, entry.name, report ? {
        hpDamage: entry.reference.appliedTotals.enemyHpDamage, casts: entry.reference.actions,
        firstBreakMs: entry.reference.breakTransitions.find(row => row.to === 'breaking')?.timeMs ?? null,
      } : entry.error);
      selected.targets.push(entry);
    }
    rounds.push(selected);
  }
  if (!rounds.length) throw new Error('战报未匹配已验证的深渊房间');
  const report = { sourceSha256: createHash('sha256').update(raw).digest('hex'), captureBuildVerified: false,
    coreBuild: catalog.dataBuild, rounds };
  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(report, null, 2) + '\n', 'utf8');
} finally {
  await vite.close();
}
