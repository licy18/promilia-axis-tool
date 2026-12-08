import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const objects=[...source.objects,...source.gradeSource.objects],trigger=objects.find(row=>row.data.fields.elementConfigId===101008218);
const formulas=source.formulas.map(program=>program.nativeProgram??program);
function run(skillId=10100812,disabled=false,followup=false){
 const data=disabled?structuredClone(source):source;
 if(disabled)for(const object of [...data.objects,...data.gradeSource.objects])if(object.data.fields.elementConfigId===101008218){
  object.data.fields.formulaParams.fields.formulaParamValues[6]=0;object.data.fields.functionParams[6]=0;
 }
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const actions=[createCnPlanningActionDraft({catalog,id:'pepe-action',characterId:101008,skillId,startMs:0})];
 if(followup)actions.push(createCnPlanningActionDraft({catalog,id:'pepe-followup',characterId:101008,skillId:10100801,startMs:8000}));
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:101008}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:6,firstPassiveStartup:1,initialEnergy:100,targetDefense:1000},actions},data));
 return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('preserves the actual Pepe Self/Target recipients and rejects a guessed Source recipient',()=>{
 const runtime=createCnActorSourceTrigger({element:trigger,objects,formulas,skillLogicRows:source.sourceTables.skillsub_logic,actorDamageReference:true});
 expect(runtime).not.toBeNull();
 const input={id:'actual-star-hit',eventType:2,skillId:10100812,battleTimeSeconds:1,sourceSequencePath:[50,1]};
 expect(runtime.execute({...input,skillId:10100801})).toMatchObject({passed:false,reason:'condition'});
 expect(runtime.execute(input).injections.map(row=>[row.element.data.fields.elementConfigId,row.effectTargetType])).toEqual([[101008207,0],[101008219,1]]);
 const changed=structuredClone(trigger);changed.data.fields.triggerEffectList[1].fields.targetType.rawValue=2;
 expect(createCnActorSourceTrigger({element:changed,objects,formulas,skillLogicRows:source.sourceTables.skillsub_logic,actorDamageReference:true})).toBeNull();
});
it('applies the real grade trigger after its triggering HP receipt and sends attack to Self and defense reduction to the Boss',()=>{
 const actual=run(10100812,false,true),disabled=run(10100812,true,true);
 writeFileSync('work/cn-team-switch/pepe-grade-actor-target-actual.json',JSON.stringify(actual,null,2));
 writeFileSync('work/cn-team-switch/pepe-grade-actor-target-disabled.json',JSON.stringify(disabled,null,2));
 const hits=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.actionId==='pepe-action');
 expect(hits(actual).length).toBeGreaterThan(0);expect(hits(actual)[0].delta).toBe(hits(disabled)[0].delta);
 const self=actual.effects.layers.find(row=>row.kind==='native-property-layer-injection'&&row.elementId===101008207);
 const target=actual.effects.targetElements.find(row=>row.kind==='target-property-apply'&&row.elementId===101008219);
 expect(actual.effects.afterDamageTriggers.find(row=>row.elementId===101008218).effectName).toContain('自身：攻击');
 expect(actual.effects.afterDamageTriggers.find(row=>row.elementId===101008218).effectName).toContain('目标：防御');
 expect(self).toMatchObject({actorId:'actor-101008',targetEntityId:'actor-101008',attributeId:1,valueRaw:2000,timeMs:hits(actual)[0].timeMs});
 expect(target).toMatchObject({attributeId:3,valueRaw:-2000,timeMs:hits(actual)[0].timeMs});
 expect(actual.effects.layers.some(row=>row.elementId===101008219&&row.kind==='native-property-layer-injection')).toBe(false);
 expect(hits(actual).length).toBeGreaterThan(1);
 expect(hits(actual)[1].delta).toBeGreaterThan(hits(disabled)[1].delta);
 const lastHit=hits(actual).at(-1).timeMs;
 const ownRows=actual.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===101008207);
 expect(ownRows.at(-1).lifetime.expiresAtMs).toBe(lastHit+10000);
 expect(actual.effects.targetElements.find(row=>row.kind==='target-element-remove'&&row.elementId===101008219&&row.reason==='source-lifetime'))
  .toMatchObject({timeMs:lastHit+10000});
 // The real slot maps this follow-up input to 10100846; it has no damage.
 // It must not be used as fabricated evidence of a buffed attack.
 expect(actual.actions.find(row=>row.id==='pepe-followup').skillId).toBe(10100846);
 expect(actual.deltas.some(row=>row.actionId==='pepe-followup'&&row.trackKey==='enemyHpDamage')).toBe(false);
 expect(actual.pendingDamageActions).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
 expect(actual.passiveStartup.some(row=>row.skillId===10100862)).toBe(false);
},30000);
it('does not apply the star-skill Tag trigger for a real damaging ultimate',()=>{
 const report=run(10100813);
 expect(report.deltas.some(row=>row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);
 expect(report.effects.layers.some(row=>row.kind==='native-property-layer-injection'&&row.elementId===101008207)).toBe(false);
 expect(report.effects.targetElements.some(row=>row.kind==='target-property-apply'&&row.elementId===101008219)).toBe(false);
},30000);
