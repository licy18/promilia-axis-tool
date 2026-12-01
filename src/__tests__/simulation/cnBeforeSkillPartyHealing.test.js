import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-dance-soul-2451868.json';
import formulas from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {supportsCnOwnHealingSource} from '../../simulation/mechanics/cnLayerInjections';

const root=source.records.find(o=>o.source.type==='ConfigTTriggerElementParams'),heal=source.records.find(o=>o.source.type==='ConfigTDamageElementParams'),
 skillLogicRows=[{skillId:10800522,skillTag:'8'},{skillId:10100821,skillTag:'22'},{skillId:10800512,skillTag:'3'}],
 create=(objects=source.records,extra={})=>createCnActorSourceTrigger({element:root,objects,formulas:formulas.formulas,skillLogicRows,
   partyBeforeSkillReference:true,ownerBuffReference:true,...extra}),
 event=skillId=>({id:'actual-cast',eventType:5,actorId:'caster',skillId,timeMs:5000,battleTimeSeconds:5,sourceSequencePath:[250,0,1]});
it('requires a declared party recipient-maxhp reference rather than treating formula 108 as owner healing',()=>{
 expect(supportsCnOwnHealingSource({element:heal,formulas:formulas.formulas})).toBe(false);
 expect(supportsCnOwnHealingSource({element:heal,formulas:formulas.formulas,recipientMaxHpReference:true})).toBe(true);
 expect(create(undefined,{partyBeforeSkillReference:false})).toBeNull();
});
it.each([10800522,10100821])('retains both real leaves for source skill tag %s',skillId=>{
 const runtime=create();expect(runtime).not.toBeNull();expect(runtime.partyBeforeSkill).toBe(true);
 const result=runtime.execute(event(skillId));expect(result.passed).toBe(true);expect(result.injections).toHaveLength(2);
 expect(result.injections.map(e=>e.element.data.fields.elementConfigId)).toEqual([19010802,19010803]);
 expect(result.injections.every(e=>e.effectTargetType===15)).toBe(true);
});
it('rejects an ordinary star skill and keeps no half-applied property',()=>{
 const r=create().execute(event(10800512));expect(r.passed).toBe(false);expect(r.injections??[]).toEqual([]);
});
it('does not interpret the unused healing weakness scalar as actual toughness damage',()=>{
 expect(heal.data.fields.weakBreakDamageRate).toBe(10000);
 const objects=structuredClone(source.records);objects.find(o=>o.source.type==='ConfigTDamageElementParams').data.fields.weakBreakDamageRate=0;
 expect(create(objects)).not.toBeNull();
});
it.each(['snapshot','formula','recoverSP'])('does not admit an unbound party heal variation: %s',mode=>{
 const objects=structuredClone(source.records),h=objects.find(o=>o.source.type==='ConfigTDamageElementParams').data.fields;
 if(mode==='snapshot')h.snapshot=true;if(mode==='formula')h.formulaParams.fields.function_2=103;if(mode==='recoverSP')h.recoverSP=10;
 expect(create(objects)).toBeNull();
});
