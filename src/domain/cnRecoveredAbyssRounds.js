import { getCnAbyssRooms, resolveCnEnemyPreset } from '../data/cnEnemyPresets';
import { recoveredUnitId as unitId } from './cnRecoveredBattleEvents';
import { parseCnRecoveredBattleReport } from './cnRecoveredBattleReport';

function readCombatants(timeline, report, catalog) {
  const sync = timeline.find(row => row.kind === 'SCHeroAttrInfoSync' && row.source.direction === 's2c');
  const locked = timeline.find(row => row.kind === 'SCAbyssHeroInfoSync' && row.source.direction === 's2c')?.data?.heros ?? [];
  const player = sync?.data?.heros ?? [];
  const known = report.configurationSnapshot.participants;
  return player.flatMap(row => {
    const id = unitId(row.hero_guid);
    const configurationId = row.hero_conf_id;
    const hero = row.type === 30 && catalog.characters.find(item => item.characterId === configurationId);
    const kind = hero ? 'hero' : row.type === 31 ? 'pet' : null;
    if (!id || !kind) return [];
    const original = known.find(item => item.unitId === id && item.configurationId === configurationId && item.kind === kind);
    const accountRow = known.find(item => item.configurationId === configurationId && item.kind === kind);
    const lockedHero = locked.find(item => unitId(item.guid) === id && item.conf_id === configurationId);
    const lockedSnapshot = Number.isSafeInteger(lockedHero?.hero_lv)
      ? { level: lockedHero.hero_lv, rank: lockedHero.hero_rank, system_skill_levels: lockedHero.system_skill_levels }
      : null;
    const skills = row.modules?.find(module => module.module_type === 0)?.sub_modules?.find(sub => sub.sub_module_id === 0)?.skills?.skills ?? [];
    const effectSkills = (row.modules ?? []).flatMap(module =>
      (module.sub_modules ?? []).flatMap(sub => sub.skills?.skills ?? []));
    return [{ unitId: id, configurationId, kind, name: hero?.name ?? accountRow?.name ?? String(configurationId),
      slot: original?.slot,
      ...(hero ? {
        characterSnapshot: lockedSnapshot ?? original?.characterSnapshot ?? accountRow?.characterSnapshot,
        grade: lockedHero?.hero_grade ?? original?.capturedRawHeroConfiguration?.hero_grade ?? null,
        entrySkillId: skills.find(skill => skill.skill_slot === 203)?.skill_id ?? null,
        exitSkillId: skills.find(skill => skill.skill_slot === 201)?.skill_id ?? null,
        configurationSourceLine: sync.source.line,
        sourceAttributes: row.modules,
        sourceSkills: skills, effectSkills,
        levelSource: lockedSnapshot || original?.characterSnapshot?.level ? 'battle-instance'
          : accountRow?.characterSnapshot?.level ? 'recorded-account-character' : null,
      } : { petSnapshot: original?.petSnapshot, sourceAttributes: row.modules, effectSkills }) }];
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
    const combatants = readCombatants(primary, report, catalog);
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
      enemies: match.targets.map(target => ({ ...target, appearanceMs: Math.round(target.captureOffsetMs - openedMs) })),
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
