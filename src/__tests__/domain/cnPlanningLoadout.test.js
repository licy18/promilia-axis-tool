import {it,expect} from 'vitest';
import {writeFileSync} from 'node:fs';
import catalog from '../../data/cnPlanningLoadoutCatalog.json';
import e from '../../data/cnPlanningSupportedE.json';
import heavy from '../../data/cnPlanningSupportedOrdinaryHeavy.json';
import {createCurrentCnPlanning,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCnPlanningCalculationInput,CN_PLANNING_REFERENCE_BASELINE,inspectCnPlanningCalculation} from '../../domain/cnPlanningCalculation';
import {compileCnLoadoutAttributes} from '../../simulation/mechanics/cnLoadoutAttributes';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
const selections=[{id:1010211,level:0,quality:1,grade:1},{id:1370111,level:0,quality:1,grade:0},{id:1370211,level:0,quality:1,grade:0}];
const request=(template=e,actions=[createCnPlanningActionDraft({id:'loadout-e',skillId:10101012,startMs:0})])=>({
  planning:createCurrentCnPlanning(),teamSlots:[{characterId:101010}],template,loadoutCatalog:catalog,
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,nativeLoadout:1,nativeEquipment:selections},actions});
const simulate=r=>{const input=createCnPlanningCalculationInput(r);return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input);};
const damage=run=>run.trace.cnCombat.threeValue.runtimeDeltas.filter(d=>d.trackKey==='enemyHpDamage').reduce((sum,d)=>sum+d.delta,0);
it('uses current enhancement, fractional quality, grade mainAttr and a two-piece set in actual E settlement',()=>{
  const r=request();expect(inspectCnPlanningCalculation(r).issues).toEqual([]);
  const run=simulate(r),panel=run.compilation.scenario.actors[0].cnCultivationAttributes;
  const bare=request();bare.baseline.nativeLoadout=0;const base=simulate(bare);
  expect(panel.loadout.complete).toBe(true);
  expect(panel.loadout.equipment.items[0].factor).toBeCloseTo(1.6,6);
  expect(panel.loadout.equipment.attributes.some(a=>!Number.isInteger(a.value))).toBe(true);
  expect(panel.loadout.equipment.mergedSkillEntries[0].attributes).toEqual(expect.arrayContaining([expect.objectContaining({id:2003,value:30})]));
  expect(panel.loadout.equipment.setActivations).toEqual(expect.arrayContaining([expect.objectContaining({setId:7,pieces:2,dynamic:false})]));
  expect(damage(run)).toBeGreaterThan(damage(base));
  expect(run.trace.cnCombat.threeValue.snapshots.at(-1).after.enemyHp.currentValue).toBe(100000-damage(run));
  expect(panel.journal.filter(j=>j.moduleType===2).every(j=>j.units==='client-raw')).toBe(true);
  expect(panel.journal.some(j=>j.moduleType===2&&!Number.isInteger(j.rawValue))).toBe(true);
  const enhanced=request();enhanced.baseline.nativeEquipment=selections.map(s=>s.id===1010211?{...s,level:5}:s);
  const enhancedRun=simulate(enhanced);
  expect(damage(enhancedRun)).toBeGreaterThan(damage(run));
  writeFileSync(new URL('../../../work/visual-continuation/planning-loadout-static-20261017.json',import.meta.url),JSON.stringify({
    attack:panel.attributes.find(a=>a.id===1).effectiveValue,baseDamage:damage(base),damage:damage(run),enhancedDamage:damage(enhancedRun),loadout:panel.loadout},null,2));
});
it('keeps the same cultivated loadout base in independent tails and grade effects without adding grade mastery twice',()=>{
  const r=request(heavy,[0,1400,4000,5300,6740].map((startMs,i)=>createCnPlanningActionDraft({id:`gear-tail-${i}`,skillId:i<2?10101010:10101001,startMs})));
  r.baseline.grade=5;
  const run=simulate(r),panel=run.compilation.scenario.actors[0].cnCultivationAttributes;
  expect(run.trace.cnCombat.cnIndependentAttributeSnapshots).toHaveLength(2);
  const independent=run.trace.cnCombat.threeValue.snapshots.filter(s=>s.trackKey==='enemyHpDamage'&&
    s.runtimeCalculatorInvocation.output.calculationTrace.some(t=>t.name==='independent-creation-attributes'));
  expect(independent.length).toBeGreaterThan(0);
  expect(independent.every(s=>s.runtimeCalculatorInvocation.output.calculationTrace.find(t=>t.name==='source-cultivation-static-attributes')?.attack===
    panel.attributes.find(a=>a.id===1).effectiveValue)).toBe(true);
  expect(panel.components.filter(c=>c.kind==='native-hero-grade').flatMap(c=>c.attributes).filter(a=>a.id===229).reduce((sum,a)=>sum+a.value,0)).toBe(100);
  const bare=request(heavy,r.actions);Object.assign(bare.baseline,{nativeLoadout:0,grade:5});
  expect(damage(run)).toBeGreaterThan(damage(simulate(bare)));
  const six=request(heavy,[...r.actions,createCnPlanningActionDraft({id:'gear-six-heavy',skillId:10101010,startMs:7640})]);six.baseline.grade=6;
  expect(simulate(six).trace.cnCombat.cnHeroGradeElements.some(e=>e.operation==='before-damage'&&e.admitted)).toBe(true);
},30000);
it('preserves soul base and rank source units and refuses unbound effects and invalid selections',()=>{
  const actor={characterId:101010,loadout:{nativeEquipment:[],soulessenceId:10122,soulessenceLevel:50,soulessenceRank:2,soulessenceGrade:0}};
  const result=compileCnLoadoutAttributes({actor,catalog,hero:catalog.tables.hero[0]});
  expect(result.soulessence.item.displayName).toBe('花之舞');
  expect(result.components.find(c=>c.kind==='native-soulessence-base').attributes.every(a=>Number.isInteger(a.value))).toBe(true);
  expect(result.effectReferences).toEqual([expect.objectContaining({skillEntryId:1900570,level:1,subSkillId:1900570})]);
  expect(result.complete).toBe(false);
  const r=request();Object.assign(r.baseline,{soulessenceId:10122,soulessenceLevel:50,soulessenceRank:2});
  expect(inspectCnPlanningCalculation(r).issues.join(' ')).toContain('花之舞的技能效果尚未接入');
  expect(()=>createCnPlanningCalculationInput(r)).toThrow('装配效果尚未完整接入');
  actor.loadout.soulessenceLevel=51;expect(()=>compileCnLoadoutAttributes({actor,catalog,hero:catalog.tables.hero[0]})).toThrow('上限');
  const mixed=structuredClone(catalog);mixed.dataBuild='2243147';
  expect(()=>compileCnLoadoutAttributes({actor,catalog:mixed,hero:catalog.tables.hero[0]})).toThrow('current source');
  r.baseline.soulessenceId=null;r.baseline.nativeEquipment=[1370111,1370211,1370311,1370411].map(id=>({id,level:0,quality:0,grade:0}));
  expect(inspectCnPlanningCalculation(r).issues.join(' ')).toContain('四件套效果尚未接入');
  r.baseline.nativeEquipment=[{id:1466411,level:0,quality:0,grade:0}];
  expect(inspectCnPlanningCalculation(r).issues.join(' ')).toContain('冷却缩减尚未参与动作调度');
  r.baseline.nativeEquipment=[1370911,1371011].map(id=>({id,level:0,quality:0,grade:0}));
  expect(inspectCnPlanningCalculation(r).issues.join(' ')).toContain('架势条破坏效率的技能标签适用范围尚未核对');
  r.baseline.nativeEquipment=[selections[0],selections[0]];expect(inspectCnPlanningCalculation(r).issues.join(' ')).toContain('槽位');
});
