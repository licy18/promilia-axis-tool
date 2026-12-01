import {it,expect} from 'vitest';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import catalogData from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const sources=[lan,han,luluka,xiaoyu].map(s=>createImmutableRuntimeSource(s,r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,
 r.roster,r.summonSource,r.gradeSource,r.runtimeElementDependencies])),loadout={...catalogData,effects},zero=structuredClone(loadout);
for(const p of zero.effects.gradeSkills.filter(p=>p.skillEntryId===1900980))for(const row of p.overrides.filter(r=>r.elementId===19009802))
 row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
function run(negative,data,grade=0){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,owner=negative?101003:101014,
  baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0,
   nativeLoadout:0,nativeEquipment:[],soulessenceId:null,maxHp:100000000,targetToughness:100000},
  wearer={...baseline,nativeLoadout:1,soulessenceId:10120,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade},
  cast=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs}),
  party=[owner,108002,101010],actions=negative?[cast('non-ice-A',owner,1,0)]:[
   cast('owner-E',owner,12,0),createCnPlanningSwitchDraft({catalog,id:'to-partner',actorCharacterId:owner,targetCharacterId:108002,startMs:5000}),
   cast('partner-Q',108002,13,9000)],
  input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,baseline,baselinesByCharacter:{[owner]:wearer,108002:baseline,101010:baseline},
   teamSlots:party.map(characterId=>({characterId})),observationMs:40000,actions},sources.filter(s=>party.includes(s.bundle.hero.id)),data,null)),
  core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
 return createCnResultReport(core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true})));
}
it.each([0,4])('applies native tier %s to a switched teammate ice-mark hit while preserving all ordinary damage',grade=>{
 const a=run(false,loadout,grade),z=run(false,zero,grade),mark=a.effects.commonMarkHits.find(h=>h.actorId==='actor-108002'&&h.element==='ice');
 expect(a.pendingDamageActions).toEqual([]);expect(z.pendingDamageActions).toEqual([]);expect(mark).toBeTruthy();
 expect(a.effects.commonMarks.some(e=>e.kind==='consume'&&e.element==='ice'&&e.before===1&&e.after===0)).toBe(true);
 const changed=a.deltas.filter((d,i)=>d.delta!==z.deltas[i]?.delta);expect(changed).toHaveLength(1);
 expect(changed[0].hitKey).toBe(mark.hitKey);expect(changed[0].delta).toBeGreaterThan(z.deltas.find(d=>d.id===changed[0].id).delta);
 expect(a.totals.enemyToughnessDamage).toBe(z.totals.enemyToughnessDamage);expect(a.totals.selfEnergyChange).toBe(z.totals.selfEnergyChange);
 const gains=a.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===19009802&&e.applied);
 expect(gains.length).toBeGreaterThan(0);expect(gains.every(e=>e.valueRaw===(grade===4?240:120))).toBe(true);
 expect([...new Set(gains.map(e=>e.targetEntityId))].sort()).toEqual(['actor-101010','actor-101014','actor-108002']);
 expect(a.effects.equipment.filter(e=>e.skillId===1900980&&e.passed).every(e=>e.actorId==='actor-101014'&&e.calculationPhase==='before-output')).toBe(true);
 expect(a.effects.loadoutLifecycle.some(e=>e.sourceIdentity?.skillEntryId===1900980&&e.type==='EFFECT_EXPIRED')).toBe(true);
 expect(a.unhandled.actionEffects).toEqual([]);expect(a.unhandled.buffChildren).toEqual([]);
},120000);
it('does not grant the party effect for a real non-ice normal from another eligible wearer',()=>{
 const a=run(true,loadout),z=run(true,zero);expect(a.pendingDamageActions).toEqual([]);
 expect(a.effects.equipment.filter(e=>e.skillId===1900980).every(e=>!e.passed)).toBe(true);
 expect(a.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1900980)).toEqual([]);expect(a.totals).toEqual(z.totals);
},120000);
