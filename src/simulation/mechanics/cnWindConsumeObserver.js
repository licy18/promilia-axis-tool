// AccumulatedConsumeElement.OnStackPointConsumed (05a01320) and
// BeforeExecute (059ff9c0). Lifecycle and controlling-hero observations are
// supplied by the execution scheduler; a trigger is not a granted stack.
export function createCnWindConsumeObserver() {
  const listeners=new Map(),journal=[],triggers=[],seen=new Set();
  return {
    journal,triggers,
    apply(event) {
      const f=event.element?.data?.fields,source=event.element?.source;
      const effect=f?.effectList?.[0]?.fields,ref=effect?.targetElementUID;
      if(!event.id||!event.actorId||listeners.has(event.id)||
          source?.type!=='ConfigTAccumulatedConsumeElementParams'||source.localId!=='0'||
          source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010219.asset'||
          f.elementConfigId!==101010219||f.combineType?.rawValue!==3||f.time!==150||f.countType?.rawValue!==0||f.consumeCount!==2||
          f.recordByElementType!==true||f.recorderDamageElementalType?.rawValue!==4||
          f.countConditionList?.length!==0||f.effectConditionList?.length!==0||
          f.effectList?.length!==1||effect.effectType?.rawValue!==0||effect.targetType?.rawValue!==100||
          ref?.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_750.asset'||ref.localId!=='0'||ref.null!==false)
        throw new Error('CN wind refund observer requires current accumulated-consume source');
      // Native initialization derives this flag from effectList.Count, overriding
      // the serialized isConsumeCount field.
      // OnExecuteNormalElement Cover (059e66d1..059e677b) removes and frees
      // the previous same-config instance before executing the new instance.
      // This is not AccumulatedConsumeElement.CopyTo's record inheritance path.
      for(const [id,previous] of listeners) if(previous.actorId===event.actorId&&!previous.pendingRemoval) {
        listeners.delete(id);
        journal.push({kind:'listener-covered',id,actorId:previous.actorId,replacementId:event.id,
          discardedEffectCount:previous.effectCount});
      }
      listeners.set(event.id,{...event,effectCount:0,effectEnabled:f.effectList.length>0,
        duration:0,totalTime:Math.fround(Math.fround(f.time)/Math.fround(1000)),pendingRemoval:false});
      journal.push({kind:'listener-applied',id:event.id,actorId:event.actorId,effectEnabled:true});
    },
    remove(id) {
      if(!listeners.has(id))throw new Error('CN wind refund removal requires an active listener');
      listeners.delete(id);journal.push({kind:'listener-removed',id});
    },
    update(event) {
      if(!event.actorId||typeof event.admitted!=='boolean'||
          !Number.isFinite(Math.fround(event.deltaSeconds))||event.deltaSeconds<0||
          !Number.isFinite(Math.fround(event.timeScale))||event.timeScale<0)
        throw new Error('CN wind listener update requires admitted native delta and time scale');
      if(!event.admitted)return;
      const delta=Math.fround(Math.fround(event.deltaSeconds)*Math.fround(event.timeScale));
      if(!Number.isFinite(delta))throw new Error('CN wind listener scaled delta overflow');
      for(const listener of listeners.values())if(listener.actorId===event.actorId&&!listener.pendingRemoval) {
        listener.duration=Math.fround(listener.duration+delta);
        if(!Number.isFinite(listener.duration))throw new Error('CN wind listener duration overflow');
        listener.pendingRemoval=listener.duration>=listener.totalTime;
        journal.push({kind:'listener-updated',id:listener.id,timeMs:event.timeMs,duration:listener.duration,
          totalTime:listener.totalTime,pendingRemoval:listener.pendingRemoval});
      }
    },
    lateUpdate(event) {
      if(!event.actorId)throw new Error('CN wind listener late update requires actor');
      for(const [id,listener] of listeners)if(listener.actorId===event.actorId&&listener.pendingRemoval) {
        listeners.delete(id);
        journal.push({kind:'listener-expired',id,actorId:listener.actorId,timeMs:event.timeMs,duration:listener.duration});
      }
    },
    consume(event) {
      if(!event.id||seen.has(event.id)||!Number.isInteger(event.oldPoint)||!Number.isInteger(event.newPoint)||
          event.oldPoint<0||event.oldPoint>5||event.newPoint<0||event.newPoint>5||
          !(typeof event.controllingActorId==='string'&&event.controllingActorId||event.controllingActorId===null&&
            event.controlSource==='source-player-switch-state-reference'&&typeof event.controllingEntityId==='string'&&event.controllingEntityId))
        throw new Error('CN wind refund callback requires stack delta and controlling hero');
      seen.add(event.id);
      const delta=event.oldPoint-event.newPoint;
      if(delta<=0)return [];
      const emitted=[];
      for(const listener of listeners.values()) {
        if(listener.actorId!==event.controllingActorId)continue;
        listener.effectCount+=delta;
        const beforeThreshold=listener.effectCount;
        if(listener.effectEnabled&&listener.effectCount>=2) {
          // One trigger per callback, followed by subtraction of the threshold.
          // Native code does not loop or clear the full remainder.
          const trigger={id:`${listener.id}:refund:${event.id}`,listenerId:listener.id,
            consumptionId:event.id,actorId:listener.actorId,actionId:listener.actionId,
            timeMs:event.timeMs,sourceSequencePath:event.sourceSequencePath,
            targetScope:'team',elementId:750,amount:1,
            sourceIdentity:listener.element.source,status:'pending-element-injection'};
          triggers.push(trigger);emitted.push(trigger);listener.effectCount-=2;
        }
        journal.push({kind:'consumption-observed',listenerId:listener.id,consumptionId:event.id,
          consumed:delta,beforeThreshold,remaining:listener.effectCount,triggered:beforeThreshold>=2});
      }
      return emitted;
    },
  };
}
