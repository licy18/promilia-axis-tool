import { CN_PLANNING_MODE } from '../../domain/cnPlanningDraft';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { CANONICAL_HASH_ALGORITHM } from '../../simulation/headless/canonicalSerialization';

const CANONICAL_FINGERPRINT_RE = /^[0-9a-f]{16}$/u;

/**
 * Defense-in-depth 20ms grid alignment for click/auto-append start times:
 * rounds non-multiples UP to the next 20ms boundary (avoiding floating-point
 * drift on exact multiples) and clamps into [0, floor(observationMs / step) * step].
 */
export function alignCnAppendStartMs(rawStartMs, observationMs = null, stepMs = 20) {
  if (rawStartMs == null || rawStartMs === '') return null;
  const num = Number(rawStartMs);
  if (!Number.isFinite(num)) return null;
  const step = Number.isFinite(Number(stepMs)) && Number(stepMs) > 0 ? Number(stepMs) : 20;
  const clampedNonNeg = Math.max(0, num);
  const ceiled = clampedNonNeg <= 0 ? 0 : Math.ceil((clampedNonNeg - 1e-6) / step) * step;
  const maxObs = Number(observationMs);
  if (Number.isFinite(maxObs) && maxObs >= 0) {
    const maxAligned = Math.floor(maxObs / step) * step;
    return Math.min(ceiled, Math.max(0, maxAligned)) || 0;
  }
  return ceiled || 0;
}

export function isCnVisualTimelineReport(report) {
  return report?.kind === 'cn-headless-result-report' || report?.kind === 'cn-edit-fast-report';
}

export function isCnFormalPlanningReport(report) {
  return (
    report?.kind === 'cn-headless-result-report' &&
    report.hashes?.algorithm === CANONICAL_HASH_ALGORITHM &&
    typeof report.hashes.input === 'string' &&
    CANONICAL_FINGERPRINT_RE.test(report.hashes.input) &&
    typeof report.hashes.data === 'string' &&
    CANONICAL_FINGERPRINT_RE.test(report.hashes.data)
  );
}

const KNOWN_DERIVED_SKILL_LABELS = Object.freeze({
  10900241: '勇毅投枪',
  10900143: '涌雷动之跃',
  10100343: '星鸣技派生',
  11100105: '疾风投羽追击',
});

let cachedCatalogSkillNames = null;
let cachedCatalogHeroNames = null;

function ensureCatalogNameMaps() {
  if (cachedCatalogSkillNames && cachedCatalogHeroNames) return;
  cachedCatalogSkillNames = new Map();
  cachedCatalogHeroNames = new Map();
  for (const catalog of Object.values(CN_PLANNING_CATALOGS ?? {})) {
    for (const hero of catalog?.heroes ?? []) {
      const charId = Number(hero?.characterId);
      if (Number.isSafeInteger(charId) && hero?.name && !cachedCatalogHeroNames.has(charId)) {
        cachedCatalogHeroNames.set(charId, hero.name);
      }
      for (const act of hero?.actions ?? []) {
        const sid = Number(act?.skillId);
        const label = act?.standardName || act?.name || '';
        if (Number.isSafeInteger(sid) && label && !cachedCatalogSkillNames.has(sid)) {
          cachedCatalogSkillNames.set(sid, label);
        }
      }
    }
  }
}

function resolveFriendlyCnSkillName(skillId, context = {}) {
  const num = Number(skillId);
  if (Number.isSafeInteger(num)) {
    const custom = context.resolveSkillName?.(num);
    if (typeof custom === 'string' && custom.trim() && !/\d{6,}/.test(custom)) {
      return custom.trim();
    }
    if (KNOWN_DERIVED_SKILL_LABELS[num]) {
      return KNOWN_DERIVED_SKILL_LABELS[num];
    }
    ensureCatalogNameMaps();
    const fromCatalog = cachedCatalogSkillNames.get(num);
    if (fromCatalog && !/\d{6,}/.test(fromCatalog)) {
      return fromCatalog;
    }
  }
  const related = Array.isArray(context.relatedActionNames)
    ? context.relatedActionNames.find(name => typeof name === 'string' && name.trim() && !/\d{6,}/.test(name))
    : '';
  return related ? related.trim() : '';
}

function sanitizeCnDiagnosticCopy(text, context = {}) {
  if (!text) return '';
  let out = String(text);
  out = out.replace(/(自动派生技能|派生技能|技能)\s*#?(\d{6,9})\b/gu, (_match, prefix, idStr) => {
    const name = resolveFriendlyCnSkillName(Number(idStr), context);
    return name ? `${prefix}「${name}」` : prefix;
  });
  out = out.replace(/\b(?:skill|control)\s*#?(\d{6,9})\b/giu, (_match, idStr) => {
    const name = resolveFriendlyCnSkillName(Number(idStr), context);
    return name ? `「${name}」` : '关联技能';
  });
  out = out.replace(/\bactor-(\d{5,9})\b/giu, (_match, idStr) => {
    ensureCatalogNameMaps();
    return cachedCatalogHeroNames.get(Number(idStr)) || '角色';
  });
  out = out.replace(/\bast_\d+(?:\.asset)?\b/giu, '状态效果');
  return out;
}

const CRIT_MODE_LABEL = Object.freeze({
  0: 'none',
  1: 'seed',
  2: 'expected',
});

const DIAGNOSTIC_DEFAULT_TITLES = Object.freeze({
  'cooldown-not-ready': '冷却尚未恢复',
  'insufficient-sp': '星决能量不足',
  'switch-cooldown': '切人冷却中',
  'not-foreground': '未在前台',
  'permission-window': '未进入动作许可窗口',
  'duplicate-timestamp': '同刻输入冲突',
  'same-tick-uncertain': '同帧先后待核验',
  'pet-unavailable': '奇波特技不可用',
  'invalid-draft': '动作参数无效',
  'rejected-action': '动作当前无法施放',
});

function formatDiagSeconds(ms) {
  const num = Number(ms);
  if (!Number.isFinite(num)) return '';
  return `${(num / 1000).toFixed(2)}s`;
}

function formatDiagNumber(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '';
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(1)));
}

/**
 * Indexes cn-edit-overlay diagnostics by rootActionId, prioritizing 'rejected'
 * over 'uncertain' when multiple entries reference the same action.
 */
export function buildCnActionDiagnosticsMap(editOverlay) {
  const map = new Map();
  const list = Array.isArray(editOverlay?.diagnostics) ? editOverlay.diagnostics : [];
  for (const diag of list) {
    const id = diag?.rootActionId;
    if (id == null || id === '') continue;
    const key = String(id);
    const prev = map.get(key);
    if (!prev || (prev.severity !== 'rejected' && diag.severity === 'rejected')) {
      map.set(key, diag);
    }
  }
  return map;
}

/**
 * Formats a structured partial-settlement action diagnostic into clean Chinese
 * UI strings without leaking internal codes or asset IDs.
 */
export function formatCnActionDiagnosticText(diagnostic, context = {}) {
  if (!diagnostic || typeof diagnostic !== 'object') {
    return { title: '', detail: '', summary: '', severityLabel: '', metrics: [] };
  }
  const severity = diagnostic.severity === 'uncertain' ? 'uncertain' : 'rejected';
  const severityLabel = severity === 'uncertain' ? '待证' : '未生效';
  const rawTitle = typeof diagnostic.title === 'string' ? sanitizeCnDiagnosticCopy(diagnostic.title.trim(), context) : '';
  const title = rawTitle || DIAGNOSTIC_DEFAULT_TITLES[diagnostic.code] || '动作存在冲突';
  const rawDetail = typeof diagnostic.detail === 'string' ? sanitizeCnDiagnosticCopy(diagnostic.detail.trim(), context) : '';
  const metrics = [];

  if (diagnostic.remainingMs != null && Number.isFinite(Number(diagnostic.remainingMs)) && Number(diagnostic.remainingMs) > 0) {
    metrics.push(`剩余 ${formatDiagSeconds(diagnostic.remainingMs)}`);
  }
  if (
    diagnostic.available != null &&
    diagnostic.required != null &&
    Number.isFinite(Number(diagnostic.available)) &&
    Number.isFinite(Number(diagnostic.required))
  ) {
    metrics.push(`当前 ${formatDiagNumber(diagnostic.available)} / 需 ${formatDiagNumber(diagnostic.required)}`);
  }
  if (diagnostic.nextPermissionMs != null && Number.isFinite(Number(diagnostic.nextPermissionMs))) {
    metrics.push(`下个许可 ${formatDiagSeconds(diagnostic.nextPermissionMs)}`);
  }

  let detail = rawDetail;
  const hasRemainingInDetail = /(?:剩余|还有)\s*\d+(?:\.\d+)?\s*(?:s|秒|ms)/i.test(detail);
  const hasResourceRatioInDetail =
    /(?:当前|可用|已有)[^\d\n]{0,10}\d+(?:\.\d+)?[\s\S]{0,18}(?:需要|需|消耗|门槛)[^\d\n]{0,8}\d+(?:\.\d+)?/i.test(detail) ||
    /(?:SP|能量)[^\d\n]{0,10}\d+(?:\.\d+)?[\s\S]{0,18}(?:需要|需|\/)[^\d\n]{0,8}\d+(?:\.\d+)?/i.test(detail);
  const hasNextPermInDetail = /(?:下[一个]?|最近)?(?:已观测)?许可[^\d\n]{0,10}\d+(?:\.\d+)?/i.test(detail);

  if (!detail && metrics.length) {
    detail = metrics.join(' · ');
  } else if (detail && metrics.length) {
    const missingMetrics = metrics.filter(item => {
      if (item.startsWith('剩余 ') && hasRemainingInDetail) return false;
      if (item.startsWith('当前 ') && hasResourceRatioInDetail) return false;
      if (item.startsWith('下个许可 ') && hasNextPermInDetail) return false;
      const numMatch = item.match(/\d+(?:\.\d+)?/);
      return !numMatch || !detail.includes(numMatch[0]);
    });
    if (missingMetrics.length) {
      detail = `${detail}（${missingMetrics.join(' · ')}）`;
    }
  }

  const summary = detail && detail !== title ? `${title} · ${detail}` : title;
  return { title, detail, summary, severityLabel, metrics };
}

/**
 * Resolves the authoritative view state for the workbench full report strip,
 * right analysis panel, timeline overlays, and resource curves.
 *
 * Strictly prevents displaying a stale/mismatched report (especially across
 * critMode/critSeed changes, blocked inputs, or failed quiet/loud refreshes)
 * as if it belonged to the current input key, while allowing an active
 * `cn-edit-overlay` partial settlement to drive non-empty timeline visuals
 * without ever impersonating a formal strict report.
 */
export function resolveCnFullReportViewState({
  inputKey = '',
  report = null,
  reportKey = '',
  editOverlay = null,
  editOverlayKey = '',
  editOverlayError = '',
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
      partial: false,
      editOverlay: null,
      diagnostics: [],
      partialError: '',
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
      partial: false,
      editOverlay: null,
      diagnostics: [],
      partialError: '',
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
      partial: false,
      editOverlay: null,
      diagnostics: [],
      partialError: '',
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
      partial: false,
      editOverlay: null,
      diagnostics: [],
      partialError: '',
      stale: true,
      blocked: true,
      errorMessage: '',
      loading: false,
    };
  }

  const isKeyCurrent = Boolean(
    isCnVisualTimelineReport(report) &&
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
      formalReady: isCnFormalPlanningReport(report),
      isEditFast: report?.kind === 'cn-edit-fast-report',
      partial: false,
      editOverlay: null,
      diagnostics: [],
      partialError: '',
      stale: false,
      blocked: false,
      errorMessage: '',
      loading: false,
    };
  }

  const isOverlayCurrent = Boolean(
    editOverlay?.kind === 'cn-edit-overlay' &&
    editOverlayKey &&
    editOverlayKey === inputKey,
  );
  if (isOverlayCurrent) {
    const diagnostics = Array.isArray(editOverlay.diagnostics) ? editOverlay.diagnostics : [];
    return {
      status: 'partial',
      displayReport: null,
      partial: true,
      editOverlay,
      diagnostics,
      partialError: String(editOverlayError || diagnostics[0]?.title || ''),
      stale: false,
      blocked: false,
      errorMessage: '',
      loading: Boolean(calculationRunning || fullReportRefreshing || timelineStatus === 'running'),
    };
  }

  if (calculationRunning || fullReportRefreshing || timelineStatus === 'running') {
    return {
      status: 'loading',
      displayReport: null,
      partial: false,
      editOverlay: null,
      diagnostics: [],
      partialError: '',
      stale: true,
      blocked: false,
      errorMessage: '',
      loading: true,
    };
  }

  return {
    status: 'stale',
    displayReport: null,
    partial: false,
    editOverlay: null,
    diagnostics: [],
    partialError: '',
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
  partialOverlay = null,
  partialDiagnosticCount = 0,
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
  if (partialOverlay?.kind === 'cn-edit-overlay') {
    const count = Number.isSafeInteger(partialDiagnosticCount) && partialDiagnosticCount > 0
      ? partialDiagnosticCount
      : (Array.isArray(partialOverlay.diagnostics) ? partialOverlay.diagnostics.length : 0);
    return {
      status: 'error',
      message: count > 0
        ? `当前轴存在 ${count} 项待修正动作（部分结算），完整战报未更新，当前显示为上次严格结果`
        : '当前轴处于部分结算状态，完整战报未更新，当前显示为上次严格结果',
    };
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
