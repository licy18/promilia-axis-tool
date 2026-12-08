import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

it('refreshes the natural Lan E summon hit reference after the final switch without changing the actual damage',async()=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const change=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
 const options={planning,teamSlots:[{characterId:107002},{characterId:101014}],observationMs:70000,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6,maxHp:1000000},actions:[
   change('opening',107002,101014,0),createCnPlanningActionDraft({catalog,id:'first-E',characterId:101014,skillId:10101412,startMs:6000}),
   change('away',101014,107002,15000),change('back',107002,101014,30000),
   createCnPlanningActionDraft({catalog,id:'second-E',characterId:101014,skillId:10101412,startMs:40000}),change('final-away',101014,107002,50000)]};
 const sources=new Map([[107002,misa],[101014,source]]),worker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
 const request={kind:'cn-planning',bossScope:true,options};
 const preview=await worker({...request,resultMode:'timeline'});expect(preview.ok,preview.error).toBe(true);
 const full=await worker({...request,resultMode:'full'});expect(full.ok,full.error).toBe(true);const r=full.report;
 expect(r.totals).toEqual({enemyHpDamage:11117,enemyToughnessDamage:1094,selfEnergyChange:0});
 expect(r.actionCompletions.find(c=>c.actionId==='second-E')).toMatchObject({status:'natural-end',expectedHitCount:66,observedHitCount:66,missingHitKeys:[]});
 expect(r.pendingDamageActions).toEqual([]);
},60000);

it('retains the counterfactual hit reference when the final switch genuinely interrupts the main skill',async()=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const options={planning,teamSlots:[{characterId:101003},{characterId:107002}],observationMs:30000,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:0},actions:[
   createCnPlanningActionDraft({catalog,id:'E',characterId:101003,skillId:10100312,startMs:0}),
   createCnPlanningActionDraft({catalog,id:'H',characterId:101003,skillId:10100310,startMs:3460}),
   createCnPlanningSwitchDraft({catalog,id:'cut-H',actorCharacterId:101003,targetCharacterId:107002,startMs:3700})]};
 const sources=new Map([[101003,han],[107002,misa]]),worker=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
 const request={kind:'cn-planning',bossScope:true,options};
 const preview=await worker({...request,resultMode:'timeline'});expect(preview.ok,preview.error).toBe(true);
 const full=await worker({...request,resultMode:'full'});expect(full.ok,full.error).toBe(true);
 const c=full.report.actionCompletions.find(c=>c.actionId==='H');expect(c.status).toBe('damage-interrupted');expect(c.missingHitKeys.length).toBeGreaterThan(0);
 expect(full.report.mainSkillLifecycles.find(l=>l.actionId==='H')).toMatchObject({stoppedAtMs:3700,termination:'source-player-switch-stop'});
},60000);

it('executes the three actual nested batch slots once and accounts for one removed source born entry',()=>{
  const run=(two,earlyTracking=false)=>{
    const current=structuredClone(source);
    if(earlyTracking)current.bulletGraph.bullets.find(row=>row.bulletId===101014010).branches
      .find(branch=>branch.actions.some(action=>action.actionType===4)).conditions[0].lifeTime=1;
    if(two){
      const parent=current.bulletGraph.bullets.find(row=>row.bulletId===101014010);
      const shooter=parent.branches.flatMap(row=>row.actions).find(action=>action.summon?.bulletShootDataConfigs?.some(row=>row.fields.bulletCount===3))
        .summon.bulletShootDataConfigs.find(row=>row.fields.bulletCount===3).fields;
      shooter.bullets=shooter.bullets.slice(0,2);shooter.bulletCount=2;
    }
    const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
    const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:101014}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100},
      actions:[createCnPlanningActionDraft({catalog,id:'H',characterId:101014,skillId:10101410,startMs:0})]},current));
    return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  };
  const actual=run(false),two=run(true),births=actual.bulletEmissions.filter(row=>row.bulletId===101014033);
  expect(births.map(row=>[row.bornIndex,row.requestTimeMs])).toEqual([[0,580],[1,580],[2,580]]);
  expect(actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.timeMs===1140).map(row=>row.delta)).toEqual([34,34,34]);
  expect(actual.totals.enemyHpDamage-two.totals.enemyHpDamage).toBe(34);
  expect(actual.totals.enemyToughnessDamage-two.totals.enemyToughnessDamage).toBe(11);
  expect(actual.totals.selfEnergyChange).toBe(two.totals.selfEnergyChange);
  expect(actual.bulletShooters.every(row=>row.complete)).toBe(true);
  expect(actual.pendingDamageActions).toEqual([]);expect(actual.wholeCharacterAccepted).toBe(false);
  const poses=actual.bulletPoses.filter(row=>row.bulletId===101014033);
  writeFileSync('work/cn-team-switch/lan-child-nested-diagnostic.json',JSON.stringify({poses:actual.bulletPoses,
    spawns:actual.bulletSpawns.map(s=>({id:s.id,bulletId:s.bulletId,parent:s.parentBulletInstanceId,parentShootFrame:s.parentShootFrame,
      timeMs:s.requestTimeMs,bornIndex:s.bornIndex})),unhandled:actual.unhandled.bullets},null,2)+'\n');
  expect(poses).toHaveLength(3);expect(poses.every(row=>row.emitterOwner.kind==='bullet')).toBe(true);
  expect(poses.every(row=>row.emitterOwner.timeMs===580&&row.emitterOwner.position.z!==row.emitterOwner.transformPosition.z)).toBe(true);
  expect(actual.unhandled.bullets.filter(row=>row.reason==='movement-trajectory-required')).toEqual([]);
  const poseIds=new Set(poses.map(p=>p.bulletInstanceId)),moves=actual.bulletMovementChanges.filter(m=>poseIds.has(m.bulletInstanceId));
  expect(moves).toHaveLength(3);expect(moves.every(m=>m.timeMs===900&&m.bulletTargetType===0&&m.speedAtChange.value===12&&
    m.trajectoryPending===false&&m.referenceState.trackMode==='dynamic-target'&&m.referenceState.currentMoveLifeTimeSeconds===0)).toBe(true);
  const tracked=run(false,true);
  expect(tracked.bulletPoses.filter(row=>row.bulletId===101014033)).toEqual([]);
  expect(tracked.unhandled.bullets.filter(row=>row.reason==='movement-trajectory-required')).toHaveLength(3);
},30000);

it.each([0,6])('keeps the inherited high-panel Lan split damage level and full JSON replay at grade %s',async(grade)=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
    rank=cultivation.tables.talent_rank.find(r=>r.heroId===101014&&r.rank===12),
    baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,
      characterLevel:100,talentRank:12,skillLevel:2,talentRunes:rank.rankBreakthroughItem.split('|').filter(Boolean).map(Number)},
    options={planning,teamSlots:[{characterId:101014}],baseline,observationMs:15000,
      actions:[createCnPlanningActionDraft({catalog,id:'H',characterId:101014,skillId:10101410,startMs:0})]};
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source)),
    result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),
    adapter=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract}),
    packets=adapter.packets.filter(p=>p.damage&&p.sourceIdentity.skillId===10101410);
  expect(packets.length).toBeGreaterThanOrEqual(3);
  expect(packets.every(p=>p.sourceIdentity.skillLevel===12&&p.sourceIdentity.levelSourceSkillId===10101401)).toBe(true);
  const immutable=createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource]);
  const make=()=>createCnPlanningWorkerRuntime({loadTemplate:async()=>template,loadCharacterSource:async()=>immutable}),first=make();
  expect((await first({kind:'cn-planning',resultMode:'timeline',bossScope:true,options})).ok).toBe(true);
  const full=await first({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  const fresh=make(),saved=JSON.parse(JSON.stringify(options));
  expect((await fresh({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:saved})).ok).toBe(true);
  const replay=await fresh({kind:'cn-planning',resultMode:'full',bossScope:true,options:saved});expect(replay.ok,replay.error).toBe(true);
  expect(replay.report).toEqual(full.report);
},60000);
