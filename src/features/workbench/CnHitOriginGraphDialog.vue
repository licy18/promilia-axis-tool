<template>
  <Teleport to="body">
    <div
      class="cn-origin-graph-overlay cn-compact-workbench"
      :data-theme="theme"
      data-testid="cn-origin-graph-overlay"
      @click.self="handleBackdropClick"
    >
      <section
        ref="dialogRef"
        class="cn-origin-graph-dialog"
        :data-theme="theme"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`${uid}-title`"
        data-testid="cn-origin-graph-dialog"
      >
        <CnWorkbenchTooltip :theme="theme" />

        <!-- Top Bar (56px) -->
        <header class="graph-topbar" data-testid="cn-origin-graph-topbar">
          <div class="graph-topbar-left">
            <h2 :id="`${uid}-title`" class="graph-title">伤害来源图</h2>
            <span class="graph-subtitle mono" data-testid="cn-origin-graph-subtitle">{{ headerSubtitle }}</span>

            <!-- Custom Relation Filter Dropdown (Zero native <select>) -->
            <div class="graph-filter-wrap">
              <button
                ref="filterBtnRef"
                type="button"
                class="graph-filter-trigger"
                aria-haspopup="listbox"
                :aria-expanded="filterOpen"
                :aria-controls="`${uid}-filter-list`"
                data-testid="cn-origin-filter-trigger"
                @click="toggleFilterPopover"
                @keydown.down.prevent="openFilterPopover(0)"
                @keydown.up.prevent="openFilterPopover(-1)"
              >
                <span class="graph-filter-prefix">查看关系</span>
                <strong class="graph-filter-label">{{ activeFilterMeta?.label ?? '产生与战斗增益' }}</strong>
                <span class="graph-filter-caret" aria-hidden="true">▾</span>
              </button>

              <div
                v-if="filterOpen"
                ref="filterMenuRef"
                :id="`${uid}-filter-list`"
                class="graph-filter-menu"
                role="listbox"
                aria-label="查看关系筛选"
                data-testid="cn-origin-filter-menu"
                @keydown="handleFilterMenuKeydown"
              >
                <button
                  v-for="(item, idx) in availableFilters"
                  :key="item.id"
                  type="button"
                  role="option"
                  class="graph-filter-option"
                  :class="{
                    'is-selected': item.id === activeFilterId,
                    'is-disabled': item.disabled,
                  }"
                  :aria-selected="item.id === activeFilterId"
                  :aria-disabled="item.disabled ? 'true' : undefined"
                  :data-filter-id="item.id"
                  data-testid="cn-origin-filter-option"
                  @click="selectFilter(item)"
                  @mouseenter="filterFocusedIndex = idx"
                >
                  <span class="filter-opt-label">{{ item.label }}</span>
                  <span class="filter-opt-meta">
                    <template v-if="item.disabled">{{ item.disabledReason || '本击无记录' }}</template>
                    <template v-else>
                      <span class="mono">{{ item.directCount }}</span>
                      <span v-if="item.bridgeCount > 0" class="muted mono"> +{{ item.bridgeCount }} 桥</span>
                    </template>
                  </span>
                  <span class="filter-opt-check" aria-hidden="true">{{ item.id === activeFilterId ? '✓' : '' }}</span>
                </button>
              </div>
            </div>
          </div>

          <div class="graph-topbar-center">
            <span class="graph-pan-hint">
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="M8 1.5L6.2 3.5h3.6L8 1.5zM8 14.5l1.8-2H6.2l1.8 2zM1.5 8l2 1.8V6.2L1.5 8zM14.5 8l-2-1.8v3.6l2-1.8zM3.5 8h9M8 3.5v9" fill="currentColor" stroke="currentColor" stroke-width="0.9" />
              </svg>
              <span>拖动空白平移 · 滚轮缩放 · 点节点看关联</span>
            </span>
            <span class="graph-node-count mono" data-testid="cn-origin-node-count">
              {{ graphResult.nodes.length }} 节点 · {{ graphResult.edges.length }} 关系
            </span>
            <span
              v-if="showCollapsedLabelsBadge"
              class="graph-topbar-notice"
              data-testid="cn-origin-collapsed-hint"
            >
              部分关系名已收起 · 见右侧检查器
            </span>
            <span
              v-if="graphResult.truncated"
              class="graph-topbar-notice is-warn"
              data-testid="cn-origin-truncated-hint"
            >
              已显示 {{ graphResult.nodes.length }} 节点 · 更远已省略
            </span>
            <span
              v-if="hitMinScaleLimit"
              class="graph-topbar-notice"
              data-testid="cn-origin-min-scale-hint"
            >
              已到最小缩放 · 拖动查看
            </span>
          </div>

          <div class="graph-topbar-right">
            <button
              type="button"
              class="graph-tool-btn is-icon"
              aria-label="缩小画布"
              :data-cn-tooltip="'缩小画布（−）'"
              data-testid="cn-origin-zoom-out"
              @click="stepZoom(-0.1)"
            >
              −
            </button>
            <button
              type="button"
              class="graph-tool-btn is-pct mono"
              :aria-label="`当前缩放 ${zoomPercent}%，点击重置为 100%`"
              :data-cn-tooltip="'点击重置为 100%（不重置选中）'"
              data-testid="cn-origin-zoom-reset"
              @click="resetZoomTo100"
            >
              {{ zoomPercent }}%
            </button>
            <button
              type="button"
              class="graph-tool-btn is-icon"
              aria-label="放大画布"
              :data-cn-tooltip="'放大画布（+）'"
              data-testid="cn-origin-zoom-in"
              @click="stepZoom(0.1)"
            >
              +
            </button>
            <button
              type="button"
              class="graph-tool-btn is-fit"
              data-testid="cn-origin-zoom-fit"
              @click="fitGraphToCanvas"
            >
              适应画布
            </button>
            <button
              ref="closeBtnRef"
              type="button"
              class="graph-tool-btn is-close"
              aria-label="关闭伤害来源图"
              :data-cn-tooltip="'关闭（Esc）'"
              data-testid="cn-origin-close"
              @click="emit('close')"
            >
              ×
            </button>
          </div>
        </header>

        <!-- Main Body: Canvas + Right 320px Inspector -->
        <div class="graph-body" :class="{ 'is-inspector-collapsed': inspectorCollapsed }">
          <div
            ref="canvasRef"
            class="graph-canvas"
            :class="{ 'is-panning': panState.active }"
            :style="canvasGridStyle"
            data-testid="cn-origin-canvas"
            @pointerdown="handleCanvasPointerDown"
            @wheel.prevent="handleCanvasWheel"
            @click="handleCanvasBlankClick"
          >
            <!-- Actionable Empty-Relation Notice only when canvas has no edges to obstruct -->
            <div v-if="canvasNotices.length" class="graph-canvas-notices" data-testid="cn-origin-notices">
              <div v-for="(notice, idx) in canvasNotices" :key="idx" class="graph-notice-chip" :class="notice.tone">
                <span>{{ notice.text }}</span>
                <button
                  v-if="notice.action === 'switch-all'"
                  type="button"
                  class="graph-notice-action"
                  data-testid="cn-origin-switch-all"
                  @click.stop="switchToAllFilter"
                >
                  查看全部上游
                </button>
              </div>
            </div>

            <!-- Screen-Space Non-Scaled SVG Edge Layer (physical 1:1 stroke widths & crisp arrows at all zoom levels) -->
            <svg
              class="graph-edges-svg"
              :width="canvasViewport.w"
              :height="canvasViewport.h"
              :viewBox="`0 0 ${canvasViewport.w} ${canvasViewport.h}`"
              aria-hidden="true"
            >
              <defs>
                <marker
                  :id="`${uid}-arrow-normal`"
                  viewBox="0 0 8 7"
                  refX="7.5"
                  refY="3.5"
                  markerWidth="8"
                  markerHeight="7"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path d="M0,0.5 L7.5,3.5 L0,6.5 Z" class="arrow-fill-normal" />
                </marker>
                <marker
                  :id="`${uid}-arrow-highlight`"
                  viewBox="0 0 8 7"
                  refX="7.5"
                  refY="3.5"
                  markerWidth="8"
                  markerHeight="7"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path d="M0,0.5 L7.5,3.5 L0,6.5 Z" class="arrow-fill-highlight" />
                </marker>
                <marker
                  :id="`${uid}-arrow-muted`"
                  viewBox="0 0 8 7"
                  refX="7.5"
                  refY="3.5"
                  markerWidth="8"
                  markerHeight="7"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path d="M0,0.5 L7.5,3.5 L0,6.5 Z" class="arrow-fill-muted" />
                </marker>
              </defs>

              <!-- Background isolation halo so dot grid doesn't cut across strokes -->
              <path
                v-for="edge in screenSpaceEdges"
                :key="`halo-${edge.id}`"
                :d="edge.screenPath"
                class="edge-halo"
                fill="none"
              />

              <!-- Visible edge paths (strict 1:1 screen coordinates, zero sub-pixel zoom compression) -->
              <path
                v-for="edge in screenSpaceEdges"
                :key="edge.id"
                :d="edge.screenPath"
                class="edge-stroke"
                :class="[
                  `is-style-${edge.styleKind}`,
                  edgeEmphasisClass(edge),
                ]"
                fill="none"
                :marker-end="`url(#${uid}-arrow-${edgeMarkerKind(edge)})`"
                :data-edge-id="edge.id"
                :data-edge-from="edge.from"
                :data-edge-to="edge.to"
                :data-edge-relation="edge.relation"
                data-testid="cn-origin-edge"
              />

              <!-- Pan origin tether line from clamped anchor frame to live crosshair -->
              <line
                v-if="panState.active"
                :x1="panOriginAnchor.cx"
                :y1="panOriginAnchor.cy"
                :x2="panState.cursorLocalX"
                :y2="panState.cursorLocalY"
                class="pan-tether-line"
                data-testid="cn-origin-pan-tether"
              />
            </svg>

            <!-- Local Clamped Pan Origin Dashed Frame (100% inside visible canvas bounds) -->
            <div
              v-if="panState.active"
              class="graph-pan-origin-frame"
              :style="panOriginFrameStyle"
              data-testid="cn-origin-pan-origin"
              aria-hidden="true"
            >
              <span class="pan-origin-dot" />
            </div>

            <!-- Transformed Graph World (HTML Node Cards + Edge Labels) -->
            <div
              class="graph-world"
              :class="{
                'is-lod-compact': scale < 0.85 && scale >= 0.6,
                'is-lod-overview': scale < 0.6,
                'is-panning-layer': panState.active,
              }"
              :style="worldTransformStyle"
              data-testid="cn-origin-world"
            >

              <!-- Relation Pill Labels (0px^2 verified, hidden below 60% or non-adjacent below 85%) -->
              <template v-for="edge in layout.edges" :key="`lbl-${edge.id}`">
                <span
                  v-if="shouldShowEdgeLabel(edge)"
                  class="graph-edge-label"
                  :class="[edgeEmphasisClass(edge), { 'is-bridge': edge.isBridge }]"
                  :style="{
                    left: `${edge.labelBox.x}px`,
                    top: `${edge.labelBox.y}px`,
                    width: `${edge.labelBox.w}px`,
                    height: `${edge.labelBox.h}px`,
                  }"
                  :data-edge-id="edge.id"
                  :data-edge-relation="edge.relation"
                  data-testid="cn-origin-edge-label"
                >
                  {{ edge.labelText }}
                </span>
              </template>

              <!-- HTML Node Cards (Selectable Buttons, Roving Tabindex) -->
              <button
                v-for="node in layout.nodes"
                :key="node.id"
                :ref="el => setNodeButtonRef(node.id, el)"
                type="button"
                class="graph-node-card"
                :class="[
                  `is-kind-${node.kind}`,
                  {
                    'is-root': node.id === graphResult.rootId,
                    'is-selected': node.id === selectedNodeId,
                    'is-neighbor': adjacentNodeIds.has(node.id),
                    'is-distant': selectedNodeId && node.id !== selectedNodeId && !adjacentNodeIds.has(node.id),
                  },
                ]"
                :style="{
                  left: `${node.x}px`,
                  top: `${node.y}px`,
                  width: `${node.w}px`,
                  height: `${node.h}px`,
                }"
                :tabindex="node.id === rovingFocusNodeId ? 0 : -1"
                :aria-pressed="node.id === selectedNodeId"
                :aria-label="nodeAriaLabel(node)"
                :data-node-id="node.id"
                :data-node-kind="node.kind"
                :data-cn-tooltip="nodeTooltip(node)"
                data-testid="cn-origin-node"
                @pointerdown.stop
                @click.stop="handleNodeClick(node)"
                @keydown="handleNodeKeydown($event, node)"
              >
                <span class="node-accent-bar" aria-hidden="true" />
                <span v-if="node.id === selectedNodeId" class="node-selected-check" aria-hidden="true">✓</span>

                <template v-if="scale >= 0.6">
                  <div class="node-row-top">
                    <span class="node-badge" aria-hidden="true">{{ nodeKindBadge(node.kind) }}</span>
                    <strong class="node-title">{{ nodeDisplayTitle(node) }}</strong>
                    <span v-if="node.id === graphResult.rootId && rootAppliedText" class="node-root-dmg mono">
                      {{ rootAppliedText }}
                    </span>
                    <span v-else class="node-kind-tag">{{ nodeKindCardTag(node.kind) }}</span>
                  </div>

                  <template v-if="scale >= 0.85">
                    <div class="node-row-mid">{{ nodeDisplaySubtitle(node) }}</div>
                    <div class="node-row-bot mono">
                      <span>{{ nodeTimeText(node) }}</span>
                      <span class="node-rec-ref">{{ nodeRecordShort(node) }}</span>
                    </div>
                  </template>
                </template>
                <template v-else>
                  <div class="node-overview-body" aria-hidden="true">
                    <span class="node-overview-dot" />
                  </div>
                </template>
              </button>
            </div>

            <!-- Teleport-like Fixed Vermilion Crosshair & Displacement Pill while Panning -->
            <div
              v-if="panState.active"
              class="graph-pan-crosshair"
              :style="panCrosshairStyle"
              data-testid="cn-origin-pan-crosshair"
              aria-hidden="true"
            >
              <span class="crosshair-h" />
              <span class="crosshair-v" />
              <span class="crosshair-pill mono" :class="{ 'is-flip-x': panState.flipX, 'is-flip-y': panState.flipY }">
                Δ {{ panState.dx >= 0 ? '+' : '' }}{{ Math.round(panState.dx) }}, {{ panState.dy >= 0 ? '+' : '' }}{{ Math.round(panState.dy) }}px
              </span>
            </div>
          </div>

          <!-- Right 320px Inspector Drawer -->
          <aside class="graph-inspector" aria-label="节点检查器" data-testid="cn-origin-inspector">
            <div class="inspector-mobile-bar">
              <strong>{{ selectedNode ? nodeDisplayTitle(selectedNode) : '节点检查器' }}</strong>
              <button
                type="button"
                class="inspector-collapse-btn"
                @click="inspectorCollapsed = !inspectorCollapsed"
              >
                {{ inspectorCollapsed ? '展开检查器' : '收起' }}
              </button>
            </div>

            <div v-if="!inspectorCollapsed" class="inspector-scroll">
              <header v-if="selectedNode" class="inspector-head">
                <span class="inspector-avatar" :class="`is-kind-${selectedNode.kind}`" aria-hidden="true">
                  {{ nodeKindBadge(selectedNode.kind) }}
                </span>
                <div class="inspector-head-copy">
                  <h3 data-testid="cn-origin-inspector-title">{{ nodeDisplayTitle(selectedNode) }}</h3>
                  <p>{{ nodeKindLabel(selectedNode.kind) }} · {{ nodeTimeText(selectedNode) }}</p>
                </div>
                <button
                  v-if="selectedNode.id !== graphResult.rootId"
                  type="button"
                  class="inspector-root-btn"
                  data-testid="cn-origin-back-root"
                  @click="selectNode(graphResult.rootId, { centerIfOffscreen: true })"
                >
                  回到本击
                </button>
              </header>

              <!-- Section 1: 对象记录 -->
              <section v-if="selectedNode" class="inspector-section" data-testid="cn-origin-inspector-record">
                <h4>对象记录</h4>
                <dl class="inspector-kv">
                  <div>
                    <dt>类型</dt>
                    <dd>{{ nodeKindLabel(selectedNode.kind) }}</dd>
                  </div>
                  <div>
                    <dt>时刻</dt>
                    <dd class="mono">{{ nodeTimeText(selectedNode) }}</dd>
                  </div>
                  <div v-if="selectedNode.recordRef">
                    <dt>原表引用</dt>
                    <dd class="inspector-copy-cell">
                      <span class="mono break-all">{{ formatRecordRef(selectedNode.recordRef) }}</span>
                      <button
                        type="button"
                        class="inspector-copy-btn"
                        :aria-label="`复制原表引用`"
                        :data-cn-tooltip="copiedKey === 'ref' ? '已复制' : '复制原表引用'"
                        @click="copyText('ref', formatRecordRef(selectedNode.recordRef))"
                      >
                        {{ copiedKey === 'ref' ? '✓' : '❐' }}
                      </button>
                    </dd>
                  </div>
                  <div>
                    <dt>节点键</dt>
                    <dd class="inspector-copy-cell">
                      <span class="mono break-all">{{ selectedNode.id }}</span>
                      <button
                        type="button"
                        class="inspector-copy-btn"
                        :aria-label="'复制节点键'"
                        :data-cn-tooltip="copiedKey === 'id' ? '已复制' : '复制节点键'"
                        @click="copyText('id', selectedNode.id)"
                      >
                        {{ copiedKey === 'id' ? '✓' : '❐' }}
                      </button>
                    </dd>
                  </div>
                </dl>
              </section>

              <!-- Section 2: 本击相关数值 -->
              <section v-if="selectedNodeFieldRows.length" class="inspector-section" data-testid="cn-origin-inspector-values">
                <h4>本击相关数值</h4>
                <dl class="inspector-kv">
                  <div v-for="row in selectedNodeFieldRows" :key="row.key">
                    <dt>{{ row.label }}</dt>
                    <dd class="inspector-copy-cell">
                      <span class="mono break-all">{{ row.value }}</span>
                      <button
                        v-if="row.copyable"
                        type="button"
                        class="inspector-copy-btn"
                        :aria-label="`复制 ${row.label}`"
                        :data-cn-tooltip="copiedKey === row.key ? '已复制' : `复制 ${row.label}`"
                        @click="copyText(row.key, row.value)"
                      >
                        {{ copiedKey === row.key ? '✓' : '❐' }}
                      </button>
                    </dd>
                  </div>
                </dl>
              </section>

              <!-- Section 3: 直接来源与结果 -->
              <section v-if="selectedNode" class="inspector-section" data-testid="cn-origin-inspector-relations">
                <h4>直接来源与结果</h4>
                <p v-if="!selectedRelations.length" class="inspector-muted">当前筛选下该节点无直接相邻关系。</p>
                <ul v-else class="inspector-rel-list">
                  <li v-for="rel in selectedRelations" :key="rel.id">
                    <button
                      type="button"
                      class="inspector-rel-btn"
                      data-testid="cn-origin-inspector-rel-jump"
                      @click="selectNode(rel.targetId, { centerIfOffscreen: true })"
                    >
                      <span class="rel-dir">{{ rel.direction }}</span>
                      <span class="rel-name">{{ rel.label }}</span>
                      <strong class="rel-target">{{ rel.targetTitle }}</strong>
                    </button>
                  </li>
                </ul>
              </section>

              <!-- Section 4: 定位 -->
              <section v-if="selectedNode" class="inspector-section" data-testid="cn-origin-inspector-locate">
                <h4>定位</h4>
                <template v-if="selectedNode.locator">
                  <button
                    type="button"
                    class="inspector-locate-btn"
                    :class="{ 'is-disabled': !canLocateSelected }"
                    :aria-disabled="!canLocateSelected ? 'true' : undefined"
                    data-testid="cn-origin-locate-btn"
                    @click="handleLocateSelected"
                  >
                    {{ selectedNode.locator.kind === 'buff' ? '定位到时间轴 Buff ↗' : '定位到来源动作 ↗' }}
                  </button>
                  <p v-if="!canLocateSelected" class="inspector-muted" data-testid="cn-origin-locate-reason">
                    {{ locateSelectedReason }}
                  </p>
                </template>
                <p v-else class="inspector-muted">该节点为只读事实记录，无对应可跳转时间轴轨道项。</p>
              </section>

              <!-- Warnings / Evidence Gaps -->
              <section v-if="graphResult.warnings?.length" class="inspector-section" data-testid="cn-origin-inspector-warnings">
                <h4>证据说明</h4>
                <ul class="inspector-warn-list">
                  <li v-for="(w, idx) in graphResult.warnings" :key="idx">{{ w }}</li>
                </ul>
              </section>

              <!-- All Nodes Keyboard List -->
              <details class="inspector-all-nodes" :open="scale < 0.6" data-testid="cn-origin-all-nodes">
                <summary>全部节点（{{ graphResult.nodes.length }}）</summary>
                <ul class="inspector-node-index">
                  <li v-for="node in graphResult.nodes" :key="node.id">
                    <button
                      type="button"
                      class="inspector-node-row"
                      :class="{ 'is-selected': node.id === selectedNodeId }"
                      data-testid="cn-origin-all-node-item"
                      @click="selectNode(node.id, { centerIfOffscreen: true, restoreReadableZoom: scale < 0.6 })"
                    >
                      <span class="node-index-badge" :class="`is-kind-${node.kind}`">{{ nodeKindBadge(node.kind) }}</span>
                      <span class="node-index-title">{{ nodeDisplayTitle(node) }}</span>
                      <span class="node-index-time mono">{{ nodeTimeText(node) }}</span>
                    </button>
                  </li>
                </ul>
              </details>
            </div>
          </aside>
        </div>

        <!-- Bottom Bar (36px) -->
        <footer class="graph-bottombar" data-testid="cn-origin-graph-bottombar">
          <div class="graph-legend">
            <strong>本击在左，来源在右，箭头指向结果</strong>
            <span class="legend-item"><i class="legend-line is-solid" aria-hidden="true" />直接产生/修正</span>
            <span class="legend-item"><i class="legend-line is-dashed" aria-hidden="true" />归属/执行来源/基数</span>
            <span class="legend-item"><i class="legend-line is-bridge" aria-hidden="true" />筛选连接路径</span>
          </div>
          <p class="graph-boundary-note" data-testid="cn-origin-boundary-note">
            仅追溯本击发生时的战斗产生链、战时增益/减益与归属。战前养成见伤害详情「基础 → 面板」。
          </p>
        </footer>

        <div class="sr-only" aria-live="polite" data-testid="cn-origin-live-region">{{ liveAnnouncement }}</div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { getCnPlanningPets } from '../../domain/cnPetPlanning';
import { describeCnNativeProperty, formatCnNativePropertyDelta } from '../../data/cnBattlePropertyDisplay';
import { getCnHitIndex, projectHitOrigins } from '../../simulation/projection/cnHitProvenanceProjection';
import { useCnLoadoutModalFocus } from './CnDirectLoadoutModal.vue';
import CnWorkbenchTooltip from './CnWorkbenchTooltip.vue';
import { formatInt } from './cnDisplayFormat';
import { layoutCnHitOriginGraph, ORIGIN_GRAPH_NODE_H, ORIGIN_GRAPH_NODE_W } from './cnHitOriginGraphLayout';

let graphUidSeq = 0;
const MIN_SCALE = 0.08;
const MAX_SCALE = 2.5;

const props = defineProps({
  report: { type: Object, required: true },
  reportRevision: { type: [String, Number], required: true },
  selection: { type: Object, required: true },
  origin: { type: String, default: 'panel' },
  opener: { type: Object, default: null },
  initialNodeId: { type: String, default: null },
  theme: { type: String, default: 'light' },
  actors: { type: Array, default: () => [] },
  actions: { type: Array, default: () => [] },
  canLocateInWorkbench: { type: Boolean, default: true },
  locateDisabledReason: { type: String, default: '当前报告与工作台编辑版本不一致，仅支持回看与复制 ID' },
  resolveLocateTarget: { type: Function, default: null },
});

const emit = defineEmits(['close', 'locate-source']);

const uid = `cn-origin-graph-${++graphUidSeq}`;
const dialogRef = ref(null);
const closeBtnRef = ref(null);
const canvasRef = ref(null);
const filterBtnRef = ref(null);
const filterMenuRef = ref(null);
const nodeButtonMap = new Map();

const activeFilterId = ref('default');
const filterOpen = ref(false);
const filterFocusedIndex = ref(0);
const selectedNodeId = ref(null);
const rovingFocusNodeId = ref(null);
const inspectorCollapsed = ref(false);
const liveAnnouncement = ref('');
const copiedKey = ref('');
let copyTimer = null;

// Viewport transform state
const scale = ref(1);
const tx = ref(32);
const ty = ref(32);
const hitMinScaleLimit = ref(false);

const PAN_ORIGIN_W = 68;
const PAN_ORIGIN_H = 42;
const PAN_ORIGIN_PAD = 8;

const canvasViewport = reactive({ w: 960, h: 640 });
let canvasResizeObserver = null;

function syncCanvasViewport() {
  const rect = canvasRef.value?.getBoundingClientRect?.();
  if (rect && rect.width > 0 && rect.height > 0) {
    canvasViewport.w = Math.ceil(rect.width);
    canvasViewport.h = Math.ceil(rect.height);
  }
}

const panState = reactive({
  tracking: false,
  active: false,
  pointerId: null,
  startClientX: 0,
  startClientY: 0,
  startLocalX: 48,
  startLocalY: 48,
  cursorLocalX: 48,
  cursorLocalY: 48,
  startTx: 0,
  startTy: 0,
  dx: 0,
  dy: 0,
  clientX: 0,
  clientY: 0,
  flipX: false,
  flipY: false,
});

const hitIndex = computed(() => getCnHitIndex(props.report, props.reportRevision));

const normalizedSelection = computed(() => {
  if (!props.selection) return null;
  return {
    ...props.selection,
    reportRevision: props.selection.reportRevision ?? props.reportRevision,
    trackKey: props.selection.trackKey || 'enemyHpDamage',
  };
});

const graphResult = computed(() => {
  if (!hitIndex.value || !normalizedSelection.value) {
    return { status: 'missing', rootId: null, nodes: [], edges: [], availableFilters: [], truncated: false, warnings: [] };
  }
  return projectHitOrigins(hitIndex.value, normalizedSelection.value, activeFilterId.value, 128);
});

const availableFilters = computed(() => graphResult.value.availableFilters ?? []);
const activeFilterMeta = computed(() => availableFilters.value.find(f => f.id === activeFilterId.value) ?? availableFilters.value[0]);

const layout = computed(() => layoutCnHitOriginGraph({
  rootId: graphResult.value.rootId,
  nodes: graphResult.value.nodes,
  edges: graphResult.value.edges,
  selectedNodeId: selectedNodeId.value,
}));

const nodeById = computed(() => new Map(layout.value.nodes.map(n => [n.id, n])));

const selectedNode = computed(() => (
  nodeById.value.get(selectedNodeId.value) ??
  nodeById.value.get(graphResult.value.rootId) ??
  layout.value.nodes[0] ??
  null
));

const adjacentNodeIds = computed(() => {
  const target = selectedNodeId.value;
  const set = new Set();
  if (!target) return set;
  for (const e of layout.value.edges) {
    if (e.from === target) set.add(e.to);
    if (e.to === target) set.add(e.from);
  }
  return set;
});

const rootAppliedText = computed(() => {
  const root = nodeById.value.get(graphResult.value.rootId);
  const raw = root?.fields?.applied;
  return Number.isFinite(raw) ? formatInt(raw) : '';
});

const headerSubtitle = computed(() => {
  const root = nodeById.value.get(graphResult.value.rootId);
  const parts = [];
  if (root?.timeMs != null) parts.push(`${(root.timeMs / 1000).toFixed(3)}s`);
  if (props.selection?.snapshotIndex != null) parts.push(`快照 #${props.selection.snapshotIndex + 1}`);
  return parts.join(' · ') || '只读溯源';
});

const zoomPercent = computed(() => Math.round(scale.value * 100));

const showCollapsedLabelsBadge = computed(() => Boolean(layout.value.crowdedLabelsCollapsed && scale.value >= 0.85));

const canvasNotices = computed(() => {
  const list = [];
  if (graphResult.value.warnings?.includes('当前关系无记录 · 查看全部上游')) {
    list.push({ tone: 'is-info', text: '当前关系无记录', action: 'switch-all' });
  }
  return list;
});

const roundedTx = computed(() => Math.round(tx.value));
const roundedTy = computed(() => Math.round(ty.value));

const worldTransformStyle = computed(() => ({
  width: `${layout.value.width}px`,
  height: `${layout.value.height}px`,
  '--dag-zoom': String(scale.value),
  transform: `translate3d(${roundedTx.value}px, ${roundedTy.value}px, 0) scale(${scale.value})`,
}));

const screenSpaceEdges = computed(() => {
  const s = scale.value;
  const ox = roundedTx.value;
  const oy = roundedTy.value;
  const sx = x => (x * s + ox).toFixed(2);
  const sy = y => (y * s + oy).toFixed(2);
  return layout.value.edges.map(edge => {
    const segs = edge.segments ?? [];
    if (!segs.length) return { ...edge, screenPath: '' };
    const parts = [`M ${sx(segs[0].p0.x)} ${sy(segs[0].p0.y)}`];
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      parts.push(
        `C ${sx(seg.p1.x)} ${sy(seg.p1.y)}, ${sx(seg.p2.x)} ${sy(seg.p2.y)}, ${sx(seg.p3.x)} ${sy(seg.p3.y)}`,
      );
    }
    return { ...edge, screenPath: parts.join(' ') };
  });
});

const canvasGridStyle = computed(() => {
  let step = 16 * scale.value;
  while (step < 12) step *= 2;
  while (step > 24) step /= 2;
  const ox = ((tx.value % step) + step) % step;
  const oy = ((ty.value % step) + step) % step;
  return {
    backgroundSize: `${step.toFixed(1)}px ${step.toFixed(1)}px`,
    backgroundPosition: `${ox.toFixed(1)}px ${oy.toFixed(1)}px`,
  };
});

const panOriginAnchor = computed(() => {
  const cw = Math.max(PAN_ORIGIN_W + PAN_ORIGIN_PAD * 2, canvasViewport.w);
  const ch = Math.max(PAN_ORIGIN_H + PAN_ORIGIN_PAD * 2, canvasViewport.h);
  const left = Math.round(
    Math.max(PAN_ORIGIN_PAD, Math.min(cw - PAN_ORIGIN_W - PAN_ORIGIN_PAD, panState.startLocalX - PAN_ORIGIN_W / 2)),
  );
  const top = Math.round(
    Math.max(PAN_ORIGIN_PAD, Math.min(ch - PAN_ORIGIN_H - PAN_ORIGIN_PAD, panState.startLocalY - PAN_ORIGIN_H / 2)),
  );
  return {
    left,
    top,
    w: PAN_ORIGIN_W,
    h: PAN_ORIGIN_H,
    cx: left + PAN_ORIGIN_W / 2,
    cy: top + PAN_ORIGIN_H / 2,
  };
});

const panOriginFrameStyle = computed(() => ({
  left: `${panOriginAnchor.value.left}px`,
  top: `${panOriginAnchor.value.top}px`,
  width: `${panOriginAnchor.value.w}px`,
  height: `${panOriginAnchor.value.h}px`,
}));

const panCrosshairStyle = computed(() => ({
  transform: `translate3d(${Math.round(panState.clientX)}px, ${Math.round(panState.clientY)}px, 0)`,
}));

function setNodeButtonRef(id, el) {
  if (el) nodeButtonMap.set(id, el);
  else nodeButtonMap.delete(id);
}

function edgeEmphasisClass(edge) {
  const sel = selectedNodeId.value;
  if (!sel) return 'is-normal';
  if (edge.from === sel || edge.to === sel) return 'is-highlight';
  return 'is-muted';
}

function edgeMarkerKind(edge) {
  const cls = edgeEmphasisClass(edge);
  if (cls === 'is-highlight') return 'highlight';
  if (cls === 'is-muted') return 'muted';
  return 'normal';
}

function shouldShowEdgeLabel(edge) {
  if (!edge.labelBox || edge.labelHidden) return false;
  if (scale.value < 0.6) return false;
  if (scale.value < 0.85) {
    return edge.from === selectedNodeId.value || edge.to === selectedNodeId.value;
  }
  return true;
}

const KIND_META = {
  hit: { badge: '命中', label: '命中', cardTag: '命中' },
  action: { badge: '动作', label: '动作', cardTag: '动作' },
  cast: { badge: '施放', label: '技能施放', cardTag: '施放' },
  entity: { badge: '实体', label: '角色/奇波实体', cardTag: '实体' },
  summon: { badge: '召唤', label: '召唤物实例', cardTag: '召唤' },
  independent: { badge: '独立', label: '独立实例', cardTag: '独立' },
  bullet: { badge: '弹体', label: '弹体实例', cardTag: '弹体' },
  mark: { badge: '印记', label: '元素印记', cardTag: '印记' },
  modifier: { badge: '修正', label: '属性修正', cardTag: '修正' },
  effectState: { badge: '状态', label: '效果状态', cardTag: '状态' },
  staticSource: { badge: '面板', label: '战前面板/静态组成', cardTag: '静态组成' },
};

function nodeKindBadge(kind) {
  return KIND_META[kind]?.badge ?? '节点';
}

function nodeKindLabel(kind) {
  return KIND_META[kind]?.label ?? String(kind ?? '节点');
}

function nodeKindCardTag(kind) {
  return KIND_META[kind]?.cardTag ?? nodeKindLabel(kind);
}

function resolveActorName(rawActorId) {
  if (rawActorId == null) return '';
  const str = String(rawActorId).trim();
  const numMatch = /^(?:actor-|hero:|hero-)?(\d+)$/.exec(str);
  const heroId = numMatch ? Number(numMatch[1]) : null;
  for (const a of props.actors ?? []) {
    const cand = a.actorId ?? a.characterId ?? a.id;
    const candMatch = /^(?:actor-|hero:|hero-)?(\d+)$/.exec(String(cand ?? '').trim());
    if ((heroId != null && candMatch && Number(candMatch[1]) === heroId) || String(cand) === str) {
      return a.displayName ?? a.name ?? str;
    }
  }
  for (const r of props.report?.playerSwitchState?.roster ?? []) {
    const rId = r.actorId ?? r.characterId;
    if (String(rId) === str || (heroId != null && Number(r.characterId) === heroId)) {
      return r.displayName ?? r.name ?? str;
    }
  }
  if (heroId != null) {
    for (const catalog of CN_PLANNING_CATALOGS ?? []) {
      const ch = (catalog?.characters ?? []).find(c => Number(c.characterId) === heroId);
      if (ch?.name) return ch.name;
    }
  }
  const pet = (props.report?.nativePets?.instances ?? []).find(p => p.instanceId === str);
  if (pet?.name) return pet.name;
  const petMatch = /^pet:[^:]+:(\d+)$/.exec(str);
  if (petMatch) {
    const pid = Number(petMatch[1]);
    for (const catalog of CN_PLANNING_CATALOGS ?? []) {
      const cp = getCnPlanningPets(catalog?.sourceSnapshotId).find(p => p.id === pid);
      if (cp?.name) return cp.name;
    }
  }
  return str;
}

function nodeDisplayTitle(node) {
  if (!node) return '';
  if (node.kind === 'entity') {
    const resolved = resolveActorName(node.fields?.entityId ?? node.title);
    return resolved || node.title;
  }
  if ((node.kind === 'action' || node.kind === 'cast') && node.fields?.variantName) {
    return node.fields.variantName;
  }
  return node.title || nodeKindLabel(node.kind);
}

function nodeDisplaySubtitle(node) {
  if (typeof node?.subtitle === 'string' && node.subtitle.trim()) {
    return node.subtitle.trim();
  }
  const f = node.fields ?? {};
  if (node.kind === 'hit') {
    const parts = [];
    if (f.actionId) parts.push(f.actionId);
    if (f.skillId != null) parts.push(`技能 #${f.skillId}`);
    return parts.join(' · ') || '敌方扣血';
  }
  if (node.kind === 'modifier') {
    const prop = f.attributeId != null ? describeCnNativeProperty({ attributeId: f.attributeId }) : '';
    const side = f.side === 'attacker' ? '攻方' : f.side === 'target' ? '目标' : '';
    const calcType = f.bucket === 'dynamicPercent' ? 2 : f.bucket === 'dynamicExtra' ? 1 : null;
    const rawNum = Number.isFinite(f.raw) ? f.raw : (Number.isFinite(f.value) ? f.value : null);
    const formattedDelta = (f.attributeId != null && rawNum != null && calcType != null)
      ? formatCnNativePropertyDelta({ attributeId: f.attributeId, calculateType: calcType, valueRaw: rawNum })
      : '';
    const val = formattedDelta || (f.value != null ? String(f.value) : '');
    return [side, prop, val].filter(Boolean).join(' · ') || '战时修正';
  }
  if (node.kind === 'effectState') {
    const opLabels = { apply: '施加', stack: '叠层', refresh: '刷新', remove: '移除', expiry: '到期' };
    const op = opLabels[f.operation] ?? (f.operation || '状态');
    const stacks = f.stackAfter != null ? `${f.stackBefore ?? 0}→${f.stackAfter}层` : '';
    return [op, stacks].filter(Boolean).join(' · ');
  }
  if (node.kind === 'staticSource') {
    if (f.effectiveValue != null) return `生效值 ${f.effectiveValue}`;
    if (f.raw != null) return `贡献 ${f.raw}`;
    return '静态面板来源';
  }
  if (f.actorId) return resolveActorName(f.actorId);
  if (f.instanceId) return String(f.instanceId);
  if (f.skillId != null) return `技能 #${f.skillId}`;
  return nodeKindLabel(node.kind);
}

function nodeTimeText(node) {
  if (typeof node?.timeLabel === 'string' && node.timeLabel.trim()) {
    return node.timeLabel.trim();
  }
  if (node.kind === 'staticSource' && node.timeMs == null) return '战前面板';
  if (Number.isFinite(node.timeMs)) {
    const sec = `${(node.timeMs / 1000).toFixed(3)}s`;
    return node.kind === 'modifier' ? `读取 ${sec}` : sec;
  }
  return '时刻未记录';
}

function nodeRecordShort(node) {
  const r = node.recordRef;
  if (!r) return '';
  if (r.index != null) return `#${r.index + 1}`;
  return r.table ?? '';
}

function nodeAriaLabel(node) {
  return `${nodeKindLabel(node.kind)}：${nodeDisplayTitle(node)}，${nodeTimeText(node)}，${nodeDisplaySubtitle(node)}`;
}

function nodeTooltip(node) {
  return `${nodeDisplayTitle(node)} · ${nodeDisplaySubtitle(node)} · ${nodeTimeText(node)}`;
}

function formatRecordRef(r) {
  if (!r) return '—';
  const parts = [r.table ?? 'record'];
  if (r.index != null) parts.push(`#${r.index}`);
  if (r.stepOrdinal != null) parts.push(`step[${r.stepOrdinal}]`);
  if (r.inputOrdinal != null) parts.push(`in[${r.inputOrdinal}]`);
  if (r.field) parts.push(r.field);
  return parts.join(' · ');
}

const FIELD_LABELS = {
  applied: '本击实扣',
  actionId: '关联动作',
  skillId: '技能编号',
  targetId: '目标编号',
  elementId: '元素/叶编号',
  actorId: '角色',
  entityId: '实体标识',
  petId: '奇波编号',
  formIndex: '形态槽位',
  variantName: '形态名称',
  familyName: '技能大类',
  controlId: '控制技能',
  instanceId: '实例编号',
  instanceKey: '效果键',
  effectId: '效果编号',
  providerKey: '提供者',
  attributeId: '属性编号',
  bucket: '修正桶',
  value: '数值',
  raw: '原始值',
  effectiveValue: '生效值',
  side: '作用侧',
  operation: '事件类型',
  stackBefore: '变化前层数',
  stackAfter: '读取时层数',
  readAtMs: '读取时刻(ms)',
  bulletId: '弹体编号',
  parentBulletInstanceId: '父弹体实例',
  packId: '消费包编号',
  consumedCount: '消耗层数',
  acquisitionId: '取得事件编号',
};

const COPYABLE_FIELDS = new Set(['actionId', 'entityId', 'instanceId', 'instanceKey', 'effectId', 'providerKey', 'parentBulletInstanceId', 'packId', 'acquisitionId']);

const selectedNodeFieldRows = computed(() => {
  const f = selectedNode.value?.fields;
  if (!f || typeof f !== 'object') return [];
  const rows = [];
  for (const [k, v] of Object.entries(f)) {
    if (v == null || k === 'selection') continue;
    let formatted = String(v);
    if (k === 'actorId' || k === 'sourceActorId') formatted = `${resolveActorName(v)} (${v})`;
    else if (k === 'applied' && Number.isFinite(v)) formatted = formatInt(v);
    rows.push({
      key: k,
      label: FIELD_LABELS[k] ?? k,
      value: formatted,
      copyable: COPYABLE_FIELDS.has(k) || formatted.length > 18,
    });
  }
  return rows;
});

const selectedRelations = computed(() => {
  const id = selectedNode.value?.id;
  if (!id) return [];
  const list = [];
  for (const e of layout.value.edges) {
    if (e.from === id) {
      const target = nodeById.value.get(e.to);
      list.push({
        id: `up:${e.id}`,
        direction: '来源 →',
        label: e.labelText,
        targetId: e.to,
        targetTitle: target ? nodeDisplayTitle(target) : e.to,
      });
    } else if (e.to === id) {
      const target = nodeById.value.get(e.from);
      list.push({
        id: `dn:${e.id}`,
        direction: '← 结果',
        label: e.labelText,
        targetId: e.from,
        targetTitle: target ? nodeDisplayTitle(target) : e.from,
      });
    }
  }
  return list;
});

const locateResolution = computed(() => {
  const loc = selectedNode.value?.locator;
  if (!loc) return { canLocate: false, reason: '无对应可定位对象' };
  if (!props.canLocateInWorkbench) {
    return { canLocate: false, reason: props.locateDisabledReason };
  }
  if (loc.reportRevision !== props.reportRevision) {
    return { canLocate: false, reason: props.locateDisabledReason };
  }
  if (typeof props.resolveLocateTarget === 'function') {
    const res = props.resolveLocateTarget(loc);
    if (res && typeof res.canLocate === 'boolean') {
      return {
        canLocate: res.canLocate,
        reason: res.reason || (loc.kind === 'buff'
          ? '该效果在当前时间轴图层中未匹配到唯一可见条，可复制上方实例编号核对'
          : '该动作在当前工作台编辑轴中无唯一匹配项，可复制上方动作编号核对'),
      };
    }
  }
  // Standalone fallback (unit tests mounting dialog without Workbench host)
  if (loc.kind === 'action') {
    const src = (props.actions ?? []).length ? props.actions : (props.report?.actions ?? []);
    const matches = src.filter(a => a.id === loc.id);
    if (matches.length === 1) return { canLocate: true, reason: '' };
    return {
      canLocate: false,
      reason: matches.length > 1
        ? '当前轴中存在多个同名动作，无法唯一定位，可复制上方动作编号核对'
        : '该动作在当前工作台编辑轴中无唯一匹配项，可复制上方动作编号核对',
    };
  }
  if (loc.kind === 'buff') {
    const overlays = props.report?.timelineOverlays;
    const matches = [...(overlays?.buffBars ?? []), ...(overlays?.enemyDebuffs ?? [])].filter(
      b => b && (b.id === loc.id || b.instanceId === loc.id || b.applicationId === loc.id),
    );
    if (matches.length === 1) return { canLocate: true, reason: '' };
    return {
      canLocate: false,
      reason: matches.length > 1
        ? '时间轴中存在多条匹配的效果条，无法唯一定位，可复制上方实例编号核对'
        : '该效果在当前时间轴图层中未匹配到唯一可见条，可复制上方实例编号核对',
    };
  }
  return { canLocate: false, reason: '无对应可定位对象' };
});

const canLocateSelected = computed(() => locateResolution.value.canLocate);
const locateSelectedReason = computed(() => locateResolution.value.reason);

function handleLocateSelected(event) {
  if (!canLocateSelected.value || !selectedNode.value?.locator) {
    event?.preventDefault?.();
    return;
  }
  emit('locate-source', selectedNode.value.locator);
}

function copyText(key, text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(String(text)).catch(() => {});
  }
  copiedKey.value = key;
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copiedKey.value = '';
    copyTimer = null;
  }, 1400);
}

// Viewport geometry helpers
function getCanvasSize() {
  const rect = canvasRef.value?.getBoundingClientRect?.();
  return {
    w: rect && rect.width > 0 ? rect.width : 1070,
    h: rect && rect.height > 0 ? rect.height : 758,
  };
}

function fitGraphToCanvas({ preferReadable = false } = {}) {
  const { w, h } = getCanvasSize();
  const { minX, minY, maxX, maxY } = layout.value.bounds;
  const pad = 32;
  const contentW = Math.max(ORIGIN_GRAPH_NODE_W, maxX - minX);
  const contentH = Math.max(ORIGIN_GRAPH_NODE_H, maxY - minY);
  const rawFit = Math.min((w - pad * 2) / contentW, (h - pad * 2) / contentH);

  if (preferReadable && rawFit < 0.85) {
    // §5.2.5: if full graph doesn't fit in 85%-100%, open at 100% with root left=32 vertically centered
    scale.value = 1;
    hitMinScaleLimit.value = false;
    const root = nodeById.value.get(graphResult.value.rootId);
    if (root) {
      tx.value = 32 - root.x;
      ty.value = Math.round(h / 2 - (root.y + root.h / 2));
    } else {
      tx.value = 32 - minX;
      ty.value = 32 - minY;
    }
    return;
  }

  hitMinScaleLimit.value = rawFit < MIN_SCALE;
  const clamped = Math.max(MIN_SCALE, Math.min(1, rawFit));
  scale.value = clamped;
  tx.value = Math.round((w - contentW * clamped) / 2 - minX * clamped);
  ty.value = Math.round((h - contentH * clamped) / 2 - minY * clamped);
}

function resetZoomTo100() {
  const { w, h } = getCanvasSize();
  zoomAroundPoint(1, w / 2, h / 2);
}

function stepZoom(deltaPct) {
  const { w, h } = getCanvasSize();
  const next = Math.round((scale.value + deltaPct) * 100) / 100;
  zoomAroundPoint(next, w / 2, h / 2);
}

function zoomAroundPoint(nextRawScale, localX, localY) {
  const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, nextRawScale));
  hitMinScaleLimit.value = nextRawScale < MIN_SCALE;
  const oldScale = scale.value;
  if (Math.abs(nextScale - oldScale) < 1e-4) return;
  const qx = (localX - tx.value) / oldScale;
  const qy = (localY - ty.value) / oldScale;
  scale.value = nextScale;
  tx.value = localX - qx * nextScale;
  ty.value = localY - qy * nextScale;
}

function handleCanvasWheel(event) {
  const rect = canvasRef.value?.getBoundingClientRect?.();
  if (!rect) return;
  const localX = event.clientX - rect.left;
  const localY = event.clientY - rect.top;
  const norm = Math.sign(event.deltaY);
  if (!norm) return;
  const factor = norm < 0 ? 1.12 : 1 / 1.12;
  zoomAroundPoint(scale.value * factor, localX, localY);
}

function ensureNodeVisible(node) {
  if (!node) return;
  const { w, h } = getCanvasSize();
  const screenLeft = tx.value + node.x * scale.value;
  const screenTop = ty.value + node.y * scale.value;
  const screenRight = screenLeft + node.w * scale.value;
  const screenBottom = screenTop + node.h * scale.value;
  const pad = 32;
  if (screenLeft < pad || screenRight > w - pad || screenTop < pad || screenBottom > h - pad) {
    tx.value = Math.round(w / 2 - (node.x + node.w / 2) * scale.value);
    ty.value = Math.round(h / 2 - (node.y + node.h / 2) * scale.value);
  }
}

function selectNode(nodeId, { centerIfOffscreen = false, restoreReadableZoom = false, focusCard = false } = {}) {
  const node = nodeById.value.get(nodeId);
  if (!node) return;
  selectedNodeId.value = node.id;
  rovingFocusNodeId.value = node.id;
  liveAnnouncement.value = `已选中 ${nodeKindLabel(node.kind)}：${nodeDisplayTitle(node)}`;
  if (restoreReadableZoom && scale.value < 0.6) {
    scale.value = 1;
    hitMinScaleLimit.value = false;
  }
  if (centerIfOffscreen || restoreReadableZoom) {
    ensureNodeVisible(node);
  }
  if (focusCard) {
    nextTick(() => nodeButtonMap.get(node.id)?.focus({ preventScroll: true }));
  }
}

function handleNodeClick(node) {
  const renderedW = node.w * scale.value;
  selectNode(node.id, {
    centerIfOffscreen: renderedW < 24,
    restoreReadableZoom: renderedW < 24,
  });
}

let suppressNextBlankClick = false;
let suppressBlankClickTimer = null;

function scheduleSuppressBlankClick() {
  suppressNextBlankClick = true;
  if (suppressBlankClickTimer) clearTimeout(suppressBlankClickTimer);
  suppressBlankClickTimer = setTimeout(() => {
    suppressNextBlankClick = false;
    suppressBlankClickTimer = null;
  }, 0);
}

function handleCanvasBlankClick(event) {
  if (panState.active) return;
  if (suppressNextBlankClick) {
    suppressNextBlankClick = false;
    if (suppressBlankClickTimer) {
      clearTimeout(suppressBlankClickTimer);
      suppressBlankClickTimer = null;
    }
    return;
  }
  if (event.target?.closest?.('.graph-node-card, .graph-canvas-notices')) return;
  if (filterOpen.value) {
    closeFilterPopover(false);
    return;
  }
  if (graphResult.value.rootId && selectedNodeId.value !== graphResult.value.rootId) {
    selectNode(graphResult.value.rootId);
  }
}

function handleNodeKeydown(event, node) {
  if (event.key === 'Home' && graphResult.value.rootId) {
    event.preventDefault();
    selectNode(graphResult.value.rootId, { centerIfOffscreen: true, focusCard: true });
    return;
  }
  if (event.key === '+' || event.key === '=') {
    event.preventDefault();
    stepZoom(0.1);
    return;
  }
  if (event.key === '-' || event.key === '_') {
    event.preventDefault();
    stepZoom(-0.1);
    return;
  }
  if (event.key === '0') {
    event.preventDefault();
    fitGraphToCanvas();
    return;
  }
  if (event.key === 'ArrowRight') {
    event.preventDefault();
    const upstream = layout.value.edges.find(e => e.from === node.id)?.to;
    if (upstream) selectNode(upstream, { centerIfOffscreen: true, focusCard: true });
    return;
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    const downstream = layout.value.edges.find(e => e.to === node.id)?.from;
    if (downstream) selectNode(downstream, { centerIfOffscreen: true, focusCard: true });
    return;
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const col = layout.value.columns[node.layer] ?? [];
    const idx = col.indexOf(node.id);
    const nextIdx = event.key === 'ArrowDown' ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < col.length) {
      selectNode(col[nextIdx], { centerIfOffscreen: true, focusCard: true });
    }
  }
}

// Blank-canvas pointer drag panning (>= 4px threshold, crosshair + dashed origin, Esc/blur/oob cancel)
function handleCanvasPointerDown(event) {
  if (event.button !== 0) return;
  if (event.target?.closest?.('.graph-node-card, button, .graph-canvas-notices')) return;
  event.preventDefault();
  if (filterOpen.value) closeFilterPopover(false);
  syncCanvasViewport();
  const rect = canvasRef.value?.getBoundingClientRect?.();
  const localX = rect ? event.clientX - rect.left : event.clientX;
  const localY = rect ? event.clientY - rect.top : event.clientY;
  panState.tracking = true;
  panState.active = false;
  panState.pointerId = event.pointerId;
  panState.startClientX = event.clientX;
  panState.startClientY = event.clientY;
  panState.startLocalX = localX;
  panState.startLocalY = localY;
  panState.cursorLocalX = localX;
  panState.cursorLocalY = localY;
  panState.startTx = tx.value;
  panState.startTy = ty.value;
  panState.dx = 0;
  panState.dy = 0;
  panState.clientX = event.clientX;
  panState.clientY = event.clientY;
  try { canvasRef.value?.setPointerCapture?.(event.pointerId); } catch {}
  window.addEventListener('pointermove', handlePanPointerMove, true);
  window.addEventListener('pointerup', handlePanPointerUp, true);
  window.addEventListener('pointercancel', cancelPan, true);
  window.addEventListener('blur', handleWindowPanBlur, false);
}

function handleWindowPanBlur(event) {
  if (event?.target && event.target !== window) return;
  cancelPan();
}

function handlePanPointerMove(event) {
  if (!panState.tracking) return;
  const dx = event.clientX - panState.startClientX;
  const dy = event.clientY - panState.startClientY;
  if (!panState.active && Math.hypot(dx, dy) < 4) return;
  panState.active = true;
  panState.dx = dx;
  panState.dy = dy;
  panState.clientX = event.clientX;
  panState.clientY = event.clientY;
  const rect = canvasRef.value?.getBoundingClientRect?.();
  if (rect && rect.width > 0 && rect.height > 0) {
    panState.cursorLocalX = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    panState.cursorLocalY = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
  } else {
    panState.cursorLocalX = panState.startLocalX + dx;
    panState.cursorLocalY = panState.startLocalY + dy;
  }
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  panState.flipX = event.clientX > vw - 140;
  panState.flipY = event.clientY < 80;
  tx.value = panState.startTx + dx;
  ty.value = panState.startTy + dy;
}

function stopPanListeners() {
  if (panState.pointerId != null) {
    try { canvasRef.value?.releasePointerCapture?.(panState.pointerId); } catch {}
  }
  window.removeEventListener('pointermove', handlePanPointerMove, true);
  window.removeEventListener('pointerup', handlePanPointerUp, true);
  window.removeEventListener('pointercancel', cancelPan, true);
  window.removeEventListener('blur', handleWindowPanBlur, false);
  panState.tracking = false;
  panState.active = false;
  panState.pointerId = null;
}

function handlePanPointerUp(event) {
  if (!panState.tracking) return;
  const wasActive = panState.active;
  const rect = canvasRef.value?.getBoundingClientRect?.();
  const outOfBounds = rect && (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
  if (wasActive && outOfBounds) {
    tx.value = panState.startTx;
    ty.value = panState.startTy;
  }
  if (wasActive) {
    scheduleSuppressBlankClick();
  }
  stopPanListeners();
}

function cancelPan() {
  if (!panState.tracking) return;
  const wasActive = panState.active;
  if (wasActive) {
    tx.value = panState.startTx;
    ty.value = panState.startTy;
    scheduleSuppressBlankClick();
  }
  stopPanListeners();
}

// Custom relation filter listbox
function toggleFilterPopover() {
  if (filterOpen.value) closeFilterPopover(true);
  else openFilterPopover();
}

function openFilterPopover(focusIdx = null) {
  filterOpen.value = true;
  const currentIdx = availableFilters.value.findIndex(f => f.id === activeFilterId.value);
  filterFocusedIndex.value = focusIdx == null
    ? Math.max(0, currentIdx)
    : (focusIdx < 0 ? availableFilters.value.length - 1 : focusIdx);
  nextTick(() => {
    const opts = filterMenuRef.value?.querySelectorAll?.('[role="option"]');
    opts?.[filterFocusedIndex.value]?.focus?.();
  });
}

function closeFilterPopover(restoreFocus = true) {
  if (!filterOpen.value) return;
  filterOpen.value = false;
  if (restoreFocus) nextTick(() => filterBtnRef.value?.focus?.());
}

function selectFilter(item) {
  if (!item || item.disabled) return;
  const prevSelected = selectedNodeId.value;
  const prevNode = prevSelected ? nodeById.value.get(prevSelected) : null;
  const prevScreenX = prevNode ? tx.value + prevNode.x * scale.value : null;
  const prevScreenY = prevNode ? ty.value + prevNode.y * scale.value : null;

  activeFilterId.value = item.id;
  closeFilterPopover(true);

  nextTick(() => {
    const kept = prevSelected ? nodeById.value.get(prevSelected) : null;
    if (kept && prevScreenX != null && prevScreenY != null) {
      tx.value = Math.round(prevScreenX - kept.x * scale.value);
      ty.value = Math.round(prevScreenY - kept.y * scale.value);
      liveAnnouncement.value = `已切换关系筛选：${item.label}`;
    } else if (graphResult.value.rootId) {
      selectedNodeId.value = graphResult.value.rootId;
      rovingFocusNodeId.value = graphResult.value.rootId;
      liveAnnouncement.value = `已切换关系筛选：${item.label}，原选中节点不在筛选中，已回到本击`;
    }
  });
}

function switchToAllFilter() {
  const allItem = availableFilters.value.find(f => f.id === 'all');
  if (allItem && !allItem.disabled) selectFilter(allItem);
}

function handleFilterMenuKeydown(event) {
  const opts = [...(filterMenuRef.value?.querySelectorAll?.('[role="option"]') ?? [])];
  if (!opts.length) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeFilterPopover(true);
    return;
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    filterFocusedIndex.value = (filterFocusedIndex.value + 1) % opts.length;
    opts[filterFocusedIndex.value]?.focus();
    return;
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    filterFocusedIndex.value = (filterFocusedIndex.value - 1 + opts.length) % opts.length;
    opts[filterFocusedIndex.value]?.focus();
    return;
  }
  if (event.key === 'Home') {
    event.preventDefault();
    filterFocusedIndex.value = 0;
    opts[0]?.focus();
    return;
  }
  if (event.key === 'End') {
    event.preventDefault();
    filterFocusedIndex.value = opts.length - 1;
    opts.at(-1)?.focus();
  }
}

function handleLayeredEscape() {
  if (panState.active) {
    cancelPan();
    return;
  }
  if (filterOpen.value) {
    closeFilterPopover(true);
    return;
  }
  emit('close');
}

function handleBackdropClick() {
  if (filterOpen.value) {
    closeFilterPopover(false);
    return;
  }
  emit('close');
}

useCnLoadoutModalFocus(dialogRef, {
  initialFocus: closeBtnRef,
  opener: () => props.opener,
  close: handleLayeredEscape,
});

function initSelectionAndView() {
  const rootId = graphResult.value.rootId;
  const initial = props.initialNodeId && nodeById.value.has(props.initialNodeId)
    ? props.initialNodeId
    : rootId;
  selectedNodeId.value = initial;
  rovingFocusNodeId.value = initial;
  nextTick(() => {
    fitGraphToCanvas({ preferReadable: true });
    if (initial && initial !== rootId) {
      ensureNodeVisible(nodeById.value.get(initial));
    }
  });
}

watch(
  [() => props.reportRevision, () => props.selection?.snapshotIndex, () => props.selection?.hitKey, () => props.initialNodeId],
  () => {
    activeFilterId.value = 'default';
    filterOpen.value = false;
    initSelectionAndView();
  },
  { immediate: true },
);

onMounted(() => {
  syncCanvasViewport();
  if (typeof ResizeObserver === 'function' && canvasRef.value) {
    canvasResizeObserver = new ResizeObserver(() => syncCanvasViewport());
    canvasResizeObserver.observe(canvasRef.value);
  }
  initSelectionAndView();
});

onBeforeUnmount(() => {
  if (canvasResizeObserver) {
    canvasResizeObserver.disconnect();
    canvasResizeObserver = null;
  }
  stopPanListeners();
  if (suppressBlankClickTimer) clearTimeout(suppressBlankClickTimer);
  if (copyTimer) clearTimeout(copyTimer);
});
</script>

<style scoped>
.cn-origin-graph-overlay {
  position: fixed;
  inset: 0;
  z-index: 4000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  box-sizing: border-box;
  background: var(--overlay-backdrop);
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.cn-origin-graph-dialog {
  width: calc(100dvw - 48px);
  height: calc(100dvh - 48px);
  max-width: 100%;
  max-height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--line-field);
  border-radius: var(--r-dialog);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 12px 36px rgba(42, 40, 37, 0.14);
  overflow: hidden;
}

:global([data-theme='dark'] .cn-origin-graph-dialog) {
  box-shadow: 0 12px 36px rgba(9, 8, 7, 0.44);
}

.graph-topbar {
  flex: 0 0 auto;
  min-height: 56px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  box-sizing: border-box;
}

.graph-topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex-wrap: wrap;
}

.graph-title {
  margin: 0;
  font-family: var(--f-display);
  font-size: 18px;
  line-height: 24px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
}

.graph-subtitle {
  font-size: 12px;
  line-height: 18px;
  color: var(--muted);
  white-space: nowrap;
}

.graph-filter-wrap {
  position: relative;
}

.graph-filter-trigger {
  min-width: 192px;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.graph-filter-trigger:hover {
  background: var(--panel);
}

.graph-filter-prefix {
  color: var(--muted);
}

.graph-filter-label {
  flex: 1 1 auto;
  text-align: left;
  font-weight: 600;
  color: var(--ink);
}

.graph-filter-caret {
  color: var(--muted);
}

.graph-filter-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 20;
  width: 252px;
  max-width: calc(100dvw - 32px);
  padding: 6px;
  box-sizing: border-box;
  border: 1px solid var(--line-field);
  border-radius: var(--r-card);
  background: var(--surface);
  box-shadow: 0 8px 24px rgba(42, 40, 37, 0.16);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.graph-filter-option {
  width: 100%;
  min-height: 34px;
  padding: 4px 8px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 12px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 14px;
  align-items: center;
  gap: 6px;
  text-align: left;
  cursor: pointer;
}

.graph-filter-option:hover:not(.is-disabled) {
  background: var(--panel);
}

.graph-filter-option.is-selected {
  background: var(--focus-soft);
  color: var(--slot-a);
  font-weight: 600;
}

.graph-filter-option.is-disabled {
  color: var(--muted);
  cursor: not-allowed;
}

.filter-opt-meta {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}

.filter-opt-check {
  color: var(--mark-deep);
  font-weight: 700;
  text-align: center;
}

.graph-topbar-center {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--muted);
}

.graph-pan-hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.graph-node-count {
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11.5px;
  white-space: nowrap;
}

.graph-topbar-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}

.graph-tool-btn {
  height: 32px;
  padding: 0 8px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  white-space: nowrap;
}

.graph-tool-btn:hover {
  background: var(--panel);
}

.graph-tool-btn.is-icon {
  width: 32px;
  padding: 0;
  font-size: 15px;
}

.graph-tool-btn.is-pct {
  width: 64px;
}

.graph-tool-btn.is-fit {
  width: 88px;
}

.graph-tool-btn.is-close {
  width: 32px;
  padding: 0;
  margin-left: 12px;
  font-size: 18px;
  line-height: 1;
}

.graph-filter-trigger:focus-visible,
.graph-filter-option:focus-visible,
.graph-tool-btn:focus-visible,
.graph-node-card:focus-visible,
.inspector-root-btn:focus-visible,
.inspector-copy-btn:focus-visible,
.inspector-rel-btn:focus-visible,
.inspector-locate-btn:focus-visible,
.inspector-node-row:focus-visible,
.graph-notice-action:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.graph-body {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.graph-canvas {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background-color: var(--bg);
  background-image: radial-gradient(circle, var(--line-field) 0.85px, transparent 0.95px);
  cursor: grab;
  user-select: none;
  touch-action: none;
}

.graph-canvas.is-panning {
  cursor: grabbing;
}

.graph-canvas-notices {
  position: absolute;
  top: 10px;
  left: 12px;
  right: 12px;
  z-index: 6;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  pointer-events: none;
}

.graph-notice-chip {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border-radius: var(--r-btn);
  border: 1px solid var(--line-field);
  background: var(--surface);
  color: var(--body);
  font-size: 12px;
  line-height: 18px;
}

.graph-notice-chip.is-warn {
  border-color: var(--warn);
  background: var(--warn-soft);
  color: var(--warn);
}

.graph-notice-action {
  padding: 2px 8px;
  border: 1px solid var(--slot-a);
  border-radius: var(--r-btn);
  background: var(--focus-soft);
  color: var(--slot-a);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.graph-pan-origin-frame {
  position: absolute;
  z-index: 4;
  border: 2px dashed var(--mark);
  border-radius: var(--r-card);
  background: color-mix(in srgb, var(--mark) 8%, transparent);
  pointer-events: none;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pan-origin-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--mark);
}

.pan-tether-line {
  stroke: var(--mark);
  stroke-width: 1.5px;
  stroke-dasharray: 4 3;
}

.graph-topbar-notice {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11.5px;
  line-height: 16px;
  white-space: nowrap;
}

.graph-topbar-notice.is-warn {
  border-color: var(--warn);
  background: var(--warn-soft);
  color: var(--warn);
}

.graph-world {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 2;
  transform-origin: 0 0;
  will-change: transform;
}

.graph-world.is-panning-layer {
  pointer-events: none;
}

.graph-edges-svg {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.edge-halo {
  stroke: var(--bg);
  stroke-width: 5.5px;
}

.edge-stroke {
  stroke: var(--env);
  stroke-width: 1.75px;
}

.edge-stroke.is-style-dashed {
  stroke-dasharray: 6 4;
}

.edge-stroke.is-style-bridge {
  stroke-dasharray: 3 3;
}

.edge-stroke.is-highlight {
  stroke: var(--mark);
  stroke-width: 2.5px;
}

.edge-stroke.is-muted {
  stroke: var(--muted);
  stroke-width: 1.5px;
}

:global([data-theme='dark'] .cn-origin-graph-dialog .edge-stroke.is-muted) {
  stroke: #969084;
  stroke-width: 1.65px;
}

:global([data-theme='dark'] .cn-origin-graph-dialog .arrow-fill-muted) {
  fill: #969084;
}

.arrow-fill-normal {
  fill: var(--env);
}

.arrow-fill-highlight {
  fill: var(--mark);
}

.arrow-fill-muted {
  fill: var(--muted);
}

.graph-edge-label {
  position: absolute;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 1px 5px;
  box-sizing: border-box;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  white-space: nowrap;
  pointer-events: none;
}

.graph-edge-label.is-highlight {
  border-color: var(--mark);
  color: var(--mark-deep);
  font-weight: 600;
}

.graph-edge-label.is-muted {
  color: var(--muted);
}

.graph-edge-label.is-bridge {
  border-style: dashed;
}

.graph-node-card {
  position: absolute;
  z-index: 3;
  box-sizing: border-box;
  padding: 8px 10px 8px 13px;
  border: max(1px, calc(1.25px / var(--dag-zoom, 1))) solid var(--line-field);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  text-align: left;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 1px;
  cursor: pointer;
  overflow: hidden;
  --node-stripe: var(--env);
}

:global([data-theme='dark'] .cn-origin-graph-dialog .graph-node-card) {
  border-color: #969084;
  border-width: max(1.5px, calc(2px / var(--dag-zoom, 1)));
}

.graph-node-card:hover {
  border-color: var(--muted);
}

.graph-node-card.is-neighbor {
  border-color: var(--muted);
  box-shadow: 0 0 0 max(1px, calc(1px / var(--dag-zoom, 1))) var(--muted);
}

.graph-node-card.is-selected {
  border-color: var(--mark);
  box-shadow: inset 0 0 0 max(1.5px, calc(1.5px / var(--dag-zoom, 1))) var(--mark);
}

.graph-node-card.is-distant .node-row-mid,
.graph-node-card.is-distant .node-row-bot {
  color: var(--muted);
}

.graph-node-card.is-kind-hit { --node-stripe: var(--mark); }
.graph-node-card.is-kind-action,
.graph-node-card.is-kind-cast { --node-stripe: var(--slot-a); }
.graph-node-card.is-kind-summon,
.graph-node-card.is-kind-independent { --node-stripe: var(--slot-b); }
.graph-node-card.is-kind-bullet { --node-stripe: var(--slot-c); }
.graph-node-card.is-kind-mark,
.graph-node-card.is-kind-effectState { --node-stripe: var(--cn-special); }
.graph-node-card.is-kind-modifier { --node-stripe: var(--sec03); }
.graph-node-card.is-kind-staticSource { --node-stripe: var(--sec04); }
.graph-node-card.is-kind-entity { --node-stripe: var(--env); }

.node-accent-bar {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 4px;
  background: var(--node-stripe);
}

.node-selected-check {
  position: absolute;
  top: 4px;
  right: 5px;
  width: 15px;
  height: 15px;
  border-radius: 999px;
  background: var(--mark);
  color: var(--on-sel);
  font-size: 10px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.node-row-top {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
  min-width: 0;
  padding-right: 16px;
}

.node-badge {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  border-radius: var(--r-btn);
  border: 1px solid var(--node-stripe);
  background: var(--panel);
  color: var(--ink);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.node-title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.node-root-dmg {
  flex: 0 0 auto;
  font-size: 14px;
  font-weight: 700;
  color: var(--mark-deep);
}

.node-kind-tag {
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--muted);
}

.node-row-mid {
  font-size: 12px;
  line-height: 18px;
  color: var(--body);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.node-row-bot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  line-height: 18px;
  color: var(--muted);
}

.node-rec-ref {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.node-overview-body {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
}

.node-overview-dot {
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: var(--node-stripe);
}

.graph-pan-crosshair {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 4010;
  pointer-events: none;
}

.crosshair-h {
  position: absolute;
  top: -1px;
  left: -9px;
  width: 18px;
  height: 2px;
  background: var(--mark);
}

.crosshair-v {
  position: absolute;
  top: -9px;
  left: -1px;
  width: 2px;
  height: 18px;
  background: var(--mark);
}

.crosshair-pill {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 2px 6px;
  border-radius: var(--r-btn);
  background: var(--mark);
  color: var(--on-sel);
  font-size: 11px;
  line-height: 16px;
  font-weight: 700;
  white-space: nowrap;
}

.crosshair-pill.is-flip-x {
  left: auto;
  right: 12px;
}

.crosshair-pill.is-flip-y {
  top: auto;
  bottom: 12px;
}

.graph-inspector {
  flex: 0 0 320px;
  width: 320px;
  min-height: 0;
  border-left: 1px solid var(--line);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  scrollbar-width: thin;
  scrollbar-color: var(--line-field) var(--panel);
}

.inspector-mobile-bar {
  display: none;
}

.inspector-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  scrollbar-width: thin;
  scrollbar-color: var(--line-field) var(--panel);
}

.graph-inspector::-webkit-scrollbar,
.inspector-scroll::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.graph-inspector::-webkit-scrollbar-track,
.inspector-scroll::-webkit-scrollbar-track {
  background: var(--panel);
}

.graph-inspector::-webkit-scrollbar-thumb,
.inspector-scroll::-webkit-scrollbar-thumb {
  background: var(--line-field);
  border-radius: 4px;
  border: 1px solid var(--panel);
}

.graph-inspector::-webkit-scrollbar-corner,
.inspector-scroll::-webkit-scrollbar-corner {
  background: var(--panel);
}

:global([data-theme='dark'] .cn-origin-graph-dialog .graph-inspector),
:global([data-theme='dark'] .cn-origin-graph-dialog .inspector-scroll) {
  color-scheme: dark;
  scrollbar-color: var(--line-field) var(--panel);
}

:global([data-theme='dark'] .cn-origin-graph-dialog .graph-inspector::-webkit-scrollbar-track),
:global([data-theme='dark'] .cn-origin-graph-dialog .inspector-scroll::-webkit-scrollbar-track) {
  background: var(--panel);
}

:global([data-theme='dark'] .cn-origin-graph-dialog .graph-inspector::-webkit-scrollbar-thumb),
:global([data-theme='dark'] .cn-origin-graph-dialog .inspector-scroll::-webkit-scrollbar-thumb) {
  background: var(--line-field);
  border: 1px solid var(--panel);
}

:global([data-theme='dark'] .cn-origin-graph-dialog .graph-inspector::-webkit-scrollbar-corner),
:global([data-theme='dark'] .cn-origin-graph-dialog .inspector-scroll::-webkit-scrollbar-corner) {
  background: var(--panel);
}

.inspector-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}

.inspector-avatar {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  border-radius: var(--r-btn);
  border: 1px solid var(--line-field);
  background: var(--panel);
  color: var(--ink);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.inspector-head-copy {
  flex: 1 1 auto;
  min-width: 0;
}

.inspector-head-copy h3 {
  margin: 0;
  font-family: var(--f-display);
  font-size: 16px;
  line-height: 22px;
  font-weight: 600;
  color: var(--ink);
  word-break: break-word;
}

.inspector-head-copy p {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--muted);
}

.inspector-root-btn {
  flex: 0 0 auto;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-size: 12px;
  cursor: pointer;
}

.inspector-root-btn:hover {
  background: var(--panel);
}

.inspector-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}

.inspector-section h4 {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
  color: var(--ink);
}

.inspector-kv {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.inspector-kv > div {
  display: grid;
  grid-template-columns: 84px minmax(0, 1fr);
  gap: 8px;
  min-height: 28px;
  align-items: center;
  font-size: 12px;
  line-height: 18px;
}

.inspector-kv dt {
  color: var(--muted);
  font-weight: 500;
}

.inspector-kv dd {
  margin: 0;
  color: var(--ink);
  min-width: 0;
  user-select: text;
}

.inspector-copy-cell {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.inspector-copy-btn {
  width: 28px;
  height: 28px;
  flex: 0 0 28px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.inspector-copy-btn:hover {
  background: var(--panel);
  color: var(--ink);
}

.inspector-rel-list,
.inspector-warn-list,
.inspector-node-index {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.inspector-rel-btn {
  width: 100%;
  min-height: 30px;
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
  text-align: left;
  cursor: pointer;
}

.inspector-rel-btn:hover {
  background: var(--panel);
  border-color: var(--muted);
}

.rel-dir {
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}

.rel-name {
  color: var(--slot-a);
  font-weight: 600;
  white-space: nowrap;
}

.rel-target {
  flex: 1 1 auto;
  min-width: 0;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.inspector-locate-btn {
  width: 100%;
  min-height: 34px;
  padding: 4px 10px;
  border: 1px solid var(--sel);
  border-radius: var(--r-btn);
  background: var(--sel);
  color: var(--on-sel);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.inspector-locate-btn.is-disabled {
  background: var(--panel);
  border-color: var(--line-field);
  color: var(--muted);
  cursor: not-allowed;
}

.inspector-muted {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--muted);
}

.inspector-warn-list li {
  padding: 4px 8px;
  border-left: 2px solid var(--warn);
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 12px;
  line-height: 18px;
}

.inspector-all-nodes summary {
  min-height: 28px;
  display: flex;
  align-items: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  cursor: pointer;
}

.inspector-node-row {
  width: 100%;
  min-height: 30px;
  padding: 4px 6px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 12px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px;
  text-align: left;
  cursor: pointer;
}

.inspector-node-row:hover {
  background: var(--panel);
}

.inspector-node-row.is-selected {
  background: var(--focus-soft);
  border-color: var(--mark);
}

.node-index-badge {
  padding: 1px 4px;
  border: 1px solid var(--line-field);
  border-radius: 2px;
  font-size: 10px;
  font-weight: 700;
  color: var(--body);
}

.node-index-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-index-time {
  font-size: 11px;
  color: var(--muted);
}

.graph-bottombar {
  flex: 0 0 auto;
  min-height: 36px;
  padding: 6px 16px;
  border-top: 1px solid var(--line);
  background: var(--surface);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 16px;
  font-size: 12px;
  line-height: 18px;
  color: var(--body);
}

.graph-legend {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.graph-legend strong {
  color: var(--ink);
  font-weight: 600;
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--muted);
}

.legend-line {
  display: inline-block;
  width: 18px;
  height: 0;
  border-top: 2px solid var(--env);
}

.legend-line.is-dashed {
  border-top-style: dashed;
}

.legend-line.is-bridge {
  border-top-style: dotted;
}

.graph-boundary-note {
  margin: 0;
  color: var(--muted);
  text-align: right;
}

.mono {
  font-family: var(--f-mono);
}

.muted {
  color: var(--muted);
}

.break-all {
  word-break: break-all;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

@media (max-width: 1279px) {
  .cn-origin-graph-overlay {
    padding: 12px;
  }

  .cn-origin-graph-dialog {
    width: calc(100dvw - 24px);
    height: calc(100dvh - 24px);
  }

  .graph-inspector {
    flex: 0 0 300px;
    width: 300px;
  }

  .graph-pan-hint {
    display: none;
  }
}

@media (max-width: 959px) {
  .cn-origin-graph-overlay {
    padding: 8px;
  }

  .cn-origin-graph-dialog {
    width: calc(100dvw - 16px);
    height: calc(100dvh - 16px);
  }

  .graph-topbar {
    flex-wrap: wrap;
    padding: 6px 10px;
    gap: 8px;
  }

  .graph-body {
    flex-direction: column;
  }

  .graph-inspector {
    flex: 0 0 auto;
    width: 100%;
    height: clamp(160px, 32dvh, 300px);
    border-left: 0;
    border-top: 1px solid var(--line);
  }

  .graph-body.is-inspector-collapsed .graph-inspector {
    height: 40px;
  }

  .inspector-mobile-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 40px;
    padding: 0 12px;
    border-bottom: 1px solid var(--line);
    font-size: 13px;
  }

  .inspector-collapse-btn {
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--line-field);
    border-radius: var(--r-btn);
    background: var(--surface);
    color: var(--ink);
    font-size: 12px;
    cursor: pointer;
  }

  .graph-bottombar {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 6px 10px;
  }

  .graph-boundary-note {
    text-align: left;
  }
}
</style>
