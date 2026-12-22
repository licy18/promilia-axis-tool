<template>
  <div
    ref="rootEl"
    class="cn-drawer-picker"
    :class="{ 'is-open': isOpen, 'is-disabled': disabled, 'is-compact': compact }"
  >
    <input
      v-if="searchTestId && !isOpen"
      v-model="query"
      type="search"
      class="cn-sr-only"
      :data-testid="searchTestId"
      :aria-label="`${ariaLabel || placeholder}筛选`"
      tabindex="-1"
    />

    <div class="cn-picker-trigger-row">
      <button
        ref="triggerBtn"
        type="button"
        class="cn-picker-trigger"
        :data-testid="triggerTestId || undefined"
        :aria-label="ariaLabel || placeholder"
        :aria-expanded="isOpen"
        :disabled="disabled"
        @click="toggleOpen"
        @keydown.esc.stop.prevent="closePicker"
      >
        <span class="cn-picker-trigger-main">
          <span class="cn-picker-trigger-title" :class="{ 'is-placeholder': !selectedOption }">
            {{ selectedOption ? selectedOption.label : placeholder }}
          </span>
          <span
            v-if="selectedOption?.recommendedTag"
            class="cn-picker-rec-tag"
            :class="`is-${selectedOption.recommendedTone || 'focus'}`"
          >
            {{ selectedOption.recommendedTag }}
          </span>
          <span
            v-for="el in selectedOption?.elementTokens ?? []"
            :key="el.label"
            class="cn-picker-el-dot"
            :style="{ color: `var(${el.cssVar})`, borderColor: `var(${el.cssVar})` }"
          >
            {{ el.label }}
          </span>
          <span v-if="selectedOption?.badge" class="cn-picker-badge">{{ selectedOption.badge }}</span>
          <span v-if="selectedOption?.sublabel" class="cn-picker-trigger-sub">{{ selectedOption.sublabel }}</span>
        </span>
        <span class="cn-picker-caret" aria-hidden="true">{{ isOpen ? '▴' : '▾' }}</span>
      </button>
      <button
        v-if="clearable && selectedOption && !disabled"
        type="button"
        class="cn-picker-clear"
        :aria-label="`清除${ariaLabel || placeholder}`"
        data-cn-tooltip="清除选择"
        @click="choose('')"
      >
        ✕
      </button>
    </div>

    <div
      v-if="isOpen"
      class="cn-picker-panel"
      role="listbox"
      :aria-label="`${ariaLabel || placeholder}列表`"
      @keydown.esc.stop.prevent="closePicker"
    >
      <div class="cn-picker-search-row">
        <input
          ref="searchInput"
          v-model="query"
          type="search"
          class="cn-picker-search-input"
          :data-testid="searchTestId || undefined"
          :placeholder="searchPlaceholder"
          :aria-label="searchPlaceholder"
        />
        <button
          v-if="quickToggleLabel"
          type="button"
          class="cn-picker-toggle-chip"
          :class="{ active: quickToggleOn }"
          @click="quickToggleOn = !quickToggleOn"
        >
          {{ quickToggleLabel }}
        </button>
        <button
          v-if="emptyOptionLabel"
          type="button"
          class="cn-picker-reset-chip"
          :class="{ active: !selectedOption }"
          @click="choose('')"
        >
          {{ emptyOptionLabel }}
        </button>
      </div>

      <div v-if="resolvedCategories.length > 1" class="cn-picker-categories" role="group" aria-label="分类筛选">
        <button
          type="button"
          class="cn-picker-cat-chip"
          :class="{ active: activeCategory === '' }"
          @click="activeCategory = ''"
        >
          全部 ({{ categoryCounts.total }})
        </button>
        <button
          v-for="cat in resolvedCategories"
          :key="cat"
          type="button"
          class="cn-picker-cat-chip"
          :class="{ active: activeCategory === cat, 'has-color': Boolean(categoryColors?.[cat]) }"
          :style="categoryChipStyle(cat)"
          @click="activeCategory = activeCategory === cat ? '' : cat"
        >
          <i v-if="categoryColors?.[cat]" class="cn-cat-dot" :style="{ background: `var(${categoryColors[cat]})` }" />
          {{ cat }}
          <span class="cn-cat-count">{{ categoryCounts.byCat.get(cat) ?? 0 }}</span>
        </button>
      </div>

      <div v-if="resolvedSecondaryChips.length > 1" class="cn-picker-categories is-secondary" role="group" aria-label="细分筛选">
        <button
          type="button"
          class="cn-picker-cat-chip is-sm"
          :class="{ active: activeSecondary === '' }"
          @click="activeSecondary = ''"
        >
          不限
        </button>
        <button
          v-for="chip in resolvedSecondaryChips"
          :key="chip"
          type="button"
          class="cn-picker-cat-chip is-sm"
          :class="{ active: activeSecondary === chip }"
          @click="activeSecondary = activeSecondary === chip ? '' : chip"
        >
          {{ chip }}
        </button>
      </div>

      <div class="cn-picker-list">
        <p v-if="!filteredOptions.length" class="cn-picker-empty">没有匹配的条目，请调整关键字或筛选条件。</p>
        <template v-else>
          <div v-if="pinnedOptions.length" class="cn-picker-group-label" data-testid="cn-picker-recommended-group">
            推荐 / 当前置顶 ({{ pinnedOptions.length }})
          </div>
          <button
            v-for="opt in pinnedOptions"
            :key="`pin-${opt.value}`"
            type="button"
            role="option"
            class="cn-picker-card is-pinned"
            :class="{
              'is-selected': isOptionSelected(opt.value),
              'is-disabled': Boolean(opt.disabled),
            }"
            :aria-selected="isOptionSelected(opt.value)"
            :disabled="Boolean(opt.disabled)"
            @click="choose(opt.value)"
          >
            <span class="cn-picker-card-top">
              <span class="cn-picker-card-title-row">
                <strong class="cn-picker-card-title">{{ opt.label }}</strong>
                <span
                  v-if="opt.recommendedTag"
                  class="cn-picker-rec-tag"
                  :class="`is-${opt.recommendedTone || 'focus'}`"
                >
                  {{ opt.recommendedTag }}
                </span>
                <span
                  v-for="el in opt.elementTokens ?? []"
                  :key="el.label"
                  class="cn-picker-el-dot"
                  :style="{ color: `var(${el.cssVar})`, borderColor: `var(${el.cssVar})` }"
                >
                  {{ el.label }}
                </span>
              </span>
              <span v-if="opt.badge" class="cn-picker-badge" :class="{ 'is-warn': opt.disabled }">{{ opt.badge }}</span>
            </span>
            <span v-if="opt.sublabel" class="cn-picker-card-sub">{{ opt.sublabel }}</span>
          </button>

          <div v-if="pinnedOptions.length && regularOptions.length" class="cn-picker-group-label">
            其余条目 ({{ regularOptions.length }})
          </div>
          <button
            v-for="opt in regularOptions"
            :key="String(opt.value)"
            type="button"
            role="option"
            class="cn-picker-card"
            :class="{
              'is-selected': isOptionSelected(opt.value),
              'is-disabled': Boolean(opt.disabled),
            }"
            :aria-selected="isOptionSelected(opt.value)"
            :disabled="Boolean(opt.disabled)"
            @click="choose(opt.value)"
          >
            <span class="cn-picker-card-top">
              <span class="cn-picker-card-title-row">
                <strong class="cn-picker-card-title">{{ opt.label }}</strong>
                <span
                  v-for="el in opt.elementTokens ?? []"
                  :key="el.label"
                  class="cn-picker-el-dot"
                  :style="{ color: `var(${el.cssVar})`, borderColor: `var(${el.cssVar})` }"
                >
                  {{ el.label }}
                </span>
              </span>
              <span v-if="opt.badge" class="cn-picker-badge" :class="{ 'is-warn': opt.disabled }">{{ opt.badge }}</span>
            </span>
            <span v-if="opt.sublabel" class="cn-picker-card-sub">{{ opt.sublabel }}</span>
          </button>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';

const props = defineProps({
  modelValue: { type: [String, Number], default: null },
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '请选择' },
  searchPlaceholder: { type: String, default: '输入名称或 ID 搜索…' },
  emptyOptionLabel: { type: String, default: '' },
  categories: { type: Array, default: null },
  categoryColors: { type: Object, default: null },
  secondaryChips: { type: Array, default: null },
  quickToggleLabel: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  compact: { type: Boolean, default: false },
  clearable: { type: Boolean, default: false },
  ariaLabel: { type: String, default: '' },
  triggerTestId: { type: String, default: '' },
  searchTestId: { type: String, default: '' },
});

const emit = defineEmits(['update:modelValue', 'search']);

const rootEl = ref(null);
const triggerBtn = ref(null);
const searchInput = ref(null);
const isOpen = ref(false);
const query = ref('');
const activeCategory = ref('');
const activeSecondary = ref('');
const quickToggleOn = ref(false);

watch(query, next => {
  emit('search', next);
});

const selectedOption = computed(() => {
  if (props.modelValue === null || props.modelValue === undefined || props.modelValue === '') return null;
  const target = String(props.modelValue);
  return props.options.find(opt => String(opt.value) === target) ?? null;
});

function optionCategories(opt) {
  if (Array.isArray(opt.categories)) return opt.categories.filter(Boolean);
  if (opt.category) return [String(opt.category)];
  return [];
}

const resolvedCategories = computed(() => {
  if (Array.isArray(props.categories) && props.categories.length) {
    return props.categories.map(String);
  }
  const seen = [];
  for (const opt of props.options) {
    for (const c of optionCategories(opt)) {
      if (!seen.includes(c)) seen.push(c);
    }
  }
  return seen;
});

const resolvedSecondaryChips = computed(() => {
  if (Array.isArray(props.secondaryChips) && props.secondaryChips.length) {
    return props.secondaryChips.map(String);
  }
  const seen = [];
  for (const opt of props.options) {
    if (opt.secondaryGroup && !seen.includes(String(opt.secondaryGroup))) {
      seen.push(String(opt.secondaryGroup));
    }
  }
  return seen;
});

const categoryCounts = computed(() => {
  const byCat = new Map();
  for (const opt of props.options) {
    for (const c of optionCategories(opt)) {
      byCat.set(c, (byCat.get(c) ?? 0) + 1);
    }
  }
  return { total: props.options.length, byCat };
});

function categoryChipStyle(cat) {
  const token = props.categoryColors?.[cat];
  if (!token) return undefined;
  if (activeCategory.value === cat) {
    return { borderColor: `var(${token})`, color: `var(${token})`, background: 'var(--surface)' };
  }
  return { borderColor: 'var(--line)' };
}

const filteredOptions = computed(() => {
  const q = query.value.trim().toLowerCase();
  const cat = activeCategory.value;
  const sec = activeSecondary.value;
  const list = props.options.filter(opt => {
    if (quickToggleOn.value && !opt.matchQuickToggle) return false;
    if (cat && !optionCategories(opt).includes(cat)) return false;
    if (sec && String(opt.secondaryGroup ?? '') !== sec) return false;
    if (!q) return true;
    const hay = [
      opt.label,
      opt.sublabel,
      opt.badge,
      opt.recommendedTag,
      opt.keywords,
      ...(opt.elementTokens ?? []).map(e => e.label),
      String(opt.value ?? ''),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
  return [...list].sort((a, b) => {
    const aPinned = a.recommended || isOptionSelected(a.value) ? 1 : 0;
    const bPinned = b.recommended || isOptionSelected(b.value) ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    const rankDiff = (b.sortRank ?? 0) - (a.sortRank ?? 0);
    if (rankDiff !== 0) return rankDiff;
    return 0;
  });
});

const pinnedOptions = computed(() => filteredOptions.value.filter(opt => opt.recommended || isOptionSelected(opt.value)));
const regularOptions = computed(() => filteredOptions.value.filter(opt => !opt.recommended && !isOptionSelected(opt.value)));

function isOptionSelected(value) {
  if (props.modelValue === null || props.modelValue === undefined || props.modelValue === '') return false;
  return String(value) === String(props.modelValue);
}

function toggleOpen() {
  if (props.disabled) return;
  if (isOpen.value) {
    closePicker();
  } else {
    isOpen.value = true;
    void nextTick(() => searchInput.value?.focus?.());
  }
}

function closePicker() {
  if (!isOpen.value) return;
  isOpen.value = false;
  void nextTick(() => triggerBtn.value?.focus?.());
}

function choose(value) {
  emit('update:modelValue', value);
  isOpen.value = false;
  query.value = '';
}

function handleOutsideClick(event) {
  if (!isOpen.value || !rootEl.value) return;
  if (!rootEl.value.contains(event.target)) {
    isOpen.value = false;
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', handleOutsideClick);
}
onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('pointerdown', handleOutsideClick);
  }
});
</script>

<style scoped>
.cn-drawer-picker {
  position: relative;
  display: grid;
  gap: 6px;
  min-width: 0;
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

.cn-picker-trigger-row {
  display: flex;
  align-items: stretch;
  gap: 4px;
  min-width: 0;
}

.cn-picker-trigger {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 34px;
  padding: 5px 9px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.is-compact .cn-picker-trigger {
  min-height: 30px;
  padding: 4px 8px;
}

.cn-picker-trigger:hover:not(:disabled) {
  border-color: var(--focus);
  background: var(--wash);
}

.is-open .cn-picker-trigger {
  border-color: var(--focus);
  box-shadow: 0 0 0 1px var(--focus);
}

.cn-picker-trigger:focus-visible,
.cn-picker-clear:focus-visible,
.cn-picker-cat-chip:focus-visible,
.cn-picker-card:focus-visible,
.cn-picker-reset-chip:focus-visible,
.cn-picker-toggle-chip:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

.cn-picker-trigger:disabled {
  opacity: 0.55;
  background: var(--panel);
  cursor: not-allowed;
}

.cn-picker-trigger-main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  min-width: 0;
}

.cn-picker-trigger-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cn-picker-trigger-title.is-placeholder {
  color: var(--muted);
  font-weight: 400;
}

.cn-picker-trigger-sub {
  font-size: 11px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cn-picker-caret {
  flex: none;
  font-size: 11px;
  color: var(--muted);
}

.cn-picker-clear {
  flex: none;
  width: 30px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--muted);
  font-size: 11px;
  cursor: pointer;
}

.cn-picker-clear:hover {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
}

.cn-picker-panel {
  display: grid;
  gap: 7px;
  padding: 8px;
  border: 1px solid var(--focus);
  border-radius: var(--r-card);
  background: var(--surface);
  box-shadow: 0 8px 24px rgba(26, 24, 21, 0.14);
}

.cn-picker-search-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.cn-picker-search-input {
  flex: 1 1 130px;
  min-width: 0;
  min-height: 30px;
  padding: 4px 8px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font-size: 12px;
}

.cn-picker-search-input:focus {
  outline: var(--focus-ring);
  outline-offset: 1px;
  border-color: var(--focus);
  background: var(--surface);
}

.cn-picker-toggle-chip,
.cn-picker-reset-chip {
  flex: none;
  min-height: 28px;
  padding: 0 8px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.cn-picker-toggle-chip.active {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--focus);
  font-weight: 700;
}

.cn-picker-reset-chip.active,
.cn-picker-reset-chip:hover {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
}

.cn-picker-categories {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.cn-picker-categories.is-secondary {
  padding-top: 2px;
  border-top: 1px dashed var(--line);
}

.cn-picker-cat-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.cn-picker-cat-chip.is-sm {
  font-size: 10px;
  padding: 1px 6px;
}

.cn-cat-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
}

.cn-cat-count {
  font-family: var(--f-mono);
  font-size: 10px;
  color: var(--muted);
}

.cn-picker-cat-chip.active:not(.has-color) {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 600;
}

.cn-picker-cat-chip.active .cn-cat-count {
  color: inherit;
  opacity: 0.85;
}

.cn-picker-cat-chip.has-color.active {
  font-weight: 700;
  box-shadow: inset 0 -2px 0 currentColor;
}

.cn-picker-list {
  display: grid;
  gap: 4px;
  max-height: 248px;
  overflow-y: auto;
  padding-right: 2px;
}

.cn-picker-group-label {
  padding: 3px 2px 1px;
  font-size: 10px;
  font-weight: 700;
  color: var(--muted);
  border-bottom: 1px solid var(--line);
}

.cn-picker-empty {
  margin: 0;
  padding: 14px 8px;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.cn-picker-card {
  display: grid;
  gap: 3px;
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
}

.cn-picker-card.is-pinned {
  border-left: 3px solid var(--mark);
  background: var(--surface);
}

.cn-picker-card:hover:not(:disabled) {
  border-color: var(--focus);
  background: var(--focus-soft);
}

.cn-picker-card.is-selected {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
}

.cn-picker-card.is-disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.cn-picker-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.cn-picker-card-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  min-width: 0;
}

.cn-picker-card-title {
  font-size: 12px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cn-picker-rec-tag {
  flex: none;
  padding: 1px 5px;
  border-radius: var(--r-btn);
  font-size: 10px;
  font-weight: 700;
}

.cn-picker-rec-tag.is-mark {
  background: var(--mark-soft);
  color: var(--mark-deep);
}

.cn-picker-rec-tag.is-focus {
  background: var(--focus-soft);
  color: var(--focus);
}

.cn-picker-rec-tag.is-ok {
  background: var(--ok-soft);
  color: var(--ok);
}

.cn-picker-el-dot {
  flex: none;
  padding: 0 4px;
  border: 1px solid currentColor;
  border-radius: var(--r-btn);
  font-size: 10px;
  font-weight: 600;
  background: var(--surface);
}

.cn-picker-card-sub {
  font-size: 11px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cn-picker-card.is-selected .cn-picker-card-sub {
  color: var(--on-sel);
  opacity: 0.85;
}

.cn-picker-badge {
  flex: none;
  padding: 1px 5px;
  border-radius: var(--r-btn);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--body);
  font-size: 10px;
  font-family: var(--f-mono);
}

.cn-picker-card.is-selected .cn-picker-badge {
  border-color: transparent;
  background: var(--surface);
  color: var(--ink);
}

.cn-picker-badge.is-warn {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
}
</style>
