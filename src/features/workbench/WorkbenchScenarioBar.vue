<template>
  <section
    class="scenario-bar"
    :class="{ compact, embedded }"
    :data-active-scenario-id="workspace.activeScenarioId"
    :data-scenario-count="workspace.scenarios.length"
    data-testid="workbench-scenario-bar"
  >
    <div class="scenario-current">
      <span v-if="!compact" class="scenario-eyebrow">方案工作区</span>
      <div class="scenario-title-row">
        <input
          v-if="renaming"
          ref="renameInput"
          v-model="renameValue"
          class="scenario-name-input"
          data-testid="workbench-scenario-rename-input"
          maxlength="48"
          aria-label="方案名称"
          @blur="commitRename"
          @keydown.enter.prevent="commitRename"
          @keydown.esc.prevent="cancelRename"
        />
        <strong
          v-else
          class="scenario-name"
          :aria-hidden="compact || undefined"
          data-testid="workbench-scenario-name"
          @dblclick="startRename"
        >
          {{ activeScenario?.name || '方案' }}
        </strong>
        <div class="scenario-commands">
          <button
            type="button"
            data-cn-tooltip="重命名当前方案"
            aria-label="重命名当前方案"
            data-testid="workbench-scenario-rename"
            @click="startRename"
          >
            <EditPen />
          </button>
          <button
            type="button"
            data-cn-tooltip="复制当前方案"
            aria-label="复制当前方案"
            data-testid="workbench-scenario-duplicate"
            :disabled="workspace.scenarios.length >= maxScenarios"
            @click="emit('duplicate', workspace.activeScenarioId)"
          >
            <CopyDocument />
          </button>
          <button
            type="button"
            data-cn-tooltip="删除当前方案"
            aria-label="删除当前方案"
            data-testid="workbench-scenario-delete"
            :disabled="workspace.scenarios.length <= 1"
            @click="emit('delete', workspace.activeScenarioId)"
          >
            <Delete />
          </button>
        </div>
      </div>
    </div>

    <div class="scenario-tabs" role="tablist" aria-label="排轴方案">
      <button
        v-for="(scenario, index) in workspace.scenarios"
        :key="scenario.id"
        class="scenario-tab"
        :class="{ active: scenario.id === workspace.activeScenarioId }"
        type="button"
        role="tab"
        :aria-selected="scenario.id === workspace.activeScenarioId"
        :data-scenario-id="scenario.id"
        data-testid="workbench-scenario-tab"
        @click="emit('switch', scenario.id)"
      >
        <span v-if="!compact">{{ String(index + 1).padStart(2, '0') }}</span>
        <strong>{{ scenario.name }}</strong>
      </button>
      <button
        class="scenario-add"
        type="button"
        data-cn-tooltip="新建方案"
        aria-label="新建方案"
        data-testid="workbench-scenario-add"
        :disabled="workspace.scenarios.length >= maxScenarios"
        @click="emit('add')"
      >
        <Plus />
      </button>
    </div>

    <div v-if="!compact" class="scenario-count">
      <strong>{{ workspace.scenarios.length }}</strong>
      <span>/ {{ maxScenarios }}</span>
    </div>
    <slot name="capsules" />
    <slot name="tools" />
  </section>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { CopyDocument, Delete, EditPen, Plus } from '@element-plus/icons-vue';

const props = defineProps({
  workspace: {
    type: Object,
    required: true,
  },
  maxScenarios: {
    type: Number,
    default: 14,
  },
  compact: Boolean,
  embedded: Boolean,
});
const emit = defineEmits(['switch', 'add', 'duplicate', 'rename', 'delete']);

const renaming = ref(false);
const renameValue = ref('');
const renameInput = ref(null);
const activeScenario = computed(
  () =>
    props.workspace.scenarios.find(
      scenario => scenario.id === props.workspace.activeScenarioId
    ) ?? props.workspace.scenarios[0]
);

watch(
  () => props.workspace.activeScenarioId,
  () => {
    renaming.value = false;
    renameValue.value = activeScenario.value?.name ?? '';
  },
  { immediate: true }
);

function startRename() {
  if (!activeScenario.value) {
    return;
  }
  renameValue.value = activeScenario.value.name;
  renaming.value = true;
  void nextTick().then(() => {
    renameInput.value?.focus?.();
    renameInput.value?.select?.();
  });
}

function commitRename() {
  if (!renaming.value) {
    return;
  }
  const nextName = renameValue.value.trim();
  renaming.value = false;
  if (nextName && nextName !== activeScenario.value?.name) {
    emit('rename', {
      scenarioId: props.workspace.activeScenarioId,
      name: nextName,
    });
  }
}

function cancelRename() {
  renameValue.value = activeScenario.value?.name ?? '';
  renaming.value = false;
}
</script>

<style scoped>
.scenario-bar {
  display: grid;
  grid-template-columns: minmax(190px, 260px) minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  min-height: 54px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
}
.scenario-current {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.scenario-eyebrow {
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
}
.scenario-title-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.scenario-name,
.scenario-name-input {
  min-width: 0;
  width: 100%;
  height: 28px;
  font-size: 14px;
  letter-spacing: 0;
}
.scenario-name {
  overflow: hidden;
  line-height: 28px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.scenario-name-input {
  padding: 0 7px;
  border: 1px solid var(--focus);
  border-radius: var(--r-btn);
  outline: none;
  background: var(--surface);
  color: var(--ink);
  font: inherit;
}
.scenario-name-input:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}
.scenario-commands {
  display: flex;
  gap: 4px;
  flex: 0 0 auto;
}
.scenario-commands button,
.scenario-add {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  cursor: pointer;
}
.scenario-commands button:hover:not(:disabled),
.scenario-add:hover:not(:disabled) {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--focus);
}
.scenario-commands button:focus-visible,
.scenario-add:focus-visible,
.scenario-tab:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}
.scenario-commands button:disabled,
.scenario-add:disabled {
  cursor: not-allowed;
  opacity: 0.35;
}
.scenario-commands svg,
.scenario-add svg {
  width: 14px;
  height: 14px;
}
.scenario-tabs {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: thin;
}
.scenario-tab {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
  width: clamp(112px, 14vw, 176px);
  height: 34px;
  padding: 0 9px;
  border: 1px solid var(--line);
  border-bottom: 2px solid transparent;
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--muted);
  cursor: pointer;
  text-align: left;
}
.scenario-tab:hover {
  border-color: var(--line-strong);
  background: var(--wash);
  color: var(--ink);
}
.scenario-tab span {
  color: var(--muted);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
}
.scenario-tab strong {
  overflow: hidden;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.scenario-tab.active {
  border-color: var(--line-strong);
  border-bottom: 2px solid var(--mark);
  background: var(--surface);
  color: var(--ink);
}
.scenario-tab.active span {
  color: var(--mark);
}
.scenario-count {
  display: flex;
  align-items: baseline;
  gap: 3px;
  color: var(--muted);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}
.scenario-count strong {
  color: var(--ink);
  font-size: 13px;
}
@media (max-width: 760px) {
  .scenario-bar {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    padding: 8px;
  }
  .scenario-tabs {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .scenario-count {
    grid-column: 2;
    grid-row: 1;
  }
  .scenario-tab {
    width: 126px;
  }
}
.scenario-bar.compact {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  min-height: 44px;
  gap: 6px 10px;
  padding: 5px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  color: var(--ink);
}
.compact .scenario-tabs {
  flex: 1 1 200px;
  min-width: 0;
}
.compact .scenario-current {
  flex: 0 0 auto;
}
.compact .scenario-name { display: none; }
.compact .scenario-name-input {
  width: clamp(96px, 14vw, 180px);
  border-color: var(--focus);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
}
.compact .scenario-commands button,
.compact .scenario-add {
  border-color: var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
}
.compact .scenario-commands button:hover:not(:disabled),
.compact .scenario-add:hover:not(:disabled) {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--focus);
}
.compact .scenario-tab {
  display: block;
  width: auto;
  max-width: 184px;
  height: 28px;
  border-color: var(--line);
  border-bottom: 2px solid transparent;
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--muted);
}
.compact .scenario-tab:hover {
  border-color: var(--line-strong);
  background: var(--wash);
  color: var(--ink);
}
.compact .scenario-tab.active {
  border-color: var(--line-strong);
  border-bottom: 2px solid var(--mark);
  background: var(--surface);
  color: var(--ink);
  font-weight: 700;
}
.compact .scenario-tab strong { display: block; }
.compact .scenario-add { flex: 0 0 28px; }
.scenario-bar.compact.embedded {
  min-height: 32px;
  padding: 0;
  gap: 5px 8px;
  border-bottom: 0;
  background: transparent;
  flex: 0 1 auto;
  min-width: 0;
}
.scenario-bar.compact.embedded .scenario-tabs {
  flex: 0 1 auto;
}
.scenario-bar.compact.embedded .scenario-tab {
  height: 26px;
  max-width: 156px;
  padding: 0 8px;
}
.scenario-bar.compact.embedded .scenario-commands button,
.scenario-bar.compact.embedded .scenario-add {
  width: 26px;
  height: 26px;
}
@media (max-width: 767px) {
  .scenario-bar.compact {
    gap: 5px 6px;
    padding: 5px 8px;
  }
  .compact .scenario-tab { max-width: 136px; }
  .compact .scenario-commands { gap: 2px; }
  .compact .scenario-commands button { width: 26px; }
}
</style>
