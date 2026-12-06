// Playwright: the single-file build opened from disk, driven through the
// game-state hook (src/hook.ts). npm run smoke runs only the @boot test.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const config = JSON.parse(readFileSync('data/config.json', 'utf8'));
const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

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

test('boots to the title screen with no errors @boot', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  expect(await page.evaluate(() => window.game!.scene)).toBe('title');
  const size = await page.locator('#game').boundingBox();
  expect(size && size.width > 0 && size.height > 0).toBe(true);
  expect(errors).toEqual([]);
});

test('the build says which one it is and asks the network for nothing @boot', async ({ page }) => {
  const remote: string[] = [];
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) remote.push(r.url()); });
  await open(page, 'manual=1');
  await page.evaluate(() => { window.game!.press('Enter'); window.game!.step(60); });
  // npm run package builds and checks with the same label; any other build is dev.
  expect(await page.locator('html').getAttribute('data-build')).toBe(process.env.VITE_BUILD_LABEL || 'dev');
  expect(remote).toEqual([]);
});

test('a scripted run moves the square, and the same seed repeats it exactly', async ({ page }) => {
  // ?manual=1 stops the loop, so only step() moves the game: one mechanism, no fake clock.
  async function run(): Promise<{ scene: string; moved: number; state: unknown }> {
    await open(page, 'manual=1&seed=7');
    return page.evaluate(() => {
      const g = window.game!;
      g.press('Enter'); g.step();
      const x0 = (g.state as { x: number }).x;
      g.hold('ArrowRight', true); g.step(60); g.hold('ArrowRight', false);
      return { scene: g.scene, moved: (g.state as { x: number }).x - x0, state: g.state };
    });
  }
  const first = await run();
  expect(first.scene).toBe('play');
  expect(first.moved).toBeCloseTo(config.speed.value, 6);
  expect(await run()).toEqual(first);
});

test('P pauses the run, steps move nothing while paused, and P resumes', async ({ page }) => {
  await open(page, 'manual=1');
  const seen = await page.evaluate(() => {
    const g = window.game!;
    const x = (): number => (g.state as { x: number }).x;
    g.press('Enter'); g.step();
    g.press('KeyP'); g.step();
    const paused = g.scene, x0 = x();
    g.hold('ArrowRight', true); g.step(30);
    const movedWhilePaused = x() - x0;
    g.press('KeyP'); g.step(); g.step(30);
    return { paused, movedWhilePaused, resumed: g.scene, movedAfter: x() - x0 };
  });
  expect(seen.paused).toBe('pause');
  expect(seen.movedWhilePaused).toBe(0);
  expect(seen.resumed).toBe('play');
  expect(seen.movedAfter).toBeGreaterThan(0);
});
