import {it,expect} from 'vitest';
import fixture from '../../../fixtures/client-intake/cn-kungfu-soul-2451868.json';
import common from '../../../fixtures/client-intake/cn-common-stack-2451868.json';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101007.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {createCnEquipmentEventRuntime} from '../../simulation/mechanics/cnEquipmentEvents';
import {resolveCnActorAfterSkillEvents} from '../../simulation/mechanics/cnBeforeSkillTriggers';
const scenario={build:'2160028',sourceSnapshot:{id:common.sourceSnapshotId},time:{durationMs:20000,fps:60},
 enemy:{id:'boss'},actors:[{id:'a',characterId:101007}],actions:[{id:'E',actorId:'a',type:'skill',skillId:10100712,startMs:0,endMs:1000}]};
function setup(amount,read=true,tags=[3]){
 const p=structuredClone(fixture.profiles[0]),earth=common.objects.find(o=>o.data.fields.elementConfigId===650),
  native=compileCnNativeLayerState({scenario,binding:{objects:common.objects,formulas:source.formulas,
   simpleCommonAcquisition:true,commonMarkAcquisition:true,nativeLayerState:{policy:'declared-empty-source-effect-reference',
    sourceSnapshotId:common.sourceSnapshotId,actorIds:['a'],initialWindCount:0,initialFireCount:0,
    initialCommonCounts:{fire:0,thunder:0,ice:0,dark:0,wood:0,earth:0,water:0,light:0},
    updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:common.sourceSnapshotId,stepMs:20}}},
   bound:{commonMarkGains:amount?[{id:'earth',actorId:'a',actionId:'E',element:'earth',amount,timeMs:100,sourceSequencePath:[5,1],sourceIdentity:earth.source}]:[]}}),
  event={...resolveCnActorAfterSkillEvents({scenario,lifecycles:[{actionId:'E',actorId:'a',skillId:10100712,
   playerStopApplied:true,stoppedAtMs:1000,stopSourceSequencePath:[50,3,1],termination:'source-natural-end'}]})[0],
   ownerActorId:'a',sourceActionId:'E',sourcePolicy:'source-main-player-stop-reference',battleTimeSeconds:1,skillTags:tags},seen=[],
  runtime=createCnEquipmentEventRuntime({scenario,catalog:{kind:'cn-equipment-event-effects',build:'2160028',sets:[],gradeSkills:[p]},packets:new Map(),
   activationsByActor:new Map([['a',[{skillId:p.skillId,skillEntryId:p.skillEntryId,subSkillId:p.subSkillId,level:1}]]]),
   nativeSkillEvents:new Map([[event.id,event]]),...(read?{readOwnerElementCountAt:q=>{
    seen.push(q);return native.resolveProperty({item:q.operand,parameters:q.parameters,actorId:q.ownerActorId,timeMs:q.timeMs,sourceSequencePath:q.sourceSequencePath});}}:{})});
 return {runtime,event,seen,profile:p};
}
it.each([0,1,2])('reads the source inventory at the real stop instead of only equipment command layers: %s',amount=>{
 const {runtime,event,seen}=setup(amount),result=runtime.dispatch(event);expect(result.commands).toHaveLength(amount>1?1:0);
 expect(seen).toHaveLength(1);expect(seen[0]).toMatchObject({ownerActorId:'a',elementId:650,timeMs:1000,sourceSequencePath:event.sourceSequencePath});
 expect(result.journal).toContainEqual(expect.objectContaining({ownerElementChecks:[expect.objectContaining({elementId:650,count:amount,passed:amount>1})]}));
 if(amount>1)expect(result.commands[0]).toMatchObject({timeMs:1000,durationMs:12000,modifiers:[{attributeId:1,bucket:'dynamicPercent',valueRaw:750}]});
 runtime.assertComplete();
});
it('does not replace an absent native reader with zero and rejects mismatched source queries',()=>{
 const {runtime,event}=setup(2,false);expect(()=>runtime.dispatch(event)).toThrow('原生读层绑定');
 const bad=setup(2);bad.profile.rules[0].conditions[1].nativeOwnerQueries[9].elementId=550;
 expect(()=>bad.runtime.dispatch(bad.event)).toThrow('原生读层绑定');
});
it('does not give a heavy-skill stop the E-only source attack Buff',()=>{
 const {runtime,event}=setup(2,true,[2]);expect(runtime.dispatch(event).commands).toEqual([]);runtime.assertComplete();
});
