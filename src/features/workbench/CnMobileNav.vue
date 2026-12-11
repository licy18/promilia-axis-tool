<template>
  <nav class="cn-mobile-nav" aria-label="移动端主导航" data-testid="cn-mobile-nav">
    <div class="cn-mobile-tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        class="cn-mobile-tab"
        :class="{ active: modelValue === tab.id }"
        :aria-selected="modelValue === tab.id"
        :data-testid="`cn-mobile-tab-${tab.id}`"
        @click="emit('update:modelValue', tab.id)"
      >
        {{ tab.label }}
      </button>
    </div>
    <button
      type="button"
      class="cn-mobile-lab-btn"
      data-testid="cn-mobile-open-lab"
      @click="emit('open-lab')"
    >
      实验室
    </button>
  </nav>
</template>

<script setup>
const tabs = [
  { id: 'timeline', label: '时间轴' },
  { id: 'team', label: '队伍配置' },
  { id: 'report', label: '战报复盘' },
];

defineProps({
  modelValue: { type: String, default: 'timeline' },
});

const emit = defineEmits(['update:modelValue', 'open-lab']);
</script>

<style scoped>
.cn-mobile-nav {
  display: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-top: 1px solid var(--line-strong);
  background: var(--surface);
  font-family: var(--f-sans);
}

.cn-mobile-tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  flex: 1 1 auto;
  gap: 4px;
}

.cn-mobile-tab {
  min-height: 36px;
  padding: 4px 6px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.cn-mobile-tab.active {
  background: var(--sel);
  border-color: var(--sel);
  color: var(--on-sel);
  font-weight: 700;
}

.cn-mobile-lab-btn {
  min-height: 36px;
  padding: 4px 10px;
  border: 1px solid var(--focus);
  border-radius: var(--r-btn);
  background: var(--focus-soft);
  color: var(--ink);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

@media (max-width: 767px) {
  .cn-mobile-nav {
    display: flex;
  }
}
</style>
