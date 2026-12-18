import {
  DEFAULT_WORKBENCH_ACTION_ID,
  DEFAULT_WORKBENCH_ENEMY_CONFIG,
  DEFAULT_WORKBENCH_SELECTION,
  createDefaultWorkbenchActorConfigs,
  createDefaultWorkbenchTeamSlots,
  createWorkbenchActionDraft,
  getSkillsForCharacter,
  getWorkbenchLoadoutOptions,
  normalizeWorkbenchActorConfigs,
  normalizeWorkbenchEnemyConfig,
  normalizeWorkbenchActionDrafts,
  normalizeWorkbenchSelection,
  normalizeWorkbenchTeamSlots,
} from './workbenchProjectFactory';
import { normalizeWorkbenchRuntimeSampleCaptures } from './workbenchRuntimeSampleCapture';
import { normalizeWorkbenchActionRelations } from './workbenchActionRelations';
import { normalizeWorkbenchCycleBoundaries } from './workbenchCycleBoundaries';
import { normalizeWorkbenchScenarioWorkspace } from './workbenchScenarioWorkspace';
import { normalizeInitialRuntimeState } from './initialRuntimeState';
import { normalizeCombatScenario } from './combatScenario';
import {
  normalizeWorkbenchConfigurationSelection,
  normalizeWorkbenchConfigurationWorkspace,
} from './workbenchConfigurationLibrary';
import { normalizeWorkbenchMechanicsProfileSelection } from './workbenchMechanicsProfileSelection';
import {
  createWorkbenchGameDataCompatibilityReport,
  normalizeWorkbenchGameDataBinding,
  rememberWorkbenchGameDataCompatibilityReport,
} from './workbenchGameDataCatalog';
import { decodeBase64Url, encodeBase64Url } from '../utils/base64Url';
import {
  AZPR_DEFAULT_EFFECTIVE_MAX_SP,
  scaleLegacyNormalizedSpValue,
} from './spUnitContract';
import { normalizeWorkbenchTimelineDuration } from './workbenchTimelineDuration';
import { CN_PLANNING_MODE, normalizeCnPlanning, normalizeCnPlanningTeamSlots, normalizeCnPlanningSelection, normalizeCnPlanningActionDrafts, resolveCnPlanningSource } from './cnPlanningDraft';
import {getCnPanelCultivationCatalog,normalizeCnHeroFavorabilityLevel,normalizeCnPetCodex,normalizeCnHomeTotems} from './cnPanelCultivation';
import {normalizeCnPetCultivationSelection} from './cnPetPlanning';

export const WORKBENCH_DRAFT_SCHEMA_VERSION = 19;
export const WORKBENCH_DRAFT_STORAGE_KEY =
  'promilia-axis-tool:workbench-draft:v19';
export const LEGACY_WORKBENCH_DRAFT_STORAGE_KEYS = Object.freeze([
  'promilia-axis-tool:workbench-draft:v18',
  'promilia-axis-tool:workbench-draft:v17',
  'promilia-axis-tool:workbench-draft:v16',
  'promilia-axis-tool:workbench-draft:v15',
  'promilia-axis-tool:workbench-draft:v14',
  'promilia-axis-tool:workbench-draft:v13',
  'promilia-axis-tool:workbench-draft:v12',
  'promilia-axis-tool:workbench-draft:v11',
  'promilia-axis-tool:workbench-draft:v10',
  'promilia-axis-tool:workbench-draft:v9',
  'promilia-axis-tool:workbench-draft:v8',
  'promilia-axis-tool:workbench-draft:v7',
  'promilia-axis-tool:workbench-draft:v6',
  'promilia-axis-tool:workbench-draft:v5',
  'promilia-axis-tool:workbench-draft:v4',
  'promilia-axis-tool:workbench-draft:v3',
  'promilia-axis-tool:workbench-draft:v2',
  'promilia-axis-tool:workbench-draft:v1',
]);
export const WORKBENCH_DRAFT_FILE_TYPE = 'workbench-draft';
export const WORKBENCH_PROJECT_FILE_TYPE = 'workbench-project';
export const WORKBENCH_PROJECT_FILE_EXTENSION = 'promilia-workbench.json';
export const WORKBENCH_PROJECT_SHARE_PARAM = 'workbenchProject';
export const DEFAULT_WORKBENCH_SEGMENT_SPLIT_OPTIONS = Object.freeze({
  intervalMs: 2000,
  startAfterSelectedAction: false,
  skipExistingSegments: false,
});

export const DEFAULT_WORKBENCH_DEMO_SCENARIO_NAME = '示例方案 · 预览数据';

function resolveDemoSkillId(slot, fallbackSkillId = null) {
  return (
    getSkillsForCharacter(slot?.characterId)[0]?.id ??
    fallbackSkillId ??
    DEFAULT_WORKBENCH_SELECTION.skillId
  );
}

function createDefaultWorkbenchDemoToughnessCapture({
  actionId,
  actorCharacterId,
}) {
  const captureSessionId = 'built-in-m1-demo-toughness-preview-v1';
  const toughnessBefore = 6667;
  const toughnessDeltaApplied = 70;

  return {
    schemaVersion: 1,
    captureSessionId,
    clientRegion: 'built-in-preview',
    clientBuild: 'm1-demo',
    source: 'built-in-m1-example-preview-not-game-capture',
    events: [
      {
        captureSessionId,
        eventType: 'toughness-damage-applied',
        actionId,
        actorId: `actor-${actorCharacterId}`,
        targetId: `enemy-${DEFAULT_WORKBENCH_SELECTION.enemyId}`,
        targetEntityId: `demo-enemy-${DEFAULT_WORKBENCH_SELECTION.enemyId}`,
        sourceElementConfigId: 109001081,
        pathId: '3476557355496561381',
        frameIndex: 36,
        timeMs: 600,
        toughnessBefore,
        toughnessAfter: toughnessBefore - toughnessDeltaApplied,
        toughnessDeltaApplied,
      },
    ],
  };
}

export function createDefaultWorkbenchDraftState() {
  const teamSlots = createDefaultWorkbenchTeamSlots();
  const selection = normalizeWorkbenchSelection(
    DEFAULT_WORKBENCH_SELECTION,
    teamSlots
  );
  return createWorkbenchDraftSnapshot(
    {
      selection,
      teamSlots,
      actorConfigs: createDefaultWorkbenchActorConfigs(selection),
      enemyConfig: { ...DEFAULT_WORKBENCH_ENEMY_CONFIG },
      gameDataBinding: normalizeWorkbenchGameDataBinding(),
      mechanicsProfileSelection: normalizeWorkbenchMechanicsProfileSelection(),
      segmentSplitOptions: { ...DEFAULT_WORKBENCH_SEGMENT_SPLIT_OPTIONS },
      actionDrafts: [createWorkbenchActionDraft()],
      actionRelations: [],
      cycleBoundaries: [],
      initialRuntimeState: null,
      runtimeSampleCaptures: [],
      selectedActionId: DEFAULT_WORKBENCH_ACTION_ID,
    },
    null
  );
}

export function createDefaultWorkbenchDemoDraftState() {
  const teamSlots = createDefaultWorkbenchTeamSlots();
  const selection = normalizeWorkbenchSelection(
    DEFAULT_WORKBENCH_SELECTION,
    teamSlots
  );
  const actorConfigs = createDefaultWorkbenchActorConfigs(selection).map(
    (config, index) => ({
      ...config,
      loadout: {
        ...config.loadout,
        kiboId: getWorkbenchLoadoutOptions().kibos[index]?.id ?? null,
      },
    })
  );
  const [firstSlot, secondSlot, thirdSlot] = teamSlots;
  const firstSkillId = resolveDemoSkillId(firstSlot, selection.skillId);
  const secondSkillId = resolveDemoSkillId(secondSlot);
  const thirdSkillId = resolveDemoSkillId(thirdSlot);
  const actionDrafts = [
    createWorkbenchActionDraft({
      id: DEFAULT_WORKBENCH_ACTION_ID,
      type: 'skill',
      skillId: firstSkillId,
      actorCharacterId: firstSlot.characterId,
      startMs: 0,
      note: '示例预览：HP 使用当前 raw preview，不代表最终伤害。',
    }),
    createWorkbenchActionDraft({
      id: 'demo-actor-2-skill',
      type: 'skill',
      skillId: secondSkillId,
      actorCharacterId: secondSlot.characterId,
      startMs: 3000,
      note: '示例预览：角色 2 动作。',
    }),
    createWorkbenchActionDraft({
      id: 'demo-actor-2-energy',
      type: 'resource',
      actorCharacterId: secondSlot.characterId,
      startMs: 4800,
      durationMs: 1,
      change: 50,
      reason: 'built-in-demo-preview-energy',
      note: '示例预览：显式资源事件，只改变角色 2 能量。',
    }),
    createWorkbenchActionDraft({
      id: 'demo-kibo-2-event',
      type: 'kiboEvent',
      actorCharacterId: secondSlot.characterId,
      startMs: 6500,
      durationMs: 600,
      eventType: 'activation',
      note: '示例预览：奇波事件可编排，未确认能量效果保持 unapplied。',
    }),
    createWorkbenchActionDraft({
      id: 'demo-actor-3-skill',
      type: 'skill',
      skillId: thirdSkillId,
      actorCharacterId: thirdSlot.characterId,
      startMs: 8500,
      note: '示例预览：角色 3 动作。',
    }),
    createWorkbenchActionDraft({
      id: 'demo-enemy-event',
      type: 'enemyEvent',
      actorCharacterId: firstSlot.characterId,
      startMs: 11000,
      durationMs: 900,
      eventType: 'phase',
      note: '示例预览：敌人事件不自动推断 HP 或韧性变化。',
    }),
  ];
  const draft = createWorkbenchDraftSnapshot(
    {
      selection,
      teamSlots,
      actorConfigs,
      enemyConfig: { ...DEFAULT_WORKBENCH_ENEMY_CONFIG },
      gameDataBinding: normalizeWorkbenchGameDataBinding(),
      mechanicsProfileSelection: normalizeWorkbenchMechanicsProfileSelection(),
      segmentSplitOptions: { ...DEFAULT_WORKBENCH_SEGMENT_SPLIT_OPTIONS },
      actionDrafts,
      actionRelations: [],
      cycleBoundaries: [],
      initialRuntimeState: null,
      runtimeSampleCaptures: [
        createDefaultWorkbenchDemoToughnessCapture({
          actionId: DEFAULT_WORKBENCH_ACTION_ID,
          actorCharacterId: firstSlot.characterId,
        }),
      ],
      selectedActionId: DEFAULT_WORKBENCH_ACTION_ID,
    },
    null
  );
  draft.scenarioWorkspace.scenarios[0].name =
    DEFAULT_WORKBENCH_DEMO_SCENARIO_NAME;
  return draft;
}

export function createWorkbenchDraftSnapshot(
  state,
  savedAt = new Date().toISOString()
) {
  const gameDataCompatibilityReport =
    createWorkbenchGameDataCompatibilityReport(state);
  const activeDraft = createWorkbenchScenarioDraftSnapshot(state);
  const scenarioWorkspace = normalizeWorkbenchScenarioWorkspace(
    state?.scenarioWorkspace,
    activeDraft,
    createWorkbenchScenarioDraftSnapshot
  );
  const configurationWorkspace = normalizeWorkbenchConfigurationWorkspace({
    configurationLibrary: state?.configurationLibrary,
    scenarioWorkspace,
    activeDraft,
  });

  const snapshot = {
    schemaVersion: WORKBENCH_DRAFT_SCHEMA_VERSION,
    game: 'azur-promilia',
    type: WORKBENCH_DRAFT_FILE_TYPE,
    savedAt,
    gameDataBinding: normalizeWorkbenchGameDataBinding(state?.gameDataBinding),
    ...configurationWorkspace.activeDraft,
    configurationLibrary: configurationWorkspace.configurationLibrary,
    scenarioWorkspace: configurationWorkspace.scenarioWorkspace,
  };
  return rememberWorkbenchGameDataCompatibilityReport(
    snapshot,
    gameDataCompatibilityReport
  );
}

export function createWorkbenchScenarioDraftSnapshot({
  durationMs,
  selection,
  teamSlots,
  actorConfigs,
  enemyConfig,
  configurationSelection,
  mechanicsProfileSelection,
  segmentSplitOptions,
  cnPlanning,
  actionDrafts,
  actionRelations,
  cycleBoundaries,
  initialRuntimeState,
  combatScenario,
  projectIdentity,
  projectTransport,
  runtimeSampleCaptures,
  selectedActionId,
} = {}) {
  const normalizedDurationMs = normalizeWorkbenchTimelineDuration(durationMs);
  const planning = normalizeCnPlanning(cnPlanning);
  const isPlanning = planning.mode === CN_PLANNING_MODE;
  const normalizedTeamSlots = isPlanning ? normalizeCnPlanningTeamSlots(teamSlots, planning) : normalizeWorkbenchTeamSlots(teamSlots, selection);
  const normalizedSelection = isPlanning ? normalizeCnPlanningSelection(selection, normalizedTeamSlots, planning) : normalizeWorkbenchSelection(selection, normalizedTeamSlots);
  const normalizedActorConfigs = normalizeWorkbenchActorConfigs(
    actorConfigs,
    normalizedSelection,
    normalizedTeamSlots
  );
  const normalizedEnemyConfig = normalizeWorkbenchEnemyConfig(enemyConfig);
  const normalizedSegmentSplitOptions =
    normalizeWorkbenchSegmentSplitOptions(segmentSplitOptions);
  const normalizedActions = isPlanning ? normalizeCnPlanningActionDrafts(actionDrafts) : ensureActionDrafts(
    actionDrafts,
    normalizedSelection,
    normalizedTeamSlots
  );
  const normalizedSelectedActionId = normalizedActions.some(
    action => action.id === selectedActionId
  )
    ? selectedActionId
    : (normalizedActions[0]?.id ?? '');

  return {
    durationMs: normalizedDurationMs,
    selection: normalizedSelection,
    teamSlots: normalizedTeamSlots,
    actorConfigs: normalizedActorConfigs,
    enemyConfig: normalizedEnemyConfig,
    configurationSelection: normalizeWorkbenchConfigurationSelection(
      configurationSelection
    ),
    mechanicsProfileSelection: normalizeWorkbenchMechanicsProfileSelection(
      mechanicsProfileSelection
    ),
    segmentSplitOptions: normalizedSegmentSplitOptions,
    cnPlanning: normalizeCnPlanning(cnPlanning),
    actionDrafts: normalizedActions,
    actionRelations: normalizeWorkbenchActionRelations(
      actionRelations,
      normalizedActions
    ),
    cycleBoundaries: normalizeWorkbenchCycleBoundaries(
      cycleBoundaries,
      normalizedDurationMs
    ),
    initialRuntimeState: normalizeInitialRuntimeState(initialRuntimeState, {
      controlledActor: {
        actorId: `actor-${normalizedTeamSlots[0].characterId}`,
        characterId: normalizedTeamSlots[0].characterId,
      },
    }),
    combatScenario: normalizeCombatScenario(combatScenario),
    projectIdentity: normalizeWorkbenchProjectIdentity(projectIdentity),
    projectTransport: normalizeWorkbenchProjectTransport(projectTransport),
    runtimeSampleCaptures: normalizeWorkbenchRuntimeSampleCaptures(
      runtimeSampleCaptures
    ),
    selectedActionId: normalizedSelectedActionId,
  };
}

function normalizeWorkbenchProjectIdentity(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { id: '', name: '', createdAt: '', updatedAt: '' };
  }
  return {
    id: String(value.id ?? '').trim(),
    name: String(value.name ?? '').trim(),
    createdAt: String(value.createdAt ?? '').trim(),
    updatedAt: String(value.updatedAt ?? '').trim(),
  };
}

function normalizeWorkbenchProjectTransport(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const transport=JSON.parse(JSON.stringify(value));
  const isRecord=row=>row&&typeof row==='object'&&!Array.isArray(row);
  if(Object.hasOwn(transport,'cnPetCodex'))transport.cnPetCodex=normalizeCnPetCodex(transport.cnPetCodex);
  if(Object.hasOwn(transport,'cnHomeTotems'))transport.cnHomeTotems=normalizeCnHomeTotems(transport.cnHomeTotems);
  if(isRecord(transport.cnPlanningBaselinesByCharacter)){
    transport.cnPlanningBaselinesByCharacter=Object.fromEntries(Object.entries(transport.cnPlanningBaselinesByCharacter)
      .filter(([,row])=>isRecord(row)).map(([characterId,row])=>[characterId,{
        ...row,heroFavorabilityLevel:normalizeCnHeroFavorabilityLevel(characterId,row.heroFavorabilityLevel),
      }]));
  }
  const baseline=transport.cnPlanningReferenceBaseline;
  if(isRecord(baseline)&&Object.hasOwn(baseline,'heroFavorabilityLevel')){
    const heroId=Object.keys(getCnPanelCultivationCatalog().heroFavorability)
      .find(id=>getCnPanelCultivationCatalog().heroFavorability[id].maxLevel>0);
    baseline.heroFavorabilityLevel=normalizeCnHeroFavorabilityLevel(heroId,baseline.heroFavorabilityLevel);
  }
  const clock=transport.cnSearchClock;
  if(clock?.basisVersion===1&&Number.isSafeInteger(clock.clockWindowMs)&&clock.clockWindowMs>0){
    // Workbench's planning DTO already carries the saved baseline. Promote
    // only the requested duration, never an exported trace or score.
    transport.cnPlanningReferenceBaseline={...(isRecord(baseline)?baseline:{}),requestedClockWindowMs:clock.clockWindowMs};
  }
  if(isRecord(transport.cnPlanningPetByCharacter)){
    transport.cnPlanningPetByCharacter=Object.fromEntries(Object.entries(transport.cnPlanningPetByCharacter)
      .filter(([,row])=>isRecord(row)).map(([characterId,row])=>[characterId,{
        ...row,...normalizeCnPetCultivationSelection(row),
      }]));
  }
  return transport;
}

export function createWorkbenchProjectFileSnapshot(
  state,
  exportedAt = new Date().toISOString()
) {
  const snapshot = createWorkbenchDraftSnapshot(state, exportedAt);
  return {
    ...snapshot,
    type: WORKBENCH_PROJECT_FILE_TYPE,
    exportedAt,
  };
}

export function serializeWorkbenchProjectFile(state, exportedAt) {
  return JSON.stringify(
    createWorkbenchProjectFileSnapshot(state, exportedAt),
    null,
    2
  );
}

export function createWorkbenchProjectShareCode(state, exportedAt) {
  return encodeBase64Url(serializeWorkbenchProjectFile(state, exportedAt));
}

export function parseWorkbenchProjectShareCode(rawCode) {
  const code = typeof rawCode === 'string' ? rawCode.trim() : '';
  if (!code) {
    return null;
  }

  try {
    return parseWorkbenchProjectFile(decodeBase64Url(code));
  } catch {
    return null;
  }
}

export function parseWorkbenchProjectFile(rawProject) {
  const sourceProject = parseWorkbenchDraftPayload(rawProject);
  if (!sourceProject || !isSupportedWorkbenchProjectPayload(sourceProject)) {
    return null;
  }
  const project = migrateLegacyWorkbenchSpUnits(sourceProject);
  return createWorkbenchDraftSnapshot(
    project,
    project.savedAt ?? project.exportedAt ?? null
  );
}

export function createWorkbenchProjectFileName(snapshot, now = new Date()) {
  const savedAt =
    snapshot?.exportedAt ?? snapshot?.savedAt ?? now.toISOString();
  const dateText =
    String(savedAt).slice(0, 10) || now.toISOString().slice(0, 10);
  const actionCount = Array.isArray(snapshot?.actionDrafts)
    ? snapshot.actionDrafts.length
    : 0;
  return `promilia-workbench-${dateText}-${actionCount}actions.${WORKBENCH_PROJECT_FILE_EXTENSION}`;
}

export function normalizeWorkbenchSegmentSplitOptions(options = {}) {
  const source = options ?? {};

  return {
    intervalMs: clampNumber(
      source.intervalMs,
      100,
      10000,
      DEFAULT_WORKBENCH_SEGMENT_SPLIT_OPTIONS.intervalMs
    ),
    startAfterSelectedAction:
      source.startAfterSelectedAction == null
        ? DEFAULT_WORKBENCH_SEGMENT_SPLIT_OPTIONS.startAfterSelectedAction
        : Boolean(source.startAfterSelectedAction),
    skipExistingSegments:
      source.skipExistingSegments == null
        ? DEFAULT_WORKBENCH_SEGMENT_SPLIT_OPTIONS.skipExistingSegments
        : Boolean(source.skipExistingSegments),
  };
}

export function parseWorkbenchDraft(rawDraft) {
  const sourceDraft = parseWorkbenchDraftPayload(rawDraft);
  if (!sourceDraft || !isWorkbenchDraftPayload(sourceDraft)) {
    return null;
  }
  const draft = migrateLegacyWorkbenchSpUnits(sourceDraft);

  return createWorkbenchDraftSnapshot(draft, draft.savedAt ?? null);
}

function parseWorkbenchDraftPayload(rawDraft) {
  if (!rawDraft) {
    return null;
  }

  try {
    return typeof rawDraft === 'string' ? JSON.parse(rawDraft) : rawDraft;
  } catch {
    return null;
  }
}

function migrateLegacyWorkbenchSpUnits(payload) {
  // SP units became absolute in v17; v17 -> v18 must not scale a second time.
  if (Number(payload?.schemaVersion) >= 17) {
    return payload;
  }
  return migrateLegacySpNode(payload);
}

function migrateLegacySpNode(value) {
  if (Array.isArray(value)) {
    return value.map(migrateLegacySpNode);
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const migrated = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      migrateLegacySpNode(child),
    ])
  );
  if (Array.isArray(migrated.actorConfigs)) {
    migrated.actorConfigs = migrated.actorConfigs.map(
      migrateLegacyActorConfigSp
    );
  }
  if (migrated.initialRuntimeState) {
    migrated.initialRuntimeState = migrateLegacyInitialRuntimeSp(
      migrated.initialRuntimeState
    );
  }
  return migrated;
}

function migrateLegacyActorConfigSp(config) {
  if (!config || typeof config !== 'object' || config.initialSp == null) {
    return config;
  }
  return {
    ...config,
    initialSp: scaleLegacyNormalizedSpValue(config.initialSp),
  };
}

function migrateLegacyInitialRuntimeSp(state) {
  const migrated = { ...state };
  if (Array.isArray(state.selfEnergyByActor)) {
    migrated.selfEnergyByActor = state.selfEnergyByActor.map(entry =>
      migrateLegacyRuntimeSpEntry(entry)
    );
  }
  if (Array.isArray(state.kiboEnergyBySlot)) {
    migrated.kiboEnergyBySlot = state.kiboEnergyBySlot.map(entry =>
      migrateLegacyRuntimeSpEntry(entry)
    );
  }
  return migrated;
}

function migrateLegacyRuntimeSpEntry(entry) {
  if (!entry || typeof entry !== 'object') return entry;
  const legacyNormalized =
    entry.maxValue == null ||
    (Number(entry.maxValue) > 0 && Number(entry.maxValue) <= 1);
  if (!legacyNormalized) return entry;
  return {
    ...entry,
    currentValue: scaleLegacyNormalizedSpValue(entry.currentValue),
    maxValue: AZPR_DEFAULT_EFFECTIVE_MAX_SP,
    valueUnit: 'absolute-sp-points',
  };
}

function hasValidPlanningSources(payload) {
  if (Number(payload?.schemaVersion) < 18) return true;
  const drafts = [payload, ...(payload?.scenarioWorkspace?.scenarios ?? []).map(scenario => scenario?.draft)];
  return drafts.every(draft => {
    const planning = draft?.cnPlanning;
    if (planning == null || planning.mode === 'legacy-preview') return true;
    if (planning.mode !== CN_PLANNING_MODE) return false;
    const source = planning.source;
    if (!source || typeof source !== 'object' || Array.isArray(source)) return false;
    const legacyIdentity = (source.sourceSnapshotId == null || source.sourceSnapshotId === '') &&
      resolveCnPlanningSource(normalizeCnPlanning(planning)).status === 'ready';
    return (typeof source.sourceSnapshotId === 'string' && source.sourceSnapshotId !== '' || legacyIdentity) &&
      typeof source.dataBuild === 'string' &&
      typeof source.mechanicsBuild === 'string' &&
      typeof source.rulesetId === 'string' &&
      source.packageBuilds &&
      ['raw_base_package', 'raw_streaming_package', 'raw_nostreaming_package', 'default_package']
        .every(key => typeof source.packageBuilds[key] === 'string');
  });
}

function isWorkbenchDraftPayload(payload) {
  return (
    isSupportedWorkbenchDraftSchema(payload?.schemaVersion) &&
    hasValidPlanningSources(payload) &&
    payload?.game === 'azur-promilia' &&
    payload?.type === WORKBENCH_DRAFT_FILE_TYPE
  );
}

function isSupportedWorkbenchProjectPayload(payload) {
  return (
    isSupportedWorkbenchDraftSchema(payload?.schemaVersion) &&
    hasValidPlanningSources(payload) &&
    payload?.game === 'azur-promilia' &&
    [WORKBENCH_DRAFT_FILE_TYPE, WORKBENCH_PROJECT_FILE_TYPE].includes(
      payload?.type
    )
  );
}

export function saveWorkbenchDraft(storage, state) {
  if (!storage) {
    return null;
  }

  const snapshot = createWorkbenchDraftSnapshot(state);
  storage.setItem(WORKBENCH_DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
  return snapshot;
}

export function loadWorkbenchDraft(storage) {
  if (!storage) {
    return null;
  }

  for (const storageKey of [
    WORKBENCH_DRAFT_STORAGE_KEY,
    ...LEGACY_WORKBENCH_DRAFT_STORAGE_KEYS,
  ]) {
    const draft = parseWorkbenchDraft(storage.getItem(storageKey));
    if (draft) {
      return draft;
    }
  }
  return null;
}

export function clearWorkbenchDraft(storage) {
  storage?.removeItem(WORKBENCH_DRAFT_STORAGE_KEY);
  LEGACY_WORKBENCH_DRAFT_STORAGE_KEYS.forEach(storageKey =>
    storage?.removeItem(storageKey)
  );
}

function isSupportedWorkbenchDraftSchema(schemaVersion) {
  const version = Number(schemaVersion);
  return (
    Number.isInteger(version) &&
    version >= 1 &&
    version <= WORKBENCH_DRAFT_SCHEMA_VERSION
  );
}

function ensureActionDrafts(actionDrafts, selection, teamSlots) {
  const normalizedActions = normalizeWorkbenchActionDrafts(
    actionDrafts,
    selection,
    teamSlots
  );
  if (normalizedActions.length > 0 || Array.isArray(actionDrafts)) {
    return normalizedActions;
  }

  const normalizedSelection = normalizeWorkbenchSelection(selection);
  return [
    createWorkbenchActionDraft({
      skillId: normalizedSelection.skillId,
      actorCharacterId: normalizedSelection.characterId,
    }),
  ];
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}
