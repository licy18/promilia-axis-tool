import {it,expect} from 'vitest';
import light from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import {writeFileSync} from 'node:fs';
import kata from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const sources=[xiaoyu,kata].map(raw=>createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]));
it.each([false,true])('settles native Maple Light and real damage with the real friendly Kat shield, Boss value shield %s',bossShield=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
    draft=(id,hero,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:hero,skillId,startMs}),
    baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,maxHp:1000000,
      targetShieldValue:bossShield?1000000:0},
    options={planning,observationMs:60000,initialActorId:'actor-108005',teamSlots:[{characterId:108005},{characterId:199008}],
      baseline,baselinesByCharacter:{199008:{...baseline,targetShieldValue:17}},actions:[
        draft('kat-Q',108005,10800513,0),
        createCnPlanningSwitchDraft({catalog,id:'to-light',actorCharacterId:108005,targetCharacterId:199008,startMs:6000}),
        draft('light-E',199008,19900812,14000),draft('light-H',199008,19900810,19000)]},
    raw=[kata,light].map(data=>createImmutableRuntimeSource(data,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.gradeSource])),
    input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,raw));
  expect((input.cnCombatContract.initialShields??[]).map(shield=>shield.remaining)).toEqual(bossShield?[1000000]:[]);
  let report;
  try{report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));}
  catch(error){writeFileSync(`work/cn-team-switch/friendly-shield-light-before${bossShield?'-value':''}.json`,JSON.stringify({options,error:error.message,
    enemyInitialShields:input.cnCombatContract.initialShields??[],sourceSnapshotId:input.cnCombatContract.sourceSnapshotId},null,2)+'\n');throw error;}
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.actorShields['actor-199008'].history.some(row=>row.operation==='grant'&&row.timeMs===6000)).toBe(true);
  const hits=report.effects.commonMarkHits.filter(hit=>hit.kind==='light-held'&&hit.actorId==='actor-199008');
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.some(hit=>hit.sourceIdentity.nativeSkillId===19900812)).toBe(true);
  if(bossShield)expect(hits.every(hit=>hit.enemyHpDamage===0)).toBe(true);
  else expect(hits.some(hit=>hit.enemyHpDamage>0)).toBe(true);
  const realKeys=new Set(report.effects.sourceDamageEvents.filter(event=>event.elementId===199008302).map(event=>event.hitKey));
  expect(realKeys.size).toBeGreaterThan(0);
  const realHits=report.deltas.filter(delta=>realKeys.has(delta.hitKey)&&delta.trackKey==='enemyHpDamage');
  expect(realHits.some(delta=>delta.delta>0)).toBe(true);
  if(bossShield)expect(report.totals.enemyHpDamage).toBe(realHits.reduce((sum,hit)=>sum+hit.delta,0));
  if(bossShield)expect(report.enemyShields.finalState[0].remaining).toBeGreaterThan(0);
  expect(report.actorShields['actor-199008'].history.find(row=>row.operation==='remove').timeMs).toBeGreaterThan(hits[0].timeMs);
  writeFileSync(`work/cn-team-switch/friendly-shield-light-observed-test${bossShield?'-value':''}.json`,JSON.stringify({options,totals:report.totals,
    shields:report.actorShields,marks:report.effects.commonMarkHits,wholeCharacterAccepted:false},null,2)+'\n');
},60000);
it('transfers the existing Player shield to each foreground hero and expires it without recalculating capacity or duplicating Player acquisition',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const options={planning,initialActorId:'actor-108005',teamSlots:[{characterId:101010},{characterId:108005}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100},actions:[
      createCnPlanningActionDraft({catalog,id:'kata-Q',characterId:108005,skillId:10800513,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'to-xiaoyu',actorCharacterId:108005,targetCharacterId:101010,startMs:6000}),
      createCnPlanningSwitchDraft({catalog,id:'to-kata',actorCharacterId:101010,targetCharacterId:108005,startMs:14000}),
      createCnPlanningActionDraft({catalog,id:'kata-E',characterId:108005,skillId:10800512,startMs:16000}),
    ]};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources));
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  writeFileSync('work/cn-team-switch/cull-team-shield-observed.json',JSON.stringify(report,null,2)+'\n');
  const original=report.actorShields['actor-108005'].history,other=report.actorShields['actor-101010'].history;
  expect(original[0]).toMatchObject({operation:'grant',timeMs:0,after:[expect.objectContaining({remaining:344})]});
  // Ownership moves immediately; the same shield's native age pauses in Cull.
  expect(original.filter(row=>row.operation==='remove').map(row=>row.timeMs)).toEqual([6000,28140]);
  expect(other).toMatchObject([{operation:'grant',timeMs:6000,after:[{remaining:344}]},{operation:'remove',timeMs:14000,after:[{remaining:0}]}]);
  expect(original.find(row=>row.operation==='grant'&&row.timeMs===14000).after.filter(shield=>shield.remaining>0)).toMatchObject([{remaining:344}]);
  expect(report.sourcePlayer.elements.filter(row=>row.elementId===108005160&&row.count===1)).toHaveLength(1);
  expect(report.sourcePlayer.elements).toContainEqual(expect.objectContaining({elementId:108005160,count:0,timeMs:28140}));
  expect(report.pendingDamageActions).toEqual([]);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);
