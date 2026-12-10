import { createCnRecoveredBattleAxis, alignCnRecoveredCalculationActions } from './cnRecoveredBattleAxis';
import { normalizeCnPlanning } from './cnPlanningDraft';
import { CN_PLANNING_INPUT_STEP_MS, snapCnPlanningInputMs } from './cnPlanningTimeline';
import { resolveCnSkillConfiguration } from '../simulation/mechanics/cnSkillLevels';
import { compileCnProtocolAttributes } from '../simulation/mechanics/cnProtocolAttributes';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../simulation/compiler/cnSourceSnapshot';
import { compileCnObservedBattleProperties, getCnObservedTargetRestraint } from './cnObservedBattleProperties';
import { selectCnObservedAbyssContacts } from './cnObservedAbyssDamage';
import { inspectCnOpeningAttributeModules, extractCnCapturedModuleSkills } from './cnRecoveredAbyssRounds';

function readRecordedSpTransition(log, cast, hero) {
  const prior = log.events.findLast(row => row.sequence < cast.sequence &&
    cast.timeMs - row.timeMs <= 1500 && (
      row.type === 'hp-state' && row.targetId === hero.unitId && Number.isSafeInteger(row.spAfter) ||
      row.type === 'damage' && row.attackerId === hero.unitId && Number.isSafeInteger(row.payload.from_sp)
    ));
  const next = log.events.find(row => row.sequence > cast.sequence &&
    row.timeMs - cast.timeMs <= 100 && row.type === 'hp-state' && row.targetId === hero.unitId && Number.isSafeInteger(row.spAfter));
  if (!prior || !next) return null;
  const before = prior.type === 'damage' ? prior.payload.from_sp : prior.spAfter;
  return { before, after: next.spAfter, beforeLine: prior.sourceLine, afterLine: next.sourceLine };
}

const f32 = Math.fround;
function buildPublicBetaPropertyBounds(battleInfo) {
  const ratioOf = kind => kind === 1 ? 10000 : kind === 2 ? 1000 : 1;
  return Object.fromEntries((battleInfo ?? []).map(row => [row.attrVal, {
    ratio: ratioOf(row.isCalRatio),
    useMin: Boolean(row.useMininumValue),
    min: Number(row.minimumValue ?? 0),
    useMax: Boolean(row.useMaximumValue),
    max: Number(row.maximumValue ?? 0),
  }]));
}
// Public beta 3217420 BattlePropertyData.RefreshBaseProperty computes
// externalBaseProperty * (1f + externalPercentValue) + externalExtraValue in IEEE 754 float32
// without clamping; clamping only happens in GetPropertyValue using TDBattleInfo bounds.
function applyPublicBetaFloat32Panel(panel, sourceSnapshotId, propertyBounds) {
  if (!panel || sourceSnapshotId !== CN_PUBLIC_BETA_SOURCE_ID) return panel;
  return {
    ...panel,
    propertyPrecision: 'float32',
    propertyBounds,
    attributes: panel.attributes.map(row => {
      if (row.id >= 1000) return row;
      const baseRaw = f32(f32(f32(row.baseValue) * f32(1 + f32(row.percent))) + f32(row.extraValue));
      const bound = propertyBounds?.[row.id];
      const ratio = bound?.ratio ?? 1;
      const denom = row.id === 8 ? ratio : 1;
      let effective = f32(baseRaw / denom);
      if (bound?.useMin) effective = Math.max(effective, f32(bound.min / ratio));
      if (bound?.useMax) effective = Math.min(effective, f32(bound.max / ratio));
      return {
        ...row,
        baseRawValue: baseRaw,
        effectiveValue: effective,
      };
    }),
  };
}

export function prepareCnRecoveredAbyssOptions({ round, catalog, cultivation, skillEntries, target = round.enemies[0],
  includeObservedProperties = true, recordedContacts = false, skillTagsByControlId }) {
  if (!round.enemies.includes(target)) throw new Error('请选择本轮出场的深渊目标');
  const axis = createCnRecoveredBattleAxis(round.log, catalog, 'abyss-reference');
  const baselinesByCharacter = {};
  const actors = {};
  const units = {};
  const knownEntries = new Set(skillEntries.map(row => `${row.skillEntryId}:${row.skillLv}`));
  const companionsByUnit = new Map((round.companions ?? []).map((pet, index) => [pet.unitId, `recorded-companion:${index}`]));
  const propertyBounds = catalog.sourceSnapshotId === CN_PUBLIC_BETA_SOURCE_ID
    ? buildPublicBetaPropertyBounds(cultivation.tables.battle_info) : null;
  const elementPropertyIds = Object.fromEntries(cultivation.tables.battle_info
    .filter(row => row.attrVal >= 51 && row.attrVal <= 60).map(row => [row.elementType, row.attrVal]));
  for (const hero of [...round.combatants, ...(round.companions ?? [])]) {
    const { configurationId: id } = hero;
    const definition = catalog.characters.find(row => row.characterId === id);
    const isPet = !definition || hero.kind === 'pet';
    const panelStatus = inspectCnOpeningAttributeModules(hero.sourceAttributes, isPet ? 'pet' : 'hero');
    const modules = panelStatus.complete ? hero.sourceAttributes.map(module => ({
      moduleType: module.module_type,
      subModules: (module.sub_modules ?? []).map(sub => ({
        id: sub.sub_module_id,
        attributes: (sub.attrs?.attrs ?? []).map(row => ({ attrId: row.attr_id, attrVal: row.attr_val })),
        skills: (sub.skills?.skills ?? []).filter(row => knownEntries.has(`${row.skill_id}:${row.skill_lv}`))
          .map(row => ({ skillId: row.skill_id, skillLv: row.skill_lv })),
      })),
    })) : [];
    const protocolAttributes = { kind: 'cn-fight-attribute-modules', source: {
      kind: 'captured-opening-snapshot', sourceSnapshotId: catalog.sourceSnapshotId, line: hero.configurationSourceLine,
    }, modules };
    const compile = () => applyPublicBetaFloat32Panel(compileCnProtocolAttributes({
      binding: protocolAttributes, battleInfo: cultivation.tables.battle_info, skillEntries,
    }), catalog.sourceSnapshotId, propertyBounds);
    if (isPet) {
      let panel = null;
      if (panelStatus.complete) {
        try { panel = compile(); } catch { /* No inferred companion panel. */ }
      }
      const owner = round.combatants.find(actor =>
        (hero.ownerUnitId ? actor.unitId === hero.ownerUnitId : hero.slot != null && actor.slot === hero.slot));
      units[hero.unitId] = { actorId: companionsByUnit.get(hero.unitId), panel, skills: capturedSkillLevels(hero.effectSkills), grade: owner?.grade };
      continue;
    }
    if (!panelStatus.complete) {
      const detail = !panelStatus.presentTypes.length
        ? '缺少开局属性面板模块'
        : panelStatus.duplicateTypes.length
          ? `开局属性面板存在重复模块 ${panelStatus.duplicateTypes.join('/')}`
          : panelStatus.missingTypes.length
            ? `开局属性面板模块不完整（缺少模块 ${panelStatus.missingTypes.join('/')}）`
            : `开局属性面板缺少关键基础属性（${panelStatus.missingBasicAttrIds.join('/')}）`;
      throw new Error(`实战角色 ${hero.name} ${detail}，无法复算`);
    }
    const panel = compile();
    const value = attributeId => panel.attributes.find(row => row.id === attributeId)?.effectiveValue;
    const skills = Object.fromEntries(hero.sourceSkills.map(row => [row.skill_id, row.skill_lv]));
    const skillBaseLevels = Object.fromEntries(definition.skillLevelSlots.map(slot => [slot.skillId, skills[slot.skillId]]));
    const firstCast = round.log.events.find(row => row.type === 'cast-start' && row.attackerId === hero.unitId &&
      definition.actions.some(action => action.skillId === row.skillId));
    const startEnergy = round.log.events.find(row => row.type === 'hp-state' && row.targetId === hero.unitId &&
      row.spAfter != null && row.sequence < (firstCast?.sequence ?? Infinity))?.spAfter;
    const referenceCharacterLevel = hero.characterSnapshot?.level ?? 50;
    const openingPanel = { kind: 'captured-opening-panel', source: panel.source,
      ...(panel.propertyPrecision ? { propertyPrecision: panel.propertyPrecision, propertyBounds: panel.propertyBounds } : {}),
      attributes: panel.attributes, elementPropertyIds };
    baselinesByCharacter[id] = { attack: value(1), actorDefense: value(3), actorMaxHp: value(5),
      mastery: value(229), breakValue: value(230), skillBaseLevels, skillLevel: 1, referenceCharacterLevel,
      initialEnergy: startEnergy ?? 0, nativePanel: 0, nativeLoadout: 0, firstPassiveStartup: 1,
      capturedOpeningPanel: openingPanel };
    actors[id] = { skills, effectSkills: capturedSkillLevels(hero.effectSkills), grade: hero.grade,
      panel: openingPanel, referenceCharacterLevel, levelSource: hero.levelSource ?? 'reference-level',
      initialEnergySource: startEnergy == null ? 'reference-zero' : 'recorded-opening-state' };
    units[hero.unitId] = { actorId: `actor-${id}`, grade: hero.grade, panel,
      skills: { ...skills, ...capturedSkillLevels(hero.effectSkills) } };
  }
  const observedProperties = includeObservedProperties ? compileCnObservedBattleProperties({
    events: round.log.events, units, target, sourceSnapshotId: catalog.sourceSnapshotId,
    ...(skillTagsByControlId ? { skillTagsByControlId } : {}),
  }) : null;
  const companions = (round.companions ?? []).map(pet => {
    const observed = units[pet.unitId];
    const characterId = round.combatants.find(hero =>
      (pet.ownerUnitId ? hero.unitId === pet.ownerUnitId : pet.slot != null && hero.slot === pet.slot))?.configurationId;
    const level = pet.petSnapshot?.lv;
    return observed?.panel && Number.isSafeInteger(characterId) && Number.isSafeInteger(level) && level > 0 ? {
      ownerCharacterId: characterId, petId: pet.configurationId, entityId: observed.actorId, level, skills: observed.skills,
      capturedModuleSkills: Array.isArray(pet.capturedModuleSkills)
        ? pet.capturedModuleSkills.map(({ moduleType, subModuleId, skillId, skillLv }) => ({ moduleType, subModuleId, skillId, skillLv }))
        : extractCnCapturedModuleSkills(pet.sourceAttributes, [5]),
      panel: { kind: 'captured-opening-panel', source: observed.panel.source,
        ...(observed.panel.propertyPrecision ? { propertyPrecision: observed.panel.propertyPrecision, propertyBounds: observed.panel.propertyBounds } : {}),
        attributes: observed.panel.attributes, elementPropertyIds },
    } : null;
  });
  const actionById = new Map(axis.actions.map(row => [row.id, row]));
  const castObservations = axis.replay.blocks.filter(row => row.type === 'skill' && row.actorId &&
    (row.editable || row.actionKind === 'star-carry')).map(block => {
      const cast = round.log.events[block.eventSequence - 1];
      const actorCharacterId = actionById.get(block.id)?.actorCharacterId ?? Number(block.actorId.slice('actor-'.length));
      const hero = round.combatants.find(row => row.configurationId === actorCharacterId);
      return { id: block.id, skillId: block.skillId, actorCharacterId, startMs: block.startMs,
        stopMs: block.durationMs == null ? null : block.startMs + block.durationMs, sourceLine: cast.sourceLine,
        spTransition: hero.sourceSkills.some(row => row.skill_id === block.skillId && row.skill_slot === 4)
          ? readRecordedSpTransition(round.log, cast, hero) : null,
      };
    });
  const switches = axis.actions.filter(row => row.type === 'switch');
  const schedule = alignCnRecoveredCalculationActions([...castObservations, ...switches], axis.replay);
  const scheduleById = new Map(schedule.map(row => [row.id, row]));
  const departures = switches.map((row, index) => {
    const sequence = scheduleById.get(row.id).recoveredInputTiming.sourceSequence;
    const next = switches[index + 1];
    const nextSequence = next ? scheduleById.get(next.id).recoveredInputTiming.sourceSequence : Infinity;
    const caster = round.combatants.find(hero => hero.configurationId === row.actorCharacterId);
    const end = round.log.events.find(event => event.type === 'switch-end' && event.attackerId === caster.unitId &&
      event.sequence > sequence && event.sequence < nextSequence);
    return { requestId: row.id, leftAtMs: end
      ? Math.max(scheduleById.get(row.id).startMs, snapCnPlanningInputMs(end.axisMs)) : null };
  });
  const actions = axis.actions.map(row => ({ ...row, startMs: scheduleById.get(row.id).startMs,
    recoveredInputTiming: scheduleById.get(row.id).recoveredInputTiming }));
  const observationMs = CN_PLANNING_INPUT_STEP_MS * Math.ceil(
    Math.max(round.log.battle.captureMs, schedule.at(-1).startMs + CN_PLANNING_INPUT_STEP_MS) / CN_PLANNING_INPUT_STEP_MS
  );
  const rawTargetAvailableAtMs = Number.isFinite(target?.targetAvailableAtMs)
    ? target.targetAvailableAtMs
    : Number.isFinite(target?.appearanceMs)
      ? Math.max(0, target.appearanceMs)
      : null;
  return {
    planning: normalizeCnPlanning({ mode: 'cn-current-source-planning', source: catalog }),
    actions, teamSlots: axis.heroIds.map((characterId, index) => ({ characterId, slotId: `slot-${index + 1}` })),
    activeCharacterId: axis.initialCharacterId, initialActorId: `actor-${axis.initialCharacterId}`,
    baselinesByCharacter, observationMs,
    targetAvailableAtMs: rawTargetAvailableAtMs ?? 0,
    ...(rawTargetAvailableAtMs == null ? { targetAvailableAtMsPending: true } : {}),
    baseline: { ...baselinesByCharacter[axis.initialCharacterId], targetEnemyPreset: {
      enemyId: target.enemyId, packId: target.packId, level: target.level, abyssRoomId: round.room.roomId, spawnObjectId: target.spawnObjectId,
    } },
    ...(recordedContacts ? { observedDamageContacts: selectCnObservedAbyssContacts(round, target) } : {}),
    recoveredAbyssCasts: { actors, companions, departures, observedProperties, targetRestraint: getCnObservedTargetRestraint(target.enemyId),
      casts: castObservations.map(row => scheduleById.get(row.id)) },
  };
}

function capturedSkillLevels(skills) {
  return Object.fromEntries((skills ?? []).filter(row => Number.isSafeInteger(row.skill_id) &&
    row.skill_id > 0 && Number.isSafeInteger(row.skill_lv)).map(row => [row.skill_id, row.skill_lv]));
}

// These skill starts were already executed in the recording. Assemble their
// known native controls and stops for the existing core instead of submitting
// a second set of key presses through its predicted permission windows.
export function bindCnRecoveredAbyssCasts(input, reference) {
  if (!reference) return input;
  const { project, cnCombatContract: contract, gameData } = input;
  if (!project.metadata?.targetEnemyPreset?.abyss || !contract.teamSwitchState)
    throw new Error('深渊实战施放需要来源关卡与已还原的队伍切换');
  const skips = [], casts = [], spCosts = [];
  for (const row of reference.casts) {
    const actor = project.actors.find(item => item.characterId === row.actorCharacterId);
    const bundle = gameData.heroBundles.find(item => item.hero.id === row.actorCharacterId);
    const skill = bundle?.skills.find(item => item.skillId === row.skillId);
    const levels = reference.actors[row.actorCharacterId]?.skills;
    const programs = contract.automaticActionPrograms.templates;
    const fail = reason => skips.push({ id: row.id, sourceLine: row.sourceLine, skillId: row.skillId, reason });
    if (!actor || !skill || !Number.isSafeInteger(levels?.[row.skillId])) {
      fail('当前来源缺少原生技能或本次施放等级');
      continue;
    }
    const owned = { complete: true, levels: { ...actor.nativeOwnedSkills.levels, ...levels } };
    if (!programs.some(template => template.ownerKey === bundle.ownerKey && template.skillId === skill.skillId)) {
      fail('当前来源缺少该原生控制的可执行程序');
      continue;
    }
    if (row.stopMs == null) {
      fail('未记录到唯一技能停止');
      continue;
    }
    let skillLevel, configuration;
    try { ({ configurationLevel: skillLevel, configuration } = resolveCnSkillConfiguration({ skill, owned })); }
    catch (error) { fail(error.message); continue; }
    const cost = configuration.sourceRow.spCost, sp = row.spTransition;
    if (cost > 0 && sp && sp.before - sp.after === cost && sp.before <= actor.stats.maxSp && sp.after >= 0)
      spCosts.push({ ...sp, actionId: row.id, actorId: actor.id, amount: cost });
    casts.push({
      id: row.id, type: 'skill', actorId: actor.id, targetId: project.enemy.id, skillId: row.skillId,
      skillLevel, startMs: row.startMs,
      stopMs: Math.max(row.startMs + CN_PLANNING_INPUT_STEP_MS, snapCnPlanningInputMs(row.stopMs)),
    });
  }
  if (!casts.length) throw new Error('当前来源没有可复算的实战施放');
  for (const actor of project.actors) {
    const observed = reference.actors[actor.characterId];
    actor.nativeOwnedSkills = { complete: true, levels: { ...actor.nativeOwnedSkills.levels, ...observed.skills } };
    actor.cnReferenceAttributes = observed.panel;
    actor.recordedHeroGrade = observed.grade;
  }
  casts.sort((a, b) => a.startMs - b.startMs);
  project.actions = casts.map(({ stopMs, ...cast }, index) => {
    const next = casts.slice(index + 1).find(row => row.actorId === cast.actorId);
    return { ...cast, durationMs: Math.min(stopMs, next?.startMs ?? Infinity, project.time.durationMs) - cast.startMs };
  });
  project.metadata.recoveredAbyssCalculation = {
    policy: 'recorded-native-casts-fixed-target', recoveredCastCount: casts.length, skippedCasts: skips,
    spCheckpoints: spCosts,
    observedProperties: reference.observedProperties ? {
      applied: reference.observedProperties.seen, pending: reference.observedProperties.pending,
      commandCount: reference.observedProperties.commands.length,
    } : null,
    actors: Object.entries(reference.actors).map(([characterId, actor]) => ({
      characterId: Number(characterId), level: actor.referenceCharacterLevel, levelSource: actor.levelSource,
      initialEnergySource: actor.initialEnergySource,
    })),
  };
  // Entry and exit casts live in project.actions with their observed times.
  // The underlying team still shares the world and the foreground timeline.
  contract.teamSwitchState = { ...contract.teamSwitchState, generated: [], releases: [] };
  contract.recoveredAbyssCasts = { policy: 'observed-native-casts', departures: reference.departures, spCosts };
  contract.recordedTargetRestraint = reference.targetRestraint;
  if (reference.observedProperties) contract.recordedPropertyEffects = {
    policy: 'recorded-native-property-instances', commands: reference.observedProperties.commands,
    replaced: reference.observedProperties.replaced,
    ...(reference.observedProperties.observedCasts?.length ? { observedCasts: reference.observedProperties.observedCasts } : {}),
    ...(reference.observedProperties.observedTargetElements?.length ? { observedTargetElements: reference.observedProperties.observedTargetElements } : {}),
  };
  delete contract.normalInputGestures;
  return input;
}
