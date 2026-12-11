<template>
  <section
    class="cn-result-strip"
    :class="{ 'is-loading': loading, blocked, 'is-empty': empty }"
    data-testid="cn-result-strip"
  >
    <div v-if="loading" class="cn-strip-skeleton" role="status" data-testid="cn-result-strip-loading">
      <span class="cn-skeleton-bar" />
      <span>正在执行原生无头模拟…</span>
    </div>

    <template v-else>
      <div class="cn-strip-metrics" :class="{ 'is-preserved-stale': usingPreservedReport }">
        <div class="cn-metric-item">
          <small>总伤害</small>
          <strong data-testid="cn-strip-total-damage">{{ totalDamageText }}</strong>
        </div>
        <div class="cn-metric-item">
          <small>DPS</small>
          <strong data-testid="cn-strip-dps">{{ dpsText }}</strong>
        </div>
        <div v-if="deltaPercentText" class="cn-metric-item is-delta" data-testid="cn-strip-crit-delta">
          <small>较非暴击</small>
          <strong>{{ deltaPercentText }}</strong>
        </div>
        <span
          v-if="errorMessage"
          class="cn-strip-badge is-error"
          :title="errorMessage"
          data-testid="cn-strip-error-badge"
        >
          计算失败
        </span>
        <span
          v-else-if="blocked"
          class="cn-strip-badge is-warn"
          :title="statusReason"
          data-testid="cn-strip-blocked-badge"
        >
          输入待修正
        </span>
        <span
          v-else-if="stale"
          class="cn-strip-badge is-stale"
          :title="statusReason || '轴已改动，点击「立即计算」或按 Ctrl+Enter 更新结果'"
          data-testid="cn-strip-stale-badge"
        >
          {{ usingPreservedReport ? '轴已改动 · 点击计算更新' : '待重算' }}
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
        <CnCritModeControl
          compact
          :model-value="critMode"
          :seed="critSeed"
          :locked="recoveredLocked"
          locked-reason="沿用实录暴击态"
          @update:model-value="emit('update:critMode', $event)"
          @update:seed="emit('update:critSeed', $event)"
        />

        <button
          type="button"
          class="cn-strip-btn"
          data-testid="cn-strip-open-target"
          @click="emit('open-target')"
        >
          {{ targetName || '配置敌人' }}
        </button>

        <label
          v-if="!recoveredLocked"
          class="cn-auto-calc-toggle"
          title="开启后在编辑空闲 1.2 秒时自动后台重算；关闭时仅按需手动计算，排轴拖动更流畅"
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
          class="cn-strip-btn is-primary"
          :disabled="disabled"
          :title="hasReport ? '打开完整战报' : '立即计算（Ctrl+Enter / ⌘+Enter）'"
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
import { formatDps, formatInt, formatPercent } from './cnDisplayFormat';

const props = defineProps({
  report: { type: Object, default: null },
  preservedReport: { type: Object, default: null },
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
  statusReason: { type: String, default: '' },
  targetName: { type: String, default: '' },
});

const emit = defineEmits(['update:critMode', 'update:critSeed', 'update:autoCalc', 'open-target', 'calculate']);

const hasReport = computed(() =>
  Boolean(!props.stale && !props.blocked && !props.errorMessage && props.report?.kind === 'cn-headless-result-report')
);

const usingPreservedReport = computed(() =>
  Boolean(
    !hasReport.value &&
    props.stale &&
    !props.blocked &&
    !props.errorMessage &&
    props.preservedReport?.kind === 'cn-headless-result-report'
  )
);

const displayReport = computed(() =>
  hasReport.value ? props.report : usingPreservedReport.value ? props.preservedReport : null
);

const totalDamage = computed(() => {
  if (!displayReport.value) return null;
  if (Number.isFinite(displayReport.value?.damageCurve?.total)) return displayReport.value.damageCurve.total;
  return Number.isFinite(displayReport.value?.totals?.enemyHpDamage) ? displayReport.value.totals.enemyHpDamage : null;
});

const dpsValue = computed(() => {
  if (!displayReport.value) return null;
  if (Number.isFinite(displayReport.value?.damageCurve?.dps)) return displayReport.value.damageCurve.dps;
  const windowMs = displayReport.value?.observationEndMs ?? 0;
  return Number.isFinite(totalDamage.value) && windowMs > 0 ? totalDamage.value / (windowMs / 1000) : null;
});

const totalDamageText = computed(() =>
  Number.isFinite(totalDamage.value) ? formatInt(totalDamage.value) : '—'
);

const dpsText = computed(() =>
  Number.isFinite(dpsValue.value) ? formatDps(dpsValue.value) : '—'
);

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
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}

.cn-metric-item.is-delta strong {
  font-size: 13px;
  color: var(--ok);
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

.cn-strip-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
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

  .cn-strip-btn[data-testid='cn-strip-open-target'] {
    display: none;
  }

  .cn-strip-btn {
    min-height: 26px;
    padding: 2px 8px;
    font-size: 11px;
  }
}
</style>
