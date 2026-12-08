import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import mapleRaw from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import rubyRaw from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
const immutable=d=>createImmutableRuntimeSource(d,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource,s.actionPresentations,s.runtimeElementDependencies]);
const sources=new Map([[199008,immutable(mapleRaw)],[103002,immutable(rubyRaw)]]),raws=new Map([[199008,mapleRaw],[103002,rubyRaw]]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
async function run({c,grade=0,high=false,p1=true}){
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:p1?1:0,initialEnergy:100,grade,
  ...(high?{characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===c&&r.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})};
 const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)}),runtime=make();
 let actions=[],plan=null;
 if(c===199008)actions=[[10,0,'H'],[12,4000,'E0'],[12,8100,'E1']].map(([n,startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId:c,skillId:c*100+n,startMs}));
 else{const result=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{planning,actions,teamSlots:[{characterId:c}],baseline,
   normalChain:{characterId:c,startMs:0,ids:Array.from({length:23},(_,i)=>`A${i+1}`)}}});expect(result.ok,result.error).toBe(true);plan=result.report.normalChainPlan;actions=plan.actions;}
 const options={planning,actions,teamSlots:[{characterId:c}],observationMs:30000,baseline};
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);const r=full.report;
 expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);expect(r.unhandled.targetEffects).toEqual([]);
 expect(r.passiveStartup.some(p=>p.skillId===raws.get(c).roster.characters[0].skillSystem[5])).toBe(false);expect(r.wholeCharacterAccepted).toBe(false);
 if(high){
  const fresh=make(),saved=JSON.parse(JSON.stringify(options)),p=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(p.ok,p.error).toBe(true);
  const f=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(f.ok,f.error).toBe(true);expect(f.report).toEqual(r);
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,sources.get(c))),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract});
  const packets=adapter.packets.filter(p=>p.damage&&(c===199008?p.actionId==='E1'&&p.sourceIdentity.skillId===19900812:[10300201,10300202,10300203].includes(p.sourceIdentity.skillId))),expectedParent=c===199008?19900812:10300201;
  const direct=packets.filter(p=>Number.isSafeInteger(p.sourceIdentity.skillLevel)),marks=packets.filter(p=>!direct.includes(p));
  const evidence={sourceSnapshotId:catalog.sourceSnapshotId,c,grade,directCount:direct.length,markCount:marks.length,packets:packets.map(p=>({id:p.hitKey,identity:p.sourceIdentity,...(marks.includes(p)?{damage:p.damage}:{})})),mainSkillLifecycles:r.mainSkillLifecycles,totals:r.totals,wholeCharacterAccepted:false};
  writeFileSync(`work/cn-team-switch/maple-ruby-high-${c}-grade${grade}-diagnostic.json`,JSON.stringify(evidence,null,2)+'\n');
  expect(direct.length).toBeGreaterThan(0);expect(direct.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===expectedParent)).toBe(true);
  if(c===199008){expect(direct).toHaveLength(7);expect(marks).toHaveLength(1);expect(marks[0].sourceIdentity.asset).toBe('Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_951.asset');expect(marks[0].hitKey).toContain(':light-held:');expect(marks[0].sourceIdentity).not.toHaveProperty('skillLevel');}
  else expect(marks).toEqual([]);
  writeFileSync(`work/cn-team-switch/maple-ruby-high-${c}-grade${grade}-proof.json`,JSON.stringify(evidence,null,2)+'\n');
 }
 const casts=r.effects.layers.filter(e=>e.kind==='native-passive-skill-start'),extra=new Set(r.effects.sourceDamageEvents.filter(e=>e.triggerElementId!=null).map(e=>e.hitKey));
 const parallel=casts.map(cast=>({cast,hits:r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&!extra.has(d.hitKey)&&d.hitKey.startsWith(cast.id+':frame:'))}));
 records.push({c,grade,high,p1,plan,mainSkillLifecycles:r.mainSkillLifecycles,completions:r.actionCompletions,parallel,indices:r.effects.skillIndices,deltas:r.deltas,totals:r.totals});
 writeFileSync('work/cn-team-switch/maple-ruby-closure-core-proof.json',JSON.stringify({sourceSnapshotId:catalog.sourceSnapshotId,records,wholeRosterAccepted:false},null,2)+'\n');return {r,parallel,plan};
}
function checkMaple({r,parallel},grade){
 expect(r.mainSkillLifecycles.map(l=>[l.controlId,l.formIndex])).toEqual([[19900810,0],[19900812,0],[19900812,1]]);
 expect(r.effects.skillIndices.some(i=>i.skillId===19900812&&i.index===0&&i.operation==='remove-source'&&i.timeMs===8100)).toBe(true);
 expect(r.actionCompletions.every(c=>c.missingHitKeys.length===0&&['natural-end','complete-follow-through'].includes(c.status))).toBe(true);
 if(grade<2)expect(parallel).toEqual([]);else{
  expect(parallel).toHaveLength(1);expect(parallel[0].cast).toMatchObject({skillId:19900842,skillLevel:1,timeMs:800,finalFrame:82,stoppedAtMs:2520,mainSkillInterrupted:false});
  expect(parallel[0].hits.map(d=>d.timeMs)).toEqual([2080,2120,2180,2220]);expect(parallel[0].hits.every(d=>d.delta>0)).toBe(true);
  expect(r.mainSkillLifecycles.some(l=>l.controlId===19900842)).toBe(false);
 }
}
function checkRuby({r,plan}){
 expect(plan.actions.map(a=>a.startMs)).toEqual([0,260,660]);expect(r.mainSkillLifecycles.map(l=>[l.controlId,l.formIndex])).toEqual([[10300201,0],[10300202,0],[10300203,0]]);
 expect(r.mainSkillLifecycles.at(-1).stoppedAtMs).toBe(4980);
 expect(['A1','A2','A3'].map(id=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').length)).toEqual([1,1,2]);
 expect(r.actionCompletions.every(c=>c.missingHitKeys.length===0&&['natural-end','complete-follow-through'].includes(c.status))).toBe(true);
}
it.each([0,1,2,6])('keeps current Maple public E0/E1 and separate logic-six output at grade%i',async grade=>{checkMaple(await run({c:199008,grade}),grade);},120000);
it('uses highest E12 for the direct E1 while retaining independent passive level1 and full fresh JSON',async()=>{checkMaple(await run({c:199008,grade:6,high:true}),6);},180000);
it.each([0,6])('plans all three ordinary Ruby forms without E or Q at grade%i',async grade=>{checkRuby(await run({c:103002,grade}));},120000);
it('keeps the complete plain Ruby chain with P1 startup disabled',async()=>{checkRuby(await run({c:103002,p1:false}));},120000);
it.each([0,6])('inherits actual normal12 for plain Ruby and replays the complete fresh report at grade%i',async grade=>{checkRuby(await run({c:103002,grade,high:true}));},180000);
