import {qFromFloat,qFromInt,qDiv,qToNumber} from './verifiedCombatFormulaRuntime';

// KeyFrame InjectToTargets uses Q16 target intervals and caps own injection by
// the current execute-target count (16d0654/16d0657), unlike the V2 behavior.
export function createCnKeyFrameSingleTargetInjection({instruction,actorId,actionId,controlId,formIndex,lastInjectTimeSeconds,nativeSkillId}) {
  const f=instruction?.fields;
  if(instruction?.behaviorType!=='ConfigInjectToTargetKeyFrameBehaviorData'||instruction.opcode!=='inject-window'||
      ![f?.interval,f?.maxTargetCount,f?.maxTotalCount,f?.toOwnMaxCount].every(n=>Number.isSafeInteger(n)&&n>=0)||
      !Number.isSafeInteger(f.toOwnInterval)||f.toOwnInterval<0||!Number.isFinite(lastInjectTimeSeconds))
    throw new Error('CN KeyFrame step requires native single-target source and bound own clock');
  const interval=qDiv(qFromInt(f.interval),qFromInt(1000));
  // Initialize 16ce83a..16ce852 divides authored milliseconds by 1000
  // in MyFloat; 16d057e..16d05a4 compares now-last with this Q16 interval.
  const ownInterval=qDiv(qFromInt(f.toOwnInterval),qFromInt(1000));
  const firstFrame=Number.isSafeInteger(f.keyFrameDatas?.[0]?.fields?.frame)&&f.keyFrameDatas[0].fields.frame>=0?
    f.keyFrameDatas[0].fields.frame:0;
  let elapsed=null,total=0,last=qFromFloat(lastInjectTimeSeconds),frame=-1;
  const seen=new Set();
  return update=>{
    if(!update.id||seen.has(update.id)||!Number.isInteger(update.frameIndex)||update.frameIndex<frame||
        update.frameIndex<instruction.startFrame||update.frameIndex>instruction.endFrame||
        !Number.isFinite(update.fixedDeltaSeconds)||update.fixedDeltaSeconds<=0||
        !Number.isInteger(update.timeMs)||update.timeMs<0||typeof update.targetEligible!=='boolean'||
        typeof update.reachedOwnPhase!=='boolean'||!Array.isArray(update.sourceSequencePath)||!update.sourceSequencePath.length||
        !update.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error('CN KeyFrame execution position invalid');
    seen.add(update.id);frame=update.frameIndex;
    const localFrame=frame-instruction.startFrame;
    if(localFrame<firstFrame){
      return {targetAdmitted:false,targetElements:[],ownReceipts:[],beforeFirstKeyframe:true,
        ...(update.contactAdmission?{contactAdmission:update.contactAdmission}:{}),
        targetElapsedQ16:elapsed?.toString()??null,totalCount:total,lastOwnInjectTimeSeconds:qToNumber(last)};
    }
    let targetAdmitted=false;
    if(update.reachedOwnPhase&&update.targetEligible&&!(f.maxTotalCount>0&&total>=f.maxTotalCount)) {
      if(elapsed===null) {elapsed=0n;targetAdmitted=true;}
      else if(elapsed<interval) elapsed+=qFromFloat(update.fixedDeltaSeconds);
      else {elapsed-=interval;targetAdmitted=true;}
    }
    if(targetAdmitted) total++;
    const now=qFromFloat(Math.fround(Math.fround(frame)*Math.fround(update.fixedDeltaSeconds)));
    const ownReceipts=[];
    // InjectToTargetKeyFrameBehavior.InjectToTargets wraps both target injection
    // and m_lastInjectTime/ToOwn injection inside if (m_localLockTargets.Count > 0).
    if(update.reachedOwnPhase&&update.targetEligible&&(now-last>=ownInterval||last<0n)) {
      last=now;
      const count=Math.min(f.toOwnMaxCount,targetAdmitted?1:0);
      for(let index=0;index<count;index++) ownReceipts.push({id:`${update.id}:own:${index}`,actorId,actionId,controlId,formIndex,
        ordinal:instruction.ordinal,frameIndex:frame,timeMs:update.timeMs,
        sourceSequencePath:[...update.sourceSequencePath,1,index],ownInjectionAdmitted:true,
        consumePackCanConsume:true,consumePackTargetAdmitted:targetAdmitted});
      if(nativeSkillId!=null)for(const receipt of ownReceipts)receipt.nativeSkillId=nativeSkillId;
    }
    return {targetAdmitted,targetElements:targetAdmitted?structuredClone(instruction.targetElements):[],ownReceipts,
      ...(update.contactAdmission?{contactAdmission:update.contactAdmission}:{}),
      targetElapsedQ16:elapsed?.toString()??null,totalCount:total,lastOwnInjectTimeSeconds:qToNumber(last)};
  };
}
