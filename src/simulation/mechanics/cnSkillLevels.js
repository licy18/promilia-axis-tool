import {isCnLive35102511Build,isCnRuntimeBuild,isCnRuntimeIdentity} from '../compiler/cnSourceSnapshot';

// BaseElement/SkillDmgUp use the actual Parse skill ID, including the zero
// identity of random Stack effects. An empty registered tag list is not null.
export function resolveCnNativeSkillInfo({skillId,skillTagsByControlId,skillLogicRows}){
  if(!Number.isSafeInteger(skillId)||skillId<0)throw new Error('原生SkillInfo需要实际技能身份');
  if(skillId===0)return {skillId,hasSkillInfo:false,skillTags:[]};
  if(skillTagsByControlId){
    const tags=skillTagsByControlId[skillId];
    if(tags==null)return {skillId,hasSkillInfo:false,skillTags:[]};
    if(!Array.isArray(tags)||!tags.every(Number.isSafeInteger))throw new Error('原生技能标签来源无效');
    return {skillId,hasSkillInfo:true,skillTags:[...tags]};
  }
  const rows=skillLogicRows?.filter(row=>row.skillId===skillId)??[];
  if(rows.length!==1||typeof rows[0].skillTag!=='string'||rows[0].skillTag!==''&&!/^\d+(?:\|\d+)*$/.test(rows[0].skillTag))
    throw new Error(`实际SkillInfo来源未闭合：${skillId}`);
  return {skillId,hasSkillInfo:true,skillTags:rows[0].skillTag.split('|').filter(Boolean).map(Number)};
}

// SkillProperty.GetOriginalSkillId reverses skin, then grade replacements.
// This identity is separate from the parent link used to resolve owned levels.
export function resolveCnNativeSkillIdentity({skillId,skinReplacements=[],gradeReplacements=[]}){
  if(!Number.isSafeInteger(skillId)||skillId<1||![skinReplacements,gradeReplacements].every(Array.isArray))
    throw new Error('原生技能身份需要实际技能及明确替换表');
  let nativeSkillId=skillId;
  for(const pairs of [skinReplacements,gradeReplacements]){
    if(pairs.some(pair=>!Number.isSafeInteger(pair.sourceSkillId)||pair.sourceSkillId<1||!Number.isSafeInteger(pair.targetSkillId)||pair.targetSkillId<1))
      throw new Error('原生技能替换映射无效');
    const matches=pairs.filter(pair=>pair.targetSkillId===nativeSkillId);
    if(matches.length>1)throw new Error('原生技能替换逆映射不唯一');
    if(matches.length)nativeSkillId=matches[0].sourceSkillId;
  }
  return {actualSkillId:skillId,nativeSkillId};
}

export function compileCnScenarioSkillBindings({ scenario, binding }) {
  if (binding?.levelSource === 'actor-owned-skills') {
    if (!isCnRuntimeIdentity(scenario) || binding.catalog?.build !== scenario.build ||
        binding.ownedByActor != null || binding.actionLevelsById != null)
      throw new Error('CN actor skill levels require current source without manual contract maps');
    const ownedByActor = {},gradeReplacementsByActor={};
    for (const actor of scenario.actors) {
      const owned = actor.nativeOwnedSkills;
      if (owned?.complete !== true || !owned.levels || typeof owned.levels !== 'object' || Array.isArray(owned.levels))
        throw new Error('CN actor requires complete native owned-skill state');
      for (const [id, level] of Object.entries(owned.levels)) {
        if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(level) || level < 0)
          throw new Error('CN actor owned skill level invalid');
      }
      for (const action of scenario.actions.filter(a => a.actorId === actor.id)) {
        if (Object.prototype.hasOwnProperty.call(owned.levels, action.skillId) && owned.levels[action.skillId] !== action.skillLevel) {
          const candidates=binding.catalog.skills?.filter(skill=>skill.skillId===action.skillId)??[];
          // A source-declared fallback selects its level-one control while
          // retaining the actually owned effective damage level. This is not
          // permission to substitute an arbitrary action configuration.
          const skill=candidates.length===1?candidates[0]:null;
          if(skill?.levelResolution?.fallbackLevel!==1||
              resolveCnSkillConfiguration({skill,owned}).configurationLevel!==action.skillLevel)
            throw new Error('CN action source level conflicts with its owned skill level');
        }
      }
      ownedByActor[actor.id] = structuredClone(owned);
      gradeReplacementsByActor[actor.id]=(actor.cnCultivationAttributes?.gradeAttributes??actor.cnGradeAttributes)?.skillReplacements??[];
    }
    return { ...binding, ownedByActor,gradeReplacementsByActor };
  }
  if (binding?.levelSource !== 'scenario-actions') return binding;
  if (!isCnRuntimeIdentity(scenario) || binding.catalog?.build !== scenario.build ||
      binding.ownedByActor != null || binding.actionLevelsById != null)
    throw new Error('CN scenario skill levels require current source without manual level maps');
  const actionLevelsById = Object.fromEntries(scenario.actions.map(action => {
    if (!Number.isInteger(action.skillId) || !Number.isInteger(action.skillLevel) || action.skillLevel < 1)
      throw new Error('CN scenario action requires an explicit skill level');
    return [action.id, { actorId: action.actorId, skillId: action.skillId, level: action.skillLevel }];
  }));
  return { ...binding, actionLevelsById };
}

export function resolveCnOwnedSkillLevel({skillId,parentSkillId,owned}) {
  if(!Number.isInteger(skillId)||!Number.isInteger(parentSkillId)||owned?.complete!==true||!owned.levels||typeof owned.levels!=='object')
    throw new Error('CN skill level requires a complete owned-skill map and source parent link');
  for(const id of [skillId,...(parentSkillId>0?[parentSkillId]:[])]) {
    if(Object.prototype.hasOwnProperty.call(owned.levels,id)) {
      const level=owned.levels[id];
      if(!Number.isInteger(level)||level<0) throw new Error('CN owned skill level invalid');
      return {level,levelSourceSkillId:id};
    }
  }
  return {level:1,levelSourceSkillId:null};
}

export function resolveCnSkillConfiguration({skill,owned}){
  if(!skill)throw new Error('CN skill configuration source is missing');
  const inherited=resolveCnOwnedSkillLevel({skillId:skill.skillId,parentSkillId:skill.levelResolution?.parentSkillId??0,owned});
  let levels=skill.levels.filter(level=>level.sourceRow.level===inherited.level);
  if(!levels.length&&skill.levelResolution?.fallbackLevel===1&&skill.effectiveDamageLevels?.some(level=>level.effectiveLevel===inherited.level))
    levels=skill.levels.filter(level=>level.sourceRow.level===1);
  if(levels.length!==1)throw new Error('CN inherited skill configuration source missing or ambiguous');
  return {...inherited,configurationLevel:levels[0].sourceRow.level,configuration:levels[0]};
}

export function bindCnSkillDamagePacket(packet,binding) {
  if(!packet.damage?.useNativeSkillLevel) return packet;
  if(!isCnRuntimeBuild(binding?.catalog?.build)||binding.catalog.kind!=='cn-hero-intake-bundle'||
      packet.damage.formulaParameters!=null||packet.sourceIdentity?.skillLevel!=null)
    throw new Error('CN automatic skill-level binding requires current catalog without manual parameters/level');
  const matches=binding.catalog.skills.filter(s=>s.skillId===packet.sourceIdentity.skillId);
  if(matches.length!==1) throw new Error('CN skill source missing or ambiguous');
  const skill=matches[0];
  let resolved;
  if (binding.levelSource === 'scenario-actions') {
    const action = binding.actionLevelsById?.[packet.actionId];
    // A subskill can have its own owned level. Do not assume inheritance here;
    // that path continues to require the complete owned-skill map.
    if (!action || action.actorId !== packet.actorId || action.skillId !== skill.skillId)
      throw new Error('CN scenario level requires an exact action skill; child inheritance needs owned levels');
    resolved = { level: action.level, levelSourceSkillId: action.skillId };
  } else {
    const enemyId=packet.sourceIdentity.nativeEnemyInstanceId,passiveId=packet.sourceIdentity.nativePassiveCastId,
      instanceId=enemyId??passiveId??packet.sourceIdentity.summonedItemInstanceId;
    const instance=instanceId?(enemyId?binding.enemyOwnedById?.[instanceId]:passiveId?binding.passiveOwnedById?.[instanceId]:binding.instanceOwnedById?.[instanceId]):null;
    if(instanceId&&(!instance||instance.actorId!==packet.actorId||instance.skillId!==skill.skillId&&!instance.skillIds?.includes(skill.skillId)))
      throw new Error('CN summoned skill level requires its executed instance state');
    const parentSkillId=skill.levelResolution?.parentSkillId;
    const heroOwned=binding.ownedByActor?.[packet.actorId];
    const liveItemParent=isCnLive35102511Build(binding.catalog.build)&&packet.sourceIdentity.summonedItemInstanceId&&
      instance?.origin?.kind!=='source-pet-summon-behavior'&&parentSkillId>0&&Object.hasOwn(heroOwned?.levels??{},parentSkillId);
    resolved=resolveCnOwnedSkillLevel({skillId:skill.skillId,parentSkillId,
      owned:liveItemParent?heroOwned:instance?.owned??heroOwned});
  }
  // GetSkill(original) resolves the owned level through the grade map, while
  // BaseElement looks up element parameters in the original skill namespace.
  const {nativeSkillId}=resolveCnNativeSkillIdentity({skillId:skill.skillId,
    gradeReplacements:packet.sourceIdentity.nativeEnemyInstanceId?[]:binding.gradeReplacementsByActor?.[packet.actorId]??[]});
  const parameterSkills=binding.catalog.skills.filter(candidate=>candidate.skillId===nativeSkillId);
  const levels=parameterSkills.length===1?parameterSkills[0].effectiveDamageLevels?.filter(l=>l.effectiveLevel===resolved.level)??[]:[];
  const sourceKey=`${packet.sourceIdentity.asset}|${packet.sourceIdentity.localId}`;
  const candidates=levels.flatMap(l=>l.bindings).filter(b=>b.sourceKey===sourceKey);
  if(candidates.length!==1||!candidates[0].formulaIds.includes(packet.damage.nativeFormula?.id))
    throw new Error('CN effective-level damage source/formula binding unavailable');
  const profile=candidates[0];
  return {...packet,damage:{...packet.damage,formulaParameters:[...profile.formulaParameters]},
    sourceIdentity:{...packet.sourceIdentity,skillLevel:resolved.level,levelSourceSkillId:resolved.levelSourceSkillId,
      ...(nativeSkillId!==skill.skillId?{nativeSkillId,parameterSkillId:nativeSkillId}:{}),
      overrideRowIds:profile.overrideRows.map(r=>r.id)}};
}
