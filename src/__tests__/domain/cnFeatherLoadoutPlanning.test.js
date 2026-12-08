import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import summer from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import abi from '../../data/generated/cn-character-sources/cnCharacterSource_107003.json';
import starborn from '../../data/generated/cn-character-sources/cnCharacterSource_199001.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import catalogData from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const sources=[summer,abi,starborn,luluka].map(s=>createImmutableRuntimeSource(s,r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,
 r.roster,r.summonSource,r.gradeSource,r.runtimeElementDependencies])),loadout={...catalogData,effects},zero=structuredClone(loadout),
 oneCondition=structuredClone(loadout),legacy=structuredClone(loadout);
for(const p of zero.effects.gradeSkills.filter(p=>p.skillEntryId===1900650))for(const r of p.overrides.filter(r=>r.elementId===19006502))
 r.valueParam=r.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
for(const p of oneCondition.effects.gradeSkills.filter(p=>p.skillEntryId===1900650))for(const r of p.rules)
 for(const c of r.conditions)if(c.nativeOwnerQueries?.['9']?.elementId===950)c.formulaParameters[10]=9999;
for(const definition of oneCondition.effects.nativeElementDefinitions){
 const f=definition.data.fields,params=f.formulaParams?.fields?.formulaParamValues;
 if(f.elementConfigId===19006501&&params?.[9]===950)params[10]=9999;
}
for(const p of legacy.effects.gradeSkills.filter(p=>p.skillEntryId===1900650))delete p.nativeDamageProperties;
function run(mode,data,grade=0){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
  baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0,
    nativeLoadout:0,nativeEquipment:[],soulessenceId:null,maxHp:100000000,targetToughness:100000},
  wearer={...baseline,nativeLoadout:1,soulessenceId:10071,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade},
  cast=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs}),
  swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs}),
  consume=mode==='consume',water=mode.startsWith('water')||consume,both=mode==='both',light=mode==='light2',
  start=water?(mode==='water1'?46000:11000):both?28000:light?19000:mode==='light1'?10000:0,
  party=consume?[107003,109002,108002]:water?[107003,109002]:both?[107003,109002,199001]:[109002,199001],
  actions=[...(water||both?[cast('water-E',107003,12,0),swap('to-owner',107003,109002,6000)]:[]),
    ...(both?[cast('Q',109002,13,11000),swap('to-amplifier',109002,199001,19000),swap('return-owner',199001,109002,24000)]:
      light?[cast('Q',109002,13,0),swap('to-amplifier',109002,199001,8000),swap('return-owner',199001,109002,14000)]:
      mode==='light1'?[cast('Q',109002,13,0)]:[]),
    cast('E',109002,12,start),cast('H',109002,10,start+7500),
    ...(consume?[swap('to-consumer',109002,108002,23000),cast('consumer-Q',108002,13,26000),
      swap('return-owner',108002,109002,31000),cast('E2',109002,12,34500),cast('H2',109002,10,42000)]:[]),
    cast('A',109002,1,consume?50000:start+17000)],
  input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,baseline,baselinesByCharacter:{107003:baseline,109002:wearer,199001:baseline,108002:baseline},
    // The Q summon born around 29s has its own 40s source lifetime.
    observationMs:consume?72000:Math.max(50000,start+28000),teamSlots:party.map(characterId=>({characterId})),actions},
    sources.filter(s=>party.includes(s.bundle.hero.id)),data,null)),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
 return createCnResultReport(core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true})));
}
const checks=r=>r.effects.equipment.filter(e=>e.skillId===1900650&&e.ownerElementChecks?.length),
 life=r=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1900650),
 compare=(a,z)=>{expect(a.pendingDamageActions).toEqual([]);expect(z.pendingDamageActions).toEqual([]);
  expect(a.unhandled.actionEffects).toEqual([]);expect(a.unhandled.buffChildren).toEqual([]);
  expect(a.totals.enemyToughnessDamage).toBe(z.totals.enemyToughnessDamage);expect(a.totals.selfEnergyChange).toBe(z.totals.selfEnergyChange);};
it.each([['water2',0],['water2',4],['light2',0]])('uses real source inventory and native tier for the current hit: %s tier %s',(mode,grade)=>{
 const a=run(mode,loadout,grade),z=run(mode,zero,grade);compare(a,z);expect(a.totals.enemyHpDamage).toBeGreaterThan(z.totals.enemyHpDamage);
 const passed=checks(a).filter(e=>e.passed);expect(passed).toHaveLength(6);
 for(const e of passed){expect(e).toMatchObject({kind:'native-loadout-damage-property-trigger',eventType:1,calculationPhase:'before-output',
    nativeDamagePropertyEventId:e.eventId,actorId:'actor-109002',
    ownerElementChecks:[{ownerActorId:'actor-109002',element:mode==='light2'?'light':'water',count:2,passed:true}]});
  expect(a.deltas.find(d=>d.hitKey===e.hitKey&&d.trackKey==='enemyHpDamage').delta)
   .toBeGreaterThan(z.deltas.find(d=>d.hitKey===e.hitKey&&d.trackKey==='enemyHpDamage').delta);}
 const applied=life(a).filter(e=>e.type==='EFFECT_APPLIED');expect(applied).toHaveLength(6);
 expect(applied.every(e=>e.modifiers[0].valueRaw===(grade?4800:2400)&&e.stackAfter===1)).toBe(true);
 expect(applied.map(e=>e.sourceIdentity.nativeDamagePropertyEventId)).toEqual(passed.map(e=>e.eventId));
 expect(applied.every(e=>e.sourceIdentity.elementLifetime.expiresAtMs-e.timeMs===60)).toBe(true);
 expect(life(a).filter(e=>e.type==='EFFECT_EXPIRED')).toHaveLength(6);
},90000);
it.each(['light0','light1','water1'])('does not create a temporary property below the source threshold: %s',mode=>{
 const a=run(mode,loadout),z=run(mode,zero);compare(a,z);expect(a.totals).toEqual(z.totals);expect(life(a)).toEqual([]);
 expect(checks(a).some(e=>e.passed)).toBe(false);
 if(mode==='water1')expect(a.effects.commonMarks).toContainEqual(expect.objectContaining({kind:'decay-update',element:'water',before:2,after:1}));
},90000);
it('caps both independent conditions at one source property without doubling actual damage',()=>{
 const a=run('both',loadout),z=run('both',zero),single=run('both',oneCondition);compare(a,z);
 expect(checks(a).filter(e=>e.passed)).toHaveLength(12);expect(checks(single).filter(e=>e.passed)).toHaveLength(6);
 expect(a.totals).toEqual(single.totals);expect(a.totals.enemyHpDamage).toBeGreaterThan(z.totals.enemyHpDamage);
 expect(life(a).every(e=>e.stackAfter<=1)).toBe(true);
},90000);
it('reads the remaining shared stack after a real teammate consumption and preserves each settled value against the old path',()=>{
 const actual=run('consume',loadout),previous=run('consume',legacy),neutral=run('consume',zero);compare(actual,neutral);compare(actual,previous);
 const values=r=>r.deltas.map(({hitKey,timeMs,trackKey,delta})=>[hitKey,timeMs,trackKey,delta]);
 expect(values(actual)).toEqual(values(previous));
 const consumed=actual.effects.commonMarks.find(e=>e.element==='water'&&e.kind==='consume'&&e.before===2&&e.after===1);
 expect(consumed).toBeDefined();
 const before=checks(actual).filter(e=>e.actionId==='H'&&e.passed),after=checks(actual).filter(e=>e.actionId==='H2'&&
   e.ownerElementChecks.some(c=>c.element==='water'));
 // Compare to each actual heavy's hit keys. The earlier held form and the
 // post-switch form need not have the same count as the standalone fixture.
 const heavyHpKeys=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').map(d=>d.hitKey);
 expect(before).not.toHaveLength(0);expect(after).not.toHaveLength(0);
 expect(before.map(e=>e.hitKey)).toEqual(heavyHpKeys(actual,'H'));
 expect(after.map(e=>e.hitKey)).toEqual(heavyHpKeys(actual,'H2'));
 expect(before.every(e=>e.timeMs<consumed.timeMs&&e.ownerElementChecks[0].count===2)).toBe(true);
 expect(after.every(e=>e.timeMs>consumed.timeMs&&!e.passed&&e.ownerElementChecks[0].count===1)).toBe(true);
 expect(actual.deltas.some(e=>e.actionId==='E'&&e.trackKey==='enemyHpDamage'&&e.delta>0)).toBe(true);
 expect(actual.effects.equipment.filter(e=>e.skillId===1900650&&e.actionId==='E'&&e.skillTags.includes(3))
   .every(e=>!e.passed&&!e.ownerElementChecks)).toBe(true);
 const sum=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((a,b)=>a+b.delta,0);
 expect(sum(actual,'H')).toBeGreaterThan(sum(neutral,'H'));
 expect(sum(actual,'H2')).toBe(sum(neutral,'H2'));
 if(process.env.PROMILIA_CAPTURE_TEAM_DAMAGE_OWNER==='1')writeFileSync('work/cn-team-switch/team-damage-owner-consumption-proof.json',
   JSON.stringify({consumed,before,after,applications:life(actual).filter(e=>e.type==='EFFECT_APPLIED'),
     hp:{before:sum(actual,'H'),beforeZero:sum(neutral,'H'),after:sum(actual,'H2'),afterZero:sum(neutral,'H2')},
     totals:actual.totals,valuesEqualToPrevious:true},null,2)+'\n');
},150000);
