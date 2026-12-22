import { CN_PLANNING_REFERENCE_BASELINE } from './cnPlanningCalculation';

function parseRuneIds(raw) {
  if (!raw) return [];
  return String(raw)
    .split('|')
    .map(token => token.trim())
    .filter(Boolean)
    .map(Number)
    .filter(id => Number.isSafeInteger(id) && id > 0);
}

export function resolveCnMaxTalentRankAndRunes(cultivationCatalog, characterId) {
  const heroId = Number(characterId);
  const rows = (cultivationCatalog?.tables?.talent_rank ?? []).filter(
    row => Number(row.heroId) === heroId
  );
  if (!rows.length) {
    throw new Error(`未找到角色 ${heroId} 的临阶配置`);
  }
  const maxRow = rows.reduce((best, row) =>
    row.rank > best.rank ? row : best
  );
  // Preserve duplicate rune IDs (e.g. "76|76|76") so every node slot is filled.
  const talentRunes = parseRuneIds(maxRow.rankBreakthroughItem);
  return {
    maxRank: maxRow.rank,
    talentRank: maxRow.rank,
    levelLimit: maxRow.rankLevelLimit,
    talentRunes,
  };
}

export function buildCnNewHeroDefaultBaseline(
  cultivationCatalog,
  characterId,
  overrides = {}
) {
  const { maxRank, levelLimit, talentRunes } = resolveCnMaxTalentRankAndRunes(
    cultivationCatalog,
    characterId
  );
  const defaultLevel = Number.isSafeInteger(levelLimit)
    ? Math.min(100, levelLimit)
    : 100;
  const baseline = {
    ...CN_PLANNING_REFERENCE_BASELINE,
    nativePanel: 1,
    characterLevel: defaultLevel,
    talentRank: maxRank,
    talentRunes: [...talentRunes],
    grade: 0,
    heroFavorabilityLevel: 0,
    ordinaryCritical: 2,
    skillLevel: 1,
    skillBaseLevels: {},
    nativeEquipment: [],
    ...overrides,
  };
  if (Array.isArray(overrides?.talentRunes)) {
    baseline.talentRunes = [...overrides.talentRunes];
  }
  if (overrides?.skillBaseLevels && typeof overrides.skillBaseLevels === 'object') {
    baseline.skillBaseLevels = { ...overrides.skillBaseLevels };
  }
  if (Array.isArray(overrides?.nativeEquipment)) {
    baseline.nativeEquipment = structuredClone(overrides.nativeEquipment);
  }
  return baseline;
}

export function buildCnDefaultSoulessenceSelection(
  loadoutCatalog,
  soulessenceId
) {
  const id = Number(soulessenceId);
  const item = (loadoutCatalog?.tables?.soulessence ?? []).find(
    row => Number(row.id) === id
  );
  if (!item) {
    throw new Error(`未找到灵子 ${id} 的配置`);
  }
  const levelRows = (loadoutCatalog?.tables?.soulessence_level ?? []).filter(
    row => row.rarity === item.rarity
  );
  const maxLevel = levelRows.length
    ? Math.max(...levelRows.map(row => row.lv ?? row.level ?? 0))
    : 100;
  const rankRows = (loadoutCatalog?.tables?.soulessence_rank ?? []).filter(
    row => Number(row.relatedId) === id
  );
  const maxRank = rankRows.length
    ? Math.max(...rankRows.map(row => row.rank ?? 0))
    : 7;
  return {
    soulessenceId: id,
    soulessenceLevel: maxLevel,
    soulessenceRank: maxRank,
    soulessenceGrade: 0,
  };
}

export function buildCnDefaultEquipmentSelection(loadoutCatalog, itemId) {
  const id = Number(itemId);
  const item = (loadoutCatalog?.tables?.accessory ?? []).find(
    row => Number(row.id) === id
  );
  if (!item) {
    throw new Error(`未找到装备 ${id} 的配置`);
  }
  const levelRows = (loadoutCatalog?.tables?.accessory_level ?? []).filter(
    row => Number(row.accessoryId) === id
  );
  const maxLevel = levelRows.length
    ? Math.max(...levelRows.map(row => row.level ?? 0))
    : 0;
  const qualityRows = loadoutCatalog?.tables?.accessory_quality ?? [];
  const maxQualityId = qualityRows.length
    ? Math.max(...qualityRows.map(row => row.id))
    : 5;
  return {
    id,
    level: maxLevel,
    quality: maxQualityId,
    grade: 0,
  };
}

export function buildCnDefaultPetSelection(pet) {
  const petId = Number(pet?.id);
  if (!Number.isSafeInteger(petId) || petId <= 0) {
    throw new Error('奇波默认配置缺少有效的 pet.id');
  }
  return {
    petId,
    petLevel: Number.isSafeInteger(pet.maxLevel) ? pet.maxLevel : 100,
    initialSp: Number.isFinite(pet.maxSp) ? pet.maxSp : 100,
  };
}
