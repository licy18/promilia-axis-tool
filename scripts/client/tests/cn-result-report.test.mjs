import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCnResultReport} from '../cn-result-report.mjs';

test('compact report preserves clamped resource changes and unresolved sources without copying source trees',()=>{
  const hugeInstruction={ordinal:3,opcode:'native-behavior',behaviorType:'Unknown',fields:{unused:'x'.repeat(100000)}};
  const run={compilation:{hashes:{input:'example'},scenario:{actions:[{id:'a',actorId:'hero',skillId:10101012,startMs:0,endMs:1000,durationMs:1000}]}},
    trace:{cnCombat:{identity:{dataBuild:'2243147'},threeValue:{runtimeDeltas:[{trackKey:'selfEnergyChange',delta:3}],
      snapshots:[{trackKey:'selfEnergyChange',before:{selfEnergy:{currentValue:99}},after:{selfEnergy:{currentValue:100}}}]},
      cnActionProgramRuns:{unhandled:[{actionId:'a',ordinal:3,instruction:hugeInstruction}]},cnUnhandledActionEffects:[{sourceKey:'unknown|0',type:'Unknown'}]}}};
  const report=createCnResultReport(run,'input.json');
  assert.equal(report.totals.selfEnergyChange,3);
  assert.equal(report.appliedTotals.selfEnergyChange,1);
  assert.equal(report.unhandled.actionEffects[0].sourceKey,'unknown|0');
  assert.equal(report.unhandled.programOperations[0].instruction.behaviorType,'Unknown');
  assert.equal(report.wholeCharacterAccepted,false);
  assert.ok(JSON.stringify(report).length<5000);
  assert.equal(hugeInstruction.fields.unused.length,100000);
  run.compilation.scenario.actors=[{id:'hero',characterId:101010}];
  run.compilation.input={cnCombatContract:{automaticActionPrograms:{templates:[{ownerKey:'hero:101010',skillId:10101012,selectedOrdinals:[3],
    program:{formIndex:0,instructions:[hugeInstruction,{ordinal:4,opcode:'native-behavior',behaviorType:'ConfigAnimationBehaviorData'}]}}]}}};
  run.trace.cnCombat.cnCounterTriggers={journal:[{eventId:'full',triggered:false,reason:'condition'}]};
  run.trace.cnCombat.cnCounterDispels={unhandled:[{sourceKey:'missing-child|0',type:'Unknown'}]};
  run.trace.cnCombat.cnWindMarkGains={refundTriggers:[{id:'refund',listenerId:'observer',consumptionId:'consume',
    actorId:'hero',elementId:750,amount:1,targetScope:'team',status:'pending-element-injection'}]};
  const coverage=createCnResultReport(run,'input.json');
  assert.equal(coverage.instructionCoverage[0].selectedCount,1);
  assert.equal(coverage.instructionCoverage[0].totalCount,2);
  assert.deepEqual(coverage.instructionCoverage[0].unselected.map(i=>i.ordinal),[4]);
  assert.equal(coverage.effects.counterTriggers[0].triggered,false);
  assert.equal(coverage.unhandled.counterDispels[0].sourceKey,'missing-child|0');
  assert.equal(coverage.effects.windRefundTriggers[0].targetScope,'team');
  assert.equal(coverage.unhandled.windRefundInjections[0].status,'pending-element-injection');
  assert.equal(coverage.effects.wind.length,0);
  run.trace.cnCombat.cnWindMarkGains.refundTriggers[0].status='injected';
  const settled=createCnResultReport(run,'input.json');
  assert.equal(settled.unhandled.windRefundInjections.length,0);
  assert.equal(settled.effects.windRefundTriggers[0].status,'injected');
  run.trace.cnCombat.cnWindMarkGains.refundClock={policy:'stationary-unscaled-reference',stepMs:20,phaseOrder:'after-source-events',timeScale:1,basis:'scenario-reference'};
  const reference=createCnResultReport(run,'input.json');
  assert.match(reference.scope,/不变速参考时钟/);
  assert.equal(reference.refundClock.phaseOrder,'after-source-events');
  run.trace.cnCombat.cnActionProgramRuns.worldClock={policy:'preloaded-shared-world-reference',stepMs:20,
    entityOrder:'main-before-independent-birth-order',independentInstanceCount:2,scope:'explicit-grid-and-entity-order-reference',
    phases:Array.from({length:100},()=>({large:'x'.repeat(1000)}))};
  const shared=createCnResultReport(run,'input.json');
  assert.equal(shared.independentWorldClock.phaseCount,100);
  assert.equal(shared.independentWorldClock.independentInstanceCount,2);
  assert.match(shared.scope,/共享世界参考调度/);
  assert.ok(JSON.stringify(shared).length<6000);
});
