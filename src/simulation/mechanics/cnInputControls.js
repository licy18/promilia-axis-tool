import source from '../../data/cnInputControlSource.json';
import publicBeta from '../../data/cn3217420RuntimeSources.json';
import liveSources from '../../data/cn35102511RuntimeSources.json';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build,isCnRuntimeIdentity} from '../compiler/cnSourceSnapshot';
import {cnActionRejection} from '../../domain/cnActionRejection';

// Input handles use the same executed source operations and frame clock as
// attack permissions. Camera acquisition is an explicit logical reference,
// not a rendered camera or an observed asynchronous client callback.
export function projectCnInputControls({scenario,contract,operations}) {
  const binding=contract?.inputControls;
  if(binding==null)return null;
  const live=isCnLive35102511Build(scenario.build);
  const publicBetaControl=scenario.build===CN_PUBLIC_BETA_BUILD||live;
  const sourceEvidence=live?liveSources.inputControl:publicBetaControl?publicBeta.inputControl:source;
  const team=binding.controllingActorPolicy==='team-switch-windows-reference'&&contract.teamSwitches;
  if(binding.policy!=='source-skill-timeline-input-reference'||
      !['source-timeline-immediate-reference','disabled-skill-timeline-reference'].includes(binding.cameraPolicy)||
      !team&&(binding.controllingActorPolicy!=='single-actor-reference'||scenario.actors.length!==1)||binding.inKiBoBattle!==false||
      binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||!isCnRuntimeIdentity(scenario))
    throw new Error('CN input control requires a source-bound single-actor camera and non-KiBo-battle reference');
  const groups=type=>{
    const result=new Map();
    for(const op of operations.filter(o=>o.instruction?.behaviorType===type)) {
      if(op.independentInstanceId)throw new Error('CN player input ignore cannot be inferred from an independent entity');
      const key=JSON.stringify([op.actionId??op.nativePetCastId,op.ordinal,op.formIndex]);
      if(!result.has(key))result.set(key,[]);
      result.get(key).push(op);
    }
    return [...result].map(([id,ops])=>{
      const starts=ops.filter(o=>o.phase==='start'),ends=ops.filter(o=>o.phase==='end');
      const op=ops[0],instruction=op.instruction;
      const declaredPet=op.actionId==null&&op.nativePetCastId&&contract.nativePetCommands?.deployments.some(deployment=>
        deployment.ownerActorId===op.actorId&&op.nativePetInstanceId===`pet:${op.actorId}:${deployment.petId}`);
      const action=declaredPet?{id:op.nativePetCastId,actorId:op.actorId,skillId:op.skillId}:
        scenario.actions.find(a=>a.id===op.actionId);
      if(!action||!team&&action.actorId!==scenario.actors[0].id||starts.length!==1||ends.length!==1||
          !starts[0].executionAllowed||!Number.isSafeInteger(ends[0].timeMs)||ends[0].timeMs<starts[0].timeMs)
        throw new Error('CN input control requires an observed complete local source lifecycle');
      return {id,actionId:action.id,actorId:action.actorId,skillId:action.skillId,ordinal:instruction.ordinal,formIndex:ops[0].formIndex,
        sourceKey:instruction.sourceKey,startFrame:instruction.startFrame,endFrame:instruction.endFrame,
        startMs:starts[0].timeMs,endMs:ends[0].timeMs,endReason:ends[0].reason,fields:instruction.fields,
        updates:ops.filter(o=>o.phase==='update'&&o.executionAllowed)};
    });
  };
  const cameraWindows=groups('ConfigSkillTimelineData').map(({fields,updates,...window})=>{
    // TrackTargetExecutionEnvironment.AllClient includes LocalClient in 3217420.
    const environment=fields.targetExecutionEnvironment?.rawValue;
    const localTimeline=environment===1||publicBetaControl&&environment===3;
    if(fields.fitTimelineBySide!==false||fields.independentUse!==false||!localTimeline||
        typeof fields.enableInLookAt!=='boolean'||!fields.timelinePathVS?.value)
      throw new Error('CN logical skill camera requires the bound local source timeline branch');
    return {...window,active:binding.cameraPolicy==='source-timeline-immediate-reference',path:fields.timelinePathVS.value,
      acquisitionPolicy:binding.cameraPolicy,asynchronousAcquisitionObserved:false};
  });
  const ignoreWindows=groups('ConfigInputIgnoreData').map(({fields,updates,...window})=>{
    if(fields.independentUse!==false||typeof fields.ignoreAll!=='boolean'||typeof fields.enableWhenTimeline!=='boolean'||
        Object.values(source.ignoreFields).some(key=>typeof fields[key]!=='boolean'))
      throw new Error('CN input ignore source flags are missing or unsupported');
    const playerInputTypes=Object.entries(source.ignoreFields).filter(([,key])=>fields.ignoreAll||fields[key]).map(([id])=>Number(id));
    const ignoreWithoutTimeline=publicBetaControl?!fields.enableWhenTimeline:fields.enableWhenTimeline;
    const blockedUpdateTimes=[...new Set(updates.filter(op=>op.timeMs<window.endMs&&(ignoreWithoutTimeline||
      cameraWindows.some(c=>c.active&&c.startMs<=op.timeMs&&op.timeMs<c.endMs))).map(op=>op.timeMs))];
    return {...window,enableWhenTimeline:fields.enableWhenTimeline,playerInputTypes,
      blockedInputNames:playerInputTypes.map(id=>source.inputNames[id]),blockedUpdateTimes,
      firstBlockedAtMs:blockedUpdateTimes[0]??null,lastBlockedAtMs:blockedUpdateTimes.at(-1)??null,
      releasePolicy:'source-end-removes-own-handles-before-next-input'};
  });
  const pendingFreezeWindows=(operations??[])
    .filter(op=>op.reason==='keyframe-contact-geometry-pending'&&op.affectsActorFreeze===true&&Number.isFinite(op.timeMs))
    .map(op=>({
      id:op.id,actionId:op.actionId,actorId:op.actorId,skillId:op.skillId,ordinal:op.ordinal,formIndex:op.formIndex,
      sourceKey:op.sourceKey,timeMs:op.timeMs,pendingReason:op.pendingReason??op.contactAdmission?.pendingReason??'contact-geometry-missing',
      freezeElementIds:op.freezeElementIds??[],freezeFrameCount:op.freezeFrameCount??0,
      policy:'source-keyframe-contact-freeze-pending',
    }));
  return {policy:binding.policy,cameraPolicy:binding.cameraPolicy,inKiBoBattle:false,cameraWindows,ignoreWindows,
    ...(pendingFreezeWindows.length?{pendingFreezeWindows}:{}),
    source:{id:sourceEvidence.id,nativeMethods:sourceEvidence.nativeMethods,evidence:sourceEvidence.evidence,cameraScope:sourceEvidence.cameraScope}};
}

export function getCnPendingContactFreezeBlocks({controls,actorId,timeMs}) {
  if(!controls?.pendingFreezeWindows?.length)return [];
  return controls.pendingFreezeWindows.filter(w=>w.actorId===actorId&&Number.isFinite(w.timeMs)&&timeMs>=w.timeMs);
}

export function getCnSourceInputBlocks({controls,actorId,timeMs,inputType}) {
  if(!controls)return [];
  const playerInputType=source.inputEventToPlayerInputType[inputType];
  if(playerInputType==null&&[11,101,209,301].includes(inputType))return [];
  if(playerInputType==null)throw new Error('CN input-ignore mapping is not bound for this semantic input');
  return controls.ignoreWindows.filter(w=>w.actorId===actorId&&w.playerInputTypes.includes(playerInputType)&&
    timeMs<w.endMs&&w.blockedUpdateTimes.includes(timeMs));
}

export function assertCnSourceInputAllowed({controls,actorId,timeMs,inputType,actionId}) {
  const blocked=getCnSourceInputBlocks({controls,actorId,timeMs,inputType});
  const playerInputType=source.inputEventToPlayerInputType[inputType];
  if(playerInputType==null&&[11,101,209,301].includes(inputType))return;
  if(blocked.length)throw cnActionRejection(`${timeMs}ms的${source.inputNames[playerInputType]??'动作'}受到来源输入屏蔽限制（${blocked.map(w=>w.sourceKey).join('，')}）`,
    actionId,'permission-window',{actorId,timeMs,relatedActionIds:blocked.map(window=>window.actionId),
      sourceEvidence:blocked.map(window=>window.sourceKey).join('，')});
  const pendingFreeze=getCnPendingContactFreezeBlocks({controls,actorId,timeMs});
  if(pendingFreeze.length){
    const first=pendingFreeze.reduce((a,b)=>a.timeMs<=b.timeMs?a:b);
    throw cnActionRejection(`${timeMs}ms的${source.inputNames[playerInputType]??'动作'}输入许可待定：前置动作 ${first.actionId} 在 ${first.timeMs}ms 存在未证实接触的卡肉冻结（${first.pendingReason}）`,
      actionId,'same-tick-uncertain',{actorId,timeMs,relatedActionIds:[first.actionId],sourceEvidence:first.sourceKey});
  }
}
