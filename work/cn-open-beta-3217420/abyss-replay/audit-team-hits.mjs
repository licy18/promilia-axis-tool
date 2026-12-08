import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { createServer } from 'vite';

const [output, ...inputs] = process.argv.slice(2);
if (!output || !inputs.length) throw new Error('请指定输出路径和分路战报路径');
const vite = await createServer({
  mode: 'cn-boss-public-beta', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null, ws: false },
});
try {
  const load = file => vite.ssrLoadModule('/src/' + file);
  const { CN_CURRENT_PLANNING_CATALOG: catalog } = await load('data/cnCurrentPlanningCatalog.js');
  const { createCnRecoveredAbyssRounds } = await load('domain/cnRecoveredAbyssRounds.js');
  const { prepareCnRecoveredAbyssOptions } = await load('domain/cnRecoveredAbyssCalculation.js');
  const { default: cultivation } = await load('data/cn3217420CultivationCatalog.json');
  const { loadCnPlanningSourceLoadout } = await load('data/cnPlanningSourceData.js');
  const { createCnPlanningWorkerRuntime } = await load('features/workbench/cnPlanningWorkerRuntime.js');
  const { tables: { skill_entry: skillEntries } } = await loadCnPlanningSourceLoadout(catalog.sourceSnapshotId);
  const runtime = createCnPlanningWorkerRuntime();
  const results = [];
  for (const input of inputs) {
    const bytes = readFileSync(input), payload = JSON.parse(bytes);
    const rounds = createCnRecoveredAbyssRounds(payload, catalog);
    if (rounds.length !== 1) throw new Error(`${basename(input)} 没有唯一可验证的分路`);
    const [round] = rounds;
    const output = {
      filename: basename(input), sha256: createHash('sha256').update(bytes).digest('hex'),
      roomId: round.room.roomId, environment: round.room.environment.name,
      actors: round.combatants.map(hero => ({ name: hero.name, characterId: hero.configurationId,
        level: hero.characterSnapshot?.level ?? null, grade: hero.grade })),
      observedDamage: 0, contactCount: 0, calculatedContactCount: 0, exactCount: 0, withinOneCount: 0,
      observedDamageCompared: 0, calculatedDamageCompared: 0, baselineExactCount: 0, targets: [],
    };
    for (const [index, target] of round.enemies.entries()) {
      const options = prepareCnRecoveredAbyssOptions({ round, catalog, cultivation, skillEntries, target, recordedContacts: true });
      const before = { ...options, recoveredAbyssCasts: { ...options.recoveredAbyssCasts, observedProperties: null } };
      const result = await runtime({ kind: 'cn-planning', options, bossScope: true });
      const baseline = await runtime({ kind: 'cn-planning', options: before, bossScope: true });
      if (!result.ok || !baseline.ok) throw new Error(result.error ?? baseline.error);
      const audit = result.report.recordedDamageAudit;
      const beforeById = new Map(baseline.report.recordedDamageAudit.rows.map(row => [row.id, row.calculatedDamage]));
      const observedDamage = options.observedDamageContacts.reduce((sum, row) => sum + row.hpDamage, 0);
      output.observedDamage += observedDamage;
      output.contactCount += audit.contactCount;
      output.calculatedContactCount += audit.rows.length;
      output.exactCount += audit.exactCount;
      output.withinOneCount += audit.rows.filter(row => Math.abs(row.difference) <= 1).length;
      output.observedDamageCompared += audit.observedDamageCompared;
      output.calculatedDamageCompared += audit.calculatedDamageCompared;
      output.baselineExactCount += baseline.report.recordedDamageAudit.exactCount;
      output.targets.push({ name: target.name, index: index + 1, enemyId: target.enemyId, packId: target.packId,
        spawnObjectId: target.spawnObjectId, hp: target.maxHp, toughness: target.toughness, observedDamage,
        propertyCommands: options.recoveredAbyssCasts.observedProperties.commands.length,
        unsupportedProperties: Object.fromEntries(options.recoveredAbyssCasts.observedProperties.pending.map(row =>
          [row.elementId, row.reason])),
        ...audit, rows: audit.rows.map(row => ({ ...row, beforeDynamicProperties: beforeById.get(row.id) })),
      });
    }
    results.push(output);
    const { targets, ...summary } = output;
    console.log(JSON.stringify(summary));
  }
  writeFileSync(output, JSON.stringify({ coreBuild: catalog.dataBuild, rounds: results }, null, 2) + '\n', 'utf8');
} finally {
  await vite.close();
}
