import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import { CN_CORE_BUFFS } from '../../domain/cnCoreBuffRegistry';
import { getCnPlanningPets } from '../../domain/cnPetPlanning';

const SUMMER_COURAGE_ELEMENT_ID = 109002157;
const SUMMER_BRAVE_SPEAR_SKILL_ID = 10900241;
const RAW_PROVIDER_ID_RE = /^(?:(?:hero|actor|kibo|pet|abyss)[:\-]\d+|pet:[^:]+:\d+|abyss:.*)$/i;
const DEVELOPER_PLACEHOLDER_SKILL_NAME_RE = /^(?:ski+l{1,2}|被动(?:技能)?$|重击\s*未蓄力$|\p{Nd}+$)/iu;
const CORE_BUFF_BY_ELEMENT_ID = new Map(CN_CORE_BUFFS.map(row => [Number(row.elementId), row]));

// Public-beta 3217420 derived action display names mirrored from cnHitProvenanceProjection.js.
// Pure presentation lookup; never mutates combat ids or blindly labels forms as "强化".
const PUBLIC_BETA_DERIVED_ACTION_NAMES = Object.freeze({
  10700210: Object.freeze({ familyName: '生花', standardName: '重击', shortName: 'H', forms: Object.freeze({ 1: '派生重击' }) }),
  10700310: Object.freeze({ familyName: '阿比快打', standardName: '重击', shortName: 'H', forms: Object.freeze({ 1: '重击第二型', 2: '重击第三型' }) }),
  10900143: Object.freeze({ familyName: '涌雷动之跃', standardName: '星鸣技追击', shortName: '追', forms: Object.freeze({ 0: '星鸣技追击' }) }),
  11100105: Object.freeze({ familyName: '疾风投羽', standardName: '普攻', shortName: '追', forms: Object.freeze({ 3: '追击第1段', 4: '追击第2段', 5: '追击第3段' }) }),
  11200210: Object.freeze({ familyName: '慈爱的惩戒', standardName: '重击', shortName: 'H', forms: Object.freeze({ 1: '派生重击', 3: '派生重击' }) }),
  19900101: Object.freeze({ familyName: '跃动之星', standardName: '普攻', shortName: '突', forms: Object.freeze({ 1: '突刺' }) }),
  19900110: Object.freeze({ familyName: '跃动之星', standardName: '重击', shortName: 'H', forms: Object.freeze({ 1: '派生重击' }) }),
  19900201: Object.freeze({ familyName: '跃动之星', standardName: '普攻', shortName: '突', forms: Object.freeze({ 1: '突刺' }) }),
  19900210: Object.freeze({ familyName: '跃动之星', standardName: '重击', shortName: 'H', forms: Object.freeze({ 1: '派生重击' }) }),
});

export function isCnDeveloperPlaceholderName(value) {
  const text = String(value ?? '').trim();
  return !text || DEVELOPER_PLACEHOLDER_SKILL_NAME_RE.test(text);
}

export function resolveCnPublicBetaDerivedActionLabel(action) {
  if (!action) return null;
  const controlId = Number(
    action.mainLifecycle?.controlId ??
    action.presentationHint?.controlId ??
    action.skillId ??
    NaN,
  );
  const formIndex = Number(
    action.mainLifecycle?.formIndex ??
    action.presentationHint?.formIndex ??
    NaN,
  );
  if (!Number.isSafeInteger(controlId) || !Number.isSafeInteger(formIndex)) return null;
  const entry = PUBLIC_BETA_DERIVED_ACTION_NAMES[controlId];
  const variantName = entry?.forms?.[formIndex] ?? null;
  if (!variantName) return null;
  return {
    controlId,
    formIndex,
    variantName,
    familyName: entry.familyName,
    standardName: entry.standardName,
    shortName: entry.shortName,
  };
}

const HANDOFF_BLOCKED_REASONS = new Set([
  'handoff-insufficient-sp',
  'switch-target-unavailable',
  'pet-instance-unavailable',
  'native-pet-sp-or-cooldown',
]);

const HANDOFF_UNVERIFIED_REASONS = new Set([
  'unverified-derived-handoff',
  'same-tick-trigger-order-unproven',
  'static-handoff-context-unverified',
  'static-handoff-effect-grade-unmeasured',
  'static-handoff-effect-sp-unproved',
  'static-handoff-ultimate-sp-unproved',
  'no-comparable-source-damage',
  'damage-evidence-unbound',
  'replay-evidence-unavailable',
  'candidate-replay-limit',
]);

export function getCnCoreBuffMeta(bar) {
  const id = Number(bar?.elementId);
  const row=Number.isSafeInteger(id)?CORE_BUFF_BY_ELEMENT_ID.get(id):null;
  return row&&(!row.sourceSnapshotId||row.sourceSnapshotId===bar.sourceSnapshotId)?row:null;
}

export function formatCnCoreBuffStackSummary(bar) {
  if (!bar) return '';
  const cap = Number.isSafeInteger(bar.stackCap)
    ? bar.stackCap
    : (Number.isSafeInteger(getCnCoreBuffMeta(bar)?.stackCap) ? getCnCoreBuffMeta(bar).stackCap : null);
  const current = Number.isFinite(bar.stacks) ? Math.max(0, Math.trunc(bar.stacks)) : null;
  const peak = Number.isFinite(bar.maxStacks) ? Math.max(0, Math.trunc(bar.maxStacks)) : current;
  if (cap != null) {
    if (peak != null && current != null && peak > current) {
      return `最高 ${peak}/${cap} 层`;
    }
    if (peak != null && peak > 0) {
      return `${peak}/${cap} 层`;
    }
    return `上限 ${cap} 层`;
  }
  if (peak != null && peak > 1) return `×${peak}`;
  return '';
}

export function formatCnHandoffPointLabel(point) {
  if (!point) return '';
  if (point.kind === 'effectSafe') return '保效果最佳衔接';
  if (point.kind === 'safe') return '不丢伤最佳衔接';
  if (point.kind === 'earliest') return '最早可断';
  if (point.kind === 'cooldownReady') return String(point.label || '冷却就绪');
  if (point.kind === 'switchHandoff') return String(point.label || '切人衔接');
  return String(point.label || '');
}

export function formatCnHandoffPreservedEffectsSummary(guide) {
  if (guide?.preservedEffects?.status !== 'preserved') return '';
  const effects = Array.isArray(guide.preservedEffects.effects) ? guide.preservedEffects.effects : [];
  if (!effects.length) return '';
  const names = [];
  const seen = new Set();
  const pushName = text => {
    if (!text || seen.has(text)) return;
    seen.add(text);
    names.push(text);
  };
  for (const eff of effects) {
    if (!eff) continue;
    const core = eff.elementId != null ? CORE_BUFF_BY_ELEMENT_ID.get(Number(eff.elementId)) : null;
    if (core?.label) {
      pushName(core.label);
    } else if (eff.kind === 'skill-qualification') {
      pushName('强化技能资格');
    } else if (eff.kind === 'resource') {
      pushName('技能资源');
    } else if (eff.kind === 'effect') {
      pushName('核心状态效果');
    }
  }
  return names.length ? `保留：${names.join('、')}` : '';
}

export function hasCnVerifiedEffectSafe(guide) {
  return Boolean(
    guide &&
    guide.preservedEffects?.status === 'preserved' &&
    Number.isFinite(guide.effectSafe?.inputAtMs)
  );
}

export function isCnHandoffBlockedGuide(guide) {
  if (!guide) return false;
  if (guide.status === 'blocked') return true;
  const reasons = Array.isArray(guide.reasons) ? guide.reasons : [];
  return reasons.some(reason => HANDOFF_BLOCKED_REASONS.has(reason));
}

export function isCnHandoffUnverifiedGuide(guide) {
  if (!guide) return false;
  if (isCnHandoffBlockedGuide(guide)) return false;
  if (Number.isFinite(guide.safe?.inputAtMs) || hasCnVerifiedEffectSafe(guide)) return false;
  if (guide.skipVerification === true || guide.reason === 'unverified-derived-handoff') return true;
  if (guide.status === 'candidate' || guide.status === 'unknown') return true;
  const reasons = Array.isArray(guide.reasons) ? guide.reasons : [];
  return reasons.some(reason => HANDOFF_UNVERIFIED_REASONS.has(reason));
}

export function classifyCnHandoffState(guide, snapped = null) {
  if (snapped && Number.isFinite(snapped.inputAtMs)) {
    const sec = `${(snapped.inputAtMs / 1000).toFixed(2)}s`;
    if (snapped.kind === 'safe') {
      return {
        state: 'safe',
        label: '不丢伤最佳衔接',
        badgeText: '不丢伤最佳衔接',
        bannerText: `◆ 不丢伤最佳衔接 · ${sec}`,
      };
    }
    if (snapped.kind === 'effectSafe') {
      return {
        state: 'effectSafe',
        label: '保效果最佳衔接',
        badgeText: '保效果最佳衔接',
        bannerText: `✦ 保效果最佳衔接 · ${sec}`,
      };
    }
    if (snapped.kind === 'cooldownReady') {
      const label = formatCnHandoffPointLabel(snapped) || '冷却就绪';
      return {
        state: 'cooldownReady',
        label,
        badgeText: label,
        bannerText: `⏱ ${label} · ${sec}`,
      };
    }
    if (snapped.kind === 'switchHandoff') {
      const label = formatCnHandoffPointLabel(snapped) || '切人衔接';
      return {
        state: 'switchHandoff',
        label,
        badgeText: label,
        bannerText: `⇄ ${label} · ${sec}`,
      };
    }
    if (snapped.kind === 'earliest') {
      return {
        state: 'earliest',
        label: '最早可断',
        badgeText: '最早可断 · 可能丢后端伤',
        bannerText: `▽ 最早可断 · ${sec} · 可能丢后端伤`,
      };
    }
    const label = formatCnHandoffPointLabel(snapped) || '衔接';
    return {
      state: 'sustained',
      label,
      badgeText: label,
      bannerText: `‖ ${label} · ${sec}`,
    };
  }
  if (isCnHandoffBlockedGuide(guide)) {
    const reasons = Array.isArray(guide?.reasons) ? guide.reasons : [];
    const detail = reasons.includes('handoff-insufficient-sp') || reasons.includes('native-pet-sp-or-cooldown')
      ? '资源不足'
      : '资源不足';
    return {
      state: 'blocked',
      label: detail,
      badgeText: detail,
      bannerText: `${detail} · 当前无法衔接该动作`,
    };
  }
  if (isCnHandoffUnverifiedGuide(guide)) {
    return {
      state: 'unverified',
      label: '自然结束 · 保伤待核',
      badgeText: '自然结束 · 保伤待核',
      bannerText: '自然结束 · 保伤待核',
    };
  }
  return {
    state: '',
    label: '',
    badgeText: '',
    bannerText: '',
  };
}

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

export function resolveCnBuffEffectiveProvider(
  bar,
  { actors = [], kibos = [], report = null, actions = [], allBars = [] } = {},
) {
  const coreMeta = getCnCoreBuffMeta(bar);
  if (coreMeta?.inheritsOnSwitch) {
    const ownerHeroId = Number(coreMeta.characterId);
    const targetHeroId = normalizeHeroNumericId(bar?.targetId ?? bar?.ownerActorId);
    if (Number.isSafeInteger(ownerHeroId) && targetHeroId != null && targetHeroId !== ownerHeroId) {
      const explicitMatchesOwner =
        bar?.inheritedOnSwitch === true ||
        normalizeHeroNumericId(bar?.providerKey) === ownerHeroId ||
        normalizeHeroNumericId(bar?.sourceActorId) === ownerHeroId;

      let verifiedInheritance = explicitMatchesOwner;
      if (!verifiedInheritance && bar?.actionId) {
        const candidateActions = [
          ...(Array.isArray(report?.actions) ? report.actions : []),
          ...(Array.isArray(actions) ? actions : []),
        ];
        const sourceAction = candidateActions.find(a => a && a.id === bar.actionId);
        const sourceActionOwner = sourceAction
          ? normalizeHeroNumericId(sourceAction.actorId ?? sourceAction.actorCharacterId)
          : null;
        if (sourceActionOwner === ownerHeroId) {
          const barStartMs = Number(bar.startMs);
          const switchRequests = [
            ...(Array.isArray(report?.teamSwitches?.requests) ? report.teamSwitches.requests : []),
            ...(Array.isArray(report?.playerSwitchState?.requests) ? report.playerSwitchState.requests : []),
          ];
          const hasSwitchReceipt = Number.isFinite(barStartMs) && (
            switchRequests.some(req =>
              req &&
              req.accepted !== false &&
              normalizeHeroNumericId(req.targetActorId ?? req.targetCharacterId) === targetHeroId &&
              Number(req.timeMs) === barStartMs,
            ) ||
            candidateActions.some(a =>
              a?.type === 'switch' &&
              normalizeHeroNumericId(a.targetActorId ?? a.targetCharacterId) === targetHeroId &&
              Number(a.startMs) === barStartMs,
            )
          );
          const candidateBars = [
            ...(Array.isArray(allBars) ? allBars : []),
            ...(Array.isArray(report?.timelineOverlays?.buffBars) ? report.timelineOverlays.buffBars : []),
          ];
          const hasOwnerBar = candidateBars.some(other =>
            other &&
            other !== bar &&
            Number(other.elementId) === Number(bar.elementId) &&
            normalizeHeroNumericId(other.targetId ?? other.ownerActorId) === ownerHeroId &&
            (
              other.actionId === bar.actionId ||
              (Number.isFinite(barStartMs) && Number(other.startMs) <= barStartMs && Number(other.endMs) >= barStartMs)
            ),
          );
          if (hasSwitchReceipt || hasOwnerBar) {
            verifiedInheritance = true;
          }
        }
      }

      if (verifiedInheritance) {
        const ownerProviderKey = `hero:${ownerHeroId}`;
        return {
          providerKey: ownerProviderKey,
          providerName: resolveHeroDisplayName(ownerProviderKey, { actors, report }),
          inheritedOnSwitch: true,
        };
      }
    }
  }
  return {
    providerKey: bar?.providerKey ?? null,
    providerName: resolveCnBuffProviderName(bar, { actors, kibos, report }),
    inheritedOnSwitch: false,
  };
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
