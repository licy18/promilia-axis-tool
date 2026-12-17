<template>
  <section
    class="cn-result-strip"
    :class="{ 'is-loading': loading, blocked, 'is-empty': empty, embedded }"
    data-testid="cn-result-strip"
  >
    <div v-if="loading" class="cn-strip-skeleton" role="status" data-testid="cn-result-strip-loading">
      <span class="cn-skeleton-bar" />
      <span>正在执行原生无头模拟…</span>
    </div>

    <template v-else>
      <div class="cn-strip-metrics" :class="{ 'is-preserved-stale': usingPreservedReport, 'is-partial': isPartialState }">
        <div
          class="cn-metric-item is-dps"
          :class="{ 'is-pre-kill': useKillDps }"
          :data-dps-mode="useKillDps ? 'pre-kill' : 'window'"
          :data-cn-tooltip="dpsTitle || undefined"
        >
          <small data-testid="cn-strip-dps-label">{{ dpsLabel }}</small>
          <strong data-testid="cn-strip-dps">{{ dpsText }}</strong>
        </div>
        <div class="cn-metric-item">
          <small data-testid="cn-strip-total-label">{{ isPartialState ? '部分总伤' : '总伤害' }}</small>
          <strong data-testid="cn-strip-total-damage">{{ totalDamageText }}</strong>
          <small v-if="isPartialState" class="cn-partial-scope-note" data-testid="cn-strip-partial-note">仅含已生效动作</small>
        </div>
        <div v-if="basisMetrics" class="cn-metric-item">
          <small>有效时长</small>
          <strong data-testid="cn-strip-clock-duration">{{ compactSeconds(basisMetrics.observationMs) }}</strong>
        </div>
        <div v-if="basisMetrics?.firstLethal" class="cn-metric-item is-kill-time" :data-cn-tooltip="killTimeTitle || undefined">
          <small>击杀时间</small>
          <strong data-testid="cn-strip-first-lethal">{{ compactSeconds(basisMetrics.firstLethal[lethalTimeKey]) }}</strong>
        </div>
        <span v-if="basisMetrics?.pausedMs > 0" class="cn-strip-pause" data-testid="cn-strip-clock-paused">
          停表 {{ compactSeconds(basisMetrics.pausedMs) }}
        </span>
        <div v-if="deltaPercentText" class="cn-metric-item is-delta" data-testid="cn-strip-crit-delta">
          <small>较非暴击</small>
          <strong>{{ deltaPercentText }}</strong>
        </div>
        <span
          v-if="errorMessage"
          class="cn-strip-badge is-error"
          :data-cn-tooltip="errorMessage || undefined"
          data-testid="cn-strip-error-badge"
        >
          计算失败
        </span>
        <button
          v-else-if="isPartialState"
          type="button"
          class="cn-strip-badge is-partial"
          :data-cn-tooltip="partialBadgeTooltip || undefined"
          data-testid="cn-strip-partial-badge"
          @click="emit('focus-diagnostic')"
        >
          部分结算 · {{ partialDiagnosticCount }} 项待修正
        </button>
        <span
          v-else-if="blocked"
          class="cn-strip-badge is-warn"
          :data-cn-tooltip="statusReason || undefined"
          data-testid="cn-strip-blocked-badge"
        >
          输入待修正
        </span>
        <span
          v-else-if="stale"
          class="cn-strip-badge is-stale"
          :data-cn-tooltip="statusReason || '轴已改动，点击「立即计算」或按 Ctrl+Enter 更新结果'"
          data-testid="cn-strip-stale-badge"
        >
          {{ usingPreservedReport ? '上次计算 · 轴已改动 · 点击计算更新' : '待重算' }}
        </span>
        <span
          v-else-if="recoveredLocked"
          class="cn-strip-badge is-info"
          data-testid="cn-strip-recovered-badge"
        >
          实战轴 · 实录暴击态
        </span>
      </div>

      <div class="cn-strip-controls">
        <div class="cn-clock-basis-toggle" role="group" aria-label="DPS 时间口径" data-testid="cn-clock-basis-toggle">
          <button type="button" :aria-pressed="activeClockBasis === 'elapsed'"
            @click="emit('update:clockBasis', 'elapsed')">真实时间</button>
          <button type="button" :aria-pressed="activeClockBasis === 'campaign'" :disabled="!canUseCampaign"
            :data-cn-tooltip="campaignTitle || undefined" @click="emit('update:clockBasis', 'campaign')">扣停表</button>
        </div>
        <CnCritModeControl
          compact
          :model-value="critMode"
          :seed="critSeed"
          :locked="recoveredLocked"
          locked-reason="沿用实录暴击态"
          @update:model-value="emit('update:critMode', $event)"
          @update:seed="emit('update:critSeed', $event)"
        />

        <label
          v-if="!recoveredLocked"
          class="cn-auto-calc-toggle"
          data-cn-tooltip="开启后在编辑停手 0.45 秒时自动后台重算；关闭时全程 0 等待手动计算，排轴拖动更流畅"
          data-testid="cn-strip-auto-calc"
        >
          <input
            type="checkbox"
            :checked="autoCalc"
            data-testid="cn-strip-auto-calc-input"
            @change="emit('update:autoCalc', $event.target.checked)"
          />
          <span>自动重算</span>
        </label>

        <button
          type="button"
          class="cn-strip-btn cn-favorite-btn"
          data-cn-tooltip="收藏当前方案到预设库"
          aria-label="收藏当前方案"
          data-testid="cn-strip-favorite"
          @click="emit('favorite')"
        >
          <span aria-hidden="true">★</span>
          <span>收藏</span>
        </button>

        <button
          type="button"
          class="cn-strip-btn is-primary"
          :disabled="disabled || formalLocked"
          :data-cn-tooltip="formalLocked ? '拖动实时预览中，松手后再查看或计算战报' : hasReport ? '打开完整战报' : '立即计算（Ctrl+Enter / ⌘+Enter）'"
          data-testid="cn-strip-calculate"
          @click="emit('calculate')"
        >
          {{ hasReport ? '打开战报' : '立即计算' }}
        </button>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import CnCritModeControl from './CnCritModeControl.vue';
import { formatDps, formatInt, formatPercent, formatStat } from './cnDisplayFormat';
import { formatCnActionDiagnosticText, isCnVisualTimelineReport } from './cnWorkbenchStateHelpers';

const props = defineProps({
  report: { type: Object, default: null },
  preservedReport: { type: Object, default: null },
  recoveredReport: { type: Object, default: null },
  editOverlay: { type: Object, default: null },
  partial: { type: Boolean, default: false },
  partialDiagnostics: { type: Array, default: () => [] },
  clockBasis: { type: String, default: 'elapsed' },
  windowMs: { type: Number, default: null },
  autoCalc: { type: Boolean, default: false },
  critMode: { type: Number, default: 2 },
  critSeed: { type: [Number, String], default: 12345 },
  recoveredLocked: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  blocked: { type: Boolean, default: false },
  stale: { type: Boolean, default: false },
  errorMessage: { type: String, default: '' },
  empty: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  formalLocked: { type: Boolean, default: false },
  statusReason: { type: String, default: '' },
  embedded: { type: Boolean, default: false },
});

const emit = defineEmits(['update:critMode', 'update:critSeed', 'update:autoCalc', 'update:clockBasis', 'calculate', 'favorite', 'focus-diagnostic']);

const hasReport = computed(() =>
  Boolean(props.recoveredReport || (!props.stale && !props.blocked && !props.errorMessage && !props.partial &&
    isCnVisualTimelineReport(props.report)))
);

const isPartialState = computed(() =>
  Boolean(
    !hasReport.value &&
    !props.blocked &&
    !props.errorMessage &&
    (props.partial || props.editOverlay?.kind === 'cn-edit-overlay')
  )
);

const partialDiagnosticList = computed(() => {
  if (Array.isArray(props.partialDiagnostics) && props.partialDiagnostics.length) return props.partialDiagnostics;
  return Array.isArray(props.editOverlay?.diagnostics) ? props.editOverlay.diagnostics : [];
});

const partialDiagnosticCount = computed(() => {
  if (partialDiagnosticList.value.length > 0) return partialDiagnosticList.value.length;
  const rej = Array.isArray(props.editOverlay?.rejectedIds) ? props.editOverlay.rejectedIds.length : 0;
  const unc = Array.isArray(props.editOverlay?.uncertainIds) ? props.editOverlay.uncertainIds.length : 0;
  return Math.max(1, rej + unc);
});

const partialBadgeTooltip = computed(() => {
  if (!isPartialState.value) return '';
  const first = partialDiagnosticList.value[0];
  const firstText = first ? formatCnActionDiagnosticText(first).summary : (props.statusReason || '存在未生效动作');
  return `${firstText} · 点击定位待修正动作（仅含已生效动作，非正式严格战报）`;
});

const usingPreservedReport = computed(() =>
  Boolean(
    !hasReport.value &&
    !isPartialState.value &&
    props.stale &&
    !props.blocked &&
    !props.errorMessage &&
    isCnVisualTimelineReport(props.preservedReport)
  )
);

const displayReport = computed(() =>
  props.recoveredReport ?? (hasReport.value ? props.report : usingPreservedReport.value ? props.preservedReport : null)
);

const campaignMetrics = computed(() => displayReport.value?.metricsByBasis?.campaign);
const canUseCampaign = computed(() => {
  const trace = displayReport.value?.clockTrace;
  if (!trace || trace.source === 'unavailable' || !campaignMetrics.value) return false;
  const { scoringStartElapsedMs: start, coverageEndElapsedMs: end } = trace;
  const hasObservation = Number.isFinite(start) && Number.isFinite(end) && end > start;
  return Boolean(trace.intervals?.some(row => row.clock === 'campaign' && Number.isFinite(row.endElapsedMs) &&
    row.endElapsedMs > row.startElapsedMs && (hasObservation
      ? row.endElapsedMs > start && row.startElapsedMs < end
      : campaignMetrics.value.pausedMs > 0)));
});
const activeClockBasis = computed(() => props.clockBasis === 'campaign' && canUseCampaign.value ? 'campaign' : 'elapsed');
const basisMetrics = computed(() => displayReport.value?.metricsByBasis?.[activeClockBasis.value]);
const lethalTimeKey = computed(() => activeClockBasis.value === 'campaign' ? 'campaignMs' : 'elapsedMs');
const campaignTitle = computed(() => props.recoveredReport
  ? '副本表显时间（实录同步停表）。冷却与 Buff 仍走原生时钟。'
  : '副本／深渊表显时间（按原表 Cull 估算扣停表）。冷却与 Buff 仍走原生时钟。');

const basisWindow = computed(() => {
  const windows = basisMetrics.value?.windows;
  const defaultMs = displayReport.value?.fixedBossMetrics?.fixedWindowDps?.defaultWindowMs;
  return windows?.find(row => row.durationMs === props.windowMs)
    ?? windows?.find(row => row.durationMs === defaultMs)
    ?? windows?.at(-1);
});
const compactSeconds = ms => Number.isFinite(ms) ? `${formatStat(ms / 1000, 3)}s` : '—';
const lethalTimeMs = computed(() => {
  const ms = basisMetrics.value?.firstLethal?.[lethalTimeKey.value];
  return Number.isFinite(ms) ? ms : null;
});
const useKillDps = computed(() => {
  const metrics = basisMetrics.value;
  if (!metrics?.firstLethal || !Number.isFinite(metrics.killDps) || !Number.isFinite(lethalTimeMs.value)) {
    return false;
  }
  if (basisWindow.value && lethalTimeMs.value > basisWindow.value.durationMs) {
    return false;
  }
  return true;
});
const dpsLabel = computed(() => {
  if (isPartialState.value) return '部分 DPS';
  if (useKillDps.value) return '击杀前 DPS';
  return basisWindow.value ? `${compactSeconds(basisWindow.value.durationMs)} 窗 DPS` : 'DPS';
});

const partialTotalDamage = computed(() => {
  if (!isPartialState.value) return null;
  const ov = props.editOverlay;
  const candidates = [
    ov?.appliedTotals?.enemyHpDamage,
    ov?.damageCurve?.total,
    ov?.totals?.enemyHpDamage,
  ];
  for (const val of candidates) {
    if (Number.isFinite(Number(val))) return Number(val);
  }
  return null;
});

const totalDamage = computed(() => {
  if (isPartialState.value) return partialTotalDamage.value;
  return displayReport.value?.damageCurve?.total ??
    basisMetrics.value?.observedHpDamage ?? displayReport.value?.totals?.enemyHpDamage ?? null;
});

const totalDamageText = computed(() =>
  Number.isFinite(totalDamage.value) ? formatInt(totalDamage.value) : '—'
);

const dpsText = computed(() => {
  if (isPartialState.value) {
    const partialDps = props.editOverlay?.damageCurve?.dps ??
      (Number.isFinite(partialTotalDamage.value) && Number(props.editOverlay?.observationEndMs) > 0
        ? partialTotalDamage.value / (Number(props.editOverlay.observationEndMs) / 1000)
        : null);
    return Number.isFinite(partialDps) ? formatDps(partialDps) : '—';
  }
  if (useKillDps.value) return formatDps(basisMetrics.value.killDps);
  if (basisWindow.value?.status === 'incomplete') {
    return activeClockBasis.value === 'campaign' ? '表显窗不足' : '经过窗不足';
  }
  if (basisWindow.value) return formatDps(basisWindow.value.status === 'complete' ? basisWindow.value.dps : null);
  if (basisMetrics.value) return formatDps(basisMetrics.value.observedDps);
  return formatDps(displayReport.value?.damageCurve?.dps);
});

const dpsTitle = computed(() => {
  if (!useKillDps.value) return '';
  const parts = [`按击杀前时间计算（击杀时间 ${compactSeconds(lethalTimeMs.value)}`];
  if (Number.isFinite(basisMetrics.value?.killHpDamage)) {
    parts[0] += ` · 实扣 ${formatInt(basisMetrics.value.killHpDamage)}`;
  }
  parts[0] += '）';
  if (basisWindow.value) {
    const winLabel = `${compactSeconds(basisWindow.value.durationMs)} 窗参考 DPS`;
    if (basisWindow.value.status === 'complete' && Number.isFinite(basisWindow.value.dps)) {
      parts.push(`${winLabel} ${formatDps(basisWindow.value.dps)}`);
    } else if (basisWindow.value.status === 'incomplete') {
      parts.push(`${winLabel}（${activeClockBasis.value === 'campaign' ? '表显窗不足' : '经过窗不足'}）`);
    }
  }
  return parts.join(' · ');
});

const killTimeTitle = computed(() => {
  const lethal = basisMetrics.value?.firstLethal;
  if (!lethal) return '';
  const parts = [];
  if (Number.isFinite(lethal.elapsedMs)) parts.push(`真实经过 ${compactSeconds(lethal.elapsedMs)}`);
  if (Number.isFinite(lethal.campaignMs)) parts.push(`扣停表 ${compactSeconds(lethal.campaignMs)}`);
  if (Number.isFinite(basisMetrics.value?.killHpDamage)) parts.push(`击杀前实扣 ${formatInt(basisMetrics.value.killHpDamage)}`);
  return parts.join(' · ');
});

const deltaPercentText = computed(() => {
  if (!displayReport.value || props.critMode === 0 || props.recoveredLocked) return '';
  const refTotal = displayReport.value?.nonCriticalReference?.total;
  if (!Number.isFinite(totalDamage.value) || !Number.isFinite(refTotal) || refTotal <= 0) return '';
  const pct = ((totalDamage.value - refTotal) / refTotal) * 100;
  return `${pct >= 0 ? '+' : ''}${formatPercent(pct, 1)}`;
});
</script>

<style scoped>
.cn-result-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  min-height: 48px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
}

.cn-result-strip.embedded {
  flex: 1 1 auto;
  justify-content: flex-end;
  min-height: 32px;
  padding: 0;
  gap: 8px 12px;
  border-bottom: 0;
  background: transparent;
}

.cn-strip-skeleton {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  font-size: 12px;
  color: var(--muted);
}

.cn-skeleton-bar {
  width: 140px;
  height: 10px;
  border-radius: 2px;
  background: linear-gradient(90deg, var(--panel), var(--wash), var(--panel));
}

.cn-strip-metrics {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.cn-strip-metrics.is-preserved-stale .cn-metric-item strong {
  opacity: 0.72;
}

.cn-auto-calc-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 28px;
  padding: 0 8px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 12px;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
}

.cn-auto-calc-toggle input {
  margin: 0;
  accent-color: var(--accent);
  cursor: pointer;
}

.cn-auto-calc-toggle:hover {
  border-color: var(--focus);
  color: var(--ink);
}

.cn-metric-item {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
}

.cn-metric-item small {
  font-size: 11px;
  color: var(--muted);
}

.cn-metric-item strong {
  font-family: var(--f-mono);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}

.cn-metric-item.is-dps strong {
  font-family: var(--f-display);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.01em;
}

.cn-metric-item.is-delta {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--warn-soft);
  border: 1px solid color-mix(in srgb, var(--warn) 34%, transparent);
}

.cn-metric-item.is-delta small {
  color: var(--warn);
}

.cn-metric-item.is-delta strong {
  font-size: 12px;
  color: var(--warn);
}

.cn-strip-badge {
  padding: 2px 7px;
  border-radius: var(--r-btn);
  font-size: 11px;
  font-weight: 600;
}

.cn-strip-badge.is-warn {
  background: var(--warn-soft);
  color: var(--warn);
  border: 1px solid var(--warn);
}

.cn-strip-badge.is-info {
  background: var(--focus-soft);
  color: var(--focus);
  border: 1px solid var(--focus);
}

.cn-strip-badge.is-error {
  background: var(--mark-soft);
  color: var(--mark);
  border: 1px solid var(--mark);
}

.cn-strip-badge.is-stale {
  background: var(--panel);
  color: var(--muted);
  border: 1px solid var(--line-strong);
}

.cn-strip-badge.is-partial {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 2px 9px;
  background: color-mix(in srgb, #b42318 12%, var(--surface));
  color: #912018;
  border: 1px solid #b42318;
  font-family: var(--f-sans);
  cursor: pointer;
}

.cn-strip-badge.is-partial:hover {
  background: color-mix(in srgb, #b42318 20%, var(--surface));
}

.cn-strip-badge.is-partial:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

:global([data-theme='dark'] .cn-result-strip .cn-strip-badge.is-partial) {
  background: color-mix(in srgb, #f87171 18%, var(--surface));
  color: #fecaca;
  border-color: #f87171;
}

:global([data-theme='dark'] .cn-result-strip .cn-strip-badge.is-partial:hover) {
  background: color-mix(in srgb, #f87171 28%, var(--surface));
}

.cn-partial-scope-note {
  font-size: 10px;
  color: #912018;
  font-weight: 600;
}

:global([data-theme='dark'] .cn-result-strip .cn-partial-scope-note) {
  color: #fca5a5;
}

.cn-strip-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.cn-clock-basis-toggle {
  display: inline-flex;
  gap: 1px;
  padding: 2px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  white-space: nowrap;
}

.cn-clock-basis-toggle button {
  min-height: 21px;
  padding: 1px 6px;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--body);
  font: 600 11px var(--f-sans);
  cursor: pointer;
}

.cn-clock-basis-toggle button[aria-pressed='true'] {
  background: var(--sel);
  color: var(--on-sel);
}

.cn-clock-basis-toggle button:disabled {
  color: var(--muted);
  cursor: default;
  opacity: 0.65;
}

.cn-clock-basis-toggle button:focus-visible {
  outline: var(--focus-ring);
  outline-offset: -1px;
}

.cn-strip-pause {
  color: var(--warn);
  font: 600 11px var(--f-sans);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.cn-strip-btn {
  min-height: 28px;
  padding: 3px 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.cn-strip-btn:hover:not(:disabled) {
  border-color: var(--focus);
  color: var(--focus);
}

.cn-strip-btn.cn-favorite-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  color: var(--warn);
  border-color: color-mix(in srgb, var(--warn) 38%, var(--line-strong));
  background: var(--warn-soft);
  font-weight: 600;
}

.cn-strip-btn.cn-favorite-btn:hover:not(:disabled) {
  border-color: var(--warn);
  color: var(--warn);
  filter: brightness(0.97);
}

.cn-strip-btn.is-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--on-accent);
  font-weight: 600;
}

.cn-strip-btn.is-primary:hover:not(:disabled) {
  opacity: 0.9;
  color: var(--on-accent);
}

.cn-strip-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

@media (max-width: 767px) {
  .cn-result-strip {
    min-height: 40px;
    padding: 4px 8px;
    gap: 6px;
  }

  .cn-strip-metrics {
    gap: 8px;
  }

  .cn-metric-item strong {
    font-size: 13px;
  }

  .cn-strip-controls {
    gap: 5px;
    width: 100%;
    justify-content: space-between;
  }

  .cn-strip-btn {
    min-height: 26px;
    padding: 2px 8px;
    font-size: 11px;
  }
}
</style>
