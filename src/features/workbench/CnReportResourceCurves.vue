<template>
  <section class="cn-report-resource-curves" :data-theme="theme" data-testid="cn-report-resource-curves">
    <header class="curves-header">
      <div>
        <h4>敌方韧性与己方能量曲线</h4>
        <span class="curves-sub">{{ petSpSeries.length ? '上：敌方韧性 · 下：角色与奇波能量百分比' : '上：敌方韧性（合击阈值 / 破韧区间） · 下：全队 SP（0–100）' }}</span>
      </div>
      <div class="curves-legend">
        <span class="legend-chip"><i class="dot is-tough" /> 韧性</span>
        <span
          v-for="(s, idx) in spSeriesList"
          :key="s.actorId"
          class="legend-chip"
          data-testid="cn-resource-legend-actor"
          :data-actor-id="s.actorId"
        >
          <i class="dot" :style="{ background: slotColors[idx % 3] }" />
          {{ resolveActorName(s.actorId) }}
        </span>
        <span v-for="pet in petSpSeries" :key="pet.petInstanceId" class="legend-chip"
          data-testid="cn-resource-legend-pet" :data-pet-instance-id="pet.petInstanceId">
          <i class="dot is-pet" :style="{ color: `var(--kibo-${pet.slotIndex % 3 + 1})` }" />
          {{ pet.petName }} · 奇波
        </span>
      </div>
    </header>

    <div v-if="!hasData" class="curves-empty" data-testid="cn-resource-curves-empty">
      暂无韧性或能量状态曲线记录。
    </div>
    <div v-else ref="chartEl" class="curves-canvas" data-testid="cn-resource-curves-chart" />
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { formatInt, formatSeconds, formatStat } from './cnDisplayFormat';

const props = defineProps({
  resourceCurves: { type: Object, default: null },
  theme: { type: String, default: 'light' },
  playheadMs: { type: Number, default: null },
  actors: { type: Array, default: () => [] },
});

const emit = defineEmits(['seek-ms']);

const chartEl = ref(null);
let chart = null;
let resizeObserver = null;
let latestOption = null;
const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');

const lightTokens = {
  sec04: '#8f6717',
  slotA: '#166e6d',
  slotB: '#2873a9',
  slotC: '#a75a20',
  kibo: ['#5e7723', '#8f6717', '#6a3fb5'],
  mark: '#c23b3d',
  focus: '#237d85',
  muted: '#6b655c',
  ink: '#2a2825',
  panel: '#ece5d9',
  line: '#2a282529',
  breakFill: 'rgba(194, 59, 61, 0.12)',
};

const darkTokens = {
  sec04: '#d49922',
  slotA: '#74d6d3',
  slotB: '#66aadb',
  slotC: '#df9257',
  kibo: ['#8ab033', '#d49922', '#c49eff'],
  mark: '#ff7b73',
  focus: '#6cc7cf',
  muted: '#a39b8e',
  ink: '#f3ede3',
  panel: '#2a2723',
  line: '#f3ede326',
  breakFill: 'rgba(255, 123, 115, 0.14)',
};

function readTokens() {
  const fb = props.theme === 'dark' ? darkTokens : lightTokens;
  if (typeof window === 'undefined' || !chartEl.value) return fb;
  const s = window.getComputedStyle(chartEl.value);
  const pick = (v, f) => s.getPropertyValue(v).trim() || f;
  return {
    sec04: pick('--sec04', fb.sec04),
    slotA: pick('--slot-a', fb.slotA),
    slotB: pick('--slot-b', fb.slotB),
    slotC: pick('--slot-c', fb.slotC),
    kibo: fb.kibo.map((fallback, idx) => pick(`--kibo-${idx + 1}`, fallback)),
    mark: pick('--mark', fb.mark),
    focus: pick('--focus', fb.focus),
    muted: pick('--muted', fb.muted),
    ink: pick('--ink', fb.ink),
    panel: pick('--panel', fb.panel),
    line: pick('--line', fb.line),
    breakFill: fb.breakFill,
  };
}

const slotColors = computed(() => {
  const t = readTokens();
  return [t.slotA, t.slotB, t.slotC];
});

function normalizeHeroNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const m = /^(?:actor-|hero:)?(\d+)$/.exec(String(raw ?? '').trim());
  return m ? Number(m[1]) : null;
}

function resolveActorName(actorId) {
  const id = normalizeHeroNumericId(actorId);
  const rawKey = String(actorId ?? '').trim();
  for (const a of props.actors ?? []) {
    const candidateRaw = a.actorId ?? a.characterId ?? a.id;
    const candidateId = normalizeHeroNumericId(candidateRaw);
    if ((id != null && candidateId === id) || (rawKey && String(candidateRaw ?? '').trim() === rawKey)) {
      return a.displayName ?? a.name ?? (id != null ? String(id) : rawKey);
    }
  }
  if (id != null) {
    for (const catalog of CN_PLANNING_CATALOGS ?? []) {
      const catalogHero = (catalog?.characters ?? []).find(
        c => normalizeHeroNumericId(c.characterId) === id,
      );
      if (catalogHero?.name) return catalogHero.name;
    }
    return `角色 #${id}`;
  }
  return String(actorId ?? '角色');
}

const toughPoints = computed(() => (props.resourceCurves?.toughness?.points ?? []).map(p => [p.timeMs, p.value]));
const spSeriesList = computed(() => props.resourceCurves?.sp?.series ?? []);
const petSpSeries = computed(() => props.resourceCurves?.petSp?.series ?? []);
const hasData = computed(() => toughPoints.value.length > 0 ||
  [...spSeriesList.value, ...petSpSeries.value].some(s => s.points?.length));

const durationMs = computed(() => Math.max(props.resourceCurves?.durationMs ?? 0, 1000));

function buildOption() {
  const t = readTokens();
  const tough = props.resourceCurves?.toughness ?? {};
  const hasCoreToughMax = Number.isFinite(tough.max) && tough.max > 0;
  const toughMax = hasCoreToughMax ? tough.max : (toughPoints.value.reduce((m, p) => Math.max(m, p[1]), 1) || 100);
  const jointThreshold = hasCoreToughMax && Number.isFinite(tough.thresholds?.jointStrike)
    ? Math.round(tough.max * tough.thresholds.jointStrike)
    : null;
  const critThreshold = hasCoreToughMax && Number.isFinite(tough.thresholds?.critical)
    ? Math.round(tough.max * tough.thresholds.critical)
    : null;

  const toughMarkLines = [];
  if (jointThreshold != null) {
    toughMarkLines.push({
      yAxis: jointThreshold,
      name: '合击线',
      lineStyle: { color: t.muted, type: 'dashed', width: 1 },
      label: { position: 'insideEndTop', formatter: `${Math.round((tough.thresholds.jointStrike ?? 0.7) * 100)}% 合击`, color: t.muted, fontSize: 10 },
    });
  }
  if (critThreshold != null) {
    toughMarkLines.push({
      yAxis: critThreshold,
      name: '临界',
      lineStyle: { color: t.mark, type: 'dashed', width: 1 },
      label: { position: 'insideEndTop', formatter: `${Math.round((tough.thresholds.critical ?? 0.25) * 100)}% 临界`, color: t.mark, fontSize: 10 },
    });
  }
  if (Number.isFinite(props.playheadMs)) {
    toughMarkLines.push({
      xAxis: props.playheadMs,
      lineStyle: { color: t.mark, type: 'dashed', width: 1.5 },
      label: { show: false },
    });
  }

  const breakAreas = (tough.breakWindows ?? []).map(w => ([
    { xAxis: w.startMs, itemStyle: { color: t.breakFill }, name: '破韧 Breaking' },
    { xAxis: w.endMs },
  ]));

  const spMax = props.resourceCurves?.sp?.max ?? 100;
  const toughAxisMax = Math.ceil(toughMax * 1.08);
  const combinedSp = petSpSeries.value.length > 0;
  const spAxisMax = combinedSp ? 112 : Math.ceil(spMax * 1.12);
  const spY = value => combinedSp ? (value / spMax) * 100 : value;
  const spCeiling = combinedSp ? 100 : spMax;
  const petById = new Map(petSpSeries.value.map(pet => [pet.petInstanceId, pet]));
  const colors = [t.slotA, t.slotB, t.slotC];

  const energyGuides = [
    {
      yAxis: spCeiling,
      lineStyle: { color: t.focus, type: 'dashed', width: 1 },
      label: { position: 'insideEndTop', distance: 3,
        formatter: combinedSp ? '100% 满能' : `${spMax} SP 满能`, color: t.focus, fontSize: 10 },
    },
    ...(Number.isFinite(props.playheadMs)
      ? [{ xAxis: props.playheadMs, lineStyle: { color: t.mark, type: 'dashed', width: 1.5 }, label: { show: false } }]
      : []),
  ];
  const series = [
    {
      name: '敌方韧性',
      type: 'line',
      xAxisIndex: 0,
      yAxisIndex: 0,
      step: 'end',
      showSymbol: false,
      data: toughPoints.value,
      lineStyle: { color: t.sec04, width: 2 },
      itemStyle: { color: t.sec04 },
      areaStyle: { color: t.sec04, opacity: 0.14 },
      ...(toughMarkLines.length ? { markLine: { symbol: 'none', silent: true, data: toughMarkLines } } : {}),
      ...(breakAreas.length ? { markArea: { silent: true, label: { color: t.mark, fontSize: 10 }, data: breakAreas } } : {}),
    },
    ...spSeriesList.value.map((s, idx) => {
      const color = colors[idx % 3];
      const spMarkLines = idx === 0 ? energyGuides : [];
      const markPoints = (s.events ?? []).slice(0, 12).map(ev => {
        const pt = (s.points ?? []).findLast(p => p.timeMs <= ev.timeMs);
        return {
          name: ev.label,
          coord: [ev.timeMs, spY(pt?.value ?? 0)],
          value: ev.delta > 0 ? `+${Math.round(ev.delta)}` : String(Math.round(ev.delta)),
        };
      });
      return {
        name: resolveActorName(s.actorId),
        type: 'line',
        xAxisIndex: 1,
        yAxisIndex: 1,
        step: 'end',
        showSymbol: false,
        data: (s.points ?? []).map(p => combinedSp ? [p.timeMs, spY(p.value), p.value] : [p.timeMs, p.value]),
        lineStyle: { color, width: 1.8 },
        itemStyle: { color },
        ...(spMarkLines.length ? { markLine: { symbol: 'none', silent: true, data: spMarkLines } } : {}),
        ...(markPoints.length ? { markPoint: { symbolSize: 22, label: { fontSize: 9, color: t.ink }, data: markPoints } } : {}),
      };
    }),
    ...petSpSeries.value.map((pet, idx) => {
      const color = t.kibo[pet.slotIndex % 3];
      const points = (pet.points ?? []).map(({ timeMs, value }) => [timeMs, (value / pet.maxSp) * 100, value]);
      const lastPoint = points.at(-1);
      if (lastPoint && lastPoint[0] < durationMs.value) points.push([durationMs.value, lastPoint[1], lastPoint[2]]);
      return {
        id: pet.petInstanceId, name: `${pet.petName} · 奇波`, type: 'line', xAxisIndex: 1, yAxisIndex: 1,
        step: 'end', showSymbol: false, data: points,
        lineStyle: { color, type: 'dashed', width: 1.8 }, itemStyle: { color },
        ...(!spSeriesList.value.length && idx === 0
          ? { markLine: { symbol: 'none', silent: true, data: energyGuides } } : {}),
      };
    }),
  ];

  return {
    backgroundColor: 'transparent',
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    tooltip: {
      trigger: 'axis',
      backgroundColor: t.panel,
      borderColor: t.line,
      textStyle: { color: t.ink, fontSize: 12 },
      formatter: items => {
        if (!Array.isArray(items) || !items.length) return '';
        const head = formatSeconds(items[0].value?.[0]);
        return [head, ...items.map(it => {
          const name = echarts.format.encodeHTML(it.seriesName);
          const pet = petById.get(it.seriesId);
          if (pet) return `${name}: ${formatStat(it.value?.[2])}/${formatStat(pet.maxSp)} SP`;
          return `${name}: ${formatInt(it.value?.[2] ?? it.value?.[1])}`;
        })].join('<br/>');
      },
    },
    grid: [
      { left: 50, right: 20, top: 22, height: 90 },
      { left: 50, right: 20, top: 148, height: 104 },
    ],
    xAxis: [
      {
        type: 'value',
        gridIndex: 0,
        min: 0,
        max: durationMs.value,
        axisLabel: { show: false },
        splitLine: { lineStyle: { color: t.line } },
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: durationMs.value,
        axisLabel: { color: t.muted, fontSize: 11, formatter: val => `${(val / 1000).toFixed(0)}s` },
        splitLine: { lineStyle: { color: t.line } },
      },
    ],
    yAxis: [
      {
        type: 'value',
        gridIndex: 0,
        min: 0,
        max: toughAxisMax,
        splitNumber: 2,
        axisLabel: { color: t.muted, fontSize: 10, formatter: val => (val <= toughMax ? formatInt(val) : '') },
        splitLine: { lineStyle: { color: t.line } },
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: spAxisMax,
        splitNumber: 2,
        axisLabel: { color: t.muted, fontSize: 10,
          formatter: val => val > spCeiling ? '' : combinedSp ? `${val}%` : String(val) },
        splitLine: { lineStyle: { color: t.line } },
      },
    ],
    series,
  };
}

function syncChart() {
  latestOption = buildOption();
  if (!chart || isJsdom) return;
  chart.setOption(latestOption, true);
}

watch([() => props.resourceCurves, () => props.theme, () => props.playheadMs, () => props.actors], async () => {
  await nextTick();
  syncChart();
}, { deep: true });

onMounted(() => {
  if (!isJsdom && chartEl.value && hasData.value) {
    chart = echarts.init(chartEl.value);
    chart.getZr().on('click', params => {
      if (!chart) return;
      const point = [params.offsetX, params.offsetY];
      const gridIndex = chart.containPixel({ gridIndex: 0 }, point) ? 0
        : chart.containPixel({ gridIndex: 1 }, point) ? 1 : -1;
      if (gridIndex < 0) return;
      const [ms] = chart.convertFromPixel({ xAxisIndex: gridIndex }, point) ?? [];
      if (Number.isFinite(ms)) emit('seek-ms', Math.max(0, Math.round(ms / 20) * 20));
    });
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => chart?.resize());
      resizeObserver.observe(chartEl.value);
    }
  }
  syncChart();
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
.cn-report-resource-curves {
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

.curves-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.curves-header h4 {
  margin: 0;
  font-family: var(--f-display);
  font-size: 14px;
  color: var(--ink);
}

.curves-sub {
  font-size: 11px;
  color: var(--muted);
}

.curves-legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
  color: var(--body);
}

.legend-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.dot.is-pet {
  width: 10px;
  height: 0;
  border-top: 2px dashed currentColor;
}

.dot.is-tough {
  background: var(--sec04);
}

.curves-canvas {
  width: 100%;
  height: 280px;
}

.curves-empty {
  padding: 14px;
  text-align: center;
  color: var(--muted);
  font-size: 12px;
  border: 1px dashed var(--line);
  border-radius: var(--r-btn);
}
</style>
