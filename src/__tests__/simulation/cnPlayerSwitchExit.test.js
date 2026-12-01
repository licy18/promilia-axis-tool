import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
import {resolveCnPlayerControlAt} from '../../simulation/mechanics/cnPlayerSwitchState';
import {compileCnPlayerSwitchState} from '../../simulation/mechanics/cnPlayerSwitchState';
import {compileCnProject} from '../../simulation/compiler/compileCnProject';
import {createCnHeroGradeElementRuntime} from '../../simulation/mechanics/cnHeroGradeElements';

const context=()=>({inBattle:true,battleSwitchState:true,functionForbid:false,switchInputAllowed:true,kiBoTransformControl:false,
  ultimateCameraActive:false,sourceTimelineActive:false,targetTimelineActive:false,sourceRidingOff:false,sourceUnderControl:false,
  sourceDead:false,targetAlive:true,sourceValid:true,targetValid:true,targetCanSwitchIn:true,targetExitInterruptible:false,
  spatialAllowed:true,targetFluent:'none'});
const switchInput=(id,timeMs,targetSlot)=>({id,timeMs,targetSlot,force:false,freezeEnterSkill:false,freezeLeaveSkill:false,
  entryActionId:id==='entry'?'observed-entry':null,context:context()});
function build(actions,exitAt,grade=2) {
  const value=createCnPlanningCalculationInput({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
    inputPolicy:'source-windows',baseline:{...CN_PLANNING_REFERENCE_BASELINE,grade,initialEnergy:100},
    actions:actions.map(([skillId,startMs],index)=>createCnPlanningActionDraft({id:index===0?'observed-entry':`action-${index}`,skillId,startMs}))});
  const c=value.cnCombatContract;
  c.sourceInputSequence.initialEntry.policy='source-player-switch-qualified-reference';
  c.playerSwitches={policy:'source-declared-player-switch-state-reference',sourceSnapshotId:'cn-pc-2451868-planning',stepMs:20,
    clockPolicy:'relative-unscaled-global-before-input-reference',worldAiOverride:false,playerPropertyPolicy:'default-config-no-extra-player-property-reference',
    exitPolicy:'source-hero-main-no-leave-skill-reference',worldUpdatePhase:'after-main-before-independent-reference',
    pendingSkillPolicy:'none-between-observed-inputs-reference',
    initial:{policy:'source-fight-start-reference',controlledSlot:0,energy:0,recoverTimerSeconds:0,formationDeadlineSeconds:0,
      stateCooldownActive:false,stateCooldownSeconds:0,timeUtilityOriginSeconds:0},
    roster:[{slot:0,entityId:'external-hero',characterId:101003,actorId:null},{slot:1,entityId:'xiaoyu',characterId:101010,actorId:'actor-101010'}],
    inputs:[switchInput('entry',0,1),...(exitAt==null?[]:[switchInput('exit',exitAt,0)])]};
  if(c.automaticWindMarks?.refundObserver)c.automaticWindMarks.refundObserver.controllingActorPolicy='source-player-switch-state-reference';
  if(c.initialHeroGradeElements)c.initialHeroGradeElements.controlPolicy='source-player-switch-state-reference';
  return value;
}
const run=value=>createCnResultReport(createCanonicalHeadlessCombatCore({gameData:value.gameData}).simulate(value));

it('keeps E running off field until its actual swap window and graph delay end',()=>{
  const value=build([[10101021,0],[10101012,2500]],2600),report=run(value);
  const exit=report.playerSwitchExits.exits[0],life=report.mainSkillLifecycles.find(l=>l.skillId===10101012);
  expect(exit).toMatchObject({timeMs:2600,canSwapAtSwitch:true,entityLeft:true,inheritElementClearPending:true});
  expect(exit.waitEndedAtMs).toBeGreaterThan(2600);expect(exit.leftAtMs-exit.waitEndedAtMs).toBe(460);
  expect(life).toMatchObject({termination:'source-player-switch-stop',playerStopApplied:true,stoppedAtMs:exit.leftAtMs});
  const hits=report.deltas.filter(d=>d.trackKey==='enemyHpDamage'&&d.actionId==='action-1');
  expect(hits.some(h=>h.timeMs>2600&&h.timeMs<exit.leftAtMs)).toBe(true);
  expect(hits.every(h=>h.timeMs<=life.stoppedAtMs)).toBe(true);
  expect(report.playerSwitchState.final.controlledEntityId).toBe('external-hero');
  expect(parseCnHeadlessReport(report)).toBe(report);
  const malformed=structuredClone(report);malformed.playerSwitchExits.exits[0]=null;
  expect(parseCnHeadlessReport(malformed)).toBeNull();
  const state=report.playerSwitchState;
  expect(resolveCnPlayerControlAt(state,2600,[130,2,1]).actorId).toBe('actor-101010');
  expect(resolveCnPlayerControlAt(state,2600,[130,3,0]).actorId).toBeNull();
  expect(()=>resolveCnPlayerControlAt(state,2600,[1,2,3])).toThrow('shared-world source phase');
  writeFileSync(new URL('../../../work/visual-continuation/player-exit-e-input-20261017.json',import.meta.url),JSON.stringify(value));
  writeFileSync(new URL('../../../work/visual-continuation/player-exit-e-report-20261017.json',import.meta.url),JSON.stringify(report,null,2));
  const missing=structuredClone(value),t=missing.cnCombatContract.automaticActionPrograms.templates.find(t=>t.skillId===10101012);
  t.selectedOrdinals=t.selectedOrdinals.filter(n=>n!==25);
  expect(()=>run(missing)).toThrow('complete source swap-cancel selection');
});

it('routes the actual six-string linked-damage listener through control before and after the declared switch phase',()=>{
  const value=build([[10101021,0]],2600,6),contract=value.cnCombatContract;
  const scenario=compileCnProject(value.project,value.gameData,{cnActionCostPolicy:'source-base-sp-cost'});
  const state=compileCnPlayerSwitchState({scenario,contract}),commands=[];
  const runtime=createCnHeroGradeElementRuntime({scenario,binding:contract.initialHeroGradeElements,
    objects:contract.targetInjections.objects,playerSwitchState:state,onCommand:c=>commands.push(c)});
  const leaf=contract.targetInjections.objects.find(o=>o.data.fields.elementConfigId===796);
  const packet=(id,timeMs,path)=>({hitKey:id,actorId:'actor-101010',actionId:'observed-entry',timeMs,sourceSequencePath:path,
    sourceIdentity:{asset:leaf.source.assetPath,localId:leaf.source.localId},damage:{mode:'overlimit',propertyTags:leaf.data.fields.types}});
  expect(runtime.beforeHp(packet('before',2580,[129,3,0]))).toBe(true);
  expect(runtime.beforeHp(packet('same-main',2600,[130,2,1]))).toBe(true);
  expect(runtime.beforeHp(packet('same-independent',2600,[130,3,0]))).toBe(false);
  expect(runtime.beforeHp(packet('after',2620,[131,3,0]))).toBe(false);
  expect(commands).toHaveLength(2);
  expect(runtime.journal.at(-1)).toMatchObject({admitted:false,playerControl:{actorId:null,entityId:'external-hero'}});
});

it.each([
  ['entry',[[10101021,0]],400],['Q',[[10101021,0],[10101013,2500]],5500]
])('cannot bypass the executed %s camera by declaring the source timeline inactive',(_name,actions,exitAt)=>{
  const value=build(actions,exitAt);
  expect(()=>run(value)).toThrow('executed source skill timeline');
});

it('stops the main A4 on exit while its already born independent tail continues',()=>{
  const actions=[[10101021,0],[10101013,2500],[10101001,8500],[10101001,9800]];
  const baseline=run(build(actions,null,6));
  writeFileSync(new URL('../../../work/visual-continuation/player-exit-a4-baseline-20261017.json',import.meta.url),JSON.stringify(baseline,null,2));
  const birth=baseline.independentSkillRequests.find(r=>r.actionId==='action-3');
  expect(birth?.instancePending).toBe(false);
  const exitAt=birth.timeMs+40,value=build(actions,exitAt,6),report=run(value);
  expect(report.playerSwitchExits.exits[0]).toMatchObject({timeMs:exitAt,canSwapAtSwitch:false,entityLeft:true});
  expect(report.mainSkillLifecycles.find(l=>l.actionId==='action-3')).toMatchObject({termination:'source-player-switch-stop',stoppedAtMs:exitAt});
  expect(report.deltas.some(d=>d.trackKey==='enemyHpDamage'&&d.actionId==='action-3'&&d.timeMs>exitAt)).toBe(true);
  const actual=report.independentSkillRequests.find(r=>r.actionId==='action-3');
  expect(actual.lifecycle.playerStoppedAtMs).toBeGreaterThan(exitAt);
  expect(report.wholeCharacterAccepted).toBe(false);
  writeFileSync(new URL('../../../work/visual-continuation/player-exit-a4-input-20261017.json',import.meta.url),JSON.stringify(value));
  writeFileSync(new URL('../../../work/visual-continuation/player-exit-a4-report-20261017.json',import.meta.url),JSON.stringify(report,null,2));
},30000);
