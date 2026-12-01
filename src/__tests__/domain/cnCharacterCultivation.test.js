import {it,expect} from 'vitest';
import catalog from '../../data/cnCharacterCultivationCatalog.json';
import roster from '../../data/cnPlayablePlanningRoster.json';
import kat from '../../data/generated/cn-character-sources/cnCharacterSource_108005.json';
import {compileCnCultivationAttributes} from '../../simulation/mechanics/cnCultivationAttributes';
import {createCnCharacterPlanningInput,inspectCnCharacterPlanning} from '../../domain/cnCharacterPlanning';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';

it.each(roster.characters)('compiles the current zero-grade level/talent panel for $name ($characterId)',hero=>{
  const panel=compileCnCultivationAttributes({catalog,actor:{characterId:hero.characterId,level:50,
    cultivation:{grade:0,rank:5,breakLevel:0,runeIds:[]}}});
  expect(panel.source.characterId).toBe(hero.characterId);
  for(const id of [1,3,5,229,230])expect(panel.attributes.find(a=>a.id===id).effectiveValue).toBeGreaterThan(0);
  expect(panel.gradeAttributes.initialElementIds).toEqual([]);expect(panel.secondPassiveWired).toBe(false);
});
it.each(roster.characters)('counts each repeated high-stage node for $name without exceeding the source multiplicity',hero=>{
  for(const rank of catalog.tables.talent_rank.filter(row=>row.heroId===hero.characterId&&[11,12].includes(row.rank))){
    const runeIds=rank.rankBreakthroughItem.split('|').map(Number),actor={characterId:hero.characterId,level:100,
      cultivation:{grade:6,rank:rank.rank,breakLevel:0,runeIds}};
    const full=compileCnCultivationAttributes({catalog,actor});
    expect(full.components.filter(row=>row.kind==='native-talent-rune'&&row.stage===rank.rank)).toHaveLength(runeIds.length);
    const oneLess=compileCnCultivationAttributes({catalog,actor:{...actor,cultivation:{...actor.cultivation,runeIds:runeIds.slice(0,-1)}}});
    const attribute=(panel,id)=>panel.attributes.find(row=>row.id===id).effectiveValue;
    expect(attribute(full,1)).toBeGreaterThan(attribute(oneLess,1));
    expect(attribute(full,5)).toBeGreaterThan(attribute(oneLess,5));
    expect(()=>compileCnCultivationAttributes({catalog,actor:{...actor,cultivation:{...actor.cultivation,runeIds:[...runeIds,76]}}}))
      .toThrow('数量超过来源节点数');
    expect(full.secondPassiveWired).toBe(false);
  }
});
function options(nativePanel){
  const planning=createCurrentCnPlanning(),ui=resolveCnPlanningSource(planning).catalog;
  return {planning,actions:[createCnPlanningActionDraft({catalog:ui,id:'E',characterId:108005,skillId:10800512,startMs:0})],
    teamSlots:[{characterId:108005}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel,initialEnergy:100}};
}
it('runs the real Kat DEF-scaled skill from the native panel through the original core',()=>{
  const next=options(1),support=inspectCnCharacterPlanning(next);
  expect(support.issues).toEqual([]);
  const input=createCnCharacterPlanningInput(next,kat);
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});
  const compiled=core.compile({project:input.project,cnCombatContract:input.cnCombatContract});
  expect(compiled.scenario.actors[0].cnCultivationAttributes.source.characterId).toBe(108005);
  const result=core.simulate(compiled);
  expect(result.trace.cnCombat.threeValue.runtimeDeltas.filter(delta=>delta.trackKey==='enemyHpDamage').reduce((sum,delta)=>sum+delta.delta,0)).toBeGreaterThan(0);
  expect(input.project.actors[0].nativeOwnedSkills.levels[10800512]).toBe(support.skillPlan.levels[10800512]);
});
it('keeps explicit actor defense distinct from attack and target defense',()=>{
  const next=options(0),damage=defense=>{
    next.baseline.actorDefense=defense;
    const input=createCnCharacterPlanningInput(next,kat);
    return createCanonicalHeadlessCombatCore({gameData:input.gameData}).simulate({project:input.project,cnCombatContract:input.cnCombatContract})
      .trace.cnCombat.threeValue.runtimeDeltas.filter(delta=>delta.trackKey==='enemyHpDamage').reduce((sum,delta)=>sum+delta.delta,0);
  };
  expect(damage(2000)).toBeGreaterThan(damage(1000));
});
it('requires native cultivation for new grade references and rejects a level above the selected native talent limit',()=>{
  const next=options(1);next.baseline.grade=1;
  expect(inspectCnCharacterPlanning(next).issues).toEqual([]);
  next.baseline.nativePanel=0;
  expect(inspectCnCharacterPlanning(next).issues.join('；')).toContain('等级与星赋');
  next.baseline.nativePanel=1;
  next.baseline.grade=0;next.baseline.characterLevel=100;next.baseline.talentRank=1;
  expect(inspectCnCharacterPlanning(next).issues.join('；')).toContain('来源上限');
});
