import { CN_PLANNING_MODE } from '../../domain/cnPlanningDraft';

const CRIT_MODE_LABEL = Object.freeze({
  0: 'none',
  1: 'seed',
  2: 'expected',
});

/**
 * Resolves the authoritative view state for the workbench full report strip,
 * right analysis panel, timeline overlays, and resource curves.
 *
 * Strictly prevents displaying a stale/mismatched report (especially across
 * critMode/critSeed changes, blocked inputs, or failed quiet/loud refreshes)
 * as if it belonged to the current input key.
 */
export function resolveCnFullReportViewState({
  inputKey = '',
  report = null,
  reportKey = '',
  timelineStatus = 'idle',
  supportSupported = true,
  fullReportError = '',
  calculationRunning = false,
  fullReportRefreshing = false,
  actionCount = 0,
  recoveredReplay = null,
  critMode = 0,
  critSeed = 12345,
} = {}) {
  if (recoveredReplay) {
    return {
      status: 'recovered',
      displayReport: null,
      stale: false,
      blocked: false,
      errorMessage: '',
      loading: false,
    };
  }

  if (!(actionCount > 0)) {
    return {
      status: 'empty',
      displayReport: null,
      stale: false,
      blocked: false,
      errorMessage: '',
      loading: false,
    };
  }

  if (fullReportError) {
    return {
      status: 'error',
      displayReport: null,
      stale: true,
      blocked: false,
      errorMessage: String(fullReportError),
      loading: false,
    };
  }

  if (!supportSupported || timelineStatus === 'blocked') {
    return {
      status: 'blocked',
      displayReport: null,
      stale: true,
      blocked: true,
      errorMessage: '',
      loading: false,
    };
  }

  const isKeyCurrent = Boolean(
    report?.kind === 'cn-headless-result-report' &&
    reportKey &&
    reportKey === inputKey,
  );
  const expectedCritLabel = CRIT_MODE_LABEL[critMode] ?? 'none';
  const explicitCrit = report?.criticalConfiguration ?? null;
  const reportCritLabel = explicitCrit?.critMode ?? report?.damageAttribution?.critMode ?? null;
  const reportSeed = explicitCrit ? explicitCrit.seed : (report?.damageAttribution?.seed ?? null);
  const critMatches = !reportCritLabel || reportCritLabel === expectedCritLabel;
  const seedMatches = critMode !== 1 || (explicitCrit
    ? (reportSeed != null && Number(reportSeed) === Number(critSeed))
    : (reportSeed == null || Number(reportSeed) === Number(critSeed)));

  if (isKeyCurrent && critMatches && seedMatches) {
    return {
      status: 'ready',
      displayReport: report,
      stale: false,
      blocked: false,
      errorMessage: '',
      loading: false,
    };
  }

  if (calculationRunning || fullReportRefreshing || timelineStatus === 'running') {
    return {
      status: 'loading',
      displayReport: null,
      stale: true,
      blocked: false,
      errorMessage: '',
      loading: true,
    };
  }

  return {
    status: 'stale',
    displayReport: null,
    stale: true,
    blocked: false,
    errorMessage: '',
    loading: false,
  };
}

/**
 * Resolves the synchronization state of an open CnCombatReportDialog against
 * the workbench's current semantic input key and calculation status.
 */
export function resolveCnCombatReportSyncState({
  openReport = null,
  reportRecomputed = false,
  openReportKey = '',
  inputKey = '',
  supportSupported = true,
  timelineStatus = 'idle',
  calculationRunning = false,
  fullReportRefreshing = false,
  fullReportError = '',
  supportIssues = [],
} = {}) {
  if (!openReport) {
    return { status: 'closed', message: '' };
  }
  if (!reportRecomputed || !openReportKey) {
    return { status: 'imported', message: '' };
  }
  if (calculationRunning || fullReportRefreshing) {
    return { status: 'refreshing', message: '正在按最新配置与暴击口径重新计算战报…' };
  }
  if (fullReportError) {
    return { status: 'error', message: `战报重算失败（当前显示为旧结果）：${fullReportError}` };
  }
  if (!supportSupported || timelineStatus === 'blocked') {
    const detail = supportIssues.length ? `：${supportIssues.join('；')}` : '';
    return { status: 'error', message: `当前配置存在阻塞，战报尚未更新${detail}` };
  }
  if (openReportKey !== inputKey) {
    return { status: 'stale', message: '配置或暴击口径已变更，当前显示为旧计算结果' };
  }
  return { status: 'current', message: '' };
}

/**
 * Separates user semantic actions from read-only autonomous kibo projections
 * (and hero auto-triggered fragments) per rev13 §7.
 */
export function summarizeCnActionCounts({
  actionDrafts = [],
  projectedActions = [],
  recoveredReplay = null,
} = {}) {
  const autoKiboProjectionCount = (projectedActions ?? []).filter(
    action => action?.type === 'kiboEvent' && action?.sourceTriggeredFragment === true,
  ).length;
  const autoHeroFragmentCount = (projectedActions ?? []).filter(
    action => action?.type !== 'kiboEvent' && action?.sourceTriggeredFragment === true,
  ).length;

  if (recoveredReplay) {
    const editableCastCount = Number.isSafeInteger(recoveredReplay.editableCastCount)
      ? recoveredReplay.editableCastCount
      : (actionDrafts ?? []).filter(a => a?.type !== 'switch').length;
    const switchCount = Number.isSafeInteger(recoveredReplay.switchCount)
      ? recoveredReplay.switchCount
      : (actionDrafts ?? []).filter(a => a?.type === 'switch').length;
    const readOnlyCastCount = Number.isSafeInteger(recoveredReplay.readOnlyCastCount)
      ? recoveredReplay.readOnlyCastCount
      : autoKiboProjectionCount + autoHeroFragmentCount;
    const userActionCount = editableCastCount + switchCount;
    const footerParts = [`可编辑施放 ${editableCastCount}`, `切人 ${switchCount}`];
    if (autoKiboProjectionCount > 0) footerParts.push(`只读奇波 ${autoKiboProjectionCount}`);
    return {
      userActionCount,
      editableCastCount,
      switchCount,
      readOnlyCastCount,
      autoKiboProjectionCount,
      autoHeroFragmentCount,
      footerText: footerParts.join(' · '),
      exportText: footerParts.join(' / '),
    };
  }

  const userActionCount = (actionDrafts ?? []).filter(
    action => !action?.timingSource || action.timingSource === CN_PLANNING_MODE,
  ).length;
  const parts = [`用户动作 ${userActionCount}`];
  if (autoKiboProjectionCount > 0) parts.push(`奇波自动投影 ${autoKiboProjectionCount}`);
  return {
    userActionCount,
    editableCastCount: userActionCount,
    switchCount: (actionDrafts ?? []).filter(a => a?.type === 'switch').length,
    readOnlyCastCount: autoKiboProjectionCount + autoHeroFragmentCount,
    autoKiboProjectionCount,
    autoHeroFragmentCount,
    footerText: parts.join(' · '),
    exportText: autoKiboProjectionCount > 0
      ? `用户动作 ${userActionCount} 条 · 奇波自动投影 ${autoKiboProjectionCount} 条`
      : `用户动作 ${userActionCount} 条`,
  };
}

/**
 * Decides whether a completed calculation should write into / open CnCombatReportDialog.
 * Respects user close while a refresh or open request is in flight without suppressing
 * workbench result updates.
 */
export function shouldApplyReportToOpenDialog({
  openMode = false,
  dialogCurrentlyOpen = false,
  dialogRecomputed = false,
  sessionAtStart = 0,
  currentSession = 0,
} = {}) {
  if (!openMode) return false;
  if (sessionAtStart !== currentSession) return false;
  if (openMode === 'if-open') {
    return Boolean(dialogCurrentlyOpen && dialogRecomputed);
  }
  return openMode === true;
}

/**
 * Extracts a report's own recorded critical configuration without falling back to
 * the live workbench scenario.
 */
export function extractCnReportCriticalMetadata(report) {
  if (!report || typeof report !== 'object') {
    return { critMode: 0, critLabel: 'none', critSeed: null, known: false, isObservedReplay: false };
  }
  const isObservedReplay = Boolean(report.recoveredAbyssCalculation);
  const cfg = report.criticalConfiguration;
  if (cfg && ['none', 'seed', 'expected'].includes(cfg.critMode)) {
    const critMode = cfg.critMode === 'expected' ? 2 : cfg.critMode === 'seed' ? 1 : 0;
    const critSeed = critMode === 1 && Number.isSafeInteger(cfg.seed) ? cfg.seed : null;
    return { critMode, critLabel: cfg.critMode, critSeed, known: true, isObservedReplay };
  }
  const attr = report.damageAttribution;
  if (attr && ['none', 'seed', 'expected'].includes(attr.critMode)) {
    const critMode = attr.critMode === 'expected' ? 2 : attr.critMode === 'seed' ? 1 : 0;
    const critSeed = critMode === 1 && Number.isSafeInteger(attr.seed) ? attr.seed : null;
    return { critMode, critLabel: attr.critMode, critSeed, known: true, isObservedReplay };
  }
  for (const hit of report.ordinaryCriticalHits ?? []) {
    if (hit?.policy === 'expected-critical-reference') {
      return { critMode: 2, critLabel: 'expected', critSeed: null, known: true, isObservedReplay };
    }
    if (Number.isSafeInteger(hit?.seed) || hit?.reference === 'seeded-hit-identity-reference') {
      return {
        critMode: 1,
        critLabel: 'seed',
        critSeed: Number.isSafeInteger(hit.seed) ? hit.seed : null,
        known: true,
        isObservedReplay,
      };
    }
  }
  for (const snap of report.snapshots ?? []) {
    const critStep = snap?.calculationTrace?.find?.(step => step?.name === 'ordinary-critical');
    if (critStep?.stepContext?.criticalPolicy === 'expected-critical-reference') {
      return { critMode: 2, critLabel: 'expected', critSeed: null, known: true, isObservedReplay };
    }
    if (critStep?.stepContext?.criticalPolicy === 'native-random-sample') {
      return { critMode: 1, critLabel: 'seed', critSeed: null, known: true, isObservedReplay };
    }
  }
  if (isObservedReplay) {
    return { critMode: 0, critLabel: 'none', critSeed: null, known: true, isObservedReplay: true };
  }
  return { critMode: 0, critLabel: 'none', critSeed: null, known: false, isObservedReplay: false };
}

/**
 * Resolves the critical-mode display and editability props for CnCombatReportDialog.
 * Read-only imported reports and standalone input reports display only their own recorded
 * critical metadata and are locked with a non-replay reason so interaction never mutates
 * the live workbench scenario.
 */
export function resolveCnCombatReportDialogCritProps({
  report = null,
  reportRecomputed = false,
  openReportKey = '',
  recoveredReplay = null,
  workbenchCritMode = 0,
  workbenchCritSeed = 12345,
} = {}) {
  const isLiveWorkbenchReport = Boolean(
    report && reportRecomputed && openReportKey && !recoveredReplay && !report.recoveredAbyssCalculation,
  );
  if (isLiveWorkbenchReport) {
    return {
      editable: true,
      critMode: workbenchCritMode,
      critSeed: workbenchCritSeed,
      critLocked: false,
      critLockedReason: '',
    };
  }
  const meta = extractCnReportCriticalMetadata(report);
  let critLockedReason = '只读导入报告';
  if (meta.isObservedReplay || (recoveredReplay && Boolean(openReportKey))) {
    critLockedReason = '沿用实录暴击态';
  } else if (reportRecomputed && !openReportKey) {
    critLockedReason = meta.critMode === 1 && meta.critSeed != null
      ? `独立输入报告（只读）· 种子 #${meta.critSeed}`
      : '独立输入报告（只读）';
  } else if (!meta.known) {
    critLockedReason = '只读导入报告（未标注口径）';
  } else if (meta.critMode === 1 && meta.critSeed != null) {
    critLockedReason = `只读导入报告 · 种子 #${meta.critSeed}`;
  }
  return {
    editable: false,
    critMode: meta.critMode,
    critSeed: meta.critSeed ?? 12345,
    critLocked: true,
    critLockedReason,
  };
}
