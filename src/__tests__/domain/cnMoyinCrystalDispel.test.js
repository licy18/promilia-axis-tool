import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_109001.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

it.each([1,2])('clears %i real grade-six crystal stacks at Q sweep after source-selected E/A follow-ups',async(count)=>{
 const characterId=109001,planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade:6};
 const draft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
 const options=actions=>({planning,teamSlots:[{characterId}],baseline,actions,observationMs:25000});
 const worker=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
 const preview=await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:options([draft('E',10900112,0)])});
 expect(preview.ok,preview.error).toBe(true);
 const window=preview.report.normalContinuations.find(row=>row.actionId==='E'&&row.nextSkillId===10900143);
 expect(window).toBeDefined();
 const firstActions=[draft('E',10900112,0),{...draft('A',10900101,window.timesMs[0]),normalInputMode:'tap'}];
 const run=actions=>{
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options(actions),source));
  return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
 };
 const first=run(firstActions),firstReport=createCnResultReport(first);
 expect(firstReport.actions.find(row=>row.id==='A').skillId).toBe(10900143);
 const life=firstReport.mainSkillLifecycles.find(row=>row.actionId==='A');
 let qTime=Math.ceil((life.stoppedAtMs+20)/20)*20;
 if(count===2){
  firstActions.push(draft('E2',10900112,qTime));
  const secondPreview=await worker({kind:'cn-planning',resultMode:'timeline',bossScope:true,options:options(firstActions)});
  expect(secondPreview.ok,secondPreview.error).toBe(true);
  const secondWindow=secondPreview.report.normalContinuations.find(row=>row.actionId==='E2'&&row.nextSkillId===10900143);
  expect(secondWindow).toBeDefined();
  firstActions.push({...draft('A2',10900101,secondWindow.timesMs[0]),normalInputMode:'tap'});
  const secondReport=createCnResultReport(run(firstActions)),secondLife=secondReport.mainSkillLifecycles.find(row=>row.actionId==='A2');
  expect(secondReport.actions.find(row=>row.id==='A2').skillId).toBe(10900143);
  qTime=Math.ceil((secondLife.stoppedAtMs+20)/20)*20;
 }
 const actions=[...firstActions,draft('Q',10900113,qTime)];
 const result=run(actions),report=createCnResultReport(result);
 const receipt=result.trace.cnCombat.cnActionProgramRuns.receipts.find(row=>row.actionId==='Q'&&row.ordinal===40);
 expect(receipt).toBeDefined();
 const key='cn-native-counter:Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_109001372.asset|0';
 const active=(timeMs,path)=>resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,{targetKind:'actor',targetId:'actor-109001',
  calculatorOnly:true,settlingSourceSequencePath:path}).find(row=>row.effectId===key);
 const before=active(receipt.timeMs-20),after=active(receipt.timeMs+20);
 writeFileSync(`work/cn-team-switch/moyin-crystal-dispel-${count}-observed.json`,JSON.stringify({actions,receipt,before,after,
  unhandled:report.unhandled.counterDispels,sourceBuffs:report.effects.sourceBuffs,layers:report.effects.layers,
  totals:report.totals,pending:report.pendingDamageActions},null,2)+'\n');
 expect(before).toMatchObject({stacks:count});
 expect(after).toBeUndefined();
 expect(active(receipt.timeMs,[...receipt.sourceSequencePath,0])).toMatchObject({stacks:count});
 expect(active(receipt.timeMs,[...receipt.sourceSequencePath,1])).toBeUndefined();
 expect(report.unhandled.counterDispels).toEqual([]);
 expect(report.effects.counterDispels).toContainEqual(expect.objectContaining({kind:'native-counter-dispel',actorId:'actor-109001',
  actionId:'Q',timeMs:receipt.timeMs,elementIds:[109001372],applied:true}));
 expect(report.pendingDamageActions).toEqual([]);
 const restored=createCnResultReport(run(JSON.parse(JSON.stringify(actions))));
 expect(restored.deltas).toEqual(report.deltas);
},30000);
