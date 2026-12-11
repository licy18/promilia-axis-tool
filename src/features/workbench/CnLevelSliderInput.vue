<template>
  <div class="cn-level-slider" :class="{ 'is-disabled': disabled }">
    <div class="cn-slider-main">
      <input
        type="range"
        class="cn-slider-range"
        :min="rangeMin"
        :max="rangeMax"
        :step="rangeStep"
        :value="rangeValue"
        :disabled="disabled"
        :style="{ '--slider-pct': `${sliderPct}%` }"
        :data-testid="sliderTestId || undefined"
        :aria-label="sliderAriaLabel || inputAriaLabel || '等级滑条'"
        @input="onRangeInput"
      />
      <div class="cn-slider-num-wrap">
        <input
          type="number"
          class="cn-slider-number"
          :min="effectiveMin"
          :max="effectiveMax"
          :step="step"
          :placeholder="placeholder || undefined"
          :disabled="disabled"
          :value="draftText"
          :data-testid="inputTestId || undefined"
          :aria-label="inputAriaLabel || '等级数值'"
          @input="onNumberInput"
          @change="onNumberCommit"
          @blur="onNumberCommit"
        />
        <span v-if="unit" class="cn-slider-unit">{{ unit }}</span>
      </div>
    </div>
    <div v-if="normalizedPresets.length" class="cn-slider-presets">
      <button
        v-for="preset in normalizedPresets"
        :key="preset.value"
        type="button"
        class="cn-slider-preset"
        :class="{ active: currentNumericValue === preset.value }"
        :disabled="disabled"
        @click="commitValue(preset.value)"
      >
        {{ preset.label }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';

const props = defineProps({
  modelValue: { type: [Number, String], default: 1 },
  min: { type: Number, default: 1 },
  max: { type: Number, default: 100 },
  step: { type: Number, default: 1 },
  allowedValues: { type: Array, default: null },
  placeholder: { type: String, default: '' },
  allowEmpty: { type: Boolean, default: false },
  inputTestId: { type: String, default: '' },
  sliderTestId: { type: String, default: '' },
  inputAriaLabel: { type: String, default: '' },
  sliderAriaLabel: { type: String, default: '' },
  unit: { type: String, default: '' },
  presets: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue']);

const sortedAllowed = computed(() => {
  if (!Array.isArray(props.allowedValues) || !props.allowedValues.length) return null;
  const nums = props.allowedValues.map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  return nums.length ? [...new Set(nums)] : null;
});

const effectiveMin = computed(() => (sortedAllowed.value ? sortedAllowed.value[0] : props.min));
const effectiveMax = computed(() => (sortedAllowed.value ? sortedAllowed.value.at(-1) : Math.max(props.min, props.max)));

const currentNumericValue = computed(() => {
  if (props.modelValue === '' || props.modelValue === null || props.modelValue === undefined) return null;
  const n = Number(props.modelValue);
  return Number.isFinite(n) ? n : null;
});

const draftText = ref(currentNumericValue.value == null ? '' : String(currentNumericValue.value));

watch(
  () => props.modelValue,
  next => {
    if (next === '' || next === null || next === undefined) {
      draftText.value = '';
      return;
    }
    const n = Number(next);
    draftText.value = Number.isFinite(n) ? String(n) : '';
  },
);

const rangeMin = computed(() => (sortedAllowed.value ? 0 : effectiveMin.value));
const rangeMax = computed(() => (sortedAllowed.value ? Math.max(0, sortedAllowed.value.length - 1) : effectiveMax.value));
const rangeStep = computed(() => (sortedAllowed.value ? 1 : props.step));

function snapValue(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return effectiveMin.value;
  if (sortedAllowed.value) {
    let best = sortedAllowed.value[0];
    let bestDist = Math.abs(num - best);
    for (const candidate of sortedAllowed.value) {
      const dist = Math.abs(num - candidate);
      if (dist < bestDist) {
        best = candidate;
        bestDist = dist;
      }
    }
    return best;
  }
  const clamped = Math.max(effectiveMin.value, Math.min(effectiveMax.value, num));
  return Math.round(clamped / props.step) * props.step;
}

const rangeValue = computed(() => {
  const val = currentNumericValue.value;
  if (sortedAllowed.value) {
    if (val == null) return 0;
    const idx = sortedAllowed.value.indexOf(snapValue(val));
    return idx >= 0 ? idx : 0;
  }
  if (val == null) return effectiveMin.value;
  return Math.max(effectiveMin.value, Math.min(effectiveMax.value, val));
});

const sliderPct = computed(() => {
  const span = rangeMax.value - rangeMin.value;
  if (span <= 0) return 100;
  return Math.max(0, Math.min(100, ((rangeValue.value - rangeMin.value) / span) * 100));
});

const normalizedPresets = computed(() =>
  (props.presets ?? []).map(p => (typeof p === 'object' && p != null ? p : { label: String(p), value: Number(p) })),
);

function commitValue(val) {
  if (val === '' || val === null || val === undefined) {
    if (props.allowEmpty) {
      draftText.value = '';
      emit('update:modelValue', '');
    }
    return;
  }
  const snapped = snapValue(val);
  draftText.value = String(snapped);
  emit('update:modelValue', snapped);
}

function onRangeInput(event) {
  const idxOrVal = Number(event.target.value);
  const resolved = sortedAllowed.value
    ? (sortedAllowed.value[Math.max(0, Math.min(sortedAllowed.value.length - 1, Math.round(idxOrVal)))] ?? effectiveMin.value)
    : idxOrVal;
  commitValue(resolved);
}

function onNumberInput(event) {
  const raw = String(event.target.value ?? '');
  draftText.value = raw;
  if (raw.trim() === '') {
    if (props.allowEmpty) emit('update:modelValue', '');
    return;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) return;
  if (num >= effectiveMin.value && num <= effectiveMax.value) {
    if (!sortedAllowed.value || sortedAllowed.value.includes(num)) {
      emit('update:modelValue', num);
    }
  }
}

function onNumberCommit(event) {
  const raw = String(event.target.value ?? '').trim();
  if (raw === '') {
    if (props.allowEmpty) {
      draftText.value = '';
      emit('update:modelValue', '');
    } else {
      const fallback = currentNumericValue.value ?? effectiveMin.value;
      draftText.value = String(fallback);
    }
    return;
  }
  commitValue(raw);
}
</script>

<style scoped>
.cn-level-slider {
  display: grid;
  gap: 5px;
  min-width: 0;
}

.cn-level-slider.is-disabled {
  opacity: 0.6;
}

.cn-slider-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.cn-slider-range {
  flex: 1 1 auto;
  min-width: 72px;
  height: 6px;
  margin: 0;
  appearance: none;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    var(--focus) 0%,
    var(--focus) var(--slider-pct, 0%),
    var(--wash) var(--slider-pct, 0%),
    var(--wash) 100%
  );
  outline: none;
  cursor: pointer;
}

.cn-slider-range::-webkit-slider-thumb {
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--surface);
  border: 2px solid var(--focus);
  box-shadow: 0 1px 2px var(--line-strong);
  cursor: pointer;
}

.cn-slider-range::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--surface);
  border: 2px solid var(--focus);
  cursor: pointer;
}

.cn-slider-range:focus-visible::-webkit-slider-thumb {
  border-color: var(--mark);
}

.cn-slider-num-wrap {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

.cn-slider-number {
  width: 68px;
  min-height: 28px;
  padding: 3px 6px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.cn-slider-number:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

.cn-slider-unit {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}

.cn-slider-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.cn-slider-preset {
  padding: 2px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.cn-slider-preset:hover:not(:disabled) {
  background: var(--wash);
  color: var(--ink);
}

.cn-slider-preset.active {
  background: var(--sel);
  border-color: var(--sel);
  color: var(--on-sel);
  font-weight: 600;
}
</style>
