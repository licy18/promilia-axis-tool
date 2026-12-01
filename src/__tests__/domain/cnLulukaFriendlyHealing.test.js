import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import luluka from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const sources=[luluka,xiaoyu,misa].map(raw=>createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]));
function run({skillLevel=1,injured=false,grade=0,firstPassiveStartup=0,entrySkillId=10800201}={}){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:grade>0?1:0,firstPassiveStartup,skillLevel,initialEnergy:0,actorMaxHp:10000,grade};
  const options={planning,teamSlots:[{characterId:108002},{characterId:101010},{characterId:107002}],baseline,
    baselinesByCharacter:{108002:baseline,101010:{...baseline,nativePanel:0,grade:0,actorMaxHp:20000},107002:{...baseline,nativePanel:0,grade:0,actorMaxHp:15000}},actions:[
      createCnPlanningActionDraft({catalog,id:'lulu-entry',characterId:108002,skillId:entrySkillId,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:108002,targetCharacterId:101010,startMs:6000}),
      createCnPlanningActionDraft({catalog,id:'xiaoyu-E',characterId:101010,skillId:10101012,startMs:14000}),
    ]};
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources));
  if(injured)input.cnCombatContract.actorHpBaselines['actor-101010'].initialHp=10000;
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return {result,report:createCnResultReport(result)};
}
it('executes full-HP ally healing and receive-heal events without activating grade-gated SP at grade zero',()=>{
  const {report}=run();writeFileSync('work/cn-team-switch/luluka-heal-first-result.json',JSON.stringify(report,null,2));
  expect(report.pendingDamageActions).toEqual([]);
  const healing=report.effects.actorHealing.filter(event=>event.elementId===108002071&&event.actorId==='actor-101010');
  expect(healing).toHaveLength(6);expect(healing.every(event=>event.generated===600&&event.appliedHealing===0&&event.overHeal===600)).toBe(true);
  expect(report.effects.actorHealing.some(event=>event.actorId==='actor-107002')).toBe(false);
  expect(report.effects.layers.filter(event=>event.kind==='native-receive-heal-event')).toHaveLength(report.effects.actorHealing.length);
  expect(report.effects.layers.some(event=>event.kind==='native-party-receive-heal-trigger'&&event.passed)).toBe(false);
  expect(report.effects.ownSpRecovery.every(event=>!event.admitted&&event.delta===0)).toBe(true);
  expect(report.effects.sourceBuffs.some(event=>event.operation==='apply'&&event.effectId.includes('ast_108002291.'))).toBe(false);
  expect(report.deltas.some(delta=>delta.actionId==='swap:exit'&&delta.trackKey==='enemyHpDamage')).toBe(false);
  expect(parseCnHeadlessReport(report)).toBe(report);expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('uses the source grade-six Buff branch without activating the uniformly unwired second passive',()=>{
  const {report}=run({grade:6});
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.effects.layers.some(event=>event.elementId===480066002&&event.parentElementId===480066003)).toBe(true);
  expect(report.effects.layers.some(event=>event.elementId===108002118&&event.parentElementId===108002111)).toBe(false);
  expect(report.effects.sourceBuffs.some(event=>event.operation==='apply'&&event.effectId.includes('ast_108002291.'))).toBe(true);
  expect(report.passiveStartup.some(event=>[event.skillId,event.controlId].includes(10800262))).toBe(false);
},30000);
it('shares grade-two callback cooldown and follows the actual Self-inherited qualification marker',()=>{
  const {report}=run({grade:2,firstPassiveStartup:1});
  writeFileSync('work/cn-team-switch/luluka-grade2-sp-result.json',JSON.stringify(report,null,2));
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.passiveStartup.some(event=>[event.skillId,event.controlId].includes(10800261))).toBe(true);
  expect(report.passiveStartup.some(event=>[event.skillId,event.controlId].includes(10800262))).toBe(false);
  const callbacks=report.effects.layers.filter(event=>event.kind==='native-party-receive-heal-trigger'&&event.passed);
  expect(callbacks).toHaveLength(6);
  expect(report.effects.layers.some(event=>event.kind==='native-party-receive-heal-trigger'&&event.reason==='cooldown')).toBe(true);
  const gains=report.effects.ownSpRecovery.filter(event=>event.elementId===480066000&&event.actorId==='actor-108002');
  const exit=report.playerSwitchExits.exits.find(event=>event.requestId==='swap').leftAtMs;
  expect(gains).toHaveLength(6);expect(gains.every(event=>event.admitted===(event.timeMs<exit)&&event.delta===(event.timeMs<exit?5:0))).toBe(true);
  const receiving=report.effects.ownSpRecovery.filter(event=>event.elementId===480066000&&event.actorId==='actor-101010');
  expect(receiving).toHaveLength(6);expect(receiving.every(event=>event.admitted&&event.amount===5&&event.delta===5)).toBe(true);
  expect(report.effects.ownSpRecovery.filter(event=>event.elementId===480066000&&event.actorId==='actor-107002').every(event=>!event.admitted&&event.delta===0)).toBe(true);
  expect(report.effects.layers).toContainEqual(expect.objectContaining({kind:'native-source-element-inherited',elementId:108002108,inheritType:1,targetEntityId:'actor-101010'}));
  expect(report.effects.layers).toContainEqual(expect.objectContaining({kind:'native-inherited-owner-exit-clear',elementId:108002108,targetEntityId:'actor-108002',timeMs:exit}));
},30000);
it('keeps the existing first-passive E summons working together with the new leave healer in one team core',()=>{
  const {report}=run({firstPassiveStartup:1,entrySkillId:10800212});
  writeFileSync('work/cn-team-switch/luluka-heal-passive-result.json',JSON.stringify(report,null,2));
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.summonedItems.filter(item=>item.unitId===480068)).toHaveLength(1);
  expect(report.effects.actorHealing.some(event=>event.elementId===108002071)).toBe(true);
},30000);
it('uses the actual receiver MAXHP and inherited level override for injured-party healing',()=>{
  const {report}=run({skillLevel:12,injured:true});
  const healing=report.effects.actorHealing.filter(event=>event.elementId===108002071&&event.actorId==='actor-101010');
  expect(healing).toHaveLength(6);expect(healing.every(event=>event.generated===1260&&event.appliedHealing===1260)).toBe(true);
  expect(healing.at(-1).afterHp).toBe(17560);
},30000);
