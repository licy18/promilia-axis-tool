import {advanceCnNativeFrameBudget,sampleCnFreezeCurve} from './cnNativeCurve';
const f=Math.fround;
export function createCnSharedFreezeWorld({entityFlags,initialTimeMs=0,timeScaleClock,readEntityTimeReference}) {
  const flagsKey=flags=>JSON.stringify(['actor','enemy'].flatMap(k=>[flags?.[k]?.ignoreEntityGlobalScale,flags?.[k]?.ignoreSelfTimeScale]));
  if(!Number.isSafeInteger(initialTimeMs)||initialTimeMs<0||
      ['actor','enemy',...(entityFlags?.bullet?['bullet']:[])].some(k=>typeof entityFlags?.[k]?.ignoreEntityGlobalScale!=='boolean'||typeof entityFlags?.[k]?.ignoreSelfTimeScale!=='boolean'))
    throw new Error('CN shared freeze world requires native entity flags and initial time');
  const flags=structuredClone(entityFlags),signature=flagsKey(flags),clock=createCnFreezeClock(),live=new Map(),journal=[];
  let currentTime=initialTimeMs,phase=null;
  const ignored=(id,timeMs)=>timeScaleClock?.isIgnoredAt({timeMs,entityId:id})??false;
  const entityGlobalScale=({kind,id,ignoreEntityGlobalScale=false})=>{
    if(!timeScaleClock)return 1;
    const entity=readEntityTimeReference?.({kind,id});
    if(!entity)throw new Error('CN world time requires the actual entity camp/type reference');
    return timeScaleClock.entityScaleAt({...entity,timeMs:currentTime,entityId:id,ignoreGlobal:ignoreEntityGlobalScale});
  };
  const fields=['timeMs','battleTimeSeconds','deltaSeconds','globalScale','globalDeltaSeconds','localDeltaSeconds','fixedDeltaSeconds','maxFixedUpdateFrame'];
  return {
    assertClockPolicy(value) {if(flagsKey(value)!==signature||value?.bullet&&
        ['ignoreEntityGlobalScale','ignoreSelfTimeScale'].some(key=>value.bullet[key]!==flags.bullet?.[key]))
      throw new Error('CN shared freeze world clock policy mismatch');},
    assertBirthTime(timeMs) {if(timeMs!==currentTime)throw new Error(`CN shared freeze session birth must match current world time (${timeMs} != ${currentTime})`);},
    start(source) {
      if(!flags[source.kind])throw new Error('CN shared freeze entity requires explicit clock flags');
      const result=clock.start(source);live.set(`${source.kind}|${source.id}`,{kind:source.kind,id:source.id});return result;
    },
    beginFrame(tick) {
      if(!Number.isSafeInteger(tick.timeMs)||tick.timeMs<=currentTime||phase&&tick.battleTimeSeconds<phase.battleTimeSeconds||
          !['battleTimeSeconds','deltaSeconds','globalScale','globalDeltaSeconds','localDeltaSeconds'].every(k=>Number.isFinite(tick[k])&&tick[k]>=0)||
          !Number.isFinite(tick.fixedDeltaSeconds)||tick.fixedDeltaSeconds<=0||!Number.isSafeInteger(tick.maxFixedUpdateFrame)||tick.maxFixedUpdateFrame<1)
        throw new Error('CN shared freeze phases require strictly increasing world time and native deltas');
      const results=[],localDeltaSeconds=timeScaleClock?.localDeltaAt(tick.timeMs)??tick.localDeltaSeconds;
      for(const [key,entity] of live) {
        const result=clock.tick({...entity,globalDeltaSeconds:tick.globalDeltaSeconds,localDeltaSeconds,
          ignoreEntityGlobalScale:flags[entity.kind].ignoreEntityGlobalScale||ignored(entity.id,tick.timeMs),fixedDeltaSeconds:tick.fixedDeltaSeconds,maxFixedUpdateFrame:tick.maxFixedUpdateFrame});
        results.push(Object.freeze({...entity,...result}));
        if(result.complete){clock.release(entity);live.delete(key);}
      }
      currentTime=tick.timeMs;
      phase=Object.freeze({...Object.fromEntries(fields.map(k=>[k,tick[k]])),
        ...(timeScaleClock?{nativeLocalDeltaSeconds:localDeltaSeconds}:{}),freezeTicks:Object.freeze(results)});
      journal.push(phase);return phase;
    },
    readPhase(token,tick) {
      if(token!==phase||!phase||fields.some(k=>tick[k]!==phase[k]))throw new Error('CN shared freeze requires the current matching world phase');
      return phase.freezeTicks.map(t=>({...t}));
    },
    entityGlobalScale,
    entityScale:args=>clock.entityScale({...args,...(timeScaleClock?{globalScale:entityGlobalScale(args)}:{})}),
    stateOf:args=>clock.stateOf(args),
    snapshot:()=>({timeMs:currentTime,active:live.size,phaseCount:journal.length}),
    journal:()=>journal.map(p=>({...p,freezeTicks:p.freezeTicks.map(t=>({...t}))})),
  };
}

export function createCnFreezeClock() {
  const states=new Map();
  const key=(kind,id)=>`${kind}|${id}`;
  return {
    start({kind,id,frameCount,curve,ignoreGlobalScale,interpolateFrameCount=-1}) {
      if(!['actor','enemy','bullet'].includes(kind)||!id||!Number.isInteger(frameCount)||frameCount<=0||frameCount>2147483647||typeof ignoreGlobalScale!=='boolean'||
          !Number.isSafeInteger(interpolateFrameCount))
        throw new Error('CN freeze start requires explicit entity and source flags');
      const old=states.get(key(kind,id));
      if(old?.complete) throw new Error('CN completed freeze object requires native release before recreation');
      if(old&&frameCount<old.remaining) return {accepted:false,reason:'shorter-than-remaining',remaining:old.remaining,activeInterpolateFrameCount:old.interpolateFrameCount};
      const scale=sampleCnFreezeCurve(curve,frameCount,frameCount).value;
      // Native FreezeObject.Start (>=) overwrites iFrame/flags/frameCount/currentFreezeFrameCount
      // in place without advancing or consuming a frame in UpdateFreezeFrame().
      states.set(key(kind,id),{remaining:frameCount,total:frameCount,curve,ignoreGlobalScale,interpolateFrameCount,
        remainderSeconds:old?.remainderSeconds??0,scale,complete:false});
      return {accepted:true,remaining:frameCount,scale,interpolateFrameCount,
        ...(old?{replacedExisting:true,previousRemaining:old.remaining,previousInterpolateFrameCount:old.interpolateFrameCount}:{})};
    },
    tick({kind,id,globalDeltaSeconds,localDeltaSeconds,ignoreEntityGlobalScale,fixedDeltaSeconds,maxFixedUpdateFrame}) {
      const state=states.get(key(kind,id));
      if(!state||state.complete||typeof ignoreEntityGlobalScale!=='boolean'||
          ![globalDeltaSeconds,localDeltaSeconds].every(v=>Number.isFinite(v)&&v>=0))
        throw new Error('CN freeze tick requires a live object and native clock selection');
      if(state.remaining<=0) {
        state.complete=true;state.scale=1;
        return {remaining:state.remaining,scale:1,complete:true,steps:0};
      }
      const step=advanceCnNativeFrameBudget({kind:'freeze',deltaSeconds:state.ignoreGlobalScale||ignoreEntityGlobalScale?globalDeltaSeconds:localDeltaSeconds,
        remainderSeconds:state.remainderSeconds,entityScale:1,fixedDeltaSeconds,maxFixedUpdateFrame});
      state.remainderSeconds=step.remainderSeconds;state.remaining-=step.steps;
      state.scale=state.remaining>0?sampleCnFreezeCurve(state.curve,state.remaining,state.total).value:1;
      return {...step,remaining:state.remaining,scale:state.scale,complete:false};
    },
    release({kind,id}) {
      if(!states.get(key(kind,id))?.complete) throw new Error('CN freeze release must follow native completion');
      states.delete(key(kind,id));
    },
    stateOf({kind,id}) {
      const state=states.get(key(kind,id));
      if(!state)return null;
      return {remaining:state.remaining,total:state.total,ignoreGlobalScale:state.ignoreGlobalScale,
        interpolateFrameCount:state.interpolateFrameCount,scale:state.scale,complete:state.complete};
    },
    entityScale({kind,id,globalScale,ignoreEntityGlobalScale,ignoreSelfTimeScale}) {
      if(!Number.isFinite(globalScale)||globalScale<0||typeof ignoreEntityGlobalScale!=='boolean'||typeof ignoreSelfTimeScale!=='boolean')
        throw new Error('CN entity clock requires native global factor and ignore flags');
      const local=ignoreSelfTimeScale?1:states.get(key(kind,id))?.scale??1;
      return ignoreEntityGlobalScale?f(local):f(f(globalScale)*f(local));
    },
  };
}
