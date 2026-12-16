<template>
  <Teleport to="body">
    <div
      v-if="active"
      class="cn-library-drag-ghost"
      :class="[
        { 'in-timeline': inTimeline, 'is-switch': isSwitch },
        handoffState ? `is-handoff-${handoffState}` : '',
      ]"
      :data-theme="theme"
      :style="ghostStyle"
      :data-in-timeline="inTimeline ? 'true' : 'false'"
      :data-handoff-state="handoffState || ''"
      data-testid="cn-library-drag-ghost"
      aria-hidden="true"
    >
      <div class="cn-ghost-top">
        <span v-if="ownerName" class="cn-ghost-owner">{{ ownerName }}</span>
        <span
          v-if="formBadge"
          class="cn-ghost-form-badge"
          :class="`is-${formBadgeTone}`"
          data-testid="cn-library-drag-ghost-form-badge"
        >{{ formBadge }}</span>
        <strong class="cn-ghost-label">{{ label }}</strong>
        <span v-if="durationText" class="cn-ghost-duration">{{ durationText }}</span>
      </div>
      <div class="cn-ghost-status">
        <template v-if="inTimeline">
          <strong class="cn-ghost-time">{{ alignedTimeText }}</strong>
          <span v-if="targetLaneLabel" class="cn-ghost-lane">→ {{ targetLaneLabel }}</span>
          <span class="cn-ghost-hint">松开放置</span>
        </template>
        <span v-else class="cn-ghost-hint">移入时间轴放置 · Esc 取消</span>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  active: { type: Boolean, default: false },
  clientX: { type: Number, default: 0 },
  clientY: { type: Number, default: 0 },
  label: { type: String, default: '' },
  ownerName: { type: String, default: '' },
  estimatedDurationMs: { type: Number, default: 0 },
  slotColorVar: { type: String, default: '--slot-a' },
  inTimeline: { type: Boolean, default: false },
  startMs: { type: Number, default: 0 },
  targetLaneLabel: { type: String, default: '' },
  isSwitch: { type: Boolean, default: false },
  theme: { type: String, default: 'light' },
  formBadge: { type: String, default: '' },
  formBadgeTone: { type: String, default: 'solid' },
  handoffState: { type: String, default: '' },
});

const durationText = computed(() => {
  const ms = Number(props.estimatedDurationMs);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  return `${(ms / 1000).toFixed(2)}s`;
});

const alignedTimeText = computed(() => {
  const ms = Math.max(0, Number(props.startMs) || 0);
  const frame = Math.round((ms / 1000) * 60);
  return `${(ms / 1000).toFixed(2)}s · ${frame}F`;
});

const ghostStyle = computed(() => {
  const vw = typeof window !== 'undefined' ? window.innerWidth || 1440 : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
  const cardWidth = 216;
  const cardHeight = 52;
  let x = (Number(props.clientX) || 0) + 14;
  let y = (Number(props.clientY) || 0) - 24;
  if (x + cardWidth > vw - 10) {
    x = Math.max(10, (Number(props.clientX) || 0) - cardWidth - 14);
  }
  if (y < 10) {
    y = (Number(props.clientY) || 0) + 18;
  } else if (y + cardHeight > vh - 10) {
    y = Math.max(10, vh - cardHeight - 10);
  }
  return {
    transform: `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`,
    '--ghost-accent': `var(${props.slotColorVar || '--slot-a'})`,
  };
});
</script>

<style scoped>
.cn-library-drag-ghost {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 9999;
  pointer-events: none;
  will-change: transform;
  min-width: 176px;
  max-width: 240px;
  padding: 6px 9px;
  border: 1px solid var(--line-strong);
  border-left: 3px solid var(--ghost-accent, var(--slot-a));
  border-radius: var(--r-card, 5px);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-sans);
  box-shadow: 0 6px 18px rgba(26, 24, 21, 0.14);
}

.cn-library-drag-ghost.in-timeline {
  border-color: var(--line-strong);
  border-left: 3px solid var(--ghost-accent, var(--slot-a));
  background: var(--surface);
  box-shadow: 0 8px 22px rgba(26, 24, 21, 0.18);
}

.cn-library-drag-ghost.is-switch {
  --ghost-accent: var(--warn);
}

.cn-library-drag-ghost.is-handoff-safe {
  border-left-color: #0f766e;
}

.cn-library-drag-ghost[data-theme='dark'].is-handoff-safe {
  border-left-color: #2dd4bf;
}

.cn-library-drag-ghost.is-handoff-effectSafe {
  border-left-color: #1d4ed8;
}

.cn-library-drag-ghost[data-theme='dark'].is-handoff-effectSafe {
  border-left-color: #60a5fa;
}

.cn-library-drag-ghost.is-handoff-earliest {
  border-left-color: #c2410c;
}

.cn-library-drag-ghost[data-theme='dark'].is-handoff-earliest {
  border-left-color: #fb923c;
}

.cn-library-drag-ghost.is-handoff-blocked {
  border-left-color: var(--mark, #c23b3d);
}

.cn-library-drag-ghost.is-handoff-unverified {
  border-left-color: var(--warn, #7c560f);
}

.cn-ghost-top {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.cn-ghost-owner {
  flex: 0 0 auto;
  padding: 0 4px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--ghost-accent, var(--slot-a)) 22%, var(--panel));
  color: var(--ink);
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
}

.cn-ghost-form-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  height: 15px;
  min-width: 15px;
  padding: 0 3px;
  border-radius: 2px;
  font-size: 9px;
  line-height: 1;
  font-weight: 700;
  letter-spacing: -0.02em;
  box-sizing: border-box;
}

.cn-ghost-form-badge.is-outlined {
  border: 1px solid var(--cn-special, #78325f);
  background: var(--cn-special-soft, #f4e8f0);
  color: var(--cn-special, #78325f);
}

.cn-ghost-form-badge.is-solid {
  border: 1px solid var(--cn-special, #78325f);
  background: var(--cn-special, #78325f);
  color: var(--cn-on-special, #fffcf6);
}

.cn-ghost-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
}

.cn-ghost-duration {
  flex: 0 0 auto;
  font-family: var(--f-mono);
  font-size: 10px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.cn-ghost-status {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 3px;
  font-size: 10px;
  line-height: 1.3;
}

.cn-ghost-time {
  font-family: var(--f-mono);
  font-weight: 700;
  color: var(--mark, var(--focus));
  font-variant-numeric: tabular-nums;
}

.cn-ghost-lane {
  color: var(--body);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cn-ghost-hint {
  margin-left: auto;
  color: var(--muted);
  white-space: nowrap;
}
</style>
