import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart} from '../../domain/cnPlanningTimeline';
import cultivation from '../../data/cnCharacterCultivationCatalog.json';
import {writeFileSync} from 'node:fs';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

it('inserts and replays every loaded shot using real input permissions and ammunition until empty',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const immutable=createImmutableRuntimeSource(source,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>immutable});
  const reload=createCnPlanningActionDraft({catalog,id:'reload',characterId:103002,skillId:10300210,startMs:0});
  const definition=catalog.characters.find(hero=>hero.characterId===103002).normalChain;
  const options={planning,actions:[reload],teamSlots:[{characterId:103002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1}};
  const initial=await runtime({id:'reload-preview',kind:'cn-planning',resultMode:'timeline',bossScope:true,options});
  expect(initial.ok,initial.error).toBe(true);
  const startMs=suggestCnPlanningAppendStart({actions:options.actions,
    projectedActions:projectCnPlanningTimeline({planning,actions:options.actions,report:initial.report,current:true})});
  const chain=await runtime({id:'reload-chain',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
    options:{...options,normalChain:{characterId:103002,startMs,ids:Array.from({length:definition.maxInputs},(_,index)=>`shot:${index}`)}}});
  expect(chain.error).toBeUndefined();expect(chain.ok).toBe(true);
  const shots=chain.report.normalChainPlan.actions;
  expect(shots).toHaveLength(6);expect(new Set(shots.map(action=>action.generationBatch.batchId)).size).toBe(1);
  expect(chain.report.nativeCounters.filter(event=>event.elementId===103002047).map(event=>[event.before,event.after]))
    .toEqual([[0,6],[6,5],[5,4],[4,3],[3,2],[2,1],[1,0]]);
  expect(chain.report.actionCompletions.every(action=>['complete-follow-through','natural-end'].includes(action.status))).toBe(true);
  const full=await runtime({id:'replay-shots',kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions:[reload,...shots]}});
  expect(full.error).toBeUndefined();expect(full.ok).toBe(true);expect(full.report.totals.enemyHpDamage).toBeGreaterThan(0);
  expect(full.report.effects.counters.filter(event=>event.elementId===103002047).map(event=>event.after)).toEqual([6,5,4,3,2,1,0]);
  expect(full.report.effects.layers).toContainEqual(expect.objectContaining({kind:'native-layer-control',actionId:'reload',actorId:'actor-103002',
    elementId:103002244,applied:true,amount:expect.objectContaining({value:6}),timeMs:540}));
  const actualHits=new Set(full.report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage').map(delta=>delta.hitKey));
  const expectedHits=chain.report.displayFacts.filter(fact=>fact.actionId.startsWith('shot:')).flatMap(fact=>fact.damageHitKeys);
  expect(expectedHits.length).toBeGreaterThan(0);expect(expectedHits.every(key=>actualHits.has(key))).toBe(true);
  expect(full.report.wholeCharacterAccepted).toBe(false);
},30000);

it.each([0,6])('records real Ruby E/Q then utility heavy at grade%i without inventing direct damage',async grade=>{
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
  immutable=createImmutableRuntimeSource(source,d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource,d.runtimeElementDependencies]);
 const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>immutable});
 const options={planning,teamSlots:[{characterId:103002}],observationMs:60000,actions:[],baseline:{...CN_PLANNING_REFERENCE_BASELINE,
  nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade,characterLevel:100,talentRank:12,skillLevel:2,maxHp:1000000,targetToughness:1,
  talentRunes:cultivation.tables.talent_rank.find(r=>r.heroId===103002&&r.rank===12).rankBreakthroughItem.split('|').map(Number)}};
 let startMs=0;
 for(const [index,skillId]of [10300212,10300213,10300210].entries()){
  options.actions.push(createCnPlanningActionDraft({catalog,id:index===2?'reload':`prelude-${index}`,characterId:103002,skillId,startMs,
    ...(index===2?{chargeDurationMs:1600}:{})}));
  const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
  if(index<2)startMs=suggestCnPlanningAppendStart({actions:options.actions,projectedActions:projectCnPlanningTimeline({planning,actions:options.actions,report:preview.report,current:true}),skillId:index===0?10300213:10300210,cooldownReadiness:preview.report.cooldownReadiness});
 }
 const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);const r=full.report;
 const requests=r.effects.layers.filter(row=>row.kind==='native-layer-control'&&row.actionId==='reload');expect(requests).toHaveLength(2);
 expect(requests.find(row=>row.applied)).toMatchObject({actorId:'actor-103002',elementId:grade===0?103002244:103002410,amount:{value:grade===0?6:9}});
 expect(requests.every(row=>Number.isSafeInteger(row.timeMs)&&row.timeMs>startMs&&row.sourceSequencePath.length>0&&row.layerTargets.length===2)).toBe(true);
 expect(r.deltas.filter(row=>row.actionId==='reload'&&row.trackKey==='enemyHpDamage')).toEqual([]);
 expect(r.pendingDamageActions).toEqual([]);expect(r.unhandled.actionEffects).toEqual([]);expect(parseCnHeadlessReport(JSON.parse(JSON.stringify(r)))).not.toBeNull();
 expect(r.passiveStartup.some(row=>row.skillId===source.roster.characters[0].skillSystem[5])).toBe(false);
 writeFileSync(`work/cn-team-switch/layer-control-ruby-${grade}-source-test.json`,JSON.stringify({options,requests,totals:r.totals,wholeCharacterAccepted:false},null,2));
},90000);
