// LLM-axis round-1 expander: generate one template-baseline candidate per
// source config (35) for objective cycle-dps-no-toughness. The axis template
// is the LLM-authored 109001 five-hit normal chain; loadout selection is the
// first admissible item per domain. Honest labeling: template baseline, not
// team-customized axes (customization happens in later iterations).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const runDir = path.join(projectRoot, 'work', 'm12-c', 'llm-axis-top5-v1');
const poolDumpPath = path.join(runDir, 'build-pool-dump.json');
const outDir = path.join(runDir, 'candidates', 'round1', 'cycle-no-tough');

const dump = JSON.parse(await fs.readFile(poolDumpPath, 'utf8'));

function firstEquipment(domain) {
  const equipment = {};
  for (const slot of ['weapon', 'top', 'bottom', 'earring', 'ring']) {
    const ids = domain.equipmentIdsBySlot?.[slot] ?? [];
    if (ids.length === 0) throw new Error(`no equipment for slot ${slot}`);
    equipment[slot] = ids[0];
  }
  return equipment;
}

function createActions() {
  const chain = [
    { id: 'moyin-a1', seq: 1, frame: 60 },
    { id: 'moyin-a2', seq: 2 },
    { id: 'moyin-a3', seq: 3 },
    { id: 'moyin-a4', seq: 4 },
    { id: 'moyin-a5', seq: 5 },
  ];
  const actions = [
    {
      id: 'warmup-wait',
      owner: { kind: 'system', slotId: null },
      intent: { kind: 'wait', durationFrames: 60 },
      schedule: { mode: 'absolute', frame: 0 },
    },
  ];
  for (const step of chain) {
    actions.push({
      id: step.id,
      owner: { kind: 'actor', slotId: 'm12c-slot:109001' },
      intent: {
        kind: 'public-action',
        publicActionId: 10900101,
        actionKind: 'normal-attack',
        attackInput: { sequenceIndex: step.seq, groupId: 'moyin-cycle' },
        level: 1,
      },
      schedule:
        step.frame != null
          ? { mode: 'absolute', frame: step.frame }
          : { mode: 'after-previous-end', offsetFrames: 0 },
    });
  }
  return actions;
}

const domainsByObject = Object.fromEntries(
  dump.loadoutDomains.map(d => [d.optimizationObjectId, d])
);

const candidates = [];
let index = 0;
for (const config of dump.sourceConfigs) {
  index += 1;
  const roles = config.actors.map(a => a.optimizationObjectId).join('-');
  const loadoutSelection = {};
  for (const actor of config.actors) {
    const domain = domainsByObject[actor.optimizationObjectId];
    if (!domain) throw new Error(`no domain for ${actor.optimizationObjectId}`);
    loadoutSelection[actor.optimizationObjectId] = {
      kiboId: domain.kiboIds[0],
      soulEssenceId: domain.soulEssenceIds[0],
      equipment: firstEquipment(domain),
    };
  }
  const candidate = {
    runId: 'm12c-llm-axis-top5-v1',
    candidateId: `r1c1-cfg${String(index).padStart(2, '0')}-${roles}`,
    objective: 'cycle-dps-no-toughness',
    sourceConfigIdentity: config.sourceConfigIdentity,
    initialFrontOptimizationObjectId: '109001',
    durationFrames: 1800,
    scenarioId: `llm-axis-r1-c1-cfg${index}`,
    scenarioName: `LLM template baseline cfg${index}: ${roles}`,
    initialState: {
      actorSpByOptimizationObjectId: Object.fromEntries(
        config.actors.map(a => [a.optimizationObjectId, 0])
      ),
    },
    loadoutSelection,
    actions: createActions(),
    metadata: {
      purpose: 'LLM round-1 template baseline (109001 five-hit chain), team-customization deferred',
      participants: config.actors.map(a => a.optimizationObjectId),
      llmProvenance: {
        runId: 'm12c-llm-axis-top5-v1',
        sessionId: 'dsh-llm-axis-r1',
        iteration: 1,
        objective: 'cycle-dps-no-toughness',
        rationale:
          'Template baseline across all 35 source configs to establish per-config bindability and baseline DPS; axis not yet team-customized',
      },
    },
  };
  candidates.push(candidate);
}

await fs.mkdir(outDir, { recursive: true });
let written = 0;
for (const candidate of candidates) {
  const file = path.join(outDir, `${candidate.candidateId}.json`);
  await fs.writeFile(file, `${JSON.stringify(candidate, null, 2)}\n`, 'utf8');
  written += 1;
}
process.stdout.write(`Expanded ${written} round-1 candidates to ${outDir}\n`);
