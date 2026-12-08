import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';

const [logFile, address = 'http://127.0.0.1:5186', scenario] = process.argv.slice(2);
const current = new URL(address);
const service = current.port === '5308' ? await preview({
  mode: 'cn-boss-public-beta',
  build: { outDir: 'work/cn-open-beta-3217420/abyss-replay/dist-manual-axis-preview' },
  preview: { host: current.hostname, port: Number(current.port), strictPort: true },
}) : null;
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const OriginalWorker = window.Worker;
    window.Worker = class extends OriginalWorker {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', ({ data }) => {
          if (data.report?.fixedBossMetrics) window.latestCombatReport = data.report;
        });
      }
      postMessage(message, ...rest) {
        if (message.kind === 'cn-planning' && message.resultMode === 'full') window.latestCombatInput = message.options;
        return super.postMessage(message, ...rest);
      }
    };
  });
  await page.goto(address + '/#/workbench');
  const entryAsset = await page.locator('script[type="module"][src^="/assets/index-"]').getAttribute('src');
  const example = page.getByTestId('cn-boss-release');
  const exampleMenu = example.locator(':scope > summary');
  if (!await example.evaluate(element => element.open)) await exampleMenu.click();
  await page.getByTestId('cn-boss-example-empty').click();
  if (await example.evaluate(element => element.open)) await exampleMenu.click();
  const close = page.getByTestId('cn-workbench-close-inspector');
  const target = page.getByTestId('cn-workbench-target');
  await target.click();
  await page.getByTestId('cn-target-abyss-room').selectOption('34870');
  await expect(page.getByTestId('cn-target-enemy-preview')).toContainText('深渊场景');
  await close.click();
  const build = page.locator('[data-testid="workbench-timeline-lane-label"][data-lane-id="actor-101010"]').getByTestId('cn-lane-build');
  await build.click();
  await page.getByTestId('cn-use-cultivation').check();
  await page.getByTestId('cn-character-level').fill('90');
  await page.getByTestId('cn-talent-rank').selectOption('7');
  await expect(page.getByTestId('cn-character-level')).toHaveValue('90');
  await page.getByTestId('cn-inspector-tab-pet').click();
  await page.getByTestId('cn-pet-select').selectOption('500755');
  await page.getByTestId('cn-pet-level').fill('33');
  await page.getByTestId('cn-pet-signature-level').fill('1');
  await page.getByText('奇波战斗面板', { exact: true }).click();
  await page.getByTestId('cn-pet-attribute-1').fill('337.39136');
  await page.getByTestId('cn-pet-attribute-229').fill('264.6763');
  await close.click();
  const entry = id => page.locator(`[data-testid="workbench-skill-entry"][data-skill-id="${id}"]`);
  await entry(10101012).click();
  const status = page.getByTestId('cn-timeline-status');
  await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });
  await page.getByTestId('workbench-open-runtime').click();
  const dialog = page.getByTestId('cn-combat-report');
  await expect(dialog.getByTestId('cn-score-dps')).toBeVisible({ timeout: 30000 });
  const summary = await page.evaluate(() => {
    const report = window.latestCombatReport, input = window.latestCombatInput;
    return { keys: Object.keys(input), actionCount: input.actions.length, level: input.baseline.characterLevel,
      roomId: report.targetEnemyPreset?.abyss?.roomId, pet: report.nativePets?.instances[0],
      roomEffect: report.timelineReview?.effectIntervals?.find(row => row.effectName === '增谐'),
      petModifiers: report.effects.petModifiers?.filter(row => /80%/.test(row.effectName)),
    };
  });
  assert.equal(summary.level, 90);
  assert.equal(summary.roomId, 34870);
  assert.equal(summary.pet?.panelSource, 'declared-combat-panel');
  assert.ok(Math.abs(summary.pet.attack - 337.39136) < 0.01);
  assert.ok(summary.roomEffect && summary.petModifiers.length === 1);
  assert.ok(!summary.keys.includes('observedDamageContacts') && !summary.keys.includes('recoveredAbyssCasts'));
  await dialog.getByRole('button', { name: '关闭公测报告' }).click();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await page.reload();
  await build.click();
  await expect(page.getByTestId('cn-character-level')).toHaveValue('90');
  await page.getByTestId('cn-inspector-tab-pet').click();
  await page.getByText('奇波战斗面板', { exact: true }).click();
  await expect(page.getByTestId('cn-pet-attribute-1')).toHaveValue('337.39136');
  await close.click();
  let gestures = null;
  if (scenario === 'gestures') {
    if (!await example.evaluate(element => element.open)) await exampleMenu.click();
    await page.getByTestId('cn-boss-example-empty').click();
    if (await example.evaluate(element => element.open)) await exampleMenu.click();
    await page.getByTestId('workbench-cn-character').selectOption('hero:101008');
    await page.getByRole('button', { name: '佩佩', exact: true }).click();
    await entry(10100812).click();
    await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });
    const single = page.getByTestId('cn-normal-single-entry');
    await single.click();
    const start = page.getByTestId('cn-planning-start-ms');
    await start.fill('6080');
    await start.press('Tab');
    await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });

    const timeline = page.getByTestId('workbench-timeline-grid-preview');
    const lane = page.locator('[data-testid="workbench-timeline-row"][data-lane-id="actor-101008"]');
    const duration = Number(await timeline.getAttribute('data-duration-ms'));
    await page.getByTestId('workbench-timeline-zoom-input').fill('1');
    await single.scrollIntoViewIfNeeded();
    const from = await single.boundingBox(), to = await lane.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width * 8200 / duration, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(lane.getByTestId('workbench-timeline-action')).toHaveCount(3);
    await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });
    await page.getByTestId('workbench-save-draft').click();
    await page.reload();
    await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });
    await page.getByTestId('workbench-open-runtime').click();
    await expect(dialog.getByTestId('cn-score-dps')).toBeVisible({ timeout: 30000 });
    gestures = await page.evaluate(() => {
      const report = window.latestCombatReport;
      const inputs = window.latestCombatInput.actions.filter(row => row.skillId === 10100801);
      return inputs.map(({ id, startMs, normalInputMode }) => {
        const gesture = report.normalInputGestures.find(row => row.actionId === id);
        const release = report.chargingInputs.find(row => row.actionId === gesture?.pressActionId);
        const group = report.triggeredSkillGroups.find(row => row.actionId === id);
        const hits = report.deltas.filter(row => group?.sourceActionIds.includes(row.actionId) &&
          row.trackKey === 'enemyHpDamage' && row.delta > 0);
        return { startMs, normalInputMode, press: gesture?.skillId, release: release?.targetSkillId, damage: hits.reduce((sum, hit) => sum + hit.delta, 0) };
      });
    });
    assert.deepEqual(gestures.map(row => row.startMs), [6080, 8200]);
    assert.ok(gestures.every(row => row.normalInputMode === 'tap' && row.press === 10100842 &&
      row.release >= 10100801 && row.release <= 10100804 && row.damage > 0), JSON.stringify(gestures));
    await dialog.getByRole('button', { name: '关闭公测报告' }).click();
  }
  let leavingFollowup = null;
  if (scenario === 'leaving-followup') {
    if (!await example.evaluate(element => element.open)) await exampleMenu.click();
    await page.getByTestId('cn-boss-example-empty').click();
    if (await example.evaluate(element => element.open)) await exampleMenu.click();
    await page.getByTestId('workbench-cn-character').selectOption('hero:109002');
    await page.getByTestId('workbench-cn-character-1').selectOption('hero:112002');
    await page.getByRole('button', { name: '夏儿', exact: true }).click();
    await entry(10900212).click();
    await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });
    await entry(10900210).click();
    const start = page.getByTestId('cn-planning-start-ms');
    await start.fill('1920');
    await start.press('Tab');
    await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });
    await page.getByTestId('cn-workbench-switch').click();
    await page.getByTestId('cn-team-add-switch').click();
    const switchTime = page.getByRole('spinbutton', { name: '队伍切人时点' });
    await switchTime.fill('2640');
    await switchTime.press('Tab');
    await close.click();
    await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });
    await page.getByRole('button', { name: '艾妮丝', exact: true }).click();
    await page.getByTestId('cn-normal-single-entry').click();
    await start.fill('2740');
    await start.press('Tab');
    await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });
    await page.getByTestId('workbench-save-draft').click();
    await page.reload();
    await expect(status).toHaveAttribute('data-status', 'ready', { timeout: 30000 });
    await page.getByTestId('workbench-open-runtime').click();
    await expect(dialog.getByTestId('cn-score-dps')).toBeVisible({ timeout: 45000 });
    leavingFollowup = await page.evaluate(() => {
      const report = window.latestCombatReport, input = window.latestCombatInput;
      const followup = report.triggeredSkillCasts.find(row => row.elementId === 109002383);
      const outgoing = report.playerSwitchExits.exits.find(row => row.actorId === 'actor-109002');
      const hits = report.deltas.filter(row => followup?.actionId && row.actionId === followup.actionId && row.trackKey === 'enemyHpDamage' && row.delta > 0);
      return { actions: input.actions.map(row => [row.type, row.actorCharacterId, row.startMs]),
        inputKeys: Object.keys(input), switchMs: outgoing.timeMs, leftMs: outgoing.leftAtMs,
        followup: followup && { executionStatus: followup.executionStatus, skillId: followup.skillId, form: followup.formIndex, timeMs: followup.timeMs },
        hits: hits.length, damage: hits.reduce((total, hit) => total + hit.delta, 0) };
    });
    assert.deepEqual(leavingFollowup.actions, [['skill', 109002, 0], ['skill', 109002, 1920], ['switch', 109002, 2640], ['skill', 112002, 2740]]);
    assert.equal(leavingFollowup.followup?.executionStatus, 'expanded-action', JSON.stringify(leavingFollowup));
    assert.equal(leavingFollowup.followup?.skillId, 10900241);
    assert.equal(leavingFollowup.followup?.form, 1);
    assert.ok(leavingFollowup.followup.timeMs > leavingFollowup.switchMs && leavingFollowup.followup.timeMs < leavingFollowup.leftMs);
    assert.ok(leavingFollowup.hits && leavingFollowup.damage && !leavingFollowup.inputKeys.includes('recoveredAbyssCasts'));
    await expect(dialog.getByTestId('cn-report-triggered-skill-casts')).toContainText('已执行派生');
    await dialog.getByRole('button', { name: '关闭公测报告' }).click();
  }
  let restored = null, restoredPepe = null;
  if (logFile) {
    await page.getByTestId('workbench-import-project-file').setInputFiles(logFile);
    await expect(page.getByRole('tab', { name: /恒溯圜影Ⅱ.*实战轴/ })).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId('cn-captured-axis-status')).toContainText('次可编辑施放');
    const menu = page.getByTestId('workbench-project-menu');
    if (!await menu.evaluate(element => element.open)) await menu.locator('summary').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('workbench-export-project').click()]);
    const stream = await download.createReadStream();
    let exported = '';
    for await (const chunk of stream) exported += chunk.toString('utf8');
    const project = JSON.parse(exported);
    const heavy = JSON.parse(JSON.stringify(project), (key, value) => {
      if (value?.skillId === 11200210 && value?.chargeDurationMs === 100) restored = { skillId: value.skillId, holdMs: value.chargeDurationMs };
      if (value?.skillId === 10100810 && value?.startMs === 20817 && value?.chargeDurationMs === 120)
        restoredPepe = { skillId: value.skillId, atMs: value.startMs, holdMs: value.chargeDurationMs };
      return value;
    });
    assert.ok(heavy && restored, '普通项目导出缺少日志恢复的 100 ms 重击');
    if (scenario === 'gestures') assert.ok(restoredPepe, '普通项目导出缺少重建的佩佩蓄力输入');
  }
  assert.deepEqual(errors, []);
  const receipt = { gestures: 'manual-axis-gesture-browser.json', 'leaving-followup': 'manual-axis-leaving-browser.json' }[scenario] ?? 'manual-axis-fix-browser.json';
  writeFileSync(new URL(receipt, import.meta.url),
    JSON.stringify({ address, entryAsset, summary, restored, restoredPepe, gestures, leavingFollowup, coldReload: true, errors }, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ address, entryAsset, level: summary.level, roomId: summary.roomId, pet: summary.pet?.name, restored, restoredPepe, gestures, leavingFollowup }));
} finally {
  await browser?.close();
  if (service) await new Promise((resolve, reject) => service.httpServer.close(error => error ? reject(error) : resolve()));
}
