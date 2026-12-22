<template>
  <aside
    class="cn-char-drawer"
    role="dialog"
    aria-label="角色与奇波配装抽屉"
    data-testid="cn-character-drawer"
    @keydown.esc.stop.prevent="emit('close')"
  >
    <header class="cn-drawer-top">
      <div class="cn-hero-switcher" role="tablist" aria-label="切换队伍角色">
        <button
          v-for="actor in teamActors"
          :key="actor.characterId"
          type="button"
          role="tab"
          class="cn-hero-pill"
          :class="{ active: actor.characterId === hero?.characterId }"
          :aria-selected="actor.characterId === hero?.characterId"
          :data-testid="`cn-drawer-actor-${actor.characterId}`"
          @click="emit('select-actor', actor.characterId)"
        >
          <span class="cn-hero-avatar">{{ actor.name.slice(0, 1) }}</span>
          <span>{{ actor.name }}</span>
        </button>
      </div>
      <button
        type="button"
        class="cn-drawer-close"
        aria-label="关闭配装抽屉"
        data-testid="cn-workbench-close-inspector"
        @click="emit('close')"
      >
        ✕
      </button>
    </header>

    <section v-if="hero" class="cn-identity-band">
      <div class="cn-identity-main">
        <div class="cn-identity-avatar">{{ hero.name.slice(0, 1) }}</div>
        <div class="cn-identity-copy">
          <div class="cn-identity-title">
            <strong>{{ hero.name }}</strong>
            <span class="cn-mono-id">#{{ hero.characterId }}</span>
            <span class="cn-source-chip">{{ baseline.nativePanel ? '公测原表' : '自定义面板' }}</span>
          </div>
          <div class="cn-identity-sub">
            <span>Lv.{{ baseline.nativePanel ? baseline.characterLevel : (baseline.referenceCharacterLevel ?? 50) }}</span>
            <span>· {{ baseline.grade ?? 0 }} 弦</span>
            <span v-if="baseline.nativePanel">· 星赐阶段 {{ baseline.talentRank }}</span>
            <span v-if="activePet">· 奇波 {{ activePet.name }}</span>
          </div>
        </div>
      </div>

      <div class="cn-stat-strip" data-testid="cn-drawer-stat-strip">
        <div class="cn-stat-cell">
          <small>攻击</small>
          <strong>{{ formatStat(displayStats.attack, 1) }}</strong>
        </div>
        <div class="cn-stat-cell">
          <small>防御</small>
          <strong>{{ formatStat(displayStats.defense, 1) }}</strong>
        </div>
        <div class="cn-stat-cell">
          <small>超限强度</small>
          <strong>{{ formatStat(displayStats.mastery, 1) }}</strong>
        </div>
        <div class="cn-stat-cell">
          <small>暴击·暴伤</small>
          <strong>{{ formatPercent(displayStats.critRate, 1) }} / {{ formatPercent(displayStats.critDamage, 0) }}</strong>
        </div>
      </div>
    </section>

    <nav class="cn-drawer-tabs" role="tablist" aria-label="配装分类">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        class="cn-drawer-tab"
        :class="{ active: activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        :data-testid="`cn-char-tab-${tab.id}`"
        @click="activeTab = tab.id"
      >
        <span>{{ tab.label }}</span>
        <i v-if="tabHasGap(tab.id)" class="cn-tab-gap-dot" aria-hidden="true" />
      </button>
    </nav>

    <div class="cn-drawer-body">
      <!-- Tab 1: 角色 -->
      <div v-if="activeTab === 'role'" class="cn-tab-panel" data-testid="cn-char-panel-role">
        <div class="cn-panel-mode-row">
          <label class="cn-check-row">
            <input
              type="checkbox"
              data-testid="cn-use-cultivation"
              :checked="Boolean(baseline.nativePanel)"
              @change="update('nativePanel', $event.target.checked ? 1 : 0)"
            />
            <span>公测原表直选（等级与星赐面板）</span>
          </label>
          <div class="cn-mode-pills" role="group" aria-label="面板来源模式">
            <button type="button" :class="{ active: Boolean(baseline.nativePanel) }" @click="update('nativePanel', 1)">公测原表</button>
            <button type="button" :class="{ active: !baseline.nativePanel }" @click="update('nativePanel', 0)">自定义面板</button>
          </div>
        </div>

        <div
          v-if="firstPassiveAlwaysOn"
          class="cn-check-row is-static"
          data-testid="cn-first-passive-always-on"
        >
          <span>第一被动常驻生效（第二被动统一未接）</span>
        </div>
        <label v-else class="cn-check-row">
          <input
            type="checkbox"
            data-testid="cn-first-passive-startup"
            :checked="baseline.firstPassiveStartup === 1"
            @change="update('firstPassiveStartup', $event.target.checked ? 1 : 0)"
          />
          <span>开场第一被动（第二被动统一未接）</span>
        </label>

        <section v-if="publicSource" class="cn-hero-favorability" aria-label="角色好感度">
          <strong>角色好感度</strong>
          <CnLevelSliderInput
            :model-value="heroFavorability.level" :min="0" :max="10" unit="级"
            input-test-id="cn-hero-favorability-level" input-aria-label="角色好感度"
            :presets="[{ label: '满级 10', value: 10 }]"
            :disabled="cultivationLocked || !heroFavorability.supported"
            @update:model-value="update('heroFavorabilityLevel', $event)"
          />
          <small v-if="cultivationLocked">沿用实录面板，不重复叠加</small>
          <small v-else-if="!heroFavorability.supported">该角色无原表好感加成</small>
          <small v-else data-testid="cn-hero-favorability-bonus">{{ heroFavorabilitySummary || '当前无加成' }}</small>
          <small v-if="!cultivationLocked && heroFavorability.supported && !baseline.nativePanel">好感加成在公测原表面板中生效</small>
        </section>

        <div v-if="baseline.nativePanel" class="cn-field-grid">
          <div class="cn-span-full cn-segmented-block">
            <div class="cn-grade-header">
              <span>角色等级</span>
              <small>上限 Lv.{{ publicSource ? 100 : (talentRank?.levelLimit ?? 100) }}</small>
            </div>
            <CnLevelSliderInput
              :model-value="baseline.characterLevel"
              :min="1"
              :max="publicSource ? 100 : (talentRank?.levelLimit ?? 100)"
              unit="级"
              input-test-id="cn-character-level"
              input-aria-label="角色等级"
              slider-aria-label="角色等级滑条"
              :presets="[{ label: `上限 Lv.${publicSource ? 100 : (talentRank?.levelLimit ?? 100)}`, value: publicSource ? 100 : (talentRank?.levelLimit ?? 100) }]"
              @update:model-value="update('characterLevel', $event)"
            />
          </div>
          <div class="cn-span-full cn-segmented-block">
            <div class="cn-grade-header">
              <span>星赐阶段（临阶）</span>
              <small v-if="talentRank?.levelLimit != null">上限 Lv.{{ talentRank.levelLimit }}</small>
              <select
                class="cn-sr-only"
                data-testid="cn-talent-rank"
                :value="baseline.talentRank"
                @change="update('talentRank', $event.target.value)"
              >
                <option v-for="rank in talentRanks" :key="rank.rank" :value="rank.rank">
                  阶段{{ rank.rank }}{{ rank.levelLimit == null ? '' : ` · 上限${rank.levelLimit}` }}
                </option>
              </select>
            </div>
            <div class="cn-segment-row" role="group" aria-label="星赐阶段分段选择">
              <button
                v-for="rank in talentRanks"
                :key="`rank-${rank.rank}`"
                type="button"
                class="cn-seg-btn"
                :class="{ active: Number(baseline.talentRank) === Number(rank.rank) }"
                :data-cn-tooltip="rank.levelLimit == null ? `阶段${rank.rank}` : `阶段${rank.rank} · 上限 Lv.${rank.levelLimit}`"
                @click="update('talentRank', rank.rank)"
              >
                {{ rank.rank }}阶
              </button>
            </div>
          </div>
        </div>

        <fieldset v-if="baseline.nativePanel && support.cultivation" class="cn-runes-box">
          <legend>当前阶段星赐节点</legend>
          <label v-for="rune in support.cultivation.runeOptions" :key="rune.id" class="cn-check-row">
            <template v-if="rune.count > 1">
              <span>{{ rune.label }}</span>
              <input
                type="number"
                class="cn-rune-num"
                min="0"
                :max="rune.count"
                :data-testid="`cn-talent-rune-count-${rune.id}`"
                :value="baseline.talentRunes?.filter(id => id === rune.id).length ?? 0"
                @change="setRuneCount(rune.id, $event.target.value, rune.count)"
              />
              <small>/ {{ rune.count }}</small>
            </template>
            <template v-else>
              <input
                type="checkbox"
                :data-testid="`cn-talent-rune-${rune.id}`"
                :checked="baseline.talentRunes?.includes(rune.id)"
                @change="toggleRune(rune.id, $event.target.checked)"
              />
              <span>{{ rune.label }}</span>
            </template>
          </label>
        </fieldset>

        <div class="cn-grade-block">
          <div class="cn-grade-header">
            <span>定弦</span>
            <select
              class="cn-grade-select"
              data-testid="cn-grade"
              :value="baseline.grade ?? 0"
              @change="update('grade', $event.target.value)"
            >
              <option v-for="g in 7" :key="g - 1" :value="g - 1">{{ gradeLabels[g - 1] }}</option>
            </select>
          </div>
          <div class="cn-grade-segments" role="group" aria-label="定弦分段选择">
            <button
              v-for="g in 7"
              :key="`seg-${g - 1}`"
              type="button"
              :class="{ active: (baseline.grade ?? 0) === g - 1 }"
              @click="update('grade', g - 1)"
            >
              {{ g - 1 }}弦
            </button>
          </div>
        </div>

        <section v-if="baseline.nativePanel" class="cn-auto-skills-box" data-testid="cn-auto-skill-levels">
          <div class="cn-grade-header">
            <span>当前技能等级（由临阶与星赐自动计算）</span>
          </div>
          <div class="cn-auto-skills-grid">
            <div v-for="slot in skillSlots" :key="slot.skillId" class="cn-auto-skill-card">
              <div class="cn-auto-skill-top">
                <strong>{{ slot.label }}</strong>
                <span class="cn-auto-skill-lv">Lv.{{ support.skillPlan?.levels?.[slot.skillId] ?? 1 }}</span>
              </div>
              <small>基础 {{ support.skillPlan?.baseLevels?.[slot.skillId] ?? 1 }} + 星赐 +{{ support.skillPlan?.bonusesBySkill?.[slot.skillId] ?? 0 }}</small>
            </div>
          </div>
        </section>

        <template v-else>
          <label class="cn-check-row">
            <input
              type="checkbox"
              data-testid="cn-use-individual-skill-levels"
              :checked="Boolean(support.skillPlan?.independent)"
              @change="toggleIndependent($event.target.checked)"
            />
            <span>分别设置各技能基础等级</span>
          </label>

          <div v-if="support.skillPlan?.independent" class="cn-skill-stepper-grid" data-testid="cn-individual-skill-levels">
            <div v-for="slot in skillSlots" :key="slot.skillId" class="cn-skill-stepper-card">
              <div class="cn-skill-stepper-head">
                <strong>{{ slot.label }}</strong>
                <small>实际 {{ support.skillPlan.levels[slot.skillId] }}级</small>
                <select
                  class="cn-sr-only"
                  :data-testid="`cn-skill-base-level-${slot.skillId}`"
                  :value="baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel"
                  @change="updateSkill(slot.skillId, $event.target.value)"
                >
                  <option v-for="level in support.skillPlan.optionsBySkill[slot.skillId]" :key="level" :value="level">{{ level }}级</option>
                </select>
              </div>
              <div class="cn-stepper-bar">
                <button
                  type="button"
                  class="cn-step-btn"
                  aria-label="降低技能基础等级"
                  :disabled="(baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel) <= (support.skillPlan.optionsBySkill[slot.skillId]?.[0] ?? 1)"
                  @click="stepSkill(slot.skillId, -1)"
                >−</button>
                <span class="cn-step-val">Lv.{{ baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel }}</span>
                <button
                  type="button"
                  class="cn-step-btn"
                  aria-label="提高技能基础等级"
                  :disabled="(baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel) >= (support.skillPlan.optionsBySkill[slot.skillId]?.at(-1) ?? 10)"
                  @click="stepSkill(slot.skillId, 1)"
                >+</button>
                <div class="cn-step-presets">
                  <button
                    v-for="preset in quickPresetsForOptions(support.skillPlan.optionsBySkill[slot.skillId])"
                    :key="preset"
                    type="button"
                    class="cn-preset-chip"
                    :class="{ active: Number(baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel) === preset }"
                    @click="updateSkill(slot.skillId, preset)"
                  >{{ preset }}</button>
                </div>
              </div>
            </div>
          </div>
        </template>

        <div class="cn-field-grid">
          <div v-if="!baseline.nativePanel && !support.skillPlan?.independent" class="cn-span-full cn-segmented-block">
            <div class="cn-grade-header">
              <span>统一技能等级</span>
              <select
                class="cn-sr-only"
                data-testid="cn-reference-skill-level"
                :value="baseline.skillLevel"
                @change="update('skillLevel', $event.target.value)"
              >
                <option v-for="level in support.skillLevels" :key="level" :value="level">{{ level }}级</option>
              </select>
            </div>
            <div class="cn-stepper-bar">
              <button
                type="button"
                class="cn-step-btn"
                aria-label="降低统一技能等级"
                :disabled="Number(baseline.skillLevel) <= (support.skillLevels?.[0] ?? 1)"
                @click="stepUnifiedSkill(-1)"
              >−</button>
              <span class="cn-step-val">Lv.{{ baseline.skillLevel }}</span>
              <button
                type="button"
                class="cn-step-btn"
                aria-label="提高统一技能等级"
                :disabled="Number(baseline.skillLevel) >= (support.skillLevels?.at(-1) ?? 10)"
                @click="stepUnifiedSkill(1)"
              >+</button>
              <div class="cn-step-presets">
                <button
                  v-for="preset in quickPresetsForOptions(support.skillLevels)"
                  :key="preset"
                  type="button"
                  class="cn-preset-chip"
                  :class="{ active: Number(baseline.skillLevel) === preset }"
                  @click="update('skillLevel', preset)"
                >{{ preset }}</button>
              </div>
            </div>
          </div>
          <label>
            <span>初始能量 (SP)</span>
            <input
              type="number"
              min="0"
              max="100"
              data-testid="cn-reference-energy"
              :value="baseline.initialEnergy ?? 0"
              @input="update('initialEnergy', $event.target.value)"
            />
          </label>
          <label>
            <span>初始自身生命 (%)</span>
            <input
              type="number"
              min="1"
              max="100"
              step="1"
              data-testid="cn-initial-hp-percent"
              :value="baseline.actorInitialHpPercent ?? 100"
              @input="update('actorInitialHpPercent', $event.target.value)"
            />
          </label>
          <label>
            <span>参考攻击力</span>
            <input
              type="number"
              min="1"
              data-testid="cn-reference-attack"
              :disabled="Boolean(baseline.nativePanel)"
              :value="baseline.attack"
              @input="update('attack', $event.target.value)"
            />
          </label>
          <label>
            <span>参考防御力</span>
            <input
              type="number"
              min="0"
              data-testid="cn-reference-actor-defense"
              :disabled="Boolean(baseline.nativePanel)"
              :value="baseline.actorDefense"
              @input="update('actorDefense', $event.target.value)"
            />
          </label>
          <label>
            <span>参考自身生命上限</span>
            <input
              type="number"
              min="1"
              data-testid="cn-reference-actor-hp"
              :disabled="Boolean(baseline.nativePanel)"
              :value="baseline.actorMaxHp ?? 10000"
              @input="update('actorMaxHp', $event.target.value)"
            />
          </label>
        </div>
      </div>

      <!-- Tab 2: 灵子 -->
      <div v-else-if="activeTab === 'soulessence'" class="cn-tab-panel" data-testid="cn-char-panel-soulessence">
        <div v-if="!baseline.nativePanel" class="cn-guided-empty" data-testid="cn-loadout-guided-empty">
          <strong>灵子装配需要公测原表直选面板</strong>
          <p>当前处于自定义面板模式。切换到公测原表后，即可选择灵子、等级与星级并自动计入属性与触发效果。</p>
          <button
            type="button"
            class="cn-primary-btn"
            data-testid="cn-switch-to-native-panel"
            @click="switchToNativePanelWithLoadout"
          >
            切换到公测原表
          </button>
        </div>
        <CnPlanningLoadoutPanel
          v-else
          section="soulessence"
          :character-id="hero?.characterId ?? 101010"
          :baseline="baseline"
          :catalog="loadoutCatalog"
          :selection="support.cultivation?.panel?.loadout ?? null"
          :load-error="loadoutError"
          @update-baseline="emit('update-baseline', $event)"
          @load-catalog="emit('load-catalog')"
        />
      </div>

      <!-- Tab 3: 装备 -->
      <div v-else-if="activeTab === 'equipment'" class="cn-tab-panel" data-testid="cn-char-panel-equipment">
        <div v-if="!baseline.nativePanel" class="cn-guided-empty" data-testid="cn-equipment-guided-empty">
          <strong>装备与套装装配需要公测原表直选面板</strong>
          <p>当前处于自定义面板模式。切换到公测原表后，即可配置 5 槽装备强化、品质与星级，查看套装激活与词条接入状态。</p>
          <button
            type="button"
            class="cn-primary-btn"
            data-testid="cn-switch-to-native-panel"
            @click="switchToNativePanelWithLoadout"
          >
            切换到公测原表
          </button>
        </div>
        <CnPlanningLoadoutPanel
          v-else
          section="equipment"
          :character-id="hero?.characterId ?? 101010"
          :baseline="baseline"
          :catalog="loadoutCatalog"
          :selection="support.cultivation?.panel?.loadout ?? null"
          :load-error="loadoutError"
          :focus-equip-slot-id="focusEquipSlotId"
          :focus-equip-nonce="focusEquipNonce"
          @update-baseline="emit('update-baseline', $event)"
          @load-catalog="emit('load-catalog')"
        />
      </div>

      <!-- Tab 4: 奇波 -->
      <div v-else-if="activeTab === 'pet'" class="cn-tab-panel" data-testid="cn-pet-configuration">
        <p class="cn-pet-rdps-hint">提示：rDPS 归属口径下，所有奇波增益与奇波自身出伤均独立成行（kibo:&lt;petId&gt;），含作用于主人的增益。</p>
        <div class="cn-field-grid">
          <div class="cn-span-full cn-segmented-block">
            <div class="cn-grade-header">
              <span>出战奇波</span>
              <small v-if="heroElementLabels.length">角色元素：{{ heroElementLabels.join(' / ') }}</small>
              <select
                class="cn-sr-only"
                data-testid="cn-pet-select"
                :value="petSelection?.petId ?? ''"
                @change="emit('update-pet', { key: 'petId', value: $event.target.value })"
              >
                <option value="">不出战</option>
                <option v-for="pet in pets" :key="pet.id" :value="pet.id">{{ pet.name }}</option>
              </select>
            </div>
            <CnDrawerPicker
              :model-value="petSelection?.petId ?? ''"
              :options="petPickerOptions"
              :categories="petElementCategories"
              :category-colors="ELEMENT_COLOR_MAP"
              :quick-toggle-label="heroElementLabels.length ? '仅同元素' : ''"
              placeholder="选择出战奇波"
              search-placeholder="搜索奇波名称、ID 或元素"
              empty-option-label="不出战"
              aria-label="出战奇波选择器"
              trigger-test-id="cn-pet-picker-trigger"
              clearable
              @update:model-value="emit('update-pet', { key: 'petId', value: $event })"
            />
          </div>
          <template v-if="activePet">
            <div class="cn-span-full cn-segmented-block">
              <div class="cn-grade-header">
                <span>奇波等级</span>
                <small>上限 Lv.{{ activePet.maxLevel }}</small>
              </div>
              <CnLevelSliderInput
                :model-value="petSelection.petLevel"
                :min="1"
                :max="activePet.maxLevel"
                unit="级"
                input-test-id="cn-pet-level"
                input-aria-label="奇波等级"
                slider-aria-label="奇波等级滑条"
                :presets="[{ label: `满级 ${activePet.maxLevel}`, value: activePet.maxLevel }]"
                @update:model-value="emit('update-pet', { key: 'petLevel', value: $event })"
              />
            </div>
            <div v-if="publicSource" class="cn-span-full cn-segmented-block">
              <div class="cn-grade-header">
                <span>特技等级</span>
                <small>1–5 级（留空按奇波等级）</small>
              </div>
              <CnLevelSliderInput
                :model-value="petSelection.signatureLevel ?? ''"
                :min="1"
                :max="5"
                allow-empty
                placeholder="按奇波等级"
                unit="级"
                input-test-id="cn-pet-signature-level"
                input-aria-label="特技等级"
                slider-aria-label="特技等级滑条"
                @update:model-value="emit('update-pet', { key: 'signatureLevel', value: $event })"
              />
            </div>
            <label>
              <span>奇波初始能量</span>
              <input
                type="number"
                min="0"
                :max="activePet.maxSp"
                step="1"
                data-testid="cn-pet-initial-sp"
                :value="petSelection.initialSp"
                @change="emit('update-pet', { key: 'initialSp', value: $event.target.value })"
              />
            </label>
          </template>
        </div>

        <CnDirectLoadoutModal
          v-if="activePet && petSelection && publicSource"
          embedded
          :theme="theme"
          :baseline="baseline"
          :active-pet="activePet"
          :pet-selection="petSelection"
          :cultivation-locked="cultivationLocked"
          @update-pet="emit('update-pet', $event)"
        />

        <fieldset v-if="activePet && publicSource" class="cn-runes-box">
          <legend>奇波战斗面板覆写</legend>
          <div class="cn-field-grid">
            <label v-for="field in petPanelFields" :key="field.id">
              <span>{{ field.label }}</span>
              <input
                type="number"
                min="0"
                step="any"
                placeholder="使用模板值"
                :data-testid="`cn-pet-attribute-${field.id}`"
                :value="petSelection.combatAttributes?.[field.id] ?? ''"
                @change="emit('update-pet', { key: 'combatAttributes', value: { id: field.id, value: $event.target.value } })"
              />
            </label>
          </div>
        </fieldset>
      </div>
    </div>

    <footer class="cn-drawer-footer">
      <ul v-if="support.issues?.length" class="cn-gap-list" data-testid="cn-planning-calculation-gaps">
        <li v-for="issue in support.issues" :key="issue">{{ issue }}</li>
      </ul>
      <p v-else class="cn-gap-clean">当前角色配置无已知阻塞缺口。</p>
    </footer>
  </aside>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { azprGeneratedData } from '../../data/azprGenerated';
import { CN_MARK_ELEMENT_NAMES, CN_MARK_LABELS } from '../../domain/cnCommonMarks';
import { getCnPetDisplayMeta, getHeroPetRecommendations } from '../../domain/cnLoadoutRecommendations';
import { CN_PLANNING_TALENT_RANKS } from '../../domain/cnPlanningCultivation';
import { CN_PLANNING_SKILL_LEVEL_SLOTS } from '../../domain/cnPlanningSkillLevels';
import { CN_LIVE_35102511_SOURCE_ID, CN_PUBLIC_BETA_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import { formatPercent, formatStat } from './cnDisplayFormat';
import { resolveCnHeroFavorabilityBonus } from '../../domain/cnPanelCultivation';
import CnDirectLoadoutModal from './CnDirectLoadoutModal.vue';
import CnDrawerPicker from './CnDrawerPicker.vue';
import CnLevelSliderInput from './CnLevelSliderInput.vue';
import CnPlanningLoadoutPanel from './CnPlanningLoadoutPanel.vue';

const ELEMENT_COLOR_MAP = {
  火: '--el-fire',
  风: '--el-wind',
  地: '--el-earth',
  木: '--el-wood',
  冰: '--el-ice',
  水: '--el-water',
  雷: '--el-thunder',
  光: '--el-light',
  暗: '--el-dark',
  无: '--el-wu',
};
const ELEMENT_ORDER = ['火', '风', '地', '木', '冰', '水', '雷', '光', '暗', '无'];
const kiboElementMap = new Map(
  (azprGeneratedData?.tables?.kibos?.items ?? []).map(item => [Number(item.id), String(item.element ?? '').trim()])
);
const heroElementMap = new Map(
  (azprGeneratedData?.tables?.characters?.items ?? []).map(item => [Number(item.id), item.element])
);

const gradeLabels = ['零弦', '一弦', '二弦', '三弦', '四弦', '五弦', '六弦'];
const tabs = [
  { id: 'role', label: '角色' },
  { id: 'soulessence', label: '灵子' },
  { id: 'equipment', label: '装备' },
  { id: 'pet', label: '奇波' },
];
const petPanelFields = [
  { id: 1, label: '攻击' },
  { id: 3, label: '防御' },
  { id: 5, label: '生命' },
  { id: 229, label: '超限强度' },
  { id: 230, label: '削韧' },
];

const props = defineProps({
  hero: { type: Object, default: null },
  teamActors: { type: Array, default: () => [] },
  baseline: { type: Object, required: true },
  support: { type: Object, required: true },
  publicSource: { type: Boolean, default: true },
  sourceSnapshotId: { type: String, default: CN_PUBLIC_BETA_SOURCE_ID },
  theme: { type: String, default: 'light' },
  cultivationLocked: Boolean,
  loadoutCatalog: { type: Object, default: null },
  loadoutError: { type: String, default: '' },
  pets: { type: Array, default: () => [] },
  petSelection: { type: Object, default: null },
  activePet: { type: Object, default: null },
  initialTab: { type: String, default: 'role' },
  focusEquipSlotId: { type: Number, default: null },
  focusEquipNonce: { type: Number, default: 0 },
});

const emit = defineEmits(['close', 'select-actor', 'update-baseline', 'load-catalog', 'update-pet']);
const firstPassiveAlwaysOn = computed(() => props.sourceSnapshotId === CN_LIVE_35102511_SOURCE_ID);

const heroFavorability = computed(() => resolveCnHeroFavorabilityBonus({
  characterId: props.hero?.characterId ?? props.support.characterId,
  level: props.baseline.heroFavorabilityLevel,
}));
const heroFavorabilitySummary = computed(() => heroFavorability.value.displayRows
  .map(row => `${row.name} +${formatStat(row.value)}`)
  .join(' · '));

const activeTab = ref(props.focusEquipSlotId != null ? 'equipment' : (props.initialTab || 'role'));

watch(
  () => props.initialTab,
  next => {
    if (next && tabs.some(t => t.id === next)) activeTab.value = next;
  }
);

watch(
  [() => props.focusEquipSlotId, () => props.focusEquipNonce],
  ([slotId]) => {
    if (slotId == null) return;
    activeTab.value = 'equipment';
    if (props.baseline.nativePanel && !props.loadoutCatalog) {
      emit('load-catalog');
    }
  },
  { immediate: true }
);

const skillSlots = computed(() => props.support.skillPlan?.slots ?? CN_PLANNING_SKILL_LEVEL_SLOTS);
const talentRanks = computed(() => props.support.talentRanks ?? CN_PLANNING_TALENT_RANKS);
const talentRank = computed(() => talentRanks.value.find(rank => rank.rank === props.baseline.talentRank));

const heroElementLabels = computed(() => {
  const heroId = Number(props.hero?.characterId);
  if (!Number.isFinite(heroId)) return [];
  const catalogHero = (props.loadoutCatalog?.tables?.hero ?? []).find(row => Number(row.id) === heroId);
  if (catalogHero) {
    const out = [];
    for (const rawId of [catalogHero.element, catalogHero.subElement]) {
      const sym = CN_MARK_ELEMENT_NAMES[Number(rawId)];
      const label = sym === 'none' ? '无' : CN_MARK_LABELS[sym];
      if (label && !out.includes(label)) out.push(label);
    }
    if (out.length) return out;
  }
  const genEl = heroElementMap.get(heroId);
  const abbr = String(genEl?.abbrName ?? genEl?.name ?? '').replace(/属性/g, '').trim();
  if (!abbr) return [];
  return abbr.split(/[、/|,\s]+/).map(s => s.trim()).filter(Boolean);
});

const petElementCategories = computed(() => {
  const present = new Set();
  for (const pet of props.pets ?? []) {
    const meta = getCnPetDisplayMeta(pet.id, props.sourceSnapshotId);
    const metaEls = Array.isArray(meta?.elementNames) ? meta.elementNames : [];
    if (metaEls.length) {
      for (const label of metaEls) {
        if (ELEMENT_COLOR_MAP[label]) present.add(label);
      }
      continue;
    }
    const raw = String(pet.element ?? kiboElementMap.get(Number(pet.id)) ?? '').trim();
    if (!raw) continue;
    for (const part of raw.split(/[、/|,\s]+/).map(s => s.trim()).filter(Boolean)) {
      const label = ELEMENT_COLOR_MAP[part] ? part : (CN_MARK_LABELS[CN_MARK_ELEMENT_NAMES[Number(part)]] ?? part);
      if (ELEMENT_COLOR_MAP[label]) present.add(label);
    }
  }
  const ordered = ELEMENT_ORDER.filter(el => present.has(el));
  return ordered.length ? ordered : ELEMENT_ORDER;
});

const petPickerOptions = computed(() => {
  const heroEls = new Set(heroElementLabels.value);
  const activePetId = props.petSelection?.petId;
  const petRecs = getHeroPetRecommendations(props.loadoutCatalog, props.hero?.characterId);
  const useOfficial = Boolean(props.loadoutCatalog) && !petRecs.fallbackToSameElement && petRecs.items.length > 0;
  return (props.pets ?? []).map(pet => {
    const meta = getCnPetDisplayMeta(pet.id, props.sourceSnapshotId);
    const raw = String(pet.element ?? kiboElementMap.get(Number(pet.id)) ?? '').trim();
    const els = Array.isArray(meta?.elementNames) && meta.elementNames.length
      ? meta.elementNames.filter(e => Boolean(ELEMENT_COLOR_MAP[e]))
      : raw
        ? raw.split(/[、/|,\s]+/).map(s => s.trim()).filter(Boolean).map(p => (ELEMENT_COLOR_MAP[p] ? p : (CN_MARK_LABELS[CN_MARK_ELEMENT_NAMES[Number(p)]] ?? p)))
        : [];
    const matched = els.some(e => heroEls.has(e));
    const isCurrent = Number(activePetId) === Number(pet.id);
    const official = useOfficial ? petRecs.byPetId[Number(pet.id)] ?? null : null;
    const recommended = useOfficial ? Boolean(official) : (matched || isCurrent);
    const recommendedTag = official
      ? (official.roleLabel || '国服推荐')
      : matched
        ? '同元素'
        : isCurrent
          ? '当前'
          : '';
    const recommendedTone = official
      ? (official.order === 0 ? 'mark' : 'focus')
      : matched
        ? 'focus'
        : 'ok';
    return {
      value: pet.id,
      label: pet.name,
      sublabel: `#${pet.id}${pet.maxLevel ? ` · Lv.${pet.maxLevel}` : ''}${pet.jointStrike ? ' · 含合击' : ''}`,
      badge: els.length ? els.join('/') : '',
      categories: els,
      elementTokens: els.filter(e => ELEMENT_COLOR_MAP[e]).map(e => ({ label: e, cssVar: ELEMENT_COLOR_MAP[e] })),
      recommended,
      recommendedTag,
      recommendedTone,
      matchQuickToggle: matched,
      sortRank: official ? official.order : (matched ? 100 : isCurrent ? 101 : 200),
      keywords: [String(pet.id), recommendedTag, ...els].filter(Boolean),
    };
  });
});

function quickPresetsForOptions(options) {
  const list = (options ?? []).map(Number).filter(Number.isFinite);
  if (!list.length) return [1, 7, 10];
  const first = list[0];
  const last = list[list.length - 1];
  const out = [first];
  if (list.includes(7) && 7 !== first && 7 !== last) out.push(7);
  if (last !== first) out.push(last);
  return out;
}

function stepUnifiedSkill(delta) {
  const list = (props.support.skillLevels ?? []).map(Number).filter(Number.isFinite);
  if (!list.length) return;
  const cur = Number(props.baseline.skillLevel);
  const idx = list.indexOf(cur);
  const next = idx >= 0 ? list[Math.max(0, Math.min(list.length - 1, idx + delta))] : list[0];
  update('skillLevel', next);
}

function stepSkill(skillId, delta) {
  const list = (props.support.skillPlan?.optionsBySkill?.[skillId] ?? []).map(Number).filter(Number.isFinite);
  if (!list.length) return;
  const cur = Number(props.baseline.skillBaseLevels?.[skillId] ?? props.baseline.skillLevel);
  const idx = list.indexOf(cur);
  const next = idx >= 0 ? list[Math.max(0, Math.min(list.length - 1, idx + delta))] : list[0];
  updateSkill(skillId, next);
}

const displayStats = computed(() => {
  const cult = props.support.cultivation;
  const attrs = cult?.panel?.attributes ?? [];
  const rawCr = attrs.find(a => a.id === 7)?.effectiveValue ?? 500;
  const rawCd = attrs.find(a => a.id === 8)?.effectiveValue ?? 15000;
  return {
    attack: cult?.attack ?? props.baseline.attack ?? 0,
    defense: cult?.defense ?? props.baseline.actorDefense ?? 0,
    mastery: cult?.mastery ?? 0,
    critRate: rawCr / 100,
    critDamage: rawCd / 100,
  };
});

function tabHasGap(tabId) {
  const issues = props.support.issues ?? [];
  if (!issues.length) return false;
  if (tabId === 'soulessence') return issues.some(i => i.includes('灵子'));
  if (tabId === 'equipment') return issues.some(i => i.includes('装备') || i.includes('套装') || i.includes('品阶') || i.includes('星级'));
  if (tabId === 'pet') return issues.some(i => i.includes('奇波'));
  return issues.some(i => !i.includes('奇波') && !i.includes('灵子') && !i.includes('装备'));
}

function normalizeNativeBaseSkillLevels() {
  if (Number(props.baseline.skillLevel) !== 1) {
    emit('update-baseline', { key: 'skillLevel', value: 1 });
  }
  if (props.baseline.skillBaseLevels && Object.keys(props.baseline.skillBaseLevels).length > 0) {
    emit('update-baseline', { key: 'skillBaseLevels', value: {} });
  }
}

function update(key, value) {
  const numVal = value === '' ? null : Number(value);
  emit('update-baseline', { key, value: numVal });
  if ((key === 'nativePanel' && Number(numVal) === 1) || (key === 'talentRank' && props.baseline.nativePanel)) {
    normalizeNativeBaseSkillLevels();
  }
}

function switchToNativePanelWithLoadout() {
  emit('update-baseline', { key: 'nativePanel', value: 1 });
  emit('update-baseline', { key: 'nativeLoadout', value: 1 });
  normalizeNativeBaseSkillLevels();
  emit('load-catalog');
}

function toggleIndependent(enabled) {
  emit('update-baseline', {
    key: 'skillBaseLevels',
    value: enabled
      ? Object.fromEntries(skillSlots.value.map(s => [s.skillId, props.baseline.skillBaseLevels?.[s.skillId] ?? props.baseline.skillLevel]))
      : {},
  });
}

function updateSkill(id, value) {
  emit('update-baseline', {
    key: 'skillBaseLevels',
    value: { ...(props.baseline.skillBaseLevels ?? {}), [id]: Number(value) },
  });
}

function toggleRune(id, enabled) {
  emit('update-baseline', {
    key: 'talentRunes',
    value: enabled
      ? [...(props.baseline.talentRunes ?? []), id]
      : (props.baseline.talentRunes ?? []).filter(n => n !== id),
  });
  if (props.baseline.nativePanel) normalizeNativeBaseSkillLevels();
}

function setRuneCount(id, raw, maximum) {
  const count = Number(raw);
  if (!Number.isSafeInteger(count) || count < 0 || count > maximum) return;
  emit('update-baseline', {
    key: 'talentRunes',
    value: [...(props.baseline.talentRunes ?? []).filter(value => value !== id), ...Array(count).fill(id)],
  });
  if (props.baseline.nativePanel) normalizeNativeBaseSkillLevels();
}
</script>

<style scoped>
.cn-char-drawer {
  display: flex;
  flex-direction: column;
  width: min(440px, 100vw);
  height: 100%;
  background: var(--surface);
  color: var(--ink);
  border-left: 1px solid var(--line-strong);
  font-family: var(--f-sans);
  overflow: hidden;
}

.cn-drawer-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
}

.cn-hero-switcher {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cn-hero-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 12px;
  cursor: pointer;
}

.cn-hero-pill.active {
  background: var(--sel);
  border-color: var(--sel);
  color: var(--on-sel);
  font-weight: 600;
}

.cn-hero-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 2px;
  background: var(--panel);
  color: var(--ink);
  font-size: 10px;
  font-weight: 700;
}

.cn-drawer-close {
  width: 28px;
  height: 28px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
}

.cn-identity-band {
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--bg);
  display: grid;
  gap: 10px;
}

.cn-identity-main {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cn-identity-avatar {
  width: 38px;
  height: 38px;
  border-radius: var(--r-card);
  background: var(--accent);
  color: var(--on-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--f-display);
  font-size: 18px;
  font-weight: 700;
}

.cn-identity-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.cn-identity-title strong {
  font-family: var(--f-display);
  font-size: 15px;
}

.cn-mono-id {
  font-family: var(--f-mono);
  font-size: 11px;
  color: var(--muted);
}

.cn-source-chip {
  padding: 1px 6px;
  border-radius: var(--r-btn);
  border: 1px solid var(--line-strong);
  background: var(--surface);
  font-size: 10px;
  color: var(--body);
}

.cn-identity-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 11px;
  color: var(--muted);
  margin-top: 2px;
}

.cn-stat-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.cn-stat-cell {
  padding: 5px 6px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  display: grid;
  gap: 2px;
}

.cn-stat-cell small {
  font-size: 10px;
  color: var(--muted);
}

.cn-stat-cell strong {
  font-family: var(--f-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}

.cn-drawer-tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}

.cn-drawer-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 9px 6px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--muted);
  font-family: var(--f-sans);
  font-size: 13px;
  cursor: pointer;
}

.cn-drawer-tab.active {
  color: var(--ink);
  font-weight: 700;
  border-bottom-color: var(--mark);
}

.cn-tab-gap-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--mark);
}

.cn-drawer-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 12px;
  display: grid;
  align-content: start;
  gap: 12px;
}

.cn-tab-panel {
  display: grid;
  gap: 10px;
}

.cn-panel-mode-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.cn-mode-pills {
  display: inline-flex;
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  gap: 2px;
}

.cn-mode-pills button {
  padding: 3px 8px;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.cn-mode-pills button.active {
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 600;
}

.cn-check-row {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--ink);
  cursor: pointer;
}

.cn-check-row input[type='checkbox'] {
  accent-color: var(--focus);
}

.cn-field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.cn-field-grid label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--body);
  min-width: 0;
}

.cn-field-grid .cn-span-full {
  grid-column: 1 / -1;
}

.cn-field-grid input,
.cn-field-grid select {
  width: 100%;
  min-height: 30px;
  padding: 4px 7px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.cn-field-grid input:disabled,
.cn-field-grid select:disabled {
  background: var(--panel);
  opacity: 0.65;
}

.cn-runes-box {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
  padding: 8px 10px;
  margin: 0;
  display: grid;
  gap: 6px;
}

.cn-runes-box legend {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  padding: 0 4px;
}

.cn-rune-num {
  width: 54px;
  padding: 2px 5px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
}

.cn-grade-block {
  display: grid;
  gap: 6px;
}

.cn-grade-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--body);
}

.cn-grade-select {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.cn-grade-segments {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 3px;
}

.cn-grade-segments button {
  padding: 4px 2px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.cn-grade-segments button.active {
  background: var(--sel);
  border-color: var(--sel);
  color: var(--on-sel);
  font-weight: 700;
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
}

.cn-segmented-block {
  display: grid;
  gap: 5px;
}

.cn-segmented-block .cn-grade-header small {
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.cn-segment-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.cn-seg-btn {
  flex: 1 1 0;
  min-width: 38px;
  padding: 4px 6px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.cn-seg-btn:hover {
  background: var(--wash);
  color: var(--ink);
}

.cn-seg-btn.active {
  background: var(--sel);
  border-color: var(--sel);
  color: var(--on-sel);
  font-weight: 700;
}

.cn-skill-stepper-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 6px;
}

.cn-skill-stepper-card {
  display: grid;
  gap: 5px;
  padding: 7px 9px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
}

.cn-skill-stepper-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  color: var(--ink);
}

.cn-skill-stepper-head small {
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.cn-stepper-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.cn-step-btn {
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}

.cn-step-btn:hover:not(:disabled) {
  background: var(--wash);
  border-color: var(--focus);
}

.cn-step-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.cn-step-val {
  min-width: 44px;
  text-align: center;
  font-family: var(--f-mono);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.cn-step-presets {
  display: inline-flex;
  gap: 3px;
  margin-left: auto;
}

.cn-preset-chip {
  padding: 2px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.cn-preset-chip.active {
  background: var(--sel);
  border-color: var(--sel);
  color: var(--on-sel);
  font-weight: 600;
}

.cn-auto-skills-box {
  display: grid;
  gap: 6px;
}

.cn-auto-skills-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.cn-auto-skill-card {
  display: grid;
  gap: 3px;
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
}

.cn-auto-skill-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  color: var(--ink);
}

.cn-auto-skill-lv {
  font-family: var(--f-mono);
  font-weight: 700;
  color: var(--focus);
  font-variant-numeric: tabular-nums;
}

.cn-auto-skill-card small {
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.cn-guided-empty {
  padding: 16px 14px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--r-card);
  background: var(--panel);
  display: grid;
  gap: 8px;
}

.cn-guided-empty strong {
  font-size: 13px;
  color: var(--ink);
}

.cn-guided-empty p {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}

.cn-primary-btn {
  justify-self: start;
  padding: 6px 12px;
  border: 1px solid var(--accent);
  border-radius: var(--r-btn);
  background: var(--accent);
  color: var(--on-accent);
  font-size: 12px;
  cursor: pointer;
}

.cn-pet-rdps-hint {
  margin: 0;
  padding: 6px 8px;
  border-left: 2px solid var(--focus);
  background: var(--focus-soft);
  color: var(--body);
  font-size: 12px;
}

.cn-drawer-footer {
  padding: 8px 12px;
  border-top: 1px solid var(--line);
  background: var(--panel);
}

.cn-gap-list {
  margin: 0;
  padding-left: 16px;
  font-size: 12px;
  color: var(--mark-deep);
  display: grid;
  gap: 3px;
}

.cn-gap-clean {
  margin: 0;
  font-size: 12px;
  color: var(--ok);
}

.cn-hero-favorability {
  display: grid;
  gap: 5px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  color: var(--ink);
}
.cn-hero-favorability small { color: var(--muted); }
</style>
