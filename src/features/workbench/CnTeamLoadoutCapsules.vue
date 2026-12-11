<template>
  <div class="cn-team-capsules" role="group" aria-label="队伍角色与奇波配装胶囊" data-testid="cn-team-loadout-capsules">
    <button
      v-for="(slot, idx) in slots"
      :key="slot.slotId ?? idx"
      type="button"
      class="cn-loadout-capsule"
      :class="{
        empty: slot.characterId == null,
        active: slot.characterId != null && slot.characterId === activeCharacterId,
      }"
      :style="{ '--cap-color': `var(${slotColorVar(idx)})` }"
      :data-testid="`cn-team-capsule-${idx}`"
      @click="handleClick(slot, idx)"
    >
      <span class="cn-cap-index">{{ idx + 1 }}</span>
      <template v-if="heroFor(slot.characterId)">
        <strong class="cn-cap-hero">{{ heroFor(slot.characterId).name }}</strong>
        <span class="cn-cap-sep" aria-hidden="true">+</span>
        <span class="cn-cap-pet">{{ petNameFor(slot.characterId) || '无奇波' }}</span>
      </template>
      <span v-else class="cn-cap-empty">空位</span>
    </button>
  </div>
</template>

<script setup>
const SLOT_VARS = ['--slot-a', '--slot-b', '--slot-c'];

const props = defineProps({
  slots: { type: Array, default: () => [] },
  heroes: { type: Array, default: () => [] },
  pets: { type: Array, default: () => [] },
  petByCharacter: { type: Object, default: () => ({}) },
  activeCharacterId: { type: Number, default: null },
});

const emit = defineEmits(['open-character']);

function slotColorVar(idx) {
  return SLOT_VARS[idx % SLOT_VARS.length];
}

function heroFor(characterId) {
  if (characterId == null) return null;
  return props.heroes.find(h => Number(h.characterId) === Number(characterId)) ?? null;
}

function petNameFor(characterId) {
  const petId = props.petByCharacter?.[characterId]?.petId;
  if (!petId) return '';
  return props.pets.find(p => Number(p.id) === Number(petId))?.name ?? '';
}

function handleClick(slot, idx) {
  emit('open-character', { slotIndex: idx, characterId: slot.characterId ?? null });
}
</script>

<style scoped>
.cn-team-capsules {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.cn-loadout-capsule {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 26px;
  padding: 2px 8px;
  border: 1px solid var(--line-strong);
  border-left: 3px solid var(--cap-color, var(--slot-a));
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.cn-loadout-capsule:hover {
  background: var(--wash);
}

.cn-loadout-capsule.active {
  border-color: var(--cap-color, var(--slot-a));
  background: color-mix(in srgb, var(--cap-color, var(--slot-a)) 11%, var(--surface));
}

.cn-loadout-capsule.empty {
  border-style: dashed;
  color: var(--muted);
}

.cn-cap-index {
  font-family: var(--f-mono);
  font-size: 10px;
  color: var(--muted);
}

.cn-cap-hero {
  font-weight: 600;
}

.cn-cap-sep {
  color: var(--muted);
  font-size: 11px;
}

.cn-cap-pet {
  color: var(--body);
  font-size: 11px;
}

.cn-cap-empty {
  font-size: 11px;
}
</style>
