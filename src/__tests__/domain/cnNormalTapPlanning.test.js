import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,normalizeCnPlanningActionDrafts,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {projectCnPlanningTimeline} from '../../domain/cnPlanningTimeline';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const characterId=101008,definition=catalog.characters.find(hero=>hero.characterId===characterId).normalChain;
const draft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const runtime=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===characterId?pepe:misa});
const options=(grade,actions)=>({planning,actions,observationMs:20000,teamSlots:[{characterId}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade}});

it('retains the original public normal prefix reuse and matches the same raw input replay',async()=>{
 const source=createImmutableRuntimeSource(structuredClone(pepe),d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]);
 const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
 const base={...options(0,[]),observationMs:12000,baseline:{...options(0,[]).baseline,firstPassiveStartup:0}};
 const result=await make()({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...base,
  normalChain:{characterId,startMs:0,ids:Array.from({length:definition.maxInputs},(_,i)=>'P'+i)}}});
 expect(result.ok,result.error).toBe(true);
 const normal=result.report.normalChainPlan.actions,run=make(),rawReuse=[];let last;
 for(let count=1;count<=normal.length;count++){
  last=await run({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:{...base,
   actions:normal.slice(0,count).map(({generationBatch,...action})=>action)}});
  expect(last.ok,last.error).toBe(true);rawReuse.push(last.performance.extendedInputPrefix??false);
 }
 for(const field of ['actions','mainSkillLifecycles','displayFacts','actionCompletions','normalContinuations'])expect(result.report[field],field).toEqual(last.report[field]);
 expect(rawReuse.filter(Boolean).length).toBeGreaterThan(0);
 expect(result.performance.extendedInputPreviews).toBe(rawReuse.filter(Boolean).length);
},30000);

it.each([[0,false],[6,false],[0,true],[6,true]])('completes a public normal tap through the real Worker after E, grade %i party %s',async(grade,party)=>{
  const run=runtime(),base=options(grade,[draft('E',10100812,0)]);
  if(party)base.teamSlots.push({characterId:107002});
  const result=await run({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...base,
    normalChain:{characterId,startMs:6080,ids:Array.from({length:definition.maxInputs},(_,i)=>'A'+i)}}});
  expect(result.ok,result.error).toBe(true);
  const actions=[...base.actions,...result.report.normalChainPlan.actions];
  const timeline=await run({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:{...base,actions}});
  expect(timeline.ok,timeline.error).toBe(true);
  const full=await run({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...base,actions}});
  expect(full.ok,full.error).toBe(true);
  expect(parseCnHeadlessReport(full.report)).toBe(full.report);
  const report=full.report;
  writeFileSync(`work/cn-team-switch/pepe-normal-tap-grade${grade}${party?'-team':''}-proof.json`,JSON.stringify({actions,report},null,2)+'\n');
  expect(report.normalInputGestures).toContainEqual(expect.objectContaining({actionId:'A0',skillId:10100842,timeMs:6100,
    events:[{timeMs:6080,callback:'key-down'},{timeMs:6100,callback:'key-press',pressedTimeSeconds:Math.fround(0.02)},
      {timeMs:6100,callback:'trigger-charge'}]}));
  const group=report.triggeredSkillGroups.find(group=>group.actionId==='A0');
  expect(group.sourceActionIds.length).toBe(3);
  expect(report.chargingInputs).toContainEqual(expect.objectContaining({actionId:report.normalInputGestures[0].pressActionId,
    durationMs:0,status:'source-release-resolved',targetSkillId:10100801,timeMs:6120}));
  expect(report.deltas.some(delta=>group.sourceActionIds.includes(delta.actionId)&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.actionCompletions.find(row=>row.actionId==='A0')).toMatchObject({status:'complete-follow-through',
    expectedHitCount:1,observedHitCount:1,missingHitKeys:[]});
  const invalid=structuredClone(report);invalid.normalInputGestures[0].events=[];
  expect(parseCnHeadlessReport(invalid)).toBeNull();
  const restored=normalizeCnPlanningActionDrafts(JSON.parse(JSON.stringify(actions)));
  const restoredRun=runtime(),restoredOptions={...base,actions:restored};
  const restoredTimeline=await restoredRun({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:restoredOptions});
  expect(restoredTimeline.ok,restoredTimeline.error).toBe(true);
  const again=await restoredRun({kind:'cn-planning',resultMode:'full',bossScope:true,options:restoredOptions});
  expect(again.ok,again.error).toBe(true);
  expect(again.report.deltas).toEqual(report.deltas);
  expect(again.report.normalInputGestures).toEqual(report.normalInputGestures);
  const view=projectCnPlanningTimeline({planning,actions,report,current:true}).find(action=>action.id==='A0');
  expect(view.durationMs).toBeGreaterThan(40);
  expect(view.completion.status).not.toBe('interrupted');
},90000);

it('preserves advanced Down-only input and the unenhanced public source chain',async()=>{
  const run=runtime();
  const raw=await run({kind:'cn-planning',resultMode:'full',bossScope:true,options:options(0,[draft('E',10100812,0),draft('raw-A',10100801,6080)])});
  expect(raw.ok,raw.error).toBe(true);
  expect(raw.report.normalInputGestures).toEqual([]);
  expect(raw.report.actions.find(action=>action.id==='raw-A').skillId).toBe(10100846);
  const plain=await run({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options(0,[]),
    normalChain:{characterId,startMs:0,ids:Array.from({length:definition.maxInputs},(_,i)=>'plain'+i)}}});
  expect(plain.ok,plain.error).toBe(true);
  expect(plain.report.normalInputGestures).toEqual([]);
  expect(plain.report.normalChainPlan.actions.length).toBeGreaterThan(1);
},90000);

it('does not silently execute the pending short press through a same-frame switch',async()=>{
  const normal={...draft('A0',10100801,6080),generationBatch:{batchId:'cn-normal-A0',source:'cn-normal-input-chain',
    skillId:10100801,actorCharacterId:characterId,level:1,variantCount:1}};
  const base=options(0,[draft('E',10100812,0),normal,createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:characterId,targetCharacterId:107002,startMs:6100})]);
  const result=await runtime()({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...base,teamSlots:[{characterId},{characterId:107002}]}});
  expect(result.ok).toBe(false);
  expect(result.error).toMatch(/6100ms .*10100842 同帧/);
},90000);
