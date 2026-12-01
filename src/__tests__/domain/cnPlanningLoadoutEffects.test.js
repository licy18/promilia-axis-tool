import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import attributes from '../../data/cnPlanningLoadoutCatalog.json';
import effects from '../../data/cnPlanningLoadoutEffects.json';
import e from '../../data/cnPlanningSupportedE.json';
import q from '../../data/cnPlanningSupportedQE.json';
import heavy from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {resolveActiveEffectsAt} from '../../simulation/runtime/effectRuntimeTimeline';
const catalog={...attributes,effects};
const request=(template=e,actions=[[10101012,0]])=>({planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,loadoutCatalog:catalog,
  actions:actions.map(([skillId,startMs],i)=>createCnPlanningActionDraft({id:`loadout-dynamic-${i}`,skillId,startMs})),
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,soulessenceId:10121,soulessenceLevel:50,soulessenceRank:2}});
const run=r=>{const input=createCnPlanningCalculationInput(r);return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);};
const traces=result=>result.trace.cnCombat.threeValue.snapshots.filter(s=>s.trackKey==='enemyHpDamage')
  .map(s=>({timeMs:s.timeMs,actionId:s.actionId,hitKey:s.hitKey,trace:s.runtimeCalculatorInvocation.output.calculationTrace}));
const total=result=>result.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((sum,d)=>sum+d.delta,0);
it('executes source E tags for all Origami grades and applies the level-specific wind bonus before its first output',()=>{
  const results=[];
  for(const grade of [0,4]) {
    const r=request();r.baseline.soulessenceGrade=grade;
    expect(inspectCnPlanningCalculation(r).issues).toEqual([]);
    const result=run(r),journal=result.trace.cnCombat.cnEquipmentEvents;
    const cast=journal.filter(j=>j.eventType===5&&j.passed);
    expect(cast).toHaveLength(1);expect(cast[0].timeMs).toBe(0);
    const first=traces(result)[0].trace;
    expect(first.find(t=>t.name==='element').value/first.find(t=>t.name==='unified-defense').value).toBeCloseTo(grade===0?1.06:1.12,4);
    const report=createCnResultReport(result);
    expect(report.effects.equipment.some(e=>e.eventType===5&&e.passed&&e.timeMs===0)).toBe(true);
    expect(report.activeLoadoutEffects).toEqual(expect.arrayContaining([expect.objectContaining({expiresAtMs:20000,permanent:false})]));
    results.push({grade,damage:total(result),cast});
  }
  expect(results[1].damage).toBeGreaterThan(results[0].damage);
  writeFileSync(new URL('../../../work/visual-continuation/planning-origami-dynamic-20261017.json',import.meta.url),JSON.stringify(results,null,2));
});
it('gives Flower three source stacks on Q and expires them before the later light consumption',()=>{
  const r=request(q,[[10101013,0]]);Object.assign(r.baseline,{soulessenceId:10122,grade:4,initialEnergy:100});
  const result=run(r),timeline=result.simulation.effectTimeline.events;
  writeFileSync(new URL('../../../work/visual-continuation/planning-flower-q-dynamic-20261017.json',import.meta.url),JSON.stringify({
    damage:total(result),events:timeline.filter(e=>e.effectId?.includes('ast_19005704.asset')),journal:result.trace.cnCombat.cnEquipmentEvents,linked:traces(result).filter(t=>t.timeMs===4680)},null,2));
  const applications=timeline.filter(e=>e.effectId?.includes('ast_19005704.asset')&&['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));
  expect(applications.some(e=>e.stackAfter===3)).toBe(true);
  expect(timeline.find(e=>e.effectId?.includes('ast_19005704.asset')&&e.type==='EFFECT_EXPIRED').timeMs).toBe(4000);
  const linked=traces(result).find(t=>t.timeMs===4680&&t.trace.some(p=>p.name==='mastery-critical'));
  expect(linked).toBeTruthy();expect(linked.trace.find(t=>t.name==='native-mastery-critical-property').value).toBe(0);
});
it('copies two and three Flower stacks into the actual A4 and A5 independent instances',()=>{
  const r=request(heavy,[[10101010,0],[10101010,1400],[10101010,2800],[10101001,5400],[10101001,6700],[10101001,8140]]);
  r.baseline.soulessenceId=10122;
  const result=run(r),snapshots=result.trace.cnCombat.cnIndependentAttributeSnapshots;
  expect(snapshots.map(s=>s.modifiers.find(m=>m.attributeId===231)?.stacks)).toEqual([2,3]);
  expect(snapshots.every(s=>s.modifiers.find(m=>m.attributeId===231)?.valueRaw===350)).toBe(true);
  expect(traces(result).some(t=>t.trace.some(p=>p.name==='independent-creation-attributes'))).toBe(true);
  const input=createCnPlanningCalculationInput(r);delete input.cnCombatContract.automaticLoadoutElements;
  expect(()=>createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input)).toThrow('source initialization');
});
it('applies source BeforeDamage Flower mastery, set stacks and grade-six critical chance to the triggering output',()=>{
  const r=request(heavy,[[10101010,0],[10101010,1400],[10101001,4000],[10101001,5300],[10101001,6740],
    [10101010,7640],[10101001,8740],[10101001,10040],[10101001,11480],[10101010,12380]]);
  Object.assign(r.baseline,{grade:6,soulessenceId:10122,nativeEquipment:[1370111,1370211,1370311,1370411].map(id=>({id,level:0,quality:0,grade:0}))});
  const input=createCnPlanningCalculationInput(r);input.cnCombatContract.automaticWindConsumption.damageByActor['actor-101010'].criticalRandom=0.2;
  const result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),cn=result.trace.cnCombat;
  const linked=traces(result).filter(t=>cn.cnHeroGradeElements.some(e=>e.hitKey===t.hitKey&&e.admitted));
  const linkedActions=new Set(linked.map(hit=>hit.actionId));
  const ownEvents=cn.cnBulletRuns.ownEvents.filter(event=>linkedActions.has(event.actionId));
  const creators=new Set(ownEvents.map(event=>event.bulletInstanceId));
  writeFileSync('work/cn-team-switch/before-damage-flower-bullet-timing-proof.json',JSON.stringify({linked,ownEvents,
    clocks:cn.cnBulletRuns.fixedClockPlans.filter(plan=>creators.has(plan.bulletInstanceId))},null,2)+'\n');
  // Current BulletEntity uses UpdateSkillFrame's native substep deferral.
  expect(linked.map(t=>t.timeMs)).toEqual([9400,14140]);
  expect(linked.every(hit=>ownEvents.some(event=>event.timeMs===hit.timeMs&&event.actionId===hit.actionId))).toBe(true);
  const ratio=(t,a,b)=>t.trace.find(p=>p.name===a).value/t.trace.find(p=>p.name===b).value;
  const firstPacket=cn.cnCommonMarkPackets.find(packet=>packet.hitKey===linked[0].hitKey);
  const active=resolveActiveEffectsAt(result.simulation.effectTimeline,linked[0].timeMs,{targetKind:'actor',targetId:'actor-101010',calculatorOnly:true,
    settlingSourceSequencePath:[...firstPacket.sourceSequencePath,0,2,Number.MAX_SAFE_INTEGER]});
  writeFileSync('work/cn-team-switch/before-damage-flower-timing-proof.json',JSON.stringify({linked,
    active:active.filter(e=>e.modifiers?.some(m=>[21,229,231].includes(m.attributeId))).map(e=>({id:e.effectId,name:e.effectName,
      source:e.sourceIdentity,timeMs:e.timeMs,expiresAtMs:e.expiresAtMs,modifiers:e.modifiers,stacks:e.stacks,sourceSequencePath:e.sourceSequencePath})),
    equipment:cn.cnEquipmentEvents,native:cn.cnLayerInjections.filter(e=>e.eventType===1)},null,2)+'\n');
  const setRule=effects.sets.find(p=>p.setId===7).rules.find(r=>r.effects.some(e=>e.elementId===199999089)),
    flowerRule=effects.gradeSkills.find(p=>p.skillEntryId===1900570&&p.level===1).rules.find(r=>r.effects.some(e=>e.elementId===19005703));
  expect(setRule.eventType).toBe(1);expect(setRule.effects[0].modifiers[0].valueRaw).toBe(700);
  expect(flowerRule.eventType).toBe(1);expect(flowerRule.effects[0].modifiers[0].valueRaw).toBe(1100);
  expect(ratio(linked[0],'general','element')).toBeCloseTo(1.60,4);
  // The initial bond expires at 12680ms. The second linked hit still has
  // the static bonus and two set stacks, including this hit's BeforeDamage
  // stack; the bond has expired.
  expect(ratio(linked[1],'general','element')).toBeCloseTo(1.17,4);
  const mastery=result.compilation.scenario.actors[0].cnCultivationAttributes.attributes.find(a=>a.id===229).effectiveValue;
  writeFileSync('work/cn-team-switch/before-damage-flower-mastery-diagnostic.json',JSON.stringify({mastery,linked,
    events:result.simulation.effectTimeline.events.filter(e=>e.modifiers?.some(m=>m.attributeId===229)).map(({type,timeMs,sourceSequencePath,effectId,effectName,modifiers,stackAfter})=>({type,timeMs,sourceSequencePath,effectId,effectName,modifiers,stackAfter}))},null,2));
  // The bond's 25% and Flower's BeforeDamage 11% are both present on hit one.
  expect(ratio(linked[0],'mastery','general')).toBeCloseTo(1+mastery*1.36/40,4);
  expect(ratio(linked[1],'mastery','general')).toBeCloseTo(1+mastery*1.11/40,4);
  expect(linked.map(t=>ratio(t,'mastery-critical','mastery'))).toEqual([2,2]);
  const report=createCnResultReport(result);
  writeFileSync('work/cn-team-switch/before-damage-flower-set-six-dynamic.json',JSON.stringify({
    damage:total(result),linked,journal:cn.cnEquipmentEvents,snapshots:cn.cnIndependentAttributeSnapshots,reportEquipment:report.effects.equipment},null,2));
},30000);

it('retains the element-ID damage property for the legacy template real wind output',()=>{
 const r=request(heavy,[[10101010,0],[10101010,1400],[10101001,4000],[10101001,5300],[10101001,6740],[10101010,7640]]);
 Object.assign(r.baseline,{grade:6,soulessenceId:10044,nativeEquipment:[]});
 const input=createCnPlanningCalculationInput(r),result=createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),
   report=createCnResultReport(result),events=report.effects.equipment.filter(e=>e.skillId===1900550),
   receipt=events.find(e=>e.passed);
 expect(receipt).toMatchObject({timeMs:9400,eventType:1,calculationPhase:'before-output'});
 expect(events.some(e=>!e.passed)).toBe(true);
 expect(report.effects.loadoutLifecycle.find(e=>e.effectId.includes('19005503')&&e.type==='EFFECT_APPLIED')?.sourceIdentity)
   .toMatchObject({causedByHitKey:receipt.hitKey,calculationPhase:'before-output'});
 expect(report.pendingDamageActions).toEqual([]);
},45000);
