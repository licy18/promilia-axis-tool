<template>
  <section class="cn-report-summary" data-testid="cn-report-summary">
    <p
      v-if="!recovered && report.targetEnemyPreset"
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
      v-else-if="!recovered"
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

    <div v-if="!recovered" class="kpi-strip" data-testid="cn-report-kpi-strip">
      <div class="kpi-card">
        <span class="kpi-label">观察总伤</span>
        <strong class="kpi-value" data-testid="cn-summary-total-damage">{{ formatInt(totalDamage) }}</strong>
        <small v-if="nonCritDeltaPct != null" class="kpi-note is-warn">
          较非暴击 {{ nonCritDeltaPct >= 0 ? '+' : '' }}{{ formatPercent(nonCritDeltaPct) }}
        </small>
        <small v-else class="kpi-note">观察窗 {{ formatSeconds(observationMs) }}</small>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">{{ hasClockMetrics ? '全队平均 DPS · 真实经过' : '全队平均 DPS' }}</span>
        <strong class="kpi-value" data-testid="cn-summary-overall-dps">{{ formatDps(overallDps) }}</strong>
        <small class="kpi-note" data-testid="cn-summary-applied-hp">实扣 {{ formatInt(appliedHpDamage) }}</small>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">敌方破韧</span>
        <strong class="kpi-value">{{ breakCount }} 次</strong>
        <small class="kpi-note" data-testid="cn-summary-applied-toughness">实扣削韧 {{ formatInt(appliedToughnessDamage) }}</small>
      </div>
    </div>

    <CnDamageCompositionChart
      v-if="!recovered"
      :report="report"
      :report-revision="reportRevision"
      :theme="theme"
      variant="report"
    />

    <section v-if="hasClockMetrics" class="clock-comparison" data-testid="cn-report-clock-bases" aria-label="时间口径对照">
      <header class="clock-comparison-heading">
        <h3>时间口径对照</h3>
        <span class="clock-source" data-testid="cn-report-clock-source">{{ clockSourceLabel }}</span>
        <span v-if="Number.isFinite(report.metricsByBasis.campaign?.pausedMs)" data-testid="cn-report-clock-paused">
          停表合计 {{ formatSeconds(report.metricsByBasis.campaign.pausedMs) }}
        </span>
      </header>
      <div class="clock-table-scroll">
        <table class="clock-table">
          <thead><tr><th scope="col">指标</th><th scope="col">真实经过</th><th scope="col">副本表显（扣停表）</th></tr></thead>
          <tbody>
            <tr><th scope="row">有效观察时长</th>
              <td data-testid="cn-report-elapsed-duration">{{ formatSeconds(report.metricsByBasis.elapsed?.observationMs) }}</td>
              <td data-testid="cn-report-campaign-duration">{{ formatSeconds(report.metricsByBasis.campaign?.observationMs) }}</td>
            </tr>
            <tr v-if="recovered"><th scope="row">观察 DPS</th>
              <td data-testid="cn-report-elapsed-dps">{{ formatDps(report.metricsByBasis.elapsed?.observedDps) }}</td>
              <td data-testid="cn-report-campaign-dps">{{ formatDps(report.metricsByBasis.campaign?.observedDps) }}</td>
            </tr>
            <tr><th scope="row">击杀时间</th>
              <td data-testid="cn-report-elapsed-lethal">{{ formatSeconds(report.metricsByBasis.elapsed?.firstLethal?.elapsedMs) }}</td>
              <td data-testid="cn-report-campaign-lethal">{{ formatSeconds(report.metricsByBasis.campaign?.firstLethal?.campaignMs) }}</td>
            </tr>
            <tr><th scope="row">击杀前 DPS</th>
              <td data-testid="cn-report-elapsed-kill-dps">
                {{ formatDps(report.metricsByBasis.elapsed?.killDps) }}
                <small v-if="report.metricsByBasis.elapsed?.killHpDamage != null">实扣 {{ formatInt(report.metricsByBasis.elapsed.killHpDamage) }}</small>
              </td>
              <td data-testid="cn-report-campaign-kill-dps">
                {{ formatDps(report.metricsByBasis.campaign?.killDps) }}
                <small v-if="report.metricsByBasis.campaign?.killHpDamage != null">实扣 {{ formatInt(report.metricsByBasis.campaign.killHpDamage) }}</small>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="report.clockTrace?.settlement" class="clock-note" data-testid="cn-report-clock-settlement">
        {{ report.clockTrace.origin === 'room-sync' && report.clockTrace.settlement.unit === 's'
          ? '服务端 11461 结算参考' : '服务端结算参考' }} · {{ settlementText }}
      </p>
      <p v-else-if="recovered" class="clock-note">本轴缺少可核对的服务端结算回执。</p>
      <p v-if="report.clockTrace?.origin === 'room-sync'" class="clock-note">
        观察从首敌出场起算，正式开表时刻未记录。
      </p>
      <p v-else-if="report.clockTrace?.source === 'predicted'" class="clock-note">
        按原表 Cull 估算表显时间。冷却与 Buff 仍走原生时钟。
      </p>
      <div v-if="clockWindows.length" class="clock-table-scroll">
        <table class="clock-table" data-testid="cn-report-clock-windows">
          <caption>固定窗口 DPS · 点击秒数切换结果条窗口</caption>
          <thead><tr><th scope="col">计分窗</th><th scope="col">真实经过</th><th scope="col">副本表显（扣停表）</th></tr></thead>
          <tbody>
            <tr v-for="row in clockWindows" :key="row.elapsed.durationMs" :data-window-ms="row.elapsed.durationMs"
              :class="{ 'clock-window-selected': row.elapsed.durationMs === selectedClockWindowMs }">
              <th scope="row">
                <button type="button" class="clock-window-btn" :aria-pressed="row.elapsed.durationMs === selectedClockWindowMs"
                  @click="emit('update:windowMs', row.elapsed.durationMs)">{{ formatLegacy(row.elapsed.durationMs / 1000) }}s</button>
              </th>
              <td v-for="basis in clockBases" :key="basis" :data-clock-basis="basis">
                <template v-if="row[basis]?.status === 'complete'">
                  {{ formatDps(row[basis].dps) }}
                  <small v-if="row[basis].hpDamage != null">实扣 {{ formatInt(row[basis].hpDamage) }}</small>
                </template>
                <span v-else-if="row[basis]?.status === 'incomplete'">{{ basis === 'campaign' ? '表显窗不足' : '经过窗不足' }}</span>
                <span v-else>口径待确认</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-if="fixedBossMetrics && !recovered" class="boss-scores" aria-label="固定 Boss 战斗统计">
      <div v-if="!hasClockMetrics" class="boss-score">
        <div class="boss-score-heading">
          <h3>固定窗口 DPS</h3>
          <div class="boss-window-field">
            <span class="boss-window-label">窗口</span>
            <div
              class="boss-window-group"
              role="group"
              aria-label="固定窗口时长"
              data-testid="cn-score-dps-window"
            >
              <button
                v-for="row in fixedBossMetrics.fixedWindowDps.windows"
                :key="row.durationMs"
                type="button"
                class="boss-window-btn"
                :class="{ 'is-active': row.durationMs === fixedDpsWindow?.durationMs }"
                :aria-pressed="row.durationMs === fixedDpsWindow?.durationMs"
                :data-window-ms="row.durationMs"
                @click="emit('update:windowMs', row.durationMs)"
              >
                {{ formatLegacy(row.durationMs / 1000) }} 秒
              </button>
            </div>
          </div>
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
import CnDamageCompositionChart from './CnDamageCompositionChart.vue';
import { formatDps, formatInt, formatPercent, formatSeconds } from './cnDisplayFormat';

const props = defineProps({
  report: { type: Object, required: true },
  reportRevision: { type: [String, Number], default: '' },
  theme: { type: String, default: 'light' },
  fixedBossMetrics: { type: Object, default: null },
  killScore: { type: Object, default: null },
  fixedDpsWindow: { type: Object, default: null },
  windowMs: { type: Number, default: null },
  recovered: { type: Boolean, default: false },
});

const emit = defineEmits(['update:windowMs', 'show-lethal']);

const legacyNumberFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });
const formatLegacy = n => (Number.isFinite(n) ? legacyNumberFormat.format(n) : '—');

const hasClockMetrics = computed(() => Boolean(props.report.metricsByBasis));
const clockBases = ['elapsed', 'campaign'];
const clockWindows = computed(() => {
  const metrics = props.report.metricsByBasis;
  const campaign = new Map((metrics?.campaign?.windows ?? []).map(row => [row.durationMs, row]));
  return (metrics?.elapsed?.windows ?? []).map(elapsed => ({
    elapsed, campaign: campaign.get(elapsed.durationMs),
  }));
});
const selectedClockWindowMs = computed(() => props.fixedDpsWindow?.durationMs ?? clockWindows.value.at(-1)?.elapsed.durationMs);
const clockSourceLabel = computed(() => {
  const source = props.report.clockTrace?.source;
  if (source === 'protocol') return '实录同步';
  if (source === 'predicted') return '原表估算';
  return '停表来源待确认';
});
const settlementText = computed(() => {
  const settlement = props.report.clockTrace?.settlement;
  return settlement?.unit === 's' ? `${formatLegacy(settlement.value)} 秒` : formatSeconds(settlement?.value);
});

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

.boss-window-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.boss-window-label {
  font-size: 12px;
  color: var(--muted);
}

.boss-window-group {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}

.boss-window-btn {
  min-height: 26px;
  padding: 2px 8px;
  color: var(--body);
  background: var(--surface);
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.boss-window-btn:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}

.boss-window-btn.is-active {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark);
  font-weight: 600;
}

.boss-window-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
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

.clock-comparison {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
  color: var(--body);
}

.clock-comparison-heading {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px 10px;
  font-size: 12px;
}

.clock-comparison-heading h3 {
  margin: 0;
  color: var(--ink);
  font-size: 14px;
}

.clock-source {
  padding: 1px 6px;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  background: var(--surface);
  color: var(--body);
}

.clock-note {
  margin: 0;
  font-size: 12px;
}

.clock-table-scroll {
  min-width: 0;
  overflow-x: auto;
}

.clock-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.clock-table caption {
  padding: 4px 0;
  color: var(--body);
  text-align: start;
}

.clock-table th, .clock-table td {
  padding: 4px 8px;
  border-top: 1px solid var(--line);
  white-space: nowrap;
  text-align: start;
}

.clock-table th {
  color: var(--ink);
}

.clock-table td small {
  margin-inline-start: 4px;
  color: var(--muted);
}

.clock-window-btn {
  padding: 2px 6px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}

.clock-window-selected {
  background: var(--mark-soft);
}

.clock-window-btn[aria-pressed='true'] {
  border-color: var(--mark);
}

.clock-window-btn:focus-visible {
  outline: var(--focus-ring);
}

@media (max-width: 640px) {
  .kpi-strip {
    grid-template-columns: 1fr;
  }
}
</style>
