import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {getCnPlanningNormalChain} from '../../features/workbench/cnPlanningNormalChain';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
async function run(neutral=false){
  const raw=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101003.json','utf8'));
  if(neutral)raw.objects.find(node=>node.data.fields.elementConfigId===101003101).data.fields.freezeSource=false;
  const source=createImmutableRuntimeSource(raw,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
  const actions=[createCnPlanningActionDraft({catalog,id:'E',characterId:101003,skillId:10100312,startMs:0})];
  const options={planning,teamSlots:[{characterId:101003}],actions,baseline:{...CN_PLANNING_REFERENCE_BASELINE,
    nativePanel:1,firstPassiveStartup:1,initialEnergy:100}};
  let serial=0;const call=async(mode,opts=options)=>{const result=await runtime({id:++serial,kind:'cn-planning',bossScope:true,resultMode:mode,options:opts});
    if(!result.ok)throw new Error(result.error);return result.report;};
  let report=await call('timeline');
  const a=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true})});
  report=await call('normal-chain',{...options,normalChain:{characterId:101003,startMs:a,
    ids:Array.from({length:getCnPlanningNormalChain(catalog,101003).maxInputs},(_,i)=>`A${i}`)}});
  actions.push(...report.normalChainPlan.actions);
  const q=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true}),skillId:10100313});
  actions.push(createCnPlanningActionDraft({catalog,id:'Q',characterId:101003,skillId:10100313,startMs:q}));
  return {report:await call('full'),q};
}
it('uses the real source own freeze to delay the next legal input while preserving full three-value output',async()=>{
  const actual=await run(),neutral=await run(true);
  expect(actual.q-neutral.q).toBe(60);expect(actual.report.totals).toEqual(neutral.report.totals);
  const requests=actual.report.effects.freeze.filter(row=>row.elementId===101003101);
  expect(requests).toMatchObject([{kind:'actor',id:'actor-101003',injectionKind:'own',accepted:true}]);
  expect(actual.report.effects.freezeAdmissions).toContainEqual(expect.objectContaining({elementId:101003101,
    admitted:true,attackerEntityId:'actor-101003',executorEntityId:'actor-101003'}));
  expect(actual.report.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_101003101.asset'))).toBe(false);
  expect(actual.report.wholeCharacterAccepted).toBe(false);
  writeFileSync('work/cn-team-switch/han-own-freeze-planning-proof.json',JSON.stringify({actualQ:actual.q,neutralQ:neutral.q,
    totals:actual.report.totals,neutralTotals:neutral.report.totals,requests,admissions:actual.report.effects.freezeAdmissions,
    wholeCharacterAccepted:false},null,2)+'\n');
},30000);
