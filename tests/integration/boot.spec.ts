// Playwright: the single-file build opened from disk, driven through the
// game-state hook (src/hook.ts). npm run smoke runs only the @boot test.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const characters = JSON.parse(readFileSync('data/characters.json', 'utf8')).characters as {
  id: string; maxHp: number; speed: number;
}[];
const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const evidence = 'production/qa/evidence/u1-run';

/** Opens the build and collects every page error and console error. */
async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(query));
  // Until the game installs its hook, window.game is the canvas (an element's id is a window
  // property), so wait for the hook itself: a library may start after the page has loaded.
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

/** Clicks a stance card in the DOM, as a real player would. */
async function choose(page: Page, index = 0): Promise<void> {
  await page.locator('.screen .hit').nth(index).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
}

test('boots to the paper title screen with no errors @boot', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  expect(await page.evaluate(() => window.game!.scene)).toBe('title');
  await expect(page.getByText('Cut Survivor', { exact: true })).toBeVisible();
  const size = await page.locator('#game').boundingBox();
  expect(size && size.width > 0 && size.height > 0).toBe(true);
  expect(errors).toEqual([]);
});

test('the build says which one it is and asks the network for nothing @boot', async ({ page }) => {
  const remote: string[] = [];
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) remote.push(r.url()); });
  await open(page, 'manual=1');
  await page.locator('.screen .hit').first().click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('stance');
  // npm run package builds and checks with the same label; any other build is dev.
  expect(await page.locator('html').getAttribute('data-build')).toBe(process.env.VITE_BUILD_LABEL || 'dev');
  expect(remote).toEqual([]);
});

test('both stances start with their authored health and speed', async ({ page }) => {
  for (const [index, character] of characters.entries()) {
    await open(page, 'manual=1');
    await page.locator('.screen .hit').first().click();
    await choose(page, index);
    const state = await page.evaluate(() => {
      const run = window.game!.state as { character: { id: string }; player: { hp: number; maxHp: number; speed: number } };
      return { id: run.character.id, ...run.player };
    });
    expect(state).toMatchObject({ id: character.id, hp: character.maxHp, maxHp: character.maxHp, speed: character.speed });
  }
});

test('a scripted run moves, and the same seed repeats it exactly', async ({ page }) => {
  async function run(): Promise<{ scene: string; moved: number; state: unknown }> {
    await open(page, 'manual=1&seed=7&scene=play');
    return page.evaluate(() => {
      const g = window.game!;
      const x0 = (g.state as { player: { x: number } }).player.x;
      g.hold('ArrowRight', true); g.step(60); g.hold('ArrowRight', false);
      return { scene: g.scene, moved: (g.state as { player: { x: number } }).player.x - x0, state: g.state };
    });
  }
  const first = await run();
  expect(first.scene).toBe('play');
  expect(first.moved).toBeCloseTo(characters[0]!.speed, 6);
  expect(await run()).toEqual(first);
});

test('hold-left moves toward the cursor and keyboard input takes priority', async ({ page }) => {
  await open(page, 'manual=1&scene=play');
  const box = await page.locator('#game').boundingBox();
  if (!box) throw new Error('canvas has no box');
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down({ button: 'left' });
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
  const pointerMoved = await page.evaluate(() => {
    const g = window.game!, before = (g.state as { player: { x: number } }).player.x;
    g.step(30);
    return (g.state as { player: { x: number } }).player.x - before;
  });
  await page.keyboard.down('ArrowLeft');
  const keyboard = await page.evaluate(() => {
    const g = window.game!, before = (g.state as { player: { x: number } }).player.x;
    g.step(30);
    return (g.state as { player: { x: number } }).player.x - before;
  });
  await page.keyboard.up('ArrowLeft');
  await page.mouse.up();
  expect(pointerMoved).toBeGreaterThan(0);
  expect(keyboard).toBeLessThan(0);
});

test('the real animation loop advances time and keyboard movement', async ({ page }) => {
  await open(page, 'seed=7&scene=play');
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => page.evaluate(() => (window.game!.state as { t: number }).t)).toBeGreaterThan(0.2);
  expect(await page.evaluate(() => (window.game!.state as { player: { x: number } }).player.x)).toBeGreaterThan(20);
  await page.keyboard.up('ArrowRight');
});

test('losing window focus pauses the run', async ({ page }) => {
  await open(page, 'manual=1&scene=play');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.evaluate(() => window.game!.step());
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
  expect(await page.evaluate(() => (window.game!.state as { clock: { paused: boolean } }).clock.paused)).toBe(true);
});

test('P opens pause, freezes the clock and position, and P resumes', async ({ page }) => {
  await open(page, 'manual=1&scene=play');
  await page.evaluate(() => { const g = window.game!; g.press('KeyP'); g.step(); });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
  const paused = await page.evaluate(() => {
    const g = window.game!, state = g.state as { t: number; player: { x: number } };
    return { t: state.t, x: state.player.x };
  });
  await page.evaluate(() => window.game!.step(60));
  const still = await page.evaluate(() => {
    const state = window.game!.state as { t: number; player: { x: number } };
    return { t: state.t, x: state.player.x };
  });
  expect(still).toEqual(paused);
  await page.evaluate(() => { const g = window.game!; g.press('KeyP'); g.step(); });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  await page.evaluate(() => { const g = window.game!; g.hold('ArrowRight', true); g.step(30); });
  expect(await page.evaluate(() => (window.game!.state as { player: { x: number } }).player.x)).toBeGreaterThan(0);
});

test('the pause sheet can end the run and settlement can return to title', async ({ page }) => {
  await open(page, 'manual=1&scene=play');
  await page.evaluate(() => { const g = window.game!; g.press('KeyP'); g.step(); });
  await page.getByRole('button', { name: '结束这一局' }).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('settlement');
  await expect(page.getByText('这一局先到这里')).toBeVisible();
  await page.getByRole('button', { name: '回到标题' }).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('title');
});

test('observed title, stance, movement and pause screens are retained as evidence', async ({ page }) => {
  mkdirSync(evidence, { recursive: true });
  await open(page, 'manual=1');
  await page.waitForTimeout(900);
  await page.screenshot({ path: resolve(evidence, 'title.png') });
  await page.locator('.screen .hit').first().click();
  await expect(page.getByText('选一种姿态开始这一局')).toBeVisible();
  await page.waitForTimeout(1100);
  await page.screenshot({ path: resolve(evidence, 'stance.png') });
  await choose(page, 0);
  await page.evaluate(() => { const g = window.game!; g.hold('ArrowRight', true); g.step(45); g.hold('ArrowRight', false); });
  await page.screenshot({ path: resolve(evidence, 'field.png') });
  await page.evaluate(() => { const g = window.game!; g.press('KeyP'); g.step(); });
  await expect(page.getByText('战斗已经停住')).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: resolve(evidence, 'pause.png') });
});
