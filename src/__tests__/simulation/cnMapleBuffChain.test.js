import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {resolveCnZeroElementInjectionProfile} from '../../simulation/mechanics/cnTriggeredSkillCasts';
import {compileCnSkillIndexState} from '../../simulation/mechanics/cnSkillIndexState';
import {createCnSkillCooldownPool} from '../../simulation/mechanics/cnSkillCooldown';
const objects=[...new Map([...source.objects,...source.gradeSource.objects].map(n=>[n.key,n])).values()];
const formulas=[...new Map([...source.formulas,...source.gradeSource.formulas].map(p=>[p.id,{...(p.nativeProgram??p),build:'2160028'}])).values()];
const node=id=>objects.find(n=>n.data.fields.elementConfigId===id);
const make=element=>createCnActorSourceTrigger({element,objects,formulas,skillLogicRows:source.sourceTables.skillsub_logic,partyBeforeSkillReference:true});
it('binds actual 301 real-damage target and preserves the 16ms event interval',()=>{
 const runtime=make(node(199008301));expect(runtime).not.toBeNull();
 expect(createCnActorSourceTrigger({element:node(199008301),objects,formulas,actorDamageReference:true})).not.toBeNull();
 const hit=(id,timeMs)=>({id,actorId:'a',actionId:'A',eventType:2,skillId:19900801,timeMs,battleTimeSeconds:timeMs/1000,sourceSequencePath:[timeMs,2]});
 const first=runtime.execute(hit('first',1000));expect(first.passed).toBe(true);
 expect(first.injections.map(e=>[e.element.data.fields.elementConfigId,e.effectTargetType])).toEqual([[199008302,1]]);
 expect(runtime.execute(hit('recursive',1000)).passed).toBe(false);
 expect(runtime.execute(hit('later',1020)).passed).toBe(true);
});
it('binds the actual BeforeSkill conditional Light/Wood properties instead of treating 305 as a Buff factory',()=>{
 const runtime=make(node(199008305));expect(runtime).not.toBeNull();
 const result=runtime.execute({id:'E',actorId:'a',actionId:'E',eventType:5,skillId:19900812,timeMs:1000,battleTimeSeconds:1,sourceSequencePath:[50,0]});
 expect(result.passed).toBe(true);expect(result.injections.map(e=>e.element.data.fields.elementConfigId)).toEqual([199008314,199008315]);
});
it('keeps an unthrottled recursive direct-damage source unknown',()=>{
 const bad=structuredClone(node(199008301));bad.data.fields.triggerInv=0;expect(make(bad)).toBeNull();
});
it('reads the actual OR zero conditions and native skill-index child',()=>{
 const profile=resolveCnZeroElementInjectionProfile({element:node(199008303),objects});
 expect(profile).toMatchObject({zeroElement:true,conditionMode:1,conditionElementIds:[199008300,199008401]});
 expect(profile.element.data.fields.elementConfigId).toBe(199008023);
});
it('preserves execute-zero and free-base cooldown setters and source-ordered index expiry',()=>{
 const snapshot=source.roster.sourceSnapshotId,scenario={build:'2160028',sourceSnapshot:{id:snapshot},time:{durationMs:15000},
  actors:[{id:'a',characterId:199008,source:{character:source.bundle.hero}}],actions:[{id:'E',actorId:'a',skillId:19900812,startMs:1000}]};
 const state=compileCnSkillIndexState({scenario,events:[{id:'extra',build:'2160028',operation:'apply',actorId:'a',actionId:'E',timeMs:1020,
  sourceSequencePath:[51,2],element:node(199008023),admitted:true,skillAvailable:true}],
  timers:{policy:'source-unscaled-grid-reference',sourceSnapshotId:snapshot,stepMs:20}});
 expect(state.cooldownModifications).toHaveLength(2);
 expect(state.cooldownModifications[0]).toMatchObject({skillId:19900812,setCurrent:true,value:0,useBasePeriod:false});
 expect(state.cooldownModifications[1]).toMatchObject({skillId:19900812,setCurrent:true,useBasePeriod:true});
 const end=state.cooldownModifications[1].timeMs;
 expect(state.resolve({actorId:'a',skillId:19900812,timeMs:end,sourceSequencePath:[end/20,0]})).toBe(1);
 expect(state.resolve({actorId:'a',skillId:19900812,timeMs:end,sourceSequencePath:[end/20,5]})).toBe(0);
 const pool=createCnSkillCooldownPool({cooldownMs:24000});pool.cast();expect(pool.ready()).toBe(false);
 pool.setCurrent(0);expect(pool.ready()).toBe(true);pool.setCurrent(0,true);expect(pool.snapshot().remainingMs).toBe(24000);
});
