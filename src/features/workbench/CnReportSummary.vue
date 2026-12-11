<template>
  <section class="cn-report-summary" data-testid="cn-report-summary">
    <p
      v-if="report.targetEnemyPreset"
      class="summary-target-card"
      data-testid="cn-report-target-enemy"
      :data-enemy-id="report.targetEnemyPreset.enemyId"
      :data-pack-id="report.targetEnemyPreset.packId"
      :data-enemy-level="report.targetEnemyPreset.level"
    >
      <span class="target-chip">公测目标</span>
      <strong>{{ report.targetEnemyPreset.name }} Lv.{{ report.targetEnemyPreset.level }}</strong>
      <span>· 配置包 {{ report.targetEnemyPreset.packId }}</span>
      <span>· {{ fixedBossMetrics?.hpBars ? '总生命' : report.targetEnemyPreset.phaseCount > 1 ? '首段生命' : '生命' }}
        {{ formatLegacy(fixedBossMetrics?.hpBars ? fixedBossMetrics.initialHp : report.targetEnemyPreset.stats.maxHp) }}</span>
      <span>· 防御 {{ formatLegacy(report.targetEnemyPreset.stats.targetDefense) }}</span>
      <span>· 初始韧性 {{ formatLegacy(report.targetEnemyPreset.stats.targetToughness) }}</span>
    </p>
    <p
      v-else
      class="summary-target-card is-dummy"
      data-testid="cn-report-target-enemy"
      data-target-kind="fixed-dummy"
    >
      <span class="target-chip">常规固定木桩</span>
      <strong>静止单目标参考</strong>
      <template v-if="dummySummary.maxHp != null"> · 生命 {{ formatInt(dummySummary.maxHp) }}</template>
      <template v-if="dummySummary.maxToughness != null"> · 初始韧性 {{ formatInt(dummySummary.maxToughness) }}</template>
      <template v-if="dummySummary.maxHp == null && dummySummary.maxToughness == null"> · 按当前基线面板结算</template>
    </p>

    <div class="kpi-strip" data-testid="cn-report-kpi-strip">
      <div class="kpi-card">
        <span class="kpi-label">观察总伤</span>
        <strong class="kpi-value" data-testid="cn-summary-total-damage">{{ formatInt(totalDamage) }}</strong>
        <small v-if="nonCritDeltaPct != null" class="kpi-note is-warn">
          较非暴击 {{ nonCritDeltaPct >= 0 ? '+' : '' }}{{ formatPercent(nonCritDeltaPct) }}
        </small>
        <small v-else class="kpi-note">观察窗 {{ formatSeconds(observationMs) }}</small>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">全队平均 DPS</span>
        <strong class="kpi-value" data-testid="cn-summary-overall-dps">{{ formatDps(overallDps) }}</strong>
        <small class="kpi-note" data-testid="cn-summary-applied-hp">实扣 {{ formatInt(appliedHpDamage) }}</small>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">敌方破韧</span>
        <strong class="kpi-value">{{ breakCount }} 次</strong>
        <small class="kpi-note" data-testid="cn-summary-applied-toughness">实扣削韧 {{ formatInt(appliedToughnessDamage) }}</small>
      </div>
    </div>

    <section v-if="fixedBossMetrics" class="boss-scores" aria-label="固定 Boss 战斗统计">
      <div class="boss-score">
        <div class="boss-score-heading">
          <h3>固定窗口 DPS</h3>
          <label>窗口
            <select
              data-testid="cn-score-dps-window"
              :value="fixedDpsWindow?.durationMs"
              @change="emit('update:windowMs', Number($event.target.value))"
            >
              <option v-for="row in fixedBossMetrics.fixedWindowDps.windows" :key="row.durationMs" :value="row.durationMs">
                {{ formatLegacy(row.durationMs / 1000) }} 秒
              </option>
            </select>
          </label>
        </div>
        <strong class="boss-score-value" data-testid="cn-score-dps">{{ formatDps(fixedDpsWindow?.dps) }}</strong>
        <p v-if="fixedDpsWindow?.hpDamage != null">
          实际扣血 <b data-testid="cn-score-window-damage">{{ formatLegacy(fixedDpsWindow.hpDamage) }}</b> · 从 0 秒统计至窗口截止前
        </p>
        <p v-else>缺少目标生命结算。</p>
      </div>

      <div class="boss-score" data-testid="cn-score-kill" :data-status="killScore?.status">
        <h3>{{ fixedBossMetrics.hpBars ? '多血条击杀' : '单血条击杀' }}</h3>
        <template v-if="killScore?.status === 'killed'">
          <strong class="boss-score-value" data-testid="cn-score-kill-time">{{ formatLegacy(killScore.firstLethal.timeMs / 1000) }} 秒</strong>
          <p data-testid="cn-score-kill-totals">
            截至致死 · 扣血 {{ formatLegacy(killScore.appliedTotals.enemyHpDamage) }} · 削韧 {{ formatLegacy(killScore.appliedTotals.enemyToughnessDamage) }} · 回能 {{ formatLegacy(killScore.appliedTotals.selfEnergyChange) }}
          </p>
          <button type="button" class="boss-score-locate" data-testid="cn-score-show-lethal" @click="emit('show-lethal')">
            查看致死结算
          </button>
        </template>
        <template v-else-if="killScore?.status === 'not-killed'">
          <strong class="boss-score-value">未击杀</strong>
          <p>观察至 {{ formatLegacy(fixedBossMetrics.observationEndMs / 1000) }} 秒 · 剩余生命 {{ formatLegacy(killScore.remainingHp) }}</p>
        </template>
        <p v-else-if="killScore?.status === 'multiple-hp-bars'">此战报含 {{ killScore.phaseCount }} 条血，请重新计算整场击杀。</p>
        <p v-else>缺少可用的目标生命结算。</p>
      </div>
    </section>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { formatDps, formatInt, formatPercent, formatSeconds } from './cnDisplayFormat';

const props = defineProps({
  report: { type: Object, required: true },
  fixedBossMetrics: { type: Object, default: null },
  killScore: { type: Object, default: null },
  fixedDpsWindow: { type: Object, default: null },
  windowMs: { type: Number, default: null },
});

const emit = defineEmits(['update:windowMs', 'show-lethal']);

const legacyNumberFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });
const formatLegacy = n => (Number.isFinite(n) ? legacyNumberFormat.format(n) : '—');

const dummySummary = computed(() => {
  const firstBefore = (props.report.snapshots ?? [])[0]?.before;
  return {
    maxHp: props.fixedBossMetrics?.initialHp ?? firstBefore?.enemyHp?.maxValue ?? firstBefore?.enemyHp?.initialValue ?? null,
    maxToughness: props.report.targetWeakBreak?.maximumPoint ?? firstBefore?.enemyToughness?.maxValue ?? null,
  };
});

const totalDamage = computed(() => (
  props.report.damageAttribution?.total ??
  props.report.damageCurve?.total ??
  props.report.totals?.enemyHpDamage ??
  props.report.appliedTotals?.enemyHpDamage ??
  null
));

const appliedHpDamage = computed(() => (
  Number.isFinite(props.report.appliedTotals?.enemyHpDamage)
    ? props.report.appliedTotals.enemyHpDamage
    : null
));
const appliedToughnessDamage = computed(() => (
  Number.isFinite(props.report.appliedTotals?.enemyToughnessDamage)
    ? props.report.appliedTotals.enemyToughnessDamage
    : null
));

const observationMs = computed(() => (
  props.fixedBossMetrics?.observationEndMs ??
  props.report.damageCurve?.windowMs ??
  props.report.observationEndMs ??
  props.report.damageAttribution?.windowMs ??
  null
));

const overallDps = computed(() => {
  if (Number.isFinite(props.report.damageCurve?.dps)) return props.report.damageCurve.dps;
  const endMs = props.fixedBossMetrics?.observationEndMs ?? props.report.observationEndMs;
  const fullWindow = Number.isFinite(endMs)
    ? props.fixedBossMetrics?.fixedWindowDps?.windows?.find(w => w.durationMs === endMs)
    : null;
  return Number.isFinite(fullWindow?.dps) ? fullWindow.dps : null;
});

const nonCritDeltaPct = computed(() => {
  if (props.report.damageAttribution?.critMode === 'none') return null;
  const refTotal = props.report.nonCriticalReference?.total;
  if (!Number.isFinite(refTotal) || refTotal <= 0 || !Number.isFinite(totalDamage.value)) return null;
  return ((totalDamage.value - refTotal) / refTotal) * 100;
});

const breakCount = computed(() => {
  const winCount = props.report.resourceCurves?.toughness?.breakWindows?.length ?? 0;
  const trCount = (props.report.targetWeakBreak?.transitions ?? []).filter(t => t.to === 'breaking').length;
  return Math.max(winCount, trCount);
});
</script>

<style scoped>
.cn-report-summary {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.summary-target-card {
  margin: 0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 9px 12px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  font-size: 13px;
  color: var(--body);
}

.summary-target-card strong {
  color: var(--ink);
}

.target-chip {
  padding: 1px 7px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 11px;
  font-weight: 600;
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.kpi-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
}

.kpi-label {
  font-size: 12px;
  color: var(--muted);
}

.kpi-value {
  font-family: var(--f-display);
  font-size: 20px;
  color: var(--ink);
}

.kpi-note {
  font-size: 11px;
  color: var(--muted);
  font-family: var(--f-mono);
}

.kpi-note.is-warn {
  color: var(--warn);
}

.boss-scores {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 10px;
}

.boss-score {
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--line);
  background: var(--panel);
  border-radius: var(--r-card);
}

.boss-score-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.boss-score h3 {
  margin: 0;
  font-size: 14px;
  color: var(--ink);
}

.boss-score label {
  font-size: 12px;
  color: var(--muted);
}

.boss-score select {
  padding: 4px 6px;
  color: var(--ink);
  background: var(--surface);
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
}

.boss-score-value {
  display: block;
  margin-top: 6px;
  font-family: var(--f-display);
  font-size: 24px;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}

.boss-score p {
  margin: 5px 0 0;
  font-size: 12px;
  color: var(--body);
}

.boss-score-locate {
  margin-top: 8px;
  padding: 4px 9px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
  cursor: pointer;
}

@media (max-width: 640px) {
  .kpi-strip {
    grid-template-columns: 1fr;
  }
}
</style>
