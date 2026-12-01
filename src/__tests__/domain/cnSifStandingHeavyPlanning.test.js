import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
const immutable=d=>createImmutableRuntimeSource(d,x=>[x.bundle,x.programs,x.objects,x.formulas,x.bulletGraph,x.sourceTables,x.roster,x.summonSource,
  x.actionPresentations,x.gradeSource,x.runtimeElementDependencies]);
const source=immutable(raw),misa=immutable(misaRaw),hero=raw.roster.characters.find(c=>c.characterId===107001);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
const draft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:107001,skillId,startMs});
async function run({kind='A1',grade=0,followup='H',early=false,high=false,replay=false,switchAt=null,background=false}={}){
  const prefix=kind==='ordinary'?[]:kind==='Q'?[draft('Q',10700113,0)]:[0,340].slice(0,kind==='A1'?1:2)
    .map((t,i)=>({...draft(`A${i+1}`,10700101,t),normalInputMode:'tap'}));
  const start=kind==='ordinary'?0:kind==='Q'?3100:kind==='A1'?(early?40:280):760;
  const actions=[...prefix,draft('H1',10700110,start)];
  if(!early)actions.push(followup==='A'?{...draft('followup',10700101,start+660),normalInputMode:'tap'}:draft('followup',10700110,start+660));
  if(switchAt!=null){actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:107001,targetCharacterId:107002,startMs:switchAt}));
    actions.push(background?{...draft('background-A',10700101,switchAt+100),normalInputMode:'tap'}:
      {...createCnPlanningActionDraft({catalog,id:'foreground-A',characterId:107002,skillId:10700201,startMs:switchAt+100}),normalInputMode:'tap'});}
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,
    ...(high?{characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===107001&&r.rank===12)
      .rankBreakthroughItem.split('|').map(Number)}:{})};
  const options={planning,actions,teamSlots:[{characterId:107001},...(switchAt!=null?[{characterId:107002}]:[])],observationMs:20000,baseline,
    ...(switchAt!=null?{baselinesByCharacter:{107001:baseline,107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,grade:0,initialEnergy:100}}}:{})};
  const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107002?misa:source}),runtime=make();
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});if(background)return preview;
  expect(preview.ok,preview.error).toBe(true);const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  if(replay){const fresh=make(),saved=JSON.parse(JSON.stringify(options)),p=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});
    expect(p.ok,p.error).toBe(true);const r=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(r.ok,r.error).toBe(true);
    expect(r.performance.cacheHit).toBe(false);for(const k of ['actions','deltas','mainSkillLifecycles','actionCompletions','displayFacts','teamSwitches','effects'])expect(r.report[k]).toEqual(full.report[k]);
    writeFileSync('work/cn-team-switch/sif-standing-heavy-high-proof.json',JSON.stringify(full.report,null,2)+'\n');}
  const r=full.report;expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(r)))).not.toBeNull();expect(r.pendingDamageActions).toEqual([]);
  expect(r.unhandled.actionEffects).toEqual([]);expect(r.unhandled.targetEffects).toEqual([]);expect(r.unhandled.interruptCooldownResets).toEqual([]);
  expect(r.passiveStartup.some(p=>p.skillId===hero.skillSystem[5]||p.controlId===hero.skillSystem[5])).toBe(false);
  records.push({kind,grade,followup,early,high,switchAt,sourceSnapshotId:raw.sourceSnapshotId,actions:r.actions,mainSkillLifecycles:r.mainSkillLifecycles,
    deltas:r.deltas,actionCompletions:r.actionCompletions,displayFacts:r.displayFacts,summonedItems:r.summonedItems,teamSwitches:r.teamSwitches,
    playerSwitchExits:r.playerSwitchExits});
  writeFileSync('work/cn-team-switch/sif-standing-heavy-core-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
    scope:'当前公开输入的动作/三值/生命周期投影；精灵默认到位面向，非完整角色验收',records,wholeRosterAccepted:false},null,2)+'\n');
  if(switchAt!=null)writeFileSync('work/cn-team-switch/sif-standing-heavy-switch-proof.json',JSON.stringify(r,null,2)+'\n');
  return r;
}
const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage');
function complete(r,kind){
  const lives=r.mainSkillLifecycles.filter(l=>['H1','followup'].includes(l.actionId));
  expect(lives.map(l=>[l.controlId,l.formIndex])).toEqual([[10700110,kind==='ordinary'?0:4],[10700141,4]]);
  expect(hp(r,'H1')).toHaveLength(2);expect(hp(r,'followup')).toHaveLength(2);expect([...hp(r,'H1'),...hp(r,'followup')].every(h=>h.delta>0)).toBe(true);
  expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length&&['natural-end','complete-follow-through'].includes(c.status))).toBe(true);
}
for(const grade of [0,1,2,3,4,5,6])it(`keeps the A1 standing-heavy chain complete at grade${grade}`,async()=>complete(await run({grade}),'A1'),90000);
for(const kind of ['ordinary','A2','Q'])for(const grade of [0,6])it(`routes ${kind} into the standing-heavy follow-up at grade${grade}`,async()=>complete(await run({kind,grade}),kind),90000);
for(const kind of ['ordinary','A1','A2','Q'])it(`routes the allowed normal key to the actual heavy successor after ${kind}`,async()=>{
  const r=await run({kind,followup:'A'});complete(r,kind);expect(r.actions.find(a=>a.id==='followup').skillId).toBe(10700141);
  expect(hp(r,'followup').map(d=>d.delta)).toEqual([125,125]);
},90000);
it('preserves the genuine A1 lost hit at the first allowed heavy window',async()=>{
  const r=await run({early:true});expect(r.mainSkillLifecycles.find(l=>l.actionId==='H1').formIndex).toBe(4);
  expect(r.actionCompletions.find(c=>c.actionId==='A1')).toMatchObject({status:'damage-interrupted',expectedHitCount:1,observedHitCount:0});
  expect(r.actionCompletions.find(c=>c.actionId==='A1').missingHitKeys).toHaveLength(1);expect(hp(r,'A1')).toEqual([]);expect(hp(r,'H1')).toHaveLength(2);
},90000);
it('replays the maximum-cultivation Q and two-heavy sequence through a fresh Worker',async()=>{
  const r=await run({kind:'Q',grade:6,high:true,replay:true});complete(r,'Q');
},120000);
it('binds both standing heavy players to the actual level-twelve normal parent',()=>{
  const rank=cultivation.tables.talent_rank.find(r=>r.heroId===107001&&r.rank===12);
  const options={planning,teamSlots:[{characterId:107001}],observationMs:20000,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6,
      characterLevel:100,talentRank:12,skillLevel:2,talentRunes:rank.rankBreakthroughItem.split('|').map(Number)},
    actions:[draft('Q',10700113,0),draft('H1',10700110,3100),draft('followup',10700110,3760)]};
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract});
  const packets=adapter.packets.filter(p=>p.damage&&['H1','followup'].includes(p.actionId));
  expect(packets).toHaveLength(4);expect(input.project.actors[0].nativeOwnedSkills.levels[10700101]).toBe(12);
  expect(packets.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===10700101)).toBe(true);
  writeFileSync('work/cn-team-switch/sif-standing-heavy-level-parent-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
    parentSkillId:10700101,parentLevel:12,packets:packets.map(p=>({actionId:p.actionId,hitKey:p.hitKey,identity:p.sourceIdentity})),
    wholeCharacterAccepted:false},null,2)+'\n');
},120000);
it('removes the Elf on the actual switch and admits only the new foreground input',async()=>{
  const r=await run({switchAt:2000});expect(r.teamSwitches.requests.find(s=>s.id==='leave')).toMatchObject({accepted:true});
  const elves=r.summonedItems.filter(i=>i.nativeAgent==='ElfItem'||i.destructionReason==='observed-owner-switch');
  expect(elves.length).toBeGreaterThan(0);expect(elves.every(i=>i.destroyedAtMs===2000&&i.destructionReason==='observed-owner-switch'&&i.lifecycleEvidence.kind==='user-playtest-observation')).toBe(true);
  expect(hp(r,'H1')).toHaveLength(2);expect(hp(r,'followup')).toHaveLength(2);expect(hp(r,'foreground-A').some(d=>d.delta>0)).toBe(true);
  const denied=await run({switchAt:2000,background:true});expect(denied.ok).toBe(false);expect(denied.error).toMatch(/前台|foreground|control/i);
},120000);
