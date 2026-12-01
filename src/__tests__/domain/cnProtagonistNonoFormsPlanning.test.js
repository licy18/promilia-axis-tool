import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
const immutable=d=>createImmutableRuntimeSource(d,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource,s.actionPresentations,s.runtimeElementDependencies]);
const raws=new Map([199001,199002,199003,107002].map(c=>[c,JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${c}.json`,'utf8'))]));
const sources=new Map([...raws].map(([c,r])=>[c,immutable(r)])),planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
// Current snapshot witnesses from observed public-input windows; never used by production.
const times={199001:{normal:[0,340,1040,1900,2700],e:920,h4:2600,h5:3420,afterH:3760},199002:{normal:[0,340,1000,1840,2600],e:940,h4:2500,h5:3160,afterH:3660}};
const draft=(c,id,n,t,hold)=>({...createCnPlanningActionDraft({catalog,id,characterId:c,skillId:c*100+n,startMs:t,chargeDurationMs:hold}),...(n===1?{normalInputMode:'tap'}:{})});
function inputs({c,kind,hold=null,leave=false}){
 if(c!==199003){const t=times[c];
  if(kind==='e')return[draft(c,'E',12,0),draft(c,'A-follow',1,t.e),draft(c,'base-A',1,8000)];
  const count=kind==='h5'?5:4,actions=t.normal.slice(0,count).map((t,i)=>draft(c,`A${i+1}`,1,t));
  actions.push(draft(c,'H-follow',10,kind==='h5'?t.h5:t.h4));if(!leave&&kind==='h4')actions.push(draft(c,'A-follow',1,t.afterH));return actions;
 }
 if(kind==='h')return[draft(c,'H',10,0,hold),...(!leave?[draft(c,'base-A',1,9000)]:[])];
 return[draft(c,'prefix',kind==='e'?12:13,0),draft(c,'A-follow',1,kind==='e'?2360:3460),draft(c,'base-A',1,10000)];
}
async function run(args){
 const {c,kind,grade=0,high=false,leave=false}=args,actions=inputs(args),baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,
  ...(high?{characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===c&&r.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})};
 if(leave)actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:c,targetCharacterId:107002,startMs:c===199003?1000:times[c].h4+200}),draft(107002,'foreground-A',1,8000));
 const options={planning,actions,observationMs:30000,teamSlots:[{characterId:c},...(leave?[{characterId:107002}]:[])],baseline,
  ...(leave?{baselinesByCharacter:{107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100,grade:0}}}:{})};
 const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)}),runtime=make();
 const p=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(p.ok,p.error).toBe(true);
 const f=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(f.ok,f.error).toBe(true);const r=f.report;
 expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);expect(r.unhandled.targetEffects).toEqual([]);
 expect(r.passiveStartup.some(p=>p.skillId===raws.get(c).roster.characters[0].skillSystem[5])).toBe(false);expect(r.wholeCharacterAccepted).toBe(false);
 if(high){
  const fresh=make(),saved=JSON.parse(JSON.stringify(options));const preview=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(preview.ok,preview.error).toBe(true);
  const next=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(next.ok,next.error).toBe(true);expect(next.report).toEqual(r);
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,sources.get(c))),sim=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),adapter=createCnCombatTimelineAdapter({scenario:sim.compilation.scenario,contract:input.cnCombatContract});
  const normalSkills=new Set([1,2,3,4,5,10,41,42,43].map(n=>c*100+n)),packets=adapter.packets.filter(p=>p.damage&&normalSkills.has(p.sourceIdentity.skillId)),bound=packets.filter(p=>Number.isSafeInteger(p.sourceIdentity.skillLevel)),marks=packets.filter(p=>!bound.includes(p));
  const evidence={sourceSnapshotId:catalog.sourceSnapshotId,args,boundCount:bound.length,markCount:marks.length,packets:packets.map(p=>({id:p.hitKey,identity:p.sourceIdentity,...(marks.includes(p)?{damage:p.damage}:{})})),mainSkillLifecycles:r.mainSkillLifecycles,totals:r.totals,wholeCharacterAccepted:false};
  writeFileSync(`work/cn-team-switch/protagonist-nono-high-${c}-${kind}-diagnostic.json`,JSON.stringify(evidence,null,2)+'\n');
  expect(bound.length).toBeGreaterThan(0);expect(bound.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===c*100+1)).toBe(true);
  expect(marks.every(p=>p.damage.mode==='overlimit')).toBe(true);
  writeFileSync(`work/cn-team-switch/protagonist-nono-high-${c}-${kind}-proof.json`,JSON.stringify(evidence,null,2)+'\n');
 }
 records.push({...args,mainSkillLifecycles:r.mainSkillLifecycles,charging:r.chargingInputs,completions:r.actionCompletions,deltas:r.deltas,totals:r.totals,exits:r.playerSwitchExits});
 writeFileSync('work/cn-team-switch/protagonist-nono-forms-core-proof.json',JSON.stringify({sourceSnapshotId:catalog.sourceSnapshotId,records,wholeRosterAccepted:false},null,2)+'\n');return r;
}
const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage');
const complete=r=>expect(r.actionCompletions.every(c=>c.missingHitKeys?.length===0&&['natural-end','complete-follow-through'].includes(c.status))).toBe(true);
for(const c of [199001,199002])for(const grade of [0,6]){
 it(`routes protagonist ${c} E into source normal form1 grade${grade} and restores the base input`,async()=>{const r=await run({c,kind:'e',grade});complete(r);
  expect(r.mainSkillLifecycles.find(l=>l.actionId==='A-follow')).toMatchObject({controlId:c*100+1,formIndex:1});expect(hp(r,'A-follow')).toHaveLength(1);
  expect(r.mainSkillLifecycles.find(l=>l.actionId==='base-A')).toMatchObject({controlId:c*100+1,formIndex:0});
 },90000);
 it(`routes protagonist ${c} A4 into heavy1 then normal1 grade${grade} with all hits`,async()=>{const r=await run({c,kind:'h4',grade});complete(r);
  expect(r.mainSkillLifecycles.find(l=>l.actionId==='H-follow')).toMatchObject({controlId:c*100+10,formIndex:1});expect(hp(r,'H-follow')).toHaveLength(9);
  expect(r.mainSkillLifecycles.find(l=>l.actionId==='A-follow')).toMatchObject({controlId:c*100+1,formIndex:1});expect(hp(r,'A-follow')).toHaveLength(1);
 },90000);
}
it.each([199001,199002])('routes protagonist %i A5 into heavy1 with the original five normal hits intact',async c=>{const r=await run({c,kind:'h5'});complete(r);expect(hp(r,'A5')).toHaveLength(5);expect(hp(r,'H-follow')).toHaveLength(9);expect(r.mainSkillLifecycles.at(-1).formIndex).toBe(1);},90000);
for(const grade of [0,6])for(const [hold,target,hits]of [[0,19900341,4],[900,19900342,5],[1600,19900343,5]])it(`releases Nono H hold${hold} grade${grade} into the real source stage`,async()=>{
 const r=await run({c:199003,kind:'h',grade,hold});complete(r);const actual=r.mainSkillLifecycles.find(l=>l.controlId===target);expect(actual).toBeDefined();expect(hp(r,actual.actionId)).toHaveLength(hits);
 expect(r.chargingInputs.find(i=>i.actionId==='H')).toMatchObject({status:'source-release-resolved',timeMs:hold||20,targetSkillId:target,targetSkillIndex:0});
 expect(r.mainSkillLifecycles.find(l=>l.actionId==='base-A')).toMatchObject({controlId:19900301,formIndex:0});
},90000);
for(const grade of [0,6])for(const kind of ['e','q'])it(`routes Nono ${kind} ordinary key into heavy43 form1 grade${grade}`,async()=>{const r=await run({c:199003,kind,grade});complete(r);expect(r.mainSkillLifecycles.find(l=>l.actionId==='A-follow')).toMatchObject({controlId:19900343,formIndex:1});expect(hp(r,'A-follow').length).toBeGreaterThanOrEqual(5);},90000);
it('defaults Nono H to the first actual final-stage release without requiring a manual hold',async()=>{const r=await run({c:199003,kind:'h'});complete(r);expect(r.chargingInputs[0]).toMatchObject({mode:'automatic-source-final-stage',timeMs:1280,targetSkillId:19900343});},90000);
it.each([199001,199002])('retains real damage loss when protagonist %i heavy1 is cut by switching before its first hit',async c=>{const r=await run({c,kind:'h4',leave:true});expect(r.actionCompletions.find(c=>c.actionId==='H-follow')).toMatchObject({status:'damage-interrupted'});expect(hp(r,'H-follow')).toHaveLength(0);expect(hp(r,'foreground-A').length).toBeGreaterThan(0);expect(r.playerSwitchExits.exits[0].canSwapAtSwitch).toBe(false);},120000);
it('cancels Nono pending heavy release on a real switch without spawning a background shot',async()=>{const r=await run({c:199003,kind:'h',hold:1600,leave:true});expect(r.chargingInputs[0].status).toBe('cancelled-before-release');expect(r.mainSkillLifecycles.some(l=>[19900341,19900342,19900343].includes(l.controlId))).toBe(false);expect(hp(r,'foreground-A').length).toBeGreaterThan(0);},120000);
it.each([199001,199002])('keeps protagonist %i highest heavy and followup at actual normal level12 on fresh JSON replay',async c=>{complete(await run({c,kind:'h4',grade:6,high:true}));},180000);
it.each([['h',900],['e',null]])('keeps Nono highest %s normal parent and mark formulas on fresh JSON replay',async(kind,hold)=>{complete(await run({c:199003,kind,hold,grade:6,high:true}));},180000);
