import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateLlmAxisGeneralMechanismKnowledge } from './llm-axis-general-mechanism-knowledge.mjs';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const inputPath = process.argv[2];

if (!inputPath) {
  process.stderr.write(
    'usage: node scripts/llm-axis-validate-search-database.mjs <equipment-db.json>\n'
  );
  process.exitCode = 2;
} else {
  const resolved = path.isAbsolute(inputPath)
    ? inputPath
    : path.join(projectRoot, inputPath);
  const db = JSON.parse(await fs.readFile(resolved, 'utf8'));
  const issues = [];
  if (db.schemaVersion !== 3) issues.push('search-db-schema-version-invalid');
  if (db.kind !== 'azpr-llm-axis-equipment-db') {
    issues.push('search-db-kind-invalid');
  }
  const validation = validateLlmAxisGeneralMechanismKnowledge({
    mechanismKnowledge: db.mechanismKnowledge,
    mechanismIndex: db.mechanismIndex,
  });
  issues.push(...validation.issues);
  for (const guide of db.characterBuildGuide ?? []) {
    if (!guide.mechanismGuide) {
      issues.push(
        `character-mechanism-guide-missing:${guide.optimizationObjectId}`
      );
    }
  }
  const result = {
    schemaVersion: 1,
    kind: 'azpr-llm-axis-search-database-validation',
    valid: issues.length === 0,
    inputPath: resolved,
    issues: [...new Set(issues)],
    mechanismSummary: validation.summary,
    summary: {
      characterCount: db.characters?.length ?? 0,
      equipmentCount: db.equipment?.length ?? 0,
      soulEssenceCount: db.soulEssences?.length ?? 0,
      kiboCount: db.kibos?.length ?? 0,
      setSkillCount: db.setSkills?.length ?? 0,
      spIndexCount: db.spIndex?.length ?? 0,
    },
  };
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  process.exitCode = result.valid ? 0 : 1;
}
