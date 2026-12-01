import {isCnRuntimeIdentity} from '../simulation/compiler/cnSourceSnapshot';

// Native AccessoryManager. Main/element values remain float32
// until the shared actor-property aggregation; no early integer rounding.
export function resolveNativeEquipment({selections=[],catalog,additionalSkillEntries=[]}={}) {
  if (!isCnRuntimeIdentity(catalog)) throw new Error('current CN equipment catalog required');
  if (!Array.isArray(selections)) throw new TypeError('CN equipment must be an instance array');
  const t=catalog.tables,items=[],values=new Map(),slots=new Set(),issues=[],skillContributions=[];
  for(const table of ['accessory','accessory_level','accessory_main','accessory_quality','accessory_upgrade','accessory_skillEntry','skill_entry','accessory_set'])
    if(!Array.isArray(t?.[table])) throw new Error(`缺少当前装备表：${table}`);
  const unique=(rows,predicate,label)=>{
    const found=(rows??[]).filter(predicate);
    if(found.length!==1) throw new Error(`装备配置缺失或重复：${label}`);
    return found[0];
  };
  const addAttributes=(text,source)=>{
    const attributes=[];
    if(!text) return attributes;
    for(const token of text.split('|')) {
      const pair=token.split('#');
      if(pair.length!==2||!/^\d+$/.test(pair[0])||!/^[-+]?\d+(\.\d+)?$/.test(pair[1])) throw new Error(`属性字段未解析：${source}`);
      const [id,value]=pair.map(Number);
      if(!t.battle_info.some(r=>r.attrVal===id)||!Number.isFinite(value)) throw new Error(`未知属性：${source}`);
      values.set(id,Math.fround((values.get(id)??0)+Math.fround(value)));attributes.push({id,value,source});
    }
    return attributes;
  };
  for(const selection of selections) {
    const item=unique(t.accessory,r=>r.id===selection.id,'ID');
    if(slots.has(item.type)) throw new Error('同一装备槽位不能重复装备');
    slots.add(item.type);
    if(!Number.isInteger(selection.level)||!Number.isInteger(selection.quality)||!Number.isInteger(selection.grade)||selection.grade<0)
      throw new Error('请明确选择强化、品质和品阶');
    const level=unique(t.accessory_level,r=>r.accessoryId===item.id&&r.level===selection.level,'强化等级');
    const gradeLimit=Math.max(0,...(t.accessory_upgrade??[]).filter(r=>r.rarity===item.rarity).map(r=>r.grade));
    if(selection.grade>gradeLimit) throw new Error('品阶超出该稀有度的上限');
    const quality=selection.quality===0?null:unique(t.accessory_quality,r=>r.id===selection.quality,'品质');
    const factor=quality?Math.fround(1+Math.fround(quality.value/10000)):1;
    const attributes=[];
    for(const groupId of [item.mainAttr,item.elementAttr].filter(Boolean)) {
      const group=(t.accessory_main??[]).filter(r=>r.groupId===groupId&&r.level===selection.level);
      if(!group.length || new Set(group.map(r=>r.mainAttrId)).size!==group.length) throw new Error('缺少或重复当前强化等级的主属性');
      for(const row of group) {
        if(!/^[1-9]\d*$/.test(String(row.battleInfo))||!Number.isFinite(row.value)) throw new Error('装备属性类型尚未解析');
        const id=Number(row.battleInfo),value=Math.fround(Math.fround(row.value)*factor);
        attributes.push({id,value,rowId:row.id});
        values.set(id,Math.fround((values.get(id)??0)+value));
      }
    }
    const groups=new Map();
    for(const entry of (t.accessory_skillEntry??[]).filter(r=>r.groupId===item.subAttr)) {
      const rows=groups.get(entry.subAttrId)??[];rows.push(entry);groups.set(entry.subAttrId,rows);
    }
    const skillEntries=[...groups.values()].map(rows=>{
      const unlocked=rows.filter(r=>r.star<=selection.grade).sort((a,b)=>b.star-a.star);
      const row=unlocked[0]??[...rows].sort((a,b)=>a.star-b.star)[0];
      const skill=unique(t.skill_entry,r=>r.skillEntryId===row.skillId&&r.skillLv===row.skillLv,'品阶技能');
      return {sourceRowId:row.id,subAttrId:row.subAttrId,star:row.star,locked:row.star>selection.grade,skill};
    });
    for(const entry of skillEntries) if(!entry.locked) skillContributions.push({skillEntryId:entry.skill.skillEntryId,level:entry.skill.skillLv,equipmentId:item.id});
    items.push({selection:{...selection},item,level,quality,factor,gradeLimit,attributes,skillEntries});
  }
  const entryLevels=new Map();
  for(const contribution of [...skillContributions,...additionalSkillEntries]) {
    if(!Number.isSafeInteger(contribution.skillEntryId)||!Number.isSafeInteger(contribution.level)||contribution.level<1)
      throw new Error('词条等级来源无效');
    entryLevels.set(contribution.skillEntryId,(entryLevels.get(contribution.skillEntryId)??0)+contribution.level);
  }
  const mergedSkillEntries=[];
  for(const [entryId,totalLevel] of entryLevels) {
    const entryRows=t.skill_entry.filter(r=>r.skillEntryId===entryId);
    const contributions=[...skillContributions,...additionalSkillEntries].filter(r=>r.skillEntryId===entryId);
    const maxLevel=Math.max(...entryRows.map(r=>r.skillLv));
    if(entryRows[0]?.skillType!==1 && contributions.length>1) {
      issues.push({skillEntryId:entryId,code:'equipment-special-entry-merge-pending'});
      mergedSkillEntries.push({skillEntryId:entryId,totalLevel,level:null,maxLevel,row:entryRows[0],
        attributes:[],dynamic:true,mergeReady:false,contributions});
      continue;
    }
    const level=Math.min(totalLevel,maxLevel);
    const row=unique(t.skill_entry,r=>r.skillEntryId===entryId&&r.skillLv===level,'合并词条等级');
    const attributes=addAttributes(row.mainAttr,`skill_entry:${row.Id}`);
    const dynamic=row.skillId!==0||row.subSkillId!==0;
    if(dynamic) issues.push({skillEntryId:entryId,skillId:row.skillId,subSkillId:row.subSkillId,code:'equipment-grade-skill-execution-pending'});
    mergedSkillEntries.push({skillEntryId:entryId,totalLevel,level,maxLevel,row,attributes,dynamic,
      mergeReady:true,contributions});
  }
  const setCounts=new Map(),setActivations=[];
  for(const {item} of items) if(item.setId) setCounts.set(item.setId,(setCounts.get(item.setId)??0)+1);
  for(const [id,count] of setCounts) {
    const set=unique(t.accessory_set,r=>r.id===id,'套装');
    for(const token of set.skill.split('|')) {
      const [pieces,skillId]=token.split('#').map(Number);
      if(!Number.isInteger(pieces)||!Number.isInteger(skillId)) throw new Error('套装技能字段未解析');
      if(count>=pieces) {
        const skill=unique(t.skill,r=>r.id===skillId,'套装技能');
        const level=unique(t.skill_level,r=>r.skillId===skillId&&r.level===1,'套装技能等级');
        const activation={setId:id,pieces,skillId,level:1,subSkillId:level.subSkillId,attributes:[],dynamic:skill.skillType!==2};
        if(skill.skillType===2) {
          const source=unique(t.skillsub_attrup,r=>r.id===level.subSkillId,'套装静态属性');
          activation.attributes=addAttributes(source.attributeList,`skillsub_attrup:${source.id}`);
        } else issues.push({setId:id,skillId,code:'equipment-set-skill-execution-pending'});
        setActivations.push(activation);
      }
    }
  }
  return {items,attributes:[...values].map(([id,value])=>({id,value})),issues,setActivations,mergedSkillEntries,
    mainAttributesReady:true,complete:issues.length===0,build:catalog.build};
}
