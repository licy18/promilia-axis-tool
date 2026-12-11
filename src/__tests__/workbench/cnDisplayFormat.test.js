// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  formatDps,
  formatFrame,
  formatInputNumber,
  formatInt,
  formatMs,
  formatMultiplier,
  formatPercent,
  formatSeconds,
  formatSkillLabel,
  formatStat,
} from '../../features/workbench/cnDisplayFormat';
import CnCritModeControl from '../../features/workbench/CnCritModeControl.vue';
import CnRecoveredEventDetail from '../../features/workbench/CnRecoveredEventDetail.vue';
import CnBattleLabDialog from '../../features/workbench/CnBattleLabDialog.vue';

enableAutoUnmount(afterEach);

describe('cnDisplayFormat', () => {
  it('formats numbers, timestamps, frames, multipliers, and percentages cleanly', () => {
    expect(formatInt(15315.9)).toBe('15,315');
    expect(formatInt(-0)).toBe('0');
    expect(formatDps(510.5)).toBe('510.500');
    expect(formatDps(12510.5556)).toBe('12,510.556');
    expect(formatStat(757.596)).toBe('757.596');
    expect(formatStat(757.5)).toBe('757.5');
    expect(formatStat(1200)).toBe('1,200');
    expect(formatStat(12.3456, 2)).toBe('12.35');
    expect(formatInputNumber(757.596000001)).toBe('757.596');
    expect(formatInputNumber(1200.5)).toBe('1200.5');
    expect(formatSeconds(106384)).toBe('106.384 秒');
    expect(formatSeconds(16519.999999999996)).toBe('16.520 秒');
    expect(formatSeconds(120)).toBe('0.120 秒');
    expect(formatMs(20500)).toBe('20,500 ms');
    expect(formatFrame(16800)).toBe('1008F · 16s48f');
    expect(formatFrame(0)).toBe('0F · 0s00f');
    expect(formatFrame(1000)).toBe('60F · 1s00f');
    expect(formatMultiplier(0.5291)).toBe('×0.529');
    expect(formatMultiplier(1)).toBe('×1.000');
    expect(formatPercent(36.5)).toBe('36.5%');
    expect(formatPercent(0.365, 1, { ratio: true })).toBe('36.5%');
    expect(formatPercent(12.34, 2)).toBe('12.34%');
  });

  it('handles nullish, non-numeric, and non-finite edge cases safely', () => {
    for (const invalid of [null, undefined, '', NaN, Infinity, -Infinity, true, false, 'abc']) {
      expect(formatInt(invalid)).toBe('—');
      expect(formatDps(invalid)).toBe('—');
      expect(formatStat(invalid)).toBe('—');
      expect(formatInputNumber(invalid)).toBe('');
      expect(formatSeconds(invalid)).toBe('—');
      expect(formatMs(invalid)).toBe('—');
      expect(formatFrame(invalid)).toBe('—');
      expect(formatMultiplier(invalid)).toBe('—');
      expect(formatPercent(invalid)).toBe('—');
    }
  });

  it('formats named and unnamed structured skill labels without inventing names', () => {
    expect(formatSkillLabel({ name: '星鸣破', skillId: 10101001 })).toEqual({
      named: true,
      name: '星鸣破',
      category: null,
      skillId: 10101001,
      idText: '#10101001',
      text: '星鸣破 #10101001',
    });
    expect(formatSkillLabel({ category: '奇波轨', skillId: 510101 })).toEqual({
      named: false,
      name: null,
      category: '奇波轨',
      skillId: 510101,
      idText: '#510101',
      text: '奇波轨 #510101',
    });
    expect(formatSkillLabel({ skillId: 999001 })).toEqual({
      named: false,
      name: null,
      category: '未命名技能',
      skillId: 999001,
      idText: '#999001',
      text: '未命名技能 #999001',
    });
  });
});

describe('CnCritModeControl', () => {
  it('switches modes and edits seed while preserving testids and locked state', async () => {
    const wrapper = mount(CnCritModeControl, {
      props: { modelValue: 2, seed: 12345 },
    });
    const group = wrapper.get('[data-testid="cn-ordinary-critical"]');
    expect(group.find('[data-crit-value="2"]').attributes('aria-checked')).toBe('true');
    expect(wrapper.find('[data-testid="cn-ordinary-critical-seed"]').exists()).toBe(false);

    await group.find('[data-crit-value="1"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')).toEqual([[1]]);

    await wrapper.setProps({ modelValue: 1 });
    const seedInput = wrapper.get('[data-testid="cn-ordinary-critical-seed"]');
    await seedInput.setValue('67890');
    expect(wrapper.emitted('update:seed')).toEqual([[67890]]);

    await wrapper.setProps({ locked: true, lockedReason: '沿用实录暴击态' });
    expect(wrapper.get('[data-testid="cn-ordinary-critical-locked"]').text()).toBe('沿用实录暴击态');
    await group.find('[data-crit-value="0"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')).toHaveLength(1);
  });
});

describe('CnRecoveredEventDetail & CnBattleLabDialog N3-N6 fixes', () => {
  it('renders N4 3-decimal receipt seconds and N6 structured skill tag in detail view', () => {
    const row = {
      type: 'buff',
      direction: 's2c',
      nativeKind: 'element_info',
      sourceLine: 42,
      entryIndex: 0,
      timeMs: 16519.999999999996,
      axisMs: 16520,
      timeSource: 'packet-clock',
      protocolMs: 916520,
      attackerId: '101',
      targetId: '201',
      skillId: 880012,
      skillLabel: { category: '奇波轨', skillId: 880012 },
      payload: { rawFloatTime: 16519.999999999996 },
    };
    const participants = new Map([['101', '丝绒'], ['201', '首领']]);
    const wrapper = mount(CnRecoveredEventDetail, {
      props: { event: row, participants },
    });
    const text = wrapper.text();
    expect(text).toContain('16.520 秒');
    expect(text).not.toContain('16.519999999999996');
    expect(wrapper.get('.skill-chip-dashed').text()).toBe('奇波轨');
    expect(wrapper.get('.skill-id-mono').text()).toBe('#880012');
    expect(row.payload.rawFloatTime).toBe(16519.999999999996);
  });

  it('renders N3 scroll cues, N4 times, N5 three-card audit summary, N6 skill chips, and locked crit state in CnBattleLabDialog', async () => {
    const recoveredLog = {
      battle: { name: '浅海回廊', dungeonId: 34900, captureMs: 25120, pauseDurationMs: 0, clearMs: null, serverDamage: 12000 },
      source: { complete: true, dataBuild: '3217420' },
      pauseWindows: [],
      targets: [{ unitId: '201', name: '熔岩犰', maxHp: 50000 }],
      participants: new Map([['101', '佩佩'], ['501', '丝绒'], ['201', '熔岩犰']]),
      roster: [
        { kind: 'hero', unitId: '101', configurationId: 101008, slot: 1 },
        { kind: 'pet', unitId: '501', configurationId: 500467, ownerUnitId: '101' },
      ],
      recoveredAbyss: { startLine: 1, enemies: [{ unitId: '201', name: '熔岩犰' }] },
      events: [
        {
          sequence: 1,
          type: 'damage',
          direction: 's2c',
          nativeKind: 'SCPlayerDmgInfoSync',
          sourceLine: 10,
          entryIndex: 0,
          timeMs: 120.00000001,
          axisMs: 120,
          timeSource: 'packet-clock',
          attackerId: '501',
          targetId: '201',
          skillId: 510999,
          hpDamage: 1200,
          hpAfter: 48800,
          payload: { val: 1200 },
        },
      ],
    };
    const wrapper = mount(CnBattleLabDialog, {
      attachTo: document.body,
      props: {
        open: true,
        openLog: true,
        attachedLog: null,
        heroes: [{ characterId: 101008, name: '佩佩' }],
        planningCatalog: { sourceSnapshotId: 'cn-pc-3217420-planning', characters: [] },
        prepareInput: () => ({ options: { planning: { source: { dataBuild: '3217420' } }, teamSlots: [], actions: [], baselinesByCharacter: {}, baseline: {} } }),
      },
      global: {
        stubs: {
          CnPlanningLoadoutPanel: true,
        },
      },
    });
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-lab-dropzone"]')).not.toBeNull();

    await wrapper.setProps({ open: false, attachedLog: recoveredLog });
    await flushPromises();
    await wrapper.setProps({ open: true });
    await flushPromises();
    await nextTick();

    expect(document.body.querySelector('[data-testid="cn-ordinary-critical-locked"]').textContent).toBe('沿用实录暴击态');
    expect(document.body.querySelector('.lab-events-table tbody td.lab-sticky-col').textContent).toBe('0.120 秒');
    expect(document.body.querySelector('.lab-event-value .skill-chip-dashed').textContent).toBe('奇波轨');
    expect(document.body.querySelector('.lab-event-value .skill-id-mono').textContent).toBe('#510999');

    // Simulate horizontal overflow on the events scroll container for N3 cue verification
    const scroller = document.body.querySelector('[data-testid="cn-lab-events-scroll"]');
    Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: 900 });
    Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 360 });
    Object.defineProperty(scroller, 'scrollLeft', { configurable: true, writable: true, value: 0 });
    scroller.dispatchEvent(new Event('scroll'));
    await nextTick();
    const hint = document.body.querySelector('[data-testid="cn-lab-scroll-hint"]');
    const fade = document.body.querySelector('[data-testid="cn-lab-scroll-fade"]');
    expect(hint.style.display).not.toBe('none');
    expect(hint.textContent).toBe('左右滑动查看「逐击复算」与「详情」»');
    expect(fade.style.display).not.toBe('none');

    scroller.scrollLeft = 540;
    scroller.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-lab-events-scroll"]')).toBe(scroller);
    expect(hint.style.display).not.toBe('none');
    expect(hint.textContent).toBe('已到最右列');
    expect(fade.style.display).toBe('none');
  });

  it('shows N5 cards and pending disambiguation copy when abyss replay completes', async () => {
    const recoveredLog = {
      battle: { name: '深渊测试', dungeonId: 34900, captureMs: 12000, pauseDurationMs: 0, clearMs: null, serverDamage: 2000 },
      source: { complete: true, dataBuild: '3217420' },
      pauseWindows: [],
      targets: [{ unitId: '201', name: '熔岩犰', maxHp: 50000 }],
      participants: new Map([['201', '熔岩犰']]),
      roster: [{ kind: 'hero', unitId: '101', configurationId: 101008, slot: 1 }],
      recoveredAbyss: { startLine: 1, enemies: [{ unitId: '201', name: '熔岩犰' }] },
      events: [
        {
          sequence: 1,
          type: 'damage',
          direction: 's2c',
          nativeKind: 'SCPlayerDmgInfoSync',
          sourceLine: 10,
          entryIndex: 0,
          timeMs: 1000,
          axisMs: 1000,
          timeSource: 'packet-clock',
          attackerId: '101',
          targetId: '201',
          skillId: 10100801,
          hpDamage: 1000,
          payload: {},
        },
      ],
    };

    const mockWorkerModule = await import('../../features/workbench/cnHeadlessWorkerClient');
    const spy = vi.spyOn(mockWorkerModule, 'createCnPlanningWorkerClient').mockReturnValue({
      start: () => ({
        promise: Promise.resolve({
          recordedDamageAudit: {
            contactCount: 74,
            rows: Array.from({ length: 72 }, (_, idx) => ({
              id: `recorded-hurt:${idx}:0`,
              calculatedDamage: 100,
              difference: 0,
            })),
            pending: [{ id: 'p1' }, { id: 'p2' }],
            exactCount: 70,
            observedDamageCompared: 72000,
            calculatedDamageCompared: 72100,
          },
        }),
        cancel: () => {},
      }),
      dispose: () => {},
    });

    vi.doMock('../../domain/cnRecoveredAbyssCalculation', () => ({
      prepareCnRecoveredAbyssOptions: () => ({ teamSlots: [], actions: [] }),
    }));
    vi.doMock('../../data/cnPlanningSourceData', () => ({
      loadCnPlanningSourceLoadout: async () => ({ tables: { skill_entry: [] } }),
    }));

    const wrapper = mount(CnBattleLabDialog, {
      props: {
        open: true,
        openLog: true,
        attachedLog: recoveredLog,
        heroes: [{ characterId: 101008, name: '佩佩' }],
        planningCatalog: { sourceSnapshotId: 'cn-pc-3217420-planning', characters: [] },
        prepareInput: () => ({ options: { planning: { source: { dataBuild: '3217420' } }, teamSlots: [], actions: [], baselinesByCharacter: {}, baseline: {} } }),
      },
      global: {
        stubs: {
          Teleport: { template: '<div><slot /></div>' },
          CnPlanningLoadoutPanel: true,
        },
      },
    });

    await nextTick();
    await wrapper.get('[data-testid="cn-lab-abyss-recalculate"]').trigger('click');
    await new Promise(resolve => setTimeout(resolve, 30));
    await nextTick();

    const cards = wrapper.get('[data-testid="cn-lab-abyss-cards"]').text();
    expect(cards).toContain('接触74');
    expect(cards).toContain('可复算72');
    expect(cards).toContain('一致70');

    const summary = wrapper.get('[data-testid="cn-lab-abyss-calculation"]').text();
    expect(summary).toContain('熔岩犰 · 74 笔接触 · 72 笔可复算 · 70 笔一致 · 2 笔待定（不计入一致）');

    spy.mockRestore();
  });
});
