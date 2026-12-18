import {resolveNativeEquipment} from '../../domain/nativeEquipment';
import {parseCnNativeAttributePairs} from './cnNativeActorBaseAttributes';
import {matchesCnPlanningSourceMetadata} from '../../data/cnPlanningSourceData';
import {CN_CONTROLLED_HERO_ACTION_POLICY} from './cnPlayerSwitchState';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';

export const CN_FIXED_SCENE_LOADOUT_POLICY='source-fixed-boss-loadout-reference';
export const CN_ALREADY_IN_FIELD_LOADOUT_POLICY='source-fixed-boss-already-in-field-reference';
function supportsAlreadyInField(profile){
  const {nativeSwitchProperties:enter,nativeDamageProperties:damage,rules,automaticIssues}=profile;
  if(!profile.controlledAutomaticSupported||automaticIssues?.length!==1||automaticIssues[0]!=='native-event-stream-pending'||
      enter?.policy!=='source-switch-enter-property-graph-reference'||profile.initialEffects?.length)return false;
  const owns=(program,rule)=>(program.rootSources??[program.rootSource]).some(ref=>
    ref?.assetPath===rule.source.assetPath&&ref.localId===rule.source.localId);
  return rules.some(rule=>rule.eventType===34)&&rules.every(rule=>rule.eventType===34?owns(enter,rule):
    [1,2].includes(rule.eventType)&&damage?.policy==='source-owner-damage-property-graph-reference'&&owns(damage,rule));
}
const fixedSceneEffectNotice=(program,hasPets)=>{
  if(program.rootSources.length&&hasPets)return '按角色和出战奇波的实际停技及收件人结算';
  if(program.rootSources.length)return '计算当前角色分支；未出战奇波，奇波分支不触发';
  const reasons=new Set(program.excluded.map(row=>row.reason));
  if(reasons.has('pet-effects-without-receiver')&&hasPets)return '按佩戴者绑定的自身奇波结算周期增益，普通切人消隐不清除';
  if(reasons.has('parry-success-excluded'))return '当前场景不触发弹反，技能效果不生效';
  if(reasons.has('enemy-does-not-attack'))return '当前 Boss 不攻击，受击效果不触发';
  return '当前未出战奇波，技能效果没有接收者';
};

// Attribute components retain client units. Effect references are returned
// separately so no unresolved soul/grade/set effect is silently treated as zero.
export function compileCnLoadoutAttributes({actor,catalog,hero}) {
  if(actor.loadout==null)return null;
  if(catalog?.kind!=='cn-planning-loadout-catalog'||!matchesCnPlanningSourceMetadata(catalog))
    throw new Error('CN loadout requires the current source catalog');
  const loadout=actor.loadout,t=catalog.tables,components=[],sources=[],issues=[],effectReferences=[];
  const allowed=['nativeEquipment','soulessenceId','soulessenceLevel','soulessenceRank','soulessenceGrade'];
  if(typeof loadout!=='object'||Array.isArray(loadout)||Object.keys(loadout).some(k=>!allowed.includes(k)))
    throw new Error('CN loadout contains unsupported dimensions');
  const one=(name,predicate)=>{const found=t[name]?.filter(predicate)??[];
    if(found.length!==1)throw new Error(`CN loadout source missing or ambiguous: ${name}`);return found[0];};
  const parse=raw=>[...parseCnNativeAttributePairs(raw)].map(([id,value])=>{
    if(!Number.isFinite(value)||!t.battle_info.some(r=>r.attrVal===id))throw new Error('CN loadout attribute is unresolved');return {id,value};});
  const equipment=resolveNativeEquipment({selections:loadout.nativeEquipment??[],catalog});
  if(equipment.items.length)components.push({kind:'native-equipment-static',moduleType:2,attributes:equipment.attributes,units:'client-raw'});
  for(const item of equipment.items)sources.push({table:'accessory',rowId:item.item.id,usage:'equipment',
    level:item.selection.level,quality:item.selection.quality,grade:item.selection.grade});
  for(const entry of equipment.mergedSkillEntries) {
    sources.push({table:'skill_entry',rowId:entry.row.Id,usage:'merged-equipment-entry',level:entry.level});
    if(entry.dynamic) {
      let source=null;
      if(entry.level!=null&&entry.row.skillId){
        const exact=t.skill_level.filter(r=>r.skillId===entry.row.skillId&&r.level===entry.level);
        if(exact.length===1)source=exact[0];
        else if(exact.length===0&&(catalog.build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(catalog.build))){
          const profile=catalog.effects?.gradeSkills.find(row=>row.entryRowId===entry.row.Id&&row.skillEntryId===entry.skillEntryId&&
            row.skillId===entry.row.skillId&&row.level===entry.level);
          const fallback=profile?.configurationFallback;
          if(fallback?.policy==='source-passive-level-one-configuration-fallback'&&fallback.effectiveLevel===entry.level){
            source=one('skill_level',r=>r.id===fallback.configurationLevelRowId&&r.level===1&&
              r.skillId===entry.row.skillId&&r.subSkillId===profile.subSkillId);
            sources.push({table:'skill_level',rowId:source.id,usage:fallback.policy,level:entry.level});
          }
        }else throw new Error('CN loadout source missing or ambiguous: skill_level');
      }
      effectReferences.push({origin:'equipment-grade',skillEntryId:entry.skillEntryId,skillId:entry.row.skillId,
        level:entry.level,subSkillId:source?.subSkillId??entry.row.subSkillId,sourceRowId:entry.row.Id,displayName:entry.row.displayName});
    }
  }
  for(const set of equipment.setActivations) {
    sources.push({table:'accessory_set',rowId:set.setId,usage:'equipment-set',pieces:set.pieces});
    if(set.dynamic)effectReferences.push({origin:'equipment-set',setId:set.setId,skillId:set.skillId,level:set.level,subSkillId:set.subSkillId,
      displayName:t.accessory_set.find(s=>s.id===set.setId)?.displayName});
  }
  issues.push(...equipment.issues);
  let soulessence=null;
  if(loadout.soulessenceId!=null) {
    if(!['soulessenceId','soulessenceLevel','soulessenceRank','soulessenceGrade'].every(k=>Number.isSafeInteger(loadout[k]))||
        loadout.soulessenceLevel<1||loadout.soulessenceRank<1||loadout.soulessenceGrade<0)
      throw new Error('灵子需明确选择来源等级、突破阶段和叠加阶数');
    const item=one('soulessence',r=>r.id===loadout.soulessenceId);
    const level=one('soulessence_level',r=>r.rarity===item.rarity&&r.lv===loadout.soulessenceLevel);
    const rank=one('soulessence_rank',r=>r.relatedId===item.id&&r.rank===loadout.soulessenceRank);
    if(loadout.soulessenceLevel>rank.rankLevelLimit)throw new Error('灵子等级超过当前突破阶段的来源上限');
    const row=one('soulessence_value',r=>r.id===item.attribute*1000+loadout.soulessenceLevel);
    const values=new Map();
    for(const a of [...parse(row.baseAttribute),...parse(rank.rankUpAttributeAll)])values.set(a.id,(values.get(a.id)??0)+a.value);
    const attributes=[...values].map(([id,value])=>({id,value:Math.floor(value)}));
    const gradeRows=t.soulessence_grade.filter(r=>r.soulessenceId===item.id&&r.grade===loadout.soulessenceGrade);
    if(!gradeRows.length||new Set(gradeRows.map(r=>r.subSkillId)).size!==gradeRows.length)throw new Error('灵子叠加效果来源缺失或重复');
    const sameProfession=item.validProfession===0||item.validProfession===hero.position;
    if(!sameProfession)issues.push({code:'soulessence-profession-binding-pending',soulessenceId:item.id,profession:item.validProfession});
    const skills=gradeRows.map(g=>{
      const entry=one('skill_entry',r=>r.skillEntryId===g.skillId&&r.skillLv===g.skillLv);
      const source=one('skill_level',r=>r.skillId===entry.skillId&&r.level===entry.skillLv);
      if(entry.subSkillId)throw new Error('灵子直接子技能需要显式来源绑定');
      const attrs=parse(entry.mainAttr);
      if(attrs.length)components.push({kind:'native-soulessence-entry',moduleType:1,attributes:attrs,units:'client-raw'});
      effectReferences.push({origin:'soulessence',soulessenceId:item.id,skillEntryId:entry.skillEntryId,skillId:entry.skillId,
        level:entry.skillLv,subSkillId:source.subSkillId,sourceRowId:entry.Id,gradeRowId:g.id,displayName:item.displayName});
      issues.push({code:'soulessence-skill-execution-pending',soulessenceId:item.id,skillId:entry.skillId,level:entry.skillLv});
      return {grade:g,entry,source};
    });
    components.push({kind:'native-soulessence-base',moduleType:1,attributes,units:'client-raw'});
    sources.push({table:'soulessence',rowId:item.id,usage:'soulessence'},
      {table:'soulessence_level',rowId:level.Id,usage:'soulessence-level'},
      {table:'soulessence_rank',rowId:rank.id,usage:'soulessence-rank'},
      {table:'soulessence_value',rowId:row.id,usage:'soulessence-attributes'},
      ...gradeRows.map(r=>({table:'soulessence_grade',rowId:r.id,usage:'soulessence-grade'})));
    soulessence={selection:{id:item.id,level:loadout.soulessenceLevel,rank:loadout.soulessenceRank,grade:loadout.soulessenceGrade},
      item,levelLimit:rank.rankLevelLimit,attributes,skills,sameProfession};
  }
  const cooldownAttributes=[115,118].filter(attributeId=>components.some(c=>c.attributes.some(a=>a.id===attributeId&&a.value!==0)));
  const fixedScene=catalog.fixedSceneLoadoutReference;
  const localCooldown=fixedScene?.localCooldownReference;
  const localCooldownReference=cooldownAttributes.length&&fixedScene?.policy===CN_FIXED_SCENE_LOADOUT_POLICY&&
    (catalog.build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(catalog.build))&&localCooldown?.sourceSnapshotId===catalog.sourceSnapshotId&&
    localCooldown.serverWriteback===false&&localCooldown.staticEquipmentAffectsPeriod===false&&
    cooldownAttributes.every(id=>localCooldown.staticEquipmentAttributeIds?.includes(id))?localCooldown:null;
  if(!localCooldownReference)for(const attributeId of cooldownAttributes)
    issues.push({code:'loadout-cooldown-execution-pending',attributeId,
      name:t.battle_info.find(r=>r.attrVal===attributeId)?.displayName});
  if(components.some(c=>c.attributes.some(a=>a.id===222&&a.value!==0))&&!catalog.effects?.skillTagsByControlId)
    issues.push({code:'loadout-weakness-skill-tags-pending',attributeId:222});
  const resolvedEffects=[];
  if(catalog.effects!=null) {
    const effects=catalog.effects;
    if(effects.kind!=='cn-equipment-event-effects'||effects.build!==catalog.build||effects.dataBuild!==catalog.dataBuild||
        effects.sourceSnapshotId!==catalog.sourceSnapshotId||effects.inputContract!=='source-actions-and-damage-output-reference')
      throw new Error('CN loadout effect source differs from its attribute source');
    for(const ref of effectReferences) {
      const candidates=(ref.origin==='equipment-set'?effects.sets:effects.gradeSkills).filter(p=>p.skillId===ref.skillId&&
        p.level===ref.level&&p.subSkillId===ref.subSkillId&&(ref.origin==='equipment-set'?p.setId===ref.setId:
          p.skillEntryId===ref.skillEntryId&&p.entryRowId===ref.sourceRowId));
      const controlled=actor.playerSwitchPolicy===CN_CONTROLLED_HERO_ACTION_POLICY;
      if(candidates.length!==1)continue;
      const profile=candidates[0];
      const liveSoulessence=isCnLive35102511Build(catalog.build)&&ref.origin==='soulessence'&&profile.supported===true&&
        [1900680,1900690,1900700].includes(profile.skillEntryId)&&profile.rules.every(rule=>[1,5].includes(rule.eventType));
      const complete=(controlled?profile.controlledAutomaticSupported:profile.automaticSupported)||liveSoulessence;
      const program=profile.nativeFixedSceneEffects;
      const hasPets=fixedScene?.petInstanceCount>0;
      const fixedTargetBreak=profile.nativeTimedTargetBreak?.policy==='source-owner-time-loop-target-break-reference';
      const alreadyInField=actor.playerSwitchPolicy===CN_ALREADY_IN_FIELD_LOADOUT_POLICY&&supportsAlreadyInField(profile);
      const scoped=!complete&&fixedScene?.policy===CN_FIXED_SCENE_LOADOUT_POLICY&&
        (program?.policy==='source-fixed-boss-effect-graph-reference'||fixedTargetBreak||alreadyInField);
      if(!complete&&!scoped)continue;
      resolvedEffects.push({...ref,profile:structuredClone(profile),...(scoped?{
        fixedSceneLoadoutReference:alreadyInField?{...fixedScene,alreadyInField:true}:fixedScene,
        scopeNotice:alreadyInField?`角色已在场，切入效果不触发${profile.nativeDamageProperties?'；伤害效果按触发条件结算':''}`:
          fixedTargetBreak?'当前固定 Boss 场景按实际击破触发减防':fixedSceneEffectNotice(program,hasPets)}:{})});
      for(let index=issues.length-1;index>=0;index--) {
        const issue=issues[index];
        if(issue.code==='equipment-set-skill-execution-pending'&&ref.origin==='equipment-set'&&issue.setId===ref.setId&&issue.skillId===ref.skillId||
            issue.code==='equipment-grade-skill-execution-pending'&&ref.origin==='equipment-grade'&&issue.skillEntryId===ref.skillEntryId&&issue.skillId===ref.skillId||
            issue.code==='soulessence-skill-execution-pending'&&ref.origin==='soulessence'&&issue.soulessenceId===ref.soulessenceId&&issue.skillId===ref.skillId&&issue.level===ref.level)
          issues.splice(index,1);
      }
    }
  }
  return {sourceSnapshotId:catalog.sourceSnapshotId,components,sources,issues,effectReferences,resolvedEffects,equipment,soulessence,
    ...(localCooldownReference?{localCooldownReference}:{}),
    complete:issues.length===0,units:'client-raw',serverModuleCompared:false};
}
