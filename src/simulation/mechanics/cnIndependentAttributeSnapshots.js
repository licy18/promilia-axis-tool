import {resolveActiveEffectsAt} from '../runtime/effectRuntimeTimeline';

// InitIndependentData -> CloneBattlePropertyTo -> BattlePropertyData.CopyData
// copies scalar values and dynamic tag/value dictionaries. Owner buff lifetimes
// are not copied as live subscriptions to the new entity.
export function compileCnIndependentAttributeSnapshots({requests,effectTimeline,policy,capturePetItemAttributes}) {
  const byId=new Map(),journal=[];
  if(policy?.attributeSnapshotPolicy==null)return {byId,journal};
  if(policy.policy!=='preloaded-shared-world-reference'||policy.attributeSnapshotPolicy!=='creation-actor-battle-properties')
    throw new Error('CN independent attribute snapshot policy is not bound');
  for(const request of requests) {
    if(!request.instanceId||byId.has(request.instanceId)||request.instancePending||!request.actorId||
        !Number.isInteger(request.timeMs)||request.timeMs<0||!Array.isArray(request.sourceSequencePath)||!request.sourceSequencePath.length)
      throw new Error('CN independent property snapshot requires executed birth and source order');
    const petOwner=request.origin?.nativePetInstanceId;
    let effects=structuredClone(resolveActiveEffectsAt(effectTimeline,request.timeMs,{targetKind:'actor',targetId:petOwner??request.actorId,
      calculatorOnly:true,settlingSourceSequencePath:request.sourceSequencePath}));
    // OnCalculateDamage applies and resets its scalar only within that hit;
    // CloneBattlePropertyTo does not clone its owning event subscription.
    effects=effects.map(effect=>({...effect,modifiers:(effect.modifiers??[]).filter(modifier=>!modifier.calculationCondition)}));
    if(request.kind==='summoned-item-cast')effects=effects.map(effect=>({...effect,
      modifiers:(effect.modifiers??[]).filter(modifier=>!modifier.propertyTags?.length)}));
    const modifiers=effects.flatMap(effect=>(effect.modifiers??[]).filter(m=>m.kind==='battle-property').map(m=>({
      effectId:effect.effectId,attributeId:m.attributeId,bucket:m.bucket,valueRaw:m.valueRaw,
      stacks:effect.stacks,scaleWithStacks:m.scaleWithStacks===true,propertyTags:m.propertyTags??[]})));
    const attributes=petOwner?capturePetItemAttributes(request,effects):null;
    const snapshot={id:`${request.instanceId}:properties`,instanceId:request.instanceId,actorId:request.actorId,kind:request.kind,
      timeMs:request.timeMs,sourceSequencePath:[...request.sourceSequencePath],
      policy:request.kind==='summoned-item-cast'?request.attributeSnapshotPolicy:policy.attributeSnapshotPolicy,modifiers,
      ...(attributes?{ownerEntityId:petOwner,attributes}:{})};
    byId.set(request.instanceId,{...snapshot,effects:attributes?[]:effects});journal.push(snapshot);
    request.attributeSnapshot=structuredClone(snapshot);
    request.creationPanelMeaning=attributes?'resolved-birth-properties':'base-context-plus-attribute-snapshot';
  }
  return {byId,journal};
}
