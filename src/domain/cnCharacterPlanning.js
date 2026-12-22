import {validateCnPlanningActions,resolveCnPlanningSource,createCnPlanningActionDraft,isCnBossPlanningSnapshot} from './cnPlanningDraft';
import {resolveCnPlanningSkillLevels} from './cnPlanningSkillLevels';
import {createCnCharacterSourceInput} from './cnCharacterSourceInput';
import {resolveCnEnemyPreset} from '../data/cnEnemyPresets';
import legacyCultivationCatalog from '../data/cnCharacterCultivationCatalog.json';
import publicCultivationCatalog from '../data/cn3217420CultivationCatalog.json';
import liveCultivationCatalog from '../data/cn35102511CultivationCatalog.json';
import {CN_LIVE_35102511_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';
import {inspectCnPlanningCultivation,applyCnPlanningCultivation} from './cnPlanningCultivation';
import {createControlledActorTimeline} from '../simulation/runtime/controlledActorTimeline';
import {CN_CONTROLLED_HERO_ACTION_POLICY} from '../simulation/mechanics/cnPlayerSwitchState';
import {CN_ALREADY_IN_FIELD_LOADOUT_POLICY,CN_FIXED_SCENE_LOADOUT_POLICY} from '../simulation/mechanics/cnLoadoutAttributes';
import {getCnPetCommandAction,inspectCnPetPlanning} from './cnPetPlanning';
import {normalizeCnInitialSpecialResources} from './cnHeroSpecialResources';

export const CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL = 2;

const cultivationForSource=sourceSnapshotId=>sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID?liveCultivationCatalog:
  sourceSnapshotId===publicCultivationCatalog.sourceSnapshotId?publicCultivationCatalog:legacyCultivationCatalog;

export function supportsCnPlanningRuntimeSource(source){
  return source.status==='ready'&&
    (!source.historical||isCnBossPlanningSnapshot(source.catalog?.sourceSnapshotId));
}

export function sanitizeCnCapturedOpeningPanel(panel){
  if(panel==null)return null;
  if(typeof panel!=='object'||Array.isArray(panel)||panel.kind!=='captured-opening-panel'||!Array.isArray(panel.attributes))
    throw new Error('开局捕获面板声明格式无效');
  return {
    kind:'captured-opening-panel',
    ...(panel.source?{source:structuredClone(panel.source)}:{}),
    ...(panel.propertyPrecision?{propertyPrecision:panel.propertyPrecision}:{}),
    ...(panel.propertyBounds?{propertyBounds:structuredClone(panel.propertyBounds)}:{}),
    attributes:panel.attributes.map(row=>{
      if(!row||!Number.isInteger(row.id)||(row.id<1000&&!Number.isFinite(row.effectiveValue)))
        throw new Error('开局捕获面板属性条目无效');
      return {
        id:row.id,
        ...(Number.isFinite(row.baseValue)?{baseValue:row.baseValue}:{}),
        ...(Number.isFinite(row.percent)?{percent:row.percent}:{}),
        ...(Number.isFinite(row.extraValue)?{extraValue:row.extraValue}:{}),
        ...(Number.isFinite(row.baseRawValue)?{baseRawValue:row.baseRawValue}:{}),
        ...(Number.isFinite(row.effectiveValue)?{effectiveValue:row.effectiveValue}:{}),
      };
    }),
    ...(panel.elementPropertyIds?{elementPropertyIds:structuredClone(panel.elementPropertyIds)}:{}),
  };
}

function resolveOpeningPanelCultivationBaseline(baseline,cultivationCatalog,characterId,hasOpeningPanel){
  if(baseline.nativePanel||!hasOpeningPanel||!(baseline.nativeLoadout||baseline.ordinaryCritical||(baseline.grade??0)>0))
    return baseline;
  const minRank=cultivationCatalog.tables.talent_rank.find(row=>row.heroId===characterId)?.rank??1;
  return {
    ...baseline,
    nativePanel:1,
    characterLevel:baseline.referenceCharacterLevel??baseline.characterLevel??50,
    talentRank:minRank,
    talentRunes:[],
  };
}

export function inspectCnTeamPlanning(options){
  const current=resolveCnPlanningSource(options.planning),selected=options.teamSlots.filter(slot=>slot.characterId!=null),issues=[];
  const actionIssues = [];
  function addActionIssue(action, reason, message = `动作 ${action.id} ${reason}`) {
    issues.push(message);
    actionIssues.push({ actionId: action.id, reason, message });
  }
  if(selected.length<2||selected.length>3)issues.push('队伍计算需选择二至三位角色');
  if(!supportsCnPlanningRuntimeSource(current))issues.push('队伍计算只接受当前客户端来源');
  const skills=options.actions.filter(action=>action.type==='skill');
  issues.push(...validateCnPlanningActions(options.planning,skills,options.teamSlots));
  for(const action of options.actions){
    if(!['skill','switch'].includes(action.type))addActionIssue(action,'不属于当前队伍输入范围');
    if(!Number.isSafeInteger(action.startMs)||action.startMs<0||action.startMs%20)addActionIssue(action,'需20ms对齐');
    if(action.type==='switch'&&!selected.some(slot=>Number(slot.characterId)===Number(action.targetCharacterId)))
      addActionIssue(action,'切人目标不属于队伍',`切人 ${action.id} 的目标不属于队伍`);
    const hero=current.heroes.find(hero=>hero.characterId===action.actorCharacterId);
    if(action.type==='skill'&&[201,203].includes(hero?.actions.find(row=>row.skillId===action.skillId)?.inputType)) {
      const reason = '队伍入场、退场星携由切人自动生成，请用切人动作安排';
      addActionIssue(action, reason, reason);
    }
  }
  const actors=selected.map(slot=>({id:`actor-${slot.characterId}`,characterId:Number(slot.characterId)}));
  const timeline=createControlledActorTimeline({scenario:{actors,time:{fps:60,durationMs:options.observationMs??39000},
    initialRuntimeState:{controlledActor:{actorId:options.initialActorId??actors[0]?.id}},
    actions:options.actions.filter(action=>action.type==='switch').map(action=>({...action,targetActorId:`actor-${action.targetCharacterId}`}))}});
  for(const action of skills)if(!timeline.intervals.some(window=>window.actorId===`actor-${action.actorCharacterId}`&&
    window.startMs<=action.startMs&&action.startMs<window.endMs))addActionIssue(action,'需在该角色前台窗口释放，请先调整切人时点');
  const supports=selected.map(slot=>{
    const characterId=Number(slot.characterId),hero=current.heroes.find(hero=>hero.characterId===characterId);
    if(!hero)return {supported:false,issues:['队伍角色来源不可用']};
    const first=skills.find(action=>action.actorCharacterId===characterId)??createCnPlanningActionDraft({catalog:current.catalog,
      id:`prepare-${characterId}`,characterId,skillId:hero.normalChain.entrySkillId,startMs:0});
    return inspectCnCharacterPlanning({...options,teamSlots:[slot],actions:[first],playerSwitches:undefined,
      baseline:{...(options.baselinesByCharacter?.[characterId]??options.baseline),
        ...(slot!==selected[0]&&!options.baselinesByCharacter?.[characterId]?{initialSpecialResources:undefined}:{}),
        targetEnemyPreset:options.baseline?.targetEnemyPreset}},{playerSwitchPolicy:CN_CONTROLLED_HERO_ACTION_POLICY});
  });
  for(const support of supports)issues.push(...support.issues);
  const active=selected.findIndex(slot=>Number(slot.characterId)===options.activeCharacterId);
  return {...supports[active<0?0:active],issues:[...new Set(issues)],actionIssues,supported:issues.length===0,
    genericCharacter:true,genericTeam:true,characterId:options.activeCharacterId??Number(selected[0]?.characterId),
    scope:'队伍按各角色前台窗口释放普通动作，切人自动派生可用星携；仍为2米静止默认命中与20ms时钟参考，完整队伍机制验收中'};
}

export function inspectCnCharacterPlanning({planning,actions=[],teamSlots=[],baseline={},baselinesByCharacter,contactAdmission=null,targetAvailableAtMs,playerSwitches,loadoutCatalog,
  petDeployments,petCommands=[],petCatalogue,projectTransport,cnHomeTotems=projectTransport?.cnHomeTotems}={},
  {playerSwitchPolicy=null,allowIdle=false}={}){
  const source=resolveCnPlanningSource(planning),issues=validateCnPlanningActions(planning,actions,teamSlots);
  const cultivationCatalog=cultivationForSource(source.catalog?.sourceSnapshotId);
  let targetEnemyPreset=null;
  try {
    targetEnemyPreset=resolveCnEnemyPreset(source.catalog?.sourceSnapshotId,baseline.targetEnemyPreset);
  } catch(error) {
    issues.push(error.message);
  }
  const selected=teamSlots.filter(slot=>slot.characterId!=null);
  const hero=source.heroes?.find(hero=>hero.characterId===Number(selected[0]?.characterId));
  let initialSpecialResources;
  try {
    initialSpecialResources=normalizeCnInitialSpecialResources(hero?.characterId,
      (baselinesByCharacter?.[hero?.characterId]??baseline).initialSpecialResources,source.catalog?.sourceSnapshotId??null);
  } catch(error) { issues.push(error.message); }
  issues.push(...inspectCnPetPlanning({actions,teamSlots,petDeployments,petCatalogue,sourceSnapshotId:source.catalog?.sourceSnapshotId}));
  if(selected.length!==1||!hero)issues.push('当前参考计算需选择一个观察角色，队伍联动仍在接入');
  if(!supportsCnPlanningRuntimeSource(source))issues.push('该角色通用接口只接受当前客户端来源');
  if(!allowIdle&&!actions.length&&!petCommands.length)issues.push('请先添加来源动作');
  if(actions.some(action=>action.actorCharacterId!==hero?.characterId))issues.push('动作与当前观察角色不一致');
  let capturedOpeningPanel=null;
  if(baseline.capturedOpeningPanel!=null){
    try{capturedOpeningPanel=sanitizeCnCapturedOpeningPanel(baseline.capturedOpeningPanel);}
    catch(error){issues.push(error.message);}
  }
  const hasOpeningPanel=capturedOpeningPanel!==null;
  if(baseline.nativeLoadout&&!baseline.nativePanel&&!hasOpeningPanel)issues.push('灵子和装备需要使用等级与星赐面板');
  if(baseline.ordinaryCritical&&!baseline.nativePanel&&!hasOpeningPanel)issues.push('普通暴击采样需要等级与星赐来源面板');
  if(baseline.nativeLoadout&&!loadoutCatalog)issues.push('正在加载当前客户端装配数据');
  if(!Number.isSafeInteger(baseline.grade??0)||(baseline.grade??0)<0||(baseline.grade??0)>6)issues.push('定弦需在当前来源的零至六弦之间');
  if((baseline.grade??0)>0&&!baseline.nativePanel&&!hasOpeningPanel)issues.push('非零定弦需要使用等级与星赐面板');
  if(playerSwitches)issues.push('该角色实际切人状态仍在接入');
  if(![0,1].includes(baseline.firstPassiveStartup??0))issues.push('第一被动开场选项无效');
  if(![0,1].includes(baseline.npcCombatFrame??1))issues.push('召唤物目标参考选项无效');
  if(!targetEnemyPreset&&baseline.targetToughness!=null&&(!Number.isFinite(baseline.targetToughness)||baseline.targetToughness<1))issues.push('目标韧性需大于或等于1');
  if(!Number.isSafeInteger(baseline.targetShieldValue??0)||(baseline.targetShieldValue??0)<0)issues.push('目标参考护盾需为非负整数');
  for(const [key,minimum] of [['attack',0],['targetDefense',0],['maxHp',0],['initialEnergy',0]]){
    const value=targetEnemyPreset?.stats[key]??baseline[key];
    if(!Number.isFinite(value)||value<minimum||['attack','maxHp'].includes(key)&&value===0)
      issues.push('参考面板数值无效：'+key);
  }
  if(baseline.initialEnergy>100)issues.push('初始能量需在0至100之间');
  if(baseline.referenceCharacterLevel!=null&&(!Number.isSafeInteger(baseline.referenceCharacterLevel)||
    baseline.referenceCharacterLevel<1||baseline.referenceCharacterLevel>100))issues.push('角色参考等级需为1至100的整数');
  if(baseline.actorMaxHp!=null&&(!Number.isFinite(baseline.actorMaxHp)||baseline.actorMaxHp<=0))issues.push('参考自身生命上限需为正数');
  if(!Number.isSafeInteger(baseline.actorInitialHpPercent??100)||baseline.actorInitialHpPercent<1||baseline.actorInitialHpPercent>100)
    issues.push('初始自身生命比例需为1至100的整数');
  if(baseline.actorDefense!=null&&(!Number.isFinite(baseline.actorDefense)||baseline.actorDefense<0))issues.push('参考防御数值无效');
  const resolvedContact=contactAdmission??baseline.contactAdmission??null;
  if(resolvedContact!=null){
    if(typeof resolvedContact!=='object'||Array.isArray(resolvedContact))issues.push('接触准入配置无效');
    else if(resolvedContact.scenePolicy!=null&&!['stationary-single-target-assumed-hit','source-keyframe-contact-admission'].includes(resolvedContact.scenePolicy))
      issues.push('接触准入场景策略无效');
  }
  const resolvedTargetAvailableAtMs=targetAvailableAtMs??baseline.targetAvailableAtMs??0;
  if(typeof resolvedTargetAvailableAtMs!=='number'||!Number.isFinite(resolvedTargetAvailableAtMs)||resolvedTargetAvailableAtMs<0)
    issues.push('目标可攻击出场时刻需为非负有限数');
  let skillPlan,cultivation;
  if(hero?.skillLevelSlots)try{
    // A declared opening star-carry is a separate reference, not an already-fielded input.
    const alreadyInField=baseline.nativeLoadout&&loadoutCatalog?.fixedSceneLoadoutReference?.policy===CN_FIXED_SCENE_LOADOUT_POLICY&&
      selected.length===1&&!playerSwitches&&actions.every(action=>action.type==='skill'&&
        (hero.actions.some(row=>row.skillId===action.skillId&&![201,203].includes(row.inputType))||
          getCnPetCommandAction(hero.characterId,source.catalog.sourceSnapshotId)?.skillId===action.skillId));
    const cultivationBaseline=resolveOpeningPanelCultivationBaseline(baseline,cultivationCatalog,hero.characterId,hasOpeningPanel);
    if(cultivationBaseline.nativePanel&&(!baseline.nativeLoadout||loadoutCatalog))cultivation=inspectCnPlanningCultivation(cultivationBaseline,loadoutCatalog,source.catalog.sourceSnapshotId,
      playerSwitchPolicy??(alreadyInField?CN_ALREADY_IN_FIELD_LOADOUT_POLICY:null),
      {characterId:hero.characterId,sourceCatalog:cultivationCatalog,skillSlots:hero.skillLevelSlots,
        petSelection:petDeployments?.find(row=>row.ownerActorId===`actor-${hero.characterId}`),cnHomeTotems});
    skillPlan=cultivation?.skillPlan??resolveCnPlanningSkillLevels(baseline,{},hero.skillLevelSlots);issues.push(...skillPlan.issues);
  }catch(error){issues.push(error.message);}
  if(!hero?.skillLevelSlots)issues.push('角色技能等级来源尚未接入');
  return {supported:issues.length===0,issues:[...new Set(issues)],cultivation,skillPlan,targetEnemyPreset,initialSpecialResources,skillLevels:skillPlan?.uniformOptions??[],
    talentRanks:cultivationCatalog.tables.talent_rank.filter(row=>row.heroId===hero?.characterId)
      .map(row=>({rank:row.rank,levelLimit:source.catalog?.sourceSnapshotId===publicCultivationCatalog.sourceSnapshotId?null:row.rankLevelLimit})),
    genericCharacter:true,characterId:hero?.characterId,partialReference:true,
    scope:(source.catalog?.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID||baseline.firstPassiveStartup===1)?
      '按本次主控存活状态及原生有效性条件执行第一被动开场参考；第二被动未接线，复杂效果仍需核对，尚未完成整角验收':
      '角色接入中的参考执行；当前未启用开场第一被动，按无预置效果参考；伤害、Buff及资源尚未完整验收'};
}

export function applyCnCharacterBulletSceneReference(input,sceneReference){
  if(input.project.actors[0]?.characterId!==101010||!sceneReference)return input;
  for(const template of input.cnCombatContract.automaticBulletBirths?.templates??[]){
    const reference=sceneReference.templates.find(row=>row.bulletId===template.bulletId);
    for(const [key,value]of Object.entries(reference?.conditions??{})){
      const [branch,index]=key.split(':').map(Number);
      const current=input.cnCombatContract.automaticBulletBirths.catalog.bullets.find(row=>row.bulletId===template.bulletId)?.branches[branch]?.conditions[index];
      const expected=sceneReference.catalog.bullets.find(row=>row.bulletId===template.bulletId)?.branches[branch]?.conditions[index];
      // Preserve the existing empty-obstacle ray reference; retain the
      // current source shooter pose and the declared two-meter target.
      if(value===false&&current?.conditionType?.rawValue===18&&expected?.conditionType?.rawValue===18&&
          current.rayCastDistance===expected.rayCastDistance&&current.eCollisionLayer===expected.eCollisionLayer)
        template.conditions[key]=false;
    }
  }
  return input;
}
export function createCnCharacterPlanningInput(options,source,loadoutCatalog=options.loadoutCatalog,sceneReference=null,actorContext={}){
  options={...options,loadoutCatalog};
  const support=inspectCnCharacterPlanning(options,actorContext);
  if(!support.supported)throw new Error(support.issues.join('；'));
  if(source.bundle.hero.id!==support.characterId||source.sourceSnapshotId!==options.planning.source.sourceSnapshotId)
    throw new Error('角色来源缓存与当前规划不一致');
  const target=support.targetEnemyPreset;
  const baseline=target?{...options.baseline,...target.stats,targetJointStrikeEnemyId:null}:options.baseline;
  const planningHero=resolveCnPlanningSource(options.planning).heroes.find(row=>row.characterId===support.characterId);
  const sourceRoster=planningHero?{...source.roster,characters:source.roster.characters.map(row=>row.characterId===support.characterId?
    {...row,actions:[...row.actions,...(planningHero.actions??[]).filter(action=>!row.actions.some(existing=>existing.skillId===action.skillId))]}:row)}:source.roster;
  const input=createCnCharacterSourceInput({...source,roster:sourceRoster,actions:options.actions,observationMs:options.observationMs,
    contactAdmission:options.contactAdmission??options.baseline?.contactAdmission??null,
    petCommandEnabled:options.petDeployments?.some(row=>row.ownerActorId===`actor-${support.characterId}`),
    allowIdle:actorContext.allowIdle===true||options.petCommands?.length>0,baseline:{...baseline,
    skillBaseLevels:support.skillPlan.levels,characterLevel:options.baseline.nativePanel?
      options.baseline.characterLevel:options.baseline.referenceCharacterLevel??50}});
  if(input.cnCombatContract.sourceInputSequence?.inputs?.length){
    const byId=new Map(options.actions.map(action=>[action.id,action]));
    input.cnCombatContract.sourceInputSequence.inputs=input.cnCombatContract.sourceInputSequence.inputs.map(item=>{
      const action=byId.get(item.actionId),sourceInputType=action?.inputType??item.inputType;
      const runtimeInputType=sourceInputType===101?7:sourceInputType===301?11:sourceInputType;
      return {...item,inputType:runtimeInputType,skillId:action?.skillId??item.skillId,
        ...(sourceInputType===101||sourceInputType===301||sourceInputType===209?{sourceSlot:sourceInputType}:{}),
        ...(action?.actionKind?{actionKind:action.actionKind}:{}),};
    });
  }
  applyCnCharacterBulletSceneReference(input,sceneReference);
  if(options.normalChainAuto){
    const definition=source.roster.characters[0].normalChain,request=options.normalChainAuto,last=options.actions.at(-1);
    const windowChain=request.policy==='source-window-bounded-normal-inputs';
    if(!windowChain&&!definition.repeatCounters?.length||!definition.normalSkillIds?.length||request.seedActionId!==last?.id||last.skillId!==definition.entrySkillId||
      !Array.isArray(request.ids)||request.ids.length<definition.maxInputs||request.ids[0]!==request.seedActionId)
      throw new Error('资源连段缺少当前来源的普攻入口或输入身份');
    const counters=definition.repeatCounters??[];
    input.cnCombatContract.sourceInputSequence.autoNormalChain={policy:windowChain?'source-window-bounded-normal-inputs':'source-resource-bounded-normal-inputs',
      seedActionId:request.seedActionId,actionIds:request.ids.slice(0,definition.maxInputs),
      normalSkillIds:definition.normalSkillIds,counterElementIds:[...new Set(counters.map(counter=>counter.elementId))],
      dispelSourceKeys:[...new Set(counters.map(counter=>counter.dispelSourceKey))]};
  }
  input.project.enemy.stats.maxHp=baseline.maxHp;
  input.cnCombatContract.targetAvailableAtMs=options.targetAvailableAtMs??options.baseline?.targetAvailableAtMs??0;
  if(target){
    const parameterSource=target.abyss?'cn-public-abyss-room':'cn-public-enemy-template';
    Object.assign(input.project.enemy,{name:target.name,level:target.level,baselineSource:parameterSource});
    if(target.abyss)input.project.enemy.stats.attack=target.enemyAttack;
    if(target.hpBars) input.project.enemy.hpBars=target.hpBars;
    input.project.metadata.targetEnemyPreset=target;
    Object.assign(input.cnCombatContract.weakBreakReference, target.weakBreak, {
      parameterSource,
    });
    if(target.jointStrikeTarget)input.cnCombatContract.weakBreakReference.jointStrikeTarget=target.jointStrikeTarget;
  }
  input.project.metadata.planningAdapter={genericCharacter:true,characterId:support.characterId,scope:support.scope,
    actionPresentations:source.actionPresentations,
    actions:options.actions.map(action=>({actionId:action.id,skillId:action.skillId,sourceIdentity:action.timingSourceIdentity,editingDurationMs:action.durationMs})),
    inputSkillNames:Object.fromEntries(resolveCnPlanningSource(options.planning).heroes.find(hero=>hero.characterId===support.characterId)
      .actions.map(action=>[action.skillId,action.name]))};
  const cultivationCatalog=cultivationForSource(source.sourceSnapshotId);
  const sourceCatalog=source.gradeSource?{...cultivationCatalog,gradeSourcesByHero:{[support.characterId]:source.gradeSource}}:cultivationCatalog;
  if(input.cnCombatContract.actionLayerBindings?.nativeLayerState)
    input.cnCombatContract.actionLayerBindings.nativeLayerState.healingPropertyDefaults=Object.fromEntries(
      sourceCatalog.tables.battle_info.filter(row=>[23,24].includes(row.attrVal)&&row.attrDefault!==-10000).map(row=>[row.attrVal,row.attrDefault]));
  const capturedOpeningPanel=sanitizeCnCapturedOpeningPanel(baseline.capturedOpeningPanel??null);
  const cultivationBaseline=resolveOpeningPanelCultivationBaseline(baseline,cultivationCatalog,support.characterId,capturedOpeningPanel!==null);
  const result=applyCnPlanningCultivation(input,cultivationBaseline,loadoutCatalog,{characterId:support.characterId,sourceCatalog,
    skillSlots:support.skillPlan.slots,playerSwitchPolicy:support.cultivation?.actor.playerSwitchPolicy,
    petSelection:options.petDeployments?.find(row=>row.ownerActorId===`actor-${support.characterId}`),
    cnHomeTotems:options.cnHomeTotems??options.projectTransport?.cnHomeTotems});
  if(Object.keys(support.initialSpecialResources).length)
    result.project.actors[0].initialSpecialResources=support.initialSpecialResources;
  if(capturedOpeningPanel){
    const actor=result.project.actors[0];
    actor.cnReferenceAttributes=structuredClone(capturedOpeningPanel);
    actor.baselineSource='captured-opening-panel';
    const openingValue=id=>capturedOpeningPanel.attributes.find(a=>a.id===id)?.effectiveValue;
    const openingMaxHp=openingValue(5);
    if(Number.isFinite(openingMaxHp)&&openingMaxHp>0){
      actor.stats={...actor.stats,maxHp:openingMaxHp};
      const hpBaseline=result.cnCombatContract.actorHpBaselines?.[actor.id];
      if(hpBaseline){
        const hpPercent=hpBaseline.initialHpPercent??baseline.actorInitialHpPercent??100;
        result.cnCombatContract.actorHpBaselines[actor.id]={
          ...hpBaseline,
          maxHp:openingMaxHp,
          initialHp:hpPercent===100?openingMaxHp:Math.max(1,Math.floor(openingMaxHp*hpPercent/100)),
        };
      }
    }
    if(result.project.metadata?.planningAdapter?.cultivation){
      result.project.metadata.planningAdapter.cultivation={
        ...result.project.metadata.planningAdapter.cultivation,
        staticAttributeSource:'captured-opening-panel',
        ...(Number.isFinite(openingValue(1))?{attack:openingValue(1)}:{}),
        ...(Number.isFinite(openingValue(229))?{mastery:openingValue(229)}:{}),
        ...(Number.isFinite(openingValue(230))?{breakValue:openingValue(230)}:{}),
      };
    }
  }
  return result;
}
