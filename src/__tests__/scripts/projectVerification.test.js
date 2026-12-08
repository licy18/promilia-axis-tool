import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createVerificationPlan,
  runVerification,
} from '../../../scripts/verify-project.mjs';

describe('direct project verification', () => {
  it('runs one test/build/preview sequence without nested releases or authority regeneration', () => {
    const plan = createVerificationPlan({ scope: 'release' });
    expect(plan.hashAdmission).toBe(false);
    expect(plan.stages.map(stage => stage.id)).toEqual([
      'tests',
      'database-structure',
      'production-imports',
      'workbench-data',
      'production-build',
      'production-preview',
    ]);
    const commands = plan.stages.flatMap(stage => stage.args).join(' ');
    expect(commands).not.toMatch(
      /refresh-derived|release-verify|authority|gate-ledger/
    );
    expect(
      plan.stages.find(stage => stage.id === 'production-build').args
    ).toContain('--write');
  });

  it('uses related tests for explicit source changes and full tests for unknown changes', () => {
    expect(
      createVerificationPlan({ files: ['src/domain/timebase.js'] }).stages[0]
        .args
    ).toContain('related');
    expect(
      createVerificationPlan({ files: ['vite.config.js'] }).stages[0].args
    ).toEqual(['node_modules/vitest/vitest.mjs', 'run']);
    expect(createVerificationPlan().stages[0].args).toEqual([
      'node_modules/vitest/vitest.mjs',
      'run',
    ]);
    expect(
      createVerificationPlan({ files: ['scripts/client/formats.py'] }).stages[0]
        .args
    ).toEqual([
      'node_modules/vitest/vitest.mjs',
      'run',
      'src/__tests__/scripts/clientIntake.test.js',
    ]);
    expect(createVerificationPlan({files:['scripts/client-managed-code.py','scripts/client/managed_vm.py']}).stages[0].args)
      .toEqual(['node_modules/vitest/vitest.mjs','run','src/__tests__/scripts/clientIntake.test.js']);
  });

  it('stops on real failure and never reports unexecuted stages as passing', async () => {
    const repositoryRoot = await mkdtemp(
      path.join(tmpdir(), 'azpr-verification-')
    );
    const executed = [];
    try {
      const result = await runVerification({
        repositoryRoot,
        args: ['--scope', 'release', '--json', 'result.json'],
        execute: async stage => {
          executed.push(stage.id);
          return { id: stage.id, status: 'fail', exitCode: 7 };
        },
      });
      expect(result.exitCode).toBe(1);
      expect(executed).toEqual(['tests']);
      const report = JSON.parse(
        await readFile(path.join(repositoryRoot, 'result.json'), 'utf8')
      );
      expect(report.status).toBe('fail');
      expect(report.results).toHaveLength(1);
    } finally {
      await rm(repositoryRoot, { recursive: true, force: true });
    }
  });
});
