import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

function execute(data){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:108002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,grade:4,initialEnergy:100},
    actions:[[10800213,0,'Q'],[10800201,6520,'pillar'],[10800201,7200,'accepted-next']].map(([skillId,startMs,id])=>
      createCnPlanningActionDraft({catalog,id,characterId:108002,skillId,startMs}))},data));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const compilation=core.compile({project:input.project,cnCombatContract:input.cnCombatContract});
  const state=createCnCombatTimelineAdapter({scenario:compilation.scenario,contract:input.cnCombatContract});
  return {compilation,state};
}

it('restores the original normal slot after the real pillar cancellation without rewriting a next skill already mapped before AfterSkill',()=>{
  const actual=execute(source);
  // AliveSkillSystem.StopSkill maps nextSkillId before invoking AfterSkill.
  // Both accepted casts therefore remain the pillar; later slot state resets.
  expect(actual.compilation.scenario.actions.map(action=>action.skillId)).toEqual([10800213,10800242,10800242]);
  const stop=actual.state.programRuns.mainSkillLifecycles.find(life=>life.actionId==='pillar');
  expect(stop).toMatchObject({skillId:10800242,stoppedAtMs:7200,playerStopApplied:true,termination:'source-input-interruption'});
  const reset=actual.state.skillIndices.journal.find(row=>row.operation==='remove-source'&&row.skillId===10800242&&row.applied);
  expect(reset).toMatchObject({timeMs:7200});expect(reset.id).toContain('pillar:native-after-skill');
  const query=state=>state.skillIndices.resolveSlot({actorId:'actor-108002',slot:1,fallbackSkillId:10800201,
    timeMs:7220,sourceSequencePath:[361,1,9]});
  expect(query(actual.state)).toBe(10800201);
  const reductionAt=timeMs=>resolveActiveEffectsAt(actual.state.effectTimeline,timeMs,{targetKind:'actor',targetId:'actor-108002',
    calculatorOnly:true,settlingSourceSequencePath:[Math.floor(timeMs/20),9]})
    .filter(effect=>effect.sourceIdentity?.targetAsset?.includes('ast_108002275.asset'));
  expect(reductionAt(7000).length).toBeGreaterThan(0);
  expect(reductionAt(10000)).toEqual([]);

  // Explicit counterfactual: reject only the actual 285 listener at admission.
  // The real 4-second temporary slot still exists at this 7220ms query.
  const disabled=structuredClone(source),field=disabled.objects.find(object=>object.data.fields.elementConfigId===108002285).data.fields;
  field.formulaParams.fields.formulaParamValues[6]=0;field.functionParams[6]=0;
  const without=execute(disabled);
  expect(query(without.state)).toBe(10800242);
  writeFileSync('work/cn-team-switch/actor-after-skill-cancellation-proof.json',JSON.stringify({
    scope:'真实Q→四弦普攻槽水柱→来源许可窗口普攻；另列仅拒绝285监听的反事实',
    alreadyMappedSkills:actual.compilation.scenario.actions.map(action=>action.skillId),stop,reset,
    queryTimeMs:7220,actualSlotSkill:query(actual.state),listenerDisabledSlotSkill:query(without.state),wholeCharacterAccepted:false,
    damageReduction:{duringSkill:reductionAt(7000).length,afterLastSkill:reductionAt(10000).length},
  },null,2));
},90000);
