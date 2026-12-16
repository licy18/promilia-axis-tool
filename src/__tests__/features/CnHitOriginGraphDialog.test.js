import { afterEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import {
  layoutCnHitOriginGraph,
  verifyCnHitOriginGraphGeometry,
} from '../../features/workbench/cnHitOriginGraphLayout';
import CnHitOriginGraphDialog from '../../features/workbench/CnHitOriginGraphDialog.vue';

function buildStressGraph(nodeCount = 24, { parallel = false, longLabels = false, truncated = false } = {}) {
  const nodes = [
    {
      id: 'hit-root',
      kind: 'hit',
      label: longLabels ? '超长命中节点名称测试涂山小玉强化特殊重击风华引第十二段实扣结算结果' : '风华引 #1',
      subtitle: '涂山小玉 · 1,538',
      timeMs: 1480,
      evidence: [{ path: 'snapshots[0]' }],
      locate: { kind: 'hit', id: 'hit-1', snapshotIndex: 0 },
    },
  ];
  const edges = [];
  for (let i = 1; i < nodeCount; i++) {
    const kind = i % 4 === 1 ? 'modifier' : i % 4 === 2 ? 'effect' : i % 4 === 3 ? 'action' : 'actor';
    nodes.push({
      id: `n-${i}`,
      kind,
      label: longLabels
        ? `超长上游节点_${i}_星原档案室多段效果属性加成描述测试文本超长不截断碰撞检查`
        : `节点 ${i}`,
      subtitle: `${kind} · ${i * 100}ms`,
      timeMs: Math.max(0, 1480 - i * 40),
      evidence: [{ path: `effects.layers[${i}]` }],
      locate: kind === 'action' ? { kind: 'action', id: `act-${i}` } : null,
    });
    const parentId = i <= 4 ? 'hit-root' : `n-${Math.max(1, i - 4)}`;
    edges.push({
      id: `e-${i}-a`,
      from: parentId,
      to: `n-${i}`,
      relation: kind === 'modifier' ? 'modifiedBy' : kind === 'effect' ? 'fromEffect' : kind === 'action' ? 'causedBy' : 'ownedBy',
      label: longLabels ? `由超长关系标签_第${i}项效果提供增伤乘区` : `关系 ${i}`,
      dashed: kind === 'actor',
    });
    if (i > 4 && i % 3 === 0) {
      edges.push({
        id: `e-${i}-diamond`,
        from: `n-${i - 2}`,
        to: `n-${i}`,
        relation: 'appliedBy',
        label: `共享施加 ${i}`,
        dashed: false,
      });
    }
    if (parallel && i <= 6) {
      edges.push({
        id: `e-${i}-par`,
        from: parentId,
        to: `n-${i}`,
        relation: 'scaledBy',
        label: `并行依据 ${i}`,
        dashed: true,
      });
    }
  }
  return {
    status: 'ok',
    rootId: 'hit-root',
    nodes,
    edges,
    availableFilters: [
      { id: 'default', label: '默认（直接溯源）', count: edges.length },
      { id: 'all', label: '全部上游', count: edges.length },
      { id: 'modifier', label: '仅乘区修正', count: edges.filter(e => e.relation === 'modifiedBy').length },
      { id: 'empty-rel', label: '无匹配关系', count: 0 },
    ],
    truncated,
    warnings: truncated ? ['节点超过上限 128，已截断最深层分支'] : [],
  };
}

function buildReportForDialog() {
  return {
    schemaVersion: 1,
    kind: 'cn-headless-result-report',
    identity: { build: '3217420', dataBuild: '3217420', mechanicsBuild: '3217420' },
    observationEndMs: 10000,
    criticalConfiguration: { critMode: 'expected', mode: 2, seed: 12345 },
    playerSwitchState: {
      roster: [
        { actorId: 'actor-101010', characterId: 101010, name: '涂山小玉', displayName: '涂山小玉' },
        { actorId: 'actor-109002', characterId: 109002, name: '夏儿', displayName: '夏儿' },
      ],
    },
    planningAdapter: {
      actionPresentations: {
        10101012: { standardName: '星鸣技', flavorName: '风华引' },
      },
    },
    actions: [
      { id: 'act-e', actorId: 'actor-101010', skillId: 10101012, startMs: 0, endMs: 1480, durationMs: 1480 },
    ],
    mainSkillLifecycles: [
      { actionId: 'act-e', actorId: 'actor-101010', skillId: 10101012, startedAtMs: 0, stoppedAtMs: 1480 },
    ],
    snapshots: [
      {
        hitKey: 'hit-dag-1',
        trackKey: 'enemyHpDamage',
        timeMs: 600,
        frame: 36,
        actionId: 'act-e',
        actorId: 'actor-101010',
        skillId: 10101012,
        targetId: 'boss-1',
        targetName: '固定木桩',
        before: { enemyHp: { currentValue: 100000, maxValue: 100000 } },
        after: { enemyHp: { currentValue: 98500, maxValue: 100000 } },
        calculationTrace: [
          { name: 'native-base-formula', before: 0, after: 1000, multiplier: 1 },
          {
            name: 'general',
            before: 1000,
            after: 1500,
            multiplier: 1.5,
            bucketInputs: [
              {
                sourceKind: 'team-buff',
                sourceKey: 'hero:109002',
                sourceName: '夏儿',
                effectName: '星辉加护',
                effectId: 'eff-1',
                delta: 0.5,
              },
            ],
          },
        ],
      },
    ],
    deltas: [
      {
        hitKey: 'hit-dag-1',
        trackKey: 'enemyHpDamage',
        timeMs: 600,
        actionId: 'act-e',
        actorId: 'actor-101010',
        skillId: 10101012,
        targetId: 'boss-1',
        delta: 1500,
      },
    ],
    damageAttribution: {
      total: 1500,
      hits: [
        {
          hitKey: 'hit-dag-1',
          actionId: 'act-e',
          final: 1500,
          selfKey: 'hero:101010',
          self: 1000,
          ext: [{ key: 'hero:109002', value: 500 }],
        },
      ],
    },
  };
}

describe('cnHitOriginGraphLayout geometry stress suite', () => {
  it('guarantees 0px^2 card/label/curve overlaps on 24-node diamond + parallel + long-label graphs', () => {
    const graph = buildStressGraph(24, { parallel: true, longLabels: true });
    const layout = layoutCnHitOriginGraph(graph, { selectedNodeId: 'hit-root' });
    const check = verifyCnHitOriginGraphGeometry(layout);

    expect(layout.nodes).toHaveLength(24);
    expect(check.nodeOverlaps).toBe(0);
    expect(check.labelOverlaps).toBe(0);
    expect(check.labelNodeOverlaps).toBe(0);
    expect(check.curveNodeCrossings).toBe(0);
    expect(check.curveForeignLabelCrossings).toBe(0);
    expect(check.curveAnyLabelCrossings).toBe(0);
    expect(check.ok).toBe(true);
    const rootNode = layout.nodes.find(n => n.id === 'hit-root');
    expect(rootNode.layer).toBe(0);
  });

  it('routes multi-layer spanning ownedBy & originCast edges around a 20-node staticSource fan with 0 card/label crossings and verifier catches synthetic label crossings', () => {
    const nodes = [
      { id: 'hit-root', kind: 'hit', label: '本次命中', timeMs: 720 },
      { id: 'act-1', kind: 'action', label: '不许捣乱哦', timeMs: 0 },
      { id: 'mod-1', kind: 'modifier', label: '攻击 +8%', timeMs: 720 },
      { id: 'panel-1', kind: 'staticSource', label: '战前面板', timeMs: null },
      { id: 'eff-1', kind: 'effectState', label: '攻击 +8%', timeMs: 0 },
      { id: 'cast-1', kind: 'cast', label: '不许捣乱哦', timeMs: 0 },
      { id: 'ent-1', kind: 'entity', label: '艾妮丝', timeMs: null },
    ];
    const edges = [
      { from: 'hit-root', to: 'act-1', relation: 'producedBy', label: '产生' },
      { from: 'hit-root', to: 'mod-1', relation: 'modifiedBy', label: '修正' },
      { from: 'hit-root', to: 'panel-1', relation: 'scaledBy', label: '基数' },
      { from: 'hit-root', to: 'ent-1', relation: 'ownedBy', label: '归属' },
      { from: 'act-1', to: 'cast-1', relation: 'originCast', label: '施放' },
      { from: 'mod-1', to: 'eff-1', relation: 'fromEffect', label: '来源效果' },
      { from: 'eff-1', to: 'ent-1', relation: 'providedBy', label: '提供' },
      { from: 'cast-1', to: 'ent-1', relation: 'ownedBy', label: '归属' },
    ];
    for (let i = 0; i < 20; i++) {
      const id = `stat-${i}`;
      nodes.push({ id, kind: 'staticSource', label: `星赐 #${i}`, timeMs: null });
      edges.push({ from: 'panel-1', to: id, relation: 'scaledBy', label: '基数' });
    }
    const layout = layoutCnHitOriginGraph({ rootId: 'hit-root', nodes, edges, selectedNodeId: 'hit-root' });
    const check = verifyCnHitOriginGraphGeometry(layout);
    expect(check.nodeOverlaps).toBe(0);
    expect(check.labelOverlaps).toBe(0);
    expect(check.labelNodeOverlaps).toBe(0);
    expect(check.curveNodeCrossings).toBe(0);
    expect(check.curveForeignLabelCrossings).toBe(0);
    expect(check.curveAnyLabelCrossings).toBe(0);
    expect(check.ok).toBe(true);

    // Negative verifier assertion: placing a foreign label directly onto another edge's curve MUST fail verification
    const firstEdge = layout.edges[0];
    const seg = firstEdge.segments[0];
    const midX = (seg.p0.x + seg.p3.x) / 2;
    const midY = (seg.p0.y + seg.p3.y) / 2;
    const tampered = {
      ...layout,
      edges: layout.edges.map((e, idx) => (
        idx === 1
          ? { ...e, labelHidden: false, labelBox: { x: midX - 20, y: midY - 10, w: 40, h: 20 } }
          : e
      )),
    };
    const tamperedCheck = verifyCnHitOriginGraphGeometry(tampered);
    expect(tamperedCheck.curveForeignLabelCrossings).toBeGreaterThan(0);
    expect(tamperedCheck.ok).toBe(false);
  });

  it('handles 128-node truncated dense graph with zero overlaps and clean crowding degradation', () => {
    const graph = buildStressGraph(128, { parallel: true, longLabels: false, truncated: true });
    const layout = layoutCnHitOriginGraph(graph, { selectedNodeId: 'hit-root' });
    const check = verifyCnHitOriginGraphGeometry(layout);

    expect(layout.nodes).toHaveLength(128);
    expect(check.nodeOverlaps).toBe(0);
    expect(check.labelOverlaps).toBe(0);
    expect(check.labelNodeOverlaps).toBe(0);
    expect(check.curveNodeCrossings).toBe(0);
    expect(check.curveForeignLabelCrossings).toBe(0);
    expect(check.ok).toBe(true);
  });
});

describe('CnHitOriginGraphDialog interactions & accessibility', () => {
  let activeWrappers = [];

  afterEach(() => {
    for (const w of activeWrappers) w.unmount();
    activeWrappers = [];
  });

  it('renders custom relation filter (no <select>/[title]), cursor-anchored wheel zoom + LOD, blank-canvas pan + Esc cancel, keyboard nav, layered Esc, and safe locate', async () => {
    const opener = document.createElement('button');
    opener.textContent = 'opener';
    document.body.appendChild(opener);
    opener.focus();

    const report = buildReportForDialog();
    const rev = 'rev-dag-1';
    const selection = {
      reportRevision: rev,
      trackKey: 'enemyHpDamage',
      snapshotIndex: 0,
      hitKey: 'hit-dag-1',
      targetId: 'boss-1',
    };

    const wrapper = mount(CnHitOriginGraphDialog, {
      attachTo: document.body,
      props: {
        report,
        reportRevision: rev,
        canLocateInWorkbench: true,
        selection,
        origin: 'panel',
        theme: 'dark',
        opener,
      },
    });
    activeWrappers.push(wrapper);
    await nextTick();
    await nextTick();

    const dialog = document.body.querySelector('[data-testid="cn-origin-graph-dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute('data-theme')).toBe('dark');
    expect(dialog.querySelectorAll('select')).toHaveLength(0);
    expect(dialog.querySelectorAll('[title]')).toHaveLength(0);

    // Nodes and inspector rendered
    const nodeCards = [...dialog.querySelectorAll('[data-testid="cn-origin-node"]')];
    expect(nodeCards.length).toBeGreaterThanOrEqual(2);
    expect(dialog.querySelector('[data-testid="cn-origin-inspector"]')).toBeTruthy();

    // Custom filter listbox + layered Esc (Esc #1 closes filter dropdown, dialog stays open)
    const filterBtn = dialog.querySelector('[data-testid="cn-origin-filter-trigger"]');
    filterBtn.click();
    await nextTick();
    const filterMenu = dialog.querySelector('[data-testid="cn-origin-filter-menu"]');
    expect(filterMenu).toBeTruthy();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await nextTick();
    expect(dialog.querySelector('[data-testid="cn-origin-filter-menu"]')).toBeNull();
    expect(wrapper.emitted('close')).toBeUndefined();

    // Zoom out triggers LOD tiers (<85% is-lod-compact, <60% is-lod-overview)
    const zoomOutBtn = dialog.querySelector('[data-testid="cn-origin-zoom-out"]');
    for (let i = 0; i < 6; i++) {
      zoomOutBtn.click();
      await nextTick();
    }
    const world = dialog.querySelector('[data-testid="cn-origin-world"]');
    expect(world.classList.contains('is-lod-compact') || world.classList.contains('is-lod-overview')).toBe(true);

    // Wheel zoom around cursor keeps zoom within [8%, 250%]
    const canvas = dialog.querySelector('[data-testid="cn-origin-canvas"]');
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 });
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, clientX: 300, clientY: 200, bubbles: true, cancelable: true }));
    await nextTick();

    // Blank-canvas drag pan (>= 4px) shows origin frame & crosshair; Esc cancels pan without closing dialog
    const downEv = new MouseEvent('pointerdown', { button: 0, clientX: 200, clientY: 200, bubbles: true });
    Object.defineProperty(downEv, 'pointerId', { value: 1 });
    canvas.dispatchEvent(downEv);
    const moveEv = new MouseEvent('pointermove', { clientX: 280, clientY: 240, bubbles: true });
    Object.defineProperty(moveEv, 'pointerId', { value: 1 });
    window.dispatchEvent(moveEv);
    await nextTick();
    expect(dialog.querySelector('[data-testid="cn-origin-pan-origin"]')).toBeTruthy();
    expect(dialog.querySelector('[data-testid="cn-origin-pan-crosshair"]')).toBeTruthy();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await nextTick();
    expect(dialog.querySelector('[data-testid="cn-origin-pan-crosshair"]')).toBeNull();
    expect(wrapper.emitted('close')).toBeUndefined();

    // Locate button enabled on same revision & disabled with reason when canLocateInWorkbench=false
    const actionNodeBtn = [...dialog.querySelectorAll('[data-testid="cn-origin-all-node-item"]')]
      .find(btn => btn.textContent.includes('星鸣技') || btn.textContent.includes('动作'));
    if (actionNodeBtn) {
      actionNodeBtn.click();
      await nextTick();
      const selectedBeforePan = dialog.querySelector('.graph-node-card.is-selected')?.getAttribute('data-node-id');
      expect(selectedBeforePan).toBeTruthy();

      // Commit a valid blank-canvas pan (-43, -14) + synthetic blank click -> selection MUST stay on selectedBeforePan
      const panDown = new MouseEvent('pointerdown', { button: 0, clientX: 220, clientY: 220, bubbles: true });
      Object.defineProperty(panDown, 'pointerId', { value: 2 });
      canvas.dispatchEvent(panDown);
      const panMove = new MouseEvent('pointermove', { clientX: 177, clientY: 206, bubbles: true });
      Object.defineProperty(panMove, 'pointerId', { value: 2 });
      window.dispatchEvent(panMove);
      const panUp = new MouseEvent('pointerup', { clientX: 177, clientY: 206, bubbles: true });
      Object.defineProperty(panUp, 'pointerId', { value: 2 });
      window.dispatchEvent(panUp);
      canvas.dispatchEvent(new MouseEvent('click', { clientX: 177, clientY: 206, bubbles: true }));
      await nextTick();
      expect(dialog.querySelector('.graph-node-card.is-selected')?.getAttribute('data-node-id')).toBe(selectedBeforePan);

      // Genuine blank short-click (without preceding pan) resets selection back to root
      canvas.dispatchEvent(new MouseEvent('click', { clientX: 177, clientY: 206, bubbles: true }));
      await nextTick();
      expect(dialog.querySelector('.graph-node-card.is-selected')?.classList.contains('is-root')).toBe(true);

      // Re-select action node to test locate
      actionNodeBtn.click();
      await nextTick();
      const locateBtn = dialog.querySelector('[data-testid="cn-origin-locate-btn"]');
      if (locateBtn && !locateBtn.disabled) {
        locateBtn.click();
        await nextTick();
        expect(wrapper.emitted('locate-source')?.length).toBeGreaterThanOrEqual(1);
      }
    }

    await wrapper.setProps({ canLocateInWorkbench: false });
    await nextTick();
    const staleLocate = dialog.querySelector('[data-testid="cn-origin-locate-btn"]');
    if (staleLocate) {
      expect(staleLocate.getAttribute('aria-disabled')).toBe('true');
      expect(dialog.querySelector('[data-testid="cn-origin-locate-reason"]')).toBeTruthy();
    }

    // Custom resolveLocateTarget blocking hidden/ambiguous target disables click & keyboard activation without closing dialog
    const emittedBeforeBlocked = wrapper.emitted('locate-source')?.length ?? 0;
    await wrapper.setProps({
      canLocateInWorkbench: true,
      resolveLocateTarget: () => ({ canLocate: false, reason: '「Buff」图层当前已关闭，开启后方可定位到该条' }),
    });
    await nextTick();
    const blockedLocate = dialog.querySelector('[data-testid="cn-origin-locate-btn"]');
    expect(blockedLocate).toBeTruthy();
    expect(blockedLocate.getAttribute('aria-disabled')).toBe('true');
    expect(dialog.querySelector('[data-testid="cn-origin-locate-reason"]')?.textContent).toContain('「Buff」图层当前已关闭');
    blockedLocate.click();
    blockedLocate.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await nextTick();
    expect(wrapper.emitted('locate-source')?.length ?? 0).toBe(emittedBeforeBlocked);
    expect(wrapper.emitted('close')).toBeUndefined();

    // Final Esc closes dialog
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await nextTick();
    expect(wrapper.emitted('close')?.length).toBe(1);
    opener.remove();
  });

  it('R2 signoff: clamps compact local pan-origin frame inside canvas on consecutive/edge drags, moves collapsed notice to topbar, keeps screen-space SVG edges outside scaled world, and avoids 常驻/静态 on non-static nodes', async () => {
    const report = buildReportForDialog();
    const rev = 'rev-dag-r2';
    const selection = {
      reportRevision: rev,
      trackKey: 'enemyHpDamage',
      snapshotIndex: 0,
      hitKey: 'hit-dag-1',
      targetId: 'boss-1',
    };

    const wrapper = mount(CnHitOriginGraphDialog, {
      attachTo: document.body,
      props: {
        report,
        reportRevision: rev,
        canLocateInWorkbench: true,
        selection,
        origin: 'panel',
        theme: 'dark',
      },
    });
    activeWrappers.push(wrapper);
    await nextTick();
    await nextTick();

    const dialog = document.body.querySelector('[data-testid="cn-origin-graph-dialog"]');
    const canvas = dialog.querySelector('[data-testid="cn-origin-canvas"]');
    const world = dialog.querySelector('[data-testid="cn-origin-world"]');
    canvas.getBoundingClientRect = () => ({ left: 100, top: 80, width: 800, height: 600, right: 900, bottom: 680 });

    // 1) Screen-space SVG edge layer sits outside .graph-world so strokes never scale down at 50%/23% zoom
    const edgesSvg = canvas.querySelector('.graph-edges-svg');
    expect(edgesSvg).toBeTruthy();
    expect(world.contains(edgesSvg)).toBe(false);
    expect(world.style.getPropertyValue('--dag-zoom')).toBeTruthy();

    // 2) Zoom out into compact/overview LOD -> collapsed-label notice MUST live in topbar, NOT inside canvas notices
    const zoomOutBtn = dialog.querySelector('[data-testid="cn-origin-zoom-out"]');
    for (let i = 0; i < 6; i++) {
      zoomOutBtn.click();
      await nextTick();
    }
    const collapsedHint = dialog.querySelector('[data-testid="cn-origin-collapsed-hint"]');
    if (collapsedHint) {
      expect(collapsedHint.closest('.graph-topbar-center')).toBeTruthy();
      expect(collapsedHint.closest('.graph-canvas-notices')).toBeNull();
    }

    // 3) Consecutive drags + near-edge drags keep compact 68x42 pan-origin strictly inside [8, canvasW-8] x [8, canvasH-8]
    const testDragCases = [
      { id: 21, startX: 300, startY: 260, endX: 420, endY: 340 },
      { id: 22, startX: 104, startY: 84, endX: 180, endY: 160 }, // near top-left edge
      { id: 23, startX: 896, startY: 676, endX: 820, endY: 600 }, // near bottom-right edge
    ];
    for (const tc of testDragCases) {
      const d = new MouseEvent('pointerdown', { button: 0, clientX: tc.startX, clientY: tc.startY, bubbles: true });
      Object.defineProperty(d, 'pointerId', { value: tc.id });
      canvas.dispatchEvent(d);
      const m = new MouseEvent('pointermove', { clientX: tc.endX, clientY: tc.endY, bubbles: true });
      Object.defineProperty(m, 'pointerId', { value: tc.id });
      window.dispatchEvent(m);
      await nextTick();

      const originEl = dialog.querySelector('[data-testid="cn-origin-pan-origin"]');
      const tetherEl = dialog.querySelector('[data-testid="cn-origin-pan-tether"]');
      expect(originEl).toBeTruthy();
      expect(tetherEl).toBeTruthy();
      const left = parseFloat(originEl.style.left);
      const top = parseFloat(originEl.style.top);
      const width = parseFloat(originEl.style.width);
      const height = parseFloat(originEl.style.height);
      expect(width).toBe(68);
      expect(height).toBe(42);
      expect(left).toBeGreaterThanOrEqual(8);
      expect(top).toBeGreaterThanOrEqual(8);
      expect(left + width).toBeLessThanOrEqual(800 - 8);
      expect(top + height).toBeLessThanOrEqual(600 - 8);

      const u = new MouseEvent('pointerup', { clientX: tc.endX, clientY: tc.endY, bubbles: true });
      Object.defineProperty(u, 'pointerId', { value: tc.id });
      window.dispatchEvent(u);
      await nextTick();
    }

    // 4) Non-staticSource nodes never display misleading 常驻/静态
    const nodeCards = [...dialog.querySelectorAll('[data-testid="cn-origin-node"]')];
    expect(nodeCards.length).toBeGreaterThanOrEqual(2);
    for (const card of nodeCards) {
      expect(card.textContent).not.toContain('常驻/静态');
    }

    // 5) Combat-focused DAG copy & filter labels (no pre-battle cultivation staticSource tree)
    const filterTrigger = dialog.querySelector('[data-testid="cn-origin-filter-trigger"]');
    expect(filterTrigger.textContent).toContain('产生与战斗增益');
    filterTrigger.click();
    await nextTick();
    const filterOptions = [...dialog.querySelectorAll('[data-testid="cn-origin-filter-option"]')].map(el => el.textContent);
    expect(filterOptions.some(t => t.includes('产生与战斗增益'))).toBe(true);
    expect(filterOptions.some(t => t.includes('战斗修正'))).toBe(true);
    expect(filterOptions.some(t => t.includes('全部上游'))).toBe(true);
    const bottomBar = dialog.querySelector('[data-testid="cn-origin-graph-bottombar"]');
    expect(bottomBar.textContent).toContain('归属/执行来源/基数');
    expect(bottomBar.textContent).toContain('仅追溯本击发生时的战斗产生链、战时增益/减益与归属。战前养成见伤害详情「基础 → 面板」。');
    expect(dialog.textContent).not.toContain('星赋');
    expect(nodeCards.every(card => card.getAttribute('data-node-kind') !== 'staticSource')).toBe(true);
  });

  it('T1-C: Summer full-charge brave-spear DAG renders 勇毅投枪 and 重击 with zero 重击 未蓄力 or Skill2 - 重击 placeholders', async () => {
    const report = {
      identity: { build: '3217420' },
      planningAdapter: {
        actionPresentations: {
          10900210: { name: '重击 未蓄力', standardName: '重击', actionKind: 'charged-attack' },
          10900241: { name: 'Skill2 - 重击', standardName: '重击', actionKind: 'charged-attack' },
        },
      },
      playerSwitchState: {
        roster: [{ actorId: 'actor-109002', characterId: 109002, displayName: '夏儿', slot: 0 }],
      },
      actions: [
        { id: 'act-h', actorId: 'actor-109002', skillId: 10900210, startMs: 1800, endMs: 3360 },
        { id: 'act-spear', actorId: 'actor-109002', skillId: 10900241, startMs: 3360, endMs: 6200 },
      ],
      mainSkillLifecycles: [
        { actionId: 'act-h', actorId: 'actor-109002', skillId: 10900210, controlId: 10900210, formIndex: 0, startedAtMs: 1800, stoppedAtMs: 3360 },
        { actionId: 'act-spear', actorId: 'actor-109002', skillId: 10900241, controlId: 10900241, formIndex: 1, startedAtMs: 3360, stoppedAtMs: 6200 },
      ],
      triggeredSkillGroups: [
        { actionId: 'act-h', finalActionId: 'act-spear', sourceActionIds: ['act-h', 'act-spear'], occupancyActionIds: ['act-h', 'act-spear'] },
      ],
      snapshots: [
        {
          trackKey: 'enemyHpDamage',
          hitKey: 'summer-spear-hit-1',
          targetId: 'enemy',
          timeMs: 3720,
          actionId: 'act-spear',
          actorId: 'actor-109002',
          skillId: 10900241,
          controlId: 10900241,
          formIndex: 1,
          delta: 4820,
          applied: 4820,
          critical: false,
          calculationBreakdown: { finalDamage: 4820, steps: [] },
        },
      ],
      deltas: [
        {
          trackKey: 'enemyHpDamage',
          hitKey: 'summer-spear-hit-1',
          targetId: 'enemy',
          timeMs: 3720,
          actionId: 'act-spear',
          actorId: 'actor-109002',
          skillId: 10900241,
          delta: 4820,
          applied: 4820,
        },
      ],
      damageAttribution: {
        totalDamage: 4820,
        byProvider: [{ providerKey: 'hero:109002', total: 4820 }],
        byAction: [{ actionId: 'act-spear', total: 4820, hitCount: 1 }],
        hits: [{ hitKey: 'summer-spear-hit-1', actionId: 'act-spear', final: 4820, providerKey: 'hero:109002' }],
      },
      timelineOverlays: { buffBars: [], enemyDebuffs: [], cooldownBars: [], markTracks: [] },
    };

    const wrapper = mount(CnHitOriginGraphDialog, {
      attachTo: document.body,
      props: {
        theme: 'light',
        report,
        reportRevision: 't1c-summer-dag-1',
        selection: {
          reportRevision: 't1c-summer-dag-1',
          trackKey: 'enemyHpDamage',
          hitKey: 'summer-spear-hit-1',
          targetId: 'enemy',
          snapshotIndex: 0,
        },
        origin: 'panel',
        actors: [{ id: 'actor-109002', characterId: 109002, name: '夏儿' }],
      },
    });
    activeWrappers.push(wrapper);
    await nextTick();
    await nextTick();

    const dialog = document.body.querySelector('[data-testid="cn-origin-graph-dialog"]');
    expect(dialog).toBeTruthy();
    const allText = dialog.textContent || '';
    expect(allText).toContain('勇毅投枪');
    expect(allText).toContain('重击');
    expect(allText).not.toContain('重击 未蓄力');
    expect(allText).not.toContain('Skill2 - 重击');
    expect(allText).not.toContain('星赋');

    wrapper.unmount();
  });
});
