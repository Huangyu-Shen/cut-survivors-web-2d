// Area D M1: the shipped battle draws its ordinary crowd, pickups and enemy
// shots as batch particles from one atlas, and a hit shows a sharp flash frame
// on top of the faded paper — both at once, at 2000-strong horde size.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const EVIDENCE = resolve('production/qa/evidence');

interface Stats {
  numbers: number;
  trauma: number;
  batch: { crowd: number; loot: number; foeShots: number; flash: number; overflow: number; leaks: number };
}

interface Battle {
  onField: Record<string, number>;
  batch: Stats['batch'];
}

async function open(page: Page, query = 'manual=1'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${pathToFileURL(resolve('dist-stress/stress.html')).href}?${query}`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.stats), { timeout: 20000 }).toBe('function');
  return errors;
}

const stats = (page: Page): Promise<Stats> => page.evaluate(() => window.game!.stats!() as Stats);
const battle = (page: Page): Promise<Battle> => page.evaluate(() => window.game!.state as Battle);

test('Covers D-AE1. 2000 ordinary enemies, pickups and enemy shots are drawn by the batch layers with no stray sprites', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { window.game!.step(120, false); window.game!.step(1, true); });
  // A damage number lives a fraction of a second, so look at several frames instead of one.
  await expect.poll(() => page.evaluate(() => { window.game!.step(10, false); window.game!.step(1, true); return (window.game!.stats!() as Stats).numbers; }), { timeout: 20000 }).toBeGreaterThan(0);
  const now = await battle(page);
  const live = await stats(page);
  expect(now.onField.normals).toBeGreaterThanOrEqual(2000);
  expect(live.batch.crowd).toBeGreaterThanOrEqual(2000);
  expect(live.batch.loot).toBeGreaterThan(0);
  expect(live.batch.foeShots).toBeGreaterThan(0);
  expect(live.batch.leaks).toBe(0);
  expect(live.batch.overflow).toBe(0);
  expect(live.numbers).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: resolve(EVIDENCE, 'd-m1-crowd.png') });
});

test('Covers D-AE1. the effect switches keep damage numbers and screen shake off', async ({ page }) => {
  const errors = await open(page, 'manual=1&shake=0&numbers=0');
  await page.evaluate(() => { window.game!.step(180, true); });
  const live = await stats(page);
  expect(live.numbers).toBe(0);
  expect(live.trauma).toBe(0);
  expect(errors).toEqual([]);
});

test('Covers D-AE2. a hit shows the sharp flash frame while the crowd keeps its faded paper', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { window.game!.step(60, false); });
  const flashed = await page.evaluate(() => {
    for (let i = 0; i < 180; i++) {
      window.game!.step(1, true);
      const batch = (window.game!.stats!() as Stats).batch;
      if (batch.flash > 0 && batch.crowd > 0) return batch;
    }
    return { crowd: 0, flash: 0 };
  });
  expect(flashed.flash).toBeGreaterThan(0);
  expect(flashed.crowd).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: resolve(EVIDENCE, 'd-m1-flash.png') });
});
