import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import {createCnActorTimeTriggerProfile} from '../../simulation/mechanics/cnActorTimeTriggers';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';

const objects=[...new Map([...source.objects,...source.gradeSource.objects].map(node=>[node.key,node])).values()];
const formulas=[...new Map([...source.formulas,...source.gradeSource.formulas].map(p=>[p.id,{...(p.nativeProgram??p),build:'2160028'}])).values()];
const node=id=>objects.find(n=>n.data.fields.elementConfigId===id);
const profile=element=>createCnActorTimeTriggerProfile({element,objects,formulas});
const edited=edit=>{const timer=structuredClone(node(108003163));edit(timer.data.fields);return timer;};

it('uses the actual empty-AND SP timer and advances at most once per source update',()=>{
 const timer=profile(node(108003163));expect(timer).toMatchObject({nativeResourceTime:true,timeEvent:true,hpEvent:false});
 expect(timer.children.map(c=>[c.element.data.fields.elementConfigId,c.effectTargetType])).toEqual([[108003164,15]]);
 expect(timer.update({deltaSeconds:1})).toMatchObject({attempted:false,count:0});
 expect(timer.update({deltaSeconds:.02})).toMatchObject({attempted:true,count:1,passed:true,checks:[]});
 expect(timer.update({deltaSeconds:4})).toMatchObject({attempted:true,count:2,passed:true});
 expect(timer.update({deltaSeconds:.02})).toMatchObject({attempted:true,count:3,passed:true});
});

it('keeps unsupported targets, counters, clear rules and empty-OR timers unknown',()=>{
 for(const change of [f=>f.triggerEffectList[0].fields.targetType.rawValue=100,
  f=>f.triggerCounter=3,f=>f.clearType.rawValue=16,f=>f.triggerConditionType.rawValue=1])expect(profile(edited(change))).toBeNull();
});

it('allows delete-child only for instant SP children, never for an unimplemented lasting child',()=>{
 const timer=edited(f=>f.deleteChildElement=true);
 expect(profile(timer)).toMatchObject({nativeResourceTime:true});
 const modified=structuredClone(objects),child=modified.find(row=>row.data.fields.elementConfigId===108003164);
 child.data.fields.isLasting=true;
 expect(createCnActorTimeTriggerProfile({element:timer,objects:modified,formulas})).toBeNull();
});

function compile({startup=true,refresh=false,exit=false,timer=node(108003163)}={}){
 const snapshot=source.roster.sourceSnapshotId,scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:15000,fps:60},
  actors:[{id:'a',characterId:108003,nativeOwnedSkills:{complete:true,levels:{10800312:1}}},{id:'b',characterId:101008}],
  enemy:{id:'e'},actions:[{id:'E',actorId:'a',skillId:10800312,type:'skill',startMs:0}]};
 const application=(element,timeMs,index)=>({id:`timer-${timeMs}`,element,actorId:'a',actionId:'E',nativeSkillId:10800312,
  timeMs,sourceSequencePath:[timeMs/20,2,index],selfHeroGrade:0,sourceHeroGrade:0,randomSample:5000});
 return compileCnNativeLayerState({scenario,binding:{objects,formulas,gradeByActor:{a:0,b:6},
  randomSource:{policy:'seeded-reference',seed:12345},
  ownSpRecovery:{skillDefinitions:source.sourceTables.skill,parameterRows:source.sourceTables.skillsub_ele_value},
  ...(exit?{playerSwitchExits:{exits:[{entityLeft:true,actorId:'a',leftAtMs:5000,requestId:'test-exit'}]}}:{}),
  nativeLayerState:{policy:'declared-empty-source-effect-reference',sourceSnapshotId:snapshot,actorIds:['a','b'],
   actorSourceEvents:{policy:'source-owner-element-and-damage-reference'},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}}},
  bound:{nativeBuffApplications:startup?[{...application(node(108003141),0,0),id:'P1',actionId:null}]:[],
   nativeTriggerApplications:[application(timer,0,1),...(refresh?[application(timer,4000,1)]:[])]}});
}

it('queues actual team SP children before source expiry and excludes them from HP postprocessing',()=>{
 const state=compile(),ticks=state.journal.filter(e=>e.kind==='native-owner-time-trigger'&&e.elementId===108003163);
 expect(ticks.map(e=>e.timeMs).slice(0,3)).toEqual([1020,2020,3020]);expect(ticks).toHaveLength(10);
 expect(state.nativeSpApplications).toHaveLength(20);expect(state.timedActorListeners).toEqual([]);
 for(const tick of ticks){const requests=state.nativeSpApplications.filter(e=>e.timeMs===tick.timeMs);
  expect(requests.map(e=>e.resourceReceiverActorId)).toEqual(['a','b']);
  expect(requests.every(e=>e.actorId==='a'&&e.nativeSkillId===10800312&&e.levelBinding.effectiveLevel===1)).toBe(true);
  expect(requests.every(e=>e.sourceTimeTrigger.elementId===108003163&&e.recovery.intervalMs===0)).toBe(true);
 }
 const expiry=state.journal.find(e=>e.kind==='native-element-expiry'&&e.elementId===108003163);
 expect(expiry).toBeDefined();expect(ticks.at(-1).timeMs).toBe(expiry.timeMs);
 expect(compareSourceSequencePaths(ticks.at(-1).sourceSequencePath,expiry.sourceSequencePath)).toBeLessThan(0);
 expect(ticks.every(e=>e.timeMs<=expiry.timeMs)).toBe(true);expect(state.unhandled).toEqual([]);
});

it('evaluates initial P1 admission rather than fabricating periodic recovery when 141 is absent',()=>{
 const state=compile({startup:false});expect(state.nativeSpApplications).toEqual([]);
 expect(state.journal).toContainEqual(expect.objectContaining({kind:'native-trigger-admission',elementId:108003163,
  admission:expect.objectContaining({admitted:false})}));expect(state.unhandled).toEqual([]);
});

it('closes the previous Cover clock and does not execute its queued updates after reapplication',()=>{
 // Component lifecycle input: two actual timer applications, not a claim
 // that the real E may ignore its cooldown and be cast again at 4000ms.
 const state=compile({refresh:true}),requests=state.nativeSpApplications;
 expect(requests.filter(e=>e.sourceListenerId==='timer-0').every(e=>e.timeMs<4000)).toBe(true);
 expect(requests.filter(e=>e.sourceListenerId==='timer-4000').length).toBeGreaterThan(0);
 expect(requests.filter(e=>e.sourceListenerId==='timer-4000').every(e=>e.timeMs>5000&&e.timeMs<=14000)).toBe(true);
 expect(state.journal.some(e=>e.reason==='superseded-element-expiry')).toBe(true);
});

it('keeps the actual clear-zero timer running for both heroes after its owner leaves the field',()=>{
 const normal=compile(),switched=compile({exit:true});
 expect(switched.nativeSpApplications.map(e=>[e.timeMs,e.resourceReceiverActorId])).toEqual(normal.nativeSpApplications.map(e=>[e.timeMs,e.resourceReceiverActorId]));
 expect(switched.nativeSpApplications.some(e=>e.timeMs>5000&&e.resourceReceiverActorId==='a')).toBe(true);
});
