// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import CnPlanningCharacterCard from '../../features/workbench/CnPlanningCharacterCard.vue';
import CnTeamBonusModal from '../../features/workbench/CnTeamBonusModal.vue';
import { resolveCnPetCodexBonus } from '../../domain/cnPanelCultivation';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';

enableAutoUnmount(afterEach);
const hero = { characterId: 101010, name: '涂山小玉' };
const pet = { id: 500537, name: '柯瑞夏', maxLevel: 100, maxSp: 100 };
const baseline = { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, heroFavorabilityLevel: 5 };
const petSelection = { petId: pet.id, petLevel: 70, initialSp: 100 };
const get = (selector, root = document.body) => root.querySelector(`[data-testid="${selector}"]`);
const visibleSelects = wrapper => wrapper.findAll('select').filter(select =>
  !select.classes().some(name => name === 'cn-sr-only' || name === 'cn-grade-select'),
);

async function click(id, root) {
  const button = get(id, root);
  expect(button, id).toBeTruthy();
  button.click();
  await flushPromises();
}

describe('公测面板培养交互', () => {
  it('实时展示角色好感额外属性并禁用无原表角色与实录面板', async () => {
    const wrapper = mount(CnPlanningCharacterCard, { props: { hero, baseline, support: {} } });
    expect(visibleSelects(wrapper)).toHaveLength(0);
    expect(wrapper.get('[data-testid="cn-hero-favorability-bonus"]').text()).toBe('攻击 +12 · 生命 +55');
    const field = wrapper.get('[data-testid="cn-hero-favorability-level"]');
    expect(field.attributes('min')).toBe('0');
    expect(field.attributes('max')).toBe('10');
    await wrapper.findAll('button').find(button => button.text() === '满级 10').trigger('click');
    expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{ key: 'heroFavorabilityLevel', value: 10 }]);
    await wrapper.setProps({ hero: { characterId: 199001, name: '主角' } });
    expect(field.element.disabled).toBe(true);
    expect(wrapper.text()).toContain('该角色无原表好感加成');
    await wrapper.setProps({ hero, cultivationLocked: true });
    expect(field.element.disabled).toBe(true);
    expect(wrapper.text()).toContain('沿用实录面板，不重复叠加');
  });

  it('奇波好感分方向显示，潜能六维使用核心模板与整批编辑', async () => {
    const wrapper = mount(CnPlanningCharacterCard, { props: {
      hero, baseline, support: {}, pets: [pet], activePet: pet, petSelection, initialTab: 'pet',
    } });
    expect(visibleSelects(wrapper)).toHaveLength(0);
    expect(wrapper.get('[data-testid="cn-pet-favorability-level"]').element.value).toBe('');
    await wrapper.findAll('button').find(button => button.text() === '满级 10').trigger('click');
    expect(wrapper.emitted('update-pet').at(-1)).toEqual([{ key: 'petFavorabilityLevel', value: 10 }]);
    await wrapper.setProps({ petSelection: { ...petSelection, petFavorabilityLevel: 10 } });
    expect(wrapper.text()).toContain('返还主人 · 攻击 +100 · 防御 +20 · 生命 +400 · 超限强度 +50');
    expect(wrapper.text()).toContain('继承主人 · 18%');
    expect(wrapper.text()).toContain('客户端公式参考');
    const returnPreview = wrapper.get('[data-testid="cn-pet-favorability-return"]');
    expect(returnPreview.text()).toContain('计入公测原表');
    await wrapper.setProps({ baseline: { ...baseline, nativePanel: 0 } });
    expect(returnPreview.text()).toContain('预配置 · 仅公测原表计入');
    expect(wrapper.text()).toContain('继承主人 · 18%');
    expect(wrapper.get('[data-testid="cn-pet-favorability-level"]').element.disabled).toBe(false);
    const cultivation = wrapper.get('.pet-cultivation-controls');
    await cultivation.findAll('button').find(button => button.text() === '清除').trigger('click');
    expect(wrapper.emitted('update-pet').at(-1)).toEqual([{ key: 'petFavorabilityLevel', value: '' }]);

    const dims = wrapper.findAll('[data-testid^="cn-pet-potential-attr-"]');
    expect(dims).toHaveLength(6);
    expect(dims.every(field => field.attributes('min') === '1' && field.attributes('max') === '9')).toBe(true);
    await cultivation.findAll('button').find(button => button.text() === '一键全满 9 档').trigger('click');
    const full = { 1: 9, 3: 9, 5: 9, 7: 9, 229: 9, 230: 9 };
    expect(wrapper.emitted('update-pet').at(-1)).toEqual([{ key: 'potentialLevelsByAttrId', value: full }]);
    await wrapper.setProps({ petSelection: { ...petSelection, potentialLevelsByAttrId: full } });
    expect(dims.every(field => field.element.value === '9')).toBe(true);
    expect(cultivation.get('.potential-value').text()).toMatch(/（\+/);
    await cultivation.findAll('button').find(button => button.text() === '恢复默认模板').trigger('click');
    expect(wrapper.emitted('update-pet').at(-1)).toEqual([{ key: 'potentialLevelsByAttrId', value: {} }]);
    expect(wrapper.findAll('[data-testid^="cn-pet-gene-slot-"]')).toHaveLength(8);
    await wrapper.setProps({ cultivationLocked: true });
    expect(returnPreview.text()).toContain('原表预览 · 沿用实录面板');
    expect(dims.every(field => field.element.disabled)).toBe(true);
    expect(wrapper.get('[data-testid="cn-pet-gene-slot-8"]').element.disabled).toBe(true);
  });

  it('配置十座图腾，图鉴批量编辑限本队且冲突候选由用户直选', async () => {
    const offTeam = resolveCnPetCodexBonus({ petId: 500755 }).availableRewards[0].rewardId;
    const wrapper = mount(CnTeamBonusModal, { props: {
      visible: true, theme: 'dark', pets: [pet], petDeployments: [{ petId: pet.id }, { petId: pet.id }],
      cnPetCodex: { mode: 'manual', claimedRewardIdsBySpeciesId: { 500755: [offTeam] } },
    } });
    const modal = get('cn-team-bonus-modal');
    expect(modal.closest('[data-theme]').dataset.theme).toBe('dark');
    expect(modal.querySelectorAll('select')).toHaveLength(0);
    expect(modal.querySelectorAll('[data-testid^="cn-totem-level-"]')).toHaveLength(10);
    await click('cn-totem-max-all', modal);
    const totems = wrapper.emitted('update-totems').at(-1)[0];
    expect(Object.values(totems.levelsByBuildId)).toEqual(Array(10).fill(15));
    await wrapper.setProps({ cnHomeTotems: totems });
    expect(get('cn-totem-summary', modal).textContent.match(/\+3%/g)).toHaveLength(9);
    expect(get('cn-totem-summary', modal).textContent).toContain('生命 +500');
    await click('cn-totem-clear-all', modal);
    expect(wrapper.emitted('update-totems').at(-1)[0]).toEqual({ levelsByBuildId: {} });

    await click('cn-team-bonus-tab-codex', modal);
    expect(modal.querySelectorAll('[data-testid^="cn-codex-species-"]')).toHaveLength(1);
    const species = get('cn-codex-species-500537', modal);
    expect(species.querySelectorAll('[data-testid^="cn-codex-reward-"]')).toHaveLength(5);
    await click('cn-codex-max-team', modal);
    const full = wrapper.emitted('update-codex').at(-1)[0];
    expect(full.claimedRewardIdsBySpeciesId[500537]).toHaveLength(5);
    expect(full.claimedRewardIdsBySpeciesId[500755]).toEqual([offTeam]);
    await wrapper.setProps({ cnPetCodex: full });
    expect(species.querySelectorAll('[aria-pressed="true"]')).toHaveLength(5);
    await click('cn-codex-clear-team', modal);
    expect(wrapper.emitted('update-codex').at(-1)[0].claimedRewardIdsBySpeciesId).toEqual({ 500755: [offTeam] });

    const search = get('cn-codex-search', modal);
    search.value = '500764';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
    const conflicted = get('cn-codex-species-500764', modal);
    expect(conflicted.textContent).toContain('重复来源行');
    expect(modal.querySelector('[data-testid^="cn-codex-species-"]').dataset.testid).toBe('cn-codex-species-500537');
    await click('cn-codex-reward-500764-1472', conflicted);
    await wrapper.setProps({ cnPetCodex: wrapper.emitted('update-codex').at(-1)[0] });
    await click('cn-codex-reward-500764-1550', conflicted);
    expect(wrapper.emitted('update-codex').at(-1)[0].claimedRewardIdsBySpeciesId[500764]).toEqual([1550]);
    modal.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('公测界面属性术语统一为超限强度', () => {
    for (const file of [
      'features/workbench/CnPlanningCharacterCard.vue',
      'features/workbench/CnPlanningCalculationPanel.vue',
      'features/workbench/CnCombatReportDialog.vue',
      'features/workbench/CnMultiplierTrace.vue',
      'views/Handbook.vue',
    ]) {
      const source = readFileSync(resolve('src', file), 'utf8');
      expect(source, file).toContain('超限强度');
      expect(source, file).not.toContain('精通');
    }
  });
});
