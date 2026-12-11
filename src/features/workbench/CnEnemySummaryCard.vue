<template>
  <button
    type="button"
    class="cn-enemy-summary-card"
    :class="{ 'is-active': active }"
    data-testid="cn-workbench-target"
    :aria-expanded="active"
    @click="emit('open-config')"
  >
    <span class="enemy-badge" aria-hidden="true">{{ initialChar }}</span>
    <span class="enemy-main">
      <span class="enemy-title-row">
        <strong class="enemy-name">{{ displayName }}</strong>
        <span v-if="level != null" class="enemy-lv-chip">Lv.{{ level }}</span>
        <span v-else class="enemy-lv-chip is-ref" data-testid="cn-enemy-ref-badge">参考木桩</span>
        <span v-if="abyssTag" class="enemy-abyss-chip">{{ abyssTag }}</span>
      </span>
      <span class="enemy-metrics-row">
        <span class="enemy-metric">
          <small>生命</small>
          <strong class="mono">{{ formatInt(maxHp) }}</strong>
        </span>
        <span class="enemy-metric">
          <small>韧性</small>
          <strong class="mono">{{ formatInt(toughness) }}</strong>
        </span>
        <span v-if="defense != null" class="enemy-metric" data-testid="cn-enemy-defense-metric">
          <small>防御</small>
          <strong class="mono">{{ formatInt(defense) }}</strong>
        </span>
      </span>
    </span>
    <span class="enemy-chevron" aria-hidden="true">{{ active ? '▴' : '⚙' }}</span>
  </button>
</template>

<script setup>
import { computed } from 'vue';
import { formatInt } from './cnDisplayFormat';

const props = defineProps({
  name: { type: String, default: '常规固定木桩' },
  level: { type: Number, default: null },
  maxHp: { type: Number, default: null },
  toughness: { type: Number, default: null },
  defense: { type: Number, default: null },
  abyssTag: { type: String, default: '' },
  active: { type: Boolean, default: false },
});

const emit = defineEmits(['open-config']);

const displayName = computed(() => String(props.name ?? '').trim() || '常规固定木桩');
const initialChar = computed(() => displayName.value.slice(0, 1));
</script>

<style scoped>
.cn-enemy-summary-card {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--motion-duration) var(--motion-ease),
    background var(--motion-duration) var(--motion-ease);
}

.cn-enemy-summary-card:hover {
  border-color: var(--focus);
  background: var(--wash);
}

.cn-enemy-summary-card.is-active {
  border-color: var(--focus);
  background: var(--focus-soft);
}

.cn-enemy-summary-card:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.enemy-badge {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: var(--r-btn);
  border: 1px solid var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--f-display);
  font-size: 13px;
  font-weight: 700;
}

.enemy-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.enemy-title-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex-wrap: wrap;
}

.enemy-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.enemy-lv-chip,
.enemy-abyss-chip {
  padding: 1px 5px;
  border-radius: 2px;
  font-size: 10px;
  line-height: 1.3;
  white-space: nowrap;
}

.enemy-lv-chip {
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--body);
  font-family: var(--f-mono);
}

.enemy-lv-chip.is-ref {
  font-family: var(--f-sans);
  color: var(--muted);
}

.enemy-abyss-chip {
  border: 1px solid var(--focus);
  background: var(--focus-soft);
  color: var(--ink);
}

.enemy-metrics-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.enemy-metric {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-size: 11px;
  color: var(--muted);
}

.enemy-metric strong {
  color: var(--ink);
  font-weight: 600;
}

.mono {
  font-family: var(--f-mono);
  font-variant-numeric: tabular-nums;
}

.enemy-chevron {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--muted);
}
</style>
