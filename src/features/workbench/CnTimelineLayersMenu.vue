<template>
  <details class="cn-layers-menu" data-testid="cn-timeline-layers-menu">
    <summary class="cn-layers-trigger" data-testid="cn-timeline-layers-toggle">
      <span>图层 {{ activeCount }}/4</span>
    </summary>
    <div class="cn-layers-popover" role="menu">
      <div class="cn-layers-section-title">时间轴叠加层</div>
      <label
        v-for="item in layerOptions"
        :key="item.key"
        class="cn-layer-item"
      >
        <input
          type="checkbox"
          :checked="Boolean(layers[item.key])"
          :disabled="disabled"
          :data-testid="`cn-layer-toggle-${item.key}`"
          @change="toggleLayer(item.key, $event.target.checked)"
        />
        <span>{{ item.label }}</span>
      </label>
      <label class="cn-layer-item">
        <input type="checkbox" :checked="layers.operations !== false" :disabled="disabled"
          data-testid="cn-layer-toggle-operations" @change="toggleLayer('operations', $event.target.checked)" />
        <span>按键操作轴</span>
      </label>

      <label class="cn-layer-item">
        <input type="checkbox" :checked="layers.timeStop !== false" :disabled="disabled"
          data-testid="cn-layer-toggle-time-stop" @change="toggleLayer('timeStop', $event.target.checked)" />
        <span>动画停表幕布</span>
      </label>

      <div class="cn-layers-divider" />

      <div class="cn-layers-section-title">高级过滤</div>
      <label class="cn-layer-item cn-layer-advanced">
        <input
          type="checkbox"
          :checked="Boolean(layers.internalBuffs)"
          :disabled="disabled"
          data-testid="cn-layer-toggle-internal-buffs"
          @change="toggleLayer('internalBuffs', $event.target.checked)"
        />
        <span>显示底层控制/无敌状态</span>
      </label>

      <div class="cn-layers-divider" />

      <div class="cn-layers-section-title">轨道密度</div>
      <div class="cn-density-segmented" role="radiogroup" aria-label="轨道密度">
        <button
          type="button"
          role="radio"
          :aria-checked="density === 'standard'"
          :class="{ active: density === 'standard' }"
          data-testid="cn-density-standard"
          @click="emit('update:density', 'standard')"
        >
          标准 · 舒展
        </button>
        <button
          type="button"
          role="radio"
          :aria-checked="density === 'compact'"
          :class="{ active: density === 'compact' }"
          data-testid="cn-density-compact"
          @click="emit('update:density', 'compact')"
        >
          紧凑
        </button>
      </div>
    </div>
  </details>
</template>

<script setup>
import { computed } from 'vue';

const layerOptions = [
  { key: 'hits', label: '命中点' },
  { key: 'buffs', label: 'Buff 条' },
  { key: 'cooldowns', label: 'CD 条' },
  { key: 'marks', label: '印记带' },
];

const props = defineProps({
  layers: {
    type: Object,
    default: () => ({ hits: true, buffs: true, cooldowns: true, marks: true, operations: true, timeStop: true, internalBuffs: false }),
  },
  density: {
    type: String,
    default: 'standard',
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:layers', 'update:density']);

const activeCount = computed(() =>
  layerOptions.filter(item => Boolean(props.layers?.[item.key])).length
);

function toggleLayer(key, checked) {
  emit('update:layers', {
    ...props.layers,
    [key]: Boolean(checked),
  });
}
</script>

<style scoped>
.cn-layers-menu {
  position: relative;
  font-family: var(--f-sans);
}

.cn-layers-trigger {
  display: inline-flex;
  align-items: center;
  min-height: 26px;
  padding: 2px 8px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  white-space: nowrap;
  list-style: none;
}

.cn-layers-trigger::-webkit-details-marker {
  display: none;
}

.cn-layers-trigger:hover {
  background: var(--wash);
}

.cn-layers-trigger:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.cn-layers-popover {
  position: absolute;
  z-index: 30;
  top: calc(100% + 5px);
  right: 0;
  min-width: 176px;
  padding: 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 8px 24px var(--overlay-backdrop);
  display: grid;
  gap: 6px;
}

.cn-layers-section-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
}

.cn-layer-item {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--body);
  cursor: pointer;
}

.cn-layer-item input {
  accent-color: var(--focus);
}

.cn-layers-divider {
  height: 1px;
  background: var(--line);
  margin: 4px 0;
}

.cn-density-segmented {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 2px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
}

.cn-density-segmented button {
  padding: 4px 6px;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--body);
  font-family: var(--f-sans);
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}

.cn-density-segmented button.active {
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 600;
}
</style>
