<template>
  <section
    ref="curvesRootRef"
    class="cn-sync-curves"
    :class="{ collapsed, 'is-baseline': isBaselineCurves, 'is-busy': status === 'calculating' || status === 'updating' }"
    :data-curves-status="effectiveStatus"
    data-testid="cn-sync-resource-curves"
  >
    <header class="cn-curves-header">
      <div class="cn-curves-header-left">
        <button
          type="button"
          class="cn-curves-toggle"
          :aria-expanded="!collapsed"
          data-testid="cn-sync-curves-toggle"
          @click="emit('update:collapsed', !collapsed)"
        >
          <span class="cn-curves-caret" aria-hidden="true">{{ collapsed ? '▸' : '▾' }}</span>
          <strong>韧性 / 能量曲线</strong>
        </button>
        <span
          v-if="statusPillText"
          class="cn-curves-status-pill"
          :class="`is-${effectiveStatus}`"
          :data-cn-tooltip="statusPillTitle || undefined"
          role="status"
          data-testid="cn-sync-curves-status"
        >
          <i v-if="effectiveStatus === 'calculating' || effectiveStatus === 'updating'" class="cn-status-dot" aria-hidden="true" />
          {{ statusPillText }}
        </span>
      </div>
      <output class="cn-curves-readout" :data-cn-tooltip="playheadReadout || undefined" data-testid="cn-sync-curves-readout">
        {{ playheadReadout }}
      </output>
    </header>

    <div v-if="!collapsed" class="cn-curves-body">
      <div v-if="!hasCurveData" class="cn-curves-empty" data-testid="cn-sync-curves-empty">
        暂无引擎曲线数据；运行完整计算后显示敌方韧性与全队能量轨迹。
      </div>
      <template v-else>
        <!-- Track 1: Enemy Toughness -->
        <div class="cn-curve-row">
          <div class="cn-curve-head">
            <strong>敌方韧性</strong>
            <small v-if="toughnessMax > 0">上限 {{ formatInt(toughnessMax) }}</small>
          </div>
          <div
            ref="toughViewportRef"
            class="cn-curve-viewport"
            data-testid="cn-toughness-viewport"
            @scroll="onScroll('tough')"
          >
            <div class="cn-curve-canvas" :style="trackStyle">
              <svg viewBox="0 0 1000 60" preserveAspectRatio="none" class="cn-curve-svg">
                <!-- Break highlight windows -->
                <rect
                  v-for="(win, idx) in breakWindowRects"
                  :key="`brk-${idx}`"
                  :x="win.x"
                  y="0"
                  :width="win.width"
                  height="60"
                  class="cn-break-rect"
                />
                <!-- Threshold reference lines -->
                <line x1="0" :y1="jointStrikeY" x2="1000" :y2="jointStrikeY" class="cn-ref-line" />
                <line x1="0" :y1="criticalY" x2="1000" :y2="criticalY" class="cn-ref-line is-critical" />
                <!-- Toughness area + step polyline -->
                <polygon v-if="toughAreaPoints" :points="toughAreaPoints" class="cn-tough-area" />
                <polyline v-if="toughSplitLines.verified" :points="toughSplitLines.verified" class="cn-tough-line" />
                <polyline
                  v-if="toughSplitLines.estimated"
                  :points="toughSplitLines.estimated"
                  class="cn-tough-line is-estimated"
                  stroke-dasharray="4 3"
                  data-testid="cn-curve-estimated-segment"
                  data-curve-kind="toughness"
                />
                <line
                  v-if="hasEstimatedSplit"
                  :x1="(estimatedSplitPct * 10).toFixed(1)"
                  y1="0"
                  :x2="(estimatedSplitPct * 10).toFixed(1)"
                  y2="60"
                  class="cn-estimated-split-line"
                  data-testid="cn-curve-estimated-split"
                />
              </svg>
              <span class="cn-threshold-tag" :style="{ top: `${(jointStrikeY / 60) * 100}%` }">70% 合击线</span>
              <span class="cn-threshold-tag is-critical" :style="{ top: `${(criticalY / 60) * 100}%` }">25% 临界</span>
              <span
                v-for="(win, idx) in breakWindowRects"
                :key="`brk-lbl-${idx}`"
                class="cn-break-label"
                :class="{ 'is-centered': win.width >= 36 }"
                :style="{ left: `${(win.width >= 36 ? win.x + win.width / 2 : win.x) / 10}%` }"
                data-testid="cn-curve-break-label"
              >
                破韧 Breaking
              </span>
              <i class="cn-curve-playhead" :style="{ left: `${playheadPercent}%` }" aria-hidden="true" />
            </div>
          </div>
        </div>

        <!-- Track 2: Team SP & Hero Special Resource Curves -->
        <div class="cn-curve-row">
          <div class="cn-curve-head">
            <strong>SP / 专属</strong>
            <div class="cn-sp-focus-group" role="group" aria-label="能量与专属资源曲线聚焦">
              <button
                type="button"
                class="cn-sp-focus-btn"
                :class="{ active: focusedSeriesId === '' }"
                :aria-pressed="focusedSeriesId === ''"
                data-testid="cn-sp-focus-all"
                @click="focusedSeriesId = ''"
              >
                全
              </button>
              <button
                v-for="(series, idx) in spSeries"
                :key="series.actorId"
                type="button"
                class="cn-sp-focus-btn"
                :class="{ active: focusedSeriesId === series.actorId }"
                :aria-pressed="focusedSeriesId === series.actorId"
                :style="{ '--slot-accent': `var(${slotColorVar(idx)})` }"
                :data-testid="`cn-sp-focus-${series.actorId}`"
                @click="focusedSeriesId = focusedSeriesId === series.actorId ? '' : series.actorId"
              >
                {{ actorShortName(series.actorId) }}
              </button>
              <button v-for="series in petSpSeries" :key="series.petInstanceId" type="button"
                class="cn-sp-focus-btn is-pet" :class="{ active: focusedSeriesId === series.petInstanceId }"
                :style="{ '--slot-accent': petColor(series.slotIndex) }"
                :aria-pressed="focusedSeriesId === series.petInstanceId"
                :data-cn-tooltip="`奇波 · ${series.petName}`" :aria-label="`聚焦奇波 ${series.petName}`"
                :data-testid="`cn-sp-focus-pet-${series.petInstanceId}`"
                @click="focusedSeriesId = focusedSeriesId === series.petInstanceId ? '' : series.petInstanceId">
                奇·{{ series.petName?.slice(0, 1) }}
              </button>
              <button
                v-for="curve in normalizedSpecialCurves"
                :key="curve.focusKey"
                type="button"
                class="cn-sp-focus-btn is-special"
                :class="{ active: focusedSeriesId === curve.focusKey }"
                :aria-pressed="focusedSeriesId === curve.focusKey"
                :data-cn-tooltip="`${actorFullName(curve.actorId)} · ${curve.name}${curve.editableInitial === false ? '（只读）' : ''}`"
                :aria-label="`聚焦 ${actorFullName(curve.actorId)} ${curve.name}${curve.editableInitial === false ? '（只读）' : ''}`"
                :data-testid="`cn-sp-focus-special-${curve.actorId}-${curve.elementId}`"
                :data-readonly="curve.editableInitial === false ? 'true' : 'false'"
                @click="focusedSeriesId = focusedSeriesId === curve.focusKey ? '' : curve.focusKey"
              >
                <span class="cn-special-chip-dot" aria-hidden="true" />
                <span>{{ curve.shortLabel }}</span>
              </button>
            </div>
          </div>
          <div
            ref="spViewportRef"
            class="cn-curve-viewport"
            data-testid="cn-sp-viewport"
            @scroll="onScroll('sp')"
          >
            <div
              class="cn-curve-canvas"
              :style="trackStyle"
              @pointermove="onSpCanvasPointerMove"
              @pointerleave="clearHoveredSpecialCluster"
            >
              <svg viewBox="0 0 1000 58" preserveAspectRatio="none" class="cn-curve-svg">
                <line
                  x1="0"
                  y1="13"
                  x2="1000"
                  y2="13"
                  class="cn-ref-line is-full-sp"
                  :class="{ 'is-special-focus': Boolean(focusedSpecialCurve) }"
                />
                <line x1="0" y1="32" x2="1000" y2="32" class="cn-ref-line is-mid-sp" />
                <line x1="0" y1="51" x2="1000" y2="51" class="cn-ref-line is-zero-sp" />
                <template v-for="entry in spSplitLines" :key="entry.actorId">
                  <polyline
                    v-if="entry.verified"
                    :points="entry.verified"
                    class="cn-sp-line"
                    :class="{ dimmed: focusedSeriesId && focusedSeriesId !== entry.actorId }"
                    :style="{ stroke: `var(${slotColorVar(entry.idx)})` }"
                  />
                  <polyline
                    v-if="entry.estimated"
                    :points="entry.estimated"
                    class="cn-sp-line is-estimated"
                    :class="{ dimmed: focusedSeriesId && focusedSeriesId !== entry.actorId }"
                    :style="{ stroke: `var(${slotColorVar(entry.idx)})` }"
                    stroke-dasharray="4 3"
                    data-testid="cn-curve-estimated-segment"
                    data-curve-kind="sp"
                    :data-actor-id="entry.actorId"
                  />
                </template>
                <template v-for="entry in petSpSplitLines" :key="entry.petInstanceId">
                  <polyline
                    v-if="entry.verified"
                    :points="entry.verified"
                    class="cn-sp-line is-pet"
                    :class="{ dimmed: focusedSeriesId && focusedSeriesId !== entry.petInstanceId }"
                    :style="{ stroke: petColor(entry.series.slotIndex) }"
                    data-testid="cn-pet-sp-line"
                    :data-pet-instance-id="entry.petInstanceId"
                    :data-cn-tooltip="`${entry.series.petName} · ${petSpAt(entry.series, playheadMs)}`"
                  />
                  <polyline
                    v-if="entry.estimated"
                    :points="entry.estimated"
                    class="cn-sp-line is-pet is-estimated"
                    :class="{ dimmed: focusedSeriesId && focusedSeriesId !== entry.petInstanceId }"
                    :style="{ stroke: petColor(entry.series.slotIndex) }"
                    stroke-dasharray="4 3"
                    data-testid="cn-curve-estimated-segment"
                    data-curve-kind="pet-sp"
                    :data-pet-instance-id="entry.petInstanceId"
                  />
                </template>
                <template v-for="entry in specialSplitLines" :key="entry.focusKey">
                  <polyline
                    v-if="entry.verified"
                    :points="entry.verified"
                    class="cn-sp-line is-special"
                    :class="{
                      dimmed: focusedSeriesId && focusedSeriesId !== entry.focusKey,
                      focused: focusedSeriesId === entry.focusKey,
                      'is-special-baseline': effectiveSpecialBaseline,
                    }"
                    data-testid="cn-special-resource-line"
                    :data-actor-id="entry.curve.actorId"
                    :data-element-id="entry.curve.elementId"
                    :data-is-baseline="effectiveSpecialBaseline ? 'true' : 'false'"
                  />
                  <polyline
                    v-if="entry.estimated"
                    :points="entry.estimated"
                    class="cn-sp-line is-special is-estimated"
                    :class="{
                      dimmed: focusedSeriesId && focusedSeriesId !== entry.focusKey,
                      focused: focusedSeriesId === entry.focusKey,
                    }"
                    stroke-dasharray="4 3"
                    data-testid="cn-curve-estimated-segment"
                    data-curve-kind="special"
                    :data-actor-id="entry.curve.actorId"
                    :data-element-id="entry.curve.elementId"
                  />
                </template>
                <line
                  v-if="hasEstimatedSplit"
                  :x1="(estimatedSplitPct * 10).toFixed(1)"
                  y1="0"
                  :x2="(estimatedSplitPct * 10).toFixed(1)"
                  y2="58"
                  class="cn-estimated-split-line"
                />
              </svg>
              <span
                class="cn-threshold-tag is-full-sp"
                :class="{ 'is-special-focus': Boolean(focusedSpecialCurve) }"
                data-testid="cn-sp-full-threshold-tag"
              >
                {{
                  focusedSpecialCurve
                    ? `${focusedSpecialCurve.name} ${focusedSpecialCurve.capacity} · 满值`
                    : (petSpSeries.length ? petFullLabel : '100 SP · 满能可开星决')
                }}
              </span>
              <template v-for="series in petSpSeries" :key="`ev-${series.petInstanceId}`">
                <span v-for="(ev, index) in series.events" :key="index"
                  class="cn-sp-event-dot is-pet"
                  :class="{ dimmed: focusedSeriesId && focusedSeriesId !== series.petInstanceId, 'is-cost': ev.delta < 0 }"
                  :style="spEventStyle(ev, ev.valueAfter, series.maxSp, 0, petColor(series.slotIndex))"
                  :data-cn-tooltip="petEventTitle(series, ev) || undefined" data-testid="cn-pet-sp-event"
                />
              </template>
              <template v-for="(series, idx) in spSeries" :key="`ev-${series.actorId}`">
                <span
                  v-for="(ev, eIdx) in series.events || []"
                  :key="`${series.actorId}-${ev.timeMs}-${eIdx}`"
                  class="cn-sp-event-dot"
                  :class="{ dimmed: focusedSeriesId && focusedSeriesId !== series.actorId, 'is-cost': ev.delta < 0 }"
                  :style="spEventStyle(ev, sampleStepValue(series.points, ev.timeMs), spMax, spSeriesYOffset(idx), `var(${slotColorVar(idx)})`)"
                  :data-cn-tooltip="`${actorShortName(series.actorId)} · ${ev.label} ${ev.delta > 0 ? '+' : ''}${Math.round(ev.delta)} SP (${(ev.timeMs / 1000).toFixed(2)}s)`"
                />
              </template>
              <template v-if="!effectiveSpecialBaseline">
                <button
                  v-for="cluster in specialSampleClusters"
                  :key="cluster.key"
                  :ref="el => setSpecialMarkerRef(cluster.key, el)"
                  type="button"
                  class="cn-special-sample-marker"
                  :class="{
                    dimmed: focusedSeriesId && focusedSeriesId !== cluster.focusKey,
                    'is-reset': cluster.hasReset,
                    'is-active': activeSpecialClusterKey === cluster.key,
                  }"
                  :style="cluster.style"
                  :aria-label="cluster.title"
                  :data-actor-id="cluster.actorId"
                  :data-element-id="cluster.elementId"
                  :data-time-ms="cluster.primaryTimeMs"
                  :data-sample-count="cluster.samples.length"
                  data-testid="cn-special-resource-marker"
                  @click.stop="onSelectSpecialCluster(cluster)"
                  @pointerenter="hoveredSpecialClusterKey = cluster.key"
                  @focus="focusedSpecialClusterKey = cluster.key"
                  @blur="focusedSpecialClusterKey = ''"
                  @keydown.esc.stop="dismissSpecialTooltip"
                />
              </template>
              <span
                v-for="tag in visibleSpEventLabels"
                :key="tag.key"
                class="cn-sp-event-label"
                :class="{ 'is-cost': tag.isCost, 'is-full': tag.isFull }"
                :style="tag.style"
                data-testid="cn-sp-event-label"
              >
                {{ tag.text }}
              </span>
              <i class="cn-curve-playhead" :style="{ left: `${playheadPercent}%` }" aria-hidden="true" />
            </div>
          </div>
        </div>
      </template>
    </div>
    <Teleport to="body">
      <div
        v-if="activeSpecialCluster"
        ref="tooltipRef"
        class="cn-special-sample-tooltip"
        :data-theme="tooltipTheme"
        :style="tooltipFixedStyle"
        role="tooltip"
        data-testid="cn-special-resource-tooltip"
        @pointerenter="tooltipHovered = true"
        @pointerleave="onTooltipPointerLeave"
      >
        <div class="cn-special-tip-head">
          <strong>{{ activeSpecialCluster.resourceName }}</strong>
          <span>{{ formatSeconds(activeSpecialCluster.primaryTimeMs) }}</span>
        </div>
        <ul class="cn-special-tip-list">
          <li v-for="(row, rIdx) in activeSpecialCluster.rows" :key="rIdx">
            <span class="cn-special-tip-delta" :class="{ 'is-neg': row.delta < 0 }">{{ row.deltaText }}</span>
            <span class="cn-special-tip-range">{{ row.rangeText }}</span>
            <span v-if="row.metaText" class="cn-special-tip-meta">{{ row.metaText }}</span>
          </li>
        </ul>
        <div v-if="activeSpecialCluster.actionTotals.length" class="cn-special-tip-totals">
          <span v-for="tot in activeSpecialCluster.actionTotals" :key="tot.key">
            {{ tot.text }}
          </span>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { AZPR_PC_DEFAULT_INPUT_PROFILE } from '../../domain/azprInputCommandProfile';
import { readCnSpecialResourceCurveAt } from '../../simulation/projection/cnTimelineOverlayProjection';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { formatInt, formatSeconds, formatStat } from './cnDisplayFormat';

const SLOT_VARS = ['--slot-a', '--slot-b', '--slot-c'];
const { ultimate, 'kibo-skill': petSkill } = AZPR_PC_DEFAULT_INPUT_PROFILE.commands;
const petFullLabel = `100% 满能 · 角色 ${ultimate.keyLabel} / 奇波 ${petSkill.keyLabel}`;

const props = defineProps({
  resourceCurves: { type: Object, default: null },
  specialResourceCurves: { type: Array, default: () => [] },
  specialResourceIsBaseline: { type: Boolean, default: false },
  actions: { type: Array, default: () => [] },
  durationMs: { type: Number, default: 30000 },
  trackStyle: { type: Object, default: () => ({ width: '1200px' }) },
  playheadMs: { type: Number, default: 0 },
  actors: { type: Array, default: () => [] },
  collapsed: { type: Boolean, default: false },
  status: { type: String, default: 'ready' },
});

const emit = defineEmits(['update:collapsed', 'scroll-x', 'seek-ms']);

const curvesRootRef = ref(null);
const toughViewportRef = ref(null);
const spViewportRef = ref(null);
const tooltipRef = ref(null);
const focusedSeriesId = ref('');
const hoveredSpecialClusterKey = ref('');
const focusedSpecialClusterKey = ref('');
const tooltipHovered = ref(false);
const tooltipTheme = ref('light');
const tooltipFixedStyle = ref({ left: '8px', top: '8px' });
const specialMarkerRefs = new Map();
let tooltipThemeObserver = null;
let syncingScroll = false;

function setSpecialMarkerRef(key, el) {
  if (el) specialMarkerRefs.set(key, el);
  else specialMarkerRefs.delete(key);
}

function resolveTooltipThemeHost() {
  return (
    curvesRootRef.value?.closest?.('[data-theme]') ??
    (typeof document !== 'undefined' ? document.documentElement : null)
  );
}

function stopTooltipThemeObserver() {
  if (tooltipThemeObserver) {
    tooltipThemeObserver.disconnect();
    tooltipThemeObserver = null;
  }
}

function syncTooltipTheme() {
  const host = resolveTooltipThemeHost();
  tooltipTheme.value =
    host?.getAttribute?.('data-theme') ||
    (typeof document !== 'undefined' ? document.documentElement?.getAttribute?.('data-theme') : null) ||
    'light';
}

function startTooltipThemeObserver() {
  stopTooltipThemeObserver();
  syncTooltipTheme();
  const host = resolveTooltipThemeHost();
  if (typeof MutationObserver === 'undefined' || !host) return;
  tooltipThemeObserver = new MutationObserver(syncTooltipTheme);
  tooltipThemeObserver.observe(host, { attributes: true, attributeFilter: ['data-theme'] });
}

function updateSpecialTooltipPosition() {
  const cluster = activeSpecialCluster.value;
  if (!cluster) return;
  const markerEl = specialMarkerRefs.get(cluster.key);
  const mRect = markerEl?.getBoundingClientRect?.();
  const vpRect = spViewportRef.value?.getBoundingClientRect?.();
  const hasMarkerRect = Boolean(mRect && (mRect.width > 0 || mRect.height > 0 || mRect.left > 0 || mRect.top > 0));
  const anchorX = hasMarkerRect
    ? mRect.left + mRect.width / 2
    : (vpRect ? vpRect.left + (cluster.leftPct / 100) * vpRect.width : 120);
  const anchorTop = hasMarkerRect ? mRect.top : (vpRect ? vpRect.top + 20 : 120);
  const anchorBottom = hasMarkerRect ? mRect.bottom : anchorTop + 6;

  const tRect = tooltipRef.value?.getBoundingClientRect?.();
  const tipW = tRect?.width > 0 ? tRect.width : 220;
  const tipH = tRect?.height > 0 ? tRect.height : 112;
  const vw = typeof window !== 'undefined' ? window.innerWidth || 1440 : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
  const pad = 8;

  const left = Math.max(pad, Math.min(Math.max(pad, vw - tipW - pad), anchorX - tipW / 2));
  const aboveTop = anchorTop - tipH - 8;
  const belowTop = anchorBottom + 8;
  let top = aboveTop;
  if (aboveTop < pad && belowTop + tipH <= vh - pad) {
    top = belowTop;
  } else {
    top = Math.max(pad, Math.min(Math.max(pad, vh - tipH - pad), aboveTop));
  }
  tooltipFixedStyle.value = {
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
  };
}

const isBaselineCurves = computed(() => Boolean(props.resourceCurves?.isBaseline));
const effectiveStatus = computed(() => {
  if (
    props.status === 'live-preview' ||
    props.status === 'updating' ||
    props.status === 'calculating' ||
    props.status === 'stale' ||
    props.status === 'pending'
  ) {
    return props.status;
  }
  return isBaselineCurves.value ? 'pending' : 'ready';
});
const statusPillText = computed(() => {
  if (effectiveStatus.value === 'live-preview') return '拖动预估';
  if (effectiveStatus.value === 'updating') return '更新中…';
  if (effectiveStatus.value === 'calculating') return '计算中…';
  if (effectiveStatus.value === 'stale') return '旧结果 · 待重算';
  if (effectiveStatus.value === 'pending') return '待计算';
  return '';
});
const statusPillTitle = computed(() => {
  if (effectiveStatus.value === 'live-preview') {
    return '拖动实时预估：实线为已核前缀，虚线为预估尾段，松手后自动校准';
  }
  if (effectiveStatus.value === 'stale') {
    return '轴已改动，当前曲线展示上次结算结果；点击「立即计算」或按 Ctrl+Enter 更新';
  }
  if (effectiveStatus.value === 'updating') return '正在重算最新曲线，当前保留上次结算曲线';
  if (effectiveStatus.value === 'calculating') return '正在执行首次计算，当前显示初始基线参考';
  if (effectiveStatus.value === 'pending') return '当前显示初始基线参考；排入动作并计算后展示实时曲线';
  return '';
});

const effectiveDurationMs = computed(() =>
  Math.max(1, props.durationMs || props.resourceCurves?.durationMs || 30000)
);

const toughnessMax = computed(() => props.resourceCurves?.toughness?.max ?? 0);
const toughnessPoints = computed(() => props.resourceCurves?.toughness?.points ?? []);
const breakWindows = computed(() => props.resourceCurves?.toughness?.breakWindows ?? []);
const spMax = computed(() => props.resourceCurves?.sp?.max ?? 100);
const spSeries = computed(() => props.resourceCurves?.sp?.series ?? []);
const petSpSeries = computed(() => props.resourceCurves?.petSp?.series ?? []);
const effectiveSpecialBaseline = computed(() =>
  Boolean(props.specialResourceIsBaseline || isBaselineCurves.value || effectiveStatus.value === 'pending' || effectiveStatus.value === 'calculating' || effectiveStatus.value === 'stale' || effectiveStatus.value === 'updating' || effectiveStatus.value === 'live-preview')
);
const normalizedSpecialCurves = computed(() =>
  (props.specialResourceCurves ?? [])
    .filter(curve => curve && curve.actorId && curve.elementId != null && Number(curve.capacity) > 0)
    .map(curve => {
      const editableInitial = curve.editableInitial !== false;
      const points = Array.isArray(curve.points) && curve.points.length
        ? curve.points
        : (editableInitial ? [{ timeMs: 0, value: Number(curve.initial ?? 0) }] : []);
      return {
        ...curve,
        editableInitial,
        focusKey: `special:${curve.actorId}:${curve.elementId}`,
        shortLabel: String(curve.name || '缘').slice(0, 1),
        points,
        samples: Array.isArray(curve.samples) ? curve.samples : [],
      };
    })
    .filter(curve => curve.editableInitial || curve.points.length > 0)
);
const focusedSpecialCurve = computed(() =>
  normalizedSpecialCurves.value.find(c => c.focusKey === focusedSeriesId.value) ?? null
);

watch(
  normalizedSpecialCurves,
  curves => {
    if (
      focusedSeriesId.value.startsWith('special:') &&
      !curves.some(c => c.focusKey === focusedSeriesId.value)
    ) {
      focusedSeriesId.value = '';
    }
  },
);

const hasCurveData = computed(
  () =>
    toughnessPoints.value.length > 0 ||
    [...spSeries.value, ...petSpSeries.value, ...normalizedSpecialCurves.value].some(s => s.points?.length)
);

const jointStrikeY = computed(() => {
  const ratio = props.resourceCurves?.toughness?.thresholds?.jointStrike ?? 0.7;
  return 56 - ratio * 50;
});

const criticalY = computed(() => {
  const ratio = props.resourceCurves?.toughness?.thresholds?.critical ?? 0.25;
  return 56 - ratio * 50;
});

const playheadPercent = computed(() =>
  Math.max(0, Math.min(100, (props.playheadMs / effectiveDurationMs.value) * 100))
);

function slotColorVar(index) {
  return SLOT_VARS[index % SLOT_VARS.length];
}

function petColor(slotIndex) {
  return `var(--kibo-${slotIndex % 3 + 1})`;
}

function actorShortName(actorId) {
  const actor = (props.actors ?? []).find(a => a.id === actorId || `actor-${a.characterId}` === actorId);
  return actor?.name ? actor.name.slice(0, 1) : String(actorId).replace(/^actor-/, '').slice(0, 2);
}

function actorFullName(actorId) {
  const actor = (props.actors ?? []).find(a => a.id === actorId || `actor-${a.characterId}` === actorId);
  return actor?.displayName ?? actor?.name ?? String(actorId).replace(/^actor-/, '');
}

const actionLabelById = computed(() => {
  const map = new Map();
  for (const act of props.actions ?? []) {
    if (!act?.id) continue;
    map.set(act.id, act.display?.variantName ?? act.timelineName ?? act.name ?? act.id);
  }
  return map;
});

function sampleStepValue(points, timeMs) {
  if (!points?.length) return null;
  let value = points[0].value;
  for (const pt of points) {
    if (pt.timeMs <= timeMs) value = pt.value;
    else break;
  }
  return value;
}

function petSpAt(series, timeMs) {
  return `${formatStat(sampleStepValue(series.points, timeMs))}/${formatStat(series.maxSp)} SP`;
}

function petEventTitle(series, event) {
  return `${series.petName} · ${event.label} ${event.delta > 0 ? '+' : ''}${formatStat(event.delta)} SP · ${formatStat(event.valueBefore)} → ${formatStat(event.valueAfter)}/${formatStat(series.maxSp)} · ${formatSeconds(event.timeMs)}`;
}

const playheadReadout = computed(() => {
  const t = props.playheadMs ?? 0;
  const parts = [`游标 ${formatSeconds(t)}`];
  for (const curve of normalizedSpecialCurves.value) {
    if (curve.editableInitial === false) {
      const val = readCnSpecialResourceCurveAt(curve, t);
      parts.push(
        val == null
          ? `${curve.name} —/${curve.capacity}`
          : `${curve.name} ${Math.round(val)}/${curve.capacity}`,
      );
    } else if (effectiveSpecialBaseline.value) {
      parts.push(`${curve.name} 待计算（初 ${Math.round(curve.initial ?? 0)}/${curve.capacity}）`);
    } else {
      const val = readCnSpecialResourceCurveAt(curve, t);
      parts.push(`${curve.name} ${Math.round(val ?? curve.initial ?? 0)}/${curve.capacity}`);
    }
  }
  if (toughnessPoints.value.length) {
    const inBreak = breakWindows.value.some(w => w.startMs <= t && t < w.endMs);
    const val = sampleStepValue(toughnessPoints.value, t);
    parts.push(inBreak ? '韧性 破韧中' : `韧性 ${formatInt(val)}`);
  }
  if (spSeries.value.length) {
    const spText = spSeries.value
      .map(s => `${actorShortName(s.actorId)} ${Math.round(sampleStepValue(s.points, t) ?? 0)}`)
      .join(' / ');
    parts.push(spText);
  }
  for (const series of petSpSeries.value) parts.push(`${series.petName} ${petSpAt(series, t)}`);
  return parts.join(' · ');
});

function buildStepLine(points, maxValue, height = 60, topPad = 4, bottomPad = 4, yOffset = 0, endX = 1000) {
  if (!points?.length || !(maxValue > 0)) return '';
  const dur = effectiveDurationMs.value;
  const usableH = height - topPad - bottomPad;
  const coords = [];
  let prevY = null;
  for (const pt of points) {
    const x = Math.max(0, Math.min(endX, (pt.timeMs / dur) * 1000));
    const ratio = Math.max(0, Math.min(1, pt.value / maxValue));
    const rawY = topPad + (1 - ratio) * usableH + yOffset;
    const y = Math.max(topPad - 3, Math.min(height - bottomPad + 3, rawY));
    if (prevY != null) coords.push(`${x.toFixed(1)},${prevY.toFixed(1)}`);
    coords.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    prevY = y;
  }
  if (prevY != null) coords.push(`${endX.toFixed(1)},${prevY.toFixed(1)}`);
  return coords.join(' ');
}

function splitStepLineAtMs(points, splitMs, maxValue, height = 60, topPad = 4, bottomPad = 4, yOffset = 0) {
  if (!points?.length || !(maxValue > 0)) return { verified: '', estimated: '' };
  const dur = effectiveDurationMs.value;
  if (!Number.isFinite(splitMs) || splitMs >= dur) {
    return {
      verified: buildStepLine(points, maxValue, height, topPad, bottomPad, yOffset, 1000),
      estimated: '',
    };
  }
  const clampedSplit = Math.max(0, Math.min(dur, splitMs));
  const splitX = Math.max(0, Math.min(1000, (clampedSplit / dur) * 1000));
  const verifiedPts = clampedSplit > 0 ? points.filter(pt => pt.timeMs <= clampedSplit) : [];
  const verified = verifiedPts.length > 0
    ? buildStepLine(verifiedPts, maxValue, height, topPad, bottomPad, yOffset, splitX)
    : '';
  const startVal = sampleStepValue(points, clampedSplit) ?? points[0].value;
  const estimatedPts = [
    { timeMs: clampedSplit, value: startVal },
    ...points.filter(pt => pt.timeMs > clampedSplit),
  ];
  const estimated = buildStepLine(estimatedPts, maxValue, height, topPad, bottomPad, yOffset, 1000);
  return { verified, estimated };
}

const estimatedAfterMs = computed(() => {
  if (props.status === 'live-preview' && props.resourceCurves?.isBaseline) return 0;
  const raw = props.resourceCurves?.estimatedAfterMs ?? props.resourceCurves?.toughness?.estimatedAfterMs ?? null;
  return Number.isFinite(raw) ? raw : null;
});

const hasEstimatedSplit = computed(() =>
  estimatedAfterMs.value != null &&
  estimatedAfterMs.value >= 0 &&
  estimatedAfterMs.value < effectiveDurationMs.value
);

const estimatedSplitPct = computed(() =>
  hasEstimatedSplit.value
    ? Math.max(0, Math.min(100, (estimatedAfterMs.value / effectiveDurationMs.value) * 100))
    : 0
);

function spSeriesYOffset(idx) {
  if (focusedSeriesId.value || spSeries.value.length <= 1) return 0;
  return (idx - (spSeries.value.length - 1) / 2) * 2.0;
}

const toughLinePoints = computed(() => buildStepLine(toughnessPoints.value, toughnessMax.value, 60, 4));
const toughSplitLines = computed(() => {
  const splitMs = props.status === 'live-preview' && props.resourceCurves?.isBaseline
    ? 0
    : (props.resourceCurves?.toughness?.estimatedAfterMs ?? estimatedAfterMs.value);
  return splitStepLineAtMs(toughnessPoints.value, splitMs, toughnessMax.value, 60, 4);
});

const spSplitLines = computed(() =>
  spSeries.value.map((series, idx) => {
    const splitMs = props.status === 'live-preview' && props.resourceCurves?.isBaseline
      ? 0
      : (Number.isFinite(series.estimatedAfterMs) ? series.estimatedAfterMs : estimatedAfterMs.value);
    const { verified, estimated } = splitStepLineAtMs(
      series.points,
      splitMs,
      spMax.value,
      58,
      13,
      7,
      spSeriesYOffset(idx),
    );
    return { actorId: series.actorId, idx, verified, estimated };
  })
);

const petSpSplitLines = computed(() =>
  petSpSeries.value.map(series => {
    const splitMs = props.status === 'live-preview' && props.resourceCurves?.isBaseline
      ? 0
      : (Number.isFinite(series.estimatedAfterMs) ? series.estimatedAfterMs : estimatedAfterMs.value);
    const { verified, estimated } = splitStepLineAtMs(series.points, splitMs, series.maxSp, 58, 13, 7, 0);
    return { petInstanceId: series.petInstanceId, series, verified, estimated };
  })
);

const specialSplitLines = computed(() =>
  normalizedSpecialCurves.value.map(curve => {
    const splitMs = props.status === 'live-preview' && props.resourceCurves?.isBaseline
      ? 0
      : (Number.isFinite(curve.estimatedAfterMs) ? curve.estimatedAfterMs : estimatedAfterMs.value);
    const { verified, estimated } = splitStepLineAtMs(curve.points, splitMs, curve.capacity, 58, 13, 7, 0);
    return { focusKey: curve.focusKey, curve, verified, estimated };
  })
);

const toughAreaPoints = computed(() => {
  if (!toughLinePoints.value) return '';
  return `0,56 ${toughLinePoints.value} 1000,56`;
});

const breakWindowRects = computed(() => {
  const dur = effectiveDurationMs.value;
  return breakWindows.value.map(w => {
    const x = Math.max(0, Math.min(1000, (w.startMs / dur) * 1000));
    const endX = Math.max(x, Math.min(1000, (w.endMs / dur) * 1000));
    return { x, width: Math.max(2, endX - x) };
  });
});

function spEventStyle(ev, value, max, offset, color) {
  const left = Math.max(0, Math.min(100, (ev.timeMs / effectiveDurationMs.value) * 100));
  const ratio = Math.max(0, Math.min(1, (value ?? 0) / Math.max(1, max)));
  const topY = Math.max(9, Math.min(53, 13 + (1 - ratio) * 38 + offset));
  return { left: `${left}%`, top: `${(topY / 58) * 100}%`, '--dot-color': color };
}

const SP_EVENT_LABEL_MIN_GAP_PX = 56;
const SPECIAL_MARKER_CLUSTER_GAP_PX = 12;
const resolvedTrackWidthPx = computed(() => {
  const raw = Number.parseFloat(String(props.trackStyle?.width ?? ''));
  return Number.isFinite(raw) && raw > 0 ? raw : 1200;
});

function formatSignedDelta(delta) {
  const rounded = Math.round(Number(delta ?? 0));
  return rounded > 0 ? `+${rounded}` : String(rounded);
}

const specialSampleClusters = computed(() => {
  if (effectiveSpecialBaseline.value) return [];
  const dur = effectiveDurationMs.value;
  const widthPx = resolvedTrackWidthPx.value;
  const clusters = [];

  for (const curve of normalizedSpecialCurves.value) {
    const samples = (curve.samples ?? [])
      .filter(s => s && Number.isFinite(s.timeMs) && Number.isFinite(s.delta) && s.delta !== 0)
      .slice()
      .sort((a, b) => a.timeMs - b.timeMs);
    if (!samples.length) continue;

    const totalByActionId = new Map();
    for (const s of samples) {
      if (s.actionId) {
        totalByActionId.set(s.actionId, (totalByActionId.get(s.actionId) ?? 0) + Number(s.delta ?? 0));
      }
    }

    const curveClusters = [];
    for (const sample of samples) {
      const leftPct = Math.max(0, Math.min(100, (sample.timeMs / dur) * 100));
      const xPx = (leftPct / 100) * widthPx;
      const prev = curveClusters[curveClusters.length - 1];
      if (prev && Math.abs(xPx - prev.xPx) < SPECIAL_MARKER_CLUSTER_GAP_PX) {
        prev.samples.push(sample);
        prev.afterValue = sample.after;
        prev.hasReset = prev.hasReset || sample.delta < 0;
      } else {
        curveClusters.push({
          focusKey: curve.focusKey,
          actorId: curve.actorId,
          elementId: curve.elementId,
          resourceName: curve.name,
          capacity: curve.capacity,
          primaryTimeMs: sample.timeMs,
          leftPct,
          xPx,
          afterValue: sample.after,
          hasReset: sample.delta < 0,
          samples: [sample],
        });
      }
    }

    for (let idx = 0; idx < curveClusters.length; idx += 1) {
      const cl = curveClusters[idx];
      const ratio = Math.max(0, Math.min(1, Number(cl.afterValue ?? 0) / Math.max(1, cl.capacity)));
      const topY = Math.max(9, Math.min(53, 13 + (1 - ratio) * 38));
      const rows = cl.samples.map(s => {
        const actName = s.actionId ? actionLabelById.value.get(s.actionId) : '';
        const kindTag = s.kind === 'set' || s.delta < 0 ? '清零/消耗' : '';
        const metaParts = [
          cl.samples.length > 1 && s.timeMs !== cl.primaryTimeMs ? formatSeconds(s.timeMs) : '',
          actName,
          kindTag,
        ].filter(Boolean);
        return {
          delta: s.delta,
          deltaText: formatSignedDelta(s.delta),
          rangeText: `${Math.round(s.before ?? 0)} → ${Math.round(s.after ?? 0)}`,
          metaText: metaParts.join(' · '),
        };
      });

      const seenActionIds = [];
      for (const s of cl.samples) {
        if (s.actionId && !seenActionIds.includes(s.actionId)) seenActionIds.push(s.actionId);
      }
      const actionTotals = seenActionIds.map(aid => {
        const total = totalByActionId.get(aid) ?? 0;
        const actName = actionLabelById.value.get(aid);
        return {
          key: aid,
          text: actName
            ? `本招合计（${actName}）${formatSignedDelta(total)}`
            : `本招合计 ${formatSignedDelta(total)}`,
        };
      });

      const titleRows = rows.map(r => `${r.deltaText}（${r.rangeText}${r.metaText ? ` · ${r.metaText}` : ''}）`);
      const titleTotals = actionTotals.map(t => t.text);
      const title = [
        `${actorFullName(cl.actorId)} · ${cl.resourceName} · ${formatSeconds(cl.primaryTimeMs)}`,
        ...titleRows,
        ...titleTotals,
      ].join(' | ');

      const clampedTipLeftPct = Math.max(8, Math.min(92, cl.leftPct));
      clusters.push({
        ...cl,
        key: `${cl.focusKey}-${cl.primaryTimeMs}-${idx}`,
        rows,
        actionTotals,
        title,
        style: {
          left: `${cl.leftPct}%`,
          top: `${(topY / 58) * 100}%`,
        },
        tooltipStyle: {
          left: `${clampedTipLeftPct}%`,
        },
      });
    }
  }
  return clusters;
});

const activeSpecialClusterKey = computed(() => hoveredSpecialClusterKey.value || focusedSpecialClusterKey.value || '');
const activeSpecialCluster = computed(() =>
  activeSpecialClusterKey.value
    ? specialSampleClusters.value.find(c => c.key === activeSpecialClusterKey.value) ?? null
    : null
);

function onSpCanvasPointerMove(event) {
  if (effectiveSpecialBaseline.value || !specialSampleClusters.value.length) return;
  const rect = event.currentTarget?.getBoundingClientRect?.();
  if (!rect?.width) return;
  const pointerPx = event.clientX - rect.left;
  let best = null;
  let bestDist = 6.5;
  for (const cl of specialSampleClusters.value) {
    if (focusedSeriesId.value && focusedSeriesId.value !== cl.focusKey) continue;
    const markerPx = (cl.leftPct / 100) * rect.width;
    const dist = Math.abs(pointerPx - markerPx);
    if (dist <= bestDist) {
      bestDist = dist;
      best = cl;
    }
  }
  hoveredSpecialClusterKey.value = best ? best.key : '';
}

function clearHoveredSpecialCluster() {
  if (tooltipHovered.value) return;
  hoveredSpecialClusterKey.value = '';
}

function onTooltipPointerLeave() {
  tooltipHovered.value = false;
  hoveredSpecialClusterKey.value = '';
}

function dismissSpecialTooltip() {
  tooltipHovered.value = false;
  hoveredSpecialClusterKey.value = '';
  focusedSpecialClusterKey.value = '';
}

function onSelectSpecialCluster(cluster) {
  if (!cluster) return;
  focusedSpecialClusterKey.value = cluster.key;
}

watch(
  activeSpecialCluster,
  cluster => {
    if (!cluster) {
      tooltipHovered.value = false;
      stopTooltipThemeObserver();
      return;
    }
    startTooltipThemeObserver();
    updateSpecialTooltipPosition();
    void nextTick(() => {
      updateSpecialTooltipPosition();
    });
  },
);

onBeforeUnmount(() => {
  stopTooltipThemeObserver();
});
const visibleSpEventLabels = computed(() => {
  const dur = effectiveDurationMs.value;
  const widthPx = resolvedTrackWidthPx.value;
  const candidates = [];
  spSeries.value.forEach((series, idx) => {
    if (focusedSeriesId.value && focusedSeriesId.value !== series.actorId) return;
    const shortName = actorShortName(series.actorId);
    const colorVar = slotColorVar(idx);
    const events = series.events || [];
    for (let eIdx = 0; eIdx < events.length; eIdx += 1) {
      const ev = events[eIdx];
      const delta = Number(ev?.delta ?? 0);
      const valAfter = Number(ev?.valueAfter ?? sampleStepValue(series.points, ev.timeMs) ?? 0);
      const isCost = delta <= -50;
      const isBigGain = delta >= 12;
      const isFull = !isCost && delta > 0 && valAfter >= spMax.value;
      if (!isCost && !isBigGain && !isFull) continue;
      const leftPct = Math.max(0, Math.min(100, (ev.timeMs / dur) * 100));
      const xPx = (leftPct / 100) * widthPx;
      const ratio = Math.max(0, Math.min(1, valAfter / Math.max(1, spMax.value)));
      const topY = Math.max(9, Math.min(53, 13 + (1 - ratio) * 38 + spSeriesYOffset(idx)));
      const labelText = isCost
        ? `${shortName}·星决 ${Math.round(delta)}`
        : isFull
          ? `${shortName}·满能可${AZPR_PC_DEFAULT_INPUT_PROFILE.commands.ultimate.keyLabel}`
          : `${shortName}·+${Math.round(delta)}`;
      candidates.push({
        key: `lbl-${series.actorId}-${ev.timeMs}-${eIdx}`,
        timeMs: ev.timeMs,
        xPx,
        priority: isCost ? 3 : isFull ? 2 : 1,
        isCost,
        isFull,
        text: labelText,
        style: {
          left: `${Math.min(94, Math.max(2, leftPct))}%`,
          top: `${Math.max(4, ((topY - 7) / 58) * 100)}%`,
          '--label-color': `var(${colorVar})`,
        },
      });
    }
  });
  candidates.sort((a, b) => a.xPx - b.xPx || b.priority - a.priority);
  const kept = [];
  for (const item of candidates) {
    const prev = kept[kept.length - 1];
    if (prev && item.xPx - prev.xPx < SP_EVENT_LABEL_MIN_GAP_PX) {
      if (item.priority > prev.priority) kept[kept.length - 1] = item;
      continue;
    }
    kept.push(item);
  }
  return kept;
});

function onScroll(source) {
  if (syncingScroll) return;
  const el = source === 'tough' ? toughViewportRef.value : spViewportRef.value;
  const other = source === 'tough' ? spViewportRef.value : toughViewportRef.value;
  if (!el) return;
  syncingScroll = true;
  if (other && other.scrollLeft !== el.scrollLeft) other.scrollLeft = el.scrollLeft;
  emit('scroll-x', el.scrollLeft);
  syncingScroll = false;
  if (activeSpecialCluster.value) updateSpecialTooltipPosition();
}

function setScrollLeft(px) {
  syncingScroll = true;
  if (toughViewportRef.value && toughViewportRef.value.scrollLeft !== px) toughViewportRef.value.scrollLeft = px;
  if (spViewportRef.value && spViewportRef.value.scrollLeft !== px) spViewportRef.value.scrollLeft = px;
  syncingScroll = false;
  if (activeSpecialCluster.value) updateSpecialTooltipPosition();
}

defineExpose({ setScrollLeft });
</script>

<style scoped>
.cn-sync-curves {
  flex: 1 1 auto;
  min-height: 126px;
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
}

.cn-sync-curves.collapsed {
  flex: 0 0 auto;
  min-height: 0;
}

.cn-curves-header {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 24px;
  padding: 1px 10px;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
}

.cn-curves-header-left {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 0 0 auto;
}

.cn-curves-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0 6px;
  height: 17px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--muted);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

.cn-curves-status-pill.is-calculating,
.cn-curves-status-pill.is-updating {
  border-color: color-mix(in srgb, var(--focus) 45%, var(--line-strong));
  color: var(--focus);
}

.cn-curves-status-pill.is-stale {
  border-color: color-mix(in srgb, var(--warn) 48%, var(--line-strong));
  background: var(--warn-soft);
  color: var(--warn);
}

.cn-status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  animation: cn-curve-pulse 1.2s ease-in-out infinite;
}

@keyframes cn-curve-pulse {
  0%, 100% { opacity: 0.4; }
  50% { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .cn-status-dot { animation: none; opacity: 0.85; }
}

.cn-sync-curves.is-baseline .cn-tough-area {
  fill-opacity: 0.08;
}

.cn-sync-curves.is-baseline .cn-tough-line,
.cn-sync-curves.is-baseline .cn-sp-line {
  opacity: 0.72;
  stroke-dasharray: 5 4;
}

.cn-curves-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.cn-curves-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 4px;
  border: 0;
  background: transparent;
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 12px;
  cursor: pointer;
}

.cn-curves-caret {
  font-size: 10px;
  color: var(--muted);
}

.cn-curves-readout {
  font-family: var(--f-mono);
  font-size: 11px;
  color: var(--body);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cn-curves-empty {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  padding: 10px 12px;
  font-size: 12px;
  color: var(--muted);
}

.cn-curve-row {
  box-sizing: border-box;
  flex: 1 1 0;
  min-height: 52px;
  display: grid;
  grid-template-columns: var(--timeline-label-width, 150px) minmax(0, 1fr);
  padding-right: var(--cn-scale-right-gutter, 0px);
  border-bottom: 1px solid var(--line);
}

.cn-curve-row:last-child {
  border-bottom: 0;
}

.cn-curve-head {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  padding: 4px 8px;
  border-right: 1px solid var(--line);
  background: var(--panel);
  font-size: 11px;
  min-width: 0;
}

.cn-curve-head small {
  font-family: var(--f-mono);
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.cn-sp-focus-group {
  display: flex;
  flex-wrap: nowrap;
  gap: 3px;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 2px 0;
}

.cn-sp-focus-group::-webkit-scrollbar {
  width: 0;
  height: 0;
  display: none;
}

.cn-sp-focus-btn {
  position: relative;
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 20px;
  height: 18px;
  padding: 0 4px;
  border: 1px solid var(--line-strong);
  border-radius: 2px;
  background: var(--surface);
  color: var(--body);
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
}

.cn-sp-focus-btn::after {
  content: '';
  position: absolute;
  inset: -3px -2px;
}

.cn-sp-focus-btn.active {
  background: var(--slot-accent, var(--sel));
  border-color: var(--slot-accent, var(--sel));
  color: var(--on-sel);
  font-weight: 700;
}

.cn-sp-focus-btn.is-special {
  --slot-accent: var(--cn-special);
  border-color: var(--cn-special);
  background: var(--cn-special-soft);
  color: var(--cn-special);
}

.cn-sp-focus-btn.is-special.active {
  background: var(--cn-special);
  border-color: var(--cn-special);
  color: var(--cn-on-special);
}

.cn-special-chip-dot {
  width: 4px;
  height: 4px;
  flex: 0 0 auto;
  border: 1px solid currentColor;
  background: transparent;
}

.cn-curve-viewport {
  height: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.cn-curve-viewport::-webkit-scrollbar {
  width: 0;
  height: 0;
  display: none;
}

.cn-curve-canvas {
  position: relative;
  height: 100%;
  min-height: 52px;
}

.cn-curve-svg {
  display: block;
  width: 100%;
  height: 100%;
}

.cn-break-rect {
  fill: var(--mark);
  fill-opacity: 0.11;
}

.cn-ref-line {
  stroke: var(--line-strong);
  stroke-width: 1;
  stroke-dasharray: 4 3;
  vector-effect: non-scaling-stroke;
}

.cn-ref-line.is-critical {
  stroke: var(--mark);
  stroke-opacity: 0.55;
}

.cn-ref-line.is-full-sp {
  stroke: var(--focus);
  stroke-width: 1.25;
  stroke-opacity: 0.85;
  stroke-dasharray: 5 3;
}

.cn-ref-line.is-full-sp.is-special-focus {
  stroke: var(--cn-special);
}

.cn-ref-line.is-mid-sp {
  stroke: var(--line);
  stroke-dasharray: 2 4;
}

.cn-ref-line.is-zero-sp {
  stroke: var(--line);
  stroke-dasharray: none;
}

.cn-tough-area {
  fill: var(--sec04);
  fill-opacity: 0.16;
}

.cn-tough-line {
  fill: none;
  stroke: var(--sec04);
  stroke-width: 1.75;
  vector-effect: non-scaling-stroke;
}

.cn-tough-line.is-estimated,
.cn-sp-line.is-estimated {
  opacity: 0.78;
}

.cn-estimated-split-line {
  stroke: var(--focus);
  stroke-width: 1;
  stroke-dasharray: 2 2;
  stroke-opacity: 0.7;
  vector-effect: non-scaling-stroke;
}

.cn-curves-status-pill.is-live-preview {
  color: var(--focus);
  border-color: color-mix(in srgb, var(--focus) 50%, var(--line));
  background: color-mix(in srgb, var(--focus) 12%, var(--surface));
}

:global([data-theme='dark'] .cn-curves-status-pill.is-live-preview) {
  color: #7dd3fc;
  border-color: color-mix(in srgb, #7dd3fc 42%, var(--line));
  background: color-mix(in srgb, #7dd3fc 14%, var(--surface));
}

:global([data-theme='dark'] .cn-estimated-split-line) {
  stroke: #7dd3fc;
  stroke-opacity: 0.72;
}

.cn-sp-line {
  fill: none;
  stroke-width: 2.25;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
  transition: opacity var(--motion-duration) var(--motion-ease);
}

.cn-sp-line.is-pet { stroke-dasharray: 5 3; }
.cn-sp-focus-btn.is-pet { border-style: dashed; }

.cn-sp-line.is-special {
  stroke: var(--cn-special);
  stroke-width: 2;
  stroke-dasharray: 8 3 2 3;
}

.cn-sp-line.is-special.focused {
  stroke-dasharray: none;
}

.cn-sp-line.is-special.is-special-baseline {
  stroke-dasharray: 5 4;
  opacity: 0.72;
}

.cn-sp-line.dimmed {
  opacity: 0.2;
}

.cn-threshold-tag {
  position: absolute;
  right: 6px;
  transform: translateY(-50%);
  padding: 0 4px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--surface) 84%, transparent);
  font-family: var(--f-mono);
  font-size: 9px;
  font-weight: 600;
  color: var(--muted);
  pointer-events: none;
  white-space: nowrap;
}

.cn-threshold-tag.is-critical {
  color: var(--mark);
}

.cn-threshold-tag.is-full-sp {
  top: max(1px, calc(22.4% - 11px));
  padding: 0 4px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  transform: none;
  color: var(--focus);
  font-weight: 600;
}

.cn-threshold-tag.is-full-sp.is-special-focus {
  color: var(--cn-special);
}

.cn-special-sample-marker {
  position: absolute;
  width: 5px;
  height: 5px;
  padding: 0;
  border: 1.5px solid var(--cn-special);
  border-radius: 0;
  background: var(--surface);
  transform: translate(-50%, -50%);
  cursor: pointer;
  pointer-events: auto;
  z-index: 3;
}

.cn-special-sample-marker::after {
  content: '';
  position: absolute;
  inset: -6px;
}

.cn-special-sample-marker.is-reset {
  border-color: var(--mark);
}

.cn-special-sample-marker.is-active,
.cn-special-sample-marker:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
  z-index: 6;
}

.cn-special-sample-marker.dimmed {
  opacity: 0.2;
}

.cn-special-sample-tooltip {
  position: fixed;
  box-sizing: border-box;
  max-width: min(260px, calc(100vw - 16px));
  max-height: min(240px, calc(100vh - 24px));
  overflow-y: auto;
  padding: 5px 8px;
  border: 1px solid var(--cn-special, #78325f);
  border-radius: var(--r-btn, 3px);
  background: var(--surface, #fffcf6);
  color: var(--ink, #2a2825);
  font-family: var(--f-sans);
  font-size: 10px;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.16);
  pointer-events: auto;
  z-index: 3300;
}

.cn-special-sample-tooltip[data-theme='dark'] {
  --surface: #1f1d1a;
  --ink: #f3ede3;
  --body: #d8d0c3;
  --muted: #a39b8e;
  --line: #f3ede326;
  --mark: #ff7b73;
  --cn-special: #f5badd;
  --cn-special-soft: #362431;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
}

.cn-special-tip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--cn-special);
  font-family: var(--f-mono);
  font-weight: 700;
}

.cn-special-tip-list {
  list-style: none;
  margin: 2px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.cn-special-tip-list li {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-family: var(--f-mono);
  white-space: nowrap;
}

.cn-special-tip-delta {
  color: var(--cn-special);
  font-weight: 700;
}

.cn-special-tip-delta.is-neg {
  color: var(--mark);
}

.cn-special-tip-range {
  color: var(--ink);
}

.cn-special-tip-meta {
  color: var(--muted);
  font-family: var(--f-sans);
  overflow: hidden;
  text-overflow: ellipsis;
}

.cn-special-tip-totals {
  margin-top: 2px;
  padding-top: 2px;
  border-top: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  font-family: var(--f-mono);
  font-weight: 600;
  color: var(--body);
}

.cn-break-label {
  position: absolute;
  top: 2px;
  padding: 0 5px;
  border-radius: 2px;
  background: var(--mark);
  color: var(--on-accent);
  font-size: 9px;
  font-weight: 700;
  pointer-events: none;
  white-space: nowrap;
}

.cn-break-label.is-centered {
  transform: translateX(-50%);
}

.cn-sp-event-dot {
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dot-color, var(--slot-a));
  border: 1px solid var(--surface);
  transform: translate(-50%, -50%);
  pointer-events: auto;
}

.cn-sp-event-dot.is-pet {
  border-radius: 1px;
  transform: translate(-50%, -50%) rotate(45deg);
}

.cn-sp-event-dot.is-cost {
  background: var(--mark);
}

.cn-sp-event-dot.dimmed {
  opacity: 0.2;
}

.cn-sp-event-label {
  position: absolute;
  transform: translate(-50%, -100%);
  padding: 0 4px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--surface) 90%, transparent);
  border: 1px solid color-mix(in srgb, var(--label-color, var(--slot-a)) 38%, transparent);
  color: var(--label-color, var(--ink));
  font-family: var(--f-mono);
  font-size: 9px;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
  pointer-events: none;
  z-index: 2;
}

.cn-sp-event-label.is-cost {
  border-color: color-mix(in srgb, var(--mark) 45%, transparent);
  color: var(--mark);
}

.cn-sp-event-label.is-full {
  border-color: color-mix(in srgb, var(--focus) 45%, transparent);
  color: var(--focus);
}

.cn-curve-playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1.5px;
  background: var(--mark);
  pointer-events: none;
  z-index: 4;
}
</style>
