import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const sources=[199008,101010].map(id=>createImmutableRuntimeSource(JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8')),
  source=>[source.bundle,source.programs,source.objects,source.formulas,source.bulletGraph,source.sourceTables,source.roster,source.summonSource,source.gradeSource]));

it('settles a teammate Light callback on the real switched Hero panel while retaining the acquiring Hero skill',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const actions=[createCnPlanningActionDraft({catalog,id:'Maple-E',characterId:199008,skillId:19900812,startMs:0}),
    createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:199008,targetCharacterId:101010,startMs:6000}),
    createCnPlanningActionDraft({catalog,id:'X-A',characterId:101010,skillId:10101001,startMs:12000})];
  const options={planning,observationMs:30000,
    teamSlots:[{characterId:199008},{characterId:101010}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,
      nativePanel:1,grade:0,firstPassiveStartup:0,initialEnergy:100},actions};
  const run=sources=>{const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources));
    return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));};
  const report=run(sources);
  const hits=report.effects.sourceLightHits.filter(hit=>hit.actorId==='actor-101010');
  expect(hits.length).toBeGreaterThan(0);
  // E grants the first layer at 880ms; two carry gains at 6120ms merge
  // without replacing its identity or resetting the shared five-second clock.
  expect(hits).toMatchObject([{actorId:'actor-101010',timeMs:12220,count:3,acquisitionActorId:'actor-199008',nativeSkillId:19900812}]);
  for(const hit of hits)expect(report.effects.commonMarkHits).toContainEqual(expect.objectContaining({actorId:'actor-101010',
    kind:'light-held',actionId:hit.actionId,sourceIdentity:expect.objectContaining({nativeSkillId:19900812,acquisitionId:hit.acquisitionId}),enemyHpDamage:111}));
  expect(report.effects.layers).toContainEqual(expect.objectContaining({elementId:199008026,targetEntityId:'actor-101010',valueRaw:1000,applied:true}));
  const zero=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_199008.json','utf8'));
  const property=zero.objects.find(node=>node.data.fields.elementConfigId===199008026).data.fields;
  property.functionParams[0]=0;property.formulaParams.fields.formulaParamValues[0]=0;
  const counterfactual=run([zero,sources[1]]);
  expect(counterfactual.effects.sourceLightHits.filter(hit=>hit.actorId==='actor-101010')).toEqual(hits);
  expect(counterfactual.effects.commonMarkHits.filter(hit=>hit.actorId==='actor-101010'&&hit.kind==='light-held').map(hit=>hit.enemyHpDamage)).toEqual([101]);
  expect(report.effects.commonMarkHits.some(hit=>hit.actorId==='actor-101010'&&hit.kind==='light-held'&&hit.enemyHpDamage>0)).toBe(true);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);
