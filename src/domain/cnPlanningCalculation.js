import { validateCnPlanningActions, resolveCnPlanningSource } from './cnPlanningDraft';
import {createCnWeakBreakReference,createCnReferenceTargetShields} from './cnCharacterSourceInput';
import { CN_2451868_PLANNING_CATALOG as CN_CURRENT_PLANNING_CATALOG } from '../data/cnCurrentPlanningCatalog';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../simulation/compiler/cnSourceSnapshot';
import {inspectCnPlanningCultivation,applyCnPlanningCultivation} from './cnPlanningCultivation';
import {CN_SUPPORTED_XIAOYU_GRADES} from '../simulation/mechanics/cnGradeAttributes';
import {resolveCnPlanningSkillLevels} from './cnPlanningSkillLevels';
import {cloneCnPlanningSourceData,getCnPlanningSourceProfile} from '../data/cnPlanningSourceData';
import {CN_CONTROLLED_HERO_ACTION_POLICY} from '../simulation/mechanics/cnPlayerSwitchState';
import {inspectCnCharacterPlanning,inspectCnTeamPlanning,CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL} from './cnCharacterPlanning';
import {CN_PANEL_CULTIVATION_DEFAULTS} from './cnPanelCultivation';

export {CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL};
export {CN_HERO_SPECIAL_RESOURCES,getCnHeroSpecialResources} from './cnHeroSpecialResources';

export const CN_PLANNING_REFERENCE_BASELINE = Object.freeze({ attack: 1000, actorDefense:1000, actorMaxHp:10000, actorInitialHpPercent:100, targetDefense: 0, targetToughness:10000, targetShieldValue:0,
  targetJointStrikeEnemyId:null,targetEnemyPreset:null,maxHp: 100000, skillLevel: 1, initialEnergy:0,
  nativePanel:0,characterLevel:50,talentRank:5,talentRunes:[],grade:0,skillBaseLevels:Object.freeze({}),skillTimelineEnabled:1,npcCombatFrame:1,firstPassiveStartup:0,
  nativeLoadout:0,nativeEquipment:Object.freeze([]),soulessenceId:null,soulessenceLevel:1,soulessenceRank:1,soulessenceGrade:0,
  ordinaryCritical:0,ordinaryCriticalSeed:12345,...CN_PANEL_CULTIVATION_DEFAULTS.baseline });
const profiles=CN_CURRENT_PLANNING_CATALOG.calculationSupport.skillProfiles;

export function inspectCnPlanningCalculation({ planning, actions = [], teamSlots = [], baseline = {},loadoutCatalog,inputPolicy='auto',playerSwitches,baselinesByCharacter,initialActorId,activeCharacterId,observationMs,
  petDeployments,petCommands,petCatalogue,projectTransport,cnHomeTotems } = {}) {
  const panelOptions={petDeployments,petCommands,petCatalogue,projectTransport,cnHomeTotems};
  if(teamSlots.filter(slot=>slot.characterId!=null).length>1)return inspectCnTeamPlanning({planning,actions,teamSlots,baseline,loadoutCatalog,baselinesByCharacter,initialActorId,activeCharacterId,observationMs,...panelOptions});
  if(planning?.source?.mechanicsBuild===CN_PUBLIC_BETA_BUILD||
      isCnLive35102511Build(planning?.source?.mechanicsBuild)||
      teamSlots.some(slot=>slot.characterId!=null&&Number(slot.characterId)!==101010))
    return inspectCnCharacterPlanning({planning,actions,teamSlots,baseline,baselinesByCharacter,playerSwitches,loadoutCatalog,...panelOptions});
  const issues = validateCnPlanningActions(planning, actions, teamSlots);
  if(baseline.firstPassiveStartup===1&&playerSwitches)issues.push('开场第一被动当前按固定主控参考，切人时序尚未接入');
  const source = resolveCnPlanningSource(planning);
  let cultivation;
  if(!CN_SUPPORTED_XIAOYU_GRADES.includes(baseline.grade??0))issues.push('定弦需在当前来源的零至六弦之间');
  if(![0,1].includes(baseline.skillTimelineEnabled??1))issues.push('技能镜头参考需选择启用或跳过');
  if(![0,1].includes(baseline.npcCombatFrame??1))issues.push('召唤物目标参考选项无效');
  if(baseline.nativeLoadout&&!baseline.nativePanel)issues.push('灵子和装备需要使用等级与星赐面板');
  if(baseline.ordinaryCritical&&!baseline.nativePanel)issues.push('普通暴击采样需要等级与星赐来源面板');
  if(baseline.nativeLoadout&&!loadoutCatalog)issues.push('正在加载当前客户端装配数据');
  if(baseline.nativePanel&&(!baseline.nativeLoadout||loadoutCatalog))try{cultivation=inspectCnPlanningCultivation(baseline,loadoutCatalog,source.catalog?.sourceSnapshotId,playerSwitches?.actionPolicy);issues.push(...cultivation.issues);}catch(error){issues.push(error.message);}
  const normal=actions.length>0&&actions.every(a=>a.skillId===10101001);
  const entryReference=inputPolicy!=='source-windows'&&actions.length===1&&actions[0].skillId===CN_CURRENT_PLANNING_CATALOG.calculationSupport.entryReference?.skillId;
  const entryActions=actions.filter(a=>a.skillId===10101021);
  const dodgeActions=actions.filter(a=>[10101014,10101024].includes(a.skillId));
  const firstAction=[...actions].sort((a,b)=>a.startMs-b.startMs)[0];
  const controlled=playerSwitches?.actionPolicy===CN_CONTROLLED_HERO_ACTION_POLICY;
  if(playerSwitches!=null&&(!controlled||inputPolicy!=='source-windows'))issues.push('实际切人需使用受控角色来源窗口模式');
  if(controlled) {
    const inputs=Array.isArray(playerSwitches.inputs)?playerSwitches.inputs:[],roster=Array.isArray(playerSwitches.roster)?playerSwitches.roster:[];
    if(!Array.isArray(playerSwitches.inputs)||!roster.length||playerSwitches.sourceSnapshotId!==CN_CURRENT_PLANNING_CATALOG.sourceSnapshotId||
        playerSwitches.sourceSnapshotId!==source.catalog?.sourceSnapshotId)issues.push('实际切人需绑定当前来源、队伍与输入');
    for(const entry of entryActions)if(!inputs.some(i=>i.entryActionId===entry.id&&i.timeMs===entry.startMs&&
        roster.some(r=>r.slot===i.targetSlot&&r.characterId===entry.actorCharacterId&&r.actorId===`actor-${entry.actorCharacterId}`)))
      issues.push('每次入场都需有同刻、同角色的切人请求');
    if(inputs.some(i=>!Number.isSafeInteger(i.timeMs)||i.timeMs<0||i.timeMs%20||i.timeMs+10000>=40000))
      issues.push('实际切人需20ms对齐，含尾段观察的轴长须短于40秒');
  }
  if(!controlled&&entryActions.length&&(entryActions.length!==1||firstAction!==entryActions[0]))issues.push('入场技须作为初始入场动作；轴中再次入场需要实际切人调度，请开启切人状态计算');
  if(entryReference&&(actions[0].startMs%20!==0||actions[0].startMs+9000>=40000))issues.push('入场技参考需20ms对齐且含生命周期观察的轴长短于40秒');
  const heavyOrdered=[...actions].sort((a,b)=>a.startMs-b.startMs);
  const ordinaryHeavyChain=actions.length>=1&&heavyOrdered[0].skillId===10101010&&
    actions.every(a=>[10101001,10101010].includes(a.skillId));
  if(ordinaryHeavyChain&&(heavyOrdered.some(a=>a.startMs%20!==0)||heavyOrdered.at(-1).startMs+8000>=40000))
    issues.push('普通重击参考需20ms对齐且轴长短于40秒');
  const enhancedNormalHeavyChain=actions.length>=3&&heavyOrdered[0].skillId===10101013&&heavyOrdered[1].skillId===10101001&&heavyOrdered.slice(1).every(a=>[10101001,10101010].includes(a.skillId))&&heavyOrdered.some(a=>a.skillId===10101010);
  const enhancedNormalChain=enhancedNormalHeavyChain||actions.length>=2&&actions.length<=4&&heavyOrdered[0].skillId===10101013&&heavyOrdered.slice(1).every(a=>a.skillId===10101001);
  const normalHeavyChain=actions.length===6&&heavyOrdered.slice(0,5).every(a=>a.skillId===10101001)&&heavyOrdered[5].skillId===10101010;
  const heavyChain=actions.length===2&&[10101012,10101013].includes(heavyOrdered[0].skillId)&&heavyOrdered[1].skillId===10101010;
  const profileOnly=actions.every(a=>profiles[a.skillId]);
  const overlapsReference=heavyOrdered.some((a,i)=>i>0&&profiles[heavyOrdered[i-1].skillId]&&
    a.startMs<heavyOrdered[i-1].startMs+profiles[heavyOrdered[i-1].skillId].referenceExecutionWindowMs);
  const freeInputChain=(actions.length>1||inputPolicy==='source-windows'&&actions.length===1||dodgeActions.length>0)&&actions.every(a=>[10101001,10101010,10101012,10101013,10101014,10101024,10101021].includes(a.skillId))&&
    (inputPolicy==='source-windows'||dodgeActions.length>0||entryActions.length>0||overlapsReference&&!heavyChain||!normal&&!ordinaryHeavyChain&&!enhancedNormalChain&&!normalHeavyChain&&!heavyChain&&!profileOnly||
      normal&&actions.length>CN_CURRENT_PLANNING_CATALOG.calculationSupport.normalChain.maxInputs);
  if(freeInputChain&&(heavyOrdered.some(a=>a.startMs%20!==0)||heavyOrdered.at(-1).startMs+10000>=40000))
    issues.push('来源窗口混排参考需20ms对齐，含尾段观察的轴长须短于40秒');
  if(enhancedNormalChain&&!freeInputChain&&(heavyOrdered[1].startMs<heavyOrdered[0].startMs+9000||heavyOrdered.some(a=>a.startMs%20!==0)||heavyOrdered.at(-1).startMs+6500>=40000))
    issues.push('增强普攻参考需在终结技9000ms参考窗口后开始，使用20ms网格且轴长短于40秒');
  if(actions.some(a=>a.skillId===10101010)&&!heavyChain&&!normalHeavyChain&&!enhancedNormalHeavyChain&&!ordinaryHeavyChain&&!freeInputChain)issues.push('当前重击参考支持一至三次普通重击，或已接入的技能/普攻后重击链');
  if(normalHeavyChain&&(heavyOrdered.some(a=>a.startMs%20!==0)||Math.max(heavyOrdered[4].startMs+6500,heavyOrdered[5].startMs+4200)>=40000))
    issues.push('五段接重击的共享参考时钟需20ms对齐，轴长须短于40秒');
  if(heavyChain&&(heavyOrdered[1].startMs<=heavyOrdered[0].startMs||Math.max(heavyOrdered[0].startMs+profiles[heavyOrdered[0].skillId].referenceExecutionWindowMs,heavyOrdered[1].startMs+4000)+200>=40000))
    issues.push('重击输入须晚于前置技能，参考轴需短于40秒');
  if(actions.some(a=>a.skillId===10101001)&&!normal&&!normalHeavyChain&&!enhancedNormalChain&&!ordinaryHeavyChain&&!freeInputChain)issues.push('普攻参考支持普通五段、已接入的技能混合链或普通重击三连爆发后普攻');
  if(normal&&!freeInputChain&&actions.length>CN_CURRENT_PLANNING_CATALOG.calculationSupport.normalChain.maxInputs)
    issues.push('页面普攻目前支持一次A1→A5参考链；后续循环和混合动作仍待接入');
  if(normal&&actions.length===5&&Math.max(...actions.map(a=>a.startMs))+6500>=40000)
    issues.push('五段普攻参考含获风与独立尾段观察，轴长须短于40秒');
  if (!getCnPlanningSourceProfile(source.catalog?.sourceSnapshotId)) issues.push('该来源尚无已绑定计算模板，历史草稿保持可编辑');
  if (teamSlots.filter(slot => slot.characterId != null).length !== 1 || Number(teamSlots.find(slot => slot.characterId != null)?.characterId) !== 101010)
    issues.push('当前计算仅支持小玉单角色参考场景，队伍作用尚未接入');
  if (!actions.length) issues.push('请先编排落花影或终结技');
  if (new Set(actions.map(action=>action.id)).size!==actions.length) issues.push('动作ID重复，无法关联结算结果');
  for (const action of actions) {
    if (action.actorCharacterId !== 101010 || !profiles[action.skillId]&&!normal&&!heavyChain&&!normalHeavyChain&&!enhancedNormalChain&&!ordinaryHeavyChain&&!entryReference&&!freeInputChain) issues.push(`动作 ${action.id} 尚无页面计算适配`);
    if (!Number.isSafeInteger(action.startMs)) issues.push(`动作 ${action.id} 的开始时间需要整数毫秒，当前核心不自动舍入`);
  }
  const ordered=[...actions].sort((a,b)=>a.startMs-b.startMs);
  if(normal&&ordered.some((a,i)=>i>0&&a.startMs<=ordered[i-1].startMs))issues.push('普攻续接输入必须按不同时间先后编排');
  const lastBySkill=new Map();
  for(const [i,action] of ordered.entries()) {
    const profile=profiles[action.skillId];if(!profile)continue;
    const previous=lastBySkill.get(action.skillId);
    if(previous&&action.startMs-previous.startMs<profile.cooldownMs)issues.push(`动作 ${action.id} 未满足${profile.cooldownMs}ms来源冷却`);
    const prior=ordered[i-1];
    if(!freeInputChain&&prior&&profiles[prior.skillId]&&action.startMs<prior.startMs+profiles[prior.skillId].referenceExecutionWindowMs)
      issues.push(`动作 ${action.id} 与前一动作的参考执行窗口重叠；编辑块宽度不能替代实际计算窗口`);
    lastBySkill.set(action.skillId,action);
  }
  const qActions=actions.filter(a=>a.skillId===10101013);
  if(qActions.length>1&&!freeInputChain)issues.push('当前Q/E页面适配只支持一次终结技，重复终结技的印记循环待接入');
  if(qActions.length&&ordered.at(-1)?.startMs+profiles[ordered.at(-1)?.skillId]?.referenceExecutionWindowMs+200>=40000)
    issues.push('含终结技的参考轴需短于40秒，长时印记衰减待接入');
  const initialEnergy=baseline.initialEnergy??0;
  if(!Number.isSafeInteger(baseline.actorInitialHpPercent??100)||baseline.actorInitialHpPercent<1||baseline.actorInitialHpPercent>100)
    issues.push('初始自身生命比例需为1至100的整数');
  if(!Number.isFinite(initialEnergy)||initialEnergy<0||initialEnergy>100)issues.push('初始能量需在0至100之间');
  if(qActions.length&&initialEnergy<100&&(!freeInputChain||heavyOrdered[0].skillId===10101013))issues.push('当前终结技参考计算需初始能量100；后续获得能量仍由核心连续结算');
  if (!baseline.nativePanel&&(!Number.isFinite(baseline.attack) || baseline.attack <= 0)) issues.push('请输入大于零的参考攻击力');
  if (!Number.isFinite(baseline.targetDefense) || baseline.targetDefense < 0) issues.push('请输入非负的参考目标防御');
  if(baseline.targetToughness!=null&&(!Number.isFinite(baseline.targetToughness)||baseline.targetToughness<1))issues.push('目标韧性需大于或等于1');
  if(!Number.isSafeInteger(baseline.targetShieldValue??0)||(baseline.targetShieldValue??0)<0)issues.push('目标参考护盾需为非负整数');
  if (!Number.isFinite(baseline.maxHp) || baseline.maxHp <= 0) issues.push('请输入大于零的参考目标生命');
  let skillPlan=cultivation?.skillPlan;
  if(!skillPlan)try{skillPlan=resolveCnPlanningSkillLevels(baseline);issues.push(...skillPlan.issues);}catch(error){issues.push(error.message);}
  return { supported: issues.length === 0, issues: [...new Set(issues)], skillLevels:skillPlan?.uniformOptions??[],skillPlan,
    cultivation,normal,heavyChain,normalHeavyChain,enhancedNormalChain,enhancedNormalHeavyChain,ordinaryHeavyChain,entryReference,freeInputChain };
}

export function createCnPlanningCalculationInput({ planning, actions, teamSlots, baseline, template,loadoutCatalog,inputPolicy='auto',playerSwitches }) {
  const support = inspectCnPlanningCalculation({ planning, actions, teamSlots, baseline,loadoutCatalog,inputPolicy,playerSwitches });
  if (!support.supported) throw new Error(support.issues.join('；'));
  let input;
  try {input=cloneCnPlanningSourceData(template,planning.source.sourceSnapshotId);}
  catch(error) {throw new Error(`计算模板与规划来源不匹配：${error.message}`);}
  if (input?.gameData?.sourceSnapshot?.id !== planning.source.sourceSnapshotId ||
      input.cnCombatContract?.sourceSnapshotId !== planning.source.sourceSnapshotId) throw new Error('计算模板与规划来源不匹配');
  // The original one-Hero entry also uses the declared 20ms world reference.
  // Its saved template predates skill-index field-exit cleanup.
  input.cnCombatContract.skillIndexTimers??={policy:'source-unscaled-grid-reference',stepMs:20,
    sourceSnapshotId:planning.source.sourceSnapshotId};
  const drafts=[...actions].sort((a,b)=>a.startMs-b.startMs),draft=drafts[0];
  const actor = input.project.actors[0];
  const priorActorId = actor.id;
  actor.id = `actor-${draft.actorCharacterId}`;
  actor.initialEnergy=baseline.initialEnergy??0;
  input.project.enemy.stats.maxHp = baseline.maxHp;
  input.project.enemy.stats.maxToughness=baseline.targetToughness??10000;
  input.project.enemy.stats.initialToughness=baseline.targetToughness??10000;
  const referenceShields=createCnReferenceTargetShields(baseline.targetShieldValue??0);
  if(referenceShields.length){input.cnCombatContract.initialShields=[...(input.cnCombatContract.initialShields??[]),...referenceShields];
    input.cnCombatContract.shieldPolicy='native-ordered';}
  input.cnCombatContract.weakBreakReference=createCnWeakBreakReference(planning.source.sourceSnapshotId);
  if(support.freeInputChain) {
    const result=applyCnPlanningCultivation(bindFreeInputs(input,drafts,baseline,priorActorId,playerSwitches),baseline,loadoutCatalog);
    if(playerSwitches) {
      if(result.cnCombatContract.automaticWindMarks?.refundObserver)
        result.cnCombatContract.automaticWindMarks.refundObserver.controllingActorPolicy='source-player-switch-state-reference';
      if(result.cnCombatContract.initialHeroGradeElements)
        result.cnCombatContract.initialHeroGradeElements.controlPolicy='source-player-switch-state-reference';
    }
    return result;
  }
  if(support.entryReference)return applyCnPlanningCultivation(bindEntryReference(input,draft,baseline,priorActorId),baseline,loadoutCatalog);
  if(support.ordinaryHeavyChain)return applyCnPlanningCultivation(bindOrdinaryHeavies(input,drafts,baseline,priorActorId),baseline,loadoutCatalog);
  if(support.enhancedNormalChain)return applyCnPlanningCultivation(bindEnhancedNormals(input,drafts,baseline,priorActorId),baseline,loadoutCatalog);
  if(support.normalHeavyChain)return applyCnPlanningCultivation(bindNormalHeavy(input,drafts,baseline,priorActorId),baseline,loadoutCatalog);
  if(support.normal)return applyCnPlanningCultivation(bindNormalChain(input,drafts,baseline,priorActorId),baseline,loadoutCatalog);
  if(support.heavyChain)return applyCnPlanningCultivation(bindHeavyInterrupt(input,drafts,baseline,priorActorId),baseline,loadoutCatalog);
  const templates=input.project.actions;
  input.project.actions=drafts.map(d=>{
    const actionTemplate=templates.find(a=>a.skillId===d.skillId),profile=profiles[d.skillId];
    const level=support.skillPlan.levels[d.skillId];
    const row=input.gameData.heroBundles[0].skills.find(s=>s.skillId===d.skillId)?.levels.find(l=>l.sourceRow.level===level)?.sourceRow;
    if(row?.coolDown!==profile.cooldownMs||row?.spCost!==profile.spCost||actionTemplate?.durationMs!==profile.referenceExecutionWindowMs)
      throw new Error('页面冷却或参考窗口与计算来源不一致');
    return {...structuredClone(actionTemplate),id:d.id,actorId:actor.id,startMs:d.startMs,skillLevel:level};
  });
  const {cooldownMs,referenceExecutionWindowMs}=profiles[draft.skillId];
  input.project.time.durationMs = drafts.at(-1).startMs + profiles[drafts.at(-1).skillId].referenceExecutionWindowMs+200;
  input.project.metadata.planningAdapter = {
    actionId: draft.id, sourceIdentity: draft.timingSourceIdentity,
    editingDurationMs: draft.durationMs, referenceExecutionWindowMs,
    actions:drafts.map(d=>({actionId:d.id,skillId:d.skillId,sourceIdentity:d.timingSourceIdentity,editingDurationMs:d.durationMs,
      referenceExecutionWindowMs:profiles[d.skillId].referenceExecutionWindowMs,cooldownMs:profiles[d.skillId].cooldownMs})),
    cooldownMs,
    scope: '只计算已支持来源注入；编辑占位不当作真实占轴',
  };
  const contexts = input.cnCombatContract.targetInjections.contextsByActor;
  const context = contexts[priorActorId];
  context.damage.attack = baseline.attack;
  context.damage.targetDefense = baseline.targetDefense;
  input.cnCombatContract.targetInjections.contextsByActor = { [actor.id]: context };
  const contract=input.cnCombatContract;
  for(const [container,key] of [[contract.actionLayerBindings,'skillAvailabilityByActor'],[contract.automaticWindConsumption,'damageByActor'],[contract.automaticLightConsumption,'contextsByActor']]) {
    if(container?.[key])container[key]={[actor.id]:container[key][priorActorId]};
  }
  const updateDamage=value=>{
    if(!value||typeof value!=='object')return;
    if(Object.hasOwn(value,'attack'))value.attack=baseline.attack;
    if(Object.hasOwn(value,'targetDefense'))value.targetDefense=baseline.targetDefense;
    for(const child of Object.values(value))if(child&&typeof child==='object')updateDamage(child);
  };
  updateDamage(contract.automaticWindConsumption);updateDamage(contract.automaticLightConsumption);
  if(contract.automaticLightAfterDamage){contract.automaticLightAfterDamage.actorId=actor.id;updateDamage(contract.automaticLightAfterDamage.damage);}
  const q=drafts.find(d=>d.skillId===10101013);
  for(const mark of [contract.automaticWindMarks,contract.automaticLightMarks])if(mark?.admissionById) {
    if(!q)throw new Error('Q/E模板需要显式终结技动作');
    mark.admissionById=Object.fromEntries(Object.entries(mark.admissionById).map(([id,v])=>{
      if(!id.startsWith('Q:'))throw new Error('印记准入来源无法关联页面动作');
      return [q.id+id.slice(1),v];
    }));
  }
  return applyCnPlanningCultivation(input,baseline,loadoutCatalog);
}

function bindFreeInputs(input,drafts,baseline,priorActorId,playerSwitches) {
  const c=input.cnCombatContract,actor=input.project.actors[0];
  const types={10101001:1,10101010:2,10101012:3,10101013:4,10101014:7,10101024:7,10101021:203},durations={1:3600,2:4000,3:4800,4:9000,7:2000,203:9000};
  if(!c.automaticActionPrograms?.templates.some(t=>t.skillId===10101012)||!c.automaticActionPrograms.templates.some(t=>t.skillId===10101013)||
      c.automaticActionPrograms.templates.some(t=>!Array.isArray(t.selectedOrdinals)))throw new Error('自由输入需要完整来源窗口模板');
  if(c.inputControls?.policy!=='source-skill-timeline-input-reference')throw new Error('自由输入需要当前来源输入屏蔽合同');
  c.inputControls.cameraPolicy=(baseline.skillTimelineEnabled??1)===1?'source-timeline-immediate-reference':'disabled-skill-timeline-reference';
  actor.nativeOwnedSkills={complete:true,levels:{10101001:baseline.skillLevel,10101012:baseline.skillLevel,10101013:baseline.skillLevel}};
  const first=drafts[0],type=types[first.skillId];
  input.project.time.durationMs=Math.max(drafts.at(-1).startMs+8000,...drafts.map(d=>d.startMs+durations[types[d.skillId]]),
    ...(playerSwitches?.inputs??[]).map(i=>i.timeMs+8000))+200;
  input.project.actions=[{...input.project.actions[0],id:first.id,actorId:actor.id,skillId:first.skillId,
    skillLevel:[2,7].includes(type)?1:baseline.skillLevel,startMs:first.startMs,durationMs:input.project.time.durationMs-first.startMs}];
  c.automaticActionBridges.inputs=[];c.automaticActionBridges.successors=[];c.counterTriggers.successors=[];delete c.postCounterInputs;
  if(playerSwitches)c.playerSwitches=structuredClone(playerSwitches);
  c.sourceInputSequence={policy:'standing-general-source-input-sequence',counterDurationMs:4000,inputs:drafts.slice(1).map((d,i)=>({
    sourceActionId:drafts[i].id,actionId:d.id,inputType:playerSwitches&&d.skillId===10101021?11:types[d.skillId],
    ...(playerSwitches&&d.skillId===10101021?{sourceSlot:203,switchRequestId:playerSwitches.inputs.find(r=>r.entryActionId===d.id&&r.timeMs===d.startMs)?.id}:{}),
    ...([10101014,10101024].includes(d.skillId)?{sourceSlot:d.skillId===10101014?101:102}:{}),
    timeMs:d.startMs,durationMs:input.project.time.durationMs-d.startMs}))};
  if(type===203)c.sourceInputSequence.initialEntry={policy:playerSwitches?'source-player-switch-qualified-reference':'explicit-preconditions-satisfied-reference',sourceSlot:203};
  const remap=map=>{
    const pairs=[];
    for(const [id,value] of Object.entries(map??{})) {
      const end=id.indexOf(':');if(end<0)throw new Error('Source admission seed has no action identity');
      const prefix=id.slice(0,end);
      // Summoned bullet identities contain the parent action more than once.
      // Retarget action tokens throughout the identity, not just its prefix.
      for(const d of drafts) {
        const target=prefix==='burst'?`auto-burst-${d.id}`:d.id;
        pairs.push([id.split(':').map(token=>token===prefix?target:token).join(':'),value]);
      }
    }
    const result={};for(const [id,value] of pairs){if(Object.hasOwn(result,id)&&result[id]!==value)throw new Error('Source admission seeds conflict');result[id]=value;}
    return result;
  };
  for(const mark of [c.automaticWindMarks,c.automaticLightMarks,c.automaticBulletOwnInjections])if(mark)mark.admissionById=remap(mark.admissionById);
  const perAction=Math.max(1,...c.automaticActionPrograms.templates.map(t=>t.program.instructions.filter(i=>
    t.selectedOrdinals.includes(i.ordinal)&&i.behaviorType==='ConfigIndependentSkillBehaviorData').length));
  if(c.independentPrograms)c.independentPrograms.maxInstances=perAction*drafts.length;
  for(const [container,key] of [[c.targetInjections,'contextsByActor'],[c.actionLayerBindings,'skillAvailabilityByActor'],
    [c.actionLayerBindings,'gradeByActor'],[c.counterTriggers,'ownedSkillControlsByActor'],
    [c.automaticWindConsumption,'damageByActor'],[c.automaticLightConsumption,'contextsByActor']])
    if(container?.[key])container[key]={[actor.id]:container[key][priorActorId]};
  const updateDamage=value=>{if(!value||typeof value!=='object')return;
    if(Object.hasOwn(value,'attack'))value.attack=baseline.attack;
    if(Object.hasOwn(value,'targetDefense'))value.targetDefense=baseline.targetDefense;
    for(const child of Object.values(value))if(child&&typeof child==='object')updateDamage(child);};
  updateDamage(c.targetInjections.contextsByActor);updateDamage(c.automaticWindConsumption);updateDamage(c.automaticLightConsumption);
  if(c.automaticLightAfterDamage){c.automaticLightAfterDamage.actorId=actor.id;updateDamage(c.automaticLightAfterDamage.damage);}
  input.project.metadata.planningAdapter={scope:'语义输入按真实来源窗口、形态、基础冷却与能量结算；站立、无额外控制参考',
    actionId:first.id,editingDurationMs:first.durationMs,referenceExecutionWindowMs:durations[type],sourceInputPolicy:c.sourceInputSequence.policy,
    inputSkillNames:{...Object.fromEntries(CN_CURRENT_PLANNING_CATALOG.characters.find(h=>h.characterId===101010).actions.map(a=>[a.skillId,a.name])),
      ...Object.fromEntries(input.gameData.heroBundles[0].skills.filter(s=>s.skillId===10101015).map(s=>[s.skillId,s.levels[0].text.skillName.text]))},
    actions:drafts.map(d=>({actionId:d.id,skillId:d.skillId,inputType:types[d.skillId],sourceIdentity:d.timingSourceIdentity,editingDurationMs:d.durationMs}))};
  input.project.metadata.planningAdapter.inputControlPolicy={...c.inputControls,asynchronousCameraAcquisitionObserved:false};
  if(type===203)input.project.metadata.planningAdapter.initialEntry={...c.sourceInputSequence.initialEntry,prerequisitesAssumedSatisfied:!playerSwitches,
    scope:'初始入场后的来源窗口续接；实际切人资格与调度尚未验收'};
  return input;
}

function bindEntryReference(input,draft,baseline,priorActorId) {
  const c=input.cnCombatContract,actor=input.project.actors[0],root=input.project.actions[0];
  const support=CN_CURRENT_PLANNING_CATALOG.calculationSupport.entryReference;
  if(root.skillId!==support.skillId||root.durationMs!==support.referenceExecutionWindowMs||
      !input.gameData.heroBundles[0].hero.skillList.split('|').includes(`${support.sourceSlot}#${support.skillId}`)||
      !c.automaticBulletOwnInjections||!c.automaticWindMarks)throw new Error('入场技模板与当前来源不匹配');
  actor.nativeOwnedSkills={complete:true,levels:{10101001:baseline.skillLevel,10101021:baseline.skillLevel}};
  input.project.actions=[{...root,id:draft.id,actorId:actor.id,startMs:draft.startMs,skillLevel:baseline.skillLevel}];
  input.project.time.durationMs=draft.startMs+9000;
  for(const [container,key] of [[c.targetInjections,'contextsByActor'],[c.actionLayerBindings,'skillAvailabilityByActor'],
    [c.actionLayerBindings,'gradeByActor'],[c.automaticWindConsumption,'damageByActor']])
    if(container?.[key])container[key]={[actor.id]:container[key][priorActorId]};
  const target=c.targetInjections.contextsByActor[actor.id];
  target.damage.attack=baseline.attack;target.damage.targetDefense=baseline.targetDefense;
  const wind=c.automaticWindConsumption.damageByActor[actor.id];
  wind.attack=baseline.attack;wind.targetDefense=baseline.targetDefense;
  c.automaticWindMarks.admissionById=Object.fromEntries(Object.entries(c.automaticWindMarks.admissionById).map(([id,v])=>{
    if(!id.startsWith(`${root.id}:`))throw new Error('入场获风来源无法关联编辑动作');
    return [draft.id+id.slice(root.id.length),v];
  }));
  c.automaticBulletOwnInjections.admissionById=Object.fromEntries(Object.entries(c.automaticBulletOwnInjections.admissionById).map(([id,v])=>{
    if(!id.startsWith(`${root.id}:`))throw new Error('入场弹体自身注入无法关联编辑动作');
    return [id.split(root.id).join(draft.id),v];
  }));
  input.project.metadata.planningAdapter={scope:'显式入场技参考；切人前置按满足处理，实际切人资格与调度尚未验收',
    actionId:draft.id,editingDurationMs:draft.durationMs,referenceExecutionWindowMs:support.referenceExecutionWindowMs,
    prerequisitesAssumedSatisfied:true,sourceSlot:support.sourceSlot,
    actions:[{actionId:draft.id,skillId:draft.skillId,sourceIdentity:draft.timingSourceIdentity,editingDurationMs:draft.durationMs}]};
  return input;
}

function bindHeavyInterrupt(input,drafts,baseline,priorActorId) {
  const [e,heavy]=drafts,actor=input.project.actors[0],c=input.cnCombatContract,root=input.project.actions[0];
  const route=c.automaticActionBridges;
  if(root.skillId!==e.skillId||root.durationMs!==profiles[e.skillId].referenceExecutionWindowMs||route?.successors?.length!==1||route.successors[0].durationMs!==4000||
      !c.automaticBulletOwnInjections||route.inputs[0]?.skillEventType!==3)throw new Error('重击前置模板来源不匹配');
  actor.nativeOwnedSkills={complete:true,levels:{10101001:baseline.skillLevel,10101012:baseline.skillLevel,10101013:baseline.skillLevel}};
  input.project.actions=[{...root,id:e.id,actorId:actor.id,startMs:e.startMs,skillLevel:baseline.skillLevel}];
  input.project.time.durationMs=Math.max(e.startMs+root.durationMs,heavy.startMs+4000)+200;
  route.inputs=[{...route.inputs[0],actionId:e.id,timeMs:heavy.startMs}];
  const previousHeavyId=route.successors[0].actionId;
  route.successors=[{...route.successors[0],sourceActionId:e.id,actionId:heavy.id}];
  c.automaticBulletOwnInjections.admissionById=Object.fromEntries(Object.entries(c.automaticBulletOwnInjections.admissionById).map(([id,v])=>{
    if(!id.includes(previousHeavyId))throw new Error('重击注入准入来源无法关联编辑动作');
    return [id.split(previousHeavyId).join(heavy.id),v];
  }));
  const context=c.targetInjections.contextsByActor[priorActorId];
  context.damage.attack=baseline.attack;context.damage.targetDefense=baseline.targetDefense;
  c.targetInjections.contextsByActor={[actor.id]:context};
  const wind=c.automaticWindConsumption.damageByActor[priorActorId];
  wind.attack=baseline.attack;wind.targetDefense=baseline.targetDefense;c.automaticWindConsumption.damageByActor={[actor.id]:wind};
  for(const [container,key] of [[c.actionLayerBindings,'skillAvailabilityByActor'],[c.automaticLightConsumption,'contextsByActor']])
    if(container?.[key])container[key]={[actor.id]:container[key][priorActorId]};
  const updateDamage=value=>{
    if(!value||typeof value!=='object')return;
    if(Object.hasOwn(value,'attack'))value.attack=baseline.attack;
    if(Object.hasOwn(value,'targetDefense'))value.targetDefense=baseline.targetDefense;
    for(const child of Object.values(value))if(child&&typeof child==='object')updateDamage(child);
  };
  updateDamage(c.automaticLightConsumption);
  if(c.automaticLightAfterDamage){c.automaticLightAfterDamage.actorId=actor.id;updateDamage(c.automaticLightAfterDamage.damage);}
  for(const mark of [c.automaticWindMarks,c.automaticLightMarks])if(mark?.admissionById)
    mark.admissionById=Object.fromEntries(Object.entries(mark.admissionById).map(([id,v])=>{
      if(!id.startsWith(`${root.id}:`))throw new Error('前置技能印记来源无法关联编辑动作');
      return [e.id+id.slice(root.id.length),v];
    }));
  input.project.metadata.planningAdapter={scope:'重击输入由实际前置技能打断窗口派生，核心验证时点；空初始风库存参考',
    actionId:heavy.id,editingDurationMs:heavy.durationMs,
    actions:drafts.map(d=>({actionId:d.id,skillId:d.skillId,sourceIdentity:d.timingSourceIdentity,editingDurationMs:d.durationMs})),
    referenceExecutionWindowMs:4000};
  return input;
}

function bindOrdinaryHeavies(input,drafts,baseline,priorActorId) {
  const c=input.cnCombatContract,actor=input.project.actors[0],root=input.project.actions[0];
  const heavies=drafts.filter(d=>d.skillId===10101010),normals=drafts.filter(d=>d.skillId===10101001);
  if(root.skillId!==10101010||!c.counterTriggers||!c.automaticBulletOwnInjections)throw new Error('普通重击爆发来源模板不完整');
  actor.nativeOwnedSkills={complete:true,levels:{10101001:baseline.skillLevel}};
  input.project.actions=[{...root,id:drafts[0].id,actorId:actor.id,startMs:drafts[0].startMs,skillLevel:root.skillLevel}];
  input.project.time.durationMs=drafts.at(-1).startMs+8000;
  c.automaticActionBridges.inputs=[];c.automaticActionBridges.successors=[];c.counterTriggers.successors=[];delete c.postCounterInputs;
  c.sourceInputSequence={policy:'standing-source-input-sequence',counterDurationMs:4000,inputs:drafts.slice(1).map((d,i)=>({
    sourceActionId:drafts[i].id,actionId:d.id,inputType:d.skillId===10101001?1:2,
    timeMs:d.startMs,durationMs:d.skillId===10101001?3600:4000}))};
  if(c.independentPrograms) {
    const perAction=Math.max(0,...c.automaticActionPrograms.templates.map(t=>t.program.instructions.filter(i=>
      t.selectedOrdinals.includes(i.ordinal)&&i.behaviorType==='ConfigIndependentSkillBehaviorData').length));
    c.independentPrograms.maxInstances=Math.max(1,perAction*drafts.length);
  }
  const specialEntries=Object.entries(c.automaticBulletOwnInjections.admissionById).filter(([id])=>id.startsWith('normal-heavy:')||id.startsWith('enhanced-heavy:'));
  const entries=Object.entries(c.automaticBulletOwnInjections.admissionById).filter(([id])=>id.startsWith('ordinary-heavy-1:')||id.startsWith('ordinary-heavy-2:'));
  c.automaticBulletOwnInjections.admissionById=Object.fromEntries([
    ...heavies.flatMap(d=>[...specialEntries,...entries].map(([id,v])=>[id.split(id.slice(0,id.indexOf(':'))).join(d.id),v]))]);
  c.automaticWindMarks.admissionById=Object.fromEntries(Object.entries(c.automaticWindMarks.admissionById).flatMap(([id,v])=>{
    if(id.startsWith('A5:'))return normals.map(d=>[d.id+id.slice(2),v]);
    if(!id.startsWith('burst:'))throw new Error('普通重击爆发获风来源不匹配');
    return heavies.map(d=>[`auto-burst-${d.id}`+id.slice(5),v]);
  }));
  for(const [container,key] of [[c.targetInjections,'contextsByActor'],[c.actionLayerBindings,'skillAvailabilityByActor'],
    [c.actionLayerBindings,'gradeByActor'],[c.counterTriggers,'ownedSkillControlsByActor'],
    [c.automaticWindConsumption,'damageByActor'],[c.automaticLightConsumption,'contextsByActor']])
    if(container?.[key])container[key]={[actor.id]:container[key][priorActorId]};
  const context=c.targetInjections.contextsByActor[actor.id];context.damage.attack=baseline.attack;context.damage.targetDefense=baseline.targetDefense;
  const updateDamage=value=>{
    if(!value||typeof value!=='object')return;
    if(Object.hasOwn(value,'attack'))value.attack=baseline.attack;
    if(Object.hasOwn(value,'targetDefense'))value.targetDefense=baseline.targetDefense;
    for(const child of Object.values(value))if(child&&typeof child==='object')updateDamage(child);
  };
  updateDamage(c.automaticWindConsumption);updateDamage(c.automaticLightConsumption);
  if(c.automaticLightAfterDamage){c.automaticLightAfterDamage.actorId=actor.id;updateDamage(c.automaticLightAfterDamage.damage);}
  input.project.metadata.planningAdapter={scope:'普通重击按真实窗口和资源状态连续展开，近身与两枚弹体默认命中；达到来源阈值时自动派生爆发',
    actionId:drafts[0].id,editingDurationMs:drafts[0].durationMs,referenceExecutionWindowMs:4000,
    actions:drafts.map(d=>({actionId:d.id,skillId:d.skillId,sourceIdentity:d.timingSourceIdentity,editingDurationMs:d.durationMs}))};
  return input;
}

function bindEnhancedNormals(input,drafts,baseline,priorActorId) {
  const c=input.cnCombatContract,actor=input.project.actors[0],q=drafts[0],heavies=drafts.filter(d=>d.skillId===10101010);
  const normals=drafts.filter(d=>d.skillId===10101001);
  const qTemplate=input.project.actions.find(a=>a.skillId===10101013),root=input.project.actions.find(a=>a.skillId===10101001);
  if(!qTemplate||!root||qTemplate.durationMs!==9000||!c.automaticBuffSkillIndices||c.independentPrograms?.attributeSnapshotPolicy!=='creation-actor-battle-properties')
    throw new Error('增强普攻模板或结缘绑定不完整');
  actor.nativeOwnedSkills={complete:true,levels:{10101001:baseline.skillLevel,10101013:baseline.skillLevel}};
  input.project.actions=[{...qTemplate,id:q.id,actorId:actor.id,startMs:q.startMs,skillLevel:baseline.skillLevel},
    {...root,id:normals[0].id,actorId:actor.id,startMs:normals[0].startMs,skillLevel:baseline.skillLevel}];
  input.project.time.durationMs=drafts.at(-1).startMs+6500;
  c.automaticActionBridges.inputs=[];c.automaticActionBridges.successors=[];
  for(let i=2;i<drafts.length;i++) {
    const next=drafts[i],heavy=next.skillId===10101010;
    c.automaticActionBridges.inputs.push({actionId:drafts[i-1].id,timeMs:next.startMs,
      ...(heavy?{routing:'active-cast-skill',skillEventType:3,inputType:2}:{routing:'active-continuous-bridge'})});
    c.automaticActionBridges.successors.push({sourceActionId:drafts[i-1].id,actionId:next.id,durationMs:heavy?4000:3600,skillLevel:1});
  }
  if(heavies.length) {
    if(!c.automaticBulletOwnInjections)throw new Error('重击自身注入来源未绑定');
    const entries=Object.entries(c.automaticBulletOwnInjections.admissionById);
    c.automaticBulletOwnInjections.admissionById=Object.fromEntries(heavies.flatMap(heavy=>entries.map(([id,v])=>{
      const oldId=id.slice(0,id.indexOf(':'));
      if(!oldId)throw new Error('重击自身注入缺少来源动作ID');
      return [id.split(oldId).join(heavy.id),v];
    })));
  }
  for(const [container,key] of [[c.targetInjections,'contextsByActor'],[c.actionLayerBindings,'skillAvailabilityByActor'],
    [c.automaticWindConsumption,'damageByActor'],[c.automaticLightConsumption,'contextsByActor']])
    if(container?.[key])container[key]={[actor.id]:container[key][priorActorId]};
  const updateDamage=value=>{
    if(!value||typeof value!=='object')return;
    if(Object.hasOwn(value,'attack'))value.attack=baseline.attack;
    if(Object.hasOwn(value,'targetDefense'))value.targetDefense=baseline.targetDefense;
    for(const child of Object.values(value))if(child&&typeof child==='object')updateDamage(child);
  };
  updateDamage(c.targetInjections.contextsByActor);updateDamage(c.automaticWindConsumption);updateDamage(c.automaticLightConsumption);
  if(c.automaticLightAfterDamage){c.automaticLightAfterDamage.actorId=actor.id;updateDamage(c.automaticLightAfterDamage.damage);}
  for(const mark of [c.automaticWindMarks,c.automaticLightMarks])if(mark?.admissionById)
    mark.admissionById=Object.fromEntries(Object.entries(mark.admissionById).flatMap(([id,v])=>{
      if(id.startsWith('A5:'))return normals.map(d=>[d.id+id.slice(2),v]);
      if(!id.startsWith(`${qTemplate.id}:`))throw new Error('结缘获风来源无法关联编辑动作');
      return [[q.id+id.slice(qTemplate.id.length),v]];
    }));
  input.project.metadata.planningAdapter={scope:'结缘状态选择增强形态，三次普攻按来源A1→A4→A5派生；独立尾段共享参考调度',
    actionId:q.id,editingDurationMs:q.durationMs,referenceExecutionWindowMs:9000,
    actions:drafts.map(d=>({actionId:d.id,skillId:d.skillId,sourceIdentity:d.timingSourceIdentity,editingDurationMs:d.durationMs}))};
  return input;
}

function bindNormalHeavy(input,drafts,baseline,priorActorId) {
  const c=input.cnCombatContract,heavy=drafts[5],last=drafts[4],actor=input.project.actors[0];
  const oldHeavy=c.automaticActionBridges?.successors?.find(s=>s.sourceActionId==='A5')?.actionId;
  const program=c.automaticActionPrograms.templates.find(t=>t.skillId===10101005&&t.program.formIndex===0)?.program;
  const bridges=program?.instructions.filter(i=>i.fields?.bridge?.rawValue===3&&i.fields.skillId===10101042)??[];
  if(!oldHeavy||!c.automaticBulletOwnInjections||bridges.length!==1||c.independentPrograms?.attributeSnapshotPolicy!=='creation-actor-battle-properties')
    throw new Error('五段接重击的来源模板不完整');
  bindNormalChain(input,drafts.slice(0,5),baseline,priorActorId);
  c.automaticActionBridges.inputs.push({actionId:last.id,ordinal:bridges[0].ordinal,timeMs:heavy.startMs,skillEventType:3,inputType:2});
  c.automaticActionBridges.successors.push({sourceActionId:last.id,actionId:heavy.id,durationMs:4000,skillLevel:1});
  c.automaticBulletOwnInjections.admissionById=Object.fromEntries(Object.entries(c.automaticBulletOwnInjections.admissionById).map(([id,v])=>{
    if(!id.includes(oldHeavy))throw new Error('重击准入来源无法关联编辑动作');
    return [id.split(oldHeavy).join(heavy.id),v];
  }));
  const context=c.automaticWindConsumption.damageByActor[priorActorId];context.attack=baseline.attack;context.targetDefense=baseline.targetDefense;
  c.automaticWindConsumption.damageByActor={[actor.id]:context};
  input.project.time.durationMs=Math.max(input.project.time.durationMs,heavy.startMs+4200);
  input.project.metadata.planningAdapter.scope='五段后重击由真实A5窗口派生；独立尾段保留创建时属性，使用共享世界参考调度';
  input.project.metadata.planningAdapter.actions.push({actionId:heavy.id,skillId:heavy.skillId,sourceIdentity:heavy.timingSourceIdentity,
    editingDurationMs:heavy.durationMs,referenceExecutionWindowMs:4000});
  return input;
}

function bindNormalChain(input,drafts,baseline,priorActorId) {
  const actor=input.project.actors[0],c=input.cnCombatContract;
  const window=CN_CURRENT_PLANNING_CATALOG.calculationSupport.normalChain.referenceExecutionWindowMs;
  const root=input.project.actions[0];
  if(root.skillId!==10101001||root.durationMs!==window||!c.automaticActionBridges)
    throw new Error('普攻模板来源或参考窗口不匹配');
  actor.nativeOwnedSkills={complete:true,levels:{10101001:baseline.skillLevel}};
  input.project.actions=[{...root,id:drafts[0].id,actorId:actor.id,skillLevel:baseline.skillLevel,startMs:drafts[0].startMs}];
  input.project.time.durationMs=drafts.at(-1).startMs+window+200;
  c.automaticActionBridges.inputs=[];c.automaticActionBridges.successors=[];
  if(drafts.length===5) {
    if(!c.independentPrograms||!c.automaticWindMarks)throw new Error('A5独立尾段来源模板缺失');
    c.automaticWindMarks.admissionById=Object.fromEntries(Object.entries(c.automaticWindMarks.admissionById).map(([id,v])=>{
      if(!id.startsWith('A5:'))throw new Error('A5获风来源无法关联编辑动作');
      return [drafts[4].id+id.slice(2),v];
    }));
    input.project.time.durationMs=drafts[4].startMs+6500;
  } else {delete c.independentPrograms;delete c.automaticWindMarks;}
  let skillId=10101001,formIndex=0;
  for(let i=1;i<drafts.length;i++) {
    const templates=c.automaticActionPrograms.templates.filter(t=>t.skillId===skillId&&t.program.formIndex===formIndex);
    const bridges=templates[0]?.program.instructions.filter(op=>op.behaviorType==='ConfigEventBridgeBehaviorData'&&op.fields.bridge.rawValue===0)??[];
    if(templates.length!==1||bridges.length!==1)throw new Error('普攻来源衔接不存在或不唯一');
    const bridge=bridges[0];
    if(!c.automaticActionPrograms.templates.some(t=>t.skillId===bridge.fields.skillId&&t.program.formIndex===bridge.fields.skillIndex))
      throw new Error('下一普攻段尚无执行模板');
    c.automaticActionBridges.inputs.push({actionId:drafts[i-1].id,ordinal:bridge.ordinal,timeMs:drafts[i].startMs});
    c.automaticActionBridges.successors.push({sourceActionId:drafts[i-1].id,actionId:drafts[i].id,durationMs:window,skillLevel:1});
    skillId=bridge.fields.skillId;formIndex=bridge.fields.skillIndex;
  }
  const context=c.targetInjections.contextsByActor[priorActorId];
  context.damage.attack=baseline.attack;context.damage.targetDefense=baseline.targetDefense;
  c.targetInjections.contextsByActor={[actor.id]:context};
  input.project.metadata.planningAdapter={scope:'普攻输入经来源桥接派生内部段；窗口由核心核验，不按点击次数硬算伤害',
    actionId:drafts[0].id,editingDurationMs:drafts[0].durationMs,referenceExecutionWindowMs:window,
    actions:drafts.map(d=>({actionId:d.id,skillId:d.skillId,sourceIdentity:d.timingSourceIdentity,editingDurationMs:d.durationMs,referenceExecutionWindowMs:window}))};
  return input;
}
