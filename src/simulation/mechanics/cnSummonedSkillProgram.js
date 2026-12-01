import {compileCnV2ProgramRuns,createCnFeedbackProgramSession} from './cnActionProgramLifecycle';
import {createCnSummonedEntityMotion} from './cnSummonedEntityMotion';

// Common and native Item agents share the authored player and source clock.
export function runCnSummonedSkill({scenario,source,program,frameCount,request,rank,feedbackClock,entityMotion,timeScaleClock,incremental=false}){
  if(incremental&&!feedbackClock)throw new Error('Incremental Item skills require the existing shared feedback clock');
  const born=request.timeMs,ticks=[],end=Math.min(scenario.time.durationMs,request.destroyedAtMs);
  if(!incremental)for(let timeMs=born+20;timeMs<=end&&timeMs<request.destroyedAtMs;timeMs+=20)ticks.push({timeMs,battleTimeSeconds:timeMs/1000,
    deltaSeconds:.02,...(feedbackClock?{globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,maxFixedUpdateFrame:1}:
      {entityScale:timeScaleClock?.entityScaleAt({timeMs,campType:2,entityType:6,entityId:request.instanceId})??1}),
    fixedDeltaSeconds:1/scenario.time.fps,executionAllowed:true,
    sourceSequencePath:[Math.floor(timeMs/20),5,rank,...(request.clockSubphase!=null?[request.clockSubphase]:[])]});
  const run={actorId:request.actorId,executionEntityId:request.instanceId,
    ...(entityMotion?{entityMotion}:request.motionReference?{entityMotion:createCnSummonedEntityMotion({reference:request.motionReference,instanceId:request.instanceId,actionId:request.actionId})}:{}),
    executionInstanceId:request.programInstanceId??request.instanceId,
    actionId:request.actionId,skillId:request.skillId,program,selectedOrdinals:program.instructions.map(i=>i.ordinal),
    initialOwnClockByOrdinal:Object.fromEntries(program.instructions.filter(i=>i.opcode==='inject-window').map(i=>[i.ordinal,-1])),
    scenePolicy:'stationary-single-target-assumed-hit',interruptAtEnd:incremental,
    recoveryIdsBySource:Object.fromEntries(source.objects.map(o=>[o.key,String(10000000000+rank)])),
    clock:{initialFramePolicy:'main-source-frame',stopAfterFrame:frameCount-1,
      mainPlayerLifetime:{configuredFrameCount:frameCount,stopAfterFrame:frameCount-1},remainderSeconds:0,
      initialFrame:{frameIndex:0,timeMs:born,battleTimeSeconds:born/1000,fixedDeltaSeconds:1/scenario.time.fps,
        executionAllowed:true,sourceSequencePath:[...request.sourceSequencePath,0]},ticks}};
  if(!feedbackClock)return compileCnV2ProgramRuns([run]);
  run.clock.freezeFeedback=feedbackClock.config;
  const session=createCnFeedbackProgramSession(run,undefined,{freezeWorld:feedbackClock.world});
  if(incremental)return {session};
  for(const tick of ticks){if(session.snapshot().stopThresholdReached)break;session.advance(tick,feedbackClock.phase(tick));}
  const result=session.finish();
  return {events:result.events,receipts:result.receipts,unhandled:result.unhandled,journal:result.journal,
    freezeRequests:result.freezeRequests,spawns:result.spawns,
    clocks:[{actionId:request.actionId,journal:result.clockJournal,finalFrame:result.finalFrame,remainderSeconds:result.remainderSeconds}]};
}
