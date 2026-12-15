<template>
  <section class="cn-hit-list" data-testid="cn-hit-list">
    <header class="hit-list-header">
      <div>
        <h4>命中明细与乘区溯源</h4>
        <span class="hit-list-sub">共 {{ hitRows.length }} 击敌方生命扣血，点击任意命中查看完整账本与伤害来源图</span>
      </div>
      <div class="hit-list-filters">
        <div ref="filterWrapRef" class="hit-actor-dropdown">
          <span class="hit-filter-label">来源</span>
          <button
            ref="filterTriggerRef"
            type="button"
            class="hit-filter-trigger"
            data-testid="cn-hit-filter-actor"
            aria-haspopup="listbox"
            :aria-expanded="actorMenuOpen"
            :aria-controls="actorListboxId"
            @click="toggleActorMenu"
            @keydown="handleFilterTriggerKeydown"
          >
            <span class="hit-filter-value">{{ currentActorLabel }}</span>
            <span class="hit-filter-caret" aria-hidden="true">▾</span>
          </button>
          <div
            v-if="actorMenuOpen"
            :id="actorListboxId"
            class="hit-filter-menu"
            role="listbox"
            aria-label="筛选来源成员"
            data-testid="cn-hit-filter-listbox"
            @keydown="handleFilterMenuKeydown"
          >
            <button
              v-for="(opt, idx) in allActorOptions"
              :key="opt.key || '__all__'"
              :ref="el => setFilterOptionRef(idx, el)"
              type="button"
              role="option"
              class="hit-filter-option"
              :class="{ 'is-selected': actorFilter === opt.key }"
              :aria-selected="actorFilter === opt.key"
              :data-option-value="opt.key"
              data-testid="cn-hit-filter-option"
              @click="chooseActorFilter(opt.key)"
            >
              <span>{{ opt.label }}</span>
              <span class="hit-filter-count mono">{{ opt.count }}</span>
            </button>
          </div>
        </div>

        <label class="hit-crit-check">
          <input v-model="critOnly" type="checkbox" data-testid="cn-hit-filter-crit" />
          仅看暴击
        </label>
      </div>
    </header>

    <div v-if="!filteredRows.length && !activeSelectedHit" class="hit-empty">
      当前筛选条件下无命中记录。
    </div>
    <div v-else class="hit-split">
      <div class="hit-table-wrap">
        <div v-if="!filteredRows.length" class="hit-empty hit-empty--inline">
          当前筛选条件下无命中记录。
        </div>
        <table v-else>
          <thead>
            <tr>
              <th>时间</th>
              <th>来源</th>
              <th>技能</th>
              <th>暴击</th>
              <th class="col-num">实扣伤害</th>
              <th class="col-num">自身 / 外部</th>
              <th class="hit-col-graph">溯源</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in filteredRows"
              :key="row.rowKey"
              class="hit-row"
              :class="{ 'is-selected': activeSelectedHit?.snapshotIndex === row.snapshotIndex }"
              :data-hit-key="row.hitKey"
              :data-snapshot-index="row.snapshotIndex"
              data-testid="cn-hit-row"
              @click="selectRow(row)"
            >
              <td class="mono">
                <button
                  type="button"
                  class="hit-row-select-btn mono"
                  :aria-pressed="activeSelectedHit?.snapshotIndex === row.snapshotIndex"
                  @click.stop="selectRow(row)"
                >
                  {{ formatSeconds(row.timeMs) }}
                </button>
              </td>
              <td>{{ row.casterName }}</td>
              <td class="hit-skill-cell">{{ row.skillLabel }}</td>
              <td>
                <span v-if="row.critDecision === 'critical'" class="crit-pill">● 暴击</span>
                <span v-else-if="row.critMode === 'expected'" class="expected-pill">期望</span>
                <span v-else-if="row.critDecision === 'non-critical'" class="noncrit-pill">普通</span>
                <span v-else class="noncrit-pill">—</span>
              </td>
              <td class="mono col-num"><strong>{{ formatInt(row.damage) }}</strong></td>
              <td class="mono col-num">{{ row.attributionText }}</td>
              <td class="hit-col-graph">
                <button
                  type="button"
                  class="hit-row-graph-btn"
                  data-testid="cn-hit-list-graph-btn"
                  :aria-label="`查看 ${row.casterName} ${row.skillLabel} 伤害来源图`"
                  data-cn-tooltip="查看伤害来源图"
                  @click.stop="openRowGraph(row, $event)"
                >
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                    <circle cx="3" cy="8" r="2" fill="currentColor" />
                    <circle cx="12.5" cy="4" r="2" fill="currentColor" />
                    <circle cx="12.5" cy="12" r="2" fill="currentColor" />
                    <path d="M5 7.2L10.5 4.8M5 8.8L10.5 11.2" stroke="currentColor" stroke-width="1.3" fill="none" />
                  </svg>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="activeSelectedHit" class="hit-trace-pane" data-testid="cn-hit-selected-trace">
        <div
          v-if="selectedHitOutsideFilter"
          class="hit-outside-banner"
          data-testid="cn-hit-outside-filter-banner"
        >
          <span>当前命中不在筛选内</span>
          <button
            type="button"
            class="hit-clear-filter-btn"
            data-testid="cn-hit-clear-filters"
            @click="clearFilters"
          >
            清除筛选
          </button>
        </div>

        <CnMultiplierTrace
          origin="report"
          :report="report"
          :report-revision="effectiveReportRevision"
          :selection="selectedHitSelection"
          :hit="activeSelectedHit.snapshot"
          :attribution-hit="activeSelectedHit.attributionHit"
          :theme="theme"
          :actors="actors"
          :show-graph-button="true"
          @open-graph="handleLedgerOpenGraph"
        />
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { getCnPlanningPets } from '../../domain/cnPetPlanning';
import {
  getCnHitIndex,
  projectHitDetail,
} from '../../simulation/projection/cnHitProvenanceProjection';
import { formatInt, formatSeconds } from './cnDisplayFormat';
import CnMultiplierTrace from './CnMultiplierTrace.vue';

const props = defineProps({
  report: { type: Object, required: true },
  reportRevision: { type: String, default: '' },
  selectedSnapshotIndex: { type: Number, default: 0 },
  theme: { type: String, default: 'light' },
  actors: { type: Array, default: () => [] },
});

const emit = defineEmits(['select-hit', 'open-graph']);

const actorFilter = ref('');
const critOnly = ref(false);
const actorMenuOpen = ref(false);
const filterWrapRef = ref(null);
const filterTriggerRef = ref(null);
const filterOptionRefs = ref([]);
const hasExplicitSelection = ref(false);
const actorListboxId = `cn-hit-filter-listbox-${Math.random().toString(36).slice(2, 8)}`;

const effectiveReportRevision = computed(() => {
  if (props.reportRevision) return String(props.reportRevision);
  return String(
    props.report?.identity?.build ??
    props.report?.identity?.dataBuild ??
    'report'
  );
});

const hitIndex = computed(() => (
  props.report ? getCnHitIndex(props.report, effectiveReportRevision.value) : null
));

watch(
  () => props.selectedSnapshotIndex,
  (nextVal, prevVal) => {
    if (prevVal !== undefined && nextVal !== prevVal) {
      hasExplicitSelection.value = true;
    }
  },
);

watch(
  () => props.report,
  () => {
    hasExplicitSelection.value = false;
  },
);

function setFilterOptionRef(idx, el) {
  if (el) filterOptionRefs.value[idx] = el;
}

function normalizeHeroNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const m = /^(?:actor-|hero:)?(\d+)$/.exec(String(raw ?? '').trim());
  return m ? Number(m[1]) : null;
}

function parsePetIdFromInstance(petInstId) {
  const m = /^pet:[^:]+:(\d+)$/.exec(String(petInstId ?? '').trim());
  return m ? Number(m[1]) : null;
}

function parsePetIdFromKiboKey(key) {
  const m = /^kibo:(\d+)$/.exec(String(key ?? '').trim());
  return m ? Number(m[1]) : null;
}

function resolvePetName(petInstId, petId) {
  const resolvedId = petId ?? parsePetIdFromInstance(petInstId);
  const pet = props.report.nativePets?.instances?.find(
    p => (petInstId && p.instanceId === petInstId) || (resolvedId != null && p.petId === resolvedId),
  );
  if (pet?.name) return pet.name;
  if (resolvedId != null) {
    for (const catalog of CN_PLANNING_CATALOGS ?? []) {
      const catPet = getCnPlanningPets(catalog?.sourceSnapshotId).find(p => p.id === resolvedId);
      if (catPet?.name) return catPet.name;
    }
    return `奇波 #${resolvedId}`;
  }
  return '奇波';
}

function resolveHeroName(rawActorId) {
  const heroId = normalizeHeroNumericId(rawActorId);
  const rawKey = String(rawActorId ?? '').trim();
  for (const a of props.actors ?? []) {
    const candidateRaw = a.actorId ?? a.characterId ?? a.id;
    const candidateId = normalizeHeroNumericId(candidateRaw);
    if ((heroId != null && candidateId === heroId) || (rawKey && String(candidateRaw ?? '').trim() === rawKey)) {
      return a.displayName ?? a.name ?? (heroId != null ? String(heroId) : rawKey);
    }
  }
  const roster = props.report.playerSwitchState?.roster ?? [];
  const r = roster.find(row => {
    const rowRaw = row.actorId ?? row.characterId;
    return (heroId != null && normalizeHeroNumericId(rowRaw) === heroId) || (rawKey && String(rowRaw ?? '').trim() === rawKey);
  });
  if (r?.displayName ?? r?.name) return r.displayName ?? r.name;
  const p = (props.report.passiveStartup ?? []).find(
    row => heroId != null && normalizeHeroNumericId(row.actorId ?? row.characterId) === heroId,
  );
  if (p?.characterName) return p.characterName;
  if (heroId != null) {
    for (const catalog of CN_PLANNING_CATALOGS ?? []) {
      const catalogHero = (catalog?.characters ?? []).find(c => normalizeHeroNumericId(c.characterId) === heroId);
      if (catalogHero?.name) return catalogHero.name;
    }
    return `角色 #${heroId}`;
  }
  return rawKey || '未知';
}

function resolveCasterIdentity(snapshot, delta, attrHit, action) {
  const sourceIdentity = snapshot?.sourceIdentity ?? delta?.sourceIdentity ?? null;
  const petInstId = sourceIdentity?.nativePetInstanceId ?? null;
  const petId = parsePetIdFromKiboKey(attrHit?.selfKey) ?? parsePetIdFromInstance(petInstId);
  if (petInstId || petId != null) {
    return {
      isKibo: true,
      casterKey: petInstId ?? `kibo:${petId}`,
      casterName: resolvePetName(petInstId, petId),
    };
  }
  const rawActorId = snapshot?.actorId ??
    delta?.actorId ??
    action?.actorId ??
    (attrHit?.selfKey?.startsWith('hero:') ? attrHit.selfKey : null);
  return {
    isKibo: false,
    casterKey: rawActorId ?? 'unknown',
    casterName: resolveHeroName(rawActorId),
  };
}

function resolveSkillLabel(snapshot, delta, action, isKibo) {
  const skillId = snapshot?.skillId ?? delta?.skillId ?? action?.skillId;
  const pres = skillId != null ? props.report.planningAdapter?.actionPresentations?.[skillId] : null;
  const inputName = skillId != null ? props.report.planningAdapter?.inputSkillNames?.[skillId] : null;
  if (pres?.standardName) return pres.standardName;
  if (inputName) return inputName;
  if (isKibo) return skillId != null ? `奇波技 #${skillId}` : '奇波攻击';
  return skillId != null ? `技能 #${skillId}` : snapshot?.actionId ?? delta?.actionId ?? '命中';
}

const hitRows = computed(() => {
  const index = hitIndex.value;
  const deltaByHit = new Map(
    (props.report.deltas ?? []).filter(d => d.trackKey === 'enemyHpDamage').map(d => [d.hitKey, d]),
  );
  const attrByHit = new Map(
    (props.report.damageAttribution?.hits ?? []).map(h => [h.hitKey, h]),
  );
  const actionById = new Map(
    (props.report.actions ?? []).map(a => [a.id, a]),
  );
  const rows = [];
  const snaps = props.report.snapshots ?? [];
  for (let i = 0; i < snaps.length; i++) {
    const snap = snaps[i];
    if (snap.trackKey !== 'enemyHpDamage') continue;
    const delta = deltaByHit.get(snap.hitKey);
    const attrHit = attrByHit.get(snap.hitKey) ?? null;
    const action = actionById.get(snap.actionId ?? delta?.actionId) ?? null;
    const { isKibo, casterKey, casterName } = resolveCasterIdentity(snap, delta, attrHit, action);
    const selection = {
      reportRevision: effectiveReportRevision.value,
      trackKey: 'enemyHpDamage',
      snapshotIndex: i,
      hitKey: snap.hitKey ?? null,
      targetId: snap.targetId ?? delta?.targetId ?? null,
    };
    const detail = index ? projectHitDetail(index, selection) : null;
    const critInfo = detail?.status === 'ok' ? detail.result?.crit : null;
    const critDecision = critInfo?.decision ?? (
      typeof (snap.critical ?? delta?.critical) === 'boolean'
        ? ((snap.critical ?? delta?.critical) ? 'critical' : 'non-critical')
        : null
    );
    const critMode = critInfo?.mode ?? null;
    const dmg = Number.isFinite(detail?.result?.applied)
      ? detail.result.applied
      : Number.isFinite(attrHit?.final)
        ? attrHit.final
        : Number.isFinite(delta?.delta)
          ? delta.delta
          : null;
    const extTotal = attrHit && Number.isFinite(attrHit.final) && Number.isFinite(attrHit.self)
      ? Math.max(0, attrHit.final - attrHit.self)
      : null;
    rows.push({
      rowKey: `${i}:${snap.hitKey ?? ''}:${snap.targetId ?? ''}`,
      snapshotIndex: i,
      hitKey: snap.hitKey,
      targetId: snap.targetId ?? delta?.targetId ?? null,
      timeMs: snap.timeMs ?? 0,
      casterKey,
      casterName: (casterName && casterName !== '未知') ? casterName : (detail?.context?.source?.name || '未知'),
      skillLabel: resolveSkillLabel(snap, delta, action, isKibo) || detail?.context?.skill?.standardName || detail?.context?.skill?.name || '命中',
      critical: critDecision === 'critical',
      critDecision,
      critMode,
      damage: dmg,
      snapshot: snap,
      attributionHit: attrHit,
      selection,
      attributionText: attrHit && extTotal != null ? `${formatInt(attrHit.self)} / +${formatInt(extTotal)}` : '—',
    });
  }
  return rows;
});

const actorOptions = computed(() => {
  const counts = new Map();
  const labels = new Map();
  for (const r of hitRows.value) {
    if (!labels.has(r.casterKey)) labels.set(r.casterKey, r.casterName);
    counts.set(r.casterKey, (counts.get(r.casterKey) ?? 0) + 1);
  }
  return [...labels.entries()].map(([key, label]) => ({
    key,
    label,
    count: counts.get(key) ?? 0,
  }));
});

const allActorOptions = computed(() => [
  { key: '', label: '全部成员', count: hitRows.value.length },
  ...actorOptions.value,
]);

const currentActorLabel = computed(() => (
  allActorOptions.value.find(opt => opt.key === actorFilter.value)?.label ?? '全部成员'
));

const filteredRows = computed(() => hitRows.value.filter(r => (
  (!actorFilter.value || r.casterKey === actorFilter.value) &&
  (!critOnly.value || r.critDecision === 'critical')
)));

const activeSelectedHit = computed(() => {
  const inFiltered = filteredRows.value.find(r => r.snapshotIndex === props.selectedSnapshotIndex);
  if (inFiltered) return inFiltered;
  if (hasExplicitSelection.value) {
    const inAll = hitRows.value.find(r => r.snapshotIndex === props.selectedSnapshotIndex);
    if (inAll) return inAll;
  }
  return filteredRows.value[0] ?? hitRows.value.find(r => r.snapshotIndex === props.selectedSnapshotIndex) ?? null;
});

const selectedHitOutsideFilter = computed(() => {
  const active = activeSelectedHit.value;
  if (!active) return false;
  return !filteredRows.value.some(r => r.snapshotIndex === active.snapshotIndex);
});

const selectedHitSelection = computed(() => activeSelectedHit.value?.selection ?? null);

function selectRow(row) {
  hasExplicitSelection.value = true;
  emit('select-hit', row.snapshotIndex);
}

function clearFilters() {
  actorFilter.value = '';
  critOnly.value = false;
  actorMenuOpen.value = false;
}

function openRowGraph(row, event) {
  hasExplicitSelection.value = true;
  emit('select-hit', row.snapshotIndex);
  emit('open-graph', {
    origin: 'report',
    report: props.report,
    reportRevision: effectiveReportRevision.value,
    selection: row.selection,
    nodeId: null,
    opener: event?.currentTarget ?? null,
  });
}

function handleLedgerOpenGraph(payload) {
  emit('open-graph', {
    ...payload,
    origin: 'report',
    report: props.report,
    reportRevision: effectiveReportRevision.value,
  });
}

function toggleActorMenu() {
  actorMenuOpen.value = !actorMenuOpen.value;
  if (actorMenuOpen.value) {
    void nextTick(() => {
      const idx = Math.max(0, allActorOptions.value.findIndex(o => o.key === actorFilter.value));
      filterOptionRefs.value[idx]?.focus?.({ preventScroll: true });
    });
  }
}

function closeActorMenu({ restoreFocus = false } = {}) {
  actorMenuOpen.value = false;
  if (restoreFocus) {
    filterTriggerRef.value?.focus?.({ preventScroll: true });
  }
}

function chooseActorFilter(key) {
  actorFilter.value = key;
  closeActorMenu({ restoreFocus: true });
}

function handleFilterTriggerKeydown(event) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!actorMenuOpen.value) toggleActorMenu();
  }
}

function handleFilterMenuKeydown(event) {
  const opts = allActorOptions.value;
  if (!opts.length) return;
  const activeEl = document.activeElement;
  const currentIdx = Math.max(0, filterOptionRefs.value.findIndex(el => el === activeEl));
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closeActorMenu({ restoreFocus: true });
    return;
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    const next = (currentIdx + 1) % opts.length;
    filterOptionRefs.value[next]?.focus?.({ preventScroll: true });
    return;
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    const prev = (currentIdx - 1 + opts.length) % opts.length;
    filterOptionRefs.value[prev]?.focus?.({ preventScroll: true });
    return;
  }
  if (event.key === 'Home') {
    event.preventDefault();
    filterOptionRefs.value[0]?.focus?.({ preventScroll: true });
    return;
  }
  if (event.key === 'End') {
    event.preventDefault();
    filterOptionRefs.value[opts.length - 1]?.focus?.({ preventScroll: true });
  }
}

function handleOutsidePointerDown(event) {
  if (!actorMenuOpen.value) return;
  if (filterWrapRef.value?.contains?.(event.target)) return;
  closeActorMenu({ restoreFocus: false });
}

watch(actorMenuOpen, open => {
  if (typeof document === 'undefined') return;
  if (open) {
    document.addEventListener('pointerdown', handleOutsidePointerDown, true);
  } else {
    document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
  }
});

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
  }
});
</script>

<style scoped>
.cn-hit-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--surface);
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.hit-list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.hit-list-header h4 {
  margin: 0;
  font-family: var(--f-display);
  font-size: 15px;
  color: var(--ink);
}

.hit-list-sub {
  font-size: 11px;
  color: var(--muted);
}

.hit-list-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--body);
}

.hit-actor-dropdown {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.hit-filter-label {
  font-size: 12px;
  color: var(--muted);
}

.hit-filter-trigger {
  min-height: 28px;
  min-width: 116px;
  padding: 3px 9px;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.hit-filter-trigger:hover {
  border-color: var(--line-strong);
}

.hit-filter-trigger:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.hit-filter-caret {
  font-size: 10px;
  color: var(--muted);
}

.hit-filter-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 40;
  min-width: 170px;
  max-height: 240px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card);
  background: var(--surface);
  box-shadow: var(--shadow-card);
}

.hit-filter-option {
  width: 100%;
  min-height: 28px;
  padding: 4px 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border: 1px solid transparent;
  border-radius: var(--r-btn);
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.hit-filter-option:hover,
.hit-filter-option:focus-visible {
  background: var(--wash);
  outline: none;
}

.hit-filter-option.is-selected {
  border-color: var(--mark);
  background: var(--mark-soft);
  color: var(--mark);
  font-weight: 600;
}

.hit-filter-count {
  font-size: 11px;
  color: var(--muted);
}

.hit-crit-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.hit-empty {
  padding: 14px;
  text-align: center;
  color: var(--muted);
  font-size: 12px;
  border: 1px dashed var(--line);
  border-radius: var(--r-btn);
}

.hit-empty--inline {
  border: none;
  padding: 24px 12px;
}

.hit-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  gap: 16px;
  align-items: start;
}

.hit-table-wrap {
  max-height: min(560px, 60vh);
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  scrollbar-width: thin;
  scrollbar-color: var(--line-field) var(--panel);
}

.hit-table-wrap::-webkit-scrollbar,
.hit-trace-pane::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

.hit-table-wrap::-webkit-scrollbar-track,
.hit-trace-pane::-webkit-scrollbar-track {
  background: var(--panel);
}

.hit-table-wrap::-webkit-scrollbar-thumb,
.hit-trace-pane::-webkit-scrollbar-thumb {
  background: var(--line-field);
  border-radius: 4px;
  border: 1px solid var(--panel);
}

:global([data-theme='dark'] .cn-hit-list .hit-table-wrap),
:global([data-theme='dark'] .cn-hit-list .hit-trace-pane) {
  color-scheme: dark;
  scrollbar-color: var(--line-field) var(--panel);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

th,
td {
  padding: 5px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
  color: var(--ink);
}

th.col-num,
td.col-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--panel);
  font-weight: 600;
}

.hit-skill-cell {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hit-col-graph {
  width: 44px;
  text-align: center;
}

.hit-row {
  cursor: pointer;
}

.hit-row:hover {
  background: var(--wash);
}

.hit-row.is-selected {
  background: var(--focus-soft);
}

.hit-row-select-btn {
  padding: 2px 4px;
  min-height: 24px;
  border: none;
  border-radius: var(--r-btn);
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.hit-row-select-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 1px;
}

.hit-row-graph-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--body);
  cursor: pointer;
}

.hit-row-graph-btn:hover {
  border-color: var(--mark);
  color: var(--mark);
  background: var(--mark-soft);
}

.hit-row-graph-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.crit-pill {
  color: var(--mark);
  font-weight: 600;
}

.expected-pill {
  color: var(--ok);
  font-weight: 600;
}

.noncrit-pill {
  color: var(--muted);
}

.hit-trace-pane {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  max-height: min(560px, 60vh);
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
  scrollbar-width: thin;
  scrollbar-color: var(--line-field) var(--panel);
}

.hit-outside-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-bottom: 1px solid var(--line);
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 12px;
  font-weight: 600;
}

.hit-clear-filter-btn {
  min-height: 24px;
  padding: 2px 8px;
  border: 1px solid currentColor;
  border-radius: var(--r-btn);
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.hit-clear-filter-btn:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.mono {
  font-family: var(--f-mono);
}

@media (max-width: 900px) {
  .hit-split {
    grid-template-columns: 1fr;
  }

  .hit-trace-pane {
    max-height: none;
  }
}
</style>
