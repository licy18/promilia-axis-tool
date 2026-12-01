import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const source=createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,
  data.roster,data.summonSource,data.actionPresentations,data.gradeSource,data.runtimeElementDependencies]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const draft=(id,skillId,startMs,duration=null)=>createCnPlanningActionDraft({catalog,id,characterId:108002,skillId,startMs,chargeDurationMs:duration});
async function run({kind='bare',duration=null,grade=0,high=false,replay=false}={}){
  const prefix=kind==='E'?[draft('E',10800212,0)]:kind==='A3'?[0,380,880].map((t,i)=>({...draft(`A${i+1}`,10800201,t),normalInputMode:'tap'})):[];
  const start=kind==='E'?940:kind==='A3'?1700:0;
  const options={planning,teamSlots:[{characterId:108002}],observationMs:30000,baseline:{...CN_PLANNING_REFERENCE_BASELINE,
    nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,...(high?{characterLevel:100,talentRank:12,skillLevel:2,
      talentRunes:cultivation.tables.talent_rank.find(row=>row.heroId===108002&&row.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})},
    actions:[...prefix,draft('H',10800210,start,duration)]};
  const createRuntime=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source}),runtime=createRuntime();
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  if(replay){const fresh=createRuntime(),saved=JSON.parse(JSON.stringify(options));
    const p=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(p.ok,p.error).toBe(true);
    const r=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(r.ok,r.error).toBe(true);expect(r.performance.cacheHit).toBe(false);
    for(const key of ['actions','deltas','chargingInputs','mainSkillLifecycles','actionCompletions','displayFacts','teamSwitches'])expect(r.report[key]).toEqual(full.report[key]);
    expect(r.report.effects.targetElements).toEqual(full.report.effects.targetElements);
  }
  expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(full.report)))).not.toBeNull();return full.report;
}
const hits=report=>{const ids=new Set(report.triggeredSkillGroups.find(g=>g.actionId==='H')?.sourceActionIds??['H']);
  return report.deltas.filter(row=>ids.has(row.actionId)&&row.trackKey==='enemyHpDamage');};
const debuffs=report=>report.effects.targetElements.filter(row=>row.elementId===108002235&&row.kind==='target-property-apply');
for(const grade of [0,6])it.each([[0,1,3],[600,1,3],[2000,2,4]])(`routes public held duration %i to release form %i with %i real hits, grade${grade}`,async(duration,form,count)=>{
  const report=await run({duration,grade});
  expect(report.mainSkillLifecycles.filter(row=>row.controlId===10800210).map(row=>row.formIndex)).toEqual([0,form]);
  const release=report.chargingInputs.find(row=>row.actionId==='H');expect(release).toMatchObject({durationMs:duration,inputTimeMs:duration,
    targetSkillIndex:form,status:'source-release-resolved'});expect(release.timeMs).toBe(duration===0?520:duration);
  expect(hits(report)).toHaveLength(count);expect(hits(report).every(row=>row.delta>0)).toBe(true);expect(debuffs(report)).toEqual([]);
  expect(report.actionCompletions.every(row=>row.missingHitKeys?.length===0)).toBe(true);expect(report.pendingDamageActions).toEqual([]);
  expect(report.passiveStartup.some(row=>row.skillId===10800262||row.controlId===10800262)).toBe(false);
  writeFileSync(`work/cn-team-switch/luluka-heavy-${duration}-grade${grade}-proof.json`,JSON.stringify(report,null,2)+'\n');
},90000);

it('keeps the same full-charge payload and four defense applications in both actual quick-charge entrances',async()=>{
  const normal=await run(),expected=hits(normal).map(row=>row.delta);expect(expected).toEqual([152,152,152,152,487,92,92,92,92]);
  expect(debuffs(normal)).toHaveLength(4);
  for(const [kind,form,at]of [['E',4,940],['A3',3,1700]]){
    const report=await run({kind});expect(report.mainSkillLifecycles.find(row=>row.actionId==='H')).toMatchObject({formIndex:form,startedAtMs:at});
    expect(hits(report).map(row=>row.delta)).toEqual(expected);expect(debuffs(report)).toHaveLength(4);
    expect(report.mainSkillLifecycles.find(row=>row.actionId==='H').stoppedAtMs-at).toBe(4640);
    expect(report.actionCompletions.every(row=>row.missingHitKeys?.length===0)).toBe(true);expect(report.pendingDamageActions).toEqual([]);
    expect(report.unhandled.actionEffects).toEqual([]);expect(report.unhandled.targetEffects).toEqual([]);
    writeFileSync(`work/cn-team-switch/luluka-heavy-quick-${kind}-proof.json`,JSON.stringify(report,null,2)+'\n');
  }
},120000);

it('releases each quick-charge source into its actual weaker successor without falsely retaining the full-charge debuff',async()=>{
  for(const kind of ['E','A3']){
    const report=await run({kind,duration:600});
    expect(report.mainSkillLifecycles.filter(row=>row.controlId===10800210).map(row=>row.formIndex)).toEqual([kind==='E'?4:3,1]);
    expect(hits(report)).toHaveLength(3);expect(debuffs(report)).toEqual([]);expect(report.pendingDamageActions).toEqual([]);
    expect(report.actionCompletions.every(row=>row.missingHitKeys?.length===0)).toBe(true);
  }
},120000);

it('keeps maximum cultivation, grade-six quick charge and complete fresh Worker JSON replay',async()=>{
  const report=await run({kind:'E',grade:6,high:true,replay:true});
  expect(hits(report)).toHaveLength(9);expect(hits(report).every(row=>row.delta>0)).toBe(true);expect(debuffs(report)).toHaveLength(4);
  expect(report.pendingDamageActions).toEqual([]);expect(report.passiveStartup.some(row=>row.skillId===10800262||row.controlId===10800262)).toBe(false);
  writeFileSync('work/cn-team-switch/luluka-heavy-high-replay-proof.json',JSON.stringify(report,null,2)+'\n');
},120000);
