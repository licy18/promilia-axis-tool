import {it,expect} from 'vitest';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import lulu from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import cold from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {compileCnGradePreload} from '../../simulation/mechanics/cnPassiveStartup';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';
import {compileCnActionProgramInputs} from '../../simulation/compiler/compileCnActionProgramInputs';
import {compileCnV2ProgramRuns} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {compileCnSharedIndependentPrograms} from '../../simulation/compiler/compileCnSharedIndependentPrograms';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
function sourceState(source,grade,skillId,firstPassiveStartup=1){
  const characterId=source.bundle.hero.id;
  const options={planning,teamSlots:[{characterId}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup,grade,initialEnergy:100},
    actions:[createCnPlanningActionDraft({catalog,id:'input',characterId,skillId,startMs:0})]};
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source)),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const compiled=core.compile({project:input.project,cnCombatContract:input.cnCombatContract}),scenario=compiled.scenario;
  const startup=compileCnGradePreload({scenario,binding:input.cnCombatContract.actionLayerBindings.gradeInitialization});
  const own={...input.cnCombatContract.actionLayerBindings,receipts:startup.receipts};
  const bound=bindCnActionLayerInjections({scenario,binding:own}),state=compileCnNativeLayerState({scenario,binding:own,bound});
  return {input,core,scenario,state};
}
it('uses the actual Ruby current-grade whitelist and keeps its mask locked against a later selector',()=>{
  const {input,scenario,state}=sourceState(ruby,1,10300213);
  expect(state.resolveTrackGroups({actorId:'actor-103002',skillId:10300213,subSkillIndex:0,timeMs:0,sourceSequencePath:[0,0]}))
    .toMatchObject({whitelistTrackGroups:2049,forbiddenGroupMask:~2049,locked:true,priority:1});
  const runs=compileCnActionProgramInputs({scenario,binding:input.cnCombatContract.automaticActionPrograms,contract:input.cnCombatContract});
  expect(runs[0].initialTrackGroups.locked).toBe(true);
  const output=compileCnV2ProgramRuns(runs),selection=output.journal.find(event=>event.kind==='track-group-selection');
  expect(selection).toMatchObject({forbiddenGroupMask:~2049,requestedForbiddenGroupMask:65536,groupMaskLocked:true});
  const contract=input.cnCombatContract,binding=contract.automaticActionPrograms;
  const shared=compileCnSharedIndependentPrograms({runs,scenario,contract});
  const deferred=compileCnActionProgramInputs({scenario,binding,contract,deferSharedSourcePrefixes:true});
  expect(deferred[0].resolveSourcePrefixRun).toBeTypeOf('function');
  expect(compileCnSharedIndependentPrograms({runs:deferred,scenario,contract})).toEqual(shared);
},30000);
it('keeps actual Lulu grade whitelists bound to their own skill/sub-skill pairs',()=>{
  const {state}=sourceState(lulu,6,10800212);
  const match=state.resolveTrackGroups({actorId:'actor-108002',skillId:10800212,subSkillIndex:0,timeMs:0,sourceSequencePath:[0,0]});
  expect(match).toMatchObject({locked:true,whitelistTrackGroups:2049});expect(match.sources).toHaveLength(1);
  expect(state.resolveTrackGroups({actorId:'actor-108002',skillId:10800213,subSkillIndex:0,timeMs:0,sourceSequencePath:[0,0]}))
    .toMatchObject({locked:true,whitelistTrackGroups:65537});
  expect(state.resolveTrackGroups({actorId:'actor-108002',skillId:10800242,subSkillIndex:0,timeMs:0,sourceSequencePath:[0,0]}))
    .toMatchObject({locked:true,whitelistTrackGroups:4099});
  expect(state.resolveTrackGroups({actorId:'actor-108002',skillId:10800213,subSkillIndex:1,timeMs:0,sourceSequencePath:[0,0]})).toBeNull();
},30000);
it('injects the real owned cold grade-one child into the same element state',()=>{
  const {state}=sourceState(cold,1,10100312);
  expect(state.resolveTrackGroups({actorId:'actor-101003',skillId:10100310,subSkillIndex:0,timeMs:0,sourceSequencePath:[0,0]}))
    .toMatchObject({locked:true,whitelistTrackGroups:2049});
  expect(state.resolveTrackGroups({actorId:'actor-101003',skillId:10100312,subSkillIndex:0,timeMs:0,sourceSequencePath:[0,0]})).toBeNull();
},30000);

it('uses the actual Cold first-passive mask only for the two heavy programs and preserves fixed-Boss output',()=>{
  const initial=(grade,firstPassiveStartup)=>{
    const {input,scenario,core}=sourceState(cold,grade,10100310,firstPassiveStartup);
    const [run]=compileCnActionProgramInputs({scenario,binding:input.cnCombatContract.automaticActionPrograms,contract:input.cnCombatContract});
    const result=core.simulate(input);
    return {groups:run.initialTrackGroups??null,deltas:result.trace.cnCombat.threeValue.runtimeDeltas.map(r=>[r.timeMs,r.trackKey,r.delta])};
  };
  const off=initial(0,0),zero=initial(0,1),one=initial(1,1);
  expect(off.groups).toBeNull();
  expect(zero.groups).toMatchObject({whitelistTrackGroups:1025,forbiddenGroupMask:~1025,priority:1,locked:true});
  expect(one.groups).toMatchObject({whitelistTrackGroups:2049,forbiddenGroupMask:~2049,priority:3,locked:true});
  expect(zero.deltas).toEqual(off.deltas);
},45000);
