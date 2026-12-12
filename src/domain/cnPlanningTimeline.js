import presentation from '../data/cnPlanningActionPresentation.json';
import { AZPR_PC_DEFAULT_INPUT_PROFILE } from './azprInputCommandProfile';
import { resolveCnPlanningSource, CN_PLANNING_MODE } from './cnPlanningDraft';
import legacySwitchSource from '../data/cnPlayerSwitchSource.json';
import {getCnPlayerSwitchSource} from '../simulation/mechanics/cnPlayerSwitchState';
import {CN_PUBLIC_BETA_SOURCE_ID} from '../simulation/compiler/cnSourceSnapshot';
import {CN_PET_COMMAND_REJECTION_TEXT,CN_PET_JOINT_STRIKE_SLOT} from './cnPetPlanning';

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
// A suggested insertion point only; the core still validates windows, SP and
// actual cooldowns. Leave one input tick after a known main stop.
export function suggestCnPlanningAppendStart({actions=[],projectedActions=[],skillId,type='skill',actorId,cooldownMs=null,cooldownReadiness=[]}={}){
  if(!actions.length)return 0;
  const projectedIds=new Set(projectedActions.map(action=>action.id));
  const onLane=projectedActions.filter(action=>type==='kiboEvent'?
    action.type==='kiboEvent'&&action.actorId===actorId:action.type!=='kiboEvent');
  const lastEnd=Math.max(-CN_PLANNING_INPUT_STEP_MS,...onLane.map(action=>action.startMs+action.durationMs),
    ...actions.filter(action=>!projectedIds.has(action.id)).map(action=>action.startMs));
  const same=actions.filter(action=>action.skillId===skillId);
  const cooldownEnd=same.length&&Number.isFinite(cooldownMs)?Math.max(...same.map(action=>action.startMs))+cooldownMs:0;
  const ready=cooldownReadiness.find(row=>row.inputSkillId===skillId);
  const nativeReady=ready?.nextReadyAtMs;
  return snapCnPlanningInputMs(Math.max(lastEnd+CN_PLANNING_INPUT_STEP_MS,cooldownEnd,Number.isFinite(nativeReady)?nativeReady:0));
}

export function suggestCnPlanningSwitchStart({actions=[],projectedActions=[],report,sourceSnapshotId,targetCharacterId,startMs}={}){
  let candidate=startMs??suggestCnPlanningAppendStart({actions,projectedActions});
  const last=actions.filter(action=>action.type==='switch').sort((a,b)=>a.startMs-b.startMs).at(-1);
  if(last){
    const recovered=report?.playerSwitchState?.journal.find(event=>event.operation==='state-cooldown-recovered'&&event.timeMs>last.startMs);
    const id=sourceSnapshotId??report?.identity?.sourceSnapshotId;
    const source=id?getCnPlayerSwitchSource(id):legacySwitchSource;
    if(!recovered&&!source)return null;
    candidate=Math.max(candidate,(recovered?.timeMs??last.startMs+source.defaults.switchStateCooldownMs)+CN_PLANNING_INPUT_STEP_MS);
  }
  const exit=report?.playerSwitchExits?.exits.filter(exit=>exit.actorId===`actor-${targetCharacterId}`).at(-1);
  if(exit){if(exit.leftAtMs==null)return null;candidate=Math.max(candidate,exit.leftAtMs+CN_PLANNING_INPUT_STEP_MS);}
  return snapCnPlanningInputMs(candidate);
}

export function getCnPlanningActionPresentation(skillId,formIndex=0,sourceAction=null,sourceSnapshotId){
  const item=sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID?undefined:presentation.actions[skillId];
  const name=item?.name??sourceAction?.name??`动作 ${skillId}`;
  return {...sourceAction,...item,name:formIndex===1?`${name}（强化）`:name};
}

// This is a display projection of the core's completed lifecycle, never a
// duration formula or a mutation of the semantic input saved in the project.
export function projectCnPlanningTimeline({planning,actions=[],report=null,current=false,actionIssues=[]}={}){
  const source=resolveCnPlanningSource(planning);
  const outputs=new Map((report?.actions??[]).map(action=>[action.id,action]));
  const lives=new Map((report?.mainSkillLifecycles??[]).map(life=>[life.actionId,life]));
  const displayFacts=new Map((report?.displayFacts??[]).map(fact=>[fact.actionId,fact]));
  const completions=new Map((report?.actionCompletions??[]).map(fact=>[fact.actionId,fact]));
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
    const life=triggerGroup?{...lives.get(action.id),stoppedAtMs:triggerGroup.stoppedAtMs,termination:triggerGroup.termination}:lives.get(action.id);
    const sourceHero=source.heroes?.find(hero=>hero.characterId===action.actorCharacterId);
    const sourceAction=sourceHero?.actions.find(entry=>entry.skillId===action.skillId);
    const priorInput=report?.planningAdapter?.actions?.find(item=>item.actionId===action.id);
    const canDisplay=output&&(!priorInput||priorInput.skillId===action.skillId)&&Number.isFinite(life?.stoppedAtMs)&&life.stoppedAtMs>=output.startMs;
    const durationMs=canDisplay?life.stoppedAtMs-output.startMs:0;
    const tap=report?.normalInputGestures?.find(input=>input.actionId===action.id);
    const terminal=tap&&triggerGroup?outputs.get(triggerGroup.finalActionId):null;
    const terminalPresentation=terminal?report?.planningAdapter?.actionPresentations?.[terminal.skillId]:null;
    const normalTerminal=terminalPresentation?.actionKind==='normal-attack'?terminal:null;
    const presentationSkillId=normalTerminal?.skillId??output?.skillId;
    const presentationFormIndex=normalTerminal?lives.get(normalTerminal.id)?.formIndex:life?.formIndex;
    const actualPresentation=canDisplay?report?.planningAdapter?.actionPresentations?.[presentationSkillId]:null;
    const item=getCnPlanningActionPresentation(canDisplay?presentationSkillId:action.skillId,canDisplay?presentationFormIndex:0,
      actualPresentation??sourceAction,source.catalog?.sourceSnapshotId);
    if(action.sourceSwitchTriggerPhase){
      item.standardName=action.sourceSwitchTriggerPhase==='on-enter'?'入场星携':'退场星携';item.actionKind='star-carry';
    }
    if(!item.sourceSkillId&&sourceAction?.name)item.name=sourceAction.name;
    const group=action.generationBatch?.source==='cn-normal-input-chain'?actions.filter(a=>a.generationBatch?.batchId===action.generationBatch.batchId).sort((a,b)=>a.startMs-b.startMs):[];
    let name=`${canDisplay&&presentationFormIndex===1?'强化':''}${item.standardName??item.name}`;
    const sourceSequence=sourceHero?.normalChain?.sequenceBySkill?.[presentationSkillId];
    const sequence=canDisplay&&item.actionKind==='normal-attack'?(normalTerminal?sourceSequence:
      group.length?group.findIndex(a=>a.id===action.id)+1:
      sourceSequence??(output.skillId===sourceHero?.normalChain?.entrySkillId?1:null)):null;
    if(sequence!=null&&!action.sourceTriggeredFragment)name+=` · 第${sequence}段`;
    if(action.sourceTriggeredFragment&&!action.sourceSwitchTriggerPhase)name+=` · 追击`;
    const timingStatus=canDisplay?(current?'computed':'stale'):'pending';
    const displayFact=displayFacts.get(action.id);
    const completion=canDisplay?completions.get(action.id):null;
    const status=completion?.status??(life?.termination==='configured-frame-count'?'natural-end':'unverified');
    const controlEnded=status==='complete-follow-through'&&completion?.completionKind==='source-control-ended';
    const completionLabel=controlEnded?'控制结束':status==='charging-cancelled'?'蓄力取消':completion?.pendingReason==='summoned-combat-unimplemented'?'召唤战斗待接入':
      completion?.pendingReason==='bullet-emission-unimplemented'?'弹体发射待接入':
      completion?.pendingReason==='damage-outside-observation-window'?'观察窗外仍有伤害':
      completion?.pendingReason==='bullet-firing-observation-incomplete'?'观察窗口内未发完':status==='natural-end'?'自然结束':status==='complete-follow-through'?
      (item.actionKind==='normal-attack'?'连段衔接 · 伤害完整':'完整出伤后衔接'):
      status==='damage-interrupted'?`打断 · 少${completion.missingHitKeys.length}次伤害`:'衔接结果待确认';
    return {id:action.id,type:'skill',actorId:`actor-${action.actorCharacterId}`,skillId:canDisplay?output.skillId:action.skillId,
      inputSkillId:action.skillId,name,flavorName:item.name??sourceAction?.name,actionKind:item.actionKind,icon:item.icon,
      inputActionKind:sourceAction?.actionKind,
      ...(action.chargeDurationMs != null ? { chargeDurationMs: action.chargeDurationMs } : {}),
      timelineName:action.sourceSwitchTriggerPhase?item.standardName:action.sourceTriggeredFragment?`${item.standardName??item.name}追击`:sequence!=null?`${presentationFormIndex===1?'强化':''}普攻${sequence}`:item.standardName??item.name,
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
      mainLifecycle:canDisplay?{termination:life.termination,configuredFrameCount:life.configuredFrameCount,formIndex:life.formIndex}:null,
      note:action.sourceSwitchTriggerPhase?'切人自动派生星携；只读并随来源切人重新计算，不单独保存':action.sourceTriggeredFragment?'自动追击片段；点击选择来源输入，随来源移动，不单独保存':timingStatus==='computed'?(report?.planningAdapter?.genericCharacter?'该角色接入中的参考占轴，完整机制尚未验收':'本次核心主技能占轴；独立尾段另行结算'):timingStatus==='stale'?'上次计算占轴，当前编辑待重算':'等待核心计算实际占轴',
    };
  });
  if(source.catalog?.sourceSnapshotId===CN_PUBLIC_BETA_SOURCE_ID)
    projectCnPetActionLanes(projected,outputs,report,current);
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
        action.timingWarning=`奇波指挥 ${action.id}：${action.timingWarningReason}`;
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
