<template>
  <select
    :aria-label="`队伍位置 ${index + 1}角色`"
    :data-testid="index === 0 ? 'workbench-cn-character' : `workbench-cn-character-${index}`"
    :value="currentValue"
    @change="changeSlot"
  >
    <option value="">{{ currentValue ? '移出队伍' : '选择角色' }}</option>
    <option v-for="hero in heroes" :key="hero.ownerKey" :value="hero.ownerKey"
      :disabled="slots.some((slot, position) => position !== index && slot.characterId === hero.characterId)">
      {{ hero.name }}
    </option>
  </select>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  index: { type: Number, required: true },
  slots: { type: Array, required: true },
  heroes: { type: Array, required: true },
});
const emit = defineEmits(['change-slot']);
const currentValue = computed(() => {
  const id = props.slots[props.index]?.characterId;
  return id ? `hero:${id}` : '';
});

function changeSlot(event) {
  const select = event.currentTarget;
  const requested = select.value;
  // A slot with scheduled actions may reject the change. The parent owns the selection.
  select.value = currentValue.value;
  emit('change-slot', props.index, requested);
}
</script>
