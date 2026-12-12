import {bindCnSkillDamagePacket} from './cnSkillLevels';
import {createCnTargetElementState,projectCnTargetPresentationSource} from './cnTargetElementState';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {bindCnPetDamagePacket,resolveCnPetOutput} from './cnPetCommandRuntime';
import {bindCnOwnedElementLevelParameters,resolveCnPetElementLevelParameters} from './cnSpRecovery';
import {acceptsCnBulletElementRecipient} from './cnBulletReferenceBinding';

export function isCnAutonomousItemOutput(output,skillBindings){
  const id=output.summonedItemInstanceId??output.sourceIdentity?.summonedItemInstanceId;
  const instance=id?skillBindings?.instanceOwnedById?.[id]:null;
  const skillId=output.skillId??output.sourceIdentity?.skillId;
  return output.actionId===null&&instance?.actorId===output.actorId&&
    (instance.origin?.kind==='source-first-passive-startup'&&instance.skillIds.includes(skillId)||
      instance.origin?.kind==='source-pet-summon-behavior'&&instance.skillId===skillId);
}

// Lower admitted target injections to the existing three-value packet format.
// Admission, actor panels, recovery instance identities and clocks are supplied
// by the action executor; source ratios and resource coefficients are not.
export function compileCnTargetInjectionPackets({scenario,binding,skillBindings,resolveActorProperty}) {
  if(!binding) return {packets:[],unhandled:[]};
  const {objects,formulas,events,contextsByActor}=binding;
  if(binding.propertyTagSource!=null&&binding.propertyTagSource!=='element-types') throw new Error('CN property tag source policy unsupported');
  if(!Array.isArray(objects)||!Array.isArray(formulas)||!Array.isArray(events))
    throw new Error('CN target injections require source objects, formulas and admitted events');
  const nodes=new Map();
  for(const object of objects) {
    const key=`${object.source.assetPath}|${object.source.localId}`;
    if(nodes.has(key)) throw new Error('CN target injection source ambiguous');
    nodes.set(key,object);
  }
  const packets=[],unhandled=[],presentationJournal=[],seen=new Set(),petLevelsByCast=new Map();
  const targetState=createCnTargetElementState({scenario,binding:binding.elementState,objects,formulas,resolveActorProperty,
    bindElementParameters:({event,element})=>{
      const parameters=petLevelsByCast.get(event.nativePetCastId);
      if(!parameters||!element.data.fields.formulaParams)return {element};
      const {element:bound,...levelBinding}=bindCnOwnedElementLevelParameters({element,...parameters});
      return {element:bound,levelBinding};
    },
    breakSubscriptions:binding.targetBreakSubscriptions,onTimeElementEnd:({entry,event,reason})=>{
      if(reason==='entity-removed')return;
      const runtime=entry.timeRuntime;
      enqueueTimeChildren({...event,sourceSequencePath:[...event.sourceSequencePath,Number.MAX_SAFE_INTEGER,timerEndOrdinal++]},
        {origin:entry.origin,children:runtime.finishChildren,elementId:entry.elementId,effectName:entry.command.effectName,
        count:runtime.count??0,elapsedSeconds:runtime.elapsedSeconds??0,maximumCount:runtime.maximumCount,policy:runtime.policy},reason);
    },
    onFrozenEnd:({entry,event,reason})=>{
      if(reason==='entity-removed')return;
      const origin=entry.frozenOrigin;
      const controllerOrigin={timeMs:origin.timeMs,sourceSequencePath:origin.sourceSequencePath,
        ...(origin.nativePetBulletInstanceId?{nativePetBulletInstanceId:origin.nativePetBulletInstanceId,
          nativePetProjectileRequestId:origin.nativePetProjectileRequestId,projectileOriginTimeMs:origin.projectileOriginTimeMs}:{})};
      for(const [index,element] of entry.frozenChildren.entries()){
        const sourceSequencePath=[...event.sourceSequencePath,Number.MAX_SAFE_INTEGER,controlEndOrdinal,index];
        const child={...origin,id:`${entry.command.id}:release:${index}`,timeMs:event.timeMs,battleTimeSeconds:event.timeMs/1000,
          sourceSequencePath,sourceAdmissions:undefined,nativePetBulletInstanceId:undefined,nativePetProjectileRequestId:undefined,
          projectileOriginTimeMs:undefined,sourceControlRelease:{controlEventId:entry.command.id,elementId:entry.elementId,
            controllerOrigin,reason}};
        const ref={sourceKey:`${element.source.assetPath}|${element.source.localId}`,type:element.source.type,
          elementId:element.data.fields.elementConfigId,resolved:true};
        enqueue({event:child,ref,index:0,timeMs:event.timeMs,sourceSequencePath:[...sourceSequencePath,0]});
      }
      controlEndOrdinal++;
    }});
  if(binding.targetBreakSubscriptions?.length&&!targetState)throw new Error('敌方击破订阅需要当前目标状态');
  const accepted=[];
  for(const event of events) {
    const actor=scenario.actors.find(a=>a.id===event.actorId),context=contextsByActor?.[event.actorId];
    const damageTarget=event.nativeDamageProperty?.targetId!=null;
    if(damageTarget&&(event.nativeDamageProperty.eventType!==2||event.nativeDamageProperty.ownerActorId!==event.actorId||
        event.targetId!==scenario.enemy.id||event.targetId!==event.nativeDamageProperty.targetId||
        event.causedByHitKey!==event.nativeDamageProperty.hitKey||!targetState||event.targetElements?.length!==1||
        event.targetElements[0].type!=='ConfigTChangePropertyElementParams'))
      throw new Error('敌方属性请求与本次实际伤后回执不一致');
    const attacker=damageTarget?{...event,skillId:event.nativeDamageProperty.damageSkillId}:event;
    const pet=resolveCnTargetInjectionPetOutput(event,binding.nativePetCommands);
    const autonomous=isCnAutonomousItemOutput(attacker,skillBindings)||pet;
    if(event.sourceTimeTrigger?.controllerOrigin||event.sourceTimeTrigger?.dotSnapshot||
        !event.id||seen.has(event.id)||!actor||`hero:${actor.characterId}`!==
        (skillBindings?.catalog?.ownerKeysByActorId?.[actor.id]??skillBindings?.catalog?.ownerKey)||
        !autonomous&&!scenario.actions.some(a=>a.id===event.actionId&&a.actorId===event.actorId)||
        !Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
        !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||
        !event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||typeof event.targetAdmitted!=='boolean')
      throw new Error(`CN target injection requires owned actor and ordered admission: ${JSON.stringify({id:event.id,actorId:event.actorId,
        actionId:event.actionId,timeMs:event.timeMs,duplicate:seen.has(event.id),autonomous,ownedActor:!!actor,
        ownedAction:scenario.actions.some(action=>action.id===event.actionId&&action.actorId===event.actorId),admitted:event.targetAdmitted})}`);
    seen.add(event.id);
    if(!event.targetAdmitted) continue;
    if(!context||!Array.isArray(event.targetElements)) throw new Error('CN target injection combat context missing');
    if(pet&&!petLevelsByCast.has(pet.cast.id))petLevelsByCast.set(pet.cast.id,resolveCnPetElementLevelParameters(pet));
    accepted.push(event);
  }
  // A state event can occur between two target elements of one authored
  // injection. Flatten them on the same source-order axis before replay.
  const ordered=accepted.flatMap(event=>event.targetElements.map((ref,index)=>({event,ref,index,timeMs:event.timeMs,
    sourceSequencePath:[...event.sourceSequencePath,index]})));
  for(const event of binding.sourceEvents??[]){
    if(!targetState||event.eventType!==27||event.targetId!==scenario.enemy.id||!Number.isSafeInteger(event.timeMs)||
        event.timeMs<0||event.timeMs>scenario.time.durationMs||!Array.isArray(event.sourceSequencePath))
      throw new Error('目标原生事件需要当前目标、实际时点和来源顺序');
    ordered.push({kind:'source-event',event,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
  }
  const compare=(a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath);
  if(targetState)ordered.sort(compare);
  let cursor=0,timerOrdinal=0,timerEndOrdinal=0,controlEndOrdinal=0;
  const enqueue=item=>{let at=cursor+1;while(at<ordered.length&&compare(ordered[at],item)<=0)at++;ordered.splice(at,0,item);};
  const scheduleTime=(timer,previousTimeMs)=>{
    const clock=binding.elementState.updateClock,timeMs=(Math.floor(previousTimeMs/clock.stepMs)+1)*clock.stepMs;
    if(timeMs>scenario.time.durationMs)return;
    const order=clock.entityOrderIndex??scenario.actors.length;
    const sourceSequencePath=[timeMs/clock.stepMs,4,order,0,timer.order];
    enqueue({kind:'target-time-update',timer,event:{timeMs,previousTimeMs,sourceSequencePath},timeMs,sourceSequencePath});
  };
  const scheduleExpiry=expiry=>{
    if(expiry.timeMs>scenario.time.durationMs)return;
    const sourceSequencePath=[...expiry.sourceSequencePath,Number.MAX_SAFE_INTEGER];
    enqueue({kind:'target-time-expiry',timeMs:expiry.timeMs,sourceSequencePath});
  };
  const startTime=(timer,timeMs)=>{
    scheduleTime({...timer,order:timerOrdinal++},timeMs);
    for(const expiry of timer.scheduledExpirations??[])scheduleExpiry(expiry);
  };
  const enqueueTimeChildren=(position,result,endReason)=>{
    const controllerOrigin={timeMs:result.origin.timeMs,sourceSequencePath:result.origin.sourceSequencePath};
    for(const [index,child]of (result.children??[]).entries()){
      const element=child.element,sourceKey=`${element.source.assetPath}|${element.source.localId}`;
      const step=endReason?'finish':`time:${result.count}`;
      const event={...result.origin,id:`${result.origin.id}:${step}:child:${index}`,
        timeMs:position.timeMs,battleTimeSeconds:position.timeMs/1000,sourceSequencePath:[...position.sourceSequencePath,index],
        sourceAdmissions:undefined,sourceListenerId:result.origin.id,triggerElementId:result.elementId,
        sourceTimeTrigger:{elementId:result.elementId,count:result.count,elapsedSeconds:result.elapsedSeconds,
          effectName:result.effectName,maximumCount:result.maximumCount,controllerOrigin,
          policy:result.policy,...(result.dotSnapshot?{dotSnapshot:result.dotSnapshot}:{}),...(endReason?{endReason}:{})}};
      const ref={sourceKey,type:element.source.type,elementId:element.data.fields.elementConfigId,resolved:true};
      enqueue({event,ref,index:0,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,0]});
    }
  };
  for(;cursor<ordered.length;cursor++){
    const item=ordered[cursor];
    if(item.kind==='target-time-expiry'){targetState.advance(item);continue;}
    if(item.kind==='target-time-complete'){targetState.finishTime(item.timer,item.event);continue;}
    if(item.kind==='target-time-update'){
      const result=targetState.updateTime(item.timer,item.event);
      if(result.children?.length)enqueueTimeChildren(item,result);
      if(result.terminalChildren?.length)enqueueTimeChildren({...item,sourceSequencePath:[...item.sourceSequencePath,1]},
        {...result,children:result.terminalChildren},'source-lifetime');
      if(result.finished){
        const clock=binding.elementState.updateClock,order=clock.entityOrderIndex??scenario.actors.length;
        const event={id:`${result.origin.id}:timer-free`,timeMs:item.timeMs,
          sourceSequencePath:[item.timeMs/clock.stepMs,4,order,1,item.timer.order]};
        enqueue({kind:'target-time-complete',timer:item.timer,event,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath});
      }
      if(result.active)scheduleTime(item.timer,item.timeMs);
      continue;
    }
    if(item.kind==='source-event'){targetState.dispatch(item.event);continue;}
    const {event,ref,index}=item,context=contextsByActor[event.actorId];
      const object=nodes.get(ref.sourceKey),f=object?.data?.fields;
      if(!ref.resolved||!object||ref.elementId!==f.elementConfigId||ref.type!==object.source.type)
        throw new Error('CN target element reference mismatch');
      if(event.nativePetMixedContact&&!acceptsCnBulletElementRecipient(object,'enemy')){
        targetState?.journal.push({kind:'bullet-element-recipient-filter',eventId:event.id,elementId:ref.elementId,
          nativePetCastId:event.nativePetCastId,bulletInstanceId:event.bulletInstanceId,actorId:event.actorId,
          timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,index],targetEntityId:scenario.enemy.id,targetKind:'enemy'});
        continue;
      }
      const dot=event.sourceTimeTrigger?.dotSnapshot&&object.source.type==='ConfigTDotDamageElementParams';
      if(object.source.type!=='ConfigTDamageElementParams'&&!dot) {
        if(object.source.type==='ConfigTFreezeFrameElementParams'&&event.clockHandledFreezeSources?.includes(ref.sourceKey)) continue;
        if(targetState){
          const applied=targetState.inject({...event,id:`${event.id}:element:${index}`,elementIndex:index,
            sourceSequencePath:[...event.sourceSequencePath,index]},object);
          if(applied.timeTrigger)startTime(applied.timeTrigger,event.timeMs);
          for(const timer of applied.timeTriggers??[])startTime(timer,event.timeMs);
          for(const expiry of applied.scheduledExpirations??[])scheduleExpiry(expiry);
          continue;
        }
        const presentation=projectCnTargetPresentationSource({...event,id:`${event.id}:element:${index}`,
          sourceSequencePath:[...event.sourceSequencePath,index]},object);
        if(presentation){presentationJournal.push(presentation);continue;}
        unhandled.push({eventId:event.id,index,sourceKey:ref.sourceKey,type:object.source.type});continue;
      }
      const terminalDot=dot&&event.sourceTimeTrigger.endReason!=null;
      const fp=f.formulaParams?.fields,formulaId=terminalDot?f.endDamageFunctionId:fp?.function_2;
      const programs=formulas.filter(p=>p.id===formulaId);
      // EDamageType 6 takes GetOutputRealDamage; keep its separate existing
      // formula/HP path rather than applying ordinary defense/crit buckets.
      const real=f.damageType?.rawValue===6;
      const zero=f.damageType?.rawValue===12&&event.sourceControlRelease&&f.recoverSP===0&&f.petRecoverSP===0&&
        f.knockBackParams?.fields?.active===false&&f.isLasting===false&&f.useCountermeasures===false;
      const fixedPetExtra=event.nativeFixedPetPassive&&event.causedByHitKey&&f.damageType?.rawValue===9;
      if(![1,2,3,4,6].includes(f.damageType?.rawValue)&&!([0,7].includes(f.damageType?.rawValue)&&event.sourceTimeTrigger)&&!dot&&!zero&&!fixedPetExtra||
          f.snapshot!==Boolean(dot)||f.minimunHpValue!==0||
          !targetState&&fp?.function_1!==1||programs.length!==1)
        throw new Error('CN target damage source mode or condition is not supported');
      if(['formulaParameters','nativeFormula','baseDamage','attackRatioBasisPoints','useNativeSkillLevel','mode']
          .some(k=>context.damage?.[k]!=null)) throw new Error('CN target source formula cannot be overridden by actor context');
      let sourceTags;
      if(binding.propertyTagSource==='element-types') {
        if(context.damage?.propertyTags!=null||!Array.isArray(f.types)||!f.types.every(t=>Number.isSafeInteger(t)&&t>=0))
          throw new Error('CN source property tags require native types without manual tags');
        sourceTags=[...f.types];
      }
      let elementProperties;
      if(binding.damagePropertySource==='native-element-type'){
        const type=f.damageElementalType?.rawValue;
        if(!Number.isSafeInteger(type)||type<0||type>9||!Number.isSafeInteger(f.elementCalFactor))
          throw new Error('CN source elemental properties require the native element type and factor');
        if(['elementPropertyId','elementDownPropertyId','elementCalFactor'].some(key=>context.damage?.[key]!=null))
          throw new Error('CN native element properties cannot mix manual property mappings');
        // Current CombatNumericalCalculationEnv initializes the two bases;
        // the shared current GetOutputDamage adds damageElementalType to each.
        elementProperties={elementPropertyId:51+type,elementDownPropertyId:61+type,elementCalFactor:f.elementCalFactor};
      }
      const summon=skillBindings?.instanceOwnedById?.[event.summonedItemInstanceId];
      const petOrigin=summon?.origin?.kind==='source-pet-summon-behavior'?summon.origin:null;
      if(petOrigin&&(f.damageSourceType?.rawValue!==0||f.recoverSP!==0||f.petRecoverSP!==0||real||zero))
        throw new Error('奇波召唤物需要已绑定的普通自身伤害和零回能来源');
      let packet={hitKey:`${event.id}:damage:${index}`,actorId:event.actorId,actionId:event.actionId,
        sourceDamageEventsEnabled:f.ignoreDamageEvent===false,
        targetId:scenario.enemy.id,timeMs:event.timeMs,sourceSequencePath:[...event.sourceSequencePath,index],
        sourceIdentity:{asset:object.source.assetPath,localId:object.source.localId,skillId:event.skillId,
          ...(event.nativeFixedPetPassive?{nativeFixedPetPassive:event.nativeFixedPetPassive,causedByHitKey:event.causedByHitKey}:{}),
          ...(event.sourceTimeTrigger?{sourceTimeTrigger:event.sourceTimeTrigger}:{}),
          ...(event.sourceControlRelease?{sourceControlRelease:event.sourceControlRelease}:{}),
          ...(event.sourceListenerId?{sourceListenerId:event.sourceListenerId,triggerElementId:event.triggerElementId,
            causedByHitKey:event.causedByHitKey,acquisitionActionId:event.acquisitionActionId}:{}),
          ...(event.independentInstanceId?{independentInstanceId:event.independentInstanceId}:{}),
          ...(event.summonedItemInstanceId?{summonedItemInstanceId:event.summonedItemInstanceId}:{}),
          ...(petOrigin?{nativePetCastId:petOrigin.nativePetCastId,elementConfigId:f.elementConfigId,
            executionEntityId:event.summonedItemInstanceId,attackerEntityId:petOrigin.nativePetInstanceId,
            sourceEntityId:petOrigin.nativePetInstanceId}:{}),
          ...(event.nativePetInstanceId?{nativePetInstanceId:event.nativePetInstanceId,nativePetCastId:event.nativePetCastId,elementConfigId:f.elementConfigId,
             ...(event.nativePetCommandId?{nativePetCommandId:event.nativePetCommandId}:{}),
             ...(event.nativePetResponseId?{nativePetResponseId:event.nativePetResponseId,heroSourceActionId:event.heroSourceActionId}:{}),
             ...(event.nativePetBulletInstanceId?{nativePetBulletInstanceId:event.nativePetBulletInstanceId,
               nativePetProjectileRequestId:event.nativePetProjectileRequestId,projectileOriginTimeMs:event.projectileOriginTimeMs}:{}),
            executionEntityId:event.executionEntityId,
            attackerEntityId:event.selfEntityId,sourceEntityId:event.sourceEntityId}:{}),
          ...(event.nativeEnemyInstanceId?{nativeEnemyInstanceId:event.nativeEnemyInstanceId,executionEntityId:event.nativeEnemyInstanceId,
            nativeEnemyCastId:event.nativeEnemyCastId,attackerEntityId:event.selfEntityId,sourceEntityId:event.sourceEntityId,
            ...(event.projectileOriginTimeMs!=null?{projectileOriginTimeMs:event.projectileOriginTimeMs,
              projectileOriginSequencePath:event.projectileOriginSequencePath,rootBulletInstanceId:event.rootBulletInstanceId}:{}),
            ...(event.nativeEnemyPropertyReference?{nativeEnemyPropertyReference:{...event.nativeEnemyPropertyReference,
              sourceSequencePath:[...event.sourceSequencePath,index]}}:{})}:{}),
          ...(event.nativePassiveCastId?{nativePassiveCastId:event.nativePassiveCastId,triggerSourceActorId:event.triggerSourceActorId,
            causedByHitKey:event.causedByHitKey}:{}),
          ...(sourceTags?{propertyTagSource:'element-types'}:{})},
        damage:{...context.damage,...elementProperties,...(sourceTags?{propertyTags:sourceTags}:{}),
          ...(event.nativePetInstanceId&&(event.sourceTimeTrigger?.controllerOrigin||fixedPetExtra)?{armerPenetration:f.armerPenetration}:{}),
          ...(event.nativeFixedPetPassive&&f.mercy===true?{mercy:true}:{}),
          ...(Number.isInteger(f.damageElementalType?.rawValue)?{elementType:f.damageElementalType.rawValue}:{}),
          mode:zero?'zero':real?'real':'normal',
          ...(real||zero?{critical:false,criticalPolicy:'non-critical-reference',criticalStatsSource:undefined,masterySource:undefined}:{}),
          damageType:f.damageType.rawValue,nativeFormula:programs[0],useNativeSkillLevel:true},
        ...(!zero?{weakness:{...context.weakness,weakBreakDamageRate:f.weakBreakDamageRate,...(f.useOneBreak===true?{useOneBreak:true}:{})},
          energy:{...context.energy,mode:'hit',recoverSp:f.recoverSP,
           ...(f.petRecoverSP==null?{}:{petRecoverSp:f.petRecoverSP}),nativeRecovery:{
          id:event.recoveryIdsBySource?.[ref.sourceKey],battleTimeSeconds:event.battleTimeSeconds,
          intervalMs:f.recoverInterval,lockGetTimerSeconds:context.lockGetTimerSeconds}}}:{})};
      const pet=resolveCnTargetInjectionPetOutput(event,binding.nativePetCommands);
      packet=pet?bindCnPetDamagePacket({packet,execution:pet,sourceKey:ref.sourceKey,element:object}):bindCnSkillDamagePacket(packet,skillBindings);
      if(terminalDot)packet={...packet,damage:{...packet.damage,formulaParameters:[...f.endDamageFunctionParams]}};
      if(petOrigin||event.nativeFixedPetPassive){
        if(event.nativeFixedPetPassive&&!zero&&(f.recoverSP!==0||(f.petRecoverSP??0)!==0))
          throw new Error('固定奇波被动伤害夹带未经绑定的回能');
        delete packet.energy;
      }
      if(!terminalDot&&packet.damage.formulaParameters[6]!==10000) throw new Error('CN target damage probability requires native random binding');
      if(targetState&&!dot){
        const admission=targetState.admit({...event,id:packet.hitKey,elementIndex:index,sourceSequencePath:packet.sourceSequencePath},object,packet.damage.formulaParameters);
        if(!admission.admitted){
          targetState.rejectedDamageHits.push({hitKey:packet.hitKey,actorId:packet.actorId,actionId:packet.actionId,
            timeMs:packet.timeMs,sourceSequencePath:packet.sourceSequencePath,elementId:ref.elementId,reason:'source-element-admission-rejected'});
          continue;
        }
      }
      // Already bound once above; registration must not rebind a resolved packet.
      packet.damage.useNativeSkillLevel=false;
      packets.push(packet);
      if(event.sourceTimeTrigger)targetState.journal.push({kind:'target-time-damage-packet',id:packet.hitKey,hitKey:packet.hitKey,
        actorId:packet.actorId,actionId:packet.actionId,timeMs:packet.timeMs,sourceSequencePath:packet.sourceSequencePath,
        triggerElementId:event.sourceTimeTrigger.elementId,elementId:ref.elementId,
        effectName:event.sourceTimeTrigger.effectName,count:event.sourceTimeTrigger.count,maximumCount:event.sourceTimeTrigger.maximumCount,
        elapsedSeconds:event.sourceTimeTrigger.elapsedSeconds,skillId:packet.sourceIdentity.skillId,
        skillLevel:packet.sourceIdentity.skillLevel,levelSourceSkillId:packet.sourceIdentity.levelSourceSkillId,
        sourceKey:ref.sourceKey,sourceListenerId:event.sourceListenerId,policy:event.sourceTimeTrigger.policy,
        ...(event.nativeFixedPetPassive?{nativePetInstanceId:event.nativePetInstanceId,nativePetCastId:event.nativePetCastId,
          slot:event.nativeFixedPetPassive.slot,causedByHitKey:event.nativeFixedPetPassive.causeHitKey,
          nativePetStopEventId:event.nativeFixedPetPassive.causeStopId}:{}),
        ...(event.sourceTimeTrigger.endReason?{endReason:event.sourceTimeTrigger.endReason}:{}),
        ...(event.sourceTimeTrigger.dotSnapshot?{dotSnapshot:event.sourceTimeTrigger.dotSnapshot}:{})});
  }
  targetState?.finish();
  return {packets,unhandled:[...unhandled,...(targetState?.pending??[])],journal:[...presentationJournal,...(targetState?.journal??[])],
    ...(targetState?{commands:targetState.commands,rejectedDamageHits:targetState.rejectedDamageHits,
      readElementCountAt:targetState.readElementCountAt}: {})};
}
export function resolveCnTargetInjectionPetOutput(output,petCommands){
  const identity=output.sourceIdentity??output,passive=identity.nativeFixedPetPassive;
  if(!passive)return resolveCnPetOutput(output,petCommands);
  const origin=passive.listenerOrigin,cast=petCommands?.casts.get(identity.nativePetCastId);
  if(!cast?.passive||cast.skillId!==passive.skillId||cast.slot!==passive.slot||
      !passive.causeHitKey&&!petCommands.stops.some(stop=>stop.id===passive.causeStopId&&
        stop.nativePetCastId===passive.causeStopCastId&&stop.eventEntityId===identity.nativePetInstanceId)||
      !Number.isSafeInteger(origin?.timeMs)||!Array.isArray(origin.sourceSequencePath)||
      output.timeMs<origin.timeMs||output.timeMs===origin.timeMs&&
        compareSourceSequencePaths(output.sourceSequencePath,origin.sourceSequencePath)<=0)
    throw new Error('固定奇波被动输出缺少有序监听来源');
  return resolveCnPetOutput({...output,timeMs:origin.timeMs,sourceSequencePath:origin.sourceSequencePath,
    sourceListenerOrigin:undefined,nativePetDamage:undefined,
    sourceIdentity:{...identity,sourceTimeTrigger:undefined,sourceControlRelease:undefined}},petCommands);
}
