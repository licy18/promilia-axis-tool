import { createRecoveredBattleClock, createRecoveredBattleEventDetails, recoveredUnitId as unitId } from './cnRecoveredBattleEvents.js';
import { projectCnClockBasisMetrics } from '../simulation/projection/cnClockBasisProjection.js';

export const CN_RECOVERED_BATTLE_FORMAT = 'promilia-battle-recovery';

const weakStates = ['none', 'breaking', 'ending', 'little-breaking', 'little-ending'];
const whole = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => whole(value) && value > 0;
const buildId = value => typeof value === 'string' && /^\d{6,10}$/.test(value) ? value : null;

export function parseCnRecoveredBattleReport(report) {
  const { battle, timeline, configurationSnapshot, staticConfigurationReference: reference } = report;
  const hasCampaign = positive(battle?.dungeonId) && positive(battle?.stageId);
  const recording = report.recording;
  const hasRecording = battle?.mode === 'recording' && typeof recording?.id === 'string' &&
    recording.id.length > 0 && whole(recording.startOffset) && whole(recording.endOffset) &&
    recording.endOffset > recording.startOffset;
  if (report.schemaVersion !== 1 || (!hasCampaign && !hasRecording) ||
      !Array.isArray(timeline) || !timeline.length || !Array.isArray(configurationSnapshot?.participants)) {
    throw new Error('恢复战斗报告缺少有效的关卡、参战对象或事件。');
  }

  const participants = new Map();
  const roster = [];
  const targets = [];
  const phaseByUnit = new Map();
  const starCarryByHero = new Map((reference?.tables?.hero ?? []).map(entry => [entry.row?.id,
    Object.fromEntries(String(entry.row?.skillList ?? '').split('|').map(token => token.split('#').map(Number)))]));
  const skillNames = new Map((reference?.tables?.skill ?? []).filter(entry =>
    positive(entry.row?.id) && typeof entry.localizedName === 'string').map(entry => [entry.row.id, entry.localizedName]));
  for (const row of configurationSnapshot.participants) {
    const id = unitId(row?.unitId);
    if (!id || !['hero', 'pet', 'enemy'].includes(row.kind)) continue;
    if (participants.has(id)) throw new Error('恢复战斗报告包含重复的参战对象。');
    const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : String(row.configurationId ?? '未知单位');
    participants.set(id, name);
    if (row.kind === 'enemy') {
      const appearance = Array.isArray(row.appearanceSnapshots)
        ? row.appearanceSnapshots.find(item => item?.source?.direction === 's2c') : null;
      const hp = appearance?.data?.mon_base_data?.info;
      if (unitId(hp?.uuid) === id && whole(hp.phase)) phaseByUnit.set(id, hp.phase);
      targets.push({ unitId: id, name, maxHp: positive(row.capturedMaxHp) ? row.capturedMaxHp : null,
        level: positive(row.capturedLevel) ? row.capturedLevel : null });
    } else if (positive(row.configurationId)) {
      const starCarry = starCarryByHero.get(row.configurationId);
      const ownerUnitId = row.kind === 'pet' ? unitId(row.ownerUnitId) : null;
      roster.push({ unitId: id, kind: row.kind, name, configurationId: row.configurationId,
        slot: positive(row.slot) ? row.slot : null,
        ...(ownerUnitId ? { ownerUnitId } : {}),
        level: row.kind === 'hero' ? row.characterSnapshot?.level ?? null : row.petSnapshot?.lv ?? null,
        entrySkillId: Object.hasOwn(row, 'entrySkillId') ? row.entrySkillId : starCarry?.[203] ?? null,
        exitSkillId: Object.hasOwn(row, 'exitSkillId') ? row.exitSkillId : starCarry?.[201] ?? null });
    }
  }
  const enemyIds = new Set(targets.map(target => target.unitId));
  const clock = createRecoveredBattleClock(timeline, battle, { sourcePackets: report.sourcePackets, enemyIds });
  const clearMs = battle.serverResultRaw?.clearance_time;
  const verifiedClearMs = battle.finishEvidence?.direction === 's2c' && positive(clearMs) && clearMs === battle.serverClearanceTimeMs
    ? clearMs : null;

  const events = [];
  const hurtReceipts = new Set();
  let lastLine = 0, latestArrivalMs = 0, serverDamage = null;
  for (const row of timeline) {
    const { line, direction, entryIndex } = row?.source ?? {};
    const timeMs = row?.captureOffsetMs;
    if (!positive(line) || line < lastLine || !Number.isFinite(timeMs)) {
      throw new Error('恢复战斗报告的到包时间或来源行无效。');
    }
    lastLine = line;
    latestArrivalMs = Math.max(latestArrivalMs, timeMs);
    const append = (type, targetId, { protocolMs, timeSource, ...values }, index = entryIndex) => {
      const axis = clock.project(timeMs, protocolMs ?? row.packetBaseTimeMs, timeSource ?? 'packet-clock');
      events.push({ type, timeMs, sequence: events.length + 1, targetId, sourceLine: line, entryIndex: index ?? null,
        nativeKind: row.kind, direction, ...axis, ...values });
    };

    if (row.kind === 'hurt_info' && (direction === 's2c' || direction === 'c2s')) {
      const hurt = row.expanded;
      const targetId = unitId(hurt?.tar_id);
      if (!targetId || !Number.isSafeInteger(hurt.hp_change) || !whole(entryIndex)) {
        throw new Error(`第 ${line} 行的伤害记录缺少有效目标、扣血或包内位置。`);
      }
      const receipt = `${line}:${entryIndex}`;
      if (hurtReceipts.has(receipt)) throw new Error(`第 ${line} 行包含重复的伤害记录。`);
      hurtReceipts.add(receipt);
      const confirmed = direction === 's2c';
      append(confirmed ? 'damage' : 'unconfirmed-damage', targetId, {
        attackerId: unitId(hurt.from_id), skillId: positive(hurt.skill_id) ? hurt.skill_id : null,
        hpDamage: confirmed ? Math.max(0, -hurt.hp_change) : null,
        reportedHpChange: confirmed ? null : hurt.hp_change,
        hpAfter: confirmed && whole(hurt.cur_hp) ? hurt.cur_hp : null,
        hpLocked: confirmed && hurt.hpLocked === true,
        confirmation: row.confirmation === 'client-report-and-server-broadcast' ? '客户端与服务器双向匹配'
          : confirmed ? '服务器广播' : '仅客户端上报',
        payload: hurt,
        damageElement: positive(row.damageElementConfigId) ? {
          instanceId: unitId(row.damageElementInstanceId), configurationId: row.damageElementConfigId,
          criticalRollRaw: Number.isFinite(row.criticalRollRaw) ? row.criticalRollRaw : null,
          evidence: row.damageElementEvidence ?? null,
        } : null,
        observations: row.observations?.map(item => ({ source: item.source, payload: item.expanded })),
      });
      continue;
    }

    const process = createRecoveredBattleEventDetails(row);
    if (process) {
      const { type, targetId, ...values } = process;
      append(type, targetId ?? null, values);
      continue;
    }
    if (direction !== 's2c') continue;
    if (row.kind === 'SCPlayerDmgInfoSync' && battle.serverResultRaw?.dungeon_player_num === 1) {
      const info = row.data?.info;
      if (Array.isArray(info) && info.length === 1 && whole(info[0]?.sum_dmg)) serverDamage = info[0].sum_dmg;
      continue;
    }

    const infos = row.data?.infos;
    if (!Array.isArray(infos)) continue;
    for (const [index, info] of infos.entries()) {
      const targetId = unitId(row.kind === 'SCFightBreak' ? info?.tarId : info?.uuid);
      if (!targetId) continue;

      if (row.kind === 'SCFightBreak' && info.val && typeof info.val === 'object') {
        const val = info.val;
        append('toughness', targetId, {
          after: Number.isSafeInteger(val.val) ? val.val : null,
          toughnessMax: whole(val.max_val) ? val.max_val : null,
          state: whole(val.weak_state) ? weakStates[val.weak_state] ?? null : null,
          breakCount: whole(val.weak_break_times) ? val.weak_break_times : null,
          attackerId: unitId(info.attackerId), payload: info,
        }, index);
      } else if (row.kind === 'SCObjBattleInfoSync' && (whole(info.hp) || whole(info.sp))) {
        // AST_Dead is explicit. A zero HP damage row can precede a phase transition.
        append(info.hp === 0 && info.alive_state === 1 ? 'defeat' : 'hp-state', targetId, {
          hpAfter: whole(info.hp) ? info.hp : null, spAfter: whole(info.sp) ? info.sp : null,
          attackerId: unitId(info.final_blow_guid), payload: info,
        }, index);
      } else if (row.kind === 'SCObjBattlePhaseInfoSync' && enemyIds.has(targetId) && whole(info.phase)) {
        const fromIndex = phaseByUnit.get(targetId);
        const maxHp = whole(info.max_hp) ? info.max_hp : null;
        if (fromIndex != null && fromIndex !== info.phase) {
          append('hp-bar', targetId, { fromIndex, toIndex: info.phase, maxHp, payload: info }, index);
        } else {
          append('hp-state', targetId, { barIndex: info.phase, maxHp, payload: info }, index);
        }
        phaseByUnit.set(targetId, info.phase);
      }
    }
  }

  if (!events.length) throw new Error('恢复战斗报告没有可显示的战斗事件。');
  return {
    source: {
      complete: report.complete === true,
      referenceBuild: buildId(reference?.clientBuild),
      dataBuild: reference?.captureClientBuildVerified === true ? buildId(reference.clientBuild) : null,
    },
    battle: {
      name: typeof battle.name === 'string' ? battle.name : '', dungeonId: battle.dungeonId, stageId: battle.stageId,
      clearMs: verifiedClearMs, pauseDurationMs: clock.pauseDurationMs,
      captureMs: Number.isFinite(battle.captureStartToFinishMs)
        ? Math.max(battle.captureStartToFinishMs, latestArrivalMs) : latestArrivalMs,
      serverDamage,
    },
    participants, targets, events, roster, skillNames, pauseWindows: clock.pauses,
    clockTrace: clock.clockTrace, clockObservationLines: clock.clockObservationLines,
    metricsByBasis: recoveredClockMetrics(clock.clockTrace, events, enemyIds, clock.clockObservationLines),
    initialControlId: unitId(configurationSnapshot.selectedFormation?.control),
  };
}

function recoveredClockMetrics(trace, events, enemyIds, lines) {
  const observed = events.filter(row => row.type === 'damage' && enemyIds.has(row.targetId) &&
    row.sourceLine >= (lines?.firstLine ?? 0) && row.sourceLine <= (lines?.lastLine ?? Infinity));
  const missingLines = [...new Set(observed.filter(row => row.hpDamage > 0 && !Number.isFinite(row.clockElapsedMs))
    .map(row => row.sourceLine))];
  const hits = observed.filter(row => Number.isFinite(row.clockElapsedMs))
    .map(row => ({ timeMs: row.clockElapsedMs, hpDamage: row.hpDamage, hpAfter: row.hpAfter,
      hitKey: `${row.sourceLine}:${row.entryIndex}`, runtimeSequenceIndex: row.sequence }));
  const singleBar = enemyIds.size === 1 && !events.some(row => row.type === 'hp-bar' && enemyIds.has(row.targetId));
  const lethal = singleBar ? hits.find(row => row.hpDamage > 0 && row.hpAfter === 0) : null;
  const observationMs = trace.coverageEndElapsedMs - trace.scoringStartElapsedMs;
  const metrics = projectCnClockBasisMetrics({ trace, hits, durations: [], lethal });
  if (missingLines.length) {
    // Arrival order cannot place a hit without packet time relative to the kill.
    for (const basis of Object.values(metrics)) Object.assign(basis, {
      killHpDamage: null, killDps: null,
      observedHpDamage: null, observedDps: null, observedScoreStatus: 'unavailable',
      issues: [`观察段已确认实扣缺少包内计分时刻，来源行 ${missingLines.join('、')}`],
    });
    return metrics;
  }
  // Full observed damage includes the final receipt. Fixed windows remain
  // half-open, independent of the protocol's separately reported settlement.
  if (trace.scoringStartElapsedMs !== null && observationMs >= 0) {
    const hpDamage = hits.filter(row => row.timeMs >= trace.scoringStartElapsedMs &&
      row.timeMs <= trace.coverageEndElapsedMs).reduce((total, row) => total + row.hpDamage, 0);
    for (const basis of Object.values(metrics)) {
      basis.observedHpDamage = hpDamage;
      basis.observedDps = basis.observationMs > 0 ? hpDamage / (basis.observationMs / 1000) : null;
    }
  }
  return metrics;
}

export function summarizeCnRecoveredBattleReport(log, targetId = '') {
  const enemyIds = new Set(log.targets.map(target => target.unitId));
  const defeated = new Set();
  let hpDamage = null, confirmed = 0, unconfirmed = 0, toughnessSamples = 0, phaseChanges = 0;
  let firstBreakMs = null, firstLethalMs = null;
  for (const row of log.events) {
    if (targetId && row.targetId !== targetId) continue;
    if (row.type === 'damage') {
      confirmed++;
      if (enemyIds.has(row.targetId)) hpDamage = (hpDamage ?? 0) + row.hpDamage;
    } else if (row.type === 'unconfirmed-damage') unconfirmed++;
    else if (row.type === 'toughness') {
      toughnessSamples++;
      if (row.state === 'breaking') firstBreakMs ??= row.timeMs;
    } else if (row.type === 'defeat' && enemyIds.has(row.targetId)) {
      defeated.add(row.targetId);
      firstLethalMs ??= row.timeMs;
    } else if (row.type === 'hp-bar') phaseChanges++;
  }
  const { clearMs, serverDamage } = log.battle;
  const damageMatchesServer = !targetId && hpDamage != null && serverDamage != null ? hpDamage === serverDamage : null;
  return { hpDamage, confirmed, unconfirmed, toughnessSamples, phaseChanges, firstBreakMs, firstLethalMs,
    defeated: defeated.size, damageMatchesServer,
    ...(log.clockTrace ? { clockTrace: log.clockTrace,
      metricsByBasis: targetId ? recoveredClockMetrics(log.clockTrace, log.events, new Set([targetId]), log.clockObservationLines)
        : log.metricsByBasis } : {}),
    averageDps: !targetId && hpDamage != null && clearMs != null ? hpDamage * 1000 / clearMs : null };
}
