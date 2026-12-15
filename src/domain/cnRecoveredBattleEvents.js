import { createCnClockTrace } from '../simulation/projection/cnClockBasisProjection.js';

export const cnRecoveredEventNames = {
  damage: '扣血', 'unconfirmed-damage': '仅客户端上报', toughness: '韧性同步',
  'hp-state': '生命／能量同步', 'hp-bar': '换血条', defeat: '击杀',
  'cast-start': '技能开始', 'cast-stop': '技能停止', 'switch-request': '切人请求',
  'skill-position': '技能位置同步',
  'switch-confirm': '切人广播', 'switch-end': '离场结束', 'control-change': '对象控制权',
  'pet-action': '奇波操作', 'combo-start': '合击开始', buff: 'Buff 原始事件',
  'summon-create': '召唤物创建', 'summon-confirm': '召唤物确认', 'summon-remove': '召唤物移除',
  'bullet-create': '子弹创建', 'bullet-change': '子弹动作',
  'unit-appear': '对象出场', 'unit-disappear': '对象消失', pause: '暂停同步', 'battle-result': '关卡结算',
};

const buffOperations = {
  1: '添加', 2: '删除', 3: '修改', 4: '随机', 5: '日志', 6: '清理', 7: '组合',
  8: '周期触发', 9: '周期结束', 10: '远端添加', 11: '出场元素', 12: '远端删除',
};

export const cnRecoveredTimeNames = {
  'skill-clock': '技能协议时刻', 'packet-clock': '包内时刻', arrival: '到包估计',
  'server-clock': '服务器时钟',
};

const whole = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => whole(value) && value > 0;
export function recoveredUnitId(value) {
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) return value;
  return positive(value) ? String(value) : null;
}

function formatRecoveredSeconds(ms) {
  if (ms === null || ms === undefined || ms === '' || typeof ms === 'boolean') return '—';
  const num = Number(ms);
  if (!Number.isFinite(num)) return '—';
  const rounded = Number((num / 1000).toFixed(3));
  return `${(Object.is(rounded, -0) ? 0 : rounded).toFixed(3)} 秒`;
}

export function createRecoveredSkillLabel({ name, category, skillId } = {}) {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const trimmedCategory = typeof category === 'string' ? category.trim() : '';
  const normalizedSkillId = positive(skillId) || (typeof skillId === 'string' && skillId.trim() !== '') ? skillId : null;
  if (trimmedName) {
    return {
      name: trimmedName,
      ...(trimmedCategory ? { category: trimmedCategory } : {}),
      skillId: normalizedSkillId,
    };
  }
  return {
    category: trimmedCategory || '未命名技能',
    skillId: normalizedSkillId,
  };
}

export function formatRecoveredSkillLabelText(label) {
  if (!label || typeof label !== 'object') return '';
  const head = label.name || label.category || '未命名技能';
  return label.skillId != null ? `${head} #${label.skillId}` : head;
}

// Pair source packets before interpreting either clock. The legacy action
// axis retains its original server-start / arrival placement.
export function createRecoveredBattleClock(timeline, battle, { sourcePackets, enemyIds = new Set() } = {}) {
  const origin = positive(battle.serverStartTimeMs) ? battle.serverStartTimeMs : null;
  let finishLine = battle.finishEvidence?.line ?? Infinity;
  const packets = (sourcePackets?.length ? sourcePackets.map(row => ({ kind: row.schema, data: row.decoded, source: row.source })) : timeline)
    .filter(row => row.source?.line <= finishLine);
  const sync = packets.filter(row => row.kind === 'SCPausableClockSync' && row.source.direction === 's2c');
  const firstAppearanceLine = timeline.find(row => row.kind === 'SCBatchObjAppear' && row.source?.direction === 's2c' &&
    row.data?.obj?.some(agent => agent.obj?.obj_data?.some(item => item.cli_battle_data?.mon_base_data)))?.source.line;
  const recordedEntry = timeline.findLast(row => row.kind === 'SCAbyssDungeonInfoSync' &&
    row.source?.direction === 's2c' && row.data?.dungeon_id === battle.dungeonId &&
    (firstAppearanceLine == null || row.source.line < firstAppearanceLine));
  const savedEntry = battle.abyss?.roomEntry;
  const savedLine = savedEntry?.source?.line;
  const savedEntryInTimeline = (savedEntry?.dungeonId == null || savedEntry.dungeonId === battle.dungeonId) &&
    savedLine >= timeline[0]?.source?.line && savedLine <= timeline.at(-1)?.source?.line;
  const roomEntryLine = recordedEntry?.source.line ?? (savedEntryInTimeline ? savedLine : null);
  const entryLine = roomEntryLine ?? firstAppearanceLine;
  const scene = entryLine == null ? null : packets.findLast(row =>
    row.kind === 'SceneModeChange' && row.source.direction === 's2c' && row.source.line <= entryLine);
  const roomOrigin = !origin && scene && sync.find(row => row.source.line > scene.source.line && row.source.line <= entryLine &&
    row.data?.name === 'campaign' && row.data.paused === false && row.data.total_paused_ms === 0 &&
    positive(row.data.sync_time_ms) && row.data.now_ms === row.data.sync_time_ms);
  const originProtocolMs = origin ?? roomOrigin?.data.sync_time_ms ?? null;
  const originKind = origin ? 'server-start' : roomOrigin ? 'room-sync' : 'scenario-start';
  const anchorLine = origin ? battle.startEvidence?.line ?? 0 : roomOrigin?.source.line ?? Infinity;
  if (roomOrigin) finishLine = Math.min(finishLine, (packets.find(row => row.kind === 'SceneModeChange' &&
    row.source.direction === 's2c' && row.source.line > entryLine)?.source.line ?? Infinity) - 1);
  // The supplied timeline can be one room sliced from a larger packet
  // collection. Only a settlement receipt inside that slice can end it.
  const roomSettlement = roomOrigin && timeline.find(row => row.kind === 'SCAbyssDungeonEndSync' &&
    row.source?.direction === 's2c' && row.source.messageId === 11461 &&
    row.source.line >= entryLine && row.source.line <= finishLine && whole(row.data?.cost_time));
  if (roomSettlement) finishLine = roomSettlement.source.line;
  const issues = [];
  const intervals = [];
  const roomDamage = timeline.filter(row => row.kind === 'hurt_info' && row.source?.direction === 's2c' &&
    row.source.line >= anchorLine && row.source.line <= finishLine &&
    enemyIds.has(recoveredUnitId(row.expanded?.tar_id)) && row.expanded?.hp_change < 0);
  let firstEnemy = null;
  if (roomOrigin) for (const row of timeline) {
    if (row.kind !== 'SCBatchObjAppear' || row.source?.direction !== 's2c' ||
        row.source.line <= (roomEntryLine ?? anchorLine) || row.source.line > finishLine) continue;
    const time = (row.data?.obj ?? []).flatMap(agent => agent.obj?.obj_data ?? [])
      .map(item => item.cli_battle_data?.mon_base_data?.break_info?.chg_time_p)
      .find(value => positive(value) && value >= originProtocolMs);
    if (time) { firstEnemy = { line: row.source.line, time }; break; }
  }
  const firstLine = firstEnemy?.line ?? anchorLine;
  const observations = roomDamage.filter(row => row.source.line >= firstLine && positive(row.packetBaseTimeMs));
  const lastDefeat = roomDamage.findLast(row => row.source.line >= firstLine && row.expanded.cur_hp === 0);
  const lastLine = lastDefeat?.source.line ?? finishLine;
  const scoringStartElapsedMs = origin ? 0 : firstEnemy ? firstEnemy.time - originProtocolMs : null;
  const coveredMs = positive(lastDefeat?.packetBaseTimeMs) ? lastDefeat.packetBaseTimeMs
    : observations.findLast(row => row.source.line <= lastLine)?.packetBaseTimeMs;
  let coverageEndElapsedMs = originProtocolMs && coveredMs ? Math.max(0, coveredMs - originProtocolMs) : 0;
  const invalidClocks = new Set();
  let seenCampaign = false;
  const clockStates = new Map();
  if (origin) for (const name of ['campaign', 'combat']) {
    const baseline = sync.findLast(row => row.data?.name === name &&
      positive(row.data.sync_time_ms) && row.data.sync_time_ms <= origin && whole(row.data.total_paused_ms));
    if (baseline?.data.paused === true) {
      invalidClocks.add(name);
      issues.push(`${name} 在战斗基准前已经暂停，缺少跨起点的配对证据`);
    }
    clockStates.set(name, { open: null, total: baseline?.data.total_paused_ms ?? 0, time: 0 });
  }
  for (const row of sync) {
    const data = row.data;
    if (row.source.line < anchorLine || row.source.line > finishLine || !['campaign', 'combat'].includes(data?.name) ||
        invalidClocks.has(data.name) || positive(data.sync_time_ms) && data.sync_time_ms < originProtocolMs) continue;
    if (!positive(data?.sync_time_ms) || !positive(data.now_ms) || !whole(data.total_paused_ms) ||
        data.sync_time_ms - data.now_ms !== data.total_paused_ms || typeof data.paused !== 'boolean') {
      invalidClocks.add(data.name);
      issues.push(`第 ${row.source.line} 行 ${data.name} 停表同步无效`);
      continue;
    }
    if (data.name === 'campaign') seenCampaign = true;
    const time = data.sync_time_ms - originProtocolMs;
    const state = clockStates.get(data.name) ?? { open: null, total: 0, time: 0 };
    clockStates.set(data.name, state);
    // A different room can reset the counter while preserving the same clock name.
    if (data.total_paused_ms < state.total || time < state.time) {
      invalidClocks.add(data.name);
      issues.push(`第 ${row.source.line} 行 ${data.name} 时钟跨房归零或倒退`);
      continue;
    }
    state.time = time;
    const refs = [{ line: row.source.line }];
    if (data.paused && !state.open && data.total_paused_ms === state.total) {
      state.open = { startElapsedMs: time, endElapsedMs: null, clock: data.name, cause: 'unknown', evidence: 'sync', refs,
        pausedNowMs: data.now_ms };
    } else if (!data.paused && state.open && state.open.pausedNowMs === data.now_ms &&
        time >= state.open.startElapsedMs && data.total_paused_ms - state.total === time - state.open.startElapsedMs) {
      const { pausedNowMs, ...span } = state.open;
      if (time > span.startElapsedMs) intervals.push({ ...span, endElapsedMs: time, refs: [...span.refs, ...refs] });
      state.open = null;
      state.total = data.total_paused_ms;
    } else if (!(data.paused && state.open && state.open.pausedNowMs === data.now_ms) &&
        !(!data.paused && !state.open && data.total_paused_ms === state.total)) {
      invalidClocks.add(data.name);
      issues.push(`第 ${row.source.line} 行 ${data.name} 停表累计无法配对`);
    }
  }
  for (const state of clockStates.values()) if (state.open) {
    const { pausedNowMs, ...span } = state.open;
    intervals.push(span);
  }
  // The 10786 requests establish a world pause when backed by matching syncs
  // on both clocks. Campaign-only 9205 does not carry a skill identity.
  const worldRequests = packets.filter(row => row.kind === 'CSGamePauseReq' && row.source.direction === 'c2s' &&
    row.source.line >= anchorLine);
  for (const span of intervals) {
    const peer = span.endElapsedMs !== null && intervals.find(row => row.clock !== span.clock &&
      row.startElapsedMs === span.startElapsedMs && row.endElapsedMs === span.endElapsedMs);
    const request = worldRequests.findLast(row => row.source.line < span.refs[0].line);
    if (peer && request?.data?.operate === true) {
      span.cause = 'world-pause';
      span.refs.push({ line: request.source.line });
    }
  }
  if (!lastDefeat && coverageEndElapsedMs === 0)
    coverageEndElapsedMs = clockStates.get('campaign')?.time ?? 0;
  if (scoringStartElapsedMs === null) issues.push('缺少副本计分或首敌观察起点');
  else if (originKind === 'room-sync') issues.push('副本正式开表未记录，按首敌出场锚定观察窗');
  if (!seenCampaign) issues.push('当前战斗缺少副本时钟同步');
  const settlementValue = origin ? battle.serverResultRaw?.clearance_time : battle.serverResultRaw?.cost_time;
  const settlement = roomSettlement ? { value: roomSettlement.data.cost_time, unit: 's', line: roomSettlement.source.line }
    : !roomOrigin && whole(settlementValue) && battle.finishEvidence?.direction === 's2c'
      ? { value: settlementValue, unit: origin ? 'ms' : 's', line: battle.finishEvidence.line } : null;
  const clockTrace = createCnClockTrace({ source: originProtocolMs !== null && seenCampaign && !invalidClocks.has('campaign')
    ? 'protocol' : 'unavailable', origin: originKind,
    originProtocolMs, scoringStartElapsedMs, coverageEndElapsedMs, intervals, settlement, issues });
  const pauses = clockTrace.intervals.filter(row => row.clock === 'campaign' && row.endElapsedMs !== null).map(row => ({
    startMs: row.startElapsedMs, endMs: row.endElapsedMs, startLine: row.refs[0].line, endLine: row.refs[1]?.line,
  }));
  const pauseDurationMs = pauses.reduce((sum, row) => sum + Math.max(0, row.endMs - Math.max(row.startMs, scoringStartElapsedMs ?? 0)), 0);

  function project(captureOffsetMs, protocolMs, precision) {
    const hasProtocolTime = origin != null && positive(protocolMs);
    const elapsed = hasProtocolTime ? protocolMs - origin : captureOffsetMs;
    return { axisMs: Math.max(0, Math.round(elapsed)), protocolMs: hasProtocolTime ? protocolMs : null,
      ...(originProtocolMs && positive(protocolMs) ? { clockElapsedMs: protocolMs - originProtocolMs } : {}),
      timeSource: hasProtocolTime ? precision : 'arrival' };
  }
  return { project, pauses, pauseDurationMs, clockTrace, clockObservationLines: {
    firstLine: Number.isFinite(firstLine) ? firstLine : null,
    lastLine: Number.isFinite(lastLine) ? lastLine : null,
  } };
}

function extractVerifyInfo(info) {
  if (!info || typeof info !== 'object') return null;
  return {
    battleIndex: recoveredUnitId(info.battle_index),
    relatedIndex: recoveredUnitId(info.related_index),
    sourceType: Number.isSafeInteger(info.source_type) ? info.source_type : null,
    sourceId: Number.isSafeInteger(info.source_id) ? info.source_id : null,
  };
}

function extractSkillPosition(skill) {
  if (!skill || typeof skill !== 'object') return null;
  if (['posx', 'posy', 'posz'].some(key => Number.isFinite(skill[key]))) {
    return {
      x: Number.isFinite(skill.posx) ? skill.posx : null,
      y: Number.isFinite(skill.posy) ? skill.posy : null,
      z: Number.isFinite(skill.posz) ? skill.posz : null,
    };
  }
  if (skill.pos && typeof skill.pos === 'object') return skill.pos;
  return null;
}

export function createRecoveredBattleEventDetails(row) {
  const data = row.data;
  if (row.kind === 'element_info' && row.expanded?.buff) {
    const element = row.expanded, buff = element.buff;
    const skillId = buff.from_type === 1 && positive(buff.from_params) ? buff.from_params : null;
    return {
      type: 'buff', targetId: recoveredUnitId(element.tar_id), attackerId: recoveredUnitId(buff.attacker_id), skillId,
      executorId: recoveredUnitId(buff.executor_id), creatorId: recoveredUnitId(buff.creator_id),
      label: buffOperations[element.op] ?? `操作 ${element.op ?? '未知'}`,
      buffId: positive(buff.cfg_id) ? buff.cfg_id : null, instanceId: recoveredUnitId(element.uniqueId),
      verifyInfo: extractVerifyInfo(element.verify_info),
      payload: element, compressedPayload: row.raw,
    };
  }
  if (!data || typeof data !== 'object') return null;

  switch (row.kind) {
    case 'CSSkillStart': case 'SyncSSkillStart':
      return { type: 'cast-start', attackerId: recoveredUnitId(data.unit_id), skillId: data.skill?.skill_id,
        protocolMs: data.skill?.begin_time || data.op_time, timeSource: 'skill-clock',
        verifyInfo: extractVerifyInfo(data.verify_info),
        skillMeta: data.skill ? {
          index: Number.isSafeInteger(data.skill.index) ? data.skill.index : null,
          segment: Number.isSafeInteger(data.skill.segment) ? data.skill.segment : null,
          lockTargetId: recoveredUnitId(data.skill.lock_id) ?? recoveredUnitId(data.skill.target_id),
          position: extractSkillPosition(data.skill),
          angle: Number.isFinite(data.skill.angle) ? data.skill.angle : null,
        } : null,
        payload: data };
    case 'CSSkillStop': case 'SyncSkillStop':
      return { type: 'cast-stop', attackerId: recoveredUnitId(data.unit_id), skillId: data.skill_id,
        protocolMs: data.op_time, timeSource: 'skill-clock',
        verifyInfo: extractVerifyInfo(data.verify_info), payload: data };
    case 'SkillTimelinePosInfo':
      return { type: 'skill-position', attackerId: recoveredUnitId(data.uuid), skillId: data.skill_id,
        position: data.pos ?? null,
        angle: Number.isFinite(data.angle) ? data.angle : Number.isFinite(data.rotation?.y) ? data.rotation.y : null,
        payload: data };
    case 'CSSwitchGroupControl':
      return { type: 'switch-request', targetId: recoveredUnitId(data.control),
        position: data.pos ?? null, angle: Number.isFinite(data.angle) ? data.angle : null,
        switchType: Number.isSafeInteger(data.switch_type) ? data.switch_type : null, payload: data };
    case 'CSSwitchGroup':
      return { type: 'switch-request', position: data.pos ?? null,
        angle: Number.isFinite(data.angle) ? data.angle : null, payload: data };
    case 'SwitchGroupControlBC':
      return { type: 'switch-confirm', attackerId: recoveredUnitId(data.leave_uuid), targetId: recoveredUnitId(data.enter_uuid), payload: data };
    case 'SwitchGroupControlEnd':
      return { type: 'switch-end', attackerId: recoveredUnitId(data.uuid), payload: data };
    case 'SCBatchControlOwnerChange': return { type: 'control-change', payload: data };
    case 'SwitchPetAction': return { type: 'pet-action', attackerId: recoveredUnitId(data.uuid), payload: data };
    case 'CSComboStart': return { type: 'combo-start', payload: data };
    case 'CSCreateSummon':
      return { type: 'summon-create', attackerId: recoveredUnitId(data.unit_id),
        targetId: recoveredUnitId(data.summon_info?.unit_id), skillId: data.summon_info?.skill_id, payload: data };
    case 'SCCreateSummon': return { type: 'summon-confirm', targetId: recoveredUnitId(data.unit_id), payload: data };
    case 'CSRemoveSummon': return { type: 'summon-remove', targetId: recoveredUnitId(data.unit_id), payload: data };
    case 'CSBulletCreate':
      return { type: 'bullet-create', attackerId: recoveredUnitId(data.unit_id), payload: data };
    case 'CSBulletActionChange': return { type: 'bullet-change', payload: data };
    case 'SCBatchObjAppear': return { type: 'unit-appear', payload: data };
    case 'SCObjDisappear': return { type: 'unit-disappear', payload: data };
    case 'SCPausableClockSync':
      return { type: 'pause', protocolMs: data.sync_time_ms, timeSource: 'server-clock', payload: data };
    case 'MultiCampaignInfo': case 'SCDungeonMaterialInfoSync': return { type: 'battle-result', payload: data };
    default: return null;
  }
}

export function summarizeRecoveredEvent(row) {
  const data = row.payload;
  const skillTag = row.skillLabel ?? (row.skillId ? createRecoveredSkillLabel({ skillId: row.skillId }) : null);
  const skillText = skillTag ? formatRecoveredSkillLabelText(skillTag) : null;
  if (row.type === 'buff') return [row.label, row.buffId && `Buff ${row.buffId}`,
    data?.buff?.layer != null && `${data.buff.layer} 层`, skillText].filter(Boolean).join(' · ');
  if (row.type === 'control-change') return `接管 ${data.add_data?.length ?? 0} · 移交 ${data.del_data?.length ?? 0}`;
  if (row.type === 'pause') return data.paused ? '暂停' : '恢复';
  if (row.type === 'battle-result' && Number.isFinite(data.clearance_time)) return `通关 ${formatRecoveredSeconds(data.clearance_time)}`;
  if (row.type === 'bullet-create' || row.type === 'bullet-change') {
    const entries = data.bullet_info ?? data.action_info;
    return `${entries?.length ?? 0} 项`;
  }
  return skillText ?? row.nativeKind;
}

export function describeRecoveredEvent(row, participants) {
  const data = row.payload;
  const name = id => id ? (participants?.get(id) ?? '对象') + ` · ${id}` : null;
  const skillTag = row.skillLabel ?? (row.skillId ? createRecoveredSkillLabel({ skillId: row.skillId }) : null);
  const fields = [
    ['来源', row.direction === 's2c' ? '服务器回执' : '客户端上报'],
    ['位置', `${row.nativeKind} · 原行 ${row.sourceLine}${row.entryIndex == null ? '' : ` / 条目 ${row.entryIndex}`}`],
    ['到包时间', formatRecoveredSeconds(row.timeMs)],
    ['轴上时间', `${formatRecoveredSeconds(row.axisMs)} · ${cnRecoveredTimeNames[row.timeSource]}`],
    ['协议时刻', row.protocolMs], ['攻击者／来源', name(row.attackerId)], ['目标', name(row.targetId)],
    ['技能', skillTag ? formatRecoveredSkillLabelText(skillTag) : row.skillId],
  ];
  if (row.type === 'damage' || row.type === 'unconfirmed-damage') fields.push(
    ['确认情况', row.confirmation], ['实扣', row.hpDamage], ['生命变化原值', data?.hp_change],
    ['原始伤害 real_damage', data?.real_damage], ['命中后血量', data?.cur_hp], ['攻击者血量', data?.from_hp],
    ['攻击者能量原值', data?.from_sp], ['目标能量原值', data?.tar_sp], ['能量变化原值', data?.delta_sp],
    ['破韧变化', data?.change_break_val], ['破韧标记', data?.is_break], ['伤害编号', data?.dmg_inc_id],
    ['伤害元素实例', row.damageElement?.instanceId], ['伤害元素配置', row.damageElement?.configurationId],
    ['暴击随机原值', row.damageElement?.criticalRollRaw]
  );
  if (row.type === 'buff') fields.push(
    ['操作', row.label], ['Buff', row.buffId], ['层数', data?.buff?.layer], ['实例', data?.uniqueId],
    ['父实例', data?.parentUniqueId], ['施加者', name(recoveredUnitId(data?.buff?.executor_id))],
    ['创建者', name(recoveredUnitId(data?.buff?.creator_id))], ['来源单位', name(recoveredUnitId(data?.buff?.source_id))],
    ['来源类型', data?.buff?.from_type], ['来源参数', data?.buff?.from_params],
    ['记录开始时刻', data?.buff?.begin_time], ['记录时长', data?.buff?.total_time]
  );
  return fields.filter(([, value]) => value != null);
}
