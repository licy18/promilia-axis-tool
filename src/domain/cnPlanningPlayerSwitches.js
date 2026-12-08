import switchSource from '../data/cnPlayerSwitchSource.json';
import {resolveCnPlanningSource} from './cnPlanningDraft';
import {CN_CONTROLLED_HERO_ACTION_POLICY} from '../simulation/mechanics/cnPlayerSwitchState';

export const CN_SWITCH_OBSERVED_CHARACTER_ID=101010;
export function getCnPlanningSwitchExternalHeroes(planning) {
  return (resolveCnPlanningSource(planning).heroes??[]).filter(h=>h.characterId!==CN_SWITCH_OBSERVED_CHARACTER_ID&&
    switchSource.heroBehaviorById[h.characterId]===switchSource.defaultBehaviorId);
}
export function normalizeCnPlanningSwitchPlan(value,{planning,actions=[],teamSlots=[]}={}) {
  const members=teamSlots.filter(slot=>slot.characterId!=null);
  if(members.length>1)return {enabled:true,mode:'team',initialCharacterId:members.some(slot=>Number(slot.characterId)===Number(value?.initialCharacterId))?
    Number(value.initialCharacterId):Number(members[0].characterId),exits:[]};
  const heroes=getCnPlanningSwitchExternalHeroes(planning);
  const first=[...actions].sort((a,b)=>a.startMs-b.startMs)[0];
  return {enabled:value?.mode==='team'?false:value?.enabled===true,
    initialControlled:value&&Object.hasOwn(value,'initialControlled')?value.initialControlled:(first?.skillId===10101021?'external':'observed'),
    externalCharacterId:value&&Object.hasOwn(value,'externalCharacterId')?value.externalCharacterId:heroes[0]?.characterId??null,
    exits:Array.isArray(value?.exits)?value.exits.map((e,i)=>({id:typeof e?.id==='string'&&e.id?e.id:`exit-${i+1}`,
      timeMs:typeof e?.timeMs==='number'&&Number.isFinite(e.timeMs)?e.timeMs:null})):[]};
}

// Semantic edits only. Native flags and IDs stay in the data/domain layer;
// the UI never supplies a second set of timing or damage rules.
export function inspectCnPlanningSwitchPlan({plan,planning,actions=[],teamSlots=[]}) {
  if(plan?.mode==='team')return {issues:[],playerSwitches:undefined,markers:[],teamMode:true,
    initialActorId:`actor-${plan.initialCharacterId}`};
  if(!plan?.enabled)return {issues:[],playerSwitches:undefined,markers:[]};
  const source=resolveCnPlanningSource(planning),issues=[];
  const external=source.heroes?.find(h=>h.characterId===plan.externalCharacterId&&h.characterId!==CN_SWITCH_OBSERVED_CHARACTER_ID&&
    switchSource.heroBehaviorById[h.characterId]===switchSource.defaultBehaviorId);
  if(source.catalog?.sourceSnapshotId!==switchSource.sourceSnapshotId)issues.push('实际切人目前需使用当前客户端来源');
  if(!external)issues.push('请选择有效的外部队员');
  if(!['observed','external'].includes(plan.initialControlled))issues.push('请选择初始在场角色');
  if(actions.some(a=>a.actorCharacterId!==CN_SWITCH_OBSERVED_CHARACTER_ID))issues.push('切人计算目前只观察小玉，外部队员动作尚未计算');
  const exits=plan.exits??[],entries=actions.filter(a=>a.skillId===10101021);
  const inputs=[...exits.map(e=>({id:`exit:${e.id}`,timeMs:e.timeMs,targetSlot:0,entryActionId:null})),
    ...entries.map(e=>({id:`entry:${e.id}`,timeMs:e.startMs,targetSlot:1,entryActionId:e.id}))].sort((a,b)=>a.timeMs-b.timeMs);
  if(new Set(inputs.map(i=>i.id)).size!==inputs.length)issues.push('切人记录ID重复');
  if(inputs.some(i=>!Number.isSafeInteger(i.timeMs)||i.timeMs<0||i.timeMs%20))issues.push('切人时点需为非负的20ms整数网格');
  if(new Set(inputs.map(i=>i.timeMs)).size!==inputs.length)issues.push('同一时点只能安排一次切人');
  const context={inBattle:true,battleSwitchState:true,functionForbid:false,switchInputAllowed:true,kiBoTransformControl:false,
    ultimateCameraActive:false,sourceTimelineActive:false,targetTimelineActive:false,sourceRidingOff:false,sourceUnderControl:false,
    sourceDead:false,targetAlive:true,sourceValid:true,targetValid:true,targetCanSwitchIn:true,targetExitInterruptible:false,
    spatialAllowed:true,targetFluent:'none'};
  const observed=source.heroes?.find(h=>h.characterId===CN_SWITCH_OBSERVED_CHARACTER_ID);
  const playerSwitches={policy:'source-declared-player-switch-state-reference',sourceSnapshotId:switchSource.sourceSnapshotId,stepMs:20,
    clockPolicy:'relative-unscaled-global-before-input-reference',worldAiOverride:false,playerPropertyPolicy:'default-config-no-extra-player-property-reference',
    actionPolicy:CN_CONTROLLED_HERO_ACTION_POLICY,exitPolicy:switchSource.exit.policy,
    worldUpdatePhase:'after-main-before-independent-reference',pendingSkillPolicy:'none-between-observed-inputs-reference',
    initial:{policy:'source-fight-start-reference',controlledSlot:plan.initialControlled==='observed'?1:0,
      energy:switchSource.defaults.defaultSwitchEnergy,recoverTimerSeconds:0,formationDeadlineSeconds:0,
      stateCooldownActive:false,stateCooldownSeconds:0,timeUtilityOriginSeconds:0},
    roster:[{slot:0,entityId:`external-${plan.externalCharacterId}`,characterId:plan.externalCharacterId,actorId:null,displayName:external?.name},
      {slot:1,entityId:`hero-${CN_SWITCH_OBSERVED_CHARACTER_ID}`,characterId:CN_SWITCH_OBSERVED_CHARACTER_ID,
        actorId:`actor-${CN_SWITCH_OBSERVED_CHARACTER_ID}`,displayName:observed?.name}],
    inputs:inputs.map(i=>({...i,force:false,freezeEnterSkill:false,freezeLeaveSkill:false,context:{...context}}))};
  return {issues:[...new Set(issues)],playerSwitches,
    markers:exits.filter(e=>Number.isSafeInteger(e.timeMs)&&e.timeMs>=0).map(e=>({id:e.id,timeMs:e.timeMs,
      actorId:`actor-${CN_SWITCH_OBSERVED_CHARACTER_ID}`,label:`切出 → ${external?.name??'外部队员'}`}))};
}
