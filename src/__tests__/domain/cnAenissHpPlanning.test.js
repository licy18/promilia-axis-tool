import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import aeniss from '../../data/generated/cn-character-sources/cnCharacterSource_112002.json';
import pepe from '../../data/generated/cn-character-sources/cnCharacterSource_101008.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft,createCnPlanningSwitchDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCnTeamPlanningInput} from '../../domain/cnTeamPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';

function run(percent,times=[0],team=false){
 const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
 const baseline={...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,actorInitialHpPercent:percent};
 const actions=times.map((startMs,i)=>createCnPlanningActionDraft({catalog,id:`E${i}`,characterId:112002,skillId:11200212,startMs}));
 if(team)actions.splice(1,0,createCnPlanningSwitchDraft({catalog,id:'leave',actorCharacterId:112002,targetCharacterId:101008,startMs:5000}),
  createCnPlanningSwitchDraft({catalog,id:'return',actorCharacterId:101008,targetCharacterId:112002,startMs:25000}));
 const options={planning,actions,baseline,teamSlots:[{characterId:112002},...(team?[{characterId:101008}]:[])],
  ...(team?{baselinesByCharacter:{112002:baseline,101008:{...baseline,actorInitialHpPercent:100}}}:{})};
 const input=applyCnBossReleaseScope(team?createCnTeamPlanningInput(options,[aeniss,pepe]):createCnCharacterPlanningInput(options,aeniss));
 const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
 const result=core.simulate(input),report=createCnResultReport(result);
 return {input,result,report};
}

it('uses actual capped healing and binds low initial HP to the native cultivation maximum',()=>{
 const full=run(100).report;expect(full.effects.layers.filter(e=>e.kind==='native-owner-receive-damage-trigger')).toEqual([]);
 expect(full.effects.actorHealing[0]).toMatchObject({generated:129,appliedHealing:0,overHeal:129});
 const {input,result,report}=run(44,[0,26000]);
 expect(input.cnCombatContract.actorHpBaselines['actor-112002']).toMatchObject({initialHp:943,maxHp:2145});
 expect(report.effects.actorHealing.map(e=>[e.beforeHp,e.afterHp,e.generated,e.receivedHealingForceRaw??null]))
  .toEqual([[943,1072,129,null],[1072,1201,129,null]]);
 expect(report.effects.layers.filter(e=>e.kind==='native-owner-receive-damage-trigger')).toEqual([]);
 expect(resolveActiveEffectsAt(result.simulation.effectTimeline,30000,{targetKind:'actor',targetId:'actor-112002',calculatorOnly:true})
  .flatMap(e=>e.modifiers).filter(m=>m.bucket==='dynamicForce'&&m.attributeId===24)).toEqual([]);
 expect(report.pendingDamageActions).toEqual([]);expect(report.wholeCharacterAccepted).toBe(false);
 expect(report.unhandled.passiveStartup).toEqual([]);
 expect(report.effects.layers.filter(e=>e.kind==='native-deferred-receive-listener'&&e.receiverPolicy==='source-player-native-entity-reference')).toHaveLength(1);
 expect(report.playerReceiveListeners).toHaveLength(1);expect(report.playerReceiveListeners[0]).toMatchObject({eventType:4,executionDeferred:true,conditionEvaluationDeferred:true});
},60000);

it('does not execute a future preload early or invent a receive event after an actual return to foreground',()=>{
 const {result,report}=run(44,[0,26000],true),hpEvents=report.effects.layers.filter(e=>e.kind==='native-owner-receive-damage-trigger');
 writeFileSync('work/cn-team-switch/aeniss-p1-reentry-runtime-events.json',JSON.stringify(result.simulation.effectTimeline.events
  .filter(e=>/1120021(10|28|29|30)/.test(e.effectId??'')&&e.timeMs>=24980&&e.timeMs<=27000),null,2)+'\n');
 const changes=report.effects.actorHealing.filter(e=>e.actorId==='actor-112002'&&e.beforeHp!==e.afterHp);
 expect(changes.length).toBeGreaterThan(0);expect(hpEvents).toEqual([]);
 expect(changes.every(e=>e.receivedHealingForceRaw==null)).toBe(true);
 expect(report.effects.actorHealing.filter(e=>e.actorId==='actor-101008').every(e=>e.receivedHealingForceRaw==null)).toBe(true);
 expect(report.effects.layers.filter(e=>e.kind==='native-owner-time-trigger'&&e.elementId===112002130&&e.timeMs>25020)[0].timeMs).toBe(26040);
 const registered=report.effects.layers.filter(e=>e.kind==='native-deferred-receive-listener'&&e.receiverPolicy==='source-player-native-entity-reference'),
   playerId=result.compilation.input.cnCombatContract.actionLayerBindings.nativeLayerState.sourcePlayer.id;
 expect(registered.map(e=>e.timeMs)).toEqual([0,25020]);expect(registered.every(e=>e.targetEntityId===playerId)).toBe(true);
 for(const timeMs of [6000,26000])expect(resolveActiveEffectsAt(result.simulation.effectTimeline,timeMs,
    {targetKind:'actor',targetId:playerId}).filter(e=>e.effectId.includes('ast_112002129.asset'))).toHaveLength(1);
},60000);

