import { describe, expect, it } from 'vitest';
import sourceForms from '../../../fixtures/client-intake/tc-1484109-source-forms.json';
import lilyChargedSource from '../../../fixtures/client-intake/tc-1484109-lily-charged-source.json';
import hanNormalSource from '../../../fixtures/client-intake/tc-1484109-han-normal-source.json';
import templateSource from '../../../fixtures/machine-axis/m11-b-three-actor-authority.json';
import mechanicsPackage from '../../data/generated/verified-combat-mechanics-package.json';
import profile from '../../../scripts/client/profiles/cb2-actions.json';
import coverageScenario from '../../../fixtures/client-intake/coverage-scenario.json';
import { runActionCoverage } from '../../../scripts/client-action-coverage.mjs';
import { installVerifiedCombatMechanicsPackage } from '../../data/verifiedCombatMechanicsPackage';
import { createMachineAxisService } from '../../machine-axis/machineAxisService';
import { compileInputForm } from '../../../scripts/client-action-runtime.mjs';
import {
  bindClientActionDraft,
  verifyRuntimeBinding,
} from '../../../scripts/bind-client-action-draft.mjs';

function runtime() {
  const profileResolution = {
    profile,
    codes: { interrupt: 3, continuous: 0, wait: 0, immediately: 1 },
    sourceBuilds: [sourceForms.sourceBuild],
    compatible: true,
  };
  return {
    kind: 'azpr-client-action-runtime',
    profileResolution,
    forms: [
      ...new Map(
        [...sourceForms.forms, ...hanNormalSource.forms].map(form => [
          form.id,
          form,
        ])
      ).values(),
    ].map(form => compileInputForm(form, profileResolution)),
  };
}

describe('source-discovered actions through the existing combat core', () => {
  it('plans a real held input and rejects a shortened hold through the same production core', async () => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const compiled = runtime();
    compiled.forms.push(
      compileInputForm(lilyChargedSource, compiled.profileResolution)
    );
    const service = createMachineAxisService();
    let actualAxis;
    const result = await runActionCoverage({
      runtime: compiled,
      owners: [{ key: 'hero:102001', name: '莉莉', forms: ['10200110:0'] }],
      formFilter: ['10200110:0'],
      mechanicsPackage,
      template: coverageScenario,
      initialKiboEnergy: 100,
      simulate: axis => {
        actualAxis = structuredClone(axis);
        return service.simulate(axis);
      },
    });
    expect(result.rows[0].status).toBe('replayed');
    expect(actualAxis.actions[0].intent.physicalInput).toMatchObject({
      mode: 'hold',
      pressFrame: 0,
      executionFrame: 16,
    });
    expect(result.rows[0].totals.skippedActionCount).toBe(0);
    actualAxis.actions[0].intent.physicalInput.pressFrame = 15;
    const rejected = service.simulate(actualAxis);
    expect(rejected.actionLegalityProof.passed).toBe(false);
    expect(
      rejected.actionLegalityProof.issues.map(issue => issue.code)
    ).toContain('charged-input-threshold-not-reached');
  });
  it('automatically replays the source normal prefix and Kibo action in isolated scenarios', async () => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const service = createMachineAxisService();
    const result = await runActionCoverage({
      runtime: runtime(),
      owners: [
        { key: 'hero:101003', name: '寒悠悠', forms: ['10100302:0'] },
        { key: 'kibo:500001', name: '迅狼', forms: ['50000102:0'] },
      ],
      mechanicsPackage,
      template: coverageScenario,
      initialKiboEnergy: 100,
      simulate: axis => service.simulate(axis),
    });
    const han = result.rows.find(row => row.form === '10100302:0');
    const hanA4 = result.rows.find(row => row.form === '10100304:0');
    const hanA5 = result.rows.find(row => row.form === '10100305:0');
    const kibo = result.rows.find(row => row.form === '50000102:0');
    expect(han.status).toBe('replayed');
    expect(hanA4.status).toBe('replayed');
    expect(hanA4.totals.executedActionCount).toBe(4);
    expect(hanA5.status).toBe('replayed');
    expect(hanA5.totals.executedActionCount).toBe(5);
    expect(han.totals).toMatchObject({
      executedActionCount: 2,
      skippedActionCount: 0,
      combatHitCount: 3,
    });
    expect(kibo.status).toBe('replayed');
    expect(kibo.totals.combatHitCount).toBeGreaterThan(0);
    expect(result.summary.allSelectedRecordsReplayed).toBe(false);
  });
  it('binds actor and Kibo forms and settles actual hit events', () => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const draft = {
      kind: 'azpr-client-action-draft',
      actions: [
        { owner: 'kibo:500001', form: '50000102:0', startFrame: 0 },
        { owner: 'hero:101007', form: '10100711:0', startFrame: 60 },
      ],
    };
    const binding = bindClientActionDraft({
      runtime: runtime(),
      draft,
      template: templateSource,
      mechanicsPackage,
    });
    expect(binding.bound).toBe(true);
    const run = createMachineAxisService().simulate(binding.axis);
    expect(verifyRuntimeBinding(binding, run)).toEqual([]);
    expect(run.evaluation.totals).toMatchObject({
      executedActionCount: 2,
      skippedActionCount: 0,
      combatHitCount: 10,
    });
    expect(run.evaluation.totals.hpDamage).toBeGreaterThan(0);
  });

  it.each([0, 100])('checks the actual signature resource prerequisite at energy %i', async energy => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const service = createMachineAxisService();
    const result = await runActionCoverage({
      runtime: runtime(), mechanicsPackage, template: coverageScenario,
      owners: [{ key: 'kibo:500001', name: '迅狼', forms: ['50000102:0'] }],
      formFilter: ['50000102:0'], initialKiboEnergy: energy,
      simulate: axis => service.simulate(axis),
    });
    expect(result.rows[0].status).toBe(energy === 100 ? 'replayed' : 'runtime-rejected');
  });

  it('schedules the second normal input at 18F instead of waiting for the 159F animation', () => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const template = structuredClone(templateSource);
    template.scenario.team[0].characterId = 101003;
    template.scenario.team[0].initialSp = 50;
    const draft = {
      kind: 'azpr-client-action-draft',
      actions: [
        { owner: 'hero:101003', form: '10100301:0', startFrame: 0 },
        {
          owner: 'hero:101003',
          form: '10100302:0',
          input: { actionIndex: 0, frame: 18 },
        },
      ],
    };
    const binding = bindClientActionDraft({
      runtime: runtime(),
      draft,
      template,
      mechanicsPackage,
    });
    expect(binding.bound).toBe(true);
    expect(binding.resolutions[0].sourceTimelineFrames).toBe(159);
    expect(binding.resolutions[1].inputResolution).toMatchObject({
      executionFrame: 18,
      predecessorEndFrame: 18,
    });
    const run = createMachineAxisService().simulate(binding.axis);
    expect(verifyRuntimeBinding(binding, run)).toEqual([]);
    expect(run.actionResolutions[1].startFrame).toBe(18);
    expect(run.evaluation.totals).toMatchObject({
      executedActionCount: 2,
      skippedActionCount: 0,
      combatHitCount: 3,
    });
  });
});
