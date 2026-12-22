import {bindCnExpansionCompiler,compileCnProject} from './compileCnProject';
import {compileCnTeamSwitches} from './compileCnTeamSwitches';
import {expandCnLinearInputs,expandCnPermissionInput,findCnPendingSourceMainSkillCast} from './expandCnPostCounterInputs';
import {captureCnProgramFormPrefix,setCnScenarioObservedProgramPrefix} from './compileCnActionProgramInputs';
import {isCnObservedSourceData} from '../mechanics/cnNativePrefixReadCache';
import {createCnCombatTimelinePreview} from '../mechanics/cnCombatTimelineAdapter';
import {getCnPendingContactFreezeBlocks} from '../mechanics/cnInputControls';
import {resolveCnPlayerControlAt} from '../mechanics/cnPlayerSwitchState';
import {collectCnActionDamageFacts} from '../projection/cnActionCompletions';
import {cnActionRejection} from '../../domain/cnActionRejection';
import {captureCnCompileCheckpoint,cnCompileCheckpointContext,cnCompileInputPrefix,cnExpandedScenarioFields,
  createCnCompileCheckpointAccess,restoreCnCompileCheckpoint} from './cnCompileCheckpoints';

const normalizeCnTacticalTeamInput=input=>input?.inputType===101?{...input,inputType:7,sourceSlot:input.sourceSlot??101}:
  input?.inputType===301?{...input,inputType:11,sourceSlot:input.sourceSlot??301}:input;

// Route all actors' semantic inputs through the ORIGINAL source permissions and
// shared world. Leave-skill starts are discovered from that world's exit wait,
// rather than assigned the switch timestamp or a copied animation duration.
export function expandCnTeamInputs({project,scenario,gameData,contract,collectTimelineDisplayFacts=false,prefix=null,batchNormals=false,
  onSwitchCheckpoint,compile=compileCnProject,prefixCache=null,prefixCacheScope=null}){
  if(!contract.teamSwitches)return scenario;
  compile=bindCnExpansionCompiler(project,gameData,compile);
  const durationMs=scenario.time.durationMs;
  const processed=new Set(prefix?.input.cnCombatContract.teamSwitches.inputs.map(input=>input.id)??[]);
  const completed=new Set(prefix?.input.cnCombatContract.teamInputs.map(input=>input.actionId)??[]);
  const events=[...contract.teamInputs.map(input=>({...normalizeCnTacticalTeamInput(input),kind:'skill'})),
    ...contract.teamSwitches.inputs.map(input=>({...input,kind:'switch',timeMs:input.timeMs}))]
    .filter(event=>!completed.has(event.actionId)&&!processed.has(event.id))
    .sort((a,b)=>a.timeMs-b.timeMs||(a.kind==='switch'?0:1)-(b.kind==='switch'?0:1));
  const checkpoints=prefixCache&&!prefix&&!contract.teamNormalChain&&events.length
    ?createCnCompileCheckpointAccess(prefixCache,cnCompileCheckpointContext({project,contract,gameData,inputs:events,
      scope:prefixCacheScope,flags:['team',collectTimelineDisplayFacts,batchNormals,scenario.cnInstantCounterSources]})):null;
  const eventKeys=checkpoints?cnCompileInputPrefix(contract,events):null;
  const switchBoundary=index=>events[index].kind==='switch'&&
    (index===events.length-1||events[index+1].timeMs>events[index].timeMs);
  const switchKey=index=>checkpoints.key(['switch',eventKeys.slice(0,index+1)]);
  const terminal=events.at(-1),previous=events.at(-2);
  let terminalKey=null;
  if(checkpoints&&terminal?.kind==='skill'&&previous?.kind==='skill'&&terminal.actorId===previous.actorId&&
      terminal.timeMs>previous.timeMs){
    const [input,tap,charge]=eventKeys.at(-1);
    terminalKey=checkpoints.key(['terminal',eventKeys.slice(0,-1),{...input,timeMs:undefined},tap,charge]);
  }
  let startEventIndex=0;
  let restoredSwitchCheckpoint=null;
  if(checkpoints){
    for(let index=events.length-1;index>=0;index--){
      if(!switchBoundary(index))continue;
      const cached=checkpoints.get(switchKey(index));
      if(cached){
        restoredSwitchCheckpoint=cached;
        startEventIndex=index+1;
        break;
      }
    }
  }
  let next=restoredSwitchCheckpoint?restoreCnCompileCheckpoint(scenario,restoredSwitchCheckpoint.scenario)
    :(prefix?{...prefix.scenario,time:scenario.time,sourceProject:scenario.sourceProject}:{...scenario,actions:[]}),working=contract;
  if(restoredSwitchCheckpoint){
    for(const id of restoredSwitchCheckpoint.processedIds)processed.add(id);
  }
  const terminalCheckpoint=checkpoints?.get(terminalKey);
  const displayFacts=new Map(terminalCheckpoint?structuredClone(terminalCheckpoint.displayFacts):restoredSwitchCheckpoint
    ?restoredSwitchCheckpoint.displayFacts.map(([k,v])=>[k,structuredClone(v)])
    :(prefix?.displayFacts??(prefix?.scenario.cnTimelineDisplayFacts??[]).map(fact=>[fact.actionId,fact])));
  const asProject=state=>({...project,actions:state.actions.map(action=>({id:action.id,type:'skill',actorId:action.actorId,
    targetId:action.targetId,skillId:action.skillId,skillLevel:action.skillLevel,startMs:action.startMs,durationMs:action.endMs-action.startMs}))});
  const bindSwitches=(binding,switches)=>{
    working={...contract,teamSwitches:binding,teamSwitchState:switches};
    if(contract.passiveStartup?.policy==='source-team-first-passive-foreground-reference')working.passiveStartup={...contract.passiveStartup,
      foregroundWindows:switches.controlTimeline.intervals};
    next={...next,cnTeamSwitchState:switches,cnTeamInputIds:contract.teamInputs.map(input=>input.actionId)};
  };
  const refresh=sourceState=>{
    const binding={...contract.teamSwitches,inputs:contract.teamSwitches.inputs.filter(input=>processed.has(input.id))};
    const switches=compileCnTeamSwitches({scenario:next,contract:{...contract,teamSwitches:binding},gameData,sourceState});
    bindSwitches(binding,switches);return switches;
  };
  let lastPreview,displayObservation,observedProgramPrefix=restoredSwitchCheckpoint?.scenario.observedProgramPrefix??null;
  const observedFormContracts=new WeakMap();
  const preview=timeMs=>{
    if(lastPreview?.scenario===next&&lastPreview.contract===working&&lastPreview.timeMs===timeMs)return lastPreview.state;
    const state=createCnCombatTimelinePreview({scenario:{...next,time:{...next.time,durationMs:timeMs}},contract:working,observedProgramPrefix});
    const observed=captureCnProgramFormPrefix({scenario:{...next,time:{...next.time,durationMs:timeMs}},contract:working,
      formSelections:state.programRuns.formSelections,journal:state.programRuns.journal});
    if(observed){
      if(!observedFormContracts.has(working))observedFormContracts.set(working,isCnObservedSourceData({scenario:next,contract:working}));
      if(observedFormContracts.get(working))observedProgramPrefix=observed;
    }
    lastPreview={scenario:next,contract:working,timeMs,state};
    return state;
  };
  const collectNaturalDisplay=()=>{
    if(!collectTimelineDisplayFacts)return;
    // Earlier inputs may already have been observed by Linear. Insert those
    // facts before the terminal player's observation to retain action order.
    for(const fact of next.cnTimelineDisplayFacts??[])if(!displayFacts.has(fact.actionId))displayFacts.set(fact.actionId,fact);
    const observed=preview(durationMs);
    displayObservation={scenario:next,contract:working,state:observed};
    for(const life of observed.programRuns.mainSkillLifecycles??[]){
      const action=next.actions.find(action=>action.id===life.actionId);
      if(!action||!life.sourceConfiguredStopReached||!Number.isFinite(life.stoppedAtMs))continue;
      const joint=next.cnPostCounterInputDerivations?.find(row=>row.actionId===life.actionId)?.jointStrike;
      displayFacts.set(action.id,{actionId:action.id,skillId:action.skillId,formIndex:life.formIndex,
        naturalDurationMs:life.stoppedAtMs-(joint?.timeMs??action.startMs),source:'executed-prefix-natural-stop',
        ...collectCnActionDamageFacts(observed,[action.id])});
    }
    next.cnTimelineDisplayFacts=[...displayFacts.values()];
  };
  const append=(action,observed)=>{
    if(next.actions.some(existing=>existing.id===action.id))return;
    const value=asProject(next);
    for(const previous of value.actions.filter(previous=>previous.actorId===action.actorId&&previous.startMs<action.startMs&&previous.startMs+previous.durationMs>action.startMs)){
      const life=observed?.programRuns.mainSkillLifecycles.find(life=>life.actionId===previous.id);
      previous.durationMs=Math.min(action.startMs,life?.stoppedAtMs??action.startMs)-previous.startMs;
    }
    value.actions.push({...action,durationMs:durationMs-action.startMs});
    const previous=next;
    next=compile(value,gameData,{cnActionCostPolicy:contract.actionCosts?.policy,cnInstantCounterSources:previous.cnInstantCounterSources});
    for(const key of cnExpandedScenarioFields)if(previous[key])next[key]=previous[key];
    refresh();
  };
  const flushLeaves=(untilMs,switchBoundary=false)=>{
    const maxOperations=durationMs/20*scenario.actors.length+contract.teamSwitches.inputs.length+1;
    for(let attempt=0;attempt<maxOperations;attempt++){
      const state=preview(untilMs);
      const ready=state.programRuns.playerSwitchExits?.exits.filter(exit=>exit.leaveSkillPending&&
        exit.leaveSkillReleaseAtMs<untilMs&&!next.actions.some(action=>action.id===exit.leaveSkillActionId))??[];
      const exit=ready.sort((a,b)=>a.leaveSkillReleaseAtMs-b.leaveSkillReleaseAtMs)[0];
      const pendingIn=observation=>findCnPendingSourceMainSkillCast({scenario:next,state:observation,contract:working,gameData});
      let pending=pendingIn(state);
      // A truncated preview can mistake the highest charge stage reached
      // before this boundary for the default final stage. Expand against
      // the same world horizon as Linear, then apply the input boundary.
      if(pending?.triggerPhase==='charging'&&untilMs<durationMs)pending=pendingIn(preview(durationMs));
      const automatic=pending&&(pending.timeMs<untilMs||pending.triggerPhase==='charging'&&pending.timeMs===untilMs)?pending:null;
      if(automatic&&(!exit||automatic.timeMs<exit.leaveSkillReleaseAtMs||automatic.triggerPhase==='charging'&&automatic.timeMs===exit.leaveSkillReleaseAtMs)){
        if(switchBoundary&&automatic.triggerPhase==='charging'&&automatic.timeMs===untilMs&&
          automatic.actorId===resolveCnPlayerControlAt(working.teamSwitchState.state,untilMs)?.actorId)
          return {state,simultaneousCharge:automatic};
        const parent=next.actions.find(action=>action.id===automatic.sourceActionId);
        if(!parent)throw new Error('自动追击没有对应实际主技能');
        const previousActionCount=next.actions.length;
        next=expandCnLinearInputs({sourceProject:asProject(next),scenario:{...next,cnPostCounterBridgeInputs:[]},gameData,contract:working,
          inputs:[{actionId:parent.id,timeMs:parent.startMs}],counterDurationMs:durationMs,general:true,compile,
          initialRoutedInputs:next.cnPostCounterBridgeInputs??[],beforeMs:Math.min(untilMs,exit?.leaveSkillReleaseAtMs??Infinity),collectTimelineDisplayFacts});
        if(next.actions.length<=previousActionCount)
          throw new Error(`CN 退场展开没有推进原生派生 ${automatic.id}（${automatic.timeMs}ms）`);
        refresh();continue;
      }
      if(!exit)return {state};
      const release=working.teamSwitchState.generated.find(action=>action.id===exit.leaveSkillActionId);
      if(!release)throw new Error('实际离场等待结束但缺少对应星携来源');
      append({...release,startMs:exit.leaveSkillReleaseAtMs},state);
    }
    throw new Error('队伍退场派生未在真实切人数量内收敛');
  };
  if(restoredSwitchCheckpoint){
    const binding={...contract.teamSwitches,inputs:contract.teamSwitches.inputs.filter(input=>processed.has(input.id))};
    bindSwitches(binding,structuredClone(restoredSwitchCheckpoint.switches));
  }
  else if(prefix?.afterSwitch)bindSwitches(contract.teamSwitches,next.cnTeamSwitchState);
  else refresh();
  if(terminalCheckpoint){
    // Resume inside the same final batch. All previous inputs and switches
    // are identical, and the edited event is still its last same-owner row.
    for(const id of terminalCheckpoint.processedIds)processed.add(id);
    const binding={...contract.teamSwitches,inputs:contract.teamSwitches.inputs.filter(input=>processed.has(input.id))};
    bindSwitches(binding,structuredClone(terminalCheckpoint.switches));
    const input={...terminal,durationMs:durationMs-terminal.timeMs,sourceActionId:previous.actionId};
    next=expandCnLinearInputs({sourceProject:asProject(next),scenario:next,gameData,contract:working,general:true,
      counterDurationMs:durationMs,collectTimelineDisplayFacts,resumeCheckpoint:terminalCheckpoint.linear,
      onObservedProgramPrefix:nextPrefix=>{observedProgramPrefix=nextPrefix;},
      inputs:[previous,input],compile});
    refresh();
    collectNaturalDisplay();
    startEventIndex=events.length;
  }
  for(let eventIndex=startEventIndex;eventIndex<events.length;eventIndex++){
    const event=events[eventIndex];
    const {state,simultaneousCharge}=flushLeaves(event.timeMs,event.kind==='switch');
    const initialObservation=displayObservation?.scenario===next&&displayObservation.contract===working?displayObservation.state:null;
    displayObservation=null;
    if(event.kind==='switch'){
      if(observedProgramPrefix)observedProgramPrefix={...observedProgramPrefix,observationEndMs:Math.min(observedProgramPrefix.observationEndMs,event.timeMs)};
      processed.add(event.id);
      const switches=refresh(state);
      const request=switches.state.requests.find(request=>request.id===event.id);
      if(!request.accepted){
        const code=request.reason==='native-switch-state-cooldown'?'switch-cooldown':'rejected-action';
        const remainingMs=code==='switch-cooldown'?request.before.stateCooldownSeconds*1000:null;
        throw cnActionRejection(`切人 ${request.id} 未通过：${request.reason}`,request.id,code,{
          actorId:contract.teamSwitches.roster.find(row=>row.slot===request.before.controlledSlot)?.actorId,
          timeMs:event.timeMs,remainingMs,readyAtMs:remainingMs==null?null:event.timeMs+remainingMs,
          sourceEvidence:request.reason,
        });
      }
      if(simultaneousCharge?.actorId===request.sourceActorId)
        throw cnActionRejection(`切人 ${request.id} 在 ${event.timeMs}ms 与自动派生技能 ${simultaneousCharge.skillId} 的蓄力松手同帧，需要明确先后顺序`,
          request.id,'same-tick-uncertain',{actorId:request.sourceActorId,timeMs:event.timeMs,
            relatedActionIds:[simultaneousCharge.sourceActionId],sourceEvidence:'source-charge-release-order'});
      const pendingSwitchFreeze=getCnPendingContactFreezeBlocks({controls:state.programRuns.inputControls,actorId:request.sourceActorId,timeMs:event.timeMs});
      if(pendingSwitchFreeze.length){
        const first=pendingSwitchFreeze.reduce((a,b)=>a.timeMs<=b.timeMs?a:b);
        throw cnActionRejection(`切人 ${request.id} 在 ${event.timeMs}ms 的离场与输入时钟待定：前置动作 ${first.actionId} 在 ${first.timeMs}ms 存在未证实接触的卡肉冻结（${first.pendingReason}）`,
          request.id,'same-tick-uncertain',{actorId:request.sourceActorId,timeMs:event.timeMs,
            relatedActionIds:[first.actionId],sourceEvidence:first.sourceKey});
      }
      const enter=switches.generated.find(action=>action.sourceSwitchActionId===event.id&&action.sourceTriggerPhase==='on-enter');
      if(enter)append(enter,state);
      // At this exact boundary the exit tree may release immediately. Later
      // semantic events will also flush releases that waited for a main skill.
      const current=preview(event.timeMs),exit=current.programRuns.playerSwitchExits?.exits.find(exit=>exit.requestId===event.id&&exit.leaveSkillPending&&exit.leaveSkillReleaseAtMs===event.timeMs);
      if(exit){const action=working.teamSwitchState.generated.find(action=>action.id===exit.leaveSkillActionId);append({...action,startMs:event.timeMs},current);}
      if(checkpoints&&switchBoundary(eventIndex)){
          checkpoints.set(switchKey(eventIndex),{
            scenario:captureCnCompileCheckpoint(next,observedProgramPrefix),
            switches:structuredClone(working.teamSwitchState),
            processedIds:[...processed],
            displayFacts:[...displayFacts.entries()].map(([k,v])=>[k,structuredClone(v)]),
          });
      }
      continue;
    }
    const parent=next.actions.filter(action=>action.actorId===event.actorId).at(-1);
    let lastIndex=eventIndex;
    // A source input chain already advances every authored input and shared
    // world event. Keep consecutive same-actor inputs in that same interpreter instead
    // of rebuilding their entire history once per key. Team changes,
    // auto-chain boundaries and unresolved leaving entities remain explicit boundaries.
    if(batchNormals&&parent&&event.actionId!==contract.teamNormalChain?.seedActionId&&
        (state.programRuns.playerSwitchExits?.exits??[]).every(exit=>exit.entityLeft)&&
        !(working.teamSwitchState?.releases??[]).some(r=>r.triggered&&r.triggerPhase==='on-exit'&&!next.actions.some(a=>a.id===r.actionId))){
      while(lastIndex+1<events.length){
        const previous=events[lastIndex],candidate=events[lastIndex+1];
        if(candidate.kind!=='skill'||candidate.actionId===contract.teamNormalChain?.seedActionId||candidate.actorId!==event.actorId||
            candidate.timeMs<=previous.timeMs)break;
        lastIndex++;
      }
    }
    const following=events[lastIndex+1],batch=events.slice(eventIndex,lastIndex+1);
    const onTerminalCheckpoint=terminalKey!==null&&!following&&batch.length>1?linear=>{
      checkpoints.set(terminalKey,{linear,switches:structuredClone(working.teamSwitchState),
        processedIds:[...processed],displayFacts:structuredClone([...displayFacts])});
    }:undefined;
    const inputs=batch.map((item,index)=>({...item,durationMs:durationMs-item.timeMs,
      sourceActionId:index?batch[index-1].actionId:parent?.id}));
    const input=inputs[0];
    if(!parent)next=expandCnPermissionInput({sourceProject:asProject(next),scenario:next,gameData,contract:working,input,state,compile});
    else next=expandCnLinearInputs({sourceProject:asProject(next),scenario:{...next,cnPostCounterBridgeInputs:[]},gameData,contract:working,general:true,
      counterDurationMs:durationMs,collectTimelineDisplayFacts,initialRoutedInputs:next.cnPostCounterBridgeInputs??[],beforeMs:following?.timeMs??Infinity,
      beforeActionId:following?.actionId??following?.id,
      initialObservation,initialObservedProgramPrefix:observedProgramPrefix,onObservedProgramPrefix:nextPrefix=>{observedProgramPrefix=nextPrefix;},
      inputs:[{actionId:parent.id,timeMs:parent.startMs},...inputs],compile,onTerminalCheckpoint});
    if(contract.teamNormalChain?.seedActionId===event.actionId)next=expandCnLinearInputs({sourceProject:asProject(next),scenario:{...next,cnPostCounterBridgeInputs:[]},gameData,contract:working,
      general:true,counterDurationMs:durationMs,collectTimelineDisplayFacts,initialRoutedInputs:next.cnPostCounterBridgeInputs??[],
      initialObservedProgramPrefix:observedProgramPrefix,onObservedProgramPrefix:nextPrefix=>{observedProgramPrefix=nextPrefix;},
      inputs:[{actionId:event.actionId,timeMs:event.timeMs}],autoNormalChain:contract.teamNormalChain,compile});
    refresh();
    eventIndex=lastIndex;
    // The next same-Hero normal input already observes this entire prefix in
    // expandCnLinearInputs and retains its natural stop/hits. Avoid a second
    // full-world display replay here. Keep the old observation at boundaries
    // and whenever an actual leaving entity still needs to be resolved.
    const observedByNextNormal=event.inputType===1&&following?.kind==='skill'&&following.inputType===1&&
      following.actorId===event.actorId&&(state.programRuns.playerSwitchExits?.exits??[]).every(exit=>exit.entityLeft);
    if(!observedByNextNormal)collectNaturalDisplay();
  }
  // A later ordinary input must get its own flush to its input time. The
  // final observation can have already generated exits or other main skills
  // beyond that boundary, so it is not the switch append checkpoint.
  if(onSwitchCheckpoint&&events.at(-1)?.kind==='switch')
    onSwitchCheckpoint({scenario:{...next},displayFacts:[...displayFacts],timeMs:events.at(-1).timeMs});
  flushLeaves(durationMs);
  next.cnTeamSwitchState=working.teamSwitchState;
  next.cnTeamInputIds=contract.teamInputs.map(input=>input.actionId);
  contract.teamSwitchState=working.teamSwitchState;
  if(working.passiveStartup)contract.passiveStartup=working.passiveStartup;
  // The last switch can change later autonomous summon output. Reobserve
  // natural mains in that final world; interrupted mains keep their earlier
  // counterfactual reference because collectNaturalDisplay never replaces them.
  if(events.at(-1)?.kind==='switch')collectNaturalDisplay();
  setCnScenarioObservedProgramPrefix(next,observedProgramPrefix);
  return next;
}
