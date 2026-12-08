import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import {
  computeContentHash,
  createRunIdentity,
  validate,
} from '../../../scripts/database-tool.mjs';

describe('azpr editable game database tool', () => {
  it('accepts edited values without rehashing while still rejecting broken references', () => {
    const databaseDir = fs.mkdtempSync(path.join(tmpdir(), 'azpr-db-edit-'));
    try {
      for (const file of fs
        .readdirSync('src/data/database')
        .filter(name => name.endsWith('.json'))) {
        fs.copyFileSync(
          path.join('src/data/database', file),
          path.join(databaseDir, file)
        );
      }
      const skillPath = path.join(databaseDir, 'skills.json');
      const skills = JSON.parse(fs.readFileSync(skillPath, 'utf8'));
      skills.items[0].newClientValue = 123;
      fs.writeFileSync(skillPath, JSON.stringify(skills));
      expect(validate({ databaseDir })).toMatchObject({
        valid: true,
        issues: [],
        warnings: [expect.any(String)],
      });
      skills.items[0].characterId = 'missing-character';
      fs.writeFileSync(skillPath, JSON.stringify(skills));
      expect(validate({ databaseDir }).valid).toBe(false);
    } finally {
      fs.rmSync(databaseDir, { recursive: true, force: true });
    }
  });
  it('validates the exported database schema and references', () => {
    const result = validate();
    expect(result).toMatchObject({
      valid: true,
      status: 'azpr-database-schema-valid',
      issues: [],
    });
    expect(result.counts).toMatchObject({
      characters: 20,
      skills: 120,
      kibos: 122,
      enemies: 208,
      actions: 648,
      effects: 415,
      formulas: 177,
    });
  });

  it('computes a stable 64-hex contentHash across calls', () => {
    const first = computeContentHash();
    const second = computeContentHash();
    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
  });

  it('exposes the search input identity fingerprint set', () => {
    const identity = createRunIdentity();
    expect(identity.databaseContentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(identity.mechanismHash).toMatch(/^[a-f0-9]{64}$/);
    expect(identity.verifiedMechanicsPackageHash).toMatch(/^[a-f0-9]{64}$/);
    expect(identity.kind).toBe('azpr-m12c-search-input-identity');
  });

  it('treats the database as value data (no correctness verification)', () => {
    // 数据库只做 schema/引用校验，不验证数值与客户端一致（见 DECOMPOSITION_PLAN 阶段 A）。
    const result = validate();
    expect(Object.keys(result)).not.toContain('clientParity');
    expect(result.issues).toEqual([]);
  });
});
