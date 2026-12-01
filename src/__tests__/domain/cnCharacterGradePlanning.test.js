import {it,expect} from 'vitest';
import misa from '../../data/generated/cn-character-sources/cnCharacterSource_107002.json';
import peng from '../../data/generated/cn-character-sources/cnCharacterSource_101007.json';
import lily from '../../data/generated/cn-character-sources/cnCharacterSource_102001.json';
import ruby from '../../data/generated/cn-character-sources/cnCharacterSource_103002.json';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {applyCnBossReleaseScope} from '../../domain/cnBossRelease';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';
import {createCnResultReport} from '../../simulation/projection/cnHeadlessResultReport';
import {compileCnGradePreload} from '../../simulation/mechanics/cnPassiveStartup';
import {bindCnActionLayerInjections} from '../../simulation/mechanics/cnLayerInjections';
import {compileCnNativeLayerState} from '../../simulation/mechanics/cnNativeLayerState';

const planning=createCurrentCnPlanning(),ui=resolveCnPlanningSource(planning).catalog;
const options=(id,grade,skillId)=>({planning,teamSlots:[{characterId:id}],
  actions:[createCnPlanningActionDraft({catalog:ui,id:'E',characterId:id,skillId,startMs:0})],
  baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:1,firstPassiveStartup:1,initialEnergy:100,grade}});
const execute=(value,source)=>{
  const input=applyCnBossReleaseScope(createCnCharacterPlanningInput(value,source));
  const core=createCanonicalHeadlessCombatCore({gameData:input.gameData}),result=core.simulate(input);
  return {input,core,result,report:createCnResultReport(result)};
};

it('uses actual Misa grade HP and healing, preserving recovery rather than only showing the selected grade',()=>{
  const reports=[];
  for(const grade of [0,3,6]){
    const value=options(107002,grade,10700201);value.actions=[0,240,1800].map((startMs,index)=>
      createCnPlanningActionDraft({catalog:ui,id:`A${index}`,characterId:107002,skillId:10700201,startMs}));
    const {report}=execute(value,misa);expect(report.pendingDamageActions).toEqual([]);
    const maxHp=report.cultivationAttributes[0].attributes.find(property=>property.id===5).effectiveValue;
    expect(report.effects.actorHealing.length).toBeGreaterThan(0);
    expect(report.effects.actorHealing.every(event=>event.maxHp===maxHp&&event.appliedHealing===0&&event.overHeal===event.generated)).toBe(true);
    reports.push(report);
  }
  expect(reports[2].effects.actorHealing[0].maxHp-reports[0].effects.actorHealing[0].maxHp).toBe(1600);
  expect(reports[2].effects.actorHealing[0].generated).toBeGreaterThan(reports[0].effects.actorHealing[0].generated);
},30000);

it('preloads the actual Peng marker before a frame-zero layer query without creating a player action',()=>{
  const {input,core,result,report}=execute(options(101007,1,10100712),peng);
  expect(report.actions).toHaveLength(1);expect(report.effects.heroGradeElements).toMatchObject([{grade:1,elementIds:[101007400],declared:true}]);
  const scenario=core.compile({project:input.project,cnCombatContract:input.cnCombatContract}).scenario;
  const startup=compileCnGradePreload({scenario,binding:input.cnCombatContract.actionLayerBindings.gradeInitialization});
  const own={...input.cnCombatContract.actionLayerBindings,receipts:startup.receipts};
  const bound=bindCnActionLayerInjections({scenario,binding:own});
  const state=compileCnNativeLayerState({scenario,binding:own,bound});
  expect(state.resolveProperty({actorId:'actor-101007',timeMs:0,sourceSequencePath:[0,0],parameters:[0,101007400],
    item:{elementType:1,targetType:1,prefix:1,isFilter:0,typeInt:-1,customInt:-1}})).toBe(1);
  expect(result.simulation.effectTimeline.activeEffects.some(effect=>effect.effectId.endsWith('ast_101007400.asset|0')&&effect.stacks===1)).toBe(true);
},30000);

it('loads the current Lily grade-six list once, rather than adding prior grade lists as more layers',()=>{
  const {report,result}=execute(options(102001,6,10200112),lily);
  expect(report.effects.heroGradeElements[0].elementIds).toEqual([102001400,102001403,102001406,102001409]);
  const flags=result.simulation.effectTimeline.activeEffects.filter(effect=>/ast_102001(?:400|403|406|409)\.asset\|0$/.test(effect.effectId));
  expect(flags).toHaveLength(4);expect(flags.every(effect=>effect.stacks===1)).toBe(true);
},30000);

it('executes the mapped Ruby E rather than the old public input ID at grade four',()=>{
  const {report}=execute(options(103002,4,10300212),ruby);
  expect(report.actions[0].skillId).toBe(10300243);
  expect(report.pendingDamageActions).toEqual([]);
},30000);
