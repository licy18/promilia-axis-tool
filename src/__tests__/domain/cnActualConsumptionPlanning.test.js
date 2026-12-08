import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import li from '../../data/generated/cn-character-sources/cnCharacterSource_108001.json';
import loadoutCatalog from '../../data/cnPlanningLoadoutCatalog.json';
import loadoutEffects from '../../data/cnPlanningLoadoutEffects.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
function run(source,enabled=true,steps){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,characterId=source.bundle.hero.id;
  const actions=(steps??[[characterId*100+12,0,'E'],[characterId*100+13,10000,'Q']]).map(([skillId,startMs,id])=>
    createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs}));
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,teamSlots:[{characterId}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0}},source));
  if(!enabled)delete input.cnCombatContract.actionLayerBindings.nativeLayerState.sourceConsumePacks.consumptionPolicy;
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('does not invent Ruby fire consumption from an E-Q reference that has no available fire',()=>{
  const actual=run(ruby),without=run(ruby,false);
  expect(actual.wholeCharacterAccepted).toBe(false);
  const fire=actual.effects.consumePacks.filter(event=>[103002274,103002277].includes(event.elementId)&&event.consumedCount>0);
  expect(fire).toEqual([]);
  expect(actual.totals.enemyHpDamage).toBe(without.totals.enemyHpDamage);
  expect(actual.unhandled.actionEffects.some(event=>event.reason==='native-common-consume-special-payload-unimplemented')).toBe(false);
},30000);
it('settles Li actual normal-chain fire removal and periodic output through the original core',()=>{
  const steps=[[10800112,0,'E'],...[5400,5700,6260,7340,8520].map((time,index)=>[10800101,time,`A${index}`]),[10800113,13360,'Q']];
  const actual=run(li,true,steps),without=run(li,false,steps);
  expect(actual.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:108001293,selectedElementId:150,
    selectedCount:1,consumedCount:1,hasExecutedTarget:true}));
  expect(actual.effects.commonMarks).toContainEqual(expect.objectContaining({element:'fire',kind:'consume',before:1,after:0}));
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(without.totals.enemyHpDamage);
  expect(actual.totals.selfEnergyChange).toBe(without.totals.selfEnergyChange);
  const dots=actual.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'&&delta.hitKey.includes(':fire-dot:'));
  expect(dots).toHaveLength(6);expect(dots.every(delta=>delta.delta>0)).toBe(true);
  expect(actual.effects.commonMarkHits.filter(hit=>hit.kind==='fire-dot')).toHaveLength(6);
  expect(actual.effects.commonMarkHits.filter(hit=>hit.kind==='fire-dot').every(hit=>hit.enemyHpDamage>0)).toBe(true);
  expect(actual.effects.sourceDamageEvents.some(event=>event.elementId===197)).toBe(false);
},60000);
it('applies Kitchen mastery to actual fire consumption and removes its benefit after expiry',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
    actualLoadout={...loadoutCatalog,effects:loadoutEffects},zero=structuredClone(actualLoadout);
  for(const p of zero.effects.gradeSkills.filter(p=>p.skillEntryId===1900450))
    for(const row of p.overrides.filter(row=>row.elementId===19004501))row.valueParam=row.valueParam.replace(/^1#[^|]*/,'1#0');
  const runKitchen=(data,late=false)=>{
    const steps=[[10800112,0,'E'],...[5400,5700,6260,7340,8520].map((time,index)=>[10800101,time+(late?13000:0),`A${index}`]),[10800113,late?27000:13360,'Q']],
      actions=steps.map(([skillId,startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId:108001,skillId,startMs})),
      input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,observationMs:40000,teamSlots:[{characterId:108001}],
        baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0,
          targetToughness:100000,maxHp:100000000,nativeLoadout:1,soulessenceId:10037,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0}},li,data));
    return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  };
  const actual=runKitchen(actualLoadout),without=runKitchen(zero),late=runKitchen(actualLoadout,true),lateZero=runKitchen(zero,true);
  expect(actual.pendingDamageActions).toEqual([]);expect(late.pendingDamageActions).toEqual([]);
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(without.totals.enemyHpDamage);
  for(const key of ['enemyToughnessDamage','selfEnergyChange'])expect(actual.totals[key]).toBe(without.totals[key]);
  expect(actual.effects.commonMarkHits.filter(hit=>hit.kind==='fire-dot')).toHaveLength(6);
  expect(actual.effects.loadoutLifecycle).toContainEqual(expect.objectContaining({type:'EFFECT_EXPIRED',timeMs:12000,
    sourceIdentity:expect.objectContaining({skillEntryId:1900450})}));
  expect(late.totals).toEqual(lateZero.totals);
},60000);
it('settles Misa actual Wood selection without inventing a Wind SP return',()=>{
  const actual=run(misa),without=run(misa,false);
  const view=r=>({totals:r.totals,energy:r.deltas.filter(d=>d.trackKey==='selfEnergyChange'),
    snapshots:r.snapshots.filter(s=>s.trackKey==='selfEnergyChange'),own:r.effects.ownSpRecovery,common:r.effects.commonMarkHits,
    consumed:r.effects.consumePacks,marks:r.effects.commonMarks});
  writeFileSync('work/cn-team-switch/misa-consumption-sp-audit.json',JSON.stringify({actual:view(actual),without:view(without)},null,2)+'\n');
  expect(actual.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:107002264,selectedElementId:550,
    injectedElementIds:[599],consumedCount:1,selectedCount:1,hasExecutedTarget:true}));
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(without.totals.enemyHpDamage);
  expect(actual.effects.commonMarks).toContainEqual(expect.objectContaining({kind:'consume',element:'wood',before:1,after:0}));
  expect(actual.totals.selfEnergyChange).toBe(without.totals.selfEnergyChange);
  expect(actual.effects.commonMarkHits.filter(hit=>hit.kind==='consumed-sp')).toEqual([]);
  expect(actual.unhandled.actionEffects.some(event=>event.sourceKey?.includes('ast_107002264.asset'))).toBe(false);
},30000);
