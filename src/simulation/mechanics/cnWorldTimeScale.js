import {sampleCnNativeCurveProgress} from './cnNativeCurve';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

const f=Math.fround,priorityBuckets=[0,0,0,1,1,2,0,1];
const nativeMask=value=>{
  if(typeof value==='bigint')return value;
  if(typeof value==='number'&&Number.isSafeInteger(value))return BigInt(value);
  if(typeof value==='string'&&/^-?\d+$/.test(value))return BigInt(value);
  throw new Error('CN time scale requires native camp/entity filter masks');
};
const finite=value=>{
  if(!Number.isFinite(value)||!Number.isFinite(f(value)))throw new Error('CN time scale requires finite float32 values');
  return f(value);
};

// Current TimeScaleManager: smallest bucket wins; within it the newest
// matching list entry wins. It does not multiply or take the minimum scale.
export function createCnTimeScaleManager({ignoreCameraScale=false}={}){
  if(typeof ignoreCameraScale!=='boolean')throw new Error('CN camera ignore state must be explicit');
  let index=1,localScale=1,commonCameraIgnored=false;
  const records=[],ignored=new Set();
  const sample=record=>record.forever?record.value:sampleCnNativeCurveProgress(record.curve,f(1-f(record.remaining/record.duration))).value;
  const select=(campType=0,entityType=0)=>{
    if(!Number.isInteger(campType)||campType<0||campType>31||!Number.isInteger(entityType)||entityType<0||entityType>63)
      throw new Error('CN time scale requires native camp/entity enum indices');
    let best=null;
    for(let i=records.length-1;i>=0;i--){const r=records[i];
      if(campType!==0&&(r.campMask&(1n<<BigInt(campType)))===0n||entityType!==0&&(r.entityMask&(1n<<BigInt(entityType)))===0n)continue;
      if(!best||r.bucket<best.bucket)best=r;
    }
    return best;
  };
  const add=(args,body)=>{
    if(!Number.isInteger(args.priority)||priorityBuckets[args.priority]===undefined)throw new Error('CN time-scale priority is not bound');
    const id=index++;records.push({id,bucket:priorityBuckets[args.priority],priority:args.priority,
      campMask:nativeMask(args.campMask),entityMask:nativeMask(args.entityMask),source:args.source??null,...body});return id;
  };
  return {
    setForever(args){return add(args,{forever:true,remaining:1,value:finite(args.value)});},
    setCurve(args){const duration=finite(args.durationSeconds),start=finite(args.startSeconds??0);
      if(duration<=1.401298464324817e-45)return -1;
      sampleCnNativeCurveProgress(args.curve,0);
      return add(args,{forever:false,duration,remaining:f(duration-start),curve:args.curve});},
    updateForever(id,value){const r=records.find(r=>r.id===id);if(r)r.value=finite(value);},
    remove(id){const r=records.find(r=>r.id===id);if(r)r.remaining=0;},
    setIgnore(entityId,value){if(!entityId||typeof value!=='boolean')throw new Error('CN ignore-global requires entity identity');
      if(value)ignored.add(entityId);else ignored.delete(entityId);},
    setCommonCameraIgnored(value){commonCameraIgnored=value;},
    isIgnored:entityId=>ignored.has(entityId),
    update(deltaSeconds){const delta=finite(deltaSeconds);if(delta<0)throw new Error('CN time-scale delta must be nonnegative');
      if(ignoreCameraScale||!records.length)return;
      for(let i=records.length-1;i>=0;i--){const r=records[i];if(!r.forever)r.remaining=f(r.remaining-delta);if(r.remaining<=0)records.splice(i,1);}
      const selected=select();localScale=selected?f(sample(selected)):1;},
    scale({campType=0,entityType=0,entityId=null,ignoreGlobal=false}={}){
      if(ignoreGlobal||ignored.has(entityId))return 1;const selected=select(campType,entityType);return selected?f(sample(selected)):1;},
    localScale:()=>localScale,
    snapshot:()=>({localScale,commonCameraIgnored,ignoredEntityIds:[...ignored],records:records.map(r=>({id:r.id,bucket:r.bucket,priority:r.priority,
      value:f(sample(r)),campMask:r.campMask.toString(),entityMask:r.entityMask.toString(),remainingSeconds:r.remaining,source:r.source}))}),
  };
}

export function readCnCullTimeScaleProfile(instruction){
  if(instruction?.behaviorType!=='ConfigCullEntityTimeScaleData')return null;
  const data=instruction.fields,curve=data?.animationCurve?.fields;
  if(!Number.isInteger(data?.frameCount)||data.frameCount<=0||!Number.isInteger(instruction.startFrame)||
    !Number.isInteger(instruction.endFrame)||instruction.endFrame<instruction.startFrame||
    typeof data.ignoreSelfTimeScale!=='boolean'||typeof data.ignoreCameraTimeScale!=='boolean'||
    !Number.isInteger(data.timeScalePriority?.rawValue)||priorityBuckets[data.timeScalePriority.rawValue]===undefined)
    throw new Error('CN Cull requires complete native timing and ignore fields');
  nativeMask(data.campTypeFilter?.rawValue);nativeMask(data.entityFilter);
  sampleCnNativeCurveProgress(curve,0);sampleCnNativeCurveProgress(curve,1);
  return {curve,startFrame:instruction.startFrame,endFrame:instruction.endFrame,frameCount:data.frameCount,
    priority:data.timeScalePriority.rawValue,campMask:data.campTypeFilter.rawValue,entityMask:data.entityFilter,
    ignoreSelf:data.ignoreSelfTimeScale,ignoreCamera:data.ignoreCameraTimeScale,sourceKey:instruction.sourceKey};
}

const cullOperations=operations=>operations.filter(o=>o.instruction?.behaviorType==='ConfigCullEntityTimeScaleData'&&o.executionAllowed!==false);
const phaseRank=op=>op.beforePostUpdate?0:{start:1,update:2,end:3}[op.phase];
const orderedCullOperations=operations=>cullOperations(operations).sort((a,b)=>{
  const base=compareSourceSequencePaths(a.sourceSequencePath.slice(0,-2),b.sourceSequencePath.slice(0,-2));
  // Interrupt has the entity path; native substeps append another index.
  // A shorter entity path must not sort its End before its last Update.
  return a.timeMs-b.timeMs||(base===0?phaseRank(a)-phaseRank(b)||a.ordinal-b.ordinal:
    compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
});

// The shared action world and the later element replay use this one native
// manager. Source operations enter only when the original player admits them.
export function createCnWorldTimeScaleSession({scenario,clock,ignoreCameraScale=false}){
  const stepMs=clock?.stepMs??20,endMs=scenario.time.durationMs;
  if(!Number.isSafeInteger(stepMs)||stepMs<1||stepMs>1000||!Number.isSafeInteger(endMs)||endMs<0)throw new Error('CN world time scale requires a native observation grid');
  const actions=new Map(scenario.actions.map(a=>[a.id,a])),profiles=new Map();
  const manager=createCnTimeScaleManager({ignoreCameraScale}),active=new Map(),snapshots=[],journal=[];
  const jointStarts=new Map((scenario.cnPostCounterInputDerivations??[]).flatMap(row=>row.jointStrike?[[row.timeMs,row.jointStrike]]:[]));
  let captured=null,currentTime=0,localTime=0,localDeltaSeconds=0,deltaSeconds=0;
  const recordFields=['id','bucket','priority','value','campMask','entityMask','source'];
  const capture=timeMs=>{
    const s=manager.snapshot();
    // Source records/identities are owned by this session. Remaining curve
    // duration is intentionally absent from the public snapshot; its sampled
    // value, removal, cached scale and ignore state still determine a change.
    if(captured&&s.localScale===captured.localScale&&s.commonCameraIgnored===captured.commonCameraIgnored&&
      s.ignoredEntityIds.length===captured.ignoredEntityIds.length&&s.ignoredEntityIds.every((id,i)=>id===captured.ignoredEntityIds[i])&&
      s.records.length===captured.records.length&&s.records.every((r,i)=>recordFields.every(key=>r[key]===captured.records[i][key])))return;
    captured={...s,records:s.records.map(({remainingSeconds,...r})=>r)};snapshots.push({timeMs,...captured});
  };
  const localTimes=[{timeMs:0,value:0,deltaSeconds:0}];capture(0);
  const observe=(operations,lifecycles=[])=>{
    if(!operations.length)return;
    const ordered=orderedCullOperations(operations);if(!ordered.length)return;
    const lives=new Map(lifecycles.map(l=>[l.actionId,l]));
    for(const op of ordered){
      if(op.executionAllowed!==true||op.timeMs!==currentTime||!Array.isArray(op.sourceSequencePath))
        throw new Error('CN Cull needs actual current source admission and ordering');
      if(!profiles.has(op.instruction))profiles.set(op.instruction,readCnCullTimeScaleProfile(op.instruction));
      const profile=profiles.get(op.instruction),life=lives.get(op.actionId),timeMs=currentTime,
        actorId=op.actorId??actions.get(op.actionId)?.actorId??life?.actorId,
        entityId=op.executionEntityId??op.independentInstanceId??actorId,
        key=JSON.stringify([entityId,op.actionId,op.formIndex,op.ordinal,op.sourceKey]);
      if(op.phase==='end'&&life?.playerStopApplied===false&&life.termination==='reference-observation-boundary'&&op.frameIndex<profile.endFrame)continue;
      if(op.phase==='start'){
        if(active.has(key)||profile.ignoreSelf&&!entityId)throw new Error('CN Cull caster or instance identity is missing');
        const id=manager.setForever({...profile,value:sampleCnNativeCurveProgress(profile.curve,0).value,
          source:{actionId:op.actionId,actorId,sourceKey:op.sourceKey}});
        active.set(key,{id,profile,entityId,lastFrame:null});
        if(profile.ignoreSelf)manager.setIgnore(entityId,true);if(profile.ignoreCamera)manager.setCommonCameraIgnored(true);
      }else{
        const entry=active.get(key);if(!entry)throw new Error(`CN Cull update/end has no native start: ${key} ${op.phase}@${op.timeMs} frame ${op.frameIndex}`);
        if(op.phase==='update'){
          if(!Number.isInteger(op.frameIndex))throw new Error('CN Cull needs its actual native frame');
          entry.lastFrame=op.frameIndex-profile.startFrame;
          manager.updateForever(entry.id,sampleCnNativeCurveProgress(profile.curve,f(f(entry.lastFrame)/f(profile.frameCount))).value);
        }else if(op.phase==='end'){
          if(entry.lastFrame===null)throw new Error('CN Cull end needs the observed last native update');
          manager.remove(entry.id);
          if(entry.lastFrame<profile.frameCount)manager.setCurve({...profile,durationSeconds:f(f(profile.frameCount)/f(60)),startSeconds:f(f(entry.lastFrame)/f(60)),
            source:{actionId:op.actionId,actorId,sourceKey:op.sourceKey,continuation:true}});
          manager.update(deltaSeconds);
          if(profile.ignoreSelf)manager.setIgnore(entityId,false);if(profile.ignoreCamera)manager.setCommonCameraIgnored(false);active.delete(key);
        }else throw new Error('CN Cull source phase is unknown');
      }
      journal.push({actionId:op.actionId,actorId,sourceKey:op.sourceKey,phase:op.phase,timeMs:op.timeMs,frameIndex:op.frameIndex,
        executionEntityId:entityId,formIndex:op.formIndex,ordinal:op.ordinal,
        campMask:String(profile.campMask),entityMask:String(profile.entityMask),priority:profile.priority,
        ignoreSelf:profile.ignoreSelf,sourceSequencePath:op.sourceSequencePath,localScale:manager.localScale()});
    }
    capture(currentTime);
  };
  const at=timeMs=>{if(!Number.isFinite(timeMs)||timeMs<0||timeMs>endMs)throw new Error('CN world clock query is outside observation');
    let lo=0,hi=snapshots.length;while(lo<hi){const mid=(lo+hi)>>>1;if(snapshots[mid].timeMs<=timeMs)lo=mid+1;else hi=mid;}return snapshots[Math.max(0,lo-1)];};
  const timeAt=timeMs=>{at(timeMs);let lo=0,hi=localTimes.length;while(lo<hi){const mid=(lo+hi)>>>1;if(localTimes[mid].timeMs<=timeMs)lo=mid+1;else hi=mid;}return localTimes[Math.max(0,lo-1)];};
  const result=()=>journal.length?{policy:'source-cull-manager-before-entities-reference',sourceSnapshotId:scenario.sourceSnapshot?.id,stepMs,endMs,journal,snapshots,
    localScaleAt:timeMs=>at(timeMs).localScale,
    localTimeAt:timeMs=>timeAt(timeMs).value,
    localDeltaAt:timeMs=>timeAt(timeMs).deltaSeconds,
    isIgnoredAt:({timeMs,entityId})=>at(timeMs).ignoredEntityIds.includes(entityId),
    entityScaleAt({timeMs,campType,entityType,entityId,ignoreGlobal=false}){
      const s=at(timeMs);if(ignoreGlobal||s.ignoredEntityIds.includes(entityId))return 1;
      let chosen=null;for(let i=s.records.length-1;i>=0;i--){const r=s.records[i];
        if(campType!==0&&(nativeMask(r.campMask)&(1n<<BigInt(campType)))===0n||entityType!==0&&(nativeMask(r.entityMask)&(1n<<BigInt(entityType)))===0n)continue;
        if(!chosen||r.bucket<chosen.bucket)chosen=r;
      }return chosen?.value??1;
    }}:null;
  return {observe,finish:result,
    beginFrame(timeMs){
      if(!Number.isSafeInteger(timeMs)||timeMs<=currentTime||timeMs>endMs)throw new Error('CN world time requires an increasing observed frame');
      deltaSeconds=f((timeMs-currentTime)/1000);currentTime=timeMs;
      // TimeManager precedes manager commit. Freeze uses this cached delta;
      // BaseElement later reads the new localScale instead.
      localDeltaSeconds=f(deltaSeconds*manager.localScale());localTime=f(localTime+localDeltaSeconds);
      localTimes.push({timeMs,value:localTime,deltaSeconds:localDeltaSeconds});manager.update(deltaSeconds);
      const joint=jointStarts.get(timeMs);
      if(joint){
        const sourceKey='ast_globalbattleconfig.asset:jointStrikeSkillSlowCurve';
        // SlowTimeAction uses JointStrikeSkill and the complement of Player.
        manager.setCurve({durationSeconds:joint.slowSeconds,curve:joint.slowCurve,priority:2,campMask:-5,entityMask:-1,
          source:{actionId:joint.actionId,actorId:joint.actorId,sourceKey}});
        journal.push({phase:'start',timeMs,actionId:joint.actionId,actorId:joint.actorId,executionEntityId:joint.actorId,
          sourceKey,sourceSequencePath:[timeMs/stepMs,0,Number.MAX_SAFE_INTEGER],priority:2,campMask:-5,entityMask:-1,ignoreSelf:false});
      }
      capture(timeMs);
    },
    localDeltaAt(timeMs){if(timeMs!==currentTime)throw new Error('CN live time query requires the current frame');return localDeltaSeconds;},
    elementDeltaAt(timeMs){if(timeMs!==currentTime)throw new Error('CN element time query requires the current frame');return f(deltaSeconds*manager.localScale());},
    isIgnoredAt({timeMs,entityId}){if(timeMs!==currentTime)throw new Error('CN live time query requires the current frame');return manager.isIgnored(entityId);},
    entityScaleAt({timeMs,...entity}){if(timeMs!==currentTime)throw new Error('CN live time query requires the current frame');return manager.scale(entity);},
  };
}

export function compileCnWorldTimeScale({scenario,operations=[],lifecycles=[],clock,multiplayerOnline=false,inKiBoBattle=false,ignoreCameraScale=false}){
  if(multiplayerOnline||inKiBoBattle)return null;
  const ops=orderedCullOperations(operations).filter(op=>op.timeMs<=scenario.time.durationMs);
  if(!ops.length&&!scenario.cnPostCounterInputDerivations?.some(row=>row.jointStrike&&row.timeMs<=scenario.time.durationMs))return null;
  const session=createCnWorldTimeScaleSession({scenario,clock,ignoreCameraScale}),endMs=scenario.time.durationMs,stepMs=clock?.stepMs??20;
  const points=new Set([0,endMs,...ops.map(op=>op.timeMs)]);for(let t=stepMs;t<endMs;t+=stepMs)points.add(t);
  let cursor=0;
  for(const timeMs of [...points].sort((a,b)=>a-b)){
    if(timeMs>0)session.beginFrame(timeMs);
    const batch=[];while(cursor<ops.length&&ops[cursor].timeMs===timeMs)batch.push(ops[cursor++]);
    session.observe(batch,lifecycles);
  }
  return session.finish();
}

export function bindCnWorldElementClock({scenario,binding,operations,lifecycles,targetElementState}){
  if(!binding?.nativeLayerState?.updateClock)return {binding,worldTimeScale:null};
  const worldTimeScale=compileCnWorldTimeScale({scenario,operations,lifecycles,clock:binding.nativeLayerState.updateClock});
  if(targetElementState)binding={...binding,targetElementState};
  if(!worldTimeScale)return {binding,worldTimeScale:null};
  const worldFields={elementTimeScalePolicy:worldTimeScale.policy,localTimeScaleAt:worldTimeScale.localScaleAt,localTimeAt:worldTimeScale.localTimeAt,worldTimeScale};
  return {worldTimeScale,binding:{...binding,nativeLayerState:{...binding.nativeLayerState,updateClock:{...binding.nativeLayerState.updateClock,
    ...worldFields},...(binding.nativeLayerState.sharedMarkClock?{sharedMarkClock:{...binding.nativeLayerState.sharedMarkClock,...worldFields}}:{})},
    ...(targetElementState?{targetElementState:{...targetElementState,updateClock:{...targetElementState.updateClock,...worldFields}}}:{})}};
}
