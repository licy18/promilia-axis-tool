import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-original-skill-slot-2451868.json';
import {compileCnSkillIndexState} from '../../simulation/mechanics/cnSkillIndexState';

const scenario={sourceSnapshot:{id:source.sourceSnapshotId},actors:[{id:'a',characterId:103002,source:{character:source.rubyHero}}],
  actions:[{id:'E',actorId:'a'}],time:{durationMs:8000}};
const timers={policy:'source-unscaled-grid-reference',sourceSnapshotId:source.sourceSnapshotId,stepMs:20};
const event=(id,timeMs=0,elementId=103002212)=>({id,build:'2160028',actorId:'a',actionId:'E',timeMs,sourceSequencePath:[timeMs/20,1,0],
  operation:'apply',admitted:true,skillAvailable:true,element:source.objects.find(object=>object.data.fields.elementConfigId===elementId)});
const slot=(state,timeMs,path=[999,9])=>state.resolveSlot({actorId:'a',slot:1,fallbackSkillId:10300201,timeMs,sourceSequencePath:path});
const index=(state,skillId,timeMs)=>state.resolve({actorId:'a',skillId,timeMs,sourceSequencePath:[999,9]});

it('replaces the native normal slot and restores the base slot using the float32 update clock',()=>{
  const state=compileCnSkillIndexState({scenario,timers,events:[event('first')]});
  expect(slot(state,100)).toBe(10300202);expect(index(state,10300202,100)).toBe(1);
  expect(slot(state,4000)).toBe(10300202);
  expect(slot(state,4020,[201,1,0])).toBe(10300202);
  expect(slot(state,4020,[201,5,0])).toBe(10300201);
  expect(index(state,10300202,4040)).toBe(0);
  expect(state.journal.find(entry=>entry.kind==='source-original-skill-duration').expiresAtMs).toBe(4020);
});
it('invalidates the old expiry when the same Cover source is reapplied',()=>{
  const state=compileCnSkillIndexState({scenario,timers,events:[event('first'),event('again',1000)]});
  expect(slot(state,4500)).toBe(10300202);expect(slot(state,5040)).toBe(10300201);
  expect(state.journal).toContainEqual({id:'first:expiry',applied:false,reason:'superseded-application'});
});
it('resets both native targets without resurrecting an overlapping switch',()=>{
  const first=event('first'),second=event('second',1000,103002208);
  const state=compileCnSkillIndexState({scenario,timers,events:[first,second]});
  expect(index(state,10300201,2000)).toBe(2);
  expect(index(state,10300201,4040)).toBe(0);expect(index(state,10300202,4040)).toBe(0);
  const clear={...first,id:'clear',operation:'remove-source',timeMs:1000,sourceSequencePath:[50,2,0]};
  const removed=compileCnSkillIndexState({scenario,timers,events:[first,clear]});
  expect(slot(removed,1200)).toBe(10300201);
});
it('supports the real permanent Overlying slot replacement and requires actual slot sources',()=>{
  const actor={id:'a',characterId:111001,source:{character:source.falanHero}};
  const state=compileCnSkillIndexState({scenario:{...scenario,actors:[actor]},events:[event('permanent',0,111001559)]});
  expect(slot(state,7000)).toBe(11100105);
  expect(()=>compileCnSkillIndexState({scenario:{...scenario,actors:[{id:'a',characterId:103002}]},timers,events:[event('bad')]})).toThrow('actual actor hero source');
});
