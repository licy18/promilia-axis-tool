import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import catalogData from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const source=new Map([107002,108002,108005,112002,101003,101008].map(id=>{const s=JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
 return [id,createImmutableRuntimeSource(s,r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,r.roster,r.summonSource,r.gradeSource,r.runtimeElementDependencies])];})),
 loadout={...catalogData,effects},zeroAtk=structuredClone(loadout),minimumHeal=structuredClone(loadout);
for(const [data,id]of [[zeroAtk,19010802],[minimumHeal,19010803]])for(const p of data.effects.gradeSkills.filter(p=>p.skillEntryId===1901080))
 for(const r of p.overrides.filter(r=>r.elementId===id))r.valueParam=r.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
function run(characterId,mode,data,grade=0){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
  baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0,nativeLoadout:0,nativeEquipment:[],
   soulessenceId:null,maxHp:100000000,targetToughness:100000,actorInitialHpPercent:mode==='full'?100:mode==='cap'?99:68},
  wearer={...baseline,nativeLoadout:1,soulessenceId:10240,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade,
   actorInitialHpPercent:mode==='full'?100:mode==='cap'?99:45},
  cast=(id,c,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:c,skillId:c*100+slot,startMs}),
  swap=(id,c,t,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:c,targetCharacterId:t,startMs}),
  actions=mode==='no-switch'?[cast('A',characterId,1,0)]:[cast('A',characterId,1,0),swap('out',characterId,101003,5000),
   cast('Han-E',101003,12,9000),swap('back',101003,characterId,14000),cast('return-A',characterId,1,18000),
   ...(mode==='loop'?[swap('out-unready',characterId,101003,21000),cast('Han-A',101003,1,26000),swap('back-unready',101003,characterId,30000),
    cast('A2',characterId,1,35000),swap('out-ready',characterId,101003,60000),cast('Han-late',101003,1,65000)]:[cast('late-A',characterId,1,38000)])],
  input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,baseline,baselinesByCharacter:{[characterId]:wearer,101003:baseline,
   101008:{...baseline,actorInitialHpPercent:mode==='full'?100:mode==='cap'?99:92}},teamSlots:[characterId,101003,101008].map(characterId=>({characterId})),
   observationMs:mode==='loop'?75000:50000,actions},[characterId,101003,101008].map(id=>source.get(id)),data,null)),
  core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
 return createCnResultReport(core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true})));
}
const heals=r=>r.effects.actorHealing.filter(e=>e.elementId===19010803),life=r=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1901080),
 checks=r=>r.effects.equipment.filter(e=>e.skillId===1901080&&e.passed),notifications=r=>r.effects.layers.filter(e=>e.kind==='native-after-heal-event'&&e.elementId===19010803);
it.each([107002,108002,108005,112002])('uses actual exit skill and each party recipient MaxHP for wearer %s',id=>{
 const a=run(id,'natural',loadout),z=run(id,'natural',zeroAtk);expect(a.pendingDamageActions).toEqual([]);expect(a.unhandled.actionEffects).toEqual([]);
 expect(checks(a)).toContainEqual(expect.objectContaining({eventType:5,timeMs:5000,triggeringSkillId:id*100+22}));
 expect(heals(a)).toHaveLength(3);expect(new Set(heals(a).map(e=>e.maxHp)).size).toBeGreaterThan(1);
 for(const h of heals(a)){expect(h.sourceActorId).toBe(`actor-${id}`);expect(h.levelBinding.effectiveLevel).toBe(1);
  expect(h.formula.trace[0].value).toBe(Math.fround(h.maxHp));expect(h.generated).toBeGreaterThan(1);expect(h.appliedHealing).toBe(h.generated);}
 expect(notifications(a)).toHaveLength(3);expect(a.totals.enemyHpDamage).toBeGreaterThan(z.totals.enemyHpDamage);
 expect(a.totals.enemyToughnessDamage).toBe(z.totals.enemyToughnessDamage);expect(a.totals.selfEnergyChange).toBe(z.totals.selfEnergyChange);
 expect(a.teamSwitches.releases).toContainEqual(expect.objectContaining({switchActionId:'back',characterId:id,triggered:false,reason:'no-owned-star-carry-slot'}));
 expect(life(a).filter(e=>e.type==='EFFECT_APPLIED')).toHaveLength(3);
},90000);
it.each(['full','cap'])('keeps the recipient cap and actual heal callback for %s HP',mode=>{
 const a=run(108005,mode,loadout);expect(heals(a)).toHaveLength(3);expect(notifications(a)).toHaveLength(3);
 for(const h of heals(a)){expect(h.overHeal).toBeGreaterThan(0);if(mode==='full')expect(h.appliedHealing).toBe(0);
  else {expect(h.appliedHealing).toBeGreaterThan(0);expect(h.appliedHealing).toBeLessThan(h.generated);}}
},90000);
it('keeps the native minimum of one when only healing A is zeroed',()=>{
 const a=run(108005,'natural',minimumHeal);expect(heals(a)).toHaveLength(3);expect(heals(a).every(e=>e.generated===1)).toBe(true);
 expect(notifications(a)).toHaveLength(3);
},90000);
it('requires an actually released switch skill and refreshes only once cooldown is ready',()=>{
 const a=run(108005,'loop',loadout);expect(a.pendingDamageActions).toEqual([]);expect(a.teamSwitches.requests.every(e=>e.accepted)).toBe(true);
 expect(a.teamSwitches.releases).toContainEqual(expect.objectContaining({switchActionId:'out-unready',characterId:108005,triggered:false,reason:'star-carry-cooldown'}));
 expect(checks(a).map(e=>e.timeMs)).toEqual([5000,60000]);expect(heals(a)).toHaveLength(6);
 expect(life(a).filter(e=>e.type==='EFFECT_APPLIED').every(e=>e.stackAfter===1)).toBe(true);
},90000);
it('does not apply either half without a switch skill',()=>{
 const a=run(108005,'no-switch',loadout);expect(heals(a)).toEqual([]);expect(life(a)).toEqual([]);expect(checks(a)).toEqual([]);
},90000);
