<script>
import { getWorkbenchLiveAssetUrl } from '../../data/cnCharacterPortraits';
import { getCnPetDisplayMeta } from '../../domain/cnLoadoutRecommendations';
import { CN_LIVE_35102511_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';

export const CN_ELEMENT_CATALOG = Object.freeze([
  { id: 0, key: 'wu', label: '无', cssVar: '--el-wu' },
  { id: 1, key: 'fire', label: '火', cssVar: '--el-fire' },
  { id: 2, key: 'wind', label: '风', cssVar: '--el-wind' },
  { id: 3, key: 'earth', label: '地', cssVar: '--el-earth' },
  { id: 4, key: 'wood', label: '木', cssVar: '--el-wood' },
  { id: 5, key: 'ice', label: '冰', cssVar: '--el-ice' },
  { id: 6, key: 'water', label: '水', cssVar: '--el-water' },
  { id: 7, key: 'thunder', label: '雷', cssVar: '--el-thunder' },
  { id: 8, key: 'light', label: '光', cssVar: '--el-light' },
  { id: 9, key: 'dark', label: '暗', cssVar: '--el-dark' },
]);

const ELEMENT_BY_ID = new Map(CN_ELEMENT_CATALOG.map(entry => [entry.id, entry]));
const ELEMENT_ID_BY_LABEL = new Map(CN_ELEMENT_CATALOG.map(entry => [entry.label, entry.id]));

// Extracted from src/data/generated/cn-pet-sources/cn-pc-3217420-planning/pet-source-*.json (pet.element).
const CN_3217420_PET_ELEMENTS = Object.freeze({
  500001: '2', 500002: '6', 500003: '6', 500004: '6', 500006: '1', 500007: '1', 500020: '5', 500021: '5',
  500022: '5', 500023: '4', 500024: '4', 500025: '7|3', 500026: '6|4', 500035: '4', 500037: '1', 500038: '1',
  500039: '1', 500040: '3', 500041: '3', 500042: '3', 500043: '2|8', 500044: '2|8', 500045: '2|8', 500046: '4',
  500047: '4', 500048: '4', 500051: '3', 500052: '3', 500053: '3', 500054: '2|8', 500055: '2|8', 500056: '2|8',
  500057: '7|3', 500058: '1', 500064: '2', 500065: '2', 500066: '6', 500067: '6', 500068: '6', 500069: '7|8',
  500070: '7|8', 500072: '5', 500079: '5', 500080: '5', 500081: '5', 500082: '7|3', 500083: '1|3', 500084: '1|3',
  500085: '1|3', 500091: '7|3', 500092: '2', 500093: '8', 500095: '9', 500096: '9', 500097: '6', 500098: '6',
  500110: '6|4', 500111: '6|4', 500114: '5', 500115: '5', 500116: '5', 500117: '8', 500118: '8', 500120: '2',
  500123: '2', 500124: '2', 500125: '2', 500126: '2', 500127: '2', 500128: '2', 500129: '7', 500130: '7',
  500131: '7', 500132: '3', 500133: '3', 500134: '3', 500135: '3', 500137: '3', 500138: '1|3', 500139: '1|3',
  500140: '1|3', 500147: '4', 500148: '4', 500149: '4', 500156: '1', 500157: '1', 500158: '1', 500164: '7',
  500165: '7', 500166: '7', 500167: '7', 500168: '7', 500173: '7', 500174: '7', 500175: '7', 500179: '9',
  500180: '9', 500181: '9', 500185: '2|8', 500186: '6', 500187: '6', 500206: '8', 500207: '4', 500208: '4',
  500209: '4', 500211: '1', 500212: '1', 500213: '9', 500214: '1', 500215: '1', 500216: '1', 500220: '9|7',
  500231: '7|3', 500244: '1', 500245: '1', 500246: '1', 500247: '7', 500248: '7', 500249: '7', 500254: '5',
  500255: '5', 500256: '5', 500258: '4', 500259: '4', 500260: '4', 500261: '6', 500262: '6', 500263: '6',
  500293: '6|1', 500294: '6|1', 500295: '6|1', 500296: '7|2', 500297: '4', 500298: '4', 500304: '2|6', 500305: '2|6',
  500306: '2|6', 500309: '8', 500313: '8|1', 500320: '9|1', 500321: '9|1', 500353: '2', 500354: '9', 500355: '9',
  500356: '5', 500357: '2|4', 500358: '2|4', 500360: '9|2', 500364: '6|8', 500365: '8', 500366: '8', 500367: '8',
  500368: '2|7', 500369: '2|7', 500370: '2|7', 500371: '2', 500399: '6', 500419: '4|3', 500420: '4|3', 500421: '4|3',
  500467: '3', 500468: '3', 500469: '3', 500470: '3', 500490: '7', 500516: '4', 500517: '4', 500518: '4',
  500537: '4|8', 500544: '2|8', 500557: '9', 500558: '9', 500574: '9|2', 500575: '9|2', 500576: '7|3', 500599: '3',
  500600: '3', 500601: '3', 500602: '9', 500605: '2', 500606: '2', 500609: '1|2', 500610: '1|2', 500611: '1|2',
  500640: '2|8', 500713: '5|3', 500714: '5|3', 500715: '5|3', 500747: '1', 500748: '1', 500750: '9', 500751: '4',
  500752: '6', 500753: '9|1', 500754: '3', 500755: '8|1', 500764: '1', 500765: '1', 500766: '1', 500812: '1|3',
  500813: '1|3', 500814: '1|3', 500815: '9|3', 500816: '9|3', 500817: '1', 500818: '1', 500819: '7', 500820: '7',
  500871: '5', 500896: '4', 500897: '4', 500932: '8', 500933: '8',
});

const kiboPortraitPaths = new Set(
  Object.keys(import.meta.glob('/public/assets/loadout/tex_icon_pet_*.png'))
);

export function resolveCnKiboPortraitUrl(petId, sourceSnapshotId = CN_LIVE_35102511_SOURCE_ID) {
  const id = Number(petId);
  if (!Number.isSafeInteger(id) || id <= 0) return '';
  const meta = getCnPetDisplayMeta(id, sourceSnapshotId);
  const filename = meta?.icon || `tex_icon_pet_${id}.png`;
  const live = getWorkbenchLiveAssetUrl(filename);
  if (live) return live;
  const path = `/assets/loadout/${filename}`;
  return kiboPortraitPaths.has(`/public${path}`) ? path : '';
}

export function getCnElementMeta(elementId) {
  return ELEMENT_BY_ID.get(Number(elementId)) ?? null;
}

export function resolveCnPetElementIds(petId, fallbackElementLabel = '', sourceSnapshotId = CN_LIVE_35102511_SOURCE_ID) {
  const meta = getCnPetDisplayMeta(petId, sourceSnapshotId);
  if (Array.isArray(meta?.elementIds) && meta.elementIds.length) {
    const valid = meta.elementIds.map(Number).filter(id => ELEMENT_BY_ID.has(id));
    if (valid.length) return valid;
  }
  const raw = CN_3217420_PET_ELEMENTS[Number(petId)];
  if (raw) {
    return raw
      .split('|')
      .map(Number)
      .filter(id => ELEMENT_BY_ID.has(id));
  }
  const text = String(fallbackElementLabel ?? '').trim();
  if (!text) return [];
  return text
    .split(/[|/、,\s]+/)
    .map(part => ELEMENT_ID_BY_LABEL.get(part.trim()))
    .filter(id => id != null);
}
</script>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import CnWorkbenchTooltip from './CnWorkbenchTooltip.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  anchorEl: { type: Object, default: null },
  title: { type: String, default: '选择条目' },
  items: { type: Array, default: () => [] },
  selectedValue: { type: [String, Number], default: '' },
  clearLabel: { type: String, default: '' },
  preferredElementIds: { type: Array, default: () => [] },
  showSameElementChip: { type: Boolean, default: false },
  searchPlaceholder: { type: String, default: '搜索名称或编号…' },
  emptyText: { type: String, default: '没有符合条件的条目' },
  testId: { type: String, default: 'cn-entity-picker-popover' },
  theme: { type: String, default: '' },
});

const emit = defineEmits(['select', 'close']);

const popoverRef = ref(null);
const resolvedTheme = computed(() => {
  if (props.theme === 'dark' || props.theme === 'light') return props.theme;
  if (typeof document !== 'undefined') {
    const ancestorTheme = props.anchorEl?.closest?.('[data-theme]')?.getAttribute?.('data-theme');
    if (ancestorTheme === 'dark' || ancestorTheme === 'light') return ancestorTheme;
    const rootTheme = document.documentElement?.getAttribute?.('data-theme');
    if (rootTheme === 'dark' || rootTheme === 'light') return rootTheme;
  }
  return 'light';
});
const searchInputRef = ref(null);
const searchQuery = ref('');
const activeFilter = ref('all');
const brokenAvatars = ref(new Set());
const positionStyle = ref({});

const preferredSet = computed(
  () =>
    new Set(
      (props.preferredElementIds ?? [])
        .map(Number)
        .filter(id => Number.isInteger(id) && id > 0 && ELEMENT_BY_ID.has(id))
    )
);

const normalizedItems = computed(() => {
  const selectedKey = String(props.selectedValue ?? '');
  return (props.items ?? []).map((item, originalIndex) => {
    const rawElements = Array.isArray(item.elementIds)
      ? item.elementIds
      : [item.elementId, item.subElementId].filter(id => id != null);
    const elementIds = [...new Set(rawElements.map(Number).filter(id => ELEMENT_BY_ID.has(id)))];
    const elementMetas = elementIds.map(id => ELEMENT_BY_ID.get(id)).filter(Boolean);
    const valueKey = String(item.value ?? '');
    const isSelected = Boolean(selectedKey) && valueKey === selectedKey;
    const isSameElement =
      preferredSet.value.size > 0 && elementIds.some(id => preferredSet.value.has(id));
    const badge = item.badge || (isSelected ? '当前' : isSameElement ? '同元素' : '');
    const badgeTone = item.badgeTone || (isSelected ? 'ok' : isSameElement ? 'focus' : 'neutral');
    const pinRank = isSelected ? 0 : item.pinned ? 1 : isSameElement ? 2 : 3;
    const searchIndex = [
      item.name,
      item.id,
      item.subtitle,
      badge,
      ...elementMetas.map(meta => meta.label),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return {
      ...item,
      valueKey,
      elementIds,
      elementMetas,
      isSelected,
      isSameElement,
      badge,
      badgeTone,
      pinRank,
      originalIndex,
      searchIndex,
    };
  });
});

const elementCounts = computed(() => {
  const counts = new Map();
  for (const item of normalizedItems.value) {
    for (const id of item.elementIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
});

const sameElementCount = computed(
  () => normalizedItems.value.filter(item => item.isSameElement).length
);

const preferredElementMetas = computed(() =>
  [...preferredSet.value].map(id => ELEMENT_BY_ID.get(id)).filter(Boolean)
);

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const filter = activeFilter.value;
  return normalizedItems.value
    .filter(item => {
      if (filter === 'same' && !item.isSameElement) return false;
      if (typeof filter === 'number' && !item.elementIds.includes(filter)) return false;
      if (q && !item.searchIndex.includes(q)) return false;
      return true;
    })
    .sort((a, b) => a.pinRank - b.pinRank || a.originalIndex - b.originalIndex);
});

function updatePosition() {
  if (typeof window === 'undefined') return;
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  const width = Math.min(352, Math.max(260, vw - 24));
  const maxHeight = Math.min(440, Math.max(240, vh - 24));
  const rect = props.anchorEl?.getBoundingClientRect?.();
  if (!rect) {
    positionStyle.value = {
      top: '72px',
      left: `${Math.max(12, Math.round((vw - width) / 2))}px`,
      width: `${width}px`,
      maxHeight: `${maxHeight}px`,
    };
    return;
  }
  let left = Math.round(rect.right + 8);
  if (left + width > vw - 12) {
    left = Math.round(rect.left - width - 8);
  }
  if (left < 12) {
    left = Math.max(12, Math.min(vw - width - 12, Math.round(rect.left)));
  }
  let top = Math.round(rect.top);
  if (top + maxHeight > vh - 12) {
    top = Math.max(12, vh - maxHeight - 12);
  }
  positionStyle.value = {
    top: `${top}px`,
    left: `${left}px`,
    width: `${width}px`,
    maxHeight: `${maxHeight}px`,
  };
}

function handleSelect(item) {
  if (item.disabled) return;
  emit('select', item.value);
  emit('close');
}

function handleClear() {
  emit('select', '');
  emit('close');
}

function closePopover() {
  emit('close');
}

function markAvatarBroken(valueKey) {
  const next = new Set(brokenAvatars.value);
  next.add(valueKey);
  brokenAvatars.value = next;
}

function handleDocumentPointerDown(event) {
  if (!props.open) return;
  const target = event.target;
  if (popoverRef.value?.contains?.(target)) return;
  if (props.anchorEl?.contains?.(target)) return;
  emit('close');
}

function handleDocumentKeydown(event) {
  if (!props.open) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    emit('close');
    props.anchorEl?.focus?.({ preventScroll: true });
  }
}

watch(
  () => props.open,
  async isOpen => {
    if (typeof document === 'undefined') return;
    if (isOpen) {
      searchQuery.value = '';
      activeFilter.value = 'all';
      updatePosition();
      document.addEventListener('pointerdown', handleDocumentPointerDown, true);
      document.addEventListener('keydown', handleDocumentKeydown, true);
      window.addEventListener('resize', updatePosition);
      await nextTick();
      updatePosition();
      searchInputRef.value?.focus?.({ preventScroll: true });
    } else {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
      document.removeEventListener('keydown', handleDocumentKeydown, true);
      window.removeEventListener('resize', updatePosition);
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  if (typeof document === 'undefined') return;
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  document.removeEventListener('keydown', handleDocumentKeydown, true);
  window.removeEventListener('resize', updatePosition);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="popoverRef"
      class="cn-entity-picker cn-compact-workbench"
      :data-theme="resolvedTheme"
      role="dialog"
      :aria-label="title"
      :data-testid="testId"
      :style="positionStyle"
      @pointerdown.stop
      @click.stop
    >
      <header class="cn-ep-head">
        <strong class="cn-ep-title">{{ title }}</strong>
        <div class="cn-ep-head-actions">
          <button
            v-if="clearLabel && selectedValue !== '' && selectedValue != null"
            type="button"
            class="cn-ep-clear-btn"
            data-testid="cn-picker-clear"
            @click="handleClear"
          >
            {{ clearLabel }}
          </button>
          <button
            type="button"
            class="cn-ep-close"
            aria-label="关闭选择器"
            data-testid="cn-picker-close"
            @click="closePopover"
          >
            ✕
          </button>
        </div>
      </header>

      <div class="cn-ep-search-row">
        <input
          ref="searchInputRef"
          v-model="searchQuery"
          type="search"
          class="cn-ep-search"
          :placeholder="searchPlaceholder"
          :aria-label="searchPlaceholder"
          data-testid="cn-picker-search"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="cn-ep-search-clear"
          aria-label="清空搜索"
          @click="searchQuery = ''"
        >
          ×
        </button>
      </div>

      <div class="cn-ep-chips" role="group" aria-label="元素筛选" data-testid="cn-picker-element-chips">
        <button
          type="button"
          class="cn-ep-chip"
          :class="{ active: activeFilter === 'all' }"
          :aria-pressed="activeFilter === 'all'"
          data-testid="cn-picker-el-all"
          @click="activeFilter = 'all'"
        >
          全部 <span>{{ normalizedItems.length }}</span>
        </button>
        <button
          v-if="showSameElementChip && preferredElementMetas.length"
          type="button"
          class="cn-ep-chip cn-ep-chip-same"
          :class="{ active: activeFilter === 'same' }"
          :aria-pressed="activeFilter === 'same'"
          data-testid="cn-picker-el-same"
          @click="activeFilter = activeFilter === 'same' ? 'all' : 'same'"
        >
          <span class="cn-ep-dots" aria-hidden="true">
            <i
              v-for="meta in preferredElementMetas"
              :key="meta.id"
              class="cn-ep-dot"
              :style="{ background: `var(${meta.cssVar})` }"
            />
          </span>
          同元素 <span>{{ sameElementCount }}</span>
        </button>
        <button
          v-for="el in CN_ELEMENT_CATALOG"
          :key="el.id"
          type="button"
          class="cn-ep-chip"
          :class="{
            active: activeFilter === el.id,
            empty: !(elementCounts.get(el.id) ?? 0),
          }"
          :aria-pressed="activeFilter === el.id"
          :style="{ '--chip-el': `var(${el.cssVar})` }"
          :data-testid="`cn-picker-el-${el.id}`"
          @click="activeFilter = activeFilter === el.id ? 'all' : el.id"
        >
          <i class="cn-ep-dot" :style="{ background: `var(${el.cssVar})` }" aria-hidden="true" />
          {{ el.label }}
        </button>
      </div>

      <div class="cn-ep-list" role="listbox" :aria-label="title" data-testid="cn-picker-list">
        <button
          v-for="item in filteredItems"
          :key="item.valueKey"
          type="button"
          role="option"
          class="cn-ep-item"
          :class="{
            selected: item.isSelected,
            'same-element': item.isSameElement,
            disabled: item.disabled,
          }"
          :aria-selected="item.isSelected"
          :disabled="item.disabled || undefined"
          :data-cn-tooltip="item.disabledReason || item.name"
          :data-testid="`cn-picker-option-${item.id ?? item.valueKey}`"
          :data-same-element="item.isSameElement ? 'true' : 'false'"
          @click="handleSelect(item)"
        >
          <span class="cn-ep-avatar" aria-hidden="true">
            <img
              v-if="item.avatarUrl && !brokenAvatars.has(item.valueKey)"
              :src="item.avatarUrl"
              alt=""
              @error="markAvatarBroken(item.valueKey)"
            />
            <span v-else>{{ String(item.name || '?').slice(0, 1) }}</span>
          </span>
          <span class="cn-ep-copy">
            <span class="cn-ep-name-row">
              <strong>{{ item.name }}</strong>
              <span
                v-if="item.badge"
                class="cn-ep-badge"
                :class="`tone-${item.badgeTone}`"
              >
                {{ item.badge }}
              </span>
            </span>
            <span class="cn-ep-meta">
              <span
                v-for="meta in item.elementMetas"
                :key="meta.id"
                class="cn-ep-el-tag"
                :style="{ '--tag-el': `var(${meta.cssVar})` }"
              >
                <i class="cn-ep-dot" :style="{ background: `var(${meta.cssVar})` }" aria-hidden="true" />
                {{ meta.label }}
              </span>
              <span v-if="item.subtitle" class="cn-ep-sub">{{ item.subtitle }}</span>
            </span>
          </span>
        </button>
        <p v-if="!filteredItems.length" class="cn-ep-empty" data-testid="cn-picker-empty">
          {{ emptyText }}
        </p>
      </div>
      <CnWorkbenchTooltip :theme="resolvedTheme" />
    </div>
  </Teleport>
</template>

<style scoped>
.cn-entity-picker {
  position: fixed;
  z-index: 4200;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  box-sizing: border-box;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card, 6px);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  box-shadow: 0 12px 32px rgba(26, 24, 21, 0.18);
  overflow: hidden;
}

.cn-ep-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--line);
}

.cn-ep-title {
  font-family: var(--f-display);
  font-size: 13px;
  font-weight: 700;
  color: var(--ink);
  letter-spacing: 0.02em;
}

.cn-ep-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.cn-ep-clear-btn {
  padding: 2px 7px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn, 4px);
  background: var(--panel);
  color: var(--mark-deep, var(--mark));
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.cn-ep-clear-btn:hover {
  border-color: var(--mark);
  background: var(--mark-soft);
}

.cn-ep-close {
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: var(--r-btn, 4px);
  background: var(--panel);
  color: var(--body);
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
}

.cn-ep-close:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}

.cn-ep-search-row {
  position: relative;
  display: flex;
  align-items: center;
}

.cn-ep-search {
  width: 100%;
  height: 28px;
  padding: 0 26px 0 9px;
  border: 1px solid var(--line-field, var(--line-strong));
  border-radius: var(--r-ctl, 4px);
  background: var(--panel);
  color: var(--ink);
  font: inherit;
  font-size: 12px;
  box-sizing: border-box;
}

.cn-ep-search:focus {
  outline: none;
  border-color: var(--focus);
  background: var(--surface);
}

.cn-ep-search-clear {
  position: absolute;
  right: 4px;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 14px;
  cursor: pointer;
}

.cn-ep-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.cn-ep-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 7px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--panel);
  color: var(--body);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}

.cn-ep-chip:hover {
  border-color: var(--chip-el, var(--focus));
  color: var(--ink);
}

.cn-ep-chip.active {
  border-color: var(--chip-el, var(--focus));
  background: color-mix(in srgb, var(--chip-el, var(--focus)) 16%, var(--surface));
  color: var(--ink);
  font-weight: 600;
}

.cn-ep-chip.cn-ep-chip-same {
  border-color: color-mix(in srgb, var(--focus) 45%, var(--line));
}

.cn-ep-chip.empty {
  opacity: 0.48;
}

.cn-ep-chip span {
  font-family: var(--f-mono);
  font-size: 10px;
  color: var(--muted);
}

.cn-ep-dots {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.cn-ep-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  flex: 0 0 7px;
}

.cn-ep-list {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: start;
  gap: 5px;
  overflow-y: auto;
  padding-right: 2px;
  scrollbar-width: thin;
  scrollbar-color: var(--line-strong) var(--panel);
}

.cn-ep-item {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 5px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn, 4px);
  background: var(--panel);
  color: var(--ink);
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease;
}

.cn-ep-item:hover:not(:disabled) {
  border-color: var(--focus);
  background: var(--wash, var(--surface));
}

.cn-ep-item.selected {
  border-color: var(--ok, var(--focus));
  background: color-mix(in srgb, var(--ok, var(--focus)) 13%, var(--surface));
}

.cn-ep-item.same-element:not(.selected) {
  border-color: color-mix(in srgb, var(--focus) 40%, var(--line));
}

.cn-ep-item.disabled {
  opacity: 0.56;
  cursor: not-allowed;
}

.cn-ep-avatar {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  border-radius: 50%;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
  font-weight: 700;
  overflow: hidden;
}

.cn-ep-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cn-ep-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}

.cn-ep-name-row {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.cn-ep-name-row strong {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cn-ep-badge {
  flex: 0 0 auto;
  padding: 0 4px;
  border-radius: 3px;
  font-size: 10px;
  line-height: 15px;
  font-weight: 600;
}

.cn-ep-badge.tone-ok {
  background: var(--ok-soft, color-mix(in srgb, var(--ok) 16%, var(--surface)));
  color: var(--ok);
}

.cn-ep-badge.tone-focus {
  background: var(--focus-soft, color-mix(in srgb, var(--focus) 14%, var(--surface)));
  color: var(--focus);
}

.cn-ep-badge.tone-neutral {
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--muted);
}

.cn-ep-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  font-size: 10px;
  color: var(--muted);
}

.cn-ep-el-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--body);
}

.cn-ep-sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cn-ep-empty {
  grid-column: 1 / -1;
  margin: 12px 0;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

@media (max-width: 420px) {
  .cn-ep-list {
    grid-template-columns: 1fr;
  }
}
</style>
