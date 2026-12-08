import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {getCnPlanningNormalChain} from '../../features/workbench/cnPlanningNormalChain';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';

async function run(neutral=false){
  const raw=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101008.json','utf8'));
  if(neutral){const fields=raw.objects.find(node=>node.data.fields.elementConfigId===101008086).data.fields;
    fields.freezeSource=false;fields.freezeTarget=false;fields.freezeBullet=false;}
  const source=createImmutableRuntimeSource(raw,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,
    s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source}),planning=createCurrentCnPlanning();
  const catalog=resolveCnPlanningSource(planning).catalog;
  const actions=[createCnPlanningActionDraft({catalog,id:'E',characterId:101008,skillId:10100812,startMs:0})];
  const options={planning,teamSlots:[{characterId:101008}],actions,baseline:{...CN_PLANNING_REFERENCE_BASELINE,
    nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0}};
  let serial=0;const call=async(mode,extra=options)=>{
    const result=await runtime({id:++serial,kind:'cn-planning',bossScope:true,resultMode:mode,options:extra});
    if(!result.ok)throw new Error(result.error);return result.report;
  };
  let report=await call('timeline');
  const normalStart=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true})});
  report=await call('normal-chain',{...options,normalChain:{characterId:101008,startMs:normalStart,
    ids:Array.from({length:getCnPlanningNormalChain(catalog,101008).maxInputs},(_,i)=>`A${i}`)}});
  actions.push(...report.normalChainPlan.actions);
  const q=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true}),skillId:10100813});
  actions.push(createCnPlanningActionDraft({catalog,id:'Q',characterId:101008,skillId:10100813,startMs:q}));
  report=await call('timeline');
  const afterQ=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true})});
  actions.push(createCnPlanningActionDraft({catalog,id:'after-Q',characterId:101008,skillId:10100801,startMs:afterQ}));
  await call('timeline');return {report:await call('full'),normalStart,q,afterQ,times:actions.map(action=>action.startMs)};
}
it('feeds real Pepe bullet freezes into the current Hero and creator clocks before planning the next inputs',async()=>{
  const actual=await run(),neutral=await run(true);
  writeFileSync('work/cn-team-switch/pepe-bullet-world-proof.json',JSON.stringify({actual,neutral},null,2)+'\n');
  const requests=actual.report.effects.freeze.filter(row=>row.elementId===101008086);
  expect(requests.some(row=>row.kind==='bullet'&&row.id===row.creatorEntityId&&row.ignoreGlobalScale===false)).toBe(true);
  expect(requests.some(row=>row.kind==='actor'&&row.id==='actor-101008'&&row.ignoreGlobalScale===true)).toBe(true);
  expect(requests.every(row=>row.injectionKind==='bullet-target')).toBe(true);
  // This source is the Q projectile: E and the inputs before Q are unchanged.
  expect(actual.normalStart).toBe(neutral.normalStart);expect(actual.q).toBe(neutral.q);
  expect(actual.afterQ).toBeGreaterThan(neutral.afterQ);
  const creator=requests.find(row=>row.kind==='bullet').id;
  expect(actual.report.bulletStops.find(row=>row.bulletInstanceId===creator).timeMs)
    .toBeGreaterThan(neutral.report.bulletStops.find(row=>row.bulletInstanceId===creator).timeMs);
  expect(actual.report.unhandled.targetEffects.some(row=>row.sourceKey?.includes('ast_101008086.asset'))).toBe(false);
  expect(actual.report.wholeCharacterAccepted).toBe(false);
},60000);
