import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import mechanicsPackage from '../../data/generated/verified-combat-mechanics-package.json';
import TimelineOperationAxis from '../../features/workbench/TimelineOperationAxis.vue';
import {
  clearInstalledVerifiedCombatMechanicsPackage,
  installVerifiedCombatMechanicsPackage,
} from '../../data/verifiedCombatMechanicsPackage';

afterEach(() => {
  clearInstalledVerifiedCombatMechanicsPackage();
  document.body.innerHTML = '';
});

describe('TimelineOperationAxis', () => {
  it('renders semantic key caps and selects the source action', async () => {
    installVerifiedCombatMechanicsPackage(mechanicsPackage);
    const wrapper = mount(TimelineOperationAxis, {
      props: {
        actions: [
          {
            id: 'normal-a1',
            type: 'skill',
            actorId: 'actor-lilly',
            skillId: 10100301,
            actionKind: 'normal-attack',
            attackSequenceIndex: 1,
            name: 'A1',
            startMs: 500,
          },
          {
            id: 'skill-e',
            type: 'skill',
            actorId: 'actor-lilly',
            actionKind: 'star-skill',
            name: '星鸣技',
            startMs: 1000,
          },
        ],
        actors: [
          {
            id: 'actor-lilly',
            characterId: 101003,
            name: '莉莉',
          },
        ],
        durationMs: 3000,
        selectedActionId: 'normal-a1',
      },
    });
    const markers = wrapper.findAll(
      '[data-testid="workbench-timeline-operation-marker"]'
    );

    expect(markers).toHaveLength(2);
    expect(markers.map(marker => marker.text())).toEqual(['LMB', 'E']);
    expect(markers[0].classes()).toContain('selected');
    expect(markers[0].attributes('data-cn-tooltip')).toContain('A1｜LMB｜短按｜500 ms');
    expect(markers[0].attributes('title')).toBeUndefined();

    await markers[1].trigger('click');
    expect(wrapper.emitted('select-action')?.at(-1)?.[0]).toBe('skill-e');
  });

  it('renders compact mouse SVGs, 50/26/26px heights across 0.5x/1.25x/2.75x, independent hold bars, and accessible aria-labels (ImplCompactOperationAxis)', async () => {
    const actors = [{ id: 'actor-xiaoyu', characterId: 101010, name: '涂山小玉' }];
    const actions = [
      { id: 'a1', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A1', startMs: 0, durationMs: 360 },
      { id: 'a2', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A2', startMs: 360, durationMs: 620 },
      { id: 'a3', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A3', startMs: 980, durationMs: 800 },
      { id: 'a4', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A4', startMs: 1780, durationMs: 520 },
      { id: 'a5', type: 'skill', actionKind: 'normal-attack', actorId: 'actor-xiaoyu', name: 'A5', startMs: 2300, durationMs: 860 },
      { id: 'h1', type: 'skill', actionKind: 'charged-attack', actorId: 'actor-xiaoyu', name: '重击', startMs: 3160, durationMs: 1120 },
      { id: 'e1', type: 'skill', actionKind: 'star-skill', actorId: 'actor-xiaoyu', name: '星鸣技', startMs: 4280, durationMs: 1480 },
      { id: 'h2', type: 'skill', actionKind: 'charged-attack', actorId: 'actor-xiaoyu', name: '重击', startMs: 6020, chargeDurationMs: 420, durationMs: 1120 },
    ];
    const wrapper = mount(TimelineOperationAxis, {
      attachTo: document.body,
      props: {
        planningMode: true,
        compact: true,
        trackWidthPx: 360,
        actions,
        actors,
        durationMs: 30_000,
        selectedActionId: 'h2',
      },
    });
    await nextTick();

    const axis = wrapper.get('[data-testid="workbench-timeline-operation-axis"]');
    expect(axis.attributes('data-row-count')).toBe('2');
    expect(axis.attributes('style')).toContain('height: 50px');

    // Switch to 1.25x (900px): 1 row, 26px
    await wrapper.setProps({ trackWidthPx: 900 });
    expect(axis.attributes('data-row-count')).toBe('1');
    expect(axis.attributes('style')).toContain('height: 26px');
    expect(axis.attributes('data-density-mode')).toBe('dense');

    // Mouse SVGs have aria-hidden="true" while displayLabel remains readable via .sr-only
    const a1Btn = wrapper.get('[data-input-action-id="a1"]');
    expect(a1Btn.find('svg').attributes('aria-hidden')).toBe('true');
    expect(a1Btn.text()).toBe('LMB');
    expect(a1Btn.attributes('aria-label')).toContain('鼠标左键 LMB，短按，A1，0 ms');

    // Unknown hold h1 has NO has-hold-interval and reads "持续时间未确认"
    const h1Btn = wrapper.get('[data-input-action-id="h1"]');
    expect(h1Btn.classes()).not.toContain('has-hold-interval');
    expect(h1Btn.attributes('aria-label')).toBe('鼠标左键 LMB，长按，重击，3160 ms，持续时间未确认');
    expect(h1Btn.text()).toBe('LMB (Hold)');

    // Known hold h2 (420ms) has has-hold-interval and renders a dedicated 12.6px hold bar (selected)
    const h2Btn = wrapper.get('[data-input-action-id="h2"]');
    expect(h2Btn.classes()).toContain('has-hold-interval');
    expect(h2Btn.attributes('aria-label')).toContain('6020 ms 至 6440 ms');
    const holdBars = wrapper.findAll('[data-testid="workbench-timeline-operation-hold-bar"]');
    expect(holdBars).toHaveLength(1);
    expect(Number(holdBars[0].attributes('data-interval-width-px'))).toBeCloseTo(12.6, 5);
    expect(holdBars[0].classes()).toContain('selected');

    // Switch to 2.75x (1980px): 1 row, 26px, normal 14px density
    await wrapper.setProps({ trackWidthPx: 1980 });
    expect(axis.attributes('data-row-count')).toBe('1');
    expect(axis.attributes('style')).toContain('height: 26px');
    expect(axis.attributes('data-density-mode')).toBe('normal');
    expect(Number(wrapper.get('[data-testid="workbench-timeline-operation-hold-bar"]').attributes('data-interval-width-px'))).toBeCloseTo(27.72, 5);

    wrapper.unmount();
  });

  it('opens a selectable item popover from conflict clusters without auto-selecting and restores focus on Esc', async () => {
    const actions = [
      { id: 't1', type: 'skill', actionKind: 'normal-attack', name: 'A1', startMs: 0 },
      { id: 't2', type: 'skill', actionKind: 'normal-attack', name: 'A2', startMs: 120 },
      { id: 't3', type: 'skill', actionKind: 'normal-attack', name: 'A3', startMs: 240 },
    ];
    const wrapper = mount(TimelineOperationAxis, {
      attachTo: document.body,
      props: {
        planningMode: true,
        compact: true,
        trackWidthPx: 900,
        actions,
        actors: [{ id: 'a', characterId: 101010, name: '小玉' }],
        durationMs: 30_000,
      },
    });
    await nextTick();

    const clusterBtn = wrapper.get('[data-testid="workbench-timeline-operation-cluster"]');
    expect(clusterBtn.text()).toBe('×3');
    await clusterBtn.trigger('click');
    await nextTick();

    // Clicking cluster opens list WITHOUT auto-selecting item 0
    expect(wrapper.emitted('select-action')).toBeUndefined();
    const popover = document.body.querySelector('[data-testid="workbench-timeline-operation-popover"]');
    expect(popover).toBeTruthy();
    const items = [...popover.querySelectorAll('[data-testid="workbench-timeline-operation-popover-item"]')];
    expect(items).toHaveLength(3);
    expect(items.map(el => el.getAttribute('data-action-id'))).toEqual(['t1', 't2', 't3']);

    // Pressing Esc closes popover and returns focus to cluster button
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();
    expect(document.body.querySelector('[data-testid="workbench-timeline-operation-popover"]')).toBeNull();
    expect(document.activeElement).toBe(clusterBtn.element);

    // Re-open and select 2nd item
    await clusterBtn.trigger('click');
    await nextTick();
    const reopenedItems = [...document.body.querySelectorAll('[data-testid="workbench-timeline-operation-popover-item"]')];
    reopenedItems[1].click();
    await nextTick();
    expect(wrapper.emitted('select-action')?.at(-1)).toEqual(['t2']);
    expect(document.body.querySelector('[data-testid="workbench-timeline-operation-popover"]')).toBeNull();

    wrapper.unmount();
  });

  it('freezes axis height during drag gestures and enforces CSS dark-mode & non-blocking hold-bar hygiene', async () => {
    const baseActions = [
      { id: 'a1', type: 'skill', actionKind: 'normal-attack', name: 'A1', startMs: 0 },
      { id: 'a2', type: 'skill', actionKind: 'normal-attack', name: 'A2', startMs: 2000 },
    ];
    const wrapper = mount(TimelineOperationAxis, {
      attachTo: document.body,
      props: {
        planningMode: true,
        compact: true,
        freezeHeight: false,
        trackWidthPx: 900,
        actions: baseActions,
        actors: [{ id: 'a', characterId: 101010, name: '小玉' }],
        durationMs: 30_000,
      },
    });
    await nextTick();

    const axis = wrapper.get('[data-testid="workbench-timeline-operation-axis"]');
    expect(axis.attributes('style')).toContain('height: 26px');

    // Freeze height AND move a2 on top of a1 in the SAME setProps tick (first-frame drag repro)
    await wrapper.setProps({
      freezeHeight: true,
      actions: [
        { id: 'a1', type: 'skill', actionKind: 'normal-attack', name: 'A1', startMs: 0 },
        { id: 'a2', type: 'skill', actionKind: 'normal-attack', name: 'A2', startMs: 100 },
      ],
    });
    await nextTick();
    expect(axis.attributes('data-row-count')).toBe('1');
    expect(axis.attributes('style')).toContain('height: 26px');
    expect(wrapper.findAll('[data-testid="workbench-timeline-operation-cluster"]')).toHaveLength(1);

    // Releasing freezeHeight on commit expands naturally to 2 rows (50px)
    await wrapper.setProps({ freezeHeight: false });
    await nextTick();
    expect(axis.attributes('data-row-count')).toBe('2');
    expect(axis.attributes('style')).toContain('height: 50px');

    wrapper.unmount();

    const fs = await import('node:fs');
    const path = await import('node:path');
    const sfc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/workbench/TimelineOperationAxis.vue'),
      'utf8'
    );
    expect(sfc).not.toMatch(/:global\(\[data-theme='dark'\]\)\s+\./);
    expect(sfc).toMatch(/\.timeline-operation-hold-bar\s*\{[^}]*pointer-events:\s*none/);
  });

  it('live-syncs open popover data-theme across dark -> light -> dark host toggles while preserving Esc focus (FixCompactOperationAxisLiveState)', async () => {
    const host = document.createElement('div');
    host.setAttribute('data-theme', 'dark');
    document.body.appendChild(host);
    const trigger = document.createElement('button');
    trigger.type = 'button';
    host.appendChild(trigger);

    const wrapper = mount(TimelineOperationAxis, {
      attachTo: host,
      props: {
        planningMode: true,
        compact: true,
        trackWidthPx: 900,
        actions: [
          { id: 'e1', type: 'skill', actionKind: 'star-skill', name: '星鸣技', startMs: 0 },
          { id: 'r1', type: 'skill', actionKind: 'ultimate', name: '星决技', startMs: 2000 },
        ],
        actors: [{ id: 'a', characterId: 101010, name: '小玉' }],
        durationMs: 30_000,
      },
    });
    await nextTick();

    wrapper.vm.openAllInputsPopover(trigger);
    await nextTick();
    const popover = document.body.querySelector('[data-testid="workbench-timeline-operation-popover"]');
    expect(popover).toBeTruthy();
    expect(popover.getAttribute('data-theme')).toBe('dark');

    // Toggle host from dark -> light while popover stays open
    host.setAttribute('data-theme', 'light');
    await nextTick();
    await nextTick();
    expect(popover.getAttribute('data-theme')).toBe('light');

    // Toggle back light -> dark while popover stays open
    host.setAttribute('data-theme', 'dark');
    await nextTick();
    await nextTick();
    expect(popover.getAttribute('data-theme')).toBe('dark');

    // Esc still closes and returns focus to trigger
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();
    expect(document.body.querySelector('[data-testid="workbench-timeline-operation-popover"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    wrapper.unmount();
  });

  it('renders visible in-track short leader lines pointing to exact anchorLeftPx for both end-clamped markers and clusters (FixCompactOperationEndAccess)', async () => {
    const wrapper = mount(TimelineOperationAxis, {
      attachTo: document.body,
      props: {
        planningMode: true,
        compact: true,
        trackWidthPx: 720,
        durationMs: 30_000,
        actors: [{ id: 'a', characterId: 101010, name: '小玉' }],
        actions: [
          { id: 'e0', type: 'skill', actionKind: 'star-skill', name: '星鸣技', startMs: 0 },
          { id: 'r-end', type: 'skill', actionKind: 'ultimate', name: '星决技', startMs: 29_980 },
        ],
      },
    });
    await nextTick();

    const rBtn = wrapper.get('[data-testid="workbench-timeline-operation-marker"][data-input-action-id="r-end"]');
    expect(rBtn.attributes('style')).toContain('left: 696px');
    expect(rBtn.attributes('style')).toContain('width: 24px');

    const leader = wrapper.get('[data-testid="workbench-timeline-operation-leader"]');
    const fromX = Number(leader.attributes('data-leader-from-px'));
    const toX = Number(leader.attributes('data-leader-to-px'));
    expect(fromX).toBeCloseTo(715.52, 2);
    expect(toX).toBeCloseTo(719.52, 2);
    expect(fromX).toBeLessThan(toX);
    expect(toX).toBeLessThanOrEqual(720);

    // Same visible in-track leader check for an end-clamped cluster at 29980ms
    await wrapper.setProps({
      actions: [
        { id: 'b1', type: 'skill', actionKind: 'normal-attack', name: 'A1', startMs: 29_980 },
        { id: 'b2', type: 'skill', actionKind: 'normal-attack', name: 'A2', startMs: 29_980 },
        { id: 'b3', type: 'skill', actionKind: 'normal-attack', name: 'A3', startMs: 29_980 },
      ],
    });
    await nextTick();
    expect(wrapper.findAll('[data-testid="workbench-timeline-operation-cluster"]')).toHaveLength(1);
    const clusterLeader = wrapper.get('[data-testid="workbench-timeline-operation-leader"]');
    expect(Number(clusterLeader.attributes('data-leader-from-px'))).toBeCloseTo(715.52, 2);
    expect(Number(clusterLeader.attributes('data-leader-to-px'))).toBeCloseTo(719.52, 2);
    expect(Number(clusterLeader.attributes('data-leader-to-px'))).toBeLessThanOrEqual(720);

    wrapper.unmount();
  });

  it('T1-C: distinguishes auto-full-charge y=20..22 hold bars from declared holds and never fabricates unresolved holds', async () => {
    const wrapper = mount(TimelineOperationAxis, {
      attachTo: document.body,
      props: {
        planningMode: true,
        compact: true,
        trackWidthPx: 900,
        durationMs: 30_000,
        actors: [
          { id: 'actor-108003', characterId: 108003, name: '米蒂' },
          { id: 'actor-199003', characterId: 199003, name: '诺诺' },
          { id: 'actor-101010', characterId: 101010, name: '涂山小玉' },
        ],
        actions: [
          {
            id: 'mitty-auto-h',
            type: 'skill',
            actorId: 'actor-108003',
            skillId: 10800310,
            inputSkillId: 10800310,
            actionKind: 'charged-attack',
            inputActionKind: 'charged-attack',
            name: '重击',
            startMs: 0,
            chargeDurationMs: null,
            effectiveHoldDurationMs: 1120,
            effectiveHoldEvidence: {
              inputActionId: 'mitty-auto-h',
              actorId: 'actor-108003',
              inputSkillId: 10800310,
              inputStartMs: 0,
              source: 'source-release',
            },
            timing: { status: 'computed' },
          },
          {
            id: 'nono-declared-h',
            type: 'skill',
            actorId: 'actor-199003',
            skillId: 19900310,
            inputSkillId: 19900310,
            actionKind: 'charged-attack',
            inputActionKind: 'charged-attack',
            name: '重击',
            startMs: 4000,
            chargeDurationMs: 600,
            timing: { status: 'computed' },
          },
          {
            id: 'xiaoyu-unproved-h',
            type: 'skill',
            actorId: 'actor-101010',
            skillId: 10101010,
            inputSkillId: 10101010,
            actionKind: 'charged-attack',
            inputActionKind: 'charged-attack',
            name: '重击',
            startMs: 8000,
            chargeDurationMs: null,
            effectiveHoldDurationMs: null,
            timing: { status: 'computed' },
          },
        ],
      },
    });
    try {
      await nextTick();
      const holdBars = wrapper.findAll('[data-testid="workbench-timeline-operation-hold-bar"]');
      expect(holdBars).toHaveLength(2);

      const autoBar = wrapper.get('[data-testid="workbench-timeline-operation-hold-bar"][data-action-id="mitty-auto-h"]');
      expect(autoBar.attributes('data-hold-source')).toBe('auto-full-charge');
      expect(autoBar.classes()).toContain('is-auto-full-charge');
      expect(autoBar.attributes('style')).toContain('top: 21px');
      expect(autoBar.attributes('style')).toContain('height: 2px');
      expect(Number(autoBar.attributes('data-interval-width-px'))).toBeCloseTo((1120 / 30000) * 900, 3);

      const declaredBar = wrapper.get('[data-testid="workbench-timeline-operation-hold-bar"][data-action-id="nono-declared-h"]');
      expect(declaredBar.attributes('data-hold-source')).toBe('declared');
      expect(declaredBar.classes()).toContain('is-declared-hold');

      // Xiaoyu has NO hold bar fabricated
      expect(wrapper.find('[data-testid="workbench-timeline-operation-hold-bar"][data-action-id="xiaoyu-unproved-h"]').exists()).toBe(false);

      const autoMarker = wrapper.get('[data-testid="workbench-timeline-operation-marker"][data-input-action-id="mitty-auto-h"]');
      expect(autoMarker.attributes('data-hold-source')).toBe('auto-full-charge');
      expect(autoMarker.attributes('data-cn-tooltip')).toContain('自动满蓄');
      expect(autoMarker.attributes('data-cn-tooltip')).toContain('1120 ms');

      const declaredMarker = wrapper.get('[data-testid="workbench-timeline-operation-marker"][data-input-action-id="nono-declared-h"]');
      expect(declaredMarker.attributes('data-hold-source')).toBe('declared');
      expect(declaredMarker.attributes('data-cn-tooltip')).toContain('手动蓄力');
      expect(declaredMarker.attributes('data-cn-tooltip')).toContain('600 ms');

      const unprovedMarker = wrapper.get('[data-testid="workbench-timeline-operation-marker"][data-input-action-id="xiaoyu-unproved-h"]');
      expect(unprovedMarker.attributes('data-hold-source')).toBe('');
      expect(unprovedMarker.attributes('data-cn-tooltip')).toContain('持续时间未确认');

      // Popover list also distinguishes 自动满蓄 vs 手动蓄力
      wrapper.vm.openAllInputsPopover(autoMarker.element);
      await nextTick();
      const popover = document.body.querySelector('[data-testid="workbench-timeline-operation-popover"]');
      expect(popover.textContent).toContain('自动满蓄');
      expect(popover.textContent).toContain('手动蓄力');
      expect(popover.textContent).toContain('时长未确认');
    } finally {
      wrapper.unmount();
    }
  });
});
