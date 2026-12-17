<template>
  <section class="cn-donut-panel" :class="{ 'is-report': size === 'report' }" data-testid="cn-damage-donut-panel">
    <div v-if="showToolbar" class="donut-toolbar">
      <div class="donut-lens-tabs" role="tablist" aria-label="伤害口径切换">
        <button
          type="button"
          role="tab"
          class="donut-lens-btn"
          :class="{ 'is-active': effectiveLens === 'source' }"
          :aria-selected="effectiveLens === 'source'"
          data-testid="cn-lens-adps"
          @click="selectLens('source')"
        >
          {{ size === 'report' ? '按出伤来源 · aDPS' : '出伤口径 aDPS' }}
        </button>
        <button
          type="button"
          role="tab"
          class="donut-lens-btn"
          :class="{ 'is-active': effectiveLens === 'attribution' }"
          :aria-selected="effectiveLens === 'attribution'"
          :disabled="!hasAttribution"
          data-testid="cn-lens-rdps"
          @click="selectLens('attribution')"
        >
          {{ size === 'report' ? '按伤害贡献 · rDPS' : '贡献口径 rDPS' }}
        </button>
      </div>

      <span
        v-if="!hasAttribution"
        class="donut-pending-badge"
        data-testid="cn-rdps-disabled-hint"
      >贡献口径待核心接入</span>
      <span
        v-else-if="effectiveLens === 'attribution' && conservation"
        class="donut-conservation-badge"
        :class="conservation.ok ? 'is-ok' : 'is-warn'"
        data-testid="cn-conservation-badge"
      >
        {{ conservation.ok
          ? `✓ 守恒 ${formatInt(conservation.providerSum)} = ${formatInt(conservation.total)}`
          : `! 守恒差 ${formatInt(conservation.providerSum)} ≠ ${formatInt(conservation.total)}` }}
      </span>
    </div>

    <div class="donut-stage">
      <div class="donut-chart-box" :style="{ width: chartPx + 'px', height: chartPx + 'px' }">
        <div ref="chartEl" class="donut-chart-canvas" data-testid="cn-donut-chart" />
        <div class="donut-center-overlay" data-testid="cn-donut-center">
          <template v-if="activeSlice">
            <span class="donut-center-label">{{ activeSlice.name }}</span>
            <strong class="donut-center-value">{{ formatInt(activeSlice.value) }}</strong>
            <span class="donut-center-sub">{{ formatPercent(activeSlice.sharePct) }}</span>
          </template>
          <template v-else>
            <span class="donut-center-label">{{ effectiveLens === 'attribution' ? 'rDPS 总计' : 'aDPS 总计' }}</span>
            <strong class="donut-center-value">{{ formatInt(totalDamage) }}</strong>
            <span class="donut-center-sub">{{ formatDps(totalDps) }} DPS</span>
          </template>
        </div>
      </div>

      <div class="donut-meta">
        <p class="donut-lens-desc">
          {{ effectiveLens === 'attribution'
            ? '公共元素印记归属施加者，奇波被动与出伤独立成行。'
            : '按最终打出的伤害归属各角色及其携带奇波。' }}
        </p>
        <p v-if="nonCritDeltaPct != null" class="donut-noncrit-note" data-testid="cn-donut-noncrit-delta">
          较非暴击参考 {{ nonCritDeltaPct >= 0 ? '+' : '' }}{{ formatPercent(nonCritDeltaPct) }}
        </p>
      </div>
    </div>

    <div v-if="!slices.length" class="donut-empty" data-testid="cn-donut-empty">
      {{ report?.kind === 'cn-edit-fast-report'
        ? '极速校准态暂未展开来源归因，点击「展开完整战报」可按需补算角色分布。'
        : report && !hasAttribution && !attribution?.bySource?.length
          ? '当前战报未包含来源归因明细，暂不展示角色分布。'
          : '暂无伤害分布数据' }}
    </div>

    <ul v-else-if="effectiveLens === 'source'" class="donut-legend" data-testid="cn-donut-legend-adps">
      <li
        v-for="row in sourceRows"
        :key="row.key"
        class="legend-item"
        :class="{ 'is-highlighted': activeKey === row.key, 'is-expanded': Boolean(expandedKeys[row.key]) }"
        data-testid="cn-donut-adps-row"
        :data-provider-key="row.key"
        @mouseenter="hoverKey = row.key"
        @mouseleave="hoverKey = null"
      >
        <button type="button" class="legend-row-btn" @click="toggleExpand(row.key, row.key)">
          <span class="legend-swatch" :style="{ background: row.color }" />
          <span class="legend-main">
            <span class="legend-title">{{ row.name }}</span>
            <span class="legend-sub">
              本体 {{ formatInt(row.body) }}<template v-if="row.kibo"> · 奇波 {{ formatInt(row.kibo.total) }}</template>
            </span>
          </span>
          <span class="legend-figures">
            <strong>{{ formatInt(row.total) }}</strong>
            <small>{{ formatPercent(row.sharePct) }}</small>
          </span>
          <span class="legend-caret">{{ expandedKeys[row.key] ? '▾' : '▸' }}</span>
        </button>

        <div v-if="expandedKeys[row.key]" class="legend-details" data-testid="cn-donut-adps-detail">
          <div class="detail-group">
            <span class="detail-group-title">本体技能 · {{ formatInt(row.body) }}</span>
            <div v-for="sk in row.bodySkills" :key="`b:${sk.group}:${sk.skillId}`" class="detail-line">
              <span>{{ skillDisplayName(sk) }}</span>
              <span class="mono">{{ formatInt(sk.total) }}</span>
            </div>
          </div>
          <div v-if="row.kibo" class="detail-group">
            <span class="detail-group-title">携带奇波 · {{ row.kiboName }} · {{ formatInt(row.kibo.total) }}</span>
            <div v-for="sk in row.kiboSkills" :key="`k:${sk.skillId}`" class="detail-line">
              <span>{{ skillDisplayName(sk) }}</span>
              <span class="mono">{{ formatInt(sk.total) }}</span>
            </div>
          </div>
        </div>
      </li>
    </ul>

    <ul v-else class="donut-legend" data-testid="cn-donut-legend-rdps">
      <li
        v-for="row in providerRows"
        :key="row.providerKey"
        class="legend-item"
        :class="{ 'is-highlighted': activeKey === row.providerKey, 'is-expanded': Boolean(expandedKeys[row.providerKey]) }"
        data-testid="cn-donut-rdps-row"
        :data-provider-key="row.providerKey"
        :data-provider-kind="row.kind"
        @mouseenter="hoverKey = row.providerKey"
        @mouseleave="hoverKey = null"
      >
        <button type="button" class="legend-row-btn" @click="toggleExpand(row.providerKey, row.providerKey)">
          <span class="legend-swatch" :style="{ background: row.color }" />
          <span class="legend-main">
            <span class="legend-title">
              {{ row.name }}
              <span v-if="row.kind === 'kibo'" class="legend-role-tag">奇波<template v-if="row.ownerName"> · 主人 {{ row.ownerName }}</template></span>
              <span v-else-if="row.kind === 'abyss'" class="legend-role-tag is-env">深渊环境</span>
            </span>
            <span class="legend-sub">
              自身 {{ formatInt(row.self) }}<template v-if="row.outgoingTotal > 0"> · 增益贡献 {{ formatInt(row.outgoingTotal) }}</template>
            </span>
          </span>
          <span class="legend-figures">
            <strong>{{ formatInt(row.total) }}</strong>
            <small>{{ formatPercent(row.sharePct) }}</small>
          </span>
          <span class="legend-caret">{{ expandedKeys[row.providerKey] ? '▾' : '▸' }}</span>
        </button>

        <div v-if="expandedKeys[row.providerKey]" class="legend-details" data-testid="cn-donut-rdps-detail">
          <div class="detail-line">
            <span>{{ row.kind === 'kibo' ? '奇波自身出伤' : '自身裸伤 + 自拐' }}</span>
            <span class="mono">{{ formatInt(row.self) }}</span>
          </div>
          <div v-for="out in row.outgoing" :key="out.toHeroId" class="detail-group">
            <span class="detail-group-title">给 {{ resolveHeroName(out.toHeroId) }} 贡献 · {{ formatInt(out.total) }}</span>
            <div v-for="item in out.items" :key="`${out.toHeroId}:${item.effectId}:${item.origin}`" class="detail-line">
              <span class="detail-item-name">
                <span class="origin-chip" :class="`is-${item.origin}`">{{ originLabel(item.origin) }}</span>
                <span>{{ item.label }} → 给 {{ resolveHeroName(out.toHeroId) }} 贡献了 {{ formatInt(item.value) }}</span>
              </span>
              <span class="mono">{{ formatPercent(totalDamage > 0 ? (item.value / totalDamage) * 100 : 0) }}</span>
            </div>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import * as echarts from 'echarts';
import { formatDps, formatInt, formatPercent } from './cnDisplayFormat';

const props = defineProps({
  report: { type: Object, default: null },
  lens: { type: String, default: 'attribution' },
  theme: { type: String, default: 'light' },
  actors: { type: Array, default: () => [] },
  activeProviderKey: { type: String, default: null },
  size: { type: String, default: 'compact' },
  showToolbar: { type: Boolean, default: true },
});

const emit = defineEmits(['update:lens', 'hover-provider', 'select-provider']);

const chartEl = ref(null);
const hoverKey = ref(null);
const expandedKeys = reactive({});
let chart = null;
let resizeObserver = null;
let latestOption = null;

const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');

const chartPx = computed(() => (props.size === 'report' ? 160 : 116));
const attribution = computed(() => props.report?.damageAttribution ?? null);
const hasAttribution = computed(() => Boolean(attribution.value?.byProvider?.length));
const effectiveLens = computed(() => (!hasAttribution.value ? 'source' : props.lens === 'source' ? 'source' : 'attribution'));
const conservation = computed(() => attribution.value?.conservation ?? null);

const lightPalette = {
  slotA: '#166e6d',
  slotB: '#2873a9',
  slotC: '#a75a20',
  kibo1: '#5e7723',
  kibo2: '#8f6717',
  kibo3: '#6a3fb5',
  env: '#4a5f69',
  surface: '#fffcf6',
  panel: '#ece5d9',
  ink: '#2a2825',
  body: '#4a4640',
  line: '#2a282529',
};

const darkPalette = {
  slotA: '#74d6d3',
  slotB: '#66aadb',
  slotC: '#df9257',
  kibo1: '#8ab033',
  kibo2: '#d49922',
  kibo3: '#c49eff',
  env: '#a8bdc7',
  surface: '#1f1d1a',
  panel: '#2a2723',
  ink: '#f3ede3',
  body: '#d8d0c3',
  line: '#f3ede326',
};

function readThemePalette() {
  const fb = props.theme === 'dark' ? darkPalette : lightPalette;
  if (typeof window === 'undefined' || !chartEl.value) return fb;
  const styles = window.getComputedStyle(chartEl.value);
  const pick = (cssVar, fallback) => styles.getPropertyValue(cssVar).trim() || fallback;
  return {
    slotA: pick('--slot-a', fb.slotA),
    slotB: pick('--slot-b', fb.slotB),
    slotC: pick('--slot-c', fb.slotC),
    kibo1: pick('--kibo-1', fb.kibo1),
    kibo2: pick('--kibo-2', fb.kibo2),
    kibo3: pick('--kibo-3', fb.kibo3),
    env: pick('--env', fb.env),
    surface: pick('--surface', fb.surface),
    panel: pick('--panel', fb.panel),
    ink: pick('--ink', fb.ink),
    body: pick('--body', fb.body),
    line: pick('--line', fb.line),
  };
}

function normalizeHeroNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const m = /^(?:actor-|hero:)?(\d+)$/.exec(String(raw ?? '').trim());
  return m ? Number(m[1]) : null;
}

function resolveHeroName(rawId) {
  const heroId = normalizeHeroNumericId(rawId);
  for (const actor of props.actors ?? []) {
    if (normalizeHeroNumericId(actor.actorId ?? actor.characterId ?? actor.id) === heroId) {
      return actor.displayName ?? actor.name ?? String(heroId);
    }
  }
  const roster = props.report?.playerSwitchState?.roster ?? [];
  const rosterHit = roster.find(r => normalizeHeroNumericId(r.actorId ?? r.characterId) === heroId);
  if (rosterHit?.displayName) return rosterHit.displayName;
  const passiveHit = (props.report?.passiveStartup ?? []).find(
    p => normalizeHeroNumericId(p.actorId ?? p.characterId) === heroId,
  );
  if (passiveHit?.characterName) return passiveHit.characterName;
  return heroId != null ? `角色 #${heroId}` : String(rawId ?? '未知角色');
}

function resolvePetName(petId, instId) {
  const instances = props.report?.nativePets?.instances ?? [];
  const found = instances.find(p => (instId && p.instanceId === instId) || (petId != null && p.petId === petId));
  return found?.name ?? (petId != null ? `奇波 #${petId}` : '奇波');
}

const orderedHeroIds = computed(() => {
  const ids = [];
  const push = raw => {
    const id = normalizeHeroNumericId(raw);
    if (id != null && !ids.includes(id)) ids.push(id);
  };
  for (const a of props.actors ?? []) push(a.actorId ?? a.characterId ?? a.id);
  for (const r of props.report?.playerSwitchState?.roster ?? []) push(r.actorId ?? r.characterId);
  for (const s of attribution.value?.bySource ?? []) push(s.heroId);
  for (const p of attribution.value?.byProvider ?? []) if (p.kind === 'hero') push(p.heroId);
  return ids;
});

const orderedPetIds = computed(() => {
  const ids = [];
  const push = id => {
    if (id != null && !ids.includes(id)) ids.push(id);
  };
  for (const inst of props.report?.nativePets?.instances ?? []) push(inst.petId);
  for (const p of attribution.value?.byProvider ?? []) if (p.kind === 'kibo') push(p.petId);
  return ids;
});

function colorForProvider(kind, heroId, petId, palette) {
  if (kind === 'abyss') return palette.env;
  if (kind === 'kibo') {
    const idx = Math.max(0, orderedPetIds.value.indexOf(petId)) % 3;
    return [palette.kibo1, palette.kibo2, palette.kibo3][idx];
  }
  const idx = Math.max(0, orderedHeroIds.value.indexOf(normalizeHeroNumericId(heroId))) % 3;
  return [palette.slotA, palette.slotB, palette.slotC][idx];
}

const totalDamage = computed(() => (
  attribution.value?.total ??
  props.report?.damageCurve?.total ??
  props.report?.totals?.enemyHpDamage ??
  props.report?.appliedTotals?.enemyHpDamage ??
  null
));

const windowMs = computed(() => {
  const dpsInfo = props.report?.fixedBossMetrics?.fixedWindowDps;
  const def = dpsInfo?.windows?.find(w => w.durationMs === dpsInfo.defaultWindowMs);
  return attribution.value?.windowMs ?? props.report?.damageCurve?.windowMs ?? def?.durationMs ?? props.report?.observationEndMs ?? 0;
});

const totalDps = computed(() => {
  const dpsInfo = props.report?.fixedBossMetrics?.fixedWindowDps;
  const def = dpsInfo?.windows?.find(w => w.durationMs === dpsInfo.defaultWindowMs);
  if (Number.isFinite(def?.dps) && totalDamage.value === def?.hpDamage) return def.dps;
  return props.report?.damageCurve?.dps ?? def?.dps ?? null;
});

const nonCritDeltaPct = computed(() => {
  if (attribution.value?.critMode === 'none') return null;
  const refTotal = props.report?.nonCriticalReference?.total;
  if (!Number.isFinite(refTotal) || refTotal <= 0) return null;
  if (!Number.isFinite(totalDamage.value)) return null;
  return ((totalDamage.value - refTotal) / refTotal) * 100;
});

function skillDisplayName(sk) {
  if (sk.group === 'kibo') return sk.skillId ? `奇波技 #${sk.skillId}` : '奇波输出';
  const presentations = props.report?.planningAdapter?.actionPresentations ?? {};
  const inputNames = props.report?.planningAdapter?.inputSkillNames ?? {};
  const std = presentations[sk.skillId]?.standardName ?? inputNames[sk.skillId];
  if (std) return std;
  return ({ normal: '普攻', heavy: '重击', skill: '星鸣技', burst: '星决技', entry: '入场星携' })[sk.group] ?? `技能 #${sk.skillId ?? '未知'}`;
}

function originLabel(origin) {
  return ({
    mark: '元素印记',
    'kibo-passive': '奇波被动',
    soulessence: '灵子',
    'equipment-set': '套装',
    'equipment-grade': '装备品阶',
    skill: '技能',
    debuff: '减益',
    'abyss-entry': '深渊环境',
  })[origin] ?? '增益';
}

const sourceRows = computed(() => {
  const palette = readThemePalette();
  const total = totalDamage.value;
  if (!attribution.value?.bySource?.length) return [];
  return attribution.value.bySource.map(src => {
    const heroId = normalizeHeroNumericId(src.heroId);
    const key = `hero:${heroId ?? src.heroId}`;
    const bodySkills = (src.bySkill ?? []).filter(s => s.group !== 'kibo');
    const kiboSkills = (src.bySkill ?? []).filter(s => s.group === 'kibo');
    return {
      key,
      heroId,
      name: resolveHeroName(src.heroId),
      body: src.body ?? 0,
      kibo: src.kibo ?? null,
      kiboName: src.kibo ? resolvePetName(src.kibo.petId, src.kibo.nativePetInstanceId) : '',
      total: src.total ?? 0,
      sharePct: Number.isFinite(total) && total > 0 ? ((src.total ?? 0) / total) * 100 : null,
      color: colorForProvider('hero', heroId, null, palette),
      bodySkills,
      kiboSkills,
    };
  });
});

const providerRows = computed(() => {
  const palette = readThemePalette();
  const total = totalDamage.value;
  return (attribution.value?.byProvider ?? [])
    .filter(p => !p.providerKey.startsWith('mark:'))
    .map(p => {
      const outgoing = p.outgoing ?? [];
      const outgoingTotal = Number.isFinite(p.total) && Number.isFinite(p.self)
        ? Math.max(0, p.total - p.self)
        : 0;
      const name = p.kind === 'kibo'
        ? resolvePetName(p.petId, null)
        : p.kind === 'abyss'
          ? `深渊环境 #${p.providerKey.slice('abyss:'.length)}`
          : resolveHeroName(p.heroId ?? p.providerKey);
      return {
        ...p,
        name,
        ownerName: p.kind === 'kibo' && p.ownerActorId ? resolveHeroName(p.ownerActorId) : '',
        outgoing,
        outgoingTotal,
        sharePct: Number.isFinite(total) && total > 0 ? (p.total / total) * 100 : null,
        color: colorForProvider(p.kind, p.heroId, p.petId, palette),
      };
    });
});

const slices = computed(() => {
  if (effectiveLens.value === 'source') {
    return sourceRows.value.map(r => ({
      key: r.key,
      name: r.name,
      value: r.total,
      sharePct: r.sharePct,
      color: r.color,
    }));
  }
  return providerRows.value.map(r => ({
    key: r.providerKey,
    name: r.name,
    value: r.total,
    sharePct: r.sharePct,
    color: r.color,
  }));
});

const activeKey = computed(() => hoverKey.value ?? props.activeProviderKey ?? null);
const activeSlice = computed(() => slices.value.find(s => s.key === activeKey.value) ?? null);

function selectLens(targetLens) {
  if (targetLens === 'attribution' && !hasAttribution.value) return;
  emit('update:lens', targetLens);
}

function toggleExpand(expandKey, providerKey) {
  expandedKeys[expandKey] = !expandedKeys[expandKey];
  emit('select-provider', providerKey);
}

function buildOption() {
  const palette = readThemePalette();
  return {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      backgroundColor: palette.panel,
      borderColor: palette.line,
      textStyle: { color: palette.ink, fontSize: 12 },
      formatter: params => `${params.name}: ${formatInt(params.value)} (${formatPercent(params.percent)})`,
    },
    series: [
      {
        name: effectiveLens.value === 'attribution' ? 'rDPS' : 'aDPS',
        type: 'pie',
        radius: ['58%', '82%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderColor: palette.surface,
          borderWidth: 2,
        },
        label: { show: false },
        emphasis: {
          scale: true,
          scaleSize: 4,
        },
        data: slices.value.map(slice => ({
          name: slice.name,
          value: slice.value,
          providerKey: slice.key,
          itemStyle: {
            color: slice.color,
            opacity: activeKey.value && activeKey.value !== slice.key ? 0.45 : 1,
          },
        })),
      },
    ],
  };
}

function syncChart() {
  latestOption = buildOption();
  if (!chart || isJsdom) return;
  chart.setOption(latestOption, true);
  if (activeKey.value) {
    const idx = slices.value.findIndex(s => s.key === activeKey.value);
    if (idx >= 0) {
      chart.dispatchAction({ type: 'downplay', seriesIndex: 0 });
      chart.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: idx });
    }
  } else {
    chart.dispatchAction({ type: 'downplay', seriesIndex: 0 });
  }
}

watch(hoverKey, val => emit('hover-provider', val));

watch([slices, () => props.theme, activeKey, effectiveLens], async () => {
  await nextTick();
  syncChart();
});

onMounted(() => {
  if (!isJsdom && chartEl.value) {
    chart = echarts.init(chartEl.value);
    chart.on('mouseover', params => {
      if (params?.data?.providerKey) hoverKey.value = params.data.providerKey;
    });
    chart.on('mouseout', () => {
      hoverKey.value = null;
    });
    chart.on('click', params => {
      if (params?.data?.providerKey) toggleExpand(params.data.providerKey, params.data.providerKey);
    });
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        chart?.resize();
      });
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
.cn-donut-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.donut-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}

.donut-lens-tabs {
  display: inline-flex;
  padding: 2px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  gap: 2px;
}

.donut-lens-btn {
  min-height: 26px;
  padding: 2px 9px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--body);
  font-family: var(--f-sans);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.donut-lens-btn.is-active {
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 600;
}

.donut-lens-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.donut-lens-btn:focus-visible,
.legend-row-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.donut-conservation-badge,
.donut-pending-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: var(--r-btn);
  font-family: var(--f-mono);
  font-size: 11px;
  white-space: nowrap;
}

.donut-conservation-badge.is-ok {
  background: var(--ok-soft);
  color: var(--ok);
  border: 1px solid var(--ok);
}

.donut-conservation-badge.is-warn,
.donut-pending-badge {
  background: var(--warn-soft);
  color: var(--warn);
  border: 1px solid var(--warn);
}

.donut-stage {
  display: flex;
  align-items: center;
  gap: 12px;
}

.donut-chart-box {
  position: relative;
  flex-shrink: 0;
}

.donut-chart-canvas {
  width: 100%;
  height: 100%;
}

.donut-center-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  text-align: center;
  padding: 16px;
}

.donut-center-label {
  font-size: 10px;
  color: var(--muted);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.donut-center-value {
  font-family: var(--f-display);
  font-size: 14px;
  color: var(--ink);
  line-height: 1.2;
}

.cn-donut-panel.is-report .donut-center-value {
  font-size: 17px;
}

.donut-center-sub {
  font-family: var(--f-mono);
  font-size: 10px;
  color: var(--muted);
}

.donut-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.donut-lens-desc {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.45;
}

.donut-noncrit-note {
  margin: 0;
  display: inline-flex;
  align-self: flex-start;
  padding: 2px 6px;
  border-radius: var(--r-btn);
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 11px;
  font-family: var(--f-mono);
}

.donut-empty {
  padding: 12px;
  border: 1px dashed var(--line);
  border-radius: var(--r-btn);
  color: var(--muted);
  font-size: 12px;
  text-align: center;
}

.donut-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
  border-top: 1px solid var(--line);
}

.legend-item {
  border: 0;
  border-bottom: 1px solid var(--line);
  border-radius: 0;
  background: transparent;
  transition: background-color 0.12s ease;
}

.legend-item:hover {
  background: var(--wash);
}

.legend-item.is-expanded {
  background: color-mix(in srgb, var(--panel) 55%, var(--surface));
}

.legend-item.is-highlighted {
  background: var(--wash);
  box-shadow: inset 2px 0 0 var(--mark);
}

.legend-row-btn {
  width: 100%;
  min-height: 38px;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 4px 6px;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.cn-donut-panel.is-report .legend-row-btn {
  min-height: 42px;
  padding: 6px 8px;
}

.legend-swatch {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  flex-shrink: 0;
}

.legend-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.legend-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 12px;
  line-height: 1.25;
  font-weight: 600;
  color: var(--ink);
}

.legend-role-tag {
  padding: 0 4px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 10px;
  line-height: 1.3;
  font-weight: 500;
}

.legend-role-tag.is-env {
  border-color: var(--env);
}

.legend-sub {
  font-size: 10.5px;
  line-height: 1.2;
  color: var(--muted);
}

.legend-figures {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-family: var(--f-mono);
  font-size: 11.5px;
  line-height: 1.2;
}

.legend-figures small {
  color: var(--muted);
  font-size: 10px;
}

.legend-caret {
  color: var(--muted);
  font-size: 11px;
}

.legend-details {
  padding: 6px 10px 9px 26px;
  border-top: 1px solid var(--line);
  background: var(--panel);
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
}

.detail-group {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.detail-group-title {
  font-weight: 600;
  color: var(--body);
  font-size: 11px;
}

.detail-line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--body);
}

.detail-item-name {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}

.origin-chip {
  padding: 0 5px;
  border-radius: var(--r-btn);
  border: 1px solid var(--line-field);
  background: var(--surface);
  color: var(--body);
  font-size: 10px;
  white-space: nowrap;
}

.origin-chip.is-mark {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--ink);
}

.mono {
  font-family: var(--f-mono);
  color: var(--ink);
  white-space: nowrap;
}
</style>
