import elements from '../data/cn3217420ObservedElements.json';
import enemyCatalog from '../data/cn3217420EnemyCatalog.json';
import loadoutEffects from '../data/cn3217420LoadoutEffects.json';
import { compileCnObservedNativePropertyModifiers } from '../simulation/mechanics/cnActorPropertyEffects';
import { evaluateCnNativeFormula } from '../simulation/mechanics/cnNativeFormula';
import { bindCnElementParameterOverrides } from '../simulation/mechanics/cnSpRecovery';
import { resolveCnOwnedSkillLevel } from '../simulation/mechanics/cnSkillLevels';
import { observedEffectSourceKey } from '../simulation/runtime/effectRuntimeTimeline';
import { recoveredUnitId as unitId } from './cnRecoveredBattleEvents';

const overrides = new Map();
for (const row of elements.overrides) {
  const key = `${row.elementId}:${row.skillId}`;
  if (!overrides.has(key)) overrides.set(key, []);
  overrides.get(key).push(row);
}
const programs = new Map(elements.formulas.map(row => [row.id, row]));
const nativeElementTypes = new Map(Object.entries(elements.nativeElementIdsByType)
  .flatMap(([type, ids]) => ids.map(id => [id, type])));
const propertyType = 'ConfigTChangePropertyElementParams';
const catalogEnemyElementTypes = new Map(enemyCatalog.enemies.map(enemy => [enemy.id, enemy.elementTypes]));
export const getCnObservedElement = id => elements.elements[id];
export const getCnObservedFormula = id => programs.get(id);
export function getCnObservedTargetRestraint(enemyId) {
  const types = elements.enemyElements?.[enemyId] ?? catalogEnemyElementTypes.get(enemyId);
  const table = elements.restraint ?? enemyCatalog.restraint;
  return types ? Object.fromEntries(Object.entries(table).map(([attack, values]) =>
    [attack, types.reduce((sum, defense) => sum + (values[defense] ?? 0), 0) / 10000])) : null;
}

export function bindCnObservedElementLevel(element, skillId, levels, fallback = null) {
  const id = element.data.fields.elementConfigId;
  const primaryRows = overrides.get(`${id}:${skillId}`);
  const rows = primaryRows?.length ? primaryRows : (fallback?.overrides?.get(`${id}:${skillId}`) ?? []);
  if (!skillId) return { element, level: null, overrideRowIds: [] };
  const parentSkillId = elements.skillParents[skillId] ?? fallback?.skillParents?.get(skillId) ?? 0;
  const owned = { complete: true, levels: levels ?? {} };
  const { level, levelSourceSkillId } = resolveCnOwnedSkillLevel({ skillId, parentSkillId, owned });
  if (rows.length && levelSourceSkillId == null) throw new Error('未记录元素来源技能等级');
  const selected = rows.filter(row => row.level === level);
  if (selected.length > 1) throw new Error('元素等级参数来源重复');
  return { element: bindCnElementParameterOverrides(element, selected), level: levelSourceSkillId == null ? null : level,
    overrideRowIds: selected.map(row => row.id) };
}

// Apply/modify/remove report the receiving instance. Combine describes the
// incoming request; the authoritative layer change is the separate modify row.
export function compileCnObservedBattleProperties({ events, units, target, sourceSnapshotId,
  skillTagsByControlId = sourceSnapshotId === loadoutEffects.sourceSnapshotId ? loadoutEffects.skillTagsByControlId : null }) {
  if (sourceSnapshotId !== elements.sourceSnapshotId) throw new Error('战报属性目录与计算构建不一致');
  const commands = [], pending = [], replaced = new Set(), active = new Map();
  const seen = new Map();
  const openCasts = new Map(), observedCasts = [];
  const openTargetElements = new Map(), observedTargetElements = [];
  const recipients = new Map(Object.entries(units).filter(([, row]) => row.actorId));
  recipients.set(target.unitId, { actorId: 'target' });
  const instanceKey = event => `${event.targetId}:${event.instanceId}`;
  const position = event => [Math.floor(event.axisMs / 20), 0, event.sequence];
  const observedPosition = event => ({
    sourceSequencePath: position(event), observedLine: event.sourceLine, observedSequence: event.sequence,
  });
  const finalizeCast = (cast, stopEvent) => {
    const { startNativeKind: _k, protocolMs: _p, ...record } = cast;
    if (stopEvent) {
      record.stopTimeMs = stopEvent.axisMs;
      record.stopSequence = stopEvent.sequence;
      record.stopSequencePath = position(stopEvent);
    }
    observedCasts.push(record);
  };

  for (const event of events) {
    if ((event.type === 'cast-start' || event.type === 'cast-stop') && event.attackerId &&
        recipients.has(event.attackerId) && Number.isSafeInteger(event.skillId)) {
      const rawTags = skillTagsByControlId?.[event.skillId];
      if (!Array.isArray(rawTags) || !rawTags.includes(21)) {
        const entityId = recipients.get(event.attackerId).actorId;
        const previousCast = openCasts.get(entityId);
        if (event.type === 'cast-start') {
          const isEcho = previousCast && previousCast.skillId === event.skillId &&
            event.nativeKind === 'SyncSSkillStart' && previousCast.startNativeKind === 'CSSkillStart' &&
            previousCast.protocolMs != null && previousCast.protocolMs === event.protocolMs;
          if (!isEcho) {
            if (previousCast) finalizeCast(previousCast, event);
            openCasts.set(entityId, {
              entityId, skillId: event.skillId, skillTags: Array.isArray(rawTags) ? [...rawTags] : [],
              startTimeMs: event.axisMs, startSequence: event.sequence, startSequencePath: position(event),
              stopTimeMs: null, stopSequence: null, stopSequencePath: null,
              startNativeKind: event.nativeKind, protocolMs: event.protocolMs,
            });
          }
        } else if (previousCast && previousCast.skillId === event.skillId) {
          finalizeCast(previousCast, event);
          openCasts.delete(entityId);
        }
      }
      continue;
    }
    if (event.type !== 'buff' || !event.instanceId) continue;
    const op = event.payload.op;
    if (event.targetId === target.unitId) {
      const targetInstance = openTargetElements.get(event.instanceId);
      if (op === 2 || op === 12 || (op === 3 && event.payload.buff?.layer === 0)) {
        if (targetInstance) {
          targetInstance.stopTimeMs = event.axisMs;
          targetInstance.stopSequence = event.sequence;
          targetInstance.stopSequencePath = position(event);
          observedTargetElements.push(targetInstance);
          openTargetElements.delete(event.instanceId);
        }
      } else if ([1, 10, 11].includes(op) && Number.isSafeInteger(event.buffId)) {
        if (targetInstance) {
          targetInstance.stopTimeMs = event.axisMs;
          targetInstance.stopSequence = event.sequence;
          targetInstance.stopSequencePath = position(event);
          observedTargetElements.push(targetInstance);
        }
        openTargetElements.set(event.instanceId, {
          elementId: event.buffId, instanceId: event.instanceId,
          startTimeMs: event.axisMs, startSequence: event.sequence, startSequencePath: position(event),
          stopTimeMs: null, stopSequence: null, stopSequencePath: null,
        });
      }
    }
    if (!recipients.has(event.targetId)) continue;
    const key = instanceKey(event), previous = active.get(key);
    if (op === 2 || op === 12) {
      if (previous) commands.push({ ...previous, id: `observed-remove:${event.sequence}`, operation: 'remove',
        timeMs: event.axisMs, sourceSequencePath: position(event), modifiers: [],
        sourceIdentity: { ...previous.sourceIdentity, ...observedPosition(event) } });
      active.delete(key);
      continue;
    }
    if (op === 3) {
      const layers = event.payload.buff.layer;
      if (previous && Number.isSafeInteger(layers) && layers >= 0 && previous.stackDelta !== layers) {
        const command = { ...previous, id: `observed-layer:${event.sequence}`, operation: layers ? 'apply' : 'remove',
          timeMs: event.axisMs, sourceSequencePath: position(event), stackDelta: layers, maxStacks: Math.max(1, layers),
          sourceIdentity: { ...previous.sourceIdentity, ...observedPosition(event) } };
        commands.push(command);
        if (layers) active.set(key, command);
        else active.delete(key);
      }
      continue;
    }
    if (![1, 10, 11].includes(op)) continue;
    const definition = getCnObservedElement(event.buffId);
    const nativeType = definition?.source.type ?? nativeElementTypes.get(event.buffId);
    if (!definition && Number.isSafeInteger(event.buffId) && (nativeType == null || nativeType === propertyType)) {
      pending.push({ elementId: event.buffId, sourceLine: event.sourceLine, nativeType: nativeType ?? null,
        reason: nativeType ? '同版属性元素缺少观测定义' : '同版未记录原生元素类型' });
    }
    if (definition?.source.type !== propertyType) continue;
    const fields = definition.data.fields;
    // Room 20002 already sets property 221 on the selected template.
    if (event.buffId === 17001314) continue;
    const layers = event.payload.buff.layer;
    const recipient = recipients.get(event.targetId);
    const targetKind = event.targetId === target.unitId ? 'enemy' : 'actor';
    const buff = event.payload.buff, sourceId = unitId(buff.source_id) ?? event.attackerId;
    const source = units[sourceId], receiver = units[event.targetId];
    try {
      if (!Number.isSafeInteger(layers) || layers < 1) throw new Error('实例层数缺失');
      const { element, level, overrideRowIds } = bindCnObservedElementLevel(definition, event.skillId, source?.skills);
      const modifiers = compileCnObservedNativePropertyModifiers({ element, formulas: elements.formulas, evaluate: (id, parameters) =>
        evaluateCnNativeFormula({ program: getCnObservedFormula(id), parameters, resolveProperty: item => {
          const entity = item.targetType === 3 ? source : item.targetType === 1 ? receiver : null;
          if (item.isFilter || item.prefix !== 1 || !entity) throw new Error('属性来源实体未确认');
          if (item.customInt === 0 && item.typeInt === -19 && Number.isSafeInteger(entity.grade)) return entity.grade;
          const attrRow = entity.panel?.attributes.find(row => row.id === item.typeInt);
          // CombatNumericalCalculationUtility customInt=4 reads BattlePropertyData.baseValue
          // (unclamped RefreshBaseProperty result), distinct from clamped GetPropertyValue.
          const value = attrRow ? (attrRow.baseRawValue ?? attrRow.effectiveValue) : undefined;
          if (item.customInt === 4 && Number.isFinite(value)) return value;
          throw new Error('属性公式需要未记录的实体状态');
        }}) });
      if (!modifiers?.length) throw new Error('属性条件或周期状态未闭合');
      // DamageEventTriggerUtility.OnBeforeReceiveAttack never fires startCalculateDamageHandler
      // on the receiving target; reject enemy-side checkType=2 calculation conditions explicitly.
      if (targetKind === 'enemy' && modifiers.some(modifier => modifier.calculationCondition))
        throw new Error('敌方计算期属性条件未闭合');
      const identity = { asset: definition.source.assetPath, localId: definition.source.localId,
        elementConfigId: event.buffId, sameFrameVisibility: 'strict-source-sequence',
        observedInstanceId: event.instanceId, ...observedPosition(event),
        recordedCombatProperty: true, skillId: event.skillId, skillLevel: level, overrideRowIds };
      const command = {
        id: `observed-apply:${event.sequence}`, effectId: `observed-property:${key}`,
        effectName: fields.elementNameVS?.value || String(event.buffId), operation: 'apply',
        targetKind, targetId: recipient.actorId, sourceActorId: source?.actorId ?? null,
        timeMs: event.axisMs, durationMs: null, sourceSequencePath: position(event),
        stackMode: 'replace', stackDelta: layers, maxStacks: layers, sourceIdentity: identity,
        sourceStatus: 'verified-battle-effect-generated', generatedVerified: true, appliedToCalculators: true, modifiers,
      };
      active.set(key, command);
      commands.push(command);
      replaced.add(observedEffectSourceKey(identity, targetKind, command.targetId));
      seen.set(event.buffId, (seen.get(event.buffId) ?? 0) + 1);
    } catch (error) {
      pending.push({ elementId: event.buffId, sourceLine: event.sourceLine, reason: error.message });
    }
  }
  for (const cast of openCasts.values()) finalizeCast(cast, null);
  for (const row of openTargetElements.values()) observedTargetElements.push(row);
  return { commands, replaced: [...replaced], seen: Object.fromEntries(seen), pending, observedCasts, observedTargetElements };
}
