import {it,expect,vi} from 'vitest';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';

function options(){
  return {planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010},{characterId:null},{characterId:null}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
    actions:[[10101012,0],[10101013,20]].map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:'action-'+i,skillId,startMs}))};
}
it('builds the same current character source report in the worker and preserves replay behavior',async()=>{
  const loadTemplate=vi.fn(async()=>template),runtime=createCnPlanningWorkerRuntime({loadTemplate});
  const request={id:1,kind:'cn-planning',options:options(),bossScope:true,fileName:'test'};
  const actual=await runtime(request);expect(actual.ok).toBe(true);
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(request.options,source));
  const expected=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate({project:input.project,cnCombatContract:input.cnCombatContract}),'test');
  expect(actual.report.deltas).toEqual(expected.deltas);expect(actual.report.actions).toEqual(expected.actions);
  expect(actual.report.mainSkillLifecycles).toEqual(expected.mainSkillLifecycles);expect(actual.report.totals).toEqual(expected.totals);
  expect(actual.report.totals.enemyHpDamage).toBe(7904);
  const cached=await runtime({...request,id:2,fileName:'manual'});expect(cached.performance.cacheHit).toBe(true);
  expect(cached.report.inputPath).toBe('manual');expect(loadTemplate).not.toHaveBeenCalled();
  const changed=await runtime({...request,id:3,options:{...request.options,baseline:{...request.options.baseline,attack:2000}}});
  expect(changed.ok).toBe(true);expect(changed.performance.cacheHit).toBe(false);expect(changed.report.hashes.input).not.toBe(actual.report.hashes.input);
  expect(changed.report.totals.enemyHpDamage).toBe(15808);
},30000);
it('does not cache invalid inputs and retries a transient character source load failure',async()=>{
  const loadCharacterSource=vi.fn().mockRejectedValueOnce(new Error('temporary read failed')).mockResolvedValue(source);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource}),request={id:1,kind:'cn-planning',options:options(),bossScope:true,fileName:'test'};
  expect(await runtime(request)).toMatchObject({ok:false,error:'temporary read failed'});
  expect(await runtime({...request,id:2})).toMatchObject({ok:true});
  const invalid=options();invalid.actions[1].startMs=1;
  expect(await runtime({...request,id:3,options:invalid})).toMatchObject({ok:false});
  expect(await runtime({...request,id:4})).toMatchObject({ok:true,performance:{cacheHit:true}});
  expect(loadCharacterSource).toHaveBeenCalledTimes(3);
});
it('projects exact lifetimes through the same core and generates full diagnostics only when requested',async()=>{
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:async()=>template});
  for(const inputs of [[[10101012,0],[10101013,20]],[[10101001,0],[10101001,600],[10101001,1500],[10101001,2600]]]){
    const current=options();current.actions=inputs.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:'action-'+i,skillId,startMs}));
    const request={kind:'cn-planning',options:current,bossScope:true,fileName:'test'};
    const preview=await runtime({...request,id:1,resultMode:'timeline'});
    expect(preview.ok).toBe(true);expect(preview.report.kind).toBe('cn-headless-timeline-preview');expect(preview.report).not.toHaveProperty('hashes');
    const full=await runtime({...request,id:2,resultMode:'full'});
    expect(full.ok).toBe(true);expect(full.report.kind).toBe('cn-headless-result-report');expect(full.performance.cacheHit).toBe(false);
    expect(preview.report.actions).toEqual(full.report.actions);expect(preview.report.mainSkillLifecycles).toEqual(full.report.mainSkillLifecycles);
    expect(preview.report.identity).toEqual(full.report.identity);
    const display=await runtime({...request,id:3,resultMode:'timeline'});
    expect(display.performance.cacheHit).toBe(true); // Full diagnostics preserve the matching display evidence.
    expect(display.report.displayFacts.length).toBeGreaterThan(0);
    if(inputs[0][0]===10101012){
      expect(display.report.displayFacts.find(f=>f.actionId==='action-0').naturalDurationMs).toBeGreaterThan(4000);
      expect(display.report.mainSkillLifecycles.find(f=>f.actionId==='action-0').stoppedAtMs).toBe(20);
    }
    expect((await runtime({...request,id:4,resultMode:'timeline'})).performance.cacheHit).toBe(true);
  }
},30000);
it('distinguishes complete damage handoffs from lost source hits and retains that evidence after full calculation',async()=>{
  const runtime=createCnPlanningWorkerRuntime({loadTemplate:async()=>template});
  for(const [inputs,status,missing] of [
    [[[10101012,0],[10101013,20]],'damage-interrupted',8],
    [[[10101013,0],[10101012,6000]],'complete-follow-through',0],
  ]){
    const current=options();current.actions=inputs.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:'action-'+i,skillId,startMs}));
    const request={kind:'cn-planning',options:current,bossScope:true};
    const preview=await runtime({...request,resultMode:'timeline'});expect(preview.ok,preview.error).toBe(true);
    expect(preview.report.actionCompletions[0].status).toBe(status);
    expect(preview.report.actionCompletions[0].missingHitKeys).toHaveLength(missing);
    const full=await runtime({...request,resultMode:'full'});expect(full.ok,full.error).toBe(true);
    expect(full.report.actionCompletions).toEqual(preview.report.actionCompletions);
    expect(full.report.mainSkillLifecycles[0].termination).toBe('source-input-interruption');
  }
},30000);

