import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import CnHitDamageLedger from '../../features/workbench/CnHitDamageLedger.vue';
import CnMultiplierTrace from '../../features/workbench/CnMultiplierTrace.vue';
import {
  getCnHitIndex,
  projectHitOrigins,
} from '../../simulation/projection/cnHitProvenanceProjection';

function createBaseReport(overrides = {}) {
  return {
    schemaVersion: 1,
    kind: 'cn-headless-result-report',
    identity: { build: '3217420', dataBuild: '3217420', mechanicsBuild: '3217420' },
    observationEndMs: 12000,
    criticalConfiguration: { critMode: 'expected', mode: 2, seed: 12345 },
    playerSwitchState: {
      roster: [
        { actorId: 'actor-101010', characterId: 101010, name: '涂山小玉', displayName: '涂山小玉' },
        { actorId: 'actor-109002', characterId: 109002, name: '夏儿', displayName: '夏儿' },
      ],
    },
    planningAdapter: {
      actionPresentations: {
        10101012: { standardName: '星鸣技', flavorName: '风华引', formIndex: 0 },
        996: { standardName: '真实伤害', flavorName: '真伤触发' },
        796: { standardName: '风属性超限', flavorName: '风超限' },
      },
    },
    actions: [
      { id: 'act-e', actorId: 'actor-101010', skillId: 10101012, startMs: 0, endMs: 1480, durationMs: 1480 },
    ],
    snapshots: [
      {
        hitKey: 'hit-exp-1',
        trackKey: 'enemyHpDamage',
        timeMs: 600,
        frame: 36,
        runtimeSequenceIndex: 11,
        actionId: 'act-e',
        actorId: 'actor-101010',
        skillId: 10101012,
        targetId: 'boss-1',
        targetName: '固定木桩',
        damageType: 2,
        damageElement: 2,
        before: { enemyHp: { currentValue: 100000, maxValue: 100000 } },
        after: { enemyHp: { currentValue: 98462.5, maxValue: 100000 } },
        calculationTrace: [
          {
            name: 'native-base-formula',
            before: 0,
            after: 1000,
            multiplier: 1,
            stepContext: { stat: '攻击力', baseValue: 2000, fullValue: 2000 },
          },
          {
            name: 'general',
            before: 1000,
            after: 1500,
            multiplier: 1.5,
            bucketInputs: [
              {
                label: '自身风伤加成',
                attributeId: 201,
                bucket: 'dynamicPercent',
                side: 'attacker',
                providerKey: 'hero:101010',
                effectId: 'eff-self-1',
                value: 3000,
              },
              {
                label: '星辉增伤',
                attributeId: 201,
                bucket: 'dynamicPercent',
                side: 'attacker',
                providerKey: 'hero:109002',
                effectId: 'eff-ext-1',
                value: 2000,
              },
            ],
          },
          {
            name: 'ordinary-critical',
            before: 1500,
            after: 1537.5,
            multiplier: 1.025,
            stepContext: {
              criticalPolicy: 'expected-critical-reference',
              effectiveCriticalChance: 0.05,
              effectiveCriticalDamage: 1.5,
            },
          },
          {
            name: 'source-ordinary-critical',
            policy: 'expected-critical-reference',
            expectedMultiplier: 1.025,
            criticalChance: 0.05,
            effectiveCriticalDamage: 1.5,
          },
        ],
      },
    ],
    deltas: [
      {
        hitKey: 'hit-exp-1',
        trackKey: 'enemyHpDamage',
        timeMs: 600,
        actionId: 'act-e',
        actorId: 'actor-101010',
        skillId: 10101012,
        targetId: 'boss-1',
        delta: 1537.5,
      },
    ],
    damageAttribution: {
      total: 1537.5,
      hits: [
        {
          hitKey: 'hit-exp-1',
          actionId: 'act-e',
          final: 1537.5,
          selfKey: 'hero:101010',
          self: 1300,
          ext: [{ key: 'hero:109002', value: 237.5 }],
        },
      ],
    },
    ...overrides,
  };
}

describe('CnHitDamageLedger & CnMultiplierTrace convergence', () => {
  it('renders expected-crit ledger without 未暴击, shows both compare slots as —, keeps self modifiers, and emits exact modifier nodeId on graph jump', async () => {
    const report = createBaseReport();
    const rev = 'rev-exp-1';
    const selection = {
      reportRevision: rev,
      trackKey: 'enemyHpDamage',
      snapshotIndex: 0,
      hitKey: 'hit-exp-1',
      targetId: 'boss-1',
    };

    const wrapper = mount(CnHitDamageLedger, {
      props: {
        report,
        reportRevision: rev,
        selection,
        theme: 'light',
        origin: 'panel',
      },
    });

    expect(wrapper.attributes('data-ledger-status')).toBe('ok');
    expect(wrapper.get('[data-testid="cn-ledger-applied"]').text()).toContain('1,537');
    const compare = wrapper.get('[data-testid="cn-ledger-crit-compare"]');
    expect(compare.text()).toContain('本报告只记录本次口径');
    expect(compare.text()).toContain('×1.025');
    expect(compare.text()).not.toContain('未暴击');
    const compareValues = compare.findAll('.crit-compare-cell strong').map(el => el.text());
    expect(compareValues).toEqual(['—', '—']);

    // Expand step to inspect BOTH self and external bucketInputs
    const stepToggles = wrapper.findAll('[data-testid="cn-ledger-step-row"] > button');
    expect(stepToggles.length).toBeGreaterThanOrEqual(1);
    await stepToggles[0].trigger('click');
    const text = wrapper.text();
    expect(text).toContain('自身风伤加成');
    expect(text).toContain('星辉增伤');

    // Verify modifier jump button emits exact modifier nodeId present in projectHitOrigins
    const idx = getCnHitIndex(report, rev);
    const graph = projectHitOrigins(idx, selection, 'all', 128);
    const modNodeIds = new Set(graph.nodes.filter(n => n.kind === 'modifier').map(n => n.id));
    expect(modNodeIds.size).toBeGreaterThan(0);

    const modJumpBtns = wrapper.findAll('[data-testid="cn-ledger-modifier-graph-btn"]');
    expect(modJumpBtns.length).toBeGreaterThanOrEqual(2);
    await modJumpBtns[0].trigger('click');
    const emitted = wrapper.emitted('open-graph')?.[0]?.[0];
    expect(emitted).toBeTruthy();
    expect(emitted.nodeId).toBeTruthy();
    expect(modNodeIds.has(emitted.nodeId)).toBe(true);

    // Zero native [title] and zero <select>
    expect(wrapper.findAll('[title]')).toHaveLength(0);
    expect(wrapper.findAll('select')).toHaveLength(0);
  });

  it('renders overdrive (796) without ordinary-critical and true damage (996) without native-base-formula gate', () => {
    const report = createBaseReport({
      snapshots: [
        {
          hitKey: 'hit-overdrive-796',
          trackKey: 'enemyHpDamage',
          timeMs: 1200,
          actionId: 'act-e',
          actorId: 'actor-101010',
          skillId: 796,
          targetId: 'boss-1',
          targetName: '固定木桩',
          before: { enemyHp: { currentValue: 90000, maxValue: 100000 } },
          after: { enemyHp: { currentValue: 87600, maxValue: 100000 } },
          calculationTrace: [
            { name: 'base-minimum', before: 0, after: 2000, multiplier: 1 },
            { name: 'mastery', before: 2000, after: 2400, multiplier: 1.2 },
          ],
        },
        {
          hitKey: 'hit-true-996',
          trackKey: 'enemyHpDamage',
          timeMs: 1400,
          actionId: 'act-e',
          actorId: 'actor-101010',
          skillId: 996,
          targetId: 'boss-1',
          targetName: '固定木桩',
          before: { enemyHp: { currentValue: 87600, maxValue: 100000 } },
          after: { enemyHp: { currentValue: 86600, maxValue: 100000 } },
          calculationTrace: [
            { name: 'base-minimum', before: 0, after: 1000, multiplier: 1 },
          ],
        },
      ],
      deltas: [
        { hitKey: 'hit-overdrive-796', trackKey: 'enemyHpDamage', timeMs: 1200, actionId: 'act-e', targetId: 'boss-1', delta: 2400 },
        { hitKey: 'hit-true-996', trackKey: 'enemyHpDamage', timeMs: 1400, actionId: 'act-e', targetId: 'boss-1', delta: 1000 },
      ],
      damageAttribution: {
        total: 3400,
        hits: [
          { hitKey: 'hit-overdrive-796', actionId: 'act-e', final: 2400, selfKey: 'hero:101010', self: 2400, ext: [] },
          { hitKey: 'hit-true-996', actionId: 'act-e', final: 1000, selfKey: 'hero:101010', self: 1000, ext: [] },
        ],
      },
    });

    const odWrap = mount(CnHitDamageLedger, {
      props: {
        report,
        reportRevision: 'rev-special',
        selection: { reportRevision: 'rev-special', trackKey: 'enemyHpDamage', snapshotIndex: 0, hitKey: 'hit-overdrive-796', targetId: 'boss-1' },
      },
    });
    expect(odWrap.attributes('data-ledger-status')).toBe('ok');
    expect(odWrap.get('[data-testid="cn-ledger-applied"]').text()).toContain('2,400');
    expect(odWrap.find('[data-testid="cn-ledger-crit-compare"]').exists()).toBe(false);
    expect(odWrap.text()).toContain('超限强度');

    const trueWrap = mount(CnHitDamageLedger, {
      props: {
        report,
        reportRevision: 'rev-special',
        selection: { reportRevision: 'rev-special', trackKey: 'enemyHpDamage', snapshotIndex: 1, hitKey: 'hit-true-996', targetId: 'boss-1' },
      },
    });
    expect(trueWrap.attributes('data-ledger-status')).toBe('ok');
    expect(trueWrap.get('[data-testid="cn-ledger-applied"]').text()).toContain('1,000');

    // CnMultiplierTrace thin adapter must NOT gate on native-base-formula
    const traceWrap = mount(CnMultiplierTrace, {
      props: {
        hit: report.snapshots[1],
        attributionHit: report.damageAttribution.hits[1],
        report,
      },
    });
    expect(traceWrap.text()).toContain('1,000');
    expect(traceWrap.text()).not.toContain('未携带乘区拆解');
  });

  it('displays fixed-seed crit details, shield/first-lethal/post-kill settlement, mismatch alert, ambiguous candidates, and stale fallback', async () => {
    const report = createBaseReport({
      criticalConfiguration: { critMode: 'seed', mode: 1, seed: 9527 },
      fixedBossMetrics: {
        singleBarKill: {
          status: 'killed',
          firstLethal: { snapshotIndex: 0, hitKey: 'hit-seed-lethal', timeMs: 800, targetId: 'boss-1' },
        },
      },
      enemyShields: {
        history: [
          {
            hitKey: 'hit-seed-lethal',
            targetId: 'boss-1',
            requestedDamage: 800,
            remainingDamage: 500,
            before: 300,
            after: 0,
          },
        ],
      },
      snapshots: [
        {
          hitKey: 'hit-seed-lethal',
          trackKey: 'enemyHpDamage',
          timeMs: 800,
          actionId: 'act-e',
          actorId: 'actor-101010',
          skillId: 10101012,
          targetId: 'boss-1',
          targetName: '固定木桩',
          critical: true,
          before: { enemyHp: { currentValue: 500, maxValue: 100000 } },
          after: { enemyHp: { currentValue: 0, maxValue: 100000 } },
          calculationBreakdown: {
            ordinaryCriticalDecision: {
              policy: 'native-random-sample',
              critical: true,
              seed: 9527,
              randomRaw: 1200,
              chanceRaw: 5000,
              criticalChance: 0.5,
              effectiveCriticalDamage: 1.5,
            },
          },
          calculationTrace: [
            { name: 'native-base-formula', before: 0, after: 1000, multiplier: 1 },
            {
              name: 'ordinary-critical',
              before: 1000,
              after: 1500,
              multiplier: 1.5,
              stepContext: { critical: true, criticalPolicy: 'native-random-sample' },
            },
          ],
        },
        {
          hitKey: 'hit-post-kill',
          trackKey: 'enemyHpDamage',
          timeMs: 1200,
          actionId: 'act-e',
          actorId: 'actor-101010',
          skillId: 10101012,
          targetId: 'boss-1',
          targetName: '固定木桩',
          before: { enemyHp: { currentValue: 0, maxValue: 100000 } },
          after: { enemyHp: { currentValue: 0, maxValue: 100000 } },
          calculationTrace: [{ name: 'native-base-formula', before: 0, after: 800, multiplier: 1 }],
        },
      ],
      deltas: [
        { hitKey: 'hit-seed-lethal', trackKey: 'enemyHpDamage', timeMs: 800, actionId: 'act-e', targetId: 'boss-1', delta: 500 },
        { hitKey: 'hit-post-kill', trackKey: 'enemyHpDamage', timeMs: 1200, actionId: 'act-e', targetId: 'boss-1', delta: 0 },
      ],
      damageAttribution: {
        total: 500,
        hits: [
          { hitKey: 'hit-seed-lethal', actionId: 'act-e', final: 666, selfKey: 'hero:101010', self: 666, ext: [] },
          { hitKey: 'hit-post-kill', actionId: 'act-e', final: 0, selfKey: 'hero:101010', self: 0, ext: [] },
        ],
      },
    });

    const lethalWrap = mount(CnHitDamageLedger, {
      props: {
        report,
        reportRevision: 'rev-seed',
        selection: { reportRevision: 'rev-seed', trackKey: 'enemyHpDamage', snapshotIndex: 0, hitKey: 'hit-seed-lethal', targetId: 'boss-1' },
        theme: 'dark',
      },
    });
    expect(lethalWrap.get('[data-testid="cn-ledger-seed-note"]').text()).toContain('9527');
    expect(lethalWrap.get('[data-testid="cn-ledger-mismatch"]').exists()).toBe(true);
    expect(lethalWrap.get('[data-testid="cn-ledger-settlement"]').text()).toContain('300');

    // Stale revision returns honest stale message
    const staleWrap = mount(CnHitDamageLedger, {
      props: {
        report,
        reportRevision: 'rev-new',
        selection: { reportRevision: 'rev-old', trackKey: 'enemyHpDamage', snapshotIndex: 0, hitKey: 'hit-seed-lethal', targetId: 'boss-1' },
      },
    });
    expect(staleWrap.attributes('data-ledger-status')).toBe('stale');
    expect(staleWrap.get('[data-testid="cn-ledger-empty"]').text()).toContain('不属于当前报告版本');

    // Ambiguous selection (duplicate hitKey without snapshotIndex) shows candidate chooser
    const dupReport = createBaseReport({
      snapshots: [
        { ...report.snapshots[0], hitKey: 'dup-key', targetId: 'boss-1' },
        { ...report.snapshots[0], hitKey: 'dup-key', targetId: 'boss-2', timeMs: 820 },
      ],
    });
    const ambWrap = mount(CnHitDamageLedger, {
      props: {
        report: dupReport,
        reportRevision: 'rev-dup',
        selection: { reportRevision: 'rev-dup', trackKey: 'enemyHpDamage', hitKey: 'dup-key' },
      },
    });
    expect(ambWrap.attributes('data-ledger-status')).toBe('ambiguous');
    const ambOpts = ambWrap.findAll('[data-testid="cn-ledger-ambiguous-option"]');
    expect(ambOpts).toHaveLength(2);
    await ambOpts[1].trigger('click');
    expect(ambWrap.emitted('select-hit')?.[0]?.[0]?.snapshotIndex).toBe(1);
  });

  it('R2 Nit A: strips 被动 from ledger skill display and omits placeholder shield row when shieldBefore/After are absent', () => {
    const report = createBaseReport({
      enemyShields: {
        history: [
          {
            hitKey: 'hit-clean-1',
            targetId: 'boss-1',
            requestedDamage: 1200,
            remainingDamage: 1200,
            before: null,
            after: null,
          },
        ],
      },
      snapshots: [
        {
          hitKey: 'hit-clean-1',
          trackKey: 'enemyHpDamage',
          timeMs: 900,
          actionId: 'act-e',
          actorId: 'actor-101010',
          skillId: 10101012,
          skillName: '星鸣技 · 被动',
          targetId: 'boss-1',
          targetName: '固定木桩',
          before: { enemyHp: { currentValue: 100000, maxValue: 100000 } },
          after: { enemyHp: { currentValue: 98800, maxValue: 100000 } },
          calculationTrace: [
            { name: 'native-base-formula', before: 0, after: 1200, multiplier: 1 },
          ],
        },
      ],
      deltas: [
        { hitKey: 'hit-clean-1', trackKey: 'enemyHpDamage', timeMs: 900, actionId: 'act-e', targetId: 'boss-1', delta: 1200 },
      ],
      damageAttribution: {
        total: 1200,
        hits: [
          { hitKey: 'hit-clean-1', actionId: 'act-e', final: 1200, selfKey: 'hero:101010', self: 1200, ext: [] },
        ],
      },
    });

    const wrap = mount(CnHitDamageLedger, {
      props: {
        report,
        reportRevision: 'rev-nit-a',
        selection: { reportRevision: 'rev-nit-a', trackKey: 'enemyHpDamage', snapshotIndex: 0, hitKey: 'hit-clean-1', targetId: 'boss-1' },
      },
    });
    expect(wrap.attributes('data-ledger-status')).toBe('ok');
    expect(wrap.get('[data-testid="cn-ledger-context"]').text()).not.toContain('被动');
    expect(wrap.get('[data-testid="cn-ledger-settlement"]').text()).not.toContain('护盾 — → —');
  });

  it('promotes dual mode + element semantic badges above context, removes 分支属性 row, shows 101010130 as 直伤+风, 796 as 超限+风, 996 as 真伤+光, and handles missing evidence cleanly', () => {
    const report = createBaseReport({
      effects: {
        commonMarkHits: [
          { hitKey: 'hit-od-796', element: 'wind', kind: 'consumed', damageMode: 'overdrive', timeMs: 800 },
          { hitKey: 'hit-real-996', element: 'light', kind: 'light-real', timeMs: 900 },
        ],
      },
      snapshots: [
        // 1) Xiaoyu 101010130: direct + wind
        {
          hitKey: 'hit-101010130',
          trackKey: 'enemyHpDamage',
          timeMs: 500,
          actionId: 'act-e',
          actorId: 'actor-101010',
          skillId: 10101012,
          targetId: 'boss-1',
          targetName: '固定木桩',
          sourceIdentity: { elementId: 101010130, damageType: 2, elementType: 2 },
          before: { enemyHp: { currentValue: 100000, maxValue: 100000 } },
          after: { enemyHp: { currentValue: 96000, maxValue: 100000 } },
          calculationTrace: [{ name: 'native-base-formula', before: 0, after: 4000, multiplier: 1 }],
        },
        // 2) 796 wind overdrive
        {
          hitKey: 'hit-od-796',
          trackKey: 'enemyHpDamage',
          timeMs: 800,
          actionId: 'act-e',
          actorId: 'actor-101010',
          skillId: 796,
          targetId: 'boss-1',
          targetName: '固定木桩',
          before: { enemyHp: { currentValue: 96000, maxValue: 100000 } },
          after: { enemyHp: { currentValue: 91000, maxValue: 100000 } },
          calculationTrace: [{ name: 'mastery', before: 4000, after: 5000, multiplier: 1.25 }],
        },
        // 3) 996 light real damage
        {
          hitKey: 'hit-real-996',
          trackKey: 'enemyHpDamage',
          timeMs: 900,
          actionId: 'act-e',
          actorId: 'actor-101010',
          skillId: 996,
          targetId: 'boss-1',
          targetName: '固定木桩',
          before: { enemyHp: { currentValue: 91000, maxValue: 100000 } },
          after: { enemyHp: { currentValue: 90522, maxValue: 100000 } },
          calculationTrace: [{ name: 'base-minimum', before: 0, after: 478, multiplier: 1 }],
        },
        // 4) Unproven legacy record (no mode, no element; only leaf elementId)
        {
          hitKey: 'hit-unproven',
          trackKey: 'enemyHpDamage',
          timeMs: 1100,
          actionId: 'act-e',
          actorId: 'actor-101010',
          skillId: 10101012,
          targetId: 'boss-1',
          targetName: '固定木桩',
          sourceIdentity: { elementId: 999999999 },
          before: { enemyHp: { currentValue: 90522, maxValue: 100000 } },
          after: { enemyHp: { currentValue: 90000, maxValue: 100000 } },
        },
      ],
      deltas: [
        { hitKey: 'hit-101010130', trackKey: 'enemyHpDamage', timeMs: 500, actionId: 'act-e', targetId: 'boss-1', delta: 4000 },
        { hitKey: 'hit-od-796', trackKey: 'enemyHpDamage', timeMs: 800, actionId: 'act-e', targetId: 'boss-1', delta: 5000 },
        { hitKey: 'hit-real-996', trackKey: 'enemyHpDamage', timeMs: 900, actionId: 'act-e', targetId: 'boss-1', delta: 478 },
        { hitKey: 'hit-unproven', trackKey: 'enemyHpDamage', timeMs: 1100, actionId: 'act-e', targetId: 'boss-1', delta: 522 },
      ],
      damageAttribution: {
        total: 10000,
        hits: [
          { hitKey: 'hit-101010130', actionId: 'act-e', final: 4000, selfKey: 'hero:101010', self: 4000, ext: [] },
          { hitKey: 'hit-od-796', actionId: 'act-e', final: 5000, selfKey: 'hero:101010', self: 5000, ext: [] },
          { hitKey: 'hit-real-996', actionId: 'act-e', final: 478, selfKey: 'hero:101010', self: 478, ext: [] },
          { hitKey: 'hit-unproven', actionId: 'act-e', final: 522, selfKey: 'hero:101010', self: 522, ext: [] },
        ],
      },
    });

    const mountCase = (snapshotIndex, hitKey) => mount(CnHitDamageLedger, {
      props: {
        report,
        reportRevision: 'rev-hero-badges',
        selection: { reportRevision: 'rev-hero-badges', trackKey: 'enemyHpDamage', snapshotIndex, hitKey, targetId: 'boss-1' },
      },
    });

    // 101010130 -> 直伤 + 风, hero section precedes context, no 分支属性 row, leaf stays in evidence
    const wDirect = mountCase(0, 'hit-101010130');
    const heroEl = wDirect.get('[data-testid="cn-ledger-result"]').element;
    const ctxEl = wDirect.get('[data-testid="cn-ledger-context"]').element;
    expect(Boolean(heroEl.compareDocumentPosition(ctxEl) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(ctxEl.textContent).not.toContain('分支属性');
    expect(wDirect.get('[data-testid="cn-ledger-mode-badge"]').text()).toBe('直伤');
    expect(wDirect.get('[data-testid="cn-ledger-mode-badge"]').attributes('data-damage-mode')).toBe('direct');
    expect(wDirect.get('[data-testid="cn-ledger-element-badge"]').text()).toBe('风');
    expect(wDirect.get('[data-testid="cn-ledger-element-badge"]').attributes('data-element-key')).toBe('wind');
    expect(wDirect.get('[data-testid="cn-ledger-evidence"]').text()).toContain('101010130');

    // 796 -> 超限 + 风
    const wOd = mountCase(1, 'hit-od-796');
    expect(wOd.get('[data-testid="cn-ledger-mode-badge"]').text()).toBe('超限');
    expect(wOd.get('[data-testid="cn-ledger-mode-badge"]').attributes('data-damage-mode')).toBe('overdrive');
    expect(wOd.get('[data-testid="cn-ledger-element-badge"]').text()).toBe('风');
    expect(wOd.get('[data-testid="cn-ledger-element-badge"]').attributes('data-element-key')).toBe('wind');

    // 996 -> 真伤 + 光
    const wReal = mountCase(2, 'hit-real-996');
    expect(wReal.get('[data-testid="cn-ledger-mode-badge"]').text()).toBe('真伤');
    expect(wReal.get('[data-testid="cn-ledger-mode-badge"]').attributes('data-damage-mode')).toBe('real');
    expect(wReal.get('[data-testid="cn-ledger-element-badge"]').text()).toBe('光');
    expect(wReal.get('[data-testid="cn-ledger-element-badge"]').attributes('data-element-key')).toBe('light');

    // Unproven -> 未归类 + 未记录 (never guesses element from leaf ID)
    const wUnproven = mountCase(3, 'hit-unproven');
    expect(wUnproven.get('[data-testid="cn-ledger-mode-badge"]').text()).toBe('未归类');
    expect(wUnproven.get('[data-testid="cn-ledger-element-badge"]').text()).toBe('未记录');
  });

  it('distinguishes active vs neutral (×1.000) step factors, suppresses clipping ×, formats skill-multiplier units/states, and compiles dark SFC CSS cleanly', async () => {
    const buildDetail = skillMultiplierValue => ({
      status: 'ok',
      selection: {
        reportRevision: 'rev-factor-hierarchy',
        trackKey: 'enemyHpDamage',
        snapshotIndex: 0,
        hitKey: 'hit-factor-1',
        targetId: 'boss-1',
      },
      context: {
        timeMs: 600,
        snapshotIndex: 0,
        actionId: 'act-e',
        skillId: 10101012,
        damageMode: 'direct',
        damageModeLabel: '直伤',
        elementKey: 'wind',
        elementLabel: '风',
        skill: { name: '落花影', standardName: '星鸣技' },
        source: { actorId: 'actor-101010', name: '涂山小玉' },
        target: { id: 'boss-1', name: '固定木桩' },
      },
      result: {
        applied: { raw: 5200, unit: 'hp', availability: 'known' },
        critMode: 'expected',
        comparison: {
          critical: { raw: null, unit: 'hp', availability: 'missing' },
          nonCritical: { raw: null, unit: 'hp', availability: 'missing' },
        },
        crit: { expectedMultiplier: 1.36, criticalChance: 0.45, effectiveCriticalDamage: 1.8 },
      },
      baseRows: [
        {
          id: 'skill-multiplier',
          label: '技能倍率',
          value: skillMultiplierValue,
          children: [],
          inputs: [],
        },
        {
          id: 'base-minimum',
          label: '基础保底',
          value: { raw: 1000, unit: 'damage', availability: 'known' },
          children: [],
          inputs: [],
        },
      ],
      steps: [
        {
          id: 'step-world',
          stepKind: 'world',
          label: '世界修正',
          factor: { raw: 1, unit: 'factor', availability: 'known' },
          value: { raw: 3500, unit: 'damage', availability: 'known' },
          children: [],
          inputs: [],
        },
        {
          id: 'step-def',
          stepKind: 'unified-defense',
          label: '防御区',
          factor: { raw: 0.5, unit: 'factor', availability: 'known' },
          value: { raw: 1750, unit: 'damage', availability: 'known' },
          children: [],
          inputs: [],
        },
        {
          id: 'step-elem',
          stepKind: 'element',
          label: '属性增减',
          factor: { raw: 1.004, unit: 'factor', availability: 'known' },
          value: { raw: 1757, unit: 'damage', availability: 'known' },
          children: [],
          inputs: [],
        },
        {
          id: 'step-general',
          stepKind: 'general',
          label: '通用增减',
          factor: { raw: 1.0, unit: 'factor', availability: 'known' },
          value: { raw: 1757, unit: 'damage', availability: 'known' },
          children: [],
          inputs: [],
        },
        {
          id: 'step-crit',
          stepKind: 'ordinary-critical',
          label: '普通暴击',
          factor: { raw: 1.36, unit: 'factor', availability: 'known' },
          value: { raw: 2389.52, unit: 'damage', availability: 'known' },
          children: [],
          inputs: [],
        },
        {
          id: 'step-pressure',
          stepKind: 'hp-level-pressure',
          label: '等级压制',
          factor: { raw: 1.0000004, unit: 'factor', availability: 'known' },
          value: { raw: 2389.52, unit: 'damage', availability: 'known' },
          children: [],
          inputs: [],
        },
        {
          id: 'step-post-min',
          stepKind: 'post-minimum',
          label: '结算前保底',
          factor: { raw: null, unit: 'factor', availability: 'missing' },
          value: { raw: 2390, unit: 'damage', availability: 'known' },
          children: [],
          inputs: [],
        },
      ],
      settlement: [{ id: 'applied', label: '实际扣血', value: { raw: 5200, unit: 'hp', availability: 'known' } }],
      attribution: null,
      evidence: [],
      warnings: [],
    });

    // 1) basis-points skill-multiplier (2600 -> 26%) + active vs neutral factor classes + clipping no fake ×
    const wBps = mount(CnHitDamageLedger, {
      props: {
        detail: buildDetail({ raw: 2600, unit: 'basis-points', availability: 'known' }),
        theme: 'light',
      },
    });
    const skillRowBps = wBps.get('[data-base-row="skill-multiplier"] .ledger-row-value');
    expect(skillRowBps.text()).toBe('26%');
    expect(skillRowBps.attributes('data-availability')).toBe('known');
    expect(skillRowBps.attributes('data-cn-tooltip')).toBe('完整原值：2600');
    expect(wBps.find('[data-base-row="base-minimum"] .ledger-factor').exists()).toBe(false);

    const worldFactor = wBps.get('[data-step-kind="world"] .ledger-factor');
    expect(worldFactor.text()).toBe('×1.000');
    expect(worldFactor.classes()).toContain('is-neutral');
    expect(worldFactor.attributes('data-factor-neutral')).toBe('true');
    expect(worldFactor.attributes('data-cn-tooltip')).toBe('精确原值 1');

    const pressureFactor = wBps.get('[data-step-kind="hp-level-pressure"] .ledger-factor');
    expect(pressureFactor.text()).toBe('×1.000');
    expect(pressureFactor.classes()).toContain('is-neutral');

    const defFactor = wBps.get('[data-step-kind="unified-defense"] .ledger-factor');
    expect(defFactor.text()).toBe('×0.500');
    expect(defFactor.classes()).not.toContain('is-neutral');
    expect(defFactor.attributes('data-factor-neutral')).toBe('false');

    const elemFactor = wBps.get('[data-step-kind="element"] .ledger-factor');
    expect(elemFactor.text()).toBe('×1.004');
    expect(elemFactor.classes()).not.toContain('is-neutral');

    const critFactor = wBps.get('[data-step-kind="ordinary-critical"] .ledger-factor');
    expect(critFactor.text()).toBe('×1.360');
    expect(critFactor.classes()).not.toContain('is-neutral');
    expect(critFactor.attributes('data-cn-tooltip')).toBe('精确原值 1.36');

    const postMinStep = wBps.get('[data-step-kind="post-minimum"]');
    expect(postMinStep.find('.ledger-factor').exists()).toBe(false);
    expect(postMinStep.get('.ledger-cumulative').classes()).toContain('is-primary');
    wBps.unmount();

    // 2) ratio skill-multiplier (5 -> 500%) in dark theme
    const wRatio = mount(CnHitDamageLedger, {
      props: {
        detail: buildDetail({ raw: 5, unit: 'ratio', availability: 'known' }),
        theme: 'dark',
      },
    });
    const skillRowRatio = wRatio.get('[data-base-row="skill-multiplier"] .ledger-row-value');
    expect(skillRowRatio.text()).toBe('500%');
    expect(skillRowRatio.attributes('data-availability')).toBe('known');
    expect(skillRowRatio.attributes('data-cn-tooltip')).toBe('完整原值：5');
    wRatio.unmount();

    // 3) not-applicable -> 不适用 (distinct from — 未记录)
    const wNa = mount(CnHitDamageLedger, {
      props: {
        detail: buildDetail({ raw: null, unit: 'basis-points', availability: 'not-applicable' }),
      },
    });
    const skillRowNa = wNa.get('[data-base-row="skill-multiplier"] .ledger-row-value');
    expect(skillRowNa.text()).toBe('不适用');
    expect(skillRowNa.attributes('data-availability')).toBe('not-applicable');
    expect(skillRowNa.classes()).toContain('is-not-applicable');
    expect(skillRowNa.attributes('data-cn-tooltip')).toBeUndefined();
    wNa.unmount();

    // 4) missing -> — 未记录
    const wMissing = mount(CnHitDamageLedger, {
      props: {
        detail: buildDetail({ raw: null, unit: 'basis-points', availability: 'missing' }),
      },
    });
    const skillRowMissing = wMissing.get('[data-base-row="skill-multiplier"] .ledger-row-value');
    expect(skillRowMissing.text()).toBe('— 未记录');
    expect(skillRowMissing.attributes('data-availability')).toBe('missing');
    expect(skillRowMissing.classes()).toContain('is-missing');
    wMissing.unmount();

    // 5) SFC compiled scoped CSS has zero dark root selector leakage
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { parse, compileStyle } = await import('@vue/compiler-sfc');
    const rel = 'src/features/workbench/CnHitDamageLedger.vue';
    const source = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    expect(source).not.toContain('星赋');
    const { descriptor, errors } = parse(source, { filename: rel });
    expect(errors).toEqual([]);
    const bareDarkLeakRe = /(?:^|[},;\n])\s*\[data-theme=['"]dark['"]\]\s*(?:\[data-v-[^\]]+\])?\s*[{,]/;
    for (const [idx, style] of descriptor.styles.entries()) {
      const compiled = compileStyle({
        source: style.content,
        filename: rel,
        id: `data-v-ledger${idx}`,
        scoped: Boolean(style.scoped),
      });
      expect(compiled.errors).toEqual([]);
      if (style.scoped) {
        expect(bareDarkLeakRe.test(compiled.code)).toBe(false);
      }
    }
  });
});
