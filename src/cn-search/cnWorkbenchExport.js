import { createCnBossReleaseDraft, CN_PUBLIC_BETA_QUICK_START_EXAMPLE_ID } from '../domain/cnBossRelease';
import { CN_PLANNING_REFERENCE_BASELINE } from '../domain/cnPlanningCalculation';
import { normalizeCnPlanningSwitchPlan, inspectCnPlanningSwitchPlan } from '../domain/cnPlanningPlayerSwitches';
import { collectCnPetDeployments } from '../domain/cnPetPlanning';
import { normalizeCnHomeTotems, normalizeCnPetCodex } from '../domain/cnPanelCultivation';
import { createWorkbenchScenarioDraftSnapshot, parseWorkbenchProjectFile, serializeWorkbenchProjectFile } from '../domain/workbenchDraftStorage';
import { normalizeWorkbenchTimelineDuration } from '../domain/workbenchTimelineDuration';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../simulation/compiler/cnSourceSnapshot';
import { findCnSearchActionIdentityIssue, normalizeCnSearchActions } from './cnSearchActionIdentity';
import { createCnSearchCycle, expandCnSearchCycle } from './cnSearchCycle';

export function createCnSearchDraft({
  seedProject, preset, windowMs, enemyHp, ordinaryCritical, cycle, clockBasis = 'elapsed', extendCampaignWindow = false,
} = {}) {
  if (!['elapsed', 'campaign'].includes(clockBasis)) throw new Error('clockBasis 必须为 elapsed 或 campaign');
  const draft = seedProject === undefined
    ? createCnBossReleaseDraft(createWorkbenchScenarioDraftSnapshot(), CN_PUBLIC_BETA_QUICK_START_EXAMPLE_ID)
    : parseWorkbenchProjectFile(seedProject);
  if (draft?.cnPlanning?.source?.sourceSnapshotId !== CN_PUBLIC_BETA_SOURCE_ID || draft.projectTransport?.cnRecoveredBattle) {
    throw new Error('种子项目需要为可编辑的公测 3217420 工作台文件');
  }
  const transport = { ...draft.projectTransport };
  const baseline = { ...transport.cnPlanningReferenceBaseline };
  const critical = ordinaryCritical ?? (seedProject === undefined ? 2
    : (baseline.ordinaryCritical ?? CN_PLANNING_REFERENCE_BASELINE.ordinaryCritical));
  if (![0, 1, 2].includes(critical)) throw new Error('ordinaryCritical 必须为 0、1 或 2');
  if (seedProject === undefined) baseline.nativePanel = 1;
  if (critical !== 0 && baseline.nativePanel == null) baseline.nativePanel = 1;
  if (preset !== undefined) baseline.targetEnemyPreset = preset;
  if (enemyHp !== undefined) {
    if (!Number.isSafeInteger(enemyHp) || enemyHp < 1) throw new Error('目标生命需要为正整数');
    baseline.maxHp = enemyHp;
    delete baseline.targetEnemyPreset;
  }
  const searchCycle = cycle ? createCnSearchCycle(cycle) : null;
  if (searchCycle && windowMs !== undefined) throw new Error('稳态循环的观察窗由周期长度和轮数确定');
  const clockWindowMs = searchCycle ? searchCycle.cycleMs * searchCycle.cycles : windowMs ?? draft.durationMs;
  if (!Number.isSafeInteger(clockWindowMs) || clockWindowMs < 20 || clockWindowMs % 20 ||
      normalizeWorkbenchTimelineDuration(clockWindowMs) !== clockWindowMs) {
    throw new Error('观察窗需同时对齐公测 20ms 计算网格和工作台 60 FPS 时间尺（例如 15000、30000 或 60000ms）');
  }
  // A fixed campaign target can use extra elapsed observation, never a
  // smaller denominator when the allowance is insufficient.
  const durationMs = clockWindowMs + (!searchCycle && clockBasis === 'campaign' && extendCampaignWindow ? 5000 : 0);
  if (!Number.isSafeInteger(durationMs)) throw new Error('展开后的经过观察窗超出可用范围');
  transport.cnPlanningReferenceBaseline = { ...baseline, ordinaryCritical: critical };
  return { ...draft, durationMs, clockBasis, clockWindowMs, projectTransport: transport,
    ...(searchCycle ? { searchCycle } : {}),
    actionDrafts: draft.actionDrafts.filter(action => action.startMs < (searchCycle?.cycleMs ?? durationMs)) };
}

// Translate the saved scenario to the same semantic DTO used by the Workbench worker.
export function createCnSearchPlanningOptions(draft, actions = draft.actionDrafts) {
  const { teamSlots, cnPlanning: planning, projectTransport: transport } = draft;
  const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, ...transport.cnPlanningReferenceBaseline };
  const members = teamSlots.filter(slot => slot.characterId != null);
  const sharedKeys = ['targetDefense', 'targetToughness', 'targetShieldValue', 'targetJointStrikeEnemyId', 'targetEnemyPreset',
    'maxHp', 'skillTimelineEnabled', 'npcCombatFrame', 'ordinaryCritical', 'ordinaryCriticalSeed'];
  const shared = Object.fromEntries(sharedKeys.map(key => [key, baseline[key]]));
  const baselinesByCharacter = Object.fromEntries(members.map(({ characterId }, index) => {
    const fallback = index === 0 ? baseline : { ...CN_PLANNING_REFERENCE_BASELINE,
      characterLevel: baseline.characterLevel, nativePanel: baseline.nativePanel, initialEnergy: baseline.initialEnergy };
    return [characterId, { ...fallback, ...transport.cnPlanningBaselinesByCharacter?.[characterId], ...shared }];
  }));
  const plan = normalizeCnPlanningSwitchPlan(transport.cnPlayerSwitchPlan, { planning, actions, teamSlots });
  const switches = inspectCnPlanningSwitchPlan({ plan, planning, actions, teamSlots });
  if (switches.issues.length) throw new Error(switches.issues.join('；'));
  const petDeployments = collectCnPetDeployments(teamSlots, transport.cnPlanningPetByCharacter);
  return { planning, actions, teamSlots, observationMs: draft.durationMs, baselinesByCharacter,
    baseline: members.length === 1 ? baselinesByCharacter[members[0].characterId] : baseline,
    initialActorId: switches.initialActorId, playerSwitches: switches.playerSwitches,
    cnHomeTotems: normalizeCnHomeTotems(transport.cnHomeTotems), cnPetCodex: normalizeCnPetCodex(transport.cnPetCodex),
    ...(petDeployments.length ? { petDeployments } : {}) };
}

export function exportCnSearchWorkbenchProject(draft, candidate) {
  if (!candidate?.legal || !Array.isArray(candidate.actions)) throw new Error('只能导出已通过验证的候选轴');
  const actionDrafts = normalizeCnSearchActions(candidate.actions);
  const identityIssue = findCnSearchActionIdentityIssue(actionDrafts);
  if (identityIssue) throw new Error(identityIssue);
  const trace = candidate.clockTrace;
  const cnSearchClock = trace ? {
    clockBasis: candidate.clockBasis, basisVersion: trace.basisVersion, source: trace.source,
    scoreStatus: candidate.scoreStatus ?? candidate.scoreWindow?.status ?? null,
    clockWindowMs: draft.clockWindowMs ?? draft.durationMs, trace: {
      origin: trace.origin, coverageEndElapsedMs: trace.coverageEndElapsedMs,
      pausedMs: candidate.metricsByBasis.campaign.pausedMs, intervalCount: trace.intervals.length,
    },
    ...(candidate.cycleClosure ? { closed: candidate.cycleClosure.closed } : {}),
  } : null;
  return serializeWorkbenchProjectFile({ ...draft,
    ...(cnSearchClock ? { projectTransport: { ...draft.projectTransport, cnSearchClock } } : {}),
    actionDrafts: draft.searchCycle ? expandCnSearchCycle(actionDrafts, draft.searchCycle) : actionDrafts,
    selectedActionId: actionDrafts[0]?.id ?? null });
}
