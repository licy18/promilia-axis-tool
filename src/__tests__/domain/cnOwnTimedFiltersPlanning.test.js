import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const source=id=>createImmutableRuntimeSource(JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8')),
  data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]);
const xiaoyu=source(101010);

it.each([[112002,112002094,6820],[199001,199001240,6620],[199002,199002353,6640]])(
  'routes hero %i exit Own and preserves its native 500ms duration across the incoming Cull',(characterId,elementId,timeMs)=>{
    const hero=source(characterId),input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,
      teamSlots:[{characterId},{characterId:101010}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,firstPassiveStartup:0,initialEnergy:100},
      actions:[createCnPlanningActionDraft({catalog,id:'origin',characterId,skillId:hero.roster.characters[0].normalChain.entrySkillId,startMs:0}),
        createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:characterId,targetCharacterId:101010,startMs:6000}),
        createCnPlanningActionDraft({catalog,id:'target-E',characterId:101010,skillId:10101012,startMs:12000})]},[hero,xiaoyu]));
    const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
    writeFileSync(`work/cn-team-switch/cull-own-filter-observed-${characterId}.json`,JSON.stringify(report,null,2)+'\n');
    expect(report.effects.layers.find(row=>row.elementId===elementId)).toMatchObject({kind:'native-timed-specific-filter',
      actorId:`actor-${characterId}`,targetEntityId:`actor-${characterId}`,actionId:'swap:exit',timeMs,expiresAtMs:7500,
      destroyCount:1,removedLayers:0,remaining:1,lifetime:expect.objectContaining({sourceDurationMs:500,totalSeconds:.5})});
    expect(report.unhandled.actionEffects.some(row=>row.type==='ConfigTImmuneElementParams')).toBe(false);
    expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
  },30000);
