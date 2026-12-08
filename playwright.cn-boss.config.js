import { defineConfig } from '@playwright/test';
import production from './playwright.production.config.js';
const runId=process.env.PROMILIA_BOSS_RUN_ID??=new Date().toISOString().replace(/[:.]/g,'-');
const port=Number(process.env.PROMILIA_BOSS_E2E_PORT??5187);
const site=process.env.PROMILIA_BOSS_DIST_DIR??'dist-cn-development';
export default defineConfig({
  ...production,
  testMatch:['cn-boss-release.spec.js','cn-boss-workbench-ux.spec.js','cn-boss-continuous-ux.spec.js'],workers:1,
  outputDir:`work/cn-boss-release/browser-${runId}`,
  reporter:[['list'],['./scripts/cn-boss-preview-reporter.mjs',{outputFile:process.env.PROMILIA_BOSS_ACCEPTANCE_OUTPUT}]],
  use:{...production.use,baseURL:`http://127.0.0.1:${port}`,screenshot:'on'},
  webServer:{command:`npm run preview -- --outDir ${site} --host 127.0.0.1 --port ${port} --strictPort`,
    url:`http://127.0.0.1:${port}`,reuseExistingServer:process.env.PROMILIA_BOSS_E2E_USE_EXISTING==='1',timeout:120000},
});
