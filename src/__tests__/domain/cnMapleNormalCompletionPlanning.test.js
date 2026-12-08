import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import mapleRaw from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import misaRaw from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
const freeze=d=>createImmutableRuntimeSource(d,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource,s.actionPresentations,s.runtimeElementDependencies]);
const source=freeze(mapleRaw),misa=freeze(misaRaw),planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,records=[];
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:6,firstPassiveStartup:1,initialEnergy:100,characterLevel:100,talentRank:12,skillLevel:2,
 talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===199008&&r.rank===12).rankBreakthroughItem.split('|').map(Number)};
async function run({shift=0,cut=false}={}){
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async c=>c===107002?misa:source});
 let actions=(cut?[[10,0,'H']]:[[10,0,'H'],[12,4000,'E0'],[12,8100,'E1']]).map(([n,startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId:199008,skillId:19900800+n,startMs}));
 if(cut)actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:199008,targetCharacterId:107002,startMs:2120}),
  createCnPlanningActionDraft({catalog,id:'foreground-A',characterId:107002,skillId:10700201,startMs:8000}));
 else{const plan=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{planning,actions,teamSlots:[{characterId:199008}],baseline,
   normalChain:{characterId:199008,startMs:14000,ids:['A1','A2','A3','A4']}}});expect(plan.ok,plan.error).toBe(true);actions.push(...plan.report.normalChainPlan.actions);}
 const options={planning,actions:actions.map(a=>({...a,startMs:a.startMs+shift})),teamSlots:[{characterId:199008},...(cut?[{characterId:107002}]:[])],baseline,observationMs:60000,
  ...(cut?{baselinesByCharacter:{107002:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:0,initialEnergy:100}}}:{})};
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
 const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);const r=full.report;
 expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);
 records.push({shift,cut,options,mainSkillLifecycles:r.mainSkillLifecycles,displayFacts:r.displayFacts,completions:r.actionCompletions,deltas:r.deltas,totals:r.totals,
  sourceDamageEvents:r.effects.sourceDamageEvents,sourceLightHits:r.effects.sourceLightHits,parallel:r.effects.layers.filter(e=>e.kind==='native-passive-skill-start')});
 writeFileSync('work/cn-team-switch/maple-normal-completion-core-proof.json',JSON.stringify({sourceSnapshotId:mapleRaw.sourceSnapshotId,records,wholeRosterAccepted:false},null,2)+'\n');return r;
}
it.each([0,400])('keeps a complete highest Maple normal chain without treating conditional procs as missing program hits, shift%i',async shift=>{
 const r=await run({shift});expect(r.totals).toEqual({enemyHpDamage:26241,enemyToughnessDamage:521,selfEnergyChange:0});
 const actual=r.deltas.filter(d=>d.actionId==='A1'&&d.trackKey==='enemyHpDamage');expect(actual).toHaveLength(17);
 expect(r.actionCompletions.find(c=>c.actionId==='A1')).toMatchObject({status:'complete-follow-through',expectedHitCount:8,observedHitCount:8,missingHitKeys:[],
  totalObservedHitCount:17,contextualObservedHitCount:9,contextualReferenceHitCount:10});
 expect(r.effects.layers.filter(e=>e.kind==='native-passive-skill-start')).toHaveLength(2);
},150000);
it('keeps the real missing two passive body hits as damage interruption after an actual switch',async()=>{
 const r=await run({cut:true}),cast=r.effects.layers.find(e=>e.kind==='native-passive-skill-start'),extra=new Set(r.effects.sourceDamageEvents.filter(e=>e.triggerElementId!=null).map(e=>e.hitKey));
 const body=r.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&!extra.has(d.hitKey)&&d.hitKey.startsWith(cast.id+':frame:'));
 expect(body).toHaveLength(2);expect(cast).toMatchObject({termination:'source-empty-validity-control-change',stoppedAtMs:2120});
 expect(r.actionCompletions.find(c=>c.actionId==='H').status).toBe('damage-interrupted');
 expect(r.deltas.some(d=>d.actionId==='foreground-A'&&d.trackKey==='enemyHpDamage'&&d.delta>0)).toBe(true);
},150000);
