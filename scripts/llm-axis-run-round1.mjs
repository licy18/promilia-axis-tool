// LLM-axis round-1 batch verifier: bind + validate + cycle for all 35
// template-baseline candidates of objective cycle-dps-no-toughness.
// Uses the same canonical core as the CLI (read-only; no search/optimizer).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const runDir = path.join(projectRoot, 'work', 'm12-c', 'llm-axis-top5-v1');
const candidateDir = path.join(runDir, 'candidates', 'round1', 'cycle-no-tough');
const reportDir = path.join(runDir, 'reports', 'round1', 'cycle-no-tough');

const readJson = async file =>
  JSON.parse(await fs.readFile(path.join(projectRoot, file), 'utf8'));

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

  // Same game-data wiring as the search CLI so scoring/loadout resolution
  // matches the authoritative path.
  const readFrozen = async name =>
    JSON.parse(
      await fs.readFile(
        path.join(projectRoot, 'src', 'data', 'database', `${name}.json`),
        'utf8'
      )
    );
  const dbGameData = {
    characters: (await readFrozen('characters')).items,
    skills: (await readFrozen('skills')).items,
    kibos: (await readFrozen('kibos')).items,
    enemies: (await readFrozen('enemies')).items,
    elements: (await readFrozen('elements')).items,
    equipment: (await readFrozen('equipment')).items,
    soulessences: (await readFrozen('soulessences')).items,
  };
  const factoryModule = await vite.ssrLoadModule(
    '/src/domain/workbenchProjectFactory.js'
  );
  factoryModule.setWorkbenchInjectedGameData(dbGameData);

  const serviceModule = await vite.ssrLoadModule(
    '/src/machine-axis/machineAxisService.js'
  );
  const service = serviceModule.createMachineAxisService({ gameData: dbGameData });

  const buildModule = await vite.ssrLoadModule(
    '/src/machine-axis/m12cOuterBuildService.js'
  );
  const outerModule = await vite.ssrLoadModule(
    '/src/machine-axis/m12cOuterSearchService.js'
  );
  const buildService = buildModule.createM12cOuterBuildService();
  const pool = buildService.pool();
  const qualificationCatalogHash = pool.authority.qualificationCatalogHash;

  const contractTemplate = await readJson(
    'work/m12-c/m12c-ai-guided-top5-fresh-20260815-1d470b22-a9f3c2e7/contract-template.json'
  );
  const templateContract =
    contractTemplate.contract ?? contractTemplate.contractTemplate ?? contractTemplate;
  const templateIdentity = templateContract?.dataIdentity ?? {};

  const candidateFiles = (await fs.readdir(candidateDir))
    .filter(f => f.startsWith('r1c1-') && f.endsWith('.json'))
    .sort();

  await fs.mkdir(reportDir, { recursive: true });
  const summary = [];
  for (const file of candidateFiles) {
    const candidate = JSON.parse(
      await fs.readFile(path.join(candidateDir, file), 'utf8')
    );
    const record = {
      candidateId: candidate.candidateId,
      objective: candidate.objective,
      sourceConfigIdentity: candidate.sourceConfigIdentity,
    };
    try {
      // Bind (mirror of llm-axis-bind.mjs).
      const sourceConfig = pool.teamCatalog.sourceConfigs.find(
        row => row.sourceConfigIdentity === candidate.sourceConfigIdentity
      );
      const perActor = {};
      for (const actor of sourceConfig.actors) {
        const chosen = candidate.loadoutSelection?.[actor.optimizationObjectId] ?? {};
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
      const planResult = buildService.plan({
        sourceConfigIdentity: candidate.sourceConfigIdentity,
        constraints: { perActor },
      });
      let build = null;
      for (const b of buildService.iterate(planResult.plan, { maxCandidates: 1 })) {
        build = b;
        break;
      }
      const bound = outerModule.createM12cBuildSearchContract({
        contractTemplate,
        build,
        objective: candidate.objective,
        initialFrontOptimizationObjectId: candidate.initialFrontOptimizationObjectId,
        initialState: candidate.initialState ?? {},
        mechanicsPackage,
        qualificationCatalogHash,
      });
      bound.actions = candidate.actions ?? [];
      bound.scenario.durationFrames = Number(candidate.durationFrames);
      bound.scenario.id = candidate.scenarioId;
      bound.scenario.name = candidate.scenarioName;
      bound.dataIdentity = {
        verifiedMechanicsPackageId:
          templateIdentity.verifiedMechanicsPackageId ?? 'azpr-tc-2026-07-18',
        verifiedMechanicsPackageHash:
          templateIdentity.verifiedMechanicsPackageHash ??
          '04794a7c3de2ddc5bfea9ba2808e33241494c228c7428ba838777486ce305216',
        mechanicsProfileId:
          templateIdentity.mechanicsProfileId ?? 'azpr-three-value-verified-tc-20260718',
        mechanicsProfileVersion: templateIdentity.mechanicsProfileVersion ?? 1,
      };
      bound.metadata = { ...(bound.metadata ?? {}), ...(candidate.metadata ?? {}) };
      record.buildHash = build.buildHash;

      const validation = service.validate(bound);
      record.validate = {
        valid: validation.valid === true,
        issueCodes: (validation.issues ?? []).map(i => i.code),
      };

      const cycle = service.evaluateCycle(
        {
          schemaVersion: 1,
          contractName: 'AzPrMachineAxisCycleDps',
          kind: 'azpr-machine-axis-cycle-dps',
          contract: bound,
          loop: { startFrame: 60, endFrame: 570 },
          options: { criticalPolicy: 'expected' },
        },
        { criticalPolicy: 'expected' }
      );
      record.cycle = {
        valid: cycle.valid === true,
        status: cycle.status,
        formalStatus: cycle.formalStatus,
        formalScore:
          cycle.formalScore ??
          cycle.samples?.[0]?.proof?.formalScore ??
          null,
        issueCodes: (cycle.issues ?? []).map(i => i.code),
        warningCodes: (cycle.warnings ?? []).map(i => i.code),
      };
    } catch (error) {
      record.error = String(error?.message ?? error);
    }
    summary.push(record);
    const line = `${record.candidateId}: validate=${record.validate?.valid ?? 'ERR'} cycle=${record.cycle?.status ?? 'ERR'} score=${record.cycle?.formalScore ?? '-'}`;
    process.stdout.write(`${line}\n`);
    await fs.writeFile(
      path.join(reportDir, `${record.candidateId}.json`),
      `${JSON.stringify(record, null, 2)}\n`,
      'utf8'
    );
  }
  const summaryPath = path.join(runDir, 'reports', 'round1-cycle-summary.json');
  await fs.writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  process.stdout.write(
    `Wrote ${summary.length} records to ${summaryPath}\n`
  );
} finally {
  await vite.close();
}
