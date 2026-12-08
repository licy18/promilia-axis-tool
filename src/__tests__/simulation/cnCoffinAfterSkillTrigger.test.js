import {it,expect} from 'vitest';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
const objects=lan.summonSource.objects,element=objects.find(node=>node.data.fields.elementConfigId===101014130);
it('requires explicit Item event routing and preserves the source zero interval-count threshold',()=>{
  expect(createCnActorSourceTrigger({element,objects,formulas:lan.formulas})).toBeNull();
  const runtime=createCnActorSourceTrigger({element,objects,formulas:lan.formulas,coffinSkillReference:true});
  expect(runtime).not.toBeNull();expect(runtime.itemSkill).toBe(true);
  const event={id:'born-stop',eventType:6,skillId:48014107,battleTimeSeconds:2.6,sourceSequencePath:[130,5,0]};
  expect(runtime.execute({...event,eventType:5})).toMatchObject({passed:false,reason:'event-type'});
  expect(runtime.execute({...event,skillId:48014101})).toMatchObject({passed:false,reason:'condition'});
  const first=runtime.execute(event);expect(first.passed).toBe(true);expect(first.injections[0].element.data.fields.elementConfigId).toBe(101014131);
  expect(runtime.execute({...event,id:'periodic-stop',skillId:48014105,battleTimeSeconds:9.8}).passed).toBe(true);
});
it('matches the exact damage element OR list with the shared forty-millisecond Item cooldown',()=>{
  const source=objects.find(node=>node.data.fields.elementConfigId===480141021);
  expect(createCnActorSourceTrigger({element:source,objects,formulas:lan.formulas})).toBeNull();
  const runtime=createCnActorSourceTrigger({element:source,objects,formulas:lan.formulas,coffinDamageReference:true});
  expect(runtime?.itemDamage).toBe(true);
  const event={id:'first-hit',eventType:2,elementId:480141015,battleTimeSeconds:1,sourceSequencePath:[50,5,0]};
  expect(runtime.execute(event).passed).toBe(true);
  expect(runtime.execute({...event,id:'too-early',elementId:101014084,battleTimeSeconds:1.02})).toMatchObject({passed:false,reason:'cooldown'});
  expect(runtime.execute({...event,id:'unrelated',elementId:480141010,battleTimeSeconds:1.06})).toMatchObject({passed:false,reason:'condition'});
  for(const [index,elementId]of [101014084,101014089,101014097].entries()){
    const result=runtime.execute({...event,id:`hit-${index}`,elementId,battleTimeSeconds:1.06+index*.06});
    expect(result.passed).toBe(true);expect(result.injections[0].element.data.fields.elementConfigId).toBe(480141022);
  }
});
