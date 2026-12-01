import {it,expect} from 'vitest';
import {mount} from '@vue/test-utils';
import CnPlanningCalculationPanel from '../../features/workbench/CnPlanningCalculationPanel.vue';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
it('shows zero for an old shield-free baseline and emits the declared target shield value',async()=>{
  const baseline={...CN_PLANNING_REFERENCE_BASELINE};delete baseline.targetShieldValue;
  const wrapper=mount(CnPlanningCalculationPanel,{props:{baseline,support:{genericCharacter:true,supported:true,issues:[],skillLevels:[1]}}});
  const field=wrapper.get('[data-testid="cn-reference-target-shield"]');expect(field.element.value).toBe('0');
  await field.setValue('1000000');expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{key:'targetShieldValue',value:1000000}]);
  wrapper.unmount();
});
it('defaults to arrived-and-facing and lets the user retain strict point geometry explicitly',async()=>{
  const baseline={...CN_PLANNING_REFERENCE_BASELINE};
  const wrapper=mount(CnPlanningCalculationPanel,{props:{baseline,support:{genericCharacter:true,scope:'当前来源参考',supported:true,
    issues:[],skillLevels:[1],characterId:108002}}});
  const select=wrapper.get('[data-testid="cn-npc-combat-frame"]');expect(select.element.value).toBe('1');
  await select.setValue('0');expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{key:'npcCombatFrame',value:0}]);
  await wrapper.setProps({baseline:{...baseline,npcCombatFrame:0}});expect(select.element.value).toBe('0');
  await select.setValue('1');expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{key:'npcCombatFrame',value:1}]);
  wrapper.unmount();
});
