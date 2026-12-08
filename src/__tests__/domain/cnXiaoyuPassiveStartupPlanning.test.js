import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

it('preloads the current native Xiaoyu first-passive marker while preserving the curated active-skill adapter',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const data=createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>data});
  const options={planning,teamSlots:[{characterId:101010}],actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:101010,skillId:10101012,startMs:0})],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100}};
  const off=await runtime({id:'old',kind:'cn-planning',resultMode:'full',bossScope:true,options});
  const on=await runtime({id:'P1',kind:'cn-planning',resultMode:'full',bossScope:true,
    options:{...options,baseline:{...options.baseline,firstPassiveStartup:1}}});
  expect(off.error).toBeUndefined();expect(on.error).toBeUndefined();expect(on.ok).toBe(true);
  expect(on.report.actions).toHaveLength(off.report.actions.length);
  expect(on.report.totals).toEqual(off.report.totals);
  expect(on.report.passiveStartup).toMatchObject([{skillId:10101061,admitted:true,timeMs:0}]);
  expect(on.report.effects.sourceBuffs.some(event=>event.timeMs===0&&event.sourceActionId===null&&event.sourceIdentity.asset.endsWith('ast_101010205.asset'))).toBe(true);
  expect(on.report.wholeCharacterAccepted).toBe(false);
},20000);
