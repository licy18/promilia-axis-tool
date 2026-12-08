import {CN_2451868_PLANNING_CATALOG} from '../data/cnCurrentPlanningCatalog';

export const CN_PLANNING_SKILL_LEVEL_SLOTS=CN_2451868_PLANNING_CATALOG.calculationSupport.skillLevelSlots;

// These are explicit reference base levels; the cultivation layer supplies
// source rune increments. Each owned root then reaches the same native binder.
export function resolveCnPlanningSkillLevels(baseline,bonuses={},slots=CN_PLANNING_SKILL_LEVEL_SLOTS) {
  const overrides=baseline.skillBaseLevels??{},issues=[];
  if(!overrides||typeof overrides!=='object'||Array.isArray(overrides))throw new Error('技能基础等级配置需要按来源技能ID保存');
  const ids=new Set(slots.map(s=>String(s.skillId)));
  if(Object.keys(overrides).some(id=>!ids.has(id)))issues.push('技能等级配置包含非当前拥有技能，内部派生动作不能独立升级');
  const baseLevels={},levels={},optionsBySkill={},bonusesBySkill={};
  for(const slot of slots) {
    const base=Object.hasOwn(overrides,slot.skillId)?overrides[slot.skillId]:baseline.skillLevel;
    const bonus=bonuses[slot.systemIndex]??0;
    if(!Number.isSafeInteger(bonus)||bonus<0)throw new Error('星赋技能加级来源无效');
    baseLevels[slot.skillId]=base;levels[slot.skillId]=base+bonus;bonusesBySkill[slot.skillId]=bonus;
    optionsBySkill[slot.skillId]=slot.levels.map(r=>r.level).filter(n=>slot.levels.some(r=>r.level===n+bonus));
    const row=slot.levels.find(r=>r.level===base+bonus);
    if(!Number.isSafeInteger(base)||base<1||!row)
      issues.push(`${slot.label}星赋加级后超过来源技能上限，基础技能等级最高为${Math.max(...optionsBySkill[slot.skillId])}`);
    else if(row.heroRank!==0)issues.push(`${slot.label}含尚未绑定的来源突破前置`);
    else if(row.heroLevel>(baseline.nativePanel?baseline.characterLevel:baseline.referenceCharacterLevel??50))issues.push(`${slot.label}未满足来源角色等级要求`);
  }
  const uniformOptions=(slots[0]?.levels??[]).map(r=>r.level).filter(n=>
    slots.every(s=>optionsBySkill[s.skillId].includes(n)));
  return {baseLevels,levels,bonusesBySkill,optionsBySkill,uniformOptions,maxBaseLevel:Math.max(...uniformOptions),issues,slots,
    independent:Object.keys(overrides).length>0};
}
