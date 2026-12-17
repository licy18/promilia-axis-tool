<template>
  <aside
    class="cn-right-analysis-panel"
    :data-theme="theme"
    :data-report-status="reportStatus"
    aria-label="实时伤害分析"
    data-testid="cn-right-analysis-panel"
  >
    <div ref="stickyHeaderEl" class="panel-sticky-chrome" data-testid="cn-analysis-sticky-header">
      <header class="panel-header">
        <div class="panel-title-wrap">
          <span class="panel-accent-bar" aria-hidden="true" />
          <h3>实时伤害分析</h3>
          <button
            v-if="isPartialMode"
            type="button"
            class="panel-partial-pill"
            data-cn-tooltip="存在未生效动作，点击定位待修正动作（仅展示部分结算覆盖，完整战报已锁定）"
            data-testid="cn-analysis-partial"
            @click="emit('focus-diagnostic')"
          >
            部分结算 · {{ partialDiagnosticCount }} 项待修正
          </button>
          <span
            v-else-if="loading && report"
            class="panel-updating-pill"
            role="status"
            data-cn-tooltip="正在重算最新结果，当前保留上次结算分析"
            data-testid="cn-analysis-updating"
          >
            <i class="updating-dot" aria-hidden="true" />
            更新中…
          </span>
          <span
            v-else-if="stale && report"
            class="panel-stale-pill"
            role="status"
            data-cn-tooltip="轴已改动，当前展示上次结算结果；点击「立即计算」或按 Ctrl+Enter 更新"
            data-testid="cn-analysis-stale"
          >
            旧结果 · 待重算
          </span>
        </div>
        <button
          type="button"
          class="panel-open-report-btn"
          :disabled="!report || isPartialMode || formalLocked"
          :data-cn-tooltip="isPartialMode ? '当前存在待修正动作（部分结算），修正全部冲突后可查看完整战报' : formalLocked ? '拖动实时预览中，松手后再查看完整战报' : undefined"
          data-testid="cn-analysis-open-report"
          @click="emit('open-report', { lens })"
        >
          展开完整战报 ↗
        </button>
      </header>

      <div v-if="report && !isPartialMode" class="donut-toolbar">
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
            出伤口径 aDPS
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
            贡献口径 rDPS
          </button>
        </div>

        <span
          v-if="!hasAttribution"
          class="donut-pending-badge"
          data-testid="cn-rdps-disabled-hint"
        >{{ report?.kind === 'cn-edit-fast-report' ? '极速校准 · 展开完整战报可补算归因' : '贡献口径待核心接入' }}</span>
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
    </div>

    <div v-if="loading && !report && !isPartialMode" class="panel-skeleton" role="status" data-testid="cn-analysis-loading">
      <div class="skeleton-bar" />
      <div class="skeleton-bar is-short" />
      <span>正在实时结算分析...</span>
    </div>

    <div v-else-if="!report && !isPartialMode" class="panel-empty" data-testid="cn-analysis-empty">
      <strong>暂无结算报告</strong>
      <p>在时间轴排入动作并触发结算后，将实时展示 aDPS / rDPS 贡献归因与命中拆解。</p>
    </div>

    <div v-else class="panel-body">
      <section v-if="report && !isPartialMode" class="panel-section">
        <CnDamageDonutPanel
          v-model:lens="lens"
          :report="report"
          :theme="theme"
          :actors="actors"
          :active-provider-key="linkedProviderKey"
          :show-toolbar="false"
          size="compact"
        />
      </section>

      <section
        ref="detailSectionEl"
        class="panel-section is-detail"
        :class="{ 'is-focus-flash': detailFocusPulse }"
        :style="{ scrollMarginTop: `${stickyHeaderHeightPx + 8}px` }"
      >
        <CnSelectionDamageDetail
          :report="isPartialMode ? null : report"
          :report-revision="reportRevision"
          :edit-overlay="isPartialMode ? editOverlay : null"
          :partial="isPartialMode"
          :hit-upgrading="hitUpgrading"
          :auto-calc="autoCalc"
          :action-diagnostics-by-id="actionDiagnosticsById"
          :theme="theme"
          :stale="stale"
          :updating="Boolean(loading && report)"
          :focus-item="focusItem"
          :selected-action-id="selectedActionId"
          :actors="actors"
          :actions="actions"
          :first-lethal="isPartialMode ? null : firstLethal"
          :clock-basis="clockBasis"
          :readonly="readonly"
          :charge-edit-disabled="chargeEditDisabled"
          :baseline="baseline"
          :baselines-by-character="baselinesByCharacter"
          @select-action="emit('select-action', $event)"
          @update:focus-item="emit('update:focusItem', $event)"
          @clear-focus="emit('clear-focus')"
          @open-graph="emit('open-graph', $event)"
          @locate-source="emit('locate-source', $event)"
          @update-action-charge="emit('update-action-charge', $event)"
        >
          <template #composition>
            <CnDamageCompositionChart
              v-if="report && !isPartialMode"
              :report="report"
              :report-revision="reportRevision"
              :theme="theme"
              :stale="stale"
              :updating="Boolean(loading && report)"
              variant="sidebar"
            />
          </template>
        </CnSelectionDamageDetail>
      </section>
    </div>
  </aside>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import CnDamageCompositionChart from './CnDamageCompositionChart.vue';
import CnDamageDonutPanel from './CnDamageDonutPanel.vue';
import CnSelectionDamageDetail from './CnSelectionDamageDetail.vue';
import { formatInt } from './cnDisplayFormat';

const props = defineProps({
  report: { type: Object, default: null },
  reportRevision: { type: [String, Number], default: '' },
  editOverlay: { type: Object, default: null },
  partial: { type: Boolean, default: false },
  formalLocked: { type: Boolean, default: false },
  hitUpgrading: { type: Boolean, default: false },
  autoCalc: { type: Boolean, default: false },
  actionDiagnosticsById: { type: [Object, Map], default: null },
  theme: { type: String, default: 'light' },
  selectedActionId: { type: String, default: null },
  focusItem: { type: Object, default: null },
  playheadMs: { type: Number, default: 0 },
  critMode: { type: Number, default: 2 },
  loading: { type: Boolean, default: false },
  stale: { type: Boolean, default: false },
  actors: { type: Array, default: () => [] },
  actions: { type: Array, default: () => [] },
  firstLethal: { type: Object, default: null },
  clockBasis: { type: String, default: 'elapsed' },
  readonly: { type: Boolean, default: false },
  chargeEditDisabled: { type: Boolean, default: false },
  baseline: { type: Object, default: null },
  baselinesByCharacter: { type: Object, default: () => ({}) },
});

const emit = defineEmits([
  'open-report',
  'select-action',
  'focus-diagnostic',
  'seek-ms',
  'update:focusItem',
  'clear-focus',
  'open-graph',
  'locate-source',
  'update-action-charge',
]);

const lens = ref('attribution');
const stickyHeaderEl = ref(null);
const detailSectionEl = ref(null);
const detailFocusPulse = ref(false);
const stickyHeaderHeightPx = ref(88);
let focusPulseTimer = null;

function findNearestScrollContainer(el) {
  let node = el?.parentElement ?? null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const ov = window.getComputedStyle(node).overflowY;
      if ((ov === 'auto' || ov === 'scroll' || ov === 'overlay') && node.scrollHeight > node.clientHeight + 1) {
        return node;
      }
    }
    node = node.parentElement;
  }
  return null;
}

function alignDetailBelowStickyHeader() {
  const el = detailSectionEl.value;
  if (!el) return;
  const stickyH = Math.ceil(
    stickyHeaderEl.value?.getBoundingClientRect?.().height ||
    stickyHeaderEl.value?.offsetHeight ||
    stickyHeaderHeightPx.value ||
    88,
  );
  if (stickyH > 0) stickyHeaderHeightPx.value = stickyH;
  const scroller = findNearestScrollContainer(el);
  if (scroller) {
    const scrollerRect = scroller.getBoundingClientRect();
    const detailRect = el.getBoundingClientRect();
    const targetTop = scroller.scrollTop + (detailRect.top - scrollerRect.top) - stickyH - 8;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = Math.max(0, Math.min(maxScroll, Math.round(targetTop)));
  } else if (typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ block: 'start', behavior: 'auto' });
  }
}

const isPartialMode = computed(() => Boolean(props.partial && props.editOverlay?.kind === 'cn-edit-overlay'));
const partialDiagnosticCount = computed(() => {
  const list = Array.isArray(props.editOverlay?.diagnostics) ? props.editOverlay.diagnostics : [];
  if (list.length > 0) return list.length;
  const rej = Array.isArray(props.editOverlay?.rejectedIds) ? props.editOverlay.rejectedIds.length : 0;
  const unc = Array.isArray(props.editOverlay?.uncertainIds) ? props.editOverlay.uncertainIds.length : 0;
  return Math.max(1, rej + unc);
});

const reportStatus = computed(() => {
  if (props.loading) return (props.report || isPartialMode.value) ? 'updating' : 'loading';
  if (isPartialMode.value) return 'partial';
  if (!props.report) return 'empty';
  if (props.stale) return 'stale';
  return 'ready';
});

const attribution = computed(() => props.report?.damageAttribution ?? null);
const hasAttribution = computed(() => Boolean(attribution.value?.byProvider?.length));
const effectiveLens = computed(() => (!hasAttribution.value ? 'source' : lens.value === 'source' ? 'source' : 'attribution'));
const conservation = computed(() => attribution.value?.conservation ?? null);

function selectLens(targetLens) {
  if (targetLens === 'attribution' && !hasAttribution.value) return;
  lens.value = targetLens;
}

watch(
  [() => props.focusItem, () => props.selectedActionId],
  ([nextFocus, nextAction], [prevFocus, prevAction]) => {
    const hasSelection = Boolean(nextFocus || nextAction);
    const changed = nextFocus?.kind !== prevFocus?.kind ||
      nextFocus?.id !== prevFocus?.id ||
      nextAction !== prevAction;
    if (!hasSelection || !changed) return;
    detailFocusPulse.value = true;
    if (focusPulseTimer) clearTimeout(focusPulseTimer);
    focusPulseTimer = setTimeout(() => {
      detailFocusPulse.value = false;
      focusPulseTimer = null;
    }, 650);
    nextTick(() => {
      alignDetailBelowStickyHeader();
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => alignDetailBelowStickyHeader());
      }
    });
  },
);

onBeforeUnmount(() => {
  if (focusPulseTimer) clearTimeout(focusPulseTimer);
});

function normalizeHeroNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const m = /^(?:actor-|hero:)?(\d+)$/.exec(String(raw ?? '').trim());
  return m ? Number(m[1]) : null;
}

const linkedProviderKey = computed(() => {
  const item = props.focusItem;
  const report = props.report;
  if (!report) return null;

  if (item?.kind === 'buff') {
    const overlays = report.timelineOverlays;
    const bar = [...(overlays?.buffBars ?? []), ...(overlays?.enemyDebuffs ?? [])].find(b => b.id === item.id);
    return bar?.providerKey ?? null;
  }

  if (item?.kind === 'mark') {
    for (const track of report.timelineOverlays?.markTracks ?? []) {
      const seg = (track.segments ?? []).find(s => s.id === item.id);
      if (seg) {
        if (seg.providerKey) return seg.providerKey;
        const heroId = normalizeHeroNumericId(seg.applierActorId);
        return heroId != null ? `hero:${heroId}` : null;
      }
    }
    return null;
  }

  if (item?.kind === 'cd') {
    const cd = (report.timelineOverlays?.cooldownBars ?? []).find(b => b.id === item.id || b.actionId === item.id) ?? null;
    if (!cd) return null;
    if (cd.petId != null) return `kibo:${cd.petId}`;
    const heroId = normalizeHeroNumericId(cd.actorId);
    return heroId != null ? `hero:${heroId}` : null;
  }

  if (item?.kind === 'hit') {
    const hit = (report.damageAttribution?.hits ?? []).find(h => h.hitKey === item.id);
    if (hit?.selfKey) return hit.selfKey;
    const snap = (report.snapshots ?? []).find(s => s.hitKey === item.id && s.trackKey === 'enemyHpDamage');
    if (!snap) return null;
    const heroId = normalizeHeroNumericId(snap.actorId);
    return heroId != null ? `hero:${heroId}` : null;
  }

  const actionId = item?.kind === 'action' ? item.id : props.selectedActionId;
  if (actionId != null) {
    const action = (props.actions ?? []).find(a => a.id === actionId)
      ?? (report.actions ?? []).find(a => a.id === actionId);
    if (!action) return null;
    if (action.petId != null) return `kibo:${action.petId}`;
    const heroId = normalizeHeroNumericId(action.actorId);
    return heroId != null ? `hero:${heroId}` : null;
  }

  return null;
});
</script>

<style scoped>
.cn-right-analysis-panel {
  box-sizing: border-box;
  flex: 1 1 auto;
  width: 100%;
  max-width: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 12px 12px;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.panel-sticky-chrome {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--surface);
  margin: 0 -12px;
  padding: 10px 12px 8px;
  border-bottom: 1px solid var(--line);
  border-top-left-radius: var(--r-card);
  border-top-right-radius: var(--r-card);
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.panel-updating-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0 6px;
  height: 18px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--focus) 42%, var(--line-strong));
  background: var(--panel);
  color: var(--focus);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

.panel-stale-pill {
  display: inline-flex;
  align-items: center;
  padding: 0 6px;
  height: 18px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--warn) 48%, var(--line-strong));
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

.updating-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  animation: cn-analysis-pulse 1.2s ease-in-out infinite;
}

@keyframes cn-analysis-pulse {
  0%, 100% { opacity: 0.38; }
  50% { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .updating-dot { animation: none; opacity: 0.85; }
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
  min-height: 24px;
  padding: 2px 8px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--body);
  font-family: var(--f-sans);
  font-size: 11.5px;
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

.donut-lens-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.donut-conservation-badge,
.donut-pending-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border-radius: var(--r-btn);
  font-family: var(--f-mono);
  font-size: 10.5px;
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

.panel-title-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
}

.panel-accent-bar {
  width: 3px;
  height: 16px;
  background: var(--mark);
  border-radius: 1px;
}

.panel-title-wrap h3 {
  margin: 0;
  font-family: var(--f-display);
  font-size: 16px;
  color: var(--ink);
}

.panel-partial-pill {
  display: inline-flex;
  align-items: center;
  min-height: 20px;
  padding: 1px 7px;
  border-radius: var(--r-btn);
  border: 1px solid #b42318;
  background: color-mix(in srgb, #b42318 12%, var(--surface));
  color: #912018;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.panel-partial-pill:hover {
  background: color-mix(in srgb, #b42318 20%, var(--surface));
}

:global([data-theme='dark'] .cn-right-analysis-panel .panel-partial-pill) {
  border-color: #f87171;
  background: color-mix(in srgb, #f87171 18%, var(--surface));
  color: #fecaca;
}

.panel-open-report-btn {
  min-height: 26px;
  padding: 2px 9px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.panel-open-report-btn:hover:not(:disabled) {
  border-color: var(--ink);
  background: var(--wash);
}

.panel-open-report-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.panel-open-report-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.panel-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-section.is-detail {
  padding-top: 10px;
  border-top: 1px solid var(--line);
  border-radius: var(--r-card);
  transition: box-shadow var(--motion-duration) var(--motion-ease);
}

.panel-section.is-detail.is-focus-flash {
  box-shadow: 0 0 0 2px var(--focus);
}

.panel-skeleton,
.panel-empty {
  padding: 16px 12px;
  border: 1px dashed var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--muted);
}

.panel-empty strong {
  color: var(--ink);
  font-size: 13px;
}

.panel-empty p {
  margin: 0;
  line-height: 1.5;
}

.skeleton-bar {
  height: 14px;
  border-radius: var(--r-btn);
  background: var(--wash);
}

.skeleton-bar.is-short {
  width: 65%;
}
</style>
