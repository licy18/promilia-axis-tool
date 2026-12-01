import { defineConfig } from '@playwright/test';
import productionConfig from './playwright.production.config.js';

// Explicit P0-A production-preview config: never invoke the historical
// production reporter path or reuse its Playwright test-results directory.
// A per-invocation directory preserves earlier failures and their traces.
// The main runner seeds this before workers spawn; workers inherit the same id.
const runId = process.env.PROMILIA_P0A_RUN_ID ??=
  new Date().toISOString().replace(/[:.]/g, '-');
const artifactRoot = `work/visual-p0a/browser-${runId}`;

export default defineConfig({
  ...productionConfig,
  testMatch: 'cn-planning.spec.js',
  outputDir: `${artifactRoot}/test-results`,
  reporter: [
    ['list'],
    [
      './scripts/production-preview-reporter.mjs',
      { outputFile: `${artifactRoot}/production-preview-acceptance.json` },
    ],
  ],
  use: {
    ...productionConfig.use,
    screenshot: 'on',
  },
});
