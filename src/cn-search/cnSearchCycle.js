import { normalizeWorkbenchTimelineDuration } from '../domain/workbenchTimelineDuration';
import { sumCnAppliedTotals } from '../simulation/projection/projectCnFixedBossMetrics';

export const CN_CYCLIC_OBJECTIVE = 'steady-state-cyclic-dps';

export function createCnSearchCycle({ cycleMs = 15000, cycles = 3, measureCycle = cycles } = {}) {
  if (!Number.isSafeInteger(cycleMs) || cycleMs < 20 || cycleMs % 20 ||
      normalizeWorkbenchTimelineDuration(cycleMs) !== cycleMs)
    throw new Error('循环长度需同时对齐 20ms 与工作台 60 FPS 时间尺');
  if (!Number.isSafeInteger(cycles) || cycles < 2 || !Number.isSafeInteger(cycles * cycleMs))
    throw new Error('循环轮数需为大于或等于 2 的整数，且展开总时长不能溢出');
  if (!Number.isSafeInteger(measureCycle) || measureCycle < 1 || measureCycle > cycles)
    throw new Error('计分轮需在已展开的循环范围内');
  return { cycleMs, cycles, measureCycle };
}

export function expandCnSearchCycle(actions, { cycleMs, cycles }) {
  if (actions.some(action => !Number.isSafeInteger(action.startMs) || action.startMs < 0 || action.startMs >= cycleMs))
    throw new Error('单轮动作必须落在循环窗口内');
  let prefix = 'cycle:';
  while (actions.some(action => action.id.startsWith(prefix))) prefix += ':';
  return Array.from({ length: cycles }, (_, index) => actions.map(action => ({
    ...action, id: index === 0 ? action.id : `${prefix}${index + 1}:${action.id}`,
    startMs: action.startMs + index * cycleMs,
  }))).flat();
}

function cooldownKey(row) {
  return JSON.stringify([row.ownerKind, row.ownerId, row.kind, row.slot, row.groupId]);
}

function sameClockDuration(a, b) {
  // Nominal frames are rational thirds of a millisecond at 60 fps.
  return a === b || a !== null && b !== null && Math.abs(a - b) < 1e-7;
}

function cycleBoundaryKey(boundary) {
  const cooldowns = boundary.cooldowns.filter(row => row.remainingMs > .001 || row.charges != null && row.charges < row.maxCharges)
    .map(row => [cooldownKey(row), row.remainingMs, row.charges, row.maxCharges])
    .sort((a, b) => a[0].localeCompare(b[0]));
  return JSON.stringify([
    boundary.activeActorId, boundary.switchCooldownMs,
    boundary.heroes.map(row => [row.actorId, row.sp, row.hp]),
    boundary.kibos.map(row => [row.instanceId, row.sp]), cooldowns,
    boundary.enemyToughness, boundary.weakBreakState, boundary.weakBreakElapsedMs, boundary.enemyShields,
  ]);
}

export function projectCnSearchCycle({
  cycle, snapshots, boundaryAt, terminalEnemyHp, weakBreakTransitions, issues, clockBasis = 'elapsed', campaignAt,
}) {
  const { cycleMs, cycles, measureCycle } = cycle;
  const opening = boundaryAt((cycles - 1) * cycleMs);
  const ending = boundaryAt(cycles * cycleMs);
  const damageRows = Array.from({ length: cycles }, () => []);
  for (const row of snapshots) {
    if (row.trackKey === 'enemyHpDamage' && row.timeMs >= 0 && row.timeMs < cycles * cycleMs)
      damageRows[Math.floor(row.timeMs / cycleMs)].push(row);
  }
  const cycleDamages = damageRows.map(rows => sumCnAppliedTotals(rows).enemyHpDamage);
  const cycleDurations = cycleDamages.map((_, index) => {
    if (clockBasis === 'elapsed') return cycleMs;
    const start = campaignAt(index * cycleMs), end = campaignAt((index + 1) * cycleMs);
    return start === null || end === null ? null : end - start;
  });
  const measuredCycleDamage = cycleDamages[measureCycle - 1];
  const measuredCycleDurationMs = cycleDurations[measureCycle - 1];
  const measuredCycleDps = measuredCycleDamage === null || !(measuredCycleDurationMs > 0)
    ? null : measuredCycleDamage / (measuredCycleDurationMs / 1000);
  const controlledActorMatch = opening.activeActorId === ending.activeActorId;
  const spDeltaByActor = Object.fromEntries(opening.heroes.map(hero => [hero.actorId,
    ending.heroes.find(row => row.actorId === hero.actorId).sp - hero.sp]));
  const openingCooldowns = new Map(opening.cooldowns.map(row => [cooldownKey(row), row]));
  const cooldownOverflow = ending.cooldowns.filter(row => {
    const previous = openingCooldowns.get(cooldownKey(row));
    // A spare charge remains usable while a previous charge regenerates.
    if (row.charges != null && row.charges !== (previous?.charges ?? row.maxCharges))
      return row.charges < (previous?.charges ?? row.maxCharges);
    return row.remainingMs > (previous?.remainingMs ?? 0) + .001;
  });
  const reasons = [...issues];
  if (!controlledActorMatch) reasons.push('末轮前台角色未回到开场');
  for (const [actorId, delta] of Object.entries(spDeltaByActor))
    if (delta < 0) reasons.push(`${actorId} 末轮能量赤字 ${-delta}`);
  for (const pet of opening.kibos) {
    const delta = ending.kibos.find(row => row.instanceId === pet.instanceId).sp - pet.sp;
    if (delta < 0) reasons.push(`${pet.instanceId} 末轮能量赤字 ${-delta}`);
  }
  if (cooldownOverflow.length || ending.switchCooldownMs > opening.switchCooldownMs + .001)
    reasons.push('末轮冷却状态较开场继续累积');
  if (ending.unavailableCooldowns?.length) reasons.push('存在缺少来源投影的冷却，无法核验闭合');
  const resourcesClosed = reasons.length === 0;
  const targetDefeated = terminalEnemyHp <= 0;
  if (targetDefeated) reasons.push('目标血量已耗尽（含观察窗终帧）');
  if (measuredCycleDamage === null) reasons.push('计分轮缺少目标实扣记录');
  if (!(measuredCycleDurationMs > 0)) reasons.push('计分轮缺少可用的计分时长');
  const phasesByCycle = Array.from({ length: cycles }, () => []);
  for (const { timeMs, to } of weakBreakTransitions) {
    if (timeMs >= 0 && timeMs < cycles * cycleMs)
      phasesByCycle[Math.floor(timeMs / cycleMs)].push([timeMs % cycleMs, to]);
  }
  const terminalPhases = JSON.stringify(phasesByCycle.at(-1));
  const phaseDrift = opening.weakBreakState !== ending.weakBreakState ||
    opening.weakBreakElapsedMs !== ending.weakBreakElapsedMs ||
    JSON.stringify(phasesByCycle.at(-2)) !== terminalPhases;
  const damageDrift = cycleDamages.at(-2) !== cycleDamages.at(-1);
  const clockDrift = !sameClockDuration(cycleDurations.at(-2), cycleDurations.at(-1));
  const toughnessDrift = opening.enemyToughness !== ending.enemyToughness;
  let stableCycleRange = null;
  if (resourcesClosed && !targetDefeated && cycleDamages.at(-1) !== null && cycleDurations.at(-1) > 0 &&
      !phaseDrift && !damageDrift && !clockDrift && !toughnessDrift) {
    // The tail must repeat both the observed damage and the state it runs
    // from. A warm-up cycle may finish at that state but cannot count as it.
    const endKey = cycleBoundaryKey(ending);
    let startIndex = cycles;
    while (startIndex > 0) {
      const index = startIndex - 1;
      if (cycleDamages[index] !== cycleDamages.at(-1) || !sameClockDuration(cycleDurations[index], cycleDurations.at(-1)) ||
          JSON.stringify(phasesByCycle[index]) !== terminalPhases ||
          cycleBoundaryKey(boundaryAt(index * cycleMs)) !== endKey) break;
      startIndex = index;
    }
    if (cycles - startIndex >= 2) stableCycleRange = { startCycle: startIndex + 1, endCycle: cycles };
  }
  if (stableCycleRange) {
    if (measureCycle < stableCycleRange.startCycle) reasons.push('计分轮不在已验证稳定尾段');
  } else {
    if (phaseDrift) reasons.push('尾轮目标失衡阶段的边界或时序不同');
    if (damageDrift) reasons.push('尾轮实扣伤害不同');
    if (clockDrift) reasons.push('尾轮计分时长不同');
    if (toughnessDrift) reasons.push('轮末目标韧性仍在变化');
    if (reasons.length === 0) reasons.push('轮界状态相同的稳定尾轮不足两轮');
  }
  const closed = reasons.length === 0;
  const finiteWindow = resourcesClosed && !targetDefeated && measuredCycleDps !== null && !phaseDrift && !damageDrift && !clockDrift;
  return {
    ...cycle, closed, resourcesClosed, controlledActorMatch,
    status: closed ? 'closed' : finiteWindow ? 'finite-window' : 'unclosed',
    verificationScope: 'observed-cycles',
    stableCycleRange,
    target: { endingHpBeforeInputs: ending.enemyHp, terminalEnemyHp,
      openingToughness: opening.enemyToughness, endingToughness: ending.enemyToughness,
      openingWeakBreakState: opening.weakBreakState, endingWeakBreakState: ending.weakBreakState },
    openingControlledActorId: opening.activeActorId, endingControlledActorId: ending.activeActorId,
    spDeltaByActor, maxCooldownCarryoverMs: Math.max(ending.switchCooldownMs, ...ending.cooldowns.map(row => row.remainingMs)),
    cycleDamages, clockBasis, measuredCycleDurationMs, measuredCycleDamage, measuredCycleDps,
    steadyStateDamage: closed ? measuredCycleDamage : null, steadyStateDps: closed ? measuredCycleDps : null,
    reasons,
  };
}
