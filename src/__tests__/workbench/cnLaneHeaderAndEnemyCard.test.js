// @vitest-environment jsdom
import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount } from '@vue/test-utils';
import CnEnemySummaryCard from '../../features/workbench/CnEnemySummaryCard.vue';
import CnLaneHeaderControls from '../../features/workbench/CnLaneHeaderControls.vue';
import CnPlanningCharacterCard from '../../features/workbench/CnPlanningCharacterCard.vue';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import { inspectCnPlanningCultivation } from '../../domain/cnPlanningCultivation';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import publicCultivationCatalog from '../../data/cn3217420CultivationCatalog.json';
import loadoutCatalog from '../../data/cn3217420LoadoutCatalog.json';

enableAutoUnmount(afterEach);

describe('CnEnemySummaryCard', () => {
  it('renders enemy name, level, abyss tag, formatted HP & toughness, aria-expanded, and emits open-config on click', async () => {
    const wrapper = mount(CnEnemySummaryCard, {
      props: {
        name: '滚地犰',
        level: 90,
        maxHp: 2450000,
        toughness: 12000,
        abyssTag: '恒溯圜影·九',
        active: false,
      },
    });

    const btn = wrapper.get('[data-testid="cn-workbench-target"]');
    expect(btn.attributes('aria-expanded')).toBe('false');
    expect(btn.text()).toContain('滚地犰');
    expect(btn.text()).toContain('Lv.90');
    expect(btn.text()).toContain('恒溯圜影·九');
    expect(btn.text()).toContain('2,450,000');
    expect(btn.text()).toContain('12,000');

    await btn.trigger('click');
    expect(wrapper.emitted('open-config')).toHaveLength(1);

    await wrapper.setProps({ active: true });
    expect(btn.attributes('aria-expanded')).toBe('true');
    expect(btn.classes()).toContain('is-active');

    // Default dummy target (level=null, defense=180) displays 参考木桩 + 防御
    await wrapper.setProps({ name: '常规固定木桩', level: null, maxHp: 10000, toughness: 10000, defense: 180, abyssTag: '' });
    expect(wrapper.get('[data-testid="cn-enemy-ref-badge"]').text()).toBe('参考木桩');
    expect(wrapper.get('[data-testid="cn-enemy-defense-metric"]').text()).toContain('180');
  });
});

describe('CnLaneHeaderControls', () => {
  const sampleEquipSlots = [
    { slotId: 1, shortLabel: '武', slotName: '武器', equipped: true, itemName: '风华短弓', rarity: 5, level: 20, grade: 2 },
    { slotId: 2, shortLabel: '上', slotName: '上装', equipped: true, itemName: '流光之音', rarity: 4, level: 15, grade: 1, setName: '流光套' },
    { slotId: 3, shortLabel: '下', slotName: '下装', equipped: false },
    { slotId: 4, shortLabel: '耳', slotName: '耳饰', equipped: true, itemName: '望月耳环', rarity: 3, level: 12, grade: 0 },
    { slotId: 5, shortLabel: '戒', slotName: '戒指', equipped: false },
  ];

  it('renders energy pill, quick soulessence/5 equipment slots, identity slot, and edits initial energy via popover', async () => {
    const wrapper = mount(CnLaneHeaderControls, {
      props: {
        slotIndex: 1,
        slotCount: 3,
        characterId: 101010,
        characterName: '涂山小玉',
        level: 80,
        grade: 6,
        initialEnergy: 40,
        maxEnergy: 100,
        soulessence: { id: 10122, name: '青羽灵枢', rarity: 4, level: 80, grade: 3 },
        equipmentSlots: sampleEquipSlots,
      },
      slots: {
        identity: '<div data-testid="mock-identity">涂山小玉选择器</div>',
      },
    });

    expect(wrapper.get('[data-testid="mock-identity"]').text()).toBe('涂山小玉选择器');
    expect(wrapper.get('[data-testid="cn-lane-initial-energy"]').text()).toContain('40/100');
    expect(wrapper.text()).toContain('Lv.80');
    const detail = wrapper.get('[data-testid="cn-lane-panel-detail"]');
    expect(detail.attributes('aria-label')).toBe('查看 涂山小玉 属性详情');
    expect(detail.element.nextElementSibling.getAttribute('data-testid')).toBe('cn-lane-build');
    await detail.trigger('click');
    expect(wrapper.emitted('open-panel-detail')).toEqual([[detail.element]]);

    // Quick loadout slots: 1 soulessence + 5 equipment slots
    const soulBtn = wrapper.get('[data-testid="cn-lane-slot-soulessence"]');
    expect(soulBtn.classes()).toContain('is-equipped');
    expect(soulBtn.attributes('title')).toBeUndefined();
    expect(soulBtn.attributes('data-cn-tooltip')).toContain('青羽灵枢');
    expect(wrapper.find('[data-testid="cn-lane-opening-badge"]').exists()).toBe(false);

    // Empty soulessence shows 灵 without rarity bar, isOpeningHero shows 首发
    await wrapper.setProps({ soulessence: null, isOpeningHero: true });
    expect(soulBtn.classes()).toContain('is-empty');
    expect(soulBtn.find('[data-testid="cn-slot-rarity-bar"]').exists()).toBe(false);
    expect(soulBtn.text().trim()).toBe('灵');
    expect(wrapper.get('[data-testid="cn-lane-opening-badge"]').text()).toBe('首发');

    await wrapper.setProps({ soulessence: { id: 10122, name: '青羽灵枢', rarity: 4, level: 80, grade: 3 }, isOpeningHero: false });
    expect(soulBtn.classes()).toContain('is-r-4');
    expect(soulBtn.find('[data-testid="cn-slot-rarity-bar"]').exists()).toBe(true);
    expect(soulBtn.attributes('data-cn-tooltip')).toContain('4★');
    for (let i = 1; i <= 5; i++) {
      expect(wrapper.find(`[data-testid="cn-lane-slot-equip-${i}"]`).exists()).toBe(true);
    }
    const eq1 = wrapper.get('[data-testid="cn-lane-slot-equip-1"]');
    const eq2 = wrapper.get('[data-testid="cn-lane-slot-equip-2"]');
    const eq3 = wrapper.get('[data-testid="cn-lane-slot-equip-3"]');
    expect(eq1.attributes('title')).toBeUndefined();
    expect(eq1.attributes('data-cn-tooltip')).toContain('风华短弓');
    expect(eq1.attributes('data-cn-tooltip')).toContain('R5');
    expect(eq1.attributes('data-cn-tooltip')).toContain('+20');
    expect(eq1.attributes('data-cn-tooltip')).toContain('2星');
    expect(eq1.classes()).toContain('is-r-5');
    expect(eq1.find('[data-testid="cn-slot-rarity-bar"]').exists()).toBe(true);
    expect(eq2.attributes('title')).toBeUndefined();
    expect(eq2.attributes('data-cn-tooltip')).toContain('套装·流光套');
    expect(eq3.classes()).toContain('is-empty');
    expect(eq3.find('[data-testid="cn-slot-rarity-bar"]').exists()).toBe(false);

    // Open initial energy popover, use quick chip 100 & number input 75, then Esc closes
    await wrapper.get('[data-testid="cn-lane-initial-energy"]').trigger('click');
    const pop = document.body.querySelector('[data-testid="cn-lane-energy-popover"]');
    expect(pop).toBeTruthy();

    const preset100 = [...pop.querySelectorAll('.cn-slider-preset')].find(b => b.textContent.trim() === '100');
    expect(preset100).toBeTruthy();
    preset100.click();
    await flushPromises();
    expect(wrapper.emitted('update-initial-energy').at(-1)).toEqual([100]);

    const numInput = pop.querySelector('[data-testid="cn-lane-energy-input"]');
    numInput.value = '75';
    numInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
    expect(wrapper.emitted('update-initial-energy').at(-1)).toEqual([75]);

    pop.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flushPromises();
    expect(document.body.querySelector('[data-testid="cn-lane-energy-popover"]')).toBeNull();
  });

  it('emits open-drawer for role/soulessence/specific equipSlotId and emits reorder-pointerdown & keyboard move-slot', async () => {
    const wrapper = mount(CnLaneHeaderControls, {
      props: {
        slotIndex: 1,
        slotCount: 3,
        characterId: 101010,
        characterName: '涂山小玉',
        level: 100,
        grade: 0,
        equipmentSlots: sampleEquipSlots,
      },
    });

    await wrapper.get('[data-testid="cn-lane-build"]').trigger('click');
    await wrapper.get('[data-testid="cn-lane-level-chip"]').trigger('click');
    await wrapper.get('[data-testid="cn-lane-slot-soulessence"]').trigger('click');
    await wrapper.get('[data-testid="cn-lane-slot-equip-4"]').trigger('click');

    expect(wrapper.emitted('open-drawer')).toEqual([
      [{ tab: 'role' }],
      [{ tab: 'role' }],
      [{ tab: 'soulessence' }],
      [{ tab: 'equipment', equipSlotId: 4 }],
    ]);

    // Left-edge dedicated reorder rail: move-up + 6-dot handle + move-down
    const rail = wrapper.get('[data-testid="cn-lane-reorder-rail"]');
    const moveUpBtn = rail.get('[data-testid="cn-lane-move-up"]');
    const handle = rail.get('[data-testid="cn-lane-reorder-handle"]');
    const moveDownBtn = rail.get('[data-testid="cn-lane-move-down"]');

    // No reorder handle inside top-right micro actions
    expect(wrapper.find('.lane-micro-actions [data-testid="cn-lane-reorder-handle"]').exists()).toBe(false);
    expect(handle.findAll('circle')).toHaveLength(6);
    expect(moveUpBtn.attributes('disabled')).toBeUndefined();
    expect(moveDownBtn.attributes('disabled')).toBeUndefined();

    await moveUpBtn.trigger('click');
    await moveDownBtn.trigger('click');
    expect(wrapper.emitted('move-slot')).toEqual([
      [{ fromIndex: 1, toIndex: 0 }],
      [{ fromIndex: 1, toIndex: 2 }],
    ]);

    await handle.trigger('pointerdown');
    expect(wrapper.emitted('reorder-pointerdown')).toHaveLength(1);

    await handle.trigger('keydown.up');
    await handle.trigger('keydown.down');
    expect(wrapper.emitted('move-slot')).toEqual([
      [{ fromIndex: 1, toIndex: 0 }],
      [{ fromIndex: 1, toIndex: 2 }],
      [{ fromIndex: 1, toIndex: 0 }],
      [{ fromIndex: 1, toIndex: 2 }],
    ]);

    // First slot boundary: move-up disabled, move-down enabled
    await wrapper.setProps({ slotIndex: 0 });
    expect(moveUpBtn.attributes('disabled')).toBeDefined();
    expect(moveDownBtn.attributes('disabled')).toBeUndefined();
    await handle.trigger('keydown.up');
    expect(wrapper.emitted('move-slot')).toHaveLength(4);

    // Last slot boundary: move-down disabled, move-up enabled
    await wrapper.setProps({ slotIndex: 2 });
    expect(moveUpBtn.attributes('disabled')).toBeUndefined();
    expect(moveDownBtn.attributes('disabled')).toBeDefined();
    await handle.trigger('keydown.down');
    expect(wrapper.emitted('move-slot')).toHaveLength(4);

    // Disabled state weakens whole rail and blocks pointerdown/clicks
    await wrapper.setProps({ slotIndex: 1, reorderDisabled: true });
    expect(rail.classes()).toContain('is-disabled');
    expect(moveUpBtn.attributes('disabled')).toBeDefined();
    expect(handle.attributes('disabled')).toBeDefined();
    expect(moveDownBtn.attributes('disabled')).toBeDefined();
    await handle.trigger('pointerdown');
    expect(wrapper.emitted('reorder-pointerdown')).toHaveLength(1);
  });
});

describe('CnPlanningCharacterCard -> NativeEquipmentPanel focusEquipSlotId deep-link', () => {
  it('switches to equipment tab, opens details, scrolls, and highlights the requested equipment slot', async () => {
    const baseline = {
      ...CN_PLANNING_REFERENCE_BASELINE,
      nativePanel: 1,
      nativeLoadout: 1,
      talentRank: 4,
      skillLevel: 1,
      nativeEquipment: [],
    };
    const cult = inspectCnPlanningCultivation(baseline, loadoutCatalog, CN_PUBLIC_BETA_SOURCE_ID, null, {
      sourceCatalog: publicCultivationCatalog,
    });

    const wrapper = mount(CnPlanningCharacterCard, {
      props: {
        hero: { characterId: 101010, name: '涂山小玉' },
        teamActors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        baseline,
        support: {
          genericCharacter: true,
          supported: true,
          issues: [],
          skillLevels: [1],
          skillPlan: cult.skillPlan,
          cultivation: cult,
        },
        loadoutCatalog,
        initialTab: 'role',
        focusEquipSlotId: null,
        focusEquipNonce: 0,
      },
    });

    expect(wrapper.find('[data-testid="cn-char-panel-role"]').exists()).toBe(true);

    const scrollSpy = vi.fn();
    // Deep-link jump to slot 4 (耳饰)
    await wrapper.setProps({ focusEquipSlotId: 4, focusEquipNonce: 1 });
    await flushPromises();

    expect(wrapper.find('[data-testid="cn-char-panel-equipment"]').exists()).toBe(true);
    const details = wrapper.get('details.native-equipment');
    expect(details.element.open).toBe(true);

    const slot4Card = wrapper.get('[data-testid="cn-equip-card-4"]');
    expect(slot4Card.classes()).toContain('is-slot-focused');

    // Re-trigger with incremented nonce on slot 2 -> scrolls & updates focus ring
    const slot2Card = wrapper.get('[data-testid="cn-equip-card-2"]');
    slot2Card.element.scrollIntoView = scrollSpy;
    await wrapper.setProps({ focusEquipSlotId: 2, focusEquipNonce: 2 });
    await flushPromises();

    expect(slot2Card.classes()).toContain('is-slot-focused');
    expect(slot4Card.classes()).not.toContain('is-slot-focused');
    expect(scrollSpy).toHaveBeenCalledTimes(1);
  });
});

describe('CnLaneHeaderControls r58-R3 slot corner stacking & dark CSS guard', () => {
  it('stacks slot label and +15/+20 corner badge in normal flex flow (position: static) without dark root leaks', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { parse, compileStyle } = await import('@vue/compiler-sfc');

    const wrapper = mount(CnLaneHeaderControls, {
      props: {
        slotIndex: 0,
        slotCount: 1,
        characterId: 104001,
        characterName: '源千代',
        level: 100,
        grade: 0,
        soulessence: { id: 10164, name: '斩尽妖影', rarity: 5, level: 100, grade: 0 },
        equipmentSlots: [
          { slotId: 1, shortLabel: '武', slotName: '武器', equipped: true, itemName: '碎影短刀', rarity: 4, level: 15, grade: 0 },
          { slotId: 2, shortLabel: '上', slotName: '上装', equipped: true, itemName: '藏锋甲', rarity: 4, level: 15, grade: 0 },
          { slotId: 3, shortLabel: '下', slotName: '下装', equipped: false },
          { slotId: 4, shortLabel: '耳', slotName: '耳饰', equipped: false },
          { slotId: 5, shortLabel: '戒', slotName: '戒指', equipped: false },
        ],
      },
    });

    const eq1 = wrapper.get('[data-testid="cn-lane-slot-equip-1"]');
    const eq3 = wrapper.get('[data-testid="cn-lane-slot-equip-3"]');
    expect(eq1.classes()).toContain('has-corner');
    expect(eq1.get('.slot-char').text()).toBe('武');
    expect(eq1.get('.slot-corner').text()).toBe('+15');
    expect(eq3.classes()).not.toContain('has-corner');

    // Compile SFC style and verify flex-column stack, static .slot-corner, and zero dark root leaks
    const filePath = path.resolve(process.cwd(), 'src/features/workbench/CnLaneHeaderControls.vue');
    const src = fs.readFileSync(filePath, 'utf8');
    const { descriptor, errors } = parse(src, { filename: filePath });
    expect(errors).toEqual([]);
    const compiledCss = descriptor.styles
      .map(st => compileStyle({ source: st.content, filename: filePath, id: 'data-v-test', scoped: st.scoped }))
      .map(res => {
        expect(res.errors).toEqual([]);
        return res.code;
      })
      .join('\n');

    expect(compiledCss).toMatch(/\.lane-slot-btn\[data-v-test\]\s*\{[^}]*flex-direction:\s*column/);
    expect(compiledCss).toMatch(/\.slot-corner\[data-v-test\]\s*\{[^}]*position:\s*static/);
    expect(compiledCss).not.toMatch(/\.slot-corner\[data-v-test\]\s*\{[^}]*position:\s*absolute/);
    for (const line of compiledCss.split(/\r?\n/)) {
      expect(line.trim()).not.toMatch(/^\[data-theme=['"]dark['"]\](\[data-v-[^\]]+\])?\s*[{,]/);
    }
  });
});
