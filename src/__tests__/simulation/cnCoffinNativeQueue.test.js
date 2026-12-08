import {it,expect} from 'vitest';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const objects=[...new Map([...lan.objects,...lan.summonSource.objects].map(object=>[object.key,object])).values()];
const element=id=>objects.find(object=>object.data.fields.elementConfigId===id);
const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:lan.sourceSnapshotId},time:{durationMs:24000,fps:60},
  actors:[{id:'owner',characterId:101014},{id:'other',characterId:101010}],enemy:{id:'boss'},
  actions:[{id:'cast',actorId:'owner',skillId:10101412,type:'skill',startMs:0,endMs:24000}]};
const binding={objects,formulas:lan.formulas,randomSource:{policy:'seeded-reference',seed:142},
  coffinFreezeFeedback:{controlEffects:'none',phaseOrder:'freeze-before-action',completedPolicy:'release-before-action',enemyId:'boss',objects,
    entityFlags:{actor:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false},enemy:{ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false}}},nativeLayerState:{
  policy:'declared-empty-source-effect-reference',sourceSnapshotId:lan.sourceSnapshotId,actorIds:['owner','other'],
  updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:lan.sourceSnapshotId,stepMs:20}}};
const born=({id='item',grade=0,timeMs=100,destroyedAtMs=21100,...rest}={})=>({id,instanceId:id,actorId:'owner',actionId:'cast',unitId:480141,
  sourceSkillId:10101412,skillLevel:1,timeMs,sourceSequencePath:[Math.floor(timeMs/20),2,0],item:lan.summonSource.items[0],grade,
  resourceReadyAtMs:timeMs,destroyedAtMs,destructionReason:'source-lifetime',timeoutSkillId:48014106,capacitySkillId:48014109,
  lifecycleElementSources:lan.summonSource.nativeCoffin.lifecycleElementSources,
  resourceCallbackObserved:false,geometryObserved:false,policy:'source-coffin-preloaded-no-incoming-reference',...rest});
const application=(id,timeMs,grade=0,target='owner')=>({id:`${id}:${timeMs}`,actorId:'owner',targetEntityId:target,actionId:'cast',timeMs,
  sourceSequencePath:[Math.floor(timeMs/20),2,0],element:element(id),randomSample:5678,propertyChildSamples:{'injectElementDataList:0':5678},
  selfHeroGrade:grade,sourceHeroGrade:grade});
const layers=(state,id,timeMs,target='owner')=>state.resolveProperty({actorId:target,timeMs,sourceSequencePath:[Math.floor(timeMs/20),9],
  parameters:[0,id],item:{elementType:1,targetType:1,typeInt:-1,customInt:-1,prefix:1,isFilter:0}});
it('injects the real owner lifetime marker, emits the actual birth slot and removes it on StartDie',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeCoffinApplications:[born()],nativeBuffApplications:[application(480141024,21200)]}});
  expect(layers(state,480141024,120)).toBe(1);expect(layers(state,480141024,21120)).toBe(0);
  expect(layers(state,480141024,120,'other')).toBe(0);
  expect(layers(state,480141024,21220)).toBe(1); // DispelExist does not immunize future injections.
  expect(state.nativeCoffinCasts[0]).toMatchObject({slot:5,skillId:48014101,actorId:'owner',instanceId:'item',executionPending:true});
  expect(state.unhandled.some(event=>event.reason==='native-coffin-skill-program-pending')).toBe(true);
});
it('queries the original owner timeline for the Q marker instead of a separate agent inventory',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeBuffApplications:[application(101014087,0)],nativeCoffinApplications:[born()]}});
  expect(state.nativeCoffinCasts[0]).toMatchObject({slot:6,skillId:48014102});
});
it('uses live owner layer changes for periodic slots and six-grade upgrades',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeCoffinApplications:[born({grade:6})],
    nativeBuffApplications:[application(101014086,500,6),application(101014086,3600,6)]}});
  expect(layers(state,101014086,520)).toBe(1);expect(layers(state,101014086,3620)).toBe(2);
  expect(state.nativeCoffinCasts[0]).toMatchObject({slot:7,skillId:48014107});
  expect(state.nativeCoffinCasts.find(cast=>cast.reason==='source-periodic-layer-slot')).toMatchObject({slot:1,timeMs:3120});
  expect(state.nativeCoffinCasts.some(cast=>cast.reason==='source-periodic-layer-slot'&&cast.slot===2)).toBe(true);
  expect(state.buffJournal.some(row=>row.id.includes('101014137')&&row.admitted)).toBe(true);
  expect(state.buffJournal.some(row=>row.id.includes('101014129'))).toBe(false);
});
it('ends the old lifecycle at capacity replacement before admitting the new item',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeCoffinApplications:[
    born({id:'old',destroyedAtMs:5000,destructionReason:'source-capacity',destructionSourceSequencePath:[250,2,0]}),
    born({id:'new',timeMs:5000,destroyedAtMs:24000,sourceSequencePath:[250,2,1]})]}});
  expect(layers(state,480141024,5020)).toBe(1);
  expect(state.nativeCoffinCasts.filter(cast=>cast.instanceId==='old'&&!cast.deathSkill).every(cast=>cast.timeMs<5000)).toBe(true);
  expect(state.nativeCoffinCasts.find(cast=>cast.instanceId==='old'&&cast.deathSkill)).toMatchObject({timeMs:5000,skillId:48014109});
  expect(state.nativeCoffinCasts.some(cast=>cast.instanceId==='new'&&cast.timeMs===5000)).toBe(true);
});
it('executes the real stackable upgrade Buff children and caps their attack property at three layers',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeCoffinApplications:[born()],
    nativeBuffApplications:[application(101014086,500),application(101014086,3600),application(101014086,7000)]}});
  expect(layers(state,101014128,520)).toBe(1);expect(layers(state,101014128,3620)).toBe(2);
  expect(layers(state,101014128,7020)).toBe(3);
  expect(state.journal.filter(event=>event.kind==='native-property-layer-injection'&&event.parentElementId===101014129)
    .every(event=>event.attributeId===1&&event.valueRaw===1000)).toBe(true);
});
it('cuts the old authored birth hits at capacity death while allowing the actual death skill to finish',()=>{
  const state=compileCnNativeLayerState({scenario,binding,bound:{nativeCoffinApplications:[born({source:lan.summonSource,
    destroyedAtMs:500,destructionReason:'source-capacity',destructionSourceSequencePath:[25,2,0]})]}});
  const first=state.nativeCoffinCasts.find(cast=>cast.skillId===48014101),death=state.nativeCoffinCasts.find(cast=>cast.skillId===48014109);
  const hits=state.nativeCoffinPrograms.events.filter(event=>event.targetAdmitted&&event.targetElements.length&&event.nativeCoffinCastId===first.id);
  expect(hits.some(event=>event.timeMs===380)).toBe(true);expect(hits.some(event=>event.timeMs===600)).toBe(false);
  expect(hits.every(event=>event.timeMs<500)).toBe(true);
  expect(first.interruptedAtMs).toBe(500);expect(death.programCompleted).toBe(true);expect(death.programStoppedAtMs).toBeGreaterThan(500);
  expect(layers(state,101014086,800)).toBe(0);
});
it('interrupts a valid long source player without pre-running its future world before the next periodic cast',()=>{
  const source=structuredClone(lan.summonSource);
  // Extend only the configured idle tail: authored instructions stay intact.
  // A future full replay would place this world's clock beyond the next cast.
  source.controls.find(control=>control.skillId===48014101).players[0].frameCountDict.find(row=>row.key===0).frameCount=1000;
  const state=compileCnNativeLayerState({scenario:{...scenario,time:{...scenario.time,durationMs:5000}},binding,
    bound:{nativeCoffinApplications:[born({source,destroyedAtMs:4500})]}});
  const first=state.nativeCoffinCasts.find(cast=>cast.skillId===48014101);
  expect(first.interruptedAtMs).toBeGreaterThan(100);expect(first.interruptedAtMs).toBeLessThan(4500);
  expect(first.programCompleted).toBe(false);
  expect(state.nativeCoffinPrograms.events.filter(event=>event.nativeCoffinCastId===first.id)
    .every(event=>event.timeMs<first.interruptedAtMs)).toBe(true);
  expect(state.nativeCoffinFreezeRequests.filter(event=>event.nativeCoffinCastId===first.id)
    .every(event=>event.timeMs<first.interruptedAtMs)).toBe(true);
  expect(state.nativeCoffinCasts.some(cast=>cast.instanceId===first.instanceId&&cast.timeMs===first.interruptedAtMs&&cast.admitted)).toBe(true);
});
it('emits the qualified stopped-skill callback exactly once on interruption and releases the Item listener',()=>{
  const itemBinding={...binding,nativeLayerState:{...binding.nativeLayerState,actorSourceEvents:{policy:'source-owner-element-and-damage-reference'}}};
  const state=compileCnNativeLayerState({scenario,binding:itemBinding,bound:{nativeCoffinApplications:[born({source:lan.summonSource,grade:2,
    destroyedAtMs:500,destructionReason:'source-capacity',destructionSourceSequencePath:[25,2,0]})]}});
  const callbacks=state.journal.filter(event=>event.kind==='native-item-after-skill-trigger'&&event.passed);
  expect(callbacks).toHaveLength(1);expect(callbacks[0]).toMatchObject({timeMs:500,skillId:48014107});
  const sp=state.nativeSpApplications.filter(event=>event.element.data.fields.elementConfigId===101014131);
  expect(sp).toHaveLength(2);expect(new Set(sp.map(event=>event.resourceReceiverActorId))).toEqual(new Set(['owner','other']));
  expect(sp.every(event=>event.timeMs===500)).toBe(true);
  const death=state.nativeCoffinCasts.find(cast=>cast.deathSkill);
  expect(death.programStoppedAtMs).toBeGreaterThan(660);
  expect(state.commands.some(command=>command.operation==='remove'&&command.timeMs===death.programStoppedAtMs&&command.targetId==='item')).toBe(true);
});
it('separates an intentionally short observation from unsupported Item mechanics',()=>{
  const short={...scenario,time:{...scenario.time,durationMs:1000}};
  const state=compileCnNativeLayerState({scenario:short,binding,bound:{nativeCoffinApplications:[born({source:lan.summonSource})]}});
  expect(state.nativeCoffinOutcomes[0]).toMatchObject({mechanicsComplete:true,observationIncomplete:true});
  expect(state.unhandled.some(event=>event.reason==='native-coffin-program-observation-incomplete')).toBe(true);
  expect(state.nativeCoffinCasts[0].programCompleted).toBe(false);
});
