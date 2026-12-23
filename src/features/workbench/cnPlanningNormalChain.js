import {createCnPlanningActionDraft,isCnBossPlanningSnapshot,resolveCnPlanningSource} from '../../domain/cnPlanningDraft';
import {createWorkbenchActionDraft} from '../../domain/workbenchProjectFactory';
import {projectCnPlanningTimeline,resolveCnPlanningAppendSuggestion} from '../../domain/cnPlanningTimeline';
import {classifyCnNormalRouteStage,lookupCnStaticHandoffEntry} from '../../domain/cnStaticHandoffCatalog';
import {CN_LIVE_35102511_SOURCE_ID} from '../../simulation/compiler/cnSourceSnapshot';

// One editor command -> a complete source-selected normal chain. Each added
// semantic input goes through the same compiler/engine; only observed active
// continuation windows are considered, never a guessed A1..A5 timing table.
export function getCnPlanningNormalChain(catalog,characterId){
  return catalog?.calculationSupport?.characterId===characterId?catalog.calculationSupport.normalChain:
    catalog?.characters?.find(hero=>hero.characterId===characterId)?.normalChain;
}

function resolveChargedNormalRetryCandidates({before,report,actorId,characterId,startMs,sourceSnapshotId,definition,chargedSkillIds,observationMs}){
  const actionActorId=action=>action.actorId??(action.actorCharacterId!=null?`actor-${action.actorCharacterId}`:
    action.characterId!=null?`actor-${action.characterId}`:null);
  const prev=before
    .filter(action=>actionActorId(action)===actorId&&(action.type==='skill'||action.type==null))
    .sort((a,b)=>a.startMs-b.startMs)
    .at(-1);
  if(!prev)return [];
  const prevLife=report?.mainSkillLifecycles?.find(life=>life.actionId===prev.id);
  const prevEntry=lookupCnStaticHandoffEntry({
    sourceSnapshotId,
    characterId,
    skillId:prev.inputSkillId??prev.skillId,
    controlId:prevLife?.controlId??undefined,
    formIndex:Number.isSafeInteger(prevLife?.formIndex)?prevLife.formIndex:undefined,
  })??lookupCnStaticHandoffEntry({
    sourceSnapshotId,
    characterId,
    skillId:prev.inputSkillId??prev.skillId,
  });
  const stepMs=20;
  const candidates=[];
  const pushCandidate=ms=>{
    if(!Number.isSafeInteger(ms)||ms<=startMs)return;
    const aligned=Math.ceil(ms/stepMs)*stepMs;
    if(aligned<=startMs||(Number.isFinite(observationMs)&&aligned>=observationMs))return;
    if(!candidates.includes(aligned))candidates.push(aligned);
  };
  const derivWindows=prevEntry?.derivationWindows?.['normal-attack']??[];
  const laterNormalWindow=derivWindows
    .filter(window=>{
      const targetSkill=window?.target?.controlId??window?.target?.skillId;
      return Number.isSafeInteger(window?.minDeltaMs)&&prev.startMs+window.minDeltaMs>startMs&&
        targetSkill!=null&&definition.normalSkillIds.includes(targetSkill)&&!chargedSkillIds.has(targetSkill);
    })
    .sort((a,b)=>a.minDeltaMs-b.minDeltaMs)[0];
  if(laterNormalWindow)pushCandidate(prev.startMs+laterNormalWindow.minDeltaMs);
  const coveringChargedWindow=derivWindows.find(window=>
    Number.isSafeInteger(window?.minDeltaMs)&&Number.isSafeInteger(window?.maxDeltaMs)&&
    prev.startMs+window.minDeltaMs<=startMs&&startMs<=prev.startMs+window.maxDeltaMs
  );
  if(coveringChargedWindow)pushCandidate(prev.startMs+coveringChargedWindow.maxDeltaMs+stepMs);
  if(Number.isSafeInteger(prevEntry?.naturalStopDeltaMs)&&prevEntry.naturalStopDeltaMs>0){
    pushCandidate(prev.startMs+prevEntry.naturalStopDeltaMs+stepMs);
  }
  return candidates.sort((a,b)=>a-b);
}

export async function planCnNormalChain({options,request,preview,report:prefixReport,prefixKey,sourceWindowChain=false}){
  const source=resolveCnPlanningSource(options.planning),definition=getCnPlanningNormalChain(source.catalog,request.characterId),limit=definition?.maxInputs;
  const sourceSnapshotId=source.catalog?.sourceSnapshotId;
  const nativeRoute=isCnBossPlanningSnapshot(sourceSnapshotId);
  const isLive35102511=sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID;
  const windowChain=sourceWindowChain||nativeRoute;
  if(!Number.isSafeInteger(limit)||!Array.isArray(request?.ids)||request.ids.length<limit)throw new Error('缺少当前来源的普攻连段定义或动作身份');
  if(new Set(request.ids).size!==request.ids.length||options.actions.some(a=>request.ids.includes(a.id)))throw new Error('普攻连段动作身份重复');
  // Window planning exercises the selected route and can reject a missing
  // continuation itself. A gap in an unused alternative need not block it.
  if(!windowChain&&definition.missingTargets?.length)throw new Error('该角色完整普攻仍缺来源技能/形态映射，请等待接入完成或使用显式单次输入');
  const skillId=request.skillId??definition.entrySkillId;
  if(skillId!==definition.entrySkillId)throw new Error('普攻连段起手技能与当前来源不符');
  const hero=source.heroes?.find(row=>row.characterId===request.characterId)??null;
  const chargedSkillIds=new Set((hero?.actions??[]).filter(action=>action.actionKind==='charged-attack').map(action=>action.skillId));
  const actorId=`actor-${request.characterId}`;
  const autoAdvanceOnCharged=isLive35102511&&(request.startMs==null||request.handoffQuery!=null);
  let startMs=request.startMs;
  if(startMs==null){
    const {handoffQuery}=request;
    if(handoffQuery&&(handoffQuery.actorId!==actorId||handoffQuery.next.actorId!==actorId||
      handoffQuery.next.inputType!==1||handoffQuery.next.skillId!==skillId||
      (handoffQuery.next.gesture??'tap')!=='tap'))throw new Error('普攻连段衔接查询与起手输入不符');
    // A supplied report is reusable only if the caller binds it to the active prefix.
    // A fresh response is already tied to the exact authored options sent to preview.
    const suppliedGuides=prefixReport?.handoffGuides;
    const currentReport=prefixKey&&suppliedGuides?.length&&suppliedGuides.every(guide=>guide.prefixKey===prefixKey);
    const report=currentReport?prefixReport:
      handoffQuery&&options.actions.length?await preview({...options,handoffQueries:[handoffQuery]}):null;
    const guides=report?.handoffGuides;
    const reportKey=guides?.[0]?.prefixKey;
    const activePrefixKey=reportKey&&guides.every(guide=>guide.prefixKey===reportKey)?reportKey:undefined;
    const projectedActions=report?projectCnPlanningTimeline({planning:options.planning,actions:options.actions,report,current:true}):[];
    startMs=resolveCnPlanningAppendSuggestion({actions:options.actions,projectedActions,actorId,skillId,inputType:1,
      report,handoffQuery,prefixKey:activePrefixKey,sourceSnapshotId}).startMs;
    if(startMs==null)throw new Error('当前前缀无法接入普攻连段');
  }
  const normalDraft=(id,startMs)=>createWorkbenchActionDraft({...createCnPlanningActionDraft({catalog:source.catalog,id,
    characterId:request.characterId,skillId,startMs}),normalInputMode:'tap',generationBatch:{batchId:`cn-normal-${request.ids[0]}`,
    source:'cn-normal-input-chain',skillId,actorCharacterId:request.characterId,level:options.baseline.skillLevel??1,variantCount:1}});
  const precedes=a=>a.startMs<startMs||a.startMs===startMs&&a.type==='switch';
  const before=options.actions.filter(precedes),after=options.actions.filter(a=>!precedes(a));
  const drafts=[normalDraft(request.ids[0],startMs)];
  if(definition.repeatCounters?.length||windowChain){
    const ids=new Set(request.ids);
    const isAllowedRepeatNormal=action=>definition.normalSkillIds.includes(action.skillId)||
      (isLive35102511&&lookupCnStaticHandoffEntry({sourceSnapshotId,characterId:request.characterId,controlId:action.skillId})?.actionKind==='dodge-attack');
    const isChargedStage=action=>
      classifyCnNormalRouteStage({characterId:request.characterId,controlId:action.skillId,definition})==='charged'||
      (isLive35102511&&chargedSkillIds.has(action.skillId));
    const runAutoWindow=async seedStartMs=>{
      const seedDraft=normalDraft(request.ids[0],seedStartMs);
      const report=await preview({...options,actions:[...before,seedDraft],normalChainAuto:{seedActionId:seedDraft.id,ids:request.ids,
        ...(definition.repeatCounters?.length?{}:{policy:'source-window-bounded-normal-inputs'})}});
      return {seedDraft,report,actual:report.actions.filter(action=>ids.has(action.id))};
    };
    let {seedDraft,report,actual}=await runAutoWindow(startMs);
    let firstSpecial=nativeRoute?actual.findIndex(isChargedStage):-1;
    if(firstSpecial===0){
      const candidates=isLive35102511?resolveChargedNormalRetryCandidates({
        before,report,actorId,characterId:request.characterId,startMs,sourceSnapshotId,definition,chargedSkillIds,
        observationMs:options.observationMs,
      }):[];
      if(autoAdvanceOnCharged){
        for(const candidateMs of candidates){
          if(after.some(action=>action.startMs<=candidateMs))continue;
          try{
            const retry=await runAutoWindow(candidateMs);
            const retrySpecial=nativeRoute?retry.actual.findIndex(isChargedStage):-1;
            if(retry.actual.length&&retrySpecial!==0){
              ({seedDraft,report,actual}=retry);
              firstSpecial=retrySpecial;
              startMs=candidateMs;
              break;
            }
          }catch{
            // Keep trying later verified normal-entry candidates (e.g. post-natural-stop idle entry).
          }
        }
      }
      if(firstSpecial===0){
        const isHeavyAction=chargedSkillIds.has(actual[0].skillId);
        const hint=candidates[0]!=null?`或移至 ${(candidates[0]/1000).toFixed(2)}s 后起手`:'或更换落点';
        throw new Error(isHeavyAction
          ?`当前时点的普攻输入会派生重击，请使用单次输入${hint}`
          :`当前时点的普攻输入会派生特殊重击，请使用单次输入${hint}`);
      }
    }
    // Resource repeats need the declared resource skill set. Ordinary chains
    // are selected by real normal-input windows; their source-graph catalog
    // may omit a routed final control (or the curated catalog has no such list).
    if(!actual.length||definition.repeatCounters?.length&&actual.some(action=>!isAllowedRepeatNormal(action)))
      throw new Error('资源连段产生了来源普攻之外的技能');
    // The core can route an A press to a true heavy. Follow-ups that belong
    // to the normal slot stay in the ordered batch.
    const normals=firstSpecial<0?actual:actual.slice(0,firstSpecial);
    const group={batchId:`cn-normal-${seedDraft.id}`,source:'cn-normal-input-chain',skillId,actorCharacterId:request.characterId,
      level:options.baseline.skillLevel??1,variantCount:normals.length};
    const actions=normals.map(action=>createWorkbenchActionDraft({...createCnPlanningActionDraft({catalog:source.catalog,id:action.id,
      characterId:request.characterId,skillId,startMs:action.startMs,normalInputMode:'tap'}),generationBatch:group}));
    const final=after.length||normals.length!==actual.length?await preview({...options,actions:[...before,...actions,...after]}):report;
    return {...final,normalChainPlan:{actions,groupId:group.batchId,scope:'当前来源资源与输入许可窗口；逐次实际扣层与形态选择'}};
  }
  let report=await preview({...options,actions:[...before,...drafts]}),seen=new Set();
  while(drafts.length<=limit){
    const last=drafts.at(-1),actual=report.actions.find(a=>a.id===last.id);
    if(!actual)throw new Error('核心未返回本次普攻动作');
    const life=report.mainSkillLifecycles?.find(life=>life.actionId===last.id);
    if(!Number.isSafeInteger(life?.formIndex))throw new Error('核心未返回本次普攻形态');
    seen.add(`${actual.skillId}|${life.formIndex}`);
    const group=report.triggeredSkillGroups?.find(group=>group.actionId===last.id);
    if(group)for(const member of report.actions.filter(action=>group.sourceActionIds.includes(action.id))){
      const memberLife=report.mainSkillLifecycles?.find(life=>life.actionId===member.id);
      if(memberLife)seen.add(`${member.skillId}|${memberLife.formIndex}`);
    }
    const windows=(report.normalContinuations??[]).filter(w=>w.actionId===last.id&&!seen.has(`${w.nextSkillId}|${w.nextSkillIndex}`));
    if(!windows.length)break;
    if(drafts.length===limit)throw new Error('当前普攻连段超过来源声明上限，未写入不完整连段');
    const nextTimes=[...new Set(windows.flatMap(w=>w.timesMs))].sort((a,b)=>a-b);
    const time=nextTimes[0];
    const candidate=normalDraft(request.ids[drafts.length],time);
    const next=await preview({...options,actions:[...before,...drafts,candidate]});
    const nextAction=next.actions.find(a=>a.id===candidate.id);
    const nextLife=next.mainSkillLifecycles?.find(life=>life.actionId===candidate.id);
    if(!windows.some(w=>w.timesMs.includes(time)&&w.nextSkillId===nextAction?.skillId&&w.nextSkillIndex===nextLife?.formIndex))throw new Error('普攻续接结果与观测窗口不一致');
    drafts.push(candidate);report=next;
  }
  const group={batchId:`cn-normal-${drafts[0].id}`,source:'cn-normal-input-chain',skillId,actorCharacterId:request.characterId,
    level:options.baseline.skillLevel??1,variantCount:drafts.length};
  const actions=drafts.map(action=>createWorkbenchActionDraft({...action,generationBatch:group}));
  // Validate the complete existing axis too, including actions after the drop.
  const final=after.length?await preview({...options,actions:[...before,...actions,...after]}):report;
  return {...final,normalChainPlan:{actions,groupId:group.batchId,scope:'当前来源连续输入窗口；实际形态由同一核心选择'}};
}
