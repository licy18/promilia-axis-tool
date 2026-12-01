import { describe, expect, it } from 'vitest';
import runtime from '../../../fixtures/client-intake/tc-1484109-switch-runtime.json';
import template from '../../../fixtures/client-intake/coverage-scenario.json';
import mechanicsPackage from '../../data/generated/verified-combat-mechanics-package.json';
import {
  bindClientActionDraft,
  verifyRuntimeExecution,
} from '../../../scripts/bind-client-action-draft.mjs';
import { runActionCoverage } from '../../../scripts/client-action-coverage.mjs';
import { installVerifiedCombatMechanicsPackage } from '../../data/verifiedCombatMechanicsPackage';
import { createMachineAxisService } from '../../machine-axis/machineAxisService';

function bind(sourceRuntime = runtime) {
  const scenario = structuredClone(template);
  scenario.team[0].characterId = 102001;
  return bindClientActionDraft({
    runtime: sourceRuntime,
    template: scenario,
    mechanicsPackage,
    draft: {
      kind: 'azpr-client-action-draft',
      actions: [
        {
          kind: 'switch',
          owner: 'hero:102001',
          targetOwner: 'hero:101010',
          startFrame: 0,
        },
      ],
    },
  });
}

describe('source switch-triggered star-carry', () => {
  it('replays a real switch and verifies both derived forms and occupancies', () => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const binding = bind();
    expect(binding.bound).toBe(true);
    expect(binding.resolutions[0].children).toHaveLength(2);
    const result = createMachineAxisService().simulate(binding.axis);
    expect(verifyRuntimeExecution(binding, result)).toEqual([]);
    expect(result.evaluation.totals.executedActionCount).toBe(3);
    result.trace.variants.selections[0].subSkillIndex = 99;
    expect(
      verifyRuntimeExecution(binding, result).some(
        i => i.code === 'source-switch-child-execution-mismatch'
      )
    ).toBe(true);
  });
  it('refuses source loss and timing drift before calling the core', () => {
    expect(bind({ ...runtime, forms: [] }).bound).toBe(false);
    const changed = structuredClone(runtime);
    changed.forms[0].timelineLengths[0].frameCount++;
    expect(bind(changed).bound).toBe(false);
  });
  it('automatically plans a star-carry through a parent switch', async () => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const service = createMachineAxisService();
    const result = await runActionCoverage({
      runtime,
      template,
      mechanicsPackage,
      owners: [{ key: 'hero:102001', name: '莉莉', forms: ['10200122:0'] }],
      formFilter: ['10200122:0'],
      simulate: axis => {
        expect(axis.actions[0].intent.kind).toBe('switch');
        return service.simulate(axis);
      },
    });
    expect(result.rows[0].status).toBe('replayed');
  });
});
