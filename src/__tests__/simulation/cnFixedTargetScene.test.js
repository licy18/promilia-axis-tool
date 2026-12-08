import {it,expect} from 'vitest';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import falan from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import miti from '../../data/generated/cn-character-sources/cnCharacterSource_108001.json';
import maple from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import {createCnTargetElementState,projectCnTargetPresentationSource} from '../../simulation/mechanics/cnTargetElementState';
import {compileCnTargetInjectionPackets} from '../../simulation/mechanics/cnTargetInjectionPackets';
const objects=[...new Map([...ruby.objects,...falan.objects,...xiaoyu.objects,...miti.objects,...maple.objects].map(object=>[object.key,object])).values()];
const formulas=ruby.formulas.map(formula=>formula.nativeProgram??formula),snapshot=ruby.sourceSnapshotId;
const node=id=>objects.find(object=>object.data.fields.elementConfigId===id);
const scenario={sourceSnapshot:{id:snapshot},actors:[{id:'a',characterId:101010}],enemy:{id:'boss'},actions:[{id:'hit',actorId:'a'}],time:{durationMs:1000,unit:'ms',fps:60}};
const binding={policy:'declared-empty-target-element-reference',sourceSnapshotId:snapshot,targetId:'boss',abnormalResistance:0,
  randomSource:{policy:'seeded-reference',seed:12345},updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:snapshot},
  displacementReference:{policy:'fixed-target-position-reference',targetId:'boss',entityType:'Monster',position:{x:0,y:0,z:2},positionApplied:false,movementStateApplied:false,geometryObserved:false}};
const event={id:'hit',actorId:'a',actionId:'hit',timeMs:0,sourceSequencePath:[0,2]};
const make=(policy=binding,scope=scenario)=>createCnTargetElementState({scenario:scope,binding:policy,objects,formulas});

it.each([103002258,103002206,111001040])('records actual displacement %s and removes its state while keeping the fixed target pose',id=>{
  const state=make(),source=node(id);expect(state.inject(event,source)).toMatchObject({handled:true,admitted:true,positionApplied:false});state.finish();
  const applied=state.journal.find(row=>row.kind==='target-displacement-fixed-reference');
  expect(applied).toMatchObject({sourceDurationMs:source.data.fields.durationTime,displacementType:source.data.fields.displacementType.rawValue,
    positionApplied:false,movementStateApplied:false,geometryObserved:false});
  expect(applied.reference.position).toEqual({x:0,y:0,z:2});expect(state.commands).toHaveLength(2);
  expect(state.commands[1]).toMatchObject({operation:'remove',timeMs:100});expect(state.pending).toEqual([]);
});
it('does not execute target pull without the explicit Monster/fixed reference and leaves KeyFrame displacement unresolved',()=>{
  expect(make({...binding,displacementReference:undefined}).inject(event,node(103002258)).handled).toBe(false);
  expect(make({...binding,displacementReference:{...binding.displacementReference,entityType:'Hero'}}).inject(event,node(103002258)).handled).toBe(false);
  const unknown=structuredClone(node(103002258));unknown.data.fields.displacementType.rawValue=2;
  expect(make().inject(event,unknown).handled).toBe(false);
});
it('does not fabricate an expiration outside a short observed prefix',()=>{
  const state=make(binding,{...scenario,time:{...scenario.time,durationMs:40}});state.inject(event,node(111001040));state.finish();
  expect(state.commands).toHaveLength(1);expect(state.commands[0].sourceIdentity.elementLifetime.expiresAtMs).toBeNull();
});
it('preserves actual Maple Line displacement when unused KeyFrame configuration is also present',()=>{
  const source=node(199008122);expect(source.data.fields.KeyFrameDatas.length).toBeGreaterThan(0);
  expect(source.data.fields.displacementType.rawValue).toBe(0);expect(make().inject(event,source)).toMatchObject({handled:true,positionApplied:false});
});
it('identifies the actual shake source in a packet path without numeric target state and keeps control Fx unsupported',()=>{
  const source=node(101010002),ref={sourceKey:source.key,resolved:true,elementId:101010002,type:source.source.type};
  const result=compileCnTargetInjectionPackets({scenario,skillBindings:{catalog:{ownerKey:'hero:101010'}},
    binding:{objects:[source],formulas:[],events:[{...event,targetAdmitted:true,targetElements:[ref]}],contextsByActor:{a:{damage:{}}}}});
  expect(result.packets).toEqual([]);expect(result.unhandled).toEqual([]);
  expect(result.journal).toMatchObject([{kind:'target-presentation-source',presentationKind:'camera-shake',presentationRendered:false,numericalSideEffects:false}]);
  const control=structuredClone(source);control.data.fields.fxElementType.rawValue=4;
  expect(projectCnTargetPresentationSource(event,control)).toBeNull();
});
it('records the actual Flash kind without reclassifying knock-up or an unknown state as harmless presentation',()=>{
  const flash=node(1000);expect(projectCnTargetPresentationSource(event,flash)).toMatchObject({presentationKind:'hit-flash',executed:false,numericalSideEffects:false});
  const changed=structuredClone(flash);changed.data.fields.stateType=1;expect(projectCnTargetPresentationSource(event,changed)).toBeNull();
});
