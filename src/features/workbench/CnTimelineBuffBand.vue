<template>
  <div
    class="cn-buff-band"
    :class="{ compact, 'is-enemy': isEnemy }"
    data-testid="cn-timeline-buff-band"
  >
    <button
      v-for="bar in visibleBars"
      :key="bar.id"
      type="button"
      class="cn-buff-bar"
      :class="[
        `cat-${bar.category || 'self'}`,
        {
          'multi-stack': (bar.stacks ?? 1) > 1,
          'end-expiry': bar.endReason === 'expiry',
          'end-remove': bar.endReason === 'remove',
          'is-selected': selectedId && selectedId === bar.id,
        },
      ]"
      :style="barStyle(bar)"
      :title="formatBarTitle(bar)"
      :aria-label="formatBarTitle(bar)"
      :data-buff-id="bar.id"
      :data-provider-key="bar.providerKey || ''"
      :data-category="bar.category || 'self'"
      data-testid="cn-timeline-buff-bar"
      @pointerdown.stop
      @click.stop="emit('select-buff', bar)"
    >
      <span class="cn-buff-stamp" aria-hidden="true">
        {{ stampGlyph(bar) }}
        <em v-if="(bar.stacks ?? 1) > 1" class="cn-buff-stack">×{{ bar.stacks }}</em>
      </span>
      <span class="cn-buff-body">
        <span v-if="showLabel(bar)" class="cn-buff-label">{{ bar.label }}</span>
        <i
          v-for="(tickMs, idx) in bar.refreshTimesMs || []"
          :key="`${bar.id}-r-${idx}`"
          class="cn-buff-refresh-tick"
          :style="refreshTickStyle(bar, tickMs)"
          aria-hidden="true"
        />
      </span>
    </button>
    <span
      v-if="overflowCount > 0"
      class="cn-buff-overflow"
      :title="`另有 ${overflowCount} 条并行状态已折叠`"
      data-testid="cn-timeline-buff-overflow"
    >
      +{{ overflowCount }}
    </span>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { formatSeconds } from './cnDisplayFormat';

const props = defineProps({
  bars: { type: Array, default: () => [] },
  durationMs: { type: Number, default: 30000 },
  compact: { type: Boolean, default: false },
  maxRows: { type: Number, default: 2 },
  isEnemy: { type: Boolean, default: false },
  slotColorVar: { type: String, default: '--slot-a' },
  selectedId: { type: String, default: '' },
  trackWidthPx: { type: Number, default: 1200 },
});

const emit = defineEmits(['select-buff']);

const visibleBars = computed(() =>
  (props.bars ?? []).filter(bar => (bar.subRow ?? 0) < props.maxRows)
);

const overflowCount = computed(() =>
  Math.max(0, (props.bars ?? []).length - visibleBars.value.length)
);

function clampPercent(value) {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
}

function barStyle(bar) {
  const duration = Math.max(1, props.durationMs || 1);
  const left = clampPercent((bar.startMs / duration) * 100);
  const right = clampPercent((bar.endMs / duration) * 100);
  const width = Math.max(0.25, right - left);
  const row = Math.max(0, bar.subRow ?? 0);
  const rowHeight = props.isEnemy
    ? (props.compact ? 13 : 16)
    : (props.compact ? 10 : 12);
  const rowGap = props.compact ? 1 : 2;
  const topOffset = props.isEnemy ? 0 : (props.compact ? 2 : 3);
  return {
    left: `${left}%`,
    width: `${width}%`,
    top: `${topOffset + row * (rowHeight + rowGap)}px`,
    height: `${rowHeight}px`,
    '--buff-slot-color': `var(${props.slotColorVar})`,
  };
}

function showLabel(bar) {
  const duration = Math.max(1, props.durationMs || 1);
  const pxWidth = ((bar.endMs - bar.startMs) / duration) * (props.trackWidthPx || 1200);
  return pxWidth >= (props.isEnemy ? 40 : 72);
}

function refreshTickStyle(bar, tickMs) {
  const span = Math.max(1, bar.endMs - bar.startMs);
  const pct = clampPercent(((tickMs - bar.startMs) / span) * 100);
  return { left: `${pct}%` };
}

function stampGlyph(bar) {
  if (bar.category === 'debuff') return '减';
  if (bar.category === 'env') return '境';
  if (bar.category === 'kibo') return '环';
  if (bar.category === 'loadout') {
    return String(bar.label || '').includes('件套') ? '套' : '灵';
  }
  const label = String(bar.label || '');
  if (label.includes('弦')) return '弦';
  if (label.includes('入场')) return '入';
  return '技';
}

function endReasonLabel(reason) {
  if (reason === 'expiry') return '自然到期';
  if (reason === 'remove') return '提前清除';
  return '持续至轴末';
}

function formatBarTitle(bar) {
  const stacks = (bar.stacks ?? 1) > 1 ? ` ×${bar.stacks}` : '';
  const summary = bar.effectSummary && bar.effectSummary !== bar.label ? ` · ${bar.effectSummary}` : '';
  const provider = bar.providerKey ? ` · 来源 ${bar.providerKey}` : '';
  return `${bar.label}${stacks}${summary}${provider} · ${formatSeconds(bar.startMs)}–${formatSeconds(bar.endMs)} · ${endReasonLabel(bar.endReason)}`;
}
</script>

<style scoped>
.cn-buff-band {
  position: absolute;
  inset: 0 0 auto 0;
  height: 30px;
  pointer-events: none;
  z-index: 4;
}

.cn-buff-band.compact {
  height: 24px;
}

.cn-buff-band.is-enemy {
  height: 16px;
}

.cn-buff-band.is-enemy.compact {
  height: 13px;
}

.cn-buff-bar {
  --buff-color: var(--buff-slot-color, var(--slot-a));
  position: absolute;
  display: inline-flex;
  align-items: center;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--buff-color) 42%, transparent);
  border-radius: 2px;
  background: color-mix(in srgb, var(--buff-color) 13%, var(--surface));
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
  pointer-events: auto;
  overflow: hidden;
  text-align: left;
  transition: border-color var(--motion-duration) var(--motion-ease);
}

.cn-buff-bar.cat-kibo {
  --buff-color: var(--kibo-1);
}

.cn-buff-bar.cat-loadout {
  --buff-color: var(--focus);
}

.cn-buff-bar.cat-env {
  --buff-color: var(--env);
}

.cn-buff-bar.cat-debuff {
  --buff-color: var(--mark);
}

.cn-buff-bar.multi-stack {
  background:
    repeating-linear-gradient(
      135deg,
      color-mix(in srgb, var(--buff-color) 20%, transparent) 0 4px,
      transparent 4px 8px
    ),
    color-mix(in srgb, var(--buff-color) 11%, var(--surface));
}

.cn-buff-bar.end-expiry {
  border-right: 2px solid var(--buff-color);
}

.cn-buff-bar.end-remove {
  border-right: 1.5px dashed var(--buff-color);
}

.cn-buff-bar:hover,
.cn-buff-bar:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 0;
  z-index: 6;
}

.cn-buff-bar.is-selected {
  border-color: var(--mark);
  box-shadow: 0 0 0 1px var(--mark);
  z-index: 7;
}

.cn-buff-stamp {
  position: relative;
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 100%;
  background: var(--buff-color);
  color: var(--on-accent);
  font-size: 9px;
  font-weight: 700;
  border-radius: 1px 0 0 1px;
}

.cn-buff-band.compact .cn-buff-stamp {
  width: 10px;
  font-size: 8px;
}

.cn-buff-stack {
  position: absolute;
  right: -1px;
  bottom: -1px;
  padding: 0 1px;
  background: var(--ink);
  color: var(--on-accent);
  font-style: normal;
  font-family: var(--f-mono);
  font-size: 7px;
  line-height: 8px;
}

.cn-buff-body {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  height: 100%;
  display: inline-flex;
  align-items: center;
  padding: 0 4px;
  overflow: hidden;
}

.cn-buff-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10px;
  color: var(--ink);
}

.cn-buff-refresh-tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1.5px;
  background: var(--buff-color);
  opacity: 0.72;
  pointer-events: none;
}

.cn-buff-overflow {
  position: absolute;
  top: 2px;
  right: 4px;
  padding: 0 4px;
  border-radius: 2px;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  color: var(--muted);
  font-family: var(--f-mono);
  font-size: 9px;
  line-height: 12px;
  pointer-events: auto;
}
</style>
