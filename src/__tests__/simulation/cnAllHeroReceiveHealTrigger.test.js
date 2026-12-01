import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
const objects=source.summonSource.objects,element=objects.find(object=>object.data.fields.elementConfigId===108002117);
const create=()=>createCnActorSourceTrigger({element,objects,formulas:source.formulas,partyHealReference:true});
const event=(timeMs,actorId='a',elementId=108002071,eventType=17)=>({id:`heal:${actorId}:${timeMs}:${elementId}`,
  actorId,timeMs,battleTimeSeconds:timeMs/1000,elementId,eventType,sourceSequencePath:[Math.floor(timeMs/20),5,0]});
it('requires explicit party scope and only admits the configured receive-heal source element',()=>{
  expect(createCnActorSourceTrigger({element,objects,formulas:source.formulas})).toBeNull();
  const runtime=create();expect(runtime.partyHeal).toBe(true);
  expect(runtime.execute(event(0,'a',108002122))).toMatchObject({passed:false,reason:'condition'});
  expect(runtime.execute(event(0,'a',108002071,2))).toMatchObject({passed:false,reason:'event-type'});
  expect(runtime.execute(event(0))).toMatchObject({passed:true,count:1});
});
it('shares the exact native cooldown across different receiving heroes without requiring a positive HP delta',()=>{
  const runtime=create();expect(runtime.execute({...event(0),appliedHealing:0})).toMatchObject({passed:true,count:1});
  expect(runtime.execute(event(0,'b'))).toMatchObject({passed:false,reason:'cooldown'});
  expect(runtime.execute(event(99,'c'))).toMatchObject({passed:false,reason:'cooldown'});
  expect(runtime.execute(event(100,'b'))).toMatchObject({passed:true,count:2});
});
it('keeps the actual AllHero SP effect and ignores the unused TargetParam2 for an AllHero selector',()=>{
  expect(element.data.fields.triggerTargetParam2).toBe(30000);
  const result=create().execute(event(0));
  expect(result.injections).toHaveLength(1);
  expect(result.injections[0].element).toMatchObject({source:{type:'ConfigTSpElementParams'},data:{fields:{elementConfigId:480066000}}});
});
