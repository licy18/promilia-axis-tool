import presentation from '../data/cnPlanningActionPresentation.json';
import { AZPR_PC_DEFAULT_INPUT_PROFILE } from './azprInputCommandProfile';
import { resolveCnPlanningSource, CN_PLANNING_MODE } from './cnPlanningDraft';
import legacySwitchSource from '../data/cnPlayerSwitchSource.json';
import {getCnPlayerSwitchSource} from '../simulation/mechanics/cnPlayerSwitchState';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';
import {CN_PET_COMMAND_REJECTION_TEXT,CN_PET_JOINT_STRIKE_SLOT} from './cnPetPlanning';
import {cnHandoffNextActionKey,indexCnHandoffGuides} from '../simulation/projection/cnHandoffGuides';
import {
  buildCnStaticHandoffGuide,
  lookupCnStaticActionBestCutoffMs,
  lookupCnStaticHandoffEntry,
  lookupCnStaticDerivationWindow,
} from './cnStaticHandoffCatalog';

export const CN_PLANNING_INPUT_STEP_MS=20;
const { commands } = AZPR_PC_DEFAULT_INPUT_PROFILE;
const ACTION_SHORT_NAMES = {
  'normal-attack': 'A', 'charged-attack': 'H', 'star-skill': commands['star-skill'].keyLabel,
  ultimate: commands.ultimate.keyLabel, 'pet-command': commands['kibo-skill'].keyLabel,
  'pet-summon': commands['kibo-summon'].keyLabel, 'pet-recall': commands['kibo-summon'].keyLabel,
  'joint-attack': commands['star-combo'].keyLabel, 'star-combo': commands['star-combo'].keyLabel,
  entry: '入', dodge: '闪', 'dodge-attack': '闪A', 'plunging-attack': 'D',
};
export const snapCnPlanningInputMs=value=>Math.round(Number(value)/CN_PLANNING_INPUT_STEP_MS)*CN_PLANNING_INPUT_STEP_MS;
export function resolveCnPlanningMovedStarts(actions,offsetMs,{exact=false}={}){
  if(!Number.isFinite(offsetMs)||actions.some(action=>!Number.isFinite(action.startMs)||action.startMs+offsetMs<0))return null;
  return actions.map(action=>({id:action.id,startMs:exact?action.startMs+offsetMs:snapCnPlanningInputMs(action.startMs+offsetMs)}));
}
// Keep the existing numeric entry points available to callers which do not
// yet consume handoff evidence.
function suggestCnPlanningAppendFallback({actions=[],projectedActions=[],skillId,type='skill',actorId,cooldownMs=null,cooldownReadiness=[]}={}){
  if(!actions.length)return 0;
  const projectedIds=new Set(projectedActions.map(action=>action.id));
  const onLane=projectedActions.filter(action=>type==='kiboEvent'?
    action.type==='kiboEvent'&&action.actorId===actorId:action.type!=='kiboEvent');
  const lastEnd=Math.max(-CN_PLANNING_INPUT_STEP_MS,...onLane.map(action=>action.startMs+action.durationMs),
    ...actions.filter(action=>!projectedIds.has(action.id)).map(action=>action.startMs));
  return snapCnPlanningInputMs(Math.max(lastEnd+CN_PLANNING_INPUT_STEP_MS,cnHandoffReadyAt({
    actions,skillId,actorId,cooldownMs,cooldownReadiness,
  })));
}

function cnHandoffReadyAt({actions=[],skillId,actorId,petInstanceId,cooldownMs,cooldownReadiness=[]}){
  const same=actions.filter(action=>skillId!=null&&action.skillId===skillId&&(!actorId||!cnHandoffActorId(action)||cnHandoffActorId(action)===actorId));
  const cooldownEnd=same.length&&Number.isFinite(cooldownMs)?Math.max(...same.map(action=>action.startMs))+cooldownMs:0;
  const ready=cooldownReadiness.find(row=>(petInstanceId!=null?row.petInstanceId===petInstanceId:
    skillId!=null&&row.inputSkillId===skillId&&row.petInstanceId==null)&&(!actorId||row.actorId==null||row.actorId===actorId));
  return Math.max(cooldownEnd,Number.isFinite(ready?.nextReadyAtMs)?ready.nextReadyAtMs:0);
}

function cnHandoffActorId(action){
  return action.actorId??(action.actorCharacterId!=null?`actor-${action.actorCharacterId}`:null);
}

const handoffInputTypes={'normal-attack':1,'charged-attack':2,'star-skill':3,ultimate:4};
const nonSignaturePetActions=new Set(['pet-summon','pet-recall','joint-attack','star-combo']);
const staticHeroHandoffKinds=new Set(['normal-attack','charged-attack','star-skill','ultimate']);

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
  if(guide.status==='blocked')return 3;
  if(guide.status==='candidate'&&Number.isFinite(guide.safe?.inputAtMs))return 2.5;
  if(guide.status==='candidate')return 2;
  return 1;
}

function planningHandoffForm(action, report) {
  const output=report?.actions?.find(item=>item.id===action.id);
  const prior=report?.planningAdapter?.actions?.find(item=>item.actionId===action.id);
  const matches=output&&output.startMs===action.startMs&&(!prior||prior.skillId===(action.inputSkillId??action.skillId));
  const life=(matches?report?.mainSkillLifecycles?.find(item=>item.actionId===action.id):null)??action.mainLifecycle;
  const provisional=action.provisionalDerived===true?action.presentationHint:null;
  const form=life??provisional;
  return {
    skillId:Number(matches?output.skillId:provisional?.skillId??action.skillId),
    controlId:form?.controlId,formIndex:form?.formIndex??0,
    actionKind:action.inputActionKind??action.actionKind,
    sourceContext:matches?report?.sourceHandoffContexts?.find(row=>row.actionId===action.id):action.sourceHandoffContext,
    proved:form!=null,
  };
}

function derivedHandoffCandidate(selector,life){
  const {characterId,startedAtMs,actorId,actionId,controlId,formIndex,next,prefixKey,observationMs}=selector;
  const natural=life?.sourceConfiguredStopReached||life?.termination==='configured-frame-count'?life.stoppedAtMs:null;
  return Object.freeze({source:'static-catalog',sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID,prefixKey,
    characterId,actorId,actionId,executingActionId:actionId,controlId:controlId??null,formIndex:formIndex??null,
    next:Object.freeze(next),nextActionKey:cnHandoffNextActionKey(next),anchorMs:null,
    naturalStopMs:Number.isFinite(natural)&&natural>=startedAtMs&&natural<=observationMs?natural:null,
    earliest:null,sustained:null,safe:null,status:'candidate',reason:'unverified-derived-handoff',
    reasons:Object.freeze(['unverified-derived-handoff']),missingHitKeys:Object.freeze([]),tailContinues:null,
    skipVerification:true});
}

function selectStaticCooldownReadiness({actions=[],report=null,cooldownReadiness,actorId,nextSkillId,nextInputType,predecessorStartMs,cooldownMs}){
  const raw=Array.isArray(cooldownReadiness)?cooldownReadiness:(report?.cooldownReadiness??[]);
  const hasPriorCast=nextSkillId!=null&&actions.some(action=>
    !action.sourceTriggeredFragment&&!action.derivedReadonly&&!action.nativePetAi&&
    (action.type==='skill'||action.type==null)&&
    cnHandoffActorId(action)===actorId&&
    Number(action.inputSkillId??action.skillId)===Number(nextSkillId)
  );
  const mods=report?.effects?.cooldownModifications??[];
  const hasMod=nextSkillId!=null&&mods.some(mod=>
    (!mod.actorId||mod.actorId===actorId)&&
    (mod.skillId==null||Number(mod.skillId)===Number(nextSkillId))
  );
  const filtered=raw.filter(row=>{
    if(!row||typeof row.ready!=='boolean')return false;
    if(row.actorId!==actorId)return true;
    const matchesTarget=nextSkillId!=null&&[row.inputSkillId,row.skillId].includes(nextSkillId)||
      row.inputSkillId==null&&row.skillId==null&&row.slot===nextInputType;
    if(!matchesTarget)return true;
    const isIdleRecoveredSnapshot=row.ready===true&&
      row.initialReference==='idle-recovered'&&
      row.remainingRawQ16==='0'&&
      row.mode==='default'&&
      row.fromMs===row.nextReadyAtMs;
    if(isIdleRecoveredSnapshot&&!hasPriorCast&&!hasMod)return false;
    return true;
  });
  const hasMatchingRow=filtered.some(row=>row.actorId===actorId&&
    (nextSkillId!=null&&[row.inputSkillId,row.skillId].includes(nextSkillId)||
      row.inputSkillId==null&&row.skillId==null&&row.slot===nextInputType));
  if(!hasMatchingRow&&hasPriorCast&&Number.isFinite(cooldownMs)&&cooldownMs>0&&nextSkillId!=null){
    const lastCastMs=Math.max(...actions
      .filter(action=>!action.sourceTriggeredFragment&&!action.derivedReadonly&&!action.nativePetAi&&
        (action.type==='skill'||action.type==null)&&cnHandoffActorId(action)===actorId&&
        Number(action.inputSkillId??action.skillId)===Number(nextSkillId))
      .map(action=>Number(action.startMs)||0));
    const expectedReadyAt=lastCastMs+cooldownMs;
    if(expectedReadyAt>predecessorStartMs){
      filtered.push({actorId,inputSkillId:nextSkillId,skillId:nextSkillId,slot:nextInputType,ready:false,nextReadyAtMs:expectedReadyAt});
    }
  }
  return filtered;
}

export function resolveCnStaticHandoffGuide(options={}){
  const {actions=[],report=null,baseline=null,sourceSnapshotId,handoffQuery,prefixKey='static-catalog',
    skillId,type,actionKind,inputType=handoffInputTypes[actionKind],targetCharacterId,
    anchorMs,beforeMs,cooldownReadiness,cooldownMs,observationMs=Infinity,gesture}=options;
  if(sourceSnapshotId&&sourceSnapshotId!==CN_PUBLIC_BETA_SOURCE_ID)return null;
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
    predecessor=semantic.find(action=>action.id===handoffQuery.actionId)??null;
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
  }
  if(!predecessor||predecessor.type==='switch'||predecessor.type==='kiboEvent')return null;
  const characterId=cnHandoffCharacterId(predecessor,actorId);
  if(characterId==null)return null;
  const resolvedActorId=actorId??`actor-${characterId}`;
  const startedAtMs=Number(predecessor.startMs);
  if(!Number.isSafeInteger(startedAtMs)||startedAtMs<0)return null;

  const life=report?.mainSkillLifecycles?.find(item=>item.actionId===predecessor.id)??predecessor.mainLifecycle??null;
  const form=planningHandoffForm(predecessor,report);
  form.actionKind??=lookupCnStaticHandoffEntry({characterId,skillId:Number(predecessor.inputSkillId??predecessor.skillId)})?.actionKind;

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

  const effectiveReadiness=next.inputType==='switch'?undefined:selectStaticCooldownReadiness({
    actions:semantic,report,cooldownReadiness,actorId:resolvedActorId,
    nextSkillId:next.skillId!=null?Number(next.skillId):null,
    nextInputType:Number.isInteger(next.inputType)?next.inputType:null,
    predecessorStartMs:startedAtMs,cooldownMs,
  });

  const baseSelector={
    characterId,actorId:resolvedActorId,actionId:predecessor.id,startedAtMs,
    ...form,
    next,prefixKey:prefixKey||'static-catalog',
    cooldownContext:report&&baseline?{report,baseline}:undefined,
    cooldownReadiness:effectiveReadiness,
    observationMs:Number.isFinite(observationMs)&&observationMs>0?observationMs:Infinity,
  };
  const hasPrior=semantic.some(action=>action!==predecessor&&action.startMs<startedAtMs&&
    (action.type==='skill'||action.type==null)&&cnHandoffActorId(action)===resolvedActorId);
  const unresolvedForm=!form.proved&&hasPrior&&
    (characterId===101010||form.actionKind==='normal-attack'||form.actionKind==='charged-attack');
  const derived=Boolean(form.sourceContext||form.formIndex>0||
    form.proved&&form.controlId!==Number(predecessor.inputSkillId??predecessor.skillId));
  const guide=unresolvedForm?null:buildCnStaticHandoffGuide(baseSelector);
  const nextKind=next.actionKind??Object.keys(handoffInputTypes).find(kind=>handoffInputTypes[kind]===next.inputType);
  const publicSkill=lookupCnStaticHandoffEntry({characterId,actionKind:nextKind});
  const switchCharacterId=Number(/^actor-(\d+)$/.exec(next.targetActorId??'')?.[1]);
  const legalNext=next.inputType==='switch'?switchCharacterId!==characterId&&
    lookupCnStaticHandoffEntry({characterId:switchCharacterId,actionKind:'normal-attack'})!=null:
    publicSkill!=null&&(next.skillId==null||publicSkill.inputSkillId===next.skillId)&&
    (next.inputType==null||handoffInputTypes[nextKind]===next.inputType);
  if(legalNext&&(unresolvedForm||derived)&&(!guide||guide.status==='unknown'||guide.status==='candidate'&&!guide.safe))
    return derivedHandoffCandidate(baseSelector,form.proved?life:null);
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
 */
export function resolveCnNextPresentationHint({
  actions=[],report=null,current=true,stanceWindows=report?.stanceWindows,targetStartMs,next,skillId=next?.skillId,
  actorId=next?.actorId,characterId=actorId?.startsWith('actor-')?Number(actorId.slice(6)):undefined,
  actionKind=next?.actionKind,gesture=next?.gesture??'tap',sourceSnapshotId=CN_PUBLIC_BETA_SOURCE_ID,
  prefixKey=report?.handoffGuides?.[0]?.prefixKey??null,actionId,
}={}){
  if(sourceSnapshotId!==CN_PUBLIC_BETA_SOURCE_ID||!Number.isSafeInteger(targetStartMs)||targetStartMs<0||
    targetStartMs%CN_PLANNING_INPUT_STEP_MS!==0||gesture!=='tap')return null;
  actorId??=characterId!=null?`actor-${characterId}`:null;
  const kind=actionKind??Object.keys(handoffInputTypes).find(key=>handoffInputTypes[key]===next?.inputType)??
    lookupCnStaticHandoffEntry({characterId,skillId})?.actionKind;
  if(!actorId||!characterId||!staticHeroHandoffKinds.has(kind)||
    next?.actorId!=null&&next.actorId!==actorId||next?.inputType!=null&&next.inputType!==handoffInputTypes[kind])return null;
  const origin=lookupCnStaticHandoffEntry({characterId,skillId,actionKind:kind});
  if(!origin||skillId!=null&&origin.inputSkillId!==Number(skillId))return null;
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
  const form=planningHandoffForm(predecessor,report);
  form.actionKind??=lookupCnStaticHandoffEntry({characterId,skillId:form.skillId})?.actionKind;
  const selector={characterId,...form};
  const entry=lookupCnStaticHandoffEntry(selector);
  const hasEarlierInput=actions.some(action=>action.id!==actionId&&!action.sourceTriggeredFragment&&
    !action.derivedReadonly&&(action.type==null||action.type==='skill')&&
    action.startMs<predecessor.startMs&&cnHandoffActorId(action)===actorId);
  if(!form.proved&&predecessor.skillId!==10101012&&predecessor.skillId!==10101013&&hasEarlierInput)return null;
  const matchesOutput=action=>report?.actions?.some(row=>row.id===action.id&&row.startMs===action.startMs);
  const knownStance=stanceWindows?.some(window=>window.actorId===actorId&&window.elementId===101010129&&
    window.startMs<targetStartMs&&window.endMs>targetStartMs&&
    (window.actionId==null||actions.some(action=>action.id===window.actionId&&(!report||matchesOutput(action)))));
  const stanceSource=earlierUltimate&&lookupCnStaticHandoffEntry({characterId,skillId:10101013,actionKind:'ultimate'});
  const settledUltimate=earlierUltimate&&matchesOutput(earlierUltimate)&&report?.observationEndMs>=targetStartMs;
  const hasExplicitStanceWindows=stanceWindows!=null&&stanceWindows!==report?.stanceWindows;
  const unsettledHeavy=earlierHeavy&&(!matchesOutput(earlierHeavy)||report?.observationEndMs<targetStartMs)&&
    (!earlierUltimate||earlierHeavy.startMs>earlierUltimate.startMs);
  if(characterId===101010&&!hasExplicitStanceWindows&&unsettledHeavy&&
      (earlierHeavy!==predecessor||hasEarlierInput))return null;
  const canProjectStance=!hasExplicitStanceWindows&&!settledUltimate;
  const stanceActive=knownStance||(canProjectStance&&stanceSource?.stanceWindows?.some(window=>
    earlierUltimate.startMs+window.startDeltaMs<targetStartMs&&earlierUltimate.startMs+window.endDeltaMs>targetStartMs));
  const deltaMs=targetStartMs-predecessor.startMs;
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
  return Object.freeze({skillId:targetSkillId,controlId,formIndex,display,prefixKey,
    bestCutoffDeltaMs:selected.bestCutoffDeltaMs??null,
    naturalDurationMs:selected.naturalStopDeltaMs??null,
    windowMinMs:predecessor.startMs+selected.minDeltaMs,
    windowMaxMs:predecessor.startMs+selected.maxDeltaMs,evidence:selected.evidence});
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
      naturalStopMs:liveGuide.naturalStopMs??staticGuide.naturalStopMs,safe:null,skipVerification:true});
  }
  return cnHandoffGuideQuality(staticGuide)>cnHandoffGuideQuality(liveGuide)?staticGuide:liveGuide;
}

const ceilCnHandoffTime=ms=>Math.ceil(ms/CN_PLANNING_INPUT_STEP_MS)*CN_PLANNING_INPUT_STEP_MS;

export function resolveCnPlanningAppendSuggestion(options={}){
  const {actions=[],startMs}=options;
  const anchorMs=options.handoffQuery?.anchorMs??options.anchorMs??0;
  if(startMs!=null)return cnHandoffSuggestion(startMs,'explicit');
  if(!actions.length)return cnHandoffSuggestion(0,'empty');

  const liveGuide=selectCnPlanningHandoff(options);
  const staticGuide=options.staticHandoffCatalog&&liveGuide?.status!=='blocked'&&cnHandoffGuideQuality(liveGuide)<4
    ?resolveCnStaticHandoffGuide(options):null;
  const guide=chooseCnPlanningHandoff(liveGuide,staticGuide);
  const safe=cnHandoffSafeStart(guide);
  if(safe!=null)return cnHandoffSuggestion(safe,'safe',guide);
  if(guide?.source==='static-catalog'&&guide.status==='candidate'&&
    guide.reasons?.includes('static-handoff-cooldown-aligned')&&Number.isFinite(guide.safe?.inputAtMs)){
    return cnHandoffSuggestion(guide.safe.inputAtMs,'cooldown-aligned',guide);
  }
  const readyAt=cnHandoffReadyAt({...options,actorId:guide?.next.actorId??options.actorId,
    skillId:guide?.next.skillId??options.skillId,petInstanceId:guide?.next.petInstanceId??options.petInstanceId});
  if(guide?.next.inputType==='pet'){
    const admitted=cnHandoffObservedAdmission(guide);
    // The pet admission and observed signature are separate from the
    // predecessor damage check. Do not postpone Q until the hero stops.
    if(admitted!=null)return cnHandoffSuggestion(admitted,'admission',guide);
    if(guide.status==='blocked'){
      const start=readyAt>0?ceilCnHandoffTime(Math.max(anchorMs,readyAt)):null;
      return cnHandoffSuggestion(start,'fallback',guide);
    }
  }
  if(guide?.status==='blocked')return cnHandoffSuggestion(null,'fallback',guide);
  if(Number.isFinite(guide?.naturalStopMs)){
    const natural=guide.next.inputType==='pet'&&readyAt>0?readyAt:guide.naturalStopMs;
    return cnHandoffSuggestion(ceilCnHandoffTime(Math.max(anchorMs,natural,readyAt)),'natural-stop',guide);
  }
  const fallback=suggestCnPlanningAppendFallback(options);
  const start=Math.max(ceilCnHandoffTime(Math.max(anchorMs,guide?readyAt:0)),fallback);
  const cooldownAligned=guide?.skipVerification&&readyAt>0&&start===ceilCnHandoffTime(readyAt);
  return cnHandoffSuggestion(start,cooldownAligned?'cooldown-aligned':'fallback',guide,['matching-handoff-unavailable']);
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
  if(safe!=null){
    if(guide?.source==='static-catalog'){
      const constrained=suggestCnPlanningSwitchFallback({...options,anchorMs:safe,naturalStopMs:null});
      if(constrained==null)return cnHandoffSuggestion(null,'fallback',guide);
      return cnHandoffSuggestion(Math.max(safe,constrained),'safe',guide);
    }
    return cnHandoffSuggestion(safe,'safe',guide);
  }
  if(guide?.status==='blocked')return cnHandoffSuggestion(null,'fallback',guide);
  // With no executed predecessor to compare, replay can still establish the
  // exact switch cooldown boundary. Leave damage status as reported.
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

// timeToPx uses display coordinates; the source milliseconds survive even
// when the display clock maps distinct input times to the same pixel.
export function projectCnHandoffRuler({guide,staticHints=[],timeToPx,minimumGapPx=12}={}){
  const sustainedLabel=sustainedHandoffLabels[guide?.sustained?.gesture];
  const showSafe=guide?.status==='verified'||
    guide?.source==='static-catalog'&&guide?.reasons?.includes('static-handoff-cooldown-aligned');
  const entries=[
    ['earliest','最早可断',guide?.earliest],
    ['sustained',sustainedLabel,sustainedLabel?guide.sustained:null],
    ['safe','不丢伤最佳衔接',showSafe?guide.safe:null],
  ];
  const staticVerified=guide?.source==='static-catalog'&&guide?.status==='verified';
  const points=entries.flatMap(([kind,label,point])=>{
    if(!Number.isFinite(point?.inputAtMs)||!timeToPx)return [];
    const xPx=timeToPx(point.inputAtMs);
    return Number.isFinite(xPx)?[{...point,kind,label,xPx,
      snapEligible:kind==='safe'||point.evidence==='replayed'&&Number.isFinite(point.effectiveAtMs)||
        staticVerified&&kind==='earliest'&&Number.isFinite(point.effectiveAtMs)}]:[];
  }).sort((a,b)=>a.xPx-b.xPx||a.inputAtMs-b.inputAtMs);
  const groups=[];
  for(const point of points){
    const last=groups.at(-1);
    if(last&&point.xPx-last.points.at(-1).xPx<minimumGapPx)last.points.push(point);
    else groups.push({points:[point]});
  }
  const markers=groups.map(({points})=>{
    const representative=points.find(point=>point.kind==='safe')??points[0];
    return {xPx:representative.xPx,inputAtMs:representative.inputAtMs,labels:points.map(point=>point.label),
      points:points.map(point=>({...point,deltaMs:point.inputAtMs-representative.inputAtMs}))};
  });
  const nextType=guide?.next.inputType;
  const frameHints=staticHints.filter(hint=>nextType==null||!hint.inputTypes||hint.inputTypes.includes(nextType));
  return {points,markers,frameHints,status:guide?.status??'unknown',reasons:guide?.reasons??[]};
}

export function snapCnHandoffRuler({points=[]}={},startPx,{windowPx=6,disabled=false}={}){
  if(disabled||!Number.isFinite(startPx))return null;
  let best=null,distance=windowPx;
  for(const point of points){
    if(!point.snapEligible)continue;
    const gap=Math.abs(point.xPx-startPx);
    if(gap<distance||gap===distance&&(!best||point.kind==='safe')){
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

function getCnXiaoyuDisplay(skillId, controlId, formIndex, rawName) {
  if (skillId!==controlId) return null;
  const heavy=xiaoyuHeavyForms[`${controlId}:${formIndex}`];
  const stage=formIndex===0&&controlId>=10101001&&controlId<=10101005?controlId-10101000:
    formIndex===1?xiaoyuEnhancedStages[controlId]:null;
  if (!heavy&&!stage) return null;
  const stageCount=stage?(formIndex===1?3:5):null;
  const [variantName,variantKey,badge]=heavy??(formIndex===1?
    [`强化普攻 ${stage}/${stageCount}`,'enhanced-normal',`强${stage}`]:[`普攻 ${stage}段`,'normal',null]);
  return Object.freeze({familyName:heavy?'重击':'普攻',variantName,variantKey,stage:stage??null,stageCount,badge,rawName,
    evidence:Object.freeze({sourceSnapshotId:CN_PUBLIC_BETA_SOURCE_ID,skillId,controlId,formIndex,
      namingSkillId:10101001,namingTextId:'43383468951864576'})});
}

export function getCnPlanningActionPresentation(skillId,formIndex=0,sourceAction=null,sourceSnapshotId,controlId=skillId){
  const item=sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID?undefined:presentation.actions[skillId];
  const merged={...sourceAction,...item};
  if(merged.actionKind==='pet-command'){
    return {...merged,name:'奇波特技',standardName:'奇波特技'};
  }
  if(merged.actionKind==='joint-attack'){
    return {...merged,name:'奇波合击',standardName:'奇波合击'};
  }
  const name=item?.name??sourceAction?.name??`动作 ${skillId}`;
  if(sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID&&Math.floor(skillId/100)===101010){
    const display=getCnXiaoyuDisplay(skillId,controlId,formIndex,name);
    return display?{...merged,name:'画扇春',display}:{...merged,name};
  }
  return {...merged,name:formIndex===1?`${name}（强化）`:name};
}

function applyCnOptimalDisplayCutoffs(projected){
  const semantic=projected
    .filter(action=>action&&!action.sourceTriggeredFragment&&action.type!=='kiboEvent')
    .sort((a,b)=>a.startMs-b.startMs);
  for(let i=0;i<semantic.length;i+=1){
    const action=semantic[i];
    if(action.type!=='skill')continue;
    const kind=action.inputActionKind??action.actionKind;
    if(!staticHeroHandoffKinds.has(kind))continue;
    const charId=cnHandoffCharacterId(action,action.actorId);
    if(charId==null)continue;
    if(action.provisionalDerived){
      const {bestCutoffDeltaMs,naturalDurationMs}=action.presentationHint;
      action.optimalDisplayCutoffMs=bestCutoffDeltaMs;
      action.optimalDisplayNaturalDurationMs=naturalDurationMs;
      action.displayDurationMs=bestCutoffDeltaMs??naturalDurationMs??0;
      action.displayNaturalDurationMs=action.displayDurationMs;
      continue;
    }
    if(!action.mainLifecycle&&semantic.slice(0,i).some(previous=>
      previous.type==='skill'&&previous.actorId===action.actorId&&
      (charId===101010||kind==='normal-attack'||kind==='charged-attack')))continue;
    const entry=lookupCnStaticHandoffEntry({
      characterId:charId,
      skillId:Number(action.skillId),
      controlId:action.mainLifecycle?.controlId!=null?Number(action.mainLifecycle.controlId):undefined,
      formIndex:Number.isInteger(action.mainLifecycle?.formIndex)?action.mainLifecycle.formIndex:0,
      actionKind:kind,
      sourceContext:action.sourceHandoffContext,
    });
    if(!entry)continue;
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
    const cutoffDeltaMs=nextStopping?.transition?.status==='verified'&&
      Number.isFinite(nextStopping.transition.safeDeltaMs)&&
      nextStopping.transition.stopsPredecessor!==false
      ?nextStopping.transition.safeDeltaMs
      :(entry.bestCutoffDeltaMs??null);
    const fullNaturalDurationMs=action.displayNaturalDurationMs??entry.naturalStopDeltaMs??
      (action.sourceDurationMs!=null?action.sourceDurationMs:null);
    action.optimalDisplayCutoffMs=cutoffDeltaMs;
    action.optimalDisplayNaturalDurationMs=fullNaturalDurationMs;
    if(action.sourceDurationMs!=null){
      action.displayDurationMs=cutoffDeltaMs!=null?Math.min(action.durationMs,cutoffDeltaMs):action.durationMs;
      if(cutoffDeltaMs!=null){
        action.displayNaturalDurationMs=fullNaturalDurationMs!=null?Math.min(fullNaturalDurationMs,cutoffDeltaMs):cutoffDeltaMs;
      }
    }else{
      const pendingBase=cutoffDeltaMs??entry.naturalStopDeltaMs??null;
      if(pendingBase!=null){
        const nextGapMs=nextStopping?Math.max(0,nextStopping.action.startMs-action.startMs):Infinity;
        action.displayDurationMs=Math.min(pendingBase,nextGapMs);
        action.displayNaturalDurationMs=pendingBase;
      }
    }
  }
}

// This is a display projection of the core's completed lifecycle, never a
// duration formula or a mutation of the semantic input saved in the project.
export function projectCnPlanningTimeline({planning,actions=[],report=null,current=false,actionIssues=[],optimalDisplayCutoff=true,prefixKey}={}){
  const source=resolveCnPlanningSource(planning);
  const outputs=new Map((report?.actions??[]).map(action=>[action.id,action]));
  const lives=new Map((report?.mainSkillLifecycles??[]).map(life=>[life.actionId,life]));
  const displayFacts=new Map((report?.displayFacts??[]).map(fact=>[fact.actionId,fact]));
  const completions=new Map((report?.actionCompletions??[]).map(fact=>[fact.actionId,fact]));
  const sourceContexts=new Map((report?.sourceHandoffContexts??[]).map(row=>[row.actionId,row]));
  const hints=new Map();
  if(source.catalog?.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID){
    const authored=actions.slice().sort((a,b)=>a.startMs-b.startMs),previous=[];
    const hero=source.heroes.find(hero=>hero.characterId===101010);
    for(const action of authored){
      const output=outputs.get(action.id),prior=report?.planningAdapter?.actions?.find(row=>row.actionId===action.id);
      if(action.type==='skill'&&action.actorCharacterId===101010&&
        !(lives.has(action.id)&&output?.startMs===action.startMs&&(!prior||prior.skillId===action.skillId))){
        const kind=hero?.actions.find(entry=>entry.skillId===action.skillId)?.actionKind;
        const hint=resolveCnNextPresentationHint({actions:previous,report,current,targetStartMs:action.startMs,skillId:action.skillId,
          characterId:101010,actionKind:kind,prefixKey,gesture:action.chargeDurationMs>0?'hold':'tap'});
        if(hint){
          hints.set(action.id,hint);
          previous.push({...action,inputActionKind:kind,provisionalDerived:true,presentationHint:hint});
          continue;
        }
      }
      previous.push(action);
    }
  }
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
  const viewActions=[...actions,...switchFragments,...fragments.flatMap(fragment=>{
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
    const output=outputs.get(action.id),triggerGroup=report?.triggeredSkillGroups?.find(group=>group.actionId===action.id);
    const inputLife=lives.get(action.id);
    const life=triggerGroup?{...inputLife,stoppedAtMs:triggerGroup.stoppedAtMs,termination:triggerGroup.termination}:inputLife;
    const sourceHero=source.heroes?.find(hero=>hero.characterId===action.actorCharacterId);
    const sourceAction=sourceHero?.actions.find(entry=>entry.skillId===action.skillId);
    const priorInput=report?.planningAdapter?.actions?.find(item=>item.actionId===action.id);
    const hint=hints.get(action.id);
    const canDisplay=!hint&&output&&(!priorInput||priorInput.skillId===action.skillId)&&Number.isFinite(life?.stoppedAtMs)&&life.stoppedAtMs>=output.startMs;
    const durationMs=canDisplay?life.stoppedAtMs-output.startMs:0;
    const tap=report?.normalInputGestures?.find(input=>input.actionId===action.id);
    const instantCounter=action.actorCharacterId===101010&&inputLife?.stoppedAtMs===output?.startMs;
    const terminal=(tap||instantCounter)&&triggerGroup?outputs.get(triggerGroup.finalActionId):null;
    const terminalPresentation=terminal?report?.planningAdapter?.actionPresentations?.[terminal.skillId]:null;
    const normalTerminal=terminalPresentation?.actionKind==='normal-attack'?terminal:null;
    const presentationOutput=normalTerminal??(instantCounter?terminal:null)??output;
    const presentationLife=presentationOutput!==output?lives.get(presentationOutput?.id):life;
    const displayedLife=instantCounter&&terminal?presentationLife:life;
    const presentationSkillId=presentationOutput?.skillId;
    const presentationFormIndex=presentationLife?.formIndex;
    const actualPresentation=canDisplay?report?.planningAdapter?.actionPresentations?.[presentationSkillId]:null;
    const item=getCnPlanningActionPresentation(canDisplay?presentationSkillId:hint?.skillId??action.skillId,canDisplay?presentationFormIndex:hint?.formIndex??0,
      actualPresentation??sourceAction,source.catalog?.sourceSnapshotId,canDisplay?(presentationLife?.controlId??presentationSkillId):hint?.controlId??null);
    if(action.sourceSwitchTriggerPhase){
      item.standardName=action.sourceSwitchTriggerPhase==='on-enter'?'入场星携':'退场星携';item.actionKind='star-carry';
    }
    if(!item.display&&!item.sourceSkillId&&sourceAction?.name)item.name=sourceAction.name;
    const group=action.generationBatch?.source==='cn-normal-input-chain'?actions.filter(a=>a.generationBatch?.batchId===action.generationBatch.batchId).sort((a,b)=>a.startMs-b.startMs):[];
    const xiaoyu=source.catalog?.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID&&action.actorCharacterId===101010;
    const enhanced=canDisplay&&presentationFormIndex===1&&!xiaoyu;
    let name=item.display?.variantName??`${enhanced?'强化':''}${item.standardName??item.name}`;
    const sourceSequence=sourceHero?.normalChain?.sequenceBySkill?.[presentationSkillId];
    const sequence=item.display?item.display.stage:canDisplay&&item.actionKind==='normal-attack'?(normalTerminal?sourceSequence:
      group.length?group.findIndex(a=>a.id===action.id)+1:
      sourceSequence??(output.skillId===sourceHero?.normalChain?.entrySkillId?1:null)):null;
    if(!item.display&&sequence!=null&&!action.sourceTriggeredFragment)name+=` · 第${sequence}段`;
    if(action.sourceTriggeredFragment&&!action.sourceSwitchTriggerPhase)name+=` · 追击`;
    const timingStatus=canDisplay?(current?'computed':'stale'):'pending';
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
    return {id:action.id,type:'skill',actorId:`actor-${action.actorCharacterId}`,skillId:canDisplay?(instantCounter&&terminal?terminal.skillId:output.skillId):hint?.skillId??action.skillId,
      inputSkillId:action.skillId,name,flavorName:item.name??sourceAction?.name,actionKind:item.actionKind,icon:item.icon,
      ...(item.display?{display:item.display}:{}),
      inputActionKind:sourceAction?.actionKind,
      ...(hint?{provisionalDerived:true,presentationHint:hint}:{}),
      ...(canDisplay&&sourceContexts.has(action.id)?{sourceHandoffContext:sourceContexts.get(action.id)}:{}),
      ...(action.chargeDurationMs != null ? { chargeDurationMs: action.chargeDurationMs } : {}),
      timelineName:action.sourceSwitchTriggerPhase?item.standardName:action.sourceTriggeredFragment?`${item.display?.variantName??item.standardName??item.name}追击`:
        item.display?.variantName??(sequence!=null?`${enhanced?'强化':''}普攻${sequence}`:item.standardName??item.name),
      shortName:action.sourceSwitchTriggerPhase?(action.sourceSwitchTriggerPhase==='on-enter'?'入':'退'):action.sourceTriggeredFragment?'追':`${ACTION_SHORT_NAMES[item.actionKind]??item.standardName??item.name}${sequence??''}`,
      sourceTriggeredFragment:action.sourceTriggeredFragment===true,sourceInputActionId:action.sourceInputActionId??null,
      sourceSwitchTriggerPhase:action.sourceSwitchTriggerPhase??null,
      completion:{...completion,status,label:completionLabel,detail:controlEnded?'该输入不直接造成伤害，已按后续输入结束':completion?.outsideObservationHitCount?
        `${completion.outsideObservationHitCount}次预览命中在${completion.observationEndMs/1000}秒观察窗之后`:
        completion?.tailContinues?'已生成的尾段继续结算':null},
      generationBatch:action.generationBatch,
      startMs:action.startMs,durationMs,sourceDurationMs:canDisplay?durationMs:null,
      displayNaturalDurationMs:canDisplay&&displayFact?.skillId===output.skillId&&displayFact?.formIndex===life.formIndex?
        displayFact.naturalDurationMs:canDisplay&&life.termination==='configured-frame-count'?durationMs:null,
      timing:{source:action.timingSource,sourceIdentity:action.timingSourceIdentity,needsTimingData:timingStatus!=='computed',status:timingStatus},
      mainLifecycle:canDisplay?{termination:life.termination,configuredFrameCount:displayedLife?.configuredFrameCount??life.configuredFrameCount,
        formIndex:displayedLife?.formIndex??life.formIndex,controlId:displayedLife?.controlId??life.controlId??null}:null,
      note:action.sourceSwitchTriggerPhase?'切人自动派生星携；只读并随来源切人重新计算，不单独保存':action.sourceTriggeredFragment?'自动追击片段；点击选择来源输入，随来源移动，不单独保存':timingStatus==='computed'?(report?.planningAdapter?.genericCharacter?'该角色接入中的参考占轴，完整机制尚未验收':'本次核心主技能占轴；独立尾段另行结算'):timingStatus==='stale'?'上次计算占轴，当前编辑待重算':'等待核心计算实际占轴',
    };
  });
  if(source.catalog?.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID){
    projectCnPetActionLanes(projected,outputs,report,current);
    if(optimalDisplayCutoff!==false)applyCnOptimalDisplayCutoffs(projected);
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
