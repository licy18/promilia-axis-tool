import { afterAll, beforeAll, describe, it } from 'vitest';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildCnAgentSearch } from '../../../scripts/run-cn-agent-search.mjs';

const execute = promisify(execFile);
const root = fileURLToPath(new URL('../../../', import.meta.url));
let built;

beforeAll(async () => {
  // Run the production-mode bundle in Node, the same runtime as the CLI.
  built = await buildCnAgentSearch(undefined, 'src/__tests__/cn-search/searchFixture.js');
}, 30000);

afterAll(async () => { await built?.cleanup(); });

describe.sequential('公测 3217420 搜轴', () => {
  const check = async (kind, timeout = 29000) => { await execute(process.execPath, [built.entry, root, kind], { timeout }); };
  it('proposes 20ms actions using foreground, permission, SP and cooldown', () => check('generator'));
  it('keeps direct and worker evaluations identical, including rejection and cached replay', () => check('pool'));
  it('improves fixed DPS and matches the Workbench calculation after import', () => check('fixed', 55000), 60000);
  it('finds a 15000 HP kill and matches the Workbench first-lethal event', () => check('kill', 55000), 60000);
  it('round-trips 3 heroes, 3 Kibos and the 6 cultivation inputs', () => check('cultivation', 55000), 60000);
  it('rejects unimportable or misattributed guidance seed actions without losing valid candidates', () => check('seed-actions'));
  it('reports pre-input Kibo cooldowns and preserves their remaining time', () => check('opening-cooldown'));
  it('uses the saved or legacy Workbench critical mode for a seed project', () => check('seed-critical'));
  it('rejects active and queued work and releases all worker ports on fatal failure', () => check('pool-failure'));
  it('rejects duplicate and missing action identities without hiding a same-shape valid seed', () => check('seed-identity'));
  it('reuses the cultivated team context across distinct axes with exact cold-path parity', () => check('static-context', 55000), 60000);
  it('rejects a second-cycle SP overdraw and imports a three-cycle winner with exact Workbench damage', () => check('cycle', 55000), 60000);
  it('verifies the repeating tail after a one-time opening shield', () => check('cycle-warmup-tail', 55000), 60000);
  it('keeps the selected shield warm-up round as a measured window only', () => check('cycle-warmup-score', 55000), 60000);
  it('requires two matching tail rounds after shield warm-up', () => check('cycle-warmup-short', 55000), 60000);
  it('does not count equal results across a drifting team boundary as a stable tail', () => check('cycle-boundary-drift'));
  it('keeps terminal lethal outside the damage window and rejects closure', () => check('cycle-terminal-kill', 55000), 60000);
  it('keeps a native break damage spike outside the verified steady-state ranking', () => check('cycle-break', 55000), 60000);
  it('reports equal damage with draining target toughness as a finite-window result', () => check('cycle-toughness', 55000), 60000);
  it('records the eventual break when the finite toughness test is extended by one cycle', () => check('cycle-later-break', 55000), 60000);
  it('generates legal manual inputs inside its own switch-in windows across all rounds', () => check('cycle-switch-search', 55000), 60000);
  it('keeps elapsed execution identical while ranking complete campaign windows only', () => check('clock-basis', 55000), 60000);
  it('observes Koresia 206 in the live world, clock trace, and complete report', () => check('harvest-clock', 55000), 60000);
  it('round-trips a custom campaign target through the workbench baseline and recalculates it after editing', () => check('custom-clock-window', 55000), 60000);
  it('preserves the Kibo global cooldown across the signature transition', () => check('pet-signature-cooldown'));
  it('projects Kibo self-group and battle-wide cooldowns from an actual AI cast', () => check('pet-group-cooldowns'));
});
