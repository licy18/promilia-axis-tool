import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedFreeInput.json';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {parseCnHeadlessReport} from '../../domain/cnHeadlessReport';
const request=actions=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},actions:actions.map(([skillId,startMs],i)=>
    createCnPlanningActionDraft({id:`dodge-${i}`,skillId,startMs}))});
const simulate=r=>{const input=createCnPlanningCalculationInput(r);return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);};

it('selects actual slot 204 during a grounded dodge and binds its three damage windows to the normal level',()=>{
  const r=request([[10101014,0],[10101001,100]]);
  r.baseline.skillLevel=12;
  expect(inspectCnPlanningCalculation(r).supported).toBe(true);
  const input=createCnPlanningCalculationInput(r);
  writeFileSync(new URL('../../../work/cb3-cn-2451868/dodge-cli-input.json',import.meta.url),JSON.stringify(input));
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),cn=result.trace.cnCombat,report=createCnResultReport(result);
  expect(result.compilation.scenario.actions.map(a=>[a.skillId,a.skillLevel])).toEqual([[10101014,1],[10101015,1]]);
  expect(result.compilation.scenario.cnPostCounterInputDerivations[0]).toMatchObject({skillSelection:'ground-dodge-state-slot-204',sourceSlot:204,fsmStateType:32});
  const hits=cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  expect(hits).toHaveLength(3);
  expect(hits.map(h=>[h.actionId,h.delta])).toEqual([['dodge-1',273],['dodge-1',273],['dodge-1',273]]);
  expect(report.totals).toEqual({enemyHpDamage:819,enemyToughnessDamage:27,selfEnergyChange:0});
  expect(report.groundDodge.casts[0].poolsAfter.map(p=>p.count)).toEqual([2,2]);
  expect(report.planningAdapter.inputSkillNames[10101015]).toBeTruthy();
  expect(parseCnHeadlessReport(report)).not.toBeNull();
  writeFileSync(new URL('../../../work/visual-continuation/planning-ground-dodge-first-20261017.json',import.meta.url),JSON.stringify(report,null,2));
});

it('uses the backstep source permission and normal inherited damage level without casting the foreign display hint',()=>{
  const result=simulate(request([[10101024,0],[10101001,20]])),report=createCnResultReport(result);
  expect(result.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101024,10101015]);
  expect(report.postCounterInputs[0]).toMatchObject({sourceSlot:204,skillSelection:'ground-dodge-state-slot-204'});
  expect(report.totals).toEqual({enemyHpDamage:390,enemyToughnessDamage:27,selfEnergyChange:0});
  expect(report.actions.some(a=>[10800115,10900115].includes(a.skillId))).toBe(false);
});

it('continues the dodge attack through its actual normal bridge and lets E cancel damage before the first hit',()=>{
  const chain=simulate(request([[10101014,0],[10101001,100],[10101001,500]]));
  expect(chain.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101014,10101015,10101001]);
  const cancelled=simulate(request([[10101014,0],[10101001,100],[10101012,120]]));
  expect(cancelled.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101014,10101015,10101012]);
  expect(cancelled.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.actionId==='dodge-1'&&d.trackKey==='enemyHpDamage')).toEqual([]);
  expect(createCnResultReport(cancelled).totals.enemyHpDamage).toBe(3000);
});

it('keeps Q bond, grade and Flower equipment in the same source core across a dodge and its normal restart',()=>{
  const r=request([[10101013,0],[10101014,6000],[10101001,6100],[10101001,6500],[10101001,10000]]);
  r.loadoutCatalog={...attributes,effects};
  Object.assign(r.baseline,{nativePanel:1,nativeLoadout:1,grade:6,soulessenceId:10122,soulessenceLevel:50,soulessenceRank:2,
    nativeEquipment:[1370111,1370211,1370311,1370411].map(id=>({id,level:0,quality:0,grade:0}))});
  const result=simulate(r),cn=result.trace.cnCombat;
  expect(result.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101013,10101014,10101015,10101001,10101001]);
  // The real dodge-attack continuous bridge sets index 0 explicitly. A later
  // idle release reads the still-active bond's current index instead.
  expect(result.compilation.scenario.cnBridgeDerivations.find(d=>d.actionId==='dodge-3')).toMatchObject({targetSkillIndex:0});
  expect(cn.cnActionProgramRuns.formSelections.find(s=>s.actionId==='dodge-3')).toMatchObject({formIndex:0,basis:'bridge-request'});
  expect(cn.cnActionProgramRuns.formSelections.find(s=>s.actionId==='dodge-4')).toMatchObject({formIndex:1,basis:'skill-index-state'});
  expect(cn.cnActionProgramRuns.groundDodge.sourceSnapshotId).toBe(r.planning.source.sourceSnapshotId);
  expect(cn.cnEquipmentEvents.some(e=>e.actionId==='dodge-2'&&e.eventType===1)).toBe(true);
});

it('returns to the source normal root after the real dodge main player stops',()=>{
  const result=simulate(request([[10101014,0],[10101001,1400]]));
  expect(result.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101014,10101001]);
  expect(result.compilation.scenario.cnPostCounterInputDerivations[0]).toMatchObject({skillSelection:'hero-attackSkill',policy:'standing-main-player-stopped-reference'});
  expect(result.trace.cnCombat.cnActionProgramRuns.mainSkillLifecycles[0]).toMatchObject({configuredFrameCount:80,finalFrame:79,sourceConfiguredStopReached:true});
});

it('does not consume SP or damage on dodge, and charges both direction slots on every cast',()=>{
  const result=simulate(request([[10101014,0],[10101014,240],[10101024,480]])),cn=result.trace.cnCombat;
  const resource=cn.cnActionProgramRuns.groundDodge;
  expect(resource.casts.map(c=>c.sourceSlot)).toEqual([101,101,102]);
  expect(resource.casts.map(c=>c.poolsAfter.map(p=>p.count))).toEqual([[2,2],[1,1],[0,0]]);
  expect(resource.journal.filter(j=>j.operation==='cooldown-recovered').map(j=>j.timeMs)).toEqual([1500,1500]);
  expect(cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage'||d.trackKey==='selfEnergyChange')).toEqual([]);
  const group=cn.cnActionProgramRuns.journal.find(j=>j.kind==='track-group-selection');
  expect(group.forbiddenGroupMask).toBe(2);
});

it('rejects a fourth dodge through the other slot before cooldown recovery',()=>{
  expect(()=>simulate(request([[10101014,0],[10101014,240],[10101024,480],[10101014,1080]]))).toThrow('连续使用次数耗尽');
  // 50 Q16 0.02-second ticks leave a positive raw remainder; the next tick recovers.
  expect(()=>simulate(request([[10101014,0],[10101014,240],[10101024,480],[10101014,1480]]))).toThrow('连续使用次数耗尽');
  const result=simulate(request([[10101014,0],[10101014,240],[10101024,480],[10101014,1500]]));
  expect(result.trace.cnCombat.cnActionProgramRuns.groundDodge.casts.at(-1).poolsAfter.map(p=>p.count)).toEqual([2,2]);
});

it.each([[1200,0,false],[1220,2,true]])('uses the source float32 fixed hint window at %ims', (time,count,reset)=>{
  const result=simulate(request([[10101014,0],[10101014,240],[10101014,time]]));
  const resource=result.trace.cnCombat.cnActionProgramRuns.groundDodge;
  expect(resource.casts.at(-1).poolsAfter.map(p=>p.count)).toEqual([count,count]);
  expect(resource.journal.filter(j=>j.operation==='cast').at(-1).windowReset).toBe(reset);
});

it('rejects early attacks and repeated dodges outside their actual source permission windows',()=>{
  expect(()=>simulate(request([[10101014,0],[10101001,80]]))).toThrow('未经过来源许可窗口');
  expect(()=>simulate(request([[10101014,0],[10101014,200]]))).toThrow('未经过来源许可窗口');
  expect(()=>simulate(request([[10101024,0],[10101024,200]]))).toThrow('未经过来源许可窗口');
});

it('keeps the declared ground state explicit and rejects unsupported initial marker or WitchTime state',()=>{
  for(const patch of [{initialMarkerCount:1},{witchTime:true},{grounded:false}]) {
    const input=createCnPlanningCalculationInput(request([[10101014,0],[10101001,100]]));
    Object.assign(input.cnCombatContract.groundDodge,patch);
    expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('grounded tap');
  }
});
