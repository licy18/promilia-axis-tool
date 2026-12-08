// LLM-axis: compare kibo choices in the r1c29b dual-ultimate structure.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const runDir = path.join(projectRoot, 'work', 'm12-c', 'llm-axis-top5-v1');
const outDir = path.join(runDir, 'candidates', 'kibo-compare');

const readJson = async file =>
  JSON.parse(await fs.readFile(path.join(projectRoot, file), 'utf8'));

const base = JSON.parse(
  await fs.readFile(
    path.join(runDir, 'candidates', 'round2', 'cycle-no-tough', 'r1c29-dual-5700.json'),
    'utf8'
  )
);
// base file holds r1c29b structure (stars 1860/2580/3300/5000, c-ult 4250, kibo-ult 5450)

const KIBOS = [
  { id: 500324, sig: 50032401, name: '伊欧利安' },
  { id: 500065, sig: 50006501, name: '风剪鹰' },
  { id: 500128, sig: 50012802, name: '岚灵偶' },
  { id: 500296, sig: 50029601, name: '帕莫拉' },
  { id: 500131, sig: 50013101, name: '环影猴' },
];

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
  const packageModule = await vite.ssrLoadModule('/src/data/verifiedCombatMechanicsPackage.js');
  packageModule.installVerifiedCombatMechanicsPackage(mechanicsPackage);
  const readFrozen = async name =>
    JSON.parse(await fs.readFile(path.join(projectRoot, 'src', 'data', 'database', `${name}.json`), 'utf8'));
  const dbGameData = {
    characters: (await readFrozen('characters')).items,
    skills: (await readFrozen('skills')).items,
    kibos: (await readFrozen('kibos')).items,
    enemies: (await readFrozen('enemies')).items,
    elements: (await readFrozen('elements')).items,
    equipment: (await readFrozen('equipment')).items,
    soulessences: (await readFrozen('soulessences')).items,
  };
  const factoryModule = await vite.ssrLoadModule('/src/domain/workbenchProjectFactory.js');
  factoryModule.setWorkbenchInjectedGameData(dbGameData);
  const serviceModule = await vite.ssrLoadModule('/src/machine-axis/machineAxisService.js');
  const service = serviceModule.createMachineAxisService({ gameData: dbGameData });
  const buildModule = await vite.ssrLoadModule('/src/machine-axis/m12cOuterBuildService.js');
  const outerModule = await vite.ssrLoadModule('/src/machine-axis/m12cOuterSearchService.js');
  const buildService = buildModule.createM12cOuterBuildService();
  const pool = buildService.pool();
  const qualificationCatalogHash = pool.authority.qualificationCatalogHash;
  const contractTemplate = await readJson(
    'work/m12-c/m12c-ai-guided-top5-fresh-20260815-1d470b22-a9f3c2e7/contract-template.json'
  );
  const templateContract = contractTemplate.contract ?? contractTemplate.contractTemplate ?? contractTemplate;
  const templateIdentity = templateContract?.dataIdentity ?? {};

  await fs.mkdir(outDir, { recursive: true });
  const results = [];
  for (const kb of KIBOS) {
    const candidate = JSON.parse(JSON.stringify(base));
    candidate.candidateId = `kibo-${kb.name}`;
    candidate.scenarioId = `llm-axis-kibo-${kb.id}`;
    candidate.loadoutSelection['109001'].kiboId = kb.id;
    candidate.actions.find(a => a.id === 'kibo-ult').intent.publicActionId = kb.sig;
    const cfg = pool.teamCatalog.sourceConfigs.find(
      c => c.sourceConfigIdentity === candidate.sourceConfigIdentity
    );
    const perActor = {};
    for (const actor of cfg.actors) {
      const chosen = candidate.loadoutSelection?.[actor.optimizationObjectId] ?? {};
      perActor[actor.actorSlotId] = {
        ...(chosen.kiboId == null ? {} : { kiboIds: [Number(chosen.kiboId)] }),
        ...(chosen.soulEssenceId == null ? {} : { soulEssenceIds: [Number(chosen.soulEssenceId)] }),
        ...(chosen.equipment == null
          ? {}
          : { equipmentIdsBySlot: Object.fromEntries(Object.entries(chosen.equipment).map(([slot, id]) => [slot, [Number(id)]])) }),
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
      verifiedMechanicsPackageId: templateIdentity.verifiedMechanicsPackageId ?? 'azpr-tc-2026-07-18',
      verifiedMechanicsPackageHash: templateIdentity.verifiedMechanicsPackageHash ?? '04794a7c3de2ddc5bfea9ba2808e33241494c228c7428ba838777486ce305216',
      mechanicsProfileId: templateIdentity.mechanicsProfileId ?? 'azpr-three-value-verified-tc-20260718',
      mechanicsProfileVersion: templateIdentity.mechanicsProfileVersion ?? 1,
    };
    bound.metadata = { ...(bound.metadata ?? {}), ...(candidate.metadata ?? {}) };
    const boundPath = path.join(outDir, `${kb.name}-bound.json`);
    await fs.writeFile(boundPath, `${JSON.stringify(bound, null, 2)}\n`, 'utf8');

    const validation = service.validate(bound);
    const cycle = service.evaluateCycle(
      {
        schemaVersion: 1,
        contractName: 'AzPrMachineAxisCycleDps',
        kind: 'azpr-machine-axis-cycle-dps',
        contract: bound,
        loop: { startFrame: 1500, endFrame: 7200 },
        options: { criticalPolicy: 'expected' },
      },
      { criticalPolicy: 'expected' }
    );
    const record = {
      kiboId: kb.id,
      name: kb.name,
      signatureId: kb.sig,
      validate: validation.valid === true,
      cycle: {
        valid: cycle.valid === true,
        status: cycle.status,
        formalScore: cycle.formalScore ?? null,
        issueCodes: (cycle.issues ?? []).map(i => i.code),
      },
    };
    results.push(record);
    process.stdout.write(
      `${kb.name}: validate=${record.validate} cycle=${record.cycle.status} score=${record.cycle.formalScore ?? '-'} issues=${record.cycle.issueCodes.join(';') || 'none'}\n`
    );
  }
  const summaryPath = path.join(runDir, 'reports', 'kibo-compare-dual-ult.json');
  await fs.writeFile(summaryPath, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
  process.stdout.write(`Wrote ${summaryPath}\n`);
} finally {
  await vite.close();
}
