<template>
  <section class="cn-damage-curve" data-testid="cn-damage-curve">
    <header class="curve-header">
      <div>
        <h4>累计伤害曲线</h4>
        <span class="curve-sub">
          <template v-if="mainPoints.length">
            实线核心累计口径{{ showNonCritRef ? ' · 虚线非暴击参考' : '' }}
          </template>
          <template v-else>
            未携带核心累计曲线投影
          </template>
        </span>
      </div>
      <span v-if="showNonCritRef && report.nonCriticalReference" class="curve-ref-badge" data-testid="cn-damage-curve-noncrit-total">
        非暴击总伤 {{ formatInt(report.nonCriticalReference.total) }}
      </span>
    </header>

    <div v-if="!mainPoints.length" class="curve-empty" data-testid="cn-damage-curve-missing">
      当前战报未提供核心累计曲线投影（<code>damageCurve</code>），不从原始扣血序列重算。
    </div>
    <div v-else ref="chartEl" class="curve-canvas" data-testid="cn-damage-curve-chart" />
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts';
import { formatInt, formatSeconds } from './cnDisplayFormat';

const props = defineProps({
  report: { type: Object, required: true },
  theme: { type: String, default: 'light' },
  critMode: { type: Number, default: 2 },
  playheadMs: { type: Number, default: null },
});

const emit = defineEmits(['seek-ms']);

const chartEl = ref(null);
let chart = null;
let resizeObserver = null;
let latestOption = null;
const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');

const lightTokens = {
  focus: '#237d85',
  focusSoft: '#e3f1f2',
  muted: '#6b655c',
  ink: '#2a2825',
  panel: '#ece5d9',
  line: '#2a282529',
  mark: '#c23b3d',
};

const darkTokens = {
  focus: '#6cc7cf',
  focusSoft: '#1a2d2f',
  muted: '#a39b8e',
  ink: '#f3ede3',
  panel: '#2a2723',
  line: '#f3ede326',
  mark: '#ff7b73',
};

function readTokens() {
  const fb = props.theme === 'dark' ? darkTokens : lightTokens;
  if (typeof window === 'undefined' || !chartEl.value) return fb;
  const s = window.getComputedStyle(chartEl.value);
  const pick = (v, f) => s.getPropertyValue(v).trim() || f;
  return {
    focus: pick('--focus', fb.focus),
    focusSoft: pick('--focus-soft', fb.focusSoft),
    muted: pick('--muted', fb.muted),
    ink: pick('--ink', fb.ink),
    panel: pick('--panel', fb.panel),
    line: pick('--line', fb.line),
    mark: pick('--mark', fb.mark),
  };
}

const mainPoints = computed(() => {
  const curve = props.report?.damageCurve?.curve;
  if (!Array.isArray(curve) || !curve.length) return [];
  return curve
    .filter(pt => Number.isFinite(pt?.timeMs) && Number.isFinite(pt?.cumulativeDamage))
    .map(pt => [pt.timeMs, pt.cumulativeDamage]);
});

const showNonCritRef = computed(() => (
  Number(props.critMode) !== 0 &&
  props.report.damageAttribution?.critMode !== 'none' &&
  Array.isArray(props.report.nonCriticalReference?.curve) &&
  props.report.nonCriticalReference.curve.length > 0
));

const nonCritPoints = computed(() => {
  if (!showNonCritRef.value) return [];
  return props.report.nonCriticalReference.curve
    .filter(pt => Number.isFinite(pt?.timeMs) && Number.isFinite(pt?.cumulativeDamage))
    .map(pt => [pt.timeMs, pt.cumulativeDamage]);
});

const durationMs = computed(() => {
  const maxMain = mainPoints.value.at(-1)?.[0] ?? 0;
  const maxRef = nonCritPoints.value.at(-1)?.[0] ?? 0;
  return Math.max(
    props.report.damageCurve?.windowMs ?? 0,
    props.report.observationEndMs ?? 0,
    maxMain,
    maxRef,
    1000,
  );
});

function buildOption() {
  const t = readTokens();
  const series = [
    {
      name: '当前口径',
      type: 'line',
      step: 'end',
      showSymbol: false,
      data: mainPoints.value,
      lineStyle: { color: t.focus, width: 2 },
      itemStyle: { color: t.focus },
      areaStyle: { color: t.focusSoft, opacity: 0.45 },
      ...(Number.isFinite(props.playheadMs)
        ? {
            markLine: {
              symbol: 'none',
              silent: true,
              lineStyle: { color: t.mark, type: 'dashed', width: 1.5 },
              label: { show: false },
              data: [{ xAxis: props.playheadMs }],
            },
          }
        : {}),
    },
  ];
  if (nonCritPoints.value.length) {
    series.push({
      name: '非暴击参考',
      type: 'line',
      step: 'end',
      showSymbol: false,
      data: nonCritPoints.value,
      lineStyle: { color: t.muted, width: 1.5, type: 'dashed' },
      itemStyle: { color: t.muted },
    });
  }
  return {
    backgroundColor: 'transparent',
    grid: { left: 54, right: 16, top: 18, bottom: 26 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: t.panel,
      borderColor: t.line,
      textStyle: { color: t.ink, fontSize: 12 },
      formatter: items => {
        if (!Array.isArray(items) || !items.length) return '';
        const head = formatSeconds(items[0].value?.[0]);
        return [head, ...items.map(it => `${it.seriesName}: ${formatInt(it.value?.[1])}`)].join('<br/>');
      },
    },
    xAxis: {
      type: 'value',
      min: 0,
      max: durationMs.value,
      axisLabel: { color: t.muted, fontSize: 11, formatter: val => `${(val / 1000).toFixed(0)}s` },
      splitLine: { lineStyle: { color: t.line } },
    },
    yAxis: {
      type: 'value',
      min: 0,
      axisLabel: { color: t.muted, fontSize: 11, formatter: val => formatInt(val) },
      splitLine: { lineStyle: { color: t.line } },
    },
    series,
  };
}

function initOrSyncChart() {
  latestOption = mainPoints.value.length ? buildOption() : null;
  if (isJsdom) return;
  if (!mainPoints.value.length || !chartEl.value) {
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (chart) {
      chart.dispose();
      chart = null;
    }
    return;
  }
  if (!chart) {
    chart = echarts.init(chartEl.value);
    chart.getZr().on('click', params => {
      if (!chart) return;
      const pointInPixel = [params.offsetX, params.offsetY];
      if (!chart.containPixel('grid', pointInPixel)) return;
      const [ms] = chart.convertFromPixel({ seriesIndex: 0 }, pointInPixel) ?? [];
      if (Number.isFinite(ms)) emit('seek-ms', Math.max(0, Math.round(ms / 20) * 20));
    });
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => chart?.resize());
      resizeObserver.observe(chartEl.value);
    }
  }
  chart.setOption(latestOption, true);
}

watch([mainPoints, nonCritPoints, () => props.theme, () => props.playheadMs], () => {
  initOrSyncChart();
}, { flush: 'post' });

onMounted(() => {
  initOrSyncChart();
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (chart) {
    chart.dispose();
    chart = null;
  }
});

defineExpose({
  getChartOption: () => latestOption,
  getChart: () => chart,
});
</script>

<style scoped>
.cn-damage-curve {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--surface);
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.curve-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.curve-header h4 {
  margin: 0;
  font-family: var(--f-display);
  font-size: 14px;
  color: var(--ink);
}

.curve-sub {
  font-size: 11px;
  color: var(--muted);
}

.curve-ref-badge {
  padding: 2px 7px;
  border: 1px dashed var(--line-field);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-family: var(--f-mono);
  font-size: 11px;
}

.curve-canvas {
  width: 100%;
  height: 190px;
}

.curve-empty {
  padding: 14px;
  text-align: center;
  color: var(--muted);
  font-size: 12px;
  border: 1px dashed var(--line);
  border-radius: var(--r-btn);
}

.curve-empty code {
  font-family: var(--f-mono);
}
</style>
