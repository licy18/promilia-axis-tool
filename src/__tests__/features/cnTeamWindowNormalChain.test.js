import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {planCnNormalChain} from '../../features/workbench/cnPlanningNormalChain';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
const load=id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
function setup(){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6};
  const options={planning,teamSlots:[{characterId:112002},{characterId:101008},{characterId:101010}],baseline,
    baselinesByCharacter:{101008:{...baseline,grade:0,firstPassiveStartup:0,initialEnergy:0},101010:{...baseline,grade:0,firstPassiveStartup:0,initialEnergy:0}},
    actions:[createCnPlanningActionDraft({catalog,id:'Q',characterId:112002,skillId:11200213,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:112002,targetCharacterId:101008,startMs:5000})]};
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:load});
  return {options,runtime,request:{ids:['A1','A2','A3','A4'],characterId:101008,startMs:24000}};
}
const lives=report=>report.mainSkillLifecycles.filter(row=>['A1','A2','A3','A4'].includes(row.actionId));
it('uses one original core preview for a team window chain and matches the existing sequential window planner',async()=>{
  const {options,runtime,request}=setup();
  const actual=await runtime({id:'fast',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,normalChain:request}});
  expect(actual.ok,actual.error).toBe(true);expect(actual.performance.normalChainPreviews).toHaveLength(1);
  const previous=await planCnNormalChain({options,request,preview:async next=>{
    const result=await runtime({id:'sequential',kind:'cn-planning',resultMode:'timeline',bossScope:true,options:next});
    expect(result.ok,result.error).toBe(true);return result.report;
  }});
  expect(actual.report.normalChainPlan.actions).toEqual(previous.normalChainPlan.actions);
  expect(lives(actual.report)).toEqual(lives(previous));
  expect(actual.report.normalChainPlan.actions.map(row=>row.startMs)).toEqual([24000,24360,25120,25920]);
  const complete=await runtime({id:'full',kind:'cn-planning',resultMode:'full',bossScope:true,
    options:{...options,actions:[...options.actions,...actual.report.normalChainPlan.actions]}});
  expect(complete.ok,complete.error).toBe(true);expect(complete.report.pendingDamageActions).toEqual([]);
  expect(complete.report.effects.ownSpRecovery.filter(row=>row.timeTrigger?.elementId===112002107)).toHaveLength(30);
  writeFileSync('work/cn-team-switch/aeniss-native-normal-chain-equivalence.json',JSON.stringify({performance:actual.performance,
    actions:actual.report.normalChainPlan.actions,lives:lives(actual.report),previousLives:lives(previous),totals:complete.report.totals},null,2)+'\n');
},180000);

it('preserves a real routed final normal control even when the source-graph normal ID list omits it',async()=>{
  const planning=createCurrentCnPlanning(),baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0};
  const options={planning,teamSlots:[{characterId:101007},{characterId:107002}],baseline,actions:[]};
  const request={ids:Array.from({length:9},(_,i)=>`F${i+1}`),characterId:101007,startMs:0};
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:load});
  const actual=await runtime({id:'falanta-fast',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,normalChain:request}});
  expect(actual.ok,actual.error).toBe(true);expect(actual.performance.normalChainPreviews).toHaveLength(1);
  const previous=await planCnNormalChain({options,request,preview:async next=>{
    const result=await runtime({id:'falanta-sequential',kind:'cn-planning',resultMode:'timeline',bossScope:true,options:next});
    expect(result.ok,result.error).toBe(true);return result.report;
  }});
  expect(actual.report.normalChainPlan.actions).toEqual(previous.normalChainPlan.actions);
  expect(actual.report.mainSkillLifecycles).toEqual(previous.mainSkillLifecycles);
  expect(actual.report.actions.filter(row=>request.ids.includes(row.id)).at(-1).skillId).toBe(10100705);
},180000);
