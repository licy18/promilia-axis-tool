// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { compileStyle, parse } from '@vue/compiler-sfc';
import {
  buildCnActionDiagnosticsMap,
  formatCnActionDiagnosticText,
  resolveCnCombatReportSyncState,
  resolveCnFullReportViewState,
} from '../../features/workbench/cnWorkbenchStateHelpers';
import { createCnPlanningWorkerClient } from '../../features/workbench/cnHeadlessWorkerClient';
import CnResultStrip from '../../features/workbench/CnResultStrip.vue';
import CnRightAnalysisPanel from '../../features/workbench/CnRightAnalysisPanel.vue';
import CnSelectionDamageDetail from '../../features/workbench/CnSelectionDamageDetail.vue';
import TimelineGridPreview from '../../features/workbench/TimelineGridPreview.vue';

function makeSampleEditOverlay(overrides = {}) {
  return {
    kind: 'cn-edit-overlay',
    policy: 'edit-partial-v1',
    complete: false,
    revision: 1,
    contextHash: 'ctx-partial-1',
    acceptedIds: ['act-e1'],
    rejectedIds: ['act-e2', 'act-r1'],
    uncertainIds: ['act-a1'],
    diagnostics: [
      {
        rootActionId: 'act-e2',
        actorId: 'actor-109002',
        timeMs: 15500,
        severity: 'rejected',
        code: 'cooldown-not-ready',
        title: '冷却尚未恢复',
        detail: '剩余 0.51s',
        available: null,
        required: null,
        remainingMs: 510,
        nextPermissionMs: null,
        relatedActionIds: ['act-e1'],
        sourceEvidence: null,
      },
      {
        rootActionId: 'act-r1',
        actorId: 'actor-109002',
        timeMs: 18000,
        severity: 'rejected',
        code: 'insufficient-sp',
        title: '星决能量不足',
        detail: '当前 0 / 需 100',
        available: 0,
        required: 100,
        remainingMs: null,
        nextPermissionMs: null,
        relatedActionIds: [],
        sourceEvidence: null,
      },
      {
        rootActionId: 'act-a1',
        actorId: 'actor-109002',
        timeMs: 19200,
        severity: 'uncertain',
        code: 'same-tick-uncertain',
        title: '同帧先后待核验',
        detail: '存在同刻交互冲突',
        available: null,
        required: null,
        remainingMs: null,
        nextPermissionMs: 19400,
        relatedActionIds: ['act-e1'],
        sourceEvidence: null,
      },
    ],
    observationEndMs: 30000,
    clockTrace: {
      source: 'estimated',
      scoringStartElapsedMs: 0,
      coverageEndElapsedMs: 30000,
      intervals: [
        { clock: 'campaign', startElapsedMs: 0, endElapsedMs: 1200 },
        { clock: 'paused', startElapsedMs: 1200, endElapsedMs: 2600, actionId: 'act-e1', skillId: 10900212 },
        { clock: 'campaign', startElapsedMs: 2600, endElapsedMs: 30000 },
      ],
    },
    timelineOverlays: {
      buffBars: [
        {
          id: 'buff:brave-partial',
          elementId: 109002157,
          targetKind: 'hero',
          targetId: 'actor-109002',
          sourceActorId: 'actor-109002',
          providerKey: 'hero:109002',
          actionId: 'act-e1',
          sourceSkillId: 10900212,
          label: '勇毅',
          effectSummary: '勇毅状态生效',
          category: 'self',
          isCoreBuff: true,
          coreBuffRole: 'core-buff',
          isInternalControl: false,
          startMs: 0,
          endMs: 12000,
          durationMs: 12000,
          stacks: 1,
          maxStacks: 1,
          endReason: 'expiry',
        },
      ],
      enemyDebuffs: [
        {
          id: 'debuff:partial-res',
          elementId: 50053701,
          targetKind: 'enemy',
          targetId: 'enemy-1',
          sourceActorId: 'actor-109002',
          providerKey: 'hero:109002',
          actionId: 'act-e1',
          label: '减抗状态',
          effectSummary: '敌方抗性降低',
          category: 'debuff',
          isInternalControl: false,
          startMs: 400,
          endMs: 10400,
          durationMs: 10000,
          stacks: 1,
          maxStacks: 1,
        },
      ],
      cooldownBars: [
        {
          id: 'cd:act-e1',
          actionId: 'act-e1',
          actorId: 'actor-109002',
          skillId: 10900212,
          label: '星鸣技 CD',
          startMs: 0,
          baseEndMs: 16010,
          readyMs: 16010,
          chargesBefore: 1,
          chargesAfter: 0,
          modifications: [],
        },
      ],
      markTracks: [
        {
          element: 'fire',
          elementId: 1,
          segments: [
            {
              id: 'mark:fire:0',
              element: 'fire',
              elementId: 1,
              actionId: 'act-e1',
              actorId: 'actor-109002',
              startMs: 400,
              endMs: 8400,
              stacks: 1,
            },
          ],
          events: [],
        },
      ],
    },
    resourceCurves: {
      durationMs: 30000,
      toughness: {
        max: 1000,
        points: [
          { timeMs: 0, value: 1000 },
          { timeMs: 1200, value: 780 },
          { timeMs: 30000, value: 780 },
        ],
        breakWindows: [],
      },
      sp: [
        {
          actorId: 'actor-109002',
          characterId: 109002,
          label: '夏儿',
          max: 100,
          points: [
            { timeMs: 0, value: 0 },
            { timeMs: 1200, value: 24 },
            { timeMs: 30000, value: 24 },
          ],
        },
      ],
    },
    damageCurve: { total: 4280, dps: 142.67, points: [{ timeMs: 0, total: 0 }, { timeMs: 1200, total: 4280 }] },
    stanceWindows: [],
    specialResources: [],
    actions: [
      { id: 'act-e1', actorId: 'actor-109002', skillId: 10900212, startMs: 0, endMs: 1800 },
    ],
    mainSkillLifecycles: [
      { actionId: 'act-e1', actorId: 'actor-109002', skillId: 10900212, controlId: 10900212, formIndex: 0, startedAtMs: 0, stoppedAtMs: 1800, termination: 'natural-end' },
    ],
    totals: { enemyHpDamage: 4280 },
    appliedTotals: { enemyHpDamage: 4280 },
    ...overrides,
  };
}

function makeStrictFullReport(overrides = {}) {
  return {
    kind: 'cn-headless-result-report',
    observationEndMs: 30000,
    identity: { sourceSnapshotId: 'cn-pc-3217420-planning' },
    effects: {},
    criticalConfiguration: { critMode: 'expected', seed: null },
    actions: [
      { id: 'act-e1', actorId: 'actor-109002', skillId: 10900212, startMs: 0, endMs: 1800 },
    ],
    mainSkillLifecycles: [
      { actionId: 'act-e1', actorId: 'actor-109002', skillId: 10900212, controlId: 10900212, formIndex: 0, startedAtMs: 0, stoppedAtMs: 1800, termination: 'natural-end' },
    ],
    clockTrace: {
      source: 'estimated',
      scoringStartElapsedMs: 0,
      coverageEndElapsedMs: 30000,
      intervals: [{ clock: 'campaign', startElapsedMs: 0, endElapsedMs: 30000 }],
    },
    timelineOverlays: {
      buffBars: [],
      enemyDebuffs: [],
      cooldownBars: [],
      markTracks: [],
    },
    resourceCurves: {
      durationMs: 30000,
      toughness: { max: 1000, points: [{ timeMs: 0, value: 1000 }, { timeMs: 30000, value: 850 }], breakWindows: [] },
      sp: [{ actorId: 'actor-109002', characterId: 109002, label: '夏儿', max: 100, points: [{ timeMs: 0, value: 100 }, { timeMs: 30000, value: 100 }] }],
    },
    metricsByBasis: {
      elapsed: { observationMs: 30000, pausedMs: 0, observedHpDamage: 9600, observedDps: 320, windows: [] },
    },
    damageCurve: { total: 9600, dps: 320, points: [{ timeMs: 0, total: 0 }, { timeMs: 1200, total: 9600 }] },
    damageAttribution: {
      total: 9600,
      critMode: 'expected',
      byProvider: [{ providerKey: 'hero:109002', label: '夏儿', total: 9600, outgoing: [] }],
      byAction: [{ actionId: 'act-e1', actorId: 'actor-109002', skillId: 10900212, total: 9600, hitCount: 1 }],
      hits: [{ actionId: 'act-e1', hitKey: 'hit-1', timeMs: 1200, damage: 9600, snapshotIndex: 0 }],
    },
    snapshots: [
      { trackKey: 'enemyHpDamage', hitKey: 'hit-1', actionId: 'act-e1', actorId: 'actor-109002', skillId: 10900212, timeMs: 1200, delta: 9600 },
    ],
    deltas: [
      { trackKey: 'enemyHpDamage', hitKey: 'hit-1', actionId: 'act-e1', actorId: 'actor-109002', timeMs: 1200, delta: 9600 },
    ],
    totals: { enemyHpDamage: 9600 },
    appliedTotals: { enemyHpDamage: 9600 },
    ...overrides,
  };
}

describe('P0-B: edit-partial-v1 worker client, state helpers & UI diagnostics', () => {
  it('cnHeadlessWorkerClient isolates policy cache keys and resolves partial results without polluting strict cache', async () => {
    const posted = [];
    const workers = [];
    class FakeWorker {
      constructor() {
        this.onmessage = null;
        this.onerror = null;
        this.terminated = false;
        workers.push(this);
      }
      postMessage(msg) {
        posted.push(msg);
        queueMicrotask(() => {
          if (msg.policy === 'edit-partial-v1' && posted.length === 1) {
            this.onmessage?.({
              data: {
                id: msg.id,
                requestKey: msg.requestKey,
                ok: true,
                partial: true,
                policy: 'edit-partial-v1',
                report: null,
                error: '冷却尚未恢复',
                editOverlay: makeSampleEditOverlay(),
                performance: { totalMs: 12 },
              },
            });
          } else {
            this.onmessage?.({
              data: {
                id: msg.id,
                requestKey: msg.requestKey,
                ok: true,
                partial: false,
                policy: msg.policy,
                report: makeStrictFullReport(),
                editOverlay: null,
                performance: { totalMs: 15 },
              },
            });
          }
        });
      }
      terminate() {
        this.terminated = true;
      }
    }

    const client = createCnPlanningWorkerClient({ createWorker: () => new FakeWorker() });
    try {
      const opts = { actions: [{ id: 'act-e1', startMs: 0 }] };
      const partialRes = await client.start(opts, 'test.json', { policy: 'edit-partial-v1', revision: 7 }).promise;
      expect(posted[0].policy).toBe('edit-partial-v1');
      expect(posted[0].revision).toBe(7);
      expect(partialRes).toMatchObject({
        kind: 'cn-edit-partial-result',
        partial: true,
        policy: 'edit-partial-v1',
        report: null,
        error: '冷却尚未恢复',
      });
      expect(partialRes.editOverlay?.kind).toBe('cn-edit-overlay');

      // Re-running with strict policy MUST NOT hit any partial cache
      const strictRes = await client.start(opts, 'test.json', { policy: 'strict' }).promise;
      expect(posted).toHaveLength(2);
      expect(posted[1].policy).toBe('strict');
      expect(strictRes.kind).toBe('cn-headless-result-report');

      // Re-running with edit-partial-v1 MUST NOT hit strict cache either (policy isolated in key)
      const partialRes2 = await client.start(opts, 'test.json', { policy: 'edit-partial-v1', revision: 8 }).promise;
      expect(posted).toHaveLength(3);
      expect(posted[2].policy).toBe('edit-partial-v1');
      expect(partialRes2.kind).toBe('cn-headless-result-report');
    } finally {
      client.dispose();
    }
  });

  it('resolveCnFullReportViewState & helpers separate partial overlay from strict report and hard errors', () => {
    const overlay = makeSampleEditOverlay();
    const strict = makeStrictFullReport();

    const partialState = resolveCnFullReportViewState({
      inputKey: 'k-partial',
      report: strict,
      reportKey: 'k-old',
      editOverlay: overlay,
      editOverlayKey: 'k-partial',
      actionCount: 3,
      critMode: 2,
    });
    expect(partialState.status).toBe('partial');
    expect(partialState.partial).toBe(true);
    expect(partialState.displayReport).toBeNull();
    expect(partialState.editOverlay).toBe(overlay);
    expect(partialState.diagnostics).toHaveLength(3);

    // True hard error overrides partial overlay and does not masquerade partial view
    const errState = resolveCnFullReportViewState({
      inputKey: 'k-partial',
      report: null,
      reportKey: '',
      editOverlay: overlay,
      editOverlayKey: 'k-partial',
      fullReportError: '核心资产缺失',
      actionCount: 3,
      critMode: 2,
    });
    expect(errState.status).toBe('error');
    expect(errState.partial).toBe(false);
    expect(errState.editOverlay).toBeNull();
    expect(errState.errorMessage).toBe('核心资产缺失');

    // Recovery back to strict full report clears partial state
    const readyState = resolveCnFullReportViewState({
      inputKey: 'k-ready',
      report: strict,
      reportKey: 'k-ready',
      editOverlay: null,
      editOverlayKey: '',
      actionCount: 1,
      critMode: 2,
    });
    expect(readyState.status).toBe('ready');
    expect(readyState.partial).toBe(false);
    expect(readyState.displayReport).toBe(strict);

    // Sync state warns open combat report dialog when workbench is partial
    const sync = resolveCnCombatReportSyncState({
      openReport: strict,
      reportRecomputed: true,
      openReportKey: 'k-old',
      inputKey: 'k-partial',
      partialOverlay: overlay,
      partialDiagnosticCount: 3,
    });
    expect(sync.status).toBe('error');
    expect(sync.message).toContain('3 项待修正动作');

    const map = buildCnActionDiagnosticsMap(overlay);
    expect(map.get('act-e2')?.code).toBe('cooldown-not-ready');
    expect(map.get('act-r1')?.code).toBe('insufficient-sp');
    expect(map.get('act-a1')?.severity).toBe('uncertain');
    expect(formatCnActionDiagnosticText(map.get('act-e2')).summary).toBe('冷却尚未恢复 · 剩余 0.51s');
    expect(formatCnActionDiagnosticText(map.get('act-r1')).summary).toBe('星决能量不足 · 当前 0 / 需 100');
    const sanitizedAmber = formatCnActionDiagnosticText({
      severity: 'uncertain',
      code: 'same-tick-uncertain',
      title: '输入顺序待确认',
      detail: '3360ms 的输入与自动派生技能 10900241 同帧，需要明确先后顺序',
      relatedActionIds: ['import1'],
    });
    expect(sanitizedAmber.detail).toContain('自动派生技能「勇毅投枪」');
    expect(sanitizedAmber.detail).not.toContain('10900241');
    expect(sanitizedAmber.summary).not.toContain('10900241');

    // Nit #2: 0 SP precision deduplication — when backend detail already reports SP current/required, do NOT append duplicate rounded copy
    const dedupSp = formatCnActionDiagnosticText({
      severity: 'rejected',
      code: 'insufficient-sp',
      title: '星决能量不足',
      detail: '当前 SP 1.56，需要 100。',
      available: 1.56,
      required: 100,
    });
    expect(dedupSp.detail).toBe('当前 SP 1.56，需要 100。');
    expect(dedupSp.detail).not.toContain('1.6');
    const fallbackSp = formatCnActionDiagnosticText({
      severity: 'rejected',
      code: 'insufficient-sp',
      title: '星决能量不足',
      detail: '',
      available: 0,
      required: 100,
    });
    expect(fallbackSp.detail).toBe('当前 0 / 需 100');
  });

  it('TimelineGridPreview renders rejected/uncertain blocks in place with exact Chinese tooltip and preserves partial overlays', async () => {
    const overlay = makeSampleEditOverlay();
    const diagMap = buildCnActionDiagnosticsMap(overlay);
    const actions = [
      { id: 'act-e1', type: 'skill', actorId: 'actor-109002', actorCharacterId: 109002, skillId: 10900212, inputSkillId: 10900212, actionKind: 'star-skill', name: '星鸣技', timelineName: '星鸣技', shortName: 'E', startMs: 0, durationMs: 1800, displayDurationMs: 1800, timing: { status: 'computed' } },
      { id: 'act-e2', type: 'skill', actorId: 'actor-109002', actorCharacterId: 109002, skillId: 10900212, inputSkillId: 10900212, actionKind: 'star-skill', name: '星鸣技', timelineName: '星鸣技', shortName: 'E', startMs: 15500, durationMs: 1800, displayDurationMs: 1800, timing: { status: 'pending' } },
      { id: 'act-r1', type: 'skill', actorId: 'actor-109002', actorCharacterId: 109002, skillId: 10900213, inputSkillId: 10900213, actionKind: 'ultimate', name: '星决技', timelineName: '星决技', shortName: 'R', startMs: 18000, durationMs: 2200, displayDurationMs: 2200, timing: { status: 'pending' } },
      { id: 'act-a1', type: 'skill', actorId: 'actor-109002', actorCharacterId: 109002, skillId: 10900201, inputSkillId: 10900201, actionKind: 'normal-attack', name: '普攻', timelineName: '普攻', shortName: 'A', startMs: 19200, durationMs: 600, displayDurationMs: 600, timing: { status: 'pending' } },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: document.body,
      props: {
        compactPlanning: true,
        planningMode: true,
        selectedActionId: '',
        durationMs: 30000,
        snapMs: 20,
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
        actions,
        clockTrace: overlay.clockTrace,
        cnTimelineOverlays: overlay.timelineOverlays,
        cnResourceCurves: overlay.resourceCurves,
        cnCurvesStatus: 'ready',
        cnActionDiagnosticsById: diagMap,
      },
    });
    try {
      await nextTick();
      const e2 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-e2"]');
      expect(e2.classes()).toContain('cn-diag-rejected');
      expect(e2.classes()).toContain('has-cn-diagnostic-badge');
      expect(e2.attributes('data-diagnostic-severity')).toBe('rejected');
      expect(e2.attributes('data-diagnostic-code')).toBe('cooldown-not-ready');
      expect(e2.attributes('data-cn-tooltip')).toContain('冷却尚未恢复 · 剩余 0.51s');
      expect(e2.attributes('title')).toBeUndefined();
      expect(e2.find('[data-testid="cn-action-diagnostic-badge"]').text()).toBe('!');

      const r1 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-r1"]');
      expect(r1.classes()).toContain('cn-diag-rejected');
      expect(r1.classes()).toContain('has-cn-diagnostic-badge');
      expect(r1.attributes('data-diagnostic-code')).toBe('insufficient-sp');
      expect(r1.attributes('data-cn-tooltip')).toContain('星决能量不足 · 当前 0 / 需 100');

      const a1 = wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-a1"]');
      expect(a1.classes()).toContain('cn-diag-uncertain');
      expect(a1.classes()).toContain('has-cn-diagnostic-badge');
      expect(a1.attributes('data-diagnostic-severity')).toBe('uncertain');
      expect(a1.attributes('data-diagnostic-code')).toBe('same-tick-uncertain');
      expect(a1.find('[data-testid="cn-action-diagnostic-badge"]').text()).toBe('?');
      expect(a1.attributes('data-cn-tooltip')).toContain('同帧先后待核验');

      // Overlays (Buff, CD, Marks/Debuffs, Timestop, Resource curves) stay rendered in partial mode!
      expect(wrapper.find('[data-testid="cn-timeline-marks-track"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="cn-sync-resource-curves"]').exists()).toBe(true);
      expect(wrapper.html()).toContain('勇毅');
      expect(wrapper.findAll('[data-testid="cn-timeline-cooldown-bar"]').length).toBe(1);
      expect(wrapper.findAll('[data-testid="cn-timestop-curtain"]').length).toBeGreaterThan(0);

      // Clearing diagnostics (back to partial: false) clears all red/amber classes & badges
      await wrapper.setProps({ cnActionDiagnosticsById: new Map() });
      await nextTick();
      expect(wrapper.find('[data-testid="cn-action-diagnostic-badge"]').exists()).toBe(false);
      expect(wrapper.get('[data-testid="workbench-timeline-action"][data-action-id="act-e2"]').attributes('data-diagnostic-severity')).toBe('');
    } finally {
      wrapper.unmount();
    }
  });

  it('CnResultStrip & CnRightAnalysisPanel / CnSelectionDamageDetail show partial badge, diagnostic card, suppress stale damage, and lock formal report', async () => {
    const overlay = makeSampleEditOverlay();
    const diagMap = buildCnActionDiagnosticsMap(overlay);
    const actions = [
      { id: 'act-e1', type: 'skill', actorId: 'actor-109002', actorCharacterId: 109002, skillId: 10900212, actionKind: 'star-skill', name: '星鸣技', startMs: 0, durationMs: 1800 },
      { id: 'act-e2', type: 'skill', actorId: 'actor-109002', actorCharacterId: 109002, skillId: 10900212, actionKind: 'star-skill', name: '星鸣技', startMs: 15500, durationMs: 1800 },
    ];

    const strip = mount(CnResultStrip, {
      props: {
        report: null,
        editOverlay: overlay,
        partial: true,
        partialDiagnostics: overlay.diagnostics,
        critMode: 2,
      },
    });
    try {
      const badge = strip.get('[data-testid="cn-strip-partial-badge"]');
      expect(badge.text()).toContain('部分结算 · 3 项待修正');
      expect(strip.get('[data-testid="cn-strip-partial-note"]').text()).toContain('仅含已生效动作');
      expect(strip.get('[data-testid="cn-strip-total-damage"]').text()).toContain('4,280');
      expect(strip.get('[data-testid="cn-strip-calculate"]').text()).toContain('立即计算');
      await badge.trigger('click');
      expect(strip.emitted('focus-diagnostic')).toHaveLength(1);
    } finally {
      strip.unmount();
    }

    const panel = mount(CnRightAnalysisPanel, {
      attachTo: document.body,
      props: {
        report: null,
        editOverlay: overlay,
        partial: true,
        actionDiagnosticsById: diagMap,
        selectedActionId: 'act-e2',
        focusItem: { kind: 'action', id: 'act-e2' },
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
        actions,
        theme: 'dark',
      },
    });
    try {
      await nextTick();
      expect(panel.get('[data-testid="cn-analysis-open-report"]').attributes('disabled')).toBeDefined();
      expect(panel.get('[data-testid="cn-analysis-partial"]').text()).toContain('部分结算 · 3 项待修正');
      const diagCard = panel.get('[data-testid="cn-detail-action-diagnostic-card"]');
      expect(diagCard.attributes('data-diagnostic-severity')).toBe('rejected');
      expect(diagCard.attributes('data-diagnostic-code')).toBe('cooldown-not-ready');
      expect(diagCard.get('[data-testid="cn-detail-action-diagnostic-title"]').text()).toBe('冷却尚未恢复');
      expect(diagCard.get('[data-testid="cn-detail-action-diagnostic-detail"]').text()).toContain('0.51s');
      // Nit #1: rejected action hides empty attribution split & never exposes raw 'damageAttribution'
      expect(panel.find('[data-testid="cn-detail-attribution-split"]').exists()).toBe(false);
      expect(panel.text()).not.toContain('damageAttribution');
      // Nit #2: rejected action header shows 起点 ... · 未生效 (not 0.000 秒) & manual mode does NOT claim 自动重新核验
      const timeHeader = panel.get('[data-testid="cn-detail-action-time"]').text();
      expect(timeHeader).toContain('起点');
      expect(timeHeader).toContain('未生效');
      expect(timeHeader).not.toContain('0.000 秒');
      const footnoteManual = diagCard.get('[data-testid="cn-detail-action-diagnostic-footnote"]').text();
      expect(footnoteManual).toContain('立即计算');
      expect(footnoteManual).not.toContain('将自动重新核验');
      await panel.setProps({ autoCalc: true });
      await nextTick();
      expect(panel.get('[data-testid="cn-detail-action-diagnostic-footnote"]').text()).toContain('将自动重新核验');
      // Must NOT display stale damage KPI strip or hit rows for rejected action!
      expect(panel.find('[data-testid="cn-detail-action-kpi-strip"]').exists()).toBe(false);
      expect(panel.find('[data-testid="cn-detail-action-hits-section"]').exists()).toBe(false);

      // Clicking related action locate button emits select-action for act-e1
      const locateBtn = panel.get('[data-testid="cn-detail-diagnostic-locate-btn"]');
      await locateBtn.trigger('click');
      expect(panel.emitted('select-action')?.at(-1)?.[0]).toBe('act-e1');
    } finally {
      panel.unmount();
    }

    // Even if CnSelectionDamageDetail still receives a stale strict report prop, selecting a rejected action MUST hide stale hits
    const detailWithStaleReport = mount(CnSelectionDamageDetail, {
      attachTo: document.body,
      props: {
        report: makeStrictFullReport({
          damageAttribution: {
            total: 9600,
            critMode: 'expected',
            byProvider: [],
            byAction: [{ actionId: 'act-e2', actorId: 'actor-109002', skillId: 10900212, total: 9600, hitCount: 1 }],
            hits: [{ actionId: 'act-e2', hitKey: 'stale-hit', timeMs: 15500, damage: 9600, snapshotIndex: 0 }],
          },
        }),
        actionDiagnosticsById: diagMap,
        selectedActionId: 'act-e2',
        focusItem: { kind: 'action', id: 'act-e2' },
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
        actions,
      },
    });
    try {
      await nextTick();
      expect(detailWithStaleReport.find('[data-testid="cn-detail-action-diagnostic-card"]').exists()).toBe(true);
      expect(detailWithStaleReport.find('[data-testid="cn-detail-action-kpi-strip"]').exists()).toBe(false);
      expect(detailWithStaleReport.find('[data-testid="cn-detail-action-hits-section"]').exists()).toBe(false);
    } finally {
      detailWithStaleReport.unmount();
    }
  });

  it('Workbench end-to-end partial flow: sends edit-partial-v1, keeps overlays mounted, clicks badge to focus violation, blocks formal report, and recovers to strict', async () => {
    vi.resetModules();
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    window.localStorage.clear();
    window.localStorage.setItem('cn-workbench-auto-calc', '0');

    const sentRequests = [];
    let workerMode = 'partial';
    const partialOverlay = makeSampleEditOverlay();
    const strictReport = makeStrictFullReport();

    class MockPartialWorker {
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
        const firstActionId = msg.options?.actions?.[0]?.id ?? 'act-e1';
        const secondActionId = msg.options?.actions?.[1]?.id ?? firstActionId;
        queueMicrotask(() => {
          const payload = workerMode === 'partial'
            ? {
                id: msg.id,
                requestKey: msg.requestKey,
                ok: true,
                partial: true,
                policy: 'edit-partial-v1',
                report: null,
                error: '冷却尚未恢复',
                editOverlay: makeSampleEditOverlay({
                  acceptedIds: [firstActionId],
                  rejectedIds: [secondActionId],
                  uncertainIds: [],
                  diagnostics: [
                    {
                      ...partialOverlay.diagnostics[0],
                      rootActionId: secondActionId,
                      relatedActionIds: [firstActionId],
                    },
                  ],
                  actions: [{ id: firstActionId, actorId: 'actor-109002', skillId: 10900212, startMs: 0, endMs: 1800 }],
                  mainSkillLifecycles: [{ actionId: firstActionId, actorId: 'actor-109002', skillId: 10900212, controlId: 10900212, formIndex: 0, startedAtMs: 0, stoppedAtMs: 1800, termination: 'natural-end' }],
                }),
                performance: { totalMs: 9 },
              }
            : workerMode === 'hard-error'
              ? {
                  id: msg.id,
                  requestKey: msg.requestKey,
                  ok: false,
                  partial: false,
                  policy: msg.policy,
                  report: null,
                  editOverlay: null,
                  error: '核心资产缺失',
                  performance: { totalMs: 4 },
                }
              : {
                  id: msg.id,
                  requestKey: msg.requestKey,
                  ok: true,
                  partial: false,
                  policy: msg.policy,
                  report: makeStrictFullReport({
                    hashes: {
                      algorithm: 'fnv1a64-utf8-v1',
                      input: msg.options?.verifyCanonicalHashes && workerMode !== 'unsigned'
                        ? (msg.options.baseline?.ordinaryCritical === 1 ? '0123456789abcde1' : '0123456789abcde0')
                        : null,
                      data: msg.options?.verifyCanonicalHashes && workerMode !== 'unsigned' ? '0123456789abcdef' : null,
                    },
                    actions: [{ id: firstActionId, actorId: 'actor-109002', skillId: 10900212, startMs: 0, endMs: 1800 }],
                    mainSkillLifecycles: [{ actionId: firstActionId, actorId: 'actor-109002', skillId: 10900212, controlId: 10900212, formIndex: 0, startedAtMs: 0, stoppedAtMs: 1800, termination: 'natural-end' }],
                    damageAttribution: {
                      ...strictReport.damageAttribution,
                      byAction: [{ actionId: firstActionId, actorId: 'actor-109002', skillId: 10900212, total: 9600, hitCount: 1 }],
                      hits: [{ actionId: firstActionId, hitKey: 'hit-1', timeMs: 1200, damage: 9600, snapshotIndex: 0 }],
                    },
                  }),
                  editOverlay: null,
                  performance: { totalMs: 11 },
                };
          this.onmessage?.({ data: payload });
          for (const fn of this.listeners.get('message') ?? []) fn({ data: payload });
        });
      }
      terminate() {}
    }

    vi.stubGlobal('Worker', MockPartialWorker);
    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [{ default: Workbench }, { default: PublicTimeline }, { default: PublicCharSelect }, { default: ReportDialog }] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
        import('../../features/workbench/CnCombatReportDialog.vue'),
      ]);
      wrapper = mount(Workbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      // Select Summer (109002) into slot 0 so skill entries populate
      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const summerHero = slot0Select.props('heroes').find(h => Number(h.characterId) === 109002);
      expect(summerHero).toBeTruthy();
      slot0Select.vm.$emit('change-slot', 0, summerHero.ownerKey);
      await flushPromises();
      await nextTick();

      // Add two skills to create a non-empty axis
      const skillBtns = wrapper.findAll('[data-testid="workbench-skill-entry"]');
      const btnE = skillBtns.find(b => b.text().includes('星鸣技'));
      expect(btnE).toBeTruthy();
      await btnE.trigger('click');
      await nextTick();
      await btnE.trigger('click');
      await nextTick();

      const timelineComp = wrapper.findComponent(PublicTimeline);
      const placed = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(placed.length).toBeGreaterThanOrEqual(2);
      const secondId = placed[1].id;

      // Click 立即计算 -> sends policy: 'edit-partial-v1'
      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await flushPromises();
      await nextTick();

      expect(sentRequests.at(-1)?.policy).toBe('edit-partial-v1');
      expect(wrapper.get('[data-testid="cn-strip-partial-badge"]').text()).toContain('部分结算 · 1 项待修正');
      expect(wrapper.get('[data-testid="cn-strip-partial-note"]').text()).toContain('仅含已生效动作');

      // Overlays & curves remain populated (NOT cleared!)
      expect(timelineComp.props('clockTrace')?.intervals?.length).toBeGreaterThan(0);
      expect(timelineComp.props('cnTimelineOverlays')?.buffBars?.length).toBe(1);
      expect(timelineComp.props('cnTimelineOverlays')?.cooldownBars?.length).toBe(1);
      expect(timelineComp.props('cnTimelineOverlays')?.markTracks?.length).toBe(1);
      expect(timelineComp.props('cnResourceCurves')?.sp?.length).toBeGreaterThan(0);

      // Rejected action block is highlighted in place
      const rejectedBlock = wrapper.get(`[data-testid="workbench-timeline-action"][data-action-id="${secondId}"]`);
      expect(rejectedBlock.attributes('data-diagnostic-severity')).toBe('rejected');
      expect(rejectedBlock.attributes('data-diagnostic-code')).toBe('cooldown-not-ready');
      expect(rejectedBlock.attributes('data-cn-tooltip')).toContain('冷却尚未恢复 · 剩余 0.51s');

      // Clicking 部分结算 badge focuses the violating action and renders right diagnostic card
      await wrapper.get('[data-testid="cn-strip-partial-badge"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(timelineComp.props('selectedActionId')).toBe(secondId);
      const diagCard = wrapper.get('[data-testid="cn-detail-action-diagnostic-card"]');
      expect(diagCard.text()).toContain('冷却尚未恢复');
      expect(diagCard.text()).toContain('0.51s');

      // Formal report buttons (top-nav 战报 + right panel 展开完整战报) and PNG export are strictly locked in partial mode; JSON/draft export stays enabled
      const topReportBtn = wrapper.get('[data-testid="workbench-open-runtime"]');
      expect(topReportBtn.attributes('disabled')).toBeDefined();
      const pngExportBtn = wrapper.get('[data-testid="workbench-export-project-png"]');
      expect(pngExportBtn.attributes('disabled')).toBeDefined();
      expect(wrapper.get('[data-testid="workbench-export-project"]').attributes('disabled')).toBeUndefined();
      expect(wrapper.get('[data-testid="workbench-save-draft"]').attributes('disabled')).toBeUndefined();

      const workerCallsBeforeGuard = sentRequests.length;
      const rightPanel = wrapper.findComponent({ name: 'CnRightAnalysisPanel' });
      expect(wrapper.get('[data-testid="cn-analysis-open-report"]').attributes('disabled')).toBeDefined();
      rightPanel.vm.$emit('open-report', { lens: 'attribution' });
      await flushPromises();
      await nextTick();
      expect(sentRequests.length).toBe(workerCallsBeforeGuard);
      expect(wrapper.find('[data-testid="cn-combat-report-dialog"]').exists()).toBe(false);

      // Fix violation (delete 2nd action) with autoCalc OFF and NO prior strict full:
      // During the repair gap before clicking 立即计算, tracks & curves stay mounted as stale reference, while old diagnostics clear!
      workerMode = 'strict';
      timelineComp.vm.$emit('delete-action', secondId);
      await nextTick();
      expect(timelineComp.props('cnTimelineOverlays')?.buffBars?.length).toBe(1);
      expect(timelineComp.props('cnTimelineOverlays')?.cooldownBars?.length).toBe(1);
      expect(timelineComp.props('cnTimelineOverlays')?.markTracks?.length).toBe(1);
      expect(timelineComp.props('clockTrace')?.intervals?.length).toBeGreaterThan(0);
      expect(timelineComp.props('cnResourceCurves')?.sp?.length).toBeGreaterThan(0);
      expect(timelineComp.props('cnCurvesStatus')).toBe('stale');
      expect(wrapper.find('[data-testid="cn-strip-partial-badge"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="cn-action-diagnostic-badge"]').exists()).toBe(false);
      expect(wrapper.get('[data-testid="cn-strip-stale-badge"]').text()).toContain('待重算');
      // Formal report & PNG export MUST stay locked while displaying a retained stale partial reference
      expect(wrapper.get('[data-testid="workbench-open-runtime"]').attributes('disabled')).toBeDefined();
      expect(wrapper.get('[data-testid="workbench-export-project-png"]').attributes('disabled')).toBeDefined();

      // Mutating scenario context (duration 30s -> 15s) invalidates retained partial reference so no cross-config tracks leak, then restore 30s
      timelineComp.vm.$emit('update-duration', 15000);
      await nextTick();
      expect(timelineComp.props('cnTimelineOverlays')?.buffBars?.length).toBe(0);
      expect(timelineComp.props('cnCurvesStatus')).toBe('pending');
      timelineComp.vm.$emit('update-duration', 30000);
      await nextTick();

      // A complete edit report restores the timeline and unlocks the formal entry.
      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await flushPromises();
      await nextTick();

      expect(wrapper.find('[data-testid="cn-strip-partial-badge"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="cn-action-diagnostic-badge"]').exists()).toBe(false);
      expect(wrapper.get('[data-testid="cn-strip-calculate"]').text()).toContain('打开战报');
      expect(wrapper.get('[data-testid="cn-strip-total-damage"]').text()).toContain('9,600');
      expect(wrapper.get('[data-testid="cn-analysis-open-report"]').attributes('disabled')).toBeUndefined();
      expect(wrapper.get('[data-testid="workbench-open-runtime"]').attributes('disabled')).toBeUndefined();
      expect(wrapper.get('[data-testid="workbench-export-project-png"]').attributes('disabled')).toBeUndefined();

      // The same input needs a canonical receipt before opening a formal report.
      const beforeOpen = sentRequests.length;
      await topReportBtn.trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests).toHaveLength(beforeOpen + 1);
      expect(sentRequests.at(-1)).toMatchObject({ policy: 'strict', options: { verifyCanonicalHashes: true } });
      let dialog = wrapper.findComponent(ReportDialog);
      const firstReport = dialog.props('report');
      expect(firstReport.hashes).toMatchObject({ input: expect.stringMatching(/^[a-f0-9]{16}$/u), data: '0123456789abcdef' });
      dialog.vm.$emit('close');
      await nextTick();
      await topReportBtn.trigger('click');
      await nextTick();
      expect(sentRequests).toHaveLength(beforeOpen + 1);
      dialog = wrapper.findComponent(ReportDialog);
      expect(dialog.props('report')).toBe(firstReport);

      // An open dialog refreshes from a signed result and keeps the prior
      // formal report if a Worker replies without its fingerprints.
      dialog.vm.$emit('update:critMode', 1);
      await flushPromises();
      await nextTick();
      expect(sentRequests.at(-1).options).toMatchObject({ verifyCanonicalHashes: true, baseline: { ordinaryCritical: 1 } });
      const refreshedReport = dialog.props('report');
      expect(refreshedReport.hashes.input).not.toBe(firstReport.hashes.input);
      expect(refreshedReport.hashes.data).toBe(firstReport.hashes.data);
      workerMode = 'unsigned';
      dialog.vm.$emit('update:critMode', 2);
      await flushPromises();
      await nextTick();
      expect(sentRequests.at(-1).options).toMatchObject({ verifyCanonicalHashes: true, baseline: { ordinaryCritical: 2 } });
      expect(dialog.props('report')).toBe(refreshedReport);

      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests.at(-1).policy).toBe('edit-partial-v1');
      expect(sentRequests.at(-1).options.verifyCanonicalHashes).toBeUndefined();
      expect(wrapper.get('[data-testid="cn-strip-calculate"]').text()).toContain('打开战报');
      expect(dialog.props('report')).toBe(refreshedReport);
      dialog.vm.$emit('close');
      await nextTick();

      // True hard error (ok: false) shows error state instead of partial overlay
      workerMode = 'hard-error';
      await btnE.trigger('click');
      await nextTick();
      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(wrapper.find('[data-testid="cn-strip-partial-badge"]').exists()).toBe(false);
      expect(wrapper.get('[data-testid="cn-strip-error-badge"]').text()).toContain('计算失败');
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

  it('static hygiene: zero dark CSS root leaks via @vue/compiler-sfc, zero native title attrs, zero 星赋 typos', () => {
    const root = resolve(process.cwd());
    const vueFiles = [
      'src/views/Workbench.vue',
      'src/features/workbench/TimelineGridPreview.vue',
      'src/features/workbench/CnSelectionDamageDetail.vue',
      'src/features/workbench/CnResultStrip.vue',
      'src/features/workbench/CnRightAnalysisPanel.vue',
    ];
    const allFiles = [
      ...vueFiles,
      'src/features/workbench/cnWorkbenchStateHelpers.js',
      'src/features/workbench/cnHeadlessWorkerClient.js',
    ];

    for (const rel of allFiles) {
      const src = readFileSync(resolve(root, rel), 'utf8');
      expect(src, `${rel} must not contain 星赋`).not.toContain('星赋');
    }

    for (const rel of vueFiles) {
      const src = readFileSync(resolve(root, rel), 'utf8');
      const { descriptor } = parse(src, { filename: rel });
      const tpl = descriptor.template?.content ?? '';
      // Zero native title attributes (data-cn-tooltip / :title on custom props excluded: only check bare HTML title= / :title= on non-component tags or general title=)
      const nativeTitleMatches = tpl.match(/(?:^|\s):?title\s*=/gm) ?? [];
      expect(nativeTitleMatches, `${rel} should have zero native title attributes`).toEqual([]);

      // Compile every scoped style block and verify zero root-leaking [data-theme='dark'][data-v-...] selectors
      for (let i = 0; i < descriptor.styles.length; i += 1) {
        const block = descriptor.styles[i];
        if (!block.scoped) continue;
        const compiled = compileStyle({
          source: block.content,
          filename: rel,
          id: `data-v-audit-${i}`,
          scoped: true,
        });
        expect(compiled.errors, `${rel} style[${i}] compile errors`).toEqual([]);
        // A broken `:global([data-theme='dark']) .cls` compiles to `[data-theme='dark'] .cls[data-v-...]` OR leaks `[data-theme='dark'][data-v-...]`
        expect(
          block.content,
          `${rel} style[${i}] must not write :global([data-theme='dark']) outside descendant`,
        ).not.toMatch(/:global\(\s*\[data-theme=['"]dark['"]\]\s*\)\s+[.#a-zA-Z]/);
        expect(
          compiled.code,
          `${rel} style[${i}] compiled CSS must not leak standalone [data-theme='dark'] without descendant`,
        ).not.toMatch(/(?:^|[,}\s])\[data-theme=['"]dark['"]\]\[data-v-[^\]]+\]\s*\{/);
        if (rel === 'src/features/workbench/TimelineGridPreview.vue' && i === 0) {
          expect(compiled.code).toContain('.has-cn-diagnostic-badge');
          expect(compiled.code).toContain('padding: 0 17px 0 3px');
        }
      }
    }
  });
});
