import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {projectCnPlanningTimeline,suggestCnPlanningAppendStart,suggestCnPlanningSwitchStart} from '../../domain/cnPlanningTimeline';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const raw=id=>JSON.parse(readFileSync(`src/data/generated/cn-character-sources/cnCharacterSource_${id}.json`,'utf8'));
const immutable=value=>createImmutableRuntimeSource(value,data=>[data.bundle,data.programs,data.objects,data.formulas,data.bulletGraph,
  data.sourceTables,data.roster,data.summonSource,data.gradeSource,data.runtimeElementDependencies,data.actionPresentations]);
async function plan(characterId,{grade=0,hp=44,passive=true,party=true,chains=1,high=false}={}){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const ids=party?[characterId,101010]:[characterId],sources=new Map(ids.map(id=>[id,immutable(raw(id))]));
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.get(id)});
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:passive?1:0,initialEnergy:100,grade,actorInitialHpPercent:hp};
  if(high){const cultivation=JSON.parse(readFileSync('src/data/cnCharacterCultivationCatalog.json','utf8'));
    const rank=cultivation.tables.talent_rank.find(row=>row.heroId===characterId&&row.rank===12);
    Object.assign(baseline,{characterLevel:100,talentRank:12,talentRunes:rank.rankBreakthroughItem.split('|').map(Number),skillLevel:2});}
  const options={planning,observationMs:40000,teamSlots:ids.map(characterId=>({characterId})),baseline,
    baselinesByCharacter:party?{101010:{...baseline,grade:0,firstPassiveStartup:0}}:{},
    actions:[createCnPlanningActionDraft({catalog,id:'E',characterId,skillId:characterId*100+12,startMs:0})]};
  let preview=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(preview.ok,preview.error).toBe(true);
  const definition=catalog.characters.find(hero=>hero.characterId===characterId).normalChain;
  for(let cycle=0;cycle<chains;cycle++){
  const startMs=suggestCnPlanningAppendStart({actions:options.actions,
    projectedActions:projectCnPlanningTimeline({planning,actions:options.actions,report:preview.report,current:true}),
    skillId:definition.entrySkillId,cooldownReadiness:preview.report.cooldownReadiness});
  preview=await runtime({kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:{...options,
    normalChain:{characterId,startMs,ids:Array.from({length:definition.maxInputs},(_,i)=>`${cycle?'C2-':''}A${i+1}`)}}});
  expect(preview.ok,preview.error).toBe(true);options.actions.push(...preview.report.normalChainPlan.actions);
  }
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  const report=full.report;
  expect(report.pendingDamageActions).toEqual([]);
  expect(report.passiveStartup.every(passive=>passive.secondPassive==='uniformly-unwired')).toBe(true);
  return{report,options,runtime};
}

function simulate(options,{zeroCrit=false,noSourceClear=false,critical=false}={}){
  const sources=options.teamSlots.map(({characterId})=>{const data=raw(characterId);
    if(characterId===111001){const fields=data.objects.find(object=>object.data.fields.elementConfigId===111001059).data.fields;
      if(zeroCrit)fields.formulaParams.fields.formulaParamValues[0]=0;if(noSourceClear)fields.clearType.rawValue=0;}
    return immutable(data);});
  const input=applyCnBossReleaseScope(sources.length===1?createCnCharacterPlanningInput(options,sources[0]):createCnTeamPlanningInput(options,sources));
  if(critical){
    // Existing native critical probability path with a controlled sample;
    // ordinary Workbench non-critical reference settings stay unchanged.
    for(const actor of input.project.actors)actor.loadoutCriticalPolicy='native-random-sample';
    for(const context of Object.values(input.cnCombatContract.targetInjections.contextsByActor))
      Object.assign(context.damage,{criticalPolicy:'native-random-sample',criticalRandom:0});
  }
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  return{result,report:createCnResultReport(result)};
}

it('executes the actual Falan owned critical-damage child on every qualifying public normal finisher',async()=>{
  const {report}=await plan(111001),rows=report.effects.layers.filter(row=>row.elementId===111001059&&row.kind==='native-property-layer-injection');
  writeFileSync('work/cn-team-switch/buff-child-falan-public-observation.json',JSON.stringify({actions:report.actions,rows,
    unhandled:report.unhandled.actionEffects.filter(row=>row.elementId===111001054)},null,2)+'\n');
  expect(report.actions).toHaveLength(8);expect(rows).toHaveLength(3);
  expect(rows.every(row=>row.attributeId===8&&row.valueRaw===800&&row.applied)).toBe(true);
  expect(report.unhandled.actionEffects.some(row=>row.elementId===111001054)).toBe(false);
},180000);

it('keeps the Aeniss normal-bullet owner and heals the whole party after a real foreground switch',async()=>{
  const {options,runtime}=await plan(112002),catalog=resolveCnPlanningSource(options.planning).catalog,switchMs=7500;
  options.actions.push(createCnPlanningSwitchDraft({catalog,id:'tail-switch',actorCharacterId:112002,targetCharacterId:101010,startMs:switchMs}));
  const display=await runtime({kind:'cn-planning',resultMode:'timeline',bossScope:true,options});expect(display.ok,display.error).toBe(true);
  const full=await runtime({kind:'cn-planning',resultMode:'full',bossScope:true,options});expect(full.ok,full.error).toBe(true);
  const report=full.report,rows=report.effects.actorHealing.filter(row=>row.elementId===112002009);
  expect(report.playerSwitchState.requests.find(row=>row.id==='tail-switch')?.accepted).toBe(true);
  expect(rows.some(row=>row.timeMs>switchMs)).toBe(true);
  expect(rows.filter(row=>row.actorId==='actor-101010'&&row.timeMs>switchMs).length).toBeGreaterThan(0);
  expect(rows.every(row=>row.sourceActorId==='actor-112002')).toBe(true);
  expect(report.unhandled.actionEffects.some(row=>row.elementId===112002117)).toBe(false);
  expect(report.pendingDamageActions).toEqual([]);
  expect(display.report.actionCompletions.find(row=>row.actionId==='A3')).toMatchObject({status:'complete-follow-through',missingHitKeys:[]});
  writeFileSync('work/cn-team-switch/buff-child-aeniss-tail-switch-proof.json',JSON.stringify({actions:report.actions,switchMs,rows,
    exits:report.playerSwitchExits,completions:display.report.actionCompletions},null,2)+'\n');
},180000);

for(const characterId of [111001,112002])for(const grade of [0,6])it(`binds the actual high cultivation child effects for ${characterId} at grade ${grade}`,async()=>{
  const {report}=await plan(characterId,{grade,hp:100,party:false,high:true});
  const parent=characterId===111001?111001054:112002117;
  expect(report.unhandled.actionEffects.some(row=>row.elementId===parent)).toBe(false);
  const rows=characterId===111001?report.effects.layers.filter(row=>row.elementId===111001059&&row.kind==='native-property-layer-injection'):
    report.effects.actorHealing.filter(row=>row.elementId===112002009);
  expect(rows.length).toBeGreaterThan(0);
  if(characterId===111001)expect(rows.every(row=>row.applied&&row.attributeId===8&&row.valueRaw===800)).toBe(true);
  else expect(rows.every(row=>row.generated>6&&row.maxHp>2145&&row.appliedHealing===0&&row.overHeal===row.generated)).toBe(true);
  writeFileSync(`work/cn-team-switch/buff-child-high-${characterId}-${grade}-proof.json`,JSON.stringify({actions:report.actions,rows,
    skillConfiguration:report.planningAdapter?.skillConfiguration,wholeCharacterAccepted:false},null,2)+'\n');
},180000);

it('copies each of the seven actual Aeniss final-normal heals to both low-HP heroes',async()=>{
  const {report}=await plan(112002),rows=report.effects.actorHealing.filter(row=>row.elementId===112002009),
    player=report.effects.layers.filter(row=>row.kind==='native-player-heal-execution'&&row.elementId===112002009);
  writeFileSync('work/cn-team-switch/buff-child-aeniss-public-observation.json',JSON.stringify({actions:report.actions,rows,
    unhandled:report.unhandled.actionEffects.filter(row=>row.elementId===112002117)},null,2)+'\n');
  expect(report.actions).toHaveLength(4);expect(rows).toHaveLength(14);
  expect(rows.every(row=>row.sourceActorId==='actor-112002'&&row.generated===6&&row.appliedHealing===6)).toBe(true);
  for(const time of new Set(rows.map(row=>row.timeMs)))
    expect(rows.filter(row=>row.timeMs===time).map(row=>row.actorId)).toEqual(['actor-112002','actor-101010']);
  expect(player).toHaveLength(7);
  expect(player.every(row=>row.appliedHealing===0&&rows.filter(h=>h.teamBuff?.id===row.teamBuff.id).length===2)).toBe(true);
  expect(report.unhandled.actionEffects.some(row=>row.elementId===112002117)).toBe(false);
},180000);

it('changes real Falan sampled critical HP while preserving hit identity, toughness and the normal non-critical reference',async()=>{
  const {options,report:normal}=await plan(111001),actual=simulate(options,{critical:true}).report,neutral=simulate(options,{critical:true,zeroCrit:true}).report;
  const hp=report=>report.deltas.filter(row=>row.trackKey==='enemyHpDamage'),other=report=>report.deltas.filter(row=>row.trackKey!=='enemyHpDamage').map(({id,...row})=>row);
  expect(hp(actual).map(row=>row.hitKey)).toEqual(hp(neutral).map(row=>row.hitKey));
  expect(hp(actual).some(row=>row.delta>hp(neutral).find(other=>other.hitKey===row.hitKey).delta)).toBe(true);
  expect(other(actual)).toEqual(other(neutral));
  expect(hp(normal).map(({id,...row})=>row)).toEqual(hp(simulate(options,{zeroCrit:true}).report).map(({id,...row})=>row));
  writeFileSync('work/cn-team-switch/buff-child-falan-critical-proof.json',JSON.stringify({actions:actual.actions,criticalSample:0,hp:hp(actual),neutralHp:hp(neutral),
    properties:actual.effects.layers.filter(row=>row.elementId===111001059),wholeCharacterAccepted:false},null,2)+'\n');
},180000);

it('removes the copied Falan critical bonus at the actual source exit before the teammate E settles',async()=>{
  const {options,report}=await plan(111001),catalog=resolveCnPlanningSource(options.planning).catalog;
  const switchMs=suggestCnPlanningSwitchStart({actions:options.actions,projectedActions:projectCnPlanningTimeline({planning:options.planning,actions:options.actions,report,current:true}),report,targetCharacterId:101010});
  options.actions.push(createCnPlanningSwitchDraft({catalog,id:'switch',actorCharacterId:111001,targetCharacterId:101010,startMs:switchMs}));
  const switched=simulate(options).report,startMs=suggestCnPlanningAppendStart({actions:options.actions,
    projectedActions:projectCnPlanningTimeline({planning:options.planning,actions:options.actions,report:switched,current:true}),skillId:10101012,cooldownReadiness:switched.cooldownReadiness});
  options.actions.push(createCnPlanningActionDraft({catalog,id:'teammate-E',characterId:101010,skillId:10101012,startMs}));
  const actual=simulate(options,{critical:true}),noClear=simulate(options,{critical:true,noSourceClear:true}).report;
  const exit=actual.report.playerSwitchExits.exits.find(row=>row.actorId==='actor-111001'&&row.entityLeft).leftAtMs;
  const properties=(actorId,timeMs)=>resolveActiveEffectsAt(actual.result.simulation.effectTimeline,timeMs,{targetKind:'actor',targetId:actorId,calculatorOnly:true})
    .filter(effect=>effect.sourceIdentity?.targetAsset?.endsWith('/ast_111001059.asset'));
  expect(properties('actor-101010',switchMs+20).map(effect=>effect.stacks)).toEqual([1]);expect(properties('actor-101010',exit+20)).toEqual([]);
  expect(actual.report.effects.layers).toContainEqual(expect.objectContaining({kind:'native-source-exit-property-clear',sourceActorId:'actor-111001',targetEntityId:'actor-101010',timeMs:exit}));
  const damage=report=>report.deltas.filter(row=>row.actionId==='teammate-E'&&row.trackKey==='enemyHpDamage');
  expect(damage(actual.report).every(row=>row.timeMs>exit)).toBe(true);
  expect(damage(noClear).reduce((sum,row)=>sum+row.delta,0)).toBeGreaterThan(damage(actual.report).reduce((sum,row)=>sum+row.delta,0));
  expect(actual.report.pendingDamageActions).toEqual([]);
  writeFileSync('work/cn-team-switch/buff-child-falan-switch-proof.json',JSON.stringify({actions:actual.report.actions,switchMs,exit,
    clears:actual.report.effects.layers.filter(row=>row.elementId===111001059),hp:damage(actual.report),noSourceClearHp:damage(noClear),wholeCharacterAccepted:false},null,2)+'\n');
},180000);

it('does not gain a receive-trigger boost from the two real normal-healing chains',async()=>{
  const {report}=await plan(112002,{chains:2}),rows=report.effects.actorHealing.filter(row=>row.elementId===112002009);
  expect(rows.map(row=>row.generated)).toEqual(Array(28).fill(6));
  expect(rows.filter(row=>row.actorId==='actor-112002').at(-1).afterHp).toBe(1156);
  expect(rows.every(row=>row.receivedHealingForceRaw==null)).toBe(true);
  expect(report.effects.layers.filter(row=>row.kind==='native-owner-receive-damage-trigger')).toEqual([]);
  const removals=report.effects.layers.filter(row=>row.kind==='native-counter-dispel'&&row.elementIds?.includes(112002128));
  writeFileSync('work/cn-team-switch/buff-child-aeniss-two-chains-proof.json',JSON.stringify({actions:report.actions,rows,removals},null,2)+'\n');
},180000);

it('heals from actual base MaxHP without P1 and still emits the grade-four AfterHeal effect for capped solo healing',async()=>{
  const low=await plan(112002,{passive:false}),capped=await plan(112002,{hp:100,grade:4,party:false});
  expect(low.report.effects.actorHealing.filter(row=>row.elementId===112002009).map(row=>row.generated)).toEqual(Array(14).fill(6));
  const rows=capped.report.effects.actorHealing.filter(row=>row.elementId===112002009);expect(rows).toHaveLength(7);
  expect(rows.every(row=>row.appliedHealing===0&&row.overHeal===row.generated&&row.beforeHp===row.afterHp)).toBe(true);
  const times=new Set(rows.map(row=>row.timeMs)),buffs=capped.report.effects.layers.filter(row=>row.kind==='native-property-layer-injection'&&row.elementId===112002411&&times.has(row.timeMs));
  const player=capped.report.effects.layers.filter(row=>row.elementId===112002009&&row.kind==='native-after-heal-event'&&row.healingReceiverKind==='player');
  expect(player.map(row=>row.timeMs)).toEqual(rows.map(row=>row.timeMs));
  expect(buffs.map(row=>[row.timeMs,row.causedByHitKey])).toEqual(player.map(row=>[row.timeMs,row.hitKey]));
  expect(capped.report.effects.layers.filter(row=>row.kind==='native-owner-receive-damage-trigger')).toEqual([]);
  writeFileSync('work/cn-team-switch/buff-child-aeniss-capped-proof.json',JSON.stringify({actions:capped.report.actions,rows,buffs},null,2)+'\n');
},180000);
