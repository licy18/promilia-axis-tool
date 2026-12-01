import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
function run({zeroRatio=false,maxHp=100000}={}){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const current=zeroRatio?{...source,objects:source.objects.map(object=>{
    if(object.source.localId!=='0'||object.data.fields.elementConfigId!==951)return object;
    const f=object.data.fields,parameters=[...f.formulaParams.fields.formulaParamValues];parameters[8]=0;
    return {...object,data:{...object.data,fields:{...f,functionParams:parameters,formulaParams:{...f.formulaParams,
      fields:{...f.formulaParams.fields,formulaParamValues:parameters}}}}};
  })}:source;
  const actions=[[19900812,0,'E'],[19900801,4100,'A'],[19900813,8580,'Q']].map(([skillId,startMs,id])=>
    createCnPlanningActionDraft({catalog,id,characterId:199008,skillId,startMs}));
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,teamSlots:[{characterId:199008}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,attack:1000,firstPassiveStartup:1,nativePanel:0,initialEnergy:100,maxHp,grade:0}},current));
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('settles native light through the real core while preserving stock, causal action and acquisition skill identity',()=>{
  const actual=run(),minimum=run({zeroRatio:true});
  const hits=actual.effects.commonMarkHits.filter(hit=>hit.kind==='light-held');
  expect(hits.length).toBeGreaterThan(0);expect(actual.wholeCharacterAccepted).toBe(false);
  expect(hits.some(hit=>hit.actionId==='A'&&hit.sourceIdentity.nativeSkillId===19900812&&hit.sourceIdentity.causedByHitKey)).toBe(true);
  expect(actual.effects.commonMarks).toContainEqual(expect.objectContaining({element:'light',before:0,after:1}));
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(minimum.totals.enemyHpDamage);
  expect(actual.totals.enemyToughnessDamage).toBe(minimum.totals.enemyToughnessDamage);
  expect(actual.totals.selfEnergyChange).toBe(minimum.totals.selfEnergyChange);
  expect(parseCnHeadlessReport(actual)).not.toBeNull();
  expect(actual.effects.commonMarkHits.every((hit,index,all)=>index===0||hit.timeMs>=all[index-1].timeMs)).toBe(true);
},30000);
it('does not impose a positive-HP gate on source light callbacks after the reference enemy HP is exhausted',()=>{
  const actual=run({maxHp:1}),hits=actual.effects.commonMarkHits.filter(hit=>hit.kind==='light-held');
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.some(hit=>hit.enemyHpDamage===0)).toBe(true);
  expect(actual.effects.sourceDamageEvents.some(event=>event.elementId===951)).toBe(true);
},30000);
