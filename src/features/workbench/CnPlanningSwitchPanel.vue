<template>
  <section class="cn-switch-panel" data-testid="cn-planning-switch-panel">
    <h3>切人与后台续招</h3>
    <template v-if="teamActors.length>1">
      <div class="fields switch-head-row">
        <div class="picker-block">
          <div class="field-head">
            <span>初始前台</span>
            <select class="cn-sr-only" data-testid="cn-team-initial-actor" :value="plan.initialCharacterId" @change="update({initialCharacterId:Number($event.target.value)})"><option v-for="actor in teamActors" :key="actor.id" :value="actor.characterId">{{ actor.name }}</option></select>
          </div>
          <div class="cn-actor-pills" role="group" aria-label="初始前台角色">
            <button
              v-for="actor in teamActors"
              :key="actor.id"
              type="button"
              class="cn-actor-pill"
              :class="{ active: Number(plan.initialCharacterId) === Number(actor.characterId) }"
              @click="update({ initialCharacterId: Number(actor.characterId) })"
            >
              <span class="cn-pill-avatar">{{ actor.name.slice(0, 1) }}</span>
              <span>{{ actor.name }}</span>
            </button>
          </div>
        </div>
        <button type="button" data-testid="cn-team-add-switch" @click="$emit('add-team-switch')">添加切人</button>
      </div>
      <p>切人自动生成已冷却的入场或退场星携。星携未冷却仍可切人；普通切人短CD和目标离场资格仍按来源检查。普通动作必须在该角色前台窗口释放。允许合轴的原技能先留场执行，再进入离场流程。</p>
      <table v-if="switchActions.length"><thead><tr><th>切人（ms）</th><th>切至</th><th></th></tr></thead><tbody><tr v-for="action in switchActions" :key="action.id" data-testid="cn-team-switch-row"><td><input type="number" min="0" step="20" :value="action.startMs" aria-label="队伍切人时点" @change="$emit('update-team-switch',{id:action.id,startMs:Number($event.target.value)})" /></td><td><select class="cn-sr-only" :value="action.targetCharacterId" aria-label="队伍切人目标" @change="$emit('update-team-switch',{id:action.id,targetCharacterId:Number($event.target.value)})"><option v-for="actor in teamActors" :key="actor.id" :value="actor.characterId">{{ actor.name }}</option></select><div class="cn-actor-pills is-compact" role="group" aria-label="队伍切人目标分段选择"><button v-for="actor in teamActors" :key="actor.id" type="button" class="cn-actor-pill" :class="{ active: Number(action.targetCharacterId) === Number(actor.characterId) }" @click="$emit('update-team-switch', { id: action.id, targetCharacterId: Number(actor.characterId) })"><span class="cn-pill-avatar">{{ actor.name.slice(0, 1) }}</span><span>{{ actor.name }}</span></button></div></td><td><button type="button" aria-label="移除队伍切人" @click="$emit('remove-team-switch',action.id)">移除</button></td></tr></tbody></table>
    </template>
    <label v-if="teamActors.length<2" class="toggle"><input type="checkbox" data-testid="cn-switch-enabled" :checked="plan.enabled" @change="update({enabled:$event.target.checked})" />启用切人状态计算</label>
    <template v-if="teamActors.length<2&&plan.enabled">
      <p>只计算小玉；外部队员的动作与效果尚未计入。采用普通地面战斗切换、存活且无额外控制的参考场景。</p>
      <div class="fields">
        <div class="picker-block">
          <div class="field-head">
            <span>初始在场</span>
            <select class="cn-sr-only" data-testid="cn-switch-initial" :value="plan.initialControlled" @change="update({initialControlled:$event.target.value})"><option value="observed">小玉</option><option value="external">外部队员</option></select>
          </div>
          <div class="cn-actor-pills" role="group" aria-label="初始在场角色">
            <button type="button" class="cn-actor-pill" :class="{ active: plan.initialControlled === 'observed' }" @click="update({ initialControlled: 'observed' })">小玉</button>
            <button type="button" class="cn-actor-pill" :class="{ active: plan.initialControlled === 'external' }" @click="update({ initialControlled: 'external' })">外部队员</button>
          </div>
        </div>
        <div class="picker-block external-picker">
          <div class="field-head">
            <span>外部队员</span>
            <select class="cn-sr-only" data-testid="cn-switch-external" :value="plan.externalCharacterId??''" @change="update({externalCharacterId:$event.target.value===''?null:Number($event.target.value)})"><option value="">请选择</option><option v-for="hero in externalHeroes" :key="hero.characterId" :value="hero.characterId">{{ hero.name }}</option></select>
          </div>
          <CnDrawerPicker
            :model-value="plan.externalCharacterId ?? ''"
            :options="externalHeroOptions"
            placeholder="请选择外部队员"
            search-placeholder="搜索角色名称或 ID"
            empty-option-label="请选择"
            aria-label="外部队员选择"
            compact
            clearable
            @update:model-value="update({ externalCharacterId: $event === '' ? null : Number($event) })"
          />
        </div>
      </div>
      <p>从动作库添加“{{ entryName }}”即安排一次切入；移动入场动作会同步移动切入时点。切回需等上一次离场完成，400ms切人CD结束不代表已可切回。能量、技能冷却和Buff连续保留。</p>
      <div class="fields"><label>切出时点（ms）<input type="number" min="0" step="20" data-testid="cn-switch-new-time" v-model.number="newTime" /></label><button type="button" data-testid="cn-switch-add-exit" @click="addExit">添加切出</button></div>
      <table v-if="plan.exits.length"><thead><tr><th>切出（ms）</th><th>目标</th><th></th></tr></thead><tbody><tr v-for="exit in plan.exits" :key="exit.id" data-testid="cn-switch-exit-row"><td><input type="number" min="0" step="20" :value="exit.timeMs" aria-label="切出时点" @change="changeExit(exit.id,$event.target.value)" /></td><td>{{ externalHeroes.find(h=>h.characterId===plan.externalCharacterId)?.name??'外部队员' }}</td><td><button type="button" aria-label="移除切出" @click="update({exits:plan.exits.filter(e=>e.id!==exit.id)})">移除</button></td></tr></tbody></table>
      <p v-for="issue in issues" :key="issue" class="issue">{{ issue }}</p>
    </template>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue';
import CnDrawerPicker from './CnDrawerPicker.vue';
const props=defineProps({plan:{type:Object,required:true},externalHeroes:{type:Array,default:()=>[]},issues:{type:Array,default:()=>[]},entryName:{type:String,default:'入场技'},teamActors:{type:Array,default:()=>[]},switchActions:{type:Array,default:()=>[]}});
const emit=defineEmits(['update-plan','add-team-switch','update-team-switch','remove-team-switch']);
const externalHeroOptions = computed(() =>
  (props.externalHeroes ?? []).map(hero => ({
    value: hero.characterId,
    label: hero.name,
    sublabel: `#${hero.characterId}`,
    keywords: [String(hero.characterId)],
  }))
);
const newTime=ref(2600);
const update=patch=>emit('update-plan',{...props.plan,...patch});
const addExit=()=>update({exits:[...props.plan.exits,{id:globalThis.crypto?.randomUUID?.()??`exit-${Date.now()}-${Math.random().toString(36).slice(2)}`,timeMs:newTime.value===''?null:newTime.value}]});
const changeExit=(id,value)=>update({exits:props.plan.exits.map(e=>e.id===id?{...e,timeMs:value===''?null:Number(value)}:e)});
</script>
<style scoped>
.cn-switch-panel{grid-column:1/-1;border:1px solid var(--line);border-radius:var(--r-card);padding:12px;background:var(--surface);color:var(--ink);font-family:var(--f-sans)}h3{margin:0 0 8px;font-family:var(--f-display);font-size:14px;color:var(--ink)}p{font-size:12px;line-height:1.6;color:var(--muted)}.fields{display:flex;flex-wrap:wrap;gap:10px;align-items:end}label{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--body)}.toggle{flex-direction:row;align-items:center;margin:10px 0}.toggle input{width:auto;accent-color:var(--focus)}input,select{width:150px;padding:6px 8px;background:var(--surface);border:1px solid var(--line-field);color:var(--ink);border-radius:var(--r-btn);font-variant-numeric:tabular-nums}button{padding:6px 10px;background:var(--accent);border:1px solid var(--accent);border-radius:var(--r-btn);color:var(--on-accent);cursor:pointer;font-size:12px}table{width:100%;font-size:12px;margin-top:10px;border-collapse:collapse}td,th{padding:6px 4px;text-align:left;border-bottom:1px solid var(--line);color:var(--body)}td input{width:90px}.issue{color:var(--warn)}
.cn-switch-panel td select{width:120px;max-width:100%}.cn-switch-panel td input{width:84px}.cn-switch-panel td button{padding:4px 8px;font-size:11px;background:var(--panel);color:var(--ink);border-color:var(--line-strong)}
.cn-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.switch-head-row{justify-content:space-between;align-items:flex-end}
.picker-block{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:12px;color:var(--body)}
.external-picker{min-width:200px;flex:1 1 200px}
.field-head{display:flex;align-items:center;justify-content:space-between;gap:6px;position:relative}
.cn-actor-pills{display:inline-flex;flex-wrap:wrap;gap:4px}
.cn-actor-pill{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border:1px solid var(--line-strong);border-radius:var(--r-btn);background:var(--surface);color:var(--body);font-size:12px;cursor:pointer}
.cn-actor-pill:hover{background:var(--wash);color:var(--ink)}
.cn-actor-pill.active{background:var(--sel);border-color:var(--sel);color:var(--on-sel);font-weight:700}
.cn-actor-pills.is-compact .cn-actor-pill{padding:3px 7px;font-size:11px}
.cn-pill-avatar{width:16px;height:16px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;background:var(--panel);color:var(--ink);border:1px solid var(--line)}
.cn-actor-pill.active .cn-pill-avatar{background:var(--mark);border-color:var(--mark);color:var(--on-sel)}
</style>
