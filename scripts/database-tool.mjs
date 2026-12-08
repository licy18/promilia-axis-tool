#!/usr/bin/env node

// AzPr 可编辑游戏数据库工具（阶段 A）
//
// 把「角色/技能/奇波/敌人/装备/灵子/效果/动作目录」的数值从生成产物
// （src/data/generated/**）导出为可编辑数据库（src/data/database/**），
// 初始默认值由客户端导出，之后可自由编辑。排轴优化只记录 contentHash，
// 不验证数据库正确性（见 DECOMPOSITION_PLAN.md 阶段 A/B/C）。
//
// 子命令：
//   export    从 generated 导出/刷新 database/（建立默认库 + manifest）
//   hash      重算 contentHash（编辑后调用，更新 manifest）
//   validate  只查 schema + 引用完整性（不查数值正确性）

import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_ROOT, '..');
const GENERATED = path.join(REPO_ROOT, 'src', 'data', 'generated');
const DATABASE = path.join(REPO_ROOT, 'src', 'data', 'database');
const MANIFEST_PATH = path.join(DATABASE, 'manifest.json');

const DATABASE_SCHEMA_VERSION = 1;
const DATABASE_KIND = 'azpr-edit-game-database';

// 数据文件清单（contentHash 覆盖，不含 manifest 自身）
const DATA_FILES = Object.freeze([
  'characters.json',
  'skills.json',
  'kibos.json',
  'enemies.json',
  'equipment.json',
  'soulessences.json',
  'elements.json',
  'effects.json',
  'actions.json',
]);

// 导出时递归剥离的溯源字段（绝对路径 / evidence 噪声），保留语义字段
// P1-1 修复：只剥离顶层证据字段 'source'（生成来源记录）；
// sourceIdentity/bindingSourceIdentity/sourcePath 等是正式评分运行时（effectGraph/action binding/
// 控制绑定校验）必需的身份字段，必须完整保留——数据库覆盖包才能通过 install 校验。
const SOURCE_FIELD_NAMES = new Set(['source', 'sourceAssetPath']);

function sha256Utf8(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function stable(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(stable);
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = stable(value[key]);
  return out;
}

function stableStringify(value) {
  return JSON.stringify(stable(value));
}

function stripSource(value) {
  if (Array.isArray(value)) return value.map(stripSource);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, child] of Object.entries(value)) {
      if (SOURCE_FIELD_NAMES.has(key)) continue;
      out[key] = stripSource(child);
    }
    return out;
  }
  return value;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function readDatabaseContent(databaseDir = DATABASE) {
  const content = {};
  for (const name of DATA_FILES) {
    const filePath = path.join(databaseDir, name);
    if (!fs.existsSync(filePath)) {
      throw new Error(`database file missing: ${name} (run export first)`);
    }
    content[name.replace(/\.json$/, '')] = readJson(filePath);
  }
  return content;
}

export function computeContentHash(databaseDir = DATABASE) {
  return sha256Utf8(stableStringify(readDatabaseContent(databaseDir)));
}

// ---------------------------------------------------------------------------
// export：从 generated 投影出可编辑数据库
// ---------------------------------------------------------------------------

export function exportFromGenerated() {
  const simple = [
    'characters',
    'skills',
    'kibos',
    'enemies',
    'equipment',
    'soulessences',
    'elements',
  ];
  for (const name of simple) {
    const source = readJson(path.join(GENERATED, `${name}.json`));
    const items = stripSource(source.items ?? source.entries ?? []);
    writeJson(path.join(DATABASE, `${name}.json`), {
      schemaVersion: DATABASE_SCHEMA_VERSION,
      kind: `azpr-edit-database-${name}`,
      count: Array.isArray(items) ? items.length : Object.keys(items).length,
      items,
    });
  }

  // effects.json + actions.json 来自 verified-combat-mechanics-package
  const pkg = readJson(
    path.join(GENERATED, 'verified-combat-mechanics-package.json')
  );
  const semantic = pkg.semanticEffectCatalog ?? {};
  const effects = {
    schemaVersion: DATABASE_SCHEMA_VERSION,
    kind: 'azpr-edit-database-effects',
    targetTypeContract: stripSource(semantic.targetTypeContract ?? null),
    formulas: stripSource(semantic.formulas ?? []),
    semanticEffects: stripSource(semantic.semanticEffects ?? []),
  };
  writeJson(path.join(DATABASE, 'effects.json'), effects);

  const actions = {
    schemaVersion: DATABASE_SCHEMA_VERSION,
    kind: 'azpr-edit-database-actions',
    actionMappings: stripSource(pkg.actionMappings ?? []),
    // P1-3b：controlBindings（动作->命中/效果数值解析）随数据库导出，搜索评分从数据库快照读取
    controlBindings: stripSource(pkg.controlBindings ?? []),
    actionVariantControlBindings: stripSource(
      pkg.actionVariantControlBindings ?? []
    ),
    summary: {
      actionMappingCount: pkg.actionMappings?.length ?? 0,
      controlBindingCount: pkg.controlBindings?.length ?? 0,
    },
  };
  writeJson(path.join(DATABASE, 'actions.json'), actions);

  const clientBuild = pkg.clientBuild ?? 'unknown';
  const contentHash = computeContentHash();
  writeJson(MANIFEST_PATH, {
    schemaVersion: DATABASE_SCHEMA_VERSION,
    kind: DATABASE_KIND,
    contentHash,
    exportedFromClientBuild: clientBuild,
    exportedFromPackageId: pkg.packageId ?? null,
    exportedAt: new Date().toISOString(),
    edited: false,
  });
  return {
    contentHash,
    clientBuild,
    exportedFiles: [...simple, 'effects', 'actions'],
  };
}

// ---------------------------------------------------------------------------
// hash：编辑后重算 contentHash
// ---------------------------------------------------------------------------

export function updateHash() {
  const contentHash = computeContentHash();
  const manifest = fs.existsSync(MANIFEST_PATH)
    ? readJson(MANIFEST_PATH)
    : { schemaVersion: DATABASE_SCHEMA_VERSION, kind: DATABASE_KIND };
  const previous = manifest.contentHash ?? null;
  manifest.contentHash = contentHash;
  if (previous && previous !== contentHash) manifest.edited = true;
  writeJson(MANIFEST_PATH, manifest);
  return {
    contentHash,
    changed: previous !== null && previous !== contentHash,
  };
}

// ---------------------------------------------------------------------------
// validate：只查 schema + 引用完整性，不查数值正确性
// ---------------------------------------------------------------------------

export function validate({ databaseDir = DATABASE } = {}) {
  const issues = [];
  const warnings = [];
  const content = readDatabaseContent(databaseDir);

  // P2-6 修复：manifest/contentHash/schemaVersion/kind/count/重复 ID 校验
  const manifestPath = path.join(databaseDir, 'manifest.json');
  const manifest = fs.existsSync(manifestPath) ? readJson(manifestPath) : null;
  if (!manifest) {
    issues.push('manifest missing (run export first)');
  } else {
    if (manifest.schemaVersion !== DATABASE_SCHEMA_VERSION) {
      issues.push('manifest schemaVersion mismatch');
    }
    if (manifest.kind !== DATABASE_KIND) {
      issues.push(`manifest kind mismatch (expected ${DATABASE_KIND})`);
    }
  }
  // 内容摘要仅用于追溯；编辑数值不需要重新签名或重建准入权。
  const contentHash = computeContentHash(databaseDir);
  if (manifest?.contentHash !== contentHash) {
    warnings.push(
      'manifest contentHash is absent or stale; current content was validated directly'
    );
  }
  for (const [name, data] of Object.entries(content)) {
    if (data.schemaVersion !== DATABASE_SCHEMA_VERSION) {
      issues.push(`${name} schemaVersion mismatch`);
    }
    const expectedKind = `azpr-edit-database-${name}`;
    if (data.kind !== expectedKind) {
      issues.push(
        `${name} kind mismatch (expected ${expectedKind}, got ${data.kind ?? 'none'})`
      );
    }
    if (Array.isArray(data.items)) {
      if (data.count !== data.items.length) {
        issues.push(
          `${name} count mismatch (declared ${data.count}, actual ${data.items.length})`
        );
      }
      const ids = data.items.map(item => item.id);
      const missingIds = data.items.filter(item => item.id == null).length;
      if (missingIds > 0) {
        issues.push(`${name} has ${missingIds} item(s) missing required id`);
      }
      const invalidIdTypes = data.items.filter(
        item =>
          item.id != null && !['string', 'number'].includes(typeof item.id)
      ).length;
      if (invalidIdTypes > 0) {
        issues.push(
          `${name} has ${invalidIdTypes} item(s) with invalid id type`
        );
      }
      const duplicates = ids.filter(
        (value, index) => ids.indexOf(value) !== index
      );
      if (duplicates.length > 0) {
        issues.push(
          `${name} duplicate ids: ${[...new Set(duplicates)].slice(0, 5).join(', ')}`
        );
      }
    }
    if (Array.isArray(data.actionMappings)) {
      const missingIdentities = data.actionMappings.filter(
        item => !item.identity
      ).length;
      if (missingIdentities > 0) {
        issues.push(
          `${name} has ${missingIdentities} action(s) missing required identity`
        );
      }
      const invalidIdentityTypes = data.actionMappings.filter(
        item => item.identity != null && typeof item.identity !== 'string'
      ).length;
      if (invalidIdentityTypes > 0) {
        issues.push(
          `${name} has ${invalidIdentityTypes} action(s) with non-string identity`
        );
      }
      const identities = data.actionMappings.map(item => item.identity);
      const dupIdentities = identities.filter(
        (value, index) => identities.indexOf(value) !== index
      );
      if (dupIdentities.length > 0) {
        issues.push(
          `${name} duplicate action identities: ${[...new Set(dupIdentities)].slice(0, 5).join(', ')}`
        );
      }
    }
    if (Array.isArray(data.semanticEffects)) {
      const missingKeys = data.semanticEffects.filter(
        item => !item.semanticKey
      ).length;
      if (missingKeys > 0) {
        issues.push(
          `${name} has ${missingKeys} effect(s) missing required semanticKey`
        );
      }
      const invalidKeyTypes = data.semanticEffects.filter(
        item => item.semanticKey != null && typeof item.semanticKey !== 'string'
      ).length;
      if (invalidKeyTypes > 0) {
        issues.push(
          `${name} has ${invalidKeyTypes} effect(s) with non-string semanticKey`
        );
      }
      const keys = data.semanticEffects.map(item => item.semanticKey);
      const dupKeys = keys.filter(
        (value, index) => keys.indexOf(value) !== index
      );
      if (dupKeys.length > 0) {
        issues.push(
          `${name} duplicate semanticKeys: ${[...new Set(dupKeys)].slice(0, 5).join(', ')}`
        );
      }
    }
    if (Array.isArray(data.formulas)) {
      const missingFormulaIds = data.formulas.filter(
        item => !item.formulaIdentity
      ).length;
      if (missingFormulaIds > 0) {
        issues.push(
          `${name} has ${missingFormulaIds} formula(s) missing required formulaIdentity`
        );
      }
      const invalidFormulaIdTypes = data.formulas.filter(
        item =>
          item.formulaIdentity != null &&
          typeof item.formulaIdentity !== 'string'
      ).length;
      if (invalidFormulaIdTypes > 0) {
        issues.push(
          `${name} has ${invalidFormulaIdTypes} formula(s) with non-string formulaIdentity`
        );
      }
      const formulaIds = data.formulas.map(item => item.formulaIdentity);
      const dupFormulaIds = formulaIds.filter(
        (value, index) => formulaIds.indexOf(value) !== index
      );
      if (dupFormulaIds.length > 0) {
        issues.push(
          `${name} duplicate formula identities: ${[...new Set(dupFormulaIds)].slice(0, 5).join(', ')}`
        );
      }
    }
  }

  const characterIds = new Set(
    (content.characters.items ?? []).map(item => item.id)
  );
  const kiboIds = new Set((content.kibos.items ?? []).map(item => item.id));
  const skillIds = new Set((content.skills.items ?? []).map(item => item.id));
  const enemyIds = new Set((content.enemies.items ?? []).map(item => item.id));

  for (const skill of content.skills.items ?? []) {
    if (skill.characterId != null && !characterIds.has(skill.characterId)) {
      issues.push(
        `skill ${skill.id} references missing character ${skill.characterId}`
      );
    }
  }
  for (const action of content.actions.actionMappings ?? []) {
    const ownerOk =
      action.ownerKind === 'kibo'
        ? kiboIds.has(action.ownerId)
        : characterIds.has(action.ownerId);
    if (!ownerOk) {
      issues.push(
        `action ${action.identity} references missing owner ${action.ownerKind}:${action.ownerId}`
      );
    }
    // sourceSkillId 指向可编辑技能表（skills.json）；controlSkillId 是机制层 skill_control 身份，不在可编辑库范围。
    // 奇波动作的 sourceSkillId 是奇波技能身份（kibos.json 未单列数字 id），阶段 A 跳过，后续扩展奇波技能库时补齐。
    if (
      action.ownerKind !== 'kibo' &&
      action.sourceSkillId != null &&
      !skillIds.has(action.sourceSkillId)
    ) {
      issues.push(
        `action ${action.identity} references missing sourceSkill ${action.sourceSkillId}`
      );
    }
  }

  return {
    valid: issues.length === 0,
    status:
      issues.length === 0
        ? 'azpr-database-schema-valid'
        : 'azpr-database-schema-invalid',
    issues,
    warnings,
    contentHash,
    counts: {
      characters: characterIds.size,
      skills: skillIds.size,
      kibos: kiboIds.size,
      enemies: enemyIds.size,
      actions: content.actions.actionMappings?.length ?? 0,
      effects: content.effects.semanticEffects?.length ?? 0,
      formulas: content.effects.formulas?.length ?? 0,
    },
  };
}

// ---------------------------------------------------------------------------
// run-identity：搜索 run 的输入指纹集（阶段 C：只记录哈希，不验证正确性）
// ---------------------------------------------------------------------------

export function createRunIdentity({ databaseDir } = {}) {
  // P1-3a：现场计算 contentHash（不信任 manifest 记录值）——数据库被编辑但未刷新 manifest 时仍记录真实哈希。
  // P1-3：支持冻结快照目录（databaseDir），确保指纹与评分输入同一快照。
  let databaseContentHash = null;
  try {
    databaseContentHash = computeContentHash(databaseDir);
  } catch {
    databaseContentHash = null;
  }
  // 从当前执行输入直接记录摘要，不消费需要重新建权的 layer-hashes 收据。
  const mechanismHash = digestSourceDirectories([
    'src/domain',
    'src/simulation',
    'src/machine-axis',
    'src/optimization-scenario',
    'src/optimization-qualification',
  ]);
  const dataVersionHash = digestSourceDirectories(['src/data']);
  const verifiedMechanicsPackageHash = fs.existsSync(
    path.join(GENERATED, 'verified-combat-mechanics-package.json')
  )
    ? crypto
        .createHash('sha256')
        .update(
          fs.readFileSync(
            path.join(GENERATED, 'verified-combat-mechanics-package.json')
          )
        )
        .digest('hex')
    : null;
  let authorityHead = null;
  try {
    authorityHead = execSync('git rev-parse HEAD', {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();
  } catch {
    authorityHead = null;
  }
  return {
    schemaVersion: 1,
    kind: 'azpr-m12c-search-input-identity',
    authorityHead,
    databaseContentHash,
    mechanismHash,
    dataVersionHash,
    verifiedMechanicsPackageHash,
    databaseEdited:
      readJson(path.join(databaseDir ?? DATABASE, 'manifest.json'))?.edited ??
      null,
  };
}

function digestSourceDirectories(directories) {
  const hash = crypto.createHash('sha256');
  function visit(directory) {
    for (const entry of fs
      .readdirSync(directory, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))) {
      if (
        entry.name === 'database' ||
        entry.name === 'verified-combat-mechanics-layer-hashes.json'
      )
        continue;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (/\.(?:js|mjs|json)$/.test(entry.name)) {
        hash.update(path.relative(REPO_ROOT, file).replaceAll('\\', '/'));
        hash.update('\0');
        hash.update(fs.readFileSync(file));
        hash.update('\0');
      }
    }
  }
  for (const directory of directories) visit(path.join(REPO_ROOT, directory));
  return hash.digest('hex');
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function run() {
  const command = process.argv[2] ?? 'export';
  switch (command) {
    case 'export': {
      const result = exportFromGenerated();
      console.log(JSON.stringify({ status: 'exported', ...result }, null, 2));
      break;
    }
    case 'hash': {
      const result = updateHash();
      console.log(JSON.stringify({ status: 'hashed', ...result }, null, 2));
      break;
    }
    case 'validate': {
      const result = validate();
      console.log(JSON.stringify(result, null, 2));
      if (!result.valid) process.exitCode = 1;
      break;
    }
    case 'run-identity': {
      console.log(JSON.stringify(createRunIdentity(), null, 2));
      break;
    }
    default:
      console.error(
        `unknown command: ${command} (expect export|hash|validate|run-identity)`
      );
      process.exitCode = 1;
  }
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  return (
    path.resolve(process.argv[1]).toLowerCase() ===
    fileURLToPath(import.meta.url).toLowerCase()
  );
}

if (isDirectExecution()) {
  run();
}
