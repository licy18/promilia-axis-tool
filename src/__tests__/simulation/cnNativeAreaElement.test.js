import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createCnNativeAreaElement} from '../../simulation/mechanics/cnNativeAreaElement';
import {createCnTargetElementState} from '../../simulation/mechanics/cnTargetElementState';
const enemy=source.summonSource.enemySources['310283'];
const area=enemy.objects.find(o=>o.data.fields.elementConfigId===310283066);
const taunt=enemy.objects.find(o=>o.data.fields.elementConfigId===108002103);
import maple from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
const fixedArea=maple.objects.find(o=>o.data.fields.elementConfigId===199008312);
const context=timeMs=>({timeMs,sourceSequencePath:[timeMs/20,5,0,2]});
function make(){
  const events=[];let targets=['boss'];
  const value=createCnNativeAreaElement({element:area,origin:{id:'own',timeMs:4860},
    queryTargets:()=>({policy:'stationary-default-hit-area-overlap-reference',geometryObserved:false,targetIds:targets}),
    emit:event=>events.push(event)});
  return {value,events,setTargets:value=>{targets=value;}};
}
it('keeps actual finite WithoutDelete children independent across exit, expiry and creator field clear',()=>{
  const events=[];let targets=['maple'];
  const value=createCnNativeAreaElement({element:fixedArea,origin:{id:'Q-area',timeMs:0},
    queryTargets:()=>({policy:'stationary-default-hit-area-overlap-reference',geometryObserved:false,targetIds:targets}),emit:row=>events.push(row)});
  value.start(context(0));value.clear(context(20));expect(value.snapshot().stopped).toBe(false);targets=['misa'];
  for(let timeMs=20;timeMs<=10000;timeMs+=20)value.update(context(timeMs));
  value.stop(context(10000));value.update(context(10020));
  expect(events[0]).toMatchObject({timeMs:0,targetId:'maple',sourceAreaOwned:false});
  expect(events.some(row=>row.targetId==='misa')).toBe(true);expect(events.every(row=>row.sourceAreaOperation==='apply'&&row.sourceAreaOwned===false)).toBe(true);
  expect(events.at(-1).timeMs).toBe(10000);expect(value.snapshot().stopped).toBe(true);
});
it('checks the actual Cylinder area immediately and repeats at its source float32 interval',()=>{
  const s=make();s.value.start(context(4860));
  for(let timeMs=4860;timeMs<5880;timeMs+=20)s.value.update(context(timeMs));
  expect(s.events).toHaveLength(1);s.value.update(context(5880));
  expect(s.events.map(event=>event.timeMs)).toEqual([4860,5880]);
  expect(s.events.every(event=>event.sourceKey===taunt.key&&event.sourceAreaOperation==='apply')).toBe(true);
  expect(s.value.snapshot()).toMatchObject({geometryObserved:false,hostPhaseObserved:false,targetIds:['boss']});
});
it('removes WithDelete children on exit and executor removal without repeating a clear',()=>{
  const s=make();s.value.start(context(4860));s.setTargets([]);
  for(let timeMs=4880;timeMs<=5880;timeMs+=20)s.value.update(context(timeMs));
  expect(s.events.at(-1)).toMatchObject({timeMs:5880,sourceAreaOperation:'clear',targetId:'boss'});
  s.setTargets(['boss']);for(let timeMs=5900;timeMs<=6900;timeMs+=20)s.value.update(context(timeMs));
  s.value.stop(context(7000));s.value.stop(context(7020));s.value.update(context(7040));
  expect(s.events.filter(event=>event.sourceAreaOperation==='clear').map(event=>event.timeMs)).toEqual([5880,7000]);
  expect(s.value.snapshot()).toMatchObject({stopped:true,targetIds:[]});
});
it('uses shared target Cover and lifetime state and clears only the currently owned area child',()=>{
  const snapshot=source.sourceSnapshotId,scenario={sourceSnapshot:{id:snapshot},actors:[{id:'lulu',characterId:108002}],
    enemy:{id:'boss'},actions:[{id:'Q',actorId:'lulu'}],time:{durationMs:12000}};
  const state=createCnTargetElementState({scenario,objects:enemy.objects,formulas:source.formulas.map(f=>f.nativeProgram??f),
    binding:{policy:'declared-empty-target-element-reference',sourceSnapshotId:snapshot,targetId:'boss',abnormalResistance:0,
      randomSource:{policy:'seeded-reference',seed:12345},updateClock:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20},
      controlReference:{policy:'stationary-hypothetical-target-no-extra-immunity',diminishingReturns:false}}});
  const event=(id,timeMs,areaId,operation='apply')=>({id,actorId:'lulu',actionId:'Q',timeMs,sourceSequencePath:[timeMs/20,5],
    nativeEnemyInstanceId:'npc',selfEntityId:'npc',sourceEntityId:'lulu',sourceAreaInstanceId:areaId,sourceAreaOperation:operation,
    areaOverlapPolicy:'stationary-default-hit-area-overlap-reference',geometryObserved:false});
  expect(state.inject(event('first',4860,'old'),taunt)).toMatchObject({handled:true,admitted:true});
  expect(state.journal.find(row=>row.kind==='target-taunt-reference')).toMatchObject({tauntTargetId:'npc',durationMs:2020});
  state.inject(event('refresh',5880,'new'),taunt);
  const removals=state.commands.filter(row=>row.operation==='remove').length;
  state.inject(event('old-clear',6000,'old','clear'),taunt);
  expect(state.commands.filter(row=>row.operation==='remove')).toHaveLength(removals);
  state.inject(event('new-clear',6020,'new','clear'),taunt);
  expect(state.journal.at(-1)).toMatchObject({kind:'target-element-remove',timeMs:6020,reason:'source-area-clear'});
  expect(state.pending).toEqual([]);
});
