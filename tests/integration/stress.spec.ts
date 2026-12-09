// The stress page's single-file build, driven through the game-state hook, and
// the proof that the friend build cannot reach it.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MARK = 'cut-survivor-stress';

interface Battle {
  hero: { x: number; y: number };
  kills: number;
  onField: Record<string, number>;
}

async function open(page: Page, file: string, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${pathToFileURL(resolve(file)).href}?${query}`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step), { timeout: 20000 }).toBe('function');
  return errors;
}

const stress = (page: Page, query: string): Promise<string[]> => open(page, 'dist-stress/stress.html', query);
const battle = (page: Page): Promise<Battle> => page.evaluate(() => window.game!.state as Battle);

test('the stress page keeps 2000 enemies on the field with everything else around them', async ({ page }) => {
  const errors = await stress(page, 'manual=1');
  const flashes = await page.evaluate(() => {
    const g = window.game!;
    g.step(300, false);
    // A hit flash lives a handful of frames while a weapon fires about once a
    // second, so sample a whole cycle: the last drawn frame need not be a hit.
    let most = 0;
    for (let i = 0; i < 90; i++) { g.step(1); most = Math.max(most, g.stats()?.batch?.flash ?? 0); }
    return most;
  });
  const now = await battle(page);
  expect(flashes, 'the crowd batch draws hit-flash frames').toBeGreaterThan(0);
  expect(now.onField.normals).toBeGreaterThanOrEqual(2000);
  for (const thing of ['elites', 'foeShots', 'xp', 'pickups', 'warnings', 'summons', 'numbers', 'crowd', 'loot']) {
    expect(now.onField[thing]).toBeGreaterThan(0);
  }
  expect(now.onField.leaks).toBe(0);
  expect(now.onField.overflow).toBe(0);
  expect(now.kills).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('arrows move the hero, except in a measured run, which follows its own route', async ({ page }) => {
  await stress(page, 'manual=1');
  const free = await battle(page);
  await page.evaluate(() => { window.game!.hold('ArrowUp', true); window.game!.step(30, false); });
  expect((await battle(page)).hero.y).toBeLessThan(free.hero.y);
  await page.evaluate(() => { window.game!.press('Enter'); window.game!.step(1, false); window.game!.step(30, false); });
  const measured = await battle(page);
  expect(await page.evaluate(() => window.game!.scene)).toBe('measuring');
  expect(measured.hero.y).toBe(free.hero.y);
  expect(measured.hero.x).toBeGreaterThan(free.hero.x);
});

test('the friend build does not hold the stress page', async ({ page }) => {
  expect(readFileSync('dist-stress/stress.html', 'utf8')).toContain(MARK);
  expect(readFileSync('dist-single/index.html', 'utf8')).not.toContain(MARK);
  await open(page, 'dist-single/index.html', 'manual=1&scene=stress');
  expect(await page.evaluate(() => window.game!.scene)).toBe('title');
});
