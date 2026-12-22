import livePetDisplayCatalog from '../data/generated/cn35102511PetDisplayCatalog.json';
import legacyKibos from '../data/generated/kibos.json';
import elementsCatalog from '../data/generated/elements.json';
import { CN_LIVE_35102511_SOURCE_ID } from '../simulation/compiler/cnSourceSnapshot';

const ELEMENT_ROWS = elementsCatalog.items ?? elementsCatalog;
const ELEMENT_ID_BY_NAME = new Map();
const ELEMENT_NAME_BY_ID = new Map();
for (const row of ELEMENT_ROWS) {
  const id = Number(row.id);
  const shortName = row.abbrName ?? String(row.name ?? '').replace(/属性$/, '');
  ELEMENT_NAME_BY_ID.set(id, shortName);
  if (shortName) ELEMENT_ID_BY_NAME.set(shortName, id);
  if (row.name) ELEMENT_ID_BY_NAME.set(row.name, id);
}

const LIVE_PET_DISPLAY_BY_ID = new Map(
  (livePetDisplayCatalog.items ?? []).map(item => [Number(item.id), item])
);

function normalizeLegacyKibo(item) {
  const elementNames = String(item.element ?? '')
    .split(/[、|,/]+/)
    .map(part => part.trim())
    .filter(Boolean);
  const elementIds = elementNames
    .map(name => ELEMENT_ID_BY_NAME.get(name))
    .filter(id => Number.isSafeInteger(id) && id > 0);
  return {
    id: Number(item.id),
    name: item.name ?? '',
    element: elementIds.join('|'),
    elementIds,
    elementNames,
    ...(item.icon ? { icon: item.icon } : {}),
    description: item.description ?? '',
    skills: (item.skills ?? []).map(skill => ({
      kind: skill.kind ?? 'skill',
      id: skill.skillId ?? skill.id ?? null,
      name: skill.name ?? '',
      ...(skill.icon ? { icon: skill.icon } : {}),
      descriptionsByLevel: (skill.descriptionsByLevel ?? []).map(row => ({
        level: row.level,
        description: row.description ?? '',
      })),
    })),
    traits: (item.traits ?? []).map(trait => ({
      id: trait.skillId ?? trait.id ?? null,
      name: trait.name ?? '',
      description: trait.description ?? '',
    })),
    source: 'kibos-legacy',
  };
}

const LEGACY_KIBO_BY_ID = new Map(
  (legacyKibos.items ?? []).map(item => [Number(item.id), normalizeLegacyKibo(item)])
);

function parsePipeIds(raw) {
  if (!raw) return [];
  return String(raw)
    .split('|')
    .map(token => token.trim())
    .filter(Boolean)
    .map(Number)
    .filter(id => Number.isSafeInteger(id) && id > 0);
}

function findHeroRow(catalog, characterId) {
  const id = Number(characterId);
  if (!Number.isSafeInteger(id)) return null;
  return catalog?.tables?.hero?.find(row => Number(row.id) === id) ?? null;
}

export function getHeroSoulessenceRecommendations(catalog, characterId) {
  const heroId = Number(characterId);
  const hero = findHeroRow(catalog, heroId);
  if (!hero) {
    return { characterId: heroId, items: [], byId: {}, recommendedIds: [] };
  }
  const soulessenceById = new Map(
    (catalog?.tables?.soulessence ?? []).map(row => [Number(row.id), row])
  );
  const entriesById = new Map();
  let order = 0;

  const appendTier = (rawIds, tier, tierName, label) => {
    for (const id of parsePipeIds(rawIds)) {
      if (entriesById.has(id)) {
        const existing = entriesById.get(id);
        if (!existing.labels.includes(label)) existing.labels.push(label);
        continue;
      }
      const row = soulessenceById.get(id);
      entriesById.set(id, {
        id,
        name: row?.displayName ?? '',
        rarity: Number.isFinite(row?.rarity) ? row.rarity : -1,
        validProfession: row?.validProfession ?? null,
        tier,
        tierName,
        label,
        labels: [label],
        order,
      });
      order += 1;
    }
  };

  appendTier(hero.recommend_soulessence1, 1, 'core', '官方核心推荐');
  appendTier(hero.recommend_soulessence2, 2, 'alternative', '官方备选推荐');

  const items = [...entriesById.values()].sort(
    (left, right) =>
      left.tier - right.tier ||
      right.rarity - left.rarity ||
      left.order - right.order
  );
  const byId = Object.fromEntries(items.map(item => [item.id, item]));
  return {
    characterId: heroId,
    items,
    byId,
    recommendedIds: items.map(item => item.id),
  };
}

function resolveOtherSetCounts(equippedItems, accessoryById, targetSlotId) {
  const counts = {};
  if (!Array.isArray(equippedItems)) return counts;
  for (const entry of equippedItems) {
    const id = Number(
      typeof entry === 'object' && entry !== null ? entry.id ?? entry.itemId : entry
    );
    const meta = accessoryById.get(id);
    const slotType = Number(
      (typeof entry === 'object' && entry !== null ? entry.type ?? entry.slotId : null) ??
        meta?.type
    );
    if (Number.isSafeInteger(targetSlotId) && slotType === targetSlotId) {
      continue;
    }
    const setId = Number(
      (typeof entry === 'object' && entry !== null ? entry.setId : null) ??
        meta?.setId ??
        0
    );
    if (Number.isSafeInteger(setId) && setId > 0) {
      counts[setId] = (counts[setId] ?? 0) + 1;
    }
  }
  return counts;
}

export function getHeroEquipmentRecommendations(
  catalog,
  characterId,
  slotId,
  equippedItems = []
) {
  const heroId = Number(characterId);
  const normalizedSlotId = Number(slotId);
  const accessoryById = new Map(
    (catalog?.tables?.accessory ?? []).map(row => [Number(row.id), row])
  );
  const otherSetCountsBySetId = resolveOtherSetCounts(
    equippedItems,
    accessoryById,
    normalizedSlotId
  );
  if (
    !Number.isSafeInteger(heroId) ||
    !Number.isSafeInteger(normalizedSlotId) ||
    normalizedSlotId < 1 ||
    normalizedSlotId > 5
  ) {
    return {
      characterId: heroId,
      slotId: normalizedSlotId,
      items: [],
      byId: {},
      recommendedIds: [],
      otherSetCountsBySetId,
    };
  }

  const rows = (catalog?.tables?.accessory_recommend ?? [])
    .filter(row => Number(row.heroId) === heroId)
    .sort((left, right) => right.caseId - left.caseId || left.id - right.id);
  const entriesById = new Map();
  let order = 0;

  for (const row of rows) {
    const itemId = Number(row[`recommend${normalizedSlotId}`]);
    if (!Number.isSafeInteger(itemId) || itemId <= 0) continue;
    const label = String(row.displayCaseName ?? '').trim();
    const existing = entriesById.get(itemId);
    if (existing) {
      if (label && !existing.labels.includes(label)) existing.labels.push(label);
      if (!existing.caseIds.includes(row.caseId)) existing.caseIds.push(row.caseId);
      if (row.caseId > existing.maxCaseId) {
        existing.maxCaseId = row.caseId;
        existing.label = label || existing.label;
      }
      continue;
    }
    const meta = accessoryById.get(itemId);
    const setId = Number(meta?.setId ?? 0);
    entriesById.set(itemId, {
      id: itemId,
      slotId: normalizedSlotId,
      name: meta?.displayName ?? '',
      rarity: Number.isFinite(meta?.rarity) ? meta.rarity : -1,
      setId,
      otherSetCount: setId > 0 ? otherSetCountsBySetId[setId] ?? 0 : 0,
      maxCaseId: row.caseId,
      caseIds: [row.caseId],
      label,
      labels: label ? [label] : [],
      order,
    });
    order += 1;
  }

  const items = [...entriesById.values()].sort(
    (left, right) =>
      right.rarity - left.rarity ||
      right.maxCaseId - left.maxCaseId ||
      left.order - right.order
  );
  const byId = Object.fromEntries(items.map(item => [item.id, item]));
  return {
    characterId: heroId,
    slotId: normalizedSlotId,
    items,
    byId,
    recommendedIds: items.map(item => item.id),
    otherSetCountsBySetId,
  };
}

export function getHeroPetRecommendations(catalog, characterId) {
  const heroId = Number(characterId);
  const hero = findHeroRow(catalog, heroId);
  const roleLabelById = new Map(
    (catalog?.tables?.formation_petsell ?? []).map(row => [
      Number(row.id),
      String(row.displayTypeName ?? '').trim(),
    ])
  );
  const rawList = String(hero?.formationPetsell ?? '').trim();
  if (!rawList) {
    return {
      characterId: heroId,
      items: [],
      byPetId: {},
      recommendedPetIds: [],
      fallbackToSameElement: true,
    };
  }

  const items = [];
  const seen = new Set();
  for (const token of rawList.split('|').filter(Boolean)) {
    const [rawRoleId, rawPetId] = token.split('#');
    const roleId = Number(rawRoleId);
    const petId = Number(rawPetId);
    if (!Number.isSafeInteger(petId) || petId <= 0 || seen.has(petId)) continue;
    seen.add(petId);
    items.push({
      petId,
      roleId: Number.isSafeInteger(roleId) ? roleId : null,
      roleLabel: roleLabelById.get(roleId) ?? '',
      order: items.length,
    });
  }
  const byPetId = Object.fromEntries(items.map(item => [item.petId, item]));
  return {
    characterId: heroId,
    items,
    byPetId,
    recommendedPetIds: items.map(item => item.petId),
    fallbackToSameElement: items.length === 0,
  };
}

export function getCnPetDisplayMeta(
  petId,
  sourceSnapshotId = CN_LIVE_35102511_SOURCE_ID
) {
  const id = Number(petId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  if (sourceSnapshotId === CN_LIVE_35102511_SOURCE_ID) {
    const entry = LIVE_PET_DISPLAY_BY_ID.get(id);
    if (entry) {
      return {
        ...entry,
        elementNames:
          entry.elementNames ??
          entry.elementIds.map(elId => ELEMENT_NAME_BY_ID.get(elId) ?? ''),
        source: 'cn35102511',
      };
    }
    return null;
  }
  const legacy = LEGACY_KIBO_BY_ID.get(id);
  if (legacy) return legacy;
  const fallback = LIVE_PET_DISPLAY_BY_ID.get(id);
  return fallback ? { ...fallback, source: 'cn35102511-fallback' } : null;
}
