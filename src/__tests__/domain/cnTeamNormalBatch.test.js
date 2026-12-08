import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {planCnNormalChain} from '../../features/workbench/cnPlanningNormalChain';

const json=path=>JSON.parse(readFileSync(path,'utf8')),loaded=new Map();
const source=id=>{
 if(!loaded.has(id))loaded.set(id,createImmutableRuntimeSource(json(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`),
  s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]));
 return loaded.get(id);
};
it.each([[101003,'plain'],[101003,'switch'],[101008,'tap'],[107001,'standing']])('keeps exact source execution when batching hero %i %s normals',async(characterId,mode)=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const options={planning,observationMs:30000,teamSlots:[{characterId},{characterId:107002}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,firstPassiveStartup:0,initialEnergy:100,grade:0,maxHp:1000000,skillTimelineEnabled:0},actions:[]};
 const worker=createCnPlanningWorkerRuntime({loadTemplate:()=>json('src/data/cnPlanningSupportedFreeInput.json'),loadCharacterSource:async id=>source(id)});
 let startMs=0;
 if(mode==='tap'){
  options.actions.push(createCnPlanningActionDraft({catalog,id:'E',characterId,skillId:characterId*100+12,startMs:0}));
  const before=await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(before.ok,before.error).toBe(true);
  startMs=before.report.mainSkillLifecycles.find(life=>life.actionId==='E').stoppedAtMs+20;
 }
 const planned=await worker({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
  options:{...options,normalChain:{characterId,startMs,ids:Array.from({length:23},(_,index)=>`A${index+1}`)}}});
 expect(planned.ok,planned.error).toBe(true);const normal=planned.report.normalChainPlan.actions;
 expect(normal.length).toBeGreaterThan(1);options.actions.push(...normal);
 if(mode==='switch'){
  const life=planned.report.mainSkillLifecycles.find(life=>life.actionId===normal.at(-1).id);
  options.actions.push(createCnPlanningSwitchDraft({catalog,id:'out',actorCharacterId:characterId,targetCharacterId:107002,startMs:life.stoppedAtMs+20}));
 }
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,[source(characterId),source(107002)]));
 const run=batch=>{const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const preview=core.previewTimeline(input,{batchTeamNormals:batch});
  const compilation=core.compile(input,{batchTeamNormals:batch});return {preview:preview.report,report:createCnResultReport(core.simulate(compilation))};};
 const batched=run(true),individual=run(false);
 expect(batched.preview).toEqual(individual.preview);
 expect(batched.report).toEqual(individual.report);
},120000);

it('keeps a new normal-chain seed separate from the preceding same-hero fixed inputs',async()=>{
 const characterId=101003,planning=createCurrentCnPlanning();
 const options={planning,observationMs:30000,teamSlots:[{characterId},{characterId:107002}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,firstPassiveStartup:0,initialEnergy:100,grade:0,maxHp:1000000,skillTimelineEnabled:0},actions:[]};
 const run=(batch,prefix,startMs,ids)=>{
  let core;
  return planCnNormalChain({options:{...options,actions:prefix},request:{characterId,startMs,ids},sourceWindowChain:true,preview:nextOptions=>{
   const input=applyCnBossReleaseScope(createCnTeamPlanningInput(nextOptions,[source(characterId),source(107002)]));
   core??=createCanonicalHeadlessCombatCore({gameData:input.gameData});
   return core.previewTimeline(input,{batchTeamNormals:batch}).report;
  }});
 };
 const first=await run(false,[],0,Array.from({length:23},(_,index)=>`first-A${index+1}`));
 const prefix=first.normalChainPlan.actions;
 const startMs=first.mainSkillLifecycles.find(life=>life.actionId===prefix.at(-1).id).stoppedAtMs+20;
 const ids=Array.from({length:23},(_,index)=>`second-A${index+1}`);
 const individual=await run(false,prefix,startMs,ids),batched=await run(true,prefix,startMs,ids);
 expect(batched).toEqual(individual);
 expect(batched.normalChainPlan.actions.length).toBeGreaterThan(1);
 expect(batched.actions).toHaveLength(prefix.length+batched.normalChainPlan.actions.length);
 expect(batched.normalChainPlan.actions[0].id).toBe(ids[0]);
},120000);
