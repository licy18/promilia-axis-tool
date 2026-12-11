import { it, expect, vi } from 'vitest';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import { createDefaultWorkbenchDemoDraftState, createWorkbenchScenarioDraftSnapshot, parseWorkbenchProjectFile, serializeWorkbenchProjectFile } from '../../domain/workbenchDraftStorage';
import { CN_BOSS_RELEASE_SCOPE, createCnBossReleaseDraft, inspectCnBossReleaseActions, applyCnBossReleaseScope } from '../../domain/cnBossRelease';
import { CN_PLANNING_REFERENCE_BASELINE, createCnPlanningCalculationInput,inspectCnPlanningCalculation } from '../../domain/cnPlanningCalculation';
import { inspectCnPlanningSwitchPlan, normalizeCnPlanningSwitchPlan } from '../../domain/cnPlanningPlayerSwitches';
import { createCanonicalHeadlessCombatCore } from '../../simulation/headless/canonicalHeadlessCombatCore';
import { createCnResultReport } from '../../simulation/projection/cnHeadlessResultReport';
import {readFileSync} from 'node:fs';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
it('retains the original single-Hero entry while forwarding the declared target shield',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
    input=createCnPlanningCalculationInput({planning,teamSlots:[{characterId:101010}],template,inputPolicy:'source-windows',
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,targetShieldValue:1000000},
      actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:101010,skillId:10101012,startMs:0})]});
  expect(input.cnCombatContract.shieldPolicy).toBe('native-ordered');
  expect(input.cnCombatContract.initialShields).toMatchObject([{kind:'value',remaining:1000000}]);
});
it.each([-1,0.5,NaN,Infinity])('rejects an invalid target shield reference %s before simulation',targetShieldValue=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog,
    support=inspectCnPlanningCalculation({planning,teamSlots:[{characterId:101010}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,targetShieldValue},
      actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:101010,skillId:10101012,startMs:0})]});
  expect(support.supported).toBe(false);expect(support.issues).toContain('目标参考护盾需为非负整数');
});

it.each([1,0])('keeps the selected summon reference %i through the current generic input and scope',mode=>{
  const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_108002.json','utf8'));
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const input=createCnCharacterPlanningInput({planning,teamSlots:[{characterId:108002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,npcCombatFrame:mode},
    actions:[createCnPlanningActionDraft({catalog,id:'Q-mode',characterId:108002,skillId:10800213,startMs:0})]},source);
  const scoped=applyCnBossReleaseScope(input);
  expect(CN_PLANNING_REFERENCE_BASELINE.npcCombatFrame).toBe(1);
  expect(scoped.cnCombatContract.automaticSummonedItems.reference.npcCombatFrame)
    .toEqual(mode?{policy:'stationary-assumed-arrival-facing-target-reference',initialDistanceMeters:2,geometryObserved:false}:undefined);
  expect(input.cnCombatContract.automaticSummonedItems.reference).toBeUndefined();
});

it('preserves an explicit strict summon reference through the original saved project format',()=>{
  const draft=createCnBossReleaseDraft(createDefaultWorkbenchDemoDraftState());
  expect(draft.projectTransport.cnPlanningReferenceBaseline.npcCombatFrame).toBe(1);
  draft.projectTransport.cnPlanningReferenceBaseline.npcCombatFrame=0;
  const restored=parseWorkbenchProjectFile(serializeWorkbenchProjectFile(draft));
  expect({...CN_PLANNING_REFERENCE_BASELINE,...restored.projectTransport.cnPlanningReferenceBaseline}.npcCombatFrame).toBe(0);
});

function inputFor(draft) {
  const plan=normalizeCnPlanningSwitchPlan(draft.projectTransport.cnPlayerSwitchPlan,{planning:draft.cnPlanning,actions:draft.actionDrafts});
  const switches=inspectCnPlanningSwitchPlan({plan,planning:draft.cnPlanning,actions:draft.actionDrafts});
  expect(switches.issues).toEqual([]);
  return createCnPlanningCalculationInput({planning:draft.cnPlanning,actions:draft.actionDrafts,teamSlots:draft.teamSlots,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,...draft.projectTransport.cnPlanningReferenceBaseline},
    template,inputPolicy:'source-windows',playerSwitches:switches.playerSwitches});
}

it.each([['eq',7904],['mixed',15605],['reentry',23503]])('calculates the editable %s example through the existing core after JSON round trip', (id,damage)=>{
  const previous=createDefaultWorkbenchDemoDraftState();
  const previousJson=JSON.stringify(previous);
  const draft=createCnBossReleaseDraft(previous,id);
  expect(JSON.stringify(previous)).toBe(previousJson);
  const restored=parseWorkbenchProjectFile(serializeWorkbenchProjectFile(draft));
  expect(inspectCnBossReleaseActions({planning:restored.cnPlanning,actions:restored.actionDrafts,teamSlots:restored.teamSlots})).toEqual([]);
  const original=inputFor(restored),input=applyCnBossReleaseScope(original);
  expect(original.project.metadata.cnBossScenario).toBeUndefined();
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.totals.enemyHpDamage).toBe(damage);
  expect(report.planningAdapter.scope).toContain('固定 Boss 不攻击');
  expect(input.project.metadata.cnBossScenario).toMatchObject({enemyMoves:false,enemyAttacks:false,defaultHit:true,initialDistanceMeters:2});
  expect(report.planningAdapter.scope).toContain('2 米近身');
});

it('rejects out-of-scope restored input before executing the core',()=>{
  const draft=createCnBossReleaseDraft(createDefaultWorkbenchDemoDraftState());
  const input=inputFor(draft);
  input.cnCombatContract.sourceInputSequence.inputs[0].inputType=7;
  expect(()=>applyCnBossReleaseScope(input)).toThrow('位移攻击暂缓');
  draft.actionDrafts[0].skillId=10101014;
  expect(inspectCnBossReleaseActions({planning:draft.cnPlanning,actions:draft.actionDrafts,teamSlots:draft.teamSlots}).join()).toContain('暂缓');
});

it('initializes blank-team and regular fixed-boss drafts with preserved schema and 0ms default targetAvailableAtMs (including public-beta mode)',async()=>{
  const base=createWorkbenchScenarioDraftSnapshot();
  const blank=createCnBossReleaseDraft(base,'blank-team');
  expect(blank.durationMs).toBe(30000);
  expect(blank.teamSlots.every(slot=>slot.characterId===null)).toBe(true);
  expect(blank.selection).toMatchObject({characterId:null,skillId:null});
  expect(blank.actionDrafts).toEqual([]);
  expect(blank.projectTransport.cnBossScenario).toEqual({
    scopeId:CN_BOSS_RELEASE_SCOPE.id,enemyMoves:false,enemyAttacks:false,defaultHit:true,initialDistanceMeters:2,
  });
  expect(blank.projectTransport.cnPlanningReferenceBaseline.targetAvailableAtMs).toBeUndefined();

  const eq=createCnBossReleaseDraft(base,'eq');
  expect(eq.teamSlots[0].characterId).toBe(101010);
  expect(eq.actionDrafts.length).toBeGreaterThan(0);
  expect(eq.projectTransport.cnBossScenario).toEqual({
    scopeId:CN_BOSS_RELEASE_SCOPE.id,enemyMoves:false,enemyAttacks:false,defaultHit:true,initialDistanceMeters:2,
  });
  const scopedEq=applyCnBossReleaseScope(inputFor(eq));
  expect(scopedEq.cnCombatContract.targetAvailableAtMs).toBe(0);
  expect(scopedEq.project.metadata.cnBossScenario).toEqual({
    scopeId:CN_BOSS_RELEASE_SCOPE.id,enemyMoves:false,enemyAttacks:false,defaultHit:true,initialDistanceMeters:2,targetAvailableAtMs:0,
  });

  vi.stubEnv('MODE','cn-boss-public-beta');
  vi.resetModules();
  try{
    const [{CN_BOSS_RELEASE_SCOPE:pbScope,CN_PUBLIC_BETA_QUICK_START_EXAMPLE_ID:pbQuickStartId,createCnBossReleaseDraft:createPbDraft,inspectCnBossReleaseActions:inspectPbActions},{createWorkbenchScenarioDraftSnapshot:createPbSnapshot},{createCnPlanningWorkerRuntime},{loadCnCharacterRuntimeSource},{CN_PUBLIC_BETA_SOURCE_ID},{CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL}]=await Promise.all([
      import('../../domain/cnBossRelease'),
      import('../../domain/workbenchDraftStorage'),
      import('../../features/workbench/cnPlanningWorkerRuntime'),
      import('../../data/cnCharacterRuntimeSource'),
      import('../../simulation/compiler/cnSourceSnapshot'),
      import('../../domain/cnCharacterPlanning'),
    ]);
    const pbBase=createPbSnapshot();
    const pbBlank=createPbDraft(pbBase,'blank-team');
    expect(pbBlank.teamSlots.every(slot=>slot.characterId===null)).toBe(true);
    expect(pbBlank.actionDrafts).toEqual([]);
    expect(pbBlank.projectTransport.cnBossScenario).toEqual({
      scopeId:pbScope.id,enemyMoves:false,enemyAttacks:false,defaultHit:true,initialDistanceMeters:2,
    });
    const pbEq=createPbDraft(pbBase,'eq');
    expect(pbEq.teamSlots[0].characterId).toBe(101010);
    expect(pbEq.actionDrafts).toHaveLength(1);
    expect(pbEq.actionDrafts[0]).toMatchObject({actorCharacterId:101010,skillId:10101012,startMs:0});
    expect(pbEq.projectTransport.cnBossScenario).toEqual({
      scopeId:pbScope.id,enemyMoves:false,enemyAttacks:false,defaultHit:true,initialDistanceMeters:2,
    });

    // Rev13 §5.6 public-beta 3-hero quick-start baseline executes legally end-to-end with ordinaryCritical=2
    expect(pbQuickStartId).toBe('team-baseline');
    const pbTeam=createPbDraft(pbBase,pbQuickStartId);
    expect(pbTeam.teamSlots.map(slot=>slot.characterId)).toEqual([112002,101010,109002]);
    expect(pbTeam.actionDrafts.length).toBeGreaterThanOrEqual(5);
    expect(inspectPbActions({planning:pbTeam.cnPlanning,actions:pbTeam.actionDrafts,teamSlots:pbTeam.teamSlots})).toEqual([]);
    const sources=new Map(await Promise.all([112002,101010,109002].map(async id=>[id,await loadCnCharacterRuntimeSource(id,CN_PUBLIC_BETA_SOURCE_ID)])));
    const petSource500537=JSON.parse(readFileSync(`src/data/generated/cn-pet-sources/${CN_PUBLIC_BETA_SOURCE_ID}/pet-source-500537.json`,'utf8'));
    const worker=createCnPlanningWorkerRuntime({
      loadCharacterSource:async id=>sources.get(Number(id)),
      loadPetSource:async id=>Number(id)===500537?petSource500537:null,
    });
    const baseline={...CN_PLANNING_REFERENCE_BASELINE,...pbTeam.projectTransport.cnPlanningReferenceBaseline,nativePanel:1,ordinaryCritical:CN_NEW_SCENARIO_DEFAULT_ORDINARY_CRITICAL};
    const baselinesByCharacter=Object.fromEntries([112002,101010,109002].map(id=>[id,{...baseline}]));
    const petDeployments=[{ownerActorId:'actor-109002',petId:500537,petLevel:30,initialSp:100,signatureLevel:1}];
    const res=await worker({
      kind:'cn-planning',
      resultMode:'full',
      bossScope:true,
      options:{
        planning:pbTeam.cnPlanning,
        actions:pbTeam.actionDrafts,
        teamSlots:pbTeam.teamSlots,
        observationMs:pbTeam.durationMs,
        baseline,
        baselinesByCharacter,
        petDeployments,
        initialActorId:'actor-112002',
      },
    });
    expect(res.ok,res.error).toBe(true);
    expect(res.report.damageCurve.total).toBeGreaterThan(0);
    expect(res.report.damageAttribution.conservation.ok).toBe(true);
    expect(res.report.damageAttribution.critMode).toBe('expected');
    expect(res.report.nonCriticalReference.total).toBeGreaterThan(0);
  }finally{
    vi.unstubAllEnvs();
    vi.resetModules();
  }
}, 30000);
