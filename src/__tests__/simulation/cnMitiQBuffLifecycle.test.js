import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
const node=id=>source.objects.find(n=>n.data.fields.elementConfigId===id);

it('keeps a negative-frequency Cover buff live and refreshes its owned property without an obsolete expiry removing the new instance',()=>{
  // Lifecycle inputs, not permission to ignore the real Q cooldown or SP cost.
  const snapshot=source.roster.sourceSnapshotId;
  const scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:30000,fps:60},actors:[{id:'a',characterId:108003}],enemy:{id:'boss'},
    actions:[{id:'Q',actorId:'a',skillId:10800313,type:'skill',startMs:0}]};
  const application=timeMs=>({id:`buff-${timeMs}`,actorId:'a',actionId:'Q',nativeSkillId:10800313,element:node(108003200),timeMs,
    sourceSequencePath:[timeMs/20,2],randomSample:5000,selfHeroGrade:0,sourceHeroGrade:0,propertyChildSamples:{'injectElementDataList:0':5000}});
  const state=compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,
    randomSource:{policy:'seeded-reference',seed:12345},nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a'],
      actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
    bound:{nativeBuffApplications:[application(0),application(1000)]}});
  const count=(id,timeMs)=>{const parameters=Array(26).fill(0);parameters[12]=id;
    return state.resolveProperty({item:{elementType:1,targetType:1,typeInt:-1,customInt:-12,prefix:1,isFilter:0},parameters,actorId:'a',timeMs,sourceSequencePath:[timeMs/20,9]});};
  expect(count(108003200,24500)).toBe(1);expect(count(108003199,24500)).toBe(1);
  expect(count(108003200,26000)).toBe(0);expect(count(108003199,26000)).toBe(0);
  expect(state.journal.some(row=>row.reason==='superseded-element-expiry')).toBe(true);expect(state.unhandled).toEqual([]);
});

it('preserves the native level-one child context when an initialized Self buff has no active skill',()=>{
  // Declared component initialization, not an assertion that Q200 is a grade preload.
  const snapshot=source.roster.sourceSnapshotId,scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:30000,fps:60},
    actors:[{id:'a',characterId:108003,nativeOwnedSkills:{complete:true,levels:{}}},{id:'b',characterId:109001,nativeOwnedSkills:{complete:true,levels:{}}}],enemy:{id:'boss'},actions:[]};
  const state=compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,gradeByActor:{a:0,b:0},
    ownSpRecovery:{skillDefinitions:source.sourceTables.skill,parameterRows:source.sourceTables.skillsub_ele_value},randomSource:{policy:'seeded-reference',seed:12345},
    playerControlState:{worldUpdatePhase:'after-main-before-independent-reference',actionPolicy:'source-controlled-hero-actions-reference',initial:{controlledSlot:0},
      roster:[{slot:0,actorId:'a',entityId:'a',characterId:108003},{slot:1,actorId:'b',entityId:'b',characterId:109001}],
      requests:[{id:'switch',accepted:true,timeMs:1000,sourceActorId:'a',targetActorId:'b',after:{controlledSlot:1}}]},
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a','b'],
      actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
    bound:{nativeBuffApplications:[{id:'grade-initial:a:reference',actionId:null,actorId:'a',nativeSkillId:0,element:node(108003200),timeMs:0,sourceSequencePath:[0,0],
      selfHeroGrade:0,sourceHeroGrade:0,randomSample:5000,propertyChildSamples:{'injectElementDataList:0':5000}}]}});
  const child=state.journal.find(row=>row.kind==='native-property-layer-injection'&&row.elementId===108003199&&row.targetEntityId==='b');
  expect(child).toMatchObject({actorId:'b',valueRaw:2000,levelBinding:{skillId:0,effectiveLevel:1,levelSourceSkillId:null}});
  expect(state.unhandled).toEqual([]);
});
