import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
import {getCnPlanningNormalChain} from '../../features/workbench/cnPlanningNormalChain';

it('keeps Luluka observation windows as exact prefixes of the full independently seeded summon',async()=>{
  const raw=createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
  const run=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>raw});
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const actions=[createCnPlanningActionDraft({catalog,id:'E-108002',characterId:108002,skillId:10800212,startMs:0})];
  const options={planning,actions,teamSlots:[{characterId:108002}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100}};
  const call=async(resultMode,extra={})=>{const r=await run({kind:'cn-planning',bossScope:true,resultMode,options:{...options,...extra}});if(!r.ok)throw new Error(r.error);return r.report;};
  let preview=await call('timeline'),projected=projectCnPlanningTimeline({planning,actions,report:preview,current:true});
  const startMs=suggestCnPlanningAppendStart({actions,projectedActions:projected});expect(startMs).toBe(3880);
  const chain=await call('normal-chain',{normalChain:{characterId:108002,startMs,ids:Array.from({length:getCnPlanningNormalChain(catalog,108002).maxInputs},(_,i)=>`A-108002-${i}`)}});
  actions.push(...chain.normalChainPlan.actions);projected=projectCnPlanningTimeline({planning,actions,report:chain,current:true});
  actions.push(createCnPlanningActionDraft({catalog,id:'Q-108002',characterId:108002,skillId:10800213,startMs:suggestCnPlanningAppendStart({actions,projectedActions:projected,skillId:10800213})}));
  preview=await call('timeline');const report=await call('full'),q=report.actionCompletions.find(a=>a.actionId==='Q-108002');
  expect(actions.map(a=>a.startMs)).toEqual([0,3880,4260,4760,7300]);
  const shortPreview=await call('timeline',{observationMs:30000}),shorter=await call('full',{observationMs:30000}),
    shortQ=shorter.actionCompletions.find(a=>a.actionId==='Q-108002');
  await call('timeline',{observationMs:60000});const full=await call('full',{observationMs:60000});
  const values=deltas=>deltas.map(({hitKey,timeMs,trackKey,delta})=>[hitKey,timeMs,trackKey,delta]),
    fullQHits=new Map(full.deltas.filter(d=>d.actionId==='Q-108002'&&d.trackKey==='enemyHpDamage').map(d=>[d.hitKey,d.timeMs]));
  const boundary=(view,projected,completion,endMs)=>{
    expect(view.observationEndMs).toBe(endMs);
    expect(values(view.deltas)).toEqual(values(full.deltas.filter(d=>d.timeMs<=endMs)));
    const outside=projected.displayFacts.find(f=>f.actionId===completion.actionId).damageHitTimings.filter(hit=>hit.timeMs>endMs);
    expect(outside.length).toBeGreaterThan(0);
    expect(completion).toMatchObject({status:'natural-end',missingHitKeys:[],outsideObservationHitCount:outside.length,
      outsideObservationHitKeys:outside.map(hit=>hit.hitKey)});
    expect(outside.every(hit=>fullQHits.get(hit.hitKey)===hit.timeMs)).toBe(true);
    expect(view.pendingDamageActions).toEqual([]);
    expect(view.summonedEnemies[0].damageReadiness).toMatchObject({complete:true,unresolved:[]});
    expect(view.actionCompletions.every(a=>a.missingHitKeys?.length===0)).toBe(true);
    return outside;
  };
  const times=boundary(report,preview,q,39000),shortTimes=boundary(shorter,shortPreview,shortQ,30000);
  expect(report.totals).toEqual({enemyHpDamage:4791,enemyToughnessDamage:461,selfEnergyChange:-100});
  expect(full.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
  if(process.env.PROMILIA_CAPTURE_TEAM_DAMAGE_OWNER==='1')writeFileSync('work/cn-team-switch/luluka-separated-random-observation-proof.json',
    JSON.stringify({actions,q,outsideHitTimings:times,totals:report.totals,
      observationEndMs:report.observationEndMs,readiness:report.summonedEnemies[0].damageReadiness,
      frontendDefault30s:{observationEndMs:shorter.observationEndMs,completion:shortQ,outsideHitTimings:shortTimes,totals:shorter.totals},
      fullTotals:full.totals,wholeCharacterAccepted:false},null,2)+'\n');
},90000);
