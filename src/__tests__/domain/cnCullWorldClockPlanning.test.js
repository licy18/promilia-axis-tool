import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import fixture from '../../../fixtures/client-intake/cn-cull-overlapping-owner-timer-2451868.json';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import sif from '../../data/generated/cn-character-sources/cnCharacterSource_107001.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {createImmutableRuntimeSource} from '../../domain/immutableRuntimeData';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

it('holds the actual AllHero element timer during the teammate authored zero-scale Q without dropping its later recoveries',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=[aeniss,han].map(source=>createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]));
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100};
  const actions=fixture.actions.map(action=>action.type==='switch'?createCnPlanningSwitchDraft({catalog,...action}):createCnPlanningActionDraft({catalog,...action}));
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:fixture.team.map(characterId=>({characterId})),baseline,
    baselinesByCharacter:{101003:{...baseline,firstPassiveStartup:0}},observationMs:fixture.observationMs,actions},sources));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  expect(report.worldTimeScale.sources.some(source=>source.actorId==='actor-101003'&&source.startMs===fixture.sourceZeroWindow.startMs)).toBe(true);
  expect(structuredClone(report)).toEqual(report);expect(parseCnHeadlessReport(JSON.stringify(report))).not.toBeNull();
  const invalid=structuredClone(report);invalid.worldTimeScale.sources[0].actionId='missing-clock-source';expect(parseCnHeadlessReport(invalid)).toBeNull();
  const rows=report.effects.ownSpRecovery.filter(row=>row.timeTrigger?.elementId===fixture.timer.elementId);
  writeFileSync('work/cn-team-switch/cull-owner-timer-planning-proof.json',JSON.stringify({identity:report.identity,
    rows,switches:report.teamSwitches.requests,pending:report.pendingDamageActions,wholeCharacterAccepted:false},null,2)+'\n');
  expect(rows).toHaveLength(fixture.timer.receiverCount*fixture.timer.countPerReceiver);
  for(const id of fixture.team){const own=rows.filter(row=>row.actorId===`actor-${id}`);
    expect(own).toHaveLength(10);expect(own.slice(0,2).map(row=>row.timeMs)).toEqual([2160,4160]);
    expect(own.filter(row=>row.timeMs>fixture.sourceZeroWindow.startMs+20&&row.timeMs<fixture.sourceZeroWindow.endMs-20)).toEqual([]);
    expect(own[2].timeMs).toBeGreaterThanOrEqual(8640);expect(own.at(-1).timeMs).toBeGreaterThanOrEqual(22600);
  }
  expect(rows.reduce((sum,row)=>sum+row.delta,0)).toBe(18);
  expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
},60000);

it('holds the real Misa recovery Item scan and summon lifetime during a legal teammate Q without inventing contacts',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=[misa,han].map(source=>createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]));
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100};
  const options={planning,teamSlots:[{characterId:107002},{characterId:101003}],baseline,
    baselinesByCharacter:{101003:{...baseline,firstPassiveStartup:0}},observationMs:22000,
    actions:[createCnPlanningActionDraft({catalog,id:'misa-E-before-Q',characterId:107002,skillId:10700212,startMs:0})]};
  const run=(actions,observationMs=22000)=>{
    const input=applyCnBossReleaseScope(createCnTeamPlanningInput({...options,actions,observationMs},sources));
    return createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  };
  const before=run(options.actions),first=before.recoveryItems.find(item=>item.createdCount===1),qStart=first.timeMs+40;
  const actions=[...options.actions,createCnPlanningSwitchDraft({catalog,id:'misa-to-han',actorCharacterId:107002,targetCharacterId:101003,startMs:qStart-20}),
    createCnPlanningActionDraft({catalog,id:'han-after-recovery-Q',characterId:101003,skillId:10100313,startMs:qStart})];
  const during=run(actions,qStart+500),after=run(actions),current=after.recoveryItems.find(item=>item.id===first.id),
    frozen=during.recoveryItems.find(item=>item.id===first.id),qEnd=after.worldTimeScale.sources.find(source=>source.actionId==='han-after-recovery-Q').endMs;
  writeFileSync('work/cn-team-switch/cull-recovery-item-planning-proof.json',JSON.stringify({first,current,frozen,qStart,qEnd,actions,
    pickups:after.recoveryPickups,pending:after.pendingDamageActions,switches:after.teamSwitches.requests},null,2)+'\n');
  expect(frozen.checks).toBe(0);expect(frozen.pickupAtMs).toBeNull();
  if(current.pickupAtMs==null)expect(current.dyingAtMs).toBeGreaterThan(first.dyingAtMs+2400);
  else expect(current.pickupAtMs).toBeGreaterThan(qEnd);
  expect(after.recoveryPickups.filter(pickup=>pickup.timeMs>qStart+20&&pickup.timeMs<qEnd-20)).toEqual([]);
  expect(after.teamSwitches.requests.every(request=>request.accepted)).toBe(true);expect(after.pendingDamageActions).toEqual([]);
},60000);

it('retains the native enhanced-normal slot duration through the same hero Q instead of expiring it on raw world time',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const source=createImmutableRuntimeSource(ruby,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]);
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async()=>source});
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100};
  const action=(id,skillId,startMs)=>createCnPlanningActionDraft({catalog,id,characterId:103002,skillId,startMs});
  const options={planning,teamSlots:[{characterId:103002}],baseline,observationMs:12000,actions:[action('ruby-E',10300212,0)]};
  const before=await runtime({id:'slot-before-q',kind:'cn-planning',resultMode:'full',bossScope:true,options});
  expect(before.ok,before.error).toBe(true);
  const after=await runtime({id:'slot-with-q',kind:'cn-planning',resultMode:'full',bossScope:true,
    options:{...options,actions:[...options.actions,action('ruby-Q',10300213,2000)]}});
  expect(after.ok,after.error).toBe(true);
  const slots=report=>report.effects.skillIndices.filter(row=>row.kind==='source-original-skill-duration'&&row.actionId==='ruby-E');
  const old=slots(before.report),current=slots(after.report);
  writeFileSync('work/cn-team-switch/cull-original-slot-planning-proof.json',JSON.stringify({before:old,after:current,
    pending:after.report.pendingDamageActions,actions:after.report.actions},null,2)+'\n');
  expect(old.length).toBeGreaterThan(0);expect(current).toHaveLength(old.length);
  for(let i=0;i<old.length;i++)expect(current[i].expiresAtMs).toBeGreaterThan(old[i].expiresAtMs+1800);
  expect(after.report.pendingDamageActions).toEqual([]);
},60000);

it('holds the real ElfItem player and its already born projectiles through its owner Q, then resumes autonomous damage',()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=[sif,han].map(source=>createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]));
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:100},qStart=5000;
  const actions=[[10700112,0,'sif-E'],[10700113,qStart,'sif-Q']].map(([skillId,startMs,id])=>createCnPlanningActionDraft({catalog,id,characterId:107001,skillId,startMs}));
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:107001},{characterId:101003}],baseline,
    baselinesByCharacter:{101003:{...baseline,firstPassiveStartup:0}},observationMs:14000,actions},sources));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  const ops=result.trace.cnCombat.cnActionProgramRuns.unhandled.filter(op=>op.actionId==='sif-Q'&&op.instruction?.behaviorType==='ConfigCullEntityTimeScaleData'),end=ops.find(op=>op.phase==='end').timeMs;
  const hits=report.deltas.filter(row=>row.actorId==='actor-107001'&&row.actionId===null&&row.trackKey==='enemyHpDamage');
  writeFileSync('work/cn-team-switch/cull-elf-item-planning-proof.json',JSON.stringify({qStart,qEnd:end,actions,hits,items:report.summonedItems,
    settlements:report.summonedItemSettlements,pending:report.pendingDamageActions,own:report.unhandled.actionEffects},null,2)+'\n');
  expect(hits.some(hit=>hit.timeMs<qStart)).toBe(true);expect(hits.some(hit=>hit.timeMs>end)).toBe(true);
  expect(hits.filter(hit=>hit.timeMs>qStart+20&&hit.timeMs<end-20)).toEqual([]);
  expect(report.summonedItems).toHaveLength(1);expect(report.summonedItems[0].nativeAgent).toBe('ElfItem');
  expect(report.pendingDamageActions).toEqual([]);expect(report.unhandled.actionEffects).toEqual([]);
},60000);

it('pauses an already launched native normal projectile during the teammate Q and still settles its original damage afterwards',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=[aeniss,han].map(source=>createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]));
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:0,initialEnergy:100};
  const options={planning,teamSlots:[{characterId:112002},{characterId:101003}],baseline,observationMs:12000,actions:[]};
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.find(s=>s.bundle.hero.id===id)});
  const planned=await runtime({id:'launched-before-q',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
    options:{...options,normalChain:{characterId:112002,startMs:0,ids:['N1','N2','N3']}}});
  expect(planned.ok,planned.error).toBe(true);
  const normals=planned.report.normalChainPlan.actions;
  const run=actions=>{const input=applyCnBossReleaseScope(createCnTeamPlanningInput({...options,actions},sources));
    const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);return {result,report:createCnResultReport(result)};};
  const before=run(normals).report,birth=before.bulletEmissions.find(row=>row.actionId==='N3'),qStart=birth.requestTimeMs+40;
  const actions=[...normals,createCnPlanningSwitchDraft({catalog,id:'switch-after-bullet',actorCharacterId:112002,targetCharacterId:101003,startMs:qStart-20}),
    createCnPlanningActionDraft({catalog,id:'han-after-bullet-Q',characterId:101003,skillId:10100313,startMs:qStart})];
  const {result,report}=run(actions),ops=result.trace.cnCombat.cnActionProgramRuns.unhandled.filter(op=>op.actionId==='han-after-bullet-Q'&&op.instruction?.behaviorType==='ConfigCullEntityTimeScaleData'),end=ops.find(op=>op.phase==='end').timeMs;
  const hits=report.deltas.filter(row=>row.actionId==='N3'&&row.trackKey==='enemyHpDamage');
  writeFileSync('work/cn-team-switch/cull-launched-bullet-planning-proof.json',JSON.stringify({birth,qStart,qEnd:end,actions,hits,
    bulletWorld:result.trace.cnCombat.cnActionProgramRuns.bulletWorldRuns,switches:report.teamSwitches.requests,pending:report.pendingDamageActions},null,2)+'\n');
  expect(hits.length).toBeGreaterThan(0);expect(hits.every(hit=>hit.actorId==='actor-112002'&&hit.delta>0)).toBe(true);
  expect(hits.filter(hit=>hit.timeMs>qStart+20&&hit.timeMs<end-20)).toEqual([]);
  expect(hits.some(hit=>hit.timeMs>end)).toBe(true);
  expect(report.teamSwitches.requests.every(request=>request.accepted)).toBe(true);expect(report.pendingDamageActions).toEqual([]);
},60000);

it('holds the actual four target follow-ups across a legal switch and teammate Q without losing their source',async()=>{
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const sources=[pepe,han].map(source=>createImmutableRuntimeSource(source,s=>[s.bundle,s.programs,s.objects,s.formulas,s.bulletGraph,s.sourceTables,s.roster,s.summonSource,s.actionPresentations,s.gradeSource,s.runtimeElementDependencies]));
  const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,grade:0,firstPassiveStartup:1,initialEnergy:0};
  const options={planning,teamSlots:[{characterId:101008},{characterId:101003}],baseline,
    baselinesByCharacter:{101003:{...baseline,firstPassiveStartup:0,initialEnergy:100}},observationMs:16000,actions:[]};
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>sources.find(s=>s.bundle.hero.id===id)});
  const planned=await runtime({id:'target-before-q',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,
    options:{...options,normalChain:{characterId:101008,startMs:0,ids:['N1','N2','N3','N4']}}});
  expect(planned.ok,planned.error).toBe(true);const normals=planned.report.normalChainPlan.actions;
  const run=actions=>{const input=applyCnBossReleaseScope(createCnTeamPlanningInput({...options,actions},sources));
    const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);return {result,report:createCnResultReport(result)};};
  const before=run(normals).report,application=before.effects.targetElements.find(e=>e.kind==='target-event-listener'&&e.elementId===101008023);
  expect(application).toBeDefined();const qStart=application.timeMs+40;
  const actions=[...normals,createCnPlanningSwitchDraft({catalog,id:'switch-after-last-hit',actorCharacterId:101008,targetCharacterId:101003,startMs:application.timeMs+20}),
    createCnPlanningActionDraft({catalog,id:'han-after-normal-Q',characterId:101003,skillId:10100313,startMs:qStart})];
  const {result,report}=run(actions),ops=result.trace.cnCombat.cnActionProgramRuns.unhandled.filter(op=>op.actionId==='han-after-normal-Q'&&op.instruction?.behaviorType==='ConfigCullEntityTimeScaleData'),
    end=ops.find(op=>op.phase==='end').timeMs,hits=report.effects.targetTimeHits.filter(h=>h.actionId==='N4');
  writeFileSync('work/cn-team-switch/cull-target-followup-planning-proof.json',JSON.stringify({application,qStart,qEnd:end,actions,hits,
    switches:report.teamSwitches.requests,pending:report.pendingDamageActions,wholeCharacterAccepted:false},null,2)+'\n');
  expect(hits).toHaveLength(4);expect(hits.every(h=>h.actorId==='actor-101008'&&h.triggerElementId===101008023&&h.elementId===101008022&&h.appliedHpDamage>0)).toBe(true);
  expect(hits.filter(h=>h.timeMs>qStart+20&&h.timeMs<end-20)).toEqual([]);expect(hits[0].timeMs).toBeGreaterThan(end);
  expect(report.teamSwitches.requests.every(request=>request.accepted)).toBe(true);expect(report.pendingDamageActions).toEqual([]);
},60000);
