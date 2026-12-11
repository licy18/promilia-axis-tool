import { describe, expect, it } from 'vitest';
import { computeCnDamageAttribution } from '../../simulation/projection/cnDamageAttribution';

describe('cnDamageAttribution v2 conservative aDPS/rDPS projection', () => {
  it('attributes common marks to applier hero (no standalone mark row), kibo passives on owner to standalone kibo row, and abyss env to abyss row with exact conservation', () => {
    // Hit 1: hero 101010 hit = 1000 final
    // - ATK base 1000, kibo 500933 (owned by actor-101010!) gives +20% ATK (2000 bp) -> u_atk = 1.2
    // - General base 0, common mark applied by hero 109002 gives +25% damageUp (2500 bp) and abyss 34870 gives +25% (2500 bp) -> u_gen = 1.5
    // Hit 2: kibo 500933 own hit = 500 final (no external buffs)
    const report = {
      observationEndMs: 30000,
      actions: [
        { id: 'a-1', actorId: 'actor-101010', skillId: 10101012, startMs: 0 },
        { id: 'a-2', actorId: 'actor-109002', skillId: 10900212, startMs: 100 },
      ],
      nativePets: {
        instances: [
          { instanceId: 'pet:actor-101010:500933', ownerActorId: 'actor-101010', petId: 500933, name: '浮云' },
        ],
      },
      deltas: [
        { hitKey: 'h-hero-1', actionId: 'a-1', actorId: 'actor-101010', timeMs: 200, trackKey: 'enemyHpDamage', delta: 1000, skillId: 10101012, critical: false },
        { hitKey: 'h-kibo-1', actionId: null, actorId: 'actor-101010', timeMs: 400, trackKey: 'enemyHpDamage', delta: 500, skillId: 50093301, critical: false, sourceIdentity: { nativePetInstanceId: 'pet:actor-101010:500933' } },
      ],
      snapshots: [
        {
          hitKey: 'h-hero-1',
          actionId: 'a-1',
          actorId: 'actor-101010',
          timeMs: 200,
          trackKey: 'enemyHpDamage',
          critical: false,
          calculationTrace: [
            {
              name: 'native-base-formula',
              value: 1200,
              stepContext: { stat: 'attack', attributeId: 1, baseValue: 1000, fullValue: 1200 },
              bucketInputs: [
                {
                  instanceKey: 'actor|actor-101010|cn-pet-passive:500933',
                  providerKey: 'kibo:500933',
                  effectId: 'cn-pet-passive:500933:atk',
                  origin: 'kibo-passive',
                  bucket: 'dynamicPercent',
                  attributeId: 1,
                  value: 2000,
                  side: 'attacker',
                  label: '浮云加攻',
                  petId: 500933,
                  ownerActorId: 'actor-101010',
                },
              ],
            },
            {
              name: 'general',
              value: 1800,
              stepContext: { baseDamageUp: 0, effectiveDamageUp: 0.5, baseDamageDown: 0, effectiveDamageDown: 0 },
              bucketInputs: [
                {
                  instanceKey: 'actor|actor-101010|cn-mark:fire:holding',
                  providerKey: 'hero:109002',
                  effectId: 'cn-mark:fire:holding',
                  origin: 'mark',
                  bucket: 'dynamicExtra',
                  attributeId: 21,
                  value: 2500,
                  side: 'attacker',
                  label: '火印记',
                },
                {
                  instanceKey: 'actor|actor-101010|abyss:17001301',
                  providerKey: 'abyss:34870',
                  effectId: 'abyss:17001301',
                  origin: 'abyss-entry',
                  bucket: 'dynamicExtra',
                  attributeId: 21,
                  value: 2500,
                  side: 'attacker',
                  label: '深渊祝福',
                },
              ],
            },
          ],
        },
        {
          hitKey: 'h-kibo-1',
          actionId: null,
          actorId: 'actor-101010',
          timeMs: 400,
          trackKey: 'enemyHpDamage',
          critical: false,
          sourceIdentity: { nativePetInstanceId: 'pet:actor-101010:500933' },
          calculationTrace: [
            { name: 'native-base-formula', value: 500, bucketInputs: [] },
          ],
        },
      ],
    };

    const attr = computeCnDamageAttribution(report);
    expect(attr.version).toBe(2);
    expect(attr.critMode).toBe('none');
    expect(attr.total).toBe(1500);
    expect(attr.conservation).toEqual({ providerSum: 1500, total: 1500, ok: true });

    // No standalone mark provider row allowed!
    expect(attr.byProvider.some(p => p.providerKey.startsWith('mark:'))).toBe(false);

    // Kibo 500933 is its own provider row with ownerActorId metadata and gets credit even for buffing its own owner
    const kiboRow = attr.byProvider.find(p => p.providerKey === 'kibo:500933');
    expect(kiboRow).toBeTruthy();
    expect(kiboRow.kind).toBe('kibo');
    expect(kiboRow.petId).toBe(500933);
    expect(kiboRow.ownerActorId).toBe('actor-101010');
    expect(kiboRow.self).toBe(500);
    expect(kiboRow.outgoing).toHaveLength(1);
    expect(kiboRow.outgoing[0].toHeroId).toBe(101010);
    expect(kiboRow.outgoing[0].total).toBeGreaterThan(0);
    expect(kiboRow.total).toBe(kiboRow.self + kiboRow.outgoing[0].total);

    // Hero 109002 received mark credit with origin='mark'
    const markApplier = attr.byProvider.find(p => p.providerKey === 'hero:109002');
    expect(markApplier).toBeTruthy();
    expect(markApplier.self).toBe(0);
    expect(markApplier.outgoing[0].items[0]).toMatchObject({
      effectId: 'cn-mark:fire:holding',
      origin: 'mark',
    });

    // Abyss env row
    const abyssRow = attr.byProvider.find(p => p.providerKey === 'abyss:34870');
    expect(abyssRow).toBeTruthy();
    expect(abyssRow.kind).toBe('abyss');
    expect(abyssRow.total).toBe(markApplier.total); // equal 2500bp weight in general bucket

    // Exact log-proportional check on Hit 1: prodU = 1.2 * 1.5 = 1.8 -> S_raw = 1000 / 1.8 = 555.555...
    const hit1 = attr.hits.find(h => h.hitKey === 'h-hero-1');
    const sumHit1 = hit1.self + hit1.ext.reduce((s, e) => s + e.value, 0);
    expect(sumHit1).toBe(1000);
    expect(hit1.self).toBeGreaterThanOrEqual(555);
    expect(hit1.self).toBeLessThanOrEqual(556);

    // bySource groups hero body + kibo cleanly
    const src101010 = attr.bySource.find(s => s.heroId === 101010);
    expect(src101010.body).toBe(1000);
    expect(src101010.kibo).toEqual({ petId: 500933, nativePetInstanceId: 'pet:actor-101010:500933', total: 500 });
    expect(src101010.total).toBe(1500);
  });

  it('records mark-missing-applier diagnostic and retains damage on self when common mark has no sourceActorId', () => {
    const report = {
      observationEndMs: 10000,
      actions: [{ id: 'a-1', actorId: 'actor-101010', skillId: 10101012, startMs: 0 }],
      deltas: [{ hitKey: 'h-1', actionId: 'a-1', actorId: 'actor-101010', timeMs: 100, trackKey: 'enemyHpDamage', delta: 333, skillId: 10101012 }],
      snapshots: [{
        hitKey: 'h-1',
        actionId: 'a-1',
        actorId: 'actor-101010',
        timeMs: 100,
        trackKey: 'enemyHpDamage',
        calculationTrace: [{
          name: 'general',
          value: 333,
          stepContext: { baseDamageUp: 0, effectiveDamageUp: 0.2, baseDamageDown: 0, effectiveDamageDown: 0 },
          bucketInputs: [{
            instanceKey: 'actor|actor-101010|cn-mark:wind:holding',
            providerKey: null,
            effectId: 'cn-mark:wind:holding',
            origin: 'mark',
            bucket: 'dynamicExtra',
            attributeId: 21,
            value: 2000,
            side: 'attacker',
          }],
        }],
      }],
    };
    const attr = computeCnDamageAttribution(report);
    expect(attr.diagnostics).toContainEqual({ hitKey: 'h-1', reason: 'mark-missing-applier' });
    expect(attr.hits[0].self).toBe(333);
    expect(attr.hits[0].ext).toEqual([]);
    expect(attr.conservation).toEqual({ providerSum: 333, total: 333, ok: true });
  });

  it('splits expected-critical CR/CD weights accurately (including CR overcap clamp), respects seed-crit CR-on-self, and handles shield absorption diagnostic', () => {
    // Expected crit: base CR 0.90 + ext CR +0.30 (overcaps to 1.00, so effective CR gain = 0.10), base CD 1.50 + ext CD +0.50 -> eff CD 2.00
    // fullMult = 1 + 1.0 * (2.0 - 1) = 2.0; selfMult = 1 + 0.9 * (1.5 - 1) = 1.45; u = 2.0 / 1.45
    // CR weight = 0.10 * (2.0 - 1) = 0.10; CD weight = 0.50 * 1.0 = 0.50 -> CD gets 5x CR share!
    const expectedReport = {
      observationEndMs: 10000,
      ordinaryCriticalHits: [{ policy: 'expected-critical-reference', hitKey: 'h-exp' }],
      deltas: [
        { hitKey: 'h-exp', actionId: 'a-1', actorId: 'actor-101010', timeMs: 100, trackKey: 'enemyHpDamage', delta: 2000, skillId: 10101012, critical: false },
        { hitKey: 'h-shield', actionId: 'a-1', actorId: 'actor-101010', timeMs: 200, trackKey: 'enemyHpDamage', delta: 400, skillId: 10101012, critical: false },
      ],
      snapshots: [
        {
          hitKey: 'h-exp',
          actionId: 'a-1',
          actorId: 'actor-101010',
          timeMs: 100,
          trackKey: 'enemyHpDamage',
          critical: false,
          calculationTrace: [{
            name: 'ordinary-critical',
            value: 2000,
            stepContext: {
              criticalPolicy: 'expected-critical-reference',
              critical: false,
              baseCriticalChance: 0.9,
              rawCriticalChance: 1.2,
              effectiveCriticalChance: 1.0,
              baseCriticalDamage: 1.5,
              effectiveCriticalDamage: 2.0,
              baseCriticalDamageReduction: 0,
              effectiveCriticalDamageReduction: 0,
            },
            bucketInputs: [
              { instanceKey: 'cr', providerKey: 'hero:109002', effectId: 'buff-cr', origin: 'skill', bucket: 'dynamicExtra', attributeId: 7, value: 3000, side: 'attacker', label: '暴击率+30%' },
              { instanceKey: 'cd', providerKey: 'hero:108002', effectId: 'buff-cd', origin: 'skill', bucket: 'dynamicExtra', attributeId: 8, value: 5000, side: 'attacker', label: '暴伤+50%' },
            ],
          }],
        },
        {
          hitKey: 'h-shield',
          actionId: 'a-1',
          actorId: 'actor-101010',
          timeMs: 200,
          trackKey: 'enemyHpDamage',
          critical: false,
          calculationTrace: [
            { name: 'general', value: 1000, stepContext: { baseDamageUp: 0, effectiveDamageUp: 0.5, baseDamageDown: 0, effectiveDamageDown: 0 }, bucketInputs: [{ instanceKey: 'g', providerKey: 'hero:109002', effectId: 'buff-dmg', origin: 'skill', bucket: 'dynamicExtra', attributeId: 21, value: 5000, side: 'attacker' }] },
            { name: 'hp-settlement', damageBeforeAbsorption: 1000, value: 400, shieldAbsorbed: 600 },
          ],
        },
      ],
    };

    const attr = computeCnDamageAttribution(expectedReport);
    expect(attr.critMode).toBe('expected');
    expect(attr.conservation).toEqual({ providerSum: 2400, total: 2400, ok: true });
    const expHit = attr.hits.find(h => h.hitKey === 'h-exp');
    expect(expHit.self).toBe(1450); // exact: 2000 / (2.0 / 1.45) = 1450
    const crShare = expHit.ext.find(e => e.providerKey === 'hero:109002').value;
    const cdShare = expHit.ext.find(e => e.providerKey === 'hero:108002').value;
    expect(crShare + cdShare).toBe(550);
    // 550 * (0.1 / 0.6) = 91.67 -> 92; 550 * (0.5 / 0.6) = 458.33 -> 458
    expect(crShare).toBe(92);
    expect(cdShare).toBe(458);

    // Shield-absorbed hit stayed on self with diagnostic
    expect(attr.diagnostics).toContainEqual({ hitKey: 'h-shield', reason: 'shield-absorbed' });
    const shieldHit = attr.hits.find(h => h.hitKey === 'h-shield');
    expect(shieldHit.self).toBe(400);
    expect(shieldHit.ext).toEqual([]);

    // Seed crit mode: non-crit hit gives 0 crit credit; crit hit leaves CR on self and credits CD
    const seedReport = {
      observationEndMs: 10000,
      ordinaryCriticalHits: [{ seed: 12345, hitKey: 'h-seed-crit', critical: true }],
      deltas: [
        { hitKey: 'h-seed-miss', actionId: 'a-1', actorId: 'actor-101010', timeMs: 100, trackKey: 'enemyHpDamage', delta: 1000, critical: false },
        { hitKey: 'h-seed-crit', actionId: 'a-1', actorId: 'actor-101010', timeMs: 200, trackKey: 'enemyHpDamage', delta: 2000, critical: true },
      ],
      snapshots: [
        {
          hitKey: 'h-seed-miss',
          actionId: 'a-1',
          actorId: 'actor-101010',
          timeMs: 100,
          trackKey: 'enemyHpDamage',
          critical: false,
          calculationTrace: [{
            name: 'ordinary-critical',
            value: 1000,
            stepContext: { criticalPolicy: 'native-random-sample', critical: false, effectiveCriticalChance: 0.8, effectiveCriticalDamage: 2.0, effectiveCriticalDamageReduction: 0 },
            bucketInputs: [
              { instanceKey: 'cr', providerKey: 'hero:109002', effectId: 'buff-cr', origin: 'skill', bucket: 'dynamicExtra', attributeId: 7, value: 3000, side: 'attacker' },
              { instanceKey: 'cd', providerKey: 'hero:108002', effectId: 'buff-cd', origin: 'skill', bucket: 'dynamicExtra', attributeId: 8, value: 5000, side: 'attacker' },
            ],
          }],
        },
        {
          hitKey: 'h-seed-crit',
          actionId: 'a-1',
          actorId: 'actor-101010',
          timeMs: 200,
          trackKey: 'enemyHpDamage',
          critical: true,
          calculationTrace: [{
            name: 'ordinary-critical',
            value: 2000,
            stepContext: { criticalPolicy: 'native-random-sample', critical: true, effectiveCriticalChance: 0.8, effectiveCriticalDamage: 2.0, effectiveCriticalDamageReduction: 0 },
            bucketInputs: [
              { instanceKey: 'cr', providerKey: 'hero:109002', effectId: 'buff-cr', origin: 'skill', bucket: 'dynamicExtra', attributeId: 7, value: 3000, side: 'attacker' },
              { instanceKey: 'cd', providerKey: 'hero:108002', effectId: 'buff-cd', origin: 'skill', bucket: 'dynamicExtra', attributeId: 8, value: 5000, side: 'attacker' },
            ],
          }],
        },
      ],
    };
    const seedAttr = computeCnDamageAttribution(seedReport);
    expect(seedAttr.critMode).toBe('seed');
    expect(seedAttr.seed).toBe(12345);
    expect(seedAttr.conservation).toEqual({ providerSum: 3000, total: 3000, ok: true });
    expect(seedAttr.hits.find(h => h.hitKey === 'h-seed-miss').ext).toEqual([]);
    const seedCritHit = seedAttr.hits.find(h => h.hitKey === 'h-seed-crit');
    expect(seedCritHit.self).toBe(1500);
    expect(seedCritHit.ext).toHaveLength(1);
    expect(seedCritHit.ext[0]).toMatchObject({ providerKey: 'hero:108002', value: 500 });
  });

  it('records shield-absorbed diagnostics even on full shield absorption (final=0), flags fixed damage without misclassifying decomposable real damage', () => {
    const report = {
      observationEndMs: 13000,
      actions: [{ id: 'a-1', actorId: 'actor-101010', skillId: 10101012, startMs: 0 }],
      deltas: [
        // Full shield absorption: damageBeforeAbsorption=277, shieldAbsorbed=277, value=0 -> final=0
        { hitKey: 'h-full-shield', actionId: 'a-1', actorId: 'actor-101010', timeMs: 100, trackKey: 'enemyHpDamage', delta: 0, skillId: 10101012 },
        // Fixed damage with no multiplier steps -> fixed-damage diagnostic, retained on self
        { hitKey: 'h-fixed', actionId: 'a-1', actorId: 'actor-101010', timeMs: 200, trackKey: 'enemyHpDamage', delta: 500, skillId: 10101012, sourceKind: 'fixed-damage' },
        // Decomposable real/true damage (base-minimum + mastery with external mastery buff) -> must decompose, NOT flag fixed-damage
        { hitKey: 'h-real', actionId: 'a-1', actorId: 'actor-101010', timeMs: 300, trackKey: 'enemyHpDamage', delta: 1500, skillId: 10101012 },
      ],
      snapshots: [
        {
          hitKey: 'h-full-shield',
          actionId: 'a-1',
          actorId: 'actor-101010',
          timeMs: 100,
          trackKey: 'enemyHpDamage',
          calculationTrace: [
            { name: 'native-base-formula', value: 277 },
            { name: 'hp-settlement', damageBeforeAbsorption: 277, value: 0, shieldAbsorbed: 277 },
          ],
        },
        {
          hitKey: 'h-fixed',
          actionId: 'a-1',
          actorId: 'actor-101010',
          timeMs: 200,
          trackKey: 'enemyHpDamage',
          calculationTrace: [{ name: 'fixed-damage', value: 500 }],
        },
        {
          hitKey: 'h-real',
          actionId: 'a-1',
          actorId: 'actor-101010',
          timeMs: 300,
          trackKey: 'enemyHpDamage',
          calculationTrace: [
            { name: 'base-minimum', value: 1000 },
            {
              name: 'mastery',
              value: 1500,
              stepContext: { masteryDivisor: 100, baseMastery: 0, effectiveMastery: 50 },
              bucketInputs: [{
                instanceKey: 'actor|actor-101010|buff-mastery',
                providerKey: 'hero:109002',
                effectId: 'buff-mastery',
                origin: 'skill',
                bucket: 'dynamicExtra',
                attributeId: 229,
                value: 50,
                side: 'attacker',
                label: '精通+50',
              }],
            },
          ],
        },
      ],
    };

    const result = computeCnDamageAttribution(report);
    expect(result.conservation).toEqual({ providerSum: 2000, total: 2000, ok: true });
    expect(result.diagnostics).toContainEqual({ hitKey: 'h-full-shield', reason: 'shield-absorbed' });
    expect(result.diagnostics).toContainEqual({ hitKey: 'h-fixed', reason: 'fixed-damage' });
    expect(result.diagnostics.some(d => d.hitKey === 'h-real')).toBe(false);

    const fixedHit = result.hits.find(h => h.hitKey === 'h-fixed');
    expect(fixedHit).toMatchObject({ final: 500, self: 500, ext: [] });

    const realHit = result.hits.find(h => h.hitKey === 'h-real');
    expect(realHit.self).toBe(1000);
    expect(realHit.ext).toHaveLength(1);
    expect(realHit.ext[0]).toMatchObject({ providerKey: 'hero:109002', value: 500 });
  });
});
