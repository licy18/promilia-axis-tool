<template>
  <section
    class="cn-damage-composition"
    :class="[`is-${variant}`]"
    :data-theme="theme"
    data-testid="cn-damage-composition"
    aria-label="实扣构成"
  >
    <header class="comp-header">
      <div class="comp-title-group">
        <h4 class="comp-heading">实扣构成</h4>
        <span
          v-if="updating"
          class="comp-status-pill"
          data-testid="cn-comp-status"
        >更新中…</span>
        <span
          v-else-if="stale"
          class="comp-status-pill"
          data-testid="cn-comp-status"
        >旧结果</span>
      </div>

      <div
        v-if="actorOptions.length > 0"
        class="comp-actor-chips"
        role="group"
        aria-label="实扣构成归属筛选"
        data-testid="cn-comp-actor-chips"
      >
        <button
          v-for="opt in actorOptions"
          :key="opt.id ?? '__team__'"
          type="button"
          class="comp-chip"
          :class="{
            'is-team': opt.id == null,
            'is-active': selectedActorId === opt.id,
          }"
          :aria-pressed="selectedActorId === opt.id"
          :data-actor-id="opt.id ?? 'team'"
          :data-cn-tooltip="opt.id != null ? opt.label : undefined"
          data-testid="cn-comp-actor-chip"
          @click="selectActor(opt.id)"
        >
          <span class="comp-chip-label">{{ opt.label }}</span>
        </button>
      </div>
    </header>

    <p v-if="emptyReason" class="comp-empty" data-testid="cn-comp-empty">
      {{ emptyReason }}
    </p>

    <div v-else class="comp-charts" data-testid="cn-comp-charts">
      <!-- Chart 1: Damage Mode -->
      <div class="comp-block" data-testid="cn-comp-modes">
        <div class="comp-block-head">
          <span class="comp-block-title">伤害形态</span>
          <span class="comp-total mono" data-testid="cn-comp-total">
            合计 {{ formatInt(composition.totalDamage) }}
          </span>
        </div>

        <div
          class="comp-bar"
          role="img"
          :aria-label="modeBarAriaLabel"
          data-testid="cn-comp-mode-bar"
        >
          <span
            v-for="row in positiveModeRows"
            :key="row.key"
            class="comp-bar-seg"
            :style="barSegmentStyle(row, modeColorVar(row.key))"
            :data-mode-key="row.key"
            :data-cn-tooltip="segmentTooltip(row)"
            data-testid="cn-comp-mode-seg"
          />
        </div>

        <ul class="comp-legend" data-testid="cn-comp-mode-legend">
          <li
            v-for="row in modeRows"
            :key="row.key"
            class="comp-legend-row"
            :data-mode-key="row.key"
            data-testid="cn-comp-mode-row"
          >
            <i class="comp-dot" :style="{ backgroundColor: modeColorVar(row.key) }" aria-hidden="true" />
            <span class="comp-row-name">{{ row.label }}</span>
            <span class="comp-row-share mono">{{ formatShare(row.share, row.damage) }}</span>
            <span class="comp-row-dmg mono">{{ formatInt(row.damage) }}</span>
          </li>
        </ul>
      </div>

      <!-- Chart 2: Element -->
      <div class="comp-block" data-testid="cn-comp-elements">
        <div class="comp-block-head">
          <span class="comp-block-title">元素属性</span>
        </div>

        <div
          class="comp-bar"
          role="img"
          :aria-label="elementBarAriaLabel"
          data-testid="cn-comp-element-bar"
        >
          <span
            v-for="row in positiveElementRows"
            :key="row.key"
            class="comp-bar-seg"
            :style="barSegmentStyle(row, elementColorVar(row.key))"
            :data-element-key="row.key"
            :data-cn-tooltip="segmentTooltip(row)"
            data-testid="cn-comp-element-seg"
          />
        </div>

        <ul class="comp-legend" data-testid="cn-comp-element-legend">
          <li
            v-for="row in visibleElementRows"
            :key="row.key"
            class="comp-legend-row"
            :data-element-key="row.key"
            data-testid="cn-comp-element-row"
          >
            <i class="comp-dot" :style="{ backgroundColor: elementColorVar(row.key) }" aria-hidden="true" />
            <span class="comp-row-name">{{ row.label }}</span>
            <span class="comp-row-share mono">{{ formatShare(row.share, row.damage) }}</span>
            <span class="comp-row-dmg mono">{{ formatInt(row.damage) }}</span>
          </li>
        </ul>

        <button
          v-if="hasHiddenElements"
          type="button"
          class="comp-expand-btn"
          :aria-expanded="elementsExpanded"
          data-testid="cn-comp-element-expand"
          @click="elementsExpanded = !elementsExpanded"
        >
          {{ elementsExpanded ? '收起元素明细' : `展开全部 ${elementRows.length} 项` }}
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { getCnHitIndex, projectCnDamageComposition } from '../../simulation/projection/cnHitProvenanceProjection';
import { formatInt } from './cnDisplayFormat';

const props = defineProps({
  report: { type: Object, default: null },
  reportRevision: { type: [String, Number], default: '' },
  theme: { type: String, default: 'light' },
  variant: { type: String, default: 'sidebar' },
  stale: { type: Boolean, default: false },
  updating: { type: Boolean, default: false },
});

const selectedActorId = ref(null);
const elementsExpanded = ref(false);
const fallbackRevisions = new WeakMap();
let fallbackRevisionSeq = 0;

const effectiveRevision = computed(() => {
  if (props.reportRevision !== '' && props.reportRevision != null) return props.reportRevision;
  if (!props.report) return 'comp-rev-none';
  let assigned = fallbackRevisions.get(props.report);
  if (!assigned) {
    assigned = `comp-rev-${++fallbackRevisionSeq}`;
    fallbackRevisions.set(props.report, assigned);
  }
  return assigned;
});

const hitIndex = computed(() => (
  props.report ? getCnHitIndex(props.report, effectiveRevision.value) : null
));

const teamComposition = computed(() => (
  hitIndex.value ? projectCnDamageComposition(hitIndex.value, { actorId: null }) : null
));

const actorOptions = computed(() => teamComposition.value?.actorOptions ?? []);

watch(
  [effectiveRevision, actorOptions],
  ([, options]) => {
    if (selectedActorId.value == null) return;
    if (!options.some(opt => opt.id === selectedActorId.value)) {
      selectedActorId.value = null;
    }
  },
);

watch(selectedActorId, () => {
  elementsExpanded.value = false;
});

const composition = computed(() => {
  if (!hitIndex.value) return null;
  return projectCnDamageComposition(hitIndex.value, { actorId: selectedActorId.value });
});

const modeRows = computed(() => composition.value?.byDamageMode ?? []);
const elementRows = computed(() => composition.value?.byElement ?? []);
const positiveModeRows = computed(() => modeRows.value.filter(row => row.damage > 0 && row.share > 0));
const positiveElementRows = computed(() => elementRows.value.filter(row => row.damage > 0 && row.share > 0));

const SIDEBAR_ELEMENT_LIMIT = 4;
const hasHiddenElements = computed(() => (
  props.variant === 'sidebar' && elementRows.value.length > SIDEBAR_ELEMENT_LIMIT
));
const visibleElementRows = computed(() => (
  hasHiddenElements.value && !elementsExpanded.value
    ? elementRows.value.slice(0, SIDEBAR_ELEMENT_LIMIT)
    : elementRows.value
));

const emptyReason = computed(() => {
  const c = composition.value;
  if (!c) return '暂无明细';
  if (c.hitCount === 0 && c.unavailableHitCount > 0) return '暂无明细';
  if (c.totalDamage <= 0) return '暂无实扣伤害';
  return '';
});

function selectActor(actorId) {
  selectedActorId.value = actorId ?? null;
}

const MODE_COLOR_MAP = {
  direct: 'var(--sec01)',
  overdrive: 'var(--cn-special)',
  real: 'var(--warn)',
  other: 'var(--muted)',
};

const ELEMENT_COLOR_MAP = {
  wind: 'var(--el-wind)',
  light: 'var(--el-light)',
  fire: 'var(--el-fire)',
  water: 'var(--el-water)',
  wood: 'var(--el-wood)',
  thunder: 'var(--el-thunder)',
  ice: 'var(--el-ice)',
  earth: 'var(--el-earth)',
  dark: 'var(--el-dark)',
  physical: 'var(--env)',
  wu: 'var(--el-wu)',
  unknown: 'var(--muted)',
};

function modeColorVar(key) {
  return MODE_COLOR_MAP[key] ?? 'var(--muted)';
}

function elementColorVar(key) {
  return ELEMENT_COLOR_MAP[key] ?? 'var(--muted)';
}

function formatShare(share, damage) {
  if (!Number.isFinite(share) || share <= 0) return '0.0%';
  if (damage > 0 && share < 0.001) return '<0.1%';
  return `${(share * 100).toFixed(1)}%`;
}

function barSegmentStyle(row, colorVar) {
  return {
    flexGrow: String(row.share),
    backgroundColor: colorVar,
  };
}

function segmentTooltip(row) {
  return `${row.label} · ${formatShare(row.share, row.damage)} · 实扣 ${formatInt(row.damage)}（${row.hitCount} 笔）`;
}

const modeBarAriaLabel = computed(() => (
  `伤害形态占比：${modeRows.value.map(r => `${r.label} ${formatShare(r.share, r.damage)}`).join('，')}`
));

const elementBarAriaLabel = computed(() => (
  `元素属性占比：${elementRows.value.map(r => `${r.label} ${formatShare(r.share, r.damage)}`).join('，')}`
));
</script>

<style scoped>
.cn-damage-composition {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.cn-damage-composition.is-report {
  container-name: cn-comp-report;
  container-type: inline-size;
  padding: 2px 0 6px;
  border-bottom: 1px solid var(--line);
}

.cn-damage-composition.is-sidebar {
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}

.comp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 26px;
}

.comp-title-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.comp-heading {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
}

.comp-status-pill {
  font-size: 11px;
  line-height: 16px;
  padding: 0 5px;
  border-radius: 3px;
  border: 1px solid var(--line-field);
  background: var(--panel);
  color: var(--muted);
  white-space: nowrap;
}

.comp-actor-chips {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-width: 0;
}

.comp-chip {
  height: 26px;
  width: 64px;
  padding: 0 6px;
  border: 1px solid var(--muted);
  border-radius: 3px;
  background: var(--surface);
  color: var(--body);
  font-family: var(--f-sans);
  font-size: 12px;
  line-height: 24px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-sizing: border-box;
  transition: background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out;
}

.comp-chip.is-team {
  width: auto;
  min-width: 42px;
  padding: 0 8px;
}

.comp-chip-label {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.comp-chip:hover:not(.is-active) {
  background: var(--panel);
}

.comp-chip.is-active {
  background: var(--sel);
  border-color: var(--sel);
  color: var(--on-sel);
  font-weight: 600;
}

.comp-chip:focus-visible,
.comp-expand-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.comp-empty {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 20px;
  color: var(--muted);
}

.comp-charts {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 8px;
  min-width: 0;
}

.cn-damage-composition.is-report .comp-charts {
  row-gap: 10px;
}

@container cn-comp-report (min-width: 688px) {
  .comp-charts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 20px;
    row-gap: 8px;
    align-items: start;
  }
}

.comp-block {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.comp-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 18px;
  line-height: 18px;
}

.comp-block-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--body);
}

.comp-total {
  font-size: 12px;
  color: var(--body);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.comp-bar {
  display: flex;
  align-items: stretch;
  gap: 1px;
  height: 10px;
  margin: 4px 0;
  border-radius: 3px;
  overflow: hidden;
  background: var(--surface);
}

.comp-bar-seg {
  flex-basis: 0;
  flex-shrink: 1;
  min-width: 0;
  height: 100%;
}

.comp-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
}

.comp-legend-row {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) 60px 116px;
  column-gap: 6px;
  align-items: center;
  height: 20px;
  line-height: 20px;
  font-size: 12px;
}

.comp-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.comp-row-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--body);
}

.comp-row-share {
  text-align: right;
  color: var(--body);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.comp-row-dmg {
  text-align: right;
  color: var(--ink);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.comp-expand-btn {
  align-self: flex-start;
  height: 24px;
  margin-top: 2px;
  padding: 0 8px;
  border: 1px solid var(--line-field);
  border-radius: 3px;
  background: var(--surface);
  color: var(--body);
  font-family: var(--f-sans);
  font-size: 11.5px;
  line-height: 22px;
  cursor: pointer;
}

.comp-expand-btn:hover {
  background: var(--panel);
  color: var(--ink);
}

.mono {
  font-family: var(--f-mono);
}
</style>
