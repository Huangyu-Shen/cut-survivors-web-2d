// Plan 0.1.6 U4, on the single-file build from disk: the chart page, the damage
// page's chart views, the data file and the recent-runs list.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { guardPageErrors, open, settleInterface } from './helpers';

guardPageErrors();

const SHOTS = 'production/qa/evidence';

/** Presses a button by its text once the sheet has stopped moving. */
async function click(page: Page, name: string): Promise<void> {
  await settleInterface(page);
  await page.getByRole('button', { name, exact: true }).click();
}

/** Plays `seconds` of battle with two weapons and no level-up sheets. */
async function fight(page: Page, seconds: number): Promise<void> {
  await page.evaluate(total => {
    const game = window.game!;
    const run = game.state as { maxLevelCap: number; player: { hp: number; maxHp: number } };
    run.maxLevelCap = 1;
    run.player.maxHp = run.player.hp = 100000;
    for (let second = 0; second < total; second++) {
      game.hold(['KeyD', 'KeyS', 'KeyA', 'KeyW'][Math.floor(second / 6) % 4]!, true);
      game.step(60, false);
      game.hold('KeyD', false); game.hold('KeyS', false); game.hold('KeyA', false); game.hold('KeyW', false);
    }
    game.step(1);
  }, seconds);
}

async function endRun(page: Page): Promise<void> {
  // The travelling merchant may be open by now; leave it so the pause menu can show.
  const leave = page.getByRole('button', { name: '离开', exact: true });
  if (await leave.isVisible()) { await click(page, '离开'); await settleInterface(page); }
  await page.evaluate(() => { window.game!.press('KeyP'); window.game!.step(1); });
  await click(page, '结束这一局');
  await expect(page.getByRole('button', { name: '保存数据发给黄鱼' })).toBeVisible();
}

test('Covers AE5/AE6. the chart pages, the damage views and the data file work offline', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, 'scene=play&manual=1&build=w_fireball,w_boomerang');
  await fight(page, 90);
  await endRun(page);
  await settleInterface(page);
  await page.screenshot({ path: `${SHOTS}/v016-settlement.png` });

  await click(page, '数据图表');
  for (const [index, tab] of ['伤害', '走势', '生存', '节奏', '经济', '走位', '受伤时段', '性能'].entries()) {
    await click(page, tab);
    await expect(page.locator('svg.chart').first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/v016-chart-${index + 1}.png` });
  }
  await click(page, '[Esc] 返回');

  await click(page, '查看伤害');
  await click(page, '占比');
  await expect(page.locator('svg.chart')).toHaveCount(1);
  await page.screenshot({ path: `${SHOTS}/v016-damage-share.png` });
  await click(page, '走势');
  await click(page, '表格');
  await expect(page.locator('svg.chart')).toHaveCount(0);
  await click(page, '[Esc/Tab] 返回');

  await settleInterface(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '保存数据发给黄鱼' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^剪纸幸存者-数据-.+\.txt$/);
  const text = readFileSync(await download.path(), 'utf8');
  expect(text).toContain('状态：已结束');
  expect(text).toContain('[时间点]');
});

test('Covers AE1. frames are in the file without ever turning the monitor on', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 'scene=play');
  await page.waitForTimeout(7000);
  await page.keyboard.press('KeyP');
  await click(page, '结束这一局');
  await settleInterface(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '保存数据发给黄鱼' }).click()]);
  const rows = readFileSync(await download.path(), 'utf8').split('[时间点]\n')[1]!.split('\n\n')[0]!.split('\n').slice(1);
  expect(rows.some(row => Number(row.split(',')[12]) > 0)).toBe(true);
});

test('Covers AE4. a run left halfway can still be saved from the title', async ({ page }) => {
  await open(page, 'scene=play&manual=1');
  await fight(page, 10);
  await open(page, 'manual=1');
  await click(page, '最近对局');
  await expect(page.getByText('未完成')).toBeVisible();
  await settleInterface(page);
  await page.screenshot({ path: `${SHOTS}/v016-recent-runs.png` });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /未完成/ }).click()]);
  expect(readFileSync(await download.path(), 'utf8')).toContain('状态：未完成');
});

test('five kept runs fit the recent-runs sheet', async ({ page }) => {
  await open(page, 'manual=1');
  await page.evaluate(() => localStorage.setItem('cut-survivors.runs.v1', JSON.stringify(
    Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, startedAt: '2026/12/11 12:00:00', label: '御剑者 · 追锋 · 23:10 · Lv25', finished: true, text: 'x' })),
  )));
  await click(page, '最近对局');
  await settleInterface(page);
  await expect(page.getByRole('button', { name: /已结束/ })).toHaveCount(5);
  await page.waitForTimeout(1200);
  await settleInterface(page);
  const boxes = await page.getByRole('button', { name: /已结束/ }).evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
  expect(boxes).toHaveLength(5);
  const width = page.viewportSize()!.width;
  expect(boxes.every(box => box.left >= 0 && box.right <= width)).toBe(true);
  await page.screenshot({ path: `${SHOTS}/v016-recent-runs.png` });
});

test('a death at the right edge of a time chart keeps its label on the chart', async ({ page }) => {
  await open(page, 'scene=play&manual=1');
  await fight(page, 20);
  await page.evaluate(() => {
    const game = window.game!;
    (game.state as { player: { hp: number } }).player.hp = 1;
    for (let i = 0; i < 600 && game.scene === 'play'; i++) game.step(60, false);
    game.step(1);
  });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('settlement');
  await click(page, '数据图表');
  await click(page, '生存');
  await settleInterface(page);
  const inside = await page.locator('svg.chart').first().evaluate(svg => {
    const label = [...svg.querySelectorAll('text')].find(t => t.textContent === '死亡');
    if (!label) return false;
    const a = label.getBoundingClientRect(), b = svg.getBoundingClientRect();
    return a.left >= b.left && a.right <= b.right;
  });
  expect(inside).toBe(true);
  await page.screenshot({ path: `${SHOTS}/v016-chart-death.png` });
});
