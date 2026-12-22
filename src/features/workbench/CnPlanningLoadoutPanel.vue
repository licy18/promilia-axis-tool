<template>
  <section class="cn-loadout" data-testid="cn-planning-loadout">
    <label class="check">
      <input
        type="checkbox"
        data-testid="cn-use-loadout"
        :checked="Boolean(baseline.nativeLoadout)"
        @change="emit('update-baseline', { key: 'nativeLoadout', value: $event.target.checked ? 1 : 0 })"
      />
      计入灵子与装备
    </label>
    <template v-if="baseline.nativeLoadout">
      <p v-if="loadError" role="alert">
        {{ loadError }}<button type="button" @click="emit('load-catalog')">重试加载</button>
      </p>
      <p v-else-if="!catalog">正在加载当前客户端装配数据…</p>
      <template v-else>
        <p class="cn-loadout-note">
          未支持的灵子、星级或套装效果会列出缺口并阻止计算；{{
            baseline.ordinaryCritical === 2
              ? '当前普通伤害按暴击期望求值。'
              : baseline.ordinaryCritical === 1
                ? '普通暴击按当前来源属性与参考种子逐命中判定。'
                : '当前普通伤害沿用非暴击参考。'
          }}
        </p>

        <template v-if="section === 'all' || section === 'soulessence'">
          <div class="cn-soul-fields">
            <div class="cn-control-block">
              <div class="cn-control-head">
                <span class="cn-control-label">灵子</span>
                <select
                  class="cn-sr-only"
                  data-testid="cn-soulessence"
                  :value="baseline.soulessenceId ?? ''"
                  @change="updateSoul($event.target.value)"
                >
                  <option value="">未装备</option>
                  <option v-for="item in souls" :key="item.id" :value="item.id">{{ item.displayName }}</option>
                </select>
              </div>
              <CnDrawerPicker
                :model-value="baseline.soulessenceId ?? ''"
                :options="soulPickerOptions"
                :categories="['推荐', '本职业可用', '全职业通用']"
                :secondary-chips="soulRarityChips"
                placeholder="未装备灵子（点击搜索/推荐）"
                search-placeholder="搜索灵子名称、描述或 ID…"
                empty-option-label="卸下灵子"
                aria-label="灵子"
                trigger-test-id="cn-soulessence-picker"
                clearable
                @update:model-value="updateSoul($event)"
              />
            </div>

            <template v-if="soul">
              <select
                class="cn-sr-only"
                data-testid="cn-soulessence-rank"
                :value="baseline.soulessenceRank"
                @change="update('soulessenceRank', $event.target.value)"
              >
                <option v-for="r in sortedRanks" :key="r.id" :value="r.rank">
                  {{ r.rank }}阶 · 上限{{ r.rankLevelLimit }}级
                </option>
              </select>

              <div class="cn-control-block">
                <div class="cn-control-head">
                  <span class="cn-control-label">灵子等级</span>
                  <span class="cn-control-hint">上限 Lv.{{ soulLevelMax }}</span>
                </div>
                <CnLevelSliderInput
                  :model-value="baseline.soulessenceLevel ?? 1"
                  :min="1"
                  :max="soulLevelMax"
                  unit="级"
                  input-test-id="cn-soulessence-level"
                  input-aria-label="灵子等级"
                  slider-aria-label="灵子等级滑条"
                  :presets="soulLevelPresets"
                  @update:model-value="updateSoulLevel($event)"
                />
              </div>

              <div class="cn-control-block">
                <div class="cn-control-head">
                  <span class="cn-control-label">灵子星级</span>
                  <select
                    class="cn-sr-only"
                    data-testid="cn-soulessence-grade"
                    :value="baseline.soulessenceGrade"
                    @change="update('soulessenceGrade', $event.target.value)"
                  >
                    <option v-for="grade in grades" :key="grade" :value="grade">
                      {{ grade + 1 }}张 · {{ grade }}星
                    </option>
                  </select>
                </div>
                <div class="cn-seg-row" role="group" aria-label="灵子星级选择">
                  <button
                    v-for="grade in grades"
                    :key="grade"
                    type="button"
                    class="cn-seg-btn"
                    :class="{ active: Number(baseline.soulessenceGrade) === grade }"
                    :data-testid="`cn-soulessence-grade-btn-${grade}`"
                    :data-cn-tooltip="`${grade + 1}张 · ${grade}星`"
                    @click="update('soulessenceGrade', grade)"
                  >
                    <span>{{ grade }}星</span>
                    <small>{{ grade + 1 }}张</small>
                  </button>
                </div>
              </div>
            </template>
          </div>
          <p v-if="soul && showSupport" class="cn-soul-support-chip" data-testid="cn-soulessence-support">
            {{ soul.displayName }}：{{ soulSupport }}
          </p>
        </template>

        <NativeEquipmentPanel
          v-if="section === 'all' || section === 'equipment'"
          :selections="baseline.nativeEquipment ?? []"
          :source-catalog="catalog"
          :character-id="characterId"
          :resolved-effects="selection?.resolvedEffects ?? []"
          :default-open="section === 'equipment' || focusEquipSlotId != null"
          :focus-slot-id="focusEquipSlotId"
          :focus-nonce="focusEquipNonce"
          participating
          @change="emit('update-baseline', { key: 'nativeEquipment', value: $event })"
        />
      </template>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { buildCnDefaultSoulessenceSelection } from '../../domain/cnLoadoutDefaults';
import { getHeroSoulessenceRecommendations } from '../../domain/cnLoadoutRecommendations';
import CnDrawerPicker from './CnDrawerPicker.vue';
import CnLevelSliderInput from './CnLevelSliderInput.vue';
import NativeEquipmentPanel from './NativeEquipmentPanel.vue';

const props = defineProps({
  baseline: { type: Object, required: true },
  characterId: { type: Number, default: 101010 },
  catalog: { type: Object, default: null },
  selection: { type: Object, default: null },
  loadError: { type: String, default: '' },
  showSupport: { type: Boolean, default: true },
  section: { type: String, default: 'all' },
  focusEquipSlotId: { type: Number, default: null },
  focusEquipNonce: { type: Number, default: 0 },
});

const emit = defineEmits(['update-baseline', 'load-catalog']);

const heroRow = computed(() => props.catalog?.tables.hero.find(h => h.id === props.characterId) ?? null);
const soulRecs = computed(() => getHeroSoulessenceRecommendations(props.catalog, props.characterId));

const souls = computed(() =>
  (props.catalog?.tables.soulessence ?? []).filter(
    r => r.validProfession === 0 || r.validProfession === heroRow.value?.position,
  ),
);

const soulRarityChips = computed(() =>
  [...new Set(souls.value.map(s => s.rarity).filter(Boolean))]
    .sort((a, b) => b - a)
    .map(r => `${r}★`),
);

const soulPickerOptions = computed(() => {
  const pos = heroRow.value?.position;
  const recById = soulRecs.value.byId;
  return souls.value.map(item => {
    const recEntry = recById[item.id] ?? null;
    const isRec = Boolean(recEntry);
    const isClassMatch = pos != null && item.validProfession === pos;
    const isCurrent = item.id === props.baseline.soulessenceId;
    const categories = [];
    if (isRec) categories.push('推荐');
    categories.push(isClassMatch ? '本职业可用' : '全职业通用');
    const recRank = recEntry
      ? (recEntry.tier === 1 ? 20000 : 10000) + (item.rarity ?? 0) * 100 - recEntry.order
      : 0;
    return {
      value: item.id,
      label: item.displayName,
      sublabel: item.displayDescription ? item.displayDescription.replace(/\s+/g, ' ') : `ID #${item.id}`,
      badge: item.rarity ? `${item.rarity}★` : '',
      categories,
      secondaryGroup: item.rarity ? `${item.rarity}★` : '',
      recommended: isRec || isCurrent,
      recommendedTag: recEntry ? recEntry.label : isCurrent ? '当前' : '',
      recommendedTone: recEntry ? (recEntry.tier === 1 ? 'mark' : 'focus') : 'ok',
      sortRank: recEntry
        ? recRank
        : (isCurrent ? 5000 : 0) + (isClassMatch ? 500 : 0) + (item.rarity ?? 0) * 10,
      keywords: `${item.id} ${item.displayName} ${recEntry?.label ?? ''} ${item.displayDescription ?? ''}`,
    };
  });
});

const soul = computed(() => props.catalog?.tables.soulessence.find(r => r.id === props.baseline.soulessenceId));
const soulSupport = computed(() => {
  const resolved = props.selection?.resolvedEffects?.filter(e => e.soulessenceId === soul.value?.id) ?? [];
  return resolved.find(e => e.scopeNotice)?.scopeNotice ?? (resolved.length ? '技能效果已接入' : '技能效果待接入');
});
const ranksForSoul = soulId =>
  (props.catalog?.tables.soulessence_rank ?? [])
    .filter(r => r.relatedId === soulId)
    .sort((a, b) => (a.rankLevelLimit ?? 0) - (b.rankLevelLimit ?? 0) || a.rank - b.rank);

const sortedRanks = computed(() => ranksForSoul(soul.value?.id));
const soulLevelMax = computed(() =>
  sortedRanks.value.length ? Math.max(...sortedRanks.value.map(r => r.rankLevelLimit ?? 100)) : 100,
);
const soulLevelPresets = computed(() => [{ label: `满级 ${soulLevelMax.value}`, value: soulLevelMax.value }]);

function rankForSoulLevel(level, list) {
  if (!list.length) return null;
  const matched = list.find(r => (r.rankLevelLimit ?? 100) >= level);
  return matched ? matched.rank : list.at(-1).rank;
}

const grades = computed(() =>
  [...new Set((props.catalog?.tables.soulessence_grade ?? []).filter(r => r.soulessenceId === soul.value?.id).map(r => r.grade))].sort(
    (a, b) => a - b,
  ),
);

const update = (key, value) => emit('update-baseline', { key, value: value === '' ? null : Number(value) });

function updateSoulLevel(raw) {
  if (raw === '' || raw == null) return;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return;
  const clamped = Math.max(1, Math.min(soulLevelMax.value, Math.round(parsed)));
  const targetRank = rankForSoulLevel(clamped, sortedRanks.value);
  if (targetRank != null && Number(props.baseline.soulessenceRank) !== targetRank) {
    emit('update-baseline', { key: 'soulessenceRank', value: targetRank });
  }
  emit('update-baseline', { key: 'soulessenceLevel', value: clamped });
}

function updateSoul(value) {
  const nextId = value === '' || value == null ? null : Number(value);
  const wasEmpty = props.baseline.soulessenceId == null || props.baseline.soulessenceId === '';
  emit('update-baseline', { key: 'soulessenceId', value: nextId });
  if (nextId != null) {
    if (wasEmpty && props.catalog) {
      const defaults = buildCnDefaultSoulessenceSelection(props.catalog, nextId);
      emit('update-baseline', { key: 'soulessenceRank', value: defaults.soulessenceRank });
      emit('update-baseline', { key: 'soulessenceLevel', value: defaults.soulessenceLevel });
      emit('update-baseline', { key: 'soulessenceGrade', value: defaults.soulessenceGrade });
      return;
    }
    const nextRanks = ranksForSoul(nextId);
    const nextMax = nextRanks.length ? Math.max(...nextRanks.map(r => r.rankLevelLimit ?? 100)) : 100;
    const curLevel = Number(props.baseline.soulessenceLevel ?? 1);
    const clampedLevel = Math.max(1, Math.min(nextMax, Number.isFinite(curLevel) ? curLevel : 1));
    const targetRank = rankForSoulLevel(clampedLevel, nextRanks);
    if (targetRank != null && Number(props.baseline.soulessenceRank) !== targetRank) {
      emit('update-baseline', { key: 'soulessenceRank', value: targetRank });
    }
    if (clampedLevel !== props.baseline.soulessenceLevel) {
      emit('update-baseline', { key: 'soulessenceLevel', value: clampedLevel });
    }
  }
}
</script>

<style scoped>
.cn-loadout {
  border-top: 1px solid var(--line);
  margin: 10px 0;
  padding-top: 8px;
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

.cn-soul-fields {
  display: grid;
  gap: 10px;
}

.cn-control-block {
  display: grid;
  gap: 5px;
  min-width: 0;
}

.cn-control-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cn-control-label {
  font-size: 12px;
  color: var(--body);
  font-weight: 600;
}

.cn-control-hint {
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.cn-stepper-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.cn-step-btn {
  width: 28px;
  height: 30px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font-size: 14px;
  cursor: pointer;
}

.cn-step-btn:hover:not(:disabled) {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--focus);
}

.cn-step-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.cn-step-input {
  width: 68px;
  min-height: 30px;
  padding: 4px 6px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.cn-quick-chip {
  min-height: 30px;
  padding: 0 8px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
}

.cn-quick-chip.active,
.cn-quick-chip:hover {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
}

.cn-seg-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(56px, 1fr));
  gap: 4px;
}

.cn-seg-btn {
  display: grid;
  gap: 1px;
  padding: 4px 6px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  text-align: center;
  cursor: pointer;
}

.cn-seg-btn small {
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.cn-seg-btn:hover:not(.active) {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--ink);
}

.cn-seg-btn.active {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 700;
}

.cn-seg-btn.active small {
  color: var(--on-sel);
  opacity: 0.85;
}

.check {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 7px;
  margin: 6px 0 10px;
  color: var(--ink);
  font-size: 13px;
}

.check input {
  accent-color: var(--focus);
}

.cn-loadout-note {
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
  margin: 0 0 8px;
}

.cn-soul-support-chip {
  display: inline-block;
  margin: 8px 0 0;
  padding: 3px 8px;
  border-radius: var(--r-btn);
  background: var(--focus-soft);
  border: 1px solid var(--focus);
  color: var(--ink);
  font-size: 12px;
}

[role='alert'] {
  color: var(--mark-deep);
  font-size: 12px;
}
</style>
