import {it,expect,vi} from 'vitest';
import {planCnNormalChain} from '../../features/workbench/cnPlanningNormalChain';
import {cnHandoffNextActionKey} from '../../simulation/projection/cnHandoffGuides';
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
it('uses the real enhanced successor chain after R and returns no partial success for an illegal drop',async()=>{
  const input=options([[10101013,0]]);input.normalChain={ids:['n1','n2','n3','n4','n5'],characterId:101010,startMs:9500};
  const result=await runtime({id:2,kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:input});
  expect(result.ok,result.error).toBe(true);expect(result.report.normalChainPlan.actions).toHaveLength(3);
  expect(result.report.actions.slice(1).map(a=>a.skillId)).toEqual([10101001,10101004,10101005]);
  expect(result.report.actionCompletions.slice(1).map(a=>a.status)).toEqual(['complete-follow-through','complete-follow-through','natural-end']);
  input.normalChain.startMs=1000;
  expect(await runtime({id:3,kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:input})).toMatchObject({ok:false});
});

it('requests the actual first normal input and uses its verified start before laying out the batch',async()=>{
  const input=options([[10101012,0]]);
  const actorId='actor-101010',skillId=10101001;
  const next={actorId,inputType:1,skillId,gesture:'tap'};
  const handoffQuery={actorId,actionId:'existing-0',next};
  const ids=['n1','n2','n3','n4','n5'];
  const handoffGuides=[{actorId,actionId:handoffQuery.actionId,next,nextActionKey:cnHandoffNextActionKey(next),
    naturalStopMs:4620,status:'verified',reasons:[],safe:{inputAtMs:1480,effectiveAtMs:1480,evidence:'replayed'}}];
  const preview=vi.fn(async nextOptions=>nextOptions.handoffQueries?{handoffGuides}:{actions:[...nextOptions.actions]});
  const request={ids,characterId:101010,skillId,handoffQuery};
  const result=await planCnNormalChain({options:input,request,preview,sourceWindowChain:true});
  expect(preview.mock.calls[0][0]).toMatchObject({handoffQueries:[handoffQuery],actions:input.actions});
  const seed=preview.mock.calls[1][0].actions.at(-1);
  expect(seed).toMatchObject({id:'n1',skillId,startMs:1480,normalInputMode:'tap'});
  expect(result.normalChainPlan.actions[0]).toMatchObject({skillId,startMs:1480,generationBatch:{skillId,source:'cn-normal-input-chain'}});
  expect(input.actions).toHaveLength(1);

  preview.mockClear();
  await planCnNormalChain({options:input,request,report:{handoffGuides},preview,sourceWindowChain:true});
  expect(preview).toHaveBeenCalledTimes(1);
  expect(preview.mock.calls[0][0].actions.at(-1)).toMatchObject({skillId,startMs:1480});

  preview.mockClear();
  await planCnNormalChain({options:input,request:{...request,startMs:4800},preview,sourceWindowChain:true});
  expect(preview).toHaveBeenCalledTimes(1);
  expect(preview.mock.calls[0][0].actions.at(-1)).toMatchObject({skillId,startMs:4800});
  await expect(planCnNormalChain({options:input,request:{...request,skillId:10101013},preview})).rejects.toThrow('起手技能');
});

it('keeps a same-tick switch in the prefix when the first normal starts in the new lane',async()=>{
  const input=options([]);
  const swap={id:'swap',type:'switch',startMs:400};
  input.actions=[swap];
  const preview=vi.fn(async next=>({actions:next.actions}));
  await planCnNormalChain({options:input,request:{ids:['n1','n2','n3','n4','n5'],characterId:101010,startMs:400},
    preview,sourceWindowChain:true});
  expect(preview).toHaveBeenCalledTimes(1);
  expect(preview.mock.calls[0][0].actions).toMatchObject([swap,{id:'n1',skillId:10101001,startMs:400}]);
});
