import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';

function parseCliArgs(argv = process.argv.slice(2)) {
  const [output, ...arguments_] = argv;
  const fullOnly = arguments_.includes('--full-only');
  const fitWindows = arguments_.includes('--fit-small-windows');
  const fitLimitMs = Number(arguments_.find(arg => arg.startsWith('--fit-limit-ms='))?.slice(15) ?? 60);
  const traceTiming = arguments_.includes('--trace-timing');
  const diagnoseSegments = arguments_.includes('--diagnose-segments');
  const maxSegments = Number(arguments_.find(arg => arg.startsWith('--max-segments='))?.slice(15) ?? 6);
  const limit = Number(arguments_.find(arg => arg.startsWith('--max-inputs='))?.slice(13) ?? Infinity);
  const throughMs = Number(arguments_.find(arg => arg.startsWith('--through-ms='))?.slice(13) ?? 0);
  const isolatedFreezeId = Number(arguments_.find(arg => arg.startsWith('--control-no-self-freeze='))?.slice(25) ?? 0);
  const priorReceiptPath = arguments_.find(arg => arg.startsWith('--reuse-adjustments='))?.slice('--reuse-adjustments='.length);
  const priorReceipt = priorReceiptPath ? JSON.parse(readFileSync(priorReceiptPath, 'utf8')) : null;
  const files = arguments_.filter(arg => !arg.startsWith('--'));
  return {
    output, fullOnly, fitWindows, fitLimitMs, traceTiming, diagnoseSegments, maxSegments,
    limit, throughMs, isolatedFreezeId, priorReceipt, files,
  };
}

function openingResource(log, unitId, beforeMs) {
  return log.events.find(row => row.type === 'hp-state' && row.targetId === unitId &&
    row.axisMs <= beforeMs && Number.isSafeInteger(row.spAfter));
}

function targetPreset(round, target) {
  return { enemyId: target.enemyId, packId: target.packId, level: target.level,
    abyssRoomId: round.room.roomId, spawnObjectId: target.spawnObjectId };
}

function damageSummary(events, target, endMs, startMs = 0) {
  const hits = events.filter(row => row.type === 'damage' && row.targetId === target.unitId &&
    row.axisMs >= startMs && row.axisMs < endMs && row.hpDamage > 0);
  return { count: hits.length, hpDamage: hits.reduce((sum, row) => sum + row.hpDamage, 0) };
}

const SHORT_AXIS_WINDOWS = Object.freeze({
  34900: { startMs: 8240, endMs: 23380, label: '34900-short-window' },
  34880: { startMs: 8820, endMs: 38820, label: '34880-short-window' },
  34890: { startMs: 22220, endMs: 47460, label: '34890-short-window' },
});

export function classifyAxisRejection({ error, rejectedAction, rejectedBlock, priorOutcome, targetEnemy, targetAvailableAtMs }) {
  const message = String(error ?? '');
  const windowMatch = /^(\d+)ms的(.+?)输入未经过来源许可窗口(?:；下个已观测许可时点为(\d+)ms)?/.exec(message);
  const simultaneousMatch = /^(\d+)ms 的输入与自动派生技能 (\d+) 同帧/.exec(message);
  const gaps = rejectedBlock?.observationEvidence?.evidenceGaps ?? [];
  const provKind = rejectedBlock?.provenance?.kind ?? null;
  const jointDiag = rejectedBlock?.jointStrikeDiagnosis ?? null;
  const blockLockTargetId = rejectedBlock?.provenance?.lockTargetId ?? null;
  const lockMismatch = blockLockTargetId && targetEnemy?.unitId
    ? blockLockTargetId !== targetEnemy.unitId
    : Boolean(jointDiag?.status === 'target-mismatch' ||
      rejectedBlock?.provenance?.targetMatchStatus === 'target-mismatch' ||
      rejectedBlock?.provenance?.targetMatchStatus === 'contact-target-mismatch');
  const isJointStrikeError = /合击|jointStrike/i.test(message) || rejectedBlock?.actionKind === 'joint-attack';
  const isMisclassified = Boolean(
    simultaneousMatch ||
    ['auto-follow-up', 'element-triggered-cast', 'system-or-ai-cast', 'charging-release',
      'charging-release-unpaired', 'pet-cast', 'hero-summon-cast', 'player-dodge-observed'].includes(provKind),
  );
  let category = 'scenario-evidence-gap';
  let subReason = 'unclassified-scenario-or-source-gap';
  if (isMisclassified) {
    category = 'auto-derivation-misclassification';
    subReason = simultaneousMatch ? 'same-frame-derived-collision' : `derived-provenance:${provKind}`;
  } else if (isJointStrikeError && lockMismatch) {
    category = 'target-mismatch';
    subReason = 'joint-strike-locked-target-mismatch';
  } else if (isJointStrikeError) {
    category = 'joint-strike-window-not-opened';
    subReason = 'same-target-joint-strike-threshold-unopened';
  } else if (windowMatch) {
    category = 'permission-or-freeze-window-diff';
    subReason = 'input-outside-source-permission-window';
  } else if (/切人|换人|主控|离场|输入(?:被)?屏蔽|受到来源输入屏蔽限制|InputIgnore|动作尚未结束|重叠|nonoverlapping/i.test(message)) {
    category = 'permission-or-freeze-window-diff';
    subReason = 'action-lock-switch-or-freeze-window-overlap';
  } else if (/未命中|碰撞|接触|target.*contact|after-damage|weakBreak/i.test(message)) {
    category = lockMismatch ? 'target-mismatch' : 'contact-admission-diff';
    subReason = lockMismatch ? 'locked-target-mismatch' : 'target-contact-admission-mismatch';
  } else if (/能量|sp|冷却|cd|资源|缺少|未绑定|未实现|等级|星赋/i.test(message) || gaps.includes('missing-parent-cast-for-connect-source')) {
    category = 'scenario-evidence-gap';
    subReason = 'resource-cultivation-or-log-evidence-gap';
  }
  const inputMs = windowMatch ? Number(windowMatch[1]) : simultaneousMatch ? Number(simultaneousMatch[1]) : (rejectedAction?.startMs ?? null);
  const expectedPermittedMs = windowMatch?.[3] ? Number(windowMatch[3]) : null;
  const timingDeltaMs = inputMs != null && expectedPermittedMs != null ? expectedPermittedMs - inputMs : null;
  const priorTiming = priorOutcome?.timing;
  const priorFreezes = priorTiming?.freeze ?? [];
  const antecedingLifecycles = (priorTiming?.actions ?? []).slice(-3).map(a => {
    const life = priorTiming.mainSkillLifecycles?.find(l => l.actionId === a.id) ??
      priorOutcome?.casts?.find(c => c.actionId === a.id);
    return { actionId: a.id, skillId: a.skillId, startMs: a.startMs, stopMs: life?.stopMs ?? life?.stoppedAtMs ?? null };
  });
  return {
    category,
    subReason,
    error: message,
    inputMs,
    expectedPermittedMs,
    timingDeltaMs,
    targetContext: {
      selectedTargetUnitId: targetEnemy?.unitId ?? null,
      selectedTargetEnemyId: targetEnemy?.enemyId ?? null,
      selectedTargetName: targetEnemy?.name ?? null,
      targetAvailableAtMs: targetAvailableAtMs ?? null,
      lockTargetId: rejectedBlock?.provenance?.lockTargetId ?? null,
      lockTarget: rejectedBlock?.provenance?.lockTarget ?? null,
      targetMatchStatus: rejectedBlock?.provenance?.targetMatchStatus ?? null,
      ...(jointDiag ? { jointStrikeDiagnosis: jointDiag } : {}),
    },
    rejectedAction: rejectedAction ? {
      id: rejectedAction.id,
      type: rejectedAction.type,
      actor: rejectedAction.actorCharacterId,
      skill: rejectedAction.skillId,
      rawStartMs: rejectedBlock?.rawStartMs ?? rejectedAction.recoveredInputTiming?.originalStartMs ?? rejectedAction.startMs,
      snappedStartMs: rejectedBlock?.snappedStartMs ?? rejectedAction.recoveredInputTiming?.snappedMs ?? rejectedAction.startMs,
      alignedStartMs: rejectedAction.startMs,
      chargeDurationMs: rejectedAction.chargeDurationMs ?? null,
      line: rejectedBlock?.sourceLine ?? null,
      provenance: rejectedBlock?.provenance ?? null,
      chargePhase: rejectedBlock?.chargePhase ?? null,
      switchPhase: rejectedBlock?.switchPhase ?? null,
      observationEvidence: rejectedBlock?.observationEvidence ?? null,
    } : null,
    antecedentContext: {
      priorPassingCount: priorOutcome ? (priorOutcome.coverage?.passingInputCount ?? priorOutcome.count ?? null) : null,
      priorWindowEndMs: priorOutcome?.windowEndMs ?? null,
      antecedingLifecycles,
      acceptedFreezeCount: priorFreezes.length,
      latestAcceptedFreeze: priorFreezes.at(-1) ?? null,
      activeInputControlsAtRejection: (priorTiming?.inputControls?.ignoreWindows ?? [])
        .filter(c => (c.firstBlockedAtMs ?? 0) <= (inputMs ?? Infinity) && (c.endMs == null || c.endMs >= (inputMs ?? 0)))
        .slice(-5),
    },
  };
}

const elementIdFromText = text => {
  const match = /ast_(\d+)\.asset/i.exec(String(text ?? ''));
  return match ? Number(match[1]) : null;
};

function normalizeActorCharFromEntity(entityId, actorOwnerByPetUnit) {
  if (typeof entityId !== 'string') return null;
  if (entityId.startsWith('actor-')) {
    const n = Number(entityId.slice('actor-'.length));
    return Number.isSafeInteger(n) ? n : null;
  }
  const petMatch = /^pet:(?:actor-)?(\d+):(\d+)$/.exec(entityId);
  if (petMatch) return Number(petMatch[1]);
  return actorOwnerByPetUnit?.get(entityId) ?? null;
}

function parsePetIdentityFromString(text) {
  if (typeof text !== 'string') return null;
  const match = /pet:(?:actor-)?(\d+):(\d+)/.exec(text);
  if (!match) return null;
  return { ownerCharId: Number(match[1]), petId: Number(match[2]) };
}

export function buildUnitActorResolver(round, log) {
  const unitToHero = new Map();
  const summonOwners = new Map();
  const petUnits = new Set();
  for (const row of log?.events ?? []) {
    if ((row.type === 'summon-create' || row.type === 'summon-confirm') && row.attackerId && row.targetId) {
      summonOwners.set(row.targetId, row.attackerId);
    }
  }
  for (const hero of round?.combatants ?? []) {
    unitToHero.set(hero.unitId, {
      actorCharacterId: hero.configurationId,
      petId: null,
      petUnitId: null,
      name: hero.name,
      isPet: false,
      isSummon: false,
    });
  }
  for (const pet of round?.companions ?? []) {
    petUnits.add(pet.unitId);
    const own = (round?.combatants ?? []).find(h => (pet.ownerUnitId ? h.unitId === pet.ownerUnitId : pet.slot != null && h.slot === pet.slot));
    unitToHero.set(pet.unitId, {
      actorCharacterId: own?.configurationId ?? null,
      petId: Number.isSafeInteger(pet.configurationId) ? pet.configurationId : null,
      petUnitId: pet.unitId,
      name: own ? `${own.name}·奇波` : (pet.name ?? `奇波${pet.configurationId ?? ''}`),
      isPet: true,
      isSummon: false,
    });
  }
  return unitId => {
    if (!unitId) return { actorCharacterId: null, petId: null, petUnitId: null, name: null, isPet: false, isSummon: false };
    if (unitToHero.has(unitId)) return unitToHero.get(unitId);
    let current = unitId;
    const seen = new Set();
    while (summonOwners.has(current) && !seen.has(current)) {
      seen.add(current);
      current = summonOwners.get(current);
    }
    if (unitToHero.has(current)) {
      const root = unitToHero.get(current);
      return { ...root, isPet: root.isPet || petUnits.has(current), isSummon: true };
    }
    return {
      actorCharacterId: null,
      petId: null,
      petUnitId: null,
      name: log?.participants?.get?.(unitId) ?? null,
      isPet: false,
      isSummon: false,
    };
  };
}

export function locateRejectedActionInSubset({ error, subset = [], byId = null } = {}) {
  const message = String(error ?? '');
  if (!Array.isArray(subset) || subset.length === 0) {
    return { index: null, action: null, locationStatus: 'empty-subset', matchedTimestampMs: null, candidateIndices: [] };
  }
  const windowMatch = /^(\d+)ms的(.+?)输入未经过来源许可窗口/.exec(message);
  const blockMatch = /^(\d+)ms的(.+?)受到来源输入屏蔽限制/.exec(message);
  const simultaneousMatch = /^(\d+)ms 的输入与自动派生技能 (\d+) 同帧/.exec(message);
  const matchedTimestampMs = windowMatch ? Number(windowMatch[1])
    : blockMatch ? Number(blockMatch[1])
    : simultaneousMatch ? Number(simultaneousMatch[1])
    : null;
  const inputLabel = windowMatch?.[2] ?? blockMatch?.[2] ?? null;

  const matchesLabel = (act, label) => {
    if (!label || label === '动作') return true;
    const t = String(act?.type ?? '').toLowerCase();
    const kind = String(byId?.get?.(act?.id)?.actionKind ?? '').toLowerCase();
    if (label === '普攻') return t === 'normal' || kind === 'normal';
    if (label === '重击') return t === 'charge' || t === 'heavy' || kind === 'heavy' || kind === 'charge';
    if (label === '战技') return t === 'skill' || kind === 'skill';
    if (label === '星决') return t === 'burst' || t === 'ultimate' || kind === 'burst' || kind === 'ultimate';
    if (label === '闪避') return t === 'dodge' || kind === 'dodge';
    if (label === '奇波指挥') return t === 'pet-command' || t === 'pet' || kind === 'pet-command';
    if (label === '切换') return t === 'switch' || kind === 'switch';
    return true;
  };

  if (matchedTimestampMs != null && Number.isFinite(matchedTimestampMs)) {
    const timeMatches = [];
    for (let i = 0; i < subset.length; i++) {
      if (subset[i]?.startMs === matchedTimestampMs) timeMatches.push(i);
    }
    const labelMatches = inputLabel && timeMatches.length > 1
      ? timeMatches.filter(i => matchesLabel(subset[i], inputLabel))
      : timeMatches;
    const candidateIndices = labelMatches.length > 0 ? labelMatches : timeMatches;
    if (candidateIndices.length === 1) {
      const index = candidateIndices[0];
      return { index, action: subset[index], locationStatus: 'unique-error-match', matchedTimestampMs, candidateIndices };
    }
    return {
      index: null,
      action: null,
      locationStatus: candidateIndices.length > 1 ? 'ambiguous-error-match' : 'timestamp-not-in-subset',
      matchedTimestampMs,
      candidateIndices,
    };
  }
  return { index: null, action: null, locationStatus: 'unknown-unbisected-failure', matchedTimestampMs: null, candidateIndices: [] };
}

export function evaluateUnverifiedFailureCoverage({
  requestedStartMs,
  requestedEndMs,
  totalRequestedInputs = 0,
  failedActionLocation = null,
}) {
  const reqStart = Number.isFinite(requestedStartMs) ? requestedStartMs : 0;
  const reqEnd = Number.isFinite(requestedEndMs) ? Math.max(reqStart, requestedEndMs) : reqStart;
  const requestedDurationMs = Math.max(0, reqEnd - reqStart);
  const failedIndex = Number.isSafeInteger(failedActionLocation?.index) ? failedActionLocation.index : null;
  return {
    status: 'failed-no-usable-report',
    truncated: true,
    hasUsableReport: false,
    requestedWindow: { startMs: reqStart, endMs: reqEnd },
    executedWindow: null,
    comparableWindow: null,
    comparableDurationMs: 0,
    requestedDurationMs,
    comparableTimeCoverageRatio: 0,
    passingInputCount: null,
    verifiedPassingInputCount: 0,
    passingInputUpperBound: failedIndex,
    totalRequestedInputCount: totalRequestedInputs,
    failedActionIndex: failedIndex,
    failedActionLocationStatus: failedActionLocation?.locationStatus ?? 'unknown-unbisected-failure',
  };
}

export function evaluateWindowCoverage({
  requestedStartMs,
  requestedEndMs,
  executedStartMs,
  executedEndMs,
  totalRequestedInputs = 0,
  passingInputs = 0,
  comparableInputsInRequestedWindow = null,
  totalInputsInRequestedWindow = null,
}) {
  const reqStart = Number.isFinite(requestedStartMs) ? requestedStartMs : 0;
  const reqEnd = Number.isFinite(requestedEndMs) ? Math.max(reqStart, requestedEndMs) : reqStart;
  const execStart = Number.isFinite(executedStartMs) ? executedStartMs : 0;
  const execEnd = Number.isFinite(executedEndMs) ? Math.max(execStart, executedEndMs) : execStart;
  const truncated = totalRequestedInputs > 0 && passingInputs < totalRequestedInputs;
  const requestedDurationMs = Math.max(0, reqEnd - reqStart);
  const compStart = Math.max(reqStart, execStart);
  const compEnd = Math.min(reqEnd, execEnd);
  const hasComparableSpan = passingInputs > 0 && compEnd > compStart;
  const comparableWindow = hasComparableSpan ? { startMs: compStart, endMs: compEnd } : null;
  const comparableDurationMs = comparableWindow ? comparableWindow.endMs - comparableWindow.startMs : 0;
  const comparableTimeCoverageRatio = requestedDurationMs > 0
    ? Number((comparableDurationMs / requestedDurationMs).toFixed(4))
    : (hasComparableSpan ? 1 : 0);
  let status = 'complete-window';
  if (passingInputs === 0 || (!hasComparableSpan && truncated)) {
    status = 'truncated-before-window-start';
  } else if (!hasComparableSpan) {
    status = 'empty-or-disjoint-window';
  } else if (truncated || compStart > reqStart || compEnd < reqEnd) {
    status = 'partial-window-truncated';
  }
  return {
    status,
    truncated,
    requestedWindow: { startMs: reqStart, endMs: reqEnd },
    executedWindow: { startMs: execStart, endMs: execEnd },
    comparableWindow,
    comparableDurationMs,
    requestedDurationMs,
    comparableTimeCoverageRatio,
    passingInputCount: passingInputs,
    totalRequestedInputCount: totalRequestedInputs,
    ...(comparableInputsInRequestedWindow != null ? { comparableWindowInputCount: comparableInputsInRequestedWindow } : {}),
    ...(totalInputsInRequestedWindow != null ? { requestedWindowInputCount: totalInputsInRequestedWindow } : {}),
  };
}

function buildEnemyReceiverSet(round, report, targetEnemy) {
  const enemyIds = new Set(['enemy', 'target', 'enemy:selected']);
  if (targetEnemy?.unitId) enemyIds.add(targetEnemy.unitId);
  if (report?.timelineReview?.enemy?.id) enemyIds.add(report.timelineReview.enemy.id);
  return enemyIds;
}

export function collectPreSpawnDiagnostics({ log, round, report, targetEnemy, targetAvailableAtMs = 0 }) {
  const cutoff = Number.isFinite(targetAvailableAtMs) && targetAvailableAtMs > 0 ? targetAvailableAtMs : 0;
  if (!(cutoff > 0) || !report) {
    return {
      targetAvailableAtMs: cutoff,
      observed: { damageHits: 0, targetBuffEvents: 0 },
      predicted: {
        enemyHpDamageHits: 0,
        enemyToughnessDamageHits: 0,
        targetBuffAndElementEvents: 0,
        targetContactFreezes: 0,
        petAiEarlyEvents: 0,
        totalPredictedPreSpawnEvents: 0,
      },
      hasPredictedPreSpawnActivity: false,
      samples: { enemyDamage: [], targetBuffsAndElements: [], targetFreezes: [], petAi: [] },
    };
  }
  const enemyReceiverIds = buildEnemyReceiverSet(round, report, targetEnemy);
  const selectedUnitId = targetEnemy?.unitId ?? null;
  const obsDamageHits = (log?.events ?? []).filter(row =>
    row.type === 'damage' &&
    (selectedUnitId ? row.targetId === selectedUnitId : true) &&
    row.axisMs >= 0 && row.axisMs < cutoff && row.hpDamage > 0);
  const obsBuffEvents = (log?.events ?? []).filter(row =>
    row.type === 'buff' &&
    (selectedUnitId ? row.targetId === selectedUnitId : true) &&
    row.axisMs >= 0 && row.axisMs < cutoff &&
    [1, 2, 3, 9, 10, 11, 12].includes(row.payload?.op));

  const isTargetDelta = row => {
    if (row.targetId == null) return true;
    return enemyReceiverIds.has(row.targetId);
  };
  const predHpHits = (report.deltas ?? []).filter(row =>
    row.trackKey === 'enemyHpDamage' && row.delta > 0 && row.timeMs >= 0 && row.timeMs < cutoff && isTargetDelta(row));
  const predToughnessHits = (report.deltas ?? []).filter(row =>
    row.trackKey === 'enemyToughnessDamage' && row.delta > 0 && row.timeMs >= 0 && row.timeMs < cutoff && isTargetDelta(row));

  const seenTargetBuf = new Set();
  const targetBuffSamples = [];
  const pushTargetBuf = (row) => {
    if (row.timeMs == null || row.timeMs < 0 || row.timeMs >= cutoff) return;
    if (row.eventId && seenTargetBuf.has(`id:${row.eventId}`)) return;
    const semanticKey = `${row.elementId ?? 'na'}|${row.op}|${row.timeMs}`;
    if (seenTargetBuf.has(semanticKey)) return;
    if (row.eventId) seenTargetBuf.add(`id:${row.eventId}`);
    seenTargetBuf.add(semanticKey);
    targetBuffSamples.push(row);
  };

  const isEnemyTargetBand = (targetKind, targetId) =>
    targetKind === 'enemy' || (targetId != null && enemyReceiverIds.has(targetId));

  for (const band of report.timelineReview?.effectIntervals ?? []) {
    if (!isEnemyTargetBand(band.targetKind, band.targetId)) continue;
    const detail = report.timelineReview?.details?.[band.intervalId];
    const elementId = detail?.sourceElementId ?? elementIdFromText(band.effectId);
    const events = detail?.lifecycle ?? band.lifecycleEvents ?? [];
    if (events.length) {
      for (const ev of events) {
        pushTargetBuf({
          source: 'timelineReview',
          eventId: ev.eventId,
          elementId,
          op: ev.type ?? 'apply',
          timeMs: ev.timeMs,
          effectName: band.effectName,
        });
      }
    } else if (Number.isFinite(band.startMs)) {
      pushTargetBuf({
        source: 'timelineReview',
        elementId,
        op: 'apply',
        timeMs: band.startMs,
        effectName: band.effectName,
      });
    }
  }
  for (const ev of report.effects?.loadoutLifecycle ?? []) {
    if (!isEnemyTargetBand(ev.targetKind, ev.targetId)) continue;
    pushTargetBuf({
      source: 'loadoutLifecycle',
      eventId: ev.eventId,
      elementId: ev.sourceIdentity?.elementConfigId ?? elementIdFromText(ev.effectId),
      op: ev.type ?? 'apply',
      timeMs: ev.timeMs,
      effectName: ev.effectName,
    });
  }
  for (const ev of report.effects?.commonMarkContainers ?? []) {
    pushTargetBuf({
      source: 'commonMarkContainers',
      eventId: ev.eventId,
      elementId: ev.elementId,
      op: ev.type ?? 'apply',
      timeMs: ev.timeMs,
      effectName: `mark:${ev.elementId}`,
    });
  }
  for (const ev of report.effects?.targetElements ?? []) {
    pushTargetBuf({
      source: 'targetElements',
      elementId: ev.elementId ?? null,
      op: ev.kind ?? 'target-element',
      timeMs: ev.timeMs,
      effectName: ev.effectName ?? ev.kind,
    });
  }

  const predTargetFreezes = (report.effects?.freeze ?? []).filter(row =>
    row.accepted !== false && row.kind === 'enemy' && row.timeMs >= 0 && row.timeMs < cutoff);

  const seenPetAi = new Set();
  const petAiSamples = [];
  const pushPetAi = item => {
    const key = `${item.kind}|${item.timeMs}|${item.skillId ?? ''}|${item.nativePetInstanceId ?? ''}|${item.hitKey ?? ''}`;
    if (seenPetAi.has(key)) return;
    seenPetAi.add(key);
    petAiSamples.push(item);
  };
  for (const row of report.nativePets?.receipts ?? []) {
    if (row.timeMs == null || row.timeMs < 0 || row.timeMs >= cutoff) continue;
    const cmdId = String(row.nativePetCommandId ?? row.id ?? '');
    const isAi = cmdId.startsWith('pet-ai:') || row.kind === 'native-pet-ordinary-response' ||
      row.kind === 'native-pet-triggered-cast-receipt' ||
      (row.kind === 'native-pet-skill-start' && !cmdId.startsWith('hero-pet-command:') && !cmdId.startsWith('pet-initial-passive:'));
    if (isAi) {
      pushPetAi({
        kind: row.kind,
        timeMs: row.timeMs,
        skillId: row.skillId ?? null,
        nativePetInstanceId: row.nativePetInstanceId ?? null,
        nativePetCommandId: row.nativePetCommandId ?? null,
      });
    }
  }
  for (const row of predHpHits) {
    if (row.sourceIdentity?.nativePetCastId || row.sourceIdentity?.nativePetInstanceId) {
      pushPetAi({
        kind: 'pet-early-damage-hit',
        timeMs: row.timeMs,
        skillId: row.skillId ?? row.sourceIdentity?.skillId ?? null,
        nativePetInstanceId: row.sourceIdentity?.nativePetInstanceId ?? null,
        hitKey: row.hitKey,
        delta: row.delta,
      });
    }
  }

  const totalPredicted = predHpHits.length + predToughnessHits.length + targetBuffSamples.length +
    predTargetFreezes.length + petAiSamples.length;
  return {
    targetAvailableAtMs: cutoff,
    observed: {
      damageHits: obsDamageHits.length,
      targetBuffEvents: obsBuffEvents.length,
    },
    predicted: {
      enemyHpDamageHits: predHpHits.length,
      enemyToughnessDamageHits: predToughnessHits.length,
      targetBuffAndElementEvents: targetBuffSamples.length,
      targetContactFreezes: predTargetFreezes.length,
      petAiEarlyEvents: petAiSamples.length,
      totalPredictedPreSpawnEvents: totalPredicted,
    },
    hasPredictedPreSpawnActivity: totalPredicted > 0,
    samples: {
      enemyDamage: predHpHits.slice(0, 10).map(r => ({ hitKey: r.hitKey, timeMs: r.timeMs, skillId: r.skillId ?? null, elementId: r.elementId ?? null, delta: r.delta })),
      targetBuffsAndElements: targetBuffSamples.slice(0, 15),
      targetFreezes: predTargetFreezes.slice(0, 10).map(r => ({ eventId: r.eventId, timeMs: r.timeMs, elementId: r.elementId ?? null, actorId: r.actorId ?? null })),
      petAi: petAiSamples.slice(0, 15),
    },
  };
}

function isUnresolvedReceiverKey(key) {
  return !key || key.startsWith('pet-unresolved:') || key.startsWith('enemy-unresolved:') || key.startsWith('unresolved:');
}

export function compareBuffAndMarkLifecycles({ log, round, report, targetEnemy, targetAvailableAtMs = 0, windowStartMs = 0, windowEndMs = Infinity, getCnObservedElement }) {
  const actorEntityMap = new Map();
  const receiverLabelByKey = new Map();
  for (const hero of round?.combatants ?? []) {
    const key = `actor:${hero.configurationId}`;
    actorEntityMap.set(hero.unitId, key);
    actorEntityMap.set(`actor-${hero.configurationId}`, key);
    actorEntityMap.set(key, key);
    receiverLabelByKey.set(key, hero.name);
  }
  const companionUnitIds = new Set();
  for (const pet of round?.companions ?? []) {
    companionUnitIds.add(pet.unitId);
    const own = (round?.combatants ?? []).find(h => (pet.ownerUnitId ? h.unitId === pet.ownerUnitId : pet.slot != null && h.slot === pet.slot));
    const key = own && Number.isSafeInteger(pet.configurationId)
      ? `pet:${own.configurationId}:${pet.configurationId}`
      : `pet-unresolved:obs:${pet.unitId}`;
    actorEntityMap.set(pet.unitId, key);
    if (own && Number.isSafeInteger(pet.configurationId)) {
      actorEntityMap.set(`pet:actor-${own.configurationId}:${pet.configurationId}`, key);
      actorEntityMap.set(`pet:${own.configurationId}:${pet.configurationId}`, key);
    }
    receiverLabelByKey.set(key, pet.name ?? `奇波${pet.configurationId ?? pet.unitId}`);
  }
  for (const enemy of round?.enemies ?? []) {
    const key = enemy.unitId === targetEnemy?.unitId ? 'enemy:selected' : `enemy:${enemy.unitId}`;
    actorEntityMap.set(enemy.unitId, key);
    receiverLabelByKey.set(key, enemy.name);
  }
  if (targetEnemy?.unitId) {
    actorEntityMap.set(targetEnemy.unitId, 'enemy:selected');
    receiverLabelByKey.set('enemy:selected', targetEnemy.name ?? targetEnemy.unitId);
  }
  if (report?.timelineReview?.enemy?.id) {
    actorEntityMap.set(report.timelineReview.enemy.id, 'enemy:selected');
  }
  actorEntityMap.set('target', 'enemy:selected');
  actorEntityMap.set('enemy:selected', 'enemy:selected');

  // Identify unambiguous native PlayerEntity (verify_info.source_type === 6 self-buff outside hero/pet/enemy)
  const playerUnitCandidates = new Set();
  for (const row of log?.events ?? []) {
    if (row.type !== 'buff' || !row.targetId || actorEntityMap.has(row.targetId)) continue;
    if (row.payload?.verify_info?.source_type === 6 && row.targetId === row.attackerId && row.targetId === row.creatorId) {
      playerUnitCandidates.add(row.targetId);
    }
  }
  const hasUniquePlayerEntity = playerUnitCandidates.size === 1;
  if (hasUniquePlayerEntity) {
    const [playerUnitId] = playerUnitCandidates;
    actorEntityMap.set(playerUnitId, 'player:entity');
    receiverLabelByKey.set('player:entity', '玩家实体');
  }

  const predPetKeyByInstanceId = new Map();
  const predPetsByOwnerAndName = new Map();
  for (const inst of report?.nativePets?.instances ?? []) {
    const ownerChar = normalizeActorCharFromEntity(inst.ownerActorId);
    const key = ownerChar != null && Number.isSafeInteger(inst.petId)
      ? `pet:${ownerChar}:${inst.petId}`
      : `pet-unresolved:pred:${inst.instanceId ?? inst.petId ?? 'unknown'}`;
    if (inst.instanceId) {
      predPetKeyByInstanceId.set(inst.instanceId, key);
      actorEntityMap.set(inst.instanceId, key);
    }
    if (inst.ownerActorId && inst.name) {
      const k = `${inst.ownerActorId}|${inst.name}`;
      const list = predPetsByOwnerAndName.get(k) ?? [];
      list.push(key);
      predPetsByOwnerAndName.set(k, list);
    }
    if (!receiverLabelByKey.has(key)) {
      receiverLabelByKey.set(key, inst.name ?? `奇波${inst.petId ?? ''}`);
    }
  }

  const normalizeReceiver = (id, targetKind, meta = {}) => {
    if (targetKind === 'kibo' || (typeof id === 'string' && (id.startsWith('pet:') || id.startsWith('kibo:')))) {
      if (meta.ownerActorId && Number.isSafeInteger(meta.petId)) {
        const ownerChar = normalizeActorCharFromEntity(meta.ownerActorId);
        if (ownerChar != null) return `pet:${ownerChar}:${meta.petId}`;
      }
      if (id && predPetKeyByInstanceId.has(id)) return predPetKeyByInstanceId.get(id);
      if (id && actorEntityMap.has(id) && String(actorEntityMap.get(id)).startsWith('pet:')) {
        return actorEntityMap.get(id);
      }
      const parsed = parsePetIdentityFromString(id) ??
        parsePetIdentityFromString(meta.instanceKey) ??
        parsePetIdentityFromString(meta.intervalId) ??
        parsePetIdentityFromString(meta.effectId);
      if (parsed) return `pet:${parsed.ownerCharId}:${parsed.petId}`;
      if (id && meta.targetName) {
        const candidates = predPetsByOwnerAndName.get(`${id}|${meta.targetName}`) ?? [];
        if (candidates.length === 1) return candidates[0];
      }
      return `pet-unresolved:${id ?? 'missing'}`;
    }
    if (targetKind === 'enemy') {
      if (!id) return (round?.enemies?.length ?? 1) <= 1 ? 'enemy:selected' : 'enemy-unresolved:missing';
      if (actorEntityMap.has(id)) return actorEntityMap.get(id);
      if (id === 'enemy') {
        return (!report?.targetEnemyPreset || !targetEnemy?.enemyId || report.targetEnemyPreset.enemyId === targetEnemy.enemyId)
          ? 'enemy:selected'
          : `enemy-unresolved:${id}`;
      }
      return `enemy:${id}`;
    }
    if (typeof id === 'string' && id.startsWith('cn-source-player:')) {
      return hasUniquePlayerEntity ? 'player:entity' : `player:${id.slice('cn-source-player:'.length)}`;
    }
    if (!id) return null;
    if (actorEntityMap.has(id)) return actorEntityMap.get(id);
    if (typeof id === 'string' && id.startsWith('actor-')) {
      const charId = normalizeActorCharFromEntity(id);
      return charId != null ? `actor:${charId}` : `unresolved:${id}`;
    }
    if (typeof id === 'string' && id.startsWith('actor:')) return id;
    return `unresolved:${id}`;
  };

  // Track observed buff/mark operations with layer transitions and elementId resolution via native (receiver, instanceId)
  const lastLayerByInstance = new Map();
  const elementMetaByInstance = new Map();
  const observedEvents = [];
  const unresolvedObservedEvents = [];
  const unresolvedObservedReasonCounts = {};
  const pushUnresolvedObs = (record, reason) => {
    unresolvedObservedReasonCounts[reason] = (unresolvedObservedReasonCounts[reason] ?? 0) + 1;
    unresolvedObservedEvents.push({ ...record, reason });
  };
  let preSpawnBuffContacts = 0;
  const ops = ['apply', 'refresh', 'stack', 'remove', 'expiry'];
  for (const row of log?.events ?? []) {
    if (row.type !== 'buff' || row.axisMs >= windowEndMs) continue;
    const opCode = row.payload?.op;
    const rawInst = row.instanceId;
    const validInstId = rawInst != null && String(rawInst).trim() !== '' && String(rawInst) !== '0'
      ? String(rawInst)
      : null;
    const receiverKey = normalizeReceiver(row.targetId, null);
    const receiverResolved = !isUnresolvedReceiverKey(receiverKey) && actorEntityMap.has(row.targetId);
    const metaKey = validInstId && receiverResolved ? `${receiverKey}|${validInstId}` : null;
    const rawPriorMeta = metaKey ? elementMetaByInstance.get(metaKey) : null;
    const priorMeta = rawPriorMeta && rawPriorMeta.receiverKey === receiverKey && rawPriorMeta.targetUnitId === row.targetId
      ? rawPriorMeta
      : null;
    const prevLayer = priorMeta && metaKey ? (lastLayerByInstance.get(metaKey) ?? null) : null;
    const explicitBuffId = Number.isSafeInteger(row.buffId) && row.buffId > 0 ? row.buffId : null;
    const resolvedElementId = explicitBuffId ?? (priorMeta?.elementId ?? null);
    const layer = row.payload?.buff?.layer ?? null;

    let operation = null;
    let stackBefore = null;
    let terminationCauseStatus = null;
    let updateCauseStatus = null;
    let missingPriorForUpdate = false;
    const hasRefreshProof = row.refreshProven === true || row.payload?.refreshProven === true;

    if ([1, 7, 10, 11].includes(opCode)) {
      if (priorMeta && explicitBuffId != null && priorMeta.elementId !== explicitBuffId) {
        lastLayerByInstance.delete(metaKey);
        elementMetaByInstance.delete(metaKey);
        operation = 'apply';
        stackBefore = 0;
      } else if (prevLayer != null) {
        stackBefore = prevLayer;
        if (layer != null && layer > prevLayer) {
          operation = 'stack';
        } else if (hasRefreshProof) {
          operation = 'refresh';
        } else {
          operation = 'update';
          updateCauseStatus = 'repeated-add-no-lifetime-reset-evidence';
        }
      } else {
        stackBefore = 0;
        operation = 'apply';
      }
      if (metaKey && Number.isSafeInteger(resolvedElementId)) {
        lastLayerByInstance.set(metaKey, layer);
        elementMetaByInstance.set(metaKey, {
          receiverKey,
          targetUnitId: row.targetId,
          elementId: resolvedElementId,
          skillId: row.skillId ?? null,
        });
      }
    } else if (opCode === 3) {
      // BaseElement.cs:169-181 emits op=3 unconditionally in numberLayers setter & online sync without duration/reset fields.
      if (!priorMeta || prevLayer == null) {
        missingPriorForUpdate = true;
      } else {
        stackBefore = prevLayer;
        if (layer != null && layer > prevLayer) {
          operation = 'stack';
        } else if (hasRefreshProof) {
          operation = 'refresh';
        } else {
          operation = 'update';
          updateCauseStatus = 'op3-no-lifetime-reset-evidence';
        }
        if (metaKey && layer != null) lastLayerByInstance.set(metaKey, layer);
      }
    } else if (opCode === 2 || opCode === 12) {
      // Native AliveElementSystem.cs:171-219 + BaseElement.cs:1739-1752 both emit op=2 on OnReset() for removals & expiries alike.
      const explicitCause = row.terminationCause === 'remove' || row.terminationCause === 'expiry'
        ? row.terminationCause
        : (row.payload?.terminationCause === 'remove' || row.payload?.terminationCause === 'expiry'
          ? row.payload.terminationCause
          : null);
      operation = explicitCause ?? 'terminate';
      terminationCauseStatus = explicitCause ? 'verified-explicit-cause' : 'reason-unverified-op2';
      stackBefore = prevLayer;
      if (metaKey) {
        lastLayerByInstance.delete(metaKey);
        elementMetaByInstance.delete(metaKey);
      }
    } else if (opCode === 9) {
      // Native DotDamageElement.cs:73 emits op=9 only on Curse DoT end-damage trigger, NOT general buff expiry.
      operation = 'dot-end-trigger';
    }
    if (!operation && !missingPriorForUpdate) continue;
    if (targetEnemy?.unitId && row.targetId === targetEnemy.unitId && targetAvailableAtMs > 0 && row.axisMs < targetAvailableAtMs) {
      preSpawnBuffContacts++;
    }
    if (row.axisMs < windowStartMs) continue;
    const elType = Number.isSafeInteger(resolvedElementId)
      ? (getCnObservedElement?.(resolvedElementId)?.source?.type ?? null)
      : null;
    const obsRecord = {
      elementId: resolvedElementId,
      elementIdFromInstance: row.buffId == null && resolvedElementId != null,
      elementKind: elType === 'ConfigTChangePropertyElementParams' ? 'property-buff' : (elType ?? 'mark-or-element'),
      instanceId: validInstId,
      opCode,
      receiverKey,
      receiverName: receiverLabelByKey.get(receiverKey) ?? row.targetId,
      targetUnitId: row.targetId,
      operation,
      ...(terminationCauseStatus ? { terminationCauseStatus } : {}),
      ...(updateCauseStatus ? { updateCauseStatus } : {}),
      stackBefore,
      stacks: layer,
      timeMs: row.axisMs,
      line: row.sourceLine,
      sourceSkill: row.skillId ?? priorMeta?.skillId ?? null,
    };
    if (!receiverResolved) {
      pushUnresolvedObs(obsRecord, 'unresolved-observed-receiver');
      continue;
    }
    if (!validInstId) {
      pushUnresolvedObs(obsRecord, 'missing-observed-instance-id');
      continue;
    }
    if (missingPriorForUpdate) {
      pushUnresolvedObs(obsRecord, Number.isSafeInteger(resolvedElementId)
        ? 'missing-prior-instance-for-update'
        : 'missing-observed-element-id-for-op');
      continue;
    }
    if (!Number.isSafeInteger(resolvedElementId)) {
      pushUnresolvedObs(obsRecord, 'missing-observed-element-id-for-op');
      continue;
    }
    if (operation === 'dot-end-trigger') {
      pushUnresolvedObs(obsRecord, 'dot-end-trigger-op9-not-general-expiry');
      continue;
    }
    observedEvents.push(obsRecord);
  }

  // Extract predicted lifecycle events across projections while excluding internal calculator mark proxies
  // and strictly deduplicating shared lifecycle projections.
  const isCalculatorMarkProxy = ({ effectId, instanceId, instanceKey, intervalId, eventId, sourceStatus, tags } = {}) => {
    const ids = [effectId, instanceId, instanceKey, intervalId, eventId].filter(v => typeof v === 'string');
    if (ids.some(id => /(?:^|[|/])cn-mark:[^:|/]+:(?:holding|consumed)(?:[:|/]|$)/.test(id))) return true;
    if (sourceStatus === 'verified-tuning-mark-generated' && ids.some(id => id.includes('cn-mark:'))) return true;
    if (Array.isArray(tags) && tags.includes('cn-common-mark')) return true;
    return false;
  };
  const predictedEvents = [];
  const unresolvedPredictedEvents = [];
  const excludedProxyPredictedEvents = [];
  const seenPredEventIds = new Set();
  const seenPredExactKeys = new Set();
  const seenPredSemanticBuckets = new Map();
  let duplicateProjectionCount = 0;
  const dedupOp = op => (op === 'expiry' || op === 'remove' ? 'terminate' : op);
  const addPred = evt => {
    if (!Number.isSafeInteger(evt.elementId) || evt.timeMs < windowStartMs || evt.timeMs >= windowEndMs) return;
    if (isCalculatorMarkProxy(evt)) {
      excludedProxyPredictedEvents.push({
        source: evt.source,
        eventId: evt.eventId ?? null,
        effectId: evt.effectId ?? null,
        elementId: evt.elementId,
        receiverKey: evt.receiverKey,
        operation: evt.operation,
        timeMs: evt.timeMs,
        reason: 'calculator-mark-proxy-excluded',
      });
      return;
    }
    if (evt.eventId && seenPredEventIds.has(evt.eventId)) {
      duplicateProjectionCount++;
      return;
    }
    const exactSameSourceKey = `${evt.source}|${evt.elementId}|${evt.receiverKey}|${evt.operation}|${evt.timeMs}|${evt.stacks ?? ''}|${evt.instanceId ?? ''}`;
    if (seenPredExactKeys.has(exactSameSourceKey)) {
      duplicateProjectionCount++;
      return;
    }
    // Cross-projection deduplication: preserve genuinely distinct instances (distinct eventIds or distinct explicit native instanceKeys),
    // while deduplicating redundant projection aliases of the same lifecycle event.
    const semKey = `${evt.elementId}|${evt.receiverKey}|${dedupOp(evt.operation)}|${evt.timeMs}`;
    const existingList = seenPredSemanticBuckets.get(semKey) ?? [];
    const crossDuplicate = existingList.some(prev => {
      if (prev.source === evt.source) return false;
      if (prev.eventId && evt.eventId && prev.eventId !== evt.eventId) {
        if (prev.nativeInstanceKey && evt.nativeInstanceKey && prev.nativeInstanceKey === evt.nativeInstanceKey) {
          return prev.operation === evt.operation && prev.stacks === evt.stacks;
        }
        return false;
      }
      if (prev.nativeInstanceKey && evt.nativeInstanceKey && prev.nativeInstanceKey !== evt.nativeInstanceKey) {
        return false;
      }
      return prev.stacks == null || evt.stacks == null || prev.stacks === evt.stacks;
    });
    if (crossDuplicate) {
      duplicateProjectionCount++;
      return;
    }
    if (evt.eventId) seenPredEventIds.add(evt.eventId);
    seenPredExactKeys.add(exactSameSourceKey);
    existingList.push(evt);
    seenPredSemanticBuckets.set(semKey, existingList);
    if (isUnresolvedReceiverKey(evt.receiverKey)) {
      unresolvedPredictedEvents.push({ ...evt, reason: 'unresolved-predicted-receiver' });
      return;
    }
    const validPredInstId = evt.instanceId != null && String(evt.instanceId).trim() !== '' && String(evt.instanceId) !== '0'
      ? String(evt.instanceId)
      : null;
    if (!validPredInstId) {
      unresolvedPredictedEvents.push({ ...evt, reason: 'missing-predicted-instance-id' });
      return;
    }
    predictedEvents.push({ ...evt, instanceId: validPredInstId });
  };
  const mapEffectEventType = (type, stackBefore, stackAfter) => {
    if (type === 'EFFECT_APPLIED' || type === 'EFFECT_INHERITED') return 'apply';
    if (type === 'EFFECT_REFRESHED') return (stackAfter ?? 0) > (stackBefore ?? 0) ? 'stack' : 'refresh';
    if (type === 'EFFECT_EXPIRED') return 'expiry';
    if (type === 'EFFECT_REMOVED') return 'remove';
    return null;
  };
  for (const ev of report?.effects?.buffLifecycles ?? []) {
    const elementId = Number.isSafeInteger(ev.elementId)
      ? ev.elementId
      : (ev.sourceIdentity?.elementConfigId ?? elementIdFromText(ev.effectId));
    const receiverKey = normalizeReceiver(ev.targetId, ev.targetKind, {
      ownerActorId: ev.ownerActorId,
      petId: ev.petId,
      instanceKey: ev.instanceKey,
      effectId: ev.effectId,
      targetName: ev.targetName,
    });
    const op = ops.includes(ev.operation)
      ? ev.operation
      : mapEffectEventType(ev.type, ev.stackBefore, ev.stackAfter);
    if (!Number.isSafeInteger(elementId) || !op) continue;
    addPred({
      source: 'buffLifecycles',
      eventId: ev.eventId ?? null,
      effectId: ev.effectId ?? null,
      elementId,
      instanceId: ev.instanceId ?? ev.instanceKey ?? ev.effectId ?? null,
      nativeInstanceKey: ev.instanceKey ?? ev.instanceId ?? null,
      sourceStatus: ev.sourceStatus ?? null,
      tags: ev.tags ?? null,
      receiverKey,
      receiverName: receiverLabelByKey.get(receiverKey) ?? ev.targetName ?? ev.targetId,
      operation: op,
      stackBefore: ev.stackBefore ?? null,
      stacks: ev.stackAfter ?? null,
      timeMs: ev.timeMs,
      sourceActorId: ev.sourceActorId ?? null,
      actionId: ev.actionId ?? null,
      appliedToCalculators: Boolean(ev.appliedToCalculators),
    });
  }
  for (const band of report?.timelineReview?.effectIntervals ?? []) {
    const detail = report.timelineReview?.details?.[band.intervalId];
    const elementId = detail?.sourceElementId ?? elementIdFromText(band.effectId);
    const receiverKey = normalizeReceiver(band.targetId, band.targetKind, {
      instanceKey: band.instanceKey,
      intervalId: band.intervalId,
      effectId: band.effectId,
      targetName: detail?.targetName ?? band.targetName,
    });
    if (!Number.isSafeInteger(elementId)) continue;
    const baseInstanceId = (typeof band.intervalId === 'string' && band.intervalId.includes(':phase:')
      ? band.intervalId.split(':phase:')[0]
      : null) || band.instanceKey || band.intervalId || null;
    for (const ev of detail?.lifecycle ?? band.lifecycleEvents ?? []) {
      const op = mapEffectEventType(ev.type, ev.stackBefore, ev.stackAfter);
      if (!op) continue;
      addPred({
        source: 'timelineReview',
        eventId: ev.eventId ?? null,
        effectId: band.effectId ?? null,
        intervalId: band.intervalId ?? null,
        elementId,
        instanceId: baseInstanceId,
        nativeInstanceKey: band.instanceKey ?? baseInstanceId,
        sourceStatus: band.sourceStatus ?? ev.sourceStatus ?? null,
        tags: band.tags ?? ev.tags ?? null,
        receiverKey,
        receiverName: detail?.targetName ?? receiverLabelByKey.get(receiverKey) ?? band.targetId,
        operation: op,
        stackBefore: ev.stackBefore ?? null,
        stacks: ev.stackAfter ?? null,
        timeMs: ev.timeMs,
        appliedToCalculators: Boolean(band.appliedToCalculators),
      });
    }
  }
  for (const ev of report?.effects?.loadoutLifecycle ?? []) {
    const elementId = ev.sourceIdentity?.elementConfigId ?? elementIdFromText(ev.effectId);
    const receiverKey = normalizeReceiver(ev.targetId, ev.targetKind, { effectId: ev.effectId });
    const op = mapEffectEventType(ev.type, ev.stackBefore, ev.stackAfter);
    if (!Number.isSafeInteger(elementId) || !op) continue;
    addPred({
      source: 'loadoutLifecycle',
      eventId: ev.eventId ?? null,
      effectId: ev.effectId ?? null,
      elementId,
      instanceId: ev.instanceId ?? ev.instanceKey ?? ev.effectId ?? null,
      nativeInstanceKey: ev.instanceKey ?? ev.instanceId ?? null,
      sourceStatus: ev.sourceStatus ?? null,
      tags: ev.tags ?? null,
      receiverKey,
      receiverName: receiverLabelByKey.get(receiverKey) ?? ev.targetId,
      operation: op,
      stackBefore: ev.stackBefore ?? null,
      stacks: ev.stackAfter ?? null,
      timeMs: ev.timeMs,
      appliedToCalculators: Boolean(ev.appliedToCalculators),
    });
  }
  for (const ev of report?.effects?.commonMarkContainers ?? []) {
    const elementId = ev.elementId;
    const receiverKey = normalizeReceiver(ev.targetId, ev.targetKind ?? 'enemy');
    const op = mapEffectEventType(ev.type, ev.stackBefore ?? null, ev.stackAfter);
    if (!Number.isSafeInteger(elementId) || !op) continue;
    const explicitInst = ev.instanceId ?? ev.instanceKey ?? (ev.effectId && ev.effectId !== `cn-mark-container:${elementId}` ? ev.effectId : null);
    addPred({
      source: 'commonMarkContainers',
      eventId: ev.eventId ?? null,
      effectId: ev.effectId ?? null,
      elementId,
      instanceId: explicitInst ?? null,
      nativeInstanceKey: ev.instanceKey ?? explicitInst ?? null,
      sourceStatus: ev.sourceStatus ?? null,
      tags: ev.tags ?? null,
      receiverKey,
      receiverName: receiverLabelByKey.get(receiverKey) ?? ev.targetId,
      operation: op,
      stackBefore: ev.stackBefore ?? null,
      stacks: ev.stackAfter ?? null,
      timeMs: ev.timeMs,
      appliedToCalculators: false,
    });
  }
  for (const ev of report?.effects?.targetElements ?? []) {
    if (!['target-property-apply', 'target-buff-apply', 'target-dot-apply', 'target-element-apply', 'target-element-remove', 'target-element-expiry'].includes(ev.kind)) continue;
    const op = ev.kind.endsWith('remove') ? 'remove' : ev.kind.endsWith('expiry') ? 'expiry' : 'apply';
    const elementId = ev.elementId;
    const receiverKey = normalizeReceiver(ev.targetEntityId ?? ev.targetId ?? 'target', 'enemy');
    if (!Number.isSafeInteger(elementId)) continue;
    const explicitInst = ev.instanceId ?? ev.instanceKey ?? ev.id ?? null;
    addPred({
      source: 'targetElements',
      eventId: ev.eventId ?? null,
      effectId: ev.effectId ?? null,
      elementId,
      instanceId: explicitInst,
      nativeInstanceKey: ev.instanceKey ?? ev.instanceId ?? null,
      sourceStatus: ev.sourceStatus ?? null,
      tags: ev.tags ?? null,
      receiverKey,
      receiverName: targetEnemy?.name ?? ev.targetEntityId ?? ev.targetId,
      operation: op,
      stackBefore: ev.stackBefore ?? null,
      stacks: ev.stackAfter ?? ev.count ?? null,
      timeMs: ev.timeMs,
      appliedToCalculators: true,
    });
  }

  // Canonicalize lifecycle keys across interval/alias formats so a lifecycle cannot re-pair under an alias
  const canonicalLifecycleKey = (receiverKey, elementId, rawInstanceId) => {
    if (!rawInstanceId) return null;
    const normalized = String(rawInstanceId).replace(/:phase:.*$/, '').replace(/:interval:(\d+)$/, '|interval:$1');
    return `${receiverKey}|${elementId}|${normalized}`;
  };

  // Bipartite matching on:
  // 1) Strict exact operation (NO remove<->expiry swap, NO op=2 guesswork into strict remove/expiry)
  // 2) Exact elementId, exact receiverKey, valid non-missing instanceId on both sides, 1-to-1 instance continuity
  // 3) Strict stack/layer parity (reject mismatched stack counts/transitions or missing stack counts on apply/refresh/stack)
  // Plus separate terminationAlignment for cause-unconfirmed op=2/12 resets matched 1-to-1 with pred remove/expiry.
  const usedPred = new Set();
  const matchedPairs = [];
  const terminationAlignedPairs = [];
  const updateAlignedPairs = [];
  const obsSorted = [...observedEvents].sort((a, b) => a.timeMs - b.timeMs);
  const matchedObs = new Set();
  const alignedTerminationObs = new Set();
  const alignedUpdateObs = new Set();
  const obsToPredInstance = new Map();
  const predToObsInstance = new Map();
  const instanceConflictRejections = [];
  const stackMismatchRejections = [];
  const terminationCauseRejections = [];

  const checkStackParity = (obs, pred) => {
    if (obs.operation === 'remove' || obs.operation === 'expiry' || obs.operation === 'terminate') {
      return { ok: true };
    }
    if (obs.stacks == null || pred.stacks == null) {
      return { ok: false, reason: 'missing-stack-evidence' };
    }
    if (obs.stacks !== pred.stacks) {
      return { ok: false, reason: 'stack-after-mismatch' };
    }
    if (obs.operation === 'stack') {
      if (obs.stackBefore == null || pred.stackBefore == null) {
        return { ok: false, reason: 'missing-stack-transition-evidence' };
      }
      if (obs.stackBefore !== pred.stackBefore) {
        return { ok: false, reason: 'stack-transition-mismatch' };
      }
    } else if ((obs.operation === 'refresh' || obs.operation === 'update') &&
      obs.stackBefore != null && pred.stackBefore != null && obs.stackBefore !== pred.stackBefore) {
      return { ok: false, reason: 'stack-transition-mismatch' };
    }
    return { ok: true };
  };

  const matchPass = (candidates, { terminationMode = false, updateMode = false } = {}) => {
    for (const obs of candidates) {
      const obsInstKey = canonicalLifecycleKey(obs.receiverKey, obs.elementId, obs.instanceId);
      let bestIdx = -1;
      let bestScore = Infinity;
      for (let i = 0; i < predictedEvents.length; i++) {
        if (usedPred.has(i)) continue;
        const pred = predictedEvents[i];
        if (pred.elementId !== obs.elementId || pred.receiverKey !== obs.receiverKey) continue;
        if (terminationMode) {
          if (pred.operation !== 'remove' && pred.operation !== 'expiry') continue;
        } else if (updateMode) {
          if (pred.operation !== 'refresh') continue;
        } else {
          if ((obs.operation === 'remove' && pred.operation === 'expiry') ||
              (obs.operation === 'expiry' && pred.operation === 'remove')) {
            if (Math.abs(pred.timeMs - obs.timeMs) <= 600 && terminationCauseRejections.length < 25) {
              terminationCauseRejections.push({
                reason: 'explicit-termination-category-mismatch',
                elementId: obs.elementId,
                receiverKey: obs.receiverKey,
                obsOperation: obs.operation,
                predOperation: pred.operation,
                obsTimeMs: obs.timeMs,
                predTimeMs: pred.timeMs,
              });
            }
            continue;
          }
          if (pred.operation !== obs.operation) continue;
        }
        const dist = Math.abs(pred.timeMs - obs.timeMs);
        if (dist > 600) continue;

        const predInstKey = canonicalLifecycleKey(pred.receiverKey, pred.elementId, pred.instanceId);
        if (!obsInstKey || !predInstKey) continue;
        const boundPred = obsToPredInstance.get(obsInstKey);
        const boundObs = predToObsInstance.get(predInstKey);
        if (boundPred != null && boundPred !== predInstKey) {
          if (instanceConflictRejections.length < 25) {
            instanceConflictRejections.push({
              reason: 'obs-instance-bound-elsewhere',
              elementId: obs.elementId,
              receiverKey: obs.receiverKey,
              operation: obs.operation,
              obsInstanceId: obs.instanceId,
              predInstanceId: pred.instanceId,
              boundPred,
            });
          }
          continue;
        }
        if (boundObs != null && boundObs !== obsInstKey) {
          if (instanceConflictRejections.length < 25) {
            instanceConflictRejections.push({
              reason: 'pred-instance-bound-elsewhere',
              elementId: obs.elementId,
              receiverKey: obs.receiverKey,
              operation: obs.operation,
              obsInstanceId: obs.instanceId,
              predInstanceId: pred.instanceId,
              boundObs,
            });
          }
          continue;
        }

        if (!terminationMode) {
          const stackCheck = checkStackParity(obs, pred);
          if (!stackCheck.ok) {
            if (stackMismatchRejections.length < 25) {
              stackMismatchRejections.push({
                reason: stackCheck.reason,
                elementId: obs.elementId,
                receiverKey: obs.receiverKey,
                operation: obs.operation,
                obsStackBefore: obs.stackBefore,
                obsStacks: obs.stacks,
                predStackBefore: pred.stackBefore,
                predStacks: pred.stacks,
                obsTimeMs: obs.timeMs,
                predTimeMs: pred.timeMs,
                line: obs.line,
              });
            }
            continue;
          }
        }

        const sameBoundPair = boundPred != null && boundPred === predInstKey && boundObs === obsInstKey;
        const score = dist + (sameBoundPair ? -1000 : 0);
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        usedPred.add(bestIdx);
        const pred = predictedEvents[bestIdx];
        const predInstKey = canonicalLifecycleKey(pred.receiverKey, pred.elementId, pred.instanceId);
        obsToPredInstance.set(obsInstKey, predInstKey);
        predToObsInstance.set(predInstKey, obsInstKey);
        const pair = { observed: obs, predicted: pred, timeDeltaMs: pred.timeMs - obs.timeMs };
        if (terminationMode) {
          alignedTerminationObs.add(obs);
          terminationAlignedPairs.push(pair);
        } else if (updateMode) {
          alignedUpdateObs.add(obs);
          updateAlignedPairs.push(pair);
        } else {
          matchedObs.add(obs);
          matchedPairs.push(pair);
        }
      }
    }
  };

  matchPass(obsSorted.filter(obs => obs.operation !== 'terminate' && obs.operation !== 'update'), { terminationMode: false });
  matchPass(obsSorted.filter(obs => obs.operation === 'terminate'), { terminationMode: true });
  matchPass(obsSorted.filter(obs => obs.operation === 'update'), { updateMode: true });

  const strictObservedEvents = observedEvents.filter(e => e.operation !== 'terminate' && e.operation !== 'update');
  const observedTerminationPendingEvents = observedEvents.filter(e => e.operation === 'terminate');
  const observedUpdatePendingEvents = observedEvents.filter(e => e.operation === 'update');
  const byOperation = Object.fromEntries(ops.map(op => [op, {
    observed: strictObservedEvents.filter(e => e.operation === op).length,
    predicted: predictedEvents.filter(e => e.operation === op).length,
    matched: matchedPairs.filter(p => p.observed.operation === op).length,
  }]));
  const byPredictedOperation = Object.fromEntries(ops.map(op => [op, {
    predicted: predictedEvents.filter(e => e.operation === op).length,
    matched: matchedPairs.filter(p => p.predicted.operation === op).length,
  }]));
  const terminationAlignment = {
    causeProofPolicy: 'op2-native-onreset-proves-termination-not-cause',
    observedTerminationPendingCount: observedTerminationPendingEvents.length,
    predictedTerminationCount: predictedEvents.filter(e => e.operation === 'remove' || e.operation === 'expiry').length,
    alignedCausePendingCount: terminationAlignedPairs.length,
    unalignedObservedTerminationCount: observedTerminationPendingEvents.filter(e => !alignedTerminationObs.has(e)).length,
    unalignedPredictedTerminationCount: predictedEvents.filter((e, i) =>
      (e.operation === 'remove' || e.operation === 'expiry') && !usedPred.has(i)).length,
    byPredictedTerminationOp: {
      remove: {
        predicted: predictedEvents.filter(e => e.operation === 'remove').length,
        strictMatched: matchedPairs.filter(p => p.predicted.operation === 'remove').length,
        terminationAlignedCausePending: terminationAlignedPairs.filter(p => p.predicted.operation === 'remove').length,
      },
      expiry: {
        predicted: predictedEvents.filter(e => e.operation === 'expiry').length,
        strictMatched: matchedPairs.filter(p => p.predicted.operation === 'expiry').length,
        terminationAlignedCausePending: terminationAlignedPairs.filter(p => p.predicted.operation === 'expiry').length,
      },
    },
    terminationAlignedSamples: terminationAlignedPairs.slice(0, 20),
  };
  const updateAlignment = {
    causeProofPolicy: 'op3-native-numberlayers-sync-without-lifetime-reset-evidence',
    observedUpdatePendingCount: observedUpdatePendingEvents.length,
    predictedRefreshCount: predictedEvents.filter(e => e.operation === 'refresh').length,
    alignedCausePendingCount: updateAlignedPairs.length,
    unalignedObservedUpdateCount: observedUpdatePendingEvents.filter(e => !alignedUpdateObs.has(e)).length,
    updateAlignedSamples: updateAlignedPairs.slice(0, 20),
  };
  const matchedSamplesByOperation = Object.fromEntries(
    ops.map(op => [op, matchedPairs.filter(p => p.observed.operation === op || p.predicted.operation === op).slice(0, 10)]),
  );
  const realIds = new Set(observedEvents.map(e => e.elementId));
  const predIds = new Set(predictedEvents.map(e => e.elementId));
  const preSpawn = collectPreSpawnDiagnostics({ log, round, report, targetEnemy, targetAvailableAtMs });
  return {
    policy: 'strict-element-exact-receiver-instance-lifecycle-v5',
    preSpawnBuffContacts,
    preSpawnPredictedTargetEvents: preSpawn.predicted.targetBuffAndElementEvents,
    preSpawn,
    observedCount: observedEvents.length,
    observedStrictLifecycleCount: strictObservedEvents.length,
    observedTerminationPendingCount: observedTerminationPendingEvents.length,
    observedUpdatePendingCount: observedUpdatePendingEvents.length,
    predictedCount: predictedEvents.length,
    excludedProxyPredictedCount: excludedProxyPredictedEvents.length,
    excludedProxyPredictedSamples: excludedProxyPredictedEvents.slice(0, 15),
    unresolvedObservedCount: unresolvedObservedEvents.length,
    unresolvedObservedReasonCounts,
    unresolvedPredictedCount: unresolvedPredictedEvents.length,
    duplicateProjectionCount,
    instanceConflictRejectionsCount: instanceConflictRejections.length,
    stackMismatchRejectionsCount: stackMismatchRejections.length,
    terminationCauseRejectionsCount: terminationCauseRejections.length,
    strictMatchedCount: matchedPairs.length,
    matchedCount: matchedPairs.length,
    byOperation,
    byPredictedOperation,
    terminationAlignment,
    updateAlignment,
    matchingIdSet: [...realIds].filter(id => predIds.has(id)),
    observedOnlyIdSet: [...realIds].filter(id => !predIds.has(id)),
    generatedOnlyIdSet: [...predIds].filter(id => !realIds.has(id)),
    matchedSamplesByOperation,
    matchedSamples: matchedPairs.slice(0, 20),
    unmatchedObservedSamples: obsSorted.filter(obs => !matchedObs.has(obs) && !alignedTerminationObs.has(obs) && !alignedUpdateObs.has(obs)).slice(0, 20),
    unmatchedPredictedSamples: predictedEvents.filter((_, i) => !usedPred.has(i)).slice(0, 20),
    unresolvedObservedSamples: unresolvedObservedEvents.slice(0, 15),
    unresolvedPredictedSamples: unresolvedPredictedEvents.slice(0, 15),
    instanceConflictRejectionSamples: instanceConflictRejections,
    stackMismatchRejectionSamples: stackMismatchRejections,
    terminationCauseRejectionSamples: terminationCauseRejections,
  };
}

export function compareHitLeavesBipartite({ log, round, report, targetEnemy, targetAvailableAtMs = 0, windowStartMs = 0, windowEndMs = Infinity, actionsSubset = [], byId = new Map(), resolveUnit, critRateByHero = new Map(), critRateByPet = new Map() }) {
  const stopMsByBlockId = new Map();
  for (const act of actionsSubset ?? []) {
    const b = byId?.get?.(act.id);
    if (b?.rawStopMs != null) stopMsByBlockId.set(act.id, b.rawStopMs);
  }
  const predStopMsByActionId = new Map((report?.mainSkillLifecycles ?? []).map(l => [l.actionId, l.stoppedAtMs ?? null]));
  const lockMismatchActionIds = new Set((actionsSubset ?? []).filter(a => {
    const b = byId?.get?.(a.id);
    return b?.provenance?.targetMatchStatus === 'target-mismatch' || b?.provenance?.targetMatchStatus === 'contact-target-mismatch';
  }).map(a => a.id));

  const petInstanceById = new Map((report?.nativePets?.instances ?? []).map(inst => [inst.instanceId, inst]));
  const enemyIdsInRun = buildEnemyReceiverSet(round, report, targetEnemy);
  const unitResolver = resolveUnit ?? buildUnitActorResolver(round, log);

  const missingIdentityFields = hit => {
    const missing = [];
    if (!hit.targetId) missing.push('targetId');
    if (!Number.isSafeInteger(hit.actorCharacterId)) missing.push('actorCharacterId');
    if (hit.isPet && !Number.isSafeInteger(hit.petId)) missing.push('petId');
    if (hit.skillId == null || hit.skillId === '') missing.push('skillId');
    if (hit.elementId == null || hit.elementId === '') missing.push('elementId');
    return missing;
  };

  const obsAll = (log?.events ?? []).filter(row => row.type === 'damage' && row.axisMs >= windowStartMs && row.axisMs < windowEndMs && row.hpDamage > 0)
    .map(row => {
      const attacker = unitResolver(row.attackerId);
      const critRollRaw = row.damageElement?.criticalRollRaw ?? null;
      const petCritKey = attacker.isPet && attacker.actorCharacterId != null && attacker.petId != null
        ? `pet:${attacker.actorCharacterId}:${attacker.petId}`
        : null;
      const critRateRaw = attacker.isPet
        ? ((petCritKey ? critRateByPet?.get?.(petCritKey) : undefined) ??
           (attacker.petUnitId ? critRateByPet?.get?.(attacker.petUnitId) : undefined) ??
           critRateByPet?.get?.(row.attackerId) ??
           null)
        : (attacker.actorCharacterId != null ? critRateByHero?.get?.(attacker.actorCharacterId) ?? null : null);
      const openingCritBucket = critRollRaw != null && critRateRaw != null
        ? (critRollRaw < critRateRaw ? 'crit' : 'non-crit')
        : 'unknown';
      const item = {
        sequence: row.sequence,
        line: row.sourceLine,
        timeMs: row.axisMs,
        targetId: row.targetId ?? null,
        attackerUnitId: row.attackerId,
        actorCharacterId: attacker.actorCharacterId ?? null,
        actorName: attacker.name,
        isPet: Boolean(attacker.isPet),
        petId: attacker.petId ?? null,
        skillId: row.skillId ?? null,
        elementId: row.damageElement?.configurationId ?? null,
        hpDamage: row.hpDamage,
        criticalRollRaw: critRollRaw,
        openingCritRateRaw: critRateRaw,
        openingCritBucket,
      };
      return { ...item, missingIdentity: missingIdentityFields(item) };
    });

  const snapByHit = new Map((report?.snapshots ?? []).filter(row => row.trackKey === 'enemyHpDamage').map(row => [row.hitKey, row]));
  const predAllInWindow = (report?.deltas ?? []).filter(row => row.trackKey === 'enemyHpDamage' && row.timeMs >= windowStartMs && row.timeMs < windowEndMs && row.delta > 0)
    .map(row => {
      const snap = snapByHit.get(row.hitKey);
      const petInst = row.sourceIdentity?.nativePetInstanceId
        ? petInstanceById.get(row.sourceIdentity.nativePetInstanceId)
        : null;
      const parsedPet = parsePetIdentityFromString(row.sourceIdentity?.nativePetInstanceId);
      const isPet = Boolean(row.sourceIdentity?.nativePetCastId || row.sourceIdentity?.nativePetInstanceId || petInst || parsedPet);
      const actorCharId = normalizeActorCharFromEntity(row.actorId) ??
        normalizeActorCharFromEntity(petInst?.ownerActorId) ??
        parsedPet?.ownerCharId ?? null;
      const petId = petInst?.petId ?? parsedPet?.petId ?? null;
      const rawTarget = row.targetId ?? snap?.targetId ?? null;
      let resolvedTargetId = null;
      if (rawTarget != null) {
        if (targetEnemy?.unitId && (rawTarget === targetEnemy.unitId || enemyIdsInRun.has(rawTarget) || rawTarget === report?.targetEnemyPreset?.enemyId)) {
          resolvedTargetId = targetEnemy.unitId;
        } else {
          resolvedTargetId = String(rawTarget);
        }
      } else if (targetEnemy?.unitId && report?.targetEnemyPreset?.enemyId != null &&
          (targetEnemy.enemyId == null || report.targetEnemyPreset.enemyId === targetEnemy.enemyId)) {
        resolvedTargetId = targetEnemy.unitId;
      }
      const hpApplied = snap ? (snap.before.enemyHp?.currentValue ?? 0) - (snap.after.enemyHp?.currentValue ?? 0) : row.delta;
      const rawCritical = snap?.critical ?? row.critical ?? null;
      const critBucket = rawCritical === true ? 'crit' : rawCritical === false ? 'non-crit' : 'unknown';
      const item = {
        hitKey: row.hitKey,
        actionId: row.actionId,
        timeMs: row.timeMs,
        targetId: resolvedTargetId,
        rawTargetId: rawTarget,
        actorId: row.actorId,
        actorCharacterId: actorCharId,
        isPet,
        petId,
        skillId: row.skillId ?? snap?.skillId ?? null,
        elementId: row.elementId ?? snap?.elementId ?? null,
        hpDamage: hpApplied,
        critical: rawCritical,
        critBucket,
        breakdown: snap?.calculationBreakdown ?? null,
      };
      return { ...item, missingIdentity: missingIdentityFields(item) };
    });

  // Detect any dynamic crit-rate buffs active in window for honest classification disclosure
  const dynamicCritBuffsObservedInWindow = [];
  for (const m of report?.effects?.petModifiers ?? []) {
    if (m.timeMs >= windowStartMs && m.timeMs < windowEndMs && (m.modifiers ?? []).some(mod => mod.attributeId === 7 && mod.valueRaw !== 0)) {
      dynamicCritBuffsObservedInWindow.push({ source: 'petModifiers', timeMs: m.timeMs, effectName: m.effectName });
    }
  }
  for (const ev of report?.effects?.loadoutLifecycle ?? []) {
    if (ev.timeMs >= windowStartMs && ev.timeMs < windowEndMs && ['EFFECT_APPLIED', 'EFFECT_REFRESHED'].includes(ev.type) &&
        (ev.modifiers ?? []).some(mod => mod.attributeId === 7 && mod.valueRaw !== 0)) {
      dynamicCritBuffsObservedInWindow.push({ source: 'loadoutLifecycle', timeMs: ev.timeMs, effectName: ev.effectName });
    }
  }

  const obsSelectedTarget = targetEnemy?.unitId ? obsAll.filter(o => o.targetId === targetEnemy.unitId) : [];
  const predSelectedTarget = targetEnemy?.unitId ? predAllInWindow.filter(p => p.targetId === targetEnemy.unitId) : [];

  const incompleteObserved = obsAll.filter(o => o.missingIdentity.length > 0 && o.timeMs >= targetAvailableAtMs);
  const incompletePredicted = predAllInWindow.filter(p => p.missingIdentity.length > 0 && p.timeMs >= targetAvailableAtMs);

  // Bipartite 1-to-1 STRICT leaf matching:
  // Requires complete verified identity (targetId, actorCharacterId, petId when pet, skillId, elementId),
  // ZERO tolerance for conflicting skillId / elementId / actor / petId / targetId.
  const candidates = [];
  const sourceConflictSamples = [];
  for (let pi = 0; pi < predSelectedTarget.length; pi++) {
    const p = predSelectedTarget[pi];
    if (p.missingIdentity.length > 0 || p.timeMs < targetAvailableAtMs) continue;
    for (let oi = 0; oi < obsSelectedTarget.length; oi++) {
      const o = obsSelectedTarget[oi];
      if (o.missingIdentity.length > 0 || o.timeMs < targetAvailableAtMs) continue;
      if (p.targetId !== o.targetId) continue;
      if (p.isPet !== o.isPet) continue;
      if (p.isPet && p.petId !== o.petId) continue;
      if (p.actorCharacterId !== o.actorCharacterId) continue;
      const dt = Math.abs(p.timeMs - o.timeMs);
      if (dt > 600) continue;
      if (p.skillId !== o.skillId) {
        if (p.elementId === o.elementId && sourceConflictSamples.length < 25) {
          sourceConflictSamples.push({
            reason: 'skill-id-conflict-with-same-element',
            timeMsObs: o.timeMs,
            timeMsPred: p.timeMs,
            actorCharacterId: p.actorCharacterId,
            elementId: p.elementId,
            observedSkillId: o.skillId,
            predictedSkillId: p.skillId,
          });
        }
        continue;
      }
      if (p.elementId !== o.elementId) {
        if (sourceConflictSamples.length < 25) {
          sourceConflictSamples.push({
            reason: 'element-id-conflict-with-same-skill',
            timeMsObs: o.timeMs,
            timeMsPred: p.timeMs,
            actorCharacterId: p.actorCharacterId,
            skillId: p.skillId,
            observedElementId: o.elementId,
            predictedElementId: p.elementId,
          });
        }
        continue;
      }
      const critPriority = (o.openingCritBucket !== 'unknown' && p.critBucket !== 'unknown')
        ? (o.openingCritBucket === p.critBucket ? 0 : 200)
        : 500;
      const cost = dt + critPriority;
      candidates.push({ pi, oi, cost, timeDeltaMs: p.timeMs - o.timeMs });
    }
  }
  candidates.sort((a, b) => a.cost - b.cost);
  const usedPred = new Set();
  const usedObs = new Set();
  const matchedLeaves = [];
  for (const c of candidates) {
    if (usedPred.has(c.pi) || usedObs.has(c.oi)) continue;
    usedPred.add(c.pi);
    usedObs.add(c.oi);
    const pred = predSelectedTarget[c.pi];
    const obs = obsSelectedTarget[c.oi];
    const bd = pred.breakdown;
    let bucket = 'unknown-crit';
    let classificationBasis = 'crit-evidence-missing';
    if (pred.critBucket !== 'unknown' && obs.openingCritBucket !== 'unknown') {
      classificationBasis = 'opening-panel-crit-rate-reference';
      if (pred.critBucket === 'non-crit' && obs.openingCritBucket === 'non-crit') {
        bucket = 'non-crit';
      } else if (pred.critBucket === 'crit' && obs.openingCritBucket === 'crit') {
        bucket = 'crit';
      } else {
        bucket = 'crit-mismatch';
      }
    }
    matchedLeaves.push({
      targetId: targetEnemy.unitId,
      actorCharacterId: pred.actorCharacterId,
      isPet: pred.isPet,
      ...(pred.isPet ? { petId: pred.petId } : {}),
      skillId: pred.skillId,
      elementId: pred.elementId,
      timeDeltaMs: c.timeDeltaMs,
      bucket,
      classificationBasis,
      predictedCrit: pred.critical,
      predictedCritBucket: pred.critBucket,
      observedOpeningCritBucket: obs.openingCritBucket,
      observed: { line: obs.line, timeMs: obs.timeMs, hpDamage: obs.hpDamage, criticalRollRaw: obs.criticalRollRaw },
      predicted: { hitKey: pred.hitKey, timeMs: pred.timeMs, hpDamage: pred.hpDamage, critical: pred.critical },
      hpDamageDiff: pred.hpDamage - obs.hpDamage,
      ratio: obs.hpDamage > 0 ? Number((pred.hpDamage / obs.hpDamage).toFixed(4)) : null,
      factors: bd ? {
        baseFormula: bd.nativeBaseFormula?.value ?? null,
        baseMinimum: bd.baseMinimum,
        unifiedDefense: bd.unifiedDefense,
        element: bd.element,
        general: bd.general,
        mastery: bd.mastery,
        ordinaryCritical: bd.ordinaryCritical,
        break: bd.break,
        restraint: bd.restraint,
        tags: bd.propertyTags?.tags ?? null,
      } : null,
    });
  }

  const bucketSummary = (bucket, extra = {}) => {
    const rows = matchedLeaves.filter(m => m.bucket === bucket);
    const observedHp = rows.reduce((s, r) => s + r.observed.hpDamage, 0);
    const predictedHp = rows.reduce((s, r) => s + r.predicted.hpDamage, 0);
    return {
      matchedCount: rows.length,
      observedHpDamage: observedHp,
      predictedHpDamage: predictedHp,
      hpDamageDiff: predictedHp - observedHp,
      predictedToObservedRatio: observedHp > 0 ? Number((predictedHp / observedHp).toFixed(4)) : null,
      ...extra,
    };
  };

  // Attribute unmatched observed hits across the whole window (all room enemies + selected enemy)
  const selectedObsIdx = new Map(obsSelectedTarget.map((o, idx) => [o.sequence, idx]));
  const unmatchedObservedAttributions = {};
  const unmatchedObservedSamples = [];
  for (const obs of obsAll) {
    const selIdx = selectedObsIdx.get(obs.sequence);
    if (selIdx != null && usedObs.has(selIdx)) continue;
    let reason = 'unmatched-in-window-same-target';
    if (obs.missingIdentity.length > 0) reason = 'incomplete-identity-pending';
    else if (obs.targetId !== targetEnemy?.unitId) reason = 'other-target-instance';
    else if (obs.timeMs < targetAvailableAtMs) reason = 'before-target-spawn';
    else if (obs.isPet) reason = 'pet-ai-extra';
    unmatchedObservedAttributions[reason] = (unmatchedObservedAttributions[reason] ?? 0) + 1;
    if (unmatchedObservedSamples.length < 25) unmatchedObservedSamples.push({ reason, ...obs });
  }

  const selectedPredIdx = new Map(predSelectedTarget.map((p, idx) => [p.hitKey, idx]));
  const unmatchedPredictedAttributions = {};
  const unmatchedPredictedSamples = [];
  for (const p of predAllInWindow) {
    const selIdx = selectedPredIdx.get(p.hitKey);
    if (selIdx != null && usedPred.has(selIdx)) continue;
    const stopMs = predStopMsByActionId.get(p.actionId) ?? stopMsByBlockId.get(p.actionId) ?? null;
    let reason = 'unmatched-predicted-in-window';
    if (p.missingIdentity.length > 0) reason = 'incomplete-identity-pending';
    else if (p.targetId !== targetEnemy?.unitId) reason = 'other-target-instance';
    else if (p.timeMs < targetAvailableAtMs) reason = 'before-target-spawn';
    else if (lockMismatchActionIds.has(p.actionId)) reason = 'target-mismatch';
    else if (p.isPet) reason = 'pet-ai-extra';
    else if (stopMs != null && p.timeMs > stopMs) reason = 'post-stop-tail';
    unmatchedPredictedAttributions[reason] = (unmatchedPredictedAttributions[reason] ?? 0) + 1;
    if (unmatchedPredictedSamples.length < 25) unmatchedPredictedSamples.push({ reason, hitKey: p.hitKey, timeMs: p.timeMs, actorId: p.actorId, targetId: p.targetId, skillId: p.skillId, elementId: p.elementId, hpDamage: p.hpDamage, missingIdentity: p.missingIdentity });
  }

  const preSpawn = collectPreSpawnDiagnostics({ log, round, report, targetEnemy, targetAvailableAtMs });
  return {
    policy: 'strict-bipartite-target-actor-pet-skill-element-crit-v2',
    selectedTargetId: targetEnemy?.unitId ?? null,
    targetAvailableAtMs,
    preSpawnObservedCount: preSpawn.observed.damageHits,
    preSpawnPredictedHitCount: preSpawn.predicted.enemyHpDamageHits,
    preSpawn,
    selectedTargetObservedCount: obsSelectedTarget.length,
    allTargetsObservedCount: obsAll.length,
    predictedCount: predAllInWindow.length,
    strictMatchedCount: matchedLeaves.length,
    matchedCount: matchedLeaves.filter(m => m.bucket === 'non-crit' || m.bucket === 'crit').length,
    incompleteObservedCount: incompleteObserved.length,
    incompletePredictedCount: incompletePredicted.length,
    sourceConflictCount: sourceConflictSamples.length,
    nonCritBucket: bucketSummary('non-crit', {
      classificationBasis: 'opening-panel-crit-rate-reference',
      dynamicCritBuffCountInWindow: dynamicCritBuffsObservedInWindow.length,
      dynamicCritNote: dynamicCritBuffsObservedInWindow.length > 0
        ? '窗口内存在动态暴击率加成，开局面板暴击阈值仅供参考，存在未核验动态暴击可能'
        : '按开局面板暴击率参考分类，严禁将实录暴击注入自由推演',
    }),
    critBucket: bucketSummary('crit', { classificationBasis: 'opening-panel-crit-rate-reference' }),
    critMismatchBucket: bucketSummary('crit-mismatch', { classificationBasis: 'opening-panel-crit-rate-reference' }),
    unknownCritBucket: bucketSummary('unknown-crit', { classificationBasis: 'crit-evidence-missing' }),
    pendingOrIncompleteLeaves: {
      observedCount: incompleteObserved.length,
      predictedCount: incompletePredicted.length,
      observedSamples: incompleteObserved.slice(0, 15),
      predictedSamples: incompletePredicted.slice(0, 15),
    },
    sourceConflictSamples,
    unmatchedObservedAttributions,
    unmatchedPredictedAttributions,
    matchedLeafSamples: matchedLeaves.slice(0, 30),
    unmatchedObservedSamples,
    unmatchedPredictedSamples,
  };
}

export function buildAuditedPetDeployments({
  round,
  log,
  records,
  actions,
  catalog,
  petSources,
  preparedAbyssOpts,
  profileBefore,
  createCnPlanningActionDraft,
  getCnPetCommandAction,
  inspectCnOpeningAttributeModules,
  critRateByPet = null,
  strictPetOpeningModules = false,
}) {
  const inferredCommands = [];
  const petDeployments = [];
  const incompleteCompanions = [];
  for (const [petIndex, pet] of (round?.companions ?? []).entries()) {
    const own = (round?.combatants ?? []).find(actor =>
      (pet.ownerUnitId ? actor.unitId === pet.ownerUnitId : pet.slot != null && actor.slot === pet.slot));
    assert.ok(own && pet.petSnapshot?.lv);
    const source = petSources.get(pet.configurationId);
    const petCasts = records.filter(block => block.type === 'kiboEvent' && block.actorId === `actor-${own.configurationId}`);
    const opens = petCasts.filter(block => block.skillId === source.slots[205].skillId);
    const command = getCnPetCommandAction(own.configurationId, catalog.sourceSnapshotId);
    for (const [index, start] of opens.entries()) {
      const closes = opens[index + 1]?.startMs ?? Infinity;
      const signature = petCasts.find(block => block.skillId === source.slots[206].skillId &&
        block.startMs >= start.startMs && block.startMs < closes && block.startMs - start.startMs < 1500);
      if (!command || !signature || actions.some(action => action.actorCharacterId === own.configurationId &&
        action.skillId === command.skillId && Math.abs(action.startMs - start.startMs) < 1500)) continue;
      const id = `inferred-command-${start.eventSequence}`;
      actions.push(createCnPlanningActionDraft({ id, catalog, characterId: own.configurationId, skillId: command.skillId, startMs: start.startMs }));
      records.push({ ...start, id });
      inferredCommands.push({ id, blinkLine: log.events[start.eventSequence - 1]?.sourceLine,
        signatureLine: log.events[signature.eventSequence - 1]?.sourceLine, petId: pet.configurationId });
    }
    const panelStatus = inspectCnOpeningAttributeModules(pet.sourceAttributes, 'pet');
    const preparedCompanion = preparedAbyssOpts?.recoveredAbyssCasts?.companions?.[petIndex] ?? null;
    const panelMatches = Boolean(
      preparedCompanion?.panel?.attributes?.length &&
      preparedCompanion.ownerCharacterId === own.configurationId &&
      preparedCompanion.petId === pet.configurationId,
    );
    if (!panelStatus.complete || !panelMatches) {
      const detail = !panelStatus.complete
        ? (!panelStatus.presentTypes.length
          ? '缺少奇波开局属性面板模块'
          : panelStatus.duplicateTypes.length
            ? `奇波开局属性面板存在重复模块 ${panelStatus.duplicateTypes.join('/')}`
            : panelStatus.missingTypes.length
              ? `奇波开局属性面板模块不完整（缺少模块 ${panelStatus.missingTypes.join('/')}）`
              : `奇波开局属性面板缺少关键基础属性（${panelStatus.missingBasicAttrIds.join('/')}）`)
        : 'prepareCnRecoveredAbyssOptions 未能证实完整 3 模块奇波开局面板';
      if (strictPetOpeningModules) {
        throw new Error(`奇波 ${pet.configurationId} ${detail}，拒绝回退为空模块配置`);
      }
      incompleteCompanions.push({
        unitId: pet.unitId,
        petId: pet.configurationId,
        ownerActorId: `actor-${own.configurationId}`,
        name: pet.name ?? null,
        status: 'pending-incomplete-opening-modules',
        reason: detail,
        presentTypes: panelStatus.presentTypes,
        missingTypes: panelStatus.missingTypes,
        duplicateTypes: panelStatus.duplicateTypes,
        missingBasicAttrIds: panelStatus.missingBasicAttrIds,
        preparedCompanionPresent: Boolean(preparedCompanion),
      });
      continue;
    }
    const energy = openingResource(log, pet.unitId, profileBefore);
    const panelIds = new Set(source.attributeSource.battleInfo.map(row => row.attrVal));
    const panel = preparedCompanion.panel;
    const signature = pet.petSnapshot.inherent_skills.find(row =>
      row.skill_slot === 206 && row.skill_id === source.slots[206].skillId);
    const petCritRate = panel.attributes.find(row => row.id === 7)?.effectiveValue ?? null;
    if (critRateByPet && petCritRate != null && Number.isFinite(petCritRate)) {
      critRateByPet.set(`pet:${own.configurationId}:${pet.configurationId}`, petCritRate);
      critRateByPet.set(pet.unitId, petCritRate);
    }
    const capturedModuleSkills = (preparedCompanion.capturedModuleSkills ?? [])
      .map(({ moduleType, subModuleId, skillId, skillLv }) => ({ moduleType, subModuleId, skillId, skillLv }));
    petDeployments.push({
      ownerActorId: `actor-${own.configurationId}`,
      petId: pet.configurationId,
      petLevel: pet.petSnapshot.lv,
      initialSp: energy?.spAfter ?? 0,
      signatureLevel: signature?.skill_lv,
      capturedModuleSkills,
      combatAttributes: Object.fromEntries(panel.attributes.filter(row => panelIds.has(row.id) && row.id !== 8)
        .map(row => [row.id, row.effectiveValue])),
    });
  }
  return {
    inferredCommands,
    petDeployments,
    incompleteCompanions,
    petOpeningPanelAudit: {
      status: incompleteCompanions.length ? 'partial-pending-incomplete-pet-modules' : 'complete-verified-3-modules',
      verifiedCount: petDeployments.length,
      incompleteCount: incompleteCompanions.length,
      incompleteCompanions,
    },
  };
}

export async function main(argv = process.argv.slice(2)) {
  const {
    output, fullOnly, fitWindows, fitLimitMs, traceTiming, diagnoseSegments, maxSegments,
    limit, throughMs, isolatedFreezeId, priorReceipt, files,
  } = parseCliArgs(argv);
  if (!output || !files.length) throw new Error('请传入输出路径和待核对的分路战报');
  const vite = await createServer({
    mode: 'cn-boss-public-beta', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  });
  try {
  const load = file => vite.ssrLoadModule('/src/' + file);
  const [
    { CN_CURRENT_PLANNING_CATALOG: catalog },
    { createCnRecoveredAbyssRounds, extractCnCapturedModuleSkills, inspectCnOpeningAttributeModules },
    { prepareCnRecoveredAbyssOptions },
    { createCnRecoveredBattleAxis, loadCnRecoveredChargingPrograms, alignCnRecoveredCalculationActions },
    { createCurrentCnPlanning, createCnPlanningActionDraft },
    { getCnPetCommandAction },
    { CN_PLANNING_REFERENCE_BASELINE: base },
    { createCnPlanningWorkerRuntime },
    { compileCnProtocolAttributes },
    { compileCnCultivationAttributes },
    { loadCnPlanningSourceLoadout },
    { getCnObservedElement },
    { default: cultivation },
  ] = await Promise.all([
    load('data/cnCurrentPlanningCatalog.js'), load('domain/cnRecoveredAbyssRounds.js'), load('domain/cnRecoveredAbyssCalculation.js'), load('domain/cnRecoveredBattleAxis.js'),
    load('domain/cnPlanningDraft.js'), load('domain/cnPetPlanning.js'), load('domain/cnPlanningCalculation.js'),
    load('features/workbench/cnPlanningWorkerRuntime.js'), load('simulation/mechanics/cnProtocolAttributes.js'),
    load('simulation/mechanics/cnCultivationAttributes.js'),
    load('data/cnPlanningSourceData.js'), load('domain/cnObservedBattleProperties.js'), load('data/cn3217420CultivationCatalog.json'),
  ]);
  const { tables: { skill_entry: skillEntries } } = await loadCnPlanningSourceLoadout(catalog.sourceSnapshotId);
  const planning = createCurrentCnPlanning();
  const sources = new Map();
  const controlledOwners = new Set();
  const runtime = createCnPlanningWorkerRuntime(isolatedFreezeId ? {
    // Diagnostic only. Isolate one source-side hit stop; the same input axis,
    // contacts, target freeze and numeric effects still execute in the Worker.
    loadCharacterSource: async (id, sourceSnapshotId) => {
      if (!sources.has(id)) {
        const { loadCnCharacterRuntimeSource } = await load('data/cnCharacterRuntimeSource.js');
        const original = await loadCnCharacterRuntimeSource(id, sourceSnapshotId);
        const matches = original.objects.filter(object => object.source.type === 'ConfigTFreezeFrameElementParams' &&
          object.data.fields.elementConfigId === isolatedFreezeId && object.data.fields.freezeSource === true);
        assert.ok(matches.length <= 1);
        const source = matches.length ? structuredClone(original) : original;
        if (matches.length) {
          source.objects[original.objects.indexOf(matches[0])].data.fields.freezeSource = false;
          controlledOwners.add(id);
        }
        sources.set(id, source);
      }
      return sources.get(id);
    },
  } : undefined);
  const results = [];
  for (const filename of files) {
    const bytes = readFileSync(filename);
    const payload = JSON.parse(bytes);
    const [round] = createCnRecoveredAbyssRounds(payload, catalog);
    assert.ok(round, '无法唯一匹配深渊房间');
    const { log } = round, target = round.enemies[0];
    const chargingPrograms = await loadCnRecoveredChargingPrograms(log, catalog);
    const axis = createCnRecoveredBattleAxis(log, catalog, 'action-only', chargingPrograms);
    const records = [...axis.replay.blocks], actions = [...axis.actions];
    const preparedAbyssOpts = prepareCnRecoveredAbyssOptions({ round, catalog, cultivation, skillEntries });
    const petSources = new Map(round.companions.map(pet => [pet.configurationId, JSON.parse(readFileSync(
      new URL(`../../../src/data/generated/cn-pet-sources/${catalog.sourceSnapshotId}/pet-source-${pet.configurationId}.json`, import.meta.url),
    ))]));
    const resolveUnit = buildUnitActorResolver(round, log);
    const critRateByHero = new Map();
    const critRateByPet = new Map();
    const defaultTargetAvailableAtMs = Number.isFinite(target.targetAvailableAtMs) ? target.targetAvailableAtMs
      : Number.isFinite(target.appearanceMs) ? Math.max(0, target.appearanceMs) : 0;
    const targetAvailableAtMsStatus = Number.isFinite(target.targetAvailableAtMs) || Number.isFinite(target.appearanceMs)
      ? 'observed-from-appear-event' : 'pending-missing-appear-event';
    const profileBefore = Math.min(...actions.map(action => action.startMs));
    const equipment = {}, baselineReference = {}, inputFacts = {};
    const knownEntries = new Set(skillEntries.map(row => `${row.skillEntryId}:${row.skillLv}`));
    for (const hero of round.combatants) {
      const id = hero.configurationId;
      const original = payload.configurationSnapshot.participants.find(row => row.unitId === hero.unitId && row.configurationId === id);
      const profile = original?.capturedRawHeroConfiguration;
      assert.ok(profile && hero.characterSnapshot.level === profile.hero_lv && hero.grade === profile.hero_grade);
      const soul = original.soulEssence;
      const energy = openingResource(log, hero.unitId, profileBefore);
      const openingSp = energy?.spAfter ?? 0;
      const slots = catalog.characters.find(row => row.characterId === id).skillLevelSlots;
      const recordedLevels = Object.fromEntries(hero.sourceSkills.map(row => [row.skill_id, row.skill_lv]));
      const nativeEquipment = original.ornaments.filter(Boolean).map(row =>
        ({ id: row.id, level: row.lv, quality: row.quality, grade: row.grade }));
      const rank = profile.hero_rank, runeIds = (profile.rune_ids ?? []).filter(Boolean);
      const cap = cultivation.tables.talent_rank.find(row => row.heroId === id && row.rank === rank);
      assert.ok(cap);
      const { skillLevelBonuses } = compileCnCultivationAttributes({ catalog: cultivation, actor: {
        characterId: id, level: hero.characterSnapshot.level, cultivation: { rank, grade: 0, breakLevel: 0, runeIds },
      } });
      const skillBaseLevels = Object.fromEntries(slots.map(slot => {
        const level = profile.system_skill_levels[slot.systemIndex];
        assert.equal(recordedLevels[slot.skillId], level, '锁定技能等级与开场拥有等级不一致');
        const baseLevel = level - (skillLevelBonuses[slot.systemIndex] ?? 0);
        assert.ok(baseLevel >= 1, '技能基础等级不能低于 1');
        return [slot.skillId, baseLevel];
      }));
      const staticSoul = soul ? { soulessenceId: soul.id, soulessenceLevel: soul.lv,
        soulessenceGrade: soul.advance - 1, soulessenceRank: soul.rank } : {};
      const openingPanel = preparedAbyssOpts.baselinesByCharacter?.[id]?.capturedOpeningPanel ?? null;
      equipment[id] = { ...base, nativePanel: 1, nativeLoadout: 1, nativeEquipment, ...staticSoul,
        characterLevel: hero.characterSnapshot.level, talentRank: rank, talentRunes: runeIds,
        grade: hero.grade, skillBaseLevels,
        initialEnergy: openingSp, firstPassiveStartup: 1, ordinaryCritical: 0,
        ...(openingPanel ? { capturedOpeningPanel: openingPanel } : {}) };
      const protocol = { kind: 'cn-fight-attribute-modules', source: { sourceSnapshotId: catalog.sourceSnapshotId },
        modules: hero.sourceAttributes.map(module => ({ moduleType: module.module_type,
          subModules: (module.sub_modules ?? []).map(sub => ({ id: sub.sub_module_id,
            attributes: (sub.attrs?.attrs ?? []).map(row => ({ attrId: row.attr_id, attrVal: row.attr_val })),
            skills: (sub.skills?.skills ?? []).filter(row => knownEntries.has(`${row.skill_id}:${row.skill_lv}`))
              .map(row => ({ skillId: row.skill_id, skillLv: row.skill_lv })),
          })),
        })),
      };
      const panel = compileCnProtocolAttributes({ binding: protocol, battleInfo: cultivation.tables.battle_info, skillEntries });
      const val = id => panel.attributes.find(row => row.id === id)?.effectiveValue;
      critRateByHero.set(id, val(7) ?? null);
      baselineReference[id] = { ...base, referenceCharacterLevel: hero.characterSnapshot.level,
        attack: val(1), actorDefense: val(3), actorMaxHp: val(5), mastery: val(229), initialEnergy: openingSp, firstPassiveStartup: 1,
        skillBaseLevels: Object.fromEntries(slots.map(slot => [slot.skillId, recordedLevels[slot.skillId]])),
        ...(preparedAbyssOpts.baselinesByCharacter?.[id]?.capturedOpeningPanel
          ? { capturedOpeningPanel: preparedAbyssOpts.baselinesByCharacter[id].capturedOpeningPanel } : {}),
      };
      inputFacts[id] = { name: hero.name, recordedLevels, openingEnergySource: energy?.sourceLine ?? null,
        capturedBaseAttributes: { attack: val(1), defense: val(3), maxHp: val(5), mastery: val(229), breakValue: val(230) },
        loadout: equipment[id] };
      inputFacts[id].configuredTalentLevelCap = cap.rankLevelLimit;
    }
    const {
      inferredCommands,
      petDeployments,
      petOpeningPanelAudit,
    } = buildAuditedPetDeployments({
      round,
      log,
      records,
      actions,
      catalog,
      petSources,
      preparedAbyssOpts,
      profileBefore,
      createCnPlanningActionDraft,
      getCnPetCommandAction,
      inspectCnOpeningAttributeModules,
      critRateByPet,
    });
    const schedule = alignCnRecoveredCalculationActions(actions, { ...axis.replay, blocks: records });
    const byId = new Map(records.map(row => [row.id, row]));
    const inputs = schedule.map(({ recoveredInputTiming, ...action }) => action);
    const timingById = new Map(schedule.map(row => [row.id, row.recoveredInputTiming]));
    const factual = {
      filename: basename(filename), sha256: createHash('sha256').update(bytes).digest('hex'), roomId: round.room.roomId,
      target: { unitId: target.unitId, name: target.name, hp: target.maxHp, ...targetPreset(round, target) }, durationMs: axis.durationMs,
      roomTargets: round.enemies.length, targetAppearanceMs: target.appearanceMs,
      targetAvailableAtMs: defaultTargetAvailableAtMs, targetAvailableAtMsStatus,
      targetLockSummary: axis.replay.targetLockSummary ?? null,
      pauseWindows: log.pauseWindows,
      environment: round.room.environment, firstInputMs: profileBefore, inferredCommands, petDeployments, petOpeningPanelAudit, inputFacts,
      chargingReleases: records.filter(row => row.chargeReleaseOf).map(row=>({
        parent:row.chargeReleaseOf,skillId:row.skillId,timeMs:row.startMs,rawStartMs:row.rawStartMs,snappedStartMs:row.snappedStartMs,
        line:log.events[row.eventSequence-1]?.sourceLine,chargePhase:row.chargePhase??null,
      })),
      unsupportedCasts: records.filter(row => row.type === 'skill' && !row.editable && !row.chargeReleaseOf && row.actionKind !== 'star-carry')
        .map(row => ({ id: row.skillId, actionKind: row.actionKind, provenanceKind: row.provenance?.kind ?? null,
          line: log.events[row.eventSequence - 1]?.sourceLine, timeMs: row.startMs, actor: row.actorId })),
      pendingObservations: axis.replay.pendingObservations ?? [],
      actions: inputs.map(action => {
        const block = byId.get(action.id);
        const recoveredTiming = timingById.get(action.id);
        return {
          id: action.id, actor: action.actorCharacterId, type: action.type, skill: action.skillId,
          target: action.targetCharacterId, originalSkill: block?.skillId,
          startMs: action.startMs, originalStartMs: recoveredTiming?.originalStartMs ?? action.startMs,
          snappedStartMs: recoveredTiming?.snappedMs ?? action.startMs,
          ...(action.chargeDurationMs == null ? {} : { chargeDurationMs: action.chargeDurationMs }),
          line: recoveredTiming?.sourceSequence ? log.events[recoveredTiming.sourceSequence - 1]?.sourceLine : null,
          provenance: block?.provenance ?? null,
          ...(block?.chargePhase ? { chargePhase: block.chargePhase } : {}),
          ...(block?.switchPhase ? { switchPhase: block.switchPhase } : {}),
          ...(block?.observationEvidence ? { observationEvidence: block.observationEvidence } : {}),
        };
      }),
      outcomes: [],
    };
    const replay = (input, build, observationMs, initialActorId = `actor-${axis.initialCharacterId}`, { targetEnemy = target, targetAvailableAtMs } = {}) => {
      const initialChar = Number(initialActorId.replace('actor-', ''));
      const baseline = { ...(build[initialChar] ?? build[axis.initialCharacterId]), targetEnemyPreset: targetPreset(round, targetEnemy) };
      const resolvedTargetAvailableAtMs = targetAvailableAtMs ?? (Number.isFinite(targetEnemy.targetAvailableAtMs)
        ? targetEnemy.targetAvailableAtMs : Number.isFinite(targetEnemy.appearanceMs) ? Math.max(0, targetEnemy.appearanceMs) : 0);
      // This is the normal Workbench request, without any recovered combat state.
      return runtime({ kind: 'cn-planning', resultMode: 'full', bossScope: true, options: {
        planning, actions: input, baseline, baselinesByCharacter: build,
        ...(petDeployments.length ? { petDeployments } : {}),
        observationMs,
        targetAvailableAtMs: resolvedTargetAvailableAtMs,
        initialActorId, teamSlots: axis.heroIds.map((characterId, i) => ({ characterId, slotId: `slot-${i+1}` })),
      } });
    };
    const sample = (label, response, count, windowEndMs, { windowStartMs = 0, subset = requested.slice(0, count), priorOutcome = null, failedIndex = null, pushOutcome = true, targetEnemy = target, targetAvailableAtMs, historyMode = 'full-history-from-0ms', coverage = null } = {}) => {
      const resolvedTargetAvailableAtMs = targetAvailableAtMs ?? (Number.isFinite(targetEnemy.targetAvailableAtMs)
        ? targetEnemy.targetAvailableAtMs : Number.isFinite(targetEnemy.appearanceMs) ? Math.max(0, targetEnemy.appearanceMs) : 0);
      const locatedFailure = !response.ok
        ? (failedIndex != null
          ? {
            index: failedIndex,
            action: subset[failedIndex] ?? null,
            locationStatus: 'verified-bisection-failure-index',
            matchedTimestampMs: subset[failedIndex]?.startMs ?? null,
            candidateIndices: [failedIndex],
          }
          : locateRejectedActionInSubset({ error: response.error, subset, byId }))
        : null;
      const effectiveCoverage = coverage ?? (response.ok
        ? evaluateWindowCoverage({
          requestedStartMs: windowStartMs,
          requestedEndMs: windowEndMs,
          executedStartMs: windowStartMs,
          executedEndMs: windowEndMs,
          totalRequestedInputs: subset.length,
          passingInputs: subset.length,
        })
        : evaluateUnverifiedFailureCoverage({
          requestedStartMs: windowStartMs,
          requestedEndMs: windowEndMs,
          totalRequestedInputs: subset.length,
          failedActionLocation: locatedFailure,
        }));
      const compWin = effectiveCoverage.comparableWindow;
      const compStartMs = compWin ? compWin.startMs : (effectiveCoverage.executedWindow?.endMs ?? null);
      const compEndMs = compWin ? compWin.endMs : (effectiveCoverage.executedWindow?.endMs ?? null);
      const value = { label, count, windowStartMs: compWin ? compStartMs : null, windowEndMs: compWin ? compEndMs : null,
        requestedWindow: effectiveCoverage.requestedWindow,
        coverage: effectiveCoverage,
        historyMode,
        target: { unitId: targetEnemy.unitId, enemyId: targetEnemy.enemyId, name: targetEnemy.name, targetAvailableAtMs: resolvedTargetAvailableAtMs },
        ...(!response.ok ? { error: response.error } : {} ) };
      if (compWin == null || compWin.startMs !== effectiveCoverage.requestedWindow.startMs || compWin.endMs !== effectiveCoverage.requestedWindow.endMs) {
        value.requestedWindowObservedOnly = damageSummary(log.events, targetEnemy, effectiveCoverage.requestedWindow.endMs, effectiveCoverage.requestedWindow.startMs);
      }
      const subsetObservations = subset.map(act => {
        const b = byId.get(act.id);
        return {
          id: act.id, type: act.type, actor: act.actorCharacterId, skill: act.skillId,
          rawStartMs: b?.rawStartMs ?? act.startMs, snappedStartMs: b?.snappedStartMs ?? act.startMs, startMs: act.startMs,
          provenance: b?.provenance ?? null,
          chargePhase: b?.chargePhase ?? null,
          switchPhase: b?.switchPhase ?? null,
          observationEvidence: b?.observationEvidence ?? null,
        };
      });
      const subsetLockMismatchIds = subsetObservations.filter(row =>
        row.provenance?.lockTargetId && row.provenance.lockTargetId !== targetEnemy.unitId).map(row => row.id);
      if (subsetLockMismatchIds.length) {
        value.targetLockSummary = { mismatchCount: subsetLockMismatchIds.length, mismatchBlockIds: subsetLockMismatchIds };
      }
      value.pressReleasePhases = subsetObservations.filter(row => row.chargePhase || row.switchPhase)
        .map(({ id, rawStartMs, snappedStartMs, startMs, chargePhase, switchPhase }) => ({ id, rawStartMs, snappedStartMs, startMs, chargePhase, switchPhase }));
      value.contactObservations = subsetObservations.filter(row => row.observationEvidence)
        .map(({ id, skill, rawStartMs, snappedStartMs, observationEvidence }) => ({ id, skill, rawStartMs, snappedStartMs, observationEvidence }));
      if (!response.ok) {
        const failAct = locatedFailure?.action ?? null;
        value.rejection = {
          ...classifyAxisRejection({
            error: response.error,
            rejectedAction: failAct ? { ...failAct, recoveredInputTiming: timingById.get(failAct.id) } : null,
            rejectedBlock: failAct ? byId.get(failAct.id) : null,
            priorOutcome,
            targetEnemy,
            targetAvailableAtMs: resolvedTargetAvailableAtMs,
          }),
          rejectedActionStatus: locatedFailure?.locationStatus ?? 'unknown-unbisected-failure',
          rejectedActionIndex: locatedFailure?.index ?? null,
        };
      }
      if (response.ok) {
        const report = response.report;
        assert.ok(!report.recordedDamageAudit && !report.recoveredAbyssCalculation);
        const hits = compWin
          ? report.deltas.filter(row => row.trackKey === 'enemyHpDamage' && row.timeMs >= compStartMs && row.timeMs < compEndMs && row.delta > 0)
          : [];
        const hpByHit = new Map(report.snapshots.filter(row => row.trackKey === 'enemyHpDamage').map(row =>
          [row.hitKey, (row.before.enemyHp?.currentValue ?? 0)-(row.after.enemyHp?.currentValue ?? 0)]));
        value.observed = compWin ? damageSummary(log.events, targetEnemy, compEndMs, compStartMs) : { count: 0, hpDamage: 0 };
        value.predicted = { count: hits.length, hpDamage: hits.reduce((sum, row) => sum + (hpByHit.get(row.hitKey) ?? 0), 0) };
        value.targetBreak = report.targetWeakBreak?.transitions;
        value.pendingDamage = report.pendingDamageActions;
        value.actorPanels = (report.cultivationAttributes ?? []).map(row => ({ actorId: row.actorId,
          attributes: row.attributes?.filter(row => [1,3,5,7,8,229,230].includes(row.id)), configuration: row.cultivation,
          loadoutEffects: row.loadout?.resolvedEffects?.map(effect => ({ origin: effect.origin, id: effect.skillId })) }));
        const starts = new Map(report.actions.map(row => [row.id, row.startMs]));
        value.casts = report.mainSkillLifecycles.map(row => ({ actor: row.actorId, skillId: row.skillId, formIndex: row.formIndex, startMs: starts.get(row.actionId),
          stopMs: row.stoppedAtMs, actionId: row.actionId, termination: row.termination }));
        if (traceTiming) value.timing = {
          actions: report.actions,
          mainSkillLifecycles: report.mainSkillLifecycles,
          chargingInputs: report.chargingInputs,
          normalInputGestures: report.normalInputGestures,
          triggeredSkillCasts: report.triggeredSkillCasts,
          playerSwitchExits: report.playerSwitchExits?.exits,
          interruptWindows: report.interruptWindows.map(({ actionId, startFrame, inputPermissions, observedUpdateTimes }) =>
            ({ actionId, startFrame, inputPermissions, from: observedUpdateTimes[0], to: observedUpdateTimes.at(-1) })),
          inputControls: report.inputControls,
          freeze: report.effects.freeze.filter(row => row.accepted),
          worldTimeScale: report.worldTimeScale,
        };
        value.pets = { receipts: report.nativePets?.receipts, modifiers: report.effects.petModifiers };
        value.effects = { layers: report.effects.layers ?? [], loadout: report.effects.loadout ?? [],
          passiveStartup: report.passiveStartup, target: report.effects.targetElements ?? [] };
        value.preSpawnDiagnostics = collectPreSpawnDiagnostics({
          log, round, report, targetEnemy, targetAvailableAtMs: resolvedTargetAvailableAtMs,
        });
        value.buffComparison = compareBuffAndMarkLifecycles({
          log, round, report, targetEnemy, targetAvailableAtMs: resolvedTargetAvailableAtMs,
          windowStartMs: compStartMs, windowEndMs: compEndMs, getCnObservedElement,
        });
        value.hitLeafComparison = compareHitLeavesBipartite({
          log, round, report, targetEnemy, targetAvailableAtMs: resolvedTargetAvailableAtMs,
          windowStartMs: compStartMs, windowEndMs: compEndMs, actionsSubset: subset, byId, resolveUnit, critRateByHero, critRateByPet,
        });
        value.hits = hits.map(row => ({ ...row, hp: hpByHit.get(row.hitKey) }));
        value.unhandled = report.unhandled;
      }
      if (pushOutcome) factual.outcomes.push(value);
      console.log(JSON.stringify({ roomId: factual.roomId, ...value, actorPanels: undefined, targetBreak: undefined,
        pendingDamage: value.pendingDamage?.length, casts: value.casts?.length, pets: undefined, effects: undefined,
        hits: undefined, unhandled: undefined, timing: undefined,
        pressReleasePhases: undefined, contactObservations: undefined,
        rejection: value.rejection ? { category: value.rejection.category, subReason: value.rejection.subReason, timingDeltaMs: value.rejection.timingDeltaMs, lockMismatch: value.rejection.targetContext?.lockTargetId && value.rejection.targetContext?.selectedTargetUnitId && value.rejection.targetContext.lockTargetId !== value.rejection.targetContext.selectedTargetUnitId } : undefined,
        preSpawnDiagnostics: value.preSpawnDiagnostics ? {
          targetAvailableAtMs: value.preSpawnDiagnostics.targetAvailableAtMs,
          observed: value.preSpawnDiagnostics.observed,
          predicted: value.preSpawnDiagnostics.predicted,
        } : undefined,
        buffComparison: value.buffComparison && {
          matched: value.buffComparison.matchedCount,
          strictMatched: value.buffComparison.strictMatchedCount,
          observed: value.buffComparison.observedCount,
          predicted: value.buffComparison.predictedCount,
          excludedProxyPredictedCount: value.buffComparison.excludedProxyPredictedCount,
          duplicateProjectionCount: value.buffComparison.duplicateProjectionCount,
          unresolvedObservedCount: value.buffComparison.unresolvedObservedCount,
          unresolvedPredictedCount: value.buffComparison.unresolvedPredictedCount,
          instanceConflictRejectionsCount: value.buffComparison.instanceConflictRejectionsCount,
          stackMismatchRejectionsCount: value.buffComparison.stackMismatchRejectionsCount,
          terminationCauseRejectionsCount: value.buffComparison.terminationCauseRejectionsCount,
          preSpawnBuffContacts: value.buffComparison.preSpawnBuffContacts,
          preSpawnPredictedTargetEvents: value.buffComparison.preSpawnPredictedTargetEvents,
          byOperation: value.buffComparison.byOperation,
          byPredictedOperation: value.buffComparison.byPredictedOperation,
          terminationAlignment: {
            observedTerminationPendingCount: value.buffComparison.terminationAlignment.observedTerminationPendingCount,
            predictedTerminationCount: value.buffComparison.terminationAlignment.predictedTerminationCount,
            alignedCausePendingCount: value.buffComparison.terminationAlignment.alignedCausePendingCount,
            byPredictedTerminationOp: value.buffComparison.terminationAlignment.byPredictedTerminationOp,
          },
          updateAlignment: {
            observedUpdatePendingCount: value.buffComparison.updateAlignment.observedUpdatePendingCount,
            predictedRefreshCount: value.buffComparison.updateAlignment.predictedRefreshCount,
            alignedCausePendingCount: value.buffComparison.updateAlignment.alignedCausePendingCount,
          },
        },
        hitLeafComparison: value.hitLeafComparison && {
          matched: value.hitLeafComparison.matchedCount,
          strictMatched: value.hitLeafComparison.strictMatchedCount,
          preSpawnObserved: value.hitLeafComparison.preSpawnObservedCount,
          preSpawnPredictedHits: value.hitLeafComparison.preSpawnPredictedHitCount,
          incompleteObserved: value.hitLeafComparison.incompleteObservedCount,
          incompletePredicted: value.hitLeafComparison.incompletePredictedCount,
          sourceConflicts: value.hitLeafComparison.sourceConflictCount,
          nonCrit: value.hitLeafComparison.nonCritBucket, crit: value.hitLeafComparison.critBucket,
          critMismatch: value.hitLeafComparison.critMismatchBucket,
          unknownCrit: value.hitLeafComparison.unknownCritBucket,
          unmatchedObserved: value.hitLeafComparison.unmatchedObservedAttributions,
          unmatchedPredicted: value.hitLeafComparison.unmatchedPredictedAttributions,
        } }));
      return value;
    };
    const requested = inputs.slice(0, limit).map(action => ({ ...action }));
    if (priorReceipt) {
      assert.equal(priorReceipt.coreBuild, catalog.dataBuild);
      assert.equal(priorReceipt.policy, 'ordinary-workbench-actions-only');
      assert.ok(!priorReceipt.control, '诊断对照的调整不可沿用');
      const prior = priorReceipt.results.find(result => result.sha256 === factual.sha256);
      assert.ok(prior?.outcomes.some(result => result.label === '按来源许可时点手调' && !result.error),
        '需提供同一战报中通过的手调回执');
      factual.windowAdjustments = (prior.windowAdjustments ?? []).filter(row => row.index < requested.length);
      for (const row of factual.windowAdjustments) {
        const action = requested[row.index];
        assert.equal(action.id, row.actionId);
        assert.equal(action.startMs, row.originalMs);
        if (row.releaseMs != null) {
          assert.equal(action.startMs + action.chargeDurationMs, row.releaseMs);
          action.chargeDurationMs = row.releaseMs - row.adjustedMs;
        }
        action.startMs = row.adjustedMs;
      }
    }
    const durationMs = Math.max(throughMs, requested.length === inputs.length ? axis.durationMs : requested.at(-1).startMs + 1600);
    const actual = await replay(requested, equipment, durationMs);
    if (isolatedFreezeId) assert.ok(round.combatants.some(hero => controlledOwners.has(hero.configurationId)),
      '指定的来源停顿元素没有被本次 Worker 加载');
    const requestedLabel = factual.windowAdjustments?.length ? '按来源许可时点手调' :
      requested.length === inputs.length ? '录制装配、全动作' : '录制装配、指定前缀';
    const actualOutcome = sample(requestedLabel, actual, requested.length, durationMs, {
      subset: requested,
    });
    if(fitWindows&&!actual.ok){
      const shifted=requested.map(action=>({...action}));
      const adjustments=[];
      let attempt=actual;
      while(!attempt.ok){
        const match=/^(\d+)ms的.+输入未经过来源许可窗口；下个已观测许可时点为(\d+)ms/.exec(attempt.error);
        const simultaneous=/^(\d+)ms 的输入与自动派生技能 \d+ 同帧/.exec(attempt.error);
        if(!match&&!simultaneous)break;
        const startMs=Number((match??simultaneous)[1]),nextMs=match?Number(match[2]):startMs+20;
        const index=shifted.findIndex(row=>row.startMs===startMs);
        if(index<0||nextMs<=startMs)break;
        const moved=[];
        let at=nextMs;
        for(let cursor=index;cursor<shifted.length&&shifted[cursor].startMs<at;cursor++,at+=20)
          moved.push({index:cursor,actionId:shifted[cursor].id,originalMs:shifted[cursor].startMs,adjustedMs:at});
        if(moved.some(row=>row.adjustedMs-requested[row.index].startMs>fitLimitMs||row.adjustedMs>=durationMs||
            (shifted[row.index].chargeDurationMs??Infinity)<row.adjustedMs-row.originalMs))break;
        for(const row of moved){
          const action=shifted[row.index];
          if(action.chargeDurationMs!=null){
            row.releaseMs=action.startMs+action.chargeDurationMs;
            action.chargeDurationMs=row.releaseMs-row.adjustedMs;
          }
          action.startMs=row.adjustedMs;
        }
        adjustments.push(...moved);
        attempt=await replay(shifted,equipment,durationMs);
      }
      factual.windowAdjustments=[...(factual.windowAdjustments ?? []), ...adjustments];
      if(adjustments.length)sample('按来源许可时点手调',attempt,shifted.length,durationMs,{subset:shifted});
    }

    const diagnoseRange = async (sliceStart, sliceEnd, initialActorId, labelPrefix, pushOutcome = true, { targetEnemy = target, targetAvailableAtMs, windowStartOverrideMs = null, windowEndOverrideMs = null } = {}) => {
      const segmentInputs = inputs.slice(sliceStart, sliceEnd);
      if (!segmentInputs.length) return null;
      const historyMode = sliceStart === 0 ? 'full-history-from-0ms' : 'cold-start-segment';
      const executedStartMs = sliceStart === 0 ? 0 : segmentInputs[0].startMs;
      const segWindowStart = windowStartOverrideMs ?? executedStartMs;
      const naturalWindowEnd = sliceEnd >= inputs.length ? axis.durationMs : inputs[sliceEnd].startMs;
      const segWindowEnd = windowEndOverrideMs ?? naturalWindowEnd;
      const replayOpts = { targetEnemy, targetAvailableAtMs };
      const first = await replay(segmentInputs.slice(0, 1), equipment, Math.ceil((segmentInputs[0].startMs + 2000) / 20) * 20, initialActorId, replayOpts);
      const config = sliceStart === 0 && !first.ok ? baselineReference : equipment;
      const name = sliceStart === 0 && !first.ok ? '实录开局基础数值、无装配和定弦' : labelPrefix;
      let low = first.ok || config !== equipment ? 1 : 0;
      let high = segmentInputs.length;
      let accepted = first.ok ? first : null;
      let fullEnd = null;
      if (!accepted && config !== equipment) {
        const refFirst = await replay(segmentInputs.slice(0, 1), config, Math.ceil((segmentInputs[0].startMs + 2000) / 20) * 20, initialActorId, replayOpts);
        if (refFirst.ok) { low = 1; accepted = refFirst; }
        else { low = 0; }
      }
      if (low === 1) {
        fullEnd = Math.max(segWindowEnd, segmentInputs.at(-1).startMs + 1600);
        const fullSeg = await replay(segmentInputs, config, fullEnd, initialActorId, replayOpts);
        if (fullSeg.ok) {
          low = segmentInputs.length;
          high = segmentInputs.length;
          accepted = fullSeg;
        } else {
          while (low + 1 < high) {
            const count = Math.floor((low + high) / 2);
            const endMs = segmentInputs[count].startMs;
            const run = await replay(segmentInputs.slice(0, count), config, endMs + 20, initialActorId, replayOpts);
            if (run.ok) { low = count; accepted = run; }
            else { high = count; }
          }
        }
      } else {
        high = 1;
      }
      const truncated = low < segmentInputs.length;
      const executedEndMs = truncated
        ? segmentInputs[low].startMs
        : Math.max(segWindowEnd, fullEnd ?? segmentInputs.at(-1).startMs + 1600);
      if (truncated && low > 0 && accepted && accepted.report?.observationEndMs !== executedEndMs) {
        const trimmedRun = await replay(segmentInputs.slice(0, low), config, executedEndMs, initialActorId, replayOpts);
        if (trimmedRun.ok) accepted = trimmedRun;
      }
      const coverageBase = evaluateWindowCoverage({
        requestedStartMs: segWindowStart,
        requestedEndMs: segWindowEnd,
        executedStartMs,
        executedEndMs,
        totalRequestedInputs: segmentInputs.length,
        passingInputs: low,
      });
      const reqWinActions = segmentInputs.filter(a => a.startMs >= segWindowStart && a.startMs < segWindowEnd);
      const compWin = coverageBase.comparableWindow;
      const compWinActions = compWin
        ? segmentInputs.slice(0, low).filter(a => a.startMs >= compWin.startMs && a.startMs < compWin.endMs)
        : [];
      const coverage = evaluateWindowCoverage({
        requestedStartMs: segWindowStart,
        requestedEndMs: segWindowEnd,
        executedStartMs,
        executedEndMs,
        totalRequestedInputs: segmentInputs.length,
        passingInputs: low,
        comparableInputsInRequestedWindow: compWinActions.length,
        totalInputsInRequestedWindow: reqWinActions.length,
      });
      const prefixOutcome = accepted
        ? sample(`${name}、可排轴前缀`, accepted, low, executedEndMs, {
          windowStartMs: executedStartMs,
          subset: segmentInputs.slice(0, low),
          pushOutcome,
          targetEnemy,
          targetAvailableAtMs,
          historyMode,
          coverage,
        })
        : null;
      let boundaryOutcome = null;
      if (low < segmentInputs.length) {
        const boundarySubset = segmentInputs.slice(0, high);
        const horizon = Math.max(boundarySubset.at(-1).startMs + 20, (inputs[sliceStart + high]?.startMs ?? axis.durationMs)) + 20;
        const boundary = await replay(boundarySubset, config, horizon, initialActorId, replayOpts);
        boundaryOutcome = sample(`${name}、下一输入复验`, boundary, high, horizon - 20, {
          windowStartMs: executedStartMs,
          subset: boundarySubset,
          priorOutcome: prefixOutcome,
          failedIndex: high - 1,
          pushOutcome,
          targetEnemy,
          targetAvailableAtMs,
          historyMode,
          coverage,
        });
      }
      return {
        historyMode,
        sliceStart,
        sliceEnd: sliceStart + segmentInputs.length,
        initialActorId,
        windowStartMs: compWin?.startMs ?? null,
        windowEndMs: compWin?.endMs ?? null,
        requestedWindow: coverage.requestedWindow,
        coverage,
        targetUnitId: targetEnemy.unitId,
        passingCount: low,
        passingActionIds: segmentInputs.slice(0, low).map(a => a.id),
        rejectedGlobalIndex: low < segmentInputs.length ? sliceStart + low : null,
        prefixOutcome,
        boundaryOutcome,
      };
    };

    // Short-window benchmark diagnostics (34900 [8240, 23380), 34880 [8820, 38820), 34890 [22220, 47460))
    const shortWindowCfg = SHORT_AXIS_WINDOWS[round.room.roomId];
    if (shortWindowCfg) {
      const prefixEndIdx = inputs.findIndex(a => a.startMs >= shortWindowCfg.endMs);
      const endSlice = prefixEndIdx < 0 ? inputs.length : prefixEndIdx;
      const winStartIdx = inputs.findIndex(a => a.startMs >= shortWindowCfg.startMs);
      const fullHistoryDiag = endSlice > 0
        ? await diagnoseRange(0, endSlice, `actor-${axis.initialCharacterId}`, `${shortWindowCfg.label}[全历史]`, false, {
          windowStartOverrideMs: shortWindowCfg.startMs, windowEndOverrideMs: shortWindowCfg.endMs,
        })
        : null;
      let coldStartDiag = null;
      const coldStartSubSegments = [];
      if (winStartIdx > 0 && winStartIdx < endSlice) {
        const coldInitial = `actor-${inputs[winStartIdx].actorCharacterId}`;
        coldStartDiag = await diagnoseRange(winStartIdx, endSlice, coldInitial, `${shortWindowCfg.label}[冷启动窗]`, false, {
          windowStartOverrideMs: shortWindowCfg.startMs, windowEndOverrideMs: shortWindowCfg.endMs,
        });
        let winCursor = (coldStartDiag?.rejectedGlobalIndex ?? endSlice - 1) + 1;
        while (winCursor < endSlice && coldStartSubSegments.length < 4) {
          const nextSw = inputs.findIndex((act, idx) => idx >= winCursor && idx < endSlice && act.type === 'switch');
          if (nextSw < 0) break;
          const sw = inputs[nextSw];
          const subDiag = await diagnoseRange(nextSw, endSlice, `actor-${sw.actorCharacterId}`,
            `${shortWindowCfg.label}[窗内切换分段@${sw.startMs}]`, false, {
              windowStartOverrideMs: shortWindowCfg.startMs, windowEndOverrideMs: shortWindowCfg.endMs,
            });
          coldStartSubSegments.push({
            historyMode: subDiag.historyMode,
            sliceStart: subDiag.sliceStart,
            sliceEnd: subDiag.sliceEnd,
            switchActionId: sw.id,
            switchMs: sw.startMs,
            passingCount: subDiag.passingCount,
            rejectedGlobalIndex: subDiag.rejectedGlobalIndex,
            coverage: subDiag.coverage,
            prefixOutcome: subDiag.prefixOutcome,
            boundaryRejection: subDiag.boundaryOutcome?.rejection ?? null,
          });
          winCursor = (subDiag.rejectedGlobalIndex ?? endSlice - 1) + 1;
        }
      }
      let staticWithoutOpeningPanelPrefix = null;
      if (fullHistoryDiag?.passingCount > 0 && fullHistoryDiag.coverage?.comparableWindow) {
        const noCapBuild = Object.fromEntries(Object.entries(equipment).map(([id, b]) => {
          const { capturedOpeningPanel: _omit, ...rest } = b;
          return [id, rest];
        }));
        const capSlice = inputs.slice(0, fullHistoryDiag.passingCount);
        const capRun = await replay(capSlice, noCapBuild, fullHistoryDiag.coverage.executedWindow.endMs, `actor-${axis.initialCharacterId}`);
        staticWithoutOpeningPanelPrefix = capRun.ok
          ? sample(`${shortWindowCfg.label}[无开局面板静态对照]`, capRun, capSlice.length, fullHistoryDiag.coverage.executedWindow.endMs, {
            windowStartMs: fullHistoryDiag.coverage.executedWindow.startMs,
            subset: capSlice,
            pushOutcome: false,
            historyMode: 'full-history-from-0ms',
            coverage: fullHistoryDiag.coverage,
          })
          : { ok: false, error: capRun.error };
      }
      factual.shortWindowBaseline = {
        ...shortWindowCfg,
        fullHistory: fullHistoryDiag ? {
          historyMode: fullHistoryDiag.historyMode,
          passingCount: fullHistoryDiag.passingCount,
          rejectedGlobalIndex: fullHistoryDiag.rejectedGlobalIndex,
          coverage: fullHistoryDiag.coverage,
          prefixOutcome: fullHistoryDiag.prefixOutcome,
          boundaryRejection: fullHistoryDiag.boundaryOutcome?.rejection ?? null,
        } : null,
        staticWithoutOpeningPanelPrefix,
        coldStartWindow: coldStartDiag ? {
          historyMode: coldStartDiag.historyMode,
          sliceStart: coldStartDiag.sliceStart,
          sliceEnd: coldStartDiag.sliceEnd,
          passingCount: coldStartDiag.passingCount,
          rejectedGlobalIndex: coldStartDiag.rejectedGlobalIndex,
          coverage: coldStartDiag.coverage,
          prefixOutcome: coldStartDiag.prefixOutcome,
          boundaryRejection: coldStartDiag.boundaryOutcome?.rejection ?? null,
        } : null,
        ...(coldStartSubSegments.length ? { coldStartSubSegments } : {}),
      };
    }

    // 34900 Molten Armadillo (...819) vs Wave-1 Rolladillo (...409) joint-strike target comparison
    if (round.room.roomId === 34900) {
      const molten = round.enemies.find(e => e.enemyId === 310057) ?? null;
      const rolladillo = round.enemies.find(e => e.enemyId === 310055) ?? target;
      const jointIdx = inputs.findIndex(a => {
        const b = byId.get(a.id);
        return b?.actionKind === 'joint-attack' && a.startMs >= (molten?.appearanceMs ?? 100000);
      });
      if (molten && jointIdx >= 0) {
        let segSwitchIdx = jointIdx;
        while (segSwitchIdx > 0 && inputs[segSwitchIdx].type !== 'switch') segSwitchIdx--;
        const segEnd = Math.min(inputs.length, jointIdx + 1);
        const segActor = `actor-${inputs[segSwitchIdx].actorCharacterId}`;
        const diag409 = await diagnoseRange(segSwitchIdx, segEnd, segActor, '34900合击对照[选定滚地犰409]', false, {
          targetEnemy: rolladillo,
        });
        const diag819 = await diagnoseRange(segSwitchIdx, segEnd, segActor, '34900合击对照[锁定熔岩犰819]', false, {
          targetEnemy: molten,
        });
        const jointBlock = byId.get(inputs[jointIdx].id);
        factual.moltenArmadilloJointStrikeComparison = {
          historyMode: 'cold-start-segment',
          sliceStart: segSwitchIdx,
          sliceEnd: segEnd,
          jointStrikeActionId: inputs[jointIdx].id,
          jointStrikeSkillId: inputs[jointIdx].skillId,
          jointStrikeStartMs: inputs[jointIdx].startMs,
          lockedBlockDiagnosis: jointBlock?.jointStrikeDiagnosis ?? null,
          againstWave1Rolladillo409: {
            targetUnitId: rolladillo.unitId,
            targetEnemyId: rolladillo.enemyId,
            targetName: rolladillo.name,
            targetAvailableAtMs: rolladillo.targetAvailableAtMs ?? rolladillo.appearanceMs ?? 0,
            passingCount: diag409?.passingCount ?? 0,
            rejectedGlobalIndex: diag409?.rejectedGlobalIndex ?? null,
            rejection: diag409?.boundaryOutcome?.rejection ?? null,
          },
          againstLockedMoltenArmadillo819: {
            targetUnitId: molten.unitId,
            targetEnemyId: molten.enemyId,
            targetName: molten.name,
            targetAvailableAtMs: molten.targetAvailableAtMs ?? molten.appearanceMs ?? 0,
            passingCount: diag819?.passingCount ?? 0,
            rejectedGlobalIndex: diag819?.rejectedGlobalIndex ?? null,
            rejection: diag819?.boundaryOutcome?.rejection ?? null,
          },
        };
      }
    }

    // The full run is the acceptance check. Find and retest a passing prefix
    // and its next recorded input when the full run is rejected.
    if (!actual.ok && !fullOnly && !diagnoseSegments) {
      await diagnoseRange(0, requested.length, `actor-${axis.initialCharacterId}`, '录制装配', true);
    }
    if (diagnoseSegments) {
      const globalDiag = !actual.ok
        ? await diagnoseRange(0, requested.length, `actor-${axis.initialCharacterId}`, '录制装配', true)
        : {
          sliceStart: 0,
          sliceEnd: requested.length,
          initialActorId: `actor-${axis.initialCharacterId}`,
          windowStartMs: 0,
          passingCount: requested.length,
          passingActionIds: requested.map(a => a.id),
          rejectedGlobalIndex: null,
          prefixOutcome: actualOutcome,
          boundaryOutcome: null,
        };
      if (globalDiag.boundaryOutcome?.rejection && !actualOutcome.rejection?.antecedentContext?.priorPassingCount) {
        actualOutcome.rejection = globalDiag.boundaryOutcome.rejection;
      }
      const segments = [];
      let cursor = (globalDiag.rejectedGlobalIndex ?? requested.length - 1) + 1;
      while (segments.length < maxSegments && cursor < inputs.length) {
        const nextSwitchIndex = inputs.findIndex((act, idx) => idx >= cursor && act.type === 'switch');
        if (nextSwitchIndex < 0) break;
        const sw = inputs[nextSwitchIndex];
        const segEnd = Math.min(inputs.length, nextSwitchIndex + 45);
        const segDiag = await diagnoseRange(nextSwitchIndex, segEnd, `actor-${sw.actorCharacterId}`,
          `后续分段[${nextSwitchIndex}]`, true);
        segments.push({
          segmentIndex: segments.length + 1,
          historyMode: 'cold-start-segment',
          switchActionId: sw.id,
          switchMs: sw.startMs,
          fromActor: sw.actorCharacterId,
          toActor: sw.targetCharacterId,
          caveats: ['unaltered-real-inputs-and-freeze', 'segment-starts-from-opening-cultivation-and-sp'],
          sliceStart: segDiag.sliceStart,
          sliceEnd: segDiag.sliceEnd,
          passingCount: segDiag.passingCount,
          rejectedGlobalIndex: segDiag.rejectedGlobalIndex,
          coverage: segDiag.coverage ?? null,
          rejection: segDiag.boundaryOutcome?.rejection ?? null,
        });
        cursor = (segDiag.rejectedGlobalIndex ?? segEnd - 1) + 1;
      }
      const allRejections = [
        ...(globalDiag.boundaryOutcome?.rejection ? [globalDiag.boundaryOutcome.rejection] : []),
        ...segments.map(s => s.rejection).filter(Boolean),
      ];
      const categoryCounts = {};
      for (const r of allRejections) {
        categoryCounts[r.category] = (categoryCounts[r.category] ?? 0) + 1;
      }
      factual.segmentDiagnostics = {
        policy: 'unaltered-real-inputs-and-freeze',
        initialLimit: requested.length,
        totalAxisInputs: inputs.length,
        globalPassingCount: globalDiag.passingCount,
        firstRejection: globalDiag.boundaryOutcome?.rejection ?? null,
        segments,
        categoryCounts,
      };
    }
    results.push(factual);
    const control = isolatedFreezeId ? { elementId: isolatedFreezeId, freezeSource: false } : undefined;
    writeFileSync(output, JSON.stringify({ coreBuild: catalog.dataBuild, policy: 'ordinary-workbench-actions-only', control, results }, null, 2) + '\n', 'utf8');
  }
  } finally {
    await vite.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
