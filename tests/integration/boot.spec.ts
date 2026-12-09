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
const errorsByPage = new WeakMap<Page, string[]>();

test.afterEach(async ({ page }) => {
  const errors = errorsByPage.get(page);
  if (errors) expect(errors).toEqual([]);
});

/** Opens the build and collects every page error and console error. */
async function open(page: Page, query: string): Promise<string[]> {
  let errors = errorsByPage.get(page);
  if (!errors) {
    errors = [];
    errorsByPage.set(page, errors);
    page.on('pageerror', e => errors!.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors!.push(m.text()); });
  }
  await page.goto(build(query));
  // Until the game installs its hook, window.game is the canvas (an element's id is a window
  // property), so wait for the hook itself: a library may start after the page has loaded.
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

/** Clicks a stance card in the DOM, as a real player would. */
async function choose(page: Page, index = 0): Promise<void> {
  // The title sheet is still sliding out while the stance sheet drops in, and both have
  // .hit buttons: wait until the stance sheet has settled before clicking one of its cards.
  await expect(page.getByText('选一种姿态开始这一局')).toBeVisible();
  await settleInterface(page);
  await page.locator('.screen .hit').nth(index).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
}

/** Waits for finite UI entrances; infinite paper breathing stays alive. */
async function settleInterface(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let pass = 0; pass < 2; pass++) {
      const finite = document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity);
      await Promise.allSettled(finite.map(a => a.finished));
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
  });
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

test('the real title → stance → keyboard route starts a moving run', async ({ page }) => {
  await open(page, 'manual=1');
  await page.getByRole('button', { name: '开始游戏' }).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('stance');
  await choose(page, 0);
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
});

test('Space activates the focused primary button once', async ({ page }) => {
  await open(page, 'manual=1');
  await page.getByRole('button', { name: '开始游戏' }).focus();
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('stance');
  await expect(page.getByText('选一种姿态开始这一局')).toBeVisible();
  expect(await page.locator('.screen').count()).toBe(1);
});

test('?scene=pause opens a real pause sheet over a valid run', async ({ page }) => {
  await open(page, 'manual=1&scene=pause');
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
  await expect(page.getByText('战斗已经停住')).toBeVisible();
  expect(await page.locator('.screen button').count()).toBeGreaterThanOrEqual(2);
  expect(await page.evaluate(() => (window.game!.state as { clock: { paused: boolean } }).clock.paused)).toBe(true);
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
  // Releasing the right mouse button must not end the held left-button walk.
  await page.mouse.down({ button: 'right' });
  await page.mouse.up({ button: 'right' });
  const afterRightRelease = await page.evaluate(() => {
    const g = window.game!, before = (g.state as { player: { x: number } }).player.x;
    g.step(30);
    return (g.state as { player: { x: number } }).player.x - before;
  });
  await page.mouse.up({ button: 'left' });
  expect(pointerMoved).toBeGreaterThan(0);
  expect(keyboard).toBeLessThan(0);
  expect(afterRightRelease).toBeGreaterThan(0);
});

test('the real animation loop advances time and keyboard movement', async ({ page }) => {
  await open(page, 'seed=7&scene=play');
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => page.evaluate(() => (window.game!.state as { t: number }).t)).toBeGreaterThan(0.2);
  await expect.poll(() => page.evaluate(() => (window.game!.state as { player: { x: number } }).player.x)).toBeGreaterThan(20);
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
  await page.evaluate(() => { const g = window.game!; g.hold('ArrowRight', true); g.press('KeyP'); g.step(); g.hold('ArrowRight', false); });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
  const paused = await page.evaluate(() => {
    const g = window.game!, state = g.state as { t: number; player: { x: number; vx: number; vy: number } };
    return { t: state.t, x: state.player.x, vx: state.player.vx, vy: state.player.vy };
  });
  await page.evaluate(() => window.game!.step(60));
  const still = await page.evaluate(() => {
    const state = window.game!.state as { t: number; player: { x: number } };
    return { t: state.t, x: state.player.x };
  });
  expect(still).toEqual({ t: paused.t, x: paused.x });
  expect(paused.vx).toBe(0);
  expect(paused.vy).toBe(0);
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

test('title, stance, movement and pause screens render without errors', async ({ page }, testInfo) => {
  // Package runs do not rewrite reviewed evidence. Set UPDATE_U1_EVIDENCE=1
  // only when intentionally archiving a new visual baseline.
  const output = process.env.UPDATE_U1_EVIDENCE === '1' ? evidence : testInfo.outputPath('screens');
  mkdirSync(output, { recursive: true });
  await open(page, 'manual=1');
  await expect(page.locator('.screen button').first()).toBeVisible();
  await settleInterface(page);
  await page.screenshot({ path: resolve(output, 'title.png') });
  await page.locator('.screen .hit').first().click();
  await expect(page.getByText('选一种姿态开始这一局')).toBeVisible();
  await expect(page.locator('.screen .hit').first()).toBeVisible();
  await settleInterface(page);
  await page.screenshot({ path: resolve(output, 'stance.png') });
  await choose(page, 0);
  await page.evaluate(() => { const g = window.game!; g.hold('ArrowRight', true); g.step(45); g.hold('ArrowRight', false); });
  await page.screenshot({ path: resolve(output, 'field.png') });
  await page.evaluate(() => { const g = window.game!; g.press('KeyP'); g.step(); });
  await expect(page.getByText('战斗已经停住')).toBeVisible();
  await expect(page.getByRole('button', { name: '继续' })).toBeVisible();
  await settleInterface(page);
  await page.screenshot({ path: resolve(output, 'pause.png') });
});
