// LLM-axis: promote the r1c24 closed SP-ultimate axis (moyin 109001 main)
// to 5 different team configs, producing objective-1 Top-5 entries.
// Axis is front-only (109001), so it applies to any config; honest label:
// "109001 main-axis template, teammates not customized yet".
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const runDir = path.join(projectRoot, 'work', 'm12-c', 'llm-axis-top5-v1');
const outDir = path.join(runDir, 'candidates', 'top5', 'cycle-no-tough');
const reportDir = path.join(runDir, 'reports', 'top5', 'cycle-no-tough');

const readJson = async file =>
  JSON.parse(
    await fs.readFile(
      path.isAbsolute(file) ? file : path.join(projectRoot, file),
      'utf8'
    )
  );

const pool = await readJson(path.join(runDir, 'build-pool-dump.json'));
const qualification = await readJson(
  'src/data/generated/optimization-qualification-catalog.json'
);
const setById = Object.fromEntries(
  (qualification.cultivation.equipment.profiles ?? []).map(p => [
    p.equipmentId,
    p.setId,
  ])
);

const TARGET_CONFIGS = [
  'm12c-source-v1:101010=101010+103002=103002+109001=109001',
  'm12c-source-v1:102001=102001+103002=103002+109001=109001',
  'm12c-source-v1:102001=102001+107001=107001+109001=109001',
  'm12c-source-v1:103002=103002+107001=107001+109001=109001',
  'm12c-source-v1:103002=103002+109001=109001+112001=112001',
];

function domainByObject() {
  return Object.fromEntries(
    pool.loadoutDomains.map(d => [d.optimizationObjectId, d])
  );
}

function loadoutSelection(cfg, domains) {
  const sel = {};
  for (const actor of cfg.actors) {
    const d = domains[actor.optimizationObjectId];
    const eq = d.equipmentIdsBySlot;
    const pickSet1 = slot => {
      for (const id of eq[slot]) if (setById[id] === 1) return id;
      return eq[slot][0];
    };
    sel[actor.optimizationObjectId] = {
      kiboId: actor.optimizationObjectId === '109001' ? 500065 : d.kiboIds[0],
      soulEssenceId:
        actor.optimizationObjectId === '109001' ? 10078 : d.soulEssenceIds[0],
      equipment:
        actor.optimizationObjectId === '109001'
          ? {
              weapon: 1310121,
              top: pickSet1('top'),
              bottom: pickSet1('bottom'),
              earring: pickSet1('earring'),
              ring: pickSet1('ring'),
            }
          : {
              weapon: eq.weapon[0],
              top: eq.top[0],
              bottom: eq.bottom[0],
              earring: eq.earring[0],
              ring: eq.ring[0],
            },
    };
  }
  return sel;
}

function buildActions() {
  const chain = (idPrefix, start, groupId) => {
    const acts = [
      {
        id: `${idPrefix}-a1`,
        owner: { kind: 'actor', slotId: 'm12c-slot:109001' },
        intent: {
          kind: 'public-action',
          publicActionId: 10900101,
          actionKind: 'normal-attack',
          attackInput: { sequenceIndex: 1, groupId },
          level: 1,
        },
        schedule: { mode: 'absolute', frame: start },
      },
    ];
    for (const s of [2, 3, 4, 5]) {
      acts.push({
        id: `${idPrefix}-a${s}`,
        owner: { kind: 'actor', slotId: 'm12c-slot:109001' },
        intent: {
          kind: 'public-action',
          publicActionId: 10900101,
          actionKind: 'normal-attack',
          attackInput: { sequenceIndex: s, groupId },
          level: 1,
        },
        schedule: { mode: 'after-previous-end', offsetFrames: 0 },
      });
    }
    return acts;
  };
  const actions = [
    {
      id: 'warmup-wait',
      owner: { kind: 'system', slotId: null },
      intent: { kind: 'wait', durationFrames: 60 },
      schedule: { mode: 'absolute', frame: 0 },
    },
  ];
  // Warmup [0,1500): short (Fengjian Eagle has no def-down stacking need).
  actions.push(...chain('w-c1', 60, 'top5-w1'), ...chain('w-c2', 480, 'top5-w2'));
  actions.push({
    id: 'w-star',
    owner: { kind: 'actor', slotId: 'm12c-slot:109001' },
    intent: {
      kind: 'public-action',
      publicActionId: 10900112,
      actionKind: 'star-skill',
      level: 1,
    },
    schedule: { mode: 'absolute', frame: 1200 },
  });
  // Loop [1500,7200): 9 chains p600 + 4 stars + moyin ult @4250 + kibo ult @5450.
  for (let i = 0; i < 9; i++) {
    actions.push(...chain(`c${i}`, 1560 + i * 600, `top5-c${i}`));
  }
  for (const f of [1860, 2580, 3300, 5000]) {
    actions.push({
      id: `star-${f}`,
      owner: { kind: 'actor', slotId: 'm12c-slot:109001' },
      intent: {
        kind: 'public-action',
        publicActionId: 10900112,
        actionKind: 'star-skill',
        level: 1,
      },
      schedule: { mode: 'absolute', frame: f },
    });
  }
  actions.push({
    id: 'c-ult',
    owner: { kind: 'actor', slotId: 'm12c-slot:109001' },
    intent: {
      kind: 'public-action',
      publicActionId: 10900113,
      actionKind: 'ultimate',
      level: 1,
    },
    schedule: { mode: 'absolute', frame: 4250 },
  });
  actions.push({
    id: 'kibo-ult',
    owner: { kind: 'kibo', slotId: 'm12c-slot:109001' },
    intent: {
      kind: 'public-action',
      publicActionId: 50006501,
      actionKind: 'signature',
      level: 1,
    },
    schedule: { mode: 'absolute', frame: 5450 },
  });
  return actions;
}

const domains = domainByObject();
await fs.mkdir(outDir, { recursive: true });
await fs.mkdir(reportDir, { recursive: true });

const candidates = [];
for (const identity of TARGET_CONFIGS) {
  const cfg = pool.sourceConfigs.find(c => c.sourceConfigIdentity === identity);
  if (!cfg) throw new Error(`config not found: ${identity}`);
  const short = identity
    .replace('m12c-source-v1:', '')
    .replace(/=\d+/g, '')
    .replace(/\+/g, '-');
  candidates.push({
    runId: 'm12c-llm-axis-top5-v1',
    candidateId: `top5-${short}`,
    objective: 'cycle-dps-no-toughness',
    sourceConfigIdentity: identity,
    initialFrontOptimizationObjectId: '109001',
    durationFrames: 7200,
    scenarioId: `llm-axis-top5-${short}`,
    scenarioName: `Top-5 ${short}: 末音双大招闭合循环`,
    initialState: {
      actorSpByOptimizationObjectId: Object.fromEntries(
        cfg.actors.map(a => [
          a.optimizationObjectId,
          a.optimizationObjectId === '109001' ? 13 : 0,
        ])
      ),
    },
    loadoutSelection: loadoutSelection(cfg, domains),
    actions: buildActions(),
    metadata: {
      purpose:
        'Top-5 v2: dual-ultimate closed axis (109001 main: star-ult + Fengjian Eagle kibo-ult; teammates idle)',
      participants: cfg.actors.map(a => a.optimizationObjectId),
      llmProvenance: {
        runId: 'm12c-llm-axis-top5-v1',
        sessionId: 'dsh-llm-axis-r1',
        iteration: 23,
        objective: 'cycle-dps-no-toughness',
        rationale:
          '5700F loop + 9 chains sustain both 100-cost ultimates; weapon 1310121 (雷伤), soul 10078, kibo 500065 (highest dual-ult DPS 5106)',
      },
    },
  });
}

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
  const service = serviceModule.createMachineAxisService({
    gameData: dbGameData,
  });
  const buildModule = await vite.ssrLoadModule(
    '/src/machine-axis/m12cOuterBuildService.js'
  );
  const outerModule = await vite.ssrLoadModule(
    '/src/machine-axis/m12cOuterSearchService.js'
  );
  const buildService = buildModule.createM12cOuterBuildService();
  const poolRef = buildService.pool();
  const qualificationCatalogHash = poolRef.authority.qualificationCatalogHash;
  const contractTemplate = await readJson(
    'work/m12-c/m12c-ai-guided-top5-fresh-20260815-1d470b22-a9f3c2e7/contract-template.json'
  );
  const templateContract =
    contractTemplate.contract ?? contractTemplate.contractTemplate ?? contractTemplate;
  const templateIdentity = templateContract?.dataIdentity ?? {};

  const summary = [];
  for (const candidate of candidates) {
    const cfg = poolRef.teamCatalog.sourceConfigs.find(
      c => c.sourceConfigIdentity === candidate.sourceConfigIdentity
    );
    const perActor = {};
    for (const actor of cfg.actors) {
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
    const boundPath = path.join(outDir, `${candidate.candidateId}-bound.json`);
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
      candidateId: candidate.candidateId,
      sourceConfigIdentity: candidate.sourceConfigIdentity,
      participants: candidate.metadata.participants,
      buildHash: build.buildHash,
      validate: validation.valid === true,
      cycle: {
        valid: cycle.valid === true,
        status: cycle.status,
        formalStatus: cycle.formalStatus,
        formalScore: cycle.formalScore ?? null,
        issueCodes: (cycle.issues ?? []).map(i => i.code),
      },
    };
    summary.push(record);
    await fs.writeFile(
      path.join(reportDir, `${candidate.candidateId}.json`),
      `${JSON.stringify(record, null, 2)}\n`,
      'utf8'
    );
    process.stdout.write(
      `${candidate.candidateId}: validate=${record.validate} cycle=${record.cycle.status} score=${record.cycle.formalScore ?? '-'}\n`
    );
  }
  const summaryPath = path.join(runDir, 'reports', 'top5-cycle-no-tough-summary.json');
  await fs.writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  process.stdout.write(`Wrote Top-5 summary to ${summaryPath}\n`);
} finally {
  await vite.close();
}
