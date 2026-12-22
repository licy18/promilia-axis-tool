<template>
  <div
    class="cn-cd-rail"
    :class="{ compact, 'is-kibo': isKibo }"
    data-testid="cn-timeline-cooldown-rail"
  >
    <div
      v-for="bar in bars"
      :key="bar.id"
      class="cn-cd-group"
    >
      <div
        v-if="bar.baseEndMs > bar.readyMs"
        class="cn-cd-saved-tail"
        :style="savedTailStyle(bar)"
        :data-cn-tooltip="`冷却缩减节省 ${formatSavedSeconds(bar)}`"
        data-testid="cn-cd-saved-tail"
      />
      <button
        type="button"
        class="cn-cd-bar"
        :class="{
          'has-conflict': Boolean(bar.conflict?.detected),
          'is-selected': selectedId && selectedId === bar.id,
          'is-live-estimated': bar.livePreviewState === 'estimated',
          'is-live-uncertain': bar.livePreviewState === 'uncertain',
        }"
        :style="barStyle(bar)"
        :data-cn-tooltip="formatBarTitle(bar) || undefined"
        :aria-label="formatBarTitle(bar)"
        :data-cd-id="bar.id"
        :data-action-id="bar.actionId || ''"
        :data-conflict="bar.conflict?.detected ? 'true' : 'false'"
        :data-live-preview-state="bar.livePreviewState || undefined"
        data-testid="cn-timeline-cooldown-bar"
        @pointerdown.stop
        @click.stop="emit('select-cooldown', bar)"
      >
        <span class="cn-cd-label">{{ formatBarLabel(bar) }}</span>
        <i
          v-for="(mod, idx) in bar.modifications || []"
          :key="`${bar.id}-mod-${idx}`"
          class="cn-cd-mod-dot"
          :style="modDotStyle(bar, mod.timeMs)"
          :data-cn-tooltip="`${mod.reason || '减冷却'} ${formatModDelta(mod.deltaMs)}`"
          data-testid="cn-cd-mod-dot"
        />
      </button>
    </div>
  </div>
</template>

<script setup>
import { AZPR_PC_DEFAULT_INPUT_PROFILE } from '../../domain/azprInputCommandProfile';
import { formatSeconds } from './cnDisplayFormat';

const props = defineProps({
  bars: { type: Array, default: () => [] },
  durationMs: { type: Number, default: 30000 },
  compact: { type: Boolean, default: false },
  isKibo: { type: Boolean, default: false },
  slotColorVar: { type: String, default: '--slot-a' },
  selectedId: { type: String, default: '' },
  trackWidthPx: { type: Number, default: 1200 },
});

const emit = defineEmits(['select-cooldown']);

function clampPercent(value) {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
}

function barStyle(bar) {
  const duration = Math.max(1, props.durationMs || 1);
  const left = clampPercent((bar.startMs / duration) * 100);
  const right = clampPercent(((bar.readyMs ?? bar.baseEndMs ?? bar.startMs) / duration) * 100);
  const width = Math.max(0.25, right - left);
  return {
    left: `${left}%`,
    width: `${width}%`,
    '--cd-color': `var(${props.slotColorVar})`,
  };
}

function savedTailStyle(bar) {
  const duration = Math.max(1, props.durationMs || 1);
  const left = clampPercent((bar.readyMs / duration) * 100);
  const right = clampPercent((bar.baseEndMs / duration) * 100);
  return {
    left: `${left}%`,
    width: `${Math.max(0.2, right - left)}%`,
  };
}

function modDotStyle(bar, timeMs) {
  const span = Math.max(1, (bar.readyMs ?? bar.baseEndMs) - bar.startMs);
  const pct = clampPercent(((timeMs - bar.startMs) / span) * 100);
  return { left: `${pct}%` };
}

function slotPrefix(bar) {
  if (bar.petId != null) return '技';
  if (bar.skillSlot === 3) return AZPR_PC_DEFAULT_INPUT_PROFILE.commands['star-skill'].keyLabel;
  if (bar.skillSlot === 4) return AZPR_PC_DEFAULT_INPUT_PROFILE.commands.ultimate.keyLabel;
  if (bar.skillSlot === 203 || bar.skillSlot === 201) return '携';
  if (bar.skillSlot === 101 || bar.skillSlot === 102 || bar.actionKind === 'dodge') return '闪';
  return 'CD';
}

function formatSavedSeconds(bar) {
  const savedMs = Math.max(0, (bar.baseEndMs ?? 0) - (bar.readyMs ?? 0));
  return `${(savedMs / 1000).toFixed(1)}s`;
}

function formatModDelta(deltaMs) {
  const sec = ((deltaMs ?? 0) / 1000).toFixed(1);
  return deltaMs < 0 ? `${sec}s` : `+${sec}s`;
}

function formatBarLabel(bar) {
  if (bar.conflict?.detected) {
    return `CD 未就绪 −${(bar.conflict.remainingMs / 1000).toFixed(1)}s`;
  }
  const duration = Math.max(1, props.durationMs || 1);
  const pxWidth = (((bar.readyMs ?? bar.baseEndMs) - bar.startMs) / duration) * (props.trackWidthPx || 1200);
  const cdSec = (((bar.readyMs ?? bar.baseEndMs) - bar.startMs) / 1000).toFixed(1);
  const prefix = slotPrefix(bar);
  if (pxWidth < 46) return `${prefix} ${cdSec}s`;
  if ((bar.maxCharges ?? 1) > 1) {
    return `${prefix} 充能 ${bar.chargesBefore}→${bar.chargesAfter} · ${cdSec}s`;
  }
  if (bar.baseEndMs > bar.readyMs) {
    return `${prefix} CD ${cdSec}s（减 ${formatSavedSeconds(bar)}）`;
  }
  return `${prefix} CD ${cdSec}s`;
}

function formatBarTitle(bar) {
  const parts = [
    `${slotPrefix(bar)} 冷却`,
    `${formatSeconds(bar.startMs)} → 就绪 ${formatSeconds(bar.readyMs ?? bar.baseEndMs)}`,
  ];
  if (bar.baseEndMs > bar.readyMs) {
    parts.push(`原就绪 ${formatSeconds(bar.baseEndMs)}（减 ${formatSavedSeconds(bar)}）`);
  }
  if (bar.conflict?.detected) {
    parts.push(`冲突：未就绪 −${(bar.conflict.remainingMs / 1000).toFixed(2)}s`);
  }
  return parts.join(' · ');
}
</script>

<style scoped>
.cn-cd-rail {
  position: absolute;
  left: 0;
  right: 0;
  top: 65px;
  height: 12px;
  pointer-events: none;
  z-index: 4;
}

.cn-cd-rail.compact {
  top: 54px;
  height: 10px;
}

.cn-cd-rail.is-kibo {
  top: 43px;
  height: 12px;
}

.cn-cd-rail.is-kibo.compact {
  top: 35px;
  height: 9px;
}

.cn-cd-group {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.cn-cd-bar {
  --cd-color: var(--slot-a);
  position: absolute;
  top: 0;
  bottom: 0;
  display: inline-flex;
  align-items: center;
  padding: 0 4px;
  border: 0;
  border-right: 2px solid var(--ink);
  border-radius: 2px 0 0 2px;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--cd-color) 34%, var(--surface)) 0%,
    color-mix(in srgb, var(--cd-color) 11%, var(--surface)) 100%
  );
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 9px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  pointer-events: auto;
  overflow: visible;
  text-align: left;
}

.cn-cd-bar.has-conflict {
  border-right-color: var(--mark);
  background: repeating-linear-gradient(
    135deg,
    color-mix(in srgb, var(--mark) 28%, var(--surface)) 0 4px,
    color-mix(in srgb, var(--mark) 10%, var(--surface)) 4px 8px
  );
  color: var(--mark-deep);
  font-weight: 700;
}

.cn-cd-bar.is-selected {
  box-shadow: 0 0 0 1px var(--mark);
  z-index: 6;
}

.cn-cd-bar:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 0;
}

.cn-cd-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cn-cd-mod-dot {
  position: absolute;
  top: 50%;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--focus);
  border: 1px solid var(--surface);
  transform: translate(-50%, -50%);
  pointer-events: auto;
}

.cn-cd-saved-tail {
  position: absolute;
  top: 2px;
  height: 8px;
  border: 1px dashed var(--focus);
  border-left: 0;
  border-radius: 0 2px 2px 0;
  background: color-mix(in srgb, var(--focus) 8%, transparent);
  pointer-events: none;
}

.cn-cd-rail.compact .cn-cd-saved-tail,
.cn-cd-rail.is-kibo .cn-cd-saved-tail {
  top: 1px;
  height: 6px;
}

.cn-cd-bar.is-live-estimated {
  border-top: 1px dashed color-mix(in srgb, var(--cd-color) 72%, var(--ink));
  border-bottom: 1px dashed color-mix(in srgb, var(--cd-color) 72%, var(--ink));
  opacity: 0.84;
}

.cn-cd-bar.is-live-uncertain {
  border-top: 1px dotted color-mix(in srgb, var(--cd-color) 72%, var(--ink));
  border-bottom: 1px dotted color-mix(in srgb, var(--cd-color) 72%, var(--ink));
  opacity: 0.74;
}

.cn-cd-bar.has-conflict.is-live-estimated,
.cn-cd-bar.has-conflict.is-live-uncertain {
  border-top: 1px dashed var(--mark);
  border-bottom: 1px dashed var(--mark);
  opacity: 0.96;
}

:global([data-theme='dark'] .cn-cd-bar.has-conflict) {
  color: #ffb4a8;
  border-right-color: var(--mark);
}

:global([data-theme='dark'] .cn-cd-bar.is-live-estimated) {
  opacity: 0.88;
}
</style>
