// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import CnRightAnalysisPanel from '../../features/workbench/CnRightAnalysisPanel.vue';
import CnCombatReportDialog from '../../features/workbench/CnCombatReportDialog.vue';
import CnDamageCurve from '../../features/workbench/CnDamageCurve.vue';
import CnDamageDonutPanel from '../../features/workbench/CnDamageDonutPanel.vue';
import CnReportSummary from '../../features/workbench/CnReportSummary.vue';
import CnSelectionDamageDetail from '../../features/workbench/CnSelectionDamageDetail.vue';
import CnReportResourceCurves from '../../features/workbench/CnReportResourceCurves.vue';
import CnHitList from '../../features/workbench/CnHitList.vue';
import CnMultiplierTrace from '../../features/workbench/CnMultiplierTrace.vue';
import { computeCnDamageAttribution } from '../../simulation/projection/cnDamageAttribution';

enableAutoUnmount(afterEach);

function buildSampleReport() {
  const baseReport = {
    identity: { dataBuild: '3217420', mechanicsBuild: '3217420' },
    observationEndMs: 12000,
    actions: [
      { id: 'a-1', actorId: 'actor-101010', skillId: 10101012, startMs: 0, endMs: 1200 },
      { id: 'a-2', actorId: 'actor-109002', skillId: 10900212, startMs: 400, endMs: 1600 },
    ],
    actionsMeta: [],
    planningAdapter: {
      actionPresentations: {
        10101012: { standardName: '星鸣技', name: '风华引' },
        10900212: { standardName: '星鸣技', name: '炽羽斩' },
      },
      inputSkillNames: {
        10101012: '风华引',
        10900212: '炽羽斩',
      },
    },
    playerSwitchState: {
      roster: [
        { actorId: 'actor-101010', displayName: '小玉' },
        { actorId: 'actor-109002', displayName: '夏儿' },
      ],
      requests: [],
    },
    nativePets: {
      instances: [
        { instanceId: 'pet:actor-101010:500933', ownerActorId: 'actor-101010', petId: 500933, name: '浮云' },
      ],
      receipts: [],
      stops: [],
    },
    deltas: [
      { hitKey: 'h-hero-1', actionId: 'a-1', actorId: 'actor-101010', timeMs: 200, trackKey: 'enemyHpDamage', delta: 1000, skillId: 10101012, critical: true },
      { hitKey: 'h-kibo-1', actionId: null, actorId: 'actor-101010', timeMs: 600, trackKey: 'enemyHpDamage', delta: 500, skillId: 50093301, critical: false, sourceIdentity: { nativePetInstanceId: 'pet:actor-101010:500933' } },
    ],
    snapshots: [
      {
        hitKey: 'h-hero-1',
        actionId: 'a-1',
        actorId: 'actor-101010',
        timeMs: 200,
        trackKey: 'enemyHpDamage',
        skillId: 10101012,
        critical: true,
        before: { enemyHp: { currentValue: 10000, maxValue: 10000 }, enemyToughness: { currentValue: 1000, maxValue: 1000 }, selfEnergy: { currentValue: 40 } },
        after: { enemyHp: { currentValue: 9000, maxValue: 10000 }, enemyToughness: { currentValue: 700, maxValue: 1000 }, selfEnergy: { currentValue: 60 } },
        calculationBreakdown: {
          nativeBaseFormula: { formulaId: 101, value: 600, diagnostics: [] },
          world: 600,
          unifiedDefense: 500,
          element: 500,
          general: 750,
          ordinaryCritical: 1000,
          propertyTags: { tags: [301], scope: 'parsed-element-types' },
        },
        calculationTrace: [
          {
            name: 'native-base-formula',
            formulaId: 101,
            value: 600,
            stepContext: { stat: 'attack', attributeId: 1, baseValue: 500, fullValue: 600 },
            bucketInputs: [
              {
                instanceKey: 'actor|actor-101010|cn-pet-passive:500933',
                providerKey: 'kibo:500933',
                effectId: 'cn-pet-passive:500933:atk',
                origin: 'kibo-passive',
                bucket: 'dynamicPercent',
                attributeId: 1,
                value: 2000,
                side: 'attacker',
                label: '浮云加攻',
                petId: 500933,
                ownerActorId: 'actor-101010',
              },
            ],
          },
          { name: 'world', value: 600 },
          { name: 'unified-defense', value: 500 },
          { name: 'element', value: 500 },
          {
            name: 'general',
            value: 750,
            stepContext: { baseDamageUp: 0, effectiveDamageUp: 0.5, baseDamageDown: 0, effectiveDamageDown: 0 },
            bucketInputs: [
              {
                instanceKey: 'actor|actor-101010|cn-mark:fire:holding',
                providerKey: 'hero:109002',
                effectId: 'cn-mark:fire:holding',
                origin: 'mark',
                bucket: 'dynamicExtra',
                attributeId: 21,
                value: 2500,
                side: 'attacker',
                label: '火印记',
              },
              {
                instanceKey: 'actor|actor-101010|abyss:34870',
                providerKey: 'abyss:34870',
                effectId: 'abyss:34870',
                origin: 'abyss-entry',
                bucket: 'dynamicExtra',
                attributeId: 21,
                value: 2500,
                side: 'attacker',
                label: '深渊祝福',
              },
            ],
          },
          { name: 'ordinary-critical', value: 1000 },
        ],
      },
      {
        hitKey: 'h-kibo-1',
        actionId: null,
        actorId: 'actor-101010',
        timeMs: 600,
        trackKey: 'enemyHpDamage',
        skillId: 50093301,
        critical: false,
        sourceIdentity: { nativePetInstanceId: 'pet:actor-101010:500933' },
        before: { enemyHp: { currentValue: 9000 }, enemyToughness: { currentValue: 700 }, selfEnergy: { currentValue: 60 } },
        after: { enemyHp: { currentValue: 8500 }, enemyToughness: { currentValue: 700 }, selfEnergy: { currentValue: 60 } },
        calculationBreakdown: {
          nativeBaseFormula: { formulaId: 201, value: 500, diagnostics: [] },
          unifiedDefense: 500,
        },
        calculationTrace: [
          { name: 'native-base-formula', formulaId: 201, value: 500, bucketInputs: [] },
          { name: 'unified-defense', value: 500 },
        ],
      },
    ],
    timelineOverlays: {
      buffBars: [
        {
          id: 'buff:kibo-1',
          effectId: 'cn-pet-passive:500933:atk',
          providerKey: 'kibo:500933',
          category: 'kibo',
          targetKind: 'hero',
          targetId: 'actor-101010',
          label: '浮云加攻',
          effectSummary: '攻击 +20%',
          startMs: 0,
          endMs: 6000,
          stacks: 1,
          refreshTimesMs: [2000],
          endReason: 'expiry',
          subRow: 0,
        },
      ],
      enemyDebuffs: [],
      markTracks: [
        {
          elementId: 150,
          element: 'fire',
          maxStacks: 2,
          segments: [
            {
              id: 'mark:150:0:100',
              elementId: 150,
              element: 'fire',
              startMs: 100,
              endMs: 4000,
              stacks: 2,
              maxStacks: 2,
              applierActorId: 'actor-109002',
              providerKey: 'hero:109002',
              endKind: 'consume',
              consumedStacks: 2,
            },
          ],
          events: [
            { timeMs: 100, actorId: 'actor-109002', stacksBefore: 0, stacksAfter: 2, kind: 'change' },
            { timeMs: 4000, actorId: 'actor-101010', stacksBefore: 2, stacksAfter: 0, kind: 'consume' },
          ],
        },
      ],
      cooldownBars: [
        {
          id: 'cd-1',
          actorId: 'actor-101010',
          actionId: 'a-1',
          skillId: 10101012,
          skillSlot: 3,
          startMs: 0,
          baseEndMs: 10000,
          readyMs: 8000,
          chargesBefore: 1,
          chargesAfter: 0,
          modifications: [{ timeMs: 2000, deltaMs: -2000, reason: '被动减CD' }],
          conflict: { detected: true, remainingMs: 1500 },
        },
      ],
    },
    resourceCurves: {
      durationMs: 12000,
      toughness: {
        max: 1000,
        points: [{ timeMs: 0, value: 1000 }, { timeMs: 200, value: 700 }, { timeMs: 3000, value: 0 }],
        breakWindows: [{ startMs: 3000, endMs: 8000 }],
        thresholds: { jointStrike: 0.7, critical: 0.25 },
      },
      sp: {
        max: 100,
        series: [
          {
            actorId: 'actor-101010',
            points: [{ timeMs: 0, value: 40 }, { timeMs: 1200, value: 100 }],
            events: [{ timeMs: 1200, delta: 60, label: '命中回能' }],
          },
          {
            actorId: 'actor-109002',
            points: [{ timeMs: 0, value: 20 }, { timeMs: 1600, value: 50 }],
            events: [],
          },
        ],
      },
    },
    damageCurve: {
      total: 1500,
      dps: 125,
      windowMs: 12000,
      curve: [{ timeMs: 0, cumulativeDamage: 0 }, { timeMs: 200, cumulativeDamage: 1000 }, { timeMs: 600, cumulativeDamage: 1500 }],
    },
    nonCriticalReference: {
      total: 1250,
      dps: 104.167,
      windowMs: 12000,
      curve: [{ timeMs: 0, cumulativeDamage: 0 }, { timeMs: 200, cumulativeDamage: 750 }, { timeMs: 600, cumulativeDamage: 1250 }],
    },
    effects: {},
    unhandled: { actionEffects: [{ id: 'u-1' }] },
  };
  baseReport.damageAttribution = computeCnDamageAttribution(baseReport);
  baseReport.damageAttribution.critMode = 'expected';
  return baseReport;
}

describe('W2-B CnRightAnalysisPanel & 3-Layer CnCombatReportDialog', () => {
  it('switches aDPS/rDPS cleanly, isolates standalone kibo & applier marks without mark rows, and verifies conservation', async () => {
    const report = buildSampleReport();
    const actors = [
      { actorId: 'actor-101010', displayName: '小玉' },
      { actorId: 'actor-109002', displayName: '夏儿' },
    ];
    const wrapper = mount(CnRightAnalysisPanel, {
      props: { report, theme: 'light', actors, actions: report.actions },
    });

    // Conservation badge and no standalone mark: row
    expect(wrapper.get('[data-testid="cn-conservation-badge"]').text()).toBe('✓ 守恒 1,500 = 1,500');
    const rdpsRows = wrapper.findAll('[data-testid="cn-donut-rdps-row"]');
    const providerKeys = rdpsRows.map(r => r.attributes('data-provider-key'));
    expect(providerKeys.some(k => k.startsWith('mark:'))).toBe(false);
    expect(providerKeys).toContain('kibo:500933');
    expect(providerKeys).toContain('hero:109002');
    expect(providerKeys).toContain('abyss:34870');

    // Expand kibo row -> own damage + contribution to owner hero
    const kiboRow = wrapper.get('[data-provider-key="kibo:500933"]');
    expect(kiboRow.text()).toContain('浮云');
    expect(kiboRow.text()).toContain('主人 小玉');
    await kiboRow.get('.legend-row-btn').trigger('click');
    const kiboDetail = kiboRow.get('[data-testid="cn-donut-rdps-detail"]').text();
    expect(kiboDetail).toContain('奇波自身出伤');
    expect(kiboDetail).toContain('给 小玉 贡献');

    // Expand mark-applier hero row -> common mark chip under applier hero
    const xiaRow = wrapper.get('[data-provider-key="hero:109002"]');
    await xiaRow.get('.legend-row-btn').trigger('click');
    const xiaDetail = xiaRow.get('[data-testid="cn-donut-rdps-detail"]').text();
    expect(xiaDetail).toContain('元素印记');
    expect(xiaDetail).toContain('火印记');

    // Switch to aDPS -> hero rows show 本体 · 奇波
    await wrapper.get('[data-testid="cn-lens-adps"]').trigger('click');
    const adpsRows = wrapper.findAll('[data-testid="cn-donut-adps-row"]');
    expect(adpsRows[0].text()).toContain('小玉');
    expect(adpsRows[0].text()).toContain('本体 1,000');
    expect(adpsRows[0].text()).toContain('奇波 500');

    // Graceful fallback when damageAttribution is missing
    const legacyReport = { ...report, damageAttribution: null };
    await wrapper.setProps({ report: legacyReport });
    expect(wrapper.get('[data-testid="cn-lens-rdps"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-testid="cn-rdps-disabled-hint"]').text()).toContain('贡献口径待核心接入');
  });

  it('handles all 5 focusItem kinds, unselected Top-6 skills, and panel emits cleanly', async () => {
    const report = buildSampleReport();
    const wrapper = mount(CnRightAnalysisPanel, {
      props: {
        report,
        theme: 'light',
        focusItem: null,
        selectedActionId: null,
        actions: report.actions,
        actors: report.playerSwitchState.roster,
      },
    });

    // Unselected -> Top skills & status summary
    const topRows = wrapper.findAll('[data-testid="cn-top-skill-row"]');
    expect(topRows.length).toBeGreaterThanOrEqual(2);
    expect(topRows[0].text()).toContain('星鸣技');
    expect(topRows[0].text()).toContain('1,000');
    expect(wrapper.get('[data-testid="cn-detail-status-summary"]').text()).toContain('1 次（首破 3.000 秒）');
    expect(wrapper.get('[data-testid="cn-detail-status-summary"]').text()).toContain('小玉 1.200 秒');

    await topRows[0].trigger('click');
    expect(wrapper.emitted('select-action')).toEqual([['a-1']]);
    expect(wrapper.emitted('seek-ms')).toBeUndefined();

    // Emit open-report with current lens
    await wrapper.get('[data-testid="cn-analysis-open-report"]').trigger('click');
    expect(wrapper.emitted('open-report')).toEqual([[{ lens: 'attribution' }]]);

    // Kind 1: action
    await wrapper.setProps({ focusItem: { kind: 'action', id: 'a-1' } });
    expect(wrapper.get('[data-testid="cn-detail-action"]').text()).toContain('风华引');
    expect(wrapper.find('[data-testid="cn-detail-hit-crit-dot"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="cn-detail-attribution-split"]').text()).toContain('夏儿');
    await wrapper.get('[data-testid="cn-detail-hit-pill"]').trigger('click');
    expect(wrapper.emitted('update:focusItem')?.at(-1)?.[0]).toMatchObject({ kind: 'hit', id: 'h-hero-1' });
    expect(wrapper.emitted('seek-ms')).toBeUndefined();

    // Kind 2: hit -> CnHitDamageLedger with real calculation steps & graph trigger
    await wrapper.setProps({ focusItem: { kind: 'hit', id: 'h-hero-1' } });
    const ledgerText = wrapper.get('[data-testid="cn-hit-damage-ledger"]').text();
    expect(ledgerText).toContain('600');
    expect(ledgerText).toContain('防御区');
    expect(wrapper.find('[data-testid="cn-ledger-open-graph"]').exists()).toBe(true);

    // Kind 3: buff -> highlights kibo:500933 in donut
    await wrapper.setProps({ focusItem: { kind: 'buff', id: 'buff:kibo-1' } });
    expect(wrapper.get('[data-testid="cn-detail-buff"]').text()).toContain('浮云加攻');
    expect(wrapper.get('[data-provider-key="kibo:500933"]').classes()).toContain('is-highlighted');

    // Kind 4: mark -> highlights hero:109002 applier in donut
    await wrapper.setProps({ focusItem: { kind: 'mark', id: 'mark:150:0:100' } });
    expect(wrapper.get('[data-testid="cn-detail-mark"]').text()).toContain('rDPS 归属施加者');
    expect(wrapper.get('[data-provider-key="hero:109002"]').classes()).toContain('is-highlighted');

    // Kind 5: cd -> displays conflict alert
    await wrapper.setProps({ focusItem: { kind: 'cd', id: 'cd-1' } });
    expect(wrapper.get('[data-testid="cn-detail-cd-conflict"]').text()).toContain('CD 未就绪');
  });

  it('renders dummy target card, 3-layer report, non-crit reference curve, resource curves, crit control, and dual themes with zero console errors', async () => {
    const errors = [];
    const errSpy = vi.spyOn(console, 'error').mockImplementation((...args) => errors.push(args.join(' ')));
    const report = buildSampleReport();

    const wrapper = mount(CnCombatReportDialog, {
      props: { report, theme: 'light', critMode: 2, critSeed: 12345 },
      global: { stubs: { Teleport: true } },
    });

    // Regular fixed dummy fallback card (Stage 3 nit 3)
    const targetCard = wrapper.get('[data-testid="cn-report-target-enemy"]');
    expect(targetCard.text()).toContain('常规固定木桩');
    expect(targetCard.text()).toContain('生命 10,000');

    // Layer 2 & 3 present; 36 sections collapsed by default
    expect(wrapper.find('[data-testid="cn-report-layer2"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cn-damage-curve-chart"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cn-resource-curves-chart"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cn-hit-list"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="cn-report-mechanism-evidence"]').attributes('open')).toBeUndefined();

    // Filter hits in CnHitList
    await wrapper.get('[data-testid="cn-hit-filter-crit"]').setValue(true);
    expect(wrapper.findAll('[data-testid="cn-hit-row"]')).toHaveLength(1);

    // Crit mode & theme switching on dialog
    await wrapper.get('[data-testid="cn-ordinary-critical"] [data-crit-value="0"]').trigger('click');
    expect(wrapper.emitted('update:critMode')).toEqual([[0]]);

    await wrapper.setProps({ theme: 'dark', critMode: 0 });
    await nextTick();
    expect(wrapper.get('[data-testid="cn-combat-report"]').attributes('data-theme')).toBe('dark');

    // Verify CnDamageCurve dashed reference & dual-theme palette
    const dmgCurve = mount(CnDamageCurve, { props: { report, theme: 'light', critMode: 2 } });
    const dmgOpt = dmgCurve.vm.getChartOption();
    expect(dmgOpt.series).toHaveLength(2);
    expect(dmgOpt.series[1].name).toBe('非暴击参考');
    expect(dmgOpt.series[1].lineStyle.type).toBe('dashed');

    await dmgCurve.setProps({ theme: 'dark', critMode: 0 });
    await nextTick();
    expect(dmgCurve.vm.getChartOption().series).toHaveLength(1);
    expect(dmgCurve.vm.getChartOption().series[0].lineStyle.color).toBe('#6cc7cf');

    // Verify CnReportResourceCurves dual-grid thresholds, breaking zone, and 100 SP line
    const resCurves = mount(CnReportResourceCurves, {
      props: { resourceCurves: report.resourceCurves, theme: 'light', actors: report.playerSwitchState.roster },
    });
    const resOpt = resCurves.vm.getChartOption();
    expect(resOpt.grid).toHaveLength(2);
    expect(resOpt.series[0].markLine.data).toHaveLength(2);
    expect(resOpt.series[0].markArea.data).toHaveLength(1);
    expect(resOpt.series[1].markLine.data[0].label.formatter).toContain('100 SP');

    // Missing resourceCurves fallback
    const emptyRes = mount(CnReportResourceCurves, { props: { resourceCurves: null, theme: 'dark' } });
    expect(emptyRes.get('[data-testid="cn-resource-curves-empty"]').text()).toContain('暂无韧性或能量状态曲线记录');

    // Standalone CnMultiplierTrace missing trace message
    const emptyTrace = mount(CnMultiplierTrace, { props: { hit: null } });
    expect(emptyTrace.text()).toContain('未携带乘区拆解');

    expect(errors).toEqual([]);
    errSpy.mockRestore();
  });

  it('W3 counterexamples: consumes authoritative damageCurve & damageAttribution even when raw deltas conflict, and handles legacy reports without UI recomputation', async () => {
    const base = buildSampleReport();
    // Inject wildly conflicting raw deltas & snapshots (would sum to 99999 if UI recomputed)
    const conflictingReport = {
      ...base,
      totals: { enemyHpDamage: 1500 },
      appliedTotals: { enemyHpDamage: 1500 },
      deltas: [
        { hitKey: 'h-hero-1', actionId: 'a-1', actorId: 'actor-101010', timeMs: 200, trackKey: 'enemyHpDamage', delta: 88888, skillId: 10101012, critical: true },
        { hitKey: 'h-kibo-1', actionId: null, actorId: 'actor-101010', timeMs: 600, trackKey: 'enemyHpDamage', delta: 11111, skillId: 50093301, critical: false },
      ],
      snapshots: base.snapshots.map(s => ({ ...s, before: 10000, after: 1111 })),
      damageCurve: {
        total: 1500,
        dps: 125,
        windowMs: 12000,
        curve: [
          { timeMs: 0, cumulativeDamage: 0 },
          { timeMs: 200, cumulativeDamage: 1000 },
          { timeMs: 600, cumulativeDamage: 1500 },
        ],
      },
    };

    // 1. CnDamageCurve strictly plots report.damageCurve rather than summing raw deltas or before-after
    const curveWrapper = mount(CnDamageCurve, { props: { report: conflictingReport, theme: 'light', critMode: 2 } });
    const curveOpt = curveWrapper.vm.getChartOption();
    expect(curveOpt.series[0].data).toEqual([[0, 0], [200, 1000], [600, 1500]]);
    expect(curveWrapper.get('[data-testid="cn-damage-curve-noncrit-total"]').text()).toContain('1,250');
    expect(curveWrapper.text()).not.toContain('99,999');
    expect(curveWrapper.text()).not.toContain('88,888');

    // Legacy report missing report.damageCurve -> honest availability notice, never fabricates from deltas
    await curveWrapper.setProps({ report: { ...conflictingReport, damageCurve: null } });
    expect(curveWrapper.get('[data-testid="cn-damage-curve-missing"]').text()).toContain('核心累计曲线投影');
    expect(curveWrapper.vm.getChartOption()).toBeNull();

    // 2. CnSelectionDamageDetail reads authoritative damageAttribution.byAction & total even with conflicting raw deltas
    const detailWrapper = mount(CnSelectionDamageDetail, {
      props: {
        report: conflictingReport,
        focusItem: { kind: 'action', id: 'a-1' },
        selectedActionId: 'a-1',
        actions: conflictingReport.actions,
        actors: conflictingReport.playerSwitchState.roster,
      },
    });
    expect(detailWrapper.get('[data-testid="cn-detail-action-total"]').text()).toBe('1,000');
    expect(detailWrapper.get('[data-testid="cn-detail-action"]').text()).not.toContain('88,888');
    expect(detailWrapper.get('[data-testid="cn-detail-hit-pill"]').text()).toContain('1,000');
    expect(detailWrapper.get('[data-testid="cn-detail-attribution-split"]').text()).toContain('夏儿');

    // Unselected top skills strictly come from damageAttribution.byAction
    await detailWrapper.setProps({ focusItem: null, selectedActionId: null });
    const topRows = detailWrapper.findAll('[data-testid="cn-top-skill-row"]');
    expect(topRows[0].text()).toContain('1,000');
    expect(detailWrapper.text()).not.toContain('88,888');

    // Legacy report without damageAttribution -> no Top aggregation, no self/ext split fabrication, zero raw field names
    const legacyNoAttr = { ...conflictingReport, damageAttribution: null };
    await detailWrapper.setProps({ report: legacyNoAttr, focusItem: null });
    expect(detailWrapper.get('[data-testid="cn-top-skills-missing"]').text()).toContain('未包含核心动作归因');
    expect(detailWrapper.get('[data-testid="cn-top-skills-missing"]').text()).not.toContain('damageAttribution');

    await detailWrapper.setProps({ report: legacyNoAttr, focusItem: { kind: 'action', id: 'a-1' } });
    expect(detailWrapper.get('[data-testid="cn-detail-action-total"]').text()).toBe('—');
    expect(detailWrapper.get('[data-testid="cn-detail-attribution-split"]').text()).toContain('不重算自身与外部增伤');
    expect(detailWrapper.get('[data-testid="cn-detail-attribution-split"]').text()).not.toContain('damageAttribution');

    // 3. CnDamageDonutPanel & CnReportSummary & CnHitList read authoritative damageAttribution / totals
    const donutWrapper = mount(CnDamageDonutPanel, {
      props: { report: conflictingReport, theme: 'light', actors: conflictingReport.playerSwitchState.roster },
    });
    expect(donutWrapper.get('[data-testid="cn-donut-center"] .donut-center-value').text()).toBe('1,500');
    expect(donutWrapper.text()).toContain('125.000 DPS');
    expect(donutWrapper.text()).not.toContain('99,999');

    await donutWrapper.setProps({ report: legacyNoAttr });
    expect(donutWrapper.get('[data-testid="cn-donut-center"] .donut-center-value').text()).toBe('1,500');
    const donutEmptyText = donutWrapper.get('[data-testid="cn-donut-empty"]').text();
    expect(donutEmptyText).toContain('未包含来源归因明细');
    expect(donutEmptyText).not.toContain('damageAttribution');

    const summaryWrapper = mount(CnReportSummary, { props: { report: conflictingReport } });
    const kpiStrip = summaryWrapper.get('[data-testid="cn-report-kpi-strip"]');
    expect(kpiStrip.text()).toContain('1,500');
    expect(kpiStrip.text()).not.toContain('99,999');

    const hitListWrapper = mount(CnHitList, { props: { report: conflictingReport } });
    const hitRows = hitListWrapper.findAll('[data-testid="cn-hit-row"]');
    expect(hitRows[0].text()).toContain('1,000');
    expect(hitRows[0].text()).not.toContain('88,888');
  });

  it('adds dashed report pet energy series with slot colors and unscaled values in the tooltip', () => {
    const id = 'pet:actor-109002:500537';
    const wrapper = mount(CnReportResourceCurves, { props: { theme: 'dark', resourceCurves: {
      durationMs: 9000, sp: { max: 100, series: [] },
      petSp: { series: [{ petInstanceId: id, petName: '柯瑞夏', slotIndex: 2, maxSp: 80, points: [
        { timeMs: 0, value: 20 }, { timeMs: 3500, value: 80 },
      ] }] },
    } } });
    expect(wrapper.get('[data-testid="cn-resource-legend-pet"]').text()).toContain('柯瑞夏');
    const option = wrapper.vm.getChartOption();
    const series = option.series.find(row => row.id === id);
    expect(series.lineStyle).toMatchObject({ color: '#c49eff', type: 'dashed' });
    expect(series.data).toEqual([[0, 25, 20], [3500, 100, 80], [9000, 100, 80]]);
    expect(series.markLine.data[0].label.formatter).toBe('100% 满能');
    expect(option.tooltip.formatter([{ seriesId: id, seriesName: series.name, value: series.data[0] }]))
      .toContain('20/80 SP');
    wrapper.unmount();
  });

  it('integrates end-to-end with real createCnPlanningWorkerRuntime / createCnResultReport core contract (damageCurve + damageAttribution)', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    try {
      const { readFileSync } = await import('node:fs');
      const [
        { createCurrentCnPlanning, createCnPlanningActionDraft },
        { CN_PLANNING_REFERENCE_BASELINE },
        { loadCnCharacterRuntimeSource },
        { CN_PUBLIC_BETA_SOURCE_ID },
        { CN_CURRENT_PLANNING_CATALOG },
        { createCnPlanningWorkerRuntime },
      ] = await Promise.all([
        import('../../domain/cnPlanningDraft'),
        import('../../domain/cnPlanningCalculation'),
        import('../../data/cnCharacterRuntimeSource'),
        import('../../simulation/compiler/cnSourceSnapshot'),
        import('../../data/cnCurrentPlanningCatalog'),
        import('../../features/workbench/cnPlanningWorkerRuntime'),
      ]);

      const heroId = 109002;
      const hero = CN_CURRENT_PLANNING_CATALOG.characters.find(c => c.characterId === heroId);
      const source = await loadCnCharacterRuntimeSource(heroId, CN_PUBLIC_BETA_SOURCE_ID);
      const petSource = JSON.parse(readFileSync(`src/data/generated/cn-pet-sources/${CN_PUBLIC_BETA_SOURCE_ID}/pet-source-500537.json`, 'utf8'));
      const actions = [
        createCnPlanningActionDraft({ catalog: CN_CURRENT_PLANNING_CATALOG, id: 'a-hero', characterId: heroId, skillId: hero.actions[0].skillId, startMs: 0 }),
      ];
      const petDeployment = { ownerActorId: `actor-${heroId}`, petId: 500537, petLevel: 30, initialSp: 100, signatureLevel: 1 };
      const worker = createCnPlanningWorkerRuntime({
        loadCharacterSource: async () => source,
        loadPetSource: async () => petSource,
      });
      const run = await worker({
        kind: 'cn-planning',
        resultMode: 'full',
        bossScope: true,
        options: {
          planning: createCurrentCnPlanning(),
          teamSlots: [{ characterId: heroId }],
          baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, initialEnergy: 100, ordinaryCritical: 2 },
          actions,
          petDeployments: [petDeployment],
          petCommands: [{ id: 'cmd-1', ownerActorId: `actor-${heroId}`, timeMs: 100 }],
        },
      });
      expect(run.ok, run.error).toBe(true);
      const realReport = run.report;

      expect(realReport.damageCurve).toBeTruthy();
      expect(Array.isArray(realReport.damageCurve.curve)).toBe(true);
      expect(realReport.damageCurve.total).toBe(realReport.damageAttribution.total);
      expect(realReport.damageAttribution.conservation.ok).toBe(true);

      const actors = [{ actorId: `actor-${heroId}`, displayName: hero.name }];
      const panel = mount(CnRightAnalysisPanel, {
        props: { report: realReport, theme: 'light', actions: realReport.actions, actors },
      });
      expect(panel.get('[data-testid="cn-conservation-badge"]').text()).toContain('✓ 守恒');
      expect(panel.findAll('[data-testid="cn-top-skill-row"]').length).toBeGreaterThan(0);

      const curve = mount(CnDamageCurve, { props: { report: realReport, theme: 'light', critMode: 2 } });
      expect(curve.find('[data-testid="cn-damage-curve-missing"]').exists()).toBe(false);
      expect(curve.vm.getChartOption().series[0].data.at(-1)[1]).toBe(realReport.damageCurve.total);
      expect(curve.vm.getChartOption().series[1].data.at(-1)[1]).toBe(realReport.nonCriticalReference.total);

      const dialog = mount(CnCombatReportDialog, {
        props: { report: realReport, theme: 'light', critMode: 2 },
        global: { stubs: { Teleport: true } },
      });
      expect(dialog.get('[data-testid="cn-report-summary"]').text()).toContain(realReport.damageAttribution.total.toLocaleString('en-US'));
      const realHitRows = dialog.findAll('[data-testid="cn-hit-row"]');
      expect(realHitRows.length).toBeGreaterThan(0);
      expect(realHitRows[0].text()).toContain('夏儿');
      expect(realHitRows.some(r => r.text().includes('未知'))).toBe(false);
      expect(dialog.get('[data-testid="cn-hit-selected-trace"]').text()).toContain('夏儿');
      expect(dialog.get('[data-testid="cn-hit-selected-trace"]').text()).not.toContain('未知');
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  }, 45000);

  it('W3 round-2 counterexamples: keeps overall full-window DPS independent of fixed-window selector and shows dash when appliedTotals is absent', async () => {
    const base = buildSampleReport();
    const fixedBossMetrics = {
      observationEndMs: 20000,
      initialHp: 10000,
      fixedWindowDps: {
        defaultWindowMs: 5000,
        windows: [
          { durationMs: 5000, hpDamage: 1200, dps: 240 },
          { durationMs: 10000, hpDamage: 1800, dps: 180 },
          { durationMs: 20000, hpDamage: 2800, dps: 140 },
        ],
      },
    };
    const report20s = {
      ...base,
      observationEndMs: 20000,
      totals: { enemyHpDamage: 2800, enemyToughnessDamage: 400 },
      appliedTotals: { enemyHpDamage: 2600, enemyToughnessDamage: 320 },
      damageCurve: { total: 2800, dps: 140, windowMs: 20000, curve: [{ timeMs: 0, cumulativeDamage: 0 }, { timeMs: 20000, cumulativeDamage: 2800 }] },
      damageAttribution: { ...base.damageAttribution, total: 2800, windowMs: 20000 },
      fixedBossMetrics,
    };

    const summary = mount(CnReportSummary, {
      props: {
        report: report20s,
        fixedBossMetrics,
        fixedDpsWindow: fixedBossMetrics.fixedWindowDps.windows[0],
        windowMs: 5000,
      },
    });
    expect(summary.get('[data-testid="cn-summary-total-damage"]').text()).toBe('2,800');
    expect(summary.get('[data-testid="cn-summary-overall-dps"]').text()).toBe('140.000');
    expect(summary.get('[data-testid="cn-score-dps"]').text()).toBe('240.000');
    expect(summary.get('[data-testid="cn-summary-applied-hp"]').text()).toBe('实扣 2,600');
    expect(summary.get('[data-testid="cn-summary-applied-toughness"]').text()).toBe('实扣削韧 320');

    // Switch fixed window to 10s (180 DPS) -> top full-observation DPS stays 140.000
    await summary.setProps({
      fixedDpsWindow: fixedBossMetrics.fixedWindowDps.windows[1],
      windowMs: 10000,
    });
    expect(summary.get('[data-testid="cn-summary-overall-dps"]').text()).toBe('140.000');
    expect(summary.get('[data-testid="cn-score-dps"]').text()).toBe('180.000');

    // Fractional DPS formats consistently to 3 decimal places (e.g. 712.8 -> 712.800)
    await summary.setProps({
      fixedDpsWindow: { durationMs: 5000, hpDamage: 3564, dps: 712.8 },
    });
    expect(summary.get('[data-testid="cn-score-dps"]').text()).toBe('712.800');

    // Legacy report without appliedTotals -> must display dash (—), never substitute totals/damageCurve 2,800 / 400
    const legacyNoApplied = { ...report20s, appliedTotals: null };
    await summary.setProps({ report: legacyNoApplied });
    expect(summary.get('[data-testid="cn-summary-applied-hp"]').text()).toBe('实扣 —');
    expect(summary.get('[data-testid="cn-summary-applied-toughness"]').text()).toBe('实扣削韧 —');
    expect(summary.get('[data-testid="cn-summary-applied-hp"]').text()).not.toContain('2,800');
    expect(summary.get('[data-testid="cn-summary-applied-toughness"]').text()).not.toContain('400');
  });

  it('W3 round-2 counterexamples: mechanism evidence never draws a mixed-actor resource/energy SVG when resourceCurves or multi-actor energy exists', async () => {
    const base = buildSampleReport();
    const multiActorSnapshots = [
      {
        hitKey: 'h-hero-1',
        timeMs: 200,
        actionId: 'a-1',
        actorId: 'actor-101010',
        trackKey: 'enemyHpDamage',
        before: { enemyHp: { currentValue: 10000 }, enemyToughness: { currentValue: 1000 }, selfEnergy: { currentValue: 95 } },
        after: { enemyHp: { currentValue: 9000 }, enemyToughness: { currentValue: 700 }, selfEnergy: { currentValue: 80 } },
      },
      {
        hitKey: 'h-hero-2',
        timeMs: 600,
        actionId: 'a-2',
        actorId: 'actor-109002',
        trackKey: 'enemyHpDamage',
        before: { enemyHp: { currentValue: 9000 }, enemyToughness: { currentValue: 700 }, selfEnergy: { currentValue: 15 } },
        after: { enemyHp: { currentValue: 8500 }, enemyToughness: { currentValue: 550 }, selfEnergy: { currentValue: 35 } },
      },
    ];
    const formalReport = { ...base, snapshots: multiActorSnapshots };
    const dialog = mount(CnCombatReportDialog, {
      props: { report: formalReport, theme: 'light', critMode: 2 },
      global: { stubs: { Teleport: true } },
    });

    const mechanism = dialog.get('[data-testid="cn-report-mechanism-evidence"]');
    expect(mechanism.find('[data-testid="cn-mechanism-resource-curves-delegated"]').exists()).toBe(true);
    expect(mechanism.findAll('svg')).toHaveLength(0);
    // Settlement cursor and raw before/after table stay intact
    expect(dialog.get('[data-testid="cn-report-event-detail"]').text()).toContain('9,000');
    await dialog.findAll('[data-testid="cn-hit-row"]')[1].trigger('click');
    await nextTick();
    expect(dialog.get('[data-testid="cn-report-mechanism-evidence"] .cursor').text()).toContain('2 / 2');
    expect(dialog.get('[data-testid="cn-report-event-detail"]').text()).toContain('8,500');

    // Even if a report omits resourceCurves, distinct actor selfEnergy snapshots never merge into one SVG line
    const legacyMixedEnergy = { ...formalReport, resourceCurves: null };
    await dialog.setProps({ report: legacyMixedEnergy });
    expect(dialog.find('[data-testid="cn-mechanism-mixed-energy-omitted"]').exists()).toBe(true);
    expect(dialog.findAll('svg[aria-label="角色能量时间曲线"]')).toHaveLength(0);
  });

  it('Polish-B: resolves Chinese actor names in CnReportResourceCurves legend (actors prop first, catalog fallback, #id last) and preserves vertical axis headroom', async () => {
    const resourceCurves = {
      durationMs: 15000,
      toughness: {
        max: 1000,
        points: [{ timeMs: 0, value: 1000 }, { timeMs: 3000, value: 0 }],
        breakWindows: [{ startMs: 3000, endMs: 8000 }],
        thresholds: { jointStrike: 0.7, critical: 0.25 },
      },
      sp: {
        max: 100,
        series: [
          { actorId: 'actor-112002', points: [{ timeMs: 0, value: 40 }, { timeMs: 1500, value: 100 }], events: [] },
          { actorId: 'actor-101010', points: [{ timeMs: 0, value: 20 }, { timeMs: 2500, value: 90 }], events: [] },
          { actorId: 'actor-999999', points: [{ timeMs: 0, value: 10 }, { timeMs: 3500, value: 60 }], events: [] },
        ],
      },
    };

    // 1. Prioritizes actors prop (supports actor.id / characterId / name as well as actorId / displayName)
    const withActorsProp = mount(CnReportResourceCurves, {
      props: {
        resourceCurves,
        theme: 'light',
        actors: [
          { id: 'actor-112002', characterId: 112002, name: '艾妮丝·自定' },
          { characterId: 101010, name: '涂山小玉' },
        ],
      },
    });
    const chipsWithActors = withActorsProp.findAll('[data-testid="cn-resource-legend-actor"]').map(c => c.text().trim());
    expect(chipsWithActors).toEqual(['艾妮丝·自定', '涂山小玉', '角色 #999999']);
    const optLight = withActorsProp.vm.getChartOption();
    expect(optLight.series.slice(1).map(s => s.name)).toEqual(['艾妮丝·自定', '涂山小玉', '角色 #999999']);
    expect(optLight.yAxis[0].max).toBeGreaterThan(1000);
    expect(optLight.yAxis[1].max).toBeGreaterThan(100);
    expect(optLight.series[1].markLine.data[0].yAxis).toBe(100);
    expect(optLight.series[1].markLine.data[0].label.formatter).toBe('100 SP 满能');

    // 2. Without actors prop (e.g. inside CnCombatReportDialog), resolves catalog Chinese names instead of 角色 #112002
    const withoutActorsProp = mount(CnReportResourceCurves, {
      props: { resourceCurves, theme: 'dark' },
    });
    const chipsFallback = withoutActorsProp.findAll('[data-testid="cn-resource-legend-actor"]').map(c => c.text().trim());
    expect(chipsFallback).toEqual(['艾妮丝', '涂山小玉', '角色 #999999']);
    const optDark = withoutActorsProp.vm.getChartOption();
    expect(optDark.series[1].markLine.data[0].lineStyle.color).toBe('#6cc7cf');
  });

  it('Polish-B2: resolves hero and kibo Chinese names in CnHitList when snapshots omit actorId or actors prop is empty', async () => {
    const reportWithoutSnapActors = {
      actions: [
        { id: 'a-112002', actorId: 'actor-112002', skillId: 11200212 },
      ],
      planningAdapter: {
        actionPresentations: {
          11200212: { standardName: '星鸣技' },
          10101012: { standardName: '星鸣技' },
        },
      },
      deltas: [
        { hitKey: 'h-1', actionId: 'a-112002', actorId: 'actor-112002', trackKey: 'enemyHpDamage', delta: 1200, skillId: 11200212, critical: false },
        { hitKey: 'h-2', actionId: 'a-101010', actorId: 'actor-101010', trackKey: 'enemyHpDamage', delta: 900, skillId: 10101012, critical: true },
        { hitKey: 'h-3', actionId: null, actorId: 'actor-109002', trackKey: 'enemyHpDamage', delta: 650, skillId: 50053701, critical: false, sourceIdentity: { nativePetInstanceId: 'pet:actor-109002:500537' } },
      ],
      // Mimics threeValueRuntimeStateSnapshots output where snapshots omit actorId and sourceIdentity
      snapshots: [
        { hitKey: 'h-1', actionId: 'a-112002', timeMs: 200, trackKey: 'enemyHpDamage', skillId: 11200212, before: {}, after: {} },
        { hitKey: 'h-2', actionId: 'a-101010', timeMs: 600, trackKey: 'enemyHpDamage', skillId: 10101012, before: {}, after: {} },
        { hitKey: 'h-3', actionId: null, timeMs: 900, trackKey: 'enemyHpDamage', skillId: 50053701, before: {}, after: {} },
      ],
      damageAttribution: {
        hits: [
          { hitKey: 'h-1', actionId: 'a-112002', final: 1200, selfKey: 'hero:112002', self: 1200, ext: [] },
          { hitKey: 'h-2', actionId: 'a-101010', final: 900, selfKey: 'hero:101010', self: 900, ext: [] },
          { hitKey: 'h-3', actionId: null, final: 650, selfKey: 'kibo:500537', self: 650, ext: [] },
        ],
      },
    };

    const hitList = mount(CnHitList, { props: { report: reportWithoutSnapActors } });
    const rows = hitList.findAll('[data-testid="cn-hit-row"]');
    expect(rows).toHaveLength(3);
    expect(rows[0].text()).toContain('艾妮丝');
    expect(rows[1].text()).toContain('涂山小玉');
    expect(rows[2].text()).toContain('柯瑞夏');
    expect(rows.some(r => r.text().includes('未知'))).toBe(false);

    const traceText = hitList.get('[data-testid="cn-hit-selected-trace"]').text();
    expect(traceText).toContain('艾妮丝');
    expect(traceText).toContain('星鸣技');
    expect(traceText).toContain('0.200s');
    expect(traceText).toContain('1,200');
    expect(hitList.find('select').exists()).toBe(false);
    await hitList.get('[data-testid="cn-hit-filter-actor"]').trigger('click');
    const filterOpts = hitList
      .findAll('[data-testid="cn-hit-filter-option"]')
      .map(o => o.find('span').text());
    expect(filterOpts).toEqual(['全部成员', '艾妮丝', '涂山小玉', '柯瑞夏']);
    await hitList.get('[data-testid="cn-hit-filter-actor"]').trigger('click');

    // Custom actors prop overrides catalog names when passed
    await hitList.setProps({ actors: [{ id: 'actor-112002', characterId: 112002, name: '艾妮丝·队长' }] });
    expect(hitList.findAll('[data-testid="cn-hit-row"]')[0].text()).toContain('艾妮丝·队长');
  });

  it('FocusSourceDetails-B: shows full source dossiers for Buff/Debuff/zero-dmg/derived actions, resolves catalog Chinese names without actors prop, and links action <-> overlay focus', async () => {
    const base = buildSampleReport();
    const zeroDmgReport = {
      ...base,
      actions: [
        { id: 'act-utility', actorId: 'actor-112002', skillId: 11200212, startMs: 1000, durationMs: 800 },
        { id: 'act-entry', actorId: 'actor-101010', skillId: 10101021, startMs: 2000, durationMs: 500 },
      ],
      planningAdapter: {
        actionPresentations: {
          11200212: { standardName: '星潮涌动', name: '潮汐赞歌' },
          10101021: { standardName: '入场星携', name: '狐火踏月' },
        },
      },
      playerSwitchState: { roster: [] },
      nativePets: { instances: [{ instanceId: 'pet:actor-112002:500537', ownerActorId: 'actor-112002', petId: 500537 }] },
      deltas: [
        ...base.deltas,
        { hitKey: 'h-util-tough', actionId: 'act-utility', actorId: 'actor-112002', timeMs: 1200, trackKey: 'enemyToughnessDamage', delta: -120 },
        { hitKey: 'h-util-sp', actionId: 'act-utility', actorId: 'actor-112002', timeMs: 1300, trackKey: 'selfEnergyChange', delta: 24 },
      ],
      timelineOverlays: {
        buffBars: [
          {
            id: 'buff:util-1',
            instanceId: 'util-1',
            effectId: 'cn-pet-passive:500537',
            providerKey: 'kibo:500537',
            category: 'kibo',
            sourceKind: 'kibo-passive',
            sourceKindLabel: '奇波被动',
            sourceSkillId: 5101218,
            sourceItemName: '柯瑞夏护盾',
            targetKind: 'hero',
            targetId: 'actor-112002',
            sourceActorId: 'actor-112002',
            actionId: 'act-utility',
            label: '免伤屏障',
            effectSummary: '免伤屏障 · 无直接属性修正的功能／控制状态',
            hasDirectAttributeModifiers: false,
            isDebuff: false,
            startMs: 1100,
            endMs: 5100,
            durationMs: 4000,
            stacks: 1,
            refreshTimesMs: [],
            endReason: 'expiry',
          },
        ],
        enemyDebuffs: [
          {
            id: 'buff:deb-1',
            instanceId: 'deb-1',
            effectId: 'cn-debuff:freeze',
            providerKey: 'hero:112002',
            category: 'debuff',
            sourceKind: 'skill',
            sourceKindLabel: '角色技能',
            sourceSkillId: 11200212,
            sourceItemName: '星潮涌动',
            targetKind: 'enemy',
            targetId: 'enemy-1',
            sourceActorId: 'actor-112002',
            actionId: 'act-utility',
            label: '冰霜冻结',
            effectSummary: '冰霜冻结 · 无直接属性修正的功能／控制状态',
            hasDirectAttributeModifiers: false,
            isDebuff: true,
            startMs: 1200,
            endMs: 3200,
            durationMs: 2000,
            stacks: 1,
            refreshTimesMs: [],
            endReason: 'expiry',
          },
        ],
        markTracks: [
          {
            elementId: 850,
            element: 'water',
            maxStacks: 5,
            segments: [
              {
                id: 'mark:850:0:1200',
                elementId: 850,
                element: 'water',
                startMs: 1200,
                endMs: 6000,
                stacks: 2,
                applierActorId: 'actor-112002',
                providerKey: 'hero:112002',
                actionId: 'act-utility',
                endKind: 'end',
              },
            ],
            events: [],
          },
        ],
        cooldownBars: [],
      },
    };
    // Ensure damageAttribution exists but act-utility has 0 damage (zero-damage utility action)
    zeroDmgReport.damageAttribution = {
      ...base.damageAttribution,
      byAction: base.damageAttribution.byAction.filter(a => a.actionId !== 'act-utility'),
    };

    const panel = mount(CnRightAnalysisPanel, {
      props: {
        report: zeroDmgReport,
        theme: 'light',
        actors: [],
        actions: zeroDmgReport.actions,
        focusItem: { kind: 'action', id: 'act-utility' },
      },
    });

    // 1. Zero-damage utility action displays resolved catalog names, 0 / 0.0% / 0 段, resource deltas & linked overlay pills
    const actionCard = panel.get('[data-testid="cn-detail-action"]');
    expect(actionCard.text()).toContain('艾妮丝');
    expect(actionCard.text()).toContain('手动输入');
    expect(actionCard.text()).toContain('1.000 秒 – 1.800 秒');
    expect(panel.get('[data-testid="cn-detail-action-total"]').text()).toBe('0');
    expect(panel.get('[data-testid="cn-detail-action-share"]').text()).toBe('0.0%');
    expect(panel.get('[data-testid="cn-detail-action-hits"]').text()).toBe('0 段');
    expect(panel.get('[data-testid="cn-detail-action-zero-dmg-note"]').text()).toContain('未产生直接敌方扣血');
    const resText = panel.get('[data-testid="cn-detail-action-effects"]').text();
    expect(resText).toContain('敌方削韧 120');
    expect(resText).toContain('艾妮丝 SP +24');
    const effectPills = panel.findAll('[data-testid="cn-detail-action-effect-pill"]');
    expect(effectPills.map(p => p.text())).toEqual(
      expect.arrayContaining([
        expect.stringContaining('免伤屏障'),
        expect.stringContaining('冰霜冻结'),
        expect.stringContaining('水印记 ×2'),
      ]),
    );

    // Clicking linked Debuff pill emits focus change to that Debuff
    const debuffPill = effectPills.find(p => p.text().includes('冰霜冻结'));
    await debuffPill.trigger('click');
    expect(panel.emitted('update:focusItem').at(-1)).toEqual([
      expect.objectContaining({ kind: 'buff', id: 'buff:deb-1' }),
    ]);

    // 2. Focus on Debuff -> verifies Debuff badge, source grid, Chinese catalog name, functional notice, and jump back to action
    await panel.setProps({ focusItem: { kind: 'buff', id: 'buff:deb-1' } });
    const debuffCard = panel.get('[data-testid="cn-detail-buff"]');
    expect(debuffCard.text()).toContain('敌方减益（Debuff）详情');
    expect(panel.get('[data-testid="cn-detail-buff-kind-badge"]').classes()).toContain('is-debuff');
    const debuffGrid = panel.get('[data-testid="cn-detail-buff-source-grid"]').text();
    expect(debuffGrid).toContain('角色技能');
    expect(debuffGrid).toContain('艾妮丝');
    expect(debuffGrid).toContain('技能 #11200212');
    expect(debuffGrid).toContain('星潮涌动');
    expect(panel.get('[data-testid="cn-detail-buff-functional-note"]').text()).toContain('不直接计入伤害乘区');

    // Focus on kibo Buff -> verifies kibo catalog name 柯瑞夏 even without actors prop & focus-flash pulse
    await panel.setProps({ focusItem: { kind: 'buff', id: 'buff:util-1' } });
    expect(panel.get('.panel-section.is-detail').classes()).toContain('is-focus-flash');
    const buffGrid = panel.get('[data-testid="cn-detail-buff-source-grid"]').text();
    expect(buffGrid).toContain('奇波被动');
    expect(buffGrid).toContain('柯瑞夏');
    expect(buffGrid).toContain('艾妮丝');
    await panel.get('[data-testid="cn-detail-jump-action"]').trigger('click');
    expect(panel.emitted('select-action').at(-1)).toEqual(['act-utility']);
    expect(panel.emitted('update:focusItem').at(-1)).toEqual([{ kind: 'action', id: 'act-utility' }]);
    expect(panel.emitted('seek-ms')).toBeUndefined();

    // 3. Entry switch action classification (切人入场星携)
    await panel.setProps({ focusItem: { kind: 'action', id: 'act-entry' } });
    expect(panel.get('[data-testid="cn-detail-action-origin"]').text()).toBe('切人入场星携');
  });

  it('handles object-shaped playerSwitchExits ({ exits: [...] }) from real worker reports without throwing', async () => {
    const base = buildSampleReport();
    const report = {
      ...base,
      actions: [
        ...base.actions,
        { id: 'act-exit', actorId: 'actor-101010', skillId: 10101022, name: '退场星携', startMs: 1800, endMs: 2600 },
      ],
      playerSwitchExits: {
        policy: 'source-player-switch-exit-reference',
        exits: [{ requestId: 'sw-1', actionId: 'act-exit', actorId: 'actor-101010' }],
      },
    };
    const panel = mount(CnRightAnalysisPanel, {
      props: {
        report,
        theme: 'light',
        actions: report.actions,
        actors: report.playerSwitchState.roster,
        focusItem: { kind: 'action', id: 'act-exit' },
      },
    });
    expect(panel.get('[data-testid="cn-detail-action-origin"]').text()).toBe('切人退场星携');
  });

  it('AxisUXPolish-H: deduplicates repeated action overlay pills (×N) and collapses internal control/immunity states behind toggle', async () => {
    const base = buildSampleReport();
    const report = {
      ...base,
      actions: [
        { id: 'act-dup', actorId: 'actor-112002', skillId: 11200212, startMs: 1000, durationMs: 800 },
      ],
      timelineOverlays: {
        buffBars: [
          {
            id: 'buff:atk-1', instanceId: 'atk-1', effectId: 'cn-prop:atk', providerKey: 'hero:112002',
            category: 'self', sourceKind: 'skill', sourceKindLabel: '角色技能', targetKind: 'hero', targetId: 'actor-112002',
            actionId: 'act-dup', label: '攻击 +8%', effectSummary: '攻击 +8%', hasDirectAttributeModifiers: true,
            isDebuff: false, startMs: 1000, endMs: 5000, durationMs: 4000, stacks: 1,
          },
          {
            id: 'buff:atk-2', instanceId: 'atk-2', effectId: 'cn-prop:atk2', providerKey: 'hero:112002',
            category: 'self', sourceKind: 'skill', sourceKindLabel: '角色技能', targetKind: 'hero', targetId: 'actor-101010',
            actionId: 'act-dup', label: '攻击 +8%', effectSummary: '攻击 +8%', hasDirectAttributeModifiers: true,
            isDebuff: false, startMs: 1000, endMs: 5000, durationMs: 4000, stacks: 1,
          },
          {
            id: 'buff:ctrl-1', instanceId: 'ctrl-1', effectId: 'cn-ctrl:1', providerKey: 'hero:112002',
            category: 'self', sourceKind: 'skill', sourceKindLabel: '角色技能', targetKind: 'hero', targetId: 'actor-112002',
            actionId: 'act-dup', label: '打断优先级提升', effectSummary: '打断优先级提升 · 无直接属性修正的功能／控制状态',
            hasDirectAttributeModifiers: false, isDebuff: false, startMs: 1000, endMs: 1800, durationMs: 800, stacks: 1,
          },
          {
            id: 'buff:ctrl-2', instanceId: 'ctrl-2', effectId: 'cn-ctrl:2', providerKey: 'hero:112002',
            category: 'self', sourceKind: 'skill', sourceKindLabel: '角色技能', targetKind: 'hero', targetId: 'actor-112002',
            actionId: 'act-dup', label: '霸体免疫控制', effectSummary: '霸体免疫控制 · 无直接属性修正的功能／控制状态',
            hasDirectAttributeModifiers: false, isDebuff: false, startMs: 1000, endMs: 1800, durationMs: 800, stacks: 1,
          },
          {
            id: 'buff:int-998', instanceId: 'int-998', effectId: 'cn-ctrl:interrupt', providerKey: 'hero:112002',
            category: 'self', sourceKind: 'skill', sourceKindLabel: '角色技能', targetKind: 'hero', targetId: 'actor-112002',
            actionId: 'act-dup', label: '霸体打断', effectSummary: '基础打断优先级 +998',
            hasDirectAttributeModifiers: true, isInternalControl: true, isDebuff: false, startMs: 1000, endMs: 1800, durationMs: 800, stacks: 1,
          },
          {
            id: 'buff:int-plain', instanceId: 'int-plain', effectId: 'cn-ctrl:interrupt2', providerKey: 'hero:112002',
            category: 'self', sourceKind: 'skill', sourceKindLabel: '角色技能', targetKind: 'hero', targetId: 'actor-112002',
            actionId: 'act-dup', label: '基础打断优先级 +98', effectSummary: '基础打断优先级 +98',
            hasDirectAttributeModifiers: true, isDebuff: false, startMs: 1000, endMs: 1800, durationMs: 800, stacks: 1,
          },
        ],
        enemyDebuffs: [],
        markTracks: [],
        cooldownBars: [],
      },
    };

    const panel = mount(CnRightAnalysisPanel, {
      props: {
        report,
        theme: 'light',
        actions: report.actions,
        actors: report.playerSwitchState.roster,
        focusItem: { kind: 'action', id: 'act-dup' },
      },
    });

    // Primary pills merged to 1 with ×2; 4 internal/interrupt states collapsed behind toggle
    const initialPills = panel.findAll('[data-testid="cn-detail-action-effect-pill"]');
    expect(initialPills).toHaveLength(1);
    expect(initialPills[0].text()).toContain('攻击 +8%');
    expect(initialPills[0].text()).toContain('×2');
    const toggleBtn = panel.get('[data-testid="cn-detail-action-internal-toggle"]');
    expect(toggleBtn.text()).toContain('+4 项控制/免疫/打断态');

    // Expanding toggle reveals internal/interrupt states while keeping them clickable
    await toggleBtn.trigger('click');
    const expandedPills = panel.findAll('[data-testid="cn-detail-action-effect-pill"]');
    expect(expandedPills).toHaveLength(5);
    expect(expandedPills.map(p => p.text()).join('\n')).toContain('打断优先级提升');
    expect(expandedPills.map(p => p.text()).join('\n')).toContain('霸体免疫控制');
    expect(expandedPills.map(p => p.text()).join('\n')).toContain('基础打断优先级 +98');
  });

  it('PrototypeParity-H: places hits/attribution/trace before linked effects, auto-expands trace on hit focus, and pins sticky chrome', async () => {
    const base = buildSampleReport();
    const snap1 = base.snapshots[0];
    const hit2 = {
      ...snap1,
      hitKey: 'h-hero-2',
      timeMs: 600,
    };
    const report = {
      ...base,
      snapshots: [snap1, hit2, base.snapshots[1]],
      deltas: [
        base.deltas[0],
        { ...base.deltas[0], hitKey: 'h-hero-2', timeMs: 600, delta: 600 },
        base.deltas[1],
      ],
      timelineOverlays: {
        ...base.timelineOverlays,
        buffBars: [
          {
            ...base.timelineOverlays.buffBars[0],
            actionId: 'a-1',
          },
        ],
      },
    };
    report.damageAttribution = computeCnDamageAttribution(report);

    const panel = mount(CnRightAnalysisPanel, {
      props: {
        report,
        theme: 'light',
        actions: report.actions,
        actors: report.playerSwitchState.roster,
        focusItem: { kind: 'action', id: 'a-1' },
      },
    });

    // Sticky top chrome holds title and aDPS/rDPS tabs + conservation badge
    const stickyHeader = panel.get('[data-testid="cn-analysis-sticky-header"]');
    expect(stickyHeader.find('[data-testid="cn-lens-adps"]').exists()).toBe(true);
    expect(stickyHeader.find('[data-testid="cn-lens-rdps"]').exists()).toBe(true);
    expect(stickyHeader.find('[data-testid="cn-conservation-badge"]').exists()).toBe(true);

    // DOM order in action mode: hits -> attribution split -> linked effects
    const hitsEl = panel.get('[data-testid="cn-detail-action-hits-section"]').element;
    const splitEl = panel.get('[data-testid="cn-detail-attribution-split"]').element;
    const effectsEl = panel.get('[data-testid="cn-detail-action-effects"]').element;
    expect(Boolean(hitsEl.compareDocumentPosition(splitEl) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(Boolean(splitEl.compareDocumentPosition(effectsEl) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(panel.find('[data-testid="cn-detail-hit-graph-btn"]').exists()).toBe(true);

    // Hit focus (e.g. clicking timeline hit diamond) drills directly into CnHitDamageLedger with graph trigger
    await panel.setProps({ focusItem: { kind: 'hit', id: 'h-hero-1' } });
    expect(panel.get('[data-testid="cn-hit-damage-ledger"]').text()).toContain('风华引');
    expect(panel.find('[data-testid="cn-ledger-open-graph"]').exists()).toBe(true);

    // Switching to another hit immediately updates the ledger without second click
    await panel.setProps({ focusItem: { kind: 'hit', id: 'h-hero-2' } });
    expect(panel.get('[data-testid="cn-hit-damage-ledger"]').text()).toContain('风华引');
  });

  it('reads saved opening pet SP in the real Worker and changes Q admission', async () => {
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    vi.resetModules();
    try {
      const [
        { createCnPlanningWorkerRuntime },
        { createCurrentCnPlanning, createCnPlanningActionDraft, resolveCnPlanningSource },
        { CN_PLANNING_REFERENCE_BASELINE },
      ] = await Promise.all([
        import('../../features/workbench/cnPlanningWorkerRuntime'),
        import('../../domain/cnPlanningDraft'),
        import('../../domain/cnPlanningCalculation'),
      ]);
      const planning = createCurrentCnPlanning();
      const catalog = resolveCnPlanningSource(planning).catalog;
      const worker = createCnPlanningWorkerRuntime();
      const characterId = 101010;
      const run = async initialSp => {
        const result = await worker({ kind: 'cn-planning', bossScope: true, resultMode: 'full', options: {
          planning, teamSlots: [{ characterId: null }, { characterId: null }, { characterId }],
          observationMs: 11000,
          projectTransport: { cnPlanningPetByCharacter: {
            [characterId]: { petId: 500537, petLevel: 72, signatureLevel: 1, initialSp,
              geneSlots: [{ slot: 1, geneId: 532079, geneLevel: 0 }] },
          } },
          baseline: { ...CN_PLANNING_REFERENCE_BASELINE, nativePanel: 1, initialEnergy: 100 },
          actions: [createCnPlanningActionDraft({ catalog, id: 'hero-skill', characterId, skillId: 10101012, startMs: 0 })],
          petCommands: [{ id: 'command', ownerActorId: 'actor-101010', timeMs: 3000 }],
        } });
        expect(result.ok, result.error).toBe(true);
        return result.report;
      };
      const before = await run(50);
      const after = await run(100);
      const command = report => report.nativePets.receipts.find(row => row.kind === 'native-pet-command-receipt');
      const series = report => report.resourceCurves.petSp.series[0];
      expect(command(before)).toMatchObject({ admitted: false, reason: 'pet-energy-not-full' });
      expect(series(before)).toMatchObject({ initialSp: 50, slotIndex: 2 });
      expect(series(before).events).toContainEqual(expect.objectContaining({ label: '因子回能', delta: 8 }));
      expect(command(after)).toMatchObject({ admitted: true });
      expect(series(after)).toMatchObject({ initialSp: 100, slotIndex: 2 });
      expect(series(after).events).toContainEqual(expect.objectContaining({ label: 'Q 奇波特技耗能', delta: -100 }));
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it('keeps donut and detail mounted with a calm updating pill when loading with an existing report, and shows skeleton only when report is null', async () => {
    const report = buildSampleReport();
    const actors = [
      { actorId: 'actor-101010', displayName: '小玉' },
      { actorId: 'actor-109002', displayName: '夏儿' },
    ];
    const wrapper = mount(CnRightAnalysisPanel, {
      props: { report: null, loading: true, theme: 'light', actors, actions: report.actions },
    });
    expect(wrapper.find('[data-testid="cn-analysis-loading"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cn-analysis-updating"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-lens-adps"]').exists()).toBe(false);

    // Once a settled report exists, entering loading (recalc) keeps donut & detail mounted without flashing skeleton
    await wrapper.setProps({ report, loading: true, stale: true });
    expect(wrapper.get('[data-testid="cn-right-analysis-panel"]').attributes('data-report-status')).toBe('updating');
    expect(wrapper.find('[data-testid="cn-analysis-loading"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="cn-analysis-updating"]').text()).toContain('更新中');
    expect(wrapper.find('[data-testid="cn-analysis-stale"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-lens-adps"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cn-top-skill-row"]').exists()).toBe(true);

    // Retained stale report (edited or canceled, not currently loading) -> shows explicit stale pill instead of ready
    await wrapper.setProps({ report, loading: false, stale: true });
    expect(wrapper.get('[data-testid="cn-right-analysis-panel"]').attributes('data-report-status')).toBe('stale');
    expect(wrapper.find('[data-testid="cn-analysis-updating"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="cn-analysis-stale"]').text()).toContain('旧结果');
    expect(wrapper.find('[data-testid="cn-lens-adps"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cn-top-skill-row"]').exists()).toBe(true);

    // Settled current report -> stale pill disappears and panel enters ready
    await wrapper.setProps({ report, loading: false, stale: false });
    expect(wrapper.get('[data-testid="cn-right-analysis-panel"]').attributes('data-report-status')).toBe('ready');
    expect(wrapper.find('[data-testid="cn-analysis-updating"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-analysis-stale"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-top-skill-row"]').exists()).toBe(true);
  });

  it('shows post-kill 0 applied damage notice in CnSelectionDamageDetail for actions/hits after firstLethal and suppresses misleading functional-only label (WireKillTimeAndPreKillDpsUI)', async () => {
    const base = buildSampleReport();
    const firstLethal = { elapsedMs: 4000, campaignMs: 2800 };
    const report = {
      ...base,
      metricsByBasis: {
        elapsed: { observationMs: 30000, firstLethal, killHpDamage: 100000, killDps: 25000, windows: [] },
        campaign: { observationMs: 28800, firstLethal, killHpDamage: 100000, killDps: 35714.286, windows: [] },
      },
      actions: [
        ...(base.actions ?? []),
        { id: 'act-post-kill', actorId: 'actor-101010', skillId: 10101013, startMs: 5200, endMs: 8000, durationMs: 2800 },
        { id: 'act-partial-post', actorId: 'actor-101010', skillId: 10101012, startMs: 3600, endMs: 5000, durationMs: 1400 },
      ],
      damageAttribution: {
        ...base.damageAttribution,
        hits: [
          ...(base.damageAttribution?.hits ?? []),
          { hitKey: 'h-partial-1', actionId: 'act-partial-post', selfKey: 'hero:101010', final: 5000, contributions: [] },
          { hitKey: 'h-partial-2', actionId: 'act-partial-post', selfKey: 'hero:101010', final: 0, contributions: [] },
        ],
        byAction: [
          ...(base.damageAttribution?.byAction ?? []),
          { actionId: 'act-post-kill', total: 0, hitCount: 0 },
          { actionId: 'act-partial-post', total: 5000, hitCount: 2 },
        ],
      },
      snapshots: [
        ...(base.snapshots ?? []),
        { hitKey: 'h-partial-1', actionId: 'act-partial-post', actorId: 'actor-101010', skillId: 10101012, trackKey: 'enemyHpDamage', timeMs: 3900 },
        { hitKey: 'h-partial-2', actionId: 'act-partial-post', actorId: 'actor-101010', skillId: 10101012, trackKey: 'enemyHpDamage', timeMs: 4400 },
      ],
    };
    const actors = [
      { actorId: 'actor-101010', displayName: '小玉' },
      { actorId: 'actor-109002', displayName: '夏儿' },
    ];
    const wrapper = mount(CnRightAnalysisPanel, {
      props: {
        report,
        theme: 'light',
        actors,
        actions: report.actions,
        selectedActionId: 'act-post-kill',
        firstLethal,
        clockBasis: 'elapsed',
      },
    });
    // 1) Action strictly after 4.000s kill with 0 real damage shows explicit post-kill notice (NOT functional-only note!)
    expect(wrapper.get('[data-testid="cn-detail-action-post-kill-note"]').text()).toBe('目标已于 4.000s 击杀，击杀后命中实扣为 0');
    expect(wrapper.find('[data-testid="cn-detail-action-zero-dmg-note"]').exists()).toBe(false);

    // 2) Campaign basis displays campaign kill time 2.800s
    await wrapper.setProps({ clockBasis: 'campaign' });
    expect(wrapper.get('[data-testid="cn-detail-action-post-kill-note"]').text()).toBe('目标已于 2.800s 击杀，击杀后命中实扣为 0');

    // 3) Action with a post-kill hit (4.400s > 4.000s) also shows notice
    await wrapper.setProps({ selectedActionId: 'act-partial-post', clockBasis: 'elapsed' });
    expect(wrapper.get('[data-testid="cn-detail-action-post-kill-note"]').text()).toContain('目标已于 4.000s 击杀');

    // 4) Pre-kill action shows NO post-kill notice
    const preKillId = base.actions[0].id;
    await wrapper.setProps({ selectedActionId: preKillId });
    expect(wrapper.find('[data-testid="cn-detail-action-post-kill-note"]').exists()).toBe(false);
    wrapper.unmount();

    // 5) Light-mode .detail-post-kill-note uses deepened red foreground (>= 4.70:1 AA on #fae7e6) and Dark keeps var(--mark)
    const fs = await import('node:fs');
    const path = await import('node:path');
    const detailSfc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/CnSelectionDamageDetail.vue'),
      'utf8'
    );
    const lightColorMatch = detailSfc.match(/\.detail-post-kill-note\s*\{[^}]*color:\s*(#[0-9a-fA-F]{6})\s*;/);
    expect(lightColorMatch).toBeTruthy();
    const hexToLuminance = (hex) => {
      const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const lin = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    };
    const lBg = hexToLuminance('#fae7e6');
    const lFg = hexToLuminance(lightColorMatch[1]);
    const contrastRatio = (Math.max(lBg, lFg) + 0.05) / (Math.min(lBg, lFg) + 0.05);
    expect(contrastRatio).toBeGreaterThanOrEqual(4.7);
    expect(detailSfc).toMatch(/:global\(\[data-theme='dark'\]\s+\.detail-post-kill-note\)\s*\{[^}]*color:\s*var\(--mark\)/);
  });

  it('ImplXiaoyuFormsStanceResourceUI: displays projected variantName + real flavorName 画扇春 without 被动 or eyebrow skillId, deduplicates origin, exposes source evidence, and enriches 与君结缘 stance detail with rawEndMs', async () => {
    const base = buildSampleReport();
    const xiaoyuAction = {
      id: 'act-xy-sh',
      actorId: 'actor-101010',
      skillId: 10101042,
      startMs: 1200,
      durationMs: 900,
      name: '特殊重击',
      flavorName: '画扇春',
      display: {
        familyName: '重击',
        variantName: '特殊重击',
        variantKey: 'special-heavy',
        stage: null,
        stageCount: null,
        badge: '特',
        rawName: '被动',
        evidence: { skillId: 10101042, controlId: 10101002, formIndex: 2 },
      },
    };
    const report = {
      ...base,
      playerSwitchState: {
        roster: [{ actorId: 'actor-101010', characterId: 101010, displayName: '涂山小玉' }],
      },
      actions: [xiaoyuAction],
      stanceWindows: [
        {
          actorId: 'actor-101010',
          characterId: 101010,
          elementId: 101010129,
          applicationId: 'app-stance-9',
          actionId: 'act-xy-sh',
          startMs: 1200,
          endMs: 10000,
          rawEndMs: 13200,
          reason: 'observation-end',
          label: '与君结缘',
        },
      ],
      timelineOverlays: {
        buffBars: [
          {
            id: 'buff:stance:app-stance-9',
            applicationId: 'app-stance-9',
            elementId: 101010129,
            isStance: true,
            targetKind: 'hero',
            targetId: 'actor-101010',
            providerKey: 'hero:101010',
            category: 'self',
            label: '与君结缘',
            startMs: 1200,
            endMs: 10000,
            stacks: 1,
          },
        ],
        enemyDebuffs: [],
        markTracks: [],
        cooldownBars: [],
      },
    };

    const wrapper = mount(CnSelectionDamageDetail, {
      props: {
        report,
        actors: report.playerSwitchState.roster,
        actions: [xiaoyuAction],
        selectedActionId: 'act-xy-sh',
      },
    });
    expect(wrapper.get('[data-testid="cn-detail-action-title"]').text()).toBe('特殊重击');
    expect(wrapper.get('[data-testid="cn-detail-action-flavor"]').text()).toBe('画扇春');
    expect(wrapper.get('[data-testid="cn-detail-action-title"]').text()).not.toContain('被动');
    expect(wrapper.get('[data-testid="cn-detail-action-flavor"]').text()).not.toContain('被动');
    expect(wrapper.get('[data-testid="cn-detail-action-flavor"]').text()).not.toBe('重击');
    // Eyebrow hides skillId & origin (skillId lives in collapsible evidence; origin is on the right pill)
    expect(wrapper.get('[data-testid="cn-detail-action-source"]').text()).toBe('涂山小玉');
    expect(wrapper.get('[data-testid="cn-detail-action-source"]').text()).not.toContain('10101042');
    expect(wrapper.get('[data-testid="cn-detail-action-source"]').text()).not.toContain('手动输入');
    expect(wrapper.get('[data-testid="cn-detail-action-origin"]').text()).toBe('手动输入');
    // Collapsible source evidence holds rawName / skillId / controlId / formIndex
    const evidence = wrapper.get('[data-testid="cn-detail-source-evidence"]');
    expect(evidence.text()).toContain('10101042');
    expect(evidence.text()).toContain('被动');
    expect(evidence.text()).toContain('10101002');

    // Focus 与君结缘 stance bar -> matched via applicationId from report.stanceWindows
    await wrapper.setProps({
      focusItem: { kind: 'buff', id: 'buff:stance:app-stance-9' },
    });
    const stanceCard = wrapper.get('[data-testid="cn-detail-buff"]');
    expect(stanceCard.text()).toContain('角色形态详情');
    expect(wrapper.get('[data-testid="cn-detail-buff-kind-badge"]').text()).toBe('角色形态');
    expect(wrapper.get('[data-testid="cn-detail-buff-kind-badge"]').classes()).toContain('is-stance');
    expect(wrapper.get('[data-testid="cn-detail-buff-window"]').text()).toContain('持续至轴末');
    expect(wrapper.get('[data-testid="cn-detail-stance-raw-end"]').text()).toContain('原计划结束 13.200 秒');
    expect(wrapper.get('[data-testid="cn-detail-jump-action"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('FixDesignSignoffBlockersR2: drops stale cross-project focusItem back to Top skills and preserves 画扇春 subline on enhanced-normal', async () => {
    const base = buildSampleReport();
    const enhNormal = {
      id: 'act-xy-en1',
      actorId: 'actor-101010',
      skillId: 10101001,
      startMs: 500,
      durationMs: 420,
      name: '强化普攻 1/3',
      flavorName: '画扇春',
      display: {
        familyName: '普攻',
        variantName: '强化普攻 1/3',
        variantKey: 'enhanced-normal',
        stage: 1,
        stageCount: 3,
        badge: '强1',
        rawName: '画扇春',
        evidence: { skillId: 10101001, controlId: 10101001, formIndex: 1 },
      },
    };
    const report = {
      ...base,
      playerSwitchState: {
        roster: [{ actorId: 'actor-101010', characterId: 101010, displayName: '涂山小玉' }],
      },
      actions: [enhNormal],
      stanceWindows: [],
      timelineOverlays: {
        buffBars: [],
        enemyDebuffs: [],
        markTracks: [],
        cooldownBars: [],
      },
    };

    // 1) Nit 1: enhanced-normal with rawName === flavorName === '画扇春' keeps '画扇春' subline
    const wrapper = mount(CnSelectionDamageDetail, {
      props: {
        report,
        actors: report.playerSwitchState.roster,
        actions: [enhNormal],
        selectedActionId: 'act-xy-en1',
      },
    });
    expect(wrapper.get('[data-testid="cn-detail-action-title"]').text()).toBe('强化普攻 1/3');
    expect(wrapper.get('[data-testid="cn-detail-action-flavor"]').text()).toBe('画扇春');

    // 2) Blocker 1: stale stance buff from previous project MUST NOT fall back to focusItem.data
    await wrapper.setProps({
      selectedActionId: null,
      focusItem: {
        kind: 'buff',
        id: 'buff:stance:stale-prev-proj',
        data: {
          id: 'buff:stance:stale-prev-proj',
          applicationId: 'stale-app-99',
          actionId: 'auto-burst-bond-h2',
          isStance: true,
          label: '与君结缘',
          startMs: 3920,
          endMs: 9560,
          stacks: 1,
        },
      },
    });
    await nextTick();
    expect(wrapper.find('[data-testid="cn-detail-buff"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-detail-top-skills"]').exists()).toBe(true);
    expect(wrapper.emitted('update:focusItem')?.at(-1)).toEqual([null]);

    // 3) Blocker 1: stale action id from previous project ('en3-a1') MUST NOT render 未知角色 / 0 伤 0 段
    await wrapper.setProps({
      focusItem: { kind: 'action', id: 'en3-a1', data: { id: 'en3-a1' } },
    });
    await nextTick();
    expect(wrapper.find('[data-testid="cn-detail-action"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-detail-top-skills"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('未知角色');
    expect(wrapper.text()).not.toContain('en3-a1');

    // 4) Blocker 1: stale selectedActionId without focusItem also falls back cleanly to Top skills
    await wrapper.setProps({
      focusItem: null,
      selectedActionId: 'en3-a1',
    });
    await nextTick();
    expect(wrapper.find('[data-testid="cn-detail-action"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="cn-detail-top-skills"]').exists()).toBe(true);
    wrapper.unmount();
  });

  it('ImplTooltipWarningCardAndDragMicroFix: renders first-screen red interruption warning card with real evidence and calm shifted-complete info strip without fabricating missing data', async () => {
    const base = buildSampleReport();
    const specialHeavy = {
      id: 'act-xy-sh-6020',
      actorId: 'actor-101010',
      skillId: 10101042,
      startMs: 6020,
      durationMs: 1120,
      name: '特殊重击',
      flavorName: '画扇春',
      display: {
        familyName: '重击',
        variantName: '特殊重击',
        variantKey: 'special-heavy',
        badge: '特',
        rawName: '画扇春',
      },
    };
    const ultimate = {
      id: 'act-xy-r-7140',
      actorId: 'actor-101010',
      skillId: 10101013,
      startMs: 7140,
      durationMs: 2100,
      name: '星决技',
    };

    // 1) Confirmed real damage loss with structured Sol completion fields
    const interruptedReport = {
      ...base,
      playerSwitchState: {
        roster: [{ actorId: 'actor-101010', characterId: 101010, displayName: '涂山小玉' }],
      },
      actions: [specialHeavy, ultimate],
      actionCompletions: [
        {
          actionId: 'act-xy-sh-6020',
          status: 'damage-interrupted',
          observedHitCount: 3,
          expectedHitCount: 8,
          confirmedMissingCount: 5,
          shiftedHitCount: 0,
          interruptedByActionId: 'act-xy-r-7140',
          stoppedAtMs: 6900,
          safeInputAtMs: 7540,
          safeEvidence: 'replayed',
          reason: 'interrupted-before-last-hit',
        },
      ],
    };
    const wrapper = mount(CnSelectionDamageDetail, {
      props: {
        report: interruptedReport,
        actors: interruptedReport.playerSwitchState.roster,
        actions: [specialHeavy, ultimate],
        selectedActionId: 'act-xy-sh-6020',
      },
    });
    const card = wrapper.get('[data-testid="cn-detail-action-completion-card"]');
    expect(card.attributes('data-completion-kind')).toBe('interrupted');
    expect(card.classes()).toContain('is-interrupted');
    expect(card.attributes('role')).toBe('alert');
    expect(wrapper.get('[data-testid="cn-detail-action-completion-title"]').text()).toBe('! 提前打断 · 确认丢失 5 段伤害');
    expect(wrapper.get('[data-testid="cn-detail-action-completion-summary"]').text()).toContain('实际结算 3/8 段');
    expect(wrapper.get('[data-testid="cn-detail-action-completion-summary"]').text()).toContain('于 6.900 秒 被「星决技」打断');
    expect(wrapper.get('[data-testid="cn-detail-action-completion-guidance"]').text()).toBe('完整保伤需将后招移至 7.540 秒 后');
    // First-screen placement: appears before tri-metrics (动作总伤)
    const html = wrapper.html();
    expect(html.indexOf('cn-detail-action-completion-card')).toBeLessThan(html.indexOf('detail-tri-metrics'));

    // 2) Legacy damage-interrupted without safeInputAtMs or exact count -> never fabricates numbers
    await wrapper.setProps({
      report: {
        ...interruptedReport,
        actionCompletions: [
          {
            actionId: 'act-xy-sh-6020',
            status: 'damage-interrupted',
          },
        ],
      },
    });
    expect(wrapper.get('[data-testid="cn-detail-action-completion-title"]').text()).toBe('! 提前打断 · 伤害未打完');
    expect(wrapper.get('[data-testid="cn-detail-action-completion-guidance"]').text()).toBe('完整保伤时点待确认');

    // 3) Shifted-complete (0 missing, 7 shifted) -> calm neutral info strip, NOT red warning
    await wrapper.setProps({
      report: {
        ...interruptedReport,
        actionCompletions: [
          {
            actionId: 'act-xy-sh-6020',
            status: 'complete',
            observedHitCount: 8,
            expectedHitCount: 8,
            confirmedMissingCount: 0,
            shiftedHitCount: 7,
          },
        ],
      },
    });
    const shiftedCard = wrapper.get('[data-testid="cn-detail-action-completion-card"]');
    expect(shiftedCard.attributes('data-completion-kind')).toBe('shifted-complete');
    expect(shiftedCard.classes()).toContain('is-shifted');
    expect(shiftedCard.classes()).not.toContain('is-interrupted');
    expect(shiftedCard.attributes('role')).toBe('status');
    expect(wrapper.get('[data-testid="cn-detail-action-completion-title"]').text()).toBe(
      '已完整结算 8/8 段（其中 7 段受后续停表/动作顺延，未丢失伤害）'
    );

    // 4) Normal complete (0 missing, 0 shifted) -> no card rendered
    await wrapper.setProps({
      report: {
        ...interruptedReport,
        actionCompletions: [
          {
            actionId: 'act-xy-sh-6020',
            status: 'complete',
            observedHitCount: 8,
            expectedHitCount: 8,
            confirmedMissingCount: 0,
            shiftedHitCount: 0,
          },
        ],
      },
    });
    expect(wrapper.find('[data-testid="cn-detail-action-completion-card"]').exists()).toBe(false);

    // 5) Real Worker report shape (E@0 H@1740 R@2200): completion lacks stoppedAtMs/interruptedByActionId,
    //    but mainSkillLifecycles proves stoppedAtMs=2200 & same-actor same-tick successor proof-r
    const proofH = {
      id: 'proof-h',
      actorId: 'actor-101010',
      skillId: 10101042,
      startMs: 1740,
      durationMs: 460,
      name: '特殊重击',
      flavorName: '画扇春',
      completion: {
        status: 'damage-interrupted',
        expectedHitCount: 8,
        observedHitCount: 0,
        missingHitCount: 8,
      },
    };
    const proofR = {
      id: 'proof-r',
      actorId: 'actor-101010',
      skillId: 10101013,
      startMs: 2200,
      durationMs: 7800,
      name: '星决技',
    };
    await wrapper.setProps({
      actions: [proofH, proofR],
      selectedActionId: 'proof-h',
      report: {
        ...base,
        playerSwitchState: {
          roster: [{ actorId: 'actor-101010', characterId: 101010, displayName: '涂山小玉' }],
        },
        actions: [proofH, proofR],
        mainSkillLifecycles: [
          {
            actionId: 'proof-h',
            actorId: 'actor-101010',
            skillId: 10101042,
            startedAtMs: 1740,
            startSourceSequencePath: [87, 1, 1],
            stoppedAtMs: 2200,
            termination: 'source-input-interruption',
            stopSourceSequencePath: [110, 0, 1, 9007199254740991],
          },
          {
            actionId: 'proof-r',
            actorId: 'actor-101010',
            skillId: 10101013,
            startedAtMs: 2200,
            startSourceSequencePath: [110, 1, 2],
            stoppedAtMs: 10000,
            termination: 'configured-frame-count',
          },
        ],
      },
    });
    expect(wrapper.get('[data-testid="cn-detail-action-completion-title"]').text()).toBe('! 提前打断 · 确认丢失 8 段伤害');
    expect(wrapper.get('[data-testid="cn-detail-action-completion-summary"]').text()).toContain('实际结算 0/8 段');
    expect(wrapper.get('[data-testid="cn-detail-action-completion-summary"]').text()).toContain('于 2.200 秒 被「星决技」打断');
    expect(wrapper.get('[data-testid="cn-detail-action-completion-guidance"]').text()).toBe('完整保伤时点待确认');
    expect(wrapper.find('[data-testid="cn-detail-action-zero-dmg-note"]').exists()).toBe(false);

    // 6) Without same-tick causal sequence path proof, never guesses interrupter name (still shows verified 2.200s stop time)
    await wrapper.setProps({
      report: {
        ...base,
        playerSwitchState: {
          roster: [{ actorId: 'actor-101010', characterId: 101010, displayName: '涂山小玉' }],
        },
        actions: [proofH, proofR],
        mainSkillLifecycles: [
          {
            actionId: 'proof-h',
            actorId: 'actor-101010',
            skillId: 10101042,
            startedAtMs: 1740,
            stoppedAtMs: 2200,
            termination: 'source-input-interruption',
          },
        ],
      },
    });
    expect(wrapper.get('[data-testid="cn-detail-action-completion-summary"]').text()).toBe('实际结算 0/8 段 · 于 2.200 秒 提前中止');

    // 7) Derived semantic chain reads stoppedAtMs/termination from triggeredSkillGroups + finalActionId lifecycle
    const derivedRoot = {
      id: 'derived-root',
      actorId: 'actor-101010',
      skillId: 10101001,
      startMs: 500,
      durationMs: 900,
      name: '强化普攻',
      completion: { status: 'damage-interrupted', expectedHitCount: 4, observedHitCount: 2, missingHitCount: 2 },
    };
    await wrapper.setProps({
      actions: [derivedRoot, proofR],
      selectedActionId: 'derived-root',
      report: {
        ...base,
        playerSwitchState: {
          roster: [{ actorId: 'actor-101010', characterId: 101010, displayName: '涂山小玉' }],
        },
        actions: [derivedRoot, proofR],
        triggeredSkillGroups: [
          {
            actionId: 'derived-root',
            sourceActionIds: ['derived-root', 'derived-tail'],
            occupancyActionIds: ['derived-root', 'derived-tail'],
            finalActionId: 'derived-tail',
            stoppedAtMs: 2200,
            termination: 'source-input-interruption',
          },
        ],
        mainSkillLifecycles: [
          {
            actionId: 'derived-tail',
            actorId: 'actor-101010',
            startedAtMs: 1200,
            stoppedAtMs: 2200,
            termination: 'source-input-interruption',
            stopSourceSequencePath: [110, 0, 1, 9007199254740991],
          },
          {
            actionId: 'proof-r',
            actorId: 'actor-101010',
            skillId: 10101013,
            startedAtMs: 2200,
            startSourceSequencePath: [110, 1, 2],
            stoppedAtMs: 10000,
            termination: 'configured-frame-count',
          },
        ],
      },
    });
    expect(wrapper.get('[data-testid="cn-detail-action-completion-summary"]').text()).toContain('于 2.200 秒 被「星决技」打断');

    // 8) Explicit unverified / incomplete / charging-cancelled / partial-observed entries NEVER falsely report 已完整结算
    for (const badCompletion of [
      { actionId: 'act-xy-sh-6020', status: 'unverified', observedHitCount: 5, expectedHitCount: 8, confirmedMissingCount: 0, shiftedHitCount: 3 },
      { actionId: 'act-xy-sh-6020', status: 'incomplete', observedHitCount: 4, expectedHitCount: 8, confirmedMissingCount: 0, shiftedHitCount: 2 },
      { actionId: 'act-xy-sh-6020', status: 'charging-cancelled', observedHitCount: 0, expectedHitCount: 8, confirmedMissingCount: 0, shiftedHitCount: 1 },
      { actionId: 'act-xy-sh-6020', status: 'complete', observedHitCount: 6, expectedHitCount: 8, confirmedMissingCount: 0, shiftedHitCount: 2 },
    ]) {
      await wrapper.setProps({
        actions: [specialHeavy, ultimate],
        selectedActionId: 'act-xy-sh-6020',
        report: {
          ...interruptedReport,
          actionCompletions: [badCompletion],
        },
      });
      expect(wrapper.find('[data-testid="cn-detail-action-completion-card"]').exists()).toBe(false);
    }

    wrapper.unmount();
  });

  it('keeps header start/end/duration arithmetic self-consistent for split heavy & derived [强] 重击 and resolves fragment 10/2 hits by own actionId (WireInstantNormalChainAndSplitEnhancedHeavyUI)', async () => {
    const base = buildSampleReport();
    const part1Heavy = {
      id: 'a8',
      actorId: 'actor-101010',
      skillId: 10101010,
      startMs: 7320,
      durationMs: 1280,
      sourceDurationMs: 1280,
      name: '重击',
      flavorName: '画扇春',
      display: { familyName: '重击', variantName: '重击', variantKey: 'heavy', badge: '' },
    };
    const part2Fragment = {
      id: 'auto-burst-a8',
      actorId: 'actor-101010',
      skillId: 10101010,
      startMs: 8600,
      durationMs: 4380,
      sourceDurationMs: 4380,
      name: '强化重击',
      flavorName: '画扇春',
      sourceTriggeredFragment: true,
      sourceInputActionId: 'a8',
      display: { familyName: '重击', variantName: '强化重击', variantKey: 'enhanced-heavy', badge: '强' },
    };
    const part2Hits = [1, 2, 3, 4, 5].map(i => ({
      hitKey: `burst-hit-${i}`,
      actionId: 'auto-burst-a8',
      final: 1000 * i,
      base: 800 * i,
      contributions: [],
    }));
    const part2Snaps = part2Hits.map((h, idx) => ({
      hitKey: h.hitKey,
      actionId: 'auto-burst-a8',
      actorId: 'actor-101010',
      skillId: 10101010,
      trackKey: 'enemyHpDamage',
      timeMs: 8800 + idx * 120,
      critical: false,
    }));
    const report = {
      ...base,
      playerSwitchState: {
        roster: [{ actorId: 'actor-101010', characterId: 101010, displayName: '涂山小玉' }],
      },
      // Simulate report.actions carrying stale combined endMs=12980 / durationMs=5660 for a8 while props.actions has split 1280ms
      actions: [
        { id: 'a8', actorId: 'actor-101010', skillId: 10101010, startMs: 7320, endMs: 12980, durationMs: 5660 },
      ],
      snapshots: part2Snaps,
      deltas: part2Snaps.map((s, idx) => ({ ...s, delta: part2Hits[idx].final })),
      damageAttribution: {
        total: 15000,
        hits: part2Hits,
        byAction: [{ actionId: 'a8', total: 0, hitCount: 0 }],
      },
    };

    const wrapper = mount(CnSelectionDamageDetail, {
      props: {
        report,
        actors: report.playerSwitchState.roster,
        actions: [part1Heavy, part2Fragment],
        selectedActionId: 'a8',
        focusItem: { kind: 'action', id: 'a8', data: part1Heavy },
      },
    });
    try {
      // Part 1: 7.320 秒 – 8.600 秒 · 1.280 秒 (never 7.320 - 8.600 · 5.660!)
      const part1Time = wrapper.get('.detail-time-mono').text().replace(/\s+/g, ' ').trim();
      expect(part1Time).toBe('7.320 秒 – 8.600 秒 · 1.280 秒');

      // Part 2: auto-burst-a8 shows 连段派生, 强化重击, self-consistent 8.600 – 12.980 · 4.380 秒, and all 5 hits (15,000 total)
      await wrapper.setProps({
        focusItem: { kind: 'action', id: 'auto-burst-a8', data: part2Fragment },
      });
      expect(wrapper.get('[data-testid="cn-detail-action-title"]').text()).toBe('强化重击');
      expect(wrapper.get('[data-testid="cn-detail-action-origin"]').text()).toBe('连段派生');
      const part2Time = wrapper.get('.detail-time-mono').text().replace(/\s+/g, ' ').trim();
      expect(part2Time).toBe('8.600 秒 – 12.980 秒 · 4.380 秒');
      expect(wrapper.get('[data-testid="cn-detail-action-hits"]').text()).toBe('5 段');
      expect(wrapper.get('[data-testid="cn-detail-action-total"]').text()).toContain('15,000');
      expect(wrapper.find('[data-testid="cn-detail-action-zero-dmg-note"]').exists()).toBe(false);
    } finally {
      wrapper.unmount();
    }
  });

  it('R2 signoff: aligns detail section below sticky header, renders inline action KPI bar with distinct settled-hit count & explicit branch tags (never 直结), and right-aligns CnHitList numeric columns', async () => {
    const base = buildSampleReport();
    const report = {
      ...base,
      playerSwitchState: {
        roster: [{ actorId: 'actor-101010', characterId: 101010, displayName: '涂山小玉' }],
      },
      actions: [
        { id: 'act-combo', actorId: 'actor-101010', skillId: 10101012, startMs: 0, endMs: 1200, durationMs: 1200, name: '星鸣技' },
      ],
      actionCompletions: [
        { actionId: 'act-combo', status: 'complete', observedHitCount: 3, expectedHitCount: 3, settledHitCount: 2, confirmedMissingCount: 0, shiftedHitCount: 0 },
      ],
      snapshots: [
        {
          hitKey: 'hk-direct',
          actionId: 'act-combo',
          actorId: 'actor-101010',
          skillId: 10101012,
          trackKey: 'enemyHpDamage',
          timeMs: 300,
          targetId: 'boss-1',
          targetName: '固定木桩',
          critical: false,
          sourceIdentity: { damageMode: 'direct', elementKey: 'wind' },
          calculationTrace: [{ name: 'native-base-formula', before: 0, after: 1000, multiplier: 1 }],
        },
        {
          hitKey: 'hk-true',
          actionId: 'act-combo',
          actorId: 'actor-101010',
          skillId: 996,
          trackKey: 'enemyHpDamage',
          timeMs: 600,
          targetId: 'boss-1',
          targetName: '固定木桩',
          critical: false,
          sourceIdentity: { damageMode: 'real' },
          calculationTrace: [{ name: 'base-minimum', before: 0, after: 500, multiplier: 1 }],
        },
      ],
      deltas: [
        { hitKey: 'hk-direct', actionId: 'act-combo', trackKey: 'enemyHpDamage', timeMs: 300, targetId: 'boss-1', delta: 1000 },
        { hitKey: 'hk-true', actionId: 'act-combo', trackKey: 'enemyHpDamage', timeMs: 600, targetId: 'boss-1', delta: 500 },
      ],
      damageAttribution: {
        total: 1500,
        hits: [
          { hitKey: 'hk-direct', actionId: 'act-combo', final: 1000, selfKey: 'hero:101010', self: 1000, ext: [] },
          { hitKey: 'hk-true', actionId: 'act-combo', final: 500, selfKey: 'hero:101010', self: 500, ext: [] },
        ],
        byAction: [{ actionId: 'act-combo', total: 1500, hitCount: 2 }],
        bySource: [{ key: 'hero:101010', total: 1500, self: 1500, ext: 0 }],
        conservation: { ok: true, diff: 0 },
      },
    };

    const panel = mount(CnRightAnalysisPanel, {
      props: {
        report,
        reportRevision: 'rev-r2-panel',
        theme: 'dark',
        actors: report.playerSwitchState.roster,
        actions: report.actions,
        selectedActionId: 'act-combo',
        focusItem: { kind: 'action', id: 'act-combo', data: report.actions[0] },
      },
    });
    try {
      const detailSection = panel.get('.panel-section.is-detail');
      expect(detailSection.attributes('style')).toContain('scroll-margin-top');

      // Single inline KPI bar distinguishes 动作段 / 结算笔 -> 3 段 / 2 笔
      const kpiStrip = panel.get('[data-testid="cn-detail-action-kpi-strip"]');
      expect(kpiStrip.exists()).toBe(true);
      expect(kpiStrip.text()).toContain('动作 / 结算');
      expect(panel.get('[data-testid="cn-detail-action-hits"]').text()).toBe('3 段 / 2 笔');

      // Per-hit tags use explicit branch labels (直伤 / 真伤), NEVER ambiguous 直结
      const pills = panel.findAll('[data-testid="cn-detail-hit-pill"]').map(p => p.text());
      expect(pills.join(' ')).not.toContain('直结');
      expect(pills[0]).toContain('直伤');
      expect(pills[1]).toContain('真伤');
    } finally {
      panel.unmount();
    }

    // CnHitList right-aligns numeric columns (.col-num)
    const hitList = mount(CnHitList, {
      props: { report, reportRevision: 'rev-r2-panel', theme: 'dark' },
    });
    try {
      const thNums = hitList.findAll('thead th.col-num').map(el => el.text().trim());
      expect(thNums).toEqual(['实扣伤害', '自身 / 外部']);
      expect(hitList.findAll('tbody td.col-num').length).toBeGreaterThanOrEqual(4);
    } finally {
      hitList.unmount();
    }
  });

  it('R3: dark scoped scrollbars on CnCombatReportDialog (.cn-report) and CnHitOriginGraphDialog (.graph-inspector / .inspector-scroll) compile cleanly with zero root dark-selector leakage', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { parse, compileStyle } = await import('@vue/compiler-sfc');

    const files = [
      {
        rel: 'src/features/workbench/CnCombatReportDialog.vue',
        expectedSelectors: [
          "[data-theme='dark'] .cn-report",
          "[data-theme='dark'] .cn-report::-webkit-scrollbar-track",
          "[data-theme='dark'] .cn-report::-webkit-scrollbar-thumb",
        ],
      },
      {
        rel: 'src/features/workbench/CnHitOriginGraphDialog.vue',
        expectedSelectors: [
          "[data-theme='dark'] .cn-origin-graph-dialog .graph-inspector",
          "[data-theme='dark'] .cn-origin-graph-dialog .inspector-scroll",
          "[data-theme='dark'] .cn-origin-graph-dialog .inspector-scroll::-webkit-scrollbar-track",
          "[data-theme='dark'] .cn-origin-graph-dialog .inspector-scroll::-webkit-scrollbar-thumb",
        ],
      },
    ];

    for (const item of files) {
      const fullPath = path.resolve(process.cwd(), item.rel);
      const source = fs.readFileSync(fullPath, 'utf8');
      const { descriptor, errors } = parse(source, { filename: item.rel });
      expect(errors).toEqual([]);
      const compiledCss = descriptor.styles.map((style, idx) => {
        const res = compileStyle({
          source: style.content,
          filename: item.rel,
          id: `data-v-r3-${idx}`,
          scoped: Boolean(style.scoped),
        });
        expect(res.errors).toEqual([]);
        return res.code;
      }).join('\n');

      for (const selector of item.expectedSelectors) {
        expect(compiledCss).toContain(selector);
      }
      expect(compiledCss).toMatch(/color-scheme:\s*dark/);
      // Guard against vue-scoped-dark-global-rule violation: no bare [data-theme='dark'] { ... } or [data-theme='dark'][data-v-...]
      expect(compiledCss).not.toMatch(/\[data-theme=['"]dark['"]\]\s*(?:\[data-v-[^\]]+\])?\s*[{,]/);
    }
  });

  it('embeds CnDamageCompositionChart in right overview & full report summary, shows action per-hit dual micro-badges without duplicating 风超限, and uses 星赐加级', async () => {
    const base = buildSampleReport();
    const report = {
      ...base,
      planningAdapter: {
        ...base.planningAdapter,
        skillConfiguration: {
          slots: [{ skillId: 10101012, label: '星鸣技' }],
          baseLevels: { 10101012: 8 },
          runeBonuses: { 10101012: 2 },
          levels: { 10101012: 10 },
        },
      },
      effects: {
        commonMarkHits: [
          { hitKey: 'hk-od', element: 'wind', kind: 'consumed', damageMode: 'overdrive', timeMs: 450 },
        ],
      },
      snapshots: [
        {
          hitKey: 'hk-direct',
          actionId: 'a-1',
          actorId: 'actor-101010',
          skillId: 10101012,
          trackKey: 'enemyHpDamage',
          timeMs: 200,
          targetId: 'boss-1',
          targetName: '固定木桩',
          sourceIdentity: { elementId: 101010130, damageType: 2, elementType: 2 },
          before: { enemyHp: { currentValue: 10000, maxValue: 10000 } },
          after: { enemyHp: { currentValue: 9000, maxValue: 10000 } },
          calculationTrace: [{ name: 'native-base-formula', before: 0, after: 1000, multiplier: 1 }],
        },
        {
          hitKey: 'hk-od',
          actionId: 'a-1',
          actorId: 'actor-101010',
          skillId: 796,
          trackKey: 'enemyHpDamage',
          timeMs: 450,
          targetId: 'boss-1',
          targetName: '固定木桩',
          before: { enemyHp: { currentValue: 9000, maxValue: 10000 } },
          after: { enemyHp: { currentValue: 8400, maxValue: 10000 } },
          calculationTrace: [{ name: 'mastery', before: 500, after: 600, multiplier: 1.2 }],
        },
      ],
      deltas: [
        { hitKey: 'hk-direct', actionId: 'a-1', actorId: 'actor-101010', trackKey: 'enemyHpDamage', timeMs: 200, targetId: 'boss-1', delta: 1000 },
        { hitKey: 'hk-od', actionId: 'a-1', actorId: 'actor-101010', trackKey: 'enemyHpDamage', timeMs: 450, targetId: 'boss-1', delta: 600 },
      ],
      damageAttribution: {
        total: 1600,
        hits: [
          { hitKey: 'hk-direct', actionId: 'a-1', final: 1000, selfKey: 'hero:101010', self: 1000, ext: [] },
          { hitKey: 'hk-od', actionId: 'a-1', final: 600, selfKey: 'hero:101010', self: 600, ext: [] },
        ],
        byAction: [{ actionId: 'a-1', total: 1600, hitCount: 2 }],
        bySource: [{ key: 'hero:101010', total: 1600, self: 1600, ext: 0 }],
        conservation: { ok: true, diff: 0 },
      },
    };

    // 1) Right analysis overview shows CnDamageCompositionChart first, hides when action selected, and shows dual micro-badges
    const panel = mount(CnRightAnalysisPanel, {
      props: {
        report,
        reportRevision: 'rev-comp-dual',
        theme: 'light',
        actors: report.playerSwitchState.roster,
        actions: report.actions,
        selectedActionId: null,
        focusItem: null,
      },
    });
    try {
      const sidebarComp = panel.get('[data-testid="cn-damage-composition"]');
      expect(sidebarComp.get('[data-testid="cn-comp-total"]').text()).toContain('1,600');
      expect(sidebarComp.findAll('[title]')).toHaveLength(0);
      expect(sidebarComp.findAll('select')).toHaveLength(0);

      // Select action a-1 -> overview composition hides, action per-hit rows show dual micro-badges without duplicate 风超限
      await panel.setProps({ selectedActionId: 'a-1', focusItem: { kind: 'action', id: 'a-1', data: report.actions[0] } });
      await nextTick();
      expect(panel.find('[data-testid="cn-damage-composition"]').exists()).toBe(false);

      const pills = panel.findAll('[data-testid="cn-detail-hit-pill"]');
      expect(pills).toHaveLength(2);
      expect(pills[0].get('[data-testid="cn-detail-hit-mode-badge"]').text()).toBe('直伤');
      expect(pills[0].get('[data-testid="cn-detail-hit-element-badge"]').text()).toBe('风');
      expect(pills[1].get('[data-testid="cn-detail-hit-mode-badge"]').text()).toBe('超限');
      expect(pills[1].get('[data-testid="cn-detail-hit-element-badge"]').text()).toBe('风');
      expect(pills[1].text()).not.toContain('风超限');
    } finally {
      panel.unmount();
    }

    // 2) Full report dialog renders CnDamageCompositionChart in CnReportSummary and uses 星赐加级
    const dialog = mount(CnCombatReportDialog, {
      attachTo: document.body,
      props: {
        report,
        reportRevision: 'rev-comp-dual',
        theme: 'dark',
        actors: report.playerSwitchState.roster,
      },
    });
    try {
      const reportEl = document.body.querySelector('[data-testid="cn-combat-report"]');
      expect(reportEl).toBeTruthy();
      const summaryComp = reportEl.querySelector('[data-testid="cn-report-summary"] [data-testid="cn-damage-composition"]');
      expect(summaryComp).toBeTruthy();
      expect(summaryComp.querySelector('[data-testid="cn-comp-total"]')?.textContent).toContain('1,600');
      expect(summaryComp.querySelectorAll('[title]')).toHaveLength(0);
      expect(summaryComp.querySelectorAll('select')).toHaveLength(0);
      expect(reportEl.textContent).toContain('星赐加级');
      expect(reportEl.textContent).not.toContain('星赋');
    } finally {
      dialog.unmount();
    }
  });

  it('T0-C: Summer core buffs 109002157 (勇毅) and 109002438 (投枪引爆提高) show clean Chinese semantics without functional-only warning or raw ID leak, and unverified compound actions show 自然结束 · 保伤待核', async () => {
    const base = buildSampleReport();
    const courageBar = {
      id: 'buff:summer-157-0',
      instanceId: 'actor|actor-109002|cn-native-counter:109002157|interval:0',
      targetKind: 'hero',
      targetId: 'actor-109002',
      label: '勇毅',
      category: 'self',
      effectId: 'cn-native-counter:109002157',
      elementId: 109002157,
      sourceSkillId: 10900212,
      sourceActionId: 'a-summer-e',
      sourceActorId: 'actor-109002',
      providerKey: 'hero:109002',
      startMs: 0,
      endMs: 3360,
      durationMs: 3360,
      maxStacks: 1,
      isStance: true,
      isCoreBuff: true,
      coreBuffRole: 'core-stance',
      isInternalControl: false,
      hasDirectAttributeModifiers: false,
      effectSummary: '提升自身韧性，满蓄力投枪后消耗',
      endReason: 'remove',
      stacks: [{ timeMs: 0, stacks: 1 }],
    };
    const spearBonusBar = {
      id: 'buff:summer-438-0',
      instanceId: 'actor|actor-109002|cn-native-counter:109002438|interval:0',
      targetKind: 'hero',
      targetId: 'actor-109002',
      label: '投枪引爆提高',
      category: 'self',
      effectId: 'cn-native-counter:109002438',
      elementId: 109002438,
      sourceSkillId: 10900212,
      sourceActionId: 'a-summer-e',
      sourceActorId: 'actor-109002',
      providerKey: 'hero:109002',
      startMs: 0,
      endMs: 8020,
      durationMs: 8020,
      maxStacks: 1,
      isStance: false,
      isCoreBuff: true,
      coreBuffRole: 'core-buff',
      isInternalControl: false,
      hasDirectAttributeModifiers: false,
      effectSummary: '施放星鸣技或星决技后 8 秒内，消费 2 枚水印记或 2 枚光印记引爆投枪 hit3 时提高伤害（仅强化引爆段）',
      endReason: 'expire',
      stacks: [{ timeMs: 0, stacks: 1 }],
    };
    const unverifiedHeavy = {
      id: 'a-summer-h-unv',
      type: 'skill',
      actorId: 'actor-109002',
      actorCharacterId: 109002,
      skillId: 10900210,
      inputSkillId: 10900210,
      name: '重击',
      timelineName: '重击 · 突刺',
      actionKind: 'charged-attack',
      startMs: 0,
      durationMs: 3520,
      displayDurationMs: 3520,
      handoffVerification: 'unverified-derived-handoff',
      display: {
        familyName: '重击',
        variantName: '重击 · 突刺',
        variantKey: 'heavy-thrust',
        stage: null,
        badge: null,
      },
      completion: { status: 'natural-end', label: '自然结束' },
    };
    const courageReappliedBar = {
      ...courageBar,
      id: 'buff:summer-157-reapplied',
      startMs: 0,
      endMs: 5900,
      durationMs: 5900,
      endReason: 'remove',
    };
    const courageRefreshedNextBar = {
      ...courageBar,
      id: 'buff:summer-157-refreshed-next',
      startMs: 5900,
      endMs: 13920,
      durationMs: 8020,
      endReason: 'expiry',
    };
    const couragePlainRemoveBar = {
      ...courageBar,
      id: 'buff:summer-157-plain-remove',
      startMs: 15000,
      endMs: 18000,
      durationMs: 3000,
      endReason: 'remove',
    };
    const report = {
      ...base,
      actions: [
        { id: 'a-summer-e', actorId: 'actor-109002', skillId: 10900212, startMs: 0, endMs: 1800 },
        { id: 'a-summer-spear', actorId: 'actor-109002', skillId: 10900241, startMs: 3360, endMs: 7640 },
        { id: 'a-summer-h-unv', actorId: 'actor-109002', skillId: 10900210, startMs: 0, endMs: 3520 },
      ],
      mainSkillLifecycles: [
        { actionId: 'a-summer-spear', actorId: 'actor-109002', controlId: 10900241, formIndex: 1, startedAtMs: 3360, stoppedAtMs: 7640 },
      ],
      timelineOverlays: {
        ...(base.timelineOverlays ?? {}),
        buffBars: [courageBar, spearBonusBar, courageReappliedBar, courageRefreshedNextBar, couragePlainRemoveBar],
        enemyDebuffs: [],
        cooldownBars: [],
        markTracks: [],
      },
    };

    const detail = mount(CnSelectionDamageDetail, {
      props: {
        report,
        actors: report.playerSwitchState.roster,
        actions: [unverifiedHeavy],
        selectedActionId: null,
        focusItem: { kind: 'buff', id: courageBar.id, data: courageBar },
      },
    });
    try {
      // 1a) 109002157 勇毅 with verified 10900241 formIndex>=1 at 3360ms -> 满蓄力投枪消耗, no functional-only noise, no raw ID in main body
      expect(detail.get('[data-testid="cn-detail-buff"]').text()).toContain('勇毅');
      expect(detail.get('[data-testid="cn-detail-buff"]').text()).toContain('满蓄力投枪消耗');
      expect(detail.find('[data-testid="cn-detail-buff-functional-note"]').exists()).toBe(false);
      expect(detail.get('[data-testid="cn-detail-buff-source-grid"]').text()).not.toContain('109002157');
      expect(detail.get('[data-testid="cn-detail-buff-source-grid"]').text()).not.toContain('hero:109002');
      const courageEvidence = detail.get('[data-testid="cn-detail-buff-source-evidence"]');
      expect(courageEvidence.attributes('open')).toBeUndefined();
      expect(courageEvidence.text()).toContain('109002157');

      // 1b) 109002157 勇毅 re-applied at 5900ms (E@0 R@1800) -> 重挂刷新 (NOT 满蓄力投枪消耗)
      await detail.setProps({ focusItem: { kind: 'buff', id: courageReappliedBar.id, data: courageReappliedBar } });
      await nextTick();
      const reappliedText = detail.get('[data-testid="cn-detail-buff"]').text();
      expect(reappliedText).toContain('重挂刷新');
      expect(reappliedText).not.toContain('满蓄力投枪消耗');

      // 1c) 109002157 勇毅 removed without re-apply or spear cast evidence -> 提前清除 (NOT 满蓄力投枪消耗)
      await detail.setProps({ focusItem: { kind: 'buff', id: couragePlainRemoveBar.id, data: couragePlainRemoveBar } });
      await nextTick();
      const plainRemoveText = detail.get('[data-testid="cn-detail-buff"]').text();
      expect(plainRemoveText).toContain('提前清除');
      expect(plainRemoveText).not.toContain('满蓄力投枪消耗');

      // 2) 109002438 投枪引爆提高 -> independent core buff, clean Chinese summary, no functional-only noise, no raw ID in main body
      await detail.setProps({ focusItem: { kind: 'buff', id: spearBonusBar.id, data: spearBonusBar } });
      await nextTick();
      const buffCard = detail.get('[data-testid="cn-detail-buff"]');
      expect(buffCard.text()).toContain('投枪引爆提高');
      expect(buffCard.text()).toContain('引爆');
      expect(buffCard.text()).toContain('核心增益');
      expect(buffCard.text()).toContain('印记');
      expect(detail.find('[data-testid="cn-detail-buff-functional-note"]').exists()).toBe(false);
      expect(detail.get('[data-testid="cn-detail-buff-source-grid"]').text()).not.toContain('109002438');
      expect(detail.get('[data-testid="cn-detail-buff-source-evidence"]').text()).toContain('109002438');

      // 3) Unverified compound/derived action -> shows honest 自然结束 · 保伤待核 notice
      await detail.setProps({
        selectedActionId: 'a-summer-h-unv',
        focusItem: { kind: 'action', id: 'a-summer-h-unv', data: unverifiedHeavy },
      });
      await nextTick();
      const notice = detail.get('[data-testid="cn-detail-action-completion-card"]');
      expect(notice.attributes('data-completion-kind')).toBe('unverified-handoff');
      expect(notice.text()).toContain('自然结束 · 保伤待核');
    } finally {
      detail.unmount();
    }
  });

  it('T1-C: renders 8 priority core buffs + Sifria cleanly, distinguishes Ruby H/Maple E effect-safe & blocked notices, and provides charge tier preset chips with zero native select/title', async () => {
    const coreBuffFixtures = [
      { id: 'buff:pepe', elementId: 101008038, label: '阴阳聚气', targetId: 'actor-101008', providerKey: 'hero:101008', effectSummary: '星鸣技或星决技后获得，期间可施放强化重击', stacks: 1, maxStacks: 1 },
      { id: 'buff:lan', elementId: 101014086, label: '木棺强化', targetId: 'actor-101014', providerKey: 'hero:101014', effectSummary: '星鸣技提升木棺 1 级，星决技提升 2 级，至多 3 级', stacks: 3, maxStacks: 3, stackCap: 3, stackChanges: [{ timeMs: 0, stacks: 1 }, { timeMs: 1200, stacks: 3 }] },
      { id: 'buff:lily', elementId: 102001421, label: '意志', targetId: 'actor-101010', providerKey: 'hero:102001', effectSummary: '星鸣技或星决技后获得，切换主控角色时可继承剩余时间', stacks: 1, maxStacks: 1 },
      { id: 'buff:ruby-qual', elementId: 103002283, label: '强化资格', targetId: 'actor-103002', providerKey: 'hero:103002', effectSummary: '记录强化普攻的短时衔接资格，实际施放仍受弹药与连段条件约束', stacks: 1, maxStacks: 1 },
      { id: 'buff:ruby-ammo', elementId: 103002047, label: '弹药', targetId: 'actor-103002', providerKey: 'hero:103002', effectSummary: '记录常规弹药，至多 12 发。强化普攻消耗 1 发，耗尽可提前结束', stacks: 1, maxStacks: 3, stackCap: 12, stackChanges: [{ timeMs: 540, stacks: 1 }, { timeMs: 1600, stacks: 3 }, { timeMs: 3660, stacks: 0 }] },
      { id: 'buff:sifria', elementId: 107001006, label: '风语', targetId: 'actor-107001', providerKey: 'hero:107001', effectSummary: '普攻或闪击命中时叠加，显示战报记录的层数，至多 10 层', stacks: 10, maxStacks: 10, stackCap: 10, stackChanges: [{ timeMs: 200, stacks: 1 }, { timeMs: 4200, stacks: 10 }] },
      { id: 'buff:terara', elementId: 108001191, label: '炽腾', targetId: 'actor-108001', providerKey: 'hero:108001', effectSummary: '期间可触发一次派生重击，触发后结束', stacks: 1, maxStacks: 1 },
      { id: 'buff:mitty', elementId: 108003118, label: '蓄电', targetId: 'actor-108003', providerKey: 'hero:108003', effectSummary: '满蓄力重击追加箭矢并消耗蓄电', stacks: 1, maxStacks: 1 },
      { id: 'buff:moyin', elementId: 109001270, label: '璀璨', targetId: 'actor-109001', providerKey: 'hero:109001', effectSummary: '星鸣技追击后获得，普攻第四段命中后可消耗雷印记造成超限伤害', stacks: 1, maxStacks: 1 },
      { id: 'buff:maple', elementId: 199008300, label: '喵喵连击', targetId: 'actor-199008', providerKey: 'hero:199008', effectSummary: '期间命中附加真实伤害，施放星鸣技可获得第二段资格', stacks: 1, maxStacks: 1 },
    ].map(row => ({
      ...row,
      effectId: `cn-native-counter:Assets/ast_${row.elementId}.asset|0`,
      targetKind: 'hero',
      category: 'self',
      sourceKind: 'skill',
      sourceKindLabel: '角色技能',
      isCoreBuff: true,
      coreBuffRole: 'core-buff',
      isStance: false,
      isInternalControl: false,
      hasDirectAttributeModifiers: false,
      startMs: 540,
      endMs: 6540,
      durationMs: 6000,
      endReason: 'expiry',
    }));

    const actions = [
      { id: 'a-ruby-h', type: 'skill', actorId: 'actor-103002', actorCharacterId: 103002, skillId: 10300210, inputSkillId: 10300210, actionKind: 'charged-attack', inputActionKind: 'charged-attack', name: '重击', startMs: 0, durationMs: 3500 },
      { id: 'a-maple-e', type: 'skill', actorId: 'actor-199008', actorCharacterId: 199008, skillId: 19900812, inputSkillId: 19900812, actionKind: 'star-skill', inputActionKind: 'star-skill', name: '星鸣技', startMs: 0, durationMs: 4080 },
      { id: 'a-blocked-r', type: 'skill', actorId: 'actor-103002', actorCharacterId: 103002, skillId: 10300213, inputSkillId: 10300213, actionKind: 'ultimate', inputActionKind: 'ultimate', name: '星决技', startMs: 1000, durationMs: 1600, timingWarning: '能量不足，当前无法施放星决技' },
      { id: 'a-mitty-h', type: 'skill', actorId: 'actor-108003', actorCharacterId: 108003, skillId: 10800310, inputSkillId: 10800310, actionKind: 'charged-attack', inputActionKind: 'charged-attack', name: '重击', startMs: 0, durationMs: 1200, chargeDurationMs: null },
      { id: 'a-katalu-h', type: 'skill', actorId: 'actor-112001', actorCharacterId: 112001, skillId: 11200110, inputSkillId: 11200110, actionKind: 'charged-attack', inputActionKind: 'charged-attack', name: '重击', startMs: 0, durationMs: 3400, chargeDurationMs: null },
    ];

    const report = {
      observationEndMs: 30000,
      actions: actions.map(a => ({ id: a.id, actorId: a.actorId, skillId: a.skillId, startMs: a.startMs, endMs: a.startMs + a.durationMs })),
      damageAttribution: { totalDamage: 1000, byProvider: [], byAction: [], hits: [] },
      snapshots: [],
      deltas: [],
      timelineOverlays: { buffBars: coreBuffFixtures, enemyDebuffs: [], cooldownBars: [], markTracks: [] },
    };

    const detail = mount(CnSelectionDamageDetail, {
      attachTo: document.body,
      props: {
        report,
        reportRevision: 't1c-detail-1',
        theme: 'light',
        actors: [
          { id: 'actor-101008', characterId: 101008, name: '佩佩' },
          { id: 'actor-101014', characterId: 101014, name: '兰香子' },
          { id: 'actor-102001', characterId: 102001, name: '莉莉' },
          { id: 'actor-101010', characterId: 101010, name: '涂山小玉' },
          { id: 'actor-103002', characterId: 103002, name: '红宝石' },
          { id: 'actor-107001', characterId: 107001, name: '西芙莉雅' },
          { id: 'actor-108001', characterId: 108001, name: '忒拉拉' },
          { id: 'actor-108003', characterId: 108003, name: '米蒂' },
          { id: 'actor-109001', characterId: 109001, name: '末音' },
          { id: 'actor-199008', characterId: 199008, name: '枫糖' },
          { id: 'actor-112001', characterId: 112001, name: '卡塔露' },
        ],
        actions,
        focusItem: { kind: 'buff', id: coreBuffFixtures[0].id, data: coreBuffFixtures[0] },
      },
    });
    try {
      for (const bar of coreBuffFixtures) {
        await detail.setProps({ focusItem: { kind: 'buff', id: bar.id, data: bar } });
        await nextTick();
        const card = detail.get('[data-testid="cn-detail-buff"]');
        expect(card.text()).toContain(bar.label);
        expect(card.text()).toContain('核心增益');
        expect(detail.find('[data-testid="cn-detail-buff-functional-note"]').exists()).toBe(false);
        const gridText = detail.get('[data-testid="cn-detail-buff-source-grid"]').text();
        expect(gridText).not.toContain(String(bar.elementId));
        expect(gridText).not.toContain('cn-native-counter');
        expect(gridText).not.toContain('hero:');
      }
      // Verify Lily inherited badge
      await detail.setProps({ focusItem: { kind: 'buff', id: 'buff:lily', data: coreBuffFixtures[2] } });
      await nextTick();
      expect(detail.find('[data-testid="cn-detail-buff-inherited-badge"]').exists()).toBe(true);
      expect(detail.get('[data-testid="cn-detail-buff"]').text()).toContain('莉莉');
      expect(detail.get('[data-testid="cn-detail-buff"]').text()).toContain('涂山小玉');

      // Verify Ruby ammo stack badge & stackChanges
      await detail.setProps({ focusItem: { kind: 'buff', id: 'buff:ruby-ammo', data: coreBuffFixtures[4] } });
      await nextTick();
      expect(detail.get('[data-testid="cn-detail-buff-stack-badge"]').text()).toContain('3/12');
      expect(detail.get('[data-testid="cn-detail-buff-stack-changes"]').text()).toContain('0.540');

      // Ruby H & Maple E -> effect-safe notice (never 保伤)
      await detail.setProps({ selectedActionId: 'a-ruby-h', focusItem: { kind: 'action', id: 'a-ruby-h' } });
      await nextTick();
      const rubyNotice = detail.get('[data-testid="cn-detail-action-completion-card"]');
      expect(rubyNotice.attributes('data-completion-kind')).toBe('effect-safe');
      expect(rubyNotice.text()).toContain('保效果最佳衔接');
      expect(rubyNotice.text()).not.toContain('保伤');

      await detail.setProps({ selectedActionId: 'a-maple-e', focusItem: { kind: 'action', id: 'a-maple-e' } });
      await nextTick();
      expect(detail.get('[data-testid="cn-detail-action-completion-card"]').attributes('data-completion-kind')).toBe('effect-safe');

      // Blocked action -> 资源不足 notice
      await detail.setProps({ selectedActionId: 'a-blocked-r', focusItem: { kind: 'action', id: 'a-blocked-r' } });
      await nextTick();
      const blockedNotice = detail.get('[data-testid="cn-detail-action-completion-card"]');
      expect(blockedNotice.attributes('data-completion-kind')).toBe('blocked');
      expect(blockedNotice.text()).toContain('资源不足');

      // Mitty H -> 4 preset chips + custom input, zero native select / [title]
      await detail.setProps({ selectedActionId: 'a-mitty-h', focusItem: { kind: 'action', id: 'a-mitty-h' } });
      await nextTick();
      const chargeSection = detail.get('[data-testid="cn-detail-charge-section"]');
      expect(chargeSection.findAll('select')).toHaveLength(0);
      expect(chargeSection.findAll('[title]')).toHaveLength(0);
      const chips = detail.findAll('[data-testid="cn-detail-charge-tier-chip"]');
      expect(chips.map(c => c.text())).toEqual(['自动', '120ms', '600ms', '1200ms']);
      expect(chips[0].attributes('aria-pressed')).toBe('true');
      await chips[3].trigger('click');
      await nextTick();
      expect(detail.emitted('update-action-charge')?.at(-1)).toEqual([{ actionId: 'a-mitty-h', chargeDurationMs: 1200 }]);

      // Katalu H -> no preset chips, only single custom input
      await detail.setProps({ selectedActionId: 'a-katalu-h', focusItem: { kind: 'action', id: 'a-katalu-h' } });
      await nextTick();
      expect(detail.find('[data-testid="cn-detail-charge-section"]').exists()).toBe(true);
      expect(detail.find('[data-testid="cn-detail-charge-presets"]').exists()).toBe(false);
      expect(detail.find('[data-testid="cn-detail-charge-ms"]').exists()).toBe(true);
    } finally {
      detail.unmount();
    }
  });

  it('T1-C R1: resolves Lily inherited 意志 provider in right detail from source action + switch receipt, and gates Maple solo / 0 SP vs 100 SP effect-safe copy without publishing team-only 0.02s', async () => {
    const lilyOrigBar = {
      id: 'buff:lily-orig',
      elementId: 102001421,
      effectId: 'cn-native-counter:Assets/ast_102001421.asset/0',
      targetKind: 'hero',
      targetId: 'actor-102001',
      sourceActorId: 'actor-102001',
      providerKey: 'hero:102001',
      actionId: 'import0',
      label: '意志',
      category: 'self',
      sourceKind: 'skill',
      sourceKindLabel: '角色技能',
      isCoreBuff: true,
      coreBuffRole: 'core-buff',
      isStance: false,
      isInternalControl: false,
      hasDirectAttributeModifiers: false,
      effectSummary: '星鸣技或星决技后获得，切换主控角色时可继承剩余时间',
      startMs: 20,
      endMs: 9540,
      durationMs: 9520,
      stacks: 1,
      maxStacks: 1,
      endReason: 'remove',
    };
    const lilyInheritedBar = {
      ...lilyOrigBar,
      id: 'buff:lily-inherited',
      targetId: 'actor-199001',
      // Native layer overwrites sourceActorId/providerKey with recipient actor-199001
      sourceActorId: 'actor-199001',
      providerKey: 'hero:199001',
      startMs: 8200,
      endMs: 24020,
      durationMs: 15820,
      endReason: 'expiry',
    };
    const lilyReport = {
      observationEndMs: 30000,
      actions: [{ id: 'import0', actorId: 'actor-102001', skillId: 10200112, startMs: 0, endMs: 1200 }],
      teamSwitches: {
        requests: [{ id: 'import1', sourceActorId: 'actor-102001', targetActorId: 'actor-199001', timeMs: 8200, accepted: true }],
      },
      playerSwitchState: {
        roster: [
          { actorId: 'actor-102001', characterId: 102001, displayName: '莉莉', slot: 0 },
          { actorId: 'actor-199001', characterId: 199001, displayName: '星临者', slot: 1 },
        ],
      },
      damageAttribution: { totalDamage: 1000, byProvider: [], byAction: [], hits: [] },
      snapshots: [],
      deltas: [],
      timelineOverlays: { buffBars: [lilyOrigBar, lilyInheritedBar], enemyDebuffs: [], cooldownBars: [], markTracks: [] },
    };

    const lilyDetail = mount(CnSelectionDamageDetail, {
      attachTo: document.body,
      props: {
        report: lilyReport,
        reportRevision: 't1c-r1-lily',
        theme: 'light',
        actors: [
          { id: 'actor-102001', characterId: 102001, name: '莉莉' },
          { id: 'actor-199001', characterId: 199001, name: '星临者' },
        ],
        actions: [{ id: 'import0', type: 'skill', actorId: 'actor-102001', actorCharacterId: 102001, skillId: 10200112, name: '星鸣技', startMs: 0, durationMs: 1200 }],
        focusItem: { kind: 'buff', id: 'buff:lily-inherited' },
      },
    });
    try {
      await nextTick();
      const card = lilyDetail.get('[data-testid="cn-detail-buff"]');
      expect(card.find('[data-testid="cn-detail-buff-inherited-badge"]').exists()).toBe(true);
      expect(card.text()).toContain('施加者');
      expect(card.text()).toContain('莉莉');
      expect(card.text()).toContain('接收目标');
      expect(card.text()).toContain('星临者');
      expect(card.text()).toContain('关联 rDPS 贡献（莉莉）');
      expect(card.text()).not.toContain('关联 rDPS 贡献（星临者）');
      expect(card.text()).toContain('8.200 秒');
      expect(card.text()).toContain('24.020 秒');
    } finally {
      lilyDetail.unmount();
    }

    // Maple solo E@0 (0 SP & 100 SP) MUST NOT publish team-only switch 0.02s; pure two-action E@0 + R@920 publishes verified 0.920s (+0.92s) at both 0 SP and 100 SP
    const mapleE = {
      id: 'maple-e',
      type: 'skill',
      actorId: 'actor-199008',
      actorCharacterId: 199008,
      skillId: 19900812,
      inputSkillId: 19900812,
      actionKind: 'star-skill',
      inputActionKind: 'star-skill',
      name: '星鸣技',
      startMs: 0,
      durationMs: 4080,
    };
    const mapleR = {
      id: 'maple-r',
      type: 'skill',
      actorId: 'actor-199008',
      actorCharacterId: 199008,
      skillId: 19900813,
      inputSkillId: 19900813,
      actionKind: 'ultimate',
      inputActionKind: 'ultimate',
      name: '星决技',
      startMs: 920,
      durationMs: 3300,
    };
    const mapleBaseReport = {
      observationEndMs: 30000,
      actions: [{ id: 'maple-e', actorId: 'actor-199008', skillId: 19900812, startMs: 0, endMs: 4080 }],
      damageAttribution: { totalDamage: 0, byProvider: [], byAction: [], hits: [] },
      snapshots: [],
      deltas: [],
      timelineOverlays: { buffBars: [], enemyDebuffs: [], cooldownBars: [], markTracks: [] },
    };

    for (const initialEnergy of [0, 100]) {
      const soloDetail = mount(CnSelectionDamageDetail, {
        attachTo: document.body,
        props: {
          report: mapleBaseReport,
          reportRevision: `t1c-r1-maple-solo-${initialEnergy}`,
          theme: 'dark',
          actors: [{ id: 'actor-199008', characterId: 199008, name: '枫糖' }],
          actions: [mapleE],
          baseline: { grade: 0, initialEnergy },
          baselinesByCharacter: { 199008: { grade: 0, initialEnergy } },
          selectedActionId: 'maple-e',
          focusItem: { kind: 'action', id: 'maple-e' },
        },
      });
      try {
        await nextTick();
        const card = soloDetail.get('[data-testid="cn-detail-action-completion-card"]');
        expect(card.attributes('data-completion-kind')).toBe('effect-safe');
        expect(card.text()).toContain('保效果最佳衔接');
        expect(card.text()).toContain('与能量／冷却释放条件独立');
        expect(card.text()).not.toContain('0.02s');
        expect(card.text()).not.toContain('0.020');
        expect(card.text()).not.toContain('保伤');
      } finally {
        soloDetail.unmount();
      }
    }

    // Pure two-action handoff: Maple E@0 + R@920 publishes verified 0.920s (+0.92s) at BOTH 0 SP and 100 SP
    // while explicitly keeping actual release conditions (SP/CD/full settlement) distinct
    const maplePairDetail = mount(CnSelectionDamageDetail, {
      attachTo: document.body,
      props: {
        report: {
          ...mapleBaseReport,
          actions: [
            { id: 'maple-e', actorId: 'actor-199008', skillId: 19900812, startMs: 0, endMs: 920 },
            { id: 'maple-r', actorId: 'actor-199008', skillId: 19900813, startMs: 920, endMs: 4220 },
          ],
        },
        reportRevision: 't1c-r1-maple-pair',
        theme: 'dark',
        actors: [{ id: 'actor-199008', characterId: 199008, name: '枫糖' }],
        actions: [mapleE, mapleR],
        baseline: { grade: 0, initialEnergy: 0 },
        baselinesByCharacter: { 199008: { grade: 0, initialEnergy: 0 } },
        selectedActionId: 'maple-e',
        focusItem: { kind: 'action', id: 'maple-e' },
      },
    });
    try {
      await nextTick();
      const card0 = maplePairDetail.get('[data-testid="cn-detail-action-completion-card"]');
      expect(card0.text()).toContain('保效果最佳衔接');
      expect(card0.text()).toContain('0.920');
      expect(card0.text()).toContain('+0.92s');
      expect(card0.text()).toContain('实际释放仍以能量、冷却与完整结算为准');
      expect(card0.text()).not.toContain('0.02s');
      expect(card0.text()).not.toContain('保伤');
      expect(card0.text()).not.toContain('能量条件下的保效果时点未获核验');

      await maplePairDetail.setProps({
        baseline: { grade: 0, initialEnergy: 100 },
        baselinesByCharacter: { 199008: { grade: 0, initialEnergy: 100 } },
      });
      await nextTick();
      const card100 = maplePairDetail.get('[data-testid="cn-detail-action-completion-card"]');
      expect(card100.text()).toContain('保效果最佳衔接');
      expect(card100.text()).toContain('0.920');
      expect(card100.text()).toContain('+0.92s');
      expect(card100.text()).not.toContain('0.02s');
      expect(card100.text()).not.toContain('保伤');
    } finally {
      maplePairDetail.unmount();
    }

    // Prior SP consumption (Ruby R@0 -100 SP -> H@8000 -> dragged R@8540) must NOT suppress pure two-action +0.54s effectSafe
    const rubyR0 = {
      id: 'ruby-r0',
      type: 'skill',
      actorId: 'actor-103002',
      actorCharacterId: 103002,
      skillId: 10300213,
      inputSkillId: 10300213,
      actionKind: 'ultimate',
      inputActionKind: 'ultimate',
      name: '星决技',
      startMs: 0,
      durationMs: 2500,
    };
    const rubyH = {
      id: 'ruby-h8000',
      type: 'skill',
      actorId: 'actor-103002',
      actorCharacterId: 103002,
      skillId: 10300210,
      inputSkillId: 10300210,
      actionKind: 'charged-attack',
      inputActionKind: 'charged-attack',
      name: '重击',
      startMs: 8000,
      durationMs: 3500,
      timing: { status: 'stale' },
      mainLifecycle: { actionId: 'ruby-h8000', actorId: 'actor-103002', skillId: 10300210, controlId: 10300210, formIndex: 0 },
    };
    const rubyR2 = {
      id: 'ruby-r8540',
      type: 'skill',
      actorId: 'actor-103002',
      actorCharacterId: 103002,
      skillId: 10300213,
      inputSkillId: 10300213,
      actionKind: 'ultimate',
      inputActionKind: 'ultimate',
      name: '星决技',
      startMs: 8540,
      durationMs: 2500,
    };
    const rubyPriorSpReport = {
      observationEndMs: 30000,
      identity: { sourceSnapshotId: 'cn-pc-3217420-planning' },
      planningAdapter: {
        actions: [
          { actionId: 'ruby-r0', skillId: 10300213 },
          { actionId: 'ruby-h8000', skillId: 10300210 },
        ],
      },
      actions: [
        { id: 'ruby-r0', actorId: 'actor-103002', skillId: 10300213, startMs: 0, endMs: 2500 },
        { id: 'ruby-h8000', actorId: 'actor-103002', skillId: 10300210, startMs: 8000, endMs: 11500 },
      ],
      mainSkillLifecycles: [
        { actionId: 'ruby-r0', actorId: 'actor-103002', skillId: 10300213, controlId: 10300213, formIndex: 0 },
        { actionId: 'ruby-h8000', actorId: 'actor-103002', skillId: 10300210, controlId: 10300210, formIndex: 0 },
      ],
      damageAttribution: { totalDamage: 0, byProvider: [], byAction: [], hits: [] },
      snapshots: [],
      deltas: [{ actorId: 'actor-103002', trackKey: 'selfEnergyChange', timeMs: 0, delta: -100 }],
      timelineOverlays: { buffBars: [], enemyDebuffs: [], cooldownBars: [], markTracks: [] },
    };
    const rubyDetail = mount(CnSelectionDamageDetail, {
      attachTo: document.body,
      props: {
        report: rubyPriorSpReport,
        reportRevision: 'joint-r1-ruby-prior-sp',
        stale: true,
        theme: 'dark',
        actors: [{ id: 'actor-103002', characterId: 103002, name: '红宝石' }],
        actions: [rubyR0, rubyH, rubyR2],
        baseline: { grade: 0, initialEnergy: 100 },
        baselinesByCharacter: { 103002: { grade: 0, initialEnergy: 100 } },
        selectedActionId: 'ruby-h8000',
        focusItem: { kind: 'action', id: 'ruby-h8000' },
      },
    });
    try {
      await nextTick();
      const card = rubyDetail.get('[data-testid="cn-detail-action-completion-card"]');
      expect(card.attributes('data-completion-kind')).toBe('effect-safe');
      expect(card.text()).toContain('保效果最佳衔接');
      expect(card.text()).toContain('8.540');
      expect(card.text()).toContain('+0.54s');
      expect(card.text()).not.toContain('能量条件下的保效果时点未获核验');
      expect(card.text()).not.toContain('保伤');

      // If an earlier prefix action is mutated/deleted while stale, stale report must NOT prove H's form
      await rubyDetail.setProps({
        actions: [{ ...rubyR0, startMs: 1200 }, rubyH, rubyR2],
      });
      await nextTick();
      const stalePrefixCard = rubyDetail.get('[data-testid="cn-detail-action-completion-card"]');
      expect(stalePrefixCard.text()).toContain('当前动作形态与后继组合的保效果衔接时点未获核验');
      expect(stalePrefixCard.text()).not.toContain('+0.54s');
    } finally {
      rubyDetail.unmount();
    }

    // Unverified form/prefix guard: Maple R@0 -> E@8000 (unverified sourceHandoffContext) -> R@8920 must NOT borrow opening +0.92s or switch 0.02s
    const mapleR0 = { ...mapleR, id: 'maple-r0', startMs: 0 };
    const mapleEAfterR = {
      ...mapleE,
      id: 'maple-e8000',
      startMs: 8000,
      mainLifecycle: { actionId: 'maple-e8000', actorId: 'actor-199008', skillId: 19900812, controlId: 19900812, formIndex: 0 },
      sourceHandoffContext: { predecessorControlId: 19900813, predecessorFormIndex: 0, inputGesture: 'tap', grade: 0 },
    };
    const mapleR8920 = { ...mapleR, id: 'maple-r8920', startMs: 8920 };
    const mapleUnverifiedDetail = mount(CnSelectionDamageDetail, {
      attachTo: document.body,
      props: {
        report: {
          ...mapleBaseReport,
          actions: [
            { id: 'maple-r0', actorId: 'actor-199008', skillId: 19900813, startMs: 0, endMs: 3300 },
            { id: 'maple-e8000', actorId: 'actor-199008', skillId: 19900812, startMs: 8000, endMs: 12080 },
          ],
        },
        reportRevision: 'joint-r1-maple-unverified-prefix',
        stale: true,
        theme: 'dark',
        actors: [{ id: 'actor-199008', characterId: 199008, name: '枫糖' }],
        actions: [mapleR0, mapleEAfterR, mapleR8920],
        baseline: { grade: 0, initialEnergy: 100 },
        baselinesByCharacter: { 199008: { grade: 0, initialEnergy: 100 } },
        selectedActionId: 'maple-e8000',
        focusItem: { kind: 'action', id: 'maple-e8000' },
      },
    });
    try {
      await nextTick();
      const card = mapleUnverifiedDetail.get('[data-testid="cn-detail-action-completion-card"]');
      expect(card.attributes('data-completion-kind')).toBe('effect-safe');
      expect(card.text()).toContain('当前动作形态与后继组合的保效果衔接时点未获核验');
      expect(card.text()).not.toContain('能量条件下的保效果时点未获核验');
      expect(card.text()).not.toContain('+0.92s');
      expect(card.text()).not.toContain('0.02s');
    } finally {
      mapleUnverifiedDetail.unmount();
    }
  });

  it('T2-C: renders Anise R merged 持续治疗与回能, split dual-Traveler 辉映, and last 7 heroes derived actions cleanly in right detail', async () => {
    const { default: CnSelectionDamageDetail } = await import('../../features/workbench/CnSelectionDamageDetail.vue');
    const report = {
      observationEndMs: 30000,
      playerSwitchState: {
        roster: [
          { actorId: 'actor-112002', characterId: 112002, displayName: '艾妮丝' },
          { actorId: 'actor-199001', characterId: 199001, displayName: '星临者（男）' },
          { actorId: 'actor-199002', characterId: 199002, displayName: '星临者（女）' },
          { actorId: 'actor-107002', characterId: 107002, displayName: '米砂' },
        ],
      },
      actions: [
        { id: 'anise-r', actorId: 'actor-112002', skillId: 11200213, startMs: 0, endMs: 2140 },
        { id: 'trav-e1', actorId: 'actor-199001', skillId: 19900112, startMs: 0, endMs: 1200 },
        { id: 'trav-e2', actorId: 'actor-199002', skillId: 19900212, startMs: 10000, endMs: 11200 },
        { id: 'misha-h', actorId: 'actor-107002', skillId: 10700210, startMs: 2000, endMs: 3200 },
      ],
      timelineOverlays: {
        buffBars: [
          {
            id: 'buff:anise-r-ongoing',
            elementId: 112002125,
            relatedElementIds: [112002125, 112002107],
            effectId: 'cn-native-counter:Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_112002125.asset|0',
            targetKind: 'hero',
            targetId: 'actor-112002',
            sourceActorId: 'actor-112002',
            providerKey: 'hero:112002',
            actionId: 'anise-r',
            sourceSkillId: 11200213,
            label: '持续治疗与回能',
            effectSummary: '星决技期间每 2 秒治疗全队，获得艾妮丝治疗时恢复星决蓄能',
            category: 'self',
            isCoreBuff: true,
            coreBuffRole: 'core-buff',
            isInternalControl: false,
            hasDirectAttributeModifiers: false,
            startMs: 2140,
            endMs: 20240,
            durationMs: 18100,
            stacks: 1,
            maxStacks: 1,
            endReason: 'expiry',
          },
          {
            id: 'buff:huiying:seg0',
            elementId: 199001189,
            targetKind: 'hero',
            targetId: 'actor-199001',
            sourceActorId: 'actor-199001',
            providerKey: 'hero:199001',
            actionId: 'trav-e1',
            sourceSkillId: 19900112,
            label: '辉映',
            effectSummary: '全队防御百分比穿透提高 10%',
            category: 'self',
            isCoreBuff: true,
            coreBuffRole: 'core-buff',
            isInternalControl: false,
            hasDirectAttributeModifiers: true,
            startMs: 0,
            endMs: 10000,
            durationMs: 10000,
            stacks: 1,
            maxStacks: 1,
            endReason: 'remove',
            endReasonKind: 'reapplied',
            sourceSegmentIndex: 0,
          },
          {
            id: 'buff:huiying:seg0:source:1',
            elementId: 199001189,
            targetKind: 'hero',
            targetId: 'actor-199001',
            sourceActorId: 'actor-199002',
            providerKey: 'hero:199002',
            actionId: 'trav-e2',
            sourceSkillId: 19900212,
            label: '辉映',
            effectSummary: '全队防御百分比穿透提高 10%',
            category: 'self',
            isCoreBuff: true,
            coreBuffRole: 'core-buff',
            isInternalControl: false,
            hasDirectAttributeModifiers: true,
            startMs: 10000,
            endMs: 30000,
            durationMs: 20000,
            stacks: 1,
            maxStacks: 1,
            endReason: 'observation-end',
            sourceSegmentIndex: 1,
          },
        ],
        enemyDebuffs: [],
        markTracks: [],
        cooldownBars: [],
      },
      snapshots: [],
      deltas: [],
      damageAttribution: { total: 0, byAction: [], byProvider: [], hits: [] },
    };
    const actors = [
      { id: 'actor-112002', characterId: 112002, name: '艾妮丝' },
      { id: 'actor-199001', characterId: 199001, name: '星临者（男）' },
      { id: 'actor-199002', characterId: 199002, name: '星临者（女）' },
      { id: 'actor-107002', characterId: 107002, name: '米砂' },
    ];
    const actions = [
      {
        id: 'misha-h',
        actorId: 'actor-107002',
        actorCharacterId: 107002,
        skillId: 10700210,
        inputSkillId: 10700210,
        name: '被动',
        flavorName: 'Skill10700210',
        startMs: 2000,
        durationMs: 1200,
        mainLifecycle: { controlId: 10700210, formIndex: 1 },
      },
      {
        id: 'abi-h2',
        actorId: 'actor-107003',
        actorCharacterId: 107003,
        skillId: 10700310,
        inputSkillId: 10700310,
        name: '重击',
        flavorName: '精灵弓术',
        startMs: 2120,
        durationMs: 940,
        mainLifecycle: { controlId: 10700310, formIndex: 1 },
      },
      {
        id: 'abi-h3',
        actorId: 'actor-107003',
        actorCharacterId: 107003,
        skillId: 10700310,
        inputSkillId: 10700310,
        name: '重击',
        flavorName: '精灵弓术',
        startMs: 1580,
        durationMs: 4040,
        mainLifecycle: { controlId: 10700310, formIndex: 2 },
      },
      {
        id: 'sue-followup',
        actorId: 'actor-109001',
        actorCharacterId: 109001,
        skillId: 10900143,
        inputSkillId: 10900101,
        name: '普攻 · 追击',
        flavorName: '追击',
        display: { familyName: '普攻', variantName: '普攻 · 追击', variantKey: 'normal-follow-up', badge: null },
        startMs: 680,
        durationMs: 520,
        mainLifecycle: { controlId: 10900143, formIndex: 0 },
      },
    ];
    const detail = mount(CnSelectionDamageDetail, {
      attachTo: document.body,
      props: {
        report,
        reportRevision: 't2c-buff-derived',
        theme: 'dark',
        actors,
        actions,
        focusItem: { kind: 'buff', id: 'buff:anise-r-ongoing' },
      },
    });
    try {
      await nextTick();
      const aniseCard = detail.get('[data-testid="cn-detail-buff"]');
      expect(aniseCard.text()).toContain('持续治疗与回能');
      expect(aniseCard.text()).toContain('星决技期间每 2 秒治疗全队，获得艾妮丝治疗时恢复星决蓄能');
      expect(aniseCard.find('[data-testid="cn-detail-buff-functional-note"]').exists()).toBe(false);
      const evidence = detail.get('[data-testid="cn-detail-buff-source-evidence"]');
      expect(evidence.attributes('open')).toBeUndefined();
      expect(evidence.text()).toContain('112002125 / 112002107');

      // Dual-Traveler split 辉映 segment 0 vs segment 1
      await detail.setProps({ focusItem: { kind: 'buff', id: 'buff:huiying:seg0' } });
      await nextTick();
      expect(detail.get('[data-testid="cn-detail-buff"]').text()).toContain('星临者（男）');
      expect(detail.get('[data-testid="cn-detail-buff-window"]').text()).toContain('重挂刷新');

      await detail.setProps({ focusItem: { kind: 'buff', id: 'buff:huiying:seg0:source:1' } });
      await nextTick();
      expect(detail.get('[data-testid="cn-detail-buff"]').text()).toContain('星临者（女）');
      expect(detail.get('[data-testid="cn-detail-buff-window"]').text()).toContain('观察截止');

      // Last 7 heroes derived action detail: clean titles & subtitles for Misha, Abi 10/1 & 10/2, Sue 43/0
      await detail.setProps({ focusItem: { kind: 'action', id: 'misha-h' }, selectedActionId: 'misha-h' });
      await nextTick();
      const actText = detail.get('[data-testid="cn-detail-action"]').text();
      expect(actText).toContain('派生重击');
      expect(actText).toContain('生花');
      expect(actText).not.toMatch(/被动|Skill10700210|强化/);

      await detail.setProps({ focusItem: { kind: 'action', id: 'abi-h2' }, selectedActionId: 'abi-h2' });
      await nextTick();
      const abi2Text = detail.get('[data-testid="cn-detail-action"]').text();
      expect(abi2Text).toContain('重击第二型');
      expect(abi2Text).toContain('阿比快打');
      expect(abi2Text).not.toContain('精灵弓术');

      await detail.setProps({ focusItem: { kind: 'action', id: 'abi-h3' }, selectedActionId: 'abi-h3' });
      await nextTick();
      const abi3Text = detail.get('[data-testid="cn-detail-action"]').text();
      expect(abi3Text).toContain('重击第三型');
      expect(abi3Text).toContain('阿比快打');
      expect(abi3Text).not.toContain('精灵弓术');

      await detail.setProps({ focusItem: { kind: 'action', id: 'sue-followup' }, selectedActionId: 'sue-followup' });
      await nextTick();
      const sueText = detail.get('[data-testid="cn-detail-action"]').text();
      expect(sueText).toContain('星鸣技追击');
      expect(sueText).toContain('涌雷动之跃');
      expect(sueText).not.toContain('普攻 · 追击');
    } finally {
      detail.unmount();
    }
  });

  it('Wave 2: renders dodge-attack (闪A) action detail and permanent 援护 + rotating 3-choose-1 abyss buffs cleanly in CnSelectionDamageDetail and CnTimelineBuffBand without raw IDs', async () => {
    const [{ default: CnSelectionDamageDetail }, { default: CnTimelineBuffBand }] = await Promise.all([
      import('../../features/workbench/CnSelectionDamageDetail.vue'),
      import('../../features/workbench/CnTimelineBuffBand.vue'),
    ]);
    const actors = [{ id: 'actor-104001', characterId: 104001, name: '源千代' }];
    const actions = [
      {
        id: 'dodge-a-1',
        type: 'skill',
        actorId: 'actor-104001',
        actorCharacterId: 104001,
        skillId: 10400115,
        inputSkillId: 10400101,
        actionKind: 'dodge-attack',
        inputActionKind: 'normal-attack',
        name: '闪避攻击',
        timelineName: '闪A',
        shortName: '闪A',
        startMs: 200,
        endMs: 1000,
        durationMs: 800,
        mainLifecycle: { controlId: 10400115, formIndex: 0 },
      },
    ];
    const supportBar = {
      id: 'buff:abyss-support',
      effectId: 'abyss:17001323',
      elementId: 17001323,
      targetKind: 'hero',
      targetId: 'actor-104001',
      providerKey: 'abyss:34950',
      category: 'env',
      sourceKind: 'abyss',
      sourceKindLabel: '深渊环境',
      label: '援护',
      effectSummary: '援护 · 无直接属性修正的功能／控制状态',
      hasDirectAttributeModifiers: false,
      startMs: 0,
      endMs: 20000,
      durationMs: 20000,
      stacks: 1,
      maxStacks: 1,
      endReason: 'expiry',
    };
    const rotatingBar = {
      id: 'buff:abyss-poxian',
      effectId: 'abyss:17002101',
      elementId: 17002101,
      targetKind: 'hero',
      targetId: 'actor-104001',
      providerKey: 'abyss:35120',
      category: 'env',
      sourceKind: 'abyss',
      sourceKindLabel: '深渊环境',
      label: '破限',
      effectSummary: '超限强度 +75',
      hasDirectAttributeModifiers: true,
      startMs: 1200,
      endMs: 16200,
      durationMs: 15000,
      stacks: 2,
      maxStacks: 2,
      endReason: 'expiry',
    };
    const report = {
      actions: [{ id: 'dodge-a-1', actorId: 'actor-104001', skillId: 10400115, startMs: 200, endMs: 1000, durationMs: 800 }],
      mainSkillLifecycles: [{ actionId: 'dodge-a-1', actorId: 'actor-104001', skillId: 10400115, controlId: 10400115, formIndex: 0, startedAtMs: 200, stoppedAtMs: 1000 }],
      targetEnemyPreset: {
        name: '森彩灵蝶',
        abyss: {
          name: '恒溯圜影Ⅶ',
          roomId: 34950,
          environment: { id: 1020007, name: '援护' },
        },
      },
      timelineOverlays: {
        buffBars: [supportBar, rotatingBar],
        enemyDebuffs: [],
        cooldownBars: [],
        markTracks: [],
      },
      snapshots: [],
      deltas: [],
      damageAttribution: { total: 0, hits: [], byAction: [], byProvider: [] },
    };

    const band = mount(CnTimelineBuffBand, {
      props: {
        bars: [supportBar, rotatingBar],
        durationMs: 30000,
        actors,
        report,
        showInternal: false,
      },
    });
    const detail = mount(CnSelectionDamageDetail, {
      props: {
        report,
        actors,
        actions,
        focusItem: { kind: 'action', id: 'dodge-a-1' },
        selectedActionId: 'dodge-a-1',
      },
    });
    try {
      // BuffBand renders clean Chinese tooltips without raw room/element IDs
      const bars = band.findAll('[data-testid="cn-timeline-buff-bar"]');
      expect(bars).toHaveLength(2);
      const supportTip = bars[0].attributes('data-cn-tooltip');
      expect(supportTip).toContain('援护');
      expect(supportTip).toContain('20s 周期');
      expect(supportTip).toContain('无来袭攻击');
      expect(supportTip).not.toMatch(/34950|17001323|abyss:/);

      // Action detail for 204#10400115 displays 闪A
      const dodgeDetailText = detail.get('[data-testid="cn-detail-action"]').text();
      expect(dodgeDetailText).toContain('闪A');

      // Permanent 援护 buff detail shows 20s 周期 & no-incoming-attack note without raw IDs
      await detail.setProps({ focusItem: { kind: 'buff', id: 'buff:abyss-support' }, selectedActionId: '' });
      await nextTick();
      const supportDetailText = detail.get('[data-testid="cn-detail-buff"]').text();
      expect(supportDetailText).toContain('援护');
      expect(supportDetailText).toContain('20s 周期');
      expect(supportDetailText).toContain('无来袭攻击');
      expect(supportDetailText).not.toMatch(/34950|17001323|abyss:/);

      // Rotating 破限 buff detail shows clean Chinese room+buff provider & description
      await detail.setProps({
        report: {
          ...report,
          targetEnemyPreset: {
            name: '柯瑞夏',
            abyss: {
              name: '汐变圜影Ⅰ',
              roomId: 35120,
              environment: { id: 17002100, name: '破限', description: '触发风、光或火属性超限时，自身超限强度提高75，至多5层，持续15秒，并回复5点星决蓄能。' },
            },
          },
        },
        focusItem: { kind: 'buff', id: 'buff:abyss-poxian' },
      });
      await nextTick();
      const poxianText = detail.get('[data-testid="cn-detail-buff"]').text();
      expect(poxianText).toContain('汐变圜影Ⅰ · 破限');
      expect(poxianText).toContain('触发风、光或火属性超限时');
      expect(poxianText).not.toMatch(/35120|17002101|abyss:/);
    } finally {
      band.unmount();
      detail.unmount();
    }
  });
});
