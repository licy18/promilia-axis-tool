const clamp01 = value => Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), 1);

export function normalizeCnHeroId(rawId) {
  if (rawId == null) return null;
  if (Number.isSafeInteger(rawId)) return rawId;
  const text = String(rawId).trim();
  if (!text) return null;
  const match = /^(?:actor-|hero:|hero-)?(\d+)$/.exec(text);
  return match ? Number(match[1]) : text.replace(/^actor-/, '');
}

export function parseCnPetInstanceId(instId) {
  if (typeof instId !== 'string' || !instId) return null;
  const match = /^pet:(actor-[^:]+):(\d+)$/.exec(instId);
  if (!match) return null;
  return { ownerActorId: match[1], petId: Number(match[2]), nativePetInstanceId: instId };
}

export function resolveCnProviderMeta({
  providerKey,
  effectId,
  origin,
  petId,
  ownerActorId,
  sourceActorId,
  roomId,
} = {}) {
  const idStr = String(effectId ?? '');
  if (typeof providerKey === 'string' && providerKey) {
    if (providerKey.startsWith('hero:')) {
      const heroId = normalizeCnHeroId(providerKey);
      return { providerKey: `hero:${heroId}`, kind: 'hero', heroId, petId: null, ownerActorId: null };
    }
    if (providerKey.startsWith('kibo:')) {
      const parsedPetId = Number(providerKey.slice('kibo:'.length));
      return {
        providerKey,
        kind: 'kibo',
        heroId: null,
        petId: Number.isSafeInteger(parsedPetId) ? parsedPetId : (petId ?? null),
        ownerActorId: ownerActorId ?? null,
      };
    }
    if (providerKey.startsWith('abyss:')) {
      return { providerKey, kind: 'abyss', heroId: null, petId: null, ownerActorId: null };
    }
  }
  if (origin === 'abyss-entry' || idStr.startsWith('abyss:') || idStr.startsWith('abyss-entry:') || roomId != null) {
    return { providerKey: `abyss:${roomId ?? 'unknown'}`, kind: 'abyss', heroId: null, petId: null, ownerActorId: null };
  }
  if (origin === 'kibo-passive' || petId != null || idStr.startsWith('cn-pet-passive:') || idStr.startsWith('kibo-passive:')) {
    const resolvedPetId = petId ?? (() => {
      const m = /^(?:cn-pet-passive|kibo-passive):(\d+)/.exec(idStr);
      return m ? Number(m[1]) : null;
    })();
    if (resolvedPetId != null) {
      return { providerKey: `kibo:${resolvedPetId}`, kind: 'kibo', heroId: null, petId: resolvedPetId, ownerActorId: ownerActorId ?? null };
    }
  }
  if (origin === 'mark' || idStr.startsWith('cn-mark:')) {
    const heroId = normalizeCnHeroId(sourceActorId);
    if (heroId == null) return null;
    return { providerKey: `hero:${heroId}`, kind: 'hero', heroId, petId: null, ownerActorId: null };
  }
  const heroId = normalizeCnHeroId(sourceActorId);
  if (heroId != null) {
    return { providerKey: `hero:${heroId}`, kind: 'hero', heroId, petId: null, ownerActorId: null };
  }
  return null;
}

function classifySkillGroup(skillId, isKibo) {
  if (isKibo) return 'kibo';
  if (!Number.isSafeInteger(skillId)) return 'other';
  const suffix = skillId % 100;
  if (suffix === 1 || suffix === 2 || suffix === 3 || suffix === 4 || suffix === 5) return 'normal';
  if (suffix === 10 || suffix === 11) return 'heavy';
  if (suffix === 12) return 'skill';
  if (suffix === 13) return 'burst';
  if (suffix === 21 || suffix === 23) return 'entry';
  return 'other';
}

function evaluateBucketUAndWeights({ step, selfKey, critMode, isCritHit, diagnostics, hitKey }) {
  const rawInputs = Array.isArray(step?.bucketInputs) ? step.bucketInputs : [];
  if (!rawInputs.length) return null;

  const extInputs = [];
  for (const input of rawInputs) {
    if (!input || !Number.isFinite(input.value) || input.value === 0) continue;
    const isMark = input.origin === 'mark' || String(input.effectId ?? '').startsWith('cn-mark:');
    if (isMark && !input.providerKey) {
      diagnostics.push({ hitKey, reason: 'mark-missing-applier' });
      continue;
    }
    const resolvedKey = input.providerKey ?? selfKey;
    // Common marks must NEVER produce a standalone 'mark:' provider row.
    if (resolvedKey.startsWith('mark:')) {
      diagnostics.push({ hitKey, reason: 'mark-missing-applier' });
      continue;
    }
    if (resolvedKey === selfKey) continue;
    extInputs.push({ ...input, providerKey: resolvedKey });
  }
  if (!extInputs.length) return null;

  const ctx = step.stepContext ?? {};
  const stepName = step.name;
  let fullMult = null;
  let selfMult = null;
  const weighted = [];

  if (stepName === 'native-base-formula' || stepName === 'base-minimum') {
    const baseVal = Number.isFinite(ctx.baseValue) ? ctx.baseValue : null;
    const fullVal = Number.isFinite(ctx.fullValue) ? ctx.fullValue : null;
    if (baseVal == null || fullVal == null || fullVal <= 0) return null;
    let extDelta = 0;
    for (const input of extInputs) {
      const delta = input.bucket === 'dynamicPercent' ? baseVal * (input.value / 10000) : input.value;
      extDelta += delta;
      if (delta > 0) weighted.push({ input, weight: delta });
    }
    fullMult = fullVal;
    selfMult = fullVal - extDelta;
  } else if (stepName === 'unified-defense') {
    const level = ctx.attackerLevel ?? 50;
    const num = 5 * (level + 100);
    const effTargetDef = Number.isFinite(ctx.effectiveTargetDefense) ? ctx.effectiveTargetDefense : 0;
    const baseTargetDef = Number.isFinite(ctx.baseTargetDefense) ? ctx.baseTargetDefense : effTargetDef;
    const effPen = Number.isFinite(ctx.effectivePenetration) ? ctx.effectivePenetration : 0;
    const effFlatPen = Number.isFinite(ctx.effectiveFlatPenetration) ? ctx.effectiveFlatPenetration : 0;

    let extDefPct = 0;
    let extDefExtra = 0;
    let extPen = 0;
    let extFlatPen = 0;
    for (const input of extInputs) {
      if (input.side === 'target' && input.attributeId === 3) {
        if (input.bucket === 'dynamicPercent') {
          extDefPct += input.value / 10000;
          const w = baseTargetDef * (-input.value / 10000) * Math.max(0, 1 - effPen);
          if (w > 0) weighted.push({ input, weight: w });
        } else {
          extDefExtra += input.value;
          const w = (-input.value) * Math.max(0, 1 - effPen);
          if (w > 0) weighted.push({ input, weight: w });
        }
      } else if (input.side === 'attacker' && input.attributeId === 29) {
        const dp = input.value / 10000;
        extPen += dp;
        const w = Math.max(0, effTargetDef - effFlatPen) * dp;
        if (w > 0) weighted.push({ input, weight: w });
      } else if (input.side === 'attacker' && input.attributeId === 107) {
        extFlatPen += input.value;
        const w = input.value * Math.max(0, 1 - effPen);
        if (w > 0) weighted.push({ input, weight: w });
      }
    }
    const selfTargetDef = effTargetDef - baseTargetDef * extDefPct - extDefExtra;
    const selfPen = effPen - extPen;
    const selfFlatPen = effFlatPen - extFlatPen;
    const effFullDef = Math.max((effTargetDef - effFlatPen) * (1 - effPen), 0);
    const effSelfDef = Math.max((selfTargetDef - selfFlatPen) * (1 - selfPen), 0);
    fullMult = num / (num + effFullDef);
    selfMult = num / (num + effSelfDef);
  } else if (stepName === 'element') {
    const cal = Number.isFinite(ctx.elementCalFactor) ? ctx.elementCalFactor : 1;
    const effUp = Number.isFinite(ctx.effectiveElementUp) ? ctx.effectiveElementUp : 0;
    const effDown = Number.isFinite(ctx.effectiveElementDown) ? ctx.effectiveElementDown : 0;
    let extContrib = 0;
    for (const input of extInputs) {
      const signed = input.side === 'target' ? -(input.value / 10000) : (input.value / 10000);
      const contrib = cal * signed;
      extContrib += contrib;
      if (contrib > 0) weighted.push({ input, weight: contrib });
    }
    fullMult = Math.max(1 + cal * effUp - cal * effDown, 0);
    selfMult = Math.max(fullMult - extContrib, 0);
  } else if (stepName === 'general') {
    const effUp = Number.isFinite(ctx.effectiveDamageUp) ? ctx.effectiveDamageUp : 0;
    const effDown = Number.isFinite(ctx.effectiveDamageDown) ? ctx.effectiveDamageDown : 0;
    let extContrib = 0;
    for (const input of extInputs) {
      const contrib = input.side === 'target' ? -(input.value / 10000) : (input.value / 10000);
      extContrib += contrib;
      if (contrib > 0) weighted.push({ input, weight: contrib });
    }
    fullMult = Math.max(1 + effUp - effDown, 0);
    selfMult = Math.max(fullMult - extContrib, 0);
  } else if (stepName === 'mastery') {
    const divisor = Number.isFinite(ctx.masteryDivisor) && ctx.masteryDivisor > 0 ? ctx.masteryDivisor : null;
    if (!divisor) return null;
    const baseMastery = Number.isFinite(ctx.baseMastery) ? ctx.baseMastery : 0;
    const effMastery = Number.isFinite(ctx.effectiveMastery) ? ctx.effectiveMastery : 0;
    let extDelta = 0;
    for (const input of extInputs) {
      const delta = input.bucket === 'dynamicPercent' ? baseMastery * (input.value / 10000) : input.value;
      extDelta += delta;
      if (delta > 0) weighted.push({ input, weight: delta / divisor });
    }
    fullMult = Math.max(1 + effMastery / divisor, 0);
    selfMult = Math.max(1 + (effMastery - extDelta) / divisor, 0);
  } else if (stepName === 'ordinary-critical') {
    const policy = ctx.criticalPolicy ?? (critMode === 'expected' ? 'expected-critical-reference' : critMode === 'seed' ? 'native-random-sample' : 'non-critical-reference');
    if (policy === 'non-critical-reference') return null;
    const effCd = Math.max((ctx.effectiveCriticalDamage ?? 1) - (ctx.effectiveCriticalDamageReduction ?? 0), 1);
    const rawCr = Number.isFinite(ctx.rawCriticalChance) ? ctx.rawCriticalChance : (ctx.effectiveCriticalChance ?? 0);
    const effCr = clamp01(rawCr);
    if (policy === 'expected-critical-reference') {
      let extCrRaw = 0;
      let extCdDelta = 0;
      for (const input of extInputs) {
        if (input.side === 'attacker' && input.attributeId === 7) {
          const dCr = input.value / 10000;
          extCrRaw += dCr;
        } else if (input.side === 'attacker' && input.attributeId === 8) {
          const dCd = input.value / 10000;
          extCdDelta += dCd;
        } else if (input.side === 'target' && input.attributeId === 101) {
          const dCd = -(input.value / 10000);
          extCdDelta += dCd;
        }
      }
      const selfCr = clamp01(rawCr - extCrRaw);
      const selfCd = Math.max(effCd - extCdDelta, 1);
      fullMult = 1 + effCr * Math.max(0, effCd - 1);
      selfMult = 1 + selfCr * Math.max(0, selfCd - 1);
      const effectiveCrGain = Math.max(0, effCr - selfCr);
      const positiveCrRawSum = extInputs
        .filter(i => i.side === 'attacker' && i.attributeId === 7 && i.value > 0)
        .reduce((s, i) => s + i.value / 10000, 0);
      for (const input of extInputs) {
        if (input.side === 'attacker' && input.attributeId === 7 && input.value > 0 && effectiveCrGain > 0 && positiveCrRawSum > 0) {
          const dCr = (input.value / 10000) * Math.min(1, effectiveCrGain / positiveCrRawSum);
          const w = dCr * Math.max(0, effCd - 1);
          if (w > 0) weighted.push({ input, weight: w });
        } else if (input.side === 'attacker' && input.attributeId === 8 && input.value > 0) {
          const w = (input.value / 10000) * effCr;
          if (w > 0) weighted.push({ input, weight: w });
        } else if (input.side === 'target' && input.attributeId === 101 && input.value < 0) {
          const w = (-input.value / 10000) * effCr;
          if (w > 0) weighted.push({ input, weight: w });
        }
      }
    } else {
      // Seeded / observed binary crit: CR stays on self; CD counts only on crits.
      if (!isCritHit && !ctx.critical) return null;
      let extCdDelta = 0;
      for (const input of extInputs) {
        if (input.side === 'attacker' && input.attributeId === 8) {
          const dCd = input.value / 10000;
          extCdDelta += dCd;
          if (dCd > 0) weighted.push({ input, weight: dCd });
        } else if (input.side === 'target' && input.attributeId === 101) {
          const dCd = -(input.value / 10000);
          extCdDelta += dCd;
          if (dCd > 0) weighted.push({ input, weight: dCd });
        }
      }
      fullMult = effCd;
      selfMult = Math.max(effCd - extCdDelta, 1);
    }
  } else if (stepName === 'restraint') {
    const delta = Number.isFinite(ctx.restraintDelta) ? ctx.restraintDelta : 0;
    if (delta <= 0) return null;
    const effR = (ctx.effectiveRestraintDamageRate ?? 0) + (ctx.effectiveBeRestrainedDamageRate ?? 0);
    let extContrib = 0;
    for (const input of extInputs) {
      const c = input.value / 10000;
      extContrib += c;
      if (c > 0) weighted.push({ input, weight: c });
    }
    fullMult = Math.max(1 + delta + effR, 0);
    selfMult = Math.max(fullMult - extContrib, 0);
  } else if (stepName === 'break' || stepName === 'ordinary-break' || stepName === 'real-break') {
    const effBrk = Number.isFinite(ctx.effectiveBreakDamageUp) ? ctx.effectiveBreakDamageUp : 0;
    let extContrib = 0;
    for (const input of extInputs) {
      const c = input.value / 10000;
      extContrib += c;
      if (c > 0) weighted.push({ input, weight: c });
    }
    fullMult = Math.max(1 + effBrk, 0);
    selfMult = Math.max(fullMult - extContrib, 0);
  } else if (stepName === 'direct-break') {
    const effBrk = Number.isFinite(ctx.effectiveBreakDirectDamageUp) ? ctx.effectiveBreakDirectDamageUp : 0;
    let extContrib = 0;
    for (const input of extInputs) {
      const c = input.value / 10000;
      extContrib += c;
      if (c > 0) weighted.push({ input, weight: c });
    }
    fullMult = Math.max(1 + effBrk, 0);
    selfMult = Math.max(fullMult - extContrib, 0);
  } else {
    return null;
  }

  if (!Number.isFinite(fullMult) || !Number.isFinite(selfMult) || selfMult <= 0 || fullMult <= selfMult) return null;
  const u = fullMult / selfMult;
  if (!(u > 1)) return null;
  const weightSum = weighted.reduce((sum, item) => sum + item.weight, 0);
  if (!(weightSum > 0)) return null;
  return { stepKey: stepName, u, logU: Math.log(u), weighted, weightSum };
}

const DECOMPOSABLE_MULTIPLIER_STEPS = new Set([
  'native-base-formula',
  'base-minimum',
  'unified-defense',
  'element',
  'general',
  'mastery',
  'ordinary-critical',
  'restraint',
  'break',
  'ordinary-break',
  'real-break',
  'direct-break',
]);

function hasFixedOrUnattributableTrace(delta, trace) {
  if (delta?.sourceKind === 'fixed-damage') return true;
  if (!Array.isArray(trace) || trace.length === 0) return true;
  if (trace.some(step => step?.name === 'fixed-damage')) return true;
  return !trace.some(step => DECOMPOSABLE_MULTIPLIER_STEPS.has(step?.name));
}

function largestRemainderRound(targetInt, entries) {
  const floors = entries.map(entry => Math.floor(Math.max(0, entry.raw)));
  let remainder = targetInt - floors.reduce((sum, v) => sum + v, 0);
  if (remainder > 0) {
    const order = entries.map((entry, idx) => ({
      idx,
      frac: Math.max(0, entry.raw) - floors[idx],
      sortKey: entry.sortKey,
    })).sort((a, b) => b.frac - a.frac || (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0));
    for (let i = 0; i < remainder && i < order.length; i++) {
      floors[order[i].idx] += 1;
    }
  } else if (remainder < 0) {
    let excess = -remainder;
    const order = entries.map((entry, idx) => ({
      idx,
      frac: Math.max(0, entry.raw) - floors[idx],
      sortKey: entry.sortKey,
    })).sort((a, b) => a.frac - b.frac || (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0));
    for (let i = 0; i < order.length && excess > 0; i++) {
      if (floors[order[i].idx] > 0) {
        floors[order[i].idx] -= 1;
        excess -= 1;
      }
    }
  }
  return floors;
}

export function computeCnDamageAttribution(report) {
  const windowMs = report?.observationEndMs ?? 0;
  const deltas = (report?.deltas ?? []).filter(d => d.trackKey === 'enemyHpDamage');
  const snapshotByHitKey = new Map(
    (report?.snapshots ?? [])
      .filter(s => s.trackKey === 'enemyHpDamage')
      .map(s => [s.hitKey, s]),
  );
  const petByInstanceId = new Map((report?.nativePets?.instances ?? []).map(inst => [inst.instanceId, inst]));
  const petById = new Map((report?.nativePets?.instances ?? []).map(inst => [inst.petId, inst]));

  const explicitCrit = report?.criticalConfiguration;
  let critMode = 'none';
  let seed = null;
  if (explicitCrit && ['none', 'seed', 'expected'].includes(explicitCrit.critMode)) {
    critMode = explicitCrit.critMode;
    seed = critMode === 'seed' && Number.isSafeInteger(explicitCrit.seed) ? explicitCrit.seed : null;
  } else {
    for (const hit of report?.ordinaryCriticalHits ?? []) {
      if (hit.policy === 'expected-critical-reference') {
        critMode = 'expected';
        seed = null;
        break;
      }
      if (Number.isSafeInteger(hit.seed) || hit.reference === 'seeded-hit-identity-reference') {
        critMode = 'seed';
        seed = hit.seed ?? null;
      }
    }
    if (critMode === 'none') {
      for (const snap of snapshotByHitKey.values()) {
        const critStep = snap.calculationTrace?.find(s => s.name === 'ordinary-critical');
        if (critStep?.stepContext?.criticalPolicy === 'expected-critical-reference') {
          critMode = 'expected';
          break;
        }
        if (critStep?.stepContext?.criticalPolicy === 'native-random-sample') {
          critMode = 'seed';
          break;
        }
      }
    }
  }

  const diagnostics = [];
  const hits = [];
  const sourceMap = new Map();
  const providerMap = new Map();
  const actionMap = new Map();

  const ensureSource = heroId => {
    const key = String(heroId);
    if (!sourceMap.has(key)) {
      sourceMap.set(key, {
        heroId,
        body: 0,
        kibo: null,
        total: 0,
        bySkillMap: new Map(),
      });
    }
    return sourceMap.get(key);
  };

  const ensureProvider = ({ providerKey, kind, heroId = null, petId = null, ownerActorId = null }) => {
    if (!providerMap.has(providerKey)) {
      const petFallback = kind === 'kibo' && petId != null ? petById.get(petId) : null;
      providerMap.set(providerKey, {
        providerKey,
        kind,
        heroId,
        petId,
        ownerActorId: ownerActorId ?? petFallback?.ownerActorId ?? null,
        self: 0,
        total: 0,
        sourceTotal: 0,
        received: 0,
        outgoingByHero: new Map(),
      });
    } else if (kind === 'kibo' && ownerActorId && !providerMap.get(providerKey).ownerActorId) {
      providerMap.get(providerKey).ownerActorId = ownerActorId;
    }
    return providerMap.get(providerKey);
  };

  // Seed heroes and deployed pets so empty/0-damage entities still appear cleanly if deployed.
  for (const action of report?.actions ?? []) {
    const hId = normalizeCnHeroId(action.actorId);
    if (hId != null) ensureSource(hId);
  }
  for (const inst of report?.nativePets?.instances ?? []) {
    const hId = normalizeCnHeroId(inst.ownerActorId);
    if (hId != null) {
      const src = ensureSource(hId);
      src.kibo ??= { petId: inst.petId, nativePetInstanceId: inst.instanceId, total: 0 };
    }
  }

  let total = 0;

  for (const delta of deltas) {
    const final = Number.isFinite(delta.delta) ? Math.max(0, Math.round(delta.delta)) : 0;
    const hitKey = delta.hitKey;
    const actionId = delta.actionId ?? null;
    const snap = snapshotByHitKey.get(hitKey);
    const trace = snap?.calculationTrace ?? [];
    const sourceIdentity = delta.sourceIdentity ?? snap?.sourceIdentity ?? null;

    const petInstId = sourceIdentity?.nativePetInstanceId ?? null;
    const petInst = petInstId ? (petByInstanceId.get(petInstId) ?? parseCnPetInstanceId(petInstId)) : null;
    const isKiboHit = Boolean(petInst?.petId != null);
    const ownerActorId = petInst?.ownerActorId ?? delta.actorId ?? null;
    const selfHeroId = normalizeCnHeroId(ownerActorId);
    const selfKey = isKiboHit ? `kibo:${petInst.petId}` : `hero:${selfHeroId}`;

    total += final;

    // Source (aDPS) accumulation
    if (selfHeroId != null) {
      const src = ensureSource(selfHeroId);
      if (isKiboHit) {
        src.kibo ??= { petId: petInst.petId, nativePetInstanceId: petInstId, total: 0 };
        src.kibo.total += final;
      } else {
        src.body += final;
      }
      src.total += final;
      const skillId = delta.skillId ?? snap?.skillId ?? null;
      const skillGroup = classifySkillGroup(skillId, isKiboHit);
      const skillKey = `${skillGroup}|${skillId ?? 'unknown'}`;
      const existingSkill = src.bySkillMap.get(skillKey) ?? { group: skillGroup, skillId, total: 0 };
      existingSkill.total += final;
      src.bySkillMap.set(skillKey, existingSkill);
    }

    const selfProvider = ensureProvider(
      isKiboHit
        ? { providerKey: selfKey, kind: 'kibo', petId: petInst.petId, ownerActorId }
        : { providerKey: selfKey, kind: 'hero', heroId: selfHeroId },
    );
    selfProvider.sourceTotal += final;

    if (!actionMap.has(actionId)) {
      actionMap.set(actionId, {
        actionId,
        total: 0,
        selfTotal: 0,
        hitCount: 0,
        extMap: new Map(),
      });
    }
    const actionAgg = actionMap.get(actionId);
    actionAgg.total += final;
    actionAgg.hitCount += 1;

    // Check shield absorption / HP-settlement mismatch BEFORE early-exiting on final <= 0,
    // so full shield absorption (shieldAbsorbed > 0, final === 0) still records diagnostics.
    const hpSettlement = trace.find(step => step.name === 'hp-settlement');
    const hasShieldAbsorption = Boolean(
      hpSettlement && (
        hpSettlement.shieldAbsorbed > 0 ||
        (Number.isFinite(hpSettlement.damageBeforeAbsorption) && hpSettlement.damageBeforeAbsorption !== final)
      ),
    );
    if (hasShieldAbsorption) {
      diagnostics.push({ hitKey, reason: 'shield-absorbed' });
      selfProvider.self += final;
      actionAgg.selfTotal += final;
      hits.push({ hitKey, actionId, final, selfKey, self: final, ext: [] });
      continue;
    }

    if (final <= 0) {
      hits.push({ hitKey, actionId, final: 0, selfKey, self: 0, ext: [] });
      continue;
    }

    const zeroStep = trace.find(step => step.name === 'source-zero-damage');
    if (zeroStep) {
      selfProvider.self += final;
      actionAgg.selfTotal += final;
      hits.push({ hitKey, actionId, final, selfKey, self: final, ext: [] });
      continue;
    }

    // Fixed / unattributable damage (explicit fixed-damage or trace without any decomposable multiplier steps).
    // Decomposable real/true damage retains native-base-formula / mastery / break steps and continues to decomposition below.
    if (hasFixedOrUnattributableTrace(delta, trace)) {
      diagnostics.push({ hitKey, reason: 'fixed-damage' });
      selfProvider.self += final;
      actionAgg.selfTotal += final;
      hits.push({ hitKey, actionId, final, selfKey, self: final, ext: [] });
      continue;
    }

    const isCritHit = Boolean(delta.critical ?? snap?.critical);
    const activeBuckets = [];
    for (const step of trace) {
      const evaluated = evaluateBucketUAndWeights({ step, selfKey, critMode, isCritHit, diagnostics, hitKey });
      if (evaluated) activeBuckets.push(evaluated);
    }

    const postMinStep = trace.find(step => step.name === 'post-minimum');
    if (activeBuckets.length > 0 && postMinStep && postMinStep.value === 1 && final === 1) {
      diagnostics.push({ hitKey, reason: 'post-minimum-clamped' });
      selfProvider.self += final;
      actionAgg.selfTotal += final;
      hits.push({ hitKey, actionId, final, selfKey, self: final, ext: [] });
      continue;
    }

    if (!activeBuckets.length) {
      selfProvider.self += final;
      actionAgg.selfTotal += final;
      hits.push({ hitKey, actionId, final, selfKey, self: final, ext: [] });
      continue;
    }

    const prodU = activeBuckets.reduce((prod, b) => prod * b.u, 1);
    const sumLogU = activeBuckets.reduce((sum, b) => sum + b.logU, 0);
    if (!(prodU > 1) || !(sumLogU > 0)) {
      selfProvider.self += final;
      actionAgg.selfTotal += final;
      hits.push({ hitKey, actionId, final, selfKey, self: final, ext: [] });
      continue;
    }

    const selfRaw = final / prodU;
    const extRawTotal = final - selfRaw;
    const rawEntries = [{
      isSelf: true,
      raw: selfRaw,
      sortKey: '0|self',
    }];

    for (const bucket of activeBuckets) {
      const bucketShare = extRawTotal * (bucket.logU / sumLogU);
      for (const { input, weight } of bucket.weighted) {
        const share = bucketShare * (weight / bucket.weightSum);
        rawEntries.push({
          isSelf: false,
          raw: share,
          stepKey: bucket.stepKey,
          input,
          sortKey: `1|${input.providerKey}|${input.effectId ?? ''}|${bucket.stepKey}|${input.instanceKey ?? ''}`,
        });
      }
    }

    const rounded = largestRemainderRound(final, rawEntries);
    const hitSelf = rounded[0];
    const hitExt = [];

    selfProvider.self += hitSelf;
    actionAgg.selfTotal += hitSelf;

    for (let i = 1; i < rawEntries.length; i++) {
      const amount = rounded[i];
      if (amount <= 0) continue;
      const { input, stepKey } = rawEntries[i];
      hitExt.push({
        providerKey: input.providerKey,
        effectId: input.effectId ?? null,
        origin: input.origin ?? 'skill',
        stepKey,
        value: amount,
      });

      selfProvider.received += amount;

      const meta = resolveCnProviderMeta({
        providerKey: input.providerKey,
        effectId: input.effectId,
        origin: input.origin,
        petId: input.petId,
        ownerActorId: input.ownerActorId,
      }) ?? { providerKey: input.providerKey, kind: 'hero', heroId: normalizeCnHeroId(input.providerKey), petId: null, ownerActorId: null };

      const provider = ensureProvider(meta);
      const targetHeroKey = String(selfHeroId ?? 'unknown');
      let outGroup = provider.outgoingByHero.get(targetHeroKey);
      if (!outGroup) {
        outGroup = { toHeroId: selfHeroId, total: 0, itemMap: new Map() };
        provider.outgoingByHero.set(targetHeroKey, outGroup);
      }
      outGroup.total += amount;
      const itemKey = `${input.effectId ?? ''}|${input.instanceKey ?? ''}|${input.origin ?? ''}`;
      let item = outGroup.itemMap.get(itemKey);
      if (!item) {
        item = {
          effectId: input.effectId ?? null,
          instanceKey: input.instanceKey ?? null,
          origin: input.origin ?? 'skill',
          petId: input.petId ?? meta.petId ?? null,
          sourceSkillId: input.sourceSkillId ?? null,
          soulessenceId: input.soulessenceId ?? null,
          setId: input.setId ?? null,
          label: input.label ?? input.effectId ?? '未知增益',
          value: 0,
        };
        outGroup.itemMap.set(itemKey, item);
      }
      item.value += amount;

      const actExtKey = `${input.providerKey}|${input.effectId ?? ''}|${input.origin ?? ''}`;
      let actExt = actionAgg.extMap.get(actExtKey);
      if (!actExt) {
        actExt = {
          providerKey: input.providerKey,
          effectId: input.effectId ?? null,
          origin: input.origin ?? 'skill',
          label: input.label ?? input.effectId ?? '未知增益',
          value: 0,
        };
        actionAgg.extMap.set(actExtKey, actExt);
      }
      actExt.value += amount;
    }

    hits.push({ hitKey, actionId, final, selfKey, self: hitSelf, ext: hitExt });
  }

  const bySource = [...sourceMap.values()].map(src => ({
    heroId: src.heroId,
    body: src.body,
    kibo: src.kibo ? { ...src.kibo } : null,
    total: src.total,
    bySkill: [...src.bySkillMap.values()].sort((a, b) => b.total - a.total || (a.skillId ?? 0) - (b.skillId ?? 0)),
  })).sort((a, b) => b.total - a.total || String(a.heroId).localeCompare(String(b.heroId)));

  const byProvider = [...providerMap.values()].map(p => {
    const outgoing = [...p.outgoingByHero.values()].map(g => ({
      toHeroId: g.toHeroId,
      total: g.total,
      items: [...g.itemMap.values()].sort((a, b) => b.value - a.value || String(a.effectId ?? '').localeCompare(String(b.effectId ?? ''))),
    })).sort((a, b) => b.total - a.total || String(a.toHeroId ?? '').localeCompare(String(b.toHeroId ?? '')));
    const outTotal = outgoing.reduce((sum, g) => sum + g.total, 0);
    return {
      providerKey: p.providerKey,
      kind: p.kind,
      heroId: p.heroId,
      petId: p.petId,
      ownerActorId: p.ownerActorId,
      self: p.self,
      total: p.self + outTotal,
      sourceTotal: p.sourceTotal,
      received: p.received,
      outgoing,
    };
  }).sort((a, b) => b.total - a.total || a.providerKey.localeCompare(b.providerKey));

  const byAction = [...actionMap.values()].map(a => ({
    actionId: a.actionId,
    total: a.total,
    selfTotal: a.selfTotal,
    hitCount: a.hitCount,
    extByProvider: [...a.extMap.values()].sort((x, y) => y.value - x.value || x.providerKey.localeCompare(y.providerKey)),
  }));

  const providerSum = byProvider.reduce((sum, p) => sum + p.total, 0);

  return {
    version: 2,
    critMode,
    seed,
    windowMs,
    total,
    bySource,
    byProvider,
    byAction,
    hits,
    diagnostics,
    conservation: {
      providerSum,
      total,
      ok: providerSum === total,
    },
  };
}
