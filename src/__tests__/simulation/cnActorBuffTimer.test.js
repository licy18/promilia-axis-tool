import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import {createCnActorTimeTriggerProfile} from '../../simulation/mechanics/cnActorTimeTriggers';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
const objects=source.objects,formulas=source.formulas,node=id=>objects.find(o=>o.data.fields.elementConfigId===id);
function compile({refreshAt=null,totalMs=-1,foreign=false}={}){
 const snapshot=source.roster.sourceSnapshotId,timer=structuredClone(node(108005171));timer.data.fields.duration=totalMs;
 const scenario={sourceSnapshot:{id:snapshot},time:{durationMs:7000,fps:60},enemy:{id:'e'},
  actors:[{id:'a',characterId:108005,nativeOwnedSkills:{complete:true,levels:{10800510:1}}}],actions:[{id:'H',actorId:'a',skillId:10800510,type:'skill',startMs:0}]};
 const application=timeMs=>({id:`timer-${timeMs}`,element:timer,actorId:'a',actionId:'H',nativeSkillId:10800510,timeMs,
  sourceEntityId:foreign?'other':'a',selfEntityId:'a',sourceSequencePath:[timeMs/20,2,0],randomSample:5000,selfHeroGrade:0,sourceHeroGrade:0});
 return compileCnNativeLayerState({scenario,binding:{objects,formulas,gradeByActor:{a:0},randomSource:{policy:'seeded-reference',seed:12345},
  ownSpRecovery:{skillDefinitions:source.sourceTables.skill,parameterRows:source.sourceTables.skillsub_ele_value},
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a'],
   actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
  bound:{nativeTriggerApplications:[application(0),...(refreshAt==null?[]:[application(refreshAt)])]}});
}
it('uses the native strict timer boundary and attempts only once',()=>{
 const runtime=createCnActorTimeTriggerProfile({element:node(108005171),objects,formulas});
 expect(runtime).toMatchObject({nativeOneShot:true,nativeBuffTime:true,children:[{effectTargetType:2},{effectTargetType:0}]});
 for(let tick=0;tick<150;tick++)expect(runtime.update({deltaSeconds:.02}).attempted).toBe(false);
 expect(runtime.update({deltaSeconds:.02})).toMatchObject({attempted:true,passed:true,finished:true,count:1});
 expect(runtime.update({deltaSeconds:.02}).attempted).toBe(false);
});
it('injects the real marker and nested display Buffs on the original timeline before freeing the timer',()=>{
 const state=compile(),ticks=state.journal.filter(e=>e.kind==='native-owner-time-trigger');
 expect(state.unhandled).toEqual([]);expect(state.timedActorListeners).toEqual([]);expect(ticks).toHaveLength(1);expect(ticks[0].timeMs).toBe(3020);
 const marker=state.buffCommands.find(c=>c.operation==='apply'&&c.sourceIdentity?.targetAsset?.endsWith('ast_108005170.asset'));
 expect(marker).toMatchObject({timeMs:3020,targetId:'a'});
 const free=state.journal.find(e=>e.kind==='native-element-expiry'&&e.elementId===108005171);
 expect(free).toMatchObject({timeMs:3020});expect(compareSourceSequencePaths(marker.sourceSequencePath,free.sourceSequencePath)).toBeLessThan(0);
 expect(state.journal).toContainEqual(expect.objectContaining({kind:'native-element-expiry',elementId:108005111,timeMs:3520}));
 expect(state.journal).toContainEqual(expect.objectContaining({kind:'native-owned-buff-remove',elementId:510012,timeMs:3520}));
 expect(state.journal.some(e=>e.kind==='native-element-expiry'&&e.elementId===510012)).toBe(false);
 expect([...state.commands,...state.buffCommands].some(c=>c.operation==='remove'&&c.effectId===marker.effectId)).toBe(false);
});
it('restarts a covered timer without executing its stale scheduled update',()=>{
 const state=compile({refreshAt:1000}),ticks=state.journal.filter(e=>e.kind==='native-owner-time-trigger');
 expect(ticks).toHaveLength(1);expect(ticks[0]).toMatchObject({timeMs:4020});
});
it('can expire before its threshold without manufacturing the marker',()=>{
 const state=compile({totalMs:1000});expect(state.journal.filter(e=>e.kind==='native-owner-time-trigger')).toEqual([]);
 expect(state.buffCommands.some(c=>c.operation==='apply'&&c.sourceIdentity?.targetAsset?.endsWith('ast_108005170.asset'))).toBe(false);
});
it('keeps foreign Source and unsupported child payloads unknown',()=>{
 expect(compile({foreign:true}).unhandled.some(e=>e.elementId===108005171)).toBe(true);
 const modified=structuredClone(objects);modified.find(o=>o.data.fields.elementConfigId===510012).data.fields.pauseWhenExecutorLeave=true;
 expect(createCnActorTimeTriggerProfile({element:node(108005171),objects:modified,formulas})).toBeNull();
});
it.each([108005109,108005110])('retains inactive source receive listener %i only in the declared no-incoming scene',id=>{
 const element=node(id);expect(createCnActorSourceTrigger({element,objects})).toBeNull();
 const runtime=createCnActorSourceTrigger({element,objects,deferredReceiveDamageReference:true});
 expect(runtime).toMatchObject({eventType:4,deferredReceiveDamage:true,sourceEffects:element.data.fields.triggerEffectList});
 for(const eventType of [3,13,16,17,44])expect(runtime.execute({eventType}).passed).toBe(false);
 expect(()=>runtime.execute({eventType:4})).toThrow('暂缓受伤反击执行');
});
