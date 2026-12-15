// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import CnDamageCompositionChart from '../../features/workbench/CnDamageCompositionChart.vue';

enableAutoUnmount(afterEach);

function buildCompositionReport() {
  return {
    schemaVersion: 1,
    kind: 'cn-headless-result-report',
    identity: { build: '3217420', dataBuild: '3217420', mechanicsBuild: '3217420' },
    observationEndMs: 12000,
    playerSwitchState: {
      roster: [
        { actorId: 'actor-101010', characterId: 101010, name: '涂山小玉', displayName: '涂山小玉' },
        { actorId: 'actor-112002', characterId: 112002, name: '艾妮丝', displayName: '艾妮丝' },
      ],
    },
    nativePets: {
      instances: [
        { instanceId: 'pet:actor-101010:500001', ownerActorId: 'actor-101010', petId: 500001, name: '迅狼' },
      ],
      receipts: [],
      stops: [],
    },
    actions: [
      { id: 'act-1', actorId: 'actor-101010', skillId: 10101012, startMs: 0, endMs: 1200 },
      { id: 'act-2', actorId: 'actor-112002', skillId: 11200212, startMs: 1500, endMs: 2600 },
    ],
    snapshots: [
      // Xiaoyu direct wind (101010130)
      {
        hitKey: 'h-wind-direct',
        trackKey: 'enemyHpDamage',
        timeMs: 300,
        actionId: 'act-1',
        actorId: 'actor-101010',
        skillId: 10101012,
        targetId: 'boss-1',
        sourceIdentity: { elementId: 101010130, damageMode: 'direct', elementKey: 'wind' },
        before: { enemyHp: { currentValue: 200000, maxValue: 200000 } },
        after: { enemyHp: { currentValue: 130000, maxValue: 200000 } },
      },
      // Xiaoyu's kibo direct fire (owner actor-101010)
      {
        hitKey: 'h-kibo-fire',
        trackKey: 'enemyHpDamage',
        timeMs: 600,
        actionId: null,
        actorId: 'actor-101010',
        skillId: 50000101,
        targetId: 'boss-1',
        sourceIdentity: { nativePetInstanceId: 'pet:actor-101010:500001', damageMode: 'direct', elementKey: 'fire' },
        before: { enemyHp: { currentValue: 130000, maxValue: 200000 } },
        after: { enemyHp: { currentValue: 123000, maxValue: 200000 } },
      },
      // Xiaoyu wind overdrive (796)
      {
        hitKey: 'h-wind-od',
        trackKey: 'enemyHpDamage',
        timeMs: 900,
        actionId: 'act-1',
        actorId: 'actor-101010',
        skillId: 796,
        targetId: 'boss-1',
        sourceIdentity: { damageMode: 'overdrive', elementKey: 'wind' },
        before: { enemyHp: { currentValue: 123000, maxValue: 200000 } },
        after: { enemyHp: { currentValue: 83000, maxValue: 200000 } },
      },
      // Anis light real damage (996)
      {
        hitKey: 'h-light-real',
        trackKey: 'enemyHpDamage',
        timeMs: 1800,
        actionId: 'act-2',
        actorId: 'actor-112002',
        skillId: 996,
        targetId: 'boss-1',
        sourceIdentity: { damageMode: 'real', elementKey: 'light' },
        before: { enemyHp: { currentValue: 83000, maxValue: 200000 } },
        after: { enemyHp: { currentValue: 82500, maxValue: 200000 } },
      },
      // Anis water direct
      {
        hitKey: 'h-water-direct',
        trackKey: 'enemyHpDamage',
        timeMs: 2000,
        actionId: 'act-2',
        actorId: 'actor-112002',
        skillId: 11200212,
        targetId: 'boss-1',
        sourceIdentity: { damageMode: 'direct', elementKey: 'water' },
        before: { enemyHp: { currentValue: 82500, maxValue: 200000 } },
        after: { enemyHp: { currentValue: 74500, maxValue: 200000 } },
      },
      // Anis tiny thunder direct (<0.1% of team total)
      {
        hitKey: 'h-thunder-tiny',
        trackKey: 'enemyHpDamage',
        timeMs: 2200,
        actionId: 'act-2',
        actorId: 'actor-112002',
        skillId: 11200212,
        targetId: 'boss-1',
        sourceIdentity: { damageMode: 'direct', elementKey: 'thunder' },
        before: { enemyHp: { currentValue: 74500, maxValue: 200000 } },
        after: { enemyHp: { currentValue: 74450, maxValue: 200000 } },
      },
    ],
    deltas: [
      { hitKey: 'h-wind-direct', trackKey: 'enemyHpDamage', timeMs: 300, actionId: 'act-1', actorId: 'actor-101010', targetId: 'boss-1', delta: 70000 },
      { hitKey: 'h-kibo-fire', trackKey: 'enemyHpDamage', timeMs: 600, actionId: null, actorId: 'actor-101010', targetId: 'boss-1', delta: 7000 },
      { hitKey: 'h-wind-od', trackKey: 'enemyHpDamage', timeMs: 900, actionId: 'act-1', actorId: 'actor-101010', targetId: 'boss-1', delta: 40000 },
      { hitKey: 'h-light-real', trackKey: 'enemyHpDamage', timeMs: 1800, actionId: 'act-2', actorId: 'actor-112002', targetId: 'boss-1', delta: 500 },
      { hitKey: 'h-water-direct', trackKey: 'enemyHpDamage', timeMs: 2000, actionId: 'act-2', actorId: 'actor-112002', targetId: 'boss-1', delta: 8000 },
      { hitKey: 'h-thunder-tiny', trackKey: 'enemyHpDamage', timeMs: 2200, actionId: 'act-2', actorId: 'actor-112002', targetId: 'boss-1', delta: 50 },
    ],
  };
}

describe('CnDamageCompositionChart', () => {
  it('renders conserved mode & element charts from projectCnDamageComposition, toggles team/actor chips, collapses >4 elements in sidebar, and formats <0.1%', async () => {
    const report = buildCompositionReport();
    // Team total = 70000 + 7000 + 40000 + 500 + 8000 + 50 = 125,550
    const wrapper = mount(CnDamageCompositionChart, {
      props: {
        report,
        reportRevision: 'rev-comp-1',
        theme: 'light',
        variant: 'sidebar',
      },
    });

    expect(wrapper.get('[data-testid="cn-comp-total"]').text()).toContain('125,550');
    expect(wrapper.findAll('select')).toHaveLength(0);
    expect(wrapper.findAll('[title]')).toHaveLength(0);

    // Damage mode rows conserve total: direct(85050) + overdrive(40000) + real(500) = 125550
    const modeRows = wrapper.findAll('[data-testid="cn-comp-mode-row"]');
    expect(modeRows.map(r => r.attributes('data-mode-key'))).toEqual(['direct', 'overdrive', 'real']);
    const modeSum = modeRows.reduce((sum, r) => sum + Number(r.get('.comp-row-dmg').text().replace(/,/g, '')), 0);
    expect(modeSum).toBe(125550);

    // Sidebar caps visible element legend rows at 4 while bar renders all 5 positive segments
    expect(wrapper.findAll('[data-testid="cn-comp-element-seg"]')).toHaveLength(5);
    expect(wrapper.findAll('[data-testid="cn-comp-element-row"]')).toHaveLength(4);
    const expandBtn = wrapper.get('[data-testid="cn-comp-element-expand"]');
    expect(expandBtn.text()).toContain('展开全部 5 项');

    await expandBtn.trigger('click');
    await nextTick();
    const expandedEls = wrapper.findAll('[data-testid="cn-comp-element-row"]');
    expect(expandedEls).toHaveLength(5);
    const thunderRow = expandedEls.find(r => r.attributes('data-element-key') === 'thunder');
    expect(thunderRow.get('.comp-row-share').text()).toBe('<0.1%');
    const elSum = expandedEls.reduce((sum, r) => sum + Number(r.get('.comp-row-dmg').text().replace(/,/g, '')), 0);
    expect(elSum).toBe(125550);

    // Switch to actor-101010 (owns 70000 + 7000 kibo + 40000 = 117,000)
    const chips = wrapper.findAll('[data-testid="cn-comp-actor-chip"]');
    expect(chips[0].attributes('aria-pressed')).toBe('true');
    const xiaoyuChip = chips.find(c => c.attributes('data-actor-id') === 'actor-101010');
    expect(xiaoyuChip).toBeTruthy();
    await xiaoyuChip.trigger('click');
    await nextTick();

    expect(xiaoyuChip.attributes('aria-pressed')).toBe('true');
    expect(chips[0].attributes('aria-pressed')).toBe('false');
    expect(wrapper.get('[data-testid="cn-comp-total"]').text()).toContain('117,000');
    expect(wrapper.findAll('[data-testid="cn-comp-element-row"]').map(r => r.attributes('data-element-key'))).toEqual(['wind', 'fire']);
  });

  it('lists all elements unconditionally in report variant, handles empty/zero states, and preserves chart with status pill during recalc', async () => {
    const report = buildCompositionReport();
    const reportWrap = mount(CnDamageCompositionChart, {
      props: {
        report,
        reportRevision: 'rev-comp-report',
        theme: 'dark',
        variant: 'report',
        updating: true,
      },
    });
    expect(reportWrap.find('[data-testid="cn-comp-element-expand"]').exists()).toBe(false);
    expect(reportWrap.findAll('[data-testid="cn-comp-element-row"]')).toHaveLength(5);
    expect(reportWrap.get('[data-testid="cn-comp-status"]').text()).toBe('更新中…');

    // Zero damage state
    const zeroWrap = mount(CnDamageCompositionChart, {
      props: {
        report: { ...report, snapshots: [], deltas: [] },
        reportRevision: 'rev-zero',
        variant: 'sidebar',
      },
    });
    expect(zeroWrap.get('[data-testid="cn-comp-empty"]').text()).toBe('暂无实扣伤害');

    // Missing report state
    const missingWrap = mount(CnDamageCompositionChart, {
      props: {
        report: null,
        reportRevision: 'rev-none',
        variant: 'sidebar',
      },
    });
    expect(missingWrap.get('[data-testid="cn-comp-empty"]').text()).toBe('暂无明细');
  });
});
