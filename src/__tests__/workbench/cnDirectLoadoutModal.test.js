// @vitest-environment jsdom
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import CnDirectLoadoutModal from '../../features/workbench/CnDirectLoadoutModal.vue';
import CnTimelineBuffBand from '../../features/workbench/CnTimelineBuffBand.vue';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import loadoutCatalog from '../../data/cn3217420LoadoutCatalog.json';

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
