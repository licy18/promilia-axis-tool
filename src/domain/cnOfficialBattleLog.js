import { CN_RECOVERED_BATTLE_FORMAT, parseCnRecoveredBattleReport } from './cnRecoveredBattleReport.js';

export const CN_OFFICIAL_BATTLE_LOG_KIND = 'cn-official-battle-log';

const breakStates = new Set(['none', 'breaking', 'ending', 'little-breaking', 'little-ending']);
const nonnegative = value => Number.isFinite(value) && value >= 0;
const whole = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => whole(value) && value > 0;
const isRecord = value => value != null && typeof value === 'object' && !Array.isArray(value);

export function parseCnOfficialBattleLog(text, { jsonLines = false, parseRecoveredReport = parseCnRecoveredBattleReport } = {}) {
  const raw = text.replace(/^\uFEFF/, '');
  let log;
  try {
    if (jsonLines) {
      const [header, ...events] = raw.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
      if (isRecord(header) && !Object.hasOwn(header, 'events')) log = { ...header, events };
    } else {
      log = JSON.parse(raw);
    }
  } catch {
    throw new Error('无法读取战斗日志 JSON。');
  }
  if (!jsonLines && log?.format === CN_RECOVERED_BATTLE_FORMAT) return parseRecoveredReport(log);
  if (log?.kind !== CN_OFFICIAL_BATTLE_LOG_KIND || log.schemaVersion !== 1 ||
      log.source?.region !== 'cn' || log.source.channel !== 'official-server' ||
      typeof log.source.dataBuild !== 'string' || !/^\d{6,10}$/.test(log.source.dataBuild) ||
      typeof log.source.encounterId !== 'string' || !log.source.encounterId.trim()) {
    throw new Error('请选择带国服官方服务器来源、构建和对局编号的战斗回执。');
  }
  const { target, observationMs } = log;
  if (!positive(observationMs) || !positive(target?.enemyId) ||
      (target.packId != null && !positive(target.packId)) ||
      (target.level != null && !positive(target.level)) ||
      (target.hpBars != null && (!Array.isArray(target.hpBars) || !target.hpBars.length ||
        target.hpBars.some(hp => !positive(hp)))) ||
      !Array.isArray(log.events) || !log.events.length) {
    throw new Error('日志缺少有效时长、目标面板或结算事件。');
  }
  const barCount = target.hpBars?.length;
  let hpBar = target.initialBarIndex;
  if (hpBar != null && (!whole(hpBar) || (barCount != null && hpBar >= barCount))) {
    throw new Error('日志的初始血条序号超出范围。');
  }

  let lastSequence = -1, lastTimeMs = 0;
  const events = log.events.map(row => {
    if (!isRecord(row) || !whole(row.sequence) || row.sequence <= lastSequence ||
        !whole(row.timeMs) || row.timeMs < lastTimeMs || row.timeMs > observationMs) {
      throw new Error('结算事件的时刻或回执顺序无效。');
    }
    lastSequence = row.sequence;
    lastTimeMs = row.timeMs;
    const event = parseEvent(row, barCount);
    if (event.type === 'hp-bar') {
      if (hpBar != null && event.fromIndex !== hpBar) throw new Error('换条回执和当前血条不一致。');
      hpBar = event.toIndex;
    } else if (event.type === 'damage' && event.barIndex != null) {
      if (hpBar != null && event.barIndex !== hpBar) throw new Error('伤害回执记录了尚未切换的血条。');
      hpBar = event.barIndex;
    }
    return event;
  });

  // Keep the fields used by the lab. Account data and the original file stay outside the draft.
  return {
    source: { dataBuild: log.source.dataBuild, encounterId: log.source.encounterId.trim(),
      complete: log.source.complete === true },
    target: { enemyId: target.enemyId, packId: target.packId ?? null, level: target.level ?? null,
      hpBars: target.hpBars?.slice() ?? null, initialBarIndex: target.initialBarIndex ?? null },
    observationMs, events,
  };
}

function parseEvent(row, barCount) {
  const { type, timeMs, sequence } = row;
  const identity = { type, timeMs, sequence };
  if (type === 'damage' && nonnegative(row.hpDamage) &&
      (row.barIndex == null || whole(row.barIndex) && (barCount == null || row.barIndex < barCount)) &&
      (row.hpBefore == null && row.hpAfter == null ||
        nonnegative(row.hpBefore) && nonnegative(row.hpAfter) && row.hpBefore >= row.hpAfter &&
        Math.abs(row.hpBefore - row.hpAfter - row.hpDamage) < 1e-6)) {
    return { ...identity, hpDamage: row.hpDamage, hpBefore: row.hpBefore ?? null, hpAfter: row.hpAfter ?? null,
      barIndex: row.barIndex ?? null, skillId: positive(row.skillId) ? row.skillId : null,
      characterId: positive(row.characterId) ? row.characterId : null };
  }
  if (type === 'toughness' && nonnegative(row.before) && nonnegative(row.after))
    return { ...identity, before: row.before, after: row.after };
  if (type === 'break-state' && breakStates.has(row.state)) return { ...identity, state: row.state };
  if (type === 'hp-bar' && whole(row.fromIndex) && row.toIndex === row.fromIndex + 1 &&
      (barCount == null || row.toIndex < barCount) && nonnegative(row.remainingHp))
    return { ...identity, fromIndex: row.fromIndex, toIndex: row.toIndex, remainingHp: row.remainingHp };
  if (type === 'defeat') return identity;
  throw new Error(`无法读取第 ${sequence} 笔结算回执。`);
}

export function summarizeCnOfficialBattleLog(log, durationMs = log.observationMs) {
  const hasWindow = positive(durationMs) && durationMs <= log.observationMs;
  let hpDamage = null, firstBreakMs = null, firstLethalMs = null, toughnessDamage = null;
  for (const row of log.events) {
    if (row.type === 'damage') {
      hpDamage ??= 0;
      if (hasWindow && row.timeMs < durationMs) hpDamage += row.hpDamage;
      const lastBar = log.target.hpBars?.length - 1;
      if (row.hpDamage > 0 && row.hpAfter === 0 &&
          (row.barIndex === lastBar || lastBar === 0 && row.barIndex == null)) firstLethalMs ??= row.timeMs;
    } else if (row.type === 'defeat') {
      firstLethalMs ??= row.timeMs;
    } else if (row.type === 'break-state' && row.state === 'breaking') {
      firstBreakMs ??= row.timeMs;
    } else if (row.type === 'toughness') {
      toughnessDamage = (toughnessDamage ?? 0) + Math.max(0, row.before - row.after);
    }
  }
  return { hpDamage: hasWindow ? hpDamage : null, toughnessDamage, firstBreakMs, firstLethalMs,
    dps: hasWindow && hpDamage != null ? hpDamage / (durationMs / 1000) : null };
}
