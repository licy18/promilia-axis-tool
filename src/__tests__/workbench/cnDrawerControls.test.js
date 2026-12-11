// @vitest-environment jsdom
import { mount, flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import CnDrawerPicker from '../../features/workbench/CnDrawerPicker.vue';
import CnPlanningLoadoutPanel from '../../features/workbench/CnPlanningLoadoutPanel.vue';
import NativeEquipmentPanel from '../../features/workbench/NativeEquipmentPanel.vue';
import CnPlanningCharacterCard from '../../features/workbench/CnPlanningCharacterCard.vue';
import CnPlanningCalculationPanel from '../../features/workbench/CnPlanningCalculationPanel.vue';
import CnPlanningSwitchPanel from '../../features/workbench/CnPlanningSwitchPanel.vue';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import { CN_PLANNING_SKILL_LEVEL_SLOTS } from '../../domain/cnPlanningSkillLevels';
import loadoutCatalog from '../../data/cnPlanningLoadoutCatalog.json';

function visibleSelects(wrapper) {
  return wrapper.findAll('select').filter(sel => {
    const cls = sel.attributes('class') ?? '';
    return !cls.includes('cn-sr-only') && !cls.includes('cn-grade-select');
  });
}

describe('CnDrawerPicker', () => {
  const sampleOptions = [
    {
      value: 1,
      label: '推荐风灵子',
      sublabel: '风元素增伤',
      badge: '4★',
      categories: ['推荐', '全职业通用'],
      secondaryGroup: '4★',
      recommended: true,
      recommendedTag: '推荐',
      recommendedTone: 'mark',
      elementTokens: [{ label: '风', cssVar: '--el-wind' }],
      matchQuickToggle: true,
      sortRank: 100,
      keywords: '风灵子 1',
    },
    {
      value: 2,
      label: '常规火核',
      sublabel: '火系暴伤',
      badge: '3★',
      categories: ['全职业通用'],
      secondaryGroup: '3★',
      elementTokens: [{ label: '火', cssVar: '--el-fire' }],
      matchQuickToggle: false,
      sortRank: 10,
      keywords: '火核 2',
    },
  ];

  it('pins recommended items, filters by search/category/secondary/quick toggle, and emits updates', async () => {
    const wrapper = mount(CnDrawerPicker, {
      props: {
        modelValue: '',
        options: sampleOptions,
        categories: ['推荐', '全职业通用'],
        secondaryChips: ['4★', '3★'],
        quickToggleLabel: '仅同元素',
        emptyOptionLabel: '清空',
        triggerTestId: 'picker-trigger',
        clearable: true,
      },
    });

    await wrapper.get('[data-testid="picker-trigger"]').trigger('click');
    const recCards = wrapper.findAll('.cn-picker-card.is-pinned');
    expect(recCards).toHaveLength(1);
    expect(recCards[0].text()).toContain('推荐风灵子');
    expect(recCards[0].text()).toContain('推荐');

    const searchInput = wrapper.get('.cn-picker-search-input');
    await searchInput.setValue('火核');
    expect(wrapper.findAll('.cn-picker-card').map(c => c.text()).join('\n')).toContain('常规火核');
    expect(wrapper.findAll('.cn-picker-card').some(c => c.text().includes('推荐风灵子'))).toBe(false);

    await searchInput.setValue('');
    const quickBtn = wrapper.findAll('.cn-picker-toggle-chip').find(b => b.text().includes('仅同元素'));
    expect(quickBtn).toBeTruthy();
    await quickBtn.trigger('click');
    expect(wrapper.findAll('.cn-picker-card')).toHaveLength(1);
    expect(wrapper.findAll('.cn-picker-card')[0].text()).toContain('推荐风灵子');

    await wrapper.find('.cn-picker-card').trigger('click');
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual([1]);

    await wrapper.setProps({ modelValue: 1 });
    await wrapper.get('[aria-label^="清除"]').trigger('click');
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual(['']);

    wrapper.unmount();
  });
});

describe('CnPlanningLoadoutPanel anti-dropdown & archive recommendations', () => {
  it('renders 0 visible native selects and pins hero recommended soulessences', async () => {
    const hero = loadoutCatalog.tables.hero.find(h => h.id === 101010);
    const recId = Number(String(hero.recommend_soulessence1).split('|')[0]);
    const wrapper = mount(CnPlanningLoadoutPanel, {
      props: {
        characterId: 101010,
        baseline: {
          ...CN_PLANNING_REFERENCE_BASELINE,
          nativePanel: 1,
          nativeLoadout: 1,
          soulessenceId: recId,
          soulessenceLevel: 1,
          soulessenceRank: 0,
          soulessenceGrade: 0,
        },
        catalog: loadoutCatalog,
        selection: { resolvedEffects: [] },
      },
    });

    expect(visibleSelects(wrapper)).toHaveLength(0);

    await wrapper.get('[data-testid="cn-soulessence-picker"]').trigger('click');
    expect(wrapper.findAll('.cn-picker-card.is-pinned').length).toBeGreaterThan(0);
    expect(wrapper.get('.cn-picker-panel').text()).toContain('推荐');

    // Stepper & segmented buttons for rank/grade
    await wrapper.get('[data-testid="cn-soulessence-rank-btn-1"]').trigger('click');
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'soulessenceRank' && e[0].value === 1)).toBe(true);

    await wrapper.get('[data-testid="cn-soulessence-grade-btn-2"]').trigger('click');
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'soulessenceGrade' && e[0].value === 2)).toBe(true);

    // Hidden sr-only select still works for test compatibility
    const hiddenSoul = wrapper.get('[data-testid="cn-soulessence"]');
    expect(hiddenSoul.classes()).toContain('cn-sr-only');

    wrapper.unmount();
  });
});

describe('NativeEquipmentPanel anti-dropdown & set/element pinning', () => {
  it('renders 5 equipment cards with 0 visible selects and pins worn set items', async () => {
    const slot2SetItem = loadoutCatalog.tables.accessory.find(a => a.type === 2 && a.setId > 0);
    const slot1Weapon = loadoutCatalog.tables.accessory.find(a => a.type === 1);
    const wrapper = mount(NativeEquipmentPanel, {
      props: {
        characterId: 101010,
        sourceCatalog: loadoutCatalog,
        selections: [
          { id: slot1Weapon.id, level: 0, quality: 4, grade: 0 },
          { id: slot2SetItem.id, level: 0, quality: 4, grade: 0 },
        ],
        defaultOpen: true,
        participating: true,
      },
    });
    await flushPromises();

    expect(visibleSelects(wrapper)).toHaveLength(0);
    expect(wrapper.findAll('.equipment-card')).toHaveLength(5);

    // Slot 3 picker should pin items from the same setId worn in slot 2
    await wrapper.get('[data-testid="cn-equip-picker-3"]').trigger('click');
    const recText = wrapper.findAll('.cn-picker-card.is-pinned').map(c => c.text()).join('\n');
    expect(recText).toContain('已穿套装');

    // Stepper increases enhancement level
    const plusBtn = wrapper.get('[data-testid="cn-equip-card-1"]').findAll('.equip-step-btn').at(1);
    await plusBtn.trigger('click');
    expect(wrapper.emitted('change').at(-1)[0][0].level).toBeGreaterThan(0);

    // Quality chip updates quality
    const qChip = wrapper.get('[data-testid="cn-equip-card-1"]').findAll('.equip-seg-btn').find(b => b.text().includes('金') || b.text().includes('5'));
    if (qChip) {
      await qChip.trigger('click');
      expect(wrapper.emitted('change').at(-1)[0][0].quality).toBeGreaterThan(0);
    }

    wrapper.unmount();
  });
});

describe('CnPlanningCharacterCard anti-dropdown & kibo element filter', () => {
  it('replaces talent rank, skill levels, and pet select with segmented controls, steppers, and element-filtered picker', async () => {
    const skillPlan = {
      independent: true,
      slots: CN_PLANNING_SKILL_LEVEL_SLOTS,
      optionsBySkill: Object.fromEntries(CN_PLANNING_SKILL_LEVEL_SLOTS.map(s => [s.skillId, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]])),
      bonusesBySkill: Object.fromEntries(CN_PLANNING_SKILL_LEVEL_SLOTS.map(s => [s.skillId, 0])),
      levels: Object.fromEntries(CN_PLANNING_SKILL_LEVEL_SLOTS.map(s => [s.skillId, 1])),
    };
    const pets = [
      { id: 500001, name: '迅狼', maxLevel: 90, maxSp: 100 }, // 风 -> matches 涂山小玉 (风/光)
      { id: 500002, name: '水灵仔', maxLevel: 90, maxSp: 100 }, // 水 -> not hero element
    ];
    const wrapper = mount(CnPlanningCharacterCard, {
      props: {
        hero: { characterId: 101010, name: '涂山小玉' },
        teamActors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, talentRank: 0, skillLevel: 1 },
        support: { genericCharacter: true, supported: true, issues: [], skillLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], skillPlan },
        loadoutCatalog,
        pets,
        petSelection: { petId: '', petLevel: 90, initialSp: 0, combatAttributes: {} },
      },
    });

    expect(visibleSelects(wrapper)).toHaveLength(0);

    // Segmented talent rank button
    const rankBtn = wrapper.findAll('[aria-label="星赋阶段分段选择"] button').find(b => b.text() === '2阶');
    await rankBtn.trigger('click');
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'talentRank' && e[0].value === 2)).toBe(true);

    // Individual skill stepper + button
    const stepUp = wrapper.get('[data-testid="cn-individual-skill-levels"]').findAll('[aria-label="提高技能基础等级"]')[0];
    await stepUp.trigger('click');
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'skillBaseLevels')).toBe(true);

    // Switch to pet tab -> element filter & same-element pinning
    await wrapper.get('[data-testid="cn-char-tab-pet"]').trigger('click');
    expect(visibleSelects(wrapper)).toHaveLength(0);
    await wrapper.get('[data-testid="cn-pet-picker-trigger"]').trigger('click');
    const recPets = wrapper.findAll('.cn-picker-card.is-pinned');
    expect(recPets.some(c => c.text().includes('迅狼') && c.text().includes('同元素'))).toBe(true);

    const sameElToggle = wrapper.findAll('.cn-picker-toggle-chip').find(b => b.text().includes('仅同元素'));
    expect(sameElToggle).toBeTruthy();
    await sameElToggle.trigger('click');
    expect(wrapper.findAll('.cn-picker-card')).toHaveLength(1);
    expect(wrapper.find('.cn-picker-card').text()).toContain('迅狼');

    wrapper.unmount();
  });
});

describe('CnPlanningCalculationPanel & CnPlanningSwitchPanel anti-dropdown', () => {
  it('renders calculation panel with 0 visible selects, abyss mode filter, and compact crit control', async () => {
    const wrapper = mount(CnPlanningCalculationPanel, {
      props: {
        publicSource: true,
        baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, talentRank: 0, ordinaryCritical: 0 },
        support: { genericCharacter: true, supported: true, issues: [], skillLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
      },
    });

    expect(visibleSelects(wrapper)).toHaveLength(0);
    expect(wrapper.find('[data-testid="cn-ordinary-critical"]').exists()).toBe(true);

    await wrapper.get('[data-testid="cn-target-abyss-room-trigger"]').trigger('click');
    const abyssText = wrapper.get('.cn-picker-panel').text();
    expect(abyssText).toMatch(/恒溯圜影|塑流圜影/);

    wrapper.unmount();
  });

  it('renders switch panel with actor capsule segmented buttons and 0 visible selects', async () => {
    const wrapper = mount(CnPlanningSwitchPanel, {
      props: {
        plan: { enabled: true, initialCharacterId: 101010, initialControlled: 'observed', externalCharacterId: null, exits: [] },
        teamActors: [
          { id: 'a1', characterId: 101010, name: '涂山小玉' },
          { id: 'a2', characterId: 109002, name: '夏儿' },
          { id: 'a3', characterId: 112002, name: '艾妮丝' },
        ],
        switchActions: [{ id: 'sw-1', startMs: 1200, targetCharacterId: 109002 }],
      },
    });

    expect(visibleSelects(wrapper)).toHaveLength(0);
    const xiaerBtn = wrapper.findAll('[aria-label="初始前台角色"] button').find(b => b.text().includes('夏儿'));
    await xiaerBtn.trigger('click');
    expect(wrapper.emitted('update-plan').at(-1)[0].initialCharacterId).toBe(109002);

    const rowTarget = wrapper.findAll('[aria-label="队伍切人目标分段选择"] button').find(b => b.text().includes('艾妮丝'));
    await rowTarget.trigger('click');
    expect(wrapper.emitted('update-team-switch').at(-1)[0]).toEqual({ id: 'sw-1', targetCharacterId: 112002 });

    wrapper.unmount();
  });
});
