import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_199002.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
it('rejects an equal fresh duration while the old exclusive Buff has not aged during zero-scale updates',()=>{
 const snapshot=source.sourceSnapshotId,element=source.objects.find(node=>node.data.fields.elementConfigId===199002261);
 const scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:30000,fps:60},enemy:{id:'boss'},
  actors:[{id:'a',characterId:199002,nativeOwnedSkills:{complete:true,levels:{19900222:1}}}],
  actions:[{id:'cast',actorId:'a',skillId:19900222,type:'skill',startMs:0}]};
 const application=(id,timeMs)=>({id,actorId:'a',targetEntityId:'a',executorEntityId:'a',actionId:'cast',nativeSkillId:19900222,
  element,timeMs,sourceSequencePath:[timeMs/20,2],randomSample:5000,selfHeroGrade:0,sourceHeroGrade:0,propertyChildSamples:{'injectElementDataList:0':5000}});
 const state=compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,gradeByActor:{a:0},
  ownSpRecovery:{skillDefinitions:source.sourceTables.skill,parameterRows:source.sourceTables.skillsub_ele_value},randomSource:{policy:'seeded-reference',seed:12345},
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a'],
   actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20,
    localTimeScaleAt:timeMs=>timeMs<=3000?0:1,localTimeAt:timeMs=>Math.fround(timeMs?Math.max(.02,(timeMs-3000)/1000):0)}}},
  bound:{nativeBuffApplications:[application('first',0),application('equal-during-pause',1000)]}});
 expect(state.journal).toContainEqual(expect.objectContaining({id:'equal-during-pause',kind:'native-mutually-exclusive-buff-rejected'}));
 expect(state.journal.filter(event=>event.kind==='native-property-layer-injection'&&event.elementId===199002266)).toHaveLength(1);
});
it('keeps equal copied expiry, replaces a later expiry and prevents the old timer from removing the new owned property',()=>{
 const snapshot=source.sourceSnapshotId,element=source.objects.find(node=>node.data.fields.elementConfigId===199002261);
 const scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:30000,fps:60},enemy:{id:'boss'},
  actors:[{id:'a',characterId:199002,nativeOwnedSkills:{complete:true,levels:{19900222:1}}},{id:'b',characterId:107002,nativeOwnedSkills:{complete:true,levels:{}}}],
  actions:[{id:'cast',actorId:'a',skillId:19900222,type:'skill',startMs:0}]};
 const application=(id,timeMs,extra={})=>({id,actorId:'a',targetEntityId:'b',executorEntityId:'b',actionId:'cast',nativeSkillId:19900222,
  element,timeMs,sourceSequencePath:[timeMs/20,2],randomSample:5000,selfHeroGrade:0,sourceHeroGrade:0,
  propertyChildSamples:{'injectElementDataList:0':5000},...extra});
 const state=compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,gradeByActor:{a:0,b:0},
  ownSpRecovery:{skillDefinitions:source.sourceTables.skill,parameterRows:source.sourceTables.skillsub_ele_value},randomSource:{policy:'seeded-reference',seed:12345},
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a','b'],
   actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
  bound:{nativeBuffApplications:[application('first',0),application('copy',1000,{copiedParentParameters:true,inheritedLifetime:{
   policy:'source-unscaled-grid-reference',stepMs:20,sourceDurationMs:24000,totalSeconds:24,expiresAtMs:24000,nativeEndTimeSeconds:24}}),application('later',2000)]}});
 const count=timeMs=>state.resolveProperty({actorId:'b',timeMs,sourceSequencePath:[timeMs/20,9],parameters:[0,199002266],
  item:{elementType:1,targetType:1,typeInt:-1,customInt:-1,prefix:1,isFilter:0}});
 expect(state.unhandled).toEqual([]);expect(state.journal.filter(event=>event.kind==='native-property-layer-injection'&&event.elementId===199002266)).toHaveLength(2);
 expect(state.journal.some(event=>event.kind==='native-mutually-exclusive-buff-rejected'&&event.id==='copy')).toBe(true);
 expect(state.journal.some(event=>event.kind==='native-mutually-exclusive-buff-replaced'&&event.id==='later')).toBe(true);
 expect(count(1500)).toBe(1);expect(count(25000)).toBe(1);expect(count(27000)).toBe(0);
});
