import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_101007.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {projectCnPlanningTimeline} from '../../domain/cnPlanningTimeline';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const base={planning,teamSlots:[{characterId:101007}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,
  nativePanel:1,firstPassiveStartup:1,initialEnergy:100}};
const draft=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:101007,skillId,startMs});
function make(actions=[draft('A1',10100701,0)],baseline={}){
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({...base,baseline:{...base.baseline,...baseline},actions},source));
  return {input,core:createCanonicalHeadlessCombatCore({gameData:input.gameData}),actions};
}
it('executes the actual hit-triggered main replacement, parent damage level and original semantic occupancy',()=>{
  const {input,core,actions}=make();const preview=core.previewTimeline(input).report;
  expect(input.project.actions.map(action=>action.skillId)).toEqual([10100701]);
  expect(preview.actions.map(action=>action.skillId)).toEqual([10100701,10100702]);
  expect(preview.triggeredSkillCasts).toMatchObject([{timeMs:160,skillId:10100702,castAdmitted:true,executionStatus:'expanded-action'}]);
  const timeline=projectCnPlanningTimeline({planning,actions,report:preview,current:true});
  expect(timeline).toHaveLength(1);expect(timeline[0].durationMs).toBe(2560);
  expect(preview.actionCompletions.find(row=>row.actionId==='A1')).toMatchObject({status:'natural-end',observedHitCount:4});
  const result=core.simulate(input),report=createCnResultReport(result);
  expect(report.triggeredSkillCasts).toHaveLength(1);expect(parseCnHeadlessReport(report)).not.toBeNull();
  const state=createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract});
  const own=result.compilation.scenario.actors[0].nativeOwnedSkills.levels[10100701];
  const hits=state.packets.filter(packet=>packet.sourceIdentity?.skillId===10100702&&packet.damage);
  expect(hits).toHaveLength(3);expect(hits.every(packet=>packet.sourceIdentity.levelSourceSkillId===10100701&&packet.sourceIdentity.skillLevel===own)).toBe(true);
},30000);
it('does not retain a future listener or cast when an earlier permitted input stops A1',()=>{
  const {input,core}=make([draft('A1',10100701,0),draft('E1',10100712,20)]);
  const report=core.previewTimeline(input).report;
  expect(report.actions.map(action=>action.skillId)).toEqual([10100701,10100712]);
  expect(report.triggeredSkillCasts).toEqual([]);
},30000);
it('reports genuinely missing follow-up hits when a permitted E input cuts its main skill early',()=>{
  const actions=[draft('A1',10100701,0),draft('E1',10100712,400)],{input,core}=make(actions);
  const report=core.previewTimeline(input).report;
  const completion=report.actionCompletions.find(row=>row.actionId==='A1');
  expect(completion.status).toBe('damage-interrupted');expect(completion.missingHitKeys).toHaveLength(3);
  expect(projectCnPlanningTimeline({planning,actions,report,current:true})[0].durationMs).toBe(400);
},30000);
it('does not report a foreign follow-up as a naturally completed heavy input',()=>{
  const actions=[draft('A1',10100701,0),draft('H1',10100710,140)],{input,core}=make(actions);
  const report=core.previewTimeline(input).report;
  expect(report.actions.map(action=>[action.skillId,action.startMs,action.endMs])).toEqual([[10100701,0,140],[10100710,140,160],[10100702,160,2560]]);
  expect(report.actionCompletions.find(row=>row.actionId==='A1')).toMatchObject({status:'complete-follow-through',observedHitCount:4,missingHitKeys:[]});
  const heavy=report.actionCompletions.find(row=>row.actionId==='H1');
  expect(heavy.status).toBe('damage-interrupted');expect(heavy.missingHitKeys.length).toBeGreaterThan(0);
  expect(report.triggeredSkillFragments).toMatchObject([{sourceInputActionId:'A1',interruptedActionId:'H1',skillId:10100702,startMs:160}]);
  const timeline=projectCnPlanningTimeline({planning,actions,report,current:true});
  expect(timeline.map(action=>[action.startMs,action.durationMs])).toEqual([[0,140],[140,20],[160,2400]]);
  expect(timeline[2]).toMatchObject({sourceTriggeredFragment:true,sourceInputActionId:'A1'});
  expect(input.project.actions).toHaveLength(1);expect(input.cnCombatContract.sourceInputSequence.inputs).toHaveLength(1);
},30000);
it('falls back before an already compiled automatic start, then resumes after the foreign interruption',()=>{
  const initial=make(),cross=make([draft('A1',10100701,0),draft('H1',10100710,140)]);
  initial.core.previewTimeline(initial.input);
  const changed=initial.core.previewTimeline(cross.input);
  expect(changed.performance.extendedInputPrefix).toBe(false);
  expect(changed.report).toEqual(cross.core.previewTimeline(cross.input).report);
  const continued=make([draft('A1',10100701,0),draft('H1',10100710,140),draft('A2',10100701,820)]);
  const next=initial.core.previewTimeline(continued.input);
  expect(next.performance.extendedInputPrefix).toBe(true);expect(next.report).toEqual(continued.core.previewTimeline(continued.input).report);
  expect(next.report.actionCompletions.find(row=>row.actionId==='H1').status).toBe('damage-interrupted');
},60000);
it('keeps the interrupted heavy and missing follow-up damage separate after a later E cut',()=>{
  const actions=[draft('A1',10100701,0),draft('H1',10100710,140),draft('E1',10100712,400)],{input,core}=make(actions);
  const report=core.previewTimeline(input).report;
  const first=report.actionCompletions.find(row=>row.actionId==='A1'),heavy=report.actionCompletions.find(row=>row.actionId==='H1');
  expect(first.status).toBe('damage-interrupted');expect(first.missingHitKeys).toHaveLength(3);
  expect(heavy.status).toBe('damage-interrupted');expect(heavy.missingHitKeys.length).toBeGreaterThan(0);
  expect(projectCnPlanningTimeline({planning,actions,report,current:true}).slice(0,3).map(action=>[action.startMs,action.durationMs])).toEqual([[0,140],[140,20],[160,240]]);
  const full=createCnResultReport(core.simulate(input));expect(parseCnHeadlessReport(full)).not.toBeNull();
  expect(full.triggeredSkillGroups[0].sourceActionIds).toContain(full.triggeredSkillFragments[0].actionId);
  expect(full.triggeredSkillGroups[0].occupancyActionIds).toEqual(['A1']);
},30000);
it('keeps nine public normal inputs while compiling the extra automatic main action and complete hit evidence',async()=>{
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
  const response=await runtime({id:'peng-normal',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
    options:{...base,actions:[],normalChain:{characterId:101007,startMs:0,ids:Array.from({length:9},(_,i)=>`A${i+1}`)}}});
  expect(response.error).toBeUndefined();expect(response.ok).toBe(true);
  expect(response.performance.extendedInputPreviews).toBeGreaterThan(0);
  const report=response.report,actions=report.normalChainPlan.actions;
  expect(actions).toHaveLength(9);expect(actions.every(action=>action.skillId===10100701&&!action.id.startsWith('auto-hit'))).toBe(true);
  expect(report.actions).toHaveLength(10);expect(report.actions[1].skillId).toBe(10100702);
  expect(actions.map(action=>action.startMs)).toEqual([0,820,1440,1660,2280,2880,3480,4080,5480]);
  const first=projectCnPlanningTimeline({planning,actions,report,current:true})[0];
  expect(first.durationMs).toBe(820);
  expect(report.actionCompletions.find(row=>row.actionId==='A1')).toMatchObject({status:'complete-follow-through',observedHitCount:4,missingHitKeys:[]});
},60000);
it('extends only unchanged prefixes and matches fresh replay after appended, edited and cultivation-changed inputs',()=>{
  const a=draft('A1',10100701,0),b=draft('A2',10100701,820);
  const initial=make([a]),next=make([a,b]);
  initial.core.previewTimeline(initial.input);
  const extended=initial.core.previewTimeline(next.input),fresh=next.core.previewTimeline(next.input);
  expect(extended.performance.extendedInputPrefix).toBe(true);expect(extended.report).toEqual(fresh.report);
  const edited=make([a,draft('A2',10100701,840),draft('A3',10100701,1480)]);
  const editedResult=initial.core.previewTimeline(edited.input);
  expect(editedResult.performance.extendedInputPrefix).toBe(false);expect(editedResult.report).toEqual(edited.core.previewTimeline(edited.input).report);
  const cultivated=make([a,draft('A2',10100701,840),draft('A3',10100701,1480),draft('A4',10100701,1700)],{characterLevel:60});
  const changed=initial.core.previewTimeline(cultivated.input);
  expect(changed.performance.extendedInputPrefix).toBe(false);expect(changed.report).toEqual(cultivated.core.previewTimeline(cultivated.input).report);
},60000);
it('extends a growing source observation window while preserving cold replay and invalidates a shorter window',()=>{
  const prepare=(actions,observationMs)=>{
    const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({...base,actions,observationMs},source));
    return {input,core:createCanonicalHeadlessCombatCore({gameData:input.gameData})};
  };
  const a=draft('A1',10100701,0),b=draft('A2',10100701,820),c=draft('A3',10100701,1440);
  const initial=prepare([a],39000),growing=prepare([a,b],39820);
  initial.core.previewTimeline(initial.input);
  const extended=initial.core.previewTimeline(growing.input);
  expect(extended.performance.extendedInputPrefix).toBe(true);
  expect(extended.report.observationEndMs).toBe(39820);
  expect(extended.report).toEqual(growing.core.previewTimeline(growing.input).report);
  const shorter=prepare([a,b,c],39000),reset=initial.core.previewTimeline(shorter.input);
  expect(reset.performance.extendedInputPrefix).toBe(false);
  expect(reset.report).toEqual(shorter.core.previewTimeline(shorter.input).report);
},60000);
