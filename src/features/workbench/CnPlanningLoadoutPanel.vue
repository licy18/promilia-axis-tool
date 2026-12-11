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
          未支持的灵子、品阶或套装效果会列出缺口并阻止计算；{{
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
              <div class="cn-control-block">
                <div class="cn-control-head">
                  <span class="cn-control-label">灵子等级</span>
                  <span class="cn-control-hint">上限 Lv.{{ soulLevelMax }}</span>
                </div>
                <div class="cn-stepper-row">
                  <button
                    type="button"
                    class="cn-step-btn"
                    :disabled="(baseline.soulessenceLevel ?? 1) <= 1"
                    @click="stepSoulLevel(-1)"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    class="cn-step-input"
                    min="1"
                    :max="soulLevelMax"
                    data-testid="cn-soulessence-level"
                    :value="baseline.soulessenceLevel"
                    @input="update('soulessenceLevel', $event.target.value)"
                  />
                  <button
                    type="button"
                    class="cn-step-btn"
                    :disabled="(baseline.soulessenceLevel ?? 1) >= soulLevelMax"
                    @click="stepSoulLevel(1)"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    class="cn-quick-chip"
                    :class="{ active: (baseline.soulessenceLevel ?? 1) === soulLevelMax }"
                    @click="update('soulessenceLevel', soulLevelMax)"
                  >
                    满级 {{ soulLevelMax }}
                  </button>
                </div>
              </div>

              <div class="cn-control-block">
                <div class="cn-control-head">
                  <span class="cn-control-label">灵子突破</span>
                  <select
                    class="cn-sr-only"
                    data-testid="cn-soulessence-rank"
                    :value="baseline.soulessenceRank"
                    @change="update('soulessenceRank', $event.target.value)"
                  >
                    <option v-for="r in ranks" :key="r.id" :value="r.rank">
                      阶段{{ r.rank }} · 上限{{ r.rankLevelLimit }}级
                    </option>
                  </select>
                </div>
                <div class="cn-seg-row" role="group" aria-label="灵子突破阶段">
                  <button
                    v-for="r in ranks"
                    :key="r.id"
                    type="button"
                    class="cn-seg-btn"
                    :class="{ active: Number(baseline.soulessenceRank) === r.rank }"
                    :data-testid="`cn-soulessence-rank-btn-${r.rank}`"
                    :title="`阶段 ${r.rank} · 等级上限 ${r.rankLevelLimit}`"
                    @click="update('soulessenceRank', r.rank)"
                  >
                    <span>{{ r.rank }}阶</span>
                    <small>Lv.{{ r.rankLevelLimit }}</small>
                  </button>
                </div>
              </div>

              <div class="cn-control-block">
                <div class="cn-control-head">
                  <span class="cn-control-label">灵子叠加</span>
                  <select
                    class="cn-sr-only"
                    data-testid="cn-soulessence-grade"
                    :value="baseline.soulessenceGrade"
                    @change="update('soulessenceGrade', $event.target.value)"
                  >
                    <option v-for="grade in grades" :key="grade" :value="grade">
                      {{ grade + 1 }}张 · 叠加{{ grade }}阶
                    </option>
                  </select>
                </div>
                <div class="cn-seg-row" role="group" aria-label="灵子叠加阶数">
                  <button
                    v-for="grade in grades"
                    :key="grade"
                    type="button"
                    class="cn-seg-btn"
                    :class="{ active: Number(baseline.soulessenceGrade) === grade }"
                    :data-testid="`cn-soulessence-grade-btn-${grade}`"
                    :title="`${grade + 1}张 · 叠加${grade}阶`"
                    @click="update('soulessenceGrade', grade)"
                  >
                    <span>{{ grade }}阶</span>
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
          :default-open="section === 'equipment'"
          participating
          @change="emit('update-baseline', { key: 'nativeEquipment', value: $event })"
        />
      </template>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import CnDrawerPicker from './CnDrawerPicker.vue';
import NativeEquipmentPanel from './NativeEquipmentPanel.vue';

const props = defineProps({
  baseline: { type: Object, required: true },
  characterId: { type: Number, default: 101010 },
  catalog: { type: Object, default: null },
  selection: { type: Object, default: null },
  loadError: { type: String, default: '' },
  showSupport: { type: Boolean, default: true },
  section: { type: String, default: 'all' },
});

const emit = defineEmits(['update-baseline', 'load-catalog']);

const heroRow = computed(() => props.catalog?.tables.hero.find(h => h.id === props.characterId) ?? null);

function parseIdPipe(raw) {
  return new Set(
    String(raw ?? '')
      .split('|')
      .map(s => Number(s.trim()))
      .filter(n => Number.isSafeInteger(n) && n > 0),
  );
}

const recTier1Ids = computed(() => parseIdPipe(heroRow.value?.recommend_soulessence1));
const recTier2Ids = computed(() => parseIdPipe(heroRow.value?.recommend_soulessence2));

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
  return souls.value.map(item => {
    const isRec1 = recTier1Ids.value.has(item.id);
    const isRec2 = recTier2Ids.value.has(item.id);
    const isRec = isRec1 || isRec2;
    const isClassMatch = pos != null && item.validProfession === pos;
    const isCurrent = item.id === props.baseline.soulessenceId;
    const categories = [];
    if (isRec) categories.push('推荐');
    categories.push(isClassMatch ? '本职业可用' : '全职业通用');
    return {
      value: item.id,
      label: item.displayName,
      sublabel: item.displayDescription ? item.displayDescription.replace(/\s+/g, ' ') : `ID #${item.id}`,
      badge: item.rarity ? `${item.rarity}★` : '',
      categories,
      secondaryGroup: item.rarity ? `${item.rarity}★` : '',
      recommended: isRec || isCurrent,
      recommendedTag: isRec1 || isRec2 ? '推荐' : isCurrent ? '当前' : '',
      recommendedTone: isRec1 ? 'mark' : 'focus',
      sortRank: (isRec1 ? 3000 : isRec2 ? 2000 : 0) + (isClassMatch ? 500 : 0) + (item.rarity ?? 0) * 10,
      keywords: `${item.id} ${item.displayName} ${item.displayDescription ?? ''}`,
    };
  });
});

const soul = computed(() => props.catalog?.tables.soulessence.find(r => r.id === props.baseline.soulessenceId));
const soulSupport = computed(() => {
  const resolved = props.selection?.resolvedEffects?.filter(e => e.soulessenceId === soul.value?.id) ?? [];
  return resolved.find(e => e.scopeNotice)?.scopeNotice ?? (resolved.length ? '技能效果已接入' : '技能效果待接入');
});
const ranks = computed(() => (props.catalog?.tables.soulessence_rank ?? []).filter(r => r.relatedId === soul.value?.id));
const rank = computed(() => ranks.value.find(r => r.rank === props.baseline.soulessenceRank));
const soulLevelMax = computed(() => rank.value?.rankLevelLimit ?? 100);
const grades = computed(() =>
  [...new Set((props.catalog?.tables.soulessence_grade ?? []).filter(r => r.soulessenceId === soul.value?.id).map(r => r.grade))].sort(
    (a, b) => a - b,
  ),
);

const update = (key, value) => emit('update-baseline', { key, value: value === '' ? null : Number(value) });
const updateSoul = value => emit('update-baseline', { key: 'soulessenceId', value: value === '' || value == null ? null : Number(value) });

function stepSoulLevel(delta) {
  const cur = Number(props.baseline.soulessenceLevel ?? 1);
  const next = Math.max(1, Math.min(soulLevelMax.value, cur + delta));
  update('soulessenceLevel', next);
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
