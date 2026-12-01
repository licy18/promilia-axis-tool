import { beforeEach, describe, expect, it } from 'vitest';
import runtime from '../../../fixtures/client-intake/tc-1484109-parry-runtime.json';
import template from '../../../fixtures/client-intake/coverage-scenario.json';
import mechanicsPackage from '../../data/generated/verified-combat-mechanics-package.json';
import {
  bindClientActionDraft,
  verifyRuntimeExecution,
} from '../../../scripts/bind-client-action-draft.mjs';
import { installVerifiedCombatMechanicsPackage } from '../../data/verifiedCombatMechanicsPackage';
import { createMachineAxisService } from '../../machine-axis/machineAxisService';
import { createWorkbenchMachineAxisAdapter } from '../../machine-axis/workbenchMachineAxisAdapter';
import { instantiateCoverageScenario } from '../../../scripts/client-action-coverage.mjs';

function binding(eventFrame = 0, sourceRuntime = runtime) {
  const scenario = instantiateCoverageScenario(template, {
    ownerKind: 'actor',
    ownerId: 101010,
  }).template;
  return bindClientActionDraft({
    runtime: sourceRuntime,
    template: scenario,
    mechanicsPackage,
    draft: {
      kind: 'azpr-client-action-draft',
      actions: [
        ...(eventFrame == null
          ? []
          : [
              {
                kind: 'scenario-event',
                eventType: 'successful-parry',
                startFrame: eventFrame,
              },
            ]),
        { owner: 'hero:101010', form: '10101027:0', startFrame: 0 },
      ],
    },
  });
}

describe('explicit scenario events through the shared core', () => {
  beforeEach(() => installVerifiedCombatMechanicsPackage(mechanicsPackage));
  it('executes the real wrapper target with a zero-duration same-frame event', () => {
    const bound = binding();
    expect(bound.bound).toBe(true);
    const result = createMachineAxisService().simulate(bound.axis);
    expect(verifyRuntimeExecution(bound, result)).toEqual([]);
    expect(result.actionResolutions[0].durationFrames).toBe(0);
    expect(result.actionResolutions[1]).toMatchObject({
      resolvedControlSkillId: 10101049,
      resolvedSubSkillIndex: 1,
    });
    expect(result.validation.classification.runnabilityStatus).toBe(
      'runnable-with-assumptions'
    );
    result.trace.events.find(e => e.type === 'ENEMY_EVENT').payload.eventType =
      'phase';
    expect(
      verifyRuntimeExecution(bound, result).some(
        i => i.code === 'source-scenario-event-execution-mismatch'
      )
    ).toBe(true);
  });
  it.each([null, 1])(
    'does not invent a prerequisite when the event is absent or at frame %s',
    frame => {
      expect(
        createMachineAxisService().validate(binding(frame).axis).valid
      ).toBe(false);
    }
  );
  it('preserves event identity and timing through Workbench import and export', () => {
    const service = createMachineAxisService();
    const adapter = createWorkbenchMachineAxisAdapter({ service });
    const imported = adapter.importContract(binding().axis);
    const exported = adapter.exportProject(imported.project);
    expect(exported.actions[0].intent).toMatchObject({
      kind: 'scenario-event',
      eventType: 'successful-parry',
    });
    const rerun = service.simulate(exported);
    expect(rerun.evaluation.totals).toEqual(
      imported.canonicalRun.evaluation.totals
    );
    expect(rerun.actionResolutions[0].durationFrames).toBe(0);
  });
  it('rejects unknown events, wrong ownership and wrapper source drift', () => {
    const axis = binding().axis;
    axis.actions[0].intent.eventType = 'unknown';
    expect(createMachineAxisService().validate(axis).valid).toBe(false);
    axis.actions[0].intent.eventType = 'successful-parry';
    axis.actions[0].owner = { kind: 'actor', slotId: 'slot-1' };
    expect(createMachineAxisService().validate(axis).valid).toBe(false);
    const changed = structuredClone(runtime);
    changed.forms.find(f => f.id === '10101027:0')
      .unconditionalAttackReopenFrame++;
    expect(binding(0, changed).bound).toBe(false);
  });
});
