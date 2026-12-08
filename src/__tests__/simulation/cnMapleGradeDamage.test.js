import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8'));
const objects=[...source.objects,...source.gradeSource.objects],element=objects.find(node=>node.data.fields.elementConfigId===199008402);
const make=(node=element,partyDamageReference=true)=>createCnActorSourceTrigger({element:node,objects,partyDamageReference});
const event=(changes={})=>({id:'misa-hit',eventType:2,actorId:'misa',skillId:10700212,skillSlot:3,isControlling:true,
 timeMs:1000,battleTimeSeconds:1,sourceSequencePath:[50,2],...changes});
it('reads actual AllHero ANDNOT conditions and admits only the current Hero outside slot201',()=>{
 expect(make(element,false)).toBeNull();const runtime=make();expect(runtime?.partyDamage).toBe(true);
 expect(runtime.matches(event())).toBe(true);expect(runtime.matches(event({skillSlot:201}))).toBe(false);
 expect(runtime.matches(event({isControlling:false}))).toBe(false);
 const result=runtime.execute(event());expect(result.passed).toBe(true);
 expect(result.injections[0].element.data.fields.elementConfigId).toBe(199008403);
 expect(runtime.execute(event({id:'recursive'})).reason).toBe('cooldown');
 expect(runtime.execute(event({id:'next',timeMs:1020,battleTimeSeconds:1.02})).passed).toBe(true);
});
it('requires actual skill slot and control state instead of treating missing operands as false',()=>{
 const runtime=make();expect(()=>runtime.matches(event({skillSlot:undefined}))).toThrow('槽');
 expect(()=>runtime.matches(event({isControlling:undefined}))).toThrow('主控状态');
});
it('keeps other unimplemented stay-condition shapes unknown',()=>{
 const node=structuredClone(element);node.data.fields.triggerConditionList[1].fields.conditionParam2=2;
 expect(make(node)).toBeNull();
});
