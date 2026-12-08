import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  classifyActionInputSemantics,
  resolveActionInputWindow,
} from '../../domain/actionInputSemantics';
import { resolveVerifiedContextInputScheduling } from '../../domain/verifiedActionContextScheduling';
import {
  compileInputForm,
  compileClientRuntime,
  readEnum,
  resolveClientInput,
  resolveInputProfile,
  ensureIsolatedNewOutput,
} from '../../../scripts/client-action-runtime.mjs';
import {
  bindClientActionDraft,
  verifyRuntimeBinding,
} from '../../../scripts/bind-client-action-draft.mjs';

const profile = {
  id: 'test-source-profile',
  ruleset: 'legacy-tc-cb2',
  sourceBuild: 'future-layout',
  installedClientBuild: 'test-installed',
  frameRate: 60,
  bridgeEnum: 'ESkillEventType',
  continuousEnum: 'EventBridgeBehaviorData.EContinuousAttackType',
  members: {
    interrupt: 'InterruptSkill',
    continuous: 'ContinuousAttack',
    wait: 'Wait',
    immediately: 'Immediately',
  },
  commands: { allowAttack: 'normal-attack' },
};
const code = {
  types: [
    {
      name: profile.bridgeEnum,
      kind: 'enum',
      fields: [
        { declaration: 'public const ESkillEventType InterruptSkill = 73;' },
        { declaration: 'public const ESkillEventType ContinuousAttack = 70;' },
      ],
    },
    {
      name: profile.continuousEnum,
      kind: 'enum',
      fields: [
        {
          declaration:
            'public const EventBridgeBehaviorData.EContinuousAttackType Wait = 80;',
        },
        {
          declaration:
            'public const EventBridgeBehaviorData.EContinuousAttackType Immediately = 81;',
        },
      ],
    },
  ],
};
const resolution = () =>
  resolveInputProfile(profile, code, [{ build: 'future-layout' }]);
const form = () => ({
  id: '901:0',
  controlSkillId: 901,
  subSkillIndex: 0,
  frameRate: 60,
  issues: [],
  timelineLengths: [{ key: 0, frameCount: 100 }],
  events: [
    {
      id: 'input',
      frame: 18,
      endFrame: 50,
      kind: 'input-window',
      scriptType: { class: 'EventBridgeBehaviorData' },
      source: { object: 'cab:123' },
      activation: { track: { targetExecutionEnvironment: 3 }, window: {} },
      payload: {
        bridge: 70,
        type: 81,
        startFrame: 18,
        frameCount: 32,
        allowAttack: 1,
        skillId: 902,
        skillIndex: 0,
      },
    },
  ],
});

describe('shared source input scheduling', () => {
  it('compiles direct CastSkill only without dynamic input remapping', () => {
    const source = form();
    source.events[0].payload.bridge = 73;
    source.events[0].payload.interruptBehavior = 91;
    const selected = resolution();
    selected.codes.castSkill = 91;
    selected.profile = {
      ...selected.profile,
      directCastExecution: 'declared-target-without-input-remap',
    };
    expect(
      compileInputForm(source, selected).inputWindows[0].inputSchedulingReady
    ).toBe(true);
    for (const key of ['baseOnInput', 'inputToIndex']) {
      const dynamic = structuredClone(source);
      dynamic.events[0].payload[key] = 1;
      expect(
        compileInputForm(dynamic, selected).inputWindows[0].inputSchedulingReady
      ).toBe(false);
    }
    source.events[0].payload.skillId = 0;
    expect(compileInputForm(source, selected).inputWindows[0].reason).toBe(
      'direct-cast-target-unresolved'
    );
  });
  it('loads a same-source control supplement and rejects cross-source or escaping inputs', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'azpr-supplement-'));
    try {
      const input = path.join(root, 'actions'),
        snapshot = path.join(root, 'snapshot'),
        supplementPath = path.join(root, 'supplement');
      await fs.mkdir(input);
      await fs.mkdir(snapshot);
      await fs.mkdir(supplementPath);
      const write = (target, value) =>
        fs.writeFile(target, JSON.stringify(value));
      const profilePath = path.join(root, 'profile.json'),
        codePath = path.join(root, 'code.json');
      await write(profilePath, profile);
      await write(codePath, code);
      await write(path.join(snapshot, 'probe.json'), {
        packages: [{ build: 'future-layout' }],
      });
      await write(path.join(input, 'report.json'), { status: 'complete' });
      await write(path.join(input, 'action-catalog.json'), {
        snapshot,
        controls: [],
      });
      await write(path.join(supplementPath, 'control.json'), {
        forms: [form()],
      });
      const manifest = {
        kind: 'azpr-client-control-supplement',
        status: 'complete',
        sourceCandidates: input,
        sourceSnapshot: snapshot,
        controls: [{ path: 'control.json' }],
      };
      const manifestPath = path.join(supplementPath, 'report.json');
      await write(manifestPath, manifest);
      const options = { input, profilePath, codePath, supplementPath };
      expect(
        (
          await compileClientRuntime({
            ...options,
            output: path.join(root, 'good'),
          })
        ).forms
      ).toBe(1);
      await write(manifestPath, { ...manifest, sourceCandidates: snapshot });
      await expect(
        compileClientRuntime({
          ...options,
          output: path.join(root, 'wrong-source'),
        })
      ).rejects.toThrow('different source');
      await write(path.join(input, 'control.json'), { forms: [form()] });
      await write(manifestPath, {
        ...manifest,
        controls: [{ path: '../actions/control.json' }],
      });
      await expect(
        compileClientRuntime({ ...options, output: path.join(root, 'escape') })
      ).rejects.toThrow('Unsafe');
    } finally {
      expect(path.dirname(path.resolve(root))).toBe(path.resolve(os.tmpdir()));
      await fs.rm(root, { recursive: true, force: true });
    }
  });
  it('protects source directories through junctions before creating output', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'azpr-input-path-'));
    try {
      const source = path.join(root, 'source');
      const link = path.join(root, 'linked');
      await fs.mkdir(source);
      await fs.symlink(
        source,
        link,
        process.platform === 'win32' ? 'junction' : 'dir'
      );
      const nested = path.join(link, 'output');
      await expect(ensureIsolatedNewOutput(nested, [source])).rejects.toThrow(
        'overlaps'
      );
      await expect(fs.stat(nested)).rejects.toMatchObject({ code: 'ENOENT' });
      const isolated = path.join(root, 'result');
      expect(await ensureIsolatedNewOutput(isolated, [source])).toBe(isolated);
    } finally {
      expect(path.dirname(path.resolve(root))).toBe(path.resolve(os.tmpdir()));
      await fs.rm(root, { recursive: true, force: true });
    }
  });
  it('reads renamed enum values from current declarations instead of applying old numeric codes', () => {
    const compiled = compileInputForm(form(), resolution());
    expect(compiled.inputWindows[0].inputSemantics).toBe(
      'immediate-continuous'
    );
    expect(compiled.capabilities.inputScheduling).toBe(true);
    expect(
      resolveClientInput({
        form: compiled,
        targetFormId: '902:0',
        inputFrame: 18,
        inputCommand: 'normal-attack',
      })
    ).toMatchObject({
      status: 'resolved',
      executionFrame: 18,
      predecessorEndFrame: 18,
    });
  });
  it('keeps the end exclusive and refuses to invent a buffered execution frame', () => {
    expect(
      resolveActionInputWindow({
        startFrame: 18,
        endFrame: 50,
        inputFrame: 50,
        inputSemantics: 'immediate-continuous',
      }).status
    ).toBe('unresolved');
    expect(
      resolveActionInputWindow({
        startFrame: 18,
        endFrame: 50,
        inputFrame: 20,
        inputSemantics: 'buffered-until-frame',
      }).status
    ).toBe('unresolved');
    expect(
      resolveActionInputWindow({
        startFrame: 18,
        endFrame: 50,
        inputFrame: 20,
        inputSemantics: 'buffered-until-frame',
        bufferUntilFrame: 40,
      })
    ).toMatchObject({ executionFrame: 40, predecessorEndFrame: 40 });
  });
  it('has the same immediate/buffered behavior as the existing runtime resolver', () => {
    for (const [bridgeType, continuousAttackType, expected] of [
      [3, 0, 20],
      [0, 0, 40],
      [0, 1, 20],
    ]) {
      const inputSemantics = classifyActionInputSemantics({
        bridgeType,
        continuousAttackType,
      });
      const shared = resolveActionInputWindow({
        startFrame: 18,
        endFrame: 50,
        inputFrame: 20,
        inputSemantics,
        bufferUntilFrame: 40,
      });
      const existing = resolveVerifiedContextInputScheduling({
        edges: [
          {
            applied: true,
            edgeIdentity: 'source-edge',
            inputWindow: {
              startFrame: 18,
              endFrame: 50,
              bridgeType,
              continuousAttackType,
            },
            inputScheduling: { inputSemantics, bufferUntilFrame: 40 },
          },
        ],
        predecessorStartMs: 0,
        predecessorEffectiveEndFrame: 40,
        requestedExecutionStartMs: (20 / 60) * 1000,
      });
      expect(shared.executionFrame).toBe(expected);
      expect(existing.executionStartFrame).toBe(expected);
    }
  });
  it('keeps a different client build and context-dependent activation unresolved', () => {
    const changed = resolveInputProfile(profile, code, [
      { build: 'cb3-unreviewed' },
    ]);
    expect(compileInputForm(form(), changed).capabilities.inputScheduling).toBe(
      false
    );
    const contextual = form();
    contextual.events[0].payload.baseOnInput = 1;
    expect(
      compileInputForm(contextual, resolution()).inputWindows[0].reason
    ).toBe('contextual-activation-unresolved');
  });
  it('does not select ambiguous branches or treat an animation length as effective occupancy', () => {
    const source = form();
    source.events.push({ ...source.events[0], id: 'ambiguous' });
    const compiled = compileInputForm(source, resolution());
    expect(
      resolveClientInput({
        form: compiled,
        targetFormId: '902:0',
        inputFrame: 20,
        inputCommand: 'normal-attack',
      }).reason
    ).toBe('ambiguous-input-window');
    expect(compiled.effectiveOccupancyFrames).toBeNull();
    expect(compiled.capabilities.damage).toBe(false);
  });
  it('requires the full nested enum name', () => {
    expect(() => readEnum({ types: [] }, profile.continuousEnum)).toThrow(
      'refresh client:code'
    );
  });
});

function bindingInputs() {
  const runtime = {
    kind: 'azpr-client-action-runtime',
    profileResolution: resolution(),
    forms: [form()],
  };
  const draft = {
    kind: 'azpr-client-action-draft',
    actions: [{ owner: 'hero:17', form: '901:0', startFrame: 60 }],
  };
  const template = {
    scenario: {
      fps: 60,
      team: [
        { slotId: 'one', characterId: 17 },
        { slotId: 'two', characterId: 18 },
        { slotId: 'three', characterId: 19 },
      ],
    },
  };
  const mechanicsPackage = {
    clientBuild: 'test-installed',
    packageId: 'installed',
    actionMappings: [
      {
        identity: 'mapping',
        ownerKind: 'actor',
        ownerId: 17,
        sourceSkillId: 900,
        actionKind: 'star-skill',
        actionVariantIndex: 4,
        controlSkillId: 901,
        selectedSubSkillIndex: 0,
        schedulable: true,
      },
    ],
    controlBindings: [
      {
        controlSkillId: 901,
        variants: [
          { subSkillIndex: 0, frameCounts: [{ frameCount: 100, key: 0 }] },
        ],
      },
    ],
  };
  return { runtime, draft, template, mechanicsPackage };
}

describe('client draft to existing Machine Axis', () => {
  it('binds by source form and preserves requested times, without adding a variant selector', () => {
    const result = bindClientActionDraft(bindingInputs());
    expect(result.bound).toBe(true);
    expect(result.axis.actions[0]).toMatchObject({
      owner: { kind: 'actor', slotId: 'one' },
      schedule: { frame: 60 },
      intent: { publicActionId: 900, actionKind: 'star-skill' },
    });
    expect(result.axis.actions[0].intent.semanticVariant).toBeUndefined();
    expect(
      result.axis.dataIdentity.verifiedMechanicsPackageHash
    ).toBeUndefined();
    expect(result.requiresRuntimeValidation).toBe(true);
  });
  it('reports unsupported forms instead of dropping them from the resulting axis', () => {
    const inputs = bindingInputs();
    inputs.draft.actions.push({
      owner: 'hero:17',
      form: '999:0',
      startFrame: 90,
    });
    const result = bindClientActionDraft(inputs);
    expect(result.bound).toBe(false);
    expect(result.axis).toBeNull();
    expect(result.issues[0].code).toBe('source-form-missing');
  });
  it('rejects timing drift, absent timestamps and mismatched source rules', () => {
    let inputs = bindingInputs();
    inputs.runtime.forms[0].timelineLengths[0].frameCount = 99;
    expect(bindClientActionDraft(inputs).issues[0].code).toBe(
      'source-runtime-timing-difference'
    );
    inputs = bindingInputs();
    delete inputs.draft.actions[0].startFrame;
    expect(bindClientActionDraft(inputs).issues[0].code).toBe(
      'draft-time-not-on-runtime-frame'
    );
    inputs = bindingInputs();
    inputs.runtime.profileResolution.compatible = false;
    expect(bindClientActionDraft(inputs).issues[0].code).toBe(
      'client-runtime-ruleset-not-matched'
    );
  });
  it('checks the actual resolved source form after simulation', () => {
    const binding = bindClientActionDraft(bindingInputs());
    const actual = {
      actionResolutions: [
        {
          actionId: 'client-action-1',
          ownerId: 17,
          ownerKind: 'actor',
          publicActionId: 900,
          publicVariantIndex: 4,
          resolvedControlSkillId: 901,
          resolvedSubSkillIndex: 0,
          startFrame: 60,
        },
      ],
    };
    expect(verifyRuntimeBinding(binding, actual)).toEqual([]);
    actual.actionResolutions[0].resolvedSubSkillIndex = 1;
    expect(verifyRuntimeBinding(binding, actual)[0].code).toBe(
      'source-to-runtime-form-mismatch'
    );
  });
  it('uses a compiled source input window to place the next action', () => {
    const inputs = bindingInputs();
    inputs.runtime.forms[0] = compileInputForm(form(), resolution());
    const second = { ...form(), id: '902:0', controlSkillId: 902 };
    inputs.runtime.forms.push(compileInputForm(second, resolution()));
    inputs.mechanicsPackage.actionMappings.push({
      ...inputs.mechanicsPackage.actionMappings[0],
      identity: 'next',
      controlSkillId: 902,
      sourceSkillId: 902,
      actionKind: 'normal-attack',
    });
    // Use a direct non-chain public mapping for this scheduling test.
    inputs.mechanicsPackage.actionMappings[1].actionKind = 'star-skill';
    inputs.mechanicsPackage.controlBindings.push({
      controlSkillId: 902,
      variants: [
        { subSkillIndex: 0, frameCounts: [{ key: 0, frameCount: 100 }] },
      ],
    });
    inputs.draft.actions.push({
      owner: 'hero:17',
      form: '902:0',
      input: { actionIndex: 0, frame: 18, command: 'normal-attack' },
    });
    const result = bindClientActionDraft(inputs);
    expect(result.bound).toBe(true);
    expect(result.axis.actions[1].schedule.frame).toBe(78);
    expect(result.resolutions[1].inputResolution.executionFrame).toBe(18);
    inputs.draft.actions[1].input.frame = 50;
    expect(bindClientActionDraft(inputs).issues[0].code).toBe(
      'source-input-scheduling-unresolved'
    );
  });
});
