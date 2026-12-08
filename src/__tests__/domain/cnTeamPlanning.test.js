import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {projectCnPlanningTimeline} from '../../domain/cnPlanningTimeline';
import {projectCnPlanningDragDisplay} from '../../features/workbench/cnPlanningDragDisplay';
import {createCnPlanningWorkerRuntime} from '../../features/workbench/cnPlanningWorkerRuntime';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
it('executes a ready idle leave skill without needing an incoming skill or a dummy attack',()=>{
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:107002},{characterId:101003}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100},
  actions:[createCnPlanningSwitchDraft({catalog,id:'idle-switch',actorCharacterId:107002,targetCharacterId:101003,startMs:0})]},[misa,han]));
 const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
 expect(report.actions.map(action=>[action.id,action.skillId])).toEqual([['idle-switch:exit',10700222]]);
 expect(report.teamSwitches.releases.find(release=>release.triggerPhase==='on-exit')).toMatchObject({triggered:true,actualStartMs:0});
 expect(report.teamSwitches.releases.find(release=>release.triggerPhase==='on-enter')).toMatchObject({triggered:false,reason:'no-owned-star-carry-slot'});
 expect(report.playerSwitchExits.exits[0]).toMatchObject({leaveSkillReleaseAtMs:0,leaveSkillStartedAtMs:0,entityLeft:true});
 expect(report.mainSkillLifecycles.find(life=>life.actionId==='idle-switch:exit')).toMatchObject({sourceConfiguredStopReached:true});
 expect(report.pendingDamageActions).toEqual([]);
 writeFileSync('work/cn-team-switch/idle-switch-single-proof.json',JSON.stringify({actions:report.actions,releases:report.teamSwitches.releases,
  exits:report.playerSwitchExits.exits,totals:report.totals,wholeCharacterAccepted:false},null,2)+'\n');
 expect(report.wholeCharacterAccepted).toBe(false);
});
it('preserves cooldown skips and the real idle exit graph when a switch has no generated skills',()=>{
 // Captured from the native exit trace: Misa leaves at2500, Han at4840.
 // Replay the same three-input witness once instead of settling each prefix.
 const actions=[[107002,101003,0],[101003,107002,2520],[107002,101003,4860]].map(([actorCharacterId,targetCharacterId,startMs],i)=>
  createCnPlanningSwitchDraft({catalog,id:`idle-${i}`,actorCharacterId,targetCharacterId,startMs}));
 const input=applyCnBossReleaseScope(createCnTeamPlanningInput({planning,teamSlots:[{characterId:107002},{characterId:101003}],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:0,initialEnergy:100},actions},[misa,han]));
 const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
 expect(report.teamSwitches.requests.every(request=>request.accepted)).toBe(true);
 expect(report.actions.map(action=>action.id)).toEqual(['idle-0:exit','idle-1:exit']);
 expect(report.teamSwitches.releases.find(release=>release.switchActionId==='idle-2'&&release.triggerPhase==='on-exit'))
  .toMatchObject({triggered:false,reason:'star-carry-cooldown'});
 expect(report.playerSwitchExits.exits.find(exit=>exit.requestId==='idle-2')).toMatchObject({leaveSkillReady:false,entityLeft:true});
 expect(report.pendingDamageActions).toEqual([]);
 writeFileSync('work/cn-team-switch/idle-switch-cooldown-proof.json',JSON.stringify({inputs:actions,actions:report.actions,
  releases:report.teamSwitches.releases,exits:report.playerSwitchExits.exits,totals:report.totals,wholeCharacterAccepted:false},null,2)+'\n');
});
function options(){
  return {planning,teamSlots:[{characterId:101003},{characterId:101010}],
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,firstPassiveStartup:0},actions:[
      createCnPlanningActionDraft({catalog,id:'han-normal',characterId:101003,skillId:10100301,startMs:0}),
      {id:'to-xiaoyu',type:'switch',actorCharacterId:101003,targetCharacterId:101010,startMs:5000},
      createCnPlanningActionDraft({catalog,id:'xiaoyu-E',characterId:101010,skillId:10101012,startMs:10000}),
    ]};
}

it('assembles two current actor sources into the original canonical core with actual switch-derived skills',()=>{
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(options(),[han,xiaoyu]));
  expect(input.gameData.heroBundles.map(bundle=>bundle.hero.id)).toEqual([101003,101010]);
  expect(input.project.actions.map(action=>action.skillId)).toEqual([10100301,10100322,10101021,10101012]);
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  writeFileSync('work/cn-team-switch/team-core-first-result.json',JSON.stringify({actions:report.actions,totals:report.totals,
    lives:report.mainSkillLifecycles,execution:result.compilation.actionExecutionPlan,
    clocks:result.trace.cnCombat.cnActionProgramRuns?.clocks.map(clock=>({actionId:clock.actionId,finalFrame:clock.finalFrame,samples:clock.journal.length})),
    forms:result.trace.cnCombat.cnActionProgramRuns?.formSelections,
    hp:report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage'),
    packets:result.trace.cnCombat.packets?.map(packet=>({actorId:packet.actorId,actionId:packet.actionId,skillId:packet.sourceIdentity?.skillId})),
    pending:report.pendingDamageActions},null,2));
  expect(report.totals.enemyHpDamage).toBeGreaterThan(0);
  expect(new Set(report.deltas.filter(delta=>delta.trackKey==='enemyHpDamage').map(delta=>delta.actorId))).toEqual(new Set(['actor-101003','actor-101010']));
  expect(report.wholeCharacterAccepted).toBe(false);
  expect(parseCnHeadlessReport(report)).toBe(report);
  expect(report.effects.layers.find(row=>row.elementId===101003025)).toMatchObject({kind:'native-presentation-source',
    presentationKind:'camera-shake',admitted:true,presentationRendered:false,numericalSideEffects:false,
    actorId:'actor-101003',controllingActorId:'actor-101003',reason:'presentation-renderer-unimplemented'});
  expect(report.unhandled.actionEffects.some(row=>row.sourceKey?.includes('ast_101003025.asset'))).toBe(false);
},30000);

it('rejects an ordinary action by the background owner instead of silently changing the foreground role',()=>{
  const value=options();value.actions[2]=createCnPlanningActionDraft({catalog,id:'wrong-owner',characterId:101003,skillId:10100312,startMs:10000});
  expect(()=>createCnTeamPlanningInput(value,[han,xiaoyu])).toThrow('前台窗口');
});

it('uses the existing Xiaoyu six-string listener in a real team and keeps its critical buff owned by Xiaoyu after switching',()=>{
  const value=options();value.teamSlots.reverse();
  value.baseline={...value.baseline,nativePanel:1,initialEnergy:100};
  value.baselinesByCharacter={101010:{...value.baseline,grade:6},101003:{...value.baseline,grade:0}};
  value.actions=[createCnPlanningActionDraft({catalog,id:'xiaoyu-Q-six',characterId:101010,skillId:10101013,startMs:0}),
    {id:'six-to-han',type:'switch',actorCharacterId:101010,targetCharacterId:101003,startMs:10000},
    createCnPlanningActionDraft({catalog,id:'han-after-six',characterId:101003,skillId:10100301,startMs:16000})];
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,[han,xiaoyu]));
  expect(input.cnCombatContract.initialHeroGradeElements).toMatchObject({controlPolicy:'source-player-switch-state-reference',
    actors:[{actorId:'actor-101010',elementIds:[101010222,101010226]}]});
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  const triggers=report.effects.heroGradeElements.filter(row=>row.operation==='before-damage');
  expect(triggers).toMatchObject([{actorId:'actor-101010',timeMs:4680,damageElementId:997,admitted:true,affectsTriggeringOutput:true,calculationPhase:'before-output'}]);
  const effects=resolveActiveEffectsAt(result.simulation.effectTimeline,11000,{targetKind:'actor',targetId:'actor-101010',calculatorOnly:true})
    .filter(row=>row.effectName==='六弦超限会心');
  expect(effects).toHaveLength(1);expect(effects[0]).toMatchObject({targetId:'actor-101010',modifiers:[{attributeId:231,valueRaw:1500}]});
  expect(resolveActiveEffectsAt(result.simulation.effectTimeline,11000,{targetKind:'actor',targetId:'actor-101003',calculatorOnly:true})
    .some(row=>row.effectName==='六弦超限会心')).toBe(false);
  expect(report.teamSwitches.requests.find(row=>row.id==='six-to-han')).toMatchObject({accepted:true});
  expect(report.wholeCharacterAccepted).toBe(false);
  writeFileSync('work/cn-team-switch/xiaoyu-six-team-routing-result.json',JSON.stringify({triggers,effects,
    switches:report.teamSwitches,gradeUnhandled:report.unhandled.gradeElements,pending:report.pendingDamageActions},null,2));
},30000);

it('waits for the actual source swap state before the leave skill and starts its cooldown from the delayed cast',()=>{
  const value=options();value.actions[0]=createCnPlanningActionDraft({catalog,id:'han-E',characterId:101003,skillId:10100312,startMs:0});
  value.actions[1].startMs=100;value.actions[2].startMs=6000;
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,[han,xiaoyu]));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),report=createCnResultReport(result);
  const exit=report.playerSwitchExits.exits.find(exit=>exit.actorId==='actor-101003');
  expect(exit).toMatchObject({canSwapAtSwitch:true,leaveSkillReady:true,entityLeft:true,leaveSkillPending:false});
  expect(exit.leaveSkillReleaseAtMs).toBeGreaterThan(100);
  expect(report.actions.find(action=>action.id==='to-xiaoyu:exit').startMs).toBe(exit.leaveSkillReleaseAtMs);
  expect(report.deltas.some(delta=>delta.actionId==='han-E'&&delta.trackKey==='enemyHpDamage'&&delta.timeMs>100)).toBe(true);
  const semantic=value.actions.map(action=>action.type==='switch'?{...action,timingSource:'cn-current-source-planning'}:action);
  const view=projectCnPlanningDragDisplay(projectCnPlanningTimeline({planning,actions:semantic,report,current:true}),{confirmed:true});
  expect(view.find(action=>action.id==='han-E').displayDurationMs).toBeGreaterThan(100);
  expect(view.find(action=>action.id==='to-xiaoyu').displayDurationMs).toBe(0);
  expect(view.find(action=>action.id==='to-xiaoyu:exit')).toMatchObject({sourceInputActionId:'to-xiaoyu',sourceTriggeredFragment:true,timelineName:'退场星携'});
},30000);

it('keeps the source E casting during its allowed off-field window and then completes the ordinary leave path',()=>{
  const value=options();value.teamSlots.reverse();
  value.actions=[createCnPlanningActionDraft({catalog,id:'xiaoyu-E',characterId:101010,skillId:10101012,startMs:0}),
    {id:'to-han',type:'switch',actorCharacterId:101010,targetCharacterId:101003,startMs:100},
    createCnPlanningActionDraft({catalog,id:'han-normal',characterId:101003,skillId:10100301,startMs:6000})];
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,[han,xiaoyu]));
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  const exit=report.playerSwitchExits.exits.find(exit=>exit.actorId==='actor-101010');
  expect(exit).toMatchObject({canSwapAtSwitch:true,leaveSkillReady:false,entityLeft:true});
  expect(report.deltas.some(delta=>delta.actionId==='xiaoyu-E'&&delta.trackKey==='enemyHpDamage'&&delta.timeMs>100&&delta.timeMs<exit.leftAtMs)).toBe(true);
},30000);

it('keeps native panels and first-passive ownership per actor, activating the newly foreground P1 at its declared update',()=>{
  const value=options();value.baseline.nativePanel=1;value.baseline.firstPassiveStartup=1;
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,[han,xiaoyu]));
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.passiveStartup.map(entry=>[entry.characterId,entry.timeMs])).toEqual([[101003,0],[101010,5020]]);
  expect(report.cultivationAttributes).toHaveLength(2);
  expect(report.passiveStartup.every(entry=>entry.secondPassive==='uniformly-unwired')).toBe(true);
  expect(parseCnHeadlessReport(report)).toBe(report);
},30000);

it('allows an ordinary foreground input after returning during star-carry cooldown and never creates the skipped entry or leave skill',()=>{
  const value=options();value.actions.push(
    {id:'back-to-han',type:'switch',actorCharacterId:101010,targetCharacterId:101003,startMs:11000},
    {id:'again-xiaoyu',type:'switch',actorCharacterId:101003,targetCharacterId:101010,startMs:13000},
    createCnPlanningActionDraft({catalog,id:'xiaoyu-normal',characterId:101010,skillId:10101001,startMs:14000}));
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,[han,xiaoyu]));
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.playerSwitchState.requests).toHaveLength(3);
  expect(report.playerSwitchState.requests.every(request=>request.accepted)).toBe(true);
  expect(report.actions.some(action=>action.id==='again-xiaoyu:enter'||action.id==='again-xiaoyu:exit')).toBe(false);
  expect(report.playerSwitchExits.switchEvents.filter(event=>event.switchRequestId==='again-xiaoyu').map(event=>[event.eventType,event.ownerActorId]))
    .toEqual([[15,'actor-101003'],[34,'actor-101010'],[35,'actor-101003']]);
  expect(report.deltas.some(delta=>delta.actionId==='xiaoyu-normal'&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
},30000);

it('stops a main normal without source swap permission at the real switch boundary',()=>{
  const value=options();value.actions[1].startMs=100;value.actions[2].startMs=6000;
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,[han,xiaoyu]));
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  expect(report.mainSkillLifecycles.find(life=>life.actionId==='han-normal')).toMatchObject({termination:'source-player-switch-stop',stoppedAtMs:100});
  expect(report.deltas.some(delta=>delta.actionId==='han-normal'&&delta.trackKey==='enemyHpDamage'&&delta.timeMs>100)).toBe(false);
},30000);

it('routes the complete normal chain through the same team Worker and retains the semantic switch',async()=>{
  const runtime=createCnPlanningWorkerRuntime({loadCharacterSource:async id=>id===101003?han:xiaoyu});
  const value=options();value.normalChain={characterId:101010,startMs:16000,ids:Array.from({length:12},(_,i)=>`team-normal-${i}`)};
  const result=await runtime({id:'team-chain',kind:'cn-planning',resultMode:'normal-chain',bossScope:true,options:value});
  expect(result.ok,result.error).toBe(true);
  expect(result.report.normalChainPlan.actions.length).toBeGreaterThan(1);
  expect(result.report.normalChainPlan.actions.every(action=>action.actorCharacterId===101010)).toBe(true);
  expect(result.report.teamSwitches.requests).toHaveLength(1);
},60000);

it('keeps each actor energy cost independent for two actual Q casts in the same world',()=>{
  const value=options();value.baseline.initialEnergy=100;value.baseline.skillTimelineEnabled=0;
  value.actions[0]=createCnPlanningActionDraft({catalog,id:'han-Q',characterId:101003,skillId:10100313,startMs:0});
  value.actions[1].startMs=10000;
  value.actions[2]=createCnPlanningActionDraft({catalog,id:'xiaoyu-Q',characterId:101010,skillId:10101013,startMs:16000});
  const input=applyCnBossReleaseScope(createCnTeamPlanningInput(value,[han,xiaoyu]));
  const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input));
  for(const [actorId,actionId]of [['actor-101003','han-Q'],['actor-101010','xiaoyu-Q']]){
    expect(report.deltas.some(delta=>delta.actorId===actorId&&delta.actionId===actionId&&delta.trackKey==='selfEnergyChange'&&delta.delta===-100)).toBe(true);
    expect(report.deltas.some(delta=>delta.actorId===actorId&&delta.actionId===actionId&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
  }
},30000);
