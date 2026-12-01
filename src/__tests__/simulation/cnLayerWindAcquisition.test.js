import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-layer-wind-acquisition-2451868.json';
import {compileCnLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createThreeValueRuntimeStateSnapshots} from '../../simulation/runtime/threeValueRuntimeStateSnapshots';

const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:3000},
  actors:[{id:'a',characterId:102001,stats:{maxSp:100},initialEnergy:0}],
  actions:[{id:'Q',actorId:'a',type:'skill',startMs:0}],enemy:{id:'e',stats:{maxHp:100000}}};
const object=id=>source.objects.find(object=>object.data.fields.elementConfigId===id);
const event=index=>({id:`lily-wind-${index}`,build:'2160028',actorId:'a',sourceActorId:'a',actionId:'Q',timeMs:100+index*100,
  sourceSequencePath:[index+1,0],element:object(102001134),targets:[object(750)],formulas:source.formulas,
  selfHeroGrade:0,sourceHeroGrade:0,randomSample:5000,targetRandomSamples:{0:5000}});
const binding={objects:source.objects,formulas:source.formulas,commonMarkAcquisition:true,
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a'],initialWindCount:0}};
const query=(state,timeMs,path=[99])=>{
  const parameters=Array(26).fill(0);parameters[12]=750;
  return state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},
    actorId:'a',timeMs,sourceSequencePath:path,parameters});
};
it('routes actual Lily Stack injections to shared wind storage with strict ordering and the native cap',()=>{
  const result=compileCnLayerInjections({scenario,events:[event(0)],commonMarkAcquisition:true});
  expect(result.commands).toEqual([]);expect(result.commonMarkGains).toMatchObject([{element:'wind',amount:1}]);
  const state=compileCnNativeLayerState({scenario,binding,bound:{events:Array.from({length:6},(_,index)=>event(index))}});
  expect(query(state,100,[1,0])).toBe(0);expect(query(state,100,[1,1])).toBe(1);
  expect(query(state,700)).toBe(5);
  expect(()=>compileCnLayerInjections({scenario,events:[event(0)]})).toThrow('shared mark acquisition runtime');
});
it('applies the actual shared wind holding effect to final energy gains',()=>{
  const packets=[50,700].map((timeMs,index)=>({hitKey:`energy-${index}`,timeMs,sourceSequencePath:[20,index],
    actorId:'a',actionId:'Q',targetId:'e',sourceIdentity:{asset:'current-source-hit',localId:'0'},
    energy:{mode:'hit',recoverSp:10000,intervalAllowed:true}}));
  const runtime=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets,
    layerInjections:Array.from({length:6},(_,index)=>event(index)),
    automaticWindMarks:{policy:'admitted-acquisition-before-first-decay',initialWindCount:0,storageScope:'team',
      ownAdmissionPolicy:'source-own-receipts-no-extra-immunity-reference'}}});
  const deltas=packets.map(packet=>({id:packet.hitKey,actionId:'Q',actorId:'a',hitKey:packet.hitKey,timeMs:packet.timeMs,
    sourceSequencePath:packet.sourceSequencePath,trackKey:'selfEnergyChange',delta:999,applied:true,
    mechanismContext:{action:{actionId:'Q',actorId:'a',targetId:'e'},hit:{hitKey:packet.hitKey,timeMs:packet.timeMs},
      ownership:{energyOwnerActorId:'a',targetEnemyId:'e'}}}));
  const result=createThreeValueRuntimeStateSnapshots({scenario,appliedDeltas:deltas,threeValueMechanicsAdapterRegistry:runtime.registry});
  const values=result.snapshots.map(snapshot=>snapshot.after.selfEnergy.currentValue-snapshot.before.selfEnergy.currentValue);
  // Native Q16 division truncates 1.02 to 66846 / 65536.
  expect(values[0]).toBe(1);expect(values[1]).toBe(66846/65536);
});
it('does not guess shared inventory without the empty state declaration',()=>{
  const state=compileCnNativeLayerState({scenario,binding:{...binding,nativeLayerState:{...binding.nativeLayerState,initialWindCount:undefined}},bound:{}});
  expect(()=>query(state,100)).toThrow('declared shared empty mark state');
});
it('keeps shared Stack queries unknown after a real unimplemented native cast can mutate resources',()=>{
  const element=source.pendingMutator;
  const state=compileCnNativeLayerState({scenario,binding:{...binding,objects:[...binding.objects,element],
    receipts:[{id:'pending-cast',actorId:'a',actionId:'Q',timeMs:200,sourceSequencePath:[9,0]}]},
    bound:{events:[event(0)],unhandled:[{receiptId:'pending-cast',index:0,sourceKey:element.key,type:element.source.type}]}});
  expect(query(state,150)).toBe(1);
  expect(()=>query(state,201)).toThrow('unimplemented Buff effects');
});
