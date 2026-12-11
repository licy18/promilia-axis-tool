<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="cn-direct-modal-backdrop"
      :data-theme="theme"
      data-testid="cn-direct-loadout-modal"
      @click.self="emit('close')"
      @keydown.esc.stop.prevent="emit('close')"
    >
      <section
        class="cn-direct-modal"
        role="dialog"
        aria-modal="true"
        :aria-label="`${heroDisplayName} 直接配装浮窗`"
      >
        <!-- Header -->
        <header class="modal-header">
          <div class="modal-title-group">
            <span class="modal-eyebrow">{{ heroDisplayName }}</span>
            <h3>{{ activeMode === 'soulessence' ? '选择装配灵子' : '选择装配散件 / 套装' }}</h3>
          </div>

          <div class="modal-mode-switch" role="tablist" aria-label="切换灵子与装备">
            <button
              type="button"
              role="tab"
              class="modal-mode-btn"
              :class="{ active: activeMode === 'soulessence' }"
              :aria-selected="activeMode === 'soulessence'"
              data-testid="cn-modal-mode-soulessence"
              @click="switchMode('soulessence')"
            >
              灵子
            </button>
            <button
              type="button"
              role="tab"
              class="modal-mode-btn"
              :class="{ active: activeMode === 'equipment' }"
              :aria-selected="activeMode === 'equipment'"
              data-testid="cn-modal-mode-equipment"
              @click="switchMode('equipment')"
            >
              装备（5 槽）
            </button>
          </div>

          <button
            type="button"
            class="modal-close-btn"
            aria-label="关闭选装浮窗"
            data-testid="cn-modal-close"
            @click="emit('close')"
          >
            ✕
          </button>
        </header>

        <!-- Equipment 5-Slot Tabs -->
        <nav
          v-if="activeMode === 'equipment'"
          class="modal-equip-tabs"
          role="tablist"
          aria-label="装备槽位切换"
          data-testid="cn-modal-equip-tabs"
        >
          <button
            v-for="tab in equipSlotSummaries"
            :key="tab.slotId"
            type="button"
            role="tab"
            class="equip-slot-tab"
            :class="{ active: activeSlotId === tab.slotId, 'is-equipped': tab.equipped }"
            :aria-selected="activeSlotId === tab.slotId"
            :data-testid="`cn-modal-equip-tab-${tab.slotId}`"
            @click="selectSlotTab(tab.slotId)"
          >
            <span class="tab-dot" aria-hidden="true" />
            <strong>{{ tab.slotName }}</strong>
            <small>{{ tab.equipped ? tab.itemName : '未装备' }}</small>
          </button>
        </nav>

        <!-- Error / Loading States -->
        <p v-if="loadError" class="modal-error" role="alert">{{ loadError }}</p>
        <div v-else-if="!catalog" class="modal-loading">正在加载公测装配目录…</div>

        <template v-else>
          <!-- Filter & Search Bar -->
          <div class="modal-filter-bar">
            <div class="filter-top-row">
              <input
                v-model="searchQuery"
                type="search"
                class="modal-search-input"
                :placeholder="activeMode === 'soulessence' ? '搜索灵子名称、效果或 ID…' : '搜索装备名称、套装或 ID…'"
                aria-label="搜索配装条目"
                data-testid="cn-modal-search"
              />
              <button
                type="button"
                class="modal-unequip-btn"
                :disabled="!equippedRecord"
                data-testid="cn-modal-unequip"
                @click="unequipCurrent"
              >
                {{ activeMode === 'soulessence' ? '卸下灵子' : '卸下当前槽' }}
              </button>
            </div>

            <div class="filter-chips-row">
              <div class="chip-cluster" role="group" aria-label="推荐与分类筛选">
                <button
                  v-for="cat in primaryFilterChips"
                  :key="cat.key"
                  type="button"
                  class="filter-chip"
                  :class="{ active: activeCategory === cat.key }"
                  @click="activeCategory = activeCategory === cat.key ? 'all' : cat.key"
                >
                  {{ cat.label }}
                </button>
              </div>
              <div v-if="rarityChips.length" class="chip-cluster is-right" role="group" aria-label="稀有度筛选">
                <button
                  v-for="rChip in rarityChips"
                  :key="rChip.value"
                  type="button"
                  class="filter-chip is-sm"
                  :class="{ active: activeRarity === rChip.value }"
                  @click="activeRarity = activeRarity === rChip.value ? null : rChip.value"
                >
                  {{ rChip.label }}
                </button>
              </div>
            </div>
          </div>

          <!-- Split Main Body: Cards Grid + Permanent Detail Pane -->
          <div class="modal-body-split">
            <div class="modal-grid-scroll" data-testid="cn-modal-grid">
              <p v-if="!filteredCards.length" class="grid-empty">没有符合当前搜索或筛选条件的条目。</p>
              <template v-else>
                <div v-if="pinnedCards.length" class="grid-section">
                  <div class="grid-section-title">推荐 / 置顶（{{ pinnedCards.length }}）</div>
                  <div class="cards-grid">
                    <button
                      v-for="card in pinnedCards"
                      :key="`pin-${card.id}`"
                      type="button"
                      class="item-card is-pinned"
                      :class="[
                        `is-r-${card.rarity ?? 0}`,
                        { 'is-selected': card.isSelected, 'is-hovered': hoveredId === card.id },
                      ]"
                      :data-item-id="card.id"
                      data-testid="cn-modal-item-card"
                      @mouseenter="hoveredId = card.id"
                      @mouseleave="hoveredId = null"
                      @focus="hoveredId = card.id"
                      @click="selectCard(card.id)"
                    >
                      <span class="card-rarity-strip" aria-hidden="true" />
                      <span class="card-top">
                        <strong class="card-title">{{ card.name }}</strong>
                        <span class="card-rarity-tag">{{ card.rarityLabel }}</span>
                      </span>
                      <span class="card-tags">
                        <span
                          v-if="card.badgeText"
                          class="card-badge"
                          :class="`is-${card.badgeTone}`"
                        >
                          {{ card.badgeText }}
                        </span>
                        <span
                          v-if="card.elementToken"
                          class="card-el-tag"
                          :style="{ color: `var(${card.elementToken.cssVar})`, borderColor: `var(${card.elementToken.cssVar})` }"
                        >
                          {{ card.elementToken.label }}
                        </span>
                      </span>
                      <span class="card-sub">{{ card.sublabel }}</span>
                    </button>
                  </div>
                </div>

                <div v-if="regularCards.length" class="grid-section">
                  <div v-if="pinnedCards.length" class="grid-section-title">全部可选（{{ regularCards.length }}）</div>
                  <div class="cards-grid">
                    <button
                      v-for="card in regularCards"
                      :key="`reg-${card.id}`"
                      type="button"
                      class="item-card"
                      :class="[
                        `is-r-${card.rarity ?? 0}`,
                        { 'is-selected': card.isSelected, 'is-hovered': hoveredId === card.id },
                      ]"
                      :data-item-id="card.id"
                      data-testid="cn-modal-item-card"
                      @mouseenter="hoveredId = card.id"
                      @mouseleave="hoveredId = null"
                      @focus="hoveredId = card.id"
                      @click="selectCard(card.id)"
                    >
                      <span class="card-rarity-strip" aria-hidden="true" />
                      <span class="card-top">
                        <strong class="card-title">{{ card.name }}</strong>
                        <span class="card-rarity-tag">{{ card.rarityLabel }}</span>
                      </span>
                      <span v-if="card.elementToken" class="card-tags">
                        <span
                          class="card-el-tag"
                          :style="{ color: `var(${card.elementToken.cssVar})`, borderColor: `var(${card.elementToken.cssVar})` }"
                        >
                          {{ card.elementToken.label }}
                        </span>
                      </span>
                      <span class="card-sub">{{ card.sublabel }}</span>
                    </button>
                  </div>
                </div>
              </template>
            </div>

            <!-- Right Detail Preview Pane -->
            <aside class="modal-detail-pane" data-testid="cn-modal-detail-pane">
              <div v-if="!previewCard" class="detail-empty">
                <strong>预览面板</strong>
                <p>将鼠标悬停在左侧任意卡片上可即时预览属性与套装／星级效果；单击卡片立即装配。</p>
              </div>
              <template v-else>
                <div class="detail-head">
                  <span class="detail-mode-tag" :class="hoveredId ? 'is-hover' : 'is-equipped'">
                    {{ hoveredId ? '悬停预览' : '当前已装' }}
                  </span>
                  <span class="detail-rarity-pill">{{ previewCard.rarityLabel }}</span>
                </div>
                <h4 class="detail-name">{{ previewCard.name }}</h4>
                <div class="detail-meta-chips">
                  <span class="meta-chip">#{{ previewCard.id }}</span>
                  <span v-if="previewCard.setName" class="meta-chip is-set">{{ previewCard.setName }}</span>
                  <span v-if="previewCard.elementToken" class="meta-chip">{{ previewCard.elementToken.label }}属性</span>
                  <span v-if="previewCard.badgeText" class="meta-chip is-highlight">{{ previewCard.badgeText }}</span>
                </div>
                <p v-if="previewCard.description" class="detail-desc">{{ previewCard.description }}</p>

                <!-- Attributes Preview -->
                <div v-if="previewDetails.attributes.length" class="detail-block">
                  <span class="detail-block-title">{{ previewDetails.attrHeading }}</span>
                  <ul class="detail-attr-list">
                    <li v-for="(attr, idx) in previewDetails.attributes" :key="idx">
                      <span>{{ attr.name }}</span>
                      <strong class="mono">{{ attr.valueText }}</strong>
                    </li>
                  </ul>
                </div>

                <!-- Soulessence Star Grades or Equipment Set/Entries -->
                <div v-if="previewDetails.effects.length" class="detail-block">
                  <span class="detail-block-title">{{ previewDetails.effectHeading }}</span>
                  <ul class="detail-effect-list">
                    <li
                      v-for="(ef, idx) in previewDetails.effects"
                      :key="idx"
                      :class="{ 'is-active': ef.active, 'is-locked': ef.locked }"
                    >
                      <div class="ef-row-head">
                        <strong>{{ ef.title }}</strong>
                        <span v-if="ef.status" class="ef-status">{{ ef.status }}</span>
                      </div>
                      <p v-if="ef.body">{{ ef.body }}</p>
                    </li>
                  </ul>
                </div>
              </template>
            </aside>
          </div>

          <!-- Bottom Compact Cultivation Bar -->
          <footer v-if="equippedRecord" class="modal-tuning-bar" data-testid="cn-modal-tuning-bar">
            <template v-if="activeMode === 'soulessence'">
              <div class="tuning-group is-slider">
                <span class="tuning-label">灵子等级（上限 Lv.{{ soulLevelMax }}）</span>
                <CnLevelSliderInput
                  :model-value="baseline.soulessenceLevel ?? 1"
                  :min="1"
                  :max="soulLevelMax"
                  unit="级"
                  input-test-id="cn-modal-soul-level"
                  slider-test-id="cn-modal-soul-level-slider"
                  input-aria-label="浮窗灵子等级"
                  slider-aria-label="浮窗灵子等级滑条"
                  :presets="[{ label: `满级 ${soulLevelMax}`, value: soulLevelMax }]"
                  @update:model-value="updateSoulLevel($event)"
                />
              </div>
              <div class="tuning-group">
                <span class="tuning-label">灵子星级</span>
                <div class="tuning-segs" role="group" aria-label="灵子星级选择">
                  <button
                    v-for="g in soulGrades"
                    :key="g"
                    type="button"
                    class="tuning-seg-btn"
                    :class="{ active: Number(baseline.soulessenceGrade ?? 0) === g }"
                    :data-testid="`cn-modal-soul-grade-${g}`"
                    @click="emit('update-baseline', { key: 'soulessenceGrade', value: g })"
                  >
                    {{ g }}星
                  </button>
                </div>
              </div>
            </template>

            <template v-else>
              <div class="tuning-group is-slider">
                <span class="tuning-label">强化等级</span>
                <CnLevelSliderInput
                  :model-value="equippedRecord.level"
                  :allowed-values="equipLevelsForItem(equippedRecord.id)"
                  input-test-id="cn-modal-equip-level"
                  slider-test-id="cn-modal-equip-level-slider"
                  input-aria-label="浮窗装备强化等级"
                  slider-aria-label="浮窗装备强化滑条"
                  :presets="equipLevelPresets(equippedRecord.id)"
                  @update:model-value="changeEquipField(activeSlotId, 'level', $event)"
                />
              </div>
              <div class="tuning-group">
                <span class="tuning-label">品质</span>
                <div class="tuning-segs" role="group" aria-label="浮窗装备品质选择">
                  <button
                    type="button"
                    class="tuning-seg-btn"
                    :class="{ active: equippedRecord.quality === 0 }"
                    data-testid="cn-modal-equip-quality-0"
                    @click="changeEquipField(activeSlotId, 'quality', 0)"
                  >
                    基础
                  </button>
                  <button
                    v-for="q in catalog.tables.accessory_quality"
                    :key="q.id"
                    type="button"
                    class="tuning-seg-btn"
                    :class="{ active: equippedRecord.quality === q.id }"
                    :data-testid="`cn-modal-equip-quality-${q.id}`"
                    @click="changeEquipField(activeSlotId, 'quality', q.id)"
                  >
                    {{ q.displayName }}
                  </button>
                </div>
              </div>
              <div class="tuning-group">
                <span class="tuning-label">星级</span>
                <div class="tuning-segs" role="group" aria-label="浮窗装备星级选择">
                  <button
                    v-for="g in equipGradesForItem(equippedRecord.id)"
                    :key="g"
                    type="button"
                    class="tuning-seg-btn"
                    :class="{ active: equippedRecord.grade === g }"
                    :data-testid="`cn-modal-equip-grade-${g}`"
                    @click="changeEquipField(activeSlotId, 'grade', g)"
                  >
                    {{ g }}星
                  </button>
                </div>
              </div>
            </template>
          </footer>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { CN_MARK_ELEMENT_NAMES, CN_MARK_LABELS } from '../../domain/cnCommonMarks';
import CnLevelSliderInput from './CnLevelSliderInput.vue';

const EQUIP_SLOTS = [
  { slotId: 1, slotName: '武器', shortLabel: '武' },
  { slotId: 2, slotName: '上装', shortLabel: '上' },
  { slotId: 3, slotName: '下装', shortLabel: '下' },
  { slotId: 4, slotName: '耳饰', shortLabel: '耳' },
  { slotId: 5, slotName: '戒指', shortLabel: '戒' },
];

const props = defineProps({
  visible: { type: Boolean, default: false },
  theme: { type: String, default: 'light' },
  mode: { type: String, default: 'equipment' },
  initialEquipSlotId: { type: Number, default: 1 },
  characterId: { type: Number, default: 101010 },
  characterName: { type: String, default: '' },
  baseline: { type: Object, required: true },
  catalog: { type: Object, default: null },
  loadError: { type: String, default: '' },
  resolvedEffects: { type: Array, default: () => [] },
});

const emit = defineEmits(['close', 'update-baseline']);

const activeMode = ref(props.mode === 'soulessence' ? 'soulessence' : 'equipment');
const activeSlotId = ref(clampSlot(props.initialEquipSlotId));
const searchQuery = ref('');
const activeCategory = ref('all');
const activeRarity = ref(null);
const hoveredId = ref(null);

function clampSlot(raw) {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 && n <= 5 ? n : 1;
}

watch(
  [() => props.visible, () => props.mode, () => props.initialEquipSlotId],
  ([vis, nextMode, nextSlot]) => {
    if (!vis) return;
    activeMode.value = nextMode === 'soulessence' ? 'soulessence' : 'equipment';
    activeSlotId.value = clampSlot(nextSlot);
    searchQuery.value = '';
    activeCategory.value = 'all';
    activeRarity.value = null;
    hoveredId.value = null;
  },
  { immediate: true },
);

function onWindowKeydown(event) {
  if (props.visible && event.key === 'Escape') {
    event.preventDefault();
    emit('close');
  }
}

watch(
  () => props.visible,
  vis => {
    if (typeof window === 'undefined') return;
    if (vis) window.addEventListener('keydown', onWindowKeydown);
    else window.removeEventListener('keydown', onWindowKeydown);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onWindowKeydown);
  }
});

function switchMode(next) {
  activeMode.value = next;
  searchQuery.value = '';
  activeCategory.value = 'all';
  activeRarity.value = null;
  hoveredId.value = null;
}

function selectSlotTab(slotId) {
  activeSlotId.value = slotId;
  searchQuery.value = '';
  activeCategory.value = 'all';
  activeRarity.value = null;
  hoveredId.value = null;
}

const heroRow = computed(() =>
  (props.catalog?.tables?.hero ?? []).find(h => Number(h.id) === Number(props.characterId)) ?? null,
);
const heroDisplayName = computed(() => props.characterName || `角色 #${props.characterId}`);

const setMap = computed(() => new Map((props.catalog?.tables?.accessory_set ?? []).map(s => [s.id, s])));
const battleInfoByAttr = computed(() => new Map((props.catalog?.tables?.battle_info ?? []).map(b => [b.attrVal, b])));
const skillLevelsById = computed(() => {
  const map = new Map();
  for (const row of props.catalog?.tables?.skill_level ?? []) {
    if (!map.has(row.skillId)) map.set(row.skillId, []);
    map.get(row.skillId).push(row);
  }
  return map;
});
const mainAttrByGroup = computed(() => {
  const map = new Map();
  for (const row of props.catalog?.tables?.accessory_main ?? []) {
    if (!map.has(row.groupId)) map.set(row.groupId, row);
  }
  return map;
});

function parseIdPipe(raw) {
  return new Set(
    String(raw ?? '')
      .split('|')
      .map(s => Number(s.trim()))
      .filter(n => Number.isSafeInteger(n) && n > 0),
  );
}

const recSoulTier1 = computed(() => parseIdPipe(heroRow.value?.recommend_soulessence1));
const recSoulTier2 = computed(() => parseIdPipe(heroRow.value?.recommend_soulessence2));

function resolveEquipElement(acc) {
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

const equipmentSelections = computed(() => props.baseline?.nativeEquipment ?? []);
const equipById = computed(() => new Map((props.catalog?.tables?.accessory ?? []).map(a => [a.id, a])));

const equipSlotSummaries = computed(() =>
  EQUIP_SLOTS.map(slot => {
    const sel = equipmentSelections.value.find(s => equipById.value.get(s.id)?.type === slot.slotId);
    const acc = sel ? equipById.value.get(sel.id) : null;
    return {
      ...slot,
      equipped: Boolean(acc),
      itemName: acc?.displayName ?? '',
    };
  }),
);

const equippedRecord = computed(() => {
  if (activeMode.value === 'soulessence') {
    const sid = props.baseline?.soulessenceId;
    return sid != null && sid !== '' ? { id: Number(sid) } : null;
  }
  return equipmentSelections.value.find(s => equipById.value.get(s.id)?.type === activeSlotId.value) ?? null;
});

const allSoulCards = computed(() => {
  const pos = heroRow.value?.position;
  const curId = props.baseline?.soulessenceId != null ? Number(props.baseline.soulessenceId) : null;
  const rows = (props.catalog?.tables?.soulessence ?? []).filter(
    r => r.validProfession === 0 || (pos != null && r.validProfession === pos),
  );
  return rows.map(item => {
    const isRec1 = recSoulTier1.value.has(item.id);
    const isRec2 = recSoulTier2.value.has(item.id);
    const isRec = isRec1 || isRec2;
    const isClassMatch = pos != null && item.validProfession === pos;
    const isSelected = curId === item.id;
    let badgeText = '';
    let badgeTone = 'focus';
    if (isRec) {
      badgeText = '推荐';
      badgeTone = isRec1 ? 'mark' : 'focus';
    } else if (isSelected) {
      badgeText = '当前';
      badgeTone = 'ok';
    }
    return {
      id: item.id,
      name: item.displayName,
      rarity: item.rarity ?? 0,
      rarityLabel: item.rarity ? `${item.rarity}★` : '基础',
      sublabel: isClassMatch ? '本职业专属' : '全职业通用',
      description: item.displayDescription ?? '',
      setName: '',
      setId: 0,
      elementToken: null,
      elementMatch: false,
      isRec,
      isClassMatch,
      isSelected,
      pinned: isRec || isSelected,
      badgeText,
      badgeTone,
      sortRank: (isRec1 ? 3000 : isRec2 ? 2000 : 0) + (isClassMatch ? 500 : 0) + (item.rarity ?? 0) * 10,
      searchText: `${item.id} ${item.displayName} ${item.displayDescription ?? ''}`.toLowerCase(),
      raw: item,
    };
  });
});

const allEquipCards = computed(() => {
  const slotId = activeSlotId.value;
  const otherSetCounts = new Map();
  for (const sel of equipmentSelections.value) {
    const acc = equipById.value.get(sel.id);
    if (!acc || acc.type === slotId || !acc.setId) continue;
    otherSetCounts.set(acc.setId, (otherSetCounts.get(acc.setId) ?? 0) + 1);
  }
  const curId = equippedRecord.value?.id ?? null;
  const heroEl = heroRow.value?.element ?? 0;
  const heroSub = heroRow.value?.subElement ?? 0;

  return (props.catalog?.tables?.accessory ?? [])
    .filter(a => a.type === slotId)
    .map(acc => {
      const setName = acc.setId ? setMap.value.get(acc.setId)?.displayName ?? '' : '';
      const otherCount = acc.setId ? (otherSetCounts.get(acc.setId) ?? 0) : 0;
      const elInfo = resolveEquipElement(acc);
      const elementMatch = Boolean(elInfo && (elInfo.elementId === heroEl || elInfo.elementId === heroSub));
      const isSelected = curId === acc.id;
      let badgeText = '';
      let badgeTone = 'focus';
      if (otherCount > 0) {
        badgeText = `已穿套装 (凑${otherCount + 1}件)`;
        badgeTone = 'mark';
      } else if (elementMatch) {
        badgeText = '同元素';
        badgeTone = 'focus';
      } else if (isSelected) {
        badgeText = '当前';
        badgeTone = 'ok';
      }
      return {
        id: acc.id,
        name: acc.displayName,
        rarity: acc.rarity ?? 0,
        rarityLabel: acc.rarity ? `R${acc.rarity}` : '基础',
        sublabel: setName || '散件',
        description: acc.displayDescription ?? '',
        setName,
        setId: acc.setId ?? 0,
        elementToken: elInfo,
        elementMatch,
        otherSetMatch: otherCount > 0,
        isSelected,
        pinned: otherCount > 0 || elementMatch || isSelected,
        badgeText,
        badgeTone,
        sortRank: (otherCount > 0 ? 1000 + otherCount * 100 : 0) + (elementMatch ? 200 : 0) + (acc.rarity ?? 0) * 10,
        searchText: `${acc.id} ${acc.displayName} ${setName} ${elInfo?.label ?? ''} ${acc.displayDescription ?? ''}`.toLowerCase(),
        raw: acc,
      };
    });
});

const activeCardsPool = computed(() =>
  activeMode.value === 'soulessence' ? allSoulCards.value : allEquipCards.value,
);

const primaryFilterChips = computed(() => {
  if (activeMode.value === 'soulessence') {
    return [
      { key: 'all', label: '全部' },
      { key: 'rec', label: '推荐' },
      { key: 'class', label: '本职业可用' },
      { key: 'general', label: '全职业通用' },
    ];
  }
  const sets = [];
  const seenSetIds = new Set();
  for (const card of allEquipCards.value) {
    if (card.setId && card.setName && !seenSetIds.has(card.setId)) {
      seenSetIds.add(card.setId);
      sets.push({ key: `set:${card.setId}`, label: card.setName });
    }
  }
  return [
    { key: 'all', label: '全部' },
    { key: 'worn-set', label: '已穿套装' },
    { key: 'element', label: '同元素' },
    ...sets,
  ];
});

const rarityChips = computed(() => {
  const vals = [...new Set(activeCardsPool.value.map(c => c.rarity))].sort((a, b) => b - a);
  return vals.map(v => ({
    value: v,
    label: activeMode.value === 'soulessence' ? (v ? `${v}★` : '基础') : (v ? `R${v}` : '基础'),
  }));
});

const filteredCards = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const cat = activeCategory.value;
  const rar = activeRarity.value;
  return activeCardsPool.value
    .filter(card => {
      if (q && !card.searchText.includes(q)) return false;
      if (rar != null && card.rarity !== rar) return false;
      if (activeMode.value === 'soulessence') {
        if (cat === 'rec' && !card.isRec) return false;
        if (cat === 'class' && !card.isClassMatch) return false;
        if (cat === 'general' && card.isClassMatch) return false;
      } else {
        if (cat === 'worn-set' && !card.otherSetMatch) return false;
        if (cat === 'element' && !card.elementMatch) return false;
        if (cat.startsWith('set:') && card.setId !== Number(cat.slice(4))) return false;
      }
      return true;
    })
    .sort((a, b) => Number(b.isSelected) - Number(a.isSelected) || b.sortRank - a.sortRank || b.rarity - a.rarity || a.id - b.id);
});

const pinnedCards = computed(() => filteredCards.value.filter(c => c.pinned));
const regularCards = computed(() => filteredCards.value.filter(c => !c.pinned));

const previewCard = computed(() => {
  if (hoveredId.value != null) {
    return activeCardsPool.value.find(c => c.id === hoveredId.value) ?? null;
  }
  const curId = equippedRecord.value?.id;
  if (curId != null) {
    return activeCardsPool.value.find(c => c.id === curId) ?? null;
  }
  return null;
});

function formatAttrValue(attrId, value) {
  const info = battleInfoByAttr.value.get(attrId);
  const name = info?.displayName ?? `属性 ${attrId}`;
  const isRatio = info?.isRatio === 1;
  const display = `${Number((value / (isRatio ? 100 : 1)).toFixed(2))}${isRatio ? '%' : ''}`;
  return { name, valueText: `+${display}` };
}

const previewDetails = computed(() => {
  const card = previewCard.value;
  if (!card || !props.catalog) return { attrHeading: '', attributes: [], effectHeading: '', effects: [] };
  const t = props.catalog.tables;

  if (activeMode.value === 'soulessence') {
    const level = card.isSelected ? (props.baseline?.soulessenceLevel ?? 1) : 1;
    const valRow = (t.soulessence_value ?? []).find(r => r.id === card.raw.attribute * 1000 + level);
    const attributes = [];
    if (valRow?.baseAttribute) {
      for (const token of valRow.baseAttribute.split('|').filter(Boolean)) {
        const [idStr, valStr] = token.split('#');
        const id = Number(idStr);
        const val = Number(valStr);
        if (Number.isFinite(id) && Number.isFinite(val)) {
          attributes.push(formatAttrValue(id, val));
        }
      }
    }
    const curGrade = Number(props.baseline?.soulessenceGrade ?? 0);
    const gradeRows = (t.soulessence_grade ?? [])
      .filter(r => r.soulessenceId === card.id)
      .sort((a, b) => a.grade - b.grade);
    const resolvedNotice = props.resolvedEffects.find(e => e.soulessenceId === card.id)?.scopeNotice;
    const effects = gradeRows.map(gRow => {
      const sk = (skillLevelsById.value.get(gRow.skillId) ?? []).find(s => s.level === gRow.skillLv);
      const isCurrent = card.isSelected && gRow.grade === curGrade;
      return {
        title: `${gRow.grade}星（${gRow.grade + 1}张）`,
        status: isCurrent ? (resolvedNotice || '当前生效') : '',
        body: [sk?.skillName, sk?.value, sk?.displaySummary || sk?.displayDescription].filter(Boolean).join(' · ') || `技能 #${gRow.skillId} Lv.${gRow.skillLv}`,
        active: isCurrent,
        locked: false,
      };
    });
    return {
      attrHeading: `基础属性（Lv.${level}）`,
      attributes,
      effectHeading: '灵子星级效果',
      effects,
    };
  }

  // Equipment preview
  const isEq = card.isSelected;
  const sel = isEq ? equippedRecord.value : { id: card.id, level: equipLevelsForItem(card.id)[0] ?? 0, quality: 0, grade: 0 };
  const qRow = sel.quality ? (t.accessory_quality ?? []).find(q => q.id === sel.quality) : null;
  const factor = qRow ? Math.fround(1 + Math.fround(qRow.value / 10000)) : 1;
  const attrTotals = new Map();
  for (const groupId of [card.raw.mainAttr, card.raw.elementAttr].filter(Boolean)) {
    for (const row of (t.accessory_main ?? []).filter(r => r.groupId === groupId && r.level === sel.level)) {
      const attrId = Number(row.battleInfo);
      if (Number.isFinite(attrId) && Number.isFinite(row.value)) {
        attrTotals.set(attrId, (attrTotals.get(attrId) ?? 0) + Math.fround(row.value) * factor);
      }
    }
  }
  const attributes = [...attrTotals.entries()].map(([id, val]) => formatAttrValue(id, val));

  const effects = [];
  if (card.setId) {
    const setObj = setMap.value.get(card.setId);
    for (const pair of String(setObj?.skill ?? '').split('|').filter(Boolean)) {
      const [piecesStr, skillIdStr] = pair.split('#');
      const pieces = Number(piecesStr);
      const skillId = Number(skillIdStr);
      const sk = (skillLevelsById.value.get(skillId) ?? [])[0];
      const active = props.resolvedEffects.some(e => e.origin === 'equipment-set' && e.setId === card.setId && e.skillId === skillId);
      effects.push({
        title: `${setObj?.displayName ?? '套装'} · ${pieces}件套`,
        status: active ? '已激活' : '',
        body: sk?.displaySummary || sk?.displayDescription || sk?.skillName || `技能 #${skillId}`,
        active,
        locked: false,
      });
    }
  }

  const subGroups = new Map();
  for (const row of (t.accessory_skillEntry ?? []).filter(r => r.groupId === card.raw.subAttr)) {
    if (!subGroups.has(row.subAttrId)) subGroups.set(row.subAttrId, []);
    subGroups.get(row.subAttrId).push(row);
  }
  for (const rows of subGroups.values()) {
    const unlocked = rows.filter(r => r.star <= sel.grade).sort((a, b) => b.star - a.star);
    const chosen = unlocked[0] ?? [...rows].sort((a, b) => a.star - b.star)[0];
    const sk = (t.skill_entry ?? []).find(r => r.skillEntryId === chosen.skillId && r.skillLv === chosen.skillLv);
    const locked = chosen.star > sel.grade;
    if (sk) {
      effects.push({
        title: `词条 · ${sk.displayName} Lv.${sk.skillLv}`,
        status: locked ? `${chosen.star}星解锁` : '已解锁',
        body: sk.displayDescription ?? '',
        active: !locked,
        locked,
      });
    }
  }

  return {
    attrHeading: `强化属性（+${sel.level}${qRow ? ` · ${qRow.displayName}` : ''}）`,
    attributes,
    effectHeading: '套装与词条效果',
    effects,
  };
});

// --- Cultivation / Tuning Controls ---
function ranksForSoul(soulId) {
  return (props.catalog?.tables?.soulessence_rank ?? [])
    .filter(r => r.relatedId === soulId)
    .sort((a, b) => (a.rankLevelLimit ?? 0) - (b.rankLevelLimit ?? 0) || a.rank - b.rank);
}

const soulRanks = computed(() => ranksForSoul(equippedRecord.value?.id));
const soulLevelMax = computed(() =>
  soulRanks.value.length ? Math.max(...soulRanks.value.map(r => r.rankLevelLimit ?? 100)) : 100,
);
const soulGrades = computed(() =>
  [...new Set((props.catalog?.tables?.soulessence_grade ?? []).filter(r => r.soulessenceId === equippedRecord.value?.id).map(r => r.grade))]
    .sort((a, b) => a - b),
);

function rankForSoulLevel(level, list) {
  if (!list.length) return null;
  const matched = list.find(r => (r.rankLevelLimit ?? 100) >= level);
  return matched ? matched.rank : list.at(-1).rank;
}

function updateSoulLevel(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return;
  const clamped = Math.max(1, Math.min(soulLevelMax.value, Math.round(num)));
  const targetRank = rankForSoulLevel(clamped, soulRanks.value);
  if (targetRank != null && Number(props.baseline?.soulessenceRank) !== targetRank) {
    emit('update-baseline', { key: 'soulessenceRank', value: targetRank });
  }
  emit('update-baseline', { key: 'soulessenceLevel', value: clamped });
}

function equipLevelsForItem(itemId) {
  return (props.catalog?.tables?.accessory_level ?? [])
    .filter(r => r.accessoryId === itemId)
    .map(r => r.level)
    .sort((a, b) => a - b);
}

function equipLevelPresets(itemId) {
  const all = equipLevelsForItem(itemId);
  if (!all.length) return [];
  const picks = [];
  for (const t of [0, 12, 15, 20]) {
    if (all.includes(t) && !picks.includes(t)) picks.push(t);
  }
  const maxLv = all.at(-1);
  if (!picks.includes(maxLv)) picks.push(maxLv);
  if (!picks.includes(all[0])) picks.unshift(all[0]);
  return picks.slice(0, 4).map(lv => ({ label: `+${lv}`, value: lv }));
}

function equipGradesForItem(itemId) {
  const rarity = equipById.value.get(itemId)?.rarity ?? 0;
  return [
    0,
    ...(props.catalog?.tables?.accessory_upgrade ?? []).filter(r => r.rarity === rarity).map(r => r.grade),
  ].sort((a, b) => a - b);
}

function selectCard(itemId) {
  if (!props.baseline?.nativeLoadout) {
    emit('update-baseline', { key: 'nativeLoadout', value: 1 });
  }
  if (activeMode.value === 'soulessence') {
    const nextRanks = ranksForSoul(itemId);
    const maxLv = nextRanks.length ? Math.max(...nextRanks.map(r => r.rankLevelLimit ?? 100)) : 100;
    const curLv = Number(props.baseline?.soulessenceLevel ?? 1);
    const clampedLv = Math.max(1, Math.min(maxLv, Number.isFinite(curLv) ? curLv : 1));
    const targetRank = rankForSoulLevel(clampedLv, nextRanks);
    emit('update-baseline', { key: 'soulessenceId', value: itemId });
    if (targetRank != null && Number(props.baseline?.soulessenceRank) !== targetRank) {
      emit('update-baseline', { key: 'soulessenceRank', value: targetRank });
    }
    if (clampedLv !== props.baseline?.soulessenceLevel) {
      emit('update-baseline', { key: 'soulessenceLevel', value: clampedLv });
    }
    return;
  }

  // Equipment immediate equip
  const slotId = activeSlotId.value;
  const prev = equipmentSelections.value.find(s => equipById.value.get(s.id)?.type === slotId);
  const next = equipmentSelections.value.filter(s => equipById.value.get(s.id)?.type !== slotId);
  const availLevels = equipLevelsForItem(itemId);
  const level = prev && availLevels.includes(prev.level) ? prev.level : (availLevels[0] ?? 0);
  const availGrades = equipGradesForItem(itemId);
  const grade = prev && availGrades.includes(prev.grade) ? prev.grade : 0;
  next.push({ id: itemId, level, quality: prev?.quality ?? 0, grade });
  emit('update-baseline', { key: 'nativeEquipment', value: next });
}

function unequipCurrent() {
  if (activeMode.value === 'soulessence') {
    emit('update-baseline', { key: 'soulessenceId', value: null });
    return;
  }
  const slotId = activeSlotId.value;
  const next = equipmentSelections.value.filter(s => equipById.value.get(s.id)?.type !== slotId);
  emit('update-baseline', { key: 'nativeEquipment', value: next });
}

function changeEquipField(slotId, key, rawValue) {
  const num = Number(rawValue);
  if (!Number.isFinite(num)) return;
  const next = equipmentSelections.value.map(s =>
    equipById.value.get(s.id)?.type === slotId ? { ...s, [key]: num } : s,
  );
  emit('update-baseline', { key: 'nativeEquipment', value: next });
}
</script>

<style scoped>
.cn-direct-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2500;
  background: var(--overlay-backdrop);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  font-family: var(--f-sans);
  color: var(--ink);
}

.cn-direct-modal {
  width: min(880px, 100%);
  height: min(80vh, 680px);
  display: flex;
  flex-direction: column;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line-strong);
  border-radius: var(--r-dialog);
  box-shadow: 0 18px 44px var(--line-strong);
  overflow: hidden;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
}

.modal-title-group {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.modal-eyebrow {
  padding: 1px 6px;
  border-radius: var(--r-btn);
  background: var(--mark-soft);
  color: var(--mark-deep);
  font-size: 11px;
  font-weight: 700;
}

.modal-title-group h3 {
  margin: 0;
  font-family: var(--f-display);
  font-size: 16px;
  color: var(--ink);
}

.modal-mode-switch {
  display: inline-flex;
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  gap: 2px;
}

.modal-mode-btn {
  padding: 4px 10px;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--body);
  font-size: 12px;
  cursor: pointer;
}

.modal-mode-btn.active {
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 700;
}

.modal-close-btn {
  width: 28px;
  height: 28px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  cursor: pointer;
}

.modal-equip-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 4px;
  padding: 6px 12px;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
}

.equip-slot-tab {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  min-width: 0;
}

.equip-slot-tab strong {
  color: var(--ink);
  flex-shrink: 0;
}

.equip-slot-tab small {
  color: var(--muted);
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tab-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--line-strong);
  flex-shrink: 0;
}

.equip-slot-tab.is-equipped .tab-dot {
  background: var(--ok);
}

.equip-slot-tab.active {
  border-color: var(--mark);
  background: var(--mark-soft);
}

.equip-slot-tab.active .tab-dot {
  background: var(--mark);
}

.modal-filter-bar {
  display: grid;
  gap: 6px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.filter-top-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.modal-search-input {
  flex: 1 1 auto;
  min-height: 30px;
  padding: 4px 10px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
}

.modal-unequip-btn {
  min-height: 30px;
  padding: 0 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--mark-deep);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.modal-unequip-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.filter-chips-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}

.chip-cluster {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.filter-chip {
  padding: 2px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.filter-chip.active {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 600;
}

.modal-body-split {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 270px;
}

.modal-grid-scroll {
  overflow-y: auto;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-right: 1px solid var(--line);
}

.grid-section {
  display: grid;
  gap: 6px;
}

.grid-section-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
}

.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 7px;
}

.item-card {
  position: relative;
  display: grid;
  gap: 4px;
  padding: 8px 8px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  align-content: start;
}

.card-rarity-strip {
  position: absolute;
  inset: 0 0 auto 0;
  height: 3px;
  background: var(--line-strong);
}

.item-card.is-r-3 .card-rarity-strip {
  background: var(--sec01);
}

.item-card.is-r-4 .card-rarity-strip {
  background: var(--kibo-3);
}

.item-card.is-r-5 .card-rarity-strip {
  background: var(--sec04);
}

.item-card:hover {
  border-color: var(--focus);
  background: var(--wash);
}

.item-card.is-selected {
  border-color: var(--mark);
  box-shadow: 0 0 0 2px var(--mark-soft);
  background: color-mix(in srgb, var(--mark-soft) 55%, var(--surface));
}

.card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 4px;
}

.card-title {
  font-size: 12px;
  line-height: 1.3;
  color: var(--ink);
}

.card-rarity-tag {
  font-family: var(--f-mono);
  font-size: 10px;
  color: var(--muted);
  flex-shrink: 0;
}

.card-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.card-badge,
.card-el-tag {
  padding: 0 5px;
  border-radius: 2px;
  font-size: 10px;
  line-height: 1.4;
}

.card-badge.is-mark {
  border: 1px solid var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
  font-weight: 600;
}

.card-badge.is-focus {
  border: 1px solid var(--focus);
  background: var(--focus-soft);
  color: var(--ink);
}

.card-badge.is-ok {
  border: 1px solid var(--ok);
  background: var(--ok-soft);
  color: var(--ok);
}

.card-el-tag {
  border: 1px solid currentColor;
  font-weight: 600;
}

.card-sub {
  font-size: 11px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.modal-detail-pane {
  overflow-y: auto;
  padding: 12px;
  background: var(--panel);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detail-empty,
.grid-empty,
.modal-loading,
.modal-error {
  font-size: 12px;
  color: var(--muted);
  margin: 0;
}

.modal-loading,
.modal-error {
  padding: 16px;
}

.modal-error {
  color: var(--mark-deep);
}

.detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.detail-mode-tag {
  padding: 1px 6px;
  border-radius: 2px;
  font-size: 10px;
  font-weight: 700;
}

.detail-mode-tag.is-hover {
  background: var(--focus-soft);
  color: var(--focus);
}

.detail-mode-tag.is-equipped {
  background: var(--ok-soft);
  color: var(--ok);
}

.detail-rarity-pill {
  font-family: var(--f-mono);
  font-size: 11px;
  color: var(--muted);
}

.detail-name {
  margin: 0;
  font-family: var(--f-display);
  font-size: 15px;
  color: var(--ink);
}

.detail-meta-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.meta-chip {
  padding: 1px 5px;
  border: 1px solid var(--line);
  border-radius: 2px;
  background: var(--surface);
  color: var(--body);
  font-size: 10px;
}

.meta-chip.is-set {
  border-color: var(--focus);
  color: var(--focus);
}

.meta-chip.is-highlight {
  border-color: var(--mark);
  color: var(--mark-deep);
}

.detail-desc {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--body);
  white-space: pre-line;
}

.detail-block {
  display: grid;
  gap: 5px;
  padding-top: 7px;
  border-top: 1px solid var(--line);
}

.detail-block-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
}

.detail-attr-list,
.detail-effect-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 4px;
}

.detail-attr-list li {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--body);
}

.detail-effect-list li {
  padding: 5px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  font-size: 11px;
}

.detail-effect-list li.is-active {
  border-color: var(--ok);
  background: var(--ok-soft);
}

.detail-effect-list li.is-locked {
  opacity: 0.72;
}

.ef-row-head {
  display: flex;
  justify-content: space-between;
  gap: 6px;
}

.ef-status {
  font-size: 10px;
  color: var(--muted);
}

.detail-effect-list li p {
  margin: 3px 0 0;
  color: var(--body);
  line-height: 1.4;
}

.modal-tuning-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: var(--panel);
  border-top: 1px solid var(--line);
}

.tuning-group {
  display: grid;
  gap: 4px;
}

.tuning-group.is-slider {
  flex: 1 1 220px;
  min-width: 200px;
}

.tuning-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
}

.tuning-segs {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
}

.tuning-seg-btn {
  padding: 3px 7px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.tuning-seg-btn.active {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 700;
}

.mono {
  font-family: var(--f-mono);
  font-variant-numeric: tabular-nums;
}
</style>
