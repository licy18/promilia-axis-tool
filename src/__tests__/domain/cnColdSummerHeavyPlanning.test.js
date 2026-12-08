import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import coldRaw from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import summerRaw from '../../data/generated/cn-character-sources/cnCharacterSource_109002.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {projectCnPlanningTimeline} from '../../domain/cnPlanningTimeline';
const immutable=d=>createImmutableRuntimeSource(d,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource,s.actionPresentations,s.runtimeElementDependencies]);
const sources=new Map([coldRaw,summerRaw,misaRaw].map(s=>[s.bundle.hero.id,immutable(s)]));
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
const draft=(c,id,n,t,chargeDurationMs)=>createCnPlanningActionDraft({catalog,id,characterId:c,skillId:c*100+n,startMs:t,chargeDurationMs});
function optionsFor({c,grade=0,hold=null,high=false,leave=null}){
 const actions=c===101003?[draft(c,'E',12,0),draft(c,'H',10,2000),draft(c,'A-follow',1,3060)]:[draft(c,'H',10,0,hold)];
 if(leave!=null)actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:c,targetCharacterId:107002,startMs:leave}),draft(107002,'foreground-A',1,8000));
 return {planning,teamSlots:[{characterId:c},...(leave==null?[]:[{characterId:107002}])],actions,observationMs:30000,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,
   ...(high?{characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===c&&r.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})},
  ...(leave==null?{}:{baselinesByCharacter:{107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100,grade:0}}})};
}
async function run(args){
 const options=optionsFor(args),make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)}),runtime=make();
 const p=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(p.ok,p.error).toBe(true);
 const f=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(f.ok,f.error).toBe(true);const r=f.report;
 expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
 const secondPassive=sources.get(args.c).roster.characters[0].skillSystem[5];
 expect(r.passiveStartup.some(x=>x.skillId===secondPassive)).toBe(false);expect(r.wholeCharacterAccepted).toBe(false);
 if(args.high){
  const fresh=make(),restored=JSON.parse(JSON.stringify(options));
  const cold=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:restored});expect(cold.ok,cold.error).toBe(true);
  const warmOnly=Object.keys(r).filter(k=>!Object.hasOwn(cold.report,k)),coldOnly=Object.keys(cold.report).filter(k=>!Object.hasOwn(r,k));
  writeFileSync(`work/cn-team-switch/cold-summer-heavy-fresh-${args.c}-diagnostic.json`,JSON.stringify({sourceSnapshotId:catalog.sourceSnapshotId,
   warmOnly,coldOnly,scope:'未预览的直接full与实际页面先预览再full差异；共享字段下方逐项严格比较'},null,2)+'\n');
  expect(coldOnly).toEqual([]);for(const [key,value]of Object.entries(cold.report))expect(value,key).toEqual(r[key]);
  const restoredPreview=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:restored});expect(restoredPreview.ok,restoredPreview.error).toBe(true);
  const next=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:restored});expect(next.ok,next.error).toBe(true);expect(next.report).toEqual(r);
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,sources.get(args.c))),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract});
  const packets=adapter.packets.filter(p=>p.damage&&p.sourceIdentity.skillId===args.c*100+41);
  expect(packets.length).toBeGreaterThan(0);expect(packets.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===args.c*100+1)).toBe(true);
  writeFileSync(`work/cn-team-switch/cold-summer-heavy-high-${args.c}-proof.json`,JSON.stringify({sourceSnapshotId:catalog.sourceSnapshotId,
   packets:packets.map(p=>({id:p.hitKey,identity:p.sourceIdentity})),totals:r.totals,mainSkillLifecycles:r.mainSkillLifecycles,wholeCharacterAccepted:false},null,2)+'\n');
 }
 records.push({...args,mainSkillLifecycles:r.mainSkillLifecycles,charging:r.chargingInputs,completions:r.actionCompletions,totals:r.totals,deltas:r.deltas});
 writeFileSync('work/cn-team-switch/cold-summer-heavy-core-proof.json',JSON.stringify({sourceSnapshotId:catalog.sourceSnapshotId,records,wholeRosterAccepted:false},null,2)+'\n');
 return {r,options};
}
it.each([0,6])('runs the actual cold public normal bridge into the second heavy at grade%i',async grade=>{
 const {r,options}=await run({c:101003,grade});
 expect(r.mainSkillLifecycles.map(l=>[l.controlId,l.formIndex])).toEqual([[grade?10100343:10100312,0],[10100310,0],[10100341,0]]);
 expect(r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.actionId==='H')).toHaveLength(9);
 expect(r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.actionId==='A-follow')).toHaveLength(11);
 expect(r.summonedItems.map(s=>s.unitId)).toEqual([480124,480125]);
 expect(r.actionCompletions.find(c=>c.actionId==='H')).toMatchObject({status:'complete-follow-through',tailContinues:true,missingHitKeys:[]});
 expect(r.actionCompletions.find(c=>c.actionId==='A-follow')).toMatchObject({status:'natural-end',missingHitKeys:[]});
 const view=projectCnPlanningTimeline({planning,actions:options.actions,report:r,current:true}).find(a=>a.id==='A-follow');
 expect(view).toMatchObject({timelineName:'重击',durationMs:3580});
},90000);
for(const grade of [0,6])for(const hold of [0,600,null,1600])it(`runs summer public H0 release ${hold??'auto'} grade${grade}`,async()=>{
 const {r,options}=await run({c:109002,grade,hold}),automatic=hold==null||hold===1600;
 expect(r.mainSkillLifecycles.map(l=>[l.controlId,l.formIndex])).toEqual([[10900210,0],[10900241,0]]);
 expect(r.deltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(automatic?6:1);
 expect(r.actionCompletions.every(c=>c.status==='natural-end'&&c.missingHitKeys.length===0)).toBe(true);
 expect(r.chargingInputs[0]).toMatchObject(hold==null?{status:'source-hold-body'}:hold===1600?{status:'source-release-ignored',reason:'source-followup-started-before-release'}:{status:'source-release-resolved',timeMs:hold||20,targetSkillId:10900241,targetSkillIndex:0});
 const view=projectCnPlanningTimeline({planning,actions:options.actions,report:r,current:true})[0];
 expect(view.durationMs).toBe(automatic?3520:hold===0?1980:2560);
},90000);
it('retains genuine loss of the second cold bomb on switching before it is emitted',async()=>{
 const {r}=await run({c:101003,leave:3300});
 expect(r.actionCompletions.find(c=>c.actionId==='A-follow')).toMatchObject({status:'damage-interrupted'});
 expect(r.deltas.some(d=>d.actionId==='A-follow'&&d.trackKey==='enemyHpDamage')).toBe(false);
 expect(r.deltas.some(d=>d.actionId==='foreground-A'&&d.trackKey==='enemyHpDamage'&&d.delta>0)).toBe(true);
},90000);
it('preserves the actual summer camera restriction instead of pretending the pending release was cancelled',async()=>{
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
 const result=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:optionsFor({c:109002,hold:600,leave:200})});
 expect(result.ok).toBe(false);expect(result.error).toContain('CN owner switch is blocked by its executed source skill timeline');
},90000);
it.each([101003,109002])('inherits the actual normal level12 at highest cultivation and replays a fresh Worker %i',async c=>{await run({c,grade:6,high:true,hold:600});},180000);
