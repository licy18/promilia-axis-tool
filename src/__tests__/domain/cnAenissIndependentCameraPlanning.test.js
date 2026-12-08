import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

function run({raw=aeniss,switchAt,grade=0}={}) {
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade};
  const actions=[createCnPlanningActionDraft({catalog,id:'E',characterId:112002,skillId:11200212,startMs:0})];
  if(switchAt!=null)actions.push(createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:112002,targetCharacterId:101008,startMs:switchAt}));
  const options={planning,actions,baseline,teamSlots:[{characterId:112002},...(switchAt!=null?[{characterId:101008}]:[])]};
  const input=applyCnBossReleaseScope(switchAt==null?createCnCharacterPlanningInput(options,raw):createCnTeamPlanningInput(options,[raw,pepe]));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  return {result,report};
}
const camera=report=>report.effects.layers.filter(row=>row.kind==='native-presentation-source'&&row.elementId===112002097);
const withoutCamera=()=>{const raw=structuredClone(aeniss);
  raw.objects.find(row=>row.data.fields.elementConfigId===112002097).data.fields.fxElementType.rawValue=99;return raw;};

it('records the current E independent camera with its real Hero attacker and Independent executor without numerical side effects',()=>{
  const actual=run(),control=run({raw:withoutCamera()});
  expect(parseCnHeadlessReport(actual.report)).toBe(actual.report);
  expect(camera(actual.report)).toMatchObject([{timeMs:680,admitted:true,presentationRendered:false,numericalSideEffects:false,
    attackerEntityId:'actor-112002',sourceEntityId:'actor-112002',creatorEntityId:'actor-112002',
    executorEntityId:'E:independent:14:instance',independentInstanceId:'E:independent:14:instance',controllingActorId:'actor-112002'}]);
  expect(actual.report.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_112002097.asset'))).toBe(false);
  expect(actual.report.totals).toEqual(control.report.totals);
  expect(actual.report.deltas).toEqual(control.report.deltas);
  expect(actual.report.actions).toEqual(control.report.actions);
  expect(actual.report.wholeCharacterAccepted).toBe(false);
  writeFileSync('work/cn-team-switch/aeniss-camera-domain-proof.json',JSON.stringify({actual:actual.report,control:control.report},null,2)+'\n');
},30000);

it('checks the actual attacker control state after switching before the independent camera frame',()=>{
  const actual=run({switchAt:200}),control=run({switchAt:200,raw:withoutCamera()});
  expect(camera(actual.report)).toMatchObject([{timeMs:680,admitted:false,reason:'source-attacker-not-controlling',
    attackerEntityId:'actor-112002',executorEntityId:'E:independent:14:instance',controllingActorId:'actor-101008'}]);
  expect(actual.report.totals).toEqual(control.report.totals);expect(actual.report.deltas).toEqual(control.report.deltas);
  writeFileSync('work/cn-team-switch/aeniss-camera-switch-proof.json',JSON.stringify({actual:actual.report,control:control.report},null,2)+'\n');
},30000);

it('does not substitute a Hero attacker for independent useSelfSource',()=>{
  const raw=structuredClone(aeniss);
  raw.programs.programs.find(program=>program.controlId===11200212&&program.formIndex===0).instructions
    .find(instruction=>instruction.ordinal===21).fields.useSelfSource=true;
  const actual=run({raw});
  expect(camera(actual.report)).toEqual([]);
  expect(actual.report.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_112002097.asset'))).toBe(true);
},30000);
