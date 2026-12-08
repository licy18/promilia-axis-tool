import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import peng from '../../data/generated/cn-character-sources/cnCharacterSource_101007.json';
import {supportsCnOwnSpSource,evaluateCnOwnSpRecovery,bindCnOwnSpLevelParameters} from '../../simulation/mechanics/cnSpRecovery';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

const element=source.objects.find(object=>object.data.fields.elementConfigId===101003208);
const request={element,actorId:'han',actionId:'heavy',timeMs:3600,sourceSequencePath:[180,0,3],grade:0,randomSample:500};
function bindPengLastNormal({share=2,player=true,teamPolicy=true,seeded=false}={}){
  const objects=structuredClone(peng.objects),own=objects.find(object=>object.data.fields.elementConfigId===101007225);
  own.data.fields.shareType.rawValue=share;
  const program=peng.programs.programs.find(program=>program.controlId===10100705&&program.formIndex===0),
    instruction=program.instructions.find(instruction=>instruction.ownElements?.some(ref=>ref.sourceKey===own.key));
  const actors=[{id:'peng',characterId:101007,nativeOwnedSkills:{complete:true,levels:{10100701:1,10100705:1}}},
    {id:'misa',characterId:107002,nativeOwnedSkills:{complete:true,levels:{10700201:1}}}];
  const scenario={build:peng.bundle.build,sourceSnapshot:{id:peng.sourceSnapshotId},time:{durationMs:2000,fps:60},
    actors,enemy:{id:'target'},actions:[{id:'last-normal',actorId:'peng',type:'skill',skillId:10100705,skillLevel:1,startMs:0}]};
  const receipt={id:'last-normal:frame:41:instruction:9:own:0',actorId:'peng',actionId:'last-normal',controlId:program.controlId,
    formIndex:0,ordinal:instruction.ordinal,frameIndex:41,timeMs:840,sourceSequencePath:[42,2,9],ownInjectionAdmitted:true};
  return bindCnActionLayerInjections({scenario,binding:{catalog:peng.programs,objects,formulas:peng.formulas,
    receipts:[receipt],gradeByActor:{peng:0,misa:6},
    ...(seeded?{randomSource:{policy:'seeded-reference',seed:12345}}:
      {randomSamples:{[receipt.id]:Object.fromEntries(instruction.ownElements.map((_,index)=>[index,5000]))}}),
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:peng.sourceSnapshotId,actorIds:actors.map(actor=>actor.id),
      ...(player?{sourcePlayer:{id:'player',actorId:'peng',actorIds:actors.map(actor=>actor.id),initialElementState:'declared-empty',
        policy:'source-team-controlled-player-no-incoming-reference'}}:{})},
    ownSpRecovery:{policy:'source-hero-owner-reference',ordinaryPolicy:'source-own-zero-interval-reference',lockGetTimerSeconds:0,
      sharingPolicy:teamPolicy?'source-player-observed-team-heroes-reference':'single-observed-hero-no-external-allies-reference',parameterRows:peng.sourceTables.skillsub_ele_value,
      skillDefinitions:peng.sourceTables.skill}}});
}
it('binds Peng actual last-normal ShareAll SP once per observed hero using the original executor grade',()=>{
  const bound=bindPengLastNormal(),requests=bound.nativeSpApplications.filter(request=>request.element.data.fields.elementConfigId===101007225);
  expect(bound.unhandled.some(event=>event.sourceKey?.includes('ast_101007225.asset'))).toBe(false);
  expect(requests.map(request=>request.resourceReceiverActorId)).toEqual(['peng','misa']);
  expect(new Set(requests.map(request=>request.id)).size).toBe(2);
  for(const request of requests){
    expect(request).toMatchObject({actorId:'peng',actionId:'last-normal',timeMs:840,teamSharingReference:true,executorGrade:0});
    expect(evaluateCnOwnSpRecovery({request,formulas:peng.formulas,resolveProperty:()=>{throw new Error('固定公式不应读取接收者属性');}}))
      .toMatchObject({admitted:true,amount:2});
  }
});
it('keeps NoShare on its owner and leaves unbound sharing or missing player membership explicit',()=>{
  const own=bindPengLastNormal({share:0}).nativeSpApplications.filter(request=>request.element.data.fields.elementConfigId===101007225);
  expect(own).toHaveLength(1);expect(own[0].actorId).toBe('peng');expect(own[0].resourceReceiverActorId??own[0].actorId).toBe('peng');
  for(const result of [bindPengLastNormal({share:1}),bindPengLastNormal({player:false}),bindPengLastNormal({teamPolicy:false})]){
    expect(result.nativeSpApplications.some(request=>request.element.data.fields.elementConfigId===101007225)).toBe(false);
    expect(result.unhandled.some(event=>event.sourceKey?.includes('ast_101007225.asset'))).toBe(true);
  }
});
it('uses one admission sample for the source ShareAll event before distributing it to recipients',()=>{
  const own=bindPengLastNormal({share:0,seeded:true}).nativeSpApplications.find(request=>request.element.data.fields.elementConfigId===101007225);
  const shared=bindPengLastNormal({seeded:true}).nativeSpApplications.filter(request=>request.element.data.fields.elementConfigId===101007225);
  expect(shared).toHaveLength(2);expect(shared.every(request=>request.randomSample===own.randomSample)).toBe(true);
});
const run=(counts,extra={})=>evaluateCnOwnSpRecovery({request:{...request,...extra},formulas:source.formulas,
  resolveProperty:({item,parameters,event})=>{
    expect(item.targetType).toBe(1);expect(event.actorId).toBe('han');
    return counts[parameters[-item.customInt]]??0;
  }});
it('keeps the actual child namespace while applying one-based inherited-level overrides',()=>{
 const original=structuredClone(element),action={skillId:10100302,skillLevel:1},skillDefinition={id:10100302,parentSkill:10100301},
  owned={complete:true,levels:{10100301:4}};
 const bind=rows=>bindCnOwnSpLevelParameters({element:original,action,skillDefinition,owned,rows});
 const rows=[{id:1,skillId:10100301,level:4,elementId:original.data.fields.elementConfigId,valueParam:'1#999'},
  {id:2,skillId:10100302,level:4,elementId:original.data.fields.elementConfigId,valueParam:'1#123|7#10000'}];
 const bound=bind(rows);
 expect(bound).toMatchObject({skillId:10100302,effectiveLevel:4,overrideRowIds:[2]});
 expect(bound.element.data.fields.formulaParams.fields.formulaParamValues[0]).toBe(123);
 expect(bound.element.data.fields.functionParams).toEqual(bound.element.data.fields.formulaParams.fields.formulaParamValues);
 expect(original).toEqual(element);
 expect(()=>bind()).toThrow('已解码参数表');
 expect(()=>bind([rows[1],rows[1]])).toThrow('不唯一');
 expect(()=>bind([{...rows[1],valueParam:'1#1|1#2'}])).toThrow('重复');
});

it('reads the source receiver Buffs at execution and needs both states for ordinary samples',()=>{
  expect(supportsCnOwnSpSource({element,formulas:source.formulas})).toBe(true);
  expect(run({101003205:2})).toMatchObject({admitted:false,amount:0});
  expect(run({101003211:1})).toMatchObject({admitted:false,amount:0});
  expect(run({101003205:1,101003211:1})).toMatchObject({admitted:true,amount:5});
  expect(run({101003205:2,101003211:1})).toMatchObject({admitted:true,amount:5});
});

it('preserves the native inclusive probability boundary instead of coercing the condition to boolean',()=>{
  expect(run({}, {randomSample:0})).toMatchObject({admitted:true,amount:5});
  expect(run({}, {randomSample:1})).toMatchObject({admitted:false,amount:0});
});

it('keeps shared, enhanced and non-SP source shapes unbound',()=>{
  for(const [key,value] of [['enhanceable',true],['shareType',{rawValue:1}],['recoverType',{rawValue:1}],['executeTargetType',{rawValue:3}]]){
    const unsupported=structuredClone(element);unsupported.data.fields[key]=value;
    expect(supportsCnOwnSpSource({element:unsupported,formulas:source.formulas})).toBe(false);
  }
});

it('observes a same-frame property application only after its native source position',()=>{
  const buff=source.objects.find(object=>object.data.fields.elementConfigId===101003211);
  const property=source.objects.find(object=>object.data.fields.elementConfigId===101003205);
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:39000,fps:60},actors:[{id:'han'}],enemy:{id:'target'},
    actions:[{id:'heavy',actorId:'han',startMs:0,type:'skill'}]};
  // An explicit lifecycle fixture supplies only the grade Buff state. This is
  // a query-order test, not acceptance of that Buff's remaining child logic.
  const command={id:'declared-grade-buff',effectId:`cn-native-counter:${buff.source.assetPath}|0`,operation:'apply',
    targetKind:'actor',targetId:'han',sourceActorId:'han',sourceActionId:'heavy',timeMs:3600,sourceSequencePath:[180,0,0],
    durationMs:null,stackMode:'replace',stackDelta:1,maxStacks:1,modifiers:[],generatedVerified:true,appliedToCalculators:true,
    sourceStatus:'verified-battle-effect-generated',sourceIdentity:{asset:buff.source.assetPath,localId:'0',targetAsset:buff.source.assetPath,targetLocalId:'0',
      sourceSequencePath:[180,0,0],sameFrameVisibility:'strict-source-sequence'}};
  const state=compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['han'],
      updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId}}},
    baseCommands:[command],bound:{nativePropertyApplications:[{id:'firework',element:property,actorId:'han',actionId:'heavy',timeMs:3600,
      sourceSequencePath:[180,0,2],randomSample:500,selfHeroGrade:0,sourceHeroGrade:0}]}});
  const evaluate=path=>evaluateCnOwnSpRecovery({request:{...request,sourceSequencePath:path},formulas:source.formulas,
    resolveProperty:state.resolveProperty});
  expect(evaluate([180,0,1])).toMatchObject({admitted:false,amount:0});
  expect(evaluate([180,0,3])).toMatchObject({admitted:true,amount:5});
});

it.each([[0,0.25],[1,0]])('settles an admitted direct-SP fixture with receiver cap and lock %i', (lock,expected)=>{
  const fixture=structuredClone(element);fixture.data.fields.baseIntParams[0]=1;fixture.data.fields.formulaParams.fields.function_1=1;
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:1000,fps:60},
    actors:[{id:'han',characterId:101003}],enemy:{id:'target'},actions:[{id:'heavy',actorId:'han',startMs:0,type:'skill'}]};
  const event={...request,element:fixture,recovery:{id:'123',battleTimeSeconds:0.5,intervalMs:0,lockGetTimerSeconds:lock},timeMs:500};
  const adapter=createCnCombatTimelineAdapter({scenario,contract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',
    packets:[{hitKey:'direct',actorId:'han',actionId:'heavy',targetId:'target',timeMs:500,sourceSequencePath:[25,0],
      sourceIdentity:{asset:fixture.source.assetPath,localId:'0',elementConfigId:101003208},
      energy:{mode:'direct',enhanceable:false,nativeOwnElement:event,nativeRecovery:event.recovery}}],
    actionLayerBindings:{catalog:{kind:'cn-native-action-programs',build:'2160028',ownerKey:'hero:101003',programs:[]},
      objects:source.objects,formulas:source.formulas,receipts:[],nativeLayerState:{policy:'declared-empty-source-effect-reference',
        sourceSnapshotId:source.sourceSnapshotId,actorIds:['han']}}}});
  const result=adapter.registry.adaptersByTrack.selfEnergyChange.calculate({trackKey:'selfEnergyChange',
    hit:{hitKey:'direct',timeMs:500},action:{actorId:'han',actionId:'heavy'},stateBefore:{selfEnergy:{currentValue:99.75,maxValue:100}}});
  expect(result.delta).toBe(expected);expect(adapter.ownSpRecoveryJournal).toMatchObject([{amount:5,delta:expected}]);
  adapter.assertComplete();
});
