// LLM-axis read-only binder: turn an LLM-authored candidate (source config +
// loadout selection + objective + actions + initial state) into a full
// AzPrMachineAxis contract using the authoritative M12-C build pool and
// createM12cBuildSearchContract. This is NOT a search/optimizer path.
//
// Usage:
//   node scripts/llm-axis-bind.mjs --candidate <candidate.json> --output <contract.json>
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');

function readArgument(name, fallback = null) {
  const index = process.argv.indexOf(name);
  if (index < 0) return fallback;
  return process.argv[index + 1] ?? fallback;
}

const candidatePath = readArgument('--candidate');
const outputPath = readArgument('--output');
if (!candidatePath || !outputPath) {
  throw new Error('--candidate <json> and --output <path> are required');
}

const readJson = async file =>
  JSON.parse(
    await fs.readFile(
      path.isAbsolute(file) ? file : path.join(projectRoot, file),
      'utf8'
    )
  );

const candidate = await readJson(candidatePath);
const vite = await createServer({
  root: projectRoot,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

try {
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
  const outerModule = await vite.ssrLoadModule(
    '/src/machine-axis/m12cOuterSearchService.js'
  );
  const service = buildModule.createM12cOuterBuildService();
  const pool = service.pool();

  // 1) Resolve the source config and per-actor loadout constraints from the candidate.
  const selection = candidate.loadoutSelection ?? {};
  const sourceConfig = pool.teamCatalog.sourceConfigs.find(
    row => row.sourceConfigIdentity === candidate.sourceConfigIdentity
  );
  if (!sourceConfig) {
    throw new Error(
      `Unknown sourceConfigIdentity: ${candidate.sourceConfigIdentity}`
    );
  }
  const perActor = {};
  for (const actor of sourceConfig.actors) {
    const chosen = selection[actor.optimizationObjectId] ?? {};
    perActor[actor.actorSlotId] = {
      ...(chosen.kiboId == null ? {} : { kiboIds: [Number(chosen.kiboId)] }),
      ...(chosen.soulEssenceId == null
        ? {}
        : { soulEssenceIds: [Number(chosen.soulEssenceId)] }),
      ...(chosen.equipment == null
        ? {}
        : {
            equipmentIdsBySlot: Object.fromEntries(
              Object.entries(chosen.equipment).map(([slot, id]) => [
                slot,
                [Number(id)],
              ])
            ),
          }),
    };
  }
  const planResult = service.plan({
    sourceConfigIdentity: candidate.sourceConfigIdentity,
    constraints: { perActor },
  });
  if (!planResult.valid || !planResult.plan) {
    throw new Error(`Build plan invalid: ${planResult.issues.join(', ')}`);
  }
  let build = null;
  for (const b of service.iterate(planResult.plan, { maxCandidates: 1 })) {
    build = b;
    break;
  }
  if (!build) {
    throw new Error('No build candidate produced');
  }

  // 2) Bind the build into a full M12-C search contract.
  const qualificationCatalogHash = pool.authority.qualificationCatalogHash;
  const contractTemplate = await readJson(
    candidate.contractTemplatePath ??
      'work/m12-c/m12c-ai-guided-top5-fresh-20260815-1d470b22-a9f3c2e7/contract-template.json'
  );
  const bound = outerModule.createM12cBuildSearchContract({
    contractTemplate,
    build,
    objective: candidate.objective,
    initialFrontOptimizationObjectId:
      candidate.initialFrontOptimizationObjectId ?? build.actors[0].optimizationObjectId,
    initialState: candidate.initialState ?? {},
    mechanicsPackage,
    qualificationCatalogHash,
  });

  // 3) Inject LLM-authored actions and scenario identity.
  bound.actions = candidate.actions ?? [];
  if (candidate.durationFrames != null) {
    bound.scenario.durationFrames = Number(candidate.durationFrames);
  }
  if (candidate.scenarioId) bound.scenario.id = candidate.scenarioId;
  if (candidate.scenarioName) bound.scenario.name = candidate.scenarioName;
  // createM12cBuildSearchContract does not copy the mechanics profile identity;
  // restore it from the contract template so schema validation passes.
  const templateContract =
    contractTemplate.contract ?? contractTemplate.contractTemplate ?? contractTemplate;
  const templateIdentity = templateContract?.dataIdentity ?? {};
  bound.dataIdentity = {
    verifiedMechanicsPackageId:
      templateIdentity.verifiedMechanicsPackageId ?? 'azpr-tc-2026-07-18',
    verifiedMechanicsPackageHash:
      templateIdentity.verifiedMechanicsPackageHash ??
      '04794a7c3de2ddc5bfea9ba2808e33241494c228c7428ba838777486ce305216',
    mechanicsProfileId:
      templateIdentity.mechanicsProfileId ??
      'azpr-three-value-verified-tc-20260718',
    mechanicsProfileVersion:
      templateIdentity.mechanicsProfileVersion ?? 1,
  };
  bound.metadata = {
    ...(bound.metadata ?? {}),
    ...(candidate.metadata ?? {}),
    llmCandidate: {
      candidateId: candidate.candidateId ?? null,
      objective: candidate.objective,
      sourceConfigIdentity: candidate.sourceConfigIdentity,
      buildHash: build.buildHash,
      initialState: candidate.initialState ?? {},
    },
  };

  const resolved = path.isAbsolute(outputPath)
    ? outputPath
    : path.join(projectRoot, outputPath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(
    resolved,
    `${JSON.stringify(bound, null, 2)}\n`,
    'utf8'
  );
  process.stdout.write(
    `Bound ${candidate.candidateId ?? candidate.objective} -> ${resolved} (buildHash ${build.buildHash})\n`
  );
} finally {
  await vite.close();
}
