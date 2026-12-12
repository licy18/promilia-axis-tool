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
import { inspectCnPlanningCultivation } from '../../domain/cnPlanningCultivation';
import { CN_PLANNING_SKILL_LEVEL_SLOTS } from '../../domain/cnPlanningSkillLevels';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import publicCultivationCatalog from '../../data/cn3217420CultivationCatalog.json';
import CnLevelSliderInput from '../../features/workbench/CnLevelSliderInput.vue';
import loadoutCatalog from '../../data/cn3217420LoadoutCatalog.json';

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

describe('CnPlanningLoadoutPanel anti-dropdown, auto-rank sync, and star naming', () => {
  it('renders 0 visible native selects, hides old breakthrough UI, auto-aligns rank to Lv.80/100, and uses 星级 naming', async () => {
    const hero = loadoutCatalog.tables.hero.find(h => h.id === 101010);
    const recId = Number(String(hero.recommend_soulessence1).split('|')[0]);
    const baseline = {
      ...CN_PLANNING_REFERENCE_BASELINE,
      nativePanel: 1,
      nativeLoadout: 1,
      soulessenceId: recId,
      soulessenceLevel: 1,
      soulessenceRank: 1,
      soulessenceGrade: 0,
    };
    const wrapper = mount(CnPlanningLoadoutPanel, {
      props: {
        characterId: 101010,
        baseline,
        catalog: loadoutCatalog,
        selection: { resolvedEffects: [] },
      },
    });

    expect(visibleSelects(wrapper)).toHaveLength(0);
    // Removed visible 灵子突破 section & uses 灵子星级 / 星 naming
    expect(wrapper.text()).not.toContain('灵子突破');
    expect(wrapper.text()).not.toContain('灵子叠加');
    expect(wrapper.text()).toContain('灵子星级');
    expect(wrapper.text()).toContain('0星');

    await wrapper.get('[data-testid="cn-soulessence-picker"]').trigger('click');
    expect(wrapper.findAll('.cn-picker-card.is-pinned').length).toBeGreaterThan(0);
    expect(wrapper.get('.cn-picker-panel').text()).toContain('推荐');

    // Setting soulessence level to 80 and 100 via slider+input automatically aligns soulessenceRank without error
    await wrapper.get('[data-testid="cn-soulessence-level"]').setValue('80');
    const emitted80 = wrapper.emitted('update-baseline');
    const rankIdx80 = emitted80.findIndex(e => e[0].key === 'soulessenceRank' && e[0].value === 5);
    const lvIdx80 = emitted80.findIndex(e => e[0].key === 'soulessenceLevel' && e[0].value === 80);
    expect(rankIdx80).toBeGreaterThanOrEqual(0);
    expect(lvIdx80).toBeGreaterThan(rankIdx80);

    // Range slider to 100 emits rank 7 (cap 100) + level 100, and passes inspectCnPlanningCultivation cleanly
    const rangeInput = wrapper.get('input[type="range"][aria-label="灵子等级滑条"]');
    await rangeInput.setValue('100');
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'soulessenceRank' && e[0].value === 7)).toBe(true);
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'soulessenceLevel' && e[0].value === 100)).toBe(true);
    expect(() =>
      inspectCnPlanningCultivation(
        { ...baseline, soulessenceLevel: 100, soulessenceRank: 7 },
        loadoutCatalog,
        CN_PUBLIC_BETA_SOURCE_ID,
        null,
        { sourceCatalog: publicCultivationCatalog },
      )
    ).not.toThrow();

    await wrapper.get('[data-testid="cn-soulessence-grade-btn-2"]').trigger('click');
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'soulessenceGrade' && e[0].value === 2)).toBe(true);

    // Hidden sr-only select still works for test compatibility
    const hiddenSoul = wrapper.get('[data-testid="cn-soulessence"]');
    expect(hiddenSoul.classes()).toContain('cn-sr-only');

    wrapper.unmount();
  });
});

describe('NativeEquipmentPanel anti-dropdown, level slider, and star naming', () => {
  it('renders 5 equipment cards with 0 visible selects, uses slider+input for level, and uses 星级/星 naming', async () => {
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
    expect(wrapper.text()).toContain('星级');
    expect(wrapper.text()).toContain('0星');
    expect(wrapper.text()).not.toContain('品阶');

    // Slot 3 picker should pin items from the same setId worn in slot 2
    await wrapper.get('[data-testid="cn-equip-picker-3"]').trigger('click');
    const recText = wrapper.findAll('.cn-picker-card.is-pinned').map(c => c.text()).join('\n');
    expect(recText).toContain('已穿套装');

    // Slider+input updates enhancement level
    const equipSlider = wrapper.get('[data-testid="cn-equip-card-1"]').get('input[type="range"]');
    await equipSlider.setValue('2');
    expect(wrapper.emitted('change').at(-1)[0][0].level).toBeGreaterThan(0);

    // Grade chip uses 星 label
    const star1Chip = wrapper.get('[data-testid="cn-equip-card-1"]').findAll('.equip-chip').find(b => b.text() === '1星');
    expect(star1Chip).toBeTruthy();
    await star1Chip.trigger('click');
    expect(wrapper.emitted('change').at(-1)[0][0].grade).toBe(1);

    wrapper.unmount();
  });
});

describe('CnPlanningCharacterCard auto skill levels, sliders, and kibo element filter', () => {
  it('auto-computes 4-card skill levels from talentRank + talentRunes in nativePanel, retains manual controls in custom mode, and uses level sliders', async () => {
    const pets = [
      { id: 500001, name: '迅狼', maxLevel: 90, maxSp: 100 }, // 风 -> matches 涂山小玉 (风/光)
      { id: 500002, name: '水灵仔', maxLevel: 90, maxSp: 100 }, // 水 -> not hero element
    ];
    const nativeBaseline = {
      ...CN_PLANNING_REFERENCE_BASELINE,
      nativePanel: 1,
      characterLevel: 60,
      talentRank: 4,
      talentRunes: [],
      skillLevel: 5,
      skillBaseLevels: { 10101001: 4 },
    };
    const cult = inspectCnPlanningCultivation(
      { ...nativeBaseline, skillLevel: 1, skillBaseLevels: {} },
      loadoutCatalog,
      CN_PUBLIC_BETA_SOURCE_ID,
      null,
      { sourceCatalog: publicCultivationCatalog },
    );
    const wrapper = mount(CnPlanningCharacterCard, {
      props: {
        hero: { characterId: 101010, name: '涂山小玉' },
        teamActors: [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
        baseline: nativeBaseline,
        support: {
          genericCharacter: true,
          supported: true,
          issues: [],
          skillLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          skillPlan: cult.skillPlan,
          cultivation: cult,
        },
        loadoutCatalog,
        pets,
        petSelection: { petId: 500001, petLevel: 50, signatureLevel: null, initialSp: 0, combatAttributes: {} },
        activePet: pets[0],
      },
    });

    expect(visibleSelects(wrapper)).toHaveLength(0);
    // In nativePanel mode, manual skill inputs are hidden and 4 auto-computed cards are rendered
    expect(wrapper.find('[data-testid="cn-use-individual-skill-levels"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-reference-skill-level"]').exists()).toBe(false);
    const autoCards = wrapper.get('[data-testid="cn-auto-skill-levels"]');
    expect(autoCards.text()).toContain('由临阶与星赐自动计算');
    expect(autoCards.findAll('.cn-auto-skill-card')).toHaveLength(4);

    // Character level uses slider + input synced two ways
    const charSlider = wrapper.get('input[type="range"][aria-label="角色等级滑条"]');
    await charSlider.setValue('70');
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'characterLevel' && e[0].value === 70)).toBe(true);
    await wrapper.get('[data-testid="cn-character-level"]').setValue('65');
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'characterLevel' && e[0].value === 65)).toBe(true);

    // Toggling rune 2 (终结技等+2) emits talentRunes AND resets stale manual skillLevel / skillBaseLevels
    const skillRuneOpt = cult.runeOptions.find(r => r.label.includes('等级+'));
    expect(skillRuneOpt).toBeTruthy();
    const runeTestId = skillRuneOpt.count > 1 ? `cn-talent-rune-count-${skillRuneOpt.id}` : `cn-talent-rune-${skillRuneOpt.id}`;
    const runeEl = wrapper.get(`[data-testid="${runeTestId}"]`);
    if (skillRuneOpt.count > 1) {
      await runeEl.setValue('1');
    } else {
      await runeEl.setValue(true);
    }
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'skillLevel' && e[0].value === 1)).toBe(true);
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'skillBaseLevels' && Object.keys(e[0].value).length === 0)).toBe(true);

    // Recompute cultivation with that rune applied -> displayed skill level increases accordingly
    const updatedCult = inspectCnPlanningCultivation(
      { ...nativeBaseline, skillLevel: 1, skillBaseLevels: {}, talentRunes: [skillRuneOpt.id] },
      loadoutCatalog,
      CN_PUBLIC_BETA_SOURCE_ID,
      null,
      { sourceCatalog: publicCultivationCatalog },
    );
    await wrapper.setProps({
      support: {
        genericCharacter: true,
        supported: true,
        issues: [],
        skillLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        skillPlan: updatedCult.skillPlan,
        cultivation: updatedCult,
      },
    });
    const maxBonus = Math.max(...Object.values(updatedCult.skillPlan.bonusesBySkill));
    expect(wrapper.get('[data-testid="cn-auto-skill-levels"]').text()).toContain(`星赐 +${maxBonus}`);

    // Pet tab: slider + input on petLevel and signatureLevel, plus element filter
    await wrapper.get('[data-testid="cn-char-tab-pet"]').trigger('click');
    await wrapper.get('input[type="range"][aria-label="奇波等级滑条"]').setValue('85');
    expect(wrapper.emitted('update-pet').some(e => e[0].key === 'petLevel' && e[0].value === 85)).toBe(true);
    await wrapper.get('[data-testid="cn-pet-signature-level"]').setValue('4');
    expect(wrapper.emitted('update-pet').some(e => e[0].key === 'signatureLevel' && e[0].value === 4)).toBe(true);

    await wrapper.get('[data-testid="cn-pet-picker-trigger"]').trigger('click');
    const recPets = wrapper.findAll('.cn-picker-card.is-pinned');
    expect(recPets.some(c => c.text().includes('迅狼') && c.text().includes('同元素'))).toBe(true);

    const sameElToggle = wrapper.findAll('.cn-picker-toggle-chip').find(b => b.text().includes('仅同元素'));
    await sameElToggle.trigger('click');
    expect(wrapper.findAll('.cn-picker-card')).toHaveLength(1);
    expect(wrapper.find('.cn-picker-card').text()).toContain('迅狼');

    // Switching back to role tab in custom mode (nativePanel = 0) exposes manual skill level controls
    await wrapper.get('[data-testid="cn-char-tab-role"]').trigger('click');
    await wrapper.setProps({ baseline: { ...nativeBaseline, nativePanel: 0, skillLevel: 1 } });
    expect(wrapper.find('[data-testid="cn-auto-skill-levels"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-use-individual-skill-levels"]').exists()).toBe(true);

    wrapper.unmount();
  });
});

describe('CnLevelSliderInput', () => {
  it('keeps range slider and number input synchronized for continuous and discrete levels', async () => {
    const wrapper = mount(CnLevelSliderInput, {
      props: { modelValue: 50, allowedValues: [1, 30, 50, 70, 90], unit: '级', inputTestId: 'lvl-num', sliderTestId: 'lvl-rng' },
    });
    await wrapper.get('[data-testid="lvl-rng"]').setValue('3'); // index 3 => 70
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual([70]);
    await wrapper.get('[data-testid="lvl-num"]').setValue('90');
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual([90]);
    wrapper.unmount();
  });
});

describe('CnPlanningCalculationPanel & CnPlanningSwitchPanel anti-dropdown', () => {
  it('renders calculation panel with 0 visible selects, auto skill cards, abyss mode filter, and compact crit control', async () => {
    const wrapper = mount(CnPlanningCalculationPanel, {
      props: {
        publicSource: true,
        baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, talentRank: 0, ordinaryCritical: 0 },
        support: { characterId: 101010, genericCharacter: true, supported: true, issues: [], skillLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
      },
    });

    expect(visibleSelects(wrapper)).toHaveLength(0);
    expect(wrapper.find('[data-testid="cn-auto-skill-levels"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cn-ordinary-critical"]').exists()).toBe(true);
    const favorability = wrapper.get('[data-testid="cn-hero-favorability-level"]');
    expect(favorability.element.disabled).toBe(false);
    await favorability.setValue('5');
    expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{ key: 'heroFavorabilityLevel', value: 5 }]);
    await wrapper.setProps({ cultivationLocked: true });
    expect(favorability.element.disabled).toBe(true);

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
