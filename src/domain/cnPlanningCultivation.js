import cultivationCache from '../data/cnXiaoyuCultivation.json';
import {projectCnPlanningSourceData} from '../data/cnPlanningSourceData';
import {resolveCnPlanningSkillLevels,CN_PLANNING_SKILL_LEVEL_SLOTS} from './cnPlanningSkillLevels';
import {compileCnCultivationAttributes} from '../simulation/mechanics/cnCultivationAttributes';
import {CN_SUPPORTED_XIAOYU_GRADES,compileCnGradeAttributes} from '../simulation/mechanics/cnGradeAttributes';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';
import {normalizeCnHeroFavorabilityLevel,normalizeCnPetFavorabilityLevel,normalizeCnHomeTotems} from './cnPanelCultivation';

export const CN_PLANNING_TALENT_RANKS=cultivationCache.tables.talent_rank.map(r=>({rank:r.rank,levelLimit:r.rankLevelLimit}));
export function inspectCnPlanningCultivation(baseline,loadoutCatalog,sourceSnapshotId=cultivationCache.sourceSnapshotId,playerSwitchPolicy=null,
  {characterId=101010,sourceCatalog=cultivationCache,skillSlots=CN_PLANNING_SKILL_LEVEL_SLOTS,petSelection,cnHomeTotems}={}) {
  const catalog=projectCnPlanningSourceData(sourceCatalog,sourceSnapshotId);
  if(loadoutCatalog)loadoutCatalog=projectCnPlanningSourceData(loadoutCatalog,sourceSnapshotId);
  if(!Number.isSafeInteger(baseline.characterLevel)||baseline.characterLevel<1||baseline.characterLevel>100)
    throw new Error('角色等级需在当前来源的1至100级之间');
  const actor={characterId,level:baseline.characterLevel,
    cultivation:{rank:baseline.talentRank,grade:baseline.grade??0,breakLevel:0,runeIds:baseline.talentRunes??[]}};
  if(baseline.nativePanel===1&&sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID&&!baseline.capturedOpeningPanel){
    const heroFavorabilityLevel=normalizeCnHeroFavorabilityLevel(characterId,baseline.heroFavorabilityLevel);
    const petFavorabilityLevel=normalizeCnPetFavorabilityLevel(petSelection?.petFavorabilityLevel);
    const totems=normalizeCnHomeTotems(cnHomeTotems);
    if(heroFavorabilityLevel||petFavorabilityLevel!==null||Object.values(totems.levelsByBuildId).some(Boolean))
      actor.cnPanelCultivation={heroFavorabilityLevel,petSelection:{petId:petSelection?.petId,petFavorabilityLevel},cnHomeTotems:totems};
  }
  if(playerSwitchPolicy!=null)actor.playerSwitchPolicy=playerSwitchPolicy;
  if(![0,1,2].includes(baseline.ordinaryCritical??0))throw new Error('普通暴击模式无效');
  if(baseline.ordinaryCritical===1){
    if(!Number.isSafeInteger(baseline.ordinaryCriticalSeed)||baseline.ordinaryCriticalSeed<0||baseline.ordinaryCriticalSeed>4294967295)
      throw new Error('普通暴击种子需为0至4294967295的整数');
    actor.loadoutCriticalPolicy='native-random-sample';actor.ordinaryCriticalSeed=baseline.ordinaryCriticalSeed;
  }else if(baseline.ordinaryCritical===2){
    actor.loadoutCriticalPolicy='expected-critical-reference';
  }
  if(baseline.nativeLoadout) {
    if(!baseline.nativePanel)throw new Error('灵子和装备需要使用等级与星赋面板');
    actor.loadout={nativeEquipment:structuredClone(baseline.nativeEquipment??[]),soulessenceId:baseline.soulessenceId??null,
      soulessenceLevel:baseline.soulessenceLevel,soulessenceRank:baseline.soulessenceRank,soulessenceGrade:baseline.soulessenceGrade};
    actor.loadoutCriticalPolicy??='non-critical-reference';
  }
  const panel=compileCnCultivationAttributes({actor,catalog,loadoutCatalog});
  const value=id=>panel.attributes.find(a=>a.id===id)?.effectiveValue;
  const skillPlan=resolveCnPlanningSkillLevels(baseline,panel.skillLevelBonuses,skillSlots);
  for(const issue of panel.loadout?.issues??[]) {
    const entry=panel.loadout.equipment.mergedSkillEntries.find(e=>e.skillEntryId===issue.skillEntryId);
    const set=loadoutCatalog?.tables.accessory_set.find(r=>r.id===issue.setId);
    const messages={
      'soulessence-skill-execution-pending':`${panel.loadout.soulessence?.item.displayName??'灵子'}的技能效果尚未接入`,
      'soulessence-profession-binding-pending':'该灵子的定位限制尚未支持',
      'equipment-set-skill-execution-pending':`${set?.displayName||'该套装'}四件套效果尚未接入`,
      'equipment-grade-skill-execution-pending':`${entry?.row.displayName||'该品阶词条'}的触发效果尚未接入`,
      'equipment-special-entry-merge-pending':`${entry?.row.displayName||'该特殊词条'}的合并规则尚未接入`,
      'loadout-cooldown-execution-pending':`${issue.name||'冷却缩减'}尚未参与动作调度`,
      'loadout-weakness-skill-tags-pending':'架势条破坏效率的技能标签适用范围尚未核对',
    };
    skillPlan.issues.push(`装配效果尚未完整接入：${messages[issue.code]??issue.code}`);
  }
  const row=catalog.tables.talent_rank.find(r=>r.heroId===characterId&&r.rank===baseline.talentRank);
  const runeIds=row.rankBreakthroughItem.split('|').filter(Boolean).map(Number);
  return {actor,panel,...skillPlan,skillPlan,attack:value(1),defense:value(3),mastery:value(229),breakValue:value(230),maxHp:value(5),
    runeOptions:[...new Set(runeIds)].map(id=>{const row=catalog.tables.talent_rune.find(r=>r.id===id);
      const nodes=runeIds.flatMap((value,index)=>value===id?[index+1]:[]);
      const names={1:'攻击',3:'防御',5:'生命',229:'超限强度'};
      const attrs=row.runeAttribute.split('|').filter(Boolean).map(pair=>{const [id,value]=pair.split('#').map(Number);return `${names[id]??'属性'}+${value}`;});
      const skills=row.runeSkill.split('|').filter(Boolean).map(pair=>{const [slot,value]=pair.split('#').map(Number);return `${['普攻','战技','终结技','入场技'][slot]??'技能'}等级+${value}`;});
      return {id,count:nodes.length,attributes:row.runeAttribute,skill:row.runeSkill,label:`节点${nodes.join('／')}：${[...attrs,...skills].join('，')}`};})};
}

export function applyCnPlanningCultivation(input,baseline,loadoutCatalog,
  {characterId=101010,sourceCatalog=cultivationCache,skillSlots=CN_PLANNING_SKILL_LEVEL_SLOTS,playerSwitchPolicy=null,petSelection,cnHomeTotems}={}) {
  const sourceSnapshotId=input.gameData.sourceSnapshot?.id;
  const catalog=projectCnPlanningSourceData(sourceCatalog,sourceSnapshotId);
  if(loadoutCatalog)loadoutCatalog=projectCnPlanningSourceData(loadoutCatalog,sourceSnapshotId);
  const grade=baseline.grade??0,actor=input.project.actors[0],c=input.cnCombatContract;
  if(actor.characterId!==characterId)throw new Error('培养来源与当前观察角色不一致');
  if(!CN_SUPPORTED_XIAOYU_GRADES.includes(grade))throw new Error('定弦需在当前来源的零至六弦之间');
  if(grade>0||baseline.nativePanel) {
    actor.cultivation={...(actor.cultivation??{}),grade};
    input.gameData.nativeCultivationCatalog=structuredClone(catalog);
    c.actorGradeSource='scenario-actors';c.actionLayerBindings.gradeByActor={[actor.id]:grade};
    for(const map of [c.targetInjections?.contextsByActor,c.automaticWindConsumption?.damageByActor,c.automaticLightConsumption?.contextsByActor])
      for(const context of Object.values(map??{})) {
        const damage=context.damage??context;
        if(damage.formulaContext)damage.formulaContext={...damage.formulaContext,selfActorId:actor.id,sourceActorId:actor.id,sourceHeroGrade:grade};
      }
    input.project.metadata.planningAdapter.grade=grade;
  }
  if(grade>0) {
    const declaration=compileCnGradeAttributes({actor,catalog});
    if(declaration.initialElementRuntime==='native-source-preload') {
      c.actionLayerBindings.gradeInitialization={policy:'source-current-grade-initial-elements-reference',sourceSnapshotId:catalog.sourceSnapshotId,
        initializedAtMs:0,actors:[{actorId:actor.id,grade,elementIds:[...declaration.initialElementIds]}]};
      input.project.metadata.planningAdapter.initialGradeElements={policy:c.actionLayerBindings.gradeInitialization.policy,
        serverReceiptObserved:false,orderReference:'定弦元素按本级列表预载一次，然后启动第一被动和动作'};
    } else if(declaration.initialElementRuntime==='unbound-source')throw new Error('定弦初始化元素来源尚未加载');
    if(declaration.initialElementRuntime==='curated-before-damage'){
    c.initialHeroGradeElements={policy:'preloaded-source-declared-reference',sourceSnapshotId:catalog.sourceSnapshotId,
      actors:[{actorId:actor.id,initializedAtMs:0,controlled:true,elementIds:[...declaration.initialElementIds]}]};
    if(c.automaticWindMarks?.refundObserver)c.automaticWindMarks.refundObserver.admissionPolicy='no-extra-immunity-reference';
    input.project.metadata.planningAdapter.initialGradeElements={policy:c.initialHeroGradeElements.policy,serverReceiptObserved:false,
      damageEventTiming:'先生成本次伤害，再触发扣血前事件；新会心Buff影响后续伤害'};
    }
  }
  const selection=baseline.nativePanel?inspectCnPlanningCultivation(baseline,loadoutCatalog,sourceSnapshotId,playerSwitchPolicy??c.playerSwitches?.actionPolicy,
    {characterId,sourceCatalog,skillSlots,petSelection,cnHomeTotems}):null;
  const hpPercent=baseline.actorInitialHpPercent??100;
  if(!Number.isSafeInteger(hpPercent)||hpPercent<1||hpPercent>100)throw new Error('初始自身生命比例需为1至100的整数');
  if(hpPercent!==100){
    const maxHp=selection?.maxHp??baseline.actorMaxHp??10000;
    if(!Number.isFinite(maxHp)||maxHp<=0)throw new Error('初始生命需要当前角色的实际面板上限');
    (c.actorHpBaselines??={})[actor.id]={initialHp:Math.max(1,Math.floor(maxHp*hpPercent/100)),maxHp,
      source:'declared-injured-actor-health-reference',initialHpPercent:hpPercent};
  }
  const skillPlan=selection?.skillPlan??resolveCnPlanningSkillLevels(baseline,{},skillSlots);
  if(skillPlan.issues.length)throw new Error(skillPlan.issues.join('；'));
  const available=new Set(input.gameData.heroBundles[0].skills.map(s=>s.skillId));
  const levels=Object.fromEntries(Object.entries(skillPlan.levels).filter(([id])=>available.has(Number(id))));
  if(c.nativeSkillBindings?.levelSource==='actor-owned-skills')actor.nativeOwnedSkills={complete:true,levels:{...actor.nativeOwnedSkills?.levels,...levels}};
  for(const next of c.automaticActionBridges?.successors??[])next.skillLevelSource='actor-owned';
  for(const action of input.project.actions)if(levels[action.skillId]!=null)action.skillLevel=levels[action.skillId];
  input.project.metadata.planningAdapter.skillConfiguration={baseLevels:{...skillPlan.baseLevels},levels:{...skillPlan.levels},
    runeBonuses:{...skillPlan.bonusesBySkill},independent:skillPlan.independent,
    slots:skillSlots.map(s=>({skillId:s.skillId,label:s.label,source:s.source}))};
  if(!selection)return input;
  if(input.gameData.sourceSnapshot?.id!==catalog.sourceSnapshotId)throw new Error('培养目录与当前规划来源不匹配');
  actor.level=selection.actor.level;actor.staticScope='native-cultivation';actor.cultivation=structuredClone(selection.actor.cultivation);
  if(selection.actor.cnPanelCultivation)actor.cnPanelCultivation=selection.actor.cnPanelCultivation;
  if(selection.actor.loadoutCriticalPolicy)actor.loadoutCriticalPolicy=selection.actor.loadoutCriticalPolicy;
  if(selection.actor.ordinaryCriticalSeed!=null)actor.ordinaryCriticalSeed=selection.actor.ordinaryCriticalSeed;
  if(selection.actor.loadout) {
    if(selection.actor.playerSwitchPolicy)actor.playerSwitchPolicy=selection.actor.playerSwitchPolicy;
    actor.loadout=structuredClone(selection.actor.loadout);actor.loadoutCriticalPolicy=selection.actor.loadoutCriticalPolicy;
    input.gameData.nativeLoadoutCatalog=structuredClone(loadoutCatalog);
    if(selection.panel.loadout.resolvedEffects.length) {
      if(selection.panel.loadout.resolvedEffects.some(e=>e.profile.nativeBeforeSkillEffects?.policy==='source-before-skill-shared-shield-reference'))
        c.shieldPolicy='native-ordered';
      c.automaticLoadoutElements={policy:'preloaded-source-declared-reference',sourceSnapshotId:catalog.sourceSnapshotId,
        initializedAtMs:0,clockPolicy:'unscaled-reference',eventSource:c.playerSwitches?'source-actions-damage-and-player-switch':'source-actions-and-damage-output',
        ...(c.playerSwitches?{switchEventPolicy:'source-player-switch-lifecycle-reference'}:{}),
        independentEventPolicy:'source-owner-reference',catalog:{...loadoutCatalog.effects,
          sets:selection.panel.loadout.resolvedEffects.filter(e=>e.origin==='equipment-set').map(e=>e.profile),
          gradeSkills:selection.panel.loadout.resolvedEffects.filter(e=>e.origin!=='equipment-set').map(e=>e.profile)}};
      input.project.metadata.planningAdapter.loadoutEffects={policy:c.automaticLoadoutElements.policy,serverReceiptObserved:false,
        clockPolicy:c.automaticLoadoutElements.clockPolicy,independentEventPolicy:c.automaticLoadoutElements.independentEventPolicy};
    }
  }
  actor.baselineSource='current-cultivation-level-and-talent';
  input.gameData.nativeCultivationCatalog=structuredClone(catalog);
  input.project.metadata.planningAdapter.cultivation={level:actor.level,talentRank:actor.cultivation.rank,runeIds:actor.cultivation.runeIds,
    grade,breakLevel:0,attack:selection.attack,mastery:selection.mastery,breakValue:selection.breakValue,skillLevels:levels,
    scope:characterId===101010?'等级、星赋和零至六弦已接入；装配按当前配置的来源属性聚合，未支持效果明确阻止计算。定弦初始元素按来源声明预载，服务端模块及回执尚未对照。':
      `等级、星赋和当前${grade}弦参考；定弦初始化与装配按实际来源检查，未支持效果明确阻止计算。`,secondPassiveWired:false};
  return input;
}
