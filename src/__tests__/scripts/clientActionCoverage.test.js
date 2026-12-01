import { describe, expect, it } from 'vitest';
import {
  instantiateCoverageScenario,
  planCoverageDraft,
  assessCoverageSimulation,
  summarizeCoverage,
  runActionCoverage,
} from '../../../scripts/client-action-coverage.mjs';
import { createInstalledActionBindings } from '../../../scripts/bind-client-action-draft.mjs';
import { compileInputForm } from '../../../scripts/client-action-runtime.mjs';
import sourceForms from '../../../fixtures/client-intake/tc-1484109-source-forms.json';
import hanNormalSource from '../../../fixtures/client-intake/tc-1484109-han-normal-source.json';
import scenario from '../../../fixtures/client-intake/coverage-scenario.json';
import profile from '../../../scripts/client/profiles/cb2-actions.json';
import mechanicsPackage from '../../data/generated/verified-combat-mechanics-package.json';
import frantaRuntime from '../../../fixtures/client-intake/tc-1484109-franta-runtime.json';

export function coverageRuntime() {
  const profileResolution = {
    profile,
    codes: { interrupt: 3, continuous: 0, wait: 0, immediately: 1 },
    compatible: true,
    sourceBuilds: [sourceForms.sourceBuild],
  };
  return {
    kind: 'azpr-client-action-runtime',
    profileResolution,
    forms: sourceForms.forms.map(form =>
      compileInputForm(form, profileResolution)
    ),
  };
}

describe('client source action coverage', () => {
  it('keeps the full normal prefix instead of an early CastSkill finisher shortcut', () => {
    const bindings = createInstalledActionBindings(mechanicsPackage);
    const result = planCoverageDraft({
      owner: 'hero:111001',
      formId: '11100105:0',
      candidate: bindings.get('hero:111001|11100105:0')[0],
      bindings,
      runtime: frantaRuntime,
    });
    expect(result.draft.actions.map(a => a.form)).toEqual([
      '11100101:0',
      '11100102:0',
      '11100103:0',
      '11100104:0',
      '11100105:0',
    ]);
  });
  it('follows a declared non-adjacent successor and terminates source cycles', () => {
    const owner = 'hero:1';
    const base = {
      ownerKind: 'actor',
      ownerId: 1,
      actionKind: 'normal-attack',
      mappingIdentity: 'normal',
    };
    const bindings = new Map(
      [1, 2, 3, 4].map(n => [
        `${owner}|${n}:0`,
        [{ ...base, sequenceIndex: n }],
      ])
    );
    const edge = (target, frame) => ({
      id: String(target),
      targetControlSkillId: target,
      targetSubSkillIndex: 0,
      startFrame: frame,
      endFrame: frame + 10,
      inputSchedulingReady: true,
      allowedInputCommands: ['normal-attack'],
      inputSemantics: 'immediate-continuous',
    });
    const runtime = {
      forms: [
        { id: '1:0', inputWindows: [edge(3, 7)] },
        { id: '2:0', inputWindows: [] },
        { id: '3:0', inputWindows: [edge(1, 5)] },
        { id: '4:0', inputWindows: [] },
      ],
    };
    const plan = n =>
      planCoverageDraft({
        owner,
        formId: `${n}:0`,
        candidate: bindings.get(`${owner}|${n}:0`)[0],
        bindings,
        runtime,
      });
    expect(plan(3).draft.actions.map(action => action.form)).toEqual([
      '1:0',
      '3:0',
    ]);
    expect(plan(4).draft).toBeNull();
    expect(plan(4).issues[0].reachableForms).toEqual(['1:0', '3:0']);
  });
  it('uses the proven subskill clock for a late zero-threshold window only', () => {
    const source = hanNormalSource.forms.find(form => form.id === '10100304:0');
    const resolution = coverageRuntime().profileResolution;
    const target = form =>
      form.inputWindows.find(w => w.targetControlSkillId === 10100305);
    expect(target(compileInputForm(source, resolution))).toMatchObject({
      startFrame: 51,
      bufferUntilFrame: 0,
      inputSchedulingReady: true,
    });
    const unknown = structuredClone(resolution);
    delete unknown.profile.bufferClock;
    delete unknown.profile.continuousIgnoresInterruptBehavior;
    expect(target(compileInputForm(source, unknown)).inputSchedulingReady).toBe(
      false
    );
  });
  it('compiles continuous-attack commands even when the interrupt allowAttack flag is false', () => {
    const resolution = coverageRuntime().profileResolution;
    const source = hanNormalSource.forms.find(form => form.id === '10100302:0');
    const rawWindow = source.events.find(
      event => event.payload.skillId === 10100303
    );
    expect(rawWindow.payload.allowAttack).toBe(0);
    const form = compileInputForm(source, resolution);
    const window = form.inputWindows.find(
      window => window.targetControlSkillId === 10100303
    );
    expect(window.allowedInputCommands).toEqual(['normal-attack', 'move']);
    expect(window.startFrame).toBe(38);
    const renumbered = structuredClone(source);
    renumbered.events.forEach(event => {
      if (event.payload.bridge === 0) event.payload.bridge = 12;
    });
    const changed = compileInputForm(renumbered, {
      ...resolution,
      codes: { ...resolution.codes, continuous: 12 },
    });
    expect(
      changed.inputWindows.find(
        window => window.targetControlSkillId === 10100303
      ).allowedInputCommands
    ).toEqual(['normal-attack', 'move']);
  });

  it('initializes Kibo energy only from an explicit diagnostic option and binds the current owner', () => {
    const result = instantiateCoverageScenario(
      scenario,
      { ownerKind: 'kibo', ownerId: 500020 },
      100
    );
    expect(
      result.template.initialRuntimeState.kiboEnergyBySlot[0]
    ).toMatchObject({ kiboId: 500020, characterId: 101007, currentValue: 100 });
    expect(
      instantiateCoverageScenario(scenario, {
        ownerKind: 'kibo',
        ownerId: 500020,
      }).template.initialRuntimeState
    ).toEqual({});
    expect(() =>
      instantiateCoverageScenario(
        scenario,
        { ownerKind: 'kibo', ownerId: 500020 },
        101
      )
    ).toThrow('between 0 and 100');
  });
  it('builds the actual A1 prefix and a source-window input for A2', () => {
    const bindings = createInstalledActionBindings(mechanicsPackage);
    const candidate = bindings.get('hero:101003|10100302:0')[0];
    const result = planCoverageDraft({
      owner: 'hero:101003',
      formId: '10100302:0',
      candidate,
      bindings,
      runtime: coverageRuntime(),
    });
    expect(result.issues).toEqual([]);
    expect(result.draft.actions).toEqual([
      { owner: 'hero:101003', form: '10100301:0', startFrame: 0 },
      {
        owner: 'hero:101003',
        form: '10100302:0',
        input: { actionIndex: 0, frame: 18 },
      },
    ]);
  });

  it('does not turn a generic recovery window into a combo successor', () => {
    const bindings = createInstalledActionBindings(mechanicsPackage);
    const runtime = coverageRuntime();
    runtime.forms
      .find(form => form.id === '10100301:0')
      .inputWindows.forEach(window => (window.targetControlSkillId = null));
    const result = planCoverageDraft({
      owner: 'hero:101003',
      formId: '10100302:0',
      candidate: bindings.get('hero:101003|10100302:0')[0],
      bindings,
      runtime,
    });
    expect(result.draft).toBeNull();
    expect(result.issues[0].code).toBe('normal-prefix-input-unresolved');
  });

  it('preserves explicit scenario values and refuses foreign initial-state identities', () => {
    const seed = structuredClone(scenario);
    seed.team[0].cultivation = { rank: 4 };
    const result = instantiateCoverageScenario(seed, {
      ownerKind: 'actor',
      ownerId: 101003,
    });
    expect(result.template.team[0]).toMatchObject({
      characterId: 101003,
      initialSp: 100,
      cultivation: {},
    });
    expect(seed.team[0].characterId).toBe(101007);
    const existing = instantiateCoverageScenario(scenario, {
      ownerKind: 'actor',
      ownerId: 103002,
    });
    expect(existing.template.team[0].characterId).toBe(103002);
    expect(
      new Set(existing.template.team.map(member => member.characterId)).size
    ).toBe(3);
    seed.initialRuntimeState = {
      specialResourcesByActor: [{ characterId: 101007, currentValue: 99 }],
    };
    expect(() =>
      instantiateCoverageScenario(seed, { ownerKind: 'actor', ownerId: 101003 })
    ).toThrow('initialRuntimeState');
  });

  it('does not count a resolved but skipped action as a successful replay', () => {
    const result = assessCoverageSimulation(
      { resolutions: [], axis: { actions: [{}] } },
      {
        actionResolutions: [],
        evaluation: {
          totals: { executedActionCount: 0, skippedActionCount: 1 },
        },
        actionLegalityProof: { passed: true },
        validation: { issues: [] },
      }
    );
    expect(result.status).toBe('runtime-rejected');
    expect(result.issues.map(issue => issue.code)).toContain(
      'coverage-action-not-executed'
    );
  });

  it('keeps missing and unbound source forms in the denominator', () => {
    const summary = summarizeCoverage([
      { owner: 'hero:1', status: 'replayed', issues: [] },
      {
        owner: 'hero:1',
        status: 'binding-unavailable',
        issues: [{ code: 'binding-unavailable' }],
      },
      {
        owner: 'hero:2',
        status: 'source-missing',
        issues: [{ code: 'source-form-missing' }],
      },
    ]);
    expect(summary.rows).toBe(3);
    expect(summary.owners['hero:1'].replayed).toBe(1);
    expect(summary.allSelectedRecordsReplayed).toBe(false);
    expect(summary.clientParityVerified).toBe(false);
  });

  it('continues after one core rejection and never simulates unknown mappings', async () => {
    let calls = 0;
    const packageSubset = {
      ...mechanicsPackage,
      actionMappings: mechanicsPackage.actionMappings.filter(
        mapping => mapping.ownerKind === 'kibo' && mapping.ownerId === 500001
      ),
    };
    const result = await runActionCoverage({
      runtime: coverageRuntime(),
      owners: [
        {
          key: 'kibo:500001',
          name: '迅狼',
          forms: ['50000102:0', 'unknown:0'],
        },
      ],
      mechanicsPackage: packageSubset,
      template: scenario,
      simulate: () => {
        calls++;
        throw Object.assign(new Error('blocked'), {
          issues: [{ code: 'sample-resource-empty' }],
        });
      },
    });
    expect(calls).toBe(1);
    expect(
      result.rows.find(row => row.form === '50000102:0').issues[0].code
    ).toBe('sample-resource-empty');
    expect(result.summary.statuses['source-missing']).toBeGreaterThan(0);
  });

  it('filters target records while retaining the A1 prefix in an A2 replay', async () => {
    const axes = [];
    const result = await runActionCoverage({
      runtime: coverageRuntime(),
      owners: [
        {
          key: 'hero:101003',
          name: '寒悠悠',
          forms: ['10100301:0', '10100302:0'],
        },
        { key: 'kibo:500001', name: '迅狼', forms: ['50000102:0'] },
      ],
      mechanicsPackage,
      template: scenario,
      ownerFilter: ['hero:101003'],
      formFilter: ['10100302:0'],
      simulate: axis => {
        axes.push(axis);
        throw new Error('inspection-only');
      },
    });
    expect(result.rows).toHaveLength(1);
    expect(axes).toHaveLength(1);
    expect(axes[0].actions.map(action => action.schedule.frame)).toEqual([
      0, 18,
    ]);
    expect(result.filters).toEqual({
      owners: ['hero:101003'],
      forms: ['10100302:0'],
    });
  });
});
