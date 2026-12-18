import source from '../../data/cnMainLifecycleSource.json';
import publicBeta from '../../data/cn3217420RuntimeSources.json';
import liveSources from '../../data/cn35102511RuntimeSources.json';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build,isCnRuntimeIdentity} from '../compiler/cnSourceSnapshot';

export function bindCnMainSkillLifetime({scenario,contract,program}) {
  const binding=contract?.mainSkillLifecycle;
  if(binding==null)return null;
  const initialGroup=binding.frameGroupPolicy==='source-initial-main-group-zero-reference';
  if(binding.policy!=='source-configured-main-frame-count-reference'||!initialGroup&&binding.frameGroupPolicy!=='equal-declared-groups-reference'||
      binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||!isCnRuntimeIdentity(scenario))
    throw new Error('CN main lifetime requires current source counts and a declared frame-group reference');
  const catalog=contract.nativeSkillBindings?.catalog;
  const matches=catalog?.controls?.filter(c=>c.skillId===program.controlId)??[];
  const counts=matches.length===1?matches[0].players?.[program.formIndex]?.frameCountDict:[];
  if(!Array.isArray(counts)||!counts.length||new Set(counts.map(c=>c.key)).size!==counts.length||
      counts.some(c=>!Number.isSafeInteger(c.frameCount)||c.frameCount<2)||!initialGroup&&new Set(counts.map(c=>c.frameCount)).size!==1)
    throw new Error('CN main player frame count missing, ambiguous or dependent on an unbound group');
  // The main branch of SetupFrameCount passes frameGroupIndex=0 to
  // SkillSyncInfo.SetFrameCount (1732e64..1732e73). Later group changes remain
  // source operations and must be handled before claiming complete execution.
  const count=initialGroup?counts.find(c=>c.key===0)?.frameCount:counts[0].frameCount;
  if(!Number.isSafeInteger(count))throw new Error('CN initial main frame group zero missing');
  // This complete source shape only grants input permissions and stops the
  // current skill. None never casts the bridge's otherwise configured skill.
  const control=matches[0],bridge=program.instructions?.length===1?program.instructions[0]:null;
  const sourceControlOnly=control.players.length===1&&control.missingReferences?.length===0&&control.damageLeaves?.length===0&&
    bridge?.behaviorType==='ConfigEventBridgeBehaviorData'&&bridge.opcode==='native-behavior'&&bridge.startFrame===0&&bridge.endFrame===count&&
    bridge.unresolvedFields?.length===0&&bridge.fields?.bridge?.rawValue===3&&bridge.fields.interruptBehavior?.rawValue===0&&
    bridge.fields.type?.rawValue===0&&bridge.fields.baseOnInput===false&&bridge.fields.inputToIndex===false&&
    bridge.fields.isMainControlBehavior===false&&bridge.fields.isFormationControlBehavior===false&&bridge.fields.runOnRemote===false;
  const mechanics=isCnLive35102511Build(scenario.build)?liveSources.mainSkillLifecycle:
    scenario.build===CN_PUBLIC_BETA_BUILD?publicBeta.mainSkillLifecycle:source;
  return {sourceId:mechanics.id,sourceSnapshotId:binding.sourceSnapshotId,controlId:program.controlId,formIndex:program.formIndex,
    ...(sourceControlOnly?{sourceControlOnly:true}:{}),
    configuredFrameCount:count,stopAfterFrame:count-1,frameGroupPolicy:binding.frameGroupPolicy,
    sourceFrameCounts:counts.map(c=>({key:c.key,frameCount:c.frameCount}))};
}

export function finishCnMainSkillLifetime({run,clock,sourceInputInterrupted=false,playerSwitchStop=null}) {
  const binding=run.clock.mainPlayerLifetime;
  if(!binding)return null;
  const mechanics=binding.sourceId===liveSources.mainSkillLifecycle?.id?liveSources.mainSkillLifecycle:
    binding.sourceId===publicBeta.mainSkillLifecycle.id?publicBeta.mainSkillLifecycle:source;
  const reached=clock.finalFrame===binding.stopAfterFrame;
  const stoppedAtMs=clock.journal.at(-1)?.timeMs??run.clock.initialFrame.timeMs;
  const stopped=reached||sourceInputInterrupted||playerSwitchStop!=null;
  const stopPath=clock.journal.at(-1)?.sourceSequencePath??run.clock.initialFrame.sourceSequencePath;
  return {actionId:run.actionId,actorId:run.actorId,skillId:run.skillId,...structuredClone(binding),
    startedAtMs:run.clock.initialFrame.timeMs,startSourceSequencePath:[...run.clock.initialFrame.sourceSequencePath],
    finalFrame:clock.finalFrame,sourceConfiguredStopReached:reached,stoppedAtMs:stopped?stoppedAtMs:null,
    termination:playerSwitchStop?'source-player-switch-stop':reached?'configured-frame-count':sourceInputInterrupted?'source-input-interruption':'reference-observation-boundary',
    ...(playerSwitchStop?{playerSwitchStop:structuredClone(playerSwitchStop)}:{}),
    playerStopApplied:stopped,
    ...(stopped&&Array.isArray(stopPath)?{stopSourceSequencePath:[...stopPath,Number.MAX_SAFE_INTEGER]}:{}),
    playerStateAfterStop:stopped?{...mechanics.playerStop}:null,
    stopRequest:reached?{...mechanics.stopRequest}:null,entityRemovalApplicable:false,
    scope:mechanics.scope,lifecycleSource:{id:mechanics.id,nativeMethods:mechanics.nativeMethods,evidence:mechanics.evidence}};
}
