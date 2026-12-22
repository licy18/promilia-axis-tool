<template>
  <div
    ref="bandRootRef"
    class="cn-buff-band"
    :class="{ compact, 'is-enemy': isEnemy }"
    data-testid="cn-timeline-buff-band"
  >
    <button
      v-for="entry in visibleBarEntries"
      :key="entry.bar.id"
      type="button"
      class="cn-buff-bar"
      :class="[
        `cat-${entry.bar.category || 'self'}`,
        {
          'is-stance': entry.isStance,
          'is-core-buff': entry.isCoreBuff && !entry.isStance,
          'multi-stack': !entry.isStance && (entry.bar.stacks ?? 1) > 1,
          'end-expiry': entry.endReason === 'expiry',
          'end-remove': entry.endReason === 'remove' || entry.endReason === 'dispel',
          'end-open': entry.isStance && (entry.endReason === 'observation-end' || entry.endReason === 'end'),
          'is-selected': selectedId && selectedId === entry.bar.id,
          'is-live-estimated': entry.bar.livePreviewState === 'estimated',
          'is-live-uncertain': entry.bar.livePreviewState === 'uncertain',
        },
      ]"
      :style="entry.style"
      :data-cn-tooltip="formatBarTitle(entry.bar) || undefined"
      :aria-label="formatBarTitle(entry.bar)"
      :data-buff-id="entry.bar.id"
      :data-provider-key="entry.bar.providerKey || ''"
      :data-category="entry.bar.category || 'self'"
      :data-is-stance="entry.isStance ? 'true' : 'false'"
      :data-core-buff="entry.isCoreBuff ? 'true' : undefined"
      :data-core-buff-role="entry.bar.coreBuffRole || undefined"
      :data-sub-row="entry.subRow"
      :data-end-reason="entry.endReason || ''"
      :data-visual-seam="entry.hasVisualSeam ? 'true' : 'false'"
      :data-live-preview-state="entry.bar.livePreviewState || undefined"
      :data-testid="entry.isStance ? 'cn-timeline-stance-bar' : 'cn-timeline-buff-bar'"
      @pointerdown.stop
      @click.stop="handleSelectBar(entry.bar)"
    >
      <span
        v-if="entry.isStance && (entry.showStamp || entry.showBody)"
        class="cn-stance-content"
        :style="entry.stanceContentStyle"
        data-testid="cn-stance-content"
      >
        <span
          v-if="entry.showStamp"
          class="cn-buff-stamp is-stance-stamp"
          aria-hidden="true"
        >
          {{ stampGlyph(entry.bar) }}
        </span>
        <span
          v-if="entry.showBody"
          class="cn-buff-body"
        >
          <span v-if="entry.labelText" class="cn-buff-label">{{ entry.labelText }}</span>
        </span>
      </span>
      <template v-else-if="!entry.isStance">
        <span
          v-if="entry.showStamp"
          class="cn-buff-stamp"
          aria-hidden="true"
        >
          {{ stampGlyph(entry.bar) }}
          <em v-if="barStackCount(entry.bar) > 1" class="cn-buff-stack">×{{ barStackCount(entry.bar) }}</em>
        </span>
        <span
          v-if="entry.showBody"
          class="cn-buff-body"
          :style="entry.bodyStyle"
        >
          <span v-if="entry.labelText" class="cn-buff-label">{{ entry.labelText }}</span>
          <i
            v-for="(tickMs, idx) in visibleRefreshTicks(entry.bar)"
            :key="`${entry.bar.id}-r-${idx}`"
            class="cn-buff-refresh-tick"
            :style="refreshTickStyle(entry.bar, tickMs)"
            aria-hidden="true"
          />
        </span>
      </template>
    </button>
    <button
      v-if="overflowBars.length > 0"
      type="button"
      class="cn-buff-overflow"
      :data-cn-tooltip="`另有 ${overflowBars.length} 条并行状态，点击查看并选择`"
      :aria-expanded="overflowOpen ? 'true' : 'false'"
      data-testid="cn-timeline-buff-overflow"
      @pointerdown.stop
      @click.stop="toggleOverflowPopover"
    >
      +{{ overflowBars.length }}
    </button>
    <div
      v-if="overflowOpen && overflowBars.length > 0"
      class="cn-buff-overflow-popover"
      role="listbox"
      aria-label="已折叠的并行状态"
      data-testid="cn-timeline-buff-overflow-popover"
      @pointerdown.stop
      @click.stop
    >
      <button
        v-for="bar in overflowBars"
        :key="bar.id"
        type="button"
        class="cn-buff-overflow-item"
        :class="{ 'is-selected': selectedId && selectedId === bar.id }"
        data-testid="cn-timeline-buff-overflow-item"
        @click.stop="selectOverflowBar(bar)"
      >
        <span class="cn-overflow-item-stamp" aria-hidden="true">{{ stampGlyph(bar) }}</span>
        <span class="cn-overflow-item-label">{{ bar.label }}</span>
        <span class="cn-overflow-item-time">{{ formatSeconds(bar.startMs) }}–{{ formatSeconds(bar.endMs) }}</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { formatSeconds } from './cnDisplayFormat';
import {
  formatCnCoreBuffStackSummary,
  resolveCnAbyssEnvironmentMeta,
  resolveCnBuffEffectiveProvider,
  resolveCnBuffEndReason,
} from './cnCoreBuffPresentation';

const props = defineProps({
  bars: { type: Array, default: () => [] },
  durationMs: { type: Number, default: 30000 },
  compact: { type: Boolean, default: false },
  maxRows: { type: Number, default: 2 },
  isEnemy: { type: Boolean, default: false },
  slotColorVar: { type: String, default: '--slot-a' },
  selectedId: { type: String, default: '' },
  trackWidthPx: { type: Number, default: 1200 },
  playheadMs: { type: Number, default: null },
  killElapsedMs: { type: Number, default: null },
  avoidRangesPx: { type: Array, default: () => [] },
});

const emit = defineEmits(['select-buff']);

const bandRootRef = ref(null);
const overflowOpen = ref(false);

function isStanceBar(bar) {
  return Boolean(bar?.isStance || bar?.elementId === 101010129 || bar?.coreBuffRole === 'core-stance');
}

function isCoreBuffBar(bar) {
  return Boolean(bar?.isCoreBuff);
}

function barStackCount(bar) {
  const stacks = Number(bar?.stacks ?? 1);
  const maxStacks = Number(bar?.maxStacks ?? stacks);
  if (isCoreBuffBar(bar) && Number.isFinite(maxStacks) && maxStacks > 1) {
    return maxStacks;
  }
  return Number.isFinite(stacks) ? stacks : 1;
}

function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

const packedEntries = computed(() => {
  const rawBars = Array.isArray(props.bars) ? props.bars : [];
  if (!rawBars.length) return [];
  if (props.isEnemy) {
    return rawBars.map(bar => ({
      bar,
      isStance: false,
      isCoreBuff: false,
      subRow: Math.max(0, Number(bar.subRow ?? 0)),
      insetLeftPx: 0,
      insetRightPx: 0,
    }));
  }

  const duration = Math.max(1, props.durationMs || 1);
  const trackPx = Math.max(1, props.trackWidthPx || 1200);
  const stanceBars = rawBars
    .filter(isStanceBar)
    .slice()
    .sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0) || (a.endMs ?? 0) - (b.endMs ?? 0));
  const regularPriority = bar => {
    if (isCoreBuffBar(bar) || bar?.label === '结缘超限强度') return 0;
    if (bar?.category === 'env') return 1;
    return 2;
  };
  const regularBars = rawBars
    .filter(bar => !isStanceBar(bar))
    .slice()
    .sort((a, b) => {
      const aPri = regularPriority(a);
      const bPri = regularPriority(b);
      if (aPri !== bPri) return aPri - bPri;
      const aRow = Number.isFinite(Number(a.subRow)) ? Number(a.subRow) : 0;
      const bRow = Number.isFinite(Number(b.subRow)) ? Number(b.subRow) : 0;
      if (aRow !== bRow) return aRow - bRow;
      return (a.startMs ?? 0) - (b.startMs ?? 0) || (a.endMs ?? 0) - (b.endMs ?? 0);
    });

  const rowOccupied = new Map();
  const stanceItems = stanceBars.map(bar => ({
    bar,
    isStance: true,
    isCoreBuff: isCoreBuffBar(bar),
    subRow: 0,
    insetLeftPx: 0,
    insetRightPx: 0,
  }));
  if (stanceBars.length) {
    rowOccupied.set(0, stanceBars.map(b => [Number(b.startMs ?? 0), Number(b.endMs ?? b.startMs ?? 0)]));
  }

  for (let i = 0; i < stanceItems.length - 1; i += 1) {
    const curr = stanceItems[i];
    const next = stanceItems[i + 1];
    const currEndPx = ((Number(curr.bar.endMs ?? 0)) / duration) * trackPx;
    const nextStartPx = ((Number(next.bar.startMs ?? 0)) / duration) * trackPx;
    if (nextStartPx - currEndPx < 2) {
      const currWidthPx = ((Number(curr.bar.endMs ?? 0) - Number(curr.bar.startMs ?? 0)) / duration) * trackPx;
      const nextWidthPx = ((Number(next.bar.endMs ?? 0) - Number(next.bar.startMs ?? 0)) / duration) * trackPx;
      if (currWidthPx > 3) curr.insetRightPx = 1;
      if (nextWidthPx > 3) next.insetLeftPx = 1;
    }
  }

  const regularItems = regularBars.map(bar => {
    const startMs = Number(bar.startMs ?? 0);
    const endMs = Math.max(startMs + 1, Number(bar.endMs ?? startMs));
    let assignedRow = 0;
    while (true) {
      const occupied = rowOccupied.get(assignedRow) ?? [];
      const collides = occupied.some(([os, oe]) => intervalsOverlap(startMs, endMs, os, oe));
      if (!collides) {
        occupied.push([startMs, endMs]);
        rowOccupied.set(assignedRow, occupied);
        break;
      }
      assignedRow += 1;
    }
    return {
      bar,
      isStance: false,
      isCoreBuff: isCoreBuffBar(bar),
      subRow: assignedRow,
      insetLeftPx: 0,
      insetRightPx: 0,
    };
  });

  return [...stanceItems, ...regularItems];
});

function clampPercent(value) {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
}

function subtractObstacleIntervals(startPx, endPx, obstacles) {
  let segments = [[startPx, endPx]];
  const sorted = obstacles
    .filter(pair => Array.isArray(pair) && Number.isFinite(pair[0]) && Number.isFinite(pair[1]) && pair[1] > pair[0])
    .slice()
    .sort((a, b) => a[0] - b[0]);
  for (const [obsStart, obsEnd] of sorted) {
    const next = [];
    for (const [s, e] of segments) {
      if (obsEnd <= s || obsStart >= e) {
        next.push([s, e]);
      } else {
        if (obsStart > s) next.push([s, obsStart]);
        if (obsEnd < e) next.push([obsEnd, e]);
      }
    }
    segments = next;
    if (!segments.length) break;
  }
  return segments;
}

function resolveStanceLabelLayout(bar, leftPx, widthPx) {
  const duration = Math.max(1, props.durationMs || 1);
  const trackPx = Math.max(1, props.trackWidthPx || 1200);
  const fullLabel = String(bar.label || '与君结缘');
  const shortLabel = fullLabel === '与君结缘' ? '结缘' : fullLabel.slice(0, 2);
  const innerStart = leftPx + 1;
  const innerEnd = leftPx + Math.max(1, widthPx - 1);

  const avoidMarkers = Array.isArray(props.avoidRangesPx) && props.avoidRangesPx.length
    ? props.avoidRangesPx
    : (() => {
        const fallback = [];
        if (Number.isFinite(props.playheadMs)) {
          const px = (props.playheadMs / duration) * trackPx;
          fallback.push([px - 8, px + 8]);
        }
        if (Number.isFinite(props.killElapsedMs)) {
          const px = (props.killElapsedMs / duration) * trackPx;
          fallback.push([px - 4, px + 4]);
        }
        return fallback;
      })();

  const safeSegments = subtractObstacleIntervals(innerStart, innerEnd, avoidMarkers);
  const isShortStance = fullLabel.length <= 2;
  const tiers = isShortStance
    ? [
        { minWidth: 42, showStamp: true, labelText: fullLabel },
        { minWidth: 26, showStamp: false, labelText: fullLabel },
        { minWidth: 12, showStamp: true, labelText: '' },
      ]
    : [
        { minWidth: 62, showStamp: true, labelText: fullLabel },
        { minWidth: 48, showStamp: false, labelText: fullLabel },
        { minWidth: 28, showStamp: false, labelText: shortLabel },
        { minWidth: 12, showStamp: true, labelText: '' },
      ];

  for (const tier of tiers) {
    if (widthPx < tier.minWidth) continue;
    const matched = safeSegments.find(([s, e]) => e - s >= tier.minWidth);
    if (matched) {
      const offsetPx = Math.max(0, Math.round(matched[0] - leftPx));
      const maxWidthPx = Math.max(tier.minWidth, Math.floor(matched[1] - matched[0]));
      return {
        showStamp: tier.showStamp,
        showBody: Boolean(tier.labelText),
        labelText: tier.labelText,
        stanceContentStyle: {
          left: `${offsetPx}px`,
          maxWidth: `${maxWidthPx}px`,
        },
      };
    }
  }

  return {
    showStamp: false,
    showBody: false,
    labelText: '',
    stanceContentStyle: undefined,
  };
}

const visibleBarEntries = computed(() => {
  const duration = Math.max(1, props.durationMs || 1);
  const trackPx = Math.max(1, props.trackWidthPx || 1200);
  const rowHeight = props.isEnemy
    ? (props.compact ? 13 : 16)
    : (props.compact ? 10 : 12);
  const rowGap = props.compact ? 1 : 2;
  const topOffset = props.isEnemy ? 0 : (props.compact ? 2 : 3);

  return packedEntries.value
    .filter(item => item.subRow < props.maxRows)
    .map(item => {
      const { bar, isStance, isCoreBuff, subRow, insetLeftPx, insetRightPx } = item;
      const rawLeftPct = clampPercent(((bar.startMs ?? 0) / duration) * 100);
      const rawRightPct = clampPercent(((bar.endMs ?? bar.startMs ?? 0) / duration) * 100);
      const rawWidthPct = Math.max(0, rawRightPct - rawLeftPct);
      const rawLeftPx = (rawLeftPct / 100) * trackPx + insetLeftPx;
      const rawWidthPx = Math.max(0, (rawWidthPct / 100) * trackPx - insetLeftPx - insetRightPx);

      const style = {
        top: `${topOffset + subRow * (rowHeight + rowGap)}px`,
        height: `${rowHeight}px`,
        '--buff-slot-color': `var(${props.slotColorVar})`,
      };
      if (isStance) {
        const insetLeftPct = (insetLeftPx / trackPx) * 100;
        const insetRightPct = (insetRightPx / trackPx) * 100;
        style.left = `${clampPercent(rawLeftPct + insetLeftPct)}%`;
        style.width = `${Math.max(0, rawWidthPct - insetLeftPct - insetRightPct)}%`;
      } else {
        style.left = `${rawLeftPct}%`;
        style.width = `${Math.max(0.25, rawWidthPct)}%`;
      }

      const endReason = bar.reason ?? bar.endReason ?? '';
      if (isStance) {
        const layout = resolveStanceLabelLayout(bar, rawLeftPx, rawWidthPx);
        return {
          bar,
          isStance: true,
          isCoreBuff,
          subRow,
          endReason,
          hasVisualSeam: insetLeftPx > 0 || insetRightPx > 0,
          style,
          showStamp: layout.showStamp,
          showBody: layout.showBody,
          labelText: layout.labelText,
          stanceContentStyle: layout.stanceContentStyle,
          bodyStyle: undefined,
        };
      }

      const showRegLabel = showLabel(bar);
      return {
        bar,
        isStance: false,
        isCoreBuff,
        subRow,
        endReason,
        hasVisualSeam: false,
        style,
        showStamp: true,
        showBody: true,
        labelText: showRegLabel ? bar.label : '',
        bodyStyle: undefined,
      };
    });
});

const overflowBars = computed(() =>
  packedEntries.value
    .filter(item => item.subRow >= props.maxRows)
    .map(item => item.bar)
);

function handleOutsideOverflowPointerDown(event) {
  if (!overflowOpen.value) return;
  if (bandRootRef.value?.contains?.(event.target)) return;
  closeOverflowPopover();
}

function handleOverflowKeydown(event) {
  if (overflowOpen.value && event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeOverflowPopover();
  }
}

function closeOverflowPopover() {
  if (!overflowOpen.value) return;
  overflowOpen.value = false;
  if (typeof document !== 'undefined') {
    document.removeEventListener('pointerdown', handleOutsideOverflowPointerDown, true);
    document.removeEventListener('keydown', handleOverflowKeydown, true);
  }
}

function toggleOverflowPopover() {
  if (overflowOpen.value) {
    closeOverflowPopover();
    return;
  }
  overflowOpen.value = true;
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', handleOutsideOverflowPointerDown, true);
    document.addEventListener('keydown', handleOverflowKeydown, true);
  }
}

function selectOverflowBar(bar) {
  closeOverflowPopover();
  handleSelectBar(bar);
}

watch(
  () => overflowBars.value.length,
  count => {
    if (count === 0) closeOverflowPopover();
  },
);

onBeforeUnmount(() => {
  closeOverflowPopover();
});

function showLabel(bar) {
  const duration = Math.max(1, props.durationMs || 1);
  const pxWidth = ((bar.endMs - bar.startMs) / duration) * (props.trackWidthPx || 1200);
  if (isCoreBuffBar(bar)) return pxWidth >= 48;
  return pxWidth >= (props.isEnemy ? 40 : 72);
}

function visibleRefreshTicks(bar) {
  const raw = bar?.refreshTimesMs;
  if (!Array.isArray(raw) || !raw.length) return [];
  const duration = Math.max(1, props.durationMs || 1);
  const widthPx = Math.max(120, props.trackWidthPx || 1200);
  const minGapPx = 12;
  const sorted = [...raw]
    .filter(ms => Number.isFinite(ms) && ms >= bar.startMs && ms <= bar.endMs)
    .sort((a, b) => a - b);
  const kept = [];
  let lastPx = -Infinity;
  for (const ms of sorted) {
    const px = (ms / duration) * widthPx;
    if (px - lastPx >= minGapPx) {
      kept.push(ms);
      lastPx = px;
    }
  }
  return kept;
}

function refreshTickStyle(bar, tickMs) {
  const span = Math.max(1, bar.endMs - bar.startMs);
  const pct = clampPercent(((tickMs - bar.startMs) / span) * 100);
  return { left: `${pct}%` };
}

function stampGlyph(bar) {
  if (isStanceBar(bar)) return '态';
  if (isCoreBuffBar(bar)) return '核';
  if (bar.category === 'debuff') return '减';
  if (bar.category === 'env') return '境';
  if (bar.category === 'kibo') return '环';
  if (bar.category === 'loadout') {
    return String(bar.label || '').includes('件套') ? '套' : '灵';
  }
  const label = String(bar.label || '');
  if (label.includes('弦')) return '弦';
  if (label.includes('入场')) return '入';
  return '技';
}

function categoryLabel(bar) {
  if (isStanceBar(bar)) return '角色形态';
  if (isCoreBuffBar(bar)) return '核心增益';
  if (props.isEnemy || bar.category === 'debuff') return '敌方减益';
  if (bar.category === 'env') return '环境增益';
  if (bar.category === 'kibo') return '奇波光环';
  if (bar.category === 'loadout') {
    return String(bar.label || '').includes('件套') ? '装备套装' : '灵子/装备';
  }
  const label = String(bar.label || '');
  if (label.includes('弦')) return '定弦增益';
  if (label.includes('入场') || label.includes('星携')) return '入场星携';
  return '技能增益';
}

function handleSelectBar(bar) {
  const stance = isStanceBar(bar);
  const coreBuff = isCoreBuffBar(bar);
  emit('select-buff', {
    ...bar,
    isStance: stance,
    isCoreBuff: coreBuff,
    isDebuff: !stance && Boolean(props.isEnemy || bar.category === 'debuff'),
    sourceKindLabel: stance ? '角色形态' : (coreBuff ? '核心增益' : (bar.sourceKindLabel || categoryLabel(bar))),
  });
}

function endReasonLabel(reason, stance = false, bar = null) {
  const resolved = resolveCnBuffEndReason(bar, { reason, allBars: props.bars });
  if (resolved.kind === 'reapplied' || resolved.kind === 'consumed-brave-spear' || resolved.kind === 'expiry') {
    return resolved.label;
  }
  if (resolved.kind === 'remove') {
    return (stance && Number(bar?.elementId) !== 109002157) ? '被清除/重挂' : '提前清除';
  }
  return '持续至轴末';
}

function formatBarTitle(bar) {
  const stance = isStanceBar(bar);
  const coreBuff = isCoreBuffBar(bar);
  const kind = stance ? '角色形态' : (coreBuff ? '核心增益' : (bar.sourceKindLabel || categoryLabel(bar)));
  const coreStackSummary = !stance && coreBuff ? formatCnCoreBuffStackSummary(bar) : '';
  const stacks = coreStackSummary
    ? `（${coreStackSummary}）`
    : (!stance && (bar.stacks ?? 1) > 1 ? ` ×${bar.stacks}` : '');
  const effectiveProvider = resolveCnBuffEffectiveProvider(bar, { allBars: props.bars });
  const sourceText = effectiveProvider.providerName;
  const inheritNote = effectiveProvider.inheritedOnSwitch ? '（切人继承）' : '';
  const abyssMeta = resolveCnAbyssEnvironmentMeta(bar, { report: props.report });
  const rawSummary = String(bar.effectSummary ?? '').trim();
  const resolvedEffectSummary = abyssMeta?.summary && (
    abyssMeta.isSupportShield ||
    !rawSummary ||
    rawSummary === String(bar.label ?? '').trim() ||
    rawSummary.includes('无直接属性修正')
  )
    ? abyssMeta.summary
    : rawSummary;
  const effectText = resolvedEffectSummary && resolvedEffectSummary !== bar.label ? ` · 效果：${resolvedEffectSummary}` : '';
  const rawEndHint = stance && Number.isFinite(bar.rawEndMs) && bar.rawEndMs > (bar.endMs ?? 0)
    ? ` · 原计划结束 ${formatSeconds(bar.rawEndMs)}`
    : '';
  return `【${kind}】${bar.label}${stacks} · 来源：${sourceText}${inheritNote}${effectText} · ${formatSeconds(bar.startMs)}–${formatSeconds(bar.endMs)}（${endReasonLabel(bar.reason ?? bar.endReason, stance, bar)}）${rawEndHint}`;
}
</script>

<style scoped>
.cn-buff-band {
  position: absolute;
  inset: 0 0 auto 0;
  height: 30px;
  pointer-events: none;
  z-index: 4;
}

.cn-buff-band.compact {
  height: 24px;
}

.cn-buff-band.is-enemy {
  height: 16px;
}

.cn-buff-band.is-enemy.compact {
  height: 13px;
}

.cn-buff-bar {
  --buff-color: var(--buff-slot-color, var(--slot-a));
  position: absolute;
  display: inline-flex;
  align-items: center;
  min-width: 14px;
  padding: 0;
  border: 1px solid color-mix(in srgb, var(--buff-color) 42%, transparent);
  border-radius: 2px;
  background: color-mix(in srgb, var(--buff-color) 13%, var(--surface));
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 10px;
  line-height: 1;
  cursor: pointer;
  pointer-events: auto;
  overflow: hidden;
  text-align: left;
  transition: border-color var(--motion-duration) var(--motion-ease);
}

.cn-buff-bar.cat-kibo {
  --buff-color: var(--kibo-1);
}

.cn-buff-bar.cat-loadout {
  --buff-color: var(--focus);
}

.cn-buff-bar.cat-env {
  --buff-color: var(--env);
}

.cn-buff-bar.cat-debuff {
  --buff-color: var(--mark);
}

.cn-buff-bar.is-stance {
  --buff-color: var(--cn-special);
  min-width: 0;
  border: 1px solid var(--cn-special);
  background: var(--cn-special-soft);
  color: var(--cn-special);
  font-weight: 700;
}

.cn-buff-bar.is-stance .cn-buff-label {
  color: var(--cn-special);
  font-weight: 700;
}

.cn-buff-bar.is-stance .cn-buff-stamp.is-stance-stamp {
  background: var(--cn-special);
  color: var(--cn-on-special);
}

.cn-buff-bar.is-core-buff {
  border: 1px solid var(--buff-color);
  background: color-mix(in srgb, var(--buff-color) 15%, var(--surface));
  color: var(--ink);
  font-weight: 600;
}

.cn-buff-bar.is-core-buff .cn-buff-label {
  color: var(--ink);
  font-weight: 600;
}

.cn-buff-bar.is-core-buff .cn-buff-stamp {
  background: var(--buff-color);
  color: var(--surface);
}

:global([data-theme='dark'] .cn-buff-band .cn-buff-bar.is-core-buff) {
  background: color-mix(in srgb, var(--buff-color) 20%, var(--surface));
  color: var(--ink);
}

:global([data-theme='dark'] .cn-buff-band .cn-buff-bar.is-core-buff .cn-buff-stamp) {
  color: var(--surface);
}

.cn-stance-content {
  position: absolute;
  top: 0;
  bottom: 0;
  display: inline-flex;
  align-items: center;
  min-width: 0;
  overflow: hidden;
  pointer-events: none;
}

.cn-buff-bar.is-stance.end-open {
  border-right-color: transparent;
}

.cn-buff-bar.multi-stack {
  background:
    repeating-linear-gradient(
      135deg,
      color-mix(in srgb, var(--buff-color) 20%, transparent) 0 4px,
      transparent 4px 8px
    ),
    color-mix(in srgb, var(--buff-color) 11%, var(--surface));
}

.cn-buff-bar.end-expiry {
  border-right: 2px solid var(--buff-color);
}

.cn-buff-bar.end-remove {
  border-right: 1.5px dashed var(--buff-color);
}

.cn-buff-bar:hover,
.cn-buff-bar:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 0;
  z-index: 6;
}

.cn-buff-bar.is-selected {
  border-color: var(--mark);
  box-shadow: 0 0 0 1px var(--mark);
  z-index: 7;
}

.cn-buff-stamp {
  position: relative;
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 100%;
  background: var(--buff-color);
  color: var(--on-accent);
  font-size: 9px;
  font-weight: 700;
  border-radius: 1px 0 0 1px;
}

.cn-buff-band.compact .cn-buff-stamp {
  width: 10px;
  font-size: 8px;
}

.cn-buff-stack {
  position: absolute;
  right: -1px;
  bottom: -1px;
  padding: 0 1px;
  background: var(--ink);
  color: var(--on-accent);
  font-style: normal;
  font-family: var(--f-mono);
  font-size: 7px;
  line-height: 8px;
}

.cn-buff-body {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  height: 100%;
  display: inline-flex;
  align-items: center;
  padding: 0 4px;
  overflow: hidden;
}

.cn-buff-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10px;
  color: var(--ink);
}

.cn-buff-refresh-tick {
  position: absolute;
  top: auto;
  bottom: 0;
  height: 4px;
  width: 1.5px;
  background: var(--buff-color);
  opacity: 0.55;
  pointer-events: none;
}

.cn-buff-overflow {
  position: absolute;
  top: 2px;
  right: 4px;
  padding: 0 4px;
  border-radius: 2px;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  color: var(--muted);
  font-family: var(--f-mono);
  font-size: 9px;
  line-height: 12px;
  cursor: pointer;
  pointer-events: auto;
  z-index: 8;
}

.cn-buff-overflow:hover,
.cn-buff-overflow:focus-visible {
  border-color: var(--ink);
  color: var(--ink);
}

.cn-buff-overflow-popover {
  position: absolute;
  top: 16px;
  right: 4px;
  min-width: 172px;
  max-width: 260px;
  max-height: 180px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card, 4px);
  background: var(--surface);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.16);
  pointer-events: auto;
  z-index: 24;
}

.cn-buff-overflow-item {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  padding: 3px 5px;
  border: 1px solid transparent;
  border-radius: 2px;
  background: transparent;
  color: var(--ink);
  font-family: var(--f-sans);
  font-size: 10px;
  text-align: left;
  cursor: pointer;
}

.cn-buff-overflow-item:hover,
.cn-buff-overflow-item:focus-visible {
  border-color: var(--line-strong);
  background: var(--wash);
}

.cn-buff-overflow-item.is-selected {
  border-color: var(--mark);
  background: var(--mark-soft);
}

.cn-overflow-item-stamp {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 12px;
  border-radius: 2px;
  background: var(--panel);
  border: 1px solid var(--line);
  color: var(--ink);
  font-size: 8px;
  font-weight: 700;
}

.cn-overflow-item-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cn-overflow-item-time {
  flex: 0 0 auto;
  font-family: var(--f-mono);
  font-size: 9px;
  color: var(--muted);
}

.cn-buff-bar.is-live-estimated {
  border-style: dashed;
  opacity: 0.82;
}

.cn-buff-bar.is-live-uncertain {
  border-style: dotted;
  opacity: 0.72;
}

.cn-buff-bar.is-live-estimated .cn-buff-body,
.cn-buff-bar.is-live-uncertain .cn-buff-body {
  border-style: dashed;
}

:global([data-theme='dark'] .cn-buff-bar.is-live-estimated) {
  opacity: 0.86;
}

:global([data-theme='dark'] .cn-buff-bar.is-live-uncertain) {
  opacity: 0.76;
}
</style>
