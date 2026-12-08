import {it,expect,vi} from 'vitest';
import source from '../../../fixtures/client-intake/cn-feather-soul-2451868.json';
import formulas from '../../../fixtures/client-intake/cn-native-property-layers-2451868.json';
import {createCnEquipmentEventRuntime} from '../../simulation/mechanics/cnEquipmentEvents';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createEffectRuntimeTimeline,resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const profile=source.profiles[0],catalog={kind:'cn-equipment-event-effects',build:'2160028',sets:[],gradeSkills:[profile]},
 scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:1000},actors:[{id:'a',characterId:109002}],enemy:{id:'boss'},
  actions:[{id:'H',type:'skill',actorId:'a',startMs:0}]},
 packet={hitKey:'source-heavy',actionId:'H',actorId:'a',targetId:'boss',timeMs:100,sourceSequencePath:[5],damage:{mode:'normal'}},
 event={id:'before-heavy',eventType:1,ownerActorId:'a',sourceActionId:'H',hitKey:packet.hitKey,timeMs:100,battleTimeSeconds:0.1,
  sourceSequencePath:[5,0,2],targetId:'boss',targetKind:'enemy',calculationPhase:'before-output',skillTags:[2],elementSourceActorId:'a'};
const activation={skillId:1900650,skillEntryId:1900650,level:1,subSkillId:1900650,profile};
const runtime=reader=>createCnEquipmentEventRuntime({scenario,catalog,packets:new Map([[packet.hitKey,packet]]),
 activationsByActor:new Map([['a',[activation]]]),readOwnerElementCountAt:reader});
it.each([[0,0,0],[1,1,0],[2,0,1],[0,2,1],[2,2,2]])('reads actual Self light %s / water %s before output (%s requests)',(light,water,count)=>{
 const reader=vi.fn(q=>q.elementId===950?light:water),r=runtime(reader).dispatch(event);
 expect(reader.mock.calls.map(([q])=>q.elementId)).toEqual([950,850]);
 expect(reader.mock.calls.every(([q])=>q.ownerActorId==='a'&&q.timeMs===100&&q.sourceSequencePath.join()===event.sourceSequencePath.join())).toBe(true);
 expect(r.commands).toHaveLength(count);expect(new Set(r.commands.map(c=>c.id)).size).toBe(count);
 for(const c of r.commands)expect(c).toMatchObject({targetId:'a',stackMode:'stack',maxStacks:1,
  sourceIdentity:{nativeBeforeDamagePropertyEventId:event.id,causedByHitKey:packet.hitKey,calculationPhase:'before-output'}});
 if(count===2)expect(new Set(r.commands.map(c=>c.effectId)).size).toBe(1);
});
it('requires a heavy tag even when both inventories meet their source formulas',()=>{
 const r=runtime(()=>2).dispatch({...event,skillTags:[1]});expect(r.commands).toEqual([]);expect(r.journal.every(e=>!e.passed)).toBe(true);
});
it('keeps unknown owner state unresolved instead of replacing it with zero',()=>{
 expect(()=>runtime(()=>undefined).dispatch(event)).toThrow('装配Self印记库存未解析');
 expect(()=>runtime(()=>{throw new Error('unbound native state');}).dispatch(event)).toThrow('unbound native state');
});
it('uses one native capped property and its grid expiry after two same-frame requests and a refresh',()=>{
 const element=source.records.find(o=>o.data.fields.elementConfigId===19006502),
  applications=[100,100,120].map((timeMs,index)=>({id:`property-${index}`,actorId:'a',actionId:'H',timeMs,
    sourceSequencePath:[timeMs/20,0,2,index],element,randomSample:5000,nativeBeforeDamagePropertyEventId:`before-${index}`,
    targetEntityId:'a',sourceEntityId:'a',selfEntityId:'a',loadoutActivation:activation,
    ownedLevelParameters:{action:{skillId:1900650},rows:profile.overrides,skillDefinition:profile.nativeBeforeDamageProperty.skillDefinition,
      owned:{complete:true,levels:{1900650:1}}}})),
  state=compileCnNativeLayerState({scenario,binding:{objects:source.records,formulas:formulas.formulas,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['a'],
      updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId}}},
    bound:{nativePropertyApplications:applications}}),
  timeline=createEffectRuntimeTimeline({scenario,generatedCommands:state.commands}),
  active=timeMs=>resolveActiveEffectsAt(timeline,timeMs,{targetKind:'actor',targetId:'a',calculatorOnly:true,settlingSourceSequencePath:[999]});
 expect(state.unhandled).toEqual([]);expect(active(101)).toHaveLength(1);expect(active(101)[0].stacks).toBe(1);
 expect(active(171)).toHaveLength(1);expect(active(171)[0].modifiers).toMatchObject([{attributeId:59,valueRaw:2400}]);
 expect(active(181)).toEqual([]);
 expect(state.journal.some(e=>e.reason==='superseded-element-expiry')).toBe(true);
});
