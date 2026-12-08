import { mount,flushPromises } from '@vue/test-utils';
import { describe,it,expect,vi } from 'vitest';
import NativeEquipmentPanel from '../../features/workbench/NativeEquipmentPanel.vue';
import catalog from '../../data/generated/cn-equipment-catalog.json';
describe('CN equipment controls',()=>{
  it('loads current choices and emits separate enhancement, quality and grade fields',async()=>{
    const wrapper=mount(NativeEquipmentPanel,{props:{selections:[]}});
    const details=wrapper.get('details');details.element.open=true;
    await details.trigger('toggle');await flushPromises();
    await vi.waitFor(()=>expect(wrapper.find('[aria-label="武器装备"]').exists()).toBe(true));
    const item=catalog.tables.accessory.find(r=>r.type===1);
    await wrapper.get('[aria-label="武器装备"]').setValue(String(item.id));
    const selection=wrapper.emitted('change').at(-1)[0];
    await wrapper.setProps({selections:selection});
    await wrapper.get('[aria-label="武器品质"]').setValue('5');
    expect(wrapper.emitted('change').at(-1)[0][0]).toMatchObject({id:item.id,quality:5,grade:0});
    const maximum=Math.max(...catalog.tables.accessory_level.filter(r=>r.accessoryId===item.id).map(r=>r.level));
    expect(wrapper.get('[aria-label="武器强化"]').findAll('option').at(-1).element.value).toBe(String(maximum));
    expect(wrapper.text()).toContain('暂不计入当前工作台模拟');
  });
});
