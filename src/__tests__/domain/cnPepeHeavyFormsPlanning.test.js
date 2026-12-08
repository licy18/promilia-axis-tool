import {it,expect} from 'vitest';import {writeFileSync} from 'node:fs';
import raw from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {projectCnPlanningTimeline} from '../../domain/cnPlanningTimeline';
const immutable=d=>createImmutableRuntimeSource(d,x=>[x.bundle,x.programs,x.objects,x.formulas,x.bulletGraph,x.sourceTables,x.roster,x.summonSource,x.gradeSource,x.actionPresentations,x.runtimeElementDependencies]);
const source=immutable(raw),misa=immutable(misaRaw),planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
const draft=(id,skillId,startMs,chargeDurationMs)=>({...createCnPlanningActionDraft({catalog,id,characterId:101008,skillId,startMs}),
 ...(chargeDurationMs!==undefined?{chargeDurationMs}:{}),...(skillId===10100801?{normalInputMode:'tap'}:{})});
async function run({grade=0,stage=3,duration=600,ordinary=false,high=false,follow=false,cancel=false,replay=false,interrupt=false,
 firstPassiveStartup=1,targetDefense=0}={}){
 const times=[6080,7320,8560,10440];
 const actions=ordinary?[draft('ordinary-H',10100810,0),...(interrupt?[draft('E-cut',10100812,20)]:[])]:
  [draft('E',10100812,0),...times.slice(0,stage+1).map((t,i)=>draft(`H${i}`,10100810,t,i===stage?duration:600))];
 if(follow)actions.push(draft('restored-A',10100801,17000));
 if(cancel){actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:101008,targetCharacterId:107002,startMs:10640}),
  {...createCnPlanningActionDraft({catalog,id:'foreground-A',characterId:107002,skillId:10700201,startMs:14640}),normalInputMode:'tap'});}
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup,initialEnergy:100,grade,targetDefense,
  ...(high?{characterLevel:100,talentRank:12,skillLevel:2,talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===101008&&r.rank===12).rankBreakthroughItem.split('|').map(Number)}:{})};
 const options={planning,teamSlots:[{characterId:101008},...(cancel?[{characterId:107002}]:[])],observationMs:30000,actions,baseline,
  ...(cancel?{baselinesByCharacter:{107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100,grade:0}}}:{})};
 const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===107002?misa:source}),runtime=make();
 const p=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(p.ok,p.error).toBe(true);
 const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);const r=full.report;
 expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(r)))).not.toBeNull();expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
 expect(r.passiveStartup.some(p=>p.skillId===raw.roster.characters[0].skillSystem[5]||p.controlId===raw.roster.characters[0].skillSystem[5])).toBe(false);
 if(replay){const fresh=make(),saved=JSON.parse(JSON.stringify(options)),preview=await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved});expect(preview.ok,preview.error).toBe(true);
  const next=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(next.ok,next.error).toBe(true);expect(next.report).toEqual(r);}
 records.push({grade,stage,duration,ordinary,high,follow,cancel,interrupt,sourceSnapshotId:raw.sourceSnapshotId,mainSkillLifecycles:r.mainSkillLifecycles,
  groups:r.triggeredSkillGroups,charging:r.chargingInputs,completions:r.actionCompletions,deltas:r.deltas,totals:r.totals,indices:r.effects.skillIndices});
 writeFileSync('work/cn-team-switch/pepe-heavy-forms-core-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,records,wholeRosterAccepted:false},null,2)+'\n');
 if(high){const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source)),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  const adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract});
  const packets=adapter.packets.filter(p=>p.damage&&(ordinary?p.actionId==='ordinary-H':p.sourceIdentity.skillId===10100843));
  writeFileSync(`work/cn-team-switch/pepe-heavy-forms-level-${ordinary?'ordinary':'mode'}-diagnostic.json`,JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
    packets:packets.map(p=>({actionId:p.actionId,id:p.hitKey,level:p.sourceIdentity.skillLevel,levelSourceSkillId:p.sourceIdentity.levelSourceSkillId,skillId:p.sourceIdentity.skillId}))},null,2)+'\n');
  expect(packets.length).toBeGreaterThan(0);expect(packets.every(p=>p.sourceIdentity.skillLevel===(ordinary?12:1)&&p.sourceIdentity.levelSourceSkillId===(ordinary?10100801:null))).toBe(true);
  writeFileSync(`work/cn-team-switch/pepe-heavy-forms-high-${ordinary?'ordinary':'mode'}-proof.json`,JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
   parentSkillId:ordinary?10100801:null,level:ordinary?12:1,packets:packets.map(p=>({actionId:p.actionId,id:p.hitKey,identity:p.sourceIdentity})),totals:r.totals},null,2)+'\n');}
 return r;
}
it.each([0,6])('executes ordinary heavy form0 at grade%i',async grade=>{
 const r=await run({grade,ordinary:true});expect(r.mainSkillLifecycles).toMatchObject([{controlId:10100810,formIndex:0,stoppedAtMs:3560}]);
 expect(r.deltas.filter(d=>d.trackKey==='enemyHpDamage')).toHaveLength(4);
},90000);
it.each([0,6])('completes all four public charged shots at grade%i',async grade=>{
 const r=await run({grade}),shots=r.mainSkillLifecycles.filter(l=>l.controlId===10100843);expect(shots.map(l=>l.formIndex)).toEqual([0,1,2,3]);
 expect(shots.map(l=>r.deltas.filter(d=>d.actionId===l.actionId&&d.trackKey==='enemyHpDamage').length)).toEqual([2,2,5,9]);
 expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length&&['natural-end','complete-follow-through'].includes(c.status))).toBe(true);
 expect(shots.at(-1).stoppedAtMs).toBe(16880);
 const actions=[draft('E',10100812,0),...[6080,7320,8560,10440].map((t,i)=>draft(`H${i}`,10100810,t,600))];
 const timeline=projectCnPlanningTimeline({planning,actions,report:r,current:true}).filter(a=>a.id.startsWith('H'));
 expect(timeline.map(a=>a.durationMs)).toEqual([1240,1240,1880,6440]);
},120000);
for(const stage of [1,2,3])for(const duration of [0,200])it(`returns the actual normal${stage+1} on early release in charged stage${stage} hold${duration}`,async()=>{
 const r=await run({stage,duration});expect(r.chargingInputs.find(c=>c.actionId===`H${stage}`)).toMatchObject({status:'source-release-resolved',targetSkillId:10100801+stage});
 expect(r.mainSkillLifecycles.filter(l=>l.controlId===10100843).map(l=>l.formIndex)).toEqual(Array.from({length:stage},(_,i)=>i));
 expect(r.actionCompletions.every(c=>!c.missingHitKeys?.length)).toBe(true);
},120000);
it('restores the original normal after mode expiry waits for the fourth shot to finish',async()=>{
 const r=await run({follow:true});expect(r.mainSkillLifecycles.find(l=>l.actionId==='restored-A')).toMatchObject({controlId:10100801,formIndex:0});
 expect(r.effects.layers.find(l=>l.kind==='native-owner-event-trigger'&&l.elementId===101008194&&l.eventElementId===101008038)).toMatchObject({timeMs:15000,passed:false,targetInSkill:true});
},120000);
it('applies first-passive penetration from the four executed shots to later damage against armor',async()=>{
 const on=await run({targetDefense:1000,follow:true}),off=await run({targetDefense:1000,follow:true,firstPassiveStartup:0});
 const property=r=>r.effects.layers.filter(e=>e.kind==='native-property-layer-injection'&&e.elementId===101008172&&e.applied);
 const layers=property(on);expect(layers.length).toBeGreaterThanOrEqual(3);expect(property(off)).toEqual([]);
 expect(layers.every(e=>e.attributeId===29&&e.valueRaw===400&&e.actorId==='actor-101008')).toBe(true);
 const hp=(r,id)=>r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&(!id||d.actionId===id));
 expect(hp(on).filter(d=>d.timeMs<layers[0].timeMs)).toEqual(hp(off).filter(d=>d.timeMs<layers[0].timeMs));
 const hitSum=r=>hp(r,'restored-A').reduce((sum,d)=>sum+d.delta,0);
 expect(hitSum(on)).toBeGreaterThan(hitSum(off));
 expect(on.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(off.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
 writeFileSync('work/cn-team-switch/pepe-p1-armor-causal-proof.json',JSON.stringify({sourceSnapshotId:raw.sourceSnapshotId,
  targetDefense:1000,layers,actual:hp(on,'restored-A'),withoutP1:hp(off,'restored-A')},null,2)+'\n');
},120000);
it('cancels the fourth pending release on switching while preserving the earlier shot packets',async()=>{
 const r=await run({cancel:true,duration:5000});expect(r.chargingInputs.find(c=>c.actionId==='H3').status).toBe('cancelled-before-release');
 expect(r.mainSkillLifecycles.filter(l=>l.controlId===10100843).map(l=>l.formIndex)).toEqual([0,1,2]);
 expect(r.deltas.some(d=>d.actionId==='foreground-A'&&d.trackKey==='enemyHpDamage'&&d.delta>0)).toBe(true);
},150000);
it('keeps genuine ordinary-heavy damage interruption when E cuts before the hit source',async()=>{
 const r=await run({ordinary:true,interrupt:true});expect(r.actionCompletions.find(c=>c.actionId==='ordinary-H').status).toBe('damage-interrupted');
},90000);
it('uses highest normal parent for ordinary heavy and replays the complete fresh Worker report',async()=>{await run({ordinary:true,grade:6,high:true,replay:true});},150000);
it('keeps special shot fixed source level1 without an invented parent at highest cultivation',async()=>{await run({grade:6,high:true,replay:true});},180000);
