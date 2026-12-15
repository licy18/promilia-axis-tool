<template>
  <span ref="sentinelRef" class="cn-tooltip-sentinel" aria-hidden="true" />
  <Teleport to="body">
    <div
      v-if="visible && tooltipText.length > 0"
      :id="tooltipId"
      ref="tooltipRef"
      class="cn-workbench-tooltip"
      :data-theme="resolvedTheme"
      role="tooltip"
      data-testid="cn-workbench-tooltip"
      :style="tooltipStyle"
    >
      {{ tooltipText }}
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

let tooltipSeq = 0;

const props = defineProps({
  theme: { type: String, default: 'light' },
  containerEl: { type: Object, default: null },
});

const tooltipId = `cn-workbench-tooltip-${++tooltipSeq}`;
const sentinelRef = ref(null);
const tooltipRef = ref(null);

const visible = ref(false);
const tooltipText = ref('');
const anchorTheme = ref('');
const position = ref({ x: 0, y: 0 });

let hostEl = null;
let activeAnchorEl = null;
let anchorObserver = null;
let parentObserver = null;
let pointerPressed = false;

const resolvedTheme = computed(() => {
  const raw = anchorTheme.value || props.theme || 'light';
  return raw === 'dark' ? 'dark' : 'light';
});

const tooltipStyle = computed(() => ({
  transform: `translate3d(${Math.round(position.value.x)}px, ${Math.round(position.value.y)}px, 0)`,
}));

function readTooltipText(el) {
  if (!el || typeof el.getAttribute !== 'function') return '';
  return String(el.getAttribute('data-cn-tooltip') ?? '').trim();
}

function resolveThemeForAnchor(el) {
  const themed = el?.closest?.('[data-theme]');
  const attr = themed?.getAttribute?.('data-theme');
  if (attr === 'dark' || attr === 'light') return attr;
  return props.theme === 'dark' ? 'dark' : 'light';
}

function attachAriaDescribedBy(el) {
  if (!el || typeof el.getAttribute !== 'function') return;
  const current = String(el.getAttribute('aria-describedby') ?? '').trim();
  const tokens = current ? current.split(/\s+/u).filter(Boolean) : [];
  if (!tokens.includes(tooltipId)) {
    tokens.push(tooltipId);
    el.setAttribute('aria-describedby', tokens.join(' '));
  }
}

function detachAriaDescribedBy(el) {
  if (!el || typeof el.getAttribute !== 'function') return;
  const current = String(el.getAttribute('aria-describedby') ?? '').trim();
  if (!current) return;
  const tokens = current.split(/\s+/u).filter(token => token && token !== tooltipId);
  if (tokens.length) {
    el.setAttribute('aria-describedby', tokens.join(' '));
  } else {
    el.removeAttribute('aria-describedby');
  }
}

function disconnectObservers() {
  if (anchorObserver) {
    anchorObserver.disconnect();
    anchorObserver = null;
  }
  if (parentObserver) {
    parentObserver.disconnect();
    parentObserver = null;
  }
}

function hideTooltip() {
  disconnectObservers();
  if (activeAnchorEl) {
    detachAriaDescribedBy(activeAnchorEl);
    activeAnchorEl = null;
  }
  visible.value = false;
  tooltipText.value = '';
  anchorTheme.value = '';
}

function computePositionForAnchor(el) {
  if (!el || !el.isConnected) return;
  const rect = el.getBoundingClientRect?.();
  if (!rect) return;
  const vw = typeof window !== 'undefined' ? (window.innerWidth || 1440) : 1440;
  const vh = typeof window !== 'undefined' ? (window.innerHeight || 900) : 900;
  const tipRect = tooltipRef.value?.getBoundingClientRect?.();
  const tipW = tipRect && tipRect.width > 0 ? tipRect.width : Math.min(340, Math.max(80, tooltipText.value.length * 10 + 20));
  const tipH = tipRect && tipRect.height > 0 ? tipRect.height : 32;
  const pad = 8;
  const gap = 8;

  let x = rect.left + rect.width / 2 - tipW / 2;
  x = Math.max(pad, Math.min(vw - tipW - pad, x));

  let y = rect.top - tipH - gap;
  if (y < pad) {
    y = rect.bottom + gap;
  }
  y = Math.max(pad, Math.min(vh - tipH - pad, y));

  position.value = { x, y };
}

function observeActiveAnchor(el) {
  disconnectObservers();
  if (typeof MutationObserver === 'undefined' || !el) return;

  anchorObserver = new MutationObserver(() => {
    if (!activeAnchorEl || !activeAnchorEl.isConnected) {
      hideTooltip();
      return;
    }
    const nextText = readTooltipText(activeAnchorEl);
    if (!nextText) {
      hideTooltip();
      return;
    }
    if (nextText !== tooltipText.value) {
      tooltipText.value = nextText;
      nextTick(() => {
        if (visible.value && activeAnchorEl?.isConnected) {
          computePositionForAnchor(activeAnchorEl);
        }
      });
    }
  });
  anchorObserver.observe(el, {
    attributes: true,
    attributeFilter: ['data-cn-tooltip'],
  });

  const removalRoot = hostEl || el.parentNode;
  if (removalRoot) {
    parentObserver = new MutationObserver(() => {
      if (!activeAnchorEl || !activeAnchorEl.isConnected) {
        hideTooltip();
      }
    });
    parentObserver.observe(removalRoot, { childList: true, subtree: true });
  }
}

function showForAnchor(el) {
  if (!el || !el.isConnected) {
    hideTooltip();
    return;
  }
  const text = readTooltipText(el);
  if (!text) {
    hideTooltip();
    return;
  }
  if (activeAnchorEl && activeAnchorEl !== el) {
    detachAriaDescribedBy(activeAnchorEl);
  }
  activeAnchorEl = el;
  tooltipText.value = text;
  anchorTheme.value = resolveThemeForAnchor(el);
  visible.value = true;
  attachAriaDescribedBy(el);
  observeActiveAnchor(el);
  computePositionForAnchor(el);
  nextTick(() => {
    if (visible.value && activeAnchorEl === el && el.isConnected) {
      computePositionForAnchor(el);
    }
  });
}

function findTooltipAnchor(target) {
  if (!target || typeof target.closest !== 'function') return null;
  const candidate = target.closest('[data-cn-tooltip]');
  if (!candidate) return null;
  if (hostEl && !hostEl.contains(candidate)) return null;
  return candidate;
}

function handlePointerOver(event) {
  if (pointerPressed || (typeof event.buttons === 'number' && event.buttons > 0)) {
    hideTooltip();
    return;
  }
  const anchor = findTooltipAnchor(event.target);
  if (!anchor) {
    if (activeAnchorEl && (!event.target || !activeAnchorEl.contains(event.target))) {
      hideTooltip();
    }
    return;
  }
  const text = readTooltipText(anchor);
  if (!text) {
    hideTooltip();
    return;
  }
  if (anchor === activeAnchorEl && visible.value && text === tooltipText.value) {
    anchorTheme.value = resolveThemeForAnchor(anchor);
    return;
  }
  showForAnchor(anchor);
}

function handlePointerOut(event) {
  if (!activeAnchorEl) return;
  const related = event.relatedTarget;
  if (related && activeAnchorEl.contains(related)) return;
  const nextAnchor = findTooltipAnchor(related);
  if (nextAnchor && readTooltipText(nextAnchor)) {
    showForAnchor(nextAnchor);
    return;
  }
  hideTooltip();
}

function handleFocusIn(event) {
  if (pointerPressed) {
    hideTooltip();
    return;
  }
  const anchor = findTooltipAnchor(event.target);
  if (!anchor) {
    hideTooltip();
    return;
  }
  showForAnchor(anchor);
}

function handleFocusOut(event) {
  if (!activeAnchorEl) return;
  const related = event.relatedTarget;
  if (related && activeAnchorEl.contains(related)) return;
  hideTooltip();
}

function handlePointerDown() {
  pointerPressed = true;
  hideTooltip();
}

function handlePointerRelease() {
  pointerPressed = false;
}

function handleDragStart() {
  pointerPressed = true;
  hideTooltip();
}

function handleWindowBlur() {
  pointerPressed = false;
  hideTooltip();
}

function handleDismissImmediate() {
  if (visible.value || activeAnchorEl) {
    hideTooltip();
  }
}

function handleKeyDown(event) {
  if (event.key === 'Escape' && (visible.value || activeAnchorEl)) {
    hideTooltip();
  }
}

function bindHost(nextHost) {
  unbindHost();
  if (!nextHost || typeof nextHost.addEventListener !== 'function') return;
  hostEl = nextHost;
  hostEl.addEventListener('pointerover', handlePointerOver);
  hostEl.addEventListener('pointerout', handlePointerOut);
  hostEl.addEventListener('focusin', handleFocusIn);
  hostEl.addEventListener('focusout', handleFocusOut);
}

function unbindHost() {
  if (!hostEl) return;
  hostEl.removeEventListener('pointerover', handlePointerOver);
  hostEl.removeEventListener('pointerout', handlePointerOut);
  hostEl.removeEventListener('focusin', handleFocusIn);
  hostEl.removeEventListener('focusout', handleFocusOut);
  hostEl = null;
}

function resolveHostElement() {
  if (props.containerEl) return props.containerEl;
  return sentinelRef.value?.parentElement ?? (typeof document !== 'undefined' ? document.body : null);
}

watch(
  () => props.containerEl,
  () => {
    hideTooltip();
    bindHost(resolveHostElement());
  }
);

watch(
  () => props.theme,
  nextTheme => {
    if (visible.value && activeAnchorEl) {
      anchorTheme.value = nextTheme === 'dark' ? 'dark' : 'light';
    }
  }
);

onMounted(() => {
  bindHost(resolveHostElement());
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('pointerup', handlePointerRelease, true);
    window.addEventListener('pointercancel', handlePointerRelease, true);
    window.addEventListener('dragstart', handleDragStart, true);
    window.addEventListener('dragend', handlePointerRelease, true);
    window.addEventListener('scroll', handleDismissImmediate, true);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('keydown', handleKeyDown);
  }
});

onBeforeUnmount(() => {
  pointerPressed = false;
  hideTooltip();
  unbindHost();
  if (typeof window !== 'undefined') {
    window.removeEventListener('pointerdown', handlePointerDown, true);
    window.removeEventListener('pointerup', handlePointerRelease, true);
    window.removeEventListener('pointercancel', handlePointerRelease, true);
    window.removeEventListener('dragstart', handleDragStart, true);
    window.removeEventListener('dragend', handlePointerRelease, true);
    window.removeEventListener('scroll', handleDismissImmediate, true);
    window.removeEventListener('blur', handleWindowBlur);
    window.removeEventListener('keydown', handleKeyDown);
  }
});

defineExpose({ hideTooltip, tooltipId });
</script>

<style scoped>
.cn-tooltip-sentinel {
  display: none;
}

.cn-workbench-tooltip {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 10050;
  box-sizing: border-box;
  max-width: min(360px, calc(100vw - 16px));
  max-height: calc(100vh - 16px);
  overflow: hidden;
  padding: 6px 10px;
  border: 1px solid #6b655c;
  border-radius: 5px;
  background: #fffcf6;
  color: #2a2825;
  box-shadow: 0 6px 18px rgba(42, 40, 37, 0.16);
  font-family: var(--f-sans, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
  pointer-events: none;
  user-select: none;
  will-change: transform;
}

.cn-workbench-tooltip[data-theme='dark'] {
  border-color: #a39b8e;
  background: #1f1d1a;
  color: #f3ede3;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45);
}
</style>
