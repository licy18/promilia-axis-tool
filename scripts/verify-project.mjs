import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 每个阶段只执行一次。没有 Ledger、HEAD 准入、摘要比对或派生验收重签。
export function createVerificationPlan({
  scope = 'development',
  files = [],
} = {}) {
  if (!['development', 'release', 'preview'].includes(scope)) {
    throw new Error(`Unknown verification scope: ${scope}`);
  }
  const normalized = [
    ...new Set(files.map(file => file.replaceAll('\\', '/'))),
  ];
  const intakeOnly =
    normalized.length > 0 &&
    normalized.every(
      file =>
        file === 'scripts/client-intake.py' ||
        file === 'scripts/client-managed-code.py' ||
        file.startsWith('scripts/client/')
    );
  const canSelect =
    normalized.length > 0 &&
    normalized.every(file =>
      /^(?:src|scripts)\/.+\.(?:vue|[cm]?js|json)$/.test(file)
    );
  const tests = {
    id: 'tests',
    args: [
      'node_modules/vitest/vitest.mjs',
      ...(scope === 'development' && intakeOnly
        ? ['run', 'src/__tests__/scripts/clientIntake.test.js']
        : scope === 'development' && canSelect
          ? ['related', '--run', ...normalized]
          : ['run']),
    ],
  };
  const build = {
    id: 'production-build',
    args: ['scripts/audit-build-bundle.mjs', '--write', '--assert-budget'],
  };
  const preview = {
    id: 'production-preview',
    args: [
      'node_modules/@playwright/test/cli.js',
      'test',
      '--config',
      'playwright.production.config.js',
    ],
  };
  const stages =
    scope === 'development'
      ? [tests]
      : scope === 'preview'
        ? [build, preview]
        : [
            tests,
            {
              id: 'database-structure',
              args: ['scripts/database-tool.mjs', 'validate'],
            },
            {
              id: 'production-imports',
              args: ['scripts/audit-production-imports.mjs', '--assert-clean'],
            },
            {
              id: 'workbench-data',
              args: [
                'scripts/audit-workbench-production-data.mjs',
                '--assert-clean',
              ],
            },
            build,
            preview,
          ];
  return {
    schemaVersion: 1,
    kind: 'azpr-project-verification',
    scope,
    policy: 'direct-behavior-checks',
    hashAdmission: false,
    authorityRebuild: false,
    files: normalized,
    stages,
  };
}

function executeStage(stage, { repositoryRoot, logPath }) {
  return new Promise(resolve => {
    const chunks = [];
    const started = Date.now();
    const child = spawn(process.execPath, stage.args, {
      cwd: repositoryRoot,
      shell: false,
      env: {
        ...process.env,
        NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=8192',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    for (const [stream, destination] of [
      [child.stdout, process.stdout],
      [child.stderr, process.stderr],
    ]) {
      stream.on('data', chunk => {
        chunks.push(chunk);
        destination.write(chunk);
      });
    }
    let launchError = null;
    child.on('error', error => {
      launchError = error.message;
    });
    child.on('close', async (code, signal) => {
      try {
        await writeFile(logPath, Buffer.concat(chunks));
        resolve({
          id: stage.id,
          status: code === 0 && !launchError ? 'pass' : 'fail',
          exitCode: code,
          signal,
          error: launchError,
          durationMs: Date.now() - started,
          logPath,
        });
      } catch (error) {
        resolve({
          id: stage.id,
          status: 'fail',
          exitCode: code,
          error: error.message,
        });
      }
    });
  });
}

export async function runVerification({
  args = process.argv.slice(2),
  repositoryRoot = root,
  execute = executeStage,
} = {}) {
  let scope = 'development';
  let dryRun = false;
  let jsonPath;
  const files = [];
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--help') {
      console.log(
        'verify-project.mjs [--scope development|release|preview] [--file <path>] [--dry-run] [--json <report>]\nDevelopment: related tests when files are supplied, otherwise full suite. Release: one test/build/preview sequence; no re-signing.'
      );
      return { exitCode: 0, status: 'help' };
    }
    if (flag === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (!['--scope', '--file', '--json'].includes(flag))
      throw new Error(`Unknown option: ${flag}`);
    const value = args[++i];
    if (!value || value.startsWith('--'))
      throw new Error(`Missing value for ${flag}`);
    if (flag === '--scope') scope = value;
    else if (flag === '--file') files.push(value);
    else jsonPath = value;
  }
  const plan = createVerificationPlan({ scope, files });
  const directory = path.join(
    repositoryRoot,
    'work',
    'verification',
    `${new Date().toISOString().replaceAll(/[:.]/g, '-')}-${process.pid}`
  );
  const reportPath = path.resolve(
    repositoryRoot,
    jsonPath ?? path.join(directory, 'result.json')
  );
  const report = {
    ...plan,
    startedAt: new Date().toISOString(),
    status: dryRun ? 'not-run' : 'running',
    results: [],
    clientParity: 'not-evaluated',
  };
  if (dryRun) {
    if (jsonPath) {
      await mkdir(path.dirname(reportPath), { recursive: true });
      await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    }
    console.log(JSON.stringify(report, null, 2));
    return { exitCode: 0, report };
  }
  await mkdir(directory, { recursive: true });
  await mkdir(path.dirname(reportPath), { recursive: true });
  const save = () =>
    writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  await save();
  for (const stage of plan.stages) {
    console.log(`\n验证：${stage.id}`);
    let result;
    try {
      result = await execute(stage, {
        repositoryRoot,
        logPath: path.join(directory, `${stage.id}.log`),
      });
    } catch (error) {
      result = { id: stage.id, status: 'fail', error: error.message };
    }
    report.results.push(result);
    await save();
    if (result.status !== 'pass' || result.exitCode !== 0) break;
  }
  report.status =
    report.results.length === plan.stages.length &&
    report.results.every(
      result => result.status === 'pass' && result.exitCode === 0
    )
      ? 'pass'
      : 'fail';
  report.finishedAt = new Date().toISOString();
  await save();
  console.log(`\n${scope}: ${report.status.toUpperCase()} — ${reportPath}`);
  return { exitCode: report.status === 'pass' ? 0 : 1, report };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  runVerification()
    .then(result => {
      process.exitCode = result.exitCode;
    })
    .catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
