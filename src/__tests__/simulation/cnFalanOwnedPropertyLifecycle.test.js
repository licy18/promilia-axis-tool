import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

const node=id=>source.objects.find(object=>object.data.fields.elementConfigId===id);
function run({times=[100,200,300,400,500,600],switched=false,exitActor='a',passive=true}={}){
  // Component lifecycle inputs. Public skill eligibility and the real P1
  // startup are covered separately through the Workbench Worker.
  const snapshot=source.sourceSnapshotId;
  const scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:14000,fps:60},enemy:{id:'boss'},
    actors:[{id:'a',characterId:111001,nativeOwnedSkills:{complete:true,levels:{}}},{id:'b',characterId:101010,nativeOwnedSkills:{complete:true,levels:{}}}],
    actions:[{id:'normal',actorId:'a',skillId:11100105,type:'skill',startMs:0}]};
  const application=(id,timeMs)=>({id:`${id}:${timeMs}`,actorId:'a',actionId:id===111001182?null:'normal',nativeSkillId:id===111001182?0:11100105,
    element:node(id),timeMs,sourceSequencePath:[timeMs/20,2],randomSample:5000,selfHeroGrade:0,sourceHeroGrade:0,
    propertyChildSamples:{'injectElementDataList:0':5000}});
  const state=compileCnNativeLayerState({scenario,binding:{objects:source.objects,formulas:source.formulas,gradeByActor:{a:0,b:0},
    ownSpRecovery:{skillDefinitions:source.sourceTables.skill,parameterRows:source.sourceTables.skillsub_ele_value},
    randomSource:{policy:'seeded-reference',seed:12345},
    ...(switched?{playerControlState:{worldUpdatePhase:'after-main-before-independent-reference',actionPolicy:'source-team-controlled-actions-reference',
      initial:{controlledSlot:0},roster:[{slot:0,actorId:'a',entityId:'a',characterId:111001},{slot:1,actorId:'b',entityId:'b',characterId:101010}],
      requests:[{id:'switch',accepted:true,timeMs:1000,sourceActorId:'a',targetActorId:'b',after:{controlledSlot:1}}]},
      playerSwitchExits:{exits:[{entityLeft:true,actorId:exitActor,leftAtMs:1200,requestId:'switch'}]}}:{}),
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a','b'],
      actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},
      updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
    bound:{nativeBuffApplications:[...(passive?[application(111001182,0)]:[]),...times.map(timeMs=>application(111001054,timeMs))]}});
  const count=(actorId,id,timeMs,path=[Math.floor(timeMs/20),9])=>state.resolveProperty({actorId,timeMs,sourceSequencePath:path,
    parameters:[0,0,0,0,0,0,0,0,0,id],item:{elementType:1,targetType:1,typeInt:-1,customInt:-9,prefix:1,isFilter:0}});
  return{state,count};
}

it('stacks the real owned critical-damage property to six and clears it with the refreshed parent',()=>{
  const {state,count}=run({times:[100,200,300,400,500,600,700]});
  expect(count('a',111001059,800)).toBe(6);expect(count('a',111001059,10600)).toBe(6);expect(count('a',111001059,11000)).toBe(0);
  expect(state.journal.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===111001059)).toHaveLength(7);
  expect(state.unhandled).toEqual([]);
});

it('reparses one child on Source inheritance and clears it in the recipient element phase when the original source leaves',()=>{
  const {state,count}=run({switched:true});
  expect(count('a',111001059,900)).toBe(6);expect(count('b',111001054,1100)).toBe(6);
  expect(count('b',111001059,1100)).toBe(1);
  expect(count('a',111001059,1200,[60,3,5])).toBe(0);
  expect(count('b',111001059,1200,[60,3,5])).toBe(1);
  expect(count('b',111001059,1200,[60,4,1,2])).toBe(0);
  expect(count('b',111001054,1300)).toBe(6);
  expect(state.journal).toContainEqual(expect.objectContaining({kind:'native-source-exit-property-clear',elementId:111001059,targetEntityId:'b',timeMs:1200}));
  expect(state.unhandled).toEqual([]);
});

it('does not clear the original source property when another hero leaves',()=>{
  const {state,count}=run({switched:true,exitActor:'b'});
  expect(count('a',111001059,1300)).toBe(6);
  expect(state.journal.some(row=>row.kind==='native-source-exit-property-clear'&&row.targetEntityId==='a')).toBe(false);
});

it('does not invent the first-passive marker needed by the actual parent admission',()=>{
  const {state,count}=run({passive:false});expect(count('a',111001054,1000)).toBe(0);expect(count('a',111001059,1000)).toBe(0);
  expect(state.journal.some(row=>row.elementId===111001059)).toBe(false);expect(state.unhandled).toEqual([]);
});
