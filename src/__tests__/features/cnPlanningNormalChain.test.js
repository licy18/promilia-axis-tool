import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import template from '../../data/cnPlanningSupportedFreeInput.json';
const runtime=createCnPlanningWorkerRuntime({loadTemplate:async()=>template});
const options=inputs=>({planning:createCurrentCnPlanning(),baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},
  teamSlots:[{characterId:101010}],actions:inputs.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:`existing-${i}`,skillId,startMs}))});
it('plans an entire current-source normal chain as one request and preserves ordinary core execution',async()=>{
  const input=options([]);input.normalChain={ids:['n1','n2','n3','n4','n5'],characterId:101010,startMs:0};
  const result=await runtime({id:1,kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:input});
  writeFileSync('work/cn-boss-release/single-lane/normal-chain-probe.json',JSON.stringify(result,null,2));
  expect(result.ok,result.error).toBe(true);expect(result.report.normalChainPlan.actions).toHaveLength(5);
  expect(result.report.actions.map(a=>a.skillId)).toEqual([10101001,10101002,10101003,10101004,10101005]);
  expect(result.report.actionCompletions.map(a=>a.status)).toEqual(['complete-follow-through','complete-follow-through','complete-follow-through','complete-follow-through','natural-end']);
  expect(result.report.actionCompletions.map(a=>a.observedHitCount)).toEqual([1,4,21,4,8]);
  expect(result.report.actionCompletions[2].tailContinues).toBe(true);
  const actions=result.report.normalChainPlan.actions;expect(actions.every(a=>a.startMs%20===0)).toBe(true);
  expect(new Set(actions.map(a=>a.generationBatch.batchId)).size).toBe(1);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...input,normalChain:undefined,actions}});
  expect(full.ok,full.error).toBe(true);expect(full.report.actions).toEqual(result.report.actions);
},30000);
it('uses the real enhanced successor chain after Q and returns no partial success for an illegal drop',async()=>{
  const input=options([[10101013,0]]);input.normalChain={ids:['n1','n2','n3','n4','n5'],characterId:101010,startMs:9500};
  const result=await runtime({id:2,kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:input});
  expect(result.ok,result.error).toBe(true);expect(result.report.normalChainPlan.actions).toHaveLength(3);
  expect(result.report.actions.slice(1).map(a=>a.skillId)).toEqual([10101001,10101004,10101005]);
  expect(result.report.actionCompletions.slice(1).map(a=>a.status)).toEqual(['complete-follow-through','complete-follow-through','natural-end']);
  input.normalChain.startMs=1000;
  expect(await runtime({id:3,kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:input})).toMatchObject({ok:false});
});
