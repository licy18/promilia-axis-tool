import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import miti from '../../data/generated/cn-character-sources/cnCharacterSource_108003.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {compileCnActionProgramInputs} from '../../simulation/compiler/compileCnActionProgramInputs';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
// Native-contract integration, not Workbench acceptance: public input routing
// is separately wired after this real source bridge/HP path is established.
function run(source,releaseAfter,grade=0){
 const id=source.bundle.hero.id,startMs=id===101008?6080:2780;
 const actions=[[id*100+12,0,'E'],[id*100+10,startMs,'H']].map(([skillId,startMs,id])=>
  createCnPlanningActionDraft({catalog,id,characterId:source.bundle.hero.id,skillId,startMs}));
 const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,actions,teamSlots:[{characterId:id}],
  observationMs:20000,baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1,grade}},source));
 const root=input.project.actions[0];
 input.project.actions=[{...root,durationMs:startMs},{...root,id:'H',skillId:id===101008?10100842:10800310,skillLevel:1,startMs,durationMs:20000-startMs}];
 delete input.cnCombatContract.sourceInputSequence;
 delete input.cnCombatContract.automaticChargingInputs;
 input.cnCombatContract.automaticActionBridges.inputs=[{actionId:'H',timeMs:startMs+releaseAfter,skillEventType:4}];
 input.cnCombatContract.automaticActionBridges.successors=[{sourceActionId:'H',actionId:'released-heavy',
  durationMs:20000-startMs-releaseAfter,skillLevel:1,skillLevelSource:'actor-owned'}];
 const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
 const runs=compileCnActionProgramInputs({scenario:result.compilation.scenario,binding:input.cnCombatContract.automaticActionPrograms,contract:input.cnCombatContract});
 writeFileSync('work/cn-team-switch/charging-native-'+id+'-'+grade+'-'+releaseAfter+'-groups.json',JSON.stringify(runs.map(run=>({
  actionId:run.actionId,skillId:run.skillId,formIndex:run.program.formIndex,initialTrackGroups:run.initialTrackGroups})),null,2)+'\n');
 return createCnResultReport(result);
}
it.each([
 [101008,500,0,pepe,10100801,0],[101008,600,0,pepe,10100843,0],[101008,5000,0,pepe,10100843,0],
 [101008,600,6,pepe,10100843,0],
 [108003,200,0,miti,10800310,1],[108003,1000,0,miti,10800341,0],[108003,1200,0,miti,10800342,0],
 [108003,1200,6,miti,10800342,0],
])('settles source Charging successor damage for %i at %ims grade %i', (characterId,releaseAfter,grade,source,skillId,formIndex)=>{
 const report=run(source,releaseAfter,grade);
 writeFileSync('work/cn-team-switch/charging-native-'+characterId+'-'+grade+'-'+releaseAfter+'-proof.json',JSON.stringify(report,null,2)+'\n');
 expect(report.actions).toContainEqual(expect.objectContaining({id:'released-heavy',skillId}));
 expect(report.mainSkillLifecycles).toContainEqual(expect.objectContaining({actionId:'released-heavy',formIndex}));
 expect(report.deltas.some(d=>d.actionId==='released-heavy'&&d.trackKey==='enemyHpDamage'&&d.delta>0)).toBe(true);
 expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},60000);
