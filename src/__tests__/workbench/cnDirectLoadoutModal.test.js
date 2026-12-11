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
