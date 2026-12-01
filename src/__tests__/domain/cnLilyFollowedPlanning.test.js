import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import lily from '../../data/generated/cn-character-sources/cnCharacterSource_102001.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import scene from '../../data/cnPlanningSupportedFreeInput.json';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const sources=[lily,xiaoyu].map(raw=>createImmutableRuntimeSource(raw,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]));
function run(skillLevel=1,{returnToLily=false,firstPassiveStartup=0,xiaoyuEStart=14000,removeAura=false}={}){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const options={planning,teamSlots:[{characterId:102001},{characterId:101010}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,firstPassiveStartup,skillLevel},actions:[
      createCnPlanningActionDraft({catalog,id:'lily-A1',characterId:102001,skillId:10200101,startMs:0}),
      createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:102001,targetCharacterId:101010,startMs:6000}),
      ...(returnToLily?[createCnPlanningSwitchDraft({catalog,id:'return',actorCharacterId:101010,targetCharacterId:102001,startMs:10000})]:[]),
      createCnPlanningActionDraft({catalog,id:'terminal',characterId:returnToLily?102001:101010,skillId:returnToLily?10200101:10101012,startMs:xiaoyuEStart}),
    ]};
  let selected=sources;
  // Explicit ablation only: this baseline still reports the missing summon.
  // It is not accepted as a complete no-effect simulation.
  if(removeAura){const without={...lily};delete without.summonSource;selected=[without,sources[1]];}
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,selected));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return {report:createCnResultReport(result),result};
}
it('executes the actual FollowedItem ally aura and finite cleanup on the same team Buff timeline',()=>{
  const {report}=run();
  writeFileSync('work/cn-team-switch/lily-followed-first-result.json',JSON.stringify(report,null,2));
  expect(report.pendingDamageActions.filter(row=>row.actionId==='swap:exit')).toEqual([]);
  const reduction=report.effects.layers.filter(event=>event.kind==='native-property-layer-injection'&&event.elementId===480122004);
  expect(reduction.length).toBeGreaterThan(0);
  expect(reduction.every(event=>event.attributeId===22&&event.valueRaw===1900&&event.levelBinding.effectiveLevel===1)).toBe(true);
  expect(reduction.some(event=>event.actorId==='actor-102001'&&event.targetEntityId==='actor-101010')).toBe(true);
  expect(report.effects.layers.some(event=>event.kind==='native-timed-specific-filter'&&event.elementId===480122006)).toBe(true);
  expect(report.deltas.some(event=>event.actionId==='swap:exit'&&event.trackKey==='enemyHpDamage')).toBe(false);
  expect(parseCnHeadlessReport(report)).toBe(report);expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('follows the actual new foreground member with first passives enabled and stops injecting into an entity that has left',()=>{
  const {report}=run(1,{returnToLily:true,firstPassiveStartup:1});
  expect(report.pendingDamageActions).toEqual([]);
  const gains=report.effects.layers.filter(event=>event.kind==='native-property-layer-injection'&&event.elementId===480122004);
  expect(gains.some(event=>event.targetEntityId==='actor-102001'&&event.timeMs>=10000)).toBe(true);
  const exit=report.playerSwitchExits.exits.find(exit=>exit.actorId==='actor-101010');
  expect(gains.filter(event=>event.targetEntityId==='actor-101010').every(event=>event.timeMs<exit.leftAtMs)).toBe(true);
},30000);
it('keeps the native mitigation Buff out of outgoing damage while the receiving hero attacks inside its lifetime',()=>{
  const current=run(1,{xiaoyuEStart:8000}),without=run(1,{xiaoyuEStart:8000,removeAura:true});
  expect(current.report.effects.layers.some(event=>event.elementId===480122004&&event.timeMs<8000)).toBe(true);
  expect(current.report.pendingDamageActions).toEqual([]);expect(without.report.pendingDamageActions.length).toBeGreaterThan(0);
  const damage=report=>report.deltas.filter(delta=>delta.actionId==='terminal'&&delta.trackKey==='enemyHpDamage').map(delta=>delta.delta);
  expect(damage(current.report).length).toBeGreaterThan(0);expect(damage(current.report)).toEqual(damage(without.report));
},30000);
it('inherits the creating leave skill level for Item Buff parameters instead of the raw 3000 default',()=>{
  const {report}=run(12),reduction=report.effects.layers.filter(event=>event.kind==='native-property-layer-injection'&&event.elementId===480122004);
  expect(reduction.length).toBeGreaterThan(0);
  expect(reduction.every(event=>event.valueRaw===3000&&event.levelBinding.effectiveLevel===12)).toBe(true);
},30000);
it('replaces the old parent children on every Cover refresh and leaves no mitigation after native cleanup',()=>{
  const {report,result}=run(),events=report.effects.layers.filter(event=>event.kind==='native-property-layer-injection'&&event.elementId===480122004&&event.targetEntityId==='actor-101010');
  expect(events.length).toBeGreaterThan(2);
  for(const event of events){
    const active=resolveActiveEffectsAt(result.simulation.effectTimeline,event.timeMs,{targetKind:'actor',targetId:'actor-101010',
      calculatorOnly:true,settlingSourceSequencePath:[...event.sourceSequencePath,1]});
    const value=active.flatMap(effect=>effect.modifiers??[]).filter(modifier=>modifier.attributeId===22).reduce((sum,modifier)=>sum+modifier.valueRaw,0);
    expect(value).toBe(1900);
  }
  const last=report.effects.layers.filter(event=>event.kind==='native-timed-specific-filter').at(-1);
  const after=resolveActiveEffectsAt(result.simulation.effectTimeline,last.timeMs+20,{targetKind:'actor',targetId:'actor-101010',calculatorOnly:true});
  expect(after.some(effect=>effect.modifiers?.some(modifier=>modifier.attributeId===22))).toBe(false);
},30000);

it('shares the actual grade-two Lily exit wind bonus with the entering hero',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,maxHp:1000000,initialEnergy:100,ordinaryCritical:0};
  const draft=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const actions=[draft('open',102001,10200101,0),
    createCnPlanningSwitchDraft({catalog,id:'to-yu',actorCharacterId:102001,targetCharacterId:101010,startMs:6000}),
    draft('early',101010,10101012,9500),draft('late',101010,10101012,40000)];
  const replay=neutral=>{
    const data=neutral?structuredClone(lily):lily;
    if(neutral)for(const o of [...data.objects,...data.gradeSource.objects])if(o.data.fields.elementConfigId===102001404){
      const f=o.data.fields;f.formulaParams.fields.formulaParamValues[0]=f.functionParams[0]=0;
    }
    const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:102001},{characterId:101010}],observationMs:55000,
      initialActorId:'actor-102001',baseline,baselinesByCharacter:{102001:{...baseline,grade:2},101010:{...baseline,firstPassiveStartup:0}},actions},
      [data,xiaoyu],undefined,scene.cnCombatContract.automaticBulletBirths));
    return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  };
  const actual=replay(false),zero=replay(true);
  expect(actual.mainSkillLifecycles.some(l=>l.actionId==='to-yu:exit'&&l.controlId===10200122)).toBe(true);
  const deliveries=actual.effects.layers.filter(e=>e.elementId===102001404&&e.teamProperty&&e.applied&&
    ['native-player-property-execution','native-property-layer-injection'].includes(e.kind));
  expect(deliveries.filter(e=>!e.teamProperty.copiedToHero)).toHaveLength(1);
  expect(deliveries.filter(e=>e.teamProperty.copiedToHero).map(e=>e.targetEntityId).sort()).toEqual(['actor-101010','actor-102001']);
  expect(deliveries.every(e=>e.valueRaw===1500&&e.actorId==='actor-102001'&&e.actionId==='to-yu:exit')).toBe(true);
  const hp=(r,id)=>r.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0);
  expect(hp(actual,'early')).toBeGreaterThan(hp(zero,'early'));expect(hp(actual,'late')).toBe(hp(zero,'late'));
  expect(actual.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(zero.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
  expect(actual.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/lily-owned-share-exit-proof.json',JSON.stringify({actions,deliveries,
    early:[hp(actual,'early'),hp(zero,'early')],late:[hp(actual,'late'),hp(zero,'late')]},null,2)+'\n');
},60000);
