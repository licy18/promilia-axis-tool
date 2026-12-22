<template>
  <details
    ref="detailsEl"
    class="native-equipment"
    :open="detailsOpen || undefined"
    @toggle="onDetailsToggle"
  >
    <summary>装备强化与品质</summary>
    <p>{{ participating ? '当前客户端装配属性参与参考计算；未支持的触发效果会显示缺口。' : '装备属性预览；暂不计入当前工作台模拟。' }}</p>
    <p v-if="loadError" role="alert">{{ loadError }}</p>
    <template v-if="catalog">
      <div class="equipment-cards">
        <article
          v-for="slot in slots"
          :key="slot.id"
          class="equipment-card"
          :class="{
            'is-equipped': Boolean(selected(slot.id)),
            'is-slot-focused': highlightedSlotId === slot.id,
          }"
          :data-testid="`cn-equip-card-${slot.id}`"
        >
          <header class="equipment-card-head">
            <span class="slot-badge">{{ slot.name }}</span>
            <span v-if="selectedSetName(slot.id)" class="set-chip">{{ selectedSetName(slot.id) }}</span>
            <select
              class="cn-sr-only"
              :value="selected(slot.id)?.id ?? ''"
              :aria-label="`${slot.name}装备`"
              @change="choose(slot.id, $event.target.value)"
            >
              <option value="">未装备</option>
              <option v-for="item in items(slot.id)" :key="item.id" :value="item.id">{{ item.displayName }}</option>
            </select>
          </header>

          <CnDrawerPicker
            :model-value="selected(slot.id)?.id ?? ''"
            :options="slotPickerOptions(slot.id)"
            :secondary-chips="slotRarityChips(slot.id)"
            :placeholder="`选择${slot.name}（支持套装与散件筛选）`"
            :search-placeholder="`搜索${slot.name}名称、套装或 ID…`"
            empty-option-label="卸下"
            :aria-label="`${slot.name}选择`"
            :trigger-test-id="`cn-equip-picker-${slot.id}`"
            compact
            clearable
            @update:model-value="choose(slot.id, $event)"
          />

          <div v-if="selected(slot.id)" class="equipment-controls">
            <div class="equip-ctrl-row">
              <span class="equip-ctrl-label">强化</span>
              <select
                class="cn-sr-only"
                :value="selected(slot.id).level"
                :aria-label="`${slot.name}强化`"
                @change="change(slot.id, 'level', $event.target.value)"
              >
                <option v-for="level in levels(selected(slot.id).id)" :key="level" :value="level">+{{ level }}</option>
              </select>
              <CnLevelSliderInput
                class="equip-level-slider"
                :model-value="selected(slot.id).level"
                :allowed-values="levels(selected(slot.id).id)"
                :input-aria-label="`${slot.name}强化等级`"
                :slider-aria-label="`${slot.name}强化滑条`"
                :presets="levelPresets(selected(slot.id).id).map(lv => ({ label: `+${lv}`, value: lv }))"
                @update:model-value="change(slot.id, 'level', $event)"
              />
            </div>

            <div class="equip-ctrl-row">
              <span class="equip-ctrl-label">品质</span>
              <select
                class="cn-sr-only"
                :value="selected(slot.id).quality"
                :aria-label="`${slot.name}品质`"
                @change="change(slot.id, 'quality', $event.target.value)"
              >
                <option :value="0">基础</option>
                <option v-for="quality in catalog.tables.accessory_quality" :key="quality.id" :value="quality.id">
                  {{ quality.displayName }}
                </option>
              </select>
              <div class="equip-chip-group" role="group" :aria-label="`${slot.name}品质选择`">
                <button
                  type="button"
                  class="equip-chip"
                  :class="{ active: selected(slot.id).quality === 0 }"
                  @click="change(slot.id, 'quality', 0)"
                >
                  基础
                </button>
                <button
                  v-for="quality in catalog.tables.accessory_quality"
                  :key="quality.id"
                  type="button"
                  class="equip-chip"
                  :class="[
                    `is-q-${quality.id}`,
                    { active: selected(slot.id).quality === quality.id },
                  ]"
                  @click="change(slot.id, 'quality', quality.id)"
                >
                  {{ quality.displayName }}
                </button>
              </div>
            </div>

            <div class="equip-ctrl-row">
              <span class="equip-ctrl-label">星级</span>
              <select
                class="cn-sr-only"
                :value="selected(slot.id).grade"
                :aria-label="`${slot.name}品阶`"
                @change="change(slot.id, 'grade', $event.target.value)"
              >
                <option v-for="grade in grades(selected(slot.id).id)" :key="grade" :value="grade">{{ grade }}</option>
              </select>
              <div class="equip-chip-group" role="group" :aria-label="`${slot.name}星级选择`">
                <button
                  v-for="grade in grades(selected(slot.id).id)"
                  :key="grade"
                  type="button"
                  class="equip-chip"
                  :class="{ active: selected(slot.id).grade === grade }"
                  @click="change(slot.id, 'grade', grade)"
                >
                  {{ grade }}星
                </button>
              </div>
            </div>
          </div>
        </article>
      </div>

      <p v-if="preview.error" role="alert">{{ preview.error }}</p>
      <div v-else class="attributes">
        <span v-for="attribute in preview.attributes" :key="attribute.id">{{ attributeName(attribute.id) }}：{{ displayValue(attribute) }}</span>
        <div v-for="item in preview.items" :key="item.item.id">
          <small v-for="entry in item.skillEntries" :key="entry.subAttrId">
            {{ entry.skill.displayName }} Lv.{{ entry.skill.skillLv }} · {{ entry.locked ? `${entry.star}星解锁` : '已解锁，按合并等级计算' }}
          </small>
        </div>
        <small v-for="entry in preview.mergedSkillEntries" :key="entry.skillEntryId">
          {{ entry.row.displayName }} {{ entry.mergeReady ? `合计 Lv.${entry.level}` : '合并规则待核' }}：{{ entry.attributes.length ? '静态属性已计入' : '无静态属性' }}{{ entry.dynamic ? (gradeActive(entry) ? '，触发效果已接入' : '，触发效果待接入') : '' }}
        </small>
        <small v-for="set in preview.setActivations" :key="`${set.setId}-${set.pieces}`">
          {{ catalog.tables.accessory_set.find(s => s.id === set.setId)?.displayName }} {{ set.pieces }} 件套：{{ set.dynamic ? (setActive(set) ? '触发效果已接入' : !participating && supportedSets.has(set.setId) ? '触发已支持，需三测事件数据' : '触发效果待接入') : '静态属性已计入' }}
        </small>
      </div>
    </template>
  </details>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, shallowRef, ref, watch } from 'vue';
import { resolveNativeEquipment } from '../../domain/nativeEquipment';
import { CN_MARK_ELEMENT_NAMES, CN_MARK_LABELS } from '../../domain/cnCommonMarks';
import { buildCnDefaultEquipmentSelection } from '../../domain/cnLoadoutDefaults';
import { getHeroEquipmentRecommendations } from '../../domain/cnLoadoutRecommendations';
import eventEffects from '../../data/generated/cn-equipment-event-effects.json';
import CnDrawerPicker from './CnDrawerPicker.vue';
import CnLevelSliderInput from './CnLevelSliderInput.vue';

const supportedSets = new Set(eventEffects.sets.filter(s => s.supported).map(s => s.setId));

const props = defineProps({
  selections: { type: Array, default: () => [] },
  sourceCatalog: { type: Object, default: null },
  resolvedEffects: { type: Array, default: () => [] },
  characterId: { type: Number, default: 101010 },
  participating: Boolean,
  defaultOpen: Boolean,
  focusSlotId: { type: Number, default: null },
  focusNonce: { type: Number, default: 0 },
});

const emit = defineEmits(['change']);
const detailsEl = ref(null);
const detailsOpen = ref(Boolean(props.defaultOpen || props.focusSlotId != null));
const highlightedSlotId = ref(null);
let focusTimer = null;
const fallbackCatalog = shallowRef(null);
const loadError = ref('');
const catalog = computed(() => props.sourceCatalog ?? fallbackCatalog.value);
const slots = [
  { id: 1, name: '武器' },
  { id: 2, name: '上装' },
  { id: 3, name: '下装' },
  { id: 4, name: '耳饰' },
  { id: 5, name: '戒指' },
];

const gradeActive = entry =>
  props.resolvedEffects.some(e => e.origin === 'equipment-grade' && e.skillEntryId === entry.skillEntryId && e.level === entry.level);
const setActive = set =>
  props.resolvedEffects.some(e => e.origin === 'equipment-set' && e.setId === set.setId && e.skillId === set.skillId);

async function loadCatalog(event) {
  if (!event?.target?.open || catalog.value) return;
  try {
    fallbackCatalog.value = (await import('../../data/generated/cn-equipment-catalog.json')).default;
  } catch {
    loadError.value = '三测装备数据加载失败，请重新展开重试。';
  }
}

function onDetailsToggle(event) {
  detailsOpen.value = Boolean(event?.target?.open);
  loadCatalog(event);
}

async function focusRequestedSlot(slotId) {
  if (slotId == null) return;
  const numericId = Number(slotId);
  if (!Number.isSafeInteger(numericId)) return;
  detailsOpen.value = true;
  if (detailsEl.value) detailsEl.value.open = true;
  if (!catalog.value) {
    await loadCatalog({ target: { open: true } });
  }
  highlightedSlotId.value = numericId;
  if (focusTimer) clearTimeout(focusTimer);
  focusTimer = setTimeout(() => {
    highlightedSlotId.value = null;
    focusTimer = null;
  }, 1500);
  await nextTick();
  const card = detailsEl.value?.querySelector?.(`[data-testid="cn-equip-card-${numericId}"]`);
  if (card && typeof card.scrollIntoView === 'function') {
    card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

watch(
  [() => props.focusSlotId, () => props.focusNonce],
  ([slotId]) => {
    if (slotId != null) focusRequestedSlot(slotId);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (focusTimer) clearTimeout(focusTimer);
});

const setMap = computed(() => new Map((catalog.value?.tables.accessory_set ?? []).map(s => [s.id, s])));
const heroRow = computed(() => catalog.value?.tables.hero?.find(h => h.id === props.characterId) ?? null);
const mainAttrByGroup = computed(() => {
  const map = new Map();
  for (const row of catalog.value?.tables.accessory_main ?? []) {
    if (!map.has(row.groupId)) map.set(row.groupId, row);
  }
  return map;
});

function resolveItemElement(acc) {
  if (!acc?.elementAttr) return null;
  const row = mainAttrByGroup.value.get(acc.elementAttr);
  const infoId = Number(row?.battleInfo);
  if (!Number.isSafeInteger(infoId) || infoId < 52 || infoId > 60) return null;
  const elementId = infoId - 51;
  const sym = CN_MARK_ELEMENT_NAMES[elementId];
  const label = CN_MARK_LABELS[sym];
  if (!sym || !label) return null;
  return { elementId, sym, label, cssVar: `--el-${sym}` };
}

const items = slot => catalog.value.tables.accessory.filter(i => i.type === slot);
const item = id => catalog.value.tables.accessory.find(i => i.id === id);
const selected = slot => props.selections.find(s => item(s.id)?.type === slot);
const selectedSetName = slot => {
  const sel = selected(slot);
  const setId = sel ? item(sel.id)?.setId : 0;
  return setId ? setMap.value.get(setId)?.displayName ?? '' : '';
};

const levels = id =>
  catalog.value.tables.accessory_level.filter(r => r.accessoryId === id).map(r => r.level).sort((a, b) => a - b);
const grades = id =>
  [0, ...catalog.value.tables.accessory_upgrade.filter(r => r.rarity === item(id).rarity).map(r => r.grade)].sort((a, b) => a - b);

function levelPresets(id) {
  const all = levels(id);
  if (!all.length) return [];
  const targets = [0, 12, 15, 20];
  const picks = [];
  for (const t of targets) {
    if (all.includes(t) && !picks.includes(t)) picks.push(t);
  }
  const maxLv = all[all.length - 1];
  if (!picks.includes(maxLv)) picks.push(maxLv);
  if (!picks.includes(all[0])) picks.unshift(all[0]);
  return picks.slice(0, 4);
}

function canStepLevel(slot, delta) {
  const sel = selected(slot);
  if (!sel) return false;
  const all = levels(sel.id);
  const idx = all.indexOf(sel.level);
  return idx >= 0 && idx + delta >= 0 && idx + delta < all.length;
}

function stepLevel(slot, delta) {
  const sel = selected(slot);
  if (!sel) return;
  const all = levels(sel.id);
  const idx = all.indexOf(sel.level);
  if (idx >= 0 && idx + delta >= 0 && idx + delta < all.length) {
    change(slot, 'level', all[idx + delta]);
  }
}

function slotRarityChips(slot) {
  const rarities = [...new Set(items(slot).map(i => i.rarity).filter(r => r > 0))].sort((a, b) => b - a);
  const hasBasic = items(slot).some(i => !i.rarity);
  return [...rarities.map(r => `R${r}`), ...(hasBasic ? ['基础'] : [])];
}

function slotPickerOptions(slot) {
  const equipRec = getHeroEquipmentRecommendations(
    catalog.value,
    props.characterId,
    slot,
    props.selections,
  );
  const recById = equipRec.byId;
  const otherSetCounts = equipRec.otherSetCountsBySetId;
  const curId = selected(slot)?.id ?? null;

  return items(slot).map(acc => {
    const setName = acc.setId ? setMap.value.get(acc.setId)?.displayName ?? '' : '';
    const otherCount = acc.setId ? (otherSetCounts[acc.setId] ?? 0) : 0;
    const elInfo = resolveItemElement(acc);
    const isCurrent = curId === acc.id;
    const recEntry = recById[acc.id] ?? null;
    const recommended = Boolean(recEntry) || otherCount > 0 || isCurrent;
    let recommendedTag = '';
    let recommendedTone = 'focus';
    if (recEntry && otherCount > 0) {
      recommendedTag = `${recEntry.label} · 凑${otherCount + 1}件`;
      recommendedTone = 'mark';
    } else if (recEntry) {
      recommendedTag = recEntry.label || '官方推荐';
      recommendedTone = recEntry.maxCaseId >= 3 ? 'mark' : 'focus';
    } else if (otherCount > 0) {
      recommendedTag = `已穿套装 (凑${otherCount + 1}件)`;
      recommendedTone = 'mark';
    } else if (isCurrent) {
      recommendedTag = '当前';
      recommendedTone = 'ok';
    }
    const recRank = recEntry
      ? 20000 + (acc.rarity ?? 0) * 1000 + recEntry.maxCaseId * 100 - recEntry.order
      : 0;
    return {
      value: acc.id,
      label: acc.displayName,
      sublabel: setName ? `套装 · ${setName}` : acc.displayDescription ? acc.displayDescription.replace(/\s+/g, ' ') : `散件 · #${acc.id}`,
      badge: acc.rarity ? `R${acc.rarity}` : '基础',
      category: setName || '散件',
      secondaryGroup: acc.rarity ? `R${acc.rarity}` : '基础',
      elementTokens: elInfo ? [{ label: elInfo.label, cssVar: elInfo.cssVar }] : [],
      recommended,
      recommendedTag,
      recommendedTone,
      sortRank: recEntry
        ? recRank
        : (otherCount > 0 ? 5000 + otherCount * 200 : 0) + (isCurrent ? 1000 : 0) + (acc.rarity ?? 0) * 10,
      keywords: `${acc.id} ${acc.displayName} ${setName} ${recommendedTag} ${elInfo?.label ?? ''}`,
    };
  });
}

function choose(slot, value) {
  const prev = selected(slot);
  const next = props.selections.filter(s => item(s.id)?.type !== slot);
  if (value !== '' && value !== null && value !== undefined) {
    const id = Number(value);
    if (!prev && catalog.value) {
      next.push(buildCnDefaultEquipmentSelection(catalog.value, id));
    } else {
      const availLevels = levels(id);
      const level = prev && availLevels.includes(prev.level) ? prev.level : (availLevels.at(-1) ?? 0);
      const availGrades = grades(id);
      const grade = prev && availGrades.includes(prev.grade) ? prev.grade : 0;
      next.push({ id, level, quality: prev?.quality ?? 5, grade });
    }
  }
  emit('change', next);
}

function change(slot, key, value) {
  emit(
    'change',
    props.selections.map(s => (item(s.id)?.type === slot ? { ...s, [key]: Number(value) } : s)),
  );
}

const preview = computed(() => {
  if (!catalog.value) return { items: [], attributes: [] };
  try {
    return resolveNativeEquipment({ selections: props.selections, catalog: catalog.value });
  } catch (error) {
    return { error: error.message };
  }
});

const attributeName = id => catalog.value.tables.battle_info.find(r => r.attrVal === id)?.displayName ?? String(id);
function displayValue(attribute) {
  const ratio = catalog.value.tables.battle_info.find(r => r.attrVal === attribute.id)?.isRatio === 1;
  return `${Number((attribute.value / (ratio ? 100 : 1)).toFixed(4))}${ratio ? '%' : ''}`;
}
</script>

<style scoped>
.native-equipment {
  padding: 10px 0;
  border-top: 1px solid var(--line);
  color: var(--ink);
  font-family: var(--f-sans);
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
  opacity: 0;
  pointer-events: none;
}

summary {
  cursor: pointer;
  font-weight: 600;
  font-size: 13px;
  color: var(--ink);
}

p,
small {
  font-size: 12px;
  color: var(--muted);
}

.equipment-cards {
  display: grid;
  gap: 8px;
  margin: 8px 0 10px;
}

.equipment-card {
  display: grid;
  gap: 7px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
}

.equipment-card.is-equipped {
  border-color: var(--line-strong);
  background: var(--surface);
}

.equipment-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.slot-badge {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
}

.set-chip {
  padding: 1px 6px;
  border-radius: var(--r-btn);
  background: var(--focus-soft);
  color: var(--focus);
  font-size: 10px;
  font-weight: 600;
}

.equipment-controls {
  display: grid;
  gap: 6px;
  padding-top: 4px;
  border-top: 1px dashed var(--line);
}

.equip-ctrl-row {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr);
  align-items: center;
  gap: 6px;
}

.equip-ctrl-label {
  font-size: 11px;
  color: var(--muted);
}

.equip-level-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.equip-step-btn {
  width: 24px;
  height: 24px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font-size: 12px;
  cursor: pointer;
}

.equip-step-btn:hover:not(:disabled) {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--focus);
}

.equip-step-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.equip-level-val {
  min-width: 30px;
  text-align: center;
  font-family: var(--f-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}

.equip-presets,
.equip-chip-group {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}

.equip-chip {
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
}

.equip-chip:hover:not(.active) {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--focus);
}

.equip-chip.active {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 700;
}

.equip-chip.is-q-3:not(.active) {
  border-color: var(--sec01);
  color: var(--sec01);
}

.equip-chip.is-q-4:not(.active) {
  border-color: var(--kibo-3);
  color: var(--kibo-3);
}

.equip-chip.is-q-5:not(.active) {
  border-color: var(--sec04);
  color: var(--sec04);
}

.attributes {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
}

small {
  display: block;
}

[role='alert'] {
  color: var(--mark-deep);
}

.equipment-card.is-slot-focused {
  border-color: var(--mark);
  border-left: 3px solid var(--mark);
  box-shadow: 0 0 0 2px var(--mark-soft);
}
</style>
