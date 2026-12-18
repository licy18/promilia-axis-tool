import { compareSourceSequencePaths } from '../../domain/actionSourceSequence';
import equipmentEffects from '../../data/generated/cn-equipment-event-effects.json';
import { qFromFloat,qFromInt,qDiv,qToNumber } from './verifiedCombatFormulaRuntime';
import { evaluateCnNativeFormula } from './cnNativeFormula';
import { createEffectRuntimeTimeline,resolveActiveEffectsAt } from '../runtime/effectRuntimeTimeline';
import {isCnAutonomousItemOutput} from './cnTargetInjectionPackets';
import {resolveCnDamageSkillReference} from './cnTriggeredSkillCasts';
import {isCnLive35102511Build,isCnRuntimeBuild} from '../compiler/cnSourceSnapshot';
export const CN_EQUIPMENT_EVENT_EFFECTS=equipmentEffects;

export function resolveCnLiveTriggerElapsedMs({operationMs,worldPauseMs,lastOperationMs,lastWorldPauseMs}){
  if(![operationMs,worldPauseMs,lastOperationMs,lastWorldPauseMs].every(Number.isSafeInteger)||
      operationMs<0||worldPauseMs<0||lastWorldPauseMs<0)
    throw new Error('正式版触发间隔需要有效的原生毫秒和世界暂停累计');
  const elapsed=operationMs-lastOperationMs;
  if(elapsed<0)return elapsed;
  const pause=worldPauseMs>=lastWorldPauseMs?worldPauseMs-lastWorldPauseMs:worldPauseMs;
  return Math.max(0,elapsed-pause);
}

export function supportedCnEquipmentSkills(catalog) {
  if(catalog?.kind!=='cn-equipment-event-effects'||!isCnRuntimeBuild(catalog.build)) throw new Error('current CN equipment effect catalog required');
  return catalog.sets.filter(s=>s.supported).map(s=>s.skillId);
}

export function supportedCnEquipmentGradeSkills(catalog) {
  supportedCnEquipmentSkills(catalog);
  return (catalog.gradeSkills??[]).filter(p=>p.supported);
}

// Lower an explicit native event stream to the existing effect timeline.
// Events are not inferred from a skill label, damage mode or preview value.
export function createCnEquipmentEventRuntime({scenario,catalog,activationsByActor,packets,receivedHits=[],skippedActions=new Set(),journal:sharedJournal,nativeSwitchEvents=[],nativeFieldExitEvents=[],nativeSkillEvents=new Map(),nativeElementEvents=new Map(),skillBindings,readTargetElementCountAt,readOwnerElementCountAt}) {
  supportedCnEquipmentSkills(catalog);
  const live=isCnLive35102511Build(scenario.build);
  if(live!==isCnLive35102511Build(catalog.build))throw new Error('装配事件目录与战斗版本不一致');
  const commands=[],generatedPackets=[],journal=sharedJournal??[],active=new Map(),seen=new Set(),dead=new Set(),triggerState=new Map(),events=[];
  const listeners=new Map(),listenerIds=new Set(),breakReceipts=new Set();
  let exitedBattle=false;
  let conditionTimeline=null,conditionVersion=-1,conditionMutationVersion=0;
  if(!Array.isArray(receivedHits)) throw new Error('CN received hits must be an explicit native record array');
  const receipts=new Map(),consumedReceipts=new Set();
  for(const hit of receivedHits) {
    if(!hit.hitKey||receipts.has(hit.hitKey)||packets.has(hit.hitKey)||hit.attackerEnemyId!==scenario.enemy.id||
        !scenario.actors.some(a=>a.id===hit.receiverActorId)||hit.stage!=='after-receive-damage'||
        !Number.isInteger(hit.timeMs)||hit.timeMs<0||hit.timeMs>scenario.time.durationMs||
        !hit.sourceIdentity?.asset||typeof hit.sourceIdentity?.localId!=='string'||
        !Array.isArray(hit.sourceSequencePath)||!hit.sourceSequencePath.length||
        !hit.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN received hit requires unique enemy-to-actor native settlement identity');
    receipts.set(hit.hitKey,hit);
  }
  const initialized=new Set();
  if(!(nativeElementEvents instanceof Map))throw new Error('CN native element events must be the executed source event map');
  if(!(nativeSkillEvents instanceof Map))throw new Error('装配AfterSkill需要实际停止事件映射');
  if(!Array.isArray(nativeSwitchEvents))throw new Error('CN native switch events must be source records');
  const switchRecords=new Map();
  const fieldExitRecords=new Map();
  for(const event of nativeFieldExitEvents){
    if(!event.id||fieldExitRecords.has(event.id)||event.kind!=='source-hero-field-exit'||event.sourcePolicy!=='source-hero-field-exit-reference'||
        event.actorId!==event.ownerActorId||!event.requestId)throw new Error('装配来源实际离场回执无效');
    fieldExitRecords.set(event.id,event);
  }
  for(const event of nativeSwitchEvents) {
    if(!event?.id||switchRecords.has(event.id)||event.kind!=='player-switch'||![15,34,35].includes(event.eventType)||
        event.sourcePolicy!=='source-player-switch-lifecycle-reference'||!event.switchRequestId)
      throw new Error('CN native switch event identity or source policy is invalid');
    switchRecords.set(event.id,event);
  }
  const contains=(event,key,value)=>{
    if(!Array.isArray(event[key])||!event[key].every(Number.isInteger)) throw new Error(`CN event condition input missing: ${key}`);
    return event[key].includes(value);
  };
  const execute=event=>{
    const initialization=event.kind==='skill-initialization';
    const reset=event.kind==='trigger-reset';
    const timer=event.kind==='timer-attempt';
    let resetHandled=false;
    let timerHandled=false;
    let breakHandled=false;
    const action=scenario.actions.find(a=>a.id===event.sourceActionId);
    const nativeSwitch=switchRecords.get(event.id);
    const nativeExit=fieldExitRecords.get(event.id);
    const nativeGet=nativeElementEvents.get(event.id);
    const nativeSkill=nativeSkillEvents.get(event.id);
    const autonomousDamage=[1,2,25].includes(event.eventType)&&isCnAutonomousItemOutput(packets.get(event.hitKey)??{},skillBindings);
    const preload=initialization&&event.sourceActionId==null&&event.timeMs===0&&event.sourcePolicy==='preloaded-source-declared-reference';
    if(!event.id||seen.has(event.id)||!action&&!nativeSwitch&&!nativeExit&&!nativeGet&&!autonomousDamage&&!preload||!scenario.actors.some(a=>a.id===event.ownerActorId)||
        (!initialization&&!reset&&!timer&&!nativeExit&&!Number.isInteger(event.eventType))||!Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
        !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||
        !event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error('invalid CN equipment event identity, time or sequence');
    seen.add(event.id);
    if(skippedActions.has(event.sourceActionId)) return;
    if(nativeExit){
      if(event.kind!==nativeExit.kind||event.ownerActorId!==nativeExit.ownerActorId||event.timeMs!==nativeExit.timeMs||
          compareSourceSequencePaths(event.sourceSequencePath,nativeExit.sourceSequencePath)!==0)
        throw new Error('装配清理事件与原Hero实际离场回执不一致');
      let index=0;
      for(const [key,command]of active){
        if(command.sourceIdentity?.sourceClearPolicy!=='source-owner-clear-flags-reference'||!(command.clearType&8)||
            command.sourceActorId!==event.ownerActorId)continue;
        if(command.targetKind!=='actor')throw new Error('当前常驻装配下场清理仅绑定真实Hero接收者');
        const actorIndex=scenario.actors.findIndex(a=>a.id===command.targetId);
        let tick=Math.ceil(event.timeMs/20);
        if(event.timeMs===tick*20&&compareSourceSequencePaths(event.sourceSequencePath,[tick,4,actorIndex,1])>=0)tick++;
        const path=[tick,4,actorIndex,1,index++],timeMs=tick*20;
        commands.push({...command,id:`${event.id}:clear:${command.id}`,operation:'remove',timeMs,sourceSequencePath:path,modifiers:[],stackDelta:0,
          sourceIdentity:{...command.sourceIdentity,sourceSequencePath:path,clearTrigger:'source-hero-field-exit',nativeFieldExitId:event.id,
            sourceExitSequencePath:[...event.sourceSequencePath]}});
        journal.push({kind:'native-source-exit-clear',elementId:command.sourceIdentity.elementConfigId,targetId:command.targetId,
          clearSourceActorId:event.ownerActorId,clearAtMs:timeMs,nativeClearSequencePath:path,passed:true});
        active.delete(key);conditionMutationVersion++;
      }
      return;
    }
    if(reset&&(event.eventType!=null||action.actorId!==event.ownerActorId||!event.triggerSource?.asset||typeof event.triggerSource?.localId!=='string'))
      throw new Error('CN trigger reset requires owner action and composite trigger source');
    if(timer&&(event.eventType!=null||action.actorId!==event.ownerActorId||!event.triggerSource?.asset||typeof event.triggerSource?.localId!=='string'||
        !Number.isSafeInteger(event.attemptIndex)||event.attemptIndex<0)) throw new Error('CN timer attempt requires owner, source and native attempt index');
    let receivedHit=null;
    if(event.eventType===4) {
      receivedHit=receipts.get(event.receivedHitKey);
      if(!receivedHit||consumedReceipts.has(event.receivedHitKey)||receivedHit.receiverActorId!==event.ownerActorId||
          receivedHit.timeMs!==event.timeMs||action.actorId!==event.ownerActorId||
          compareSourceSequencePaths(receivedHit.sourceSequencePath,event.sourceSequencePath)>=0)
        throw new Error('CN AfterReceiveDamage must follow a unique bound received hit for its owner');
      consumedReceipts.add(event.receivedHitKey);
    }
    if(initialization && (event.eventType!=null||!Number.isSafeInteger(event.skillEntryId)||(action?action.actorId!==event.ownerActorId:!preload)))
      throw new Error('CN equipment initialization requires an owner action and entry identity');
    if([1,2,25].includes(event.eventType)) {
      const packet=packets.get(event.hitKey);
      const order=packet?.sourceSequencePath?compareSourceSequencePaths(event.sourceSequencePath,packet.sourceSequencePath):0;
      const beforeOutput=event.calculationPhase==='before-output'&&event.eventType===1;
      const beforeCritical=event.calculationPhase==='before-critical-multiplier'&&event.eventType===25;
      if(event.calculationPhase!=null&&!beforeOutput&&!beforeCritical)throw new Error('CN damage event calculation phase is unsupported');
      if(beforeCritical&&(event.criticalOutcome!==true||packet?.damage?.mode!=='normal'))throw new Error('CN critical phase requires a resolved ordinary critical outcome');
      if(!packet?.damage||packet.actorId!==event.ownerActorId||packet.actionId!==event.sourceActionId||packet.timeMs!==event.timeMs||
          (event.targetId!=null&&event.targetId!==packet.targetId)||
          !packet.sourceSequencePath||(event.eventType===2||beforeOutput||beforeCritical?order<=0:order>=0))
        throw new Error('CN damage event must precede or follow its bound hit according to native event type');
    }
    if(event.eventType===5 && (action.type!=='skill'||action.actorId!==event.ownerActorId)) throw new Error('CN BeforeSkill requires the owner skill action');
    if(event.eventType===6&&(!nativeSkill||event.kind!=='source-actor-after-skill'||
        event.sourcePolicy!=='source-main-player-stop-reference'||action?.type!=='skill'||action.actorId!==event.ownerActorId||
        event.ownerActorId!==nativeSkill.ownerActorId||event.sourceActionId!==nativeSkill.sourceActionId||
        event.eventEntityId!==event.ownerActorId||event.skillId!==nativeSkill.skillId||event.skillSlot!==nativeSkill.skillSlot||
        event.timeMs!==nativeSkill.timeMs||compareSourceSequencePaths(event.sourceSequencePath,nativeSkill.sourceSequencePath)!==0||
        !Array.isArray(event.skillTags)||event.skillTags.join('|')!==nativeSkill.skillTags.join('|')))
      throw new Error('装配AfterSkill与实际主技能停止回执不一致');
    if(event.switchRequestId&&(!nativeSwitch||nativeSwitch.switchRequestId!==event.switchRequestId||nativeSwitch.eventType!==event.eventType||
        nativeSwitch.ownerActorId!==event.ownerActorId||nativeSwitch.sourceActionId!==event.sourceActionId||nativeSwitch.timeMs!==event.timeMs||
        compareSourceSequencePaths(nativeSwitch.sourceSequencePath,event.sourceSequencePath)!==0))
      throw new Error('CN switch event differs from the executed player-switch record');
    if(nativeSwitch&&(action?action.actorId!==event.ownerActorId:event.sourceActionId!=null))
      throw new Error('CN native switch event owner action is not bound');
    if(event.eventType===34 && !nativeSwitch&&(action.type!=='switch'||(action.targetActorId??action.targetActor?.id)!==event.ownerActorId))
      throw new Error('CN SwitchEnter requires the entering actor switch action');
    if(event.eventType===44&&action?.actorId!==event.ownerActorId) throw new Error('CN explicit AfterHeal requires the owner action');
    if(nativeGet&&(event.eventType!==10||event.sourcePolicy!=='source-native-element-get-reference'||event.ownerActorId!==nativeGet.ownerActorId||
        event.sourceActionId!==nativeGet.sourceActionId||event.timeMs!==nativeGet.timeMs||event.eventElement?.id!==nativeGet.eventElement.id||
        event.eventElement?.asset!==nativeGet.eventElement.asset||event.eventElement?.localId!==nativeGet.eventElement.localId||
        event.holderOnField!==nativeGet.holderOnField||event.holderAlive!==nativeGet.holderAlive||
        compareSourceSequencePaths(event.sourceSequencePath,nativeGet.sourceSequencePath)!==0))
      throw new Error('CN AfterGetElement differs from the executed receiving Hero event');
    if(event.eventType===10 && (!nativeGet&&action.actorId!==event.ownerActorId||!Number.isSafeInteger(event.eventElement?.id)||
        !event.eventElement?.asset||typeof event.eventElement?.localId!=='string'))
      throw new Error('CN AfterGetElement requires owner action and composite event-element identity');
    if(event.eventType===27) {
      const receipt=event.weakBreakEvent;
      if(action.type!=='annotation'||action.actorId!==event.ownerActorId||!receipt?.id||
          receipt.selfEnemyId!==scenario.enemy.id||!scenario.actors.some(a=>a.id===receipt.attackerActorId)||
          !receipt.sourceIdentity?.asset||typeof receipt.sourceIdentity?.localId!=='string'||
          !event.listenerInstanceId||breakReceipts.has(`${event.ownerActorId}|${receipt.id}`))
        throw new Error('CN enemy break requires a unique native receipt, enemy Self and owner annotation');
      breakReceipts.add(`${event.ownerActorId}|${receipt.id}`);
    }
    if(event.eventType===8||event.eventType===48) {
      for(const [key,command] of active) {
        if(command.timeMs+command.durationMs<=event.timeMs) {active.delete(key);continue;}
        if((event.eventType===48&&(command.clearType&64))||
            (event.eventType===8&&command.sourceActorId===event.ownerActorId&&command.clearOnOwnerDeath)) {
          commands.push({...command,id:`${event.id}:clear:${command.id}`,operation:'remove',timeMs:event.timeMs,
            sourceActionId:event.sourceActionId,sourceSequencePath:event.sourceSequencePath,
            sourceIdentity:{...command.sourceIdentity,sourceSequencePath:event.sourceSequencePath}});
          conditionMutationVersion++;
          active.delete(key);
        }
      }
      if(event.eventType===8) dead.add(event.ownerActorId);
      if(event.eventType===48) exitedBattle=true;
      for(const [key,listener] of listeners) if(event.eventType===48||listener.ownerActorId===event.ownerActorId) listeners.delete(key);
      return;
    }
    if(dead.has(event.ownerActorId)) throw new Error('CN equipment owner requires reinitialization after death');
    for(const activation of activationsByActor.get(event.ownerActorId)??[]) {
      const profiles=activation.skillEntryId==null?catalog.sets:(catalog.gradeSkills??[]);
      const matches=profiles.filter(s=>s.skillId===activation.skillId && (activation.skillEntryId==null ||
        (s.skillEntryId===activation.skillEntryId&&s.level===activation.level&&s.subSkillId===activation.subSkillId)));
      const profile=matches.length===1?matches[0]:null;
      if(!profile?.supported) throw new Error('unimplemented CN equipment trigger profile');
      if(initialization && (activation.skillEntryId!==event.skillEntryId||!profile.initialEffects)) continue;
      if(!initialization && profile.initialEffects) continue;
      const initializationKey=`${event.ownerActorId}|${activation.skillEntryId}`;
      if(initialization) {
        if(initialized.has(initializationKey)) throw new Error('CN equipment passive reinitialization requires native unload lifecycle');
        initialized.add(initializationKey);
      }
      const rules=initialization?[{source:profile.controlSource,effects:profile.initialEffects,conditions:[],cooldownMs:0,initialLastTriggerSeconds:-1111}]:profile.rules;
      for(const [ruleIndex,rule] of rules.entries()) {
        if(reset||timer) {
          if(rule.source.assetPath!==event.triggerSource.asset||rule.source.localId!==event.triggerSource.localId) continue;
          if(timer&&rule.triggerKind!=='timer-attempt') continue;
        } else if(!initialization&&(rule.triggerKind==='timer-attempt'||rule.eventType!==event.eventType)) continue;
        if(exitedBattle&&rule.clearOnExitBattle) {
          journal.push({eventId:event.id,skillId:activation.skillId,passed:false,reason:'trigger-cleared-on-exit'});continue;
        }
        if(!reset&&rule.registrationTargetType===2 && event.elementSourceActorId!==event.ownerActorId)
          throw new Error('CN equipment source registration requires the bound wearer source');
        const key=`${event.ownerActorId}|${rule.source.assetPath}|${rule.source.localId}`;
        if(rule.temporaryListener) {
          const listener=listeners.get(key);
          if(event.eventType!==27||!listener||listener.instanceId!==event.listenerInstanceId||
              event.timeMs>=listener.endTimeMs||!listener.registeredEnemyIds.includes(event.weakBreakEvent.selfEnemyId)||
              (event.timeMs===listener.timeMs&&compareSourceSequencePaths(event.sourceSequencePath,listener.path)<=0))
            throw new Error('CN enemy break requires a live registered listener instance');
          breakHandled=true;
        }
        const state=triggerState.get(key)??{last:qFromInt(rule.initialLastTriggerSeconds),observed:null,count:0};
        if(timer) {
          if(event.attemptIndex!==(state.attempts??0)) throw new Error('CN native timer attempts must be contiguous from initialization');
          // UpdateLoopEvent: duration > Count * Interval with first-frame enabled.
          // Interval is triggerParam2 / 1000, distinct from triggerInv cooldown.
          // Duration is the native element clock, not the action/timeline clock.
          if(!Number.isSafeInteger(rule.timerIntervalMs)||rule.timerIntervalMs<0||rule.timerFirstFrame!==true||
              !Number.isFinite(event.timerElapsedSeconds)||event.timerElapsedSeconds<0||event.attemptIndex>=2147483647)
            throw new Error('CN timer attempt requires native elapsed duration and compiled loop interval');
          const elapsed=qFromFloat(event.timerElapsedSeconds);
          const threshold=BigInt(event.attemptIndex)*qDiv(qFromInt(rule.timerIntervalMs),qFromInt(1000));
          if(elapsed>9223372036854775807n||threshold>9223372036854775807n||
              (state.timerElapsed!=null&&elapsed<state.timerElapsed)) throw new Error('CN native timer duration regressed or overflowed');
          if(elapsed<=threshold) throw new Error('CN native timer attempt precedes strict loop threshold');
          state.timerElapsed=elapsed;
          state.attempts=(state.attempts??0)+1;timerHandled=true;
        }
        if(reset) {
          if(!state.completed||state.reset||
              (event.timeMs===state.completedTimeMs&&compareSourceSequencePaths(event.sourceSequencePath,state.completedPath)<=0))
            throw new Error('CN trigger reset must follow a completed finite trigger exactly once');
          if(rule.deleteChildrenOnReset) for(const [activeKey,command] of active) {
            const source=command.sourceIdentity.triggerSource;
            if(command.sourceActorId!==event.ownerActorId||source?.assetPath!==rule.source.assetPath||source?.localId!==rule.source.localId) continue;
            // TriggerElement.Reset passes its own executor ID to
            // FreeElementByUniqueID. That dispatch searches the executor's
            // element collection; it does not remove a child on another entity.
            if(command.targetKind!=='actor'||command.targetId!==event.ownerActorId) continue;
            if(command.timeMs+command.durationMs>event.timeMs) {
              commands.push({...command,id:`${event.id}:reset:${command.id}`,
                operation:'remove',timeMs:event.timeMs,sourceActionId:event.sourceActionId,sourceSequencePath:event.sourceSequencePath,
                sourceIdentity:{...command.sourceIdentity,sourceSequencePath:event.sourceSequencePath}});
              conditionMutationVersion++;
            }
            active.delete(activeKey);
          }
          state.reset=true;resetHandled=true;
          journal.push({eventId:event.id,skillId:activation.skillId,passed:true,reason:'finite-trigger-reset',triggerCount:state.count});
          continue;
        }
        if(state.completed) {
          journal.push({eventId:event.id,skillId:activation.skillId,passed:false,reason:'counter-complete',triggerCount:state.count});continue;
        }
        if(rule.cooldownMs>0 && (!Number.isFinite(event.battleTimeSeconds)||event.battleTimeSeconds<0))
          throw new Error('CN equipment cooldown requires native battleTimeSeconds');
        const now=qFromFloat(event.battleTimeSeconds??event.timeMs/1000);
        if(now< -9223372036854775808n||now>9223372036854775807n) throw new Error('CN equipment clock outside signed Q16 range');
        if(state.observed!=null&&now<state.observed) throw new Error('CN equipment battle clock regressed');
        state.observed=now;triggerState.set(key,state);
        const cooldown=qDiv(qFromInt(rule.cooldownMs),qFromInt(1000));
        let elapsedMs,operationMs,worldPauseMs;
        if(live){
          // Fixed-scene timestamps are relative to a nonzero native start.
          // An explicitly supplied native zero retains the clock fallback.
          operationMs=event.operationTimeMs??event.timeMs+1;
          // Absent in a fixed scene with no WorldPause. The supplied counter
          // is distinct from the campaign clock, camera scales and hit freeze.
          worldPauseMs=event.worldPauseAccumulatedMs??0;
          if(!Number.isSafeInteger(operationMs)||operationMs<0||!Number.isSafeInteger(worldPauseMs)||worldPauseMs<0)
            throw new Error('正式版触发缺少有效的原生时钟');
          if(operationMs>0&&state.lastOperationMs>0&&operationMs>=state.lastOperationMs)
            elapsedMs=resolveCnLiveTriggerElapsedMs({operationMs,worldPauseMs,lastOperationMs:state.lastOperationMs,
              lastWorldPauseMs:state.lastWorldPauseMs});
        }
        if(elapsedMs==null?now-state.last<cooldown:elapsedMs<rule.cooldownMs) {
          journal.push({eventId:event.id,skillId:activation.skillId,trigger:rule.source.assetPath,passed:false,reason:'cooldown',lastTimeQ16:state.last.toString()});
          continue;
        }
        const targetElementChecks=[],ownerElementChecks=[],damageSlotChecks=[];
        const checks=rule.conditions.map(c=>{
          if(c.conditionParam1===10000) {
            if(conditionVersion!==conditionMutationVersion) {
              conditionTimeline=createEffectRuntimeTimeline({scenario,generatedCommands:commands});conditionVersion=conditionMutationVersion;
            }
            const effects=resolveActiveEffectsAt(conditionTimeline,event.timeMs,{targetKind:'actor',targetId:event.ownerActorId,
              calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath});
            const evaluation=evaluateCnNativeFormula({program:c.nativeFormula,parameters:c.formulaParameters,resolveProperty:operand=>{
              const index=String(-operand.customInt),source=c.layerQueries?.[index],query=c.nativeOwnerQueries?.[index];
              if(operand.targetType!==1||operand.typeInt!==-1||operand.prefix!==1||operand.isFilter)
                throw new Error('CN condition requires a bound self element-layer operand');
              if(query){
                if(query.policy!=='source-native-self-common-layer-reference'||typeof readOwnerElementCountAt!=='function'||
                    query.elementId!==c.formulaParameters[-operand.customInt])throw new Error('装配Self条件缺少原生读层绑定');
                const count=readOwnerElementCountAt({ownerActorId:event.ownerActorId,operand,parameters:c.formulaParameters,
                  elementId:query.elementId,source:query.source,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
                if(!Number.isSafeInteger(count)||count<0)throw new Error('装配Self印记库存未解析');
                ownerElementChecks.push({elementId:query.elementId,...(query.element?{element:query.element}:{}),ownerActorId:event.ownerActorId,count,conditionFormula:c.nativeFormula.id});
                return count;
              }
              if(!source)throw new Error('CN condition requires a bound self element-layer operand');
              const id=`cn-equipment:${source.assetPath}|${source.localId}`;
              return effects.filter(e=>e.effectId===id).reduce((sum,e)=>sum+e.stacks,0);
            }});
            journal.push({eventId:event.id,skillId:activation.skillId,conditionFormula:c.nativeFormula.id,
              value:evaluation.value,formulaTrace:evaluation.trace});
            for(const check of ownerElementChecks)if(check.conditionFormula===c.nativeFormula.id)Object.assign(check,{formulaValue:evaluation.value,passed:evaluation.value>0});
            return qFromFloat(evaluation.value)>0n;
          }
          if(c.conditionParam1===12&&readTargetElementCountAt){
            const packet=packets.get(event.hitKey);
            if(![1,2,25].includes(event.eventType)||event.targetKind!=='enemy'||event.targetId!==scenario.enemy.id||packet?.targetId!==event.targetId)
              throw new Error('CN automatic target-element condition requires its actual damage target');
            const count=readTargetElementCountAt({elementId:c.conditionParam2,targetId:event.targetId,timeMs:event.timeMs,
              sourceSequencePath:event.sourceSequencePath});
            if(!Number.isSafeInteger(count)||count<0)throw new Error('CN equipment target-element count is unresolved');
            const ref=profile.nativeAfterDamageProperty?.targetElementSources?.find(ref=>ref.elementId===c.conditionParam2),
              name=ref&&catalog.nativeElementDefinitions?.find(o=>o.source.assetPath===ref.source.assetPath&&o.source.localId===ref.source.localId)?.data.fields.elementNameVS?.value;
            targetElementChecks.push({elementId:c.conditionParam2,targetId:event.targetId,count,passed:count>0,...(name?{name}:{})});
            return count>0;
          }
          if(c.conditionParam1===6){
            if(event.eventType===2){
              const packet=packets.get(event.hitKey),actor=scenario.actors.find(a=>a.id===packet?.actorId);
              if(!actor)throw new Error('伤后槽位条件需要实际伤害所有者');
              const {skillId,skillSlot,skillTags,slotPolicy}=resolveCnDamageSkillReference({packet,action,actor,
                skillTagsByControlId:catalog.skillTagsByControlId,skillBindings});
              if(skillId!==event.damageSkillId||!Array.isArray(event.skillTags)||skillTags.join('|')!==event.skillTags.join('|'))
                throw new Error('伤后槽位条件需要实际伤害技能与标签');
              const passed=skillSlot===c.conditionParam2;
              damageSlotChecks.push({skillId,skillSlot,expectedSlot:c.conditionParam2,passed,policy:slotPolicy});
              return passed;
            }
            const stop=nativeSkillEvents.get(event.id);
            if(event.eventType!==6||!stop||!Number.isSafeInteger(stop.skillSlot))
              throw new Error('装配槽位条件需要实际AfterSkill停止槽位');
            return stop.skillSlot===c.conditionParam2;
          }
          if(c.conditionParam1===14){
            if(event.eventType!==10||!nativeGet||c.conditionParam2!==0||
                typeof nativeGet.holderOnField!=='boolean'||typeof nativeGet.holderAlive!=='boolean')
              throw new Error('装配主控条件需要实际AfterGet接收英雄的控制与存活状态');
            return nativeGet.holderAlive&&nativeGet.holderOnField;
          }
          if(c.conditionParam1!==13) return contains(event,{8:'elementTypes',11:'skillTags',12:'targetElementIds'}[c.conditionParam1],c.conditionParam2);
          if(!event.eventElement)throw new Error('CN event condition requires its native event element');
          if(event.eventElement.id!==c.conditionParam2) return false;
          if(c.eventElementSource==='damage-element') {
            const packet=packets.get(event.hitKey);
            if(![1,2,25].includes(event.eventType)||packet?.sourceIdentity?.elementConfigId!==event.eventElement.id||
                packet.sourceIdentity.asset!==event.eventElement.asset||packet.sourceIdentity.localId!==event.eventElement.localId)
              throw new Error('CN damage element condition requires the bound native damage element');
          } else if(!nativeGet&&!c.elementSources?.some(s=>s.assetPath===event.eventElement.asset&&s.localId===event.eventElement.localId))
              throw new Error('CN event element ID disagrees with its native composite source');
          return true;
        });
        const passed=!checks.length||(rule.conditionMode===0?checks.every(Boolean):checks.some(Boolean));
        journal.push({eventId:event.id,skillId:activation.skillId,trigger:rule.source.assetPath,passed,
          ...(targetElementChecks.length?{targetElementChecks}:{}),
          ...(ownerElementChecks.length?{ownerElementChecks}:{}),
          ...(damageSlotChecks.length?{damageSlotChecks}:{}),
          ...(receivedHit?{receivedHitKey:receivedHit.hitKey}: {})});
        if(!passed) continue;
        state.last=now;
        if(live){state.lastOperationMs=operationMs;state.lastWorldPauseMs=worldPauseMs;}
        state.count++;
        if(rule.counterLimit>0&&state.count>=rule.counterLimit) {
          state.completed=true;state.completedTimeMs=event.timeMs;
          state.completedPath=[...event.sourceSequencePath,ruleIndex,rule.effects.length-1];
        }
        const effects=rule.effects.flatMap((effect,effectIndex)=>{
          if(!live||effect.kind!=='native-layer-control')return [{effect,effectPath:[effectIndex]}];
          if(effect.targetType!==0||!Number.isSafeInteger(effect.stackDelta)||effect.stackDelta<=0||
              !Array.isArray(effect.effects)||!effect.effects.length||effect.effects.some(child=>
                child.targetType!==0||child.stackMode!=='stack'||child.stackDelta!==effect.stackDelta||
                !Number.isSafeInteger(child.maxStacks)||child.maxStacks<=0))
            throw new Error('正式版灵子层数控制缺少原生属性实例和叠层值');
          return effect.effects.map((child,childIndex)=>({effect:child,effectPath:[effectIndex,childIndex],layerSource:effect.source}));
        });
        for(const {effect,effectPath,layerSource} of effects) {
          if(effect.kind==='enemy-break-listener') {
            if(exitedBattle) throw new Error('CN listener recreation after battle exit requires re-entry lifecycle');
            const instanceId=event.listenerInstanceId,ids=event.registeredEnemyIds;
            if(typeof instanceId!=='string'||!instanceId||listenerIds.has(instanceId)||!Array.isArray(ids)||
                new Set(ids).size!==ids.length||ids.some(id=>id!==scenario.enemy.id))
              throw new Error('CN listener grant requires a fresh native instance and registration snapshot');
            const listenerKey=`${event.ownerActorId}|${effect.source.assetPath}|${effect.source.localId}`;
            const previous=listeners.get(listenerKey);
            const path=[...event.sourceSequencePath,ruleIndex,...effectPath];
            listeners.set(listenerKey,{instanceId,ownerActorId:event.ownerActorId,registeredEnemyIds:[...ids],
              timeMs:event.timeMs,endTimeMs:event.timeMs+effect.durationMs,path});
            triggerState.delete(listenerKey);
            listenerIds.add(instanceId);
            journal.push({eventId:event.id,skillId:activation.skillId,reason:'listener-cover',instanceId,
              replacedInstanceId:previous?.instanceId??null,registeredEnemyIds:[...ids],timeMs:event.timeMs,
              endTimeMs:event.timeMs+effect.durationMs,sourceSequencePath:path});
            continue;
          }
          if(effect.kind==='direct-sp') {
            generatedPackets.push({hitKey:`cn-equipment:${event.id}:${effect.elementId}:sp`,actorId:event.ownerActorId,
              actionId:event.sourceActionId,targetId:scenario.enemy.id,timeMs:event.timeMs,
              sourceSequencePath:[...event.sourceSequencePath,ruleIndex,...effectPath],
              sourceIdentity:{asset:effect.source.assetPath,localId:effect.source.localId,skillId:activation.skillId,
                elementConfigId:effect.elementId,effectName:effect.name,
                skillEntryId:activation.skillEntryId,skillLevel:activation.level,overrideRowIds:(profile.overrides??[]).map(r=>r.id)},
              energy:{mode:'direct',amount:effect.amount,enhanceable:false},generatedEquipmentEvent:true});
            continue;
          }
          let targets;
          if(effect.targetType===0) targets=rule.temporaryListener?[{kind:'enemy',id:event.weakBreakEvent.selfEnemyId}]:[{kind:'actor',id:event.ownerActorId}];
          else if(effect.targetType===15) targets=scenario.actors.map(a=>({kind:'actor',id:a.id}));
          else {
            if(!['actor','enemy'].includes(event.targetKind)||
                !(event.targetKind==='enemy'?scenario.enemy.id===event.targetId:scenario.actors.some(a=>a.id===event.targetId)))
              throw new Error('CN equipment event target missing');
            targets=[{kind:event.targetKind,id:event.targetId}];
          }
          for(const target of targets) {
            const path=[...event.sourceSequencePath,ruleIndex,...effectPath];
            const ownedAfterDamage=effect.kind==='native-owned-buff'&&profile.nativeOwnedBuff?.policy==='source-self-owned-buff-after-damage-reference';
            const command={id:`cn-equipment:${event.id}:${effect.elementId}:${target.id}${profile.nativeAfterDamageProperty||profile.nativeBeforeDamageProperty||ownedAfterDamage?`:rule:${ruleIndex}`:''}`,
              effectId:`cn-equipment:${effect.source.assetPath}|${effect.source.localId}`,
              effectName:effect.name??(activation.displayName?`${activation.displayName} Lv.${activation.level}`:
                activation.skillEntryId==null?`四件套 ${activation.setId}`:`品阶词条 ${activation.skillEntryId} Lv.${activation.level}`),sourceActionId:event.sourceActionId,sourceActorId:event.ownerActorId,
              operation:'apply',targetKind:target.kind,targetId:target.id,timeMs:event.timeMs,
              durationMs:effect.durationMs??(scenario.time.durationMs-event.timeMs+1),
              stackMode:effect.stackMode,stackDelta:layerSource?effect.stackDelta:1,maxStacks:effect.maxStacks,clearType:effect.clearType,clearOnOwnerDeath:effect.clearOnOwnerDeath,
              sourceStatus:'verified-loadout-effect-generated',generatedVerified:true,appliedToCalculators:true,
              confidence:'verified',trackingStatus:'applied',tags:['cn-equipment'],modifiers:ownedAfterDamage?[]:effect.modifiers.map(m=>{
                if(!m.nativeFormula) return m;
                const evaluation=evaluateCnNativeFormula({program:m.nativeFormula,parameters:m.formulaParameters});
                return {...m,valueRaw:qToNumber(qFromFloat(evaluation.value)),formulaTrace:evaluation.trace};
              }),
              sourceSequencePath:path,sourceIdentity:{asset:effect.source.assetPath,localId:effect.source.localId,
                elementConfigId:effect.elementId,
                sourceIdentity:`${effect.source.assetPath}|${effect.source.localId}`,sourceSequencePath:path,
                sameFrameVisibility:'strict-source-sequence',triggerSource:rule.source,
                ...(layerSource?{layerControlSource:layerSource}:{}),
                skillId:activation.skillId,skillEntryId:activation.skillEntryId??null,skillLevel:activation.level,
                nativeDurationMs:effect.durationMs,overrideRowIds:(profile.overrides??[]).map(r=>r.id),
                ...(effect.sourceClearPolicy?{sourceClearPolicy:effect.sourceClearPolicy,nativeSourceClearFlags:effect.clearType}:{}),
                ...(profile.nativeAfterDamageProperty?{nativeAfterDamagePropertyEventId:event.id,causedByHitKey:event.hitKey}:{}),
                ...(profile.nativeBeforeDamageProperty?{nativeBeforeDamagePropertyEventId:event.id,causedByHitKey:event.hitKey}:{}),
                ...(ownedAfterDamage?{nativeAfterDamageOwnedBuffEventId:event.id,causedByHitKey:event.hitKey}:{}),
                ...(event.calculationPhase?{calculationPhase:event.calculationPhase,causedByHitKey:event.hitKey}:{}),
                ...(nativeGet?{nativeElementEventId:event.id,elementHolderEntityId:event.ownerActorId,elementSourceActorId:event.elementSourceActorId}:{}),
                ...(nativeSkill?{nativeSkillStopEventId:event.id,stoppedSkillId:event.skillId,stoppedSkillSlot:event.skillSlot,
                  skillTermination:event.termination}:{}),
                ...(rule.temporaryListener?{listenerInstanceId:event.listenerInstanceId,weakBreakEvent:event.weakBreakEvent}:{}),
                ...(receivedHit?{receivedHitKey:receivedHit.hitKey,receivedHitSource:receivedHit.sourceIdentity}: {})}};
            commands.push(command);
            const activeKey=`${target.kind}|${target.id}|${command.effectId}`;
            const previous=active.get(activeKey);
            // The shared timeline emits BLOCKED and retains the old instance.
            // Keep lifecycle ownership/expiry aligned with that same instance.
            if(command.stackMode!=='block'||!previous||previous.timeMs+previous.durationMs<=command.timeMs) {
              active.set(activeKey,command);
              conditionMutationVersion++;
            }
          }
        }
      }
    }
    if(initialization&&!initialized.has(`${event.ownerActorId}|${event.skillEntryId}`))
      throw new Error('CN equipment initialization has no supported passive activation');
    if(reset&&!resetHandled) throw new Error('CN trigger reset has no matching active profile');
    if(timer&&!timerHandled) throw new Error('CN timer attempt has no matching active profile');
    if(event.eventType===27&&!breakHandled) throw new Error('CN enemy break has no matching active listener');
  };
  const assertComplete=()=>{
  for(const [owner,activations] of activationsByActor) for(const activation of activations) {
    if((catalog.gradeSkills??[]).some(p=>p.skillEntryId===activation.skillEntryId&&p.level===activation.level&&p.initialEffects)&&
        !initialized.has(`${owner}|${activation.skillEntryId}`)) throw new Error('CN equipment passive requires explicit skill-initialization');
  }
  for(const key of receipts.keys()) if(!consumedReceipts.has(key)&&
      !events.some(e=>e.receivedHitKey===key&&skippedActions.has(e.sourceActionId)))
    throw new Error('CN received hit record has no AfterReceiveDamage event');
  if([...triggerState.values()].some(state=>state.completed&&!state.reset))
    throw new Error('CN completed finite trigger requires an explicit native trigger-reset record');
  for(const [owner,activations] of activationsByActor) for(const a of activations) {
    const profile=(a.skillEntryId==null?catalog.sets:(catalog.gradeSkills??[])).find(p=>p.skillId===a.skillId&&
      (a.skillEntryId==null||(p.skillEntryId===a.skillEntryId&&p.level===a.level)));
    for(const r of profile?.rules??[]) if(r.triggerKind==='timer-attempt'&&!triggerState.get(`${owner}|${r.source.assetPath}|${r.source.localId}`)?.attempts)
      throw new Error('CN equipment timer requires explicit native timer-attempt stream');
  }
  };
  return {commands,journal,packets:generatedPackets,assertComplete,dispatch(event) {
    const start={commands:commands.length,packets:generatedPackets.length,journal:journal.length};
    events.push(event);execute(event);
    return {commands:commands.slice(start.commands),packets:generatedPackets.slice(start.packets),journal:journal.slice(start.journal)};
  }};
}

export function compileCnEquipmentEvents(options) {
  if(!Array.isArray(options.events))throw new Error('explicit CN equipment native event stream required');
  const runtime=createCnEquipmentEventRuntime(options);
  for(const event of [...options.events].sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath)))runtime.dispatch(event);
  runtime.assertComplete();
  return {commands:runtime.commands,journal:runtime.journal,packets:runtime.packets};
}
