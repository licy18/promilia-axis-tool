import {qDiv,qFromFloat,qFromInt,qToNumber} from './verifiedCombatFormulaRuntime';

// Shared TimeTriggerHandler loop clock. Source conditions and payloads are
// evaluated by the owning entity; the timer advances even if they fail.
export function createCnTimeLoopClock({intervalMs,frequency,timeExeFirstFrame}){
  if(!Number.isSafeInteger(intervalMs)||intervalMs<0||!Number.isSafeInteger(frequency)||typeof timeExeFirstFrame!=='boolean')
    throw new Error('计时触发需要实际间隔、次数及首帧配置');
  const interval=qDiv(qFromInt(intervalMs),qFromInt(1000));let elapsed=0,count=0;
  return {complete:()=>frequency>0&&count>=frequency,update({deltaSeconds}){
    if(!Number.isFinite(deltaSeconds)||deltaSeconds<0)throw new Error('CN time trigger needs an actual nonnegative update delta');
    elapsed=Math.fround(elapsed+Math.fround(deltaSeconds));
    if(frequency>0&&count>=frequency||qFromFloat(elapsed)<=BigInt(count+(timeExeFirstFrame?0:1))*interval)
      return {attempted:false,count,elapsedSeconds:elapsed};
    return {attempted:true,count:++count,elapsedSeconds:elapsed};
  }};
}

export function createCnNativeTimeTriggerClock(fields){
  const once=fields.triggerParam1===0,mode=fields.triggerConditionType?.rawValue;
  const conditions=fields.triggerConditionList;
  if(![0,1].includes(fields.triggerParam1)||![0,1,2,3].includes(mode)||!Array.isArray(conditions)||
      conditions.some(({fields:c})=>c?.conditionParam1!==2||!Number.isSafeInteger(c.conditionParam2)||
        c.conditionParam2<=0||c.conditionParam3!==0||c.conditionParam4!==0||c.conditionParamList?.length))return null;
  const maximumCount=once?1:fields.triggerFrequency;
  const clock=createCnTimeLoopClock({intervalMs:fields.triggerParam2,frequency:maximumCount,
    timeExeFirstFrame:!once&&fields.timeExeFirstFrame});
  return {once,maximumCount,complete:clock.complete,update({deltaSeconds,hasElement}){
    const result=clock.update({deltaSeconds});
    if(!result.attempted)return result;
    const checks=[];
    const check=({fields:c})=>{
      const elementId=c.conditionParam2,present=hasElement(elementId),passed=mode>=2?!present:present;
      checks.push({elementId,present,passed});
      return passed;
    };
    const passed=mode%2===0?conditions.every(check):conditions.some(check);
    return {...result,passed,checks};
  }};
}

export function cnElementUpdateDelta(clock,timeMs,deltaSeconds){
  const scale=clock?.localTimeScaleAt?clock.localTimeScaleAt(timeMs):1;
  if(!Number.isFinite(deltaSeconds)||deltaSeconds<0||!Number.isFinite(scale)||scale<0)
    throw new Error('CN element update requires nonnegative native delta and world scale');
  return Math.fround(Math.fround(deltaSeconds)*Math.fround(scale));
}

export function bindCnMutuallyExclusiveDeadline(lifetime,timeMs,clock){
  if(Number.isFinite(lifetime?.reference?.nativeEndTimeSeconds))return lifetime;
  if(!Number.isFinite(lifetime?.reference?.totalSeconds)||!Number.isSafeInteger(timeMs))throw new Error('互斥Buff缺少真实原生寿命');
  const localTime=clock?.localTimeAt?clock.localTimeAt(timeMs):Math.fround(timeMs/1000);
  return {...lifetime,reference:{...lifetime.reference,nativeStartedAtMs:timeMs,
    nativeEndTimeSeconds:Math.fround(localTime+lifetime.reference.totalSeconds)}};
}
export function compareCnMutuallyExclusiveDeadlines(previous,next,{timeMs,clock}={}){
  const endAtQuery=reference=>{
    if(!clock?.localTimeAt||!Number.isSafeInteger(reference?.nativeStartedAtMs))return reference?.nativeEndTimeSeconds;
    const f=Math.fround;let elapsed=0,last=reference.nativeStartedAtMs;
    // Existing elements age after source actions in this declared reference.
    // BaseElement.endTime is localTime NOW + (totalTime - duration), not the
    // value captured when the element was first admitted.
    for(let t=(Math.floor(last/clock.stepMs)+1)*clock.stepMs;t<timeMs;t+=clock.stepMs){
      elapsed=f(elapsed+cnElementUpdateDelta(clock,t,(t-last)/1000));last=t;
    }
    return f(clock.localTimeAt(timeMs)+f(reference.totalSeconds-elapsed));
  };
  const before=endAtQuery(previous),after=endAtQuery(next);
  if(!Number.isFinite(before)||!Number.isFinite(after))throw new Error('互斥Buff需要双方真实原生截止时刻');
  return {replace:after>before,previousNativeEndTimeSeconds:before,nativeEndTimeSeconds:after};
}

// BuffElement.OnInitTotalTime (5a0e130) and ChangePropertyElement
// (5a18090) divide integer milliseconds in MyFloat, then store float32.
// BaseElement.Update (59f81a0) accumulates float32 deltas. This clock is an
// next-grid-update reference; an optional current world scale is applied like
// BaseElement.Update. The grid itself is unscaled, not observed host order.
export function resolveCnElementReferenceLifetime({scenario,timeMs,totalMs,clock,nativeFractionalMilliseconds=false}) {
  const remaining=scenario.time.durationMs-timeMs+1;
  if(!clock)return {durationMs:totalMs===-1?remaining:totalMs};
  if(clock.policy!=='source-unscaled-grid-reference'||clock.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      !scenario.sourceSnapshot?.id||!Number.isSafeInteger(clock.stepMs)||clock.stepMs<1||clock.stepMs>1000||
      !Number.isSafeInteger(timeMs)||timeMs<0||timeMs>scenario.time.durationMs||
      !(nativeFractionalMilliseconds?Number.isFinite(totalMs):Number.isSafeInteger(totalMs))||!(totalMs>=0||totalMs===-1))
    throw new Error('CN element lifetime requires a declared source update clock');
  const reference={policy:clock.policy,stepMs:clock.stepMs,sourceDurationMs:totalMs,
    firstUpdate:'next-grid-tick-reference',phase:'after-source-actions-reference',
    ...(clock.elementTimeScalePolicy?{elementTimeScalePolicy:clock.elementTimeScalePolicy}: {})};
  if(totalMs===-1)return {durationMs:remaining,reference:{...reference,expiresAtMs:null}};
  const totalSeconds=nativeFractionalMilliseconds?Math.fround(totalMs/1000):
    Math.fround(qToNumber(qDiv(qFromInt(totalMs),qFromInt(1000))));
  let elapsedSeconds=0,previous=timeMs;
  for(let next=(Math.floor(timeMs/clock.stepMs)+1)*clock.stepMs;next<=scenario.time.durationMs;next+=clock.stepMs){
    elapsedSeconds=Math.fround(elapsedSeconds+cnElementUpdateDelta(clock,next,(next-previous)/1000));previous=next;
    if(elapsedSeconds>=totalSeconds)return {durationMs:next-timeMs,
      reference:{...reference,totalSeconds,elapsedSeconds,expiresAtMs:next}};
  }
  return {durationMs:remaining,reference:{...reference,totalSeconds,expiresAtMs:null}};
}
