import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';

const source=createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const options=()=>({planning,teamSlots:[{characterId:101008}],actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId:101008,skillId:10100813,startMs:0})],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100}});

it('runs the actual Q source through its fixed owner point, delayed stop and surviving projectile output',async()=>{
  const execute=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
  const result=await execute({id:'Q',kind:'cn-planning',resultMode:'full',bossScope:true,options:options()});
  expect(result.ok,result.error).toBe(true);const report=result.report;
  writeFileSync('work/cn-all-characters/spatial/pepe-Q-report.json',JSON.stringify(report,null,2));
  expect(report.wholeCharacterAccepted).toBe(false);expect(report.bulletPoses).toHaveLength(1);
  const pose=report.bulletPoses[0];expect(pose).toMatchObject({bulletId:101008001,position:{x:0,y:8,z:0},
    conditionTargets:{'0:0':{x:0,y:0,z:10}},geometryObserved:false});
  const samples=report.bulletSpatialConditions.filter(event=>event.bulletInstanceId===pose.bulletInstanceId);
  expect(samples[0].passed).toBe(false);expect(samples.some(event=>event.passed)).toBe(true);
  const first=samples.find(event=>event.passed),stop=report.bulletStops.find(event=>event.bulletInstanceId===pose.bulletInstanceId);
  expect(first.value).toBeLessThanOrEqual(1);expect(stop.timeMs).toBeGreaterThan(first.timeMs);
  const hits=report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'&&delta.hitKey.includes(pose.bulletInstanceId));
  expect(hits).toHaveLength(11);expect(Math.max(...hits.map(hit=>hit.timeMs))).toBeLessThanOrEqual(stop.timeMs);
  const replay=await createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source})({id:'restored',kind:'cn-planning',resultMode:'full',bossScope:true,options:JSON.parse(JSON.stringify(options()))});
  expect(replay.ok,replay.error).toBe(true);expect(replay.report.deltas).toEqual(report.deltas);
},30000);

it('keeps an undeclared world frame unbound instead of inferring it from assumed contact',async()=>{
  const execute=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
  const result=await execute({kind:'cn-planning',resultMode:'full',bossScope:false,options:options()});
  expect(result.ok).toBe(false);expect(result.error).toContain('spatial runtime state');
},30000);
