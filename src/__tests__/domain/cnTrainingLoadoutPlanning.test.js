import {it,expect} from 'vitest';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import summer from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import catalogData from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const sources=[pepe,summer,han].map(s=>createImmutableRuntimeSource(s,r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,
 r.roster,r.summonSource,r.gradeSource,r.runtimeElementDependencies])),loadout={...catalogData,effects},zero=structuredClone(loadout);
// Ablate the native level parameter, not the descriptive compiled modifier.
for(const p of zero.effects.gradeSkills.filter(p=>p.skillEntryId===1901010))for(const r of p.overrides.filter(r=>r.elementId===19010102))
 r.valueParam=r.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
function run(characterId,mode,data,grade=0){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
  baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0,
    nativeLoadout:0,nativeEquipment:[],soulessenceId:null,maxHp:100000000,targetToughness:100000},
  wearer={...baseline,nativeLoadout:1,soulessenceId:10021,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade},
  cast=(id,slot,startMs,extra={})=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs,...extra}),
  swap=(id,actor,target,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:actor,targetCharacterId:target,startMs}),
  actions=mode==='negative'?[cast('A',1,0),cast('H',10,4000,{chargeDurationMs:0})]:mode==='exit'?
    [cast('E',12,0),cast('H',10,7500),swap('out',characterId,101003,9000),swap('back',101003,characterId,11000),cast('return-A',1,14000),cast('late-A',1,24000)]:
    [cast('E',12,0),cast('H',10,7500),cast('Q',13,14000),cast('late-A',1,24000)],
  input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,baseline,baselinesByCharacter:{[characterId]:wearer,101003:baseline},
    observationMs:36000,teamSlots:[{characterId},{characterId:101003}],actions},sources.filter(s=>[characterId,101003].includes(s.bundle.hero.id)),data,null)),
  core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
 return createCnResultReport(core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true})));
}
const life=r=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1901010),
 compare=(a,z)=>{expect(a.pendingDamageActions).toEqual([]);expect(z.pendingDamageActions).toEqual([]);
  expect(a.totals.enemyToughnessDamage).toBe(z.totals.enemyToughnessDamage);expect(a.totals.selfEnergyChange).toBe(z.totals.selfEnergyChange);},
 neutralDelta=(r,d)=>r.deltas.find(n=>n.hitKey===d.hitKey&&n.trackKey===d.trackKey)?.delta;
it.each([0,4])('applies the real Training tier %s after light damage, refreshes one child, and expires both native instances',grade=>{
 const a=run(101008,'natural',loadout,grade),z=run(101008,'natural',zero,grade);compare(a,z);
 expect(a.totals.enemyHpDamage).toBeGreaterThan(z.totals.enemyHpDamage);
 const checks=a.effects.equipment.filter(e=>e.skillId===1901010&&e.passed),gains=a.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===19010102&&e.applied);
 expect(checks).toHaveLength(9);expect(gains).toHaveLength(checks.length);
 expect(new Set(checks.map(c=>c.hitKey)).size).toBe(checks.length);
 for(const e of gains)expect(e).toMatchObject({actorId:'actor-101008',targetEntityId:'actor-101008',
   attributeId:54,valueRaw:grade?4800:2400,layerCount:1,parentElementId:19010105});
 for(const c of checks){
   expect(c).toMatchObject({kind:'native-loadout-after-damage-owned-buff-trigger',nativeAfterDamageOwnedBuffEventId:c.eventId,
     actorId:'actor-101008',eventType:2,calculationPhase:'after-hp-and-weakness',skillEntryId:1901010,level:grade+1});
   const hit=a.deltas.find(d=>d.hitKey===c.hitKey&&d.trackKey==='enemyHpDamage');expect(hit.delta).toBe(neutralDelta(z,hit));
 }
 const expiries=life(a).filter(e=>e.type==='EFFECT_EXPIRED');expect(expiries).toHaveLength(6);
 // Multiple light hits refresh the parent. The first application's old deadline cannot clear it.
 expect(expiries[0].timeMs).toBeGreaterThan(1700+5000);
 for(const d of a.deltas.filter(d=>d.actionId==='late-A'))expect(d.delta).toBe(neutralDelta(z,d));
 expect(a.activeLoadoutEffects.filter(e=>e.sourceIdentity?.skillEntryId===1901010)).toEqual([]);
},60000);
it('does not turn Summer light damage into earth damage even though it repeatedly triggers the same owned Buff',()=>{
 const a=run(109002,'natural',loadout),z=run(109002,'natural',zero);compare(a,z);expect(a.totals).toEqual(z.totals);
 expect(a.effects.equipment.filter(e=>e.skillId===1901010&&e.passed).length).toBeGreaterThan(1);
 expect(life(a).some(e=>e.type==='EFFECT_EXPIRED')).toBe(true);
},60000);
it('retains the clear0 graph through actual exit and boosts the return hit until native parent expiry',()=>{
 const a=run(101008,'exit',loadout),z=run(101008,'exit',zero);compare(a,z);
 expect(a.teamSwitches.requests.every(r=>r.accepted)).toBe(true);
 const rows=life(a),child=rows.filter(e=>e.type==='EFFECT_APPLIED'&&e.modifiers.some(m=>m.attributeId===54)).at(-1),
  exit=a.playerSwitchExits.exits.find(e=>e.requestId==='out'&&e.actorId==='actor-101008'),
  end=rows.find(e=>e.type==='EFFECT_EXPIRED'&&e.effectId===child.effectId&&e.timeMs>child.timeMs);
 expect(exit.leftAtMs).toBeGreaterThan(child.timeMs);expect(end.timeMs).toBeGreaterThan(exit.leftAtMs);
 expect(rows.some(e=>e.type==='EFFECT_REMOVED'&&e.timeMs>=child.timeMs)).toBe(false);
 expect(a.deltas.some(d=>d.actionId==='return-A'&&d.delta>neutralDelta(z,d))).toBe(true);
 for(const d of a.deltas.filter(d=>d.actionId==='late-A'))expect(d.delta).toBe(neutralDelta(z,d));
},60000);
it('requires a real light-damage receipt rather than admitting the Buff on an ordinary earth input',()=>{
 const a=run(101008,'negative',loadout),z=run(101008,'negative',zero);compare(a,z);expect(a.totals).toEqual(z.totals);
 expect(life(a)).toEqual([]);expect(a.effects.equipment.filter(e=>e.skillId===1901010&&e.passed)).toEqual([]);
},60000);
