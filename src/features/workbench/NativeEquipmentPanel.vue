<template>
  <details class="native-equipment" @toggle="loadCatalog">
    <summary>三测装备强化与品质</summary>
    <p>{{ participating ? '当前客户端装配属性参与参考计算；未支持的触发效果会显示缺口。' : '三测属性预览；暂不计入当前工作台模拟。' }}</p>
    <p v-if="loadError" role="alert">{{ loadError }}</p>
    <template v-if="catalog">
      <div v-for="slot in slots" :key="slot.id" class="equipment-row">
        <label>{{ slot.name }}
          <select :value="selected(slot.id)?.id ?? ''" :aria-label="`${slot.name}装备`" @change="choose(slot.id, $event.target.value)">
            <option value="">未装备</option>
            <option v-for="item in items(slot.id)" :key="item.id" :value="item.id">{{ item.displayName }}</option>
          </select>
        </label>
        <template v-if="selected(slot.id)">
          <label>强化
            <select :value="selected(slot.id).level" :aria-label="`${slot.name}强化`" @change="change(slot.id, 'level', $event.target.value)">
              <option v-for="level in levels(selected(slot.id).id)" :key="level" :value="level">+{{ level }}</option>
            </select>
          </label>
          <label>品质
            <select :value="selected(slot.id).quality" :aria-label="`${slot.name}品质`" @change="change(slot.id, 'quality', $event.target.value)">
              <option :value="0">基础</option>
              <option v-for="quality in catalog.tables.accessory_quality" :key="quality.id" :value="quality.id">{{ quality.displayName }}</option>
            </select>
          </label>
          <label>品阶
            <select :value="selected(slot.id).grade" :aria-label="`${slot.name}品阶`" @change="change(slot.id, 'grade', $event.target.value)">
              <option v-for="grade in grades(selected(slot.id).id)" :key="grade" :value="grade">{{ grade }}</option>
            </select>
          </label>
        </template>
      </div>
      <p v-if="preview.error" role="alert">{{ preview.error }}</p>
      <div v-else class="attributes">
        <span v-for="attribute in preview.attributes" :key="attribute.id">{{ attributeName(attribute.id) }}：{{ displayValue(attribute) }}</span>
        <div v-for="item in preview.items" :key="item.item.id">
          <small v-for="entry in item.skillEntries" :key="entry.subAttrId">
            {{ entry.skill.displayName }} Lv.{{ entry.skill.skillLv }} · {{ entry.locked ? `品阶 ${entry.star} 解锁` : '已解锁，按合并等级计算' }}
          </small>
        </div>
        <small v-for="entry in preview.mergedSkillEntries" :key="entry.skillEntryId">
          {{ entry.row.displayName }} {{ entry.mergeReady ? `合计 Lv.${entry.level}` : '合并规则待核' }}：{{ entry.attributes.length ? '静态属性已计入' : '无静态属性' }}{{ entry.dynamic ? (gradeActive(entry) ? '，触发效果已接入' : '，触发效果待接入') : '' }}
        </small>
        <small v-for="set in preview.setActivations" :key="`${set.setId}-${set.pieces}`">
          {{ catalog.tables.accessory_set.find(s=>s.id===set.setId)?.displayName }} {{ set.pieces }} 件套：{{ set.dynamic ? (setActive(set) ? '触发效果已接入' : !participating && supportedSets.has(set.setId) ? '触发已支持，需三测事件数据' : '触发效果待接入') : '静态属性已计入' }}
        </small>
      </div>
    </template>
  </details>
</template>

<script setup>
import { computed, shallowRef, ref } from 'vue';
import { resolveNativeEquipment } from '../../domain/nativeEquipment';
import eventEffects from '../../data/generated/cn-equipment-event-effects.json';
const supportedSets=new Set(eventEffects.sets.filter(s=>s.supported).map(s=>s.setId));
const props=defineProps({selections:{type:Array,default:()=>[]},sourceCatalog:{type:Object,default:null},resolvedEffects:{type:Array,default:()=>[]},participating:Boolean});
const emit=defineEmits(['change']);
const fallbackCatalog=shallowRef(null),loadError=ref('');
const catalog=computed(()=>props.sourceCatalog??fallbackCatalog.value);
const slots=[{id:1,name:'武器'},{id:2,name:'上装'},{id:3,name:'下装'},{id:4,name:'耳饰'},{id:5,name:'戒指'}];
const gradeActive=entry=>props.resolvedEffects.some(e=>e.origin==='equipment-grade'&&e.skillEntryId===entry.skillEntryId&&e.level===entry.level);
const setActive=set=>props.resolvedEffects.some(e=>e.origin==='equipment-set'&&e.setId===set.setId&&e.skillId===set.skillId);
async function loadCatalog(event) {
  if(!event.target.open||catalog.value)return;
  try {fallbackCatalog.value=(await import('../../data/generated/cn-equipment-catalog.json')).default;}
  catch {loadError.value='三测装备数据加载失败，请重新展开重试。';}
}
const items=slot=>catalog.value.tables.accessory.filter(i=>i.type===slot);
const item=id=>catalog.value.tables.accessory.find(i=>i.id===id);
const selected=slot=>props.selections.find(s=>item(s.id)?.type===slot);
const levels=id=>catalog.value.tables.accessory_level.filter(r=>r.accessoryId===id).map(r=>r.level).sort((a,b)=>a-b);
const grades=id=>[0,...catalog.value.tables.accessory_upgrade.filter(r=>r.rarity===item(id).rarity).map(r=>r.grade)].sort((a,b)=>a-b);
function choose(slot,value) {
  const next=props.selections.filter(s=>item(s.id)?.type!==slot);
  if(value) next.push({id:Number(value),level:levels(Number(value))[0],quality:0,grade:0});
  emit('change',next);
}
function change(slot,key,value) {emit('change',props.selections.map(s=>item(s.id)?.type===slot?{...s,[key]:Number(value)}:s));}
const preview=computed(()=>{
  if(!catalog.value)return {items:[],attributes:[]};
  try {return resolveNativeEquipment({selections:props.selections,catalog:catalog.value});}
  catch(error){return {error:error.message};}
});
const attributeName=id=>catalog.value.tables.battle_info.find(r=>r.attrVal===id)?.displayName ?? String(id);
function displayValue(attribute) {
  const ratio=catalog.value.tables.battle_info.find(r=>r.attrVal===attribute.id)?.isRatio===1;
  return `${Number((attribute.value/(ratio?100:1)).toFixed(4))}${ratio?'%':''}`;
}
</script>

<style scoped>
.native-equipment {padding:12px;border-top:1px solid #39424e;color:#d7dee8;}
summary {cursor:pointer;font-weight:600;}
p,small {font-size:12px;color:#a8b7c8;}
.equipment-row {display:flex;flex-wrap:wrap;gap:8px;margin:10px 0;}
label {display:flex;flex-direction:column;gap:4px;font-size:12px;}
select {max-width:220px;background:#202833;color:#e2e8f0;border:1px solid #526072;border-radius:4px;padding:5px;}
.attributes {display:flex;flex-direction:column;gap:6px;font-size:12px;}
small {display:block;}
[role=alert] {color:#ffb4a8;}
</style>
