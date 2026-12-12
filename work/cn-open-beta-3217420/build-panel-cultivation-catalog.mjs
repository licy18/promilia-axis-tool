import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const snapshot = 'cn-pc-3217420';
const source = process.argv[2] ?? 'C:/Codex/AzPr Extractor/outputs/cn-pc-3217420-text-tables';
const target = process.argv[3] ?? new URL('../../src/data/generated/cn3217420PanelCultivation.json', import.meta.url);
const read = path => JSON.parse(readFileSync(path, 'utf8'), (_key, value, context) =>
  typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value)
    ? context.source : value);
const table = name => read(resolve(source, 'delivery/ResourcesAssets/Config/NewTable', name + '.json')).rows;
const index = (rows, key = 'id') => {
  const map = new Map(rows.map(row => [row[key], row]));
  if (map.size !== rows.length) throw new Error('Duplicate source key ' + key);
  return map;
};
const language = name => {
  const rows = read(resolve(source, 'delivery/ResourcesLang/chs/Table', 'lang_' + name + '.json')).rows;
  const texts = new Map(rows.map(row => [String(row.id), row.value]));
  return (id, fallback = '') => texts.get(String(id)) ?? fallback;
};
function pairs(raw) {
  return Object.fromEntries(raw.split('|').filter(Boolean).map(token => {
    const [key, value, ...rest] = token.split('#');
    if (!/^\d+$/.test(key) || !value || !Number.isFinite(Number(value)) || rest.length)
      throw new Error('Invalid source attribute ' + token);
    return [Number(key), Number(value)];
  }));
}
const requireRow = (map, key) => {
  const row = map.get(key);
  if (!row) throw new Error('Missing source row ' + key);
  return row;
};
const metadata = read(resolve(source, 'sources.json'));
const build = metadata.packageVersion;
if ('cn-pc-' + build !== snapshot || metadata.tableData.packageVersion !== build)
  throw new Error('Panel cultivation requires the 3217420 table snapshot');
const roster = read(new URL('../../src/data/generated/cn3217420HeroPetCommandActions.json', import.meta.url));
if (roster.sourceSnapshotId !== snapshot + '-planning') throw new Error('Planning roster snapshot mismatch');

const heroRows = index(table('hero'));
const heroLevels = table('hero_favorability_info');
const heroFavorability = Object.fromEntries(roster.actions.map(({ characterId }) => {
  const hero = requireRow(heroRows, characterId);
  const levels = heroLevels.filter(row => row.heroId === characterId).map(row => ({
    rowId: row.id, level: row.favorabilityLevel, attributes: pairs(row.levelUpAttribute),
  }));
  const maxLevel = hero.favor === 1 ? Math.max(...levels.map(row => row.level)) : 0;
  if (levels.length !== maxLevel || new Set(levels.map(row => row.level)).size !== maxLevel)
    throw new Error('Incomplete hero favorability ' + characterId);
  return [characterId, { maxLevel, levels }];
}));

const battleInfo = index(table('battle_info'), 'attrVal');
const potentialName = language('pet_learningenum');
const upgrades = table('pet_talent_upgrade');
const dimensions = table('pet_learningenum').sort((a, b) => a.order - b.order).map(row => ({
  attrId: row.attributeEnum, name: potentialName(row.name), order: row.order, color: row.color, icon: row.newIcon,
  isRatio: requireRow(battleInfo, row.attributeEnum).isRatio === 1,
  levels: upgrades.filter(upgrade => upgrade.attrId === row.attributeEnum).sort((a, b) => a.level - b.level)
    .map(({ id, level, InterA, InterB }) => {
      if (InterA !== InterB) throw new Error('Potential tier needs a separately selected value ' + id);
      return { rowId: id, level, value: InterA };
    }),
}));
const template = index(table('template_value'));
const pets = index(table('pet'));
const unitProperties = index(table('unit_property'));
const sixDimensions = raw => {
  const values = pairs(raw);
  return dimensions.map(({ attrId }) => {
    if (!Number.isFinite(values[attrId])) throw new Error('Missing potential template dimension ' + attrId);
    return values[attrId];
  });
};
const petPotential = {
  dimensions,
  speciesTemplates: Object.fromEntries(roster.pets.map(({ id }) => {
    const { propertyId } = requireRow(pets, id);
    const { baseAttributeId } = requireRow(unitProperties, propertyId);
    const cultivation = sixDimensions(requireRow(template, id).baseAttribute);
    return [id, { cultivation, ...(baseAttributeId !== id
      ? { default: sixDimensions(requireRow(template, baseAttributeId).baseAttribute) } : {}) }];
  })),
  growthTemplates: Object.fromEntries(table('pet_level').map(({ lv }) =>
    [lv, sixDimensions(requireRow(template, 5001000 + lv).baseAttribute)])),
  hobbies: table('pet_hobby').map(row => ({ id: row.id, name: row.hobby, factors: sixDimensions(row.baseAttribute) })),
};
if (petPotential.hobbies.some(row => row.factors.some((value, index) => value !== petPotential.hobbies[0].factors[index])))
  throw new Error('Distinct hobby factors need an explicit selection contract');

const game = index(table('game'), 'title');
const geneName = language('pet_dna');
const geneTypeName = language('pet_dna_type');
const skillName = language('skill');
const skillLevelText = language('skill_level');
const skills = index(table('skill'));
const levels = index(table('skill_level').filter(row => row.level === 1), 'skillId');
const skillLogic = index(table('skillsub_logic'), 'skillId');
const skillAttributes = index(table('skillsub_attrup'));
const hasElementRows = new Set(table('skillsub_ele_value').map(row => row.skillId));

function geneDescription(level) {
  // The L1 skill description already contains expanded parameters. In this
  // snapshot the separate detail text disagrees with the L1 element values
  // for 533803, 533817 and 533824.
  const raw = skillLevelText(level.skillDescribe) || skillLevelText(level.skillDescribeDetail);
  const text = raw.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^<>]*>/gi, '').trim();
  if (!/\p{Script=Han}/u.test(text) || /[\uFFFD{}<>]|%(?:\d+\$)?[sdif]|&(?:#[x\da-f]+|[a-z]+);/iu.test(text))
    throw new Error('Missing or unresolved L1 gene description ' + level.skillId);
  return text;
}

const petGenes = {
  maxSlots: Number(requireRow(game, 'PET_DNA_MAX_NUM').value),
  maxSameGene: Number(requireRow(game, 'PET_SAME_DNA_NUM').value),
  types: table('pet_dna_type').map(({ id, name, icon }) => ({ id, name: geneTypeName(name), icon })),
  entries: table('pet_dna').map(row => {
    const skill = requireRow(skills, row.id);
    const level = requireRow(levels, row.id);
    const logic = requireRow(skillLogic, level.subSkillId);
    if (skill.skillModuleTag !== 3 || logic.skillLogicType !== 6) throw new Error('Gene skill identity mismatch ' + row.id);
    const raw = skill.skillType === 2 ? skillAttributes.get(level.subSkillId)?.attributeList : '';
    const { id, rarity, isRarity, gradeScore, iconCondition, iconEffect, evoDnaId, type, talentDnaType, nestCoopTag, dnaElement } = row;
    return {
      id, name: geneName(row.name) || level.skillName || skillName(skill.name), description: geneDescription(level),
      rarity, isRarity, gradeScore, iconCondition, iconEffect,
      evoDnaId, type, talentDnaType, nestCoopTag, dnaElement, skillId: skill.id, skillLevel: level.level,
      controlId: level.subSkillId, attributes: pairs(raw ?? ''), hasSkillEffect: !raw || hasElementRows.has(row.id),
    };
  }),
};
const favorText = language('pet_favorability');
const petFavorability = {
  levels: table('pet_favorability').map(row => ({
    level: row.level, exp: row.exp, petInheritRatioBps: row.levelEffect,
    heroReturnAttributes: pairs(row.levelEffectHero), description: favorText(row.desc),
  })),
  inheritance: table('pet_attributeinheritance').map(({ id, attrVal, adjustment, petAttrVal }) =>
    ({ rowId: id, attrId: attrVal, adjustment, petAttrId: petAttrVal })),
};

const petCodex = { rewardsBySpeciesId: {} };
const iconographyTypes = index(table('iconography_type'));
const codexLevels = table('iconography_level');
const seenCodexLevels = new Set(), duplicateCodexLevels = new Map();
for (const row of codexLevels) {
  const levelKey = row.petid + '/' + row.iconographyLevel;
  if (seenCodexLevels.has(levelKey)) {
    const set = duplicateCodexLevels.get(row.petid) ?? new Set();
    set.add(row.iconographyLevel);
    duplicateCodexLevels.set(row.petid, set);
  }
  seenCodexLevels.add(levelKey);
  const rewards = petCodex.rewardsBySpeciesId[row.petid] ??= [];
  for (const rewardId of row.attrReward.split('|').filter(Boolean).map(Number)) {
    const reward = requireRow(iconographyTypes, rewardId);
    if (Number(reward.rewardpet.split('#')[1]) !== row.petid) throw new Error('Codex reward species mismatch ' + reward.id);
    rewards.push({ rewardId, sourceRowId: row.id, level: row.iconographyLevel, rewardType: reward.rewardtype, attributes: pairs(reward.abilities) });
  }
}

const building = index(table('home_building'));
const buildingName = language('home_building');
const totemText = language('home_totem');
const homeTotems = {};
for (const row of table('home_totem')) {
  const entry = homeTotems[row.build_id] ??= {
    buildId: row.build_id, name: buildingName(requireRow(building, row.build_id).name),
    icon: row.totem_icon, description: totemText(row.desc_battle_info_01, row.desc_battle_info), levels: [],
  };
  entry.levels.push({ rowId: row.id, level: row.lv, attributes: pairs(row.battle_info) });
}

const battleName = language('battle_info');
const sourceGroups = {
  heroFavorability, petPotential, petGenes, petFavorability, petCodex, homeTotems,
};
const attributeIds = new Set(dimensions.map(row => row.attrId));
for (const attributes of [
  ...heroLevels.map(row => pairs(row.levelUpAttribute)),
  ...petGenes.entries.map(row => row.attributes),
  ...petFavorability.levels.map(row => row.heroReturnAttributes),
  ...Object.values(petCodex.rewardsBySpeciesId).flat().map(row => row.attributes),
  ...Object.values(homeTotems).flatMap(row => row.levels).map(row => row.attributes),
]) for (const id of Object.keys(attributes)) attributeIds.add(Number(id));
const attributeLabels = Object.fromEntries([...attributeIds].map(id => {
  const definition = requireRow(battleInfo, id);
  return [id, { name: battleName(definition.name, definition.attrID), isRatio: definition.isRatio === 1,
    attrGroup: definition.attrGroup, attrDefault: definition.attrDefault }];
}));
const diagnostics = {
  duplicateCodexLevels: Object.fromEntries([...duplicateCodexLevels].map(([id, set]) => [id, [...set].sort((a, b) => a - b)])),
  deploymentSpeciesWithoutCodex: roster.pets.map(row => row.id).filter(id => !Object.hasOwn(petCodex.rewardsBySpeciesId, id)),
  codexSpeciesWithoutDeployment: Object.keys(petCodex.rewardsBySpeciesId).map(Number).filter(id => !Object.hasOwn(petPotential.speciesTemplates, id)),
  staticGeneCount: petGenes.entries.filter(row => Object.keys(row.attributes).length).length,
};
writeFileSync(target, JSON.stringify({
  kind: 'cn-panel-cultivation-catalog', schemaVersion: 1, sourceSnapshotId: snapshot, dataBuild: build,
  ...sourceGroups, attributeLabels, diagnostics,
}) + '\n');
