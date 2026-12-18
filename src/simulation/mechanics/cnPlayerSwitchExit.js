import {compileCnPlayerSwitchState,getCnPlayerSwitchSource,resolveCnPlayerControlAt,CN_CONTROLLED_HERO_ACTION_POLICY} from './cnPlayerSwitchState';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';

export function isCnHeroLeavingOnField({exits=[],actorId,timeMs}){
  return exits.some(exit=>exit.actorId===actorId&&exit.timeMs<=timeMs&&timeMs<(exit.leftAtMs??Infinity));
}

// Shared projection of the executed exit graph. Switch input/35 alone does
// not establish that the outgoing Hero has actually finished leaving.
export function resolveCnHeroFieldExitEvents({scenario,playerSwitchExits,stepMs}){
  const actual=(playerSwitchExits?.exits??[]).filter(row=>row.entityLeft&&Number.isSafeInteger(row.leftAtMs))
    .map(row=>({...row,timeMs:row.leftAtMs}));
  const keys=new Set(actual.map(row=>`${row.requestId}|${row.actorId}`));
  return [...actual,...(playerSwitchExits?.journal??[]).filter(row=>row.operation==='hero-left'&&
    !keys.has(`${row.requestId}|${row.actorId}`))].map((row,index)=>{
    const actorIndex=scenario.actors.findIndex(actor=>actor.id===row.actorId);
    if(actorIndex<0||!Number.isSafeInteger(row.timeMs)||!Number.isSafeInteger(stepMs)||stepMs<=0||row.timeMs%stepMs)
      throw new Error('Buff离场清理需要原Hero退出图的实际角色与时点');
    return {...row,id:`source-field-exit:${row.requestId}:${row.actorId}`,kind:'source-hero-field-exit',actionId:null,
      sourceSequencePath:[row.timeMs/stepMs,3,4,actorIndex,index]};
  });
}

// The observed SwitchEnter is emitted even when slot 203 is on cooldown.
// A prefix may not have reached the switch update yet; do not synthesize it
// from the requested input or from a predicted carry release.
export function resolveCnHeroSwitchEnterEvents({scenario,playerControlState,playerSwitchExits,stepMs}){
  const events=(playerSwitchExits?.switchEvents??[]).filter(event=>event.eventType===34);
  if(!events.length)return [];
  const requests=new Map((playerControlState?.requests??[]).filter(r=>r.accepted).map(r=>[r.id,r])),seen=new Set();
  return events.map(receipt=>{
    const request=requests.get(receipt.switchRequestId),actorId=receipt.ownerActorId,path=receipt.sourceSequencePath;
    if(playerSwitchExits.worldUpdatePhase!=='after-main-before-independent-reference'||!request||!receipt.id||seen.has(request.id)||
        receipt.kind!=='player-switch'||receipt.sourcePolicy!=='source-player-switch-lifecycle-reference'||
        request.timeMs!==receipt.timeMs||request.targetActorId!==actorId||receipt.elementSourceActorId!==actorId||
        receipt.targetKind!=='actor'||receipt.targetId!==actorId||!scenario.actors.some(actor=>actor.id===actorId)||
        !Number.isSafeInteger(stepMs)||stepMs<=0||!Array.isArray(path)||path.length<3||
        !path.every(i=>Number.isSafeInteger(i)&&i>=0)||path[0]!==receipt.timeMs/stepMs)
      throw new Error('切入属性需要已执行的切人回执与实际入场角色');
    seen.add(request.id);
    return {...receipt,kind:'actor-element-event',actorId,actionId:receipt.sourceActionId??null,nativeSwitchEnter:receipt};
  });
}

// Runs inside the existing shared freeze world. The graph uses global time;
// its owner's main skill and independent entities retain their own clocks.
export function createCnPlayerSwitchExitRuntime({scenario,contract,readMainSkill,stopMainSkill,sourceActions=scenario.actions}) {
  const team=contract.teamSwitches?.policy==='source-team-switch-actions-reference';
  const binding=team?contract.teamSwitches:contract.playerSwitches;
  if(binding?.exitPolicy==null)return null;
  const source=getCnPlayerSwitchSource(scenario.sourceSnapshot?.id);
  if(!source||binding.sourceSnapshotId!==source.sourceSnapshotId||
      binding.exitPolicy!==(team?'source-hero-main-owned-leave-skill-reference':source.exit.policy)||binding.worldUpdatePhase!=='after-main-before-independent-reference'||
      binding.pendingSkillPolicy!==(team?'source-team-derived-star-carry-reference':'none-between-observed-inputs-reference')||
      !team&&scenario.actors.length!==1||contract.independentPrograms?.policy!=='preloaded-shared-world-reference')
    throw new Error('CN hero exit requires the current no-leave-skill graph and explicit shared-world phase');
  if(team&&contract.recoveredAbyssCasts?.policy==='observed-native-casts')
    return createRecordedSwitchExitRuntime({contract, sourceActions});
  const hero=contract.nativeSkillBindings?.catalog?.hero;
  if(!team&&(hero?.id!==scenario.actors[0].characterId||String(hero.skillList).split('|').some(s=>Number(s.split('#')[0])===source.exit.sourceSlot)))
    throw new Error('CN hero exit cannot replace an owned leave skill with the fallback graph');
  const heroFor=actorId=>team?contract.nativeSkillBindings.catalog.heroesByActorId[actorId]:hero;
  const dodgeSkills=actorId=>new Set(String(heroFor(actorId).skillList).split('|').map(s=>s.split('#').map(Number)).filter(r=>[101,102].includes(r[0])).map(r=>r[1]));
  const state=team?contract.teamSwitchState.state:compileCnPlayerSwitchState({scenario,contract}),flags=new Map(),exits=[],journal=[],switchEvents=[];
  const controlled=team||binding.actionPolicy===CN_CONTROLLED_HERO_ACTION_POLICY;
  const publicBeta=scenario.build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(scenario.build);
  const flag=actorId=>{
    if(!flags.has(actorId))flags.set(actorId,{swap:false,cameras:new Map(),ignores:new Map()});
    return flags.get(actorId);
  };
  const setSwap=(actorId,value,event)=>{
    const f=flag(actorId);if(f.swap===value)return;f.swap=value;
    journal.push({operation:'swap-cancel-state',actorId,value,...event});
  };
  const shouldWait=(actorId,timeMs)=>{
    if(!readMainSkill(actorId)){setSwap(actorId,false,{timeMs,reason:'no-active-skill'});return false;}
    return flag(actorId).swap;
  };
  return {
    independentPhase:controlled?4:3,
    isActorOnField(actorId,timeMs,sourceSequencePath){
      return resolveCnPlayerControlAt(state,timeMs,sourceSequencePath)?.actorId===actorId||isCnHeroLeavingOnField({exits,actorId,timeMs});
    },
    assertCanOpen(action,timeMs,worldIndex) {
      if(team){
        const derived=contract.teamSwitchState.releases.find(release=>release.triggered&&release.actionId===action.id);
        if(derived?.triggerPhase==='on-exit'){
          const exit=exits.find(exit=>exit.requestId===derived.switchActionId&&exit.actorId===action.actorId);
          if(!exit||exit.leaveSkillReleaseAtMs!==timeMs)throw new Error('退场星携必须在原主技能实际离场等待结束后释放');
          exit.stage='leave-skill-active';exit.leaveSkillStartedAtMs=timeMs;exit.leaveSkillPending=false;
          return;
        }
        if(!derived)return;
        if(exits.some(exit=>exit.actorId===action.actorId&&!exit.entityLeft))throw new Error('角色尚未完成离场，不能切回释放入场技');
        return;
      }
      const release=state.releases.find(r=>r.actorId===action.actorId&&r.actionId===action.id&&r.timeMs===timeMs);
      if(!release)return;
      const input=binding.inputs.find(i=>i.id===release.requestId);
      if(input.force||input.context.sourceDead||!input.context.inBattle||!input.context.battleSwitchState)
        throw new Error('CN observed entry requires an ordinary living battle switch');
      if(exits.some(e=>e.actorId===action.actorId&&!e.entityLeft))
        throw new Error('CN Xiaoyu cannot re-enter before her source exit graph has completed');
      journal.push({operation:'hero-entry-action-started',requestId:release.requestId,actorId:action.actorId,timeMs,sourceSlot:203});
      if(controlled)switchEvents.push({id:`cn-player-switch:${release.requestId}:34`,kind:'player-switch',eventType:34,
        switchRequestId:release.requestId,ownerActorId:action.actorId,sourceActionId:action.id,timeMs,
        sourceSequencePath:[worldIndex,0,sourceActions.length,1,state.requests.findIndex(r=>r.id===release.requestId)],
        elementSourceActorId:action.actorId,targetKind:'actor',targetId:action.actorId,
        sourcePolicy:'source-player-switch-lifecycle-reference',sourceSlot:203});
    },
    observe({actorId,operations}) {
      for(const op of operations) {
        if(!op.executionAllowed&&op.phase!=='end')continue;
        const f=op.instruction.fields,key=`${op.actionId}|${op.ordinal}`,current=flag(actorId);
        if(op.instruction.behaviorType==='ConfigSpecialStateBehaviorData'&&f.specialStateType?.rawValue===source.exit.swapStateType) {
          if(f.independentUse!==false||f.isMainControlBehavior!==false||f.isFormationControlBehavior!==false||
              ![source.exit.fullCyclePoint,source.exit.startPoint,source.exit.endPoint].includes(f.intParam))
            throw new Error('CN swap-cancel source has an unsupported environment or point');
          const full=f.intParam===source.exit.fullCyclePoint;
          if(op.phase==='start'||full&&['update','end'].includes(op.phase))
            setSwap(actorId,op.phase==='start'?f.intParam!==source.exit.endPoint:op.phase==='update',
              {timeMs:op.timeMs,actionId:op.actionId,sourceKey:op.sourceKey,sourceSequencePath:op.sourceSequencePath,phase:op.phase});
        }
        if(['ConfigInputIgnoreData','ConfigSkillTimelineData'].includes(op.instruction.behaviorType)) {
          const map=op.instruction.behaviorType==='ConfigInputIgnoreData'?current.ignores:current.cameras;
          if(op.phase==='start')map.set(key,f);
          if(op.phase==='end')map.delete(key);
        }
      }
    },
    update(timeMs) {
      for(const request of state.requests.filter(r=>r.accepted&&r.timeMs===timeMs&&r.sourceActorId!=null)) {
        if(team){
          const previous=exits.find(exit=>exit.actorId===request.targetActorId&&!exit.entityLeft);
          if(previous){
            const active=readMainSkill(request.targetActorId),frame=heroFor(request.targetActorId).exitSkillInterruptFrame;
            if(previous.stage!=='leave-skill-active'||!Number.isSafeInteger(frame)||frame<=0||active?.frameIndex<frame)
              throw new Error('目标角色的离场过程尚未结束，当前帧也不允许打断退场技');
            stopMainSkill(request.targetActorId,{timeMs,requestId:request.id,reason:'source-leave-skill-interruptible-reentry'});
            previous.stage='left';previous.entityLeft=true;previous.leftAtMs=timeMs;
          }
        }
        const input=binding.inputs.find(i=>i.id===request.id),c=input.context,f=flag(request.sourceActorId);
        if(!c.inBattle||!c.battleSwitchState||c.sourceDead||input.force||input.freezeLeaveSkill)
          throw new Error('CN owner exit requires an ordinary local living battle switch');
        const camera=contract.inputControls?.cameraPolicy==='source-timeline-immediate-reference'&&f.cameras.size>0;
        // 公测 SwitchFormationMainControlIndex 检查 ignoreSwitchHero 句柄。
        // 镜头只决定 enableWhenTimeline 句柄是否生效。
        if(!publicBeta&&camera)throw new Error('CN owner switch is blocked by its executed source skill timeline');
        if([...f.ignores.values()].some(i=>(i.ignoreAll||i.ignoreSwitchHero)&&
            (publicBeta?!i.enableWhenTimeline||camera:i.enableWhenTimeline||camera)))
          throw new Error('CN owner switch is blocked by its executed source input-ignore handle');
        const skill=readMainSkill(request.sourceActorId),swap=!!skill&&f.swap;
        if(controlled) {
          const action=sourceActions.filter(a=>a.actorId===request.sourceActorId&&a.startMs<=timeMs).at(-1);
          const enter=team?contract.teamSwitchState.releases.find(release=>release.triggered&&release.switchActionId===request.id&&release.triggerPhase==='on-enter'):null;
          for(const [order,eventType] of (team?[[0,15],[1,34],[2,35]]:[[0,15],[2,35]]))switchEvents.push({id:`cn-player-switch:${request.id}:${eventType}`,
            kind:'player-switch',eventType,switchRequestId:request.id,ownerActorId:eventType===34?request.targetActorId:request.sourceActorId,
            sourceActionId:eventType===34?(enter?.actionId??null):(action?.id??null),timeMs,
            sourceSequencePath:[timeMs/20,3,order,state.requests.findIndex(r=>r.id===request.id)],
            elementSourceActorId:eventType===34?request.targetActorId:request.sourceActorId,targetKind:'actor',targetId:eventType===34?request.targetActorId:request.sourceActorId,
            sourcePolicy:'source-player-switch-lifecycle-reference'});
        }
        const leave=team?contract.teamSwitchState.releases.find(release=>release.switchActionId===request.id&&release.triggerPhase==='on-exit'):null;
        const exit={requestId:request.id,actorId:request.sourceActorId,timeMs,canSwapAtSwitch:swap,
          stage:'waiting-active-skill',waitStartedAtMs:timeMs,graphElapsed:0,lastGraphUpdateMs:timeMs,
          sourceSlot:source.exit.sourceSlot,leaveSkillPresent:!!leave?.skillId,leaveSkillReady:leave?.triggered===true,
          leaveSkillActionId:leave?.actionId??null,entityLeft:false,inheritElementClearPending:true,beforeSwitchStayEffectsPending:true};
        exits.push(exit);
        journal.push({operation:'hero-exit-started',requestId:request.id,actorId:exit.actorId,timeMs,canSwapCancel:swap});
        // Common.SkillState.Leave stops active non-dodge slots after Idle.
        if(skill&&!swap&&!dodgeSkills(request.sourceActorId).has(skill.skillId))
          stopMainSkill(exit.actorId,{timeMs,requestId:request.id,reason:'switch-exit-idle-state'});
      }
      for(const exit of exits.filter(e=>!e.entityLeft)) {
        exit.graphElapsed=Math.fround(exit.graphElapsed+Math.fround((timeMs-exit.lastGraphUpdateMs)/1000));
        exit.lastGraphUpdateMs=timeMs;
        if(exit.stage==='waiting-active-skill'&&(!shouldWait(exit.actorId,timeMs)||timeMs-exit.waitStartedAtMs>=source.exit.activeSkillTimeoutSeconds*1000)) {
          exit.stage=exit.leaveSkillReady?'leave-skill-ready':'graph-delay';exit.waitEndedAtMs=timeMs;exit.delayStarted=exit.graphElapsed;
          if(exit.leaveSkillReady){
            stopMainSkill(exit.actorId,{timeMs,requestId:exit.requestId,reason:'hero-main-before-leave-skill-node'});
            exit.leaveSkillReleaseAtMs=timeMs;exit.leaveSkillPending=true;
          }
          journal.push({operation:'hero-exit-wait-ended',requestId:exit.requestId,actorId:exit.actorId,timeMs});
        }
        if(exit.stage==='leave-skill-active'&&!readMainSkill(exit.actorId)){
          exit.stage='left';exit.entityLeft=true;exit.leftAtMs=timeMs;exit.leaveSkillFinishedAtMs=timeMs;
        }
        if(exit.stage==='graph-delay'&&Math.fround(exit.graphElapsed-exit.delayStarted)>=Math.fround(source.exit.graphDelaySeconds)) {
          stopMainSkill(exit.actorId,{timeMs,requestId:exit.requestId,reason:'hero-main-stop-skill-node'});
          exit.stage='left';exit.entityLeft=true;exit.leftAtMs=timeMs;
          journal.push({operation:'hero-left',requestId:exit.requestId,actorId:exit.actorId,timeMs,
            fluent:'none',formationVisible:false,formationCollider:false,entityDestroyed:false});
        }
      }
    },
    snapshot:()=>({policy:binding.exitPolicy,worldUpdatePhase:binding.worldUpdatePhase,exits:structuredClone(exits),journal:structuredClone(journal),
      switchEvents:structuredClone(switchEvents),
      scope:'普通世界无离场技能分支；主控在输入时变化，主技能按合轴状态/图停止，独立尾击继续；无待发技能/空间/同刻阶段为参考，切出效果与继承清理尚待接通'})
  };
}

function createRecordedSwitchExitRuntime({contract, sourceActions}) {
  const {state}=contract.teamSwitchState, departures=contract.recoveredAbyssCasts.departures;
  const requests=state.requests.filter(request=>request.accepted&&request.sourceActorId!=null);
  if(!Array.isArray(departures)||departures.length!==requests.length)
    throw new Error('实战离场回执与切人数量不一致');
  const timers=requests.map((request,index)=>{
    const exit=departures.find(row=>row.requestId===request.id), left=exit?.leftAtMs;
    if(!exit||left!=null&&(!Number.isSafeInteger(left)||left<request.timeMs||left%20))
      throw new Error('实战离场时点与切人时钟不一致');
    return {request,index,left};
  });
  const exits=[],switchEvents=[];
  return {
    independentPhase:4,
    observe(){},
    assertCanOpen(){},
    isActorOnField(actorId,timeMs,sourceSequencePath){
      return resolveCnPlayerControlAt(state,timeMs,sourceSequencePath)?.actorId===actorId||
        exits.some(exit=>exit.actorId===actorId&&exit.timeMs<=timeMs&&timeMs<(exit.observedLeftAtMs??exit.timeMs));
    },
    update(timeMs){
      for(const {request,index,left} of timers){
        if(timeMs!==request.timeMs)continue;
        exits.push({requestId:request.id,actorId:request.sourceActorId,timeMs,observedLeftAtMs:left,entityLeft:false,leftAtMs:null});
        const action=sourceActions.findLast(row=>row.actorId===request.sourceActorId&&row.startMs<=timeMs);
        for(const [order,eventType] of [[0,15],[1,34],[2,35]]){
          const ownerActorId=eventType===34?request.targetActorId:request.sourceActorId;
          switchEvents.push({id:`cn-player-switch:${request.id}:${eventType}`,kind:'player-switch',eventType,
            switchRequestId:request.id,ownerActorId,sourceActionId:eventType===34?null:action?.id??null,timeMs,
            sourceSequencePath:[timeMs/20,3,order,index],elementSourceActorId:ownerActorId,targetKind:'actor',
            targetId:ownerActorId,sourcePolicy:'source-player-switch-lifecycle-reference'});
        }
      }
      for(const exit of exits)if(exit.observedLeftAtMs===timeMs){
        exit.entityLeft=true;
        exit.leftAtMs=timeMs;
      }
    },
    snapshot:()=>({policy:'recorded-cast-stops-and-switch-ends',worldUpdatePhase:'after-main-before-independent-reference',
      exits:structuredClone(exits),journal:[],switchEvents:structuredClone(switchEvents)}),
  };
}
