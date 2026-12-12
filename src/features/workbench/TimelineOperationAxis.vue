<template>
  <div
    ref="trackRef"
    class="timeline-operation-track"
    :style="axisStyle"
    :data-row-count="layout.rowCount"
    :data-projection-status="projection.status"
    data-testid="workbench-timeline-operation-axis"
  >
    <button
      v-for="marker in layout.markers"
      :key="marker.id"
      class="timeline-operation-marker"
      :class="[
        `command-${markerTone(marker.command)}`,
        {
          hold: marker.mode === 'hold',
          'has-hold-interval': marker.mode === 'hold' && marker.intervalWidthPx > 0,
          selected: marker.actionId === selectedActionId,
        },
      ]"
      :style="markerStyle(marker)"
      :title="markerTitle(marker)"
      :data-operation-id="marker.id"
      :data-action-id="planningMode ? undefined : marker.actionId"
      :data-input-action-id="marker.actionId"
      :data-related-action-ids="marker.relatedActionIds.join(',')"
      :data-command="marker.command"
      :data-actor-slot="marker.actorSlot ?? undefined"
      :aria-pressed="marker.actionId === selectedActionId"
      :data-mode="marker.mode"
      :data-start-ms="marker.startMs"
      :data-end-ms="marker.endMs ?? ''"
      :data-execution-start-ms="marker.executionStartMs ?? marker.startMs"
      :data-interval-width-px="marker.intervalWidthPx"
      :data-row-index="marker.rowIndex"
      :data-source-status="marker.status"
      data-testid="workbench-timeline-operation-marker"
      type="button"
      @click.stop="selectMarker(marker)"
    >
      <span>{{ marker.displayLabel }}</span>
    </button>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  getVerifiedCombatActionInputMapping,
  loadVerifiedCombatMechanicsPackage,
} from '../../data/verifiedCombatMechanicsPackage';
import {
  layoutTimelineOperationMarkers,
  projectTimelineOperationInputs,
} from '../../simulation/projection/projectTimelineOperationInputs';

const ROW_HEIGHT_PX = 22;
const AXIS_PADDING_PX = 2;
const DEFAULT_TRACK_WIDTH_PX = 900;

const props = defineProps({
  planningMode: Boolean,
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
const measuredTrackWidthPx = ref(DEFAULT_TRACK_WIDTH_PX);
const mechanicsRevision = ref(0);
let resizeObserver = null;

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
const layout = computed(() =>
  layoutTimelineOperationMarkers(projection.value.markers, {
    durationMs: props.durationMs,
    trackWidthPx: props.trackWidthPx ?? measuredTrackWidthPx.value,
    pressWidthPx: 28,
    holdLabelMinWidthPx: 70,
  })
);
const axisStyle = computed(() => ({
  height: `${AXIS_PADDING_PX * 2 + layout.value.rowCount * ROW_HEIGHT_PX}px`,
}));

onMounted(async () => {
  await nextTick();
  measureTrack();
  if (trackRef.value && typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(measureTrack);
    resizeObserver.observe(trackRef.value);
  }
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
});

function measureTrack() {
  const element = trackRef.value;
  const width =
    element?.getBoundingClientRect?.().width ||
    element?.clientWidth ||
    DEFAULT_TRACK_WIDTH_PX;
  measuredTrackWidthPx.value = Math.max(1, width);
}

function markerStyle(marker) {
  return {
    left: `${(marker.startMs / Math.max(1, props.durationMs)) * 100}%`,
    top: `${AXIS_PADDING_PX + marker.rowIndex * ROW_HEIGHT_PX}px`,
    width: `${marker.widthPx}px`,
    '--hold-interval-width': `${marker.intervalWidthPx}px`,
  };
}

function markerTitle(marker) {
  const modeLabel = marker.mode === 'hold' ? '长按' : '短按';
  const timeLabel = `${formatMilliseconds(marker.startMs)} ms`;
  const rangeLabel =
    marker.mode === 'hold' && marker.endMs != null
      ? ` - ${formatMilliseconds(marker.endMs)} ms`
      : '';
  const executionLabel =
    marker.executionStartMs != null &&
    Math.abs(Number(marker.executionStartMs) - Number(marker.startMs)) > 0.001
      ? `｜执行 ${formatMilliseconds(marker.executionStartMs)} ms`
      : '';
  return `${marker.actionName}｜${marker.keyLabel}｜${modeLabel}｜${timeLabel}${rangeLabel}${executionLabel}`;
}

function selectMarker(marker) {
  if (marker.actionId) emit('select-action', marker.actionId);
}

function markerTone(command) {
  if (command === 'switch') return 'switch';
  if (command === 'joint-attack') return 'combo';
  if (command === 'kibo-skill' || command === 'kibo-summon') return 'kibo';
  if (command === 'skill' || command === 'ultimate') return 'ability';
  return 'attack';
}

function formatMilliseconds(value) {
  return Number(Number(value).toFixed(3));
}
</script>

<style scoped>
.timeline-operation-track {
  position: relative;
  box-sizing: border-box;
  overflow: hidden;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}

.timeline-operation-marker {
  position: absolute;
  z-index: 1;
  height: 18px;
  min-width: 1px;
  overflow: hidden;
  padding: 0 3px;
  border: 1px solid var(--key-border, var(--line-strong));
  border-radius: var(--r-btn);
  background: var(--key-surface, var(--surface));
  color: var(--ink);
  font: 600 10px/16px var(--f-mono);
  text-align: center;
  white-space: nowrap;
  cursor: pointer;
}

.timeline-operation-marker[data-actor-slot='1'] { --actor-tone: var(--slot-a); --pet-tone: var(--kibo-1); }
.timeline-operation-marker[data-actor-slot='2'] { --actor-tone: var(--slot-b); --pet-tone: var(--kibo-2); }
.timeline-operation-marker[data-actor-slot='3'] { --actor-tone: var(--slot-c); --pet-tone: var(--kibo-3); }
.command-switch, .command-ability { --key-tone: var(--actor-tone, var(--muted)); }
.command-kibo { --key-tone: var(--pet-tone, var(--kibo-1)); }
.command-combo { --key-tone: var(--warn); }

.command-switch, .command-ability, .command-kibo, .command-combo {
  --key-surface: color-mix(in srgb, var(--key-tone) 12%, var(--surface));
  --key-border: color-mix(in srgb, var(--key-tone) 62%, var(--line));
}

.timeline-operation-marker.hold span {
  display: block;
  width: max-content;
}

.timeline-operation-marker.has-hold-interval {
  overflow: visible;
  text-align: left;
}

.timeline-operation-marker.has-hold-interval::after {
  position: absolute;
  bottom: -3px;
  left: -1px;
  width: var(--hold-interval-width);
  height: 2px;
  background: var(--key-tone, var(--muted));
  content: '';
}

.timeline-operation-marker:hover {
  background: var(--wash);
}

.timeline-operation-marker.selected,
.timeline-operation-marker:focus-visible {
  z-index: 2;
  border-color: var(--mark);
  outline: 1px solid var(--mark);
  outline-offset: 1px;
  background: var(--mark-soft);
}
</style>
