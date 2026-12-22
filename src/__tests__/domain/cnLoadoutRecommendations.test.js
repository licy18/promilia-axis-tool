import { describe, expect, it } from 'vitest';
import liveLoadoutCatalog from '../../data/cn35102511LoadoutCatalog.json';
import liveCultivationCatalog from '../../data/cn35102511CultivationCatalog.json';
import livePetCommandCatalog from '../../data/generated/cn35102511HeroPetCommandActions.json';
import { CN_PLANNING_CATALOGS } from '../../data/cnCurrentPlanningCatalog';
import {
  CN_LIVE_35102511_SOURCE_ID,
  CN_PUBLIC_BETA_SOURCE_ID,
} from '../../simulation/compiler/cnSourceSnapshot';
import {
  getHeroSoulessenceRecommendations,
  getHeroEquipmentRecommendations,
  getHeroPetRecommendations,
  getCnPetDisplayMeta,
} from '../../domain/cnLoadoutRecommendations';
import {
  resolveCnMaxTalentRankAndRunes,
  buildCnNewHeroDefaultBaseline,
  buildCnDefaultSoulessenceSelection,
  buildCnDefaultEquipmentSelection,
  buildCnDefaultPetSelection,
} from '../../domain/cnLoadoutDefaults';
import { CN_PLANNING_REFERENCE_BASELINE } from '../../domain/cnPlanningCalculation';
import {
  CN_PLANNING_MODE,
  normalizeCnPlanning,
  resolveCnPlanningSource,
} from '../../domain/cnPlanningDraft';
import { inspectCnPlanningCultivation } from '../../domain/cnPlanningCultivation';
import { resolveNativeEquipment } from '../../domain/nativeEquipment';

const livePlanningCatalog = CN_PLANNING_CATALOGS.find(
  catalog => catalog.sourceSnapshotId === CN_LIVE_35102511_SOURCE_ID
);
const livePlanning = normalizeCnPlanning({
  mode: CN_PLANNING_MODE,
  source: livePlanningCatalog,
});
const liveSource = resolveCnPlanningSource(livePlanning);

describe('cnLoadoutRecommendations (35102511)', () => {
  it('loads official accessory_recommend and formation_petsell tables cleanly', () => {
    expect(liveLoadoutCatalog.tables.accessory_recommend).toHaveLength(72);
    expect(liveLoadoutCatalog.tables.formation_petsell).toHaveLength(22);
    expect(liveLoadoutCatalog.tables.hero).toHaveLength(24);
  });

  it('returns soulessence recommendations for all 24 heroes sorted by tier, rarity desc, then order', () => {
    for (const hero of liveLoadoutCatalog.tables.hero) {
      const rec = getHeroSoulessenceRecommendations(liveLoadoutCatalog, hero.id);
      expect(rec.items.length, `hero ${hero.id}`).toBeGreaterThan(0);
      expect(rec.recommendedIds).toEqual(rec.items.map(item => item.id));
      for (let i = 1; i < rec.items.length; i += 1) {
        const prev = rec.items[i - 1];
        const curr = rec.items[i];
        const ordered =
          prev.tier < curr.tier ||
          (prev.tier === curr.tier && prev.rarity > curr.rarity) ||
          (prev.tier === curr.tier &&
            prev.rarity === curr.rarity &&
            prev.order < curr.order);
        expect(ordered, `hero ${hero.id} order ${prev.id}->${curr.id}`).toBe(
          true
        );
      }
    }

    const chiyo = getHeroSoulessenceRecommendations(liveLoadoutCatalog, 104001);
    expect(chiyo.items.slice(0, 3).map(item => [item.id, item.label, item.tier])).toEqual([
      [10164, '官方核心推荐', 1],
      [10086, '官方核心推荐', 1],
      [10148, '官方核心推荐', 1],
    ]);
    expect(chiyo.items[3]).toMatchObject({
      id: 10237,
      tier: 2,
      label: '官方备选推荐',
    });
  });

  it('returns 3-tier equipment recommendations for all 24 heroes across all 5 slots', () => {
    for (const hero of liveLoadoutCatalog.tables.hero) {
      for (let slotId = 1; slotId <= 5; slotId += 1) {
        const rec = getHeroEquipmentRecommendations(
          liveLoadoutCatalog,
          hero.id,
          slotId
        );
        expect(rec.items.length, `hero ${hero.id} slot ${slotId}`).toBe(3);
        expect(rec.items[0].maxCaseId).toBe(3);
        expect(rec.items[0].label).toBe('高级装备');
      }
    }

    const chiyoSlots = [1, 2, 3, 4, 5].map(
      slotId =>
        getHeroEquipmentRecommendations(liveLoadoutCatalog, 104001, slotId)
          .items[0].id
    );
    expect(chiyoSlots).toEqual([1468011, 1461711, 1461811, 1462011, 1462311]);

    // Cross-slot set helper excludes the slot currently being picked.
    const slot2Item = liveLoadoutCatalog.tables.accessory.find(
      row => row.id === 1461711
    );
    const slot1Item = liveLoadoutCatalog.tables.accessory.find(
      row => row.id === 1468011
    );
    const recSlot3 = getHeroEquipmentRecommendations(
      liveLoadoutCatalog,
      104001,
      3,
      [slot1Item, slot2Item]
    );
    expect(recSlot3.items[0].setId).toBe(slot2Item.setId);
    expect(recSlot3.items[0].otherSetCount).toBe(
      (slot1Item.setId === slot2Item.setId ? 1 : 0) + (slot2Item.setId > 0 ? 1 : 0)
    );
    const recSlot1 = getHeroEquipmentRecommendations(
      liveLoadoutCatalog,
      104001,
      1,
      [slot1Item, slot2Item]
    );
    expect(recSlot1.items[0].otherSetCount).toBe(
      slot1Item.setId > 0 && slot1Item.setId === slot2Item.setId ? 1 : 0
    );

    // Cross-tier duplicate equipment merges labels cleanly.
    const syntheticCatalog = {
      tables: {
        accessory: [{ id: 999, type: 1, rarity: 4, setId: 0, displayName: '测试' }],
        accessory_recommend: [
          { id: 1, heroId: 104001, caseId: 1, displayCaseName: '新手推荐', recommend1: 999 },
          { id: 2, heroId: 104001, caseId: 2, displayCaseName: '中期过度', recommend1: 999 },
          { id: 3, heroId: 104001, caseId: 3, displayCaseName: '高级装备', recommend1: 999 },
        ],
      },
    };
    const merged = getHeroEquipmentRecommendations(syntheticCatalog, 104001, 1);
    expect(merged.items).toHaveLength(1);
    expect(merged.items[0].labels).toEqual(['高级装备', '中期过度', '新手推荐']);
  });

  it('returns formationPetsell recommendations for 22 heroes and fallback flag for the 2 protagonists', () => {
    let withRecs = 0;
    const withoutRecs = [];
    for (const hero of liveLoadoutCatalog.tables.hero) {
      const rec = getHeroPetRecommendations(liveLoadoutCatalog, hero.id);
      if (rec.items.length) {
        withRecs += 1;
        expect(rec.fallbackToSameElement).toBe(false);
        expect(rec.items.every(item => item.roleLabel.length > 0)).toBe(true);
      } else {
        withoutRecs.push(hero.id);
        expect(rec.fallbackToSameElement).toBe(true);
      }
    }
    expect(withRecs).toBe(22);
    expect(withoutRecs.sort()).toEqual([199001, 199002]);

    const chiyoPets = getHeroPetRecommendations(liveLoadoutCatalog, 104001);
    expect(chiyoPets.items.map(item => [item.petId, item.roleLabel])).toEqual([
      [500360, '暗增益搭档'],
      [500220, '暗增益辅助'],
      [500355, '暗增益辅助'],
      [500558, '暗印记辅助'],
    ]);
  });

  it('provides full display metadata for all 217 pets including 500558 黑白无安', () => {
    expect(livePetCommandCatalog.pets).toHaveLength(217);
    for (const pet of livePetCommandCatalog.pets) {
      const meta = getCnPetDisplayMeta(pet.id, CN_LIVE_35102511_SOURCE_ID);
      expect(meta, `pet ${pet.id}`).not.toBeNull();
      expect(meta.elementIds.length, `pet ${pet.id} elementIds`).toBeGreaterThanOrEqual(1);
      expect(meta.skills.length, `pet ${pet.id} skills`).toBeGreaterThanOrEqual(1);
      for (const skill of meta.skills) {
        for (const lv of skill.descriptionsByLevel) {
          expect(lv.description, `pet ${pet.id} skill ${skill.id}`).not.toMatch(
            /[{}<>]/
          );
        }
      }
    }

    const wuan = getCnPetDisplayMeta(500558, CN_LIVE_35102511_SOURCE_ID);
    expect(wuan).toMatchObject({
      id: 500558,
      name: '黑白无安',
      element: '9',
      elementIds: [9],
      elementNames: ['暗'],
      icon: 'tex_icon_pet_500558.png',
    });
    expect(wuan.description.length).toBeGreaterThan(0);
    expect(wuan.skills.find(skill => skill.id === 50055801)?.name).toBe('摄灵领域');
    expect(
      wuan.skills.find(skill => skill.id === 50055801)?.descriptionsByLevel
    ).toHaveLength(5);
    expect(wuan.traits[0]).toMatchObject({ id: 5101317, name: '幽火' });

    // 3217420 fallback still returns display metadata for 500558 and legacy data for 500001.
    const betaWuan = getCnPetDisplayMeta(500558, CN_PUBLIC_BETA_SOURCE_ID);
    expect(betaWuan?.elementIds).toEqual([9]);
    const betaWolf = getCnPetDisplayMeta(500001, CN_PUBLIC_BETA_SOURCE_ID);
    expect(betaWolf?.elementIds).toEqual([2]);
  });
});

describe('cnLoadoutDefaults (35102511)', () => {
  it('never mutates CN_PLANNING_REFERENCE_BASELINE and builds valid max-level defaults', () => {
    const beforeSnapshot = structuredClone(CN_PLANNING_REFERENCE_BASELINE);
    const maxChiyo = resolveCnMaxTalentRankAndRunes(liveCultivationCatalog, 104001);
    expect(maxChiyo).toEqual({
      maxRank: 12,
      talentRank: 12,
      levelLimit: 100,
      talentRunes: [67, 75, 76, 76, 76],
    });

    const heroBaseline = buildCnNewHeroDefaultBaseline(
      liveCultivationCatalog,
      104001
    );
    expect(heroBaseline).toMatchObject({
      nativePanel: 1,
      characterLevel: 100,
      talentRank: 12,
      talentRunes: [67, 75, 76, 76, 76],
      grade: 0,
      heroFavorabilityLevel: 0,
      ordinaryCritical: 2,
      skillLevel: 1,
    });
    expect(CN_PLANNING_REFERENCE_BASELINE).toEqual(beforeSnapshot);

    const soul = buildCnDefaultSoulessenceSelection(liveLoadoutCatalog, 10164);
    expect(soul).toEqual({
      soulessenceId: 10164,
      soulessenceLevel: 100,
      soulessenceRank: 7,
      soulessenceGrade: 0,
    });

    const equip = buildCnDefaultEquipmentSelection(liveLoadoutCatalog, 1468011);
    expect(equip).toEqual({
      id: 1468011,
      level: 15,
      quality: 5,
      grade: 0,
    });
    const resolvedEquip = resolveNativeEquipment({
      selections: [equip],
      catalog: liveLoadoutCatalog,
    });
    expect(resolvedEquip.mainAttributesReady).toBe(true);

    const pet = livePetCommandCatalog.pets.find(row => row.id === 500558);
    expect(buildCnDefaultPetSelection(pet)).toEqual({
      petId: 500558,
      petLevel: 100,
      initialSp: 100,
    });
    expect(buildCnDefaultPetSelection(pet)).not.toHaveProperty('signatureLevel');
  });

  it('compiles default max-level cultivation panel cleanly for all 24 heroes', () => {
    expect(liveSource.heroes).toHaveLength(24);
    for (const hero of liveSource.heroes) {
      const baseline = buildCnNewHeroDefaultBaseline(
        liveCultivationCatalog,
        hero.characterId
      );
      const inspected = inspectCnPlanningCultivation(
        baseline,
        liveLoadoutCatalog,
        CN_LIVE_35102511_SOURCE_ID,
        null,
        {
          characterId: hero.characterId,
          sourceCatalog: liveCultivationCatalog,
          skillSlots: hero.skillLevelSlots,
        }
      );
      expect(inspected.issues, `hero ${hero.characterId}`).toEqual([]);
      expect(inspected.actor.level).toBe(100);
      expect(inspected.actor.cultivation.rank).toBe(12);
      expect(inspected.actor.cultivation.grade).toBe(0);
      expect(inspected.attack).toBeGreaterThan(0);
      expect(inspected.maxHp).toBeGreaterThan(0);
    }
  });

  it('provides complete Chinese 2pc/4pc descriptions for all 10 equipment sets (20 skill_level rows) without raw IDs or placeholders', () => {
    const sets = liveLoadoutCatalog.tables.accessory_set;
    expect(sets).toHaveLength(10);
    const skillLevelBySkillId = new Map(
      liveLoadoutCatalog.tables.skill_level.map(row => [Number(row.skillId), row]),
    );

    let verifiedSetSkills = 0;
    for (const setRow of sets) {
      const pairs = String(setRow.skill || '').split('|').filter(Boolean);
      expect(pairs, `set ${setRow.id} ${setRow.displayName}`).toHaveLength(2);
      for (const pair of pairs) {
        const [, skillIdStr] = pair.split('#');
        const skillId = Number(skillIdStr);
        const row = skillLevelBySkillId.get(skillId);
        expect(row, `set ${setRow.displayName} skill ${skillId}`).toBeTruthy();
        expect(row.displayDescription, `set ${setRow.displayName} skill ${skillId}`).toBeTruthy();
        expect(row.displayDescription).not.toMatch(/[{}<>]|套装效果1|技能\s*#/);
        verifiedSetSkills += 1;
      }
    }
    expect(verifiedSetSkills).toBe(20);

    // Spot-check #9 藏锋破势 2pc & 4pc exact Chinese text
    expect(skillLevelBySkillId.get(19998204)?.displayDescription).toBe('暴击率提高8%');
    expect(skillLevelBySkillId.get(19998205)?.displayDescription).toBe(
      '携带者造成暴击伤害时，自身暴击伤害提高3.5%，持续15秒，可叠加10层。',
    );
  });

  it('activates 2pc static attributes and 4pc hooks for all 10 equipment sets via resolveNativeEquipment', () => {
    expect(liveLoadoutCatalog.tables.skill).toHaveLength(110);
    const referenceKeys = Object.keys(
      liveLoadoutCatalog.tables.skill.find(row => row.id === 19998201)
    ).sort();
    const skillById = new Map(
      liveLoadoutCatalog.tables.skill.map(row => [Number(row.id), row])
    );
    const skillLevelBySkillId = new Map(
      liveLoadoutCatalog.tables.skill_level.map(row => [Number(row.skillId), row])
    );
    const attrUpById = new Map(
      liveLoadoutCatalog.tables.skillsub_attrup.map(row => [Number(row.id), row])
    );

    const expectedTwoPieceSpotChecks = new Map([
      [7, [{ id: 2229, value: 120 }]], // 长空协奏: 超限强度 +120
      [9, [{ id: 7, value: 800 }]], // 藏锋破势: 暴击率 +8%
      [16, [{ id: 105, value: 1000 }]], // 复奏之章: 通用能量回复增幅 +10%
    ]);

    for (const setRow of liveLoadoutCatalog.tables.accessory_set) {
      const pairs = String(setRow.skill || '')
        .split('|')
        .filter(Boolean)
        .map(token => token.split('#').map(Number));
      const [, twoPieceSkillId] = pairs.find(([pieces]) => pieces === 2);
      const [, fourPieceSkillId] = pairs.find(([pieces]) => pieces === 4);

      const twoPieceSkill = skillById.get(twoPieceSkillId);
      expect(twoPieceSkill, `set ${setRow.id} 2pc skill`).toBeTruthy();
      expect(Object.keys(twoPieceSkill).sort()).toEqual(referenceKeys);
      expect(typeof twoPieceSkill.name).toBe('string');
      expect(twoPieceSkill.skillType).toBe(2);

      const twoPieceAttrRow = attrUpById.get(
        skillLevelBySkillId.get(twoPieceSkillId).subSkillId
      );
      const expectedAttrs = String(twoPieceAttrRow.attributeList)
        .split('|')
        .filter(Boolean)
        .map(token => {
          const [id, value] = token.split('#').map(Number);
          return { id, value };
        });

      const seenSlots = new Set();
      const fourSelections = liveLoadoutCatalog.tables.accessory
        .filter(
          item =>
            item.setId === setRow.id &&
            !seenSlots.has(item.type) &&
            seenSlots.add(item.type)
        )
        .slice(0, 4)
        .map(item => ({ id: item.id, level: 0, quality: 0, grade: 0 }));
      expect(fourSelections, `set ${setRow.id} distinct slots`).toHaveLength(4);

      const twoPiece = resolveNativeEquipment({
        catalog: liveLoadoutCatalog,
        selections: fourSelections.slice(0, 2),
      });
      expect(twoPiece.setActivations).toHaveLength(1);
      expect(twoPiece.setActivations[0]).toMatchObject({
        setId: setRow.id,
        pieces: 2,
        skillId: twoPieceSkillId,
        level: 1,
        dynamic: false,
      });
      expect(
        twoPiece.setActivations[0].attributes.map(({ id, value }) => ({
          id,
          value,
        }))
      ).toEqual(expectedAttrs);
      if (expectedTwoPieceSpotChecks.has(setRow.id)) {
        expect(expectedAttrs).toEqual(expectedTwoPieceSpotChecks.get(setRow.id));
      }

      const fourPiece = resolveNativeEquipment({
        catalog: liveLoadoutCatalog,
        selections: fourSelections,
      });
      expect(fourPiece.setActivations).toHaveLength(2);
      expect(fourPiece.setActivations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            setId: setRow.id,
            pieces: 2,
            skillId: twoPieceSkillId,
            dynamic: false,
          }),
          expect.objectContaining({
            setId: setRow.id,
            pieces: 4,
            skillId: fourPieceSkillId,
            dynamic: true,
          }),
        ])
      );
    }
  });
});
