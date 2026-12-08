import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';

const objects=[...source.objects,...source.gradeSource.objects],element=objects.find(o=>o.data.fields.elementConfigId===103002288);
const child=objects.find(o=>o.data.fields.elementConfigId===103002408),formulas=source.formulas.map(row=>row.nativeProgram??row);
const create=(node=element,actorDamageReference=true)=>createCnActorSourceTrigger({element:node,objects,formulas,actorDamageReference});
const event=(time,tags=[307])=>({id:`hit-${time}-${tags.join('-')}`,eventType:2,battleTimeSeconds:time,
  sourceSequencePath:[Math.round(time*1000),1],tags});

it('uses the current zero count threshold and tag OR without turning its ten millisecond cooldown off',()=>{
  expect(element.data.fields.triggerIntervalTimes).toBe(0);expect(element.data.fields.triggerInv).toBe(10);
  const runtime=create();expect(runtime).not.toBeNull();expect(runtime.actorDamage).toBe(true);
  const first=runtime.execute(event(0));expect(first).toMatchObject({passed:true,count:1,finished:false});
  expect(first.injections).toEqual([expect.objectContaining({element:child,effectTargetType:0})]);
  expect(runtime.execute(event(0.005))).toMatchObject({passed:false,reason:'cooldown'});
  expect(runtime.execute(event(0.01,[46]))).toMatchObject({passed:true,count:2,finished:false});
  expect(runtime.execute(event(0.02,[]))).toMatchObject({passed:false,reason:'condition'});
  expect(runtime.execute(event(0.02,[307]))).toMatchObject({passed:true,count:3,finished:false});
  expect(runtime.execute(event(40,[46]))).toMatchObject({passed:true,count:4,finished:false});
});

it('does not generalize a negative threshold or an unbound generic owner listener',()=>{
  const invalid=structuredClone(element);invalid.data.fields.triggerIntervalTimes=-1;
  expect(create(invalid)).toBeNull();expect(create(element,false)).toBeNull();
});
