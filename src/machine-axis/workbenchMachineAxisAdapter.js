import { ACTION_TYPES } from '../domain/projectSchema';
import { createWorkbenchScenarioDraftSnapshot } from '../domain/workbenchDraftStorage';
import { createWorkbenchActionDraft } from '../domain/workbenchProjectFactory';
import { getInstalledVerifiedCombatMechanicsPackage } from '../data/verifiedCombatMechanicsPackage';
import { WORKBENCH_HEADLESS_COMBAT_CORE } from '../features/workbench/workbenchHeadlessCombatCore';
import {
  MACHINE_AXIS_CONTRACT_NAME,
  MACHINE_AXIS_SCHEMA_VERSION,
  MACHINE_AXIS_SUPPORTED_FPS,
  MACHINE_AXIS_TRANSPORT_METADATA_KEY,
  normalizeMachineAxisContract,
  validateMachineAxisContract,
} from './machineAxisContract';
import {
  MachineAxisValidationError,
  createMachineAxisService,
} from './machineAxisService';

export const WORKBENCH_MACHINE_AXIS_ADAPTER_SCHEMA_VERSION = 1;
export const WORKBENCH_MACHINE_AXIS_ADAPTER_CONTRACT_NAME =
  'AzPrWorkbenchMachineAxisAdapter';

export function createWorkbenchMachineAxisAdapter({
  service = createMachineAxisService(),
  core = WORKBENCH_HEADLESS_COMBAT_CORE,
} = {}) {
  function importContract(machineAxis) {
    const prepared = service.prepareValidated(machineAxis);
    if (!prepared.valid) {
      throw new MachineAxisValidationError(prepared.issues, {
        actionLegalityProof: prepared.actionLegalityProof,
      });
    }
    return {
      schemaVersion: WORKBENCH_MACHINE_AXIS_ADAPTER_SCHEMA_VERSION,
      contractName: WORKBENCH_MACHINE_AXIS_ADAPTER_CONTRACT_NAME,
      kind: 'azpr-machine-axis-workbench-import',
      contract: prepared.compilation.contract,
      project: prepared.compilation.project,
      actionResolutions: prepared.compilation.actionResolutions,
      canonicalCompilation: prepared.compilation.canonicalCompilation,
      canonicalRun: prepared.run,
    };
  }

  function exportProject(project, options = {}) {
    const contract = createContractFromProject(project, {
      service,
      metadata: options.metadata,
    });
    const validation = validateMachineAxisContract(contract);
    if (!validation.valid) {
      throw new MachineAxisValidationError(validation.issues);
    }
    const executionValidation = service.validate(validation.normalized);
    if (!executionValidation.valid) {
      throw new MachineAxisValidationError(executionValidation.issues, {
        actionLegalityProof: executionValidation.actionLegalityProof,
      });
    }
    return validation.normalized;
  }

  function simulate(machineAxis) {
    return importContract(machineAxis).canonicalRun;
  }

  return Object.freeze({
    schemaVersion: WORKBENCH_MACHINE_AXIS_ADAPTER_SCHEMA_VERSION,
    contractName: WORKBENCH_MACHINE_AXIS_ADAPTER_CONTRACT_NAME,
    importContract,
    exportProject,
    simulate,
  });
}

export function importMachineAxisToWorkbenchProject(machineAxis, options = {}) {
  return createWorkbenchMachineAxisAdapter(options).importContract(machineAxis);
}

export function exportWorkbenchProjectToMachineAxis(project, options = {}) {
  return createWorkbenchMachineAxisAdapter(options).exportProject(
    project,
    options
  );
}

export function createWorkbenchDraftFromMachineAxisImport(imported) {
  const project = imported?.project;
  if (!project || typeof project !== 'object') {
    throw new MachineAxisValidationError([
      diagnostic(
        'machine-axis-workbench-import-project-required',
        'project',
        'A prepared Machine Axis project is required'
      ),
    ]);
  }
  const actorsById = new Map(
    (project.actors ?? []).map(actor => [String(actor.id), actor])
  );
  const machineActionsById = new Map(
    (imported.contract?.actions ?? []).map(action => [
      String(action.id),
      action,
    ])
  );
  const teamSlots = structuredClone(project.metadata?.teamSlots ?? []);
  const firstSkillAction = (project.actions ?? []).find(
    action => action.type === ACTION_TYPES.SKILL
  );
  const selection = {
    characterId: Number(teamSlots[0]?.characterId),
    secondaryCharacterId: Number(teamSlots[1]?.characterId),
    skillId: Number(firstSkillAction?.skillId),
    enemyId: Number(project.enemy?.enemyId),
  };
  const actionDrafts = (project.actions ?? []).map(action => {
    const actor = actorsById.get(String(action.actorId));
    const kiboId =
      action.type === ACTION_TYPES.KIBO_EVENT
        ? Number(actor?.loadout?.kiboId) || null
        : null;
    const machineAction = machineActionsById.get(String(action.id));
    const isMachineSingleInput =
      machineAction?.intent?.actionKind === 'normal-attack' &&
      machineAction.intent.attackInput;
    return createWorkbenchActionDraft({
      ...action,
      ...(isMachineSingleInput
        ? { attackInputExpansionMode: 'single-input' }
        : {}),
      actorCharacterId: Number(actor?.characterId),
      targetCharacterId: Number(action.targetCharacterId),
      kiboId,
      name: action.name,
      durationFrames: action.timing?.durationFrames ?? action.durationFrames,
      timingSource: action.timing?.source ?? action.source?.timingSource,
      timingStatus: action.timing?.status,
      timingReasons: action.timing?.reasons,
      timingSourceIdentity: action.timing?.sourceIdentity,
      needsTimingData: action.timing?.needsTimingData,
    });
  });
  return createWorkbenchScenarioDraftSnapshot({
    durationMs: project.time?.durationMs,
    selection,
    teamSlots,
    actorConfigs: project.metadata?.actorConfigs,
    enemyConfig: project.metadata?.enemyConfig,
    configurationSelection: project.metadata?.configurationSelection,
    mechanicsProfileSelection: project.metadata?.mechanicsProfileSelection,
    actionDrafts,
    actionRelations: project.actionRelations,
    cycleBoundaries: project.cycleBoundaries,
    initialRuntimeState: project.initialRuntimeState,
    combatScenario: project.combatScenario,
    projectIdentity: {
      id: project.id,
      name: project.name,
      createdAt: project.metadata?.createdAt,
      updatedAt: project.metadata?.updatedAt,
    },
    runtimeSampleCaptures: project.metadata?.runtimeSampleCaptures,
    projectTransport: project.metadata?.transport,
    selectedActionId: actionDrafts[0]?.id ?? '',
  });
}
function createContractFromProject(project, { service, metadata } = {}) {
  if (!project || typeof project !== 'object' || Array.isArray(project)) {
    throw new MachineAxisValidationError([
      diagnostic(
        'machine-axis-workbench-project-required',
        'project',
        'A Workbench project is required for Machine Axis export'
      ),
    ]);
  }
  const catalogIdentity = service.catalog().dataIdentity;
  const profileSelection = project.metadata?.mechanicsProfileSelection ?? {};
  const teamSlots = [...(project.team?.slots ?? [])].sort(
    (left, right) => Number(left.position ?? 0) - Number(right.position ?? 0)
  );
  const preservedSlotIds = resolvePreservedMachineAxisSlotIds(project);
  const actorsByCharacterId = new Map(
    (project.actors ?? []).map(actor => [Number(actor.characterId), actor])
  );
  const slotsByActorId = new Map();
  const slotsByCharacterId = new Map();
  const team = teamSlots.map((slot, index) => {
    const actor = actorsByCharacterId.get(Number(slot.characterId));
    if (!actor) {
      throw new MachineAxisValidationError([
        diagnostic(
          'machine-axis-workbench-team-actor-missing',
          `project.team.slots.${index}`,
          `Workbench actor is missing for character ${slot.characterId}`
        ),
      ]);
    }
    const machineSlot = {
      ...slot,
      slotId: preservedSlotIds.get(String(slot.slotId)) ?? String(slot.slotId),
    };
    slotsByActorId.set(String(actor.id), machineSlot);
    slotsByCharacterId.set(Number(actor.characterId), machineSlot);
    return {
      slotId: machineSlot.slotId,
      characterId: Number(actor.characterId),
      level: positiveIntegerOrNull(actor.level),
      initialSp: finiteNumberOrNull(actor.initialSp),
      loadout: copyLoadout(actor.loadout),
      cultivation: copyPlainRecord(actor.cultivation),
    };
  });
  const fps =
    positiveIntegerOrNull(project.time?.fps) ?? MACHINE_AXIS_SUPPORTED_FPS;
  if (fps !== MACHINE_AXIS_SUPPORTED_FPS) {
    throw new MachineAxisValidationError([
      diagnostic(
        'machine-axis-fps-unsupported',
        'project.time.fps',
        `Machine Axis currently supports only ${MACHINE_AXIS_SUPPORTED_FPS} FPS`,
        { actualFps: fps, supportedFps: MACHINE_AXIS_SUPPORTED_FPS }
      ),
    ]);
  }
  const preservedSchedules = resolvePreservedMachineAxisSchedules(project, fps);
  const preservedActionIntents =
    resolvePreservedMachineAxisActionIntents(project);
  const actions = (project.actions ?? [])
    .filter(action => action.autoCast !== true)
    .map((action, index) =>
      createMachineActionFromProject({
        action,
        index,
        fps,
        preservedSchedules,
        preservedIntent: preservedActionIntents.get(String(action.id)),
        slotsByActorId,
        slotsByCharacterId,
      })
    );
  const enemy = project.enemy ?? {};
  return normalizeMachineAxisContract({
    schemaVersion: MACHINE_AXIS_SCHEMA_VERSION,
    contractName: MACHINE_AXIS_CONTRACT_NAME,
    dataIdentity: {
      ...catalogIdentity,
      mechanicsProfileId:
        profileSelection.profileId ?? catalogIdentity.mechanicsProfileId,
      mechanicsProfileVersion:
        profileSelection.profileVersion ??
        catalogIdentity.mechanicsProfileVersion,
    },
    scenario: {
      id: String(project.id ?? 'workbench-machine-axis'),
      name: String(project.name ?? 'Workbench Machine Axis'),
      fps,
      durationFrames: frameFromMs(project.time?.durationMs, fps),
      team,
      enemy: {
        enemyId: positiveIntegerOrNull(enemy.enemyId),
        level: positiveIntegerOrNull(enemy.level),
        hpMultiplier: positiveNumberOrNull(enemy.hpMultiplier),
        defenseMultiplier: positiveNumberOrNull(enemy.defenseMultiplier),
        toughnessMultiplier: positiveNumberOrNull(enemy.toughnessMultiplier),
        initialToughnessRatio: finiteNumberOrNull(enemy.initialToughnessRatio),
        elementDefenseOverrides: copyPlainRecord(enemy.elementDefenseOverrides),
        ...(enemy.profile == null
          ? {}
          : { profile: structuredClone(enemy.profile) }),
      },
      initialRuntimeState: remapWorkbenchInitialRuntimeState(
        project.initialRuntimeState,
        preservedSlotIds
      ),
      projectile: {
        targetDistance:
          nonNegativeNumberOrNull(
            project.combatScenario?.projectile?.targetDistance
          ) ?? 0,
        defaultWillHit:
          project.combatScenario?.projectile?.defaultWillHit == null
            ? true
            : Boolean(project.combatScenario.projectile.defaultWillHit),
      },
      critical: {
        policy: project.combatScenario?.critical?.policy ?? 'non-critical',
        seed: project.combatScenario?.critical?.seed ?? null,
      },
      ...(project.combatScenario?.pickups == null
        ? {}
        : {
            pickups: structuredClone(project.combatScenario.pickups),
          }),
      ...(project.combatScenario?.target == null
        ? {}
        : {
            target: structuredClone(project.combatScenario.target),
          }),
      ...(project.combatScenario?.optimizationScenarioPolicy == null
        ? {}
        : {
            optimizationScenarioPolicy: structuredClone(
              project.combatScenario.optimizationScenarioPolicy
            ),
          }),
      ...(project.combatScenario?.objectiveContract == null
        ? {}
        : {
            objectiveContract: structuredClone(
              project.combatScenario.objectiveContract
            ),
          }),
      ...(project.combatScenario?.jointAttackRuntime == null
        ? {}
        : {
            jointAttackRuntime: structuredClone(
              project.combatScenario.jointAttackRuntime
            ),
          }),
      ...(project.optimizationQualification == null
        ? {}
        : {
            optimizationQualification: structuredClone(
              project.optimizationQualification
            ),
          }),
      ...(project.optimizationCultivationProfileInput == null
        ? {}
        : {
            cultivationProfile: structuredClone(
              project.optimizationCultivationProfileInput
            ),
          }),
    },
    actions,
    metadata: {
      source: 'workbench-project-export',
      sourceProjectId: String(project.id ?? ''),
      ...(copyPlainRecord(metadata) ?? {}),
    },
  });
}

function createMachineActionFromProject({
  action,
  index,
  fps,
  preservedSchedules,
  preservedIntent,
  slotsByActorId,
  slotsByCharacterId,
}) {
  const startFrame =
    nonNegativeIntegerOrNull(action.startFrame) ??
    frameFromMs(action.startMs, fps, { allowZero: true });
  const base = {
    id: String(action.id ?? `machine-action-${index + 1}`),
    schedule: preservedSchedules?.[String(action.id)] ?? {
      mode: 'absolute',
      frame: startFrame,
    },
    hitOverrides: createMachineHitOverrides(action.hitOverrides),
    note: textOrNull(action.note),
  };
  if (
    action.type === ACTION_TYPES.ENEMY_EVENT &&
    action.eventType === 'successful-parry'
  ) {
    return {
      ...base,
      owner: { kind: 'system', slotId: null },
      intent: { kind: 'scenario-event', eventType: action.eventType },
    };
  }
  if (action.type === ACTION_TYPES.WAIT) {
    return {
      ...base,
      owner: { kind: 'system', slotId: null },
      intent: {
        kind: 'wait',
        durationFrames: Math.max(1, frameFromMs(action.durationMs, fps)),
      },
    };
  }
  if (action.type === ACTION_TYPES.SWITCH) {
    const sourceSlot = resolveActionSlot(
      action,
      slotsByActorId,
      slotsByCharacterId
    );
    const targetSlot =
      slotsByActorId.get(String(action.targetActorId ?? '')) ??
      slotsByCharacterId.get(Number(action.targetCharacterId));
    if (!sourceSlot || !targetSlot) {
      throw new MachineAxisValidationError([
        diagnostic(
          'machine-axis-workbench-switch-slot-unresolved',
          `project.actions.${index}`,
          `Unable to resolve switch slots for ${base.id}`,
          { actionId: base.id }
        ),
      ]);
    }
    return {
      ...base,
      owner: { kind: 'actor', slotId: sourceSlot.slotId },
      intent: { kind: 'switch', targetSlotId: targetSlot.slotId },
    };
  }
  if (
    action.type !== ACTION_TYPES.SKILL &&
    action.type !== ACTION_TYPES.KIBO_EVENT
  ) {
    throw new MachineAxisValidationError([
      diagnostic(
        'machine-axis-workbench-action-unsupported',
        `project.actions.${index}.type`,
        `Workbench action type cannot be exported to Machine Axis: ${action.type}`,
        { actionId: base.id }
      ),
    ]);
  }
  const ownerSlot = resolveActionSlot(
    action,
    slotsByActorId,
    slotsByCharacterId
  );
  if (!ownerSlot) {
    throw new MachineAxisValidationError([
      diagnostic(
        'machine-axis-workbench-action-owner-unresolved',
        `project.actions.${index}.actorId`,
        `Unable to resolve owner slot for ${base.id}`,
        { actionId: base.id }
      ),
    ]);
  }
  const attackInputIndex = positiveIntegerOrNull(
    action.attackSequenceIndex ?? action.attackInput?.sequenceIndex
  );
  const preservedNormalAttackDisplayInput =
    resolvePreservedNormalAttackDisplayInput({ action, preservedIntent });
  const preservedContextInput = resolvePreservedContextInput({
    action,
    preservedIntent,
  });
  const preservedAttackInputChainIdentity =
    resolvePreservedAttackInputChainIdentity({
      action,
      preservedIntent,
      sequenceIndex: attackInputIndex,
    });
  return {
    ...base,
    owner: {
      kind: action.type === ACTION_TYPES.KIBO_EVENT ? 'kibo' : 'actor',
      slotId: ownerSlot.slotId,
    },
    intent: {
      kind: 'public-action',
      publicActionId: positiveIntegerOrNull(action.skillId),
      actionKind: textOrNull(action.actionKind) ?? textOrNull(action.eventType),
      level: positiveIntegerOrNull(action.level),
      semanticVariant: action.variantInputSelection
        ? {
            selectorIdentity: action.variantInputSelection.selectorIdentity,
            selectorKind: action.variantInputSelection.selectorKind,
            publicVariantIndex: action.variantInputSelection.publicVariantIndex,
            chargeTier: action.variantInputSelection.chargeTier,
            inputFrame: action.variantInputSelection.inputFrame,
            mode: action.variantInputSelection.mode,
          }
        : null,
      attackInput:
        preservedNormalAttackDisplayInput ??
        (attackInputIndex
          ? {
              sequenceIndex: attackInputIndex,
              groupId: textOrNull(action.attackGroupId),
              contextActionId: textOrNull(
                action.runtimeContextActionId ?? action.contextActionId
              ),
              chainIdentity: preservedAttackInputChainIdentity.matched
                ? preservedAttackInputChainIdentity.chainIdentity
                : action.attackInputChainSelectionSource === 'user-explicit'
                  ? textOrNull(action.attackInputChainIdentity)
                  : null,
            }
          : preservedContextInput),
    },
  };
}

function resolvePreservedNormalAttackDisplayInput({ action, preservedIntent }) {
  const preservedInput = preservedIntent?.attackInput;
  if (
    !preservedInput ||
    textOrNull(preservedIntent?.actionKind) !== 'normal-attack' ||
    positiveIntegerOrNull(preservedIntent?.publicActionId) !==
      positiveIntegerOrNull(action.skillId)
  ) {
    return null;
  }
  const sequenceIndex = positiveIntegerOrNull(preservedInput.sequenceIndex);
  if (!sequenceIndex) return null;
  return {
    sequenceIndex,
    groupId:
      textOrNull(preservedInput.groupId) ?? textOrNull(action.attackGroupId),
    contextActionId: textOrNull(preservedInput.contextActionId),
    chainIdentity: textOrNull(preservedInput.chainIdentity),
  };
}

function resolvePreservedAttackInputChainIdentity({
  action,
  preservedIntent,
  sequenceIndex,
}) {
  const preservedInput = preservedIntent?.attackInput;
  const currentContextActionId = textOrNull(
    action.runtimeContextActionId ?? action.contextActionId
  );
  if (
    !preservedInput ||
    positiveIntegerOrNull(preservedIntent?.publicActionId) !==
      positiveIntegerOrNull(action.skillId) ||
    textOrNull(preservedIntent?.actionKind) !==
      (textOrNull(action.actionKind) ?? textOrNull(action.eventType)) ||
    positiveIntegerOrNull(preservedInput.sequenceIndex) !== sequenceIndex ||
    textOrNull(preservedInput.contextActionId) !== currentContextActionId
  ) {
    return { matched: false, chainIdentity: null };
  }
  return {
    matched: true,
    chainIdentity: textOrNull(preservedInput.chainIdentity),
  };
}

function resolvePreservedContextInput({ action, preservedIntent }) {
  const contextActionId = textOrNull(
    action.runtimeContextActionId ?? action.contextActionId
  );
  const preservedInput = preservedIntent?.attackInput;
  if (
    !contextActionId ||
    positiveIntegerOrNull(preservedIntent?.publicActionId) !==
      positiveIntegerOrNull(action.skillId) ||
    textOrNull(preservedIntent?.actionKind) !==
      (textOrNull(action.actionKind) ?? textOrNull(action.eventType))
  ) {
    return null;
  }
  const sequenceIndex = positiveIntegerOrNull(preservedInput?.sequenceIndex);
  if (!sequenceIndex) return null;
  return {
    sequenceIndex,
    groupId: textOrNull(preservedInput.groupId),
    contextActionId,
  };
}

function resolvePreservedMachineAxisSlotIds(project) {
  const transport =
    project.metadata?.transport?.[MACHINE_AXIS_TRANSPORT_METADATA_KEY];
  return new Map(
    Object.entries(transport?.slotIdsByCanonicalSlotId ?? {}).map(
      ([canonicalSlotId, machineSlotId]) => [
        String(canonicalSlotId),
        String(machineSlotId),
      ]
    )
  );
}

function resolvePreservedMachineAxisActionIntents(project) {
  const transport =
    project.metadata?.transport?.[MACHINE_AXIS_TRANSPORT_METADATA_KEY];
  if (
    !transport ||
    transport.schemaVersion !== WORKBENCH_MACHINE_AXIS_ADAPTER_SCHEMA_VERSION ||
    !transport.actionIntentsByActionId ||
    typeof transport.actionIntentsByActionId !== 'object'
  ) {
    return new Map();
  }
  return new Map(
    Object.entries(transport.actionIntentsByActionId).map(
      ([actionId, intent]) => [String(actionId), intent]
    )
  );
}

function remapWorkbenchInitialRuntimeState(initialRuntimeState, slotIds) {
  const value = copyPlainRecord(initialRuntimeState);
  if (Array.isArray(value.kiboEnergyBySlot)) {
    value.kiboEnergyBySlot = value.kiboEnergyBySlot.map(entry => ({
      ...entry,
      slotId: slotIds.get(String(entry.slotId)) ?? entry.slotId,
    }));
  }
  return value;
}

function resolvePreservedMachineAxisSchedules(project, fps) {
  const transport =
    project.metadata?.transport?.[MACHINE_AXIS_TRANSPORT_METADATA_KEY];
  if (
    !transport ||
    transport.schemaVersion !== WORKBENCH_MACHINE_AXIS_ADAPTER_SCHEMA_VERSION ||
    !transport.schedulesByActionId ||
    !Array.isArray(transport.actionSnapshot)
  ) {
    return null;
  }
  const actions = project.actions ?? [];
  if (actions.length !== transport.actionSnapshot.length) return null;
  const snapshotById = new Map(
    transport.actionSnapshot.map(entry => [String(entry.id), entry])
  );
  const unchanged = actions.every(action => {
    const snapshot = snapshotById.get(String(action.id));
    if (!snapshot) return false;
    const startFrame =
      nonNegativeIntegerOrNull(action.startFrame) ??
      frameFromMs(action.startMs, fps, { allowZero: true });
    const durationFrames =
      nonNegativeIntegerOrNull(action.durationFrames) ??
      frameFromMs(action.durationMs, fps, { allowZero: true });
    return (
      startFrame === snapshot.startFrame &&
      durationFrames === snapshot.durationFrames
    );
  });
  return unchanged ? transport.schedulesByActionId : null;
}

function resolveActionSlot(action, slotsByActorId, slotsByCharacterId) {
  return (
    slotsByActorId.get(String(action.actorId ?? '')) ??
    slotsByCharacterId.get(Number(action.actorCharacterId)) ??
    null
  );
}

function createMachineHitOverrides(value = {}) {
  return Object.fromEntries(
    Object.entries(value ?? {})
      .map(([hitIdentity, override]) => [
        hitIdentity,
        {
          landed:
            override?.landingStatus === 'blocked'
              ? 'blocked'
              : override?.willHit === false
                ? 'miss'
                : override?.willHit === true
                  ? 'hit'
                  : 'inherit',
          criticalMode: override?.criticalPolicy ?? 'inherit',
          criticalRoll:
            nonNegativeIntegerOrNull(override?.criticalRoll) ?? null,
        },
      ])
      .sort(([left], [right]) => left.localeCompare(right, 'en'))
  );
}

function copyLoadout(loadout = {}) {
  const source = copyPlainRecord(loadout);
  delete source.actorId;
  delete source.characterId;
  return source;
}

function copyPlainRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return structuredClone(value);
}

function frameFromMs(value, fps, { allowZero = false } = {}) {
  const milliseconds = Number(value);
  const frame = Math.round((Math.max(0, milliseconds || 0) * fps) / 1000);
  return allowZero ? frame : Math.max(1, frame);
}

function textOrNull(value) {
  const text = String(value ?? '').trim();
  return text || null;
}

function positiveIntegerOrNull(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function nonNegativeIntegerOrNull(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
}

function finiteNumberOrNull(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function positiveNumberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function nonNegativeNumberOrNull(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function diagnostic(code, path, message, details = {}) {
  return {
    ...details,
    severity: 'error',
    code,
    path,
    message,
    actionId: details.actionId ?? null,
    hitIdentity: details.hitIdentity ?? null,
    relatedActionId: details.relatedActionId ?? null,
  };
}
