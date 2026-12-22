// @vitest-environment jsdom
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import CnDirectLoadoutModal from '../../features/workbench/CnDirectLoadoutModal.vue';
import CnTimelineBuffBand from '../../features/workbench/CnTimelineBuffBand.vue';
import { resolveCnKiboPortraitUrl, resolveCnPetElementIds } from '../../features/workbench/CnEntityPickerPopover.vue';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import { buildCnNewHeroDefaultBaseline } from '../../domain/cnLoadoutDefaults';
import { getCnPlanningPets } from '../../domain/cnPetPlanning';
import { inspectCnPlanningCultivation } from '../../domain/cnPlanningCultivation';
import { CN_LIVE_35102511_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import loadoutCatalog from '../../data/cn3217420LoadoutCatalog.json';
import liveLoadoutCatalog from '../../data/cn35102511LoadoutCatalog.json';
import liveCultivationCatalog from '../../data/cn35102511CultivationCatalog.json';

enableAutoUnmount(afterEach);

describe('CnDirectLoadoutModal', () => {
  it('supports soulessence mode: search, filter, hover preview, immediate click-to-equip, slider auto-rank sync, star chips, unequip, and 0 selects', async () => {
    const hero = loadoutCatalog.tables.hero.find(h => h.id === 101010);
    const recId = Number(String(hero.recommend_soulessence1).split('|')[0]);
    const otherSoul = loadoutCatalog.tables.soulessence.find(s => s.id !== recId && (s.validProfession === 0 || s.validProfession === hero.position));
    const baseline = {
      ...CN_PLANNING_REFERENCE_BASELINE,
      nativePanel: 1,
      nativeLoadout: 0,
      soulessenceId: null,
      soulessenceLevel: 1,
      soulessenceRank: 1,
      soulessenceGrade: 0,
      nativeEquipment: [],
    };

    const wrapper = mount(CnDirectLoadoutModal, {
      props: {
        visible: true,
        theme: 'light',
        mode: 'soulessence',
        characterId: 101010,
        characterName: '涂山小玉',
        baseline,
        catalog: loadoutCatalog,
      },
    });

    const modalEl = document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
    expect(modalEl).toBeTruthy();
    expect(modalEl.querySelectorAll('select')).toHaveLength(0);

    // Search filters cards
    const search = modalEl.querySelector('[data-testid="cn-modal-search"]');
    search.value = otherSoul.displayName;
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
    const cardsAfterSearch = [...modalEl.querySelectorAll('[data-testid="cn-modal-item-card"]')];
    expect(cardsAfterSearch.some(c => Number(c.dataset.itemId) === otherSoul.id)).toBe(true);

    // Clear search -> hover preview updates right detail pane
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
    const recCard = modalEl.querySelector(`[data-testid="cn-modal-item-card"][data-item-id="${recId}"]`);
    expect(recCard).toBeTruthy();
    recCard.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    await flushPromises();
    expect(modalEl.querySelector('[data-testid="cn-modal-detail-pane"]').textContent).toContain('悬停预览');

    // Click card -> auto enables nativeLoadout=1, emits soulessenceId, and shows selected state when baseline updates
    recCard.click();
    await flushPromises();
    const emitted = wrapper.emitted('update-baseline');
    expect(emitted.some(e => e[0].key === 'nativeLoadout' && e[0].value === 1)).toBe(true);
    expect(emitted.some(e => e[0].key === 'soulessenceId' && e[0].value === recId)).toBe(true);

    await wrapper.setProps({
      baseline: { ...baseline, nativeLoadout: 1, soulessenceId: recId, soulessenceLevel: 50, soulessenceRank: 2, soulessenceGrade: 1 },
    });
    expect(modalEl.querySelector('[data-testid="cn-modal-tuning-bar"]')).toBeTruthy();

    // Slider/level 90 auto syncs soulessenceRank >= 6 BEFORE soulessenceLevel=90
    const lvlInput = modalEl.querySelector('[data-testid="cn-modal-soul-level"]');
    lvlInput.value = '90';
    lvlInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
    const allEmits = wrapper.emitted('update-baseline');
    expect(allEmits.some(e => e[0].key === 'soulessenceRank' && e[0].value >= 6)).toBe(true);
    expect(allEmits.some(e => e[0].key === 'soulessenceLevel' && e[0].value === 90)).toBe(true);

    // Star grade chip uses 星
    const star2 = modalEl.querySelector('[data-testid="cn-modal-soul-grade-2"]');
    expect(star2.textContent.trim()).toBe('2星');
    star2.click();
    await flushPromises();
    expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{ key: 'soulessenceGrade', value: 2 }]);

    // Unequip clears soulessenceId
    modalEl.querySelector('[data-testid="cn-modal-unequip"]').click();
    await flushPromises();
    expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{ key: 'soulessenceId', value: null }]);

    wrapper.unmount();
  });

  it('supports equipment 5-slot tabs, immediate slot switching, equip/unequip, and bottom quality/star controls', async () => {
    const slot1Weapon = loadoutCatalog.tables.accessory.find(a => a.type === 1);
    const slot2Armor = loadoutCatalog.tables.accessory.find(a => a.type === 2 && a.setId > 0);
    const baseline = {
      ...CN_PLANNING_REFERENCE_BASELINE,
      nativePanel: 1,
      nativeLoadout: 1,
      nativeEquipment: [{ id: slot1Weapon.id, level: 0, quality: 0, grade: 0 }],
    };

    const wrapper = mount(CnDirectLoadoutModal, {
      props: {
        visible: true,
        theme: 'dark',
        mode: 'equipment',
        initialEquipSlotId: 1,
        characterId: 101010,
        characterName: '涂山小玉',
        baseline,
        catalog: loadoutCatalog,
      },
    });

    const modalEl = document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
    expect(modalEl.getAttribute('data-theme')).toBe('dark');
    expect(modalEl.querySelectorAll('[data-testid^="cn-modal-equip-tab-"]')).toHaveLength(5);

    // Switch to slot 2 (上装) and equip set item directly
    modalEl.querySelector('[data-testid="cn-modal-equip-tab-2"]').click();
    await flushPromises();
    const armorCard = modalEl.querySelector(`[data-testid="cn-modal-item-card"][data-item-id="${slot2Armor.id}"]`);
    expect(armorCard).toBeTruthy();
    armorCard.click();
    await flushPromises();

    const eqEmit = wrapper.emitted('update-baseline').find(e => e[0].key === 'nativeEquipment');
    expect(eqEmit[0].value.map(x => x.id)).toEqual([slot1Weapon.id, slot2Armor.id]);

    // Update props -> bottom tuning bar edits quality & star grade
    await wrapper.setProps({ baseline: { ...baseline, nativeEquipment: eqEmit[0].value } });
    const q5 = modalEl.querySelector('[data-testid="cn-modal-equip-quality-5"]');
    if (q5) {
      q5.click();
      await flushPromises();
      expect(wrapper.emitted('update-baseline').at(-1)[0].value.find(x => x.id === slot2Armor.id).quality).toBe(5);
    }

    // Esc closes modal cleanly
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();
    expect(wrapper.emitted('close')).toBeTruthy();

    wrapper.unmount();
  });

  it('PrototypeParity-H [P1-5]: supports mode="pet" with element chips, hover preview, immediate deploy, unequip, and level/signature sliders without requiring catalog', async () => {
    const pets = [
      { id: 500001, name: '迅狼', element: '风', initialLevel: 1, maxLevel: 100, maxSp: 100, jointStrike: true },
      { id: 500537, name: '柯瑞夏', element: '水', initialLevel: 1, maxLevel: 80, maxSp: 100, jointStrike: true },
      { id: 500933, name: '浮云', element: '火', initialLevel: 1, maxLevel: 100, maxSp: 100, jointStrike: false },
    ];
    const wrapper = mount(CnDirectLoadoutModal, {
      props: {
        visible: true,
        theme: 'light',
        mode: 'pet',
        characterId: 101010,
        characterName: '涂山小玉',
        heroElement: '风',
        baseline: { ...CN_PLANNING_REFERENCE_BASELINE },
        catalog: null,
        pets,
        petSelection: { petId: 500537, petLevel: 60, signatureLevel: 3, initialSp: 100 },
        activePet: pets[1],
      },
    });

    const modalEl = document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
    expect(modalEl).toBeTruthy();
    expect(modalEl.querySelectorAll('select')).toHaveLength(0);
    expect(modalEl.querySelector('[data-testid="cn-modal-mode-pet"]').classList.contains('active')).toBe(true);

    // 同元素 chip pins 风-element 迅狼
    const cards = [...modalEl.querySelectorAll('[data-testid="cn-modal-item-card"]')];
    expect(cards).toHaveLength(3);
    const wolfCard = modalEl.querySelector('[data-testid="cn-modal-item-card"][data-item-id="500001"]');
    expect(wolfCard.textContent).toContain('同元素');

    // Filter by element chip (火 -> only 浮云)
    modalEl.querySelector('[data-testid="cn-modal-pet-el-火"]').click();
    await flushPromises();
    const fireCards = [...modalEl.querySelectorAll('[data-testid="cn-modal-item-card"]')];
    expect(fireCards.map(c => Number(c.dataset.itemId))).toEqual([500933]);
    modalEl.querySelector('[data-testid="cn-modal-pet-el-火"]').click();
    await flushPromises();

    // Hover preview updates right detail pane with skills/traits
    wolfCard.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    await flushPromises();
    const detailText = modalEl.querySelector('[data-testid="cn-modal-detail-pane"]').textContent;
    expect(detailText).toContain('悬停预览');
    expect(detailText).toContain('迅狼');
    expect(detailText).toContain('合击协战');

    // Click card immediately emits update-pet { key: 'petId', value: 500001 }
    wolfCard.click();
    await flushPromises();
    expect(wrapper.emitted('update-pet').some(e => e[0].key === 'petId' && e[0].value === 500001)).toBe(true);

    // Bottom sliders edit petLevel & signatureLevel
    const petLvInput = modalEl.querySelector('[data-testid="cn-modal-pet-level"]');
    petLvInput.value = '75';
    petLvInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
    expect(wrapper.emitted('update-pet').some(e => e[0].key === 'petLevel' && e[0].value === 75)).toBe(true);

    const sigInput = modalEl.querySelector('[data-testid="cn-modal-pet-signature"]');
    sigInput.value = '5';
    sigInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
    expect(wrapper.emitted('update-pet').some(e => e[0].key === 'signatureLevel' && e[0].value === 5)).toBe(true);

    // Unequip clears petId to ''
    modalEl.querySelector('[data-testid="cn-modal-unequip"]').click();
    await flushPromises();
    expect(wrapper.emitted('update-pet').at(-1)).toEqual([{ key: 'petId', value: '' }]);

    wrapper.unmount();
  });
  it('opens the eight-slot gene picker inside pet cultivation, with mutually exclusive IDs', async () => {
    const pet = { id: 500537, name: '柯瑞夏', initialLevel: 1, maxLevel: 100, maxSp: 100 };
    const selection = { petId: pet.id, petLevel: 70, initialSp: 100, geneSlots: [{ slot: 1, geneId: 533001, geneLevel: 0 }] };
    const wrapper = mount(CnDirectLoadoutModal, {
      props: {
        visible: true, mode: 'pet', theme: 'dark', activePet: pet, pets: [pet],
        petSelection: selection, baseline: CN_PLANNING_REFERENCE_BASELINE,
      },
    });
    const get = id => document.body.querySelector(`[data-testid="${id}"]`);
    const click = async id => {
      expect(get(id), id).toBeTruthy();
      get(id).click();
      await flushPromises();
    };
    const loadout = get('cn-direct-loadout-modal').querySelector('[role=dialog]');
    expect(loadout.classList.contains('is-pet-cultivation')).toBe(false);
    await click('cn-modal-pet-tab-cultivation');
    expect(loadout.classList.contains('is-pet-cultivation')).toBe(true);
    expect(get('cn-direct-loadout-modal').querySelectorAll('[data-testid^="cn-pet-gene-slot-"]')).toHaveLength(8);
    await click('cn-pet-gene-slot-8');
    const picker = get('cn-pet-gene-picker');
    expect(picker.classList.contains('is-pet-cultivation')).toBe(false);
    expect(picker.querySelectorAll('select')).toHaveLength(0);
    expect(document.activeElement).toBe(get('cn-gene-search'));
    get('cn-modal-close').focus();
    expect(document.activeElement).toBe(get('cn-gene-search'));
    expect(get('cn-gene-card-533001').getAttribute('aria-disabled')).toBe('true');
    await click('cn-gene-card-533001');
    expect(wrapper.emitted('update-pet')).toBeUndefined();
    expect(get('cn-pet-gene-picker')).toBe(picker);

    const staticFilter = [...picker.querySelectorAll('button')].find(b => b.textContent === '仅静态已生效');
    staticFilter.click();
    await flushPromises();
    expect(get('cn-gene-card-533001')).toBeTruthy();
    expect(get('cn-gene-card-532091')).toBeNull();
    staticFilter.click();
    const search = get('cn-gene-search');
    search.value = '532091';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await flushPromises();
    const dynamic = get('cn-gene-card-532091');
    expect(dynamic.textContent).toContain('固定木桩不触发');
    dynamic.dispatchEvent(new Event('pointerenter'));
    await flushPromises();
    expect(get('cn-gene-detail').textContent).toContain('自身生命值低于50%时，友方全体恢复6.6%生命值上限的生命值。每场战斗仅可触发1次。');
    expect(get('cn-gene-detail').textContent).toContain('技能 #532091 Lv.1');
    await click('cn-gene-card-532091');
    expect(wrapper.emitted('update-pet').at(-1)).toEqual([{
      key: 'geneSlots', value: [...selection.geneSlots, { slot: 8, geneId: 532091, geneLevel: 0 }],
    }]);
    expect(get('cn-pet-gene-picker')).toBeNull();
    expect(document.activeElement).toBe(get('cn-pet-gene-slot-8'));

    await click('cn-pet-gene-slot-1');
    await click('cn-gene-clear');
    expect(wrapper.emitted('update-pet').at(-1)).toEqual([{ key: 'geneSlots', value: [] }]);
    await click('cn-pet-gene-slot-2');
    get('cn-gene-search').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flushPromises();
    expect(get('cn-pet-gene-picker')).toBeNull();
    expect(wrapper.emitted('close')).toBeUndefined();
    expect(get('cn-direct-loadout-modal')).toBeTruthy();
    expect(document.activeElement).toBe(get('cn-pet-gene-slot-2'));
  });

  it('r58 Wave 1B: renders unified 4-tab role cultivation, live stat strip, team actor switcher, and fill/clear star-gift runes without visible selects or native titles', async () => {
    const chiyoBaseline = buildCnNewHeroDefaultBaseline(liveCultivationCatalog, 104001);
    const chiyoCult = inspectCnPlanningCultivation(
      chiyoBaseline,
      liveLoadoutCatalog,
      CN_LIVE_35102511_SOURCE_ID,
      null,
      { characterId: 104001, sourceCatalog: liveCultivationCatalog },
    );
    const wrapper = mount(CnDirectLoadoutModal, {
      props: {
        visible: true,
        theme: 'light',
        mode: 'role',
        characterId: 104001,
        characterName: '源千代',
        teamActors: [
          { id: 'actor-104001', characterId: 104001, name: '源千代' },
          { id: 'actor-101010', characterId: 101010, name: '涂山小玉' },
        ],
        baseline: chiyoBaseline,
        support: {
          characterId: 104001,
          cultivation: chiyoCult,
          skillPlan: chiyoCult.skillPlan,
          talentRanks: chiyoCult.talentRanks,
          skillLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          issues: [],
        },
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        publicSource: true,
        catalog: liveLoadoutCatalog,
        pets: getCnPlanningPets(CN_LIVE_35102511_SOURCE_ID),
      },
    });
    await flushPromises();

    const modalEl = document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
    expect(modalEl).toBeTruthy();
    expect(modalEl.querySelector('[data-testid="cn-modal-mode-role"]').getAttribute('aria-selected')).toBe('true');
    expect(modalEl.querySelector('[data-testid="cn-modal-panel-role"]')).toBeTruthy();
    expect(modalEl.querySelector('[data-testid="cn-first-passive-always-on"]').textContent).toContain('第一被动常驻生效（第二被动统一未接）');
    expect(modalEl.querySelector('[data-testid="cn-character-level"]').value).toBe('100');
    expect(modalEl.querySelector('[data-testid="cn-hero-favorability-level"]').value).toBe('0');
    expect(modalEl.querySelector('[data-testid="cn-auto-skill-levels"]')).toBeTruthy();

    const strip = modalEl.querySelector('[data-testid="cn-modal-stat-strip"]');
    expect(strip.textContent).toContain('Lv.100 · 12阶 · 0弦');
    expect(strip.textContent).toContain('攻击');
    expect(strip.textContent).toContain('暴击·暴伤');

    // No visible native <select>, no native [title], and strictly 星赐 (never 星赋)
    const visibleSelects = [...modalEl.querySelectorAll('select')].filter(el => !el.classList.contains('cn-sr-only'));
    expect(visibleSelects).toHaveLength(0);
    expect(modalEl.querySelectorAll('[title]')).toHaveLength(0);
    expect(modalEl.textContent).not.toContain('星赋');

    // Clicking rank button emits fillRunes: true when autofill toggle is enabled
    modalEl.querySelector('[data-testid="cn-modal-talent-rank-10"]').click();
    await flushPromises();
    expect(wrapper.emitted('update-baseline').some(e => e[0].key === 'talentRank' && e[0].value === 10 && e[0].fillRunes === true)).toBe(true);

    // Clear & fill-all star-gift runes buttons
    modalEl.querySelector('[data-testid="cn-talent-runes-clear"]').click();
    await flushPromises();
    expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{ key: 'talentRunes', value: [] }]);

    await wrapper.setProps({ baseline: { ...chiyoBaseline, talentRunes: [] } });
    modalEl.querySelector('[data-testid="cn-talent-runes-fill-all"]').click();
    await flushPromises();
    expect(wrapper.emitted('update-baseline').at(-1)).toEqual([{ key: 'talentRunes', value: [67, 75, 76, 76, 76] }]);

    // Team actor switcher emits select-actor
    modalEl.querySelector('[data-testid="cn-modal-actor-101010"]').click();
    await flushPromises();
    expect(wrapper.emitted('select-actor')).toEqual([[101010]]);
  });

  it('r58 Wave 1B: aligns Chiyo Star Archive recommendations across soulessence/equipment/pet (incl. #500558 黑白无安) and applies max-level first-equip defaults', async () => {
    const chiyoBaseline = buildCnNewHeroDefaultBaseline(liveCultivationCatalog, 104001);
    const livePets = getCnPlanningPets(CN_LIVE_35102511_SOURCE_ID);

    const wrapper = mount(CnDirectLoadoutModal, {
      props: {
        visible: true,
        theme: 'dark',
        mode: 'soulessence',
        characterId: 104001,
        characterName: '源千代',
        baseline: chiyoBaseline,
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        catalog: liveLoadoutCatalog,
        pets: livePets,
      },
    });
    await flushPromises();
    const modalEl = document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');

    // 1. Soulessence: official core pinned first + first equip defaults to max level 100 / rank 7 / 0 star
    const soulPinned = modalEl.querySelector('[data-testid="cn-modal-pinned-section"]');
    expect(soulPinned).toBeTruthy();
    const soulPinnedCards = [...soulPinned.querySelectorAll('[data-testid="cn-modal-item-card"]')];
    expect(soulPinnedCards[0].textContent).toContain('官方核心推荐');
    const firstSoulId = Number(soulPinnedCards[0].dataset.itemId);
    soulPinnedCards[0].click();
    await flushPromises();
    const soulEmits = wrapper.emitted('update-baseline');
    expect(soulEmits.some(e => e[0].key === 'soulessenceId' && e[0].value === firstSoulId)).toBe(true);
    expect(soulEmits.some(e => e[0].key === 'soulessenceRank' && e[0].value === 7)).toBe(true);
    expect(soulEmits.some(e => e[0].key === 'soulessenceLevel' && e[0].value === 100)).toBe(true);
    expect(soulEmits.some(e => e[0].key === 'soulessenceGrade' && e[0].value === 0)).toBe(true);

    // 2. Equipment slot 1: official accessory_recommend pinned with 高级装备 badge, first equip defaults to max level + quality 5 + grade 0
    modalEl.querySelector('[data-testid="cn-modal-mode-equipment"]').click();
    await flushPromises();
    const equipPinned = modalEl.querySelector('[data-testid="cn-modal-pinned-section"]');
    expect(equipPinned).toBeTruthy();
    const equipPinnedCards = [...equipPinned.querySelectorAll('[data-testid="cn-modal-item-card"]')];
    expect(equipPinnedCards[0].textContent).toContain('高级装备');
    const topWeaponId = Number(equipPinnedCards[0].dataset.itemId);
    equipPinnedCards[0].click();
    await flushPromises();
    const eqEmit = wrapper.emitted('update-baseline').findLast(e => e[0].key === 'nativeEquipment');
    const equippedWeapon = eqEmit[0].value.find(item => item.id === topWeaponId);
    const maxWeaponLevel = Math.max(
      ...liveLoadoutCatalog.tables.accessory_level.filter(r => r.accessoryId === topWeaponId).map(r => r.level),
    );
    expect(equippedWeapon).toEqual({ id: topWeaponId, level: maxWeaponLevel, quality: 5, grade: 0 });

    // 3. Pet tab: Chiyo official Star Archive group 「源千代的国服推荐」 includes #500558 黑白无安 with 暗印记辅助, dark badge, dark filter, and 摄灵领域 detail
    modalEl.querySelector('[data-testid="cn-modal-mode-pet"]').click();
    await flushPromises();
    const petPinned = modalEl.querySelector('[data-testid="cn-modal-pinned-section"]');
    expect(petPinned.textContent).toContain('源千代的国服推荐（4）');
    const petPinnedCards = [...petPinned.querySelectorAll('[data-testid="cn-modal-item-card"]')];
    expect(petPinnedCards.map(c => Number(c.dataset.itemId))).toEqual([500360, 500220, 500355, 500558]);
    expect(petPinnedCards[0].textContent).toContain('暗增益搭档');
    const wuanCard = petPinnedCards[3];
    expect(wuanCard.textContent).toContain('黑白无安');
    expect(wuanCard.textContent).toContain('暗印记辅助');
    expect(wuanCard.textContent).toContain('暗');
    expect(wuanCard.querySelector('img')?.getAttribute('src')).toContain('tex_icon_pet_500558.png');
    expect(wuanCard.querySelector('.card-pet-avatar')).toBeNull();

    // Hover #500558 -> detail pane shows 摄灵领域 / 无安之力 / 幽火
    wuanCard.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    await flushPromises();
    const detailText = modalEl.querySelector('[data-testid="cn-modal-detail-pane"]').textContent;
    expect(detailText).toContain('黑白无安');
    expect(detailText).toContain('摄灵领域');
    expect(detailText).toContain('无安之力');
    expect(detailText).toContain('幽火');

    // Dark filter keeps #500558
    modalEl.querySelector('[data-testid="cn-modal-pet-el-暗"]').click();
    await flushPromises();
    expect(modalEl.querySelector('[data-testid="cn-modal-item-card"][data-item-id="500558"]')).toBeTruthy();

    // Entity picker helpers resolve 217-pet metadata & shared icons cleanly
    expect(resolveCnPetElementIds(500558, '', CN_LIVE_35102511_SOURCE_ID)).toEqual([9]);
    expect(resolveCnKiboPortraitUrl(500558, CN_LIVE_35102511_SOURCE_ID)).toContain('tex_icon_pet_500558.png');
    expect(resolveCnKiboPortraitUrl(500640, CN_LIVE_35102511_SOURCE_ID)).toContain('tex_icon_pet_500610.png');
  });

  it('r58-R3: renders real Chinese 2pc/4pc set descriptions across all 10 sets (incl. 藏锋破势) with zero raw IDs/placeholders and concise pet signature placeholder', async () => {
    const chiyoBaseline = buildCnNewHeroDefaultBaseline(liveCultivationCatalog, 104001);
    const livePets = getCnPlanningPets(CN_LIVE_35102511_SOURCE_ID);

    const wrapper = mount(CnDirectLoadoutModal, {
      props: {
        visible: true,
        theme: 'light',
        mode: 'equipment',
        initialEquipSlotId: 2,
        characterId: 104001,
        characterName: '源千代',
        baseline: chiyoBaseline,
        sourceSnapshotId: CN_LIVE_35102511_SOURCE_ID,
        catalog: liveLoadoutCatalog,
        pets: livePets,
        petSelection: { petId: 500558, petLevel: 100, initialSp: 100 },
        activePet: livePets.find(p => p.id === 500558),
      },
    });
    await flushPromises();

    const modalEl = document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
    // Hover 藏锋破势 (setId=9) slot-2 armor -> verify real Chinese 2pc/4pc text & zero internal leaks
    const zangfengArmor = liveLoadoutCatalog.tables.accessory.find(a => a.type === 2 && a.setId === 9);
    expect(zangfengArmor).toBeTruthy();
    const zfCard = modalEl.querySelector(`[data-testid="cn-modal-item-card"][data-item-id="${zangfengArmor.id}"]`);
    expect(zfCard).toBeTruthy();
    zfCard.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    await flushPromises();
    const detailPane = modalEl.querySelector('[data-testid="cn-modal-detail-pane"]');
    expect(detailPane.textContent).toContain('藏锋破势 · 2件套');
    expect(detailPane.textContent).toContain('暴击率提高8%');
    expect(detailPane.textContent).toContain('藏锋破势 · 4件套');
    expect(detailPane.textContent).toContain('携带者造成暴击伤害时，自身暴击伤害提高3.5%');
    expect(detailPane.textContent).not.toContain('技能 #');
    expect(detailPane.textContent).not.toContain('套装效果1');

    // Verify every one of the 10 equipment sets renders clean Chinese set descriptions
    for (const setObj of liveLoadoutCatalog.tables.accessory_set) {
      const piece = liveLoadoutCatalog.tables.accessory.find(a => a.type === 2 && a.setId === setObj.id);
      if (!piece) continue;
      const card = modalEl.querySelector(`[data-testid="cn-modal-item-card"][data-item-id="${piece.id}"]`);
      expect(card, `set ${setObj.displayName}`).toBeTruthy();
      card.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      await flushPromises();
      const text = detailPane.textContent;
      expect(text, `set ${setObj.displayName}`).toContain(`${setObj.displayName} · 2件套`);
      expect(text, `set ${setObj.displayName}`).toContain(`${setObj.displayName} · 4件套`);
      expect(text, `set ${setObj.displayName}`).not.toMatch(/技能\s*#|套装效果1|[{}<>]/);
    }

    // Pet signature level placeholder is concise (随等级) to prevent right-edge clipping
    modalEl.querySelector('[data-testid="cn-modal-mode-pet"]').click();
    await flushPromises();
    const sigInput = modalEl.querySelector('[data-testid="cn-modal-pet-signature"]');
    expect(sigInput?.getAttribute('placeholder')).toBe('随等级');

    // Synthetic missing-description fallback never exposes internal skillName 套装效果1 or 技能 #ID
    const syntheticCatalog = {
      ...liveLoadoutCatalog,
      tables: {
        ...liveLoadoutCatalog.tables,
        skill_level: [
          { id: '99998888_1', skillId: 99998888, level: 1, skillName: '套装效果1' },
        ],
        accessory_set: [
          { id: 99, displayName: '测试套', skill: '2#99998888|4#99998889' },
        ],
        accessory: [
          { id: 990001, type: 2, rarity: 4, setId: 99, displayName: '测试上装', mainAttr: 0, elementAttr: 0, subAttr: 0 },
        ],
      },
    };
    await wrapper.setProps({ catalog: syntheticCatalog, mode: 'equipment', initialEquipSlotId: 2 });
    await flushPromises();
    modalEl.querySelector('[data-testid="cn-modal-mode-equipment"]').click();
    await flushPromises();
    const synCard = modalEl.querySelector('[data-testid="cn-modal-item-card"][data-item-id="990001"]');
    synCard.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    await flushPromises();
    expect(detailPane.textContent).toContain('套装效果说明待补充');
    expect(detailPane.textContent).not.toContain('套装效果1');
    expect(detailPane.textContent).not.toContain('技能 #');
  });
});

describe('CnTimelineBuffBand refresh tick throttling', () => {
  it('throttles dense refreshTimesMs ticks by pixel spacing (>= 12px apart) to prevent barcode stripes over labels', () => {
    // 100 refresh ticks packed across 2000ms (at duration=10000ms, width=1000px => 200px total => <= 17 ticks at 12px gap)
    const denseTicks = Array.from({ length: 100 }, (_, i) => 1000 + i * 20);
    const wrapper = mount(CnTimelineBuffBand, {
      props: {
        durationMs: 10000,
        trackWidthPx: 1000,
        isEnemy: true,
        bars: [
          {
            id: 'deb-dense',
            category: 'debuff',
            label: '高频易伤',
            startMs: 1000,
            endMs: 3000,
            stacks: 5,
            subRow: 0,
            endReason: 'expiry',
            refreshTimesMs: denseTicks,
          },
        ],
      },
    });

    const renderedTicks = wrapper.findAll('.cn-buff-refresh-tick');
    expect(renderedTicks.length).toBeLessThan(20);
    expect(renderedTicks.length).toBeGreaterThan(5);
  });
});
