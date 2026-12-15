<template>
  <section class="cn-multiplier-trace" data-testid="cn-multiplier-trace">
    <div v-if="!resolvedSelection || !effectiveReport" class="trace-empty">当前命中未携带乘区拆解 trace。</div>
    <CnHitDamageLedger
      v-else
      :report="effectiveReport"
      :report-revision="reportRevision"
      :selection="resolvedSelection"
      :theme="theme"
      :origin="origin"
      :actors="actors"
      :actions="actions"
      :show-back-button="false"
      :show-graph-button="showGraphButton"
      @open-graph="emit('open-graph', $event)"
      @locate-source="emit('locate-source', $event)"
    />
  </section>
</template>

<script setup>
import { computed } from 'vue';
import CnHitDamageLedger from './CnHitDamageLedger.vue';

const props = defineProps({
  hit: { type: Object, default: null },
  attributionHit: { type: Object, default: null },
  report: { type: Object, default: null },
  reportRevision: { type: [String, Number], default: '' },
  selection: { type: Object, default: null },
  theme: { type: String, default: 'light' },
  origin: { type: String, default: 'report' },
  actors: { type: Array, default: () => [] },
  actions: { type: Array, default: () => [] },
  showGraphButton: { type: Boolean, default: false },
});

const emit = defineEmits(['open-graph', 'locate-source']);

const effectiveReport = computed(() => {
  if (props.report) return props.report;
  if (!props.hit) return null;
  const hitKey = props.hit.hitKey ?? 'standalone-hit';
  const snapshot = {
    trackKey: 'enemyHpDamage',
    ...props.hit,
    hitKey,
  };
  return {
    snapshots: [snapshot],
    deltas: Number.isFinite(props.hit.delta)
      ? [{ trackKey: 'enemyHpDamage', hitKey, delta: props.hit.delta, timeMs: props.hit.timeMs ?? 0 }]
      : [],
    damageAttribution: props.attributionHit
      ? { hits: [{ ...props.attributionHit, hitKey }] }
      : null,
  };
});

const resolvedSelection = computed(() => {
  if (props.selection?.hitKey != null) return props.selection;
  if (!props.hit) return null;
  const hitKey = props.hit.hitKey ?? 'standalone-hit';
  const snaps = effectiveReport.value?.snapshots ?? [];
  const exactIndex = snaps.indexOf(props.hit);
  const fallbackIndex = exactIndex >= 0
    ? exactIndex
    : snaps.findIndex(s => s?.trackKey === 'enemyHpDamage' && s?.hitKey === hitKey);
  if (fallbackIndex < 0) return null;
  const snap = snaps[fallbackIndex];
  return {
    ...(props.reportRevision !== '' && props.reportRevision != null ? { reportRevision: props.reportRevision } : {}),
    trackKey: 'enemyHpDamage',
    hitKey: snap.hitKey,
    targetId: snap.targetId ?? null,
    snapshotIndex: fallbackIndex,
  };
});
</script>

<style scoped>
.cn-multiplier-trace {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.trace-empty {
  padding: 10px;
  border: 1px dashed var(--line);
  border-radius: var(--r-btn);
  color: var(--muted);
  font-size: 12px;
}
</style>
