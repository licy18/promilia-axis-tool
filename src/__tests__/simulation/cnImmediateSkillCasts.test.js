import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolveCnImmediateSkillCastProfile,compileCnAfterDamageSkillCasts} from '../../simulation/mechanics/cnTriggeredSkillCasts';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const sources=[107001,108005].map(id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8')));
const source=sources[0],node=source.objects.find(row=>row.key==='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_107001266.asset|0');
it.each([[0,107001266,10700142,0],[1,108005173,10800510,2]])('reads the actual Zero cast %i without requiring an unused interrupt-slot array',(index,id,skillId,formIndex)=>{
  const element=sources[index].objects.find(row=>row.key===`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset|0`);
  expect(resolveCnImmediateSkillCastProfile(element)).toMatchObject({skillId,formIndex,triggerPhase:'zero',considerInterrupt:false});
});
it('requests the Zero at admission time without a damage event or the element lifetime delay',()=>{
  const actor={id:'sif',characterId:107001,source:{character:source.bundle.hero}},action={id:'E',actorId:'sif',actor,skillId:10700112,startMs:0,endMs:2000};
  const contract={automaticSkillCasts:{policy:'source-triggered-main-skill-cast-reference',sourceSnapshotId:source.sourceSnapshotId},
    actionLayerBindings:{nativeLayerState:{updateClock:{policy:'source-unscaled-grid-reference',stepMs:20,sourceSnapshotId:source.sourceSnapshotId}}}};
  const scenario={sourceSnapshot:{id:source.sourceSnapshotId},time:{durationMs:5000},actions:[action]};
  const result=compileCnAfterDamageSkillCasts({scenario,contract,packets:[],immediate:[{id:'own-event',actionId:'E',actorId:'sif',
    element:node,profile:resolveCnImmediateSkillCastProfile(node),timeMs:60,sourceSequencePath:[3,2,9,0]}]});
  expect(result).toMatchObject([{timeMs:60,currentSlot:3,castAdmitted:true,skillId:10700142,
    triggerPhase:'zero',causedByOwnEventId:'own-event',executionStatus:'pending-main-skill-cast'}]);
});
it('does not treat first-update Zero or an unbound normal predicate as the current immediate profile',()=>{
  const changed=structuredClone(node);changed.data.fields.timeExeFirstFrame=true;
  expect(resolveCnImmediateSkillCastProfile(changed)).toBeNull();
  changed.data.fields.timeExeFirstFrame=false;changed.data.fields.zeroTriggerConditionList=[{fields:{conditionParam1:7}}];
  expect(resolveCnImmediateSkillCastProfile(changed)).toBeNull();
});
it.each([false,true])('evaluates the real HasElementId Zero condition before requesting a cast (present=%s)',present=>{
  const d=sources[1],element=d.objects.find(row=>row.key.endsWith('/ast_108005173.asset|0'));
  const required=d.objects.find(row=>row.key.endsWith('/ast_108005170.asset|0'));
  const scenario={build:'2160028',sourceSnapshot:{id:d.sourceSnapshotId},time:{durationMs:1000,fps:60},
    actors:[{id:'ward',characterId:108005}],enemy:{id:'boss'},actions:[{id:'C',actorId:'ward',skillId:10800510,startMs:0,type:'skill'}]};
  const baseCommands=present?[{id:'condition-present',effectId:'fixture-source-170',effectName:'actual source marker 170',operation:'apply',
    sourceActionId:'C',sourceActorId:'ward',targetKind:'actor',targetId:'ward',timeMs:0,durationMs:1000,sourceSequencePath:[0,0],
    stackMode:'replace',stackDelta:1,maxStacks:1,modifiers:[],sourceStatus:'verified-battle-effect-generated',generatedVerified:true,appliedToCalculators:true,
    sourceIdentity:{asset:required.source.assetPath,localId:required.source.localId,targetAsset:required.source.assetPath,targetLocalId:required.source.localId}}]:[];
  const result=compileCnNativeLayerState({scenario,baseCommands,binding:{objects:d.objects,formulas:d.formulas,
    randomSource:{policy:'seeded-reference',seed:12345},nativeLayerState:{policy:'declared-empty-source-effect-reference',
      sourceSnapshotId:d.sourceSnapshotId,actorIds:['ward'],initialWindCount:0,initialFireCount:0,
      updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:d.sourceSnapshotId,stepMs:20}}},
    bound:{nativeTriggerApplications:[{id:'zero-condition',element,actorId:'ward',actionId:'C',timeMs:20,sourceSequencePath:[1,2,0],
      randomSample:123,selfHeroGrade:0,sourceHeroGrade:0}]}});
  expect(result.unhandled).toEqual([]);expect(result.immediateSkillCasts).toHaveLength(present?1:0);
  expect(result.journal.find(row=>row.id==='zero-condition')).toMatchObject({zeroConditionPassed:present,conditionElementIds:[108005170]});
  expect(result.hasExecutedElement({entityId:'ward',elementId:108005173,timeMs:30,sourceSequencePath:[2,9]})).toBe(!present);
  expect(result.hasExecutedElement({entityId:'ward',elementId:108005173,timeMs:80,sourceSequencePath:[4,9]})).toBe(false);
});
