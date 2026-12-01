import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_107003.json';
import protagonist from '../../data/generated/cn-character-sources/cnCharacterSource_199001.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
function run(initialEnergy,enabled=true,level=1,currentSource=source,grade=0){
 const characterId=currentSource.bundle.hero.id,skillId=currentSource.roster.characters[0].actions.find(action=>action.actionKind==='star-skill').skillId;
 const action=createCnPlanningActionDraft({catalog,id:'E',characterId,skillId,startMs:0});
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions:[action],teamSlots:[{characterId}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy,skillLevel:level,grade}},currentSource));
 if(!enabled)delete input.cnCombatContract.actionLayerBindings.ownSpRecovery.ordinaryPolicy;
 const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
 return {report:createCnResultReport(result),effectiveLevel:result.compilation.scenario.actors[0].nativeOwnedSkills.levels[skillId]};
}
it('executes the actual ordinary E own-SP injections through final energy settlement',()=>{
 const resolved=run(0),actual=resolved.report,without=run(0,false).report;
 const entries=actual.effects.ownSpRecovery.filter(row=>[107003163,107003164].includes(row.elementId));
 expect(entries.length).toBeGreaterThan(0);expect(entries.every(row=>row.admitted)).toBe(true);
 expect(entries.filter(row=>row.elementId===107003163).every(row=>row.amount===0.5)).toBe(true);
 expect(entries.filter(row=>row.elementId===107003164).every(row=>row.amount===1)).toBe(true);
 const total=entries.reduce((sum,row)=>sum+row.delta,0);
 expect(total).toBeGreaterThan(0);expect(actual.totals.selfEnergyChange-without.totals.selfEnergyChange).toBeCloseTo(total,4);
 expect(actual.totals.enemyHpDamage).toBe(without.totals.enemyHpDamage);
 expect(actual.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_107003163.asset'))).toBe(false);
 expect(entries.every(row=>row.recoveryPolicy==='source-own-opaque-control-zero-interval-reference'&&row.levelBinding.effectiveLevel===resolved.effectiveLevel)).toBe(true);
});
it('retains source attempts at full energy and applies the existing receiver cap',()=>{
 const {report}=run(100),entries=report.effects.ownSpRecovery.filter(row=>[107003163,107003164].includes(row.elementId));
 expect(entries.length).toBeGreaterThan(0);expect(entries.every(row=>row.amount>0&&row.delta===0)).toBe(true);
});
it('evaluates the real instant Cover protagonist SP payload by grade instead of treating it as a lasting Buff',()=>{
 const zero=run(0,true,1,protagonist,0).report,one=run(0,true,1,protagonist,1).report;
 const events=report=>report.effects.ownSpRecovery.filter(row=>row.elementId===199001262);
 expect(events(zero).length).toBeGreaterThan(0);expect(events(zero).every(row=>!row.admitted&&row.delta===0)).toBe(true);
 expect(events(one).some(row=>row.admitted&&row.amount===1&&row.delta>0)).toBe(true);
 expect(zero.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_199001262.asset'))).toBe(false);
});
