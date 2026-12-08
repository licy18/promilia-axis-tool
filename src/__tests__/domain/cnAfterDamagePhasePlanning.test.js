import {it,expect,vi} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const {observed}=vi.hoisted(()=>({observed:[]}));
// Observe the real callbacks without substituting their rules or results.
vi.mock('../../simulation/mechanics/cnWeakBreakRuntime',async importOriginal=>{
  const actual=await importOriginal();
  return {...actual,createCnWeakBreakRuntime(options){
    const runtime=actual.createCnWeakBreakRuntime({...options,onEnter:event=>{
      observed.push({phase:'enter-break-27',hitKey:event.causedByHitKey,timeMs:event.timeMs});return options.onEnter?.(event);
    }});
    if(!runtime)return runtime;
    return {...runtime,afterWeakness(context,packet){
      const result=runtime.afterWeakness(context,packet);
      observed.push({phase:'weakness-settled',hitKey:packet.hitKey,timeMs:packet.timeMs,
        hp:context.after.enemyHp.currentValue,point:context.after.enemyToughness.currentValue});return result;
    }};
  }};
});
vi.mock('../../simulation/mechanics/cnNativeLayerState',async importOriginal=>{
  const actual=await importOriginal();
  return {...actual,compileCnNativeLayerState(options){
    const state=actual.compileCnNativeLayerState(options),receipt=options.actualOwnerReceipts?.at(-1);
    const row=receipt?.eventType===2&&state.nativeLoadoutEvents.find(e=>e.nativeDamagePropertyEventId===receipt.id);
    if(row&&!observed.some(e=>e.phase==='after-damage-2'&&e.hitKey===row.hitKey))
      observed.push({phase:'after-damage-2',hitKey:row.hitKey,timeMs:row.timeMs});
    return state;
  }};
});

function run({targetToughness=76,shield=false,targetSet=false}={}){
  observed.length=0;
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
    input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:111001}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,firstPassiveStartup:1,initialEnergy:100,
         targetToughness,maxHp:1000000,nativeEquipment:(targetSet?[1464111,1464211,1464311,1464611]:[1370911,1371011,1371111,1371211])
           .map(id=>({id,level:0,quality:0,grade:0}))},
      actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:111001,skillId:11100112,startMs:0})]},source,{...attributes,effects}));
  if(shield){input.cnCombatContract.shieldPolicy='native-ordered';
    input.cnCombatContract.initialShields=[{id:'declared-value-shield',kind:'value',remaining:100000,
      damageTypes:[9],elementTypes:[10],sourceIdentity:{asset:'reference/boss-value-shield.asset',localId:'0'}}];}
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return {result,report:createCnResultReport(result)};
}
it.each([false,true])('dispatches actual Falan break before its real four-piece after-damage callback, shield %s',shield=>{
  const {report}=run({shield}),
    entry=report.targetWeakBreak.transitions.find(row=>row.to==='breaking');
  expect(entry).toBeTruthy();const hitKey=entry.causedByHitKey,
    rows=observed.filter(row=>row.hitKey===hitKey),phases=rows.map(row=>row.phase),
    correct=phases.join('|')==='enter-break-27|weakness-settled|after-damage-2';
  if(process.env.PROMILIA_CAPTURE_DAMAGE_PROOFS==='1')writeFileSync(`work/cn-team-switch/after-damage-phase-${correct?'after':'before'}${shield?'-shield':''}.json`,JSON.stringify({
    hitKey,rows,totals:report.totals,point:entry,loadoutEvents:report.effects.equipment.filter(row=>row.eventType===2),
    pending:report.pendingDamageActions,scope:'真实Falan/set13内部回调的只读观察，不是实机或整角验收。'},null,2)+'\n');
  expect(report.pendingDamageActions).toEqual([]);
  const callbacks=report.effects.equipment.filter(row=>row.eventType===2&&row.hitKey===hitKey);
  expect(callbacks).toHaveLength(1);expect(callbacks[0]).toMatchObject({passed:true,
    calculationPhase:'after-hp-and-weakness',nativeDamagePropertyEventId:expect.any(String)});
  if(shield){expect(report.totals.enemyHpDamage).toBe(0);expect(rows.find(row=>row.phase==='weakness-settled').hp).toBe(1000000);}
  else expect(rows.find(row=>row.phase==='weakness-settled').hp).toBeLessThan(1000000);
  expect(phases).toEqual(['enter-break-27','weakness-settled','after-damage-2']);
},45000);
it('keeps each non-breaking actual damage callback single and after its own weakness settlement',()=>{
  const {report}=run({targetToughness:100000});expect(report.targetWeakBreak.transitions).toEqual([]);
  const ids=report.deltas.filter(row=>row.trackKey==='enemyToughnessDamage').map(row=>row.hitKey);expect(ids.length).toBeGreaterThan(0);
  for(const id of ids){
    expect(observed.filter(row=>row.hitKey===id).map(row=>row.phase)).toEqual(['weakness-settled','after-damage-2']);
    expect(report.effects.equipment.filter(row=>row.nativeDamagePropertyEventId&&row.hitKey===id)).toHaveLength(1);
  }
  expect(report.pendingDamageActions).toEqual([]);
},45000);

it('runs the character break property and the four-piece after-hit property on the same actual enemy',()=>{
  const {report}=run({targetSet:true});
  const entry=report.targetWeakBreak.transitions.find(e=>e.to==='breaking');
  expect(entry?.causedByHitKey).toBeTruthy();
  const rows=report.effects.targetElements.filter(e=>e.timeMs===entry.timeMs&&e.kind==='target-property-apply');
  expect(rows.map(e=>e.elementId)).toEqual([111001512,199999115]);
  const [character,loadout]=rows;
  expect(loadout.actorId).toBe(character.actorId);
  expect(loadout).toMatchObject({targetEntityId:'target',causedByHitKey:entry.causedByHitKey,clearType:66,valueRaw:3000});
  expect(report.effects.equipment.filter(e=>e.setId===14&&e.hitKey===entry.causedByHitKey)).toEqual([
    expect.objectContaining({passed:true,nativeDamagePropertyEventId:loadout.nativeDamagePropertyEventId})]);
  expect(report.unhandled.targetEffects.some(e=>e.elementId===199999115)).toBe(false);
},45000);
