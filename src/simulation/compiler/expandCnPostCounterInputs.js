import {bindCnExpansionCompiler,compileCnProject} from './compileCnProject';
import {captureCnProgramFormPrefix} from './compileCnActionProgramInputs';
import {isCnObservedSourceData} from '../mechanics/cnNativePrefixReadCache';
import {createCnCombatTimelinePreview as createCnCombatTimelineAdapter,observeCnJointStrikeInput} from '../mechanics/cnCombatTimelineAdapter';
import {expandCnBridgeSuccessors} from './expandCnBridgeSuccessors';
import {expandCnCounterSuccessors} from './expandCnCounterSuccessors';
import {cnProgramBridgeId,resolveCnNormalPressOnlyInput} from '../mechanics/cnActionBridges';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {assertCnSourceInputAllowed,getCnPendingContactFreezeBlocks} from '../mechanics/cnInputControls';
import {resolveCnDodgeNormalSkill,resolveCnDodgeInputSkill,resolveCnLiveDodgeRecoverBlock} from '../mechanics/cnGroundDodge';
import {bindCnQualifiedInitialEntry,CN_CONTROLLED_HERO_ACTION_POLICY} from '../mechanics/cnPlayerSwitchState';
import {projectCnNormalContinuations} from '../projection/cnNormalContinuations';
import {projectCnSemanticMainSkillGroups,collectCnActionDamageFacts} from '../projection/cnActionCompletions';
import {resolveCnGradeSkillId} from '../mechanics/cnGradeAttributes';
import {resolveCnSkillConfiguration} from '../mechanics/cnSkillLevels';
import {resolveCnSkillCooldown,selectCnSkillCooldownModifications} from '../mechanics/cnSkillCooldown';
import {isCnHandoffProbeInput} from '../mechanics/cnHandoffProbe';
import {cnActionRejection} from '../../domain/cnActionRejection';
const normalizeCnTacticalInput=input=>input?.inputType===101?{...input,inputType:7,sourceSlot:input.sourceSlot??101}:
  input?.inputType===301?{...input,inputType:11,sourceSlot:input.sourceSlot??301}:input;
import {captureCnCompileCheckpoint,cnCompileCheckpointContext,cnCompileInputPrefix,cnExpandedScenarioFields,
  createCnCompileCheckpointAccess,restoreCnCompileCheckpoint} from './cnCompileCheckpoints';
import {supportsCnTriggeredSkillCast} from '../mechanics/cnTriggeredSkillCasts';
import {createCnNormalTapReference} from '../../domain/actionInputSemantics';
import {resolveCnPlayerControlAt} from '../mechanics/cnPlayerSwitchState';
import {CN_LIVE_35102511_SOURCE_ID,isCnLive35102511Build} from './cnSourceSnapshot';
import {CN_HERO_JOINT_STRIKE_SLOT,CN_JOINT_STRIKE_INPUT,CN_PET_COMMAND_INPUT,CN_PET_COMMAND_SLOT,CN_PET_JOINT_STRIKE_SLOT} from '../../domain/cnPetPlanning';

// Standing, no external control reference: mode-zero windows grant input
// permission; the actor's attackSkill, not the window's skillId, is cast.
export function expandCnPostCounterInputs({project:sourceProject,scenario,gameData,contract}) {
  const binding=contract?.postCounterInputs;
  if(binding==null)return scenario;
  if(binding.policy!=='standing-source-permission-reference'||!Array.isArray(binding.inputs)||!binding.inputs.length)
    throw new Error('CN post-counter input requires an explicit standing reference input chain');
  const input=binding.inputs[0],parent=scenario.actions.at(-1);
  if(!parent||parent.id!==input.sourceActionId||!scenario.cnCounterDerivations?.some(d=>d.actionId===parent.id)||input.inputType!==1||
      !input.actionId||scenario.actions.some(a=>a.id===input.actionId)||!Number.isSafeInteger(input.timeMs)||
      input.timeMs<=parent.startMs||input.timeMs>=parent.endMs||!Number.isSafeInteger(input.durationMs)||input.durationMs<=0)
    throw new Error('CN post-counter normal requires a terminal burst and distinct input action');
  const state=createCnCombatTimelineAdapter({scenario,contract});
  const windows=state.programRuns.interruptWindows.filter(w=>w.actionId===parent.id&&w.dispatchKind==='stop-current-skill'&&
    w.inputPermissions.normalAttack===true&&w.observedUpdateTimes.includes(input.timeMs));
  if(windows.length!==1)throw new Error('CN post-counter normal requires one observed attack permission window');
  const manualEvents=[...(contract.packets??[]),...(contract.layerInjections??[]),...(contract.counterDispels??[]),
    ...(contract.skillIndexEvents??[]),...(contract.markConsumptions??[]),...(contract.windConsumeRequests??[]),...(contract.actionLayerBindings?.receipts??[])];
  if(manualEvents.some(e=>(e.actionId??e.sourceActionId)===parent.id&&e.timeMs>input.timeMs))
    throw new Error('CN post-counter interruption leaves manual source events beyond the cut');
  const actor=scenario.actors.find(a=>a.id===parent.actorId);
  const bundles=gameData.heroBundles.filter(b=>b.hero.id===actor.characterId);
  if(bundles.length!==1||!Number.isSafeInteger(bundles[0].hero.attackSkill))throw new Error('CN normal input requires unique source attackSkill');
  const project=structuredClone(sourceProject);
  project.actions=scenario.actions.map(a=>({id:a.id,type:'skill',actorId:a.actorId,targetId:a.targetId,skillId:a.skillId,
    skillLevel:a.skillLevel,startMs:a.startMs,durationMs:(a.id===parent.id?input.timeMs:a.endMs)-a.startMs}));
  project.actions.push({id:input.actionId,type:'skill',actorId:parent.actorId,targetId:parent.targetId,
    skillId:bundles[0].hero.attackSkill,skillLevel:actor.nativeOwnedSkills?.levels?.[bundles[0].hero.attackSkill]??1,startMs:input.timeMs,durationMs:input.durationMs});
  let next=compileCnProject(project,gameData,{cnActionCostPolicy:contract.actionCosts?.policy,cnInstantCounterSources:scenario.cnInstantCounterSources});
  next.cnBridgeDerivations=structuredClone(scenario.cnBridgeDerivations??[]);
  next.cnCounterDerivations=structuredClone(scenario.cnCounterDerivations??[]);
  next.cnInstantCounterSources=structuredClone(scenario.cnInstantCounterSources??[]);
  next.cnPostCounterInputDerivations=[...(scenario.cnPostCounterInputDerivations??[]),{actionId:input.actionId,sourceActionId:parent.id,timeMs:input.timeMs,
    actorId:parent.actorId,skillId:bundles[0].hero.attackSkill,windowSourceKey:windows[0].sourceKey,
    policy:binding.policy,stopNormalAttack:true,skillSelection:'hero-attackSkill',formSelection:'current-skill-index-state'}];
  return expandCnLinearInputs({sourceProject,scenario:next,gameData,contract,inputs:binding.inputs,
    counterDurationMs:parent.endMs-parent.startMs});
}

// Complete the public normal macro's strictly source-proven pure-control
// opener. Raw single inputs remain Down-only. The sample clock is an explicit
// contract reference, not a claim about physical mouse-event frame timing.
function findCnNormalTapPress({scenario,state,contract,gameData}){
  const binding=contract?.normalInputGestures;
  if(!binding)return null;
  if(binding.policy!=='source-control-normal-short-release-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      !Array.isArray(binding.inputs)||binding.stepMs!==contract.automaticActionPrograms.stepMs)
    throw new Error('完整普攻短按缺少当前来源输入采样合同');
  const ids=new Set([...binding.inputs.map(input=>input.actionId),
    ...(contract.sourceInputSequence?.autoNormalChain?.actionIds??[]),...(contract.teamNormalChain?.actionIds??[])]);
  for(const action of scenario.actions){
    if(!ids.has(action.id)||scenario.cnTriggeredSkillDerivations?.some(d=>d.triggerPhase==='input-press'&&d.sourceActionId===action.id))continue;
    const life=state.programRuns.mainSkillLifecycles.find(life=>life.actionId===action.id);
    if(life?.sourceControlOnly!==true)continue;
    const timeMs=action.startMs+binding.stepMs;
    if(timeMs>=scenario.time.durationMs)continue;
    const path=contract.independentPrograms?.policy==='preloaded-shared-world-reference'?
      [timeMs/binding.stepMs,1,scenario.actions.length]:[scenario.actions.length,0];
    const controlling=contract.teamSwitchState?.state;
    if(controlling&&resolveCnPlayerControlAt(controlling,timeMs,path)?.actorId!==action.actorId)continue;
    const windows=state.programRuns.interruptWindows.filter(window=>window.actionId===action.id&&window.dispatchKind==='stop-current-skill'&&
      window.inputPermissions.heavy===true&&window.observedUpdateTimes.includes(timeMs));
    if(!windows.length)continue;
    const actor=action.actor,bundle=gameData.heroBundles.find(bundle=>bundle.hero.id===actor.characterId);
    const fallbackSkillId=String(bundle.hero.skillList).split('|').map(value=>value.split('#').map(Number)).find(value=>value[0]===2)?.[1];
    const skillId=state.skillIndices.resolveSlot({actorId:actor.id,slot:2,fallbackSkillId,timeMs,sourceSequencePath:path});
    const configuration=resolveCnSkillConfiguration({skill:bundle.skills.find(skill=>skill.skillId===skillId),owned:actor.nativeOwnedSkills}).configuration;
    const rows=gameData.nativeSkillLogicRows.filter(row=>row.skillId===configuration.controlId);
    if(rows.length!==1)throw new Error('完整普攻短按缺少实际 Press 技能配置');
    const row=rows[0],pressedSeconds=Math.fround(binding.stepMs/1000);
    if(row.inputTriggerType!==1||pressedSeconds<Math.fround(Math.fround(row.holdTriggerTime)*Math.fround(0.001)))continue;
    const modifications=selectCnSkillCooldownModifications({events:state.layerInjections.cooldownModifications,actorId:actor.id,
      skillId,skillIndices:state.skillIndices,hero:bundle.hero});
    if(contract.sourceSkillCooldown&&!resolveCnSkillCooldown({scenario,contract,actor,skillId,timeMs,controlId:configuration.controlId,modifications,
      effectTimeline:state.effectTimeline,slot:2}).ready)continue;
    return {id:`normal-tap:${action.id}`,listenerId:`normal-tap:${action.id}`,sourceActionId:action.id,listenerActionId:action.id,
      actorId:actor.id,skillId,formIndex:state.skillIndices.resolve({actorId:actor.id,skillId,timeMs,sourceSequencePath:path}),timeMs,
      triggerPhase:'input-press',policy:binding.policy,sourceSequencePath:path,executionStatus:'pending-main-skill-cast',
      inputGesture:{...createCnNormalTapReference({downTimeMs:action.startMs,pressTimeMs:timeMs,stepMs:binding.stepMs}),downCast:'source-control-cast'}};
  }
  return null;
}

export function findCnPendingSourceMainSkillCast({scenario,state,contract,gameData}){
  const charging=(state.actionBridges?.requests??[]).filter(request=>request.requestKind==='charging-release-skill'&&
    !scenario.cnTriggeredSkillDerivations?.some(d=>d.triggerPhase==='charging'&&d.sourceActionId===request.sourceActionId)).map(request=>({
      ...request,id:'charging:'+request.bridgeId+':'+request.timeMs,policy:'source-charging-input-main-skill-reference',
      skillId:request.targetSkillId,formIndex:request.targetSkillIndex,listenerId:request.bridgeId,
      listenerActionId:request.sourceActionId,triggerPhase:'charging',executionStatus:'pending-main-skill-cast'}));
  const normal=findCnNormalTapPress({scenario,state,contract,gameData});
  return [...(state.triggeredSkillCasts??[]).filter(request=>request.executionStatus==='pending-main-skill-cast'),...charging,...(normal?[normal]:[])]
    .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath))[0];
}

export function expandCnSourceInputSequence({project,scenario,gameData,contract,collectTimelineDisplayFacts=false,
  prefix=null,compile=compileCnProject,prefixCache=null,prefixCacheScope=null}) {
  const binding=contract?.sourceInputSequence;
  if(binding==null)return scenario;
  const root=scenario.actions[0];
  const hero=gameData.heroBundles.find(b=>b.hero.id===root?.actor.characterId)?.hero;
  const heavyId=String(hero?.skillList??'').split('|').map(v=>v.split('#').map(Number)).find(v=>v[0]===2)?.[1];
  const general=binding.policy==='standing-general-source-input-sequence';
  const slots=String(hero?.skillList??'').split('|').map(v=>v.split('#').map(Number));
  const entrySkill=slots.find(v=>v[0]===203)?.[1];
  const entryRoot=general&&root?.skillId===entrySkill;
  const controlled=contract.playerSwitches?.actionPolicy===CN_CONTROLLED_HERO_ACTION_POLICY;
  if(entryRoot&&(!['explicit-preconditions-satisfied-reference','source-player-switch-qualified-reference'].includes(binding.initialEntry?.policy)||binding.initialEntry.sourceSlot!==203))
    throw new Error('CN initial entry requires an explicit entry precondition reference; source input does not establish switch eligibility');
  if(entryRoot&&binding.initialEntry.policy==='source-player-switch-qualified-reference'||controlled)
    bindCnQualifiedInitialEntry({scenario,contract,root,allowPendingEntries:true});
  if(contract.playerSwitches&&(!controlled&&!entryRoot||entryRoot&&binding.initialEntry?.policy!=='source-player-switch-qualified-reference'))
    throw new Error('CN player switch state cannot be attached without its actual qualified initial entry');
  if(binding.initialEntry&&!entryRoot)throw new Error('CN initial entry reference must match the source entry slot');
  const petRootBound=contract.nativePetCommands?.deployments.some(row=>row.ownerActorId===root?.actorId);
  const liveTactical=isCnLive35102511Build(scenario.build)||scenario.sourceSnapshot?.id===CN_LIVE_35102511_SOURCE_ID;
  const aerialRoots=liveTactical?String(hero?.aerialSkillList??'').split('|').filter(Boolean).map(v=>Number(v.split('#')[1])).filter(Number.isSafeInteger):[];
  const sourceRoots=[hero?.attackSkill,
    ...slots.filter(v=>[2,3,4,101,102,203,...(liveTactical?[209]:[])].includes(v[0])||
      petRootBound&&v[0]===CN_PET_COMMAND_SLOT).map(v=>v[1]),...aerialRoots]
    .map(skillId=>resolveCnGradeSkillId(root?.actor,skillId));
  if(!['standing-source-input-sequence','standing-general-source-input-sequence'].includes(binding.policy)||!Array.isArray(binding.inputs)||scenario.actions.length!==1||
      !root||(general?!sourceRoots.includes(root.skillId):root.skillId!==heavyId)||!Number.isSafeInteger(binding.counterDurationMs)||binding.counterDurationMs<=0||
      !contract.automaticActionPrograms||!contract.counterTriggers||
      !Array.isArray(contract.automaticActionBridges?.inputs)||!Array.isArray(contract.automaticActionBridges?.successors)||
      contract.automaticActionBridges?.inputs?.length||contract.automaticActionBridges?.successors?.length||
      contract.counterTriggers.successors?.length||contract.postCounterInputs)
    throw new Error('CN source input sequence requires one source-owned root and an unmixed source contract');
  const previousInputs=prefix?.input.cnCombatContract.sourceInputSequence.inputs;
  const previous=previousInputs?.at(-1)??{actionId:root.id,timeMs:root.startMs};
  const seed=prefix?{...prefix.scenario,time:scenario.time,cnPostCounterBridgeInputs:[],sourceProject:{...prefix.scenario.sourceProject,time:project.time,metadata:project.metadata}}:scenario;
  const expanded=expandCnLinearInputs({sourceProject:project,scenario:seed,gameData,contract,
    inputs:[previous,...binding.inputs.slice(previousInputs?.length??0)],counterDurationMs:binding.counterDurationMs,general,collectTimelineDisplayFacts,
    autoNormalChain:binding.autoNormalChain,initialRoutedInputs:prefix?.scenario.cnPostCounterBridgeInputs??[],compile,
    prefixCache:prefix?null:prefixCache,prefixCacheScope});
  if(controlled)bindCnQualifiedInitialEntry({scenario:expanded,contract,root:expanded.actions[0]});
  return expanded;
}

export function expandCnLinearInputs({sourceProject,scenario,gameData,contract,inputs,counterDurationMs,general=false,collectTimelineDisplayFacts=false,autoNormalChain,
  initialRoutedInputs=[],beforeMs=Infinity,beforeActionId,initialObservation=null,initialObservedProgramPrefix=null,onObservedProgramPrefix=null,
  compile=compileCnProject,prefixCache=null,prefixCacheScope=null,resumeCheckpoint=null,onTerminalCheckpoint}) {
  compile=bindCnExpansionCompiler(sourceProject,gameData,compile);
  const liveTactical=isCnLive35102511Build(scenario.build)||scenario.sourceSnapshot?.id===CN_LIVE_35102511_SOURCE_ID;
  const terminalIndex=inputs.length-1;
  const checkpoints=prefixCache&&terminalIndex>1&&!autoNormalChain&&!contract.teamNormalChain
    ?createCnCompileCheckpointAccess(prefixCache,cnCompileCheckpointContext({project:sourceProject,contract,gameData,inputs,
      scope:prefixCacheScope,flags:['linear',counterDurationMs,general,collectTimelineDisplayFacts,initialRoutedInputs,
        contract.teamSwitches?.inputs,scenario.cnTeamSwitchState,
        scenario.actions.map(({actor:_actor,target:_target,...action})=>action),
        cnExpandedScenarioFields.map(key=>scenario[key]),
      ]})):null;
  const checkpointKey=checkpoints?.key(cnCompileInputPrefix(contract,inputs.slice(0,terminalIndex)));
  const checkpoint=resumeCheckpoint??checkpoints?.get(checkpointKey);
  let next=checkpoint?restoreCnCompileCheckpoint(scenario,checkpoint.scenario):scenario;
  // The prefix is already executed to establish input permissions. Retain its
  // observed natural stop for display clipping, without another simulation or
  // deriving durations from frame counts. Full combat compilation is unchanged.
  const displayFacts=new Map(checkpoint?structuredClone(checkpoint.displayFacts):
    (scenario.cnTimelineDisplayFacts??[]).map(fact=>[fact.actionId,structuredClone(fact)]));
  const collectDisplayFacts=(state,actions,observedScenario=next)=>{
    if(!collectTimelineDisplayFacts)return;
    for(const life of state.programRuns.mainSkillLifecycles??[]){
      const action=actions.find(a=>a.id===life.actionId);
      const released=life.termination==='source-input-interruption'&&observedScenario.cnTriggeredSkillDerivations?.some(derived=>
        derived.triggerPhase==='charging'&&derived.sourceActionId===life.actionId&&derived.timeMs===life.stoppedAtMs);
      const joint=observedScenario.cnPostCounterInputDerivations?.find(row=>row.actionId===life.actionId)?.jointStrike;
      if(action&&(life.sourceConfiguredStopReached||released)&&Number.isFinite(life.stoppedAtMs))displayFacts.set(action.id,{
        actionId:action.id,skillId:action.skillId,formIndex:life.formIndex,
        naturalDurationMs:life.stoppedAtMs-(joint?.timeMs??action.startMs),
        source:released?'executed-charging-release-source-prefix':'executed-prefix-natural-stop',
        ...collectCnActionDamageFacts(state,[action.id]),
      });
    }
    for(const group of projectCnSemanticMainSkillGroups({scenario:observedScenario,lifecycles:state.programRuns.mainSkillLifecycles})){
      const rootId=group.actionId;
      const root=actions.find(action=>action.id===rootId);
      const members=new Set(group.sourceActionIds);
      const lives=state.programRuns.mainSkillLifecycles.filter(life=>members.has(life.actionId));
      const last=lives.at(-1);
      if(root&&last?.sourceConfiguredStopReached)displayFacts.set(rootId,{actionId:rootId,skillId:root.skillId,
        formIndex:lives[0].formIndex,naturalDurationMs:last.stoppedAtMs-root.startMs,source:'executed-triggered-main-chain-natural-stop',
        ...collectCnActionDamageFacts(state,members)});
    }
  };
  const project={actions:scenario.actions},parent={startMs:0,endMs:counterDurationMs};
  const binding={inputs:[...inputs],policy:'standing-source-permission-reference'};
  const normalTapIds=new Set([...(contract.normalInputGestures?.inputs??[]).map(input=>input.actionId),
    ...(autoNormalChain?.actionIds??[]),...(contract.sourceInputSequence?.autoNormalChain?.actionIds??[]),...(contract.teamNormalChain?.actionIds??[])]);
  if(autoNormalChain&&(!general||!['source-resource-bounded-normal-inputs','source-window-bounded-normal-inputs'].includes(autoNormalChain.policy)||
    !Array.isArray(autoNormalChain.actionIds)||!autoNormalChain.actionIds.length||autoNormalChain.actionIds[0]!==autoNormalChain.seedActionId||
    new Set(autoNormalChain.actionIds).size!==autoNormalChain.actionIds.length||!autoNormalChain.normalSkillIds?.length||
    !Array.isArray(autoNormalChain.counterElementIds)||!Array.isArray(autoNormalChain.dispelSourceKeys)||
    autoNormalChain.policy==='source-resource-bounded-normal-inputs'&&(!autoNormalChain.counterElementIds.length||!autoNormalChain.dispelSourceKeys.length)))
    throw new Error('CN resource normal chain requires bounded source-owned input identities');
  const autoSeen=new Set();let autoCount=1,resourceSpent=false;
  {
    const ids=new Set(checkpoint?.ids??project.actions.map(a=>a.id));
    const routed=structuredClone(checkpoint?.routed??initialRoutedInputs);
    let working={...contract,automaticActionBridges:{...contract.automaticActionBridges,
      inputs:[...contract.automaticActionBridges.inputs,...routed],successors:[]}};
    const initialWorking=working;
    // Team already observed this exact world for natural-display facts.
    // The ordinary bridge routes move between two input lists read together
    // by the adapter. Charging and any relaxed-preview-only state still
    // require the original strict observation.
    const openingObservation=initialObservation&&contract.teamSwitches&&!contract.playerSwitches&&
      !contract.automaticActionBridges.successors?.length&&routed.every(input=>
        input.routing==='active-continuous-bridge'&&input.skillEventType==null||
        input.routing==='active-cast-skill'&&input.skillEventType===3)&&
      !initialObservation.triggeredSkillCasts.some(request=>request.executionStatus==='pending-main-skill-cast')&&
      !contract.shieldEvents?.some(event=>Number.isInteger(event.timeMs)&&event.timeMs>scenario.time.durationMs)?initialObservation:null;
    const prefixPreviews=new WeakMap(),formFactContracts=new WeakMap();
    let observedProgramPrefix=checkpoint?.scenario.observedProgramPrefix??initialObservedProgramPrefix;
    const readPreview=state=>{
      const cached=prefixPreviews.get(state);
      return cached?.contract===working?cached.preview:null;
    };
    const previewPrefix=state=>{
      const cached=readPreview(state);
      if(cached)return cached;
      const preview=(state===scenario&&working===initialWorking?openingObservation:null)??createCnCombatTimelineAdapter({scenario:state,contract:working,
        observedProgramPrefix,stopAtPendingCounterCast:true});
      const observed=captureCnProgramFormPrefix({scenario:state,contract:working,formSelections:preview.programRuns.formSelections,journal:preview.programRuns.journal});
      if(observed&&!formFactContracts.has(working))formFactContracts.set(working,isCnObservedSourceData({scenario:state,contract:working}));
      if(observed&&formFactContracts.get(working)){
        observedProgramPrefix=observed;
        onObservedProgramPrefix?.(observed);
      }else{
        observedProgramPrefix=null;
      }
      prefixPreviews.set(state,{contract:working,preview});return preview;
    };
    const hasSourceSkillCasts=working.automaticSkillCasts&&working.actionLayerBindings?.objects?.some(element=>
      supportsCnTriggeredSkillCast(element,scenario.build));
    const projectAt=state=>({...copySourceProject(sourceProject,compile),actions:state.actions.map(a=>({id:a.id,type:'skill',actorId:a.actorId,
      targetId:a.targetId,skillId:a.skillId,skillLevel:a.skillLevel,startMs:a.startMs,durationMs:a.endMs-a.startMs}))});
    const recordPressOnly=(expanded,reference,input,predecessor,preview)=>{
      if(!reference)return expanded;
      const action=expanded.actions.find(action=>action.id===input.actionId),bridge=expanded.cnBridgeDerivations?.find(derived=>derived.actionId===action.id);
      const path=bridge?.sourceSequencePath??(working.independentPrograms?.policy==='preloaded-shared-world-reference'?
        [action.startMs/reference.stepMs,1,expanded.actions.length-1]:[expanded.actions.length-1,0]);
      const formIndex=bridge?.targetSkillIndex??preview.skillIndices.resolve({actorId:action.actorId,skillId:action.skillId,timeMs:action.startMs,sourceSequencePath:path});
      expanded.cnTriggeredSkillDerivations=[...(expanded.cnTriggeredSkillDerivations??[]),{id:`normal-tap:${action.id}`,listenerId:`normal-tap:${action.id}`,
        actionId:action.id,sourceActionId:predecessor.id,listenerActionId:action.id,actorId:action.actorId,skillId:action.skillId,formIndex,
        timeMs:action.startMs,sourceSequencePath:path,triggerPhase:'input-press',policy:working.normalInputGestures.policy,
        semanticActionId:action.id,interruptedSemanticActionId:action.id,executionStatus:'expanded-action',inputGesture:reference.inputGesture}];
      return expanded;
    };
    const expandPendingSkillCasts=(initial,beforeMs=Infinity,boundaryActionId)=>{
      if(!hasSourceSkillCasts&&!working.automaticChargingInputs?.inputs.length&&!working.normalInputGestures?.inputs.length)return initial;
      let state=initial;
      const observed=new Set();
      for(;;){
        const preview=previewPrefix(state);
        const request=findCnPendingSourceMainSkillCast({scenario:state,state:preview,contract:working,gameData});
        const pendingCounter=preview.counterTriggers.pendingExecutions[0];
        if(pendingCounter&&(!request||pendingCounter.startMs<=request.timeMs))return state;
        if(!request||request.timeMs>beforeMs)return state;
        if(request.timeMs===beforeMs&&request.triggerPhase!=='charging')
          throw cnActionRejection(`${beforeMs}ms 的输入与自动派生技能 ${request.skillId} 同帧，需要明确先后顺序`,
            boundaryActionId,'same-tick-uncertain',{actorId:request.actorId,timeMs:beforeMs,
              relatedActionIds:[request.sourceActionId],sourceEvidence:request.sourceKey??'source-triggered-main-skill'});
        const predecessor=state.actions.filter(action=>action.actorId===request.actorId&&action.startMs<=request.timeMs).at(-1);
        if(request.sourceActionId!==predecessor.id)throw new Error('跨输入动作的自动追击还缺少主技能切换顺序');
        const semanticRoot=id=>state.cnTriggeredSkillDerivations?.find(d=>d.actionId===id)?.semanticActionId??id;
        const dodgeNormalContinuation=isCnLive35102511Build(state.build)&&predecessor.actor.characterId===104001&&
          request.triggerPhase==='event'&&request.triggeringElementId===104001491&&[10400115,10400125].includes(predecessor.skillId);
        const semanticActionId=semanticRoot(dodgeNormalContinuation?predecessor.id:request.listenerActionId);
        const interruptedSemanticActionId=state.cnTriggeredSkillDerivations?.find(d=>d.actionId===predecessor.id)?.interruptedSemanticActionId??semanticRoot(predecessor.id);
        collectDisplayFacts(preview,state.actions,state);
        const key=`${request.skillId}|${request.timeMs}`;
        if(observed.has(key))throw new Error('命中触发技能在同一时点形成循环');observed.add(key);
        const actionId=`auto-${request.triggerPhase==='zero'?'zero':request.triggerPhase==='charging'?'charge':request.triggerPhase==='input-press'?'press':request.triggerPhase==='event'?'event':'hit'}-${request.listenerId}`;
        if(ids.has(actionId))throw new Error('命中触发技能的动作身份重复');
        const actor=predecessor.actor,bundle=gameData.heroBundles.find(bundle=>bundle.hero.id===actor.characterId);
        const configuration=resolveCnSkillConfiguration({skill:bundle.skills.find(skill=>skill.skillId===request.skillId),owned:actor.nativeOwnedSkills});
        const logic=gameData.nativeSkillLogicRows?.filter(row=>row.skillId===configuration.configuration.controlId)??[];
        if(logic.length!==1||logic[0].skillLogicType===6||configuration.configuration.sourceRow.spCost!==0)
          throw new Error('触发技能的被动执行或资源消耗尚未接入');
        const expanded=projectAt(state),previous=state;
        if(request.triggerPhase==='input-press'){
          state=expandCnPermissionInput({sourceProject:expanded,scenario:state,gameData,contract:working,state:preview,compile,
            input:{actionId,actorId:actor.id,inputType:2,timeMs:request.timeMs,durationMs:state.time.durationMs-request.timeMs}});
          state.cnTriggeredSkillDerivations=[...(previous.cnTriggeredSkillDerivations??[]),{...request,actionId,semanticActionId,interruptedSemanticActionId}];
          ids.add(actionId);continue;
        }
        const life=preview.programRuns.mainSkillLifecycles.find(life=>life.actionId===predecessor.id);
        expanded.actions.find(action=>action.id===predecessor.id).durationMs=Math.min(request.timeMs,life?.stoppedAtMs??request.timeMs)-predecessor.startMs;
        expanded.actions.push({id:actionId,type:'skill',actorId:actor.id,targetId:predecessor.targetId,skillId:request.skillId,
          skillLevel:configuration.configurationLevel,startMs:request.timeMs,durationMs:state.time.durationMs-request.timeMs});
        state=compile(expanded,gameData,{cnActionCostPolicy:working.actionCosts?.policy,cnInstantCounterSources:state.cnInstantCounterSources});
        for(const key of ['cnBridgeDerivations','cnCounterDerivations','cnInstantCounterSources','cnPostCounterInputDerivations','cnPostCounterBridgeInputs','cnTeamSwitchState','cnTeamInputIds'])
          if(previous[key])state[key]=structuredClone(previous[key]);
        state.cnTriggeredSkillDerivations=[...(previous.cnTriggeredSkillDerivations??[]),{...request,actionId,
          semanticActionId,interruptedSemanticActionId}];
        ids.add(actionId);
      }
    };
    const expandPendingCounter=(state,beforeMs=Infinity,boundaryActionId)=>{
      const source=state.actions.at(-1);
      // With listener-acquisition routing only an own listener creates the
      // source event. Avoid replaying the entire prefix for FX-only actions.
      if(working.counterTriggers?.eventSource==='listener-acquisition') {
        const counter=state.cnCounterDerivations?.find(d=>d.actionId===source.id);
        const candidates=working.automaticActionPrograms.templates.filter(t=>t.skillId===source.skillId&&
          (counter==null||t.program.formIndex===counter.formIndex));
        if(!candidates.some(t=>t.program.instructions.some(i=>t.selectedOrdinals.includes(i.ordinal)&&
            i.ownElements?.some(e=>e.type==='ConfigTTriggerElementParams'))))return state;
      }
      // The targeted preview only stops the ordinary event loop early on
      // this action's cast. If the unchanged full observation has no such
      // cast, replaying the world cannot discover one.
      const observed=readPreview(state);
      if(observed&&!observed.counterTriggers.requests.some(r=>r.kind==='cast-skill'&&r.sourceActionId===source.id))return state;
      const preview=observed??createCnCombatTimelineAdapter({scenario:state,contract:working,counterPreviewActionId:source.id});
      const requests=preview.counterTriggers.requests.filter(r=>r.kind==='cast-skill'&&r.sourceActionId===source.id&&
        !state.cnCounterDerivations?.some(d=>d.eventId===r.eventId));
      if(!requests.length||requests[0].timeMs>beforeMs)return state;
      if(requests.length!==1||requests[0].timeMs===beforeMs)
        throw cnActionRejection('CN simultaneous input and counter cast require explicit native ordering',
          requests.length===1?boundaryActionId:null,'same-tick-uncertain',{actorId:source.actorId,
            timeMs:beforeMs,relatedActionIds:[source.id],sourceEvidence:'source-counter-cast-order'});
      const actionId=`auto-burst-${source.id}`;
      if(ids.has(actionId))throw new Error('CN repeated counter action identity conflicts with an input');
      const durationMs=Math.min(parent.endMs-parent.startMs,scenario.time.durationMs-requests[0].timeMs);
      const counterContract={...working,counterTriggers:{...working.counterTriggers,
        successors:[{sourceActionId:source.id,actionId,durationMs,skillLevel:1}]}};
      const expanded=expandCnCounterSuccessors({project:projectAt(state),scenario:state,gameData,contract:counterContract});
      ids.add(actionId);return expanded;
    };
    const resolveAutoChainSemanticId=(scenario,actionId)=>{
      let id=actionId;
      const seen=new Set();
      while(id&&!seen.has(id)){
        seen.add(id);
        const triggered=scenario.cnTriggeredSkillDerivations?.find(d=>d.actionId===id)?.semanticActionId;
        if(triggered&&triggered!==id){id=triggered;continue;}
        const counter=scenario.cnCounterDerivations?.find(d=>d.actionId===id)?.sourceActionId;
        if(counter&&counter!==id){id=counter;continue;}
        break;
      }
      return id;
    };
    for(let i=checkpoint?terminalIndex:1;;i++) {
      // Stop before any dispatch that depends on the next authored time.
      if((checkpoints||onTerminalCheckpoint)&&!checkpoint&&i===terminalIndex){
        const captured={
          scenario:captureCnCompileCheckpoint(next,observedProgramPrefix),ids:[...ids],
          routed:structuredClone(routed),displayFacts:structuredClone([...displayFacts]),
        };
        if(checkpoints)checkpoints.set(checkpointKey,captured);
        onTerminalCheckpoint?.(captured);
      }
      const nextInput=binding.inputs[i];
      const nextInputTime=nextInput?.timeMs??beforeMs;
      const boundaryActionId=nextInput?.actionId??beforeActionId;
      next=expandPendingSkillCasts(next,nextInputTime,boundaryActionId);
      // Consume the first pending counter cast before reading a later
      // listener against the same unspent resource.
      next=expandPendingCounter(next,nextInputTime,boundaryActionId);
      let inputPreviewState,inputPreviewScenario;
      if(i===binding.inputs.length){
        if(!autoNormalChain)break;
        const current=next.actions.at(-1);
        const semanticId=resolveAutoChainSemanticId(next,current.id);
        if(!autoNormalChain.actionIds.includes(semanticId))throw new Error('CN resource chain seed is not the terminal source input');
        const state=previewPrefix(next);inputPreviewState=state;inputPreviewScenario=next;
        collectDisplayFacts(state,next.actions);
        const simulation={cnActionProgramRuns:state.programRuns,cnActionBridges:state.actionBridges,cnNativeCounters:state.nativeCounters,
          cnNormalPressContinuations:state.normalPressContinuations};
        const windows=projectCnNormalContinuations({scenario:next,contract:working,simulation}).filter(window=>
          (window.actionId===semanticId||window.actionId===current.id)&&(window.executingActionId??window.actionId)===current.id);
        const life=state.programRuns.mainSkillLifecycles.find(life=>life.actionId===current.id);
        const resources=time=>autoNormalChain.counterElementIds.map(elementId=>[elementId,
          state.nativeCounters.filter(event=>event.elementId===elementId&&event.actorId===current.actorId&&event.timeMs<=time).at(-1)?.after??0]);
        resourceSpent||=state.nativeCounters.some(event=>event.actionId===current.id&&autoNormalChain.counterElementIds.includes(event.elementId)&&event.before>event.after);
        const remaining=()=>resources(life?.stoppedAtMs??next.time.durationMs).some(([,count])=>count>0);
        const finish=()=>{if(resourceSpent&&remaining())throw new Error('当前来源仍有资源，但强化普攻续接尚未闭合');};
        const stockState=resources(windows[0]?.timesMs[0]??current.startMs);
        const sourceState=JSON.stringify([current.skillId,life?.formIndex,stockState]);
        if(autoSeen.has(sourceState)){finish();break;}
        autoSeen.add(sourceState);
        if(autoNormalChain.policy==='source-window-bounded-normal-inputs'){
          const members=new Set([
            semanticId,
            ...(next.cnTriggeredSkillDerivations??[]).filter(derived=>derived.semanticActionId===semanticId).map(derived=>derived.actionId),
            ...(next.cnCounterDerivations??[]).filter(derived=>resolveAutoChainSemanticId(next,derived.actionId)===semanticId).map(derived=>derived.actionId),
          ]);
          for(const action of next.actions.filter(action=>members.has(action.id))){
            const memberLife=state.programRuns.mainSkillLifecycles.find(life=>life.actionId===action.id);
            autoSeen.add(JSON.stringify([action.skillId,memberLife?.formIndex,stockState]));
          }
        }
        if(!windows.length){finish();break;}
        const timeMs=Math.min(...windows.flatMap(window=>window.timesMs));
        const stock=resources(timeMs);
        const resourceConsumerAt=timeMs=>{
          const position={actorId:current.actorId,timeMs,sourceSequencePath:working.independentPrograms?.policy==='preloaded-shared-world-reference'?
            [timeMs/working.independentPrograms.stepMs,1,next.actions.length]:[next.actions.length,0]};
          const hero=gameData.heroBundles.find(bundle=>bundle.hero.id===current.actor.characterId)?.hero;
          const skillId=state.skillIndices.resolveSlot({...position,slot:1,fallbackSkillId:hero?.attackSkill});
          const formIndex=state.skillIndices.resolve({...position,skillId});
          const beforeSkillConsumer=working.actionLayerBindings?.objects?.some(object=>{
            const f=object.data.fields;
            return object.source.type==='ConfigTTriggerElementParams'&&f.triggerType?.rawValue===1&&f.triggerParam1===5&&
              f.triggerConditionList?.length===1&&f.triggerConditionList[0].fields.conditionParam1===5&&
              f.triggerConditionList[0].fields.conditionParam2===skillId&&f.triggerEffectList.some(effect=>{
                const ref=effect.fields.targetElementUID;return effect.fields.effectType?.rawValue===0&&effect.fields.targetType?.rawValue===0&&
                  autoNormalChain.dispelSourceKeys.includes(`${ref?.assetPath}|${ref?.localId}`);
              });
          });
          if(beforeSkillConsumer)return true;
          return (working.automaticActionPrograms.templates??[]).some(template=>template.skillId===skillId&&template.program.formIndex===formIndex&&
            template.program.instructions.some(instruction=>template.selectedOrdinals.includes(instruction.ordinal)&&
              instruction.ownElements?.some(ref=>autoNormalChain.dispelSourceKeys.includes(ref.sourceKey))));
        };
        const available=windows.flatMap(window=>{
          if(window.kind==='source-resource-normal-repeat'){
            const timesMs=window.timesMs.filter(resourceConsumerAt);
            return timesMs.length?[{...window,timesMs}]:[];
          }
          return autoSeen.has(JSON.stringify([window.nextSkillId,window.nextSkillIndex,stock]))?[]:[window];
        });
        if(!available.length){finish();break;}
        if(autoCount===autoNormalChain.actionIds.length)throw new Error('CN normal resource chain exceeded its source capacity bound');
        const startMs=Math.min(...available.flatMap(window=>window.timesMs));
        binding.inputs.push({sourceActionId:binding.inputs.at(-1).actionId,actionId:autoNormalChain.actionIds[autoCount++],
          inputType:1,timeMs:startMs,durationMs:counterDurationMs-startMs});
      }
      let item=liveTactical?normalizeCnTacticalInput(binding.inputs[i]):binding.inputs[i];const previous=binding.inputs[i-1];
      const switchEntry=general&&item.inputType===11&&(!liveTactical||item.sourceSlot!==301)&&working.playerSwitches?.actionPolicy===CN_CONTROLLED_HERO_ACTION_POLICY;
      if(item.sourceActionId!==previous.actionId||!((general?[1,2,3,4,7,...(liveTactical?[11,209]:[]),CN_JOINT_STRIKE_INPUT,CN_PET_COMMAND_INPUT]:[1,2]).includes(item.inputType)||switchEntry)||!item.actionId||ids.has(item.actionId)||
          !Number.isSafeInteger(item.timeMs)||item.timeMs<=previous.timeMs||!Number.isSafeInteger(item.durationMs)||item.durationMs<=0)
        throw cnActionRejection('CN post-counter continuation requires ordered unique semantic inputs',
          !ids.has(item.actionId)&&item.timeMs===previous.timeMs?item.actionId:null,'duplicate-timestamp',{
            actorId:item.actorId,timeMs:item.timeMs,relatedActionIds:[previous.actionId],sourceEvidence:'source-ordered-inputs',
          });
      ids.add(item.actionId);
      next=expandPendingCounter(next,item.timeMs,item.actionId);
      const predecessor=item.actorId?next.actions.filter(action=>action.actorId===item.actorId).at(-1):next.actions.at(-1);
      if(general) {
        const state=inputPreviewScenario===next?inputPreviewState:previewPrefix(next);
        collectDisplayFacts(state,next.actions);
        if(switchEntry) {
          next=expandCnPlayerEntryInput({sourceProject:projectAt(next),scenario:next,gameData,contract:working,input:item,state,compile});
          continue;
        }
        const pressOnly=item.inputType===1&&normalTapIds.has(item.actionId)?
          resolveCnNormalPressOnlyInput({scenario:next,contract:working,state,action:predecessor,timeMs:item.timeMs}):null;
        if(pressOnly)item={...item,inputType:2};
        if(item.inputType!==CN_JOINT_STRIKE_INPUT&&!(liveTactical&&[209,11].includes(item.inputType)))
          assertCnSourceInputAllowed({controls:state.programRuns.inputControls,actorId:predecessor.actorId,timeMs:item.timeMs,inputType:item.inputType,
            actionId:item.actionId});
        const observed=state.programRuns.unhandled.filter(o=>o.actionId===predecessor.id&&o.phase==='update'&&o.executionAllowed&&o.timeMs===item.timeMs&&
          o.instruction?.behaviorType==='ConfigEventBridgeBehaviorData');
        // Continuous operations have already been consumed by the bridge
        // compiler. Query its observed update journal, not unhandled ops.
        const currentForm=state.programRuns.formSelections?.find(s=>s.actionId===predecessor.id)?.formIndex;
        const continuousIds=new Set(working.automaticActionPrograms.templates.filter(t=>t.skillId===predecessor.skillId&&
          (currentForm==null||t.program.formIndex===currentForm)).flatMap(t=>t.program.instructions.filter(i=>i.fields?.bridge?.rawValue===0)
          .map(i=>cnProgramBridgeId(predecessor.id,i.ordinal))));
        const continuous=item.inputType===1&&state.actionBridges.journal.some(j=>j.kind==='update-begin'&&j.timeMs===item.timeMs&&continuousIds.has(j.bridgeId));
        const permission=({1:'allowAttack',2:'allowSkill1',3:'allowSkill2',4:'allowSkill3',7:'allowDodge',11:'allowJump',209:'allowCountermeasuresSkill'})[item.inputType];
        const cast=item.inputType!==7&&observed.some(o=>o.instruction.fields.bridge?.rawValue===3&&o.instruction.fields.interruptBehavior?.rawValue===1&&o.instruction.fields[permission]===true);
        if(!continuous&&!cast) {
          next=expandCnPermissionInput({sourceProject:projectAt(next),scenario:next,gameData,contract:working,input:item,state,compile});
          next=recordPressOnly(next,pressOnly,item,predecessor,state);
          continue;
        }
        const route={actionId:predecessor.id,timeMs:item.timeMs,...(cast&&!continuous?
          {routing:'active-cast-skill',skillEventType:3,inputType:item.inputType}:{routing:'active-continuous-bridge'})};
        const chained={...working,automaticActionBridges:{...working.automaticActionBridges,
          inputs:[...working.automaticActionBridges.inputs,route],successors:[{sourceActionId:predecessor.id,actionId:item.actionId,
            durationMs:item.durationMs,skillLevel:1,skillLevelSource:'actor-owned'}]}};
        next=expandCnBridgeSuccessors({project:projectAt(next),scenario:next,gameData,contract:chained,compile});
        next=recordPressOnly(next,pressOnly,item,predecessor,state);
        routed.push(route);working={...chained,automaticActionBridges:{...chained.automaticActionBridges,successors:[]}};
        continue;
      }
      if(next.cnCounterDerivations?.some(d=>d.actionId===predecessor.id)) {
        if(item.inputType!==1)throw new Error('资源已触发爆发，不能继续原重击；请在爆发的普攻窗口后续接');
        next=expandCnPostCounterInputs({project:projectAt(next),scenario:next,gameData,contract:{...working,
          postCounterInputs:{policy:binding.policy,inputs:[{...item,sourceActionId:predecessor.id}]}}});
      } else {
        const route={actionId:predecessor.id,timeMs:item.timeMs,...(item.inputType===2?
          {routing:'active-cast-skill',skillEventType:3,inputType:2}:{routing:'active-continuous-bridge'})};
        const chained={...working,automaticActionBridges:{...working.automaticActionBridges,
          inputs:[...working.automaticActionBridges.inputs,route],
          successors:[{sourceActionId:predecessor.id,actionId:item.actionId,durationMs:item.durationMs,skillLevel:1,
            skillLevelSource:'actor-owned'}]}};
        next=expandCnBridgeSuccessors({project:projectAt(next),scenario:next,gameData,contract:chained,compile});
        routed.push(route);working={...chained,automaticActionBridges:{...chained.automaticActionBridges,successors:[]}};
      }
    }
    next=expandPendingCounter(next,beforeMs,beforeActionId);
    // Pending-skill expansion may already have observed this whole world.
    // Reuse it only before publishing the routed inputs, while the same
    // scenario and contract still agree with the finalization below.
    const finalObservation=next.cnPostCounterBridgeInputs?.length?null:readPreview(next);
    next.cnPostCounterBridgeInputs=routed;
    if(general&&working.mainSkillLifecycle) {
      const state=finalObservation??createCnCombatTimelineAdapter({scenario:{...next,cnPostCounterBridgeInputs:[]},contract:working});
      collectDisplayFacts(state,next.actions);
      const stopped=new Map((state.programRuns.mainSkillLifecycles??[]).filter(l=>l.sourceConfiguredStopReached).map(l=>[l.actionId,l.stoppedAtMs]));
      if(next.actions.some(a=>stopped.has(a.id)&&stopped.get(a.id)<a.endMs)) {
        const finalized=projectAt(next);
        for(const action of finalized.actions)if(stopped.has(action.id))action.durationMs=stopped.get(action.id)-action.startMs;
        const previous=next;
        next=compile(finalized,gameData,{cnActionCostPolicy:working.actionCosts?.policy,cnInstantCounterSources:next.cnInstantCounterSources});
        for(const key of ['cnBridgeDerivations','cnCounterDerivations','cnInstantCounterSources','cnPostCounterInputDerivations','cnPostCounterBridgeInputs','cnTriggeredSkillDerivations','cnTeamSwitchState','cnTeamInputIds'])
          if(previous[key])next[key]=structuredClone(previous[key]);
      }
    }
  }
  if(collectTimelineDisplayFacts)next.cnTimelineDisplayFacts=[...displayFacts.values()];
  return next;
}

function expandCnPlayerEntryInput({sourceProject,scenario,gameData,contract,input,state,compile}) {
  const parent=scenario.actions.at(-1),actor=parent?.actor;
  const release=state.programRuns.playerSwitchState?.releases.find(r=>r.requestId===input.switchRequestId&&
    r.actionId===input.actionId&&r.actorId===actor?.id&&r.timeMs===input.timeMs);
  const exit=state.programRuns.playerSwitchExits?.exits.filter(e=>e.actorId===actor?.id&&e.timeMs<input.timeMs).at(-1);
  if(!release||input.sourceSlot!==203)throw new Error('CN re-entry requires its actual source switch release');
  if(!exit?.entityLeft||exit.leftAtMs>=input.timeMs)
    throw new Error('CN Xiaoyu re-entry requires her source exit to finish before the input frame');
  const bundle=gameData.heroBundles.find(b=>b.hero.id===actor.characterId);
  const target=String(bundle.hero.skillList).split('|').map(s=>s.split('#').map(Number)).find(r=>r[0]===203)?.[1];
  const level=actor.nativeOwnedSkills?.levels?.[target]??scenario.actions.find(a=>a.actorId===actor.id&&a.skillId===target)?.skillLevel??1;
  const configuration=bundle.skills.find(s=>s.skillId===target)?.levels.find(l=>l.sourceRow.level===level);
  const row=configuration?.sourceRow;
  if(!row)throw new Error('CN re-entry requires its exact owned skill level');
  const last=scenario.actions.filter(a=>a.actorId===actor.id&&a.skillId===target).at(-1);
  if(last&&input.timeMs-last.startMs<row.coolDown)throw new Error('CN source entry cooldown is not ready');
  const project={...copySourceProject(sourceProject,compile),actions:scenario.actions.map(a=>({id:a.id,type:'skill',actorId:a.actorId,targetId:a.targetId,
    skillId:a.skillId,skillLevel:a.skillLevel,startMs:a.startMs,durationMs:Math.min(a.endMs,a.id===parent.id?input.timeMs:Infinity)-a.startMs}))};
  project.actions.push({id:input.actionId,type:'skill',actorId:actor.id,targetId:parent.targetId,skillId:target,skillLevel:level,
    startMs:input.timeMs,durationMs:input.durationMs});
  const next=compile(project,gameData,{cnActionCostPolicy:contract.actionCosts?.policy,cnInstantCounterSources:scenario.cnInstantCounterSources});
  for(const key of ['cnBridgeDerivations','cnCounterDerivations','cnInstantCounterSources','cnPostCounterBridgeInputs','cnTriggeredSkillDerivations','cnTeamSwitchState','cnTeamInputIds'])
    if(scenario[key])next[key]=structuredClone(scenario[key]);
  next.cnPostCounterInputDerivations=[...(scenario.cnPostCounterInputDerivations??[]),{actionId:input.actionId,sourceActionId:parent.id,
    actorId:actor.id,timeMs:input.timeMs,skillId:target,inputType:11,sourceSlot:203,switchRequestId:input.switchRequestId,
    policy:'source-player-switch-entry-reference',inputDispatch:'accepted-switch-owned-entry-release',
    predecessorLeftAtMs:exit.leftAtMs,skillSelection:'hero-skillList-entry-slot',formSelection:'current-skill-index-state'}];
  return next;
}

// Mode zero grants input permission. Its skillId is a display hint; actual
// casts come from the hero input slot and still require base release checks.
function copySourceProject(project,compile) {
  // The bound compiler owns the static actor and enemy inputs. Only actions
  // are edited and those are rebuilt by each caller.
  return compile===compileCnProject?structuredClone(project):project;
}

export function expandCnPermissionInput({sourceProject,scenario,gameData,contract,input,state,compile=compileCnProject}) {
  const parent=input.actorId?scenario.actions.filter(action=>action.actorId===input.actorId).at(-1):scenario.actions.at(-1),permission=({1:'normalAttack',2:'heavy',3:'skill2',4:'skill3',7:'dodge',11:'jump',209:'counter'})[input.inputType];
  const facts={actorId:input.actorId??parent?.actorId,timeMs:input.timeMs};
  const reject=(message,code,evidence)=>cnActionRejection(message,input.actionId,code,{...facts,...evidence});
  const petCommand=input.inputType===CN_PET_COMMAND_INPUT,jointStrike=input.inputType===CN_JOINT_STRIKE_INPUT;
  const sourceSlot=jointStrike?CN_HERO_JOINT_STRIKE_SLOT:petCommand?CN_PET_COMMAND_SLOT:input.sourceSlot??input.inputType;
  const lifetime=state.programRuns.mainSkillLifecycles?.find(l=>l.actionId===parent?.id&&
    (l.sourceConfiguredStopReached||contract.teamSwitches&&l.playerStopApplied));
  const idle=!parent&&!!contract.teamSwitches||lifetime?.stoppedAtMs!=null&&lifetime.stoppedAtMs<=input.timeMs;
  if(!parent&&!idle||parent&&(input.timeMs<=parent.startMs||input.timeMs>=parent.endMs&&!idle))
    throw cnActionRejection('CN source input requires an active predecessor or a source-stopped main player',
      parent&&parent.startMs===input.timeMs?input.actionId:null,'duplicate-timestamp',{
        ...facts,relatedActionIds:[parent?.id],sourceEvidence:'source-ordered-inputs',
      });
  const windows=state.programRuns.interruptWindows.filter(w=>w.actionId===parent?.id&&w.dispatchKind==='stop-current-skill'&&
    w.inputPermissions[permission]===true&&w.observedUpdateTimes.includes(input.timeMs));
  if(input.inputType===7&&parent){
    const dodgeRecoverBlock=resolveCnLiveDodgeRecoverBlock({
      scenario,contract,programRuns:state.programRuns,parent,timeMs:input.timeMs,
    });
    if(dodgeRecoverBlock){
      throw reject(
        `${input.timeMs}ms的闪避输入未经过来源许可窗口（闪避硬直冻结${dodgeRecoverBlock.recoverMs}ms）；下个已观测许可时点为${dodgeRecoverBlock.readyAtMs}ms`,
        'permission-window',
        {nextPermissionMs:dodgeRecoverBlock.readyAtMs,relatedActionIds:[parent.id],sourceEvidence:dodgeRecoverBlock.sourceKey},
      );
    }
  }
  if(!jointStrike&&!windows.length&&!idle) {
    const interrupts=state.programRuns.interruptWindows.filter(w=>w.actionId===parent.id&&
      w.dispatchKind==='stop-current-skill'&&w.inputPermissions[permission]===true).flatMap(w=>w.observedUpdateTimes);
    const continuations=input.inputType===1?projectCnNormalContinuations({scenario,contract,simulation:{
      cnActionProgramRuns:state.programRuns,cnActionBridges:state.actionBridges,cnNativeCounters:state.nativeCounters,
      cnNormalPressContinuations:state.normalPressContinuations,
    }}).filter(w=>(w.executingActionId??w.actionId)===parent.id).flatMap(w=>w.timesMs):[];
    const next=[...interrupts,...continuations].filter(t=>t>input.timeMs).sort((a,b)=>a-b)[0];
    throw reject(`${input.timeMs}ms的${({1:'普攻',2:'重击',3:'战技',4:'星决',7:'闪避',8:'奇波指挥'})[input.inputType]}输入未经过来源许可窗口${next==null?'':`；下个已观测许可时点为${next}ms`}`,
      'permission-window',{nextPermissionMs:next,relatedActionIds:[parent.id],sourceEvidence:'source-interrupt-window'});
  }
  const actor=scenario.actors.find(a=>a.id===(input.actorId??parent.actorId)),bundle=gameData.heroBundles.find(b=>b.hero.id===actor.characterId),hero=bundle?.hero;
  const slots=String(hero?.skillList??'').split('|').map(v=>v.split('#').map(Number));
  let jointRequest;
  if(jointStrike){
    const path=[input.timeMs/contract.independentPrograms.stepMs,1];
    const controlled=contract.teamSwitchState?resolveCnPlayerControlAt(contract.teamSwitchState.state,input.timeMs,path)?.actorId:scenario.actors[0]?.id;
    const unavailable=(message,sourceEvidence)=>reject(message,'pet-unavailable',{sourceEvidence});
    if(controlled!==actor.id||actor.initialHp===0)throw unavailable('星结合击需要存活的实际前台角色','source-joint-strike-owner');
    if(!idle&&parent.skillId===slots.find(([slot])=>slot===4)?.[1])throw unavailable('星决施放期间不能发动星结合击','source-joint-strike-hero-timeline');
    const force=state.programRuns.interruptWindows.some(w=>w.actionId===parent?.id&&
      (w.inputPermissions.joint===true||w.inputPermissions.dodge===true)&&w.observedUpdateTimes.includes(input.timeMs));
    if(!force)assertCnSourceInputAllowed({controls:state.programRuns.inputControls,actorId:actor.id,timeMs:input.timeMs,inputType:input.inputType,
      actionId:input.actionId});
    else{
      const pendingFreeze=getCnPendingContactFreezeBlocks({controls:state.programRuns.inputControls,actorId:actor.id,timeMs:input.timeMs});
      if(pendingFreeze.length){
        const first=pendingFreeze.reduce((a,b)=>a.timeMs<=b.timeMs?a:b);
        throw reject(`${input.timeMs}ms的星结合击输入许可待定：前置动作 ${first.actionId} 在 ${first.timeMs}ms 存在未证实接触的卡肉冻结（${first.pendingReason}）`,
          'same-tick-uncertain',{relatedActionIds:[first.actionId],sourceEvidence:first.sourceKey});
      }
    }
    const observed=observeCnJointStrikeInput({scenario,contract,timeMs:input.timeMs});
    const window=observed.jointStrike?.windows.at(-1);
    if(!window||window.closedAtMs!=null)throw unavailable('目标当前没有开放的合击窗口','source-joint-strike-window');
    const pet=[...(observed.petCommands?.instances.values()??[])].find(p=>p.ownerActorId===actor.id);
    if(!pet?.slots.has(CN_PET_JOINT_STRIKE_SLOT)||pet.jointStrike||[205,206].includes(pet.active?.cast.slot)||
        (pet.cooldownUntil.get(CN_PET_JOINT_STRIKE_SLOT)??0)>input.timeMs)
      throw unavailable('出战奇波的合击技能当前未就绪','source-pet-joint-strike-readiness');
    const source=pet.source.fieldSource.jointStrike;
    const distance=scenario.sourceProject?.metadata?.cnBossScenario?.initialDistanceMeters;
    if(!Number.isFinite(distance)||distance>source.triggerDistance)
      throw unavailable('星结合击需要同一固定 Boss 锁点及合法距离','source-joint-strike-distance');
    const stepMs=contract.independentPrograms.stepMs,f=Math.fround;
    let castAtMs=input.timeMs;
    for(let elapsed=0;elapsed<source.displacementSeconds;elapsed=f(elapsed+f(stepMs/1000)))castAtMs+=stepMs;
    if(castAtMs>=input.timeMs+input.durationMs)throw unavailable('当前观察窗容不下合击发招','source-joint-strike-start');
    jointRequest={actionId:input.actionId,actorId:actor.id,characterName:bundle.name,petInstanceId:pet.id,targetId:scenario.enemy.id,
      timeMs:input.timeMs,castAtMs,windowId:window.id,kind:window.kind,pointIndex:window.pointIndex,
      slowSeconds:source.slowSeconds,slowCurve:source.slowCurve};
  }
  const special=input.inputType===7?resolveCnDodgeInputSkill({scenario,contract,input}):
    input.inputType===1?resolveCnDodgeNormalSkill({scenario,contract,parent,sourceStopped:idle}):null;
  const fallbackSkillId=input.inputType===1?hero?.attackSkill:slots.find(v=>v[0]===sourceSlot)?.[1];
  // Ongoing main players update in phase 0; a new input opens in phase 1.
  // Native element expiry in phase 4 must remain invisible to that input.
  const position={actorId:actor.id,timeMs:input.timeMs,sourceSequencePath:contract.independentPrograms?.policy==='preloaded-shared-world-reference'?
    [input.timeMs/contract.independentPrograms.stepMs,1,scenario.actions.length]:[scenario.actions.length,0]};
  // Live 35102511 resolves the active native slot before falling back to the
  // static dodge helper.  SwitchSkillIndex writes can replace 101/102/204
  // while a combo is active, so the helper's default skill must never mask
  // the current slot/form.  The public-beta path keeps its historical
  // special-first behavior for byte-identical replay compatibility.
  const liveTactical=isCnLive35102511Build(scenario.build)||scenario.sourceSnapshot?.id===CN_LIVE_35102511_SOURCE_ID;
  const resolvedSlot=liveTactical?(special?.sourceSlot??sourceSlot):sourceSlot;
  const target=liveTactical
    ? state.skillIndices.resolveSlot({...position,slot:resolvedSlot,fallbackSkillId:special?.skillId??input.skillId??fallbackSkillId})
    : special?.skillId??state.skillIndices.resolveSlot({...position,slot:sourceSlot,fallbackSkillId});
  const followingDodge=input.inputType===1&&liveTactical&&resolveCnDodgeNormalSkill({scenario,contract,parent,sourceStopped:false});
  const slotForm=liveTactical&&(special||followingDodge)?state.skillIndices.slotChanges.findLast(change=>
    change.actorId===actor.id&&change.slot===resolvedSlot&&change.skillId===target&&
    (change.timeMs<input.timeMs||change.timeMs===input.timeMs&&compareSourceSequencePaths(change.sourceSequencePath,position.sourceSequencePath)<0)):null;
  const petGradeForm=target===10300203?state.skillIndices.resolveChange({...position,skillId:target}):null;
  if(!Number.isSafeInteger(target))throw new Error('CN input slot source is missing');
  const replacement=(actor.cnCultivationAttributes?.gradeAttributes??actor.cnGradeAttributes)?.skillReplacements?.some(pair=>pair.targetSkillId===target);
  const level=(special?.skillId===target?special.skillLevel:null)??(replacement?resolveCnSkillConfiguration({skill:bundle.skills.find(skill=>skill.skillId===target),owned:actor.nativeOwnedSkills}).configurationLevel:
    actor.nativeOwnedSkills?.levels?.[target]??1);
  const configuration=bundle.skills.find(s=>s.skillId===target)?.levels.find(l=>l.sourceRow.level===level);
  const row=configuration?.sourceRow;
  if(!row)throw new Error('CN input release requires its actual owned source level');
  const cooldownLogic=contract.automaticActionBridges?.cooldownSources?.logicRows.filter(logic=>logic.skillId===configuration.controlId)??[];
  const sourceCharge=cooldownLogic.length===1&&cooldownLogic[0].coolDownCount>0&&cooldownLogic[0].coolDownHint===0;
  let chargeCooldown;
  if(!isCnHandoffProbeInput(input.actionId)){
    if(contract.sourceSkillCooldown&&cooldownLogic.length===1&&cooldownLogic[0].coolDownHint===0){
      const modifications=selectCnSkillCooldownModifications({events:state.layerInjections.cooldownModifications,actorId:actor.id,
        skillId:target,skillIndices:state.skillIndices,hero});
      chargeCooldown=resolveCnSkillCooldown({scenario,contract,actor,skillId:target,timeMs:input.timeMs,controlId:configuration.controlId,modifications,
        effectTimeline:state.effectTimeline,slot:sourceSlot});
      if(!chargeCooldown.ready)throw reject(`${sourceCharge||replacement?'充能耗尽，':''}来源冷却尚未恢复（${chargeCooldown.remainingMs.toFixed(0)}ms）`,
        'cooldown-not-ready',{remainingMs:chargeCooldown.remainingMs,readyAtMs:input.timeMs+chargeCooldown.remainingMs,
          sourceEvidence:'source-skill-cooldown'});
    }else{
      const last=scenario.actions.filter(a=>a.actorId===actor.id&&a.skillId===target).at(-1);
      if(last&&input.timeMs-last.startMs<row.coolDown)throw reject(`CN source input cooldown ${row.coolDown}ms is not ready`,
        'cooldown-not-ready',{remainingMs:last.startMs+row.coolDown-input.timeMs,readyAtMs:last.startMs+row.coolDown,
          relatedActionIds:[last.id],sourceEvidence:'source-skill-cooldown'});
    }
  }
  const project={...copySourceProject(sourceProject,compile),actions:scenario.actions.map(a=>({id:a.id,type:'skill',actorId:a.actorId,targetId:a.targetId,
    skillId:a.skillId,skillLevel:a.skillLevel,startMs:a.startMs,durationMs:(a.id===parent?.id?(idle?lifetime.stoppedAtMs:input.timeMs):a.endMs)-a.startMs,
    ...(a.sourceSwitchActionId?{sourceSwitchActionId:a.sourceSwitchActionId,sourceTriggerPhase:a.sourceTriggerPhase,sourceSlot:a.sourceSlot}:{}),
    ...(liveTactical&&[101,102,204,209,301].includes(a.sourceSlot)?{sourceSlot:a.sourceSlot}:{})}))};
  project.actions.push({id:input.actionId,type:'skill',actorId:actor.id,targetId:parent?.targetId??scenario.enemy.id,skillId:target,skillLevel:level,
    startMs:jointRequest?.castAtMs??input.timeMs,durationMs:input.durationMs-((jointRequest?.castAtMs??input.timeMs)-input.timeMs),
    ...(petCommand||jointStrike||liveTactical&&[101,102,204,209,301].includes(resolvedSlot)?{sourceSlot:resolvedSlot}: {})});
  const next=compile(project,gameData,{cnActionCostPolicy:contract.actionCosts?.policy,cnInstantCounterSources:scenario.cnInstantCounterSources});
  for(const key of ['cnBridgeDerivations','cnCounterDerivations','cnInstantCounterSources','cnPostCounterBridgeInputs','cnTriggeredSkillDerivations','cnTeamSwitchState','cnTeamInputIds'])
    if(scenario[key])next[key]=structuredClone(scenario[key]);
  next.cnPostCounterInputDerivations=[...(scenario.cnPostCounterInputDerivations??[]),{actionId:input.actionId,sourceActionId:parent?.id??null,
    actorId:actor.id,timeMs:input.timeMs,skillId:target,inputType:input.inputType,windowSourceKey:idle?null:windows[0]?.sourceKey??null,
    ...(jointRequest?{jointStrike:jointRequest}:{}),
    ...(idle&&lifetime?{predecessorStoppedAtMs:lifetime.stoppedAtMs,stopSource:lifetime.lifecycleSource}:{}),
    policy:idle?'standing-main-player-stopped-reference':'standing-source-permission-reference',
    inputDispatch:idle?'source-stopped-idle-release':'first-observed-permission-window-reference',
    stopNormalAttack:true,skillSelection:input.inputType===1?'hero-attackSkill':'hero-skillList-input-slot',
    ...(petGradeForm?.nativePetCastId&&petGradeForm.operation==='apply'?{petGradeForm:{
      formIndex:petGradeForm.index,nativePetCastId:petGradeForm.nativePetCastId,
      causedByConsumptionId:petGradeForm.causedByConsumptionId,
    }}:{}),
    ...(chargeCooldown?{chargeCooldown}:{}),
    ...(special?{...special,skillId:target,skillLevel:level}:{}),
    ...(slotForm?{liveSlotForm:{skillId:target,slot:resolvedSlot,formIndex:slotForm.index,sourceKey:slotForm.sourceKey,
      receiptId:slotForm.id,timeMs:slotForm.timeMs}}:{}),formSelection:'current-skill-index-state'}];
  return next;
}
