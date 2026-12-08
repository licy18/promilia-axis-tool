<template>
  <section class="cn-loadout" data-testid="cn-planning-loadout">
    <label class="check"><input type="checkbox" data-testid="cn-use-loadout" :checked="Boolean(baseline.nativeLoadout)" @change="emit('update-baseline',{key:'nativeLoadout',value:$event.target.checked?1:0})" />计入灵子与装备</label>
    <template v-if="baseline.nativeLoadout">
      <p v-if="loadError" role="alert">{{ loadError }}<button type="button" @click="emit('load-catalog')">重试加载</button></p>
      <p v-else-if="!catalog">正在加载当前客户端装配数据…</p>
      <template v-else>
        <p>未支持的灵子、品阶或套装效果会列出缺口并阻止计算；{{ baseline.ordinaryCritical===1?'普通暴击按当前来源属性与参考种子逐命中判定。':'当前普通伤害沿用不暴击参考。' }}</p>
        <div class="fields">
          <label>灵子<select data-testid="cn-soulessence" :value="baseline.soulessenceId??''" @change="updateSoul($event.target.value)">
            <option value="">未装备</option><option v-for="item in souls" :key="item.id" :value="item.id">{{ item.displayName }}</option>
          </select></label>
          <template v-if="soul">
            <label>灵子等级<input type="number" min="1" :max="rank?.rankLevelLimit??100" data-testid="cn-soulessence-level" :value="baseline.soulessenceLevel" @input="update('soulessenceLevel',$event.target.value)" /></label>
            <label>灵子突破<select data-testid="cn-soulessence-rank" :value="baseline.soulessenceRank" @change="update('soulessenceRank',$event.target.value)"><option v-for="r in ranks" :key="r.id" :value="r.rank">阶段{{ r.rank }} · 上限{{ r.rankLevelLimit }}级</option></select></label>
            <label>灵子叠加<select data-testid="cn-soulessence-grade" :value="baseline.soulessenceGrade" @change="update('soulessenceGrade',$event.target.value)"><option v-for="grade in grades" :key="grade" :value="grade">{{ grade+1 }}张 · 叠加{{ grade }}阶</option></select></label>
          </template>
        </div>
        <p v-if="soul && showSupport" data-testid="cn-soulessence-support">{{ soul.displayName }}：{{ soulSupport }}</p>
        <NativeEquipmentPanel :selections="baseline.nativeEquipment??[]" :source-catalog="catalog" :resolved-effects="selection?.resolvedEffects??[]" participating @change="emit('update-baseline',{key:'nativeEquipment',value:$event})" />
      </template>
    </template>
  </section>
</template>
<script setup>
import {computed} from 'vue';
import NativeEquipmentPanel from './NativeEquipmentPanel.vue';
const props=defineProps({baseline:{type:Object,required:true},characterId:{type:Number,default:101010},catalog:{type:Object,default:null},selection:{type:Object,default:null},loadError:{type:String,default:''},showSupport:{type:Boolean,default:true}});
const emit=defineEmits(['update-baseline','load-catalog']);
const souls=computed(()=>(props.catalog?.tables.soulessence??[]).filter(r=>r.validProfession===0||r.validProfession===props.catalog?.tables.hero.find(h=>h.id===props.characterId)?.position));
const soul=computed(()=>props.catalog?.tables.soulessence.find(r=>r.id===props.baseline.soulessenceId));
const soulSupport=computed(()=>{
  const resolved=props.selection?.resolvedEffects?.filter(e=>e.soulessenceId===soul.value?.id)??[];
  return resolved.find(e=>e.scopeNotice)?.scopeNotice??(resolved.length?'技能效果已接入':'技能效果待接入');
});
const ranks=computed(()=>(props.catalog?.tables.soulessence_rank??[]).filter(r=>r.relatedId===soul.value?.id));
const rank=computed(()=>ranks.value.find(r=>r.rank===props.baseline.soulessenceRank));
const grades=computed(()=>[...new Set((props.catalog?.tables.soulessence_grade??[]).filter(r=>r.soulessenceId===soul.value?.id).map(r=>r.grade))].sort((a,b)=>a-b));
const update=(key,value)=>emit('update-baseline',{key,value:value===''?null:Number(value)});
const updateSoul=value=>emit('update-baseline',{key:'soulessenceId',value:value===''?null:Number(value)});
</script>
<style scoped>
.cn-loadout {border-top:1px solid #42505b;margin:12px 0;padding-top:8px;}
.fields {display:flex;flex-wrap:wrap;gap:12px;} label {display:flex;flex-direction:column;gap:6px;font-size:13px;}
.check {flex-direction:row;align-items:center;gap:7px;margin:8px 0;}
input:not([type=checkbox]),select {max-width:220px;min-height:32px;padding:5px;color:#e7f0f6;background:#172127;border:1px solid #54717b;border-radius:4px;}
p {font-size:13px;line-height:1.6;color:#b6c8d6;} [role=alert] {color:#ffb4a8;}
</style>
