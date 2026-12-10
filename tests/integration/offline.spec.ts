// The friend's offline loop, on the single-file build opened from disk with
// file:// (R8/AE4): each stance starts through the real title flow with its
// authored stats, the core interactions run, a preference and the codex unlock
// survive a reload, and a refused clipboard still hands over the full battle
// report. Nothing here may ask the network for anything.
import { expect, test, type Page } from '@playwright/test';
import { characters, choose, guardPageErrors, open, settleInterface } from './helpers';

guardPageErrors();

const remoteByPage = new WeakMap<Page, string[]>();

/** Collects every request that would leave the machine; the offline build must make none. */
function watchNetwork(page: Page): void {
  if (remoteByPage.has(page)) return;
  const remote: string[] = [];
  remoteByPage.set(page, remote);
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) remote.push(r.url()); });
}

test.afterEach(async ({ page }) => {
  const remote = remoteByPage.get(page);
  if (remote) expect(remote, 'the offline build never asks the network').toEqual([]);
});

test('both stances reach the main battlefield offline with their authored stats and zero remote requests', async ({ page }) => {
  watchNetwork(page);
  for (const [index, character] of characters.entries()) {
    await open(page, 'manual=1');
    await page.getByRole('button', { name: '开始游戏' }).click();
    await choose(page, index);
    const state = await page.evaluate(() => {
      const run = window.game!.state as { character: { id: string }; player: { hp: number; maxHp: number; speed: number } };
      return { id: run.character.id, ...run.player };
    });
    expect(state).toMatchObject({ id: character.id, hp: character.maxHp, maxHp: character.maxHp, speed: character.speed });
  }
});

test('the offline run moves, pauses, resumes and answers a level-up choice', async ({ page }) => {
  watchNetwork(page);
  await open(page, 'manual=1&seed=7&scene=play');
  const before = await page.evaluate(() => {
    const state = window.game!.state as { t: number; player: { x: number } };
    return { t: state.t, x: state.player.x };
  });
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => window.game!.step(30));
  await page.keyboard.up('ArrowRight');
  const after = await page.evaluate(() => {
    const state = window.game!.state as { t: number; player: { x: number } };
    return { t: state.t, x: state.player.x };
  });
  expect(after.t).toBeGreaterThan(before.t);
  expect(after.x).toBeGreaterThan(before.x);

  await page.evaluate(() => { const g = window.game!; g.press('KeyP'); g.step(1, true); });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
  const paused = await page.evaluate(() => {
    const state = window.game!.state as { t: number; player: { x: number } };
    return { t: state.t, x: state.player.x };
  });
  await page.evaluate(() => window.game!.step(60));
  expect(await page.evaluate(() => {
    const state = window.game!.state as { t: number; player: { x: number } };
    return { t: state.t, x: state.player.x };
  })).toEqual(paused);
  await page.evaluate(() => { const g = window.game!; g.press('KeyP'); g.step(1, true); });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');

  const held = await page.evaluate(() => {
    const g = window.game!, r = g.state as { level: number; xp: number; xpCurve: [number, number][]; cardStates: unknown[]; pickups: unknown[]; player: { x: number; y: number } };
    const held = r.cardStates.length;
    const next = r.xpCurve.find(([level]) => level === r.level + 1)?.[1] ?? 64;
    r.pickups.push({ id: 9_100_000 + r.level, kind: 'xp', x: r.player.x, y: r.player.y, value: Math.max(1, next - r.xp + 1) } as never);
    g.step(1, false);
    return held;
  });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('choice');
  await settleInterface(page);
  await page.locator('.screen button.card').first().click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  expect(await page.evaluate(() => (window.game!.state as { cardStates: unknown[] }).cardStates.length)).toBeGreaterThan(held);
});

test('the offline merchant announces, sells a heal and lets the run continue', async ({ page }) => {
  watchNetwork(page);
  await open(page, 'manual=1&seed=7&scene=play');
  const phases = await page.evaluate(() => {
    const g = window.game!, r = g.state as { cardStates: unknown[]; clock: { elapsed: number }; player: { hp: number; maxHp: number }; merchant: { phase: string } };
    r.player.hp = r.player.maxHp = 100000; r.cardStates.length = 0; // the crowd and any level-up are not what this test is about
    r.clock.elapsed = 62; // the first visit is at 75 s, announced 10 s before
    const seen: string[] = [];
    for (let i = 0; i < 60 * 18; i++) {
      (r as never as { enemies: { enemies: unknown[] } }).enemies.enemies.length = 0;
      g.step(1, false);
      if (seen[seen.length - 1] !== r.merchant.phase) seen.push(r.merchant.phase);
    }
    return seen;
  });
  // Area F U5: he now walks in from beyond the screen edge before he is in town.
  expect(phases, 'announced, walks in from off screen, then in town').toEqual(['absent', 'announcing', 'arriving', 'present']);
  const before = await page.evaluate(() => {
    const g = window.game!, r = g.state as { player: { x: number; y: number; hp: number }; gold: number; merchant: { x: number; y: number } };
    r.player.hp = 10; r.gold = 500;
    r.player.x = r.merchant.x; r.player.y = r.merchant.y;
    g.step(2, true);
    return { hp: r.player.hp, scene: g.scene };
  });
  expect(before.scene, 'walking up opens the stall').toBe('shop');
  await expect(page.getByText('行脚商人')).toBeVisible();
  await page.getByText('回血', { exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window.game!.state as { player: { hp: number } }).player.hp)).toBeGreaterThan(before.hp);
  await page.getByRole('button', { name: '离开' }).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
});

test('a preference and a codex unlock survive a reload in the same browser', async ({ page }) => {
  watchNetwork(page);
  // Only the first document clears storage; the reload must keep what was saved.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('offline-seeded')) {
      localStorage.clear();
      sessionStorage.setItem('offline-seeded', '1');
    }
  });
  await open(page, 'manual=1');
  await page.getByRole('button', { name: '开始游戏' }).click();
  await choose(page, 0);
  await page.evaluate(() => window.game!.step(2, true));
  // A real run unlocks its starting weapon in the codex.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cut-survivors.codex.v1'))).not.toBeNull();
  // Turn screen shake off from the pause sheet's settings.
  await page.evaluate(() => { const g = window.game!; g.press('KeyP'); g.step(1, true); });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
  await page.getByRole('button', { name: '设置' }).click();
  await expect(page.getByRole('switch', { name: '震屏' })).toBeVisible();
  await page.getByRole('switch', { name: '震屏' }).click();
  await expect(page.getByRole('switch', { name: '震屏' })).toHaveAttribute('aria-checked', 'false');

  await page.reload();
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  expect(await page.evaluate(() => window.game!.prefs)).toMatchObject({ screenShake: false });
  const codex = await page.evaluate(() => JSON.parse(localStorage.getItem('cut-survivors.codex.v1')!) as { seenCards: string[] });
  expect(codex.seenCards, 'the starting weapon stays unlocked').toContain(characters[0]!.startingWeapon);
});

test('a refused clipboard opens the report fallback with the full battle report', async ({ page }) => {
  watchNetwork(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) },
    });
  });
  await open(page, 'manual=1&seed=7&scene=play');
  await page.evaluate(() => {
    const g = window.game!, r = g.state as { player: { hp: number; safeFor: number } };
    r.player.hp = 0;
    r.player.safeFor = 0;
    g.step(1, true);
  });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('settlement');
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: '一键复制战报' }).click();
  const area = page.locator('textarea.copy-text');
  await expect(area).toBeVisible();
  await expect(page.getByText('剪贴板不可用')).toBeVisible();
  const fallback = await area.evaluate(field => ({
    value: field.value,
    readOnly: field.readOnly,
    focused: document.activeElement === field,
    start: field.selectionStart,
    end: field.selectionEnd,
  }));
  // Every report field except 死亡来源, which the report only prints when the
  // hero was actually hit (that branch is covered by the settlement fixture in
  // readability.spec.ts).
  for (const marker of [
    '结果：', '版本：', '种子：7', '姿态：', '主 / 副流派：', '等级：', '总击杀：', '生存时长：',
    '逐层：', '总有效伤害：', '总承伤：', '持卡：', '已剪卡：',
  ]) {
    expect(fallback.value, `${marker} is in the fallback report`).toContain(marker);
  }
  expect(fallback.value).not.toContain('{');
  expect(fallback.readOnly, 'the fallback field is read-only').toBe(true);
  expect(fallback.focused, 'the fallback field is focused').toBe(true);
  expect(fallback.start).toBe(0);
  expect(fallback.end, 'the whole report is selected').toBe(fallback.value.length);
});
