<template>
  <span class="cn-character-picker-host">
    <button
      ref="triggerRef"
      type="button"
      class="cn-entity-picker-trigger"
      :aria-label="triggerAriaLabel"
      :data-cn-tooltip="triggerAriaLabel || undefined"
      aria-haspopup="dialog"
      :aria-expanded="popoverOpen"
      :data-testid="`cn-character-picker-trigger-${index}`"
      @click.stop="togglePopover"
    />
    <select
      class="cn-sr-only"
      tabindex="-1"
      :aria-label="`队伍位置 ${index + 1}角色`"
      :data-testid="index === 0 ? 'workbench-cn-character' : `workbench-cn-character-${index}`"
      :value="currentValue"
      @change="changeSlot"
    >
      <option value="">{{ currentValue ? '移出队伍' : '选择角色' }}</option>
      <option
        v-for="hero in heroes"
        :key="hero.ownerKey"
        :value="hero.ownerKey"
        :disabled="slots.some((slot, position) => position !== index && slot.characterId === hero.characterId)"
      >
        {{ hero.name }}
      </option>
    </select>
    <CnEntityPickerPopover
      :open="popoverOpen"
      :anchor-el="triggerRef"
      :title="`队伍位置 ${index + 1} · 选择角色`"
      :items="pickerItems"
      :selected-value="currentValue"
      clear-label="移出队伍"
      search-placeholder="搜索角色名称、元素或编号…"
      empty-text="没有符合条件的角色"
      :test-id="`cn-character-picker-popover-${index}`"
      @select="handleSelect"
      @close="popoverOpen = false"
    />
  </span>
</template>

<script setup>
import { computed, ref } from 'vue';
import { getWorkbenchCharacterPortraitUrl } from '../../data/cnCharacterPortraits';
import CnEntityPickerPopover from './CnEntityPickerPopover.vue';

const props = defineProps({
  index: { type: Number, required: true },
  slots: { type: Array, required: true },
  heroes: { type: Array, required: true },
  sourceSnapshotId: String,
});
const emit = defineEmits(['change-slot']);

const triggerRef = ref(null);
const popoverOpen = ref(false);

const currentHero = computed(() => {
  const id = props.slots[props.index]?.characterId;
  return id ? props.heroes.find(hero => Number(hero.characterId) === Number(id)) ?? null : null;
});

const currentValue = computed(() => {
  const id = props.slots[props.index]?.characterId;
  return id ? `hero:${id}` : '';
});

const triggerAriaLabel = computed(() =>
  currentHero.value
    ? `更换队伍位置 ${props.index + 1}角色（当前：${currentHero.value.name}）`
    : `选择队伍位置 ${props.index + 1}角色`
);

const pickerItems = computed(() =>
  props.heroes.map(hero => {
    const otherSlotIndex = props.slots.findIndex(
      (slot, position) => position !== props.index && Number(slot.characterId) === Number(hero.characterId)
    );
    const inOtherSlot = otherSlotIndex >= 0;
    const isCurrent = Number(props.slots[props.index]?.characterId) === Number(hero.characterId);
    const elementIds = [hero.elementId, hero.subElementId].filter(
      id => Number.isInteger(Number(id)) && Number(id) >= 0
    );
    return {
      value: hero.ownerKey,
      id: hero.characterId,
      name: hero.name,
      elementIds,
      avatarUrl: getWorkbenchCharacterPortraitUrl(hero.characterId,props.sourceSnapshotId),
      pinned: isCurrent || inOtherSlot,
      badge: isCurrent ? '当前' : inOtherSlot ? `位置 ${otherSlotIndex + 1}` : '',
      badgeTone: isCurrent ? 'ok' : inOtherSlot ? 'neutral' : 'neutral',
      disabled: inOtherSlot,
      disabledReason: inOtherSlot ? `已在队伍位置 ${otherSlotIndex + 1}` : '',
    };
  })
);

function togglePopover() {
  popoverOpen.value = !popoverOpen.value;
}

function handleSelect(value) {
  emit('change-slot', props.index, value ?? '');
}

function changeSlot(event) {
  const select = event.currentTarget;
  const requested = select.value;
  // A slot with scheduled actions may reject the change. The parent owns the selection.
  select.value = currentValue.value;
  emit('change-slot', props.index, requested);
}
</script>

<style scoped>
.cn-character-picker-host {
  position: absolute;
  inset: 0;
  display: block;
}

.cn-entity-picker-trigger {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.cn-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
  pointer-events: none;
}
</style>
