import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
const source=id=>createImmutableRuntimeSource(JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8')),
  d=>[d.bundle,d.programs,d.objects,d.formulas,d.bulletGraph,d.sourceTables,d.roster,d.summonSource,d.gradeSource]);
const sources=[source(107001),source(101010)],planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;

it.each([0,2])('executes ten authored Sif shots and clears the grade %i parent at its actual delayed exit',grade=>{
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:0,initialEnergy:100};
  const actions=Array.from({length:10},(_,i)=>createCnPlanningActionDraft({catalog,id:`A${i}`,characterId:107001,skillId:10700101,startMs:i*3520}));
  actions.push(createCnPlanningSwitchDraft({catalog,id:'swap',actorCharacterId:107001,targetCharacterId:101010,startMs:32680}),
    createCnPlanningActionDraft({catalog,id:'X-E',characterId:101010,skillId:10101012,startMs:36480}));
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,observationMs:60000,teamSlots:[{characterId:107001},{characterId:101010}],baseline,
    baselinesByCharacter:{107001:{...baseline,grade},101010:baseline},actions},sources));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  const exit=report.playerSwitchExits.exits.find(row=>row.actorId==='actor-107001');
  expect(exit).toMatchObject({entityLeft:true,leftAtMs:33140});
  const parent=report.effects.layers.find(row=>row.kind==='native-executor-exit-buff-clear'&&row.elementId===107001133);
  expect(parent).toMatchObject({timeMs:33140,actorId:'actor-107001'});
  const held=timeMs=>resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,{targetKind:'actor',targetId:'actor-107001',calculatorOnly:true});
  expect(held(32800).some(effect=>effect.sourceIdentity?.targetAsset?.endsWith('/ast_107001262.asset'))).toBe(true);
  expect(held(33200).some(effect=>[107001132,107001133,107001262,107001281].some(id=>effect.sourceIdentity?.targetAsset?.endsWith(`/ast_${id}.asset`)))).toBe(false);
  expect(report.effects.layers.some(row=>row.elementId===107001281)).toBe(grade===2);
  expect(report.unhandled.actionEffects).toEqual([]);expect(report.pendingDamageActions).toEqual([]);
  expect(report.mainSkillLifecycles.find(row=>row.actionId==='X-E')).toMatchObject({sourceConfiguredStopReached:true});
  const preview=createCanonicalHeadlessCombatCore({gameData:input.gameData}).previewTimeline(input).report;
  const ending=preview.mainSkillLifecycles.find(row=>row.actionId==='X-E');
  expect(ending.stoppedAtMs).toBeGreaterThan(36480);expect(ending.stoppedAtMs).toBeLessThan(60000);
  expect(report.wholeCharacterAccepted).toBe(false);
},30000);
it('keeps the foreground owner valid after forty seconds and executes a late ordinary action to its authored stop',()=>{
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,firstPassiveStartup:0,initialEnergy:100};
  const options={planning,observationMs:60000,teamSlots:[{characterId:107001},{characterId:101010}],baseline,actions:[
    createCnPlanningActionDraft({catalog,id:'first',characterId:107001,skillId:10700101,startMs:0}),
    createCnPlanningSwitchDraft({catalog,id:'late-swap',actorCharacterId:107001,targetCharacterId:101010,startMs:45000}),
    createCnPlanningActionDraft({catalog,id:'late-E',characterId:101010,skillId:10101012,startMs:48000})]};
  expect(inspectCnPlanningCalculation(options)).toMatchObject({supported:true});
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options,sources));
  const report=createCanonicalHeadlessCombatCore({gameData:input.gameData}).previewTimeline(input).report;
  expect(report.mainSkillLifecycles.find(row=>row.actionId==='late-E')).toMatchObject({sourceConfiguredStopReached:true});
},30000);
it('appends the complete standing chain after nine single shots across the old viewport boundary',async()=>{
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.find(source=>source.bundle.hero.id===id)});
  const actions=Array.from({length:9},(_,i)=>createCnPlanningActionDraft({catalog,id:`existing-${i}`,characterId:107001,skillId:10700101,startMs:i*3520}));
  const result=await runtime({id:'cross-boundary',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
    options:{planning,observationMs:30000,teamSlots:[{characterId:107001},{characterId:101010}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},actions,
      normalChain:{characterId:107001,startMs:31680,ids:['tenth','tenth-A2','tenth-A3']}}});
  expect(result).toMatchObject({ok:true});expect(result.report.normalChainPlan.actions).toHaveLength(3);
  expect(result.report.normalChainPlan.actions[0]).toMatchObject({id:'tenth',startMs:31680});
  expect(result.report.actions.filter(a=>['tenth','tenth-A2','tenth-A3'].includes(a.id)).map(a=>a.skillId)).toEqual([10700101,10700102,10700103]);
},30000);

function runWindBreathHeavy(times){
  const characterId=107001,actorId='actor-107001';
  const cast=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId,skillId,startMs});
  const actions=[...Array.from({length:10},(_,i)=>cast(`A${i+1}`,10700101,i*3520)),cast('E-wind',10700112,35220),
    ...times.map((time,i)=>cast(`heavy-${i+1}`,10700110,time))];
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:1,firstPassiveStartup:0,initialEnergy:100,
    maxHp:10000000,targetToughness:100000,targetDefense:1000};
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput({planning,teamSlots:[{characterId}],observationMs:54000,
    baseline,actions},sources[0]));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  return {actorId,actions,result,report};
}

it.each([
  {label:'expired',times:[41000,44000,47000,50000],stillActive:false},
  {label:'active',times:[40600,43360,46120,48900],stillActive:true},
])('changes the authored heavy shot to its mark-consuming track with $label wind breath at the reset',({label,times,stillActive})=>{
  const {actorId,actions,result,report}=runWindBreathHeavy(times);
  const raw=result.simulation.cnActionProgramRuns,isHeavy=row=>row.actionId?.startsWith('heavy-'),
    matches=(row,id)=>row.effectId.includes(`ast_${id}.asset`);
  const at=(id,timeMs)=>resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,
    {targetKind:'actor',targetId:actorId,calculatorOnly:true}).filter(e=>matches(e,id)).reduce((sum,e)=>sum+e.stacks,0);
  const journal=raw.journal.filter(r=>isHeavy(r)&&r.kind==='track-group-selection'),
    countChanges=result.simulation.effectTimeline.events.filter(e=>matches(e,107001273)),
    hits=report.deltas.filter(e=>isHeavy(e)&&e.trackKey==='enemyHpDamage'),
    bursts=report.effects.commonMarkHits.filter(e=>isHeavy(e)&&e.kind==='consumed'&&e.enemyHpDamage>0);
  const resetAt=times[2]+280,markAt=times[2]+520;
  if(process.env.PROMILIA_CAPTURE_SIF_HEAVY_COUNT==='1')writeFileSync(`work/cn-team-switch/sif-heavy-count-${label}-proof.json`,JSON.stringify({
    actions,windBreath:[times[0],times[2]+180,markAt+20,times[3]].map(timeMs=>[timeMs,at(107001262,timeMs),at(107001273,timeMs)]),
    counts:countChanges,selection:journal,hits,bursts,wind:report.effects.wind,
    heavyCasts:report.mainSkillLifecycles.filter(isHeavy),bullets:report.bulletSpawns.filter(isHeavy),
    elements:report.effects.layers.filter(e=>isHeavy(e)&&[107001273,107001274,107001275].includes(e.elementId)),
    packs:report.effects.consumePacks.filter(isHeavy),target:report.effects.targetElements.filter(isHeavy),
    own:result.trace.cnCombat.cnBulletRuns.ownEvents.filter(isHeavy).map(e=>[e.actionId,e.bulletId,e.timeMs,e.ownElements.map(o=>o.elementId),e.status]),
    unhandled:{actions:report.unhandled.actionEffects,target:report.unhandled.targetEffects,bullets:report.unhandled.bullets},pending:report.pendingDamageActions
  },null,2)+'\n');
  expect(at(107001262,times[0])).toBe(1);
  expect(report.effects.wind.some(e=>e.kind==='gain'&&e.timeMs>35220&&e.timeMs<times[0])).toBe(true);
  expect(journal.map(e=>[e.evaluations[0].trace[0].value,e.forbiddenGroupMask]))
    .toEqual([[0,4],[1,16],[2,4],[3,16],[4,2],[0,16],[stillActive?1:0,4],[stillActive?1:0,16]]);
  expect(countChanges.find(e=>e.type==='EFFECT_REMOVED'&&e.actionId==='heavy-3'))
    .toMatchObject({timeMs:resetAt,stackBefore:4,stackAfter:0});
  expect(at(107001262,markAt+20)).toBe(stillActive?1:0);
  expect(at(107001273,markAt+20)).toBe(stillActive?1:0);
  // Wind Breath is gated to property tag 308. This actual wind burst uses
  // leaf 796 (307); having Wind Breath here changes the counter, not this HP.
  expect(bursts).toEqual([expect.objectContaining({actorId,actionId:'heavy-3',timeMs:markAt,element:'wind',enemyHpDamage:559,
    sourceIdentity:expect.objectContaining({elementConfigId:796})})]);
  expect(report.effects.consumePacks).toContainEqual(expect.objectContaining({elementId:107001275,actionId:'heavy-3',timeMs:markAt,
    selectedElementId:750,consumedCount:1,canConsume:true}));
  expect(report.effects.wind).toContainEqual(expect.objectContaining({kind:'consume',actionId:'heavy-3',before:2,after:1}));
  expect(report.unhandled.actionEffects.filter(isHeavy)).toEqual([]);
  expect(report.pendingDamageActions).toEqual([]);
},120000);

it('reads the same actual projectile count in the public bridged second heavy',()=>{
  const {actorId,actions,result,report}=runWindBreathHeavy([41000,44000,44660]);
  const id='heavy-3',life=report.mainSkillLifecycles.find(e=>e.actionId===id),
    selectors=result.simulation.cnActionProgramRuns.journal.filter(e=>e.actionId===id&&e.kind==='track-group-selection'),
    shots=report.bulletSpawns.filter(e=>e.actionId===id),
    packs=report.effects.consumePacks.filter(e=>e.actionId===id&&e.elementId===107001275),
    burst=report.effects.commonMarkHits.filter(e=>e.actionId===id&&e.kind==='consumed'&&e.enemyHpDamage>0);
  if(process.env.PROMILIA_CAPTURE_SIF_HEAVY_COUNT==='1')writeFileSync('work/cn-team-switch/sif-heavy-count-bridge-proof.json',
    JSON.stringify({actions,life,selectors,shots,packs,burst,pending:report.pendingDamageActions},null,2)+'\n');
  expect(life).toMatchObject({controlId:10700141,formIndex:4});
  expect(selectors.map(e=>e.evaluations[0].trace[0].value)).toEqual([4,0]);
  expect(shots.some(e=>e.bulletId===107001105)).toBe(true);
  expect(packs).toEqual([expect.objectContaining({actorId,selectedElementId:750,consumedCount:1})]);
  expect(burst).toEqual([expect.objectContaining({actorId,element:'wind',enemyHpDamage:559,timeMs:packs[0].timeMs})]);
  expect(report.pendingDamageActions).toEqual([]);
},120000);
