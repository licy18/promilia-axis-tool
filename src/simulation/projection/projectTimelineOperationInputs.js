import {
  AZPR_PC_DEFAULT_INPUT_PROFILE_ID,
  resolveAzPrActionInputBinding,
  resolveAzPrSwitchInputBinding,
} from '../../domain/azprInputCommandProfile';
import { isVerifiedKiboJointAttack } from '../../domain/verifiedJointAttackContract';
import { isSwitchTriggeredDerivedAction } from '../generation/switchTriggeredActionGeneration';

export const TIMELINE_OPERATION_INPUT_SCHEMA_VERSION = 1;
export const TIMELINE_OPERATION_INPUT_CONTRACT_NAME =
  'AzPrTimelineOperationInputProjection';
const planningDerivedKinds = new Set(['star-carry', 'entry-skill', 'exit-skill', 'pet-response', 'pet-triggered-cast']);

export function indexCnAutomaticHoldReceipts(receipts) {
  const byInputId = new Map();
  for (const receipt of receipts ?? []) {
    if (receipt.durationMs != null || !(
      receipt.mode === 'automatic-source-final-stage' && receipt.status === 'source-release-resolved' ||
      receipt.mode === 'automatic-source-hold' && receipt.status === 'source-hold-body'
    )) continue;
    const inputId = receipt.semanticActionId ?? receipt.actionId;
    if (inputId != null) byInputId.set(inputId, byInputId.has(inputId) ? null : receipt);
  }
  return byInputId;
}

export function projectCnAutomaticHoldEvidence({ action, output, priorInput, actorId, observationEndMs, receipt, fullChargeTailMs }) {
  if (action.id == null || actorId == null || action.chargeDurationMs != null || !receipt || output?.id !== action.id ||
      output.actorId !== actorId || output.startMs !== action.startMs ||
      priorInput?.actionId !== action.id || priorInput.skillId !== action.skillId ||
      receipt.actorId !== actorId || (receipt.semanticActionId ?? receipt.actionId) !== action.id ||
      receipt.semanticActionId != null && receipt.semanticInputStartMs !== action.startMs) return null;

  // timeMs is the dispatched successor's time and may include a delay after release.
  const resolvedRelease = receipt.status === 'source-release-resolved';
  const releaseMs = resolvedRelease ? receipt.inputTimeMs :
    receipt.stoppedAtMs === fullChargeTailMs ? fullChargeTailMs : null;
  if (!Number.isFinite(releaseMs) || releaseMs <= action.startMs ||
      !Number.isFinite(observationEndMs) || releaseMs > observationEndMs) return null;
  return {
    effectiveHoldDurationMs: releaseMs - action.startMs,
    effectiveHoldEvidence: {
      inputActionId: action.id, actorId, inputSkillId: action.skillId, inputStartMs: action.startMs,
      source: resolvedRelease ? 'source-release' : 'summer-spear',
    },
  };
}

export function projectTimelineOperationInputs({
  actions = [],
  actors = [],
  controlledActorTimeline = null,
  planningMode = false,
  durationMs = 0,
  resolveActionMapping = () => null,
} = {}) {
  const normalizedDurationMs = Math.max(0, finiteNumber(durationMs));
  const transitionsByActionId = new Map(
    (controlledActorTimeline?.transitions ?? []).map(transition => [
      String(transition.actionId ?? ''),
      transition,
    ])
  );
  const jointAttackPairs = planningMode ? new Map() : createJointAttackPairs(actions, actors, resolveActionMapping);
  const pairedKiboActionIds = new Set(
    [...jointAttackPairs.values()].map(pair => pair.kiboAction.id)
  );
  const markers = [];

  for (const action of actions) {
    if (action.sourceTriggeredFragment || action.derivedReadonly || action.nativePetAi ||
      planningMode && (action.sourceSwitchTriggerPhase || isSwitchTriggeredDerivedAction(action) || planningDerivedKinds.has(action.actionKind))) {
      continue;
    }
    const actionMapping = resolveActionMapping(action);
    if (!planningMode && isVerifiedKiboJointAttack(action, actionMapping)) continue;
    const jointAttackPair = jointAttackPairs.get(action.id) ?? null;
    if (!planningMode && isActorJointAttack(action) && !jointAttackPair) continue;
    const marker =
      action?.type === 'switch'
        ? createSwitchMarker({
            action,
            actors,
            transition: planningMode ? null : transitionsByActionId.get(String(action.id ?? '')),
            durationMs: normalizedDurationMs,
          })
        : createActionMarker({
            action,
            durationMs: normalizedDurationMs,
            actionMapping,
            actorSlot: resolveActorSlot(action, actors),
            jointAttackPair,
            planningMode,
          });
    if (marker) markers.push(marker);
  }

  markers.sort(
    (left, right) =>
      left.startMs - right.startMs || left.id.localeCompare(right.id)
  );
  return {
    schemaVersion: TIMELINE_OPERATION_INPUT_SCHEMA_VERSION,
    contractName: TIMELINE_OPERATION_INPUT_CONTRACT_NAME,
    profileId: AZPR_PC_DEFAULT_INPUT_PROFILE_ID,
    sourceKind: 'azpr-project-action-input-projection',
    status: 'timeline-operation-input-projection-ready',
    markers,
    summary: {
      markerCount: markers.length,
      pressCount: markers.filter(marker => marker.mode === 'press').length,
      holdCount: markers.filter(marker => marker.mode === 'hold').length,
      unresolvedCount: markers.filter(marker => !marker.applied).length,
      jointAttackCount: planningMode ? markers.filter(marker => marker.command === 'joint-attack').length : jointAttackPairs.size,
      pairedKiboActionCount: pairedKiboActionIds.size,
    },
    applied: true,
  };
}

export function layoutTimelineOperationMarkers(
  markers = [],
  {
    durationMs = 0,
    trackWidthPx = 900,
    pressWidthPx,
    denseMousePressWidthPx = 9,
    holdLabelMinWidthPx,
    gapPx,
    compact = false,
    maxRows = 2,
    minHitWidthPx = 24,
    clusterMinWidthPx = 24,
  } = {}
) {
  const normalizedDurationMs = Math.max(1, finiteNumber(durationMs));
  const normalizedTrackWidthPx = Math.max(1, finiteNumber(trackWidthPx));
  const sortedMarkers = [...markers].sort(
    (left, right) =>
      left.startMs - right.startMs || left.id.localeCompare(right.id)
  );

  if (!compact) {
    const normalizedPressWidthPx = Math.max(1, finiteNumber(pressWidthPx ?? 30));
    const normalizedHoldWidthPx = Math.max(1, finiteNumber(holdLabelMinWidthPx ?? 68));
    const normalizedGapPx = Math.max(0, finiteNumber(gapPx ?? 3));
    const rowEnds = [];
    const positionedMarkers = sortedMarkers.map(marker => {
      const leftPx =
        (clamp(marker.startMs, 0, normalizedDurationMs) /
          normalizedDurationMs) *
        normalizedTrackWidthPx;
      const intervalWidthPx =
        marker.mode === 'hold'
          ? (Math.max(
              0,
              clamp(marker.endMs ?? marker.startMs, 0, normalizedDurationMs) -
                clamp(marker.startMs, 0, normalizedDurationMs)
            ) /
              normalizedDurationMs) *
            normalizedTrackWidthPx
          : normalizedPressWidthPx;
      const widthPx = Math.max(
        marker.mode === 'hold' ? normalizedHoldWidthPx : normalizedPressWidthPx,
        intervalWidthPx
      );
      const rightPx = leftPx + widthPx;
      let rowIndex = rowEnds.findIndex(
        occupiedRight => occupiedRight + normalizedGapPx <= leftPx
      );
      if (rowIndex < 0) {
        rowIndex = rowEnds.length;
        rowEnds.push(rightPx);
      } else {
        rowEnds[rowIndex] = rightPx;
      }
      return {
        ...marker,
        rowIndex,
        leftPx,
        anchorLeftPx: leftPx,
        isEndClamped: false,
        bodyWidthPx: widthPx,
        intervalWidthPx,
        widthPx,
        rightPx,
        hitLeftPx: leftPx,
        hitWidthPx: widthPx,
        visualOffsetPx: 0,
        hasHoldInterval:
          marker.mode === 'hold' &&
          marker.endMs != null &&
          Number(marker.endMs) > marker.startMs &&
          intervalWidthPx > 0,
        isDenseMouse: false,
      };
    });
    return {
      markers: positionedMarkers,
      clusters: [],
      holdIntervals: [],
      rowCount: Math.max(1, rowEnds.length),
      densityMode: 'default',
    };
  }

  const normalizedPressWidthPx = Math.max(1, finiteNumber(pressWidthPx ?? 14));
  const normalizedDenseMouseWidthPx = Math.max(1, finiteNumber(denseMousePressWidthPx ?? 9));
  const normalizedHoldWidthPx = Math.max(1, finiteNumber(holdLabelMinWidthPx ?? 14));
  const normalizedGapPx = Math.max(0, finiteNumber(gapPx ?? 1));
  const normalizedMaxRows = Math.max(1, Math.floor(finiteNumber(maxRows || 2)));
  const normalizedMinHitWidthPx = Math.max(1, finiteNumber(minHitWidthPx ?? 24));
  const normalizedClusterMinWidthPx = Math.max(1, finiteNumber(clusterMinWidthPx ?? 24));

  const buildCompactItems = useDenseMouse =>
    sortedMarkers.map(marker => {
      const clampedStartMs = clamp(marker.startMs, 0, normalizedDurationMs);
      const anchorLeftPx =
        (clampedStartMs / normalizedDurationMs) * normalizedTrackWidthPx;
      const isMousePress = isMouseKeyCode(marker.keyCode) && marker.mode === 'press';
      const isDenseMouse = Boolean(useDenseMouse && isMousePress);
      const bodyWidthPx =
        marker.mode === 'hold'
          ? normalizedHoldWidthPx
          : isDenseMouse
            ? normalizedDenseMouseWidthPx
            : normalizedPressWidthPx;
      const hasKnownHoldEnd =
        marker.mode === 'hold' &&
        marker.endMs != null &&
        Number.isFinite(Number(marker.endMs)) &&
        Number(marker.endMs) > marker.startMs;
      const clampedEndMs = hasKnownHoldEnd
        ? clamp(marker.endMs, clampedStartMs, normalizedDurationMs)
        : clampedStartMs;
      const intervalWidthPx = hasKnownHoldEnd
        ? ((clampedEndMs - clampedStartMs) / normalizedDurationMs) *
          normalizedTrackWidthPx
        : marker.mode === 'hold'
          ? 0
          : bodyWidthPx;
      const { leftPx, isEndClamped } = resolveEndClampedLeftPx(
        anchorLeftPx,
        bodyWidthPx,
        normalizedTrackWidthPx
      );
      const rightPx = leftPx + bodyWidthPx;
      return {
        ...marker,
        anchorLeftPx,
        leftPx,
        isEndClamped,
        bodyWidthPx,
        widthPx: bodyWidthPx,
        rightPx,
        intervalWidthPx,
        hasHoldInterval: hasKnownHoldEnd && intervalWidthPx > 0,
        isDenseMouse,
      };
    });

  const pass1Items = buildCompactItems(false);
  const pass1 = assignCompactRowsUnbounded(pass1Items, normalizedGapPx);
  let chosenItems = pass1.items;
  let chosenRowCount = pass1.rowCount;
  let useDenseMouse = false;

  if (pass1.rowCount > 1) {
    const pass2Items = buildCompactItems(true);
    const pass2 = assignCompactRowsUnbounded(pass2Items, normalizedGapPx);
    if (pass2.rowCount < pass1.rowCount) {
      chosenItems = pass2.items;
      chosenRowCount = pass2.rowCount;
      useDenseMouse = true;
    }
  }

  let placedEntries;
  if (chosenRowCount <= normalizedMaxRows) {
    placedEntries = chosenItems.map(item => ({
      kind: 'marker',
      rowIndex: item.rowIndex,
      leftPx: item.leftPx,
      rightPx: item.rightPx,
      widthPx: item.widthPx,
      item,
    }));
  } else {
    placedEntries = resolveCompactOverflowEntries(chosenItems, {
      maxRows: normalizedMaxRows,
      gapPx: normalizedGapPx,
      trackWidthPx: normalizedTrackWidthPx,
      clusterMinWidthPx: normalizedClusterMinWidthPx,
    });
  }

  const finalRowCount = Math.max(
    1,
    placedEntries.reduce((max, entry) => Math.max(max, entry.rowIndex + 1), 0)
  );
  assignCompactHitBoxes(placedEntries, {
    rowCount: finalRowCount,
    trackWidthPx: normalizedTrackWidthPx,
    minHitWidthPx: normalizedMinHitWidthPx,
  });

  const positionedMarkers = [];
  const positionedClusters = [];
  const holdBarSources = [];

  for (const entry of placedEntries) {
    if (entry.kind === 'marker') {
      const positioned = {
        ...entry.item,
        rowIndex: entry.rowIndex,
        hitLeftPx: entry.hitLeftPx,
        hitWidthPx: entry.hitWidthPx,
        visualOffsetPx: entry.visualOffsetPx,
      };
      positionedMarkers.push(positioned);
      if (positioned.hasHoldInterval) {
        holdBarSources.push(positioned);
      }
    } else {
      const cluster = {
        ...entry.cluster,
        rowIndex: entry.rowIndex,
        hitLeftPx: entry.hitLeftPx,
        hitWidthPx: entry.hitWidthPx,
        visualOffsetPx: entry.visualOffsetPx,
      };
      positionedClusters.push(cluster);
      for (const item of cluster.items) {
        if (item.hasHoldInterval) {
          holdBarSources.push({ ...item, rowIndex: entry.rowIndex });
        }
      }
    }
  }

  positionedMarkers.sort(
    (left, right) =>
      left.startMs - right.startMs || left.id.localeCompare(right.id)
  );
  positionedClusters.sort(
    (left, right) =>
      left.startMs - right.startMs || left.id.localeCompare(right.id)
  );

  const holdIntervals = layoutCompactHoldIntervals(holdBarSources, {
    trackWidthPx: normalizedTrackWidthPx,
  });

  return {
    markers: positionedMarkers,
    clusters: positionedClusters,
    holdIntervals,
    rowCount: finalRowCount,
    densityMode: useDenseMouse ? 'dense' : 'normal',
  };
}

const COMPACT_END_LEADER_GAP_PX = 4;

function resolveEndClampedLeftPx(anchorLeftPx, widthPx, trackWidthPx) {
  if (anchorLeftPx + widthPx <= trackWidthPx + 0.01) {
    return {
      leftPx: clamp(anchorLeftPx, 0, Math.max(0, trackWidthPx - widthPx)),
      isEndClamped: false,
    };
  }
  const leaderReservePx = Math.min(
    COMPACT_END_LEADER_GAP_PX,
    Math.max(0, trackWidthPx - widthPx)
  );
  const retractedLeftPx = Math.max(
    0,
    Math.min(
      trackWidthPx - widthPx - leaderReservePx,
      anchorLeftPx - widthPx - leaderReservePx
    )
  );
  return {
    leftPx: retractedLeftPx,
    isEndClamped: anchorLeftPx - retractedLeftPx > 0.01,
  };
}

function isMouseKeyCode(keyCode) {
  return keyCode === 'Mouse0' || keyCode === 'Mouse1';
}

function intervalsOverlap(leftA, rightA, leftB, rightB, gapPx) {
  return leftA < rightB + gapPx && leftB < rightA + gapPx;
}

function assignCompactRowsUnbounded(items, gapPx) {
  const rows = [];
  const placed = items.map(item => {
    let rowIndex = rows.findIndex(
      rowIntervals =>
        !rowIntervals.some(existing =>
          intervalsOverlap(item.leftPx, item.rightPx, existing.leftPx, existing.rightPx, gapPx)
        )
    );
    if (rowIndex < 0) {
      rowIndex = rows.length;
      rows.push([]);
    }
    rows[rowIndex].push({ leftPx: item.leftPx, rightPx: item.rightPx });
    return { ...item, rowIndex };
  });
  return {
    items: placed,
    rowCount: Math.max(1, rows.length),
  };
}

function buildCompactClusterMeta(rawItems, { trackWidthPx, clusterMinWidthPx }) {
  const items = [...rawItems].sort(
    (left, right) =>
      left.startMs - right.startMs || left.id.localeCompare(right.id)
  );
  const count = items.length;
  const countText = count > 99 ? '99+' : String(count);
  const first = items[0];
  const singleKey = items.every(
    item => item.keyCode === first.keyCode && item.mode === first.mode
  );
  const sameActorSlot = items.every(item => item.actorSlot === first.actorSlot);
  const isMouse = singleKey && isMouseKeyCode(first.keyCode);
  const widthPx = singleKey
    ? Math.max(
        clusterMinWidthPx,
        Math.ceil((isMouse ? 13 : 11) + (1 + countText.length) * 6 + 6)
      )
    : Math.max(
        clusterMinWidthPx,
        Math.ceil(countText.length * 6.5 + 14 + 6)
      );
  const anchorLeftPx = first.anchorLeftPx;
  const { leftPx, isEndClamped } = resolveEndClampedLeftPx(
    anchorLeftPx,
    widthPx,
    trackWidthPx
  );
  const rightPx = leftPx + widthPx;
  const tickLeftsPx = [];
  for (const item of items) {
    if (!tickLeftsPx.some(x => Math.abs(x - item.anchorLeftPx) < 0.25)) {
      tickLeftsPx.push(item.anchorLeftPx);
    }
  }
  return {
    id: `operation-cluster-${first.id}-${count}`,
    items,
    count,
    countText,
    singleKey,
    keyCode: singleKey ? first.keyCode : null,
    keyLabel: singleKey ? first.keyLabel : null,
    mode: singleKey ? first.mode : null,
    command: singleKey ? first.command : 'mixed',
    actorSlot: sameActorSlot ? first.actorSlot : null,
    labelText: singleKey ? `×${countText}` : `${countText} 次`,
    startMs: first.startMs,
    endMs: items[items.length - 1].startMs,
    anchorLeftPx,
    leftPx,
    widthPx,
    rightPx,
    isEndClamped,
    tickLeftsPx,
  };
}

function resolveCompactOverflowEntries(
  items,
  { maxRows, gapPx, trackWidthPx, clusterMinWidthPx }
) {
  const entries = [];
  const findFreeRow = (leftPx, rightPx) => {
    for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
      const blocked = entries.some(
        entry =>
          entry.rowIndex === rowIndex &&
          intervalsOverlap(leftPx, rightPx, entry.leftPx, entry.rightPx, gapPx)
      );
      if (!blocked) return rowIndex;
    }
    return -1;
  };
  const collectItems = entry => (entry.kind === 'cluster' ? entry.cluster.items : [entry.item]);

  let index = 0;
  while (index < items.length) {
    const item = items[index];
    const freeRow = findFreeRow(item.leftPx, item.rightPx);
    if (freeRow >= 0) {
      entries.push({
        kind: 'marker',
        rowIndex: freeRow,
        leftPx: item.leftPx,
        rightPx: item.rightPx,
        widthPx: item.widthPx,
        item,
      });
      index += 1;
      continue;
    }

    const clusterItems = [item];
    const absorbOverlappingEntries = (leftPx, rightPx) => {
      let absorbed = false;
      for (let entryIndex = entries.length - 1; entryIndex >= 0; entryIndex -= 1) {
        const existing = entries[entryIndex];
        if (intervalsOverlap(leftPx, rightPx, existing.leftPx, existing.rightPx, gapPx)) {
          clusterItems.push(...collectItems(existing));
          entries.splice(entryIndex, 1);
          absorbed = true;
        }
      }
      return absorbed;
    };

    absorbOverlappingEntries(item.leftPx, item.rightPx);
    let cluster = buildCompactClusterMeta(clusterItems, {
      trackWidthPx,
      clusterMinWidthPx,
    });

    while (true) {
      let expanded = false;
      while (
        index + 1 < items.length &&
        intervalsOverlap(
          items[index + 1].leftPx,
          items[index + 1].rightPx,
          cluster.leftPx,
          cluster.rightPx,
          gapPx
        )
      ) {
        index += 1;
        clusterItems.push(items[index]);
        cluster = buildCompactClusterMeta(clusterItems, {
          trackWidthPx,
          clusterMinWidthPx,
        });
        expanded = true;
      }
      const clusterRow = findFreeRow(cluster.leftPx, cluster.rightPx);
      if (clusterRow >= 0) {
        entries.push({
          kind: 'cluster',
          rowIndex: clusterRow,
          leftPx: cluster.leftPx,
          rightPx: cluster.rightPx,
          widthPx: cluster.widthPx,
          cluster,
        });
        break;
      }
      const absorbedBack = absorbOverlappingEntries(cluster.leftPx, cluster.rightPx);
      if (absorbedBack) {
        cluster = buildCompactClusterMeta(clusterItems, {
          trackWidthPx,
          clusterMinWidthPx,
        });
        continue;
      }
      if (!expanded) {
        entries.push({
          kind: 'cluster',
          rowIndex: 0,
          leftPx: cluster.leftPx,
          rightPx: cluster.rightPx,
          widthPx: cluster.widthPx,
          cluster,
        });
        break;
      }
    }
    index += 1;
  }

  return entries;
}

function assignCompactHitBoxes(entries, { rowCount, trackWidthPx, minHitWidthPx }) {
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const rowEntries = entries
      .filter(entry => entry.rowIndex === rowIndex)
      .sort((left, right) => left.leftPx - right.leftPx);
    for (let index = 0; index < rowEntries.length; index += 1) {
      const entry = rowEntries[index];
      const prevEntry = index > 0 ? rowEntries[index - 1] : null;
      const nextEntry = index + 1 < rowEntries.length ? rowEntries[index + 1] : null;
      const targetHitWidth = Math.min(
        trackWidthPx,
        Math.max(entry.widthPx, minHitWidthPx)
      );
      if (nextEntry) {
        const availableRight = Math.max(
          entry.widthPx,
          Math.min(nextEntry.leftPx - entry.leftPx, trackWidthPx - entry.leftPx)
        );
        entry.hitLeftPx = entry.leftPx;
        entry.hitWidthPx = Math.min(targetHitWidth, availableRight);
      } else {
        const trackRemaining = Math.max(0, trackWidthPx - entry.leftPx);
        if (trackRemaining >= targetHitWidth) {
          entry.hitLeftPx = entry.leftPx;
          entry.hitWidthPx = targetHitWidth;
        } else {
          const minAllowedLeft = prevEntry
            ? prevEntry.hitLeftPx + prevEntry.hitWidthPx
            : 0;
          const desiredLeft = Math.max(
            minAllowedLeft,
            Math.max(0, trackWidthPx - targetHitWidth)
          );
          entry.hitLeftPx = Math.min(entry.leftPx, desiredLeft);
          entry.hitWidthPx = Math.max(
            entry.widthPx,
            Math.min(targetHitWidth, Math.max(0, trackWidthPx - entry.hitLeftPx))
          );
        }
      }
      entry.visualOffsetPx = Math.max(0, entry.leftPx - entry.hitLeftPx);
    }
  }
}

function layoutCompactHoldIntervals(holdBarSources, { trackWidthPx }) {
  const byRow = new Map();
  for (const source of holdBarSources) {
    const leftPx = clamp(source.anchorLeftPx, 0, trackWidthPx);
    const widthPx = Math.max(0, Math.min(source.intervalWidthPx, trackWidthPx - leftPx));
    if (!(widthPx > 0)) continue;
    const rowList = byRow.get(source.rowIndex) ?? [];
    rowList.push({
      id: `hold-bar-${source.id}`,
      operationId: source.id,
      actionId: source.actionId,
      rowIndex: source.rowIndex,
      leftPx,
      widthPx,
      rightPx: leftPx + widthPx,
      startMs: source.startMs,
      endMs: source.endMs,
    });
    byRow.set(source.rowIndex, rowList);
  }

  const result = [];
  for (const [, rowBars] of byRow) {
    rowBars.sort((left, right) => left.leftPx - right.leftPx || left.id.localeCompare(right.id));
    const subLaneEnds = [-Infinity, -Infinity];
    const overlappedFlags = rowBars.map((bar, index) =>
      rowBars.some(
        (other, otherIndex) =>
          otherIndex !== index && bar.leftPx < other.rightPx && other.leftPx < bar.rightPx
      )
    );
    rowBars.forEach((bar, index) => {
      const isOverlapped = overlappedFlags[index];
      let subLane = 0;
      if (isOverlapped) {
        subLane = subLaneEnds[0] <= bar.leftPx ? 0 : subLaneEnds[1] <= bar.leftPx ? 1 : (index % 2);
        subLaneEnds[subLane] = Math.max(subLaneEnds[subLane], bar.rightPx);
      }
      result.push({
        ...bar,
        isOverlapped,
        subLane,
        yOffsetPx: isOverlapped ? (subLane === 0 ? 19 : 21) : 20,
        heightPx: isOverlapped ? 1 : 2,
        capHeightPx: isOverlapped ? 2 : 3,
      });
    });
  }
  return result;
}

function createActionMarker({
  action,
  durationMs,
  actionMapping,
  actorSlot,
  jointAttackPair,
  planningMode,
}) {
  const binding = resolveAzPrActionInputBinding(action, actionMapping);
  if (!binding) return null;
  const inputTrigger = planningMode ? action.inputTrigger : resolveActionInputTrigger(action, actionMapping);
  const declaredHoldMs = planningMode ? Math.max(0, finiteNumber(action.chargeDurationMs)) : 0;
  const evidence = action.effectiveHoldEvidence;
  const autoHoldMs = planningMode && binding.command === 'charged-attack' && action.chargeDurationMs == null &&
    action.timing?.status !== 'stale' && !action.displayTimingPending && evidence &&
    evidence.inputActionId === action.id && evidence.actorId === action.actorId &&
    evidence.inputSkillId === (action.inputSkillId ?? action.skillId) && evidence.inputStartMs === action.startMs
    ? Math.max(0, finiteNumber(action.effectiveHoldDurationMs))
    : 0;
  const mode = declaredHoldMs > 0 || autoHoldMs > 0 ? 'hold' : inputTrigger?.mode ??
    (planningMode ? action.inputMode : undefined) ?? binding.defaultMode ?? 'press';
  const requestedHoldMs = declaredHoldMs || autoHoldMs || finiteNumber(inputTrigger?.holdTriggerTimeMs);
  const holdDurationMs = mode === 'hold' && requestedHoldMs > 0 ? requestedHoldMs : null;
  const contextualInputScheduling = planningMode ? null : action.contextualInputScheduling ?? null;
  const physicalInput = planningMode ? null : action.physicalInput ?? null;
  const physicalFrameRate =
    finiteNumber(inputTrigger?.physicalInput?.frameRate) || 60;
  const physicalPressMs =
    mode === 'hold' && physicalInput?.pressFrame != null
      ? (finiteNumber(physicalInput.pressFrame) * 1000) / physicalFrameRate
      : null;
  const startMs = clamp(
    finiteNumber(
      physicalPressMs ??
        contextualInputScheduling?.inputTimeMs ??
        action.startMs
    ),
    0,
    durationMs
  );
  const endMs =
    mode === 'hold' && physicalInput?.executionFrame != null
      ? clamp(
          (finiteNumber(physicalInput.executionFrame) * 1000) /
            physicalFrameRate,
          startMs,
          durationMs
        )
      : holdDurationMs == null
        ? null
        : clamp(startMs + holdDurationMs, startMs, durationMs);
  const holdResolved = mode !== 'hold' || endMs > startMs;
  return {
    schemaVersion: TIMELINE_OPERATION_INPUT_SCHEMA_VERSION,
    id: `operation-action-${action.id}`,
    command: binding.command,
    mode,
    keyCode: binding.keyCode,
    keyLabel: binding.keyLabel,
    displayLabel:
      mode === 'hold' ? `${binding.keyLabel} (Hold)` : binding.keyLabel,
    startMs,
    endMs,
    durationMs: endMs == null ? 0 : endMs - startMs,
    holdDurationSource: mode === 'hold' && endMs > startMs
      ? declaredHoldMs > 0 ? 'declared' : autoHoldMs > 0 ? 'auto-full-charge' : 'trigger'
      : null,
    actionId: String(action.id ?? ''),
    relatedActionIds: jointAttackPair
      ? [String(action.id), String(jointAttackPair.kiboAction.id)]
      : [String(action.id ?? '')],
    switchTransitionId: null,
    actionName: jointAttackPair
      ? `${action.name} + ${jointAttackPair.kiboAction.name}`
      : String(action.name ?? action.actionKind ?? binding.command),
    actionKind: action.inputActionKind ?? action.actionKind ?? action.type,
    actorSlot,
    executionStartMs: finiteNumber(
      contextualInputScheduling?.executionStartMs ?? action.startMs
    ),
    predecessorEffectiveEndMs:
      contextualInputScheduling?.predecessorEffectiveEndMs ?? null,
    contextualInputScheduling,
    physicalInput,
    attackSequenceIndex: positiveIntegerOrNull(action.attackSequenceIndex),
    sourceKind: binding.sourceKind,
    sourceIdentity: binding.sourceIdentity,
    triggerSourceKind: inputTrigger?.sourceKind ?? null,
    triggerSourceIdentity: inputTrigger?.sourceIdentity ?? null,
    confidence: holdResolved
      ? binding.confidence
      : (inputTrigger?.confidence ?? 'low'),
    status: holdResolved
      ? binding.status
      : 'timeline-operation-hold-duration-unresolved',
    applied: holdResolved,
  };
}

function createJointAttackPairs(actions, actors, resolveActionMapping) {
  const actorById = new Map(
    actors.filter(Boolean).map(actor => [String(actor.id ?? ''), actor])
  );
  const kiboCombos = actions.filter(action =>
    isVerifiedKiboJointAttack(action, resolveActionMapping(action))
  );
  const pairs = new Map();
  for (const action of actions.filter(isActorJointAttack)) {
    const actor = actorById.get(String(action.actorId ?? '')) ?? action.actor;
    const configuredKiboId = positiveIntegerOrNull(actor?.loadout?.kiboId);
    if (configuredKiboId == null) continue;
    const frameIndex = timelineFrameIndex(action.startMs);
    const kiboAction = kiboCombos.find(
      candidate =>
        String(candidate.actorId ?? '') === String(action.actorId ?? '') &&
        positiveIntegerOrNull(candidate.kiboId) === configuredKiboId &&
        timelineFrameIndex(candidate.startMs) === frameIndex
    );
    if (kiboAction) {
      pairs.set(action.id, { actorAction: action, kiboAction, frameIndex });
    }
  }
  return pairs;
}

function isActorJointAttack(action) {
  return action.type === 'skill' && action.actionKind === 'star-combo';
}

function timelineFrameIndex(timeMs) {
  return Math.round(finiteNumber(timeMs) / (1000 / 60));
}

function createSwitchMarker({ action, actors, transition, durationMs }) {
  const binding = resolveAzPrSwitchInputBinding({ action, actors });
  if (!binding) return null;
  const targetActor = actors[binding.slot - 1] ?? null;
  const startMs = clamp(
    finiteNumber(transition?.timeMs ?? action.startMs),
    0,
    durationMs
  );
  return {
    schemaVersion: TIMELINE_OPERATION_INPUT_SCHEMA_VERSION,
    id: `operation-switch-${transition?.transitionId ?? action.id}`,
    command: binding.command,
    mode: 'press',
    keyCode: binding.keyCode,
    keyLabel: binding.keyLabel,
    displayLabel: binding.keyLabel,
    startMs,
    endMs: null,
    durationMs: 0,
    actionId: String(action.id ?? ''),
    relatedActionIds: [String(action.id ?? '')],
    switchTransitionId: transition?.transitionId ?? null,
    actionName: `切换至 ${targetActor?.name ?? `角色 ${binding.slot}`}`,
    actionKind: 'switch',
    actorSlot: binding.slot,
    attackSequenceIndex: null,
    sourceKind: binding.sourceKind,
    sourceIdentity: binding.sourceIdentity,
    triggerSourceKind: controlledTransitionSourceKind(transition),
    triggerSourceIdentity: transition?.transitionId ?? null,
    confidence: binding.confidence,
    status: transition?.status ?? binding.status,
    applied: transition ? transition.applied !== false : true,
  };
}

function resolveActorSlot(action, actors) {
  const index = actors.findIndex(actor => actor && (
    action.actorId != null ? String(actor.id) === String(action.actorId)
      : action.actorCharacterId != null && Number(actor.characterId) === Number(action.actorCharacterId)
  ));
  return index >= 0 && index < 3 ? index + 1 : null;
}

function resolveActionInputTrigger(action, actionMapping) {
  if (action?.actionKind !== 'normal-attack') {
    return actionMapping?.inputTrigger ?? null;
  }
  const segmentIdentity = String(action.attackInput?.identity ?? '').trim();
  const controlSkillId = Number(action.attackInput?.controlSkillId);
  const sequenceIndex = Number(action.attackSequenceIndex);
  const segment = (actionMapping?.attackInputSegments ?? []).find(candidate =>
    segmentIdentity
      ? candidate.identity === segmentIdentity
      : (!controlSkillId || candidate.controlSkillId === controlSkillId) &&
        (!sequenceIndex || candidate.sequenceIndex === sequenceIndex)
  );
  return segment?.inputTrigger ?? actionMapping?.inputTrigger ?? null;
}

function controlledTransitionSourceKind(transition) {
  return transition
    ? 'azpr-controlled-actor-runtime-transition'
    : 'azpr-project-switch-action';
}

function positiveIntegerOrNull(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}
