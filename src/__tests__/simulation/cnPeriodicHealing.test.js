import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import {createCnActorTimeTriggerProfile} from '../../simulation/mechanics/cnActorTimeTriggers';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

const objects=source.objects,formulas=source.formulas,node=id=>objects.find(n=>n.data.fields.elementConfigId===id);
const profile=(element,values=objects)=>createCnActorTimeTriggerProfile({element,objects:values,formulas});
function compile({duration=18100,refreshAt=null,replacementAt=null,owned=true}={}){
  const snapshot=source.roster.sourceSnapshotId,timer=structuredClone(node(112002125));
  timer.data.fields.duration=duration;timer.data.fields.deleteChildElement=owned;
  const scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:22000,fps:60},
    actors:[{id:'a',characterId:112002,nativeOwnedSkills:{complete:true,levels:{11200213:1}}},{id:'b',characterId:101008}],
    enemy:{id:'e'},actions:[{id:'Q',actorId:'a',skillId:11200213,type:'skill',startMs:0}]};
  const application=(element,timeMs)=>({id:`timer-${timeMs}`,element,actorId:'a',actionId:'Q',nativeSkillId:11200213,
    timeMs,sourceSequencePath:[timeMs/20,2,0],selfHeroGrade:0,sourceHeroGrade:0,randomSample:5000});
  return compileCnNativeLayerState({scenario,binding:{objects,formulas,nativeActorHealing:true,gradeByActor:{a:0,b:0},
    randomSource:{policy:'seeded-reference',seed:12345},ownSpRecovery:{skillDefinitions:source.sourceTables.skill,parameterRows:source.sourceTables.skillsub_ele_value},
    nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a','b'],
      actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
    bound:{nativeTriggerApplications:[application(timer,0),...(refreshAt===null?[]:[application(timer,refreshAt)])],
      nativeBuffApplications:replacementAt===null?[]:[{...application(node(112002126),replacementAt),id:'independent-replacement',propertyChildSamples:{'injectElementDataList:0':5000}}]}});
}

it('recognizes the authored lasting Buff after native Parse and keeps unsupported nested effects unknown',()=>{
  expect(node(112002126).data.fields.isLasting).toBe(false);
  expect(profile(node(112002125))).toMatchObject({nativeBuffTime:true,children:[{kind:'healing-buff'}]});
  const changed=structuredClone(objects);changed.find(n=>n.data.fields.elementConfigId===112002126).data.fields.pauseWhenExecutorLeave=true;
  expect(profile(node(112002125),changed)).toBeNull();
});

it('runs ten healing children through the existing Buff and HP paths, each with its source level',()=>{
  const state=compile(),heals=state.healingApplications;
  expect(state.unhandled).toEqual([]);expect(heals).toHaveLength(10);expect(state.timedActorListeners).toEqual([]);
  expect(heals.every(e=>e.actorId==='a'&&e.targetEntityId==='a'&&e.parentElementId===112002126&&e.element.data.fields.elementConfigId===112002041)).toBe(true);
  expect(heals.every(e=>e.levelBinding.skillId===11200213&&e.levelBinding.effectiveLevel===1)).toBe(true);
  expect(state.journal.filter(e=>e.kind==='native-element-expiry'&&e.elementId===112002126)).toHaveLength(9);
  expect(state.journal.filter(e=>e.kind==='native-owned-buff-remove'&&e.elementId===112002126)).toHaveLength(1);
  expect(heals.map(e=>e.sourceTimeTrigger.count)).toEqual([1,2,3,4,5,6,7,8,9,10]);
});

it('finishes a due update before parent expiry and frees its still-live child by instance',()=>{
  // Lifecycle counterfactual: shorter parent, keeping the real child and clock.
  const state=compile({duration:20});expect(state.healingApplications).toHaveLength(1);
  const heal=state.healingApplications[0],expiry=state.journal.find(e=>e.kind==='native-element-expiry'&&e.elementId===112002125);
  expect(heal.timeMs).toBe(expiry.timeMs);expect(compareSourceSequencePaths(heal.sourceSequencePath,expiry.sourceSequencePath)).toBeLessThan(0);
  expect(state.journal).toContainEqual(expect.objectContaining({kind:'native-owned-buff-remove',elementId:112002126,timeMs:20}));
  expect(state.journal.filter(e=>e.kind==='native-element-expiry'&&e.elementId===112002126)).toEqual([]);
});

it('refreshes the parent clock and disposes only the previous owned child',()=>{
  const state=compile({refreshAt:40}),heals=state.healingApplications;
  expect(heals.filter(e=>e.sourceListenerId==='timer-0')).toHaveLength(1);
  expect(heals.filter(e=>e.sourceListenerId==='timer-40')).toHaveLength(10);
  expect(state.journal).toContainEqual(expect.objectContaining({kind:'native-owned-buff-remove',elementId:112002126,timeMs:40}));
});

it('does not let an old parent free another application of the same child config',()=>{
  const state=compile({duration:60,replacementAt:40});
  expect(state.healingApplications).toHaveLength(2);
  expect(state.journal.filter(e=>e.kind==='native-owned-buff-remove')).toEqual([]);
  expect(state.journal).toContainEqual(expect.objectContaining({kind:'native-element-expiry',elementId:112002126,timeMs:140}));
});

it('keeps the child until its own expiry when deleteChildElement is false',()=>{
  const state=compile({duration:20,owned:false});
  expect(state.journal.filter(e=>e.kind==='native-owned-buff-remove')).toEqual([]);
  expect(state.journal).toContainEqual(expect.objectContaining({kind:'native-element-expiry',elementId:112002126,timeMs:120}));
});
