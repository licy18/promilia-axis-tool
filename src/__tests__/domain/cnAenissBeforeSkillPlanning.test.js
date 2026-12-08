import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import kata from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import scene from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {compileCnActionProgramInputs} from '../../simulation/compiler/compileCnActionProgramInputs';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

it('runs actual Aeniss first-passive BeforeSkill and chooses only the admitted conditional track child',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId:112002}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100},
    actions:[createCnPlanningActionDraft({catalog,id:'E',characterId:112002,skillId:11200212,startMs:0})]},source));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),compiled=core.compile({project:input.project,cnCombatContract:input.cnCombatContract});
  const runs=compileCnActionProgramInputs({scenario:compiled.scenario,binding:input.cnCombatContract.automaticActionPrograms,contract:input.cnCombatContract});
  expect(runs[0].initialTrackGroups.locked).toBe(true);
  expect(runs[0].initialTrackGroups.sources).toHaveLength(1);
  expect(runs[0].initialTrackGroups.sources[0]).toMatch(/ast_11200241[34]\.asset\|0$/);
  const result=core.simulate(compiled),report=createCnResultReport(result);
  const conditions=report.effects.layers.filter(event=>event.kind==='native-conditional-buff-injection'&&event.elementId===112002415);
  expect(conditions).toHaveLength(2);expect(conditions.filter(event=>event.passed)).toHaveLength(1);
  expect(report.effects.layers.some(event=>event.kind==='native-before-skill-trigger'&&event.elementId===112002412&&event.applied)).toBe(true);
  expect(report.pendingDamageActions).toEqual([]);
  const lightHits=report.effects.commonMarkHits.filter(hit=>hit.kind==='light-held');
  expect(lightHits).toHaveLength(1);
  expect(lightHits[0]).toMatchObject({timeMs:720,enemyHpDamage:15,sourceIdentity:{nativeSkillId:11200212}});
  const hp=report.deltas.filter(row=>row.trackKey==='enemyHpDamage');
  const children=hp.filter(row=>row.hitKey.includes(':summon:'));
  // The accepted shared-bullet clock already defers these by one native tick;
  // the saved pre-Break core produces exactly the same four current results.
  expect(children.map(row=>[row.timeMs,row.delta])).toEqual([[1460,225],[1620,152],[1720,152],[1820,152]]);
  expect(report.totals.enemyHpDamage-lightHits.reduce((sum,hit)=>sum+hit.enemyHpDamage,0)-children.reduce((sum,row)=>sum+row.delta,0)).toBe(84);
  expect(report.totals.enemyHpDamage).toBe(780);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);

function teamAttackBuff(grade,{neutral=false,shortParent=false}={}){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1,maxHp:1000000,ordinaryCritical:0};
  const draft=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const actions=[draft('open',112002,11200212,0),createCnPlanningSwitchDraft({catalog,id:'to-yu',actorCharacterId:112002,targetCharacterId:101010,startMs:6000}),
    draft('early',101010,10101012,9500),draft('late',101010,10101012,40000)];
  const data=neutral||shortParent?structuredClone(source):source,elementId=grade===0?112002123:112002405,parentId=grade===0?112002419:112002420;
  for(const o of data.objects){
    const f=o.data.fields;
    if(neutral&&f.elementConfigId===elementId)f.formulaParams.fields.formulaParamValues[0]=f.functionParams[0]=0;
    if(shortParent&&f.elementConfigId===parentId)f.time=3500; // Deliberate lifetime-only fixture, not client data.
  }
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:112002},{characterId:101010}],observationMs:55000,
    initialActorId:'actor-112002',baseline,baselinesByCharacter:{112002:{...baseline,grade},101010:{...baseline,firstPassiveStartup:0}},actions},
  [data,xiaoyu],undefined,scene.cnCombatContract.automaticBulletBirths));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return {result,report:createCnResultReport(result),actions,elementId};
}
const hp=(report,id)=>report.deltas.filter(d=>d.actionId===id&&d.trackKey==='enemyHpDamage').reduce((n,d)=>n+d.delta,0);

it.each([[0,112002123,1200],[1,112002405,3000]])('shares the actual Aeniss E owned attack property at grade %i', (grade,id,valueRaw)=>{
  const {report,actions}=teamAttackBuff(grade),neutral=teamAttackBuff(grade,{neutral:true}).report;
  const deliveries=report.effects.layers.filter(e=>e.elementId===id&&e.teamProperty&&e.applied&&
    ['native-player-property-execution','native-property-layer-injection'].includes(e.kind));
  expect(deliveries.filter(e=>!e.teamProperty.copiedToHero)).toHaveLength(1);
  expect(deliveries.filter(e=>e.teamProperty.copiedToHero).map(e=>e.targetEntityId).sort()).toEqual(['actor-101010','actor-112002']);
  expect(deliveries.every(e=>e.valueRaw===valueRaw&&e.actionId==='open'&&e.timeMs===0)).toBe(true);
  expect(hp(report,'early')).toBeGreaterThan(hp(neutral,'early'));expect(hp(report,'late')).toBe(hp(neutral,'late'));
  expect(report.deltas.filter(d=>d.trackKey!=='enemyHpDamage')).toEqual(neutral.deltas.filter(d=>d.trackKey!=='enemyHpDamage'));
  expect(report.pendingDamageActions).toEqual([]);
  writeFileSync(`work/cn-team-switch/aeniss-owned-share-grade-${grade}.json`,JSON.stringify({actions,deliveries,
    early:[hp(report,'early'),hp(neutral,'early')],late:[hp(report,'late'),hp(neutral,'late')]},null,2)+'\n');
},60000);

it('only removes the local owned copy when the original Hero parent expires early',()=>{
  const {result,report,elementId}=teamAttackBuff(0,{shortParent:true}),timeline=result.simulation.effectTimeline;
  const copies=report.effects.layers.filter(e=>e.elementId===elementId&&e.teamProperty&&e.applied),key=copies[0].sourceKey;
  const at=(id,timeMs)=>resolveActiveEffectsAt(timeline,timeMs,{targetKind:'actor',targetId:id,calculatorOnly:true})
    .some(e=>e.effectId===`cn-native-counter:${key}`);
  const removed=report.effects.layers.filter(e=>e.elementId===elementId&&e.kind==='native-owned-buff-remove');
  const expiry=report.effects.layers.find(e=>e.kind==='native-element-expiry'&&e.elementId===112002419);
  const playerId=report.sourcePlayer.policy.id;
  expect(copies[0].teamProperty.playerId).toBe(playerId);
  expect(expiry).toMatchObject({timeMs:3520});
  expect(removed).toEqual([expect.objectContaining({targetEntityId:'actor-112002',timeMs:expiry.timeMs})]);
  expect(at('actor-112002',3000)).toBe(true);expect(at('actor-112002',5500)).toBe(false);
  expect(at('actor-101010',5500)).toBe(true);expect(at(playerId,5500)).toBe(true);
  expect(at('actor-101010',40000)).toBe(false);expect(at(playerId,40000)).toBe(false);
},60000);

it('keeps the renewed Player and Hero copies past the old deadline after a real cooldown-aided recast',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,initialEnergy:100,firstPassiveStartup:1,maxHp:1000000};
  const draft=(id,characterId,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const swap=(id,actorCharacterId,targetCharacterId,startMs)=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId,targetCharacterId,startMs});
  const actions=[draft('aeniss-first',112002,11200212,0),swap('to-kat',112002,108005,6000),draft('kat-shield',108005,10800513,9500),
    swap('back',108005,112002,16000),draft('aeniss-refresh',112002,11200212,23020)];
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:112002},{characterId:108005}],observationMs:55000,
    initialActorId:'actor-112002',baseline,actions},[source,kata],undefined,scene.cnCombatContract.automaticBulletBirths));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  const cd=report.effects.cooldownModifications.filter(e=>e.elementId===108005180&&e.actorId==='actor-112002');
  expect(cd).toEqual([expect.objectContaining({timeMs:9520,slot:3,value:-1})]);
  const originals=report.effects.layers.filter(e=>e.elementId===112002123&&e.kind==='native-player-property-execution'&&e.applied);
  expect(originals.map(e=>[e.actionId,e.timeMs])).toEqual([['aeniss-first',0],['aeniss-refresh',23020]]);
  const playerId=report.sourcePlayer.policy.id;
  expect(originals.every(e=>e.targetEntityId===playerId)).toBe(true);
  const activeAt=(id,timeMs)=>resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,{targetKind:'actor',targetId:id,calculatorOnly:true})
    .filter(e=>e.effectId===`cn-native-counter:${originals[0].sourceKey}`).map(e=>e.sourceActionId);
  const histories=['actor-112002','actor-108005',playerId].map(id=>({id,
    before:activeAt(id,23000),afterOldExpiry:activeAt(id,26000),afterNewExpiry:activeAt(id,50000)}));
  for(const h of histories){
    expect(h.before).toEqual(['aeniss-first']);expect(h.afterOldExpiry).toEqual(['aeniss-refresh']);expect(h.afterNewExpiry).toEqual([]);
  }
  const cleared=report.effects.layers.filter(e=>e.elementId===112002123&&e.kind==='native-owned-buff-remove');
  expect(cleared.map(e=>[e.timeMs,e.targetEntityId])).toEqual([[23020,'actor-112002'],[47020,'actor-112002']]);
  expect(report.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/aeniss-owned-share-refresh.json',JSON.stringify({actions,cd,originals,cleared,histories},null,2)+'\n');
},60000);
