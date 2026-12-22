import { createThreeValueMechanicsAdapterRegistry } from './threeValueMechanicsAdapter';
import {cnActionRejection} from '../../domain/cnActionRejection';
import {CN_PUBLIC_BETA_BUILD,CN_PUBLIC_BETA_SOURCE_ID,CN_LIVE_35102511_SOURCE_ID,isCnLive35102511Build,isCnRuntimeIdentity} from '../compiler/cnSourceSnapshot';
import {projectCnNormalPressContinuations} from '../projection/cnNormalContinuations';
import { compileCnActionProgramInputs,getCnScenarioObservedProgramPrefix } from '../compiler/compileCnActionProgramInputs';
import {compileCnActorGradeBindings} from '../compiler/compileCnActorGradeBindings';
import { compileCnBulletBirthInputs,compileCnBulletDescendants } from '../compiler/compileCnBulletBirthInputs';
import {compileCnBulletShootRequests} from '../compiler/compileCnBulletShootRequests';
import {compileCnSummonedItemCasts} from '../compiler/compileCnSummonedItemCasts';
import {compileCnRecoveryBallItems} from '../compiler/compileCnRecoveryBallItems';
import {compileCnIndependentProgramRuns} from '../compiler/compileCnIndependentProgramRuns';
import { CN_CALCULATION_CONDITION_POLICIES,CN_SKILL_BATTLE_CLEAR_POLICY,compileCnActorPropertyEffects,compileCnNativeActorPropertyInjection,supportsCnNativeActorPropertySource } from './cnActorPropertyEffects';
import {compileCnIndependentAttributeSnapshots} from './cnIndependentAttributeSnapshots';
import { compileCnBuffSkillIndices } from './cnBuffSkillIndices';
import { calculateCnDamage,calculateCnWeakness,calculateCnSp,settleCnHitSp,integerizeCnCombatValue,calculateCnHealing,CN_NATIVE_MISCELLANEOUS_BLOCKED_FORMULA_IDS } from './cnCombatCalculations';
import { CN_MARK_LABELS, resolveCnCommonMarkHolding } from '../../domain/cnCommonMarks';
import { createEffectRuntimeTimeline,resolveActiveEffectsAt } from '../runtime/effectRuntimeTimeline';
import {compileCnNativeLayerState} from './cnNativeLayerState';
import {createCnActorTimeTriggerRuntime} from './cnActorTimeTriggers';
import {createCnWeakBreakRuntime} from './cnWeakBreakRuntime';
import {describeCnNativeProperty} from '../../data/cnBattlePropertyDisplay';
import {compileCnAfterDamageSkillCasts,resolveCnDamageSkillReference} from './cnTriggeredSkillCasts';
import {createCnElementReferenceRandom,getCnActionLayerSourceNodes,mergeCnImmutableSourceObjects} from './cnLayerInjections';
import {compileCnPassiveStartup,compileCnSeparatePassivePreload,compileCnGradePreload} from './cnPassiveStartup';
import { createCnShieldSettlement } from './cnShieldSettlement';
import { compileCnMarkEvents, compileCnWindMarkGains,compileCnSimpleMarkAcquisitions,compileCnLightConsumeRequests,compileCnLightAdditionalHits,compileCnLightInstanceWindows,isCnPetMarkSource } from './cnMarkEventCompiler';
import { evaluateCnNativeFormula } from './cnNativeFormula';
import { qFromFloat,qFromInt,qDiv,qAdd,qMul,qToNumber,qToFloat32 } from './verifiedCombatFormulaRuntime';
import { compileCnEquipmentPanel } from './verifiedCombatStaticProperties';
import { compileCnEquipmentEvents,supportedCnEquipmentSkills,supportedCnEquipmentGradeSkills,CN_EQUIPMENT_EVENT_EFFECTS } from './cnEquipmentEvents';
import { matchesVerifiedBattlePropertyTags } from './verifiedBattlePropertyTags';
import { compareSourceSequencePaths } from '../../domain/actionSourceSequence';
import { createCnActorHpReactions } from './cnActorHpReactions';
import {resolveCnCultivationContexts} from './cnCultivationAttributes';
import {bindCnCultivationDamagePacket} from './cnCultivationAttributes';
import {bindCnEnemyDamagePacket} from './cnEnemyAttributes';
import {annotateCnNativeLoadoutEffect,createCnAutomaticLoadoutRuntime,CN_CONSTANT_BEFORE_DAMAGE_PLAN_FALLBACK} from './cnAutomaticLoadoutElements';
import {createCnHeroGradeElementRuntime} from './cnHeroGradeElements';
import { createCnSpRecoveryAdmission,evaluateCnOwnSpRecovery,supportsCnOwnSpSource,bindCnOwnedElementLevelParameters } from './cnSpRecovery';
import { compileCnCollisionCandidates } from './cnCollisionAdmission';
import { compileCnActionPropertyWindows, bindCnProgramPropertyWindows, bindCnProgramElementWindows } from './cnActionProperties';
import { compileCnActionBridges, bindCnProgramBridges, projectCnInterruptWindows,compileCnAutomaticChargingInputs } from './cnActionBridges';
import {projectCnInputControls,assertCnSourceInputAllowed} from './cnInputControls';
import {compileCnGroundDodge} from './cnGroundDodge';
import {bindCnQualifiedInitialEntry,resolveCnLocalHeroRecipients,resolveCnPlayerControlAt} from './cnPlayerSwitchState';
import {applyCnCooldownPropertyModifiers,projectCnSkillCooldownReadiness,projectCnSkillCooldownWindows} from './cnSkillCooldown';
import { bindCnSkillDamagePacket, compileCnScenarioSkillBindings,resolveCnNativeSkillInfo } from './cnSkillLevels';
import {createCnActionProgramLifecycle,createCnV2ProgramRunner,compileCnV2ProgramRuns} from './cnActionProgramLifecycle';
import {compileCnTargetInjectionPackets,isCnAutonomousItemOutput,resolveCnTargetInjectionPetOutput} from './cnTargetInjectionPackets';
import {bindCnPetDamagePanel,compareCnPetEnergyPositions,finalizeCnPetHitRecovery} from './cnPetCommandRuntime';
import {createCnNativeScheduledDeltas} from '../generation/threeValueGenerationLayer';
import {createThreeValueRuntimeStateSnapshots} from '../runtime/threeValueRuntimeStateSnapshots';
import {compileCnCounterDispels} from './cnLayerInjections';
import {bindCnWorldElementClock} from './cnWorldTimeScale';
import {compileCnSkillIndexState} from './cnSkillIndexState';
import {evaluateCnBulletBranch,createCnBulletActionScheduler,createCnBulletLogicRuntime,compileCnBulletInjectionRuns,bindCnBulletBirths} from './cnBulletConditions';
import { compileCnLayerInjections,bindCnActionLayerInjections,evaluateCnCounterCondition,createCnCounterTrigger,resolveCnTriggeredProgram,createCnV2OwnInjectionPhase,createCnV2SingleTargetInjection,resolveCnActionLayerSkillStateBinding,resolveCnActionLayerBulletOwnBinding } from './cnLayerInjections';

// Native RVA 0xece0: fractional part == +/-0.5 tests integer parity;
// otherwise floor(x+.5)/ceil(x-.5). Damage caller converts float32 to double.
export {integerizeCnCombatValue};

const propertyIds={ATK:1,CRI:7,CRI_DMG:8,PENETRATION:29,MASTERY_INC:231,
  WEAKNESS_BREAK_EFFICIENCY:222,SPGETUP:105,SHOOT_DMGUP:21};
// Element IDs are supplied by the current table binding; do not infer the
// historical element enum or invent IDs for the ten dark-mark properties.
export function createCnMarkCommands({scenario,transitions,elementPropertyIds={},periodicWindows=[],lightPolicy,petRuntime}) {
  const commands=[],seen=new Set();
  for (const transition of transitions) {
    const {id,element,count,timeMs,sourceActionId,nativePetCastId,nativePetInstanceId}=transition;
    if (typeof id!=='string'||!id||seen.has(id)||!Number.isInteger(timeMs)||timeMs<0)
      throw new TypeError('unique CN mark transition and integer clock required');
    seen.add(id);
    if (!scenario.actions.some(a=>a.id===sourceActionId)&&!isCnPetMarkSource({actionId:sourceActionId,actorId:transition.sourceActorId,
      timeMs,nativePetCastId,nativePetInstanceId},petRuntime)) throw new TypeError('CN mark action missing');
    if (!transition.sourceIdentity?.asset || typeof transition.sourceIdentity?.localId!=='string')
      throw new TypeError('CN mark composite source identity required');
    const definition=resolveCnCommonMarkHolding(element,count);
    if (definition.periodic && lightPolicy!=='source-native-after-damage-reference'&&!periodicWindows.some(w=>w.transitionId===id && w.count===count && w.timeMs===timeMs||
        w.countsFromState===true&&(Array.isArray(w.ticks)||w.additionalHitClock)&&w.timeMs<=timeMs&&w.endTimeMs>=timeMs))
      throw new Error('CN light periodic mark requires its damage event compiler');
    for (const actor of scenario.actors) {
      commands.push({id:`cn-mark:${id}:${actor.id}`,sourceActionId,effectId:`cn-mark:${element}:holding`,
        effectName:scenario.build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(scenario.build)?
          `${CN_MARK_LABELS[element]}印记`:`三测${element}印记`,sourceActorId:transition.sourceActorId,
        operation:count>0?'apply':'remove',targetKind:'actor',targetId:actor.id,timeMs,
        durationMs:null,stackMode:'replace',stackDelta:1,maxStacks:1,
        sourceStatus:'verified-tuning-mark-generated',generatedVerified:true,appliedToCalculators:true,
        confidence:'verified',trackingStatus:'applied',tags:['cn-common-mark'],
        sourceSequencePath:transition.sourceSequencePath ?? null,
        sourceIdentity:{...transition.sourceIdentity,sourceIdentity:`${transition.sourceIdentity.asset}|${transition.sourceIdentity.localId}`,
          ...(nativePetCastId?{nativePetCastId,nativePetInstanceId}:{}),
          ...(transition.sourceSequencePath ? {sourceSequencePath:transition.sourceSequencePath,sameFrameVisibility:'strict-source-sequence'} : {})},
        modifiers:definition.modifiers.map(m=>{
          const attributeId=propertyIds[m.property] ?? elementPropertyIds[m.property];
          if (!Number.isSafeInteger(attributeId)||attributeId<=0) throw new TypeError(`unbound CN property ${m.property}`);
          return {kind:'battle-property',attributeId,bucket:m.operation==='dynamic-percent'?'dynamicPercent':'dynamicExtra',valueRaw:m.rawBasisPoints,propertyTags:[]};
        })});
    }
  }
  return commands;
}

export function createCnCombatTimelinePreview(options) {
  // Team input expansion observes shorter prefixes of the same contract.
  // Keep later receipts on that contract, without applying them to a prefix.
  const events=options.contract?.shieldEvents,endMs=options.scenario.time.durationMs;
  const visible=event=>!Number.isInteger(event?.timeMs)||event.timeMs<=endMs;
  const contract=Array.isArray(events)&&events.some(event=>!visible(event))
    ? {...options.contract,shieldEvents:events.filter(visible)}:options.contract;
  // A later input can observe an earlier Pet command. Its admission must
  // settle the same preceding hits as the full combat pass.
  return createCnCombatTimelineAdapter({...options,contract,allowPendingPlayerEntries:true,allowPendingSkillCasts:true});
}

export function validateCnElementGetSpRequest({request,scenarioActors=[]}){
  const receipt=request?.nativeElementGet;
  if(!receipt)return;
  const actorId=request.resourceReceiverActorId??request.actorId;
  // SpElement.Execute (SpElement-3217420.cs:62-70) + SPSystem.OnTransmit (:255-293):
  // when shareType=2 (ShareAll), p_executor (the element-get holder) shares RecoverSP to every
  // alive hero in the team, so resourceReceiverActorId may be a teammate while executorEntityId
  // remains strictly bound to receipt.holderEntityId.
  const sharedAllHeroes=request.teamSharingReference===true&&request.element?.data?.fields?.shareType?.rawValue===2;
  const executorId=request.executorEntityId??request.targetEntityId;
  const receiverValid=sharedAllHeroes
    ?(executorId===receipt.holderEntityId&&
      scenarioActors.some(actor=>actor.id===executorId&&actor.initialHp!==0)&&
      scenarioActors.some(actor=>actor.id===actorId&&actor.initialHp!==0))
    :receipt.holderEntityId===actorId;
  if(receipt.holderKind!=='hero'||!receiverValid||receipt.sourceActorId!==request.actorId||
      receipt.actionId!==request.actionId||receipt.timeMs!==request.timeMs||
      !scenarioActors.some(actor=>actor.id===request.actorId))
    throw new Error('获取元素回能必须绑定实际接收者、来源和时刻');
}

export function createCnCombatTimelineAdapter(options) {
  if(!options.contract?.nativePetCommands)return createCnCombatTimelineBinding(options);
  const {scenario,contract,actionExecutionPlan}=options;
  const energy={settledHits:[],settledDirectSp:[],checkedGates:new Set(),through:null,triggeredSkills:[],cooldownPeriods:new Map(),cooldownAdjustments:new Map(),skillIndexRequests:[]};
  const scheduledSkills=new Set(),cooldownCorrections=new Map(),indexCorrections=new Set();
  const settlePrefix=(binding,before)=>{
    const prefix={...scenario,cnActorHpBaselines:binding.actorHpBaselines};
    const skipped=new Set((actionExecutionPlan?.actions??[]).filter(a=>a.execute===false).map(a=>a.actionId??a.id));
    const actionsById=new Map(prefix.actions.filter(a=>!skipped.has(a.id)).map(a=>[a.id,a]));
    const packets=before?binding.packets.filter(packet=>compareCnPetEnergyPositions(packet,before)<0):binding.packets;
    const appliedDeltas=createCnNativeScheduledDeltas({scenario:prefix,actionsById,packets});
    createThreeValueRuntimeStateSnapshots({scenario:prefix,appliedDeltas,threeValueMechanicsAdapterRegistry:binding.registry});
  };
  for(;;){
    const binding=createCnCombatTimelineBinding(options,energy);
    const gate=binding.programRuns.nativePetCommands?.pendingEnergyGate;
    const nextRequest=()=>binding.petSkillRequests.find(row=>!scheduledSkills.has(row.id));
    let request=nextRequest();
    if(binding.hasPetDamageCastListeners){
      // Admit the actual damage callbacks before the next known cast or SP
      // gate. A discovered earlier continuation changes that future world.
      const boundary=request&&(!gate||compareCnPetEnergyPositions(request,gate)<0)?request:gate;
      settlePrefix(binding,boundary);
      request=nextRequest();
    }
    const formRequests=binding.readPetSkillIndexRequests().filter(row=>!gate||compareCnPetEnergyPositions(row,gate)<0);
    const formSignature=JSON.stringify(formRequests);
    if(formSignature!==JSON.stringify(energy.skillIndexRequests)){
      const settled=rows=>rows.filter(row=>energy.through&&compareCnPetEnergyPositions(row,energy.through)<0);
      if(indexCorrections.has(formSignature)||JSON.stringify(settled(formRequests))!==JSON.stringify(settled(energy.skillIndexRequests)))
        throw new Error('奇波换形请求未收敛或改动已结算的时序');
      indexCorrections.add(formSignature);
      energy.skillIndexRequests=formRequests;
      continue;
    }
    const period=binding.petGeneCooldownPeriods.find(row=>energy.cooldownPeriods.get(row.key)!==row.durationMs);
    const adjustment=binding.petGeneCooldownAdjustments.find(row=>!energy.cooldownAdjustments.has(row.id));
    const cooldown=period&&(!adjustment||compareCnPetEnergyPositions(period,adjustment)<0)?period:adjustment;
    if(cooldown&&(!gate||compareCnPetEnergyPositions(cooldown,gate)<0)&&
        (!request||compareCnPetEnergyPositions(cooldown,request)<0)){
      if(cooldown===adjustment){
        energy.cooldownAdjustments.set(adjustment.id,adjustment);
        indexCorrections.clear();
        continue;
      }
      const observed=cooldownCorrections.get(cooldown.key)??new Set();
      if(observed.has(cooldown.durationMs))
        throw new Error('奇波因子冷却依赖未能稳定收敛');
      observed.add(cooldown.durationMs);
      cooldownCorrections.set(cooldown.key,observed);
      energy.cooldownPeriods.set(cooldown.key,cooldown.durationMs);
      indexCorrections.clear();
      continue;
    }
    if(request&&(!gate||compareCnPetEnergyPositions(request,gate)<0)){
      const last=energy.triggeredSkills.at(-1);
      if(last&&compareCnPetEnergyPositions(request,last)<=0||
          energy.through&&compareCnPetEnergyPositions(request,energy.through)<0)
        throw new Error('奇波触发施法需要向前推进的实际元素回执');
      energy.triggeredSkills.push(request);scheduledSkills.add(request.id);
      indexCorrections.clear();
      continue;
    }
    if(!gate){
      // The actual replay needs untouched calculators after a damage probe.
      return binding.hasPetDamageCastListeners?createCnCombatTimelineBinding(options,energy):binding;
    }
    if(contract.scheduling!=='native-packets'||energy.checkedGates.has(gate.id)||
        energy.through&&compareCnPetEnergyPositions(gate,energy.through)<0)
      throw new Error('奇波回能需要向前推进的原生命中结算顺序');
    // This world did not execute the pending command. Settle only actual
    // packets before its gate, using the same generation and HP/SP queue.
    if(!binding.hasPetDamageCastListeners)settlePrefix(binding,gate);
    energy.settledHits=binding.petHitRecoveries.filter(row=>compareCnPetEnergyPositions(row,gate)<0).sort(compareCnPetEnergyPositions);
    energy.settledDirectSp=binding.petMarkSpRecoveries.filter(row=>compareCnPetEnergyPositions(row,gate)<0).sort(compareCnPetEnergyPositions);
    energy.checkedGates.add(gate.id);
    energy.through=gate;
    indexCorrections.clear();
  }
}

export function observeCnJointStrikeInput({scenario,contract,timeMs}){
  const prefix={...scenario,time:{...scenario.time,durationMs:timeMs}};
  const binding=createCnCombatTimelinePreview({scenario:prefix,contract});
  const actionsById=new Map(prefix.actions.map(action=>[action.id,action]));
  const inputPath=[timeMs/contract.independentPrograms.stepMs,1];
  const appliedDeltas=createCnNativeScheduledDeltas({scenario:prefix,actionsById,
    packets:binding.packets.filter(packet=>packet.timeMs<timeMs||packet.timeMs===timeMs&&
      compareSourceSequencePaths(packet.sourceSequencePath,inputPath)<0)});
  createThreeValueRuntimeStateSnapshots({scenario:{...prefix,cnActorHpBaselines:binding.actorHpBaselines},
    appliedDeltas,threeValueMechanicsAdapterRegistry:binding.registry});
  return {jointStrike:binding.weakBreak?.snapshot().jointStrike,petCommands:binding.programRuns.nativePetCommands};
}

const unavailableSkillMultiplier=reason=>({skillMultiplierAvailability:'not-applicable',skillMultiplierReason:reason});

function skillMultiplierEvidence(ratio) {
  if(!Number.isFinite(ratio))return unavailableSkillMultiplier('nonlinear-formula');
  if(ratio===0)return unavailableSkillMultiplier('zero-damage');
  const basisPoints=Math.round(ratio*10000);
  return {skillMultiplierAvailability:'known',...(Number.isSafeInteger(basisPoints)&&basisPoints/10000===ratio?
    {skillMultiplierBasisPoints:basisPoints}:{skillMultiplierRatio:ratio})};
}

// Walk the same postfix program as the evaluator. Constant subexpressions use
// the recorded float32 operands (including resolved parameters and grade/layers).
// A scaling operand is symbolic, so no damage value is divided by a panel stat.
export function projectCnNativeSkillMultiplier(program,evaluation) {
  const stack=[];
  for(const [index,item] of program.formula.entries()){
    const actual=evaluation.trace[index].value;
    if(item.elementType===1){
      const {targetType,typeInt,prefix,customInt,isFilter}=item;
      const plain=prefix===1&&customInt===0&&!isFilter;
      const stat=plain&&([1,3].includes(targetType)&&[1,3,5].includes(typeInt)||
        targetType===2&&[5,-2,201].includes(typeInt));
      const scalar=prefix===1&&!isFilter&&(plain&&targetType===3&&typeInt===-19||
        customInt<0&&((targetType===2||targetType===3)&&typeInt===-1||targetType===3&&typeInt===-15));
      stack.push(stat?{ratio:1}:scalar?actual:null);
    }else if(item.elementType===3||item.elementType===4){
      stack.push(actual);
    }else if(item.elementType===0&&item.typeInt===0){
      const no=stack.pop(),yes=stack.pop(),condition=stack.pop();
      stack.push(typeof condition==='number'?(condition>0?yes:no):null);
    }else{
      const right=stack.pop(),left=stack.pop();
      if(typeof left==='number'&&typeof right==='number')stack.push(actual);
      else if(item.elementType===2&&item.typeInt===8&&left&&typeof left==='object'&&typeof right==='number')
        stack.push({ratio:left.ratio*right});
      else if(item.elementType===2&&item.typeInt===8&&right&&typeof right==='object'&&typeof left==='number')
        stack.push({ratio:left*right.ratio});
      else if(item.elementType===2&&item.typeInt===9&&left&&typeof left==='object'&&typeof right==='number')
        stack.push(right===0?0:{ratio:left.ratio/right});
      else stack.push(null);
    }
  }
  const [scaling]=stack;
  if(typeof scaling==='number')return unavailableSkillMultiplier(scaling===0?'zero-damage':'fixed-damage');
  return scaling?skillMultiplierEvidence(scaling.ratio):unavailableSkillMultiplier('nonlinear-formula');
}

function createCnCombatTimelineBinding({scenario,contract,actionExecutionPlan=null,counterPreviewEventId=null,counterPreviewActionId=null,stopAtPendingCounterCast=false,allowPendingPlayerEntries=false,allowPendingSkillCasts=false,observedProgramPrefix=null,preplanConstantBeforeDamage=false,captureCnTimelineReview=false},petEnergyContext) {
  contract=resolveCnCultivationContexts({scenario,contract});
  if(contract?.nativeEquipment&&scenario.actors.some(a=>a.staticScope==='protocol-attributes'))
    throw new Error('CN protocol attributes cannot mix separately compiled equipment panels');
  if(contract?.sourceSnapshotId!=null&&contract.sourceSnapshotId!==scenario.sourceSnapshot?.id)
    throw new Error('CN combat contract source snapshot differs from compiled data');
  contract=compileCnActorGradeBindings({scenario,contract});
  contract = { ...contract, nativeSkillBindings: compileCnScenarioSkillBindings({ scenario, binding: contract?.nativeSkillBindings }) };
  const publicBeta=contract.build===CN_PUBLIC_BETA_BUILD||scenario.build===CN_PUBLIC_BETA_BUILD;
  const live=isCnLive35102511Build(scenario.build)||isCnLive35102511Build(contract.build);
  if (!isCnRuntimeIdentity(contract)||!Array.isArray(contract.packets)||
      (publicBeta||live)&&(contract.rulesetId!==scenario.rulesetId||contract.build!==scenario.build))
    throw new TypeError('explicit current CN timeline contract required');
  const damageProfile=scenario.cnDamageProfile??null;
  const usesNativeDamageProfile=contract.build===CN_PUBLIC_BETA_BUILD||live;
  if((usesNativeDamageProfile||damageProfile)&&
      (!usesNativeDamageProfile||!isCnRuntimeIdentity(damageProfile)||damageProfile.build!==contract.build))
    throw new TypeError('公测时间轴缺少同版本伤害规则');
  if (!['none','native-ordered'].includes(contract.shieldPolicy)) throw new Error('explicit CN shield policy required');
  const actorHpBaselines={...(contract.actorHpBaselines??{})},healingJournal=[],healingByHitKey=new Map();
  if(typeof actorHpBaselines!=='object'||Array.isArray(actorHpBaselines)) throw new Error('CN actor HP baselines must be keyed by actor');
  for(const [id,b] of Object.entries(actorHpBaselines)) if(!scenario.actors.some(a=>a.id===id)||
      !Number.isFinite(b.initialHp)||!Number.isFinite(b.maxHp)||b.maxHp<=0||b.initialHp<0||b.initialHp>b.maxHp)
    throw new Error('invalid explicit CN actor HP baseline');
  const actorShieldSettlements=new Map(Object.keys(actorHpBaselines).map(id=>[id,createCnShieldSettlement(contract.initialActorShields?.[id]??[])]));
  for(const id of Object.keys(contract.initialActorShields??{})) if(!actorShieldSettlements.has(id)) throw new Error('CN actor shields require actor HP baseline');
  const hasActorShields=[...actorShieldSettlements.values()].some(s=>s.snapshot().length);
  if(contract.shieldPolicy==='none'&&hasActorShields) throw new Error('shield-free contract contains actor shields');
  if (contract.shieldPolicy==='none' && contract.initialShields?.length) throw new Error('shield-free contract contains shields');
  const shieldEvents=contract.shieldEvents??[];
  if(!Array.isArray(shieldEvents)||contract.shieldPolicy==='none'&&shieldEvents.length)
    throw new Error('CN shield events require native-ordered shield policy and an event array');
  const shieldEventIds=new Set(),shieldEventPaths=new Set(),shieldEventTimes=new Set();
  for(const event of shieldEvents) {
    if(typeof event.id!=='string'||!event.id||shieldEventIds.has(event.id)||!['grant','remove'].includes(event.operation)||
        !(event.targetKind==='enemy'&&event.targetId===scenario.enemy.id||event.targetKind==='actor'&&actorShieldSettlements.has(event.targetId))||
        !Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
        !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||!event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN shield event requires unique enemy target or bound actor identity and native time/sequence');
    const path=`${event.timeMs}|${event.sourceSequencePath.join('.')}`;
    if(shieldEventPaths.has(path)) throw new Error('CN shield events cannot share the same native source position');
    shieldEventIds.add(event.id);shieldEventPaths.add(path);shieldEventTimes.add(event.timeMs);
  }
  const orderedShieldEvents=[...shieldEvents].sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  let shieldEventCursor=0;
  if (contract.scheduling==='native-packets' && scenario.actions.some(a=>Number(a.spCost)>0 || a.type==='resource'))
    throw new Error('CN packet scheduling requires native action-cost/resource compilation');
  const shieldSettlement=createCnShieldSettlement(contract.initialShields ?? []);
  let lastHpPacket=null;
  const applyShieldEventsBefore=packet=>{
    if(packet) {
      if(lastHpPacket&&(packet.timeMs<lastHpPacket.timeMs||packet.timeMs===lastHpPacket.timeMs&&
          ((packet.incomingDamage||lastHpPacket.incomingDamage)&&(!packet.sourceSequencePath||!lastHpPacket.sourceSequencePath)||
            packet.sourceSequencePath&&lastHpPacket.sourceSequencePath&&compareSourceSequencePaths(packet.sourceSequencePath,lastHpPacket.sourceSequencePath)<=0)))
        throw new Error('CN HP targets must settle in global native time/source order');
      lastHpPacket=packet;
    }
    while(shieldEventCursor<orderedShieldEvents.length) {
      const event=orderedShieldEvents[shieldEventCursor];
      if(packet&&(event.timeMs>packet.timeMs||event.timeMs===packet.timeMs&&compareSourceSequencePaths(event.sourceSequencePath,packet.sourceSequencePath)>=0)) break;
      const settlement=event.targetKind==='actor'?actorShieldSettlements.get(event.targetId):shieldSettlement;
      if(event.operation==='grant') settlement.grant({shield:event.shield,combineMode:event.combineMode,timeMs:event.timeMs,eventId:event.id});
      else if(event.operation==='overlie') settlement.overlie({shieldId:event.shieldId,added:event.added,maximum:event.maximum,
        nativeEndTimeQ16:event.nativeEndTimeQ16,timeMs:event.timeMs,eventId:event.id});
      else settlement.remove({shieldId:event.shieldId,timeMs:event.timeMs,eventId:event.id});
      shieldEventCursor++;
    }
  };
  const skippedActions=new Set((actionExecutionPlan?.actions ?? []).filter(a=>a.execute===false).map(a=>a.actionId ?? a.id));
  const actionCostPackets=[];
  for(const [index,action] of scenario.actions.entries()) if(action.nativeSpCost>0&&!skippedActions.has(action.id)) {
    if(contract.actionCosts?.policy!=='source-base-sp-cost'||action.source?.skill?.spCost!==action.nativeSpCost)
      throw new Error('CN native action cost requires explicit source-base policy');
    actionCostPackets.push({hitKey:`cn-action-cost:${action.id}`,actorId:action.actorId,actionId:action.id,targetId:scenario.enemy.id,
      timeMs:action.startMs,sourceSequencePath:[index,0],
      sourceIdentity:{asset:'Assets/ResourcesAssets/Config/NewTable/skill_level.json',localId:String(action.source.skill.id)},
      energy:{mode:'cost',amount:action.nativeSpCost},costPolicy:contract.actionCosts.policy});
  }
  const collisionGeneration=contract.nativeCollisions?compileCnCollisionCandidates({scenario,...contract.nativeCollisions}):{packets:[],journal:[]};
  if(contract.nativeCollisions&&contract.packets.some(p=>p.collisionInstanceId||contract.nativeCollisions.candidates.some(c=>c.hitKey===p.hitKey)))
    throw new Error('CN collision candidates cannot bypass admission through direct packets');
  if (contract.automaticActionPrograms && contract.actionProgramRuns != null)
    throw new Error('CN automatic action programs cannot mix manual runs');
  const skippedSourceInputs={runs:[],ownReceipts:[],targetEvents:[]};
  const executedInputs=(entries,kind)=>(entries??[]).filter((entry,sourceIndex)=>{
    if(!skippedActions.has(entry.actionId)) return true;
    skippedSourceInputs[kind].push({id:entry.id??null,actionId:entry.actionId,sourceIndex,reason:'action-not-executed'});return false;
  });
  const programRuns=compileCnIndependentProgramRuns({scenario,contract,petEnergyContext,captureCnTimelineReview,runs:contract.automaticActionPrograms
    ? compileCnActionProgramInputs({ scenario, binding: contract.automaticActionPrograms,contract,actionExecutionPlan,
      deferSharedSourcePrefixes:contract.independentPrograms?.policy==='preloaded-shared-world-reference',
      observedProgramPrefix:observedProgramPrefix??getCnScenarioObservedProgramPrefix(scenario),petEnergyContext }) : executedInputs(contract.actionProgramRuns,'runs')});
  const petCommands=programRuns.nativePetCommands;
  const hasPetGenes=petCommands&&[...petCommands.casts.values()].some(cast=>cast.geneProvenance);
  const petHitRecoveries=[];
  programRuns.skippedSourceInputs=skippedSourceInputs;
  const worldClock=bindCnWorldElementClock({scenario,binding:contract.actionLayerBindings,operations:programRuns.unhandled,
    lifecycles:programRuns.mainSkillLifecycles,targetElementState:contract.targetInjections?.elementState});
  if(worldClock.worldTimeScale){
    const scaledClock=clock=>clock?{...clock,localTimeScaleAt:worldClock.worldTimeScale.localScaleAt}:clock;
    contract={...contract,actionLayerBindings:worldClock.binding,
      skillIndexTimers:scaledClock(contract.skillIndexTimers),bondTimers:scaledClock(contract.bondTimers),
      ...(contract.simpleCommonMarks?{simpleCommonMarks:{...contract.simpleCommonMarks,clock:scaledClock(contract.simpleCommonMarks.clock)}}:{}),
      ...(contract.automaticWindMarks?{automaticWindMarks:{...contract.automaticWindMarks,clock:scaledClock(contract.automaticWindMarks.clock),
        ...(contract.automaticWindMarks.refundObserver?{refundObserver:{...contract.automaticWindMarks.refundObserver,
          clock:scaledClock(contract.automaticWindMarks.refundObserver.clock)}}:{})}}:{}),
      ...(contract.automaticLightAfterDamage?{automaticLightAfterDamage:{...contract.automaticLightAfterDamage,clock:scaledClock(contract.automaticLightAfterDamage.clock)}}:{}),
      ...(contract.automaticLightMarks?{automaticLightMarks:{...contract.automaticLightMarks,clock:scaledClock(contract.automaticLightMarks.clock)}}:{})};
    programRuns.worldTimeScale={policy:worldClock.worldTimeScale.policy,sourceSnapshotId:scenario.sourceSnapshot?.id,
      scope:'当前来源网格与实体更新顺序参考；实际宿主更新相位尚未实测',hostOrderObserved:false,
      connectedTimeDomains:['main-player','independent-player','projectile','summoned-item','summon-lifetime','recovery-item','element','skill-index-duration','common-mark','weak-break'],
      cooldownPolicy:'source-raw-global-delta',journal:worldClock.worldTimeScale.journal,
      sources:worldClock.worldTimeScale.journal.filter(op=>op.phase==='start').map(op=>{
        const ended=worldClock.worldTimeScale.journal.find(end=>end.phase==='end'&&end.actionId===op.actionId&&
          end.executionEntityId===op.executionEntityId&&end.sourceKey===op.sourceKey&&end.ordinal===op.ordinal&&end.formIndex===op.formIndex);
        const cast=programRuns.unhandled.find(row=>row.phase==='start'&&row.nativePetCastId&&row.actionId===op.actionId&&
          row.executionEntityId===op.executionEntityId&&row.ordinal===op.ordinal&&row.instruction?.sourceKey===op.sourceKey);
        return {actionId:op.actionId,actorId:op.actorId,executionEntityId:op.executionEntityId,
          skillId:cast?.skillId??scenario.actions.find(action=>action.id===op.actionId)?.skillId,sourceKey:op.sourceKey,
          startMs:op.timeMs,endMs:ended?.timeMs??null,campMask:op.campMask,entityMask:op.entityMask,priority:op.priority,ignoreSelf:op.ignoreSelf};
      }),localScaleChanges:worldClock.worldTimeScale.snapshots.filter((sample,index,rows)=>index===0||sample.localScale!==rows[index-1].localScale)
        .map(({timeMs,localScale})=>({timeMs,localScale}))};
  }
  // EventBridgeBehavior.Start (EventBridgeBehavior-3217420.cs:142-189) sets SetInterruptSkill(true)
  // and SetForceReceiveInput(..., true) until End() (:308-366). AliveSkillSystem.OnTransmit(SkillEvent)
  // (:1567-1586) dispatches InterruptSkill synchronously even on freeze-stalled ticks (steps === 0)
  // where SubSkillPlayer skips UpdateOneFrame (:113-124), so an already-open window remains active.
  programRuns.interruptWindows=projectCnInterruptWindows(programRuns.unhandled).map(window=>{
    if(window.startMs==null||!window.observedUpdateTimes.length)return window;
    let instanceId=null;
    try{instanceId=JSON.parse(window.id)[3]??null;}catch{}
    const clock=programRuns.clocks?.find(c=>c.actionId===window.actionId&&(c.independentInstanceId??null)===instanceId);
    if(!Array.isArray(clock?.journal))return window;
    const lifecycle=instanceId==null?programRuns.mainSkillLifecycles?.find(l=>l.actionId===window.actionId):null;
    const stopMs=window.endMs!=null&&lifecycle?.stoppedAtMs!=null?Math.min(window.endMs,lifecycle.stoppedAtMs):
      window.endMs??lifecycle?.stoppedAtMs??null;
    const seen=new Set(window.observedUpdateTimes),held=[];
    for(const sample of clock.journal){
      if(sample.steps!==0||sample.executionAllowed!==true)continue;
      if(sample.timeMs<=window.startMs||stopMs!=null&&sample.timeMs>=stopMs)continue;
      if(sample.frameIndex<window.startFrame||sample.frameIndex>=window.endFrame)continue;
      if(!seen.has(sample.timeMs)){seen.add(sample.timeMs);held.push(sample.timeMs);}
    }
    if(!held.length)return window;
    return {...window,observedUpdateTimes:[...window.observedUpdateTimes,...held].sort((a,b)=>a-b),freezeHeldActiveTimes:held};
  });
  programRuns.inputControls=projectCnInputControls({scenario,contract,operations:programRuns.unhandled});
  programRuns.groundDodge=compileCnGroundDodge({scenario,contract,actionExecutionPlan});
  if(contract.playerSwitches) {
    if(contract.sourceInputSequence?.initialEntry?.policy!=='source-player-switch-qualified-reference'&&
        contract.playerSwitches.actionPolicy!=='source-controlled-hero-actions-reference')
      throw new Error('CN player-state switch requires its qualified source entry route');
    programRuns.playerSwitchState=bindCnQualifiedInitialEntry({scenario,contract,root:scenario.actions[0],allowPendingEntries:allowPendingPlayerEntries});
  }
  if(contract.automaticBulletBirths&&contract.bulletBirths!=null) throw new Error('CN automatic births cannot mix manual births');
  let bulletRuns,birthInput;
  if(programRuns.bulletWorldRuns){
    bulletRuns=programRuns.bulletWorldRuns;delete programRuns.bulletWorldRuns;
    birthInput={catalog:contract.automaticBulletBirths.catalog};
    if(contract.bulletRuns?.length){
      const manual=compileCnBulletDescendants({scenario,binding:contract.automaticBulletBirths,
        result:compileCnBulletInjectionRuns(contract.bulletRuns,scenario.enemy.id)});
      for(const [key,rows]of Object.entries(manual))if(Array.isArray(rows)&&Array.isArray(bulletRuns[key]))bulletRuns[key]=[...rows,...bulletRuns[key]];
    }
    programRuns.bulletShooters=[...(bulletRuns.shooters??[])];
  }else{
    const firing=compileCnBulletShootRequests({scenario,requests:programRuns.spawns,binding:contract.automaticBulletBirths?.shooterClock});
    programRuns.spawns=firing.spawns;programRuns.bulletShooters=firing.shooters;
    birthInput=contract.automaticBulletBirths
      ? compileCnBulletBirthInputs({scenario,spawns:programRuns.spawns,binding:contract.automaticBulletBirths}) : contract.bulletBirths;
    const bulletBirths=bindCnBulletBirths({scenario,spawns:programRuns.spawns,binding:birthInput});
    programRuns.spawns=bulletBirths.spawns;
    bulletRuns=compileCnBulletDescendants({scenario,binding:contract.automaticBulletBirths,
      result:compileCnBulletInjectionRuns([...(contract.bulletRuns??[]),...bulletBirths.runs],scenario.enemy.id)});
    programRuns.bulletShooters.push(...bulletRuns.shooters??[]);
  }
  if(contract.teamSwitchState)programRuns.playerSwitchState=contract.teamSwitchState.state;
  const nativeGradeStartup=compileCnGradePreload({scenario,binding:contract.actionLayerBindings?.gradeInitialization});
  const passiveStartup=compileCnPassiveStartup({scenario,binding:contract.passiveStartup,catalog:contract.actionLayerBindings?.catalog,
    gradePreloaded:nativeGradeStartup.receipts.length>0,sourcePlayer:contract.actionLayerBindings?.nativeLayerState?.sourcePlayer});
  const separatePassive=compileCnSeparatePassivePreload({scenario,binding:contract.passiveStartup,startup:passiveStartup});
  const recoveryObjects=contract.automaticRecoveryBalls?.reference?contract.automaticRecoveryBalls.source.objects:[];
  const summonSources=contract.automaticSummonedItems?.sourcesByActorId?Object.values(contract.automaticSummonedItems.sourcesByActorId):
    contract.automaticSummonedItems?[contract.automaticSummonedItems.source]:[];
  const petSummonSources=[...new Set([...petCommands?.instances.values()??[]].map(instance=>instance.source.summonSource).filter(Boolean))];
  const petSummonObjects=petSummonSources.flatMap(source=>source.objects);
  const baseObjects=contract.actionLayerBindings?.objects??[];
  const baseNodes=getCnActionLayerSourceNodes(baseObjects);
  const supplementalObjects=[...recoveryObjects,...summonSources.flatMap(source=>source.objects),...petSummonObjects,...(petCommands?.objects??[])];
  const supplementalKeys=new Set(supplementalObjects.map(object=>`${object.source.assetPath}|${object.source.localId}`));
  for(const enemy of summonSources.flatMap(source=>Object.values(source.enemySources??{})))for(const object of enemy.objects){
    const key=`${object.source.assetPath}|${object.source.localId}`;
    if(!baseNodes.has(key)&&!supplementalKeys.has(key)){supplementalKeys.add(key);supplementalObjects.push(object);}
  }
  const bulletOwnBinding=resolveCnActionLayerBulletOwnBinding({contract,events:bulletRuns.ownEvents,catalog:birthInput?.catalog});
  const petBulletOwnReceipts=bulletRuns.ownEvents.filter(event=>event.nativePetInstanceId).map(event=>
    ({...event,kind:'native-pet-own-bullet-receipt',ownInjectionAdmitted:true}));
  const petNeedsSharedConsume=(publicBeta||live)&&petBulletOwnReceipts.some(event=>
    event.ownElements.some(ref=>ref.type==='ConfigTConsumePackElementParams'));
  const programElements=contract.actionLayerBindings?.nativeLayerState
    ?bindCnProgramElementWindows({scenario,operations:programRuns.unhandled}):{receipts:[],unhandled:programRuns.unhandled};
  programRuns.unhandled=programElements.unhandled;
  const ownBinding=worldClock.binding?{...worldClock.binding,passiveStartup:contract.passiveStartup,
    ...(petNeedsSharedConsume&&worldClock.binding.nativeLayerState&&!worldClock.binding.nativeLayerState.sourceConsumePacks?
      {nativeLayerState:{...worldClock.binding.nativeLayerState,sourceConsumePacks:{policy:'source-shared-common-pack-reference',
        consumptionPolicy:'source-common-consumption-reference',initialThunderCount:0}}}:{}),
    nativeActorHealing:!!contract.actionLayerBindings.nativeLayerState,
    healingSkillCatalog:contract.nativeSkillBindings?.catalog,
    // Authored Own Buff coexistence is independent of recovery-ball inventory.
    coexistBuffs:!!contract.actionLayerBindings.nativeLayerState,
    ...(summonSources.some(source=>Object.keys(source.enemySources??{}).length)?{actorSkillSlots:Object.fromEntries(scenario.actors.map(actor=>{
      const catalog=contract.nativeSkillBindings?.catalog,hero=catalog?.heroesByActorId?.[actor.id]??catalog?.hero;
      if(!hero||hero.id!==actor.characterId)throw new Error('Enemy监听缺少角色原生技能表');
      return [actor.id,Object.fromEntries([[1,hero.attackSkill],...String(hero.skillList).split('|').filter(Boolean).map(token=>token.split('#').map(Number))])];
    }))}:{}),
    coffinBulletBinding:contract.automaticBulletBirths,
    coffinFreezeFeedback:contract.automaticActionPrograms?.freezeFeedback,
    observedFreezeRequests:programRuns.freezeRequests,
    mainSkillLifecycles:programRuns.mainSkillLifecycles,
    enemyDamageContexts:contract.targetInjections?.contextsByActor,
    actorBroadcastEvents:summonSources.some(source=>source.nativeElf?.agent==='ElfItem')?programRuns.unhandled
      .filter(op=>op.phase==='start'&&op.executionAllowed!==false&&op.instruction?.behaviorType==='ConfigBoardCastBehaviorData'&&
        op.instruction.fields.boardCastType?.rawValue===0&&op.instruction.fields.eventType?.rawValue===0)
      .map(op=>({id:`${op.actionId}:item-broadcast:${op.ordinal}:${op.timeMs}`,actorId:op.actorId,actionId:op.actionId,timeMs:op.timeMs,
        sourceSequencePath:op.sourceSequencePath,boardCastType:0,eventType:0,value:op.instruction.fields.value,sourceKey:op.sourceKey})):[],
    coffinTargetTriggerSources:summonSources.filter(source=>source.nativeCoffin?.agent==='CoffinItem').flatMap(source=>source.objects
      .filter(object=>object.source.type==='ConfigTTriggerElementParams'&&object.data.fields.triggerParam1===2&&
        object.data.fields.triggerEffectList?.every(effect=>effect.fields.targetType?.rawValue===1))
      .map(object=>object.key)),
    playerControlState:programRuns.playerSwitchState,
    playerSwitchExits:programRuns.playerSwitchExits,
    ...(petCommands?{nativePetCommands:petCommands}:{}),
    targetDamageEvents:[...executedInputs(contract.targetInjections?.events,'targetEvents'),
      ...programRuns.events,...bulletRuns.events],
    ...(supplementalObjects.length?{objects:mergeCnImmutableSourceObjects(baseObjects,supplementalObjects),
      ...(recoveryObjects.length?{coexistBuffs:true,nativeActorHealing:true}:{})}:{}),
    ...bulletOwnBinding,
    windRefundListeners:contract.automaticWindMarks?.refundObserver!=null,
    buffLifecycles:contract.automaticBuffLifecycles===true,
     ...resolveCnActionLayerSkillStateBinding(contract),
    actorPropertyEffects:contract.automaticActorProperties===true,
    windConsumptionContexts:contract.automaticWindConsumption?.damageByActor,
    lightConsumptionContexts:contract.automaticLightConsumption?.contextsByActor,
    lightMarkAcquisition:contract.automaticLightMarks!=null,
    commonMarkAcquisition:contract.automaticWindMarks!=null,
    receipts:[...nativeGradeStartup.receipts,...(separatePassive?[]:passiveStartup.receipts),...executedInputs(contract.actionLayerBindings.receipts,'ownReceipts'),
      ...programRuns.receipts,...programElements.receipts,...(petCommands?.ownReceipts??[]),...(bulletRuns.friendlyEvents??[]),
      ...petBulletOwnReceipts]}:undefined;
  const actionLayerBindings=bindCnActionLayerInjections({scenario,binding:ownBinding});
  const recoveryReceipts=new Map((ownBinding?.receipts??[]).map(receipt=>[receipt.id,receipt]));
  const recoverySourceKeys=new Set(contract.automaticRecoveryBalls?.source.nativeRecovery.summonSourceKeys??[]);
  const ownBindingNodes=ownBinding?getCnActionLayerSourceNodes(ownBinding.objects):new Map();
  const recoveryWindowEvents=(actionLayerBindings.unhandled??[]).filter(pending=>pending.type==='ConfigTSummonElementParams'&&
      recoverySourceKeys.has(pending.sourceKey)&&recoveryReceipts.has(pending.receiptId))
    .map(pending=>{
      const receipt=recoveryReceipts.get(pending.receiptId),action=scenario.actions.find(action=>action.id===receipt.actionId);
      if(!action)throw new Error('CN recovery window requires its source action');
      return {...receipt,skillId:action.skillId,ownElements:[{sourceKey:pending.sourceKey,type:pending.type,elementId:
        ownBindingNodes.get(pending.sourceKey).data.fields.elementConfigId}],
        sourceScope:'native-inject-window-executed-targets-reference'};
    });
  const behaviorSummons=programRuns.journal.filter(entry=>entry.kind==='summon-behavior-request');
  const elfSourceKeys=new Set(summonSources.filter(source=>source.nativeElf?.agent==='ElfItem').flatMap(source=>
    ownBinding.objects.filter(object=>object.source.type==='ConfigTSummonElementParams'&&
      source.items.some(item=>item.id===object.data.fields.summonUnitId)).map(object=>object.key)));
  const elfOwnEvents=actionLayerBindings.unhandled.filter(pending=>elfSourceKeys.has(pending.sourceKey)&&recoveryReceipts.has(pending.receiptId))
    .map(pending=>{
      const receipt=recoveryReceipts.get(pending.receiptId),element=ownBindingNodes.get(pending.sourceKey);
      return {...receipt,skillId:receipt.passiveSkillId,ownElements:[{sourceKey:pending.sourceKey,type:pending.type,elementId:element.data.fields.elementConfigId}]};
    });
  const recoveryBalls=compileCnRecoveryBallItems({scenario,binding:contract.automaticRecoveryBalls,
    ownEvents:[...bulletRuns.ownEvents,...recoveryWindowEvents],formulas:ownBinding?.formulas??[],
    behaviorRequests:behaviorSummons,objects:ownBinding?.objects??[],playerControlState:programRuns.playerSwitchState,
    playerSwitchExits:programRuns.playerSwitchExits,timeScaleClock:worldClock.worldTimeScale});
  actionLayerBindings.unhandled=(actionLayerBindings.unhandled??[]).filter(pending=>!recoveryBalls.handled.has(`${pending.receiptId}|${pending.sourceKey}`));
  if(recoveryObjects.length){
    (actionLayerBindings.nativeBuffApplications??=[]).push(...recoveryBalls.nativeBuffApplications);
    (actionLayerBindings.nativePropertyApplications??=[]).push(...recoveryBalls.nativePropertyApplications);
    (actionLayerBindings.nativeSpApplications??=[]).push(...recoveryBalls.spApplications);
  }
  if(bulletOwnBinding.bulletOwnEvents) {
    if(!ownBinding)throw new Error('CN automatic bullet own injection requires own effect binding');
    const bound=new Set(bulletOwnBinding.bulletOwnEvents.map(e=>e.id));
    bulletRuns.unhandled=bulletRuns.unhandled.filter(e=>e.reason!=='bullet-own-element-binding-required'||!bound.has(e.id));
    // Selectors can retain immutable observations of these receipts.
    bulletRuns.ownEvents=bulletRuns.ownEvents.map(event=>bound.has(event.id)?{...event,status:'bound-to-own-effect-handlers'}:event);
  }
  const buffSkillIndices=compileCnBuffSkillIndices({scenario,applications:(actionLayerBindings.buffSkillApplications??[]).filter(e=>!skippedActions.has(e.actionId)),
    clears:[...(contract.counterDispels??[]),...actionLayerBindings.dispels].filter(e=>!skippedActions.has(e.actionId)),
    objects:ownBinding?.objects??[],availability:ownBinding?.skillAvailabilityByActor??{},gradeByActor:ownBinding?.gradeByActor??{},
    formulas:ownBinding?.formulas??[],timers:contract.bondTimers,persistentWindGains:contract.automaticWindMarks!=null});
  const actorPropertyEffects=compileCnActorPropertyEffects({scenario,events:(actionLayerBindings.actorPropertyEvents??[]).filter(e=>!skippedActions.has(e.actionId))});
  const counterDispels=compileCnCounterDispels({scenario,events:[...(contract.counterDispels??[]),...actionLayerBindings.dispels],actionExecutionPlan,
    allowCoverBuffs:!!ownBinding?.nativeLayerState,allowCoverProperties:!!ownBinding?.nativeLayerState});
  const handledBuffDispels=new Set((contract.automaticBuffSkillIndices===true?buffSkillIndices.dispelReceipts:[])
    .map(receipt=>`${receipt.eventId}|${receipt.index}|${receipt.sourceKey}`));
  counterDispels.unhandled=counterDispels.unhandled.filter(event=>!handledBuffDispels.has(`${event.eventId}|${event.index}|${event.sourceKey}`));
  const summonedItems=compileCnSummonedItemCasts({scenario,binding:contract.automaticSummonedItems||petSummonSources.length?{
      policy:'preloaded-common-item-cast-reference',...contract.automaticSummonedItems,
      petReference:contract.nativePetCommands?.fixedOwnerFrame,ownerSkillCatalog:contract.nativeSkillBindings.catalog}:null,
    petCommands,bulletEvents:bulletRuns.ownEvents,
    objects:ownBinding?.objects??[],nativeBinding:ownBinding,behaviorRequests:behaviorSummons,ownEvents:elfOwnEvents,
    playerControlState:programRuns.playerSwitchState,playerSwitchExits:programRuns.playerSwitchExits,simpleCommonMarks:contract.simpleCommonMarks});
  actionLayerBindings.unhandled=(actionLayerBindings.unhandled??[]).filter(pending=>!summonedItems.handled.has(`${pending.receiptId}|${pending.sourceKey}`));
  // Item damage invokes AfterDamage on its source Hero as well (current
  // DamageEventTriggerUtility.OnAfterAttack). Include these already compiled
  // events before the original owner listener/energy queue is evaluated.
  const petItemsById=new Map(summonedItems.requests.filter(request=>request.origin?.kind==='source-pet-summon-behavior')
    .map(request=>[request.instanceId,request]));
  if(ownBinding&&summonedItems.events.length)ownBinding.targetDamageEvents.push(...summonedItems.events.filter(event=>
    !petItemsById.has(event.summonedItemInstanceId)));
  for(const request of behaviorSummons)if(summonedItems.handled.has(request.id)||recoveryBalls.handled.has(request.id))request.instancePending=false;
  if(summonedItems.markerApplications.length)actionLayerBindings.nativeBuffApplications.push(...summonedItems.markerApplications);
  (actionLayerBindings.nativeBuffApplications??=[]).push(...summonedItems.nativeBuffApplications);
  (actionLayerBindings.nativeTimedFilterApplications??=[]).push(...summonedItems.nativeTimedFilterApplications);
  (actionLayerBindings.nativeHealingApplications??=[]).push(...summonedItems.nativeHealingApplications);
  (actionLayerBindings.nativeTargetSpApplications??=[]).push(...summonedItems.nativeTargetSpApplications);
  (actionLayerBindings.nativeTriggerApplications??=[]).push(...summonedItems.nativeTriggerApplications);
  actionLayerBindings.nativeFriendlyItemRequests=summonedItems.nativeFriendlyItemRequests;
  actionLayerBindings.nativeCoffinApplications=summonedItems.nativeCoffinApplications;
  actionLayerBindings.nativeEnemyApplications=summonedItems.nativeEnemyApplications;
  // Buff/skill-index children can grant real wind before a native pack queries
  // shared stock. The final wind ledger already receives them; so must the
  // native element pass. Keep the bound gains separate from generated gains.
  const boundNativeCommonGains=[...(actionLayerBindings.commonMarkGains??[]),...buffSkillIndices.commonMarkGains];
  const preset=scenario.sourceProject?.metadata?.targetEnemyPreset;
  const environment=(preset?.sourceSnapshotId===scenario.sourceSnapshot?.id&&
    (scenario.sourceSnapshot?.id===CN_PUBLIC_BETA_SOURCE_ID||scenario.sourceSnapshot?.id===CN_LIVE_35102511_SOURCE_ID||isCnLive35102511Build(scenario.build)))?
    preset.abyss?.environment:null;
  const roomModifierEntries=environment?.actorModifiers?.length
    ?environment.actorModifiers
    :environment?.actorModifier?[{elementId:environment.actorPropertyElementId,...environment.actorModifier}]:[];
  const roomEffects=roomModifierEntries.flatMap((entry,entryIndex)=>scenario.actors.map((actor,index)=>({
    id:roomModifierEntries.length===1?`abyss-entry:${environment.id}:${actor.id}`:`abyss-entry:${environment.id}:${entry.elementId}:${actor.id}`,
    effectId:`abyss:${entry.elementId}`,
    effectName:environment.name,operation:'apply',targetKind:'actor',targetId:actor.id,timeMs:0,durationMs:null,
    stackMode:'replace',stackDelta:1,maxStacks:1,clearType:64,
    sourceSequencePath:[0,0,entryIndex,index],sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
    sourceIdentity:{asset:`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${entry.elementId}.asset`,
      localId:'0',elementConfigId:entry.elementId,parentElementId:environment.actorBuffId,roomId:preset.abyss.roomId},
    modifiers:[{kind:'battle-property',attributeId:entry.attributeId,bucket:entry.bucket,valueRaw:entry.valueRaw,propertyTags:[],scaleWithStacks:true}],
  })));
  const initialNativeCommands=[...roomEffects,...(actionLayerBindings.buffLifecycleCommands??[]),...buffSkillIndices.commands,...counterDispels.commands];
  const nativeLayers=ownBinding?.nativeLayerState?compileCnNativeLayerState({scenario,binding:ownBinding,loadoutElements:contract.automaticLoadoutElements,actorHpBaselines,
    bound:{...actionLayerBindings,commonMarkGains:boundNativeCommonGains,events:[...(contract.layerInjections??[]),...actionLayerBindings.events]},actionExecutionPlan,
    baseCommands:initialNativeCommands,abyssEnvironment:environment,
    immunityWindows:buffSkillIndices.immunityWindows}):null;
  let replayOwnedJournalRows=new Set(nativeLayers?.journal??[]);
  const syncEntityHealing=()=>{for(let index=healingJournal.length-1;index>=0;index--)if(healingJournal[index].hpPolicy==='source-created-full-hp-no-incoming-reference')healingJournal.splice(index,1);
    healingJournal.push(...nativeLayers?.entityHealingJournal??[]);};
  syncEntityHealing();
  for(const runs of nativeLayers?.nativeCoffinBulletRuns??[]){
    for(const [key,rows]of Object.entries(runs))if(Array.isArray(rows)&&Array.isArray(bulletRuns[key]))bulletRuns[key].push(...rows);
    programRuns.bulletShooters.push(...runs.shooters??[]);
  }
  for(const runs of nativeLayers?.nativeEnemyBulletRuns??[]){
    for(const [key,rows]of Object.entries(runs))if(Array.isArray(rows)&&Array.isArray(bulletRuns[key]))
      bulletRuns[key].push(...rows.map(row=>({...row,nativeEnemyInstanceId:row.nativeEnemyInstanceId??runs.instanceId,
        nativeEnemyCastId:row.nativeEnemyCastId??runs.castId})));
    programRuns.bulletShooters.push(...runs.shooters);
  }
  for(const event of nativeLayers?.shieldEvents??[]){
    if(contract.shieldPolicy!=='native-ordered')throw new Error('本人来源护盾需要原生有序护盾状态');
    if(!actorShieldSettlements.has(event.targetId))actorShieldSettlements.set(event.targetId,createCnShieldSettlement([]));
    const path=`${event.timeMs}|${event.sourceSequencePath.join('.')}`;
    if(shieldEventIds.has(event.id)||shieldEventPaths.has(path))throw new Error('本人来源护盾事件身份或顺序重复');
    shieldEventIds.add(event.id);shieldEventPaths.add(path);shieldEventTimes.add(event.timeMs);orderedShieldEvents.push(event);
  }
  orderedShieldEvents.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  const layerInjections=nativeLayers?{commands:nativeLayers.commands,journal:nativeLayers.journal,commonMarkGains:nativeLayers.commonMarkGains}:compileCnLayerInjections({scenario,
    events:[...(contract.layerInjections??[]),...actionLayerBindings.events],actionExecutionPlan,immunityWindows:buffSkillIndices.immunityWindows,
    commonMarkAcquisition:contract.automaticWindMarks!=null});
  layerInjections.elementFilterJournal=actionLayerBindings.elementFilterJournal??[];
  layerInjections.consumePacks=(nativeLayers?.journal??[]).filter(event=>event.kind==='native-consume-pack');
  layerInjections.sourceLight=ownBinding?.nativeLayerState?.sourceLight?{policy:ownBinding.nativeLayerState.sourceLight,
    hits:nativeLayers?.lightAdditionalHits??[]}:null;
  layerInjections.sourcePlayer=ownBinding?.nativeLayerState?.sourcePlayer?{policy:ownBinding.nativeLayerState.sourcePlayer,
    elements:nativeLayers?.sourcePlayerElements??[]}:null;
  layerInjections.cooldownModifications=nativeLayers?.cooldownModifications??[];
  layerInjections.nativeCoffinCasts=nativeLayers?.nativeCoffinCasts??[];
  if(separatePassive){layerInjections.commands.unshift(...separatePassive.commands);layerInjections.journal.unshift(...separatePassive.journal);}
  const ownReceipts=new Map((ownBinding?.receipts??[]).map(receipt=>[receipt.id,receipt]));
  layerInjections.unhandledActionEffects=[...actionLayerBindings.unhandled,...(nativeLayers?.unhandled??[]),...(separatePassive?.unhandled??[])].map(pending=>{
    const receipt=ownReceipts.get(pending.receiptId);
    return {...pending,actionId:pending.actionId??receipt?.actionId??null,actorId:pending.actorId??receipt?.actorId,
      timeMs:pending.timeMs??receipt?.timeMs};
  });
  const handledOwnSources=new Set((actionLayerBindings.nativeSpApplications??[]).map(request=>`${request.receiptId}|${request.sourceKey}`));
  for(const request of actionLayerBindings.nativeConsumePackApplications??[])if(request.nativePetBulletInstanceId)
    handledOwnSources.add(`${request.receiptId}|${request.sourceKey}`);
  const fullyHandledOwn=event=>event.ownElements.every(ref=>handledOwnSources.has(`${event.id}|${ref.sourceKey}`)||summonedItems.handled.has(`${event.id}|${ref.sourceKey}`)||recoveryBalls.handled.has(`${event.id}|${ref.sourceKey}`));
  bulletRuns.unhandled=bulletRuns.unhandled.filter(event=>event.reason!=='bullet-own-element-binding-required'||!fullyHandledOwn(event));
  for(const event of bulletRuns.ownEvents)if(fullyHandledOwn(event))event.status='bound-to-own-effect-handlers';
  programRuns.events.push(...summonedItems.events,...(nativeLayers?.nativeCoffinPrograms.events??[]),...(nativeLayers?.nativePassivePrograms.events??[]));programRuns.journal.push(...summonedItems.requests);
  programRuns.journal.push(...(nativeLayers?.nativePassiveCasts??[]));
  programRuns.unhandled.push(...(nativeLayers?.nativePassivePrograms.unhandled??[]));
  programRuns.freezeRequests.push(...(nativeLayers?.nativePassivePrograms.freezeRequests??[]));
  if(nativeLayers?.nativePassiveCasts.length)contract.nativeSkillBindings={...contract.nativeSkillBindings,
    passiveOwnedById:Object.fromEntries(nativeLayers.nativePassiveCasts.map(cast=>[cast.id,{actorId:cast.actorId,skillId:cast.skillId,
      owned:{complete:true,levels:{[cast.skillId]:cast.skillLevel}}}]))};
  programRuns.journal.push(...(nativeLayers?.nativeEnemyOutcomes??[]).map(outcome=>({...outcome,kind:'native-enemy-outcome'})));
  programRuns.freezeRequests.push(...nativeLayers?.nativeCoffinFreezeRequests??[]);
  programRuns.freezeRequests.push(...nativeLayers?.nativeEnemyFreezeRequests??[]);
  programRuns.journal.push(...(nativeLayers?.journal??[]).filter(row=>row.kind==='source-freeze-admission'));
  programRuns.journal.push(...(nativeLayers?.nativeEnemyJournal??[]).filter(row=>row.kind==='source-freeze-admission'));
  programRuns.unhandled.push(...nativeLayers?.nativeCoffinPrograms.unhandled??[]);
  programRuns.journal.push(...summonedItems.nativeCoffinApplications.map(request=>{
    const outcome=nativeLayers?.nativeCoffinOutcomes.find(row=>row.instanceId===request.instanceId);
    return {id:request.id,instanceId:request.instanceId,
    kind:'summoned-item-cast',actorId:request.actorId,actionId:request.actionId,timeMs:request.timeMs,sourceSequencePath:request.sourceSequencePath,
    unitId:request.unitId,sourceSkillId:request.sourceSkillId,skillLevel:request.skillLevel,destroyedAtMs:request.destroyedAtMs,
    ...(request.summonLifetimeReference?{summonLifetimeReference:request.summonLifetimeReference}:{}),
    destructionReason:request.destructionReason,policy:'preloaded-common-item-cast-reference',nativeAgent:request.nativeAgent??'CoffinItem',
    attributeSnapshotPolicy:'creation-untagged-owner-properties',instancePending:false,hostPhaseObserved:false,observationIncomplete:true,
    ...Object.fromEntries(['releasedAtMs','releaseSourceSequencePath','friendlyPlacementReference'].filter(key=>outcome?.[key]!=null).map(key=>[key,outcome[key]])),
    ...(request.nativeAgent==='ElfItem'?{motionReference:request.motionReference,
      motionJournal:nativeLayers.journal.filter(row=>row.instanceId===request.instanceId&&
        (row.kind?.startsWith('summoned-motion-')||row.kind?.startsWith('summoned-rotation-'))),
      finalPose:outcome.finalPose,
      lifecyclePending:request.lifecyclePending,lifecycleEvidence:request.lifecycleEvidence,geometryObserved:false}:{} )};}));
  const coffinInstances=summonedItems.nativeCoffinApplications.map(request=>[request.instanceId,{actorId:request.actorId,
    skillIds:request.source.skills.map(skill=>skill.skillId),
    skillSlots:request.item.skillList.split('|').filter(Boolean).map(token=>token.split('#').map(Number)),
    ...(request.origin?{origin:request.origin}:{}),owned:{complete:true,
      levels:Object.fromEntries(request.source.skills.map(skill=>[skill.skillId,request.skillLevel]))}}]);
  if(summonedItems.requests.length||coffinInstances.length)contract.nativeSkillBindings={...contract.nativeSkillBindings,
    instanceOwnedById:Object.fromEntries([...summonedItems.requests.map(request=>[request.instanceId,{actorId:request.actorId,
      skillId:request.skillId,skillSlots:request.skillSlots,owned:{complete:true,levels:{[request.skillId]:request.skillLevel}},
      ...(request.origin?{origin:request.origin}:{})}]),...coffinInstances])};
  const nativeEnemyById=new Map((nativeLayers?.nativeEnemyOutcomes??[]).map(outcome=>{
    const source=summonSources.flatMap(source=>Object.values(source.enemySources??{})).find(source=>source.enemy.id===outcome.unitId);
    if(!source)throw new Error('Enemy实例缺少当前源技能与属性定义');
    return [outcome.instanceId,{actorId:outcome.actorId,source,attributes:outcome.state.attributeSnapshot,
      skillIds:source.skills.map(skill=>skill.skillId),owned:{complete:true,levels:Object.fromEntries(source.skills.map(skill=>[skill.skillId,1]))}}];
  }));
  const packetSkillLogicRows=packet=>{
    if(packet.sourceIdentity?.nativeEnemyInstanceId)
      return nativeEnemyById.get(packet.sourceIdentity.nativeEnemyInstanceId)?.source.sourceTables?.skillsub_logic;
    if(packet.sourceIdentity?.nativePetInstanceId)
      return petCommands?.instances.get(packet.sourceIdentity.nativePetInstanceId)?.source.sourceTables?.skillsub_logic;
    const petItem=petItemsById.get(packet.sourceIdentity?.summonedItemInstanceId);
    if(petItem)return petCommands.instances.get(petItem.origin.nativePetInstanceId)?.source.summonSource.sourceTables.skillsub_logic;
    return ownBinding?.skillLogicRows;
  };
  if(nativeEnemyById.size||petItemsById.size){
    const skills=new Map(contract.nativeSkillBindings.catalog.skills.map(skill=>[skill.skillId,skill]));
    for(const instance of nativeEnemyById.values())for(const skill of instance.source.skills)if(!skills.has(skill.skillId))skills.set(skill.skillId,skill);
    for(const source of petSummonSources)for(const skill of source.skills)if(!skills.has(skill.skillId))skills.set(skill.skillId,skill);
    contract.nativeSkillBindings={...contract.nativeSkillBindings,catalog:{...contract.nativeSkillBindings.catalog,skills:[...skills.values()]},
      enemyOwnedById:Object.fromEntries(nativeEnemyById)};
  }
  const pendingDamageActions=[...(nativeLayers?.nativePassiveCasts??[]).filter(cast=>cast.observationIncomplete).map(cast=>({
    actionId:cast.actionId,actorId:cast.actorId,timeMs:scenario.time.durationMs,sourceKey:cast.sourceKey,
    reason:'native-passive-program-observation-incomplete'})),...summonedItems.requests.filter(request=>request.observationIncomplete).map(request=>({
    actionId:request.actionId,actorId:request.actorId,timeMs:scenario.time.durationMs,sourceKey:request.sourceKey,
    reason:'summoned-item-observation-incomplete'})),...programRuns.bulletShooters.filter(shooter=>!shooter.complete&&!shooter.cancelled).map(shooter=>({
    actionId:shooter.actionId,actorId:shooter.actorId,timeMs:scenario.time.durationMs,sourceKey:shooter.sourceKey,
    reason:'bullet-firing-observation-incomplete'})),
    ...programRuns.unhandled.filter(operation=>operation.phase==='start'&&operation.instruction?.behaviorType==='ConfigSummonBehaviorData'&&
      !behaviorSummons.some(request=>request.sourceKey===operation.sourceKey&&request.actionId===operation.actionId&&request.timeMs===operation.timeMs&&
        (summonedItems.handled.has(request.id)||recoveryBalls.handled.has(request.id))))
    .map(operation=>({actionId:operation.actionId,actorId:scenario.actions.find(action=>action.id===operation.actionId)?.actorId,
      timeMs:operation.timeMs,sourceKey:operation.sourceKey,reason:'summoned-behavior-combat-unimplemented'})),
    ...programRuns.unhandled.filter(operation=>operation.phase==='start'&&operation.instruction?.opcode==='spawn-bullets')
    .map(operation=>({actionId:operation.actionId,actorId:scenario.actions.find(action=>action.id===operation.actionId)?.actorId,
      timeMs:operation.timeMs,sourceKey:operation.sourceKey,reason:'bullet-emission-unimplemented'})),
    ...layerInjections.unhandledActionEffects.filter(pending=>pending.type==='ConfigTSummonElementParams'&&pending.actionId!=null)
    .map(pending=>({actionId:pending.actionId,actorId:pending.actorId,timeMs:pending.timeMs,sourceKey:pending.sourceKey,
      reason:'summoned-combat-unimplemented'})),
    ...bulletRuns.ownEvents.flatMap(event=>event.ownElements
      .filter(element=>element.type==='ConfigTSummonElementParams'&&!summonedItems.handled.has(`${event.id}|${element.sourceKey}`)&&!recoveryBalls.handled.has(`${event.id}|${element.sourceKey}`)).map(element=>({actionId:event.actionId,actorId:event.actorId,timeMs:event.timeMs,
        sourceKey:element.sourceKey,reason:'summoned-combat-unimplemented'})))];
  layerInjections.entryGradeConditions=(actionLayerBindings.entryGradeConditions??[]).filter(e=>!skippedActions.has(e.actionId));
  layerInjections.sourceBuffCommands=[...(separatePassive?.buffCommands??[]),...(actionLayerBindings.buffLifecycleCommands??[]),...(nativeLayers?.buffCommands??[])].filter(c=>!skippedActions.has(c.sourceActionId));
  layerInjections.sourceBuffAcquisitions=(actionLayerBindings.sourceBuffAcquisitions??[]).filter(e=>!skippedActions.has(e.actionId));
  if(contract.automaticWindMarks&&(contract.markTransitions??[]).some(t=>t.element==='wind'))
    throw new Error('CN automatic wind acquisitions cannot mix manual wind transitions');
  let windBinding=contract.automaticWindMarks?.refundObserver?{...contract.automaticWindMarks,
    refundObserver:{...contract.automaticWindMarks.refundObserver,lifecycleEvents:[
      ...(contract.automaticWindMarks.refundObserver.lifecycleEvents??[]),
      ...(actionLayerBindings.refundListenerApplications??[]).filter(e=>!skippedActions.has(e.actionId))]}}:contract.automaticWindMarks;
  const ownWindGains=[...(actionLayerBindings.commonMarkGains??[]),...(layerInjections.commonMarkGains??[]),...buffSkillIndices.commonMarkGains]
    .filter(gain=>gain.element==='wind'&&!skippedActions.has(gain.actionId));
  if(contract.simpleCommonMarks&&(contract.markTransitions??[]).some(transition=>transition.element==='fire'))
    throw new Error('CN automatic fire acquisitions cannot mix manual fire transitions');
  const simpleCommonMarks=compileCnSimpleMarkAcquisitions({scenario,binding:contract.simpleCommonMarks,petRuntime:petCommands,
    gains:[...(actionLayerBindings.commonMarkGains??[]),...(layerInjections.commonMarkGains??[])].filter(gain=>gain.element!=='wind'&&
      (gain.element!=='light'||ownBinding?.nativeLayerState?.sourceLight)&&!skippedActions.has(gain.actionId)),
    consumptions:(nativeLayers?.commonMarkConsumptions??[]).filter(event=>event.element!=='wind'&&(event.element!=='light'||ownBinding?.nativeLayerState?.sourceLight))});
  if(windBinding?.ownAdmissionPolicy!=null){
    if(windBinding.ownAdmissionPolicy!=='source-own-receipts-no-extra-immunity-reference'||Object.keys(windBinding.admissionById??{}).length)
      throw new Error('CN source wind acquisition requires its declared reference without manual admission overrides');
    windBinding={...windBinding,admissionById:Object.fromEntries(ownWindGains.map(gain=>[gain.id,true]))};
  }
  const windGains=compileCnWindMarkGains({scenario,binding:windBinding,petRuntime:petCommands,
    playerSwitchState:programRuns.playerSwitchState,
    requests:[...(contract.windConsumeRequests??[]),...(actionLayerBindings.windConsumeRequests??[])].filter(c=>!skippedActions.has(c.actionId)),
    consumptions:[...(contract.markConsumptions??[]),...(nativeLayers?.commonMarkConsumptions??[])].filter(c=>c.element==='wind'&&!skippedActions.has(c.actionId)),
    gains:ownWindGains});
  if(contract.automaticLightConsumption&&(contract.markConsumptions??[]).some(c=>c.element==='light')) throw new Error('CN automatic light consumes cannot mix manual consumption');
  const lightConsumes=compileCnLightConsumeRequests({scenario,transitions:contract.markTransitions,
    binding:contract.automaticLightMarks,gains:(actionLayerBindings.lightMarkGains??[]).filter(e=>!skippedActions.has(e.actionId)),
    requests:(actionLayerBindings.lightConsumeRequests??[]).filter(e=>!skippedActions.has(e.actionId))});
  lightConsumes.conditions=actionLayerBindings.lightAcquisitionConditions??[];
  if(contract.automaticLightAfterDamage&&(contract.lightAfterDamage!=null||contract.markPeriodicWindows!=null))
    throw new Error('CN automatic light instances cannot mix manually bound windows or callbacks');
  const lightInstances=compileCnLightInstanceWindows({scenario,binding:contract.automaticLightAfterDamage,
    transitions:[...(contract.markTransitions??[]),...lightConsumes.transitions]});
  lightConsumes.instances=lightInstances.windows;
  const periodicWindows=(contract.automaticLightAfterDamage?lightInstances.windows:contract.markPeriodicWindows??[]).filter(e=>!skippedActions.has(e.actionId)).map(w=>{
    if(w.countsFromState===true) return w;
    const end=lightConsumes.transitions.find(t=>t.count===0&&t.timeMs>=w.timeMs&&t.timeMs<=w.endTimeMs);
    if(end&&end.timeMs>=w.firstTickTimeMs&&(end.timeMs-w.firstTickTimeMs)%5000===0)
      throw new Error('CN simultaneous light holding tick and consumption require explicit native phase split');
    return end?{...w,endTimeMs:end.timeMs,includeEndTick:false}:w;
  });
  const sourceMarkExecutions=(nativeLayers?.markExecutions??[]).map(event=>{
    const damage=contract.targetInjections?.contextsByActor?.[event.actorId]?.damage;
    if(!damage)throw new Error('共享印记引爆缺少来源角色面板');
    let timerCounts;
    if(event.countSourcePolicy==='source-latest-consume-record-reference'){
      timerCounts=event.timerUpdates.map((update,index)=>{
        const parameters=Array(26).fill(0);parameters[12]=150;
        const path=[Math.floor(update.timeMs/ownBinding.nativeLayerState.updateClock.stepMs),4,scenario.actors.length,
          ...event.sourceSequencePath,index];
        const count=nativeLayers.resolveProperty({item:{elementType:1,targetType:3,typeInt:-15,prefix:1,isFilter:0,customInt:-12},
          parameters,actorId:event.nativePetInstanceId??event.actorId,timeMs:update.timeMs,sourceSequencePath:path});
        return {timeMs:update.timeMs,count,sourceSequencePath:path};
      });
    }
    return {...event,...(timerCounts?{timerCounts}:{}),damage:{...damage,mode:'overlimit'},
      ...(event.element==='fire'?{dotDamage:{...damage,mode:'overlimit'}}:{}),
      ...(event.element==='light'?{realDamage:{...damage,mode:'real'}}:{})};
  });
  const markEvents=compileCnMarkEvents({scenario,consumptions:[...(contract.markConsumptions ?? []).filter(e=>!skippedActions.has(e.actionId)),...windGains.resolvedConsumptions,...lightConsumes.resolvedConsumptions,...sourceMarkExecutions],
    holdingExecutions:(nativeLayers?.lightAdditionalHits??[]).map(event=>({...event,
      damage:{...contract.targetInjections.contextsByActor[event.actorId].damage,mode:'overlimit'}})),
    petRuntime:petCommands,periodicWindows,lightStateTransitions:[...(contract.markTransitions??[]),...lightConsumes.transitions],elementPropertyIds:contract.elementPropertyIds,
    propertyTagSource:contract.markPropertyTags?.source,elementSources:petNeedsSharedConsume?
      [...new Map([...(petCommands?.objects??[]),...(contract.markPropertyTags?.objects??[])]
        .map(object=>[`${object.source.assetPath}|${object.source.localId}`,object])).values()]:contract.markPropertyTags?.objects,
    elementClock:ownBinding?.nativeLayerState?.updateClock?{...ownBinding.nativeLayerState.updateClock,
      entityOrderIndex:contract.targetInjections?.elementState?.updateClock?.entityOrderIndex??scenario.actors.length}:undefined});
  lightConsumes.additionalHitSchedules=markEvents.lightAdditionalHitSchedules;
  const petFeedbackSp=[...markEvents.petSpRecoveries,...(nativeLayers?.petGeneSpRecoveries??[])];
  if(petCommands)petCommands.directSpRecoveries.push(...petFeedbackSp);
  if(programRuns.events.length&&!contract.targetInjections||programRuns.receipts.length&&!contract.actionLayerBindings)
    throw new Error('CN program output requires target and own effect bindings');
  if(bulletRuns.events.length&&!contract.targetInjections) throw new Error('CN bullet output requires target effect binding');
  const loadoutTargetScopes=scenario.actors.flatMap(a=>(a.cnCultivationAttributes?.loadout?.resolvedEffects??[])
    .flatMap(({profile})=>[profile.nativeAfterDamageProperty&&{program:profile.nativeAfterDamageProperty,rules:profile.rules},
      profile.nativeDamageProperties&&{program:profile.nativeDamageProperties,rules:profile.rules.filter(r=>[1,2].includes(r.eventType)),
        readsWeakBreak:true}].filter(Boolean))),
    loadoutTargetSources=loadoutTargetScopes.flatMap(({program})=>program.targetElementSources??[]),
    loadoutTargetKeys=new Set(loadoutTargetSources.map(ref=>`${ref.source.assetPath}|${ref.source.localId}`)),
    loadoutDefinitions=contract.automaticLoadoutElements?.catalog.nativeElementDefinitions??[],
    loadoutTargetDefinitions=loadoutDefinitions.filter(o=>loadoutTargetKeys.has(`${o.source.assetPath}|${o.source.localId}`));
  if(loadoutTargetScopes.some(({program,rules,readsWeakBreak})=>rules.some(r=>r.conditions.some(c=>c.conditionParam1===12&&
      !(readsWeakBreak&&c.conditionParam2===40)&&!program.targetElementSources?.some(ref=>ref.elementId===c.conditionParam2))))||
      loadoutTargetDefinitions.length!==loadoutTargetKeys.size||loadoutTargetSources.some(ref=>!loadoutTargetDefinitions.some(o=>
      ref.source.assetPath===o.source.assetPath&&ref.source.localId===o.source.localId&&
      o.source.type==='ConfigTBuffElementParams'&&ref.elementId===o.data.fields.elementConfigId)))
    throw new Error('装配目标条件需要当前有限来源定义，不能将未知状态视为0');
  const settledTargetKeys=new Set(scenario.actors.flatMap(actor=>(actor.cnCultivationAttributes?.loadout?.resolvedEffects??[])
    .flatMap(({profile})=>[...(profile.nativeTimedTargetBreak?.elementSources??[]),
      ...(profile.nativeDamageProperties?.requiresTargetState?profile.rules.flatMap(rule=>
        rule.effects.filter(effect=>effect.targetType===1).map(effect=>effect.source)):[])]
      .map(ref=>`${ref.assetPath}|${ref.localId}`))));
  const settledTargetDefinitions=loadoutDefinitions.filter(o=>settledTargetKeys.has(`${o.source.assetPath}|${o.source.localId}`));
  if(settledTargetDefinitions.length!==settledTargetKeys.size)throw new Error('实际目标效果缺少当前来源定义');
  const commonTargetIds=new Set(scenario.actors.flatMap(actor=>(actor.cnCultivationAttributes?.loadout?.resolvedEffects??[])
    .flatMap(e=>e.profile.nativeDamageChainEffects?.commonTargetElementIds??[])));
  const commonTargetDefinitions=commonTargetIds.size?(ownBinding?.objects??[]).filter(o=>{
    const id=o.data.fields.elementConfigId;
    return commonTargetIds.has(id)&&o.source.type==='ConfigTBuffElementParams'&&o.source.localId==='0'&&
      o.source.assetPath===`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset`;
  }):[];
  if(new Set(commonTargetDefinitions.map(o=>o.data.fields.elementConfigId)).size!==commonTargetIds.size)
    throw new Error('伤后目标条件缺少当前共同引爆父元素的定义');
  for(const event of programRuns.events){
    if(event.targetAdmitted&&event.targetId!=null&&event.targetId!==scenario.enemy.id)
      throw new Error(`CN contact-admitted targetId mismatch: event ${event.targetId} vs scenario enemy ${scenario.enemy.id}`);
  }
  const targetBinding=contract.targetInjections?{...contract.targetInjections,
    ...(ownBinding?.targetElementState?{elementState:ownBinding.targetElementState}:{}),
    ...(nativeLayers?.targetBreakSubscriptions.length?{targetBreakSubscriptions:nativeLayers.targetBreakSubscriptions}:{}),
    ...(petCommands?{nativePetCommands:petCommands}:{}),
    ...(nativeEnemyById.size||loadoutTargetDefinitions.length||settledTargetDefinitions.length||commonTargetDefinitions.length||petCommands?{objects:[...new Map([...loadoutTargetDefinitions,...settledTargetDefinitions,...commonTargetDefinitions,...(nativeEnemyById.size?ownBinding.objects:[]),...contract.targetInjections.objects,...petSummonObjects,
      ...(petCommands?.objects??[])]
      .map(object=>[`${object.source.assetPath}|${object.source.localId}`,object])).values()]}:{}),
    events:[...executedInputs(contract.targetInjections.events,'targetEvents'),...programRuns.events,...bulletRuns.events,...(nativeLayers?.consumePackEvents??[]),...(nativeLayers?.nativeEnemyTargetEvents??[]),...(nativeLayers?.triggeredTargetEvents??[])]
      .map(event=>nativeLayers?.targetAdmissions?.[event.id]?{...event,sourceAdmissions:nativeLayers.targetAdmissions[event.id]}:event)}:undefined;
  const resolveTargetActorProperty=query=>{
      if(query.item.typeInt===-19&&[1,3].includes(query.item.targetType)&&query.item.prefix===1&&query.item.isFilter===0&&query.item.customInt===0){
        const grade=ownBinding?.gradeByActor?.[query.actorId];
        if(!Number.isSafeInteger(grade))throw new Error('CN target condition requires source hero grade');
        return grade;
      }
      if(!nativeLayers)throw new Error('CN target condition requires source actor element state');
      return nativeLayers.resolveProperty(query);
    };
  const targetInjections=compileCnTargetInjectionPackets({scenario,binding:targetBinding,skillBindings:contract.nativeSkillBindings,
    resolveActorProperty:resolveTargetActorProperty});
  const petPacketIdentities=new Map([...targetInjections.packets,...markEvents.packets].filter(p=>p.sourceIdentity?.nativePetInstanceId)
    .map(p=>[p.hitKey,p.sourceIdentity]));
  const targetSourceEvents=[];
  const weakBreak=createCnWeakBreakRuntime({scenario,binding:contract.weakBreakReference,clock:worldClock.worldTimeScale,onEnter:event=>{
    dispatchTargetSourceEvent(event);
    if(publicBeta||live)dispatchActualBreak(event);
  }});
  const jointStrikes=(scenario.cnPostCounterInputDerivations??[]).flatMap(row=>{
    if(!row.jointStrike)return [];
    const request=row.jointStrike;
    const stop=petCommands?.stops.find(event=>event.nativePetCommandId===`joint-strike:${request.actionId}`);
    return [{...request,stop}];
  });
  const jointStrikeAt=packet=>jointStrikes.find(request=>packet.targetId===request.targetId&&packet.timeMs>=request.timeMs&&
    (!request.stop||packet.timeMs<request.stop.timeMs||packet.timeMs===request.stop.timeMs&&
      compareSourceSequencePaths(packet.sourceSequencePath,request.stop.sourceSequencePath)<0));
  for(const outcome of nativeLayers?.nativeCoffinOutcomes??[]){
    const targetPending=targetInjections.unhandled.some(row=>row.eventId?.startsWith(outcome.instanceId));
    if(!outcome.mechanicsComplete||targetPending)continue;
    summonedItems.handled.add(outcome.creationRequestId);
    if(outcome.nativeAgent==='ElfItem')layerInjections.unhandledActionEffects=layerInjections.unhandledActionEffects
      .filter(row=>row.receiptId!==outcome.creationRequestId||row.sourceKey!==outcome.sourceKey);
    const creation=behaviorSummons.find(request=>request.id===outcome.creationRequestId);if(creation)creation.instancePending=false;
    for(let index=pendingDamageActions.length-1;index>=0;index--)if(pendingDamageActions[index].reason==='summoned-behavior-combat-unimplemented'&&
      pendingDamageActions[index].actionId===outcome.actionId&&pendingDamageActions[index].sourceKey===outcome.sourceKey)pendingDamageActions.splice(index,1);
    if(outcome.observationIncomplete)pendingDamageActions.push({actionId:outcome.actionId,actorId:outcome.actorId,
      timeMs:scenario.time.durationMs,sourceKey:outcome.sourceKey,reason:'summoned-item-observation-incomplete'});
    const instance=programRuns.journal.find(row=>row.kind==='summoned-item-cast'&&row.instanceId===outcome.instanceId);
    if(instance)instance.observationIncomplete=outcome.observationIncomplete;
  }
  const ownSpRecoveryJournal=[];
  const prepareHealingReceiver=actorId=>{
    const actor=scenario.actors.find(actor=>actor.id===actorId),panel=actor?.cnCultivationAttributes??actor?.cnProtocolAttributes??actor?.cnReferenceAttributes;
    if(!actor)throw new Error('治疗缺少实际接收角色');
    if(!actorHpBaselines[actor.id]){
      const maxHp=panel?.attributes.find(attribute=>attribute.id===5)?.effectiveValue;
      if(!Number.isFinite(maxHp)||maxHp<=0)throw new Error('治疗需要自身生命上限，请启用培养面板或提供参考自身生命');
      actorHpBaselines[actor.id]={initialHp:maxHp,maxHp,source:'source-panel-full-health-reference'};
      actorShieldSettlements.set(actor.id,createCnShieldSettlement([]));
    }
    return actor;
  };
  for(const {origin,runtime}of nativeLayers?.actualOwnerListeners??[])
    if(runtime.ownerDefeat)prepareHealingReceiver(origin.actorId);
  const defeatHealingOrigins=new Map(),petHealingOrigins=new Map();
  const createOwnHealingPacket=request=>{
    const actor=prepareHealingReceiver(request.targetEntityId??request.actorId);
    const sourceActor=scenario.actors.find(actor=>actor.id===request.actorId),sourcePanel=sourceActor.cnCultivationAttributes??sourceActor.cnProtocolAttributes??sourceActor.cnReferenceAttributes;
    const fields=request.element.data.fields,params=fields.formulaParams.fields;
    const defeat=request.nativeDefeat,activation=request.loadoutActivation;
    const petCast=petCommands?.casts.get(request.nativePetCastId);
    if(request.nativePetCastId&&(!petCast||petCast.instanceId!==request.nativePetInstanceId||petCast.ownerActorId!==request.actorId||
      request.actionId!==null||request.timeMs<petCast.startedAtMs))throw new Error('奇波治疗缺少实际施法来源');
    const packet={hitKey:request.id,actorId:actor.id,sourceActorId:request.actorId,actionId:request.actionId,targetId:actor.id,
      timeMs:request.timeMs,sourceSequencePath:request.sourceSequencePath,
      sourceIdentity:{asset:request.element.source.assetPath,localId:request.element.source.localId,elementConfigId:fields.elementConfigId,
        sourceKind:request.healingExecutionPolicy??'native-recovery-owner-injection',
        ...(petCast?{nativePetHealingCastId:petCast.id,nativePetHealingInstanceId:petCast.instanceId}:{}),
        ...(request.loadoutActivation?.profile.nativeBeforeSkillEffects?{nativeLoadoutPolicy:request.loadoutActivation.profile.nativeBeforeSkillEffects.policy,
          skillId:request.loadoutActivation.skillId,skillEntryId:request.loadoutActivation.skillEntryId,skillLevel:request.loadoutActivation.level,
          nativeBeforeSkillEffectsEventId:request.nativeBeforeSkillEffectsEventId}:{}),
        ...(request.loadoutActivation?.profile.nativeAfterSkillEffects?{nativeLoadoutPolicy:request.loadoutActivation.profile.nativeAfterSkillEffects.policy,
          skillId:request.loadoutActivation.skillId,skillEntryId:request.loadoutActivation.skillEntryId,skillLevel:request.loadoutActivation.level,
          nativeAfterSkillEffectsEventId:request.nativeAfterSkillEffectsEventId}:{}),
        ...(defeat?{nativeDefeat:defeat,causedByHitKey:defeat.hitKey,nativeLoadoutPolicy:activation?.profile.nativeOnDefeatEffects?.policy,
          skillId:activation?.skillId,skillEntryId:activation?.skillEntryId,skillLevel:activation?.level,effectName:activation?.displayName}:{}),
        ...(request.sourceTimeTrigger?{timeTrigger:request.sourceTimeTrigger,parentElementId:request.parentElementId}:{}),
        ...(request.teamBuff?{teamBuff:request.teamBuff,parentElementId:request.parentElementId}:{}),
        ...(request.healingSnapshotPolicy?{healingSnapshotPolicy:request.healingSnapshotPolicy}:{}),
        ...(request.levelBinding?{levelBinding:request.levelBinding}:{}),
        ...(request.summonedItemInstanceId?{summonedItemInstanceId:request.summonedItemInstanceId}:{})},healing:{nativeFormula:ownBinding.formulas.find(formula=>formula.id===params.function_2),
        formulaParameters:params.formulaParamValues,
        ...(request.healingExecutionPolicy?{formulaOperandPolicy:request.healingExecutionPolicy==='source-fixed-pet-attack-heal-reference'?
          request.healingExecutionPolicy:['source-direct-own-heal-reference','source-owned-buff-heal-reference','source-after-skill-party-source-heal-reference','source-owner-settled-defeat-heal-reference',
          'source-pet-periodic-heal-reference'].includes(request.healingExecutionPolicy)?
          'source-owner-properties-at-immediate-execution':'source-friendly-recipient-maxhp-reference',sourceActorId:petCast?request.selfEntityId:sourceActor.id,
          sourceInstanceId:request.summonedItemInstanceId}:{}),
        ...(!petCast&&actor.id!==sourceActor.id?{sourceActorId:sourceActor.id,sourceMaxHp:sourcePanel?.attributes.find(attribute=>attribute.id===5)?.effectiveValue??actorHpBaselines[sourceActor.id]?.maxHp}:{}),
        systemHeal:fields.types?.includes(10000)??false,hpProtectionPolicy:'none',miscellaneous:1}};
    if(petCast)petHealingOrigins.set(packet.hitKey,packet.sourceIdentity);
    return packet;
  };
  const healingPackets=(nativeLayers?.healingApplications??[]).map(createOwnHealingPacket);
  const autonomousResourceIdentities=new Map();
  const createOwnSpPacket=request=>{
    const receipt=request.nativeElementGet,heal=request.nativeAfterHeal,actorId=request.resourceReceiverActorId??request.actorId;
    if(receipt)validateCnElementGetSpRequest({request,scenarioActors:scenario.actors});
    if(heal&&(!heal.hitKey||heal.actorId!==request.actorId||heal.actionId!==request.actionId||heal.timeMs!==request.timeMs||
        heal.healerEntityKind==='enemy'||compareSourceSequencePaths(request.sourceSequencePath,heal.sourceSequencePath)<=0))
      throw new Error('治疗后回能必须绑定实际施疗方和同刻回执');
    if(heal?.healerEntityKind==='item'&&contract.nativeSkillBindings?.instanceOwnedById?.[heal.healerEntityId]?.actorId!==heal.actorId)
      throw new Error('召唤物治疗后回能缺少已执行的主人归属');
    const packet={hitKey:request.id,actorId,sourceActorId:request.actorId,
      actionId:request.actionId,targetId:scenario.enemy.id,timeMs:request.timeMs,
      sourceSequencePath:request.sourceSequencePath,sourceIdentity:{asset:request.element.source.assetPath,localId:request.element.source.localId,
        elementConfigId:request.element.data.fields.elementConfigId,recoveryPolicy:request.recoveryPolicy??'source-hero-owner-reference',
        ...(request.sourceTimeTrigger?{timeTrigger:request.sourceTimeTrigger}:{}),
        ...(request.levelBinding?{skillId:request.levelBinding.skillId,effectiveSkillLevel:request.levelBinding.effectiveLevel}:{}),
        ...(request.teamSpCopy?{teamSpCopy:request.teamSpCopy}:{}),
        ...(receipt?{nativeElementGetId:receipt.id,causedByHitKey:request.causedByHitKey??null}:{}),
        ...(heal?{nativeAfterHealEventId:heal.id,causedByHitKey:heal.hitKey,healerEntityId:heal.healerEntityId,receiverEntityId:heal.targetEntityId}:{})},
      energy:{mode:'direct',enhanceable:request.enhancedExecutorReference===true,nativeOwnElement:request,nativeRecovery:request.recovery,
        ...(request.enhancedExecutorReference?{enhancedExecutorActorId:request.targetEntityId??request.actorId}:{})}};
    if((receipt||heal)&&request.actionId===null)autonomousResourceIdentities.set(packet.hitKey,packet.sourceIdentity);
    return packet;
  };
  const afterHeroHeal=request=>request.nativeAfterHeal?.healingReceiverKind==='hero';
  const indexHealSpRequests=requests=>{
    const byHitKey=new Map();
    for(const request of requests)if(afterHeroHeal(request)&&!skippedActions.has(request.actionId)){
      const hitKey=request.nativeAfterHeal.hitKey;
      if(!byHitKey.has(hitKey))byHitKey.set(hitKey,[]);
      byHitKey.get(hitKey).push(request);
    }
    return byHitKey;
  };
  let healSpRequests=indexHealSpRequests(nativeLayers?.nativeSpApplications??[]);
  const ownSpPackets=[...(actionLayerBindings.nativeSpApplications??[]),...(nativeLayers?.nativeSpApplications??[])]
    .filter(request=>!skippedActions.has(request.actionId)&&!afterHeroHeal(request)).map(createOwnSpPacket);
  for(const receipt of petCommands?.directSpRecoveries??[]){
    if(receipt.receiverKind!=='hero')continue;
    const sourceIdentity={asset:receipt.source.assetPath,localId:receipt.source.localId,elementConfigId:receipt.elementId,
      nativePetResourceReceiptId:receipt.id,nativePetResourceCastId:receipt.nativePetCastId,
      nativePetResourceInstanceId:receipt.sourcePetInstanceId,...receipt.levelBinding};
    autonomousResourceIdentities.set(receipt.id,sourceIdentity);
    ownSpPackets.push({hitKey:receipt.id,actorId:receipt.receiverId,sourceActorId:receipt.sourceActorId,actionId:null,
      targetId:scenario.enemy.id,timeMs:receipt.timeMs,sourceSequencePath:receipt.sourceSequencePath,
      sourceIdentity,energy:{mode:'direct',amount:receipt.generated,enhanceable:false}});
  }
  // NPC healing already executes in the native entity world. Hero healing
  // commits in the shared HP ledger and publishes its SP children there.
  const plannedEntityHealSp=new Set(ownSpPackets.filter(packet=>packet.sourceIdentity.nativeAfterHealEventId).map(packet=>packet.hitKey));
  const allPackets=[...contract.packets,...actionCostPackets,...collisionGeneration.packets,...markEvents.packets,...targetInjections.packets,...buffSkillIndices.packets,...ownSpPackets,...healingPackets];
  if(petCommands&&allPackets.some(packet=>packet.incomingDamage))
    throw new Error('当前奇波指挥参考限于无来袭的固定 Boss');
  if(nativeLayers?.shieldEvents.length&&allPackets.some(packet=>packet.incomingDamage))throw new Error('本人来源护盾当前验收限于Boss不攻击场景');
  if(allPackets.some(packet=>packet.incomingDamage)&&scenario.actors.some(actor=>
      actor.cnCultivationAttributes?.loadout?.resolvedEffects.some(a=>a.profile.nativeFixedSceneEffects)))
    throw new Error('当前装配的固定场景声明不允许来袭伤害');
  if(allPackets.some(packet=>packet.incomingDamage)&&scenario.actors.some(actor=>
    actor.cnCultivationAttributes?.loadout?.resolvedEffects.some(a=>a.profile.nativeFixedBattleEffects)))
    throw new Error('在战周期装配的当前场景不包含受击重置执行');
  if(nativeLayers?.commands.some(command=>command.sourceIdentity?.clearPolicy===CN_SKILL_BATTLE_CLEAR_POLICY)&&
      allPackets.some(packet=>packet.incomingDamage))
    throw new Error('技能属性的来源死亡清除仅绑定当前无来袭参考');
  if(allPackets.some(packet=>packet.incomingDamage)&&scenario.actors.some(actor=>
      actor.cnCultivationAttributes?.loadout?.resolvedEffects.some(({profile})=>profile.nativeSwitchProperties&&
        profile.rules.some(rule=>rule.eventType===34&&rule.effects.some(effect=>effect.clearType===66)))))
    throw new Error('切入属性的来源死亡清除仅绑定当前无来袭参考');
  if(allPackets.some(packet=>packet.incomingDamage)&&scenario.actors.some(actor=>
      actor.cnCultivationAttributes?.loadout?.resolvedEffects.some(({profile})=>
        profile.nativeDamageProperties?.rootClearFlags.includes(2)||(profile.nativeCriticalProperties||profile.nativeDamageProperties)&&
        profile.rules.some(rule=>[1,2,25].includes(rule.eventType)&&rule.effects.some(effect=>effect.clearType===66)))))
    throw new Error('伤害属性的来源死亡清除仅绑定当前无来袭参考');
  const lightReactions=contract.automaticLightAfterDamage?lightInstances.reactions:contract.lightAfterDamage==null?[]:Array.isArray(contract.lightAfterDamage)?contract.lightAfterDamage:[contract.lightAfterDamage];
  const lightReactionCandidates=new Map(),lightReactionStates=[];
  const insideLightWindow=(w,timeMs,path)=>(timeMs>w.timeMs||timeMs===w.timeMs&&compareSourceSequencePaths(path,w.sourceSequencePath)>0)&&
    (timeMs<w.endTimeMs||timeMs===w.endTimeMs&&(!w.endSourceSequencePath||compareSourceSequencePaths(path,w.endSourceSequencePath)<0));
  const lightWindowEndsBefore=(a,b)=>a.endTimeMs<b.timeMs||a.endTimeMs===b.timeMs&&a.endSourceSequencePath&&
    compareSourceSequencePaths(a.endSourceSequencePath,b.sourceSequencePath)<=0;
  for(const lightReaction of lightReactions) {
    const lightReactionWindow=periodicWindows.find(w=>w.id===lightReaction.windowId);
    if(lightReaction.policy!=='positive-normal-hp-damage-reference'||!lightReactionWindow?.countsFromState||
        lightReactionWindow.ticks?.length!==0||lightReactionWindow.additionalHitClock||!Array.isArray(lightReaction.updates)||contract.shieldPolicy!=='none'||
        contract.scheduling!=='native-packets'||lightReactionWindow.damage?.mode!=='overlimit'||lightReaction.updates.some(u=>u.kind!=='update'||u.timeMs<lightReactionWindow.timeMs||u.timeMs>lightReactionWindow.endTimeMs))
      throw new Error('CN light settled-hit reference requires an empty explicit window, updates and shield-free policy');
    if(lightReactionWindow.endSourceSequencePath!=null&&(!Array.isArray(lightReactionWindow.endSourceSequencePath)||
        !lightReactionWindow.endSourceSequencePath.length||!lightReactionWindow.endSourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
        lightReactionWindow.timeMs===lightReactionWindow.endTimeMs&&compareSourceSequencePaths(lightReactionWindow.sourceSequencePath,lightReactionWindow.endSourceSequencePath)>=0))
      throw new Error('CN light window end requires a later explicit source position');
    if(lightReactionStates.some(s=>s.window.id===lightReactionWindow.id||s.window.actorId===lightReactionWindow.actorId&&
        !lightWindowEndsBefore(s.window,lightReactionWindow)&&!lightWindowEndsBefore(lightReactionWindow,s.window)))
      throw new Error('CN light instances require distinct nonoverlapping actor windows');
    const reactionState={binding:lightReaction,window:lightReactionWindow,steps:[],updateCursor:0};
    lightReactionStates.push(reactionState);
    let previousLightCount=lightReactionWindow.count;
    const changes=[...(contract.markTransitions??[]),...lightConsumes.transitions].filter(t=>t.element==='light'&&insideLightWindow(lightReactionWindow,t.timeMs,t.sourceSequencePath))
      .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
    for(const change of changes) {
      // StackElement.Combine resets decay (0x258), not additional-hit
      // interval/readiness (0x270/0x278). Re-creation still needs new state.
      if(previousLightCount===0&&change.count>0) throw new Error('CN light settled-hit window must split at a recreated instance');
      previousLightCount=change.count;
    }
    compileCnLightAdditionalHits({...lightReaction,steps:lightReaction.updates});
    if(lightReaction.updates.some(u=>!insideLightWindow(lightReactionWindow,u.timeMs,u.sourceSequencePath)))
      throw new Error('CN light update outside source-bounded instance');
    for(const sourcePacket of [...allPackets]) if(sourcePacket.damage?.mode==='normal'&&sourcePacket.sourceDamageEventsEnabled===true&&
        sourcePacket.actorId===lightReactionWindow.actorId&&insideLightWindow(lightReactionWindow,sourcePacket.timeMs,[...sourcePacket.sourceSequencePath,99])) {
      const hitKey=`${sourcePacket.hitKey}:light-after-damage`;
      lightReactionCandidates.set(sourcePacket.hitKey,{hitKey,state:reactionState});
      allPackets.push({hitKey,actorId:sourcePacket.actorId,actionId:sourcePacket.actionId,targetId:sourcePacket.targetId,timeMs:sourcePacket.timeMs,
        sourceSequencePath:[...sourcePacket.sourceSequencePath,99],sourceIdentity:{asset:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_951.asset',localId:'0'},
        lightParentHitKey:sourcePacket.hitKey,lightReady:false,damage:{...lightReactionWindow.damage,attackRatioBasisPoints:0,damageType:10,elementType:8,armerPenetration:-1,elementCalFactor:10000}});
    }
  }
  for (const window of periodicWindows) {
    if(window.countsFromState===true) continue;
    const changes=[...(contract.markTransitions ?? []),...lightConsumes.transitions].filter(t=>t.element==='light' && t.timeMs>window.timeMs);
    if (changes.some(t=>t.timeMs<window.endTimeMs || (window.includeEndTick && t.timeMs===window.endTimeMs)))
      throw new Error('CN light periodic window crosses a count change; split using native timer context');
  }
  const packets=new Map(),used=new Set();
  const gradeDamageSources=contract.initialHeroGradeElements||contract.actionLayerBindings?.gradeInitialization||contract.automaticLoadoutElements?
    new Map([...(contract.targetInjections?.objects??[]),...petSummonObjects,...(petCommands?.objects??[])].map(o=>[`${o.source.assetPath}|${o.source.localId}`,o])):null;
  const bindPetItemDamage=(packet,item)=>{
    // V2 useSelfSource=false supplies the Item's owner as both attacker and Source.
    const creator=petCommands.instances.get(item.origin.nativePetInstanceId),panel=creator.panel;
    const damage=bindCnPetDamagePanel(packet.damage,creator,packet.damage.elementType);
    const weakness={...packet.weakness,breakValue:panel.get(230),skillMultiplier:panel.get(222)/10000,skillMultiplierRaw:panel.get(222)};
    delete weakness.breakValueSource;
    return {...packet,damage,weakness};
  };
  const registerPacket=packet=>{
    const pet=resolveCnTargetInjectionPetOutput(packet,petCommands);
    const petItem=petItemsById.get(packet.sourceIdentity?.summonedItemInstanceId);
    if(pet&&petPacketIdentities.get(packet.hitKey)!==packet.sourceIdentity)
      throw new Error('奇波命中必须由原生行为与目标准入生成');
    if(packet.damage?.useNativeSkillLevel&&!scenario.actors.some(a=>a.id===packet.actorId&&
        `hero:${a.characterId}`===(contract.nativeSkillBindings?.catalog?.ownerKeysByActorId?.[a.id]??contract.nativeSkillBindings?.catalog?.ownerKey)))
      throw new Error('CN automatic skill level must match its hero owner');
    packet=bindCnSkillDamagePacket(packet,contract.nativeSkillBindings);
    if(petItem)packet=bindPetItemDamage(packet,petItem);
    else if(!pet){
      const boundActor=packet.recordedDamagePanel?{id:packet.actorId,cnReferenceAttributes:packet.recordedDamagePanel}:
        scenario.actors.find(a=>a.id===(packet.energy?.enhancedExecutorActorId??packet.actorId));
      const baseDamageBeforeBind=packet.damage;
      packet=packet.sourceIdentity?.nativeEnemyInstanceId?bindCnEnemyDamagePacket(packet,nativeEnemyById.get(packet.sourceIdentity.nativeEnemyInstanceId),scenario.actors.find(a=>a.id===packet.actorId)):
        bindCnCultivationDamagePacket(packet,boundActor);
      const panel=boundActor?.cnReferenceAttributes?.kind==='captured-opening-panel'?boundActor.cnReferenceAttributes:null;
      if(panel?.propertyPrecision==='float32'&&packet.damage){
        const f32=Math.fround;
        const propertyBounds=panel.propertyBounds??null;
        // BattlePropertyData-3217420.cs:365-368 RefreshBaseProperty does NOT clamp;
        // clamping happens only at GetPropertyValue read time using TDBattleInfo bounds.
        const baseRaw=id=>{
          const row=panel.attributes.find(a=>a.id===id);
          if(!row)return 0;
          if(Number.isFinite(row.baseRawValue))return row.baseRawValue;
          return f32(f32(f32(row.baseValue)*f32(1+f32(row.percent)))+f32(row.extraValue));
        };
        const clampRead=(id,val,isRatio)=>{
          const bound=propertyBounds?.[id];
          if(!bound)return val;
          const clampRatio=bound.ratio??(isRatio?10000:1);
          let out=val;
          if(bound.useMin)out=Math.max(out,f32(bound.min/clampRatio));
          if(bound.useMax)out=Math.min(out,f32(bound.max/clampRatio));
          return out;
        };
        const damage={...packet.damage,propertyPrecision:'float32',propertyBounds};
        if(damage.mode!=='real'){
          const elementId=damage.elementPropertyId;
          const damageUpRaw=f32((baseDamageBeforeBind?.damageUp??0)*10000+baseRaw(21));
          const elementUpRaw=f32((baseDamageBeforeBind?.elementUp??0)*10000+baseRaw(elementId));
          const penetrationRaw=f32((baseDamageBeforeBind?.penetration??0)*10000+baseRaw(29));
          const flatPenRaw=f32((baseDamageBeforeBind?.flatPenetration??0)+baseRaw(107));
          Object.assign(damage,{
            damageUpRaw,damageUp:clampRead(21,f32(damageUpRaw/10000),true),
            elementUpRaw,elementUp:clampRead(elementId,f32(elementUpRaw/10000),true),
            penetrationRaw,penetration:clampRead(29,f32(penetrationRaw/10000),true),
            flatPenetration:flatPenRaw,
          });
          if(damage.mode==='normal'){
            const criRaw=baseRaw(7),criDmgRaw=baseRaw(8);
            damage.criticalChance=clampRead(7,f32(criRaw/10000),false);
            damage.criticalDamage=clampRead(8,f32(criDmgRaw/10000),true);
            if(damage.ordinaryCriticalSample||damage.criticalPolicy==='expected-critical-reference'){
              damage.ordinaryCriticalChanceRaw=criRaw;
              damage.ordinaryCriticalDamageRaw=criDmgRaw;
            }
          }
          if(damage.mode==='overlimit'){
            damage.masteryCriticalChanceRaw=f32((baseDamageBeforeBind?.masteryCriticalChanceRaw??(baseDamageBeforeBind?.masteryCriticalChance??0)*10000)+baseRaw(231));
          }
        }
        packet={...packet,damage};
      }
    }
    if(pet)packet={...packet,autonomousSource:{policy:'source-native-pet-command',actorId:packet.actorId,instanceId:pet.instance.id,
      castId:pet.cast.id,receiptId:pet.cast.command.id}};
    const skillTagsByControlId=contract.automaticLoadoutElements?.catalog?.skillTagsByControlId;
    if(packet.weakness?.skillMultiplierRaw!=null&&contract.nativeSkillBindings&&
        (skillTagsByControlId||petItem||packet.weakness.skillMultiplierRaw!==10000||packet.sourceIdentity?.skillId===0)){
      const action=scenario.actions.find(a=>a.id===packet.actionId),skillId=pet?.cast.controlId??packet.sourceIdentity?.skillId??action?.source?.controlId,
        info=resolveCnNativeSkillInfo({skillId,skillTagsByControlId:packet.sourceIdentity?.nativeEnemyInstanceId||pet||petItem?undefined:skillTagsByControlId,
          skillLogicRows:pet?.instance.source.sourceTables.skillsub_logic??packetSkillLogicRows(packet)});
      // SkillDmgUp returns before reading 222 for skill zero / absent SkillInfo.
      packet={...packet,weakness:{...packet.weakness,skillMultiplier:info.hasSkillInfo?packet.weakness.skillMultiplier:1,
        skillMultiplierRaw:info.hasSkillInfo?packet.weakness.skillMultiplierRaw:10000,nativeSkillInfoBinding:info}};
    }
    if(gradeDamageSources&&packet.damage) {
      const source=(packet.sourceIdentity?.nativeEnemyInstanceId?ownBinding.objects.find(object=>`${object.source.assetPath}|${object.source.localId}`===`${packet.sourceIdentity.asset}|${packet.sourceIdentity.localId}`):
        gradeDamageSources.get(`${packet.sourceIdentity?.asset}|${packet.sourceIdentity?.localId}`)),tags=source?.data?.fields?.types;
      const nativeDamage=source?.source.type==='ConfigTDamageElementParams'||
        pet&&packet.sourceIdentity.sourceTimeTrigger?.dotSnapshot&&source?.source.type==='ConfigTDotDamageElementParams';
      if(!nativeDamage||!Array.isArray(tags)||!tags.every(Number.isSafeInteger)||
          packet.damage.propertyTags!=null&&packet.damage.propertyTags.join('|')!==tags.join('|'))
        throw new Error('CN grade damage events require native element tags without a conflicting override');
      packet={...packet,sourceIdentity:{...packet.sourceIdentity,elementConfigId:source.data.fields.elementConfigId,
        propertyTagSource:'element-types'},damage:{...packet.damage,propertyTags:[...tags]}};
    }
    if((packet.damage||packet.incomingDamage)&&shieldEventTimes.has(packet.timeMs)&&
        (!Array.isArray(packet.sourceSequencePath)||!packet.sourceSequencePath.length||
          !packet.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
          shieldEventPaths.has(`${packet.timeMs}|${packet.sourceSequencePath.join('.')}`)))
      throw new Error('CN same-frame shield/hit ordering requires distinct native source positions');
    if(packet.damage?.masteryCriticalChanceRaw!=null &&
        (!Number.isFinite(packet.damage.masteryCriticalChanceRaw)||packet.damage.masteryCriticalChance!=null))
      throw new Error('CN raw mastery critical baseline cannot mix with a normalized chance');
    if (!packet.hitKey||packets.has(packet.hitKey)||!packet.sourceIdentity?.asset||typeof packet.sourceIdentity?.localId!=='string')
      throw new TypeError('unique CN hit and composite resource identity required');
    if(packet.incomingDamage && (packet.damage||packet.energy||packet.weakness||packet.targetId!==packet.actorId||
        !Array.isArray(packet.sourceSequencePath)||!packet.sourceSequencePath.length||!packet.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
        !actorShieldSettlements.has(packet.targetId)||packet.attackerEnemyId!==scenario.enemy.id||
        !scenario.actions.some(a=>a.id===packet.actionId&&a.actorId===packet.actorId&&a.type==='annotation')))
      throw new Error('CN incoming damage requires enemy attacker, actor baseline and independent receiver annotation');
    if(packet.healing&&(packet.incomingDamage||packet.damage||packet.energy||packet.weakness||packet.targetId!==packet.actorId||
        !actorHpBaselines[packet.targetId]||packet.healing.hpProtectionPolicy!=='none'))
      throw new Error('CN healing requires a separate bound actor HP packet and explicit HP-protection reference');
    const autonomousResource=packet.actionId===null&&autonomousResourceIdentities.get(packet.hitKey)===packet.sourceIdentity;
    const autonomousDefeatHeal=packet.actionId===null&&defeatHealingOrigins.has(packet.hitKey)&&defeatHealingOrigins.get(packet.hitKey)===packet.sourceIdentity;
    const autonomousPetHeal=packet.actionId===null&&packet.healing&&petHealingOrigins.get(packet.hitKey)===packet.sourceIdentity;
    const autonomousRecordedContact=contract.recordedContactAudit?.policy==='recorded-impact-numeric-audit'&&packet.actionId===null&&
      packet.damage&&Number.isSafeInteger(packet.recordedContact?.sourceLine)&&packet.recordedContact.sourceLine>0;
    if (!Number.isInteger(packet.timeMs)||packet.timeMs<0||packet.timeMs>scenario.time.durationMs ||
        !pet&&!isCnAutonomousItemOutput(packet,contract.nativeSkillBindings)&&!autonomousResource&&
          !autonomousDefeatHeal&&!autonomousPetHeal&&!autonomousRecordedContact&&!scenario.actions.some(a=>a.id===packet.actionId && a.actorId===(packet.sourceActorId??packet.actorId)) ||
        !scenario.actors.some(actor=>actor.id===packet.actorId) ||
        packet.sourceActorId!=null&&packet.sourceActorId!==packet.actorId&&!packet.healing&&!packet.energy?.nativeOwnElement&&!autonomousResource ||
        (!packet.incomingDamage&&!packet.healing&&packet.targetId!==scenario.enemy.id))
      throw new TypeError(`CN packet clock or actor/action/target binding invalid: ${JSON.stringify({
        hitKey:packet.hitKey,timeMs:packet.timeMs,actionId:packet.actionId,actorId:packet.actorId,targetId:packet.targetId,
        nativePetInstanceId:packet.sourceIdentity?.nativePetInstanceId})}`);
    if(isCnAutonomousItemOutput(packet,contract.nativeSkillBindings)){
      const instance=contract.nativeSkillBindings.instanceOwnedById[packet.sourceIdentity.summonedItemInstanceId];
      packet={...packet,autonomousSource:{policy:petItem?'source-native-pet-item':'source-first-passive-item',instanceId:packet.sourceIdentity.summonedItemInstanceId,
        actorId:packet.actorId,sourceSkillId:instance.origin.skillId,receiptId:instance.origin.receiptId}};
    }
    if(autonomousResource){
      const {nativeAfterHealEventId:heal,nativePetResourceReceiptId:petReceipt,nativeElementGetId,autoSp}=packet.sourceIdentity;
      packet={...packet,autonomousSource:{policy:heal?'source-native-after-heal-sp':petReceipt?'source-native-pet-sp':
        autoSp?'source-native-auto-sp':'source-native-element-get-sp',
        actorId:packet.actorId,receiptId:heal??petReceipt??nativeElementGetId??packet.hitKey}};
    }
    if(autonomousPetHeal)packet={...packet,autonomousSource:{policy:'source-native-pet-heal',actorId:packet.actorId,
      instanceId:packet.sourceIdentity.nativePetHealingInstanceId,castId:packet.sourceIdentity.nativePetHealingCastId}};
    if(autonomousRecordedContact)packet={...packet,autonomousSource:{policy:'source-recorded-contact',
      actorId:packet.actorId,sourceLine:packet.recordedContact.sourceLine}};
    packets.set(packet.hitKey,packet);
    return packet;
  };
  allPackets.forEach((packet,index)=>{allPackets[index]=registerPacket(packet);});
  for(const event of nativeLayers?.sourceDamageEvents??[]){
    const packet=packets.get(event.hitKey);
    if(!packet?.damage||packet.sourceDamageEventsEnabled!==true||`${packet.sourceIdentity.asset}|${packet.sourceIdentity.localId}`!==event.sourceKey||
        packet.actorId!==event.actorId||packet.targetId!==event.targetId||packet.timeMs!==event.timeMs||
        compareSourceSequencePaths(packet.sourceSequencePath,event.packetSourceSequencePath)!==0||
        packet.damage.propertyTags?.join('|')!==event.tags.join('|'))
      throw new Error('来源AfterDamage没有对应的实际执行伤害包');
  }
  // Preserve the original eligible hit inventory; conditional listeners read
  // the actual target ledger after its same-frame post-damage replay below.
  const skillCastPackets=allPackets.slice();
  for (const [hitKey, packet] of packets) if (['native-actor-base','protocol-attributes'].includes(packet.damage?.attackSource)) {
    const actor = scenario.actors.find(a => a.id === packet.actorId);
    const panel = actor?.cnStaticProperties;
    const protocol=packet.damage.attackSource==='protocol-attributes';
    const attack = protocol?actor?.cnProtocolAttributes?.attributes.find(a=>a.id===1)?.effectiveValue:panel?.knownSourcePanel?.core?.ATK?.effectiveValue;
    if (actor?.staticScope !== packet.damage.attackSource || (!protocol&&!panel?.selectionValid) || !Number.isFinite(attack) ||
        packet.damage.attack != null || packet.damage.attackerLevel != null && packet.damage.attackerLevel !== actor.level)
      throw new Error('CN native actor base requires compiled source panel without conflicting attack or level');
    packets.set(hitKey, { ...packet, damage: { ...packet.damage, attack, attackerLevel: actor.level } });
  }
  for(const [hitKey,packet] of packets) {
    const mastery=['native-actor-base','protocol-attributes'].includes(packet.damage?.masterySource),weakness=['native-actor-base','protocol-attributes'].includes(packet.weakness?.breakValueSource),
      criticalStats=['native-actor-base','protocol-attributes'].includes(packet.damage?.criticalStatsSource);
    if(!mastery&&!weakness&&!criticalStats) continue;
    const actor=scenario.actors.find(a=>a.id===packet.actorId),panel=actor?.cnStaticProperties;
    const base=panel?.staticComponents?.find(c=>c.kind==='native-actor-base');
    const protocol=actor?.staticScope==='protocol-attributes';
    if(protocol) {
      if((criticalStats&&packet.damage.criticalStatsSource!=='protocol-attributes')||(mastery&&packet.damage.masterySource!=='protocol-attributes')||(weakness&&packet.weakness.breakValueSource!=='protocol-attributes'))
        throw new Error('CN protocol combat attributes require matching supported source bindings');
    } else if(actor?.staticScope!=='native-actor-base'||!panel?.selectionValid||!base||
        (criticalStats&&packet.damage.criticalStatsSource!=='native-actor-base')||(mastery&&packet.damage.masterySource!=='native-actor-base')||(weakness&&packet.weakness.breakValueSource!=='native-actor-base'))
      throw new Error('CN native combat attributes require compiled actor base');
    const value=id=>{
      if(protocol) {
        const attribute=actor.cnProtocolAttributes?.attributes.find(a=>a.id===id);
        if(!Number.isFinite(attribute?.effectiveValue))throw new Error('CN protocol combat attribute is unresolved');
        return attribute.effectiveValue;
      }
      const matches=base.attributes.filter(a=>a.id===id);
      if(matches.length!==1||!Number.isFinite(matches[0].value)||base.unresolvedAttributeIds.includes(id))
        throw new Error('CN native combat attribute is unresolved');
      return matches[0].value;
    };
    const result={...packet};
    if(criticalStats) {
      if(packet.damage.mode!=='normal'||['critical','criticalChance','criticalDamage'].some(k=>packet.damage[k]!=null)||
          !Number.isFinite(packet.damage.criticalRandom)||packet.damage.criticalRandom<0||packet.damage.criticalRandom>1)
        throw new Error('CN native critical stats require normal damage and explicit random sample without manual critical values');
      const criticalChance=value(7)/10000,criticalDamage=protocol?value(8):value(8)/10000;
      result.damage={...packet.damage,criticalChance,criticalDamage,critical:packet.damage.criticalRandom<criticalChance};
    }
    if(mastery) {
      if(packet.damage.mode!=='overlimit'||packet.damage.mastery!=null) throw new Error('CN native mastery requires overlimit damage without manual mastery');
      result.damage={...packet.damage,mastery:value(229)};
    }
    if(weakness) {
      if(packet.weakness.breakValue!=null) throw new Error('CN native break value cannot mix manual break value');
      result.weakness={...packet.weakness,breakValue:value(230)};
    }
    packets.set(hitKey,result);
  }
  const equipmentPanels=new Map();
  if(contract.nativeEquipment&&contract.automaticLoadoutElements)throw new Error('CN automatic loadout cannot mix separately compiled equipment');
  const equipmentEventCatalog=contract.nativeEquipment?.effectCatalog??CN_EQUIPMENT_EVENT_EFFECTS;
  const equipmentEvents=contract.nativeEquipment?.events;
  if(contract.nativeEquipment?.receivedHits?.length&&!Array.isArray(equipmentEvents))
    throw new Error('CN received hit records require explicit equipment events');
  const handledDynamicSetSkills=Array.isArray(equipmentEvents)?supportedCnEquipmentSkills(equipmentEventCatalog):[];
  const handledDynamicGradeSkills=Array.isArray(equipmentEvents)?supportedCnEquipmentGradeSkills(equipmentEventCatalog):[];
  const ensureEquipmentPanel=actorId=>{
    if(equipmentPanels.has(actorId)) return;
    const actor=scenario.actors.find(a=>a.id===actorId);
    if(!Array.isArray(actor?.loadout?.nativeEquipment)) throw new Error('CN equipment instances required');
    equipmentPanels.set(actorId,compileCnEquipmentPanel({
      baseAttributes:contract.nativeEquipment?.baseAttributesByActor?.[actorId],
      selections:actor.loadout.nativeEquipment,catalog:contract.nativeEquipment?.catalog,
      additionalSkillEntries:contract.nativeEquipment?.additionalSkillEntriesByActor?.[actorId]??[],handledDynamicSetSkills,handledDynamicGradeSkills}));
  };
  for(const event of equipmentEvents??[]) if(!skippedActions.has(event.sourceActionId)) ensureEquipmentPanel(event.ownerActorId);
  if(contract.nativeEquipment) for(const p of allPackets) if(p.incomingDamage) ensureEquipmentPanel(p.actorId);
  for(const [hitKey,packet] of packets) if(packet.damage?.attackSource==='native-equipment-panel') {
    if(packet.damage.attack!=null) throw new Error('CN equipment attack cannot mix with an explicit final attack');
    ensureEquipmentPanel(packet.actorId);
    const attack=equipmentPanels.get(packet.actorId).core.ATK?.effectiveValue;
    if(!Number.isFinite(attack)) throw new Error('CN equipment attack group missing');
    const delta=equipmentPanels.get(packet.actorId).deltaByAttribute;
    if(packet.damage.mode!=='real' && [51,52,53,54,55,56,57,58,59,60].some(id=>delta[id]) &&
        ![51,52,53,54,55,56,57,58,59,60].includes(packet.damage.elementPropertyId))
      throw new Error('CN equipment elemental damage requires current element-property binding');
    let critical=packet.damage.critical;
    if(delta[7] && packet.damage.mode==='normal') {
      if(!Number.isFinite(packet.damage.criticalChance)||!Number.isFinite(packet.damage.criticalRandom))
        throw new Error('CN equipment critical rate requires chance and random sample');
      critical=packet.damage.criticalRandom<packet.damage.criticalChance+delta[7];
    }
    const damage={...packet.damage,attack,critical,
      criticalChance:(packet.damage.criticalChance??0)+(delta[7]??0),
      criticalDamage:(packet.damage.criticalDamage??1)+(delta[8]??0),
      flatPenetration:(packet.damage.flatPenetration??0)+(delta[107]??0),
      penetration:(packet.damage.penetration??0)+(delta[29]??0),
      damageUp:(packet.damage.damageUp??0)+(delta[21]??0),
      elementUp:(packet.damage.elementUp??0)+(delta[packet.damage.elementPropertyId]??0),
      mastery:(packet.damage.mastery??0)+(delta[229]??0),
      masteryCriticalChance:packet.damage.masteryCriticalChanceRaw==null?(packet.damage.masteryCriticalChance??0)+(delta[231]??0):undefined,
      ...(packet.damage.masteryCriticalChanceRaw==null?{}:{masteryCriticalChanceRaw:packet.damage.masteryCriticalChanceRaw+(delta[231]??0)*10000})};
    let weakness=packet.weakness;
    if(weakness) {
      if(delta[222]&&!Array.isArray(weakness.appliedSkillPropertyIds)) throw new Error('CN equipment weakness tags require explicit binding');
      weakness={...weakness,breakValue:weakness.breakValue+(delta[230]??0),
        skillMultiplier:(weakness.skillMultiplier??1)+(weakness.appliedSkillPropertyIds?.includes(222)?delta[222]??0:0)};
    }
    packets.set(hitKey,{...packet,damage,weakness,
      ...(packet.energy?{energy:{...packet.energy,generalBonus:(packet.energy.generalBonus??0)+(delta[105]??0)}}:{})});
  }
  const equipmentGeneration=Array.isArray(equipmentEvents)?compileCnEquipmentEvents({scenario,catalog:equipmentEventCatalog,events:equipmentEvents,
    receivedHits:contract.nativeEquipment?.receivedHits??[],
    activationsByActor:new Map([...equipmentPanels].map(([id,panel])=>[id,[...panel.equipment.setActivations.filter(a=>a.dynamic),...panel.gradeActivations]])),packets,skippedActions}):{commands:[],journal:[],packets:[]};
  equipmentGeneration.journal.push(...nativeLayers?.nativeLoadoutEvents??[]);
  for(const packet of equipmentGeneration.packets)allPackets.push(registerPacket(packet));
  const clockCounts=new Map();
  for (const p of allPackets) clockCounts.set(p.timeMs,(clockCounts.get(p.timeMs)??0)+1);
  if (contract.scheduling==='native-packets') for (const p of allPackets) {
    if (clockCounts.get(p.timeMs)>1 &&
        (!Array.isArray(p.sourceSequencePath) || !p.sourceSequencePath.length ||
         !p.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)))
      throw new Error('CN simultaneous packets require native source sequence');
  }
  const routedBridgeInputs=[...(contract.automaticActionBridges?.inputs??[]),...(scenario.cnPostCounterBridgeInputs??[])];
  for(const input of routedBridgeInputs) {
    const actorId=scenario.actions.find(a=>a.id===input.actionId)?.actorId;
    assertCnSourceInputAllowed({controls:programRuns.inputControls,actorId,timeMs:input.timeMs,inputType:input.skillEventType===3?input.inputType:1});
  }
  const generatedBridges=contract.automaticActionBridges
    ? bindCnProgramBridges({scenario,operations:programRuns.unhandled,binding:{...contract.automaticActionBridges,
      inputs:routedBridgeInputs}})
    : {bridges:[],unhandled:programRuns.unhandled};
  if(contract.automaticActionBridges&&contract.actionBridges!=null) throw new Error('CN automatic bridges cannot mix manual bridge events');
  const actionBridges=compileCnActionBridges({scenario,bridges:contract.automaticActionBridges?generatedBridges.bridges:contract.actionBridges,actionExecutionPlan});
  if(contract.automaticActionBridges)actionBridges.requests.push(...generatedBridges.interruptRequests);
  if(contract.automaticActionBridges){
    actionBridges.requests.push(...generatedBridges.chargingRequests);
    actionBridges.journal.push(...generatedBridges.chargingJournal);
  }
  const automaticCharging=compileCnAutomaticChargingInputs({scenario,operations:programRuns.unhandled,
    lifecycles:programRuns.mainSkillLifecycles,programs:contract.automaticActionPrograms?.templates.map(t=>t.program),
    journal:programRuns.journal,binding:contract.automaticChargingInputs,
    skillLogicRows:contract.automaticActionBridges?.cooldownSources?.logicRows,
    authoredChargingRequests:generatedBridges.chargingRequests,
    isControllingAt:(actorId,timeMs,path,action)=>{
      const state=programRuns.playerSwitchState??contract.teamSwitchState?.state;
      // A public same-time cast is already routed after the semantic switch.
      // Its frame-zero release belongs to that cast, while older players'
      // later releases retain their actual world phase around the switch.
      if(state&&action?.startMs===timeMs&&contract.teamInputs?.some(input=>input.actionId===action.id))
        return resolveCnPlayerControlAt(state,timeMs)?.actorId===actorId;
      return state?resolveCnPlayerControlAt(state,timeMs,path)?.actorId===actorId:scenario.actors.length===1&&scenario.actors[0].id===actorId;
    }});
  if(contract.automaticChargingInputs){
    if(!live&&contract.automaticActionBridges.inputs.some(input=>input.skillEventType===4&&contract.automaticChargingInputs.inputs.some(entry=>entry.actionId===input.actionId)))
      throw new Error('同一动作不能混合原生与自动Charging输入');
    actionBridges.requests.push(...automaticCharging.requests);actionBridges.journal.push(...automaticCharging.journal);
    actionBridges.chargingPlans=automaticCharging.plans;
    pendingDamageActions.push(...automaticCharging.plans.filter(plan=>plan.status==='source-release-unresolved').map(plan=>({
      actionId:plan.actionId,actorId:plan.actorId,reason:'charging-source-release-unresolved',timeMs:plan.requestedReleaseMs??scenario.time.durationMs})));
  }
  for(const window of programRuns.interruptWindows) {
    const derived=scenario.cnBridgeDerivations?.find(d=>d.requestKind==='interrupt-cast-skill'&&d.sourceActionId===window.actionId&&
      `${d.source.assetPath}|${d.source.localId}`===window.sourceKey);
    if(derived) {window.successorExecutionPending=false;window.successorActionId=derived.actionId;window.cooldownResetPending=derived.cooldownResetPending;}
  }
  for(const derived of scenario.cnBridgeDerivations??[]) {
    const matches=actionBridges.requests.filter(r=>r.sourceActionId===derived.sourceActionId&&r.actorId===derived.actorId&&
      r.targetSkillId===derived.targetSkillId&&r.targetSkillIndex===derived.targetSkillIndex&&r.timeMs===derived.timeMs);
    if(matches.length!==1) throw new Error('CN derived successor lost its executed predecessor request');
  }
  programRuns.unhandled=generatedBridges.unhandled.filter(op=>!programRuns.inputControls||op.instruction?.behaviorType!=='ConfigInputIgnoreData');
  const generatedProperties=contract.automaticActionProperties
    ? bindCnProgramPropertyWindows({scenario,operations:programRuns.unhandled,statesByActor:contract.automaticActionProperties.statesByActor})
    : {windows:[],unhandled:programRuns.unhandled};
  if(generatedProperties.windows.length&&contract.actionPropertyWindows?.length)
    throw new Error('CN automatic properties cannot mix manual property windows');
  const actionProperties=compileCnActionPropertyWindows({scenario,windows:generatedProperties.windows.length?generatedProperties.windows:contract.actionPropertyWindows,actionExecutionPlan});
  programRuns.unhandled=generatedProperties.unhandled;
  let skillIndices=compileCnSkillIndexState({scenario,events:[...(contract.skillIndexEvents??[]),...actionLayerBindings.skillIndexEvents,...counterDispels.skillIndexResets,...buffSkillIndices.events,...(nativeLayers?.skillIndexEvents??[])],actionExecutionPlan,playerSwitchExits:programRuns.playerSwitchExits,timers:contract.skillIndexTimers});
  for(const input of scenario.cnPostCounterInputDerivations??[]){
    if(!input.petGradeForm||skippedActions.has(input.actionId))continue;
    const actionIndex=scenario.actions.findIndex(action=>action.id===input.actionId),action=scenario.actions[actionIndex];
    if(action?.skillId!==10300203||action.actorId!==input.actorId||action.startMs!==input.timeMs)
      throw new Error('红宝石强化普攻缺少实际输入');
    const actual=skillIndices.resolveChange({actorId:action.actorId,skillId:action.skillId,timeMs:action.startMs,
      sourceSequencePath:[action.startMs/contract.independentPrograms.stepMs,1,actionIndex]});
    const expected=input.petGradeForm;
    if(actual?.operation!=='apply'||actual.index!==expected.formIndex||actual.nativePetCastId!==expected.nativePetCastId||
        actual.causedByConsumptionId!==expected.causedByConsumptionId)
      throw new Error('红宝石强化普攻缺少对应的奇波消费技能槽回执');
  }
  layerInjections.cooldownModifications=[...(nativeLayers?.cooldownModifications??[]),...skillIndices.cooldownModifications];
  const resolveSkillProgram=({actorId,skillId,timeMs,sourceSequencePath,catalog,ownedSkillControls})=>{
    const actor=scenario.actors.find(a=>a.id===actorId);
    if(!actor||catalog?.kind!=='cn-native-action-programs'||catalog.build!==(scenario.build??contract.build)||
        (catalog.ownerKeysByActorId?.[actorId]??catalog.ownerKey)!==`hero:${actor.characterId}`||
        !Number.isInteger(timeMs)||timeMs<0||timeMs>scenario.time.durationMs||!Array.isArray(sourceSequencePath)||!sourceSequencePath.length||
        !sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error('CN action selection requires owned source and ordered input');
    const controlId=ownedSkillControls?.[skillId];
    if(!Number.isSafeInteger(controlId)) throw new Error('CN selected skill unavailable');
    const formIndex=skillIndices.resolve({actorId,skillId,timeMs,sourceSequencePath});
    const candidates=catalog.programs.filter(p=>p.controlId===controlId&&p.formIndex===formIndex);
    if(candidates.length!==1) throw new Error('CN selected form missing or ambiguous');
    return {actorId,skillId,controlId,formIndex,startMs:timeMs,program:structuredClone(candidates[0]),executionPending:true};
  };
  const commands=[...roomEffects,...(targetInjections.commands??[]),...layerInjections.sourceBuffCommands,...buffSkillIndices.commands,...actorPropertyEffects.commands,...layerInjections.commands,...counterDispels.commands,...actionProperties.commands,...createCnMarkCommands({scenario,transitions:[...(contract.markTransitions ?? []),...windGains.transitions,...lightConsumes.transitions,...simpleCommonMarks.transitions],
    elementPropertyIds:contract.elementPropertyIds,periodicWindows,lightPolicy:ownBinding?.nativeLayerState?.sourceLight?.policy,
    petRuntime:petCommands}),...markEvents.commands,...equipmentGeneration.commands];
  const effectTimeline=createEffectRuntimeTimeline({scenario,actionExecutionPlan,generatedCommands:commands});
  if(live&&scenario.time.durationMs>0){
    // Live 35102511 in-battle natural auto SP (front attr 110, back attr 226,
    // additive 1 + SPGETUP(105) + SPGETUP_AUTO(227), paused with world localScale).
    // Exact boundaries + 1000ms sparse sampling keeps 30s 3-hero delta counts <= ~150.
    const durationMs=scenario.time.durationMs,sampleIntervalMs=1000;
    const switchState=programRuns.playerSwitchState??contract.teamSwitchState?.state??null;
    const worldScale=worldClock.worldTimeScale??null,scaleStepMs=worldScale?.stepMs??20;
    const sharedBoundaries=[0,durationMs];
    if(switchState)for(const req of switchState.requests??[])if(req.accepted&&Number.isInteger(req.timeMs)&&req.timeMs>=0&&req.timeMs<=durationMs)sharedBoundaries.push(req.timeMs);
    if(worldScale)for(const snap of worldScale.snapshots??[]){
      if(Number.isInteger(snap.timeMs)&&snap.timeMs>=0&&snap.timeMs<=durationMs){
        sharedBoundaries.push(snap.timeMs);
        if(snap.localScale>0&&snap.timeMs>=scaleStepMs)sharedBoundaries.push(snap.timeMs-scaleStepMs);
      }
    }
    for(const action of scenario.actions)if(!skippedActions.has(action.id)&&Number.isInteger(action.startMs)&&action.startMs>=0&&action.startMs<=durationMs)sharedBoundaries.push(action.startMs);
    const effectiveAutoSeconds=(c0,c1)=>{
      if(!worldScale)return (c1-c0)/1000;
      let total=0;
      for(let t=c0;t<c1;){
        const next=Math.min(c1,t+scaleStepMs);
        const scale=worldScale.localScaleAt(next);
        if(scale>0)total+=((next-t)/1000)*scale;
        t=next;
      }
      return total;
    };
    for(const [actorIndex,actor]of scenario.actors.entries()){
      if(actor.initialHp===0)continue;
      const panel=actor.cnCultivationAttributes??actor.cnProtocolAttributes??actor.cnReferenceAttributes;
      const rawFront=panel?.attributes?.find(a=>a.id===110)?.effectiveValue;
      const rawBack=panel?.attributes?.find(a=>a.id===226)?.effectiveValue;
      const frontRate=Number.isFinite(rawFront)&&rawFront>0?rawFront/10000:0;
      const backRate=Number.isFinite(rawBack)&&rawBack>0?rawBack/10000:0;
      if(frontRate<=0&&backRate<=0)continue;
      const rawAutoBonus=panel?.attributes?.find(a=>a.id===227)?.effectiveValue;
      const baseAutoBonus=Number.isFinite(rawAutoBonus)?rawAutoBonus/10000:0;
      const marks=new Set(sharedBoundaries);
      for(const cost of actionCostPackets)if(cost.actorId===actor.id&&cost.timeMs>=0&&cost.timeMs<=durationMs)marks.add(cost.timeMs);
      for(const cmd of commands){
        if(cmd.targetKind!=='actor'||cmd.targetId!==actor.id)continue;
        if(!(cmd.modifiers??[]).some(m=>m.attributeId===105||m.attributeId===227))continue;
        if(Number.isInteger(cmd.timeMs)&&cmd.timeMs>=0&&cmd.timeMs<=durationMs)marks.add(cmd.timeMs);
        if(Number.isFinite(cmd.durationMs)&&cmd.durationMs>0){
          const end=Math.min(durationMs,Math.round(cmd.timeMs+cmd.durationMs));
          if(end>=0&&end<=durationMs)marks.add(end);
        }
      }
      const sorted=[...marks].filter(t=>Number.isInteger(t)&&t>=0&&t<=durationMs).sort((a,b)=>a-b);
      for(let i=0;i<sorted.length-1;i++){
        const a=sorted[i],b=sorted[i+1];
        if(b<=a)continue;
        const controlling=switchState?resolveCnPlayerControlAt(switchState,a)?.actorId:(actorIndex===0?actor.id:null);
        const isFront=controlling===actor.id;
        const ratePerSecond=isFront?frontRate:backRate;
        if(ratePerSecond<=0)continue;
        for(let c0=a;c0<b;){
          const c1=Math.min(b,c0+sampleIntervalMs);
          const tickSeconds=effectiveAutoSeconds(c0,c1);
          if(tickSeconds>0){
            const hitKey=`cn-auto-sp:${actor.id}:${c0}:${c1}`;
            const sourceIdentity={asset:'Assets/ResourcesAssets/Config/NewTable/template_value.json',
              localId:`${actor.id}:auto-sp:${c0}:${c1}`,autoSp:true,fieldRole:isFront?'front':'back'};
            autonomousResourceIdentities.set(hitKey,sourceIdentity);
            allPackets.push(registerPacket({
              hitKey,actorId:actor.id,actionId:null,targetId:scenario.enemy.id,timeMs:c1,
              sourceSequencePath:[0],sourceIdentity,
              energy:{mode:'auto',ratePerSecond,tickSeconds,autoBonus:baseAutoBonus,sampleTimeMs:c1-1,segmentStartMs:c0,segmentEndMs:c1},
            }));
          }
          c0=c1;
        }
      }
    }
  }
  const counterDefinitions=new Map((ownBinding?.objects??[]).filter(object=>object.source.type==='ConfigTBuffElementParams'&&object.data.fields.combineType?.rawValue===4)
    .map(object=>[`cn-native-counter:${object.source.assetPath}|${object.source.localId}`,object]));
  const nativeCounters=effectTimeline.events.filter(event=>counterDefinitions.has(event.effectId)&&event.stackBefore!==event.stackAfter&&
    event.type!=='EFFECT_INHERITED').map(event=>{
    const definition=counterDefinitions.get(event.effectId),field=definition.data.fields;
    return {id:event.eventId,actorId:event.targetId,actionId:event.actionId,timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
      kind:event.type,elementId:field.elementConfigId,effectName:field.elementNameVS?.value??String(field.elementConfigId),
      before:event.stackBefore,after:event.stackAfter,maxStacks:field.combineNumber};
  });
  const captureIndependentAttributes=()=>compileCnIndependentAttributeSnapshots({effectTimeline,policy:contract.independentPrograms,
    requests:programRuns.journal.filter(j=>['independent-skill-request','summoned-item-cast'].includes(j.kind)&&!j.instancePending),
    capturePetItemAttributes:(request,effects)=>{
      const owner=petCommands.instances.get(request.origin.nativePetInstanceId);
      const attributes=Object.fromEntries([...owner.panel.keys()].filter(id=>id<1000).map(id=>[id,
        qToFloat32(nativeLayers.resolveActorUntaggedAttributeQ16(owner.id,id,effects))]));
      for(const {attributeId,mode,value}of request.attributeOverrides)attributes[attributeId]=
        mode==='constant'?Math.fround(value):Math.fround(attributes[attributeId]*Math.fround(value));
      return attributes;
    }});
  const independentAttributeSnapshots=captureIndependentAttributes();
  const refreshRuntimeEffects=()=>{
      Object.assign(effectTimeline,createEffectRuntimeTimeline({scenario,actionExecutionPlan,generatedCommands:commands}));
      const refreshed=captureIndependentAttributes();
      independentAttributeSnapshots.byId=refreshed.byId;
      independentAttributeSnapshots.journal.splice(0,independentAttributeSnapshots.journal.length,...refreshed.journal);
  };
  const applyRuntimeCommands=extra=>{commands.push(...extra);refreshRuntimeEffects();};
  const dispatchTargetSourceEvent=event=>{
    targetSourceEvents.push(event);
    replayTargetEffects();
  };
  const summonTriggerJournal=[],summonApplications=[],summonFireGains=[],summonUsed=new Set(),summonEndCommands=new Map();
  const summonSample=createCnElementReferenceRandom(12345);
  const summonNodes=new Map([...(ownBinding?.objects??[]),...(targetBinding?.objects??[])].map(object=>[object.key??`${object.source.assetPath}|${object.source.localId}`,object]));
  let nativeCommandIds=new Set([...(nativeLayers?.commands??[]),...(nativeLayers?.buffCommands??[])].map(command=>command.id));
  const itemTargetEffects=[],nativeEntityDamageSeen=new Set();
  const afterDamageReceiverPath=(packet,forwarded=false)=>[...packet.sourceSequencePath,1,forwarded?1:0];
  const isFixedTargetEffect=event=>!!event.nativeFixedPetPassive;
  const staticTargetEvents=targetBinding?.events.filter(event=>!isFixedTargetEffect(event));
  let targetCommandIds=new Set((targetInjections.commands??[]).map(command=>command.id)),
    settledTargetEffects=targetBinding?.events.filter(isFixedTargetEffect)??[];
  const replayTargetEffects=()=>{
    const replay=compileCnTargetInjectionPackets({scenario,binding:{...targetBinding,events:[...staticTargetEvents,...itemTargetEffects,...settledTargetEffects],
      sourceEvents:[...(targetBinding.sourceEvents??[]),...targetSourceEvents]},
      skillBindings:contract.nativeSkillBindings,resolveActorProperty:resolveTargetActorProperty});
    const expected=new Set(targetInjections.packets.map(packet=>packet.hitKey));
    const added=replay.packets.filter(packet=>!expected.has(packet.hitKey));
    const replayIds=new Set(replay.packets.map(packet=>packet.hitKey));
    const removed=targetInjections.packets.filter(packet=>!replayIds.has(packet.hitKey));
    const settledSource=settledNativeDamage?.source,sourcePath=settledSource?.sourceSequencePath;
    const fixedPetDamage=packet=>packet.sourceIdentity?.nativeFixedPetPassive&&settledSource&&
      (packet.timeMs>settledSource.timeMs||packet.timeMs===settledSource.timeMs&&
        compareSourceSequencePaths(packet.sourceSequencePath,sourcePath)>0);
    const readPetDotCover=packet=>{
      const identity=packet.sourceIdentity,trigger=identity?.sourceTimeTrigger;
      if(!settledSource||packet.timeMs<=settledSource.timeMs||!identity.nativePetCastId||!identity.nativePetInstanceId||
          trigger?.policy!=='source-target-dot-loop-reference'||trigger.elementId!==identity.elementConfigId)return null;
      const removal=replay.journal.find(row=>row.kind==='target-element-remove'&&row.reason==='cover-replaced'&&
        row.id===`${identity.sourceListenerId}:cover-replaced`&&row.timeMs===settledSource.timeMs&&row.elementId===trigger.elementId);
      if(!removal)return null;
      const application=replay.journal.find(row=>row.kind==='target-dot-apply'&&row.effectId===removal.effectId&&
        row.timeMs===removal.timeMs&&row.elementId===removal.elementId&&row.causedByHitKey===settledSource.hitKey&&
        row.nativePetCastId&&row.nativePetInstanceId&&
        compareSourceSequencePaths(row.sourceSequencePath,removal.sourceSequencePath)===0);
      return application?{application,removal}:null;
    };
    const dotCovers=new Map(removed.map(packet=>[packet.hitKey,readPetDotCover(packet)]).filter(([,cover])=>cover));
    const updatePetDamage=(hitKey,previous,next)=>{
      const pending=settledNativeDamage.petDamageChanges;
      pending.set(hitKey,{...pending.get(hitKey),previous:pending.has(hitKey)?pending.get(hitKey).previous:previous,next,
        ...(dotCovers.has(hitKey)?{dotCover:dotCovers.get(hitKey)}:{})});
    };
    if(replayIds.size!==replay.packets.length||removed.some(packet=>!fixedPetDamage(packet)&&!dotCovers.has(packet.hitKey)))
      throw new Error('Post-damage target effects changed source hit admission and require timeline recompilation');
    if(removed.length){
      const removedIds=new Set(removed.map(packet=>packet.hitKey));
      for(const list of [allPackets,targetInjections.packets])
        for(let index=list.length-1;index>=0;index--)if(removedIds.has(list[index].hitKey))list.splice(index,1);
      for(const packet of removed){
        packets.delete(packet.hitKey);petPacketIdentities.delete(packet.hitKey);
        updatePetDamage(packet.hitKey,packet,null);
      }
    }
    if(added.length){
      const petTriggeredEvents=settledTargetEffects.filter(event=>event.nativePetDamage?.targetId!=null);
      for(const packet of added){
        if(fixedPetDamage(packet)){
          petPacketIdentities.set(packet.hitKey,packet.sourceIdentity);
          const registered=registerPacket(packet);
          allPackets.push(registered);targetInjections.packets.push(registered);
          updatePetDamage(registered.hitKey,null,registered);
          continue;
        }
        const matched=petTriggeredEvents.find(event=>event.id===packet.sourceIdentity?.targetEventId||
          event.timeMs===packet.timeMs&&event.sourceSequencePath?.every((part,index)=>packet.sourceSequencePath?.[index]===part));
        if(!matched||!settledSource||!sourcePath?.length||packet.timeMs!==settledSource.timeMs||
            !sourcePath.every((part,index)=>packet.sourceSequencePath?.[index]===part))
          throw new Error('Post-damage target effects changed source hit admission and require timeline recompilation');
        const registered=registerPacket(packet);
        allPackets.push(registered);targetInjections.packets.push(registered);settledNativeDamage.packets.push(registered);
      }
    }
    for(let index=commands.length-1;index>=0;index--)if(targetCommandIds.has(commands[index].id))commands.splice(index,1);
    commands.push(...replay.commands);targetCommandIds=new Set(replay.commands.map(command=>command.id));
    for(const key of ['commands','journal','unhandled','rejectedDamageHits'])if(Array.isArray(targetInjections[key]))
      targetInjections[key].splice(0,targetInjections[key].length,...(replay[key]??[]));
    targetInjections.readElementCountAt=replay.readElementCountAt;
    refreshRuntimeEffects();
  };
  const afterNativeEntityDamageHp=(packet,{forwarded=false}={})=>{
    if(packet.sourceIdentity?.nativePetInstanceId||petItemsById.has(packet.sourceIdentity?.summonedItemInstanceId)||packet.sourceDamageEventsEnabled!==true)return;
    const enemyInstanceId=packet.sourceIdentity?.nativeEnemyInstanceId,itemInstanceId=packet.sourceIdentity?.summonedItemInstanceId,
      instanceId=enemyInstanceId??itemInstanceId;
    // The same Item hit can notify two receivers, in two separate phases.
    // Enemy instances do not forward their events to their creator.
    const itemOwner=itemInstanceId?contract.nativeSkillBindings?.instanceOwnedById?.[itemInstanceId]?.actorId:null;
    if(forwarded&&(enemyInstanceId||!itemInstanceId||itemOwner!==packet.actorId))return;
    const receiver=forwarded?itemOwner:instanceId??packet.actorId,receiptKey=`${forwarded?1:0}:${packet.hitKey}`;
    if(nativeEntityDamageSeen.has(receiptKey))return;
    nativeEntityDamageSeen.add(receiptKey);
    const damage=summonNodes.get(`${packet.sourceIdentity.asset}|${packet.sourceIdentity.localId}`);
    if(!damage||packet.targetId!==scenario.enemy.id)return;
    let changed=false;
    const listeners=[...(nativeLayers?.coffinDamageListeners??[]),...(nativeLayers?.enemyDamageListeners??[]),...(nativeLayers?.actorDamageListeners??[])].sort((a,b)=>a.order-b.order);
    for(const listener of listeners){
      const {origin,runtime,endMs}=listener;
      if(runtime.actorDamage&&receiver!==packet.actorId)continue;
      if((origin.targetEntityId??origin.actorId)!==receiver||packet.timeMs<origin.timeMs||packet.timeMs===origin.timeMs&&
          compareSourceSequencePaths(packet.sourceSequencePath,origin.sourceSequencePath)<=0||packet.timeMs>endMs||
          packet.timeMs===endMs&&(!listener.endSourceSequencePath||compareSourceSequencePaths(packet.sourceSequencePath,listener.endSourceSequencePath)>=0))continue;
      const event={id:`${packet.hitKey}:${runtime.actorDamage?'actor':enemyInstanceId?'enemy':'coffin'}-after-damage:${receiver}:listener:${listener.order}`,eventType:2,elementId:damage.data.fields.elementConfigId,
        damageType:packet.damage.damageType,damageElementalType:packet.damage.elementType,
        tags:damage.data.fields.types,skillId:packet.sourceIdentity.skillId,battleTimeSeconds:packet.timeMs/1000,
        sourceSequencePath:[...afterDamageReceiverPath(packet,forwarded),listener.order]};
      if(runtime.damageSkillSlot||runtime.actorDamage&&origin.sourceTimeTrigger)Object.assign(event,resolveCnDamageSkillReference({packet,action:scenario.actions.find(a=>a.id===packet.actionId),
        actor:scenario.actors.find(a=>a.id===packet.actorId),skillTagsByControlId:contract.automaticLoadoutElements?.catalog?.skillTagsByControlId,
        skillLogicRows:packetSkillLogicRows(packet),skillBindings:contract.nativeSkillBindings}));
      const timeWindow=origin.sourceTimeTrigger?{timeTrigger:origin.sourceTimeTrigger,listenerOpenedAtMs:origin.timeMs,listenerEndMs:endMs}:{};
      event.hasTargetElement=elementId=>{
        if(typeof targetInjections.readElementCountAt!=='function')throw new Error('伤后目标元素条件尚未绑定实际目标状态');
        return (weakBreak?.readElementCountAt({elementId,timeMs:packet.timeMs,sourceSequencePath:event.sourceSequencePath})??0)+
          targetInjections.readElementCountAt({elementId,timeMs:packet.timeMs,sourceSequencePath:event.sourceSequencePath,
          activeEffects:resolveActiveEffectsAt(effectTimeline,packet.timeMs,{targetKind:'enemy',targetId:packet.targetId,
            calculatorOnly:true,settlingSourceSequencePath:event.sourceSequencePath})})>0;
      };
      const result=runtime.execute(event);
      const triggerJournal=runtime.actorDamage?layerInjections.journal:summonTriggerJournal;
      triggerJournal.push({id:`${origin.id}:${event.id}`,kind:runtime.actorDamage?'native-owner-event-trigger':enemyInstanceId?'native-enemy-target-property-trigger':'summoned-item-target-property-trigger',actorId:packet.actorId,
        actionId:packet.actionId,timeMs:packet.timeMs,sourceSequencePath:event.sourceSequencePath,instanceId,eventEntityId:receiver,causedByHitKey:packet.hitKey,
        eventType:2,elementId:origin.element.data.fields.elementConfigId,damageElementId:event.elementId,
        damageType:event.damageType,damageElementalType:event.damageElementalType,passed:result.passed,reason:result.reason,triggerCount:result.count,
        ...(runtime.damageSkillSlot?{damageSkillId:event.skillId,skillSlot:event.skillSlot,skillTags:event.skillTags,slotPolicy:event.slotPolicy}:{}),...timeWindow});
      if(runtime.actorDamage&&result.passed)triggerJournal.push({id:`${origin.id}:${event.id}:marker`,kind:'native-after-damage-marker',
        actorId:packet.actorId,actionId:packet.actionId,timeMs:packet.timeMs,sourceSequencePath:event.sourceSequencePath,
        elementId:origin.element.data.fields.elementConfigId,damageElementId:event.elementId,causedByHitKey:packet.hitKey,
        injectedElementIds:result.injections.map(injection=>injection.element.data.fields.elementConfigId),policy:runtime.policy,
        effectName:result.injections.map(injection=>`${{0:'自身',1:'目标',15:'全队'}[injection.effectTargetType]}：${describeCnNativeProperty({
          attributeId:injection.element.data.fields.attributeID.rawValue,calculateType:injection.element.data.fields.calculateType.rawValue,
          propertyTags:injection.element.data.fields.defaultPropertyTags})}`).join('；')});
      for(const injection of result.injections??[]){
        const source=injection.element.source;
        if(runtime.actorDamage&&[0,15].includes(injection.effectTargetType)){
          const recipients=injection.effectTargetType===15?resolveCnLocalHeroRecipients(scenario.actors,{actorHpBaselines}):[receiver];
          const owned=origin.sourceTimeTrigger&&origin.ownedLevelParameters;
          const {element,...levelBinding}=owned?bindCnOwnedElementLevelParameters({element:injection.element,...owned}):{element:injection.element};
          for(const [recipientIndex,recipient]of recipients.entries()){
          const propertyEvent={...origin,...injection,id:injection.effectTargetType===15?`${injection.id}:hero:${recipient}`:injection.id,
            actorId:packet.actorId,actionId:packet.actionId,timeMs:packet.timeMs,targetEntityId:recipient,
            selfEntityId:origin.selfEntityId??origin.actorId,sourceEntityId:origin.sourceEntityId??origin.actorId,
            sourceSequencePath:[...injection.sourceSequencePath,recipientIndex],targetRandomSamples:{0:summonSample()},
            element,sourceListenerId:origin.id,causedByHitKey:packet.hitKey,...(owned?{levelBinding}:{})};
          const compiled=compileCnNativeActorPropertyInjection({scenario,event:propertyEvent,element,layerCount:1,index:0,
            clock:ownBinding.nativeLayerState.updateClock,effectTimeline,evaluate:(id,parameters)=>{
              const programs=ownBinding.formulas.filter(program=>program.id===id);
              if(programs.length!==1)throw new Error('伤后属性缺少唯一当前来源公式');
              return evaluateCnNativeFormula({program:programs[0],parameters,
                resolveProperty:item=>nativeLayers.resolveProperty({item,event:propertyEvent,parameters,actorId:recipient,effectTimeline,
                  timeMs:packet.timeMs,sourceSequencePath:propertyEvent.sourceSequencePath})});
            }});
          layerInjections.journal.push({...compiled.journal,selfEntityId:propertyEvent.selfEntityId,sourceEntityId:propertyEvent.sourceEntityId,
            sourceListenerId:origin.id,causedByHitKey:packet.hitKey,recordPolicy:'source-after-hp-property-injection',
            ...(element.data.fields.formulaParams.fields.function_1!==1?{admissionCondition:compiled.journal.condition}:{}),
            ...(owned?{levelBinding}:{}),...timeWindow});
          if(compiled.command){
            const command=annotateCnNativeLoadoutEffect(compiled.command,propertyEvent);
            if(propertyEvent.loadoutActivation)command.sourceIdentity.elementLifetime=compiled.journal.lifetime;
            applyRuntimeCommands([command]);
          }
          }
          continue;
        }
        if(runtime.actorDamage&&injection.effectTargetType!==1)throw new Error('普通角色伤后属性需要明确Self/Target收件人');
        itemTargetEffects.push({id:injection.id,actorId:packet.actorId,actionId:packet.actionId,skillId:packet.sourceIdentity.skillId,
          timeMs:packet.timeMs,battleTimeSeconds:event.battleTimeSeconds,sourceSequencePath:injection.sourceSequencePath,targetAdmitted:true,
          ...(enemyInstanceId?{nativeEnemyInstanceId:enemyInstanceId,selfEntityId:origin.selfEntityId,sourceEntityId:origin.sourceEntityId}:
            instanceId?{summonedItemInstanceId:instanceId}:{selfEntityId:packet.actorId,sourceEntityId:packet.actorId}),targetElements:[{elementId:injection.element.data.fields.elementConfigId,
            sourceKey:`${source.assetPath}|${source.localId}`,type:source.type,resolved:true}]});
        changed=true;
      }
      if(runtime.actorDamage&&result.finished){
        const path=[...event.sourceSequencePath,result.injections.length];
        listener.endMs=packet.timeMs;listener.endSourceSequencePath=path;
        applyRuntimeCommands([{...listener.command,id:`${event.id}:listener-finished`,operation:'remove',timeMs:packet.timeMs,
          sourceSequencePath:path,modifiers:[],stackDelta:0}]);
      }
    }
    if(changed)replayTargetEffects();
  };
  // Existing native callback replay also admits equipment properties only after
  // their real HP/weakness settlement, retaining the same clocks and instances.
  let settledNativeDamage=null;
  const beforeCriticalPetDamageChanges=new Map();
  const actualOwnerReceipts=[],seenHeroDamageReceipts=new Set(),pendingDefeats=new Map();
  let plannedOwnerDamage=null;
  const planFallback=message=>Object.assign(new Error(message),{code:CN_CONSTANT_BEFORE_DAMAGE_PLAN_FALLBACK});
  const replayNativeCallbackApplications=()=>{
    // Calculator-phase HP/time observers append to the same journal. A fresh
    // native-world replay replaces only its own rows, retaining those receipts.
    const observedJournalRows=nativeLayers.journal.filter(row=>!replayOwnedJournalRows.has(row));
    const buff=summonApplications.filter(event=>event.element.source.type==='ConfigTBuffElementParams');
    const properties=summonApplications.filter(event=>event.element.source.type==='ConfigTChangePropertyElementParams');
    const replay=compileCnNativeLayerState({scenario,binding:{...ownBinding,objects:[...summonNodes.values()]},loadoutElements:contract.automaticLoadoutElements,actorHpBaselines,
      actualOwnerReceipts,
      bound:{...actionLayerBindings,events:[...(contract.layerInjections??[]),...actionLayerBindings.events],
        commonMarkGains:[...boundNativeCommonGains,...summonFireGains],
        nativeBuffApplications:[...(actionLayerBindings.nativeBuffApplications??[]),...buff],
        nativePropertyApplications:[...(actionLayerBindings.nativePropertyApplications??[]),...properties]},actionExecutionPlan,
      baseCommands:[...initialNativeCommands,...summonEndCommands.values()],abyssEnvironment:environment,
      immunityWindows:buffSkillIndices.immunityWindows});
    if(replay.unhandled.some(event=>summonApplications.some(application=>event.id===application.id)))
      throw new Error('CN native callback contains unbound effects');
    healSpRequests=indexHealSpRequests(replay.nativeSpApplications);
    const replayedEntityHealSp=replay.nativeSpApplications.filter(request=>request.nativeAfterHeal&&!afterHeroHeal(request)&&!skippedActions.has(request.actionId));
    if(replayedEntityHealSp.length!==plannedEntityHealSp.size||replayedEntityHealSp.some(request=>!plannedEntityHealSp.has(request.id)))
      throw new Error('结算回调改变了已排定的非英雄受疗回能顺序');
    for(const request of replay.nativeSpApplications){
      if(afterHeroHeal(request)||!request.nativeElementGet||packets.has(request.id)||skippedActions.has(request.actionId))continue;
      const settledSource=settledNativeDamage?.source;
      const path=settledSource?.sourceSequencePath;
      if(!path?.length||request.causedByHitKey!==settledSource.hitKey||request.timeMs!==settledSource.timeMs||
          request.actorId!==(settledSource.sourceActorId??settledSource.actorId)||request.sourceSequencePath.length<=path.length||
          !path.every((part,index)=>request.sourceSequencePath[index]===part))
        throw new Error('回调回能必须跟随已结算来源的同刻原生顺序');
      const packet=registerPacket(createOwnSpPacket(request));
      allPackets.push(packet);ownSpPackets.push(packet);settledNativeDamage.packets.push(packet);
    }
    for(const request of replay.healingApplications){
      if(!request.nativeDefeat||packets.has(request.id)||skippedActions.has(request.actionId))continue;
      const settledSource=settledNativeDamage?.source,path=settledSource?.sourceSequencePath;
      if(!path?.length||request.nativeDefeat!==settledNativeDamage.defeat||request.nativeDefeat.hitKey!==settledSource.hitKey||
          request.actorId!==request.nativeDefeat.killerActorId||request.targetEntityId!==request.actorId||request.timeMs!==settledSource.timeMs||
          request.sourceSequencePath.length<=path.length||!path.every((part,index)=>request.sourceSequencePath[index]===part))
        throw new Error('击杀治疗需要刚完成的同刻死亡和实际击杀归属');
      const heal=createOwnHealingPacket(request);
      defeatHealingOrigins.set(heal.hitKey,heal.sourceIdentity);
      const packet=registerPacket(heal);
      allPackets.push(packet);healingPackets.push(packet);settledNativeDamage.packets.push(packet);
    }
    const previousNativeIds=nativeCommandIds;
    for(let index=commands.length-1;index>=0;index--)if(previousNativeIds.has(commands[index].id))commands.splice(index,1);
    commands.push(...replay.buffCommands,...replay.commands,...summonEndCommands.values());
    nativeCommandIds=new Set([...replay.buffCommands,...replay.commands,...summonEndCommands.values()].map(command=>command.id));
    // Replace the native world's previous contribution by ownership. New
    // effect payloads must not need a second list of journal kinds to replay.
    const previousNativeRows=new Set(nativeLayers.nativeLoadoutEvents);
    for(let index=equipmentGeneration.journal.length-1;index>=0;index--)
      if(previousNativeRows.has(equipmentGeneration.journal[index]))equipmentGeneration.journal.splice(index,1);
    equipmentGeneration.journal.push(...replay.nativeLoadoutEvents);
    for(const key of ['commands','journal','nativeLoadoutEvents','commonMarkGains','buffCommands','buffJournal','unhandled','healingApplications','entityHealingJournal','actualOwnerListeners','targetBreakSubscriptions','petSkillRequests','petSkillIndexRequests'])
      nativeLayers[key].splice(0,nativeLayers[key].length,...replay[key],...(key==='journal'?observedJournalRows:[]));
    replayOwnedJournalRows=new Set(replay.journal);
    syncEntityHealing();
    nativeLayers.resolveProperty=replay.resolveProperty;
    nativeLayers.readLoadoutOwnerElementCountAt=replay.readLoadoutOwnerElementCountAt;
    layerInjections.sourceBuffCommands=layerInjections.sourceBuffCommands.filter(command=>!previousNativeIds.has(command.id));
    layerInjections.sourceBuffCommands.push(...replay.buffCommands);
    if(summonFireGains.length){
      const marks=compileCnSimpleMarkAcquisitions({scenario,binding:contract.simpleCommonMarks,petRuntime:petCommands,gains:[
        ...(actionLayerBindings.commonMarkGains??[]),...replay.commonMarkGains,...summonFireGains]
        .filter(gain=>gain.element==='fire'&&!skippedActions.has(gain.actionId))});
      for(let index=commands.length-1;index>=0;index--)if(commands[index].effectId==='cn-mark:fire:holding')commands.splice(index,1);
      commands.push(...createCnMarkCommands({scenario,transitions:marks.transitions,elementPropertyIds:contract.elementPropertyIds,periodicWindows,
        petRuntime:petCommands}));
      simpleCommonMarks.transitions.splice(0,simpleCommonMarks.transitions.length,...marks.transitions);
      simpleCommonMarks.journal.splice(0,simpleCommonMarks.journal.length,...marks.journal);
    }
    // Committed owner or pet damage can apply a property/effect to its actual victim.
    // Feed that request back through the same target inventory as hero skills.
    const targets=replay.triggeredTargetEvents.filter(event=>
      event.nativeDamageProperty?.targetId!=null||event.nativePetDamage?.targetId!=null||isFixedTargetEffect(event));
    if(targets.length!==settledTargetEffects.length||targets.some((event,index)=>event.id!==settledTargetEffects[index].id||
        compareSourceSequencePaths(event.sourceSequencePath,settledTargetEffects[index].sourceSequencePath)!==0)){
      settledTargetEffects=targets;
      replayTargetEffects();
    }else refreshRuntimeEffects();
  };
  const ownerListenerActiveAt=({origin,endMs,endSourceSequencePath},timeMs,path)=>
    (origin.timeMs<timeMs||origin.timeMs===timeMs&&compareSourceSequencePaths(origin.sourceSequencePath,path)<0)&&
    (timeMs<endMs||timeMs===endMs&&endSourceSequencePath&&compareSourceSequencePaths(path,endSourceSequencePath)<0);
  const ownerListenersAt=({actorId,timeMs,path,eventType})=>(nativeLayers?.actualOwnerListeners??[]).filter(listener=>
    !listener.runtime.petDamage&&listener.runtime.eventType===eventType&&listener.origin.actorId===actorId&&ownerListenerActiveAt(listener,timeMs,path));
  const dispatchActualBreak=event=>{
    const {actorId,attackerEntityId,targetId,timeMs,causedByHitKey}=event;
    // The enemy's EnterWeakBreakState can notify an allied listener even
    // when another actor dealt the breaking hit. DealBreak is actor-local.
    const partyPath=[...event.sourceSequencePath,1];
    const partyOwners=new Set((nativeLayers?.actualOwnerListeners??[])
      .filter(listener=>listener.partyBreakTargetId===targetId&&ownerListenerActiveAt(listener,timeMs,partyPath))
      .map(listener=>listener.origin.actorId));
    for(const [index,ownerActorId]of [...partyOwners].entries())actualOwnerReceipts.push({...event,
      id:`actual-target-break:${causedByHitKey}:${ownerActorId}`,actorId:ownerActorId,eventType:27,hitKey:causedByHitKey,
      sourceSequencePath:[...partyPath,index],controlSourceSequencePath:event.sourceSequencePath,
      nativeTargetBreak:{id:event.id,targetId,hitKey:causedByHitKey}});
    const path=[...event.sourceSequencePath,Number.MAX_SAFE_INTEGER-2];
    const dealBreak=ownerListenersAt({actorId,timeMs,path,eventType:54}).some(listener=>listener.registeredBreakEntityId===attackerEntityId);
    if(dealBreak)actualOwnerReceipts.push({...event,id:`actual-break:${causedByHitKey}`,eventType:54,hitKey:causedByHitKey,
      sourceSequencePath:path,controlSourceSequencePath:event.sourceSequencePath,
      nativeDealBreak:{policy:'source-settled-deal-break-reference',attackerEntityId,targetId,causedByHitKey}});
    if(partyOwners.size||dealBreak)replayNativeCallbackApplications();
  };
  const damagePhasePath=(packet,eventType)=>eventType===2?
    afterDamageReceiverPath(packet,!!packet.sourceIdentity?.summonedItemInstanceId&&!petItemsById.has(packet.sourceIdentity.summonedItemInstanceId)):
    [...packet.sourceSequencePath,0,eventType===25?3:2];
  const makeDamageReceipt=(packet,eventType,criticalOutcome)=>{
    const identity=packet.sourceIdentity,instanceId=identity?.summonedItemInstanceId;
    if(!packet.damage||packet.targetId!==scenario.enemy.id||identity?.nativeEnemyInstanceId||
        eventType===25&&instanceId&&!petItemsById.has(instanceId))return null;
    const node=summonNodes.get(`${identity?.asset}|${identity?.localId}`),f=node?.data.fields;
    const petOutput=identity?.nativePetInstanceId?resolveCnTargetInjectionPetOutput(packet,petCommands):null;
    const petDot=petOutput&&node?.source.type==='ConfigTDotDamageElementParams'&&f.ignoreDamageEvent===false&&
      identity.sourceTimeTrigger?.policy==='source-target-dot-loop-reference'&&
      identity.sourceTimeTrigger.elementId===identity.elementConfigId;
    if(!(node?.source.type==='ConfigTDamageElementParams'||petDot)||typeof f.ignoreDamageEvent!=='boolean'||f.elementConfigId!==identity.elementConfigId||
        !Array.isArray(f.types)||f.types.join('|')!==packet.damage.propertyTags?.join('|'))
      throw new Error('伤害回执需要实际结算的原始伤害元素');
    if(eventType!==25&&f.ignoreDamageEvent)return null;
    if(eventType===25&&(criticalOutcome!==true||packet.damage.mode!=='normal'))throw new Error('会心回执需要已判定的普通会心');
    const action=scenario.actions.find(a=>a.id===packet.actionId);
    const skillId=identity.skillId??petOutput?.cast?.controlId??action?.source?.controlId;
    if(instanceId){
      const item=contract.nativeSkillBindings?.instanceOwnedById?.[instanceId];
      if(item?.actorId!==packet.actorId||item.skillId!==skillId&&!item.skillIds?.includes(skillId))
        throw new Error('英雄伤害回执需要实际召唤物主人和技能来源');
    }
    // Additional native hits retain SkillInfo zero when their element was
    // acquired without a skill. The authored parent action is not a substitute.
    const skillLogicRows=packetSkillLogicRows(packet);
    const skillTagsByControlId=petItemsById.has(instanceId)?undefined:contract.automaticLoadoutElements?.catalog?.skillTagsByControlId;
    const petControlId=petOutput?.cast?.controlId;
    // Some owned Pet skills share a control and have no separate SkillInfo row.
    const sharedPetControl=Number.isSafeInteger(petControlId)&&skillId===petOutput.cast.skillId&&petControlId!==skillId&&
      !skillLogicRows?.some(row=>row.skillId===skillId)&&skillTagsByControlId?.[skillId]==null;
    let info=sharedPetControl
      ?{...resolveCnNativeSkillInfo({skillId:petControlId,skillLogicRows}),skillId}
      :resolveCnNativeSkillInfo({skillId,skillTagsByControlId,skillLogicRows});
    if(!info.skillTags?.length&&petOutput?.cast?.controlId&&petOutput.cast.controlId!==skillId){
      const petInfo=resolveCnNativeSkillInfo({skillId:petOutput.cast.controlId,skillLogicRows});
      if(petInfo.skillTags?.length)info={...info,skillTags:petInfo.skillTags};
    }
    const tags=[...f.types];
    return {id:`cn-loadout-damage:${eventType}:${packet.hitKey}`,eventType,actorId:packet.actorId,ownerActorId:packet.actorId,
      actionId:packet.actionId,sourceActionId:packet.actionId,hitKey:packet.hitKey,timeMs:packet.timeMs,battleTimeSeconds:packet.timeMs/1000,
      sourceSequencePath:damagePhasePath(packet,eventType),controlSourceSequencePath:packet.sourceSequencePath,
      targetKind:'enemy',targetId:packet.targetId,elementSourceActorId:packet.actorId,elementId:f.elementConfigId,tags,elementTypes:tags,
      eventElement:{id:f.elementConfigId,asset:node.source.assetPath,localId:node.source.localId},...info,damageSkillId:info.skillId,
      ...(instanceId?{summonedItemInstanceId:instanceId}:{}),
      ...(eventType===25?{calculationPhase:'before-critical-multiplier',criticalOutcome}:eventType===1?{calculationPhase:'before-output'}:{})};
  };
  const nativeHeroDamagePath=(packet,eventType)=>[...damagePhasePath(packet,eventType),Number.MAX_SAFE_INTEGER-2];
  const readDamageTargetElementCountAt=({elementId,targetId,timeMs,sourceSequencePath})=>{
    if(targetId!==scenario.enemy.id||typeof targetInjections.readElementCountAt!=='function')
      throw new Error('伤害条件需要实际命中目标的元素状态');
    return (weakBreak?.readElementCountAt({elementId,timeMs,sourceSequencePath})??0)+
      targetInjections.readElementCountAt({elementId,timeMs,sourceSequencePath,
        activeEffects:resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'enemy',targetId,
          calculatorOnly:true,settlingSourceSequencePath:sourceSequencePath})});
  };
  const readHeroDamageReceipt=(packet,eventType,criticalOutcome)=>{
    if(packet.sourceIdentity?.nativePetInstanceId||petItemsById.has(packet.sourceIdentity?.summonedItemInstanceId))return null;
    const abyssCritical=eventType===25&&criticalOutcome===true&&packet.damage?.mode==='normal'&&
      scenario.sourceSnapshot?.id===CN_LIVE_35102511_SOURCE_ID&&
      environment?.actorTriggerChains?.some(chain=>chain.triggerKind==='critical');
    if(abyssCritical){
      const node=summonNodes.get(`${packet.sourceIdentity?.asset}|${packet.sourceIdentity?.localId}`),f=node?.data.fields;
      if(!(node?.source.type==='ConfigTDamageElementParams'||node?.source.type==='ConfigTDotDamageElementParams')||
        typeof f?.elementConfigId!=='number'||typeof f?.ignoreDamageEvent!=='boolean'||
        !Array.isArray(f.types)||f.types.join('|')!==packet.damage.propertyTags?.join('|'))return null;
    }
    const nativePossible=(eventType===25||packet.sourceDamageEventsEnabled===true)&&nativeLayers?.actualOwnerListeners.length&&
      ownerListenersAt({actorId:packet.actorId,timeMs:packet.timeMs,path:nativeHeroDamagePath(packet,eventType),eventType}).length;
    if(!(abyssCritical||nativePossible||automaticLoadoutRuntime.observesDamage(packet.actorId,eventType)))return null;
    const node=summonNodes.get(`${packet.sourceIdentity?.asset}|${packet.sourceIdentity?.localId}`),f=node?.data.fields;
    const receiptPacket=abyssCritical&&packet.sourceIdentity?.elementConfigId==null&&f?.elementConfigId!=null?
      {...packet,sourceIdentity:{...packet.sourceIdentity,elementConfigId:f.elementConfigId}}:packet;
    return makeDamageReceipt(receiptPacket,eventType,criticalOutcome);
  };
  const seenPetDamageReceipts=new Set();
  const dispatchActualPetDamage=(packet,eventType=2,criticalOutcome=null)=>{
    const identity=packet.sourceIdentity,petItem=petItemsById.get(identity?.summonedItemInstanceId),
      instanceId=identity?.nativePetInstanceId??petItem?.origin.nativePetInstanceId;
    if(!instanceId||(eventType!==25&&packet.sourceDamageEventsEnabled!==true))return false;
    if(identity.nativeFixedPetPassive&&packet.sourceDamageEventsEnabled!==true)return false;
    if(eventType===25&&(criticalOutcome!==true||packet.damage?.mode!=='normal'))return false;
    const receiptKey=`${eventType}:${packet.hitKey}:${instanceId}`;
    if(seenPetDamageReceipts.has(receiptKey))return false;
    const path=nativeHeroDamagePath(packet,eventType);
    const matchedListeners=(nativeLayers?.actualOwnerListeners??[]).filter(listener=>
      listener.runtime.petDamage&&listener.command.targetId===instanceId&&
      !identity.nativeFixedPetPassive?.lineage?.includes(listener.origin.nativeFixedPetPassive?.skillId)&&
      (listener.runtime.eventType??2)===eventType&&
      (listener.runtime.nativePetDamageListener||listener.runtime.petDamageCast||
        (listener.runtime.damageElementIds??[]).includes(identity.elementConfigId))&&
      ownerListenerActiveAt(listener,packet.timeMs,path));
    if(!matchedListeners.length)return false;
    const receipt=makeDamageReceipt(packet,eventType,criticalOutcome);
    if(!receipt)throw new Error(`奇波伤害事件(${eventType})缺少实际结算回执`);
    const targetIds=[...new Set(matchedListeners.flatMap(listener=>listener.runtime.targetElementIds??[]))];
    const targetElementCounts=targetIds.length?Object.fromEntries(targetIds.map(elementId=>[elementId,
      readDamageTargetElementCountAt({elementId,targetId:packet.targetId,timeMs:packet.timeMs,sourceSequencePath:path})])):undefined;
    seenPetDamageReceipts.add(receiptKey);
    actualOwnerReceipts.push({...receipt,sourceSequencePath:path,
      ...(targetElementCounts?{targetElementCounts}:{}),
      nativePetDamage:{instanceId,castId:identity.nativePetCastId??petItem?.origin.nativePetCastId,hitKey:packet.hitKey,eventType,targetId:packet.targetId,
        ...(identity.nativeFixedPetPassive?.lineage?{fixedPassiveLineage:identity.nativeFixedPetPassive.lineage}:{})}});
    const prior=settledNativeDamage;
    if(eventType===25&&!prior&&matchedListeners.some(listener=>listener.origin.nativeFixedPetPassive)){
      const petDamageChanges=new Map();
      beforeCriticalPetDamageChanges.set(packet.hitKey,petDamageChanges);
      settledNativeDamage={source:packet,packets:[],petDamageChanges};
    }
    try{replayNativeCallbackApplications();}
    finally{settledNativeDamage=prior;}
    return true;
  };
  const prepareActualHeroDamage=(packet,receipt)=>{
    if(!receipt)return null;
    const {eventType,tags}=receipt;
    const abyssCritical=eventType===25&&receipt.criticalOutcome===true&&packet.damage?.mode==='normal'&&
      scenario.sourceSnapshot?.id===CN_LIVE_35102511_SOURCE_ID&&
      environment?.actorTriggerChains?.some(chain=>chain.triggerKind==='critical');
    if(!nativeLayers?.actualOwnerListeners?.length&&!abyssCritical)return null;
    if(eventType!==25&&packet.sourceDamageEventsEnabled!==true)return null;
    // Use the real settlement's phase. The before-output reader includes
    // these commands, while an AfterDamage never changes the same HP/weakness.
    const path=[...receipt.sourceSequencePath,Number.MAX_SAFE_INTEGER-2];
    const live=ownerListenersAt({actorId:packet.actorId,timeMs:packet.timeMs,path,eventType});
    const tagMatched=live.filter(l=>!l.runtime.damageTags||l.runtime.damageTags.every(tag=>tags.includes(tag)));
    if(!tagMatched.length&&abyssCritical)return {...receipt,sourceSequencePath:path};
    if(!tagMatched.length)return null;
    const skill=eventType===1||tagMatched.some(l=>l.runtime.needsDamageSlot)?resolveCnDamageSkillReference({packet,action:scenario.actions.find(a=>a.id===packet.actionId),
      actor:scenario.actors.find(a=>a.id===packet.actorId),skillTagsByControlId:contract.automaticLoadoutElements?.catalog?.skillTagsByControlId,
      skillLogicRows:packetSkillLogicRows(packet),skillBindings:contract.nativeSkillBindings}):null;
    const candidates=tagMatched.filter(l=>l.runtime.damageSkillTag==null||skill?.skillTags.includes(l.runtime.damageSkillTag));
    if(!candidates.length)return null;
    const ids=[...new Set(candidates.flatMap(l=>l.runtime.targetElementIds??[]))];
    const targetElementCounts=ids.length?Object.fromEntries(ids.map(elementId=>[elementId,
      readDamageTargetElementCountAt({elementId,targetId:packet.targetId,timeMs:packet.timeMs,sourceSequencePath:path})])):undefined;
    if(!candidates.some(l=>l.runtime.ownerDamageProperty||!l.runtime.targetElementIds||l.runtime.targetElementIds.some(key=>targetElementCounts[key]>0)))return null;
    return {...receipt,sourceSequencePath:path,...(skill??{}),...(targetElementCounts?{targetElementCounts}:{})};
  };
  const dispatchActualHeroDamage=(packet,receipt)=>{
    if(!receipt||seenHeroDamageReceipts.has(receipt.id))return false;
    const event=prepareActualHeroDamage(packet,receipt);
    if(!event)return false;
    seenHeroDamageReceipts.add(event.id);
    const plan=event.eventType===1?plannedOwnerDamage:null;
    if(plan){
      const expected=plan.records[plan.cursor];
      if(!expected||JSON.stringify(expected)!==JSON.stringify(event))
        throw planFallback('原生常量伤前回执与实际顺序或身份不符');
      plan.cursor++;
      if(!plan.started){
        // Use the same native dispatcher and random stream, in source order.
        // The future part is speculative until each real HP phase confirms it.
        actualOwnerReceipts.push(...plan.records);
        try{replayNativeCallbackApplications();}
        catch(error){throw planFallback(`原生常量伤前预排需要逐次回放：${error.message}`);}
        plan.nativeCommands=nativeLayers.commands.filter(c=>c.operation==='apply'&&plan.receiptIds.has(c.sourceIdentity?.nativeDamagePropertyEventId)).length;
        if(!plan.nativeCommands)throw planFallback('原生常量伤前预排没有生成已绑定的队伍属性');
        plan.started=true;
      }
    }else{
      actualOwnerReceipts.push(event);
      replayNativeCallbackApplications();
    }
    return true;
  };
  const resolveDefeatOwner=packet=>{
    const identity=packet.sourceIdentity,actorId=packet.actorId;
    if(identity.nativePetInstanceId||petItemsById.has(identity.summonedItemInstanceId))return null; // Pet and its Item have separate damage receivers.
    if(identity.nativeEnemyInstanceId){
      return nativeEnemyById.get(identity.nativeEnemyInstanceId)?.actorId===actorId?
        {killerActorId:actorId,attackerKind:'summoned-enemy',attackerInstanceId:identity.nativeEnemyInstanceId}:null;
    }
    if(identity.summonedItemInstanceId){
      return contract.nativeSkillBindings?.instanceOwnedById?.[identity.summonedItemInstanceId]?.actorId===actorId?
        {killerActorId:actorId,attackerKind:'item',attackerInstanceId:identity.summonedItemInstanceId}:null;
    }
    if(identity.independentInstanceId){
      return independentAttributeSnapshots.byId.get(identity.independentInstanceId)?.actorId===actorId?
        {killerActorId:actorId,attackerKind:'independent',attackerInstanceId:identity.independentInstanceId}:null;
    }
    return scenario.actors.some(actor=>actor.id===actorId)?{killerActorId:actorId,attackerKind:'hero'}:null;
  };
  const dispatchActualDefeat=(packet,nativeDefeat)=>{
    const path=[...packet.sourceSequencePath,1,Number.MAX_SAFE_INTEGER-2];
    if(!ownerListenersAt({actorId:nativeDefeat.killerActorId,timeMs:packet.timeMs,path,eventType:32}).length)return;
    actualOwnerReceipts.push({id:`actual-defeat:${packet.hitKey}`,eventType:32,actorId:nativeDefeat.killerActorId,actionId:packet.actionId,
      targetId:packet.targetId,hitKey:packet.hitKey,timeMs:packet.timeMs,sourceSequencePath:path,
      controlSourceSequencePath:packet.sourceSequencePath,nativeDefeat});
    replayNativeCallbackApplications();
  };
  const afterSummonHp=packet=>{
    if(!packet.sourceIdentity?.summonedItemInstanceId||petItemsById.has(packet.sourceIdentity.summonedItemInstanceId)||packet.sourceDamageEventsEnabled!==true)return;
    const damage=summonNodes.get(`${packet.sourceIdentity.asset}|${packet.sourceIdentity.localId}`);
    for(const listener of summonedItems.listeners){
      if(listener.instanceId!==packet.sourceIdentity.summonedItemInstanceId||summonUsed.has(listener.id)||
          damage?.data.fields.elementConfigId!==listener.conditionElementId||packet.timeMs<listener.timeMs||packet.timeMs>listener.endMs||
          packet.timeMs===listener.endMs&&compareSourceSequencePaths(packet.sourceSequencePath,listener.endSourceSequencePath)>=0)continue;
      summonUsed.add(listener.id);
      // This existing Item program callback is still part of the attacker's
      // delivery, even when one of its payloads targets a different Hero.
      const path=[...afterDamageReceiverPath(packet),Number.MAX_SAFE_INTEGER-2];
      for(const [index,effect] of listener.effects.entries()){
        const element=summonNodes.get(effect.sourceKey),f=element.data.fields;
        const targetEntityId=effect.targetType===0?listener.instanceId:null;
        const party=programRuns.playerSwitchState?.actionPolicy==='source-team-controlled-actions-reference';
        const receivers=targetEntityId?[targetEntityId]:!party?[listener.actorId]:effect.targetType===3?
          [resolveCnPlayerControlAt(programRuns.playerSwitchState,packet.timeMs,path)?.actorId]:
          [15,23].includes(effect.targetType)?resolveCnLocalHeroRecipients(scenario.actors,{actorHpBaselines}):[];
        if(!receivers.length||receivers.some(receiver=>!targetEntityId&&!scenario.actors.some(actor=>actor.id===receiver)))
          throw new Error('召唤伤后效果缺少当前受控英雄或完整本地队伍接收者');
        for(const [receiverIndex,receiver]of receivers.entries()){
        const application={id:`${listener.id}:after:${packet.hitKey}:${index}`,actorId:listener.actorId,actionId:listener.actionId,
          timeMs:packet.timeMs,sourceSequencePath:[...path,index],element,randomSample:summonSample(),
          sourceListenerId:listener.id,causedByHitKey:packet.hitKey,
          ...(party&&!targetEntityId?{id:`${listener.id}:after:${packet.hitKey}:${index}:hero:${receiver}`,
            sourceSequencePath:[...path,index,receiverIndex],
            targetEntityId:receiver,selfEntityId:listener.instanceId,sourceEntityId:listener.actorId,executorEntityId:receiver,
            receiverPolicy:'source-summon-after-damage-local-party-reference'}:targetEntityId?{targetEntityId}:{}),
          propertyChildSamples:Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>
            (f[name]??[]).map((_,childIndex)=>[`${name}:${childIndex}`,summonSample()]))) };
        if(effect.kind==='fire')summonFireGains.push({id:application.id,element:'fire',amount:1,actorId:listener.actorId,actionId:listener.actionId,
          timeMs:packet.timeMs,sourceSequencePath:application.sourceSequencePath,sourceIdentity:element.source,causedByHitKey:packet.hitKey});
        else summonApplications.push(application);
        if(targetEntityId){
          const request=summonedItems.requests.find(request=>request.instanceId===targetEntityId);
          if(request.destroyedAtMs<=scenario.time.durationMs){
            const id=`${targetEntityId}:dispose:${effect.sourceKey}`,sequence=request.destructionSourceSequencePath??[Math.floor(request.destroyedAtMs/20),4,0];
            summonEndCommands.set(id,{id,effectId:`cn-native-counter:${effect.sourceKey}`,operation:'remove',targetKind:'actor',targetId:targetEntityId,
              sourceActionId:listener.actionId,sourceActorId:listener.actorId,timeMs:request.destroyedAtMs,sourceSequencePath:sequence,
              durationMs:null,stackMode:'replace',stackDelta:0,maxStacks:1,modifiers:[],generatedVerified:true,appliedToCalculators:true,
              sourceStatus:'verified-battle-effect-generated',sourceIdentity:{asset:element.source.assetPath,localId:element.source.localId,
                summonedItemInstanceId:targetEntityId,sourceSequencePath:sequence,sameFrameVisibility:'strict-source-sequence'}});
          }
        }
        summonTriggerJournal.push({id:`${listener.id}:effect:${index}${party?':'+receiver:''}`,kind:'summoned-after-damage',actorId:listener.actorId,
          actionId:listener.actionId,timeMs:packet.timeMs,sourceSequencePath:application.sourceSequencePath,instanceId:listener.instanceId,
          triggerElementId:listener.elementId,causedByHitKey:packet.hitKey,elementId:f.elementConfigId,
          effectName:effect.displayName??f.elementNameVS?.value,sourceEffectName:f.elementNameVS?.value,
          targetType:effect.targetType,
          targetActorId:targetEntityId?null:receiver,...(targetEntityId?{targetInstanceId:targetEntityId}:{}),
          sourceKey:effect.sourceKey,policy:party?'source-summon-after-damage-local-party-reference':'single-controlled-hero-no-external-allies-reference'});
        }
      }
      replayNativeCallbackApplications();
    }
  };
  const timedActorRuntime=createCnActorTimeTriggerRuntime({scenario,listeners:nativeLayers?.timedActorListeners??[],binding:ownBinding,
    actorHpBaselines,effectTimeline,journal:nativeLayers?.journal,onCommands:applyRuntimeCommands,requireKnownElementState:nativeLayers?.requireKnownElementState});
  for(const actorId of Object.keys(actorHpBaselines))if(!actorShieldSettlements.has(actorId))actorShieldSettlements.set(actorId,createCnShieldSettlement(contract.initialActorShields?.[actorId]??[]));
  const gradeElementRuntime=createCnHeroGradeElementRuntime({scenario,binding:contract.initialHeroGradeElements,
    objects:contract.targetInjections?.objects,onCommand:command=>applyRuntimeCommands([command]),playerSwitchState:programRuns.playerSwitchState});
  const prepareConstantOwnerDamagePlan=()=>{
    const listeners=nativeLayers?.actualOwnerListeners.filter(({runtime})=>runtime.eventType===1);
    const fixed=scenario.sourceProject?.metadata?.cnBossScenario;
    if(!preplanConstantBeforeDamage||!listeners?.length||fixed?.enemyAttacks!==false||fixed.enemyMoves!==false||fixed.defaultHit!==true||
      [...summonNodes.values()].some(o=>o.source.type.startsWith('ConfigTTrigger')&&
        (o.source.type!=='ConfigTTriggerElementParams'||!Array.isArray(o.data.fields.baseIntParams)||[10,12].includes(o.data.fields.baseIntParams[0]))))return null;
    const owners=new Map(),plannedActivations=new Set();
    try{
      for(const {origin,runtime,endMs} of listeners){
        const activation=origin.loadoutActivation,program=origin.loadoutProgram,element=runtime.children?.[0];
        if(!runtime.constantPartyProperty||!activation||program!==activation.profile.nativeDamageProperties||
            program.rootSources.length!==1||activation.profile.rules.length!==1||activation.profile.initialEffects?.length||
            origin.timeMs!==0||endMs<=scenario.time.durationMs||owners.has(origin.actorId))return null;
        const bound=bindCnOwnedElementLevelParameters({element,...origin.ownedLevelParameters}).element,
          p=bound.data.fields.formulaParams.fields;
        const evaluate=id=>{
          const matches=ownBinding.formulas.filter(formula=>formula.id===id);
          if(matches.length!==1)throw new Error('常量属性缺少唯一公式');
          return evaluateCnNativeFormula({program:matches[0],parameters:p.formulaParamValues}).value;
        };
        if(!supportsCnNativeActorPropertySource(bound,1)||evaluate(p.function_1)!==1||!Number.isFinite(evaluate(p.function_2)))return null;
        owners.set(origin.actorId,runtime);plannedActivations.add(activation);
      }
      if(scenario.actors.some(a=>a.cnCultivationAttributes?.loadout?.resolvedEffects.some(activation=>{
        if(plannedActivations.has(activation))return false;
        const p=activation.profile;
        return p.nativeSkillProperties||p.nativeFixedSceneEffects?.rootSources?.length||p.nativeBeforeSkillEffects||p.nativeAfterSkillEffects||
          p.nativeOwnedBuff||p.nativeCriticalProperties||p.nativeDamageProperties||p.nativeOwnerQuerySources?.length||
          p.rules?.some(r=>[10,12].includes(r.eventType)||owners.has(a.id)&&r.eventType===1||
            r.conditions.some(c=>c.conditionParam1===10000));
      })))return null;
      const records=[];
      for(const packet of packets.values()){
        const runtime=owners.get(packet.actorId);
        if(!runtime||packet.timeMs>scenario.time.durationMs)continue;
        if(packet.lightParentHitKey)return null;
        if(packet.sourceDamageEventsEnabled!==true||!runtime.damageTags.every(tag=>packet.damage?.propertyTags?.includes(tag)))continue;
        const event=prepareActualHeroDamage(packet,makeHeroDamageReceipt(packet,1));
        if(event)records.push(event);
      }
      records.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
      return records.length?{records,receiptIds:new Set(records.map(r=>r.id)),cursor:0,started:false,nativeCommands:0}:null;
    }catch{return null;}
  };
  const applyNativePropertyCallbacks=callbacks=>{
      let changed=false;
      for(const command of callbacks){
        const activation=scenario.actors.find(actor=>actor.id===command.sourceActorId)?.cnCultivationAttributes?.loadout?.resolvedEffects.find(a=>
          a.skillEntryId===command.sourceIdentity.skillEntryId&&a.level===command.sourceIdentity.skillLevel),
          ownedAfterDamage=activation?.profile.nativeOwnedBuff?.policy==='source-self-owned-buff-after-damage-reference',
          beforeDamageParty=activation?.profile.nativeBeforeDamageProperty?.policy==='source-before-damage-party-property-reference',
          beforeDamage=beforeDamageParty||activation?.profile.nativeBeforeDamageProperty?.policy==='source-before-damage-self-property-reference',
          program=beforeDamage?activation.profile.nativeBeforeDamageProperty:ownedAfterDamage?activation.profile.nativeOwnedBuff:activation?.profile.nativeAfterDamageProperty,
          element=contract.automaticLoadoutElements?.catalog.nativeElementDefinitions.find(o=>o.source.assetPath===command.sourceIdentity.asset&&o.source.localId===command.sourceIdentity.localId),
          hit=packets.get(command.sourceIdentity.causedByHitKey);
        if(!['source-before-damage-self-property-reference','source-before-damage-party-property-reference','source-after-damage-self-property-reference','source-self-owned-buff-after-damage-reference'].includes(program?.policy)||!nativeLayers||!hit||hit.actorId!==command.sourceActorId||
            beforeDamage&&(!command.sourceIdentity.nativeBeforeDamagePropertyEventId||command.sourceIdentity.calculationPhase!=='before-output')||
            (beforeDamageParty?!scenario.actors.some(a=>a.id===command.targetId):command.targetId!==command.sourceActorId)||command.timeMs!==hit.timeMs||element?.source.type!==(ownedAfterDamage?'ConfigTBuffElementParams':'ConfigTChangePropertyElementParams')||
            !program.elementSources.some(ref=>ref.assetPath===element.source.assetPath&&ref.localId===element.source.localId)||program.skillDefinition.id!==activation.skillId)
          throw new Error('装配Buff／属性缺少真实伤害回调、已绑定接收者或有限原始定义');
        const application={id:command.id,actorId:command.sourceActorId,actionId:command.sourceActionId,timeMs:command.timeMs,
          targetEntityId:command.targetId,sourceEntityId:command.sourceActorId,selfEntityId:command.sourceActorId,
          sourceSequencePath:[...command.sourceSequencePath],element,loadoutActivation:activation,nativeSkillId:activation.skillId,
          nativeAfterDamagePropertyEventId:command.sourceIdentity.nativeAfterDamagePropertyEventId,causedByHitKey:hit.hitKey,randomSample:summonSample(),
          ...(beforeDamage?{nativeBeforeDamagePropertyEventId:command.sourceIdentity.nativeBeforeDamagePropertyEventId}:{}),
          ...(beforeDamageParty?{selfEntityId:command.targetId,executorEntityId:command.targetId,
            receiverElementUpdateOrder:scenario.actors.findIndex(a=>a.id===command.targetId),receiverPolicy:'source-before-damage-local-party-reference'}:{}),
          ...(ownedAfterDamage?{nativeAfterDamageOwnedBuffEventId:command.sourceIdentity.nativeAfterDamageOwnedBuffEventId,
            propertyChildSamples:Object.fromEntries(['injectElementDataList','notDelElementDataList'].flatMap(name=>(element.data.fields[name]??[])
              .map((_,index)=>[`${name}:${index}`,summonSample()])))}:{}),
          ownedLevelParameters:{action:{skillId:activation.skillId},rows:activation.profile.overrides,skillDefinition:program.skillDefinition,
            owned:{complete:true,levels:{[activation.skillId]:activation.level}}}};
        summonApplications.push(application);changed=true;
      }
      if(changed)replayNativeCallbackApplications();
  };
  const automaticLoadoutRuntime=createCnAutomaticLoadoutRuntime({scenario,binding:contract.automaticLoadoutElements,
    catalog:contract.automaticLoadoutElements?.catalog,packets,
    skippedActions,journal:equipmentGeneration.journal,onCommands:applyRuntimeCommands,onNativePropertyCommands:applyNativePropertyCallbacks,
    nativeLayerActive:!!nativeLayers,damageTargetState:ownBinding?.targetElementState,
    playerSwitchState:programRuns.playerSwitchState,playerSwitchEvents:programRuns.playerSwitchExits?.switchEvents,playerSwitchExits:programRuns.playerSwitchExits,
    mainSkillLifecycles:programRuns.mainSkillLifecycles,
    skillBindings:contract.nativeSkillBindings,readOwnerElementCountAt:query=>{
      if(typeof nativeLayers?.readLoadoutOwnerElementCountAt!=='function')throw new Error('装配伤前条件缺少当前原生Self库存查询');
      return nativeLayers.readLoadoutOwnerElementCountAt(query);
    },readTargetElementCountAt:readDamageTargetElementCountAt});
  plannedOwnerDamage=prepareConstantOwnerDamagePlan();
  const evaluateCounterCondition=input=>{
    if(!scenario.actors.some(a=>a.id===input.actorId)||!Number.isInteger(input.timeMs)||input.timeMs<0||
        input.timeMs>scenario.time.durationMs||!Array.isArray(input.sourceSequencePath)||!input.sourceSequencePath.length||
        !input.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN counter condition requires actor and ordered runtime position');
    return evaluateCnCounterCondition({...input,effectTimeline});
  };
  const createCounterTrigger=({formulas,objects,...input})=>createCnCounterTrigger({...input,evaluateCondition:query=>{
    const programs=formulas.filter(p=>p.id===query.formulaId);
    if(programs.length!==1) throw new Error('CN trigger formula missing or ambiguous');
    return evaluateCounterCondition({...query,program:programs[0],objects});
  }});
  const resolveTriggeredProgram=input=>resolveCnTriggeredProgram({...input,
    actor:scenario.actors.find(a=>a.id===input.request?.actorId)});
  const startTriggeredProgram=input=>{
    const selection=resolveTriggeredProgram(input);
    return {selection,lifecycle:createCnActionProgramLifecycle({program:selection.program,selectedOrdinals:input.selectedOrdinals})};
  };
  const counterTriggers={journal:[],requests:[],pendingExecutions:[]};
  if(contract.counterTriggers) {
    let binding=contract.counterTriggers;
    if(binding.eventSource!=null&&binding.listenerSource!=='action-own-receipts')
      throw new Error('CN generated acquisition events require source-created listeners');
    if(binding.listenerSource!=null) {
      if(binding.listenerSource!=='action-own-receipts'||binding.listeners!=null) throw new Error('CN automatic listeners cannot mix manual lifecycle');
      if(binding.cooldownInitialization!=null&&(binding.cooldownInitialization!=='native-reset'||binding.lastTriggerTimeSecondsByActor!=null))
        throw new Error('CN native-reset cooldown cannot mix manual initial trigger times');
      const generated=(actionLayerBindings.counterTriggerApplications??[]).filter(a=>!skippedActions.has(a.actionId))
        .sort((a,b)=>a.startMs-b.startMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
      for(let i=0;i<generated.length;i++) {
        const next=generated.slice(i+1).find(a=>a.actorId===generated[i].actorId);
        if(next) generated[i].endMs=Math.min(generated[i].endMs,next.startMs);
      }
      // EventTriggerHandler.OnReset 160febd..160ff07 writes MyFloat(-1)
      // to TriggerElementContext.LastTriggerTime (0x90).
      const autoListeners=generated.map(a=>({...a,lastTriggerTimeSeconds:binding.cooldownInitialization==='native-reset'?-1:binding.lastTriggerTimeSecondsByActor?.[a.actorId],
        cooldownInitialization:binding.cooldownInitialization??'explicit-initial-state',
        ownedSkillControls:binding.ownedSkillControlsByActor?.[a.actorId]}));
      if(binding.eventSource!=null) {
        if(!['listener-acquisition','supported-own-acquisitions'].includes(binding.eventSource)||binding.events!=null) throw new Error('CN listener acquisition events cannot mix manual events');
        if(binding.eventSource==='supported-own-acquisitions'&&contract.automaticBuffLifecycles!==true)
          throw new Error('CN own acquisition events require supported Buff lifecycle execution');
        // IElement.Execute (slot 90) at 59dfe2a precedes AfterGetElement
        // dispatch at 59e0031. Trigger.Execute registers at 16277f4.
        binding={...binding,events:generated.map(a=>({id:`${a.id}:after-get`,actorId:a.actorId,actionId:a.actionId,
          eventType:10,timeMs:a.startMs,battleTimeSeconds:a.startMs/1000,sourceSequencePath:[...a.sourceSequencePath,0],
          acquiredElementId:101010118,eventSource:'listener-acquisition'}))};
        if(binding.eventSource==='supported-own-acquisitions') binding.events.push(...layerInjections.sourceBuffAcquisitions);
      }
      if(!Array.isArray(binding.events)) throw new Error('CN automatic listeners require acquisition events');
      const acquisitionIds=new Set(),acquisitionPositions=new Set();
      const routed=binding.events.flatMap(e=>{
        if(e.listenerId!=null) throw new Error('CN automatic listener events cannot override listener identity');
        const position=`${e.timeMs}|${e.sourceSequencePath?.join('.')}`;
        if(!e.id||acquisitionIds.has(e.id)||acquisitionPositions.has(position)||!scenario.actors.some(a=>a.id===e.actorId)||
            !Number.isInteger(e.eventType)||!Number.isFinite(e.battleTimeSeconds)||!Number.isInteger(e.timeMs)||e.timeMs<0||e.timeMs>scenario.time.durationMs||!Array.isArray(e.sourceSequencePath)||
            !e.sourceSequencePath.length||!e.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error('CN acquisition event source position invalid');
        acquisitionIds.add(e.id);acquisitionPositions.add(position);
        const matches=autoListeners.filter(a=>a.actorId===e.actorId&&e.timeMs>=a.startMs&&e.timeMs<a.endMs&&
          (e.timeMs>a.startMs||compareSourceSequencePaths(e.sourceSequencePath,a.sourceSequencePath)>0));
        if(!matches.length) {counterTriggers.journal.push({eventId:e.id,timeMs:e.timeMs,triggered:false,reason:'outside-listener-window'});return [];}
        if(matches.length!==1) throw new Error('CN acquisition event has ambiguous automatic listener');
        return [{...e,listenerId:matches[0].id}];
      });
      binding={...binding,listeners:autoListeners,events:routed};
      counterTriggers.listeners=autoListeners.map(({element,...l})=>({...l,elementId:element.data.fields.elementConfigId,timingPolicy:'source-duration-window'}));
    }
    if(!Array.isArray(binding.listeners)||!Array.isArray(binding.events)||!Array.isArray(binding.objects)||!Array.isArray(binding.formulas))
      throw new Error('CN counter trigger binding requires listeners, events and current sources');
    const listeners=new Map(),positions=new Set(),eventIds=new Set();
    for(const listener of binding.listeners) {
      if(!listener.id||listeners.has(listener.id)||!scenario.actors.some(a=>a.id===listener.actorId)||
          listener.endMs>scenario.time.durationMs) throw new Error('CN counter listener identity or lifecycle invalid');
      listeners.set(listener.id,{listener,update:createCounterTrigger({...listener,objects:binding.objects,formulas:binding.formulas})});
    }
    const events=[...binding.events];
    counterTriggers.events=events;
    for(const event of events) {
      const position=`${event.timeMs}|${event.sourceSequencePath?.join('.')}`;
      if(!event.id||eventIds.has(event.id)||positions.has(position)||!listeners.has(event.listenerId)||
          !Number.isInteger(event.eventType)||!Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
          !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||!event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
        throw new Error('CN counter trigger events require unique ordered source positions and listener');
      eventIds.add(event.id);positions.add(position);
    }
    events.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
    const pendingActors=new Set();
    for(const event of events) {
      const {listener,update}=listeners.get(event.listenerId);
      if(event.actionId&&skippedActions.has(event.actionId)) {
        counterTriggers.journal.push({eventId:event.id,listenerId:event.listenerId,timeMs:event.timeMs,triggered:false,reason:'action-not-executed'});continue;
      }
      // A successful cast can clear counters and change the following program.
      // Do not evaluate later events against a timeline that omits that cast.
      if(pendingActors.has(listener.actorId)) throw new Error('CN counter trigger continuation requires pending cast execution');
      const result=update(event);
      counterTriggers.journal.push({eventId:event.id,listenerId:event.listenerId,timeMs:event.timeMs,...result});
      for(const request of result.requests??[]) {
        counterTriggers.requests.push({...request,eventId:event.id,sourceActionId:event.actionId,listenerId:event.listenerId});
        if(request.kind==='inject-element'&&binding.executeIndexDispel===true) {
          if(!scenario.actions.some(a=>a.id===event.actionId&&a.actorId===event.actorId)) throw new Error('CN triggered dispel requires source action');
          const ref=request.fields.targetElementUID;
          const matches=binding.objects.filter(o=>o.source.assetPath===ref?.assetPath&&o.source.localId===ref?.localId);
          const element=matches[0];
          if(matches.length!==1||element.data.fields.elementConfigId!==101010114) throw new Error('CN triggered index dispel source missing');
          const targets=element.data.fields.elementDataList.map(r=>binding.objects.find(o=>o.source.assetPath===r.assetPath&&o.source.localId===r.localId)).filter(Boolean);
          const executed=compileCnCounterDispels({scenario,events:[{id:`${event.id}:inject:${request.index}`,build:contract.build,actorId:event.actorId,
            actionId:event.actionId,timeMs:request.timeMs,sourceSequencePath:request.sourceSequencePath,admitted:true,element,targets}]});
          counterDispels.skillIndexResets.push(...executed.skillIndexResets);
          counterDispels.journal.push(...executed.journal);
          skillIndices=compileCnSkillIndexState({scenario,events:[...(contract.skillIndexEvents??[]),...actionLayerBindings.skillIndexEvents,...counterDispels.skillIndexResets,...buffSkillIndices.events,...(nativeLayers?.skillIndexEvents??[])],actionExecutionPlan,playerSwitchExits:programRuns.playerSwitchExits,timers:contract.skillIndexTimers});
          layerInjections.cooldownModifications=[...(nativeLayers?.cooldownModifications??[]),...skillIndices.cooldownModifications];
          counterTriggers.requests.at(-1).executionStatus='applied-index-dispel';
        }
        if(request.kind==='cast-skill') {
          const selection=resolveTriggeredProgram({request,catalog:binding.catalog,ownedSkillControls:listener.ownedSkillControls});
          const derived=scenario.cnCounterDerivations?.find(d=>d.eventId===event.id);
          if(derived) {
            if(derived.actorId!==selection.actorId||derived.skillId!==selection.skillId||derived.formIndex!==selection.formIndex||derived.timeMs!==selection.startMs||
                !programRuns.formSelections?.some(s=>s.actionId===derived.actionId&&s.formIndex===selection.formIndex&&s.basis==='counter-trigger'))
              throw new Error(`CN counter-derived cast failed runtime source revalidation: ${JSON.stringify(actionExecutionPlan?.actions?.find(a=>(a.actionId??a.id)===derived.actionId)??derived)}`);
            counterTriggers.requests.at(-1).executionStatus='expanded-action';
            counterTriggers.requests.at(-1).actionId=derived.actionId;
          } else {
            counterTriggers.pendingExecutions.push(selection);
            pendingActors.add(listener.actorId);
          }
        }
      }
      if(stopAtPendingCounterCast&&pendingActors.has(listener.actorId)||
          counterPreviewEventId===event.id||counterPreviewActionId===event.actionId&&result.requests?.some(r=>r.kind==='cast-skill')) break;
    }
    for(const d of scenario.cnCounterDerivations??[]) if(!counterTriggers.requests.some(r=>r.actionId===d.actionId&&r.executionStatus==='expanded-action'))
      throw new Error('CN counter-derived action lost its actual trigger');
    counterTriggers.journal.sort((a,b)=>a.timeMs-b.timeMs);
  }
  const reactionProfilesByActor=new Map([...equipmentPanels].map(([id,panel])=>[id,panel.gradeActivations.map(a=>
    equipmentEventCatalog.gradeSkills?.find(p=>p.supported&&p.skillEntryId===a.skillEntryId&&p.level===a.level&&p.skillId===a.skillId))
    .filter(p=>p?.actorHpReaction)]));
  if(contract.shieldPolicy!=='native-ordered'&&allPackets.some(p=>p.incomingDamage&&reactionProfilesByActor.get(p.actorId)?.length))
    throw new Error('CN shield-producing equipment requires native-ordered shield policy');
  const reactAfterHp=createCnActorHpReactions({profilesByActor:reactionProfilesByActor,journal:equipmentGeneration.journal,
    onShield:event=>{
      const path=`${event.timeMs}|${event.sourceSequencePath.join('.')}`;
      if(shieldEventIds.has(event.id)||shieldEventPaths.has(path)) throw new Error('CN generated shield event collides with native input');
      shieldEventIds.add(event.id);shieldEventPaths.add(path);shieldEventTimes.add(event.timeMs);
      orderedShieldEvents.push(event);
      orderedShieldEvents.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
    },onMarker:command=>{
      commands.push(command);
      Object.assign(effectTimeline,createEffectRuntimeTimeline({scenario,actionExecutionPlan,generatedCommands:commands}));
    }});
  const afterActorHp=({delta,before,after})=>{
    const settledPacket=packets.get(delta.hitKey);
    const receiveListeners=(nativeLayers?.timedActorListeners??[]).filter(listener=>listener.runtime.hpEvent&&listener.command.targetId===settledPacket.actorId),
      context=settledPacket.afterReceiveDamage;
    if(context?.emitted&&(receiveListeners.length||reactionProfilesByActor.get(settledPacket.actorId)?.length)&&Array.isArray(context.sourceSequencePath)){
      const lastOrdinal=Math.max(1,...receiveListeners.map(listener=>listener.runtime.children.length-1)),end=[...context.sourceSequencePath,lastOrdinal];
      if(allPackets.some(p=>p.hitKey!==settledPacket.hitKey&&p.timeMs===settledPacket.timeMs&&
          (!p.sourceSequencePath||compareSourceSequencePaths(p.sourceSequencePath,settledPacket.sourceSequencePath)>0&&compareSourceSequencePaths(p.sourceSequencePath,end)<=0)))
        throw new Error('CN post-hit reaction must finish before the next same-frame packet');
    }
    timedActorRuntime.observeHp(after.actorHp,{before:before.actorHp,timeMs:settledPacket.timeMs,
      sourceSequencePath:settledPacket.sourceSequencePath,
      hitKey:settledPacket.hitKey,actionId:settledPacket.actionId,healing:!!settledPacket.healing,
      incomingDamage:!!settledPacket.incomingDamage,afterReceiveDamage:context});
    if(settledPacket.healing){
      const record=healingByHitKey.get(delta.hitKey);
      if(record){record.afterHp=after.actorHp.currentValue;record.appliedHealing=record.afterHp-record.beforeHp;}
      const requests=healSpRequests.get(settledPacket.hitKey);
      if(!requests?.length)return;
      const nativeCallbackPackets=requests.map(request=>{
        const heal=request.nativeAfterHeal,path=settledPacket.sourceSequencePath;
        if(heal.targetEntityId!==settledPacket.targetId||heal.actorId!==(settledPacket.sourceActorId??settledPacket.actorId)||
            heal.timeMs!==settledPacket.timeMs||heal.actionId!==settledPacket.actionId||!path.every((part,index)=>request.sourceSequencePath[index]===part))
          throw new Error('治疗回能只能跟随刚结算的实际治疗包');
        const packet=registerPacket(createOwnSpPacket(request));
        allPackets.push(packet);ownSpPackets.push(packet);return packet;
      });
      return {nativeCallbackPackets};
    }
    const packet=packets.get(delta.hitKey);
    if(!reactionProfilesByActor.get(packet.actorId)?.length) return;
    reactAfterHp({packet,after});
  };
  const pendingAfterEnemyDamage=new Map();
  const afterEnemyHp=({delta,before,after})=>{
    const packet=packets.get(delta.hitKey);
    if(delta.delta>0&&before.enemyHp?.currentValue>0&&after.enemyHp?.currentValue===0&&packet.targetId===scenario.enemy.id&&
        nativeLayers?.actualOwnerListeners.some(listener=>listener.runtime.ownerDefeat&&listener.origin.actorId===packet.actorId)){
      const owner=resolveDefeatOwner(packet);
      if(!owner)throw new Error('本地死亡回执缺少可验证的最终攻击者归属');
      pendingDefeats.set(packet.hitKey,{policy:'source-local-settled-death-reference',serverReceiptObserved:false,
        hitKey:packet.hitKey,targetId:packet.targetId,beforeHp:before.enemyHp.currentValue,afterHp:after.enemyHp.currentValue,...owner});
    }
    if(delta.delta>0)weakBreak?.noteDamage({timeMs:packet.timeMs,targetHp:after.enemyHp?.currentValue});
    if(weakBreak?.elementCount(contract.weakBreakReference?.weakPointElement?.elementId)>0){
      const skillId=packet.sourceIdentity.skillId;
      if(Number.isSafeInteger(skillId)&&skillId>0){
        const pet=resolveCnTargetInjectionPetOutput(packet,petCommands),controlId=pet?.cast.controlId??skillId;
        const skillLogicRows=packetSkillLogicRows(packet),logic=skillLogicRows?.filter(row=>row.skillId===controlId)??[];
        if(logic.length!==1)throw new Error(`破绽消耗缺少实际技能${controlId}的标签`);
        const {skillTags}=resolveCnNativeSkillInfo({skillId:controlId,skillLogicRows}),consumed=weakBreak.consumePointElement(packet,skillTags);
        if(consumed){
          const reference=contract.weakBreakReference.weakPointElement;
          for(const [index,elementId]of reference.childElementIds.entries()){
            const matches=targetBinding.objects.filter(object=>object.data.fields.elementConfigId===elementId);
            if(matches.length!==1)throw new Error('破绽消费附加元素未解析');
            const element=matches[0],source=element.source;
            itemTargetEffects.push({id:`${packet.hitKey}:weak-point:${elementId}`,actorId:packet.actorId,actionId:packet.actionId,skillId,
              timeMs:packet.timeMs,battleTimeSeconds:packet.timeMs/1000,sourceSequencePath:[...consumed.sourceSequencePath,index],targetAdmitted:true,
              ...(pet?{...packet.sourceIdentity,selfEntityId:pet.instance.id,sourceEntityId:pet.instance.id}:
                packet.sourceIdentity.nativeEnemyInstanceId?{nativeEnemyInstanceId:packet.sourceIdentity.nativeEnemyInstanceId,
                selfEntityId:packet.sourceIdentity.nativeEnemyInstanceId,sourceEntityId:packet.sourceIdentity.nativeEnemyInstanceId}:
                {selfEntityId:packet.actorId,sourceEntityId:packet.actorId}),
              targetElements:[{elementId,sourceKey:`${source.assetPath}|${source.localId}`,type:source.type,resolved:true}]});
          }
          replayTargetEffects();
        }
      }
    }
    if(packet.sourceIdentity?.nativeEnemyCastId){
      const cast=(nativeLayers?.nativeEnemyOutcomes??[]).flatMap(outcome=>outcome.casts).find(cast=>cast.id===packet.sourceIdentity.nativeEnemyCastId);
      if(!cast)throw new Error('Enemy扣血结果缺少实际程序实例');
      cast.directDamage.settledHits.push({hitKey:packet.hitKey,timeMs:packet.timeMs,delta:delta.delta,skillLevel:packet.sourceIdentity.skillLevel,
        sourceIdentity:{...packet.sourceIdentity},attributeBinding:packet.damage.nativeEnemyAttributeBinding});
    }
    // OnAfterAttack follows GetOutput's weak-point notification, before SP.
    if(packet.weakness)pendingAfterEnemyDamage.set(packet.hitKey,delta);
    else return afterEnemyDamage(delta);
  };
  const afterEnemyDamage=delta=>{
    const packet=packets.get(delta.hitKey);
    if(packet.weakness?.useOneBreak&&jointStrikeAt(packet))weakBreak?.afterJointStrikeHit(packet);
    const previous=settledNativeDamage,nativeCallbackPackets=[];
    const defeat=pendingDefeats.get(packet.hitKey);pendingDefeats.delete(packet.hitKey);
    const petDamageChanges=beforeCriticalPetDamageChanges.get(packet.hitKey)??new Map();
    beforeCriticalPetDamageChanges.delete(packet.hitKey);
    settledNativeDamage={source:packet,packets:nativeCallbackPackets,defeat,petDamageChanges};
    try{
      afterNativeEntityDamageHp(packet);
      afterSummonHp(packet);
      if(packet.sourceIdentity?.summonedItemInstanceId)afterNativeEntityDamageHp(packet,{forwarded:true});
      const receipt=readHeroDamageReceipt(packet,2);
      dispatchActualHeroDamage(packet,receipt);
      dispatchActualPetDamage(packet,2);
      automaticLoadoutRuntime.afterHp(packet,receipt);
      if(defeat)dispatchActualDefeat(packet,defeat);
    }finally{settledNativeDamage=previous;}
    const updates=[...petDamageChanges.values()];
    const emitted=nativeCallbackPackets.length||updates.length?{
      ...(nativeCallbackPackets.length?{nativeCallbackPackets}:{}),
      ...(updates.length?{nativePetPassiveDamage:{source:packet,
        additions:updates.flatMap(change=>change.next?[change.next]:[]),
        removals:updates.flatMap(change=>change.previous?[change.previous]:[]),
        dotCovers:new Map(updates.filter(change=>change.previous&&change.dotCover).map(change=>[change.previous.hitKey,change.dotCover])),
        readSourcePath:hitKey=>packets.get(hitKey)?.sourceSequencePath}}:{}),
    }:undefined;
    const entry=lightReactionCandidates.get(delta.hitKey);
    if(!entry) return emitted;
    const state=entry.state,lightReaction=state.binding,lightReactionSteps=state.steps;
    const candidate=packets.get(entry.hitKey);
    while(state.updateCursor<lightReaction.updates.length) {
      const u=lightReaction.updates[state.updateCursor];
      if(u.timeMs>packet.timeMs||u.timeMs===packet.timeMs&&compareSourceSequencePaths(u.sourceSequencePath,candidate.sourceSequencePath)>=0) break;
      lightReactionSteps.push(u);state.updateCursor++;
    }
    const states=[...(contract.markTransitions??[]),...lightConsumes.transitions].filter(t=>t.element==='light')
      .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
    let count=0;
    for(const t of states) if(t.timeMs<packet.timeMs||t.timeMs===packet.timeMs&&compareSourceSequencePaths(t.sourceSequencePath,candidate.sourceSequencePath)<0) count=t.count;
    if(delta.delta<=0||!count) return emitted;
    lightReactionSteps.push({kind:'after-damage',timeMs:packet.timeMs,sourceSequencePath:candidate.sourceSequencePath,damageEventId:packet.hitKey,targetId:packet.targetId});
    const schedule=compileCnLightAdditionalHits({...lightReaction,steps:lightReactionSteps});
    const triggered=schedule.journal.at(-1).triggered;
    candidate.lightReady=triggered;candidate.damage.attackRatioBasisPoints=triggered?count*100:0;
    lightConsumes.settledHitSchedulesByWindow??={};
    lightConsumes.settledHitSchedulesByWindow[state.window.id]=schedule;
    if(lightReactions.length===1) lightConsumes.settledHitSchedule=schedule;
    return emitted;
  };
  const afterEnemyWeakness=context=>{
    const packet=packets.get(context.delta.hitKey);
    weakBreak?.afterWeakness(context,packet);
    const delta=pendingAfterEnemyDamage.get(packet.hitKey);
    if(!delta)return;
    pendingAfterEnemyDamage.delete(packet.hitKey);
    return afterEnemyDamage(delta);
  };
  const settleHp=(packet,damage,calculation,hp,settlement)=>{
    if(!Number.isFinite(hp)) throw new TypeError('CN HP baseline required');
    const minimum=packet.minimumRemainingHp??0;
    if(!Number.isFinite(minimum)||minimum<0) throw new TypeError('invalid HP protection');
    const beforeShield=calculation.stage==='before-shield-integerization';
    let value=integerizeCnCombatValue(beforeShield?calculation.value:Math.min(calculation.value,Math.max(0,hp-minimum)));
    const damageBeforeAbsorption=value;
    let shieldAbsorbed=0;
    if(contract.shieldPolicy==='native-ordered'&&beforeShield){
      const settled=settlement.settle({damage:value,damageType:damage.damageType,
        elementType:damage.elementType,timeMs:packet.timeMs,hitKey:packet.hitKey});
      value=settled.remainingDamage;
      shieldAbsorbed=Math.max(0,damageBeforeAbsorption-value);
    }
    const finalValue=Math.min(value,Math.max(0,hp-minimum));
    return {value:finalValue,damageBeforeAbsorption,shieldAbsorbed};
  };
  const admitSpRecovery=createCnSpRecoveryAdmission();
  const calculate=input=>{
    const packet=packets.get(input.hit?.hitKey);
    if (!packet || packet.actorId!==input.action?.actorId || packet.actionId!==input.action?.actionId)
      throw new TypeError('CN hit packet missing or actor/action mismatch');
    if (packet.targetId!==((packet.incomingDamage||packet.healing)?packet.actorId:scenario.enemy.id)) throw new TypeError('CN target mismatch');
    const timeMs=input.hit.timeMs,recordedContact=packet.recordedContact;
    if(recordedContact&&contract.recordedContactAudit?.policy!=='recorded-impact-numeric-audit')
      throw new Error('实战扣血前生命只允许在记录命中的数值审计中读取');
    if (!Number.isInteger(timeMs)||timeMs!==packet.timeMs) throw new TypeError('CN packet clock mismatch');
    if (used.has(`${packet.hitKey}|${input.trackKey}`)) throw new Error('CN packet track settled twice');
    automaticLoadoutRuntime.advanceBefore(packet);
    timedActorRuntime.advanceBefore(packet);
    if(packet.lightParentHitKey&&!packet.lightReady) {
      used.add(`${packet.hitKey}|${input.trackKey}`);
      return {delta:0,status:'cn-light-not-triggered',sourceKind:'cn-settled-hit-reference',trace:[{name:'no-light-additional-hit',parentHitKey:packet.lightParentHitKey}]};
    }
    if(input.trackKey==='actorHpDamage') {
      if(packet.healing){
        const healing=packet.healing,state=input.stateBefore?.actorHp;
        if(state?.actorId!==packet.targetId)throw new Error('CN healing receiver HP state mismatch');
        const actor=scenario.actors.find(actor=>actor.id===packet.actorId),panel=actor.cnCultivationAttributes??actor.cnProtocolAttributes??actor.cnReferenceAttributes;
        const value=id=>panel?.attributes?.find(attribute=>attribute.id===id)?.effectiveValue;
        const modifiers=new Map(),force=new Map();
        for(const effect of resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'actor',targetId:packet.actorId,calculatorOnly:true,
          settlingSourceSequencePath:packet.sourceSequencePath}))for(const modifier of effect.modifiers??[]){
          if(![5,23,24].includes(modifier.attributeId))continue;
          if(modifier.attributeId===24&&modifier.bucket==='dynamicForce'&&!modifier.propertyTags?.length){
            if(force.has(24))throw new Error('CN received-healing force override conflict is unresolved');
            force.set(24,modifier.valueRaw);continue;
          }
          if(modifier.propertyTags?.length||modifier.bucket!=='dynamicExtra')throw new Error('CN healing modifier needs an untagged native extra binding');
          modifiers.set(modifier.attributeId,(modifiers.get(modifier.attributeId)??0)+modifier.valueRaw);
        }
        let healingSourceValue=value,healingSourceModifiers=modifiers;
        if(healing.sourceActorId&&(healing.sourceActorId!==packet.actorId||healing.sourceInstanceId)){
          const source=scenario.actors.find(actor=>actor.id===healing.sourceActorId),sourcePanel=source?.cnCultivationAttributes??source?.cnProtocolAttributes??source?.cnReferenceAttributes;
          const pet=packet.sourceIdentity.nativePetHealingCastId?petCommands.instances.get(healing.sourceActorId):null;
          healingSourceValue=id=>pet?.panel.get(id)??sourcePanel?.attributes?.find(attribute=>attribute.id===id)?.effectiveValue;
          healingSourceModifiers=new Map();
          const captured=healing.sourceInstanceId?independentAttributeSnapshots.byId.get(healing.sourceInstanceId):null;
          if(healing.sourceInstanceId&&!captured)throw new Error('召唤治疗需要创建时属性快照');
          const sourceEffects=captured?.effects??resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'actor',targetId:healing.sourceActorId,calculatorOnly:true,
            settlingSourceSequencePath:packet.sourceSequencePath});
          for(const effect of sourceEffects)for(const modifier of effect.modifiers??[]){
            if(![5,23].includes(modifier.attributeId))continue;
            if(modifier.propertyTags?.length||modifier.bucket!=='dynamicExtra')throw new Error('CN healing source modifier needs an untagged native extra binding');
            healingSourceModifiers.set(modifier.attributeId,(healingSourceModifiers.get(modifier.attributeId)??0)+modifier.valueRaw);
          }
        }
        let base=healing.baseHealing,formula=null;
        if(healing.nativeFormula){
          if(base!=null)throw new Error('CN healing cannot mix source formula and precomputed amount');
          const maxHp=healing.sourceMaxHp??healingSourceValue(5)??actorHpBaselines[packet.actorId]?.maxHp;
          formula=evaluateCnNativeFormula({program:healing.nativeFormula,parameters:healing.formulaParameters,resolveProperty:item=>{
            if(item.targetType===3&&item.typeInt===5&&item.prefix===1&&item.customInt===4&&!item.isFilter){
              const permanentMaxHp=healingSourceValue(5)??actorHpBaselines[healing.sourceActorId??packet.actorId]?.maxHp;
              if(!Number.isFinite(permanentMaxHp))throw new Error('友方召唤治疗缺少Source常驻生命上限');
              return permanentMaxHp;
            }
            if(healing.formulaOperandPolicy==='source-friendly-recipient-maxhp-reference'){
              if(item.targetType!==2||item.typeInt!==5||item.prefix!==1||item.customInt!==0||item.isFilter)
                throw new Error('友方召唤治疗公式需要真实接收者生命上限');
              const receiverMaxHp=value(5)??actorHpBaselines[packet.actorId]?.maxHp;
              if(!Number.isFinite(receiverMaxHp))throw new Error('友方召唤治疗缺少接收者生命上限');
              return Math.fround(receiverMaxHp+(modifiers.get(5)??0));
            }
            const fixedPetHeal=healing.formulaOperandPolicy==='source-fixed-pet-attack-heal-reference'&&packet.sourceIdentity.nativePetHealingCastId;
            if(fixedPetHeal&&item.targetType===3&&item.typeInt===-19&&item.prefix===1&&item.customInt===0&&!item.isFilter)return 0;
            if((fixedPetHeal||healing.formulaOperandPolicy==='source-owner-properties-at-immediate-execution')&&
                item.targetType===1&&item.typeInt===1&&item.prefix===1&&item.customInt===0&&!item.isFilter){
              const attack=healingSourceValue(1);
              if(!Number.isFinite(attack))throw new Error('CN healing source ATK is missing');
              let percent=0,extra=0;
              for(const effect of resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'actor',targetId:healing.sourceActorId,
                calculatorOnly:true,settlingSourceSequencePath:packet.sourceSequencePath}))for(const modifier of effect.modifiers??[]){
                if(modifier.attributeId!==1)continue;
                if(modifier.propertyTags?.length||modifier.calculationCondition||!['dynamicPercent','dynamicExtra'].includes(modifier.bucket))
                  throw new Error('CN attack-scaled healing requires an untagged native ATK binding');
                const value=modifier.valueRaw*(modifier.scaleWithStacks?effect.stacks:1);
                if(modifier.bucket==='dynamicPercent')percent+=value;else extra+=value;
              }
              return Math.fround(attack*(1+percent/10000)+extra);
            }
            if(item.targetType!==1||item.typeInt!==5||item.prefix!==1||item.customInt!==0||item.isFilter)
              throw new Error('CN recovery healing formula operand requires source MAXHP');
            if(!Number.isFinite(maxHp))throw new Error('CN healing source MAXHP is missing');
            return Math.fround(maxHp+(healingSourceModifiers.get(5)??0));
          }});base=formula.value;
        }
        const calculation=calculateCnHealing({...healing,baseHealing:base,currentHp:state.currentValue,maxHp:state.maxValue,
          miscellaneousApplies:healing.nativeFormula?!CN_NATIVE_MISCELLANEOUS_BLOCKED_FORMULA_IDS.includes(healing.nativeFormula.id):healing.miscellaneousApplies,
          healingUp:(healing.healingUp??(healingSourceValue(23)??0)/10000)+(healingSourceModifiers.get(23)??0)/10000,
          receivedHealingUp:force.has(24)?force.get(24)/10000:
            (healing.receivedHealingUp??(value(24)??0)/10000)+(modifiers.get(24)??0)/10000});
        const record={hitKey:packet.hitKey,actorId:packet.actorId,actionId:packet.actionId,timeMs,sourceSequencePath:packet.sourceSequencePath,
          sourceActorId:packet.sourceActorId??healing.sourceActorId??packet.actorId,
          ...(packet.sourceIdentity.nativePetHealingCastId?{nativePetHealingCastId:packet.sourceIdentity.nativePetHealingCastId,
            nativePetHealingInstanceId:packet.sourceIdentity.nativePetHealingInstanceId}:{}),
          ...(packet.sourceIdentity.nativeBeforeSkillEffectsEventId?{nativeBeforeSkillEffectsEventId:packet.sourceIdentity.nativeBeforeSkillEffectsEventId}:{}),
          ...(packet.sourceIdentity.timeTrigger?{timeTrigger:packet.sourceIdentity.timeTrigger,parentElementId:packet.sourceIdentity.parentElementId}:{}),
          ...(packet.sourceIdentity.teamBuff?{teamBuff:packet.sourceIdentity.teamBuff,parentElementId:packet.sourceIdentity.parentElementId}:{}),
          ...(packet.sourceIdentity.healingSnapshotPolicy?{healingSnapshotPolicy:packet.sourceIdentity.healingSnapshotPolicy}:{}),
          ...(packet.sourceIdentity.levelBinding?{levelBinding:packet.sourceIdentity.levelBinding}:{}),
          ...(packet.sourceIdentity.nativeDefeat?{nativeDefeat:packet.sourceIdentity.nativeDefeat,effectName:packet.sourceIdentity.effectName}:{}),
          elementId:packet.sourceIdentity.elementConfigId,beforeHp:state.currentValue,maxHp:state.maxValue,generated:calculation.generated,
          ...(force.has(24)?{receivedHealingForceRaw:force.get(24)}:{}),
          requestedHealing:calculation.value,overHeal:calculation.overHeal,...(formula?{formula}:{}),trace:calculation.trace};
        healingJournal.push(record);healingByHitKey.set(packet.hitKey,record);used.add(`${packet.hitKey}|${input.trackKey}`);
        const applied=Math.min(calculation.value,state.maxValue-state.currentValue);
        return {delta:-applied,status:'cn-timeline-healing',sourceKind:'cn-native-runtime',numericPrecision:'exact',
          trace:[...calculation.trace,{name:'receiver-actor-hp-cap',requested:calculation.value,applied}]};
      }
      const damage=packet.incomingDamage;
      if(!damage||damage.nativeFormula||damage.attackSource||damage.valueShields?.length||damage.hitCountShields?.length)
        throw new Error('CN incoming damage requires resolved native damage inputs and explicit shield stream');
      if(input.stateBefore?.actorHp?.actorId!==packet.targetId) throw new Error('CN actor HP target mismatch');
      applyShieldEventsBefore(packet);
      const calculation=calculateCnDamage(damage,damageProfile);
      const {value}=settleHp(packet,damage,calculation,input.stateBefore?.actorHp?.currentValue,actorShieldSettlements.get(packet.actorId));
      used.add(`${packet.hitKey}|${input.trackKey}`);
      return {delta:value,status:'cn-timeline-calculated',sourceKind:'cn-native-runtime',trace:[
        {name:'received-hit-target',attackerEnemyId:packet.attackerEnemyId,receiverActorId:packet.actorId},...calculation.trace]};
    }
    if (commands.some(t=>t.timeMs===timeMs && (!t.sourceSequencePath || !packet.sourceSequencePath)))
      throw new Error('CN same-frame mark/hit order requires source sequence');
    const petItem=petItemsById.get(packet.sourceIdentity?.summonedItemInstanceId);
    // AliveElementSystem dispatches BeforeDamage before DamageElement.Execute.
    // Keep the packet's source identity, then read after its native/grade/gear
    // before-output subphases. AfterDamage remains outside this read boundary.
    if(input.trackKey==='enemyHpDamage'){
      if(!petItem)gradeElementRuntime.beforeHp(packet);
      const receipt=readHeroDamageReceipt(packet,1);
      automaticLoadoutRuntime.beforeHp(packet,receipt);
      dispatchActualHeroDamage(packet,receipt);
      dispatchActualPetDamage(packet,1);
      // The native Zero damage path retains the attack event and skips
      // formula evaluation, shields, weakness and resource settlement.
      if(packet.damage?.mode==='zero'){
        const output=calculateCnDamage(packet.damage,damageProfile);
        used.add(`${packet.hitKey}|${input.trackKey}`);
        return {delta:output.value,status:'cn-timeline-calculated',sourceKind:'cn-native-runtime',trace:output.trace};
      }
    }
    // Native GetOutput computes weakness before AfterDamage; RecoverSP follows
    // that callback. Use each existing track's source read point so later
    // effects cannot change the already generated HP/weakness values.
    const readPhase=input.trackKey==='enemyHpDamage'?[0,2,Number.MAX_SAFE_INTEGER]:
      input.trackKey==='enemyToughnessDamage'?[0,3,Number.MAX_SAFE_INTEGER]:
      input.trackKey==='selfEnergyChange'?[2,Number.MAX_SAFE_INTEGER]:null;
    const initialReadPath=packet.sourceSequencePath&&readPhase?[...packet.sourceSequencePath,...readPhase]:packet.sourceSequencePath;
    const instanceId=packet.sourceIdentity?.independentInstanceId;
    const capturedSnapshot=instanceId?independentAttributeSnapshots.byId.get(instanceId):null;
    if(petItem&&!capturedSnapshot?.attributes)throw new Error('奇波召唤物缺少实际出生属性快照');
    const independentSnapshot=!petItem&&(input.trackKey!=='selfEnergyChange'||capturedSnapshot?.kind==='summoned-item-cast')?capturedSnapshot:null;
    if(instanceId&&!petItem&&input.trackKey!=='selfEnergyChange'&&contract.independentPrograms?.attributeSnapshotPolicy&&!independentSnapshot)
      throw new Error('CN independent damage requires its creation-time attribute snapshot');
    // SPSystem shares the executor's already enhanced delta with the other heroes.
    const enhancedExecutorActorId=input.trackKey==='selfEnergyChange'?packet.energy?.enhancedExecutorActorId:null;
    const attackerEntityId=packet.recordedDamageEntityId??enhancedExecutorActorId??petItem?.origin.nativePetInstanceId??
      packet.sourceIdentity?.nativePetInstanceId??packet.sourceIdentity?.nativeEnemyInstanceId??packet.actorId;
    const dotSnapshot=input.trackKey==='enemyHpDamage'?packet.sourceIdentity?.sourceTimeTrigger?.dotSnapshot:null;
    const autoSpSampleTime=input.trackKey==='selfEnergyChange'&&packet.energy?.mode==='auto'&&Number.isInteger(packet.energy.sampleTimeMs)?packet.energy.sampleTimeMs:null;
    const actorEffectsAt=readPath=>{
      let effects=independentSnapshot?.effects??resolveActiveEffectsAt(effectTimeline,dotSnapshot?.timeMs??autoSpSampleTime??timeMs,
        {targetKind:'actor',targetId:attackerEntityId,calculatorOnly:true,
          settlingSourceSequencePath:dotSnapshot?.sourceSequencePath??(autoSpSampleTime!=null?[Number.MAX_SAFE_INTEGER]:readPath)});
      if(independentSnapshot?.kind==='summoned-item-cast')effects=[...effects,...resolveActiveEffectsAt(effectTimeline,timeMs,
        {targetKind:'actor',targetId:instanceId,calculatorOnly:true,settlingSourceSequencePath:readPath})];
      return effects;
    };
    let active=actorEffectsAt(initialReadPath);
    const extras=new Map(),percent=new Map(),calculationConditionChecks=[];
    let requiresRawMasteryChance=false;
    const knownCalculationConditionPolicies=new Set(CN_CALCULATION_CONDITION_POLICIES);
    const packElementMask=elements=>{
      if(typeof elements==='string'&&/^\d+(?:\|\d+)*$/.test(elements))elements=elements.split('|').map(Number);
      if(!Array.isArray(elements)||!elements.length||!elements.every(id=>Number.isSafeInteger(id)&&id>=0&&id<32))return null;
      return elements.reduce((mask,id)=>mask|(1<<id),0);
    };
    const readActiveSkillTags=(entityId,readPath)=>{
      const current=petCommands&&[...petCommands.casts.values()].findLast(cast=>!cast.passive&&cast.instanceId===entityId&&
        compareSourceSequencePaths(cast.startSequencePath,readPath)<=0&&
        (!cast.stopSequencePath||compareSourceSequencePaths(cast.stopSequencePath,readPath)>0));
      if(current)return String(current.logic.skillTag).split('|').map(Number);
      const observedCasts=contract.recordedPropertyEffects?.observedCasts;
      const observedSeq=recordedContact?.sequence;
      const observedCurrent=Array.isArray(observedCasts)?observedCasts.findLast(cast=>cast.entityId===entityId&&(
        Number.isSafeInteger(observedSeq)
          ? cast.startSequence<=observedSeq&&(cast.stopSequence==null||cast.stopSequence>observedSeq)
          : (cast.startTimeMs<timeMs||cast.startTimeMs===timeMs&&compareSourceSequencePaths(cast.startSequencePath,readPath)<=0)&&
            (cast.stopTimeMs==null||cast.stopTimeMs>timeMs||cast.stopTimeMs===timeMs&&compareSourceSequencePaths(cast.stopSequencePath,readPath)>0)
      )):null;
      if(observedCurrent)return observedCurrent.skillTags;
      if(entityId===packet.actorId&&packet.sourceIdentity?.skillId){
        const info=resolveCnNativeSkillInfo({skillId:packet.sourceIdentity.skillId,
          skillTagsByControlId:contract.automaticLoadoutElements?.catalog?.skillTagsByControlId,
          skillLogicRows:packetSkillLogicRows(packet)});
        if(info.skillTags?.length)return info.skillTags;
      }
      return null;
    };
    const readEntityElementMask=targetType=>{
      if(targetType===1){
        if(Number.isSafeInteger(packet.damage?.targetElementalMask))return packet.damage.targetElementalMask;
        if(Number.isSafeInteger(scenario.enemy?.elementMask))return scenario.enemy.elementMask;
        if(Number.isSafeInteger(preset?.elementMask))return preset.elementMask;
        return packElementMask(scenario.enemy?.elementTypes??preset?.elementTypes);
      }
      if(Number.isSafeInteger(packet.damage?.attackerElementalMask))return packet.damage.attackerElementalMask;
      const pet=petCommands?.instances.get(attackerEntityId);
      if(pet?.source?.pet?.element!=null)return packElementMask(pet.source.pet.element);
      const actor=scenario.actors.find(row=>row.id===attackerEntityId);
      if(Number.isSafeInteger(actor?.elementMask))return actor.elementMask;
      return packElementMask(actor?.elementTypes);
    };
    const readTargetMonsterType=targetType=>{
      if(targetType!==1)return null;
      const raw=packet.damage?.targetEnemyType??scenario.enemy?.enemyType??preset?.enemyType;
      return Number.isSafeInteger(raw)&&raw>=0&&raw<31?raw:null;
    };
    const readEntityElementTagCount=(targetType,elementTag,readPath)=>{
      if(targetType===1){
        if(typeof targetInjections.readElementTagCountAt==='function'){
          const targetActive=resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'enemy',targetId:packet.targetId,
            calculatorOnly:true,settlingSourceSequencePath:readPath});
          return targetInjections.readElementTagCountAt({elementTag,timeMs,sourceSequencePath:readPath,activeEffects:targetActive});
        }
        const observedTargetElements=contract.recordedPropertyEffects?.observedTargetElements;
        if(Array.isArray(observedTargetElements)){
          const observedSeq=recordedContact?.sequence;
          return observedTargetElements.filter(row=>Array.isArray(row.tags)&&row.tags.includes(elementTag)&&(
            Number.isSafeInteger(observedSeq)
              ? row.startSequence<=observedSeq&&(row.stopSequence==null||row.stopSequence>observedSeq)
              : (row.startTimeMs<timeMs||row.startTimeMs===timeMs&&compareSourceSequencePaths(row.startSequencePath,readPath)<=0)&&
                (row.stopTimeMs==null||row.stopTimeMs>timeMs||row.stopTimeMs===timeMs&&compareSourceSequencePaths(row.stopSequencePath,readPath)>0)
          )).length;
        }
        const targetActive=resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'enemy',targetId:packet.targetId,
          calculatorOnly:true,settlingSourceSequencePath:readPath});
        return targetActive.filter(e=>{
          if(Array.isArray(e.tags)&&e.tags.includes(elementTag))return true;
          const src=e.sourceIdentity;
          const node=src?summonNodes.get(`${src.targetAsset??src.asset}|${src.targetLocalId??src.localId}`):null;
          const f=node?.data?.fields;
          return Array.isArray(f?.tags)&&f.tags.includes(elementTag)||Array.isArray(f?.types)&&f.types.includes(elementTag);
        }).length;
      }
      return active.filter(e=>{
        if(Array.isArray(e.tags)&&e.tags.includes(elementTag))return true;
        const src=e.sourceIdentity;
        const node=src?summonNodes.get(`${src.targetAsset??src.asset}|${src.targetLocalId??src.localId}`):null;
        const f=node?.data?.fields;
        return Array.isArray(f?.tags)&&f.tags.includes(elementTag)||Array.isArray(f?.types)&&f.types.includes(elementTag);
      }).length;
    };
    const readElementIdCountOrLayers=(targetType,elementId,subConditionType,readPath)=>{
      if(targetType===1){
        const observedTargetElements=contract.recordedPropertyEffects?.observedTargetElements;
        if(typeof targetInjections.readElementCountAt!=='function'&&!Array.isArray(observedTargetElements))
          throw new Error('计算时属性条件缺少原生目标元素读取器');
        if(typeof targetInjections.readElementCountAt==='function'){
          const targetActive=resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'enemy',targetId:packet.targetId,
            calculatorOnly:true,settlingSourceSequencePath:readPath});
          if(subConditionType===0){
            const matched=targetActive.find(e=>{
              const src=e.sourceIdentity;
              const node=src?summonNodes.get(`${src.targetAsset??src.asset}|${src.targetLocalId??src.localId}`):null;
              return node?.data?.fields?.elementConfigId===elementId;
            });
            return matched?Math.max(1,matched.stacks??1):0;
          }
          return (weakBreak?.readElementCountAt({elementId,timeMs,sourceSequencePath:readPath})??0)+
            targetInjections.readElementCountAt({elementId,timeMs,sourceSequencePath:readPath,activeEffects:targetActive});
        }
        const observedSeq=recordedContact?.sequence;
        const matched=observedTargetElements.filter(row=>row.elementId===elementId&&(
          Number.isSafeInteger(observedSeq)
            ? row.startSequence<=observedSeq&&(row.stopSequence==null||row.stopSequence>observedSeq)
            : (row.startTimeMs<timeMs||row.startTimeMs===timeMs&&compareSourceSequencePaths(row.startSequencePath,readPath)<=0)&&
              (row.stopTimeMs==null||row.stopTimeMs>timeMs||row.stopTimeMs===timeMs&&compareSourceSequencePaths(row.stopSequencePath,readPath)>0)
        ));
        if(subConditionType===0)return matched.length?Math.max(1,matched[0].layers??1):0;
        return matched.length;
      }
      const matched=active.filter(e=>{
        const src=e.sourceIdentity;
        const node=src?summonNodes.get(`${src.targetAsset??src.asset}|${src.targetLocalId??src.localId}`):null;
        return node?.data?.fields?.elementConfigId===elementId;
      });
      if(subConditionType===0)return matched.length?Math.max(1,matched[0].stacks??1):0;
      return matched.length;
    };
    const relevantIds=input.trackKey==='selfEnergyChange'?[105,227,228]:input.trackKey==='enemyToughnessDamage'?[222,230]:
      packet.damage?.mode==='real'?(damageProfile?[1,3,229]:[1]):
        [1,3,7,8,21,29,31,107,229,231,232,...Object.values(contract.elementPropertyIds??{}),51,52,53,54,55,56,57,58,59,60];
    const normalizeHeroIdForAttr=rawId=>{
      if(rawId==null)return null;
      if(Number.isSafeInteger(rawId))return rawId;
      const text=String(rawId);
      const match=/^(?:actor-|hero:|hero-)?(\d+)$/.exec(text);
      return match?Number(match[1]):text.replace(/^actor-/,'');
    };
    const resolvePetInfoForAttr=effect=>{
      const si=effect.sourceIdentity??{};
      const instId=si.nativePetInstanceId??(typeof effect.sourceActorId==='string'&&effect.sourceActorId.startsWith('pet:')?effect.sourceActorId:null);
      if(instId){
        const inst=petCommands?.instances?.get(instId);
        if(inst?.petId!=null)return {petId:inst.petId,ownerActorId:inst.ownerActorId??null};
        const m=/^pet:(actor-[^:]+):(\d+)$/.exec(instId);
        if(m)return {petId:Number(m[2]),ownerActorId:m[1]};
      }
      const mId=/^(?:cn-pet-passive|kibo-passive):(\d+)/.exec(String(effect.effectId??''));
      if(mId)return {petId:Number(mId[1]),ownerActorId:effect.sourceActorId??null};
      return null;
    };
    const buildBucketInput=(effect,modifier,effectiveRaw,side)=>{
      const id=String(effect.effectId??'');
      const cmdId=String(effect.id??'');
      const si=effect.sourceIdentity??{};
      const instanceKey=effect.instanceKey??`${effect.targetKind??(side==='target'?'enemy':'actor')}|${effect.targetId??''}|${id}`;
      let providerKey=null,origin=side==='target'?'debuff':'skill',petId=null,ownerActorId=null;
      if(cmdId.startsWith('abyss-entry:')||id.startsWith('abyss:')||si.roomId!=null){
        const roomId=si.roomId??preset?.abyss?.roomId??'unknown';
        providerKey=`abyss:${roomId}`;origin='abyss-entry';
      }else if(id.startsWith('cn-mark:')){
        const heroId=normalizeHeroIdForAttr(effect.sourceActorId??si.sourceActorId??null);
        providerKey=heroId!=null?`hero:${heroId}`:null;origin='mark';
      }else{
        const petInfo=resolvePetInfoForAttr(effect);
        if(petInfo){
          providerKey=`kibo:${petInfo.petId}`;origin='kibo-passive';
          petId=petInfo.petId;ownerActorId=petInfo.ownerActorId;
        }else{
          const rawSource=effect.sourceActorId??si.sourceActorId??effect.actorId??(side==='attacker'?effect.targetId:null);
          const heroId=normalizeHeroIdForAttr(rawSource);
          providerKey=heroId!=null?`hero:${heroId}`:null;
          const ownerActor=rawSource?scenario.actors.find(a=>a.id===rawSource||a.characterId===heroId):null;
          const isSoul=si.soulessenceId!=null||(si.skillId!=null&&ownerActor?.cnCultivationAttributes?.loadout?.soulessence?.skillId===si.skillId);
          if(isSoul)origin='soulessence';
          else if(si.setId!=null||cmdId.includes(':set:')||String(effect.effectName??'').startsWith('四件套'))origin='equipment-set';
          else if(si.skillEntryId!=null||id.startsWith('cn-equipment:')||si.nativeLoadoutPolicy)origin='equipment-grade';
          else origin=side==='target'?'debuff':'skill';
        }
      }
      return {
        instanceKey,
        providerKey,
        effectId:id||null,
        origin,
        bucket:modifier.bucket==='dynamicPercent'?'dynamicPercent':'dynamicExtra',
        attributeId:modifier.attributeId,
        value:effectiveRaw,
        side,
        label:effect.effectName??id,
        ...(petId!=null?{petId,ownerActorId}:{}),
        ...(si.skillId!=null?{sourceSkillId:si.skillId}:{}),
        ...(si.soulessenceId!=null?{soulessenceId:si.soulessenceId}:{}),
        ...(si.setId!=null?{setId:si.setId}:{}),
      };
    };
    const actorBucketInputs=[];
    const collectActorModifiers=(effects,readPath,recordConditions)=>{
    extras.clear();percent.clear();actorBucketInputs.length=0;requiresRawMasteryChance=false;
    for (const effect of effects) for (const modifier of effect.modifiers ?? []) {
      if (!effect.appliedToCalculators) continue;
      if(!relevantIds.includes(modifier.attributeId)) continue;
      let conditionMultiplier=1;
      if(modifier.calculationCondition){
        const condition=modifier.calculationCondition;
        if(!knownCalculationConditionPolicies.has(condition.policy))
          throw new Error(`不支持的计算期属性条件策略：${String(condition.policy)}`);
        const source=effect.sourceIdentity;
        const element=summonNodes.get(`${source?.targetAsset??source?.asset}|${source?.targetLocalId??source?.localId}`);
        const recordCheck=extra=>{
          if(!recordConditions)return;
          const check={id:`${packet.hitKey}:condition:${effect.effectId}`,kind:'native-damage-property-condition',actorId:packet.actorId,
            actionId:packet.actionId,hitKey:packet.hitKey,timeMs,sourceSequencePath:packet.sourceSequencePath,
            elementId:element?.data.fields.elementConfigId,effectName:effect.effectName,
            policy:condition.policy,attributeId:modifier.attributeId,valueRaw:modifier.valueRaw,
            calculationPhase:condition.policy==='source-continuous-active-skill-tag'?'continuous':'before-output',...extra};
          layerInjections.journal.push(check);calculationConditionChecks.push(check);
        };
        if(condition.policy==='source-continuous-active-skill-tag'){
          // ChangePropertyElement.OnUpdate (checkType=1) tracks active CurSkillTag continuously across all tracks.
          const activeTags=readActiveSkillTags(attackerEntityId,readPath);
          const passed=Array.isArray(activeTags)&&activeTags.includes(condition.skillTag);
          recordCheck({skillTag:condition.skillTag,passed,applied:passed});
          if(!passed)continue;
        }else{
          // DamageEventTriggerUtility.OnBeforeAttack invokes startCalculateDamageHandler only
          // for non-Heal/non-Shield/non-ignoreDamageEvent damage calculations (never SP/weakness).
          if(input.trackKey!=='enemyHpDamage'||packet.damage?.ignoreDamageEvent===true)continue;
          if(condition.policy==='source-active-skill-tag-on-damage'){
            const activeTags=readActiveSkillTags(attackerEntityId,readPath);
            if(!Array.isArray(activeTags)||!activeTags.includes(condition.skillTag))continue;
          }else if(condition.policy==='source-entity-element-mask-on-damage'){
            const actualMask=readEntityElementMask(condition.targetType);
            if(!Number.isSafeInteger(actualMask)){
              recordCheck({targetType:condition.targetType,requiredMask:condition.elementMask,actualMask:null,passed:false,applied:false,reason:'entity-element-mask-missing'});
              continue;
            }
            const passed=(actualMask&condition.elementMask)!==0;
            recordCheck({targetType:condition.targetType,requiredMask:condition.elementMask,actualMask,passed,applied:passed});
            if(!passed)continue;
          }else if(condition.policy==='source-element-tag-count-on-damage'){
            const rawCount=readEntityElementTagCount(condition.targetType,condition.elementTag,readPath);
            const changeCount=Math.min(rawCount,condition.maxChangeCount);
            const passed=changeCount>0;
            recordCheck({targetType:condition.targetType,elementTag:condition.elementTag,rawCount,count:changeCount,maxChangeCount:condition.maxChangeCount,passed,applied:passed});
            if(!passed)continue;
            conditionMultiplier=changeCount;
          }else if(condition.policy==='source-target-element-count-on-damage'||condition.policy==='source-element-id-on-damage'){
            const targetType=condition.policy==='source-target-element-count-on-damage'?1:condition.targetType;
            const subConditionType=condition.policy==='source-target-element-count-on-damage'?1:condition.subConditionType;
            if(!Number.isSafeInteger(condition.elementId)||!Number.isSafeInteger(condition.maxChangeCount)||condition.maxChangeCount<1)
              throw new Error('计算时属性条件缺少有效元素配置');
            const rawCount=readElementIdCountOrLayers(targetType,condition.elementId,subConditionType,readPath);
            const changeCount=Math.min(rawCount,condition.maxChangeCount);
            const passed=rawCount>0&&changeCount>0;
            recordCheck({conditionElementId:condition.elementId,targetType,subConditionType,count:changeCount,rawCount,maxChangeCount:condition.maxChangeCount,passed,applied:passed});
            if(!passed)continue;
            conditionMultiplier=changeCount;
          }else if(condition.policy==='source-target-monster-type-on-damage'){
            const enemyType=readTargetMonsterType(condition.targetType);
            if(!Number.isSafeInteger(enemyType)){
              recordCheck({targetType:condition.targetType,monsterTypeMask:condition.monsterTypeMask,enemyType:null,passed:false,applied:false,reason:'target-monster-type-missing'});
              continue;
            }
            const passed=(condition.monsterTypeMask&(1<<enemyType))!==0;
            recordCheck({targetType:condition.targetType,monsterTypeMask:condition.monsterTypeMask,enemyType,passed,applied:passed});
            if(!passed)continue;
          }
        }
      }
      if(modifier.propertyTags?.length) {
        if(enhancedExecutorActorId)continue;
        if(!Array.isArray(packet.damage?.propertyTags)) throw new Error('CN equipment property tags require a hit binding');
        if(!matchesVerifiedBattlePropertyTags(modifier.propertyTags,packet.damage.propertyTags)) continue;
      }
      const map=modifier.bucket==='dynamicPercent'?percent:extras;
      if(modifier.attributeId===231&&modifier.requiresRawPropertyBaseline) requiresRawMasteryChance=true;
      const effectiveRaw=modifier.valueRaw*(modifier.scaleWithStacks?effect.stacks:1)*conditionMultiplier;
      map.set(modifier.attributeId,(map.get(modifier.attributeId)??0)+effectiveRaw);
      if(input.trackKey==='enemyHpDamage'&&effectiveRaw!==0)actorBucketInputs.push(buildBucketInput(effect,modifier,effectiveRaw,'attacker'));
    }
    };
    collectActorModifiers(active,initialReadPath,true);
    const targetExtras=new Map(),targetPercent=new Map(),targetBucketInputs=[];
    const targetRelevantIds=input.trackKey==='selfEnergyChange'?[]:
      input.trackKey==='enemyToughnessDamage'?[202,205,206,207,208,209,210,211,212,213,214]:
      packet.damage?.mode==='real'?[221,234]:
      [3,22,61,62,63,64,65,66,67,68,69,70,101,221,233,234];
    const collectTargetModifiers=readPath=>{
    targetExtras.clear();targetPercent.clear();targetBucketInputs.length=0;
    for (const effect of resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'enemy',targetId:packet.targetId,
      calculatorOnly:true,settlingSourceSequencePath:readPath})) for (const m of effect.modifiers ?? []) {
      if(!effect.appliedToCalculators)continue;
      if(!targetRelevantIds.includes(m.attributeId))continue;
      if(m.calculationCondition){
        if(!knownCalculationConditionPolicies.has(m.calculationCondition.policy))
          throw new Error(`不支持的敌方计算期属性条件策略：${String(m.calculationCondition.policy)}`);
        // DamageEventTriggerUtility.OnBeforeReceiveAttack never invokes startCalculateDamageHandler
        // on p_executor; checkType=2 modifiers on the receiving enemy never activate during incoming hits.
        continue;
      }
      if(m.propertyTags?.length){
        if(input.trackKey!=='enemyHpDamage')continue;
        if(!Array.isArray(packet.damage?.propertyTags))throw new Error('CN target property tags require a hit binding');
        if(!matchesVerifiedBattlePropertyTags(m.propertyTags,packet.damage.propertyTags))continue;
      }
      const map=m.bucket==='dynamicPercent'?targetPercent:targetExtras;
      const effectiveRaw=m.valueRaw*(m.scaleWithStacks?effect.stacks:1);
      map.set(m.attributeId,(map.get(m.attributeId)??0)+effectiveRaw);
      if(input.trackKey==='enemyHpDamage'&&effectiveRaw!==0)targetBucketInputs.push(buildBucketInput(effect,m,effectiveRaw,'target'));
    }
    };
    collectTargetModifiers(initialReadPath);
    let value,trace,ordinaryCriticalDecision=null;
    if (input.trackKey==='enemyHpDamage') {
      if (!packet.damage) throw new TypeError('CN damage inputs missing');
      applyShieldEventsBefore(packet);
      if ([packet.shields,packet.damage.valueShields,packet.damage.hitCountShields,
        scenario.initialRuntimeState?.enemy?.valueShields,scenario.initialRuntimeState?.enemy?.hitCountShields]
        .some(shields=>(shields?.length ?? 0)>0))
        throw new Error('CN shield settlement requires current shield policy');
      const useFloat32Properties=packet.damage.propertyPrecision==='float32';
      const f32=Math.fround;
      const propertyBounds=packet.damage.propertyBounds??null;
      // Public beta 3217420 BattlePropertyData.GetPropertyValue(isRatio):
      // ((dynBase + baseValue) * (1f + dynPct) + dynExtra) / (isRatio ? ratio : 1f),
      // then Mathf.Clamp using TDBattleInfo minimumValue/maximumValue / ratio.
      const f32Prop=(attrId,base,pctBasis,extra,isRatio)=>{
        const bound=propertyBounds?.[attrId];
        const denom=isRatio?10000:1;
        const clampRatio=bound?.ratio??denom;
        const dynPct=pctBasis?f32(f32(pctBasis)/10000):0;
        let out=f32(f32(f32(f32(base)*f32(1+dynPct))+f32(extra))/denom);
        if(bound?.useMin)out=Math.max(out,f32(bound.min/clampRatio));
        if(bound?.useMax)out=Math.min(out,f32(bound.max/clampRatio));
        return out;
      };
      let baseDamage=packet.damage.baseDamage;
      let formulaEvaluation=null;
      let baseScaling=null;
      if (packet.damage.nativeFormula) {
        if (packet.damage.attackRatioBasisPoints!=null || packet.damage.baseDamage!=null)
          throw new Error('CN native formula cannot mix with a precomputed base or ratio');
        const context=packet.damage.formulaContext;
        const resolveEntityModifiers=entityId=>{
          const entityExtras=new Map(),entityPercent=new Map(),entityBucketInputs=[];
          const entityEffects=resolveActiveEffectsAt(effectTimeline,timeMs,{
            targetKind:'actor',targetId:entityId,calculatorOnly:true,settlingSourceSequencePath:initialReadPath,
          });
          for(const effect of entityEffects)for(const modifier of effect.modifiers??[]){
            if(!effect.appliedToCalculators||![1,3].includes(modifier.attributeId))continue;
            if(modifier.calculationCondition){
              if(!knownCalculationConditionPolicies.has(modifier.calculationCondition.policy))
                throw new Error(`不支持的独立来源计算期属性条件策略：${String(modifier.calculationCondition.policy)}`);
              // DamageEventTriggerUtility.OnBeforeAttack invokes startCalculateDamageHandler
              // only on p_attacker, never on a separate p_source !== p_attacker.
              continue;
            }
            if(modifier.propertyTags?.length){
              if(!Array.isArray(packet.damage?.propertyTags))throw new Error('CN source property tags require a hit binding');
              if(!matchesVerifiedBattlePropertyTags(modifier.propertyTags,packet.damage.propertyTags))continue;
            }
            const map=modifier.bucket==='dynamicPercent'?entityPercent:entityExtras;
            const effectiveRaw=modifier.valueRaw*(modifier.scaleWithStacks?effect.stacks:1);
            map.set(modifier.attributeId,(map.get(modifier.attributeId)??0)+effectiveRaw);
            if(effectiveRaw!==0)entityBucketInputs.push(buildBucketInput(effect,modifier,effectiveRaw,'attacker'));
          }
          return {extras:entityExtras,percent:entityPercent,bucketInputs:entityBucketInputs};
        };
        let separateSourceMods=null;
        formulaEvaluation=evaluateCnNativeFormula({program:packet.damage.nativeFormula,
          parameters:packet.damage.formulaParameters,resolveProperty:item=>{
            if(dotSnapshot&&item.targetType===2&&item.typeInt===-1&&item.prefix===1&&item.isFilter===0&&
                Number.isSafeInteger(item.customInt)&&item.customInt<0){
              const elementId=packet.damage.formulaParameters[-item.customInt];
              return readDamageTargetElementCountAt({elementId,targetId:packet.targetId,timeMs,sourceSequencePath:initialReadPath});
            }
            if(item.targetType===3&&item.prefix===1&&item.isFilter===0&&Number.isSafeInteger(item.customInt)&&item.customInt<0){
              const elementId=packet.damage.formulaParameters[-item.customInt];
              if(item.typeInt===-1){
                const layer=context?.recordedElementLayers?.[elementId];
                if(!Number.isSafeInteger(layer)||layer<=0)throw new Error('CN formula source element layer missing');
                return layer;
              }
              if(item.typeInt===-15){
                const count=context?.recordedConsumePackCounts?.[elementId];
                if(!Number.isSafeInteger(count)||count<=0)throw new Error('CN formula consume pack count missing');
                return count;
              }
            }
            if (item.prefix!==1||item.isFilter||item.customInt!==0)
              throw new Error('unbound CN native property selector');
            if ((scenario.build===CN_PUBLIC_BETA_BUILD||live)&&item.targetType===2&&[5,-2].includes(item.typeInt)) {
              const hp=input.stateBefore?.enemyHp;
              // A fresh scenario starts at full HP. Continued cycles carry a
              // separate maximum because their initial HP can be lower.
              const maxHp=hp?.maxValue??(hp?.baselineStatus==='baseline-derived-from-scenario-enemy-max-hp'?hp.initialValue:null);
              if (!Number.isFinite(maxHp)||!Number.isFinite(hp.currentValue))
                throw new Error('公测目标生命公式需要本次伤害前的生命状态');
              return item.typeInt===5?maxHp:recordedContact?.hpBefore??hp.currentValue;
            }
            if (item.targetType===3&&context?.sourceEntityId&&context.sourceEntityId!==attackerEntityId) {
              if (item.typeInt===-19) {
                if (Number.isInteger(context.sourceHeroGrade)&&context.sourceHeroGrade>=0) return context.sourceHeroGrade;
                throw new Error('CN formula separate source hero grade missing');
              }
              separateSourceMods??=resolveEntityModifiers(context.sourceEntityId);
              if (item.typeInt===1) {
                if (!Number.isFinite(context.sourceAttack)) throw new Error('CN native source ATK input missing');
                const resolved=useFloat32Properties
                  ? f32Prop(1,context.sourceAttack,separateSourceMods.percent.get(1)??0,separateSourceMods.extras.get(1)??0,false)
                  : Math.fround(context.sourceAttack*(1+(separateSourceMods.percent.get(1)??0)/10000)+(separateSourceMods.extras.get(1)??0));
                baseScaling??={stat:'attack',attributeId:1,baseValue:context.sourceAttack,fullValue:resolved,
                  bucketInputs:separateSourceMods.bucketInputs.filter(entry=>entry.attributeId===1)};
                return resolved;
              }
              if (item.typeInt===3) {
                if (!Number.isFinite(context.sourceDefense)||!useFloat32Properties&&context.sourceDefense<0) throw new Error('CN native source DEF input missing');
                const resolved=useFloat32Properties
                  ? f32Prop(3,context.sourceDefense,separateSourceMods.percent.get(3)??0,separateSourceMods.extras.get(3)??0,false)
                  : Math.fround(context.sourceDefense*(1+(separateSourceMods.percent.get(3)??0)/10000)+(separateSourceMods.extras.get(3)??0));
                baseScaling??={stat:'actorDefense',attributeId:3,baseValue:context.sourceDefense,fullValue:resolved,
                  bucketInputs:separateSourceMods.bucketInputs.filter(entry=>entry.attributeId===3)};
                return resolved;
              }
              throw new Error(`unbound CN native property ${item.typeInt}`);
            }
            const actorId=item.targetType===1?context?.selfActorId:item.targetType===3?context?.sourceActorId:null;
            const operandOwner=packet.recordedDamageEntityId?packet.actorId:attackerEntityId;
            if (actorId!==operandOwner) throw new Error('CN formula entity context not bound to current actor');
            if (item.typeInt===1) {
              if (!Number.isFinite(packet.damage.attack)) throw new Error('CN native ATK input missing');
              const resolved=useFloat32Properties
                ? f32Prop(1,packet.damage.attack,percent.get(1)??0,extras.get(1)??0,false)
                : Math.fround(packet.damage.attack*(1+(percent.get(1)??0)/10000)+(extras.get(1)??0));
              baseScaling??={stat:'attack',attributeId:1,baseValue:packet.damage.attack,fullValue:resolved,
                bucketInputs:actorBucketInputs.filter(entry=>entry.attributeId===1)};
              return resolved;
            }
            if(item.typeInt===3){
              if(!Number.isFinite(packet.damage.actorDefense)||!useFloat32Properties&&packet.damage.actorDefense<0)throw new Error('CN native actor DEF input missing');
              const resolved=useFloat32Properties
                ? f32Prop(3,packet.damage.actorDefense,percent.get(3)??0,extras.get(3)??0,false)
                : Math.fround(packet.damage.actorDefense*(1+(percent.get(3)??0)/10000)+(extras.get(3)??0));
              baseScaling??={stat:'actorDefense',attributeId:3,baseValue:packet.damage.actorDefense,fullValue:resolved,
                bucketInputs:actorBucketInputs.filter(entry=>entry.attributeId===3)};
              return resolved;
            }
            if (item.typeInt===-19 && item.targetType===3) {
              const grade=scenario.actors.find(actor=>actor.id===actorId)?.recordedHeroGrade??context?.sourceHeroGrade;
              if(Number.isInteger(grade)&&grade>=0)return grade;
            }
            throw new Error(`unbound CN native property ${item.typeInt}`);
          }});
        baseDamage=formulaEvaluation.value;
      } else if (packet.damage.attackRatioBasisPoints!=null) {
        const attack=packet.damage.attack;
        if (!Number.isFinite(attack)) throw new TypeError('CN attack input missing');
        const effective=attack*(1+(percent.get(1)??0)/10000)+(extras.get(1)??0);
        baseDamage=Math.fround(Math.fround(effective)*Math.fround(packet.damage.attackRatioBasisPoints/10000));
        baseScaling={stat:'attack',attributeId:1,baseValue:attack,fullValue:Math.fround(effective),
          bucketInputs:actorBucketInputs.filter(entry=>entry.attributeId===1)};
      } else if (percent.get(1)||extras.get(1)) throw new Error('CN attack modifier requires a bound base formula');
      let critical=packet.damage.critical;
      const isExpectedCrit=packet.damage.mode==='normal'&&packet.damage.criticalPolicy==='expected-critical-reference'&&!packet.damage.ordinaryCriticalSample;
      const criticalChanceAt=()=>{
        const baseRaw=packet.damage.ordinaryCriticalChanceRaw??(packet.damage.criticalChance??0)*10000;
        if(useFloat32Properties)return f32Prop(7,baseRaw,percent.get(7)??0,extras.get(7)??0,false);
        return qToFloat32(qAdd(qMul(qFromFloat(baseRaw),
          qAdd(qFromInt(1),qDiv(qFromFloat(percent.get(7)??0),qFromInt(10000)))),qFromFloat(extras.get(7)??0)));
      };
      const criticalDamageAt=()=>{
        if(!packet.damage.ordinaryCriticalSample&&!isExpectedCrit)return useFloat32Properties
          ? f32Prop(8,packet.damage.ordinaryCriticalDamageRaw??(packet.damage.criticalDamage??1)*10000,percent.get(8)??0,extras.get(8)??0,true)
          : (packet.damage.criticalDamage??1)*(1+(percent.get(8)??0)/10000)+(extras.get(8)??0)/10000;
        if(!Number.isFinite(packet.damage.ordinaryCriticalDamageRaw))throw new Error('CN sampled critical damage raw property is missing');
        if(useFloat32Properties)return f32Prop(8,packet.damage.ordinaryCriticalDamageRaw,percent.get(8)??0,extras.get(8)??0,true);
        return qToFloat32(qDiv(qAdd(qMul(qFromFloat(packet.damage.ordinaryCriticalDamageRaw),
          qAdd(qFromInt(1),qDiv(qFromFloat(percent.get(8)??0),qFromInt(10000)))),qFromFloat(extras.get(8)??0)),qFromInt(10000)));
      };
      let resolvedCriticalChance=packet.damage.criticalChance;
      let rawCriticalChance=packet.damage.criticalChance;
      if(packet.damage.mode==='normal'&&packet.damage.ordinaryCriticalSample){
        const sample=packet.damage.ordinaryCriticalSample;
        if(!sample||!Number.isFinite(packet.damage.ordinaryCriticalChanceRaw))throw new Error('CN ordinary critical sample binding missing');
        const chanceRaw=criticalChanceAt();
        rawCriticalChance=chanceRaw/10000;
        resolvedCriticalChance=Math.min(Math.max(rawCriticalChance,0),1);
        critical=sample.randomRaw<chanceRaw;
        ordinaryCriticalDecision={...sample,actorId:packet.actorId,chanceRaw,critical,
          receiverEntityId:packet.sourceIdentity?.summonedItemInstanceId??attackerEntityId};
      }else if(isExpectedCrit){
        if(!Number.isFinite(packet.damage.ordinaryCriticalChanceRaw))throw new Error('CN expected critical chance raw property is missing');
        const chanceRaw=criticalChanceAt();
        rawCriticalChance=chanceRaw/10000;
        resolvedCriticalChance=Math.min(Math.max(rawCriticalChance,0),1);
        const cd=criticalDamageAt();
        const cdRed=useFloat32Properties
          ? f32Prop(101,(packet.damage.criticalDamageReduction??0)*10000,targetPercent.get(101)??0,targetExtras.get(101)??0,true)
          : (packet.damage.criticalDamageReduction??0)*(1+(targetPercent.get(101)??0)/10000)+(targetExtras.get(101)??0)/10000;
        const effectiveCd=Math.max(f32(f32(cd)-f32(cdRed)),1);
        const crUsed=critical===true?1:resolvedCriticalChance;
        const expectedMultiplier=f32(1+f32(crUsed)*Math.max(0,f32(effectiveCd-1)));
        ordinaryCriticalDecision={
          policy:'expected-critical-reference',
          actorId:packet.actorId,
          receiverEntityId:packet.sourceIdentity?.summonedItemInstanceId??attackerEntityId,
          chanceRaw,
          criticalChance:crUsed,
          criticalDamage:cd,
          effectiveCriticalDamage:effectiveCd,
          expectedMultiplier,
          critical:critical===true,
          clientRandomObserved:false,
        };
      }
      if (extras.get(7) && packet.damage.mode==='normal'&&packet.damage.criticalPolicy!=='non-critical-reference'&&!ordinaryCriticalDecision) {
        if (!Number.isFinite(packet.damage.criticalChance)||!Number.isFinite(packet.damage.criticalRandom))
          throw new Error('CN thunder mark requires ordinary critical chance and sample');
        critical=packet.damage.criticalRandom < packet.damage.criticalChance+extras.get(7)/10000;
      }
      if((equipmentEvents??[]).some(e=>e.eventType===25&&e.hitKey===packet.hitKey&&!skippedActions.has(e.sourceActionId)) &&
          (packet.damage.mode!=='normal'||critical!==true))
        throw new Error('CN BeforeCriticalDamage event does not match the ordinary critical outcome');
      if(ordinaryCriticalDecision)ordinaryCriticalDecision.criticalDamageBeforeEvent=criticalDamageAt();
      const criticalReceipt=packet.damage.mode==='normal'&&critical===true?readHeroDamageReceipt(packet,25,critical):null;
      const legacyCritical=automaticLoadoutRuntime.beforeCritical(packet,criticalReceipt);
      const petEvent25Dispatched=packet.damage.mode==='normal'&&critical===true?dispatchActualPetDamage(packet,25,critical):false;
      const event25Dispatched=dispatchActualHeroDamage(packet,criticalReceipt)||petEvent25Dispatched||legacyCritical;
      if(event25Dispatched){
          const readPath=[...packet.sourceSequencePath,0,3,Number.MAX_SAFE_INTEGER];
          active=actorEffectsAt(readPath);collectActorModifiers(active,readPath,false);collectTargetModifiers(readPath);
      }
      if(ordinaryCriticalDecision){
        ordinaryCriticalDecision.event25Dispatched=event25Dispatched;
        ordinaryCriticalDecision.criticalDamageAfterEvent=criticalDamageAt();
      }
      const elementIds=[...Object.values(contract.elementPropertyIds ?? {}),51,52,53,54,55,56,57,58,59,60];
      if (packet.damage.mode!=='real' && elementIds.some(id=>extras.has(id)) && !Number.isSafeInteger(packet.damage.elementPropertyId))
        throw new Error(`CN dark mark requires current hit element-property binding (${packet.hitKey}, actor ${attackerEntityId}, element ${packet.damage.elementType}, attributes ${elementIds.filter(id=>extras.has(id)).join(',')})`);
      if (packet.damage.mode!=='real' && [...elementIds,61,62,63,64,65,66,67,68,69,70].some(id=>targetExtras.has(id)) && !Number.isSafeInteger(packet.damage.elementDownPropertyId))
        throw new Error('CN dark consumption requires current target element-property binding');
      if(packet.damage.mode==='overlimit'&&requiresRawMasteryChance&&packet.damage.masteryCriticalChanceRaw==null)
        throw new Error('CN fractional mastery modifier requires masteryCriticalChanceRaw');
      let masteryCriticalChance=(packet.damage.masteryCriticalChance??0)+(extras.get(231)??0)/10000;
      let masteryPropertyTrace=null;
      if(packet.damage.mode==='overlimit'&&packet.damage.masteryCriticalChanceRaw!=null) {
        if(useFloat32Properties){
          const propertyRaw=f32Prop(231,packet.damage.masteryCriticalChanceRaw,percent.get(231)??0,extras.get(231)??0,false);
          masteryCriticalChance=f32(propertyRaw/10000);
          masteryPropertyTrace={name:'native-mastery-critical-property',propertyRawFloat32:propertyRaw,value:masteryCriticalChance};
        }else{
          const propertyRaw=qAdd(qFromFloat(packet.damage.masteryCriticalChanceRaw),qFromFloat(extras.get(231)??0));
          const normalized=qDiv(propertyRaw,qFromInt(10000));
          masteryCriticalChance=qToNumber(normalized);
          masteryPropertyTrace={name:'native-mastery-critical-property',propertyRawQ16:propertyRaw.toString(),normalizedQ16:normalized.toString(),value:masteryCriticalChance};
        }
      }
      const effRestraintDelta=(contract.recordedTargetRestraint??preset?.restraintByElement)?.[packet.damage.elementType]??packet.damage.restraintDelta??0;
      const effInBreak=weakBreak?.inBreak()??packet.damage.inBreak;
      const baseBreakDamageUp=weakBreak?weakBreak.damageBonus():(packet.damage.breakDamageUp??0);
      const effBreakDamageUp=weakBreak?(useFloat32Properties?f32Prop(221,baseBreakDamageUp*10000,targetPercent.get(221)??0,targetExtras.get(221)??0,true):baseBreakDamageUp*(1+(targetPercent.get(221)??0)/10000)+(targetExtras.get(221)??0)/10000):packet.damage.breakDamageUp;
      const effBreakDirectDamageUp=damageProfile?(useFloat32Properties?f32Prop(234,(packet.damage.breakDirectDamageUp??0)*10000,targetPercent.get(234)??0,targetExtras.get(234)??0,true):(packet.damage.breakDirectDamageUp??0)*(1+(targetPercent.get(234)??0)/10000)+(targetExtras.get(234)??0)/10000):undefined;
      const effRestraintDamageRate=damageProfile?(useFloat32Properties?f32Prop(232,(packet.damage.restraintDamageRate??0)*10000,percent.get(232)??0,extras.get(232)??0,true):(packet.damage.restraintDamageRate??0)*(1+(percent.get(232)??0)/10000)+(extras.get(232)??0)/10000):undefined;
      const effBeRestrainedDamageRate=damageProfile?(useFloat32Properties?f32Prop(233,(packet.damage.beRestrainedDamageRate??0)*10000,targetPercent.get(233)??0,targetExtras.get(233)??0,true):(packet.damage.beRestrainedDamageRate??0)*(1+(targetPercent.get(233)??0)/10000)+(targetExtras.get(233)??0)/10000):undefined;
      const effFlatPenetration=useFloat32Properties?f32Prop(107,packet.damage.flatPenetration??0,percent.get(107)??0,extras.get(107)??0,false):(packet.damage.flatPenetration??0)+(extras.get(107)??0);
      const effTargetDefense=useFloat32Properties?f32Prop(3,packet.damage.targetDefense,targetPercent.get(3)??0,targetExtras.get(3)??0,false):packet.damage.targetDefense*(1+(targetPercent.get(3)??0)/10000)+(targetExtras.get(3)??0);
      const effMastery=packet.damage.mastery==null?undefined:(useFloat32Properties?f32Prop(229,packet.damage.mastery,percent.get(229)??0,extras.get(229)??0,false):packet.damage.mastery*(1+(percent.get(229)??0)/10000)+(extras.get(229)??0));
      const effCriticalDamage=criticalDamageAt();
      const effCriticalDamageReduction=useFloat32Properties?f32Prop(101,(packet.damage.criticalDamageReduction??0)*10000,targetPercent.get(101)??0,targetExtras.get(101)??0,true):(packet.damage.criticalDamageReduction??0)*(1+(targetPercent.get(101)??0)/10000)+(targetExtras.get(101)??0)/10000;
      const effElementUp=useFloat32Properties?f32Prop(packet.damage.elementPropertyId,packet.damage.elementUpRaw??(packet.damage.elementUp??0)*10000,percent.get(packet.damage.elementPropertyId)??0,extras.get(packet.damage.elementPropertyId)??0,true):(packet.damage.elementUp??0)+(extras.get(packet.damage.elementPropertyId)??0)/10000;
      const effElementDown=useFloat32Properties?f32Prop(packet.damage.elementDownPropertyId,(packet.damage.elementDown??0)*10000,targetPercent.get(packet.damage.elementDownPropertyId)??0,targetExtras.get(packet.damage.elementDownPropertyId)??0,true):(packet.damage.elementDown??0)+(targetExtras.get(packet.damage.elementDownPropertyId)??0)/10000;
      const effPenetration=packet.damage.armerPenetration>=0?(useFloat32Properties?f32(packet.damage.armerPenetration/10000):packet.damage.armerPenetration/10000):
        (useFloat32Properties?f32Prop(29,packet.damage.penetrationRaw??(packet.damage.penetration??0)*10000,percent.get(29)??0,extras.get(29)??0,true):(packet.damage.penetration??0)+(extras.get(29)??0)/10000);
      const effDamageUp=useFloat32Properties?f32Prop(21,packet.damage.damageUpRaw??(packet.damage.damageUp??0)*10000,percent.get(21)??0,extras.get(21)??0,true):(packet.damage.damageUp??0)*(1+(percent.get(21)??0)/10000)+(extras.get(21)??0)/10000;
      const effDamageDown=useFloat32Properties?f32Prop(22,(packet.damage.damageDown??0)*10000,targetPercent.get(22)??0,targetExtras.get(22)??0,true):(packet.damage.damageDown??0)*(1+(targetPercent.get(22)??0)/10000)+(targetExtras.get(22)??0)/10000;
      const calculation=calculateCnDamage({...packet.damage,baseDamage,critical,
        criticalChance:resolvedCriticalChance,
        restraintDelta:effRestraintDelta,
        inBreak:effInBreak,
        breakDamageUp:effBreakDamageUp,
        ...(damageProfile?{
          breakDirectDamageUp:effBreakDirectDamageUp,
          restraintDamageRate:effRestraintDamageRate,
          beRestrainedDamageRate:effBeRestrainedDamageRate,
        }:{}),
        flatPenetration:effFlatPenetration,
        targetDefense:effTargetDefense,
        mastery:effMastery,
        criticalDamage:effCriticalDamage,
        criticalDamageReduction:effCriticalDamageReduction,
        elementUp:effElementUp,
        elementDown:effElementDown,
        penetration:effPenetration,
        damageUp:effDamageUp,
        damageDown:effDamageDown,
        masteryCriticalChance},damageProfile);
      const targetHp=recordedContact?.hpBefore??input.stateBefore?.enemyHpBar?.remainingHp??input.stateBefore?.enemyHp?.currentValue;
      const settledHp=settleHp(packet,packet.damage,calculation,targetHp,shieldSettlement);
      value=packet.damage.mercy===true?Math.min(settledHp.value,Math.max(0,Math.trunc(targetHp)-1)):settledHp.value;
      const stepInputsByName={
        'unified-defense':[
          ...(packet.damage.armerPenetration>=0?[]:actorBucketInputs.filter(entry=>entry.attributeId===29)),
          ...actorBucketInputs.filter(entry=>entry.attributeId===107),
          ...targetBucketInputs.filter(entry=>entry.attributeId===3),
        ],
        'element':[
          ...actorBucketInputs.filter(entry=>entry.attributeId===packet.damage.elementPropertyId),
          ...targetBucketInputs.filter(entry=>entry.attributeId===packet.damage.elementDownPropertyId),
        ],
        'general':[
          ...actorBucketInputs.filter(entry=>entry.attributeId===21),
          ...targetBucketInputs.filter(entry=>entry.attributeId===22),
        ],
        'mastery':actorBucketInputs.filter(entry=>entry.attributeId===229),
        'ordinary-critical':[
          ...actorBucketInputs.filter(entry=>entry.attributeId===7||entry.attributeId===8),
          ...targetBucketInputs.filter(entry=>entry.attributeId===101),
        ],
        'mastery-critical':actorBucketInputs.filter(entry=>entry.attributeId===231),
        'restraint':[
          ...actorBucketInputs.filter(entry=>entry.attributeId===232),
          ...targetBucketInputs.filter(entry=>entry.attributeId===233),
        ],
        'break':targetBucketInputs.filter(entry=>entry.attributeId===221),
        'ordinary-break':targetBucketInputs.filter(entry=>entry.attributeId===221),
        'real-break':targetBucketInputs.filter(entry=>entry.attributeId===221),
        'direct-break':targetBucketInputs.filter(entry=>entry.attributeId===234),
      };
      const stepContextByName={
        'unified-defense':{
          attackerLevel:packet.damage.attackerLevel,
          baseTargetDefense:packet.damage.targetDefense,
          effectiveTargetDefense:effTargetDefense,
          basePenetration:packet.damage.armerPenetration>=0?effPenetration:(packet.damage.penetration??0),
          effectivePenetration:effPenetration,
          baseFlatPenetration:packet.damage.flatPenetration??0,
          effectiveFlatPenetration:effFlatPenetration,
        },
        'element':{
          elementCalFactor:(packet.damage.elementCalFactor??10000)/10000,
          baseElementUp:packet.damage.elementUp??0,
          effectiveElementUp:effElementUp,
          baseElementDown:packet.damage.elementDown??0,
          effectiveElementDown:effElementDown,
        },
        'general':{
          baseDamageUp:packet.damage.damageUp??0,
          effectiveDamageUp:effDamageUp,
          baseDamageDown:packet.damage.damageDown??0,
          effectiveDamageDown:effDamageDown,
        },
        'mastery':{
          baseMastery:packet.damage.mastery??0,
          effectiveMastery:effMastery??0,
          masteryDivisor:packet.damage.mode==='overlimit'?(damageProfile?.overlimitMasteryDivisor??40):(damageProfile?.directMasteryDivisor??null),
        },
        'ordinary-critical':{
          criticalPolicy:packet.damage.criticalPolicy??'non-critical-reference',
          critical:Boolean(critical),
          baseCriticalChance:(packet.damage.ordinaryCriticalChanceRaw??(packet.damage.criticalChance??0)*10000)/10000,
          rawCriticalChance:rawCriticalChance??resolvedCriticalChance??0,
          effectiveCriticalChance:resolvedCriticalChance??0,
          baseCriticalDamage:(packet.damage.ordinaryCriticalDamageRaw??(packet.damage.criticalDamage??1)*10000)/10000,
          effectiveCriticalDamage:effCriticalDamage,
          baseCriticalDamageReduction:packet.damage.criticalDamageReduction??0,
          effectiveCriticalDamageReduction:effCriticalDamageReduction,
        },
        'restraint':{
          restraintDelta:effRestraintDelta,
          baseRestraintDamageRate:packet.damage.restraintDamageRate??0,
          effectiveRestraintDamageRate:effRestraintDamageRate??0,
          baseBeRestrainedDamageRate:packet.damage.beRestrainedDamageRate??0,
          effectiveBeRestrainedDamageRate:effBeRestrainedDamageRate??0,
        },
        'break':{baseBreakDamageUp,effectiveBreakDamageUp:effBreakDamageUp??0},
        'ordinary-break':{baseBreakDamageUp,effectiveBreakDamageUp:effBreakDamageUp??0},
        'real-break':{baseBreakDamageUp,effectiveBreakDamageUp:effBreakDamageUp??0},
        'direct-break':{baseBreakDirectDamageUp:packet.damage.breakDirectDamageUp??0,effectiveBreakDirectDamageUp:effBreakDirectDamageUp??0},
      };
      const annotatedCalcTrace=calculation.trace.map(step=>{
        const inputs=stepInputsByName[step.name];
        const ctx=stepContextByName[step.name];
        if(!inputs?.length&&!ctx)return step;
        return {...step,...(inputs?{bucketInputs:inputs}:{}),...(ctx?{stepContext:ctx}:{})};
      });
      const multiplier=packet.damage.mode==='zero'?unavailableSkillMultiplier('zero-damage'):
        formulaEvaluation?projectCnNativeSkillMultiplier(packet.damage.nativeFormula,formulaEvaluation):
        packet.damage.attackRatioBasisPoints!=null?skillMultiplierEvidence(packet.damage.attackRatioBasisPoints/10000):
        unavailableSkillMultiplier('fixed-damage');
      const baseStep=formulaEvaluation
        ?{name:'native-base-formula',...formulaEvaluation,...multiplier,
          ...(baseScaling?{bucketInputs:baseScaling.bucketInputs,stepContext:{stat:baseScaling.stat,attributeId:baseScaling.attributeId,baseValue:baseScaling.baseValue,fullValue:baseScaling.fullValue}}:{})}
        :null;
      trace=baseStep?[baseStep,...annotatedCalcTrace]:annotatedCalcTrace.map(step=>
        step.name==='base-minimum'||step.name==='source-zero-damage'
          ?{...step,...multiplier,...(baseScaling?{bucketInputs:baseScaling.bucketInputs,stepContext:{stat:baseScaling.stat,attributeId:baseScaling.attributeId,baseValue:baseScaling.baseValue,fullValue:baseScaling.fullValue}}:{})}
          :step);
      if(settledHp.damageBeforeAbsorption!==value||settledHp.shieldAbsorbed>0)
        trace.push({name:'hp-settlement',damageBeforeAbsorption:settledHp.damageBeforeAbsorption,value,shieldAbsorbed:settledHp.shieldAbsorbed});
      if(packet.damage.mercy===true)
        trace.push({name:'source-mercy-hp-floor',hpBefore:targetHp,value});
      if(recordedContact)trace.push({name:'recorded-impact-settlement',hpBefore:targetHp,
        generatedBeforeShield:integerizeCnCombatValue(calculation.value),calculatedAppliedDamage:value,
        breakState:recordedContact.breakState,sourceLine:recordedContact.sourceLine});
      if(ordinaryCriticalDecision)trace.push({name:'source-ordinary-critical',...ordinaryCriticalDecision});
      if(masteryPropertyTrace) trace=[masteryPropertyTrace,...trace];
    } else if (input.trackKey==='enemyToughnessDamage') {
      if (!packet.weakness) throw new TypeError('CN weakness inputs missing');
      const elementType=packet.damage?.elementType;
      const elementWeaknessId=(scenario.build===CN_PUBLIC_BETA_BUILD||live)&&Number.isInteger(elementType)&&elementType>=0&&elementType<=9?205+elementType:null;
      const calculated=calculateCnWeakness({...packet.weakness,breakValue:packet.weakness.breakValue+(extras.get(230)??0),
        inBreak:weakBreak?.inBreak()??packet.weakness.inBreak,
        skillMultiplier:packet.weakness.nativeSkillInfoBinding?.hasSkillInfo===false?1:extras.get(222)||percent.get(222)?qToNumber(qDiv(qAdd(
          qMul(qFromFloat(packet.weakness.skillMultiplierRaw??(packet.weakness.skillMultiplier??1)*10000),
            qAdd(qFromInt(1),qDiv(qFromFloat(percent.get(222)??0),qFromInt(10000)))),
          qFromFloat(extras.get(222)??0)),qFromInt(10000))):(packet.weakness.skillMultiplier??1),
        targetBaseMultiplier:(packet.weakness.targetBaseMultiplier??1)+(targetExtras.get(202)??0)/10000,
        ...(elementWeaknessId==null?{}:{targetElementMultiplier:(packet.weakness.targetElementMultiplier??1)*
          (1+(targetPercent.get(elementWeaknessId)??0)/10000)+(targetExtras.get(elementWeaknessId)??0)/10000})});
      value=integerizeCnCombatValue(calculated.value);trace=calculated.trace;
      const joint=jointStrikeAt(packet),point=input.stateBefore?.enemyToughness?.currentValue;
      if(joint&&!packet.weakness.useOneBreak){
        value=0;trace.push({name:'joint-strike-weakness-lock',actionId:joint.actionId});
      }else if(packet.weakness.useOneBreak&&!weakBreak?.inBreak()&&Number.isFinite(point)&&point>0&&
          point<(weakBreak?.jointStrikeBreakThreshold()??0)){
        value=point;trace.push({name:'joint-strike-force-break',actionId:joint?.actionId??packet.actionId});
      }
      if(packet.weakness.nativeSkillInfoBinding)trace.push({name:'source-weakness-skill-info',...packet.weakness.nativeSkillInfoBinding});
    } else if (input.trackKey==='selfEnergyChange') {
      if (!packet.energy) throw new TypeError('CN energy inputs missing');
      if(packet.energy.mode==='cost') {
        const current=input.stateBefore?.selfEnergy?.currentValue;
        const confirmed=contract.recoveredAbyssCasts?.policy==='observed-native-casts'?
          contract.recoveredAbyssCasts.spCosts.find(row=>row.actionId===packet.actionId&&row.actorId===packet.actorId):null;
        if(confirmed&&Number.isFinite(current)&&confirmed.before-confirmed.after===packet.energy.amount&&
          confirmed.after>=0&&confirmed.before<=input.stateBefore.selfEnergy.maxValue){
          used.add(`${packet.hitKey}|${input.trackKey}`);
          return {delta:confirmed.after-current,status:'cn-recorded-sp-resync',sourceKind:'cn-recorded-action-cost',numericPrecision:'exact',
            trace:[{name:'recorded-sp-at-skill-cost',...confirmed,predictedBefore:current,correction:confirmed.before-current}]};
        }
        if(!Number.isFinite(current)||qFromFloat(current)<qFromFloat(packet.energy.amount)){
          const message=`CN insufficient SP for action ${packet.actionId}`;
          if(!Number.isFinite(current)||!Number.isFinite(packet.energy.amount))throw new Error(message);
          const derived=scenario.cnTriggeredSkillDerivations?.find(row=>row.actionId===packet.actionId);
          const sourceAction=scenario.actions.find(row=>row.id===packet.actionId);
          const rootActionId=derived?.semanticActionId??sourceAction?.sourceSwitchActionId??packet.actionId;
          throw cnActionRejection(message,packet.actionId,'insufficient-sp',{
            rootActionId,actorId:packet.actorId,timeMs,available:current,required:packet.energy.amount,
            sourceEvidence:'source-base-sp-cost',
          });
        }
      }
      const ownSp=packet.energy.nativeOwnElement?evaluateCnOwnSpRecovery({request:packet.energy.nativeOwnElement,formulas:ownBinding.formulas,
        resolveProperty:query=>nativeLayers.resolveProperty(query)}):null;
      const ownSpRecord=ownSp?{id:packet.hitKey,actorId:packet.actorId,actionId:packet.actionId,timeMs:packet.timeMs,
        sourceSequencePath:packet.sourceSequencePath,sourceKey:packet.energy.nativeOwnElement.sourceKey,
        elementId:packet.sourceIdentity.elementConfigId,effectName:packet.energy.nativeOwnElement.element.data.fields.elementNameVS?.value,
        admitted:ownSp.admitted,amount:ownSp.amount,delta:0,condition:ownSp.condition,probability:ownSp.probability,
        reason:ownSp.admitted?'source-condition-admitted':'source-condition-rejected'}:null;
      if(ownSpRecord&&packet.energy.nativeOwnElement.levelBinding)Object.assign(ownSpRecord,{
        levelBinding:packet.energy.nativeOwnElement.levelBinding,recoveryPolicy:packet.energy.nativeOwnElement.recoveryPolicy,
        sourceEffectName:ownSpRecord.effectName,effectName:'技能额外回能'});
      if(ownSpRecord&&packet.energy.nativeOwnElement.sourceTimeTrigger)Object.assign(ownSpRecord,{
        sourceActorId:packet.energy.nativeOwnElement.actorId,sourceListenerId:packet.energy.nativeOwnElement.sourceListenerId,
        timeTrigger:packet.energy.nativeOwnElement.sourceTimeTrigger,
        effectName:packet.energy.nativeOwnElement.sourceTimeTrigger.effectTargetType===15?'周期全队回能':'周期回能'});
      if(ownSpRecord&&packet.energy.nativeOwnElement.nativeElementGet)Object.assign(ownSpRecord,{
        nativeElementGet:packet.energy.nativeOwnElement.nativeElementGet,sourceActorId:packet.sourceActorId,
        causedByHitKey:packet.sourceIdentity.causedByHitKey,
        effectName:packet.energy.nativeOwnElement.loadoutActivation?.displayName??'获取元素回能'});
      if(ownSpRecord&&packet.energy.nativeOwnElement.nativeAfterHeal){
        const heal=packet.energy.nativeOwnElement.nativeAfterHeal;
        Object.assign(ownSpRecord,{kind:'native-after-heal-sp',effectName:'治疗触发回能',sourceActorId:packet.sourceActorId,
          healingEventId:heal.id,causedByHitKey:heal.hitKey,healerEntityId:heal.healerEntityId,receiverEntityId:heal.targetEntityId,
          enhanceable:packet.energy.enhanceable,shareType:0,sourceIdentity:packet.sourceIdentity});
      }
      if(ownSpRecord&&packet.energy.nativeOwnElement.soleActorSharingReference)ownSpRecord.soleActorSharingReference=true;
      if(ownSpRecord&&packet.energy.nativeOwnElement.teamSharingReference&&
          packet.energy.nativeOwnElement.recoveryPolicy==='source-own-opaque-control-zero-interval-reference')Object.assign(ownSpRecord,{
        teamSharingReference:true,sourceActorId:packet.energy.nativeOwnElement.actorId,
        executorActorId:packet.energy.nativeOwnElement.actorId,resourceReceiverActorId:packet.actorId});
      if(ownSpRecord&&packet.energy.nativeOwnElement.teamSpCopy)Object.assign(ownSpRecord,{
        teamSpCopy:packet.energy.nativeOwnElement.teamSpCopy,sourceActorId:packet.sourceActorId,
        executorActorId:packet.actorId,resourceReceiverActorId:packet.actorId,
        recoveryPolicy:packet.energy.nativeOwnElement.recoveryPolicy});
      if(ownSpRecord)ownSpRecoveryJournal.push(ownSpRecord);
      if(ownSp&&!ownSp.admitted){
        used.add(`${packet.hitKey}|${input.trackKey}`);
        return {delta:0,status:'cn-source-condition-rejected',sourceKind:'cn-native-runtime',numericPrecision:'exact',
          trace:[{name:'native-own-sp-condition',...ownSp}]};
      }
      let admission=null;
      if(packet.energy.nativeRecovery) {
        if((packet.energy.mode!=='hit'&&!ownSp)||packet.energy.intervalAllowed!=null)
          throw new Error('CN native hit recovery cannot mix manual admission or another SP mode');
        admission=admitSpRecovery({actorId:packet.actorId,recovery:packet.energy.nativeRecovery});
      }
      const isAutoSp=packet.energy.mode==='auto';
      const hitBonuses={
        generalBonus:(packet.energy.generalBonus??0)+(isAutoSp?(packet.energy.generalBonus??0)*(percent.get(105)??0)/10000:0)+(extras.get(105)??0)/10000,
        attackBonus:(packet.energy.attackBonus??0)+(extras.get(228)??0)/10000,
        ...(isAutoSp?{autoBonus:(packet.energy.autoBonus??0)*(1+(percent.get(227)??0)/10000)+(extras.get(227)??0)/10000}:{})};
      const enhancedOwn=packet.energy.nativeOwnElement?.enhancedExecutorReference===true;
      const enhancedDirect=damageProfile&&packet.energy.enhanceable===true&&(enhancedOwn||packet.sourceIdentity.timerElementId===101010216);
      const receiverRecoveryBonus=enhancedDirect?hitBonuses.generalBonus+(packet.energy.generalBonus??0)*(percent.get(105)??0)/10000:undefined;
      const floorDirectSp=live&&packet.energy.mode==='direct';
      const calculated=calculateCnSp({...packet.energy,...(ownSp?{amount:admission.allowed?ownSp.amount:0}:{}),
        ...(admission?{intervalAllowed:admission.allowed}:{}),...hitBonuses,
        ...(enhancedDirect?{receiverRecoveryBonus}:{}),
        ...(floorDirectSp?{floorDirectSp:true}:{})});
      if(enhancedOwn&&ownSpRecord)Object.assign(ownSpRecord,{enhanceable:true,executorActorId:enhancedExecutorActorId,
        receiverRecoveryBonus,generatedSp:calculated.value});
      const petRaw=packet.energy.petRecoverSp;
      if(petCommands&&packet.energy.mode==='hit'&&packet.energy.recoverSp>0&&petRaw!=null&&petRaw!==0&&
          admission&&admission.reason!=='native-sp-interval'&&!packet.sourceIdentity.nativeEnemyInstanceId){
        const node=summonNodes.get(`${packet.sourceIdentity.asset}|${packet.sourceIdentity.localId}`);
        if(node?.source.type!=='ConfigTDamageElementParams'||node.data.fields.petRecoverSP!==petRaw||
            node.data.fields.recoverSP!==packet.energy.recoverSp||!packet.damage||!packet.sourceSequencePath?.length||
            !scenario.actors.some(a=>a.id===packet.actorId&&a.initialHp!==0))
          throw new Error('奇波普通回能需要实际命中与英雄来源');
        const petDelta=calculateCnSp({mode:'hit',intervalAllowed:true,recoverSp:petRaw,...hitBonuses}).value;
        const recoveryPath=[...packet.sourceSequencePath,2,Number.MAX_SAFE_INTEGER];
        const petGeneRecoveryBonus={};
        if(hasPetGenes)for(const pet of petCommands.instances.values()){
          const effects=resolveActiveEffectsAt(effectTimeline,timeMs,{targetKind:'actor',targetId:pet.id,calculatorOnly:true,
            settlingSourceSequencePath:recoveryPath}).filter(effect=>petCommands.casts.get(effect.sourceIdentity?.nativePetCastId)?.geneProvenance);
          const bonuses=effects.flatMap(effect=>effect.modifiers.flatMap(m=>
            [105,228].includes(m.attributeId)&&m.bucket==='dynamicExtra'&&!m.propertyTags?.length&&!m.calculationCondition
              ?[m.valueRaw*(m.scaleWithStacks?effect.stacks:1)]:[]));
          if(bonuses.length)petGeneRecoveryBonus[pet.id]=Math.fround(bonuses.reduce((sum,bonus)=>sum+bonus,0)/10000);
        }
        petHitRecoveries.push({hitKey:packet.hitKey,actorId:packet.actorId,timeMs,
          sourceSequencePath:recoveryPath,recoveryId:packet.energy.nativeRecovery.id,petRecoverSp:petRaw,petDelta,
          ...(Object.keys(petGeneRecoveryBonus).length?{petGeneRecoveryBonus}:{})});
      }
      value=calculated.value;trace=[...(ownSp?[{name:'native-own-sp-condition',...ownSp}]:[]),...(admission?[{name:'native-sp-admission',...admission}]:[]),...calculated.trace];
      if(ownSpRecord&&!admission.allowed)ownSpRecord.reason=admission.reason;
      if(packet.energy.mode==='cost') trace.push({name:'source-base-action-cost',policy:packet.costPolicy,amount:packet.energy.amount});
      if(isAutoSp||enhancedDirect||(packet.energy.mode==='hit'||ownSp) && (admission?.allowed??packet.energy.intervalAllowed)||
          (packet.generatedEquipmentEvent||packet.sourceIdentity.nativePetResourceReceiptId||floorDirectSp&&(!ownSp||admission?.allowed))&&packet.energy.mode==='direct') {
        const state=input.stateBefore?.selfEnergy;
        const settled=settleCnHitSp({currentValue:state?.currentValue,maxValue:state?.maxValue,generated:value});
        value=settled.delta;trace.push({name:'receiver-add-cap-q16',...settled});
      }
      if(ownSpRecord)ownSpRecord.delta=value;
      if(ownSpRecord?.kind==='native-after-heal-sp')ownSpRecord.generatedSp=calculated.value;
    } else throw new TypeError('unsupported CN track');
    if(packet.sourceIdentity.propertyTagSource==='element-types') trace.push({name:'source-property-tags',tags:packet.damage.propertyTags,
      sourceIdentity:packet.sourceIdentity,scope:'parsed-element-types'});
    if(independentSnapshot)trace.push({name:'independent-creation-attributes',snapshotId:independentSnapshot.id,timeMs:independentSnapshot.timeMs});
    if(dotSnapshot)trace.push({name:'source-dot-application-attributes',...dotSnapshot});
    if(input.trackKey==='enemyHpDamage'&&packet.damage?.gradeAttributeBinding)
      trace.push({name:'source-grade-static-attributes',...packet.damage.gradeAttributeBinding});
    if(input.trackKey==='enemyHpDamage'&&packet.damage?.cultivationAttributeBinding)
      trace.push({name:'source-cultivation-static-attributes',...packet.damage.cultivationAttributeBinding,
        attack:packet.damage.attack,mastery:packet.damage.mastery});
    if(input.trackKey==='enemyHpDamage'&&packet.damage?.nativeEnemyAttributeBinding)
      trace.push({name:'source-enemy-instance-attributes',...packet.damage.nativeEnemyAttributeBinding,
        attack:packet.damage.attack,mastery:packet.damage.mastery});
    used.add(`${packet.hitKey}|${input.trackKey}`);
    if(calculationConditionChecks.length)trace.push({name:'source-damage-property-conditions',checks:calculationConditionChecks});
    return {delta:value,status:'cn-timeline-calculated',sourceKind:packet.energy?.mode==='cost'?'cn-source-base-cost-policy':'cn-native-runtime',trace,
      ...(input.trackKey==='selfEnergyChange'?{numericPrecision:'exact'}:{})};
  };
  const triggeredSkillCasts=compileCnAfterDamageSkillCasts({scenario,contract,listeners:nativeLayers?.skillCastListeners,
    immediate:nativeLayers?.immediateSkillCasts,packets:skillCastPackets,lifecycles:programRuns.mainSkillLifecycles,
    playerSwitchExits:programRuns.playerSwitchExits,
    readTargetElement:({packet,elementId,sourceSequencePath})=>{
      if(packet.targetId!==scenario.enemy.id||typeof targetInjections.readElementCountAt!=='function')
        throw new Error('伤后追击目标条件缺少当前单目标元素账本');
      return (weakBreak?.readElementCountAt({elementId,timeMs:packet.timeMs,sourceSequencePath})??0)+
        targetInjections.readElementCountAt({elementId,timeMs:packet.timeMs,sourceSequencePath,
          activeEffects:resolveActiveEffectsAt(effectTimeline,packet.timeMs,{targetKind:'enemy',targetId:packet.targetId,
            calculatorOnly:true,settlingSourceSequencePath:sourceSequencePath})});
    },onTargetCondition:({listener,packet,sourceSequencePath,checks,passed})=>layerInjections.journal.push({
      id:`${listener.id}:condition:${packet.hitKey}`,kind:'native-after-damage-skill-condition',actorId:packet.actorId,actionId:packet.actionId,
      timeMs:packet.timeMs,sourceSequencePath,elementId:listener.element.data.fields.elementConfigId,targetEntityId:packet.targetId,
      causedByHitKey:packet.hitKey,checks,passed})});
  // In a fixed-target reconstruction the logged releases are already bound
  // on the axis. Extra predicted requests stay visible as pending; generating
  // them here would count hits that did not come from a recorded release.
  if(!allowPendingSkillCasts&&contract.recoveredAbyssCasts?.policy!=='observed-native-casts'&&
    triggeredSkillCasts.some(request=>request.executionStatus==='pending-main-skill-cast'))
    throw new Error('命中触发的主技能尚未编译为实际后继动作');
  const petGeneCooldownPeriods=hasPetGenes?
    [...petCommands.casts.values()].flatMap(cast=>{
      if(cast.passive||!cast.logic.coolDown||!Number.isSafeInteger(contract.sourceSkillCooldown?.minimumCooldownBasisPoints))return [];
      const effects=resolveActiveEffectsAt(effectTimeline,cast.startedAtMs,{targetKind:'actor',targetId:cast.instanceId,
        calculatorOnly:true,settlingSourceSequencePath:cast.startSequencePath});
      const hasGeneProperty=effects.some(effect=>petCommands.casts.get(effect.sourceIdentity?.nativePetCastId)?.geneProvenance&&
        effect.modifiers.some(modifier=>[115,158].includes(modifier.attributeId)));
      if(!hasGeneProperty&&!petEnergyContext?.cooldownPeriods?.has(cast.cooldownKey))return [];
      if(!hasGeneProperty)return [{key:cast.cooldownKey,timeMs:cast.startedAtMs,
        sourceSequencePath:cast.startSequencePath,durationMs:cast.logic.coolDown}];
      const period=applyCnCooldownPropertyModifiers({basePeriod:qDiv(qFromInt(cast.logic.coolDown),qFromInt(1000)),
        minimumCooldownBasisPoints:contract.sourceSkillCooldown.minimumCooldownBasisPoints,slot:cast.slot,effects});
      return [{key:cast.cooldownKey,timeMs:cast.startedAtMs,sourceSequencePath:cast.startSequencePath,durationMs:qToNumber(period)*1000}];
    }).sort(compareCnPetEnergyPositions):[];
  const orderedPetSkillRequests=()=>[...(nativeLayers?.petSkillRequests??[])].sort(compareCnPetEnergyPositions);
  const registration={key:'cn-native-timeline',version:1,failurePolicy:'reject',calculate};
  return {get constantBeforeDamagePlanStatistics(){const plan=plannedOwnerDamage;
    return {enabled:!!plan,started:plan?.started??false,expectedCallbacks:plan?.records.length??0,
      observedCallbacks:plan?.cursor??0,nativeCommands:plan?.nativeCommands??0};},registry:createThreeValueMechanicsAdapterRegistry({enemyHpDamage:{...registration,afterApply:afterEnemyHp},
    enemyToughnessDamage:{...registration,afterApply:afterEnemyWeakness,
      ...(weakBreak?{numericPrecision:'exact',advanceState:weakBreak.advance}:{})},
    selfEnergyChange:{...registration,numericPrecision:'exact'},actorHpDamage:{...registration,numericPrecision:'exact',afterApply:afterActorHp}}),weakBreak,commands,effectTimeline,shieldSettlement,windGains,lightConsumes,actorPropertyEffects,buffSkillIndices,counterTriggers,passiveStartup,nativeGradeStartup,
     actorHpBaselines,actorShieldSettlements,independentAttributeSnapshots,gradeElementRuntime,simpleCommonMarks,nativeCounters,pendingDamageActions,summonTriggerJournal,ownSpRecoveryJournal,healingJournal,recoveryBalls,petHitRecoveries,
     petMarkSpRecoveries:petFeedbackSp,petGeneCooldownPeriods,
     petGeneCooldownAdjustments:[...(nativeLayers?.petGeneCooldownAdjustments??[])].sort(compareCnPetEnergyPositions),
    supersededDamageHits:markEvents.supersededDamageHits,
    packets:allPackets,generatedPackets:[...collisionGeneration.packets,...markEvents.packets,...targetInjections.packets,...equipmentGeneration.packets,...ownSpPackets,...healingPackets],equipmentPanels,equipmentGeneration,collisionGeneration,actionBridges,layerInjections,counterDispels,skillIndices,resolveSkillProgram,targetInjections,programRuns,bulletRuns,evaluateCounterCondition,createCounterTrigger,resolveTriggeredProgram,startTriggeredProgram,createOwnInjectionPhase:createCnV2OwnInjectionPhase,createSingleTargetInjection:createCnV2SingleTargetInjection,createV2ProgramRunner:createCnV2ProgramRunner,evaluateBulletBranch:evaluateCnBulletBranch,createBulletActionScheduler:createCnBulletActionScheduler,createBulletLogicRuntime:createCnBulletLogicRuntime,
    triggeredSkillCasts,sourceDamageEvents:nativeLayers?.sourceDamageEvents??[],
    readPetSkillIndexRequests:()=>[...(nativeLayers?.petSkillIndexRequests??[])].sort(compareCnPetEnergyPositions),
    hasPetDamageCastListeners:nativeLayers?.actualOwnerListeners.some(listener=>!!listener.runtime.petDamageCast)??false,
    get petSkillRequests(){return orderedPetSkillRequests();},
    normalPressContinuations:projectCnNormalPressContinuations({scenario,contract,programRuns,skillIndices,actionBridges}),
    projectCooldownReadiness:()=>projectCnSkillCooldownReadiness({scenario,contract,effectTimeline,
      modifications:layerInjections.cooldownModifications,skillIndices,lifecycles:programRuns.mainSkillLifecycles??[]}),
    projectCooldownWindows:()=> {
      const observation=projectCnSkillCooldownWindows({scenario,contract,effectTimeline,
        modifications:layerInjections.cooldownModifications,skillIndices});
      return {...observation,windows:[...observation.windows,...(petCommands?.cooldownWindows??[])]};
    },
    assertComplete() {
      if(plannedOwnerDamage&&plannedOwnerDamage.cursor!==plannedOwnerDamage.records.length)
        throw planFallback('原生常量伤前预排含未实际执行的回执');
      automaticLoadoutRuntime.assertComplete();
      timedActorRuntime.finish();
      for (const packet of packets.values()) {
        if (actionExecutionPlan?.actions?.some(a=>(a.actionId ?? a.id)===packet.actionId && a.execute===false)) continue;
        for (const [key,track] of [['damage','enemyHpDamage'],['weakness','enemyToughnessDamage'],['energy','selfEnergyChange'],['incomingDamage','actorHpDamage'],['healing','actorHpDamage']])
          if (packet[key] && !used.has(`${packet.hitKey}|${track}`)) throw new Error(`CN packet never reached runtime: ${packet.hitKey}|${track}`);
      }
      if(pendingAfterEnemyDamage.size)throw new Error('CN damage callback requires its settled weakness result');
       if(petCommands){
         if(JSON.stringify(petEnergyContext?.skillIndexRequests??[])!==
             JSON.stringify([...(nativeLayers?.petSkillIndexRequests??[])].sort(compareCnPetEnergyPositions)))
           throw new Error('奇波换形调度与正式元素结算回执不一致');
         if(JSON.stringify(petEnergyContext?.triggeredSkills??[])!==JSON.stringify(orderedPetSkillRequests()))
           throw new Error('奇波触发施法与正式元素结算回执不一致');
         const through=petEnergyContext?.through;
         if(through&&JSON.stringify(petHitRecoveries.filter(row=>compareCnPetEnergyPositions(row,through)<0).sort(compareCnPetEnergyPositions))!==
             JSON.stringify(petEnergyContext.settledHits))
           throw new Error('奇波指挥前缀与正式命中回能回执不一致');
         if(through&&JSON.stringify(petFeedbackSp.filter(row=>compareCnPetEnergyPositions(row,through)<0).sort(compareCnPetEnergyPositions))!==
             JSON.stringify(petEnergyContext.settledDirectSp))
           throw new Error('奇波指挥前缀与印记直接回能回执不一致');
         finalizeCnPetHitRecovery(petCommands,petHitRecoveries);
       }
      applyShieldEventsBefore(null);
      // Completion here means all admitted damage in this observation window
      // reached the existing HP settlement. Future AI and full entity parity
      // remain separate from missing mechanics or an unresolved owner panel.
      for(const outcome of nativeLayers?.nativeEnemyOutcomes??[]){
        const unresolved=[];
        if(outcome.sceneReference?.enemyAttacks!==false)unresolved.push('incoming-combat-outside-reference');
        if(outcome.lifecyclePending)unresolved.push('source-lifecycle-pending');
        if(outcome.state.unresolved.length)unresolved.push('native-world-capability-pending');
        const ownStatuses=new Set(['presentation-source-recorded','registered-source-enemy-after-damage',
          'source-trigger-admission-rejected','scheduled-to-shared-native-buff','bound-to-shared-native-area']);
        if(outcome.ownEffects.some(effect=>!ownStatuses.has(effect.status)))unresolved.push('native-own-effect-pending');
        if(targetInjections.unhandled.some(row=>(row.eventId??row.id)?.startsWith(outcome.instanceId)))
          unresolved.push('native-target-effect-pending');
        if(nativeLayers.unhandled.some(row=>(row.id??row.receiptId)?.startsWith(outcome.instanceId)))
          unresolved.push('native-own-execution-pending');
        if(nativeLayers.nativeEnemyJournal.some(row=>row.instanceId===outcome.instanceId&&row.kind==='native-enemy-damage-pending'))
          unresolved.push('native-damage-event-pending');
        for(const cast of outcome.casts){
          const expected=[...packets.values()].filter(packet=>packet.sourceIdentity?.nativeEnemyCastId===cast.id&&packet.damage)
            .map(packet=>packet.hitKey);
          const settled=new Set(cast.directDamage.settledHits.map(hit=>hit.hitKey));
          const missing=expected.filter(hitKey=>!settled.has(hitKey));
          const projectilePending=(cast.projectileExecution?.unhandled??[]).some(row=>
            row.reason!=='spatial-predicate-unbound-branch-outcome-known'&&
            !(row.reason==='spatial-outcome-pending-combat-output-invariant'&&
              row.proof?.policy==='assumed-contact-injection-before-possible-stop'&&row.proof.childSpawnCount===0));
          cast.damageSettlementPending=cast.mechanicPending!==false||cast.directDamage.attributePendingEvents>0||
            missing.length>0||projectilePending;
          cast.directDamage.expectedHitKeys=expected;
          cast.directDamage.unsettledHitKeys=missing;
          if(cast.damageSettlementPending)unresolved.push(`native-cast-pending:${cast.id}`);
        }
        outcome.referenceDamageIntegrated=unresolved.length===0;
        outcome.damageReadiness={policy:'source-native-enemy-observed-damage-reference',observationEndMs:scenario.time.durationMs,
          complete:outcome.referenceDamageIntegrated,unresolved,
          settledHitCount:outcome.casts.reduce((sum,cast)=>sum+cast.directDamage.settledHits.length,0)};
        const projected=programRuns.journal.find(row=>row.kind==='native-enemy-outcome'&&row.instanceId===outcome.instanceId);
        if(projected)Object.assign(projected,outcome);
      }
      for(let index=pendingDamageActions.length-1;index>=0;index--){
        const pending=pendingDamageActions[index];
        if(pending.reason!=='summoned-behavior-combat-unimplemented')continue;
        const instances=(nativeLayers?.nativeEnemyOutcomes??[]).filter(outcome=>outcome.actionId===pending.actionId&&outcome.sourceKey===pending.sourceKey);
        if(instances.length&&instances.every(outcome=>outcome.referenceDamageIntegrated))pendingDamageActions.splice(index,1);
      }
    }};
}
