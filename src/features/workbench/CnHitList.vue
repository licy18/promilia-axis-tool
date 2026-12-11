<template>
  <section class="cn-hit-list" data-testid="cn-hit-list">
    <header class="hit-list-header">
      <div>
        <h4>命中明细与乘区溯源</h4>
        <span class="hit-list-sub">共 {{ hitRows.length }} 击敌方生命扣血，点击任意命中查看乘区拆解</span>
      </div>
      <div class="hit-list-filters">
        <label>来源
          <select v-model="actorFilter" data-testid="cn-hit-filter-actor">
            <option value="">全部成员</option>
            <option v-for="opt in actorOptions" :key="opt.key" :value="opt.key">{{ opt.label }}</option>
          </select>
        </label>
        <label class="hit-crit-check">
          <input v-model="critOnly" type="checkbox" data-testid="cn-hit-filter-crit" />
          仅看暴击
        </label>
      </div>
    </header>

    <div v-if="!filteredRows.length" class="hit-empty">当前筛选条件下无命中记录。</div>
    <div v-else class="hit-split">
      <div class="hit-table-wrap">
        <table>
          <thead>
            <tr>
              <th>时间</th>
              <th>来源</th>
              <th>技能</th>
              <th>暴击</th>
              <th>实扣伤害</th>
              <th>自身 / 外部</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in filteredRows"
              :key="row.hitKey"
              class="hit-row"
              :class="{ 'is-selected': selectedHit?.hitKey === row.hitKey }"
              :data-hit-key="row.hitKey"
              data-testid="cn-hit-row"
              @click="emit('select-hit', row.snapshotIndex)"
            >
              <td class="mono">{{ formatSeconds(row.timeMs) }}</td>
              <td>{{ row.casterName }}</td>
              <td>{{ row.skillLabel }}</td>
              <td>
                <span v-if="row.critical" class="crit-pill">● 暴击</span>
                <span v-else class="noncrit-pill">普通</span>
              </td>
              <td class="mono"><strong>{{ formatInt(row.damage) }}</strong></td>
              <td class="mono">{{ row.attributionText }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="selectedHit" class="hit-trace-pane" data-testid="cn-hit-selected-trace">
        <div class="hit-trace-title">
          <strong>{{ selectedHit.casterName }} · {{ selectedHit.skillLabel }}</strong>
          <span class="mono">{{ formatSeconds(selectedHit.timeMs) }} · {{ formatInt(selectedHit.damage) }}</span>
        </div>
        <CnMultiplierTrace
          :hit="selectedHit.snapshot"
          :attribution-hit="selectedHit.attributionHit"
          :report="report"
          :actors="actors"
        />
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { getCnPlanningPets } from '../../domain/cnPetPlanning';
import { formatInt, formatSeconds } from './cnDisplayFormat';
import CnMultiplierTrace from './CnMultiplierTrace.vue';

const props = defineProps({
  report: { type: Object, required: true },
  selectedSnapshotIndex: { type: Number, default: 0 },
  actors: { type: Array, default: () => [] },
});

const emit = defineEmits(['select-hit']);

const actorFilter = ref('');
const critOnly = ref(false);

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
    const dmg = Number.isFinite(attrHit?.final)
      ? attrHit.final
      : Number.isFinite(delta?.delta)
        ? delta.delta
        : null;
    const extTotal = attrHit && Number.isFinite(attrHit.final) && Number.isFinite(attrHit.self)
      ? Math.max(0, attrHit.final - attrHit.self)
      : null;
    rows.push({
      snapshotIndex: i,
      hitKey: snap.hitKey,
      timeMs: snap.timeMs ?? 0,
      casterKey,
      casterName,
      skillLabel: resolveSkillLabel(snap, delta, action, isKibo),
      critical: Boolean(snap.critical ?? delta?.critical),
      damage: dmg,
      snapshot: snap,
      attributionHit: attrHit,
      attributionText: attrHit && extTotal != null ? `${formatInt(attrHit.self)} / +${formatInt(extTotal)}` : '—',
    });
  }
  return rows;
});

const actorOptions = computed(() => {
  const seen = new Map();
  for (const r of hitRows.value) {
    if (!seen.has(r.casterKey)) seen.set(r.casterKey, r.casterName);
  }
  return [...seen.entries()].map(([key, label]) => ({ key, label }));
});

const filteredRows = computed(() => hitRows.value.filter(r => (
  (!actorFilter.value || r.casterKey === actorFilter.value) &&
  (!critOnly.value || r.critical)
)));

const selectedHit = computed(() => (
  filteredRows.value.find(r => r.snapshotIndex === props.selectedSnapshotIndex) ??
  filteredRows.value[0] ??
  null
));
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

.hit-list-filters select {
  padding: 3px 6px;
  border: 1px solid var(--line-field);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
}

.hit-crit-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.hit-empty {
  padding: 14px;
  text-align: center;
  color: var(--muted);
  font-size: 12px;
  border: 1px dashed var(--line);
  border-radius: var(--r-btn);
}

.hit-split {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.hit-table-wrap {
  max-height: 300px;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

th,
td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  white-space: nowrap;
  color: var(--ink);
}

thead th {
  position: sticky;
  top: 0;
  background: var(--panel);
  font-weight: 600;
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

.crit-pill {
  color: var(--mark);
  font-weight: 600;
}

.noncrit-pill {
  color: var(--muted);
}

.hit-trace-pane {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
}

.hit-trace-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  color: var(--ink);
}

.mono {
  font-family: var(--f-mono);
}

@media (max-width: 860px) {
  .hit-split {
    grid-template-columns: 1fr;
  }
}
</style>
