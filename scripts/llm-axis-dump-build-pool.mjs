// LLM-axis read-only helper: dump the authoritative M12-C outer build pool
// (35 source configs + per-object loadout domains) for LLM-authored axis authoring.
// This is NOT a search/optimizer path: it only reads the frozen qualification-derived pool.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const outputPath =
  process.argv[2] ?? path.join('work', 'm12-c', 'llm-axis-top5-v1', 'build-pool-dump.json');

const vite = await createServer({
  root: projectRoot,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

try {
  const readJson = async file =>
    JSON.parse(
      await fs.readFile(
        path.isAbsolute(file) ? file : path.join(projectRoot, file),
        'utf8'
      )
    );
  const mechanicsPackage = await readJson(
    'src/data/generated/verified-combat-mechanics-package.json'
  );
  const packageModule = await vite.ssrLoadModule(
    '/src/data/verifiedCombatMechanicsPackage.js'
  );
  packageModule.installVerifiedCombatMechanicsPackage(mechanicsPackage);

  const buildModule = await vite.ssrLoadModule(
    '/src/machine-axis/m12cOuterBuildService.js'
  );
  const service = buildModule.createM12cOuterBuildService();
  const pool = service.pool();

  const sourceConfigs = (pool.teamCatalog?.sourceConfigs ?? []).map(config => ({
    sourceConfigIdentity: config.sourceConfigIdentity,
    teamIdentity: config.teamIdentity ?? null,
    actors: (config.actors ?? []).map(actor => ({
      actorSlotId: actor.actorSlotId,
      optimizationObjectId: actor.optimizationObjectId,
      characterId: actor.characterId ?? null,
      sourceAliasCharacterId: actor.sourceAliasCharacterId ?? null,
      sourceAliasOptimizationObjectId: actor.sourceAliasOptimizationObjectId ?? null,
    })),
  }));

  const loadoutDomains = (pool.domains?.actorLoadoutDomains ?? []).map(domain => ({
    optimizationObjectId: domain.optimizationObjectId,
    characterId: domain.characterId ?? null,
    kiboIds: domain.kiboIds ?? [],
    soulEssenceIds: domain.soulEssenceIds ?? [],
    equipmentIdsBySlot: domain.equipmentIdsBySlot ?? {},
  }));

  const dump = {
    schemaVersion: 1,
    kind: 'azpr-llm-axis-build-pool-dump',
    generatedAt: new Date().toISOString(),
    poolHash: pool.poolHash ?? null,
    authority: pool.authority ?? null,
    sourceConfigCount: sourceConfigs.length,
    sourceConfigs,
    loadoutDomainCount: loadoutDomains.length,
    loadoutDomains,
  };

  const resolved = path.isAbsolute(outputPath)
    ? outputPath
    : path.join(projectRoot, outputPath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(
    resolved,
    `${JSON.stringify(dump, null, 2)}\n`,
    'utf8'
  );
  process.stdout.write(
    `Wrote build pool dump (${sourceConfigs.length} configs, ${loadoutDomains.length} domains) to ${resolved}\n`
  );
} finally {
  await vite.close();
}
