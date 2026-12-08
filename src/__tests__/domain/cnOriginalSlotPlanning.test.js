import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

it('executes Ruby E into the source-selected enhanced normal through the original Worker',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sourceData=createImmutableRuntimeSource(source,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>sourceData});
  const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:103002,skillId,startMs});
  const options={planning,actions:[action('E',10300212,0)],teamSlots:[{characterId:103002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100}};
  const initial=await runtime({id:'single-E',kind:'cn-planning',resultMode:'full',bossScope:true,options});
  expect(initial.error).toBeUndefined();expect(initial.ok).toBe(true);
  const expiry=initial.report.effects.skillIndices.find(event=>event.kind==='source-original-skill-duration');
  expect(expiry.expiresAtMs).toBeGreaterThan(4000);
  const times=initial.report.interruptWindows.filter(window=>window.actionId==='E'&&window.dispatchKind==='stop-current-skill'&&window.inputPermissions.normalAttack)
    .flatMap(window=>window.observedUpdateTimes);
  times.push(initial.report.mainSkillLifecycles.find(life=>life.actionId==='E').stoppedAtMs);
  const time=times.filter(time=>time>0&&time<expiry.expiresAtMs).sort((a,b)=>a-b)[0];
  expect(time).toBeGreaterThan(0);
  const combined=await runtime({id:'E-normal',kind:'cn-planning',resultMode:'full',bossScope:true,
    options:{...options,actions:[...options.actions,action('A',10300201,time)]}});
  expect(combined.error).toBeUndefined();expect(combined.ok).toBe(true);
  expect(combined.report.mainSkillLifecycles.find(life=>life.actionId==='A').formIndex).toBe(1);
  expect(combined.report.effects.skillIndices.some(event=>event.slot===1&&event.baseSkillId===10300201)).toBe(true);
  expect(combined.report.totals.enemyHpDamage).toBeGreaterThan(initial.report.totals.enemyHpDamage);
  expect(combined.report.wholeCharacterAccepted).toBe(false);
  expect(combined.report.unhandled.actionEffects.some(event=>event.sourceKey?.includes('ast_103002277.asset'))).toBe(false);
  expect(combined.report.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:103002277}));
},20000);
