import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {getCnPlanningNormalChain} from '../../features/workbench/cnPlanningNormalChain';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
async function run(neutralElementId=0){
  const raw=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107003.json','utf8'));
  if(neutralElementId){const f=raw.objects.find(node=>node.data.fields.elementConfigId===neutralElementId).data.fields;
    const index=neutralElementId===898?8:0;f.formulaParams.fields.formulaParamValues[index]=0;f.functionParams[index]=0;}
  const source=createImmutableRuntimeSource(raw,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
  const actions=[createCnPlanningActionDraft({catalog,id:'E',characterId:107003,skillId:10700312,startMs:0})];
  const options={planning,teamSlots:[{characterId:107003}],actions,baseline:{...CN_PLANNING_REFERENCE_BASELINE,
    nativePanel:1,firstPassiveStartup:1,targetDefense:1000,initialEnergy:100}};
  let serial=0;const call=async(mode,opts=options)=>{const result=await runtime({id:++serial,kind:'cn-planning',bossScope:true,resultMode:mode,options:opts});
    if(!result.ok)throw new Error(result.error);return result.report;};
  let report=await call('timeline');
  const startMs=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true})});
  report=await call('normal-chain',{...options,normalChain:{characterId:107003,startMs,
    ids:Array.from({length:getCnPlanningNormalChain(catalog,107003).maxInputs},(_,i)=>`A${i}`)}});
  actions.push(...report.normalChainPlan.actions);
  const q=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true}),skillId:10700313});
  actions.push(createCnPlanningActionDraft({catalog,id:'Q',characterId:107003,skillId:10700313,startMs:q}));
  report=await call('timeline');
  const next=suggestCnPlanningAppendStart({actions,projectedActions:projectCnPlanningTimeline({planning,actions,report,current:true}),skillId:10700301});
  actions.push(createCnPlanningActionDraft({catalog,id:'after-Q-A',characterId:107003,skillId:10700301,startMs:next}));
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return {report:createCnResultReport(result),invocations:result.trace.cnCombat.threeValue.calculatorInvocations};
}
it.each([898,107003264])('settles actual Abi target property %i without restoring a separate magic-defense multiplier',async elementId=>{
  const actualResult=await run(),neutralResult=await run(elementId),actual=actualResult.report,neutral=neutralResult.report;
  const effects=actual.effects.targetElements.filter(row=>row.kind==='target-property-apply'&&row.elementId===elementId);
  const neutralEffects=neutral.effects.targetElements.filter(row=>row.kind==='target-property-apply'&&row.elementId===elementId);
  const lateDefense=result=>result.invocations.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceDeltaId.includes('after-Q-A'))
    .map(row=>row.output.calculationTrace?.find(step=>step.name==='unified-defense')?.value).filter(Number.isFinite);
  const actualDefense=lateDefense(actualResult),neutralDefense=lateDefense(neutralResult);
  writeFileSync(`work/cn-team-switch/abi-target-property-${elementId}-diagnostic.json`,JSON.stringify({elementId,effects,
    neutralEffects,actualDefense,neutralDefense,totals:actual.totals,neutralTotals:neutral.totals,lastDamage:actual.deltas.filter(row=>row.trackKey==='enemyHpDamage').slice(-3),
    lifecycles:actual.mainSkillLifecycles},null,2)+'\n');
  expect(effects.length).toBeGreaterThan(0);expect(effects.some(row=>row.valueRaw<0)).toBe(true);
  expect(neutralEffects.every(row=>row.valueRaw===0)).toBe(true);
  expect(actual.unhandled.targetEffects.filter(row=>row.elementId===elementId)).toEqual([]);
  expect(actual.deltas.filter(row=>row.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(row=>row.trackKey!=='enemyHpDamage'));
  if(elementId===898){
    expect(effects.every(row=>row.attributeId===3)).toBe(true);
    expect(actual.effects.consumePacks.some(row=>row.selectedElementId===850&&row.consumedCount>0)).toBe(true);
    expect(actualDefense.length).toBeGreaterThan(0);expect(actualDefense).toHaveLength(neutralDefense.length);
    expect(actualDefense.every((value,index)=>value>neutralDefense[index])).toBe(true);
    expect(actual.totals.enemyHpDamage).toBeGreaterThanOrEqual(neutral.totals.enemyHpDamage);
    const earlier=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.timeMs<=effects[0].timeMs);
    expect(earlier(actual)).toEqual(earlier(neutral));
  }else{
    expect(effects.every(row=>row.attributeId===4)).toBe(true);expect(actual.totals.enemyHpDamage).toBe(neutral.totals.enemyHpDamage);
    expect(actualDefense).toEqual(neutralDefense);
  }
  expect(actual.wholeCharacterAccepted).toBe(false);
  writeFileSync(`work/cn-team-switch/abi-target-property-${elementId}.json`,JSON.stringify({elementId,effects,
    neutralEffects,actualDefense,neutralDefense,totals:actual.totals,neutralTotals:neutral.totals,wholeCharacterAccepted:false},null,2)+'\n');
},30000);
