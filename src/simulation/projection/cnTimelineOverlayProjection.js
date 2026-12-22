import { AZPR_PC_DEFAULT_INPUT_PROFILE } from '../../domain/azprInputCommandProfile';
import { compareSourceSequencePaths } from '../../domain/actionSourceSequence';
import { describeCnNativeProperty, formatCnNativePropertyDelta } from '../../data/cnBattlePropertyDisplay';
import { normalizeCnHeroId, parseCnPetInstanceId } from './cnDamageAttribution';
import { getCnHeroSpecialResources } from '../../domain/cnHeroSpecialResources';
import { getCnCoreBuff } from '../../domain/cnCoreBuffRegistry';

const compareEventOrder = (a, b) =>
  (a.timeMs ?? 0) - (b.timeMs ?? 0) ||
  compareSourceSequencePaths(a.sourceSequencePath ?? [], b.sourceSequencePath ?? []);

const isMarkProxy = effectId =>
  /^cn-mark:[^:]+:(?:holding|consumed(?::|$))/.test(String(effectId ?? ''));

const PRESENTATION_NOISE_RE = /(?:手柄震动|震动反馈|受击震动|屏幕震动|震动|镜头|相机|特效表现|表现特效|画面反馈|受击表现|音效)/u;
const MECHANICAL_PREFIX_RE = /^(?:【通用】\s*|(?:专属特性|固有特性|被动特性)[-_—:\s]+)+/u;
const MECHANICAL_SUFFIX_RE = /(?:[-_—:\s]*(?:主控角色BUFF|主控角色Buff|主控角色|全队BUFF|奇波BUFF|角色BUFF|固定位置参考)|（(?:固定位置参考|主控角色BUFF|主控角色)）|\((?:固定位置参考|主控角色BUFF|主控角色)\))+$/iu;
const LEADING_INTERNAL_CODE_RE = /^(?:\[\d+\]|\d{4,}[-_:\s]+)(?=\D)/u;
const INTERNAL_PLACEHOLDER_LABEL_RE = /^(?:未命名状态|受击标记|命中标记|受击反馈|触发占位|cn-[a-z0-9_:-]+|\d+)$/iu;
const INTERNAL_ENEMY_DISPLACEMENT_RE = /(?:目标位移|固定位置参考)/u;
const INTERNAL_CONTROL_STATE_RE = /(?:无敌状态|免疫伤害|免疫控制|霸体|打断优先级|受击硬直|手柄震动)/u;
const INTERRUPT_PRIORITY_ATTR_ID = 113;

function cleanOverlayLabel(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '未命名状态';
  if (INTERNAL_PLACEHOLDER_LABEL_RE.test(text)) return text;
  let cleaned = text.replace(MECHANICAL_PREFIX_RE, '').trim();
  cleaned = cleaned.replace(LEADING_INTERNAL_CODE_RE, '').trim();
  cleaned = cleaned.replace(MECHANICAL_SUFFIX_RE, '').trim();
  cleaned = cleaned.replace(/^[-_—:\s]+|[-_—:\s]+$/g, '').trim();
  return cleaned || text;
}

function getNonZeroModifiers(modifiers) {
  return Array.isArray(modifiers)
    ? modifiers.filter(m => Number.isFinite(m?.valueRaw) && m.valueRaw !== 0)
    : [];
}

function hasNonZeroModifiers(modifiers) {
  return getNonZeroModifiers(modifiers).length > 0;
}

function isInternalControlState({ rawLabel, cleanedLabel, effectSummary, modifiers, effectId, elementId, targetKind }) {
  const nonZero = getNonZeroModifiers(modifiers);
  if (nonZero.length > 0) {
    return nonZero.every(m => Number(m?.attributeId) === INTERRUPT_PRIORITY_ATTR_ID);
  }
  const sourceId = String(effectId ?? '');
  if (targetKind === 'hero' && sourceId.startsWith('cn-native-counter:')) return true;
  if (targetKind === 'enemy' && sourceId.startsWith('cn-mark-container:') &&
      (/^[1-9]99$/.test(String(elementId ?? '')) || sourceId.includes(':consume-pack:'))) return true;
  const combined = `${rawLabel ?? ''} ${cleanedLabel ?? ''} ${effectSummary ?? ''}`;
  return INTERNAL_CONTROL_STATE_RE.test(combined);
}

function isNonCombatPresentationNoise({ rawLabel, effectId, modifiers }) {
  if (hasNonZeroModifiers(modifiers)) return false;
  if (String(effectId ?? '').startsWith('cn-presentation:')) return true;
  return PRESENTATION_NOISE_RE.test(String(rawLabel ?? ''));
}

function isInternalEnemyPlaceholderDebuff({ rawLabel, cleanedLabel, effectId, modifiers, durationMs, isMarkContainer }) {
  if (hasNonZeroModifiers(modifiers)) return false;
  if (isMarkContainer || String(effectId ?? '').startsWith('cn-mark-container:')) return false;
  if (
    INTERNAL_PLACEHOLDER_LABEL_RE.test(cleanedLabel) ||
    INTERNAL_PLACEHOLDER_LABEL_RE.test(String(rawLabel ?? '').trim()) ||
    INTERNAL_ENEMY_DISPLACEMENT_RE.test(cleanedLabel) ||
    INTERNAL_ENEMY_DISPLACEMENT_RE.test(String(rawLabel ?? '').trim())
  ) {
    return true;
  }
  return durationMs === 0;
}

function mergeAdjacentEnemyDebuffs(bars, maxGapMs = 200) {
  if (!bars.length) return [];
  const sorted = [...bars].sort(
    (a, b) =>
      String(a.targetId ?? '').localeCompare(String(b.targetId ?? '')) ||
      String(a.effectId ?? a.label ?? '').localeCompare(String(b.effectId ?? b.label ?? '')) ||
      String(a.label ?? '').localeCompare(String(b.label ?? '')) ||
      a.startMs - b.startMs ||
      a.endMs - b.endMs,
  );
  const merged = [];
  for (const bar of sorted) {
    const prev = merged.length ? merged[merged.length - 1] : null;
    const sameIdentity = prev &&
      (prev.targetId ?? '') === (bar.targetId ?? '') &&
      (prev.effectId ?? prev.label) === (bar.effectId ?? bar.label) &&
      prev.label === bar.label;
    if (sameIdentity && bar.startMs <= prev.endMs + maxGapMs) {
      const prevEnd = prev.endMs;
      const nextEnd = Math.max(prevEnd, bar.endMs);
      const refreshes = new Set([
        ...(prev.refreshTimesMs ?? []),
        ...(bar.refreshTimesMs ?? []),
      ]);
      if (bar.startMs > prev.startMs) refreshes.add(bar.startMs);
      prev.endMs = nextEnd;
      prev.durationMs = Math.max(0, nextEnd - prev.startMs);
      prev.stacks = Math.max(prev.stacks ?? 1, bar.stacks ?? 1);
      prev.maxStacks = Math.max(prev.maxStacks ?? 1, bar.maxStacks ?? 1);
      prev.refreshTimesMs = [...refreshes].sort((x, y) => x - y);
      if (bar.endMs >= prevEnd) prev.endReason = bar.endReason;
      if ((!prev.hasDirectAttributeModifiers || prev.effectSummary === prev.label) && bar.hasDirectAttributeModifiers && bar.effectSummary) {
        prev.effectSummary = bar.effectSummary;
        prev.hasDirectAttributeModifiers = true;
      }
      if (!prev.actionId && bar.actionId) prev.actionId = bar.actionId;
      if (!prev.sourceSkillId && bar.sourceSkillId != null) prev.sourceSkillId = bar.sourceSkillId;
      if (!prev.sourceItemName && bar.sourceItemName) prev.sourceItemName = bar.sourceItemName;
      if (prev.sourceKind === 'unknown' && bar.sourceKind && bar.sourceKind !== 'unknown') {
        prev.sourceKind = bar.sourceKind;
        prev.sourceKindLabel = bar.sourceKindLabel;
      }
      prev.isDebuff = Boolean(prev.isDebuff || bar.isDebuff);
      prev.isInternalControl = Boolean(prev.isInternalControl && bar.isInternalControl);
      if (!prev.rawLabel && bar.rawLabel) prev.rawLabel = bar.rawLabel;
      continue;
    }
    merged.push({ ...bar, refreshTimesMs: [...(bar.refreshTimesMs ?? [])] });
  }
  return merged;
}

const STACK_ELEMENT_ID_BY_NAME = Object.freeze({
  fire: 150,
  thunder: 250,
  ice: 350,
  dark: 450,
  wood: 550,
  earth: 650,
  wind: 750,
  water: 850,
  light: 950,
});
const STACK_NAME_BY_ELEMENT_ID = Object.freeze(
  Object.fromEntries(Object.entries(STACK_ELEMENT_ID_BY_NAME).map(([name, id]) => [id, name])),
);

function formatModifiersSummary(modifiers, fallbackLabel) {
  if (!Array.isArray(modifiers) || !modifiers.length) return fallbackLabel ?? '';
  const parts = [];
  for (const m of modifiers) {
    if (!Number.isFinite(m?.attributeId) || !Number.isFinite(m?.valueRaw) || m.valueRaw === 0) continue;
    const calcType = m.bucket === 'dynamicPercent' ? 2 : 1;
    const name = describeCnNativeProperty({ attributeId: m.attributeId, calculateType: calcType });
    const delta = formatCnNativePropertyDelta({ attributeId: m.attributeId, calculateType: calcType, valueRaw: m.valueRaw });
    parts.push(`${name} ${delta}`);
  }
  return parts.length ? parts.join(' · ') : (fallbackLabel ?? '');
}

const SOURCE_KIND_LABELS = Object.freeze({
  skill: '角色技能',
  'kibo-passive': '奇波被动',
  'kibo-skill': '奇波技能',
  soulessence: '灵子效果',
  'equipment-set': '装备套装',
  'equipment-grade': '装备词条',
  abyss: '深渊环境',
  unknown: '战斗状态',
});

function resolveOverlayCategoryAndProvider({ event, loadoutMatch, timelineEv, targetKind, petByInstanceId, actionById, roomId, report, rawLabel, cleanedLabel }) {
  const id = String(event.effectId ?? '');
  const si = {
    ...(timelineEv?.sourceIdentity ?? {}),
    ...(loadoutMatch?.sourceIdentity ?? {}),
    ...(event.sourceIdentity ?? {}),
  };
  const tags = Array.isArray(timelineEv?.tags) ? timelineEv.tags : (Array.isArray(event.tags) ? event.tags : []);
  const petInstId = si.nativePetInstanceId ??
    (typeof event.sourceActorId === 'string' && event.sourceActorId.startsWith('pet:') ? event.sourceActorId : null) ??
    (typeof event.targetId === 'string' && event.targetId.startsWith('pet:') ? event.targetId : null);
  const petInfo = petInstId ? (petByInstanceId.get(petInstId) ?? parseCnPetInstanceId(petInstId)) : null;

  const actionId = event.actionId ?? si.sourceActionId ?? loadoutMatch?.actionId ?? timelineEv?.actionId ?? null;
  const action = actionId != null ? (actionById?.get(actionId) ?? null) : null;
  const sourceSkillId = si.sourceSkillId ??
    si.effectSkillId ??
    si.skillId ??
    event.skillId ??
    loadoutMatch?.sourceSkillId ??
    loadoutMatch?.sourceIdentity?.sourceSkillId ??
    loadoutMatch?.sourceIdentity?.skillId ??
    action?.skillId ??
    null;

  let providerKey = null;
  if (id.startsWith('abyss:') || id.startsWith('abyss-entry:') || si.roomId != null) {
    providerKey = `abyss:${si.roomId ?? roomId ?? 'unknown'}`;
  } else if (petInfo?.petId != null) {
    providerKey = `kibo:${petInfo.petId}`;
  } else {
    const petMatch = /^(?:cn-pet-passive|kibo-passive):(\d+)/.exec(id);
    if (petMatch) {
      providerKey = `kibo:${Number(petMatch[1])}`;
    } else if (event.sourceKiboId != null || timelineEv?.sourceKiboId != null) {
      providerKey = `kibo:${event.sourceKiboId ?? timelineEv.sourceKiboId}`;
    } else {
      const heroId = normalizeCnHeroId(
        event.sourceActorId ?? si.sourceActorId ?? event.actorId ?? action?.actorId ?? (targetKind === 'hero' ? event.targetId : null),
      );
      if (heroId != null) providerKey = `hero:${heroId}`;
    }
  }

  let category;
  if (targetKind === 'enemy') {
    category = 'debuff';
  } else if (id.startsWith('abyss:') || id.startsWith('abyss-entry:') || si.roomId != null) {
    category = 'env';
  } else if (petInfo?.petId != null || /^(?:cn-pet-passive|kibo-passive):/.test(id) || id.startsWith('cn-pet-') || event.sourceKiboId != null) {
    category = 'kibo';
  } else if (loadoutMatch || id.startsWith('cn-equipment:') || id.startsWith('soulessence:') || id.startsWith('set-skill:') || si.nativeLoadoutPolicy || si.soulEssenceId != null || event.sourceSoulEssenceId != null) {
    category = 'loadout';
  } else {
    category = 'self';
  }

  const labelText = String(rawLabel ?? '');
  const loadoutNameText = String(loadoutMatch?.effectName ?? '');
  let sourceKind = 'unknown';
  if (id.startsWith('abyss:') || id.startsWith('abyss-entry:') || si.roomId != null) {
    sourceKind = 'abyss';
  } else if (
    id.startsWith('soulessence:') ||
    si.soulEssenceId != null ||
    event.sourceSoulEssenceId != null ||
    timelineEv?.sourceSoulEssenceId != null ||
    tags.includes('soulessence-effect')
  ) {
    sourceKind = 'soulessence';
  } else if (
    /^(?:cn-pet-passive|kibo-passive):/.test(id) ||
    ((petInfo?.petId != null || event.sourceKiboId != null) && !si.nativePetCastId && actionId == null)
  ) {
    sourceKind = 'kibo-passive';
  } else if (
    petInfo?.petId != null ||
    id.startsWith('cn-pet-') ||
    si.nativePetCastId != null ||
    event.sourceKiboId != null ||
    timelineEv?.sourceKiboId != null
  ) {
    sourceKind = 'kibo-skill';
  } else if (
    si.skillEntryId != null ||
    /^品阶词条/.test(labelText) ||
    /^品阶词条/.test(loadoutNameText)
  ) {
    sourceKind = 'equipment-grade';
  } else if (
    id.startsWith('set-skill:') ||
    si.setId != null ||
    /^四件套/.test(labelText) ||
    /^四件套/.test(loadoutNameText) ||
    id.startsWith('cn-equipment:') ||
    si.nativeLoadoutPolicy != null ||
    Boolean(loadoutMatch)
  ) {
    sourceKind = 'equipment-set';
  } else if (
    sourceSkillId != null ||
    actionId != null ||
    normalizeCnHeroId(event.sourceActorId ?? si.sourceActorId ?? event.actorId ?? action?.actorId) != null ||
    id.startsWith('cn-native-counter:') ||
    id.startsWith('cn-mark-container:')
  ) {
    sourceKind = 'skill';
  }

  const sourceKindLabel = SOURCE_KIND_LABELS[sourceKind] ?? SOURCE_KIND_LABELS.unknown;
  let sourceItemName = si.sourceItemName ?? si.soulEssenceName ?? si.setName ?? loadoutMatch?.effectName ?? null;
  if (!sourceItemName) {
    if (sourceKind === 'abyss') {
      sourceItemName = report?.targetEnemyPreset?.abyss?.name ??
        report?.targetEnemyPreset?.abyss?.environmentName ??
        (rawLabel && rawLabel !== event.effectId ? cleanedLabel : null);
    } else if (sourceKind === 'kibo-passive' || sourceKind === 'kibo-skill') {
      sourceItemName = petInfo?.name ?? (rawLabel && rawLabel !== event.effectId ? cleanedLabel : null);
    } else if (rawLabel && rawLabel !== event.effectId) {
      sourceItemName = cleanedLabel;
    }
  }

  return {
    category,
    providerKey,
    sourceKind,
    sourceKindLabel,
    sourceSkillId,
    sourceItemName,
    actionId,
    isDebuff: Boolean(targetKind === 'enemy' || category === 'debuff'),
  };
}

function assignGreedySubRows(bars) {
  const sorted = [...bars].sort((a, b) => a.startMs - b.startMs ||
    Number(Boolean(b.isStance)) - Number(Boolean(a.isStance)) || a.endMs - b.endMs || a.id.localeCompare(b.id));
  const laneEnds = [];
  for (const bar of sorted) {
    let assigned = -1;
    for (let row = 0; row < laneEnds.length; row++) {
      if (laneEnds[row] <= bar.startMs) {
        assigned = row;
        laneEnds[row] = bar.endMs;
        break;
      }
    }
    if (assigned === -1) {
      assigned = laneEnds.length;
      laneEnds.push(bar.endMs);
    }
    bar.subRow = assigned;
  }
  return sorted;
}

function resolveCoreBuffEvent(event, actionById, sourceSnapshotId) {
  const sourceAction = actionById.get(event.actionId);
  return getCnCoreBuff({
    characterId: normalizeCnHeroId(event.targetId),
    sourceCharacterId: normalizeCnHeroId(sourceAction?.actorId ?? event.sourceActorId ?? event.actorId),
    sourceSkillId: !event.sourceActorId || event.sourceActorId === sourceAction?.actorId ? sourceAction?.skillId : null,
    sourceAsset: event.sourceIdentity?.asset,
    elementId: event.elementId ?? event.sourceIdentity?.elementConfigId ?? null,
    effectId: event.effectId,
    sourceSnapshotId,
  });
}

function projectSharedBuffSourceBars(bar, coreBuff, events, actionById, sourceSnapshotId) {
  const segments = [];
  let active = bar;
  for (const event of events) {
    if (event.operation !== 'refresh' || !Number.isFinite(event.timeMs) ||
        event.timeMs < active.startMs || event.timeMs >= bar.endMs ||
        event.targetId !== bar.targetId || !event.sourceActorId || resolveCoreBuffEvent(event, actionById, sourceSnapshotId) !== coreBuff) continue;
    const action = actionById.get(event.actionId);
    if (action.actorId === active.sourceActorId && action.skillId === active.sourceSkillId) continue;
    if (event.timeMs > active.startMs) {
      // Close the display segment at the refresh. The native instance remains active.
      segments.push({
        ...active,
        endMs: event.timeMs,
        durationMs: event.timeMs - active.startMs,
        endReason: 'remove',
        endReasonKind: 'reapplied',
      });
    }
    active = {
      ...bar,
      id: segments.length ? `${bar.id}:source:${segments.length}` : bar.id,
      startMs: event.timeMs,
      durationMs: bar.endMs - event.timeMs,
      sourceActorId: action.actorId,
      actionId: action.id,
      sourceSkillId: action.skillId,
      providerKey: `hero:${normalizeCnHeroId(action.actorId)}`,
    };
  }
  if (active === bar) return [bar];
  segments.push(active);
  return segments.map((segment, index) => ({
    ...segment,
    sourceSegmentIndex: index,
    refreshTimesMs: bar.refreshTimesMs.filter(ms =>
      ms >= segment.startMs && (ms < segment.endMs || index === segments.length - 1 && ms === segment.endMs)),
  }));
}

function projectBuffAndDebuffBars(report, observationEndMs, extra = {}) {
  const petByInstanceId = new Map((report?.nativePets?.instances ?? []).map(inst => [inst.instanceId, inst]));
  const actionById = new Map((report?.actions ?? []).map(a => [a.id, a]));
  const roomId = report?.targetEnemyPreset?.abyss?.roomId ?? null;
  const loadoutEvents = report?.effects?.loadoutLifecycle ?? [];
  const specialResourceBars = new Set((report?.specialResources ?? []).map(row => `${row.actorId}|${row.elementId}`));
  const isSpecialResourceBar = ev => {
    if (!specialResourceBars.size) return false;
    // A layer event may identify the gain instruction, not its target Buff.
    const elementId = /^cn-native-counter:.*\/ast_(\d+)\.asset\|0$/.exec(ev.effectId ?? '')?.[1] ??
      ev.sourceIdentity?.elementConfigId ?? ev.elementId;
    return specialResourceBars.has(`${ev.targetId}|${elementId}`);
  };
  const loadoutByKey = new Map();
  for (const ev of loadoutEvents) {
    if (ev.eventId) loadoutByKey.set(`id:${ev.eventId}`, ev);
    loadoutByKey.set(`${ev.targetId ?? ''}|${ev.effectId ?? ''}|${ev.timeMs ?? 0}`, ev);
  }
  const timelineEvByKey = new Map();
  const timelineModByKey = new Map();
  for (const ev of extra?.effectTimeline?.events ?? []) {
    if (!ev) continue;
    if (ev.eventId) timelineEvByKey.set(`id:${ev.eventId}`, ev);
    timelineEvByKey.set(`${ev.targetId ?? ''}|${ev.effectId ?? ''}|${ev.timeMs ?? 0}`, ev);
    if (!ev.modifiers?.length) continue;
    if (ev.eventId) timelineModByKey.set(`id:${ev.eventId}`, ev.modifiers);
    timelineModByKey.set(`${ev.targetId ?? ''}|${ev.effectId ?? ''}|${ev.timeMs ?? 0}`, ev.modifiers);
  }

  const rawEvents = [];
  const seenKeys = new Set();
  const seenMarkContainerKeys = new Set();
  for (const ev of report?.effects?.buffLifecycles ?? []) {
    if (!ev || isMarkProxy(ev.effectId) || isSpecialResourceBar(ev)) continue;
    rawEvents.push(ev);
    if (ev.eventId) seenKeys.add(`id:${ev.eventId}`);
    seenKeys.add(`${ev.targetId ?? ''}|${ev.effectId ?? ''}|${ev.timeMs ?? 0}`);
    if (String(ev.effectId ?? '').startsWith('cn-mark-container:')) {
      seenMarkContainerKeys.add(`${ev.targetId ?? ''}|${ev.elementId ?? ''}|${ev.timeMs ?? 0}`);
    }
  }

  // Also absorb standalone loadoutLifecycle events when buffLifecycles wasn't populated (e.g. unit fixtures).
  const fallbackSeq = new Map();
  for (const ev of loadoutEvents) {
    if (!ev || isMarkProxy(ev.effectId) || isSpecialResourceBar(ev)) continue;
    const byId = ev.eventId && seenKeys.has(`id:${ev.eventId}`);
    const byTuple = seenKeys.has(`${ev.targetId ?? ''}|${ev.effectId ?? ''}|${ev.timeMs ?? 0}`);
    if (byId || byTuple) continue;
    const baseKey = `${ev.targetKind ?? 'actor'}|${ev.targetId ?? ''}|${ev.effectId ?? ''}`;
    let seq = fallbackSeq.get(baseKey) ?? 0;
    let operation = 'apply';
    if (ev.type === 'EFFECT_APPLIED' || ev.type === 'EFFECT_INHERITED') {
      seq += 1;
      fallbackSeq.set(baseKey, seq);
      operation = 'apply';
    } else if (ev.type === 'EFFECT_REFRESHED') {
      if (seq === 0) { seq = 1; fallbackSeq.set(baseKey, seq); }
      operation = (ev.stackAfter ?? 0) > (ev.stackBefore ?? 0) ? 'stack' : 'refresh';
    } else if (ev.type === 'EFFECT_EXPIRED') {
      if (seq === 0) { seq = 1; fallbackSeq.set(baseKey, seq); }
      operation = 'expiry';
    } else if (ev.type === 'EFFECT_REMOVED') {
      if (seq === 0) { seq = 1; fallbackSeq.set(baseKey, seq); }
      operation = 'remove';
    }
    rawEvents.push({
      ...ev,
      operation,
      instanceId: `${baseKey}|interval:${seq}`,
      instanceKey: baseKey,
    });
  }

  // Independent enemy mark-consumption containers (cnMarkEventCompiler.js:776-800) are enemy Buff containers,
  // NOT shared mark inventory. Project standalone container events to enemyDebuffs when not already in buffLifecycles.
  const containerSeq = new Map();
  const sortedContainers = [...(report?.effects?.commonMarkContainers ?? [])].sort(compareEventOrder);
  for (const c of sortedContainers) {
    if (!c || !Number.isFinite(c.timeMs)) continue;
    const byId = c.eventId && seenKeys.has(`id:${c.eventId}`);
    const byTuple = seenMarkContainerKeys.has(`${c.targetId ?? ''}|${c.elementId ?? ''}|${c.timeMs ?? 0}`);
    if (byId || byTuple) continue;
    const effectId = c.effectId ?? `cn-mark-container:${c.elementId ?? 'unknown'}`;
    const targetId = c.targetId ?? 'enemy';
    const baseKey = `enemy|${targetId}|${effectId}`;
    let seq = containerSeq.get(baseKey) ?? 0;
    let operation = 'apply';
    if (c.type === 'EFFECT_APPLIED' || c.type === 'EFFECT_INHERITED') {
      seq += 1;
      containerSeq.set(baseKey, seq);
      operation = 'apply';
    } else if (c.type === 'EFFECT_REFRESHED') {
      if (seq === 0) { seq = 1; containerSeq.set(baseKey, seq); }
      operation = (c.stackAfter ?? 0) > (c.stackBefore ?? 0) ? 'stack' : 'refresh';
    } else if (c.type === 'EFFECT_EXPIRED') {
      if (seq === 0) { seq = 1; containerSeq.set(baseKey, seq); }
      operation = 'expiry';
    } else if (c.type === 'EFFECT_REMOVED') {
      if (seq === 0) { seq = 1; containerSeq.set(baseKey, seq); }
      operation = 'remove';
    }
    rawEvents.push({
      eventId: c.eventId ?? null,
      timeMs: c.timeMs,
      sourceSequencePath: c.sourceSequencePath ?? [],
      operation,
      type: c.type,
      elementId: c.elementId ?? null,
      effectId,
      effectName: c.effectName ?? (c.elementId != null ? `消费容器 ${c.elementId}` : '消费容器'),
      instanceId: `${baseKey}|interval:${seq}`,
      instanceKey: baseKey,
      targetKind: 'enemy',
      targetId,
      sourceActorId: c.actorId ?? null,
      actorId: c.actorId ?? null,
      actionId: c.actionId ?? null,
      stackBefore: c.stackBefore ?? null,
      stackAfter: c.stackAfter ?? (operation === 'remove' || operation === 'expiry' ? 0 : 1),
      isMarkContainer: true,
    });
  }

  rawEvents.sort(compareEventOrder);

  const grouped = new Map();
  for (const ev of rawEvents) {
    const key = ev.instanceId || `${ev.targetKind ?? 'actor'}|${ev.targetId ?? ''}|${ev.effectId ?? ''}`;
    let entry = grouped.get(key);
    if (!entry) {
      entry = { instanceId: key, events: [] };
      grouped.set(key, entry);
    }
    entry.events.push(ev);
  }

  const heroKiboByTarget = new Map();
  const enemyRaw = [];
  const pairedCoreBuffs = new Map();

  for (const { instanceId, events } of grouped.values()) {
    const first = events[0];
    if (!first || !Number.isFinite(first.timeMs)) continue;
    const startMs = first.timeMs;
    const loadoutMatch =
      (first.eventId ? loadoutByKey.get(`id:${first.eventId}`) : null) ??
      loadoutByKey.get(`${first.targetId ?? ''}|${first.effectId ?? ''}|${first.timeMs ?? 0}`) ??
      null;
    const timelineEv =
      (first.eventId ? timelineEvByKey.get(`id:${first.eventId}`) : null) ??
      timelineEvByKey.get(`${first.targetId ?? ''}|${first.effectId ?? ''}|${first.timeMs ?? 0}`) ??
      null;

    const rawKind = first.targetKind === 'actor' ? 'hero' : (first.targetKind ?? 'hero');
    const petOnTarget = petByInstanceId.get(first.targetId) ?? parseCnPetInstanceId(first.targetId);
    const targetKind = rawKind === 'enemy' ? 'enemy' : (rawKind === 'kibo' || petOnTarget ? 'kibo' : 'hero');

    let endMs = Math.max(observationEndMs, startMs);
    let endReason = 'end';
    let stacks = Math.max(1, first.stackAfter ?? 1);
    let maxStacks = stacks;
    const refreshTimesMs = [];
    let modifiers = loadoutMatch?.modifiers ??
      first.modifiers ??
      (first.eventId ? timelineModByKey.get(`id:${first.eventId}`) : null) ??
      timelineModByKey.get(`${first.targetId ?? ''}|${first.effectId ?? ''}|${first.timeMs ?? 0}`) ??
      null;

    for (let i = 1; i < events.length; i++) {
      const ev = events[i];
      if (!modifiers && ev.modifiers?.length) modifiers = ev.modifiers;
      if (ev.operation === 'refresh' || ev.operation === 'stack') {
        if (Number.isFinite(ev.timeMs)) refreshTimesMs.push(ev.timeMs);
        if (Number.isFinite(ev.stackAfter) && ev.stackAfter > 0) {
          stacks = ev.stackAfter;
          maxStacks = Math.max(maxStacks, ev.stackAfter);
        }
      } else if (ev.operation === 'expiry' || ev.operation === 'remove') {
        endMs = Math.max(startMs, ev.timeMs);
        endReason = ev.operation;
      }
    }

    const rawLabel = first.effectName || loadoutMatch?.effectName || first.effectId || '未命名状态';
    if (isNonCombatPresentationNoise({ rawLabel, effectId: first.effectId, modifiers })) {
      continue;
    }
    const label = cleanOverlayLabel(rawLabel);
    const {
      category,
      providerKey,
      sourceKind,
      sourceKindLabel,
      sourceSkillId,
      sourceItemName,
      actionId: resolvedActionId,
      isDebuff,
    } = resolveOverlayCategoryAndProvider({
      event: first,
      loadoutMatch,
      timelineEv,
      targetKind,
      petByInstanceId,
      actionById,
      roomId,
      report,
      rawLabel,
      cleanedLabel: label,
    });
    const durationMs = Math.max(0, endMs - startMs);
    if (targetKind === 'enemy' && isInternalEnemyPlaceholderDebuff({
      rawLabel,
      cleanedLabel: label,
      effectId: first.effectId,
      modifiers,
      durationMs,
      isMarkContainer: Boolean(first.isMarkContainer),
    })) {
      continue;
    }
    const hasDirectAttributeModifiers = hasNonZeroModifiers(modifiers);
    const elementId = first.elementId ?? first.sourceIdentity?.elementConfigId ?? null;
    const sourceSnapshotId=report?.identity?.sourceSnapshotId;
    const coreBuff = targetKind === 'hero' ? resolveCoreBuffEvent(first, actionById, sourceSnapshotId) : null;
    const effectSummary = coreBuff?.effectSummary ?? (hasDirectAttributeModifiers
      ? formatModifiersSummary(modifiers, label)
      : (label ? `${label} · 无直接属性修正的功能／控制状态` : '无直接属性修正的功能／控制状态'));
    const isInternalControl = !coreBuff && isInternalControlState({
      rawLabel,
      cleanedLabel: label,
      effectSummary,
      modifiers,
      effectId: first.effectId,
      elementId,
      targetKind,
    });
    const bar = {
      id: `buff:${instanceId}`,
      instanceId,
      instanceKey: first.instanceKey ?? instanceId,
      effectId: first.effectId ?? null,
      elementId,
      targetKind,
      targetId: first.targetId ?? null,
      ownerActorId: first.ownerActorId ?? petOnTarget?.ownerActorId ?? null,
      petId: first.petId ?? petOnTarget?.petId ?? null,
      sourceActorId: first.sourceActorId ?? first.actorId ?? null,
      actionId: resolvedActionId,
      providerKey,
      category,
      sourceKind,
      sourceKindLabel,
      sourceSkillId,
      sourceItemName,
      isDebuff,
      isInternalControl,
      ...(coreBuff ? { isCoreBuff: true, coreBuffRole: coreBuff.role, isStance: coreBuff.role === 'core-stance',
        ...(coreBuff.sourceSnapshotId?{sourceSnapshotId}:{}) } : {}),
      ...(coreBuff?.stackCap != null ? {
        stackCap: coreBuff.stackCap,
        stackChanges: events.filter(ev => Number.isSafeInteger(ev.stackAfter) && ev.stackAfter !== ev.stackBefore)
          .map(ev => ({ timeMs: ev.timeMs, stacks: ev.stackAfter })),
      } : {}),
      hasDirectAttributeModifiers,
      rawLabel: String(rawLabel ?? '').trim(),
      label: coreBuff?.label ?? label,
      effectSummary,
      startMs,
      endMs,
      durationMs,
      stacks,
      maxStacks,
      refreshTimesMs,
      endReason,
      subRow: 0,
    };

    if (coreBuff?.pairedElementId != null) pairedCoreBuffs.set(bar, coreBuff);
    if (targetKind === 'enemy') {
      enemyRaw.push(bar);
    } else {
      const groupKey = `${targetKind}|${bar.targetId ?? ''}`;
      if (!heroKiboByTarget.has(groupKey)) heroKiboByTarget.set(groupKey, []);
      const bars = coreBuff?.sharedWithCharacterId != null ? projectSharedBuffSourceBars(bar, coreBuff, events, actionById, sourceSnapshotId) : [bar];
      heroKiboByTarget.get(groupKey).push(...bars);
    }
  }

  const buffBars = [];
  for (const window of report?.stanceWindows ?? []) {
    const { actorId, elementId, applicationId, actionId, label, startMs, endMs, rawEndMs, reason } = window;
    const groupKey = `hero|${actorId}`;
    if (!heroKiboByTarget.has(groupKey)) heroKiboByTarget.set(groupKey, []);
    heroKiboByTarget.get(groupKey).push({
      id: `stance:${applicationId}`, instanceId: applicationId, instanceKey: applicationId,
      effectId: `stance:${elementId}`, elementId, targetKind: 'hero', targetId: actorId, sourceActorId: actorId,
      actionId, providerKey: `hero:${window.characterId}`, category: 'self', sourceKind: 'skill', sourceKindLabel: '角色技能',
      isStance: true, isInternalControl: false, isDebuff: false, hasDirectAttributeModifiers: false,
      label, rawLabel: label, effectSummary: label, startMs, endMs, rawEndMs, durationMs: endMs - startMs,
      stacks: 1, maxStacks: 1, refreshTimesMs: [], endReason: reason, subRow: 0,
    });
  }
  for (const list of heroKiboByTarget.values()) {
    // Share one bar for native companion elements with the same cast and lifetime.
    const visible = pairedCoreBuffs.size ? list.filter(bar => {
      const pair = pairedCoreBuffs.get(bar);
      if (!pair || bar.actionId == null) return true;
      const primary = list.find(other => other.isCoreBuff && other.elementId === pair.pairedElementId &&
        other.sourceActorId === bar.sourceActorId && other.actionId === bar.actionId &&
        other.startMs === bar.startMs && other.endMs === bar.endMs &&
        other.endReason === bar.endReason);
      if (!primary) return true;
      if (pair.pairedLabel) {
        primary.label = pair.pairedLabel;
        primary.effectSummary = pair.pairedEffectSummary;
        primary.relatedElementIds = [primary.elementId, bar.elementId];
      }
      return false;
    }) : list;
    buffBars.push(...assignGreedySubRows(visible));
  }
  buffBars.sort((a, b) => String(a.targetId ?? '').localeCompare(String(b.targetId ?? '')) || a.startMs - b.startMs || a.subRow - b.subRow);

  const mergedEnemy = mergeAdjacentEnemyDebuffs(enemyRaw, 200);
  const enemyDebuffs = assignGreedySubRows(mergedEnemy);
  return { buffBars, enemyDebuffs };
}

function projectGroundDodgeCooldownBars(groundDodge) {
  if (!groundDodge || !Array.isArray(groundDodge.journal) || !groundDodge.journal.length) return [];
  const pools = Array.isArray(groundDodge.pools) ? groundDodge.pools : [];
  const primarySlotByActor = new Map();
  const poolMetaByActorSlot = new Map();
  for (const pool of pools) {
    if (!pool) continue;
    const actorId = pool.actorId ?? null;
    const slot = Number(pool.sourceSlot);
    if (!Number.isSafeInteger(slot)) continue;
    const actorKey = actorId ?? '__default__';
    if (!primarySlotByActor.has(actorKey) || slot === 101) {
      primarySlotByActor.set(actorKey, slot);
    }
    poolMetaByActorSlot.set(`${actorKey}|${slot}`, pool);
  }
  const openByActor = new Map();
  const bars = [];
  let idx = 0;
  for (const ev of groundDodge.journal) {
    if (!ev || !Number.isFinite(ev.timeMs)) continue;
    const actorId = ev.actorId ?? pools.find(p => p.sourceSlot === ev.sourceSlot)?.actorId ?? null;
    const actorKey = actorId ?? '__default__';
    const slot = Number(ev.sourceSlot);
    const primarySlot = primarySlotByActor.get(actorKey) ?? 101;
    if (Number.isSafeInteger(slot) && slot !== primarySlot) continue;
    const meta = poolMetaByActorSlot.get(`${actorKey}|${primarySlot}`) ?? null;
    if (ev.operation === 'cast' && ev.count === 0 && ev.ready === false) {
      const cooldownMs = Number.isFinite(meta?.cooldownMs) && meta.cooldownMs > 0
        ? meta.cooldownMs
        : (Number.isFinite(ev.remainingMs) && ev.remainingMs > 0 ? Math.round(ev.remainingMs) : 1000);
      openByActor.set(actorKey, {
        actorId,
        actionId: ev.actionId ?? null,
        skillId: ev.skillId ?? meta?.skillId ?? null,
        skillSlot: Number.isSafeInteger(slot) ? slot : primarySlot,
        startMs: ev.timeMs,
        baseEndMs: ev.timeMs + cooldownMs,
        chargesBefore: Number.isFinite(ev.beforeCount) ? ev.beforeCount : 1,
        maxCharges: Number.isFinite(meta?.maxCount) ? meta.maxCount : 3,
      });
    } else if (ev.operation === 'cooldown-recovered') {
      const open = openByActor.get(actorKey);
      if (!open) continue;
      openByActor.delete(actorKey);
      bars.push({
        id: `cd:${open.actorId ?? 'unknown'}:hero:dodge:${open.skillId ?? idx}:${open.startMs}:${idx++}`,
        actorId: open.actorId,
        petId: null,
        actionId: open.actionId,
        skillId: open.skillId,
        skillSlot: open.skillSlot,
        actionKind: 'dodge',
        startMs: open.startMs,
        baseEndMs: open.baseEndMs,
        readyMs: ev.timeMs,
        chargesBefore: open.chargesBefore,
        chargesAfter: 0,
        maxCharges: open.maxCharges,
        modifications: [],
        conflict: null,
      });
    }
  }
  for (const open of openByActor.values()) {
    bars.push({
      id: `cd:${open.actorId ?? 'unknown'}:hero:dodge:${open.skillId ?? idx}:${open.startMs}:${idx++}`,
      actorId: open.actorId,
      petId: null,
      actionId: open.actionId,
      skillId: open.skillId,
      skillSlot: open.skillSlot,
      actionKind: 'dodge',
      startMs: open.startMs,
      baseEndMs: open.baseEndMs,
      readyMs: open.baseEndMs,
      chargesBefore: open.chargesBefore,
      chargesAfter: 0,
      maxCharges: open.maxCharges,
      modifications: [],
      conflict: null,
    });
  }
  return bars;
}

function projectCooldownBars(report, extra) {
  const mods = report?.effects?.cooldownModifications ?? [];
  const readinessRows = report?.cooldownReadiness ?? [];
  const actions = report?.actions ?? [];
  const petByInstanceId = new Map((report?.nativePets?.instances ?? []).map(inst => [inst.instanceId, inst]));
  const hasReviewWindows = Array.isArray(extra?.timelineCooldownReview?.windows);
  const reviewWindows = hasReviewWindows ? extra.timelineCooldownReview.windows : [];
  const bars = [];

  if (hasReviewWindows) {
    for (let idx = 0; idx < reviewWindows.length; idx++) {
      const win = reviewWindows[idx];
      const transitions = Array.isArray(win.transitions) ? win.transitions : [];
      const firstCast = transitions.find(t => t.kind === 'cast') ?? transitions[0] ?? null;
      const startMs = win.startMs ?? 0;
      const baseDurationMs = win.baseDurationMs ?? Math.max(0, (win.endMs ?? startMs) - startMs);
      const baseEndMs = startMs + baseDurationMs;

      const winMods = [];
      for (const tr of transitions) {
        if (tr.kind !== 'modify') continue;
        const beforeRem = tr.before?.remainingMs;
        const afterRem = tr.after?.remainingMs;
        const matchedMod = mods.find(m =>
          m.actorId === (win.actorId ?? win.ownerId) &&
          m.timeMs === tr.timeMs &&
          (m.skillId == null || m.skillId === win.skillId) &&
          (m.slot == null || m.slot < 0 || m.slot === win.slot),
        );
        const deltaMs = Number.isFinite(beforeRem) && Number.isFinite(afterRem)
          ? Math.round(afterRem - beforeRem)
          : (Number.isFinite(matchedMod?.deltaMs) ? matchedMod.deltaMs : (Number.isFinite(matchedMod?.value) ? Math.round(matchedMod.value * 1000) : 0));
        winMods.push({
          timeMs: tr.timeMs,
          deltaMs,
          reason: matchedMod?.reason ?? matchedMod?.effectName ?? tr.sourceKey ?? '冷却调整',
        });
      }

      const modTotal = winMods.reduce((sum, m) => sum + m.deltaMs, 0);
      const readyMs = win.closed
        ? win.endMs
        : Math.max(startMs, baseEndMs + modTotal);

      const petInfo = win.ownerKind === 'kibo'
        ? (petByInstanceId.get(win.ownerId) ?? parseCnPetInstanceId(win.ownerId))
        : null;
      const actorId = petInfo?.ownerActorId ?? win.actorId ?? win.ownerId ?? null;
      const petId = petInfo?.petId ?? win.petId ?? null;

      // Detect cast conflict if another action of same (actorId, skillId) starts before readyMs with 0 charges
      let conflict = null;
      const chargesAfter = firstCast?.after?.count ?? 0;
      if (chargesAfter <= 0 && !petId) {
        const overlapping = actions.find(a =>
          a.id !== win.actionId &&
          a.actorId === actorId &&
          a.skillId === win.skillId &&
          a.startMs > startMs &&
          a.startMs < readyMs,
        );
        if (overlapping) {
          conflict = { detected: true, remainingMs: Math.max(0, readyMs - overlapping.startMs) };
        }
      }

      bars.push({
        id: `cd:${actorId ?? 'unknown'}:${petId ?? 'hero'}:${win.skillId ?? idx}:${startMs}:${idx}`,
        actorId,
        petId,
        actionId: win.actionId ?? firstCast?.actionId ?? null,
        skillId: win.skillId ?? null,
        skillSlot: win.slot ?? null,
        startMs,
        baseEndMs,
        readyMs,
        chargesBefore: firstCast?.before?.count ?? 1,
        chargesAfter,
        maxCharges: firstCast?.after?.maximum ?? 1,
        modifications: winMods,
        conflict,
      });
    }
    const dodgeBars = projectGroundDodgeCooldownBars(report?.groundDodge ?? extra?.groundDodge);
    if (dodgeBars.length) bars.push(...dodgeBars);
    return bars;
  }

  // Fallback: assemble from report.cooldownReadiness + report.effects.cooldownModifications
  for (let idx = 0; idx < readinessRows.length; idx++) {
    const row = readinessRows[idx];
    const startMs = row.startMs ?? row.fromMs ?? 0;
    const cooldownMs = row.cooldownMs ?? (Number.isFinite(row.baseEndMs) ? Math.max(0, row.baseEndMs - startMs) : (row.remainingMs ?? 0));
    const baseEndMs = row.baseEndMs ?? (startMs + cooldownMs);

    const matchedMods = mods.filter(m =>
      m.actorId === row.actorId &&
      (m.skillId == null || row.skillId == null || m.skillId === row.skillId) &&
      (m.slot == null || m.slot < 0 || row.slot == null || m.slot === row.slot) &&
      m.timeMs >= startMs &&
      m.timeMs <= Math.max(baseEndMs, row.nextReadyAtMs ?? row.readyMs ?? baseEndMs),
    ).map(m => ({
      timeMs: m.timeMs,
      deltaMs: Number.isFinite(m.deltaMs) ? m.deltaMs : (Number.isFinite(m.value) ? Math.round(m.value * 1000) : 0),
      reason: m.reason ?? m.effectName ?? m.sourceKey ?? '冷却调整',
    }));

    const modDelta = matchedMods.reduce((sum, m) => sum + m.deltaMs, 0);
    const readyMs = row.readyMs ?? row.nextReadyAtMs ?? Math.max(startMs, baseEndMs + modDelta);
    const conflictRemaining = Number.isFinite(row.conflictMs) && row.conflictMs > 0
      ? row.conflictMs
      : (row.conflict?.detected ? row.conflict.remainingMs : (row.ready === false && Number.isFinite(row.remainingMs) && row.remainingMs > 0 ? row.remainingMs : 0));
    if (readyMs <= startMs && conflictRemaining <= 0) continue;

    bars.push({
      id: `cd:${row.actorId ?? 'unknown'}:${row.petId ?? 'hero'}:${row.skillId ?? idx}:${startMs}:${idx}`,
      actorId: row.actorId ?? null,
      petId: row.petId ?? null,
      actionId: row.actionId ?? null,
      skillId: row.skillId ?? null,
      skillSlot: row.skillSlot ?? row.slot ?? null,
      startMs,
      baseEndMs,
      readyMs,
      chargesBefore: row.chargesBefore ?? (Number.isFinite(row.count) ? Math.min(row.maximum ?? row.count + 1, row.count + 1) : 1),
      chargesAfter: row.chargesAfter ?? row.count ?? 0,
      maxCharges: row.maxCharges ?? row.maximum ?? 1,
      modifications: matchedMods,
      conflict: conflictRemaining > 0 ? { detected: true, remainingMs: conflictRemaining } : null,
    });
  }

  const dodgeBars = projectGroundDodgeCooldownBars(report?.groundDodge ?? extra?.groundDodge);
  if (dodgeBars.length) bars.push(...dodgeBars);
  return bars;
}

function projectMarkTracks(report, observationEndMs) {
  const commonMarks = report?.effects?.commonMarks ?? [];
  const windJournal = report?.effects?.wind ?? [];
  const lightJournal = report?.effects?.light ?? [];

  // Shared mark inventory comes strictly from the shared mark journals (commonMarks / wind / light).
  // Independent enemy consume containers (effects.commonMarkContainers) must NEVER suppress or replace shared inventory,
  // nor cross-attribute appliers across unrelated elements.
  const journalEvents = [
    ...commonMarks.map(e => ({ ...e, _source: 'commonMarks' })),
    ...windJournal.map(e => ({ ...e, element: e.element ?? 'wind', _source: 'wind' })),
    ...lightJournal.map(e => ({ ...e, element: e.element ?? 'light', _source: 'light' })),
  ].sort(compareEventOrder);

  const byElement = new Map();
  const pushEvent = (elementKey, ev) => {
    if (!byElement.has(elementKey)) {
      byElement.set(elementKey, { elementId: ev.elementId, element: ev.element ?? null, events: [] });
    }
    const bucket = byElement.get(elementKey);
    if (ev.element && !bucket.element) bucket.element = ev.element;
    if (ev.elementId != null && bucket.elementId == null) bucket.elementId = ev.elementId;
    bucket.events.push(ev);
  };

  for (const j of journalEvents) {
    if (!j || !Number.isFinite(j.timeMs)) continue;
    if (j.admitted === false) continue;
    if (j.kind === 'player-control-at-consumption') continue;
    const after = Number.isFinite(j.after) ? j.after : (Number.isFinite(j.count) ? j.count : null);
    if (after == null) continue;
    const explicitBefore = Number.isFinite(j.before) ? j.before : null;
    // Skip no-op clock ticks where decay did not change stacks.
    if ((j.kind === 'update' || j.kind === 'decay-update') && explicitBefore != null && explicitBefore === after) {
      continue;
    }

    const explicitElementId = Number.isSafeInteger(j.elementId) ? j.elementId : null;
    const element = j.element ?? (explicitElementId != null ? (STACK_NAME_BY_ELEMENT_ID[explicitElementId] ?? null) : null);
    const elementId = explicitElementId ?? (element ? (STACK_ELEMENT_ID_BY_NAME[element] ?? null) : null);
    if (elementId == null && !element) continue;
    const key = elementId != null ? String(elementId) : String(element);

    const actorId = j.actorId ?? j.sourceActorId ?? null;
    const heroId = normalizeCnHeroId(actorId);
    const rawKind = String(j.kind ?? '');
    const isConsume = Boolean(
      j.consumed > 0 ||
      j.operation === 'consume' ||
      rawKind === 'consume' ||
      (rawKind === 'consume-request' && (j.count > 0 || (explicitBefore != null && after < explicitBefore))),
    );
    const isExpiry = Boolean(
      !isConsume && (
        j.operation === 'expiry' ||
        j.type === 'EFFECT_EXPIRED' ||
        ((rawKind === 'decay-update' || rawKind === 'update') && (explicitBefore == null || after < explicitBefore))
      ),
    );
    const isRemove = Boolean(
      !isConsume && !isExpiry && (
        j.operation === 'remove' ||
        j.type === 'EFFECT_REMOVED' ||
        rawKind === 'remove' ||
        rawKind === 'clear' ||
        rawKind === 'dispel'
      ),
    );
    const kind = isConsume ? 'consume' : isExpiry ? 'expiry' : isRemove ? 'remove' : 'change';
    const consumedStacks = isConsume
      ? (Number.isFinite(j.consumed) && j.consumed > 0
        ? j.consumed
        : (Number.isFinite(j.count) && j.count > 0
          ? j.count
          : (explicitBefore != null ? Math.max(0, explicitBefore - after) : 0)))
      : 0;

    pushEvent(key, {
      timeMs: j.timeMs,
      sourceSequencePath: j.sourceSequencePath ?? [],
      type: j.type ?? (isExpiry ? 'EFFECT_EXPIRED' : isRemove ? 'EFFECT_REMOVED' : after > 0 ? 'EFFECT_REFRESHED' : 'EFFECT_REMOVED'),
      elementId,
      element,
      stacksBeforeExplicit: explicitBefore,
      stacksAfter: after,
      actorId,
      actionId: j.actionId ?? null,
      providerKey: heroId != null ? `hero:${heroId}` : null,
      kind,
      consumedStacks,
    });
  }

  const tracks = [];
  for (const [key, bucket] of byElement.entries()) {
    const ordered = [...bucket.events].sort(compareEventOrder);
    const segments = [];
    const events = [];
    let currentStacks = 0;
    let maxStacks = 0;
    let activeSeg = null;

    for (const ev of ordered) {
      const before = ev.stacksBeforeExplicit != null ? ev.stacksBeforeExplicit : currentStacks;
      const after = Math.max(0, ev.stacksAfter);
      const delta = after - before;
      maxStacks = Math.max(maxStacks, after);

      const consumed = ev.kind === 'consume'
        ? (ev.consumedStacks > 0 ? ev.consumedStacks : Math.max(0, before - after))
        : 0;

      events.push({
        timeMs: ev.timeMs,
        type: ev.type,
        elementId: ev.elementId,
        stacksBefore: before,
        stacksAfter: after,
        delta,
        actorId: ev.actorId,
        actionId: ev.actionId,
        providerKey: ev.providerKey,
        kind: ev.kind,
        consumedStacks: consumed,
      });

      const prevApplierActorId = activeSeg?.applierActorId ?? null;
      const prevProviderKey = activeSeg?.providerKey ?? null;
      const prevActionId = activeSeg?.actionId ?? null;

      if (activeSeg) {
        activeSeg.endMs = Math.max(activeSeg.startMs, ev.timeMs);
        if (ev.kind === 'consume') {
          activeSeg.endKind = 'consume';
          activeSeg.consumedStacks = consumed > 0 ? consumed : Math.max(0, before - after);
          if (ev.actionId) activeSeg.consumeActionId = ev.actionId;
        } else if (ev.kind === 'expiry') {
          activeSeg.endKind = 'expiry';
          activeSeg.consumedStacks = 0;
        } else if (ev.kind === 'remove') {
          activeSeg.endKind = 'remove';
          activeSeg.consumedStacks = 0;
        } else {
          activeSeg.endKind = 'change';
          activeSeg.consumedStacks = 0;
        }
        segments.push(activeSeg);
        activeSeg = null;
      }

      if (after > 0) {
        // On partial consume/expiry/remove leaving surviving stacks, keep existing applier rather than attributing to consumer/decay.
        const preservePrevApplier = delta < 0 && (ev.kind === 'consume' || ev.kind === 'expiry' || ev.kind === 'remove');
        activeSeg = {
          id: `mark:${key}:${segments.length}:${ev.timeMs}`,
          elementId: ev.elementId,
          element: bucket.element,
          startMs: ev.timeMs,
          endMs: Math.max(observationEndMs, ev.timeMs),
          stacks: after,
          maxStacks: 0,
          applierActorId: preservePrevApplier ? prevApplierActorId : (ev.actorId ?? null),
          providerKey: preservePrevApplier ? prevProviderKey : (ev.providerKey ?? null),
          actionId: preservePrevApplier ? prevActionId : (ev.actionId ?? null),
          consumeActionId: null,
          delta,
          endKind: 'end',
          consumedStacks: 0,
        };
      }

      currentStacks = after;
    }

    if (activeSeg) {
      activeSeg.endMs = Math.max(observationEndMs, activeSeg.startMs);
      activeSeg.endKind = 'end';
      segments.push(activeSeg);
    }

    const trackMax = Math.max(1, maxStacks);
    for (const seg of segments) {
      seg.maxStacks = trackMax;
    }

    if (segments.length > 0 || events.length > 0) {
      tracks.push({
        elementId: bucket.elementId,
        element: bucket.element,
        maxStacks: trackMax,
        segments,
        events,
      });
    }
  }

  return tracks;
}

export function projectCnTimelineOverlays(report, extra = {}) {
  const observationEndMs = report?.observationEndMs ?? 0;
  const { buffBars, enemyDebuffs } = projectBuffAndDebuffBars(report, observationEndMs, extra);
  const cooldownBars = projectCooldownBars(report, extra);
  const markTracks = projectMarkTracks(report, observationEndMs);
  return {
    buffBars,
    cooldownBars,
    markTracks,
    enemyDebuffs,
  };
}

function appendCurvePoint(points, timeMs, value) {
  if (!Number.isFinite(timeMs) || !Number.isFinite(value)) return;
  const last = points.at(-1);
  if (last && last.timeMs === timeMs) {
    last.value = value;
    return;
  }
  points.push({ timeMs, value });
}

export function projectCnSpecialResourceCurves(report) {
  return Object.freeze((report?.specialResources ?? []).map(resource => {
    const points = [];
    if (resource.editableInitial === false) {
      // Preserve native transitions at the same tick, e.g. Wind Speech 9 → 10 → 0.
      for (const sample of resource.samples) points.push({ timeMs: sample.timeMs, value: sample.after });
    } else {
      appendCurvePoint(points, 0, resource.initial);
      for (const sample of resource.samples) appendCurvePoint(points, sample.timeMs, sample.after);
    }
    appendCurvePoint(points, report.observationEndMs, resource.finalValue);
    return Object.freeze({ ...resource, points: Object.freeze(points.map(Object.freeze)) });
  }));
}

export function createCnBaselineSpecialResourceCurves({
  durationMs = 30000, actors = [], baselinesByCharacter = {}, globalBaseline = {}, sourceSnapshotId,
} = {}) {
  const specialResources = actors.flatMap((actor, index) =>
    getCnHeroSpecialResources(actor.characterId, sourceSnapshotId).map(definition => {
      const baseline = baselinesByCharacter[actor.characterId] ?? (index===0?globalBaseline:null);
      const value = baseline?.initialSpecialResources?.[definition.elementId];
      const initial = Number.isSafeInteger(value) && value >= definition.min && value <= definition.capacity
        ? value : definition.min;
      return { actorId: actor.id, characterId: actor.characterId, ...definition,
        initial, finalValue: initial, samples: Object.freeze([]) };
    }));
  return projectCnSpecialResourceCurves({ specialResources, observationEndMs: durationMs });
}

export function readCnSpecialResourceCurveAt(curve, timeMs) {
  let low = 0, high = curve.points.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (curve.points[middle].timeMs <= timeMs) low = middle + 1;
    else high = middle;
  }
  return curve.points[low - 1]?.value ?? curve.initial;
}

function projectPetSp(report, rawStates, teamSlots = []) {
  const pets = report?.petCommands ?? report?.nativePets ?? rawStates?.pets;
  const instances = pets?.instances ?? [];
  const receipts = pets?.receipts ?? [];
  const ownerSlots = new Map((rawStates?.baseline?.selfEnergyByActor ?? []).map((row, index) => [row.actorId, index]));
  for (const member of report?.playerSwitchState?.roster ?? []) {
    if (Number.isInteger(member.slot)) ownerSlots.set(member.actorId, member.slot);
  }
  teamSlots.forEach((slot, index) => {
    if (slot?.characterId != null) ownerSlots.set(`actor-${slot.characterId}`, index);
  });

  const moduleSkills = new Map(instances.map(pet => [pet.instanceId, new Set(
    (pet.capturedModuleSkills ?? []).filter(skill => skill.moduleType === 5).map(skill => skill.skillId)
  )]));
  const geneCasts = new Set(receipts.filter(row => row.kind === 'native-pet-passive-start' &&
    row.nativePetCastId != null && moduleSkills.get(row.nativePetInstanceId)?.has(row.skillId)).map(row => row.nativePetCastId));
  const petKey = AZPR_PC_DEFAULT_INPUT_PROFILE.commands['kibo-skill'].keyLabel;
  const transitions = [
    ...(pets?.hitRecovery ?? []).map(row => ({
      ...row, label: row.shared ? '分享回能' : '命中回能',
    })),
    ...(pets?.directRecovery ?? []).filter(row => row.receiverKind === 'pet').map(row => ({
      ...row, label: row.provenance?.geneId != null || geneCasts.has(row.nativePetCastId) ? '因子回能' : '奇波回能',
    })),
    ...receipts.filter(row => row.kind === 'native-pet-skill-start' && row.spCost > 0).map(row => ({
      ...row, before: row.energyBefore, after: row.energyAfter,
      label: row.slot === 206 ? `${petKey} 奇波特技耗能` : '奇波技能耗能',
    })),
  ].sort(compareEventOrder);

  const byId = new Map(instances.filter(pet => Number.isFinite(pet.initialSp) && pet.maxSp > 0)
    .map((pet, index) => [pet.instanceId, {
      petInstanceId: pet.instanceId, petId: pet.petId, petName: pet.name ?? pet.petName,
      ownerActorId: pet.ownerActorId, slotIndex: ownerSlots.get(pet.ownerActorId) ?? pet.slotIndex ?? index,
      initialSp: pet.initialSp, maxSp: pet.maxSp, points: [{ timeMs: 0, value: pet.initialSp }], events: [],
    }]));
  for (const row of transitions) {
    const series = byId.get(row.nativePetInstanceId);
    if (!series || !Number.isFinite(row.timeMs) || !Number.isFinite(row.before) || !Number.isFinite(row.after)) continue;
    const delta = row.applied ?? row.after - row.before;
    if (delta === 0) continue;
    appendCurvePoint(series.points, row.timeMs, row.after);
    series.events.push({ timeMs: row.timeMs, delta, label: row.label, valueBefore: row.before, valueAfter: row.after });
  }
  return { series: [...byId.values()] };
}

export function projectCnResourceCurves(report, extra = {}) {
  const durationMs = report?.observationEndMs ?? 0;
  const rawStates = extra?.runtimeStateSnapshots ?? null;
  const snapshots = report?.snapshots ?? [];
  const deltas = report?.deltas ?? [];
  const deltaByHitTrack = new Map(deltas.map(d => [`${d.hitKey}|${d.trackKey}`, d]));

  // --- Toughness ---
  const firstToughSnap = snapshots.find(s => s.trackKey === 'enemyToughnessDamage' && s.before?.enemyToughness);
  const toughMax = rawStates?.baseline?.enemy?.toughness?.maxValue ??
    firstToughSnap?.before?.enemyToughness?.maxValue ??
    report?.targetEnemyPreset?.stats?.targetToughness ??
    null;
  const toughInitial = rawStates?.baseline?.enemy?.toughness?.initialValue ??
    firstToughSnap?.before?.enemyToughness?.initialValue ??
    toughMax;

  // Runtime executes advanceToughness(delta.timeMs) BEFORE evaluating each hit at delta.timeMs
  // (threeValueRuntimeStateSnapshots.js:63-97). Preserve exact phase order:
  // phase -1: initial baseline at 0ms -> phase 0: stateAdvances / gaugeUpdates -> phase 1: enemyToughnessDamage snapshots.
  const toughRawEvents = [];
  if (Number.isFinite(toughInitial)) {
    toughRawEvents.push({ timeMs: 0, phase: -1, order: 0, value: toughInitial });
  }
  const stateAdvances = rawStates?.stateAdvances ?? [];
  for (let i = 0; i < stateAdvances.length; i++) {
    const adv = stateAdvances[i];
    if (Number.isFinite(adv.timeMs) && Number.isFinite(adv.after)) {
      toughRawEvents.push({ timeMs: adv.timeMs, phase: 0, order: i, value: adv.after });
    }
  }
  if (!stateAdvances.length && report?.targetWeakBreak?.gaugeUpdates?.length) {
    for (let i = 0; i < report.targetWeakBreak.gaugeUpdates.length; i++) {
      const upd = report.targetWeakBreak.gaugeUpdates[i];
      if (Number.isFinite(upd.timeMs) && Number.isFinite(upd.value)) {
        toughRawEvents.push({ timeMs: upd.timeMs, phase: 0, order: i, value: upd.value });
      }
    }
  }
  for (let i = 0; i < snapshots.length; i++) {
    const s = snapshots[i];
    if (s.trackKey !== 'enemyToughnessDamage') continue;
    const val = s.after?.enemyToughness?.currentValue;
    if (Number.isFinite(val)) toughRawEvents.push({ timeMs: s.timeMs, phase: 1, order: i, value: val });
  }
  toughRawEvents.sort((a, b) => a.timeMs - b.timeMs || a.phase - b.phase || a.order - b.order);
  const toughPoints = [];
  for (const pt of toughRawEvents) appendCurvePoint(toughPoints, pt.timeMs, pt.value);

  const breakWindows = [];
  let openBreakStart = null;
  for (const tr of report?.targetWeakBreak?.transitions ?? []) {
    if (tr.to === 'breaking' && openBreakStart == null) {
      openBreakStart = tr.timeMs;
    } else if (tr.from === 'breaking' && openBreakStart != null) {
      breakWindows.push({ startMs: openBreakStart, endMs: tr.timeMs });
      openBreakStart = null;
    }
  }
  if (openBreakStart != null) {
    breakWindows.push({ startMs: openBreakStart, endMs: Math.max(durationMs, openBreakStart) });
  }

  const jointTarget = report?.targetEnemyPreset?.weakBreak?.jointStrikeTarget;
  const thresholds = {
    jointStrike: Number.isFinite(jointTarget?.points?.[0]) ? jointTarget.points[0] / 10000 : 0.7,
    critical: Number.isFinite(jointTarget?.largeThreshold) ? jointTarget.largeThreshold / 10000 : 0.25,
  };

  // --- Actor SP ---
  const ownSpByHitKey = new Map((report?.effects?.ownSpRecovery ?? []).map(r => [r.hitKey, r]));
  const spMap = new Map();
  let spMax = 100;

  const ensureSpSeries = (actorId, initialValue, maxValue) => {
    if (!actorId) return null;
    if (Number.isFinite(maxValue) && maxValue > 0) spMax = maxValue;
    if (!spMap.has(actorId)) {
      const points = [];
      if (Number.isFinite(initialValue)) appendCurvePoint(points, 0, initialValue);
      spMap.set(actorId, { actorId, points, events: [] });
    }
    return spMap.get(actorId);
  };

  for (const row of rawStates?.baseline?.selfEnergyByActor ?? []) {
    ensureSpSeries(row.actorId, row.finalState?.initialValue ?? 0, row.finalState?.maxValue ?? 100);
  }

  const spSnapshots = rawStates?.snapshots
    ? rawStates.snapshots.filter(s => s.trackKey === 'selfEnergyChange')
    : snapshots.filter(s => s.trackKey === 'selfEnergyChange');

  for (const snap of spSnapshots) {
    const actorId = snap.energyOwnerActorId ?? snap.actorId;
    if (!actorId) continue;
    const beforeVal = snap.before?.selfEnergy?.currentValue;
    const afterVal = snap.after?.selfEnergy?.currentValue;
    const series = ensureSpSeries(actorId, snap.before?.selfEnergy?.initialValue ?? beforeVal ?? 0, snap.after?.selfEnergy?.maxValue ?? 100);
    if (!series) continue;
    if (Number.isFinite(afterVal)) appendCurvePoint(series.points, snap.timeMs, afterVal);

    const deltaObj = deltaByHitTrack.get(`${snap.hitKey}|selfEnergyChange`);
    const delta = Number.isFinite(deltaObj?.delta)
      ? deltaObj.delta
      : (Number.isFinite(beforeVal) && Number.isFinite(afterVal) ? afterVal - beforeVal : 0);
    if (delta !== 0) {
      const ownSp = ownSpByHitKey.get(snap.hitKey);
      let label = delta < 0 ? '能量消耗' : '命中回能';
      if (ownSp?.effectName) label = ownSp.effectName;
      else if (ownSp?.kind === 'native-element-get-sp') label = '元素回能';
      else if (deltaObj?.sourceKind === 'cn-source-base-cost-policy') label = '技能耗能';
      series.events.push({
        timeMs: snap.timeMs,
        delta,
        label,
        actionId: snap.actionId ?? null,
      });
    }
  }

  for (const action of report?.actions ?? []) {
    if (action.actorId && !spMap.has(action.actorId)) {
      ensureSpSeries(action.actorId, 0, 100);
    }
  }

  return {
    durationMs,
    toughness: {
      max: toughMax,
      points: toughPoints,
      breakWindows,
      thresholds,
    },
    sp: {
      max: spMax,
      series: [...spMap.values()],
    },
    petSp: projectPetSp(report, rawStates, extra?.teamSlots),
  };
}

export const EMPTY_CN_TIMELINE_OVERLAYS = Object.freeze({
  buffBars: Object.freeze([]),
  cooldownBars: Object.freeze([]),
  markTracks: Object.freeze([]),
  enemyDebuffs: Object.freeze([]),
});

export function createCnBaselineResourceCurves({
  durationMs = 30000,
  targetToughness = 0,
  actors = [],
  baselinesByCharacter = {},
  globalBaseline = {},
  laneHeaders = [],
} = {}) {
  const effectiveDurationMs = Math.max(1000, Number(durationMs) || 30000);
  const toughMax = Math.max(0, Number(targetToughness) || 0);
  const spMax = 100;

  const spSeries = (actors ?? [])
    .filter(actor => actor?.id)
    .map(actor => {
      const charId = Number(actor.characterId);
      const baseline = (Number.isFinite(charId) ? baselinesByCharacter?.[charId] : null) ?? globalBaseline ?? {};
      const rawInit = Number(baseline?.initialEnergy ?? globalBaseline?.initialEnergy ?? 0);
      const initSp = Number.isFinite(rawInit) ? Math.max(0, Math.min(spMax, rawInit)) : 0;
      return {
        actorId: actor.id,
        points: [
          { timeMs: 0, value: initSp },
          { timeMs: effectiveDurationMs, value: initSp },
        ],
        events: [],
      };
    });

  const petSpSeries = (laneHeaders ?? [])
    .filter(slot => slot?.characterId != null && Number(slot?.petEnergy?.maxSp) > 0)
    .map(slot => {
      const maxSp = Number(slot.petEnergy.maxSp);
      const rawInit = Number(slot.petEnergy.initialSp ?? 0);
      const initSp = Number.isFinite(rawInit) ? Math.max(0, Math.min(maxSp, rawInit)) : 0;
      const ownerActorId = `actor-${slot.characterId}`;
      return {
        petInstanceId: `pet:${ownerActorId}:${slot.petEnergy.petId}`,
        petId: slot.petEnergy.petId,
        petName: slot.petEnergy.petName || '奇波',
        ownerActorId,
        slotIndex: Number(slot.slotIndex) || 0,
        maxSp,
        points: [
          { timeMs: 0, value: initSp },
          { timeMs: effectiveDurationMs, value: initSp },
        ],
        events: [],
      };
    });

  return {
    isBaseline: true,
    durationMs: effectiveDurationMs,
    toughness: {
      max: toughMax,
      points: toughMax > 0
        ? [
            { timeMs: 0, value: toughMax },
            { timeMs: effectiveDurationMs, value: toughMax },
          ]
        : [],
      breakWindows: [],
      thresholds: { jointStrike: 0.7, critical: 0.25 },
    },
    sp: {
      max: spMax,
      series: spSeries,
    },
    petSp: {
      series: petSpSeries,
    },
  };
}
