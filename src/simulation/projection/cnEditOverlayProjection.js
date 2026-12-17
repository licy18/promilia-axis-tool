import {CN_EDIT_SETTLEMENT_POLICY} from '../../domain/cnActionRejection';
import {snapshotRuntimeDefinition} from '../../domain/immutableRuntimeData';

const titles = {
  'cooldown-not-ready': '冷却尚未恢复',
  'insufficient-sp': '技能能量不足',
  'switch-cooldown': '切人冷却尚未恢复',
  'not-foreground': '角色不在前台',
  'permission-window': '当前时点不可释放',
  'duplicate-timestamp': '输入时点冲突',
  'same-tick-uncertain': '输入顺序待确认',
  'pet-unavailable': '奇波技能不可用',
  'invalid-draft': '动作配置无效',
  'rejected-action': '动作未通过释放判定',
};

const finiteOrNull = value => Number.isFinite(value) ? value : null;

export function projectCnEditDiagnostic({rejection, error, input}) {
  const {code} = rejection;
  const available = finiteOrNull(rejection.available);
  const required = finiteOrNull(rejection.required);
  const remainingMs = finiteOrNull(rejection.remainingMs);
  const nextPermissionMs = finiteOrNull(rejection.nextPermissionMs);
  const readyAtMs = finiteOrNull(rejection.readyAtMs);
  let detail = rejection.detail ?? error;
  if (code === 'insufficient-sp' && available != null && required != null)
    detail = `当前 SP ${available.toFixed(2)}，需要 ${required}。`;
  if (['cooldown-not-ready', 'switch-cooldown'].includes(code) && remainingMs != null) {
    detail = `剩余 ${(remainingMs / 1000).toFixed(2)} 秒` +
      (readyAtMs == null ? '。' : `，预计在 ${(readyAtMs / 1000).toFixed(2)} 秒就绪。`);
  }
  return {
    rootActionId: input.id,
    actorId: rejection.actorId ?? input.actorId ?? null,
    timeMs: finiteOrNull(input.timeMs),
    severity: code === 'same-tick-uncertain' ? 'uncertain' : 'rejected',
    code, title: titles[code], detail,
    available, required, remainingMs, nextPermissionMs, readyAtMs,
    relatedActionIds: [...new Set([
      ...(rejection.relatedActionIds ?? []),
      ...(rejection.actionId === input.id ? [] : [rejection.actionId]),
    ])].filter(id => id !== input.id),
    sourceEvidence: rejection.sourceEvidence ?? null,
  };
}

// Export only timeline display facts from the strictly settled subset.
// None of the score, export, or damage provenance report travels with it.
export function projectCnEditOverlay({report, revision, contextHash, acceptedIds, diagnostics}) {
  return snapshotRuntimeDefinition({
    kind: 'cn-edit-overlay',
    policy: CN_EDIT_SETTLEMENT_POLICY,
    complete: false,
    revision: revision ?? null,
    contextHash: contextHash ?? null,
    acceptedIds,
    rejectedIds: diagnostics.filter(row => row.severity === 'rejected').map(row => row.rootActionId),
    uncertainIds: diagnostics.filter(row => row.severity === 'uncertain').map(row => row.rootActionId),
    diagnostics,
    observationEndMs: report.observationEndMs,
    clockTrace: report.clockTrace ?? null,
    timelineOverlays: report.timelineOverlays ?? null,
    resourceCurves: report.resourceCurves ?? null,
    damageCurve: report.damageCurve ?? null,
    stanceWindows: report.stanceWindows ?? [],
    specialResources: report.specialResources ?? [],
    actions: report.actions ?? [],
    mainSkillLifecycles: report.mainSkillLifecycles ?? [],
    totals: report.totals ?? null,
    appliedTotals: report.appliedTotals ?? null,
  });
}
