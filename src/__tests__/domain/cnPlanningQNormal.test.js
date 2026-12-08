import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import template from '../../data/cnPlanningSupportedQNormal.json';
import heavyTemplate from '../../data/cnPlanningSupportedQNormalHeavy.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const args=(count=3,offset=0)=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,
  // Independent A4's source freeze delays the Hero's next observed bridge.
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,initialEnergy:100},actions:[0,9500,10800,12240].slice(0,count+1).map((t,i)=>
    createCnPlanningActionDraft({id:`edited-${i}`,skillId:i===0?10101013:10101001,startMs:t+offset}))});
const simulate=request=>{const input=createCnPlanningCalculationInput(request);return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);};
it.each([[template,11704],[heavyTemplate,14364]])('keeps the shipped enhanced-chain source contract executable without adapter retiming', (source,total)=>{
  const input=structuredClone(source),run=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);
  expect(run.compilation.scenario.actions.find(a=>a.id==='enhanced-a5').startMs).toBe(12240);
  expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((sum,d)=>sum+d.delta,0)).toBe(total);
});
it('routes semantic follow-up inputs to ordinary A3 A4 A5 after bond expires',()=>{
  const request=args();request.template=heavyTemplate;
  [10700,12000,13440].forEach((time,i)=>{request.actions[i+1].startMs=time;});
  request.actions.push(createCnPlanningActionDraft({id:'edited-heavy',skillId:10101010,startMs:14340}));
  let run=simulate(request),parent='edited-heavy';const times=[];
  for(let i=0;i<3;i++) {
    const bridge=run.trace.cnCombat.cnActionBridges.journal.find(j=>j.kind==='update-begin'&&j.bridgeId.includes(`"${parent}"`)&&j.timeMs%100===0);
    expect(bridge).toBeDefined();times.push(bridge.timeMs);
    const next=`ordinary-follow-${i}`;
    request.actions.push(createCnPlanningActionDraft({id:next,skillId:10101001,startMs:bridge.timeMs}));
    run=simulate(request);parent=next;
    expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:next,skillId:[10101003,10101004,10101005][i]});
    expect(run.trace.cnCombat.cnActionProgramRuns.formSelections.at(-1).formIndex).toBe(0);
  }
  expect(run.trace.cnCombat.cnWindMarkGains.journal.at(-1).after).toBe(2);
  expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.actionId===parent&&d.trackKey==='enemyHpDamage')).toHaveLength(8);
  writeFileSync(new URL('../../../work/visual-continuation/planning-ordinary-follow-evidence-20261016.json',import.meta.url),JSON.stringify({times,
    totalDamage:run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
  const window=run.trace.cnCombat.cnActionProgramRuns.interruptWindows.find(w=>w.actionId===parent&&w.sourceSkillId===10101042);
  const heavyTime=window.observedUpdateTimes.find(t=>t%100===0);
  request.actions.push(createCnPlanningActionDraft({id:'second-heavy',skillId:10101010,startMs:heavyTime}));
  run=simulate(request);
  expect(run.trace.cnCombat.cnActionProgramRuns.formSelections.at(-1).formIndex).toBe(0);
  expect(run.trace.cnCombat.cnWindMarkGains.journal.at(-1).after).toBe(1);
  expect(run.trace.cnCombat.cnWindMarkGains.resolvedConsumptions.map(e=>e.actionId)).toEqual(['edited-heavy','second-heavy']);
  const bridge=run.trace.cnCombat.cnActionBridges.journal.find(j=>j.kind==='update-begin'&&j.bridgeId.includes('"second-heavy"')&&j.timeMs%100===0);
  request.actions.push(createCnPlanningActionDraft({id:'after-second-heavy',skillId:10101001,startMs:bridge.timeMs}));
  run=simulate(request);
  expect(run.compilation.scenario.actions.at(-1).skillId).toBe(10101003);
  writeFileSync(new URL('../../../work/visual-continuation/planning-repeated-heavy-evidence-20261016.json',import.meta.url),JSON.stringify({heavyTime,followTime:bridge.timeMs,
    totalDamage:run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
},30000);
it('continues three edited normal inputs after enhanced heavy using actual source windows',()=>{
  const request=args();request.template=heavyTemplate;
  request.actions.push(createCnPlanningActionDraft({id:'edited-heavy',skillId:10101010,startMs:13140}));
  let run=simulate(request),parent='edited-heavy';
  const times=[];
  for(let i=0;i<3;i++) {
    const bridge=run.trace.cnCombat.cnActionBridges.journal.find(j=>j.kind==='update-begin'&&j.bridgeId.includes(`"${parent}"`)&&j.timeMs%100===0);
    expect(bridge).toBeDefined();times.push(bridge.timeMs);
    const next=`follow-${i}`;
    request.actions.push(createCnPlanningActionDraft({id:next,skillId:10101001,startMs:bridge.timeMs}));
    run=simulate(request);parent=next;
    expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:next,skillId:[10101001,10101004,10101005][i]});
    expect(run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.actionId===next&&d.trackKey==='enemyHpDamage')).toHaveLength([9,12,5][i]);
  }
  expect(run.trace.cnCombat.cnIndependentAttributeSnapshots).toHaveLength(4);
  expect(run.trace.cnCombat.cnWindMarkGains.journal.at(-1).after).toBe(1);
  writeFileSync(new URL('../../../work/visual-continuation/planning-heavy-follow-evidence-20261016.json',import.meta.url),JSON.stringify({times,
    totalDamage:run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((s,d)=>s+d.delta,0)},null,2));
  request.actions[5].startMs=13240;
  expect(()=>simulate(request)).toThrow('observed active bridge');
},30000);
it('binds enhanced A5 heavy with edited IDs without changing the independent tail',()=>{
  const request=args(3,500);request.template=heavyTemplate;
  request.actions.push(createCnPlanningActionDraft({id:'edited-heavy',skillId:10101010,startMs:13640}));
  expect(inspectCnPlanningCalculation(request).enhancedNormalHeavyChain).toBe(true);
  const run=simulate(request),cn=run.trace.cnCombat;
  expect(run.compilation.scenario.actions.at(-1)).toMatchObject({id:'edited-heavy',skillId:10101042,startMs:13640});
  const hits=cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  expect(hits.reduce((s,d)=>s+d.delta,0)).toBe(14364);
  expect(hits.filter(d=>d.actionId==='edited-3').map(d=>d.delta)).toEqual(Array(5).fill(200));
  expect(cn.cnWindMarkGains.resolvedConsumptions.map(e=>[e.actionId,e.count])).toEqual([['edited-heavy',1]]);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(1);
  request.actions.at(-1).startMs=13000;
  expect(()=>simulate(request)).toThrow('active window');
});
it.each([1,2,3])('binds Q and %i enhanced inputs with edited IDs and shifted timing',count=>{
  const request=args(count,500),run=simulate(request),cn=run.trace.cnCombat;
  expect(inspectCnPlanningCalculation(request).enhancedNormalChain).toBe(true);
  expect(run.compilation.scenario.actions.map(a=>a.skillId)).toEqual([10101013,10101001,10101004,10101005].slice(0,count+1));
  expect(run.compilation.scenario.actions.map(a=>a.id)).toEqual(request.actions.map(a=>a.id));
  expect(cn.cnActionProgramRuns.formSelections.map(s=>s.formIndex)).toEqual([0,...Array(count).fill(1)]);
  const hits=cn.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage');
  expect(request.actions.slice(1).map(a=>hits.filter(d=>d.actionId===a.id).length)).toEqual([9,12,5].slice(0,count));
  expect(hits.reduce((s,d)=>s+d.delta,0)).toBe([9104,10704,11704][count-1]);
  expect(cn.cnWindMarkGains.journal.filter(j=>j.kind==='gain').map(j=>j.actionId)).toEqual(['edited-0','edited-0']);
  expect(cn.cnWindMarkGains.journal.at(-1).after).toBe(2);
  expect(request.actions.slice(1).every(a=>a.skillId===10101001)).toBe(true);
});
it('rejects missing energy, premature continuation and expired bond',()=>{
  const request=args();request.baseline.initialEnergy=0;
  expect(inspectCnPlanningCalculation(request).supported).toBe(false);
  request.baseline.initialEnergy=100;request.actions[2].startMs=9600;
  expect(()=>simulate(request)).toThrow();
  const oldTiming=args();oldTiming.actions[3].startMs=12100;
  expect(()=>simulate(oldTiming)).toThrow('observed active bridge');
  const expired=args(1);expired.actions[1].startMs=17000;
  expect(()=>simulate(expired)).toThrow('template missing');
});
