<template>
  <section class="cn-switch-panel" data-testid="cn-planning-switch-panel">
    <h3>切人与后台续招</h3>
    <template v-if="teamActors.length>1">
      <div class="fields"><label>初始前台<select data-testid="cn-team-initial-actor" :value="plan.initialCharacterId" @change="update({initialCharacterId:Number($event.target.value)})"><option v-for="actor in teamActors" :key="actor.id" :value="actor.characterId">{{ actor.name }}</option></select></label><button type="button" data-testid="cn-team-add-switch" @click="$emit('add-team-switch')">添加切人</button></div>
      <p>切人自动生成已冷却的入场或退场星携。星携未冷却仍可切人；普通切人短CD和目标离场资格仍按来源检查。普通动作必须在该角色前台窗口释放。允许合轴的原技能先留场执行，再进入离场流程。</p>
      <table v-if="switchActions.length"><thead><tr><th>切人（ms）</th><th>切至</th><th></th></tr></thead><tbody><tr v-for="action in switchActions" :key="action.id" data-testid="cn-team-switch-row"><td><input type="number" min="0" step="20" :value="action.startMs" aria-label="队伍切人时点" @change="$emit('update-team-switch',{id:action.id,startMs:Number($event.target.value)})" /></td><td><select :value="action.targetCharacterId" aria-label="队伍切人目标" @change="$emit('update-team-switch',{id:action.id,targetCharacterId:Number($event.target.value)})"><option v-for="actor in teamActors" :key="actor.id" :value="actor.characterId">{{ actor.name }}</option></select></td><td><button type="button" aria-label="移除队伍切人" @click="$emit('remove-team-switch',action.id)">移除</button></td></tr></tbody></table>
    </template>
    <label v-if="teamActors.length<2" class="toggle"><input type="checkbox" data-testid="cn-switch-enabled" :checked="plan.enabled" @change="update({enabled:$event.target.checked})" />启用切人状态计算</label>
    <template v-if="teamActors.length<2&&plan.enabled">
      <p>只计算小玉；外部队员的动作与效果尚未计入。采用普通地面战斗切换、存活且无额外控制的参考场景。</p>
      <div class="fields">
        <label>初始在场<select data-testid="cn-switch-initial" :value="plan.initialControlled" @change="update({initialControlled:$event.target.value})"><option value="observed">小玉</option><option value="external">外部队员</option></select></label>
        <label>外部队员<select data-testid="cn-switch-external" :value="plan.externalCharacterId??''" @change="update({externalCharacterId:$event.target.value===''?null:Number($event.target.value)})"><option value="">请选择</option><option v-for="hero in externalHeroes" :key="hero.characterId" :value="hero.characterId">{{ hero.name }}</option></select></label>
      </div>
      <p>从动作库添加“{{ entryName }}”即安排一次切入；移动入场动作会同步移动切入时点。切回需等上一次离场完成，400ms切人CD结束不代表已可切回。能量、技能冷却和Buff连续保留。</p>
      <div class="fields"><label>切出时点（ms）<input type="number" min="0" step="20" data-testid="cn-switch-new-time" v-model.number="newTime" /></label><button type="button" data-testid="cn-switch-add-exit" @click="addExit">添加切出</button></div>
      <table v-if="plan.exits.length"><thead><tr><th>切出（ms）</th><th>目标</th><th></th></tr></thead><tbody><tr v-for="exit in plan.exits" :key="exit.id" data-testid="cn-switch-exit-row"><td><input type="number" min="0" step="20" :value="exit.timeMs" aria-label="切出时点" @change="changeExit(exit.id,$event.target.value)" /></td><td>{{ externalHeroes.find(h=>h.characterId===plan.externalCharacterId)?.name??'外部队员' }}</td><td><button type="button" aria-label="移除切出" @click="update({exits:plan.exits.filter(e=>e.id!==exit.id)})">移除</button></td></tr></tbody></table>
      <p v-for="issue in issues" :key="issue" class="issue">{{ issue }}</p>
    </template>
  </section>
</template>
<script setup>
import {ref} from 'vue';
const props=defineProps({plan:{type:Object,required:true},externalHeroes:{type:Array,default:()=>[]},issues:{type:Array,default:()=>[]},entryName:{type:String,default:'入场技'},teamActors:{type:Array,default:()=>[]},switchActions:{type:Array,default:()=>[]}});
const emit=defineEmits(['update-plan','add-team-switch','update-team-switch','remove-team-switch']);
const newTime=ref(2600);
const update=patch=>emit('update-plan',{...props.plan,...patch});
const addExit=()=>update({exits:[...props.plan.exits,{id:globalThis.crypto?.randomUUID?.()??`exit-${Date.now()}-${Math.random().toString(36).slice(2)}`,timeMs:newTime.value===''?null:newTime.value}]});
const changeExit=(id,value)=>update({exits:props.plan.exits.map(e=>e.id===id?{...e,timeMs:value===''?null:Number(value)}:e)});
</script>
<style scoped>
.cn-switch-panel{grid-column:1/-1;border:1px solid #42505b;border-radius:8px;padding:14px}h3{margin:0}p{font-size:13px;line-height:1.6;color:#b6c8d6}.fields{display:flex;flex-wrap:wrap;gap:12px;align-items:end}label{display:flex;flex-direction:column;gap:6px}.toggle{flex-direction:row;align-items:center;margin:12px 0}.toggle input{width:auto}input,select{width:160px;padding:7px;background:#172127;border:1px solid #54717b;color:#e7f0f6;border-radius:4px}button{padding:8px 12px;background:#183d40;border:1px solid #659792;border-radius:4px;color:white;cursor:pointer}table{width:100%;font-size:13px;margin-top:12px;border-collapse:collapse}td,th{padding:8px 4px;text-align:left;border-bottom:1px solid #42505b}td input{width:110px}.issue{color:#fbbf24}
.cn-switch-panel td select{width:120px;max-width:100%}.cn-switch-panel td input{width:90px}.cn-switch-panel td button{padding:5px;font-size:12px}
</style>
