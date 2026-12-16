import { describe, expect, it } from 'vitest';
import { getCnHeroSpecialResources, normalizeCnInitialSpecialResources, normalizeCnPlanningResourceBaselines } from '../../domain/cnHeroSpecialResources';
import { CN_PUBLIC_BETA_SOURCE_ID } from '../../simulation/compiler/cnSourceSnapshot';
import { projectCnHeroSpecialResources } from '../../simulation/projection/projectCnHeroSpecialResources';
import { createCnBaselineSpecialResourceCurves } from '../../simulation/projection/cnTimelineOverlayProjection';

const readonly = [
  [103002, 103002047, 12], [107001, 107001006, 10], [111001, 111001553, 6],
];

describe('3217420 resource series and initial input separation', () => {
  it.each(readonly)('advertises the bounded series for %i without admitting initial inputs', (characterId, elementId, capacity) => {
    expect(getCnHeroSpecialResources(characterId)).toEqual([]);
    expect(getCnHeroSpecialResources(characterId, CN_PUBLIC_BETA_SOURCE_ID, { includeReadOnly: true }))
      .toMatchObject([{ elementId, capacity, editableInitial: false }]);
    for (const value of [0, capacity]) {
      expect(() => normalizeCnInitialSpecialResources(characterId, { [elementId]: value })).toThrow('未登记');
    }
    expect(createCnBaselineSpecialResourceCurves({ actors: [{ id: `actor-${characterId}`, characterId }] })).toEqual([]);
  });

  it('omits unobserved and grade-mismatched series without filling a baseline', () => {
    const actor = { id: 'actor-111001', characterId: 111001, cultivation: { grade: 0 } };
    const scenario = { sourceSnapshot: { id: CN_PUBLIC_BETA_SOURCE_ID }, time: { durationMs: 1000 }, actors: [actor] };
    const receipt = { actorId: actor.id, elementId: 111001553, timeMs: 20, sourceSequencePath: [1],
      actionId: 'gain', before: 0, after: 6, kind: 'EFFECT_APPLIED' };
    expect(projectCnHeroSpecialResources(scenario, [receipt])).toEqual([]);
    actor.cultivation.grade = 1;
    expect(projectCnHeroSpecialResources(scenario, [])).toEqual([]);
    expect(projectCnHeroSpecialResources(scenario, [{ ...receipt, timeMs: 1020 }])).toEqual([]);
    expect(projectCnHeroSpecialResources(scenario, [{ ...receipt, after: 7 }])).toEqual([]);
    expect(projectCnHeroSpecialResources(scenario, [receipt])).toMatchObject([{
      elementId: 111001553, editableInitial: false, initial: null, finalValue: 6,
      samples: [{ timeMs: 20, before: 0, after: 6 }],
    }]);
  });

  it('keeps Xiaoyu editable and preserves byte-identical baseline normalization for explicit zero', () => {
    const options = { planning: { source: { sourceSnapshotId: CN_PUBLIC_BETA_SOURCE_ID } },
      teamSlots: [{ characterId: 101010 }], baseline: { initialEnergy: 100 } };
    const withZero = { ...options, baseline: { ...options.baseline, initialSpecialResources: { 101010115: 0 } } };
    expect(JSON.stringify(normalizeCnPlanningResourceBaselines(withZero)))
      .toBe(JSON.stringify(normalizeCnPlanningResourceBaselines(options)));
    expect(getCnHeroSpecialResources(101010)).toEqual([{
      elementId: 101010115, name: '缘结值', min: 0, capacity: 100, editableInitial: true,
    }]);
  });
});
