<template>
  <div ref="controls" class="team-slots" role="group" aria-label="出战队伍">
    <label v-for="(slot, index) in slots" :key="slot.slotId">
      <span aria-hidden="true">队伍位置 {{ index + 1 }}</span>
      <CnPlanningCharacterSelect :index="index" :slots="slots" :heroes="heroes"
        @change-slot="(position, ownerKey) => emit('change-slot', position, ownerKey)" />
    </label>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import CnPlanningCharacterSelect from './CnPlanningCharacterSelect.vue';

defineProps({
  slots: { type: Array, required: true },
  heroes: { type: Array, required: true },
});
const emit = defineEmits(['change-slot']);
const controls = ref(null);

function openSlot(index) {
  const select = controls.value?.querySelectorAll('select')[index];
  if (!select) return;
  select.focus({ preventScroll: true });
  try { select.showPicker?.(); } catch { /* Focus also supports native keyboard selection. */ }
}

defineExpose({ openSlot });
</script>

<style scoped>
.team-slots { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; font-family: var(--f-sans); }
label { display: grid; gap: 4px; min-width: 0; color: var(--body); font-size: 12px; }
select {
  min-width: 0;
  padding: 5px 6px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
}
</style>
