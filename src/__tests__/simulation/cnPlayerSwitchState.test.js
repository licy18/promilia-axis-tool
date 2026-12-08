import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import {compileCnPlayerSwitchState} from '../../simulation/mechanics/cnPlayerSwitchState';
import source from '../../data/cnPlayerSwitchSource.json';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';

const context=patch=>({inBattle:true,battleSwitchState:true,functionForbid:false,switchInputAllowed:true,kiBoTransformControl:false,
  ultimateCameraActive:false,sourceTimelineActive:false,targetTimelineActive:false,sourceRidingOff:false,sourceUnderControl:false,
  sourceDead:false,targetAlive:true,sourceValid:true,targetValid:true,targetCanSwitchIn:true,targetExitInterruptible:false,
  spatialAllowed:true,targetFluent:'none',...patch});
const input=(timeMs=0,targetSlot=1,patch={})=>({id:`switch-${timeMs}`,timeMs,targetSlot,force:false,
  freezeEnterSkill:false,freezeLeaveSkill:false,entryActionId:'qualified-entry',context:context(),...patch});
const binding=(inputs=[input()])=>({policy:'source-declared-player-switch-state-reference',sourceSnapshotId:source.sourceSnapshotId,
  stepMs:20,clockPolicy:'relative-unscaled-global-before-input-reference',worldAiOverride:false,
  playerPropertyPolicy:'default-config-no-extra-player-property-reference',
  initial:{policy:'source-fight-start-reference',controlledSlot:0,energy:0,recoverTimerSeconds:0,formationDeadlineSeconds:0,
    stateCooldownActive:false,stateCooldownSeconds:0,timeUtilityOriginSeconds:0},
  roster:[{slot:0,entityId:'previous-hero',characterId:101003,actorId:null},{slot:1,entityId:'xiaoyu-entity',characterId:101010,actorId:'actor-101010'}],inputs});
const scenario={build:'2160028',rulesetId:'cn-pc-0.3.0.6',sourceSnapshot:{id:source.sourceSnapshotId},
  actors:[{id:'actor-101010',characterId:101010}],time:{durationMs:10000}};
const run=b=>compileCnPlayerSwitchState({scenario,contract:{playerSwitches:b}});

it('uses the actually reachable hero graph and keeps the disconnected energy debit inactive',()=>{
  expect(source.graphs.find(g=>g.logicalName.endsWith('_hero_leave')).mutations).toEqual([{nodeId:'21',delta:-1,reachable:false}]);
  expect(source.graphs.find(g=>g.logicalName===source.activeGraph).mutations).toEqual([]);
  const b=binding();b.initial={...b.initial,policy:'declared-current-state-reference',energy:2};
  const r=run(b);
  expect(r.requests[0]).toMatchObject({accepted:true,from:'previous-hero',to:'xiaoyu-entity',before:{energy:2},after:{energy:2,controlledSlot:1}});
  expect(r.releases).toMatchObject([{actorId:'actor-101010',sourceSlot:203,timeMs:0}]);
});

it('separates battle state cooldown from the nonbattle formation deadline',()=>{
  const battle=run(binding([input(),input(380,0),input(400,0)]));
  expect(battle.requests.map(r=>[r.accepted,r.reason??null])).toEqual([[true,null],[false,'native-switch-state-cooldown'],[true,null]]);
  expect(battle.requests[2].before.formationDeadlineSeconds).toBe(1);
  const peaceful=run(binding([input(0,1,{context:context({inBattle:false,battleSwitchState:false})}),
    input(400,0,{context:context({inBattle:false,battleSwitchState:false})}),
    input(1000,0,{context:context({inBattle:false,battleSwitchState:false})})]));
  expect(peaceful.requests.map(r=>[r.accepted,r.reason??null])).toEqual([[true,null],[false,'formation-switch-deadline'],[true,null]]);
});

it('accepts the native inactive negative cooldown residue and reinitializes it on the next switch',()=>{
  const previous=run(binding()).final;
  expect(previous.stateCooldownActive).toBe(false);expect(previous.stateCooldownSeconds).toBeLessThan(0);
  const b=binding([input(0,0)]);
  b.initial={...previous,policy:'declared-current-state-reference',timeUtilityOriginSeconds:10};
  const r=run(b);
  expect(r.requests[0]).toMatchObject({accepted:true,after:{stateCooldownActive:true}});
  expect(r.requests[0].after.stateCooldownSeconds).toBeCloseTo(0.4,6);
  b.initial.stateCooldownActive=true;
  expect(()=>run(b)).toThrow('native player-state baseline');
});

it('allows zero-energy ordinary input but rejects under-control input until real Q16 timer recovery',()=>{
  const r=run(binding([input(8000,1,{context:context({sourceUnderControl:true})}),
    input(8020,1,{context:context({sourceUnderControl:true})})]));
  expect(r.requests[0]).toMatchObject({accepted:false,reason:'under-control-without-switch-energy'});
  expect(r.requests[1]).toMatchObject({accepted:true,before:{energy:1},after:{energy:1}});
  expect(r.journal.find(e=>e.operation==='energy-recovered').timeMs).toBe(8020);
});

it('pauses source energy recovery during the declared battle enter timeline',()=>{
  const b=binding([input(9000,1,{context:context({sourceUnderControl:true})}),input(9020,1,{context:context({sourceUnderControl:true})})]);
  b.battleEnterTimelineWindows=[{startMs:20,endMs:1020}];
  const r=run(b);
  expect(r.requests.map(r=>r.accepted)).toEqual([false,true]);
  expect(r.journal.find(e=>e.operation==='energy-recovered').timeMs).toBe(9020);
});

it.each([
  [{targetAlive:false},'target-dead'],[{switchInputAllowed:false},'source-switch-input-ignored'],
  [{ultimateCameraActive:true},'ultimate-camera'],[{sourceTimelineActive:true},'hero-skill-timeline'],
  [{targetFluent:'switch-exit'},'target-fluent-not-interruptible'],[{spatialAllowed:false},'source-spatial-condition']
])('checks declared current source flags %j', (patch,reason)=>{
  expect(run(binding([input(0,1,{context:context(patch)})])).requests[0]).toMatchObject({accepted:false,reason});
});

it('binds a qualified switch to actual entry, subsequent E/Q and the common numerical core',()=>{
  const request={planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,inputPolicy:'source-windows',
    baseline:{...CN_PLANNING_REFERENCE_BASELINE,grade:2,initialEnergy:100},
    actions:[[10101021,0],[10101012,2500],[10101013,2520]].map(([skillId,startMs],index)=>
      createCnPlanningActionDraft({id:index===0?'qualified-entry':`qualified-${index}`,skillId,startMs}))};
  const build=()=>{
    const value=createCnPlanningCalculationInput(request);
    value.cnCombatContract.sourceInputSequence.initialEntry.policy='source-player-switch-qualified-reference';
    value.cnCombatContract.playerSwitches=binding();return value;
  };
  const value=build();
  const result=createCanonicalHeadlessCombatCore({gameData:value.gameData}).simulate(value),report=createCnResultReport(result);
  expect(report.playerSwitchState.requests[0].accepted).toBe(true);
  expect(report.planningAdapter.initialEntry).toMatchObject({prerequisitesAssumedSatisfied:false,validatedPlayerStateReference:true});
  expect(report.totals.enemyHpDamage).toBe(15511);
  expect(parseCnHeadlessReport(report)).not.toBeNull();
  writeFileSync(new URL('../../../work/visual-continuation/qualified-entry-input-20261017.json',import.meta.url),JSON.stringify(value));
  writeFileSync(new URL('../../../work/visual-continuation/qualified-entry-report-20261017.json',import.meta.url),JSON.stringify(report,null,2));
  const denied=build();denied.cnCombatContract.playerSwitches.inputs[0].context.sourceUnderControl=true;
  expect(()=>createCanonicalHeadlessCombatCore({gameData:denied.gameData}).simulate(denied)).toThrow('under-control-without-switch-energy');
  const wrong=build();wrong.cnCombatContract.playerSwitches.inputs[0].entryActionId='other-action';
  expect(()=>createCanonicalHeadlessCombatCore({gameData:wrong.gameData}).simulate(wrong)).toThrow('actual target entity');
});
