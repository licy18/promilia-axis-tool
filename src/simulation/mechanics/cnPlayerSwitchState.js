import legacySource from '../../data/cnPlayerSwitchSource.json';
import publicBeta from '../../data/cn3217420RuntimeSources.json';
import liveSources from '../../data/cn35102511RuntimeSources.json';
import {qFromFloat,qToFloat32} from './verifiedCombatFormulaRuntime';
import {isCnHandoffProbeInput} from './cnHandoffProbe';

const policy='source-declared-player-switch-state-reference';
export const CN_CONTROLLED_HERO_ACTION_POLICY='source-controlled-hero-actions-reference';

export function getCnPlayerSwitchSource(sourceSnapshotId){
  if(sourceSnapshotId===legacySource.sourceSnapshotId)return legacySource;
  if(sourceSnapshotId===publicBeta.playerSwitch.sourceSnapshotId)return publicBeta.playerSwitch;
  if(sourceSnapshotId===liveSources.playerSwitch.sourceSnapshotId)return liveSources.playerSwitch;
  return null;
}

// A local formation member and the currently controlled Hero are different
// notions. Explicit AllHero uses the living roster; Player copies use the
// declared local roster and leave admission to the recipient's element system.
export function resolveCnLocalHeroRecipients(actors,{actorIds,actorHpBaselines,livingOnly=true}={}){
  const members=actorIds?actorIds.map(id=>{
    const actor=actors.find(entry=>entry.id===id);
    if(!actor)throw new Error(`队伍结算缺少已声明的本地英雄 ${id}`);
    return actor;
  }):actors;
  return members.filter(actor=>!livingOnly||(actorHpBaselines?.[actor.id]?.initialHp??actor.initialHp)!==0).map(actor=>actor.id);
}

const contextFlags=['inBattle','battleSwitchState','functionForbid','switchInputAllowed','kiBoTransformControl',
  'ultimateCameraActive','sourceTimelineActive','targetTimelineActive','sourceRidingOff','sourceUnderControl',
  'sourceDead','targetAlive','sourceValid','targetValid','targetCanSwitchIn','targetExitInterruptible','spatialAllowed'];

// Source input qualification and the player's two clocks share one ledger.
// External control/camera/space flags are declared snapshots, not observed
// client receipts. The current default hero graph has no reachable energy
// mutation; the old leave graph's disconnected -1 node must not be executed.
export function compileCnPlayerSwitchState({scenario,contract}) {
  const binding=contract?.playerSwitches;
  if(binding==null)return null;
  const source=getCnPlayerSwitchSource(scenario.sourceSnapshot?.id);
  if(!source||binding.policy!==policy||binding.sourceSnapshotId!==source.sourceSnapshotId||
      scenario.build!==source.mechanicsBuild||scenario.rulesetId!==source.rulesetId||binding.stepMs!==20||
      binding.clockPolicy!=='relative-unscaled-global-before-input-reference'||binding.worldAiOverride!==false||
      binding.playerPropertyPolicy!=='default-config-no-extra-player-property-reference'||
      !Array.isArray(binding.roster)||binding.roster.length<2||!Array.isArray(binding.inputs)||
      !binding.inputs.length&&![CN_CONTROLLED_HERO_ACTION_POLICY,'source-team-controlled-actions-reference'].includes(binding.actionPolicy))
    throw new Error('CN switch requires current code, complete roster, explicit world graph and clock reference');
  const initial=binding.initial;
  if(!initial||!Number.isSafeInteger(initial.energy)||initial.energy<0||initial.energy>source.defaults.maximumSwitchEnergy||
      !Number.isFinite(initial.recoverTimerSeconds)||initial.recoverTimerSeconds<0||
      !Number.isFinite(initial.formationDeadlineSeconds)||initial.formationDeadlineSeconds<0||
      typeof initial.stateCooldownActive!=='boolean'||!Number.isFinite(initial.stateCooldownSeconds)||
      initial.stateCooldownActive&&initial.stateCooldownSeconds<0||
      !Number.isFinite(initial.timeUtilityOriginSeconds)||initial.timeUtilityOriginSeconds<0||
      !['declared-current-state-reference','source-fight-start-reference'].includes(initial.policy))
    throw new Error('CN switch requires an explicit native player-state baseline');
  if(initial.policy==='source-fight-start-reference'&&(initial.energy!==source.defaults.defaultSwitchEnergy||initial.recoverTimerSeconds!==0||
      initial.stateCooldownActive||initial.stateCooldownSeconds!==0||initial.formationDeadlineSeconds!==0))
    throw new Error('CN switch fight-start baseline differs from current source initialization');
  const roster=new Map(),entityIds=new Set(),actorIds=new Set();
  for(const member of binding.roster) {
    if(!Number.isSafeInteger(member.slot)||member.slot<0||roster.has(member.slot)||typeof member.entityId!=='string'||!member.entityId||
        entityIds.has(member.entityId)||source.heroBehaviorById[member.characterId]!==source.defaultBehaviorId||
        member.actorId!=null&&(actorIds.has(member.actorId)||!scenario.actors.some(a=>a.id===member.actorId&&a.characterId===member.characterId)))
      throw new Error('CN switch roster identity or default hero graph source is missing');
    roster.set(member.slot,member);entityIds.add(member.entityId);
    if(member.actorId!=null)actorIds.add(member.actorId);
  }
  if(!roster.has(initial.controlledSlot))throw new Error('CN switch initial controlled formation slot is not in the roster');
  const state={controlledSlot:initial.controlledSlot,energy:initial.energy,recoverTimer:qToFloat32(qFromFloat(initial.recoverTimerSeconds)),
    deadline:initial.formationDeadlineSeconds,stateCooldownActive:initial.stateCooldownActive,
    stateCooldown:Math.fround(initial.stateCooldownSeconds)};
  const journal=[],requests=[],releases=[];
  const snapshot=()=>({controlledSlot:state.controlledSlot,controlledEntityId:roster.get(state.controlledSlot).entityId,
    energy:state.energy,recoverTimerSeconds:state.recoverTimer,formationDeadlineSeconds:state.deadline,
    stateCooldownActive:state.stateCooldownActive,stateCooldownSeconds:state.stateCooldown});
  let clock=0,lastInput=-1;
  const advance=(timeMs,paused)=>{
    for(let t=clock+binding.stepMs;t<=timeMs;t+=binding.stepMs) {
      if(state.energy>=source.defaults.maximumSwitchEnergy)state.recoverTimer=0;
      else if(!paused) {
        let next=Math.fround(state.recoverTimer+Math.fround(binding.stepMs/1000));
        if(next>=Math.fround(source.defaults.switchEnergyRecoverSeconds)) {
          next=Math.fround(next-Math.fround(source.defaults.switchEnergyRecoverSeconds));
          state.energy=Math.min(source.defaults.maximumSwitchEnergy,state.energy+1);
          journal.push({operation:'energy-recovered',timeMs:t,energy:state.energy});
        }
        // SetLastEnergyPointRecoverTime takes MyFloat, then stores float.
        state.recoverTimer=qToFloat32(qFromFloat(next));
      }
      if(state.stateCooldownActive) {
        state.stateCooldown=Math.fround(state.stateCooldown-Math.fround(binding.stepMs/1000));
        if(state.stateCooldown<=0) {
          state.stateCooldownActive=false;
          journal.push({operation:'state-cooldown-recovered',timeMs:t,remainingSeconds:state.stateCooldown});
        }
      }
    }
    clock=timeMs;
  };
  const pauses=binding.battleEnterTimelineWindows??[];
  if(!Array.isArray(pauses)||pauses.some(w=>!Number.isSafeInteger(w.startMs)||w.startMs<0||w.startMs%20||
      !Number.isSafeInteger(w.endMs)||w.endMs<=w.startMs||w.endMs%20))
    throw new Error('CN switch energy pause needs explicit battle-enter timeline windows');
  const advanceTo=timeMs=>{
    while(clock<timeMs){const next=Math.min(clock+20,timeMs);advance(next,pauses.some(w=>w.startMs<=next&&next<w.endMs));}
  };
  for(const input of binding.inputs) {
    if(typeof input.id!=='string'||!input.id||requests.some(r=>r.id===input.id)||!Number.isSafeInteger(input.timeMs)||
        input.timeMs<0||input.timeMs%20||input.timeMs<=lastInput||input.timeMs>scenario.time.durationMs||
        typeof input.force!=='boolean'||typeof input.freezeEnterSkill!=='boolean'||typeof input.freezeLeaveSkill!=='boolean'||
        !input.context||contextFlags.some(key=>typeof input.context[key]!=='boolean')||
        !['none','switch-exit','other'].includes(input.context.targetFluent))
      throw new Error('CN switch input requires unique ordered requests and complete source control-state snapshots');
    lastInput=input.timeMs;advanceTo(input.timeMs);
    const target=roster.get(input.targetSlot),current=roster.get(state.controlledSlot),c=input.context;
    if(!target)throw new Error('CN switch target formation slot is missing');
    const before=snapshot();let reason=null;
    if(input.targetSlot===state.controlledSlot)reason='same-formation-slot';
    else if(!c.sourceValid||!c.targetValid)reason='source-or-target-entity-invalid';
    else if(!input.force&&c.functionForbid)reason='function-module-forbid';
    else if(!input.force&&c.kiBoTransformControl)reason='kiBo-transform-main-control';
    else if(!input.force&&!c.switchInputAllowed)reason='source-switch-input-ignored';
    else if(!input.force) {
      if(!c.sourceValid||!c.targetValid)reason='source-or-target-entity-invalid';
      else if(!c.targetAlive)reason='target-dead';
      else if(c.targetFluent!=='none'&&(c.targetFluent!=='switch-exit'||!c.targetExitInterruptible))reason='target-fluent-not-interruptible';
      else if(c.sourceRidingOff)reason='source-ride-off-state';
      else if(state.stateCooldownActive&&!isCnHandoffProbeInput(input.id))reason='native-switch-state-cooldown';
      else if(c.ultimateCameraActive)reason='ultimate-camera';
      else if(c.sourceTimelineActive||c.targetTimelineActive)reason='hero-skill-timeline';
      else if(!c.targetCanSwitchIn)reason='target-cannot-switch-in';
      else if(c.battleSwitchState&&state.energy<=0&&c.sourceUnderControl)reason='under-control-without-switch-energy';
      else if(!c.spatialAllowed)reason='source-spatial-condition';
      else if(!c.inBattle&&state.deadline>initial.timeUtilityOriginSeconds+input.timeMs/1000)reason='formation-switch-deadline';
    }
    if(reason) {
      requests.push({id:input.id,timeMs:input.timeMs,accepted:false,reason,from:current.entityId,to:target.entityId,before,after:snapshot()});
      continue;
    }
    state.controlledSlot=target.slot;
    state.deadline=initial.timeUtilityOriginSeconds+input.timeMs/1000+source.defaults.formationDeadlineSeconds;
    if(c.battleSwitchState&&!c.sourceDead&&!state.stateCooldownActive) {
      state.stateCooldownActive=true;
      state.stateCooldown=Math.fround(Math.fround(source.defaults.switchStateCooldownMs)*Math.fround(0.001));
    }
    // The admitted heroes bind behavior 199001 -> hero_main;
    // its executed root has no ChangeSwitchEnergy action.
    state.energy=Math.max(0,Math.min(source.defaults.maximumSwitchEnergy,state.energy+source.switchEnergyDelta));
    const request={id:input.id,timeMs:input.timeMs,accepted:true,from:current.entityId,to:target.entityId,
      ...(current.displayName?{fromName:current.displayName}:{}),...(target.displayName?{toName:target.displayName}:{}),
      sourceActorId:current.actorId??null,targetActorId:target.actorId??null,targetSlot:target.slot,
      before,after:snapshot(),context:structuredClone(c),freezeEnterSkill:input.freezeEnterSkill,freezeLeaveSkill:input.freezeLeaveSkill,
      inputDispatch:'declared-player-state-before-action-reference',spacePolicy:'explicit-grounded-spatial-permission-reference'};
    requests.push(request);
    if(!input.freezeEnterSkill&&c.battleSwitchState&&!c.sourceDead) {
      releases.push({requestId:input.id,actorId:target.actorId??null,characterId:target.characterId,timeMs:input.timeMs,
        sourceSlot:203,actionId:input.entryActionId??null,source:'SwitchEnterBehavior.HeroEnterCastSkillAction'});
    }
  }
  advanceTo(Math.floor(scenario.time.durationMs/20)*20);
  return {policy,sourceSnapshotId:binding.sourceSnapshotId,clockPolicy:binding.clockPolicy,worldUpdatePhase:binding.worldUpdatePhase??null,
    actionPolicy:binding.actionPolicy??null,
    roster:structuredClone(binding.roster),initial:snapshotInitial(initial),
    final:snapshot(),requests,releases,journal,source:{id:source.id,defaults:source.defaults,codeEvidence:source.codeEvidence,
      dataEvidence:source.dataEvidence,graphPolicy:source.graphPolicy,switchEnergyDelta:source.switchEnergyDelta},
    scope:'当前源代码的切人资格与两套时钟；外部状态按显式快照、全局20ms先更新参考。动作生成/完整队伍/几何/实战仍须分别验收'};
}

function snapshotInitial(initial){return structuredClone(initial);}

export function bindCnQualifiedInitialEntry({scenario,contract,root,allowPendingEntries=false}) {
  const result=compileCnPlayerSwitchState({scenario,contract});
  const source=getCnPlayerSwitchSource(result?.sourceSnapshotId);
  if(contract.playerSwitches?.actionPolicy!=null) {
    if(!source||contract.playerSwitches.actionPolicy!==CN_CONTROLLED_HERO_ACTION_POLICY||contract.playerSwitches.exitPolicy!==source.exit.policy)
      throw new Error('CN controlled hero action policy requires its current enter/exit source');
    return bindControlledActions({scenario,contract,root,result,allowPendingEntries});
  }
  const exits=source!=null&&contract.playerSwitches?.exitPolicy===source.exit.policy;
  if(!result||(!exits&&result.requests.length!==1))
    throw new Error('CN qualified initial entry requires exactly one source player switch and entry release');
  const request=result.requests[0];
  if(!request.accepted)throw new Error(`CN initial switch rejected: ${request.reason}`);
  const observed=result.releases.filter(r=>r.actorId!=null);
  if(observed.length!==1)throw new Error('CN qualified initial entry requires exactly one source entry release');
  const release=observed[0];
  if(release.actorId!==root.actorId||release.characterId!==root.actor.characterId||release.actionId!==root.id||release.timeMs!==root.startMs)
    throw new Error('CN initial entry must match the actual target entity, actor, source release and input time');
  const bundle=contract.nativeSkillBindings?.catalog;
  const slots=String(bundle?.hero?.skillList??'').split('|').map(token=>token.split('#').map(Number));
  if(bundle?.hero?.id!==root.actor.characterId||slots.find(row=>row[0]===203)?.[1]!==root.skillId)
    throw new Error('CN qualified entry must use its actual owned hero slot 203');
  if(exits) {
    if(contract.playerSwitches.worldUpdatePhase!=='after-main-before-independent-reference'||
        result.requests.slice(1).some(r=>r.accepted&&(r.sourceActorId!==root.actorId||r.targetActorId!=null)))
      throw new Error('CN current exit route requires the observed owner to leave for an external entity; re-entry needs its action scheduler');
    const lastExit=result.requests.find(r=>r.accepted&&r.sourceActorId===root.actorId);
    if(lastExit&&scenario.actions.some(a=>a.actorId===root.actorId&&a.startMs>=lastExit.timeMs))
      throw new Error('CN off-field player inputs require an observed re-entry scheduler');
  } else if(contract.playerSwitches?.exitPolicy!=null)throw new Error('CN player exit policy is not bound');
  return result;
}

function bindControlledActions({scenario,contract,root,result,allowPendingEntries}) {
  const catalog=contract.nativeSkillBindings?.catalog,hero=catalog?.hero;
  const entrySkill=String(hero?.skillList??'').split('|').map(t=>t.split('#').map(Number)).find(r=>r[0]===203)?.[1];
  if(!result||scenario.actors.length!==1||!root||hero?.id!==root.actor.characterId||!Number.isSafeInteger(entrySkill)||
      contract.playerSwitches.worldUpdatePhase!=='after-main-before-independent-reference')
    throw new Error('CN controlled hero actions require one observed owner and its actual entry slot');
  const promises=(contract.sourceInputSequence?.inputs??[]).filter(i=>i.inputType===11);
  for(const input of promises) {
    if(input.sourceSlot!==203||!result.releases.some(r=>r.requestId===input.switchRequestId&&r.actionId===input.actionId&&
        r.timeMs===input.timeMs&&r.actorId===root.actorId&&r.characterId===root.actor.characterId))
      throw new Error('CN re-entry input must match its accepted source switch and owned entry release');
  }
  for(const release of result.releases.filter(r=>r.actorId!=null)) {
    const action=scenario.actions.find(a=>a.id===release.actionId);
    if(action) {
      if(action.actorId!==release.actorId||action.actor.characterId!==release.characterId||action.startMs!==release.timeMs||action.skillId!==entrySkill)
        throw new Error('CN entry release differs from its executed owned entry action');
    } else if(!allowPendingEntries||!promises.some(i=>i.actionId===release.actionId&&i.switchRequestId===release.requestId&&i.timeMs===release.timeMs))
      throw new Error('CN accepted entry release has no executed entry action');
  }
  const physicalIds=new Set([root.id,...(contract.sourceInputSequence?.inputs??[]).map(i=>i.actionId)]);
  for(const action of scenario.actions.filter(a=>physicalIds.has(a.id))) {
    if(resolveCnPlayerControlAt(result,action.startMs)?.actorId!==action.actorId)
      throw new Error('CN off-field player input has no accepted re-entry');
    if(action.skillId===entrySkill&&!result.releases.some(r=>r.actionId===action.id&&r.actorId===action.actorId&&r.timeMs===action.startMs))
      throw new Error('CN owned entry action requires an actual accepted switch release');
  }
  result.actionPolicy=CN_CONTROLLED_HERO_ACTION_POLICY;
  return result;
}

export function resolveCnPlayerControlAt(state,timeMs,sourceSequencePath=null) {
  if(!state)return null;
  const beforeSwitch=r=>{
    if(!r.accepted||r.timeMs>timeMs)return false;
    if(r.timeMs!==timeMs||r.sourceActorId==null||sourceSequencePath==null)return true;
    // Native Item updates use phase 5 after the existing independent phase.
    const phases=state.actionPolicy==='source-team-controlled-actions-reference'?[0,1,2,3,4,5]:
      state.actionPolicy===CN_CONTROLLED_HERO_ACTION_POLICY?[0,1,2,3,4]:[0,1,2,3];
    if(state.worldUpdatePhase!=='after-main-before-independent-reference'||sourceSequencePath[0]!==timeMs/20||!phases.includes(sourceSequencePath[1]))
      throw new Error('CN same-time player control requires an observed shared-world source phase');
    return sourceSequencePath[1]>=3;
  };
  const slot=state.requests.filter(beforeSwitch).at(-1)?.after.controlledSlot??state.initial.controlledSlot;
  const member=state.roster.find(r=>r.slot===slot);
  if(!member)throw new Error('CN player control has no roster entity');
  return {actorId:member.actorId??null,entityId:member.entityId,characterId:member.characterId};
}
