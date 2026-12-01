import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { it,expect } from 'vitest';
import WorkbenchActionContextMenu from '../../features/workbench/WorkbenchActionContextMenu.vue';

it('keeps the action menu open through programmatic layout scrolling until a command is chosen',async()=>{
  const wrapper=mount(WorkbenchActionContextMenu,{attachTo:document.body,props:{visible:true,selectedCount:1,x:200,y:200,nudgeLabel:'20ms'}});
  await nextTick();window.dispatchEvent(new Event('scroll'));
  expect(wrapper.emitted('close')).toBeUndefined();
  document.body.querySelector('[data-testid="workbench-action-context-copy"]').click();await nextTick();
  expect(wrapper.emitted('copy')).toHaveLength(1);expect(wrapper.emitted('close')).toHaveLength(1);wrapper.unmount();
});
it('still dismisses the menu for deliberate wheel and keyboard scrolling',async()=>{
  const wrapper=mount(WorkbenchActionContextMenu,{attachTo:document.body,props:{visible:true,selectedCount:1}});
  await nextTick();window.dispatchEvent(new WheelEvent('wheel',{deltaY:100}));
  expect(wrapper.emitted('close')).toHaveLength(1);
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'PageDown'}));expect(wrapper.emitted('close')).toHaveLength(2);wrapper.unmount();
});
