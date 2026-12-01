import {it,expect} from 'vitest';
import falan from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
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

const sources=[han,falan].map(s=>createImmutableRuntimeSource(s,r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,
 r.roster,r.summonSource,r.gradeSource,r.runtimeElementDependencies]));
const loadout={...catalogData,effects},zero=structuredClone(loadout);
for(const p of zero.effects.gradeSkills.filter(p=>p.skillEntryId===1900110))for(const r of p.overrides.filter(r=>r.elementId===19001002))
 r.valueParam=r.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
function run(mode,data){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
  baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0,
    maxHp:100000000,targetToughness:100000,nativeLoadout:0,nativeEquipment:[],soulessenceId:null},
  wearer={...baseline,nativeLoadout:1,soulessenceId:10147,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0},
  skill=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs,...(slot===10?{chargeDurationMs:0}:{})}),
  swap=(id,actor,target,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:actor,targetCharacterId:target,startMs}),
  options={planning,baseline,baselinesByCharacter:{101003:baseline,111001:wearer},teamSlots:[{characterId:101003},{characterId:111001}],
    initialActorId:mode==='no-entry'?'actor-111001':'actor-101003',observationMs:35000,
    actions:mode==='no-entry'?[skill('E',111001,12,0),skill('H',111001,10,6000)]:[skill('Han-E',101003,12,0),swap('enter',101003,111001,5000),
      ...(mode==='exit'?[swap('out',111001,101003,8000),swap('back-unready',101003,111001,10000),skill('H',111001,10,10800)]:
        [skill('A',111001,1,7600),skill('H',111001,10,mode==='expired'?14000:9000)]),skill('late',111001,10,24000)]},
  input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources,data,null)),core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),
  report=createCnResultReport(core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true})));
 return {...report,ownedLife:report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1900110)};
}
it.each(['natural','expired','exit','no-entry'])('settles the real star-carry owned Buff with source eligibility: %s',mode=>{
 const actual=run(mode,loadout),without=run(mode,zero),life=actual.ownedLife;
 expect(actual.pendingDamageActions).toEqual([]);expect(actual.totals.enemyHpDamage).toBe(without.totals.enemyHpDamage);
 expect(actual.totals.selfEnergyChange).toBe(without.totals.selfEnergyChange);
 if(mode==='no-entry'){expect(life).toEqual([]);expect(actual.totals).toEqual(without.totals);return;}
 expect(life.filter(e=>e.type==='EFFECT_APPLIED')).toHaveLength(2);
 expect(actual.effects.equipment).toContainEqual(expect.objectContaining({eventType:5,triggeringSkillId:11100121,timeMs:5000,passed:true}));
 if(mode==='natural')expect(actual.totals.enemyToughnessDamage).toBeGreaterThan(without.totals.enemyToughnessDamage);
 else expect(actual.totals).toEqual(without.totals);
 if(mode==='exit'){
  const out=actual.playerSwitchExits.exits.find(e=>e.actorId==='actor-111001'),removed=life.filter(e=>e.type==='EFFECT_REMOVED');
  expect(removed).toHaveLength(2);expect(removed.every(e=>e.timeMs>=out.leftAtMs&&e.timeMs<=out.leftAtMs+20)).toBe(true);
  expect(actual.teamSwitches.requests.every(r=>r.accepted)).toBe(true);
  expect(actual.teamSwitches.releases).toContainEqual(expect.objectContaining({switchActionId:'back-unready',characterId:111001,triggered:false,
    reason:'star-carry-cooldown',cooldown:expect.objectContaining({ready:false})}));
 }else expect(life.filter(e=>e.type==='EFFECT_EXPIRED')).toHaveLength(2);
 for(const d of actual.deltas.filter(d=>d.actionId==='A'))expect(d.delta).toBe(without.deltas.find(n=>n.hitKey===d.hitKey&&n.trackKey===d.trackKey).delta);
},60000);
