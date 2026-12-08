import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
const enemy=source.summonSource.enemySources['310283'],element=enemy.objects.find(o=>o.data.fields.elementConfigId===310283074);
const make=()=>createCnActorSourceTrigger({element,objects:enemy.objects,nativeEnemyDamageReference:true});
const event=(time,id)=>({id,eventType:2,battleTimeSeconds:time,sourceSequencePath:[Math.round(time*50),5]});
it('uses the real empty AND condition and interval/counter while retaining Enemy policy',()=>{
  const trigger=make();expect(trigger).not.toBeNull();
  expect(trigger).toMatchObject({enemyDamage:true,itemDamage:false,entityDamage:true,policy:'source-enemy-after-damage-target-property-reference'});
  expect(trigger.matches(event(4,'hit'))).toBe(true);
  const first=trigger.execute(event(4,'first'));
  expect(first).toMatchObject({passed:true,count:1});expect(first.injections[0].element.data.fields.elementConfigId).toBe(310283075);
  expect(trigger.execute(event(4.5,'too-soon'))).toMatchObject({passed:false,reason:'cooldown'});
  expect(trigger.execute(event(5,'ready'))).toMatchObject({passed:true,count:2});
  expect(trigger.snapshot()).toMatchObject({count:2,maximum:999});
});
it('preserves the existing owner rejection and explicitly enabled Coffin empty-AND support',()=>{
  expect(createCnActorSourceTrigger({element,objects:enemy.objects})).toBeNull();
  expect(createCnActorSourceTrigger({element,objects:enemy.objects,coffinDamageReference:true}))
    .toMatchObject({itemDamage:true,enemyDamage:false,policy:'source-coffin-after-damage-target-property-reference'});
});
