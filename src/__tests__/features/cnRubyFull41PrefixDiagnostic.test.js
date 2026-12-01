import {it,expect} from 'vitest';
import fs from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {prepareCnRuntimeDefinitions} from '../../domain/cnRuntimeDefinitions';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {CN_DEFAULT_SOURCE_OBSERVATION_MS} from '../../domain/cnCharacterSourceInput';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {planCnNormalChain} from '../../features/workbench/cnPlanningNormalChain';

it('diagnoses the exact captured Ruby eighteen-input compile using the existing opt-in reader',async()=>{
 const area='work/cn-team-switch/',read=p=>JSON.parse(fs.readFileSync(p,'utf8')),
  baseline=read(area+'ruby-full41-now-node-replay.json'),request=baseline.request,{normalChain,...options}=request.options;
 expect(baseline.result.ok,baseline.result.error).toBe(true);expect(normalChain.startMs).toBe(12000);expect(options.actions).toHaveLength(2);
 const sources=options.teamSlots.filter(s=>s.characterId!=null).map(s=>createImmutableRuntimeSource(read(`src/data/generated/cn-character-sources/cnCharacterSource_${s.characterId}.json`),
  r=>[r.bundle,r.programs,r.objects,r.formulas,r.bulletGraph,r.sourceTables,r.roster,r.summonSource,r.actionPresentations,r.gradeSource,r.runtimeElementDependencies]));
 const started=performance.now(),samples=[],uncacheable=[];let core;
 const report=await planCnNormalChain({options,request:normalChain,sourceWindowChain:true,preview:nextOptions=>{
  // For this captured request the Worker's generic preview does not extend
  // the requested 60-second horizon. Use its same factory and preparer.
  const latest=Math.max(...nextOptions.actions.map(a=>a.startMs));
  expect(nextOptions.observationMs).toBeGreaterThanOrEqual(latest+CN_DEFAULT_SOURCE_OBSERVATION_MS);
  const prepared=prepareCnRuntimeDefinitions(applyCnBossReleaseScope(createCnTeamPlanningInput(nextOptions,sources,null,null)));
  core??=createCanonicalHeadlessCombatCore({gameData:prepared.gameData});
  const result=core.previewTimeline({project:prepared.project,cnCombatContract:prepared.cnCombatContract},{nativePrefixReadCache:true,
   onUncacheableNativePrefixRead:row=>{if(uncacheable.length<12)uncacheable.push(row);}});
  samples.push(result.performance);return result.report;
 }});
 const result={elapsedMs:performance.now()-started,samples,uncacheable,report,productionChanged:false};
 fs.writeFileSync(area+'ruby-full41-native-read-diagnostic.json',JSON.stringify(result,null,2)+'\n');
 expect(JSON.parse(JSON.stringify(report))).toEqual(baseline.result.report);
},300000);
