import { getCnAbyssRooms, resolveCnEnemyPreset } from '../data/cnEnemyPresets';
import { recoveredUnitId as unitId } from './cnRecoveredBattleEvents';
import { parseCnRecoveredBattleReport } from './cnRecoveredBattleReport';

// Native 3217420 HeroAttrModuleType (0..12):
// Hero opening panel emits all 9 hero modules (0 Basic, 1 Soulessence, 2 Ornament,
// 3 WorldBuff, 8 GlobalBonus, 9 HeroPlaybale, 10 HeroGrade, 11 PetFavor, 12 HomeTotem);
// Pet opening panel emits all 3 pet modules (4 PetInherent, 5 PetGen, 6 PetSpeed).
// Module 7 (HamtElement) is runtime battle-element state excluded from opening panels.
export const CN_HERO_OPENING_ATTR_MODULE_TYPES = Object.freeze([0, 1, 2, 3, 8, 9, 10, 11, 12]);
export const CN_PET_OPENING_ATTR_MODULE_TYPES = Object.freeze([4, 5, 6]);
// Core combat base panel attributes always populated in HamtHeroBasic (0/0) and HamtPetInherent (4/0)
// and required by formal combat evaluation (ATK=1, DEF=3, MaxHP=5, CRI=7, CRI_DMG=8, Mastery=229, Break=230).
// Genuine zero values (attr_val === 0) are accepted; missing entries are rejected.
export const CN_REQUIRED_OPENING_BASIC_ATTR_IDS = Object.freeze([1, 3, 5, 7, 8, 229, 230]);

export function extractCnCapturedModuleSkills(modules, moduleTypes = null) {
  const allowed = moduleTypes ? new Set(moduleTypes) : null;
  return (modules ?? [])
    .filter(module => allowed == null || allowed.has(module?.module_type))
    .flatMap(module => (module.sub_modules ?? []).flatMap(sub =>
      (sub.skills?.skills ?? [])
        .filter(skill => Number.isSafeInteger(skill?.skill_id) && skill.skill_id > 0 && Number.isSafeInteger(skill?.skill_lv))
        .map(skill => ({
          moduleType: module.module_type,
          subModuleId: Number.isSafeInteger(sub.sub_module_id) ? sub.sub_module_id : 0,
          skillId: skill.skill_id,
          skillLv: skill.skill_lv,
        }))));
}

export function inspectCnOpeningAttributeModules(modules, kind) {
  const required = kind === 'pet' ? CN_PET_OPENING_ATTR_MODULE_TYPES : CN_HERO_OPENING_ATTR_MODULE_TYPES;
  const basicType = kind === 'pet' ? 4 : 0;
  if (!Array.isArray(modules) || !modules.length) {
    return {
      complete: false, presentTypes: [], missingTypes: [...required], duplicateTypes: [],
      hasBasicAttrs: false, missingBasicAttrIds: [...CN_REQUIRED_OPENING_BASIC_ATTR_IDS],
    };
  }
  const present = new Set();
  const duplicates = new Set();
  const basicAttrIds = new Set();
  for (const mod of modules) {
    const type = mod?.module_type;
    if (!Number.isInteger(type) || type < 0 || type > 12) continue;
    if (present.has(type)) duplicates.add(type);
    present.add(type);
    if (type === basicType) {
      const sub0 = (mod.sub_modules ?? []).find(sub => sub?.sub_module_id === 0);
      for (const entry of sub0?.attrs?.attrs ?? []) {
        if (Number.isInteger(entry?.attr_id) && Number.isSafeInteger(entry?.attr_val)) {
          basicAttrIds.add(entry.attr_id);
        }
      }
    }
  }
  const missingTypes = required.filter(type => !present.has(type));
  const missingBasicAttrIds = CN_REQUIRED_OPENING_BASIC_ATTR_IDS.filter(id => !basicAttrIds.has(id));
  const hasBasicAttrs = missingBasicAttrIds.length === 0;
  return {
    complete: duplicates.size === 0 && missingTypes.length === 0 && hasBasicAttrs,
    presentTypes: [...present].sort((a, b) => a - b),
    missingTypes,
    duplicateTypes: [...duplicates].sort((a, b) => a - b),
    hasBasicAttrs,
    missingBasicAttrIds,
  };
}

const isCompleteOpeningRow = (row, kind) => inspectCnOpeningAttributeModules(row?.modules, kind).complete;
const hasAnyModules = row => Array.isArray(row?.modules) && row.modules.length > 0;

function selectOpeningEntityFromCandidates(candidates, kind) {
  if (!candidates.length) return null;
  // 1) Earliest opening-boundary packet that carries a complete native module & basic-attr set.
  const complete = candidates.find(item => isCompleteOpeningRow(item.row, kind));
  if (complete) return complete;
  // 2) Opening-boundary disjoint module_type split (e.g. [0,1,2] + [3,8,9,10,11,12]) with zero overlap.
  const withModules = candidates.filter(item => hasAnyModules(item.row));
  if (withModules.length > 1) {
    const byType = new Map();
    let conflict = false;
    let lastLine = withModules[0].line;
    for (const item of withModules) {
      for (const mod of item.row.modules) {
        const type = mod?.module_type;
        if (!Number.isInteger(type) || type < 0 || type > 12) { conflict = true; break; }
        if (byType.has(type)) { conflict = true; break; }
        byType.set(type, mod);
      }
      if (conflict) break;
      lastLine = item.line;
    }
    if (!conflict) {
      const mergedModules = [...byType.values()];
      if (inspectCnOpeningAttributeModules(mergedModules, kind).complete) {
        return { ...withModules[0], line: lastLine, row: { ...withModules[0].row, modules: mergedModules } };
      }
    }
  }
  // 3) Permanently incomplete within opening boundary: keep the richest partial row for read-only axis
  //    recovery; prepareCnRecoveredAbyssOptions rejects incomplete panels explicitly before calculation.
  let best = candidates[0];
  let bestScore = inspectCnOpeningAttributeModules(best.row?.modules, kind).presentTypes.length;
  for (const item of candidates.slice(1)) {
    const score = inspectCnOpeningAttributeModules(item.row?.modules, kind).presentTypes.length;
    if (score > bestScore) { best = item; bestScore = score; }
  }
  return best;
}

function indexCombatOpeningBoundaries(timeline, enemyUnitIds) {
  let firstEnemyHurtIndex = Infinity;
  const firstCastByUnit = new Map();
  const firstHurtByUnit = new Map();
  for (let i = 0; i < timeline.length; i++) {
    const row = timeline[i];
    if (row.kind === 'hurt_info') {
      const tarId = unitId(row.expanded?.tar_id);
      const fromId = unitId(row.expanded?.from_id);
      if (tarId && !firstHurtByUnit.has(tarId)) firstHurtByUnit.set(tarId, i);
      if (fromId && !firstHurtByUnit.has(fromId)) firstHurtByUnit.set(fromId, i);
      if (firstEnemyHurtIndex === Infinity &&
          (!enemyUnitIds.size || (tarId && enemyUnitIds.has(tarId)) || (fromId && enemyUnitIds.has(fromId)))) {
        firstEnemyHurtIndex = i;
      }
    } else if (row.kind === 'CSSkillStart' || row.kind === 'SyncSSkillStart') {
      const actorId = unitId(row.data?.unit_id);
      if (actorId && !firstCastByUnit.has(actorId)) firstCastByUnit.set(actorId, i);
    }
  }
  return {
    isBeforeCombat: (packetIndex, unitIds) => {
      if (packetIndex >= firstEnemyHurtIndex) return false;
      for (const id of unitIds) {
        if (packetIndex >= (firstCastByUnit.get(id) ?? Infinity)) return false;
        if (packetIndex >= (firstHurtByUnit.get(id) ?? Infinity)) return false;
      }
      return true;
    },
  };
}

function readCombatants(timeline, report, catalog, enemyUnitIds = new Set()) {
  const syncPackets = [];
  for (let index = 0; index < timeline.length; index++) {
    const packet = timeline[index];
    if (packet.kind === 'SCHeroAttrInfoSync' && packet.source.direction === 's2c') {
      syncPackets.push({ packet, index });
    }
  }
  const lockPacket = timeline.find(row => row.kind === 'SCAbyssHeroInfoSync' && row.source.direction === 's2c');
  const boundaries = indexCombatOpeningBoundaries(timeline, enemyUnitIds);
  const known = report.configurationSnapshot.participants;

  let selectedEntries = [];
  const lockedHeroByGuid = new Map();
  const lockedOwnerByPetGuid = new Map();

  if (lockPacket) {
    const locked = Array.isArray(lockPacket.data?.heros) ? lockPacket.data.heros : [];
    if (!locked.length) return [];
    const lockedHeroes = [];
    const requiredPetGuids = new Set();
    for (const item of locked) {
      const guid = unitId(item?.guid);
      const confId = item?.conf_id;
      const catalogHero = Number.isSafeInteger(confId)
        ? catalog.characters.find(entry => entry.characterId === confId) : null;
      if (!guid || !catalogHero || lockedHeroByGuid.has(guid)) return [];
      const petGuid = unitId(item?.pet_id);
      if (petGuid) {
        if (requiredPetGuids.has(petGuid)) return [];
        requiredPetGuids.add(petGuid);
        lockedOwnerByPetGuid.set(petGuid, guid);
      }
      const entry = { guid, confId, petGuid, locked: item };
      lockedHeroByGuid.set(guid, entry);
      lockedHeroes.push(entry);
    }

    const lockedSquadIds = new Set([...lockedHeroByGuid.keys(), ...requiredPetGuids]);
    const openingSyncPackets = syncPackets.filter(({ index }) => boundaries.isBeforeCombat(index, lockedSquadIds));

    const extractLockedFromPacket = (packet, requireComplete = false) => {
      const heroes = new Map();
      const pets = new Map();
      for (const row of packet.data?.heros ?? []) {
        const id = unitId(row?.hero_guid);
        if (!id) continue;
        if (row.type === 30) {
          const lock = lockedHeroByGuid.get(id);
          if (lock && row.hero_conf_id === lock.confId && !heroes.has(id) &&
              (!requireComplete || isCompleteOpeningRow(row, 'hero'))) {
            heroes.set(id, { row, line: packet.source.line, kind: 'hero', lock });
          }
        } else if (row.type === 31 && requiredPetGuids.has(id) && !pets.has(id) &&
            (!requireComplete || isCompleteOpeningRow(row, 'pet'))) {
          pets.set(id, { row, line: packet.source.line, kind: 'pet', ownerUnitId: lockedOwnerByPetGuid.get(id) });
        }
      }
      return { heroes, pets };
    };

    // Prefer the first single opening-boundary SCHeroAttrInfoSync that carries the complete
    // locked squad with full native opening modules & basic attributes.
    let complete = null;
    for (const { packet } of openingSyncPackets) {
      const candidate = extractLockedFromPacket(packet, true);
      if (candidate.heroes.size === lockedHeroes.length && candidate.pets.size === requiredPetGuids.size) {
        complete = candidate;
        break;
      }
    }
    if (!complete) {
      const heroCandidates = new Map();
      const petCandidates = new Map();
      const collect = (bucket, partial) => {
        for (const [id, item] of partial) {
          let list = bucket.get(id);
          if (!list) { list = []; bucket.set(id, list); }
          list.push(item);
        }
      };
      for (const { packet } of openingSyncPackets) {
        const partial = extractLockedFromPacket(packet, false);
        collect(heroCandidates, partial.heroes);
        collect(petCandidates, partial.pets);
      }
      const heroes = new Map();
      const pets = new Map();
      for (const [id, list] of heroCandidates) {
        const chosen = selectOpeningEntityFromCandidates(list, 'hero');
        if (chosen) heroes.set(id, chosen);
      }
      for (const [id, list] of petCandidates) {
        const chosen = selectOpeningEntityFromCandidates(list, 'pet');
        if (chosen) pets.set(id, chosen);
      }
      if (heroes.size !== lockedHeroes.length || pets.size !== requiredPetGuids.size) return [];
      complete = { heroes, pets };
    }
    // Preserve locked squad order for heroes, followed by their explicitly bound pets.
    selectedEntries = [
      ...lockedHeroes.map(entry => complete.heroes.get(entry.guid)),
      ...lockedHeroes.filter(entry => entry.petGuid).map(entry => complete.pets.get(entry.petGuid)),
    ];
  } else {
    // Legacy reports without SCAbyssHeroInfoSync: stay strictly within the opening-boundary
    // SCHeroAttrInfoSync (never backfilling from post-combat packets or unioning foreign updates).
    const packetSquadIds = packet => {
      const ids = new Set();
      for (const row of packet.data?.heros ?? []) {
        const id = unitId(row?.hero_guid);
        if (!id) continue;
        if ((row.type === 30 && catalog.characters.some(item => item.characterId === row.hero_conf_id)) || row.type === 31) {
          ids.add(id);
        }
      }
      return ids;
    };
    const openingSyncPackets = syncPackets.filter(({ packet, index }) => {
      const ids = packetSquadIds(packet);
      return ids.size > 0 && boundaries.isBeforeCombat(index, ids);
    });
    const hasCatalogHero = (packet, mode) => (packet.data?.heros ?? []).some(row =>
      row.type === 30 &&
      catalog.characters.some(item => item.characterId === row.hero_conf_id) &&
      (mode === 'complete' ? isCompleteOpeningRow(row, 'hero') : mode === 'any-modules' ? hasAnyModules(row) : true));
    const opening = (openingSyncPackets.find(({ packet }) => hasCatalogHero(packet, 'complete')) ??
      openingSyncPackets.find(({ packet }) => hasCatalogHero(packet, 'any-modules')) ??
      openingSyncPackets.find(({ packet }) => hasCatalogHero(packet, 'any')))?.packet;
    const seen = new Set();
    for (const row of opening?.data?.heros ?? []) {
      const id = unitId(row?.hero_guid);
      if (!id || seen.has(id)) continue;
      const hero = row.type === 30 && catalog.characters.find(item => item.characterId === row.hero_conf_id);
      const kind = hero ? 'hero' : row.type === 31 ? 'pet' : null;
      if (!kind) continue;
      seen.add(id);
      selectedEntries.push({ row, line: opening.source.line, kind });
    }
  }

  const slotByHeroGuid = new Map();
  return selectedEntries.flatMap(({ row, line, kind, lock, ownerUnitId }) => {
    const id = unitId(row.hero_guid);
    const configurationId = row.hero_conf_id;
    const hero = kind === 'hero' ? catalog.characters.find(item => item.characterId === configurationId) : null;
    if (!id || (kind === 'hero' && !hero)) return [];
    const original = known.find(item => item.unitId === id && item.configurationId === configurationId && item.kind === kind);
    const accountRow = known.find(item => item.configurationId === configurationId && item.kind === kind);
    const lockedHero = lock?.locked ?? null;
    const lockedSnapshot = Number.isSafeInteger(lockedHero?.hero_lv)
      ? { level: lockedHero.hero_lv, rank: lockedHero.hero_rank, system_skill_levels: lockedHero.system_skill_levels }
      : null;
    if (kind === 'hero' && original?.slot != null) slotByHeroGuid.set(id, original.slot);
    const slot = kind === 'pet' && ownerUnitId ? (slotByHeroGuid.get(ownerUnitId) ?? original?.slot) : original?.slot;
    const skills = row.modules?.find(module => module.module_type === 0)?.sub_modules?.find(sub => sub.sub_module_id === 0)?.skills?.skills ?? [];
    const effectSkills = (row.modules ?? []).flatMap(module =>
      (module.sub_modules ?? []).flatMap(sub => sub.skills?.skills ?? []));
    return [{ unitId: id, configurationId, kind, name: hero?.name ?? accountRow?.name ?? String(configurationId),
      slot,
      ...(hero ? {
        characterSnapshot: lockedSnapshot ?? original?.characterSnapshot ?? accountRow?.characterSnapshot,
        grade: lockedHero?.hero_grade ?? original?.capturedRawHeroConfiguration?.hero_grade ?? null,
        entrySkillId: skills.find(skill => skill.skill_slot === 203)?.skill_id ?? null,
        exitSkillId: skills.find(skill => skill.skill_slot === 201)?.skill_id ?? null,
        configurationSourceLine: line,
        sourceAttributes: row.modules,
        sourceSkills: skills, effectSkills,
        levelSource: lockedSnapshot || original?.characterSnapshot?.level ? 'battle-instance'
          : accountRow?.characterSnapshot?.level ? 'recorded-account-character' : null,
      } : {
        ...(ownerUnitId ? { ownerUnitId } : {}),
        petSnapshot: original?.petSnapshot, sourceAttributes: row.modules, effectSkills,
        capturedModuleSkills: extractCnCapturedModuleSkills(row.modules, [5]),
        moduleSkills: extractCnCapturedModuleSkills(row.modules),
      }) }];
  });
}

function readTargets(timeline) {
  const targets = new Map();
  for (const row of timeline) {
    if (row.kind !== 'SCBatchObjAppear' || row.source.direction !== 's2c') continue;
    for (const actor of row.data?.obj ?? []) {
      for (const object of actor.obj?.obj_data ?? []) {
        const native = object.cli_battle_data?.mon_base_data;
        const id = unitId(native?.info?.uuid);
        if (!id || targets.has(id)) continue;
        targets.set(id, { unitId: id, packId: native.enemy_pack, maxHp: native.info.max_hp,
          toughness: native.break_info?.max_val, spawnObjectId: actor.obj.obj_id, objectIndex: object.obj_index,
          level: actor.lv, source: row.source, captureOffsetMs: row.captureOffsetMs, native });
      }
    }
  }
  return [...targets.values()];
}

function matchRoom(targets, timeline, snapshotId, reportedRoomId) {
  const matches = [];
  for (const room of getCnAbyssRooms(snapshotId)) {
    if (reportedRoomId != null && reportedRoomId !== room.id) continue;
    const configs = room.waves.flatMap(wave => wave.enemies.map(enemy => ({ ...enemy, spawnObjectId: wave.spawnObjectId })));
    if (targets.length !== configs.reduce((sum, row) => sum + row.count, 0) ||
        targets.some(target => target.level !== room.level)) continue;
    const candidates = configs.map(({ enemyId, packId, spawnObjectId, count }) => ({
      preset: resolveCnEnemyPreset(snapshotId, { enemyId, packId, level: room.level, abyssRoomId: room.id, spawnObjectId }),
      members: targets.filter(target => target.packId === packId && target.spawnObjectId === spawnObjectId), count,
    }));
    if (candidates.some(({ preset, members, count }) => members.length !== count ||
        members.some(member => member.maxHp !== preset.stats.maxHp || member.toughness !== preset.stats.targetToughness))) continue;
    const { abyss } = candidates[0].preset;
    const environmentId = abyss.environment.enemyBuffId ?? abyss.environment.actorBuffId;
    const evidence = new Map();
    for (const row of timeline) {
      const element = row.expanded;
      if (row.kind === 'element_info' && element?.op === 1 && element.buff?.cfg_id === environmentId) {
        const targetId = unitId(element.tar_id);
        if (targetId) evidence.set(targetId, row.source.line);
      }
    }
    if (abyss.environment.enemyBuffId ? targets.some(target => !evidence.has(target.unitId)) : !evidence.size) continue;
    matches.push({ abyss: { ...abyss, waveCount: room.waves.length }, targets: candidates.flatMap(({ preset, members }) => members.map(target =>
      ({ ...target, enemyId: preset.enemyId, name: preset.name, environmentSourceLine: evidence.get(target.unitId) }))) });
  }
  return matches.length === 1 ? matches[0] : null;
}

function selectTailStops(timeline, round, from, to) {
  // A cast opened in this room can stop after the scene-mode message. Bind
  // that stop by the recorded caster and native skill, one unclosed cast only.
  const key = row => `${unitId(row.data?.unit_id)}:${row.data?.skill?.skill_id ?? row.data?.skill_id}`;
  const open = new Map();
  for (const row of round) {
    if (row.kind === 'CSSkillStart') open.set(key(row), (open.get(key(row)) ?? 0) + 1);
    if (row.kind === 'CSSkillStop') open.delete(key(row));
  }
  const tail = [];
  for (const row of timeline.slice(from, to)) {
    if (row.kind === 'CSSkillStart') open.delete(key(row));
    if (row.kind === 'CSSkillStop' && open.get(key(row)) === 1) {
      tail.push(row);
      open.delete(key(row));
    }
  }
  return tail;
}

export function createCnRecoveredAbyssRounds(report, catalog) {
  if (report?.schemaVersion !== 1 || report.battle?.mode !== 'recording' ||
      !Array.isArray(report.timeline) || !Array.isArray(report.configurationSnapshot?.participants)) return [];
  const timeline = report.timeline;
  const boundaries = timeline.flatMap((row, index) => row.kind === 'SceneModeChange' && row.source?.direction === 's2c' ? [index] : []);
  const rounds = [];
  for (const [index, start] of boundaries.entries()) {
    const first = timeline[start];
    // Native SceneMode.SCENE_MODE_ABYSS_NORMAL.
    if (first.data?.mode !== 16) continue;
    const end = boundaries[index + 1] ?? timeline.length;
    const primary = timeline.slice(start, end);
    const roomEntry = primary.find(row => row.kind === 'SCAbyssDungeonInfoSync' && row.source.direction === 's2c');
    const match = matchRoom(readTargets(primary), primary, catalog.sourceSnapshotId, roomEntry?.data?.dungeon_id);
    if (!match) continue;
    const combatants = readCombatants(primary, report, catalog, new Set(match.targets.map(target => target.unitId)));
    if (!combatants.some(row => row.kind === 'hero')) continue;
    const openedMs = first.captureOffsetMs;
    const nextMode = timeline[end]?.data?.mode;
    const tail = [16, 17].includes(nextMode) ? [] : selectTailStops(timeline, primary, end, boundaries[index + 2]);
    const rows = [...primary, ...tail].map(row => ({ ...row, captureOffsetMs: row.captureOffsetMs - openedMs }));
    const closedMs = timeline[end]?.captureOffsetMs ?? timeline.at(-1).captureOffsetMs;
    const roomId = match.abyss.roomId;
    const participants = [...combatants, ...match.targets.map(target => ({
      kind: 'enemy', unitId: target.unitId, configurationId: target.enemyId, name: target.name,
      capturedMaxHp: target.maxHp, capturedLevel: target.level,
      appearanceSnapshots: [{ source: target.source, data: { mon_base_data: target.native } }],
    }))];
    const log = parseCnRecoveredBattleReport({
      ...report, complete: false, timeline: rows,
      battle: { ...report.battle, name: `${match.abyss.name} · ${match.targets[0].name}`, dungeonId: roomId,
        serverStartTimeMs: null, serverClearanceTimeMs: null, finishEvidence: null, captureStartToFinishMs: closedMs - openedMs },
      configurationSnapshot: { participants },
    });
    const reference = { room: match.abyss, combatants: combatants.filter(row => row.kind === 'hero'),
      companions: combatants.filter(row => row.kind === 'pet'),
      enemies: match.targets.map(target => {
        const appearanceMs = Number.isFinite(target.captureOffsetMs) ? Math.round(target.captureOffsetMs - openedMs) : null;
        return {
          ...target,
          appearanceMs,
          targetAvailableAtMs: appearanceMs != null ? Math.max(0, appearanceMs) : null,
        };
      }),
      startLine: first.source.line, startMs: openedMs, endMs: closedMs };
    log.recoveredAbyss = reference;
    rounds.push({ log, ...reference });
  }
  return rounds;
}

export function parseCnWorkbenchBattleReport(report, catalog) {
  const original = parseCnRecoveredBattleReport(report);
  if (!catalog || report.battle.mode !== 'recording') return original;
  const rounds = createCnRecoveredAbyssRounds(report, catalog);
  const normalRoomEntries = report.timeline.filter(row => row.kind === 'SceneModeChange' &&
    row.source.direction === 's2c' && row.data?.mode === 16).length;
  return rounds.length && rounds.length === normalRoomEntries
    ? { ...rounds[0].log, abyssRounds: rounds.map(round => round.log) } : original;
}
