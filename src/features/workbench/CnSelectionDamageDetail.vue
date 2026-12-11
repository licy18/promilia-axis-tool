<template>
  <section class="cn-selection-detail" data-testid="cn-selection-damage-detail">
    <div v-if="mode !== 'top'" class="detail-topbar">
      <button type="button" class="detail-back-btn" data-testid="cn-detail-clear-focus" @click="clearFocus">
        ← 返回 Top 技能排行
      </button>
    </div>

    <!-- Mode: Buff / Debuff -->
    <article v-if="mode === 'buff' && focusedBuff" class="detail-card" data-testid="cn-detail-buff">
      <header class="detail-header">
        <div>
          <span class="detail-eyebrow">Buff / 减益状态详情 · 联动 rDPS</span>
          <h4>{{ focusedBuff.label }}</h4>
        </div>
        <span class="detail-badge">{{ focusedBuff.stacks }} 层</span>
      </header>
      <p class="detail-sub">
        接收对象：{{ recipientLabel(focusedBuff) }} · 窗口 {{ formatSeconds(focusedBuff.startMs) }} – {{ formatSeconds(focusedBuff.endMs) }}
        · {{ endReasonLabel(focusedBuff.endReason) }}
      </p>
      <p v-if="focusedBuff.effectSummary" class="detail-summary-box">{{ focusedBuff.effectSummary }}</p>
      <p v-if="focusedBuff.refreshTimesMs?.length" class="detail-sub">
        刷新／叠层时刻：{{ focusedBuff.refreshTimesMs.map(ms => formatSeconds(ms)).join('、') }}
      </p>
      <div class="detail-section">
        <span class="detail-section-title">关联 rDPS 贡献（{{ providerName(focusedBuff.providerKey) }}）</span>
        <p v-if="!linkedBuffAttribution.length" class="detail-muted">当前无外部 rDPS 分账明细或为自身常驻加成。</p>
        <ul v-else class="detail-list">
          <li v-for="(item, idx) in linkedBuffAttribution" :key="idx" class="detail-list-row">
            <span>{{ item.label }} → {{ item.toHeroName }}</span>
            <strong class="mono">+{{ formatInt(item.value) }}</strong>
          </li>
        </ul>
      </div>
    </article>

    <!-- Mode: Elemental Mark -->
    <article v-else-if="mode === 'mark' && focusedMark" class="detail-card" data-testid="cn-detail-mark">
      <header class="detail-header">
        <div>
          <span class="detail-eyebrow">元素印记轨迹与 rDPS 归属</span>
          <h4>{{ markDisplayName(focusedMark.segment?.element, focusedMark.segment?.elementId ?? focusedMark.track?.elementId) }}印记</h4>
        </div>
        <span class="detail-badge is-focus">rDPS 归属施加者</span>
      </header>
      <p v-if="focusedMark.segment" class="detail-sub">
        施加者：{{ resolveActorName(focusedMark.segment.applierActorId ?? focusedMark.segment.providerKey) }}
        · 层数 ×{{ focusedMark.segment.stacks }} / {{ focusedMark.track?.maxStacks ?? focusedMark.segment.maxStacks ?? focusedMark.segment.stacks }}
        · {{ formatSeconds(focusedMark.segment.startMs) }} – {{ formatSeconds(focusedMark.segment.endMs) }}
        · {{ markEndLabel(focusedMark.segment) }}
      </p>
      <div v-if="focusedMark.track?.events?.length" class="detail-section">
        <span class="detail-section-title">获取与消耗序列</span>
        <ul class="detail-list">
          <li v-for="(ev, idx) in focusedMark.track.events" :key="idx" class="detail-list-row">
            <span>{{ formatSeconds(ev.timeMs) }} · {{ resolveActorName(ev.actorId) }} · {{ ev.kind === 'consume' ? '消耗' : ev.kind === 'expiry' ? '期满' : '变化' }}</span>
            <span class="mono">{{ ev.stacksBefore }} → {{ ev.stacksAfter }}</span>
          </li>
        </ul>
      </div>
      <div class="detail-section">
        <span class="detail-section-title">施加者 rDPS 印记贡献</span>
        <p v-if="!linkedMarkAttribution.length" class="detail-muted">该段印记暂未分得外部 rDPS 贡献值。</p>
        <ul v-else class="detail-list">
          <li v-for="(item, idx) in linkedMarkAttribution" :key="idx" class="detail-list-row">
            <span>{{ item.label }} → 给 {{ item.toHeroName }} 贡献</span>
            <strong class="mono">+{{ formatInt(item.value) }}</strong>
          </li>
        </ul>
      </div>
    </article>

    <!-- Mode: Cooldown Bar -->
    <article v-else-if="mode === 'cd' && focusedCd" class="detail-card" data-testid="cn-detail-cd">
      <header class="detail-header">
        <div>
          <span class="detail-eyebrow">技能冷却明细</span>
          <h4>{{ resolveActionName(focusedCd.actionId, focusedCd.skillId) }}</h4>
        </div>
        <span class="detail-badge">充能 {{ focusedCd.chargesBefore }} → {{ focusedCd.chargesAfter }}</span>
      </header>
      <p class="detail-sub">
        所属：{{ resolveActorName(focusedCd.actorId) }}
        · 触发 {{ formatSeconds(focusedCd.startMs) }}
        · 原就绪 {{ formatSeconds(focusedCd.baseEndMs) }}
        · 实际就绪 {{ formatSeconds(focusedCd.readyMs) }}
      </p>
      <div v-if="focusedCd.conflict?.detected" class="detail-alert" data-testid="cn-detail-cd-conflict">
        <strong>CD 未就绪 −{{ formatSeconds(focusedCd.conflict.remainingMs) }}</strong>
        <p>该次排入位于冷却恢复前，建议延后至 {{ formatSeconds(focusedCd.readyMs) }} 之后再施放。</p>
      </div>
      <div v-if="focusedCd.modifications?.length" class="detail-section">
        <span class="detail-section-title">减冷却触发节点</span>
        <ul class="detail-list">
          <li v-for="(mod, idx) in focusedCd.modifications" :key="idx" class="detail-list-row">
            <span>{{ formatSeconds(mod.timeMs) }} · {{ mod.reason }}</span>
            <span class="mono">{{ formatMs(mod.deltaMs) }}</span>
          </li>
        </ul>
      </div>
    </article>

    <!-- Mode: Action / Hit -->
    <article v-else-if="mode === 'action' && actionSummary" class="detail-card" data-testid="cn-detail-action">
      <header class="detail-header">
        <div>
          <span class="detail-eyebrow">{{ actionSummary.actorName }} · 技能 {{ actionSummary.skillId ?? '—' }}</span>
          <h4>{{ actionSummary.name }}</h4>
          <small v-if="actionSummary.flavorName && actionSummary.flavorName !== actionSummary.name" class="detail-flavor">
            {{ actionSummary.flavorName }}
          </small>
        </div>
        <span class="detail-time-mono">
          {{ formatMs(actionSummary.startMs) }} – {{ actionSummary.endMs != null ? formatMs(actionSummary.endMs) : '—' }}
        </span>
      </header>

      <dl class="detail-tri-metrics">
        <div>
          <dt>动作总伤</dt>
          <dd data-testid="cn-detail-action-total">{{ formatInt(actionSummary.totalDamage) }}</dd>
        </div>
        <div>
          <dt>全队占比</dt>
          <dd data-testid="cn-detail-action-share">{{ formatPercent(actionSummary.teamSharePct) }}</dd>
        </div>
        <div>
          <dt>命中段数</dt>
          <dd data-testid="cn-detail-action-hits">{{ formatInt(actionSummary.hitCount) }}</dd>
        </div>
      </dl>

      <div v-if="actionSummary.hits.length" class="detail-section">
        <span class="detail-section-title">命中段（点击联动游标）</span>
        <div class="detail-hit-pills">
          <button
            v-for="(hit, idx) in actionSummary.hits"
            :key="hit.hitKey"
            type="button"
            class="hit-pill"
            :class="{ 'is-active': selectedHit?.hitKey === hit.hitKey }"
            data-testid="cn-detail-hit-pill"
            @click="selectHit(hit)"
          >
            <span v-if="hit.critical" class="crit-dot" title="普通暴击" data-testid="cn-detail-hit-crit-dot" />
            <span>#{{ idx + 1 }} · {{ formatSeconds(hit.timeMs) }}</span>
            <strong class="mono">{{ formatInt(hit.damage) }}</strong>
          </button>
        </div>
      </div>

      <div class="detail-section" data-testid="cn-detail-attribution-split">
        <span class="detail-section-title">外部增益贡献拆分</span>
        <p v-if="!attributionSplit.available" class="detail-muted">当前战报缺少归因分账（damageAttribution），不重算自身与外部增伤。</p>
        <div v-else class="detail-list">
          <div class="detail-list-row">
            <span>自身裸伤 + 自拐</span>
            <strong class="mono">{{ formatInt(attributionSplit.selfDamage) }}</strong>
          </div>
          <div v-for="(ext, idx) in attributionSplit.external" :key="idx" class="detail-list-row">
            <span>{{ providerName(ext.providerKey) }} · {{ ext.label }}</span>
            <strong class="mono is-gain">+{{ formatInt(ext.value) }}</strong>
          </div>
          <p v-if="!attributionSplit.external.length" class="detail-muted">无外部提供者增伤贡献。</p>
        </div>
      </div>

      <details v-if="selectedHit?.snapshot" class="detail-trace-fold" data-testid="cn-detail-trace-fold">
        <summary>乘区溯源（当前命中 #{{ selectedHitIndex + 1 }} · {{ formatInt(selectedHit.damage) }}）</summary>
        <CnMultiplierTrace
          :hit="selectedHit.snapshot"
          :attribution-hit="selectedHitAttribution"
          :report="report"
          :actors="actors"
        />
      </details>
    </article>

    <!-- Default Mode: Top 6 Skills + Key Status Summary -->
    <div v-else class="detail-top" data-testid="cn-detail-top-skills">
      <div class="detail-top-header">
        <h4>本轴 Top 技能伤害</h4>
        <span class="detail-muted">点击选中动作</span>
      </div>

      <p v-if="!hasAttributionByAction" class="detail-muted" data-testid="cn-top-skills-missing">
        当前战报缺少核心动作归因（<code>damageAttribution.byAction</code>），不从原始扣血列表拟合排行。
      </p>
      <p v-else-if="!topSkills.length" class="detail-muted">当前窗口暂无动作归因伤害。</p>
      <ul v-else class="top-skill-list">
        <li v-for="(row, idx) in topSkills" :key="row.key">
          <button
            type="button"
            class="top-skill-btn"
            data-testid="cn-top-skill-row"
            @click="onSelectTopSkill(row)"
          >
            <div class="top-skill-head">
              <span class="top-skill-rank">{{ idx + 1 }}.</span>
              <span class="top-skill-name">{{ row.name }}</span>
              <span class="top-skill-actor">{{ row.actorName }}</span>
              <strong class="top-skill-dmg mono">{{ formatInt(row.damage) }}</strong>
              <small class="top-skill-pct mono">{{ formatPercent(row.sharePct) }}</small>
            </div>
            <div class="top-skill-bar-track">
              <div class="top-skill-bar-fill" :style="{ width: `${row.barPct}%` }" />
            </div>
          </button>
        </li>
      </ul>

      <section class="detail-status-summary" data-testid="cn-detail-status-summary">
        <span class="detail-section-title">关键状态摘要</span>
        <div class="status-grid">
          <div class="status-item">
            <span class="status-label">破韧窗口</span>
            <strong class="mono">{{ statusSummary.breakText }}</strong>
          </div>
          <div class="status-item">
            <span class="status-label">满能 100 SP</span>
            <strong class="mono">{{ statusSummary.fullSpText }}</strong>
          </div>
          <div v-if="statusSummary.unhandledCount > 0" class="status-item is-warn">
            <span class="status-label">待接项提示</span>
            <strong class="mono">{{ statusSummary.unhandledCount }} 项未处理</strong>
          </div>
        </div>
      </section>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { CN_MARK_LABELS } from '../../domain/cnCommonMarks';
import { formatInt, formatMs, formatPercent, formatSeconds } from './cnDisplayFormat';
import CnMultiplierTrace from './CnMultiplierTrace.vue';

const props = defineProps({
  report: { type: Object, default: null },
  focusItem: { type: Object, default: null },
  selectedActionId: { type: String, default: null },
  actors: { type: Array, default: () => [] },
  actions: { type: Array, default: () => [] },
});

const emit = defineEmits(['select-action', 'seek-ms', 'update:focusItem', 'clear-focus']);

function normalizeHeroNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const m = /^(?:actor-|hero:)?(\d+)$/.exec(String(raw ?? '').trim());
  return m ? Number(m[1]) : null;
}

function resolveActorName(rawId) {
  if (!rawId) return '角色';
  if (String(rawId).startsWith('pet:')) {
    const pet = props.report?.nativePets?.instances?.find(p => p.instanceId === rawId);
    return pet?.name ?? '奇波';
  }
  const heroId = normalizeHeroNumericId(rawId);
  for (const a of props.actors ?? []) {
    if (normalizeHeroNumericId(a.actorId ?? a.characterId ?? a.id) === heroId) {
      return a.displayName ?? a.name ?? String(heroId);
    }
  }
  const roster = props.report?.playerSwitchState?.roster ?? [];
  const r = roster.find(item => normalizeHeroNumericId(item.actorId ?? item.characterId) === heroId);
  if (r?.displayName) return r.displayName;
  const p = (props.report?.passiveStartup ?? []).find(item => normalizeHeroNumericId(item.actorId ?? item.characterId) === heroId);
  return p?.characterName ?? (heroId != null ? `#${heroId}` : String(rawId));
}

function providerName(providerKey) {
  if (!providerKey) return '来源';
  if (providerKey.startsWith('kibo:')) {
    const petId = Number(providerKey.slice('kibo:'.length));
    const pet = props.report?.nativePets?.instances?.find(p => p.petId === petId);
    return pet?.name ?? `奇波 #${petId}`;
  }
  if (providerKey.startsWith('abyss:')) return `深渊 #${providerKey.slice('abyss:'.length)}`;
  return resolveActorName(providerKey);
}

function resolveActionMeta(actionId, skillId) {
  const fromProp = (props.actions ?? []).find(a => a.id === actionId);
  const fromReport = (props.report?.actions ?? []).find(a => a.id === actionId);
  const resolvedSkillId = skillId ?? fromProp?.skillId ?? fromReport?.skillId ?? null;
  const pres = resolvedSkillId != null ? props.report?.planningAdapter?.actionPresentations?.[resolvedSkillId] : null;
  const inputName = resolvedSkillId != null ? props.report?.planningAdapter?.inputSkillNames?.[resolvedSkillId] : null;
  const name = fromProp?.name ?? pres?.standardName ?? inputName ?? (resolvedSkillId != null ? `技能 #${resolvedSkillId}` : actionId ?? '动作');
  const flavorName = fromProp?.flavorName ?? pres?.name ?? '';
  return {
    name,
    flavorName,
    skillId: resolvedSkillId,
    startMs: fromProp?.startMs ?? fromReport?.startMs ?? 0,
    endMs: fromProp?.endMs ?? fromReport?.endMs ?? null,
    actorId: fromProp?.actorId ?? fromReport?.actorId ?? null,
  };
}

function resolveActionName(actionId, skillId) {
  return resolveActionMeta(actionId, skillId).name;
}

const hpSnapshots = computed(() => (props.report?.snapshots ?? []).filter(s => s.trackKey === 'enemyHpDamage'));
const hpDeltas = computed(() => (props.report?.deltas ?? []).filter(d => d.trackKey === 'enemyHpDamage'));
const hasAttributionByAction = computed(() => Array.isArray(props.report?.damageAttribution?.byAction));
const totalTeamDamage = computed(() => (
  props.report?.damageAttribution?.total ??
  props.report?.damageCurve?.total ??
  props.report?.totals?.enemyHpDamage ??
  props.report?.appliedTotals?.enemyHpDamage ??
  null
));

const focusedBuff = computed(() => {
  if (props.focusItem?.kind !== 'buff') return null;
  const overlays = props.report?.timelineOverlays;
  const fromBars = [...(overlays?.buffBars ?? []), ...(overlays?.enemyDebuffs ?? [])].find(b => b.id === props.focusItem.id);
  return fromBars ?? props.focusItem.data ?? null;
});

const focusedMark = computed(() => {
  if (props.focusItem?.kind !== 'mark') return null;
  const tracks = props.report?.timelineOverlays?.markTracks ?? [];
  for (const track of tracks) {
    const seg = (track.segments ?? []).find(s => s.id === props.focusItem.id);
    if (seg) return { track, segment: seg };
  }
  const data = props.focusItem.data ?? null;
  if (!data) return null;
  const track = tracks.find(t => t.elementId === data.elementId || t.element === data.element) ?? null;
  return { track, segment: data };
});

const focusedCd = computed(() => {
  if (props.focusItem?.kind !== 'cd') return null;
  const bars = props.report?.timelineOverlays?.cooldownBars ?? [];
  return bars.find(b => b.id === props.focusItem.id || b.actionId === props.focusItem.id) ?? props.focusItem.data ?? null;
});

const effectiveActionId = computed(() => {
  if (props.focusItem?.kind === 'hit') {
    const snap = hpSnapshots.value.find(s => s.hitKey === props.focusItem.id);
    return snap?.actionId ?? props.focusItem.data?.actionId ?? props.selectedActionId ?? null;
  }
  if (props.focusItem?.kind === 'action') return props.focusItem.id;
  if (!props.focusItem && props.selectedActionId) return props.selectedActionId;
  return null;
});

const mode = computed(() => {
  if (props.focusItem?.kind === 'buff' && focusedBuff.value) return 'buff';
  if (props.focusItem?.kind === 'mark' && focusedMark.value) return 'mark';
  if (props.focusItem?.kind === 'cd' && focusedCd.value) return 'cd';
  if (props.focusItem?.kind === 'hit' || effectiveActionId.value != null) return 'action';
  return 'top';
});

const actionSummary = computed(() => {
  if (mode.value !== 'action') return null;
  const aid = effectiveActionId.value;
  const snapByHit = new Map(hpSnapshots.value.map(s => [s.hitKey, s]));
  const deltaByHit = new Map(hpDeltas.value.map(d => [d.hitKey, d]));
  const attr = props.report?.damageAttribution ?? null;

  if (attr) {
    const attrHits = aid != null
      ? (attr.hits ?? []).filter(h => h.actionId === aid)
      : (props.focusItem?.kind === 'hit' ? (attr.hits ?? []).filter(h => h.hitKey === props.focusItem.id) : []);
    const byAct = aid != null ? (attr.byAction ?? []).find(a => a.actionId === aid) : null;

    const hits = attrHits.map(h => {
      const snap = snapByHit.get(h.hitKey) ?? null;
      const d = deltaByHit.get(h.hitKey) ?? null;
      return {
        hitKey: h.hitKey,
        timeMs: snap?.timeMs ?? d?.timeMs ?? 0,
        damage: Number.isFinite(h.final) ? h.final : null,
        critical: Boolean(snap?.critical ?? d?.critical),
        skillId: snap?.skillId ?? d?.skillId ?? null,
        snapshot: snap,
      };
    });

    const firstHit = hits[0];
    const meta = resolveActionMeta(aid, firstHit?.skillId);
    const totalDamage = byAct
      ? byAct.total
      : (props.focusItem?.kind === 'hit' ? (hits[0]?.damage ?? null) : null);
    const hitCount = byAct?.hitCount ?? (attrHits.length || null);
    const teamSharePct = (
      Number.isFinite(totalDamage) &&
      Number.isFinite(totalTeamDamage.value) &&
      totalTeamDamage.value > 0
    )
      ? (totalDamage / totalTeamDamage.value) * 100
      : null;

    return {
      actionId: aid,
      ...meta,
      actorName: resolveActorName(meta.actorId ?? deltaByHit.get(firstHit?.hitKey)?.actorId),
      hits,
      hitCount,
      totalDamage,
      teamSharePct,
    };
  }

  // Legacy/incomplete report without damageAttribution: do not aggregate raw deltas
  const focusSnap = props.focusItem?.kind === 'hit' ? snapByHit.get(props.focusItem.id) : null;
  const focusDelta = props.focusItem?.kind === 'hit' ? deltaByHit.get(props.focusItem.id) : null;
  const singleHits = focusSnap || focusDelta
    ? [{
        hitKey: focusSnap?.hitKey ?? focusDelta?.hitKey,
        timeMs: focusSnap?.timeMs ?? focusDelta?.timeMs ?? 0,
        damage: Number.isFinite(focusDelta?.delta) ? focusDelta.delta : null,
        critical: Boolean(focusSnap?.critical ?? focusDelta?.critical),
        skillId: focusSnap?.skillId ?? focusDelta?.skillId ?? null,
        snapshot: focusSnap ?? null,
      }]
    : [];
  const meta = resolveActionMeta(aid, singleHits[0]?.skillId);
  return {
    actionId: aid,
    ...meta,
    actorName: resolveActorName(meta.actorId ?? focusSnap?.actorId ?? focusDelta?.actorId),
    hits: singleHits,
    hitCount: singleHits.length ? 1 : null,
    totalDamage: singleHits[0]?.damage ?? null,
    teamSharePct: null,
  };
});

const selectedHit = computed(() => {
  const hits = actionSummary.value?.hits ?? [];
  if (!hits.length) return null;
  if (props.focusItem?.kind === 'hit') {
    return hits.find(h => h.hitKey === props.focusItem.id) ?? hits[0];
  }
  return hits[0];
});

const selectedHitIndex = computed(() => {
  const hits = actionSummary.value?.hits ?? [];
  return Math.max(0, hits.findIndex(h => h.hitKey === selectedHit.value?.hitKey));
});

const selectedHitAttribution = computed(() => {
  const hitKey = selectedHit.value?.hitKey;
  if (!hitKey) return null;
  return (props.report?.damageAttribution?.hits ?? []).find(h => h.hitKey === hitKey) ?? null;
});

const attributionSplit = computed(() => {
  const attr = props.report?.damageAttribution;
  if (!attr || !actionSummary.value) {
    return { available: false, selfDamage: null, external: [] };
  }
  if (props.focusItem?.kind === 'hit' && selectedHitAttribution.value) {
    const h = selectedHitAttribution.value;
    return {
      available: true,
      selfDamage: h.self,
      external: (h.ext ?? []).map(e => ({
        providerKey: e.providerKey,
        label: e.effectId ?? e.origin,
        value: e.value,
      })),
    };
  }
  const byAct = (attr.byAction ?? []).find(a => a.actionId === actionSummary.value.actionId);
  if (byAct) {
    return {
      available: true,
      selfDamage: byAct.selfTotal,
      external: byAct.extByProvider ?? [],
    };
  }
  return { available: false, selfDamage: null, external: [] };
});

const linkedBuffAttribution = computed(() => {
  const bar = focusedBuff.value;
  const providers = props.report?.damageAttribution?.byProvider ?? [];
  if (!bar || !providers.length) return [];
  const p = providers.find(row => row.providerKey === bar.providerKey);
  if (!p) return [];
  const rows = [];
  for (const out of p.outgoing ?? []) {
    for (const item of out.items ?? []) {
      if (bar.effectId && item.effectId && item.effectId !== bar.effectId && item.origin !== 'kibo-passive') continue;
      rows.push({
        label: item.label ?? item.effectId,
        toHeroName: resolveActorName(out.toHeroId),
        value: item.value,
      });
    }
  }
  return rows;
});

const linkedMarkAttribution = computed(() => {
  const seg = focusedMark.value?.segment;
  const providers = props.report?.damageAttribution?.byProvider ?? [];
  if (!seg || !providers.length) return [];
  const key = seg.providerKey ?? (seg.applierActorId ? `hero:${normalizeHeroNumericId(seg.applierActorId)}` : null);
  const p = providers.find(row => row.providerKey === key);
  if (!p) return [];
  const rows = [];
  for (const out of p.outgoing ?? []) {
    for (const item of out.items ?? []) {
      if (item.origin !== 'mark') continue;
      rows.push({
        label: item.label ?? '元素印记',
        toHeroName: resolveActorName(out.toHeroId),
        value: item.value,
      });
    }
  }
  return rows;
});

const topSkills = computed(() => {
  const byAction = props.report?.damageAttribution?.byAction;
  if (!Array.isArray(byAction) || !byAction.length) return [];
  const attrHitByAction = new Map();
  for (const h of props.report.damageAttribution?.hits ?? []) {
    if (!attrHitByAction.has(h.actionId)) attrHitByAction.set(h.actionId, h.hitKey);
  }
  const snapByHit = new Map(hpSnapshots.value.map(s => [s.hitKey, s]));
  const rows = byAction
    .filter(a => Number.isFinite(a?.total) && a.total > 0)
    .map(a => {
      const sampleSnap = snapByHit.get(attrHitByAction.get(a.actionId));
      const meta = a.actionId != null
        ? resolveActionMeta(a.actionId, sampleSnap?.skillId)
        : {
            name: '奇波 / 独立衍生',
            actorId: sampleSnap?.sourceIdentity?.nativePetInstanceId ?? sampleSnap?.actorId ?? null,
            startMs: sampleSnap?.timeMs ?? 0,
          };
      return {
        key: a.actionId ?? 'autonomous',
        actionId: a.actionId ?? null,
        name: meta.name,
        actorName: resolveActorName(meta.actorId ?? sampleSnap?.actorId),
        damage: a.total,
        firstMs: sampleSnap?.timeMs ?? meta.startMs ?? 0,
      };
    });
  const sorted = rows.sort((a, b) => b.damage - a.damage).slice(0, 6);
  const maxDmg = sorted[0]?.damage ?? 0;
  const total = totalTeamDamage.value;
  return sorted.map(r => ({
    ...r,
    sharePct: Number.isFinite(total) && total > 0 ? (r.damage / total) * 100 : null,
    barPct: maxDmg > 0 ? (r.damage / maxDmg) * 100 : 0,
  }));
});

const statusSummary = computed(() => {
  const breakWins = props.report?.resourceCurves?.toughness?.breakWindows ?? [];
  const transitions = props.report?.targetWeakBreak?.transitions?.filter(t => t.to === 'breaking') ?? [];
  const firstBreakMs = breakWins[0]?.startMs ?? transitions[0]?.timeMs ?? null;
  const breakCount = Math.max(breakWins.length, transitions.length);
  const breakText = breakCount > 0 && firstBreakMs != null
    ? `${breakCount} 次（首破 ${formatSeconds(firstBreakMs)}）`
    : '未进入破韧';

  const spFullTimes = [];
  for (const series of props.report?.resourceCurves?.sp?.series ?? []) {
    const fullPt = (series.points ?? []).find(p => p.value >= 100);
    if (fullPt) spFullTimes.push(`${resolveActorName(series.actorId)} ${formatSeconds(fullPt.timeMs)}`);
  }
  const fullSpText = spFullTimes.length ? spFullTimes.slice(0, 2).join(' · ') : '未满 100';

  const unhandledCount = Object.values(props.report?.unhandled ?? {})
    .reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);

  return { breakText, fullSpText, unhandledCount };
});

function recipientLabel(bar) {
  if (bar.targetKind === 'enemy') return '敌方目标';
  if (bar.targetKind === 'kibo') return resolveActorName(bar.targetId);
  return resolveActorName(bar.targetId ?? bar.ownerActorId);
}

function endReasonLabel(reason) {
  return ({ expiry: '自然到期', remove: '提前清除', end: '观察截止' })[reason] ?? '观察记录';
}

function markDisplayName(element, elementId) {
  if (element && CN_MARK_LABELS[element]) return CN_MARK_LABELS[element];
  return ({ 150: '火', 250: '雷', 350: '冰', 450: '暗', 550: '木', 650: '地', 750: '风', 850: '水', 950: '光' })[elementId] ?? '元素';
}

function markEndLabel(seg) {
  if (seg.endKind === 'consume') return `消耗 −${seg.consumedStacks ?? 0}`;
  if (seg.endKind === 'expiry') return '自然期满';
  return '状态变更';
}

function selectHit(hit) {
  emit('update:focusItem', { kind: 'hit', id: hit.hitKey, data: hit });
  if (Number.isFinite(hit.timeMs)) emit('seek-ms', hit.timeMs);
}

function onSelectTopSkill(row) {
  if (row.actionId) {
    emit('select-action', row.actionId);
    emit('update:focusItem', { kind: 'action', id: row.actionId });
  }
  if (Number.isFinite(row.firstMs)) emit('seek-ms', row.firstMs);
}

function clearFocus() {
  emit('update:focusItem', null);
  emit('clear-focus');
}
</script>

<style scoped>
.cn-selection-detail {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: var(--f-sans);
  font-variant-numeric: tabular-nums;
}

.detail-topbar {
  display: flex;
  justify-content: flex-start;
}

.detail-back-btn {
  min-height: 24px;
  padding: 2px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--body);
  font-size: 11px;
  cursor: pointer;
}

.detail-back-btn:hover {
  border-color: var(--ink);
  color: var(--ink);
}

.detail-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--surface);
}

.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.detail-eyebrow {
  display: block;
  font-size: 11px;
  color: var(--muted);
}

.detail-card h4,
.detail-top-header h4 {
  margin: 2px 0 0;
  font-family: var(--f-display);
  font-size: 15px;
  color: var(--ink);
}

.detail-flavor {
  font-size: 11px;
  color: var(--muted);
}

.detail-time-mono {
  font-family: var(--f-mono);
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}

.detail-badge {
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  font-size: 11px;
  color: var(--ink);
  white-space: nowrap;
}

.detail-badge.is-focus {
  border-color: var(--focus);
  background: var(--focus-soft);
}

.detail-sub {
  margin: 0;
  font-size: 12px;
  color: var(--body);
  line-height: 1.45;
}

.detail-summary-box {
  margin: 0;
  padding: 6px 8px;
  border-radius: var(--r-btn);
  background: var(--panel);
  border: 1px solid var(--line);
  font-size: 12px;
  color: var(--ink);
}

.detail-alert {
  padding: 8px;
  border: 1px solid var(--mark);
  border-radius: var(--r-btn);
  background: var(--mark-soft);
  color: var(--mark-deep);
  font-size: 12px;
}

.detail-alert p {
  margin: 4px 0 0;
}

.detail-tri-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin: 0;
}

.detail-tri-metrics > div {
  padding: 6px 8px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
}

.detail-tri-metrics dt {
  font-size: 11px;
  color: var(--muted);
}

.detail-tri-metrics dd {
  margin: 2px 0 0;
  font-family: var(--f-mono);
  font-size: 13px;
  font-weight: 650;
  color: var(--ink);
}

.detail-section {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-top: 4px;
  border-top: 1px solid var(--line);
}

.detail-section-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
}

.detail-hit-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.hit-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font-size: 11px;
  cursor: pointer;
}

.hit-pill.is-active {
  border-color: var(--mark);
  background: var(--wash);
}

.crit-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--mark);
}

.detail-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-list-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--body);
}

.detail-trace-fold {
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--panel);
  font-size: 12px;
}

.detail-trace-fold summary {
  cursor: pointer;
  color: var(--ink);
  font-weight: 600;
  margin-bottom: 6px;
}

.detail-top {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detail-top-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.top-skill-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.top-skill-btn {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-btn);
  background: var(--surface);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.top-skill-btn:hover {
  border-color: var(--ink);
  background: var(--wash);
}

.top-skill-head {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
}

.top-skill-rank {
  color: var(--muted);
  font-family: var(--f-mono);
}

.top-skill-name {
  font-weight: 600;
  color: var(--ink);
}

.top-skill-actor {
  flex: 1;
  color: var(--muted);
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.top-skill-dmg {
  color: var(--ink);
}

.top-skill-pct {
  color: var(--muted);
  font-size: 11px;
}

.top-skill-bar-track {
  height: 4px;
  border-radius: 2px;
  background: var(--panel);
  overflow: hidden;
}

.top-skill-bar-fill {
  height: 100%;
  background: var(--focus);
}

.detail-status-summary {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--panel);
}

.status-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.status-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
}

.status-label {
  color: var(--muted);
}

.status-item.is-warn strong {
  color: var(--warn);
}

.detail-muted {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.mono {
  font-family: var(--f-mono);
}

.is-gain {
  color: var(--ok);
}

button:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}
</style>
