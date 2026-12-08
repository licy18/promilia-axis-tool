import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import cold from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,normalizeCnPlanningActionDrafts} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {resolveCnSkillCooldown,selectCnSkillCooldownModifications} from '../../simulation/mechanics/cnSkillCooldown';

it.each([[101003,2,cold],[103002,4,ruby]])('checks actual replacement E charges and refill boundaries at hero %i grade %i',async(characterId,grade,source)=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const rank=cultivation.tables.talent_rank.find(row=>row.heroId===characterId&&row.rank===12);
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,
  characterLevel:100,talentRank:12,talentRunes:rank.rankBreakthroughItem.split('|').filter(Boolean).map(Number)};
 const options=actions=>({planning,teamSlots:[{characterId}],actions,baseline,observationMs:60000});
 const action=(id,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId:characterId*100+12,startMs});
 const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
 const run=async actions=>{
  const preview=await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:options(actions)});
  expect(preview.ok,preview.error).toBe(true);
  const full=await worker({kind:'cn-planning',resultMode:'full',bossScope:true,options:options(actions)});
  expect(full.ok,full.error).toBe(true);return full.report;
 };
 const after=life=>Math.ceil((life.stoppedAtMs+20)/20)*20;
 const first=await run([action('E0',0)]),secondTime=after(first.mainSkillLifecycles.find(life=>life.actionId==='E0'));
 const twoActions=[action('E0',0),action('E1',secondTime)],two=await run(twoActions);
 expect(two.actions.filter(row=>['E0','E1'].includes(row.id)).map(row=>row.skillId)).toEqual([characterId*100+43,characterId*100+43]);
 expect(two.gradeSkillReplacements.map(row=>[row.chargeBefore,row.chargeAfter,row.maximum])).toEqual([[2,1,2],[1,0,2]]);
 const ready=two.cooldownReadiness.find(row=>row.inputSkillId===characterId*100+12);
 expect(ready).toMatchObject({mode:'charge',maximum:2,ready:false});expect(ready.nextReadyAtMs).toBeGreaterThan(secondTime);
 const exhaustedTime=after(two.mainSkillLifecycles.find(life=>life.actionId==='E1'));
 expect(exhaustedTime).toBeLessThan(ready.nextReadyAtMs);
 for(const time of [exhaustedTime,ready.nextReadyAtMs-20]){
  const rejected=await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:options([...twoActions,action('E2',time)])});
  expect(rejected.ok).toBe(false);expect(rejected.error).toMatch(/充能耗尽/);
 }
 const oneRefill=await run([...twoActions,action('E2',ready.nextReadyAtMs)]);
 expect(oneRefill.gradeSkillReplacements.find(row=>row.actionId==='E2')).toMatchObject({chargeBefore:1,chargeAfter:0,maximum:2});
 expect(oneRefill.deltas.some(row=>row.actionId==='E2'&&row.trackKey==='enemyHpDamage'&&row.delta>0)).toBe(true);

 // Locate the second refill through the production controller, then verify
 // both sides by actual Worker casts. No duplicate timer or cooldown formula.
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options(twoActions),source));
 const core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),compilation=core.compile(input);
 const state=createCnCombatTimelineAdapter({scenario:compilation.scenario,contract:input.cnCombatContract});
 const actor=compilation.scenario.actors[0],skillId=characterId*100+43,controlId=two.controlBindings.find(row=>row.actionId==='E1').controlId;
 const modifications=selectCnSkillCooldownModifications({events:state.layerInjections.cooldownModifications,actorId:actor.id,
  skillId,skillIndices:state.skillIndices,hero:source.bundle.hero});
 const query=timeMs=>resolveCnSkillCooldown({scenario:compilation.scenario,contract:input.cnCombatContract,actor,skillId,controlId,
  timeMs,slot:3,effectTimeline:state.effectTimeline,modifications});
 expect(query(ready.nextReadyAtMs)).toMatchObject({count:1,ready:true});expect(query(60000).count).toBe(2);
 let low=ready.nextReadyAtMs/20,high=3000;
 while(low<high){const middle=Math.floor((low+high)/2);if(query(middle*20).count===2)high=middle;else low=middle+1;}
 const fullTime=low*20;
 expect(query(fullTime-20).count).toBe(1);expect(query(fullTime).count).toBe(2);
 const beforeFull=await run([...twoActions,action('E2',fullTime-20)]),atFull=await run([...twoActions,action('E2',fullTime)]);
 expect(beforeFull.gradeSkillReplacements.find(row=>row.actionId==='E2')).toMatchObject({chargeBefore:1,chargeAfter:0});
 expect(atFull.gradeSkillReplacements.find(row=>row.actionId==='E2')).toMatchObject({chargeBefore:2,chargeAfter:1});
 const restored=await run(normalizeCnPlanningActionDrafts(JSON.parse(JSON.stringify([...twoActions,action('E2',fullTime)]))));
 expect(restored.deltas).toEqual(atFull.deltas);
 for(const report of [two,oneRefill,beforeFull,atFull]){
  expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
  expect(report.gradeSkillReplacements.every(row=>row.levelSourceSkillId===characterId*100+12&&row.effectiveLevel===11)).toBe(true);
 }
 writeFileSync(`work/cn-team-switch/mid-charge-${characterId}-grade${grade}-proof.json`,JSON.stringify({characterId,grade,
  secondTime,exhaustedTime,firstReadyAtMs:ready.nextReadyAtMs,fullReadyAtMs:fullTime,
  actions:[...twoActions,action('E2',fullTime)],two,oneRefill,beforeFull,atFull,
  scope:'当前最高基础培养、双充能连续E与实际Worker边界；非全角色验收'},null,2)+'\n');
},120000);
