import {it,expect} from 'vitest';
import fixture from '../../../fixtures/client-intake/cn-pepe-roundtrip-timed-followup-2451868.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {writeFileSync} from 'node:fs';

function run(source=pepe,shieldEvents=null){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=[source,misa].map(source=>createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]));
  const actions=fixture.actions.map(action=>action.type==='switch'?createCnPlanningSwitchDraft({catalog,...action}):
    createCnPlanningActionDraft({catalog,...action,characterId:action.actorCharacterId}));
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:fixture.observationMs,
    teamSlots:fixture.team.map(characterId=>({characterId})),baseline:{...CN_PLANNING_REFERENCE_BASELINE,
      nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0},actions},sources));
  if(shieldEvents){input.cnCombatContract.shieldPolicy='native-ordered';input.cnCombatContract.shieldEvents=shieldEvents;}
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
const tail=report=>report.deltas.filter(event=>event.trackKey==='enemyHpDamage'&&event.actionId==='C2-A4'&&event.timeMs>fixture.missing.injectedAtMs);

it('settles a declared future reference shield after earlier team inputs without rejecting or applying it during their previews',()=>{
  const report=run(pepe,[{id:'explicit-reference-grant',operation:'grant',timeMs:26700,sourceSequencePath:[0],targetKind:'enemy',targetId:'target',
    combineMode:'cover',shield:{id:'explicit-reference-shield',kind:'value',remaining:400,damageTypes:[9],elementTypes:[10],
      sourceIdentity:{asset:'fixtures/reference/pepe-target-time-shield',localId:'0'}}}]);
  expect(report.effects.targetTimeHits.map(hit=>hit.timeMs)).toEqual([26740,26820,26920,27020]);
  expect(report.effects.targetTimeHits.map(hit=>hit.appliedHpDamage)).toEqual([0,0,0,128]);
  expect(report.effects.targetTimeHits.map(hit=>hit.enemyToughnessDamage)).toEqual([25,25,25,25]);
  expect(report.effects.targetTimeHits.map(hit=>hit.selfEnergyChange)).toEqual([0.441650390625,0,0.441650390625,0.441650390625]);
  expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.targetEffects).toEqual([]);
},60000);

it('still rejects an enemy shield receipt beyond the final real team observation',()=>{
  expect(()=>run(pepe,[{id:'out-of-observation',operation:'grant',timeMs:fixture.observationMs+20,sourceSequencePath:[0],targetKind:'enemy',targetId:'target',
    combineMode:'cover',shield:{id:'too-late',kind:'value',remaining:400,damageTypes:[9],elementTypes:[10],
      sourceIdentity:{asset:'fixtures/reference/pepe-target-time-shield',localId:'0'}}}])).toThrow('native time/sequence');
},60000);

it('settles the source four timed follow-up hits after the real restored fourth normal, without requiring a Boss attack',()=>{
  const report=run(),hits=tail(report);
  writeFileSync('work/cn-team-switch/pepe-target-time-fixed-proof.json',JSON.stringify({identity:report.identity,
    timeTriggers:report.effects.targetElements.filter(event=>event.kind==='target-time-loop-trigger'),
    tail:report.deltas.filter(event=>event.actionId==='C2-A4'&&event.timeMs>fixture.missing.injectedAtMs),
    pending:report.pendingDamageActions,unhandled:report.unhandled.targetEffects,totals:report.totals},null,2)+'\n');
  expect(report.unhandled.targetEffects.filter(event=>event.elementId===fixture.missing.elementId)).toEqual([]);
  expect(hits).toHaveLength(fixture.missing.count);expect(hits.every(event=>event.delta>0)).toBe(true);
  expect(new Set(hits.map(event=>event.timeMs)).size).toBe(fixture.missing.count);
  expect(report.effects.targetTimeHits).toHaveLength(fixture.missing.count);
  expect(report.effects.targetTimeHits.every(hit=>hit.actorId==='actor-101008'&&hit.triggerElementId===fixture.missing.elementId&&
    hit.elementId===fixture.missing.childElementId&&hit.skillLevel===4&&hit.enemyHpDamage===132&&hit.appliedHpDamage===132&&hit.enemyToughnessDamage===25)).toBe(true);
  expect(report.effects.targetTimeHits.map(hit=>hit.selfEnergyChange)).toEqual([0.441650390625,0,0.441650390625,0.441650390625]);
  expect(report.effects.targetElements.find(event=>event.elementId===fixture.missing.elementId&&event.kind==='target-element-remove'))
    .toMatchObject({timeMs:hits.at(-1).timeMs,reason:'source-trigger-counter-complete'});
  expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},60000);

it('keeps the same four real packets while zeroing only the current timed-child source damage coefficients',()=>{
  const source=structuredClone(pepe),fields=source.objects.find(object=>object.data.fields.elementConfigId===fixture.missing.childElementId).data.fields;
  fields.formulaParams.fields.formulaParamValues[0]=0;fields.functionParams[0]=0;
  for(const row of source.sourceTables.skillsub_ele_value)if(row.elementId===fixture.missing.childElementId)
    row.valueParam=row.valueParam.split('|').map(value=>value.startsWith('1#')?'1#0':value).join('|');
  let boundProfiles=0;
  for(const skill of source.bundle.skills)for(const level of [...(skill.effectiveDamageLevels??[]),...(skill.levels??[])])
    for(const binding of level.bindings??level.damageBindings??[])if(binding.sourceKey===`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${fixture.missing.childElementId}.asset|0`){
      binding.formulaParameters[0]=0;boundProfiles++;
    }
  expect(boundProfiles).toBeGreaterThan(0);
  const actual=run(),neutral=run(source),hits=tail(actual),zero=tail(neutral);
  expect(hits.map(hit=>[hit.hitKey,hit.timeMs])).toEqual(zero.map(hit=>[hit.hitKey,hit.timeMs]));
  expect(hits.reduce((sum,hit)=>sum+hit.delta,0)).toBeGreaterThan(zero.reduce((sum,hit)=>sum+hit.delta,0));
  expect(actual.unhandled.targetEffects).toEqual([]);expect(neutral.unhandled.targetEffects).toEqual([]);
  writeFileSync('work/cn-team-switch/pepe-target-time-counterfactual-proof.json',JSON.stringify({scope:'仅当前022参数及对应override行置零；不是游戏数值',actual:hits,neutral:zero},null,2)+'\n');
},60000);

it('removes a finite source timer before later scheduled updates without deleting its already executed instant damage',()=>{
  const source=structuredClone(pepe);source.objects.find(object=>object.data.fields.elementConfigId===fixture.missing.elementId).data.fields.duration=180;
  const report=run(source),hits=tail(report);expect(hits).toHaveLength(1);expect(hits[0].delta).toBeGreaterThan(0);
  expect(hits[0].timeMs).toBeLessThanOrEqual(fixture.missing.injectedAtMs+180);expect(report.unhandled.targetEffects).toEqual([]);
},60000);
