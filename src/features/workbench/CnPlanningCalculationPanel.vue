<template>
  <section class="cn-planning-calculation" :class="{ 'in-inspector': section !== 'all' }" data-testid="cn-planning-calculation">
    <h3 v-if="section === 'all'">支持子集参考计算</h3>
    <p v-if="section === 'all'">静止单目标默认命中。可选手填参考面板或当前客户端的等级与星赋面板。</p>
    <p v-if="section === 'all' && support.genericCharacter" data-testid="cn-character-integration-note">{{ support.scope }}</p>
    <details v-if="section === 'all' && !publicSource && !support.genericCharacter"><summary>计算范围与参考条件</summary>
    <p>也可从普通重击起手；默认近身及两枚弹体命中时，零弦每次获得35点资源，一弦获得56点，达到来源阈值时自动触发爆发并获得结缘。爆发后按实际窗口继续输入，再次满资源会自动触发爆发。采用站立、无额外控制的参考场景。</p>
    <p>E／Q与普攻、重击现可按来源窗口连续混排，核心区分连续桥接、直接派生与恢复输入许可，再选择真实技能和形态。Q起手需初始能量100；轴中获得的能量由核心连续结算。站立、无额外控制、20ms网格参考，移动和完整长循环仍待验收。</p>
    <p>前闪／后闪按有方向／无方向的地面点按参考选择。闪避中按普攻会选择闪避攻击，主技能停止后恢复普通起手；两种闪避共用连续使用限制，次数与冷却记录在报告中。初始按已闲置可用处理，无来袭、完美闪避、魔女时间、长按冲刺及空中派生尚未接入。</p>
    <p>普通五段、结缘增强普攻与重击使用真实续接窗口。A3采用固定球形目标接触参考，A4父弹默认接触；A5尾段保留创建时属性和自身时钟，获风按无额外免疫准入。主技能按来源配置帧数停止，随后可待机再次释放；使用20ms网格和显式实体顺序的共享参考调度。</p>
    <p>目前支持小玉单角色，默认不暴击参考。手填面板采用50级、削韧基础375；等级与星赋面板按当前客户端来源计算属性及技能加级，开放零至六弦。可统一或分别配置各技能基础等级，星赋按各自槽位加级，最终等级逐项核对来源上限。定弦静态属性按已解锁条目累计，六弦初始元素按来源声明预载，服务端模块及初始回执尚未对照；四弦结缘回能使用静止、不变速参考时钟。目标韧性可调整，默认10000；含终结技时初始能量须为100，参考轴短于40秒。装备静态属性已接入；灵子、品阶及四件套的未支持触发效果会明确阻止计算。</p>
    <p>未开启切人状态计算时，入场技作为首个动作并显式假定前置满足；开启后可安排切出及再次入场，核心检查主控、冷却、能量与离场完成状态。二弦的四层攻击Buff与额外风印记持续参与后续结算，已创建的独立尾击保留自身时钟。外部队员动作与完整队伍尚未计算。</p>
    <p>技能镜头使用按来源指令即时接管的逻辑参考；镜头期间仍需通过来源输入屏蔽检查。可切换为跳过技能镜头，比较两种设置下的输入时点。实际镜头异步加载与接管时点尚未实测。</p>
    <p>战技或终结技后的重击由真实窗口派生普通或增强特殊重击，结缘获得的风继续参与结算。初始风为空，自身注入按无额外免疫的参考场景准入；资源监听使用不变速参考时钟，完整长循环仍待验收。</p>
    <p>E来源基础冷却16000ms。单技能参考窗口用于观察完整效果；混排会在实际许可时点截断前一主动作，已创建的独立尾击保留。编辑块宽度不代表占轴，结果保留未处理指令，完整角色与实战DPS仍未验收。</p>
    </details>
    <template v-if="section !== 'build'">
    <fieldset class="target-settings">
      <legend>{{ section === 'all' ? '敌人配置' : '目标属性' }}</legend>
      <div v-if="publicSource" class="fields">
        <label>战斗场景
          <select data-testid="cn-target-abyss-room" :value="selectedRoom?.id ?? ''" @change="selectRoom($event.target.value)">
            <option value="">常规目标</option>
            <option v-for="room in abyssRooms" :key="room.id" :value="room.id">{{ room.name }} · {{ room.id }} · {{ room.environment.name }}</option>
          </select>
        </label>
        <label v-if="selectedRoom">深渊目标
          <select data-testid="cn-target-abyss-enemy" :value="selectedRoomTargetIndex" @change="setRoomTarget(selectedRoom, Number($event.target.value))">
            <option v-for="(target, index) in roomTargets(selectedRoom)" :key="index" :value="index">
              {{ enemyNames.get(target.enemyId) }} · 第 {{ target.wave }} 波
            </option>
          </select>
        </label>
        <template v-else>
        <label>查找敌人
          <input v-model="enemyFilter" type="search" placeholder="名称或 ID" data-testid="cn-target-enemy-filter" />
        </label>
        <label>公测敌人
          <select data-testid="cn-target-enemy" :value="baseline.targetEnemyPreset?.enemyId ?? ''" @change="selectEnemy($event.target.value)">
            <option value="">手填目标</option>
            <option v-for="enemy in filteredEnemies" :key="enemy.id" :value="enemy.id" :disabled="!enemy.configurations.length">
              {{ enemy.name }} · {{ enemy.id }}{{ enemy.unavailable ? ' · ' + unavailableReason[enemy.unavailable] : '' }}
            </option>
          </select>
        </label>
        <label v-if="selectedEnemy?.configurations.length">配置包
          <select data-testid="cn-target-enemy-pack" :value="baseline.targetEnemyPreset.packId" @change="selectEnemyPack($event.target.value)">
            <option v-for="pack in selectedEnemy.configurations" :key="pack.packId" :value="pack.packId">
              {{ pack.packId }} · 成长模板 {{ pack.templateType }}
            </option>
          </select>
        </label>
        <label v-if="enemyLevels.length">敌人等级
          <select data-testid="cn-target-enemy-level" :value="baseline.targetEnemyPreset.level" @change="selectEnemyLevel($event.target.value)">
            <option v-for="level in enemyLevels" :key="level" :value="level">{{ level }} 级</option>
          </select>
        </label>
        </template>
      </div>
      <p v-if="support.targetEnemyPreset" data-testid="cn-target-enemy-preview">
        生命、防御与初始韧性按选定配置包和等级结算。弹体沿用固定场景的角斗蜥碰撞参考。
        <template v-if="selectedRoom"> 深渊场景按所选敌人做单目标结算。</template>
        <template v-if="support.targetEnemyPreset.hpBars"> 血条 {{ support.targetEnemyPreset.hpBars.join(' / ') }}。</template>
      </p>
      <div class="fields">
        <label>目标生命<input type="number" min="1" data-testid="cn-reference-hp" :disabled="Boolean(baseline.targetEnemyPreset)" :value="support.targetEnemyPreset?.hpBars ? Math.trunc(support.targetEnemyPreset.totalHp) : support.targetEnemyPreset?.stats.maxHp ?? baseline.maxHp" @input="update('maxHp', $event.target.value)" /></label>
        <label>目标防御<input type="number" min="0" data-testid="cn-reference-defense" :disabled="Boolean(baseline.targetEnemyPreset)" :value="support.targetEnemyPreset?.stats.targetDefense ?? baseline.targetDefense" @input="update('targetDefense', $event.target.value)" /></label>
        <label>目标韧性<input type="number" min="1" data-testid="cn-reference-toughness" :disabled="Boolean(baseline.targetEnemyPreset)" :value="support.targetEnemyPreset?.stats.targetToughness ?? baseline.targetToughness ?? 10000" @input="update('targetToughness', $event.target.value)" /></label>
        <label>目标参考护盾
          <input type="number" min="0" step="1" data-testid="cn-reference-target-shield" :value="baseline.targetShieldValue ?? 0" @input="update('targetShieldValue', $event.target.value)" />
          <small>数值盾，0为无盾</small>
        </label>
        <label v-if="publicSource && !baseline.targetEnemyPreset && jointStrikeTargets.length">合击点来源
          <select data-testid="cn-reference-joint-strike-target" :value="baseline.targetJointStrikeEnemyId ?? ''" @change="update('targetJointStrikeEnemyId', $event.target.value)">
            <option value="">通用目标</option>
            <option v-for="target in jointStrikeTargets" :key="target.enemyId" :value="target.enemyId">{{ target.name }}</option>
          </select>
        </label>
      </div>
    </fieldset>
    <label class="check"><input type="checkbox" data-testid="cn-skill-timeline-enabled" :checked="(baseline.skillTimelineEnabled ?? 1) === 1" @change="update('skillTimelineEnabled', $event.target.checked ? 1 : 0)" />播放技能镜头（输入限制参考）</label>
    <div class="fields"><label>召唤物目标参考<select data-testid="cn-npc-combat-frame" :value="baseline.npcCombatFrame ?? 1" @change="update('npcCombatFrame', $event.target.value)"><option :value="1">常规：到位、面向Boss</option><option :value="0">严格点几何</option></select></label></div>
    </template>
    <template v-if="section !== 'target'">
    <label class="check"><input type="checkbox" data-testid="cn-use-cultivation" :checked="Boolean(baseline.nativePanel)" @change="update('nativePanel', $event.target.checked ? 1 : 0)" />使用等级与星赋面板</label>
    <label class="check"><input type="checkbox" data-testid="cn-first-passive-startup" :checked="baseline.firstPassiveStartup === 1" @change="update('firstPassiveStartup', $event.target.checked ? 1 : 0)" />开场第一被动</label>
    <div v-if="baseline.nativePanel" class="fields">
      <label>角色等级<input type="number" min="1" :max="talentRank?.levelLimit ?? 100" data-testid="cn-character-level" :value="baseline.characterLevel" @input="update('characterLevel', $event.target.value)" /></label>
      <label>星赋阶段<select data-testid="cn-talent-rank" :value="baseline.talentRank" @change="update('talentRank', $event.target.value)"><option v-for="rank in talentRanks" :key="rank.rank" :value="rank.rank">阶段{{ rank.rank }}{{ rank.levelLimit == null ? '' : ` · 等级上限${rank.levelLimit}` }}</option></select></label>
    </div>
    <fieldset v-if="baseline.nativePanel && support.cultivation" class="runes"><legend>当前阶段已点亮节点（此前阶段按已完成计入）</legend>
      <label v-for="rune in support.cultivation.runeOptions" :key="rune.id" class="check">
        <template v-if="rune.count > 1">{{ rune.label }} · 已点亮数量
          <input type="number" min="0" :max="rune.count" :data-testid="`cn-talent-rune-count-${rune.id}`" :value="baseline.talentRunes?.filter(id=>id===rune.id).length ?? 0" @change="setRuneCount(rune.id, $event.target.value, rune.count)" /> / {{ rune.count }}
        </template>
        <template v-else><input type="checkbox" :data-testid="`cn-talent-rune-${rune.id}`" :checked="baseline.talentRunes?.includes(rune.id)" @change="toggleRune(rune.id, $event.target.checked)" />{{ rune.label }}</template>
      </label>
    </fieldset>
    <p v-if="support.cultivation" data-testid="cn-cultivation-preview">培养攻击 {{ support.cultivation.attack }} · 防御 {{ support.cultivation.defense }} · 精通 {{ support.cultivation.mastery }} · 削韧基础 {{ support.cultivation.breakValue }}；技能实际等级 {{ skillSlots.map(slot => `${slot.label}${support.cultivation.levels[slot.skillId]}级`).join('／') }}</p>
    <CnPlanningLoadoutPanel v-if="baseline.nativePanel" :character-id="support.characterId??101010" :baseline="baseline" :catalog="loadoutCatalog" :selection="support.cultivation?.panel.loadout??null" :load-error="loadoutError" @update-baseline="emit('update-baseline',$event)" @load-catalog="emit('load-catalog')" />
    <label class="check"><input type="checkbox" data-testid="cn-use-individual-skill-levels" :checked="Boolean(support.skillPlan?.independent)" @change="toggleIndependent($event.target.checked)" />分别设置各技能基础等级</label>
    <div v-if="support.skillPlan?.independent" class="fields" data-testid="cn-individual-skill-levels">
      <label v-for="slot in skillSlots" :key="slot.skillId">{{ slot.label }}基础等级
        <select :data-testid="`cn-skill-base-level-${slot.skillId}`" :value="baseline.skillBaseLevels?.[slot.skillId] ?? baseline.skillLevel" @change="updateSkill(slot.skillId,$event.target.value)">
          <option v-for="level in support.skillPlan.optionsBySkill[slot.skillId]" :key="level" :value="level">{{ level }}级</option>
        </select>
        <span>星赋 +{{ support.skillPlan.bonusesBySkill[slot.skillId] }} · 实际 {{ support.skillPlan.levels[slot.skillId] }}级</span>
      </label>
    </div>
    <div class="fields">
      <label>定弦<select data-testid="cn-grade" :value="baseline.grade ?? 0" @change="update('grade', $event.target.value)"><option :value="0">零弦</option><option :value="1">一弦</option><option :value="2">二弦</option><option :value="3">三弦</option><option :value="4">四弦</option><option :value="5">五弦</option><option :value="6">六弦</option></select></label>
      <label>参考攻击力<input type="number" min="1" data-testid="cn-reference-attack" :disabled="Boolean(baseline.nativePanel)" :value="baseline.attack" @input="update('attack', $event.target.value)" /></label>
      <label v-if="support.genericCharacter">参考防御力<input type="number" min="0" data-testid="cn-reference-actor-defense" :disabled="Boolean(baseline.nativePanel)" :value="baseline.actorDefense" @input="update('actorDefense', $event.target.value)" /></label>
      <label v-if="support.genericCharacter">参考自身生命上限<input type="number" min="1" data-testid="cn-reference-actor-hp" :disabled="Boolean(baseline.nativePanel)" :value="baseline.actorMaxHp ?? 10000" @input="update('actorMaxHp', $event.target.value)" /><small v-if="baseline.nativePanel">自身生命按当前培养计算</small></label>
      <label>初始自身生命（%）<input type="number" min="1" max="100" step="1" data-testid="cn-initial-hp-percent" :value="baseline.actorInitialHpPercent ?? 100" @input="update('actorInitialHpPercent', $event.target.value)" /><small>固定 Boss 不攻击；治疗与血量条件从此状态开始</small></label>
      <label>初始能量<input type="number" min="0" max="100" data-testid="cn-reference-energy" :value="baseline.initialEnergy ?? 0" @input="update('initialEnergy', $event.target.value)" /></label>
      <label>普通暴击<select data-testid="cn-ordinary-critical" :value="baseline.ordinaryCritical??0" @change="update('ordinaryCritical',$event.target.value)"><option :value="0">不暴击参考</option><option :value="1">来源属性 · 种子采样</option></select></label>
      <label v-if="baseline.ordinaryCritical===1">暴击参考种子<input type="number" min="0" max="4294967295" step="1" data-testid="cn-ordinary-critical-seed" :value="baseline.ordinaryCriticalSeed??12345" @input="update('ordinaryCriticalSeed',$event.target.value)" /><small>按种子与命中身份复现；未复原客户端随机序列</small></label>
      <label v-if="!support.skillPlan?.independent">{{ baseline.nativePanel ? '统一基础技能等级（星赋另加）' : '统一技能等级' }}<select data-testid="cn-reference-skill-level" :value="baseline.skillLevel" @change="update('skillLevel', $event.target.value)"><option v-for="level in support.skillLevels" :key="level" :value="level">{{ level }}级</option></select></label>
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
import {CN_PUBLIC_BETA_SOURCE_ID} from '../../simulation/compiler/cnSourceSnapshot';
import CnPlanningLoadoutPanel from './CnPlanningLoadoutPanel.vue';
const props=defineProps({ baseline: { type: Object, required: true }, support: { type: Object, required: true }, running: Boolean, publicSource: Boolean,
  section: { type: String, default: 'all' },
  loadoutCatalog:{type:Object,default:null},loadoutError:{type:String,default:''} });
const emit = defineEmits(['update-baseline', 'calculate','load-catalog']);
const jointStrikeTargets=getCnJointStrikeTargetSource(CN_PUBLIC_BETA_SOURCE_ID)?.targets??[];
const enemyPresets=getCnEnemyPresets(CN_PUBLIC_BETA_SOURCE_ID);
const abyssRooms=getCnAbyssRooms(CN_PUBLIC_BETA_SOURCE_ID);
const enemyNames=new Map(enemyPresets.map(enemy=>[enemy.id,enemy.name]));
const selectedRoom=computed(()=>abyssRooms.find(room=>room.id===props.baseline.targetEnemyPreset?.abyssRoomId));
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
const selectedEnemy=computed(()=>enemyPresets.find(enemy=>enemy.id===props.baseline.targetEnemyPreset?.enemyId));
const filteredEnemies=computed(()=>{
  const query=enemyFilter.value.trim();
  if(!query)return enemyPresets;
  return enemyPresets.filter(enemy=>enemy===selectedEnemy.value||enemy.name.includes(query)||String(enemy.id).includes(query));
});
const levelsFor=(enemyId,packId)=>getCnEnemyPresetLevels(CN_PUBLIC_BETA_SOURCE_ID,enemyId,packId);
const enemyLevels=computed(()=>levelsFor(selectedEnemy.value?.id,props.baseline.targetEnemyPreset?.packId));
const updateEnemyPreset=value=>emit('update-baseline',{key:'targetEnemyPreset',value});
function setRoomTarget(room,index){
  const {enemyId,packId,spawnObjectId}=roomTargets(room)[index];
  updateEnemyPreset({enemyId,packId,spawnObjectId,level:room.level,abyssRoomId:room.id});
}
function selectRoom(value){
  const room=abyssRooms.find(row=>row.id===Number(value));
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
  const enemy=enemyPresets.find(row=>row.id===Number(value));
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
const update = (key, value) => emit('update-baseline', { key, value: value === '' ? null : Number(value) });
const toggleIndependent=enabled=>emit('update-baseline',{key:'skillBaseLevels',value:enabled?
  Object.fromEntries(skillSlots.value.map(s=>[s.skillId,props.baseline.skillBaseLevels?.[s.skillId]??props.baseline.skillLevel])):{}});
const updateSkill=(id,value)=>emit('update-baseline',{key:'skillBaseLevels',value:{...(props.baseline.skillBaseLevels??{}),[id]:Number(value)}});
const toggleRune=(id,enabled)=>emit('update-baseline',{key:'talentRunes',value:enabled?
  [...(props.baseline.talentRunes??[]),id]:(props.baseline.talentRunes??[]).filter(n=>n!==id)});
const setRuneCount=(id,raw,maximum)=>{
  const count=Number(raw);if(!Number.isSafeInteger(count)||count<0||count>maximum)return;
  emit('update-baseline',{key:'talentRunes',value:[...(props.baseline.talentRunes??[]).filter(value=>value!==id),...Array(count).fill(id)]});
};
</script>
<style scoped>
.cn-planning-calculation { grid-column: 1 / -1; border: 1px solid #42505b; padding: 14px; border-radius: 8px; }
h3 { margin: 0; } p, li { font-size: 13px; line-height: 1.6; color: #b6c8d6; }
.fields { display: flex; flex-wrap: wrap; gap: 12px; } label { display: flex; flex-direction: column; gap: 6px; }
input, select { width: 160px; padding: 7px; color: #e7f0f6; background: #172127; border: 1px solid #54717b; border-radius: 4px; }
button { margin-top: 12px; padding: 8px 12px; background: #183d40; border: 1px solid #659792; border-radius: 4px; color: white; cursor: pointer; }
button:disabled { opacity: .55; cursor: default; }
.check { display: flex; flex-direction: row; align-items: center; gap: 7px; font-size: 13px; margin: 10px 0; }
.check input { width: auto; } .runes { border: 1px solid #42505b; margin: 12px 0; padding: 8px 12px; }
.target-settings { border: 1px solid #42505b; margin: 12px 0; padding: 10px 12px; min-width: 0; }
.target-settings .fields + .fields { margin-top: 10px; }
.target-settings label { min-width: 0; }
.target-settings input, .target-settings select { max-width: 100%; }
.in-inspector { border: 0; padding: 0; min-width: 0; }
.in-inspector .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.in-inspector .fields label { min-width: 0; font-size: 12px; }
.in-inspector .fields input, .in-inspector .fields select { width: 100%; min-width: 0; }
.in-inspector .target-settings { margin: 0; }
.in-inspector > .check:first-child { margin-top: 0; }
</style>
