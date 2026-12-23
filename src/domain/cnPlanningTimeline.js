import presentation from '../data/cnPlanningActionPresentation.json';
import { AZPR_PC_DEFAULT_INPUT_PROFILE } from './azprInputCommandProfile';
import { createCnPlanningActionDraft, resolveCnPlanningSource, isCnBossPlanningSnapshot, CN_PLANNING_MODE } from './cnPlanningDraft';
import { frameToMs } from './timebase';
import legacySwitchSource from '../data/cnPlayerSwitchSource.json';
import {getCnPlayerSwitchSource} from '../simulation/mechanics/cnPlayerSwitchState';
import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';
import {CN_PET_COMMAND_REJECTION_TEXT,CN_PET_JOINT_STRIKE_SLOT} from './cnPetPlanning';
import {cnHandoffNextActionKey,indexCnHandoffGuides} from '../simulation/projection/cnHandoffGuides';
import {indexCnAutomaticHoldReceipts,projectCnAutomaticHoldEvidence} from '../simulation/projection/projectTimelineOperationInputs';
import {
  buildCnStaticHandoffGuide,
  lookupCnStaticActionBestCutoffMs,
  lookupCnStaticMaxNaturalStopMs,
  lookupCnStaticHandoffEntry,
  lookupCnStaticDerivationWindow,
  lookupCnStaticCompoundHandoffEntry,
  lookupCnStaticWitnessedHandoffEntry,
  hasCnStaticCompoundSkillInput,
  hasCnStaticWitnessedSkillInput,
  lookupCnStaticNormalRoute,
  classifyCnNormalRouteStage,
  CN_STATIC_HANDOFF_CATALOG,
} from './cnStaticHandoffCatalog';

export const CN_PLANNING_INPUT_STEP_MS=20;
const { commands } = AZPR_PC_DEFAULT_INPUT_PROFILE;
const ACTION_SHORT_NAMES = {
  'normal-attack': 'A', 'charged-attack': 'H', 'star-skill': commands['star-skill'].keyLabel,
  ultimate: commands.ultimate.keyLabel, 'pet-command': commands['kibo-skill'].keyLabel,
  'pet-summon': commands['kibo-summon'].keyLabel, 'pet-recall': commands['kibo-summon'].keyLabel,
  'joint-attack': commands['star-combo'].keyLabel, 'star-combo': commands['star-combo'].keyLabel,
  entry: '入', dodge: '闪', 'dodge-attack': '闪A', 'perfect-parry': '挡', 'plunging-attack': '跳',
};
export const snapCnPlanningInputMs=value=>Math.round(Number(value)/CN_PLANNING_INPUT_STEP_MS)*CN_PLANNING_INPUT_STEP_MS;
export function resolveCnPlanningMovedStarts(actions,offsetMs,{exact=false}={}){
  if(!Number.isFinite(offsetMs)||actions.some(action=>!Number.isFinite(action.startMs)||action.startMs+offsetMs<0))return null;
  return actions.map(action=>({id:action.id,startMs:exact?action.startMs+offsetMs:snapCnPlanningInputMs(action.startMs+offsetMs)}));
}
// Keep the existing numeric entry points available to callers which do not
// yet consume handoff evidence.
function suggestCnPlanningAppendFallback({actions=[],projectedActions=[],skillId,type='skill',actorId,cooldownMs=null,
  cooldownReadiness=[],staticHandoffCatalog=false,sourceSnapshotId}={}){
  if(!actions.length)return 0;
  const projectedIds=new Set(projectedActions.map(action=>action.id));
  const onLane=projectedActions.filter(action=>type==='kiboEvent'?
    action.type==='kiboEvent'&&action.actorId===actorId:action.type!=='kiboEvent');
  const occupiedMs=(action,projected)=>{
    if(!staticHandoffCatalog)return projected?action.durationMs??0:0;
    const isLiveFallback=sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID;
    if(isLiveFallback){
      if(projected&&action.sourceDurationMs!=null&&action.sourceDurationMs>0){
        return Math.max(action.sourceDurationMs,action.optimalDisplayNaturalDurationMs??0,action.displayNaturalDurationMs??0);
      }
      const naturalDisplayed=[action.optimalDisplayNaturalDurationMs,action.displayNaturalDurationMs]
        .find(ms=>Number.isFinite(ms)&&ms>0);
      if(naturalDisplayed!=null)return naturalDisplayed;
      const charId=cnHandoffCharacterId(action);
      const inputSkill=action.inputSkillId??action.skillId;
      const maxNatural=lookupCnStaticMaxNaturalStopMs({
        sourceSnapshotId,characterId:charId,skillId:inputSkill,actionKind:action.inputActionKind??action.actionKind,
      });
      if(maxNatural!=null)return maxNatural;
      const entry=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:charId,skillId:inputSkill});
      return entry?.naturalStopDeltaMs??entry?.bestCutoffDeltaMs??0;
    }
    if(projected&&(action.sourceDurationMs!=null||action.durationMs>0))return action.durationMs??0;
    const displayed=[action.displayDurationMs,action.optimalDisplayCutoffMs,action.optimalDisplayNaturalDurationMs]
      .find(ms=>Number.isFinite(ms)&&ms>0);
    if(displayed!=null)return displayed;
    const entry=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:cnHandoffCharacterId(action),skillId:action.inputSkillId??action.skillId});
    return entry?.bestCutoffDeltaMs??entry?.naturalStopDeltaMs??0;
  };
  const lastEnd=Math.max(-CN_PLANNING_INPUT_STEP_MS,...onLane.map(action=>action.startMs+occupiedMs(action,true)),
    ...actions.filter(action=>!projectedIds.has(action.id)).map(action=>action.startMs+occupiedMs(action,false)));
  return snapCnPlanningInputMs(Math.max(lastEnd+CN_PLANNING_INPUT_STEP_MS,cnHandoffReadyAt({
    actions,skillId,actorId,cooldownMs,cooldownReadiness,
  })));
}

function cnHandoffReadyAt({actions=[],skillId,actorId,cooldownMs,cooldownReadiness=[]}){
  const same=actions.filter(action=>skillId!=null&&action.skillId===skillId&&(!actorId||!cnHandoffActorId(action)||cnHandoffActorId(action)===actorId));
  const cooldownEnd=same.length&&Number.isFinite(cooldownMs)?Math.max(...same.map(action=>action.startMs))+cooldownMs:0;
  const ready=cooldownReadiness.find(row=>skillId!=null&&row.inputSkillId===skillId&&row.petInstanceId==null&&
    (!actorId||row.actorId==null||row.actorId===actorId));
  return Math.max(cooldownEnd,Number.isFinite(ready?.nextReadyAtMs)?ready.nextReadyAtMs:0);
}

function cnHandoffActorId(action){
  return action.actorId??(action.actorCharacterId!=null?`actor-${action.actorCharacterId}`:null);
}

const handoffInputTypes={'normal-attack':1,'charged-attack':2,'star-skill':3,ultimate:4,
  dodge:101,'perfect-parry':209,'plunging-attack':301};
const interruptPermissionByInputType={
  1:'normalAttack',
  2:'heavy',
  3:'skill2',
  4:'skill3',
  7:'dodge',
  101:'dodge',
  11:'jump',
  301:'jump',
  209:'counter',
};
const nonSignaturePetActions=new Set(['pet-summon','pet-recall','joint-attack','star-combo']);
const staticHeroHandoffKinds=new Set(['normal-attack','charged-attack','star-skill','ultimate','entry','dodge','perfect-parry','plunging-attack','dodge-attack']);

function cnHandoffCharacterId(action,actorId){
  if(action?.actorCharacterId!=null&&Number.isFinite(Number(action.actorCharacterId)))return Number(action.actorCharacterId);
  const raw=action?.actorId??actorId;
  if(typeof raw==='string'&&raw.startsWith('actor-')){
    const parsed=Number(raw.slice('actor-'.length));
    if(Number.isFinite(parsed))return parsed;
  }
  return null;
}

function cnHandoffGuideQuality(guide){
  if(!guide)return 0;
  if(guide.status==='verified'&&Number.isFinite(guide.safe?.inputAtMs))return 4;
  if(Number.isFinite(guide.effectSafe?.inputAtMs)&&guide.preservedEffects?.status==='preserved')return 3.5;
  if(guide.status==='blocked')return 3;
  if(guide.status==='candidate'&&Number.isFinite(guide.safe?.inputAtMs))return 2.5;
  if(guide.status==='candidate')return 2;
  return 1;
}

function matchingPlanningOutput(action, report) {
  const output=report?.actions?.find(item=>item.id===action.id);
  const prior=report?.planningAdapter?.actions?.find(item=>item.actionId===action.id);
  return output&&output.startMs===action.startMs&&(!output.actorId||output.actorId===cnHandoffActorId(action))&&
    (!prior||prior.skillId===(action.inputSkillId??action.skillId)) ? output : null;
}

function matchesRetainedPlanningPrefix(actions, report, beforeMs, excludedActionId) {
  const inputs = report.planningAdapter?.actions;
  if (!Array.isArray(inputs) || !Array.isArray(report.actions) || report.nativePets ||
      !Number.isFinite(report.observationEndMs) || beforeMs > report.observationEndMs) return false;

  // The adapter retains authored IDs and skills. Execution supplies their
  // clock and owner, including switches. Derived stages are not new inputs.
  const outputs = new Map(report.actions.map(row => [row.id, row]));
  const switches = new Map((report.teamSwitches?.requests ?? []).map(row => [row.id, row]));
  const charges = new Map((report.chargingInputs ?? []).filter(row => row.mode === 'explicit-duration')
    .map(row => [row.semanticActionId ?? row.actionId, row.durationMs]));
  const observed = [];
  for (const input of inputs) {
    const switched = switches.get(input.actionId);
    const output = outputs.get(input.actionId);
    const startMs = switched?.timeMs ?? output?.startMs;
    if (!Number.isFinite(startMs)) return false;
    if (startMs < beforeMs) observed.push({ input, switched, output, startMs });
  }

  const planned = actions.filter(action => action.id !== excludedActionId && action.startMs < beforeMs &&
    !action.sourceTriggeredFragment && !action.derivedReadonly && !action.nativePetAi);
  if (observed.length !== planned.length) return false;
  observed.sort((a,b) => a.startMs-b.startMs);
  planned.sort((a,b) => a.startMs-b.startMs);
  return planned.every((action,index) => {
    const {input, switched, output, startMs} = observed[index];
    if (action.id !== input.actionId || action.startMs !== startMs) return false;
    const actorId = cnHandoffActorId(action);
    if (switched) return action.type === 'switch' && actorId === switched.sourceActorId &&
      (action.targetActorId ?? `actor-${action.targetCharacterId}`) === switched.targetActorId;
    return (action.type == null || action.type === 'skill') && actorId === output.actorId &&
      (action.inputSkillId ?? action.skillId) === input.skillId &&
      (!input.sourceIdentity || input.sourceIdentity === (action.timingSourceIdentity ?? action.timing?.sourceIdentity)) &&
      (action.chargeDurationMs ?? null) === (charges.get(action.id) ?? null);
  });
}

function planningHandoffForm(action, report) {
  const output=matchingPlanningOutput(action,report);
  const retained=action.timing?.status==='stale'?null:action.mainLifecycle;
  const life=(output?report?.mainSkillLifecycles?.find(item=>item.actionId===action.id):null)??retained;
  const provisional=action.provisionalDerived===true?action.presentationHint:null;
  const form=life??provisional;
  const sourceSnapshotId=life?.sourceSnapshotId??action.sourceSnapshotId??report?.identity?.sourceSnapshotId;
  const characterId=cnHandoffCharacterId(action);
  const measuredKind=sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&form?.controlId!=null&&
    lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,controlId:form.controlId,formIndex:form.formIndex,actionKind:'dodge-attack'})?.actionKind;
  return {
    skillId:Number(output?.skillId??provisional?.skillId??action.skillId),
    controlId:form?.controlId,formIndex:form?.formIndex??0,
    actionKind:measuredKind||action.inputActionKind||action.actionKind,
    sourceContext:output?report?.sourceHandoffContexts?.find(row=>row.actionId===action.id):
      provisional?.sourceContext??(retained?action.sourceHandoffContext:undefined),
    proved:form!=null,
  };
}

function matchesCurrentHandoffReport(report, current, reportContextKey, contextKey, sourceSnapshotId=CN_PUBLIC_BETA_SOURCE_ID) {
  return current!==false&&report?.identity?.sourceSnapshotId===sourceSnapshotId&&
    (reportContextKey==null||contextKey==null||reportContextKey===contextKey);
}

function openingHanHandoffContext(action, life, report, actions, grade, current) {
  if(!current||life?.controlId!==10100343||life.formIndex!==0||
    (action.inputSkillId??action.skillId)!==10100312||!matchingPlanningOutput(action,report)||
    actions.some(other=>other!==action&&!other.sourceTriggeredFragment&&!other.derivedReadonly&&
      (other.type==null||other.type==='skill')&&cnHandoffActorId(other)===cnHandoffActorId(action)&&other.startMs<=action.startMs))return null;
  return {predecessorControlId:null,predecessorFormIndex:null,inputGesture:'tap',grade};
}

function planningCompoundGroup(action, report) {
  const group=report?.triggeredSkillGroups?.find(row=>row.actionId===action.id);
  return group?.finalActionId&&group.finalActionId!==action.id&&matchingPlanningOutput(action,report) ? group : null;
}

function planningCompoundTail(group, report, actorId, startMs) {
  const output=report.actions?.find(row=>row.id===group.finalActionId);
  const life=report.mainSkillLifecycles?.find(row=>row.actionId===group.finalActionId);
  if(!life||!Number.isFinite(output?.startMs)||output.startMs<startMs||
    (output.actorId??life.actorId??actorId)!==actorId)return null;
  return {...output,mainLifecycle:life,sourceHandoffContext:report.sourceHandoffContexts?.find(row=>row.actionId===output.id)};
}

const summerHeroId=109002;
const summerHeavyId=10900210;
const summerSpearId=10900241;
const isSummerHeavy=action=>(action?.inputSkillId??action?.skillId)===summerHeavyId;

function summerCompoundEntry(actions,root,report,baseline,baselinesByCharacter,tail,sourceSnapshotId){
  const actorId=cnHandoffActorId(root);
  const setup={...baseline,...baselinesByCharacter?.[summerHeroId]};
  const inputs=actions.filter(row=>row.startMs<root.startMs&&!row.sourceTriggeredFragment&&!row.derivedReadonly&&
    (row.type==null||row.type==='skill')&&cnHandoffActorId(row)===actorId).sort((a,b)=>a.startMs-b.startMs);
  const previous=inputs.at(-1);
  const observedRoot=matchingPlanningOutput(root,report);
  if(observedRoot&&!tail)return null;
  if(!tail&&(sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID&&setup.firstPassiveStartup||actions.some(row=>row.type==='switch'&&row.startMs<=root.startMs)))return null;
  let previousForm=previous&&matchingPlanningOutput(previous,report)?planningHandoffForm(previous,report):null;
  if(previous&&!previousForm?.proved){
    const inputId=previous.inputSkillId??previous.skillId;
    if(inputId===10900212||inputId===10900213){
      previousForm={controlId:inputId,formIndex:0};
    }else{
      const route=sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID?
        lookupCnStaticNormalRoute(summerHeroId,'open',setup.grade??0,sourceSnapshotId)?.steps.map(([routeDeltaMs,control,formIndex])=>
          ({...lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:summerHeroId,controlId:summerHeroId*100+control,formIndex}),
            controlId:summerHeroId*100+control,formIndex,routeDeltaMs})):
        normalCatalogRows.get(summerHeroId);
      const times=inputs.length===route?.length?staticNormalChainTimes(route,inputs[0].startMs):null;
      const isTap=row=>(row?.inputSkillId??row?.skillId)===10900201&&row.normalInputMode==='tap'&&row.chargeDurationMs==null;
      const opening=times&&inputs.every((row,i)=>isTap(row)&&row.startMs===times[i]);
      const [heavy,a5,a6]=inputs.slice(-3);
      let continued=false;
      if(!opening&&isSummerHeavy(heavy)&&isTap(a5)&&isTap(a6)){
        const witness=summerCompoundEntry(actions,heavy,report,baseline,baselinesByCharacter,null,sourceSnapshotId);
        const window=witness?.compound.normalWindow;
        const a5At=a5.startMs-heavy.startMs,stage5=route?.at(-2);
        continued=window&&stage5&&window.target.controlId===stage5.controlId&&a5At>=window.minDeltaMs&&a5At<=window.maxDeltaMs&&
          a6.startMs-a5.startMs===stage5.transitions?.['normal-attack']?.earliestDeltaMs;
      }
      if(!opening&&!continued)return null;
      previousForm={controlId:route.at(-1).controlId,formIndex:route.at(-1).formIndex};
    }
  }
  const rootLife=observedRoot?report.mainSkillLifecycles?.find(row=>row.actionId===root.id):null;
  const exact=authoredHandoffWitness(actions,root,setup,sourceSnapshotId);
  return lookupCnStaticCompoundHandoffEntry(summerHeroId,{
    inputControlId:rootLife?.controlId??summerHeavyId,inputFormIndex:rootLife?.formIndex??0,
    tailControlId:tail?.mainLifecycle.controlId,tailFormIndex:tail?.mainLifecycle.formIndex,
    tailStartDeltaMs:tail?tail.startMs-root.startMs:null,
    predecessorControlId:previousForm?.controlId??null,predecessorFormIndex:previousForm?.formIndex??null,
    predecessorDeltaMs:previous?root.startMs-previous.startMs:null,
    grade:setup.grade??0,chargeDurationMs:root.chargeDurationMs??null,
    inputWitness:exact?.compound?.inputWitness,
  },sourceSnapshotId);
}

function authoredHandoffWitness(actions,root,setup,sourceSnapshotId){
  const actorId=cnHandoffActorId(root),characterId=cnHandoffCharacterId(root,actorId);
  if(!hasCnStaticWitnessedSkillInput(characterId,root.inputSkillId??root.skillId,sourceSnapshotId)||sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID&&setup?.firstPassiveStartup)return null;
  const prefix=actions.filter(row=>row.startMs<=root.startMs&&!row.sourceTriggeredFragment&&!row.derivedReadonly&&!row.nativePetAi)
    .sort((a,b)=>a.startMs-b.startMs);
  // Exact authored history is part of each offline witness. A switch or a
  // different actor can change the resource and skill-index inputs.
  if(prefix.at(-1)!==root||prefix.some(row=>cnHandoffActorId(row)!==actorId||row.type!=null&&row.type!=='skill'))return null;
  const inputs=prefix.map(row=>[row.inputSkillId??row.skillId,row.startMs-root.startMs,
    row.normalInputMode??null,row.chargeDurationMs??null]);
  return lookupCnStaticWitnessedHandoffEntry(characterId,setup?.grade??0,inputs,sourceSnapshotId);
}

function observedHandoffCompoundEntry(actions,root,report,baseline,baselinesByCharacter,tail,group,sourceSnapshotId){
  const characterId=cnHandoffCharacterId(root,cnHandoffActorId(root));
  const inputSkillId=root.inputSkillId??root.skillId;
  if(!tail||!hasCnStaticCompoundSkillInput(characterId,inputSkillId,sourceSnapshotId)||!matchingPlanningOutput(root,report))return null;
  const life=report.mainSkillLifecycles?.find(row=>row.actionId===root.id);
  const previous=actions.filter(row=>row.startMs<root.startMs&&!row.sourceTriggeredFragment&&!row.derivedReadonly&&
    (row.type==null||row.type==='skill')&&cnHandoffActorId(row)===cnHandoffActorId(root))
    .sort((a,b)=>a.startMs-b.startMs).at(-1);
  const form=previous?planningHandoffForm(previous,report):null;
  if(!life||previous&&!form.proved)return null;
  const entry=lookupCnStaticCompoundHandoffEntry(characterId,{
    inputSkillId,
    inputControlId:life.controlId,inputFormIndex:life.formIndex,
    tailControlId:tail.mainLifecycle.controlId,tailFormIndex:tail.mainLifecycle.formIndex,
    tailStartDeltaMs:tail.startMs-root.startMs,
    predecessorControlId:form?.controlId??null,predecessorFormIndex:form?.formIndex??null,
    predecessorDeltaMs:previous?root.startMs-previous.startMs:null,
    grade:baselinesByCharacter?.[characterId]?.grade??baseline?.grade??0,
    chargeDurationMs:root.chargeDurationMs??null,
  },sourceSnapshotId);
  if(!entry?.compound.phases)return entry;
  const observed=group?.sourceActionIds.map(id=>report.mainSkillLifecycles.find(row=>row.actionId===id));
  return observed?.length===entry.compound.phases.length&&entry.compound.phases.every((expected,index)=>{
    const actual=observed[index];
    return actual?.controlId===expected.controlId&&actual.formIndex===expected.formIndex&&
      actual.startedAtMs-root.startMs===expected.startDeltaMs;
  })?entry:null;
}

function derivedHandoffCandidate(selector,life,observation){
  const {characterId,startedAtMs,actorId,actionId,controlId,formIndex,next,prefixKey,observationMs}=selector;
  const {executingActionId=actionId,earliest=null}=observation??{};
  const natural=life?.sourceConfiguredStopReached||life?.termination==='configured-frame-count'?life.stoppedAtMs:null;
  return Object.freeze({source:'static-catalog',sourceSnapshotId:selector.sourceSnapshotId??CN_PUBLIC_BETA_SOURCE_ID,prefixKey,
    characterId,actorId,actionId,executingActionId,controlId:controlId??null,formIndex:formIndex??null,
    next:Object.freeze(next),nextActionKey:cnHandoffNextActionKey(next),anchorMs:null,
    naturalStopMs:Number.isFinite(natural)&&natural>=startedAtMs&&natural<=observationMs?natural:null,
    earliest,sustained:null,safe:null,status:'candidate',reason:'unverified-derived-handoff',
    reasons:Object.freeze(['unverified-derived-handoff']),missingHitKeys:Object.freeze([]),tailContinues:null,
    skipVerification:true});
}

function firstObservedNormal(report,actionId,beforeMs=Infinity){
  let earliest=null;
  for(const row of report?.normalContinuations??[]){
    if(row.actionId!==actionId)continue;
    for(const inputAtMs of row.timesMs??[]){
      if(inputAtMs<beforeMs&&(!earliest||inputAtMs<earliest.inputAtMs))earliest=Object.freeze({
        inputAtMs,effectiveAtMs:inputAtMs,frame:null,evidence:'normal-continuation',sourceKey:row.sourceKey??null,
        ordinal:null,route:'combo',
      });
    }
  }
  return earliest;
}

function findCnSwitchEntryPredecessor(switchAction, actorId, report, projectedActions = []) {
  if (!switchAction || !actorId) return null;
  const targetActorId = switchAction.targetActorId ??
    (switchAction.targetCharacterId != null ? `actor-${switchAction.targetCharacterId}` : null);
  if (targetActorId !== actorId) return null;
  const projected = projectedActions?.find(row =>
    row && row.sourceSwitchTriggerPhase === 'on-enter' &&
    row.sourceInputActionId === switchAction.id &&
    cnHandoffActorId(row) === actorId
  );
  if (projected) {
    return { ...projected, actionKind: 'entry', inputActionKind: 'entry', inputSkillId: projected.inputSkillId ?? projected.skillId };
  }
  const release = report?.teamSwitches?.releases?.find(row =>
    row && row.switchActionId === switchAction.id &&
    row.triggerPhase === 'on-enter' &&
    row.triggered === true &&
    row.actorId === actorId &&
    row.skillId != null
  );
  if (!release) return null;
  const life = report?.mainSkillLifecycles?.find(row => row.actionId === release.actionId) ?? null;
  const startMs = Number.isFinite(release.actualStartMs) ? release.actualStartMs : switchAction.startMs;
  return {
    id: release.actionId,
    type: 'skill',
    actorId,
    actorCharacterId: release.characterId ?? switchAction.targetCharacterId,
    skillId: release.skillId,
    inputSkillId: release.skillId,
    actionKind: 'entry',
    inputActionKind: 'entry',
    startMs,
    mainLifecycle: life,
    sourceSwitchTriggerPhase: 'on-enter',
    sourceInputActionId: switchAction.id,
  };
}

function calibrateCnLiveHitstopStaticGuide({guide,currentReport,phase,observationMs=Infinity}){
  if(!guide||guide.sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID||!currentReport)return guide;
  if(!phase||!matchingPlanningOutput(phase,currentReport))return guide;
  const actionId=guide.executingActionId??guide.actionId;
  const life=currentReport.mainSkillLifecycles?.find(item=>item.actionId===actionId)??null;
  const observedNaturalStopMs=life&&(life.termination==='configured-frame-count'||life.sourceConfiguredStopReached===true)&&
    Number.isFinite(life.stoppedAtMs)?life.stoppedAtMs:null;
  const stretchedNatural=observedNaturalStopMs!=null&&Number.isFinite(guide.naturalStopMs)&&
    observedNaturalStopMs>guide.naturalStopMs;
  const calibratedNaturalStopMs=stretchedNatural
    ?(observedNaturalStopMs<=observationMs?observedNaturalStopMs:null)
    :guide.naturalStopMs;

  const permissionKey=interruptPermissionByInputType[guide.next?.inputType]??null;
  const windows=permissionKey&&Array.isArray(currentReport.interruptWindows)
    ?currentReport.interruptWindows.filter(row=>
      row&&row.actionId===actionId&&
      (row.formIndex==null||life?.formIndex==null||row.formIndex===life.formIndex)&&
      row.inputPermissions?.[permissionKey]===true&&
      Number.isFinite(row.startMs)
    )
    :[];
  const minWindowStartForRoute=route=>{
    if(route==='combo'||route==='switch'||route==='hold')return null;
    if(route==='idle')return stretchedNatural?ceilCnHandoffTime(observedNaturalStopMs):null;
    if(!windows.length)return null;
    const matched=windows.filter(row=>
      row.dispatchKind==null||
      (route==='stop'?row.dispatchKind==='stop-current-skill':
        row.dispatchKind==='cast-source-skill'||row.dispatchKind==='stop-current-skill')
    );
    if(!matched.length)return null;
    return ceilCnHandoffTime(Math.min(...matched.map(row=>row.startMs)));
  };

  let changed=calibratedNaturalStopMs!==guide.naturalStopMs;
  const shiftedInputTimes=new Map();
  const calibratePoint=point=>{
    if(!point||!Number.isFinite(point.inputAtMs))return point;
    const minAllowedMs=minWindowStartForRoute(point.route);
    if(minAllowedMs==null||minAllowedMs<=point.inputAtMs)return point;
    const delta=minAllowedMs-point.inputAtMs;
    const nextInputAtMs=minAllowedMs;
    const nextEffectiveAtMs=Math.max(nextInputAtMs,(point.effectiveAtMs??point.inputAtMs)+delta);
    changed=true;
    shiftedInputTimes.set(point.inputAtMs,nextInputAtMs);
    if(nextInputAtMs>=observationMs||nextEffectiveAtMs>observationMs)return null;
    return Object.freeze({...point,inputAtMs:nextInputAtMs,effectiveAtMs:nextEffectiveAtMs});
  };

  const earliest=calibratePoint(guide.earliest);
  const sustained=calibratePoint(guide.sustained);
  const safe=calibratePoint(guide.safe);
  const effectSafe=guide.effectSafe!==undefined?calibratePoint(guide.effectSafe):undefined;
  if(!changed)return guide;

  const presentation=Array.isArray(guide.presentation)&&shiftedInputTimes.size
    ?Object.freeze(guide.presentation.map(entry=>{
      const shifted=shiftedInputTimes.get(entry.inputAtMs);
      return shifted!=null&&shifted!==entry.inputAtMs?Object.freeze({...entry,inputAtMs:shifted}):entry;
    }).filter(entry=>entry.inputAtMs<observationMs))
    :guide.presentation;

  return Object.freeze({
    ...guide,
    naturalStopMs:calibratedNaturalStopMs,
    earliest,
    sustained,
    safe,
    ...(effectSafe!==undefined?{effectSafe}:{}),
    ...(presentation!==undefined?{presentation}:{}),
  });
}

export function resolveCnStaticHandoffGuide(options={}, {proveOrdinaryAppend=false}={}){
  const {actions=[],projectedActions=[],report:providedReport=null,baseline=null,baselinesByCharacter,handoffQuery,prefixKey='static-catalog',
    skillId,type,actionKind,inputType=handoffInputTypes[actionKind],targetCharacterId,
    anchorMs,beforeMs,observationMs=Infinity,gesture}=options;
  const sourceSnapshotId=options.sourceSnapshotId??providedReport?.identity?.sourceSnapshotId;
  const legacyHandoff=sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID;
  if(sourceSnapshotId&&!isCnBossPlanningSnapshot(sourceSnapshotId))return null;
  const report=sourceSnapshotId&&providedReport?.identity?.sourceSnapshotId&&
    providedReport.identity.sourceSnapshotId!==sourceSnapshotId?null:providedReport;
  if(type==='kiboEvent'||actionKind&&nonSignaturePetActions.has(actionKind))return null;
  const limitMs=beforeMs??anchorMs??null;
  const semantic=actions
    .filter(action=>action&&!action.sourceTriggeredFragment&&!action.derivedReadonly&&!action.nativePetAi)
    .filter(action=>limitMs==null||action.startMs<=limitMs)
    .sort((a,b)=>a.startMs-b.startMs);
  if(!semantic.length)return null;

  let actorId=handoffQuery?.actorId??options.actorId??null;
  let predecessor=null;
  if(handoffQuery?.actionId!=null){
    const group=report?.triggeredSkillGroups?.find(row=>row.finalActionId===handoffQuery.actionId);
    predecessor=semantic.find(action=>action.id===(group?.actionId??handoffQuery.actionId))??null;
    if(!predecessor){
      const entryAction=projectedActions?.find(row=>row?.id===handoffQuery.actionId&&row.sourceSwitchTriggerPhase==='on-enter');
      if(entryAction){
        predecessor={...entryAction,actionKind:'entry',inputActionKind:'entry',inputSkillId:entryAction.inputSkillId??entryAction.skillId};
      }else{
        const release=report?.teamSwitches?.releases?.find(row=>row?.actionId===handoffQuery.actionId&&row.triggerPhase==='on-enter'&&row.triggered===true);
        const sw=release&&semantic.find(action=>action.type==='switch'&&action.id===release.switchActionId);
        if(sw)predecessor=findCnSwitchEntryPredecessor(sw,release.actorId,report,projectedActions);
      }
    }
    if(!predecessor)return null;
    actorId=actorId??cnHandoffActorId(predecessor);
  }else if(handoffQuery&&handoffQuery.actionId===null){
    return null;
  }else{
    const lastSwitch=semantic.findLastIndex(action=>action.type==='switch');
    const lastHero=semantic.slice(lastSwitch+1).findLast(action=>action.type==='skill'||action.type==null);
    actorId=actorId??(lastSwitch<0?lastHero&&cnHandoffActorId(lastHero):
      semantic[lastSwitch].targetActorId??`actor-${semantic[lastSwitch].targetCharacterId}`);
    predecessor=semantic.slice(lastSwitch+1).findLast(action=>(action.type==='skill'||action.type==null)&&
      cnHandoffActorId(action)===actorId)??null;
    if(!predecessor&&lastSwitch>=0){
      predecessor=findCnSwitchEntryPredecessor(semantic[lastSwitch],actorId,report,projectedActions);
    }
  }
  if(!predecessor||predecessor.type==='switch'||predecessor.type==='kiboEvent')return null;
  const characterId=cnHandoffCharacterId(predecessor,actorId);
  if(characterId==null)return null;
  const resolvedActorId=actorId??`actor-${characterId}`;
  const startedAtMs=Number(predecessor.startMs);
  if(!Number.isSafeInteger(startedAtMs)||startedAtMs<0)return null;
  const setup=baselinesByCharacter?.[characterId]??baseline;
  const grade=setup?.grade??baseline?.grade??0;
  const currentReport=matchesCurrentHandoffReport(report,options.current,options.reportContextKey,options.contextKey,sourceSnapshotId)?report:null;

  const compound=planningCompoundGroup(predecessor,report);
  const compoundTail=compound&&planningCompoundTail(compound,report,resolvedActorId,startedAtMs);
  const tail=compoundTail&&(limitMs==null||limitMs>=compoundTail.startMs)?compoundTail:null;
  const summerHeavy=characterId===summerHeroId&&isSummerHeavy(predecessor);
  if(!tail&&handoffQuery?.actionId!==undefined&&handoffQuery.actionId!==predecessor.id&&
    !(summerHeavy&&handoffQuery.actionId===compoundTail?.id))return null;
  const phase=tail??predecessor;
  const life=(matchingPlanningOutput(phase,report)?report?.mainSkillLifecycles?.find(item=>item.actionId===phase.id):null)??phase.mainLifecycle??null;
  const form=planningHandoffForm(phase,report);
  const witnessed=!summerHeavy&&!compound?authoredHandoffWitness(semantic,predecessor,setup,sourceSnapshotId):null;
  if(witnessed&&!witnessed.compound&&(!form.proved||form.controlId===witnessed.controlId&&form.formIndex===witnessed.formIndex)){
    const {skillId,controlId,formIndex,sourceContext}=witnessed;
    Object.assign(form,{skillId,controlId,formIndex,sourceContext,proved:true});
  }
  if(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&!form.proved&&predecessor.normalInputMode==='tap'){
    const hint=resolveCnNextPresentationHint({actions:semantic,actionId:predecessor.id,targetStartMs:startedAtMs,
      sourceSnapshotId,characterId,skillId:predecessor.inputSkillId??predecessor.skillId,actionKind:'normal-attack',baseline,baselinesByCharacter});
    if(hint){
      const isDodgeAttack=hint.display?.variantKey==='dodge-attack';
      Object.assign(form,{
        skillId:hint.skillId,controlId:hint.controlId,formIndex:hint.formIndex,
        ...(isDodgeAttack?{actionKind:'dodge-attack'}:{}),
        ...(hint.sourceContext?{sourceContext:hint.sourceContext}:{}),
        proved:true,
      });
    }
  }
  if(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&!form.proved&&
      predecessor.generationBatch?.source==='cn-normal-input-chain'&&predecessor.normalInputMode==='tap'){
    const batchId=predecessor.generationBatch.batchId;
    const members=semantic
      .filter(row=>row.generationBatch?.batchId===batchId&&cnHandoffActorId(row)===resolvedActorId&&
        (row.type==null||row.type==='skill')&&row.normalInputMode==='tap'&&row.chargeDurationMs==null)
      .sort((a,b)=>a.startMs-b.startMs);
    const predIdx=members.indexOf(predecessor);
    if(predIdx>=0&&members.length===predecessor.generationBatch.variantCount){
      const beforeBatch=semantic.filter(row=>row.startMs<members[0].startMs&&
        (row.type==='switch'||(row.type==null||row.type==='skill')&&cnHandoffActorId(row)===resolvedActorId));
      let matchedRoute=null;
      if(!beforeBatch.length){
        matchedRoute=lookupCnStaticNormalRoute(characterId,'open',grade,sourceSnapshotId);
      }else if(beforeBatch.length===1&&beforeBatch[0].type!=='switch'&&beforeBatch[0].chargeDurationMs==null){
        const openerEntry=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,skillId:beforeBatch[0].inputSkillId??beforeBatch[0].skillId});
        const linked=openerEntry?lookupCnStaticNormalRoute(characterId,openerEntry.actionKind,grade,sourceSnapshotId):null;
        if(linked&&members[0].startMs===beforeBatch[0].startMs+linked.entryDeltaMs){
          matchedRoute=linked;
        }else if(characterId===104001&&openerEntry?.controlId===10400112&&grade===0&&
            Number.isSafeInteger(openerEntry.naturalStopDeltaMs)&&
            members[0].startMs>beforeBatch[0].startMs+openerEntry.naturalStopDeltaMs){
          matchedRoute=lookupCnStaticNormalRoute(characterId,'open',0,sourceSnapshotId);
        }
      }
      if(matchedRoute&&matchedRoute.steps.length===members.length&&
          members.every((row,idx)=>row.startMs===members[0].startMs+matchedRoute.steps[idx][0])){
        const [,control,routeFormIndex]=matchedRoute.steps[predIdx];
        const controlId=characterId*100+control;
        const stepEntry=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,controlId,formIndex:routeFormIndex,actionKind:'normal-attack'});
        if(stepEntry){
          Object.assign(form,{skillId:stepEntry.skillId,controlId,formIndex:routeFormIndex,actionKind:'normal-attack',proved:true});
        }
      }
    }
  }
  form.actionKind??=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,skillId:Number(phase.inputSkillId??phase.skillId)})?.actionKind;
  const hasPrior=semantic.some(action=>action!==predecessor&&action.startMs<startedAtMs&&
    (action.type==='skill'||action.type==null)&&cnHandoffActorId(action)===resolvedActorId);
  if(!compound&&!form.proved&&(characterId===101010||characterId===summerHeroId)){
    const prefix=semantic.slice(0,semantic.indexOf(predecessor)+1);
    const relevant=action=>!action.sourceTriggeredFragment&&!action.derivedReadonly&&
      (action.type==='switch'||cnHandoffActorId(action)===resolvedActorId&&(action.type==='skill'||action.type==null));
    const projectedPrefix=projectedActions?.filter(action=>action.startMs<=startedAtMs&&relevant(action));
    const authored=prefix.filter(relevant);
    const cached=characterId===101010&&projectedPrefix?.at(-1)?.provisionalDerived===true&&projectedPrefix.length===authored.length&&
      authored.every((action,index)=>{
        const view=projectedPrefix[index];
        return view.id===action.id&&view.startMs===action.startMs&&(view.inputSkillId??view.skillId)===(action.inputSkillId??action.skillId)&&
          (view.type??'skill')===(action.type??'skill')&&cnHandoffActorId(view)===cnHandoffActorId(action)&&
          (action.type!=='switch'||view.targetCharacterId===action.targetCharacterId)&&
          (view.chargeDurationMs??null)===(action.chargeDurationMs??null);
      });
    const cachedHint=cached?projectedPrefix.at(-1).presentationHint:null;
    const hint=cachedHint?.sourceContext&&(!cachedHint.prefixKey||prefixKey==='static-catalog'||cachedHint.prefixKey===prefixKey)
      ?cachedHint:projectCnPlanningHints(prefix,{report,prefixKey,baseline,baselinesByCharacter,sourceSnapshotId}).get(predecessor.id);
    if(hint&&(characterId===summerHeroId||hint.sourceContext)){
      Object.assign(form,{skillId:hint.skillId,controlId:hint.controlId,formIndex:hint.formIndex,
        ...(hint.display?.variantKey==='dodge-attack'?{actionKind:'dodge-attack'}:{}),
        ...(hint.sourceContext?{sourceContext:hint.sourceContext}:{}),proved:true});
    }
  }
  const nextIsNormal=(handoffQuery?.next?.inputType??inputType)===handoffInputTypes['normal-attack'];
  if(legacyHandoff&&proveOrdinaryAppend&&nextIsNormal&&!report&&!form.proved&&hasPrior&&characterId===101010){
    const ordinary=resolveCnXiaoyuOrdinaryPrefix(semantic,resolvedActorId,startedAtMs+CN_PLANNING_INPUT_STEP_MS,
      {...baseline,...baselinesByCharacter?.[characterId]},true);
    if(ordinary?.startMs===startedAtMs){
      const {skillId,controlId,formIndex,sourceContext}=ordinary.entry;
      Object.assign(form,{skillId,controlId,formIndex,sourceContext,proved:true});
    }
  }
  if(form.sourceContext&&!life&&!compound){
    const grade=baselinesByCharacter?.[characterId]?.grade??baseline?.grade??form.sourceContext.grade??0;
    form.sourceContext={...form.sourceContext,grade};
  }

  const nextFromQuery=handoffQuery?.next;
  let next=null;
  if(nextFromQuery){
    if(nextFromQuery.inputType==='pet'||nextFromQuery.petInstanceId!=null)return null;
    next={...nextFromQuery,actorId:resolvedActorId};
  }else if(type==='switch'){
    if(targetCharacterId==null)return null;
    next={actorId:resolvedActorId,inputType:'switch',targetActorId:`actor-${targetCharacterId}`,gesture:gesture??'command'};
  }else{
    const resolvedInputType=inputType??handoffInputTypes[actionKind];
    if(!Number.isInteger(resolvedInputType)&&skillId==null)return null;
    next={actorId:resolvedActorId,...(Number.isInteger(resolvedInputType)?{inputType:resolvedInputType}:{}),
      ...(skillId!=null?{skillId:Number(skillId)}:{}),...(actionKind?{actionKind}:{}),gesture:gesture??'tap'};
  }

  const baseSelector={
    sourceSnapshotId,characterId,actorId:resolvedActorId,actionId:phase.id,startedAtMs:phase.startMs,
    ...form,
    next,prefixKey:prefixKey||'static-catalog',
    grade,
    observationMs:Number.isFinite(observationMs)&&observationMs>0?observationMs:Infinity,
  };
  const calibrateLiveGuide=candidate=>calibrateCnLiveHitstopStaticGuide({
    guide:candidate,currentReport,phase,observationMs:baseSelector.observationMs,
  });
  // The drag and append callers supply a report only for the current axis.
  const observedCompound=currentReport&&tail&&!summerHeavy?
    observedHandoffCompoundEntry(semantic,predecessor,report,baseline,baselinesByCharacter,tail,compound,sourceSnapshotId):null;
  const measuredCompound=observedCompound??(witnessed?.compound?witnessed:null);
  if(measuredCompound)return calibrateLiveGuide(buildCnStaticHandoffGuide({...baseSelector,actionId:predecessor.id,startedAtMs,
    executingActionId:tail?.id??predecessor.id,compound:measuredCompound.compound}));
  if(form.controlId===10100343)baseSelector.sourceContext=
    openingHanHandoffContext(predecessor,life,report,actions,grade,currentReport!=null);
  if(summerHeavy){
    const matchingReport=currentReport&&matchesRetainedPlanningPrefix(
      semantic,currentReport,startedAtMs+CN_PLANNING_INPUT_STEP_MS)?currentReport:null;
    const observedTail=matchingReport?compoundTail:null;
    const entry=summerCompoundEntry(semantic,predecessor,matchingReport,baseline,baselinesByCharacter,observedTail,sourceSnapshotId);
    const authored={...baseSelector,actionId:predecessor.id,startedAtMs,
      executingActionId:observedTail?.id??predecessor.id,compound:entry?.compound};
    if(!entry)return derivedHandoffCandidate(authored,observedTail?.mainLifecycle,{executingActionId:authored.executingActionId});
    const guide=calibrateLiveGuide(buildCnStaticHandoffGuide(authored));
    return guide&&guide.status!=='verified'?Object.freeze({...guide,skipVerification:true}):guide;
  }
  const staleHanForm=characterId===101003&&!form.proved&&report?.mainSkillLifecycles?.some(row=>
    row.actionId===predecessor.id&&row.controlId===10100343);
  const unmatchedCharge=predecessor.chargeDurationMs!=null&&!form.proved&&
    hasCnStaticCompoundSkillInput(characterId,predecessor.inputSkillId??predecessor.skillId,sourceSnapshotId);
  const unmatchedCompound=compound&&(!compoundTail||hasCnStaticCompoundSkillInput(characterId,predecessor.inputSkillId??predecessor.skillId,sourceSnapshotId));
  const fixedSingleFormTactical=sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&!compound&&
    predecessor.chargeDurationMs==null&&
    (form.actionKind==='dodge'||form.actionKind==='perfect-parry'||form.actionKind==='plunging-attack');
  const unresolvedForm=unmatchedCompound||unmatchedCharge||staleHanForm||!form.proved&&!fixedSingleFormTactical&&(phase.timing?.status==='stale'||hasPrior&&
    (characterId===101010||form.actionKind==='normal-attack'||form.actionKind==='charged-attack'));
  const derived=Boolean(form.sourceContext||form.formIndex>0||
    form.proved&&form.controlId!==Number(predecessor.inputSkillId??predecessor.skillId));
  const guide=unresolvedForm?null:calibrateLiveGuide(buildCnStaticHandoffGuide(baseSelector));
  const nextKind=next.actionKind??Object.keys(handoffInputTypes).find(kind=>handoffInputTypes[kind]===next.inputType);
  const publicSkill=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,actionKind:nextKind});
  const switchCharacterId=Number(/^actor-(\d+)$/.exec(next.targetActorId??'')?.[1]);
  const legalNext=next.inputType==='switch'?switchCharacterId!==characterId&&
    lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:switchCharacterId,actionKind:'normal-attack'})!=null:
    publicSkill!=null&&(next.skillId==null||publicSkill.inputSkillId===next.skillId)&&
    (next.inputType==null||handoffInputTypes[nextKind]===next.inputType);
  if(legalNext&&(unresolvedForm||derived)&&(!guide||!guide.effectSafe&&
    (guide.status==='unknown'||guide.status==='candidate'&&!guide.safe))){
    if(guide?.reasons?.includes('static-handoff-context-unverified'))return guide;
    return derivedHandoffCandidate(baseSelector,form.proved?life:null,tail?{
      earliest:nextKind==='normal-attack'?firstObservedNormal(report,tail.id,baseSelector.observationMs):null}:null);
  }
  return guide;
}

function matchesCnXiaoyuEmptyEOpening(report, predecessor, actorId, targetStartMs, naturalStopDeltaMs) {
  const [observed] = report?.actions ?? [];
  if (!observed || report.actions.length !== 1 || observed.id !== predecessor.id || observed.actorId !== actorId ||
      observed.skillId !== 10101012 || observed.startMs !== predecessor.startMs ||
      observed.durationMs !== naturalStopDeltaMs || !(report.observationEndMs > targetStartMs) ||
      report.stanceWindows?.length !== 0) return false;
  const stock = report.specialResources?.find(row => row.actorId === actorId && row.elementId === 101010115);
  return stock?.initial === 0 && stock.samples?.every(sample => sample.timeMs > targetStartMs) === true;
}

/**
 * Identify a provisional execution form at the exact elapsed input time.
 * Calls use only the authored axis, its latest receipts and the offline table.
 * A stale report cannot certify the opening stock for an out-of-window hint.
 * The requested time is the planned input on the 20 ms grid.
 * Retained reports require matching configuration keys and an unchanged authored prefix.
 */
function resolveCnSummerNormalHint(previous,targetStartMs,{report=null,baseline=null,baselinesByCharacter=null,
  sourceSnapshotId=CN_PUBLIC_BETA_SOURCE_ID,prefixKey=null,actionId=null}={}){
  if(!isCnBossPlanningSnapshot(sourceSnapshotId)||!Number.isSafeInteger(targetStartMs)||targetStartMs<0||
    targetStartMs%CN_PLANNING_INPUT_STEP_MS!==0)return null;
  const actorId=`actor-${summerHeroId}`;
  let predecessor=null,lastSwitch=null;
  const cleanPrevious=[];
  for(const row of previous){
    if(!row||row.id===actionId||row.sourceTriggeredFragment||row.derivedReadonly||row.nativePetAi)continue;
    if(row.type==='switch'){
      if(row.startMs<=targetStartMs&&(!lastSwitch||row.startMs>=lastSwitch.startMs))lastSwitch=row;
      cleanPrevious.push(row);
      continue;
    }
    if(row.startMs>=targetStartMs)continue;
    cleanPrevious.push(row);
    if((row.type==null||row.type==='skill')&&cnHandoffActorId(row)===actorId){
      if(!predecessor||row.startMs>=predecessor.startMs)predecessor=row;
    }
  }
  if(!predecessor||(lastSwitch&&lastSwitch.startMs>=predecessor.startMs))return null;
  const deltaMs=targetStartMs-predecessor.startMs;
  if(isSummerHeavy(predecessor)){
    const compound=planningCompoundGroup(predecessor,report);
    const compoundTail=compound&&planningCompoundTail(compound,report,actorId,predecessor.startMs);
    const entry=summerCompoundEntry(cleanPrevious,predecessor,report,baseline,baselinesByCharacter,compoundTail,sourceSnapshotId);
    const normalWindow=entry?.compound?.normalWindow;
    if(!normalWindow||deltaMs<normalWindow.minDeltaMs||deltaMs>normalWindow.maxDeltaMs)return null;
    const target=normalWindow.target;
    const row=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:summerHeroId,skillId:target.skillId,controlId:target.controlId,formIndex:target.formIndex});
    if(!row)return null;
    const display=getCnPlanningActionPresentation(row.skillId,row.formIndex,null,sourceSnapshotId,row.controlId).display;
    if(!display)return null;
    return Object.freeze({
      skillId:row.skillId,controlId:row.controlId,formIndex:row.formIndex,display,prefixKey,
      bestCutoffDeltaMs:row.bestCutoffDeltaMs??null,naturalDurationMs:row.naturalStopDeltaMs??null,
      windowMinMs:predecessor.startMs+normalWindow.minDeltaMs,windowMaxMs:predecessor.startMs+normalWindow.maxDeltaMs,
      evidence:'summer-compound-window',
    });
  }
  const prevForm=planningHandoffForm(predecessor,report);
  if(!prevForm.proved)return null;
  const prevRow=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:summerHeroId,skillId:prevForm.skillId,controlId:prevForm.controlId,formIndex:prevForm.formIndex});
  if(prevRow?.actionKind!=='normal-attack')return null;
  const trans=prevRow.transitions?.['normal-attack'];
  if(trans?.status!=='verified'||trans.earliestRoute!=='combo')return null;
  const matched=trans.presentation?.find(p=>p.inputDeltaMs===deltaMs);
  if(!matched)return null;
  const nextRow=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:summerHeroId,skillId:matched.skillId,controlId:matched.controlId,formIndex:matched.formIndex});
  if(!nextRow)return null;
  const display=getCnPlanningActionPresentation(nextRow.skillId,nextRow.formIndex,null,sourceSnapshotId,nextRow.controlId).display;
  if(!display)return null;
  return Object.freeze({
    skillId:nextRow.skillId,controlId:nextRow.controlId,formIndex:nextRow.formIndex,display,prefixKey,
    bestCutoffDeltaMs:nextRow.bestCutoffDeltaMs??null,naturalDurationMs:nextRow.naturalStopDeltaMs??null,
    windowMinMs:predecessor.startMs+deltaMs,windowMaxMs:predecessor.startMs+deltaMs,
    evidence:'summer-normal-combo',
  });
}

export function resolveCnNextPresentationHint({
  actions=[],report=null,current=true,reportContextKey,contextKey,
  stanceWindows=report?.stanceWindows,targetStartMs,next,skillId=next?.skillId,
  actorId=next?.actorId,characterId=actorId?.startsWith('actor-')?Number(actorId.slice(6)):undefined,
  actionKind=next?.actionKind,gesture=next?.gesture??'tap',sourceSnapshotId=CN_PUBLIC_BETA_SOURCE_ID,
  prefixKey=report?.handoffGuides?.[0]?.prefixKey??null,actionId,
  baseline=null,baselinesByCharacter=null,_fromProjectHints=false,
}={}){
  if(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&Number.isSafeInteger(targetStartMs)&&
      gesture==='tap'&&(actionKind??next?.actionKind)==='normal-attack'&&characterId){
    const prefix=actions
      .filter(row=>row.id!==actionId&&!row.derivedReadonly&&!row.sourceTriggeredFragment&&row.startMs<targetStartMs)
      .sort((a,b)=>a.startMs-b.startMs);
    const prev=prefix.at(-1);
    const hasRecentSwitch=prev?.type==='switch';
    const isSameHeroPrev=prev&&!hasRecentSwitch&&(prev.type==null||prev.type==='skill')&&cnHandoffCharacterId(prev)===characterId;
    const dodgePreserveBlocked=isSameHeroPrev&&(characterId===104001||characterId===103002)&&
      prefix.slice(0,-1).some(row=>(row.type==null||row.type==='skill')&&cnHandoffCharacterId(row)===characterId&&
        (row.inputActionKind??row.actionKind)==='normal-attack'&&prev.startMs-row.startMs<=2500);
    const xiaoyuStanceBlocked=isSameHeroPrev&&characterId===101010&&
      prefix.slice(0,-1).some(row=>(row.inputSkillId??row.skillId)===10101013&&
        row.startMs+4660<targetStartMs&&row.startMs+14660>targetStartMs);
    if(isSameHeroPrev&&!dodgePreserveBlocked&&!xiaoyuStanceBlocked&&
      (baselinesByCharacter?.[characterId]?.grade??baseline?.grade??0)===0){
      const entry=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,
        skillId:prev.inputSkillId??prev.skillId,actionKind:'dodge'});
      const transition=entry?.transitions['normal-attack'];
      const deltaMs=targetStartMs-prev.startMs;
      if(transition?.status==='verified'&&[transition.earliestDeltaMs,transition.safeDeltaMs].includes(deltaMs)){
        const target=transition.presentation?.find(row=>row.inputDeltaMs===deltaMs);
        const measured=target&&lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,...target,actionKind:'dodge-attack'});
        const authored=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,actionKind:'normal-attack'});
        if(measured&&Number(skillId)===authored?.inputSkillId){
          return Object.freeze({...target,display:getCnPlanningActionPresentation(target.skillId,target.formIndex,null,
            sourceSnapshotId,target.controlId).display,prefixKey,bestCutoffDeltaMs:measured.bestCutoffDeltaMs,
            naturalDurationMs:measured.naturalStopDeltaMs,windowMinMs:targetStartMs,windowMaxMs:targetStartMs,evidence:'source-window-replay'});
        }
      }
    }
  }
  if(!isCnBossPlanningSnapshot(sourceSnapshotId)||!Number.isSafeInteger(targetStartMs)||targetStartMs<0||
    targetStartMs%CN_PLANNING_INPUT_STEP_MS!==0||gesture!=='tap')return null;
  actorId??=characterId!=null?`actor-${characterId}`:null;
  const kind=actionKind??Object.keys(handoffInputTypes).find(key=>handoffInputTypes[key]===next?.inputType)??
    lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,skillId})?.actionKind;
  if(!actorId||!characterId||!staticHeroHandoffKinds.has(kind)||
    next?.actorId!=null&&next.actorId!==actorId||next?.inputType!=null&&next.inputType!==handoffInputTypes[kind])return null;
  const origin=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,skillId,actionKind:kind});
  if(!origin||skillId!=null&&origin.inputSkillId!==Number(skillId))return null;
  if(characterId===summerHeroId&&kind==='normal-attack'){
    const validReport=current||Boolean(report&&contextKey&&reportContextKey===contextKey&&
      matchesRetainedPlanningPrefix(actions,report,targetStartMs,actionId))?report:null;
    const prefix=actions
      .filter(row=>row&&row.id!==actionId&&!row.sourceTriggeredFragment&&!row.derivedReadonly&&!row.nativePetAi&&row.startMs<targetStartMs)
      .sort((a,b)=>a.startMs-b.startMs);
    const prefixHints=_fromProjectHints?new Map():projectCnPlanningHints(prefix,{report:validReport,current:validReport!=null,reportContextKey,contextKey,prefixKey,baseline,baselinesByCharacter,sourceSnapshotId});
    const enriched=prefix.map(row=>{
      const h=prefixHints.get(row.id);
      return h?{...row,inputActionKind:row.inputActionKind??kind,provisionalDerived:true,presentationHint:h}:row;
    });
    return resolveCnSummerNormalHint(enriched,targetStartMs,{report:validReport,baseline,baselinesByCharacter,sourceSnapshotId,prefixKey,actionId});
  }
  let predecessor=null,lastSwitch=null,earlierHeavy=null,earlierUltimate=null;
  for(const action of actions){
    if(action.id===actionId||action.sourceTriggeredFragment||action.derivedReadonly||action.startMs>=targetStartMs)continue;
    if(action.type==='switch'){
      if(!lastSwitch||action.startMs>=lastSwitch.startMs)lastSwitch=action;
      continue;
    }
    if(action.type&&action.type!=='skill'||cnHandoffActorId(action)!==actorId)continue;
    if(!predecessor||action.startMs>=predecessor.startMs)predecessor=action;
    if(action.skillId===10101010||action.inputSkillId===10101010){
      if(!earlierHeavy||action.startMs>=earlierHeavy.startMs)earlierHeavy=action;
    }
    if(action.skillId===10101013||action.inputSkillId===10101013){
      if(!earlierUltimate||action.startMs>=earlierUltimate.startMs)earlierUltimate=action;
    }
  }
  if(!predecessor||lastSwitch&&lastSwitch.startMs>=predecessor.startMs)return null;
  if(!current&&report&&(!contextKey||reportContextKey!==contextKey||
      !matchesRetainedPlanningPrefix(actions,report,targetStartMs,actionId))){
    report=null;
    stanceWindows=undefined;
  }
  const compound=planningCompoundGroup(predecessor,report);
  const tail=compound&&planningCompoundTail(compound,report,actorId,predecessor.startMs);
  if(compound&&!tail)return null;
  const phase=tail&&targetStartMs>=tail.startMs?tail:predecessor;
  const form=planningHandoffForm(phase,report);
  form.actionKind??=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,skillId:form.skillId})?.actionKind;
  const hasEarlierInput=actions.some(action=>action.id!==actionId&&!action.sourceTriggeredFragment&&
    !action.derivedReadonly&&(action.type==null||action.type==='skill')&&
    action.startMs<predecessor.startMs&&cnHandoffActorId(action)===actorId);
  if(!form.proved&&characterId===101010&&!_fromProjectHints&&predecessor.skillId!==10101012&&predecessor.skillId!==10101013&&hasEarlierInput){
    const prefix=actions
      .filter(row=>row&&row.id!==actionId&&!row.sourceTriggeredFragment&&!row.derivedReadonly&&!row.nativePetAi&&row.startMs<targetStartMs)
      .sort((a,b)=>a.startMs-b.startMs);
    const predHint=projectCnPlanningHints(prefix,{report,current,reportContextKey,contextKey,prefixKey,stanceWindows,
      baseline,baselinesByCharacter,sourceSnapshotId}).get(predecessor.id);
    if(predHint){
      Object.assign(form,{
        skillId:predHint.skillId,controlId:predHint.controlId,formIndex:predHint.formIndex,
        ...(predHint.sourceContext?{sourceContext:predHint.sourceContext}:{}),
        proved:true,
      });
    }
  }
  if(!form.proved&&predecessor.skillId!==10101012&&predecessor.skillId!==10101013&&hasEarlierInput)return null;
  const selector={sourceSnapshotId,characterId,...form};
  const entry=lookupCnStaticHandoffEntry(selector);
  const matchesOutput=action=>matchingPlanningOutput(action,report);
  const knownStance=stanceWindows?.some(window=>{
    if(window.actorId!==actorId||window.elementId!==101010129||
       window.startMs>=targetStartMs||window.endMs<=targetStartMs)return false;
    if(window.actionId==null)return true;
    const group=report?.triggeredSkillGroups?.find(row=>
      row.finalActionId===window.actionId||row.sourceActionIds?.includes(window.actionId));
    return actions.some(action=>(action.id===window.actionId||action.id===group?.actionId)&&
      cnHandoffActorId(action)===actorId&&(!report||matchesOutput(action)));
  });
  const stanceSource=earlierUltimate&&lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,skillId:10101013,actionKind:'ultimate'});
  const settledUltimate=earlierUltimate&&matchesOutput(earlierUltimate)&&report?.observationEndMs>=targetStartMs;
  const hasExplicitStanceWindows=stanceWindows!=null&&stanceWindows!==report?.stanceWindows;
  const canProjectStance=!hasExplicitStanceWindows&&!settledUltimate;
  const ultimateStanceWindow=canProjectStance&&stanceSource?.stanceWindows?.find(window=>
    earlierUltimate.startMs+window.startDeltaMs<targetStartMs&&earlierUltimate.startMs+window.endDeltaMs>targetStartMs);
  const stanceActive=knownStance||Boolean(ultimateStanceWindow);
  const heavyInsideUltimateStance=Boolean(ultimateStanceWindow&&earlierHeavy&&
    earlierHeavy.startMs>earlierUltimate.startMs+ultimateStanceWindow.startDeltaMs&&
    earlierHeavy.startMs<earlierUltimate.startMs+ultimateStanceWindow.endDeltaMs);
  const unsettledHeavy=earlierHeavy&&(!matchesOutput(earlierHeavy)||report?.observationEndMs<targetStartMs)&&
    (!earlierUltimate||earlierHeavy.startMs>earlierUltimate.startMs);
  if(characterId===101010&&!hasExplicitStanceWindows&&unsettledHeavy&&!heavyInsideUltimateStance&&
      (earlierHeavy!==predecessor||hasEarlierInput))return null;
  const deltaMs=targetStartMs-phase.startMs;
  const window=lookupCnStaticDerivationWindow(selector,kind,deltaMs,{stanceActive,gesture});
  // The 3217420 opening replay admits ordinary H at 2420 ms with empty
  // stock. A bridge ending at 2400 ms only bounds that derived route.
  const ordinaryOpeningHeavy = !window && current && !stanceActive && kind==='charged-attack' &&
    entry?.controlId===10101012 && entry.formIndex===0 && deltaMs===2420 &&
    actions.every(action=>action.id===actionId || action.id===predecessor.id ||
      action.sourceTriggeredFragment || action.derivedReadonly || action.startMs>targetStartMs) &&
    matchesCnXiaoyuEmptyEOpening(report,predecessor,actorId,targetStartMs,entry.naturalStopDeltaMs);
  const selected=window??(ordinaryOpeningHeavy?{
    target:origin,minDeltaMs:deltaMs,maxDeltaMs:deltaMs,evidence:'source-window-replay',
  }:null);
  if(!selected)return null;
  const {skillId:targetSkillId,controlId,formIndex}=selected.target;
  const display=getCnPlanningActionPresentation(targetSkillId,formIndex,null,sourceSnapshotId,controlId).display;
  if(!display)return null;
  const sourceContext=Object.freeze({predecessorControlId:form.controlId??entry?.controlId,
    predecessorFormIndex:form.formIndex,inputGesture:gesture});
  const target=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,skillId:targetSkillId,controlId,formIndex,sourceContext});
  return Object.freeze({skillId:targetSkillId,controlId,formIndex,display,prefixKey,
    sourceContext,
    bestCutoffDeltaMs:selected.bestCutoffDeltaMs??target?.bestCutoffDeltaMs??null,
    naturalDurationMs:selected.naturalStopDeltaMs??target?.naturalStopDeltaMs??null,
    windowMinMs:phase.startMs+selected.minDeltaMs,
    windowMaxMs:phase.startMs+selected.maxDeltaMs,evidence:selected.evidence});
}

function projectCnPlanningHints(orderedActions,{planning,report,current=true,reportContextKey,contextKey,prefixKey,stanceWindows,
  baseline,baselinesByCharacter,teamSlots,initialActorId,petDeployments,sourceSnapshotId:explicitSourceSnapshotId}){
  const sourceSnapshotId=explicitSourceSnapshotId??planning?.source?.sourceSnapshotId??report?.identity?.sourceSnapshotId??CN_PUBLIC_BETA_SOURCE_ID;
  const hints=new Map(),previous=[];
  const batches=new Map(),batchHints=new Map(),projectedEnhancedNormals=new Set();
  if(planning)for(const action of orderedActions){
    const batch=action.generationBatch;
    if(batch?.source!=='cn-normal-input-chain')continue;
    if(!batches.has(batch.batchId))batches.set(batch.batchId,[]);
    batches.get(batch.batchId).push(action);
  }
  for(const action of orderedActions){
    const members=batches.get(action.generationBatch?.batchId);
    if(members?.[0]===action&&members.length===action.generationBatch.variantCount&&
      members.some(row=>!planningHandoffForm(row,report).proved)){
      const memberIds=new Set(members.map(row=>row.id));
      const plan=resolveCnStaticNormalChainPlan({planning,actions:orderedActions.filter(row=>!memberIds.has(row.id)),
        report,current,reportContextKey,contextKey,stanceWindows,characterId:action.actorCharacterId,
        skillId:action.skillId,startMs:action.startMs,ids:members.map(row=>row.id),
        baseline,baselinesByCharacter,teamSlots,initialActorId,petDeployments});
      if(plan?.status==='ready'&&plan.actions.length===members.length&&
        members.every((row,i)=>row.startMs===plan.actions[i].startMs&&row.actorCharacterId===action.actorCharacterId&&row.skillId===action.skillId)){
        members.forEach((row,i)=>batchHints.set(row.id,plan.presentationHints[i]));
      }
    }
    const batchHint=batchHints.get(action.id);
    if((action.type==='skill'||action.type==null)&&cnHandoffCharacterId(action)===101010&&
        !action.sourceTriggeredFragment&&!action.derivedReadonly&&!planningHandoffForm(action,report).proved){
      const kind=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:101010,skillId:action.inputSkillId??action.skillId})?.actionKind;
      // A pending enhanced A already proved by this pass can continue in
      // the same observed stance. Every other authored input must still
      // match the retained Worker prefix before using that stance.
      const verifiedPrefix=current||Boolean(report&&contextKey&&reportContextKey===contextKey&&projectedEnhancedNormals.size&&
        matchesRetainedPlanningPrefix(previous.filter(row=>!projectedEnhancedNormals.has(row.id)),report,action.startMs));
      const hint=batchHint??resolveCnNextPresentationHint({actions:previous,report,current:verifiedPrefix,reportContextKey,contextKey,stanceWindows,targetStartMs:action.startMs,
        skillId:action.inputSkillId??action.skillId,characterId:101010,actionKind:kind,prefixKey,sourceSnapshotId,
        baseline,baselinesByCharacter,gesture:action.chargeDurationMs>0?'hold':'tap',_fromProjectHints:true});
      if(hint){
        hints.set(action.id,hint);
        if(hint.display?.variantKey==='enhanced-normal')projectedEnhancedNormals.add(action.id);
        previous.push({...action,inputActionKind:kind,provisionalDerived:true,presentationHint:hint});
        continue;
      }
    }else if((action.type==='skill'||action.type==null)&&cnHandoffCharacterId(action)===summerHeroId&&
        !action.sourceTriggeredFragment&&!action.derivedReadonly&&!planningHandoffForm(action,report).proved&&
        (action.inputSkillId??action.skillId)===10900201&&action.normalInputMode==='tap'&&action.chargeDurationMs==null){
      const validReport=current||Boolean(report&&contextKey&&reportContextKey===contextKey&&
        matchesRetainedPlanningPrefix(previous,report,action.startMs))?report:null;
      const hint=batchHint??(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID
        ?resolveCnNextPresentationHint({actions:previous,report:validReport,current:validReport!=null,reportContextKey,contextKey,
          targetStartMs:action.startMs,characterId:summerHeroId,skillId:action.inputSkillId??action.skillId,
          actionKind:'normal-attack',sourceSnapshotId,baseline,baselinesByCharacter,prefixKey,_fromProjectHints:true})
        :resolveCnSummerNormalHint(previous,action.startMs,{
          report:validReport,baseline,baselinesByCharacter,sourceSnapshotId,prefixKey,actionId:action.id,
        }));
      if(hint){
        hints.set(action.id,hint);
        previous.push({...action,inputActionKind:'normal-attack',provisionalDerived:true,presentationHint:hint});
        continue;
      }
    }else if(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&
        !planningHandoffForm(action,report).proved&&action.normalInputMode==='tap'){
      const hint=batchHint??resolveCnNextPresentationHint({actions:previous,targetStartMs:action.startMs,
        characterId:cnHandoffCharacterId(action),skillId:action.inputSkillId??action.skillId,actionKind:'normal-attack',
        sourceSnapshotId:CN_LIVE_35102511_SOURCE_ID,baseline,baselinesByCharacter,prefixKey,_fromProjectHints:true});
      if(hint){hints.set(action.id,hint);previous.push({...action,provisionalDerived:true,presentationHint:hint});continue;}
    }else if(batchHint&&!planningHandoffForm(action,report).proved){
      hints.set(action.id,batchHint);
    }
    previous.push(action);
  }
  return hints;
}

const normalCatalogRows=new Map();
for(const row of CN_STATIC_HANDOFF_CATALOG.entries){
  if(row.actionKind!=='normal-attack')continue;
  if(!normalCatalogRows.has(row.characterId))normalCatalogRows.set(row.characterId,[]);
  normalCatalogRows.get(row.characterId).push(row);
}

function staticNormalRoute(characterId,definition,enhanced){
  const rows=normalCatalogRows.get(characterId)??[];
  if(characterId===101010&&enhanced){
    const initial=rows.find(row=>row.formIndex===1&&row.skillId===definition.entrySkillId&&row.sourceContext?.grade===0);
    const route=[],seen=new Set();
    let row=initial;
    while(row&&!seen.has(row.controlId)){
      route.push(row);seen.add(row.controlId);
      const next=row.derivationWindows?.['normal-attack']?.find(window=>window.requiresStanceElementId===101010129)?.target;
      if(!next)return null;
      if(!definition.normalSkillIds.includes(next.skillId))return route;
      const previous=row;
      row=next.controlId===initial.controlId?initial:rows.find(candidate=>candidate.controlId===next.controlId&&
        candidate.formIndex===next.formIndex&&candidate.sourceContext?.grade===0&&
        candidate.sourceContext.predecessorControlId===previous.controlId&&candidate.sourceContext.predecessorFormIndex===previous.formIndex);
    }
    return null;
  }
  const route=lookupCnStaticNormalRoute(characterId);
  if(!route)return null;
  return route.steps.map(([routeDeltaMs,control,formIndex])=>{
    const controlId=characterId*100+control;
    return {...rows.find(row=>!row.sourceContext&&row.controlId===controlId&&row.formIndex===formIndex),
      skillId:controlId,controlId,formIndex,routeDeltaMs};
  });
}

function staticNormalChainTimes(route,startMs){
  if(Number.isFinite(route[0]?.routeDeltaMs))return route.map(row=>startMs+row.routeDeltaMs-route[0].routeDeltaMs);
  const times=[startMs];
  for(const row of route.slice(0,-1)){
    const transition=row.transitions?.['normal-attack'];
    if(!Number.isSafeInteger(transition?.earliestDeltaMs)||transition.earliestDeltaMs<=0||
      !['combo','cast'].includes(transition.earliestRoute))return null;
    times.push(times.at(-1)+transition.earliestDeltaMs);
  }
  return times;
}

function resolveWitnessedNormalRoute({semantic,predecessor,characterId,hero,startMs,autoStart,setup,report,teamSlots,
  petDeployments,petCommands,sourceSnapshotId}) {
  if(Object.values(setup.initialSpecialResources??{}).some(Boolean)||petCommands.length)return null;
  const prior=semantic.filter(row=>row.startMs<startMs);
  if(!prior.length)return lookupCnStaticNormalRoute(characterId,'open',setup.grade??0,sourceSnapshotId);
  if(prior.length!==1||!predecessor||predecessor.chargeDurationMs!=null||petDeployments.length)return null;
  const skillId=predecessor.inputSkillId??predecessor.skillId;
  const kind=hero.actions.find(row=>row.skillId===skillId)?.actionKind;
  if(!kind)return null;
  const route=lookupCnStaticNormalRoute(characterId,kind,setup.grade??0,sourceSnapshotId);
  if(!route)return null;
  if(kind==='ultimate'&&setup.initialEnergy==null)return null;
  if((setup.initialEnergy??0)<route.minInitialEnergy){
    return kind==='ultimate'?{status:'blocked',reason:'前置星决技缺少已核验的 SP'}:null;
  }
  const entryMs=predecessor.startMs+route.entryDeltaMs;
  if(!autoStart&&startMs-predecessor.startMs===route.chargedEntryDeltaMs){
    return {status:'blocked',reason:'当前 A 输入会触发重击，请选择单次输入或移到已核验的普攻起手点',nextReadyMs:entryMs};
  }
  if(autoStart||startMs===entryMs)return {...route,entryMs};

  // In the live grade-zero solo trace, A1 resumes after a lone E stops.
  // The E handoff and opening route both retain the eight ordinary inputs.
  if(sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID||skillId!==10400112||(setup.grade??0)!==0||
    setup.nativeLoadout||teamSlots.some(slot=>slot?.characterId!=null&&slot.characterId!==characterId)||
    !Number.isSafeInteger(predecessor.startMs)||predecessor.startMs<0||predecessor.startMs%CN_PLANNING_INPUT_STEP_MS)return null;
  const form=planningHandoffForm(predecessor,report);
  if(form.proved&&(form.controlId!==skillId||form.formIndex!==0))return null;
  const star=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,skillId,controlId:skillId,formIndex:0});
  if(!Number.isSafeInteger(star?.naturalStopDeltaMs)||startMs<=predecessor.startMs+star.naturalStopDeltaMs)return null;
  const opening=lookupCnStaticNormalRoute(characterId,'open',0,sourceSnapshotId);
  return opening?{...opening,entryMs:startMs}:null;
}

function buildCnStaticNormalPlan({source,hero,characterId,skillId,route,times,sequenceStart,semantic,ids,setup,observationMs}) {
  if(!times||ids.length<route.length||new Set(ids).size!==ids.length||
    ids.some(id=>typeof id!=='string'||!id||semantic.some(row=>row.id===id)))return null;
  const startMs=times[0],lastMs=times.at(-1),actorId=`actor-${characterId}`;
  if(lastMs>=observationMs||semantic.some(row=>(row.type==='switch'?row.startMs>startMs:row.startMs>=startMs)&&row.startMs<=lastMs&&
    (row.type==='switch'||cnHandoffActorId(row)===actorId&&(row.type==='skill'||row.type==null))))return null;

  const groupId=`cn-normal-${ids[0]}`;
  const generationBatch={batchId:groupId,source:'cn-normal-input-chain',skillId,actorCharacterId:characterId,
    level:setup.skillLevel??1,variantCount:route.length};
  const actions=times.map((time,i)=>({...createCnPlanningActionDraft({catalog:source.catalog,id:ids[i],characterId,skillId,
    startMs:time,normalInputMode:'tap'}),generationBatch}));
  const presentationHints=route.map((row,i)=>{
    const display=getCnPlanningActionPresentation(row.skillId,row.formIndex,null,source.catalog.sourceSnapshotId,row.controlId).display;
    return {skillId:row.skillId,controlId:row.controlId,formIndex:row.formIndex,display,sequence:sequenceStart+i,
      routeKind:classifyCnNormalRouteStage({characterId,controlId:row.controlId,definition:hero.normalChain}),
      followingPhases:row.followingPhases??[],
      evidence:'static-normal-chain',bestCutoffDeltaMs:row.bestCutoffDeltaMs,naturalDurationMs:row.naturalStopDeltaMs,
      sourceContext:row.sourceContext};
  });
  const orderedRoute=presentationHints.map((hint,index)=>({...hint,actionId:actions[index].id,startMs:times[index]}));
  return {status:'ready',actions,groupId,scope:'静态衔接目录预估连段',startMs,presentationHints,route:orderedRoute};
}

// Reprove the ordinary route from authored inputs. A batch ID alone cannot
// prove its starting form or survive an edit that breaks a continuation.
function staticNormalRestartAt(actions,predecessor,actorId,characterId,definition){
  const route=staticNormalRoute(characterId,definition,false);
  const restart=route?.at(-1).transitions?.['normal-attack'];
  if(!Number.isSafeInteger(restart?.earliestDeltaMs)||restart.earliestDeltaMs<=0)return null;
  const inputs=actions.filter(row=>row.startMs<=predecessor.startMs&&cnHandoffActorId(row)===actorId&&
    (row.type==null||row.type==='skill')).sort((a,b)=>a.startMs-b.startMs);
  if(!inputs.length||inputs.length%route.length||actions.some(row=>row.type==='switch'&&
    row.startMs>inputs[0].startMs&&row.startMs<=predecessor.startMs))return null;
  let readyAt=0;
  const seen=new Set();
  for(let offset=0;offset<inputs.length;offset+=route.length){
    const first=inputs[offset],batch=first.generationBatch;
    if(first.startMs<readyAt||batch?.source!=='cn-normal-input-chain'||!batch.batchId||seen.has(batch.batchId)||
      batch.variantCount!==route.length||batch.skillId!==definition.entrySkillId||batch.actorCharacterId!==characterId)return null;
    const times=staticNormalChainTimes(route,first.startMs);
    if(!times||times.some((time,index)=>{
      const row=inputs[offset+index];
      return row.generationBatch?.batchId!==batch.batchId||row.skillId!==definition.entrySkillId||
        row.normalInputMode!=='tap'||row.chargeDurationMs!=null||row.startMs!==time;
    }))return null;
    seen.add(batch.batchId);
    readyAt=times.at(-1)+restart.earliestDeltaMs;
  }
  return readyAt;
}

// These ordinary forms reopen the default slot after their derived A window.
// In the frozen 3217420 interrupt trace this is 42/0 #4 (A), 10/0 #3 (A),
// and 01/0 #3 (H). Keep the earlier combo/cast window authoritative.
function cnXiaoyuOrdinarySlotStop(entry,kind,deltaMs){
  const control=entry.controlId;
  const reopens=kind==='normal-attack'&&(control===10101042||control===10101010)||
    kind==='charged-attack'&&control===10101001;
  if(!reopens||entry.formIndex!==0)return false;
  const windows=entry.derivationWindows?.['normal-attack']?.filter(row=>row.absentStanceElementId===101010129);
  return windows?.length>0&&deltaMs>Math.max(...windows.map(row=>row.maxDeltaMs));
}

function cnXiaoyuOrdinaryTarget(entry,kind,deltaMs){
  const window=lookupCnStaticDerivationWindow(entry,kind,deltaMs);
  if(window)return window.target;
  const transition=entry.transitions?.[kind];
  const atSafePoint=transition?.status==='verified'&&transition.safeDeltaMs===deltaMs&&
    transition.presentation?.find(row=>row.inputDeltaMs===deltaMs);
  if(atSafePoint)return atSafePoint;
  if(cnXiaoyuOrdinarySlotStop(entry,kind,deltaMs))return {
    skillId:kind==='normal-attack'?10101001:10101010,formIndex:0,
  };
  return null;
}

// Prove each authored form and conservatively bound bond before allowing an
// ordinary H. The counter listeners can fire on its opening or late frame.
function resolveCnXiaoyuOrdinaryPrefix(actions,actorId,startMs,baseline,allowHeavy){
  const prefix=actions.filter(row=>row.startMs<startMs).sort((a,b)=>a.startMs-b.startMs);
  let bond=baseline?.initialSpecialResources?.[101010115]??0;
  const grade=baseline?.grade??0;
  if(!prefix.length||baseline?.firstPassiveStartup||!Number.isInteger(bond)||bond<0||bond>=100)return null;
  let previous=null,previousAt=-Infinity,starCast=false;
  for(const input of prefix){
    if((input.type!=null&&input.type!=='skill')||cnHandoffActorId(input)!==actorId||
      !Number.isSafeInteger(input.startMs)||input.startMs<0||input.startMs%CN_PLANNING_INPUT_STEP_MS||
      input.startMs<=previousAt||input.chargeDurationMs!=null)return null;

    const skillId=input.skillId;
    if(skillId===10101010){
      if(!allowHeavy)return null;
    }else if(skillId===10101012){
      if(starCast)return null;
      starCast=true;
    }else if(skillId!==10101001||input.normalInputMode!=='tap')return null;

    let selector={characterId:101010,skillId};
    const active=previous&&input.startMs<=previousAt+previous.naturalStopDeltaMs;
    if(skillId===10101010&&previous&&!active)return null;
    if(active){
      const kind=skillId===10101001?'normal-attack':skillId===10101010?'charged-attack':'star-skill';
      const target=cnXiaoyuOrdinaryTarget(previous,kind,input.startMs-previousAt);
      if(target?.formIndex!==0)return null;
      selector={characterId:101010,...target};
      if(target.controlId===10101042)selector.sourceContext={grade,inputGesture:'tap',
        predecessorControlId:previous.controlId,predecessorFormIndex:previous.formIndex};
    }
    previous=lookupCnStaticHandoffEntry(selector);
    if(!Number.isFinite(previous?.naturalStopDeltaMs)||previous.stanceWindows?.length)return null;
    // See xiaoyu-forms-resource-audit §4. 42/0 has eight +5 leaves;
    // 10/0 has seven +5 leaves, each with an additional +3 from grade 1.
    if(previous.controlId===10101042)bond+=40;
    if(previous.controlId===10101010)bond+=grade>0?56:35;
    if(bond>=100)return null;
    previousAt=input.startMs;
  }
  return {entry:previous,startMs:previousAt,idleAt:previousAt+previous.naturalStopDeltaMs+CN_PLANNING_INPUT_STEP_MS};
}

function cnFinalNormalCastAtStanceExpiry(window,report,route,times){
  if(window.reason!=='expiry'||window.rawEndMs!==window.endMs||!report?.stanceWindows?.includes(window))return false;
  const source=route.at(-2),target=route.at(-1);
  const transition=source?.transitions?.['normal-attack'];
  const delta=times.at(-1)-times.at(-2);
  // A source Cast pins the next form explicitly. This covers its observed
  // expiry-tick input without treating an idle input at expiry as enhanced.
  return transition?.status==='verified'&&transition.earliestRoute==='cast'&&transition.presentation?.some(row=>
    row.inputDeltaMs===delta&&row.skillId===target.skillId&&row.controlId===target.controlId&&row.formIndex===target.formIndex)&&
    source.derivationWindows?.['normal-attack']?.some(row=>row.requiresStanceElementId===101010129&&row.gesture==='tap'&&
      row.minDeltaMs<=delta&&delta<=row.maxDeltaMs&&row.target.controlId===target.controlId&&row.target.formIndex===target.formIndex);
}

function staticNormalForeground({actions,report,teamSlots,initialActorId,startMs,sourceSnapshotId}){
  const observed=report?.teamSwitches?.foregroundWindows?.find(window=>window.startMs<=startMs&&startMs<window.endMs);
  if(observed)return observed.actorId;
  const roster=teamSlots.filter(slot=>slot?.characterId!=null).map(slot=>`actor-${slot.characterId}`);
  let foreground=initialActorId??report?.teamSwitches?.initialActorId??roster[0];
  if(foreground&&roster.length&&!roster.includes(foreground))return null;
  const switchCooldown=getCnPlayerSwitchSource(sourceSnapshotId)?.defaults.switchStateCooldownMs;
  let lastSwitchMs=-Infinity;
  for(const row of actions.filter(row=>row.type==='switch'&&row.startMs<=startMs).sort((a,b)=>a.startMs-b.startMs)){
    const from=cnHandoffActorId(row),target=row.targetActorId??`actor-${row.targetCharacterId}`;
    if(!from||from===target||foreground&&foreground!==from||roster.length&&!roster.includes(target)||
      !Number.isSafeInteger(row.startMs)||row.startMs<0||row.startMs%CN_PLANNING_INPUT_STEP_MS||
      row.startMs===lastSwitchMs||row.startMs-lastSwitchMs<switchCooldown)return null;
    foreground=target;
    lastSwitchMs=row.startMs;
  }
  return foreground;
}

/** Plan an editable normal batch from the frozen source windows. */
export function resolveCnStaticNormalChainPlan({planning,actions=[],report=null,current=false,reportContextKey,contextKey,
  stanceWindows=report?.stanceWindows,characterId,skillId,startMs,autoStart=startMs==null,ids=[],observationMs=Infinity,
  teamSlots=[],initialActorId,petDeployments=[],petCommands=[],
  baseline=null,baselinesByCharacter=null}={}){
  const source=resolveCnPlanningSource(planning);
  const sourceSnapshotId=source.catalog?.sourceSnapshotId;
  if(!isCnBossPlanningSnapshot(sourceSnapshotId)||source.status!=='ready')return null;
  const hero=source.heroes.find(row=>row.characterId===characterId);
  const definition=hero?.normalChain;
  if(!definition)return null;
  skillId??=definition.entrySkillId;
  if(skillId!==definition.entrySkillId)return null;
  const actorId=`actor-${characterId}`;
  const setup={...baseline,...baselinesByCharacter?.[characterId]};
  // Every static route in this planner assumes the opening passive is off on legacy snapshots.
  // On live 35102511, P1 is always on and baked into the static handoff catalog.
  if(sourceSnapshotId!==CN_LIVE_35102511_SOURCE_ID&&setup.firstPassiveStartup)return null;
  const semantic=actions.filter(row=>!row.sourceTriggeredFragment&&!row.derivedReadonly&&!row.nativePetAi);
  const reportWindows=stanceWindows===report?.stanceWindows;
  const prefixEndMs=startMs==null?Math.max(0,...semantic.map(row=>row.startMs+CN_PLANNING_INPUT_STEP_MS)):
    startMs+CN_PLANNING_INPUT_STEP_MS;
  if(!current&&report&&(!contextKey||reportContextKey!==contextKey||
    !matchesRetainedPlanningPrefix(semantic,report,prefixEndMs))){
    report=null;
    if(reportWindows)stanceWindows=undefined;
  }
  const kind='normal-attack';
  const selector={actions:semantic,report,actorId,skillId,actionKind:kind,sourceSnapshotId:source.catalog.sourceSnapshotId,
    observationMs,baseline,baselinesByCharacter};
  startMs??=resolveCnPlanningAppendSuggestion({...selector,staticHandoffCatalog:true}).startMs;
  if(!Number.isSafeInteger(startMs)||startMs<0||startMs%CN_PLANNING_INPUT_STEP_MS!==0||startMs>=observationMs)return null;
  const predecessor=semantic.filter(row=>row.startMs<startMs&&cnHandoffActorId(row)===actorId&&
    (row.type==='skill'||row.type==null)).sort((a,b)=>a.startMs-b.startMs).at(-1);
  const witnessedRoute=resolveWitnessedNormalRoute({semantic,predecessor,characterId,hero,startMs,autoStart,setup,report,teamSlots,
    petDeployments,petCommands,sourceSnapshotId});
  if(witnessedRoute?.entryMs!=null)startMs=witnessedRoute.entryMs;
  const staticRestart=sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID&&predecessor&&!matchingPlanningOutput(predecessor,report)?
    staticNormalRestartAt(semantic,predecessor,actorId,characterId,definition):null;
  if(autoStart&&staticRestart>startMs){
    if(semantic.some(row=>row.startMs>=startMs&&row.startMs<staticRestart&&
      (row.type==='switch'||cnHandoffActorId(row)===actorId&&(row.type==null||row.type==='skill'))))return null;
    startMs=staticRestart;
  }
  const foreground=staticNormalForeground({actions:semantic,report,teamSlots,initialActorId,startMs,sourceSnapshotId:source.catalog.sourceSnapshotId});
  if(foreground===null||startMs>=observationMs)return null;
  if(foreground&&foreground!==actorId)return {status:'blocked',reason:'普攻连段必须在该角色的前台窗口释放'};
  if(witnessedRoute?.status==='blocked')return witnessedRoute;
  const switchAtStart=semantic.find(row=>row.type==='switch'&&row.startMs===startMs);
  if(switchAtStart&&hero.actions.some(row=>row.inputType===203||row.actionKind==='entry')){
    const entry=report?.teamSwitches?.releases?.find(row=>row.switchActionId===switchAtStart.id&&
      row.actorId===actorId&&row.triggerPhase==='on-enter');
    if(!entry)return null;
    if(entry.triggered&&(entry.actualStartMs??entry.timeMs)===startMs)
      return {status:'blocked',reason:'普攻连段不能与本次切人的入场星携同刻释放'};
  }
  if(witnessedRoute){
    const times=witnessedRoute.steps.map(([offset])=>startMs+offset);
    const route=witnessedRoute.steps.map(([offset,control,formIndex,...phases],i)=>{
      const controlId=characterId*100+control;
      const inputWitness=predecessor?[[predecessor.inputSkillId??predecessor.skillId,predecessor.startMs-times[i],null,null],
        ...times.slice(0,i+1).map(time=>[skillId,time-times[i],'tap',null])]:null;
      const entry=(inputWitness&&lookupCnStaticWitnessedHandoffEntry(characterId,setup.grade??0,inputWitness,sourceSnapshotId))??
        lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,controlId,formIndex,actionKind:'normal-attack'});
      return {...entry,skillId:controlId,controlId,formIndex,followingPhases:phases.map(([deltaMs,child,childForm])=>({
        deltaMs,skillId:characterId*100+child,controlId:characterId*100+child,formIndex:childForm,routeKind:'forced-auto',
      }))};
    });
    return buildCnStaticNormalPlan({source,hero,characterId,skillId,route,times,sequenceStart:1,semantic,ids,setup,observationMs});
  }
  // Extra routes in the public beta have contextual witnesses that are specific to that build.
  if(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID)return null;
  if(definition.repeatCounters?.length)return null;
  const compound=predecessor&&planningCompoundGroup(predecessor,report);
  const compoundTail=compound&&planningCompoundTail(compound,report,actorId,predecessor.startMs);
  const tail=compoundTail&&startMs>=compoundTail.startMs?compoundTail:null;
  const phase=tail??predecessor;
  const evidence=phase&&matchingPlanningOutput(phase,report);
  const observedWindows=evidence?report?.normalContinuations?.filter(row=>row.actionId===phase.id)??[]:[];
  const normalAt=observedWindows.flatMap(row=>row.timesMs??[]);
  const form=phase&&planningHandoffForm(phase,report);
  const observedStop=evidence?report.mainSkillLifecycles?.find(row=>row.actionId===phase.id)?.stoppedAtMs:null;
  const summerHeavy=characterId===summerHeroId&&isSummerHeavy(predecessor);
  const guide=(!normalAt.length||summerHeavy)&&predecessor&&resolveCnStaticHandoffGuide({...selector,beforeMs:startMs});
  const summerWindow=guide?.compound?.normalWindow;
  const summerDelta=startMs-predecessor?.startMs;
  const summerTarget=guide?.status==='verified'&&summerHeavy?
    (summerWindow&&summerDelta>=summerWindow.minDeltaMs&&summerDelta<=summerWindow.maxDeltaMs?summerWindow.target:
      guide.presentation?.find(row=>row.inputAtMs===startMs)??
      (Number.isFinite(guide.naturalStopMs)&&startMs>guide.naturalStopMs?{skillId,formIndex:0}:null)):null;
  let ordinaryPrefix=null;
  // An equipped Xunlang without an authored pet input preserves the hero
  // windows and bond bounds. Other deployments and explicit commands still
  // need source evidence; authored commands also fail the prefix walk.
  const passivePetLoadout=petDeployments.length===0||petDeployments.length===1&&
    petDeployments[0]?.petId===500001&&petDeployments[0]?.ownerActorId===actorId&&
    !petDeployments[0].capturedModuleSkills?.length;
  if(characterId===101010&&predecessor&&!evidence&&!stanceWindows?.length&&
    passivePetLoadout&&!petCommands.length&&!report?.nativePets&&
    !teamSlots.some(slot=>baselinesByCharacter?.[slot?.characterId]?.firstPassiveStartup)){
    // Other roster members alone do not change this prefix. Every earlier
    // input still has to match the witnessed Xiaoyu forms and timings.
    const solo=teamSlots.filter(slot=>slot?.characterId!=null).length<=1;
    ordinaryPrefix=resolveCnXiaoyuOrdinaryPrefix(semantic,actorId,startMs,{...baseline,...baselinesByCharacter?.[characterId]},solo);
  }
  const prefixNormal=ordinaryPrefix?.entry.actionKind===kind?ordinaryPrefix.entry:null;
  const prefixTransition=prefixNormal?.transitions?.[kind];
  const prefixReady=prefixTransition?.status==='verified'&&prefixTransition.earliestRoute==='combo'&&
    lookupCnStaticDerivationWindow(prefixNormal,kind,prefixTransition.earliestDeltaMs)?
    ordinaryPrefix.startMs+prefixTransition.earliestDeltaMs:null;
  if(autoStart&&prefixReady>startMs){
    if(semantic.some(row=>row.startMs>=startMs&&row.startMs<prefixReady))return null;
    startMs=prefixReady;
  }
  const prefixTarget=ordinaryPrefix&&startMs<ordinaryPrefix.idleAt&&
    cnXiaoyuOrdinaryTarget(ordinaryPrefix.entry,kind,startMs-ordinaryPrefix.startMs);
  const nextReadyMs=normalAt.length?Math.min(...normalAt):staticRestart??prefixReady??guide?.earliest?.inputAtMs;
  if(Number.isFinite(nextReadyMs)&&startMs<nextReadyMs&&(!tail||startMs>=tail.startMs)){
    return {status:'blocked',reason:`当前 ${(startMs/1000).toFixed(2)}s 仍处于前招不可打断前摇，最早可从 ${(nextReadyMs/1000).toFixed(2)}s 接普攻`,nextReadyMs};
  }

  const firstHint=predecessor&&resolveCnNextPresentationHint({...selector,current:true,stanceWindows,targetStartMs:startMs});
  const observedStart=observedWindows.filter(row=>row.timesMs?.includes(startMs));
  const observedForm=observedStart.length&&observedStart.every(row=>row.nextSkillId===observedStart[0].nextSkillId&&
    row.nextSkillIndex===observedStart[0].nextSkillIndex)?observedStart[0]:null;
  const firstSkill=observedForm?.nextSkillId??summerTarget?.skillId??prefixTarget?.skillId??firstHint?.skillId;
  const firstForm=observedForm?.nextSkillIndex??summerTarget?.formIndex??prefixTarget?.formIndex??firstHint?.formIndex??0;
  if(characterId===101010&&firstSkill===10101042){
    const entry=lookupCnStaticHandoffEntry({characterId,...form});
    const later=entry?.derivationWindows?.[kind]?.find(row=>row.target.skillId===skillId&&
      row.target.formIndex===1&&row.gesture==='tap'&&phase.startMs+row.minDeltaMs>startMs);
    if(!later)return null;
    const ready=phase.startMs+later.minDeltaMs;
    if(!autoStart)return {status:'blocked',reason:'当前普攻输入会派生特殊重击，请更换整段普攻起手点',nextReadyMs:ready};
    return resolveCnStaticNormalChainPlan({planning,actions,report,current:true,stanceWindows,characterId,skillId,
      startMs:ready,ids,observationMs,teamSlots,initialActorId,baseline,baselinesByCharacter,petDeployments,petCommands});
  }
  const terminal=form?.proved&&staticNormalRoute(characterId,definition,false)?.at(-1);
  const settledRestart=terminal&&form.controlId===terminal.controlId&&form.formIndex===terminal.formIndex&&
    guide?.status==='verified'&&guide.earliest?.route==='stop'&&startMs>=guide.earliest.inputAtMs;
  let ordinaryIdleAt=null;
  if(predecessor&&!firstSkill&&staticRestart==null&&!settledRestart){
    const settledIdle=Number.isFinite(observedStop)&&startMs>=observedStop&&report?.observationEndMs>=startMs&&
      !stanceWindows?.some(row=>row.actorId===actorId&&row.elementId===101010129&&row.startMs<=startMs&&row.endMs>startMs);
    const possibleBondBurst=characterId===101010&&predecessor.skillId===10101010;
    const staticIdle=!compound&&!possibleBondBurst&&Number.isFinite(guide?.naturalStopMs)&&startMs>=guide.naturalStopMs&&
      guide.formIndex===0&&semantic.every(row=>row===predecessor||row.startMs>=startMs||cnHandoffActorId(row)!==actorId)&&
      lookupCnStaticHandoffEntry({characterId,skillId:predecessor.skillId})?.stanceWindows?.every(row=>
        predecessor.startMs+row.endDeltaMs<=startMs)!==false;
    if(!settledIdle&&!staticIdle)ordinaryIdleAt=ordinaryPrefix?.idleAt??null;
    if(!settledIdle&&!staticIdle&&!(Number.isFinite(ordinaryIdleAt)&&startMs>=ordinaryIdleAt)){
      if(autoStart&&ordinaryIdleAt>startMs&&!semantic.some(row=>row.startMs>=startMs&&row.startMs<ordinaryIdleAt)){
        return resolveCnStaticNormalChainPlan({planning,actions,report,current,reportContextKey,contextKey,stanceWindows,
          characterId,skillId,startMs:ordinaryIdleAt,ids,observationMs,teamSlots,initialActorId,baseline,baselinesByCharacter,
          petDeployments,petCommands});
      }
      return null;
    }
  }
  const enhanced=characterId===101010&&firstForm===1;
  const catalogueRoute=staticNormalRoute(characterId,definition,enhanced);
  const seed=catalogueRoute?.findIndex(row=>row.skillId===(firstSkill??skillId)&&row.formIndex===firstForm)??-1;
  if(seed<0)return null;
  const route=catalogueRoute.slice(seed);
  if(ids.length<route.length||new Set(ids).size!==ids.length||
    ids.some(id=>typeof id!=='string'||!id||semantic.some(row=>row.id===id)))return null;
  const times=staticNormalChainTimes(route,startMs);
  if(!times)return null;
  const lastMs=times.at(-1);
  if(ordinaryIdleAt!=null&&semantic.some(row=>row.startMs>=startMs&&row.startMs<=lastMs))return null;
  if(lastMs>=observationMs||semantic.some(row=>(row.type==='switch'?row.startMs>startMs:row.startMs>=startMs)&&row.startMs<=lastMs&&
    (row.type==='switch'||cnHandoffActorId(row)===actorId&&(row.type==='skill'||row.type==null))))return null;
  if(enhanced){
    const active=stanceWindows?.some(row=>row.actorId===actorId&&row.elementId===101010129&&row.startMs<startMs&&
      (row.endMs>lastMs||row.endMs===lastMs&&cnFinalNormalCastAtStanceExpiry(row,report,route,times)));
    const ultimate=semantic.filter(row=>cnHandoffActorId(row)===actorId&&row.skillId===10101013&&row.startMs<startMs)
      .sort((a,b)=>a.startMs-b.startMs).at(-1);
    const staticStance=ultimate&&lookupCnStaticHandoffEntry({characterId,skillId:ultimate.skillId})?.stanceWindows?.some(row=>
      ultimate.startMs+row.startDeltaMs<startMs&&ultimate.startMs+row.endDeltaMs>lastMs);
    if(!active&&(stanceWindows!=null||!staticStance))return null;
  }

  if(firstHint?.sourceContext)route[0]={...route[0],sourceContext:firstHint.sourceContext};
  return buildCnStaticNormalPlan({source,hero,characterId,skillId,route,times,sequenceStart:seed+1,semantic,ids,setup,observationMs});
}

function selectCnPlanningHandoff(options){
  const {actions=[],handoffGuides=options.report?.handoffGuides,report,handoffQuery,prefixKey,
    skillId,type,actionKind,inputType=handoffInputTypes[actionKind],targetCharacterId,petInstanceId,anchorMs}=options;
  // A receipt identifies its own prefix. Only the caller can identify the current one.
  if(!prefixKey||!handoffGuides?.length||type==='kiboEvent'&&nonSignaturePetActions.has(actionKind))return null;
  const source=options.sourceSnapshotId??report?.identity?.sourceSnapshotId;
  const scoped=handoffGuides.filter(guide=>guide.prefixKey===prefixKey&&(!source||guide.sourceSnapshotId===source));
  if(!scoped.length)return null;
  const wantedType=type==='switch'?'switch':type==='kiboEvent'?'pet':inputType;
  if(handoffQuery){
    const {actorId,actionId,next}=handoffQuery;
    if(actionId!=null&&!actions.some(action=>action.id===actionId))return null;
    if(options.actorId!=null&&next.actorId!==options.actorId||wantedType!=null&&next.inputType!==wantedType||
      Number.isInteger(next.inputType)&&skillId!=null&&next.skillId!==skillId||
      targetCharacterId!=null&&next.targetActorId!==`actor-${targetCharacterId}`||
      petInstanceId!=null&&next.petInstanceId!==petInstanceId)return null;
    return indexCnHandoffGuides(scoped)(actorId,actionId,cnHandoffNextActionKey(next),prefixKey,handoffQuery.anchorMs??null);
  }

  const semantic=actions.filter(action=>!action.sourceTriggeredFragment&&!action.derivedReadonly&&!action.nativePetAi)
    .filter(action=>anchorMs==null||action.startMs<=anchorMs).sort((a,b)=>a.startMs-b.startMs);
  const lastSwitch=semantic.findLastIndex(action=>action.type==='switch');
  const lastHero=semantic.slice(lastSwitch+1).findLast(action=>action.type==='skill'||action.type==null);
  const actorId=options.actorId??(lastSwitch<0?lastHero&&cnHandoffActorId(lastHero):
    semantic[lastSwitch].targetActorId??`actor-${semantic[lastSwitch].targetCharacterId}`);
  const predecessor=semantic.slice(lastSwitch+1).findLast(action=>(action.type==='skill'||action.type==null)&&
    cnHandoffActorId(action)===actorId);
  const actionId=predecessor?.id??null;
  const gesture=options.gesture??(wantedType==='switch'||wantedType==='pet'?'command':'tap');
  const matching=scoped.filter(guide=>{
    const {next}=guide;
    return guide.actorId===actorId&&guide.actionId===actionId&&next.actorId===actorId&&next.gesture===gesture&&
      (wantedType!=null?next.inputType===wantedType:Number.isInteger(next.inputType))&&
      (wantedType==='switch'?next.targetActorId===`actor-${targetCharacterId}`:
        wantedType==='pet'?petInstanceId!=null&&next.petInstanceId===petInstanceId:skillId!=null&&next.skillId===skillId)&&
      (next.heldSinceMs??null)===(options.heldSinceMs??null);
  });
  const keys=new Set(matching.map(guide=>guide.nextActionKey));
  if(keys.size!==1)return null;
  return indexCnHandoffGuides(matching)(actorId,actionId,matching[0].nextActionKey,prefixKey,anchorMs);
}

function cnHandoffSuggestion(startMs,source,guide=null,reasons=[]){
  const status=guide?.status??(source==='explicit'||source==='empty'?source:'unknown');
  return {startMs,source,status,
    reasons:guide?.reasons??reasons,guide};
}

function cnHandoffSafeStart(guide){
  return guide?.status==='verified'&&Number.isFinite(guide.safe?.inputAtMs)?guide.safe.inputAtMs:null;
}

function cnHandoffObservedAdmission(guide){
  const point=guide?.earliest;
  return point?.evidence==='replayed'&&Number.isFinite(point.effectiveAtMs)?point.inputAtMs:null;
}

function chooseCnPlanningHandoff(liveGuide,staticGuide){
  if(staticGuide?.skipVerification){
    if(!liveGuide)return staticGuide;
    return Object.freeze({...liveGuide,status:'candidate',reason:staticGuide.reason,
      reasons:Object.freeze([...new Set([...(liveGuide.reasons??[]),...staticGuide.reasons])]),
      naturalStopMs:liveGuide.naturalStopMs??staticGuide.naturalStopMs,safe:null,
      ...(liveGuide.effectSafe?{effectSafe:null,preservedEffects:null}:{}),skipVerification:true});
  }
  return cnHandoffGuideQuality(staticGuide)>cnHandoffGuideQuality(liveGuide)?staticGuide:liveGuide;
}

const ceilCnHandoffTime=ms=>Math.ceil(ms/CN_PLANNING_INPUT_STEP_MS)*CN_PLANNING_INPUT_STEP_MS;

export function resolveCnPlanningAppendSuggestion(options={}){
  const {actions=[],startMs}=options;
  const anchorMs=options.handoffQuery?.anchorMs??options.anchorMs??0;
  if(startMs!=null)return cnHandoffSuggestion(startMs,'explicit');
  if(!actions.length)return cnHandoffSuggestion(0,'empty');

  const selected=selectCnPlanningHandoff(options);
  const liveGuide=selected?.status==='blocked'&&selected.reasons?.length&&
    selected.reasons.every(reason=>reason==='handoff-insufficient-sp')?null:selected;
  const staticGuide=options.staticHandoffCatalog&&liveGuide?.status!=='blocked'&&cnHandoffGuideQuality(liveGuide)<4
    ?resolveCnStaticHandoffGuide(options,{proveOrdinaryAppend:true}):null;
  const guide=chooseCnPlanningHandoff(liveGuide,staticGuide);
  const safe=cnHandoffSafeStart(guide);
  if(safe!=null)return cnHandoffSuggestion(safe,'safe',guide);
  if(guide?.preservedEffects?.status==='preserved'&&Number.isFinite(guide.effectSafe?.inputAtMs))
    return cnHandoffSuggestion(guide.effectSafe.inputAtMs,'effect-safe',guide);
  if(guide?.next.inputType==='pet'){
    // The pet admission and observed signature are separate from the
    // predecessor damage check. Do not postpone Q until the hero stops.
    const admitted=cnHandoffObservedAdmission(guide);
    if(admitted!=null)return cnHandoffSuggestion(admitted,'admission',guide);
  }
  if(guide?.status==='blocked')return cnHandoffSuggestion(null,'fallback',guide);
  if(Number.isFinite(guide?.naturalStopMs)){
    return cnHandoffSuggestion(ceilCnHandoffTime(Math.max(anchorMs,guide.naturalStopMs)),'natural-stop',guide);
  }
  const pureTiming=options.staticHandoffCatalog||options.handoffQuery||guide||options.type==='kiboEvent';
  const fallback=suggestCnPlanningAppendFallback(pureTiming
    ?{...options,cooldownMs:null,cooldownReadiness:[]}:options);
  const start=Math.max(ceilCnHandoffTime(anchorMs),fallback);
  return cnHandoffSuggestion(start,'fallback',guide,['matching-handoff-unavailable']);
}

export function suggestCnPlanningAppendStart(options={}){
  return resolveCnPlanningAppendSuggestion(options).startMs;
}

function suggestCnPlanningSwitchFallback({actions=[],projectedActions=[],report,sourceSnapshotId,targetCharacterId,anchorMs,naturalStopMs}={}){
  let candidate=naturalStopMs??anchorMs??suggestCnPlanningAppendFallback({actions,projectedActions});
  if(naturalStopMs!=null&&anchorMs!=null)candidate=Math.max(candidate,anchorMs);
  const last=actions.filter(action=>action.type==='switch').sort((a,b)=>a.startMs-b.startMs).at(-1);
  if(last){
    const recovered=report?.playerSwitchState?.journal?.find(event=>event.operation==='state-cooldown-recovered'&&event.timeMs>last.startMs);
    const id=sourceSnapshotId??report?.identity?.sourceSnapshotId;
    const source=id?getCnPlayerSwitchSource(id):legacySwitchSource;
    if(!recovered&&!source)return null;
    candidate=Math.max(candidate,(recovered?.timeMs??last.startMs+source.defaults.switchStateCooldownMs)+CN_PLANNING_INPUT_STEP_MS);
  }
  const exit=report?.playerSwitchExits?.exits?.filter(exit=>exit.actorId===`actor-${targetCharacterId}`).at(-1);
  if(exit){if(exit.leftAtMs==null)return null;candidate=Math.max(candidate,exit.leftAtMs+CN_PLANNING_INPUT_STEP_MS);}
  return snapCnPlanningInputMs(candidate);
}

export function resolveCnPlanningSwitchSuggestion(options={}){
  if(options.startMs!=null)return cnHandoffSuggestion(options.startMs,'explicit');
  if(!options.actions?.length)return cnHandoffSuggestion(0,'empty');
  const liveGuide=selectCnPlanningHandoff({...options,type:'switch'});
  const staticGuide=options.staticHandoffCatalog&&liveGuide?.status!=='blocked'&&cnHandoffGuideQuality(liveGuide)<4
    ?resolveCnStaticHandoffGuide({...options,type:'switch'}):null;
  const guide=chooseCnPlanningHandoff(liveGuide,staticGuide);
  const safe=cnHandoffSafeStart(guide);
  if(safe!=null)return cnHandoffSuggestion(safe,'safe',guide);
  if(guide?.status==='blocked')return cnHandoffSuggestion(null,'fallback',guide);
  // With no predecessor, an observed switch only establishes admission.
  const admitted=guide?.actionId==null?cnHandoffObservedAdmission(guide):null;
  if(admitted!=null)return cnHandoffSuggestion(admitted,'admission',guide);
  const start=suggestCnPlanningSwitchFallback({...options,naturalStopMs:guide?.naturalStopMs});
  return cnHandoffSuggestion(start,guide?.naturalStopMs!=null?'natural-stop':'fallback',guide,['matching-handoff-unavailable']);
}

export function suggestCnPlanningSwitchStart(options={}){
  // The numeric API takes a provisional position from the legacy click caller.
  // Explicit drops belong to the structured API and bypass the suggestion.
  if(options.startMs!=null)return suggestCnPlanningSwitchFallback({...options,anchorMs:options.anchorMs??options.startMs});
  return resolveCnPlanningSwitchSuggestion(options).startMs;
}

const sustainedHandoffLabels={repeat:'连按',buffer:'预输入',hold:'按住'};
const handoffPointPriority={safe:6,effectSafe:5,cooldownReady:4,switchHandoff:3,earliest:2,sustained:1};

export function resolveCnCooldownReadySnapPoints({
  cooldownBars=[],
  actions=[],
  actorId=null,
  skillId=null,
  actionKind=null,
  type='skill',
  petId=null,
  excludedActionIds=null,
  durationMs=Infinity,
  sourceSnapshotId=null,
}={}){
  const seen=new Set();
  const points=[];
  const maxMs=Number.isFinite(durationMs)&&durationMs>0?durationMs:Infinity;
  const isExcluded=bar=>{
    if(!excludedActionIds?.size)return false;
    return (bar.ownerActionId!=null&&excludedActionIds.has(bar.ownerActionId))||
      (bar.actionId!=null&&excludedActionIds.has(bar.actionId));
  };
  const pushPoint=(rawReadyMs,label,sourceActionId=null)=>{
    if(!Number.isFinite(rawReadyMs)||rawReadyMs<=0)return;
    const inputAtMs=ceilCnHandoffTime(rawReadyMs);
    if(inputAtMs<=0||inputAtMs>=maxMs||seen.has(inputAtMs))return;
    seen.add(inputAtMs);
    points.push(Object.freeze({
      kind:'cooldownReady',
      label,
      inputAtMs,
      effectiveAtMs:inputAtMs,
      rawReadyMs,
      snapEligible:true,
      evidence:'cooldown-bar',
      sourceActionId,
    }));
  };

  if(type==='switch'){
    for(const bar of cooldownBars??[]){
      if(!bar||bar.conflict?.detected||isExcluded(bar))continue;
      if(bar.poolKey==='team|hero|switch'||bar.skillSlot==='switch'){
        pushPoint(bar.readyMs??bar.baseEndMs,'切人冷却就绪',bar.ownerActionId??bar.actionId??null);
      }
    }
    const switchSource=sourceSnapshotId?getCnPlayerSwitchSource(sourceSnapshotId):legacySwitchSource;
    const switchCdMs=switchSource?.defaults?.switchStateCooldownMs??legacySwitchSource.defaults.switchStateCooldownMs;
    if(Number.isFinite(switchCdMs)&&switchCdMs>0){
      for(const action of actions??[]){
        if(!action||action.type!=='switch'||excludedActionIds?.has(action.id))continue;
        pushPoint((Number(action.startMs)||0)+switchCdMs,'切人冷却就绪',action.id);
      }
    }
    return points.sort((a,b)=>a.inputAtMs-b.inputAtMs);
  }

  const isPet=type==='kiboEvent'||actionKind==='pet-command';
  if(isPet){
    for(const bar of cooldownBars??[]){
      if(!bar||bar.conflict?.detected||isExcluded(bar))continue;
      if(actorId&&bar.actorId!==actorId)continue;
      if(bar.petId==null)continue;
      if(petId!=null&&Number(bar.petId)!==Number(petId))continue;
      pushPoint(bar.readyMs??bar.baseEndMs,'奇波冷却就绪',bar.ownerActionId??bar.actionId??null);
    }
    return points.sort((a,b)=>a.inputAtMs-b.inputAtMs);
  }

  if(skillId==null&&actionKind!=='dodge')return points;
  if(!actorId)return points;
  const targetSkillId=skillId!=null?Number(skillId):null;
  const actorCharId=Number(/^actor-(\d+)$/.exec(actorId)?.[1]);
  const isDodge=actionKind==='dodge'||(
    sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&targetSkillId!=null&&Number.isSafeInteger(actorCharId)&&
    lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:actorCharId,skillId:targetSkillId})?.actionKind==='dodge'
  );
  if(isDodge){
    const actionsById=new Map((actions??[]).filter(action=>action?.id).map(action=>[action.id,action]));
    for(const bar of cooldownBars??[]){
      if(!bar||bar.conflict?.detected||isExcluded(bar))continue;
      if(bar.actorId!==actorId||bar.petId!=null)continue;
      if(bar.livePreviewState==='estimated'||bar.livePreviewState==='uncertain'||String(bar.id??'').startsWith('live-cd:'))continue;
      const barIsDodge=bar.actionKind==='dodge'||bar.skillSlot===101||bar.skillSlot===102||
        (targetSkillId!=null&&(Number(bar.skillId)===targetSkillId||Number(bar.inputSkillId)===targetSkillId));
      if(!barIsDodge)continue;
      const ownerId=bar.ownerActionId??bar.actionId??null;
      const ownerAction=ownerId!=null?actionsById.get(ownerId):null;
      if(ownerAction&&Number.isFinite(ownerAction.startMs)&&ownerAction.startMs!==bar.startMs)continue;
      pushPoint(bar.readyMs??bar.baseEndMs,'闪避冷却就绪',ownerId);
    }
    // 0-Worker static fallback matching 35102511 native Hint contract:
    // coolDown=1000ms, coolDownCount=3, coolDownHint=1200ms.
    const dodgeActions=(actions??[])
      .filter(action=>{
        if(!action||action.sourceTriggeredFragment||action.derivedReadonly||action.nativePetAi)return false;
        if(excludedActionIds?.has(action.id))return false;
        if(action.type&&action.type!=='skill')return false;
        if(cnHandoffActorId(action)!==actorId)return false;
        const kind=action.inputActionKind??action.actionKind;
        if(kind==='dodge')return true;
        const actionSkill=Number(action.inputSkillId??action.skillId);
        if(targetSkillId!=null&&actionSkill===targetSkillId)return true;
        if(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&Number.isSafeInteger(actorCharId)&&Number.isSafeInteger(actionSkill)){
          return lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:actorCharId,skillId:actionSkill})?.actionKind==='dodge';
        }
        return false;
      })
      .sort((a,b)=>a.startMs-b.startMs);
    if(dodgeActions.length>=3){
      const maxCount=3;
      // Native Q16 Hint timer decrements 1.0s (65536) by qFromFloat(0.02)=1310 per 20ms tick -> 51 ticks = 1020ms.
      const cooldownRecoverMs=1020;
      const hintSec=Math.fround(1200/1000);
      let count=maxCount;
      let readyAtMs=0;
      let lastCastSec=null;
      for(const action of dodgeActions){
        const startMs=Number(action.startMs);
        if(!Number.isFinite(startMs)||startMs<0)continue;
        if(readyAtMs>0&&startMs<readyAtMs)continue;
        if(readyAtMs>0&&startMs>=readyAtMs){
          count=maxCount;
          lastCastSec=Math.fround(Math.fround(readyAtMs/1000)-hintSec);
          readyAtMs=0;
        }
        const nowSec=Math.fround(startMs/1000);
        const elapsedSec=lastCastSec==null?Infinity:Math.fround(nowSec-lastCastSec);
        if(elapsedSec>hintSec){
          count=maxCount;
          lastCastSec=nowSec;
        }
        count=Math.max(0,count-1);
        if(count===0){
          readyAtMs=startMs+cooldownRecoverMs;
          pushPoint(readyAtMs,'闪避冷却就绪',action.id);
        }
      }
    }
    return points.sort((a,b)=>a.inputAtMs-b.inputAtMs);
  }
  for(const bar of cooldownBars??[]){
    if(!bar||bar.conflict?.detected||isExcluded(bar))continue;
    if(bar.actorId!==actorId||bar.petId!=null)continue;
    const barSkillId=Number(bar.skillId);
    const barInputId=bar.inputSkillId!=null?Number(bar.inputSkillId):null;
    if(barSkillId!==targetSkillId&&barInputId!==targetSkillId)continue;
    pushPoint(bar.readyMs??bar.baseEndMs,'冷却就绪',bar.ownerActionId??bar.actionId??null);
  }
  return points.sort((a,b)=>a.inputAtMs-b.inputAtMs);
}

export function resolveCnActionSwitchSnapPoints({
  actions=[],
  projectedActions=[],
  report=null,
  type='skill',
  actorId=null,
  targetActorId=null,
  excludedActionIds=null,
  referenceMs=null,
  durationMs=Infinity,
  sourceSnapshotId=null,
  guide=null,
}={}){
  const points=[];
  const seen=new Set();
  const maxMs=Number.isFinite(durationMs)&&durationMs>0?durationMs:Infinity;
  const pushPoint=(inputAtMs,label,extra={})=>{
    if(!Number.isFinite(inputAtMs))return;
    const aligned=snapCnPlanningInputMs(inputAtMs);
    if(aligned<0||aligned>=maxMs)return;
    const dedupeKey=`${aligned}:${label}`;
    if(seen.has(dedupeKey))return;
    seen.add(dedupeKey);
    points.push(Object.freeze({
      kind:'switchHandoff',
      label,
      inputAtMs:aligned,
      effectiveAtMs:aligned,
      snapEligible:true,
      evidence:'switch-handoff',
      ...extra,
    }));
  };

  const semantic=(actions??[])
    .filter(action=>action&&!action.sourceTriggeredFragment&&!action.derivedReadonly&&!action.nativePetAi&&!excludedActionIds?.has(action.id))
    .sort((a,b)=>a.startMs-b.startMs);

  if(type==='switch'){
    const prior=referenceMs==null?semantic:semantic.filter(action=>action.startMs<=referenceMs);
    const lastSwitch=prior.findLastIndex(action=>action.type==='switch');
    const sourceActorId=actorId??(lastSwitch>=0
      ?(prior[lastSwitch].targetActorId??(prior[lastSwitch].targetCharacterId!=null?`actor-${prior[lastSwitch].targetCharacterId}`:null))
      :null);
    const predecessor=prior.slice(lastSwitch+1).findLast(action=>(action.type==='skill'||action.type==null)&&
      (!sourceActorId||cnHandoffActorId(action)===sourceActorId));
    if(!predecessor)return points;
    const projPred=projectedActions?.find(row=>row?.id===predecessor.id)??predecessor;
    const charId=cnHandoffCharacterId(projPred,sourceActorId);
    const predStartMs=Number(projPred.startMs);
    if(!Number.isFinite(predStartMs))return points;
    const snapId=sourceSnapshotId??report?.identity?.sourceSnapshotId;
    const life=projPred.mainLifecycle??report?.mainSkillLifecycles?.find(row=>row.actionId===projPred.id)??null;
    const entry=charId!=null?(projPred.compoundHandoff
      ?lookupCnStaticCompoundHandoffEntry(charId,projPred.compoundHandoff,snapId)
      :lookupCnStaticHandoffEntry({
        sourceSnapshotId:snapId,
        characterId:charId,
        skillId:Number(projPred.skillId??projPred.inputSkillId),
        controlId:life?.controlId!=null?Number(life.controlId):undefined,
        formIndex:life?.formIndex??0,
        actionKind:projPred.inputActionKind??projPred.actionKind,
        sourceContext:projPred.sourceHandoffContext??report?.sourceHandoffContexts?.find(row=>row.actionId===projPred.id),
      })):null;
    const swRow=entry?.transitions?.switch;
    const verifiedGuide=guide?.status==='verified';
    const guideSafeMs=verifiedGuide&&Number.isFinite(guide?.safe?.inputAtMs)?guide.safe.inputAtMs:null;
    const guideEarliestMs=verifiedGuide&&Number.isFinite(guide?.earliest?.inputAtMs)?guide.earliest.inputAtMs:null;

    if(!verifiedGuide){
      if(swRow?.status==='verified'&&Number.isFinite(swRow.safeDeltaMs)){
        const safeAtMs=predStartMs+swRow.safeDeltaMs;
        pushPoint(safeAtMs,swRow.stopsPredecessor===false?'合轴切人':'切人保伤',{predecessorId:projPred.id});
        if(Number.isFinite(swRow.earliestDeltaMs)&&swRow.earliestDeltaMs!==swRow.safeDeltaMs){
          pushPoint(predStartMs+swRow.earliestDeltaMs,'最早切人',{predecessorId:projPred.id});
        }
      }else if(Number.isFinite(guide?.earliest?.inputAtMs)){
        pushPoint(guide.earliest.inputAtMs,'最早切人',{predecessorId:projPred.id});
      }
    }
    const cutoffDur=[projPred.optimalDisplayCutoffMs,entry?.bestCutoffDeltaMs,projPred.displayDurationMs,projPred.durationMs]
      .find(ms=>Number.isFinite(ms)&&ms>0);
    if(cutoffDur!=null){
      const cutoffAtMs=ceilCnHandoffTime(predStartMs+cutoffDur);
      const alreadyAtCutoff=cutoffAtMs===guideSafeMs||cutoffAtMs===guideEarliestMs||
        points.some(point=>point.inputAtMs===cutoffAtMs);
      if(!alreadyAtCutoff){
        pushPoint(cutoffAtMs,'收招切人',{predecessorId:projPred.id});
      }
    }
    return points.sort((a,b)=>a.inputAtMs-b.inputAtMs);
  }

  if(type!=='skill'||!actorId)return points;
  for(const sw of semantic){
    if(sw.type!=='switch')continue;
    const swTarget=sw.targetActorId??(sw.targetCharacterId!=null?`actor-${sw.targetCharacterId}`:null);
    if(swTarget!==actorId)continue;
    // If this switch triggered an on-enter star-carry skill, standard handoff
    // points (safe / earliest) belong to that entry skill rather than sw.startMs.
    const entryPred=findCnSwitchEntryPredecessor(sw,actorId,report,projectedActions);
    if(entryPred)continue;
    const exit=report?.playerSwitchExits?.exits?.find(row=>row.requestId===sw.id);
    const earliestMs=exit&&exit.canSwapAtSwitch===false&&Number.isFinite(exit.waitEndedAtMs)
      ?Math.max(sw.startMs,exit.waitEndedAtMs)
      :sw.startMs;
    pushPoint(ceilCnHandoffTime(earliestMs),'切入最早输入',{switchActionId:sw.id});
  }
  return points.sort((a,b)=>a.inputAtMs-b.inputAtMs);
}

// timeToPx uses display coordinates; the source milliseconds survive even
// when the display clock maps distinct input times to the same pixel.
export function projectCnHandoffRuler({guide,staticHints=[],extraPoints=[],timeToPx,minimumGapPx=12}={}){
  const sustainedLabel=sustainedHandoffLabels[guide?.sustained?.gesture];
  const showSafe=guide?.status==='verified';
  const entries=[
    ['earliest','最早可断',guide?.earliest],
    ['sustained',sustainedLabel,sustainedLabel?guide.sustained:null],
    ['safe','不丢伤最佳衔接',showSafe?guide.safe:null],
    ['effectSafe','保效果',guide?.preservedEffects?.status==='preserved'?guide.effectSafe:null],
  ];
  const staticVerified=guide?.source==='static-catalog'&&guide?.status==='verified';
  const basePoints=entries.flatMap(([kind,label,point])=>{
    if(!Number.isFinite(point?.inputAtMs)||!timeToPx)return [];
    const xPx=timeToPx(point.inputAtMs);
    return Number.isFinite(xPx)?[{...point,kind,label,xPx,
      snapEligible:kind==='safe'||kind==='effectSafe'||point.evidence==='replayed'&&Number.isFinite(point.effectiveAtMs)||
        staticVerified&&kind==='earliest'&&Number.isFinite(point.effectiveAtMs)}]:[];
  });
  const extras=(extraPoints??[]).flatMap(point=>{
    if(!point||!Number.isFinite(point.inputAtMs)||!timeToPx)return [];
    const xPx=timeToPx(point.inputAtMs);
    if(!Number.isFinite(xPx))return [];
    if(basePoints.some(existing=>existing.kind===point.kind&&existing.inputAtMs===point.inputAtMs))return [];
    if(point.kind==='switchHandoff'&&basePoints.some(existing=>existing.snapEligible&&existing.inputAtMs===point.inputAtMs))return [];
    return [{...point,xPx,snapEligible:point.snapEligible!==false}];
  });
  const points=[...basePoints,...extras].sort((a,b)=>a.xPx-b.xPx||a.inputAtMs-b.inputAtMs);
  const groups=[];
  for(const point of points){
    const last=groups.at(-1);
    if(last&&point.xPx-last.points.at(-1).xPx<minimumGapPx)last.points.push(point);
    else groups.push({points:[point]});
  }
  const markers=groups.map(({points})=>{
    const representative=points.reduce((best,point)=>
      !best||(handoffPointPriority[point.kind]??0)>(handoffPointPriority[best.kind]??0)?point:best,null);
    return {xPx:representative.xPx,inputAtMs:representative.inputAtMs,labels:points.map(point=>point.label),
      points:points.map(point=>({...point,deltaMs:point.inputAtMs-representative.inputAtMs}))};
  });
  const nextType=guide?.next.inputType;
  const frameHints=staticHints.filter(hint=>nextType==null||!hint.inputTypes||hint.inputTypes.includes(nextType));
  return {points,markers,frameHints,status:guide?.status??(extras.length?'verified':'unknown'),reasons:guide?.reasons??[]};
}

export function snapCnHandoffRuler({points=[]}={},startPx,{windowPx=6,disabled=false}={}){
  if(disabled||!Number.isFinite(startPx))return null;
  let best=null,distance=windowPx;
  for(const point of points){
    if(!point.snapEligible)continue;
    const gap=Math.abs(point.xPx-startPx);
    if(gap<distance||gap===distance&&(!best||(handoffPointPriority[point.kind]??0)>(handoffPointPriority[best.kind]??0))){
      best=point;distance=gap;
    }
  }
  return best;
}

const xiaoyuEnhancedStages = {10101001:1,10101004:2,10101005:3};
const xiaoyuHeavyForms = {
  '10101010:0':['重击','heavy',null], '10101010:1':['重击','heavy',null],
  '10101010:2':['强化重击','enhanced-heavy','强'],
  '10101042:0':['特殊重击','special-heavy','特'], '10101042:1':['强化特殊重击','enhanced-special-heavy','强特'],
};

function getCnXiaoyuDisplay(skillId, controlId, formIndex, rawName, sourceSnapshotId = CN_PUBLIC_BETA_SOURCE_ID) {
  if (skillId!==controlId) return null;
  const heavy=xiaoyuHeavyForms[`${controlId}:${formIndex}`];
  const stage=formIndex===0&&controlId>=10101001&&controlId<=10101005?controlId-10101000:
    formIndex===1?xiaoyuEnhancedStages[controlId]:null;
  if (!heavy&&!stage) return null;
  const stageCount=stage?(formIndex===1?3:5):null;
  const [variantName,variantKey,badge]=heavy??(formIndex===1?
    [`强化普攻 ${stage}/${stageCount}`,'enhanced-normal',`强${stage}`]:[`普攻 ${stage}段`,'normal',null]);
  return Object.freeze({familyName:heavy?'重击':'普攻',variantName,variantKey,stage:stage??null,stageCount,badge,rawName,
    evidence:Object.freeze({sourceSnapshotId,skillId,controlId,formIndex,
      namingSkillId:10101001,namingTextId:'43383468951864576'})});
}

function getCnChiyoDisplay(skillId, controlId, formIndex, rawName, sourceSnapshotId) {
  if (skillId !== controlId || Math.floor(controlId / 100) !== 104001) return null;
  const stage = controlId - 10400100;
  if (stage < 1 || stage > 5) return null;
  if (stage === 3) {
    if (!Number.isSafeInteger(formIndex) || formIndex < 0 || formIndex > 3) return null;
    const subStage = formIndex + 1;
    return Object.freeze({
      familyName: '普攻',
      variantName: `普攻 3段·第${subStage}击`,
      variantKey: 'normal',
      shortName: `A3-${subStage}`,
      stage: 3,
      subStage,
      stageCount: 5,
      badge: null,
      rawName,
      evidence: Object.freeze({ sourceSnapshotId, skillId, controlId, formIndex }),
    });
  }
  if (formIndex !== 0) return null;
  return Object.freeze({
    familyName: '普攻',
    variantName: `普攻 ${stage}段`,
    variantKey: 'normal',
    shortName: `A${stage}`,
    stage,
    stageCount: 5,
    badge: null,
    rawName,
    evidence: Object.freeze({ sourceSnapshotId, skillId, controlId, formIndex }),
  });
}

const RUBY_NORMAL_FORM_STAGES = Object.freeze({
  '10300201:0': Object.freeze({ stage: 1, stageCount: 3, enhanced: false }),
  '10300202:0': Object.freeze({ stage: 2, stageCount: 3, enhanced: false }),
  '10300203:0': Object.freeze({ stage: 3, stageCount: 3, enhanced: false }),
  '10300201:1': Object.freeze({ stage: 1, stageCount: 12, enhanced: true }),
  '10300201:2': Object.freeze({ stage: 2, stageCount: 12, enhanced: true }),
  '10300201:3': Object.freeze({ stage: 3, stageCount: 12, enhanced: true }),
  '10300202:1': Object.freeze({ stage: 4, stageCount: 12, enhanced: true }),
  '10300202:2': Object.freeze({ stage: 5, stageCount: 12, enhanced: true }),
  '10300202:3': Object.freeze({ stage: 6, stageCount: 12, enhanced: true }),
  '10300203:1': Object.freeze({ stage: 7, stageCount: 12, enhanced: true }),
  '10300203:2': Object.freeze({ stage: 8, stageCount: 12, enhanced: true }),
  '10300203:3': Object.freeze({ stage: 9, stageCount: 12, enhanced: true }),
  '10300204:0': Object.freeze({ stage: 10, stageCount: 12, enhanced: true }),
  '10300204:1': Object.freeze({ stage: 11, stageCount: 12, enhanced: true }),
  '10300204:2': Object.freeze({ stage: 12, stageCount: 12, enhanced: true }),
  '10300204:3': Object.freeze({ stage: 4, stageCount: 4, enhanced: false }),
});

function getCnRubyDisplay(skillId, controlId, formIndex, rawName, sourceSnapshotId) {
  if (skillId !== controlId || Math.floor(controlId / 100) !== 103002) return null;
  const spec = RUBY_NORMAL_FORM_STAGES[`${controlId}:${formIndex}`];
  if (!spec) return null;
  return Object.freeze({
    familyName: '普攻',
    variantName: `普攻 · 第${spec.stage}段`,
    timelineName: `普攻${spec.stage}`,
    variantKey: 'normal',
    shortName: `A${spec.stage}`,
    stage: spec.stage,
    stageCount: spec.stageCount,
    badge: null,
    rawName,
    evidence: Object.freeze({ sourceSnapshotId, skillId, controlId, formIndex }),
  });
}

export function getCnPlanningActionPresentation(skillId,formIndex=0,sourceAction=null,sourceSnapshotId,controlId=skillId){
  const item=isCnBossPlanningSnapshot(sourceSnapshotId)?undefined:presentation.actions[skillId];
  const merged={...sourceAction,...item};
  if(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&lookupCnStaticHandoffEntry({sourceSnapshotId,
    characterId:Math.floor(controlId/100),controlId,formIndex,actionKind:'dodge-attack'})){
    const name='闪避普攻';
    return {...merged,name,standardName:name,actionKind:'dodge-attack',display:Object.freeze({familyName:'普攻',
      variantName:name,variantKey:'dodge-attack',shortName:'闪A',stage:null,stageCount:null,badge:null,rawName:sourceAction?.name??name,
      evidence:Object.freeze({sourceSnapshotId,skillId,controlId,formIndex})})};
  }
  if(merged.actionKind==='pet-command'){
    return {...merged,name:'奇波特技',standardName:'奇波特技'};
  }
  if(merged.actionKind==='joint-attack'){
    return {...merged,name:'奇波合击',standardName:'奇波合击'};
  }
  const name=item?.name??sourceAction?.name??`动作 ${skillId}`;
  if(isCnBossPlanningSnapshot(sourceSnapshotId)&&Math.floor(skillId/100)===101010){
    const display=getCnXiaoyuDisplay(skillId,controlId,formIndex,name,sourceSnapshotId);
    return display?{...merged,name:'画扇春',display}:{...merged,name};
  }
  if(isCnBossPlanningSnapshot(sourceSnapshotId)&&Math.floor(controlId/100)===104001){
    const display=getCnChiyoDisplay(skillId,controlId,formIndex,name,sourceSnapshotId);
    if(display)return {...merged,name,standardName:'普攻',actionKind:'normal-attack',display};
  }
  if(isCnBossPlanningSnapshot(sourceSnapshotId)&&Math.floor(controlId/100)===103002){
    const display=getCnRubyDisplay(skillId,controlId,formIndex,name,sourceSnapshotId);
    if(display)return {...merged,name,standardName:'普攻',actionKind:'normal-attack',display};
  }
  if(isCnBossPlanningSnapshot(sourceSnapshotId)&&controlId===10900143&&formIndex===0){
    const display=Object.freeze({familyName:'普攻',variantName:'普攻 · 追击',variantKey:'normal-follow-up',badge:null,
      rawName:name,evidence:Object.freeze({sourceSnapshotId,controlId,formIndex})});
    return {...merged,name:'追击',standardName:'普攻',actionKind:'normal-attack',display};
  }
  if(isCnBossPlanningSnapshot(sourceSnapshotId)&&Math.floor(controlId/100)===summerHeroId){
    const stage=normalCatalogRows.get(summerHeroId)?.find(row=>row.controlId===controlId&&row.formIndex===formIndex)?.normalStage;
    const spear=controlId===summerSpearId&&[0,1,2].includes(formIndex);
    if(stage||spear){
      const familyName=stage?'普攻':'重击',brave=spear&&formIndex>0;
      const variantName=stage?`普攻 ${stage}段`:brave?'重击 · 勇毅投枪':'重击 · 突刺';
      const display=Object.freeze({familyName,variantName,variantKey:stage?'normal':brave?'brave-spear':'heavy-thrust',
        stage:stage??null,stageCount:stage?6:null,badge:brave?'勇':null,rawName:name,
        evidence:Object.freeze({sourceSnapshotId,controlId,formIndex})});
      return {...merged,name:variantName,standardName:familyName,actionKind:stage?'normal-attack':'charged-attack',display};
    }
  }
  return {...merged,name};
}

function pendingCnActionDuration(action,sourceAction,kind){
  const estimate=[sourceAction?.estimatedDurationMs,frameToMs(sourceAction?.planningDurationFrames),
    action.durationMs].find(value=>Number.isFinite(value)&&value>0);
  return estimate??(kind==='pet-command'?1200:kind==='joint-attack'?2000:CN_PLANNING_INPUT_STEP_MS);
}

function compoundDisplayCutoff(entry,action,following){
  if(!entry)return null;
  const {characterId}=entry;
  const {startMs}=action;
  const nextKind=following?.type==='switch'?'switch':following?.inputActionKind??following?.actionKind;
  const partner=characterId===199001?'actor-101003':'actor-199001';
  let cutoff=null;
  for(const [kind,transition] of Object.entries(entry.transitions)){
    const delta=transition.safeDeltaMs;
    if(transition.status!=='verified'||transition.stopsPredecessor!==true||!Number.isSafeInteger(delta)||delta<=0)continue;
    const exactSuccessor=kind===nextKind&&following.startMs===startMs+delta&&
      (kind!=='switch'||following.targetActorId===partner);
    if(exactSuccessor)return delta;
    if(kind!=='switch'&&(cutoff==null||delta<cutoff))cutoff=delta;
  }
  return cutoff;
}

function continuousCnNormalRouteGap({action,following,entry,sourceSnapshotId,batchMembers}){
  if(!following||following.type!=='skill'||action.type!=='skill'||
    cnHandoffActorId(action)!==cnHandoffActorId(following)||
    (action.inputActionKind??action.actionKind)!=='normal-attack'||
    (following.inputActionKind??following.actionKind)!=='normal-attack'||!entry)return null;
  const characterId=cnHandoffCharacterId(action);
  const route=lookupCnStaticNormalRoute(characterId,'open',0,sourceSnapshotId);
  if(!route?.steps?.length)return null;
  if(Array.isArray(batchMembers)&&batchMembers.length){
    const currentBatchIndex=batchMembers.findIndex(row=>row.id===action.id);
    const nextBatchIndex=batchMembers.findIndex(row=>row.id===following.id);
    if(currentBatchIndex>=0&&nextBatchIndex===currentBatchIndex+1){
      const routeGap=route.steps[nextBatchIndex]?.[0]-route.steps[currentBatchIndex]?.[0];
      return Number.isSafeInteger(routeGap)&&routeGap>0&&following.startMs-action.startMs===routeGap?routeGap:null;
    }
  }
  const controlOf=row=>Number(row?.mainLifecycle?.controlId??row?.presentationHint?.controlId??
    row?.controlId??row?.skillId);
  const formOf=row=>Number(row?.mainLifecycle?.formIndex??row?.presentationHint?.formIndex??row?.formIndex??0);
  const currentIndex=route.steps.findIndex(([,control,form])=>
    characterId*100+control===Number(entry.controlId)&&form===Number(entry.formIndex));
  const nextEntry=following.presentationHint?lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,
    skillId:following.inputSkillId??following.skillId,controlId:controlOf(following),formIndex:formOf(following),
    actionKind:'normal-attack'}):null;
  const nextControl=nextEntry?.controlId??controlOf(following),nextForm=nextEntry?.formIndex??formOf(following);
  const nextIndex=route.steps.findIndex(([,control,form])=>
    characterId*100+control===Number(nextControl)&&form===Number(nextForm));
  if(currentIndex<0||nextIndex!==currentIndex+1)return null;
  const routeGap=route.steps[nextIndex][0]-route.steps[currentIndex][0];
  return Number.isSafeInteger(routeGap)&&routeGap>0&&following.startMs-action.startMs===routeGap?routeGap:null;
}

function resolveCnDodgeDisplayDurationMs(entry){
  if(!entry||entry.actionKind!=='dodge')return null;
  const dodgeToDodge=entry.transitions?.dodge;
  if(dodgeToDodge?.status==='verified'&&Number.isFinite(dodgeToDodge.safeDeltaMs)&&dodgeToDodge.safeDeltaMs>0){
    return dodgeToDodge.safeDeltaMs;
  }
  return Number.isFinite(entry.naturalStopDeltaMs)&&entry.naturalStopDeltaMs>0?entry.naturalStopDeltaMs:null;
}

function applyCnOptimalDisplayCutoffs(projected,compoundTails,pendingDurations,burstParents,compoundEntries,sourceSnapshotId){
  const semantic=projected
    .filter(action=>action&&(!action.sourceTriggeredFragment||action.derivedFromActionId||action.sourceSwitchTriggerPhase==='on-enter')&&action.type!=='kiboEvent')
    .sort((a,b)=>a.startMs-b.startMs);
  const previousSkillByActor=new Set();
  for(let i=0;i<semantic.length;i+=1){
    const action=semantic[i];
    if(action.type!=='skill')continue;
    const hasPriorSkill=previousSkillByActor.has(action.actorId);
    previousSkillByActor.add(action.actorId);
    const kind=action.sourceSwitchTriggerPhase==='on-enter'?'entry':
      sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&action.presentationHint?.display?.variantKey==='dodge-attack'?'dodge-attack':
      sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&action.mainLifecycle?.controlId!=null&&
      lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:cnHandoffCharacterId(action),
        controlId:action.mainLifecycle.controlId,formIndex:action.mainLifecycle.formIndex,actionKind:'dodge-attack'})?'dodge-attack':
        (action.inputActionKind??action.actionKind);
    if(!staticHeroHandoffKinds.has(kind))continue;
    const charId=cnHandoffCharacterId(action,action.actorId);
    if(charId==null)continue;
    if(burstParents.has(action.id))continue;
    const pendingNext=action.sourceDurationMs==null?semantic.slice(i+1).find(row=>
      row.type==='skill'&&row.actorId===action.actorId&&row.startMs>action.startMs):null;
    const pendingGap=pendingNext?pendingNext.startMs-action.startMs:Infinity;
    const batchMembers=action.generationBatch?.batchId?semantic.filter(row=>
      row.generationBatch?.batchId===action.generationBatch.batchId&&row.actorId===action.actorId)
      .sort((a,b)=>a.startMs-b.startMs):null;
    if(compoundEntries.has(action.id)||charId===summerHeroId&&isSummerHeavy(action)){
      const entry=compoundEntries.get(action.id);
      const natural=entry?.naturalStopDeltaMs??(action.sourceDurationMs==null?null:action.durationMs);
      const following=entry&&semantic.slice(i+1).find(row=>row.actorId===action.actorId);
      const cutoff=compoundDisplayCutoff(entry,action,following);
      const routeGap=continuousCnNormalRouteGap({action,following,entry,sourceSnapshotId,batchMembers});
      action.optimalDisplayNaturalDurationMs=natural;
      action.optimalDisplayCutoffMs=cutoff;
      const occupancy=routeGap??cutoff??natural??pendingDurations.get(action.id);
      action.displayNaturalDurationMs=Math.min(occupancy,action.sourceDurationMs??Infinity);
      action.displayDurationMs=Math.min(action.displayNaturalDurationMs,pendingGap);
      continue;
    }
    if(action.provisionalDerived){
      const hint=action.presentationHint;
      const entry=lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:charId,skillId:hint.skillId,controlId:hint.controlId,
        formIndex:hint.formIndex,sourceContext:hint.sourceContext,actionKind:kind});
      const nextKind=pendingNext?.inputActionKind??pendingNext?.actionKind;
      const transition=entry?.transitions[nextKind];
      const bestCutoffDeltaMs=transition?.status==='verified'&&transition.stopsPredecessor===true&&
        Number.isFinite(transition.safeDeltaMs)?transition.safeDeltaMs:hint.bestCutoffDeltaMs??entry?.bestCutoffDeltaMs;
      const naturalDurationMs=hint.naturalDurationMs??entry?.naturalStopDeltaMs;
      action.optimalDisplayCutoffMs=bestCutoffDeltaMs;
      action.optimalDisplayNaturalDurationMs=naturalDurationMs;
      const routeGap=continuousCnNormalRouteGap({action,following:pendingNext,entry,sourceSnapshotId,batchMembers});
      const estimate=routeGap??bestCutoffDeltaMs??naturalDurationMs??pendingDurations.get(action.id);
      action.displayDurationMs=Math.min(estimate,pendingGap);
      action.displayNaturalDurationMs=action.displayDurationMs;
      continue;
    }
    const compound=compoundTails.has(action.id);
    const phase=compound?compoundTails.get(action.id):action;
    const phaseOffset=phase?phase.startMs-action.startMs:0;
    const entry=phase&&lookupCnStaticHandoffEntry({sourceSnapshotId,
      characterId:charId,
      skillId:Number(phase.mainLifecycle?.skillId??phase.presentationHint?.skillId??phase.skillId),
      controlId:phase.mainLifecycle?.controlId!=null?Number(phase.mainLifecycle.controlId):
        phase.presentationHint?.controlId!=null?Number(phase.presentationHint.controlId):undefined,
      formIndex:phase.mainLifecycle?.formIndex??phase.presentationHint?.formIndex??0,
      actionKind:compound?undefined:kind,
      sourceContext:phase.sourceHandoffContext,
    });
    if(!entry){
      if(compound){
        action.displayDurationMs=action.durationMs;
        action.optimalDisplayCutoffMs=null;
        action.optimalDisplayNaturalDurationMs=action.displayNaturalDurationMs??action.durationMs;
      }
      if(action.sourceDurationMs==null)action.displayDurationMs=Math.min(pendingDurations.get(action.id),pendingGap);
      continue;
    }
    let nextStopping=null;
    for(let j=i+1;j<semantic.length;j+=1){
      const candidate=semantic[j];
      if(candidate.type==='switch'){
        const fromThisHero=candidate.actorId===action.actorId||cnHandoffCharacterId(candidate,candidate.actorId)===charId;
        if(!fromThisHero)continue;
        const target=candidate.targetActorId??`actor-${candidate.targetCharacterId}`;
        const partner=charId===199001?'actor-101003':'actor-199001';
        const swTrans=target===partner?entry.transitions?.switch:null;
        if(swTrans?.status!=='verified'||swTrans.stopsPredecessor!==true)continue;
        nextStopping={action:candidate,transition:swTrans};
        break;
      }
      if(candidate.type==='skill'&&candidate.actorId===action.actorId){
        const nextKind=candidate.inputActionKind??candidate.actionKind;
        nextStopping={action:candidate,transition:entry.transitions?.[nextKind]??null};
        break;
      }
    }
    const isLiveDodge=sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID&&kind==='dodge';
    const dodgeNominalMs=isLiveDodge?resolveCnDodgeDisplayDurationMs(entry):null;
    const nextActionGapMs=nextStopping?.action?.startMs>action.startMs
      ?nextStopping.action.startMs-action.startMs:Infinity;
    const dodgeEarlyInterrupted=isLiveDodge&&dodgeNominalMs!=null&&nextStopping?.action&&
      (nextStopping.action.inputActionKind??nextStopping.action.actionKind)!=='dodge'&&
      nextActionGapMs<dodgeNominalMs;
    const phaseCutoff=isLiveDodge&&dodgeNominalMs!=null
      ?(dodgeEarlyInterrupted
        ?(action.sourceDurationMs!=null?Math.min(action.durationMs,dodgeNominalMs):Math.min(nextActionGapMs,dodgeNominalMs))
        :dodgeNominalMs)
      :(action.mainLifecycle&&nextStopping?.transition?.status==='verified'&&
        Number.isFinite(nextStopping.transition.safeDeltaMs)&&
        nextStopping.transition.stopsPredecessor!==false
        ?nextStopping.transition.safeDeltaMs
        :(entry.bestCutoffDeltaMs??null));
    const cutoffDeltaMs=phaseCutoff==null?null:phaseOffset+phaseCutoff;
    const routeGap=continuousCnNormalRouteGap({action,following:nextStopping?.action,entry,sourceSnapshotId,batchMembers});
    const displayCutoffDeltaMs=routeGap??cutoffDeltaMs;
    const naturalDuration=entry.naturalStopDeltaMs==null?null:phaseOffset+entry.naturalStopDeltaMs;
    const fullNaturalDurationMs=action.displayNaturalDurationMs??naturalDuration??
      (action.sourceDurationMs!=null?action.sourceDurationMs:null);
    action.optimalDisplayCutoffMs=cutoffDeltaMs;
    action.optimalDisplayNaturalDurationMs=fullNaturalDurationMs;
    if(action.sourceDurationMs!=null){
      action.displayDurationMs=displayCutoffDeltaMs!=null?Math.min(action.durationMs,displayCutoffDeltaMs):action.durationMs;
      if(displayCutoffDeltaMs!=null){
        action.displayNaturalDurationMs=fullNaturalDurationMs!=null?Math.min(fullNaturalDurationMs,displayCutoffDeltaMs):displayCutoffDeltaMs;
      }
    }else{
      // A1's short cutoff assumes that the input resolved to the opening
      // form. Until a pending Xiaoyu tap is bound to a form by a combo or
      // receipt, use its natural occupancy as the conservative estimate.
      const pendingCutoff=charId===101010&&kind==='normal-attack'&&hasPriorSkill?null:displayCutoffDeltaMs;
      const pendingBase=pendingCutoff??entry.naturalStopDeltaMs??pendingDurations.get(action.id);
      if(pendingBase!=null){
        const stoppingGap=nextStopping?.action.startMs>action.startMs?nextStopping.action.startMs-action.startMs:Infinity;
        action.displayDurationMs=Math.min(pendingBase,pendingGap,stoppingGap);
        action.displayNaturalDurationMs=pendingBase;
      }
    }
  }
}

function findEditedCnChargeInputs(actions,report,outputs,currentReport,sourceSnapshotId){
  const edited=new Set();
  if(!report)return edited;
  const receipts=new Map();
  for(const receipt of report.chargingInputs??[]){
    const id=receipt.semanticActionId??receipt.actionId;
    // Even an ignored or interrupted release records the requested duration.
    if(id!=null)receipts.set(id,receipts.has(id)?null:receipt);
  }
  for(const action of actions){
    if(!outputs.has(action.id)||action.sourceTriggeredFragment||action.derivedReadonly)continue;
    const characterId=cnHandoffCharacterId(action),skillId=action.inputSkillId??action.skillId;
    if(lookupCnStaticHandoffEntry({sourceSnapshotId,characterId,skillId,actionKind:'charged-attack'})?.inputSkillId!==skillId)continue;
    const receipt=receipts.get(action.id);
    if(receipts.has(action.id)){
      if(!receipt||receipt.actorId!==cnHandoffActorId(action)||
        (receipt.durationMs??null)!==(action.chargeDurationMs??null))edited.add(action.id);
    }else if(!currentReport&&hasCnStaticCompoundSkillInput(characterId,skillId,sourceSnapshotId)){
      edited.add(action.id);
    }
  }
  return edited;
}

// This is a display projection of the core's completed lifecycle, never a
// duration formula or a mutation of the semantic input saved in the project.
export function projectCnPlanningTimeline({planning,actions=[],report:providedReport=null,current=false,reportContextKey,contextKey,
  actionIssues=[],optimalDisplayCutoff=true,prefixKey,stanceWindows=providedReport?.stanceWindows,
  baseline,baselinesByCharacter,teamSlots,initialActorId,petDeployments}={}){
  const source=resolveCnPlanningSource(planning);
  const sourceSnapshotId=source.catalog?.sourceSnapshotId;
  const report=providedReport?.identity?.sourceSnapshotId&&providedReport.identity.sourceSnapshotId!==sourceSnapshotId?null:providedReport;
  if(!report&&stanceWindows===providedReport?.stanceWindows)stanceWindows=undefined;
  const currentHandoffReport=matchesCurrentHandoffReport(report,current,reportContextKey,contextKey,sourceSnapshotId);
  const automaticHoldReceipts=currentHandoffReport?indexCnAutomaticHoldReceipts(report.chargingInputs):null;
  const explicitHoldReceipts=new Map(currentHandoffReport?(report.chargingInputs??[])
    .filter(row=>row.mode==='explicit-duration'&&row.status==='source-release-resolved')
    .map(row=>[row.semanticActionId??row.actionId,row]):[]);
  const outputs=new Map((report?.actions??[]).map(action=>[action.id,action]));
  const lives=new Map((report?.mainSkillLifecycles??[]).map(life=>[life.actionId,life]));
  const displayFacts=new Map((report?.displayFacts??[]).map(fact=>[fact.actionId,fact]));
  const completions=new Map((report?.actionCompletions??[]).map(fact=>[fact.actionId,fact]));
  const sourceContexts=new Map((report?.sourceHandoffContexts??[]).map(row=>[row.actionId,row]));
  const useStaticCatalog=isCnBossPlanningSnapshot(sourceSnapshotId);
  const editedChargeInputs=useStaticCatalog?
    findEditedCnChargeInputs(actions,report,outputs,currentHandoffReport,sourceSnapshotId):new Set();
  const hints=useStaticCatalog
    ?projectCnPlanningHints(actions.slice().sort((a,b)=>a.startMs-b.startMs),{
      planning,report,current:current&&!editedChargeInputs.size,reportContextKey,contextKey,prefixKey,stanceWindows,
      baseline,baselinesByCharacter,teamSlots,initialActorId,petDeployments,
    }):new Map();
  const compoundTails=new Map();
  const compoundEntries=new Map();
  const pendingDurations=new Map(),burstParents=new Set();
  const burstFragments=actions.flatMap(action=>{
    if(action.actorCharacterId!==101010||action.skillId!==10101010||editedChargeInputs.has(action.id))return [];
    const output=outputs.get(action.id),life=lives.get(action.id);
    const finalId=report?.triggeredSkillGroups?.find(group=>group.actionId===action.id)?.finalActionId;
    const final=outputs.get(finalId),finalLife=lives.get(finalId);
    if(finalId!==`auto-burst-${action.id}`||!output||!final||finalLife?.controlId!==10101010||finalLife.formIndex!==2||
      life?.stoppedAtMs!==final.startMs||final.startMs<=output.startMs)return [];
    burstParents.add(action.id);
    return [{...action,id:finalId,startMs:action.startMs+final.startMs-output.startMs,generationBatch:null,
      sourceTriggeredFragment:true,sourceInputActionId:action.id,derivedFromActionId:action.id}];
  });
  const fragments=report?.triggeredSkillFragments??[];
  const switchFragments=(report?.teamSwitches?.releases??[]).filter(release=>release.triggered&&outputs.has(release.actionId)).flatMap(release=>{
    const origin=actions.find(action=>action.id===release.switchActionId);
    if(!origin)return [];
    const old=report.teamSwitches.requests.find(request=>request.id===origin.id),offset=origin.startMs-(old?.timeMs??origin.startMs);
    const exit=release.triggerPhase==='on-exit'?report.playerSwitchExits?.exits.find(exit=>exit.requestId===origin.id):null;
    const ownerLife=exit?.canSwapAtSwitch?report.mainSkillLifecycles.find(life=>life.playerSwitchStop?.requestId===origin.id):null;
    const ownerDraft=ownerLife?actions.find(action=>action.id===ownerLife.actionId):null;
    const ownerOffset=ownerDraft?ownerDraft.startMs-(outputs.get(ownerDraft.id)?.startMs??ownerDraft.startMs):0;
    const startMs=ownerLife&&Number.isFinite(exit.waitEndedAtMs)?Math.max(origin.startMs,exit.waitEndedAtMs+ownerOffset):
      (release.actualStartMs??release.timeMs)+offset;
    return [{...origin,id:release.actionId,type:'skill',actorCharacterId:release.characterId,skillId:release.skillId,
      startMs,sourceTriggeredFragment:true,sourceInputActionId:origin.id,
      sourceSwitchTriggerPhase:release.triggerPhase,generationBatch:null}];
  });
  const burstIds=new Set(burstFragments.map(fragment=>fragment.id));
  const viewActions=[...actions,...burstFragments,...switchFragments,...fragments.flatMap(fragment=>{
    if(burstIds.has(fragment.actionId)||editedChargeInputs.has(fragment.sourceInputActionId))return [];
    const origin=actions.find(action=>action.id===fragment.sourceInputActionId);
    if(!origin)return [];
    const oldOrigin=outputs.get(origin.id),offset=origin.startMs-(oldOrigin?.startMs??origin.startMs);
    return [{...origin,id:fragment.actionId,skillId:fragment.inputSkillId,generationBatch:null,
      startMs:fragment.startMs+offset,sourceTriggeredFragment:true,sourceInputActionId:origin.id}];
  })];
  const projected=viewActions.filter(action=>action.timingSource===CN_PLANNING_MODE).map(action=>{
    if(action.type==='switch'){
      const request=report?.teamSwitches?.requests.find(request=>request.id===action.id),target=source.heroes.find(hero=>hero.characterId===action.targetCharacterId);
      return {...action,actorId:request?.sourceActorId??`actor-${action.actorCharacterId}`,targetActorId:`actor-${action.targetCharacterId}`,
        name:`切人 → ${target?.name??'目标角色'}`,timelineName:'切人',shortName:'切',durationMs:0,
        timing:{source:CN_PLANNING_MODE,status:current&&request?'computed':'pending'},
        note:'切换前台；入场和退场星携由核心按实际冷却、合轴与离场状态派生'};
    }
    const chargeEdited=editedChargeInputs.has(action.id);
    const output=chargeEdited?null:outputs.get(action.id);
    const triggerGroup=chargeEdited?null:report?.triggeredSkillGroups?.find(group=>group.actionId===action.id);
    const inputLife=chargeEdited?null:lives.get(action.id);
    const life=triggerGroup&&!burstParents.has(action.id)?{...inputLife,stoppedAtMs:triggerGroup.stoppedAtMs,termination:triggerGroup.termination}:inputLife;
    const sourceHero=source.heroes?.find(hero=>hero.characterId===action.actorCharacterId);
    const sourceAction=sourceHero?.actions.find(entry=>entry.skillId===action.skillId);
    const priorInput=report?.planningAdapter?.actions?.find(item=>item.actionId===action.id);
    const hint=hints.get(action.id);
    const canDisplay=!hint&&output&&(!priorInput||priorInput.skillId===action.skillId)&&Number.isFinite(life?.stoppedAtMs)&&life.stoppedAtMs>=output.startMs;
    const durationMs=canDisplay?life.stoppedAtMs-output.startMs:0;
    const compound=canDisplay&&!burstParents.has(action.id)&&triggerGroup?.finalActionId&&triggerGroup.finalActionId!==action.id;
    const tail=compound&&planningCompoundTail(triggerGroup,report,cnHandoffActorId(action),output.startMs);
    if(compound)compoundTails.set(action.id,tail?{...tail,startMs:action.startMs+tail.startMs-output.startMs}:null);
    const publicInput=!action.sourceTriggeredFragment&&useStaticCatalog;
    const summerHeavy=publicInput&&isSummerHeavy(action);
    const chargeCurrent=currentHandoffReport&&!chargeEdited;
    const summerEntry=summerHeavy?summerCompoundEntry(actions,action,chargeCurrent?report:null,
      baseline,baselinesByCharacter,chargeCurrent?tail:null,sourceSnapshotId):null;
    const setup=baselinesByCharacter?.[action.actorCharacterId]??baseline;
    const retainedCharge=compound&&sourceAction?.actionKind==='charged-attack'&&
      (reportContextKey==null||contextKey==null||reportContextKey===contextKey);
    const authored=publicInput?authoredHandoffWitness(actions,action,setup,sourceSnapshotId):null;
    const sameObservedForm=currentHandoffReport&&canDisplay&&!authored?.compound&&
      inputLife?.controlId===authored?.controlId&&inputLife?.formIndex===authored?.formIndex;
    const witnessed=!canDisplay||sameObservedForm||!currentHandoffReport&&retainedCharge?authored:null;
    const measuredEntry=summerEntry??(currentHandoffReport&&tail&&publicInput?
      observedHandoffCompoundEntry(actions,action,report,baseline,baselinesByCharacter,tail,triggerGroup,sourceSnapshotId):witnessed);
    const measuredCompound=measuredEntry?.compound;
    const chargeWitnessMissing=publicInput&&hasCnStaticCompoundSkillInput(action.actorCharacterId,action.skillId,sourceSnapshotId)&&
      (compound||chargeEdited||!canDisplay&&action.chargeDurationMs!=null)&&!measuredEntry;
    if(measuredEntry||chargeWitnessMissing)compoundEntries.set(action.id,measuredEntry);
    const burstFragment=burstIds.has(action.id);
    const tap=report?.normalInputGestures?.find(input=>input.actionId===action.id);
    const instantCounter=action.actorCharacterId===101010&&inputLife?.stoppedAtMs===output?.startMs;
    const groupFinalOutput=triggerGroup?.finalActionId&&triggerGroup.finalActionId!==action.id?outputs.get(triggerGroup.finalActionId):null;
    const groupFinalPresentation=groupFinalOutput?report?.planningAdapter?.actionPresentations?.[groupFinalOutput.skillId]:null;
    const dodgePreservedTerminal=canDisplay&&Number(output?.skillId)===action.actorCharacterId*100+15&&groupFinalOutput&&
      (groupFinalPresentation?.actionKind==='normal-attack'||sourceHero?.normalChain?.normalSkillIds?.includes(groupFinalOutput.skillId))
      ?groupFinalOutput:null;
    const terminal=(tap||instantCounter)&&triggerGroup?outputs.get(triggerGroup.finalActionId):null;
    const terminalPresentation=terminal?report?.planningAdapter?.actionPresentations?.[terminal.skillId]:null;
    const normalTerminal=terminalPresentation?.actionKind==='normal-attack'?terminal:null;
    const presentationOutput=(summerHeavy||measuredCompound?.phases)&&canDisplay&&tail?tail:dodgePreservedTerminal??normalTerminal??(instantCounter?terminal:null)??output;
    const presentationLife=presentationOutput!==output?lives.get(presentationOutput?.id):life;
    const displayedLife=(dodgePreservedTerminal||(instantCounter&&terminal))?presentationLife:life;
    const presentationSkillId=(canDisplay?presentationOutput?.skillId:null)??measuredEntry?.skillId;
    const presentationFormIndex=presentationLife?.formIndex??measuredEntry?.formIndex;
    const actualPresentation=canDisplay?report?.planningAdapter?.actionPresentations?.[presentationSkillId]:null;
    const item=getCnPlanningActionPresentation(canDisplay?presentationSkillId:hint?.skillId??measuredEntry?.skillId??action.skillId,
      canDisplay?presentationFormIndex:hint?.formIndex??measuredEntry?.formIndex??0,actualPresentation??sourceAction,
      source.catalog?.sourceSnapshotId,canDisplay?(presentationLife?.controlId??presentationSkillId):hint?.controlId??measuredEntry?.controlId??null);
    if(action.actorCharacterId===112001&&measuredCompound?.effectiveHoldDurationMs>0){
      item.standardName=`重击 · 蓄力 ${(measuredCompound.effectiveHoldDurationMs/1000).toFixed(2)} 秒`;
      item.name=sourceAction?.name??'重击';
    }
    if(action.sourceSwitchTriggerPhase){
      item.standardName=action.sourceSwitchTriggerPhase==='on-enter'?'入场星携':'退场星携';item.actionKind='star-carry';
    }
    if(!item.display&&!item.sourceSkillId&&sourceAction?.name)item.name=sourceAction.name;
    const group=action.generationBatch?.source==='cn-normal-input-chain'?actions.filter(a=>a.generationBatch?.batchId===action.generationBatch.batchId).sort((a,b)=>a.startMs-b.startMs):[];
    const xiaoyu=isCnBossPlanningSnapshot(source.catalog?.sourceSnapshotId)&&action.actorCharacterId===101010;
    const enhanced=canDisplay&&!xiaoyu&&presentationFormIndex===1&&[10101001,10101004,10101005].includes(presentationSkillId);
    let name=item.display?.variantName??`${enhanced?'强化':''}${item.standardName??item.name}`;
    const display=item.display;
    const sourceSequence=sourceHero?.normalChain?.sequenceBySkill?.[presentationSkillId];
    const sequence=item.display?item.display.stage:hint?.sequence??(canDisplay&&item.actionKind==='normal-attack'?(normalTerminal?sourceSequence:
      group.length?group.findIndex(a=>a.id===action.id)+1:
      sourceSequence??(output.skillId===sourceHero?.normalChain?.entrySkillId?1:null)):null);
    if(!item.display&&sequence!=null&&!action.sourceTriggeredFragment)name+=` · 第${sequence}段`;
    if(action.sourceTriggeredFragment&&!action.sourceSwitchTriggerPhase&&!burstFragment)name+=` · 追击`;
    const timingStatus=canDisplay?(current?'computed':'stale'):'pending';
    const sourceHandoffContext=canDisplay&&(inputLife?.controlId===10100343?
      openingHanHandoffContext(action,inputLife,report,actions,
        baselinesByCharacter?.[action.actorCharacterId]?.grade??baseline?.grade??0,currentHandoffReport):sourceContexts.get(action.id));
    const pendingDuration=Math.max(pendingCnActionDuration(action,sourceAction,item.actionKind),CN_PLANNING_INPUT_STEP_MS);
    if(!canDisplay)pendingDurations.set(action.id,pendingDuration);
    const displayFact=displayFacts.get(action.id);
    const completion=canDisplay?completions.get(action.id):null;
    const status=completion?.status==='damage-interrupted'&&!(completion.confirmedMissingCount>0)?'unverified':
      completion?.status??(life?.termination==='configured-frame-count'?'natural-end':'unverified');
    const controlEnded=status==='complete-follow-through'&&completion?.completionKind==='source-control-ended';
    const completionLabel=controlEnded?'控制结束':status==='charging-cancelled'?'蓄力取消':completion?.pendingReason==='summoned-combat-unimplemented'?'召唤战斗待接入':
      completion?.pendingReason==='bullet-emission-unimplemented'?'弹体发射待接入':
      completion?.pendingReason==='damage-outside-observation-window'?'观察窗外仍有伤害':
      completion?.pendingReason==='bullet-firing-observation-incomplete'?'观察窗口内未发完':status==='natural-end'?'自然结束':status==='complete-follow-through'?
      (item.actionKind==='normal-attack'?'连段衔接 · 伤害完整':'完整出伤后衔接'):
      status==='damage-interrupted'&&completion?.confirmedMissingCount>0?`打断 · 少${completion.confirmedMissingCount}次伤害`:'衔接结果待确认';
    const holdReceipt=automaticHoldReceipts?.get(action.id);
    // Summer's native full-charge transition enters the spear immediately from this input's charging body.
    const fullChargeTailMs=summerHeavy&&inputLife?.controlId===summerHeavyId&&inputLife?.formIndex===0&&
      tail?.mainLifecycle?.controlId===summerSpearId&&[0,1,2].includes(tail.mainLifecycle.formIndex)&&
      inputLife.stoppedAtMs===tail.startMs&&tail.mainLifecycle.startedAtMs===tail.startMs?tail.startMs:null;
    const automaticHold=holdReceipt&&sourceAction?.actionKind==='charged-attack'&&!action.sourceTriggeredFragment?
      projectCnAutomaticHoldEvidence({action,output,priorInput,actorId:cnHandoffActorId(action),
        observationEndMs:report.observationEndMs,receipt:holdReceipt,fullChargeTailMs}):null;
    const explicitHold=explicitHoldReceipts.get(action.id);
    const matchedRelease=explicitHold?.actorId===cnHandoffActorId(action)&&explicitHold.durationMs===action.chargeDurationMs&&
      Number.isSafeInteger(explicitHold.durationMs)&&explicitHold.durationMs>0&&output?.startMs===action.startMs&&
      explicitHold.inputTimeMs===action.startMs+explicitHold.durationMs&&explicitHold.inputTimeMs<=report.observationEndMs;
    const witnessedBodyRelease=holdReceipt?.status==='source-hold-body'&&action.chargeDurationMs==null&&
      holdReceipt.actorId===cnHandoffActorId(action)&&measuredCompound?.effectiveHoldDurationMs>0&&
      output?.startMs===action.startMs&&Number.isSafeInteger(tail?.startMs)&&holdReceipt.stoppedAtMs===tail.startMs&&
      inputLife?.stoppedAtMs===tail.startMs&&tail.startMs-action.startMs===measuredCompound.effectiveHoldDurationMs;
    const staticHold=timingStatus!=='stale'?measuredCompound?.effectiveHoldDurationMs:null;
    const holdDuration=matchedRelease?explicitHold.durationMs:witnessedBodyRelease?holdReceipt.stoppedAtMs-action.startMs:staticHold??null;
    const hold=automaticHold??(holdDuration!=null?{effectiveHoldDurationMs:holdDuration,effectiveHoldEvidence:{
      inputActionId:action.id,actorId:cnHandoffActorId(action),inputSkillId:action.skillId,inputStartMs:action.startMs,
      source:matchedRelease||witnessedBodyRelease?'source-release':'static-verified-release',
    }}:{effectiveHoldDurationMs:null});
    return {id:action.id,type:'skill',actorId:`actor-${action.actorCharacterId}`,skillId:canDisplay?(summerHeavy&&tail?tail.skillId:dodgePreservedTerminal?dodgePreservedTerminal.skillId:instantCounter&&terminal?terminal.skillId:output.skillId):hint?.skillId??measuredEntry?.skillId??action.skillId,
      ...(sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID?{sourceSnapshotId}:{}),
      ...(dodgePreservedTerminal?{dodgePreservedContinuation:true}:{}),
      inputSkillId:action.skillId,name,flavorName:item.name??sourceAction?.name,actionKind:item.actionKind,icon:item.icon,
      ...(display?{display}:{}),
      inputActionKind:sourceAction?.actionKind,
      ...(hint?{provisionalDerived:true,presentationHint:hint}:{}),
      ...(measuredCompound?{compoundHandoff:measuredCompound}:summerHeavy||chargeWitnessMissing?{handoffVerification:'unverified-derived-handoff'}:{}),
      ...(sourceHandoffContext?{sourceHandoffContext}:{}),
      ...(action.normalInputMode!=null?{normalInputMode:action.normalInputMode}:{}),
      ...(action.chargeDurationMs != null ? { chargeDurationMs: action.chargeDurationMs } : {}),
      ...(sourceAction?.actionKind==='charged-attack'?hold:{}),
      timelineName:action.sourceSwitchTriggerPhase?item.standardName:action.sourceTriggeredFragment&&!burstFragment?`${item.display?.variantName??item.standardName??item.name}追击`:
        display?.timelineName??display?.variantName??(sequence!=null?`${enhanced?'强化':''}普攻${sequence}`:item.standardName??item.name),
      shortName:action.sourceSwitchTriggerPhase?(action.sourceSwitchTriggerPhase==='on-enter'?'入':'退'):action.sourceTriggeredFragment&&!burstFragment?'追':display?.shortName??`${ACTION_SHORT_NAMES[item.actionKind]??item.standardName??item.name}${sequence??''}`,
      sourceTriggeredFragment:action.sourceTriggeredFragment===true,sourceInputActionId:action.sourceInputActionId??null,
      ...(burstFragment?{derivedFromActionId:action.sourceInputActionId}:{}),
      sourceSwitchTriggerPhase:action.sourceSwitchTriggerPhase??null,
      completion:{...completion,status,label:completionLabel,detail:controlEnded?'该输入不直接造成伤害，已按后续输入结束':completion?.outsideObservationHitCount?
        `${completion.outsideObservationHitCount}次预览命中在${completion.observationEndMs/1000}秒观察窗之后`:
        completion?.tailContinues?'已生成的尾段继续结算':null},
      generationBatch:action.generationBatch,
      startMs:action.startMs,durationMs,sourceDurationMs:canDisplay?durationMs:null,
      ...(!canDisplay?{displayDurationMs:pendingDuration}:burstParents.has(action.id)?{displayDurationMs:durationMs}:{}),
      displayNaturalDurationMs:canDisplay&&displayFact?.skillId===output.skillId&&displayFact?.formIndex===life.formIndex?
        displayFact.naturalDurationMs:canDisplay&&life.termination==='configured-frame-count'?durationMs:null,
      timing:{source:action.timingSource,sourceIdentity:action.timingSourceIdentity,needsTimingData:timingStatus!=='computed',status:timingStatus},
      mainLifecycle:canDisplay?{termination:life.termination,configuredFrameCount:displayedLife?.configuredFrameCount??life.configuredFrameCount,
        formIndex:displayedLife?.formIndex??life.formIndex,controlId:displayedLife?.controlId??life.controlId??null}:null,
      note:burstFragment?'满缘结值自动派生的强化重击；只读并随来源重击联动，不单独保存':action.sourceSwitchTriggerPhase?'切人自动派生星携；只读并随来源切人重新计算，不单独保存':action.sourceTriggeredFragment?'自动追击片段；点击选择来源输入，随来源移动，不单独保存':timingStatus==='computed'?(report?.planningAdapter?.genericCharacter?'该角色接入中的参考占轴，完整机制尚未验收':'本次核心主技能占轴；独立尾段另行结算'):timingStatus==='stale'?'上次计算占轴，当前编辑待重算':'等待核心计算实际占轴',
    };
  });
  if(useStaticCatalog){
    projectCnPetActionLanes(projected,outputs,report,current);
    if(optimalDisplayCutoff!==false)applyCnOptimalDisplayCutoffs(projected,compoundTails,pendingDurations,burstParents,compoundEntries,sourceSnapshotId);
  }
  if (actionIssues.length) {
    const byId = new Map(projected.map(action => [action.id, action]));
    for (const { actionId, reason, message } of actionIssues) {
      const action = byId.get(actionId);
      if (!action) continue;
      action.timingWarning = [action.timingWarning, message].filter(Boolean).join('；');
      action.timingWarningReason = [action.timingWarningReason, reason].filter(Boolean).join('；');
    }
  }
  return projected.sort((a,b)=>a.startMs-b.startMs);
}

function projectCnPetActionLanes(actions,outputs,report,current){
  const receipts=report?.nativePets?.receipts??[];
  const starts=receipts.filter(row=>row.kind==='native-pet-skill-start');
  const stops=new Map((report?.nativePets?.stops??[]).map(row=>[row.nativePetCastId,row]));
  const commandReceipts=new Map(receipts.filter(row=>row.kind==='native-pet-command-receipt').map(row=>[row.id,row]));
  const signatures=new Map(starts.filter(row=>row.slot===206).map(row=>[row.nativePetCommandId,row]));
  const preparations=new Map(starts.filter(row=>row.slot===205).map(row=>[row.nativePetCommandId,row]));
  const jointCasts=new Map(starts.filter(row=>row.slot===CN_PET_JOINT_STRIKE_SLOT).map(row=>[row.heroSourceActionId,row]));
  const jointRequests=new Map((report?.postCounterInputs??[]).filter(row=>row.jointStrike).map(row=>[row.actionId,row.jointStrike]));
  const byId=new Map(actions.map(action=>[action.id,action]));
  const derived=[];

  function applyPetTiming(action,cast,occupiedAtMs){
    const stop=stops.get(cast?.nativePetCastId),stoppedAtMs=stop?.timeMs;
    const endMs=stoppedAtMs??report?.observationEndMs;
    const known=Number.isFinite(occupiedAtMs)&&Number.isFinite(endMs)&&endMs>=occupiedAtMs;
    action.durationMs=known?endMs-occupiedAtMs:0;
    action.sourceDurationMs=known?action.durationMs:null;
    if(known)delete action.displayDurationMs;
    action.displayNaturalDurationMs=null;
    const status=known?(current?'computed':'stale'):'pending';
    action.timing={...action.timing,status,needsTimingData:status!=='computed'};
    action.completion=stop?.termination==='element-skill-trigger'?{status:'element-skill-trigger',label:'派生衔接'}:
      {status:known&&stoppedAtMs!=null?'natural-end':'unverified',label:known&&stoppedAtMs==null?'观察窗内仍在施技':''};
  }

  for(const action of actions){
    if(action.actionKind==='pet-command'){
      const receipt=commandReceipts.get(action.id);
      const cast=signatures.get(action.id)??preparations.get(action.id);
      Object.assign(action,{type:'kiboEvent',name:'奇波特技',timelineName:'奇波特技',shortName:commands['kibo-skill'].keyLabel,
        note:'奇波特技占轴包含闪现准备与特技施放。'});
      if(current&&receipt?.admitted===false){
        action.timingWarningReason=CN_PET_COMMAND_REJECTION_TEXT[receipt.reason]??receipt.reason;
        action.timingWarning=`奇波特技 ${action.id}：${action.timingWarningReason}`;
        action.note=action.timingWarning;
      }
      applyPetTiming(action,cast,cast?receipt?.timeMs??cast.timeMs:null);
    }else if(action.actionKind==='joint-attack'){
      const request=jointRequests.get(action.id);
      const cast=jointCasts.get(action.id);
      const preparationMs=request?request.castAtMs-request.timeMs:0;
      if(action.sourceDurationMs!=null){
        action.durationMs+=preparationMs;
        action.sourceDurationMs+=preparationMs;
        if(action.displayNaturalDurationMs!=null)action.displayNaturalDurationMs+=preparationMs;
      }
      const companion={...action,id:`pet-joint:${action.id}`,type:'kiboEvent',
        sourceTriggeredFragment:true,sourceInputActionId:action.id,pairedJointAttack:true,
        note:'同一次星结合击，与角色轴联动。'};
      applyPetTiming(companion,cast,cast?request?.timeMs??cast.timeMs:null);
      derived.push(companion);
    }
  }

  for(const cast of starts.filter(row=>row.nativePetResponseId)){
    const origin=byId.get(cast.heroSourceActionId);
    const input=outputs.get(cast.heroSourceActionId);
    if(!cast.nativePetAi&&(!origin||!input))continue;
    const name=cast.nativePetAi?'奇波普攻':'自动跟招';
    const response={id:cast.nativePetCastId,type:'kiboEvent',actorId:cast.actorId,skillId:cast.skillId,
      actionKind:'pet-response',name,timelineName:name,shortName:cast.nativePetAi?'普':'跟',
      startMs:cast.nativePetAi?cast.timeMs:cast.timeMs+origin.startMs-input.startMs,sourceTriggeredFragment:true,
      sourceInputActionId:origin?.sourceInputActionId??origin?.id??null,timing:{source:CN_PLANNING_MODE},
      note:cast.nativePetAi?'搭档按固定目标参考自主施放。':'由角色动作触发，随来源输入重新计算。'};
    applyPetTiming(response,cast,cast.timeMs);
    if(stops.has(cast.nativePetCastId))response.completion={};
    derived.push(response);
  }
  const inputByCast=new Map();
  for(const cast of starts){
    const trigger=cast.nativePetSkillTrigger;
    const originInput=trigger?inputByCast.get(trigger.originCastId):
      byId.get(cast.nativePetCommandId)??byId.get(commandReceipts.get(cast.nativePetCommandId)?.heroActionId)??byId.get(cast.heroSourceActionId);
    if(originInput)inputByCast.set(cast.nativePetCastId,originInput);
    if(!trigger)continue;
    const name='奇波派生技';
    const sourceInputActionId=originInput?.sourceInputActionId??originInput?.id??null,input=outputs.get(sourceInputActionId);
    const fragment={id:cast.nativePetCastId,type:'kiboEvent',actorId:cast.actorId,skillId:cast.skillId,
      actionKind:'pet-triggered-cast',name,timelineName:name,shortName:'派',startMs:input?cast.timeMs+originInput.startMs-input.startMs:cast.timeMs,
      sourceTriggeredFragment:true,sourceInputActionId,
      timing:{source:CN_PLANNING_MODE},note:'按来源元素条件自动施放。'};
    applyPetTiming(fragment,cast,cast.timeMs);derived.push(fragment);
  }
  actions.push(...derived);
}

export {
  buildCnStaticHandoffGuide,
  lookupCnStaticActionBestCutoffMs,
  lookupCnStaticHandoffEntry,
} from './cnStaticHandoffCatalog';
