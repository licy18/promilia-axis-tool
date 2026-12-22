<template>
  <section class="cn-planning-calculation" :class="{ 'in-inspector': section !== 'all' }" data-testid="cn-planning-calculation">
    <h3 v-if="section === 'all'">支持子集参考计算</h3>
    <p v-if="section === 'all'">静止单目标默认命中。可选手填参考面板或当前客户端的等级与星赐面板。</p>
    <p v-if="section === 'all' && support.genericCharacter" data-testid="cn-character-integration-note">{{ support.scope }}</p>
    <details v-if="section === 'all' && !publicSource && !support.genericCharacter"><summary>计算范围与参考条件</summary>
    <p>也可从普通重击起手；默认近身及两枚弹体命中时，零弦每次获得35点资源，一弦获得56点，达到来源阈值时自动触发爆发并获得结缘。爆发后按实际窗口继续输入，再次满资源会自动触发爆发。采用站立、无额外控制的参考场景。</p>
    <p>E／Q与普攻、重击现可按来源窗口连续混排，核心区分连续桥接、直接派生与恢复输入许可，再选择真实技能和形态。Q起手需初始能量100；轴中获得的能量由核心连续结算。站立、无额外控制、20ms网格参考，移动和完整长循环仍待验收。</p>
    <p>前闪／后闪按有方向／无方向的地面点按参考选择。闪避中按普攻会选择闪避攻击，主技能停止后恢复普通起手；两种闪避共用连续使用限制，次数与冷却记录在报告中。初始按已闲置可用处理，无来袭、完美闪避、魔女时间、长按冲刺及空中派生尚未接入。</p>
    <p>普通五段、结缘增强普攻与重击使用真实续接窗口。A3采用固定球形目标接触参考，A4父弹默认接触；A5尾段保留创建时属性和自身时钟，获风按无额外免疫准入。主技能按来源配置帧数停止，随后可待机再次释放；使用20ms网格和显式实体顺序的共享参考调度。</p>
    <p>目前支持小玉单角色，默认不暴击参考。手填面板采用50级、削韧基础375；等级与星赐面板按当前客户端来源计算属性及技能加级，开放零至六弦。可统一或分别配置各技能基础等级，星赐按各自槽位加级，最终等级逐项核对来源上限。定弦静态属性按已解锁条目累计，六弦初始元素按来源声明预载，服务端模块及初始回执尚未对照；四弦结缘回能使用静止、不变速参考时钟。目标韧性可调整，默认10000；含终结技时初始能量须为100，参考轴短于40秒。装备静态属性已接入；灵子、星级及四件套的未支持触发效果会明确阻止计算。</p>
    <p>未开启切人状态计算时，入场技作为首个动作并显式假定前置满足；开启后可安排切出及再次入场，核心检查主控、冷却、能量与离场完成状态。二弦的四层攻击Buff与额外风印记持续参与后续结算，已创建的独立尾击保留自身时钟。外部队员动作与完整队伍尚未计算。</p>
    <p>技能镜头使用按来源指令即时接管的逻辑参考；镜头期间仍需通过来源输入屏蔽检查。可切换为跳过技能镜头，比较两种设置下的输入时点。实际镜头异步加载与接管时点尚未实测。</p>
    <p>战技或终结技后的重击由真实窗口派生普通或增强特殊重击，结缘获得的风继续参与结算。初始风为空，自身注入按无额外免疫的参考场景准入；资源监听使用不变速参考时钟，完整长循环仍待验收。</p>
    <p>E来源基础冷却16000ms。单技能参考窗口用于观察完整效果；混排会在实际许可时点截断前一主动作，已创建的独立尾击保留。编辑块宽度不代表占轴，结果保留未处理指令，完整角色与实战DPS仍未验收。</p>
    </details>
    <template v-if="section !== 'build'">
    <fieldset class="target-settings">
      <legend>{{ section === 'all' ? '敌人配置' : '目标属性' }}</legend>
      <div v-if="publicSource" class="fields target-picker-grid">
        <div class="picker-field span-full">
          <div class="field-head">
            <span>战斗场景</span>
            <select class="cn-sr-only" data-testid="cn-target-abyss-room" :value="selectedRoom?.id ?? ''" @change="selectRoom($event.target.value)">
              <option value="">常规目标</option>
              <option v-for="room in abyssRooms" :key="room.id" :value="room.id">{{ room.seasonLabel ? `${room.seasonLabel} ` : '' }}{{ room.name }}{{ room.halfLabel ? ` ${room.halfLabel}` : '' }} · {{ room.id }} · {{ room.environment?.name ?? "可选环境" }}</option>
            </select>
          </div>
          <CnDrawerPicker
            :model-value="selectedRoom?.id ?? ''"
            :options="abyssRoomPickerOptions"
            :categories="abyssRoomCategories"
            placeholder="常规目标"
            search-placeholder="搜索深渊名称、敌人、房间号或环境"
            empty-option-label="常规目标"
            aria-label="战斗场景选择"
            trigger-test-id="cn-target-abyss-room-trigger"
            clearable
            @update:model-value="selectRoom($event)"
          />
        </div>
        <div v-if="selectedRoom" class="picker-field span-full">
          <div class="field-head">
            <span>深渊目标</span>
            <select class="cn-sr-only" data-testid="cn-target-abyss-enemy" :value="selectedRoomTargetIndex" @change="setRoomTarget(selectedRoom, Number($event.target.value))">
              <option v-for="(target, index) in roomTargets(selectedRoom)" :key="index" :value="index">
                {{ enemyNames.get(target.enemyId) }} · 第 {{ target.wave }} 波
              </option>
            </select>
          </div>
          <div v-if="roomTargets(selectedRoom).length <= 4" class="cn-seg-group" role="group" aria-label="深渊目标分段选择">
            <button
              v-for="(target, index) in roomTargets(selectedRoom)"
              :key="index"
              type="button"
              class="cn-seg-pill"
              :class="{ active: selectedRoomTargetIndex === index }"
              @click="setRoomTarget(selectedRoom, index)"
            >
              {{ enemyNames.get(target.enemyId) }} · W{{ target.wave }}
            </button>
          </div>
          <CnDrawerPicker
            v-else
            :model-value="selectedRoomTargetIndex"
            :options="selectedRoomTargetOptions"
            placeholder="选择深渊波次目标"
            search-placeholder="搜索波次敌人"
            aria-label="深渊目标选择"
            @update:model-value="setRoomTarget(selectedRoom, Number($event))"
          />
        </div>
        <div
          v-if="selectedRoom && selectableAbyssEnvironments.length"
          class="picker-field span-full cn-abyss-buff-field"
          data-testid="cn-abyss-buff-picker"
        >
          <div class="field-head">
            <span>房间环境增益（3 选 1）</span>
            <small>{{ selectedAbyssEnvironment ? selectedAbyssEnvironment.name : '默认未选' }}</small>
            <select
              class="cn-sr-only"
              data-testid="cn-target-abyss-buff"
              :value="selectedAbyssBuffId ?? ''"
              @change="selectAbyssBuff($event.target.value)"
            >
              <option value="">未选</option>
              <option
                v-for="env in selectableAbyssEnvironments"
                :key="env.id"
                :value="env.id"
              >
                {{ env.name }}
              </option>
            </select>
          </div>
          <div class="cn-seg-group cn-abyss-buff-group" role="radiogroup" aria-label="房间环境增益（3 选 1）">
            <button
              type="button"
              role="radio"
              class="cn-seg-pill"
              :class="{ active: selectedAbyssBuffId == null }"
              :aria-checked="selectedAbyssBuffId == null"
              data-testid="cn-abyss-buff-option-none"
              @click="selectAbyssBuff(null)"
            >
              未选
            </button>
            <button
              v-for="env in selectableAbyssEnvironments"
              :key="env.id"
              type="button"
              role="radio"
              class="cn-seg-pill"
              :class="{ active: Number(selectedAbyssBuffId) === Number(env.id) }"
              :aria-checked="Number(selectedAbyssBuffId) === Number(env.id)"
              :data-abyss-buff-id="env.id"
              :data-cn-tooltip="formatCnAbyssEnvironmentSummary(env) || undefined"
              data-testid="cn-abyss-buff-option"
              @click="selectAbyssBuff(env.id)"
            >
              {{ env.name }}
            </button>
          </div>
          <p class="cn-abyss-env-desc" data-testid="cn-abyss-buff-description">
            <template v-if="selectedAbyssEnvironment">
              <strong>{{ selectedAbyssEnvironment.name }}</strong>：{{ formatCnAbyssEnvironmentSummary(selectedAbyssEnvironment) }}
            </template>
            <template v-else>
              当前未选择房间环境增益（按无额外环境增益结算）；可任选上方 3 项之一参与模拟。
            </template>
          </p>
        </div>
        <div
          v-else-if="selectedRoom && selectedRoom.environment"
          class="picker-field span-full cn-abyss-permanent-env"
          data-testid="cn-abyss-permanent-env"
        >
          <div class="field-head">
            <span>房间环境</span>
            <small>{{ selectedRoom.environment.name }}</small>
          </div>
          <p class="cn-abyss-env-desc">
            <strong>{{ selectedRoom.environment.name }}</strong>：{{ formatCnAbyssEnvironmentSummary(selectedRoom.environment) }}
          </p>
        </div>
        <template v-else>
          <div class="picker-field span-full">
            <div class="field-head">
              <span>公测敌人</span>
              <select class="cn-sr-only" data-testid="cn-target-enemy" :value="baseline.targetEnemyPreset?.enemyId ?? ''" @change="selectEnemy($event.target.value)">
                <option value="">手填目标</option>
                <option v-for="enemy in filteredEnemies" :key="enemy.id" :value="enemy.id" :disabled="!enemy.configurations.length">
                  {{ enemy.name }} · {{ enemy.id }}{{ enemy.unavailable ? ' · ' + unavailableReason[enemy.unavailable] : '' }}
                </option>
              </select>
            </div>
            <CnDrawerPicker
              :model-value="baseline.targetEnemyPreset?.enemyId ?? ''"
              :options="enemyPickerOptions"
              :categories="['可用敌人', '待补数据']"
              placeholder="手填目标"
              search-placeholder="搜索敌人名称或 ID"
              empty-option-label="手填目标"
              aria-label="公测敌人选择"
              trigger-test-id="cn-target-enemy-trigger"
              search-test-id="cn-target-enemy-filter"
              clearable
              @search="enemyFilter = $event"
              @update:model-value="selectEnemy($event)"
            />
          </div>
          <div v-if="selectedEnemy?.configurations.length" class="picker-field">
            <div class="field-head">
              <span>配置包</span>
              <select class="cn-sr-only" data-testid="cn-target-enemy-pack" :value="baseline.targetEnemyPreset.packId" @change="selectEnemyPack($event.target.value)">
                <option v-for="pack in selectedEnemy.configurations" :key="pack.packId" :value="pack.packId">
                  {{ pack.packId }} · 成长模板 {{ pack.templateType }}
                </option>
              </select>
            </div>
            <div v-if="selectedEnemy.configurations.length <= 4" class="cn-seg-group" role="group" aria-label="敌人配置包">
              <button
                v-for="pack in selectedEnemy.configurations"
                :key="pack.packId"
                type="button"
                class="cn-seg-pill"
                :class="{ active: Number(baseline.targetEnemyPreset.packId) === Number(pack.packId) }"
                @click="selectEnemyPack(pack.packId)"
              >
                #{{ pack.packId }} · T{{ pack.templateType }}
              </button>
            </div>
            <CnDrawerPicker
              v-else
              :model-value="baseline.targetEnemyPreset.packId"
              :options="selectedEnemy.configurations.map(pack => ({ value: pack.packId, label: `配置包 ${pack.packId}`, sublabel: `成长模板 ${pack.templateType}` }))"
              placeholder="选择配置包"
              aria-label="配置包选择"
              @update:model-value="selectEnemyPack($event)"
            />
          </div>
          <div v-if="enemyLevels.length" class="picker-field span-full">
            <div class="field-head">
              <span>敌人等级</span>
              <select class="cn-sr-only" data-testid="cn-target-enemy-level" :value="baseline.targetEnemyPreset.level" @change="selectEnemyLevel($event.target.value)">
                <option v-for="level in enemyLevels" :key="level" :value="level">{{ level }} 级</option>
              </select>
            </div>
            <CnLevelSliderInput
              :model-value="baseline.targetEnemyPreset.level"
              :allowed-values="enemyLevels"
              unit="级"
              input-test-id="cn-target-enemy-level-input"
              input-aria-label="敌人等级"
              slider-aria-label="敌人等级滑条"
              :presets="quickEnemyLevels.map(lv => ({ label: String(lv), value: lv }))"
              @update:model-value="selectEnemyLevel($event)"
            />
          </div>
        </template>
      </div>
      <p v-if="support.targetEnemyPreset" data-testid="cn-target-enemy-preview">
        生命、防御与初始韧性按选定配置包和等级结算。弹体沿用固定场景的角斗蜥碰撞参考。
        <template v-if="selectedRoom"> 深渊场景按所选敌人做单目标结算。</template>
        <template v-if="support.targetEnemyPreset.hpBars"> 血条 {{ support.targetEnemyPreset.hpBars.join(' / ') }}。</template>
      </p>
      <div class="fields">
        <label>目标生命<input type="number" min="1" data-testid="cn-reference-hp" :disabled="Boolean(baseline.targetEnemyPreset)" :value="support.targetEnemyPreset?.hpBars ? Math.trunc(support.targetEnemyPreset.totalHp) : support.targetEnemyPreset?.stats.maxHp ?? baseline.maxHp" @input="update('maxHp', $event.target.value)" /></label>
        <label>目标防御<input type="number" min="0" step="0.001" data-testid="cn-reference-defense" :disabled="Boolean(baseline.targetEnemyPreset)" :value="formatInputNumber(support.targetEnemyPreset?.stats.targetDefense ?? baseline.targetDefense, 3)" @input="update('targetDefense', $event.target.value)" /></label>
        <label>目标韧性<input type="number" min="1" data-testid="cn-reference-toughness" :disabled="Boolean(baseline.targetEnemyPreset)" :value="support.targetEnemyPreset?.stats.targetToughness ?? baseline.targetToughness ?? 10000" @input="update('targetToughness', $event.target.value)" /></label>
        <label>目标参考护盾
          <input type="number" min="0" step="1" data-testid="cn-reference-target-shield" :value="baseline.targetShieldValue ?? 0" @input="update('targetShieldValue', $event.target.value)" />
          <small>数值盾，0为无盾</small>
        </label>
        <div v-if="publicSource && !baseline.targetEnemyPreset && jointStrikeTargets.length" class="picker-field span-full">
          <div class="field-head">
            <span>合击点来源</span>
            <select class="cn-sr-only" data-testid="cn-reference-joint-strike-target" :value="baseline.targetJointStrikeEnemyId ?? ''" @change="update('targetJointStrikeEnemyId', $event.target.value)">
              <option value="">通用目标</option>
              <option v-for="target in jointStrikeTargets" :key="target.enemyId" :value="target.enemyId">{{ target.name }}</option>
            </select>
          </div>
          <div v-if="jointStrikeTargets.length <= 4" class="cn-seg-group" role="group" aria-label="合击点来源">
            <button type="button" class="cn-seg-pill" :class="{ active: !(baseline.targetJointStrikeEnemyId ?? '') }" @click="update('targetJointStrikeEnemyId', '')">通用目标</button>
            <button
              v-for="target in jointStrikeTargets"
              :key="target.enemyId"
              type="button"
              class="cn-seg-pill"
              :class="{ active: Number(baseline.targetJointStrikeEnemyId) === Number(target.enemyId) }"
              @click="update('targetJointStrikeEnemyId', target.enemyId)"
            >{{ target.name }}</button>
          </div>
          <CnDrawerPicker
            v-else
            :model-value="baseline.targetJointStrikeEnemyId ?? ''"
            :options="jointStrikeTargets.map(t => ({ value: t.enemyId, label: t.name, sublabel: `#${t.enemyId}` }))"
            placeholder="通用目标"
            empty-option-label="通用目标"
            clearable
            aria-label="合击点来源选择"
            @update:model-value="update('targetJointStrikeEnemyId', $event)"
          />
        </div>
      </div>
    </fieldset>
    <label class="check"><input type="checkbox" data-testid="cn-skill-timeline-enabled" :checked="(baseline.skillTimelineEnabled ?? 1) === 1" @change="update('skillTimelineEnabled', $event.target.checked ? 1 : 0)" />播放技能镜头（输入限制参考）</label>
    <div class="fields">
      <div class="picker-field span-full">
        <div class="field-head">
          <span>召唤物目标参考</span>
          <select class="cn-sr-only" data-testid="cn-npc-combat-frame" :value="baseline.npcCombatFrame ?? 1" @change="update('npcCombatFrame', $event.target.value)">
            <option :value="1">常规：到位、面向Boss</option>
            <option :value="0">严格点几何</option>
          </select>
        </div>
        <div class="cn-seg-group" role="group" aria-label="召唤物目标参考">
          <button type="button" class="cn-seg-pill" :class="{ active: (baseline.npcCombatFrame ?? 1) === 1 }" @click="update('npcCombatFrame', 1)">常规：到位、面向Boss</button>
          <button type="button" class="cn-seg-pill" :class="{ active: (baseline.npcCombatFrame ?? 1) === 0 }" @click="update('npcCombatFrame', 0)">严格点几何</button>
        </div>
      </div>
    </div>
    </template>
    <template v-if="section !== 'target'">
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
    <label class="check"><input type="checkbox" data-testid="cn-use-cultivation" :checked="Boolean(baseline.nativePanel)" @change="update('nativePanel', $event.target.checked ? 1 : 0)" />使用等级与星赐面板</label>
    <div v-if="firstPassiveAlwaysOn" class="check is-static" data-testid="cn-first-passive-always-on">第一被动常驻生效（第二被动统一未接）</div>
    <label v-else class="check"><input type="checkbox" data-testid="cn-first-passive-startup" :checked="baseline.firstPassiveStartup === 1" @change="update('firstPassiveStartup', $event.target.checked ? 1 : 0)" />开场第一被动</label>
    <div v-if="baseline.nativePanel" class="fields">
      <div class="picker-field span-full">
        <div class="field-head">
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
          :presets="[{ label: `上限 ${publicSource ? 100 : (talentRank?.levelLimit ?? 100)}`, value: publicSource ? 100 : (talentRank?.levelLimit ?? 100) }]"
          @update:model-value="update('characterLevel', $event)"
        />
      </div>
      <div class="picker-field span-full">
        <div class="field-head">
          <span>星赐阶段（临阶）</span>
          <small v-if="talentRank?.levelLimit != null">等级上限 {{ talentRank.levelLimit }}</small>
          <select class="cn-sr-only" data-testid="cn-talent-rank" :value="baseline.talentRank" @change="update('talentRank', $event.target.value)">
            <option v-for="rank in talentRanks" :key="rank.rank" :value="rank.rank">阶段{{ rank.rank }}{{ rank.levelLimit == null ? '' : ` · 等级上限${rank.levelLimit}` }}</option>
          </select>
        </div>
        <div class="cn-seg-group" role="group" aria-label="星赐阶段选择">
          <button
            v-for="rank in talentRanks"
            :key="rank.rank"
            type="button"
            class="cn-seg-pill"
            :class="{ active: Number(baseline.talentRank) === Number(rank.rank) }"
            :data-cn-tooltip="rank.levelLimit == null ? `阶段${rank.rank}` : `阶段${rank.rank} · 等级上限${rank.levelLimit}`"
            @click="update('talentRank', rank.rank)"
          >{{ rank.rank }}阶</button>
        </div>
      </div>
    </div>
    <fieldset v-if="baseline.nativePanel && support.cultivation" class="runes"><legend>当前阶段星赐节点（此前阶段按已完成计入）</legend>
      <label v-for="rune in support.cultivation.runeOptions" :key="rune.id" class="check">
        <template v-if="rune.count > 1">{{ rune.label }} · 已点亮数量
          <input type="number" min="0" :max="rune.count" :data-testid="`cn-talent-rune-count-${rune.id}`" :value="baseline.talentRunes?.filter(id=>id===rune.id).length ?? 0" @change="setRuneCount(rune.id, $event.target.value, rune.count)" /> / {{ rune.count }}
        </template>
        <template v-else><input type="checkbox" :data-testid="`cn-talent-rune-${rune.id}`" :checked="baseline.talentRunes?.includes(rune.id)" @change="toggleRune(rune.id, $event.target.checked)" />{{ rune.label }}</template>
      </label>
    </fieldset>
    <p v-if="support.cultivation" data-testid="cn-cultivation-preview">培养攻击 {{ support.cultivation.attack }} · 防御 {{ support.cultivation.defense }} · 超限强度 {{ support.cultivation.mastery }} · 削韧基础 {{ support.cultivation.breakValue }}；技能实际等级 {{ skillSlots.map(slot => `${slot.label}${support.cultivation.levels[slot.skillId]}级`).join('／') }}</p>
    <CnPlanningLoadoutPanel v-if="baseline.nativePanel" :character-id="support.characterId??101010" :baseline="baseline" :catalog="loadoutCatalog" :selection="support.cultivation?.panel.loadout??null" :load-error="loadoutError" @update-baseline="emit('update-baseline',$event)" @load-catalog="emit('load-catalog')" />
    <section v-if="baseline.nativePanel" class="cn-auto-skills-box" data-testid="cn-auto-skill-levels">
      <div class="field-head"><span>当前技能等级（由临阶与星赐自动计算）</span></div>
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
      <label class="check"><input type="checkbox" data-testid="cn-use-individual-skill-levels" :checked="Boolean(support.skillPlan?.independent)" @change="toggleIndependent($event.target.checked)" />分别设置各技能基础等级</label>
      <div v-if="support.skillPlan?.independent" class="fields" data-testid="cn-individual-skill-levels">
        <div v-for="slot in skillSlots" :key="slot.skillId" class="picker-field">
          <div class="field-head">
            <span>{{ slot.label }}基础等级</span>
            <small>实际 {{ support.skillPlan.levels[slot.skillId] }}级</small>
            <select class="cn-sr-only" :data-testid="`cn-skill-base-level-${slot.skillId}`" :value="baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel" @change="updateSkill(slot.skillId,$event.target.value)">
              <option v-for="level in support.skillPlan.optionsBySkill[slot.skillId]" :key="level" :value="level">{{ level }}级</option>
            </select>
          </div>
          <div class="cn-stepper-inline">
            <button type="button" class="cn-step-btn" :disabled="(baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel) <= (support.skillPlan.optionsBySkill[slot.skillId]?.[0] ?? 1)" @click="stepSkill(slot.skillId, -1)">−</button>
            <span class="cn-step-val">Lv.{{ baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel }}</span>
            <button type="button" class="cn-step-btn" :disabled="(baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel) >= (support.skillPlan.optionsBySkill[slot.skillId]?.at(-1) ?? 10)" @click="stepSkill(slot.skillId, 1)">+</button>
          </div>
        </div>
      </div>
    </template>
    <div class="fields">
      <div class="picker-field span-full">
        <div class="field-head">
          <span>定弦</span>
          <select class="cn-sr-only" data-testid="cn-grade" :value="baseline.grade ?? 0" @change="update('grade', $event.target.value)">
            <option :value="0">零弦</option><option :value="1">一弦</option><option :value="2">二弦</option><option :value="3">三弦</option><option :value="4">四弦</option><option :value="5">五弦</option><option :value="6">六弦</option>
          </select>
        </div>
        <div class="cn-seg-group" role="group" aria-label="定弦选择">
          <button v-for="g in 7" :key="`calc-g-${g-1}`" type="button" class="cn-seg-pill" :class="{ active: (baseline.grade ?? 0) === g - 1 }" @click="update('grade', g - 1)">{{ g - 1 }}弦</button>
        </div>
      </div>
      <label>参考攻击力<input type="number" min="1" data-testid="cn-reference-attack" :disabled="Boolean(baseline.nativePanel)" :value="baseline.attack" @input="update('attack', $event.target.value)" /></label>
      <label v-if="support.genericCharacter">参考防御力<input type="number" min="0" data-testid="cn-reference-actor-defense" :disabled="Boolean(baseline.nativePanel)" :value="baseline.actorDefense" @input="update('actorDefense', $event.target.value)" /></label>
      <label v-if="support.genericCharacter">参考自身生命上限<input type="number" min="1" data-testid="cn-reference-actor-hp" :disabled="Boolean(baseline.nativePanel)" :value="baseline.actorMaxHp ?? 10000" @input="update('actorMaxHp', $event.target.value)" /><small v-if="baseline.nativePanel">自身生命按当前培养计算</small></label>
      <label>初始自身生命（%）<input type="number" min="1" max="100" step="1" data-testid="cn-initial-hp-percent" :value="baseline.actorInitialHpPercent ?? 100" @input="update('actorInitialHpPercent', $event.target.value)" /><small>固定 Boss 不攻击；治疗与血量条件从此状态开始</small></label>
      <label>初始能量<input type="number" min="0" max="100" data-testid="cn-reference-energy" :value="baseline.initialEnergy ?? 0" @input="update('initialEnergy', $event.target.value)" /></label>
      <div class="picker-field span-full">
        <div class="field-head"><span>普通暴击</span></div>
        <CnCritModeControl
          compact
          :model-value="baseline.ordinaryCritical ?? 0"
          :seed="baseline.ordinaryCriticalSeed ?? 12345"
          @update:model-value="update('ordinaryCritical', $event)"
          @update:seed="update('ordinaryCriticalSeed', $event)"
        />
      </div>
      <div v-if="!baseline.nativePanel && !support.skillPlan?.independent" class="picker-field span-full">
        <div class="field-head">
          <span>统一技能等级</span>
          <select class="cn-sr-only" data-testid="cn-reference-skill-level" :value="baseline.skillLevel" @change="update('skillLevel', $event.target.value)">
            <option v-for="level in support.skillLevels" :key="level" :value="level">{{ level }}级</option>
          </select>
        </div>
        <div class="cn-stepper-inline">
          <button type="button" class="cn-step-btn" :disabled="Number(baseline.skillLevel) <= (support.skillLevels?.[0] ?? 1)" @click="stepUnifiedSkill(-1)">−</button>
          <span class="cn-step-val">Lv.{{ baseline.skillLevel }}</span>
          <button type="button" class="cn-step-btn" :disabled="Number(baseline.skillLevel) >= (support.skillLevels?.at(-1) ?? 10)" @click="stepUnifiedSkill(1)">+</button>
        </div>
      </div>
    </div>
    </template>
    <ul v-if="support.issues.length" data-testid="cn-planning-calculation-gaps"><li v-for="issue in support.issues" :key="issue">{{ issue }}</li></ul>
    <button v-if="section === 'all'" type="button" data-testid="cn-planning-calculate" :disabled="!support.supported || running" @click="$emit('calculate')">{{ running ? '正在计算' : '计算支持子集并查看报告' }}</button>
  </section>
</template>
<script setup>
import {computed,ref} from 'vue';
import {CN_PLANNING_TALENT_RANKS} from '../../domain/cnPlanningCultivation';
import {CN_PLANNING_SKILL_LEVEL_SLOTS} from '../../domain/cnPlanningSkillLevels';
import {getCnJointStrikeTargetSource} from '../../data/cnPlanningSourceData';
import {getCnAbyssRooms,getCnEnemyPresets,getCnEnemyPresetLevels} from '../../data/cnEnemyPresets';
import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_SOURCE_ID} from '../../simulation/compiler/cnSourceSnapshot';
import { resolveCnHeroFavorabilityBonus } from '../../domain/cnPanelCultivation';
import { formatInputNumber, formatStat } from './cnDisplayFormat';
import { formatCnAbyssEnvironmentSummary } from './cnCoreBuffPresentation';
import CnCritModeControl from './CnCritModeControl.vue';
import CnDrawerPicker from './CnDrawerPicker.vue';
import CnLevelSliderInput from './CnLevelSliderInput.vue';
import CnPlanningLoadoutPanel from './CnPlanningLoadoutPanel.vue';
const props=defineProps({ baseline: { type: Object, required: true }, support: { type: Object, required: true }, running: Boolean, publicSource: Boolean, cultivationLocked: Boolean,
  section: { type: String, default: 'all' }, sourceSnapshotId: { type: String, default: CN_PUBLIC_BETA_SOURCE_ID },
  loadoutCatalog:{type:Object,default:null},loadoutError:{type:String,default:''} });
const firstPassiveAlwaysOn=computed(()=>props.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID);
const emit = defineEmits(['update-baseline', 'calculate','load-catalog']);
const heroFavorability = computed(() => resolveCnHeroFavorabilityBonus({
  characterId: props.support.characterId,
  level: props.baseline.heroFavorabilityLevel,
}));
const heroFavorabilitySummary = computed(() => heroFavorability.value.displayRows
  .map(row => `${row.name} +${formatStat(row.value)}`)
  .join(' · '));

const jointStrikeTargets=computed(()=>getCnJointStrikeTargetSource(props.sourceSnapshotId)?.targets??[]);
const enemyPresets=computed(()=>getCnEnemyPresets(props.sourceSnapshotId));
const abyssRooms=computed(()=>getCnAbyssRooms(props.sourceSnapshotId));
const enemyNames=computed(()=>new Map(enemyPresets.value.map(enemy=>[enemy.id,enemy.name])));
const selectedRoom=computed(()=>abyssRooms.value.find(room=>room.id===props.baseline.targetEnemyPreset?.abyssRoomId));
const selectableAbyssEnvironments=computed(()=>selectedRoom.value?.selectableEnvironments??[]);
const selectedAbyssBuffId=computed(()=>{
  const raw=props.baseline.targetEnemyPreset?.selectedAbyssBuffId;
  if(raw==null||raw==='')return null;
  const num=Number(raw);
  if(!Number.isSafeInteger(num))return null;
  return selectableAbyssEnvironments.value.some(env=>Number(env.id)===num)?num:null;
});
const selectedAbyssEnvironment=computed(()=>
  selectedAbyssBuffId.value==null
    ? null
    : selectableAbyssEnvironments.value.find(env=>Number(env.id)===selectedAbyssBuffId.value)??null
);
const roomTargets=room=>room.waves.flatMap((wave,index)=>wave.enemies.map(({enemyId,packId})=>({
  enemyId,packId,spawnObjectId:wave.spawnObjectId,wave:index+1,
})));
const selectedRoomTargetIndex=computed(()=>{
  if(!selectedRoom.value)return -1;
  const preset=props.baseline.targetEnemyPreset;
  return roomTargets(selectedRoom.value).findIndex(target=>target.enemyId===preset.enemyId&&target.packId===preset.packId&&
    (preset.spawnObjectId==null||target.spawnObjectId===preset.spawnObjectId));
});
const unavailableReason={'missing-pack':'缺配置包','missing-attributes':'缺属性表'};
const enemyFilter=ref('');
const selectedEnemy=computed(()=>enemyPresets.value.find(enemy=>enemy.id===props.baseline.targetEnemyPreset?.enemyId));
const filteredEnemies=computed(()=>{
  const query=enemyFilter.value.trim();
  if(!query)return enemyPresets.value;
  return enemyPresets.value.filter(enemy=>enemy===selectedEnemy.value||enemy.name.includes(query)||String(enemy.id).includes(query));
});
const levelsFor=(enemyId,packId)=>getCnEnemyPresetLevels(props.sourceSnapshotId,enemyId,packId);
const enemyLevels=computed(()=>levelsFor(selectedEnemy.value?.id,props.baseline.targetEnemyPreset?.packId));
const updateEnemyPreset=value=>emit('update-baseline',{key:'targetEnemyPreset',value});
function setRoomTarget(room,index){
  const {enemyId,packId,spawnObjectId}=roomTargets(room)[index];
  const prevBuffId=props.baseline.targetEnemyPreset?.selectedAbyssBuffId;
  const keepBuffId=prevBuffId!=null&&Array.isArray(room.selectableEnvironments)&&
    room.selectableEnvironments.some(env=>Number(env.id)===Number(prevBuffId))
    ? Number(prevBuffId)
    : null;
  updateEnemyPreset({
    enemyId,
    packId,
    spawnObjectId,
    level:room.level,
    abyssRoomId:room.id,
    ...(keepBuffId!=null?{selectedAbyssBuffId:keepBuffId}:{}),
  });
}
function selectAbyssBuff(rawValue){
  const preset=props.baseline.targetEnemyPreset;
  if(!preset||!selectedRoom.value)return;
  const nextId=rawValue===''||rawValue==null?null:Number(rawValue);
  const validId=nextId!=null&&Number.isSafeInteger(nextId)&&
    selectableAbyssEnvironments.value.some(env=>Number(env.id)===nextId)
    ? nextId
    : null;
  const nextPreset={...preset};
  if(validId!=null){
    nextPreset.selectedAbyssBuffId=validId;
  }else{
    delete nextPreset.selectedAbyssBuffId;
  }
  updateEnemyPreset(nextPreset);
}
function selectRoom(value){
  const room=abyssRooms.value.find(row=>row.id===Number(value));
  if(room)setRoomTarget(room,0);
  else if(selectedRoom.value){
    const {enemyId,packId,level}=props.baseline.targetEnemyPreset;
    updateEnemyPreset({enemyId,packId,level});
  }
}
function setEnemyPack(enemyId,packId){
  const levels=levelsFor(enemyId,packId);
  if(!levels.length)return;
  const previous=props.baseline.targetEnemyPreset?.level??50;
  updateEnemyPreset({enemyId,packId,level:levels.includes(previous)?previous:levels[0]});
}
function selectEnemy(value){
  enemyFilter.value='';
  if(value===''){updateEnemyPreset(null);return;}
  const enemy=enemyPresets.value.find(row=>row.id===Number(value));
  if(enemy?.configurations.length)setEnemyPack(enemy.id,enemy.configurations[0].packId);
}
function selectEnemyPack(value){
  setEnemyPack(selectedEnemy.value.id,Number(value));
}
function selectEnemyLevel(value){
  updateEnemyPreset({...props.baseline.targetEnemyPreset,level:Number(value)});
}
const skillSlots=computed(()=>props.support.skillPlan?.slots??CN_PLANNING_SKILL_LEVEL_SLOTS);
const talentRanks=computed(()=>props.support.talentRanks??CN_PLANNING_TALENT_RANKS);
const talentRank=computed(()=>talentRanks.value.find(rank=>rank.rank===props.baseline.talentRank));
const normalizeNativeBaseSkillLevels = () => {
  if (Number(props.baseline.skillLevel) !== 1) emit('update-baseline', { key: 'skillLevel', value: 1 });
  if (props.baseline.skillBaseLevels && Object.keys(props.baseline.skillBaseLevels).length > 0) {
    emit('update-baseline', { key: 'skillBaseLevels', value: {} });
  }
};
const update = (key, value) => {
  const numVal = value === '' ? null : Number(value);
  emit('update-baseline', { key, value: numVal });
  if ((key === 'nativePanel' && Number(numVal) === 1) || (key === 'talentRank' && props.baseline.nativePanel)) {
    normalizeNativeBaseSkillLevels();
  }
};
const toggleIndependent=enabled=>emit('update-baseline',{key:'skillBaseLevels',value:enabled?
  Object.fromEntries(skillSlots.value.map(s=>[s.skillId,props.baseline.skillBaseLevels?.[s.skillId]??props.baseline.skillLevel])):{}});
const updateSkill=(id,value)=>emit('update-baseline',{key:'skillBaseLevels',value:{...(props.baseline.skillBaseLevels??{}),[id]:Number(value)}});
const toggleRune=(id,enabled)=>{
  emit('update-baseline',{key:'talentRunes',value:enabled?
    [...(props.baseline.talentRunes??[]),id]:(props.baseline.talentRunes??[]).filter(n=>n!==id)});
  if (props.baseline.nativePanel) normalizeNativeBaseSkillLevels();
};
const setRuneCount=(id,raw,maximum)=>{
  const count=Number(raw);if(!Number.isSafeInteger(count)||count<0||count>maximum)return;
  emit('update-baseline',{key:'talentRunes',value:[...(props.baseline.talentRunes??[]).filter(value=>value!==id),...Array(count).fill(id)]});
  if (props.baseline.nativePanel) normalizeNativeBaseSkillLevels();
};
function abyssModeLabel(room) {
  if (room?.seasonLabel) return `汐变圜影 · ${room.seasonLabel}`;
  const name = String(room?.name ?? '');
  if (name.includes('汐变')) return '汐变圜影';
  if (name.includes('恒溯')) return '恒溯圜影';
  if (name.includes('塑流')) return '塑流圜影';
  return Number(room?.floorId) >= 20000 ? '恒溯圜影' : '塑流圜影';
}
const abyssRoomCategories = computed(() => {
  const seen = [];
  for (const room of abyssRooms.value) {
    const mode = abyssModeLabel(room);
    if (!seen.includes(mode)) seen.push(mode);
  }
  return seen;
});
function abyssRoomEnemySummary(room) {
  const names = [];
  for (const wave of room?.waves ?? []) {
    for (const enemy of wave?.enemies ?? []) {
      const label = enemyNames.value.get(enemy.enemyId) ?? String(enemy.enemyId);
      if (!names.includes(label)) names.push(label);
    }
  }
  return names;
}
const abyssRoomPickerOptions = computed(() =>
  abyssRooms.value.map(room => {
    const isSel = Number(selectedRoom.value?.id) === Number(room.id);
    const mode = abyssModeLabel(room);
    const enemyList = abyssRoomEnemySummary(room);
    const enemyText = enemyList.slice(-2).join(' / ');
    const metaParts = [
      enemyText,
      `#${room.id}`,
      room.environment?.name || room.seasonWindow || '',
      `Lv.${room.level}`,
    ].filter(Boolean);
    return {
      value: room.id,
      label: `${room.name}${room.halfLabel ? ` · ${room.halfLabel}` : ''}`,
      sublabel: metaParts.join(' · '),
      category: mode,
      badge: `Lv.${room.level}`,
      recommended: isSel,
      recommendedTag: isSel ? '当前' : '',
      recommendedTone: 'focus',
      sortRank: isSel ? 0 : 1,
      keywords: [String(room.id), room.environment?.name ?? '', room.halfLabel ?? '', room.seasonWindow ?? '', mode, ...enemyList],
    };
  })
);
const selectedRoomTargetOptions = computed(() => {
  if (!selectedRoom.value) return [];
  return roomTargets(selectedRoom.value).map((target, index) => ({
    value: index,
    label: `${enemyNames.value.get(target.enemyId) ?? target.enemyId}`,
    sublabel: `第 ${target.wave} 波 · #${target.enemyId}`,
  }));
});
const enemyPickerOptions = computed(() => {
  const activeId = props.baseline.targetEnemyPreset?.enemyId;
  return enemyPresets.value.map(enemy => {
    const disabled = !enemy.configurations.length;
    const isSel = Number(activeId) === Number(enemy.id);
    return {
      value: enemy.id,
      label: enemy.name,
      sublabel: `#${enemy.id}${enemy.unavailable ? ` · ${unavailableReason[enemy.unavailable] ?? enemy.unavailable}` : ''}`,
      category: disabled ? '待补数据' : '可用敌人',
      badge: disabled ? (unavailableReason[enemy.unavailable] ?? '待补') : `${enemy.configurations.length}包`,
      disabled,
      recommended: isSel,
      recommendedTag: isSel ? '当前' : '',
      recommendedTone: 'focus',
      sortRank: isSel ? 0 : (disabled ? 2 : 1),
      keywords: [String(enemy.id)],
    };
  });
});
const quickEnemyLevels = computed(() => {
  const lvs = enemyLevels.value;
  if (!lvs.length) return [];
  const wanted = [lvs[0], 50, 70, 80, 90, lvs.at(-1)].filter(lv => lvs.includes(lv));
  return [...new Set(wanted)].slice(0, 4);
});
function stepEnemyLevel(delta) {
  const lvs = enemyLevels.value;
  if (!lvs.length) return;
  const cur = Number(props.baseline.targetEnemyPreset?.level);
  const idx = lvs.indexOf(cur);
  const next = idx >= 0 ? lvs[Math.max(0, Math.min(lvs.length - 1, idx + delta))] : lvs[0];
  selectEnemyLevel(next);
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
</script>
<style scoped>
.cn-planning-calculation { grid-column: 1 / -1; border: 1px solid var(--line-strong); padding: 14px; border-radius: var(--r-card); background: var(--surface); color: var(--ink); font-family: var(--f-sans); }
h3 { margin: 0; font-family: var(--f-display); color: var(--ink); } p, li { font-size: 13px; line-height: 1.6; color: var(--body); }
.fields { display: flex; flex-wrap: wrap; gap: 12px; } label { display: flex; flex-direction: column; gap: 6px; color: var(--body); font-size: 12px; }
input, select { width: 160px; padding: 6px 8px; color: var(--ink); background: var(--surface); border: 1px solid var(--line-field); border-radius: var(--r-btn); font-family: var(--f-sans); font-variant-numeric: tabular-nums; }
input:disabled, select:disabled { opacity: 0.65; background: var(--panel); }
button { margin-top: 12px; padding: 8px 12px; background: var(--accent); border: 1px solid var(--accent); border-radius: var(--r-btn); color: var(--on-accent); cursor: pointer; }
button:disabled { opacity: .55; cursor: default; }
.check { display: flex; flex-direction: row; align-items: center; gap: 7px; font-size: 13px; margin: 10px 0; color: var(--ink); }
.check input { width: auto; accent-color: var(--focus); } .runes { border: 1px solid var(--line); border-radius: var(--r-card); margin: 12px 0; padding: 8px 12px; background: var(--panel); }
.target-settings { border: 1px solid var(--line); border-radius: var(--r-card); margin: 12px 0; padding: 10px 12px; min-width: 0; background: var(--panel); }
.target-settings legend, .runes legend { font-size: 12px; font-weight: 600; color: var(--ink); padding: 0 4px; }
.target-settings .fields + .fields { margin-top: 10px; }
.target-settings label { min-width: 0; }
.target-settings input, .target-settings select { max-width: 100%; }
.in-inspector { border: 0; padding: 0; min-width: 0; background: transparent; }
.in-inspector .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.in-inspector .fields label { min-width: 0; font-size: 12px; }
.in-inspector .fields input, .in-inspector .fields select { width: 100%; min-width: 0; }
.in-inspector .target-settings { margin: 0; }
.in-inspector > .check:first-child { margin-top: 0; }
.cn-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.target-picker-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.picker-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; font-size: 12px; color: var(--body); }
.picker-field.span-full { grid-column: 1 / -1; }
.field-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; position: relative; }
.field-head small { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
.cn-seg-group { display: flex; flex-wrap: wrap; gap: 4px; }
.cn-seg-pill { margin-top: 0; flex: 1 1 auto; min-width: 40px; padding: 4px 8px; border: 1px solid var(--line-strong); border-radius: var(--r-btn); background: var(--surface); color: var(--body); font-size: 11px; font-variant-numeric: tabular-nums; cursor: pointer; }
.cn-seg-pill:hover { background: var(--wash); color: var(--ink); }
.cn-seg-pill.active { background: var(--sel); border-color: var(--sel); color: var(--on-sel); font-weight: 700; }
.cn-stepper-inline { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.cn-step-btn { margin-top: 0; width: 26px; height: 26px; padding: 0; border: 1px solid var(--line-strong); border-radius: var(--r-btn); background: var(--surface); color: var(--ink); font-size: 14px; line-height: 1; cursor: pointer; }
.cn-step-btn:hover:not(:disabled) { background: var(--wash); border-color: var(--focus); }
.cn-step-val { min-width: 44px; text-align: center; font-family: var(--f-mono); font-size: 12px; font-weight: 600; color: var(--ink); font-variant-numeric: tabular-nums; }
.cn-step-presets { display: inline-flex; gap: 3px; margin-left: auto; }
.cn-preset-chip { margin-top: 0; padding: 2px 6px; border: 1px solid var(--line); border-radius: var(--r-btn); background: var(--surface); color: var(--body); font-size: 11px; font-variant-numeric: tabular-nums; cursor: pointer; }
.cn-preset-chip.active { background: var(--sel); border-color: var(--sel); color: var(--on-sel); font-weight: 600; }
.cn-auto-skills-box { display: grid; gap: 6px; margin: 8px 0; }
.cn-auto-skills-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.cn-auto-skill-card { display: grid; gap: 3px; padding: 6px 8px; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--panel); }
.cn-auto-skill-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12px; color: var(--ink); }
.cn-auto-skill-lv { font-family: var(--f-mono); font-weight: 700; color: var(--focus); font-variant-numeric: tabular-nums; }
.cn-auto-skill-card small { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }

.cn-hero-favorability {
  display: grid;
  gap: 5px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  color: var(--ink);
}
.cn-hero-favorability small { color: var(--muted); }
.cn-abyss-buff-field,
.cn-abyss-permanent-env {
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
}
.cn-abyss-env-desc {
  margin: 2px 0 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--body);
}
.cn-abyss-env-desc strong {
  color: var(--ink);
  font-weight: 600;
}
</style>
