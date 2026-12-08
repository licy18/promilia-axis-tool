import { describe, expect, it } from 'vitest';
import template from '../../data/cnPlanningSupportedE.json';
import qeTemplate from '../../data/cnPlanningSupportedQE.json';
import normalTemplate from '../../data/cnPlanningSupportedNormal.json';
import { createCurrentCnPlanning, createCnPlanningActionDraft } from '../../domain/cnPlanningDraft';
import { CN_PLANNING_REFERENCE_BASELINE, createCnPlanningCalculationInput, inspectCnPlanningCalculation } from '../../domain/cnPlanningCalculation';
import { createCanonicalHeadlessCombatCore } from '../../simulation/headless/canonicalHeadlessCombatCore';
import { createCnResultReport } from '../../simulation/projection/cnHeadlessResultReport';

const state = () => ({ planning: createCurrentCnPlanning(),
  actions: [createCnPlanningActionDraft({ id: 'edited-e', startMs: 500 })],
  teamSlots: [{ characterId: 101010 }, { characterId: null }, { characterId: null }],
  baseline: { ...CN_PLANNING_REFERENCE_BASELINE }, template });

describe('planning to supported CN input', () => {
  it.each([[1,80,200,2140],[12,168,420,4494]])('continues through A3/A4 projectiles at parent level %i',(level,a3Damage,a4Damage,total)=>{
    const current=state();current.template=normalTemplate;
    current.baseline.skillLevel=level;
    current.actions=[0,600,1500,2600].map((startMs,i)=>createCnPlanningActionDraft({id:`normal-${i+1}`,skillId:10101001,startMs}));
    const input=createCnPlanningCalculationInput(current),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
    const run=core.simulate(input),report=createCnResultReport(run,'normal-four');
    expect(report.actions.map(a=>a.skillId)).toEqual([10101001,10101002,10101003,10101004]);
    expect(report.bulletSpawns.filter(s=>s.bulletId===101010003)).toHaveLength(1);
    expect(report.bulletSpawns.filter(s=>s.bulletId===101010001)).toHaveLength(4);
    expect(report.bulletSpawns.filter(s=>s.bulletId===101010002)).toHaveLength(4);
    expect(report.deltas.filter(d=>d.actionId==='normal-4'&&d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual(Array(4).fill(a4Damage));
    expect(report.deltas.some(d=>d.actionId==='normal-3'&&d.trackKey==='enemyHpDamage')).toBe(true);
    const a3=report.actions.find(a=>a.id==='normal-3');
    expect(run.trace.cnCombat.cnBulletRuns.stops.some(s=>s.bulletInstanceId.startsWith('normal-3:')&&s.timeMs>a3.endMs)).toBe(true);
    expect(report.deltas.filter(d=>d.actionId==='normal-3'&&d.trackKey==='enemyHpDamage').map(d=>d.delta)).toEqual(Array(8).fill(a3Damage));
    expect(report.totals.enemyHpDamage).toBe(total);
  });
  it.each([[1,700],[12,1470]])('maps normal inputs to source successors at parent level %i', (level,total)=>{
    const current=state();current.template=normalTemplate;
    current.baseline.skillLevel=level;
    current.actions=[createCnPlanningActionDraft({id:'normal-one',skillId:10101001,startMs:0}),createCnPlanningActionDraft({id:'normal-two',skillId:10101001,startMs:600})];
    const input=createCnPlanningCalculationInput(current),core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
    const run=core.simulate(input),report=createCnResultReport(run,'normal-inputs');
    expect(report.actions.map(a=>[a.id,a.skillId])).toEqual([['normal-one',10101001],['normal-two',10101002]]);
    expect(report.totals.enemyHpDamage).toBe(total);
    expect(run.trace.cnCombat.cnBridgeDerivations).toMatchObject([{actionId:'normal-two',sourceActionId:'normal-one',targetSkillId:10101002}]);
    current.actions[1].startMs=100;
    expect(()=>core.simulate(createCnPlanningCalculationInput(current))).toThrow('bridge');
  });
  it('binds edited Q identity and actor to mark events and consumes starting SP in the same Q/E run',()=>{
    const current=state();current.template=qeTemplate;
    current.actions=[createCnPlanningActionDraft({id:'edited-q',skillId:10101013,startMs:500}),createCnPlanningActionDraft({id:'follow-e',startMs:10000})];
    current.baseline.initialEnergy=100;
    const input=createCnPlanningCalculationInput(current);
    expect(Object.keys(input.cnCombatContract.automaticWindMarks.admissionById).every(k=>k.startsWith('edited-q:'))).toBe(true);
    expect(Object.keys(input.cnCombatContract.automaticWindConsumption.damageByActor)).toEqual(['actor-101010']);
    const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),'edited-q-e');
    expect(report.identity.dataBuild).toBe('2451868');
    expect(report.actions.map(a=>a.id)).toEqual(['edited-q','follow-e']);
    expect(report.deltas.filter(d=>d.actionId==='edited-q'&&d.trackKey==='enemyHpDamage').length).toBeGreaterThanOrEqual(12);
    expect(report.deltas.filter(d=>d.actionId==='follow-e'&&d.trackKey==='enemyHpDamage').length).toBeGreaterThanOrEqual(8);
    expect(report.deltas.some(d=>d.actionId==='edited-q'&&d.trackKey==='selfEnergyChange'&&d.delta===-100)).toBe(true);
    expect(report.totals.enemyHpDamage).toBe(10904);
    expect(report.effects.wind.filter(e=>e.kind==='gain').map(e=>[e.actorId,e.actionId,e.timeMs,e.after])).toEqual([
      ['actor-101010','edited-q',5180,1],['actor-101010','edited-q',5180,2]]);
    expect(report.snapshots.at(-1).after.selfEnergy.currentValue).toBe(0.3628692626953125);
    expect(report.wholeCharacterAccepted).toBe(false);
    current.baseline.initialEnergy=99;
    expect(()=>createCnPlanningCalculationInput(current)).toThrow('初始能量100');
  });
  it('compiles every edited E in source cooldown order into one continuing simulation',()=>{
    const current=state();
    current.actions.unshift(createCnPlanningActionDraft({id:'second-e',startMs:16500}));
    const before=JSON.stringify(current);
    const input=createCnPlanningCalculationInput(current);
    const report=createCnResultReport(createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate(input),'sequence');
    expect(report.actions.map(a=>[a.id,a.startMs])).toEqual([['edited-e',500],['second-e',16500]]);
    expect(report.totals.enemyHpDamage).toBe(6000);
    const hp=report.snapshots.filter(s=>s.trackKey==='enemyHpDamage');
    expect(hp.at(-1).after.enemyHp.currentValue).toBe(94000);
    expect(hp.find(s=>s.actionId==='second-e').before.enemyHp.currentValue).toBe(97000);
    expect(report.planningAdapter.actions).toHaveLength(2);
    expect(JSON.stringify(current)).toBe(before);
    current.actions[0].startMs=16499;
    expect(inspectCnPlanningCalculation(current).issues.join('；')).toContain('冷却');
    expect(()=>createCnPlanningCalculationInput(current)).toThrow('冷却');
  });
  it('computes the edited action and panel through the same core, retaining IDs and partial scope', () => {
    const current = state();
    const before = JSON.stringify(current);
    const input = createCnPlanningCalculationInput(current);
    const core = createCanonicalHeadlessCombatCore({ gameData: input.gameData });
    const report = createCnResultReport(core.simulate({ project: input.project, cnCombatContract: input.cnCombatContract }), 'edited-axis');
    expect(report.identity.dataBuild).toBe('2451868');
    expect(report.totals.enemyHpDamage).toBe(3000);
    expect(report.actions[0]).toMatchObject({ id: 'edited-e', actorId: 'actor-101010', startMs: 500 });
    expect(report.planningAdapter).toMatchObject({ editingDurationMs: 500, referenceExecutionWindowMs: 4800 });
    expect(report.wholeCharacterAccepted).toBe(false);
    expect(report.instructionCoverage[0].selectedCount).toBeLessThan(report.instructionCoverage[0].totalCount);
    expect(JSON.stringify(current)).toBe(before);
    const stronger = createCnPlanningCalculationInput({ ...current, baseline: { ...current.baseline, attack: 2000 } });
    const result = core.simulate({ project: stronger.project, cnCombatContract: stronger.cnCombatContract });
    expect(createCnResultReport(result, 'stronger').totals.enemyHpDamage).toBe(6000);
    const highLevel = createCnPlanningCalculationInput({ ...current, baseline: { ...current.baseline, skillLevel: 12 } });
    const highReport = createCnResultReport(core.simulate({ project: highLevel.project, cnCombatContract: highLevel.cnCombatContract }), 'level-12');
    expect(highReport.actions[0].skillLevel).toBe(12);
    expect(highReport.totals.enemyHpDamage).toBe(6300);
  });

  it('blocks unsupported owners, skills, timing, party effects and missing panel rather than dropping actions', () => {
    const current = state();
    const cases = [
      { ...current, actions: [...current.actions, createCnPlanningActionDraft({ id: 'q', skillId: 10101013 })] },
      { ...current, teamSlots: [{ characterId: 101010 }, { characterId: 999999 }] },
      { ...current, actions: [{ ...current.actions[0], startMs: 1000 / 60 }] },
      { ...current, baseline: { ...current.baseline, attack: null } },
      { ...current, baseline: { ...current.baseline, skillLevel: 13 } },
    ];
    for (const value of cases) {
      expect(inspectCnPlanningCalculation(value).supported).toBe(false);
      expect(() => createCnPlanningCalculationInput(value)).toThrow();
    }
    expect(() => createCnPlanningCalculationInput({ ...current, template: { ...template, gameData: { ...template.gameData, sourceSnapshot: { id: 'wrong-source' } } } })).toThrow('来源不匹配');
  });
});
