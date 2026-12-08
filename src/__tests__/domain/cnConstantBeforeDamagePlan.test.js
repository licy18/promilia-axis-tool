import {it,expect,vi} from 'vitest';
import {writeFileSync} from 'node:fs';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import catalogData from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {simulateScenario} from '../../simulation/engine/simulateScenario';
import {CN_CONSTANT_BEFORE_DAMAGE_PLAN_FALLBACK} from '../../simulation/mechanics/cnAutomaticLoadoutElements';
import * as timelineAdapter from '../../simulation/mechanics/cnCombatTimelineAdapter';

const sources=[lan,luluka,xiaoyu].map(s=>createImmutableRuntimeSource(s,r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,
 r.roster,r.summonSource,r.gradeSource,r.runtimeElementDependencies])),loadout={...catalogData,effects};
function run(data,{grade=0,planned=false,critical=false,heroGrade=0,p1=true,companionSoul=false,simulate=simulateScenario}={}){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
  baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0,
   nativeLoadout:0,nativeEquipment:[],soulessenceId:null,maxHp:100000000,targetToughness:100000,ordinaryCritical:critical?1:0},
  wearer={...baseline,nativeLoadout:1,soulessenceId:10120,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:grade,grade:heroGrade,firstPassiveStartup:p1?1:0},
  cast=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs}),
  options={planning,baseline,baselinesByCharacter:{101014:wearer,108002:companionSoul?{...baseline,nativeLoadout:1,soulessenceId:10240,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0}:baseline,101010:baseline},
   teamSlots:[101014,108002,101010].map(characterId=>({characterId})),observationMs:40000,actions:[cast('E',101014,12,0),
    createCnPlanningSwitchDraft({catalog,id:'out',actorCharacterId:101014,targetCharacterId:108002,startMs:5000}),cast('Q',108002,13,9000),
    ...(companionSoul?[createCnPlanningSwitchDraft({catalog,id:'back',actorCharacterId:108002,targetCharacterId:101014,startMs:15000})]:[])]},
  input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources,data,null)),
  core=createCanonicalHeadlessCombatCore({gameData:input.gameData,simulateScenarioImpl:simulate}),
  result=core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true}),
   {simulationOptions:{cnPreplanConstantBeforeDamage:planned}});
 return {report:JSON.parse(JSON.stringify(createCnResultReport(result))),statistics:result.simulation.cnConstantBeforeDamagePlanStatistics};
}
it.each([0,4])('preserves every serialized field, random sample and actual teammate damage at tier %s',grade=>{
 const reference=run(loadout,{grade}),planned=run(loadout,{grade,planned:true});
 const applied=reference.report.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1900980&&e.type==='EFFECT_APPLIED');
 expect(applied).toHaveLength(3);
 expect(applied.every(e=>e.sourceIdentity.nativeDamagePropertyEventId&&e.sourceIdentity.calculationPhase==='before-output')).toBe(true);
 expect(planned.statistics).toMatchObject({enabled:true,started:true});
 expect(planned.statistics.nativeCommands).toBeGreaterThan(0);
 expect(planned.statistics.expectedCallbacks).toBe(planned.statistics.observedCallbacks);
 expect(planned.report).toEqual(reference.report);expect(planned.report.pendingDamageActions).toEqual([]);
 expect(planned.report.effects.commonMarkHits.some(h=>h.element==='ice'&&h.actorId==='actor-108002')).toBe(true);
},120000);
it('keeps the established fixed team axis on the same settled hit values and recipient windows',()=>{
 const previous=structuredClone(loadout);
 for(const p of previous.effects.gradeSkills.filter(p=>p.skillEntryId===1900980))delete p.nativeDamageProperties;
 const actual=run(loadout).report,legacy=run(previous).report,
  values=r=>r.deltas.map(({hitKey,timeMs,trackKey,delta})=>[hitKey,timeMs,trackKey,delta]),
  party=r=>r.effects.loadoutLifecycle.filter(e=>e.sourceIdentity?.skillEntryId===1900980).map(e=>
    [e.type,e.timeMs,e.actorId,e.targetId,e.stackAfter,e.modifiers.map(m=>m.valueRaw)]);
 expect(values(actual)).toEqual(values(legacy));
 expect(party(actual)).toEqual(party(legacy));
 expect(actual.pendingDamageActions).toEqual([]);
 if(process.env.PROMILIA_CAPTURE_TEAM_CONSTANT_DAMAGE==='1')
  writeFileSync('work/cn-team-switch/team-constant-damage-proof.json',JSON.stringify({totals:actual.totals,
    valueCount:actual.deltas.length,party:party(actual),receipts:actual.effects.equipment.filter(e=>e.skillId===1900980&&e.passed)},null,2)+'\n');
},120000);
it('preserves calculator-phase HP timer and dispel receipts through repeated native callbacks',()=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
  baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,nativeLoadout:0,nativeEquipment:[],
   soulessenceId:null,maxHp:100000000,targetToughness:100000},
  cast=(id,characterId,slot,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+slot,startMs}),
  options={planning,baseline,teamSlots:[112002,101014,108002].map(characterId=>({characterId})),observationMs:40000,
   baselinesByCharacter:{112002:baseline,101014:{...baseline,nativeLoadout:1,soulessenceId:10120,soulessenceLevel:50,soulessenceRank:2},108002:baseline},
   actions:[cast('Aeniss-Q',112002,13,0),createCnPlanningSwitchDraft({catalog,id:'to-Lan',actorCharacterId:112002,targetCharacterId:101014,startMs:6000}),
    cast('Lan-E',101014,12,10000),createCnPlanningSwitchDraft({catalog,id:'to-Lulu',actorCharacterId:101014,targetCharacterId:108002,startMs:16000}),cast('Lulu-Q',108002,13,20000)]},
  inputs=[aeniss,lan,luluka].map(s=>createImmutableRuntimeSource(s,r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,
   r.roster,r.summonSource,r.gradeSource,r.runtimeElementDependencies]));
 const execute=planned=>{const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,inputs,loadout,null)),
   core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),result=core.simulate(core.compile({project:input.project,cnCombatContract:input.cnCombatContract},{batchTeamNormals:true}),
    {simulationOptions:{cnPreplanConstantBeforeDamage:planned}});
  return JSON.parse(JSON.stringify(createCnResultReport(result)));};
 const reference=execute(false),planned=execute(true);expect(reference).toEqual(planned);expect(reference.pendingDamageActions).toEqual([]);
 const timer=reference.effects.layers.filter(e=>e.kind==='native-owner-time-trigger'&&e.elementId===112002130),counts=timer.map(e=>e.count);
 expect(counts.length).toBeGreaterThan(10);expect(counts).toEqual(Array.from({length:Math.max(...counts)},(_,i)=>i+1));
 const ids=new Set(reference.effects.layers.map(e=>e.id));for(const e of timer)expect(ids.has(e.id+':child:0')).toBe(true);
},120000);
it('preserves the native A-zero counterfactual and does not read the descriptive modifier instead',()=>{
 const zero=structuredClone(loadout);for(const p of zero.effects.gradeSkills.filter(p=>p.skillEntryId===1900980))
  for(const row of p.overrides.filter(r=>r.elementId===19009802))row.valueParam=row.valueParam.replace(/(^|\|)1#-?\d+/,'$11#0');
 const planned=run(zero,{planned:true}),reference=run(zero);
 expect(planned.statistics.enabled).toBe(true);expect(planned.report).toEqual(reference.report);
 expect(planned.report.effects.layers.filter(e=>e.elementId===19009802&&e.kind==='native-property-layer-injection').every(e=>e.valueRaw===0)).toBe(true);
},120000);
it('keeps the actual grade-six after-damage effects and shared random stream with P1 disabled',()=>{
 const reference=run(loadout,{heroGrade:6,p1:false,critical:true}),planned=run(loadout,{heroGrade:6,p1:false,critical:true,planned:true});
 expect(planned.statistics).toMatchObject({enabled:true,started:true});expect(planned.report).toEqual(reference.report);
 expect(planned.report.cultivationAttributes.every(a=>a.secondPassiveWired===false)).toBe(true);
},120000);
it('retains the original incremental path for a non-certain owned probability',()=>{
 const zeroChance=structuredClone(loadout);for(const p of zeroChance.effects.gradeSkills.filter(p=>p.skillEntryId===1900980))
  for(const row of p.overrides.filter(r=>r.elementId===19009802))row.valueParam=row.valueParam.replace('7#10000','7#0');
 const planned=run(zeroChance,{planned:true}),reference=run(zeroChance);
 expect(planned.statistics.enabled).toBe(false);expect(planned.report).toEqual(reference.report);
},120000);
it('keeps a teammate native party heal and attack buff on the original path',()=>{
 const reference=run(loadout,{companionSoul:true}),planned=run(loadout,{companionSoul:true,planned:true});
 expect(planned.statistics.enabled).toBe(false);expect(planned.report).toEqual(reference.report);
 expect(planned.report.effects.actorHealing.filter(h=>h.elementId===19010803)).toHaveLength(3);
 const attempts=planned.report.effects.layers.filter(e=>e.kind==='native-entity-sp-admission'&&e.elementId===480066001);
 expect(attempts.some(e=>e.targetEntityId===planned.report.summonedEnemies[0].instanceId)).toBe(true);
 expect(attempts.every(e=>!e.admission.admitted||e.reason==='source-recover-sp-no-receiver-system')).toBe(true);
 const heroRequests=new Map(planned.report.effects.layers.filter(e=>e.kind==='native-target-sp-request'&&e.elementId===480066001)
  .map(e=>[e.id,e.targetEntityId])),recoveries=planned.report.effects.ownSpRecovery.filter(r=>r.elementId===480066001);
 expect(recoveries.length).toBeGreaterThan(0);
 expect(recoveries.every(r=>heroRequests.get(r.id)===r.actorId)).toBe(true);
 expect(planned.report.pendingDamageActions).toEqual([]);
},120000);
it('retries the same real engine with fresh state when a completed speculative stream is invalidated',()=>{
 const calls=[];
 const simulate=(scenario,options)=>{
  calls.push(options.cnPreplanConstantBeforeDamage);
  const result=simulateScenario(scenario,options);
  if(options.cnPreplanConstantBeforeDamage){options.cnCombatContract.diagnosticMutation=true;
   throw Object.assign(new Error('late source event invalidated the diagnostic plan'),{code:CN_CONSTANT_BEFORE_DAMAGE_PLAN_FALLBACK});}
  expect(options.cnCombatContract).not.toHaveProperty('diagnosticMutation');return result;
 };
 const planned=run(loadout,{planned:true,critical:true,simulate}),reference=run(loadout,{critical:true});
 expect(calls).toEqual([true,false]);expect(planned.statistics.fallback).toBe(true);expect(planned.report).toEqual(reference.report);
},120000);
it('detects a real omitted last callback and transparently reruns the original stream',()=>{
 const factory=timelineAdapter.createCnCombatTimelineAdapter;let omitted=0;
 const spy=vi.spyOn(timelineAdapter,'createCnCombatTimelineAdapter').mockImplementation(options=>{
  const binding=factory(options);
  if(options.preplanConstantBeforeDamage&&binding.constantBeforeDamagePlanStatistics.enabled){
    const last=binding.packets.filter(p=>p.actorId==='actor-101014'&&p.sourceDamageEventsEnabled&&p.damage?.propertyTags?.includes(35))
      .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath)).at(-1),
      index=binding.packets.indexOf(last);
    expect(index).toBeGreaterThanOrEqual(0);
    binding.packets.splice(index,1);omitted++;
  }
  return binding;
 });
 try{
  const planned=run(loadout,{planned:true,critical:true});expect(omitted).toBe(1);
  expect(planned.statistics).toMatchObject({fallback:true});
  spy.mockRestore();expect(planned.report).toEqual(run(loadout,{critical:true}).report);
 }finally{spy.mockRestore();}
},120000);
