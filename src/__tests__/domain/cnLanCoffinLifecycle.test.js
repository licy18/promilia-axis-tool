import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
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
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const immutable=raw=>createImmutableRuntimeSource(raw,data=>[
  data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,data.sourceTables,data.roster,data.summonSource,data.gradeSource]);
const sources=[lan,xiaoyu,misa].map(immutable);
function run({firstSkillId=10101412,skillLevel=1,grade=0,replace=false,initialEnergy=100,switchMs=6000,thirdMember=false,returnCore=false,
  targetDefense=0,firstPassiveStartup=0,axis=null,zeroUpgrade=false,observationMs}={}){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const teamSources=thirdMember?[...sources]:sources.slice(0,2);
  if(zeroUpgrade){
    const clone=structuredClone(lan),child=clone.summonSource.objects.find(o=>o.data.fields.elementConfigId===(grade>=6?101014141:101014128));
    const f=child.data.fields;f.functionParams[0]=f.formulaParams.fields.formulaParamValues[0]=0;
    teamSources[0]=immutable(clone);
  }
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs,
    teamSlots:[{characterId:101014},{characterId:101010},...(thirdMember?[{characterId:107002}]:[])],baseline:{...CN_PLANNING_REFERENCE_BASELINE,firstPassiveStartup,grade,
      nativePanel:grade>0?1:0,skillLevel,initialEnergy,targetDefense},actions:axis?axis(catalog):[
      createCnPlanningActionDraft({catalog,id:'lan-E',characterId:101014,skillId:firstSkillId,startMs:0}),
      ...(replace?[createCnPlanningActionDraft({catalog,id:'lan-Q',characterId:101014,skillId:10101413,startMs:4000})]:[]),
      createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:101014,targetCharacterId:101010,startMs:replace?12000:switchMs}),
      createCnPlanningActionDraft({catalog,id:'xiaoyu-E',characterId:101010,skillId:10101012,startMs:replace?18000:14000}),
    ],baselinesByCharacter:Object.fromEntries([101010,...(thirdMember?[107002]:[])].map(id=>[id,{...CN_PLANNING_REFERENCE_BASELINE,
      firstPassiveStartup:0,grade:0,nativePanel:0,skillLevel,initialEnergy,targetDefense}]))},teamSources));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  return returnCore?{report,result}:report;
}
const lanSkill=(catalog,id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:Math.floor(skillId/100),skillId,startMs,
  ...(skillId%100===1?{normalInputMode:'tap'}:{})});
const toXiaoyu=(catalog,startMs,id='swap')=>createCnPlanningSwitchDraft({catalog,id,actorCharacterId:101014,targetCharacterId:101010,startMs});
const upgradeAxis=catalog=>[lanSkill(catalog,'lan-E',10101412,0),toXiaoyu(catalog,6000),lanSkill(catalog,'xiaoyu-E',10101012,14000),
  lanSkill(catalog,'xiaoyu-after-death',10101001,23000),lanSkill(catalog,'xiaoyu-expired',10101012,37000)];
const buffGrants=(report,id)=>report.effects.layers.filter(e=>e.elementId===id&&e.kind==='native-property-layer-injection'&&e.applied);
const upgradeStats=(result,childId)=>result.simulation.effectTimeline.events.filter(e=>e.effectId?.includes(`ast_${childId}.asset`)).map(e=>
  ({type:e.type,timeMs:e.timeMs,targetId:e.targetId,stackBefore:e.stackBefore,stackAfter:e.stackAfter,
    expiresAtMs:e.after?.sourceIdentity?.elementLifetime?.expiresAtMs}));
const damageByAction=(report,id)=>report.deltas.filter(e=>e.actionId===id&&e.trackKey==='enemyHpDamage').reduce((n,e)=>n+e.delta,0);
it('executes actual birth and periodic damage through the team core and preserves the source owner after switching',()=>{
  const report=run();
  writeFileSync('work/cn-team-switch/coffin-current-core-result.json',JSON.stringify(report,null,2));
  const births=report.effects.layers.filter(event=>event.kind==='native-coffin-born');
  expect(births).toHaveLength(1);expect(births[0].actorId).toBe('actor-101014');
  const freeze=report.effects.freeze.filter(event=>event.sourceKey.includes('ast_101014066.'));
  expect(freeze.some(event=>event.kind==='actor'&&event.id===births[0].instanceId)).toBe(true);
  expect(freeze.some(event=>event.kind==='actor'&&event.id==='actor-101014')).toBe(false);
  expect(freeze.some(event=>event.kind==='enemy')).toBe(true);
  expect(report.unhandled.targetEffects.some(event=>event.elementId===101014066)).toBe(false);
  expect(report.unhandled.targetEffects).toEqual([]);
  expect(report.unhandled.bullets.some(event=>event.reason==='bullet-own-element-binding-required')).toBe(false);
  const casts=report.effects.layers.filter(event=>event.kind==='native-coffin-cast-request');
  expect(casts[0]).toMatchObject({slot:5,skillId:48014101,actorId:'actor-101014',executionPending:false});
  expect(report.deltas.some(delta=>delta.actionId==='lan-E'&&delta.trackKey==='enemyHpDamage'&&delta.hitKey.includes(':coffin:'))).toBe(true);
  expect(casts.some(event=>event.timeMs>6000&&event.actorId==='actor-101014')).toBe(true);
  expect(casts.find(event=>event.skillId===48014103).timeMs).toBe(3240);
  // CommonSummonAgent also uses cached localDelta during the incoming Cull.
  expect(report.summonedItems.find(item=>item.unitId===480141).destroyedAtMs).toBe(22100);
  expect(report.effects.sourceBuffs.some(event=>event.operation==='apply'&&event.targetId==='actor-101014'&&event.effectId.includes('ast_480141024.'))).toBe(true);
  expect(report.pendingDamageActions.filter(event=>event.actionId==='lan-E')).toEqual([]);
  expect(report.summonedItems.find(item=>item.unitId===480141).observationIncomplete).toBe(false);
  expect(report.wholeCharacterAccepted).toBe(false);
  expect(parseCnHeadlessReport(report)).toBe(report);
  const unbound=structuredClone(report);unbound.pendingDamageActions=[{actionId:'missing-source-action',reason:'summoned-item-observation-incomplete'}];
  expect(parseCnHeadlessReport(unbound)).toBeNull();
  const unknown=structuredClone(report);unknown.pendingDamageActions=[{actionId:'lan-E',reason:'unknown-pending-kind'}];
  expect(parseCnHeadlessReport(unknown)).toBeNull();
},30000);
it.each([[0,101014129,101014128,1000],[6,101014137,101014141,1500]])('shares the actual coffin upgrade attack at chord %i', (grade,parentId,childId,valueRaw)=>{
  const args={grade,thirdMember:true,returnCore:true,axis:upgradeAxis};
  const {report,result}=run(args),control=run({...args,zeroUpgrade:true}).report;
  const ids=['actor-101014','actor-101010','actor-107002'],player='cn-source-player:actor-101014';
  const grants=buffGrants(report,childId),parents=report.effects.layers.filter(e=>e.elementId===parentId&&e.kind==='native-team-buff-application'),
    stats=upgradeStats(result,childId),hp=['xiaoyu-E','xiaoyu-after-death','xiaoyu-expired'].map(id=>[damageByAction(report,id),damageByAction(control,id)]);
  if(process.env.PROMILIA_CAPTURE_LAN_UPGRADE==='1')writeFileSync(`work/cn-team-switch/lan-coffin-upgrade-grade-${grade}-probe.json`,JSON.stringify({
    grants,parents,switches:report.teamSwitches.requests,
    counters:report.effects.counters.filter(e=>[101014086,parentId].includes(e.elementId)),
    stats,hp,death:report.summonedItems.find(i=>i.unitId===480141)?.destroyedAtMs,pending:report.pendingDamageActions},null,2)+'\n');
  expect(grants.some(e=>e.timeMs>6000)).toBe(true);
  const times=[...new Set(grants.map(e=>e.timeMs))];expect(times).toHaveLength(2);
  for(const time of times){
    const copies=grants.filter(e=>e.timeMs===time);
    expect(copies.map(e=>e.targetEntityId)).toEqual(ids);
    expect(copies.every(e=>e.actorId===ids[0]&&e.valueRaw===valueRaw&&e.parentElementId===parentId)).toBe(true);
    expect(parents.filter(e=>e.timeMs===time).map(e=>e.targetEntityId)).toEqual([player,...ids]);
  }
  const death=report.summonedItems.find(i=>i.unitId===480141).destroyedAtMs;
  expect(death).toBeLessThan(23000);
  for(const id of [player,...ids]){
    const changes=stats.filter(e=>e.targetId===id);
    expect(changes.map(e=>e.stackAfter)).toEqual([1,2,0]);
    expect(changes.at(-1).timeMs).toBeGreaterThan(23000);expect(changes.at(-1).timeMs).toBeLessThan(37000);
    if(id!==player)expect(grants.filter(e=>e.targetEntityId===id).map(e=>e.stackAfter)).toEqual([1,2]);
  }
  expect(hp[0][0]).toBeGreaterThan(hp[0][1]);expect(hp[1][0]).toBeGreaterThan(hp[1][1]);
  expect(hp[2][0]).toBe(hp[2][1]);expect(hp[2][0]).toBeGreaterThan(0);
  const nonHp=r=>r.deltas.filter(e=>e.trackKey!=='enemyHpDamage').map(({id,...e})=>e);
  expect(nonHp(report)).toEqual(nonHp(control));
  expect(report.pendingDamageActions).toEqual([]);
},75000);
it('keeps the three-layer party cap across actual E and Q coffin lifetimes',()=>{
  const axis=catalog=>[lanSkill(catalog,'lan-E',10101412,0),toXiaoyu(catalog,6000),
    createCnPlanningSwitchDraft({catalog,id:'return',actorCharacterId:101010,targetCharacterId:101014,startMs:11000}),
    lanSkill(catalog,'lan-Q',10101413,14000),lanSkill(catalog,'lan-E-again',10101412,31000),
    toXiaoyu(catalog,38000,'leave-again'),lanSkill(catalog,'xiaoyu-E',10101012,41000)];
  const {report,result}=run({thirdMember:true,returnCore:true,axis,observationMs:60000});
  const gains=buffGrants(report,101014128),stats=upgradeStats(result,101014128),births=report.effects.layers.filter(e=>e.kind==='native-coffin-born');
  if(process.env.PROMILIA_CAPTURE_LAN_UPGRADE==='1')writeFileSync('work/cn-team-switch/lan-coffin-upgrade-cap.json',JSON.stringify({
    gains,stats,births,coffins:report.summonedItems,parents:report.effects.layers.filter(e=>e.elementId===101014129),pending:report.pendingDamageActions},null,2)+'\n');
  expect(births).toHaveLength(3);
  expect(new Set(gains.map(e=>e.timeMs)).size).toBeGreaterThanOrEqual(4);
  for(const id of ['actor-101014','actor-101010','actor-107002']){
    const rows=stats.filter(e=>e.targetId===id);
    expect(rows.slice(0,4).map(e=>e.stackAfter)).toEqual([1,2,3,3]);
    expect(rows[3].expiresAtMs).toBeGreaterThan(rows[2].expiresAtMs);
    expect(Math.max(...rows.map(e=>e.stackAfter))).toBe(3);
  }
  expect(report.pendingDamageActions).toEqual([]);
},60000);
it('inherits the creating skill level for every Item skill and damage override',()=>{
  const report=run({skillLevel:12});
  writeFileSync('work/cn-team-switch/coffin-level12-core-result.json',JSON.stringify(report,null,2));
  expect(report.effects.layers.filter(event=>event.kind==='native-coffin-cast-request').every(event=>event.skillLevel===12)).toBe(true);
  expect(report.deltas.find(delta=>delta.actionId==='lan-E'&&delta.trackKey==='enemyHpDamage').delta).toBeGreaterThan(600);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);
it('executes the Q birth variant and its two-layer source injection',()=>{
  const report=run({firstSkillId:10101413});
  writeFileSync('work/cn-team-switch/coffin-Q-core-result.json',JSON.stringify(report,null,2));
  expect(report.effects.layers.find(event=>event.kind==='native-coffin-cast-request')).toMatchObject({slot:6,skillId:48014102,executionPending:false});
  expect(report.effects.counters.some(event=>event.elementId===101014086&&event.after>=2)).toBe(true);
  expect(report.deltas.some(delta=>delta.actionId==='lan-E'&&delta.trackKey==='enemyHpDamage'&&delta.timeMs>6000)).toBe(true);
},30000);
it('runs the old capacity-death skill before continuing the replacement coffin',()=>{
  const report=run({replace:true});
  writeFileSync('work/cn-team-switch/coffin-replacement-core-result.json',JSON.stringify(report,null,2));
  expect(report.effects.layers.filter(event=>event.kind==='native-coffin-born')).toHaveLength(2);
  expect(report.effects.layers.some(event=>event.kind==='native-coffin-cast-request'&&event.skillId===48014109)).toBe(true);
  expect(report.effects.layers.some(event=>event.kind==='native-coffin-cast-request'&&event.skillId===48014102)).toBe(true);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);
it('uses the actual grade-two birth skill while keeping the second passive unwired',()=>{
  const report=run({grade:2});
  writeFileSync('work/cn-team-switch/coffin-grade2-core-result.json',JSON.stringify(report,null,2));
  expect(report.effects.layers.find(event=>event.kind==='native-coffin-cast-request')).toMatchObject({slot:7,skillId:48014107,executionPending:false});
  expect(report.passiveStartup.some(event=>event.skillId===10101462||event.controlId===10101462)).toBe(false);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);
it('grants the actual after-skill three SP to each party member after the source hero has switched out',()=>{
  const report=run({grade:2,initialEnergy:0,switchMs:2000,thirdMember:true});
  writeFileSync('work/cn-team-switch/coffin-after-skill-party-sp-result.json',JSON.stringify(report,null,2));
  const callbacks=report.effects.layers.filter(event=>event.kind==='native-item-after-skill-trigger'&&event.passed);
  expect(callbacks.some(event=>event.skillId===48014107&&event.timeMs>2000)).toBe(true);
  // Xiaoyu's incoming star-carry holds the existing Item player, not its CD.
  expect(callbacks.find(event=>event.skillId===48014107).timeMs).toBe(3740);
  const gains=report.effects.ownSpRecovery.filter(event=>event.elementId===101014131&&event.admitted);
  expect(new Set(gains.map(event=>event.actorId))).toEqual(new Set(['actor-101014','actor-101010','actor-107002']));
  expect(gains.every(event=>event.amount===3&&event.delta===3)).toBe(true);
  expect(report.unhandled.actionEffects.some(event=>event.elementId===101014130)).toBe(false);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);
it('applies the grade-six defense reduction to the actual enemy after damage and caps it at three layers',()=>{
  const {report,result}=run({grade:6,returnCore:true,targetDefense:1000});
  writeFileSync('work/cn-team-switch/coffin-grade6-defense-result.json',JSON.stringify(report,null,2));
  const applies=report.effects.targetElements.filter(event=>event.elementId===480141022&&event.kind==='target-property-apply');
  expect(applies.length).toBeGreaterThan(0);expect(Math.max(...applies.map(event=>event.after))).toBe(3);
  expect(applies.every(event=>event.attributeId===3&&event.valueRaw<0)).toBe(true);
  const firstTrigger=report.effects.summonTriggers.find(event=>event.kind==='summoned-item-target-property-trigger'&&event.passed);
  const hpPath=firstTrigger.sourceSequencePath.slice(0,-3);
  const before=resolveActiveEffectsAt(result.simulation.effectTimeline,firstTrigger.timeMs,{targetKind:'enemy',
    targetId:result.compilation.scenario.enemy.id,calculatorOnly:true,settlingSourceSequencePath:hpPath});
  expect(before.some(effect=>effect.effectId.includes('ast_480141022.'))).toBe(false);
  const after=resolveActiveEffectsAt(result.simulation.effectTimeline,applies[0].timeMs,{targetKind:'enemy',
    targetId:result.compilation.scenario.enemy.id,calculatorOnly:true,settlingSourceSequencePath:[...applies[0].sourceSequencePath,Number.MAX_SAFE_INTEGER]});
  expect(after.find(effect=>effect.effectId.includes('ast_480141022.'))?.stacks).toBe(1);
  expect(report.deltas.some(delta=>delta.hitKey===firstTrigger.causedByHitKey&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
  const itemHits=[...new Set(report.effects.summonTriggers.filter(event=>event.passed&&event.damageElementId===480141015&&
    event.eventEntityId!==event.actorId).map(event=>event.causedByHitKey))];
  const coexistCounts=new Map();for(const event of report.effects.summonTriggers.filter(event=>event.passed&&
    event.elementId===480141021&&event.eventEntityId!==event.actorId))coexistCounts.set(event.causedByHitKey,(coexistCounts.get(event.causedByHitKey)??0)+1);
  expect(Math.max(...coexistCounts.values())).toBeGreaterThanOrEqual(2);
  const first=report.deltas.find(delta=>delta.hitKey===itemHits[0]&&delta.trackKey==='enemyHpDamage');
  const next=report.deltas.find(delta=>delta.hitKey===itemHits[1]&&delta.trackKey==='enemyHpDamage');
  expect(next.timeMs).toBeGreaterThan(first.timeMs);expect(next.delta).toBeGreaterThan(first.delta);
  expect(report.bulletSpawns.some(spawn=>spawn.bulletId===480141009)).toBe(true);
  expect(report.unhandled.bullets.some(event=>event.reason==='summoned-shooter-configuration-unbound')).toBe(false);
  const finalHits=new Set(report.effects.targetElements.filter(event=>event.kind==='target-element-admission'&&
    event.elementId===480141016&&event.admitted).map(event=>event.id));
  expect(report.deltas.some(delta=>finalHits.has(delta.hitKey)&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
  expect(report.unhandled.actionEffects.some(event=>event.elementId===480141021)).toBe(false);
  expect(report.passiveStartup.some(event=>event.skillId===10101462||event.controlId===10101462)).toBe(false);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);
it('keeps the actual first passive active and leaves the second passive uniformly unwired',()=>{
  const report=run({firstPassiveStartup:1});
  writeFileSync('work/cn-team-switch/coffin-first-passive-result.json',JSON.stringify(report,null,2));
  expect(report.passiveStartup.some(event=>event.skillId===10101461||event.controlId===10101461)).toBe(true);
  expect(report.passiveStartup.some(event=>event.skillId===10101462||event.controlId===10101462)).toBe(false);
  expect(report.pendingDamageActions.filter(event=>event.actionId==='lan-E')).toEqual([]);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);
