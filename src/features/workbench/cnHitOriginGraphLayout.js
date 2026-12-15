export const ORIGIN_GRAPH_NODE_W = 216;
export const ORIGIN_GRAPH_NODE_H = 88;
export const ORIGIN_GRAPH_COL_GAP = 148;
export const ORIGIN_GRAPH_ROW_GAP = 40;
export const ORIGIN_GRAPH_MARGIN = 32;
export const ORIGIN_GRAPH_LABEL_H = 22;
export const ORIGIN_GRAPH_OBSTACLE_PAD = 8;
export const ORIGIN_GRAPH_LABEL_PAD = 6;

const CORRIDOR_MARGIN_X = 10;
const DUMMY_ROW_HEIGHT = 24;
const DUMMY_TO_DUMMY_GAP = 18;
const CURVE_LABEL_CLEARANCE = 4;

const DASHED_RELATIONS = new Set(['ownedBy', 'scaledBy', 'equippedBy', 'runtimeSource']);

function estimateLabelWidth(text) {
  const str = String(text ?? '');
  let units = 0;
  for (const ch of str) {
    units += ch.charCodeAt(0) > 255 ? 12 : 7;
  }
  return Math.max(44, Math.ceil(units + 16));
}

function rectsOverlap(a, b, pad = 0) {
  return (
    a.x - pad < b.x + b.w &&
    a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h &&
    a.y + a.h + pad > b.y
  );
}

function evalCubic(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  };
}

function estimateSegmentSteps(seg, stepPx = 2.5) {
  const chord =
    Math.hypot(seg.p1.x - seg.p0.x, seg.p1.y - seg.p0.y) +
    Math.hypot(seg.p2.x - seg.p1.x, seg.p2.y - seg.p1.y) +
    Math.hypot(seg.p3.x - seg.p2.x, seg.p3.y - seg.p2.y);
  return Math.max(16, Math.min(260, Math.ceil(chord / stepPx)));
}

function sampleSegmentDense(seg, stepPx = 2.5) {
  const steps = estimateSegmentSteps(seg, stepPx);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    pts.push(evalCubic(seg.p0, seg.p1, seg.p2, seg.p3, i / steps));
  }
  return pts;
}

function sampleEdgeDense(segments, stepPx = 2.5) {
  const pts = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let s = 0; s < segments.length; s++) {
    const segPts = sampleSegmentDense(segments[s], stepPx);
    const startIdx = s === 0 ? 0 : 1;
    for (let i = startIdx; i < segPts.length; i++) {
      const pt = segPts[i];
      pts.push(pt);
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }
  return {
    pts,
    bounds: pts.length
      ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
      : { x: 0, y: 0, w: 0, h: 0 },
  };
}

function pointInRect(pt, rect, pad = 0) {
  return (
    pt.x > rect.x - pad &&
    pt.x < rect.x + rect.w + pad &&
    pt.y > rect.y - pad &&
    pt.y < rect.y + rect.h + pad
  );
}

function edgeSamplesHitRect(sample, rect, pad = 0) {
  if (!sample.pts.length) return false;
  if (!rectsOverlap(sample.bounds, rect, pad)) return false;
  for (let i = 0; i < sample.pts.length; i++) {
    if (pointInRect(sample.pts[i], rect, pad)) return true;
  }
  return false;
}

function compareNodeStable(a, b) {
  const ta = Number.isFinite(a?.timeMs) ? a.timeMs : Number.POSITIVE_INFINITY;
  const tb = Number.isFinite(b?.timeMs) ? b.timeMs : Number.POSITIVE_INFINITY;
  if (ta !== tb) return ta - tb;
  return String(a?.id ?? '').localeCompare(String(b?.id ?? ''));
}

function buildSegmentsFromWaypoints(waypoints) {
  const segments = [];
  const pathParts = [`M ${waypoints[0].x.toFixed(1)} ${waypoints[0].y.toFixed(1)}`];
  for (let s = 0; s < waypoints.length - 1; s++) {
    const p0 = waypoints[s];
    const p3 = waypoints[s + 1];
    const dx = p0.x - p3.x;
    const isHorizontalCorridor = Math.abs(p0.y - p3.y) < 0.01;
    let p1;
    let p2;
    if (isHorizontalCorridor) {
      const step = dx / 3;
      p1 = { x: p0.x - step, y: p0.y };
      p2 = { x: p3.x + step, y: p3.y };
    } else {
      // Strictly keep control points inside [p3.x, p0.x] so cubic Bezier stays inside card-free inter-column gap
      const ctrlOffset = Math.min(Math.abs(dx) * 0.46, Math.max(16, Math.abs(dx) * 0.42));
      const sign = dx >= 0 ? 1 : -1;
      p1 = { x: p0.x - sign * ctrlOffset, y: p0.y };
      p2 = { x: p3.x + sign * ctrlOffset, y: p3.y };
    }
    pathParts.push(
      `C ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`,
    );
    segments.push({ p0, p1, p2, p3, isCorridor: isHorizontalCorridor });
  }
  return { segments, path: pathParts.join(' ') };
}

/**
 * Pure deterministic Sugiyama-style layered layout for Hit Origin DAG.
 * Logical edges point upstream (from=result -> to=source).
 * Visual layout places root on leftmost layer 0 and sources to the right;
 * arrows point LEFT from source to result (landing on result card's right edge).
 *
 * Spanning edges route horizontally through dedicated card-free column corridors
 * (`[colLeft - 10, colRight + 10]`) so all vertical transitions occur strictly
 * inside inter-column gaps, guaranteeing 0px^2 non-endpoint card crossings.
 */
export function layoutCnHitOriginGraph({
  rootId,
  nodes = [],
  edges = [],
  selectedNodeId = null,
} = {}) {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];
  if (!safeNodes.length) {
    return {
      width: ORIGIN_GRAPH_MARGIN * 2,
      height: ORIGIN_GRAPH_MARGIN * 2,
      bounds: { minX: 0, minY: 0, maxX: ORIGIN_GRAPH_MARGIN * 2, maxY: ORIGIN_GRAPH_MARGIN * 2 },
      nodes: [],
      edges: [],
      columns: [],
      crowdedLabelsCollapsed: false,
      hiddenLabelCount: 0,
    };
  }

  const nodeById = new Map(safeNodes.map(n => [n.id, n]));
  const validEdges = safeEdges.filter(e => e && nodeById.has(e.from) && nodeById.has(e.to) && e.from !== e.to);

  // 1. Longest-path layer assignment from rootId (layer 0 = leftmost)
  const layerById = new Map();
  for (const n of safeNodes) layerById.set(n.id, n.id === rootId ? 0 : 1);
  if (rootId && nodeById.has(rootId)) layerById.set(rootId, 0);

  const outgoing = new Map();
  const incoming = new Map();
  for (const n of safeNodes) {
    outgoing.set(n.id, []);
    incoming.set(n.id, []);
  }
  for (const e of validEdges) {
    outgoing.get(e.from).push(e);
    incoming.get(e.to).push(e);
  }

  const maxPasses = safeNodes.length + 2;
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;
    for (const e of validEdges) {
      const fromLayer = layerById.get(e.from) ?? 0;
      const targetLayer = fromLayer + 1;
      if ((layerById.get(e.to) ?? 0) < targetLayer) {
        layerById.set(e.to, targetLayer);
        changed = true;
      }
    }
    if (!changed) break;
  }

  // 2. Build virtual dummy corridor items for multi-layer spanning edges
  const maxLayer = Math.max(0, ...layerById.values());
  const layerItems = Array.from({ length: maxLayer + 1 }, () => []);
  for (const n of safeNodes) {
    layerItems[layerById.get(n.id) ?? 0].push({
      key: n.id,
      isDummy: false,
      node: n,
      height: ORIGIN_GRAPH_NODE_H,
    });
  }

  const edgeDummyKeys = new Map();
  const dummyLinksLeft = new Map();
  const dummyLinksRight = new Map();
  for (let ei = 0; ei < validEdges.length; ei++) {
    const e = validEdges[ei];
    const lFrom = layerById.get(e.from) ?? 0;
    const lTo = layerById.get(e.to) ?? 0;
    const span = lTo - lFrom;
    if (span > 1) {
      const dKeys = [];
      let prevKey = e.from;
      for (let l = lFrom + 1; l < lTo; l++) {
        const dKey = `__dummy:${ei}:${l}`;
        layerItems[l].push({
          key: dKey,
          isDummy: true,
          edgeIndex: ei,
          height: DUMMY_ROW_HEIGHT,
        });
        dKeys.push(dKey);
        if (!dummyLinksRight.has(prevKey)) dummyLinksRight.set(prevKey, []);
        dummyLinksRight.get(prevKey).push(dKey);
        if (!dummyLinksLeft.has(dKey)) dummyLinksLeft.set(dKey, []);
        dummyLinksLeft.get(dKey).push(prevKey);
        prevKey = dKey;
      }
      if (!dummyLinksRight.has(prevKey)) dummyLinksRight.set(prevKey, []);
      dummyLinksRight.get(prevKey).push(e.to);
      if (!dummyLinksLeft.has(e.to)) dummyLinksLeft.set(e.to, []);
      dummyLinksLeft.get(e.to).push(prevKey);
      edgeDummyKeys.set(ei, dKeys);
    }
  }

  for (const col of layerItems) {
    col.sort((a, b) => {
      if (a.isDummy !== b.isDummy) return a.isDummy ? 1 : -1;
      if (a.isDummy && b.isDummy) return a.edgeIndex - b.edgeIndex;
      return compareNodeStable(a.node, b.node);
    });
  }

  // 3. Barycenter crossing minimization (4 sweeps)
  const itemOrder = new Map();
  const rebuildOrder = () => {
    for (const col of layerItems) {
      col.forEach((item, idx) => itemOrder.set(item.key, idx));
    }
  };
  rebuildOrder();

  const edgeIndexMap = new Map(validEdges.map((e, idx) => [e, idx]));
  const neighborsOf = (item, direction) => {
    const keys = [];
    if (!item.isDummy) {
      if (direction === 'left') {
        for (const e of incoming.get(item.key) ?? []) {
          const dKeys = edgeDummyKeys.get(edgeIndexMap.get(e));
          keys.push(dKeys ? dKeys.at(-1) : e.from);
        }
      } else {
        for (const e of outgoing.get(item.key) ?? []) {
          const dKeys = edgeDummyKeys.get(edgeIndexMap.get(e));
          keys.push(dKeys ? dKeys[0] : e.to);
        }
      }
    } else {
      const arr = direction === 'left' ? dummyLinksLeft.get(item.key) : dummyLinksRight.get(item.key);
      if (arr) keys.push(...arr);
    }
    return keys;
  };

  for (let sweep = 0; sweep < 4; sweep++) {
    const forward = sweep % 2 === 0;
    const start = forward ? 1 : maxLayer - 1;
    const end = forward ? maxLayer : 0;
    const step = forward ? 1 : -1;
    for (let l = start; forward ? l <= end : l >= end; l += step) {
      const col = layerItems[l];
      const scores = new Map();
      for (const item of col) {
        const nbrs = neighborsOf(item, forward ? 'left' : 'right')
          .map(k => itemOrder.get(k))
          .filter(v => v != null);
        scores.set(
          item.key,
          nbrs.length ? nbrs.reduce((s, v) => s + v, 0) / nbrs.length : itemOrder.get(item.key),
        );
      }
      col.sort((a, b) => {
        const diff = (scores.get(a.key) ?? 0) - (scores.get(b.key) ?? 0);
        if (Math.abs(diff) > 0.001) return diff;
        if (a.isDummy !== b.isDummy) return a.isDummy ? 1 : -1;
        if (a.isDummy && b.isDummy) return a.edgeIndex - b.edgeIndex;
        return compareNodeStable(a.node, b.node);
      });
      col.forEach((item, idx) => itemOrder.set(item.key, idx));
    }
  }

  // 4. Coordinate assignment (vertical centering of columns, zero card overlap guaranteed)
  const colHeights = layerItems.map(col => {
    if (!col.length) return 0;
    let h = 0;
    for (let i = 0; i < col.length; i++) {
      h += col[i].height;
      if (i > 0) h += col[i].isDummy && col[i - 1].isDummy ? DUMMY_TO_DUMMY_GAP : ORIGIN_GRAPH_ROW_GAP;
    }
    return h;
  });
  const maxColHeight = Math.max(ORIGIN_GRAPH_NODE_H, ...colHeights);

  const posByKey = new Map();
  const placedNodes = [];
  const columns = [];

  for (let l = 0; l <= maxLayer; l++) {
    const col = layerItems[l];
    const colLeftX = ORIGIN_GRAPH_MARGIN + l * (ORIGIN_GRAPH_NODE_W + ORIGIN_GRAPH_COL_GAP);
    const colH = colHeights[l];
    let y = ORIGIN_GRAPH_MARGIN + Math.round((maxColHeight - colH) / 2);
    const colNodeIds = [];
    for (let i = 0; i < col.length; i++) {
      const item = col[i];
      if (i > 0) y += item.isDummy && col[i - 1].isDummy ? DUMMY_TO_DUMMY_GAP : ORIGIN_GRAPH_ROW_GAP;
      if (item.isDummy) {
        posByKey.set(item.key, {
          colLeftX,
          colRightX: colLeftX + ORIGIN_GRAPH_NODE_W,
          x: colLeftX + ORIGIN_GRAPH_NODE_W / 2,
          y: y + item.height / 2,
          w: ORIGIN_GRAPH_NODE_W,
          h: item.height,
          layer: l,
          isDummy: true,
        });
      } else {
        const placed = {
          ...item.node,
          x: colLeftX,
          y,
          w: ORIGIN_GRAPH_NODE_W,
          h: ORIGIN_GRAPH_NODE_H,
          layer: l,
          rowIndex: colNodeIds.length,
        };
        posByKey.set(item.key, placed);
        placedNodes.push(placed);
        colNodeIds.push(placed.id);
      }
      y += item.height;
    }
    columns.push(colNodeIds);
  }

  // 5. Assign vertical ports for parallel/fan edges on each node's right (from) & left (to) sides
  const outEdgesByFrom = new Map();
  const inEdgesByTo = new Map();
  for (let ei = 0; ei < validEdges.length; ei++) {
    const e = validEdges[ei];
    if (!outEdgesByFrom.has(e.from)) outEdgesByFrom.set(e.from, []);
    outEdgesByFrom.get(e.from).push(ei);
    if (!inEdgesByTo.has(e.to)) inEdgesByTo.set(e.to, []);
    inEdgesByTo.get(e.to).push(ei);
  }

  const targetYOf = (edgeIndex, side) => {
    const e = validEdges[edgeIndex];
    const dKeys = edgeDummyKeys.get(edgeIndex);
    const neighborKey = side === 'from'
      ? (dKeys ? dKeys[0] : e.to)
      : (dKeys ? dKeys.at(-1) : e.from);
    const p = posByKey.get(neighborKey);
    return p ? p.y + (p.isDummy ? 0 : p.h / 2) : 0;
  };

  const portYByEdgeFrom = new Map();
  const portYByEdgeTo = new Map();

  for (const [nodeId, edgeIndices] of outEdgesByFrom) {
    const nodePos = posByKey.get(nodeId);
    edgeIndices.sort((a, b) => targetYOf(a, 'from') - targetYOf(b, 'from') || a - b);
    const count = edgeIndices.length;
    const usable = Math.min(ORIGIN_GRAPH_NODE_H - 24, Math.max(0, (count - 1) * 14));
    edgeIndices.forEach((ei, idx) => {
      const offset = count === 1 ? 0 : -usable / 2 + (usable * idx) / (count - 1);
      portYByEdgeFrom.set(ei, nodePos.y + ORIGIN_GRAPH_NODE_H / 2 + offset);
    });
  }

  for (const [nodeId, edgeIndices] of inEdgesByTo) {
    const nodePos = posByKey.get(nodeId);
    edgeIndices.sort((a, b) => targetYOf(a, 'to') - targetYOf(b, 'to') || a - b);
    const count = edgeIndices.length;
    const usable = Math.min(ORIGIN_GRAPH_NODE_H - 24, Math.max(0, (count - 1) * 14));
    edgeIndices.forEach((ei, idx) => {
      const offset = count === 1 ? 0 : -usable / 2 + (usable * idx) / (count - 1);
      portYByEdgeTo.set(ei, nodePos.y + ORIGIN_GRAPH_NODE_H / 2 + offset);
    });
  }

  // 6. Build smooth card-free cubic Bezier paths (source -> result, so marker-end lands on result's right edge)
  const nodeRects = placedNodes.map(n => ({ id: n.id, x: n.x, y: n.y, w: n.w, h: n.h }));
  const arrowRects = [];
  const routedEdges = [];

  for (let ei = 0; ei < validEdges.length; ei++) {
    const e = validEdges[ei];
    const fromNode = posByKey.get(e.from);
    const toNode = posByKey.get(e.to);
    const endX = fromNode.x + ORIGIN_GRAPH_NODE_W; // result card right edge (arrow target)
    const endY = portYByEdgeFrom.get(ei) ?? (fromNode.y + ORIGIN_GRAPH_NODE_H / 2);
    const startX = toNode.x; // source card left edge
    const startY = portYByEdgeTo.get(ei) ?? (toNode.y + ORIGIN_GRAPH_NODE_H / 2);

    const dKeys = edgeDummyKeys.get(ei) ?? [];
    // Route each intermediate column via a pair of horizontal corridor waypoints (right -> left at same y),
    // ensuring ALL vertical ramping occurs strictly inside the card-free inter-column gaps!
    const waypoints = [{ x: startX, y: startY }];
    for (let di = dKeys.length - 1; di >= 0; di--) {
      const dp = posByKey.get(dKeys[di]);
      waypoints.push({ x: dp.colRightX + CORRIDOR_MARGIN_X, y: dp.y });
      waypoints.push({ x: dp.colLeftX - CORRIDOR_MARGIN_X, y: dp.y });
    }
    waypoints.push({ x: endX, y: endY });

    const { segments, path } = buildSegmentsFromWaypoints(waypoints);

    // Reserve arrowhead bounding box at (endX, endY)
    arrowRects.push({ x: endX, y: endY - 6, w: 14, h: 12 });

    // Primary label anchor: midpoint of final inter-column gap segment (nearest result card)
    const lastSeg = segments.at(-1);
    const midPt = evalCubic(lastSeg.p0, lastSeg.p1, lastSeg.p2, lastSeg.p3, 0.5);
    const labelText = e.isBridge ? `${e.label || e.relation} · 路径` : (e.label || e.relation);
    const styleKind = e.isBridge ? 'bridge' : (DASHED_RELATIONS.has(e.relation) ? 'dashed' : 'solid');

    routedEdges.push({
      ...e,
      id: `${e.from}|${e.to}|${e.relation}|${ei}`,
      path,
      segments,
      styleKind,
      startX,
      startY,
      endX,
      endY,
      labelText,
      labelW: estimateLabelWidth(labelText),
      labelH: ORIGIN_GRAPH_LABEL_H,
      anchorX: midPt.x,
      anchorY: midPt.y,
      labelBox: null,
      labelHidden: false,
    });
  }

  // Dense samples for every routed edge to enforce 0px^2 curve-through-label-text avoidance
  const edgeSamples = routedEdges.map(edge => sampleEdgeDense(edge.segments, 2.5));

  // 7. 0px^2 label collision avoidance (0 card / arrow / label / ANY curve overlaps; crowded labels collapse cleanly)
  const placedLabels = [];
  const labelPriority = edge => {
    if (selectedNodeId && (edge.from === selectedNodeId || edge.to === selectedNodeId)) return 0;
    if (edge.from === rootId || edge.to === rootId) return 1;
    return 2;
  };
  const labelOrder = routedEdges
    .map((edge, edgeIndex) => ({ edge, edgeIndex }))
    .sort((a, b) => (
      labelPriority(a.edge) - labelPriority(b.edge) ||
      a.edge.anchorX - b.edge.anchorX ||
      a.edge.anchorY - b.edge.anchorY
    ));

  const tCandidates = [0.5, 0.36, 0.64, 0.24, 0.76];
  let hiddenLabelCount = 0;

  for (const { edge } of labelOrder) {
    let placed = null;

    // Try segments from result-nearest backwards (preferring non-corridor inter-column gap segments, then corridors)
    const segOrder = [];
    for (let s = edge.segments.length - 1; s >= 0; s--) segOrder.push(edge.segments[s]);

    for (const seg of segOrder) {
      if (placed) break;
      const halfW = edge.labelW / 2;
      const halfH = edge.labelH / 2;
      const sideDx = Math.ceil(halfW + 10);
      const offsets = [
        // Prefer crisp close placement directly above or below the curve so even own stroke stays clear of label text
        { dx: 0, dy: -(halfH + 6) },
        { dx: 0, dy: halfH + 6 },
        { dx: -12, dy: -(halfH + 6) },
        { dx: 12, dy: -(halfH + 6) },
        { dx: -12, dy: halfH + 6 },
        { dx: 12, dy: halfH + 6 },
        { dx: -sideDx, dy: 0 },
        { dx: sideDx, dy: 0 },
        { dx: 0, dy: -(halfH + 18) },
        { dx: 0, dy: halfH + 18 },
        { dx: -sideDx, dy: -(halfH + 6) },
        { dx: sideDx, dy: -(halfH + 6) },
        { dx: -sideDx, dy: halfH + 6 },
        { dx: sideDx, dy: halfH + 6 },
        { dx: 0, dy: -(halfH + 34) },
        { dx: 0, dy: halfH + 34 },
      ];

      for (const t of tCandidates) {
        if (placed) break;
        const pt = evalCubic(seg.p0, seg.p1, seg.p2, seg.p3, t);
        for (const { dx, dy } of offsets) {
          const candidate = {
            x: Math.round(pt.x + dx - halfW),
            y: Math.round(pt.y + dy - halfH),
            w: edge.labelW,
            h: edge.labelH,
          };
          if (nodeRects.some(nr => rectsOverlap(candidate, nr, ORIGIN_GRAPH_LABEL_PAD))) continue;
          if (arrowRects.some(ar => rectsOverlap(candidate, ar, ORIGIN_GRAPH_LABEL_PAD))) continue;
          if (placedLabels.some(lr => rectsOverlap(candidate, lr, ORIGIN_GRAPH_LABEL_PAD))) continue;
          // Reject any placement where ANY curve stroke (foreign or own) crosses the label pill
          let hitsAnyCurve = false;
          for (let otherIdx = 0; otherIdx < edgeSamples.length; otherIdx++) {
            if (edgeSamplesHitRect(edgeSamples[otherIdx], candidate, CURVE_LABEL_CLEARANCE)) {
              hitsAnyCurve = true;
              break;
            }
          }
          if (hitsAnyCurve) continue;
          placed = candidate;
          break;
        }
      }
    }

    if (placed) {
      edge.labelBox = placed;
      edge.labelHidden = false;
      placedLabels.push(placed);
    } else {
      edge.labelBox = null;
      edge.labelHidden = true;
      hiddenLabelCount += 1;
    }
  }

  // Compute full bounds including visible labels
  let minX = ORIGIN_GRAPH_MARGIN;
  let minY = ORIGIN_GRAPH_MARGIN;
  let maxX = ORIGIN_GRAPH_MARGIN;
  let maxY = ORIGIN_GRAPH_MARGIN;
  for (const n of placedNodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.w);
    maxY = Math.max(maxY, n.y + n.h);
  }
  for (const e of routedEdges) {
    if (e.labelBox) {
      minX = Math.min(minX, e.labelBox.x);
      minY = Math.min(minY, e.labelBox.y);
      maxX = Math.max(maxX, e.labelBox.x + e.labelBox.w);
      maxY = Math.max(maxY, e.labelBox.y + e.labelBox.h);
    }
  }

  // Shift everything if any label pushed minY < ORIGIN_GRAPH_MARGIN
  const shiftY = minY < ORIGIN_GRAPH_MARGIN ? ORIGIN_GRAPH_MARGIN - minY : 0;
  if (shiftY > 0) {
    for (const n of placedNodes) n.y += shiftY;
    for (const e of routedEdges) {
      e.startY += shiftY;
      e.endY += shiftY;
      e.anchorY += shiftY;
      if (e.labelBox) e.labelBox.y += shiftY;
      const parts = [];
      for (let s = 0; s < e.segments.length; s++) {
        const seg = e.segments[s];
        seg.p0.y += shiftY;
        seg.p1.y += shiftY;
        seg.p2.y += shiftY;
        seg.p3.y += shiftY;
        if (s === 0) parts.push(`M ${seg.p0.x.toFixed(1)} ${seg.p0.y.toFixed(1)}`);
        parts.push(
          `C ${seg.p1.x.toFixed(1)} ${seg.p1.y.toFixed(1)}, ${seg.p2.x.toFixed(1)} ${seg.p2.y.toFixed(1)}, ${seg.p3.x.toFixed(1)} ${seg.p3.y.toFixed(1)}`,
        );
      }
      e.path = parts.join(' ');
    }
    minY += shiftY;
    maxY += shiftY;
  }

  const width = Math.ceil(maxX + ORIGIN_GRAPH_MARGIN);
  const height = Math.ceil(maxY + ORIGIN_GRAPH_MARGIN);

  return {
    width,
    height,
    bounds: { minX, minY, maxX, maxY },
    nodes: placedNodes,
    edges: routedEdges,
    columns,
    crowdedLabelsCollapsed: hiddenLabelCount > 0,
    hiddenLabelCount,
  };
}

/**
 * Geometric contract verifier for unit tests & layout stress tests:
 * densely samples every cubic Bezier (~2px intervals) and confirms:
 * - 0px^2 card-card, label-label, label-card overlaps
 * - 0 non-endpoint curve-card crossings
 * - 0 curve-label text box crossings (both foreign-edge and any-edge)
 */
export function verifyCnHitOriginGraphGeometry(layout) {
  const nodes = layout?.nodes ?? [];
  const edges = layout?.edges ?? [];
  let nodeOverlaps = 0;
  let labelOverlaps = 0;
  let labelNodeOverlaps = 0;
  let curveNodeCrossings = 0;
  let curveForeignLabelCrossings = 0;
  let curveAnyLabelCrossings = 0;

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (rectsOverlap(nodes[i], nodes[j], 0)) nodeOverlaps += 1;
    }
  }

  const visibleLabels = edges.filter(e => e.labelBox && !e.labelHidden);
  for (let i = 0; i < visibleLabels.length; i++) {
    for (let j = i + 1; j < visibleLabels.length; j++) {
      if (rectsOverlap(visibleLabels[i].labelBox, visibleLabels[j].labelBox, 0)) labelOverlaps += 1;
    }
    for (const n of nodes) {
      if (rectsOverlap(visibleLabels[i].labelBox, n, 0)) labelNodeOverlaps += 1;
    }
  }

  for (const e of edges) {
    const others = nodes.filter(n => n.id !== e.from && n.id !== e.to);
    const sample = sampleEdgeDense(e.segments ?? [], 2);
    const hitCards = new Set();
    const hitForeignLabels = new Set();
    const hitAnyLabels = new Set();

    for (let i = 0; i < sample.pts.length; i++) {
      const pt = sample.pts[i];
      for (const n of others) {
        if (pointInRect(pt, n, 0)) hitCards.add(n.id);
      }
      for (const lv of visibleLabels) {
        if (pointInRect(pt, lv.labelBox, 0)) {
          hitAnyLabels.add(lv.id);
          if (lv.id !== e.id) hitForeignLabels.add(lv.id);
        }
      }
    }

    if (hitCards.size > 0) curveNodeCrossings += 1;
    if (hitForeignLabels.size > 0) curveForeignLabelCrossings += 1;
    if (hitAnyLabels.size > 0) curveAnyLabelCrossings += 1;
  }

  return {
    ok: (
      nodeOverlaps === 0 &&
      labelOverlaps === 0 &&
      labelNodeOverlaps === 0 &&
      curveNodeCrossings === 0 &&
      curveForeignLabelCrossings === 0 &&
      curveAnyLabelCrossings === 0
    ),
    nodeOverlaps,
    labelOverlaps,
    labelNodeOverlaps,
    curveNodeCrossings,
    curveForeignLabelCrossings,
    curveAnyLabelCrossings,
  };
}
