<template>
  <div
    ref="trackRef"
    class="timeline-operation-track"
    :class="{ 'is-compact': compact, 'is-dense': layout.densityMode === 'dense' }"
    :style="axisStyle"
    :data-row-count="effectiveRowCount"
    :data-density-mode="layout.densityMode"
    :data-cluster-count="layout.clusters.length"
    :data-projection-status="projection.status"
    data-testid="workbench-timeline-operation-axis"
  >
    <div
      v-if="compact && layout.holdIntervals.length"
      class="timeline-operation-hold-layer"
      aria-hidden="true"
    >
      <span
        v-for="bar in layout.holdIntervals"
        :key="bar.id"
        class="timeline-operation-hold-bar"
        :class="{
          selected: bar.actionId === selectedActionId,
          'is-overlapped': bar.isOverlapped,
          'is-auto-full-charge': holdBarSource(bar) === 'auto-full-charge',
          'is-declared-hold': holdBarSource(bar) === 'declared',
        }"
        :style="holdBarStyle(bar)"
        :data-action-id="bar.actionId"
        :data-hold-sub-lane="bar.subLane"
        :data-hold-source="holdBarSource(bar)"
        :data-interval-width-px="bar.widthPx"
        data-testid="workbench-timeline-operation-hold-bar"
      >
        <i class="timeline-operation-hold-cap" :style="holdCapStyle(bar)" />
      </span>
    </div>

    <template v-for="cluster in layout.clusters" :key="`ticks-${cluster.id}`">
      <span
        v-for="(tickLeftPx, tickIndex) in cluster.tickLeftsPx"
        :key="`${cluster.id}-tick-${tickIndex}`"
        class="timeline-operation-cluster-tick"
        :style="clusterTickStyle(cluster, tickLeftPx)"
        aria-hidden="true"
      />
    </template>

    <template v-for="marker in layout.markers" :key="`leader-${marker.id}`">
      <span
        v-if="compact && marker.isEndClamped"
        class="timeline-operation-leader"
        :class="{ selected: marker.actionId === selectedActionId }"
        :style="leaderStyle(marker)"
        :data-anchor-left-px="marker.anchorLeftPx"
        :data-leader-from-px="leaderMetrics(marker).fromX"
        :data-leader-to-px="leaderMetrics(marker).toX"
        :data-input-action-id="marker.actionId"
        data-testid="workbench-timeline-operation-leader"
        aria-hidden="true"
      />
    </template>
    <template v-for="cluster in layout.clusters" :key="`cluster-leader-${cluster.id}`">
      <span
        v-if="compact && cluster.isEndClamped"
        class="timeline-operation-leader"
        :class="{ selected: clusterHasSelected(cluster) }"
        :style="leaderStyle(cluster)"
        :data-anchor-left-px="cluster.anchorLeftPx"
        :data-leader-from-px="leaderMetrics(cluster).fromX"
        :data-leader-to-px="leaderMetrics(cluster).toX"
        :data-cluster-id="cluster.id"
        data-testid="workbench-timeline-operation-leader"
        aria-hidden="true"
      />
    </template>

    <button
      v-for="marker in layout.markers"
      :key="marker.id"
      class="timeline-operation-marker"
      :class="[
        `command-${markerTone(marker.command)}`,
        {
          'is-compact': compact,
          'is-mouse': isMouseMarker(marker),
          'is-dense-mouse': marker.isDenseMouse,
          'is-end-clamped': marker.isEndClamped,
          hold: marker.mode === 'hold',
          'has-hold-interval': marker.hasHoldInterval,
          selected: marker.actionId === selectedActionId,
        },
      ]"
      :style="markerStyle(marker)"
      :data-cn-tooltip="markerTitle(marker) || undefined"
      :aria-label="markerAriaLabel(marker)"
      :data-operation-id="marker.id"
      :data-action-id="planningMode ? undefined : marker.actionId"
      :data-input-action-id="marker.actionId"
      :data-related-action-ids="marker.relatedActionIds.join(',')"
      :data-command="marker.command"
      :data-key-code="marker.keyCode"
      :data-actor-slot="marker.actorSlot ?? undefined"
      :aria-pressed="marker.actionId === selectedActionId"
      :data-mode="marker.mode"
      :data-hold-source="marker.holdDurationSource || ''"
      :data-start-ms="marker.startMs"
      :data-end-ms="marker.endMs ?? ''"
      :data-execution-start-ms="marker.executionStartMs ?? marker.startMs"
      :data-interval-width-px="marker.intervalWidthPx"
      :data-body-width-px="marker.bodyWidthPx"
      :data-hit-width-px="marker.hitWidthPx"
      :data-density="marker.isDenseMouse ? 'dense' : 'normal'"
      :data-row-index="marker.rowIndex"
      :data-source-status="marker.status"
      data-testid="workbench-timeline-operation-marker"
      type="button"
      @click.stop="selectMarker(marker)"
    >
      <template v-if="compact && isMouseMarker(marker)">
        <span
          class="op-marker-visual is-mouse-visual"
          :class="{ 'is-dense': marker.isDenseMouse }"
          :style="markerVisualStyle(marker)"
          aria-hidden="true"
        >
          <svg
            v-if="marker.isDenseMouse"
            class="op-mouse-svg is-dense"
            width="9"
            height="14"
            viewBox="0 0 9 14"
            aria-hidden="true"
          >
            <rect
              x="0.5"
              y="0.5"
              width="8"
              height="13"
              rx="3"
              ry="3"
              fill="var(--op-surface)"
              stroke="var(--op-stroke)"
              stroke-width="1"
            />
            <path
              v-if="marker.keyCode === 'Mouse0'"
              d="M3.5 1 H4 V6 H1 V3.5 A2.5 2.5 0 0 1 3.5 1 Z"
              fill="var(--op-ink)"
            />
            <path
              v-else
              d="M5 1 H5.5 A2.5 2.5 0 0 1 8 3.5 V6 H5 V1 Z"
              fill="var(--op-ink)"
            />
            <line x1="4.5" y1="1" x2="4.5" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
            <line x1="1" y1="6.5" x2="8" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
          </svg>
          <svg
            v-else
            class="op-mouse-svg is-normal"
            width="13"
            height="16"
            viewBox="0 0 13 16"
            aria-hidden="true"
          >
            <rect
              x="0.5"
              y="0.5"
              width="12"
              height="15"
              rx="4"
              ry="4"
              fill="var(--op-surface)"
              stroke="var(--op-stroke)"
              stroke-width="1"
            />
            <path
              v-if="marker.keyCode === 'Mouse0'"
              d="M4.5 1 H6 V6 H1 V4.5 A3.5 3.5 0 0 1 4.5 1 Z"
              fill="var(--op-ink)"
            />
            <path
              v-else
              d="M7 1 H8.5 A3.5 3.5 0 0 1 12 4.5 V6 H7 V1 Z"
              fill="var(--op-ink)"
            />
            <line x1="6.5" y1="1" x2="6.5" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
            <line x1="1" y1="6.5" x2="12" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
            <rect
              v-if="marker.mode === 'hold'"
              x="3.5"
              y="10"
              width="6"
              height="2"
              rx="0.5"
              fill="var(--op-ink)"
            />
            <path
              v-else-if="marker.command === 'plunging-attack'"
              d="M6.5 8.2 V13.2 M4.2 11.1 L6.5 13.4 L8.8 11.1"
              fill="none"
              stroke="var(--op-ink)"
              stroke-width="1.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </span>
        <span class="sr-only">{{ markerDisplayKeyLabel(marker) }}</span>
      </template>
      <template v-else-if="compact">
        <span
          class="op-marker-visual op-keycap"
          :class="{ 'is-hold': marker.mode === 'hold', 'is-shift': isShiftKey(marker.keyCode) }"
          :style="markerVisualStyle(marker)"
        >
          <svg
            v-if="isShiftKey(marker.keyCode)"
            class="op-shift-svg"
            width="10"
            height="10"
            viewBox="0 0 12 12"
            aria-hidden="true"
          >
            <path
              d="M6 1.4 L10.6 6.2 H8.1 V10.6 H3.9 V6.2 H1.4 Z"
              fill="none"
              stroke="var(--op-ink)"
              stroke-width="1.25"
              stroke-linejoin="round"
            />
          </svg>
          <span v-else class="op-keycap-label">{{ marker.keyLabel }}</span>
          <span v-if="isShiftKey(marker.keyCode)" class="sr-only">Shift</span>
          <span v-if="marker.mode === 'hold'" class="sr-only"> (Hold)</span>
          <i v-if="marker.mode === 'hold'" class="op-keycap-hold-bar" aria-hidden="true" />
        </span>
      </template>
      <span v-else>{{ markerDisplayKeyLabel(marker) }}</span>
    </button>

    <button
      v-for="cluster in layout.clusters"
      :key="cluster.id"
      class="timeline-operation-cluster"
      :class="[
        `command-${markerTone(cluster.command)}`,
        {
          'is-single-key': cluster.singleKey,
          'is-mixed': !cluster.singleKey,
          'has-selected': clusterHasSelected(cluster),
          'is-open': popoverState.open && popoverState.sourceId === cluster.id,
        },
      ]"
      :style="clusterStyle(cluster)"
      :data-cn-tooltip="clusterTitle(cluster) || undefined"
      :aria-label="clusterAriaLabel(cluster)"
      aria-haspopup="dialog"
      :aria-expanded="popoverState.open && popoverState.sourceId === cluster.id ? 'true' : 'false'"
      :data-cluster-id="cluster.id"
      :data-cluster-count="cluster.count"
      :data-cluster-kind="cluster.singleKey ? 'single-key' : 'mixed'"
      :data-actor-slot="cluster.actorSlot ?? undefined"
      :data-row-index="cluster.rowIndex"
      :data-start-ms="cluster.startMs"
      :data-end-ms="cluster.endMs"
      data-testid="workbench-timeline-operation-cluster"
      type="button"
      @click.stop="toggleClusterPopover(cluster, $event.currentTarget)"
    >
      <span class="op-cluster-pill" :style="markerVisualStyle(cluster)">
        <svg
          v-if="cluster.singleKey && isMouseKey(cluster.keyCode)"
          class="op-cluster-mouse-svg"
          width="9"
          height="14"
          viewBox="0 0 9 14"
          aria-hidden="true"
        >
          <rect
            x="0.5"
            y="0.5"
            width="8"
            height="13"
            rx="3"
            ry="3"
            fill="var(--op-surface)"
            stroke="var(--op-stroke)"
            stroke-width="1"
          />
          <path
            v-if="cluster.keyCode === 'Mouse0'"
            d="M3.5 1 H4 V6 H1 V3.5 A2.5 2.5 0 0 1 3.5 1 Z"
            fill="var(--op-ink)"
          />
          <path
            v-else
            d="M5 1 H5.5 A2.5 2.5 0 0 1 8 3.5 V6 H5 V1 Z"
            fill="var(--op-ink)"
          />
          <line x1="4.5" y1="1" x2="4.5" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
          <line x1="1" y1="6.5" x2="8" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
          <rect
            v-if="cluster.mode === 'hold'"
            x="2"
            y="9"
            width="5"
            height="2"
            rx="0.5"
            fill="var(--op-ink)"
          />
        </svg>
        <svg
          v-else-if="cluster.singleKey && isShiftKey(cluster.keyCode)"
          class="op-cluster-shift-svg"
          width="9"
          height="9"
          viewBox="0 0 12 12"
          aria-hidden="true"
        >
          <path
            d="M6 1.4 L10.6 6.2 H8.1 V10.6 H3.9 V6.2 H1.4 Z"
            fill="none"
            stroke="var(--op-ink)"
            stroke-width="1.25"
            stroke-linejoin="round"
          />
        </svg>
        <span v-else-if="cluster.singleKey" class="op-cluster-key">{{ cluster.keyLabel }}</span>
        <span class="op-cluster-count">{{ cluster.labelText }}</span>
      </span>
    </button>

    <Teleport to="body">
      <div
        v-if="popoverState.open"
        ref="popoverRef"
        class="timeline-operation-popover"
        :data-theme="popoverState.theme"
        :data-popover-mode="popoverState.mode"
        :style="popoverPositionStyle"
        role="dialog"
        aria-modal="false"
        :aria-label="popoverHeading"
        data-testid="workbench-timeline-operation-popover"
        @keydown.esc.stop.prevent="closePopover(true)"
      >
        <div class="op-popover-head">
          <strong class="op-popover-title">{{ popoverHeading }}</strong>
          <button
            ref="popoverCloseRef"
            type="button"
            class="op-popover-close"
            aria-label="关闭按键列表"
            data-testid="workbench-timeline-operation-popover-close"
            @click="closePopover(true)"
          >
            ×
          </button>
        </div>
        <div v-if="popoverState.mode === 'all'" class="op-popover-legend" aria-label="鼠标按键图例说明">
          <span class="op-legend-chip">
            <svg width="11" height="14" viewBox="0 0 13 16" aria-hidden="true">
              <rect x="0.5" y="0.5" width="12" height="15" rx="4" ry="4" fill="var(--op-surface)" stroke="var(--op-stroke)" stroke-width="1" />
              <path d="M4.5 1 H6 V6 H1 V4.5 A3.5 3.5 0 0 1 4.5 1 Z" fill="var(--op-ink)" />
              <line x1="6.5" y1="1" x2="6.5" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
              <line x1="1" y1="6.5" x2="12" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
            </svg>
            <span>左击 LMB</span>
          </span>
          <span class="op-legend-chip">
            <svg width="11" height="14" viewBox="0 0 13 16" aria-hidden="true">
              <rect x="0.5" y="0.5" width="12" height="15" rx="4" ry="4" fill="var(--op-surface)" stroke="var(--op-stroke)" stroke-width="1" />
              <path d="M4.5 1 H6 V6 H1 V4.5 A3.5 3.5 0 0 1 4.5 1 Z" fill="var(--op-ink)" />
              <line x1="6.5" y1="1" x2="6.5" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
              <line x1="1" y1="6.5" x2="12" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
              <rect x="3.5" y="10" width="6" height="2" rx="0.5" fill="var(--op-ink)" />
            </svg>
            <span>长按 LMB</span>
          </span>
          <span class="op-legend-chip">
            <svg width="11" height="14" viewBox="0 0 13 16" aria-hidden="true">
              <rect x="0.5" y="0.5" width="12" height="15" rx="4" ry="4" fill="var(--op-surface)" stroke="var(--op-stroke)" stroke-width="1" />
              <path d="M7 1 H8.5 A3.5 3.5 0 0 1 12 4.5 V6 H7 V1 Z" fill="var(--op-ink)" />
              <line x1="6.5" y1="1" x2="6.5" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
              <line x1="1" y1="6.5" x2="12" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
            </svg>
            <span>右击 RMB（格挡）</span>
          </span>
          <span class="op-legend-chip">
            <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M6 1.4 L10.6 6.2 H8.1 V10.6 H3.9 V6.2 H1.4 Z" fill="none" stroke="var(--op-ink)" stroke-width="1.25" stroke-linejoin="round" />
            </svg>
            <span>Shift（闪避）</span>
          </span>
        </div>
        <div
          v-if="popoverItems.length === 0"
          class="op-popover-empty"
          data-testid="workbench-timeline-operation-popover-empty"
        >
          当前时间轴尚无手动按键输入
        </div>
        <ul v-else class="op-popover-list" role="list">
          <li v-for="item in popoverItems" :key="item.id" class="op-popover-row">
            <button
              type="button"
              class="op-popover-item"
              :class="[
                `command-${markerTone(item.command)}`,
                { selected: item.actionId === selectedActionId },
              ]"
              :aria-pressed="item.actionId === selectedActionId"
              :data-action-id="item.actionId"
              :data-key-code="item.keyCode"
              :data-mode="item.mode"
              data-testid="workbench-timeline-operation-popover-item"
              @click="selectPopoverItem(item)"
            >
              <span class="op-popover-key-badge">
                <svg
                  v-if="isMouseKey(item.keyCode)"
                  width="11"
                  height="14"
                  viewBox="0 0 13 16"
                  aria-hidden="true"
                >
                  <rect x="0.5" y="0.5" width="12" height="15" rx="4" ry="4" fill="var(--op-surface)" stroke="var(--op-stroke)" stroke-width="1" />
                  <path
                    v-if="item.keyCode === 'Mouse0'"
                    d="M4.5 1 H6 V6 H1 V4.5 A3.5 3.5 0 0 1 4.5 1 Z"
                    fill="var(--op-ink)"
                  />
                  <path
                    v-else
                    d="M7 1 H8.5 A3.5 3.5 0 0 1 12 4.5 V6 H7 V1 Z"
                    fill="var(--op-ink)"
                  />
                  <line x1="6.5" y1="1" x2="6.5" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
                  <line x1="1" y1="6.5" x2="12" y2="6.5" stroke="var(--op-stroke)" stroke-width="1" />
                  <rect
                    v-if="item.mode === 'hold'"
                    x="3.5"
                    y="10"
                    width="6"
                    height="2"
                    rx="0.5"
                    fill="var(--op-ink)"
                  />
                </svg>
                <span class="op-popover-key-text">{{ markerDisplayKeyLabel(item) }}</span>
              </span>
              <span class="op-popover-mode" :class="{ 'is-hold': item.mode === 'hold' }">
                {{ item.mode === 'hold' ? '长按' : '短按' }}
              </span>
              <span class="op-popover-time">{{ formatPopoverTime(item) }}</span>
              <span class="op-popover-action">{{ item.actionName }}</span>
            </button>
          </li>
        </ul>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  getVerifiedCombatActionInputMapping,
  loadVerifiedCombatMechanicsPackage,
} from '../../data/verifiedCombatMechanicsPackage';
import {
  layoutTimelineOperationMarkers,
  projectTimelineOperationInputs,
} from '../../simulation/projection/projectTimelineOperationInputs';

const COMPACT_ROW_HEIGHT_PX = 24;
const COMPACT_TOP_PADDING_PX = 1;
const COMPACT_AXIS_CHROME_PX = 2; // 1px top + 1px bottom border => 26px (1 row), 50px (2 rows)
const LEGACY_ROW_HEIGHT_PX = 22;
const LEGACY_AXIS_PADDING_PX = 2;
const DEFAULT_TRACK_WIDTH_PX = 900;

const props = defineProps({
  planningMode: Boolean,
  compact: { type: Boolean, default: true },
  freezeHeight: { type: Boolean, default: false },
  theme: { type: String, default: '' },
  trackWidthPx: { type: Number, default: null },
  actions: {
    type: Array,
    default: () => [],
  },
  actors: {
    type: Array,
    default: () => [],
  },
  durationMs: {
    type: Number,
    required: true,
  },
  selectedActionId: {
    type: String,
    default: '',
  },
});

const emit = defineEmits(['select-action']);
const trackRef = ref(null);
const popoverRef = ref(null);
const popoverCloseRef = ref(null);
const measuredTrackWidthPx = ref(DEFAULT_TRACK_WIDTH_PX);
const mechanicsRevision = ref(0);
const frozenRowCount = ref(null);
let lastUnfrozenRowCount = 1;
let resizeObserver = null;
let themeObserver = null;
let popoverTriggerEl = null;

const popoverState = ref({
  open: false,
  mode: 'all', // 'all' | 'cluster'
  sourceId: '',
  clusterItems: [],
  anchorLeft: 16,
  anchorTop: 48,
  theme: 'light',
});

const actorById = computed(
  () => new Map(props.actors.filter(Boolean).map(actor => [String(actor.id), actor]))
);
const projection = computed(() => {
  mechanicsRevision.value;
  return projectTimelineOperationInputs({
    planningMode: props.planningMode,
    actions: props.actions,
    actors: props.actors,
    durationMs: props.durationMs,
    resolveActionMapping(action) {
      if (props.planningMode) return null;
      return getVerifiedCombatActionInputMapping({
        ...action,
        actor: actorById.value.get(String(action.actorId ?? '')) ?? null,
      });
    },
  });
});

const layout = computed(() => {
  const effectiveTrackWidth = props.trackWidthPx ?? measuredTrackWidthPx.value;
  if (!props.compact) {
    return layoutTimelineOperationMarkers(projection.value.markers, {
      durationMs: props.durationMs,
      trackWidthPx: effectiveTrackWidth,
      pressWidthPx: 28,
      holdLabelMinWidthPx: 70,
      compact: false,
    });
  }
  return layoutTimelineOperationMarkers(projection.value.markers, {
    durationMs: props.durationMs,
    trackWidthPx: effectiveTrackWidth,
    compact: true,
    pressWidthPx: 14,
    denseMousePressWidthPx: 9,
    holdLabelMinWidthPx: 14,
    gapPx: 1,
    maxRows: frozenRowCount.value ?? 2,
  });
});

lastUnfrozenRowCount = Math.max(1, layout.value.rowCount);
if (props.freezeHeight) {
  frozenRowCount.value = lastUnfrozenRowCount;
}

watch(
  layout,
  nextLayout => {
    if (!props.freezeHeight) {
      lastUnfrozenRowCount = Math.max(1, nextLayout.rowCount);
    }
  },
  { flush: 'post' }
);

watch(
  () => props.freezeHeight,
  frozen => {
    frozenRowCount.value = frozen ? Math.max(1, lastUnfrozenRowCount) : null;
  },
  { flush: 'sync' }
);

const effectiveRowCount = computed(() =>
  Math.max(1, frozenRowCount.value ?? layout.value.rowCount)
);

const axisStyle = computed(() => {
  if (!props.compact) {
    return {
      height: `${LEGACY_AXIS_PADDING_PX * 2 + effectiveRowCount.value * LEGACY_ROW_HEIGHT_PX}px`,
    };
  }
  return {
    height: `${effectiveRowCount.value * COMPACT_ROW_HEIGHT_PX + COMPACT_AXIS_CHROME_PX}px`,
  };
});

const popoverItems = computed(() => {
  if (!popoverState.value.open) return [];
  if (popoverState.value.mode === 'all') {
    return projection.value.markers;
  }
  const activeCluster = layout.value.clusters.find(
    cluster => cluster.id === popoverState.value.sourceId
  );
  return activeCluster?.items ?? popoverState.value.clusterItems;
});

const popoverHeading = computed(() => {
  const count = popoverItems.value.length;
  if (popoverState.value.mode === 'all') {
    return `按键输入列表（${count}）`;
  }
  return `密集按键选择（${count}）`;
});

const popoverPositionStyle = computed(() => {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const maxWidth = 340;
  const left = Math.max(8, Math.min(popoverState.value.anchorLeft, Math.max(8, vw - maxWidth - 8)));
  const top = Math.max(8, Math.min(popoverState.value.anchorTop, Math.max(8, vh - 260)));
  return {
    left: `${left}px`,
    top: `${top}px`,
  };
});

const isPopoverOpen = computed(() => popoverState.value.open);
const markerCount = computed(() => projection.value.markers.length);

function resolveActiveTheme(triggerEl = popoverTriggerEl) {
  if (props.theme === 'dark' || props.theme === 'light') return props.theme;
  const fromTrigger = triggerEl?.closest?.('[data-theme]')?.getAttribute?.('data-theme');
  if (fromTrigger === 'dark' || fromTrigger === 'light') return fromTrigger;
  const fromTrack = trackRef.value?.closest?.('[data-theme]')?.getAttribute?.('data-theme');
  if (fromTrack === 'dark' || fromTrack === 'light') return fromTrack;
  const fromRoot = document.documentElement?.getAttribute?.('data-theme');
  return fromRoot === 'dark' ? 'dark' : 'light';
}

function syncPopoverTheme() {
  if (!popoverState.value.open) return;
  const nextTheme = resolveActiveTheme(popoverTriggerEl);
  if (popoverState.value.theme !== nextTheme) {
    popoverState.value = {
      ...popoverState.value,
      theme: nextTheme,
    };
  }
}

function stopThemeObserver() {
  themeObserver?.disconnect();
  themeObserver = null;
}

function startThemeObserver(triggerEl) {
  stopThemeObserver();
  if (typeof MutationObserver !== 'function') return;
  const targets = new Set();
  const addAncestors = node => {
    let cursor = node;
    while (cursor && cursor.nodeType === 1) {
      targets.add(cursor);
      cursor = cursor.parentElement;
    }
  };
  addAncestors(triggerEl);
  addAncestors(trackRef.value);
  if (document.body) targets.add(document.body);
  if (document.documentElement) targets.add(document.documentElement);
  themeObserver = new MutationObserver(() => {
    syncPopoverTheme();
  });
  for (const target of targets) {
    themeObserver.observe(target, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  }
}

watch(
  () => props.theme,
  () => {
    syncPopoverTheme();
  }
);

function computeAnchorCoords(triggerEl) {
  const rect = triggerEl?.getBoundingClientRect?.();
  if (!rect || (rect.width === 0 && rect.height === 0)) {
    return { anchorLeft: 24, anchorTop: 64 };
  }
  return {
    anchorLeft: Math.round(rect.left),
    anchorTop: Math.round(rect.bottom + 4),
  };
}

function openPopover({ mode, sourceId, clusterItems = [], triggerEl }) {
  popoverTriggerEl = triggerEl ?? null;
  const { anchorLeft, anchorTop } = computeAnchorCoords(triggerEl);
  popoverState.value = {
    open: true,
    mode,
    sourceId,
    clusterItems,
    anchorLeft,
    anchorTop,
    theme: resolveActiveTheme(triggerEl),
  };
  startThemeObserver(triggerEl);
  nextTick(() => {
    const firstSelected = popoverRef.value?.querySelector?.('.op-popover-item.selected');
    const firstItem = popoverRef.value?.querySelector?.('.op-popover-item');
    (firstSelected ?? firstItem ?? popoverCloseRef.value)?.focus?.();
  });
}

function openAllInputsPopover(triggerEl) {
  if (popoverState.value.open && popoverState.value.mode === 'all') {
    closePopover(true);
    return;
  }
  openPopover({
    mode: 'all',
    sourceId: 'all',
    triggerEl,
  });
}

function toggleClusterPopover(cluster, triggerEl) {
  if (popoverState.value.open && popoverState.value.sourceId === cluster.id) {
    closePopover(true);
    return;
  }
  openPopover({
    mode: 'cluster',
    sourceId: cluster.id,
    clusterItems: cluster.items,
    triggerEl,
  });
}

function closePopover(restoreFocus = false) {
  stopThemeObserver();
  if (!popoverState.value.open) return;
  const returnEl = popoverTriggerEl;
  popoverState.value = {
    ...popoverState.value,
    open: false,
    sourceId: '',
    clusterItems: [],
  };
  popoverTriggerEl = null;
  if (restoreFocus && returnEl?.focus) {
    nextTick(() => returnEl.focus());
  }
}

function selectPopoverItem(item) {
  if (item?.actionId) {
    emit('select-action', item.actionId);
  }
  closePopover(true);
}

function handleDocumentPointerDown(event) {
  if (!popoverState.value.open) return;
  const target = event.target;
  if (popoverRef.value?.contains?.(target)) return;
  if (popoverTriggerEl?.contains?.(target)) return;
  closePopover(false);
}

function handleWindowKeyDown(event) {
  if (event.key === 'Escape' && popoverState.value.open) {
    event.preventDefault();
    event.stopPropagation();
    closePopover(true);
  }
}

onMounted(async () => {
  await nextTick();
  measureTrack();
  if (trackRef.value && typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(measureTrack);
    resizeObserver.observe(trackRef.value);
  }
  document.addEventListener('pointerdown', handleDocumentPointerDown, true);
  window.addEventListener('keydown', handleWindowKeyDown, true);
  if (props.planningMode) return;
  void loadVerifiedCombatMechanicsPackage()
    .then(() => {
      mechanicsRevision.value += 1;
    })
    .catch(() => {
      mechanicsRevision.value += 1;
    });
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  stopThemeObserver();
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  window.removeEventListener('keydown', handleWindowKeyDown, true);
});

function measureTrack() {
  const element = trackRef.value;
  const width =
    element?.getBoundingClientRect?.().width ||
    element?.clientWidth ||
    DEFAULT_TRACK_WIDTH_PX;
  measuredTrackWidthPx.value = Math.max(1, width);
}

function isMouseKey(keyCode) {
  return keyCode === 'Mouse0' || keyCode === 'Mouse1';
}

function isShiftKey(keyCode) {
  return keyCode === 'ShiftLeft' || keyCode === 'ShiftRight';
}

function markerDisplayKeyLabel(marker) {
  if (!marker) return '';
  if (marker.command === 'plunging-attack') return 'Space+LMB';
  return marker.keyLabel || marker.displayLabel || '';
}

function isMouseMarker(marker) {
  return isMouseKey(marker?.keyCode);
}

function markerStyle(marker) {
  if (!props.compact) {
    return {
      left: `${(marker.startMs / Math.max(1, props.durationMs)) * 100}%`,
      top: `${LEGACY_AXIS_PADDING_PX + marker.rowIndex * LEGACY_ROW_HEIGHT_PX}px`,
      width: `${marker.widthPx}px`,
      '--hold-interval-width': `${marker.intervalWidthPx}px`,
    };
  }
  return {
    left: `${marker.hitLeftPx}px`,
    top: `${COMPACT_TOP_PADDING_PX + marker.rowIndex * COMPACT_ROW_HEIGHT_PX}px`,
    width: `${marker.hitWidthPx}px`,
    height: `${COMPACT_ROW_HEIGHT_PX}px`,
  };
}

function markerVisualStyle(entry) {
  return {
    left: `${entry.visualOffsetPx ?? 0}px`,
    width: `${entry.bodyWidthPx ?? entry.widthPx}px`,
  };
}

function clusterStyle(cluster) {
  return {
    left: `${cluster.hitLeftPx}px`,
    top: `${COMPACT_TOP_PADDING_PX + cluster.rowIndex * COMPACT_ROW_HEIGHT_PX}px`,
    width: `${cluster.hitWidthPx}px`,
    height: `${COMPACT_ROW_HEIGHT_PX}px`,
  };
}

function clusterTickStyle(cluster, tickLeftPx) {
  return {
    left: `${tickLeftPx}px`,
    top: `${COMPACT_TOP_PADDING_PX + cluster.rowIndex * COMPACT_ROW_HEIGHT_PX + 20}px`,
  };
}

function leaderMetrics(entry) {
  const effectiveTrackWidth = Math.max(1, props.trackWidthPx ?? measuredTrackWidthPx.value);
  const bodyRight = entry.leftPx + (entry.bodyWidthPx ?? entry.widthPx);
  const toX = Math.max(1, Math.min(effectiveTrackWidth, entry.anchorLeftPx));
  const fromX = Math.max(0, Math.min(bodyRight, toX - 1));
  return {
    fromX,
    toX,
    width: Math.max(1, toX - fromX),
  };
}

function leaderStyle(entry) {
  const { fromX, width } = leaderMetrics(entry);
  return {
    left: `${fromX}px`,
    width: `${width}px`,
    top: `${COMPACT_TOP_PADDING_PX + entry.rowIndex * COMPACT_ROW_HEIGHT_PX + 10}px`,
  };
}

function holdBarStyle(bar) {
  return {
    left: `${bar.leftPx}px`,
    width: `${bar.widthPx}px`,
    top: `${COMPACT_TOP_PADDING_PX + bar.rowIndex * COMPACT_ROW_HEIGHT_PX + bar.yOffsetPx}px`,
    height: `${bar.heightPx}px`,
  };
}

function holdCapStyle(bar) {
  return {
    height: `${bar.capHeightPx}px`,
    top: `${bar.heightPx - bar.capHeightPx}px`,
  };
}

function clusterHasSelected(cluster) {
  return Boolean(
    props.selectedActionId &&
      cluster.items.some(item => item.actionId === props.selectedActionId)
  );
}

const holdSourceByOperationId = computed(
  () => new Map(projection.value.markers.map(marker => [marker.id, marker.holdDurationSource || '']))
);

function holdBarSource(bar) {
  return holdSourceByOperationId.value.get(bar?.operationId) || '';
}

function holdDurationSourceLabel(source) {
  if (source === 'auto-full-charge') return '自动满蓄';
  if (source === 'declared') return '手动蓄力';
  if (source === 'trigger') return '按住触发';
  return '';
}

function markerTitle(marker) {
  const hasHoldSpan = marker.mode === 'hold' && marker.endMs != null && marker.endMs > marker.startMs;
  const sourceLabel = hasHoldSpan ? holdDurationSourceLabel(marker.holdDurationSource) : '';
  const holdSpanMs = hasHoldSpan ? formatMilliseconds(marker.endMs - marker.startMs) : null;
  const modeLabel = marker.mode === 'hold'
    ? (hasHoldSpan
      ? (sourceLabel ? `长按（${sourceLabel} ${holdSpanMs} ms）` : `长按（${holdSpanMs} ms）`)
      : '长按（持续时间未确认）')
    : '短按';
  const timeLabel = `${formatMilliseconds(marker.startMs)} ms`;
  const rangeLabel = hasHoldSpan
    ? ` - ${formatMilliseconds(marker.endMs)} ms`
    : '';
  const executionLabel =
    marker.executionStartMs != null &&
    Math.abs(Number(marker.executionStartMs) - Number(marker.startMs)) > 0.001
      ? `｜执行 ${formatMilliseconds(marker.executionStartMs)} ms`
      : '';
  return `${marker.actionName}｜${markerDisplayKeyLabel(marker)}｜${modeLabel}｜${timeLabel}${rangeLabel}${executionLabel}`;
}

function markerAriaLabel(marker) {
  const keySpeech =
    marker.command === 'plunging-attack'
      ? '跳劈 Space+LMB'
      : marker.keyCode === 'Mouse0'
        ? '鼠标左键 LMB'
        : marker.keyCode === 'Mouse1'
          ? '鼠标右键 RMB'
          : `按键 ${marker.keyLabel}`;
  const modeLabel = marker.mode === 'hold' ? '长按' : '短按';
  const startLabel = `${formatMilliseconds(marker.startMs)} ms`;
  const parts = [keySpeech, modeLabel, marker.actionName];
  if (marker.mode === 'hold') {
    if (marker.endMs != null && marker.endMs > marker.startMs) {
      const sourceLabel = holdDurationSourceLabel(marker.holdDurationSource);
      parts.push(`${startLabel} 至 ${formatMilliseconds(marker.endMs)} ms`);
      if (sourceLabel) parts.push(sourceLabel);
    } else {
      parts.push(startLabel, '持续时间未确认');
    }
  } else {
    parts.push(startLabel);
  }
  if (
    marker.executionStartMs != null &&
    Math.abs(Number(marker.executionStartMs) - Number(marker.startMs)) > 0.001
  ) {
    parts.push(`执行 ${formatMilliseconds(marker.executionStartMs)} ms`);
  }
  return parts.join('，');
}

function clusterTitle(cluster) {
  const range =
    cluster.endMs > cluster.startMs
      ? `${formatMilliseconds(cluster.startMs)} - ${formatMilliseconds(cluster.endMs)} ms`
      : `${formatMilliseconds(cluster.startMs)} ms`;
  const summary = cluster.singleKey
    ? `${cluster.keyLabel}${cluster.mode === 'hold' ? ' (Hold)' : ''} ×${cluster.count}`
    : `${cluster.count} 次输入`;
  return `密集按键（${summary}）｜${range}｜点击展开逐项选择`;
}

function clusterAriaLabel(cluster) {
  const range =
    cluster.endMs > cluster.startMs
      ? `${formatMilliseconds(cluster.startMs)} ms 至 ${formatMilliseconds(cluster.endMs)} ms`
      : `${formatMilliseconds(cluster.startMs)} ms`;
  return `密集按键簇，共 ${cluster.count} 次输入，${range}，点击或按 Enter 展开逐项选择`;
}

function formatPopoverTime(item) {
  const startText = `${formatMilliseconds(item.startMs)}ms`;
  if (item.mode === 'hold') {
    if (item.endMs != null && item.endMs > item.startMs) {
      const sourceLabel = holdDurationSourceLabel(item.holdDurationSource);
      return sourceLabel
        ? `${startText}–${formatMilliseconds(item.endMs)}ms（${sourceLabel}）`
        : `${startText}–${formatMilliseconds(item.endMs)}ms`;
    }
    return `${startText}（时长未确认）`;
  }
  if (
    item.executionStartMs != null &&
    Math.abs(Number(item.executionStartMs) - Number(item.startMs)) > 0.001
  ) {
    return `${startText} / 执行 ${formatMilliseconds(item.executionStartMs)}ms`;
  }
  return startText;
}

function selectMarker(marker) {
  if (marker.actionId) emit('select-action', marker.actionId);
}

function markerTone(command) {
  if (command === 'switch') return 'switch';
  if (command === 'joint-attack') return 'combo';
  if (command === 'kibo-skill' || command === 'kibo-summon') return 'kibo';
  if (command === 'skill' || command === 'ultimate') return 'ability';
  if (command === 'dodge' || command === 'perfect-parry' || command === 'plunging-attack') return 'tactical';
  return 'attack';
}

function formatMilliseconds(value) {
  return Number(Number(value).toFixed(3));
}

defineExpose({
  openAllInputsPopover,
  closePopover,
  isPopoverOpen,
  markerCount,
});
</script>

<style scoped>
.timeline-operation-track {
  position: relative;
  box-sizing: border-box;
  overflow: hidden;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
  --op-ink: var(--ink);
  --op-surface: var(--surface);
  --op-stroke: var(--muted);
}

.timeline-operation-hold-layer {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}

.timeline-operation-hold-bar {
  position: absolute;
  display: block;
  background: var(--muted);
  pointer-events: none;
}

.timeline-operation-hold-bar.selected {
  background: var(--mark);
}

.timeline-operation-hold-cap {
  position: absolute;
  right: 0;
  width: 1px;
  background: inherit;
  pointer-events: none;
}

.timeline-operation-cluster-tick {
  position: absolute;
  z-index: 1;
  width: 1px;
  height: 4px;
  background: var(--muted);
  pointer-events: none;
}

.timeline-operation-leader {
  position: absolute;
  z-index: 3;
  height: 1px;
  background: var(--muted);
  pointer-events: none;
}

.timeline-operation-leader.selected {
  background: var(--mark);
}

.timeline-operation-leader::after {
  position: absolute;
  top: -2px;
  right: 0;
  width: 1px;
  height: 5px;
  background: inherit;
  content: '';
}

.timeline-operation-marker {
  position: absolute;
  z-index: 2;
  min-width: 1px;
  box-sizing: border-box;
  color: var(--op-ink);
  cursor: pointer;
}

.timeline-operation-marker:not(.is-compact) {
  height: 18px;
  overflow: hidden;
  padding: 0 3px;
  border: 1px solid var(--key-border, var(--line-strong));
  border-radius: var(--r-btn);
  background: var(--key-surface, var(--surface));
  color: var(--ink);
  font: 600 10px/16px var(--f-mono);
  text-align: center;
  white-space: nowrap;
}

.timeline-operation-marker.is-compact {
  display: block;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  overflow: visible;
  text-align: left;
  outline: none;
}

.timeline-operation-marker[data-actor-slot='1'],
.timeline-operation-cluster[data-actor-slot='1'] {
  --actor-tone: var(--slot-a);
  --pet-tone: var(--kibo-1);
}
.timeline-operation-marker[data-actor-slot='2'],
.timeline-operation-cluster[data-actor-slot='2'] {
  --actor-tone: var(--slot-b);
  --pet-tone: var(--kibo-2);
}
.timeline-operation-marker[data-actor-slot='3'],
.timeline-operation-cluster[data-actor-slot='3'] {
  --actor-tone: var(--slot-c);
  --pet-tone: var(--kibo-3);
}
.command-switch,
.command-ability {
  --key-tone: var(--actor-tone, var(--muted));
}
.command-kibo {
  --key-tone: var(--pet-tone, var(--kibo-1));
}
.command-combo {
  --key-tone: var(--warn);
}
.command-tactical {
  --key-tone: var(--focus);
}

.timeline-operation-marker:not(.is-compact).command-switch,
.timeline-operation-marker:not(.is-compact).command-ability,
.timeline-operation-marker:not(.is-compact).command-kibo,
.timeline-operation-marker:not(.is-compact).command-combo,
.timeline-operation-marker:not(.is-compact).command-tactical {
  --key-surface: color-mix(in srgb, var(--key-tone) 12%, var(--surface));
  --key-border: color-mix(in srgb, var(--key-tone) 62%, var(--line));
}

.op-marker-visual {
  position: absolute;
  top: 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  pointer-events: none;
}

.op-marker-visual.is-mouse-visual {
  height: 16px;
}

.op-marker-visual.is-mouse-visual.is-dense {
  top: 3px;
  height: 14px;
}

.op-mouse-svg {
  display: block;
  overflow: visible;
}

.op-keycap {
  position: absolute;
  top: 2px;
  height: 16px;
  padding: 0;
  border: 1px solid var(--op-stroke);
  border-radius: 3px;
  background: var(--op-surface);
  color: var(--op-ink);
  font: 700 11px/14px var(--f-mono);
  text-align: center;
  white-space: nowrap;
}

.timeline-operation-marker.command-switch .op-keycap,
.timeline-operation-marker.command-ability .op-keycap,
.timeline-operation-marker.command-kibo .op-keycap,
.timeline-operation-marker.command-combo .op-keycap,
.timeline-operation-marker.command-tactical .op-keycap {
  box-shadow: inset 0 -2px 0 0 var(--key-tone);
}
.op-shift-svg,
.op-cluster-shift-svg {
  display: block;
  flex: 0 0 auto;
}

.op-keycap-label {
  display: block;
  line-height: 14px;
}

.op-keycap-hold-bar {
  position: absolute;
  bottom: 1px;
  left: 50%;
  width: 6px;
  height: 2px;
  border-radius: 0.5px;
  background: var(--op-ink);
  transform: translateX(-50%);
}

.timeline-operation-marker.is-compact:hover {
  --op-surface: var(--focus-soft);
}

.timeline-operation-marker.is-compact.selected {
  z-index: 3;
  --op-ink: var(--mark-deep);
  --op-surface: var(--mark-soft);
  --op-stroke: var(--mark);
}

.timeline-operation-marker.is-compact:focus-visible,
.timeline-operation-cluster:focus-visible {
  z-index: 4;
  outline: none;
  box-shadow:
    inset 0 2px 0 0 var(--focus),
    inset 0 -2px 0 0 var(--focus);
}

.timeline-operation-marker:not(.is-compact).hold span {
  display: block;
  width: max-content;
}

.timeline-operation-marker:not(.is-compact).has-hold-interval {
  overflow: visible;
  text-align: left;
}

.timeline-operation-marker:not(.is-compact).has-hold-interval::after {
  position: absolute;
  bottom: -3px;
  left: -1px;
  width: var(--hold-interval-width);
  height: 2px;
  background: var(--key-tone, var(--muted));
  content: '';
}

.timeline-operation-marker:not(.is-compact):hover {
  background: var(--wash);
}

.timeline-operation-marker:not(.is-compact).selected,
.timeline-operation-marker:not(.is-compact):focus-visible {
  z-index: 2;
  border-color: var(--mark);
  outline: 1px solid var(--mark);
  outline-offset: 1px;
  background: var(--mark-soft);
}

.timeline-operation-cluster {
  position: absolute;
  z-index: 3;
  display: block;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--op-ink);
  cursor: pointer;
  outline: none;
}

.timeline-operation-cluster:hover {
  --op-surface: var(--focus-soft);
}

.timeline-operation-cluster.has-selected,
.timeline-operation-cluster.is-open {
  z-index: 4;
  --op-ink: var(--mark-deep);
  --op-surface: var(--mark-soft);
  --op-stroke: var(--mark);
}

.op-cluster-pill {
  position: absolute;
  top: 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  height: 16px;
  padding: 0 3px;
  box-sizing: border-box;
  border: 1px solid var(--op-stroke);
  border-radius: 3px;
  background: var(--op-surface);
  color: var(--op-ink);
  font: 700 10px/14px var(--f-mono);
  white-space: nowrap;
  pointer-events: none;
}

.op-cluster-mouse-svg {
  display: block;
  flex: 0 0 auto;
}

.op-cluster-key,
.op-cluster-count {
  line-height: 14px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.timeline-operation-popover {
  position: fixed;
  z-index: 9500;
  width: min(340px, calc(100vw - 16px));
  max-height: min(320px, calc(100vh - 24px));
  display: flex;
  flex-direction: column;
  border: 1px solid var(--line-strong, #2a282542);
  border-radius: var(--r-card, 4px);
  background: var(--surface, #fffcf6);
  color: var(--ink, #2a2825);
  box-shadow: 0 10px 28px rgba(26, 24, 21, 0.22);
  font-family: var(--f-sans, sans-serif);
  --op-ink: var(--ink, #2a2825);
  --op-surface: var(--surface, #fffcf6);
  --op-stroke: var(--muted, #6b655c);
}

.timeline-operation-popover[data-theme='dark'] {
  --bg: #171614;
  --surface: #1f1d1a;
  --panel: #2a2723;
  --ink: #f3ede3;
  --body: #d8d0c3;
  --muted: #a39b8e;
  --line: #f3ede326;
  --line-strong: #f3ede340;
  --focus: #6cc7cf;
  --focus-soft: #1a2d2f;
  --mark: #ff7b73;
  --mark-deep: #ff8a82;
  --mark-soft: #3a201f;
  --op-ink: var(--ink);
  --op-surface: var(--surface);
  --op-stroke: var(--muted);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5);
}

.op-popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--line, #2a282529);
  background: var(--panel, #ece5d9);
}

.op-popover-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
}

.op-popover-close {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--r-btn, 3px);
  background: transparent;
  color: var(--muted);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}

.op-popover-close:hover {
  background: var(--focus-soft);
  color: var(--ink);
}

.op-popover-close:focus-visible {
  outline: none;
  border-color: var(--focus);
  box-shadow: inset 0 0 0 1px var(--focus);
}

.op-popover-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 5px 10px;
  border-bottom: 1px solid var(--line, #2a282529);
  background: color-mix(in srgb, var(--panel, #ece5d9) 55%, var(--surface, #fffcf6));
  font-size: 11px;
  color: var(--body, #4a4640);
}

.op-legend-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.op-popover-empty {
  padding: 14px 12px;
  font-size: 12px;
  color: var(--muted);
  text-align: center;
}

.op-popover-list {
  margin: 0;
  padding: 4px;
  list-style: none;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.op-popover-row {
  margin: 0;
  padding: 0;
}

.op-popover-item {
  width: 100%;
  min-height: 28px;
  display: grid;
  grid-template-columns: 52px 34px minmax(72px, auto) minmax(0, 1fr);
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border: 1px solid transparent;
  border-radius: var(--r-btn, 3px);
  background: transparent;
  color: var(--ink);
  font-size: 11.5px;
  text-align: left;
  cursor: pointer;
}

.op-popover-item:hover {
  background: var(--focus-soft);
}

.op-popover-item.selected {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
  --op-ink: var(--mark-deep);
  --op-surface: var(--mark-soft);
  --op-stroke: var(--mark);
}

.op-popover-item:focus-visible {
  outline: none;
  box-shadow:
    inset 0 2px 0 0 var(--focus),
    inset 0 -2px 0 0 var(--focus);
}

.op-popover-key-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font: 700 11px/14px var(--f-mono, monospace);
}

.op-popover-mode {
  font-size: 10.5px;
  color: var(--muted);
  white-space: nowrap;
}

.op-popover-item.selected .op-popover-mode {
  color: var(--mark-deep);
}

.op-popover-mode.is-hold {
  font-weight: 700;
}

.op-popover-time {
  font: 600 10.5px/14px var(--f-mono, monospace);
  color: var(--muted);
  white-space: nowrap;
}

.op-popover-item.selected .op-popover-time {
  color: var(--mark-deep);
}

.op-popover-action {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
</style>
