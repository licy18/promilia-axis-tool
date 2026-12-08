import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
const sources=[101003,101010].map(id=>createImmutableRuntimeSource(JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8')),
  d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
function options(){return {planning,observationMs:30000,teamSlots:[{characterId:101003},{characterId:101010}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,grade:0,firstPassiveStartup:0,initialEnergy:100,skillTimelineEnabled:0},actions:[
    createCnPlanningActionDraft({catalog,id:'Han',characterId:101003,skillId:10100301,startMs:0}),
    createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:101003,targetCharacterId:101010,startMs:5000}),
    createCnPlanningActionDraft({catalog,id:'A1',characterId:101010,skillId:10101001,startMs:10000})]};}
const input=value=>applyCnBossReleaseScope(createCnTeamPlanningInput(value,sources));
const fields=['actions','mainSkillLifecycles','displayFacts','actionCompletions','normalContinuations','nativeCounters',
  'teamSwitches','playerSwitchState','playerSwitchExits','cooldownReadiness','pendingDamageActions'];
function append(value,report){
  const time=report.normalContinuations.filter(window=>window.actionId==='A1').flatMap(window=>window.timesMs).sort((a,b)=>a-b)[0];
  expect(time).toBeGreaterThan(10000);
  return {...value,actions:[...value.actions,createCnPlanningActionDraft({catalog,id:'A2',characterId:101010,skillId:10101001,startMs:time})]};
}
function check(mode){
  const initial=options(),batch={batchId:'normal-A1',source:'cn-normal-input-chain',skillId:10101001,
    actorCharacterId:101010,level:1,variantCount:2};
  if(mode==='normal-public')initial.actions.at(-1).generationBatch=batch;
  const first=input(initial),core=createCanonicalHeadlessCombatCore({gameData:first.gameData});
  const before=core.previewTimeline(first),nextOptions=append(initial,before.report);
  if(['normal-public','normal-changed'].includes(mode))for(const action of nextOptions.actions.filter(action=>['A1','A2'].includes(action.id)))action.generationBatch=batch;
  if(mode==='panel')nextOptions.baseline={...nextOptions.baseline,attack:2000};
  if(mode==='switch')nextOptions.actions=nextOptions.actions.map(action=>action.id==='swap'?{...action,startMs:6000}:action);
  if(mode==='earlier-input')nextOptions.actions=nextOptions.actions.map(action=>action.id==='Han'?{...action,startMs:20}:action);
  if(mode==='observation')nextOptions.observationMs=20000;
  const next=input(nextOptions),actual=core.previewTimeline(next),fresh=createCanonicalHeadlessCombatCore({gameData:next.gameData}).previewTimeline(next);
  expect(actual.performance.extendedInputPrefix).toBe(['append','normal-public'].includes(mode));
  for(const field of fields)expect(actual.report[field],field).toEqual(fresh.report[field]);
}
it('extends an actual switched Hero normal prefix with the same result as a fresh full replay',()=>check('append'),30000);
it('extends a public normal batch while retaining the same actual switched-Hero result',()=>check('normal-public'),30000);
it('replays when a previous raw input is changed to a public normal tap',()=>check('normal-changed'),30000);
it.each(['panel','switch','earlier-input','observation'])('replays the full team after a %s edit instead of reusing stale state',mode=>check(mode),30000);

it.each(['after-switch','before-switch','changed-panel','growing-observation'])('preserves the whole production preview when appending a skill %s',async mode=>{
  const buildWorker=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.find(source=>source.bundle.hero.id===id)});
  const worker=buildWorker(),request={kind:'cn-planning',resultMode:'timeline',bossScope:true};
  const prior={...options(),observationMs:mode==='growing-observation'?30000:60000};prior.actions.pop();
  const before=await worker({...request,options:prior});
  expect(before.ok,before.error).toBe(true);
  expect(before.report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'swap',accepted:true}));
  const beforeSwitch=mode==='before-switch';
  const added=createCnPlanningActionDraft({catalog,id:'skill',characterId:beforeSwitch?101003:101010,
    skillId:beforeSwitch?10100312:10101012,startMs:beforeSwitch?3000:10000});
  const next={...prior,actions:[...prior.actions,added],
    baseline:mode==='changed-panel'?{...prior.baseline,targetDefense:1000}:prior.baseline};
  const warm=await worker({...request,options:next}),fresh=await buildWorker()({...request,options:next});
  expect(warm.ok,warm.error).toBe(true);
  expect(fresh.ok,fresh.error).toBe(true);
  expect(warm.performance.extendedInputPrefix).toBe(mode==='after-switch');
  expect(fresh.performance.extendedInputPrefix).toBe(false);
  expect(warm.report.observationEndMs>before.report.observationEndMs).toBe(mode==='growing-observation');
  expect(warm.report).toEqual(fresh.report);
  expect(warm.report.actions).toContainEqual(expect.objectContaining({id:added.id,skillId:added.skillId,startMs:added.startMs}));
},60000);
