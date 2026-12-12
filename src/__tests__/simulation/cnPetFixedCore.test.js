import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { compareSourceSequencePaths } from '../../domain/actionSourceSequence';
import { compileCnNativeLayerState } from '../../simulation/mechanics/cnNativeLayerState';
import { evaluateCnNativeFormula } from '../../simulation/mechanics/cnNativeFormula';
import fixedPassives from './fixtures/cn3217420FixedPetPassiveSources.json';

let runFixture;
beforeAll(async () => {
  vi.stubEnv('MODE', 'cn-boss-public-beta');
  vi.resetModules();
  ({ runCnPetFixedCoreFixture: runFixture } = await import('./cnPetFixedCoreFixture'));
});
afterAll(() => vi.unstubAllEnvs());

async function report(petId, options) {
  const result = await runFixture({ root: process.cwd(), petId, ...options });
  expect(result.ok, result.error).toBe(true);
  expect(result.pending).toEqual([]);
  return result;
}

const matchingTarget = (result, kind, elementId) => result.targets.filter(
  row => row.kind === kind && row.elementId === elementId,
);
const loadHeroSource = (characterId = 199008) => JSON.parse(readFileSync(new URL(
  `../../data/generated/cn-character-sources/cn-pc-3217420-planning/cnCharacterSource_${characterId}.json`, import.meta.url,
), 'utf8'));

describe('public-beta fixed Pet passives in the Workbench Worker', () => {
  it.each([500069, 500070])('routes %i mask 128 through the Player to matching entities', async petId => {
    const result = await report(petId);
    const modifiers = result.modifiers.filter(row => row.modifiers.some(modifier => modifier.attributeId === 58));
    expect(modifiers.map(row => [row.targetId, row.modifiers[0].valueRaw])).toEqual([
      [`pet:actor-199008:${petId}`, 1400],
    ]);
    expect(result.layers.find(row => row.kind === 'native-player-property-execution')).toMatchObject({
      targetEntityId: 'cn-source-player:actor-199008', elementId: 510130301,
    });
  }, 90000);

  it('reads the owner Player mark instead of local Pet elements for Ghost Sword', async () => {
    const result = await report(500321);
    const sword = result.modifiers.filter(row => row.modifiers.some(modifier => modifier.attributeId === 8));
    expect(sword[0]).toMatchObject({
      timeMs: 8020,
      targetId: 'pet:actor-199008:500321', modifiers: [{ attributeId: 8, valueRaw: 220 }],
    });
    expect(sword.every(row => row.modifiers[0].valueRaw === 220)).toBe(true);
  }, 90000);

  it('counts the ordered Player ledger for a Pet and caps Ghost Sword at ten shared marks', () => {
    const hero = loadHeroSource(), ruby = loadHeroSource(103002);
    const sourceSnapshotId = hero.roster.sourceSnapshotId;
    const scenario = { build: '3217420', sourceSnapshot: { id: sourceSnapshotId }, time: { durationMs: 1000, fps: 60 },
      actors: [{ id: 'owner', characterId: 199008 }, { id: 'front', characterId: 103002 }], enemy: { id: 'target' },
      actions: [{ id: 'apply', actorId: 'front', type: 'skill', skillId: 10300213, startMs: 0, endMs: 1000 }],
    };
    const elements = { 150: 'fire', 250: 'thunder', 350: 'ice', 450: 'dark', 550: 'wood', 650: 'earth', 850: 'water', 950: 'light' };
    const commonMarkGains = Object.entries(elements).slice(0, 5).map(([id, element], index) => ({
      id: `gain-${element}`, element, amount: index === 0 ? 1 : 3, actorId: 'front', actionId: 'apply',
      timeMs: 100, sourceSequencePath: [5, index, 0],
      sourceIdentity: { assetPath: `Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset`, localId: '0' },
    }));
    const formulas = [...new Map([...hero.formulas, ...ruby.formulas].map(row => row.nativeProgram ?? row)
      .map(row => [row.id, row])).values()];
    const objects = [...new Map([...hero.objects, ...ruby.objects].map(row => [row.key, row])).values()];
    const element = objects.find(row => row.source.localId === '0' && row.data.fields.elementConfigId === 103002273);
    const state = compileCnNativeLayerState({
      scenario, bound: { commonMarkGains, nativeConsumePackApplications: [{
        id: 'thunder-use', element, actorId: 'front', actionId: 'apply', controlId: 10300213,
        timeMs: 120, sourceSequencePath: [6, 1], canConsume: true, targetAdmitted: false, randomSample: 10,
        receiverPolicy: 'source-own-executed-targets-reference', selfHeroGrade: 0, sourceHeroGrade: 0,
      }] }, binding: {
        objects, formulas, simpleCommonAcquisition: true, commonMarkAcquisition: true,
        playerControlState: {
          initialActorId: 'front', initial: { controlledSlot: 2 },
          roster: [{ slot: 1, actorId: 'owner', characterId: 199008 }, { slot: 2, actorId: 'front', characterId: 103002 }],
          worldUpdatePhase: 'after-main-before-independent-reference', actionPolicy: 'source-team-controlled-actions-reference',
          requests: [{ id: 'switch-owner', accepted: true, timeMs: 120, sourceActorId: 'front', targetActorId: 'owner',
            after: { controlledSlot: 1 } }],
        },
        nativePetCommands: { instances: new Map([['pet', { ownerActorId: 'owner', source: { sourceTables: { skillsub_logic: [] } } }]]),
          casts: new Map() },
        nativeLayerState: {
          policy: 'declared-empty-source-effect-reference', sourceSnapshotId, actorIds: ['owner', 'front'],
          sourcePlayer: { policy: 'source-team-controlled-player-no-incoming-reference', id: 'player',
            actorIds: ['owner', 'front'], initialElementState: 'declared-empty' },
          sourceConsumePacks: { policy: 'source-shared-common-pack-reference',
            consumptionPolicy: 'source-common-consumption-reference' },
          initialFireCount: 0,
          initialWindCount: 0, initialCommonCounts: Object.fromEntries(Object.values(elements).map(element => [element, 0])),
          updateClock: { policy: 'source-unscaled-grid-reference', stepMs: 20, sourceSnapshotId },
        },
      },
    });
    const { function_2, formulaParamValues: parameters } = fixedPassives[500321].objects.find(
      row => row.data.fields.elementConfigId === 510161602,
    ).data.fields.formulaParams.fields;
    const value = sourceSequencePath => evaluateCnNativeFormula({
      program: formulas.find(formula => formula.id === function_2), parameters,
      resolveProperty: item => state.resolveProperty({
        item, parameters, event: { actorId: 'owner', sourceEntityId: 'pet', timeMs: 100, sourceSequencePath },
      }),
    }).value;
    expect(value([5, 0])).toBe(0);
    expect(value([5, 1])).toBe(220);
    expect(value([5, 4])).toBe(2200);
    expect(value([5, 5])).toBe(2200);
    const thunderCount = sourceSequencePath => state.resolveProperty({
      item: { elementType: 1, targetType: 4, typeInt: -1, prefix: 1, customInt: 250, isFilter: 0 }, parameters,
      event: { actorId: 'owner', sourceEntityId: 'pet', timeMs: 120, sourceSequencePath },
    });
    expect([thunderCount([6, 1]), thunderCount([6, 2]), thunderCount([6, 4])]).toEqual([3, 2, 2]);
  });

  it('adds burn through the actual after-damage roll and retains its committed ticks', async () => {
    const result = await report(500611);
    expect(matchingTarget(result, 'target-dot-apply', 14002)[0]).toMatchObject({ timeMs: 840, after: 1 });
    const hits = result.hits.filter(row => row.sourceIdentity.nativeFixedPetPassive?.skillId === 5101226);
    expect(hits[0]).toMatchObject({ timeMs: 1860, delta: 1, actionId: null, sourceIdentity: {
      elementConfigId: 14002, nativePetInstanceId: 'pet:actor-199008:500611',
      nativeFixedPetPassive: { skillId: 5101226, slot: 102, lineage: [5101226] },
    } });
    expect(hits.every(hit => hit.sourceIdentity.causedByHitKey && hit.sourceIdentity.nativePetCastId)).toBe(true);
  }, 90000);

  it('keeps the curse terminal damage in addition to its last periodic tick', async () => {
    const result = await report(500095);
    const ticks = matchingTarget(result, 'target-time-damage-packet', 14004).filter(row => row.timeMs <= 10720);
    expect(ticks.map(row => [row.timeMs, row.endReason ?? null])).toEqual([
      [2740, null], [4740, null], [6740, null], [8740, null],
      [10720, null], [10720, 'source-lifetime'],
    ]);
    expect(result.hits.filter(row => row.sourceIdentity.elementConfigId === 14004 && row.timeMs <= 10720)
      .map(row => row.delta)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(result.hits.some(row => row.sourceIdentity.elementConfigId === 510131902)).toBe(false);
  }, 90000);

  it('commits Ripping Claw damage and toughness behind each actual source hit without re-entry', async () => {
    const result = await report(500354, { ordinaryCritical: 1, criticalSeed: 1 });
    const extras = result.hits.filter(row => row.sourceIdentity.elementConfigId === 510120402);
    expect(extras.slice(0, 4).map(row => [row.timeMs, row.delta])).toEqual([
      [3300, 10], [3400, 14], [7980, 10], [15880, 14],
    ]);
    const ordinary = new Map(result.hits.filter(row => !row.sourceIdentity.nativeFixedPetPassive).map(row => [row.hitKey, row]));
    for (const extra of extras) {
      expect(ordinary.get(extra.sourceIdentity.causedByHitKey)?.timeMs).toBe(extra.timeMs);
      expect(extra.sourceIdentity.nativeFixedPetPassive.lineage).toEqual([5101204]);
      expect(result.deltas.find(row => row.hitKey === extra.hitKey && row.trackKey === 'enemyToughnessDamage')).toBeDefined();
    }
  }, 90000);

  it('settles Plant Toxin from actual tagged leaves and keeps its nine-layer definition', async () => {
    const result = await report(500896, { ordinaryCritical: 1, criticalSeed: 1 });
    const hits = result.hits.filter(row => row.sourceIdentity.nativeFixedPetPassive?.skillId === 5101515);
    expect(hits.slice(0, 3).map(row => [row.timeMs, row.delta, row.sourceIdentity.elementConfigId])).toEqual([
      [5920, 1, 14001], [6920, 1, 14001], [7920, 2, 14001],
    ]);
    const rolls = result.layers.filter(row => row.elementId === 510151501 && row.kind === 'native-owner-event-trigger');
    expect(rolls.some(row => row.passed === true)).toBe(true);
    expect(rolls.some(row => row.passed === false)).toBe(true);
  }, 90000);

  it('creates Steel Tail bleeding only from actual critical hits and retains the native layers', async () => {
    const result = await report(500129, { ordinaryCritical: 1, criticalSeed: 1 });
    const critical = new Set(result.critical.filter(row => row.critical === true).map(row => row.hitKey));
    const rolls = result.layers.filter(row => row.elementId === 510120601 && row.eventType === 25 && row.passed);
    expect(rolls.length).toBeGreaterThan(0);
    const bleed = result.hits.filter(row => row.sourceIdentity.elementConfigId === 14003);
    expect(bleed[0]).toMatchObject({ timeMs: 5740, delta: 1, sourceIdentity: { nativeFixedPetPassive: { skillId: 5101206 } } });
    expect(bleed.every(row => critical.has(row.sourceIdentity.causedByHitKey))).toBe(true);
    expect(matchingTarget(result, 'target-dot-apply', 14003).map(row => row.after)).toContain(3);
  }, 90000);

  it('keeps Steel Tail tied to discrete criticals and recalculates the Worker non-critical reference', async () => {
    const options = { windowMs: 12000, criticalSeed: 1 };
    const normal = await report(500129, { ...options, ordinaryCritical: 0 });
    const sampled = await report(500129, { ...options, ordinaryCritical: 1 });
    const expected = await report(500129, { ...options, ordinaryCritical: 2 });
    const petCriticals = result => result.critical.filter(row => row.receiverEntityId === 'pet:actor-199008:500129');
    const bleed = result => result.hits.filter(row => row.sourceIdentity.elementConfigId === 14003);
    const callbacks = result => result.layers.filter(row =>
      row.kind === 'native-owner-event-trigger' && row.elementId === 510120601 && row.eventType === 25,
    );

    expect(petCriticals(normal)).toEqual([]);
    expect(callbacks(normal)).toEqual([]);
    expect(bleed(normal)).toEqual([]);
    expect(petCriticals(sampled).filter(row => row.seed === 1 && row.critical)).toHaveLength(5);
    expect(petCriticals(sampled).some(row => row.critical && row.event25Dispatched)).toBe(true);
    expect(callbacks(sampled).length).toBeGreaterThan(0);
    expect(bleed(sampled)).toHaveLength(7);
    expect(petCriticals(expected).length).toBeGreaterThan(0);
    for (const row of petCriticals(expected)) {
      expect(row).toMatchObject({ policy: 'expected-critical-reference', critical: false, event25Dispatched: false });
      expect(row.randomRaw).toBeUndefined();
      expect(row.expectedMultiplier).toBeGreaterThan(1);
    }
    expect(expected.damage).toBeGreaterThan(normal.damage);
    expect(callbacks(expected)).toEqual([]);
    expect(bleed(expected)).toEqual([]);
    expect(sampled.nonCriticalReference).toEqual(normal.nonCriticalReference);
    expect(expected.nonCriticalReference).toEqual(normal.nonCriticalReference);
    expect(normal.nonCriticalReference.total).toBe(normal.damage);
  }, 90000);

  it('keeps Ripping Claw admission independent of the ordinary critical policy', async () => {
    const options = { windowMs: 12000, criticalSeed: 1 };
    const normal = await report(500354, { ...options, ordinaryCritical: 0 });
    const sampled = await report(500354, { ...options, ordinaryCritical: 1 });
    const expected = await report(500354, { ...options, ordinaryCritical: 2 });
    const extras = result => result.hits.filter(row => row.sourceIdentity.elementConfigId === 510120402);
    const extraCriticals = result => {
      const extraIds = new Set(extras(result).map(row => row.hitKey));
      return result.critical.filter(row => extraIds.has(row.hitKey));
    };

    expect(extras(normal).length).toBeGreaterThan(0);
    expect(extraCriticals(normal)).toEqual([]);
    expect(extraCriticals(sampled).some(row => row.seed === 1 && row.critical)).toBe(true);
    expect(extras(expected).map(row => row.hitKey)).toEqual(extras(normal).map(row => row.hitKey));
    expect(extraCriticals(expected)).toHaveLength(extras(expected).length);
    for (const row of extraCriticals(expected)) {
      expect(row).toMatchObject({ policy: 'expected-critical-reference', critical: false, event25Dispatched: false });
      expect(row.randomRaw).toBeUndefined();
      expect(row.expectedMultiplier).toBeGreaterThan(1);
    }
    expect(sampled.nonCriticalReference).toEqual(normal.nonCriticalReference);
    expect(expected.nonCriticalReference).toEqual(normal.nonCriticalReference);
  }, 90000);

  it('executes the original paralysis tick and caps its mercy damage at one remaining HP', async () => {
    const preparePet = source => {
      const pet = structuredClone(source);
      const fields = id => pet.objects.find(row => row.data.fields.elementConfigId === id).data.fields;
      // The preceding ordered-receipt tests use the unmodified selector.
      // Pin this integration case to paralysis to exercise its real children.
      fields(510160401).formulaParams.fields.formulaParamValues[25] = -1;
      fields(510160401).functionParams[25] = -1;
      fields(510160402).triggerDataList = fields(510160402).triggerDataList.slice(3);
      return pet;
    };
    const options = { preparePet, ordinaryCritical: 1, criticalSeed: 1 };
    const result = await report(500220, options);
    expect(matchingTarget(result, 'target-buff-apply', 600075).map(row => row.timeMs)).toContain(7900);
    expect(matchingTarget(result, 'target-specific-immunity', 600074)).toContainEqual(
      expect.objectContaining({ timeMs: 7900, filteredElementIds: [600073] }),
    );
    const tick = result.hits.find(row => row.sourceIdentity.elementConfigId === 600071);
    expect(tick).toMatchObject({ timeMs: 10920, actionId: null,
      sourceIdentity: { nativeFixedPetPassive: { skillId: 5101604 } } });
    expect(tick.delta).toBeGreaterThan(0);
    const hpDeltas = result.deltas.filter(row => row.trackKey === 'enemyHpDamage');
    const before = hpDeltas.slice(0, hpDeltas.findIndex(row => row.hitKey === tick.hitKey)).reduce((sum, row) => sum + row.delta, 0);
    const lowHp = await report(500220, { ...options, enemyHp: before + 1 });
    expect(lowHp.hits.find(row => row.hitKey === tick.hitKey)?.delta).toBe(0);
  }, 90000);

  it('uses Pet ATK at the first innate level and preserves both recipients’ full-health overflow', async () => {
    const result = await report(500365);
    const healing = result.healing.filter(row => row.elementId === 510140302);
    expect(healing.map(row => row.targetEntityId ?? row.actorId).sort()).toEqual([
      'actor-199008', 'pet:actor-199008:500365',
    ]);
    for (const row of healing) {
      expect(row).toMatchObject({ timeMs: 14300, appliedHealing: 0, overHeal: 4,
        nativePetHealingInstanceId: 'pet:actor-199008:500365',
      });
      expect(row.formula.value).toBeCloseTo(result.pet.attack * 0.27, 5);
    }
  }, 90000);

  it('applies the signed Frost King property, enters freeze once, then applies the actual thaw leaf', async () => {
    const result = await report(500871, { windowMs: 38000 });
    const reductions = result.modifiers.flatMap(row => row.modifiers).filter(row => row.attributeId === 66);
    expect(reductions.length).toBeGreaterThan(0);
    expect(reductions.every(row => row.valueRaw <= -270)).toBe(true);
    expect(matchingTarget(result, 'target-control-reference', 520201029).map(row => row.timeMs)).toEqual([2040, 32620]);
    expect(matchingTarget(result, 'target-buff-apply', 520201030).map(row => row.timeMs)).toEqual([2040, 32620]);
    const thaws = result.hits.filter(row => row.sourceIdentity.elementConfigId === 600060);
    expect(thaws.map(row => [row.timeMs, row.delta, row.sourceIdentity.nativeFixedPetPassive.skillId]))
      .toEqual([[4060, 0, 5101643], [34640, 0, 5101643]]);
  }, 90000);
});

function compileOrderedPetReceipts(petId, skillId, { starts = 0, stop = false, seed = 12345 } = {}) {
  const hero = loadHeroSource(), sourceSnapshotId = hero.roster.sourceSnapshotId;
  const pet = JSON.parse(readFileSync(new URL(
    `../../data/generated/cn-pet-sources/cn-pc-3217420-planning/pet-source-${petId}.json`, import.meta.url,
  ), 'utf8'));
  const overlay = fixedPassives[petId], passive = overlay.linkedSkills.find(row => row.skillId === skillId);
  const objects = [...new Map([...hero.objects, ...pet.objects, ...overlay.objects]
    .map(row => [`${row.source.assetPath}|${row.source.localId}`, row])).values()];
  const id = 'pet:owner', castId = `fixed-passive:${skillId}`;
  const nativeTriggerApplications = objects.filter(row => [510160401, 520174001, 520174013, 520174018, 520174019, 520174020]
    .includes(row.data.fields.elementConfigId) && overlay.objects.includes(row)).map((element, index) => ({
    id: `${castId}:${index}`, element, actorId: 'owner', actionId: null, timeMs: 0,
    sourceSequencePath: [0, 0, index], nativePetInstanceId: id, nativePetCastId: castId, nativeSkillId: skillId,
    nativePetPassive: true,
    selfEntityId: id, sourceEntityId: id, targetEntityId: id, receiverPolicy: 'source-pet-direct-own-reference',
    sourceKey: `${element.source.assetPath}|${element.source.localId}`, randomSample: 10,
    fixedBattleReference: { battleActive: true, policy: 'fixed-target-living-source-battle-reference',
      targetId: 'target', sourceActorIds: ['owner'] },
  }));
  // Feed the actual slot-2 tag into the lower world at short intervals so
  // each stage can be observed within the 16 s lifetime.
  const slot = pet.slots[2], skillTag = pet.sourceTables.skillsub_logic.find(row => row.skillId === slot.skillId).skillTag;
  const receipts = Array.from({ length: starts }, (_, index) => ({
    kind: 'native-pet-skill-start', id: `start-${index}`, nativePetCastId: `cast-${index}`, nativePetInstanceId: id,
    actorId: 'owner', skillId: slot.skillId, sourceTag: skillTag, slot: 2,
    timeMs: 1000 + index * 400, sourceSequencePath: [50 + index * 20, 5],
  }));
  const stoppingCastId = 'ordinary-slot-2';
  const stoppingPosition = [270, 5];
  return compileCnNativeLayerState({
    scenario: {
      build: '3217420', sourceSnapshot: { id: sourceSnapshotId }, time: { durationMs: 6000, fps: 60 },
      sourceProject: { metadata: { cnBossScenario: { enemyAttacks: false, enemyMoves: false, defaultHit: true } } },
      actors: [{ id: 'owner', characterId: 199008 }], enemy: { id: 'target' }, actions: [],
    },
    bound: { nativeTriggerApplications },
    binding: {
      objects, formulas: hero.formulas.map(row => row.nativeProgram ?? row),
      randomSource: { policy: 'seeded-reference', seed },
      nativePetCommands: {
        instances: new Map([[id, { id, ownerActorId: 'owner',
          source: { ...pet, alternateForms: overlay.formSources ?? pet.alternateForms }, panel: new Map([[229, 1000]]) }]]),
        casts: new Map([
          [castId, { passive: true, skillId, slot: passive.slot }],
          [stoppingCastId, { sourceLockTargetId: 'target' }],
        ]),
        receipts,
        stops: stop ? [{ id: 'ordinary-stop', eventType: 6, nativePetCastId: stoppingCastId, eventEntityId: id,
          actorId: 'owner', skillId: slot.skillId, skillTags: [Number(skillTag)], slot: 2,
          timeMs: 5400, sourceSequencePath: stoppingPosition }] : [],
      },
      nativeLayerState: {
        policy: 'declared-empty-source-effect-reference', sourceSnapshotId, actorIds: ['owner'],
        actorSourceEvents: { policy: 'source-owner-element-and-damage-reference' },
        updateClock: { policy: 'source-unscaled-grid-reference', sourceSnapshotId, stepMs: 20 },
      },
    },
  });
}

describe('Bond stage transitions on an ordered Pet receipt stream', () => {
  it('reports each Bond acquisition once on the real 500609 Worker axis', async () => {
    const result = await report(500609, { windowMs: 24000, ordinaryCritical: 0 });
    const acquisitions = result.layers.filter(row => row.kind === 'native-element-get-event');
    expect(new Set(acquisitions.map(row => row.id)).size).toBe(acquisitions.length);
    expect(acquisitions.filter(row => row.timeMs === 0 && row.holderEntityId === 'pet:actor-199008:500609')
      .map(row => row.elementId)).toEqual([520174004, 520174009]);
  }, 90000);

  it.each([[500609, 520190, 50060901], [500610, 520189, 50061001], [500611, 520174, 50061101], [500640, 520174, 50061101]])(
    'resolves %i stage markers and retains the real form skill %i → %i', (petId, skillId, targetSkillId) => {
      const state = compileOrderedPetReceipts(petId, skillId, { starts: 10 });
      expect(state.unhandled).toEqual([]);
      const requests = state.journal.filter(row => row.kind === 'native-pet-skill-form-request');
      const bondBuffIds = [520174004, 520174009, 520174010, 520174011, 520174012];
      const acquisitions = state.journal.filter(row =>
        row.kind === 'native-element-get-event' && bondBuffIds.includes(row.elementId),
      );
      const applications = state.buffCommands.filter(command => command.operation === 'apply' &&
        bondBuffIds.some(id => command.sourceIdentity.asset.endsWith(`/ast_${id}.asset`)),
      );
      const acquisitionsById = new Map(acquisitions.map(receipt => [receipt.id, receipt]));
      expect(acquisitionsById.size).toBe(acquisitions.length);
      expect(acquisitionsById.size).toBe(applications.length);
      for (const command of applications) {
        const receipt = acquisitionsById.get(`${command.id}:after-get`);
        expect(receipt).toMatchObject({
          timeMs: command.timeMs, holderEntityId: command.targetId, sourceActorId: 'pet:owner',
        });
        expect(receipt.sourceSequencePath.slice(0, -1)).toEqual(command.sourceSequencePath);
      }

      for (const holder of ['pet:owner', 'owner']) {
        const forHolder = acquisitions.filter(receipt => receipt.holderEntityId === holder);
        expect(forHolder.filter(receipt => receipt.elementId === 520174004).map(receipt => receipt.timeMs))
          .toEqual(Array.from({ length: 10 }, (_, index) => 1000 + index * 400));
        const oldLayers = state.commands.filter(command => command.targetId === holder &&
          command.operation === 'remove' && command.sourceIdentity.dispelAsset);
        const removalOf = (elementId, dispelId) => oldLayers.filter(command =>
          command.sourceIdentity.asset.endsWith(`/ast_${elementId}.asset`) &&
          command.sourceIdentity.dispelAsset.endsWith(`/ast_${dispelId}.asset`),
        );
        expect(removalOf(520174009, 520174015).map(command => command.timeMs)).toEqual([2200, 2600, 3000, 3400]);
        const previousStageRemovals = removalOf(520174010, 520174016);
        expect(previousStageRemovals.map(command => command.timeMs)).toEqual([3400]);
        const thirdStage = forHolder.find(receipt => receipt.elementId === 520174011);
        expect(thirdStage.timeMs).toBe(3400);
        expect(compareSourceSequencePaths(previousStageRemovals[0].sourceSequencePath, thirdStage.sourceSequencePath))
          .toBeLessThan(0);
      }

      const finalStage = acquisitions.filter(receipt => receipt.elementId === 520174012);
      expect(finalStage.map(receipt => [receipt.timeMs, receipt.holderEntityId]))
        .toEqual([[4200, 'pet:owner'], [4200, 'owner']]);
      expect(requests).toMatchObject([{ targetSkillId, formIndex: 1, durationMs: 16000, nativePetInstanceId: 'pet:owner' }]);
      const request = requests[0];
      if (petId === 500609) {
        expect(request).toMatchObject({ elementId: 520174027, timeMs: 4200, causeEventId: finalStage[0].id });
        expect(compareSourceSequencePaths(finalStage[0].sourceSequencePath, request.sourceSequencePath)).toBeLessThan(0);
      } else {
        expect(request.timeMs).toBe(4600);
      }
      if (petId === 500640) {
        expect(request).toMatchObject({ targetSlot: null, formAvailable: false });
        expect(state.petSkillIndexRequests).toEqual([]);
      } else {
        expect(request).toMatchObject({ targetSlot: 206, formAvailable: true });
        expect(state.petSkillIndexRequests).toEqual(requests);
      }
    },
  );
});

describe('Chaos Nebula random source order and branch admission', () => {
  it.each([[12804, 9607, 14003], [12800, 17234, 14001], [12805, 25108, 14005], [12801, 38047, 600075]])(
    'seed %i takes the authored weighted branch %i → %i on an ordinary Pet stop', (seed, randomSample, elementId) => {
      const state = compileOrderedPetReceipts(500220, 5101604, { stop: true, seed });
      expect(state.unhandled).toEqual([]);
      const receipt = state.journal.find(row => row.kind === 'native-pet-fixed-target-selection');
      expect(receipt).toMatchObject({ randomSample, elementIds: [elementId], slot: 101,
        nativePetInstanceId: 'pet:owner', targetEntityId: 'target',
        candidates: [14003, 14001, 14005, 600075].map(id => ({ weight: 10000, elementIds: [id] })),
      });
      expect(state.triggeredTargetEvents[0].targetElements[0].elementId).toBe(elementId);
    },
  );

  it('rejects a sample exactly equal to the native Z threshold', () => {
    const state = compileOrderedPetReceipts(500220, 5101604, { stop: true, seed: 12960 });
    expect(state.journal.find(row => row.kind === 'native-pet-skill-trigger' && row.elementId === 510160401))
      .toMatchObject({ passed: false, reason: 'condition' });
    expect(state.triggeredTargetEvents).toEqual([]);
  });
});
