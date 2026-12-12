import { afterAll, beforeAll, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildCnAgentSearch } from '../../../scripts/run-cn-agent-search.mjs';

const execute = promisify(execFile);
const root = fileURLToPath(new URL('../../../', import.meta.url));
let built;

beforeAll(async () => {
  built = await buildCnAgentSearch(undefined, 'src/__tests__/domain/cnRubyGradeFixture.js');
}, 30000);
afterAll(async () => { await built?.cleanup(); });

async function run(grade, variant) {
  const response = await execute(process.execPath, [built.entry, root, String(grade), variant], { timeout: 110000 });
  const result = JSON.parse(response.stdout);
  if (variant !== 'threshold') expect(result.ok, result.error).toBe(true);
  return result;
}

const bursts = result => result.layers.filter(row => row.kind === 'native-accumulated-consume');
const consumedBuffs = (result, elementId) => result.buffs
  .filter(row => row.id.startsWith('grade-initial:') && row.effectId.endsWith(`ast_${elementId}.asset|0`));

it('uses the actual stack delta, ignores an inactive holder and discharges each threshold in a burst', async () => {
  const rows = await run(1, 'threshold');
  expect(rows.slice(0, 2)).toEqual(Array(2).fill({ counted: false, triggered: false, totalCount: 0, credit: 0 }));
  expect(rows.slice(2)).toEqual([
    { counted: true, triggered: true, triggerCount: 3, consumedCount: 3, totalCount: 3, credit: 0 },
    { counted: true, triggered: true, triggerCount: 1, consumedCount: 1, totalCount: 4, credit: 0 },
  ]);
});

it('applies all four slot changes, the independent marker and the critical damage after a real fire consumption', async () => {
  const [zero, one, six] = await Promise.all([0, 1, 6].map(grade => run(grade, 'normal')));
  expect([zero.damage, one.damage, six.damage]).toEqual([5112, 5603, 7278]);
  expect(bursts(zero)).toEqual([]);
  expect(zero.actions.find(row => row.id === 'ruby-normal').skillId).toBe(10300201);
  for (const result of [one, six]) {
    expect(result.packs).toMatchObject([{ actionId: 'ruby-e', elementId: 103002277, selectedElementId: 150, consumedCount: 1 }]);
    expect(bursts(result)).toMatchObject([{ elementId: 103002422, timeMs: 6620, consumedCount: 1, triggerCount: 1,
      totalCount: 1, credit: 0, consumingActionId: 'ruby-e' }]);
    const slots = result.indices.filter(row => row.receiverPolicy === 'source-ruby-grade-consume' && row.operation === 'apply');
    expect(slots.map(({ slot, skillId, index, timeMs }) => [slot, skillId, index, timeMs])).toEqual([
      [1, 10300203, 1, 6620], [204, 10300203, 1, 6620], [101, 10300214, 1, 6620], [102, 10300224, 1, 6620],
    ]);
    expect(slots.slice(0, 2).map(row => row.admission.formulaId)).toEqual([1014, 1014]);
    expect(consumedBuffs(result, 103002442)).toMatchObject([{ timeMs: 6620, durationMs: 1020 }]);
    expect(consumedBuffs(result, 103002283)).toMatchObject([{ timeMs: 6620, durationMs: 4020 }]);
    expect(result.layers.find(row => row.elementId === 103002419 && row.applied && row.attributeId === 8)).toMatchObject({
      parentElementId: 103002442, valueRaw: 2000, lifetime: { sourceDurationMs: 15000, expiresAtMs: 21620 },
    });
    expect(result.actions.find(row => row.id === 'ruby-normal').skillId).toBe(10300203);
    expect(result.hits.some(row => row.actionId === 'ruby-normal' && row.delta > 0)).toBe(true);
  }
  // The consuming hit commits before the native Buff's insertion. Later hits
  // take the +0.20 critical damage multiplier in the expected-crit calculation.
  const consumingHit = one.criticalHits.find(row => row.timeMs === 6620);
  const enhancedHit = one.criticalHits.find(row => row.actionId === 'ruby-normal');
  expect(consumingHit.criticalDamage).toBe(1.5);
  expect(enhancedHit.criticalDamage).toBeCloseTo(1.7, 4);
  expect(six.buffs.some(row => row.effectId.endsWith('ast_103002432.asset|0') && row.timeMs === 0)).toBe(true);
}, 120000);

it('casts the enhanced attack from the real charge marker only while the grade listener is live', async () => {
  const [active, expired] = await Promise.all([run(1, 'heavy'), run(1, 'expired')]);
  expect(active.casts).toMatchObject([{ elementId: 103002459, triggeringElementId: 103002460, timeMs: 7620,
    durationMs: 1000, skillId: 10300203, formIndex: 1, castCommand: 'SkillStop', sourceActionId: 'ruby-heavy',
    executionStatus: 'expanded-action' }]);
  expect(active.hits.some(row => row.actionId === active.casts[0].actionId && row.delta > 0)).toBe(true);
  expect(expired.casts).toEqual([]);
  expect([active.damage, expired.damage]).toEqual([5603, 5007]);
}, 120000);

it('refreshes cover effects on the next real consumption and restores the finite evade slots', async () => {
  const [repeat, empty] = await Promise.all([run(1, 'repeat'), run(1, 'empty')]);
  expect(bursts(repeat).map(({ totalCount, credit, triggerCount, consumingActionId }) =>
    [totalCount, credit, triggerCount, consumingActionId])).toEqual([[1, 0, 1, 'ruby-e'], [2, 0, 1, 'ruby-r']]);
  expect(repeat.indices.filter(row => row.operation === 'expire-source' && row.sourcePolicy === 'native-base-slot-restore')
    .map(row => [row.slot, row.skillId, row.index])).toEqual(expect.arrayContaining([[101, 10300214, 0], [102, 10300224, 0]]));
  expect(empty.packs).toEqual([]);
  expect(bursts(empty)).toEqual([]);
  expect(consumedBuffs(empty, 103002442)).toEqual([]);
}, 120000);

it.each([
  ['pet', false],
  ['pet-loaded', true],
])('binds a real pet projectile consumption to Ruby without a hero action (%s)', async (variant, loaded) => {
  const [zero, one, six] = await Promise.all([0, 1, 6].map(grade => run(grade, variant)));
  expect(bursts(zero)).toEqual([]);
  expect(consumedBuffs(zero, 103002442)).toEqual([]);
  expect(zero.actions.find(row => row.id === 'ruby-normal').skillId).toBe(10300201);
  for (const result of [zero, one, six]) {
    expect(result.packs).toMatchObject([{ elementId: 500058014, actionId: null, consumedCount: 1, timeMs: 7960,
      selectedElementId: 150, nativePetCastId: expect.any(String), nativePetBulletInstanceId: expect.any(String) }]);
    expect(result.actions.some(row => row.id === 'ruby-q')).toBe(false);
  }
  for (const result of [one, six]) {
    const pack = result.packs[0];
    const provenance = { causedByConsumptionId: `${pack.id}:remove`, nativePetCastId: pack.nativePetCastId,
      nativePetBulletInstanceId: pack.nativePetBulletInstanceId };
    expect(bursts(result)).toMatchObject([{ ...provenance, elementId: 103002422, timeMs: 7960,
      controlledActorId: 'actor-103002', consumingActionId: null, consumedCount: 1, triggerCount: 1 }]);
    expect(consumedBuffs(result, 103002442)).toMatchObject([{ timeMs: 7960 }]);
    const attempts = result.indices.filter(row => row.receiverPolicy === 'source-ruby-grade-consume' && row.slot != null);
    for (const row of attempts) expect(row).toMatchObject({ ...provenance, actionId: null, actorId: 'actor-103002' });
    expect(attempts.slice(0, 4).map(row => [row.slot, row.applied, row.admission.probability])).toEqual([
      [1, loaded, Number(loaded)], [204, loaded, Number(loaded)], [101, true, 1], [102, true, 1],
    ]);
    if (!loaded) expect(attempts.slice(4).map(row => [row.slot, row.index, row.operation, row.timeMs])).toEqual([
      [101, 0, 'expire-source', 11980], [102, 0, 'expire-source', 11980],
    ]);
    const attack = loaded ? 10300203 : 10300201;
    expect(result.actions.find(row => row.id === 'ruby-normal').skillId).toBe(attack);
    expect(result.normalForm).toBe(loaded ? 1 : 0);
    const hits = result.hits.filter(row => row.actionId === 'ruby-normal');
    expect(hits).toHaveLength(loaded ? 4 : 1);
    expect(hits.every(row => row.skillId === attack && row.elementId === (loaded ? 103002139 : 103002000) && row.delta > 0)).toBe(true);
  }
}, 120000);
