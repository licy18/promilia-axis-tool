import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-visitor-soul-2451868.json';
import formulas from '../../../fixtures/client-intake/cn-native-property-layers-2451868.json';
import {createCnEquipmentEventRuntime} from '../../simulation/mechanics/cnEquipmentEvents';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const profile=source.profiles[0],catalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[],gradeSkills:[profile]},
 scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:10000},actors:[{id:'a',characterId:101003},{id:'b',characterId:108002}],
  enemy:{id:'boss'},actions:[{id:'E',type:'skill',actorId:'a',startMs:0}]},
 packet=(timeMs,index)=>({hitKey:`ice-${index}`,actionId:'E',actorId:'a',targetId:'boss',timeMs,
  sourceSequencePath:[index+1],damage:{mode:'normal'}}),
 event=p=>({id:`before-${p.hitKey}`,eventType:1,ownerActorId:'a',sourceActionId:'E',hitKey:p.hitKey,timeMs:p.timeMs,
  battleTimeSeconds:p.timeMs/1000,sourceSequencePath:[...p.sourceSequencePath,0,2],targetId:'boss',targetKind:'enemy',
  calculationPhase:'before-output',elementTypes:[35],elementSourceActorId:'a'}),
 activation={skillId:1900980,skillEntryId:1900980,level:1,subSkillId:1900980,profile};
const runtime=ps=>createCnEquipmentEventRuntime({scenario,catalog,packets:new Map(ps.map(p=>[p.hitKey,p])),activationsByActor:new Map([['a',[activation]]])});
it('produces native requests for both actual recipients before the triggering output',()=>{
 const p=packet(100,0),r=runtime([p]).dispatch(event(p));expect(r.commands).toHaveLength(2);
 expect(r.commands.map(c=>c.targetId)).toEqual(['a','b']);
 for(const c of r.commands)expect(c).toMatchObject({sourceActorId:'a',timeMs:100,durationMs:6000,
  sourceIdentity:{nativeBeforeDamagePropertyEventId:event(p).id,causedByHitKey:p.hitKey,calculationPhase:'before-output'}});
});
it('requires the actual damage element and preserves the native 100ms trigger interval',()=>{
 const ps=[packet(100,0),packet(160,1),packet(220,2)],r=runtime(ps);
 expect(runtime([ps[0]]).dispatch({...event(ps[0]),elementTypes:[36]}).commands).toEqual([]);
 expect(r.dispatch(event(ps[0])).commands).toHaveLength(2);
 expect(r.dispatch(event(ps[1])).commands).toEqual([]);
 expect(r.dispatch(event(ps[2])).commands).toHaveLength(2);
});
it('uses the existing native receiver instances, Cover refresh and element-grid expiry',()=>{
 const element=source.records.find(o=>o.source.type==='ConfigTChangePropertyElementParams'),
  applications=[100,220].flatMap((timeMs,index)=>scenario.actors.map((actor,receiver)=>({id:`property-${index}-${actor.id}`,
   actorId:'a',actionId:'E',timeMs,sourceSequencePath:[index+1,0,2],element,randomSample:5000,
   nativeBeforeDamagePropertyEventId:`before-${index}`,targetEntityId:actor.id,executorEntityId:actor.id,
   receiverElementUpdateOrder:receiver,selfEntityId:actor.id,sourceEntityId:'a',loadoutActivation:activation,
   receiverPolicy:'source-before-damage-local-party-reference',ownedLevelParameters:{action:{skillId:1900980},rows:profile.overrides,
    skillDefinition:profile.nativeBeforeDamageProperty.skillDefinition,owned:{complete:true,levels:{1900980:1}}}}))),
  state=compileCnNativeLayerState({scenario,binding:{objects:source.records.filter(r=>r!==element),formulas:formulas.formulas,
   nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a','b'],
    actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},
    updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId}}},
   bound:{nativePropertyApplications:applications}}),timeline=createEffectRuntimeTimeline({scenario,generatedCommands:state.commands}),
  active=(id,timeMs)=>resolveActiveEffectsAt(timeline,timeMs,{targetKind:'actor',targetId:id,calculatorOnly:true,settlingSourceSequencePath:[999]});
 expect(state.unhandled).toEqual([]);
 expect(state.commands.filter(c=>c.operation==='apply').every(c=>c.sourceIdentity.elementConfigId===19009802)).toBe(true);
 expect(state.journal.filter(e=>e.kind==='native-element-expiry'&&e.applied).map(e=>e.elementId)).toEqual([19009802,19009802]);
 for(const id of ['a','b']){
  expect(active(id,221)).toHaveLength(1);expect(active(id,221)[0]).toMatchObject({stacks:1,modifiers:[{attributeId:229,valueRaw:120}]});
  expect(active(id,6101)).toHaveLength(1);expect(active(id,6241)).toEqual([]);
 }
 expect(state.journal.some(e=>e.reason==='superseded-element-expiry')).toBe(true);
});
it('keeps each source own level when two wearers replace the same party property',()=>{
 const element=source.records.find(o=>o.source.type==='ConfigTChangePropertyElementParams'),
  inputs=[{actor:'a',level:1,time:100},{actor:'b',level:5,time:200},{actor:'a',level:1,time:300}],
  applications=inputs.flatMap((input,index)=>scenario.actors.map((target,receiver)=>{
   const p=source.profiles[input.level-1];return {id:`owned-${index}-${target.id}`,actorId:input.actor,actionId:null,
    timeMs:input.time,sourceSequencePath:[index+1,0,2],element,randomSample:5000,nativeBeforeDamagePropertyEventId:`before-${index}`,
    sourceEntityId:input.actor,targetEntityId:target.id,selfEntityId:target.id,executorEntityId:target.id,
    receiverElementUpdateOrder:receiver,loadoutActivation:{...activation,level:input.level,profile:p},
    ownedLevelParameters:{action:{skillId:1900980},rows:p.overrides,skillDefinition:p.nativeBeforeDamageProperty.skillDefinition,
     owned:{complete:true,levels:{1900980:input.level}}}};})),
  state=compileCnNativeLayerState({scenario,binding:{objects:source.records.filter(r=>r!==element),formulas:formulas.formulas,
   nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a','b'],
    actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},
    updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId}}},bound:{nativePropertyApplications:applications}}),
  timeline=createEffectRuntimeTimeline({scenario,generatedCommands:state.commands}),
  active=(id,timeMs)=>resolveActiveEffectsAt(timeline,timeMs,{targetKind:'actor',targetId:id,calculatorOnly:true,settlingSourceSequencePath:[999]});
 expect(state.unhandled).toEqual([]);
 for(const id of ['a','b'])for(const [time,value,owner]of [[150,120,'a'],[250,240,'b'],[350,120,'a']]){
  expect(active(id,time)).toHaveLength(1);expect(active(id,time)[0]).toMatchObject({sourceActorId:owner,stacks:1,modifiers:[{attributeId:229,valueRaw:value}]});
 }
 expect(element.data.fields.formulaParams.fields.formulaParamValues[0]).toBe(97000);
});
