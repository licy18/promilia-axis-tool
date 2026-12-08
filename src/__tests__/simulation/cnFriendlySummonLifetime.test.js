import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {compileCnSummonedItemCasts} from '../../simulation/compiler/compileCnSummonedItemCasts';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const instruction=source.programs.programs.find(program=>program.controlId===10800222&&program.formIndex===0)
  .instructions.find(instruction=>instruction.behaviorType==='ConfigSummonBehaviorData');
it('removes the old Item listener at the true capacity replacement instead of duplicating later heal callbacks',()=>{
  const scenario={rulesetId:'cn-pc-0.3.0.6',build:'2160028',sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:22000,fps:60},
    actors:[{id:'hero',characterId:108002,nativeOwnedSkills:{complete:true,levels:{10800222:1}}}],enemy:{id:'boss'},
    actions:[0,8000].map((startMs,index)=>({id:`cast${index}`,actorId:'hero',type:'skill',skillId:10800222,skillLevel:1,startMs,endMs:22000}))};
  const objects=[...new Map([...source.objects,...source.summonSource.objects].map(object=>[object.key,object])).values()];
  const nativeBinding={objects,formulas:source.formulas,gradeByActor:{hero:2},randomSource:{policy:'seeded-reference',seed:12345},
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:source.sourceSnapshotId,actorIds:['hero'],
      updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20},
      actorSourceEvents:{policy:'source-owner-element-and-damage-reference'}}};
  const items=compileCnSummonedItemCasts({scenario,objects,nativeBinding,bulletEvents:[],binding:{policy:'preloaded-common-item-cast-reference',
    source:source.summonSource,controlPolicy:'single-controlled-hero-no-external-allies-reference',
    reference:{policy:'stationary-owner-local-unit-scale-reference',sourceSnapshotId:source.sourceSnapshotId,partyMoves:false,enemyAttacks:false}},
    behaviorRequests:scenario.actions.map((action,index)=>({id:`spawn${index}`,actorId:'hero',actionId:action.id,skillId:10800222,
      timeMs:action.startMs,sourceSequencePath:[action.startMs/20,1,index],sourceKey:instruction.sourceKey,instruction}))});
  expect(items.requests).toHaveLength(2);
  expect(items.requests[0]).toMatchObject({destructionReason:'source-capacity',destroyedAtMs:8000});
  expect(items.nativeTriggerApplications[0].scopeEndMs).toBe(8000);
  const old=items.requests[0].instanceId;
  expect(items.nativeHealingApplications.filter(event=>event.summonedItemInstanceId===old).every(event=>event.timeMs<8000)).toBe(true);
  const state=compileCnNativeLayerState({scenario,binding:nativeBinding,bound:{nativeHealingApplications:items.nativeHealingApplications,
    nativeBuffApplications:items.nativeBuffApplications,nativeTargetSpApplications:items.nativeTargetSpApplications,nativeTriggerApplications:items.nativeTriggerApplications}});
  const events=state.journal.filter(event=>event.kind==='native-party-receive-heal-trigger'&&event.passed);
  expect(events.length).toBe(items.nativeHealingApplications.length);
  expect(events.filter(event=>event.id.includes('spawn0')&&event.timeMs>=8000)).toEqual([]);
});
