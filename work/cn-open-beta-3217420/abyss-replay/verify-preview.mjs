import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';

const filename = process.argv[2];
if (!filename) throw new Error('请传入原始战报路径');
const evidence = JSON.parse(readFileSync(new URL('recalculation-final.json', import.meta.url)));
const service = await preview({
  mode: 'cn-boss-public-beta', build: { outDir: 'work/cn-open-beta-3217420/abyss-replay/preview-dist' },
  preview: { host: '127.0.0.1', port: 5304, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  const errors = [], external = [];
  const address = 'http://127.0.0.1:5304';
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(address))
      external.push(new URL(request.url()).origin);
  });
  await page.goto(address + '/#/workbench');
  await page.getByTestId('workbench-open-battle-lab').click();
  const lab = page.getByTestId('cn-battle-lab');
  await lab.getByRole('button', { name: '国服日志' }).click();
  await lab.getByTestId('cn-lab-log-file').setInputFiles(filename);
  const rounds = lab.getByTestId('cn-lab-abyss-round');
  await expect(rounds.locator('option')).toHaveCount(2);
  const format = new Intl.NumberFormat('zh-CN');
  const browserRuns = [];
  for (const [index, round] of evidence.rounds.entries()) {
    await rounds.selectOption(String(index));
    const boss = round.targets[0];
    await expect(lab.getByTestId('cn-lab-log-source')).toContainText(boss.name);
    await expect(lab.getByTestId('cn-lab-log-metrics')).toContainText(format.format(round.observed.hpDamage));
    const started = Date.now();
    await lab.getByTestId('cn-lab-abyss-recalculate').click();
    const result = lab.getByTestId('cn-lab-abyss-calculation');
    await expect(result).toContainText(format.format(boss.reference.appliedTotals.enemyHpDamage), { timeout: 210000 });
    await expect(result).toContainText(format.format(boss.observed.hpDamage));
    browserRuns.push({ roomId: round.room.roomId, result: await result.innerText(), wallMs: Date.now() - started });
    console.log(browserRuns.at(-1));
  }
  await lab.getByRole('button', { name: '关闭实验室' }).click();
  const tabs = page.getByRole('tab');
  const before = await tabs.count();
  await page.getByTestId('workbench-import-project-file').setInputFiles(filename);
  for (const scenario of ['恒溯圜影Ⅱ · 烈豹 · 实战轴', '恒溯圜影Ⅱ · 风剪鹰 · 实战轴'])
    await expect(page.getByRole('tab', { name: scenario })).toBeVisible({ timeout: 30000 });
  await expect(tabs).toHaveCount(before + 2);
  await expect(page.getByTestId('cn-captured-axis-status')).toContainText('73 次可编辑施放');
  await page.reload();
  await page.getByRole('tab', { name: '恒溯圜影Ⅱ · 烈豹 · 实战轴' }).click();
  await expect(page.getByTestId('cn-captured-axis-status')).toContainText('18 次可编辑施放');
  await page.getByTestId('workbench-open-battle-lab').click();
  await lab.getByRole('button', { name: '关闭实验室' }).click();
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  writeFileSync(new URL('browser-verification.json', import.meta.url), JSON.stringify({
    browser: 'Edge', sourceSha256: evidence.sourceSha256, browserRuns,
    restoredRoundsAfterReload: 2, errors, external,
  }, null, 2) + '\n');
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => service.httpServer.close(error => error ? reject(error) : resolve()));
}
