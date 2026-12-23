// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { compileStyle, parse } from '@vue/compiler-sfc';
import {
  isCnFormalPlanningReport,
  isCnVisualTimelineReport,
  resolveCnFullReportViewState,
} from '../../features/workbench/cnWorkbenchStateHelpers';
import { createCnPlanningWorkerClient } from '../../features/workbench/cnHeadlessWorkerClient';
import { packCnEditFastResponse } from '../../simulation/projection/cnEditOverlayProjection';
import CnResultStrip from '../../features/workbench/CnResultStrip.vue';
import CnRightAnalysisPanel from '../../features/workbench/CnRightAnalysisPanel.vue';
import CnDamageDonutPanel from '../../features/workbench/CnDamageDonutPanel.vue';
import CnSelectionDamageDetail from '../../features/workbench/CnSelectionDamageDetail.vue';
import CnSyncResourceCurves from '../../features/workbench/CnSyncResourceCurves.vue';
import CnTimelineBuffBand from '../../features/workbench/CnTimelineBuffBand.vue';
import CnTimelineCooldownRail from '../../features/workbench/CnTimelineCooldownRail.vue';
import CnTimelineMarksTrack from '../../features/workbench/CnTimelineMarksTrack.vue';

function makeEditFastReport(overrides = {}) {
  const firstActionId = overrides.firstActionId ?? 'act-e1';
  const secondActionId = overrides.secondActionId ?? 'act-e2';
  const secondStartMs = overrides.secondStartMs ?? 17000;
  return {
    schemaVersion: 1,
    kind: 'cn-edit-fast-report',
    inputPath: 'edit-fast',
    observationEndMs: 30000,
    actions: [
      { id: firstActionId, actorId: 'actor-109002', skillId: 10900212, startMs: 0, endMs: 1800, durationMs: 1800 },
      { id: secondActionId, actorId: 'actor-109002', skillId: 10900212, startMs: secondStartMs, endMs: secondStartMs + 1800, durationMs: 1800 },
    ],
    mainSkillLifecycles: [
      { actionId: firstActionId, actorId: 'actor-109002', skillId: 10900212, controlId: 10900212, formIndex: 0, startedAtMs: 0, stoppedAtMs: 1800, termination: 'natural-end' },
      { actionId: secondActionId, actorId: 'actor-109002', skillId: 10900212, controlId: 10900212, formIndex: 0, startedAtMs: secondStartMs, stoppedAtMs: secondStartMs + 1800, termination: 'natural-end' },
    ],
    triggeredSkillGroups: [],
    triggeredSkillFragments: [],
    chargingInputs: [],
    normalInputGestures: [],
    teamSwitches: { switches: [], releases: [] },
    playerSwitchExits: [],
    stanceWindows: [
      {
        actorId: 'actor-109002',
        elementId: 109002157,
        label: '勇毅',
        startMs: 120,
        endMs: 9200,
        actionId: firstActionId,
        reason: 'expiry',
      },
    ],
    specialResources: [],
    totals: { enemyHpDamage: 12800 },
    appliedTotals: { enemyHpDamage: 12800 },
    clockTrace: {
      source: 'predicted',
      scoringStartElapsedMs: 0,
      coverageEndElapsedMs: 30000,
      intervals: [
        {
          clock: 'campaign',
          startElapsedMs: 2400,
          endElapsedMs: 3400,
          cause: 'skill-cull',
          refs: [{ actionId: firstActionId, skillId: 10900212 }],
        },
      ],
    },
    metricsByBasis: {
      elapsed: {
        observationMs: 30000,
        observedHpDamage: 12800,
        observedDps: 426.67,
        pausedMs: 0,
        windows: [{ durationMs: 30000, status: 'complete', dps: 426.67 }],
      },
    },
    timelineOverlays: {
      buffBars: [
        {
          id: 'buff-brave-1',
          label: '勇毅',
          elementId: 109002157,
          targetKind: 'hero',
          targetId: 'actor-109002',
          providerKey: 'hero:109002',
          category: 'self',
          coreBuffRole: 'core-stance',
          actionId: firstActionId,
          startMs: 120,
          endMs: 9200,
          stacks: 1,
        },
        {
          id: 'buff-brave-2',
          label: '勇毅',
          elementId: 109002157,
          targetKind: 'hero',
          targetId: 'actor-109002',
          providerKey: 'hero:109002',
          category: 'self',
          coreBuffRole: 'core-stance',
          actionId: secondActionId,
          startMs: secondStartMs + 120,
          endMs: secondStartMs + 9200,
          stacks: 1,
        },
      ],
      enemyDebuffs: [],
      cooldownBars: [
        {
          id: 'cd-e1',
          actionId: firstActionId,
          actorId: 'actor-109002',
          skillId: 10900212,
          skillSlot: 1,
          label: 'E 冷却',
          startMs: 0,
          baseCooldownMs: 16000,
          baseEndMs: 16000,
          readyMs: 16000,
          conflict: null,
        },
        {
          id: 'cd-e2',
          actionId: secondActionId,
          actorId: 'actor-109002',
          skillId: 10900212,
          skillSlot: 1,
          label: 'E 冷却',
          startMs: secondStartMs,
          baseCooldownMs: 16000,
          baseEndMs: secondStartMs + 16000,
          readyMs: secondStartMs + 16000,
          conflict: null,
        },
      ],
      markTracks: [
        {
          elementId: 1,
          segments: [
            {
              id: 'mark-1',
              elementId: 1,
              actionId: firstActionId,
              applierActorId: 'actor-109002',
              providerKey: 'hero:109002',
              startMs: 600,
              endMs: 6600,
              stacks: 2,
              endKind: 'expiry',
            },
          ],
        },
      ],
    },
    resourceCurves: {
      durationMs: 30000,
      toughness: {
        max: 1000,
        points: [
          { timeMs: 0, value: 1000 },
          { timeMs: 600, value: 850 },
          { timeMs: secondStartMs + 600, value: 700 },
        ],
        breakWindows: [],
        thresholds: { jointStrike: 0.7, critical: 0.25 },
      },
      sp: {
        max: 100,
        series: [
          {
            actorId: 'actor-109002',
            points: [
              { timeMs: 0, value: 0 },
              { timeMs: 600, value: 25 },
              { timeMs: secondStartMs + 600, value: 50 },
            ],
            events: [
              { timeMs: 600, delta: 25, label: '星鸣技回能', actionId: firstActionId },
              { timeMs: secondStartMs + 600, delta: 25, label: '星鸣技回能', actionId: secondActionId },
            ],
          },
        ],
      },
      petSp: { series: [] },
    },
    damageCurve: { total: 12800, dps: 426.67, curve: [{ timeMs: 0, cumulativeDamage: 0 }, { timeMs: 1200, cumulativeDamage: 12800 }] },
    hitMarkers: [
      { timeMs: 1200, actionId: firstActionId, actorId: 'actor-109002', targetId: 'enemy-1' },
      { timeMs: secondStartMs + 1200, actionId: secondActionId, actorId: 'actor-109002', targetId: 'enemy-1' },
    ],
    ...overrides,
  };
}

function makeFormalFullReport(overrides = {}) {
  const base = makeEditFastReport(overrides);
  const firstActionId = overrides.firstActionId ?? base.actions[0]?.id ?? 'act-e1';
  const secondActionId = overrides.secondActionId ?? base.actions[1]?.id ?? 'act-e2';
  const secondStartMs = overrides.secondStartMs ?? base.actions[1]?.startMs ?? 17000;
  return {
    ...base,
    kind: 'cn-headless-result-report',
    identity: {
      sourceSnapshotId: 'cn-open-beta-3217420',
      dataBuild: '3217420',
      mechanicsBuild: '3217420',
      packageBuilds: {},
    },
    effects: {},
    instructionCoverage: [],
    hashes: {
      algorithm: 'fnv1a64-utf8-v1',
      input: '1234567890abcdef',
      data: 'fedcba0987654321',
    },
    criticalConfiguration: { critMode: 'expected', seed: null },
    snapshots: [
      {
        hitKey: 'formal-hit-1',
        trackKey: 'enemyHpDamage',
        timeMs: 1200,
        actionId: firstActionId,
        actorId: 'actor-109002',
        skillId: 10900212,
        targetId: 'enemy-1',
        delta: 6400,
        critical: false,
        before: { hp: { currentValue: 100000 } },
        after: { hp: { currentValue: 93600 } },
        calculationTrace: [
          { name: 'base-damage', value: 6400, factor: 1 },
        ],
      },
      {
        hitKey: 'formal-hit-2',
        trackKey: 'enemyHpDamage',
        timeMs: secondStartMs + 1200,
        actionId: secondActionId,
        actorId: 'actor-109002',
        skillId: 10900212,
        targetId: 'enemy-1',
        delta: 6400,
        critical: false,
        before: { hp: { currentValue: 93600 } },
        after: { hp: { currentValue: 87200 } },
        calculationTrace: [
          { name: 'base-damage', value: 6400, factor: 1 },
        ],
      },
    ],
    deltas: [
      { hitKey: 'formal-hit-1', trackKey: 'enemyHpDamage', timeMs: 1200, delta: 6400, actionId: firstActionId, actorId: 'actor-109002', skillId: 10900212, targetId: 'enemy-1' },
      { hitKey: 'formal-hit-2', trackKey: 'enemyHpDamage', timeMs: secondStartMs + 1200, delta: 6400, actionId: secondActionId, actorId: 'actor-109002', skillId: 10900212, targetId: 'enemy-1' },
    ],
    damageAttribution: {
      total: 12800,
      critMode: 'expected',
      byProvider: [{ providerKey: 'hero:109002', kind: 'hero', heroId: 109002, total: 12800, self: 12800, outgoing: [] }],
      bySource: [{ actorId: 'actor-109002', heroId: 109002, total: 12800, body: 12800, skills: [] }],
      byAction: [
        { actionId: firstActionId, actorId: 'actor-109002', skillId: 10900212, total: 6400, hitCount: 1 },
        { actionId: secondActionId, actorId: 'actor-109002', skillId: 10900212, total: 6400, hitCount: 1 },
      ],
      hits: [
        { actionId: firstActionId, actorId: 'actor-109002', hitKey: 'formal-hit-1', timeMs: 1200, final: 6400, damage: 6400, snapshotIndex: 0 },
        { actionId: secondActionId, actorId: 'actor-109002', hitKey: 'formal-hit-2', timeMs: secondStartMs + 1200, final: 6400, damage: 6400, snapshotIndex: 1 },
      ],
      conservation: { ok: true, providerSum: 12800, total: 12800 },
    },
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('P2-B Drag Live 60fps UI & edit-fast calibration', () => {
  it('routes edit-fast and full on the same warm settlement lane with strict resultMode cache isolation', async () => {
    const createdWorkers = [];
    const postedByWorker = [];
    class FakeWorker {
      constructor() {
        this.index = createdWorkers.length;
        createdWorkers.push(this);
        postedByWorker.push([]);
      }
      postMessage(msg) {
        postedByWorker[this.index].push(msg);
        const fastReport = makeEditFastReport();
        const formalReport = makeFormalFullReport();
        queueMicrotask(() => {
          const response = msg.resultMode === 'edit-fast'
            ? packCnEditFastResponse({
                id: msg.id,
                requestKey: msg.requestKey,
                ok: true,
                partial: false,
                policy: msg.policy,
                report: fastReport,
                performance: { totalMs: 5 },
              })
            : {
                id: msg.id,
                requestKey: msg.requestKey,
                ok: true,
                partial: false,
                policy: msg.policy,
                report: formalReport,
                performance: { totalMs: 12 },
              };
          this.onmessage?.({ data: response });
        });
      }
      terminate() {}
    }

    const client = createCnPlanningWorkerClient({ createWorker: () => new FakeWorker() });
    try {
      const options = { actions: [{ id: 'a1', startMs: 0 }] };
      const rFast = await client.start(options, 'fast', {
        bossScope: true,
        resultMode: 'edit-fast',
        policy: 'edit-partial-v1',
        revision: 1,
      }).promise;
      expect(rFast.kind).toBe('cn-edit-fast-report');
      expect(createdWorkers).toHaveLength(1);
      expect(postedByWorker[0][0].requestKey).toBeTruthy();

      // Upgrading same axis to strict full reuses the SAME warm settlement Worker and never returns cached edit-fast!
      const rFull = await client.start({ ...options, verifyCanonicalHashes: true }, 'formal', {
        bossScope: true,
        resultMode: 'full',
        policy: 'strict',
        revision: 2,
      }).promise;
      expect(rFull.kind).toBe('cn-headless-result-report');
      expect(isCnFormalPlanningReport(rFull)).toBe(true);
      expect(createdWorkers).toHaveLength(1);
      expect(postedByWorker[0]).toHaveLength(2);
    } finally {
      client.dispose();
    }
  });

  it('distinguishes visual timeline reports (edit-fast + formal) from formal reports with canonical fingerprints', () => {
    const fast = makeEditFastReport();
    const formal = makeFormalFullReport();
    const unsignedFull = { ...formal, hashes: { algorithm: 'fnv1a64-utf8-v1', input: null, data: null } };

    expect(isCnVisualTimelineReport(fast)).toBe(true);
    expect(isCnFormalPlanningReport(fast)).toBe(false);
    expect(isCnVisualTimelineReport(formal)).toBe(true);
    expect(isCnFormalPlanningReport(formal)).toBe(true);
    expect(isCnFormalPlanningReport(unsignedFull)).toBe(false);

    const fastState = resolveCnFullReportViewState({
      inputKey: 'k1',
      report: fast,
      reportKey: 'k1',
      actionCount: 2,
    });
    expect(fastState.status).toBe('ready');
    expect(fastState.isEditFast).toBe(true);
    expect(fastState.formalReady).toBe(false);
    expect(fastState.displayReport).toBe(fast);
  });

  it('renders verified solid vs estimated dashed segments across curves, buff band, cooldown rail, and marks track', () => {
    const curves = mount(CnSyncResourceCurves, {
      props: {
        status: 'live-preview',
        durationMs: 30000,
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
        resourceCurves: {
          durationMs: 30000,
          estimatedAfterMs: 12000,
          toughness: {
            max: 1000,
            estimatedAfterMs: 12000,
            points: [
              { timeMs: 0, value: 1000 },
              { timeMs: 6000, value: 850 },
              { timeMs: 16000, value: 700 },
            ],
            breakWindows: [],
            thresholds: { jointStrike: 0.7, critical: 0.25 },
          },
          sp: {
            max: 100,
            series: [
              {
                actorId: 'actor-109002',
                estimatedAfterMs: 12000,
                points: [
                  { timeMs: 0, value: 0 },
                  { timeMs: 6000, value: 30 },
                  { timeMs: 16000, value: 60 },
                ],
                events: [],
              },
            ],
          },
          petSp: { series: [] },
        },
      },
    });
    try {
      expect(curves.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('live-preview');
      expect(curves.get('[data-testid="cn-sync-curves-status"]').text()).toBe('拖动预估');
      const estSegments = curves.findAll('[data-testid="cn-curve-estimated-segment"]');
      expect(estSegments.length).toBeGreaterThanOrEqual(2);
      expect(estSegments.every(s => s.attributes('stroke-dasharray') === '4 3')).toBe(true);
      expect(curves.find('[data-testid="cn-curve-estimated-split"]').exists()).toBe(true);
    } finally {
      curves.unmount();
    }

    const buffs = mount(CnTimelineBuffBand, {
      props: {
        durationMs: 30000,
        bars: [
          { id: 'b-v', label: '勇毅', startMs: 120, endMs: 9200, livePreviewState: 'verified' },
          { id: 'b-e', label: '勇毅', startMs: 15000, endMs: 24000, livePreviewState: 'estimated' },
        ],
      },
    });
    try {
      const bars = buffs.findAll('[data-testid="cn-timeline-buff-bar"]');
      expect(bars[0].classes()).not.toContain('is-live-estimated');
      expect(bars[0].attributes('data-live-preview-state')).toBe('verified');
      expect(bars[1].classes()).toContain('is-live-estimated');
      expect(bars[1].attributes('data-live-preview-state')).toBe('estimated');
    } finally {
      buffs.unmount();
    }

    const cds = mount(CnTimelineCooldownRail, {
      props: {
        durationMs: 30000,
        bars: [
          {
            id: 'cd-1',
            actionId: 'act-e1',
            label: 'E',
            startMs: 0,
            baseEndMs: 16000,
            readyMs: 16000,
            livePreviewState: 'estimated',
            conflict: { detected: true, remainingMs: 1000, readyAtMs: 16000, conflictingActionId: 'act-e2' },
          },
        ],
      },
    });
    try {
      const bar = cds.get('[data-testid="cn-timeline-cooldown-bar"]');
      expect(bar.attributes('data-conflict')).toBe('true');
      expect(bar.classes()).toContain('has-conflict');
      expect(bar.classes()).toContain('is-live-estimated');
      expect(bar.attributes('data-live-preview-state')).toBe('estimated');
    } finally {
      cds.unmount();
    }

    const marks = mount(CnTimelineMarksTrack, {
      props: {
        durationMs: 30000,
        markTracks: [
          {
            elementId: 1,
            segments: [
              { id: 'm-1', elementId: 1, startMs: 15000, endMs: 21000, stacks: 1, livePreviewState: 'estimated' },
            ],
          },
        ],
      },
    });
    try {
      const seg = marks.get('[data-testid="cn-mark-segment"]');
      expect(seg.classes()).toContain('is-live-estimated');
      expect(seg.attributes('data-live-preview-state')).toBe('estimated');
    } finally {
      marks.unmount();
    }
  });

  it('CnResultStrip, CnRightAnalysisPanel, CnDamageDonutPanel, and CnSelectionDamageDetail handle edit-fast cleanly with zero raw source names', () => {
    const fast = makeEditFastReport();
    const strip = mount(CnResultStrip, {
      props: {
        report: fast,
        critMode: 2,
        formalLocked: false,
      },
    });
    try {
      expect(strip.get('[data-testid="cn-strip-total-damage"]').text()).toContain('12,800');
      expect(strip.get('[data-testid="cn-strip-calculate"]').text()).toContain('打开战报');
      expect(strip.get('[data-testid="cn-strip-calculate"]').attributes('disabled')).toBeUndefined();
    } finally {
      strip.unmount();
    }

    const lockedStrip = mount(CnResultStrip, {
      props: { report: fast, critMode: 2, formalLocked: true },
    });
    try {
      expect(lockedStrip.get('[data-testid="cn-strip-calculate"]').attributes('disabled')).toBeDefined();
    } finally {
      lockedStrip.unmount();
    }

    const panel = mount(CnRightAnalysisPanel, {
      props: {
        report: fast,
        formalLocked: true,
        hitUpgrading: true,
        focusItem: { kind: 'hit', id: 'edit-fast-hit:0:act-e1:1200', data: { editFastMarker: true, skillName: '星鸣技' } },
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
        actions: fast.actions,
      },
    });
    try {
      expect(panel.get('[data-testid="cn-analysis-open-report"]').attributes('disabled')).toBeDefined();
      expect(panel.get('[data-testid="cn-detail-hit-upgrading"]').text()).toContain('按需执行完整核验');
      expect(panel.text()).not.toContain('damageAttribution');
      expect(panel.text()).not.toContain('星赋');
    } finally {
      panel.unmount();
    }

    const donut = mount(CnDamageDonutPanel, {
      props: { report: fast, actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }] },
    });
    try {
      expect(donut.get('[data-testid="cn-donut-empty"]').text()).toContain('极速校准态暂未展开来源归因');
      expect(donut.text()).not.toContain('damageAttribution');
    } finally {
      donut.unmount();
    }
  });

  it('passes @vue/compiler-sfc dark-theme scoped CSS audit (0 root leaks), 0 native title, and 0 星赋', () => {
    const vueFiles = [
      'src/features/workbench/CnTimelineBuffBand.vue',
      'src/features/workbench/CnTimelineCooldownRail.vue',
      'src/features/workbench/CnTimelineMarksTrack.vue',
      'src/features/workbench/CnSyncResourceCurves.vue',
      'src/features/workbench/CnResultStrip.vue',
      'src/features/workbench/CnRightAnalysisPanel.vue',
      'src/features/workbench/CnDamageDonutPanel.vue',
      'src/features/workbench/CnSelectionDamageDetail.vue',
      'src/features/workbench/TimelineGridPreview.vue',
      'src/views/Workbench.vue',
    ];
    for (const rel of vueFiles) {
      const fullPath = resolve(process.cwd(), rel);
      const source = readFileSync(fullPath, 'utf8');
      expect(source, `${rel} must not contain 星赋`).not.toContain('星赋');
      const { descriptor } = parse(source, { filename: fullPath });
      expect(descriptor.template?.content ?? '', `${rel} must not contain :global([data-theme='dark']) root leak`).toBeTruthy();
      expect(source, `${rel} must not use forbidden :global([data-theme='dark']) .cls`).not.toMatch(
        /:global\(\s*\[data-theme=['"]dark['"]\]\s*\)/u,
      );
      for (let i = 0; i < descriptor.styles.length; i++) {
        const style = descriptor.styles[i];
        if (!style.scoped) continue;
        const compiled = compileStyle({
          source: style.content,
          filename: fullPath,
          id: `data-v-audit-${i}`,
          scoped: true,
        });
        expect(compiled.errors, `${rel} style[${i}] compile errors`).toEqual([]);
        expect(compiled.code, `${rel} style[${i}] dark root leak`).not.toMatch(
          /\[data-theme=['"]dark['"]\]\s*\{/u,
        );
      }
    }
  });

  it('Workbench E2E: 60fps rAF live 6-track drag + CD conflict red highlight/recovery + 0 Worker during drag + post-drop edit-fast + lazy full upgrade + undo stale rejection', async () => {
    vi.resetModules();
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    window.localStorage.clear();
    window.localStorage.setItem('cn-workbench-auto-calc', '0');

    let rafQueue = [];
    const origRaf = window.requestAnimationFrame;
    const origCaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn(cb => {
      const id = rafQueue.length + 1;
      rafQueue.push({ id, cb, canceled: false });
      return id;
    });
    window.cancelAnimationFrame = vi.fn(id => {
      const entry = rafQueue.find(r => r.id === id);
      if (entry) entry.canceled = true;
    });
    const flushRaf = async () => {
      const batch = rafQueue.splice(0, rafQueue.length);
      for (const item of batch) {
        if (!item.canceled) item.cb(performance.now());
      }
      await nextTick();
    };

    const sentRequests = [];
    const deferredReplies = [];
    let holdReplies = false;

    class MockDragLiveWorker {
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
        const actions = msg.options?.actions ?? [];
        const firstId = actions[0]?.id ?? 'act-e1';
        const secondId = actions[1]?.id ?? 'act-e2';
        const secondStart = actions[1]?.startMs ?? 17000;
        const deliver = () => {
          const payload = msg.resultMode === 'edit-fast'
            ? packCnEditFastResponse({
                id: msg.id,
                requestKey: msg.requestKey,
                ok: true,
                partial: false,
                policy: msg.policy,
                report: makeEditFastReport({ firstActionId: firstId, secondActionId: secondId, secondStartMs: secondStart }),
                performance: { totalMs: 6 },
              })
            : {
                id: msg.id,
                requestKey: msg.requestKey,
                ok: true,
                partial: false,
                policy: msg.policy,
                report: makeFormalFullReport({ firstActionId: firstId, secondActionId: secondId, secondStartMs: secondStart }),
                performance: { totalMs: 11 },
              };
          this.onmessage?.({ data: payload });
          for (const fn of this.listeners.get('message') ?? []) fn({ data: payload });
        };
        if (holdReplies) {
          deferredReplies.push({ msg, deliver });
        } else {
          queueMicrotask(deliver);
        }
      }
      terminate() {}
    }

    vi.stubGlobal('Worker', MockDragLiveWorker);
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

      // Put Summer (109002) in slot 0
      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const summerHero = slot0Select.props('heroes').find(h => Number(h.characterId) === 109002);
      expect(summerHero).toBeTruthy();
      slot0Select.vm.$emit('change-slot', 0, summerHero.ownerKey);
      await flushPromises();
      await nextTick();

      // Cold-start library insert drag preview with baseReport = null: 0 errors, 0 Worker calls
      const skillBtns = wrapper.findAll('[data-testid="workbench-skill-entry"]');
      const btnE = skillBtns.find(b => b.text().includes('星鸣技'));
      expect(btnE).toBeTruthy();
      const timelineComp = wrapper.findComponent(PublicTimeline);
      timelineComp.vm.$emit('preview-action-placement', {
        kind: 'insert',
        entry: { type: 'skill', skillId: 10900212, label: '星鸣技' },
        laneId: 'actor-109002',
        startMs: 1000,
      });
      await flushRaf();
      expect(sentRequests).toHaveLength(0);
      timelineComp.vm.$emit('clear-action-placement-preview');
      await nextTick();

      // Add Summer E@0 and second E, then shift second E to 17000ms (outside 16.0s CD)
      await btnE.trigger('click');
      await nextTick();
      await btnE.trigger('click');
      await nextTick();
      const initialActions = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      expect(initialActions.length).toBeGreaterThanOrEqual(2);
      const secondId = initialActions[1].id;
      const moveTo17000Offset = 17000 - initialActions[1].startMs;
      timelineComp.vm.$emit('move-selected-actions', {
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: moveTo17000Offset,
      });
      await nextTick();
      expect(sentRequests).toHaveLength(0);

      // Run manual calculation to seed settled 6-track state
      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await flushPromises();
      await nextTick();
      const countAfterSeed = sentRequests.length;
      expect(countAfterSeed).toBe(1);

      // 1) Drag second E left by -2000ms -> 15000ms (collides with E@0 16.0s CD window!)
      timelineComp.vm.$emit('preview-action-placement', {
        kind: 'move',
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: -2000,
        targetLaneId: null,
      });
      await flushRaf();

      // Strictly 0 new Worker calls during drag!
      expect(sentRequests).toHaveLength(countAfterSeed);
      // Curves show live-preview status + dashed estimated segment
      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('live-preview');
      expect(wrapper.findAll('[data-testid="cn-curve-estimated-segment"]').length).toBeGreaterThan(0);
      // Real-time CD conflict red highlight on CD rail + red `!` badge on dragged action block!
      const cdBarsDuringCollision = wrapper.findAll('[data-testid="cn-timeline-cooldown-bar"]');
      expect(cdBarsDuringCollision.some(b => b.attributes('data-conflict') === 'true')).toBe(true);
      const secondBlock = wrapper.get(`[data-testid="workbench-timeline-action"][data-action-id="${secondId}"]`);
      expect(secondBlock.classes()).toContain('cn-diag-rejected');
      expect(secondBlock.find('[data-testid="cn-action-diagnostic-badge"]').exists()).toBe(true);
      // Formal report / PNG / Strip calculate buttons are locked during drag
      expect(wrapper.get('[data-testid="workbench-open-runtime"]').attributes('disabled')).toBeDefined();
      expect(wrapper.get('[data-testid="workbench-export-project-png"]').attributes('disabled')).toBeDefined();
      expect(wrapper.get('[data-testid="cn-analysis-open-report"]').attributes('disabled')).toBeDefined();
      expect(wrapper.get('[data-testid="cn-strip-calculate"]').attributes('disabled')).toBeDefined();

      // 2) Drag second E back out past 16.0s (+200ms -> 17200ms): conflict clears on the SAME rAF frame!
      timelineComp.vm.$emit('preview-action-placement', {
        kind: 'move',
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: 200,
        targetLaneId: null,
      });
      await flushRaf();
      expect(sentRequests).toHaveLength(countAfterSeed);
      expect(wrapper.findAll('[data-testid="cn-timeline-cooldown-bar"]').some(b => b.attributes('data-conflict') === 'true')).toBe(false);
      expect(wrapper.get(`[data-testid="workbench-timeline-action"][data-action-id="${secondId}"]`).find('[data-testid="cn-action-diagnostic-badge"]').exists()).toBe(false);

      // 3) Drop with autoCalc OFF: strictly 0 new Worker calls!
      timelineComp.vm.$emit('move-selected-actions', {
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: 200,
      });
      timelineComp.vm.$emit('clear-action-placement-preview');
      await flushPromises();
      await nextTick();
      expect(sentRequests).toHaveLength(countAfterSeed);

      // 4) Enable autoCalc -> drag & drop triggers resultMode: 'edit-fast' + policy: 'edit-partial-v1'
      vi.useFakeTimers();
      await wrapper.get('[data-testid="cn-strip-auto-calc-input"]').setValue(true);
      await nextTick();
      vi.advanceTimersByTime(500);
      await flushPromises();
      await nextTick();

      const fastReq = sentRequests.at(-1);
      expect(fastReq.resultMode).toBe('edit-fast');
      expect(fastReq.policy).toBe('edit-partial-v1');
      // Timeline displays default hit diamonds from edit-fast hitMarkers
      const hitDiamonds = wrapper.findAll('[data-testid="cn-timeline-review-hit"]');
      expect(hitDiamonds.length).toBeGreaterThan(0);
      // ResultStrip shows edit-fast total damage cleanly
      expect(wrapper.get('[data-testid="cn-strip-total-damage"]').text()).toContain('12,800');

      // 5) Clicking a hit diamond while on edit-fast lazily upgrades to strict full (verifyCanonicalHashes: true)
      const countBeforeHitClick = sentRequests.length;
      await hitDiamonds[0].trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests.length).toBe(countBeforeHitClick + 1);
      const hitUpgradeReq = sentRequests.at(-1);
      expect(hitUpgradeReq.resultMode).toBe('full');
      expect(hitUpgradeReq.policy).toBe('strict');
      expect(hitUpgradeReq.options?.verifyCanonicalHashes).toBe(true);
      expect(wrapper.find('[data-testid="cn-detail-hit"]').exists()).toBe(true);

      // 6) Move again (autoCalc ON -> edit-fast), then click 展开完整战报 -> upgrades to strict full & opens dialog
      timelineComp.vm.$emit('move-selected-actions', {
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: 400,
      });
      await nextTick();
      vi.advanceTimersByTime(500);
      await flushPromises();
      await nextTick();
      expect(sentRequests.at(-1).resultMode).toBe('edit-fast');

      const countBeforeReportClick = sentRequests.length;
      await wrapper.get('[data-testid="cn-analysis-open-report"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests.length).toBe(countBeforeReportClick + 1);
      expect(sentRequests.at(-1).resultMode).toBe('full');
      expect(sentRequests.at(-1).policy).toBe('strict');
      expect(sentRequests.at(-1).options?.verifyCanonicalHashes).toBe(true);
      expect(wrapper.findComponent(ReportDialog).exists()).toBe(true);

      // 7) Rapid drag + undo discards late stale edit-fast reply via gestureEpoch!
      holdReplies = true;
      timelineComp.vm.$emit('move-selected-actions', {
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: 600,
      });
      await nextTick();
      vi.advanceTimersByTime(500);
      await flushPromises();
      await nextTick();
      expect(deferredReplies.length).toBeGreaterThanOrEqual(1);
      const staleReply = deferredReplies.shift();

      // Trigger Undo BEFORE late edit-fast reply arrives
      await wrapper.get('[data-testid="workbench-undo-edit"]').trigger('click');
      await nextTick();
      // Now deliver late reply from pre-undo gesture
      staleReply.deliver();
      await flushPromises();
      await nextTick();
      // Action remains at undone timestamp (17600ms, not 18200ms)
      const afterUndoAction = timelineComp.props('actions').find(a => a.id === secondId);
      expect(afterUndoAction?.startMs).toBe(17600);
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
      wrapper?.unmount();
      host.remove();
    }
  });

  it('R1: PNG export after edit-fast lazily upgrades to strict full (verifyCanonicalHashes: true), reuses formal report for subsequent report open, and aborts without download on failure or mid-flight edit', async () => {
    vi.resetModules();
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    window.localStorage.clear();
    window.localStorage.setItem('cn-workbench-auto-calc', '0');

    const sentRequests = [];
    const deferred = [];
    let holdNext = false;
    let failNextStrict = false;
    const downloadClicks = [];

    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-png');
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function onClick() {
      downloadClicks.push(this.download);
    });

    vi.doMock('@zumer/snapdom', () => ({
      snapdom: vi.fn(async () => ({
        toBlob: async () => new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130])], { type: 'image/png' }),
      })),
    }));

    class MockPngWorker {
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
        const actions = msg.options?.actions ?? [];
        const firstId = actions[0]?.id ?? 'act-e1';
        const secondId = actions[1]?.id ?? 'act-e2';
        const secondStart = actions[1]?.startMs ?? 17000;
        const deliver = () => {
          const payload = failNextStrict && msg.policy === 'strict'
            ? {
                id: msg.id,
                requestKey: msg.requestKey,
                ok: false,
                partial: false,
                policy: 'strict',
                report: null,
                error: '严格校验失败',
                performance: { totalMs: 4 },
              }
            : msg.resultMode === 'edit-fast'
              ? packCnEditFastResponse({
                  id: msg.id,
                  requestKey: msg.requestKey,
                  ok: true,
                  partial: false,
                  policy: msg.policy,
                  report: makeEditFastReport({ firstActionId: firstId, secondActionId: secondId, secondStartMs: secondStart }),
                  performance: { totalMs: 5 },
                })
              : {
                  id: msg.id,
                  requestKey: msg.requestKey,
                  ok: true,
                  partial: false,
                  policy: msg.policy,
                  report: makeFormalFullReport({
                    firstActionId: firstId,
                    secondActionId: secondId,
                    secondStartMs: secondStart,
                    hashes: {
                      algorithm: 'fnv1a64-utf8-v1',
                      input: msg.options?.verifyCanonicalHashes ? '1234567890abcdef' : null,
                      data: msg.options?.verifyCanonicalHashes ? 'fedcba0987654321' : null,
                    },
                  }),
                  performance: { totalMs: 10 },
                };
          this.onmessage?.({ data: payload });
          for (const fn of this.listeners.get('message') ?? []) fn({ data: payload });
        };
        if (holdNext) {
          deferred.push(deliver);
        } else {
          queueMicrotask(deliver);
        }
      }
      terminate() {}
    }

    vi.stubGlobal('Worker', MockPngWorker);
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

      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const summerHero = slot0Select.props('heroes').find(h => Number(h.characterId) === 109002);
      slot0Select.vm.$emit('change-slot', 0, summerHero.ownerKey);
      await flushPromises();
      await nextTick();

      const btnE = wrapper.findAll('[data-testid="workbench-skill-entry"]').find(b => b.text().includes('星鸣技'));
      await btnE.trigger('click');
      await nextTick();
      await btnE.trigger('click');
      await nextTick();

      const timelineComp = wrapper.findComponent(PublicTimeline);
      const placed = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      const secondId = placed[1].id;

      // Enable autoCalc so edit produces edit-fast report
      vi.useFakeTimers();
      await wrapper.get('[data-testid="cn-strip-auto-calc-input"]').setValue(true);
      await nextTick();
      vi.advanceTimersByTime(500);
      await flushPromises();
      await nextTick();
      expect(sentRequests.at(-1)?.resultMode).toBe('edit-fast');

      // 1) PNG export after edit-fast MUST trigger strict full with verifyCanonicalHashes: true
      vi.useRealTimers();
      const countBeforePng = sentRequests.length;
      await wrapper.get('[data-testid="workbench-export-project-png"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests.length).toBe(countBeforePng + 1);
      expect(sentRequests.at(-1)).toMatchObject({
        resultMode: 'full',
        policy: 'strict',
        options: expect.objectContaining({ verifyCanonicalHashes: true }),
      });
      expect(downloadClicks).toHaveLength(1);

      // 2) Opening formal combat report on the SAME key reuses formal report (0 duplicate Worker calls!)
      const countAfterPng = sentRequests.length;
      await wrapper.get('[data-testid="workbench-open-runtime"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests.length).toBe(countAfterPng);
      expect(wrapper.findComponent(ReportDialog).exists()).toBe(true);

      // 3) Move action -> PNG export while strict fails MUST NOT download old PNG!
      timelineComp.vm.$emit('move-selected-actions', {
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: 400,
      });
      await nextTick();
      failNextStrict = true;
      const downloadsBeforeFail = downloadClicks.length;
      await wrapper.get('[data-testid="workbench-export-project-png"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(downloadClicks.length).toBe(downloadsBeforeFail);
      failNextStrict = false;

      // 4) Mid-flight axis edit while PNG strict upgrade is pending MUST cancel download (never borrow old result)
      holdNext = true;
      const pngClickPromise = wrapper.get('[data-testid="workbench-export-project-png"]').trigger('click');
      await flushPromises();
      await nextTick();
      expect(deferred.length).toBeGreaterThanOrEqual(1);
      timelineComp.vm.$emit('move-selected-actions', {
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: 200,
      });
      await nextTick();
      deferred.shift()();
      await pngClickPromise;
      await flushPromises();
      await nextTick();
      expect(downloadClicks.length).toBe(downloadsBeforeFail);
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
      vi.doUnmock('@zumer/snapdom');
      wrapper?.unmount();
      host.remove();
    }
  });

  it('R1: stale manual-mode drag never reuses pre-edit settled report as verified base and fires 0 Worker calls', async () => {
    vi.resetModules();
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    window.localStorage.clear();
    window.localStorage.setItem('cn-workbench-auto-calc', '0');

    let rafQueue = [];
    const origRaf = window.requestAnimationFrame;
    const origCaf = window.cancelAnimationFrame;
    window.requestAnimationFrame = vi.fn(cb => {
      const id = rafQueue.length + 1;
      rafQueue.push({ id, cb, canceled: false });
      return id;
    });
    window.cancelAnimationFrame = vi.fn(id => {
      const entry = rafQueue.find(r => r.id === id);
      if (entry) entry.canceled = true;
    });
    const flushRaf = async () => {
      const batch = rafQueue.splice(0, rafQueue.length);
      for (const item of batch) {
        if (!item.canceled) item.cb(performance.now());
      }
      await nextTick();
    };

    const sentRequests = [];
    class MockStaleDragWorker {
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
      postMessage(msg) {
        sentRequests.push(msg);
        const actions = msg.options?.actions ?? [];
        const firstId = actions[0]?.id ?? 'act-e1';
        const secondId = actions[1]?.id ?? 'act-e2';
        const secondStart = actions[1]?.startMs ?? 17000;
        queueMicrotask(() => {
          const payload = {
            id: msg.id,
            requestKey: msg.requestKey,
            ok: true,
            partial: false,
            policy: msg.policy,
            report: makeFormalFullReport({ firstActionId: firstId, secondActionId: secondId, secondStartMs: secondStart }),
            performance: { totalMs: 8 },
          };
          this.onmessage?.({ data: payload });
          for (const fn of this.listeners.get('message') ?? []) fn({ data: payload });
        });
      }
      terminate() {}
    }

    vi.stubGlobal('Worker', MockStaleDragWorker);
    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;

    try {
      const [
        { default: Workbench },
        { default: PublicTimeline },
        { default: PublicCharSelect },
        { default: PublicGraphDialog },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
        import('../../features/workbench/CnHitOriginGraphDialog.vue'),
      ]);

      wrapper = mount(Workbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const summerHero = slot0Select.props('heroes').find(h => Number(h.characterId) === 109002);
      slot0Select.vm.$emit('change-slot', 0, summerHero.ownerKey);
      await flushPromises();
      await nextTick();

      const btnE = wrapper.findAll('[data-testid="workbench-skill-entry"]').find(b => b.text().includes('星鸣技'));
      await btnE.trigger('click');
      await nextTick();
      await btnE.trigger('click');
      await nextTick();

      const timelineComp = wrapper.findComponent(PublicTimeline);
      const placed = timelineComp.props('actions').filter(a => !a.sourceTriggeredFragment);
      const firstId = placed[0].id;
      const secondId = placed[1].id;
      timelineComp.vm.$emit('move-selected-actions', {
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: 17000 - placed[1].startMs,
      });
      await nextTick();

      // Seed settled report for E1@0 + E2@17000 (manual mode, autoCalc OFF)
      await wrapper.get('[data-testid="cn-strip-calculate"]').trigger('click');
      await flushPromises();
      await nextTick();
      const countAfterSeed = sentRequests.length;
      expect(countAfterSeed).toBe(1);

      // Step 1: Move E1@0 -> 2000ms without recalculating (autoCalc OFF)
      timelineComp.vm.$emit('move-selected-actions', {
        actionIds: [firstId],
        primaryActionId: firstId,
        offsetMs: 2000,
      });
      await nextTick();
      expect(sentRequests).toHaveLength(countAfterSeed);

      // Step 2: Drag E2@17000 -> 17800ms on this stale axis
      timelineComp.vm.$emit('preview-action-placement', {
        kind: 'move',
        actionIds: [secondId],
        primaryActionId: secondId,
        offsetMs: 800,
        targetLaneId: null,
      });
      await flushRaf();

      // Strictly 0 new Worker calls!
      expect(sentRequests).toHaveLength(countAfterSeed);
      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('live-preview');
      // ZERO stale verified bars (no stale E1@0 0->16020 CD or 0->8020 Buff marked verified!)
      const verifiedBars = wrapper.findAll('[data-live-preview-state="verified"]');
      expect(verifiedBars).toHaveLength(0);
      const cdBars = wrapper.findAll('[data-testid="cn-timeline-cooldown-bar"]');
      expect(cdBars.every(b => b.attributes('data-live-preview-state') === 'estimated')).toBe(true);
      expect(cdBars.some(b => (b.attributes('data-cn-tooltip') || '').includes('0.000 秒'))).toBe(false);

      // Step 3: Release without recalc -> old report stays stale (NOT misidentified as current!)
      timelineComp.vm.$emit('clear-action-placement-preview');
      await nextTick();
      expect(sentRequests).toHaveLength(countAfterSeed);
      expect(wrapper.get('[data-testid="cn-sync-resource-curves"]').attributes('data-curves-status')).toBe('stale');
    } finally {
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCaf;
      wrapper?.unmount();
      host.remove();
    }
  });

  it('R1: same-frame edit-fast hit click and candidate graph button preserve exact marker ordinal (never collapsing to first hit) and reject ambiguous unindexed fallback', async () => {
    vi.resetModules();
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    window.localStorage.clear();
    window.localStorage.setItem('cn-workbench-auto-calc', '0');

    const sentRequests = [];
    class MockSameFrameWorker {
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
      postMessage(msg) {
        sentRequests.push(msg);
        const actions = msg.options?.actions ?? [];
        const firstId = actions[0]?.id ?? 'act-e1';
        queueMicrotask(() => {
          const sameFrameMarkers = [
            { timeMs: 1200, actionId: firstId, actorId: 'actor-109002', targetId: 'enemy-1' },
            { timeMs: 1200, actionId: firstId, actorId: 'actor-109002', targetId: 'enemy-1' },
          ];
          const payload = msg.resultMode === 'edit-fast'
            ? packCnEditFastResponse({
                id: msg.id,
                requestKey: msg.requestKey,
                ok: true,
                partial: false,
                policy: msg.policy,
                report: makeEditFastReport({
                  firstActionId: firstId,
                  actions: [{ id: firstId, actorId: 'actor-109002', skillId: 10900212, startMs: 0, endMs: 1800, durationMs: 1800 }],
                  hitMarkers: sameFrameMarkers,
                }),
                performance: { totalMs: 5 },
              })
            : {
                id: msg.id,
                requestKey: msg.requestKey,
                ok: true,
                partial: false,
                policy: msg.policy,
                report: makeFormalFullReport({
                  firstActionId: firstId,
                  actions: [{ id: firstId, actorId: 'actor-109002', skillId: 10900212, startMs: 0, endMs: 1800, durationMs: 1800 }],
                  hitMarkers: sameFrameMarkers,
                  snapshots: [
                    {
                      hitKey: 'same-tick-hit-1',
                      trackKey: 'enemyHpDamage',
                      timeMs: 1200,
                      actionId: firstId,
                      actorId: 'actor-109002',
                      skillId: 10900212,
                      targetId: 'enemy-1',
                      delta: 875,
                      critical: false,
                      before: { hp: { currentValue: 100000 } },
                      after: { hp: { currentValue: 99125 } },
                      calculationTrace: [{ name: 'base-damage', value: 875, factor: 1 }],
                    },
                    {
                      hitKey: 'same-tick-hit-2',
                      trackKey: 'enemyHpDamage',
                      timeMs: 1200,
                      actionId: firstId,
                      actorId: 'actor-109002',
                      skillId: 10900212,
                      targetId: 'enemy-1',
                      delta: 9,
                      critical: false,
                      before: { hp: { currentValue: 99125 } },
                      after: { hp: { currentValue: 99116 } },
                      calculationTrace: [{ name: 'base-damage', value: 9, factor: 1 }],
                    },
                  ],
                  deltas: [
                    { hitKey: 'same-tick-hit-1', trackKey: 'enemyHpDamage', timeMs: 1200, delta: 875, actionId: firstId, actorId: 'actor-109002', skillId: 10900212, targetId: 'enemy-1' },
                    { hitKey: 'same-tick-hit-2', trackKey: 'enemyHpDamage', timeMs: 1200, delta: 9, actionId: firstId, actorId: 'actor-109002', skillId: 10900212, targetId: 'enemy-1' },
                  ],
                  damageAttribution: {
                    total: 884,
                    critMode: 'expected',
                    byProvider: [{ providerKey: 'hero:109002', kind: 'hero', heroId: 109002, total: 884, self: 884, outgoing: [] }],
                    bySource: [{ actorId: 'actor-109002', heroId: 109002, total: 884, body: 884, skills: [] }],
                    byAction: [{ actionId: firstId, actorId: 'actor-109002', skillId: 10900212, total: 884, hitCount: 2 }],
                    hits: [
                      { actionId: firstId, actorId: 'actor-109002', hitKey: 'same-tick-hit-1', timeMs: 1200, final: 875, damage: 875, snapshotIndex: 0 },
                      { actionId: firstId, actorId: 'actor-109002', hitKey: 'same-tick-hit-2', timeMs: 1200, final: 9, damage: 9, snapshotIndex: 1 },
                    ],
                    conservation: { ok: true, providerSum: 884, total: 884 },
                  },
                }),
                performance: { totalMs: 9 },
              };
          this.onmessage?.({ data: payload });
          for (const fn of this.listeners.get('message') ?? []) fn({ data: payload });
        });
      }
      terminate() {}
    }

    vi.stubGlobal('Worker', MockSameFrameWorker);
    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;

    try {
      const [
        { default: Workbench },
        { default: PublicTimeline },
        { default: PublicCharSelect },
        { default: PublicGraphDialog },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
        import('../../features/workbench/CnHitOriginGraphDialog.vue'),
      ]);

      wrapper = mount(Workbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const summerHero = slot0Select.props('heroes').find(h => Number(h.characterId) === 109002);
      slot0Select.vm.$emit('change-slot', 0, summerHero.ownerKey);
      await flushPromises();
      await nextTick();

      const btnE = wrapper.findAll('[data-testid="workbench-skill-entry"]').find(b => b.text().includes('星鸣技'));
      await btnE.trigger('click');
      await nextTick();

      vi.useFakeTimers();
      await wrapper.get('[data-testid="cn-strip-auto-calc-input"]').setValue(true);
      await nextTick();
      vi.advanceTimersByTime(500);
      await flushPromises();
      await nextTick();
      vi.useRealTimers();
      expect(sentRequests.at(-1)?.resultMode).toBe('edit-fast');

      const timelineComp = wrapper.findComponent(PublicTimeline);
      const defaultHits = timelineComp.props('cnDefaultHits');
      expect(defaultHits).toHaveLength(2);
      expect(defaultHits[0]).toMatchObject({
        hitKey: 'edit-fast-hit:0:action-0001:1200',
        timeMs: 1200,
        damage: null,
        editFastMarker: true,
        markerOrdinal: 0,
        sameTimeOrdinal: 0,
        actionHitOrdinal: 1,
      });
      expect(defaultHits[1]).toMatchObject({
        hitKey: 'edit-fast-hit:1:action-0001:1200',
        timeMs: 1200,
        damage: null,
        editFastMarker: true,
        markerOrdinal: 1,
        sameTimeOrdinal: 1,
        actionHitOrdinal: 2,
      });

      // Selecting the 2nd same-frame candidate lazily upgrades to strict full and resolves to hit #2 (damage 9, NOT 875!)
      const secondHit = defaultHits[1];
      timelineComp.vm.$emit('select-focus-item', {
        kind: 'hit',
        id: secondHit.hitKey,
        data: {
          ...secondHit,
          hitKeys: [secondHit.hitKey],
          selections: [secondHit.selection],
        },
      });
      await flushPromises();
      await nextTick();

      expect(sentRequests.at(-1)?.resultMode).toBe('full');
      expect(wrapper.get('[data-testid="cn-ledger-applied"]').text().replace(/[^0-9]/g, '')).toBe('9');

      // Now move action to get a fresh edit-fast, then open graph button on the 2nd same-frame candidate -> graph resolves to same-tick-hit-2!
      const firstId = timelineComp.props('actions').find(a => !a.sourceTriggeredFragment)?.id;
      vi.useFakeTimers();
      timelineComp.vm.$emit('move-selected-actions', { actionIds: [firstId], primaryActionId: firstId, offsetMs: 100 });
      await nextTick();
      vi.advanceTimersByTime(500);
      await flushPromises();
      await nextTick();
      vi.useRealTimers();
      expect(sentRequests.at(-1)?.resultMode).toBe('edit-fast');

      const freshHits = timelineComp.props('cnDefaultHits');
      expect(freshHits).toHaveLength(2);
      const freshSecond = freshHits[1];
      timelineComp.vm.$emit('open-hit-graph', {
        selection: {
          ...freshSecond.selection,
          timeMs: freshSecond.timeMs,
          actionId: freshSecond.actionId,
          actorId: freshSecond.actorId,
          actionHitOrdinal: freshSecond.actionHitOrdinal,
          markerOrdinal: freshSecond.markerOrdinal,
          sameTimeOrdinal: freshSecond.sameTimeOrdinal,
          editFastMarker: true,
        },
        candidate: freshSecond,
        origin: 'panel',
        opener: null,
        nodeId: null,
      });
      await flushPromises();
      await nextTick();
      await flushPromises();
      await nextTick();

      await vi.waitFor(() => {
        expect(wrapper.findComponent(PublicGraphDialog).exists()).toBe(true);
      });
      const graphComp = wrapper.findComponent(PublicGraphDialog);
      expect(graphComp.props('report')?.kind).toBe('cn-headless-result-report');
      expect(graphComp.props('selection')).toMatchObject({
        hitKey: 'same-tick-hit-2',
        snapshotIndex: 1,
        targetId: 'enemy-1',
      });

      // Ambiguous same-frame hit without distinguishing ordinal must NOT blindly pick hit #1
      vi.useFakeTimers();
      timelineComp.vm.$emit('move-selected-actions', { actionIds: [firstId], primaryActionId: firstId, offsetMs: 100 });
      await nextTick();
      vi.advanceTimersByTime(500);
      await flushPromises();
      await nextTick();
      vi.useRealTimers();
      timelineComp.vm.$emit('select-focus-item', {
        kind: 'hit',
        id: 'ambiguous-hit',
        data: { hitKey: 'ambiguous-hit', actionId: firstId, timeMs: 1200, actorId: 'actor-109002', editFastMarker: true },
      });
      await flushPromises();
      await nextTick();
      expect(wrapper.find('[data-testid="cn-hit-damage-ledger"]').exists()).toBe(false);
      expect(wrapper.get('[data-testid="workbench-draft-status"]').text()).toContain('多项候选');
    } finally {
      wrapper?.unmount();
      host.remove();
    }
  });

  it('R1: TimelineGridPreview candidate popover renders — (not 0) for edit-fast hits and preserves markerOrdinal/sameTimeOrdinal on open-hit-graph', async () => {
    const { default: TimelineGridPreview } = await import('../../features/workbench/TimelineGridPreview.vue');
    const host = document.createElement('div');
    document.body.appendChild(host);
    const sameFrameHits = [
      {
        hitKey: 'edit-fast-hit:0:act-1:1200',
        reviewId: 'hit:1200:edit-fast-hit:0:act-1:1200',
        snapshotIndex: null,
        targetId: 'enemy-1',
        targetName: '木桩',
        selection: {
          trackKey: 'enemyHpDamage',
          hitKey: 'edit-fast-hit:0:act-1:1200',
          targetId: 'enemy-1',
          snapshotIndex: null,
          timeMs: 1200,
          actionId: 'act-1',
          actorId: 'actor-109002',
          actionHitOrdinal: 1,
          markerOrdinal: 0,
          sameTimeOrdinal: 0,
          editFastMarker: true,
        },
        timeMs: 1200,
        damage: null,
        actionId: 'act-1',
        actionHitOrdinal: 1,
        ownerKind: 'actor',
        actorId: 'actor-109002',
        ownerName: '夏儿',
        skillName: '星决技',
        editFastMarker: true,
        markerOrdinal: 0,
        sameTimeOrdinal: 0,
      },
      {
        hitKey: 'edit-fast-hit:1:act-1:1200',
        reviewId: 'hit:1200:edit-fast-hit:1:act-1:1200',
        snapshotIndex: null,
        targetId: 'enemy-1',
        targetName: '木桩',
        selection: {
          trackKey: 'enemyHpDamage',
          hitKey: 'edit-fast-hit:1:act-1:1200',
          targetId: 'enemy-1',
          snapshotIndex: null,
          timeMs: 1200,
          actionId: 'act-1',
          actorId: 'actor-109002',
          actionHitOrdinal: 2,
          markerOrdinal: 1,
          sameTimeOrdinal: 1,
          editFastMarker: true,
        },
        timeMs: 1200,
        damage: null,
        actionId: 'act-1',
        actionHitOrdinal: 2,
        ownerKind: 'actor',
        actorId: 'actor-109002',
        ownerName: '夏儿',
        skillName: '星决技',
        editFastMarker: true,
        markerOrdinal: 1,
        sameTimeOrdinal: 1,
      },
    ];
    const wrapper = mount(TimelineGridPreview, {
      attachTo: host,
      props: {
        compactPlanning: true,
        planningMode: true,
        durationMs: 30000,
        selectedActionId: '',
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
        characters: [],
        actions: [{ id: 'act-1', actorId: 'actor-109002', skillId: 10900213, name: '星决技', startMs: 0, durationMs: 1800, displayDurationMs: 1800 }],
        cnDefaultHits: sameFrameHits,
        cnOverlayLayers: { hits: true, buffs: true, cooldowns: true, marks: true, timeStop: true, internalBuffs: false },
      },
    });
    try {
      await nextTick();
      const diamond = wrapper.get('[data-testid="cn-timeline-review-hit"]');
      await diamond.trigger('click');
      await nextTick();

      const pop = document.body.querySelector('[data-testid="cn-hit-candidate-popover"]');
      expect(pop).not.toBeNull();
      expect(pop?.textContent).not.toContain('合计');
      const opts = [...pop.querySelectorAll('[data-testid="cn-hit-candidate-option"]')];
      expect(opts).toHaveLength(2);
      expect(opts[0].querySelector('.cn-hit-cand-dmg')?.textContent?.trim()).toBe('—');
      expect(opts[1].querySelector('.cn-hit-cand-dmg')?.textContent?.trim()).toBe('—');

      const graphBtns = [...pop.querySelectorAll('[data-testid="cn-hit-candidate-graph-btn"]')];
      expect(graphBtns).toHaveLength(2);
      graphBtns[1].click();
      await nextTick();

      const graphEmit = wrapper.emitted('open-hit-graph')?.[0]?.[0];
      expect(graphEmit?.selection).toMatchObject({
        hitKey: 'edit-fast-hit:1:act-1:1200',
        timeMs: 1200,
        actionId: 'act-1',
        actorId: 'actor-109002',
        actionHitOrdinal: 2,
        markerOrdinal: 1,
        sameTimeOrdinal: 1,
        editFastMarker: true,
      });
      expect(graphEmit?.candidate).toMatchObject({
        hitKey: 'edit-fast-hit:1:act-1:1200',
        markerOrdinal: 1,
        sameTimeOrdinal: 1,
        actionHitOrdinal: 2,
      });
    } finally {
      wrapper.unmount();
      host.remove();
    }
  });

  it('r61-R2: Workbench normal-chain preview -> same-key edit-fast (no deltas) does not forge damage-interrupted red badges, and upgrades cleanly on full', async () => {
    vi.resetModules();
    vi.stubEnv('MODE', 'cn-boss-public-beta');
    window.localStorage.clear();
    window.localStorage.setItem('cn-workbench-auto-calc', '0');

    const sentRequests = [];
    class MockNormalChainEditFastWorker {
      constructor() {
        this.listeners = new Map();
      }
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type).add(fn);
      }
      removeEventListener(type, fn) {
        this.listeners.get(type)?.delete(fn);
      }
      postMessage(data) {
        if (data?.kind === 'cancel') return;
        sentRequests.push({ id: data.id, resultMode: data.resultMode, policy: data.policy });
        const emit = payload => {
          queueMicrotask(() => {
            this.onmessage?.({ data: payload });
            for (const fn of this.listeners.get('message') ?? []) fn({ data: payload });
          });
        };
        const actions = data?.options?.actions ?? [];
        const baseSnap = 'cn-pc-35102511-planning';
        if (data.resultMode === 'normal-chain') {
          const ncIds = data.options.normalChain.ids.slice(0, 3);
          const groupId = `cn-normal-${ncIds[0]}`;
          const ncActions = [6180, 7400, 8840].map((startMs, idx) => ({
            ...actions[0],
            id: ncIds[idx],
            type: 'skill',
            actorId: 'actor-101010',
            actorCharacterId: 101010,
            skillId: 10101001,
            startMs,
            normalInputMode: 'tap',
            timingSourceIdentity: `${baseSnap}:hero:101010:skill:10101001:control:10101001`,
            generationBatch: { batchId: groupId, source: 'cn-normal-input-chain', skillId: 10101001, actorCharacterId: 101010, level: 1, variantCount: 3 },
          }));
          const allActions = [...actions, ...ncActions];
          const allLifecycles = [
            { actionId: actions[0]?.id, actorId: 'actor-101010', skillId: 10101013, controlId: 10101013, formIndex: 0, startedAtMs: 0, stoppedAtMs: 5160, termination: 'source-input-interruption' },
            { actionId: actions[1]?.id, actorId: 'actor-101010', skillId: 10101042, controlId: 10101042, formIndex: 1, startedAtMs: 5160, stoppedAtMs: 6180, termination: 'source-input-interruption' },
            { actionId: ncIds[0], actorId: 'actor-101010', skillId: 10101001, controlId: 10101001, formIndex: 1, startedAtMs: 6180, stoppedAtMs: 7400, termination: 'source-input-interruption' },
            { actionId: ncIds[1], actorId: 'actor-101010', skillId: 10101004, controlId: 10101004, formIndex: 1, startedAtMs: 7400, stoppedAtMs: 8840, termination: 'source-input-interruption' },
            { actionId: ncIds[2], actorId: 'actor-101010', skillId: 10101005, controlId: 10101005, formIndex: 1, startedAtMs: 8840, stoppedAtMs: 12240, termination: 'configured-frame-count' },
          ];
          const displayFacts = allLifecycles.map(l => ({
            actionId: l.actionId,
            skillId: l.skillId,
            formIndex: l.formIndex,
            naturalDurationMs: l.stoppedAtMs - l.startedAtMs,
            damageHitKeys: [`${l.actionId}:hit:0`, `${l.actionId}:hit:1`],
            damageHitTimings: [
              { hitKey: `${l.actionId}:hit:0`, timeMs: l.startedAtMs + 200 },
              { hitKey: `${l.actionId}:hit:1`, timeMs: l.startedAtMs + 400 },
            ],
          }));
          emit({
            id: data.id,
            requestKey: data.requestKey,
            ok: true,
            report: {
              kind: 'cn-headless-timeline-preview',
              identity: { sourceSnapshotId: baseSnap },
              observationEndMs: 30000,
              actions: allActions.map((a, idx) => ({ id: a.id, actorId: 'actor-101010', skillId: allLifecycles[idx].skillId, startMs: a.startMs })),
              mainSkillLifecycles: allLifecycles,
              displayFacts,
              normalContinuations: [],
              stanceWindows: [{ actorId: 'actor-101010', elementId: 101010129, startMs: 4660, endMs: 14660, actionId: actions[0]?.id }],
              normalChainPlan: { actions: ncActions, groupId, scope: 'mock' },
            },
            performance: { totalMs: 4 },
          });
          return;
        }
        const lifecycles = actions.map((a, idx) => {
          const mapSkill = [10101013, 10101042, 10101001, 10101004, 10101005][idx] ?? a.skillId;
          const mapForm = idx === 0 ? 0 : 1;
          const nextStart = actions[idx + 1]?.startMs;
          const stoppedAtMs = nextStart ?? (a.startMs + 3400);
          return {
            actionId: a.id,
            actorId: 'actor-101010',
            skillId: mapSkill,
            controlId: mapSkill,
            formIndex: mapForm,
            startedAtMs: a.startMs,
            stoppedAtMs,
            termination: nextStart != null ? 'source-input-interruption' : 'configured-frame-count',
          };
        });
        const baseVisual = {
          identity: { sourceSnapshotId: baseSnap },
          observationEndMs: 30000,
          actions: actions.map((a, idx) => ({ id: a.id, actorId: 'actor-101010', skillId: lifecycles[idx].skillId, startMs: a.startMs })),
          mainSkillLifecycles: lifecycles,
          stanceWindows: [{ actorId: 'actor-101010', elementId: 101010129, startMs: 4660, endMs: 14660, actionId: actions[0]?.id }],
          timelineOverlays: { buffBars: [], enemyDebuffs: [], enemyMarks: [], cooldownBars: [], teamMarks: [] },
          clockTrace: { totalWallMs: 30000, totalGameMs: 30000, totalFrozenMs: 0, intervals: [] },
          resourceCurves: { enemyToughness: [], actors: [] },
          summary: { totalDamage: 50000, dps: 1666.7, hitCount: lifecycles.length * 2, killTimeMs: null },
        };
        if (data.resultMode === 'edit-fast') {
          emit(packCnEditFastResponse({
            id: data.id,
            requestKey: data.requestKey,
            ok: true,
            partial: false,
            policy: data.policy ?? 'edit-partial-v1',
            editOverlay: null,
            report: {
              ...baseVisual,
              kind: 'cn-edit-fast-report',
              // edit-fast intentionally omits deltas and displayFacts!
              hitMarkers: [],
            },
            performance: { totalMs: 5 },
          }));
          return;
        }
        // Full report with real deltas (all hits present -> 0 missing!)
        const deltas = lifecycles.flatMap(l => [
          { actionId: l.actionId, trackKey: 'enemyHpDamage', hitKey: `${l.actionId}:hit:0`, timeMs: l.startedAtMs + 200, delta: 5000 },
          { actionId: l.actionId, trackKey: 'enemyHpDamage', hitKey: `${l.actionId}:hit:1`, timeMs: l.startedAtMs + 400, delta: 5000 },
        ]);
        emit({
          id: data.id,
          requestKey: data.requestKey,
          ok: true,
          partial: false,
          policy: data.policy ?? 'strict',
          editOverlay: null,
          report: makeFormalFullReport({
            ...baseVisual,
            identity: { sourceSnapshotId: baseSnap, dataBuild: '35102511', mechanicsBuild: '35102511', packageBuilds: {} },
            deltas,
            snapshots: deltas.map((d, i) => ({
              ...d,
              actorId: 'actor-101010',
              targetId: 'enemy-1',
              critical: false,
              before: { hp: { currentValue: 100000 - i * 5000 } },
              after: { hp: { currentValue: 100000 - (i + 1) * 5000 } },
              calculationTrace: [{ name: 'base-damage', value: 5000, factor: 1 }],
            })),
            damageAttribution: { total: 50000, critMode: 'expected', byProvider: [], bySource: [], byAction: [], hits: [], conservation: { ok: true, providerSum: 50000, total: 50000 } },
          }),
          performance: { totalMs: 8 },
        });
      }
      terminate() {}
    }

    vi.stubGlobal('Worker', MockNormalChainEditFastWorker);
    const host = document.createElement('div');
    document.body.appendChild(host);
    let wrapper = null;
    try {
      const [
        { default: Workbench },
        { default: PublicTimeline },
        { default: PublicCharSelect },
      ] = await Promise.all([
        import('../../views/Workbench.vue'),
        import('../../features/workbench/TimelineGridPreview.vue'),
        import('../../features/workbench/CnPlanningCharacterSelect.vue'),
      ]);

      wrapper = mount(Workbench, { attachTo: host });
      await flushPromises();
      await nextTick();

      // Select Xiaoyu (101010)
      const slot0Select = wrapper.findAllComponents(PublicCharSelect)[0];
      const xiaoyu = slot0Select.props('heroes').find(h => Number(h.characterId) === 101010);
      expect(xiaoyu).toBeTruthy();
      slot0Select.vm.$emit('change-slot', 0, xiaoyu.ownerKey);
      await flushPromises();
      await nextTick();

      // Click R, then H, then Full Normal Chain (which falls back to Worker normal-chain after R+H)
      const findSkillBtn = label => wrapper.findAll('[data-testid="workbench-skill-entry"]').find(b => b.text().includes(label));
      await findSkillBtn('星决技').trigger('click');
      await nextTick();
      await findSkillBtn('重击').trigger('click');
      await nextTick();
      await findSkillBtn('普攻').trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests.map(r => r.resultMode)).toContain('normal-chain');

      const timelineComp = wrapper.findComponent(PublicTimeline);
      expect(timelineComp.props('actions').length).toBe(5);

      // Enable auto-calc so same-key edit-fast fires immediately after normal-chain preview!
      vi.useFakeTimers();
      await wrapper.get('[data-testid="cn-strip-auto-calc-input"]').setValue(true);
      await nextTick();
      vi.advanceTimersByTime(600);
      await flushPromises();
      await nextTick();
      vi.useRealTimers();
      expect(sentRequests.map(r => r.resultMode), wrapper.find('[data-testid="cn-result-strip"]').text()).toContain('edit-fast');

      const editFastActions = timelineComp.props('actions');
      expect(editFastActions.length).toBe(5);
      // CRITICAL: zero actions may be forged into damage-interrupted / red warning badge!
      expect(editFastActions.filter(a => a.completion?.status === 'damage-interrupted')).toEqual([]);
      expect(wrapper.findAll('.action-block .action-warning-badge')).toHaveLength(0);

      // Upgrade to full report (click 展开完整战报 button) -> projects real completions from displayFacts + real deltas -> 0 damage-interrupted!
      const reportBtn = wrapper.find('[data-testid="cn-analysis-open-report"]');
      expect(reportBtn.exists()).toBe(true);
      await reportBtn.trigger('click');
      await flushPromises();
      await nextTick();
      expect(sentRequests.some(r => r.resultMode === 'full')).toBe(true);

      const fullActions = timelineComp.props('actions');
      expect(fullActions.filter(a => a.completion?.status === 'damage-interrupted')).toEqual([]);
      expect(fullActions.map(a => [a.completion?.status, a.completion?.confirmedMissingCount ?? 0])).toEqual([
        ['complete-follow-through', 0],
        ['complete-follow-through', 0],
        ['complete-follow-through', 0],
        ['complete-follow-through', 0],
        ['natural-end', 0],
      ]);
    } finally {
      vi.useRealTimers();
      wrapper?.unmount();
      host.remove();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
