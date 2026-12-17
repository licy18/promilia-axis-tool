import {createControlledActorTimeline} from '../runtime/controlledActorTimeline';
import {compileCnPlayerSwitchState,getCnPlayerSwitchSource} from '../mechanics/cnPlayerSwitchState';
import {resolveCnSkillConfiguration} from '../mechanics/cnSkillLevels';
import {resolveCnGradeSkillId} from '../mechanics/cnGradeAttributes';
import {resolveCnSkillCooldown,selectCnSkillCooldownModifications} from '../mechanics/cnSkillCooldown';
import {cnActionRejection} from '../../domain/cnActionRejection';

export const CN_TEAM_SWITCH_POLICY='source-team-switch-actions-reference';
export const CN_TEAM_CONTROL_POLICY='source-team-controlled-actions-reference';

// Compile semantic switches before source skill expansion. A player-control
// transition and each optional owned star-carry release have separate results.
export function compileCnTeamSwitches({scenario,contract,gameData,sourceState}){
  const binding=contract.teamSwitches;
  if(!binding)return null;
  if(binding.policy!==CN_TEAM_SWITCH_POLICY||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      !Array.isArray(binding.roster)||binding.roster.length<2||binding.roster.length>3||
      binding.roster.some(member=>!scenario.actors.some(actor=>actor.id===member.actorId&&actor.characterId===member.characterId)))
    throw new Error('队伍切人需要当前来源和完整的实际角色成员');
  const state=compileCnPlayerSwitchState({scenario,contract:{...contract,playerSwitches:{...binding,
    policy:'source-declared-player-switch-state-reference',actionPolicy:CN_TEAM_CONTROL_POLICY}}});
  const initial=binding.roster.find(member=>member.slot===binding.initial.controlledSlot);
  const switches=state.requests.map((request,index)=>({id:request.id,type:'switch',actorId:request.sourceActorId,
    actor:scenario.actors.find(actor=>actor.id===request.sourceActorId),targetActorId:request.targetActorId,
    startMs:request.timeMs,durationMs:0,sourceSequencePath:[request.timeMs/20,0,index]}));
  const execution={actions:state.requests.map(request=>({actionId:request.id,execute:request.accepted}))};
  const controlTimeline=createControlledActorTimeline({scenario:{...scenario,actions:switches,
    initialRuntimeState:{controlledActor:{actorId:initial.actorId}}},actionExecutionPlan:execution});
  const generated=[],releases=[],actors=new Map(scenario.actors.map(actor=>[actor.id,actor]));
  for(const request of state.requests.filter(request=>request.accepted)){
    for(const [phase,slot,actorId,frozen]of [['on-exit',201,request.sourceActorId,request.freezeLeaveSkill],
      ['on-enter',203,request.targetActorId,request.freezeEnterSkill]]){
      const actor=actors.get(actorId),bundle=gameData.heroBundles.find(bundle=>bundle.hero.id===actor.characterId);
      const nativeSkillId=String(bundle.hero.skillList).split('|').map(token=>token.split('#').map(Number)).find(pair=>pair[0]===slot)?.[1];
      const base={switchActionId:request.id,actorId,characterId:actor.characterId,timeMs:request.timeMs,triggerPhase:phase,sourceSlot:slot};
      if(!nativeSkillId){releases.push({...base,triggered:false,reason:'no-owned-star-carry-slot'});continue;}
      const skillId=resolveCnGradeSkillId(actor,nativeSkillId),skill=bundle.skills.find(skill=>skill.skillId===skillId);
      if(!skill)throw new Error('切人星携缺少实际拥有技能来源');
      if(frozen){releases.push({...base,skillId,triggered:false,reason:'source-switch-skill-frozen'});continue;}
      const configuration=resolveCnSkillConfiguration({skill,owned:actor.nativeOwnedSkills});
      const actionId=`${request.id}:${phase==='on-enter'?'enter':'exit'}`;
      const existing=scenario.actions.find(action=>action.id===actionId);
      if(existing){
        if(existing.actorId!==actorId||existing.skillId!==skillId)throw new Error('已有切人派生技能与实际来源不一致');
        generated.push(existing);releases.push({...base,skillId,actionId,triggered:true,actualStartMs:existing.startMs,
          reason:'source-owned-star-carry-already-executed'});continue;
      }
      const ledger={...scenario,actions:[...new Map([...scenario.actions,...generated].map(action=>[action.id,action])).values()]};
      const modifications=sourceState?selectCnSkillCooldownModifications({events:sourceState.layerInjections.cooldownModifications,
        actorId,skillId,skillIndices:sourceState.skillIndices,hero:bundle.hero}):[];
      const cooldown=resolveCnSkillCooldown({scenario:ledger,contract,actor,skillId,controlId:configuration.configuration.controlId,
        timeMs:request.timeMs,slot,modifications,effectTimeline:sourceState?.effectTimeline??{events:[]}});
      if(!cooldown.ready){releases.push({...base,skillId,triggered:false,reason:'star-carry-cooldown',cooldown});continue;}
      if(scenario.actions.some(action=>action.id===actionId)||generated.some(action=>action.id===actionId))
        throw new Error('切人派生星携动作身份重复');
      generated.push({id:actionId,type:'skill',actorId,targetId:scenario.enemy.id,skillId,
        skillLevel:configuration.configurationLevel,startMs:request.timeMs,durationMs:scenario.time.durationMs-request.timeMs,
        sourceSwitchActionId:request.id,sourceTriggerPhase:phase,sourceSlot:slot});
      releases.push({...base,skillId,actionId,triggered:true,reason:'source-owned-star-carry-ready',cooldown});
    }
  }
  return {policy:binding.policy,state,controlTimeline,switches,generated,releases,
    hostPhaseObserved:false,scope:'普通地面、默认空间许可与20ms时钟参考；主控切换独立于星携技能冷却'};
}

export function assertCnTeamForegroundInputs({scenario,switches,actions=scenario.actions}){
  if(!switches)return;
  for(const action of actions){
    if(action.type!=='skill')continue;
    if(switches.generated.some(generated=>generated.id===action.id&&generated.actorId===action.actorId&&
        generated.startMs===action.startMs&&generated.skillId===action.skillId))continue;
    const window=switches.controlTimeline.intervals.find(window=>window.actorId===action.actorId&&
      window.startMs<=action.startMs&&action.startMs<window.endMs);
    if(!window)throw cnActionRejection(`动作 ${action.id} 必须在该角色的前台窗口释放（${action.startMs}ms）`,
      action.id,'not-foreground',{actorId:action.actorId,timeMs:action.startMs,sourceEvidence:CN_TEAM_CONTROL_POLICY});
  }
}

export function createCnTeamSwitchBinding({sourceSnapshotId,roster,initialActorId,actions}){
  const switchSource=getCnPlayerSwitchSource(sourceSnapshotId);
  if(!switchSource)throw new Error('队伍切人来源不匹配');
  const controlledSlot=roster.find(member=>member.actorId===initialActorId)?.slot;
  if(!Number.isSafeInteger(controlledSlot))throw new Error('初始前台角色不属于队伍');
  const context={inBattle:true,battleSwitchState:true,functionForbid:false,switchInputAllowed:true,kiBoTransformControl:false,
    ultimateCameraActive:false,sourceTimelineActive:false,targetTimelineActive:false,sourceRidingOff:false,sourceUnderControl:false,
    sourceDead:false,targetAlive:true,sourceValid:true,targetValid:true,targetCanSwitchIn:true,targetExitInterruptible:false,
    spatialAllowed:true,targetFluent:'none'};
  return {policy:CN_TEAM_SWITCH_POLICY,sourceSnapshotId,stepMs:20,roster,initialActorId,
    exitPolicy:'source-hero-main-owned-leave-skill-reference',pendingSkillPolicy:'source-team-derived-star-carry-reference',
    clockPolicy:'relative-unscaled-global-before-input-reference',worldAiOverride:false,
    playerPropertyPolicy:'default-config-no-extra-player-property-reference',worldUpdatePhase:'after-main-before-independent-reference',
    initial:{policy:'source-fight-start-reference',controlledSlot,energy:switchSource.defaults.defaultSwitchEnergy,recoverTimerSeconds:0,
      formationDeadlineSeconds:0,stateCooldownActive:false,stateCooldownSeconds:0,timeUtilityOriginSeconds:0},
    inputs:actions.filter(action=>action.type==='switch').sort((a,b)=>a.startMs-b.startMs).map(action=>{
      const target=roster.find(member=>member.actorId===action.targetActorId||member.characterId===action.targetCharacterId);
      if(!target)throw new Error('切人目标不属于当前队伍');
      return {id:action.id,timeMs:action.startMs,targetSlot:target.slot,force:false,freezeEnterSkill:false,freezeLeaveSkill:false,context:{...context}};
    })};
}
