<template>
  <div
    class="cn-marks-track"
    :class="{ compact }"
    data-testid="cn-timeline-marks-track"
  >
    <div class="cn-marks-head">
      <div class="cn-marks-title-row">
        <strong>印记 · 敌方</strong>
        <span class="cn-marks-cursor-time">{{ (playheadMs / 1000).toFixed(2) }}s</span>
      </div>
      <div class="cn-marks-snapshot" data-testid="cn-marks-cursor-snapshot">
        <span
          v-for="item in cursorMarks"
          :key="item.key"
          class="cn-snap-pill"
          :style="{ '--pill-color': item.color }"
        >
          {{ item.label }}×{{ item.stacks }}
        </span>
        <span
          v-for="debuff in cursorDebuffs"
          :key="debuff.id"
          class="cn-snap-pill is-debuff"
        >
          {{ debuff.label }}
        </span>
        <span v-if="!cursorMarks.length && !cursorDebuffs.length" class="cn-snap-empty">
          {{ hasAnyContent ? '游标无活跃状态' : '无印记记录' }}
        </span>
      </div>
    </div>

    <div
      ref="viewportRef"
      class="cn-marks-viewport"
      data-testid="cn-marks-viewport"
      @scroll="onScroll"
    >
      <div
        class="cn-marks-canvas"
        :style="trackStyle"
      >
        <div
          v-for="(rowTracks, rowIndex) in markRows"
          :key="`mark-row-${rowIndex}`"
          class="cn-mark-row"
          :class="`row-${rowIndex}`"
        >
          <button
            v-for="item in rowTracks"
            :key="item.segment.id"
            type="button"
            class="cn-mark-segment"
            :class="{
              'end-consume': item.segment.endKind === 'consume',
              'end-expiry': item.segment.endKind === 'expiry',
              'is-selected': selectedFocus?.kind === 'mark' && selectedFocus.id === item.segment.id,
              'is-live-estimated': item.segment.livePreviewState === 'estimated',
              'is-live-uncertain': item.segment.livePreviewState === 'uncertain',
            }"
            :style="segmentStyle(item)"
            :data-cn-tooltip="formatSegmentTitle(item) || undefined"
            :aria-label="formatSegmentTitle(item)"
            :data-segment-id="item.segment.id"
            :data-element-id="item.segment.elementId ?? ''"
            :data-provider-key="item.segment.providerKey || ''"
            :data-live-preview-state="item.segment.livePreviewState || undefined"
            data-testid="cn-mark-segment"
            @pointerdown.stop
            @click.stop="emit('select-mark', item)"
          >
            <span class="cn-mark-fill" :style="fillStyle(item)" aria-hidden="true" />
            <span class="cn-mark-inner">
              <span class="cn-mark-left">
                <span class="cn-mark-badge">{{ item.elMeta.short }}×{{ item.segment.stacks }}</span>
                <span v-if="segmentPxWidth(item.segment) >= 48 && applierShort(item.segment)" class="cn-mark-applier">
                  {{ applierShort(item.segment) }}
                </span>
              </span>
              <span class="cn-mark-right">
                <span
                  v-if="item.segment.endKind === 'consume' && segmentPxWidth(item.segment) >= 54"
                  class="cn-mark-consume-pill"
                >
                  消−{{ item.segment.consumedStacks || item.segment.stacks }}
                </span>
                <span
                  v-else-if="item.segment.endKind === 'expiry' && segmentPxWidth(item.segment) >= 88"
                  class="cn-mark-expiry-tag"
                >
                  期满
                </span>
                <span
                  v-else-if="item.segment.endKind === 'remove' && segmentPxWidth(item.segment) >= 88"
                  class="cn-mark-expiry-tag"
                >
                  清除
                </span>
                <span
                  v-else-if="(item.segment.delta ?? 0) > 0 && segmentPxWidth(item.segment) >= 72"
                  class="cn-mark-delta-tag"
                >
                  +{{ item.segment.delta }}
                </span>
              </span>
            </span>
          </button>
        </div>

        <div class="cn-debuff-row">
          <CnTimelineBuffBand
            :bars="enemyDebuffs"
            :duration-ms="durationMs"
            :compact="compact"
            :max-rows="1"
            is-enemy
            :selected-id="selectedFocus?.kind === 'buff' ? selectedFocus.id : ''"
            :track-width-px="trackWidthPx"
            @select-buff="emit('select-buff', $event)"
          />
        </div>

        <i
          class="cn-marks-playhead"
          :style="{ left: `${playheadPercent}%` }"
          aria-hidden="true"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import CnTimelineBuffBand from './CnTimelineBuffBand.vue';
import { formatSeconds } from './cnDisplayFormat';

const ELEMENT_META = {
  wind: { short: '风', color: 'var(--el-wind)' },
  light: { short: '光', color: 'var(--el-light)' },
  fire: { short: '火', color: 'var(--el-fire)' },
  ice: { short: '冰', color: 'var(--el-ice)' },
  water: { short: '水', color: 'var(--el-water)' },
  thunder: { short: '雷', color: 'var(--el-thunder)' },
  earth: { short: '地', color: 'var(--el-earth)' },
  wood: { short: '木', color: 'var(--el-wood)' },
  dark: { short: '暗', color: 'var(--el-dark)' },
  wu: { short: '无', color: 'var(--el-wu)' },
};

const props = defineProps({
  markTracks: { type: Array, default: () => [] },
  enemyDebuffs: { type: Array, default: () => [] },
  durationMs: { type: Number, default: 30000 },
  trackStyle: { type: Object, default: () => ({ width: '1200px' }) },
  playheadMs: { type: Number, default: 0 },
  compact: { type: Boolean, default: false },
  actors: { type: Array, default: () => [] },
  selectedFocus: { type: Object, default: null },
});

const emit = defineEmits(['scroll-x', 'seek-ms', 'select-mark', 'select-buff']);

const viewportRef = ref(null);
let syncingScroll = false;

const trackWidthPx = computed(() => {
  const parsed = Number.parseFloat(String(props.trackStyle?.width ?? '1200'));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1200;
});

const hasAnyContent = computed(
  () => (props.markTracks?.length ?? 0) > 0 || (props.enemyDebuffs?.length ?? 0) > 0
);

const ELEMENT_META_BY_STACK_ID = {
  150: ELEMENT_META.fire,
  250: ELEMENT_META.thunder,
  350: ELEMENT_META.ice,
  450: ELEMENT_META.dark,
  550: ELEMENT_META.wood,
  650: ELEMENT_META.earth,
  750: ELEMENT_META.wind,
  850: ELEMENT_META.water,
  950: ELEMENT_META.light,
};

function resolveElementMeta(track, segment) {
  const key = String(segment?.element ?? track?.element ?? '').toLowerCase();
  if (ELEMENT_META[key]) return ELEMENT_META[key];
  const eid = Number(segment?.elementId ?? track?.elementId);
  if (ELEMENT_META_BY_STACK_ID[eid]) return ELEMENT_META_BY_STACK_ID[eid];
  return { short: '印', color: 'var(--el-wu)' };
}

// Primary element track on row 0, remaining non-overlapping tracks on row 1.
const markRows = computed(() => {
  const rows = [[], []];
  const tracks = props.markTracks ?? [];
  tracks.forEach((track, idx) => {
    const rowIdx = idx === 0 ? 0 : 1;
    for (const segment of track.segments ?? []) {
      rows[rowIdx].push({
        track,
        segment,
        elMeta: resolveElementMeta(track, segment),
      });
    }
  });
  return rows;
});

const playheadPercent = computed(() => {
  const dur = Math.max(1, props.durationMs || 1);
  return Math.max(0, Math.min(100, (props.playheadMs / dur) * 100));
});

const cursorMarks = computed(() => {
  const t = props.playheadMs ?? 0;
  const active = [];
  for (const track of props.markTracks ?? []) {
    const seg = (track.segments ?? []).find(s => s.startMs <= t && t < s.endMs);
    if (!seg) continue;
    const meta = resolveElementMeta(track, seg);
    active.push({
      key: `${track.elementId ?? meta.short}`,
      label: meta.short,
      stacks: seg.stacks,
      color: meta.color,
    });
  }
  return active;
});

const cursorDebuffs = computed(() => {
  const t = props.playheadMs ?? 0;
  return (props.enemyDebuffs ?? []).filter(bar => bar.startMs <= t && t < bar.endMs).slice(0, 2);
});

function segmentPxWidth(segment) {
  const dur = Math.max(1, props.durationMs || 1);
  return ((segment.endMs - segment.startMs) / dur) * trackWidthPx.value;
}

function segmentStyle(item) {
  const dur = Math.max(1, props.durationMs || 1);
  const left = Math.max(0, Math.min(100, (item.segment.startMs / dur) * 100));
  const right = Math.max(0, Math.min(100, (item.segment.endMs / dur) * 100));
  return {
    left: `${left}%`,
    width: `${Math.max(0.3, right - left)}%`,
    '--mark-color': item.elMeta.color,
  };
}

function fillStyle(item) {
  const ratio = Math.max(1, item.segment.stacks ?? 1) / Math.max(1, item.segment.maxStacks ?? 3);
  const heightPct = ratio >= 1 ? 100 : ratio >= 0.66 ? 78 : 57;
  const opacity = ratio >= 1 ? 0.32 : ratio >= 0.66 ? 0.23 : 0.16;
  return {
    height: `${heightPct}%`,
    opacity,
  };
}

function applierShort(segment) {
  const actorId = segment.applierActorId;
  if (!actorId) return '';
  const actor = (props.actors ?? []).find(a => a.id === actorId || `actor-${a.characterId}` === actorId);
  return actor?.name ? actor.name.slice(0, 1) : '';
}

function formatSegmentTitle(item) {
  const s = item.segment;
  const applier = applierShort(s) ? ` · 施加者 ${applierShort(s)}` : '';
  const endText = s.endKind === 'consume'
    ? ` · 消耗 −${s.consumedStacks || s.stacks}`
    : s.endKind === 'expiry' ? ' · 自然期满' : '';
  return `${item.elMeta.short}印记 ×${s.stacks}/${s.maxStacks}${applier} · ${formatSeconds(s.startMs)}–${formatSeconds(s.endMs)}${endText}`;
}

function onScroll() {
  if (syncingScroll || !viewportRef.value) return;
  emit('scroll-x', viewportRef.value.scrollLeft);
}

function setScrollLeft(px) {
  if (!viewportRef.value || viewportRef.value.scrollLeft === px) return;
  syncingScroll = true;
  viewportRef.value.scrollLeft = px;
  syncingScroll = false;
}

defineExpose({ setScrollLeft });
</script>

<style scoped>
.cn-marks-track {
  box-sizing: border-box;
  display: grid;
  grid-template-columns: var(--timeline-label-width, 150px) minmax(0, 1fr);
  padding-right: var(--cn-scale-right-gutter, 0px);
  flex: 0 0 auto;
  height: 60px;
  border-top: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
}

.cn-marks-track.compact {
  height: 52px;
}

.cn-marks-head {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  padding: 4px 8px;
  border-right: 1px solid var(--line);
  background: var(--panel);
  min-width: 0;
  overflow: hidden;
}

.cn-marks-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px;
  font-size: 11px;
}

.cn-marks-cursor-time {
  font-family: var(--f-mono);
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.cn-marks-snapshot {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  min-height: 16px;
  align-items: center;
}

.cn-snap-pill {
  padding: 1px 4px;
  border-radius: 2px;
  font-size: 10px;
  line-height: 1.2;
  font-family: var(--f-mono);
  background: color-mix(in srgb, var(--pill-color, var(--el-wu)) 16%, var(--surface));
  border: 1px solid color-mix(in srgb, var(--pill-color, var(--el-wu)) 45%, transparent);
  color: var(--ink);
  white-space: nowrap;
}

.cn-snap-pill.is-debuff {
  --pill-color: var(--mark);
  color: var(--mark-deep);
}

.cn-snap-empty {
  font-size: 10px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cn-marks-viewport {
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  position: relative;
}

.cn-marks-viewport::-webkit-scrollbar {
  width: 0;
  height: 0;
  display: none;
}

.cn-marks-canvas {
  position: relative;
  height: 100%;
}

.cn-mark-row {
  position: absolute;
  left: 0;
  right: 0;
}

.cn-mark-row.row-0 {
  top: 2px;
  height: 16px;
}

.cn-mark-row.row-1 {
  top: 20px;
  height: 16px;
}

.cn-marks-track.compact .cn-mark-row.row-0 {
  top: 2px;
  height: 14px;
}

.cn-marks-track.compact .cn-mark-row.row-1 {
  top: 18px;
  height: 14px;
}

.cn-debuff-row {
  position: absolute;
  left: 0;
  right: 0;
  top: 40px;
  height: 16px;
}

.cn-marks-track.compact .cn-debuff-row {
  top: 35px;
  height: 13px;
}

.cn-mark-segment {
  --mark-color: var(--el-wind);
  position: absolute;
  top: 0;
  bottom: 0;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--mark-color) 52%, transparent);
  border-radius: 2px;
  background: color-mix(in srgb, var(--mark-color) 7%, var(--surface));
  color: var(--ink);
  cursor: pointer;
  overflow: hidden;
  text-align: left;
}

.cn-mark-segment.end-consume {
  border-right: 2px solid var(--mark);
}

.cn-mark-segment.end-expiry {
  border-right: 1.5px dashed var(--muted);
}

.cn-mark-segment.is-selected {
  border-color: var(--mark);
  box-shadow: 0 0 0 1px var(--mark);
  z-index: 5;
}

.cn-mark-fill {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  background: var(--mark-color);
  pointer-events: none;
}

.cn-mark-inner {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  height: 100%;
  padding: 0 3px;
  font-size: 10px;
  line-height: 1;
  white-space: nowrap;
}

.cn-mark-left,
.cn-mark-right {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
}

.cn-mark-badge {
  font-family: var(--f-mono);
  font-weight: 700;
  font-size: 10px;
  color: var(--ink);
}

.cn-mark-applier {
  padding: 0 3px;
  border-radius: 2px;
  background: var(--panel);
  border: 1px solid var(--line);
  font-size: 9px;
  color: var(--body);
}

.cn-mark-consume-pill {
  padding: 0 3px;
  border-radius: 2px;
  background: var(--mark);
  color: var(--on-accent);
  font-family: var(--f-mono);
  font-size: 9px;
  font-weight: 700;
}

.cn-mark-expiry-tag {
  font-size: 9px;
  color: var(--muted);
}

.cn-mark-segment.is-live-estimated {
  border-style: dashed;
  opacity: 0.84;
}

.cn-mark-segment.is-live-uncertain {
  border-style: dotted;
  opacity: 0.74;
}

:global([data-theme='dark'] .cn-mark-segment.is-live-estimated) {
  opacity: 0.88;
}

:global([data-theme='dark'] .cn-mark-segment.is-live-uncertain) {
  opacity: 0.78;
}

.cn-mark-delta-tag {
  font-family: var(--f-mono);
  font-size: 9px;
  color: var(--mark-color);
  font-weight: 700;
}

.cn-marks-playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1.5px;
  background: var(--mark);
  pointer-events: none;
  z-index: 6;
}
</style>
