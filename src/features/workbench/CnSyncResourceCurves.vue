<template>
  <section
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
          :title="statusPillTitle"
          role="status"
          data-testid="cn-sync-curves-status"
        >
          <i v-if="effectiveStatus === 'calculating' || effectiveStatus === 'updating'" class="cn-status-dot" aria-hidden="true" />
          {{ statusPillText }}
        </span>
      </div>
      <output class="cn-curves-readout" :title="playheadReadout" data-testid="cn-sync-curves-readout">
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
            <div class="cn-curve-canvas" :style="trackStyle" @click="onCanvasClick">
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
                <polyline v-if="toughLinePoints" :points="toughLinePoints" class="cn-tough-line" />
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

        <!-- Track 2: Team SP Curves -->
        <div class="cn-curve-row">
          <div class="cn-curve-head">
            <strong>己方能量 (SP)</strong>
            <div class="cn-sp-focus-group" role="group" aria-label="能量曲线聚焦">
              <button
                type="button"
                class="cn-sp-focus-btn"
                :class="{ active: focusedSeriesId === '' }"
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
                :title="`奇波 · ${series.petName}`" :aria-label="`聚焦奇波 ${series.petName}`"
                :data-testid="`cn-sp-focus-pet-${series.petInstanceId}`"
                @click="focusedSeriesId = focusedSeriesId === series.petInstanceId ? '' : series.petInstanceId">
                奇·{{ series.petName?.slice(0, 1) }}
              </button>
            </div>
          </div>
          <div
            ref="spViewportRef"
            class="cn-curve-viewport"
            data-testid="cn-sp-viewport"
            @scroll="onScroll('sp')"
          >
            <div class="cn-curve-canvas" :style="trackStyle" @click="onCanvasClick">
              <svg viewBox="0 0 1000 58" preserveAspectRatio="none" class="cn-curve-svg">
                <line x1="0" y1="13" x2="1000" y2="13" class="cn-ref-line is-full-sp" />
                <line x1="0" y1="32" x2="1000" y2="32" class="cn-ref-line is-mid-sp" />
                <line x1="0" y1="51" x2="1000" y2="51" class="cn-ref-line is-zero-sp" />
                <polyline
                  v-for="(series, idx) in spSeries"
                  :key="series.actorId"
                  :points="buildSpStepLine(series.points, spMax, idx)"
                  class="cn-sp-line"
                  :class="{ dimmed: focusedSeriesId && focusedSeriesId !== series.actorId }"
                  :style="{ stroke: `var(${slotColorVar(idx)})` }"
                />
                <polyline v-for="series in petSpSeries" :key="series.petInstanceId"
                  :points="buildStepLine(series.points, series.maxSp, 58, 13, 7)"
                  class="cn-sp-line is-pet" :class="{ dimmed: focusedSeriesId && focusedSeriesId !== series.petInstanceId }"
                  :style="{ stroke: petColor(series.slotIndex) }"
                  data-testid="cn-pet-sp-line" :data-pet-instance-id="series.petInstanceId">
                  <title>{{ series.petName }} · {{ petSpAt(series, playheadMs) }}</title>
                </polyline>
              </svg>
              <span class="cn-threshold-tag is-full-sp">{{ petSpSeries.length ? petFullLabel : '100 SP · 满能可开星决' }}</span>
              <template v-for="series in petSpSeries" :key="`ev-${series.petInstanceId}`">
                <span v-for="(ev, index) in series.events" :key="index"
                  class="cn-sp-event-dot is-pet"
                  :class="{ dimmed: focusedSeriesId && focusedSeriesId !== series.petInstanceId, 'is-cost': ev.delta < 0 }"
                  :style="spEventStyle(ev, ev.valueAfter, series.maxSp, 0, petColor(series.slotIndex))"
                  :title="petEventTitle(series, ev)" data-testid="cn-pet-sp-event"
                />
              </template>
              <template v-for="(series, idx) in spSeries" :key="`ev-${series.actorId}`">
                <span
                  v-for="(ev, eIdx) in series.events || []"
                  :key="`${series.actorId}-${ev.timeMs}-${eIdx}`"
                  class="cn-sp-event-dot"
                  :class="{ dimmed: focusedSeriesId && focusedSeriesId !== series.actorId, 'is-cost': ev.delta < 0 }"
                  :style="spEventStyle(ev, sampleStepValue(series.points, ev.timeMs), spMax, spSeriesYOffset(idx), `var(${slotColorVar(idx)})`)"
                  :title="`${actorShortName(series.actorId)} · ${ev.label} ${ev.delta > 0 ? '+' : ''}${Math.round(ev.delta)} SP (${(ev.timeMs / 1000).toFixed(2)}s)`"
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
  </section>
</template>

<script setup>
import { AZPR_PC_DEFAULT_INPUT_PROFILE } from '../../domain/azprInputCommandProfile';
import { computed, ref } from 'vue';
import { formatInt, formatSeconds, formatStat } from './cnDisplayFormat';

const SLOT_VARS = ['--slot-a', '--slot-b', '--slot-c'];
const { ultimate, 'kibo-skill': petSkill } = AZPR_PC_DEFAULT_INPUT_PROFILE.commands;
const petFullLabel = `100% 满能 · 角色 ${ultimate.keyLabel} / 奇波 ${petSkill.keyLabel}`;

const props = defineProps({
  resourceCurves: { type: Object, default: null },
  durationMs: { type: Number, default: 30000 },
  trackStyle: { type: Object, default: () => ({ width: '1200px' }) },
  playheadMs: { type: Number, default: 0 },
  actors: { type: Array, default: () => [] },
  collapsed: { type: Boolean, default: false },
  status: { type: String, default: 'ready' },
});

const emit = defineEmits(['update:collapsed', 'scroll-x', 'seek-ms']);

const toughViewportRef = ref(null);
const spViewportRef = ref(null);
const focusedSeriesId = ref('');
let syncingScroll = false;

const isBaselineCurves = computed(() => Boolean(props.resourceCurves?.isBaseline));
const effectiveStatus = computed(() => {
  if (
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
  if (effectiveStatus.value === 'updating') return '更新中…';
  if (effectiveStatus.value === 'calculating') return '计算中…';
  if (effectiveStatus.value === 'stale') return '旧结果 · 待重算';
  if (effectiveStatus.value === 'pending') return '待计算';
  return '';
});
const statusPillTitle = computed(() => {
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

const hasCurveData = computed(
  () => toughnessPoints.value.length > 0 || [...spSeries.value, ...petSpSeries.value].some(s => s.points?.length)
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

function buildStepLine(points, maxValue, height = 60, topPad = 4, bottomPad = 4, yOffset = 0) {
  if (!points?.length || !(maxValue > 0)) return '';
  const dur = effectiveDurationMs.value;
  const usableH = height - topPad - bottomPad;
  const coords = [];
  let prevY = null;
  for (const pt of points) {
    const x = Math.max(0, Math.min(1000, (pt.timeMs / dur) * 1000));
    const ratio = Math.max(0, Math.min(1, pt.value / maxValue));
    const rawY = topPad + (1 - ratio) * usableH + yOffset;
    const y = Math.max(topPad - 3, Math.min(height - bottomPad + 3, rawY));
    if (prevY != null) coords.push(`${x.toFixed(1)},${prevY.toFixed(1)}`);
    coords.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    prevY = y;
  }
  if (prevY != null) coords.push(`1000.0,${prevY.toFixed(1)}`);
  return coords.join(' ');
}

function spSeriesYOffset(idx) {
  if (focusedSeriesId.value || spSeries.value.length <= 1) return 0;
  return (idx - (spSeries.value.length - 1) / 2) * 2.0;
}

function buildSpStepLine(points, maxValue, idx) {
  return buildStepLine(points, maxValue, 58, 13, 7, spSeriesYOffset(idx));
}

const toughLinePoints = computed(() => buildStepLine(toughnessPoints.value, toughnessMax.value, 60, 4));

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
const resolvedTrackWidthPx = computed(() => {
  const raw = Number.parseFloat(String(props.trackStyle?.width ?? ''));
  return Number.isFinite(raw) && raw > 0 ? raw : 1200;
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
}

function setScrollLeft(px) {
  syncingScroll = true;
  if (toughViewportRef.value && toughViewportRef.value.scrollLeft !== px) toughViewportRef.value.scrollLeft = px;
  if (spViewportRef.value && spViewportRef.value.scrollLeft !== px) spViewportRef.value.scrollLeft = px;
  syncingScroll = false;
}

function onCanvasClick(event) {
  const rect = event.currentTarget.getBoundingClientRect();
  if (!rect.width) return;
  const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  const snapped = Math.round((ratio * effectiveDurationMs.value) / 20) * 20;
  emit('seek-ms', snapped);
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
  flex: 1 1 0;
  min-height: 52px;
  display: grid;
  grid-template-columns: var(--timeline-label-width, 150px) minmax(0, 1fr);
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
  flex-wrap: wrap;
  gap: 3px;
}

.cn-sp-focus-btn {
  min-width: 20px;
  padding: 1px 4px;
  border: 1px solid var(--line-strong);
  border-radius: 2px;
  background: var(--surface);
  color: var(--body);
  font-size: 10px;
  cursor: pointer;
}

.cn-sp-focus-btn.active {
  background: var(--slot-accent, var(--sel));
  border-color: var(--slot-accent, var(--sel));
  color: var(--on-sel);
  font-weight: 700;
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
  cursor: crosshair;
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
