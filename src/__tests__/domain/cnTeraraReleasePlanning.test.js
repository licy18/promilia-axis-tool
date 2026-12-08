import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_108001.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const source=createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,
  data.sourceTables,data.roster,data.summonSource,data.actionPresentations,data.gradeSource,data.runtimeElementDependencies]);
const partner=createImmutableRuntimeSource(misa,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,
  data.sourceTables,data.roster,data.summonSource,data.actionPresentations,data.gradeSource,data.runtimeElementDependencies]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
async function run(duration,{grade=0,follow=null,switched=false,high=false,replay=false,prelude='E'}={}){
  const createRuntime=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===108001?source:partner});
  const runtime=createRuntime();
  const options={planning,observationMs:20000,
    teamSlots:(switched?[108001,107002]:[108001]).map(characterId=>({characterId})),
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade,
      initialEnergy:100,actorInitialHpPercent:50,...(high?{characterLevel:100,talentRank:12,skillLevel:2,
        talentRunes:cultivation.tables.talent_rank.find(row=>row.heroId===108001&&row.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})},actions:[
      createCnPlanningActionDraft({catalog,id:prelude,characterId:108001,skillId:prelude==='Q'?10800113:10800112,startMs:0}),
      createCnPlanningActionDraft({catalog,id:'H',characterId:108001,skillId:10800110,startMs:prelude==='Q'?5360:5400,chargeDurationMs:duration}),
      ...(follow?[createCnPlanningActionDraft({catalog,id:'after',characterId:108001,skillId:follow,startMs:9960})]:[]),
      ...(switched?[createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:108001,targetCharacterId:107002,startMs:6600})]:[])]};
  const timeline=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
  expect(timeline.ok,timeline.error).toBe(true);
  const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});
  expect(result.ok,result.error).toBe(true);
  if(replay){
    const restoredRuntime=createRuntime(),restoredOptions=JSON.parse(JSON.stringify(options));
    const restored=await restoredRuntime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:restoredOptions});
    expect(restored.ok,restored.error).toBe(true);expect(restored.performance.cacheHit).toBe(false);
    for(const key of ['actions','mainSkillLifecycles','chargingInputs','actionCompletions','displayFacts','teamSwitches'])
      expect(restored.report[key]).toEqual(timeline.report[key]);
    const restoredFull=await restoredRuntime({kind:'cn-planning',resultMode:'full',bossScope:true,options:restoredOptions});
    expect(restoredFull.ok,restoredFull.error).toBe(true);expect(restoredFull.performance.cacheHit).toBe(false);
    for(const key of ['actions','deltas','mainSkillLifecycles','chargingInputs','actionCompletions','displayFacts','teamSwitches'])
      expect(restoredFull.report[key]).toEqual(result.report[key]);
    expect(restoredFull.report.effects.actorHealing).toEqual(result.report.effects.actorHealing);
  }
  return result.report;
}
for(const grade of [0,6])it.each([[200,3],[1000,2]])(`delivers the public %i ms release to the actual derived heavy form %i, grade${grade}`,async(duration,form)=>{
  const report=await run(duration,{grade});
  writeFileSync(`work/cn-team-switch/terara-release-${duration}-grade${grade}-proof.json`,JSON.stringify(report,null,2)+'\n');
  expect(report.mainSkillLifecycles.filter(row=>row.controlId===10800110).map(row=>row.formIndex)).toEqual([0,1,form]);
  expect(report.chargingInputs).toContainEqual(expect.objectContaining({semanticActionId:'H',durationMs:duration,
    inputTimeMs:5400+duration,targetSkillId:10800110,targetSkillIndex:form,status:'source-release-resolved'}));
  const charging=report.chargingInputs.find(row=>row.semanticActionId==='H');
  expect(report.actionCompletions.find(row=>row.actionId===charging.actionId)).toMatchObject({status:'complete-follow-through',
    completionKind:'source-charging-release',missingHitKeys:[],expectedHitCount:duration===200?0:5});
  expect(report.actionCompletions.find(row=>row.actionId==='H')).toMatchObject({status:'natural-end',missingHitKeys:[]});
  expect(report.effects.actorHealing.filter(row=>row.elementId===108001192)).toHaveLength(duration===200?0:9);
  expect(report.pendingDamageActions).toEqual([]);expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(report)))).not.toBeNull();
  expect(report.wholeCharacterAccepted).toBe(false);
},60000);

it.each([[200,3],[1000,2]])('keeps the public %i ms release after the actual Q prelude, selecting form %i',async(duration,form)=>{
  const report=await run(duration,{prelude:'Q'});
  expect(report.chargingInputs).toContainEqual(expect.objectContaining({semanticActionId:'H',semanticInputStartMs:5360,
    inputTimeMs:5360+duration,targetSkillIndex:form,status:'source-release-resolved'}));
  expect(report.mainSkillLifecycles.filter(row=>row.controlId===10800110).map(row=>row.formIndex)).toEqual([0,1,form]);
  expect(report.effects.actorHealing.filter(row=>row.elementId===108001192)).toHaveLength(duration===200?0:9);
  expect(report.actionCompletions.find(row=>row.actionId==='H').missingHitKeys).toEqual([]);
  expect(report.pendingDamageActions).toEqual([]);
  writeFileSync(`work/cn-team-switch/terara-release-Q-${duration}-proof.json`,JSON.stringify(report,null,2)+'\n');
},60000);

it('keeps source release boundaries, including a key before the derived window and a late key after it closed',async()=>{
  const rows=[];
  for(const [duration,form,heals]of [[0,null,16],[20,3,0],[320,3,0],[340,2,5],[2020,2,16],[2040,null,16]]){
    const report=await run(duration),release=report.chargingInputs.find(row=>row.actionId==='H'||row.semanticActionId==='H');
    expect(release.inputTimeMs).toBe(5400+duration);
    expect(release.status).toBe(form==null?'source-release-ignored':'source-release-resolved');
    if(form!=null)expect(release.targetSkillIndex).toBe(form);
    expect(report.effects.actorHealing.filter(row=>row.elementId===108001192)).toHaveLength(heals);
    expect(report.pendingDamageActions).toEqual([]);expect(parseCnHeadlessReport(report)).toBe(report);
    rows.push({duration,release,lives:report.mainSkillLifecycles,heals,completions:report.actionCompletions});
  }
  writeFileSync('work/cn-team-switch/terara-release-boundaries-proof.json',JSON.stringify(rows,null,2)+'\n');
},120000);

it.each([10800101,10800113])('accepts the next public skill %i after the released source chain',async follow=>{
  const report=await run(1000,{follow});
  expect(report.actions).toContainEqual(expect.objectContaining({id:'after',skillId:follow,startMs:9960}));
  expect(report.actionCompletions.find(row=>row.actionId==='H')).toMatchObject({status:'natural-end',missingHitKeys:[]});
  expect(report.actionCompletions.find(row=>row.actionId==='after').missingHitKeys).toEqual([]);
  expect(report.pendingDamageActions).toEqual([]);
  writeFileSync(`work/cn-team-switch/terara-release-follow-${follow}-proof.json`,JSON.stringify(report,null,2)+'\n');
},60000);

it('cancels the pending semantic release on switching and never sends it to the new foreground actor',async()=>{
  const report=await run(5000,{switched:true});
  expect(report.chargingInputs).toContainEqual(expect.objectContaining({semanticActionId:'H',status:'cancelled-before-release'}));
  expect(report.actionCompletions.find(row=>row.actionId==='H').status).toBe('charging-cancelled');
  expect(report.effects.actorHealing.filter(row=>row.elementId===108001192).map(row=>row.timeMs)).toEqual([5740,5920,6060,6220,6360,6520]);
  expect(report.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/terara-release-switch-proof.json',JSON.stringify(report,null,2)+'\n');
},60000);

it('keeps highest cultivation, actual inherited level and new Worker JSON replay in the short release chain',async()=>{
  const report=await run(1000,{grade:6,high:true,replay:true});
  const heals=report.effects.actorHealing.filter(row=>row.elementId===108001192);
  expect(heals).toHaveLength(9);expect(heals.every(row=>row.levelBinding.effectiveLevel===12&&row.generated>8)).toBe(true);
  expect(report.passiveStartup.some(row=>row.skillId===10800162||row.controlId===10800162)).toBe(false);
  expect(report.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/terara-release-high-replay-proof.json',JSON.stringify(report,null,2)+'\n');
},90000);
