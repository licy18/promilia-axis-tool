import {it,expect} from 'vitest';
import cold from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
import {compileCnSkillIndexState} from '../../simulation/mechanics/cnSkillIndexState';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';

const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
function make(source,grade,level=1,times=[0]){
  const characterId=source.bundle.hero.id,skillId=characterId*100+12;
  const options={planning,teamSlots:[{characterId}],baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,
    grade,initialEnergy:100,talentRank:1,characterLevel:50,skillLevel:level},
    actions:times.map((startMs,i)=>createCnPlanningActionDraft({catalog,id:`E${i}`,characterId,skillId,startMs}))};
  // Use the source rank that permits this level while selecting no current runes.
  options.baseline.talentRank=5;
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(options,source));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData});return {input,core};
}

it.each([[cold,2],[ruby,4]])('routes the actual grade replacement while retaining the source parent level', (source,grade)=>{
  const characterId=source.bundle.hero.id,base=characterId*100+12,target=characterId*100+43;
  const {input,core}=make(source,grade,2),compiled=core.compile({project:input.project,cnCombatContract:input.cnCombatContract});
  expect(input.project.actions[0].skillId).toBe(base);
  expect(compiled.scenario.actions[0].skillId).toBe(target);
  const owned=compiled.scenario.actors[0].nativeOwnedSkills;expect(owned.levels[target]).toBeUndefined();
  const effective=owned.levels[base];expect(effective).toBeGreaterThanOrEqual(2);
  const run=core.simulate(compiled);
  const adapter=createCnCombatTimelineAdapter({scenario:run.compilation.scenario,contract:input.cnCombatContract});
  const packets=adapter.packets.filter(packet=>packet.damage&&packet.sourceIdentity.skillId===target);
  expect(packets.length).toBeGreaterThan(0);
  expect(packets.every(packet=>packet.sourceIdentity.skillLevel===effective&&packet.sourceIdentity.levelSourceSkillId===base)).toBe(true);
  expect(packets.every(packet=>packet.sourceIdentity.nativeSkillId===base&&packet.sourceIdentity.parameterSkillId===base)).toBe(true);
  const original=source.bundle.skills.find(skill=>skill.skillId===base).effectiveDamageLevels.find(level=>level.effectiveLevel===effective);
  for(const packet of packets){
    const key=`${packet.sourceIdentity.asset}|${packet.sourceIdentity.localId}`;
    const profile=original.bindings.find(binding=>binding.sourceKey===key);
    expect(profile).toBeDefined();
    expect(packet.damage.formulaParameters).toEqual(profile.formulaParameters);
    expect(packet.sourceIdentity.overrideRowIds).toEqual(profile.overrideRows.map(row=>row.id));
  }
  if(characterId===103002)expect(compiled.scenario.actions[0].skillLevel).toBe(1);
  const slots=compileCnSkillIndexState({scenario:compiled.scenario});
  expect(slots.resolveSlot({actorId:`actor-${characterId}`,slot:3,fallbackSkillId:base,timeMs:0,sourceSequencePath:[0,1]})).toBe(target);
},30000);

it('keeps two public E inputs on the charge replacement and rejects a third before recovery',()=>{
  const {input,core}=make(cold,2,1,[0,4000]);
  const report=createCnResultReport(core.simulate(input));expect(report.actions.map(action=>action.skillId)).toEqual([10100343,10100343]);
  expect(report.deltas.some(delta=>delta.actionId==='E1'&&delta.trackKey==='enemyHpDamage'&&delta.delta>0)).toBe(true);
  const early=make(cold,2,1,[0,4000,8000]);expect(()=>early.core.simulate(early.input)).toThrow('充能耗尽');
},30000);

it('makes Ruby grade-four damage follow its real original-namespace level instead of replacement defaults',()=>{
  const reports=[1,3].map(level=>{const {input,core}=make(ruby,4,level);return createCnResultReport(core.simulate(input));});
  expect(reports.map(report=>report.totals.enemyHpDamage)).toEqual([1017,1184]);
  expect(reports.map(report=>report.totals.enemyToughnessDamage)).toEqual([119,119]);
  expect(reports.map(report=>report.totals.selfEnergyChange)).toEqual([0,0]);
  const changed=skillId=>{
    const source=structuredClone(ruby),skill=source.bundle.skills.find(row=>row.skillId===skillId);
    for(const level of skill.effectiveDamageLevels)for(const binding of level.bindings)
      if([103002247,103002248].includes(binding.elementId))binding.formulaParameters[0]=0;
    const {input,core}=make(source,4,3);return createCnResultReport(core.simulate(input));
  };
  expect(changed(10300243).totals).toEqual(reports[1].totals);
  const native=changed(10300212);
  expect(native.totals.enemyHpDamage).toBeLessThan(reports[1].totals.enemyHpDamage);
  expect(native.totals.enemyToughnessDamage).toBe(reports[1].totals.enemyToughnessDamage);
  expect(native.totals.selfEnergyChange).toBe(reports[1].totals.selfEnergyChange);
  expect(reports.every(report=>report.wholeCharacterAccepted===false)).toBe(true);
},30000);
