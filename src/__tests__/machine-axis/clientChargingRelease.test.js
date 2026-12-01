import { describe, expect, it } from 'vitest';
import source from '../../../fixtures/client-intake/tc-1484109-miti-release-source.json';
import template from '../../../fixtures/client-intake/coverage-scenario.json';
import profile from '../../../scripts/client/profiles/cb2-actions.json';
import mechanicsPackage from '../../data/generated/verified-combat-mechanics-package.json';
import { compileInputForm } from '../../../scripts/client-action-runtime.mjs';
import {
  resolveClientChargingRelease,
  bindClientActionDraft,
  verifyRuntimeExecution,
} from '../../../scripts/bind-client-action-draft.mjs';
import { runActionCoverage } from '../../../scripts/client-action-coverage.mjs';
import { installVerifiedCombatMechanicsPackage } from '../../data/verifiedCombatMechanicsPackage';
import { createMachineAxisService } from '../../machine-axis/machineAxisService';

function runtime() {
  const profileResolution = {
    profile,
    compatible: true,
    codes: {
      interrupt: 3,
      continuous: 0,
      wait: 0,
      immediately: 1,
      charging: 4,
    },
    sourceBuilds: [source.sourceBuild],
  };
  return {
    kind: 'azpr-client-action-runtime',
    profileResolution,
    forms: source.forms.map(form => compileInputForm(form, profileResolution)),
  };
}

describe('source charging release through the installed core', () => {
  it.each([
    [0, '10800310:1'],
    [25, '10800310:1'],
    [28, '10800310:1'],
    [29, '10800341:0'],
    [52, '10800341:0'],
    [66, '10800341:0'],
    [67, '10800342:0'],
    [208, '10800342:0'],
  ])('selects source-order release at %i', (releaseFrame, executionForm) => {
    expect(
      resolveClientChargingRelease({
        runtime: runtime(),
        mechanicsPackage,
        ownerId: 108003,
        formId: '10800310:0',
        releaseFrame,
      })
    ).toMatchObject({ ready: true, executionForm });
  });
  it('rejects missing frames, end boundaries, source drift and unknown precedence', () => {
    const resolve = (r, p, releaseFrame) =>
      resolveClientChargingRelease({
        runtime: r,
        mechanicsPackage: p,
        ownerId: 108003,
        formId: '10800310:0',
        releaseFrame,
      });
    for (const frame of [undefined, null, '29', -1, 209])
      expect(resolve(runtime(), mechanicsPackage, frame).ready).toBe(false);
    const changed = runtime();
    changed.forms[0].chargingWindows[1].startFrame++;
    expect(resolve(changed, mechanicsPackage, 29).reason).toBe(
      'source-runtime-charging-window-difference'
    );
    const missing = runtime();
    missing.forms = missing.forms.filter(form => form.id !== '10800341:0');
    expect(resolve(missing, mechanicsPackage, 29).ready).toBe(false);
    const pack = structuredClone(mechanicsPackage);
    pack.actionVariantGraph.chargingReleaseBindings.find(
      binding => binding.ownerId === 108003
    ).precedence = 'unknown';
    expect(resolve(runtime(), pack, 29).ready).toBe(false);
  });
  it('automatically binds and actually replays all three release targets', async () => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const service = createMachineAxisService();
    const result = await runActionCoverage({
      runtime: runtime(),
      mechanicsPackage,
      template,
      owners: [
        {
          key: 'hero:108003',
          name: '米蒂',
          forms: ['10800310:1', '10800341:0', '10800342:0'],
        },
      ],
      formFilter: ['10800310:1', '10800341:0', '10800342:0'],
      initialKiboEnergy: 100,
      simulate: axis => service.simulate(axis),
    });
    expect(result.rows).toHaveLength(3);
    expect(result.rows.map(row => row.status)).toEqual([
      'replayed',
      'replayed',
      'replayed',
    ]);
    expect(result.rows.every(row => row.totals.skippedActionCount === 0)).toBe(
      true
    );
  });
  it('retains the requested wrapper and separately verifies the executed release form', () => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const scenario = structuredClone(template);
    scenario.team[0].characterId = 108003;
    const binding = bindClientActionDraft({
      runtime: runtime(),
      mechanicsPackage,
      template: scenario,
      draft: {
        kind: 'azpr-client-action-draft',
        actions: [
          {
            owner: 'hero:108003',
            form: '10800310:0',
            startFrame: 16,
            releaseInputFrame: 29,
            physicalInput: {
              mode: 'hold',
              pressFrame: 0,
              executionFrame: 16,
              releaseFrame: null,
            },
          },
        ],
      },
    });
    expect(binding.bound).toBe(true);
    expect(binding.resolutions[0]).toMatchObject({
      sourceForm: '10800310:0',
      executionForm: '10800341:0',
    });
    const run = createMachineAxisService().simulate(binding.axis);
    expect(verifyRuntimeExecution(binding, run)).toEqual([]);
    run.actionResolutions[0].resolvedControlSkillId = 10800342;
    expect(
      verifyRuntimeExecution(binding, run).some(
        issue => issue.code === 'source-to-runtime-form-mismatch'
      )
    ).toBe(true);
  });
});
