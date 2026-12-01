import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {createCnEquipmentEventRuntime} from './cnEquipmentEvents';
import {matchesCnPlanningSourceMetadata} from '../../data/cnPlanningSourceData';
import {CN_CONTROLLED_HERO_ACTION_POLICY} from './cnPlayerSwitchState';
import {resolveCnNativeSkillInfo} from './cnSkillLevels';
import {resolveCnHeroFieldExitEvents} from './cnPlayerSwitchExit';
import {resolveCnActorAfterSkillEvents} from './cnBeforeSkillTriggers';

export const CN_CONSTANT_BEFORE_DAMAGE_PLAN_FALLBACK='CN_CONSTANT_BEFORE_DAMAGE_PLAN_FALLBACK';
export const CN_PRELOADED_OWNER_PROPERTY_POLICY='source-preloaded-owner-property-reference';
export const CN_AFTER_DAMAGE_OWNED_BUFF_POLICY='source-self-owned-buff-after-damage-reference';
export const cnLoadoutElementKey=ref=>`${ref.assetPath}|${ref.localId}`;
const triggerProgramPolicies={
  nativeInitialProperties:[CN_PRELOADED_OWNER_PROPERTY_POLICY],
  nativeFixedSceneEffects:['source-fixed-boss-effect-graph-reference'],
  nativeSkillProperties:['source-skill-property-graph-reference'],
  nativeAfterHealEffects:['source-after-heal-effect-graph-reference'],
  nativeSwitchProperties:['source-switch-enter-property-graph-reference'],
  nativeCriticalProperties:['source-before-critical-property-reference'],
  nativeBeforeSkillEffects:['source-before-skill-party-effects-reference','source-before-skill-self-property-reference','source-before-skill-shared-shield-reference'],
  nativeAfterSkillEffects:['source-after-skill-party-effects-reference'],
  nativeAfterGetEffects:['source-after-element-get-sp-reference','source-after-element-get-property-reference'],
  nativeTimedDamage:['source-timed-owner-damage-window-reference'],
  nativeTimedTargetBreak:['source-owner-time-loop-target-break-reference'],
  nativeTimedProperty:['source-timed-owner-property-reference'],
  nativeAcquisitionEffects:['source-owner-acquisition-property-reference'],
  nativeMarkerEffects:['source-owner-marker-consumption-reference'],
  nativeDamageChainEffects:['source-owner-damage-chain-reference'],
  nativeOnDefeatEffects:['source-owner-settled-defeat-heal-reference'],
  nativeFixedBattleEffects:['source-fixed-battle-owner-property-reference'],
  nativeOwnedBuff:['source-self-owned-buff-before-skill-reference',CN_AFTER_DAMAGE_OWNED_BUFF_POLICY],
  nativeDamageProperties:['source-owner-damage-property-graph-reference'],
};
const nonNativeCompatibility=new Set(['nativeInitialProperties','nativeSkillProperties','nativeDamageProperties','nativeCriticalProperties']);

// Source roots own registration. An activation can contribute several
// independent programs, but neither a second program nor the compatibility
// dispatcher may subscribe another copy of a covered listener.
export function resolveCnNativeLoadoutTriggerPlan(profile,damageTargetState,{nativeLayerActive=true,hasCompanion=false}={}){
  const life=damageTargetState?.battleLifecycleReference;
  const targetReady=life?.policy==='fixed-target-living-source-battle-reference'&&life.battleActive===true&&life.targetId===damageTargetState.targetId;
  const roots=[],covered=new Set(),claimedRoots=new Set();
  const ordinal=new Map((profile.initialElementSources??[]).map((ref,index)=>[cnLoadoutElementKey(ref),index]));
  let programs=0,numbered=false;
  for(const [field,policies] of Object.entries(triggerProgramPolicies)){
    const program=profile[field];
    if(!policies.includes(program?.policy)||!nativeLayerActive&&
        (nonNativeCompatibility.has(field)||program.policy===CN_AFTER_DAMAGE_OWNED_BUFF_POLICY)||
        (field==='nativeDamageProperties'&&program.requiresTargetState||
          field==='nativeSkillProperties'&&program.requiresBattleLifecycle)&&!targetReady)continue;
    programs++;
    numbered||=Array.isArray(program.rootSources);
    const companionRoots=hasCompanion&&field==='nativeFixedSceneEffects'?
      program.excluded.filter(row=>row.reason==='pet-effects-without-receiver').map(row=>row.source):[];
    for(const ref of [...(program.rootSources??[program.rootSource]),...companionRoots]){
      const key=cnLoadoutElementKey(ref);
      if(claimedRoots.has(key)||!ordinal.has(key))
        throw new Error('原生装配根必须唯一对应同一控制的实际注入');
      claimedRoots.add(key);
      roots.push({ref,program});
    }
    for(const ref of program.elementSources)covered.add(cnLoadoutElementKey(ref));
  }
  roots.sort((a,b)=>ordinal.get(cnLoadoutElementKey(a.ref))-ordinal.get(cnLoadoutElementKey(b.ref)));
  return {roots,covered,numbered:numbered||programs>1};
}
export function annotateCnNativeLoadoutEffect(command,sourceEvent){
  const a=sourceEvent?.loadoutActivation;if(!a)return command;
  const f=sourceEvent.element?.data.fields,p=a.profile,program=sourceEvent.loadoutProgram;
  const timedProperty=(p.nativeTimedProperty||p.nativeFixedBattleEffects)&&sourceEvent.kind==='property'&&sourceEvent.sourceTimeTrigger;
  const timedCompanion=sourceEvent.sourceTimeTrigger?.policy==='source-companion-time-loop-property-reference';
  const timedDamage=p.nativeTimedDamage&&sourceEvent.causedByHitKey;
  const acquisition=p.nativeAcquisitionEffects&&sourceEvent.kind==='property'&&sourceEvent.nativeAcquisition;
  const marker=p.nativeMarkerEffects&&sourceEvent.kind==='property'&&sourceEvent.nativeMarkerEvent;
  const damageChain=p.nativeDamageChainEffects&&sourceEvent.kind==='property'&&sourceEvent.nativeDamageChainEvent;
  return {...command,tags:[...(command.tags??[]),...(sourceEvent.element?.source.type==='ConfigTTriggerElementParams'?[]:['cn-equipment'])],
    effectName:a.displayName??command.effectName,
    sourceIdentity:{...command.sourceIdentity,skillId:a.skillId,skillEntryId:a.skillEntryId,skillLevel:a.level,
      ...(a.setId==null?{}:{setId:a.setId}),
      ...(p.nativeAccumulatedConsume||timedDamage||timedProperty||timedCompanion||acquisition||marker||damageChain||sourceEvent.kind==='property'&&
        (p.nativeBeforeDamageProperty?.policy==='source-before-damage-party-property-reference'||
          p.nativeBeforeSkillEffects?.policy==='source-before-skill-self-property-reference'||p.nativeSkillProperties||p.nativeAfterHealEffects||
          p.nativeSwitchProperties||p.nativeFixedSceneEffects||sourceEvent.nativeLoadoutElementGet||sourceEvent.nativeDamageProperty||
          program?.policy===CN_PRELOADED_OWNER_PROPERTY_POLICY)?{elementConfigId:f.elementConfigId}:{}),
        nativeLoadoutPolicy:sourceEvent.nativeDamageProperty?.policy??program?.policy??(timedProperty?p.nativeTimedProperty?.policy:undefined)??p.nativeFixedSceneEffects?.policy??p.nativeSkillProperties?.policy??p.nativeAfterHealEffects?.policy??p.nativeSwitchProperties?.policy??p.nativeBeforeSkillEffects?.policy??p.nativeAfterSkillEffects?.policy??p.nativeOwnedBuff?.policy??
         p.nativeAfterGetEffects?.policy??p.nativeCriticalProperties?.policy??p.nativeAfterDamageProperty?.policy??p.nativeBeforeDamageProperty?.policy??p.nativeAccumulatedConsume?.policy??
        p.nativeTimedDamage?.policy??p.nativeTimedTargetBreak?.policy??p.nativeTimedProperty?.policy??(timedProperty?p.nativeFixedBattleEffects?.policy:undefined)??(acquisition?p.nativeAcquisitionEffects.policy:
          marker?p.nativeMarkerEffects.policy:damageChain?p.nativeDamageChainEffects.policy:undefined),
      nativeSourceClearFlags:f?.clearType?.rawValue,
      ...(program?.policy===CN_PRELOADED_OWNER_PROPERTY_POLICY&&p.sourceLifetimeReference?
        {sourceClearPolicy:p.sourceLifetimeReference.policy}:{}),
      ...(sourceEvent.causedByConsumptionId?{causedByConsumptionId:sourceEvent.causedByConsumptionId,
        consumingActorId:sourceEvent.consumingActorId,consumingActionId:sourceEvent.consumingActionId}:{}),
      ...(sourceEvent.nativeAfterDamagePropertyEventId?{nativeAfterDamagePropertyEventId:sourceEvent.nativeAfterDamagePropertyEventId,
        causedByHitKey:sourceEvent.causedByHitKey}:{}),
      ...(sourceEvent.nativeAfterDamageOwnedBuffEventId?{nativeAfterDamageOwnedBuffEventId:sourceEvent.nativeAfterDamageOwnedBuffEventId,
        causedByHitKey:sourceEvent.causedByHitKey}:{}),
      ...(sourceEvent.nativeBeforeDamagePropertyEventId?{nativeBeforeDamagePropertyEventId:sourceEvent.nativeBeforeDamagePropertyEventId,
        causedByHitKey:sourceEvent.causedByHitKey}:{}),
      ...(sourceEvent.nativeBeforeSkillEffectsEventId?{nativeBeforeSkillEffectsEventId:sourceEvent.nativeBeforeSkillEffectsEventId}:{}),
      ...(sourceEvent.nativeAfterSkillEffectsEventId?{nativeAfterSkillEffectsEventId:sourceEvent.nativeAfterSkillEffectsEventId}:{}),
      ...(sourceEvent.nativeAfterHeal?{nativeAfterHealEventId:sourceEvent.nativeAfterHeal.id,
        causedByHitKey:sourceEvent.nativeAfterHeal.hitKey,healerEntityId:sourceEvent.nativeAfterHeal.healerEntityId,
        receiverEntityId:sourceEvent.nativeAfterHeal.targetEntityId}:{}),
      ...(sourceEvent.nativeSwitchEnter?{nativeSwitchEventId:sourceEvent.nativeSwitchEnter.id,
        switchRequestId:sourceEvent.nativeSwitchEnter.switchRequestId}:{}),
       ...(sourceEvent.nativeLoadoutElementGet?{nativeElementEventId:sourceEvent.nativeLoadoutElementGet.id,
         elementHolderEntityId:sourceEvent.nativeLoadoutElementGet.holderEntityId,
         elementSourceActorId:sourceEvent.nativeLoadoutElementGet.sourceActorId}:{}),
       ...(sourceEvent.nativeDamageProperty?{[sourceEvent.nativeDamageProperty.eventType===25?'nativeBeforeCriticalEventId':'nativeDamagePropertyEventId']:sourceEvent.nativeDamageProperty.id,
         causedByHitKey:sourceEvent.nativeDamageProperty.hitKey,calculationPhase:sourceEvent.nativeDamageProperty.calculationPhase,
         nativeDamageEffectTargetType:sourceEvent.nativeDamageProperty.effectTargetType}:{}),
      ...(sourceEvent.nativeTargetBreak?{nativeTargetBreakEventId:sourceEvent.nativeTargetBreak.id,
        causedByHitKey:sourceEvent.nativeTargetBreak.hitKey,targetBreakListenerId:sourceEvent.nativeTargetBreak.listenerId}:{}),
      ...(timedDamage?{causedByHitKey:sourceEvent.causedByHitKey}:{}),
      ...(timedDamage||timedProperty||timedCompanion?{timeTrigger:sourceEvent.sourceTimeTrigger,sourceListenerId:sourceEvent.sourceListenerId}:{}),
      ...(acquisition?{nativeAcquisition:acquisition,sourceListenerId:sourceEvent.sourceListenerId}:{}),
      ...(marker?{nativeMarkerEvent:marker,sourceListenerId:sourceEvent.sourceListenerId}:{}),
      ...(damageChain?{nativeDamageChainEvent:damageChain,sourceListenerId:sourceEvent.sourceListenerId}:{}),
      nativeDurationMs:f?.time===-1?null:f?.time,
      overrideRowIds:timedCompanion||p.nativeAccumulatedConsume||p.nativeTimedDamage||p.nativeTimedProperty||p.nativeAcquisitionEffects||p.nativeMarkerEffects||p.nativeDamageChainEffects||p.nativeFixedBattleEffects||
        program?.policy===CN_PRELOADED_OWNER_PROPERTY_POLICY?
        sourceEvent.levelBinding?.overrideRowIds??[]:p.overrides.map(r=>r.id)}};
}
const nativeOwnerSkillProfile=p=>!p.nativeSkillProperties&&(p.nativeOwnerQuerySources?.length>0||p.nativeAfterSkillProperty?.policy==='source-main-player-stop-property-reference')&&!p.initialEffects?.length&&p.rules?.length>0&&p.rules.every(r=>
  r.triggerKind==='event'&&r.eventType===6&&r.registrationTargetType===0&&r.counterLimit===-1&&r.effects.every(e=>!e.kind&&
    e.clearType===0&&e.modifiers?.length>0));
const skillTags=(catalog,id)=>{
  const result=catalog.skillTagsByControlId?.[id];
  if(!Array.isArray(result)||!result.every(Number.isSafeInteger))throw new Error(`CN loadout source skill tags missing: ${id}`);
  return result;
};
function annotateDispatch(result,event,binding){
  for(const row of result.journal)Object.assign(row,{timeMs:event.timeMs,actorId:event.ownerActorId,actionId:event.sourceActionId,
    eventType:event.eventType??null,sourceSequencePath:[...event.sourceSequencePath],sourcePolicy:binding.policy,
    calculationPhase:event.calculationPhase??null,hitKey:event.hitKey??null,switchRequestId:event.switchRequestId??null,
    ...(event.criticalOutcome!=null?{criticalOutcome:event.criticalOutcome}:{}),
    ...(event.damageSkillId!=null?{damageSkillId:event.damageSkillId,skillTags:[...event.skillTags]}:{})});
  if(event.eventType===6)for(const row of result.journal)Object.assign(row,{stoppedSkillId:event.skillId,
    ...(event.skillSlot!=null?{stoppedSkillSlot:event.skillSlot}:{}),skillTermination:event.termination,
    nativeSkillStopPolicy:event.sourcePolicy,skillTags:[...event.skillTags]});
}

// Source-only property callbacks execute inside the native element world so
// newly created Items/Enemies inherit their real current owner attributes.
export function createCnNativeLoadoutSkillStopRuntime({scenario,binding,journal=[],readOwnerElementCountAt}){
  const activations=new Map(scenario.actors.map(a=>[a.id,(a.cnCultivationAttributes?.loadout?.resolvedEffects??[])
    .filter(a=>nativeOwnerSkillProfile(a.profile))]).filter(([,rows])=>rows.length));
  if(!activations.size)return {observeSkillStop:()=>({commands:[]}),assertComplete:()=>{}};
  if(!binding?.catalog||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||!matchesCnPlanningSourceMetadata(binding.catalog))
    throw new Error('技能停止装配需要与原生世界相同的来源绑定');
  const nativeSkillEvents=new Map(),runtime=createCnEquipmentEventRuntime({scenario,catalog:binding.catalog,activationsByActor:activations,
    packets:new Map(),nativeSkillEvents,journal,readOwnerElementCountAt});
  return {observeSkillStop(source){
    if(!activations.has(source.actorId))return {commands:[]};
    const info=resolveCnNativeSkillInfo({skillId:source.skillId,skillTagsByControlId:binding.catalog.skillTagsByControlId});
    if(!info.hasSkillInfo)throw new Error('原生装配条件需要实际停止技能的SkillInfo');
    const event={...source,id:`cn-loadout:${source.id}`,ownerActorId:source.actorId,sourceActionId:source.actionId,
      sourcePolicy:'source-main-player-stop-reference',battleTimeSeconds:source.timeMs/1000,skillTags:info.skillTags,calculationPhase:'after-skill-stop'};
    nativeSkillEvents.set(event.id,event);const result=runtime.dispatch(event);annotateDispatch(result,event,binding);
    if(result.packets.length)throw new Error('原生装配条件不能在此派发资源包');
    for(const row of result.journal)row.nativeOwnerConditionEventId=event.id;
    return result;
  },assertComplete:runtime.assertComplete};
}

// Same trigger state machine as explicit event input. The adapter supplies
// executed source casts and native damage receipts, never UI action labels.
export function createCnAutomaticLoadoutRuntime({scenario,binding,catalog,packets,skippedActions=new Set(),journal=[],onCommands,onNativePropertyCommands,
  nativeLayerActive=false,damageTargetState,
  playerSwitchState=null,playerSwitchEvents=[],playerSwitchExits=null,mainSkillLifecycles,skillBindings,readTargetElementCountAt,readOwnerElementCountAt}) {
  const actors=scenario.actors.filter(a=>a.cnCultivationAttributes?.loadout?.resolvedEffects.length);
  if(!actors.length) {
    if(binding)throw new Error('CN automatic loadout has no resolved source effects');
    return {observesDamage:()=>false,advanceBefore:()=>{},beforeCritical:()=>false,beforeHp:()=>{},afterHp:()=>{},assertComplete:()=>{}};
  }
  const team=scenario.actors.length!==1;
  if(team&&(scenario.actors.length<2||scenario.actors.length>3||playerSwitchState?.actionPolicy!=='source-team-controlled-actions-reference')||
      binding?.policy!=='preloaded-source-declared-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      binding.initializedAtMs!==0||binding.clockPolicy!=='unscaled-reference'||
      !['source-actions-and-damage-output','source-actions-damage-and-player-switch'].includes(binding.eventSource)||
      binding.independentEventPolicy!=='source-owner-reference'||!matchesCnPlanningSourceMetadata(catalog)||catalog.sourceSnapshotId!==binding.sourceSnapshotId)
    throw new Error('CN automatic loadout requires its current source initialization, clock and owner reference');
  const activations=new Map(actors.map(a=>[a.id,a.cnCultivationAttributes.loadout.resolvedEffects.flatMap(activation=>{
    const {profile}=activation;
    if(nativeOwnerSkillProfile(profile))return [];
    if(!nativeLayerActive&&profile.nativeTimedProperty?.propertyLayerSources?.length)
      throw new Error('依赖技能叠层的计时属性需要原生元素结算层');
    const {covered}=resolveCnNativeLoadoutTriggerPlan(profile,damageTargetState,{nativeLayerActive});
    if(!covered.size)return [activation];
    const rules=profile.rules.filter(rule=>!covered.has(cnLoadoutElementKey(rule.source)));
    const initialEffects=profile.initialEffects?.filter(effect=>!covered.has(cnLoadoutElementKey(effect.source)));
    return rules.length||initialEffects?.length?[{...activation,profile:{...profile,rules,initialEffects}}]:[];
  })]).filter(([,rows])=>rows.length));
  const damageEventsByActor=new Map([...activations].map(([actorId,rows])=>[actorId,
    new Set(rows.flatMap(a=>(a.profile.rules??[]).map(r=>r.eventType)))]));
  const observesDamage=(actorId,eventType)=>damageEventsByActor.get(actorId)?.has(eventType)===true;
  if([...activations.values()].some(rows=>rows.some(a=>a.profile.rules?.some(r=>r.eventType===44))))
    throw new Error('治疗后装配效果需要完整的当前原生图');
  if([...activations.values()].some(rows=>rows.some(a=>a.profile.rules?.some(r=>r.eventType===10))))
    throw new Error('获取元素装配效果需要完整的当前原生图');
  if([...activations.values()].some(rows=>rows.some(({profile})=>profile.rules?.some(r=>r.eventType===34))))
    throw new Error('切入属性需要完整的当前原生图');
  const switching=binding.switchEventPolicy==='source-player-switch-lifecycle-reference';
  if(team&&!switching||switching&&(binding.eventSource!=='source-actions-damage-and-player-switch'||
      playerSwitchState?.actionPolicy!==(team?'source-team-controlled-actions-reference':CN_CONTROLLED_HERO_ACTION_POLICY)||!Array.isArray(playerSwitchEvents))||
      !switching&&(binding.eventSource!=='source-actions-and-damage-output'||binding.switchEventPolicy!=null||
        actors.some(a=>a.playerSwitchPolicy===CN_CONTROLLED_HERO_ACTION_POLICY)))
    throw new Error('CN loadout switch effects require the executed player-switch lifecycle');
  // SwitchEnter is executed by the native layer; only the other switch events
  // still used by compatibility rules are supplied here.
  const nativeEvents=switching?playerSwitchEvents.filter(event=>event.eventType!==34):[];
  const sourceClearOwners=new Set([...activations].filter(([,rows])=>rows.some(a=>a.profile.initialEffects?.some(e=>
    e.sourceClearPolicy==='source-owner-clear-flags-reference'&&(e.clearType&8)))).map(([id])=>id));
  if(sourceClearOwners.size&&switching&&playerSwitchState.requests.some(r=>r.accepted&&sourceClearOwners.has(r.sourceActorId))&&
      playerSwitchExits?.worldUpdatePhase!=='after-main-before-independent-reference')
    throw new Error('装配来源下场清理需要原Hero退出图，不能用切人35替代');
  const nativeFieldExitEvents=sourceClearOwners.size?resolveCnHeroFieldExitEvents({scenario,playerSwitchExits,stepMs:20})
    .filter(e=>sourceClearOwners.has(e.actorId)).map(e=>({...e,ownerActorId:e.actorId,sourceActionId:null,
      sourcePolicy:'source-hero-field-exit-reference'})):[];
  for(const event of nativeEvents) {
    const request=playerSwitchState.requests.find(r=>r.id===event.switchRequestId&&r.accepted);
    if(!request||event.timeMs!==request.timeMs||event.sourcePolicy!=='source-player-switch-lifecycle-reference'||
        ![15,34,35].includes(event.eventType)||
        (event.eventType===34?request.targetActorId:request.sourceActorId)!==event.ownerActorId)
      throw new Error('CN loadout switch event has no accepted owner switch');
  }
  const afterSkillOwners=new Set([...activations].filter(([,rows])=>rows.some(a=>a.profile.rules?.some(r=>r.eventType===6))).map(([id])=>id));
  if(afterSkillOwners.size&&!Array.isArray(mainSkillLifecycles))throw new Error('装配AfterSkill需要实际主技能停止回执');
  const nativeSkillEvents=new Map((afterSkillOwners.size?resolveCnActorAfterSkillEvents({scenario,lifecycles:mainSkillLifecycles,objects}):[])
    .filter(e=>afterSkillOwners.has(e.actorId)).map(source=>{
      const info=resolveCnNativeSkillInfo({skillId:source.skillId,skillTagsByControlId:catalog.skillTagsByControlId});
      if(!info.hasSkillInfo)throw new Error('装配AfterSkill需要停止技能的实际SkillInfo');
      const event={...source,id:`cn-loadout:${source.id}`,ownerActorId:source.actorId,sourceActionId:source.actionId,
        sourcePolicy:'source-main-player-stop-reference',battleTimeSeconds:source.timeMs/1000,skillTags:info.skillTags,
        calculationPhase:'after-skill-stop'};
      return [event.id,event];
    }));
  const queue=[],before=new Set(),after=new Set(),criticalSeen=new Set();
  let cursor=0;
  const dispatch=event=>{
    const result=runtime.dispatch(event);
    if(result.packets.length)throw new Error('CN automatic loadout resource packets require runtime insertion');
    annotateDispatch(result,event,binding);
    const nativeCommand=c=>c.sourceIdentity.nativeAfterDamagePropertyEventId||c.sourceIdentity.nativeAfterDamageOwnedBuffEventId||c.sourceIdentity.nativeBeforeDamagePropertyEventId;
    const native=result.commands.filter(nativeCommand),ordinary=result.commands.filter(c=>!nativeCommand(c));
    if(ordinary.length)onCommands(ordinary);
    if(native.length){if(typeof onNativePropertyCommands!=='function')throw new Error('伤害回调的来源Buff／属性需要原生队列，不能退回墙钟命令');onNativePropertyCommands(native);}
  };
  const tags=id=>skillTags(catalog,id);
  // Keep the old flat callback at its verified after-HP subphase until its
  // payload is migrated. Its hit, actor, element and SkillInfo now come from
  // the same actual receipt as native actor listeners.
  const legacyDamageEvent=receipt=>receipt?.eventType===2?{...receipt,sourceSequencePath:[...receipt.controlSourceSequencePath,2]}:receipt;
  const runtime=createCnEquipmentEventRuntime({scenario,catalog,packets,activationsByActor:activations,skippedActions,journal,
    nativeSwitchEvents:nativeEvents,nativeFieldExitEvents,nativeSkillEvents,skillBindings,readTargetElementCountAt,readOwnerElementCountAt});
  for(const [index,action] of scenario.actions.entries()) {
    if(!activations.has(action.actorId)||skippedActions.has(action.id)||action.type!=='skill')continue;
    const derived=scenario.cnCounterDerivations?.find(d=>d.actionId===action.id);
    queue.push({id:`cn-loadout-before-skill:${action.id}`,ownerActorId:action.actorId,sourceActionId:action.id,eventType:5,
      timeMs:action.startMs,battleTimeSeconds:action.startMs/1000,sourceSequencePath:derived?[...derived.sourceSequencePath,0]:
        switching?[action.startMs/20,0,scenario.actions.length,2,index]:[index,0],
      elementSourceActorId:action.actorId,skillTags:tags(action.source?.controlId),targetId:scenario.enemy.id,targetKind:'enemy'});
  }
  queue.push(...nativeEvents.filter(e=>activations.has(e.ownerActorId)).map(e=>({...e,battleTimeSeconds:e.timeMs/1000})));
  queue.push(...nativeFieldExitEvents);
  queue.push(...nativeSkillEvents.values());
  queue.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  for(const [actorId,rows]of activations)for(const activation of rows)if(activation.profile.initialEffects?.length) {
    // Constant source programs use the declared preload, not the owner's first
    // attack. Prefix previews and idle roster owners need no invented action.
    dispatch({id:`cn-loadout-initial:${actorId}:${activation.skillEntryId}`,kind:'skill-initialization',skillEntryId:activation.skillEntryId,
      ownerActorId:actorId,sourceActionId:null,sourcePolicy:binding.policy,timeMs:0,
      sourceSequencePath:switching?[0,0,0]:[0,0],battleTimeSeconds:0});
  }
  const advanceBefore=packet=>{
    while(cursor<queue.length&&(queue[cursor].timeMs<packet.timeMs||queue[cursor].timeMs===packet.timeMs&&
        compareSourceSequencePaths(queue[cursor].sourceSequencePath,packet.sourceSequencePath)<0))dispatch(queue[cursor++]);
  };
  const damageEvent=(packet,eventType,receipt)=>{
    if(!receipt||!observesDamage(packet.actorId,eventType))return false;
    const event=legacyDamageEvent(receipt);
    const seen=eventType===25?criticalSeen:eventType===1?before:after;
    if(seen.has(packet.hitKey))throw new Error('CN automatic loadout damage receipt executed twice');
    seen.add(packet.hitKey);
    dispatch(event);
    return true;
  };
  return {observesDamage,advanceBefore,beforeCritical:(packet,receipt)=>damageEvent(packet,25,receipt),
    beforeHp:(packet,receipt)=>damageEvent(packet,1,receipt),afterHp:(packet,receipt)=>damageEvent(packet,2,receipt),
    assertComplete() {
    while(cursor<queue.length)dispatch(queue[cursor++]);
    runtime.assertComplete();
  }};
}
