import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';

const files = process.argv.slice(2);
if (files.length !== 4) throw new Error('请依次传入原两路和新两路的战报');
const evidence = JSON.parse(readFileSync(new URL('team-hit-audit.json', import.meta.url)));
const service = await preview({
  mode: 'cn-boss-public-beta', build: { outDir: 'work/cn-open-beta-3217420/abyss-replay/team-preview-dist' },
  preview: { host: '127.0.0.1', port: 5308, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  const errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  const address = 'http://127.0.0.1:5308';
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== address) external.push(new URL(request.url()).origin);
  });
  await page.goto(address + '/#/workbench');
  await page.getByTestId('workbench-open-battle-lab').click();
  const lab = page.getByTestId('cn-battle-lab');
  await lab.getByRole('button', { name: '国服日志' }).click();
  const browserRuns = [];
  for (const [index, round] of evidence.rounds.entries()) {
    await lab.getByTestId('cn-lab-log-file').setInputFiles(files[index]);
    const target = round.targets[0];
    await expect(lab.getByTestId('cn-lab-log-source')).toContainText(String(round.roomId));
    const started = Date.now();
    await lab.getByTestId('cn-lab-abyss-recalculate').click();
    const result = lab.getByTestId('cn-lab-abyss-calculation');
    await expect(result).toContainText(`${target.rows.length} / ${target.contactCount} 笔可复算`, { timeout: 45000 });
    await expect(result).toContainText(`${target.exactCount} 笔一致`);
    await expect(lab.getByRole('columnheader', { name: '逐击复算' })).toBeVisible();
    browserRuns.push({ roomId: round.roomId, result: await result.innerText(), wallMs: Date.now() - started });
    console.log(browserRuns.at(-1));
  }
  await lab.getByRole('button', { name: '关闭实验室' }).click();
  const tabs = page.getByRole('tab');
  const before = await tabs.count();
  await page.getByTestId('workbench-import-project-file').setInputFiles(files[2]);
  const restored = page.getByRole('tab', { name: /恒溯圜影Ⅲ.*实战轴/ });
  await expect(restored).toBeVisible({ timeout: 30000 });
  await expect(tabs).toHaveCount(before + 1);
  await expect(page.getByTestId('cn-captured-axis-status')).toContainText('次可编辑施放');
  await page.reload();
  await restored.click();
  await expect(page.getByTestId('cn-captured-axis-status')).toContainText('次可编辑施放');
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  writeFileSync(new URL('team-audit-browser.json', import.meta.url), JSON.stringify({
    browser: 'Edge', sourceSha256: evidence.rounds.map(round => round.sha256), browserRuns,
    restoredAfterReload: true, errors, external,
  }, null, 2) + '\n');
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => service.httpServer.close(error => error ? reject(error) : resolve()));
}
