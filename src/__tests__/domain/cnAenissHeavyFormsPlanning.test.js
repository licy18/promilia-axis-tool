import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const immutable=data=>createImmutableRuntimeSource(data,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,
  d.summonSource,d.actionPresentations,d.gradeSource,d.runtimeElementDependencies]);
const source=immutable(raw),misa=immutable(misaRaw),hero=raw.roster.characters.find(c=>c.characterId===112002);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const draft=(id,skillId,startMs,duration=null)=>createCnPlanningActionDraft({catalog,id,characterId:112002,skillId,startMs,chargeDurationMs:duration});
async function run({kind='A3',duration=null,grade=0,prefixOnly=false,high=false,replay=false,switchAt=null,background=false}={}){
  const prefix=kind==='E'?[draft('E',11200212,0)]:[0,200,620].map((t,i)=>({...draft(`A${i+1}`,11200201,t),normalInputMode:'tap'}));
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,
    ...(high?{characterLevel:100,talentRank:12,skillLevel:2,
      talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===112002&&r.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})};
  const actions=[...prefix,...(prefixOnly?[]:[draft('H',11200210,kind==='E'?940:2140,duration)])];
  if(switchAt!=null){actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:112002,targetCharacterId:107002,startMs:switchAt}));
    actions.push(background?draft('background-A',11200201,switchAt+100):
      {...createCnPlanningActionDraft({catalog,id:'foreground-A',characterId:107002,skillId:10700201,startMs:switchAt+100}),normalInputMode:'tap'});}
  const options={planning,teamSlots:[{characterId:112002},...(switchAt!=null?[{characterId:107002}]:[])],observationMs:30000,baseline,actions,
    ...(switchAt!=null?{baselinesByCharacter:{112002:baseline,107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,grade:0,initialEnergy:100}}}:{})};
  const createRuntime=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107002?misa:source}),runtime=createRuntime();
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
  if(background)return preview;
  expect(preview.ok,preview.error).toBe(true);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  if(replay){const fresh=createRuntime(),saved=JSON.parse(JSON.stringify(options));
    const p=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(p.ok,p.error).toBe(true);
    const r=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(r.ok,r.error).toBe(true);expect(r.performance.cacheHit).toBe(false);
    for(const key of ['actions','deltas','chargingInputs','mainSkillLifecycles','actionCompletions','displayFacts','teamSwitches','bulletEmissions'])expect(r.report[key]).toEqual(full.report[key]);
    expect(r.report.effects.targetElements).toEqual(full.report.effects.targetElements);
  }
  const report=full.report;expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(report)))).not.toBeNull();
  expect(report.passiveStartup.some(p=>p.skillId===hero.skillSystem[5]||p.controlId===hero.skillSystem[5])).toBe(false);
  expect(hero.secondPassive).toMatchObject({policy:'uniformly-unwired',skillId:hero.skillSystem[5]});
  expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.actionEffects).toEqual([]);expect(report.unhandled.targetEffects).toEqual([]);
  return report;
}
const hits=r=>{const ids=new Set(r.triggeredSkillGroups.find(g=>g.actionId==='H')?.sourceActionIds??['H']);
  return r.deltas.filter(d=>ids.has(d.actionId)&&d.trackKey==='enemyHpDamage');};
const lives=r=>r.mainSkillLifecycles.filter(l=>l.controlId===11200210);
const proof=(name,r)=>writeFileSync(`work/cn-team-switch/aeniss-heavy-${name}-proof.json`,JSON.stringify(r,null,2)+'\n');
it('holds the public A3-derived heavy for both seven-shot volleys without missing source hits',async()=>{
  const r=await run();expect(lives(r).map(l=>l.formIndex)).toEqual([1]);expect(hits(r).map(h=>h.delta)).toEqual(Array(14).fill(87));
  expect(lives(r)[0]).toMatchObject({startedAtMs:2140,stoppedAtMs:6160});expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length)).toBe(true);
  proof('a3-full',r);
},90000);
for(const [duration,count,release]of [[0,0,2160],[600,7,2740],[2500,14,null]])it(`keeps the actual A3 release payload at ${duration}ms`,async()=>{
  const r=await run({duration});expect(lives(r).map(l=>l.formIndex)).toEqual(release==null?[1]:[1,2]);expect(hits(r)).toHaveLength(count);
  expect(hits(r).every(h=>h.delta>0)).toBe(true);const charge=r.chargingInputs.find(c=>c.actionId==='H');
  expect(charge).toMatchObject(release==null?{status:'source-release-ignored',reason:'no-active-source-window'}:
    {status:'source-release-resolved',targetSkillIndex:2,timeMs:release,inputTimeMs:2140+duration});
  if(duration===600){expect(hits(r).every(h=>h.timeMs>release)).toBe(true);expect(hits(r).map(h=>h.delta)).toEqual(Array(7).fill(87));}
  expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length)).toBe(true);proof(`a3-release-${duration}`,r);
},90000);
for(const grade of [0,1,2,6])it(`admits the E heavy branch through the actual grade${grade} track condition`,async()=>{
  const r=await run({kind:'E',grade,prefixOnly:true}),casts=r.interruptWindows.filter(w=>w.actionId==='E'&&w.heavyInputAllowed&&w.dispatchKind==='cast-source-skill');
  expect(casts).toHaveLength(grade<2?0:1);if(grade>=2)expect(casts[0]).toMatchObject({sourceSkillId:11200210,sourceSkillIndex:3,startMs:920});
  const tracks=r.effects.layers.filter(l=>l.kind==='native-track-group-element');
  expect(tracks.map(l=>l.elementId)).toEqual([grade<2?112002413:112002414]);proof(`e-grade${grade}-track`,r);
},90000);
for(const duration of [null,0,600])it(`uses the real grade-two E heavy branch with held duration ${duration??'auto'}`,async()=>{
  const r=await run({kind:'E',grade:2,duration});expect(lives(r).map(l=>l.formIndex)).toEqual(duration==null?[3]:[3,2]);
  expect(hits(r)).toHaveLength(duration==null?14:duration===0?0:7);expect(hits(r).every(h=>h.delta>0)).toBe(true);
  expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length)).toBe(true);proof(`e-grade2-${duration??'full'}`,r);
},90000);
it('keeps emitted heavy tails after switching and accepts only the new foreground actor input',async()=>{
  const r=await run({duration:600,switchAt:3000});
  proof('released-tail-switch-first',r);
  expect(r.teamSwitches.requests.find(s=>s.id==='leave')).toMatchObject({accepted:true});
  const hp=hits(r),emitted=hp.filter(h=>h.hitKey.startsWith('H:emitter:')),light=hp.filter(h=>h.hitKey.startsWith('cn-mark:'));
  expect(emitted.map(h=>h.delta)).toEqual(Array(7).fill(87));expect(emitted.every(h=>h.timeMs>3000)).toBe(true);
  expect(light).toMatchObject([{timeMs:3980,delta:13}]);expect(hp).toHaveLength(8);
  expect(r.effects.commonMarkHits).toMatchObject([{kind:'light-held',timeMs:3980,enemyHpDamage:13,
    sourceIdentity:{nativeSkillId:11200222,acquisitionId:expect.stringMatching(/^leave:exit:/)}}]);
  expect(lives(r).at(-1)).toMatchObject({formIndex:2,stoppedAtMs:3000,termination:'source-player-switch-stop'});
  expect(r.deltas.some(d=>d.actionId==='foreground-A'&&d.trackKey==='enemyHpDamage'&&d.delta>0)).toBe(true);
  expect(r.actionCompletions.filter(c=>c.actionId==='H').every(c=>!c.missingHitKeys?.length)).toBe(true);
  const denied=await run({duration:600,switchAt:3000,background:true});expect(denied.ok).toBe(false);expect(denied.error).toMatch(/foreground|前台|control/i);
  proof('released-tail-switch',r);
},120000);
it('uses the ordinary public heavy below grade two rather than forcing the E-only special branch',async()=>{
  const r=await run({kind:'E',grade:1});expect(lives(r).map(l=>l.formIndex)).toEqual([0]);
  expect(hits(r)).toHaveLength(3);proof('e-grade1-ordinary',r);
},90000);
it('replays the maximum-cultivation grade-six E heavy through a fresh production Worker',async()=>{
  const r=await run({kind:'E',grade:6,high:true,replay:true});expect(lives(r).map(l=>l.formIndex)).toEqual([3]);expect(hits(r)).toHaveLength(14);
  expect(hits(r).every(h=>h.delta>0)).toBe(true);expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length)).toBe(true);proof('high-replay',r);
},120000);

it('binds all twelve native Aeniss ordinary bullets through the public three-input chain',async()=>{
  const r=await run({prefixOnly:true});
  const projection={totals:r.totals,actions:r.actions,deltas:r.deltas,completions:r.actionCompletions,
    poses:r.bulletPoses,unhandled:r.unhandled.bullets,passive:r.unhandled.passiveStartup};
  writeFileSync('work/cn-team-switch/aeniss-normal-trajectory-source-proof.json',JSON.stringify(projection,null,2)+'\n');
  expect(r.unhandled.bullets.filter(e=>e.reason==='movement-trajectory-required')).toEqual([]);
  expect(r.bulletPoses).toHaveLength(12);
  expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length)).toBe(true);
  expect(r.unhandled.passiveStartup).toEqual([]);
  expect(r.playerReceiveListeners).toHaveLength(1);
  expect(r.playerReceiveListeners[0]).toMatchObject({eventType:4,executionDeferred:true,conditionEvaluationDeferred:true});
  expect(r.effects.layers.filter(e=>e.kind==='native-owner-receive-damage-trigger')).toEqual([]);
},90000);
