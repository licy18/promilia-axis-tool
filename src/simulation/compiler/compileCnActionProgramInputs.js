import {compileCnV2ProgramRuns} from '../mechanics/cnActionProgramLifecycle';
import {compileCnSharedIndependentPrograms} from './compileCnSharedIndependentPrograms';
import {bindCnActionLayerInjections,compileCnCounterDispels,resolveCnActionLayerSkillStateBinding,resolveCnActionLayerBulletOwnBinding,getCnActionLayerSourceNodes,isCnIndexedSourceObjects,mergeCnImmutableSourceObjects} from '../mechanics/cnLayerInjections';
import {compileCnBuffSkillIndices} from '../mechanics/cnBuffSkillIndices';
import {compileCnSkillIndexState} from '../mechanics/cnSkillIndexState';
import {compileCnActorGradeBindings} from './compileCnActorGradeBindings';
import {resolveCnCultivationContexts} from '../mechanics/cnCultivationAttributes';
import {bindCnMainSkillLifetime} from '../mechanics/cnMainSkillLifecycle';
import {bindCnGroundDodge} from '../mechanics/cnGroundDodge';
import {compileCnNativeLayerState} from '../mechanics/cnNativeLayerState';
import {snapshotRuntimeDefinition,cloneRuntimeData} from '../../domain/immutableRuntimeData';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {compileCnPassiveStartup,compileCnSeparatePassivePreload,compileCnGradePreload} from '../mechanics/cnPassiveStartup';
import {resolveCnNativeSkillIdentity} from '../mechanics/cnSkillLevels';
import {compileCnPlayerSwitchState} from '../mechanics/cnPlayerSwitchState';
import {resolveCnZeroElementInjectionProfile} from '../mechanics/cnTriggeredSkillCasts';
import {createCnNativePrefixReader,createCnObservedSourceReadMemo,sealCnObservedSourceRecord} from '../mechanics/cnNativePrefixReadCache';
import {bindCnWorldElementClock} from '../mechanics/cnWorldTimeScale';
import {isCnRuntimeIdentity,isCnLive35102511Build} from './cnSourceSnapshot';
import {resolveCnGradeSkillId} from '../mechanics/cnGradeAttributes';

const trackElementsCache = new WeakMap();
const switchSkillTargetsCache = new WeakMap();
function getCnSwitchSkillTargetInfo(objects) {
  if (!Array.isArray(objects) || !objects.length) return { skillIds: new Set(), originalSlots: new Set(), hasUnknownOriginalSlot: false };
  const indexed = isCnIndexedSourceObjects(objects);
  if (indexed) {
    const cached = switchSkillTargetsCache.get(objects);
    if (cached) return cached;
  }
  const skillIds = new Set(), originalSlots = new Set();
  let hasUnknownOriginalSlot = false;
  for (let i = 0; i < objects.length; i++) {
    const object = objects[i];
    if (object?.source?.type !== 'ConfigTSwitchSkillIndexElementParams') continue;
    const f = object.data?.fields;
    if (Number.isSafeInteger(f?.skillID)) skillIds.add(f.skillID);
    if (f?.switchOriginalSkill) {
      const slot = f.skillSlot?.rawValue;
      if (Number.isSafeInteger(slot)) originalSlots.add(slot);
      else hasUnknownOriginalSlot = true;
    }
  }
  const info = { skillIds, originalSlots, hasUnknownOriginalSlot };
  if (indexed) switchSkillTargetsCache.set(objects, info);
  return info;
}
function getHeroSlotSkillMap(actor) {
  const hero = actor?.source?.character;
  if (!hero || hero.id !== actor.characterId || !Number.isSafeInteger(hero.attackSkill)) return null;
  const slots = new Map([[1, resolveCnGradeSkillId(actor, hero.attackSkill)]]);
  for (const token of String(hero.skillList ?? '').split('|').filter(Boolean)) {
    if (!/^[1-9]\d*#[1-9]\d*$/.test(token)) return null;
    const [key, value] = token.split('#').map(Number);
    slots.set(key, resolveCnGradeSkillId(actor, value));
  }
  return slots;
}
function getCnTrackElements(objects) {
  if (!Array.isArray(objects)) return [];
  if (isCnIndexedSourceObjects(objects)) {
    let cached = trackElementsCache.get(objects);
    if (cached) return cached;
    cached = objects.filter(object => object.source.type === 'ConfigTTrackGroupSelectElementParams');
    trackElementsCache.set(objects, cached);
    return cached;
  }
  return objects.filter(object => object.source.type === 'ConfigTTrackGroupSelectElementParams');
}

// Turn timed project actions into native-clock inputs. Templates are source
// bindings, not completed-character declarations; unhandled operations survive.
export function compileCnActionProgramInputs({ scenario, binding, contract={},actionExecutionPlan,deferSharedSourcePrefixes=false,observedProgramPrefix=null,petEnergyContext }) {
  if (!binding) return [];
  contract=compileCnActorGradeBindings({scenario,contract});
  contract=resolveCnCultivationContexts({scenario,contract});
  if(contract.nativePetCommands&&contract.actionLayerBindings){
    const petObjects=contract.nativePetCommands.sources.flatMap(source=>source.objects);
    if(petObjects.length)contract={...contract,actionLayerBindings:{...contract.actionLayerBindings,
      objects:mergeCnImmutableSourceObjects(contract.actionLayerBindings.objects,petObjects)}};
  }
  const skillStateBinding=resolveCnActionLayerSkillStateBinding(contract);
  const nativeGradeStartup=compileCnGradePreload({scenario,binding:contract.actionLayerBindings?.gradeInitialization});
  const passiveStartup=compileCnPassiveStartup({scenario,binding:contract.passiveStartup,catalog:contract.actionLayerBindings?.catalog,
    gradePreloaded:nativeGradeStartup.receipts.length>0,sourcePlayer:contract.actionLayerBindings?.nativeLayerState?.sourcePlayer});
  const separatePassive=compileCnSeparatePassivePreload({scenario,binding:contract.passiveStartup,startup:passiveStartup});
  if (!isCnRuntimeIdentity(scenario) || binding.build !== scenario.build ||
      !['stationary-single-target-assumed-hit','source-keyframe-contact-admission'].includes(binding.scenePolicy) ||
      !Number.isSafeInteger(binding.stepMs) || binding.stepMs <= 0 || !Array.isArray(binding.templates))
    throw new Error('CN automatic programs require current source bindings and explicit stationary clock policy');
  if(binding.formRouting!=null&&binding.formRouting!=='skill-index-state') throw new Error('CN form routing policy unsupported');
  const runs=[],freezeDefinitions=new WeakMap();let observedSourceReads;
  const observed=!actionExecutionPlan?readCnObservedProgramPrefix(scenario,observedProgramPrefix):{forms:new Map(),selectors:new Map()};
  const observedForms=observed.forms;
  const freezePlayerControl=contract.teamSwitchState?.state??compileCnPlayerSwitchState({scenario,contract});
  const freezeEntityReference={policy:'source-direct-behavior-owner-control-reference',
    heroActorIds:scenario.actors.map(actor=>actor.id),
    ...(freezePlayerControl?{playerControlState:freezePlayerControl}:scenario.actors.length===1?{singleControlledActorId:scenario.actors[0].id}:{}),
    nonHeroBackground:false};
  const needsFutureBondWindows=binding.templates.some(template=>template.trackGroupSelection==='prior-bond-lifecycle');
  const nativeTrackElements=getCnTrackElements(contract.actionLayerBindings?.objects);
  const switchSkillTargets=binding.formRouting==='skill-index-state'?getCnSwitchSkillTargetInfo(contract.actionLayerBindings?.objects):null;
  const loadoutSwitchTargets=binding.formRouting==='skill-index-state'?getCnSwitchSkillTargetInfo(contract.automaticLoadoutElements?.catalog?.nativeElementDefinitions):null;
  const eventSwitchTargets=(contract.skillIndexEvents?.length)?contract.skillIndexEvents:null;
  const buffSkillApplications=contract.actionLayerBindings?.buffSkillApplications;
  const canSkillChangeForm=(actor,skillId)=>{
    if(switchSkillTargets?.hasUnknownOriginalSlot||loadoutSwitchTargets?.hasUnknownOriginalSlot)return true;
    if(switchSkillTargets?.skillIds.has(skillId)||loadoutSwitchTargets?.skillIds.has(skillId))return true;
    if(eventSwitchTargets?.some(e=>e.element?.data?.fields?.skillID===skillId||e.element?.data?.fields?.switchOriginalSkill))return true;
    if(buffSkillApplications?.some(a=>a.skillId===skillId||(a.element?.data?.fields?.skillID===skillId||a.element?.data?.fields?.switchOriginalSkill)))return true;
    if(switchSkillTargets?.originalSlots.size||loadoutSwitchTargets?.originalSlots.size){
      const slots=getHeroSlotSkillMap(actor);
      if(!slots)return true;
      for(const slot of switchSkillTargets?.originalSlots??[])if(slots.get(slot)===skillId)return true;
      for(const slot of loadoutSwitchTargets?.originalSlots??[])if(slots.get(slot)===skillId)return true;
    }
    return false;
  };
  const skipped=new Set((actionExecutionPlan?.actions??[]).filter(a=>a.execute===false).map(a=>a.actionId??a.id));
  for(const [actionIndex,action] of scenario.actions.entries()) {
    if(skipped.has(action.id)) continue;
    const derived=binding.formRouting==='skill-index-state'?scenario.cnBridgeDerivations?.find(d=>d.actionId===action.id):null;
    const counterDerived=scenario.cnCounterDerivations?.find(d=>d.actionId===action.id);
    const triggered=scenario.cnTriggeredSkillDerivations?.find(d=>d.actionId===action.id);
    const inputDerivation=scenario.cnPostCounterInputDerivations?.find(d=>d.actionId===action.id);
    const petGradeForm=inputDerivation?.petGradeForm;
    const slotForm=isCnLive35102511Build(scenario.build)&&inputDerivation?.liveSlotForm?.skillId===action.skillId&&
      inputDerivation.liveSlotForm.timeMs<=action.startMs?inputDerivation.liveSlotForm:null;
    const pinnedForm=triggered?.formIndex??counterDerived?.formIndex??derived?.targetSkillIndex??petGradeForm?.formIndex??slotForm?.formIndex;
    const sourceTemplates=binding.templates.filter(t=>t.skillId===action.skillId&&t.ownerKey===`hero:${action.actor.characterId}`&&
      (pinnedForm==null||t.program?.formIndex===pinnedForm));
    const deferredSourcePrefix=deferSharedSourcePrefixes&&binding.formRouting==='skill-index-state'&&sourceTemplates.length>0&&
      sourceTemplates.every(template=>template.trackGroupSelection!=='prior-bond-lifecycle'&&
        template.program?.controlId===action.source?.controlId&&template.freezeFeedback==null)&&
      contract.independentPrograms?.policy==='preloaded-shared-world-reference'&&
      !(contract.teamSwitches?.inputs??[]).some(input=>input.timeMs===action.startMs);
    // Capture only earlier runs: a delayed fallback must never replay itself.
    const priorRuns=runs.slice(),priorObservations=new Map();
    const ensurePriorObservations=(formOnly=false)=>{
      const future=needsFutureBondWindows&&!formOnly,key=future?'future':'start';
      if(priorObservations.has(key))return priorObservations.get(key);
      const previous=binding.formRouting!=='skill-index-state'?{receipts:[],events:[],freezeRequests:[]}:contract.independentPrograms?.policy==='preloaded-shared-world-reference'
        ?compileCnSharedIndependentPrograms({runs:priorRuns,scenario:{...scenario,time:{...scenario.time,durationMs:future?scenario.time.durationMs:action.startMs},
          actions:scenario.actions.slice(0,actionIndex)},contract,petEnergyContext})
        :compileCnV2ProgramRuns(priorRuns);
       const observations={receipts:previous.receipts,targetEvents:previous.events,bulletOwnEvents:previous.bulletWorldRuns?.ownEvents??[],
        operations:(previous.unhandled??[]).filter(op=>op.instruction?.behaviorType==='ConfigCullEntityTimeScaleData'),
        mainSkillLifecycles:previous.mainSkillLifecycles??[],freezeRequests:previous.freezeRequests,playerSwitchExits:previous.playerSwitchExits};
      priorObservations.set(key,observations);return observations;
    };
    const readSourcePrefix=(prefix,formOnly=false)=>deferredSourcePrefix&&prefix&&!prefix.legacyRequired?prefix:ensurePriorObservations(formOnly);
    const buildRun=(sourcePrefix,preparing=false)=>{
    let formIndex=preparing?sourceTemplates[0].program.formIndex:null;
    let priorBondWindows,priorReceipts=[],priorTargetEvents=[],priorOperations=[],priorPlayerSwitchExits,priorFreezeRequests=[],priorMainSkillLifecycles=[];
    let formBasis='skill-index-state';
    if(binding.formRouting==='skill-index-state') {
      if(!contract?.actionLayerBindings) throw new Error('CN state-routed forms require action effect source bindings');
      if(scenario.actions.slice(0,actionIndex).some(a=>!skipped.has(a.id)&&a.actorId===action.actorId&&a.endMs>action.startMs)) throw new Error('CN state-routed forms require ordered nonoverlapping actions');
      const observedForm=observedForms.get(action.id);
      // Bullet consumption is available in the completed input preview. The
      // hero-only program prefix does not include that pet projectile receipt.
      if(!preparing&&petGradeForm)formIndex=petGradeForm.formIndex;
      else if(!preparing&&slotForm)formIndex=slotForm.formIndex;
      else if(!preparing&&observedForm!=null&&sourceTemplates.every(template=>template.trackGroupSelection!=='prior-bond-lifecycle')&&
          sourceTemplates.some(template=>template.program.formIndex===observedForm))formIndex=observedForm;
      else if(!preparing&&sourceTemplates.length===1&&sourceTemplates[0].trackGroupSelection!=='prior-bond-lifecycle'&&
          !canSkillChangeForm(action.actor,action.skillId))formIndex=0;
      else if(!preparing){
      ({receipts:priorReceipts,targetEvents:priorTargetEvents,operations:priorOperations,
        mainSkillLifecycles:priorMainSkillLifecycles,freezeRequests:priorFreezeRequests,playerSwitchExits:priorPlayerSwitchExits}=readSourcePrefix(sourcePrefix,
          !sourceTemplates.some(template=>template.trackGroupSelection==='prior-bond-lifecycle')));
      const resolveForm=()=>{
      const bound=bindCnActionLayerInjections({scenario,binding:{...contract.actionLayerBindings,passiveStartup:contract.passiveStartup,
         ...skillStateBinding,
        receipts:[...nativeGradeStartup.receipts,...(nativeGradeStartup.receipts.length&&!separatePassive?passiveStartup.receipts:[]),
          ...(contract.actionLayerBindings.receipts??[]),...priorReceipts].filter(r=>!skipped.has(r.actionId))}});
      const clears=[...(contract.counterDispels??[]),...bound.dispels].filter(r=>!skipped.has(r.actionId));
      const resets=compileCnCounterDispels({scenario,events:clears,allowCoverBuffs:!!contract.actionLayerBindings.nativeLayerState});
      const buff=compileCnBuffSkillIndices({scenario,applications:bound.buffSkillApplications??[],clears,
        objects:contract.actionLayerBindings.objects,availability:contract.actionLayerBindings.skillAvailabilityByActor,
        gradeByActor:contract.actionLayerBindings.gradeByActor,formulas:contract.actionLayerBindings.formulas});
      priorBondWindows=buff.elementWindows;
      const nodes=getCnActionLayerSourceNodes(contract.actionLayerBindings.objects);
      const ownsSkillIndex=object=>object?.source.type==='ConfigTBuffElementParams'&&object.data.fields.injectElementDataList?.some(ref=>
        nodes.get(`${ref.assetPath}|${ref.localId}`)?.source.type==='ConfigTSwitchSkillIndexElementParams');
      const needsOwnedSlots=bound.nativeSkillIndexApplications?.length>0||(bound.nativeBuffApplications??[]).some(event=>ownsSkillIndex(event.element))||
        bound.events.some(event=>event.targets.some(ownsSkillIndex))||
        (bound.nativeTimedFilterApplications??[]).some(event=>event.element.data.fields.elementDataList?.some(ref=>
          nodes.get(`${ref.assetPath}|${ref.localId}`)?.source.type==='ConfigTSwitchSkillIndexElementParams'))||
        (bound.nativeTriggerApplications??[]).some(event=>resolveCnZeroElementInjectionProfile({element:event.element,objects:contract.actionLayerBindings.objects}));
      const prefixScenario={...scenario,time:{...scenario.time,durationMs:action.startMs}};
      const nativeClockBinding=bindCnWorldElementClock({scenario:prefixScenario,binding:contract.actionLayerBindings,
        operations:priorOperations,lifecycles:priorMainSkillLifecycles,targetElementState:contract.targetInjections?.elementState}).binding;
      const nativeSlots=needsOwnedSlots?compileCnNativeLayerState({scenario:prefixScenario,loadoutElements:contract.automaticLoadoutElements,binding:{...nativeClockBinding,targetDamageEvents:priorTargetEvents,
        mainSkillLifecycles:priorMainSkillLifecycles,
        observedFreezeRequests:priorFreezeRequests,
        playerControlState:contract.teamSwitchState?.state??contract.actionLayerBindings.playerControlState,
        playerSwitchExits:priorPlayerSwitchExits},bound,
        baseCommands:[...(separatePassive?.buffCommands??[]),...(separatePassive?.commands??[]),...(bound.buffLifecycleCommands??[]),...resets.commands]}):null;
      const state=compileCnSkillIndexState({scenario,lookupContext:{actionId:action.id,timeMs:action.startMs},events:[...(contract.skillIndexEvents??[]),...bound.skillIndexEvents,...resets.skillIndexResets,...buff.events,
        ...(nativeSlots?.skillIndexEvents??[])],actionExecutionPlan,playerSwitchExits:priorPlayerSwitchExits,timers:contract.skillIndexTimers?
          {...contract.skillIndexTimers,...nativeClockBinding.nativeLayerState?.updateClock}:undefined});
      return state.resolve({actorId:action.actorId,skillId:action.skillId,timeMs:action.startMs,
        sourceSequencePath:contract.independentPrograms?.policy==='preloaded-shared-world-reference'?
          [action.startMs/contract.independentPrograms.stepMs,1,actionIndex]:[actionIndex,0]});
      };
      if(deferredSourcePrefix){
        observedSourceReads??=createCnObservedSourceReadMemo({sourceContext:{scenario,contract}});
        for(const record of [...priorReceipts,...priorTargetEvents,...priorOperations,...priorMainSkillLifecycles])sealCnObservedSourceRecord(record);
        const readForm=observedSourceReads.forPrefix({kind:'main-skill-form',actionId:action.id,actorId:action.actorId,
          receipts:priorReceipts,targetEvents:priorTargetEvents,operations:priorOperations,lifecycles:priorMainSkillLifecycles,
          freezes:priorFreezeRequests,playerSwitchExits:priorPlayerSwitchExits},resolveForm);
        formIndex=readForm({skillId:action.skillId,timeMs:action.startMs,
          sourceSequencePath:[action.startMs/contract.independentPrograms.stepMs,1,actionIndex]});
      }else formIndex=resolveForm();
      }
      if(derived) {
        if(derived.actorId!==action.actorId||derived.targetSkillId!==action.skillId||derived.timeMs!==action.startMs||!Number.isSafeInteger(derived.targetSkillIndex))
          throw new Error('CN derived form identity does not match its bridge request');
        formIndex=derived.targetSkillIndex;formBasis='bridge-request';
      }
    }
    if(counterDerived) {
      if(counterDerived.actorId!==action.actorId||counterDerived.skillId!==action.skillId||counterDerived.timeMs!==action.startMs)
        throw new Error('CN counter-derived action identity mismatch');
      formIndex=counterDerived.formIndex;formBasis='counter-trigger';
    }
    if(triggered){
      if(triggered.actorId!==action.actorId||triggered.skillId!==action.skillId||triggered.timeMs!==action.startMs)
        throw new Error('CN triggered main skill identity mismatch');
      formIndex=triggered.formIndex;formBasis=triggered.triggerPhase==='zero'?'source-zero-execute':triggered.triggerPhase==='charging'?'source-charging-input':
        triggered.triggerPhase==='input-press'?'source-normal-input-press':'source-after-damage';
    }
    const templates = binding.templates.filter(t => t.skillId === action.skillId && t.ownerKey === `hero:${action.actor.characterId}`&&
      (formIndex==null||t.program?.formIndex===formIndex));
    if (templates.length !== 1) throw new Error('CN action program template missing or ambiguous');
    const template = templates[0];
    if(template.freezeFeedback&&binding.freezeFeedback) throw new Error('CN shared freeze feedback cannot mix per-template feedback');
    const freezeFeedback=template.freezeFeedback??binding.freezeFeedback;
    if(freezeFeedback&&!freezeDefinitions.has(freezeFeedback))
      freezeDefinitions.set(freezeFeedback,snapshotRuntimeDefinition(freezeFeedback));
    if(formIndex!=null&&template.program.controlId!==action.source?.controlId)
      throw new Error('CN state-routed form must match the compiled source control');
    if(template.selectionPolicy!=null&&(template.selectionPolicy!=='source-injections'||template.selectedOrdinals!=null))
      throw new Error('CN source injection selection cannot mix manual ordinals');
    const selectedOrdinals=template.selectionPolicy==='source-injections'
      ? template.program?.instructions.filter(i=>['inject-own','inject-window'].includes(i.opcode)).map(i=>i.ordinal)
      : template.selectedOrdinals;
    if(contract?.inputControls&&template.program.instructions.some(i=>['ConfigInputIgnoreData','ConfigSkillTimelineData'].includes(i.behaviorType)&&
        !selectedOrdinals?.includes(i.ordinal)))throw new Error('CN input control policy requires complete source input-ignore and timeline instructions');
    if(contract?.playerSwitches?.exitPolicy&&template.program.instructions.some(i=>i.behaviorType==='ConfigSpecialStateBehaviorData'&&
        i.fields.specialStateType?.rawValue===28&&!selectedOrdinals?.includes(i.ordinal)))
      throw new Error('CN exit requires complete source swap-cancel selection');
    if (!template.program || !Array.isArray(selectedOrdinals) || !template.recoveryIdsBySource)
      throw new Error('CN action program source selection and recovery identity bindings required');
    const sample = (timeMs, index) => ({ timeMs, battleTimeSeconds: timeMs / 1000,
      sourceSequencePath: counterDerived?[...counterDerived.sourceSequencePath,index]:[actionIndex, index], fixedDeltaSeconds: 1 / scenario.time.fps, executionAllowed: true });
    const ticks = [];
    let trackGroupSelection;
    if(template.trackGroupSelection==='ground-dodge-marker-reference') {
      bindCnGroundDodge({scenario,contract});
      if(action.skillId!==10101014||template.program.formIndex!==0||!selectedOrdinals.includes(0))
        throw new Error('CN ground dodge group requires its actual source selector');
      trackGroupSelection={formulas:contract.actionLayerBindings.formulas,resolveProperty:({item,instruction})=>{
        if(item.elementType!==1||item.targetType!==1||item.typeInt!==-1||item.customInt!==-12||item.prefix!==1||item.isFilter!==0||
            instruction.fields.functionParam[12]!==101010019)
          throw new Error('CN dodge group entity operand is not the bound sprint marker query');
        return contract.groundDodge.initialMarkerCount;
      }};
    } else if(template.trackGroupSelection==='source-native-element-layers'){
      observedSourceReads??=createCnObservedSourceReadMemo({sourceContext:{scenario,contract}});
      trackGroupSelection={formulas:contract.actionLayerBindings.formulas,includeCurrentReceipts:true,
        ...(observed.selectors.size?{readObservedProperty:({instruction,sample,entityId,conditionIndex,formulaId,index,item})=>{
          const entry=observed.selectors.get(observedSelectorKey({actionId:action.id,actorId:action.actorId,entityId,
            controlId:template.program.controlId,formIndex:template.program.formIndex,ordinal:instruction.ordinal,...sample}));
          if(!entry||entry.sourceKey!==instruction.sourceKey||entry.parameters.length!==instruction.fields.functionParam.length||
              entry.parameters.some((value,parameter)=>!Object.is(value,instruction.fields.functionParam[parameter])))return undefined;
          const operand=entry.operands.find(row=>row.conditionIndex===conditionIndex&&row.formulaId===formulaId&&row.index===index&&row.typeInt===item.typeInt);
          return operand?{value:operand.value}:undefined;
        }}:{}),
         createPropertyResolver:({instruction,sample,receipts,bulletOwnEvents,targetEvents=[],operations=[],activeMainPlayer,sourcePrefix})=>{
          let state,readProperty,readObserved;
          return item=>{
            if(item.typeInt===-19&&[1,3].includes(item.targetType)&&item.prefix===1&&item.isFilter===0&&item.customInt===0)return action.actor.cultivation.grade;
            if(!readObserved){
               const {receipts:priorReceipts,bulletOwnEvents:priorBulletOwnEvents=[],targetEvents:priorTargetEvents,operations:priorOperations,
                mainSkillLifecycles:priorMainSkillLifecycles,freezeRequests:priorFreezeRequests,playerSwitchExits:priorPlayerSwitchExits}=readSourcePrefix(sourcePrefix);
              const selected=new Map([...priorReceipts,...receipts].map(receipt=>[receipt.id,receipt]));
              const observed=[...selected.values()].filter(receipt=>receipt.timeMs<sample.timeMs||receipt.timeMs===sample.timeMs&&
                compareSourceSequencePaths(receipt.sourceSequencePath,sample.sourceSequencePath)<0);
               // A projectile's causal path starts at birth. At an equal
               // timestamp its actual update phase decides visibility.
               const observedBulletOwn=(bulletOwnEvents??priorBulletOwnEvents).filter(event=>
                 event.timeMs<sample.timeMs||event.timeMs===sample.timeMs&&
                 compareSourceSequencePaths(event.controlSourceSequencePath??event.sourceSequencePath,sample.sourceSequencePath)<0);
               const bulletOwnBinding=resolveCnActionLayerBulletOwnBinding({contract,events:observedBulletOwn,catalog:contract.automaticBulletBirths?.catalog});
               const own={...contract.actionLayerBindings,...skillStateBinding,passiveStartup:contract.passiveStartup,
                 ...bulletOwnBinding,
                mainSkillLifecycles:[...priorMainSkillLifecycles,...(activeMainPlayer?[activeMainPlayer]:[])],
                observedFreezeRequests:priorFreezeRequests,
                targetDamageEvents:[...new Map([...priorTargetEvents,...targetEvents].filter(event=>event.timeMs<sample.timeMs||event.timeMs===sample.timeMs&&
                  compareSourceSequencePaths(event.sourceSequencePath,sample.sourceSequencePath)<0).map(event=>[event.id,event])).values()],
                 receipts:[...nativeGradeStartup.receipts,...(separatePassive?[]:passiveStartup.receipts),...observed]};
              // Like the existing prior-action program replay, a selector reads
              // only its actual prefix. Later light updates cannot change it.
              const scope={...scenario,time:{...scenario.time,durationMs:sample.timeMs}},observedOperations=[...new Map([...priorOperations,...operations]
                .filter(op=>op.timeMs<sample.timeMs||op.timeMs===sample.timeMs&&compareSourceSequencePaths(op.sourceSequencePath,sample.sourceSequencePath)<0)
                .map(op=>[JSON.stringify([op.actionId,op.phase,op.timeMs,op.sourceSequencePath,op.sourceKey]),op])).values()];
               for(const record of [...own.receipts,...own.bulletOwnEvents??[],...own.targetDamageEvents,...observedOperations,...priorMainSkillLifecycles])sealCnObservedSourceRecord(record);
              readObserved=observedSourceReads.forPrefix({actionId:action.id,actorId:action.actorId,instruction,sample,
                receipts:own.receipts,targetEvents:own.targetDamageEvents,lifecycles:own.mainSkillLifecycles,
                 ...(own.bulletOwnEvents?.length?{bulletOwnEvents:own.bulletOwnEvents}:{}),
                freezes:priorFreezeRequests,operations:observedOperations,playerSwitchExits:priorPlayerSwitchExits},query=>{
                if(!readProperty){
                  const bound=bindCnActionLayerInjections({scenario,binding:own});
                  const clears=[...(contract.counterDispels??[]),...bound.dispels];
                  const dispels=compileCnCounterDispels({scenario,events:clears,allowCoverBuffs:true});
                  const elementWindows=bound.buffSkillApplications?.length?compileCnBuffSkillIndices({
                    scenario:scope,applications:bound.buffSkillApplications,clears,objects:own.objects,
                    availability:own.skillAvailabilityByActor,gradeByActor:own.gradeByActor,formulas:own.formulas,
                  }).elementWindows:undefined;
                  const timedOwn=bindCnWorldElementClock({scenario:scope,binding:own,operations:observedOperations,
                    lifecycles:own.mainSkillLifecycles,targetElementState:contract.targetInjections?.elementState}).binding;
                  const inputs={scenario:scope,loadoutElements:contract.automaticLoadoutElements,binding:{...timedOwn,playerControlState:contract.teamSwitchState?.state??own.playerControlState,
                    playerSwitchExits:priorPlayerSwitchExits},bound,...(elementWindows?{elementWindows}:{}),
                    baseCommands:[...(separatePassive?.buffCommands??[]),...(separatePassive?.commands??[]),...(bound.buffLifecycleCommands??[]),...dispels.commands]};
                  readProperty=createCnNativePrefixReader(inputs,nextQuery=>{
                    state??=compileCnNativeLayerState(inputs);return state.resolveProperty(nextQuery);
                  });
                }
                return readProperty(query);
              });
            }
            return readObserved({item,parameters:instruction.fields.functionParam,timeMs:sample.timeMs,
              sourceSequencePath:sample.sourceSequencePath,actorId:action.actorId});
          };
        }};
    } else if(template.trackGroupSelection==='source-actor-cultivation-grade') {
      const grade=action.actor.cultivation?.grade;
      if(!Number.isInteger(grade)||grade<0||grade>6)throw new Error('CN source track selector requires declared actor grade');
      trackGroupSelection={formulas:contract.actionLayerBindings.formulas,resolveProperty:({item})=>{
        if(item.elementType!==1||![1,3].includes(item.targetType)||item.typeInt!==-19||item.prefix!==1||item.isFilter!==0||item.customInt!==0)
          throw new Error('CN source track selector property is not actor cultivation grade');
        return grade;
      }};
    } else if(template.trackGroupSelection!=null) {
      if(template.trackGroupSelection!=='prior-bond-lifecycle'||!priorBondWindows||action.skillId!==10101042||template.program.formIndex!==1)
        throw new Error('CN track group automatic binding requires enhanced heavy and prior bond lifecycle');
      trackGroupSelection={formulas:contract.actionLayerBindings.formulas,resolveProperty:({item,instruction,sample})=>{
        if(item.elementType!==1||item.targetType!==1||item.typeInt!==-1||item.customInt!==-12||item.prefix!==1||item.isFilter!==0||
            instruction.fields.functionParam[12]!==101010129)
          throw new Error('CN track group entity operand is not the bound bond total-layer query');
        // This route only observes prior actions' Block-buff instances. It does
        // not infer a fresh buff from the heavy's enhanced starting form.
        if(priorBondWindows.some(w=>w.actorId===action.actorId&&(w.startMs===sample.timeMs||w.endMs===sample.timeMs)))
          throw new Error('CN track group same-time bond mutation requires explicit event ordering');
        return priorBondWindows.filter(w=>w.actorId===action.actorId&&w.startMs<sample.timeMs&&sample.timeMs<w.endMs)
          .reduce((sum,w)=>sum+w.layerCount,0);
      }};
    }
    let initialTrackGroups;
    const resolveInitialTrackGroups=sourcePrefix=>{
      const {receipts:priorReceipts,targetEvents:priorTargetEvents,operations:priorOperations,
        mainSkillLifecycles:priorMainSkillLifecycles,freezeRequests:priorFreezeRequests,playerSwitchExits:priorPlayerSwitchExits}=readSourcePrefix(sourcePrefix);
       const own={...contract.actionLayerBindings,...skillStateBinding,passiveStartup:contract.passiveStartup,
        mainSkillLifecycles:priorMainSkillLifecycles,
        observedFreezeRequests:priorFreezeRequests,
        targetDamageEvents:priorTargetEvents,
        receipts:[...nativeGradeStartup.receipts,...(separatePassive?[]:passiveStartup.receipts),
           ...(contract.actionLayerBindings.receipts??[]),...priorReceipts]};
      const bound=bindCnActionLayerInjections({scenario,binding:own});
      const clears=[...(contract.counterDispels??[]),...bound.dispels];
      const dispels=compileCnCounterDispels({scenario,events:clears,allowCoverBuffs:true});
      const scope={...scenario,time:{...scenario.time,durationMs:action.startMs}},timedOwn=bindCnWorldElementClock({scenario:scope,binding:own,
        operations:priorOperations,lifecycles:priorMainSkillLifecycles,targetElementState:contract.targetInjections?.elementState}).binding;
      const state=compileCnNativeLayerState({scenario:scope,loadoutElements:contract.automaticLoadoutElements,binding:{...timedOwn,playerControlState:contract.teamSwitchState?.state??own.playerControlState,
        playerSwitchExits:priorPlayerSwitchExits},bound,
        baseCommands:[...(separatePassive?.buffCommands??[]),...(separatePassive?.commands??[]),...(bound.buffLifecycleCommands??[]),...dispels.commands]});
      return state.resolveTrackGroups({actorId:action.actorId,skillId:action.skillId,subSkillIndex:template.program.formIndex,
        timeMs:action.startMs,sourceSequencePath:[Math.floor(action.startMs/binding.stepMs),1]});
    };
    // The native selector only admits explicitly authored skill/sub-skill
    // pairs. An unrelated skill cannot acquire a mask from this inventory.
    // Malformed/unknown pairs retain the full resolver and its validation.
    const mayHaveInitialTrackGroups=nativeTrackElements.some(object=>{
      const pairs=object.data?.fields?.skillSubSkillPairs;
      return !Array.isArray(pairs)||pairs.some(pair=>!Number.isSafeInteger(pair.fields?.skillId)||!Number.isSafeInteger(pair.fields?.subSkillIndex)||
        pair.fields.skillId===action.skillId&&(pair.fields.subSkillIndex===-1||pair.fields.subSkillIndex===template.program.formIndex));
    });
    if(!preparing&&mayHaveInitialTrackGroups){
      initialTrackGroups=resolveInitialTrackGroups(sourcePrefix);
    }
    if(sourcePrefix)trackGroupSelection={...trackGroupSelection,sourcePrefixContext:sourcePrefix};
    let previous = action.startMs;
    while (previous < action.endMs) {
      const timeMs = Math.min(previous + binding.stepMs, action.endMs);
      const deltaSeconds = (timeMs - previous) / 1000;
      ticks.push({ ...sample(timeMs, ticks.length + 1), deltaSeconds,
        ...(freezeFeedback ? { globalScale: 1, globalDeltaSeconds: deltaSeconds,
          localDeltaSeconds: deltaSeconds, maxFixedUpdateFrame: 1 } : { entityScale: 1 }) });
      previous = timeMs;
    }
    const mainPlayerLifetime=bindCnMainSkillLifetime({scenario,contract,program:template.program});
    return { program: cloneRuntimeData(template.program), selectedOrdinals: [...selectedOrdinals],
      ...((contract.automaticActionBridges?.inputs?.some(input=>input.actionId===action.id&&input.skillEventType===4)||
        contract.automaticChargingInputs?.inputs.some(input=>input.actionId===action.id))&&
        template.program.instructions.some(i=>i.behaviorType==='ConfigLoopBehaviorData')&&
        template.program.instructions.some(i=>i.behaviorType==='ConfigEventBridgeBehaviorData'&&i.fields.bridge?.rawValue===4)?
        {loopPolicy:'source-charging-count-loop-reference'}:{}),
      ...(initialTrackGroups?{initialTrackGroups}:{}),
      ...(trackGroupSelection?{trackGroupSelection}:{}),
      ...(formIndex==null?{}:{formSelection:{actionId:action.id,skillId:action.skillId,formIndex,timeMs:action.startMs,policy:binding.formRouting,basis:formBasis}}),
      actorId: action.actorId, actionId: action.id, skillId: action.skillId, enemyId: scenario.enemy.id,
      freezeEntityReference:{...freezeEntityReference,ownerActorId:action.actorId},
      ...(binding.sourcePlayerReceiver&&(scenario.actors.length===1||contract.teamSwitchState)?{sourcePlayerReceiver:binding.sourcePlayerReceiver}:{}),
      ...resolveCnNativeSkillIdentity({skillId:action.skillId,...binding.skillIdentityByActor?.[action.actorId]}),
      scenePolicy: binding.scenePolicy, initialOwnClockByOrdinal: structuredClone(template.initialOwnClockByOrdinal ?? {}),
      ...(Number.isFinite(contract.targetAvailableAtMs ?? contract.automaticBulletBirths?.fixedOwnerFrame?.targetPoint?.availableAtMs) &&
          (contract.targetAvailableAtMs ?? contract.automaticBulletBirths?.fixedOwnerFrame?.targetPoint?.availableAtMs) > 0
        ? { targetAvailableAtMs: contract.targetAvailableAtMs ?? contract.automaticBulletBirths.fixedOwnerFrame.targetPoint.availableAtMs } : {}),
      ...(binding.resolveEnemyContact ?? contract.resolveEnemyContact ? { resolveEnemyContact: binding.resolveEnemyContact ?? contract.resolveEnemyContact } : {}),
      ...(binding.enemyContactGeometry ?? contract.enemyContactGeometry ? { enemyContactGeometry: binding.enemyContactGeometry ?? contract.enemyContactGeometry } : {}),
      recoveryIdsBySource: snapshotRuntimeDefinition(template.recoveryIdsBySource),
      interruptAtEnd: template.interruptAtEnd === true,
      clock: { initialFrame: { ...sample(action.startMs, 0), frameIndex: 0 }, remainderSeconds: 0, ticks,
        ...(mainPlayerLifetime?{initialFramePolicy:'main-source-frame',stopAfterFrame:mainPlayerLifetime.stopAfterFrame,mainPlayerLifetime}:{}),
        ...(freezeFeedback ? { freezeFeedback: freezeDefinitions.get(freezeFeedback) } : {}) },
    };
    };
    runs.push(deferredSourcePrefix?{...buildRun(undefined,true),resolveSourcePrefixRun:prefix=>buildRun(prefix)}:buildRun());
  }
  return runs;
}

const formPrefixSpecialKeys=['cnBridgeDerivations','cnCounterDerivations','cnInstantCounterSources','cnPostCounterInputDerivations','cnPostCounterBridgeInputs','cnTriggeredSkillDerivations'];
const sameDerivationEntry=(a,b)=>{
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameDerivationEntry(v,b[i]));
  const keysA=Object.keys(a),keysB=Object.keys(b);
  return keysA.length===keysB.length&&keysA.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&sameDerivationEntry(a[k],b[k]));
};
const derivationEffectTimeMs=(item,byId)=>{
  if(typeof item==='string')return byId.get(item)?.[7]??0;
  if(!item||typeof item!=='object')return 0;
  let earliest=Infinity;
  for(const time of [item.timeMs,item.startMs,byId.get(item.actionId)?.[7],byId.get(item.sourceActionId)?.[7]])
    if(Number.isFinite(time))earliest=Math.min(earliest,time);
  return Number.isFinite(earliest)?earliest:0;
};
const formPrefixDerivationsSnapshot=scenario=>{
  const snapshot={};
  for(const key of formPrefixSpecialKeys){
    const value=scenario[key];
    if(Array.isArray(value)&&value.length)snapshot[key]=value.slice();
    else if(value&&!Array.isArray(value)&&Object.keys(value).length)snapshot[key]=value;
  }
  return snapshot;
};
const firstDerivationDiffTimeMs=(oldSnapshot,oldById,currentSnapshot,currentById)=>{
  let earliest=Infinity;
  for(const key of formPrefixSpecialKeys){
    const oldValue=oldSnapshot?.[key],currentValue=currentSnapshot?.[key];
    if(!oldValue&&!currentValue)continue;
    if(!Array.isArray(oldValue)||!Array.isArray(currentValue)){
      if(!sameDerivationEntry(oldValue,currentValue))return 0;
      continue;
    }
    const common=Math.min(oldValue.length,currentValue.length);
    for(let index=0;index<common;index++){
      if(!sameDerivationEntry(oldValue[index],currentValue[index])){
        earliest=Math.min(earliest,derivationEffectTimeMs(oldValue[index],oldById),derivationEffectTimeMs(currentValue[index],currentById));
        break;
      }
    }
    for(const item of oldValue.slice(common))earliest=Math.min(earliest,derivationEffectTimeMs(item,oldById));
    for(const item of currentValue.slice(common))earliest=Math.min(earliest,derivationEffectTimeMs(item,currentById));
  }
  return earliest;
};
const formPrefixIdentity=scenario=>[scenario.rulesetId,scenario.build,scenario.sourceSnapshot?.id,scenario.time.fps];
const formPrefixAction=action=>[action.id,action.actorId,action.targetId,action.skillId,action.skillLevel,
  action.actor?.characterId,action.source?.controlId,action.startMs,action.endMs];

const observedProgramPrefixByScenario=new WeakMap();
export function setCnScenarioObservedProgramPrefix(scenario,prefix){
  if(scenario&&prefix)observedProgramPrefixByScenario.set(scenario,prefix);
}
export function getCnScenarioObservedProgramPrefix(scenario){
  return scenario?observedProgramPrefixByScenario.get(scenario)??null:null;
}

// Used only by the owning synchronous Linear expansion, whose actor/loadout
// definitions and working contract remain fixed. Never stored on Project.
export function captureCnProgramFormPrefix({scenario,contract,formSelections,journal=[]}){
  const templates=new Map();
  for(const template of contract.automaticActionPrograms?.templates??[]){
    const key=`${template.ownerKey}|${template.skillId}`,entry=templates.get(key)??{count:0,future:false};
    entry.count++;entry.future||=template.trackGroupSelection==='prior-bond-lifecycle';templates.set(key,entry);
  }
  const actions=scenario.actions.map(formPrefixAction),byId=new Map(actions.map(action=>[action[0],action]));
  const forms=(formSelections??[]).filter(form=>{
    const action=byId.get(form.actionId),entry=action?templates.get(`hero:${action[5]}|${form.skillId}`):null;
    return form.basis==='skill-index-state'&&entry&&!entry.future;
  });
  if(!forms.length)return null;
  const selectors=journal.filter(row=>row.kind==='track-group-selection'&&byId.has(row.actionId)&&Array.isArray(row.evaluations)&&
    Array.isArray(row.instruction?.fields?.functionParam)).map(row=>({actionId:row.actionId,actorId:row.actorId,
      entityId:row.independentInstanceId??row.actorId,controlId:row.controlId,formIndex:row.formIndex,ordinal:row.ordinal,
      timeMs:row.timeMs,frameIndex:row.frameIndex,sourceSequencePath:[...row.sourceSequencePath],sourceKey:row.sourceKey,
      parameters:[...row.instruction.fields.functionParam],operands:row.evaluations.flatMap((evaluation,conditionIndex)=>evaluation.trace
        .filter(operand=>operand.itemType===1&&Number.isFinite(operand.value))
        .map(operand=>({conditionIndex,formulaId:evaluation.formulaId,index:operand.index,typeInt:operand.code,value:operand.value})))}));
  return {contract,identity:formPrefixIdentity(scenario),actions,derivations:formPrefixDerivationsSnapshot(scenario),
    observationEndMs:scenario.time.durationMs,special:false,forms:forms.map(form=>({...form})),selectors};
}

const observedSelectorKey=row=>JSON.stringify([row.actionId,row.actorId,row.entityId,row.controlId,row.formIndex,row.ordinal,
  row.timeMs,row.frameIndex,row.sourceSequencePath]);

function readCnObservedProgramPrefix(scenario,prefix){
  const result={forms:new Map(),selectors:new Map()};
  if(!prefix||prefix.special||
      !prefix.identity.every((value,index)=>Object.is(value,formPrefixIdentity(scenario)[index])))return result;
  const current=scenario.actions.map(formPrefixAction),old=prefix.actions;
  const oldById=new Map(old.map(action=>[action[0],action])),currentById=new Map(current.map(action=>[action[0],action]));
  let common=Math.min(current.length,old.length);
  let before=Math.min(prefix.observationEndMs,firstDerivationDiffTimeMs(prefix.derivations,oldById,formPrefixDerivationsSnapshot(scenario),currentById));
  for(let index=0;index<common;index++){
    if(old[index].slice(0,8).some((value,field)=>!Object.is(value,current[index][field]))){
      common=index;before=Math.min(before,old[index][7],current[index][7]);break;
    }
    if(old[index][8]!==current[index][8])before=Math.min(before,old[index][8],current[index][8]);
  }
  for(const action of [...old.slice(common),...current.slice(common)])before=Math.min(before,action[7]);
  const forms=new Map(prefix.forms.map(form=>[form.actionId,form]));
  for(const action of current.slice(0,common)){
    const form=forms.get(action[0]);
    if(form&&form.skillId===action[3]&&form.timeMs===action[7]&&form.timeMs<before&&Number.isSafeInteger(form.formIndex)&&form.formIndex>=0)
      result.forms.set(action[0],form.formIndex);
  }
  for(const selector of prefix.selectors??[])if(result.forms.has(selector.actionId)&&selector.timeMs<before)
    result.selectors.set(observedSelectorKey(selector),selector);
  return result;
}
