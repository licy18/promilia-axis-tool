import { describe, expect, it } from 'vitest';
import runtime from '../../../fixtures/client-intake/tc-1484109-joint-runtime.json';
import template from '../../../fixtures/client-intake/joint-coverage-scenario.json';
import mechanicsPackage from '../../data/generated/verified-combat-mechanics-package.json';
import { createInstalledActionBindings } from '../../../scripts/bind-client-action-draft.mjs';
import {
  planCoverageDraft,
  runActionCoverage,
} from '../../../scripts/client-action-coverage.mjs';
import { installVerifiedCombatMechanicsPackage } from '../../data/verifiedCombatMechanicsPackage';
import { createMachineAxisService } from '../../machine-axis/machineAxisService';

const bindings = createInstalledActionBindings(mechanicsPackage);
const owner = 'hero:101007';
const formId = '10100726:0';
const candidate = bindings.get(`${owner}|${formId}`)[0];
const plan = (changes = {}) =>
  planCoverageDraft({
    owner,
    formId,
    candidate,
    bindings,
    runtime,
    template,
    ...changes,
  });

describe('source joint pair coverage', () => {
  it('uses only the equipped partner and preserves atomic actor-first order', () => {
    expect(plan().draft.actions).toEqual([
      { owner, form: formId, startFrame: 0 },
      { owner: 'kibo:500001', form: '50000112:0', startFrame: 0 },
    ]);
    const changed = structuredClone(template);
    changed.team[0].loadout.kiboId = 500002;
    expect(plan({ template: changed }).issues[0].code).toBe(
      'joint-partner-source-unresolved'
    );
    expect(
      plan({ runtime: { ...runtime, forms: runtime.forms.slice(0, 1) } }).draft
    ).toBeNull();
  });

  it.each([
    'valid',
    'missing-contract',
    'full-toughness',
    'disabled-toughness',
  ])('checks actual runtime prerequisites: %s', async mode => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const service = createMachineAxisService();
    const scenario = structuredClone(template);
    if (mode === 'missing-contract') delete scenario.jointAttackRuntime;
    if (mode === 'full-toughness') scenario.enemy.initialToughnessRatio = 1;
    if (mode === 'disabled-toughness')
      scenario.target.toughnessMode = 'disabled';
    const result = await runActionCoverage({
      runtime,
      mechanicsPackage,
      owners: [{ key: owner, name: '芃芃', forms: [formId] }],
      formFilter: [formId],
      template: scenario,
      initialKiboEnergy: 100,
      simulate: axis => service.simulate(axis),
    });
    expect(result.rows[0].status).toBe(
      mode === 'valid' ? 'replayed' : 'runtime-rejected'
    );
    if (mode === 'valid')
      expect(result.summary.replayedWithAssumptions).toBe(1);
  });
});
