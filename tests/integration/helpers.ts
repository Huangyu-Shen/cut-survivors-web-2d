// Shared Playwright conventions for the single-file build opened from disk.
// boot.spec.ts and offline.spec.ts use these, so the open / choose /
// settleInterface rules live in one place instead of a third copy.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const characters = JSON.parse(readFileSync('data/characters.json', 'utf8')).characters as {
  id: string; maxHp: number; speed: number; startingWeapon: string;
}[];

export const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

const errorsByPage = new WeakMap<Page, string[]>();

/** Fails every test whose page logged an error. Call once per spec file. */
export function guardPageErrors(): void {
  test.afterEach(async ({ page }) => {
    const errors = errorsByPage.get(page);
    if (errors) expect(errors).toEqual([]);
  });
}

/** Opens the build and collects every page error and console error. */
export async function open(page: Page, query: string): Promise<string[]> {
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
export async function choose(page: Page, index = 0): Promise<void> {
  // The title sheet is still sliding out while the stance sheet drops in, and both have
  // .hit buttons: wait until the stance sheet has settled before clicking one of its cards.
  await expect(page.getByText('选一种姿态开始这一局')).toBeVisible();
  await settleInterface(page);
  await page.locator('.screen .hit').nth(index).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
}

/** Waits for finite UI entrances; infinite paper breathing stays alive. */
export async function settleInterface(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let pass = 0; pass < 2; pass++) {
      const finite = document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity);
      await Promise.allSettled(finite.map(a => a.finished));
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
  });
}
