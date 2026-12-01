import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,normalizeCnPlanningActionDrafts} from '../../domain/cnPlanningDraft';
import {createWorkbenchActionClipboard,pasteWorkbenchActionClipboard} from '../../domain/workbenchActionClipboard';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {projectCnPlanningTimeline,snapCnPlanningInputMs} from '../../domain/cnPlanningTimeline';
import {createWorkbenchScenarioDraftSnapshot,serializeWorkbenchProjectFile,parseWorkbenchProjectFile} from '../../domain/workbenchDraftStorage';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const characterId=101008,definition=catalog.characters.find(hero=>hero.characterId===characterId).normalChain;
const draft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const make=()=>createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===characterId?pepe:misa});
const base=(grade,party=false)=>({planning,actions:[draft('E',10100812,0)],observationMs:20000,
 teamSlots:[{characterId},...(party?[{characterId:107002}]:[])],
 baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade}});

it.each([[0,false],[6,false],[0,true],[6,true]])('completes all actual E-mode short-press normal stages, grade %i party %s',async(grade,party)=>{
 const runtime=make(),options=base(grade,party);
 const plan=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,
  normalChain:{characterId,startMs:6080,ids:Array.from({length:definition.maxInputs},(_,i)=>'A'+i)}}});
 expect(plan.ok,plan.error).toBe(true);
 const normal=plan.report.normalChainPlan.actions;expect(normal).toHaveLength(4);
 const actions=[...options.actions,...normal],next={...options,actions};
 const preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:next});expect(preview.ok,preview.error).toBe(true);
 const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options:next});expect(full.ok,full.error).toBe(true);
 const report=full.report;
 expect(report.normalInputGestures.map(row=>row.formIndex)).toEqual([0,1,2,3]);
 expect(report.chargingInputs.map(row=>row.targetSkillId)).toEqual([10100801,10100802,10100803,10100804]);
 const ids=new Set(normal.map(action=>action.id));
 expect(report.actionCompletions.filter(row=>ids.has(row.actionId)).every(row=>row.observedHitCount>0&&row.missingHitKeys.length===0)).toBe(true);
 expect(report.pendingDamageActions).toEqual([]);
 for(let i=0;i<3;i++)expect(report.normalContinuations).toContainEqual(expect.objectContaining({actionId:normal[i].id,
  kind:'source-normal-press-continuation',nextSkillId:10100842,nextSkillIndex:i+1,timesMs:expect.arrayContaining([normal[i+1].startMs])}));
 const view=projectCnPlanningTimeline({planning,actions,report,current:true}).filter(action=>ids.has(action.id));
 expect(view.map(action=>action.timelineName)).toEqual(['普攻1','普攻2','普攻3','普攻4']);
 expect(view.every(action=>action.actionKind==='normal-attack'&&action.completion.status!=='damage-interrupted')).toBe(true);
 const restored=normalizeCnPlanningActionDrafts(JSON.parse(JSON.stringify(actions))),again=await make()({kind:'cn-planning',resultMode:'full',bossScope:true,
  options:{...options,actions:restored}});
 expect(again.ok,again.error).toBe(true);expect(again.report.deltas).toEqual(report.deltas);
 if(grade===0&&!party){
  const referenceActions=[options.actions[0],{...normal[0],normalInputMode:'down',generationBatch:null},
   {...draft('auto-press-normal-tap:A0',10100810,6100),chargeDurationMs:0},
   ...normal.slice(1).map(action=>({...draft(action.id,10100810,action.startMs),chargeDurationMs:0}))];
  const reference=await make()({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions:referenceActions}});
  expect(reference.ok,reference.error).toBe(true);
  const values=r=>r.deltas.map(delta=>({timeMs:delta.timeMs,trackKey:delta.trackKey,delta:delta.delta,actorId:delta.actorId}));
  expect(values(report)).toEqual(values(reference.report));
  expect(report.actions.map(action=>[action.id,action.skillId,action.startMs])).toEqual(reference.report.actions.map(action=>[action.id,action.skillId,action.startMs]));
 }
 writeFileSync(`work/cn-team-switch/pepe-normal-chain-grade${grade}${party?'-team':''}-proof.json`,JSON.stringify({actions,report,view},null,2)+'\n');
},90000);

it('preserves short-press damage through the real clipboard path that clears grouping',async()=>{
 const options=base(0),normal={...draft('normal',10100801,6080),generationBatch:{batchId:'normal',source:'cn-normal-input-chain',
  skillId:10100801,actorCharacterId:characterId,level:1,variantCount:1}};
 const clipboard=createWorkbenchActionClipboard([normal],['normal']);
 const pasted=pasteWorkbenchActionClipboard(clipboard,{existingActions:options.actions,targetStartMs:6080,timelineDurationMs:20000,
  createActionId:()=> 'copy',snapTimeMs:snapCnPlanningInputMs,minimumDurationMs:20}).pastedActions[0];
 expect(pasted.generationBatch).toBeNull();
 const result=await make()({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions:[...options.actions,pasted]}});
 expect(result.ok,result.error).toBe(true);
 expect(result.report.normalInputGestures).toContainEqual(expect.objectContaining({actionId:'copy',skillId:10100842}));
 const group=result.report.triggeredSkillGroups.find(row=>row.actionId==='copy');
 expect(result.report.deltas.some(delta=>group.sourceActionIds.includes(delta.actionId)&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
 expect(pasted.normalInputMode).toBe('tap');
 const snapshot=createWorkbenchScenarioDraftSnapshot({cnPlanning:planning,teamSlots:options.teamSlots,actionDrafts:[...options.actions,pasted]});
 const imported=parseWorkbenchProjectFile(serializeWorkbenchProjectFile(snapshot,'2026-10-26T12:00:00.000Z'));
 expect(imported.actionDrafts.find(action=>action.id==='copy')).toMatchObject({normalInputMode:'tap',generationBatch:null});
 const restored=await make()({kind:'cn-planning',resultMode:'full',bossScope:true,options:{...options,actions:imported.actionDrafts}});
 expect(restored.ok,restored.error).toBe(true);expect(restored.report.deltas).toEqual(result.report.deltas);
},60000);
