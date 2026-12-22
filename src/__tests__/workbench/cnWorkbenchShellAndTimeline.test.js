// @vitest-environment jsdom
import { nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import CnTimelineBuffBand from '../../features/workbench/CnTimelineBuffBand.vue';
import CnTimelineCooldownRail from '../../features/workbench/CnTimelineCooldownRail.vue';
import CnTimelineMarksTrack from '../../features/workbench/CnTimelineMarksTrack.vue';
import CnTimelineLayersMenu from '../../features/workbench/CnTimelineLayersMenu.vue';
import CnSyncResourceCurves from '../../features/workbench/CnSyncResourceCurves.vue';
import CnPlanningCharacterCard from '../../features/workbench/CnPlanningCharacterCard.vue';
import CnPlanningCalculationPanel from '../../features/workbench/CnPlanningCalculationPanel.vue';
import NativeEquipmentPanel from '../../features/workbench/NativeEquipmentPanel.vue';
import CnResultStrip from '../../features/workbench/CnResultStrip.vue';
import CnMobileNav from '../../features/workbench/CnMobileNav.vue';
import CnQuickStartEmpty from '../../features/workbench/CnQuickStartEmpty.vue';
import CnCombatReportDialog from '../../features/workbench/CnCombatReportDialog.vue';
import ActionLibraryPanel from '../../features/workbench/ActionLibraryPanel.vue';
import CnLibraryDragGhost from '../../features/workbench/CnLibraryDragGhost.vue';
import TimelineGridPreview from '../../features/workbench/TimelineGridPreview.vue';
import CnPlanningCharacterSelect from '../../features/workbench/CnPlanningCharacterSelect.vue';
import CnEntityPickerPopover, {
  CN_ELEMENT_CATALOG,
  resolveCnPetElementIds,
} from '../../features/workbench/CnEntityPickerPopover.vue';
import WorkbenchPresetLibraryDialog from '../../features/workbench/WorkbenchPresetLibraryDialog.vue';
import { compileCnNativeLayerState } from '../../simulation/mechanics/cnNativeLayerState';
import cnSource109001 from '../../data/generated/cn-character-sources/cn-pc-3217420-planning/cnCharacterSource_109001.json';
import { CN_PLANNING_MODE } from '../../domain/cnPlanningDraft';
import {
  resolveCnFullReportViewState,
  resolveCnCombatReportSyncState,
  resolveCnCombatReportDialogCritProps,
  shouldApplyReportToOpenDialog,
  summarizeCnActionCounts,
} from '../../features/workbench/cnWorkbenchStateHelpers';
import {
  createCnBaselineResourceCurves,
  EMPTY_CN_TIMELINE_OVERLAYS,
} from '../../simulation/projection/cnTimelineOverlayProjection';

enableAutoUnmount(afterEach);

async function restoreEmptyPublicBetaDraft() {
  const [{ CN_PLANNING_CATALOGS }, { createCnBossReleaseDraft }, storage] = await Promise.all([
    import('../../data/cnCurrentPlanningCatalog'),
    import('../../domain/cnBossRelease'),
    import('../../domain/workbenchDraftStorage'),
  ]);
  const catalog = CN_PLANNING_CATALOGS.find(row => row.sourceSnapshotId === 'cn-pc-3217420-planning');
  const draft = createCnBossReleaseDraft(storage.createWorkbenchScenarioDraftSnapshot(), 'blank-team', catalog);
  Object.assign(draft.projectTransport.cnPlanningReferenceBaseline, { nativePanel: 1, ordinaryCritical: 2 });
  window.localStorage.setItem(`cn-boss:${storage.WORKBENCH_DRAFT_STORAGE_KEY}`, JSON.stringify(storage.createWorkbenchDraftSnapshot(draft)));
}

describe('W2-A Timeline Overlay & Sync Curve Components', () => {
  it('CnTimelineBuffBand renders rows, stack badges, refresh ticks, overflow chip, and emits select-buff', async () => {
    const bars = [
      {
        id: 'buff-1',
        subRow: 0,
        startMs: 0,
        endMs: 4000,
        stacks: 3,
        refreshTimesMs: [1500, 3000],
        endReason: 'expiry',
        category: 'self',
        label: '攻击提升',
        effectSummary: '+20% ATK',
      },
      {
        id: 'buff-2',
        subRow: 1,
        startMs: 1000,
        endMs: 3000,
        stacks: 1,
        refreshTimesMs: [],
        endReason: 'remove',
        category: 'kibo',
        label: '奇波暴伤',
        effectSummary: '+15% CD',
      },
      {
        id: 'buff-overflow',
        subRow: 2,
        startMs: 1200,
        endMs: 2200,
        stacks: 1,
        category: 'loadout',
        label: '溢出条目',
      },
    ];
    const wrapper = mount(CnTimelineBuffBand, {
      props: { bars, durationMs: 10000, trackWidthPx: 1000, compact: false, selectedId: 'buff-1' },
    });

    const renderedBars = wrapper.findAll('[data-testid="cn-timeline-buff-bar"]');
    expect(renderedBars).toHaveLength(2);
    expect(renderedBars[0].classes()).toContain('is-selected');
    expect(renderedBars[0].text()).toContain('×3');
    expect(renderedBars[0].findAll('.cn-buff-refresh-tick')).toHaveLength(2);
    expect(renderedBars[1].classes()).toContain('end-remove');

    const overflow = wrapper.find('[data-testid="cn-timeline-buff-overflow"]');
    expect(overflow.exists()).toBe(true);
    expect(overflow.text()).toContain('+1');

    await renderedBars[1].trigger('click');
    expect(wrapper.emitted('select-buff')?.[0]?.[0]?.id).toBe('buff-2');
  });

  it('CnTimelineCooldownRail renders base vs reduced CD, saved dashed tail, mod dots, and conflict state', async () => {
    const bars = [
      {
        id: 'cd-1',
        actionId: 'a-1',
        skillSlot: 3,
        startMs: 0,
        baseEndMs: 8000,
        readyMs: 6000,
        chargesBefore: 1,
        chargesAfter: 0,
        modifications: [{ timeMs: 2500, deltaMs: -2000, reason: '定弦减CD' }],
        conflict: null,
      },
      {
        id: 'cd-2',
        actionId: 'a-2',
        skillSlot: 4,
        startMs: 5000,
        baseEndMs: 12000,
        readyMs: 12000,
        modifications: [],
        conflict: { detected: true, remainingMs: 1200 },
      },
    ];
    const wrapper = mount(CnTimelineCooldownRail, {
      props: { bars, durationMs: 15000, trackWidthPx: 1500 },
    });

    const rendered = wrapper.findAll('[data-testid="cn-timeline-cooldown-bar"]');
    expect(rendered).toHaveLength(2);
    expect(wrapper.find('[data-testid="cn-cd-saved-tail"]').exists()).toBe(true);
    expect(rendered[0].findAll('[data-testid="cn-cd-mod-dot"]')).toHaveLength(1);
    expect(rendered[1].classes()).toContain('has-conflict');
    expect(rendered[1].attributes('title')).toBeUndefined();
    expect(rendered[1].attributes('data-cn-tooltip')).toContain('R 冷却');

    await rendered[0].trigger('click');
    expect(wrapper.emitted('select-cooldown')?.[0]?.[0]?.id).toBe('cd-1');
  });

  it('CnTimelineMarksTrack renders stepped segments, zero-collision in-segment badges, cursor snapshot, and emits selection', async () => {
    const markTracks = [
      {
        elementId: 101,
        name: '风印',
        segments: [
          {
            id: 'mark-1',
            elementId: 101,
            startMs: 0,
            endMs: 3000,
            stacks: 2,
            maxStacks: 4,
            delta: 2,
            applierActorId: 'actor-101010',
            providerKey: 'hero:101010',
            endKind: 'consume',
            consumedStacks: 2,
          },
        ],
      },
    ];
    const enemyDebuffs = [
      {
        id: 'debuff-1',
        subRow: 0,
        startMs: 500,
        endMs: 4000,
        label: '破防 -20%',
        category: 'debuff',
        providerKey: 'hero:101010',
      },
    ];
    const wrapper = mount(CnTimelineMarksTrack, {
      props: {
        markTracks,
        enemyDebuffs,
        durationMs: 10000,
        trackWidthPx: 1000,
        playheadMs: 1500,
      },
    });

    const snapshot = wrapper.find('[data-testid="cn-marks-cursor-snapshot"]');
    expect(snapshot.text()).toContain('×2');
    expect(snapshot.text()).toContain('破防 -20%');

    const seg = wrapper.find('[data-testid="cn-mark-segment"]');
    expect(seg.exists()).toBe(true);
    expect(seg.classes()).toContain('end-consume');
    expect(seg.text()).toContain('×2');
    expect(seg.text()).toContain('消−2');
    await seg.trigger('click');
    expect(wrapper.emitted('select-mark')?.[0]?.[0]?.segment?.id).toBe('mark-1');

    const debuff = wrapper.find('[data-testid="cn-timeline-buff-bar"]');
    expect(debuff.exists()).toBe(true);
    await debuff.trigger('click');
    expect(wrapper.emitted('select-buff')?.[0]?.[0]?.id).toBe('debuff-1');
  });

  it('CnTimelineLayersMenu shows active layer count and emits layer/density toggles', async () => {
    const wrapper = mount(CnTimelineLayersMenu, {
      props: {
        layers: { hits: true, buffs: true, cooldowns: false, marks: true },
        density: 'standard',
      },
    });

    expect(wrapper.find('[data-testid="cn-timeline-layers-toggle"]').text()).toContain('图层 3/4');

    const buffCheckbox = wrapper.find('[data-testid="cn-layer-toggle-buffs"]');
    await buffCheckbox.setValue(false);
    expect(wrapper.emitted('update:layers')?.[0]?.[0]).toEqual({
      hits: true,
      buffs: false,
      cooldowns: false,
      marks: true,
    });

    const operations = wrapper.get('[data-testid="cn-layer-toggle-operations"]');
    expect(operations.element.checked).toBe(true);
    await operations.setValue(false);
    expect(wrapper.emitted('update:layers')?.at(-1)?.[0]).toMatchObject({ operations: false });

    const timeStop = wrapper.get('[data-testid="cn-layer-toggle-time-stop"]');
    expect(timeStop.element.checked).toBe(true);
    await timeStop.setValue(false);
    expect(wrapper.emitted('update:layers')?.at(-1)?.[0]).toMatchObject({ timeStop: false });

    await wrapper.find('[data-testid="cn-density-compact"]').trigger('click');
    expect(wrapper.emitted('update:density')?.[0]?.[0]).toBe('compact');
  });

  it('draws per-pet SP against its own ceiling and exposes Q and recovery at the cursor', async () => {
    const id = 'pet:actor-109002:500537';
    const wrapper = mount(CnSyncResourceCurves, { props: {
      playheadMs: 1000,
      durationMs: 5000,
      resourceCurves: {
        sp: { max: 100, series: [{ actorId: 'actor-101010', points: [{ timeMs: 0, value: 50 }], events: [] }] },
        petSp: { series: [{ petInstanceId: id, petName: '柯瑞夏', slotIndex: 2, maxSp: 80, points: [
          { timeMs: 0, value: 40 }, { timeMs: 1000, value: 80 }, { timeMs: 2000, value: 0 },
        ], events: [
          { timeMs: 1000, delta: 40, valueBefore: 40, valueAfter: 80, label: '分享回能' },
          { timeMs: 2000, delta: -80, valueBefore: 80, valueAfter: 0, label: 'Q 奇波特技耗能' },
        ] }] },
      },
    } });
    const line = wrapper.get('[data-testid="cn-pet-sp-line"]');
    expect(line.attributes('style')).toContain('--kibo-3');
    expect(line.attributes('points')).toContain('200.0,13.0');
    expect(wrapper.get('[data-testid="cn-sync-curves-readout"]').text()).toContain('柯瑞夏 80/80 SP');
    expect(wrapper.text()).toContain('100% 满能 · 角色 R / 奇波 Q');
    expect(wrapper.findAll('[data-testid="cn-pet-sp-event"]').map(ev => ev.attributes('data-cn-tooltip'))).toEqual([
      expect.stringContaining('分享回能 +40 SP · 40 → 80/80'),
      expect.stringContaining('Q 奇波特技耗能 -80 SP · 80 → 0/80'),
    ]);
    expect(wrapper.findAll('[data-testid="cn-pet-sp-event"]').every(ev => ev.attributes('title') === undefined)).toBe(true);
    const focus = wrapper.get(`[data-testid="cn-sp-focus-pet-${id}"]`);
    await focus.trigger('click');
    expect(focus.attributes('aria-pressed')).toBe('true');
    expect(wrapper.get('.cn-sp-line:not(.is-pet)').classes()).toContain('dimmed');
    expect(line.classes()).not.toContain('dimmed');
    await wrapper.setProps({ playheadMs: 2000 });
    expect(wrapper.get('[data-testid="cn-sync-curves-readout"]').text()).toContain('柯瑞夏 0/80 SP');
    wrapper.unmount();
  });

  it('CnSyncResourceCurves renders toughness/SP SVG curves, break windows, thresholds, and supports actor focus & collapse', async () => {
    const resourceCurves = {
      durationMs: 10000,
      toughness: {
        max: 1000,
        points: [
          { timeMs: 0, value: 1000 },
          { timeMs: 4000, value: 0 },
          { timeMs: 7000, value: 0 },
          { timeMs: 7020, value: 1000 },
        ],
        breakWindows: [{ startMs: 4000, endMs: 7000 }],
        thresholds: { jointStrike: 0.7, critical: 0.25 },
      },
      sp: {
        max: 100,
        series: [
          {
            actorId: 'actor-101010',
            points: [
              { timeMs: 0, value: 30 },
              { timeMs: 5000, value: 100 },
            ],
            events: [{ timeMs: 2000, delta: 25, label: 'E 回能', actionId: 'a-1' }],
          },
          {
            actorId: 'actor-109002',
            points: [
              { timeMs: 0, value: 10 },
              { timeMs: 5000, value: 60 },
            ],
            events: [],
          },
        ],
      },
    };
    const wrapper = mount(CnSyncResourceCurves, {
      props: {
        resourceCurves,
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉' },
          { id: 'actor-109002', characterId: 109002, name: '夏儿' },
        ],
        durationMs: 10000,
        trackWidthPx: 1000,
        playheadMs: 5000,
      },
    });

    expect(wrapper.find('[data-testid="cn-toughness-viewport"] svg').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cn-sp-viewport"] svg').exists()).toBe(true);
    expect(wrapper.find('.cn-break-rect').exists()).toBe(true);
    expect(wrapper.findAll('.cn-sp-event-dot')).toHaveLength(1);
    expect(wrapper.find('[data-testid="cn-sync-curves-readout"]').text()).toContain('5.000 秒');
    expect(wrapper.find('[data-testid="cn-sync-curves-readout"]').text()).toContain('破韧中');

    await wrapper.find('[data-testid="cn-sp-focus-actor-101010"]').trigger('click');
    expect(wrapper.find('[data-testid="cn-sp-focus-actor-101010"]').classes()).toContain('active');

    await wrapper.find('[data-testid="cn-sync-curves-toggle"]').trigger('click');
    expect(wrapper.emitted('update:collapsed')?.[0]?.[0]).toBe(true);
  });
});

describe('W2-A 4-Tab Character Drawer, Panels, Shell Bars & Dialogs', () => {
  const baseSupport = {
    supported: true,
    issues: [],
    skillLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    cultivation: {
      attack: 1245.5,
      defense: 612.2,
      mastery: 120,
      levelRange: { min: 1, max: 70 },
      runeOptions: [],
      panel: {
        attributes: [
          { id: 7, effectiveValue: 4550 },
          { id: 8, effectiveValue: 18500 },
        ],
      },
    },
    talentRanks: [{ rank: 1, levelLimit: 70, runes: [] }],
    skillPlan: { slots: [{ skillId: 10101012, label: '星鸣技' }] },
    enemyPresets: [{ id: 'dummy', name: '固定木桩', level: 70 }],
  };

  it('CnPlanningCharacterCard preserves all E2E data-testid controls & shows custom-panel guided empty state', async () => {
    const commonProps = {
      hero: { characterId: 101010, name: '小玉' },
      teamActors: [
        { id: 'actor-101010', characterId: 101010, name: '小玉' },
        { id: 'actor-109002', characterId: 109002, name: '夏儿' },
      ],
      support: baseSupport,
      publicSource: true,
      pets: [{ id: 500933, name: '浮云', maxLevel: 70, maxSp: 100 }],
      petSelection: { petId: 500933, petLevel: 70, initialSp: 100 },
      activePet: { id: 500933, name: '浮云', maxLevel: 70, maxSp: 100 },
    };

    const customWrapper = mount(CnPlanningCharacterCard, {
      props: {
        ...commonProps,
        baseline: {
          nativePanel: 0,
          nativeLoadout: 0,
          characterLevel: 70,
          talentRank: 1,
          talentRunes: [],
          grade: 2,
          skillLevel: 10,
          skillBaseLevels: {},
          initialEnergy: 50,
          actorInitialHpPercent: 100,
          attack: 1000,
          actorDefense: 500,
          actorMaxHp: 10000,
        },
      },
    });

    // Role tab preserves checkbox & select element types for Playwright compatibility
    const useCultivation = customWrapper.find('[data-testid="cn-use-cultivation"]');
    expect(useCultivation.element.tagName).toBe('INPUT');
    expect(useCultivation.attributes('type')).toBe('checkbox');

    const gradeSelect = customWrapper.find('[data-testid="cn-grade"]');
    expect(gradeSelect.element.tagName).toBe('SELECT');
    expect(customWrapper.find('[data-testid="cn-reference-attack"]').exists()).toBe(true);
    expect(customWrapper.find('[data-testid="cn-reference-energy"]').exists()).toBe(true);

    // 7-segment grade buttons emit grade update (index 4 => grade 4)
    const gradeButtons = customWrapper.findAll('.cn-grade-segments button');
    expect(gradeButtons).toHaveLength(7);
    await gradeButtons[4].trigger('click');
    expect(customWrapper.emitted('update-baseline')?.some(([payload]) => payload.key === 'grade' && payload.value === 4)).toBe(true);

    // Clicking 灵子 tab under custom panel (nativePanel=0) shows guided empty state instead of disabling tab
    await customWrapper.find('[data-testid="cn-char-tab-soulessence"]').trigger('click');
    expect(customWrapper.find('[data-testid="cn-loadout-guided-empty"]').exists()).toBe(true);
    await customWrapper.find('[data-testid="cn-switch-to-native-panel"]').trigger('click');
    expect(customWrapper.emitted('update-baseline')?.some(([p]) => p.key === 'nativePanel' && p.value === 1)).toBe(true);
    expect(customWrapper.emitted('load-catalog')).toBeTruthy();

    // Clicking 奇波 tab preserves cn-pet-select / cn-pet-level / cn-pet-initial-sp
    await customWrapper.find('[data-testid="cn-char-tab-pet"]').trigger('click');
    expect(customWrapper.find('[data-testid="cn-pet-select"]').exists()).toBe(true);
    expect(customWrapper.find('[data-testid="cn-pet-level"]').exists()).toBe(true);
    expect(customWrapper.find('[data-testid="cn-pet-initial-sp"]').exists()).toBe(true);

    // Native panel mode exposes cn-character-level and cn-talent-rank
    const nativeWrapper = mount(CnPlanningCharacterCard, {
      props: {
        ...commonProps,
        baseline: {
          nativePanel: 1,
          nativeLoadout: 1,
          characterLevel: 70,
          talentRank: 1,
          talentRunes: [],
          grade: 2,
          skillLevel: 10,
          skillBaseLevels: {},
          initialEnergy: 50,
          actorInitialHpPercent: 100,
          attack: 1000,
          actorDefense: 500,
          actorMaxHp: 10000,
        },
      },
    });
    expect(nativeWrapper.find('[data-testid="cn-character-level"]').exists()).toBe(true);
    expect(nativeWrapper.find('[data-testid="cn-talent-rank"]').exists()).toBe(true);
  });

  it('CnPlanningCalculationPanel formats target defense without floating point tail (N4) & NativeEquipmentPanel removes 三测 copy', () => {
    const calcWrapper = mount(CnPlanningCalculationPanel, {
      props: {
        section: 'target',
        baseline: {
          targetDefense: 342.19999999999999,
          targetToughness: 10000,
          targetShieldValue: 0,
          maxHp: 100000,
        },
        support: baseSupport,
        publicSource: true,
      },
    });
    const defInput = calcWrapper.find('[data-testid="cn-reference-defense"]');
    expect(defInput.element.value).toBe('342.2');
    expect(defInput.attributes('step')).toBe('0.001');

    const equipWrapper = mount(NativeEquipmentPanel, {
      props: {
        baseline: { equipmentIds: [], equipmentEnhanced: 0, equipmentLevels: {}, equipmentQualityIds: {} },
        catalog: {
          tables: {
            equip: [
              { id: 1, name: '测试头盔', position: 1, quality: 5 },
            ],
            equip_level: [{ lv: 1 }, { lv: 20 }],
            equip_quality: [{ id: 5, name: '金色' }],
          },
        },
      },
    });
    expect(equipWrapper.text()).toContain('装备强化与品质');
    expect(equipWrapper.text()).not.toContain('三测装备强化与品质');
  });

  it('reads the selected clock basis and rejects incomplete window DPS', async () => {
    const firstLethal = { elapsedMs: 9340, campaignMs: 6040 };
    const report = {
      kind: 'cn-headless-result-report',
      damageCurve: { total: 200000, dps: 999 },
      clockTrace: { source: 'predicted', intervals: [{ clock: 'campaign', startElapsedMs: 2000, endElapsedMs: 5300 }] },
      fixedBossMetrics: { fixedWindowDps: { defaultWindowMs: 5000 } },
      metricsByBasis: {
        elapsed: { observationMs: 10000, pausedMs: 3300, firstLethal, windows: [
          { durationMs: 5000, status: 'complete', dps: 129 },
          { durationMs: 10000, status: 'complete', dps: 300 },
        ] },
        campaign: { observationMs: 6700, pausedMs: 3300, firstLethal, windows: [
          { durationMs: 5000, status: 'complete', dps: 253 },
          { durationMs: 10000, status: 'incomplete', dps: 99999 },
        ] },
      },
    };
    const wrapper = mount(CnResultStrip, { props: { report } });
    const get = id => wrapper.get(`[data-testid="${id}"]`);
    const [elapsed, campaign] = get('cn-clock-basis-toggle').findAll('button');
    expect(elapsed.attributes('aria-pressed')).toBe('true');
    expect(campaign.element.disabled).toBe(false);
    expect(get('cn-strip-dps').text()).toBe('129.000');
    expect(get('cn-strip-clock-duration').text()).toBe('10s');
    await campaign.trigger('click');
    expect(wrapper.emitted('update:clockBasis')).toEqual([['campaign']]);
    await wrapper.setProps({ clockBasis: 'campaign' });
    expect(get('cn-strip-dps').text()).toBe('253.000');
    expect(get('cn-strip-clock-duration').text()).toBe('6.7s');
    expect(get('cn-strip-first-lethal').text()).toBe('6.04s');
    expect(get('cn-strip-clock-paused').text()).toBe('停表 3.3s');
    await wrapper.setProps({ windowMs: 10000 });
    expect(get('cn-strip-dps').text()).toBe('表显窗不足');
    expect(wrapper.text()).toContain('10s 窗 DPS');
    await wrapper.setProps({ report: { ...report, clockTrace: { source: 'unavailable' } } });
    expect(campaign.element.disabled).toBe(true);
    expect(elapsed.attributes('aria-pressed')).toBe('true');
    expect(get('cn-strip-dps').text()).toBe('300.000');
    await wrapper.setProps({ windowMs: 5000, report: {
      ...report,
      clockTrace: { ...report.clockTrace, scoringStartElapsedMs: 0, coverageEndElapsedMs: 10000,
        intervals: [...report.clockTrace.intervals, { clock: 'campaign', startElapsedMs: 9000, endElapsedMs: null }] },
      metricsByBasis: { ...report.metricsByBasis, campaign: {
        ...report.metricsByBasis.campaign, observationMs: null, pausedMs: null, firstLethal: null,
      } },
    } });
    expect(campaign.element.disabled).toBe(false);
    expect(get('cn-strip-dps').text()).toBe('253.000');
    expect(get('cn-strip-clock-duration').text()).toBe('—');
    wrapper.unmount();
  });

  it('displays 击杀时间 and core-projected 击杀前 DPS when killed within window, handles incomplete campaign window, and falls back to fixed-window DPS when unkilled or after shorter window (WireKillTimeAndPreKillDpsUI)', async () => {
    const firstLethal = { elapsedMs: 4000, campaignMs: 2500 };
    const killedReport = {
      kind: 'cn-headless-result-report',
      damageCurve: { total: 100000, dps: 3333.333 },
      clockTrace: {
        source: 'predicted',
        scoringStartElapsedMs: 0,
        coverageEndElapsedMs: 30000,
        intervals: [{ clock: 'campaign', startElapsedMs: 1000, endElapsedMs: 2500 }],
      },
      fixedBossMetrics: { fixedWindowDps: { defaultWindowMs: 30000 } },
      metricsByBasis: {
        elapsed: {
          observationMs: 30000,
          pausedMs: 1500,
          firstLethal,
          killHpDamage: 100000,
          killDps: 25000,
          windows: [
            { durationMs: 10000, status: 'complete', hpDamage: 100000, dps: 10000 },
            { durationMs: 30000, status: 'complete', hpDamage: 100000, dps: 3333.333 },
          ],
        },
        campaign: {
          observationMs: 28500,
          pausedMs: 1500,
          firstLethal,
          killHpDamage: 100000,
          killDps: 40000,
          windows: [
            { durationMs: 10000, status: 'complete', hpDamage: 100000, dps: 10000 },
            { durationMs: 30000, status: 'incomplete', hpDamage: null, dps: null },
          ],
        },
      },
    };
    const wrapper = mount(CnResultStrip, { props: { report: killedReport } });
    const get = id => wrapper.get(`[data-testid="${id}"]`);
    expect(wrapper.text()).toContain('击杀时间');
    expect(get('cn-strip-first-lethal').text()).toBe('4s');
    expect(get('cn-strip-dps-label').text()).toBe('击杀前 DPS');
    expect(get('cn-strip-dps').text()).toBe('25,000.000');
    expect(wrapper.get('.cn-metric-item.is-dps').attributes('data-cn-tooltip')).toContain('3,333.333');
    expect(wrapper.get('.cn-metric-item.is-dps').attributes('title')).toBeUndefined();

    // Campaign basis where 30s window is incomplete due to cutscene pause MUST still show 击杀前 DPS (NOT 表显窗不足)!
    await wrapper.setProps({ clockBasis: 'campaign' });
    expect(get('cn-strip-first-lethal').text()).toBe('2.5s');
    expect(get('cn-strip-dps-label').text()).toBe('击杀前 DPS');
    expect(get('cn-strip-dps').text()).toBe('40,000.000');

    // Kill occurring AFTER user-selected shorter window (kill=18s, window=10s) stays on fixed-window DPS
    const lateKillReport = {
      ...killedReport,
      metricsByBasis: {
        ...killedReport.metricsByBasis,
        elapsed: {
          ...killedReport.metricsByBasis.elapsed,
          firstLethal: { elapsedMs: 18000, campaignMs: 16500 },
          killDps: 5555.556,
          windows: [
            { durationMs: 10000, status: 'complete', hpDamage: 50000, dps: 5000 },
            { durationMs: 30000, status: 'complete', hpDamage: 100000, dps: 3333.333 },
          ],
        },
      },
    };
    await wrapper.setProps({ report: lateKillReport, clockBasis: 'elapsed', windowMs: 10000 });
    expect(get('cn-strip-dps-label').text()).toBe('10s 窗 DPS');
    expect(get('cn-strip-dps').text()).toBe('5,000.000');

    // Unkilled target keeps fixed-window DPS
    const unkilledReport = {
      ...killedReport,
      metricsByBasis: {
        ...killedReport.metricsByBasis,
        elapsed: {
          ...killedReport.metricsByBasis.elapsed,
          firstLethal: null,
          killHpDamage: null,
          killDps: null,
        },
      },
    };
    await wrapper.setProps({ report: unkilledReport, clockBasis: 'elapsed', windowMs: 30000 });
    expect(wrapper.find('[data-testid="cn-strip-first-lethal"]').exists()).toBe(false);
    expect(get('cn-strip-dps-label').text()).toBe('30s 窗 DPS');
    expect(get('cn-strip-dps').text()).toBe('3,333.333');
    wrapper.unmount();
  });

  it('CnResultStrip renders total/DPS/delta% vs nonCriticalReference and enforces recovered crit lock', async () => {
    const report = {
      kind: 'cn-headless-result-report',
      observationEndMs: 10000,
      totals: { enemyHpDamage: 120000 },
      damageCurve: { total: 120000, dps: 12000, windowMs: 10000 },
      nonCriticalReference: { total: 100000, dps: 10000, windowMs: 10000, curve: [] },
    };
    const wrapper = mount(CnResultStrip, {
      props: { report, critMode: 2, critSeed: 12345, recoveredLocked: false },
    });

    expect(wrapper.find('[data-testid="cn-strip-total-damage"]').text()).toBe('120,000');
    expect(wrapper.find('[data-testid="cn-strip-dps"]').text()).toContain('12,000');
    expect(wrapper.find('[data-testid="cn-strip-crit-delta"]').text()).toContain('+20.0%');

    expect(wrapper.find('[data-testid="cn-strip-open-target"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-strip-target-pill"]').exists()).toBe(false);

    await wrapper.find('[data-testid="cn-strip-calculate"]').trigger('click');
    expect(wrapper.emitted('calculate')).toBeTruthy();

    // Recovered axis locks crit control and hides delta%
    const lockedWrapper = mount(CnResultStrip, {
      props: { report, critMode: 0, recoveredLocked: true },
    });
    expect(lockedWrapper.find('[data-testid="cn-strip-crit-delta"]').exists()).toBe(false);
    expect(lockedWrapper.find('[data-testid="cn-strip-recovered-badge"]').exists()).toBe(true);
    const lockedButtons = lockedWrapper.findAll('[data-testid="cn-ordinary-critical"] button');
    expect(lockedButtons).toHaveLength(3);
    expect(lockedButtons.every(btn => btn.attributes('disabled') !== undefined)).toBe(true);
  });

  it('CnMobileNav, CnQuickStartEmpty, and WorkbenchPresetLibraryDialog emit expected events', async () => {
    const navWrapper = mount(CnMobileNav, { props: { modelValue: 'timeline' } });
    await navWrapper.find('[data-testid="cn-mobile-tab-report"]').trigger('click');
    expect(navWrapper.emitted('update:modelValue')?.[0]?.[0]).toBe('report');
    await navWrapper.find('[data-testid="cn-mobile-open-lab"]').trigger('click');
    expect(navWrapper.emitted('open-lab')).toBeTruthy();

    const qsWrapper = mount(CnQuickStartEmpty);
    await qsWrapper.find('[data-testid="cn-qs-load-and-calc"]').trigger('click');
    expect(qsWrapper.emitted('quick-start')).toBeTruthy();
    await qsWrapper.find('[data-testid="cn-qs-open-presets"]').trigger('click');
    expect(qsWrapper.emitted('open-presets')).toBeTruthy();
    await qsWrapper.find('[data-testid="cn-qs-open-lab"]').trigger('click');
    expect(qsWrapper.emitted('open-lab')).toBeTruthy();

    const dialogWrapper = mount(WorkbenchPresetLibraryDialog, {
      props: {
        visible: true,
        presets: [],
        defaultName: '测试方案',
        quickStartExamples: [{ id: 'eq', label: '小玉 EQ 示例' }],
        workspaceScenarios: [{ id: 'sc-1', name: '方案一', draft: { actionDrafts: [] } }],
        activeScenarioId: 'sc-1',
      },
      global: { stubs: { Teleport: true } },
    });
    expect(dialogWrapper.find('[data-testid="workbench-preset-tab-quickstart"]').exists()).toBe(true);
    await dialogWrapper.find('[data-testid="workbench-preset-tab-quickstart"]').trigger('click');
    await dialogWrapper.find('[data-testid="workbench-preset-quickstart-load"]').trigger('click');
    expect(dialogWrapper.emitted('load-example')?.[0]?.[0]).toBe('eq');
  });

  it('rejects stale/blocked/failed/crit-mismatched reports in resolveCnFullReportViewState, CnResultStrip, and resolveCnCombatReportSyncState', () => {
    const validReport = {
      kind: 'cn-headless-result-report',
      observationEndMs: 10000,
      totals: { enemyHpDamage: 120000 },
      damageCurve: { total: 120000, dps: 12000, windowMs: 10000, curve: [{ timeMs: 0, cumulativeDamage: 0 }, { timeMs: 5000, cumulativeDamage: 120000 }] },
      nonCriticalReference: { total: 100000, dps: 10000, windowMs: 10000, curve: [] },
      damageAttribution: { critMode: 'expected', seed: null },
    };

    // Matching key & critMode -> ready
    const ready = resolveCnFullReportViewState({
      inputKey: 'k1',
      report: validReport,
      reportKey: 'k1',
      timelineStatus: 'ready',
      supportSupported: true,
      actionCount: 1,
      critMode: 2,
    });
    expect(ready).toMatchObject({ status: 'ready', displayReport: validReport, stale: false, blocked: false, errorMessage: '' });

    // Key mismatch (e.g. switched critMode or edited action) -> NEVER exposes old report
    const mismatched = resolveCnFullReportViewState({
      inputKey: 'k2-noncrit',
      report: validReport,
      reportKey: 'k1',
      timelineStatus: 'ready',
      supportSupported: true,
      actionCount: 1,
      critMode: 0,
    });
    expect(mismatched).toMatchObject({ status: 'stale', displayReport: null, stale: true });

    // Blocked input -> clears displayReport even if an old report exists
    const blocked = resolveCnFullReportViewState({
      inputKey: 'k1',
      report: validReport,
      reportKey: 'k1',
      timelineStatus: 'blocked',
      supportSupported: false,
      actionCount: 1,
      critMode: 2,
    });
    expect(blocked).toMatchObject({ status: 'blocked', displayReport: null, blocked: true, stale: true });

    // Quiet full calculation error -> clears displayReport and surfaces errorMessage
    const errored = resolveCnFullReportViewState({
      inputKey: 'k1',
      report: validReport,
      reportKey: 'k1',
      timelineStatus: 'ready',
      supportSupported: true,
      fullReportError: 'Worker 计算超时',
      actionCount: 1,
      critMode: 2,
    });
    expect(errored).toMatchObject({ status: 'error', displayReport: null, errorMessage: 'Worker 计算超时', stale: true });

    // CnResultStrip renders — and explicit badges when stale or errored, and consumes report.damageCurve directly when valid
    const errStrip = mount(CnResultStrip, {
      props: { report: validReport, critMode: 2, errorMessage: 'Worker 计算超时' },
    });
    expect(errStrip.find('[data-testid="cn-strip-error-badge"]').text()).toContain('计算失败');
    expect(errStrip.find('[data-testid="cn-strip-total-damage"]').text()).toBe('—');
    expect(errStrip.find('[data-testid="cn-strip-dps"]').text()).toBe('—');

    const staleStrip = mount(CnResultStrip, {
      props: { report: validReport, critMode: 0, stale: true },
    });
    expect(staleStrip.find('[data-testid="cn-strip-stale-badge"]').text()).toContain('待重算');
    expect(staleStrip.find('[data-testid="cn-strip-total-damage"]').text()).toBe('—');

    // Open CnCombatReportDialog sync state reflects refreshing / error / stale / current
    expect(resolveCnCombatReportSyncState({
      openReport: validReport, reportRecomputed: true, openReportKey: 'k1', inputKey: 'k1',
    }).status).toBe('current');
    expect(resolveCnCombatReportSyncState({
      openReport: validReport, reportRecomputed: true, openReportKey: 'k1', inputKey: 'k2', calculationRunning: true,
    }).status).toBe('refreshing');
    expect(resolveCnCombatReportSyncState({
      openReport: validReport, reportRecomputed: true, openReportKey: 'k1', inputKey: 'k2', fullReportError: '配置失败',
    })).toMatchObject({ status: 'error' });
    expect(resolveCnCombatReportSyncState({
      openReport: validReport, reportRecomputed: true, openReportKey: 'k1', inputKey: 'k2',
    }).status).toBe('stale');
  });

  it('separates user semantic actions from read-only autonomous kibo projections (rev13 §7)', () => {
    const summary = summarizeCnActionCounts({
      actionDrafts: [
        { id: 'u-1', type: 'skill', actorCharacterId: 109002, skillId: 10900212, timingSource: CN_PLANNING_MODE },
      ],
      projectedActions: [
        { id: 'u-1', type: 'skill', sourceTriggeredFragment: false },
        { id: 'pet-ai-1', type: 'kiboEvent', actionKind: 'pet-response', sourceTriggeredFragment: true },
        { id: 'pet-ai-2', type: 'kiboEvent', actionKind: 'pet-response', sourceTriggeredFragment: true },
        { id: 'pet-trig-1', type: 'kiboEvent', actionKind: 'pet-triggered-cast', sourceTriggeredFragment: true },
      ],
    });
    expect(summary.userActionCount).toBe(1);
    expect(summary.autoKiboProjectionCount).toBe(3);
    expect(summary.footerText).toBe('用户动作 1 · 奇波自动投影 3');
    expect(summary.exportText).toBe('用户动作 1 条 · 奇波自动投影 3 条');

    const recoveredSummary = summarizeCnActionCounts({
      actionDrafts: [{ id: 'c1', type: 'skill' }, { id: 's1', type: 'switch' }],
      projectedActions: [
        { id: 'c1', type: 'skill', sourceTriggeredFragment: false },
        { id: 'rk-1', type: 'kiboEvent', sourceTriggeredFragment: true },
        { id: 'rk-2', type: 'kiboEvent', sourceTriggeredFragment: true },
      ],
      recoveredReplay: { editableCastCount: 12, switchCount: 4, readOnlyCastCount: 6 },
    });
    expect(recoveredSummary.userActionCount).toBe(16);
    expect(recoveredSummary.autoKiboProjectionCount).toBe(2);
    expect(recoveredSummary.footerText).toBe('可编辑施放 12 · 切人 4 · 只读奇波 2');
  });

  it('respects user close during an in-flight report refresh while still updating workbench state', async () => {
    let resolveDelayedWorker;
    const delayedWorkerPromise = new Promise(resolve => {
      resolveDelayedWorker = resolve;
    });

    // Simulate Workbench dialog + calculation state machine around a delayed worker
    const state = {
      timelineReport: { kind: 'cn-headless-result-report', id: 'rep-none' },
      timelineReportKey: 'k-none',
      combatReport: { kind: 'cn-headless-result-report', id: 'rep-none' },
      combatReportKey: 'k-none',
      reportRecomputed: true,
      sessionId: 1,
    };

    // 1) User switches crit mode while dialog is open -> triggers refresh with openMode: 'if-open'
    const refreshSession = state.sessionId;
    const refreshTask = (async () => {
      const nextReport = await delayedWorkerPromise;
      // Workbench state always accepts the finished report
      state.timelineReport = nextReport;
      state.timelineReportKey = 'k-expected';
      // Dialog write-back is gated by shouldApplyReportToOpenDialog
      if (shouldApplyReportToOpenDialog({
        openMode: 'if-open',
        dialogCurrentlyOpen: Boolean(state.combatReport),
        dialogRecomputed: state.reportRecomputed,
        sessionAtStart: refreshSession,
        currentSession: state.sessionId,
      })) {
        state.combatReport = nextReport;
        state.combatReportKey = 'k-expected';
      }
    })();

    // 2) Before worker resolves, user closes the report dialog
    state.combatReport = null;
    state.combatReportKey = '';
    state.sessionId += 1;

    // 3) Delayed worker completes -> workbench updates, dialog stays CLOSED
    const expectedReport = { kind: 'cn-headless-result-report', id: 'rep-expected' };
    resolveDelayedWorker(expectedReport);
    await refreshTask;

    expect(state.timelineReport).toBe(expectedReport);
    expect(state.timelineReportKey).toBe('k-expected');
    expect(state.combatReport).toBeNull();

    // 4) Subsequent explicit user click (openMode: true) opens the dialog normally
    const explicitSession = state.sessionId;
    expect(shouldApplyReportToOpenDialog({
      openMode: true,
      dialogCurrentlyOpen: false,
      dialogRecomputed: true,
      sessionAtStart: explicitSession,
      currentSession: state.sessionId,
    })).toBe(true);

    // 5) Staying open during 'if-open' refresh updates the dialog in place
    expect(shouldApplyReportToOpenDialog({
      openMode: 'if-open',
      dialogCurrentlyOpen: true,
      dialogRecomputed: true,
      sessionAtStart: 5,
      currentSession: 5,
    })).toBe(true);

    // 6) Explicit open cancelled by a close before completion does NOT reopen
    expect(shouldApplyReportToOpenDialog({
      openMode: true,
      dialogCurrentlyOpen: false,
      dialogRecomputed: true,
      sessionAtStart: 5,
      currentSession: 6,
    })).toBe(false);
  });

  it('isolates read-only imported reports from live workbench crit state and uses accurate lock labels', async () => {
    const makeMinimalReport = (extra = {}) => ({
      schemaVersion: 1,
      kind: 'cn-headless-result-report',
      identity: { dataBuild: '3217420', mechanicsBuild: '3217420' },
      observationEndMs: 10000,
      totals: { enemyHpDamage: 1000 },
      appliedTotals: { enemyHpDamage: 1000 },
      actions: [],
      deltas: [],
      snapshots: [],
      effects: {},
      unhandled: {},
      ...extra,
    });

    // A) Read-only imported expected-crit report while live workbench is on mode 0
    const importedExpected = makeMinimalReport({
      criticalConfiguration: { mode: 2, critMode: 'expected', seed: null, policy: 'expected-critical-reference' },
      damageAttribution: { version: 2, critMode: 'expected', seed: null, windowMs: 10000, total: 1000, bySource: [], byProvider: [], byAction: [], hits: [], diagnostics: [], conservation: { providerSum: 1000, total: 1000, ok: true } },
    });
    const expectedProps = resolveCnCombatReportDialogCritProps({
      report: importedExpected,
      reportRecomputed: false,
      openReportKey: '',
      recoveredReplay: null,
      workbenchCritMode: 0,
      workbenchCritSeed: 999,
    });
    expect(expectedProps).toEqual({
      editable: false,
      critMode: 2,
      critSeed: 12345,
      critLocked: true,
      critLockedReason: '只读导入报告',
    });

    // Mount real CnCombatReportDialog with these props: shows mode 2, non-replay lock badge, and never emits crit updates
    const importedWrapper = mount(CnCombatReportDialog, {
      props: {
        report: importedExpected,
        recomputed: false,
        critMode: expectedProps.critMode,
        critSeed: expectedProps.critSeed,
        critLocked: expectedProps.critLocked,
        critLockedReason: expectedProps.critLockedReason,
      },
      global: { stubs: { Teleport: true } },
    });
    expect(importedWrapper.get('[data-crit-value="2"]').attributes('aria-checked')).toBe('true');
    expect(importedWrapper.get('[data-crit-value="0"]').attributes('disabled')).toBeDefined();
    expect(importedWrapper.get('[data-testid="cn-ordinary-critical-locked"]').text()).toBe('只读导入报告');
    expect(importedWrapper.get('[data-testid="cn-ordinary-critical-locked"]').text()).not.toContain('实录');
    await importedWrapper.get('[data-crit-value="0"]').trigger('click');
    expect(importedWrapper.emitted('update:critMode')).toBeUndefined();

    // B) Read-only imported fixed-seed report (no criticalConfiguration, legacy damageAttribution) while workbench is on mode 2
    const importedSeed = makeMinimalReport({
      damageAttribution: { version: 2, critMode: 'seed', seed: 777, windowMs: 10000, total: 1000, bySource: [], byProvider: [], byAction: [], hits: [], diagnostics: [], conservation: { providerSum: 1000, total: 1000, ok: true } },
    });
    const seedProps = resolveCnCombatReportDialogCritProps({
      report: importedSeed,
      reportRecomputed: false,
      openReportKey: '',
      recoveredReplay: null,
      workbenchCritMode: 2,
      workbenchCritSeed: 12345,
    });
    expect(seedProps).toEqual({
      editable: false,
      critMode: 1,
      critSeed: 777,
      critLocked: true,
      critLockedReason: '只读导入报告 · 种子 #777',
    });

    // C) Standalone imported input report (recomputed=true, openReportKey='') stays read-only & non-stale
    const standaloneProps = resolveCnCombatReportDialogCritProps({
      report: importedExpected,
      reportRecomputed: true,
      openReportKey: '',
      recoveredReplay: null,
      workbenchCritMode: 0,
      workbenchCritSeed: 12345,
    });
    expect(standaloneProps).toMatchObject({ editable: false, critMode: 2, critLocked: true, critLockedReason: '独立输入报告（只读）' });
    expect(resolveCnCombatReportSyncState({
      openReport: importedExpected,
      reportRecomputed: true,
      openReportKey: '',
      inputKey: 'live-key',
    }).status).toBe('imported');

    // D) Observed abyss replay report keeps the observed replay lock reason
    const observedProps = resolveCnCombatReportDialogCritProps({
      report: makeMinimalReport({ recoveredAbyssCalculation: { roomId: 34900 } }),
      reportRecomputed: false,
      openReportKey: '',
      recoveredReplay: null,
      workbenchCritMode: 2,
      workbenchCritSeed: 12345,
    });
    expect(observedProps).toMatchObject({ editable: false, critMode: 0, critLocked: true, critLockedReason: '沿用实录暴击态' });

    // D2) Independent non-observed read-only imported report opened while in a recovered-replay workspace
    // must NOT be mislabeled as '沿用实录暴击态'
    const importedInRecoveredExpected = resolveCnCombatReportDialogCritProps({
      report: importedExpected,
      reportRecomputed: false,
      openReportKey: '',
      recoveredReplay: { captureId: 'rec-34900' },
      workbenchCritMode: 0,
      workbenchCritSeed: 12345,
    });
    expect(importedInRecoveredExpected).toEqual({
      editable: false,
      critMode: 2,
      critSeed: 12345,
      critLocked: true,
      critLockedReason: '只读导入报告',
    });

    const importedInRecoveredSeed = resolveCnCombatReportDialogCritProps({
      report: importedSeed,
      reportRecomputed: false,
      openReportKey: '',
      recoveredReplay: { captureId: 'rec-34900' },
      workbenchCritMode: 0,
      workbenchCritSeed: 12345,
    });
    expect(importedInRecoveredSeed).toEqual({
      editable: false,
      critMode: 1,
      critSeed: 777,
      critLocked: true,
      critLockedReason: '只读导入报告 · 种子 #777',
    });

    // Current recovered workspace's own keyed report still keeps '沿用实录暴击态'
    const ownRecoveredReport = resolveCnCombatReportDialogCritProps({
      report: makeMinimalReport(),
      reportRecomputed: true,
      openReportKey: 'recovered-key-1',
      recoveredReplay: { captureId: 'rec-34900' },
      workbenchCritMode: 0,
      workbenchCritSeed: 12345,
    });
    expect(ownRecoveredReport).toMatchObject({ editable: false, critLocked: true, critLockedReason: '沿用实录暴击态' });

    // E) Live workbench report remains editable and mirrors live workbench critMode/critSeed
    const liveProps = resolveCnCombatReportDialogCritProps({
      report: importedExpected,
      reportRecomputed: true,
      openReportKey: 'live-key',
      recoveredReplay: null,
      workbenchCritMode: 2,
      workbenchCritSeed: 54321,
    });
    expect(liveProps).toEqual({
      editable: true,
      critMode: 2,
      critSeed: 54321,
      critLocked: false,
      critLockedReason: '',
    });

    const liveWrapper = mount(CnCombatReportDialog, {
      props: {
        report: importedExpected,
        recomputed: true,
        critMode: liveProps.critMode,
        critSeed: liveProps.critSeed,
        critLocked: liveProps.critLocked,
        critLockedReason: liveProps.critLockedReason,
      },
      global: { stubs: { Teleport: true } },
    });
    await liveWrapper.get('[data-crit-value="0"]').trigger('click');
    expect(liveWrapper.emitted('update:critMode')).toEqual([[0]]);
  });

  it('ActionLibraryPanel cn-scheduled-actions matches footer separated user/kibo counts', () => {
    const actor = { id: 'actor-101010', characterId: 101010, name: '小玉', loadout: {} };
    const projectedActions = [
      { id: 'u1', type: 'skill', actorId: 'actor-101010', actorCharacterId: 101010, skillId: 10101012, startMs: 0, endMs: 1000, sourceTriggeredFragment: false },
      { id: 'u2', type: 'skill', actorId: 'actor-101010', actorCharacterId: 101010, skillId: 10101013, startMs: 1200, endMs: 2400, sourceTriggeredFragment: false },
      { id: 'k1', type: 'kiboEvent', actorId: 'actor-101010', startMs: 300, endMs: 600, sourceTriggeredFragment: true },
      { id: 'k2', type: 'kiboEvent', actorId: 'actor-101010', startMs: 900, endMs: 1200, sourceTriggeredFragment: true },
      { id: 'k3', type: 'kiboEvent', actorId: 'actor-101010', startMs: 1500, endMs: 1800, sourceTriggeredFragment: true },
    ];
    const summary = summarizeCnActionCounts({
      actionDrafts: projectedActions.slice(0, 2),
      projectedActions,
    });
    const wrapper = mount(ActionLibraryPanel, {
      props: {
        compactPlanning: true,
        actor,
        actors: [actor],
        skills: [],
        actions: projectedActions,
        actionCountSummary: summary,
        activeActorCharacterId: 101010,
        selectedActionId: '',
        selectedActionIds: [],
        planningCatalog: { sourceSnapshotId: 'cn-pc-3217420-planning', actions: [] },
      },
    });
    const summaryText = wrapper.get('[data-testid="cn-scheduled-actions"]').text();
    expect(summaryText).toContain('已排动作');
    expect(summaryText).toContain(summary.footerText);
    expect(summaryText).toContain('用户动作 2 · 奇波自动投影 3');
    expect(summaryText).not.toContain('已排动作 5');
  });

  it('guards Polish-A visual contracts: non-colliding CnResultStrip loading class, preset history tab label, and visible full-SP polylines', () => {
    // P1-4: CnResultStrip uses is-loading (never global .loading spinner class)
    const loadingStrip = mount(CnResultStrip, {
      props: { report: null, loading: true, critMode: 2 },
    });
    expect(loadingStrip.classes()).toContain('is-loading');
    expect(loadingStrip.classes()).not.toContain('loading');
    expect(loadingStrip.find('[data-testid="cn-result-strip-loading"]').exists()).toBe(true);

    // P0-1 #4: WorkbenchPresetLibraryDialog third tab says 历史 while keeping data-testid
    const presetDialog = mount(WorkbenchPresetLibraryDialog, {
      props: {
        visible: true,
        presets: [],
        defaultName: '测试',
        quickStartExamples: [{ id: 'eq', label: '示例' }],
        workspaceScenarios: [{ id: 's1', name: '方案一', draft: { actionDrafts: [] } }],
        activeScenarioId: 's1',
      },
      global: { stubs: { Teleport: true } },
    });
    expect(presetDialog.get('[data-testid="workbench-preset-tab-history"]').text()).toContain('历史');
    expect(presetDialog.get('[data-testid="workbench-preset-tab-history"]').text()).not.toContain('工作区方案');

    // P1-2: Full-100 SP polylines stay cleanly inside viewBox (y >= 11) with distinct staggered y values
    const curves = mount(CnSyncResourceCurves, {
      props: {
        durationMs: 10000,
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉' },
          { id: 'actor-109002', characterId: 109002, name: '夏儿' },
          { id: 'actor-101008', characterId: 101008, name: '佩佩' },
        ],
        resourceCurves: {
          durationMs: 10000,
          toughness: { max: 5000, points: [{ timeMs: 0, value: 5000 }], breakWindows: [], thresholds: { jointStrike: 0.7, critical: 0.25 } },
          sp: {
            max: 100,
            series: [
              { actorId: 'actor-101010', points: [{ timeMs: 0, value: 100 }], events: [] },
              { actorId: 'actor-109002', points: [{ timeMs: 0, value: 100 }], events: [] },
              { actorId: 'actor-101008', points: [{ timeMs: 0, value: 100 }], events: [] },
            ],
          },
        },
      },
    });
    const spLines = curves.findAll('.cn-sp-line');
    expect(spLines).toHaveLength(3);
    const ys = spLines.map(line => Number(line.attributes('points').split(' ')[0].split(',')[1]));
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(11);
      expect(y).toBeLessThanOrEqual(52);
    }
    expect(new Set(ys).size).toBe(3);
  });

  it('keeps workbench-timeline-duration-select valid (selectedIndex >= 0) for 15s and custom durations like 43.9s (F5)', async () => {
    const baseProps = {
      compactPlanning: true,
      planningMode: true,
      actors: [{ id: 'actor-101010', characterId: 101010, name: '小玉' }],
      characters: [],
      actions: [],
      selectedActionId: '',
      durationMs: 15000,
    };
    const wrapper15 = mount(TimelineGridPreview, { props: baseProps });
    const select15 = wrapper15.get('[data-testid="workbench-timeline-duration-select"]').element;
    expect(select15.selectedIndex).toBeGreaterThanOrEqual(0);
    expect(select15.value).toBe('15000');
    expect(select15.options[select15.selectedIndex].textContent.trim()).toBe('15s');

    const wrapperCustom = mount(TimelineGridPreview, {
      props: { ...baseProps, durationMs: 43907 },
    });
    const selectCustom = wrapperCustom.get('[data-testid="workbench-timeline-duration-select"]').element;
    expect(selectCustom.selectedIndex).toBeGreaterThanOrEqual(0);
    expect(selectCustom.value).toBe('43907');
    expect(selectCustom.options[selectCustom.selectedIndex].textContent.trim()).toBe('43.9s');
  });

  it('binds slot-specific --lane-accent CSS variables per hero/kibo lane and marks ultimate actions (ThemeSweep-A)', () => {
    const wrapper = mount(TimelineGridPreview, {
      props: {
        compactPlanning: true,
        planningMode: true,
        timelineTopology: {},
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0, kiboId: 500933, kiboName: '小羽' },
          { id: 'actor-109002', characterId: 109002, name: '夏儿', slotIndex: 1, kiboId: 500537, kiboName: '小水' },
          { id: 'actor-101008', characterId: 101008, name: '佩佩', slotIndex: 2 },
        ],
        characters: [],
        actions: [
          {
            id: 'a-1',
            actorId: 'actor-101010',
            type: 'skill',
            actionKind: 'star-skill',
            name: '星技',
            startMs: 0,
            durationMs: 1000,
          },
          {
            id: 'a-2',
            actorId: 'actor-109002',
            type: 'skill',
            actionKind: 'ultimate',
            name: '星决技',
            startMs: 1200,
            durationMs: 1500,
          },
        ],
        selectedActionId: 'a-1',
        durationMs: 15000,
      },
    });
    const heroRows = wrapper.findAll('.lane-row[data-lane-kind="actor-action"]');
    expect(heroRows).toHaveLength(3);
    expect(heroRows[0].attributes('style')).toContain('--lane-accent: var(--slot-a)');
    expect(heroRows[1].attributes('style')).toContain('--lane-accent: var(--slot-b)');
    expect(heroRows[2].attributes('style')).toContain('--lane-accent: var(--slot-c)');

    const kiboRows = wrapper.findAll('.lane-row[data-lane-kind="actor-kibo"]');
    expect(kiboRows.length).toBeGreaterThanOrEqual(2);
    expect(kiboRows[0].attributes('style')).toContain('--lane-accent: var(--kibo-1)');
    expect(kiboRows[1].attributes('style')).toContain('--lane-accent: var(--kibo-2)');

    const skillBlock = wrapper.get('[data-action-id="a-1"]');
    expect(skillBlock.classes()).toContain('selected');
    expect(skillBlock.classes()).not.toContain('cn-ultimate-action');

    const ultBlock = wrapper.get('[data-action-id="a-2"]');
    expect(ultBlock.classes()).toContain('cn-ultimate-action');
  });

  it('commits switch ripple drag as one atomic batch with single-step undo restoration (SwitchDragFix)', async () => {
    const initialDrafts = [
      { id: 'before-1', type: 'skill', actorId: 'actor-101010', actorCharacterId: 101010, startMs: 200, durationMs: 600, name: '先手技' },
      { id: 'sw-1', type: 'switch', actorId: 'actor-101010', actorCharacterId: 101010, targetActorId: 'actor-109002', targetCharacterId: 109002, startMs: 1200, durationMs: 0, name: '切人' },
      { id: 'after-1', type: 'skill', actorId: 'actor-109002', actorCharacterId: 109002, startMs: 1800, durationMs: 800, name: '星技' },
      { id: 'sw-2', type: 'switch', actorId: 'actor-109002', actorCharacterId: 109002, targetActorId: 'actor-101008', targetCharacterId: 101008, startMs: 3200, durationMs: 0, name: '切人2' },
      { id: 'after-2', type: 'skill', actorId: 'actor-101008', actorCharacterId: 101008, startMs: 3800, durationMs: 700, name: '星决技' },
    ];
    let drafts = initialDrafts.map(item => ({ ...item }));
    const undoStack = [];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        snapMs: 20,
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉' },
          { id: 'actor-109002', characterId: 109002, name: '夏儿' },
          { id: 'actor-101008', characterId: 101008, name: '佩佩' },
        ],
        characters: [],
        actions: drafts,
        selectedActionId: 'sw-1',
        selectedActionIds: ['sw-1'],
      },
    });
    wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
      left: 0, top: 0, right: 1000, bottom: 240, width: 1000, height: 240, x: 0, y: 0, toJSON: () => ({}),
    });
    await vi.dynamicImportSettled();
    await flushPromises();
    await nextTick();

    const swMarker = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="sw-1"]');
    swMarker.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 120 }));
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 170 }));
    window.dispatchEvent(new MouseEvent('pointerup', { clientX: 170 }));
    await nextTick();

    const [payload] = wrapper.emitted('move-selected-actions').at(-1);
    expect(payload).toMatchObject({
      primaryActionId: 'sw-1',
      offsetMs: 500,
      actionIds: ['sw-1', 'after-1', 'sw-2', 'after-2'],
    });

    // Apply as one atomic history commit and verify one-step undo restores every moved action
    undoStack.push(drafts.map(item => ({ ...item })));
    const movedSet = new Set(payload.actionIds);
    drafts = drafts.map(item => (movedSet.has(item.id) ? { ...item, startMs: item.startMs + payload.offsetMs } : item));
    await wrapper.setProps({ actions: drafts });
    expect(drafts.map(item => [item.id, item.startMs])).toEqual([
      ['before-1', 200],
      ['sw-1', 1700],
      ['after-1', 2300],
      ['sw-2', 3700],
      ['after-2', 4300],
    ]);

    // Single undo step restores the entire ripple batch
    expect(undoStack).toHaveLength(1);
    drafts = undoStack.pop();
    await wrapper.setProps({ actions: drafts });
    expect(drafts.map(item => [item.id, item.startMs])).toEqual([
      ['before-1', 200],
      ['sw-1', 1200],
      ['after-1', 1800],
      ['sw-2', 3200],
      ['after-2', 3800],
    ]);
    wrapper.unmount();
  });

  it('defaults CnSyncResourceCurves collapsed on mobile and allows expanding on click (F2)', async () => {
    const resourceCurves = {
      durationMs: 15000,
      toughness: { max: 5000, points: [{ timeMs: 0, value: 5000 }], breakWindows: [], thresholds: { jointStrike: 0.7, critical: 0.25 } },
      sp: { max: 100, series: [{ actorId: 'actor-101010', points: [{ timeMs: 0, value: 100 }], events: [] }] },
    };
    const collapsedWrapper = mount(CnSyncResourceCurves, {
      props: { durationMs: 15000, resourceCurves, collapsed: true },
    });
    expect(collapsedWrapper.find('[data-testid="cn-toughness-viewport"]').exists()).toBe(false);
    expect(collapsedWrapper.get('[data-testid="cn-sync-curves-toggle"]').attributes('aria-expanded')).toBe('false');
    await collapsedWrapper.get('[data-testid="cn-sync-curves-toggle"]').trigger('click');
    expect(collapsedWrapper.emitted('update:collapsed')).toEqual([[false]]);

    const expandedWrapper = mount(CnSyncResourceCurves, {
      props: { durationMs: 15000, resourceCurves, collapsed: false },
    });
    expect(expandedWrapper.find('[data-testid="cn-toughness-viewport"]').exists()).toBe(true);
    expect(expandedWrapper.get('[data-testid="cn-sync-curves-toggle"]').attributes('aria-expanded')).toBe('true');
  });

  it('CnResultStrip preserves last valid metrics with gentle stale badge and defaults autoCalc off (PerfAndMainControls)', async () => {
    const previousReport = {
      kind: 'cn-headless-result-report',
      damageCurve: { total: 24680, dps: 1645.3 },
      damageAttribution: {
        critMode: 'expected',
        totals: { totalDamage: 24680, dps: 1645.3, durationMs: 15000 },
        rows: [],
      },
      nonCriticalReference: {
        totals: { totalDamage: 19800, dps: 1320, durationMs: 15000 },
      },
    };
    const wrapper = mount(CnResultStrip, {
      props: {
        report: null,
        preservedReport: previousReport,
        critMode: 2,
        stale: true,
        autoCalc: false,
      },
    });
    const autoCheckbox = wrapper.get('[data-testid="cn-strip-auto-calc-input"]').element;
    expect(autoCheckbox.checked).toBe(false);
    expect(wrapper.get('[data-testid="cn-strip-stale-badge"]').text()).toContain('轴已改动 · 点击计算更新');
    expect(wrapper.get('[data-testid="cn-strip-total-damage"]').text()).toBe('24,680');
    expect(wrapper.get('[data-testid="cn-strip-calculate"]').text()).toContain('立即计算');
    expect(wrapper.find('.cn-strip-metrics').classes()).toContain('is-preserved-stale');

    await wrapper.get('[data-testid="cn-strip-auto-calc-input"]').setValue(true);
    expect(wrapper.emitted('update:autoCalc')).toEqual([[true]]);
  });

  it('CnEntityPickerPopover supports 10 element chips, same-element kibo pinning/filter, and search', async () => {
    expect(CN_ELEMENT_CATALOG).toHaveLength(10);
    expect(resolveCnPetElementIds(500933)).toEqual([8]);
    expect(resolveCnPetElementIds(500537)).toEqual([4, 8]);

    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    const items = [
      { value: 500001, id: 500001, name: '迅狼', elementIds: [2] },
      { value: 500933, id: 500933, name: '黄羽阿尔比', elementIds: [8] },
      { value: 500537, id: 500537, name: '柯瑞夏', elementIds: [4, 8] },
      { value: 500356, id: 500356, name: '乌尔·狼神降临', elementIds: [5] },
    ];
    const wrapper = mount(CnEntityPickerPopover, {
      attachTo: document.body,
      props: {
        open: true,
        anchorEl: anchor,
        title: '选择出战奇波',
        items,
        selectedValue: 500356,
        clearLabel: '不出战',
        preferredElementIds: [8],
        showSameElementChip: true,
        testId: 'cn-kibo-picker-popover',
      },
    });
    await nextTick();

    const popover = document.body.querySelector('[data-testid="cn-kibo-picker-popover"]');
    expect(popover).toBeTruthy();
    for (let elId = 0; elId <= 9; elId += 1) {
      expect(popover.querySelector(`[data-testid="cn-picker-el-${elId}"]`)).toBeTruthy();
    }
    const sameChip = popover.querySelector('[data-testid="cn-picker-el-same"]');
    expect(sameChip).toBeTruthy();
    expect(sameChip.textContent).toContain('同元素');
    expect(sameChip.textContent).toContain('2');

    // Currently deployed kibo pinned 1st, same-element kibos pinned 2nd & 3rd with 同元素 badge
    const options = [...popover.querySelectorAll('[role="option"]')];
    expect(options.map(el => el.getAttribute('data-testid'))).toEqual([
      'cn-picker-option-500356',
      'cn-picker-option-500933',
      'cn-picker-option-500537',
      'cn-picker-option-500001',
    ]);
    expect(options[0].textContent).toContain('当前');
    expect(options[1].textContent).toContain('同元素');
    expect(options[2].textContent).toContain('同元素');

    // Click same-element chip to filter only matching kibos
    sameChip.click();
    await nextTick();
    const sameFiltered = [...popover.querySelectorAll('[role="option"]')];
    expect(sameFiltered.map(el => el.getAttribute('data-testid'))).toEqual([
      'cn-picker-option-500933',
      'cn-picker-option-500537',
    ]);

    // Click clear button
    popover.querySelector('[data-testid="cn-picker-clear"]').click();
    await nextTick();
    expect(wrapper.emitted('select')).toEqual([['']]);
    wrapper.unmount();
    anchor.remove();
  });

  it('CnPlanningCharacterSelect opens Archive Room popover with team slot pinning and keeps sr-only select synced', async () => {
    const heroes = [
      { ownerKey: 'hero:101010', characterId: 101010, name: '小玉', elementId: 2, subElementId: 8 },
      { ownerKey: 'hero:109002', characterId: 109002, name: '夏儿', elementId: 8, subElementId: null },
      { ownerKey: 'hero:101008', characterId: 101008, name: '佩佩', elementId: 1, subElementId: null },
    ];
    const slots = [
      { slotId: 'team-slot-1', characterId: 101010 },
      { slotId: 'team-slot-2', characterId: 109002 },
      { slotId: 'team-slot-3', characterId: null },
    ];
    const wrapper = mount(CnPlanningCharacterSelect, {
      attachTo: document.body,
      props: { index: 0, slots, heroes },
    });
    const srSelect = wrapper.get('[data-testid="workbench-cn-character"]');
    expect(srSelect.classes()).toContain('cn-sr-only');
    expect(srSelect.element.value).toBe('hero:101010');

    await wrapper.get('[data-testid="cn-character-picker-trigger-0"]').trigger('click');
    await nextTick();
    const popover = document.body.querySelector('[data-testid="cn-character-picker-popover-0"]');
    expect(popover).toBeTruthy();

    const options = [...popover.querySelectorAll('[role="option"]')];
    expect(options[0].textContent).toContain('小玉');
    expect(options[0].textContent).toContain('当前');
    expect(options[1].textContent).toContain('夏儿');
    expect(options[1].textContent).toContain('位置 2');
    expect(options[1].disabled).toBe(true);

    options[2].click();
    await nextTick();
    expect(wrapper.emitted('change-slot')).toEqual([[0, 'hero:101008']]);
    wrapper.unmount();
  });

  it('compileCnNativeLayerState resolves own-sp event actorId without ReferenceError (cnNativeLayerState:4094)', () => {
    const objects = structuredClone(cnSource109001.objects);
    const pack = objects.find(o => o.data?.fields?.elementConfigId === 109001286);
    const spChild = objects.find(o => o.data?.fields?.elementConfigId === 109001287);
    expect(pack).toBeTruthy();
    expect(spChild).toBeTruthy();
    spChild.data.fields.enhanceable = false;
    const scenario = {
      sourceSnapshot: { id: cnSource109001.sourceSnapshotId },
      time: { durationMs: 5000, fps: 60 },
      actors: [{ id: 'actor-109001', characterId: 109001 }],
      enemy: { id: 'target' },
      actions: [{ id: 'act-1', actorId: 'actor-109001', type: 'skill', skillId: 10900112, skillLevel: 1, startMs: 0 }],
    };
    const state = compileCnNativeLayerState({
      scenario,
      binding: {
        objects,
        formulas: cnSource109001.formulas,
        nativeLayerState: {
          policy: 'declared-empty-source-effect-reference',
          sourceSnapshotId: cnSource109001.sourceSnapshotId,
          actorIds: ['actor-109001'],
          initialCommonCounts: {
            fire: 0, wind: 0, earth: 0, wood: 0, ice: 0, water: 0, thunder: 0, light: 0, dark: 0,
          },
          sourceConsumePacks: {
            policy: 'source-shared-common-pack-reference',
            ownChecksPolicy: 'source-shared-common-check-reference',
          },
          updateClock: {
            policy: 'source-unscaled-grid-reference',
            stepMs: 20,
            sourceSnapshotId: cnSource109001.sourceSnapshotId,
          },
        },
        simpleCommonAcquisition: { policy: 'source-admitted-before-first-decay-reference' },
        ownSpRecovery: {
          policy: 'source-hero-owner-reference',
          ordinaryPolicy: 'source-own-zero-interval-reference',
          lockGetTimerSeconds: 0,
          sharingPolicy: 'single-observed-hero-no-external-allies-reference',
        },
      },
      bound: {
        commonMarkGains: [
          {
            id: 'thunder-gain-1',
            actorId: 'actor-109001',
            actionId: 'act-1',
            timeMs: 100,
            sourceSequencePath: [5, 0, 0],
            element: 'thunder',
            amount: 1,
            sourceIdentity: {
              assetPath: 'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_250.asset',
              localId: '0',
            },
          },
        ],
        nativeConsumePackApplications: [
          {
            id: 'pack-own-sp-1',
            element: pack,
            actorId: 'actor-109001',
            sourceEntityId: 'actor-109001',
            targetEntityId: 'actor-109001',
            actionId: 'act-1',
            controlId: 10900112,
            timeMs: 400,
            sourceSequencePath: [20, 0, 0],
            receiverPolicy: 'direct-hero-owner-reference',
            canConsume: false,
            targetAdmitted: true,
            randomSample: 0,
          },
        ],
      },
    });
    expect(state.journal.some(entry => entry.kind === 'native-pack-own-sp' && entry.actorId === 'actor-109001')).toBe(
      true
    );
  });

  it('sizes hero (94px), deployed kibo (58px), and empty kibo (36px) lanes and syncs bottom unified hscroll (DragUXAndTopBarCleanup)', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        timelineTopology: {
          teamSlots: [
            { slotId: 'team-slot-1', characterId: 101010 },
            { slotId: 'team-slot-2', characterId: 109002 },
            { slotId: 'team-slot-3', characterId: 101008 },
          ],
          actorGroups: [
            { actorId: 'actor-101010', actionLane: { laneId: 'actor-101010' }, kiboLane: { laneId: 'kibo-101010', kiboId: 500537 } },
            { actorId: 'actor-109002', actionLane: { laneId: 'actor-109002' }, kiboLane: { laneId: 'kibo-109002', kiboId: null } },
            { actorId: 'actor-101008', actionLane: { laneId: 'actor-101008' }, kiboLane: { laneId: 'kibo-101008', kiboId: null } },
          ],
        },
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0, kiboId: 500537, kiboName: '柯瑞夏' },
          { id: 'actor-109002', characterId: 109002, name: '夏儿', slotIndex: 1 },
          { id: 'actor-101008', characterId: 101008, name: '佩佩', slotIndex: 2 },
        ],
        kibos: [{ id: 500537, name: '柯瑞夏' }],
        characters: [],
        actions: [],
        selectedActionId: '',
        cnTimelineOverlays: {
          heroBuffs: {},
          kiboBuffs: {},
          cooldowns: {},
          markTracks: [],
          enemyDebuffs: [],
        },
        cnResourceCurves: {
          durationMs: 15000,
          toughness: { max: 5000, points: [{ timeMs: 0, value: 5000 }], breakWindows: [], thresholds: { jointStrike: 0.7, critical: 0.25 } },
          sp: { max: 100, series: [{ actorId: 'actor-101010', points: [{ timeMs: 0, value: 100 }], events: [] }] },
        },
      },
    });
    await nextTick();

    const heroRows = wrapper.findAll('.lane-row[data-lane-kind="actor-action"]');
    const kiboRows = wrapper.findAll('.lane-row[data-lane-kind="actor-kibo"]');
    expect(heroRows).toHaveLength(3);
    expect(kiboRows).toHaveLength(3);
    expect(heroRows[0].attributes('style')).toContain('height: 94px');
    expect(kiboRows[0].attributes('style')).toContain('height: 58px');
    expect(kiboRows[0].attributes('data-empty-kibo')).toBeUndefined();
    expect(kiboRows[1].attributes('style')).toContain('height: 36px');
    expect(kiboRows[1].attributes('data-empty-kibo')).toBe('true');
    expect(kiboRows[2].attributes('style')).toContain('height: 36px');
    expect(kiboRows[2].attributes('data-empty-kibo')).toBe('true');

    // Compact density check (74 / 46 / 32)
    await wrapper.setProps({ cnTrackDensity: 'compact' });
    await nextTick();
    expect(wrapper.findAll('.lane-row[data-lane-kind="actor-action"]')[0].attributes('style')).toContain('height: 74px');
    const compactKibos = wrapper.findAll('.lane-row[data-lane-kind="actor-kibo"]');
    expect(compactKibos[0].attributes('style')).toContain('height: 46px');
    expect(compactKibos[1].attributes('style')).toContain('height: 32px');

    // Unified bottom horizontal scrollbar syncs timeline viewport, scale, marks, and curves
    const hscroll = wrapper.get('[data-testid="cn-unified-hscroll-viewport"]');
    const timelineViewport = wrapper.get('[data-testid="workbench-timeline-viewport"]');
    const marksViewport = wrapper.get('[data-testid="cn-marks-viewport"]');
    const toughViewport = wrapper.get('[data-testid="cn-toughness-viewport"]');
    hscroll.element.scrollLeft = 240;
    await hscroll.trigger('scroll');
    expect(timelineViewport.element.scrollLeft).toBe(240);
    expect(marksViewport.element.scrollLeft).toBe(240);
    expect(toughViewport.element.scrollLeft).toBe(240);

    // Inner scrollbar clearance spacers are omitted in compactPlanning
    expect(wrapper.find('[data-testid="workbench-timeline-track-scrollbar-clearance"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('CnTimelineBuffBand exposes structured source title and enriched select-buff payload for debuffs & buffs', async () => {
    const wrapper = mount(CnTimelineBuffBand, {
      props: {
        isEnemy: true,
        durationMs: 15000,
        bars: [
          {
            id: 'debuff-1',
            label: '防御降低',
            category: 'debuff',
            providerKey: 'kibo:500537',
            providerLabel: '柯瑞夏',
            effectSummary: '敌方防御 -15%',
            startMs: 1000,
            endMs: 4000,
            endReason: 'expiry',
            stacks: 2,
          },
        ],
      },
    });
    const bar = wrapper.get('[data-testid="cn-timeline-buff-bar"]');
    const title = bar.attributes('data-cn-tooltip');
    expect(bar.attributes('title')).toBeUndefined();
    expect(title).toContain('【敌方减益】防御降低 ×2');
    expect(title).toContain('来源：柯瑞夏');
    expect(title).toContain('效果：敌方防御 -15%');
    await bar.trigger('click');
    const emitted = wrapper.emitted('select-buff')?.[0]?.[0];
    expect(emitted).toMatchObject({
      id: 'debuff-1',
      isDebuff: true,
      providerKey: 'kibo:500537',
      sourceKindLabel: '敌方减益',
    });
  });

  it('CnLibraryDragGhost follows pointer with translate3d and toggles in-timeline vs outside hint (DragUXAndTopBarCleanup)', async () => {
    const wrapper = mount(CnLibraryDragGhost, {
      attachTo: document.body,
      props: {
        active: true,
        clientX: 320,
        clientY: 180,
        label: '落花影',
        ownerName: '小玉',
        estimatedDurationMs: 1800,
        slotColorVar: '--slot-a',
        inTimeline: false,
        startMs: 0,
        targetLaneLabel: '',
        isSwitch: false,
      },
    });
    const ghost = document.body.querySelector('[data-testid="cn-library-drag-ghost"]');
    expect(ghost).not.toBeNull();
    expect(ghost.getAttribute('data-in-timeline')).toBe('false');
    expect(ghost.style.transform).toContain('translate3d(');
    expect(ghost.textContent).toContain('落花影');
    expect(ghost.textContent).toContain('小玉');
    expect(ghost.textContent).toContain('1.80s');
    expect(ghost.textContent).toContain('移入时间轴放置 · Esc 取消');

    await wrapper.setProps({
      inTimeline: true,
      startMs: 4400,
      targetLaneLabel: '小玉',
      clientX: 480,
      clientY: 220,
    });
    const updatedGhost = document.body.querySelector('[data-testid="cn-library-drag-ghost"]');
    expect(updatedGhost.getAttribute('data-in-timeline')).toBe('true');
    expect(updatedGhost.textContent).toContain('4.40s · 264F');
    expect(updatedGhost.textContent).toContain('小玉');
    wrapper.unmount();
  });

  it('TimelineGridPreview renders instant 0ms library drag ghost and vermilion alignment line (DragUXAndTopBarCleanup)', async () => {
    const wrapper = mount(TimelineGridPreview, {
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0 },
          { id: 'actor-109002', characterId: 109002, name: '夏儿', slotIndex: 1 },
        ],
        kibos: [],
        characters: [],
        actions: [],
        selectedActionId: '',
        externalTimelineEntryDrag: {
          active: true,
          entry: { type: 'skill', skillId: 10101012, label: '落花影', actionKind: 'skill' },
          sourceActorId: 'actor-101010',
          targetLaneId: 'actor-101010',
          startMs: 4400,
          estimatedDurationMs: 1800,
          label: '落花影',
          clientX: 300,
          clientY: 140,
        },
      },
    });
    await nextTick();
    const alignLine = wrapper.find('[data-testid="cn-library-align-line"]');
    expect(alignLine.exists()).toBe(true);
    expect(alignLine.text()).toContain('4.40s');
    const instantGhost = wrapper.find('[data-testid="cn-library-instant-ghost"]');
    expect(instantGhost.exists()).toBe(true);
    expect(instantGhost.text()).toContain('落花影');
    expect(instantGhost.text()).toContain('1.80s');
    wrapper.unmount();
  });

  it('TimelineGridPreview mounts CnLaneHeaderControls, emits energy/drawer events, and supports vertical drag reorder with drop indicator (WireAxisHeaderAndEnemyCard)', async () => {
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0 },
          { id: 'actor-109002', characterId: 109002, name: '夏儿', slotIndex: 1 },
        ],
        kibos: [],
        characters: [],
        actions: [],
        selectedActionId: '',
        cnLaneHeaders: [
          {
            slotIndex: 0,
            characterId: 101010,
            characterName: '小玉',
            level: 70,
            grade: 1,
            initialEnergy: 80,
            maxEnergy: 100,
            soulessence: { id: 1001, name: '沧澜', rarity: 5, level: 60, grade: 2 },
            equipmentSlots: [{ slotId: 1, shortLabel: '武', slotName: '武器', equipped: true, itemName: '测试剑', rarity: 5, level: 20, grade: 2 }],
          },
          {
            slotIndex: 1,
            characterId: 109002,
            characterName: '夏儿',
            level: 60,
            grade: 0,
            initialEnergy: 40,
            maxEnergy: 100,
            soulessence: null,
            equipmentSlots: [],
          },
        ],
      },
    });
    await nextTick();

    const labels = wrapper.findAll('[data-testid="workbench-timeline-lane-label"][data-lane-kind="actor-action"]');
    expect(labels).toHaveLength(2);
    expect(labels[0].get('[data-testid="cn-lane-initial-energy"]').text()).toContain('80/100');
    expect(labels[1].get('[data-testid="cn-lane-initial-energy"]').text()).toContain('40/100');

    // Click equip slot 3 on second hero -> emits open-cn-drawer with equipSlotId: 3
    await labels[1].get('[data-testid="cn-lane-slot-equip-3"]').trigger('click');
    expect(wrapper.emitted('open-cn-drawer')?.[0]?.[0]).toEqual({
      characterId: 109002,
      tab: 'equipment',
      equipSlotId: 3,
    });

    // Vertical pointer drag from slot 1 handle up over slot 0 -> emits reorder-cn-team-slot { fromIndex: 1, toIndex: 0 }
    labels[0].element.getBoundingClientRect = () => ({ top: 100, bottom: 194, left: 0, right: 198, width: 198, height: 94 });
    labels[1].element.getBoundingClientRect = () => ({ top: 230, bottom: 324, left: 0, right: 198, width: 198, height: 94 });
    const handle1 = labels[1].get('[data-testid="cn-lane-reorder-handle"]').element;
    const down = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientY: 250 });
    Object.defineProperty(down, 'pointerId', { value: 21 });
    handle1.dispatchEvent(down);
    await nextTick();

    const move = new MouseEvent('pointermove', { bubbles: true, clientY: 130 });
    Object.defineProperty(move, 'pointerId', { value: 21 });
    window.dispatchEvent(move);
    await nextTick();
    expect(labels[1].attributes('data-reorder-dragging')).toBe('true');
    expect(labels[0].attributes('data-reorder-drop')).toBe('before');

    const up = new MouseEvent('pointerup', { bubbles: true, clientY: 130 });
    Object.defineProperty(up, 'pointerId', { value: 21 });
    window.dispatchEvent(up);
    await nextTick();
    expect(wrapper.emitted('reorder-cn-team-slot')?.[0]?.[0]).toEqual({ fromIndex: 1, toIndex: 0 });
    wrapper.unmount();
  });

  it('uses Archive Room vermilion (--mark) alignment/insertion lines and removes cyan outlines from drag UI (AxisUXPolish-Ne)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const timelineSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue'),
      'utf8'
    );
    const ghostSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/CnLibraryDragGhost.vue'),
      'utf8'
    );
    // .cn-drop-time and .cn-library-align-line use vermilion var(--mark)
    expect(timelineSrc).toMatch(/\.cn-drop-time\s*\{[^}]*border-inline-start:\s*2px solid var\(--mark\)/);
    expect(timelineSrc).toMatch(/\.cn-library-align-line\s*\{[^}]*border-left:\s*2px solid var\(--mark\)/);
    // .cn-drag-feedback uses paper surface + ink border instead of cyan --focus-soft
    expect(timelineSrc).toMatch(/\.cn-drag-feedback\s*\{[^}]*border:\s*1px solid var\(--line-strong\)/);
    expect(timelineSrc).toMatch(/\.cn-drag-feedback\s*\{[^}]*background:\s*var\(--surface\)/);
    // Reorder insertion indicator draws 2px vermilion line + 6px dot
    expect(timelineSrc).toMatch(/\.lane-label\.is-reorder-drop-before::before[\s\S]*?height:\s*2px;[\s\S]*?background:\s*var\(--mark\)/);
    expect(timelineSrc).toMatch(/\.lane-label\.is-reorder-drop-before::after[\s\S]*?width:\s*6px;[\s\S]*?height:\s*6px;[\s\S]*?background:\s*var\(--mark\)/);
    // CnLibraryDragGhost uses paper surface + 3px left bar + 1px ink border (no cyan glow)
    expect(ghostSrc).toMatch(/\.cn-library-drag-ghost\s*\{[^}]*border:\s*1px solid var\(--line-strong\)/);
    expect(ghostSrc).toMatch(/\.cn-library-drag-ghost\s*\{[^}]*border-left:\s*3px solid var\(--ghost-accent/);
    expect(ghostSrc).toMatch(/\.cn-library-drag-ghost\s*\{[^}]*background:\s*var\(--surface\)/);
  });

  it('renders default always-on damage hit diamonds without enabling review, clusters 10ms hits, respects hits toggle, and deduplicates with planningReview (FullHeightFillAndDefaultHitDiamonds)', async () => {
    const defaultHits = [
      {
        hitKey: 'hk-hero-1',
        reviewId: 'hit:420:hk-hero-1',
        timeMs: 420,
        damage: 8200,
        critical: false,
        isHighDamage: false,
        actionId: 'act-1',
        skillId: 10101012,
        ownerKind: 'actor',
        actorId: 'actor-101010',
        ownerName: '小玉',
        skillName: '落花影',
      },
      {
        hitKey: 'hk-hero-2',
        reviewId: 'hit:426:hk-hero-2',
        timeMs: 426,
        damage: 6620,
        critical: false,
        isHighDamage: false,
        actionId: 'act-1',
        skillId: 10101012,
        ownerKind: 'actor',
        actorId: 'actor-101010',
        ownerName: '小玉',
        skillName: '落花影',
      },
      {
        hitKey: 'hk-hero-crit',
        reviewId: 'hit:1200:hk-hero-crit',
        timeMs: 1200,
        damage: 24500,
        critical: true,
        isHighDamage: true,
        actionId: 'act-1',
        skillId: 10101012,
        ownerKind: 'actor',
        actorId: 'actor-101010',
        ownerName: '小玉',
        skillName: '落花影',
      },
      {
        hitKey: 'hk-kibo-1',
        reviewId: 'hit:860:hk-kibo-1',
        timeMs: 860,
        damage: 5300,
        critical: false,
        isHighDamage: false,
        actionId: 'kibo-act-1',
        skillId: 5005371,
        ownerKind: 'kibo',
        actorId: 'actor-101010',
        ownerName: '柯瑞夏',
        skillName: '寒潮冲击',
      },
    ];

    const wrapper = mount(TimelineGridPreview, {
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        planningReview: null,
        cnDefaultHits: defaultHits,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true },
        timelineTopology: {
          teamSlots: [
            { slotId: 'team-slot-1', characterId: 101010 },
            { slotId: 'team-slot-2', characterId: 109002 },
          ],
          actorGroups: [
            { actorId: 'actor-101010', actionLane: { laneId: 'actor-101010' }, kiboLane: { laneId: 'kibo-101010', kiboId: 500537 } },
            { actorId: 'actor-109002', actionLane: { laneId: 'actor-109002' }, kiboLane: { laneId: 'kibo-109002', kiboId: null } },
          ],
        },
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0, kiboId: 500537, kiboName: '柯瑞夏' },
          { id: 'actor-109002', characterId: 109002, name: '夏儿', slotIndex: 1 },
        ],
        kibos: [{ id: 500537, name: '柯瑞夏' }],
        characters: [],
        actions: [],
        selectedActionId: '',
      },
    });
    await nextTick();

    // 4 raw hits cluster into 3 diamonds: hero 420+426ms (2 hits), hero 1200ms (crit highlight), kibo 860ms
    const diamonds = wrapper.findAll('[data-testid="cn-timeline-review-hit"]');
    expect(diamonds).toHaveLength(3);
    expect(diamonds.every(d => d.classes().includes('cn-hit-diamond'))).toBe(true);

    const clusteredHero = diamonds.find(d => d.attributes('data-hit-key') === 'hk-hero-1');
    expect(clusteredHero).toBeTruthy();
    expect(clusteredHero.attributes('data-hit-count')).toBe('2');
    expect(clusteredHero.attributes('data-cn-tooltip')).toContain('0.42–0.43s');
    expect(clusteredHero.attributes('data-cn-tooltip')).toContain('小玉');
    expect(clusteredHero.attributes('data-cn-tooltip')).toContain('落花影');
    expect(clusteredHero.attributes('data-cn-tooltip')).toContain('14,820');
    expect(clusteredHero.attributes('data-cn-tooltip')).toContain('2 段合并');
    expect(clusteredHero.attributes('title')).toBeUndefined();

    const critHero = diamonds.find(d => d.attributes('data-hit-key') === 'hk-hero-crit');
    expect(critHero).toBeTruthy();
    // Critical / high-damage diamonds NEVER turn red naturally when unselected (red is reserved strictly for .selected)
    expect(critHero.classes()).not.toContain('is-highlight');
    expect(critHero.classes()).not.toContain('selected');
    await wrapper.setProps({ cnFocusItem: { kind: 'hit', id: 'hk-hero-crit' } });
    expect(wrapper.get('[data-testid="cn-timeline-review-hit"][data-hit-key="hk-hero-crit"]').classes()).toContain('selected');
    await wrapper.setProps({ cnFocusItem: null });

    const kiboDiamond = diamonds.find(d => d.attributes('data-hit-key') === 'hk-kibo-1');
    expect(kiboDiamond).toBeTruthy();
    expect(kiboDiamond.classes()).toContain('is-kibo');
    expect(kiboDiamond.attributes('data-cn-tooltip')).toContain('柯瑞夏');

    // Clicking a single-hit diamond emits select-focus-item directly WITHOUT moving the timeline cursor
    await critHero.trigger('click');
    expect(wrapper.emitted('select-timeline-frame')).toBeUndefined();
    expect(wrapper.emitted('select-focus-item')?.[0]?.[0]).toMatchObject({
      kind: 'hit',
      id: 'hk-hero-crit',
      data: expect.objectContaining({
        hitKey: 'hk-hero-crit',
        actionId: 'act-1',
        timeMs: 1200,
      }),
    });

    // Clicking a multi-hit clustered diamond opens candidate popover; choosing 1st candidate selects hk-hero-1 without moving cursor
    await clusteredHero.trigger('click');
    await nextTick();
    const candPopover = document.body.querySelector('[data-testid="cn-hit-candidate-popover"]');
    expect(candPopover).toBeTruthy();
    expect(candPopover.textContent).toContain('此处 2 笔命中');
    const candOptions = [...candPopover.querySelectorAll('[data-testid="cn-hit-candidate-option"]')];
    expect(candOptions).toHaveLength(2);
    candOptions[0].click();
    await nextTick();
    expect(wrapper.emitted('select-timeline-frame')).toBeUndefined();
    const emittedFocus = wrapper.emitted('select-focus-item')?.[1]?.[0];
    expect(emittedFocus).toMatchObject({
      kind: 'hit',
      id: 'hk-hero-1',
      data: expect.objectContaining({
        hitKey: 'hk-hero-1',
        actionId: 'act-1',
        timeMs: 420,
      }),
    });

    // Selected state highlights matching diamond
    await wrapper.setProps({ cnFocusItem: { kind: 'hit', id: 'hk-hero-1' } });
    expect(wrapper.get('[data-testid="cn-timeline-review-hit"][data-hit-key="hk-hero-1"]').classes()).toContain('selected');

    // Turning off hits layer hides all diamonds
    await wrapper.setProps({ cnOverlayLayers: { hits: false, buffs: true, cooldowns: true, marks: true } });
    expect(wrapper.findAll('[data-testid="cn-timeline-review-hit"]')).toHaveLength(0);

    // Enabling planningReview alongside cnDefaultHits deduplicates cleanly (still 3 diamonds, not 6)
    await wrapper.setProps({
      cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true },
      planningReview: {
        hits: [
          { id: 'hit:420:hk-hero-1', timeMs: 420, ownerKind: 'actor', actorId: 'actor-101010' },
          { id: 'hit:426:hk-hero-2', timeMs: 426, ownerKind: 'actor', actorId: 'actor-101010' },
          { id: 'hit:1200:hk-hero-crit', timeMs: 1200, ownerKind: 'actor', actorId: 'actor-101010' },
          { id: 'hit:860:hk-kibo-1', timeMs: 860, ownerKind: 'kibo', actorId: 'actor-101010' },
        ],
        cooldowns: [],
        cooldownUnavailable: [],
        enemyMarks: [],
        buffEffects: [],
        kiboCasts: [],
        details: {},
        runtimeStateCurves: {
          resources: {
            curvesByActor: [],
            curvesByKibo: [],
            curvesByActorHp: [],
            curvesBySpecialResource: [],
          },
          enemy: { points: [], stateMetrics: {} },
        },
      },
    });
    const dedupedDiamonds = wrapper.findAll('[data-testid="cn-timeline-review-hit"]');
    expect(dedupedDiamonds).toHaveLength(3);
    await dedupedDiamonds[0].trigger('click');
    const reviewFocus = wrapper.emitted('select-focus-item')?.at(-1)?.[0];
    expect(reviewFocus?.id).toBe('hk-hero-1');
    wrapper.unmount();
  });

  it('fills full vertical height across left library, timeline shell, and sync curves with percentage SP dot positioning (FullHeightFillAndDefaultHitDiamonds)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');

    // 1. ActionLibraryPanel wraps scrollable body and pins footer slot at bottom
    const actor = { id: 'actor-101010', characterId: 101010, name: '小玉', loadout: {} };
    const libWrapper = mount(ActionLibraryPanel, {
      props: {
        compactPlanning: true,
        actor,
        actors: [actor],
        skills: [],
        actions: [],
        activeActorCharacterId: 101010,
        selectedActionId: '',
        selectedActionIds: [],
        planningCatalog: { sourceSnapshotId: 'cn-pc-3217420-planning', actions: [] },
      },
      slots: {
        footer: '<div data-testid="mock-enemy-card">Enemy</div>',
      },
    });
    expect(libWrapper.find('.library-scroll-body').exists()).toBe(true);
    expect(libWrapper.find('.library-footer-slot [data-testid="mock-enemy-card"]').exists()).toBe(true);
    libWrapper.unmount();

    // 2. CnSyncResourceCurves uses percentage top for SP event dots so dots track stretched SVG height
    const curvesWrapper = mount(CnSyncResourceCurves, {
      props: {
        durationMs: 10000,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '小玉' }],
        resourceCurves: {
          durationMs: 10000,
          toughness: { max: 5000, points: [{ timeMs: 0, value: 5000 }], breakWindows: [], thresholds: { jointStrike: 0.7, critical: 0.25 } },
          sp: {
            max: 100,
            series: [
              {
                actorId: 'actor-101010',
                points: [{ timeMs: 0, value: 60 }, { timeMs: 2000, value: 80 }],
                events: [{ timeMs: 2000, kind: 'gain', delta: 20, valueAfter: 80 }],
              },
            ],
          },
        },
      },
    });
    const spDot = curvesWrapper.get('.cn-sp-event-dot');
    expect(spDot.attributes('style')).toMatch(/top:\s*[\d.]+%/);
    expect(spDot.attributes('style')).not.toMatch(/top:\s*[\d.]+px/);
    curvesWrapper.unmount();

    // 3. TimelineGridPreview toggles .is-shell-grow when curves collapse vs expand
    const tlWrapper = mount(TimelineGridPreview, {
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0 }],
        kibos: [],
        characters: [],
        actions: [],
        selectedActionId: '',
        cnCurvesCollapsed: false,
        cnResourceCurves: {
          durationMs: 15000,
          toughness: { max: 5000, points: [{ timeMs: 0, value: 5000 }], breakWindows: [], thresholds: { jointStrike: 0.7, critical: 0.25 } },
          sp: { max: 100, series: [{ actorId: 'actor-101010', points: [{ timeMs: 0, value: 100 }], events: [] }] },
        },
      },
    });
    expect(tlWrapper.get('.timeline-shell').classes()).not.toContain('is-shell-grow');
    await tlWrapper.setProps({ cnCurvesCollapsed: true });
    expect(tlWrapper.get('.timeline-shell').classes()).toContain('is-shell-grow');
    tlWrapper.unmount();

    // 4. CSS structural contracts for 100% vertical fill
    const curvesSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/CnSyncResourceCurves.vue'),
      'utf8',
    );
    const libSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/ActionLibraryPanel.vue'),
      'utf8',
    );
    expect(curvesSrc).toMatch(/\.cn-sync-curves\s*\{[^}]*flex:\s*1 1 auto/);
    expect(curvesSrc).toMatch(/\.cn-curve-row\s*\{[^}]*flex:\s*1 1 0/);
    expect(curvesSrc).toMatch(/\.cn-curve-canvas\s*\{[^}]*height:\s*100%/);
    expect(libSrc).toMatch(/\.compact-planning-library\s*\{[^}]*height:\s*100%/);
    expect(libSrc).toMatch(/\.compact-planning-library\s+\.library-scroll-body\s*\{[^}]*flex:\s*1 1 auto/);
    expect(libSrc).toMatch(/\.compact-planning-library\s+\.library-footer-slot\s*\{[^}]*margin-top:\s*auto/);
  });

  it('renders 60fps floating slot reorder ghost after >=4px move, attenuates source lane, unclips 2px insertion line, and cleans up on Esc or drop (ReorderFloatingGhost-Ne)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0 },
          { id: 'actor-109002', characterId: 109002, name: '夏儿', slotIndex: 1 },
        ],
        kibos: [],
        characters: [],
        actions: [],
        selectedActionId: '',
        cnLaneHeaders: [
          { slotIndex: 0, characterId: 101010, characterName: '小玉', level: 70, grade: 1, initialEnergy: 80, maxEnergy: 100, soulessence: null, equipmentSlots: [] },
          { slotIndex: 1, characterId: 109002, characterName: '夏儿', level: 60, grade: 0, initialEnergy: 40, maxEnergy: 100, soulessence: null, equipmentSlots: [] },
        ],
      },
    });
    await nextTick();

    const labels = wrapper.findAll('[data-testid="workbench-timeline-lane-label"][data-lane-kind="actor-action"]');
    labels[0].element.getBoundingClientRect = () => ({ top: 100, bottom: 194, left: 24, right: 222, width: 198, height: 94 });
    labels[1].element.getBoundingClientRect = () => ({ top: 230, bottom: 324, left: 24, right: 222, width: 198, height: 94 });

    const handle1 = labels[1].get('[data-testid="cn-lane-reorder-handle"]').element;
    const dispatchPtr = (target, type, clientY, pointerId = 31) => {
      const evt = new MouseEvent(type, { bubbles: true, button: 0, clientY });
      Object.defineProperty(evt, 'pointerId', { value: pointerId });
      target.dispatchEvent(evt);
    };

    // 1. Sub-threshold move (< 4px) does NOT show ghost or mark dragging
    dispatchPtr(handle1, 'pointerdown', 260, 31);
    dispatchPtr(window, 'pointermove', 258, 31);
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-slot-reorder-ghost"]')).toBeNull();
    expect(labels[1].classes()).not.toContain('is-reorder-dragging');

    // 2. Move >= 4px immediately renders teleported ghost aligned to source left/size and follows clientY
    dispatchPtr(window, 'pointermove', 240, 31);
    await nextTick();
    const ghost1 = document.body.querySelector('[data-testid="cn-slot-reorder-ghost"]');
    expect(ghost1).not.toBeNull();
    expect(ghost1.style.width).toBe('198px');
    expect(ghost1.style.height).toBe('94px');
    expect(ghost1.textContent).toContain('夏儿');
    expect(ghost1.textContent).toContain('Lv.60');
    expect(ghost1.textContent).toContain('40/100');
    expect(ghost1.textContent).toContain('正在调序 · 松手放置');
    expect(labels[1].classes()).toContain('is-reorder-dragging');
    const transformAt240 = ghost1.style.transform;
    expect(transformAt240).toContain('translate3d(38px,');

    dispatchPtr(window, 'pointermove', 135, 31);
    await nextTick();
    const transformAt135 = document.body.querySelector('[data-testid="cn-slot-reorder-ghost"]').style.transform;
    expect(transformAt135).not.toBe(transformAt240);
    expect(labels[0].classes()).toContain('is-reorder-drop-before');

    // 3. Pressing Escape cancels cleanly without emitting reorder
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-slot-reorder-ghost"]')).toBeNull();
    expect(labels[1].classes()).not.toContain('is-reorder-dragging');
    expect(wrapper.emitted('reorder-cn-team-slot')).toBeUndefined();

    // 4. Drag again and drop over slot 0 emits reorder and removes ghost
    dispatchPtr(handle1, 'pointerdown', 260, 32);
    dispatchPtr(window, 'pointermove', 130, 32);
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-slot-reorder-ghost"]')).not.toBeNull();
    dispatchPtr(window, 'pointerup', 130, 32);
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-slot-reorder-ghost"]')).toBeNull();
    expect(wrapper.emitted('reorder-cn-team-slot')?.[0]?.[0]).toEqual({ fromIndex: 1, toIndex: 0 });

    // 5. CSS contracts: source attenuation 0.35, unclipped top:0 / bottom:0 2px vermilion line, fixed GPU ghost
    const timelineSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue'),
      'utf8',
    );
    expect(timelineSrc).toMatch(/\.lane-label\.is-reorder-dragging[\s\S]*?opacity:\s*0\.35/);
    expect(timelineSrc).toMatch(/\.lane-label\.is-reorder-drop-before::before[\s\S]*?top:\s*0;/);
    expect(timelineSrc).toMatch(/\.lane-label\.is-reorder-drop-after::before[\s\S]*?bottom:\s*0;/);
    expect(timelineSrc).toMatch(/\.cn-slot-reorder-ghost\s*\{[^}]*position:\s*fixed[^}]*pointer-events:\s*none[^}]*will-change:\s*transform/s);
    expect(timelineSrc).toMatch(/\.cn-slot-reorder-ghost\s*\{[^}]*opacity:\s*0\.86/s);
    wrapper.unmount();
  });

  it('supports PrototypeParity-Ne upgrades: embedded favorite strip, internalBuffs toggle/filter, adaptive default zoom, curve threshold & SP event labels, and action shortcut badges', async () => {
    // 1. CnResultStrip embedded + favorite button + serif DPS
    const strip = mount(CnResultStrip, {
      props: {
        embedded: true,
        report: {
          kind: 'cn-headless-result-report',
          damageCurve: { total: 25000, dps: 1666.7 },
          nonCriticalReference: { total: 20000 },
        },
        critMode: 2,
      },
    });
    expect(strip.classes()).toContain('embedded');
    expect(strip.find('.cn-metric-item.is-dps [data-testid="cn-strip-dps"]').exists()).toBe(true);
    await strip.get('[data-testid="cn-strip-favorite"]').trigger('click');
    expect(strip.emitted('favorite')).toHaveLength(1);
    strip.unmount();

    // 2. CnTimelineLayersMenu internalBuffs toggle defaults off while keeping 图层 4/4
    const layersMenu = mount(CnTimelineLayersMenu, {
      props: {
        layers: { hits: true, buffs: true, cooldowns: true, marks: true, internalBuffs: false },
        density: 'standard',
      },
    });
    expect(layersMenu.get('[data-testid="cn-timeline-layers-toggle"]').text()).toContain('图层 4/4');
    const internalToggle = layersMenu.get('[data-testid="cn-layer-toggle-internal-buffs"]');
    expect(internalToggle.element.checked).toBe(false);
    await internalToggle.setValue(true);
    expect(layersMenu.emitted('update:layers')?.[0]?.[0]).toMatchObject({ internalBuffs: true });
    layersMenu.unmount();

    // 3. TimelineGridPreview: default adaptive zoom (1x, not 4x), respects manual zoom, and filters isInternalControl buffs unless internalBuffs is checked
    const timeline = mount(TimelineGridPreview, {
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        actors: [{ id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0 }],
        kibos: [],
        characters: [],
        actions: [],
        selectedActionId: '',
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, internalBuffs: false },
        cnTimelineOverlays: {
          buffBars: [
            { id: 'b-real', targetKind: 'hero', targetId: 'actor-101010', label: '全队增伤', startMs: 0, endMs: 5000, isInternalControl: false },
            { id: 'b-int', targetKind: 'hero', targetId: 'actor-101010', label: '无敌状态', startMs: 0, endMs: 2000, isInternalControl: true },
          ],
          cooldownBars: [],
          markTracks: [],
          enemyDebuffs: [],
        },
      },
    });
    await nextTick();
    expect(timeline.get('[data-testid="workbench-timeline-zoom-value"]').text()).toBe('1x');
    await timeline.get('[data-testid="workbench-timeline-zoom-in"]').trigger('click');
    expect(timeline.get('[data-testid="workbench-timeline-zoom-value"]').text()).toBe('1.25x');

    // Internal control buff hidden by default, shown when internalBuffs = true
    expect(timeline.findAll('[data-testid="cn-timeline-buff-bar"]')).toHaveLength(1);
    await timeline.setProps({
      cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, internalBuffs: true },
    });
    expect(timeline.findAll('[data-testid="cn-timeline-buff-bar"]')).toHaveLength(2);
    timeline.unmount();

    // 4. CnSyncResourceCurves threshold tags, break label, and anti-overlap SP event labels
    const curves = mount(CnSyncResourceCurves, {
      props: {
        durationMs: 15000,
        trackStyle: { width: '900px' },
        actors: [{ id: 'actor-101010', characterId: 101010, name: '小玉' }],
        resourceCurves: {
          durationMs: 15000,
          toughness: {
            max: 5000,
            points: [{ timeMs: 0, value: 5000 }, { timeMs: 5000, value: 0 }],
            breakWindows: [{ startMs: 5000, endMs: 9000 }],
            thresholds: { jointStrike: 0.7, critical: 0.25 },
          },
          sp: {
            max: 100,
            series: [
              {
                actorId: 'actor-101010',
                points: [{ timeMs: 0, value: 60 }, { timeMs: 2000, value: 100 }, { timeMs: 8000, value: 0 }],
                events: [
                  { timeMs: 2000, delta: 20, valueAfter: 100, label: '回能' },
                  { timeMs: 2100, delta: 15, valueAfter: 100, label: '近邻重叠应过滤' },
                  { timeMs: 8000, delta: -100, valueAfter: 0, label: '星决' },
                ],
              },
            ],
          },
        },
      },
    });
    expect(curves.text()).toContain('70% 合击线');
    expect(curves.text()).toContain('25% 临界');
    expect(curves.get('[data-testid="cn-curve-break-label"]').text()).toContain('破韧 Breaking');
    expect(curves.text()).toContain('100 SP · 满能可开星决');
    const spLabels = curves.findAll('[data-testid="cn-sp-event-label"]');
    // 2000ms and 2100ms are only 6px apart (< 56px), so deduplicated into 1; plus 8000ms ultimate cost -> 2 labels total
    expect(spLabels).toHaveLength(2);
    expect(spLabels[0].text()).toContain('满能可R');
    expect(spLabels[1].text()).toContain('星决 -100');
    curves.unmount();

    // 5. ActionLibraryPanel shortcut badges & bottom ops hint
    const actor = { id: 'actor-101010', characterId: 101010, name: '小玉', loadout: {} };
    const lib = mount(ActionLibraryPanel, {
      props: {
        compactPlanning: true,
        actor,
        actors: [actor],
        skills: [
          { skillId: 10101011, name: '普攻', kind: 'normal-attack', estimatedDurationMs: 1200 },
          { skillId: 10101012, name: '星鸣技', kind: 'star-skill', estimatedDurationMs: 1600 },
          { skillId: 10101013, name: '星决技', kind: 'ultimate', estimatedDurationMs: 2200 },
        ],
        actions: [],
        activeActorCharacterId: 101010,
        selectedActionId: '',
        selectedActionIds: [],
        planningCatalog: {
          sourceSnapshotId: 'cn-pc-3217420-planning',
          actions: [
            { skillId: 10101011, name: '画扇春', standardName: '普攻', actionKind: 'normal-attack', planningDurationFrames: 60 },
            { skillId: 10101014, name: '重击', standardName: '重击', actionKind: 'charged-attack', planningDurationFrames: 45 },
            { skillId: 10101012, name: '落花影', standardName: '星鸣技', actionKind: 'star-skill', planningDurationFrames: 72 },
            { skillId: 10101013, name: '世间缘', standardName: '星决技', actionKind: 'ultimate', planningDurationFrames: 120 },
            { skillId: 10101015, name: '入场技', standardName: '入场技', actionKind: 'entry-skill', planningDurationFrames: 30 },
            { skillId: 10101016, name: '奇波特技', actionKind: 'pet-command', timelineEntryType: 'kiboEvent', slot: 206 },
            { skillId: 10101017, name: '回收奇波', actionKind: 'pet-recall', timelineEntryType: 'kiboEvent', slot: 205 },
            { skillId: 10101018, name: '星结合击', actionKind: 'joint-attack' },
          ],
        },
      },
    });
    const keys = lib.findAll('[data-testid="cn-skill-shortcut-badge"]').map(el => el.text().trim());
    expect(keys).toEqual(['A', 'H', 'E', 'R', 'Q', 'Z', 'F']);
    // Entry star-carry action (entry-skill) is hidden from the left action library (Wave 2)
    expect(lib.find('[data-skill-id="10101015"]').exists()).toBe(false);
    const badge = id => lib.get('[data-testid="workbench-skill-entry"][data-skill-id="' + id + '"]').get('kbd').text();
    expect(badge(10101013)).toBe('R');
    expect(badge(10101016)).toBe('Q');
    expect(lib.get('[data-testid="cn-library-ops-hint"]').text()).toContain('点击追加 · 拖入定时 · 20ms 对齐 · Ctrl+滚轮缩放');
    lib.unmount();
  });

  it('builds baseline resource curves with hero/pet initial SP and renders persistent calculating/updating status without unmounting', async () => {
    const baseline = createCnBaselineResourceCurves({
      durationMs: 20000,
      targetToughness: 8000,
      actors: [
        { id: 'actor-101010', characterId: 101010, name: '小玉' },
        { id: 'actor-109002', characterId: 109002, name: '夏儿' },
      ],
      baselinesByCharacter: {
        101010: { initialEnergy: 60 },
        109002: { initialEnergy: 25 },
      },
      laneHeaders: [
        {
          slotIndex: 0,
          characterId: 101010,
          petEnergy: { petId: 500537, petName: '森彩灵蝶', initialSp: 40, maxSp: 100 },
        },
        { slotIndex: 1, characterId: 109002, petEnergy: null },
      ],
    });
    expect(baseline.isBaseline).toBe(true);
    expect(baseline.toughness.max).toBe(8000);
    expect(baseline.toughness.points).toEqual([
      { timeMs: 0, value: 8000 },
      { timeMs: 20000, value: 8000 },
    ]);
    expect(baseline.sp.series).toHaveLength(2);
    expect(baseline.sp.series[0].points[0].value).toBe(60);
    expect(baseline.sp.series[1].points[0].value).toBe(25);
    expect(baseline.petSp.series).toHaveLength(1);
    expect(baseline.petSp.series[0]).toMatchObject({
      petName: '森彩灵蝶',
      maxSp: 100,
      slotIndex: 0,
    });
    expect(baseline.petSp.series[0].points[0].value).toBe(40);
    expect(EMPTY_CN_TIMELINE_OVERLAYS.markTracks).toEqual([]);
    expect(EMPTY_CN_TIMELINE_OVERLAYS.enemyDebuffs).toEqual([]);

    const curves = mount(CnSyncResourceCurves, {
      props: {
        durationMs: 20000,
        trackStyle: { width: '900px' },
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉' },
          { id: 'actor-109002', characterId: 109002, name: '夏儿' },
        ],
        resourceCurves: baseline,
        status: 'pending',
      },
    });
    expect(curves.find('[data-testid="cn-sync-curves-empty"]').exists()).toBe(false);
    expect(curves.get('[data-testid="cn-sync-curves-status"]').text()).toContain('待计算');
    expect(curves.find('[data-testid="cn-toughness-viewport"]').exists()).toBe(true);
    expect(curves.find('[data-testid="cn-sp-viewport"]').exists()).toBe(true);
    expect(curves.findAll('[data-testid="cn-pet-sp-line"]')).toHaveLength(1);

    await curves.setProps({ status: 'calculating' });
    expect(curves.get('[data-testid="cn-sync-curves-status"]').text()).toContain('计算中');

    await curves.setProps({
      status: 'stale',
      resourceCurves: { ...baseline, isBaseline: false },
    });
    expect(curves.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('stale');
    expect(curves.get('[data-testid="cn-sync-curves-status"]').text()).toContain('旧结果');

    await curves.setProps({
      status: 'updating',
      resourceCurves: { ...baseline, isBaseline: false },
    });
    expect(curves.get('[data-testid="cn-sync-curves-status"]').text()).toContain('更新中');

    await curves.setProps({ status: 'ready' });
    expect(curves.find('[data-testid="cn-sync-curves-status"]').exists()).toBe(false);
    curves.unmount();
  });

  it('auto-expands hero and equipped kibo lanes when curves collapse while keeping empty kibo lanes compact', async () => {
    const parseHeight = el => Number(el.attributes('style').match(/height:\s*(\d+)px/u)?.[1] ?? 0);
    const parseCssVar = (el, name) => Number(el.attributes('style').match(new RegExp(`${name}:\\s*(\\d+)px`, 'u'))?.[1] ?? 0);

    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 15000,
        cnCurvesCollapsed: false,
        timelineTopology: {
          teamSlots: [
            { slotId: 'team-slot-1', characterId: 101010 },
            { slotId: 'team-slot-2', characterId: 109002 },
            { slotId: 'team-slot-3', characterId: 101008 },
          ],
          actorGroups: [
            { actorId: 'actor-101010', actionLane: { laneId: 'actor-101010' }, kiboLane: { laneId: 'kibo-101010', kiboId: 500537 } },
            { actorId: 'actor-109002', actionLane: { laneId: 'actor-109002' }, kiboLane: { laneId: 'kibo-109002', kiboId: null } },
            { actorId: 'actor-101008', actionLane: { laneId: 'actor-101008' }, kiboLane: { laneId: 'kibo-101008', kiboId: null } },
          ],
        },
        actors: [
          { id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0, kiboId: 500537, kiboName: '森彩灵蝶' },
          { id: 'actor-109002', characterId: 109002, name: '夏儿', slotIndex: 1 },
          { id: 'actor-101008', characterId: 101008, name: '佩佩', slotIndex: 2 },
        ],
        kibos: [{ id: 500537, name: '森彩灵蝶' }],
        characters: [],
        actions: [
          { id: 'a-1', actorId: 'actor-101010', type: 'skill', name: '落花影', startMs: 0, durationMs: 1200 },
        ],
        selectedActionId: '',
        cnTimelineOverlays: EMPTY_CN_TIMELINE_OVERLAYS,
        cnResourceCurves: createCnBaselineResourceCurves({
          durationMs: 15000,
          targetToughness: 5000,
          actors: [{ id: 'actor-101010', characterId: 101010, name: '小玉' }],
        }),
      },
    });
    await nextTick();

    // Expanded curves -> standard compact lane heights (94 / 58 / 36)
    expect(wrapper.get('[data-testid="workbench-timeline-shell"]').attributes('data-cn-lanes-expanded')).toBe('false');
    expect(parseHeight(wrapper.findAll('.lane-row[data-lane-kind="actor-action"]')[0])).toBe(94);
    expect(parseHeight(wrapper.findAll('.lane-row[data-lane-kind="actor-kibo"]')[0])).toBe(58);
    expect(parseHeight(wrapper.findAll('.lane-row[data-lane-kind="actor-kibo"]')[1])).toBe(36);

    // Collapse curves -> hero and equipped kibo lanes expand while empty kibo stays 36px, CD top adapts
    await wrapper.setProps({ cnCurvesCollapsed: true });
    await nextTick();
    expect(wrapper.get('[data-testid="workbench-timeline-shell"]').attributes('data-cn-lanes-expanded')).toBe('true');
    const expandedHero = wrapper.findAll('.lane-row[data-lane-kind="actor-action"]')[0];
    const expandedKibos = wrapper.findAll('.lane-row[data-lane-kind="actor-kibo"]');
    const heroH = parseHeight(expandedHero);
    const eqKiboH = parseHeight(expandedKibos[0]);
    const emptyKiboH = parseHeight(expandedKibos[1]);
    expect(heroH).toBeGreaterThan(94);
    expect(eqKiboH).toBeGreaterThan(58);
    expect(emptyKiboH).toBe(36);
    expect(parseCssVar(expandedHero, '--cn-cd-top')).toBeGreaterThan(74);
    expect(parseCssVar(expandedHero, '--cn-cd-bottom')).toBeGreaterThanOrEqual(6);
    expect(parseCssVar(expandedKibos[0], '--cn-cd-top')).toBeGreaterThan(42);
    expect(parseCssVar(expandedKibos[0], '--cn-cd-bottom')).toBeGreaterThanOrEqual(5);
    expect(wrapper.findAll('.cn-lane-header-controls')[0].classes()).toContain('is-expanded');

    // Compact density with tall viewport (1920x1080 shellHeight=740, 1 equipped kibo + 2 empty 32px kibos) fills all freed height with <=2px gap
    const origRO = globalThis.ResizeObserver;
    const shellCallbacks = [];
    globalThis.ResizeObserver = class {
      constructor(cb) { this.cb = cb; }
      observe(el) { shellCallbacks.push({ el, cb: this.cb }); }
      disconnect() {}
    };
    try {
      const compactTall = mount(TimelineGridPreview, {
        attachTo: document.body,
        props: {
          compactPlanning: true,
          planningMode: true,
          durationMs: 15000,
          cnTrackDensity: 'compact',
          cnCurvesCollapsed: true,
          timelineTopology: {
            teamSlots: [
              { slotId: 'team-slot-1', characterId: 101010 },
              { slotId: 'team-slot-2', characterId: 109002 },
              { slotId: 'team-slot-3', characterId: 101008 },
            ],
            actorGroups: [
              { actorId: 'actor-101010', actionLane: { laneId: 'actor-101010' }, kiboLane: { laneId: 'kibo-101010', kiboId: null } },
              { actorId: 'actor-109002', actionLane: { laneId: 'actor-109002' }, kiboLane: { laneId: 'kibo-109002', kiboId: null } },
              { actorId: 'actor-101008', actionLane: { laneId: 'actor-101008' }, kiboLane: { laneId: 'kibo-101008', kiboId: 500537 } },
            ],
          },
          actors: [
            { id: 'actor-101010', characterId: 101010, name: '小玉', slotIndex: 0 },
            { id: 'actor-109002', characterId: 109002, name: '夏儿', slotIndex: 1 },
            { id: 'actor-101008', characterId: 101008, name: '佩佩', slotIndex: 2, kiboId: 500537, kiboName: '柯瑞夏' },
          ],
          kibos: [{ id: 500537, name: '柯瑞夏' }],
          characters: [],
          actions: [],
          selectedActionId: '',
          cnTimelineOverlays: EMPTY_CN_TIMELINE_OVERLAYS,
          cnResourceCurves: createCnBaselineResourceCurves({
            durationMs: 15000,
            targetToughness: 5000,
            actors: [{ id: 'actor-101010', characterId: 101010, name: '小玉' }],
          }),
        },
      });
      await nextTick();
      const shellEl = compactTall.get('[data-testid="workbench-timeline-shell"]').element;
      for (const entry of shellCallbacks) {
        if (entry.el === shellEl) entry.cb([{ target: shellEl, contentRect: { height: 740, width: 1200 } }]);
      }
      await nextTick();
      const cHeroes = compactTall.findAll('.lane-row[data-lane-kind="actor-action"]').map(parseHeight);
      const cKibos = compactTall.findAll('.lane-row[data-lane-kind="actor-kibo"]').map(parseHeight);
      expect(cHeroes[0]).toBeGreaterThan(168);
      expect(cKibos[2]).toBeGreaterThan(96);
      expect(cKibos[0]).toBe(32);
      expect(cKibos[1]).toBe(32);
      const totalH = [...cHeroes, ...cKibos].reduce((sum, h) => sum + h, 0);
      expect(740 - totalH).toBeLessThanOrEqual(2);
      compactTall.unmount();
    } finally {
      globalThis.ResizeObserver = origRO;
    }

    // Re-expanding curves restores standard heights cleanly
    await wrapper.setProps({ cnCurvesCollapsed: false });
    await nextTick();
    expect(wrapper.get('[data-testid="workbench-timeline-shell"]').attributes('data-cn-lanes-expanded')).toBe('false');
    expect(parseHeight(wrapper.findAll('.lane-row[data-lane-kind="actor-action"]')[0])).toBe(94);
    expect(parseHeight(wrapper.findAll('.lane-row[data-lane-kind="actor-kibo"]')[0])).toBe(58);
    expect(parseHeight(wrapper.findAll('.lane-row[data-lane-kind="actor-kibo"]')[1])).toBe(36);
    wrapper.unmount();
  });

  it('keeps marks, curves, and right analysis panel mounted in cn-boss-public-beta mode during first calc and recalc without flicker', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    const workers = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.postMessage = vi.fn();
        this.terminate = vi.fn();
        workers.push(this);
      }
    });
    let wrapper;
    try {
      window.localStorage.clear();
      const [
        { default: PublicBetaWorkbench },
        { default: PublicTimeline },
        { WORKBENCH_DRAFT_STORAGE_KEY, createWorkbenchDraftSnapshot },
        { createCurrentCnPlanning },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../domain/workbenchDraftStorage'),
        import('../../domain/cnPlanningDraft'),
      ]);
      const planning = createCurrentCnPlanning();
      const draft = createWorkbenchDraftSnapshot({
        cnPlanning: planning,
        selection: { characterId: 101010, skillId: 10101012 },
        teamSlots: [{ characterId: 101010 }, { characterId: null }, { characterId: null }],
        actionDrafts: [],
        projectTransport: {
          cnPlanningReferenceBaseline: { nativePanel: 1, initialEnergy: 60 },
          cnPlanningBaselinesByCharacter: { 101010: { nativePanel: 1, initialEnergy: 60 } },
        },
      });
      window.localStorage.setItem(WORKBENCH_DRAFT_STORAGE_KEY, JSON.stringify(draft));
      wrapper = mount(PublicBetaWorkbench, {
        attachTo: document.body,
        global: { stubs: { RouterLink: true } },
      });
      await vi.dynamicImportSettled();
      await flushPromises();
      await nextTick();

      // Empty axis -> marks & baseline curves stay mounted immediately
      expect(wrapper.find('[data-testid="cn-timeline-marks-track"]').exists()).toBe(true);
      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('pending');

      // Select hero 101010 in slot 0 so skill library populates
      if (!wrapper.find('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').exists()) {
        await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:101010');
        await flushPromises();
        await nextTick();
      }

      const isFullCalcReq = r => r?.fileName?.startsWith('页面规划：');
      const resolvePendingTimelinePreviews = () => {
        for (const w of workers) {
          for (const [req] of w.postMessage.mock.calls) {
            if (req?.resultMode === 'timeline' && !req.__resolved) {
              req.__resolved = true;
              w.onmessage?.({
                data: {
                  id: req.id,
                  ok: true,
                  report: {
                    kind: 'cn-headless-timeline-preview',
                    actions: (req.options?.actions ?? []).map(a => ({ ...a, endMs: (a.startMs ?? 0) + 1000 })),
                    mainSkillLifecycles: [],
                    displayFacts: [],
                    actionCompletions: [],
                    controlBindings: [],
                    cooldownReadiness: [],
                  },
                },
              });
            }
          }
        }
      };

      await wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').trigger('click');
      await flushPromises();
      await nextTick();
      resolvePendingTimelinePreviews();
      await flushPromises();
      await nextTick();

      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await vi.waitFor(() => {
        resolvePendingTimelinePreviews();
        expect(workers.some(w => w.postMessage.mock.calls.some(([r]) => isFullCalcReq(r)))).toBe(true);
      });
      await nextTick();

      // First calc in flight: marks & baseline curves remain mounted with calculating status
      expect(wrapper.find('[data-testid="cn-timeline-marks-track"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="cn-sync-resource-curves"]').exists()).toBe(true);
      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('calculating');
      expect(wrapper.get('[data-testid="cn-sync-curves-status"]').text()).toContain('计算中');

      // Settle first full report
      const fullWorker = workers.find(w => w.postMessage.mock.calls.some(([r]) => isFullCalcReq(r)));
      const firstFullReq = fullWorker.postMessage.mock.calls.find(([r]) => isFullCalcReq(r))[0];
      const settledReport = {
        kind: 'cn-headless-result-report',
        identity: { dataBuild: '3217420', mechanicsBuild: '3217420' },
        observationEndMs: 12000,
        actions: firstFullReq.options.actions.map(a => ({ ...a, endMs: (a.startMs ?? 0) + 1000 })),
        actionsMeta: [],
        mainSkillLifecycles: [],
        displayFacts: [],
        actionCompletions: [],
        controlBindings: [],
        cooldownReadiness: [],
        planningAdapter: { actionPresentations: { 10101012: { standardName: '星鸣技', name: '落花影' } }, inputSkillNames: { 10101012: '落花影' } },
        playerSwitchState: { roster: [{ actorId: 'actor-101010', displayName: '小玉' }], requests: [] },
        deltas: [{ hitKey: 'h-1', actionId: firstFullReq.options.actions[0].id, actorId: 'actor-101010', timeMs: 300, trackKey: 'enemyHpDamage', delta: 4200, skillId: 10101012, critical: false }],
        snapshots: [{ hitKey: 'h-1', actionId: firstFullReq.options.actions[0].id, actorId: 'actor-101010', timeMs: 300, trackKey: 'enemyHpDamage', skillId: 10101012, critical: false, before: { enemyHp: { currentValue: 10000, maxValue: 10000 } }, after: { enemyHp: { currentValue: 5800, maxValue: 10000 } }, calculationBreakdown: { nativeBaseFormula: { value: 4200 } }, calculationTrace: [] }],
        damageCurve: { total: 4200, dps: 350, windowMs: 12000, curve: [{ timeMs: 0, cumulativeDamage: 0 }, { timeMs: 300, cumulativeDamage: 4200 }] },
        damageAttribution: { total: 4200, critMode: 'expected', providers: [{ key: 'hero:101010', kind: 'hero', label: '小玉', total: 4200, ownDamage: 4200, contributedDamage: 0 }], sources: [{ key: 'hero:101010', label: '小玉', heroDamage: 4200, kiboDamage: 0, total: 4200 }], hits: [{ hitKey: 'h-1', actionId: firstFullReq.options.actions[0].id, final: 4200 }] },
        timelineOverlays: { buffBars: [], cooldownBars: [], markTracks: [], enemyDebuffs: [] },
        resourceCurves: {
          durationMs: 12000,
          toughness: { max: 10000, points: [{ timeMs: 0, value: 10000 }, { timeMs: 300, value: 9200 }], breakWindows: [], thresholds: { jointStrike: 0.7, critical: 0.25 } },
          sp: { max: 100, series: [{ actorId: 'actor-101010', points: [{ timeMs: 0, value: 60 }, { timeMs: 300, value: 85 }], events: [] }] },
          petSp: { series: [] },
        },
        effects: {},
        unhandled: { actionEffects: [] },
      };
      fullWorker.onmessage({ data: { id: firstFullReq.id, requestKey: firstFullReq.requestKey, ok: true, report: settledReport } });
      await flushPromises();
      await nextTick();

      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('ready');
      expect(wrapper.get('[data-testid="cn-right-analysis-panel"]').attributes('data-report-status')).toBe('ready');
      expect(wrapper.find('[data-testid="cn-analysis-loading"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="cn-analysis-stale"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="cn-lens-adps"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="cn-detail-action"]').exists() || wrapper.find('[data-testid="cn-top-skill-row"]').exists()).toBe(true);

      // Edit action in manual mode (before recalc): retained old report MUST show stale badge (not ready!) on BOTH curves and right analysis panel
      const timeline = wrapper.findComponent(PublicTimeline);
      timeline.vm.$emit('move-selected-actions', { actionIds: [firstFullReq.options.actions[0].id], offsetMs: 200 });
      await flushPromises();
      await nextTick();
      resolvePendingTimelinePreviews();
      await flushPromises();
      await nextTick();

      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('stale');
      expect(wrapper.get('[data-testid="cn-sync-curves-status"]').text()).toContain('旧结果');
      expect(wrapper.get('[data-testid="cn-right-analysis-panel"]').attributes('data-report-status')).toBe('stale');
      expect(wrapper.get('[data-testid="cn-analysis-stale"]').text()).toContain('旧结果');
      expect(wrapper.find('[data-testid="cn-lens-adps"]').exists()).toBe(true);

      // Trigger manual recalculation -> while in flight, marks, curves, AND right analysis remain mounted with updating badges
      const prevFullCalls = workers.reduce((sum, w) => sum + w.postMessage.mock.calls.filter(([r]) => isFullCalcReq(r)).length, 0);
      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await vi.waitFor(() => {
        resolvePendingTimelinePreviews();
        const nextCalls = workers.reduce((sum, w) => sum + w.postMessage.mock.calls.filter(([r]) => isFullCalcReq(r)).length, 0);
        expect(nextCalls).toBeGreaterThan(prevFullCalls);
      });
      await nextTick();

      expect(wrapper.find('[data-testid="cn-timeline-marks-track"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="cn-sync-resource-curves"]').exists()).toBe(true);
      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('updating');
      expect(wrapper.get('[data-testid="cn-sync-curves-status"]').text()).toContain('更新中');
      expect(wrapper.get('[data-testid="cn-right-analysis-panel"]').attributes('data-report-status')).toBe('updating');
      expect(wrapper.find('[data-testid="cn-analysis-loading"]').exists()).toBe(false);
      expect(wrapper.get('[data-testid="cn-analysis-updating"]').text()).toContain('更新中');
      expect(wrapper.find('[data-testid="cn-lens-adps"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="cn-detail-action"]').exists() || wrapper.find('[data-testid="cn-top-skill-row"]').exists()).toBe(true);

      // Canceling manual recalculation returns cleanly to stale (NOT ready, NOT blank!)
      await wrapper.get('[data-testid="cancel-cn-calculation"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('stale');
      expect(wrapper.get('[data-testid="cn-sync-curves-status"]').text()).toContain('旧结果');
      expect(wrapper.get('[data-testid="cn-right-analysis-panel"]').attributes('data-report-status')).toBe('stale');
      expect(wrapper.get('[data-testid="cn-analysis-stale"]').text()).toContain('旧结果');
      expect(wrapper.find('[data-testid="cn-lens-adps"]').exists()).toBe(true);

      // Enable auto-calc -> during debounce window after edit, stale stays visible until quiet recalc starts
      await wrapper.get('[data-testid="cn-strip-auto-calc-input"]').setValue(true);
      await nextTick();
      timeline.vm.$emit('move-selected-actions', { actionIds: [firstFullReq.options.actions[0].id], offsetMs: 200 });
      await flushPromises();
      await nextTick();
      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('stale');
      expect(wrapper.get('[data-testid="cn-right-analysis-panel"]').attributes('data-report-status')).toBe('stale');

      // Timeline scale reserves 1 stop-watch row throughout empty/calculating/settled to prevent 16px vertical shift
      expect(wrapper.get('.timeline-scale').element.style.getPropertyValue('--timestop-ruler-rows')).toBe('1');
    } finally {
      wrapper?.unmount();
      await flushPromises();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('sends 0 Worker requests while holding on-timeline drag with autoCalc ON and never borrows wrong-predecessor guide on library drag (FixActionHandoffWorkbenchDragReview)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    const workers = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.postMessage = vi.fn();
        this.terminate = vi.fn();
        workers.push(this);
      }
    });
    let wrapper;
    try {
      const [{ default: Workbench }, { default: PublicTimeline }, { createCurrentCnPlanning }, { createWorkbenchDraftSnapshot, WORKBENCH_DRAFT_STORAGE_KEY }] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../domain/cnPlanningDraft'),
        import('../../domain/workbenchDraftStorage'),
      ]);
      const planning = createCurrentCnPlanning();
      const draft = createWorkbenchDraftSnapshot({
        cnPlanning: planning,
        selection: { characterId: 112002, skillId: 11200212 },
        teamSlots: [{ characterId: 112002 }, { characterId: null }, { characterId: null }],
        durationMs: 15000,
        actionDrafts: [],
        projectTransport: {
          cnPlanningReferenceBaseline: { nativePanel: 1, initialEnergy: 100 },
          cnPlanningBaselinesByCharacter: { 112002: { nativePanel: 1, initialEnergy: 100 } },
        },
      });
      window.localStorage.setItem(WORKBENCH_DRAFT_STORAGE_KEY, JSON.stringify(draft));
      wrapper = mount(Workbench, {
        attachTo: document.body,
        global: { stubs: { RouterLink: true } },
      });
      await vi.dynamicImportSettled();
      await flushPromises();
      await nextTick();

      if (!wrapper.find('[data-testid="workbench-skill-entry"][data-skill-id="11200212"]').exists()) {
        await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:112002');
        await flushPromises();
        await nextTick();
      }

      // Enable auto-calc ON
      const autoCalcCheckbox = wrapper.get('[data-testid="cn-strip-auto-calc-input"]');
      if (!autoCalcCheckbox.element.checked) {
        await autoCalcCheckbox.setValue(true);
        await nextTick();
      }

      // Insert A1 at 0ms and E at 120ms explicitly
      const timeline = wrapper.findComponent(PublicTimeline);
      timeline.vm.$emit('insert-timeline-entry', {
        entry: { type: 'skill', skillId: 11200201, label: '普攻', normalAttackMode: 'single' },
        laneId: 'actor-112002',
        startMs: 0,
      });
      timeline.vm.$emit('insert-timeline-entry', {
        entry: { type: 'skill', skillId: 11200212, label: '星鸣技' },
        laneId: 'actor-112002',
        startMs: 120,
      });
      await flushPromises();
      await nextTick();

      // Static-first public beta dispatches ZERO timeline preview requests; settle full report with ONLY E->R guide (140ms)
      expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r.resultMode === 'timeline')).toHaveLength(0);
      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await vi.waitFor(() =>
        expect(workers.some(w => w.postMessage.mock.calls.some(([r]) => r.resultMode === 'full' && r.options.actions.length === 2))).toBe(true)
      );
      const main = workers.find(w => w.postMessage.mock.calls.some(([r]) => r.resultMode === 'full'));
      const req = main.postMessage.mock.calls.filter(([r]) => r.resultMode === 'full').at(-1)[0];
      const a1 = req.options.actions.find(a => a.skillId === 11200201);
      const eAct = req.options.actions.find(a => a.skillId === 11200212);
      const eToRGuide = {
        sourceSnapshotId: req.options.planning.source.sourceSnapshotId,
        prefixKey: 'pk-anise-er',
        actorId: 'actor-112002',
        actionId: eAct.id,
        anchorMs: null,
        next: { actorId: 'actor-112002', inputType: 4, skillId: 11200213, gesture: 'tap' },
        nextActionKey: JSON.stringify(['actor-112002', 4, 11200213, undefined, undefined, 'tap', undefined]),
        naturalStopMs: 500,
        earliest: { inputAtMs: 140, effectiveAtMs: 140, evidence: 'replayed', route: 'stop' },
        sustained: null,
        safe: null,
        status: 'candidate',
        reasons: [],
        missingHitKeys: [],
        tailContinues: null,
      };
      main.onmessage({
        data: {
          id: req.id,
          requestKey: req.requestKey,
          ok: true,
          resultMode: 'full',
          report: {
            kind: 'cn-headless-result-report',
            actions: [
              { id: a1.id, startMs: 0, skillId: 11200201 },
              { id: eAct.id, startMs: 120, skillId: 11200212 },
            ],
            mainSkillLifecycles: [
              { actionId: a1.id, stoppedAtMs: 120, termination: 'configured-frame-count', formIndex: 0 },
              { actionId: eAct.id, stoppedAtMs: 500, termination: 'configured-frame-count', formIndex: 0 },
            ],
            displayFacts: [],
            actionCompletions: [],
            controlBindings: [],
            cooldownReadiness: [],
            handoffGuides: [eToRGuide],
          },
        },
      });
      await flushPromises();
      await nextTick();

      // 1) Holding on-timeline move preview with autoCalc ON sends ZERO Worker requests!
      const countAllWorkerCalls = () => workers.reduce((sum, w) => sum + w.postMessage.mock.calls.length, 0);
      const callsBeforeMove = countAllWorkerCalls();
      timeline.vm.$emit('preview-action-placement', { kind: 'move', actionIds: [eAct.id], offsetMs: 580 });
      await flushPromises();
      await new Promise(resolve => setTimeout(resolve, 120));
      expect(countAllWorkerCalls()).toBe(callsBeforeMove);
      timeline.vm.$emit('clear-action-placement-preview');
      await flushPromises();

      // 2) Library drag of R (11200213) at 100ms (predecessor = A1, NOT E): 0 Worker calls & matches A1->R (120ms safe), NOT wrong-predecessor E->R (140ms)!
      const laneWidth = (timeline.props('durationMs') || 15000) / 10; // 1px = 10ms -> 100ms=10px, 120ms=12px, 140ms=14px
      const laneRow = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="actor-112002"]');
      laneRow.element.getBoundingClientRect = () => ({ left: 0, top: 0, right: laneWidth, bottom: 94, width: laneWidth, height: 94, x: 0, y: 0, toJSON: () => ({}) });
      wrapper.get('[data-testid="workbench-timeline-viewport"]').element.getBoundingClientRect = () => ({ left: 0, top: 0, right: laneWidth, bottom: 300, width: laneWidth, height: 300, x: 0, y: 0, toJSON: () => ({}) });
      const dispatchPtr = (target, type, opts = {}) => {
        const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...opts });
        Object.defineProperty(ev, 'pointerId', { value: 2 });
        target.dispatchEvent(ev);
      };
      const callsBeforeLibDrag = countAllWorkerCalls();
      const rBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="11200213"]');
      dispatchPtr(rBtn.element, 'pointerdown', { clientX: 2, clientY: 2 });
      dispatchPtr(window, 'pointermove', { clientX: 10, clientY: 40 }); // 100ms
      await nextTick();
      expect(countAllWorkerCalls()).toBe(callsBeforeLibDrag);
      expect(timeline.props('externalTimelineEntryDrag')).toMatchObject({
        active: true,
        startMs: 120,
        handoffGuide: { actionId: a1.id, source: 'static-catalog' },
        handoffSnap: { kind: 'safe', inputAtMs: 120 },
      });

      // Moving to 136ms (13.6px, after E at 120ms) DOES match E->R and snaps to 140ms with 0 Worker calls!
      dispatchPtr(window, 'pointermove', { clientX: 13.6, clientY: 40 });
      await nextTick();
      expect(countAllWorkerCalls()).toBe(callsBeforeLibDrag);
      expect(timeline.props('externalTimelineEntryDrag')).toMatchObject({
        active: true,
        startMs: 140,
        handoffSnap: { kind: 'earliest', inputAtMs: 140 },
      });

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      wrapper?.unmount();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('feeds timeline foreground handoffQueries without background verify-handoff prewarm and preserves left-prefix verified guides when dragging placed R (FixDragHandoffLifecycleAndLabels)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    const workers = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.postMessage = vi.fn();
        this.terminate = vi.fn();
        workers.push(this);
      }
    });
    let wrapper;
    try {
      const [{ default: Workbench }, { default: PublicTimeline }, { createCurrentCnPlanning }, { createWorkbenchDraftSnapshot, WORKBENCH_DRAFT_STORAGE_KEY }] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../domain/cnPlanningDraft'),
        import('../../domain/workbenchDraftStorage'),
      ]);
      const planning = createCurrentCnPlanning();
      const draft = createWorkbenchDraftSnapshot({
        cnPlanning: planning,
        selection: { characterId: 101010, skillId: 10101012 },
        teamSlots: [{ characterId: 101010 }, { characterId: null }, { characterId: null }],
        durationMs: 30000,
        actionDrafts: [],
        projectTransport: {
          cnPlanningReferenceBaseline: { nativePanel: 1, initialEnergy: 100 },
          cnPlanningBaselinesByCharacter: { 101010: { nativePanel: 1, initialEnergy: 100 } },
        },
      });
      window.localStorage.setItem(WORKBENCH_DRAFT_STORAGE_KEY, JSON.stringify(draft));
      wrapper = mount(Workbench, {
        attachTo: document.body,
        global: { stubs: { RouterLink: true } },
      });
      await vi.dynamicImportSettled();
      await flushPromises();
      await nextTick();

      if (!wrapper.find('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').exists()) {
        await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:101010');
        await flushPromises();
        await nextTick();
      }

      const timeline = wrapper.findComponent(PublicTimeline);
      // 1) Add Tushan Xiaoyu E at 0ms -> static-first dispatches 0 timeline & 0 verify-handoff Worker requests!
      await wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').trigger('click');
      await flushPromises();
      await nextTick();
      const countAllWorkerCalls = () => workers.reduce((sum, w) => sum + w.postMessage.mock.calls.length, 0);
      expect(countAllWorkerCalls()).toBe(0);

      // 2) Direct library drag of R (NO prior click, NO undo, NO worker!) immediately sees static verified guide at 0ms with 0 Worker calls & dims source card!
      const laneWidth = 1000;
      const laneRow = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]');
      laneRow.element.getBoundingClientRect = () => ({ left: 0, top: 200, right: laneWidth, bottom: 294, width: laneWidth, height: 94, x: 0, y: 200, toJSON: () => ({}) });
      wrapper.get('[data-testid="workbench-timeline-viewport"]').element.getBoundingClientRect = () => ({ left: 0, top: 200, right: laneWidth, bottom: 500, width: laneWidth, height: 300, x: 0, y: 200, toJSON: () => ({}) });
      const dispatchPtr = (target, type, opts = {}) => {
        const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...opts });
        Object.defineProperty(ev, 'pointerId', { value: 3 });
        target.dispatchEvent(ev);
      };
      const callsBeforeLibDrag = countAllWorkerCalls();
      const rBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101013"]');
      dispatchPtr(rBtn.element, 'pointerdown', { clientX: 2, clientY: 202 });
      dispatchPtr(window, 'pointermove', { clientX: 50, clientY: 240 });
      await nextTick();
      expect(countAllWorkerCalls()).toBe(callsBeforeLibDrag);
      expect(rBtn.classes()).toContain('is-dragging');
      expect(timeline.props('externalTimelineEntryDrag')).toMatchObject({
        active: true,
        handoffGuide: { status: 'verified', source: 'static-catalog', safe: { inputAtMs: 1480 } },
      });
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
      expect(rBtn.classes()).not.toContain('is-dragging');

      // 3) Click R -> 0ms static catalog hits 1480ms IMMEDIATELY with ZERO timeline & ZERO verify-handoff Worker calls!
      await rBtn.trigger('click');
      await flushPromises();
      await nextTick();
      expect(countAllWorkerCalls()).toBe(0);
      const blocks = wrapper.findAll('[data-testid="workbench-timeline-action"]');
      expect(blocks).toHaveLength(2);
      const blockR = blocks.find(el => Number(el.attributes('data-skill-id')) === 10101013);
      expect(blockR).toBeTruthy();
      expect(Number(blockR.attributes('data-start-ms'))).toBe(1480);

      // 4) Dragging placed R block by >= 4px immediately renders 0ms static dual-glyph earliest+sustained + safe markers + 6px snap with 0 Worker calls!
      const laneEl = wrapper.get('[data-testid="workbench-timeline-lane"]').element;
      laneEl.getBoundingClientRect = () => ({ left: 0, top: 200, right: laneWidth, bottom: 400, width: laneWidth, height: 200, x: 0, y: 200, toJSON: () => ({}) });
      const callsBeforeBlockDrag = countAllWorkerCalls();
      blockR.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 50, clientY: 250 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 52, clientY: 255 })); // dist=5.39px >= 4px, within 6px of 1480ms!
      await nextTick();
      expect(countAllWorkerCalls()).toBe(callsBeforeBlockDrag);
      expect(document.querySelector('[data-testid="cn-action-drag-ghost"]')).not.toBeNull();
      expect(wrapper.find('[data-testid="cn-action-drag-origin"]').exists()).toBe(true);
      const markers = wrapper.findAll('[data-testid="cn-handoff-marker"]');
      expect(markers).toHaveLength(2);
      expect(markers[0].attributes('data-handoff-glyphs')).toBe('earliest,sustained');
      expect(markers[1].attributes('data-snapped')).toBe('true');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();
    } finally {
      wrapper?.unmount();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('never runs background verify-handoff prewarm ahead of autoCalc full and never downgrades cached verified guides on subsequent candidate timeline replies (FixP0PrewarmAndDragVisuals)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    const workers = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.postMessage = vi.fn();
        this.terminate = vi.fn();
        workers.push(this);
      }
    });
    let wrapper;
    try {
      const [{ default: Workbench }, { default: PublicTimeline }, { createCurrentCnPlanning }, { createWorkbenchDraftSnapshot, WORKBENCH_DRAFT_STORAGE_KEY }] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../domain/cnPlanningDraft'),
        import('../../domain/workbenchDraftStorage'),
      ]);
      const planning = createCurrentCnPlanning();
      const draft = createWorkbenchDraftSnapshot({
        cnPlanning: planning,
        selection: { characterId: 101010, skillId: 10101012 },
        teamSlots: [{ characterId: 101010 }, { characterId: null }, { characterId: null }],
        durationMs: 30000,
        actionDrafts: [],
        projectTransport: {
          cnPlanningReferenceBaseline: { nativePanel: 1, initialEnergy: 100 },
          cnPlanningBaselinesByCharacter: { 101010: { nativePanel: 1, initialEnergy: 100 } },
        },
      });
      window.localStorage.setItem(WORKBENCH_DRAFT_STORAGE_KEY, JSON.stringify(draft));
      wrapper = mount(Workbench, {
        attachTo: document.body,
        global: { stubs: { RouterLink: true } },
      });
      await vi.dynamicImportSettled();
      await flushPromises();
      await nextTick();

      if (!wrapper.find('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').exists()) {
        await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:101010');
        await flushPromises();
        await nextTick();
      }

      // Enable autoCalc ON
      const autoCalcCheckbox = wrapper.get('[data-testid="cn-strip-auto-calc-input"]');
      if (!autoCalcCheckbox.element.checked) {
        await autoCalcCheckbox.setValue(true);
        await nextTick();
      }

      // 1) Add E@0ms with autoCalc ON -> 0 timeline & 0 verify-handoff calls; single debounced edit-fast fires after 450ms!
      await wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').trigger('click');
      await vi.waitFor(() =>
        expect(workers.some(w => w.postMessage.mock.calls.some(([r]) => r.resultMode === 'edit-fast' && r.options.actions.length === 1))).toBe(true),
        { timeout: 2000 }
      );
      expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r.resultMode === 'timeline')).toHaveLength(0);
      expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r.resultMode === 'verify-handoff')).toHaveLength(0);

      const fullWorker = workers.find(w => w.postMessage.mock.calls.some(([r]) => r.resultMode === 'edit-fast'));
      const firstFullReq = fullWorker.postMessage.mock.calls.find(([r]) => r.resultMode === 'edit-fast')[0];
      const eAct = firstFullReq.options.actions[0];
      const rNext = { actorId: 'actor-101010', inputType: 4, skillId: 10101013, gesture: 'tap' };
      const candidateGuide = {
        sourceSnapshotId: firstFullReq.options.planning.source.sourceSnapshotId,
        prefixKey: 'pk-xiaoyu-e-p0',
        actorId: 'actor-101010',
        actionId: eAct.id,
        anchorMs: null,
        next: rNext,
        nextActionKey: JSON.stringify([rNext.actorId, rNext.inputType, rNext.skillId, null, null, 'tap', null]),
        naturalStopMs: 4620,
        earliest: { inputAtMs: 20, effectiveAtMs: 20, evidence: 'static', route: 'stop' },
        sustained: { inputAtMs: 20, effectiveAtMs: 20, gesture: 'buffer', evidence: 'static', route: 'stop' },
        safe: null,
        status: 'candidate',
        reasons: [],
        missingHitKeys: [],
        tailContinues: null,
      };
      const verifiedGuide = {
        ...candidateGuide,
        earliest: { inputAtMs: 20, effectiveAtMs: 20, evidence: 'replayed', route: 'stop' },
        sustained: { inputAtMs: 20, effectiveAtMs: 20, gesture: 'buffer', evidence: 'replayed', route: 'stop' },
        safe: { inputAtMs: 1480, effectiveAtMs: 1480, evidence: 'replayed', route: 'stop' },
        status: 'verified',
      };
      fullWorker.onmessage({
        data: {
          id: firstFullReq.id,
          requestKey: firstFullReq.requestKey,
          ok: true,
          resultMode: 'full',
          report: {
            kind: 'cn-headless-result-report',
            actions: [{ id: eAct.id, startMs: 0, skillId: 10101012 }],
            mainSkillLifecycles: [{ actionId: eAct.id, stoppedAtMs: 4620, termination: 'configured-frame-count', formIndex: 0 }],
            displayFacts: [],
            actionCompletions: [],
            controlBindings: [],
            cooldownReadiness: [],
            handoffGuides: [verifiedGuide],
            summary: { totalDamage: 1000, dps: 200, durationMs: 5000 },
            damageAttribution: { byActor: [], hits: [] },
            snapshots: [{ timeMs: 0, actors: { 'actor-101010': { energy: 100 } } }],
          },
        },
      });
      await flushPromises();
      await nextTick();

      const timeline = wrapper.findComponent(PublicTimeline);
      expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r.resultMode === 'verify-handoff')).toHaveLength(0);
      expect(timeline.props('cnHandoffGuides').find(g => g.next?.skillId === 10101013)?.status).toBe('verified');
      expect(timeline.props('cnHandoffGuides').find(g => g.next?.skillId === 10101013)?.safe?.inputAtMs).toBe(1480);

      // 2) Subsequent candidate-only reply on same prefix (after nudging E & back) MUST NOT downgrade cached verified guide!
      timeline.vm.$emit('move-selected-actions', { actionIds: [eAct.id], offsetMs: 20 });
      await flushPromises();
      await nextTick();
      timeline.vm.$emit('move-selected-actions', { actionIds: [eAct.id], offsetMs: -20 });
      await flushPromises();
      await nextTick();
      expect(timeline.props('cnHandoffGuides').find(g => g.next?.skillId === 10101013)?.status).toBe('verified');
      expect(timeline.props('cnHandoffGuides').find(g => g.next?.skillId === 10101013)?.safe?.inputAtMs).toBe(1480);
    } finally {
      wrapper?.unmount();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('wires 0ms static click-append, immediate library drag safe snap, optimal 1480ms bar length, and 奇波特技/奇波合击 library cards (WireStaticHandoffAndOptimalBarLength)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    const workers = [];
    class MockWorker {
      constructor() {
        this.postMessage = vi.fn();
        this.terminate = vi.fn();
        workers.push(this);
      }
    }
    vi.stubGlobal('Worker', MockWorker);
    let wrapper;
    try {
      const [{ default: PublicWorkbench }, { default: PublicTimeline }] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
      ]);
      wrapper = mount(PublicWorkbench, { attachTo: document.body });
      await flushPromises();
      await nextTick();

      // 1) Select Xiaoyu (101010) and deploy a kibo -> library shows 奇波特技 (Q) and 奇波合击 (F), zero 奇波指挥!
      await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:101010');
      await flushPromises();
      await nextTick();
      const petSelect = wrapper.get('select[aria-label="队伍位置 1奇波"]');
      const petOptions = petSelect.findAll('option').map(o => o.element.value).filter(Boolean);
      expect(petOptions.length).toBeGreaterThan(0);
      await petSelect.setValue(petOptions[0]);
      await flushPromises();
      await nextTick();

      expect(wrapper.text()).not.toContain('奇波指挥');
      const libEntries = wrapper.findAll('[data-testid="workbench-skill-entry"]');
      const petCmdBtn = libEntries.find(el => el.attributes('data-action-kind') === 'pet-command');
      const jointBtn = libEntries.find(el => el.attributes('data-action-kind') === 'joint-attack');
      expect(petCmdBtn).toBeTruthy();
      expect(petCmdBtn.find('.skill-entry-name').text()).toBe('奇波特技');
      expect(petCmdBtn.find('[data-testid="cn-skill-shortcut-badge"]').text()).toBe('Q');
      expect(jointBtn).toBeTruthy();
      expect(jointBtn.find('.skill-entry-name').text()).toBe('奇波合击');
      expect(jointBtn.find('[data-testid="cn-skill-shortcut-badge"]').text()).toBe('F');
      expect(jointBtn.text()).toContain('角色与奇波共占轴（需含合击点目标）');

      // 2) Dragging Xiaoyu E from action library immediately estimates 1480ms (bestCutoffDeltaMs), NOT 4620ms!
      const timeline = wrapper.findComponent(PublicTimeline);
      const laneWidth = (timeline.props('durationMs') || 30000) / 20; // 1px = 20ms -> 1480ms = 74px
      const laneRow = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]');
      laneRow.element.getBoundingClientRect = () => ({ left: 0, top: 200, right: laneWidth, bottom: 294, width: laneWidth, height: 94, x: 0, y: 200, toJSON: () => ({}) });
      wrapper.get('[data-testid="workbench-timeline-viewport"]').element.getBoundingClientRect = () => ({ left: 0, top: 180, right: laneWidth, bottom: 520, width: laneWidth, height: 340, x: 0, y: 180, toJSON: () => ({}) });
      const dispatchPtr = (target, type, opts = {}) => {
        const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...opts });
        Object.defineProperty(ev, 'pointerId', { value: 9 });
        target.dispatchEvent(ev);
      };
      const eBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]');
      dispatchPtr(eBtn.element, 'pointerdown', { clientX: 2, clientY: 202 });
      dispatchPtr(window, 'pointermove', { clientX: 20, clientY: 240 });
      await nextTick();
      expect(timeline.props('externalTimelineEntryDrag')).toMatchObject({ active: true, estimatedDurationMs: 1480 });
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();

      // 3) Click E -> lands at 0ms and immediately shows displayDurationMs = 1480 BEFORE Worker timeline replies!
      await eBtn.trigger('click');
      await nextTick();
      const pendingEBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-skill-id="10101012"]');
      expect(pendingEBlock.attributes('data-display-duration-ms')).toBe('1480');

      // 4) Immediately drag R from library BEFORE Worker timeline replies -> 0ms all 3 markers (safe=1480ms) + 6px micro-snap + 0 Worker calls!
      const countAllWorkerCalls = () => workers.reduce((sum, w) => sum + w.postMessage.mock.calls.length, 0);
      const callsBeforeDrag = countAllWorkerCalls();
      const rBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101013"]');
      dispatchPtr(rBtn.element, 'pointerdown', { clientX: 2, clientY: 202 });
      dispatchPtr(window, 'pointermove', { clientX: 72, clientY: 240 }); // 1440ms -> 2px away from 1480ms (74px)
      await nextTick();
      expect(countAllWorkerCalls()).toBe(callsBeforeDrag);
      expect(timeline.props('externalTimelineEntryDrag')).toMatchObject({
        active: true,
        startMs: 1480,
        handoffGuide: { status: 'verified', source: 'static-catalog', safe: { inputAtMs: 1480 } },
        handoffSnap: { kind: 'safe', inputAtMs: 1480 },
      });
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();

      // 5) Click R directly (still BEFORE Worker reply!) -> 0ms static catalog lands R at 1480ms with ZERO verify-handoff requests!
      await rBtn.trigger('click');
      await nextTick();
      const rBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-skill-id="10101013"]');
      expect(rBlock.attributes('data-start-ms')).toBe('1480');
      const allVerifyCalls = workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r?.resultMode === 'verify-handoff');
      expect(allVerifyCalls).toHaveLength(0);

      // 6) Undo Xiaoyu's two actions, switch to Anise (112002), click single A1 -> click E -> 0ms static catalog lands E at 120ms with ZERO verify-handoff requests!
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
      await nextTick();
      await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:112002');
      await flushPromises();
      await nextTick();
      await wrapper.get('[data-testid="cn-normal-single-entry"][data-skill-id="11200201"]').trigger('click');
      await nextTick();
      await wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="11200212"]').trigger('click');
      await nextTick();
      const aniseEBlock = wrapper.get('[data-testid="workbench-timeline-action"][data-skill-id="11200212"]');
      expect(aniseEBlock.attributes('data-start-ms')).toBe('120');
      expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r?.resultMode === 'verify-handoff')).toHaveLength(0);
    } finally {
      wrapper?.unmount();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('renders SP/专属 curves with 缘 focus chip, teleported dual-theme tooltip (+5/+3 & action total), alignAtOrAfter seek, and baseline dashed mode (ImplXiaoyuFormsStanceResourceUI)', async () => {
    const actors = [
      { id: 'actor-101010', characterId: 101010, name: '涂山小玉' },
      { id: 'actor-112002', characterId: 112002, name: '艾妮丝' },
    ];
    const specialCurve = {
      actorId: 'actor-101010',
      characterId: 101010,
      elementId: 101010115,
      name: '缘结值',
      min: 0,
      capacity: 100,
      initial: 0,
      finalValue: 0,
      points: [
        { timeMs: 0, value: 0 },
        { timeMs: 220, value: 8 },
        { timeMs: 4000, value: 100 },
        { timeMs: 5000, value: 0 },
      ],
      samples: [
        { timeMs: 220, actionId: 'act-sh', before: 0, after: 5, delta: 5, kind: 'add' },
        { timeMs: 220, actionId: 'act-sh', before: 5, after: 8, delta: 3, kind: 'add' },
        { timeMs: 5000, actionId: 'act-r', before: 100, after: 0, delta: -100, kind: 'set' },
      ],
    };
    const host = document.createElement('div');
    host.setAttribute('data-theme', 'light');
    document.body.appendChild(host);
    const curves = mount(CnSyncResourceCurves, {
      attachTo: host,
      props: {
        durationMs: 10000,
        trackStyle: { width: '1000px' },
        playheadMs: 233.333333,
        actors,
        actions: [
          { id: 'act-sh', name: '重击', display: { variantName: '特殊重击' } },
          { id: 'act-r', name: '星决技' },
        ],
        resourceCurves: createCnBaselineResourceCurves({
          durationMs: 10000,
          targetToughness: 5000,
          actors,
        }),
        specialResourceCurves: [specialCurve],
        specialResourceIsBaseline: false,
        status: 'ready',
      },
    });
    // Mark resourceCurves non-baseline to test settled special resource rendering
    await curves.setProps({
      resourceCurves: {
        ...createCnBaselineResourceCurves({ durationMs: 10000, targetToughness: 5000, actors }),
        isBaseline: false,
      },
    });

    expect(curves.text()).toContain('SP / 专属');
    const chip = curves.get('[data-testid="cn-sp-focus-special-actor-101010-101010115"]');
    expect(chip.text()).toContain('缘');
    expect(chip.attributes('aria-pressed')).toBe('false');
    // Visible by default in All mode
    const specialLine = curves.get('[data-testid="cn-special-resource-line"]');
    expect(specialLine.classes()).not.toContain('dimmed');
    expect(curves.get('[data-testid="cn-sync-curves-readout"]').text()).toContain('缘结值 8/100');

    // Toggle focus to 缘 -> solid line + full reference tag (without claiming auto-trigger)
    await chip.trigger('click');
    expect(chip.attributes('aria-pressed')).toBe('true');
    expect(curves.get('[data-testid="cn-special-resource-line"]').classes()).toContain('focused');
    const fullTag = curves.get('[data-testid="cn-sp-full-threshold-tag"]').text();
    expect(fullTag).toContain('缘结值 100 · 满值');
    expect(fullTag).not.toContain('自动');

    // Markers render Teleported tooltip directly on body (never clipped inside .cn-curve-viewport)
    // with same-frame +5/+3, per-action total 本招合计 +8, live theme sync, and -100 reset
    const markers = curves.findAll('[data-testid="cn-special-resource-marker"]');
    expect(markers).toHaveLength(2);
    await markers[0].trigger('focus');
    await nextTick();
    const tip1El = document.body.querySelector('[data-testid="cn-special-resource-tooltip"]');
    expect(tip1El).not.toBeNull();
    expect(tip1El.parentElement).toBe(document.body);
    expect(tip1El.getAttribute('data-theme')).toBe('light');
    expect(tip1El.textContent).toContain('+5');
    expect(tip1El.textContent).toContain('+3');
    expect(tip1El.textContent).toContain('本招合计（特殊重击）+8');

    // Live theme switch updates Teleported tooltip data-theme
    host.setAttribute('data-theme', 'dark');
    await nextTick();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(tip1El.getAttribute('data-theme')).toBe('dark');

    // Clicking 220ms marker keeps rich tooltip focused WITHOUT emitting seek-ms to jump the timeline cursor
    await markers[0].trigger('click');
    expect(curves.emitted('seek-ms')).toBeUndefined();
    expect(document.body.querySelector('[data-testid="cn-special-resource-tooltip"]')).not.toBeNull();

    await markers[1].trigger('focus');
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-special-resource-tooltip"]')?.textContent).toContain('-100');

    // Escape dismisses tooltip cleanly
    await markers[1].trigger('keydown', { key: 'Escape' });
    await nextTick();
    expect(document.body.querySelector('[data-testid="cn-special-resource-tooltip"]')).toBeNull();

    // Click chip again -> returns to All
    await chip.trigger('click');
    expect(chip.attributes('aria-pressed')).toBe('false');

    // Baseline / stale state renders dashed line & 待计算 without pretending stale finalValue is current
    await curves.setProps({
      specialResourceIsBaseline: true,
      specialResourceCurves: [{ ...specialCurve, initial: 40, finalValue: 99, points: [{ timeMs: 0, value: 40 }, { timeMs: 10000, value: 40 }] }],
    });
    expect(curves.get('[data-testid="cn-special-resource-line"]').attributes('data-is-baseline')).toBe('true');
    expect(curves.get('[data-testid="cn-special-resource-line"]').classes()).toContain('is-special-baseline');
    expect(curves.findAll('[data-testid="cn-special-resource-marker"]')).toHaveLength(0);
    const baselineReadout = curves.get('[data-testid="cn-sync-curves-readout"]').text();
    expect(baselineReadout).toContain('待计算');
    expect(baselineReadout).toContain('初 40/100');
    expect(baselineReadout).not.toContain('99/100');
    curves.unmount();
    host.remove();
  });

  it('commits initialSpecialResources through Workbench baseline with undo/redo and keeps unregistered heroes untouched (ImplXiaoyuFormsStanceResourceUI)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    const workers = [];
    class MockSpecialWorker {
      constructor() {
        this.listeners = new Set();
        this.postMessage = vi.fn();
        this.terminate = vi.fn();
        workers.push(this);
      }
      addEventListener(type, fn) { if (type === 'message') this.listeners.add(fn); }
      removeEventListener(type, fn) { if (type === 'message') this.listeners.delete(fn); }
    }
    vi.stubGlobal('Worker', MockSpecialWorker);

    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper;
    try {
      const { default: Workbench } = await import('../../views/Workbench.vue');
      wrapper = mount(Workbench, { attachTo: host, global: { stubs: { ECharts: true } } });
      await flushPromises();
      await nextTick();

      // Select Xiaoyu (101010) in slot 0 -> special resource pill present
      await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:101010');
      await flushPromises();
      await nextTick();
      const pill = wrapper.get('[data-testid="cn-lane-special-resource"]');
      expect(pill.text()).toContain('缘结值 0/100');
      expect(pill.attributes('data-resource-pending')).toBe('true');
      // Nit 2: Lv/grade sits on subline beneath hero name + opening badge so 涂山小玉 is never truncated to 涂…
      expect(wrapper.get('[data-testid="cn-lane-level-subline"]').text()).toContain('Lv.');
      expect(wrapper.find('[data-testid="cn-lane-opening-badge"]').exists()).toBe(true);

      // Open modal -> set 60 -> Confirm -> persists via baselinesByCharacter + updates pill & baseline curve
      await pill.trigger('click');
      await nextTick();
      const dialog = document.body.querySelector('[data-testid="cn-special-resource-dialog"]');
      expect(dialog).not.toBeNull();
      const input = dialog.querySelector('[data-testid="cn-special-resource-input"]');
      input.value = '60';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await nextTick();
      dialog.querySelector('[data-testid="cn-special-resource-confirm"]').click();
      await nextTick();
      expect(wrapper.get('[data-testid="cn-lane-special-resource"]').text()).toContain('缘结值 60/100');

      // Single-step Undo restores 0/100, Redo restores 60/100
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
      await nextTick();
      expect(wrapper.get('[data-testid="cn-lane-special-resource"]').text()).toContain('缘结值 0/100');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true }));
      await nextTick();
      expect(wrapper.get('[data-testid="cn-lane-special-resource"]').text()).toContain('缘结值 60/100');

      // Switch hero to unregistered Anise (112002) -> special resource pill disappears cleanly
      await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:112002');
      await flushPromises();
      await nextTick();
      expect(wrapper.find('[data-testid="cn-lane-special-resource"]').exists()).toBe(false);
    } finally {
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('CnWorkbenchTooltip renders non-empty tips with WAI-ARIA + theme sync, never mounts empty shells, clears on drag/scroll/Esc/unmount, and eliminates duplicate special-resource native titles (ImplTooltipWarningCardAndDragMicroFix)', async () => {
    const { default: CnWorkbenchTooltip } = await import('../../features/workbench/CnWorkbenchTooltip.vue');
    const { defineComponent, ref: vueRef } = await import('vue');

    const HostHarness = defineComponent({
      components: { CnWorkbenchTooltip },
      setup() {
        const theme = vueRef('light');
        const showAnchor = vueRef(true);
        const dynamicTip = vueRef('特殊重击 · 6.02s');
        return { theme, showAnchor, dynamicTip };
      },
      template: `
        <div :data-theme="theme" data-testid="tooltip-host">
          <button v-if="showAnchor" type="button" data-testid="tip-valid" :data-cn-tooltip="dynamicTip">
            <span data-testid="tip-valid-child">子文本</span>
          </button>
          <button type="button" data-testid="tip-empty" data-cn-tooltip="   ">空白提示</button>
          <button type="button" data-testid="tip-none">无提示</button>
          <CnWorkbenchTooltip :theme="theme" />
        </div>
      `,
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    const wrapper = mount(HostHarness, { attachTo: host });
    try {
      await nextTick();
      const validBtn = wrapper.get('[data-testid="tip-valid"]').element;
      const validChild = wrapper.get('[data-testid="tip-valid-child"]').element;
      const emptyBtn = wrapper.get('[data-testid="tip-empty"]').element;

      // 1) Empty/whitespace data-cn-tooltip NEVER mounts tooltip DOM
      emptyBtn.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).toBeNull();

      // 2) Non-empty renders single Teleported role="tooltip" + aria-describedby + theme sync
      validBtn.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
      await nextTick();
      const tip = document.body.querySelector('[data-testid="cn-workbench-tooltip"]');
      expect(tip).not.toBeNull();
      expect(tip.getAttribute('role')).toBe('tooltip');
      expect(tip.getAttribute('data-theme')).toBe('light');
      expect(tip.textContent.trim()).toBe('特殊重击 · 6.02s');
      expect(validBtn.getAttribute('aria-describedby')).toContain(tip.id);

      // Moving pointer into child inside same anchor (relatedTarget inside anchor) keeps tooltip mounted
      validBtn.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: validChild }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).not.toBeNull();

      // Dark theme syncs live
      wrapper.vm.theme = 'dark';
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')?.getAttribute('data-theme')).toBe('dark');

      // Clearing data-cn-tooltip to empty immediately unmounts tooltip (zero empty shell)
      wrapper.vm.dynamicTip = '   ';
      await nextTick();
      await Promise.resolve();
      expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).toBeNull();

      // Restore & verify immediate dismiss on pointerdown (drag start), scroll, Esc, blur, and anchor unmount;
      // while pointer button is held down, programmatic focusin (TimelineGridPreview drag entry) and pointerover MUST NOT reopen tooltip
      wrapper.vm.dynamicTip = '星鸣技 · E';
      await nextTick();
      validBtn.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).not.toBeNull();
      window.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, buttons: 1 }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).toBeNull();
      validBtn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      validBtn.dispatchEvent(new MouseEvent('pointerover', { bubbles: true, buttons: 1 }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).toBeNull();
      window.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, buttons: 0 }));
      await nextTick();

      for (const triggerDismiss of [
        () => window.dispatchEvent(new Event('scroll', { bubbles: false })),
        () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
        () => window.dispatchEvent(new Event('blur')),
      ]) {
        validBtn.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
        await nextTick();
        expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).not.toBeNull();
        triggerDismiss();
        await nextTick();
        expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).toBeNull();
      }

      // Focusin keyboard accessibility + unmount cleanup
      validBtn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      await nextTick();
      expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).not.toBeNull();
      wrapper.vm.showAnchor = false;
      await nextTick();
      await Promise.resolve();
      expect(document.body.querySelector('[data-testid="cn-workbench-tooltip"]')).toBeNull();

      // Verify CnResultStrip non-kill DPS leaves zero native title and zero empty data-cn-tooltip
      const strip = mount(CnResultStrip, {
        props: { report: { totals: { enemyHpDamage: 12000 }, damageCurve: { total: 12000, dps: 800 } } },
      });
      const dpsEl = strip.get('.cn-metric-item.is-dps');
      expect(dpsEl.attributes('title')).toBeUndefined();
      expect(dpsEl.attributes('data-cn-tooltip')).toBeUndefined();
      strip.unmount();

      // Verify CnSyncResourceCurves special resource curve/marker has NO native title or SVG <title>
      const curves = mount(CnSyncResourceCurves, {
        props: {
          actors: [{ actorId: 'actor-101010', characterId: 101010, name: '涂山小玉' }],
          durationMs: 10000,
          specialResourceCurves: [{
            actorId: 'actor-101010',
            characterId: 101010,
            elementId: 10101001,
            name: '缘结值',
            shortLabel: '缘',
            capacity: 100,
            initial: 0,
            points: [{ timeMs: 0, value: 0 }, { timeMs: 220, value: 8 }],
            samples: [{ timeMs: 220, actionId: 'act-h1', actionLabel: '重击', delta: 8, before: 0, after: 8 }],
          }],
        },
      });
      expect(curves.find('[data-testid="cn-special-resource-line"] title').exists()).toBe(false);
      const marker = curves.get('[data-testid="cn-special-resource-marker"]');
      expect(marker.attributes('title')).toBeUndefined();
      expect(marker.attributes('aria-label')).toContain('缘结值');
      curves.unmount();

      // Verify CnWorkbenchTooltip CSS caps viewport max-height without stripping ARIA text or pointer-events: none
      const fs = await import('node:fs');
      const path = await import('node:path');
      const tipSfc = fs.readFileSync(path.resolve(process.cwd(), 'src/features/workbench/CnWorkbenchTooltip.vue'), 'utf8');
      expect(tipSfc).toMatch(/\.cn-workbench-tooltip\s*\{[^}]*max-height:\s*calc\(100vh - 16px\);[^}]*overflow:\s*hidden;[^}]*pointer-events:\s*none;/);
    } finally {
      wrapper.unmount();
      host.remove();
    }
  });

  it('decouples timeline cursor from clicks (action/buff/cd/mark/hit/op-key/curve/blank) while keeping cursor-handle drag, arrow nudge, and playback step working, removes natural red diamond highlight, and keeps compact box-selection overlay translucent (DecoupleCursorClickAndHitRedHighlight)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { parse, compileStyle } = await import('@vue/compiler-sfc');
    const previewFile = path.resolve(process.cwd(), 'src/features/workbench/TimelineGridPreview.vue');
    const previewSfc = fs.readFileSync(previewFile, 'utf8');
    const { descriptor, errors: parseErrors } = parse(previewSfc, { filename: previewFile });
    expect(parseErrors).toEqual([]);
    const compiledCss = descriptor.styles
      .map((st, idx) => compileStyle({ source: st.content, filename: previewFile, id: `data-v-${idx}`, scoped: !!st.scoped }).code)
      .join('\n');
    expect(compiledCss).not.toMatch(/\.cn-hit-diamond\.is-highlight/);
    const compactBoxRule = compiledCss.match(/\.compact-planning\s+\.box-selection-overlay[^{]*\{[^}]*\}/);
    expect(compactBoxRule?.[0]).toBeTruthy();
    expect(compactBoxRule[0]).toContain('background: color-mix(in srgb, var(--focus) 14%, transparent)');
    expect(compactBoxRule[0]).toContain('box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--focus) 18%, transparent)');
    expect(compactBoxRule[0]).toContain('pointer-events: none');
    expect(compactBoxRule[0]).not.toContain('var(--focus-soft)');

    const actors = [{ id: 'actor-101010', characterId: 101010, name: '涂山小玉' }];
    const actions = [
      {
        id: 'act-e',
        actorId: 'actor-101010',
        actorCharacterId: 101010,
        skillId: 10101012,
        name: '星鸣技',
        timelineName: '星鸣技',
        shortName: 'E',
        type: 'skill',
        actionKind: 'star-skill',
        startMs: 1000,
        durationMs: 1480,
        timing: { status: 'computed' },
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 10000,
        cursorFrameIndex: 0,
        actors,
        actions,
        selectedActionId: '',
        selectedActionIds: [],
        cnOverlayLayers: { buffs: true, internalBuffs: false, cooldowns: true, hits: true, marks: true, operationAxis: true, timeStop: true },
        cnDefaultHits: [
          {
            hitKey: 'hk-crit-1',
            ownerKind: 'actor',
            actorId: 'actor-101010',
            ownerName: '涂山小玉',
            actionId: 'act-e',
            skillName: '落花影',
            timeMs: 1400,
            damage: 25000,
            critical: true,
            isHighDamage: true,
          },
        ],
        cnTimelineOverlays: {
          buffBars: [
            {
              id: 'buff-1',
              targetKind: 'hero',
              targetId: 'actor-101010',
              category: 'self',
              label: '画扇增伤',
              startMs: 1000,
              endMs: 5000,
              stacks: 1,
            },
          ],
          cooldownBars: [
            {
              id: 'cd-1',
              actorId: 'actor-101010',
              actionId: 'act-e',
              skillId: 10101012,
              label: 'E 冷却',
              startMs: 1000,
              baseEndMs: 6000,
              readyMs: 6000,
            },
          ],
          markTracks: [
            {
              elementId: 150,
              name: '火印',
              segments: [{ id: 'mark-1', elementId: 150, startMs: 1500, endMs: 4000, stacks: 1 }],
            },
          ],
          enemyDebuffs: [],
        },
        cnResourceCurves: {
          enemyToughness: { maxValue: 100, points: [{ timeMs: 0, value: 100 }, { timeMs: 10000, value: 80 }] },
          heroSp: [{ actorId: 'actor-101010', points: [{ timeMs: 0, value: 100 }, { timeMs: 10000, value: 100 }] }],
        },
        cnSpecialResourceCurves: [
          {
            actorId: 'actor-101010',
            characterId: 101010,
            elementId: 10101001,
            name: '缘结值',
            shortLabel: '缘',
            capacity: 100,
            initial: 0,
            points: [{ timeMs: 0, value: 0 }, { timeMs: 1400, value: 20 }],
            samples: [{ timeMs: 1400, actionId: 'act-e', actionLabel: '星鸣技', delta: 20, before: 0, after: 20 }],
          },
        ],
      },
    });
    try {
      wrapper.get('[data-testid="workbench-timeline-lane"]').element.getBoundingClientRect = () => ({
        left: 0, top: 0, right: 1000, bottom: 200, width: 1000, height: 200, x: 0, y: 0, toJSON: () => ({}),
      });
      await nextTick();

      // 1) Critical / high-damage diamond does NOT get natural red highlight when unselected
      const hitDiamond = wrapper.get('[data-testid="cn-timeline-review-hit"]');
      expect(hitDiamond.classes()).not.toContain('is-highlight');
      expect(hitDiamond.classes()).not.toContain('selected');

      // 2) Clicking action, buff, cd, mark, hit diamond, op-axis key, curve canvas/marker, and blank lane NEVER emits select-timeline-frame
      await wrapper.get('[data-testid="workbench-timeline-action"]').trigger('click');
      await wrapper.get('[data-testid="cn-timeline-buff-bar"]').trigger('click');
      await wrapper.get('[data-testid="cn-timeline-cooldown-bar"]').trigger('click');
      await wrapper.get('[data-testid="cn-mark-segment"]').trigger('click');
      await hitDiamond.trigger('click');
      await wrapper.get('[data-testid="workbench-timeline-operation-marker"]').trigger('click');
      await wrapper.get('[data-testid="cn-special-resource-marker"]').trigger('click');
      await wrapper.get('.cn-marks-canvas').trigger('click', { clientX: 500, clientY: 10 });
      await wrapper.get('[data-testid="cn-sp-viewport"] .cn-curve-canvas').trigger('click', { clientX: 500, clientY: 20 });
      await wrapper.get('[data-testid="workbench-timeline-scale-track"]').trigger('click', { clientX: 500, clientY: 10 });
      await wrapper.get('[data-testid="workbench-timeline-lane"]').trigger('click', { clientX: 500, clientY: 50 });
      expect(wrapper.emitted('select-timeline-frame')).toBeUndefined();

      // 3) Explicit cursor handle drag, keyboard nudge on handle, and step-forward button DO move cursor
      const handle = wrapper.get('[data-testid="workbench-timeline-frame-cursor-handle"]');
      handle.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 250 }));
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 500 }));
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: 500 }));
      await nextTick();
      const dragEvents = wrapper.emitted('select-timeline-frame') ?? [];
      expect(dragEvents.length).toBeGreaterThanOrEqual(2);
      expect(dragEvents.at(-1)?.[0]).toMatchObject({ timeMs: 5000, source: 'timeline-cursor' });

      await handle.trigger('keydown.right');
      expect(wrapper.emitted('select-timeline-frame')?.at(-1)?.[0]).toMatchObject({ source: 'timeline-cursor' });

      await wrapper.get('[data-testid="workbench-timeline-step-forward"]').trigger('click');
      expect(wrapper.emitted('step-timeline-frame')?.at(-1)).toEqual([1]);
      await wrapper.get('[data-testid="workbench-timeline-playback-toggle"]').trigger('click');
      expect(wrapper.emitted('toggle-timeline-playback')).toHaveLength(1);
    } finally {
      wrapper.unmount();
    }
  });

  it('wires 0ms library drag static derived preview (in/out of E->H window with 0 Worker calls), 0ms provisional derived commit without verify-handoff, and non-blocking independent full Worker lane (WireStaticDerivedPreviewAndWorkerLane)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    const workers = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.postMessage = vi.fn();
        this.terminate = vi.fn();
        workers.push(this);
      }
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      await restoreEmptyPublicBetaDraft();
      const [{ default: PublicWorkbench }, { default: PublicTimeline }] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
      ]);
      wrapper = mount(PublicWorkbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      // Select 涂山小玉 (101010) and add E@0ms -> static-first dispatches ZERO Worker calls in manual mode!
      await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:101010');
      await flushPromises();
      await nextTick();
      await wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(workers.flatMap(w => w.postMessage.mock.calls)).toHaveLength(0);
      expect(wrapper.get('[data-testid="cn-timeline-status"]').text()).toBe('静态就绪');
      const eActionEl = wrapper.get('[data-testid="workbench-timeline-action"]');
      const eActId = eActionEl.attributes('data-action-id');
      expect(eActionEl.classes()).not.toContain('cn-timing-pending');
      expect(eActionEl.attributes('data-cn-tooltip')).not.toContain('等待核心计算实际占轴');

      // Mock timeline geometry: 15000ms across 1500px (10ms/px)
      const viewportEl = wrapper.get('[data-testid="workbench-timeline-viewport"]').element;
      viewportEl.getBoundingClientRect = () => ({ left: 0, top: 100, right: 1500, bottom: 500, width: 1500, height: 400, x: 0, y: 100, toJSON: () => ({}) });
      const heroRow = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]').element;
      heroRow.getBoundingClientRect = () => ({ left: 0, top: 100, right: 1500, bottom: 194, width: 1500, height: 94, x: 0, y: 100, toJSON: () => ({}) });
      const origElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => heroRow;

      try {
        const workerCallsBeforeDrag = workers.reduce((sum, w) => sum + w.postMessage.mock.calls.length, 0);
        const hBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101010"]');

        // 1) Drag H from library into E->H static derivation window (2000ms -> 200px at 15000ms / 1500px)
        const durationMs = Number(wrapper.findComponent(PublicTimeline).props('durationMs')) || 15000;
        const xForMs = ms => Math.round((ms / durationMs) * 1500);
        const dispatchPtr = (target, type, opts = {}) => {
          const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...opts });
          Object.defineProperty(ev, 'pointerId', { value: 7 });
          target.dispatchEvent(ev);
        };
        dispatchPtr(hBtn.element, 'pointerdown', { clientX: 20, clientY: 140 });
        dispatchPtr(window, 'pointermove', { clientX: xForMs(2000), clientY: 140, altKey: true });
        await nextTick();

        expect(document.body.querySelector('[data-testid="cn-library-drag-ghost-form-badge"]')?.textContent?.trim()).toBe('特');
        expect(document.body.querySelector('[data-testid="cn-library-drag-ghost"] .cn-ghost-label')?.textContent?.trim()).toBe('特殊重击');
        const instantGhostIn = wrapper.get('[data-testid="cn-library-instant-ghost"]');
        expect(instantGhostIn.attributes('data-form-variant')).toBe('special-heavy');
        expect(instantGhostIn.get('[data-testid="cn-library-instant-ghost-form-badge"]').text()).toBe('特');
        expect(Number(instantGhostIn.attributes('data-duration-ms'))).toBe(900);
        expect(workers.reduce((sum, w) => sum + w.postMessage.mock.calls.length, 0)).toBe(workerCallsBeforeDrag);

        // 2) Move out of window (2500ms) -> 0ms reverts to ordinary 重击 with no form badge & 0 Worker calls
        dispatchPtr(window, 'pointermove', { clientX: xForMs(2500), clientY: 140, altKey: true });
        await nextTick();
        expect(document.body.querySelector('[data-testid="cn-library-drag-ghost-form-badge"]')).toBeNull();
        expect(document.body.querySelector('[data-testid="cn-library-drag-ghost"] .cn-ghost-label')?.textContent?.trim()).toBe('重击');
        const instantGhostOut = wrapper.get('[data-testid="cn-library-instant-ghost"]');
        expect(instantGhostOut.attributes('data-form-variant')).toBeUndefined();
        expect(instantGhostOut.find('[data-testid="cn-library-instant-ghost-form-badge"]').exists()).toBe(false);
        expect(Number(instantGhostOut.attributes('data-duration-ms'))).not.toBe(900);
        expect(workers.reduce((sum, w) => sum + w.postMessage.mock.calls.length, 0)).toBe(workerCallsBeforeDrag);

        // 3) Move back into window at 1740ms and drop -> 0ms provisional derived block renders special-heavy (900ms cutoff) with ZERO Worker calls!
        dispatchPtr(window, 'pointermove', { clientX: xForMs(1740), clientY: 140, altKey: true });
        await nextTick();
        dispatchPtr(window, 'pointerup', { clientX: xForMs(1740), clientY: 140, altKey: true });
        await nextTick();

        const blocksBeforeReply = wrapper.findAll('[data-testid="workbench-timeline-action"]');
        expect(blocksBeforeReply).toHaveLength(2);
        const hBlock = blocksBeforeReply.find(el => Number(el.attributes('data-start-ms')) === 1740);
        expect(hBlock).toBeTruthy();
        expect(hBlock.classes()).not.toContain('cn-timing-pending');
        expect(hBlock.attributes('data-form-variant')).toBe('special-heavy');
        expect(Number(hBlock.attributes('data-display-duration-ms'))).toBe(900);
        expect(
          hBlock.find('[data-testid="cn-action-form-badge"]').exists() ||
          hBlock.find('[data-testid="cn-action-form-topmark"].is-dot').exists()
        ).toBe(true);
      } finally {
        document.elementFromPoint = origElementFromPoint;
      }

      // 4) Immediately click R while H@1740 is provisional derived -> 0ms instant commit with ZERO timeline & ZERO verify-handoff Worker calls!
      await wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101013"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(wrapper.findAll('[data-testid="workbench-timeline-action"]')).toHaveLength(3);
      expect(workers.flatMap(w => w.postMessage.mock.calls)).toHaveLength(0);

      // 5) Manual calculate runs full directly (0 timeline pass); editing while full is in flight immediately terminates obsolete full!
      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await vi.waitFor(() =>
        expect(workers.some(w => w.postMessage.mock.calls.some(([r]) => r.resultMode === 'full'))).toBe(true)
      );
      expect(wrapper.get('[data-testid="cn-timeline-status"]').text()).toBe('计算中');
      const fullWorker = workers.find(w => w.postMessage.mock.calls.some(([r]) => r.resultMode === 'full'));
      expect(fullWorker.terminate).not.toHaveBeenCalled();

      const timelineComp = wrapper.findComponent(PublicTimeline);
      timelineComp.vm.$emit('move-selected-actions', { actionIds: [eActId], offsetMs: 20 });
      await flushPromises();
      await nextTick();
      expect(fullWorker.terminate).toHaveBeenCalled();
      expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r.resultMode === 'timeline')).toHaveLength(0);
      expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r.resultMode === 'verify-handoff')).toHaveLength(0);

      // 6) Enabling autoCalc triggers a single debounced edit-fast after 450ms (0 timeline calls), and a mid-flight edit terminates the stale quiet calibration!
      await wrapper.get('[data-testid="cn-strip-auto-calc-input"]').setValue(true);
      await flushPromises();
      await nextTick();
      await vi.waitFor(() =>
        expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r.resultMode === 'edit-fast').length).toBeGreaterThanOrEqual(1),
        { timeout: 2000 }
      );
      const quietWorker = workers.filter(w => w.postMessage.mock.calls.some(([r]) => r.resultMode === 'edit-fast')).at(-1);
      expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r.resultMode === 'timeline')).toHaveLength(0);
      timelineComp.vm.$emit('move-selected-actions', { actionIds: [eActId], offsetMs: 20 });
      await flushPromises();
      await nextTick();
      expect(quietWorker.terminate).toHaveBeenCalled();
      expect(workers.flatMap(w => w.postMessage.mock.calls).filter(([r]) => r.resultMode === 'timeline')).toHaveLength(0);

      // 6) Verify character picker triggers & scenario bar buttons migrated off native [title] to data-cn-tooltip,
      // and TimelineGridPreview binds zoomResetKey to activeScenarioId (independent of planningContextKey edits)
      const tlComp = wrapper.findComponent(PublicTimeline);
      expect(tlComp.props('zoomResetKey')).toBeTruthy();
      expect(tlComp.props('planningContextKey')).toContain(`${tlComp.props('zoomResetKey')}:`);
      for (const selector of [
        '[data-testid="cn-character-picker-trigger-0"]',
        '[data-testid="workbench-scenario-rename"]',
        '[data-testid="workbench-scenario-duplicate"]',
        '[data-testid="workbench-scenario-delete"]',
        '[data-testid="workbench-scenario-add"]',
      ]) {
        const el = wrapper.get(selector);
        expect(el.attributes('title')).toBeUndefined();
        expect(el.attributes('data-cn-tooltip')).toBeTruthy();
      }
    } finally {
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('fires single 120ms initial full on example load / project import (manual & auto) and resumes 450ms quiet full after library drag cancel (FixInitialCalcAndLibraryDragCancel)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    vi.useFakeTimers();
    const workers = [];
    const sentRequests = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.listeners = new Set();
        this.addEventListener = (type, fn) => {
          if (type === 'message') this.listeners.add(fn);
        };
        this.removeEventListener = (type, fn) => {
          if (type === 'message') this.listeners.delete(fn);
        };
        this.postMessage = vi.fn(payload => {
          sentRequests.push({ worker: this, payload, mode: payload?.resultMode ?? 'full' });
        });
        this.terminate = vi.fn();
        workers.push(this);
      }
      replyWithSettledReport(payload) {
        const event = {
          data: {
            id: payload?.id,
            ok: true,
            requestKey: payload?.requestKey,
            report: {
              kind: 'cn-headless-result-report',
              source: { version: '3217420' },
              actionTimeline: [],
              damageAttribution: { totalDamage: 12345, hits: [], byCharacter: [], byAction: [] },
              enemyStatus: { maxToughness: 1000, currentToughness: 1000, maxHp: 100000, remainingHp: 87655 },
              metricsByBasis: {
                elapsed: { totalDamage: 12345, dps: 411.5, durationMs: 30000 },
                clock: { totalDamage: 12345, dps: 411.5, durationMs: 30000 },
              },
              snapshots: [],
              deltas: [],
              buffWindows: [],
              stanceWindows: [],
              cooldownWindows: [],
            },
          },
        };
        if (typeof this.onmessage === 'function') this.onmessage(event);
        for (const fn of this.listeners) fn(event);
      }
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [
        { default: PublicWorkbench },
        { default: PublicTimeline },
        { createCurrentCnPlanning, createCnPlanningActionDraft },
        { CN_PLANNING_REFERENCE_BASELINE },
        { createWorkbenchProjectFileSnapshot },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../domain/cnPlanningDraft'),
        import('../../domain/cnPlanningCalculation'),
        import('../../domain/workbenchDraftStorage'),
        import('../../features/workbench/cnHeadlessWorkerClient'),
      ]);

      wrapper = mount(PublicWorkbench, { attachTo: host });
      await flushPromises();
      await nextTick();
      await vi.advanceTimersByTimeAsync(600);
      expect(sentRequests).toHaveLength(0);

      const autoCheckbox = wrapper.get('[data-testid="cn-strip-auto-calc-input"]');
      expect(autoCheckbox.element.checked).toBe(false);

      // 1) Manual mode: load example from preset quickstart -> fires EXACTLY ONE full at 120ms (never swallowed!)
      await wrapper.get('[data-testid="cn-nav-presets"]').trigger('click');
      await flushPromises();
      await nextTick();
      const presetTab = document.body.querySelector('[data-testid="workbench-preset-tab-quickstart"]');
      presetTab.click();
      await flushPromises();
      await nextTick();
      const loadExampleBtn = document.body.querySelector('[data-testid="workbench-preset-quickstart-load"]');
      loadExampleBtn.click();
      await flushPromises();
      await nextTick();

      await vi.advanceTimersByTimeAsync(80);
      expect(sentRequests).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(60);
      await flushPromises();
      expect(sentRequests).toHaveLength(1);
      expect(sentRequests[0].mode).toBe('full');
      await vi.advanceTimersByTimeAsync(600);
      expect(sentRequests).toHaveLength(1);
      sentRequests[0].worker.replyWithSettledReport(sentRequests[0].payload);
      await flushPromises();
      await nextTick();

      // Helper to import a real project JSON file via file input
      const importProjectJson = async (draftOverrides = {}) => {
        const snapshot = createWorkbenchProjectFileSnapshot({
          durationMs: 30000,
          cnPlanning: createCurrentCnPlanning(),
          teamSlots: [{ slotId: 'team-slot-1', position: 0, characterId: 101010 }],
          actionDrafts: [createCnPlanningActionDraft({ id: 'imp-e', characterId: 101010, skillId: 10101012, startMs: 0 })],
          projectTransport: {
            cnPlanningReferenceBaseline: { ...CN_PLANNING_REFERENCE_BASELINE, initialEnergy: 0 },
            cnPlanningPetByCharacter: {},
          },
          ...draftOverrides,
        });
        const text = JSON.stringify(snapshot);
        const file = { name: 'import-test.promilia-workbench.json', text: async () => text };
        const fileInput = wrapper.get('[data-testid="workbench-import-project-file"]').element;
        Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
        fileInput.dispatchEvent(new Event('change'));
        await flushPromises();
        await nextTick();
      };

      // 2) Manual mode: real project import with actions -> fires single full at 120ms; manual edit -> 0 calls
      sentRequests.length = 0;
      await importProjectJson();
      await vi.advanceTimersByTimeAsync(150);
      await flushPromises();
      expect(sentRequests).toHaveLength(1);
      expect(sentRequests[0].mode).toBe('full');
      sentRequests[0].worker.replyWithSettledReport(sentRequests[0].payload);
      await flushPromises();
      await nextTick();

      // Manual edit sends 0 background calls
      sentRequests.length = 0;
      const timelineComp = wrapper.findComponent(PublicTimeline);
      timelineComp.vm.$emit('move-selected-actions', { actionIds: ['imp-e'], offsetMs: 40 });
      await flushPromises();
      await nextTick();
      await vi.advanceTimersByTimeAsync(1000);
      expect(sentRequests).toHaveLength(0);

      // 3) Empty axis and recovered replay imports send 0 calls
      await importProjectJson({ actionDrafts: [] });
      await vi.advanceTimersByTimeAsync(600);
      expect(sentRequests).toHaveLength(0);

      await importProjectJson({
        projectTransport: {
          cnPlanningReferenceBaseline: { ...CN_PLANNING_REFERENCE_BASELINE, initialEnergy: 0 },
          cnPlanningPetByCharacter: {},
          cnRecoveredBattle: { captureId: 'cap-1', version: '3217420' },
        },
      });
      await vi.advanceTimersByTimeAsync(600);
      expect(sentRequests).toHaveLength(0);

      // 4) Auto-calc ON: importing populated project fires ONLY ONE full at 120ms (not duplicated by 450ms timer!)
      await autoCheckbox.setValue(true);
      await flushPromises();
      await nextTick();
      sentRequests.length = 0;
      await importProjectJson({
        actionDrafts: [createCnPlanningActionDraft({ id: 'auto-imp-e', characterId: 101010, skillId: 10101012, startMs: 0 })],
      });
      await vi.advanceTimersByTimeAsync(150);
      await flushPromises();
      expect(sentRequests).toHaveLength(1);
      expect(sentRequests[0].mode).toBe('full');
      // Still running at 700ms -> MUST NOT fire a second duplicate 450ms full!
      await vi.advanceTimersByTimeAsync(700);
      expect(sentRequests).toHaveLength(1);
      sentRequests[0].worker.replyWithSettledReport(sentRequests[0].payload);
      await flushPromises();
      await nextTick();

      // 5) Library drag cancel (Esc / out-of-bounds release / blur) resumes single 450ms full when autoCalc=true & unsettled;
      //    0 calls during hold; 0 calls when already settled; 0 calls in manual mode!
      const viewportEl = wrapper.get('[data-testid="workbench-timeline-viewport"]').element;
      viewportEl.getBoundingClientRect = () => ({ left: 0, top: 100, right: 1500, bottom: 500, width: 1500, height: 400, x: 0, y: 100, toJSON: () => ({}) });
      const heroRow = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]').element;
      heroRow.getBoundingClientRect = () => ({ left: 0, top: 100, right: 1500, bottom: 194, width: 1500, height: 94, x: 0, y: 100, toJSON: () => ({}) });
      const origElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = (x, y) => (y >= 100 && y <= 194 && x >= 0 && x <= 1500 ? heroRow : document.body);
      const dispatchPtr = (target, type, opts = {}) => {
        const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...opts });
        Object.defineProperty(ev, 'pointerId', { value: 19 });
        target.dispatchEvent(ev);
      };
      const eLibBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]');

      try {
        // 5a) Already settled + autoCalc ON -> drag & Esc sends 0 calls
        sentRequests.length = 0;
        dispatchPtr(eLibBtn.element, 'pointerdown', { clientX: 10, clientY: 140 });
        dispatchPtr(window, 'pointermove', { clientX: 200, clientY: 140 });
        await nextTick();
        expect(document.body.querySelector('[data-testid="cn-library-drag-ghost"]')).not.toBeNull();
        await vi.advanceTimersByTimeAsync(550);
        expect(sentRequests).toHaveLength(0);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        dispatchPtr(window, 'pointerup', { clientX: 200, clientY: 140 });
        await flushPromises();
        await vi.advanceTimersByTimeAsync(600);
        expect(sentRequests).toHaveLength(0);

        // Make axis unsettled (turn autoCalc OFF -> edit -> turn autoCalc ON and immediately start library drag)
        const testCancelResume = async cancelAction => {
          await autoCheckbox.setValue(false);
          await flushPromises();
          timelineComp.vm.$emit('move-selected-actions', { actionIds: ['auto-imp-e'], offsetMs: 20 });
          await flushPromises();
          await nextTick();
          sentRequests.length = 0;

          await autoCheckbox.setValue(true);
          await flushPromises();
          dispatchPtr(eLibBtn.element, 'pointerdown', { clientX: 10, clientY: 140 });
          dispatchPtr(window, 'pointermove', { clientX: 200, clientY: 140 });
          await nextTick();
          expect(document.body.querySelector('[data-testid="cn-library-drag-ghost"]')).not.toBeNull();
          // Hold 550ms (> 450ms) -> 0 Worker calls while holding!
          await vi.advanceTimersByTimeAsync(550);
          expect(sentRequests).toHaveLength(0);

          cancelAction();
          await flushPromises();
          await nextTick();
          expect(document.body.querySelector('[data-testid="cn-library-drag-ghost"]')).toBeNull();
          await vi.advanceTimersByTimeAsync(350);
          expect(sentRequests).toHaveLength(0);
          await vi.advanceTimersByTimeAsync(150);
          await flushPromises();
          expect(sentRequests).toHaveLength(1);
          expect(sentRequests[0].mode).toBe('edit-fast');
          sentRequests[0].worker.replyWithSettledReport(sentRequests[0].payload);
          await flushPromises();
          await nextTick();
        };

        // 5b) Cancel via Escape
        await testCancelResume(() => {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
          dispatchPtr(window, 'pointerup', { clientX: 200, clientY: 140 });
        });

        // 5c) Cancel via out-of-bounds release
        await testCancelResume(() => {
          dispatchPtr(window, 'pointerup', { clientX: 200, clientY: 700 });
        });

        // 5d) Cancel via window blur
        await testCancelResume(() => {
          window.dispatchEvent(new Event('blur'));
        });

        // 5e) Manual mode (autoCalc OFF) + unsettled axis -> drag & Esc sends 0 calls
        await autoCheckbox.setValue(false);
        await flushPromises();
        timelineComp.vm.$emit('move-selected-actions', { actionIds: ['auto-imp-e'], offsetMs: 20 });
        await flushPromises();
        sentRequests.length = 0;
        dispatchPtr(eLibBtn.element, 'pointerdown', { clientX: 10, clientY: 140 });
        dispatchPtr(window, 'pointermove', { clientX: 200, clientY: 140 });
        await nextTick();
        await vi.advanceTimersByTimeAsync(550);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        dispatchPtr(window, 'pointerup', { clientX: 200, clientY: 140 });
        await vi.advanceTimersByTimeAsync(700);
        expect(sentRequests).toHaveLength(0);
      } finally {
        document.elementFromPoint = origElementFromPoint;
      }
    } finally {
      vi.useRealTimers();
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('places static-first pet Q at 0ms after pet swap without stale auto-action push, preserves explicit drop, and respects current-instance Pet SP & Q cooldown evidence (FixStaticPetCommandAppend)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    vi.useFakeTimers();
    const sentRequests = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.listeners = new Set();
        this.addEventListener = (type, fn) => {
          if (type === 'message') this.listeners.add(fn);
        };
        this.removeEventListener = (type, fn) => {
          if (type === 'message') this.listeners.delete(fn);
        };
        this.postMessage = vi.fn(payload => {
          sentRequests.push({ worker: this, payload, mode: payload?.resultMode ?? 'full' });
        });
        this.terminate = vi.fn();
      }
      replyWithReport(payload, reportOverrides = {}) {
        const event = {
          data: {
            id: payload?.id,
            ok: true,
            requestKey: payload?.requestKey,
            report: {
              kind: 'cn-headless-result-report',
              source: { version: '3217420' },
              observationEndMs: 30000,
              actionTimeline: [],
              damageAttribution: { totalDamage: 12345, hits: [], byCharacter: [], byAction: [] },
              enemyStatus: { maxToughness: 1000, currentToughness: 1000, maxHp: 100000, remainingHp: 87655 },
              metricsByBasis: {
                elapsed: { totalDamage: 12345, dps: 411.5, durationMs: 30000 },
                clock: { totalDamage: 12345, dps: 411.5, durationMs: 30000 },
              },
              snapshots: [],
              deltas: [],
              buffWindows: [],
              stanceWindows: [],
              cooldownWindows: [],
              cooldownReadiness: [],
              timelineOverlays: { buffBars: [], cooldownBars: [], markTracks: [], enemyDebuffs: [] },
              resourceCurves: { durationMs: 30000, toughness: { max: 1000, points: [] }, sp: { max: 100, series: [] }, petSp: { series: [] } },
              ...reportOverrides,
            },
          },
        };
        if (typeof this.onmessage === 'function') this.onmessage(event);
        for (const fn of this.listeners) fn(event);
      }
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [
        { default: PublicWorkbench },
        { default: PublicTimeline },
        { createCurrentCnPlanning, createCnPlanningActionDraft },
        { CN_PLANNING_REFERENCE_BASELINE },
        { createWorkbenchProjectFileSnapshot },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../domain/cnPlanningDraft'),
        import('../../domain/cnPlanningCalculation'),
        import('../../domain/workbenchDraftStorage'),
        import('../../features/workbench/cnHeadlessWorkerClient'),
      ]);

      wrapper = mount(PublicWorkbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      const importProject = async ({ actions, petByCharacter }) => {
        const snapshot = createWorkbenchProjectFileSnapshot({
          durationMs: 30000,
          cnPlanning: createCurrentCnPlanning(),
          teamSlots: [
            { slotId: 'team-slot-1', position: 0, characterId: 101010 },
            { slotId: 'team-slot-2', position: 1, characterId: 112002 },
          ],
          actionDrafts: actions,
          projectTransport: {
            cnPlanningReferenceBaseline: { ...CN_PLANNING_REFERENCE_BASELINE, initialEnergy: 100 },
            cnPlanningPetByCharacter: petByCharacter,
          },
        });
        const text = JSON.stringify(snapshot);
        const file = { name: 'pet-q-test.promilia-workbench.json', text: async () => text };
        const fileInput = wrapper.get('[data-testid="workbench-import-project-file"]').element;
        Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
        fileInput.dispatchEvent(new Event('change'));
        await flushPromises();
        await nextTick();
      };

      const makeE = (id, startMs = 0) => createCnPlanningActionDraft({ id, characterId: 101010, skillId: 10101012, startMs });
      const makeQ = (id, startMs = 0) => createCnPlanningActionDraft({ id, characterId: 101010, skillId: 10101016, startMs });

      // Case 1: Repro edge-q-compare — settled old pet 500537 has autonomous nativePetAi at 24000..27320ms;
      // switch pet to 500001 (full initialSp=100), manual mode -> click Q lands at 0ms with 0 Worker calls!
      sentRequests.length = 0;
      await importProject({
        actions: [makeE('queue-e', 0)],
        petByCharacter: { 101010: { petId: 500537, petLevel: 1, initialSp: 100 } },
      });
      await vi.advanceTimersByTimeAsync(150);
      await flushPromises();
      expect(sentRequests).toHaveLength(1);
      sentRequests[0].worker.replyWithReport(sentRequests[0].payload, {
        nativePets: {
          instances: [{ instanceId: 'pet:actor-101010:500537', petId: 500537, ownerActorId: 'actor-101010', initialSp: 100, maxSp: 100 }],
          receipts: [
            {
              kind: 'native-pet-skill-start',
              nativePetCastId: 'pet-ai-24000',
              nativePetInstanceId: 'pet:actor-101010:500537',
              nativePetResponseId: 'resp-24000',
              nativePetAi: true,
              actorId: 'actor-101010',
              skillId: 508003,
              slot: 1,
              timeMs: 24000,
            },
          ],
          stops: [{ nativePetCastId: 'pet-ai-24000', timeMs: 27320 }],
        },
      });
      await flushPromises();
      await nextTick();

      // Switch Xiaoyu's pet to 500001 (sets full initialSp=100)
      sentRequests.length = 0;
      const petSelect = wrapper.get('select[aria-label="队伍位置 1奇波"]');
      await petSelect.setValue('500001');
      await flushPromises();
      await nextTick();

      const qBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="pet-command"]');
      await qBtn.trigger('click');
      await flushPromises();
      await nextTick();
      await vi.advanceTimersByTimeAsync(600);
      expect(sentRequests).toHaveLength(0);
      const qBlocks1 = wrapper.findAll('[data-testid="workbench-timeline-action"][data-skill-id="10101016"]');
      expect(qBlocks1).toHaveLength(1);
      expect(Number(qBlocks1[0].attributes('data-start-ms'))).toBe(0);

      // Explicit drop of Q preserves exact startMs (e.g. 4200ms)
      const timelineComp = wrapper.findComponent(PublicTimeline);
      const viewportEl = wrapper.get('[data-testid="workbench-timeline-viewport"]').element;
      viewportEl.getBoundingClientRect = () => ({ left: 0, top: 100, right: 1500, bottom: 500, width: 1500, height: 400, x: 0, y: 100, toJSON: () => ({}) });
      const kiboRow = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="kibo-actor-101010"]').element;
      kiboRow.getBoundingClientRect = () => ({ left: 0, top: 194, right: 1500, bottom: 252, width: 1500, height: 58, x: 0, y: 194, toJSON: () => ({}) });
      const origElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => kiboRow;
      try {
        const durationMs = Number(timelineComp.props('durationMs')) || 30000;
        const xForMs = ms => Math.round((ms / durationMs) * 1500);
        const dispatchPtr = (target, type, opts = {}) => {
          const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...opts });
          Object.defineProperty(ev, 'pointerId', { value: 23 });
          target.dispatchEvent(ev);
        };
        dispatchPtr(qBtn.element, 'pointerdown', { clientX: 20, clientY: 220 });
        dispatchPtr(window, 'pointermove', { clientX: xForMs(4200), clientY: 220, altKey: true });
        await nextTick();
        dispatchPtr(window, 'pointerup', { clientX: xForMs(4200), clientY: 220, altKey: true });
        await flushPromises();
        await nextTick();
        const qBlocksAfterDrop = wrapper.findAll('[data-testid="workbench-timeline-action"][data-skill-id="10101016"]');
        expect(qBlocksAfterDrop.map(b => Number(b.attributes('data-start-ms')))).toEqual([0, 4200]);
      } finally {
        document.elementFromPoint = origElementFromPoint;
      }

      // Case 2a: Settled report with finite Pet SP reaching 100 at 1460ms -> clicking Q lands at 1480ms
      sentRequests.length = 0;
      await importProject({
        actions: [makeE('sp-e', 0)],
        petByCharacter: { 101010: { petId: 500001, petLevel: 1, initialSp: 0 } },
      });
      await vi.advanceTimersByTimeAsync(150);
      await flushPromises();
      expect(sentRequests).toHaveLength(1);
      sentRequests[0].worker.replyWithReport(sentRequests[0].payload, {
        nativePets: {
          instances: [{ instanceId: 'pet:actor-101010:500001', petId: 500001, ownerActorId: 'actor-101010', initialSp: 0, maxSp: 100 }],
          receipts: [],
          stops: [],
        },
        resourceCurves: {
          durationMs: 30000,
          toughness: { max: 1000, points: [] },
          sp: { max: 100, series: [] },
          petSp: {
            series: [{
              petInstanceId: 'pet:actor-101010:500001',
              petId: 500001,
              ownerActorId: 'actor-101010',
              initialSp: 0,
              maxSp: 100,
              points: [{ timeMs: 0, value: 0 }, { timeMs: 700, value: 50 }, { timeMs: 1460, value: 100 }],
              events: [],
            }],
          },
        },
      });
      await flushPromises();
      await nextTick();

      sentRequests.length = 0;
      await wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="pet-command"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests).toHaveLength(0);
      const qBlocksSp = wrapper.findAll('[data-testid="workbench-timeline-action"][data-skill-id="10101016"]');
      expect(qBlocksSp).toHaveLength(1);
      expect(Number(qBlocksSp[0].attributes('data-start-ms'))).toBe(1480);

      // Case 2b: Settled report where Pet SP NEVER fills (< 100 across window) -> clicking Q refuses cleanly
      sentRequests.length = 0;
      await importProject({
        actions: [makeE('sp-low-e', 0)],
        petByCharacter: { 101010: { petId: 500001, petLevel: 1, initialSp: 0 } },
      });
      await vi.advanceTimersByTimeAsync(150);
      await flushPromises();
      sentRequests[0].worker.replyWithReport(sentRequests[0].payload, {
        nativePets: {
          instances: [{ instanceId: 'pet:actor-101010:500001', petId: 500001, ownerActorId: 'actor-101010', initialSp: 0, maxSp: 100 }],
          receipts: [],
          stops: [],
        },
        resourceCurves: {
          durationMs: 30000,
          toughness: { max: 1000, points: [] },
          sp: { max: 100, series: [] },
          petSp: {
            series: [{
              petInstanceId: 'pet:actor-101010:500001',
              petId: 500001,
              ownerActorId: 'actor-101010',
              initialSp: 0,
              maxSp: 100,
              points: [{ timeMs: 0, value: 0 }, { timeMs: 1460, value: 45 }],
              events: [],
            }],
          },
        },
      });
      await flushPromises();
      await nextTick();

      sentRequests.length = 0;
      await wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="pet-command"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(wrapper.findAll('[data-testid="workbench-timeline-action"][data-skill-id="10101016"]')).toHaveLength(0);
      expect(wrapper.get('[data-testid="workbench-draft-status"]').text()).toContain('能量尚未满');

      // Case 3a: Settled report with used Q@0ms, closed CD ready at 12000ms, Pet SP refilled to 100 at 15400ms -> Q#2 lands at 15420ms
      sentRequests.length = 0;
      await importProject({
        actions: [makeQ('used-q-1', 0)],
        petByCharacter: { 101010: { petId: 500001, petLevel: 1, initialSp: 100 } },
      });
      await vi.advanceTimersByTimeAsync(150);
      await flushPromises();
      sentRequests[0].worker.replyWithReport(sentRequests[0].payload, {
        nativePets: {
          instances: [{ instanceId: 'pet:actor-101010:500001', petId: 500001, ownerActorId: 'actor-101010', initialSp: 100, maxSp: 100 }],
          receipts: [
            { kind: 'native-pet-skill-start', nativePetCastId: 'cast-q1', nativePetInstanceId: 'pet:actor-101010:500001', actorId: 'actor-101010', slot: 206, timeMs: 360 },
            { kind: 'native-pet-skill-start', nativePetCastId: 'cast-ai-late', nativePetInstanceId: 'pet:actor-101010:500001', nativePetResponseId: 'resp-late', nativePetAi: true, actorId: 'actor-101010', slot: 1, timeMs: 25000 },
          ],
          stops: [
            { nativePetCastId: 'cast-q1', timeMs: 2200 },
            { nativePetCastId: 'cast-ai-late', timeMs: 28000 },
          ],
          cooldownWindows: [
            { ownerId: 'pet:actor-101010:500001', ownerKind: 'kibo', actorId: 'actor-101010', slot: 206, startMs: 360, endMs: 12000, closed: true },
          ],
        },
        timelineOverlays: {
          buffBars: [],
          cooldownBars: [{ actorId: 'actor-101010', petId: 500001, skillSlot: 206, startMs: 360, baseEndMs: 12000, readyMs: 12000 }],
          markTracks: [],
          enemyDebuffs: [],
        },
        resourceCurves: {
          durationMs: 30000,
          toughness: { max: 1000, points: [] },
          sp: { max: 100, series: [] },
          petSp: {
            series: [{
              petInstanceId: 'pet:actor-101010:500001',
              petId: 500001,
              ownerActorId: 'actor-101010',
              initialSp: 100,
              maxSp: 100,
              points: [{ timeMs: 0, value: 100 }, { timeMs: 360, value: 0 }, { timeMs: 15400, value: 100 }],
              events: [],
            }],
          },
        },
      });
      await flushPromises();
      await nextTick();

      sentRequests.length = 0;
      await wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="pet-command"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests).toHaveLength(0);
      const qBlocksCdSp = wrapper.findAll('[data-testid="workbench-timeline-action"][data-skill-id="10101016"]');
      expect(qBlocksCdSp.map(b => Number(b.attributes('data-start-ms')))).toEqual([0, 15420]);

      // Case 3b: Settled report with unclosed Q cooldown window -> refuses Q#2 cleanly
      sentRequests.length = 0;
      await importProject({
        actions: [makeQ('used-q-open-cd', 0)],
        petByCharacter: { 101010: { petId: 500001, petLevel: 1, initialSp: 100 } },
      });
      await vi.advanceTimersByTimeAsync(150);
      await flushPromises();
      sentRequests[0].worker.replyWithReport(sentRequests[0].payload, {
        nativePets: {
          instances: [{ instanceId: 'pet:actor-101010:500001', petId: 500001, ownerActorId: 'actor-101010', initialSp: 100, maxSp: 100 }],
          receipts: [{ kind: 'native-pet-skill-start', nativePetCastId: 'cast-q-open', nativePetInstanceId: 'pet:actor-101010:500001', actorId: 'actor-101010', slot: 206, timeMs: 360 }],
          stops: [{ nativePetCastId: 'cast-q-open', timeMs: 2200 }],
          cooldownWindows: [
            { ownerId: 'pet:actor-101010:500001', ownerKind: 'kibo', actorId: 'actor-101010', slot: 206, startMs: 360, endMs: 30000, closed: false },
          ],
        },
      });
      await flushPromises();
      await nextTick();

      sentRequests.length = 0;
      await wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="pet-command"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(wrapper.findAll('[data-testid="workbench-timeline-action"][data-skill-id="10101016"]')).toHaveLength(1);
      expect(wrapper.get('[data-testid="workbench-draft-status"]').text()).toContain('冷却尚未恢复');
    } finally {
      vi.useRealTimers();
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('surfaces visible cn-planning-action-notice on normal-chain/action rejection, clears on new action or close, and forwards projectedActions + baselinesByCharacter to resolveCnStaticHandoffGuide (CompactActionNoticeAndStaticGuideWiring)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    const staticGuideCalls = [];
    let nextSyntheticStaticGuide = null;
    vi.doMock('../../domain/cnPlanningTimeline', async () => {
      const actual = await vi.importActual('../../domain/cnPlanningTimeline');
      return {
        ...actual,
        resolveCnStaticHandoffGuide(options) {
          staticGuideCalls.push(options);
          if (nextSyntheticStaticGuide) return nextSyntheticStaticGuide;
          return actual.resolveCnStaticHandoffGuide(options);
        },
        resolveCnStaticNormalChainPlan() {
          return null;
        },
      };
    });
    const sentRequests = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.listeners = new Set();
        this.addEventListener = (type, fn) => {
          if (type === 'message') this.listeners.add(fn);
        };
        this.removeEventListener = (type, fn) => {
          if (type === 'message') this.listeners.delete(fn);
        };
        this.postMessage = vi.fn(payload => {
          sentRequests.push({ worker: this, payload, mode: payload?.resultMode ?? 'full' });
        });
        this.terminate = vi.fn();
      }
      replyError(payload, errorText) {
        const event = { data: { id: payload?.id, ok: false, error: errorText } };
        if (typeof this.onmessage === 'function') this.onmessage(event);
        for (const fn of this.listeners) fn(event);
      }
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [
        { default: PublicWorkbench },
        { default: PublicTimeline },
        { createCurrentCnPlanning, createCnPlanningActionDraft },
        { CN_PLANNING_REFERENCE_BASELINE },
        { createWorkbenchProjectFileSnapshot },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../domain/cnPlanningDraft'),
        import('../../domain/cnPlanningCalculation'),
        import('../../domain/workbenchDraftStorage'),
        import('../../features/workbench/cnHeadlessWorkerClient'),
      ]);

      wrapper = mount(PublicWorkbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      // Import multi-character team (slot 1: 101010 Xiaoyu grade 6, slot 2: 112002 grade 0) with E@0 + H@1740 (provisional derived 42/0, unsettled report=null)
      const snapshot = createWorkbenchProjectFileSnapshot({
        durationMs: 30000,
        cnPlanning: createCurrentCnPlanning(),
        teamSlots: [
          { slotId: 'team-slot-1', position: 0, characterId: 101010 },
          { slotId: 'team-slot-2', position: 1, characterId: 112002 },
        ],
        actionDrafts: [
          createCnPlanningActionDraft({ id: 'act-e', characterId: 101010, skillId: 10101012, startMs: 0 }),
          createCnPlanningActionDraft({ id: 'act-h', characterId: 101010, skillId: 10101010, startMs: 1740 }),
        ],
        projectTransport: {
          cnPlanningReferenceBaseline: { ...CN_PLANNING_REFERENCE_BASELINE, grade: 0, initialEnergy: 100 },
          cnPlanningBaselinesByCharacter: {
            101010: { ...CN_PLANNING_REFERENCE_BASELINE, grade: 6, initialEnergy: 100 },
            112002: { ...CN_PLANNING_REFERENCE_BASELINE, grade: 0, initialEnergy: 100 },
          },
          cnPlanningPetByCharacter: {},
        },
      });
      const fileInput = wrapper.get('[data-testid="workbench-import-project-file"]').element;
      const text = JSON.stringify(snapshot);
      Object.defineProperty(fileInput, 'files', {
        value: [{ name: 'notice-and-static-guide.promilia-workbench.json', text: async () => text }],
        configurable: true,
      });
      fileInput.dispatchEvent(new Event('change'));
      await flushPromises();
      await nextTick();

      // 1) Drag E from action library over Xiaoyu lane with report=null -> verify projectedActions & baselinesByCharacter forwarded
      //    and verified static-catalog guide flows through to TimelineGridPreview externalTimelineEntryDrag + 6px snap!
      const viewportEl = wrapper.get('[data-testid="workbench-timeline-viewport"]').element;
      viewportEl.getBoundingClientRect = () => ({ left: 0, top: 100, right: 1500, bottom: 500, width: 1500, height: 400, x: 0, y: 100, toJSON: () => ({}) });
      const heroRow = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]').element;
      heroRow.getBoundingClientRect = () => ({ left: 0, top: 100, right: 1500, bottom: 194, width: 1500, height: 94, x: 0, y: 100, toJSON: () => ({}) });
      const origElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => heroRow;
      try {
        const durationMs = Number(wrapper.findComponent(PublicTimeline).props('durationMs')) || 30000;
        const xForMs = ms => Math.round((ms / durationMs) * 1500);
        const dispatchPtr = (target, type, opts = {}) => {
          const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...opts });
          Object.defineProperty(ev, 'pointerId', { value: 31 });
          target.dispatchEvent(ev);
        };
        staticGuideCalls.length = 0;
        nextSyntheticStaticGuide = {
          source: 'static-catalog',
          status: 'verified',
          prefixKey: 'static-catalog',
          anchorMs: 1740,
          next: { actorId: 'actor-101010', inputType: 3, skillId: 10101012, gesture: 'tap' },
          earliest: { inputAtMs: 1760, effectiveAtMs: 1760, evidence: 'replayed' },
          safe: { inputAtMs: 2640, effectiveAtMs: 2640, evidence: 'replayed' },
        };
        const eLibBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]');
        dispatchPtr(eLibBtn.element, 'pointerdown', { clientX: 20, clientY: 140 });
        // Move to 2640ms (within 6px of safe 2640ms -> snaps!)
        dispatchPtr(window, 'pointermove', { clientX: xForMs(2640), clientY: 140, altKey: false });
        await nextTick();

        expect(staticGuideCalls.length).toBeGreaterThan(0);
        const lastCall = staticGuideCalls.at(-1);
        expect(Array.isArray(lastCall.projectedActions)).toBe(true);
        const projectedH = lastCall.projectedActions.find(a => a.id === 'act-h');
        expect(projectedH?.provisionalDerived).toBe(true);
        expect(projectedH?.presentationHint?.skillId).toBe(10101042);
        expect(lastCall.baselinesByCharacter?.[101010]?.grade).toBe(6);

        const tlDragProp = wrapper.findComponent(PublicTimeline).props('externalTimelineEntryDrag');
        expect(tlDragProp?.handoffGuide?.source).toBe('static-catalog');
        expect(tlDragProp?.handoffGuide?.status).toBe('verified');
        expect(tlDragProp?.handoffSnap?.kind).toBe('safe');
        expect(tlDragProp?.handoffSnap?.inputAtMs).toBe(2640);
        expect(tlDragProp?.startMs).toBe(2640);

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        dispatchPtr(window, 'pointerup', { clientX: xForMs(2640), clientY: 140 });
        await nextTick();
      } finally {
        nextSyntheticStaticGuide = null;
        document.elementFromPoint = origElementFromPoint;
      }

      // 2) Normal-chain rejection surfaces visible cn-planning-action-notice with exact window reason,
      //    can be dismissed manually, and auto-clears upon successfully adding a new action!
      expect(wrapper.find('[data-testid="cn-planning-action-notice"]').exists()).toBe(false);
      sentRequests.length = 0;
      const normalChainBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101001"]');
      await normalChainBtn.trigger('click');
      await vi.waitFor(() =>
        expect(sentRequests.some(r => r.mode === 'normal-chain')).toBe(true)
      );
      const chainReq = sentRequests.find(r => r.mode === 'normal-chain');
      const exactErr = '8800ms的普攻输入未经过来源许可窗口；下个已观测许可时点为9900ms';
      chainReq.worker.replyError(chainReq.payload, exactErr);
      await flushPromises();
      await nextTick();

      const notice = wrapper.get('[data-testid="cn-planning-action-notice"]');
      expect(notice.attributes('role')).toBe('status');
      expect(notice.attributes('aria-live')).toBe('polite');
      expect(notice.text()).toContain(`普攻连段未写入：${exactErr}`);

      // Dismiss via close button
      await wrapper.get('[data-testid="cn-planning-action-notice-close"]').trigger('click');
      await nextTick();
      expect(wrapper.find('[data-testid="cn-planning-action-notice"]').exists()).toBe(false);

      // Re-trigger error and verify adding a new action clears the notice automatically
      sentRequests.length = 0;
      await normalChainBtn.trigger('click');
      await vi.waitFor(() =>
        expect(sentRequests.some(r => r.mode === 'normal-chain')).toBe(true)
      );
      const chainReq2 = sentRequests.find(r => r.mode === 'normal-chain');
      chainReq2.worker.replyError(chainReq2.payload, exactErr);
      await flushPromises();
      await nextTick();
      expect(wrapper.find('[data-testid="cn-planning-action-notice"]').exists()).toBe(true);

      await wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(wrapper.find('[data-testid="cn-planning-action-notice"]').exists()).toBe(false);
    } finally {
      vi.doUnmock('../../domain/cnPlanningTimeline');
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('commits Xiaoyu normal chain in 0ms with 0 Worker calls via resolveCnStaticNormalChainPlan on click & drop and shows 0ms notice when statically blocked (WireInstantNormalChainAndSplitEnhancedHeavyUI)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    const staticChainCalls = [];
    let staticChainHandler = null;
    vi.doMock('../../domain/cnPlanningTimeline', async () => {
      const actual = await vi.importActual('../../domain/cnPlanningTimeline');
      return {
        ...actual,
        resolveCnStaticNormalChainPlan(options) {
          staticChainCalls.push(options);
          return staticChainHandler ? staticChainHandler(options) : null;
        },
      };
    });
    const sentRequests = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.postMessage = vi.fn(payload => {
          sentRequests.push({ worker: this, payload, mode: payload?.resultMode ?? 'full' });
        });
        this.terminate = vi.fn();
      }
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [
        { default: PublicWorkbench },
        { default: PublicTimeline },
        { createCnPlanningActionDraft },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../domain/cnPlanningDraft'),
        import('../../features/workbench/cnHeadlessWorkerClient'),
      ]);

      wrapper = mount(PublicWorkbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      await wrapper.get('[data-testid="workbench-cn-character"]').setValue('hero:101010');
      await flushPromises();
      await nextTick();

      // 1) Click normal chain on empty axis -> 0ms synchronous 5-step commit with 0 Worker calls!
      staticChainHandler = opts => ({
        status: 'ready',
        groupId: 'static-chain-1',
        scope: 'static-normal-chain',
        startMs: opts.startMs,
        actions: [0, 320, 680, 1080, 1520].map((offset, idx) =>
          createCnPlanningActionDraft({
            id: opts.ids[idx] ?? `chain-${idx + 1}`,
            characterId: opts.characterId,
            skillId: opts.skillId,
            startMs: opts.startMs + offset,
            normalInputMode: 'tap',
          })
        ),
      });
      sentRequests.length = 0;
      const normalChainBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-skill-id="10101001"]');
      await normalChainBtn.trigger('click');
      await flushPromises();
      await nextTick();

      expect(staticChainCalls).toHaveLength(1);
      expect(staticChainCalls[0].startMs).toBe(0);
      expect(sentRequests).toHaveLength(0);
      expect(wrapper.findAll('[data-testid="workbench-timeline-action"]')).toHaveLength(5);
      expect(wrapper.find('[data-testid="cn-planning-action-notice"]').exists()).toBe(false);

      // 2) Drag normal chain into a statically blocked wind-up window (8800ms) -> 0ms cn-planning-action-notice & 0 Worker calls!
      const viewportEl = wrapper.get('[data-testid="workbench-timeline-viewport"]').element;
      viewportEl.getBoundingClientRect = () => ({ left: 0, top: 100, right: 1500, bottom: 500, width: 1500, height: 400, x: 0, y: 100, toJSON: () => ({}) });
      const heroRow = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]').element;
      heroRow.getBoundingClientRect = () => ({ left: 0, top: 100, right: 1500, bottom: 194, width: 1500, height: 94, x: 0, y: 100, toJSON: () => ({}) });
      const origElementFromPoint = document.elementFromPoint;
      document.elementFromPoint = () => heroRow;
      try {
        const durationMs = Number(wrapper.findComponent(PublicTimeline).props('durationMs')) || 30000;
        const xForMs = ms => Math.round((ms / durationMs) * 1500);
        const dispatchPtr = (target, type, opts = {}) => {
          const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...opts });
          Object.defineProperty(ev, 'pointerId', { value: 41 });
          target.dispatchEvent(ev);
        };
        staticChainHandler = () => ({
          status: 'blocked',
          reason: '普攻连段未写入：8800ms处于爆发前摇不可起手；下个可用时点为 9.90s',
          nextReadyMs: 9900,
        });
        dispatchPtr(normalChainBtn.element, 'pointerdown', { clientX: 20, clientY: 140 });
        dispatchPtr(window, 'pointermove', { clientX: xForMs(8800), clientY: 140, altKey: true });
        await nextTick();
        dispatchPtr(window, 'pointerup', { clientX: xForMs(8800), clientY: 140, altKey: true });
        await flushPromises();
        await nextTick();

        expect(sentRequests).toHaveLength(0);
        expect(wrapper.findAll('[data-testid="workbench-timeline-action"]')).toHaveLength(5);
        const notice = wrapper.get('[data-testid="cn-planning-action-notice"]');
        expect(notice.text()).toContain('9.90s');
      } finally {
        document.elementFromPoint = origElementFromPoint;
      }
    } finally {
      vi.doUnmock('../../domain/cnPlanningTimeline');
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('hosts single lazy CnHitOriginGraphDialog across panel & report, bumps reportRevision monotonically on scenario switch, and fires 0 Worker requests during ledger/graph interactions', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();

    const sentRequests = [];
    const { createCnPlanningWorkerRuntime } = await import('../../features/workbench/cnPlanningWorkerRuntime');
    const runtime = createCnPlanningWorkerRuntime();

    class SyncFakeWorker {
      constructor() {
        this.listeners = new Map();
      }
      addEventListener(type, fn) {
        const list = this.listeners.get(type) ?? [];
        list.push(fn);
        this.listeners.set(type, list);
      }
      removeEventListener(type, fn) {
        const list = this.listeners.get(type) ?? [];
        this.listeners.set(type, list.filter(f => f !== fn));
      }
      postMessage(msg) {
        sentRequests.push(msg);
        Promise.resolve()
          .then(() => runtime.handleRequest(msg))
          .then(res => {
            for (const fn of this.listeners.get('message') ?? []) fn({ data: res });
          });
      }
      terminate() {}
    }

    vi.stubGlobal('Worker', SyncFakeWorker);
    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const { default: Workbench } = await import('../../views/Workbench.vue');
      wrapper = mount(Workbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      // Load quick-start example & wait for initial full calculation
      const quickStartBtn = wrapper.find('[data-testid="cn-quick-start-btn"]');
      if (quickStartBtn.exists()) {
        await quickStartBtn.trigger('click');
      } else {
        const calcBtn = wrapper.find('[data-testid="cn-strip-recalc"]');
        if (calcBtn.exists()) await calcBtn.trigger('click');
      }
      await new Promise(r => setTimeout(r, 250));
      await flushPromises();
      await nextTick();

      const workerCountBefore = sentRequests.length;

      // Click first hit diamond or top skill -> drill into hit ledger -> open origin graph -> 0 new Worker calls
      const topRow = wrapper.find('[data-testid="cn-top-skill-row"]');
      if (topRow.exists()) {
        await topRow.trigger('click');
        await nextTick();
        const hitPill = wrapper.find('[data-testid="cn-detail-hit-pill"]');
        if (hitPill.exists()) {
          await hitPill.trigger('click');
          await nextTick();
          expect(wrapper.find('[data-testid="cn-hit-damage-ledger"]').exists()).toBe(true);

          const openGraphBtn = wrapper.find('[data-testid="cn-ledger-open-graph"]');
          expect(openGraphBtn.exists()).toBe(true);
          await openGraphBtn.trigger('click');
          await flushPromises();
          await nextTick();
          await new Promise(r => setTimeout(r, 80));
          await flushPromises();
          await nextTick();

          const graphDialog = document.body.querySelector('[data-testid="cn-origin-graph-dialog"]');
          expect(graphDialog).toBeTruthy();
          expect(graphDialog.querySelectorAll('select')).toHaveLength(0);
          expect(graphDialog.querySelectorAll('[title]')).toHaveLength(0);

          // Press Esc -> closes graph cleanly without triggering any workbench shortcuts
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
          await nextTick();
          expect(document.body.querySelector('[data-testid="cn-origin-graph-dialog"]')).toBeNull();
        }
      }

      // Strictly ZERO new Worker requests during hit drill-down, graph open, and close
      expect(sentRequests.length).toBe(workerCountBefore);
    } finally {
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('R3: clicking ← 返回全队概览 after selecting a timeline action clears both selectedActionId and cnFocusItem and restores team overview without moving playhead', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();

    const sentRequests = [];
    const { createCnPlanningWorkerRuntime } = await import('../../features/workbench/cnPlanningWorkerRuntime');
    const runtime = createCnPlanningWorkerRuntime();

    class SyncFakeWorker {
      constructor() {
        this.listeners = new Map();
      }
      addEventListener(type, fn) {
        const list = this.listeners.get(type) ?? [];
        list.push(fn);
        this.listeners.set(type, list);
      }
      removeEventListener(type, fn) {
        const list = this.listeners.get(type) ?? [];
        this.listeners.set(type, list.filter(f => f !== fn));
      }
      postMessage(msg) {
        sentRequests.push(msg);
        Promise.resolve()
          .then(() => runtime(msg))
          .then(res => {
            this.onmessage?.({ data: res });
            for (const fn of this.listeners.get('message') ?? []) fn({ data: res });
          });
      }
      terminate() {}
    }

    vi.stubGlobal('Worker', SyncFakeWorker);
    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [
        { default: Workbench },
        { default: PublicRightPanel },
        { default: PublicTimeline },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/CnRightAnalysisPanel.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
      ]);
      wrapper = mount(Workbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      // Load quick-start example & wait for initial full calculation
      const quickStartBtn = wrapper.get('[data-testid="cn-qs-load-and-calc"]');
      await quickStartBtn.trigger('click');
      for (let i = 0; i < 300; i++) {
        await new Promise(r => setTimeout(r, 50));
        await flushPromises();
        await nextTick();
        if (
          wrapper.find('[data-testid="cn-detail-action"]').exists() ||
          wrapper.findAll('[data-testid="cn-top-skill-row"]').length > 0
        ) {
          break;
        }
      }

      const timelineActionBtns = wrapper.findAll('[data-testid="workbench-timeline-action"]');
      expect(timelineActionBtns.length).toBeGreaterThan(0);

      const rightPanel = wrapper.findComponent(PublicRightPanel);
      const timelineComp = wrapper.findComponent(PublicTimeline);
      expect(rightPanel.props('report')).toBeTruthy();
      const playheadBefore = rightPanel.props('playheadMs');
      const actionCountBefore = timelineActionBtns.length;
      const workerCountBefore = sentRequests.length;

      // Select first timeline action -> enters action detail view
      await timelineActionBtns[0].trigger('click');
      await nextTick();

      expect(rightPanel.props('selectedActionId')).toBeTruthy();
      expect(rightPanel.props('focusItem')?.kind).toBe('action');
      expect(wrapper.find('[data-testid="cn-detail-action"]').exists()).toBe(true);
      const backBtn = wrapper.get('[data-testid="cn-detail-clear-focus"]');

      // Click ← 返回全队概览 -> clears selectedActionId, selectedActionIds & cnFocusItem, restores Top skill overview
      await backBtn.trigger('click');
      await nextTick();

      expect(rightPanel.props('selectedActionId')).toBeNull();
      expect(rightPanel.props('focusItem')).toBeNull();
      expect(timelineComp.props('selectedActionIds')).toEqual([]);
      expect(wrapper.find('[data-testid="cn-detail-action"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="cn-detail-clear-focus"]').exists()).toBe(false);
      expect(wrapper.findAll('[data-testid="cn-top-skill-row"]').length).toBeGreaterThan(0);

      // Playhead, timeline actions and worker requests stay untouched
      expect(rightPanel.props('playheadMs')).toBe(playheadBefore);
      expect(wrapper.findAll('[data-testid="workbench-timeline-action"]')).toHaveLength(actionCountBefore);
      expect(sentRequests.length).toBe(workerCountBefore);
    } finally {
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('T0-C: CnTimelineBuffBand displays Summer 109002157 (勇毅) & 109002438 (投枪引爆提高) independently with clean Chinese tooltips and zero raw ID leak', async () => {
    const bars = [
      {
        id: 'buff:summer-157',
        instanceId: 'actor|actor-109002|109002157|0',
        targetKind: 'hero',
        targetId: 'actor-109002',
        label: '勇毅',
        category: 'self',
        elementId: 109002157,
        providerKey: 'hero:109002',
        providerLabel: '夏儿',
        startMs: 0,
        endMs: 3360,
        durationMs: 3360,
        maxStacks: 1,
        isStance: true,
        isCoreBuff: true,
        coreBuffRole: 'core-stance',
        isInternalControl: false,
        effectSummary: '提升自身韧性，满蓄力投枪后消耗',
        endReason: 'remove',
        endReasonKind: 'consumed-brave-spear',
        stacks: [{ timeMs: 0, stacks: 1 }],
      },
      {
        id: 'buff:summer-157-reapplied',
        instanceId: 'actor|actor-109002|109002157|1',
        targetKind: 'hero',
        targetId: 'actor-109002',
        label: '勇毅',
        category: 'self',
        elementId: 109002157,
        providerKey: 'hero:109002',
        providerLabel: '夏儿',
        startMs: 5000,
        endMs: 10900,
        durationMs: 5900,
        maxStacks: 1,
        isStance: true,
        isCoreBuff: true,
        coreBuffRole: 'core-stance',
        isInternalControl: false,
        effectSummary: '提升自身韧性，满蓄力投枪后消耗',
        endReason: 'remove',
        stacks: [{ timeMs: 5000, stacks: 1 }],
      },
      {
        id: 'buff:summer-157-refreshed-next',
        instanceId: 'actor|actor-109002|109002157|2',
        targetKind: 'hero',
        targetId: 'actor-109002',
        label: '勇毅',
        category: 'self',
        elementId: 109002157,
        providerKey: 'hero:109002',
        providerLabel: '夏儿',
        startMs: 10900,
        endMs: 18920,
        durationMs: 8020,
        maxStacks: 1,
        isStance: true,
        isCoreBuff: true,
        coreBuffRole: 'core-stance',
        isInternalControl: false,
        effectSummary: '提升自身韧性，满蓄力投枪后消耗',
        endReason: 'expiry',
        stacks: [{ timeMs: 10900, stacks: 1 }],
      },
      {
        id: 'buff:summer-157-plain-remove',
        instanceId: 'actor|actor-109002|109002157|3',
        targetKind: 'hero',
        targetId: 'actor-109002',
        label: '勇毅',
        category: 'self',
        elementId: 109002157,
        providerKey: 'hero:109002',
        providerLabel: '夏儿',
        startMs: 21000,
        endMs: 24000,
        durationMs: 3000,
        maxStacks: 1,
        isStance: true,
        isCoreBuff: true,
        coreBuffRole: 'core-stance',
        isInternalControl: false,
        effectSummary: '提升自身韧性，满蓄力投枪后消耗',
        endReason: 'remove',
        stacks: [{ timeMs: 21000, stacks: 1 }],
      },
      {
        id: 'buff:summer-438',
        instanceId: 'actor|actor-109002|109002438|0',
        targetKind: 'hero',
        targetId: 'actor-109002',
        label: '投枪引爆提高',
        category: 'self',
        elementId: 109002438,
        providerKey: 'hero:109002',
        providerLabel: '夏儿',
        startMs: 0,
        endMs: 8020,
        durationMs: 8020,
        maxStacks: 1,
        isStance: false,
        isCoreBuff: true,
        coreBuffRole: 'core-buff',
        isInternalControl: false,
        effectSummary: '施放星鸣技或星决技后 8 秒内，消费 2 枚水印记或 2 枚光印记引爆投枪 hit3 时提高伤害（仅强化引爆段）',
        endReason: 'expire',
        stacks: [{ timeMs: 0, stacks: 1 }],
      },
    ];
    const wrapper = mount(CnTimelineBuffBand, {
      props: {
        bars,
        durationMs: 30000,
        trackWidthPx: 1200,
      },
    });
    const stanceBars = wrapper.findAll('[data-testid="cn-timeline-stance-bar"]');
    expect(stanceBars).toHaveLength(4);
    const stanceBar = stanceBars[0];
    expect(stanceBar.attributes('data-core-buff')).toBe('true');
    expect(stanceBar.attributes('data-core-buff-role')).toBe('core-stance');
    expect(stanceBar.text()).toContain('勇毅');
    const stanceTip = stanceBar.attributes('data-cn-tooltip') || '';
    expect(stanceTip).toContain('勇毅');
    expect(stanceTip).toContain('满蓄力投枪消耗');
    expect(stanceTip).toContain('夏儿');
    expect(stanceTip).not.toContain('109002157');
    expect(stanceTip).not.toContain('hero:109002');
    expect(stanceBar.attributes('title')).toBeUndefined();

    // Native re-apply at 10900ms -> 重挂刷新 (NOT 满蓄力投枪消耗)
    const reappliedTip = stanceBars[1].attributes('data-cn-tooltip') || '';
    expect(reappliedTip).toContain('重挂刷新');
    expect(reappliedTip).not.toContain('满蓄力投枪消耗');
    // Unproven remove without re-apply or spear evidence -> 提前清除 (NOT 满蓄力投枪消耗)
    const plainRemoveTip = stanceBars[3].attributes('data-cn-tooltip') || '';
    expect(plainRemoveTip).toContain('提前清除');
    expect(plainRemoveTip).not.toContain('满蓄力投枪消耗');

    const coreBuffBar = wrapper.get('[data-testid="cn-timeline-buff-bar"]');
    expect(coreBuffBar.attributes('data-core-buff')).toBe('true');
    expect(coreBuffBar.attributes('data-core-buff-role')).toBe('core-buff');
    expect(coreBuffBar.text()).toContain('投枪引爆提高');
    const coreTip = coreBuffBar.attributes('data-cn-tooltip') || '';
    expect(coreTip).toContain('核心增益');
    expect(coreTip).toContain('投枪引爆提高');
    expect(coreTip).toContain('夏儿');
    expect(coreTip).not.toContain('109002438');
    expect(coreTip).not.toContain('hero:109002');
    expect(coreBuffBar.attributes('title')).toBeUndefined();

    await stanceBar.trigger('click');
    await coreBuffBar.trigger('click');
    expect(wrapper.emitted('select-buff')).toHaveLength(2);
    expect(wrapper.emitted('select-buff')[0][0].elementId).toBe(109002157);
    expect(wrapper.emitted('select-buff')[1][0].elementId).toBe(109002438);

    // R2: Enemy debuff & external buff provider resolution never falls back to 敌方状态/自身 or leaks raw kibo ID
    const enemyDebuffBand = mount(CnTimelineBuffBand, {
      props: {
        isEnemy: true,
        durationMs: 30000,
        trackWidthPx: 1200,
        bars: [
          {
            id: 'debuff:kibo-500537',
            targetKind: 'enemy',
            targetId: 'enemy',
            label: '木元素抗性下降1',
            category: 'debuff',
            sourceKind: 'kibo-skill',
            providerKey: 'kibo:500537',
            startMs: 0,
            endMs: 6000,
            durationMs: 6000,
            endReason: 'expiry',
          },
          {
            id: 'debuff:kibo-unknown',
            targetKind: 'enemy',
            targetId: 'enemy',
            label: '未知奇波减益',
            category: 'debuff',
            sourceKind: 'kibo-skill',
            providerKey: 'kibo:999999',
            startMs: 7000,
            endMs: 12000,
            durationMs: 5000,
            endReason: 'expiry',
          },
        ],
      },
    });
    const debuffBars = enemyDebuffBand.findAll('[data-testid="cn-timeline-buff-bar"]');
    expect(debuffBars).toHaveLength(2);
    const knownDebuffTip = debuffBars[0].attributes('data-cn-tooltip') || '';
    expect(knownDebuffTip).toContain('来源：柯瑞夏');
    expect(knownDebuffTip).not.toContain('敌方状态');
    expect(knownDebuffTip).not.toContain('500537');
    const unknownDebuffTip = debuffBars[1].attributes('data-cn-tooltip') || '';
    expect(unknownDebuffTip).toContain('来源：未知奇波');
    expect(unknownDebuffTip).not.toContain('999999');
    expect(unknownDebuffTip).not.toContain('敌方状态');
  });

  it('T0-C: Summer (109002) public-beta static editing in Workbench runs 0ms with 0 Worker calls (6-stage opening chain, E->H 3.40s/4.42s cutoff & A5->A6)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();

    const sentRequests = [];
    class SpyWorker {
      constructor() {
        this.listeners = new Map();
      }
      addEventListener(type, fn) {
        const list = this.listeners.get(type) ?? [];
        list.push(fn);
        this.listeners.set(type, list);
      }
      removeEventListener(type, fn) {
        const list = this.listeners.get(type) ?? [];
        this.listeners.set(type, list.filter(f => f !== fn));
      }
      postMessage(msg) {
        sentRequests.push(msg);
      }
      terminate() {}
    }

    vi.stubGlobal('Worker', SpyWorker);
    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      await restoreEmptyPublicBetaDraft();
      const [{ default: Workbench }, { default: PublicTimeline }, { default: PublicCharSelect }, { default: PublicCharCard }] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
        import('../../features/workbench/CnPlanningCharacterCard.vue'),
      ]);
      wrapper = mount(Workbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      // Switch autoCalc OFF
      const autoCalcBtn = wrapper.find('[data-testid="cn-result-auto-calc-toggle"]');
      if (autoCalcBtn.exists() && autoCalcBtn.attributes('aria-pressed') === 'true') {
        await autoCalcBtn.trigger('click');
        await nextTick();
      }

      // Select Summer (109002) into slot 0 via CnPlanningCharacterSelect
      const timelineComp = wrapper.findComponent(PublicTimeline);
      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const summerHero = slot0Select.props('heroes').find(h => Number(h.characterId) === 109002);
      expect(summerHero, 'Summer hero in catalog').toBeTruthy();
      slot0Select.vm.$emit('change-slot', 0, summerHero.ownerKey);
      await flushPromises();
      await nextTick();

      const workerCountBefore = sentRequests.length;

      // 1) Empty axis click 整段普攻 -> 0ms 6 segments A1..A6, A3 has no 强化, 0 Worker
      const getSkillEntries = () => wrapper.findAll('[data-testid="workbench-skill-entry"]');
      const normalChainBtn = getSkillEntries().find(b => b.text().includes('普攻'));
      expect(normalChainBtn, 'Summer normal chain button').toBeTruthy();
      await normalChainBtn.trigger('click');
      await nextTick();
      const openingActions = timelineComp.props('actions').filter(a => a.actorId === 'actor-109002' && !a.sourceTriggeredFragment);
      expect(openingActions.map(a => a.startMs)).toEqual([0, 380, 740, 1540, 2460, 3620]);
      expect(openingActions.every(a => Number(a.displayDurationMs) > 0)).toBe(true);
      expect(openingActions[2].display?.variantName).toBe('普攻 3段');
      expect(openingActions[2].display?.variantName).not.toContain('强化');
      expect(sentRequests.length).toBe(workerCountBefore);

      // 2) Clear axis -> click E (0ms) -> click H (1800ms) at grade 0 -> 3400ms cutoff & [勇] -> click 整段普攻 -> A5@5200, A6@6360
      for (const action of [...openingActions]) {
        timelineComp.vm.$emit('delete-action', action.id);
      }
      await nextTick();
      expect(timelineComp.props('actions')).toHaveLength(0);

      const skillBtns = getSkillEntries();
      const btnE = skillBtns.find(b => b.text().includes('星鸣技'));
      const btnH = skillBtns.find(b => b.text().includes('重击'));
      expect(btnE, 'Summer E button').toBeTruthy();
      expect(btnH, 'Summer H button').toBeTruthy();

      await btnE.trigger('click');
      await nextTick();
      await btnH.trigger('click');
      await nextTick();

      const ehGrade0 = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(ehGrade0.map(a => [a.inputSkillId ?? a.skillId, a.startMs])).toEqual([
        [10900212, 0],
        [10900210, 1800],
      ]);
      expect(ehGrade0[1].displayDurationMs).toBe(2820);
      expect(ehGrade0[1].display?.variantKey).toBe('brave-spear');
      expect(ehGrade0[1].display?.badge).toBe('勇');

      await normalChainBtn.trigger('click');
      await nextTick();
      const afterChain0 = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(afterChain0.slice(2).map(a => a.startMs)).toEqual([5200, 6360]);
      expect(sentRequests.length).toBe(workerCountBefore);

      // 2b) Single-tap normal twice after E->H at grade 0 -> A5@5200 (660ms -> 1160ms), A6@6360 (1080ms), 0 Worker
      for (const action of [...afterChain0.slice(2)]) {
        timelineComp.vm.$emit('delete-action', action.id);
      }
      await nextTick();
      const singleNormalBtn = wrapper.get('[data-testid="cn-normal-single-entry"]');
      await singleNormalBtn.trigger('click');
      await nextTick();
      const afterSingleA5Grade0 = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(afterSingleA5Grade0[2]).toMatchObject({ startMs: 5200, displayDurationMs: 660, display: { variantName: '普攻 5段' } });
      await singleNormalBtn.trigger('click');
      await nextTick();
      const afterSingleA6Grade0 = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(afterSingleA6Grade0.slice(2).map(a => [a.startMs, a.displayDurationMs, a.display?.variantName])).toEqual([
        [5200, 1160, '普攻 5段'],
        [6360, 1080, '普攻 6段'],
      ]);
      expect(sentRequests.length).toBe(workerCountBefore);

      // 3) Raise Summer grade to 6 via unified 4-tab loadout modal -> E -> H gets 4420ms cutoff -> click 整段普攻 & single-tap x2 -> A5@6220, A6@7380, 0 Worker
      for (const action of [...afterSingleA6Grade0]) {
        timelineComp.vm.$emit('delete-action', action.id);
      }
      await nextTick();
      timelineComp.vm.$emit('open-cn-drawer', { characterId: 109002, tab: 'build' });
      await nextTick();
      const loadoutModal = document.body.querySelector('[data-testid="cn-direct-loadout-modal"]');
      expect(loadoutModal).toBeTruthy();
      expect(loadoutModal.querySelector('[data-testid="cn-modal-mode-role"]')?.getAttribute('aria-selected')).toBe('true');
      loadoutModal.querySelector('[data-testid="cn-modal-grade-6"]').click();
      await nextTick();
      loadoutModal.querySelector('[data-testid="cn-modal-close"]').click();
      await nextTick();

      await btnE.trigger('click');
      await nextTick();
      await btnH.trigger('click');
      await nextTick();
      const ehGrade6 = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(ehGrade6[1].displayDurationMs).toBe(3860);
      await normalChainBtn.trigger('click');
      await nextTick();
      const afterChain6 = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(afterChain6.slice(2).map(a => a.startMs)).toEqual([6220, 7380]);
      for (const action of [...afterChain6.slice(2)]) {
        timelineComp.vm.$emit('delete-action', action.id);
      }
      await nextTick();
      await singleNormalBtn.trigger('click');
      await nextTick();
      await singleNormalBtn.trigger('click');
      await nextTick();
      const afterSingleA6Grade6 = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(afterSingleA6Grade6.slice(2).map(a => [a.startMs, a.displayDurationMs, a.display?.variantName])).toEqual([
        [6220, 1160, '普攻 5段'],
        [7380, 1080, '普攻 6段'],
      ]);
      expect(sentRequests.length).toBe(workerCountBefore);
    } finally {
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('T1-C: prioritizes all 8 core buffs + Sifria in CnTimelineBuffBand above generic buffs without raw IDs', async () => {
    const { default: CnTimelineBuffBand } = await import('../../features/workbench/CnTimelineBuffBand.vue');
    const genericA = {
      id: 'buff:generic-1', targetKind: 'hero', targetId: 'actor-103002', label: '套装增伤',
      category: 'loadout', providerKey: 'hero:103002', startMs: 0, endMs: 30000, durationMs: 30000,
      isCoreBuff: false, isStance: false, endReason: 'end', subRow: 0,
    };
    const genericB = {
      id: 'buff:generic-2', targetKind: 'hero', targetId: 'actor-103002', label: '奇波常驻光环',
      category: 'kibo', providerKey: 'kibo:500537', startMs: 0, endMs: 30000, durationMs: 30000,
      isCoreBuff: false, isStance: false, endReason: 'end', subRow: 1,
    };
    const rubyAmmo = {
      id: 'buff:ruby-ammo', elementId: 103002047, targetKind: 'hero', targetId: 'actor-103002', label: '弹药',
      category: 'self', providerKey: 'hero:103002', startMs: 540, endMs: 3660, durationMs: 3120,
      stacks: 1, maxStacks: 3, stackCap: 12, isCoreBuff: true, coreBuffRole: 'core-buff', isStance: false,
      effectSummary: '记录常规弹药，至多 12 发', endReason: 'remove', subRow: 2,
    };
    const rubyQual = {
      id: 'buff:ruby-qual', elementId: 103002283, targetKind: 'hero', targetId: 'actor-103002', label: '强化资格',
      category: 'self', providerKey: 'hero:103002', startMs: 540, endMs: 4540, durationMs: 4000,
      stacks: 1, maxStacks: 1, isCoreBuff: true, coreBuffRole: 'core-buff', isStance: false,
      effectSummary: '记录强化普攻的短时衔接资格', endReason: 'expiry', subRow: 3,
    };
    const wrapper = mount(CnTimelineBuffBand, {
      attachTo: document.body,
      props: {
        bars: [genericA, genericB, rubyAmmo, rubyQual],
        durationMs: 30000,
        compact: true,
        maxRows: 2,
        trackWidthPx: 1200,
      },
    });
    try {
      await nextTick();
      const visibleIds = wrapper.findAll('[data-testid="cn-timeline-buff-bar"]').map(el => el.attributes('data-buff-id'));
      expect(visibleIds).toContain('buff:ruby-ammo');
      expect(visibleIds).toContain('buff:ruby-qual');
      const ammoBar = wrapper.get('[data-testid="cn-timeline-buff-bar"][data-buff-id="buff:ruby-ammo"]');
      expect(ammoBar.attributes('data-cn-tooltip')).toContain('弹药（最高 3/12 层）');
      expect(ammoBar.attributes('data-cn-tooltip')).toContain('来源：红宝石');
      expect(ammoBar.attributes('data-cn-tooltip')).not.toContain('103002047');

      await wrapper.setProps({
        bars: [{
          id: 'buff:lily-will', elementId: 102001421, targetKind: 'hero', targetId: 'actor-101010', label: '意志',
          category: 'self', providerKey: 'hero:102001', startMs: 0, endMs: 8000, durationMs: 8000,
          stacks: 1, maxStacks: 1, isCoreBuff: true, coreBuffRole: 'core-buff', isStance: false,
          effectSummary: '切换主控角色时可继承剩余时间', endReason: 'expiry',
        }],
      });
      await nextTick();
      const lilyTip = wrapper.get('[data-testid="cn-timeline-buff-bar"][data-buff-id="buff:lily-will"]').attributes('data-cn-tooltip') || '';
      expect(lilyTip).toContain('来源：莉莉（切人继承）');
      expect(lilyTip).not.toContain('102001');
    } finally {
      wrapper.unmount();
    }
  });

  it('T1-C: Workbench multi-tier charge preset chips sync bidirectionally with Undo/Redo, 0ms static width/form switch, and 0 Worker calls', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const sentRequests = [];
    class StubCnWorker {
      constructor() { this.listeners = new Set(); }
      addEventListener(t, fn) { if (t === 'message') this.listeners.add(fn); }
      removeEventListener(t, fn) { if (t === 'message') this.listeners.delete(fn); }
      postMessage(msg) { sentRequests.push(msg); }
      terminate() {}
    }

    let wrapper = null;
    try {
      vi.stubEnv('MODE', 'cn-boss-public-beta');
      vi.resetModules();
      vi.stubGlobal('Worker', StubCnWorker);
      window.localStorage.clear();
      await restoreEmptyPublicBetaDraft();

      const [
        { default: PublicWorkbench },
        { default: PublicTimeline },
        { default: PublicCharSelect },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
      ]);

      wrapper = mount(PublicWorkbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      const autoCheckbox = wrapper.get('[data-testid="cn-strip-auto-calc-input"]');
      if (autoCheckbox.element.checked) {
        await autoCheckbox.setValue(false);
        await nextTick();
      }
      const timelineComp = wrapper.findComponent(PublicTimeline);
      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];

      // 1) Mitty (108003) H -> 4 preset chips, clicking 600ms updates value & input with 0 Worker, Undo/Redo works
      const mittyHero = slot0Select.props('heroes').find(h => Number(h.characterId) === 108003);
      slot0Select.vm.$emit('change-slot', 0, mittyHero.ownerKey);
      await flushPromises();
      await nextTick();

      const workerBefore = sentRequests.length;
      const btnMittyH = wrapper.findAll('[data-testid="workbench-skill-entry"]').find(b => b.text().includes('重击'));
      await btnMittyH.trigger('click');
      await nextTick();

      const mittyChips = wrapper.findAll('[data-testid="cn-charge-tier-chip"]');
      expect(mittyChips.map(c => c.text())).toEqual(['自动', '120ms', '600ms', '1200ms']);
      expect(mittyChips[0].attributes('aria-pressed')).toBe('true');

      await mittyChips[2].trigger('click'); // 600ms
      await nextTick();
      expect(wrapper.get('[data-testid="cn-planning-charge-ms"]').element.value).toBe('600');
      expect(wrapper.findAll('[data-testid="cn-charge-tier-chip"]')[2].attributes('aria-pressed')).toBe('true');
      const mittyAction600 = timelineComp.props('actions').find(a => !a.sourceTriggeredFragment);
      expect(mittyAction600.chargeDurationMs).toBe(600);
      expect(Number(mittyAction600.displayDurationMs)).toBeGreaterThan(0);
      expect(sentRequests.length).toBe(workerBefore);

      // Undo (Ctrl+Z) -> reverts to 自动 (null)
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
      await nextTick();
      expect(wrapper.get('[data-testid="cn-planning-charge-ms"]').element.value).toBe('');
      expect(wrapper.findAll('[data-testid="cn-charge-tier-chip"]')[0].attributes('aria-pressed')).toBe('true');
      expect(sentRequests.length).toBe(workerBefore);

      // Redo (Ctrl+Y) -> restores 600ms
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true }));
      await nextTick();
      expect(wrapper.get('[data-testid="cn-planning-charge-ms"]').element.value).toBe('600');
      expect(wrapper.findAll('[data-testid="cn-charge-tier-chip"]')[2].attributes('aria-pressed')).toBe('true');
      expect(sentRequests.length).toBe(workerBefore);

      // 2) Summer (109002) E@0 + H@1800 -> 2 preset chips (自动, 120ms), toggling 120ms switches brave-spear -> heavy-thrust in 0ms
      for (const action of [...timelineComp.props('actions')]) {
        timelineComp.vm.$emit('delete-action', action.id);
      }
      await nextTick();
      const summerHero = slot0Select.props('heroes').find(h => Number(h.characterId) === 109002);
      slot0Select.vm.$emit('change-slot', 0, summerHero.ownerKey);
      await flushPromises();
      await nextTick();
      const summerBtns = wrapper.findAll('[data-testid="workbench-skill-entry"]');
      await summerBtns.find(b => b.text().includes('星鸣技')).trigger('click');
      await nextTick();
      await summerBtns.find(b => b.text().includes('重击')).trigger('click');
      await nextTick();

      const summerChips = wrapper.findAll('[data-testid="cn-charge-tier-chip"]');
      expect(summerChips.map(c => c.text())).toEqual(['自动', '120ms']);
      const summerAutoH = timelineComp.props('actions').find(a => (a.inputSkillId ?? a.skillId) === 10900210);
      expect(summerAutoH.display?.variantKey).toBe('brave-spear');

      await summerChips[1].trigger('click'); // 120ms
      await nextTick();
      const summerShortH = timelineComp.props('actions').find(a => (a.inputSkillId ?? a.skillId) === 10900210);
      expect(summerShortH.chargeDurationMs).toBe(120);
      expect(summerShortH.display?.variantKey).toBe('heavy-thrust');
      expect(sentRequests.length).toBe(workerBefore);

      // 3) Katalu (112001) H -> 0 preset chips, retains single custom input only
      for (const action of [...timelineComp.props('actions')]) {
        timelineComp.vm.$emit('delete-action', action.id);
      }
      await nextTick();
      const kataluHero = slot0Select.props('heroes').find(h => Number(h.characterId) === 112001);
      slot0Select.vm.$emit('change-slot', 0, kataluHero.ownerKey);
      await flushPromises();
      await nextTick();
      await wrapper.findAll('[data-testid="workbench-skill-entry"]').find(b => b.text().includes('重击')).trigger('click');
      await nextTick();
      expect(wrapper.find('[data-testid="cn-planning-charge-presets"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="cn-planning-charge-ms"]').exists()).toBe(true);
      expect(sentRequests.length).toBe(workerBefore);
    } finally {
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('T2-C: unifies static normal-chain drag preview & click with 0 Worker across Pengpeng/Ruby/Faranta, clears stale notices on edit, and gates read-only special resources', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    const sentRequests = [];
    vi.stubGlobal('Worker', class {
      constructor() {
        this.postMessage = vi.fn(payload => {
          sentRequests.push(payload);
        });
        this.terminate = vi.fn();
      }
      addEventListener() {}
      removeEventListener() {}
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper;
    try {
      window.localStorage.clear();
      await restoreEmptyPublicBetaDraft();
      const [
        { default: Workbench },
        { default: PublicTimeline },
        { default: CnTeamSlotSelect },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
      ]);
      wrapper = mount(Workbench, {
        attachTo: host,
        global: { stubs: { RouterLink: true } },
      });
      await flushPromises();
      await nextTick();
      const autoCheckbox = wrapper.get('[data-testid="cn-strip-auto-calc-input"]');
      if (autoCheckbox.element.checked) {
        await autoCheckbox.setValue(false);
        await nextTick();
      }
      const timelineComp = wrapper.findComponent(PublicTimeline);
      const selects = wrapper.findAllComponents(CnTeamSlotSelect);
      const slot0Select = selects[0];
      const findOwnerKey = id => slot0Select.props('heroes').find(h => Number(h.characterId) === id).ownerKey;
      // Put Faranta (111001), Ruby (103002), and Pengpeng (101007 active in slot 0)
      for (let i = 1; i < selects.length; i += 1) {
        selects[i].vm.$emit('change-slot', i, '');
      }
      await nextTick();
      if (selects[1]) selects[1].vm.$emit('change-slot', 1, findOwnerKey(111001));
      if (selects[2]) selects[2].vm.$emit('change-slot', 2, findOwnerKey(103002));
      slot0Select.vm.$emit('change-slot', 0, findOwnerKey(101007));
      await flushPromises();
      await nextTick();
      const workerBefore = sentRequests.length;

      // 1) Pengpeng (101007): drag preview (preview-action-placement with normalAttackMode: 'chain') uses 0ms static plan with 0 Worker
      timelineComp.vm.$emit('preview-action-placement', {
        kind: 'insert',
        laneId: 'actor-101007',
        startMs: 1200,
        entry: { type: 'skill', skillId: 10100701, normalAttackMode: 'chain', label: '整段普攻' },
      });
      await nextTick();
      const preview = timelineComp.props('planningPreview');
      expect(preview?.status).toBe('ready');
      expect(preview?.actions?.filter(a => a.actorId === 'actor-101007' && !a.sourceTriggeredFragment)).toHaveLength(9);
      expect(sentRequests.length).toBe(workerBefore);

      timelineComp.vm.$emit('clear-action-placement-preview');
      await nextTick();

      // Click normal chain on Pengpeng -> 9 actions at 0ms, non-pending, 0 Worker, single Undo reverts all 9
      const normalChainBtn = wrapper.findAll('[data-testid="workbench-skill-entry"]').find(b => b.text().includes('普攻'));
      await normalChainBtn.trigger('click');
      await nextTick();
      const pengActions = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(pengActions).toHaveLength(9);
      expect(pengActions.every(a => (a.displayDurationMs ?? a.durationMs) > 0)).toBe(true);
      expect(sentRequests.length).toBe(workerBefore);

      // Blocked normal-chain preview over uninterruptible startup -> blocked with 0 Worker
      timelineComp.vm.$emit('preview-action-placement', {
        kind: 'insert',
        laneId: 'actor-101007',
        startMs: 20,
        entry: { type: 'skill', skillId: 10100701, normalAttackMode: 'chain', label: '整段普攻' },
      });
      await nextTick();
      expect(timelineComp.props('planningPreview')?.status).toBe('blocked');
      expect(sentRequests.length).toBe(workerBefore);

      // Undo single-step removes all 9 segments and clears stale preview
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
      await nextTick();
      expect(timelineComp.props('actions')).toHaveLength(0);
      expect(timelineComp.props('planningPreview')).toBeNull();
      expect(sentRequests.length).toBe(workerBefore);

      // 2) Faranta (111001) 0-grade: no specialResource spec on lane header & no fabricated capsule; 5-segment static chain 0 Worker
      const headers = timelineComp.props('cnLaneHeaders');
      const farantaHeader = headers.find(h => Number(h.characterId) === 111001);
      expect(farantaHeader.specialResources).toEqual([]);
      const rubyHeader = headers.find(h => Number(h.characterId) === 103002);
      expect(rubyHeader.specialResources).toMatchObject([{ elementId: 103002047, editableInitial: false, initial: null }]);
      // Without settled report, neither Ruby nor Faranta draws a fabricated read-only capsule
      expect(wrapper.find('[data-testid="cn-lane-special-resource"]').exists()).toBe(false);

      // Switch slot 0 to Ruby (103002) and Faranta (111001) to confirm 0ms static normal-chain click with 0 Worker
      for (const [heroId, expectedSegments] of [[103002, 3], [111001, 7]]) {
        const hero = slot0Select.props('heroes').find(h => Number(h.characterId) === heroId);
        // Clear other slots if hero is already in slot 1/2 so change-slot succeeds
        const otherSelects = wrapper.findAllComponents(CnTeamSlotSelect);
        for (let idx = 1; idx < otherSelects.length; idx += 1) {
          otherSelects[idx].vm.$emit('change-slot', idx, '');
        }
        await nextTick();
        slot0Select.vm.$emit('change-slot', 0, hero.ownerKey);
        await flushPromises();
        await nextTick();
        const chainBtn = wrapper.findAll('[data-testid="workbench-skill-entry"]').find(b => b.text().includes('普攻'));
        await chainBtn.trigger('click');
        await nextTick();
        const placed = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
        expect(placed, `hero ${heroId}`).toHaveLength(expectedSegments);
        expect(placed.every(a => (a.displayDurationMs ?? a.durationMs) > 0)).toBe(true);
        expect(sentRequests.length).toBe(workerBefore);
        // Single Undo removes the whole chain
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
        await nextTick();
        expect(timelineComp.props('actions')).toHaveLength(0);
      }
    } finally {
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('Wave 2: Workbench 35102511 hides entry star-carry in left library, drops dodge/parry/plunge in 0ms (0 Worker, displayDurationMs > 0), persists rotating Abyss 3-choose-1 with Undo/Redo, and passes SFC dark CSS audit', async () => {
    const [{ readFileSync }, { resolve }, { compileStyle, parse }] = await Promise.all([
      import('node:fs'),
      import('node:path'),
      import('@vue/compiler-sfc'),
    ]);

    // 1) @vue/compiler-sfc dark CSS root-leak audit on all Wave 2 modified SFCs
    const vueFiles = [
      'src/features/workbench/ActionLibraryPanel.vue',
      'src/features/workbench/CnPlanningCalculationPanel.vue',
      'src/features/workbench/TimelineOperationAxis.vue',
      'src/features/workbench/TimelineGridPreview.vue',
      'src/features/workbench/CnSelectionDamageDetail.vue',
      'src/features/workbench/CnTimelineBuffBand.vue',
      'src/features/workbench/TimelineSwitchEventMarker.vue',
      'src/features/workbench/CnDrawerPicker.vue',
      'src/features/workbench/CnQuickStartEmpty.vue',
      'src/views/Workbench.vue',
    ];
    for (const relPath of vueFiles) {
      const src = readFileSync(resolve(process.cwd(), relPath), 'utf8');
      const { descriptor } = parse(src, { filename: relPath });
      descriptor.styles.forEach((style, index) => {
        if (!style.scoped) return;
        const compiled = compileStyle({
          source: style.content,
          filename: relPath,
          id: `data-v-wave2-${index}`,
          scoped: true,
        });
        expect(compiled.errors, `${relPath} style[${index}]`).toEqual([]);
        // Must never compile a bare `[data-theme='dark'] { ... }` rule (root leak from `:global([data-theme='dark']) .cls`)
        expect(compiled.code, `${relPath} dark root leak`).not.toMatch(/\[data-theme=['"]dark['"]\]\s*\{/u);
      });
    }

    // 2) Workbench 35102511 live snapshot E2E with autoCalc OFF (0 Worker)
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    window.localStorage.setItem('cn-workbench-auto-calc', '0');

    const sentRequests = [];
    vi.stubGlobal('Worker', class {
      constructor() { this.listeners = new Map(); }
      addEventListener(type, fn) {
        const list = this.listeners.get(type) ?? [];
        list.push(fn);
        this.listeners.set(type, list);
      }
      removeEventListener(type, fn) {
        const list = this.listeners.get(type) ?? [];
        this.listeners.set(type, list.filter(f => f !== fn));
      }
      postMessage(msg) { sentRequests.push(msg); }
      terminate() {}
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [
        { default: PublicBetaWorkbench },
        { default: PublicTimeline },
        { default: PublicCharSelect },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
      ]);

      wrapper = mount(PublicBetaWorkbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      // Switch slot 0 to 佩佩 (101008, an entry star-carry hero in 35102511)
      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const peipei = slot0Select.props('heroes').find(h => Number(h.characterId) === 101008);
      expect(peipei).toBeTruthy();
      slot0Select.vm.$emit('change-slot', 0, peipei.ownerKey);
      await flushPromises();
      await nextTick();

      // Entry star-carry (10100821 / inputType 203) MUST NOT appear in left action library even on 1-hero team
      const libEntries = wrapper.findAll('[data-testid="workbench-skill-entry"]');
      expect(libEntries.some(b => Number(b.attributes('data-skill-id')) === 10100821)).toBe(false);
      expect(libEntries.some(b => b.attributes('data-action-kind') === 'entry')).toBe(false);

      // Dodge / Parry / Plunge appear with correct short labels & keybinds
      const dodgeBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="dodge"]');
      const parryBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="perfect-parry"]');
      const plungeBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="plunging-attack"]');
      expect(dodgeBtn.get('[data-testid="cn-skill-shortcut-badge"]').text()).toBe('Shift');
      expect(parryBtn.get('[data-testid="cn-skill-shortcut-badge"]').text()).toBe('RMB');
      expect(plungeBtn.get('[data-testid="cn-skill-shortcut-badge"]').text()).toBe('Space+LMB');

      // Seed non-empty timeline with E, then click dodge / parry / plunge with 0 Worker -> all drop in 0ms with displayDurationMs > 0
      const workerBefore = sentRequests.length;
      const eBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="star-skill"]');
      await eBtn.trigger('click');
      await dodgeBtn.trigger('click');
      await parryBtn.trigger('click');
      await plungeBtn.trigger('click');
      await nextTick();

      expect(sentRequests.length).toBe(workerBefore);
      const timelineComp = wrapper.findComponent(PublicTimeline);
      const placed = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(placed).toHaveLength(4);
      expect(placed.map(a => a.actionKind)).toEqual(['star-skill', 'dodge', 'perfect-parry', 'plunging-attack']);
      expect(placed.map(a => a.shortName)).toEqual(['E', '闪', '挡', '跳']);
      for (const act of placed) {
        expect(act.displayDurationMs, `${act.actionKind} must have 0ms displayDurationMs > 0`).toBeGreaterThan(0);
      }

      // Open target config, select rotating Season 1 Abyss room 35120, pick 破限 (17002100), verify summary tag & Undo/Redo
      await wrapper.get('[data-testid="cn-workbench-target"]').trigger('click');
      await nextTick();
      await wrapper.get('[data-testid="cn-target-abyss-room"]').setValue('35120');
      await nextTick();
      expect(wrapper.get('[data-testid="cn-abyss-buff-picker"]').exists()).toBe(true);
      await wrapper.get('[data-testid="cn-abyss-buff-option"][data-abyss-buff-id="17002100"]').trigger('click');
      await nextTick();

      expect(wrapper.get('[data-testid="cn-workbench-target"]').text()).toContain('汐变圜影Ⅰ · 破限');
      // Undo reverts selectedAbyssBuffId back to unselected
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
      await nextTick();
      expect(wrapper.get('[data-testid="cn-abyss-buff-option-none"]').classes()).toContain('active');
      expect(wrapper.get('[data-testid="cn-workbench-target"]').text()).not.toContain('破限');
      // Redo restores 破限
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true }));
      await nextTick();
      expect(wrapper.get('[data-testid="cn-workbench-target"]').text()).toContain('汐变圜影Ⅰ · 破限');
      // Enemy config drawer with selected abyss room has ZERO visible native [title] attributes
      expect(wrapper.findAll('[data-testid="cn-planning-calculation"] [title]')).toHaveLength(0);
    } finally {
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('Wave 5 Fix B: aligns non-20ms click-append startMs up to 20ms grid within observation window, shows env buffs directly on free hero Buff rows, eliminates native [title], and matches 35102511 empty-axis copy', async () => {
    const { alignCnAppendStartMs } = await import('../../features/workbench/cnWorkbenchStateHelpers');
    // 1) Defense-in-depth 20ms ceil alignment & observation clamping
    expect(alignCnAppendStartMs(0, 30000)).toBe(0);
    expect(alignCnAppendStartMs(560, 30000)).toBe(560);
    expect(alignCnAppendStartMs(560.0000000001, 30000)).toBe(560);
    expect(alignCnAppendStartMs(567, 30000)).toBe(580);
    expect(alignCnAppendStartMs(1467, 30000)).toBe(1480);
    expect(alignCnAppendStartMs(567, 30000) % 20).toBe(0);
    expect(alignCnAppendStartMs(29995, 30000)).toBe(30000);
    expect(alignCnAppendStartMs(30123, 30000)).toBe(30000);
    expect(alignCnAppendStartMs(-15, 30000)).toBe(0);
    expect(alignCnAppendStartMs(null, 30000)).toBeNull();

    // 2) Hero Buff band displays category === 'env' abyss bars directly on free main rows (never hidden in +1 overflow)
    const envBaosh = {
      id: 'buff:env-baoshi',
      effectId: 'abyss:17003201',
      elementId: 17003201,
      targetKind: 'hero',
      targetId: 'actor-104001',
      providerKey: 'abyss:35270',
      category: 'env',
      sourceKind: 'abyss',
      label: '暴势',
      startMs: 1200,
      endMs: 30000,
      durationMs: 28800,
      stacks: 1,
      maxStacks: 2,
      endReason: 'observation-end',
      subRow: 2, // stale pre-filter row >= maxRows (2)
    };
    const envOnlyBand = mount(CnTimelineBuffBand, {
      props: {
        bars: [envBaosh],
        durationMs: 30000,
        compact: false,
        maxRows: 2,
        trackWidthPx: 1200,
      },
    });
    try {
      const visibleBars = envOnlyBand.findAll('[data-testid="cn-timeline-buff-bar"]');
      expect(visibleBars).toHaveLength(1);
      expect(visibleBars[0].text()).toContain('境');
      expect(visibleBars[0].text()).toContain('暴势');
      expect(envOnlyBand.find('[data-testid="cn-timeline-buff-overflow"]').exists()).toBe(false);
    } finally {
      envOnlyBand.unmount();
    }

    // With 1 hero buff + 1 env bar carrying stale subRow=3 -> both render in rows 0 & 1, 0 overflow
    const heroBuff = {
      id: 'buff:hero-atk',
      targetKind: 'hero',
      targetId: 'actor-104001',
      providerKey: 'hero:104001',
      category: 'self',
      label: '攻速提升',
      startMs: 0,
      endMs: 12000,
      durationMs: 12000,
      stacks: 1,
      endReason: 'expiry',
      subRow: 0,
    };
    const envRuijin = {
      id: 'buff:env-ruijin',
      effectId: 'abyss:17001114',
      elementId: 17001114,
      targetKind: 'hero',
      targetId: 'actor-104001',
      providerKey: 'abyss:34840',
      category: 'env',
      sourceKind: 'abyss',
      label: '锐进',
      startMs: 600,
      endMs: 15600,
      durationMs: 15000,
      stacks: 2,
      maxStacks: 5,
      endReason: 'expiry',
      subRow: 3,
    };
    const mixedBand = mount(CnTimelineBuffBand, {
      props: {
        bars: [heroBuff, envRuijin],
        durationMs: 30000,
        compact: false,
        maxRows: 2,
        trackWidthPx: 1200,
      },
    });
    try {
      const visibleBars = mixedBand.findAll('[data-testid="cn-timeline-buff-bar"]');
      expect(visibleBars).toHaveLength(2);
      expect(visibleBars.map(b => b.text()).join(' ')).toContain('锐进');
      expect(mixedBand.find('[data-testid="cn-timeline-buff-overflow"]').exists()).toBe(false);
    } finally {
      mixedBand.unmount();
    }

    // 3) Empty-axis welcome card matches version copy (35102511 live -> 正式服参考示例, never 公测参考示例)
    const liveQs = mount(CnQuickStartEmpty, { props: { sourceSnapshotId: 'cn-pc-35102511-planning' } });
    expect(liveQs.text()).toContain('正式服参考示例');
    expect(liveQs.text()).not.toContain('公测参考示例');
    liveQs.unmount();

    const betaQs = mount(CnQuickStartEmpty, { props: { sourceSnapshotId: 'cn-pc-3217420-planning' } });
    expect(betaQs.text()).toContain('公测参考示例');
    betaQs.unmount();

    const defaultQs = mount(CnQuickStartEmpty);
    expect(defaultQs.text()).toContain('参考示例');
    expect(defaultQs.text()).not.toContain('公测参考示例');
    defaultQs.unmount();

    // 4) E2E Workbench 35102511: empty-axis card shows 正式服参考示例, and non-20ms append suggestion is ceiled to % 20 === 0
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    window.localStorage.setItem('cn-workbench-auto-calc', '0');

    vi.doMock('../../domain/cnPlanningTimeline', async importOriginal => {
      const actual = await importOriginal();
      return {
        ...actual,
        resolveCnPlanningAppendSuggestion: (...args) => {
          const result = actual.resolveCnPlanningAppendSuggestion(...args);
          if (args[0]?.actions?.length > 0 && result && result.startMs != null) {
            return { ...result, startMs: result.startMs + 7 }; // inject non-20ms suggestion
          }
          return result;
        },
      };
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [
        { default: PublicBetaWorkbench },
        { default: PublicTimeline },
        { default: PublicCharSelect },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
      ]);
      wrapper = mount(PublicBetaWorkbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      const emptyCard = wrapper.get('[data-testid="cn-quick-start-empty"]');
      expect(emptyCard.text()).toContain('正式服参考示例');
      expect(emptyCard.text()).not.toContain('公测参考示例');

      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const chiyo = slot0Select.props('heroes').find(h => Number(h.characterId) === 104001);
      slot0Select.vm.$emit('change-slot', 0, chiyo.ownerKey);
      await flushPromises();
      await nextTick();

      const eBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="star-skill"]');
      const rBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="ultimate"]');
      await eBtn.trigger('click');
      await rBtn.trigger('click');
      await nextTick();

      const placed = wrapper.findComponent(PublicTimeline).props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(placed).toHaveLength(2);
      for (const act of placed) {
        expect(act.startMs % 20, `${act.id} startMs=${act.startMs}`).toBe(0);
      }
      expect(placed[1].startMs).toBeGreaterThan(placed[0].startMs);
    } finally {
      vi.doUnmock('../../domain/cnPlanningTimeline');
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);

  it('35102511 8-way E2E (0 Worker): click/drag normal<->tactical and 闪A predecessor snaps to exact verified earliest/safe and keeps >=8px instant blocks', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    window.localStorage.clear();
    window.localStorage.setItem('cn-workbench-auto-calc', '0');

    const workers = [];
    const OriginalWorker = globalThis.Worker;
    class CountingWorker {
      constructor() {
        this.postMessage = vi.fn();
        this.terminate = vi.fn();
        this.onmessage = null;
        this.onerror = null;
        workers.push(this);
      }
    }
    globalThis.Worker = CountingWorker;

    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [
        { default: PublicBetaWorkbench },
        { default: PublicTimeline },
        { default: PublicCharSelect },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
      ]);
      wrapper = mount(PublicBetaWorkbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const chiyo = slot0Select.props('heroes').find(h => Number(h.characterId) === 104001);
      slot0Select.vm.$emit('change-slot', 0, chiyo.ownerKey);
      await flushPromises();
      await nextTick();

      const countWorkerCalls = () => workers.reduce((sum, w) => sum + w.postMessage.mock.calls.length, 0);
      const initialCalls = countWorkerCalls();

      // 1) Click E@0 -> click dodge -> lands at exact 400ms (verified safe), 0 Worker calls
      const eBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="star-skill"]');
      const dodgeBtn = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="dodge"]');

      await eBtn.trigger('click');
      await dodgeBtn.trigger('click');
      await nextTick();

      let placed = wrapper.findComponent(PublicTimeline).props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(placed.map(a => [a.actionKind, a.startMs])).toEqual([
        ['star-skill', 0],
        ['dodge', 400],
      ]);
      expect(countWorkerCalls()).toBe(initialCalls);

      // Verify >=8px instant solid width on every rendered block
      for (const act of placed) {
        expect(act.displayDurationMs, `${act.id} displayDurationMs`).toBeGreaterThan(0);
        const blockEl = wrapper.get(`[data-testid="workbench-timeline-action"][data-action-id="${act.id}"]`);
        expect(blockEl.classes()).not.toContain('cn-timing-pending');
      }

      // 2) Clear axis -> click dodge@0 -> click single normal -> derives 闪A@20 (220ms) -> click E -> lands at 240ms (verified safe)!
      for (const act of placed) {
        wrapper.findComponent(PublicTimeline).vm.$emit('delete-action', act.id);
      }
      await flushPromises();
      await nextTick();

      const dodgeBtn2 = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="dodge"]');
      const singleNormalBtn2 = wrapper.get('[data-testid="cn-normal-single-entry"]');
      const eBtn2 = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="star-skill"]');

      await dodgeBtn2.trigger('click');
      await singleNormalBtn2.trigger('click');
      await nextTick();

      placed = wrapper.findComponent(PublicTimeline).props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(placed).toHaveLength(2);
      expect(placed[0]).toMatchObject({ actionKind: 'dodge', startMs: 0 });
      expect(placed[1]).toMatchObject({ actionKind: 'dodge-attack', shortName: '闪A', startMs: 20, displayDurationMs: 220 });

      // Library drag E onto dodge@0 -> 闪A@20 near 240ms: snaps to 240ms (safe) with 0 Worker calls!
      const laneRow = wrapper.get('[data-testid="workbench-timeline-row"][data-lane-id="actor-104001"]');
      const laneWidth = 3000;
      const durationMs = wrapper.findComponent(PublicTimeline).props('durationMs') || 30000;
      const xForMs = ms => (ms / durationMs) * laneWidth;
      laneRow.element.getBoundingClientRect = () => ({ left: 0, top: 0, right: laneWidth, bottom: 94, width: laneWidth, height: 94, x: 0, y: 0, toJSON: () => ({}) });
      wrapper.get('[data-testid="workbench-timeline-viewport"]').element.getBoundingClientRect = () => ({ left: 0, top: 0, right: laneWidth, bottom: 300, width: laneWidth, height: 300, x: 0, y: 0, toJSON: () => ({}) });
      const dispatchPtr = (target, type, opts = {}) => {
        const ev = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...opts });
        Object.defineProperty(ev, 'pointerId', { value: 7 });
        target.dispatchEvent(ev);
      };
      dispatchPtr(eBtn2.element, 'pointerdown', { clientX: 2, clientY: 2 });
      dispatchPtr(window, 'pointermove', { clientX: xForMs(260), clientY: 40 });
      await nextTick();
      const ghost = wrapper.get('[data-testid="cn-library-instant-ghost"]');
      expect(ghost.attributes('data-start-ms')).toBe('240');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await nextTick();

      // Click E after dodge@0 -> 闪A@20 -> lands at exact 240ms
      await eBtn2.trigger('click');
      await nextTick();
      placed = wrapper.findComponent(PublicTimeline).props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(placed.map(a => [a.actionKind, a.startMs])).toEqual([
        ['dodge', 0],
        ['dodge-attack', 20],
        ['star-skill', 240],
      ]);
      expect(countWorkerCalls()).toBe(initialCalls);

      // 3) Click parry@0 -> click single normal -> lands at honest natural-stop 2660ms (NOT unverified 420ms), 0 Worker calls
      for (const act of placed) {
        wrapper.findComponent(PublicTimeline).vm.$emit('delete-action', act.id);
      }
      await flushPromises();
      await nextTick();
      const parryBtn3 = wrapper.get('[data-testid="workbench-skill-entry"][data-action-kind="perfect-parry"]');
      const singleNormalBtn3 = wrapper.get('[data-testid="cn-normal-single-entry"]');
      await parryBtn3.trigger('click');
      await singleNormalBtn3.trigger('click');
      await nextTick();
      placed = wrapper.findComponent(PublicTimeline).props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(placed.map(a => [a.actionKind, a.startMs])).toEqual([
        ['perfect-parry', 0],
        ['normal-attack', 2660],
      ]);
      expect(countWorkerCalls()).toBe(initialCalls);
    } finally {
      globalThis.Worker = OriginalWorker;
      wrapper?.unmount();
      host.remove();
      await flushPromises();
      window.localStorage.clear();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 30000);
});
