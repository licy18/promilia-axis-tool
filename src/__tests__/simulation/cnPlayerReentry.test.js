import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const context=()=>({inBattle:true,battleSwitchState:true,functionForbid:false,switchInputAllowed:true,kiBoTransformControl:false,
  ultimateCameraActive:false,sourceTimelineActive:false,targetTimelineActive:false,sourceRidingOff:false,sourceUnderControl:false,
  sourceDead:false,targetAlive:true,sourceValid:true,targetValid:true,targetCanSwitchIn:true,targetExitInterruptible:false,
  spatialAllowed:true,targetFluent:'none'});
const request=(id,timeMs,targetSlot,entryActionId=null)=>({id,timeMs,targetSlot,entryActionId,
  force:false,freezeEnterSkill:false,freezeLeaveSkill:false,context:context()});
function build(actions,exitAt,returnAt,{initialSlot=0,grade=2,baseline={},loadoutCatalog,withoutSwitches=false}={}) {
  const inputs=withoutSwitches?[]:[...(initialSlot===0?[request('initial',0,1,'a0')]:[]),request('exit',exitAt,0),
    request('return',returnAt,1,`a${actions.findIndex(([skill,time])=>skill===10101021&&time===returnAt)}`)];
  return createCnPlanningCalculationInput({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,inputPolicy:'source-windows',loadoutCatalog,
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,grade,initialEnergy:100,...baseline},
    actions:actions.map(([skillId,startMs],index)=>createCnPlanningActionDraft({id:`a${index}`,skillId,startMs})),
    playerSwitches:{policy:'source-declared-player-switch-state-reference',sourceSnapshotId:'cn-pc-2451868-planning',stepMs:20,
      clockPolicy:'relative-unscaled-global-before-input-reference',worldAiOverride:false,playerPropertyPolicy:'default-config-no-extra-player-property-reference',
      actionPolicy:'source-controlled-hero-actions-reference',exitPolicy:'source-hero-main-no-leave-skill-reference',
      worldUpdatePhase:'after-main-before-independent-reference',pendingSkillPolicy:'none-between-observed-inputs-reference',
      initial:{policy:'source-fight-start-reference',controlledSlot:initialSlot,energy:0,recoverTimerSeconds:0,formationDeadlineSeconds:0,
        stateCooldownActive:false,stateCooldownSeconds:0,timeUtilityOriginSeconds:0},
      roster:[{slot:0,entityId:'external-hero',characterId:101003,actorId:null},{slot:1,entityId:'xiaoyu',characterId:101010,actorId:'actor-101010'}],inputs}});
}
const run=value=>createCnResultReport(createCanonicalHeadlessCombatCore({gameData:value.gameData}).simulate(value));

it('continues one actor through entry, E, exit, a second owned entry and Q',()=>{
  const value=build([[10101021,0],[10101012,2500],[10101021,5000],[10101013,7500]],2600,5000),report=run(value);
  writeFileSync('work/cn-team-switch/aeniss-p1-reentry-legacy-input.json.gz',gzipSync(JSON.stringify(value)));
  expect(report.actions.map(a=>a.skillId)).toEqual([10101021,10101012,10101021,10101013]);
  expect(report.playerSwitchState.releases.filter(r=>r.actorId!=null).map(r=>r.timeMs)).toEqual([0,5000]);
  expect(report.playerSwitchState.final.controlledEntityId).toBe('xiaoyu');
  expect(report.mainSkillLifecycles.find(l=>l.actionId==='a1')).toMatchObject({stoppedAtMs:4300,termination:'source-player-switch-stop'});
  expect(report.postCounterInputs.find(i=>i.actionId==='a2')).toMatchObject({inputType:11,sourceSlot:203,switchRequestId:'return',predecessorLeftAtMs:4300});
  expect(report.deltas.some(d=>d.actionId==='a3'&&d.trackKey==='enemyHpDamage')).toBe(true);
  expect(new Set(report.actions.map(a=>a.actorId)).size).toBe(1);
  writeFileSync(new URL('../../../work/visual-continuation/player-reentry-input-20261017.json',import.meta.url),JSON.stringify(value));
  writeFileSync(new URL('../../../work/visual-continuation/player-reentry-report-20261017.json',import.meta.url),JSON.stringify(report,null,2));
});

it.each([4000,4300])('rejects re-entry at %ims before the no-leave-skill graph has finished before input',time=>{
  const value=build([[10101021,0],[10101012,2500],[10101021,time]],2600,time);
  value.cnCombatContract.playerSwitches.inputs.at(-1).context.targetExitInterruptible=true;
  writeFileSync(`work/cn-team-switch/aeniss-p1-reentry-${time}-input.json.gz`,gzipSync(JSON.stringify(value)));
  expect(()=>run(value)).toThrow('exit to finish before the input frame');
});

it('does not reset skill cooldown on re-entry',()=>{
  expect(()=>build([[10101021,0],[10101012,2500],[10101021,5000],[10101012,7500]],2600,5000)).toThrow('16000ms');
  const value=build([[10101021,0],[10101012,2500],[10101021,5000],[10101013,7500]],2600,5000);
  value.cnCombatContract.sourceInputSequence.inputs.at(-1).inputType=3;
  expect(()=>run(value)).toThrow('16000ms');
});

it('keeps the spent Q energy instead of reinitializing it at the second entry',()=>{
  const report=run(build([[10101021,0],[10101013,2500],[10101021,4000]],2600,4000));
  expect(report.deltas.filter(d=>d.trackKey==='selfEnergyChange'&&d.delta===-100)).toHaveLength(1);
  expect(report.snapshots.at(-1).after.selfEnergy.currentValue).toBeLessThan(50);
});

it('can start with Xiaoyu already controlled and later generate her actual entry',()=>{
  const report=run(build([[10101012,0],[10101021,2500]],1000,2500,{initialSlot:1}));
  expect(report.actions.map(a=>a.skillId)).toEqual([10101012,10101021]);
  expect(report.playerSwitchState.initial.controlledSlot).toBe(1);
  expect(report.playerSwitchState.releases.filter(r=>r.actorId!=null)).toMatchObject([{actionId:'a1',timeMs:2500,sourceSlot:203}]);
});

it('can leave from initial idle without inventing a prior skill action',()=>{
  const report=run(build([[10101021,4000]],2000,4000,{initialSlot:1,loadoutCatalog:{...attributes,effects},
    baseline:{nativePanel:1,nativeLoadout:1,nativeEquipment:[1460911,1461011,1461111,1461411].map(id=>({id,level:0,quality:0,grade:0}))}}));
  expect(report.actions).toHaveLength(1);
  expect(report.playerSwitchExits.switchEvents.filter(e=>e.eventType!==34).every(e=>e.sourceActionId===null)).toBe(true);
  expect(report.playerSwitchExits.exits[0]).toMatchObject({timeMs:2000,waitEndedAtMs:2000,leftAtMs:2460});
  expect(report.planningAdapter.initialEntry.requestId).toBe('return');
  expect(report.effects.equipment.some(e=>e.eventType===34&&e.timeMs===4000&&e.passed)).toBe(true);
});

it('dispatches actual entries to the source Star Moon four-piece effect and refreshes it on re-entry',()=>{
  const value=build([[10101021,0],[10101012,2500],[10101021,5000],[10101013,7500]],2600,5000,
    {grade:4,loadoutCatalog:{...attributes,effects},baseline:{nativePanel:1,nativeLoadout:1,
      nativeEquipment:[1460911,1461011,1461111,1461411].map(id=>({id,level:0,quality:0,grade:0}))}});
  const result=createCanonicalHeadlessCombatCore({gameData:value.gameData}).simulate(value),report=createCnResultReport(result);
  const entries=report.effects.equipment.filter(e=>e.eventType===34&&e.passed);
  expect(entries.map(e=>e.timeMs)).toEqual([0,5000]);
  expect(entries.map(e=>e.switchRequestId)).toEqual(['initial','return']);
  expect(report.playerSwitchExits.switchEvents.map(e=>[e.eventType,e.timeMs])).toEqual([[34,0],[15,2600],[35,2600],[34,5000]]);
  expect(report.activeLoadoutEffects.some(e=>e.expiresAtMs===20000)).toBe(true);
  const masteryFactor=run=>{
    const trace=run.trace.cnCombat.threeValue.snapshots.find(s=>s.trackKey==='enemyHpDamage'&&
      s.runtimeCalculatorInvocation.output.calculationTrace.some(t=>t.name==='mastery')).runtimeCalculatorInvocation.output.calculationTrace;
    const i=trace.findIndex(t=>t.name==='mastery');return {value:trace[i].value/trace[i-1].value,trace};
  };
  const onField=build([[10101013,0]],null,null,{initialSlot:1,grade:4,withoutSwitches:true,loadoutCatalog:{...attributes,effects},
    baseline:{nativePanel:1,nativeLoadout:1,nativeEquipment:[1460911,1461011,1461111,1461411].map(id=>({id,level:0,quality:0,grade:0}))}});
  const noEntry=createCanonicalHeadlessCombatCore({gameData:onField.gameData}).simulate(onField);
  expect(masteryFactor(result).value-masteryFactor(noEntry).value).toBeCloseTo(175/40,3);
  writeFileSync(new URL('../../../work/visual-continuation/player-reentry-star-moon-input-20261017.json',import.meta.url),JSON.stringify(value));
  writeFileSync(new URL('../../../work/visual-continuation/player-reentry-star-moon-report-20261017.json',import.meta.url),JSON.stringify(report,null,2));
  writeFileSync(new URL('../../../work/visual-continuation/player-reentry-star-moon-first-linked-hit-20261017.json',import.meta.url),JSON.stringify(masteryFactor(result),null,2));
});
