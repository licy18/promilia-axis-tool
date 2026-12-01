import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { resolveVerifiedChargingReleaseWindow } from '../src/domain/verifiedChargingReleaseSelection.js';

export function resolveClientChargingRelease({
  runtime,
  mechanicsPackage,
  ownerId,
  formId,
  releaseFrame,
}) {
  const form = runtime.forms.find(item => item.id === formId);
  const bindings = (
    mechanicsPackage.actionVariantGraph?.chargingReleaseBindings ?? []
  ).filter(
    item =>
      item.applied &&
      item.ownerId === ownerId &&
      `${item.sourceControlSkillId}:${item.sourceSubSkillIndex}` === formId
  );
  if (
    bindings.length !== 1 ||
    !form?.chargingWindows?.length ||
    form.chargingWindows.some(window => !window.ready)
  )
    return { ready: false, reason: 'source-charging-windows-unresolved' };
  const binding = bindings[0];
  if (
    !['source-order-first', 'greatest-start-frame'].includes(
      binding.precedence
    ) ||
    binding.boundary !== 'right-open'
  )
    return { ready: false, reason: 'source-charging-precedence-unresolved' };
  const tuple = window => [
    window.startFrame,
    window.endFrame,
    window.executionControlSkillId,
    window.executionSubSkillIndex,
  ];
  if (
    !isDeepStrictEqual(
      form.chargingWindows.map(tuple),
      binding.windows.map(tuple)
    )
  )
    return {
      ready: false,
      reason: 'source-runtime-charging-window-difference',
    };
  if (!Number.isInteger(releaseFrame) || releaseFrame < 0)
    return { ready: false, reason: 'source-release-frame-invalid' };
  const selected = resolveVerifiedChargingReleaseWindow({
    windows: binding.windows,
    releaseFrame,
    precedence: binding.precedence,
  });
  if (!selected.ready) return { ready: false, reason: selected.status };
  const executionForm = `${selected.selected.executionControlSkillId}:${selected.selected.executionSubSkillIndex}`;
  const releaseDuration =
    selected.selected.executionTiming?.occupancy?.durationFrames;
  if (
    binding.compositionMode !== 'source-before-release-plus-shifted-release' ||
    !Number.isInteger(releaseDuration) ||
    releaseDuration <= 0
  )
    return { ready: false, reason: 'source-charging-composition-unresolved' };
  const target = runtime.forms.find(item => item.id === executionForm);
  const control = [
    ...(mechanicsPackage.controlBindings ?? []),
    ...(mechanicsPackage.actionVariantControlBindings ?? []),
  ].find(
    item => item.controlSkillId === selected.selected.executionControlSkillId
  );
  const variant = control?.variants?.find(
    item => item.subSkillIndex === selected.selected.executionSubSkillIndex
  );
  if (
    !target ||
    !variant ||
    target.frameRate !== form.frameRate ||
    !isDeepStrictEqual(target.timelineLengths, variant.frameCounts)
  )
    return { ready: false, reason: 'source-release-target-timing-unresolved' };
  return {
    ready: true,
    executionForm,
    sourceForm: formId,
    releaseFrame,
    expectedDurationFrames: releaseFrame + releaseDuration,
    semanticVariant: {
      selectorKind: 'charging-release-frame',
      selectorIdentity: selected.selected.semanticIdentity,
      mode: 'release',
      inputFrame: releaseFrame,
    },
    window: selected.selectedWindowIdentity,
    sourceWindows: form.chargingWindows,
  };
}
import {
  resolveClientInput,
  ensureIsolatedNewOutput,
} from './client-action-runtime.mjs';

export function createInstalledActionBindings(mechanicsPackage) {
  const result = new Map();
  const add = (key, value) => {
    const values = result.get(key) ?? [];
    if (
      !values.some(
        existing => JSON.stringify(existing) === JSON.stringify(value)
      )
    )
      values.push(value);
    result.set(key, values);
  };
  for (const mapping of mechanicsPackage.actionMappings ?? []) {
    if (!mapping.schedulable) continue;
    const base = {
      ownerKind: mapping.ownerKind,
      ownerId: mapping.ownerId,
      publicActionId: mapping.sourceSkillId,
      actionKind: mapping.actionKind,
      publicVariantIndex: mapping.actionVariantIndex,
      mappingIdentity: mapping.identity,
    };
    if (mapping.ownerKind === 'actor' && mapping.actionKind === 'star-carry') {
      const profiles = (
        mechanicsPackage.switchTriggerCatalog?.profiles ?? []
      ).filter(
        p => p.applied && p.starCarryActionIdentity === mapping.identity
      );
      base.switchTriggerPhase =
        profiles.length === 1 ? profiles[0].triggerPhase : null;
    }
    const prefix = `${mapping.ownerKind === 'actor' ? 'hero' : mapping.ownerKind}:${mapping.ownerId}`;
    if (
      mapping.actionKind === 'normal-attack' &&
      mapping.ownerKind === 'actor'
    ) {
      for (const segment of mapping.attackInputSegments ?? []) {
        const sub = segment.subSkillIndex ?? segment.selectedSubSkillIndex;
        if (!Number.isInteger(sub) || !Number.isInteger(segment.controlSkillId))
          continue;
        add(`${prefix}|${segment.controlSkillId}:${sub}`, {
          ...base,
          sequenceIndex: segment.sequenceIndex,
        });
      }
    } else {
      const sub =
        mapping.actionTiming?.selectedSubSkillIndex ??
        mapping.selectedSubSkillIndex;
      if (!Number.isInteger(sub)) continue;
      add(`${prefix}|${mapping.controlSkillId}:${sub}`, base);
      if (mapping.actionKind === 'charged-attack') {
        const releases = (
          mechanicsPackage.actionVariantGraph?.chargingReleaseBindings ?? []
        ).filter(
          binding =>
            binding.applied &&
            binding.ownerId === mapping.ownerId &&
            binding.sourceControlSkillId === mapping.controlSkillId &&
            binding.sourceSubSkillIndex === sub
        );
        for (const release of releases) {
          const boundaries = [
            ...new Set(
              release.windows.flatMap(window => [
                window.startFrame,
                window.endFrame,
              ])
            ),
          ].sort((a, b) => a - b);
          const seen = new Set();
          for (const frame of boundaries) {
            const selection = resolveVerifiedChargingReleaseWindow({
              windows: release.windows,
              releaseFrame: frame,
              precedence: release.precedence,
            });
            if (!selection.ready) continue;
            const target = `${selection.selected.executionControlSkillId}:${selection.selected.executionSubSkillIndex}`;
            if (seen.has(target)) continue;
            seen.add(target);
            add(`${prefix}|${target}`, {
              ...base,
              chargingSourceForm: `${mapping.controlSkillId}:${sub}`,
              releaseInputFrame: frame,
            });
          }
        }
      }
    }
  }
  return result;
}

export function bindClientActionDraft({
  runtime,
  draft,
  template,
  mechanicsPackage,
}) {
  const issues = [];
  const resolution = runtime.profileResolution;
  if (
    runtime.kind !== 'azpr-client-action-runtime' ||
    !resolution?.compatible ||
    resolution.profile.ruleset !== 'legacy-tc-cb2' ||
    resolution.profile.installedClientBuild !== mechanicsPackage.clientBuild
  )
    return {
      bound: false,
      axis: null,
      issues: [{ code: 'client-runtime-ruleset-not-matched' }],
    };
  if (
    draft.kind !== 'azpr-client-action-draft' ||
    !Array.isArray(draft.actions) ||
    !draft.actions.length
  )
    return {
      bound: false,
      axis: null,
      issues: [{ code: 'client-action-draft-invalid' }],
    };
  const forms = new Map(runtime.forms.map(form => [form.id, form]));
  const installedControls = new Map(
    [
      ...(mechanicsPackage.controlBindings ?? []),
      ...(mechanicsPackage.actionVariantControlBindings ?? []),
    ].map(control => [control.controlSkillId, control])
  );
  const bindings = createInstalledActionBindings(mechanicsPackage);
  const scenario = structuredClone(template.scenario ?? template);
  if (
    !Array.isArray(scenario.team) ||
    scenario.team.length !== 3 ||
    scenario.fps !== 60
  )
    return {
      bound: false,
      axis: null,
      issues: [{ code: 'explicit-three-actor-scenario-required' }],
    };
  const actions = [],
    resolutions = [],
    groupByOwner = new Map();
  for (const [index, source] of draft.actions.entries()) {
    if (source.kind === 'scenario-event') {
      if (
        source.eventType !== 'successful-parry' ||
        !Number.isInteger(source.startFrame) ||
        source.startFrame < 0 ||
        Object.keys(source).some(
          key => !['kind', 'eventType', 'startFrame'].includes(key)
        )
      ) {
        issues.push({ code: 'source-scenario-event-invalid', index });
        continue;
      }
      const actionId = `client-action-${index + 1}`;
      actions.push({
        id: actionId,
        owner: { kind: 'system' },
        intent: { kind: 'scenario-event', eventType: source.eventType },
        schedule: { mode: 'absolute', frame: source.startFrame },
      });
      resolutions.push({
        index,
        actionId,
        kind: 'scenario-event',
        eventType: source.eventType,
        requestedStartFrame: source.startFrame,
      });
      continue;
    }
    if (source.kind === 'switch') {
      const from = scenario.team.filter(
        slot => `hero:${slot.characterId}` === source.owner
      );
      const to = scenario.team.filter(
        slot => `hero:${slot.characterId}` === source.targetOwner
      );
      if (
        from.length !== 1 ||
        to.length !== 1 ||
        from[0] === to[0] ||
        !Number.isInteger(source.startFrame) ||
        source.startFrame < 0 ||
        Object.keys(source).some(
          key => !['kind', 'owner', 'targetOwner', 'startFrame'].includes(key)
        )
      ) {
        issues.push({ code: 'source-switch-input-invalid', index });
        continue;
      }
      const children = [];
      for (const [phase, slot] of [
        ['on-exit', from[0]],
        ['on-enter', to[0]],
      ]) {
        const profiles = (
          mechanicsPackage.switchTriggerCatalog?.profiles ?? []
        ).filter(
          p =>
            p.applied &&
            p.ownerId === slot.characterId &&
            p.triggerPhase === phase
        );
        if (profiles.length > 1) {
          issues.push({
            code: 'source-switch-trigger-ambiguous',
            index,
            phase,
          });
          continue;
        }
        if (!profiles.length) continue;
        const profile = profiles[0];
        const mappings = (mechanicsPackage.actionMappings ?? []).filter(
          m => m.identity === profile.starCarryActionIdentity
        );
        const mapping = mappings.length === 1 ? mappings[0] : null;
        const sub =
          mapping?.actionTiming?.selectedSubSkillIndex ??
          mapping?.selectedSubSkillIndex;
        const formId = `${profile.controlSkillId}:${sub}`;
        const form = forms.get(formId);
        const variant = installedControls
          .get(profile.controlSkillId)
          ?.variants?.find(v => v.subSkillIndex === sub);
        const duration = mapping?.actionTiming?.occupancy?.durationFrames;
        if (
          !mapping ||
          !form ||
          !variant ||
          form.frameRate !== 60 ||
          !isDeepStrictEqual(form.timelineLengths, variant.frameCounts) ||
          !Number.isInteger(duration) ||
          duration < 0 ||
          !Number.isInteger(profile.triggerFrameOffset) ||
          profile.triggerFrameOffset < 0
        ) {
          issues.push({
            code: 'source-switch-child-unresolved',
            index,
            phase,
            form: formId,
          });
          continue;
        }
        children.push({
          phase,
          ownerId: slot.characterId,
          sourceForm: formId,
          publicActionId: mapping.sourceSkillId,
          durationFrames: duration,
          startFrame: source.startFrame + profile.triggerFrameOffset,
          sourceIdentity: profile.sourceIdentity,
        });
      }
      const actionId = `client-action-${index + 1}`;
      actions.push({
        id: actionId,
        owner: { kind: 'actor', slotId: from[0].slotId },
        intent: { kind: 'switch', targetSlotId: to[0].slotId },
        schedule: { mode: 'absolute', frame: source.startFrame },
      });
      resolutions.push({
        index,
        actionId,
        kind: 'switch',
        owner: source.owner,
        sourceSlotId: from[0].slotId,
        targetSlotId: to[0].slotId,
        requestedStartFrame: source.startFrame,
        children,
      });
      groupByOwner.clear();
      continue;
    }
    const form = forms.get(source.form);
    const candidates = bindings.get(`${source.owner}|${source.form}`) ?? [];
    const candidate = candidates.length === 1 ? candidates[0] : null;
    if (!form || !candidate) {
      issues.push({
        code: !form
          ? 'source-form-missing'
          : candidates.length
            ? 'runtime-binding-ambiguous'
            : 'runtime-binding-unavailable',
        index,
        owner: source.owner,
        form: source.form,
        candidateCount: candidates.length,
      });
      continue;
    }
    const variant = installedControls
      .get(form.controlSkillId)
      ?.variants?.find(v => v.subSkillIndex === form.subSkillIndex);
    if (
      !variant ||
      form.frameRate !== 60 ||
      !isDeepStrictEqual(variant.frameCounts, form.timelineLengths)
    ) {
      issues.push({
        code: 'source-runtime-timing-difference',
        index,
        form: source.form,
      });
      continue;
    }
    const slots = scenario.team.filter(slot =>
      candidate.ownerKind === 'actor'
        ? slot.characterId === candidate.ownerId
        : slot.loadout?.kiboId === candidate.ownerId
    );
    if (slots.length !== 1) {
      issues.push({
        code: 'source-owner-not-unique-in-scenario',
        index,
        owner: source.owner,
      });
      continue;
    }
    let inputResolution = null;
    let frameValue =
      source.startFrame ??
      (Number.isFinite(source.startSeconds) ? source.startSeconds * 60 : null);
    if (source.input) {
      const predecessorIndex = source.input.actionIndex;
      const previous = resolutions.find(row => row.index === predecessorIndex);
      if (
        !Number.isInteger(predecessorIndex) ||
        predecessorIndex >= index ||
        !previous ||
        !forms.has(previous.sourceForm) ||
        previous.owner !== source.owner
      ) {
        issues.push({ code: 'input-predecessor-unresolved', index });
        continue;
      }
      inputResolution = resolveClientInput({
        form: forms.get(previous.sourceForm),
        targetFormId: source.form,
        inputFrame: source.input.frame,
        inputCommand: source.input.command ?? candidate.actionKind,
        bufferUntilFrame: source.input.bufferUntilFrame ?? null,
      });
      if (inputResolution.status !== 'resolved') {
        issues.push({
          code: 'source-input-scheduling-unresolved',
          index,
          inputResolution,
        });
        continue;
      }
      const inputStartFrame =
        previous.requestedStartFrame + inputResolution.executionFrame;
      if (
        frameValue != null &&
        Math.abs(frameValue - inputStartFrame) > 0.0001
      ) {
        issues.push({
          code: 'explicit-start-conflicts-with-source-input',
          index,
          frameValue,
          inputStartFrame,
        });
        continue;
      }
      frameValue = inputStartFrame;
    }
    const frame = Math.round(frameValue);
    if (
      !Number.isFinite(frameValue) ||
      frame < 0 ||
      Math.abs(frame - frameValue) > 0.0001
    ) {
      issues.push({
        code: 'draft-time-not-on-runtime-frame',
        index,
        value: source.startSeconds,
      });
      continue;
    }
    const selectedLength =
      form.timelineLengths.find(length => length.key === 0) ??
      form.timelineLengths[0];
    if (
      source.sourceTimelineKey != null &&
      source.sourceTimelineKey !== selectedLength?.key
    ) {
      issues.push({
        code: 'source-timeline-branch-not-supported-by-runtime',
        index,
      });
      continue;
    }
    const intent = {
      kind: 'public-action',
      publicActionId: candidate.publicActionId,
      actionKind: candidate.actionKind,
      level: source.level ?? 1,
    };
    let chargingRelease = null;
    let wrapperExecution = null;
    if (candidate.actionKind === 'perfect-parry') {
      const candidatesForWrapper = (
        mechanicsPackage.actionVariantGraph?.publicActionForms ?? []
      ).filter(
        item =>
          item.applied &&
          item.ownerId === candidate.ownerId &&
          item.publicActionKind === candidate.actionKind &&
          item.publicControlSkillId === form.controlSkillId &&
          item.selectionKind === 'wrapper-derived-execution'
      );
      if (candidatesForWrapper.length) {
        const selected =
          candidatesForWrapper.length === 1 ? candidatesForWrapper[0] : null;
        const targetId = `${selected?.executionControlSkillId}:${selected?.executionSubSkillIndex}`;
        const target = forms.get(targetId);
        const targetVariant = installedControls
          .get(selected?.executionControlSkillId)
          ?.variants?.find(
            item => item.subSkillIndex === selected.executionSubSkillIndex
          );
        const duration = selected?.executionTiming?.occupancy?.durationFrames;
        const usesWrapperReopen =
          selected?.executionTiming?.occupancy?.sourceKind ===
          'declared-verified-input-reopen-occupancy';
        if (
          !selected ||
          selected.condition?.kind !== 'always' ||
          !target ||
          !targetVariant ||
          target.frameRate !== 60 ||
          !isDeepStrictEqual(
            target.timelineLengths,
            targetVariant.frameCounts
          ) ||
          !Number.isInteger(duration) ||
          duration < 0 ||
          (usesWrapperReopen &&
            form.unconditionalAttackReopenFrame !== duration)
        ) {
          issues.push({
            code: 'source-wrapper-execution-unresolved',
            index,
            targetForm: targetId,
          });
          continue;
        }
        wrapperExecution = {
          executionForm: targetId,
          durationFrames: duration,
          formIdentity: selected.formIdentity,
          sourceIdentity: selected.sourceIdentity,
        };
      }
    }
    if (source.releaseInputFrame != null) {
      chargingRelease = resolveClientChargingRelease({
        runtime,
        mechanicsPackage,
        ownerId: candidate.ownerId,
        formId: source.form,
        releaseFrame: source.releaseInputFrame,
      });
      if (candidate.actionKind !== 'charged-attack' || !chargingRelease.ready) {
        issues.push({
          code: chargingRelease.reason ?? 'release-input-action-kind-invalid',
          index,
        });
        continue;
      }
      intent.semanticVariant = chargingRelease.semanticVariant;
    }
    if (source.physicalInput != null) {
      const physical = source.physicalInput;
      if (
        candidate.actionKind !== 'charged-attack' ||
        physical.mode !== 'hold' ||
        !Number.isInteger(physical.pressFrame) ||
        physical.pressFrame < 0 ||
        physical.executionFrame !== frame ||
        physical.pressFrame > frame ||
        (physical.releaseFrame != null &&
          (!Number.isInteger(physical.releaseFrame) ||
            physical.releaseFrame < 0 ||
            physical.releaseFrame >= physical.pressFrame)) ||
        Object.keys(physical).some(
          key =>
            ![
              'mode',
              'pressFrame',
              'releaseFrame',
              'executionFrame',
              'sourceKind',
            ].includes(key)
        )
      ) {
        issues.push({ code: 'draft-physical-input-invalid', index });
        continue;
      }
      intent.physicalInput = structuredClone(physical);
    }
    if (candidate.sequenceIndex != null) {
      if (candidate.sequenceIndex === 1 || !groupByOwner.has(source.owner))
        groupByOwner.set(source.owner, `client-chain-${index}`);
      intent.attackInput = {
        sequenceIndex: candidate.sequenceIndex,
        groupId: groupByOwner.get(source.owner),
      };
    } else groupByOwner.delete(source.owner);
    const action = {
      id: `client-action-${index + 1}`,
      owner: { kind: candidate.ownerKind, slotId: slots[0].slotId },
      intent,
      schedule: { mode: 'absolute', frame },
    };
    actions.push(action);
    resolutions.push({
      index,
      actionId: action.id,
      owner: source.owner,
      sourceForm: source.form,
      executionForm:
        chargingRelease?.executionForm ??
        wrapperExecution?.executionForm ??
        source.form,
      wrapperExecution,
      chargingRelease,
      sourceTimelineFrames: selectedLength?.frameCount,
      requestedStartFrame: frame,
      binding: candidate,
      durationPolicy: 'existing-runtime-effective-occupancy',
      sourceEventsReplayedAsDamage: false,
      inputResolution,
    });
  }
  if (issues.length) return { bound: false, axis: null, issues, resolutions };
  const axis = {
    schemaVersion: 1,
    contractName: 'AzPrMachineAxis',
    kind: 'azpr-machine-axis',
    dataIdentity: {
      verifiedMechanicsPackageId: mechanicsPackage.packageId,
      mechanicsProfileId:
        template.dataIdentity?.mechanicsProfileId ??
        'azpr-three-value-verified-tc-20260718',
      mechanicsProfileVersion:
        template.dataIdentity?.mechanicsProfileVersion ?? 1,
    },
    scenario,
    actions,
    metadata: {
      clientActionSource: {
        runtimeProfile: resolution.profile.id,
        sourceBuilds: resolution.sourceBuilds,
        candidates: runtime.sourceCandidates,
        timingPolicy: 'preserve-draft-starts-use-installed-occupancy',
        clientParityVerified: false,
      },
    },
  };
  return {
    bound: true,
    axis,
    resolutions,
    issues: [],
    requiresRuntimeValidation: true,
  };
}

export function verifyRuntimeBinding(binding, simulation) {
  const issues = [];
  for (const expected of binding.resolutions ?? []) {
    const actual = simulation.actionResolutions?.find(
      row => row.actionId === expected.actionId
    );
    if (expected.kind === 'scenario-event') {
      const event = simulation.trace?.events?.find(
        row => row.actionId === expected.actionId && row.type === 'ENEMY_EVENT'
      );
      if (
        !actual ||
        actual.intentKind !== 'scenario-event' ||
        actual.eventType !== expected.eventType ||
        actual.startFrame !== expected.requestedStartFrame ||
        actual.durationFrames !== 0 ||
        !event ||
        event.payload?.eventType !== expected.eventType ||
        Math.abs((event.timeMs * 60) / 1000 - expected.requestedStartFrame) >
          0.0001
      )
        issues.push({
          code: 'source-scenario-event-execution-mismatch',
          actionId: expected.actionId,
        });
      continue;
    }
    if (expected.kind === 'switch') {
      if (
        !actual ||
        actual.intentKind !== 'switch' ||
        actual.sourceSlotId !== expected.sourceSlotId ||
        actual.targetSlotId !== expected.targetSlotId ||
        actual.startFrame !== expected.requestedStartFrame
      )
        issues.push({
          code: 'source-switch-execution-mismatch',
          actionId: expected.actionId,
        });
      const children = (simulation.trace?.actions ?? []).filter(
        a => a.derivation?.parentActionId === expected.actionId
      );
      if (children.length !== expected.children.length)
        issues.push({
          code: 'source-switch-child-count-mismatch',
          actionId: expected.actionId,
        });
      for (const child of expected.children) {
        const matches = children.filter(
          a =>
            a.derivation.ownerCharacterId === child.ownerId &&
            a.derivation.triggerPhase === child.phase
        );
        const action = matches.length === 1 ? matches[0] : null;
        const variant = simulation.trace?.variants?.selections?.find(
          v => v.actionId === action?.id
        );
        if (
          !action ||
          !variant ||
          action.actionKind !== 'star-carry' ||
          action.skillId !== child.publicActionId ||
          `${variant.controlSkillId}:${variant.subSkillIndex}` !==
            child.sourceForm ||
          variant.ownerId !== child.ownerId ||
          Math.abs((action.startMs * 60) / 1000 - child.startFrame) > 0.0001 ||
          Math.abs((action.durationMs * 60) / 1000 - child.durationFrames) >
            0.0001 ||
          variant.actualDurationFrames !== child.durationFrames
        )
          issues.push({
            code: 'source-switch-child-execution-mismatch',
            actionId: expected.actionId,
            expected: child,
          });
      }
      continue;
    }
    const actualForm = actual
      ? `${actual.resolvedControlSkillId}:${actual.resolvedSubSkillIndex}`
      : null;
    if (
      expected.wrapperExecution &&
      actual?.durationFrames !== expected.wrapperExecution.durationFrames
    )
      issues.push({
        code: 'source-wrapper-duration-mismatch',
        actionId: expected.actionId,
      });
    if (
      expected.chargingRelease &&
      (!actual ||
        actual.durationFrames !==
          expected.chargingRelease.expectedDurationFrames ||
        actual.semanticVariant?.inputFrame !==
          expected.chargingRelease.releaseFrame ||
        actual.semanticVariant?.selectorIdentity !==
          expected.chargingRelease.semanticVariant.selectorIdentity ||
        actual.semanticVariant?.mode !== 'release')
    )
      issues.push({
        code: 'source-charging-execution-mismatch',
        actionId: expected.actionId,
      });
    if (
      !actual ||
      actualForm !== (expected.executionForm ?? expected.sourceForm) ||
      actual.publicActionId !== expected.binding.publicActionId ||
      actual.ownerId !== expected.binding.ownerId ||
      actual.ownerKind !== expected.binding.ownerKind ||
      actual.publicVariantIndex !== expected.binding.publicVariantIndex ||
      actual.startFrame !== expected.requestedStartFrame
    ) {
      issues.push({
        code: 'source-to-runtime-form-mismatch',
        actionId: expected.actionId,
        expectedForm: expected.executionForm ?? expected.sourceForm,
        actualForm,
        expectedStartFrame: expected.requestedStartFrame,
        actualStartFrame: actual?.startFrame,
      });
    }
  }
  return issues;
}

export function verifyRuntimeExecution(binding, simulation) {
  const issues = verifyRuntimeBinding(binding, simulation);
  const totals = simulation.evaluation?.totals;
  if (
    !totals ||
    totals.executedActionCount !==
      binding.axis.actions.length +
        (binding.resolutions ?? []).reduce(
          (n, row) => n + (row.kind === 'switch' ? row.children.length : 0),
          0
        ) ||
    totals.skippedActionCount !== 0
  )
    issues.push({
      code: 'coverage-action-not-executed',
      totals: totals ?? null,
    });
  issues.push(...(simulation.validation?.issues ?? []));
  if (
    !['runnable', 'runnable-with-assumptions'].includes(
      simulation.validation?.classification?.runnabilityStatus
    )
  )
    issues.push({ code: 'coverage-runnability-not-confirmed' });
  if (simulation.actionLegalityProof?.passed !== true)
    issues.push(
      ...(simulation.actionLegalityProof?.issues?.length
        ? simulation.actionLegalityProof.issues
        : [{ code: 'coverage-legality-not-proven' }])
    );
  return issues;
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = process.argv.slice(2);
  const options = {};
  const flags = {
    '--runtime': 'runtime',
    '--draft': 'draft',
    '--scenario': 'scenario',
    '--out': 'output',
  };
  try {
    for (let index = 0; index < args.length; index += 2) {
      if (!flags[args[index]] || !args[index + 1])
        throw new Error(
          'Use --runtime <action-runtime.json> --draft <draft.json> --scenario <axis/scenario.json> --out <new directory>'
        );
      options[flags[args[index]]] = path.resolve(args[index + 1]);
    }
    if (Object.values(flags).some(key => !options[key]))
      throw new Error('Missing draft binding options');
    options.output = await ensureIsolatedNewOutput(options.output, [
      options.runtime,
      options.draft,
      options.scenario,
    ]);
    const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
    const [runtime, draft, template, mechanicsPackage] = await Promise.all([
      read(options.runtime),
      read(options.draft),
      read(options.scenario),
      read(
        path.join(
          root,
          'src/data/generated/verified-combat-mechanics-package.json'
        )
      ),
    ]);
    const result = bindClientActionDraft({
      runtime,
      draft,
      template,
      mechanicsPackage,
    });
    await fs.mkdir(options.output, { recursive: true });
    const write = (name, content) =>
      fs.writeFile(
        path.join(options.output, name),
        JSON.stringify(content, null, 2) + '\n'
      );
    await write('binding.json', result);
    if (!result.bound) {
      await write('report.json', {
        kind: 'azpr-client-draft-runtime-report',
        status: 'binding-unresolved',
        bound: false,
        issues: result.issues,
        clientParityVerified: false,
      });
      console.log(
        JSON.stringify({ status: 'unresolved', issues: result.issues }, null, 2)
      );
      process.exitCode = 2;
    } else {
      const axisPath = path.join(options.output, 'machine-axis.json');
      await write('machine-axis.json', result.axis);
      // Exactly one existing core invocation. No source regeneration or authority refresh.
      const execution = spawnSync(
        process.execPath,
        [
          path.join(root, 'scripts/run-machine-axis-cli.mjs'),
          'simulate',
          '--input',
          axisPath,
          '--output',
          path.join(options.output, 'simulation.json'),
        ],
        {
          cwd: root,
          encoding: 'utf8',
          windowsHide: true,
          timeout: 120_000,
          maxBuffer: 4 * 1024 * 1024,
        }
      );
      await fs.writeFile(
        path.join(options.output, 'runtime.log'),
        `${execution.stdout ?? ''}\n${execution.stderr ?? ''}`
      );
      const simulation =
        execution.status === 0 && !execution.error
          ? await read(path.join(options.output, 'simulation.json'))
          : null;
      const runtimeIssues = simulation
        ? verifyRuntimeExecution(result, simulation)
        : [];
      const report = {
        kind: 'azpr-client-draft-runtime-report',
        bound: true,
        actionCount: result.axis.actions.length,
        status:
          simulation && runtimeIssues.length === 0
            ? 'simulated'
            : 'runtime-rejected',
        exitCode: execution.status,
        error: execution.error?.message ?? null,
        runtimeRuleset: runtime.profileResolution.profile.ruleset,
        runtimeIssues,
        totals: simulation?.evaluation?.totals ?? null,
        runnability:
          simulation?.validation?.classification?.runnabilityStatus ?? null,
        clientParityVerified: false,
      };
      await write('report.json', report);
      console.log(JSON.stringify(report, null, 2));
      if (report.status !== 'simulated') process.exitCode = 2;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
