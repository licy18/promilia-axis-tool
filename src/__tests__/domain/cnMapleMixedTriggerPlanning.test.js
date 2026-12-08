import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_199008.json';
import allySource from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {createCnActorSourceTrigger} from '../../simulation/mechanics/cnBeforeSkillTriggers';
import {createCnTriggeredPassiveProgramSession} from '../../simulation/mechanics/cnActionProgramLifecycle';
import {createCnSharedFreezeWorld} from '../../simulation/mechanics/cnFreezeClock';
const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:2,firstPassiveStartup:1,initialEnergy:100,maxHp:1000000};
const action=(id,skillId,startMs,characterId=199008)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
const options=(actions,grade=2)=>({planning,teamSlots:[{characterId:199008}],baseline:{...baseline,grade},actions});
const neutral=()=>{const raw=structuredClone(source);for(const row of [...raw.objects,...raw.gradeSource.objects])if(row.data.fields.elementConfigId===199008413){
  row.data.fields.formulaParams.fields.function_1=1;row.data.fields.formulaParams.fields.formulaParamValues[6]=0;row.data.fields.functionParams[6]=0;}return raw;};
const build=(actions,raw=source,grade=2)=>applyCnBossReleaseScope(createCnCharacterPlanningInput(options(actions,grade),raw));
const simulate=(actions,raw=source,grade=2)=>{const input=build(actions,raw,grade);return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));};
it.each([19900810,19900813])('executes the real chord-two mixed listener and four parallel passive hits after public %s',skillId=>{
  const actions=[action('maple-source',skillId,0)],actual=simulate(actions),control=simulate(actions,neutral());
  writeFileSync(`work/cn-team-switch/maple-${skillId}-real-proof.json`,JSON.stringify({actions,actual,neutral:control},null,2)+'\n');
  expect(parseCnHeadlessReport(actual)).toBe(actual);expect(actual.pendingDamageActions).toEqual([]);
  const casts=actual.effects.layers.filter(row=>row.kind==='native-passive-skill-start');
  expect(casts.length).toBeGreaterThan(0);expect(casts.every(row=>row.skillId===19900842&&row.mainSkillInterrupted===false&&row.skillLevel===1)).toBe(true);
  const extraKeys=new Set(actual.effects.sourceDamageEvents.filter(row=>row.triggerElementId!=null).map(row=>row.hitKey));
  const hp=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&!extraKeys.has(row.hitKey)&&casts.some(cast=>row.hitKey.startsWith(`${cast.id}:frame:`)));
  expect(hp.length).toBe(casts.length*4);expect(hp.every(row=>row.delta>0)).toBe(true);
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(control.totals.enemyHpDamage);
  expect(actual.mainSkillLifecycles).toEqual(control.mainSkillLifecycles);
  expect(actual.actions.some(action=>action.skillId===19900842)).toBe(false);
  expect(actual.wholeCharacterAccepted).toBe(false);
},120000);

it('retains one native 16-millisecond interval for both mixed effects',()=>{
  const element=source.objects.find(object=>object.data.fields.elementConfigId===199008413);
  const runtime=createCnActorSourceTrigger({element,objects:source.objects,formulas:source.formulas,
    skillLogicRows:source.sourceTables.skillsub_logic,controllingHeroReference:true});
  expect(runtime?.controllingHero).toBe(true);
  const event=timeMs=>({id:`hit-${timeMs}`,eventType:2,battleTimeSeconds:timeMs/1000,sourceSequencePath:[timeMs],evaluateTriggerCondition:()=>1});
  const first=runtime.execute(event(0));expect(first.passed).toBe(true);
  expect(first.injections.map(effect=>effect.element?.data.fields.elementConfigId??effect.passiveSkillId)).toEqual([199008414,19900842]);
  expect(runtime.execute(event(15))).toMatchObject({passed:false,reason:'cooldown'});
  expect(runtime.execute(event(16))).toMatchObject({passed:true,count:2});
});

it('follows the actual current teammate, dynamically loads level one, and shares the ten-second cooldown',()=>{
  const actions=[action('maple-H',19900810,0),
    createCnPlanningSwitchDraft({catalog,id:'maple-to-ally',actorCharacterId:199008,targetCharacterId:101008,startMs:4000}),
    action('ally-inside-cd',10100810,6000,101008),action('ally-after-cd',10100810,14000,101008)];
  const make=raw=>applyCnBossReleaseScope(createCnTeamPlanningInput({...options(actions),teamSlots:[{characterId:199008},{characterId:101008}],
    baselinesByCharacter:{199008:baseline,101008:{...baseline,grade:0}}},[raw,allySource]));
  const run=raw=>{const input=make(raw);return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));};
  const actual=run(source),control=run(neutral());
  writeFileSync('work/cn-team-switch/maple-team-real-proof.json',JSON.stringify({actions,actual,neutral:control},null,2)+'\n');
  expect(parseCnHeadlessReport(actual)).toBe(actual);expect(actual.pendingDamageActions).toEqual([]);
  expect(actual.teamSwitches.requests).toContainEqual(expect.objectContaining({id:'maple-to-ally',accepted:true}));
  const casts=actual.effects.layers.filter(row=>row.kind==='native-passive-skill-start');
  expect(casts.map(row=>row.actorId)).toEqual(['actor-199008','actor-101008']);
  expect(casts.every(row=>row.triggerSourceActorId==='actor-199008'&&row.skillLevel===1&&row.mainSkillInterrupted===false)).toBe(true);
  expect(casts[1].actionId).toBe('ally-after-cd');expect(casts[1].timeMs-casts[0].timeMs).toBeGreaterThanOrEqual(10000);
  const buffs=actual.effects.sourceBuffs.filter(row=>row.operation==='apply'&&row.sourceIdentity?.asset.endsWith('/ast_199008414.asset'));
  expect(buffs.length).toBe(4);
  expect(buffs.every(row=>row.sourceIdentity.elementLifetime.sourceDurationMs===10000&&row.durationMs>=10000)).toBe(true);
  expect(buffs.filter(row=>row.timeMs===800).every(row=>row.durationMs===10820)).toBe(true);
  expect(new Set(buffs.map(row=>row.targetId))).toEqual(new Set(['actor-199008','actor-101008']));
  expect(actual.mainSkillLifecycles).toEqual(control.mainSkillLifecycles);
  expect(actual.totals.enemyHpDamage).toBeGreaterThan(control.totals.enemyHpDamage);
},120000);

it('runs the actual 55/58/61/64 frames with the shared float passive clock and stops at source frame 82',()=>{
  const input=build([action('maple-H',19900810,0)]),binding=input.cnCombatContract.actionLayerBindings;
  const template=binding.triggeredPassivePrograms.find(template=>template.skillId===19900842),freezeFeedback=binding.passiveFreezeFeedback;
  const world=createCnSharedFreezeWorld({entityFlags:freezeFeedback.entityFlags});
  const tick=timeMs=>({timeMs,battleTimeSeconds:timeMs/1000,deltaSeconds:.02,globalScale:1,globalDeltaSeconds:.02,localDeltaSeconds:.02,
    fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1,executionAllowed:true,sourceSequencePath:[timeMs/20,2,Number.MAX_SAFE_INTEGER]});
  let phase=world.beginFrame(tick(20));
  const run=createCnTriggeredPassiveProgramSession({scenario:{time:{fps:60}},template,freezeWorld:world,freezeFeedback,
    cast:{id:'actual-passive-42',actorId:'actor-199008',actionId:'maple-H',skillId:19900842,timeMs:20,sourceSequencePath:[1,2,0]}});
  const hits=[],clocks=[];run.drain();
  for(let timeMs=20;timeMs<=2000&&!run.session.snapshot().stopThresholdReached;timeMs+=20){
    if(timeMs>20)phase=world.beginFrame(tick(timeMs));
    const delta=run.advance(tick(timeMs),phase);hits.push(...delta.events);clocks.push(...delta.clockJournal);
  }
  expect(hits.map(hit=>Number(hit.id.split(':frame:')[1].split(':')[0]))).toEqual([55,58,61,64]);
  expect(run.session.snapshot()).toMatchObject({frameIndex:82,stopThresholdReached:true});
  expect(clocks.every(clock=>clock.budgetRawQ16===null)).toBe(true);
  expect(()=>run.advance(tick(2000),phase)).toThrow('stopped');
});

it.each([0,2])('stops the manually started passive at control change after %s delivered body hits',delivered=>{
  const natural=simulate([action('maple-H',19900810,0)]),naturalCast=natural.effects.layers.find(row=>row.kind==='native-passive-skill-start');
  const naturalExtra=new Set(natural.effects.sourceDamageEvents.filter(row=>row.triggerElementId!=null).map(row=>row.hitKey));
  const naturalHits=natural.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&!naturalExtra.has(row.hitKey)&&row.hitKey.startsWith(`${naturalCast.id}:frame:`));
  const cutTime=delivered?naturalHits[delivered-1].timeMs:1800;
  const actions=[action('maple-H',19900810,0),
    createCnPlanningSwitchDraft({catalog,id:'maple-cut',actorCharacterId:199008,targetCharacterId:101008,startMs:cutTime})];
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({...options(actions),teamSlots:[{characterId:199008},{characterId:101008}],
    baselinesByCharacter:{199008:baseline,101008:{...baseline,grade:0}}},[source,allySource]));
  const actual=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  writeFileSync(`work/cn-team-switch/maple-world-switch-cut-${delivered}-proof.json`,JSON.stringify({actions,cutTime,naturalHits,actual},null,2)+'\n');
  expect(actual.pendingDamageActions).toEqual([]);
  const cast=actual.effects.layers.find(row=>row.kind==='native-passive-skill-start');
  expect(cast).toMatchObject({actorId:'actor-199008',stoppedAtMs:cutTime,termination:'source-empty-validity-control-change'});
  const extraKeys=new Set(actual.effects.sourceDamageEvents.filter(row=>row.triggerElementId!=null).map(row=>row.hitKey));
  const hits=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&!extraKeys.has(row.hitKey)&&row.hitKey.startsWith(`${cast.id}:frame:`));
  expect(hits.map(row=>row.timeMs)).toEqual(naturalHits.slice(0,delivered).map(row=>row.timeMs));
  // Passive phase 2 at the boundary precedes the observed control phase 3.
  expect(hits.every(row=>row.timeMs<=cutTime)).toBe(true);
},120000);

it('allows a later hit after the marker expires and stops listening after its real 24-second lifetime',()=>{
  const actions=[action('maple-H',19900810,0),action('maple-A-active',19900801,14000),action('maple-A-expired',19900801,28000)];
  const actual=simulate(actions);
  writeFileSync('work/cn-team-switch/maple-expiry-real-proof.json',JSON.stringify({actions,actual},null,2)+'\n');
  expect(actual.pendingDamageActions).toEqual([]);
  const casts=actual.effects.layers.filter(row=>row.kind==='native-passive-skill-start');
  expect(casts.map(row=>row.actionId)).toEqual(['maple-H','maple-A-active']);
  const end=actual.effects.layers.find(row=>row.elementId===199008413&&row.kind==='native-element-expiry'&&row.applied);
  expect(end?.timeMs).toBeGreaterThan(24000);expect(end?.timeMs).toBeLessThan(28000);
  expect(casts.every(cast=>cast.timeMs<end.timeMs)).toBe(true);
},120000);

it('does not start the manual passive at battle initialization or below chord two',()=>{
  const actual=simulate([action('maple-zero',19900810,0)],source,0);
  expect(actual.pendingDamageActions).toEqual([]);
  expect(actual.effects.layers.filter(row=>row.kind==='native-passive-skill-start')).toEqual([]);
},120000);
