<template>
  <section class="cn-quick-start" data-testid="cn-quick-start-empty">
    <div class="cn-qs-header">
      <span class="cn-qs-eyebrow">星原档案室 · 排轴快速开始</span>
      <h3>当前方案尚未编排动作</h3>
      <p>可一键载入{{ exampleScopeLabel }}并立即计算，或从预设库、实战战报导入，也可以直接在轨道选择角色并排入技能。</p>
    </div>
    <div class="cn-qs-actions">
      <button
        type="button"
        class="cn-qs-btn is-primary"
        data-testid="cn-qs-load-and-calc"
        @click="emit('quick-start')"
      >
        一键载入并计算
      </button>
      <button
        type="button"
        class="cn-qs-btn"
        data-testid="cn-qs-open-presets"
        @click="emit('open-presets')"
      >
        打开预设与收藏
      </button>
      <button
        type="button"
        class="cn-qs-btn"
        data-testid="cn-qs-open-lab"
        @click="emit('open-lab')"
      >
        导入实战战报
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { CN_LIVE_35102511_SOURCE_ID, CN_PUBLIC_BETA_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';

const props = defineProps({
  sourceSnapshotId: { type: String, default: '' },
});

const emit = defineEmits(['quick-start', 'open-presets', 'open-lab']);

const exampleScopeLabel = computed(() => {
  if (props.sourceSnapshotId === CN_LIVE_35102511_SOURCE_ID) return '正式服参考示例';
  if (props.sourceSnapshotId === CN_PUBLIC_BETA_SOURCE_ID) return '公测参考示例';
  return '参考示例';
});
</script>

<style scoped>
.cn-quick-start {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 14px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
}

.cn-qs-eyebrow {
  font-size: 11px;
  color: var(--focus);
  font-weight: 600;
}

.cn-qs-header h3 {
  margin: 2px 0 4px;
  font-family: var(--f-display);
  font-size: 15px;
  color: var(--ink);
}

.cn-qs-header p {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
  max-width: 520px;
}

.cn-qs-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cn-qs-btn {
  min-height: 32px;
  padding: 5px 12px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font-size: 12px;
  cursor: pointer;
}

.cn-qs-btn.is-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--on-accent);
  font-weight: 600;
}

.cn-qs-btn:hover {
  border-color: var(--focus);
}
</style>
