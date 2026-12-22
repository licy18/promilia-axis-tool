import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(scriptDirectory, '..');
const defaultRawRoot = 'C:\\PC2\\Codex\\AzPr\\work\\cn-live-20261217';
const defaultVisualAvatarDir =
  'C:\\PC2\\Codex\\AzPr\\work\\visual-cn-35102511-20261217\\images\\avatar';
const SOURCE_SNAPSHOT_ID = 'cn-pc-35102511-planning';
const DATA_BUILD = '35102511';

function readArg(flag, fallback) {
  const index = process.argv.indexOf(flag);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

const repoRoot = path.resolve(readArg('--repo', defaultRepoRoot));
const rawRoot = path.resolve(readArg('--raw', defaultRawRoot));
const visualAvatarDir = path.resolve(
  readArg('--visual-dir', defaultVisualAvatarDir)
);
const syncIcons = process.argv.includes('--sync-icons');

// Preserve signed 64-bit language IDs that exceed JS Number.MAX_SAFE_INTEGER.
function readExactJson(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(text, (_key, value, context) => {
    if (
      typeof value === 'number' &&
      !Number.isSafeInteger(value) &&
      context?.source
    ) {
      return context.source;
    }
    return value;
  });
}

function readLangMap(filePath) {
  const rows = readExactJson(filePath);
  const map = new Map();
  for (const row of rows) {
    map.set(String(row.id), String(row.value ?? ''));
  }
  return map;
}

function parseTupleList(raw) {
  if (!raw) return [];
  return String(raw)
    .split('|')
    .filter(Boolean)
    .map(token => token.split('#').map(Number));
}

function formatSkillDescription(template, valueStr) {
  if (!template) return '';
  const values = String(valueStr ?? '').split('|');
  const substituted = String(template).replace(/\{(\d+)\}/g, (_match, idx) => {
    const val = values[Number(idx)];
    if (val == null || val === '' || val === '%') {
      throw new Error(
        `Unresolved skill placeholder {${idx}} in "${template}" with value "${valueStr}"`
      );
    }
    return val;
  });
  const stripped = substituted
    .replace(/<color=[^>]*>/gi, '')
    .replace(/<\/color>/gi, '')
    .replace(/<img\b[^>]*\/?>/gi, '')
    .replace(/<link=[^>]*>/gi, '')
    .replace(/<\/link>/gi, '')
    .replace(/\r\n/g, '\n')
    .trim();
  if (/[{}<>]/.test(stripped)) {
    throw new Error(`Residual placeholder or markup in skill text: ${stripped}`);
  }
  return stripped;
}

function basePngName(assetPath) {
  const first = String(assetPath ?? '')
    .split(',')[0]
    .trim();
  if (!first) return null;
  const name = path.posix.basename(first.replaceAll('\\', '/'));
  return name.toLowerCase().endsWith('.png') ? name : null;
}

function isPngFile(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, header, 0, 8, 0);
    return (
      bytesRead === 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47
    );
  } finally {
    fs.closeSync(fd);
  }
}

function syncLoadoutRecommendationTables() {
  const loadoutPath = path.join(
    repoRoot,
    'src',
    'data',
    'cn35102511LoadoutCatalog.json'
  );
  const loadout = JSON.parse(fs.readFileSync(loadoutPath, 'utf8'));

  const accRecCfg = readExactJson(
    path.join(rawRoot, 'cfg', 'accessory_recommend.json')
  );
  const accRecLang = readLangMap(
    path.join(rawRoot, 'lang', 'accessory_recommend.json')
  );
  const accessoryRecommend = [...accRecCfg]
    .sort((a, b) => a.id - b.id)
    .map(row => ({
      ...row,
      displayCaseName: accRecLang.get(String(row.caseName)) ?? '',
    }));

  const fpCfg = readExactJson(
    path.join(rawRoot, 'cfg', 'formation_petsell.json')
  );
  const fpLang = readLangMap(
    path.join(rawRoot, 'lang', 'formation_petsell.json')
  );
  const formationPetsell = [...fpCfg]
    .sort((a, b) => a.id - b.id)
    .map(row => ({
      ...row,
      displayTypeName: fpLang.get(String(row.typeName)) ?? '',
    }));

  // Backfill all accessory_set 2pc/4pc skill_level rows with lossless 64-bit Chinese descriptions.
  const cfgSkillLevels = readExactJson(
    path.join(rawRoot, 'cfg', 'skill_level.json')
  );
  const langSkillLevel = readLangMap(
    path.join(rawRoot, 'lang', 'skill_level.json')
  );
  const rawSkillLevelsBySkillId = new Map();
  for (const row of cfgSkillLevels) {
    let list = rawSkillLevelsBySkillId.get(row.skillId);
    if (!list) {
      list = [];
      rawSkillLevelsBySkillId.set(row.skillId, list);
    }
    list.push(row);
  }
  for (const list of rawSkillLevelsBySkillId.values()) {
    list.sort((a, b) => a.level - b.level);
  }

  const setSkillIds = new Set();
  for (const setRow of loadout.tables.accessory_set ?? []) {
    for (const [, skillId] of parseTupleList(setRow.skill)) {
      if (Number.isSafeInteger(skillId) && skillId > 0) {
        setSkillIds.add(skillId);
      }
    }
  }
  const existingSkillIndexById = new Map(
    (loadout.tables.skill ?? []).map((row, idx) => [Number(row.id), idx])
  );
  const cfgSkillById = new Map(
    readExactJson(path.join(rawRoot, 'cfg', 'skill.json')).map(row => [
      Number(row.id),
      row,
    ])
  );
  let setSkillDefsInserted = 0;
  for (const skillId of [...setSkillIds].sort((a, b) => a - b)) {
    if (existingSkillIndexById.has(skillId)) continue;
    const rawSkill = cfgSkillById.get(skillId);
    if (!rawSkill) {
      throw new Error(`Missing cfg/skill.json row for set skill ${skillId}`);
    }
    const normalizedRow = {
      id: rawSkill.id,
      skillType: rawSkill.skillType,
      skillDisplayType: rawSkill.skillDisplayType,
      name: String(rawSkill.name ?? ''),
      icon: rawSkill.icon ?? '',
      battleSkillIcon: rawSkill.battleSkillIcon ?? '',
      skillElement: rawSkill.skillElement ?? '',
      parentSkill: rawSkill.parentSkill ?? 0,
      skillShowResponse: rawSkill.skillShowResponse ?? 0,
      skillModuleTag: rawSkill.skillModuleTag ?? 0,
    };
    loadout.tables.skill.push(normalizedRow);
    existingSkillIndexById.set(skillId, loadout.tables.skill.length - 1);
    setSkillDefsInserted += 1;
  }
  if (setSkillDefsInserted > 0) {
    loadout.tables.skill.sort((a, b) => Number(a.id) - Number(b.id));
  }

  const existingSkillLevelIndexById = new Map(
    (loadout.tables.skill_level ?? []).map((row, idx) => [String(row.id), idx])
  );
  let setSkillsInserted = 0;
  let setSkillsUpdated = 0;
  for (const skillId of [...setSkillIds].sort((a, b) => a - b)) {
    const rawRows = rawSkillLevelsBySkillId.get(skillId) ?? [];
    if (!rawRows.length) {
      throw new Error(`Missing cfg/skill_level.json row for set skill ${skillId}`);
    }
    for (const rawRow of rawRows) {
      const shortTemplate = langSkillLevel.get(String(rawRow.skillDescribe)) ?? '';
      const detailTemplate =
        langSkillLevel.get(String(rawRow.skillDescribeDetail)) ?? '';
      const displayDescription = formatSkillDescription(
        shortTemplate || detailTemplate,
        rawRow.value
      );
      if (!displayDescription) {
        throw new Error(
          `Missing Chinese description in lang/skill_level.json for set skill ${skillId} (id=${rawRow.id})`
        );
      }
      const key = String(rawRow.id);
      const existingIdx = existingSkillLevelIndexById.get(key);
      if (existingIdx != null) {
        loadout.tables.skill_level[existingIdx] = {
          ...loadout.tables.skill_level[existingIdx],
          displayDescription,
          displaySummary: displayDescription,
        };
        setSkillsUpdated += 1;
      } else {
        existingSkillLevelIndexById.set(key, loadout.tables.skill_level.length);
        loadout.tables.skill_level.push({
          ...rawRow,
          displayDescription,
          displaySummary: displayDescription,
        });
        setSkillsInserted += 1;
      }
    }
  }

  const accessoryIds = new Set(loadout.tables.accessory.map(row => row.id));
  for (const row of accessoryRecommend) {
    if (!row.displayCaseName) {
      throw new Error(`Missing accessory_recommend label for id=${row.id}`);
    }
    for (let slot = 1; slot <= 5; slot += 1) {
      const itemId = row[`recommend${slot}`];
      if (itemId && !accessoryIds.has(itemId)) {
        throw new Error(
          `accessory_recommend id=${row.id} slot=${slot} references unknown accessory ${itemId}`
        );
      }
    }
  }
  for (const row of formationPetsell) {
    if (!row.displayTypeName) {
      throw new Error(`Missing formation_petsell label for id=${row.id}`);
    }
  }

  loadout.tables.accessory_recommend = accessoryRecommend;
  loadout.tables.formation_petsell = formationPetsell;
  loadout.sources.accessory_recommend = {
    build: DATA_BUILD,
    table: 'accessory_recommend',
    directory: path.basename(rawRoot),
    language: 'lang/accessory_recommend.json',
    rowCount: accessoryRecommend.length,
  };
  loadout.sources.formation_petsell = {
    build: DATA_BUILD,
    table: 'formation_petsell',
    directory: path.basename(rawRoot),
    language: 'lang/formation_petsell.json',
    rowCount: formationPetsell.length,
  };

  fs.writeFileSync(loadoutPath, `${JSON.stringify(loadout)}\n`, 'utf8');
  return {
    accessoryRecommendRows: accessoryRecommend.length,
    formationPetsellRows: formationPetsell.length,
    accessorySetSkillCount: setSkillIds.size,
    setSkillDefsInserted,
    setSkillsInserted,
    setSkillsUpdated,
  };
}

function buildPetDisplayCatalog() {
  const petCmdPath = path.join(
    repoRoot,
    'src',
    'data',
    'generated',
    'cn35102511HeroPetCommandActions.json'
  );
  const elementsPath = path.join(
    repoRoot,
    'src',
    'data',
    'generated',
    'elements.json'
  );
  const petCmd = JSON.parse(fs.readFileSync(petCmdPath, 'utf8'));
  const elementsJson = JSON.parse(fs.readFileSync(elementsPath, 'utf8'));
  const elementNameById = new Map(
    (elementsJson.items ?? elementsJson).map(row => [
      Number(row.id),
      row.abbrName ?? row.name.replace(/属性$/, ''),
    ])
  );

  const cfgPetById = new Map(
    readExactJson(path.join(rawRoot, 'cfg', 'pet.json')).map(row => [
      row.id,
      row,
    ])
  );
  const langPet = readLangMap(path.join(rawRoot, 'lang', 'pet.json'));
  const cfgSkillById = new Map(
    readExactJson(path.join(rawRoot, 'cfg', 'skill.json')).map(row => [
      row.id,
      row,
    ])
  );
  const langSkill = readLangMap(path.join(rawRoot, 'lang', 'skill.json'));
  const cfgSkillLevels = readExactJson(
    path.join(rawRoot, 'cfg', 'skill_level.json')
  );
  const langSkillLevel = readLangMap(
    path.join(rawRoot, 'lang', 'skill_level.json')
  );
  const levelsBySkillId = new Map();
  for (const row of cfgSkillLevels) {
    let list = levelsBySkillId.get(row.skillId);
    if (!list) {
      list = [];
      levelsBySkillId.set(row.skillId, list);
    }
    list.push(row);
  }
  for (const list of levelsBySkillId.values()) {
    list.sort((a, b) => a.level - b.level);
  }

  const petSourceDir = path.join(
    repoRoot,
    'src',
    'data',
    'generated',
    'cn-pet-sources',
    SOURCE_SNAPSHOT_ID
  );

  const items = [];
  const iconNames = new Set();

  for (const petEntry of [...petCmd.pets].sort((a, b) => a.id - b.id)) {
    const rawPet = cfgPetById.get(petEntry.id);
    if (!rawPet) {
      throw new Error(`Pet ${petEntry.id} missing in cfg/pet.json`);
    }
    const petSourcePath = path.join(petSourceDir, `pet-source-${petEntry.id}.json`);
    const petSource = JSON.parse(fs.readFileSync(petSourcePath, 'utf8'));

    const element = String(rawPet.element ?? '').trim();
    const elementIds = element
      .split('|')
      .filter(Boolean)
      .map(Number)
      .filter(id => Number.isSafeInteger(id) && id > 0);
    if (!elementIds.length) {
      throw new Error(`Pet ${petEntry.id} has no element IDs`);
    }
    const elementNames = elementIds.map(id => {
      const name = elementNameById.get(id);
      if (!name) {
        throw new Error(`Unknown element id ${id} for pet ${petEntry.id}`);
      }
      return name;
    });

    const icon = basePngName(rawPet.petIcon);
    if (icon) iconNames.add(icon);

    const description = (langPet.get(String(rawPet.desc)) ?? '')
      .replace(/\r\n/g, '\n')
      .trim();
    const rawName = (langPet.get(String(rawPet.name)) ?? petEntry.name).trim();

    const buildSkillEntry = (kind, slot, skillId) => {
      const skillCfg = cfgSkillById.get(skillId);
      const name = (langSkill.get(String(skillCfg?.name)) ?? '').trim();
      const skillIcon = basePngName(skillCfg?.icon);
      const levels = levelsBySkillId.get(skillId) ?? [];
      const descriptionsByLevel = levels
        .map(levelRow => {
          const detail = langSkillLevel.get(String(levelRow.skillDescribeDetail));
          const short = langSkillLevel.get(String(levelRow.skillDescribe));
          const template = detail || short || '';
          const text = formatSkillDescription(template, levelRow.value);
          return text ? { level: levelRow.level, description: text } : null;
        })
        .filter(Boolean);
      return {
        kind,
        slot,
        id: skillId,
        name,
        ...(skillIcon ? { icon: skillIcon } : {}),
        descriptionsByLevel,
      };
    };

    const skills = [];
    const seenBlinkSkills = new Set();
    for (const [, skillId] of parseTupleList(rawPet.signatureSkillList)) {
      if (
        petSource.slots?.[206]?.skillId != null &&
        petSource.slots[206].skillId !== skillId
      ) {
        throw new Error(
          `Pet ${petEntry.id} signature skill mismatch: cfg=${skillId}, source=${petSource.slots[206].skillId}`
        );
      }
      skills.push(buildSkillEntry('signature', 206, skillId));
    }
    for (const [, skillId] of parseTupleList(rawPet.breakSkillList)) {
      if (
        petSource.slots?.[601]?.skillId != null &&
        petSource.slots[601].skillId !== skillId
      ) {
        throw new Error(
          `Pet ${petEntry.id} break skill mismatch: cfg=${skillId}, source=${petSource.slots[601].skillId}`
        );
      }
      skills.push(buildSkillEntry('break', 601, skillId));
    }
    for (const [, skillId] of parseTupleList(rawPet.blinkSkillList)) {
      if (seenBlinkSkills.has(skillId)) continue;
      seenBlinkSkills.add(skillId);
      const entry = buildSkillEntry('blink', 205, skillId);
      if (entry.name || entry.descriptionsByLevel.length) {
        skills.push(entry);
      }
    }

    const traits = [];
    const seenTraits = new Set();
    for (const [slot, skillId] of parseTupleList(rawPet.fPropertyskillList)) {
      if (seenTraits.has(skillId)) continue;
      seenTraits.add(skillId);
      const skillCfg = cfgSkillById.get(skillId);
      const name = (langSkill.get(String(skillCfg?.name)) ?? '').trim();
      const skillIcon = basePngName(skillCfg?.icon);
      const levelRow = (levelsBySkillId.get(skillId) ?? [])[0];
      const detail = levelRow
        ? langSkillLevel.get(String(levelRow.skillDescribeDetail))
        : '';
      const short = levelRow
        ? langSkillLevel.get(String(levelRow.skillDescribe))
        : '';
      const desc = formatSkillDescription(detail || short || '', levelRow?.value);
      traits.push({
        slot,
        id: skillId,
        name,
        ...(skillIcon ? { icon: skillIcon } : {}),
        description: desc,
      });
    }

    items.push({
      id: petEntry.id,
      name: rawName,
      element,
      elementIds,
      elementNames,
      ...(icon ? { icon } : {}),
      description,
      skills,
      traits,
    });
  }

  const output = {
    sourceSnapshotId: SOURCE_SNAPSHOT_ID,
    dataBuild: DATA_BUILD,
    kind: 'cn-pet-display-catalog',
    count: items.length,
    items,
  };
  const outPath = path.join(
    repoRoot,
    'src',
    'data',
    'generated',
    'cn35102511PetDisplayCatalog.json'
  );
  fs.writeFileSync(outPath, `${JSON.stringify(output)}\n`, 'utf8');
  return { petCount: items.length, uniqueOfficialIcons: [...iconNames].sort() };
}

function syncOfficialPetIcons(uniqueOfficialIcons) {
  const outputDir = path.join(repoRoot, 'public', 'assets', 'loadout');
  fs.mkdirSync(outputDir, { recursive: true });
  const existing = new Map(
    fs
      .readdirSync(outputDir, { withFileTypes: true })
      .filter(entry => entry.isFile())
      .map(entry => [entry.name.toLowerCase(), entry.name])
  );
  const available = fs.existsSync(visualAvatarDir)
    ? new Map(
        fs
          .readdirSync(visualAvatarDir, { withFileTypes: true })
          .filter(entry => entry.isFile())
          .map(entry => [entry.name.toLowerCase(), entry.name])
      )
    : new Map();

  let alreadyPresent = 0;
  let copied = 0;
  const missing = [];
  for (const iconName of uniqueOfficialIcons) {
    if (existing.has(iconName.toLowerCase())) {
      alreadyPresent += 1;
      continue;
    }
    const sourceName = available.get(iconName.toLowerCase());
    if (!sourceName) {
      missing.push(iconName);
      continue;
    }
    const sourcePath = path.join(visualAvatarDir, sourceName);
    if (!isPngFile(sourcePath)) {
      throw new Error(`Icon source is not a valid PNG: ${sourcePath}`);
    }
    fs.copyFileSync(sourcePath, path.join(outputDir, iconName));
    copied += 1;
  }
  return {
    requestedUnique: uniqueOfficialIcons.length,
    alreadyPresent,
    copied,
    missing,
  };
}

const loadoutStats = syncLoadoutRecommendationTables();
const petStats = buildPetDisplayCatalog();
const iconStats = syncIcons
  ? syncOfficialPetIcons(petStats.uniqueOfficialIcons)
  : { skipped: true, requestedUnique: petStats.uniqueOfficialIcons.length };

console.log(
  JSON.stringify(
    {
      sourceSnapshotId: SOURCE_SNAPSHOT_ID,
      dataBuild: DATA_BUILD,
      loadoutStats,
      petCount: petStats.petCount,
      iconStats,
    },
    null,
    2
  )
);
