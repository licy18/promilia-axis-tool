import {qFromFloat,qFromInt,qDiv} from './verifiedCombatFormulaRuntime';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {resolveCnBoxContacts} from './cnCollisionGeometry';
import {sampleCnFreezeCurve,advanceCnNativeFrameBudget} from './cnNativeCurve';
import {createCnFreezeClock} from './cnFreezeClock';

// Current InjectToTargetKeyFrameBehavior.InjectToTargets, 16cebe0.
// Contacts are the native filtered/ordered target list, not keyframe samples.
// This stage performs count/interval admission, not geometric intersection.
export function compileCnCollisionCandidates({scenario,instances,updates,candidates,freezeClock=null}) {
  if(!Array.isArray(instances)||!Array.isArray(updates)||!Array.isArray(candidates))
    throw new Error('CN collision instances, updates and candidate packets required');
  const states=new Map(),packets=new Map(),consumed=new Set(),accepted=[],journal=[],seenUpdates=new Set(),freezeRequests=[];
  if(freezeClock&&freezeClock.controlEffects!=='none') throw new Error('CN freeze control effects are not bound');
  const freezing=freezeClock?createCnFreezeClock():null;
  let previousEvent=null;
  const pathValid=p=>Array.isArray(p)&&p.length>0&&p.every(n=>Number.isSafeInteger(n)&&n>=0);
  for(const instance of instances) {
    const f=instance.behavior?.data?.fields,source=instance.behavior?.source;
    const occurrence=instance.occurrence;
    if(!instance.id||states.has(instance.id)||instance.build!==(scenario.build??'2160028')||
        source?.type!=='ConfigInjectToTargetKeyFrameBehaviorData'||!source.assetPath||typeof source.localId!=='string'||
        !scenario.actions.some(a=>a.id===instance.actionId&&a.actorId===instance.actorId)||
        !f||![f.interval,f.maxTargetCount,f.maxTotalCount].every(n=>Number.isSafeInteger(n)&&n>=0)||
        !Array.isArray(f.elementBaseDatas)||f.elementList?.length||f.detectCountStructs?.length)
      throw new Error('unsupported CN collision instance or native source');
    if(!occurrence||occurrence.sourceKey!==`${source.assetPath}|${source.localId}`||occurrence.trackMuted!==false||
        !Number.isSafeInteger(instance.formIndex)||!occurrence.formIndices?.includes(instance.formIndex)||
        !Number.isSafeInteger(f.startFrame)||!Number.isSafeInteger(f.frameCount)||f.frameCount<0||
        occurrence.startFrame!==f.startFrame||occurrence.endFrame!==f.startFrame+f.frameCount||
        instance.startedAtFrame!==f.startFrame)
      throw new Error('CN collision requires selected native form and exact behavior Start frame');
    if(!Number.isSafeInteger(f.keyFrameDatas?.[0]?.fields?.frame)||f.keyFrameDatas[0].fields.frame<0)
      throw new Error('CN collision requires the native first geometry keyframe');
    states.set(instance.id,{...instance,fields:f,interval:qDiv(qFromInt(f.interval),qFromInt(1000)),
      count:0,elapsed:new Map(),updateIndex:0,lastTime:-1,lastPath:null,lastFrame:f.startFrame});
    if(instance.actionClock) {
      if(!Number.isSafeInteger(instance.actionClock.frameIndex)||instance.actionClock.frameIndex!==f.startFrame-1||
          !Number.isFinite(instance.actionClock.remainderSeconds)||instance.actionClock.remainderSeconds<0)
        throw new Error('CN action clock requires explicit pre-start native frame and remainder');
      states.get(instance.id).clock={...instance.actionClock};
      states.get(instance.id).lastFrame=instance.actionClock.frameIndex;
    }
  }
  for(const packet of candidates) {
    if(!packet.hitKey||packets.has(packet.hitKey)||!states.has(packet.collisionInstanceId))
      throw new Error('CN collision candidate requires unique hit and bound instance');
    packets.set(packet.hitKey,packet);
  }
  for(const rawUpdate of updates) {
    let update=rawUpdate;
    if(freezing) {
      if(!update.id||seenUpdates.has(update.id)||!Number.isInteger(update.timeMs)||update.timeMs<0||update.timeMs>scenario.time.durationMs||
          !pathValid(update.sourceSequencePath)||previousEvent&&(update.timeMs<previousEvent.timeMs||
          update.timeMs===previousEvent.timeMs&&compareSourceSequencePaths(update.sourceSequencePath,previousEvent.sourceSequencePath)<=0))
        throw new Error('CN freeze and action updates require global native source ordering');
      previousEvent=update;
      if(['freeze-tick','freeze-release'].includes(update.kind)) {
        if(!(update.entityKind==='actor'?scenario.actors.some(a=>a.id===update.entityId):update.entityKind==='enemy'&&scenario.enemy.id===update.entityId))
          throw new Error('CN freeze update entity missing');
        const args={...update,kind:update.entityKind,id:update.entityId};
        const result=update.kind==='freeze-tick'?freezing.tick(args):freezing.release(args);
        seenUpdates.add(update.id);journal.push({reason:update.kind,updateId:update.id,entityId:update.entityId,...result});continue;
      }
    }
    const state=states.get(update.instanceId);
    if(state?.clock) {
      if(update.frameIndex!=null||!update.nativeClock) throw new Error('CN computed frame cannot mix an explicit frame index');
      if(freezing&&update.nativeClock.entityScale!=null) throw new Error('CN live freeze clock cannot mix a manual entity scale');
      const entityScale=freezing?freezing.entityScale({...update.nativeClock,kind:'actor',id:state.actorId}):update.nativeClock.entityScale;
      const step=advanceCnNativeFrameBudget({...update.nativeClock,entityScale,remainderSeconds:state.clock.remainderSeconds,
        fixedDeltaSeconds:update.fixedDeltaSeconds,kind:'action'});
      if(step.steps>1) throw new Error('CN catch-up collision requires per-step pose and source ordering');
      state.clock.frameIndex+=step.steps;state.clock.remainderSeconds=step.remainderSeconds;
      update={...update,frameIndex:state.clock.frameIndex,noFrameAdvance:step.steps===0};
      journal.push({reason:'action-frame-budget',updateId:update.id,instanceId:state.id,...step,entityScale,frameIndex:update.frameIndex});
    } else if(update.nativeClock) throw new Error('CN native clock has no bound instance clock');
    if(update.geometry) {
      if(!state||update.contacts!=null) throw new Error('CN geometry cannot mix supplied contacts');
      const resolved=resolveCnBoxContacts({behavior:state.behavior,geometry:update.geometry,frameIndex:update.frameIndex});
      // Validate every candidate, including misses, through the same identity
      // checks below. A geometric miss consumes no contact timer or hit count.
      update={...update,contacts:update.geometry.targets.map(t=>({targetId:t.targetId,hitKeys:t.hitKeys,
        geometricMiss:!resolved.checks.find(c=>c.targetId===t.targetId).overlaps}))};
      journal.push({updateId:update.id,instanceId:state.id,reason:'box-query',...resolved});
    }
    if(!state||!update.id||seenUpdates.has(update.id)||update.updateIndex!==state.updateIndex||
        !Number.isInteger(update.timeMs)||update.timeMs<0||update.timeMs>scenario.time.durationMs||
        !pathValid(update.sourceSequencePath)||!Number.isFinite(update.fixedDeltaSeconds)||update.fixedDeltaSeconds<0||
        !Number.isFinite(Math.fround(update.fixedDeltaSeconds))||!Array.isArray(update.contacts)||
        update.timeMs<state.lastTime||update.timeMs===state.lastTime&&compareSourceSequencePaths(update.sourceSequencePath,state.lastPath)<=0)
      throw new Error('CN collision update requires ordered native clock, sequence and contiguous index');
    if(!Number.isSafeInteger(update.frameIndex)||update.frameIndex<state.lastFrame||
        (!update.noFrameAdvance&&update.frameIndex<state.fields.startFrame)||update.frameIndex>state.fields.startFrame+state.fields.frameCount)
      throw new Error('CN collision update outside active behavior frame window');
    state.lastFrame=update.frameIndex;
    if(!update.noFrameAdvance&&update.contacts.length&&update.frameIndex-state.fields.startFrame<state.fields.keyFrameDatas[0].fields.frame)
      throw new Error('CN collision contact precedes first geometry keyframe');
    seenUpdates.add(update.id);state.updateIndex++;state.lastTime=update.timeMs;state.lastPath=update.sourceSequencePath;
    const dt=qFromFloat(update.fixedDeltaSeconds);
    if(dt>9223372036854775807n) throw new Error('CN collision fixed delta overflow');
    let admittedThisUpdate=0;const targets=new Set();
    for(const contact of update.contacts) {
      if(contact.targetId!==scenario.enemy.id||targets.has(contact.targetId)||!Array.isArray(contact.hitKeys)||!contact.hitKeys.length)
        throw new Error('CN collision requires unique current-enemy filtered contacts');
      targets.add(contact.targetId);
      const bound=contact.hitKeys.map(key=>{
        const packet=packets.get(key);
        if(!packet||packet.incomingDamage||consumed.has(key)||packet.collisionInstanceId!==update.instanceId||packet.actorId!==state.actorId||
            packet.actionId!==state.actionId||packet.targetId!==contact.targetId||packet.timeMs!==update.timeMs||
            !pathValid(packet.sourceSequencePath)||compareSourceSequencePaths(packet.sourceSequencePath,update.sourceSequencePath)<=0||
            !state.fields.elementBaseDatas.some(ref=>ref.assetPath===packet.sourceIdentity?.asset&&ref.localId===packet.sourceIdentity?.localId))
          throw new Error('CN collision packet does not match its native contact/source');
        consumed.add(key);return packet;
      });
      let reason=null;
      if(update.noFrameAdvance) reason='no-action-frame';
      else if(contact.geometricMiss) reason='geometry-miss';
      else if(state.fields.maxTotalCount>0&&state.count>=state.fields.maxTotalCount) reason='total-count';
      else if(state.fields.maxTargetCount>0&&admittedThisUpdate>=state.fields.maxTargetCount) reason='update-target-count';
      else if(!state.elapsed.has(contact.targetId)) state.elapsed.set(contact.targetId,0n);
      else {
        const elapsed=state.elapsed.get(contact.targetId);
        if(elapsed<state.interval) {
          if(elapsed+dt>9223372036854775807n) throw new Error('CN collision elapsed overflow');
          state.elapsed.set(contact.targetId,elapsed+dt);reason='contact-interval';
        } else state.elapsed.set(contact.targetId,elapsed-state.interval);
      }
      if(!reason) {
        state.count++;admittedThisUpdate++;
        accepted.push(...bound.map(packet=>({...packet,sourceIdentity:{...packet.sourceIdentity,
          collisionInstanceId:state.id,collisionUpdateId:update.id,collisionBehaviorSource:state.behavior.source}})));
        for(const element of state.freezeElements??[]) {
          const fields=element.data?.fields,source=element.source;
          if(source?.type!=='ConfigTFreezeFrameElementParams'||!state.fields.elementBaseDatas.some(ref=>
              ref.assetPath===source.assetPath&&ref.localId===source.localId)||fields.interpolateFrameCount!==0)
            throw new Error('CN freeze request requires a bound native freeze element');
          const curve=fields.timeScaleCurve?.fields;
          const initial=sampleCnFreezeCurve(curve,fields.freezeFrameCount,fields.freezeFrameCount);
          const request={instanceId:state.id,updateId:update.id,timeMs:update.timeMs,actorId:state.actorId,targetId:contact.targetId,
            source,frameCount:fields.freezeFrameCount,curve,curveAtProgressZero:initial,
            freezeSource:fields.freezeSource,freezeTarget:fields.freezeTarget,
            sourceIgnoreGlobalScale:fields.freezeSourceIgnoreGlobalScale,targetIgnoreGlobalScale:fields.freezeTargetIgnoreGlobalScale,
            appliedToClock:!!freezing};
          if(freezing) {
            if(!state.clock) throw new Error('CN freeze feedback requires action clock binding');
            request.admissions=[];
            for(const [kind,id,enabled,ignoreGlobalScale] of [['actor',state.actorId,fields.freezeSource,fields.freezeSourceIgnoreGlobalScale],
              ['enemy',contact.targetId,fields.freezeTarget,fields.freezeTargetIgnoreGlobalScale]])
              if(enabled) request.admissions.push({kind,id,...freezing.start({kind,id,frameCount:fields.freezeFrameCount,curve,ignoreGlobalScale})});
          }
          freezeRequests.push(request);
        }
      }
      journal.push({updateId:update.id,instanceId:state.id,targetId:contact.targetId,hitKeys:[...contact.hitKeys],
        actorId:state.actorId,actionId:state.actionId,timeMs:update.timeMs,sourceSequencePath:[...update.sourceSequencePath],
        frameIndex:update.frameIndex,localFrame:update.frameIndex-state.fields.startFrame,
        admitted:!reason,reason:reason??'admitted',totalCount:state.count,
        elapsedQ16:state.elapsed.get(contact.targetId)?.toString()??null});
    }
  }
  if(consumed.size!==packets.size) throw new Error('CN collision candidate has no contact update');
  return {packets:accepted,journal,freezeRequests};
}
