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
import CnTeamLoadoutCapsules from '../../features/workbench/CnTeamLoadoutCapsules.vue';
import CnResultStrip from '../../features/workbench/CnResultStrip.vue';
import CnMobileNav from '../../features/workbench/CnMobileNav.vue';
import CnQuickStartEmpty from '../../features/workbench/CnQuickStartEmpty.vue';
import CnCombatReportDialog from '../../features/workbench/CnCombatReportDialog.vue';
import ActionLibraryPanel from '../../features/workbench/ActionLibraryPanel.vue';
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

enableAutoUnmount(afterEach);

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
        skillSlot: 'E',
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
        skillSlot: 'Q',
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

    await wrapper.find('[data-testid="cn-density-compact"]').trigger('click');
    expect(wrapper.emitted('update:density')?.[0]?.[0]).toBe('compact');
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

  it('CnResultStrip renders total/DPS/delta% vs nonCriticalReference and enforces recovered crit lock', async () => {
    const report = {
      kind: 'cn-headless-result-report',
      observationEndMs: 10000,
      totals: { enemyHpDamage: 120000 },
      nonCriticalReference: { total: 100000, dps: 10000, windowMs: 10000, curve: [] },
    };
    const wrapper = mount(CnResultStrip, {
      props: { report, critMode: 2, critSeed: 12345, recoveredLocked: false, targetName: 'Lv70 木桩' },
    });

    expect(wrapper.find('[data-testid="cn-strip-total-damage"]').text()).toBe('120,000');
    expect(wrapper.find('[data-testid="cn-strip-dps"]').text()).toContain('12,000');
    expect(wrapper.find('[data-testid="cn-strip-crit-delta"]').text()).toContain('+20.0%');

    await wrapper.find('[data-testid="cn-strip-open-target"]').trigger('click');
    expect(wrapper.emitted('open-target')).toBeTruthy();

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

  it('CnTeamLoadoutCapsules, CnMobileNav, CnQuickStartEmpty, and WorkbenchPresetLibraryDialog emit expected events', async () => {
    const capWrapper = mount(CnTeamLoadoutCapsules, {
      props: {
        slots: [
          { slotId: 's1', characterId: 101010 },
          { slotId: 's2', characterId: null },
          { slotId: 's3', characterId: null },
        ],
        heroes: [{ characterId: 101010, name: '小玉' }],
        pets: [{ id: 500933, name: '浮云' }],
        petByCharacter: { 101010: { petId: 500933 } },
        activeCharacterId: 101010,
      },
    });
    expect(capWrapper.find('[data-testid="cn-team-capsule-0"]').text()).toContain('小玉');
    expect(capWrapper.find('[data-testid="cn-team-capsule-0"]').text()).toContain('浮云');
    await capWrapper.find('[data-testid="cn-team-capsule-0"]').trigger('click');
    expect(capWrapper.emitted('open-character')?.[0]?.[0]).toEqual({ slotIndex: 0, characterId: 101010 });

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
});
