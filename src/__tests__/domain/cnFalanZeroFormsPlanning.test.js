import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_111001.json';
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
const immutable=d=>createImmutableRuntimeSource(d,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource,s.actionPresentations,s.runtimeElementDependencies]);
const source=immutable(raw),misa=immutable(misaRaw),planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
const draft=(id,n,t)=>({...createCnPlanningActionDraft({catalog,id,characterId:111001,skillId:11100100+n,startMs:t}),...(n===1?{normalInputMode:'tap'}:{})});
async function run({auto=false,expiry=false,follow=false,leave=false,p1=true,high=false}={}){
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:p1?1:0,initialEnergy:100,
  ...(high?{characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===111001&&r.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})};
 const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107002?misa:source}),runtime=make();
 let actions=[draft('E',12,0)],plan=null;
 if(auto){
  const p=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{planning,actions,teamSlots:[{characterId:111001}],baseline,
   normalChain:{characterId:111001,startMs:1880,ids:Array.from({length:14},(_,i)=>`A${i+1}`)}}});expect(p.ok,p.error).toBe(true);plan=p.report.normalChainPlan;
  expect(plan.actions.map(a=>a.startMs)).toEqual([1880,2740,4380]);actions.push(...plan.actions);
 }else if(expiry)actions.push(draft('after-expiry',1,4000));
 else actions.push(...[1880,2840,4520].map((t,i)=>draft(`A${i+1}`,1,t)));
 if(follow)actions.push(draft('restored-A',1,8000));
 if(leave)actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:111001,targetCharacterId:107002,startMs:4700}),
  createCnPlanningActionDraft({catalog,id:'foreground-A',characterId:107002,skillId:10700201,startMs:8000}));
 const options={planning,actions,teamSlots:[{characterId:111001},...(leave?[{characterId:107002}]:[])],observationMs:30000,baseline,
  ...(leave?{baselinesByCharacter:{107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100,grade:0}}}:{})};
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const result=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(result.ok,result.error).toBe(true);const r=result.report;
 expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
 expect(r.passiveStartup.some(p=>p.skillId===raw.roster.characters[0].skillSystem[5])).toBe(false);expect(r.wholeCharacterAccepted).toBe(false);
 if(high){
  const fresh=make(),saved=JSON.parse(JSON.stringify(options));
  const p=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(p.ok,p.error).toBe(true);
  const next=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(next.ok,next.error).toBe(true);expect(next.report).toEqual(r);
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source)),core=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const adapter=createCnCombatTimelineAdapter({scenario:core.compilation.scenario,contract:input.cnCombatContract}),packets=adapter.packets.filter(p=>p.damage&&p.sourceIdentity.skillId===11100105);
  writeFileSync(`work/cn-team-switch/falan-zero-forms-level-${auto?'auto':'manual'}-diagnostic.json`,JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
   packets:packets.map(p=>({id:p.hitKey,identity:p.sourceIdentity,damage:p.damage}))},null,2)+'\n');
  const markSource=raw.objects.find(o=>o.data.fields.elementConfigId===796),marks=packets.filter(p=>p.sourceIdentity.asset===markSource.source.assetPath),direct=packets.filter(p=>!marks.includes(p));
  expect(packets).toHaveLength(21);expect(direct).toHaveLength(20);expect(marks).toHaveLength(1);
  expect(direct.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===11100101)).toBe(true);
  expect(marks[0].sourceIdentity).not.toHaveProperty('skillLevel');expect(marks[0].sourceIdentity).not.toHaveProperty('levelSourceSkillId');
  expect(marks[0].damage).toMatchObject({mode:'overlimit',attackRatioBasisPoints:markSource.data.fields.functionParams[0],attackerLevel:100});
  writeFileSync(`work/cn-team-switch/falan-zero-high-${auto?'auto':'manual'}-proof.json`,JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,directPackets:20,windMarkPackets:1,packets:packets.map(p=>({id:p.hitKey,identity:p.sourceIdentity,...(marks.includes(p)?{damage:p.damage}:{})})),
   mainSkillLifecycles:r.mainSkillLifecycles,totals:r.totals,wholeCharacterAccepted:false},null,2)+'\n');
 }
 records.push({auto,expiry,follow,leave,p1,high,plan,mainSkillLifecycles:r.mainSkillLifecycles,completions:r.actionCompletions,deltas:r.deltas,totals:r.totals,indices:r.effects.skillIndices});
 writeFileSync('work/cn-team-switch/falan-zero-forms-core-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,records,wholeRosterAccepted:false},null,2)+'\n');return r;
}
const check=r=>{expect(r.mainSkillLifecycles.filter(l=>l.controlId===11100105).map(l=>l.formIndex)).toEqual([3,4,5]);
 expect(['A1','A2','A3'].map(id=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').length)).toEqual([5,11,5]);
 expect(r.actionCompletions.every(c=>c.missingHitKeys.length===0&&['natural-end','complete-follow-through'].includes(c.status))).toBe(true);};
it('executes all zero-grade forms from public inputs at observed complete-hit bridge times',async()=>{const r=await run();check(r);expect(r.mainSkillLifecycles.at(-1).stoppedAtMs).toBe(7060);},90000);
it('plans the complete three-input chain with one command and preserves bullet tails on natural links',async()=>{const r=await run({auto:true,follow:true});check(r);
 expect(r.mainSkillLifecycles.find(l=>l.actionId==='restored-A')).toMatchObject({controlId:11100101,formIndex:0});
 expect(r.mainSkillLifecycles.find(l=>l.actionId==='A3').stoppedAtMs).toBe(6920);
 expect(r.deltas.some(d=>d.actionId==='A1'&&d.trackKey==='enemyHpDamage'&&d.timeMs>2740)).toBe(true);
 expect(r.deltas.some(d=>d.actionId==='A2'&&d.trackKey==='enemyHpDamage'&&d.timeMs>4380)).toBe(true);
},90000);
it('restores the original public normal after the finite zero-grade replacement expires',async()=>{const r=await run({expiry:true});expect(r.mainSkillLifecycles.find(l=>l.actionId==='after-expiry')).toMatchObject({controlId:11100101,formIndex:0});},90000);
it('keeps the source E replacement when P1 startup is disabled',async()=>{check(await run({p1:false}));},90000);
it('retains the actual CanSwap main skill after leaving foreground and all five damage packets',async()=>{const r=await run({leave:true});check(r);
 expect(r.mainSkillLifecycles.find(l=>l.actionId==='A3')).toMatchObject({startedAtMs:4520,stoppedAtMs:6000,termination:'source-player-switch-stop'});
 expect(r.playerSwitchExits.exits.find(e=>e.actorId==='actor-111001')).toMatchObject({timeMs:4700,canSwapAtSwitch:true,waitEndedAtMs:5540,leftAtMs:6000,entityLeft:true});
 expect(r.deltas.filter(d=>d.actionId==='A3'&&d.trackKey==='enemyHpDamage'&&d.timeMs>4700)).toHaveLength(5);
 expect(r.deltas.some(d=>d.actionId==='foreground-A'&&d.trackKey==='enemyHpDamage'&&d.delta>0)).toBe(true);
},120000);
it.each([false,true])('inherits normal level12 for direct form packets and keeps the source wind-mark formula on fresh replay, auto%s',async auto=>{check(await run({auto,high:true}));},180000);
