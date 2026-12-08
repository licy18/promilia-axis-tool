import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
const source=createImmutableRuntimeSource(JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107001.json','utf8')),
  d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]);
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
function makeInput(early,overrides={}){
  const actions=[createCnPlanningActionDraft({catalog,id:'E',characterId:107001,skillId:10700112,startMs:0})];
  if(early)actions.push(createCnPlanningActionDraft({catalog,id:'before-hit',characterId:107001,skillId:10700113,startMs:40}));
  return applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:107001}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100,...overrides},actions},source));
}
function run(early,overrides={}){
  const input=makeInput(early,overrides);
  return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
}
it('compiles the real 60ms Own Zero into the actual main skill and settles its HP without a fabricated lifetime delay',()=>{
  const report=run(false);
  expect(report.actions.map(row=>row.skillId)).toEqual([10700112,10700142]);
  expect(report.triggeredSkillCasts).toMatchObject([{triggerPhase:'zero',timeMs:60,skillId:10700142,executionStatus:'expanded-action',
    currentSlot:3,considerInterrupt:false,castCommand:'SkillStop',costHint:false,lockSkillCast:true}]);
  expect(report.totals.enemyHpDamage).toBeGreaterThan(0);expect(report.totals.enemyToughnessDamage).toBeGreaterThan(0);
  expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
  expect(report.mainSkillLifecycles.find(row=>row.skillId===10700142)).toMatchObject({sourceConfiguredStopReached:true});
},30000);
it('keeps grade-four mark checks runnable without silently activating the second passive',()=>{
  const actions=[createCnPlanningActionDraft({catalog,id:'E',characterId:107001,skillId:10700112,startMs:0}),
    createCnPlanningActionDraft({catalog,id:'A',characterId:107001,skillId:10700101,startMs:5220}),
    createCnPlanningActionDraft({catalog,id:'Q',characterId:107001,skillId:10700113,startMs:8740})];
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:107001}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:4,firstPassiveStartup:0,initialEnergy:100},actions},source));
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.actions.some(action=>action.skillId===10700162)).toBe(false);
  expect(input.project.actors[0].nativeOwnedSkills.levels).not.toHaveProperty('10700162');
  expect(report.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:107001283,suppressedPassiveSkillId:10700162,
    suppressionPolicy:'uniformly-unwired-second-passive',consumedCount:1}));
  expect(report.pendingDamageActions).toEqual([]);
},30000);
it('does not create the Zero follow-up when an actually allowed Q input interrupts E before its hit',()=>{
  const report=run(true);
  expect(report.actions.map(action=>action.skillId)).toEqual([10700112,10700113]);
  expect(report.triggeredSkillCasts).toEqual([]);
},30000);
it('resolves Zero damage from the declared owned skill or source parent, independently of the triggering E level',()=>{
  const input=makeInput(false,{skillBaseLevels:{10700101:2,10700112:1}});
  const inspect=()=>{
    const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
    return createCnCombatTimelineAdapter({scenario:result.compilation.scenario,contract:input.cnCombatContract})
      .packets.filter(packet=>packet.damage&&packet.sourceIdentity?.skillId===10700142);
  };
  const parentHits=inspect();expect(parentHits.length).toBeGreaterThan(0);
  writeFileSync('work/cn-team-switch/zero-parent-level-proof.json',JSON.stringify({owned:input.project.actors[0].nativeOwnedSkills,
    hits:parentHits.map(packet=>({sourceIdentity:packet.sourceIdentity,useNativeSkillLevel:packet.damage.useNativeSkillLevel}))},null,2));
  const parentLevel=input.project.actors[0].nativeOwnedSkills.levels[10700101];
  expect(parentLevel).not.toBe(input.project.actors[0].nativeOwnedSkills.levels[10700112]);
  expect(parentHits.every(packet=>packet.sourceIdentity.skillLevel===parentLevel&&packet.sourceIdentity.levelSourceSkillId===10700101)).toBe(true);
  input.project.actors[0].nativeOwnedSkills.levels[10700142]=3;
  const ownedHits=inspect();expect(ownedHits.length).toBe(parentHits.length);
  expect(ownedHits.every(packet=>packet.sourceIdentity.skillLevel===3&&packet.sourceIdentity.levelSourceSkillId===10700142)).toBe(true);
},30000);
it.each([40,80,3000])('keeps a switch at %ims authoritative around the 60ms Zero source',timeMs=>{
  const xiaoyu=createImmutableRuntimeSource(JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_101010.json','utf8')),
    d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]);
  const actions=[createCnPlanningActionDraft({catalog,id:'E',characterId:107001,skillId:10700112,startMs:0}),
    {id:'switch',type:'switch',actorCharacterId:107001,targetCharacterId:101010,startMs:timeMs},
    createCnPlanningActionDraft({catalog,id:'target-A',characterId:101010,skillId:10101001,startMs:6000})];
  const options={planning,teamSlots:[{characterId:107001},{characterId:101010}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100},actions};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,[source,xiaoyu]));
  if(timeMs===80){
    expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('executed source skill timeline');
    return;
  }
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'switch',accepted:true,timeMs}));
  expect(report.actions.some(action=>action.skillId===10700142)).toBe(timeMs>60);
  expect(report.triggeredSkillCasts.filter(cast=>cast.skillId===10700142&&cast.castAdmitted)).toHaveLength(timeMs>60?1:0);
  const life=report.mainSkillLifecycles.find(life=>life.skillId===10700142);
  if(life)expect(life).toMatchObject({termination:'source-player-switch-stop',stoppedAtMs:timeMs});
  const wrong={...options,actions:[...actions,createCnPlanningActionDraft({catalog,id:'background-E',characterId:107001,skillId:10700112,startMs:6500})]};
  expect(()=>createCnTeamPlanningInput(wrong,[source,xiaoyu])).toThrow('前台窗口');
},30000);
