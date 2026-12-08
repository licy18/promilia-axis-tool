import {it,expect} from 'vitest';
import template from '../../data/cnPlanningSupportedNormal.json';
import freeTemplate from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const args=(level=1,offset=0)=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,skillLevel:level},
  actions:[0,600,1500,2600,3500].map((t,i)=>createCnPlanningActionDraft({id:`normal-${i+1}`,skillId:10101001,startMs:t+offset}))});
it.each([[1,3420],[12,7182]])('runs all five edited normal inputs at level %i with one actual A5 wind gain', (level,total)=>{
  const request=args(level,500),input=createCnPlanningCalculationInput(request);
  const run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),cn=run.trace.cnCombat;
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101001,10101002,10101003,10101004,10101005]);
  const hits=cn.threeValue.runtimeDeltas.filter(e=>e.trackKey==='enemyHpDamage');
  expect(hits.filter(e=>e.actionId==='normal-5')).toHaveLength(8);
  expect(hits.reduce((s,e)=>s+e.delta,0)).toBe(total);
  expect(cn.cnWindMarkGains.journal).toMatchObject([{actionId:'normal-5',before:0,after:1}]);
  expect(cn.cnWindMarkGains.journal).toHaveLength(1);
  expect(cn.cnActionProgramRuns.journal.find(e=>e.kind==='independent-skill-request').lifecycle.playerStopApplied).toBe(true);
  expect(request.actions.every(a=>a.skillId===10101001)).toBe(true);
});
it('admits a sixth input only through the source window and validates A5 bridge timing',()=>{
  const request=args();request.actions.push(createCnPlanningActionDraft({id:'six',skillId:10101001,startMs:5000}));
  request.template=freeTemplate;
  expect(inspectCnPlanningCalculation(request).supported).toBe(true);
  const previous=createCnPlanningCalculationInput(request);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:previous.gameData}).simulate(previous)).toThrow('下个已观测许可时点为5080ms');
  request.actions.at(-1).startMs=5080;
  const six=createCnPlanningCalculationInput(request);
  expect(createCanonicalHeadlessCombatCore({gameData:six.gameData}).simulate(six).compilation.scenario.actions.at(-1).skillId).toBe(10101001);
  request.actions.at(-1).startMs=3600;
  const early=createCnPlanningCalculationInput(request);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:early.gameData}).simulate(early)).toThrow('未经过来源许可窗口');
  request.template=template;
  request.actions.pop();request.actions[4].startMs=2700;
  const input=createCnPlanningCalculationInput(request);
  expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow();
});
