<template>
  <div
    class="cn-lane-header-controls"
    :class="{
      'is-compact': compact,
      'is-expanded': expanded,
      'has-special-resource': Boolean(specialResource),
    }"
  >
    <!-- Left Full-Height Reorder Grip Rail (18px wide) -->
    <div
      class="lane-reorder-rail"
      :class="{ 'is-disabled': isReorderLocked }"
      data-testid="cn-lane-reorder-rail"
      @click.stop
    >
      <button
        type="button"
        class="lane-arrow-btn is-up"
        data-testid="cn-lane-move-up"
        :disabled="isReorderLocked || slotIndex <= 0"
        data-cn-tooltip="上移角色顺位"
        aria-label="上移角色顺位"
        @click.stop="moveSlot(-1)"
        @pointerdown.stop
      >
        <svg viewBox="0 0 10 7" width="10" height="7" aria-hidden="true">
          <path d="M1.5 5.2L5 1.8L8.5 5.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>

      <button
        type="button"
        class="lane-reorder-handle"
        data-testid="cn-lane-reorder-handle"
        :disabled="isReorderLocked"
        data-cn-tooltip="上下拖动或按 ↑/↓ 调整角色站位顺序"
        aria-label="上下拖动或按方向键调整角色顺位"
        @click.stop
        @pointerdown.stop="onReorderPointerDown"
        @keydown.up.stop.prevent="moveSlot(-1)"
        @keydown.down.stop.prevent="moveSlot(1)"
      >
        <svg viewBox="0 0 8 14" width="8" height="14" aria-hidden="true">
          <circle cx="2" cy="2.5" r="1.15" fill="currentColor" />
          <circle cx="6" cy="2.5" r="1.15" fill="currentColor" />
          <circle cx="2" cy="7" r="1.15" fill="currentColor" />
          <circle cx="6" cy="7" r="1.15" fill="currentColor" />
          <circle cx="2" cy="11.5" r="1.15" fill="currentColor" />
          <circle cx="6" cy="11.5" r="1.15" fill="currentColor" />
        </svg>
      </button>

      <button
        type="button"
        class="lane-arrow-btn is-down"
        data-testid="cn-lane-move-down"
        :disabled="isReorderLocked || slotIndex >= slotCount - 1"
        data-cn-tooltip="下移角色顺位"
        aria-label="下移角色顺位"
        @click.stop="moveSlot(1)"
        @pointerdown.stop
      >
        <svg viewBox="0 0 10 7" width="10" height="7" aria-hidden="true">
          <path d="M1.5 1.8L5 5.2L8.5 1.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </div>

    <!-- Main Header Body -->
    <div class="lane-header-main">
      <!-- Top Micro-Bar (~20px) -->
      <div class="lane-micro-bar">
        <button
          ref="energyBtnEl"
          type="button"
          class="lane-energy-pill"
          :class="{ 'is-open': energyPopoverOpen, 'is-full': clampedEnergy >= maxEnergy }"
          data-testid="cn-lane-initial-energy"
          :disabled="energyDisabled"
          :aria-expanded="energyPopoverOpen"
          :data-cn-tooltip="`初始能量 ${clampedEnergy}/${maxEnergy}（点击调整）`"
          @click.stop="toggleEnergyPopover"
        >
          <span class="energy-bolt" aria-hidden="true">⚡</span>
          <span class="energy-text">{{ energyPillText }}</span>
        </button>

        <button
          v-if="specialResource && isSpecialResourceEditable"
          type="button"
          class="lane-special-pill"
          :class="{
            'is-full': !specialResource.isBaseline && specialResourceCurrent != null && specialResourceCurrent >= specialResource.capacity,
            'is-pending': Boolean(specialResource.isBaseline),
          }"
          data-testid="cn-lane-special-resource"
          :data-element-id="specialResource.elementId"
          :data-resource-pending="specialResource.isBaseline ? 'true' : 'false'"
          data-editable="true"
          data-readonly="false"
          :disabled="energyDisabled"
          :data-cn-tooltip="specialResourceTitle || undefined"
          :aria-label="specialResourceTitle"
          aria-haspopup="dialog"
          @click.stop="emit('open-special-resource', { resource: specialResource, openerEl: $event.currentTarget })"
        >
          <span class="special-text">{{ specialResourcePillText }}</span>
        </button>

        <span
          v-else-if="specialResource"
          class="lane-special-pill is-readonly"
          :class="{
            'is-full': specialResourceCurrent != null && specialResourceCurrent >= specialResource.capacity,
          }"
          data-testid="cn-lane-special-resource"
          :data-element-id="specialResource.elementId"
          data-resource-pending="false"
          data-editable="false"
          data-readonly="true"
          :data-cn-tooltip="specialResourceTitle || undefined"
          :aria-label="specialResourceTitle"
          role="status"
          @click.stop
        >
          <span class="special-text">{{ specialResourcePillText }}</span>
        </span>

        <span
          v-if="isOpeningHero && !specialResource"
          class="lane-opening-badge"
          data-testid="cn-lane-opening-badge"
          data-cn-tooltip="本轴初始首发前台角色"
        >
          首发
        </span>

        <div v-if="!specialResource" class="lane-micro-actions">
          <button
            v-if="level != null"
            type="button"
            class="lane-lv-chip"
            data-testid="cn-lane-level-chip"
            :data-cn-tooltip="grade != null ? `Lv.${level} · ${grade}弦（点击编辑角色养成）` : `Lv.${level}（点击编辑角色养成）`"
            :aria-label="`编辑${characterName || '角色'}等级与星赐`"
            @click.stop="emit('open-drawer', { tab: 'role' })"
          >
            Lv.{{ level }}
          </button>
          <button
            v-if="characterId != null"
            type="button"
            class="lane-micro-btn lane-detail-btn"
            data-testid="cn-lane-panel-detail"
            :data-cn-tooltip="`查看 ${characterName || '角色'} 属性详情`"
            :aria-label="`查看 ${characterName || '角色'} 属性详情`"
            aria-haspopup="dialog"
            @click.stop="emit('open-panel-detail', $event.currentTarget)"
          >
            <svg width="13" height="13" viewBox="0 0 13 13" fill="currentColor" aria-hidden="true">
              <rect x="1" y="7" width="3" height="5" rx=".6" />
              <rect x="5" y="4" width="3" height="8" rx=".6" />
              <rect x="9" y="1" width="3" height="11" rx=".6" />
            </svg>
          </button>
          <button
            type="button"
            class="lane-micro-btn"
            data-testid="cn-lane-build"
            :data-cn-tooltip="`${characterName || '角色'} 角色与配装`"
            :aria-label="`打开${characterName || '角色'}角色与配装`"
            @click.stop="emit('open-drawer', { tab: 'role' })"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M6.6 2h2.8l.4 1.6 1.1.6 1.6-.5 1.4 2.4-1.2 1.1v1.6l1.2 1.1-1.4 2.4-1.6-.5-1.1.6-.4 1.6H6.6l-.4-1.6-1.1-.6-1.6.5-1.4-2.4 1.2-1.1V7.2L2.1 6.1l1.4-2.4 1.6.5 1.1-.6z" />
              <circle cx="8" cy="8" r="2" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Middle Identity Row (~38px) -->
      <div class="lane-identity-row">
        <div class="lane-identity-stack">
          <div class="lane-identity-primary">
            <div class="lane-identity-slot">
              <slot name="identity" />
            </div>
            <span
              v-if="isOpeningHero && specialResource"
              class="lane-opening-badge"
              data-testid="cn-lane-opening-badge"
              data-cn-tooltip="本轴初始首发前台角色"
            >
              首发
            </span>
          </div>
          <button
            v-if="specialResource && level != null"
            type="button"
            class="lane-lv-subline"
            data-testid="cn-lane-level-subline"
            :data-cn-tooltip="grade != null ? `Lv.${level} · ${grade}弦（点击编辑角色养成）` : `Lv.${level}（点击编辑角色养成）`"
            :aria-label="`编辑${characterName || '角色'}等级与星赐`"
            @click.stop="emit('open-drawer', { tab: 'role' })"
          >
            {{ grade != null ? `Lv.${level} · ${grade}弦` : `Lv.${level}` }}
          </button>
        </div>
        <div v-if="specialResource" class="lane-identity-meta">
          <button
            v-if="characterId != null"
            type="button"
            class="lane-micro-btn lane-detail-btn is-hit-24"
            data-testid="cn-lane-panel-detail"
            :data-cn-tooltip="`查看 ${characterName || '角色'} 属性详情`"
            :aria-label="`查看 ${characterName || '角色'} 属性详情`"
            aria-haspopup="dialog"
            @click.stop="emit('open-panel-detail', $event.currentTarget)"
          >
            <svg width="13" height="13" viewBox="0 0 13 13" fill="currentColor" aria-hidden="true">
              <rect x="1" y="7" width="3" height="5" rx=".6" />
              <rect x="5" y="4" width="3" height="8" rx=".6" />
              <rect x="9" y="1" width="3" height="11" rx=".6" />
            </svg>
          </button>
          <button
            type="button"
            class="lane-micro-btn is-hit-24"
            data-testid="cn-lane-build"
            :data-cn-tooltip="`${characterName || '角色'} 角色与配装`"
            :aria-label="`打开${characterName || '角色'}角色与配装`"
            @click.stop="emit('open-drawer', { tab: 'role' })"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M6.6 2h2.8l.4 1.6 1.1.6 1.6-.5 1.4 2.4-1.2 1.1v1.6l1.2 1.1-1.4 2.4-1.6-.5-1.1.6-.4 1.6H6.6l-.4-1.6-1.1-.6-1.6.5-1.4-2.4 1.2-1.1V7.2L2.1 6.1l1.4-2.4 1.6.5 1.1-.6z" />
              <circle cx="8" cy="8" r="2" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Bottom Quick Loadout Strip (~24px) -->
      <div v-if="characterId != null" class="lane-quick-slots" @click.stop>
        <button
          type="button"
          class="lane-slot-btn is-soulessence"
          :class="[
            soulessence?.name ? 'is-equipped' : 'is-empty',
            soulessence?.rarity ? `is-r-${soulessence.rarity}` : '',
            soulCornerText ? 'has-corner' : '',
          ]"
          data-testid="cn-lane-slot-soulessence"
          :data-cn-tooltip="soulessenceTitle || undefined"
          :aria-label="soulessenceTitle"
          @click.stop="emit('open-drawer', { tab: 'soulessence' })"
        >
          <template v-if="soulessence?.name">
            <span class="slot-char">{{ soulessence.name.slice(0, 1) }}</span>
            <span v-if="soulCornerText" class="slot-corner">
              {{ soulCornerText }}
            </span>
            <span class="slot-rarity-bar" data-testid="cn-slot-rarity-bar" aria-hidden="true" />
          </template>
          <span v-else class="slot-char">灵</span>
        </button>

        <span class="lane-slot-sep" aria-hidden="true" />

        <div class="lane-equip-strip" role="group" aria-label="快捷装备槽位">
          <button
            v-for="slot in normalizedEquipSlots"
            :key="slot.slotId"
            type="button"
            class="lane-slot-btn is-equip"
            :class="[
              slot.equipped ? 'is-equipped' : 'is-empty',
              slot.rarity ? `is-r-${slot.rarity}` : '',
              equipCornerText(slot) ? 'has-corner' : '',
            ]"
            :data-testid="`cn-lane-slot-equip-${slot.slotId}`"
            :data-cn-tooltip="equipSlotTitle(slot) || undefined"
            :aria-label="equipSlotTitle(slot)"
            @click.stop="emit('open-drawer', { tab: 'equipment', equipSlotId: slot.slotId })"
          >
            <span class="slot-char">{{ slot.shortLabel }}</span>
            <span v-if="equipCornerText(slot)" class="slot-corner">
              {{ equipCornerText(slot) }}
            </span>
            <span v-if="slot.equipped" class="slot-rarity-bar" data-testid="cn-slot-rarity-bar" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    <!-- Initial Energy Quick Popover -->
    <Teleport to="body">
      <div
        v-if="energyPopoverOpen"
        ref="popoverEl"
        class="cn-lane-energy-popover"
        :style="popoverStyle"
        role="dialog"
        aria-label="编辑初始能量"
        data-testid="cn-lane-energy-popover"
        @click.stop
        @keydown.esc.stop.prevent="closeEnergyPopover"
        @keydown.enter.stop.prevent="closeEnergyPopover"
      >
        <div class="energy-pop-head">
          <strong>{{ characterName || '角色' }} · 初始能量</strong>
          <button type="button" class="energy-pop-close" aria-label="关闭" @click="closeEnergyPopover">✕</button>
        </div>
        <CnLevelSliderInput
          :model-value="clampedEnergy"
          :min="0"
          :max="maxEnergy"
          unit="SP"
          input-test-id="cn-lane-energy-input"
          slider-test-id="cn-lane-energy-slider"
          input-aria-label="初始能量数值"
          slider-aria-label="初始能量滑条"
          :presets="[
            { label: '0', value: 0 },
            { label: '50', value: 50 },
            { label: String(maxEnergy), value: maxEnergy },
          ]"
          @update:model-value="emitEnergy($event)"
        />
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import CnLevelSliderInput from './CnLevelSliderInput.vue';

const DEFAULT_EQUIP_SLOTS = [
  { slotId: 1, shortLabel: '武', slotName: '武器' },
  { slotId: 2, shortLabel: '上', slotName: '上装' },
  { slotId: 3, shortLabel: '下', slotName: '下装' },
  { slotId: 4, shortLabel: '耳', slotName: '耳饰' },
  { slotId: 5, shortLabel: '戒', slotName: '戒指' },
];

const props = defineProps({
  slotIndex: { type: Number, default: 0 },
  slotCount: { type: Number, default: 3 },
  compact: { type: Boolean, default: false },
  characterId: { type: Number, default: null },
  characterName: { type: String, default: '' },
  level: { type: Number, default: null },
  grade: { type: Number, default: null },
  initialEnergy: { type: Number, default: 0 },
  maxEnergy: { type: Number, default: 100 },
  soulessence: { type: Object, default: null },
  equipmentSlots: { type: Array, default: () => [] },
  reorderDisabled: { type: Boolean, default: false },
  energyDisabled: { type: Boolean, default: false },
  isOpeningHero: { type: Boolean, default: false },
  expanded: { type: Boolean, default: false },
  specialResource: { type: Object, default: null },
});

const emit = defineEmits(['update-initial-energy', 'open-drawer', 'open-panel-detail', 'open-special-resource', 'reorder-pointerdown', 'move-slot']);

const energyBtnEl = ref(null);
const popoverEl = ref(null);
const energyPopoverOpen = ref(false);
const popoverStyle = ref({ top: '64px', left: '16px' });

const isReorderLocked = computed(() => Boolean(props.reorderDisabled || props.slotCount < 2));

const clampedEnergy = computed(() => {
  const n = Number(props.initialEnergy ?? 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(props.maxEnergy, Math.round(n)));
});

const energyPillText = computed(() => {
  if (!props.specialResource) return `${clampedEnergy.value}/${props.maxEnergy}`;
  if (props.compact) return `${clampedEnergy.value}`;
  return `初SP ${clampedEnergy.value}/${props.maxEnergy}`;
});

const isSpecialResourceEditable = computed(() => props.specialResource?.editableInitial !== false);

const specialResourceCurrent = computed(() => {
  const res = props.specialResource;
  if (!res) return null;
  if (res.editableInitial === false) {
    if (res.current == null) return null;
    const val = Number(res.current);
    if (!Number.isFinite(val)) return null;
    return Math.max(Number(res.min ?? 0), Math.min(Number(res.capacity ?? 100), Math.round(val)));
  }
  const val = Number(res.isBaseline ? (res.initial ?? 0) : (res.current ?? res.initial ?? 0));
  if (!Number.isFinite(val)) return 0;
  return Math.max(Number(res.min ?? 0), Math.min(Number(res.capacity ?? 100), Math.round(val)));
});

const specialResourcePillText = computed(() => {
  const res = props.specialResource;
  if (!res) return '';
  const shortChar = String(res.shortName || res.name || '缘').slice(0, 1);
  const valText = specialResourceCurrent.value == null ? '—' : String(specialResourceCurrent.value);
  if (props.compact) return `${shortChar}${valText}`;
  return `${res.name} ${valText}/${res.capacity}`;
});

const specialResourceTitle = computed(() => {
  const res = props.specialResource;
  if (!res) return '';
  const cursorSec = `${(Math.max(0, Number(res.cursorTimeMs ?? 0)) / 1000).toFixed(2)}s`;
  if (res.editableInitial === false) {
    const currentText = specialResourceCurrent.value == null
      ? '尚未产生实例'
      : `${specialResourceCurrent.value}/${res.capacity}`;
    return `游标 ${cursorSec} · ${res.name} ${currentText}（只读 · 随战报实测变化，不可设开局初值）`;
  }
  const initialText = `${Math.round(Number(res.initial ?? 0))}/${res.capacity}`;
  const currentText = res.isBaseline
    ? `待计算（按初始 ${initialText}）`
    : `${specialResourceCurrent.value}/${res.capacity}`;
  const actionHint = props.energyDisabled ? '实战轴只读' : '点击设置初始值';
  return `游标 ${cursorSec} · ${res.name} ${currentText} · 初始 ${initialText} · ${actionHint}`;
});

const soulessenceTitle = computed(() => {
  const s = props.soulessence;
  if (!s?.name) return '未装备灵子（点击配置）';
  const parts = [s.name];
  if (s.rarity != null && s.rarity > 0) parts.push(`${s.rarity}★`);
  if (s.level != null) parts.push(`Lv.${s.level}`);
  if (s.grade != null) parts.push(`${s.grade}星`);
  return parts.join(' · ');
});

const soulCornerText = computed(() => {
  const s = props.soulessence;
  if (!s?.name) return '';
  if (s.grade != null && s.grade > 0) return String(s.grade);
  return '';
});

function equipCornerText(slot) {
  if (!slot.equipped) return '';
  if (slot.grade != null && slot.grade > 0) return String(slot.grade);
  if (slot.level != null && slot.level > 0) return `+${slot.level}`;
  return '';
}

const normalizedEquipSlots = computed(() => {
  const byId = new Map((props.equipmentSlots ?? []).map(s => [Number(s.slotId), s]));
  return DEFAULT_EQUIP_SLOTS.map(def => {
    const incoming = byId.get(def.slotId);
    return {
      slotId: def.slotId,
      shortLabel: incoming?.shortLabel ?? def.shortLabel,
      slotName: incoming?.slotName ?? def.slotName,
      equipped: Boolean(incoming?.equipped),
      itemName: incoming?.itemName ?? '',
      rarity: incoming?.rarity ?? null,
      level: incoming?.level ?? null,
      grade: incoming?.grade ?? null,
      setName: incoming?.setName ?? '',
    };
  });
});

function equipSlotTitle(slot) {
  if (!slot.equipped) return `未装备${slot.slotName}（点击装配）`;
  const parts = [slot.itemName || slot.slotName];
  if (slot.rarity != null && slot.rarity > 0) parts.push(`R${slot.rarity}`);
  if (slot.setName) parts.push(`套装·${slot.setName}`);
  if (slot.level != null) parts.push(`+${slot.level}`);
  if (slot.grade != null) parts.push(`${slot.grade}星`);
  return parts.join(' · ');
}

function updatePopoverPosition() {
  const rect = energyBtnEl.value?.getBoundingClientRect?.();
  if (!rect || (rect.width === 0 && rect.height === 0)) return;
  const maxLeft = Math.max(8, (window?.innerWidth ?? 1280) - 248);
  const top = Math.min(Math.max(8, rect.bottom + 6), Math.max(8, (window?.innerHeight ?? 800) - 140));
  const left = Math.min(Math.max(8, rect.left), maxLeft);
  popoverStyle.value = { top: `${Math.round(top)}px`, left: `${Math.round(left)}px` };
}

function onOutsidePointerDown(event) {
  const target = event?.target;
  if (!energyPopoverOpen.value || !target) return;
  if (popoverEl.value?.contains(target) || energyBtnEl.value?.contains(target)) return;
  closeEnergyPopover();
}

function toggleEnergyPopover() {
  if (props.energyDisabled) return;
  if (energyPopoverOpen.value) {
    closeEnergyPopover();
    return;
  }
  updatePopoverPosition();
  energyPopoverOpen.value = true;
  nextTick(() => {
    updatePopoverPosition();
    document?.addEventListener('pointerdown', onOutsidePointerDown, true);
  });
}

function closeEnergyPopover() {
  energyPopoverOpen.value = false;
  document?.removeEventListener('pointerdown', onOutsidePointerDown, true);
}

function emitEnergy(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return;
  const next = Math.max(0, Math.min(props.maxEnergy, Math.round(n)));
  emit('update-initial-energy', next);
}

function onReorderPointerDown(event) {
  if (isReorderLocked.value) return;
  emit('reorder-pointerdown', event);
}

function moveSlot(delta) {
  if (isReorderLocked.value) return;
  const toIndex = props.slotIndex + delta;
  if (toIndex < 0 || toIndex >= props.slotCount) return;
  emit('move-slot', { fromIndex: props.slotIndex, toIndex });
}

onBeforeUnmount(() => {
  document?.removeEventListener('pointerdown', onOutsidePointerDown, true);
});
</script>

<style scoped>
.cn-lane-header-controls {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  padding: 0;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  gap: 0;
  color: var(--ink);
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.lane-reorder-rail {
  box-sizing: border-box;
  flex: 0 0 18px;
  width: 18px;
  align-self: stretch;
  padding: 2px 0;
  border-right: 1px solid var(--line);
  background: color-mix(in srgb, var(--panel) 84%, var(--wash) 16%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  transition: background-color 0.12s ease;
}

.lane-reorder-rail:hover:not(.is-disabled) {
  background: var(--wash);
}

.lane-reorder-rail.is-disabled {
  opacity: 0.45;
}

.lane-arrow-btn {
  width: 100%;
  height: 18px;
  min-height: 15px;
  flex: 0 0 auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.lane-arrow-btn:hover:not(:disabled) {
  background: var(--wash);
  color: var(--mark);
}

.lane-arrow-btn:focus-visible:not(:disabled) {
  outline: 1px solid var(--focus);
  outline-offset: -1px;
  color: var(--mark);
}

.lane-arrow-btn:disabled {
  opacity: 0.25;
  cursor: default;
}

.lane-reorder-rail.is-disabled .lane-arrow-btn {
  opacity: 0.18;
  pointer-events: none;
}

.lane-reorder-handle {
  flex: 1 1 auto;
  width: 100%;
  min-height: 22px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--muted);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  touch-action: none;
  user-select: none;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.lane-reorder-handle:hover:not(:disabled),
.lane-reorder-handle:focus-visible:not(:disabled) {
  background: var(--wash);
  color: var(--mark);
  outline: none;
}

.lane-reorder-handle:active:not(:disabled) {
  cursor: grabbing;
  background: var(--mark-soft);
  color: var(--mark-deep);
}

.lane-reorder-handle:disabled {
  opacity: 0.35;
  cursor: default;
}

.lane-header-main {
  box-sizing: border-box;
  flex: 1 1 auto;
  min-width: 0;
  padding: 3px 5px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 2px;
}

.cn-lane-header-controls.is-expanded .lane-header-main {
  justify-content: center;
  gap: 8px;
  padding: 6px 5px;
}

.lane-micro-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
  min-height: 20px;
  white-space: nowrap;
}

.lane-energy-pill {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 1px;
  height: 18px;
  padding: 0 3px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font-family: var(--f-mono);
  font-size: 9px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
}

.lane-energy-pill:hover:not(:disabled),
.lane-energy-pill.is-open {
  border-color: var(--focus);
  background: var(--focus-soft);
}

.lane-energy-pill.is-full {
  border-color: var(--ok);
  background: var(--ok-soft);
  color: var(--ok);
}

.lane-energy-pill:disabled {
  opacity: 0.55;
  cursor: default;
}

.lane-special-pill {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  min-width: 0;
  height: 18px;
  padding: 0 4px;
  border: 1px solid var(--cn-special);
  border-radius: var(--r-btn);
  background: var(--cn-special-soft);
  color: var(--cn-special);
  font-family: var(--f-mono);
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
}

.lane-special-pill::after {
  content: '';
  position: absolute;
  inset: -3px 0;
}

.lane-special-pill:hover:not(:disabled),
.lane-special-pill:focus-visible:not(:disabled) {
  outline: var(--focus-ring);
  outline-offset: 0;
}

.lane-special-pill.is-pending {
  border-style: dashed;
}

.lane-special-pill.is-readonly {
  cursor: default;
  border-color: color-mix(in srgb, var(--cn-special) 68%, var(--line));
  background: color-mix(in srgb, var(--cn-special-soft) 72%, var(--surface));
}

.lane-special-pill.is-readonly::after {
  display: none;
}

.lane-special-pill.is-readonly:hover,
.lane-special-pill.is-readonly:focus-visible {
  outline: none;
}

.lane-special-pill.is-full {
  background: var(--cn-special);
  color: var(--cn-on-special);
}

.lane-special-pill:disabled {
  opacity: 0.6;
  cursor: default;
}

.special-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.has-special-resource .lane-micro-bar {
  gap: 4px;
}

.has-special-resource .lane-energy-pill {
  position: relative;
  max-width: 78px;
}

.has-special-resource .lane-energy-pill::after {
  content: '';
  position: absolute;
  inset: -3px 0;
}

.is-compact.has-special-resource .lane-energy-pill {
  max-width: 52px;
}

.lane-micro-btn.is-hit-24 {
  position: relative;
}

.lane-micro-btn.is-hit-24::before {
  content: '';
  position: absolute;
  inset: -3px;
}

.lane-identity-stack {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
}

.lane-identity-primary {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
}

.lane-identity-slot {
  flex: 0 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
}

.lane-lv-subline {
  align-self: flex-start;
  max-width: 100%;
  padding: 0 2px 0 26px;
  border: 0;
  background: transparent;
  text-align: left;
  font-family: var(--f-mono);
  font-size: 9px;
  line-height: 1.15;
  color: var(--body);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.lane-lv-subline:hover,
.lane-lv-subline:focus-visible {
  color: var(--mark-deep);
  text-decoration: underline;
  outline: none;
}

.is-compact .lane-lv-subline {
  padding-left: 22px;
  font-size: 8.5px;
  line-height: 1.05;
}

.lane-identity-meta {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 2px;
}

.has-special-resource .lane-identity-row {
  gap: 3px;
  justify-content: space-between;
}

.is-compact.has-special-resource .lane-identity-row {
  min-height: 26px;
  max-height: 29px;
}

.energy-bolt {
  font-size: 9px;
}

.lane-micro-actions {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 2px;
}

.lane-lv-chip {
  padding: 1px 3px;
  border: 1px solid var(--line);
  border-radius: 2px;
  background: var(--panel);
  color: var(--muted);
  font-family: var(--f-mono);
  font-size: 9px;
  line-height: 1.2;
  cursor: pointer;
}

.lane-lv-chip:hover,
.lane-lv-chip:focus-visible {
  border-color: var(--focus);
  background: var(--focus-soft);
  color: var(--ink);
  outline: none;
}

.lane-micro-btn {
  width: 18px;
  height: 18px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  font-size: 11px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.lane-micro-btn:hover:not(:disabled) {
  border-color: var(--focus);
  background: var(--wash);
  color: var(--ink);
}

.lane-detail-btn { color: var(--warn); }
.lane-detail-btn:hover:not(:disabled), .lane-detail-btn:focus-visible {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark);
}

.lane-micro-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.lane-identity-row {
  min-height: 30px;
  max-height: 38px;
  display: flex;
  align-items: center;
  min-width: 0;
}

.lane-quick-slots {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 24px;
}

.lane-slot-sep {
  width: 1px;
  height: 14px;
  background: var(--line);
  flex-shrink: 0;
}

.lane-equip-strip {
  display: flex;
  align-items: center;
  gap: 2px;
}

.lane-slot-btn {
  box-sizing: border-box;
  position: relative;
  overflow: hidden;
  width: 24px;
  height: 24px;
  padding: 1px 0 3px;
  border-radius: var(--r-btn);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  cursor: pointer;
  flex-shrink: 0;
}

.lane-slot-btn.has-corner {
  justify-content: space-between;
  padding: 1px 0 3px;
  gap: 1px;
}

.slot-char {
  display: block;
  line-height: 1;
  flex: 0 0 auto;
}

.lane-slot-btn.has-corner .slot-char {
  font-size: 9px;
  line-height: 1;
}

.cn-lane-header-controls.is-compact {
  max-height: 74px;
}

.is-compact .lane-header-main {
  padding: 2px 4px;
  gap: 1px;
}

.is-compact .lane-identity-row {
  min-height: 24px;
  max-height: 26px;
}

.is-compact .lane-quick-slots {
  gap: 2px;
  min-height: 21px;
}

.is-compact .lane-equip-strip {
  gap: 2px;
}

.is-compact .lane-slot-btn {
  box-sizing: border-box;
  width: 22px;
  height: 21px;
  padding: 1px 0 2px;
  font-size: 9px;
  gap: 0;
}

.is-compact .lane-slot-btn.has-corner {
  padding: 1px 0 2px;
  gap: 0;
}

.is-compact .lane-slot-btn.has-corner .slot-char {
  font-size: 8.5px;
  line-height: 1;
}

.is-compact .lane-slot-btn.has-corner .slot-corner {
  font-size: 7px;
  line-height: 1;
}

.lane-opening-badge {
  display: inline-flex;
  align-items: center;
  height: 16px;
  padding: 0 2px;
  border: 1px solid var(--mark);
  border-radius: 2px;
  background: var(--mark-soft);
  color: var(--mark-deep);
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}

.lane-slot-btn.is-empty {
  border: 1px dashed var(--line-strong);
  background: transparent;
  color: var(--muted);
}

.lane-slot-btn.is-equipped {
  border: 1px solid var(--focus);
  background: var(--focus-soft);
  color: var(--ink);
}

.slot-rarity-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--focus);
  pointer-events: none;
}

.lane-slot-btn.is-equipped.is-r-3 {
  border-color: var(--sec01);
}

.lane-slot-btn.is-equipped.is-r-3 .slot-rarity-bar {
  background: var(--sec01);
}

.lane-slot-btn.is-equipped.is-r-4 {
  border-color: var(--kibo-3);
}

.lane-slot-btn.is-equipped.is-r-4 .slot-rarity-bar {
  background: var(--kibo-3);
}

.lane-slot-btn.is-equipped.is-r-5 {
  border-color: var(--sec04);
  background: var(--warn-soft);
}

.lane-slot-btn.is-equipped.is-r-5 .slot-rarity-bar {
  background: var(--sec04);
}

.lane-slot-btn:hover {
  border-color: var(--mark);
}

.slot-corner {
  position: static;
  display: block;
  font-family: var(--f-mono);
  font-size: 7.5px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.02em;
  color: var(--mark-deep);
  flex: 0 0 auto;
}

.slot-plus {
  font-size: 12px;
  font-weight: 400;
}
</style>

<style>
.cn-lane-energy-popover {
  position: fixed;
  z-index: 2600;
  width: 236px;
  padding: 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 8px 20px var(--line-strong);
  display: grid;
  gap: 8px;
  font-family: var(--f-sans);
}

.cn-lane-energy-popover .energy-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}

.cn-lane-energy-popover .energy-pop-close {
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  padding: 2px 4px;
  font-size: 12px;
}
</style>
