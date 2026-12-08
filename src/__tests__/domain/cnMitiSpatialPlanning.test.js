import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
const source=createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const options=()=>({planning,teamSlots:[{characterId:108003}],actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId:108003,skillId:10800313,startMs:0})],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100}});
const run=(value=options(),bossScope=true,resultMode='full')=>createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source})({kind:'cn-planning',resultMode,bossScope,options:value});

it('runs actual independent Q emitters, queries the moving center and stops at accumulated source distance',async()=>{
  const result=await run();writeFileSync('work/cn-all-characters/spatial/miti-Q-result.json',JSON.stringify(result,null,2));
  expect(result.ok,result.error).toBe(true);const report=result.report;
  expect(report.wholeCharacterAccepted).toBe(false);expect(report.pendingDamageActions).toEqual([]);
  const pose=report.bulletPoses.find(pose=>pose.bulletId===10800310);
  expect(pose).toMatchObject({position:{x:0,y:1,z:10},emitterOwner:{kind:'independent',instanceId:'Q:independent:22:instance'},
    targetPoint:{position:{x:0,y:0,z:2}},geometryObserved:false});
  const queries=report.bulletTargetQueries.filter(query=>query.bulletInstanceId===pose.bulletInstanceId);
  expect(queries).toHaveLength(3);
  expect(queries[0]).toMatchObject({lockTargetId:null,excludedBefore:['target'],collisionTimeRemoved:false,
    query:{candidates:[{id:'target',ownerDistanceRawQ16:'131072'}]}});
  for(const query of queries.slice(1)){
    expect(query.query.distance).toBeGreaterThan(query.radius);expect(query.query.candidates).toEqual([]);
    expect(query.movementTargetUpdate).toMatchObject({trackMode:'static-point',trackState:'stop-track'});
  }
  const hits=report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'&&delta.hitKey.includes(pose.bulletInstanceId));
  expect(hits.map(hit=>[hit.timeMs,hit.delta])).toEqual([[2500,77],[4560,77],[6580,77]]);
  const distance=report.bulletSpatialConditions.filter(event=>event.bulletInstanceId===pose.bulletInstanceId);
  expect(distance.at(-2).passed).toBe(false);expect(distance.at(-1)).toMatchObject({timeMs:7680,passed:true});
  expect(distance.at(-1).value).toBeGreaterThanOrEqual(340);
  expect(report.bulletStops.find(stop=>stop.bulletInstanceId===pose.bulletInstanceId).timeMs).toBe(7680);
  expect(report.totals).toEqual({enemyHpDamage:1975,enemyToughnessDamage:77,selfEnergyChange:-100});
  const replay=await run(JSON.parse(JSON.stringify(options())));expect(replay.ok,replay.error).toBe(true);
  expect(replay.report.deltas).toEqual(report.deltas);expect(replay.report.bulletTargetQueries).toEqual(report.bulletTargetQueries);
  const preview=await run(options(),true,'timeline');expect(preview.ok,preview.error).toBe(true);
  expect(preview.report.actionCompletions).toHaveLength(1);
  expect(['natural-end','complete-follow-through']).toContain(preview.report.actionCompletions[0].status);
},30000);

it('keeps absent world and independent-owner pose references unbound',async()=>{
  const result=await run(options(),false);expect(result.ok).toBe(false);expect(result.error).toContain('bound target state');
},30000);
