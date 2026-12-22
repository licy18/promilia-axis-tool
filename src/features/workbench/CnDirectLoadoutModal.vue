<template>
  <div v-if="embedded && activePet && petSelection" class="pet-cultivation-controls">
    <section class="cultivation-section" aria-label="奇波好感度">
      <strong>奇波好感度</strong>
      <CnLevelSliderInput
        :model-value="petFavorability.level" :min="1" :max="10" allow-empty
        placeholder="未设" unit="级" input-test-id="cn-pet-favorability-level"
        input-aria-label="奇波好感度" :disabled="cultivationLocked"
        :presets="[{ label: '满级 10', value: 10 }, { label: '清除', value: '' }]"
        @update:model-value="updateCultivation('petFavorabilityLevel', $event)"
      />
      <small data-testid="cn-pet-favorability-return">
        返还主人 · {{ formatAttributeVector(petFavorability.heroReturnAttributes) || '未设' }}
        <span class="cultivation-tag">{{ petReturnScope }}</span>
      </small>
      <small>继承主人 · {{ petFavorability.level === null ? '未设' : formatAttributeValue(petFavorability.petInheritRatioBps, true) }}
        <span class="cultivation-tag" :data-cn-tooltip="petFavorability.scopeNotice">客户端公式参考</span>
      </small>
    </section>

    <section class="cultivation-section" aria-label="奇波潜能">
      <header class="cultivation-heading">
        <strong>奇波潜能</strong>
        <button type="button" class="filter-chip" :disabled="cultivationLocked" @click="maxPotential">一键全满 9 档</button>
        <button type="button" class="filter-chip" :disabled="cultivationLocked" @click="updateCultivation('potentialLevelsByAttrId', {})">恢复默认模板</button>
      </header>
      <div v-for="dimension in petPotential.dimensions" :key="dimension.attrId" class="potential-row">
        <span>{{ dimension.name }}</span>
        <CnLevelSliderInput
          :model-value="dimension.level ?? ''" :min="1" :max="9" allow-empty
          placeholder="模板" unit="档"
          :input-test-id="`cn-pet-potential-attr-${dimension.attrId}`"
          :input-aria-label="`${dimension.name}潜能档位`"
          :disabled="cultivationLocked || dimension.baseValue === null"
          @update:model-value="setPotential(dimension.attrId, $event)"
        />
        <small class="potential-value">
          {{ formatAttributeValue(dimension.baseValue, dimension.isRatio) }}
          <span v-if="dimension.delta !== null">（{{ formatAttributeValue(dimension.delta, dimension.isRatio, true) }}）</span>
        </small>
      </div>
      <small>{{ petPotential.scopeNotice }}</small>
    </section>

    <section class="cultivation-section" aria-label="奇波因子">
      <strong>奇波因子</strong>
      <div class="gene-slot-grid">
        <button v-for="slot in geneCapacity" :key="slot" type="button" class="gene-slot"
          :class="{ 'is-equipped': genesBySlot[slot] }" :disabled="cultivationLocked"
          :data-testid="`cn-pet-gene-slot-${slot}`" :data-cn-tooltip="genesBySlot[slot]?.name || undefined"
          :aria-label="`因子槽 ${slot}，${genesBySlot[slot]?.name ?? '未装配'}`"
          @click="openGenePicker(slot, $event.currentTarget)"
        >
          <small>{{ slot }} 槽</small>
          <strong>{{ genesBySlot[slot]?.name ?? '＋' }}</strong>
        </button>
      </div>
    </section>
    <small v-if="cultivationLocked">沿用实录面板，不重复叠加</small>
  </div>
  <Teleport v-if="!embedded" to="body">
    <div
      v-if="visible"
      class="cn-direct-modal-backdrop"
      :data-theme="theme"
      data-testid="cn-direct-loadout-modal"
      @click.self="emit('close')"
    >
      <section
        ref="loadoutDialog"
        class="cn-direct-modal"
        :class="{
          'is-pet-cultivation': showPetCultivation,
          'is-role-mode': activeMode === 'role',
        }"
        role="dialog"
        tabindex="-1"
        aria-modal="true"
        :aria-label="`${heroDisplayName} 统一配装浮窗`"
      >
        <!-- Header -->
        <header class="modal-header">
          <div class="modal-title-group">
            <div v-if="teamActors.length" class="modal-actor-switcher" role="tablist" aria-label="切换队伍角色">
              <button
                v-for="actor in teamActors"
                :key="actor.characterId"
                type="button"
                role="tab"
                class="modal-actor-pill"
                :class="{ active: Number(actor.characterId) === Number(characterId) }"
                :aria-selected="Number(actor.characterId) === Number(characterId)"
                :data-testid="`cn-modal-actor-${actor.characterId}`"
                @click="selectActor(actor.characterId)"
              >
                <span class="modal-actor-avatar" aria-hidden="true">{{ String(actor.name ?? '角').slice(0, 1) }}</span>
                <span>{{ actor.name }}</span>
              </button>
            </div>
            <span v-else class="modal-eyebrow">{{ heroDisplayName }}</span>
            <h3>
              {{
                activeMode === 'role'
                  ? '角色养成与属性'
                  : activeMode === 'pet'
                    ? '选择出战奇波'
                    : activeMode === 'soulessence'
                      ? '选择装配灵子'
                      : '选择装配散件 / 套装'
              }}
            </h3>
          </div>

          <div class="modal-mode-switch" role="tablist" aria-label="切换装配模式">
            <button
              type="button"
              role="tab"
              class="modal-mode-btn"
              :class="{ active: activeMode === 'role' }"
              :aria-selected="activeMode === 'role'"
              data-testid="cn-modal-mode-role"
              @click="switchMode('role')"
            >
              角色
            </button>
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
            <button
              v-if="showPetTab"
              type="button"
              role="tab"
              class="modal-mode-btn"
              :class="{ active: activeMode === 'pet' }"
              :aria-selected="activeMode === 'pet'"
              data-testid="cn-modal-mode-pet"
              @click="switchMode('pet')"
            >
              奇波
            </button>
          </div>

          <button
            type="button"
            ref="loadoutCloseButton"
            class="modal-close-btn"
            aria-label="关闭选装浮窗"
            data-testid="cn-modal-close"
            @click="emit('close')"
          >
            ✕
          </button>
        </header>

        <!-- Persistent Live Stat Summary Strip -->
        <div class="modal-stat-strip" data-testid="cn-modal-stat-strip">
          <div class="stat-strip-identity">
            <span class="stat-strip-badge is-primary">
              Lv.{{ effectiveHeroLevel }} · {{ baseline.talentRank ?? 1 }}阶 · {{ baseline.grade ?? 0 }}弦
            </span>
            <span class="stat-strip-badge">
              {{ baseline.nativePanel ? '公测原表' : '自定义面板' }}
            </span>
            <span v-if="activePetInfo" class="stat-strip-badge is-pet">
              奇波 · {{ activePetInfo.name }}
            </span>
          </div>
          <div class="stat-strip-metrics">
            <div class="stat-strip-cell">
              <small>攻击</small>
              <strong class="mono">{{ formatStat(displayStats.attack, 1) }}</strong>
            </div>
            <div class="stat-strip-cell">
              <small>防御</small>
              <strong class="mono">{{ formatStat(displayStats.defense, 1) }}</strong>
            </div>
            <div class="stat-strip-cell">
              <small>超限强度</small>
              <strong class="mono">{{ formatStat(displayStats.mastery, 1) }}</strong>
            </div>
            <div class="stat-strip-cell">
              <small>暴击·暴伤</small>
              <strong class="mono">{{ formatPercent(displayStats.critRate, 1) }} / {{ formatPercent(displayStats.critDamage, 0) }}</strong>
            </div>
          </div>
        </div>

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

        <nav v-if="activeMode === 'pet' && panelCultivation && activePetInfo" class="modal-equip-tabs pet-modal-tabs"
          role="tablist" aria-label="奇波装配分类">
          <button v-for="tab in petTabs" :key="tab.id" type="button" role="tab" class="equip-slot-tab"
            :class="{ active: petTab === tab.id }" :aria-selected="petTab === tab.id"
            :data-testid="`cn-modal-pet-tab-${tab.id}`" @click="petTab = tab.id">
            {{ tab.label }}
          </button>
        </nav>

        <!-- Role Cultivation Tab -->
        <div v-if="activeMode === 'role'" class="role-modal-body" data-testid="cn-modal-panel-role">
          <div class="role-modal-col">
            <section class="role-card">
              <div class="role-mode-row">
                <label class="role-check-row">
                  <input
                    type="checkbox"
                    data-testid="cn-use-cultivation"
                    :checked="Boolean(baseline.nativePanel)"
                    @change="updateRoleField('nativePanel', $event.target.checked ? 1 : 0)"
                  />
                  <span>公测原表直选（等级与星赐面板）</span>
                </label>
                <div class="role-mode-pills" role="group" aria-label="面板来源模式">
                  <button
                    type="button"
                    :class="{ active: Boolean(baseline.nativePanel) }"
                    data-testid="cn-modal-panel-mode-native"
                    @click="updateRoleField('nativePanel', 1)"
                  >
                    公测原表
                  </button>
                  <button
                    type="button"
                    :class="{ active: !baseline.nativePanel }"
                    data-testid="cn-modal-panel-mode-custom"
                    @click="updateRoleField('nativePanel', 0)"
                  >
                    自定义面板
                  </button>
                </div>
              </div>

              <div
                v-if="firstPassiveAlwaysOn"
                class="role-passive-notice"
                data-testid="cn-first-passive-always-on"
              >
                第一被动常驻生效（第二被动统一未接）
              </div>
              <label v-else class="role-check-row">
                <input
                  type="checkbox"
                  data-testid="cn-first-passive-startup"
                  :checked="baseline.firstPassiveStartup === 1"
                  @change="updateRoleField('firstPassiveStartup', $event.target.checked ? 1 : 0)"
                />
                <span>开场第一被动（第二被动统一未接）</span>
              </label>
            </section>

            <section v-if="baseline.nativePanel" class="role-card">
              <div class="role-block-head">
                <strong>角色等级</strong>
                <small>上限 Lv.{{ roleLevelLimit }}</small>
              </div>
              <CnLevelSliderInput
                :model-value="baseline.characterLevel ?? roleLevelLimit"
                :min="1"
                :max="roleLevelLimit"
                unit="级"
                input-test-id="cn-character-level"
                slider-test-id="cn-character-level-slider"
                input-aria-label="角色等级"
                slider-aria-label="角色等级滑条"
                :presets="[{ label: `上限 Lv.${roleLevelLimit}`, value: roleLevelLimit }]"
                @update:model-value="updateRoleField('characterLevel', $event)"
              />

              <div class="role-block-head is-spaced">
                <strong>星赐阶段（临阶）</strong>
                <div class="role-head-actions">
                  <label class="role-inline-toggle">
                    <input
                      v-model="autoFillRankRunes"
                      type="checkbox"
                      data-testid="cn-talent-rank-autofill"
                    />
                    <span>切阶全满星赐</span>
                  </label>
                  <small v-if="currentTalentRank?.levelLimit != null">上限 Lv.{{ currentTalentRank.levelLimit }}</small>
                </div>
                <select
                  class="cn-sr-only"
                  data-testid="cn-talent-rank"
                  :value="baseline.talentRank"
                  @change="selectTalentRank($event.target.value, false)"
                >
                  <option v-for="rank in roleTalentRanks" :key="rank.rank" :value="rank.rank">
                    阶段{{ rank.rank }}{{ rank.levelLimit == null ? '' : ` · 上限${rank.levelLimit}` }}
                  </option>
                </select>
              </div>
              <div class="role-rank-grid" role="group" aria-label="星赐阶段分段选择">
                <button
                  v-for="rank in roleTalentRanks"
                  :key="`rank-${rank.rank}`"
                  type="button"
                  class="role-seg-btn"
                  :class="{ active: Number(baseline.talentRank) === Number(rank.rank) }"
                  :data-testid="`cn-modal-talent-rank-${rank.rank}`"
                  :data-cn-tooltip="rank.levelLimit == null ? `阶段${rank.rank}` : `阶段${rank.rank} · 上限 Lv.${rank.levelLimit}`"
                  @click="selectTalentRank(rank.rank, autoFillRankRunes)"
                >
                  {{ rank.rank }}阶
                </button>
              </div>
            </section>

            <section v-if="baseline.nativePanel && support?.cultivation" class="role-card" data-testid="cn-talent-runes-box">
              <div class="role-block-head">
                <strong>当前阶段星赐节点</strong>
                <div class="role-head-actions">
                  <button
                    type="button"
                    class="filter-chip"
                    data-testid="cn-talent-runes-fill-all"
                    :disabled="!currentRankRuneOptions.length"
                    @click="fillAllCurrentRankRunes"
                  >
                    全满本阶
                  </button>
                  <button
                    type="button"
                    class="filter-chip"
                    data-testid="cn-talent-runes-clear"
                    :disabled="!(baseline.talentRunes?.length)"
                    @click="clearCurrentRankRunes"
                  >
                    清空
                  </button>
                </div>
              </div>
              <div v-if="currentRankRuneOptions.length" class="role-runes-list">
                <label v-for="rune in currentRankRuneOptions" :key="rune.id" class="role-check-row">
                  <template v-if="rune.count > 1">
                    <span>{{ rune.label }}</span>
                    <input
                      type="number"
                      class="role-rune-num"
                      min="0"
                      :max="rune.count"
                      :data-testid="`cn-talent-rune-count-${rune.id}`"
                      :value="baseline.talentRunes?.filter(id => id === rune.id).length ?? 0"
                      @change="setRoleRuneCount(rune.id, $event.target.value, rune.count)"
                    />
                    <small>/ {{ rune.count }}</small>
                  </template>
                  <template v-else>
                    <input
                      type="checkbox"
                      :data-testid="`cn-talent-rune-${rune.id}`"
                      :checked="baseline.talentRunes?.includes(rune.id)"
                      @change="toggleRoleRune(rune.id, $event.target.checked)"
                    />
                    <span>{{ rune.label }}</span>
                  </template>
                </label>
              </div>
              <p v-else class="detail-empty">当前阶段无可选星赐节点。</p>
            </section>

            <section class="role-card">
              <div class="role-block-head">
                <strong>定弦</strong>
                <small>{{ roleGradeLabels[baseline.grade ?? 0] ?? `${baseline.grade ?? 0}弦` }}</small>
                <select
                  class="cn-sr-only"
                  data-testid="cn-grade"
                  :value="baseline.grade ?? 0"
                  @change="updateRoleField('grade', $event.target.value)"
                >
                  <option v-for="g in 7" :key="g - 1" :value="g - 1">{{ roleGradeLabels[g - 1] }}</option>
                </select>
              </div>
              <div class="role-grade-grid" role="group" aria-label="定弦分段选择">
                <button
                  v-for="g in 7"
                  :key="`seg-${g - 1}`"
                  type="button"
                  class="role-seg-btn"
                  :class="{ active: Number(baseline.grade ?? 0) === g - 1 }"
                  :data-testid="`cn-modal-grade-${g - 1}`"
                  @click="updateRoleField('grade', g - 1)"
                >
                  {{ g - 1 }}弦
                </button>
              </div>
            </section>
          </div>

          <div class="role-modal-col">
            <section v-if="publicSource" class="role-card" aria-label="角色好感度">
              <div class="role-block-head">
                <strong>角色好感度</strong>
                <small v-if="cultivationLocked">沿用实录面板，不重复叠加</small>
                <small v-else-if="!heroFavorability.supported">该角色无原表好感加成</small>
                <small v-else data-testid="cn-hero-favorability-bonus">{{ heroFavorabilitySummary || '当前无加成' }}</small>
              </div>
              <CnLevelSliderInput
                :model-value="heroFavorability.level"
                :min="0"
                :max="10"
                unit="级"
                input-test-id="cn-hero-favorability-level"
                input-aria-label="角色好感度"
                slider-aria-label="角色好感度滑条"
                :presets="[{ label: '满级 10', value: 10 }, { label: '归零 0', value: 0 }]"
                :disabled="cultivationLocked || !heroFavorability.supported"
                @update:model-value="updateRoleField('heroFavorabilityLevel', $event)"
              />
              <small v-if="!cultivationLocked && heroFavorability.supported && !baseline.nativePanel" class="role-hint">
                好感加成在公测原表面板中生效
              </small>
            </section>

            <section v-if="baseline.nativePanel" class="role-card" data-testid="cn-auto-skill-levels">
              <div class="role-block-head">
                <strong>当前技能等级</strong>
                <small>由临阶与星赐自动计算</small>
              </div>
              <div class="role-auto-skills-grid">
                <div v-for="slot in roleSkillSlots" :key="slot.skillId" class="role-auto-skill-card">
                  <div class="role-auto-skill-top">
                    <strong>{{ slot.label }}</strong>
                    <span class="role-auto-skill-lv mono">Lv.{{ support?.skillPlan?.levels?.[slot.skillId] ?? 1 }}</span>
                  </div>
                  <small>
                    基础 {{ support?.skillPlan?.baseLevels?.[slot.skillId] ?? 1 }} + 星赐 +{{ support?.skillPlan?.bonusesBySkill?.[slot.skillId] ?? 0 }}
                  </small>
                </div>
              </div>
            </section>

            <section v-else class="role-card">
              <label class="role-check-row">
                <input
                  type="checkbox"
                  data-testid="cn-use-individual-skill-levels"
                  :checked="Boolean(support?.skillPlan?.independent)"
                  @change="toggleRoleIndependentSkills($event.target.checked)"
                />
                <span>分别设置各技能基础等级</span>
              </label>

              <div v-if="support?.skillPlan?.independent" class="role-auto-skills-grid" data-testid="cn-individual-skill-levels">
                <div v-for="slot in roleSkillSlots" :key="slot.skillId" class="role-auto-skill-card">
                  <div class="role-auto-skill-top">
                    <strong>{{ slot.label }}</strong>
                    <small>实际 {{ support.skillPlan.levels[slot.skillId] }}级</small>
                    <select
                      class="cn-sr-only"
                      :data-testid="`cn-skill-base-level-${slot.skillId}`"
                      :value="baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel"
                      @change="updateRoleSkillLevel(slot.skillId, $event.target.value)"
                    >
                      <option v-for="level in support.skillPlan.optionsBySkill[slot.skillId]" :key="level" :value="level">{{ level }}级</option>
                    </select>
                  </div>
                  <div class="role-stepper-bar">
                    <button
                      type="button"
                      class="role-step-btn"
                      aria-label="降低技能基础等级"
                      :disabled="(baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel) <= (support.skillPlan.optionsBySkill[slot.skillId]?.[0] ?? 1)"
                      @click="stepRoleSkill(slot.skillId, -1)"
                    >−</button>
                    <span class="mono">Lv.{{ baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel }}</span>
                    <button
                      type="button"
                      class="role-step-btn"
                      aria-label="提高技能基础等级"
                      :disabled="(baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel) >= (support.skillPlan.optionsBySkill[slot.skillId]?.at(-1) ?? 10)"
                      @click="stepRoleSkill(slot.skillId, 1)"
                    >+</button>
                  </div>
                </div>
              </div>

              <div v-else class="role-unified-skill">
                <div class="role-block-head">
                  <strong>统一技能等级</strong>
                  <select
                    class="cn-sr-only"
                    data-testid="cn-reference-skill-level"
                    :value="baseline.skillLevel"
                    @change="updateRoleField('skillLevel', $event.target.value)"
                  >
                    <option v-for="level in roleSkillLevels" :key="level" :value="level">{{ level }}级</option>
                  </select>
                </div>
                <div class="role-stepper-bar">
                  <button
                    type="button"
                    class="role-step-btn"
                    aria-label="降低统一技能等级"
                    :disabled="Number(baseline.skillLevel) <= (roleSkillLevels[0] ?? 1)"
                    @click="stepRoleUnifiedSkill(-1)"
                  >−</button>
                  <span class="mono">Lv.{{ baseline.skillLevel }}</span>
                  <button
                    type="button"
                    class="role-step-btn"
                    aria-label="提高统一技能等级"
                    :disabled="Number(baseline.skillLevel) >= (roleSkillLevels.at(-1) ?? 10)"
                    @click="stepRoleUnifiedSkill(1)"
                  >+</button>
                  <div class="role-step-presets">
                    <button
                      v-for="preset in quickPresetsForRoleOptions(roleSkillLevels)"
                      :key="preset"
                      type="button"
                      class="filter-chip"
                      :class="{ active: Number(baseline.skillLevel) === preset }"
                      @click="updateRoleField('skillLevel', preset)"
                    >
                      {{ preset }}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <section class="role-card">
              <div class="role-block-head">
                <strong>战斗初态与参考面板</strong>
                <small v-if="baseline.nativePanel">原表自动计算基础属性</small>
              </div>
              <div class="role-field-grid">
                <label class="role-input-field">
                  <span>初始能量 (SP)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    data-testid="cn-reference-energy"
                    :value="baseline.initialEnergy ?? 0"
                    @input="updateRoleField('initialEnergy', $event.target.value)"
                  />
                </label>
                <label class="role-input-field">
                  <span>初始自身生命 (%)</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    data-testid="cn-initial-hp-percent"
                    :value="baseline.actorInitialHpPercent ?? 100"
                    @input="updateRoleField('actorInitialHpPercent', $event.target.value)"
                  />
                </label>
                <label class="role-input-field">
                  <span>参考攻击力</span>
                  <input
                    type="number"
                    min="1"
                    data-testid="cn-reference-attack"
                    :disabled="Boolean(baseline.nativePanel)"
                    :value="baseline.attack"
                    @input="updateRoleField('attack', $event.target.value)"
                  />
                </label>
                <label class="role-input-field">
                  <span>参考防御力</span>
                  <input
                    type="number"
                    min="0"
                    data-testid="cn-reference-actor-defense"
                    :disabled="Boolean(baseline.nativePanel)"
                    :value="baseline.actorDefense"
                    @input="updateRoleField('actorDefense', $event.target.value)"
                  />
                </label>
                <label class="role-input-field">
                  <span>参考自身生命上限</span>
                  <input
                    type="number"
                    min="1"
                    data-testid="cn-reference-actor-hp"
                    :disabled="Boolean(baseline.nativePanel)"
                    :value="baseline.actorMaxHp ?? 10000"
                    @input="updateRoleField('actorMaxHp', $event.target.value)"
                  />
                </label>
              </div>
            </section>

            <section v-if="support?.issues?.length" class="role-card is-warning" data-testid="cn-planning-calculation-gaps">
              <strong>当前配置提示</strong>
              <ul class="role-issue-list">
                <li v-for="issue in support.issues" :key="issue">{{ issue }}</li>
              </ul>
            </section>
          </div>
        </div>

        <div v-else-if="showPetCultivation" class="pet-modal-cultivation">
          <CnDirectLoadoutModal
            embedded :theme="theme" :baseline="baseline" :active-pet="activePetInfo"
            :pet-selection="petSelection" :cultivation-locked="cultivationLocked"
            @update-pet="emit('update-pet', $event)"
          />
        </div>

        <!-- Error / Loading States -->
        <p v-else-if="activeMode !== 'pet' && loadError" class="modal-error" role="alert">{{ loadError }}</p>
        <div v-else-if="activeMode !== 'pet' && !catalog" class="modal-loading">正在加载公测装配目录…</div>

        <template v-else>
          <!-- Filter & Search Bar -->
          <div class="modal-filter-bar">
            <div class="filter-top-row">
              <input
                v-model="searchQuery"
                type="search"
                class="modal-search-input"
                :placeholder="
                  activeMode === 'pet'
                    ? '搜索奇波名称、属性、技能或 ID…'
                    : activeMode === 'soulessence'
                      ? '搜索灵子名称、效果或 ID…'
                      : '搜索装备名称、套装或 ID…'
                "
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
                {{
                  activeMode === 'pet'
                    ? '卸下奇波'
                    : activeMode === 'soulessence'
                      ? '卸下灵子'
                      : '卸下当前槽'
                }}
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
              <div v-if="activeMode === 'pet' && petElementChips.length" class="chip-cluster is-right" role="group" aria-label="奇波属性筛选">
                <button
                  v-for="elChip in petElementChips"
                  :key="elChip.label"
                  type="button"
                  class="filter-chip is-sm is-el"
                  :class="{ active: activePetElement === elChip.label }"
                  :data-testid="`cn-modal-pet-el-${elChip.label}`"
                  @click="activePetElement = activePetElement === elChip.label ? null : elChip.label"
                >
                  <span class="el-dot" :style="{ background: `var(${elChip.cssVar})` }" aria-hidden="true" />
                  {{ elChip.label }}
                </button>
              </div>
              <div v-else-if="rarityChips.length" class="chip-cluster is-right" role="group" aria-label="稀有度筛选">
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
                <div v-if="pinnedCards.length" class="grid-section" data-testid="cn-modal-pinned-section">
                  <div class="grid-section-title">{{ pinnedSectionTitle }}</div>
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
                      <span class="card-rarity-strip" :style="card.accentCssVar ? { background: `var(${card.accentCssVar})` } : undefined" aria-hidden="true" />
                      <span class="card-top">
                        <span class="card-title-row">
                          <img v-if="getNewIcon(card)" :src="getNewIcon(card)" width="28" height="28" alt="" loading="lazy" />
                          <span
                            v-else-if="card.avatarInitial"
                            class="card-pet-avatar"
                            :style="card.accentCssVar ? { borderColor: `var(${card.accentCssVar})`, color: `var(${card.accentCssVar})` } : undefined"
                            aria-hidden="true"
                          >{{ card.avatarInitial }}</span>
                          <strong class="card-title">{{ card.name }}</strong>
                        </span>
                        <span v-if="card.rarityLabel" class="card-rarity-tag">{{ card.rarityLabel }}</span>
                      </span>
                      <span v-if="card.badgeText || card.secondaryBadgeText || card.elementToken || (card.elementTokens && card.elementTokens.length)" class="card-tags">
                        <span
                          v-if="card.badgeText"
                          class="card-badge"
                          :class="`is-${card.badgeTone}`"
                        >
                          {{ card.badgeText }}
                        </span>
                        <span
                          v-if="card.secondaryBadgeText"
                          class="card-badge"
                          :class="`is-${card.secondaryBadgeTone || 'mark'}`"
                        >
                          {{ card.secondaryBadgeText }}
                        </span>
                        <span
                          v-for="elTok in (card.elementTokens && card.elementTokens.length ? card.elementTokens : (card.elementToken ? [card.elementToken] : []))"
                          :key="elTok.label"
                          class="card-el-tag"
                          :style="{ color: `var(${elTok.cssVar})`, borderColor: `var(${elTok.cssVar})` }"
                        >
                          {{ elTok.label }}
                        </span>
                      </span>
                      <span class="card-sub">{{ card.sublabel }}</span>
                    </button>
                  </div>
                </div>

                <div v-if="regularCards.length" class="grid-section" data-testid="cn-modal-regular-section">
                  <div v-if="pinnedCards.length" class="grid-section-title">{{ regularSectionTitle }}</div>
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
                      <span class="card-rarity-strip" :style="card.accentCssVar ? { background: `var(${card.accentCssVar})` } : undefined" aria-hidden="true" />
                      <span class="card-top">
                        <span class="card-title-row">
                          <img v-if="getNewIcon(card)" :src="getNewIcon(card)" width="28" height="28" alt="" loading="lazy" />
                          <span
                            v-else-if="card.avatarInitial"
                            class="card-pet-avatar"
                            :style="card.accentCssVar ? { borderColor: `var(${card.accentCssVar})`, color: `var(${card.accentCssVar})` } : undefined"
                            aria-hidden="true"
                          >{{ card.avatarInitial }}</span>
                          <strong class="card-title">{{ card.name }}</strong>
                        </span>
                        <span v-if="card.rarityLabel" class="card-rarity-tag">{{ card.rarityLabel }}</span>
                      </span>
                      <span v-if="card.badgeText || card.elementToken || (card.elementTokens && card.elementTokens.length)" class="card-tags">
                        <span
                          v-if="card.badgeText"
                          class="card-badge"
                          :class="`is-${card.badgeTone}`"
                        >
                          {{ card.badgeText }}
                        </span>
                        <span
                          v-for="elTok in (card.elementTokens && card.elementTokens.length ? card.elementTokens : (card.elementToken ? [card.elementToken] : []))"
                          :key="elTok.label"
                          class="card-el-tag"
                          :style="{ color: `var(${elTok.cssVar})`, borderColor: `var(${elTok.cssVar})` }"
                        >
                          {{ elTok.label }}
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
                    {{ hoveredId ? '悬停预览' : (activeMode === 'pet' ? '当前出战' : '当前已装') }}
                  </span>
                  <span v-if="previewCard.rarityLabel" class="detail-rarity-pill">{{ previewCard.rarityLabel }}</span>
                </div>
                <h4 class="detail-name">{{ previewCard.name }}</h4>
                <div class="detail-meta-chips">
                  <span class="meta-chip">#{{ previewCard.id }}</span>
                  <span v-if="previewCard.setName" class="meta-chip is-set">{{ previewCard.setName }}</span>
                  <span
                    v-for="elTok in (previewCard.elementTokens && previewCard.elementTokens.length ? previewCard.elementTokens : (previewCard.elementToken ? [previewCard.elementToken] : []))"
                    :key="`det-el-${elTok.label}`"
                    class="meta-chip"
                  >
                    {{ elTok.label }}属性
                  </span>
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
          <footer v-if="equippedRecord" class="modal-tuning-bar" :class="{ 'is-pet': activeMode === 'pet' }" data-testid="cn-modal-tuning-bar">
            <template v-if="activeMode === 'pet'">
              <div class="tuning-group is-slider">
                <span class="tuning-label">奇波等级（上限 Lv.{{ activePetMaxLevel }}）</span>
                <CnLevelSliderInput
                  :model-value="currentPetLevel"
                  :min="1"
                  :max="activePetMaxLevel"
                  unit="级"
                  input-test-id="cn-modal-pet-level"
                  slider-test-id="cn-modal-pet-level-slider"
                  input-aria-label="浮窗奇波等级"
                  slider-aria-label="浮窗奇波等级滑条"
                  :presets="[{ label: `满级 ${activePetMaxLevel}`, value: activePetMaxLevel }]"
                  @update:model-value="emit('update-pet', { key: 'petLevel', value: $event })"
                />
              </div>
              <div class="tuning-group is-slider">
                <span class="tuning-label">特技等级（1–5 · 留空按奇波等级）</span>
                <CnLevelSliderInput
                  :model-value="petSelection?.signatureLevel ?? ''"
                  :min="1"
                  :max="5"
                  allow-empty
                  placeholder="随等级"
                  unit="级"
                  input-test-id="cn-modal-pet-signature"
                  slider-test-id="cn-modal-pet-signature-slider"
                  input-aria-label="浮窗奇波特技等级"
                  slider-aria-label="浮窗奇波特技等级滑条"
                  :presets="[{ label: '满 5 级', value: 5 }]"
                  @update:model-value="emit('update-pet', { key: 'signatureLevel', value: $event })"
                />
              </div>
            </template>

            <template v-else-if="activeMode === 'soulessence'">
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
  <Teleport to="body">
    <div v-if="embedded && geneSlot && !cultivationLocked"
      class="cn-direct-modal-backdrop gene-backdrop" :data-theme="theme"
      @click.self="closeGenePicker">
      <section ref="geneDialog" class="cn-direct-modal gene-dialog" role="dialog" aria-modal="true" tabindex="-1"
        aria-label="奇波因子选择" data-testid="cn-pet-gene-picker">
        <header class="modal-header">
          <div class="modal-title-group">
            <span class="modal-eyebrow">{{ activePet?.name }}</span>
            <h3>选择奇波因子</h3>
          </div>
          <button type="button" class="modal-close-btn" aria-label="关闭因子选择" @click="closeGenePicker">✕</button>
        </header>
        <div class="modal-filter-bar gene-filters">
          <div class="gene-slot-grid" role="group" aria-label="切换因子槽">
            <button v-for="slot in geneCapacity" :key="slot" type="button" class="gene-slot"
              :class="{ 'is-equipped': genesBySlot[slot], active: slot === geneSlot }"
              :aria-pressed="slot === geneSlot" :data-testid="`cn-gene-picker-slot-${slot}`"
              @click="switchGeneSlot(slot)">
              <small>{{ slot }} 槽</small>
              <strong>{{ genesBySlot[slot]?.name ?? '＋' }}</strong>
            </button>
          </div>
          <div class="filter-top-row">
            <input ref="geneSearchInput" v-model="geneSearch" type="search" class="modal-search-input"
              aria-label="搜索因子" placeholder="搜索因子名称、效果或 ID" data-testid="cn-gene-search" />
            <button type="button" class="modal-unequip-btn" data-testid="cn-gene-clear"
              :disabled="!genesBySlot[geneSlot]" @click="equipGene(null)">清空此槽</button>
          </div>
          <div class="filter-chips-row">
            <div class="chip-cluster" role="group" aria-label="因子类别">
              <button v-for="type in geneTypes" :key="type.id" type="button" class="filter-chip"
                :class="{ active: geneType === type.id }" :aria-pressed="geneType === type.id"
                @click="geneType = geneType === type.id ? null : type.id">{{ type.name }}</button>
            </div>
            <div class="chip-cluster" role="group" aria-label="因子稀有度">
              <button v-for="rarity in geneRarities" :key="rarity" type="button" class="filter-chip"
                :class="{ active: geneRarity === rarity }" :aria-pressed="geneRarity === rarity"
                @click="geneRarity = geneRarity === rarity ? null : rarity">R{{ rarity }}</button>
            </div>
            <div class="chip-cluster" role="group" aria-label="因子效果类别">
              <button v-for="filter in geneEffectFilters" :key="filter.id" type="button" class="filter-chip"
                :class="{ active: geneEffect === filter.id }" :aria-pressed="geneEffect === filter.id"
                @click="geneEffect = geneEffect === filter.id ? null : filter.id">{{ filter.label }}</button>
            </div>
          </div>
        </div>
        <div class="modal-body-split gene-body">
          <div class="modal-grid-scroll">
            <p v-if="!filteredGenes.length" class="grid-empty">没有符合当前搜索或筛选条件的因子。</p>
            <div v-else class="cards-grid">
              <button v-for="card in filteredGenes" :key="card.id" type="button" class="item-card gene-card"
                :class="{ 'is-selected': genesBySlot[geneSlot]?.id === card.id }"
                :aria-disabled="geneUsedElsewhere(card.id)"
                :data-testid="`cn-gene-card-${card.id}`"
                @pointerenter="previewGeneId = card.id" @focus="previewGeneId = card.id" @click="equipGene(card.id)">
                <strong>{{ card.name }}</strong>
                <small>{{ card.typeName }} · R{{ card.rarity }}</small>
                <small v-if="card.attributeText">{{ card.attributeText }}</small>
                <small v-if="geneUsedElsewhere(card.id)">已装在其他槽</small>
                <small v-if="card.effectStatus" class="cultivation-tag" :data-cn-tooltip="card.effectStatus.reason || undefined">{{ card.effectStatus.label }}</small>
              </button>
            </div>
          </div>
          <aside class="modal-detail-pane gene-detail-pane" data-testid="cn-gene-detail" aria-label="因子详情">
            <template v-if="previewGene">
              <h4>{{ previewGene.name }}</h4>
              <p>{{ previewGene.typeName }} · R{{ previewGene.rarity }} · #{{ previewGene.id }}</p>
              <p>{{ previewGene.description || '当前目录缺少原表效果描述' }}</p>
              <p v-if="previewGene.attributeText">静态属性 · {{ previewGene.attributeText }}</p>
              <p v-if="previewGene.hasSkillEffect">技能 #{{ previewGene.skillId }} Lv.{{ previewGene.skillLevel }} · {{ previewGene.effectStatus?.label }}</p>
              <p v-if="previewGene.effectStatus?.reason">{{ previewGene.effectStatus.reason }}</p>
            </template>
            <p v-else>悬停或聚焦因子卡片查看详情</p>
          </aside>
        </div>
      </section>
    </div>
  </Teleport>
</template>


<script>
import { nextTick, watch } from 'vue';

const modalStack = [];
const tabStopSelector = 'button, input, select, textarea, a[href], [tabindex]';

export function useCnLoadoutModalFocus(dialogRef, { initialFocus, opener, close }) {
  watch(dialogRef, (dialog, _, onCleanup) => {
    if (!dialog) return;

    const doc = dialog.ownerDocument;
    const win = doc.defaultView;
    const previousFocus = opener?.() ?? doc.activeElement;
    const isTop = () => modalStack.at(-1) === dialog;
    const tabStops = () => [...dialog.querySelectorAll(tabStopSelector)].filter(node =>
      node.tabIndex >= 0 && !node.matches(':disabled') && node.getClientRects().length > 0 &&
      win.getComputedStyle(node).visibility === 'visible',
    );
    const focusInside = () => (initialFocus.value ?? tabStops()[0] ?? dialog).focus({ preventScroll: true });

    function keepFocus(event) {
      if (isTop() && !dialog.contains(event.target)) focusInside();
    }

    function handleKeydown(event) {
      if (!isTop() || event.defaultPrevented || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
        return;
      }
      if (event.key !== 'Tab') return;

      const stops = tabStops();
      const boundary = event.shiftKey ? stops[0] : stops.at(-1);
      if (stops.includes(doc.activeElement) && doc.activeElement !== boundary) return;
      event.preventDefault();
      (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
    }

    modalStack.push(dialog);
    doc.addEventListener('focusin', keepFocus, true);
    win.addEventListener('keydown', handleKeydown, true);
    focusInside();

    onCleanup(() => {
      const wasTop = isTop();
      modalStack.splice(modalStack.indexOf(dialog), 1);
      doc.removeEventListener('focusin', keepFocus, true);
      win.removeEventListener('keydown', handleKeydown, true);
      if (wasTop && previousFocus?.isConnected) {
        nextTick(() => {
          const top = modalStack.at(-1);
          if (!top || top.contains(previousFocus)) previousFocus.focus({ preventScroll: true });
        });
      }
    });
  }, { flush: 'post' });
}
</script>

<script setup>
import { computed, ref } from 'vue';
import { getWorkbenchLiveSoulessenceIconUrl } from '../../data/cnCharacterPortraits';
import { azprGeneratedData } from '../../data/azprGenerated';
import { CN_MARK_ELEMENT_NAMES, CN_MARK_LABELS } from '../../domain/cnCommonMarks';
import {
  buildCnDefaultEquipmentSelection,
  buildCnDefaultSoulessenceSelection,
} from '../../domain/cnLoadoutDefaults';
import {
  getCnPetDisplayMeta,
  getHeroEquipmentRecommendations,
  getHeroPetRecommendations,
  getHeroSoulessenceRecommendations,
} from '../../domain/cnLoadoutRecommendations';
import {
  getCnPanelCultivationCatalog,
  normalizeCnPetGeneSlots,
  resolveCnHeroFavorabilityBonus,
  resolveCnPetFavorabilityEffects,
  resolveCnPetGeneEffects,
  resolveCnPetPotentialAttributes,
} from '../../domain/cnPanelCultivation';
import { CN_PLANNING_TALENT_RANKS } from '../../domain/cnPlanningCultivation';
import { CN_PLANNING_SKILL_LEVEL_SLOTS } from '../../domain/cnPlanningSkillLevels';
import { CN_LIVE_35102511_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import { formatPercent, formatStat } from './cnDisplayFormat';
import CnLevelSliderInput from './CnLevelSliderInput.vue';
import { resolveCnKiboPortraitUrl } from './CnEntityPickerPopover.vue';

function getNewIcon(card) {
  if (activeMode.value === 'pet') {
    return resolveCnKiboPortraitUrl(card.id, props.sourceSnapshotId);
  }
  if (activeMode.value === 'soulessence' && props.catalog?.sourceSnapshotId === CN_LIVE_35102511_SOURCE_ID) {
    return getWorkbenchLiveSoulessenceIconUrl(card.id);
  }
  return '';
}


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
const SKILL_KIND_LABELS = {
  signature: '特技',
  active: '主动技',
  'normal-attack': '普攻',
  break: '合击技',
  blink: '闪现技',
};
const roleGradeLabels = ['零弦', '一弦', '二弦', '三弦', '四弦', '五弦', '六弦'];
const kiboGeneratedById = new Map(
  (azprGeneratedData?.tables?.kibos?.items ?? []).map(item => [Number(item.id), item]),
);

function parseElementLabels(raw) {
  if (raw == null) return [];
  const text = String(raw).trim();
  if (!text) return [];
  const out = [];
  for (const part of text.split(/[、/|,\s]+/).map(s => s.trim()).filter(Boolean)) {
    const clean = part.replace(/属性$/u, '');
    const label = ELEMENT_COLOR_MAP[clean]
      ? clean
      : (CN_MARK_LABELS[CN_MARK_ELEMENT_NAMES[Number(clean)]] ?? (Number(clean) === 0 ? '无' : ''));
    if (label && ELEMENT_COLOR_MAP[label] && !out.includes(label)) out.push(label);
  }
  return out;
}

const EQUIP_SLOTS = [
  { slotId: 1, slotName: '武器', shortLabel: '武' },
  { slotId: 2, slotName: '上装', shortLabel: '上' },
  { slotId: 3, slotName: '下装', shortLabel: '下' },
  { slotId: 4, slotName: '耳饰', shortLabel: '耳' },
  { slotId: 5, slotName: '戒指', shortLabel: '戒' },
];

const props = defineProps({
  visible: { type: Boolean, default: false },
  embedded: Boolean,
  cultivationLocked: Boolean,
  panelCultivation: { type: Boolean, default: true },
  theme: { type: String, default: 'light' },
  mode: { type: String, default: 'equipment' },
  initialEquipSlotId: { type: Number, default: 1 },
  characterId: { type: Number, default: 101010 },
  characterName: { type: String, default: '' },
  teamActors: { type: Array, default: () => [] },
  baseline: { type: Object, required: true },
  support: { type: Object, default: () => ({}) },
  sourceSnapshotId: { type: String, default: '' },
  publicSource: { type: Boolean, default: true },
  catalog: { type: Object, default: null },
  loadError: { type: String, default: '' },
  resolvedEffects: { type: Array, default: () => [] },
  pets: { type: Array, default: () => [] },
  petSelection: { type: Object, default: null },
  activePet: { type: Object, default: null },
  heroElement: { type: String, default: '' },
});

const emit = defineEmits(['close', 'select-actor', 'load-catalog', 'update-baseline', 'update-pet']);

function normalizeMode(raw) {
  if (raw === 'role' || raw === 'soulessence' || raw === 'pet') return raw;
  return 'equipment';
}

const resolvedSourceSnapshotId = computed(
  () => props.sourceSnapshotId || props.catalog?.sourceSnapshotId || CN_LIVE_35102511_SOURCE_ID,
);
const firstPassiveAlwaysOn = computed(
  () => resolvedSourceSnapshotId.value === CN_LIVE_35102511_SOURCE_ID,
);
const autoFillRankRunes = ref(true);

const roleTalentRanks = computed(() => props.support?.talentRanks ?? CN_PLANNING_TALENT_RANKS);
const currentTalentRank = computed(() =>
  roleTalentRanks.value.find(rank => Number(rank.rank) === Number(props.baseline?.talentRank)) ?? null,
);
const roleLevelLimit = computed(() => {
  if (Number.isSafeInteger(currentTalentRank.value?.levelLimit)) {
    return currentTalentRank.value.levelLimit;
  }
  return 100;
});
const currentRankRuneOptions = computed(() => props.support?.cultivation?.runeOptions ?? []);
const roleSkillSlots = computed(() => props.support?.skillPlan?.slots ?? CN_PLANNING_SKILL_LEVEL_SLOTS);
const roleSkillLevels = computed(() => props.support?.skillLevels ?? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

const heroFavorability = computed(() =>
  resolveCnHeroFavorabilityBonus({
    characterId: props.characterId ?? props.support?.characterId,
    level: props.baseline?.heroFavorabilityLevel,
  }),
);
const heroFavorabilitySummary = computed(() =>
  heroFavorability.value.displayRows
    .map(row => `${row.name} +${formatStat(row.value)}`)
    .join(' · '),
);

const effectiveHeroLevel = computed(() =>
  props.baseline?.nativePanel
    ? (props.baseline.characterLevel ?? roleLevelLimit.value)
    : (props.baseline?.referenceCharacterLevel ?? props.baseline?.characterLevel ?? 50),
);
const displayStats = computed(() => {
  const cult = props.support?.cultivation;
  const attrs = cult?.panel?.attributes ?? [];
  const rawCr = attrs.find(a => a.id === 7)?.effectiveValue ?? 500;
  const rawCd = attrs.find(a => a.id === 8)?.effectiveValue ?? 15000;
  return {
    attack: cult?.attack ?? props.baseline?.attack ?? 0,
    defense: cult?.defense ?? props.baseline?.actorDefense ?? 0,
    mastery: cult?.mastery ?? 0,
    critRate: rawCr / 100,
    critDamage: rawCd / 100,
  };
});

function normalizeRoleNativeBaseSkills() {
  if (Number(props.baseline?.skillLevel) !== 1) {
    emit('update-baseline', { key: 'skillLevel', value: 1 });
  }
  if (props.baseline?.skillBaseLevels && Object.keys(props.baseline.skillBaseLevels).length > 0) {
    emit('update-baseline', { key: 'skillBaseLevels', value: {} });
  }
}

function updateRoleField(key, value) {
  const numVal = value === '' || value == null ? null : Number(value);
  emit('update-baseline', { key, value: numVal });
  if (key === 'nativePanel' && Number(numVal) === 1) {
    normalizeRoleNativeBaseSkills();
  }
}

function selectTalentRank(rawRank, fillRunes = false) {
  const rank = Number(rawRank);
  if (!Number.isSafeInteger(rank) || rank <= 0) return;
  emit('update-baseline', { key: 'talentRank', value: rank, ...(fillRunes ? { fillRunes: true } : {}) });
  if (props.baseline?.nativePanel) {
    normalizeRoleNativeBaseSkills();
  }
}

function toggleRoleRune(id, enabled) {
  emit('update-baseline', {
    key: 'talentRunes',
    value: enabled
      ? [...(props.baseline?.talentRunes ?? []), id]
      : (props.baseline?.talentRunes ?? []).filter(n => n !== id),
  });
  if (props.baseline?.nativePanel) normalizeRoleNativeBaseSkills();
}

function setRoleRuneCount(id, raw, maximum) {
  const count = Number(raw);
  if (!Number.isSafeInteger(count) || count < 0 || count > maximum) return;
  emit('update-baseline', {
    key: 'talentRunes',
    value: [...(props.baseline?.talentRunes ?? []).filter(value => value !== id), ...Array(count).fill(id)],
  });
  if (props.baseline?.nativePanel) normalizeRoleNativeBaseSkills();
}

function fillAllCurrentRankRunes() {
  const expanded = [];
  for (const rune of currentRankRuneOptions.value) {
    const count = Number.isSafeInteger(rune.count) && rune.count > 0 ? rune.count : 1;
    for (let i = 0; i < count; i += 1) expanded.push(rune.id);
  }
  emit('update-baseline', { key: 'talentRunes', value: expanded });
  if (props.baseline?.nativePanel) normalizeRoleNativeBaseSkills();
}

function clearCurrentRankRunes() {
  emit('update-baseline', { key: 'talentRunes', value: [] });
  if (props.baseline?.nativePanel) normalizeRoleNativeBaseSkills();
}

function toggleRoleIndependentSkills(enabled) {
  emit('update-baseline', {
    key: 'skillBaseLevels',
    value: enabled
      ? Object.fromEntries(
          roleSkillSlots.value.map(s => [
            s.skillId,
            props.baseline?.skillBaseLevels?.[s.skillId] ?? props.baseline?.skillLevel ?? 1,
          ]),
        )
      : {},
  });
}

function updateRoleSkillLevel(skillId, value) {
  emit('update-baseline', {
    key: 'skillBaseLevels',
    value: { ...(props.baseline?.skillBaseLevels ?? {}), [skillId]: Number(value) },
  });
}

function stepRoleSkill(skillId, delta) {
  const list = (props.support?.skillPlan?.optionsBySkill?.[skillId] ?? []).map(Number).filter(Number.isFinite);
  if (!list.length) return;
  const cur = Number(props.baseline?.skillBaseLevels?.[skillId] ?? props.baseline?.skillLevel ?? 1);
  const idx = list.indexOf(cur);
  const next = idx >= 0 ? list[Math.max(0, Math.min(list.length - 1, idx + delta))] : list[0];
  updateRoleSkillLevel(skillId, next);
}

function stepRoleUnifiedSkill(delta) {
  const list = roleSkillLevels.value.map(Number).filter(Number.isFinite);
  if (!list.length) return;
  const cur = Number(props.baseline?.skillLevel ?? 1);
  const idx = list.indexOf(cur);
  const next = idx >= 0 ? list[Math.max(0, Math.min(list.length - 1, idx + delta))] : list[0];
  updateRoleField('skillLevel', next);
}

function quickPresetsForRoleOptions(options) {
  const list = (options ?? []).map(Number).filter(Number.isFinite);
  if (!list.length) return [1, 7, 10];
  const first = list[0];
  const last = list.at(-1);
  const out = [first];
  if (list.includes(7) && 7 !== first && 7 !== last) out.push(7);
  if (last !== first) out.push(last);
  return out;
}

function selectActor(actorCharacterId) {
  if (Number(actorCharacterId) === Number(props.characterId)) return;
  hoveredId.value = null;
  emit('select-actor', Number(actorCharacterId));
}

const showPetCultivation = computed(() => activeMode.value === 'pet' && props.panelCultivation && activePetInfo.value && petTab.value === 'cultivation');
const petTabs = [{ id: 'pick', label: '奇波选择' }, { id: 'cultivation', label: '好感·潜能·因子' }];
const petTab = ref('pick');

const { petGenes, attributeLabels } = getCnPanelCultivationCatalog();
const geneCapacity = petGenes.maxSlots;
const geneTypes = petGenes.types;
const geneRarities = [...new Set(petGenes.entries.map(gene => gene.rarity))].sort((a, b) => a - b);
const geneEffectFilters = [
  { id: 'static', label: '仅静态已生效' },
  { id: 'skill', label: '含技能触发' },
];

const loadoutDialog = ref(null);
const loadoutCloseButton = ref(null);
const geneDialog = ref(null);
const geneSlot = ref(null);
const geneSearchInput = ref(null);
const geneSearch = ref('');
const geneType = ref(null);
const geneRarity = ref(null);
const geneEffect = ref(null);
const previewGeneId = ref(null);
let geneAnchor = null;

function formatAttributeValue(value, isRatio, signed = false) {
  if (value == null) return '—';
  const display = formatStat(isRatio ? value / 100 : value, 4);
  return `${signed && value >= 0 ? '+' : ''}${display}${isRatio ? '%' : ''}`;
}

function formatAttributeVector(attributes) {
  return Object.entries(attributes).map(([attrId, value]) => {
    const label = attributeLabels[attrId];
    return `${label?.name ?? `属性 ${attrId}`} ${formatAttributeValue(value, label?.isRatio, true)}`;
  }).join(' · ');
}

const petFavorability = computed(() => resolveCnPetFavorabilityEffects({
  petId: props.petSelection?.petId,
  level: props.petSelection?.petFavorabilityLevel,
}));
const petReturnScope = computed(() => {
  if (props.cultivationLocked || props.baseline.capturedOpeningPanel) return '原表预览 · 沿用实录面板';
  return props.baseline.nativePanel === 1 ? '计入公测原表' : '预配置 · 仅公测原表计入';
});
const petPotential = computed(() => resolveCnPetPotentialAttributes({
  petId: props.petSelection?.petId,
  petLevel: props.petSelection?.petLevel,
  potentialLevelsByAttrId: props.petSelection?.potentialLevelsByAttrId,
}));

const geneCardsById = computed(() => new Map(petGenes.entries.map(gene => {
  const effects = resolveCnPetGeneEffects({ geneSlots: [{ slot: 1, geneId: gene.id, geneLevel: 0 }] });
  return [gene.id, {
    ...gene,
    typeName: geneTypes.find(type => type.id === gene.type)?.name ?? '因子',
    attributeText: formatAttributeVector(effects.staticAttributes),
    effectStatus: effects.skillStatuses[gene.skillId],
  }];
})));
const selectedGeneSlots = computed(() => normalizeCnPetGeneSlots(props.petSelection?.geneSlots));
const genesBySlot = computed(() => Object.fromEntries(selectedGeneSlots.value.map(
  ({ slot, geneId }) => [slot, geneCardsById.value.get(geneId)],
)));
const filteredGenes = computed(() => {
  const query = geneSearch.value.trim().toLowerCase();
  return [...geneCardsById.value.values()].filter(card => {
    if (geneType.value !== null && card.type !== geneType.value) return false;
    if (geneRarity.value !== null && card.rarity !== geneRarity.value) return false;
    if (geneEffect.value === 'static' && (card.hasSkillEffect || !card.attributeText)) return false;
    if (geneEffect.value === 'skill' && !card.hasSkillEffect) return false;
    return !query || [card.name, card.id, card.typeName, card.description, card.attributeText]
      .some(field => String(field ?? '').toLowerCase().includes(query));
  });
});
const previewGene = computed(() => filteredGenes.value.find(card => card.id === previewGeneId.value)
  ?? filteredGenes.value.find(card => card.id === genesBySlot.value[geneSlot.value]?.id)
  ?? filteredGenes.value[0]);

function updateCultivation(key, value) {
  if (!props.cultivationLocked && props.petSelection?.petId != null) emit('update-pet', { key, value });
}

function setPotential(attrId, level) {
  updateCultivation('potentialLevelsByAttrId', { ...props.petSelection?.potentialLevelsByAttrId, [attrId]: level });
}

function maxPotential() {
  updateCultivation('potentialLevelsByAttrId', Object.fromEntries(
    petPotential.value.dimensions.map(({ attrId }) => [attrId, 9]),
  ));
}

function geneUsedElsewhere(geneId) {
  return selectedGeneSlots.value.some(row => row.slot !== geneSlot.value && row.geneId === geneId);
}

function switchGeneSlot(slot) {
  geneSlot.value = slot;
  previewGeneId.value = null;
}

function openGenePicker(slot, anchor) {
  if (props.cultivationLocked) return;
  geneAnchor = anchor;
  geneSearch.value = '';
  geneType.value = null;
  geneRarity.value = null;
  geneEffect.value = null;
  switchGeneSlot(slot);
}

function closeGenePicker() {
  geneSlot.value = null;
  geneAnchor = null;
}

function equipGene(geneId) {
  if (!geneSlot.value || props.cultivationLocked || geneUsedElsewhere(geneId)) return;
  const next = selectedGeneSlots.value.filter(row => row.slot !== geneSlot.value);
  if (geneId !== null) next.push({ slot: geneSlot.value, geneId, geneLevel: 0 });
  updateCultivation('geneSlots', normalizeCnPetGeneSlots(next));
  closeGenePicker();
}

useCnLoadoutModalFocus(loadoutDialog, {
  initialFocus: loadoutCloseButton,
  close: () => emit('close'),
});
useCnLoadoutModalFocus(geneDialog, {
  initialFocus: geneSearchInput,
  opener: () => geneAnchor,
  close: closeGenePicker,
});
watch([() => props.petSelection?.petId, () => props.cultivationLocked], closeGenePicker);

const activeMode = ref(normalizeMode(props.mode));
const activeSlotId = ref(clampSlot(props.initialEquipSlotId));
const searchQuery = ref('');
const activeCategory = ref('all');
const activeRarity = ref(null);
const activePetElement = ref(null);
const hoveredId = ref(null);

const showPetTab = computed(
  () => (props.pets?.length ?? 0) > 0 || props.mode === 'pet' || activeMode.value === 'pet',
);

function clampSlot(raw) {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 && n <= 5 ? n : 1;
}

watch(
  [() => props.visible, () => props.mode, () => props.initialEquipSlotId],
  ([vis, nextMode, nextSlot]) => {
    if (!vis) return;
    activeMode.value = normalizeMode(nextMode);
    petTab.value = 'pick';
    activeSlotId.value = clampSlot(nextSlot);
    searchQuery.value = '';
    activeCategory.value = 'all';
    activeRarity.value = null;
    activePetElement.value = null;
    hoveredId.value = null;
  },
  { immediate: true },
);

function switchMode(next) {
  activeMode.value = normalizeMode(next);
  petTab.value = 'pick';
  searchQuery.value = '';
  activeCategory.value = 'all';
  activeRarity.value = null;
  activePetElement.value = null;
  hoveredId.value = null;
  if ((activeMode.value === 'soulessence' || activeMode.value === 'equipment' || activeMode.value === 'pet') && !props.catalog) {
    emit('load-catalog');
  }
}

function selectSlotTab(slotId) {
  activeSlotId.value = slotId;
  searchQuery.value = '';
  activeCategory.value = 'all';
  activeRarity.value = null;
  activePetElement.value = null;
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

const soulRecs = computed(() =>
  getHeroSoulessenceRecommendations(props.catalog, props.characterId),
);
const equipRecs = computed(() =>
  getHeroEquipmentRecommendations(
    props.catalog,
    props.characterId,
    activeSlotId.value,
    equipmentSelections.value,
  ),
);
const petRecs = computed(() =>
  getHeroPetRecommendations(props.catalog, props.characterId),
);
const hasOfficialPetRecs = computed(
  () => Boolean(props.catalog) && !petRecs.value.fallbackToSameElement && petRecs.value.items.length > 0,
);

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
  if (activeMode.value === 'role') return null;
  if (activeMode.value === 'pet') {
    const pid = props.petSelection?.petId;
    return pid != null && pid !== '' ? { id: Number(pid) } : null;
  }
  if (activeMode.value === 'soulessence') {
    const sid = props.baseline?.soulessenceId;
    return sid != null && sid !== '' ? { id: Number(sid) } : null;
  }
  return equipmentSelections.value.find(s => equipById.value.get(s.id)?.type === activeSlotId.value) ?? null;
});

const heroElementLabelSet = computed(() => {
  const fromProp = parseElementLabels(props.heroElement);
  if (fromProp.length) return new Set(fromProp);
  const fromCatalog = new Set();
  for (const id of [heroRow.value?.element, heroRow.value?.subElement]) {
    for (const label of parseElementLabels(id)) fromCatalog.add(label);
  }
  return fromCatalog;
});

const allPetCards = computed(() => {
  const curId = props.petSelection?.petId != null && props.petSelection.petId !== ''
    ? Number(props.petSelection.petId)
    : null;
  const snapshotId = resolvedSourceSnapshotId.value;
  const useOfficialRecs = hasOfficialPetRecs.value;
  const recByPetId = petRecs.value.byPetId;
  return (props.pets ?? []).map((pet, idx) => {
    const id = Number(pet.id);
    const meta = getCnPetDisplayMeta(id, snapshotId);
    const gen = kiboGeneratedById.get(id) ?? null;
    const explicitEl = parseElementLabels(pet.element);
    const metaEl = meta?.elementNames?.length
      ? meta.elementNames.filter(label => Boolean(ELEMENT_COLOR_MAP[label]))
      : parseElementLabels(meta?.element);
    const elLabels = explicitEl.length
      ? explicitEl
      : metaEl.length
        ? metaEl
        : parseElementLabels(gen?.element ?? '');
    const elementTokens = elLabels.map(label => ({ label, cssVar: ELEMENT_COLOR_MAP[label] }));
    const elementMatch = elLabels.some(label => heroElementLabelSet.value.has(label));
    const isSelected = curId === id;
    const officialRec = useOfficialRecs ? recByPetId[id] ?? null : null;

    let badgeText = '';
    let badgeTone = 'focus';
    let secondaryBadgeText = '';
    let secondaryBadgeTone = 'ok';
    let pinned = false;
    let sortRank = 0;

    if (useOfficialRecs) {
      if (officialRec) {
        pinned = true;
        badgeText = officialRec.roleLabel || '国服推荐';
        badgeTone = officialRec.order === 0 ? 'mark' : 'focus';
        if (isSelected) {
          secondaryBadgeText = '当前出战';
          secondaryBadgeTone = 'ok';
        }
        sortRank = 10000 - officialRec.order * 10;
      } else {
        if (isSelected) {
          badgeText = '当前出战';
          badgeTone = 'ok';
        } else if (elementMatch) {
          badgeText = '同元素';
          badgeTone = 'focus';
        }
        sortRank = (isSelected ? 500 : 0) + (elementMatch ? 200 : 0) + (pet.jointStrike ? 50 : 0);
      }
    } else {
      pinned = elementMatch || isSelected;
      if (elementMatch && isSelected) {
        badgeText = '同元素 · 当前';
        badgeTone = 'mark';
      } else if (elementMatch) {
        badgeText = '同元素';
        badgeTone = 'focus';
      } else if (isSelected) {
        badgeText = '当前出战';
        badgeTone = 'ok';
      }
      sortRank = (elementMatch ? 1000 : 0) + (isSelected ? 500 : 0) + (pet.jointStrike ? 50 : 0);
    }

    const traits = Array.isArray(pet.traits) && pet.traits.length
      ? pet.traits
      : Array.isArray(meta?.traits) && meta.traits.length
        ? meta.traits
        : (Array.isArray(gen?.traits) ? gen.traits : []);
    const skills = Array.isArray(pet.skills) && pet.skills.length
      ? pet.skills
      : Array.isArray(meta?.skills) && meta.skills.length
        ? meta.skills
        : (Array.isArray(gen?.skills) ? gen.skills : []);
    const extraKeywords = [
      badgeText,
      ...traits.map(t => `${t?.name ?? ''} ${t?.description ?? ''}`),
      ...skills.map(s => s?.name ?? ''),
      pet.commandSkill ?? '',
      pet.passive ?? '',
    ].join(' ');
    return {
      id,
      name: pet.name || meta?.name || `奇波 #${id}`,
      avatarInitial: String(pet.name || meta?.name || '奇').slice(0, 1),
      rarity: 0,
      rarityLabel: elLabels.length ? elLabels.join('/') : '',
      sublabel: `#${id} · 上限 Lv.${pet.maxLevel ?? 100}${pet.jointStrike ? ' · 合击' : ''}`,
      description: pet.description || meta?.description || gen?.description || '',
      setName: '',
      setId: 0,
      elementToken: elementTokens[0] ?? null,
      elementTokens,
      accentCssVar: elementTokens[0]?.cssVar ?? '',
      elementLabels: elLabels,
      elementMatch,
      isRec: Boolean(officialRec),
      isSelected,
      pinned,
      badgeText,
      badgeTone,
      secondaryBadgeText,
      secondaryBadgeTone,
      sortRank,
      tableOrder: officialRec ? officialRec.order : idx,
      searchText: `${id} ${pet.name ?? ''} ${meta?.name ?? ''} ${elLabels.join(' ')} ${extraKeywords}`.toLowerCase(),
      raw: pet,
      meta,
      gen,
    };
  });
});

const petElementChips = computed(() => {
  const present = new Set();
  for (const card of allPetCards.value) {
    for (const label of card.elementLabels) present.add(label);
  }
  return ELEMENT_ORDER.filter(el => present.has(el)).map(label => ({
    label,
    cssVar: ELEMENT_COLOR_MAP[label],
  }));
});

const allSoulCards = computed(() => {
  const pos = heroRow.value?.position;
  const curId = props.baseline?.soulessenceId != null ? Number(props.baseline.soulessenceId) : null;
  const rows = (props.catalog?.tables?.soulessence ?? []).filter(
    r => r.validProfession === 0 || (pos != null && r.validProfession === pos),
  );
  const recById = soulRecs.value.byId;
  return rows.map((item, idx) => {
    const recEntry = recById[item.id] ?? null;
    const isRec = Boolean(recEntry);
    const isClassMatch = pos != null && item.validProfession === pos;
    const isSelected = curId === item.id;
    let badgeText = '';
    let badgeTone = 'focus';
    let secondaryBadgeText = '';
    let secondaryBadgeTone = 'ok';
    if (recEntry) {
      badgeText = recEntry.label;
      badgeTone = recEntry.tier === 1 ? 'mark' : 'focus';
      if (isSelected) {
        secondaryBadgeText = '当前';
        secondaryBadgeTone = 'ok';
      }
    } else if (isSelected) {
      badgeText = '当前';
      badgeTone = 'ok';
    }
    const recPriority = recEntry
      ? (recEntry.tier === 1 ? 20000 : 10000) + (item.rarity ?? 0) * 100 - recEntry.order
      : 0;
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
      secondaryBadgeText,
      secondaryBadgeTone,
      sortRank: recEntry
        ? recPriority
        : (isSelected ? 5000 : 0) + (isClassMatch ? 500 : 0) + (item.rarity ?? 0) * 10,
      tableOrder: recEntry ? recEntry.order : idx,
      searchText: `${item.id} ${item.displayName} ${badgeText} ${item.displayDescription ?? ''}`.toLowerCase(),
      raw: item,
    };
  });
});

const allEquipCards = computed(() => {
  const slotId = activeSlotId.value;
  const curId = equippedRecord.value?.id ?? null;
  const heroEl = heroRow.value?.element ?? 0;
  const heroSub = heroRow.value?.subElement ?? 0;
  const recById = equipRecs.value.byId;
  const otherSetCounts = equipRecs.value.otherSetCountsBySetId;

  return (props.catalog?.tables?.accessory ?? [])
    .filter(a => a.type === slotId)
    .map((acc, idx) => {
      const setName = acc.setId ? setMap.value.get(acc.setId)?.displayName ?? '' : '';
      const otherCount = acc.setId ? (otherSetCounts[acc.setId] ?? 0) : 0;
      const elInfo = resolveEquipElement(acc);
      const elementMatch = Boolean(elInfo && (elInfo.elementId === heroEl || elInfo.elementId === heroSub));
      const isSelected = curId === acc.id;
      const recEntry = recById[acc.id] ?? null;

      let badgeText = '';
      let badgeTone = 'focus';
      let secondaryBadgeText = '';
      let secondaryBadgeTone = 'mark';

      if (recEntry) {
        badgeText = recEntry.label || '官方推荐';
        badgeTone = recEntry.maxCaseId >= 3 ? 'mark' : 'focus';
        if (otherCount > 0) {
          secondaryBadgeText = `已穿套装 (凑${otherCount + 1}件)`;
          secondaryBadgeTone = 'mark';
        } else if (isSelected) {
          secondaryBadgeText = '当前';
          secondaryBadgeTone = 'ok';
        }
      } else if (otherCount > 0) {
        badgeText = `已穿套装 (凑${otherCount + 1}件)`;
        badgeTone = 'mark';
      } else if (isSelected) {
        badgeText = '当前';
        badgeTone = 'ok';
      }

      const recRank = recEntry
        ? 20000 + (acc.rarity ?? 0) * 1000 + recEntry.maxCaseId * 100 - recEntry.order
        : 0;
      const setRank = otherCount > 0 ? 5000 + otherCount * 200 + (acc.rarity ?? 0) * 10 : 0;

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
        isRec: Boolean(recEntry),
        otherSetMatch: otherCount > 0,
        isSelected,
        pinned: Boolean(recEntry) || otherCount > 0 || isSelected,
        badgeText,
        badgeTone,
        secondaryBadgeText,
        secondaryBadgeTone,
        sortRank: recEntry
          ? recRank
          : otherCount > 0
            ? setRank
            : (isSelected ? 2000 : 0) + (acc.rarity ?? 0) * 10,
        tableOrder: recEntry ? recEntry.order : idx,
        searchText: `${acc.id} ${acc.displayName} ${setName} ${badgeText} ${elInfo?.label ?? ''} ${acc.displayDescription ?? ''}`.toLowerCase(),
        raw: acc,
      };
    });
});

const activeCardsPool = computed(() => {
  if (activeMode.value === 'pet') return allPetCards.value;
  return activeMode.value === 'soulessence' ? allSoulCards.value : allEquipCards.value;
});

const primaryFilterChips = computed(() => {
  if (activeMode.value === 'pet') {
    return [
      { key: 'all', label: '全部' },
      ...(hasOfficialPetRecs.value ? [{ key: 'rec', label: '国服推荐' }] : []),
      { key: 'element', label: '同元素' },
    ];
  }
  if (activeMode.value === 'soulessence') {
    return [
      { key: 'all', label: '全部' },
      { key: 'rec', label: '官方推荐' },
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
    ...(equipRecs.value.items.length ? [{ key: 'rec', label: '官方推荐' }] : []),
    { key: 'worn-set', label: '已穿套装' },
    { key: 'element', label: '同元素' },
    ...sets,
  ];
});

const rarityChips = computed(() => {
  if (activeMode.value === 'pet') return [];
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
  const petEl = activePetElement.value;
  return activeCardsPool.value
    .filter(card => {
      if (q && !card.searchText.includes(q)) return false;
      if (activeMode.value === 'pet') {
        if (cat === 'rec' && !card.isRec) return false;
        if (cat === 'element' && !card.elementMatch) return false;
        if (petEl && !card.elementLabels.includes(petEl)) return false;
        return true;
      }
      if (rar != null && card.rarity !== rar) return false;
      if (activeMode.value === 'soulessence') {
        if (cat === 'rec' && !card.isRec) return false;
        if (cat === 'class' && !card.isClassMatch) return false;
        if (cat === 'general' && card.isClassMatch) return false;
      } else {
        if (cat === 'rec' && !card.isRec) return false;
        if (cat === 'worn-set' && !card.otherSetMatch) return false;
        if (cat === 'element' && !card.elementMatch) return false;
        if (cat.startsWith('set:') && card.setId !== Number(cat.slice(4))) return false;
      }
      return true;
    })
    .sort((a, b) => b.sortRank - a.sortRank || b.rarity - a.rarity || (a.tableOrder ?? 0) - (b.tableOrder ?? 0) || a.id - b.id);
});

const pinnedCards = computed(() => filteredCards.value.filter(c => c.pinned));
const regularCards = computed(() => filteredCards.value.filter(c => !c.pinned));

const pinnedSectionTitle = computed(() => {
  if (activeMode.value === 'pet') {
    return hasOfficialPetRecs.value
      ? `${heroDisplayName.value}的国服推荐（${pinnedCards.value.length}）`
      : `推荐 / 置顶（${pinnedCards.value.length}）`;
  }
  if (activeMode.value === 'soulessence' && soulRecs.value.items.length) {
    return `${heroDisplayName.value}的官方推荐（${pinnedCards.value.length}）`;
  }
  if (activeMode.value === 'equipment' && equipRecs.value.items.length) {
    return `${heroDisplayName.value}的官方推荐 / 已穿套装（${pinnedCards.value.length}）`;
  }
  return `推荐 / 置顶（${pinnedCards.value.length}）`;
});

const regularSectionTitle = computed(() =>
  activeMode.value === 'pet'
    ? `其他奇波（${regularCards.value.length}）`
    : `全部可选（${regularCards.value.length}）`,
);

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
  if (!card) return { attrHeading: '', attributes: [], effectHeading: '', effects: [] };

  if (activeMode.value === 'pet') {
    const pet = card.raw;
    const meta = card.meta;
    const gen = card.gen;
    const maxLv = pet.maxLevel ?? 100;
    const maxSp = pet.maxSp ?? 100;
    const attributes = [
      { name: '满级上限', valueText: `Lv.${maxLv}` },
      { name: '能量上限', valueText: `${maxSp} SP` },
      { name: '合击协战', valueText: pet.jointStrike ? '支持' : '无' },
    ];
    if (gen?.race || gen?.stage) {
      attributes.push({ name: '种族 / 阶段', valueText: [gen.race, gen.stage].filter(Boolean).join(' · ') });
    }
    const effects = [];
    const skills = Array.isArray(pet.skills) && pet.skills.length
      ? pet.skills
      : Array.isArray(meta?.skills) && meta.skills.length
        ? meta.skills
        : (Array.isArray(gen?.skills) ? gen.skills : []);
    const sigLv = Number(props.petSelection?.signatureLevel);
    const preferredLv = Number.isSafeInteger(sigLv) && sigLv >= 1 && sigLv <= 5 ? sigLv : 5;
    for (const sk of skills) {
      if (!sk?.name) continue;
      const lvRows = Array.isArray(sk.descriptionsByLevel) ? sk.descriptionsByLevel : [];
      const picked = lvRows.find(r => r.level === preferredLv) ?? lvRows.at(-1) ?? lvRows[0];
      const kindText = SKILL_KIND_LABELS[sk.kind] ?? '技能';
      effects.push({
        title: `${kindText} · ${sk.name}`,
        status: picked?.level ? `Lv.${picked.level}` : '',
        body: picked?.description ?? sk.description ?? '',
        active: sk.kind === 'signature' || sk.kind === 'active',
        locked: false,
      });
    }
    if (!effects.length && pet.commandSkill) {
      effects.push({ title: '主动指令技', status: '', body: String(pet.commandSkill), active: true, locked: false });
    }
    const traits = Array.isArray(pet.traits) && pet.traits.length
      ? pet.traits
      : Array.isArray(meta?.traits) && meta.traits.length
        ? meta.traits
        : (Array.isArray(gen?.traits) ? gen.traits : []);
    for (const tr of traits) {
      if (!tr?.name) continue;
      effects.push({
        title: `被动 · ${tr.name}`,
        status: '特性',
        body: tr.description ?? '',
        active: false,
        locked: false,
      });
    }
    if (!traits.length && pet.passive) {
      effects.push({ title: '奇波被动', status: '特性', body: String(pet.passive), active: true, locked: false });
    }
    return {
      attrHeading: '奇波档案',
      attributes,
      effectHeading: '主动技能与被动效果',
      effects,
    };
  }

  if (!props.catalog) return { attrHeading: '', attributes: [], effectHeading: '', effects: [] };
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
      const setDesc = String(sk?.displayDescription || sk?.displaySummary || '').trim();
      effects.push({
        title: `${setObj?.displayName ?? '套装'} · ${pieces}件套`,
        status: active ? '已激活' : '',
        body: setDesc || '套装效果说明待补充',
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

const activePetInfo = computed(() => {
  const curId = equippedRecord.value?.id;
  if (curId == null) return props.activePet ?? null;
  if (props.activePet && Number(props.activePet.id) === curId) return props.activePet;
  return allPetCards.value.find(c => c.id === curId)?.raw ?? null;
});
const activePetMaxLevel = computed(() => activePetInfo.value?.maxLevel ?? 100);
const currentPetLevel = computed(() => {
  const raw = Number(props.petSelection?.petLevel);
  if (Number.isFinite(raw) && raw >= 1) return Math.min(activePetMaxLevel.value, Math.round(raw));
  return activePetMaxLevel.value;
});

function selectCard(itemId) {
  if (activeMode.value === 'pet') {
    emit('update-pet', { key: 'petId', value: itemId });
    return;
  }
  if (!props.baseline?.nativeLoadout) {
    emit('update-baseline', { key: 'nativeLoadout', value: 1 });
  }
  if (activeMode.value === 'soulessence') {
    const isFirstEquip = props.baseline?.soulessenceId == null || props.baseline?.soulessenceId === '';
    if (isFirstEquip && props.catalog) {
      const defaults = buildCnDefaultSoulessenceSelection(props.catalog, itemId);
      emit('update-baseline', { key: 'soulessenceId', value: defaults.soulessenceId });
      emit('update-baseline', { key: 'soulessenceRank', value: defaults.soulessenceRank });
      emit('update-baseline', { key: 'soulessenceLevel', value: defaults.soulessenceLevel });
      emit('update-baseline', { key: 'soulessenceGrade', value: defaults.soulessenceGrade });
      return;
    }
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
  if (!prev && props.catalog) {
    next.push(buildCnDefaultEquipmentSelection(props.catalog, itemId));
    emit('update-baseline', { key: 'nativeEquipment', value: next });
    return;
  }
  const availLevels = equipLevelsForItem(itemId);
  const level = prev && availLevels.includes(prev.level) ? prev.level : (availLevels.at(-1) ?? 0);
  const availGrades = equipGradesForItem(itemId);
  const grade = prev && availGrades.includes(prev.grade) ? prev.grade : 0;
  next.push({ id: itemId, level, quality: prev?.quality ?? 5, grade });
  emit('update-baseline', { key: 'nativeEquipment', value: next });
}

function unequipCurrent() {
  if (activeMode.value === 'pet') {
    emit('update-pet', { key: 'petId', value: '' });
    return;
  }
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
  width: min(920px, 100%);
  height: min(84vh, 720px);
  display: flex;
  flex-direction: column;
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line-strong);
  border-radius: var(--r-dialog);
  box-shadow: 0 18px 44px var(--line-strong);
  overflow: hidden;
}

.cn-direct-modal.is-pet-cultivation { height: min(84vh, 736px); }
.cn-direct-modal-backdrop[data-theme='dark'] > .cn-direct-modal {
  box-shadow: 0 18px 42px -12px rgb(0 0 0 / .65), 0 2px 8px rgb(0 0 0 / .35);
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

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 9px 14px;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
}

.modal-title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.modal-actor-switcher {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.modal-actor-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px 2px 4px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 12px;
  cursor: pointer;
}

.modal-actor-pill.active {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
  font-weight: 700;
}

.modal-actor-avatar {
  width: 18px;
  height: 18px;
  border-radius: 2px;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.modal-actor-pill.active .modal-actor-avatar {
  background: var(--mark);
  border-color: var(--mark);
  color: var(--on-sel);
}

.modal-stat-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 14px;
  padding: 6px 14px;
  background: var(--wash);
  border-bottom: 1px solid var(--line);
}

.stat-strip-identity {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.stat-strip-badge {
  padding: 1px 6px;
  border-radius: 2px;
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.stat-strip-badge.is-primary {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
  font-weight: 700;
}

.stat-strip-badge.is-pet {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--ink);
}

.stat-strip-metrics {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.stat-strip-cell {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  font-size: 12px;
}

.stat-strip-cell small {
  color: var(--muted);
  font-size: 11px;
}

.stat-strip-cell strong {
  color: var(--ink);
  font-size: 12px;
}

.role-modal-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: start;
}

.role-modal-col {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.role-card {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
}

.role-card.is-warning {
  border-color: var(--mark);
  background: var(--mark-soft);
}

.role-mode-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.role-mode-pills {
  display: inline-flex;
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  gap: 2px;
}

.role-mode-pills button {
  padding: 3px 8px;
  border: 0;
  border-radius: 2px;
  background: transparent;
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.role-mode-pills button.active {
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 700;
}

.role-check-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--ink);
  cursor: pointer;
}

.role-passive-notice {
  padding: 5px 8px;
  border-radius: var(--r-btn);
  border: 1px solid var(--line);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
}

.role-block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.role-block-head.is-spaced {
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px solid var(--line);
}

.role-block-head strong {
  font-size: 12px;
  color: var(--ink);
}

.role-block-head small {
  font-size: 11px;
  color: var(--muted);
}

.role-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.role-inline-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--body);
  cursor: pointer;
}

.role-rank-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 4px;
}

.role-grade-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}

.role-seg-btn {
  padding: 4px 2px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.role-seg-btn:hover {
  border-color: var(--focus);
  color: var(--ink);
}

.role-seg-btn.active {
  border-color: var(--sel);
  background: var(--sel);
  color: var(--on-sel);
  font-weight: 700;
}

.role-runes-list {
  display: grid;
  gap: 6px;
}

.role-rune-num {
  width: 48px;
  padding: 2px 5px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
}

.role-auto-skills-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.role-auto-skill-card {
  display: grid;
  gap: 3px;
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
}

.role-auto-skill-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
}

.role-auto-skill-card small {
  font-size: 11px;
  color: var(--muted);
}

.role-auto-skill-lv {
  font-weight: 700;
  color: var(--mark-deep);
}

.role-stepper-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.role-step-btn {
  width: 24px;
  height: 24px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
}

.role-step-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.role-step-presets {
  display: inline-flex;
  gap: 4px;
  margin-inline-start: auto;
}

.role-field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.role-input-field {
  display: grid;
  gap: 3px;
  font-size: 11px;
  color: var(--body);
}

.role-input-field input {
  padding: 4px 7px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
}

.role-input-field input:disabled {
  opacity: 0.58;
}

.role-hint {
  font-size: 11px;
  color: var(--muted);
}

.role-issue-list {
  margin: 0;
  padding-left: 16px;
  font-size: 11px;
  color: var(--mark-deep);
  display: grid;
  gap: 3px;
}

@media (max-width: 760px) {
  .role-modal-body {
    grid-template-columns: minmax(0, 1fr);
  }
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

.card-title-row {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.card-pet-avatar {
  width: 20px;
  height: 20px;
  border-radius: var(--r-btn);
  border: 1px solid var(--line-strong);
  background: var(--panel);
  font-family: var(--f-display);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.filter-chip.is-el {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.el-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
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

.modal-tuning-bar.is-pet .tuning-group.is-slider {
  flex: 1 1 250px;
  min-width: 0;
}
.modal-tuning-bar.is-pet :deep(.cn-slider-number) { width: 7em; }
.modal-tuning-bar.is-pet :deep(.cn-slider-main) { flex-wrap: wrap; }

.pet-modal-tabs { display: flex; flex-wrap: wrap; }
.pet-modal-tabs button[aria-selected="true"],
.cultivation-heading .filter-chip:not(:disabled):hover,
.gene-filters .filter-chip.active {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark-deep);
}
.gene-dialog, .pet-cultivation-controls, .modal-tuning-bar.is-pet {
  --focus: var(--mark);
  --focus-soft: var(--mark-soft);
}
.pet-modal-tabs button { min-width: 100px; }
.pet-modal-cultivation { overflow: auto; padding: 12px; }
.pet-cultivation-controls, .cultivation-section {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.cultivation-section {
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
}
.cultivation-section strong { font-size: 12px; color: var(--ink); }
.cultivation-section small, .pet-cultivation-controls > small { color: var(--muted); }
.cultivation-heading { display: flex; gap: 5px; align-items: center; flex-wrap: wrap; }
.cultivation-heading strong { margin-inline-end: auto; }
.cultivation-tag {
  width: fit-content;
  padding: 1px 4px;
  border-radius: var(--r-btn);
  color: var(--mark-deep);
  background: var(--mark-soft);
}
.potential-row {
  display: grid;
  gap: 6px;
  grid-template-columns: 5.5em minmax(0, 1fr) var(--potential-value-width, minmax(7em, auto));
  align-items: center;
  font-size: 11px;
}
.potential-row :deep(.cn-slider-number) { width: 3.8em; }
.potential-row :deep(.cn-slider-range) { min-width: 24px; }
.potential-value { text-align: end; font-variant-numeric: tabular-nums; }
.gene-slot-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.gene-slot {
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 3px;
  min-height: 43px;
  min-width: 0;
  padding: 4px;
  border: 1px dashed var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  cursor: pointer;
  text-align: center;
}
.gene-slot strong {
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gene-slot small { font-size: 10px; color: var(--muted); }
.gene-slot.is-equipped { border-style: solid; background: var(--surface); }
.gene-slot.active, .gene-slot:hover:not(:disabled) {
  border-color: var(--mark);
  color: var(--mark-deep);
  background: var(--mark-soft);
}
.gene-slot:disabled, .cultivation-heading button:disabled { cursor: default; opacity: .65; }
.gene-backdrop { z-index: 2501; }
.gene-filters { display: grid; gap: 6px; }
.gene-filters .gene-slot-grid { grid-template-columns: repeat(8, minmax(0, 1fr)); }
.gene-card { text-align: start; }
.gene-card:focus-visible, .gene-slot:focus-visible {
  outline: 2px solid var(--mark);
  outline-offset: -2px;
}
.gene-card[aria-disabled="true"] { opacity: .6; cursor: default; }
.gene-detail-pane { overflow-wrap: anywhere; }
.gene-detail-pane h4, .gene-detail-pane p { margin: 0 0 8px; }
.gene-detail-pane p { white-space: pre-line; }
@media (min-width: 780px) {
  .pet-modal-cultivation { --potential-value-width: 130px; }
}
@media (max-width: 620px) {
  .gene-backdrop { padding: 7px; }
  .gene-dialog { height: min(92dvh, 760px); }
  .gene-filters .gene-slot-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .gene-body {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) auto;
  }
  .gene-detail-pane { max-height: 24dvh; }
}
@media (max-width: 420px) {
  .potential-row { grid-template-columns: 5em minmax(0, 1fr); }
  .potential-value { grid-column: 2; }
}
</style>
