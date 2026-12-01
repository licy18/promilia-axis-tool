import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

it('executes Ruby first-passive heavy casts, shared fire holding and final HP through the production Worker',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const immutable=createImmutableRuntimeSource(source,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>immutable});
  const actions=[0,4000,8000].flatMap((startMs,index)=>[
    createCnPlanningActionDraft({catalog,id:`heavy:${index}`,characterId:103002,skillId:10300210,startMs}),
    createCnPlanningActionDraft({catalog,id:`normal:${index}`,characterId:103002,skillId:10300201,startMs:startMs+3400})]);
  const run=async firstPassiveStartup=>{
    const result=await runtime({id:`Ruby-fire:${firstPassiveStartup}`,kind:'cn-planning',resultMode:'full',bossScope:true,
      options:{planning,actions,teamSlots:[{characterId:103002}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,
        nativePanel:1,initialEnergy:100,firstPassiveStartup}}});
    expect(result.error).toBeUndefined();expect(result.ok).toBe(true);return result.report;
  };
  const off=await run(0),on=await run(1);
  expect(on.actions).toHaveLength(6);expect(on.effects.commonMarks).toMatchObject([
    {actionId:'heavy:0',element:'fire',timeMs:0,before:0,after:1,storageScope:'team'},
    {actionId:'heavy:2',element:'fire',timeMs:8000,before:1,after:2,storageScope:'team'}]);
  expect(off.effects.commonMarks).toEqual([]);
  expect(on.effects.layers.filter(event=>event.kind==='native-before-skill-trigger'||event.kind==='native-owner-event-trigger'&&event.eventType===5)
    .map(event=>event.applied??event.passed)).toEqual([true,false,false,false,true,false]);
  const damage=(report,id)=>report.deltas.filter(delta=>delta.actionId===id&&delta.trackKey==='enemyHpDamage').reduce((sum,delta)=>sum+delta.delta,0);
  // The current public normal description defines heavy as an ammunition
  // reload, which does not itself damage the target.
  for(const action of actions.filter(action=>action.skillId===10300210))expect(damage(on,action.id)).toBe(0);
  for(const action of actions.filter(action=>action.skillId===10300201))expect(damage(on,action.id)).toBeGreaterThan(damage(off,action.id));
  expect(on.appliedTotals.enemyHpDamage).toBe(on.totals.enemyHpDamage);
  expect(on.unhandled.actionEffects.some(event=>event.elementId===103002284)).toBe(false);
  expect(on.wholeCharacterAccepted).toBe(false);expect(parseCnHeadlessReport(on)).not.toBeNull();
},30000);
