<template>
  <div class="cn-crit-control" :class="{ 'is-compact': compact, 'is-locked': locked }">
    <div
      class="cn-crit-segmented"
      role="radiogroup"
      aria-label="暴击口径"
      data-testid="cn-ordinary-critical"
    >
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        role="radio"
        class="cn-crit-option"
        :class="{ 'is-active': Number(modelValue) === option.value }"
        :aria-checked="Number(modelValue) === option.value"
        :data-crit-value="option.value"
        :disabled="locked"
        @click="selectMode(option.value)"
      >
        <span class="cn-crit-label">{{ compact ? option.shortLabel : option.label }}</span>
        <span class="cn-crit-code">{{ option.value }}</span>
      </button>
    </div>

    <label v-if="!locked && Number(modelValue) === 1" class="cn-crit-seed">
      <span class="cn-crit-seed-prefix">#</span>
      <input
        type="number"
        min="0"
        max="4294967295"
        step="1"
        aria-label="暴击参考种子"
        data-testid="cn-ordinary-critical-seed"
        :value="seed"
        @input="onSeedInput($event.target.value)"
      />
    </label>

    <span v-if="locked" class="cn-crit-locked-badge" data-testid="cn-ordinary-critical-locked">
      {{ lockedReason || '沿用实录暴击态' }}
    </span>
  </div>
</template>

<script setup>
const options = [
  { value: 0, label: '非暴击参考 (0)', shortLabel: '非暴击' },
  { value: 2, label: '暴击期望 (2)', shortLabel: '暴击期望' },
  { value: 1, label: '固定种子 (1)', shortLabel: '固定种子' },
];

const props = defineProps({
  modelValue: {
    type: Number,
    default: 2,
    validator: value => [0, 1, 2].includes(Number(value)),
  },
  seed: {
    type: [Number, String],
    default: 12345,
  },
  locked: {
    type: Boolean,
    default: false,
  },
  lockedReason: {
    type: String,
    default: '沿用实录暴击态',
  },
  compact: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:modelValue', 'update:seed']);

function selectMode(value) {
  if (props.locked || Number(props.modelValue) === value) return;
  emit('update:modelValue', value);
}

function onSeedInput(raw) {
  if (props.locked || raw === '' || raw === null || raw === undefined) return;
  const num = Number(raw);
  if (!Number.isFinite(num)) return;
  emit('update:seed', Math.max(0, Math.min(4294967295, Math.trunc(num))));
}
</script>

<style scoped>
.cn-crit-control {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.cn-crit-segmented {
  display: inline-flex;
  align-items: stretch;
  padding: 2px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  gap: 2px;
}

.cn-crit-option {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  padding: 2px 9px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--body);
  font-family: var(--f-sans);
  font-size: 12px;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
  transition: opacity var(--motion-duration) var(--motion-ease),
    transform var(--motion-duration) var(--motion-ease);
}

.cn-crit-control.is-compact .cn-crit-option {
  min-height: 24px;
  padding: 2px 7px;
  font-size: 11px;
}

.cn-crit-option:hover:not(:disabled):not(.is-active) {
  background: var(--wash);
  color: var(--ink);
}

.cn-crit-option.is-active {
  background: var(--sel);
  color: var(--on-sel);
  border-color: var(--sel);
  font-weight: 600;
}

.cn-crit-option:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.cn-crit-option:focus-visible,
.cn-crit-seed input:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.cn-crit-code {
  font-family: var(--f-mono);
  font-size: 10px;
  opacity: 0.72;
}

.cn-crit-control.is-compact .cn-crit-code {
  display: none;
}

.cn-crit-seed {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0 6px;
  min-height: 28px;
  background: var(--surface);
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  color: var(--ink);
}

.cn-crit-control.is-compact .cn-crit-seed {
  min-height: 24px;
}

.cn-crit-seed-prefix {
  font-family: var(--f-mono);
  font-size: 12px;
  color: var(--muted);
}

.cn-crit-seed input {
  width: 78px;
  border: 0;
  padding: 2px 0;
  background: transparent;
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.cn-crit-locked-badge {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 2px 8px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 11px;
  white-space: nowrap;
}
</style>
