import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { getCnPlanningPets } from '../../domain/cnPetPlanning';

const SUMMER_COURAGE_ELEMENT_ID = 109002157;
const SUMMER_BRAVE_SPEAR_SKILL_ID = 10900241;
const RAW_PROVIDER_ID_RE = /^(?:(?:hero|actor|kibo|pet|abyss)[:\-]\d+|pet:[^:]+:\d+|abyss:.*)$/i;

function normalizeHeroNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const m = /^(?:actor-|hero:|hero-)?(\d+)$/i.exec(String(raw ?? '').trim());
  return m ? Number(m[1]) : null;
}

function parsePetNumericId(raw) {
  if (Number.isSafeInteger(raw)) return raw;
  const str = String(raw ?? '').trim();
  const kiboMatch = /^kibo:(\d+)$/i.exec(str);
  if (kiboMatch) return Number(kiboMatch[1]);
  const petInstMatch = /^pet:[^:]+:(\d+)$/i.exec(str);
  if (petInstMatch) return Number(petInstMatch[1]);
  return null;
}

function resolvePetDisplayName(rawKey, { kibos = [], report = null } = {}) {
  const petId = parsePetNumericId(rawKey);
  const str = String(rawKey ?? '').trim();
  const fromReport = (report?.nativePets?.instances ?? []).find(
    p => (str && p?.instanceId === str) || (petId != null && Number(p?.petId) === petId),
  );
  if (fromReport?.name) return fromReport.name;
  if (petId != null) {
    const fromKibos = (Array.isArray(kibos) ? kibos : []).find(
      k => Number(k?.id ?? k?.petId) === petId,
    );
    if (fromKibos?.name) return fromKibos.name;
    for (const catalog of CN_PLANNING_CATALOGS ?? []) {
      const catPet = getCnPlanningPets(catalog?.sourceSnapshotId).find(p => Number(p?.id) === petId);
      if (catPet?.name) return catPet.name;
    }
  }
  return '未知奇波';
}

function resolveHeroDisplayName(rawKey, { actors = [], report = null } = {}) {
  const heroId = normalizeHeroNumericId(rawKey);
  const str = String(rawKey ?? '').trim();
  for (const a of Array.isArray(actors) ? actors : []) {
    const candidateRaw = a?.actorId ?? a?.characterId ?? a?.id;
    const candidateId = normalizeHeroNumericId(candidateRaw);
    if ((heroId != null && candidateId === heroId) || (str && String(candidateRaw ?? '').trim() === str)) {
      const name = a?.displayName ?? a?.name;
      if (name) return name;
    }
  }
  const roster = report?.playerSwitchState?.roster ?? [];
  const fromRoster = roster.find(row => {
    const rowRaw = row?.actorId ?? row?.characterId;
    return (heroId != null && normalizeHeroNumericId(rowRaw) === heroId) || (str && String(rowRaw ?? '').trim() === str);
  });
  if (fromRoster?.displayName ?? fromRoster?.name) return fromRoster.displayName ?? fromRoster.name;
  const fromPassive = (report?.passiveStartup ?? []).find(
    row => heroId != null && normalizeHeroNumericId(row?.actorId ?? row?.characterId) === heroId,
  );
  if (fromPassive?.characterName) return fromPassive.characterName;
  if (heroId != null) {
    for (const catalog of CN_PLANNING_CATALOGS ?? []) {
      const catHero = (catalog?.characters ?? []).find(c => normalizeHeroNumericId(c?.characterId) === heroId);
      if (catHero?.name) return catHero.name;
    }
  }
  return '未知角色';
}

function resolveAbyssDisplayName(rawKey, { report = null } = {}) {
  const roomId = String(rawKey ?? '').replace(/^abyss:/i, '').trim();
  const abyss = report?.targetEnemyPreset?.abyss;
  if (abyss?.name) return roomId && roomId !== 'unknown' ? `${abyss.name} (#${roomId})` : abyss.name;
  if (abyss?.environmentName) {
    return roomId && roomId !== 'unknown' ? `${abyss.environmentName} (#${roomId})` : abyss.environmentName;
  }
  return '深渊环境';
}

export function resolveCnBuffProviderName(bar, { actors = [], kibos = [], report = null } = {}) {
  const explicitLabel = String(bar?.providerLabel ?? '').trim();
  if (explicitLabel && !RAW_PROVIDER_ID_RE.test(explicitLabel)) {
    return explicitLabel;
  }
  const rawKey = String(bar?.providerKey ?? bar?.sourceActorId ?? '').trim();
  if (!rawKey) return '未知来源';
  if (/^(?:kibo:|pet:)/i.test(rawKey)) {
    return resolvePetDisplayName(rawKey, { kibos, report });
  }
  if (/^abyss:/i.test(rawKey)) {
    return resolveAbyssDisplayName(rawKey, { report });
  }
  if (/^(?:hero|actor)[:\-]\d+$/i.test(rawKey)) {
    return resolveHeroDisplayName(rawKey, { actors, report });
  }
  if (rawKey === 'enemy') {
    return report?.targetEnemyPreset?.name ?? '敌方目标';
  }
  if (RAW_PROVIDER_ID_RE.test(rawKey)) {
    return '未知来源';
  }
  return rawKey;
}

function sameBuffIdentity(a, b) {
  if (!a || !b) return false;
  if (a.elementId != null && b.elementId != null) {
    return Number(a.elementId) === Number(b.elementId);
  }
  if (a.instanceKey && b.instanceKey) {
    return a.instanceKey === b.instanceKey;
  }
  if (a.effectId && b.effectId) {
    return a.effectId === b.effectId;
  }
  return false;
}

export function isCnBuffReappliedAtEnd(bar, allBars = []) {
  if (!bar || !Array.isArray(allBars) || !allBars.length) return false;
  const endMs = Number(bar.endMs);
  if (!Number.isFinite(endMs)) return false;
  const targetKind = bar.targetKind ?? 'hero';
  const targetId = bar.targetId ?? bar.ownerActorId ?? null;
  if (!targetId) return false;
  return allBars.some(other => {
    if (!other || other === bar) return false;
    if (bar.id && other.id && other.id === bar.id) return false;
    if ((other.targetKind ?? 'hero') !== targetKind) return false;
    const otherTarget = other.targetId ?? other.ownerActorId ?? null;
    if (otherTarget !== targetId) return false;
    if (!sameBuffIdentity(bar, other)) return false;
    const nextStart = Number(other.startMs);
    return Number.isFinite(nextStart) && nextStart === endMs;
  });
}

export function hasVerifiedSummerBraveSpearConsumption(bar, { report = null, actions = [] } = {}) {
  if (!bar || Number(bar.elementId) !== SUMMER_COURAGE_ELEMENT_ID) return false;
  const endMs = Number(bar.endMs);
  if (!Number.isFinite(endMs)) return false;
  const actorId = bar.targetId ?? bar.ownerActorId ?? null;
  if (!actorId) return false;

  const lifecycles = Array.isArray(report?.mainSkillLifecycles) ? report.mainSkillLifecycles : [];
  if (lifecycles.length) {
    const reportActionsById = new Map(
      (Array.isArray(report?.actions) ? report.actions : []).map(row => [row.id, row]),
    );
    const matched = lifecycles.some(life => {
      if (!life) return false;
      const reportAction = reportActionsById.get(life.actionId);
      const lifeActorId = life.actorId ?? reportAction?.actorId ?? null;
      if (lifeActorId !== actorId) return false;
      const skillMatch =
        Number(life.controlId) === SUMMER_BRAVE_SPEAR_SKILL_ID ||
        Number(life.skillId) === SUMMER_BRAVE_SPEAR_SKILL_ID ||
        Number(reportAction?.skillId) === SUMMER_BRAVE_SPEAR_SKILL_ID;
      if (!skillMatch || !(Number(life.formIndex) >= 1)) return false;
      const startedAtMs = Number(life.startedAtMs ?? reportAction?.startMs);
      return Number.isFinite(startedAtMs) && startedAtMs === endMs;
    });
    if (matched) return true;
  }

  const list = Array.isArray(actions) ? actions : [];
  return list.some(action => {
    if (!action) return false;
    const actActor = action.actorId ?? (action.actorCharacterId != null ? `actor-${action.actorCharacterId}` : null);
    if (actActor !== actorId) return false;
    if (
      action.compoundHandoff &&
      Number(action.compoundHandoff.tailFormIndex) >= 1 &&
      Number.isFinite(Number(action.startMs)) &&
      Number.isFinite(Number(action.compoundHandoff.tailStartDeltaMs))
    ) {
      return Number(action.startMs) + Number(action.compoundHandoff.tailStartDeltaMs) === endMs;
    }
    return (
      Number(action.skillId) === SUMMER_BRAVE_SPEAR_SKILL_ID &&
      Number(action.mainLifecycle?.formIndex) >= 1 &&
      Number(action.startMs) === endMs
    );
  });
}

export function resolveCnBuffEndReason(bar, { reason = null, allBars = [], report = null, actions = [] } = {}) {
  const resolvedReason = reason ?? bar?.endReason ?? bar?.reason ?? null;
  if (resolvedReason === 'expiry' || resolvedReason === 'expire') {
    return { kind: 'expiry', label: '自然到期' };
  }
  if (resolvedReason === 'observation-end' || resolvedReason === 'end-of-axis') {
    return { kind: 'observation-end', label: '观察结束' };
  }
  if (resolvedReason === 'remove' || resolvedReason === 'dispel') {
    const candidates = [
      ...(Array.isArray(allBars) ? allBars : []),
      ...(Array.isArray(report?.timelineOverlays?.buffBars) ? report.timelineOverlays.buffBars : []),
    ];
    if (bar?.endReasonKind === 'reapplied' || isCnBuffReappliedAtEnd(bar, candidates)) {
      return { kind: 'reapplied', label: '重挂刷新' };
    }
    if (Number(bar?.elementId) === SUMMER_COURAGE_ELEMENT_ID) {
      if (
        bar?.endReasonKind === 'consumed-brave-spear' ||
        hasVerifiedSummerBraveSpearConsumption(bar, { report, actions })
      ) {
        return { kind: 'consumed-brave-spear', label: '满蓄力投枪消耗' };
      }
    }
    return { kind: 'remove', label: '提前清除' };
  }
  return { kind: '', label: '' };
}
