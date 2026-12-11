// v0.1.7 AE3: the stall's paid card removal runs in three steps on the real
// single-file build — stall button, candidate paging, confirmation — and the
// settled run loses the card for good while the sealed count stays untouched.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const EVIDENCE = 'production/qa/evidence';
const url = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

/** Opens the single-file build and waits until the hook can be driven. */
async function open(page: Page, query: string, errors: string[]): Promise<void> {
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
}

/** Settles the paper animations and the scrollable frame. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let pass = 0; pass < 2; pass++) {
      const finite = document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity);
      await Promise.allSettled(finite.map(a => a.finished));
      await new Promise<void>(done => requestAnimationFrame(() => done()));
    }
    const frame = document.querySelector<HTMLElement>('.ui-frame');
    if (frame) { frame.scrollLeft = 0; frame.scrollTop = 0; }
  });
  await page.waitForTimeout(60);
}

/** Saves one evidence screenshot after settling the paper animations. */
async function shot(page: Page, name: string): Promise<void> {
  await settle(page);
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: resolve(EVIDENCE, name) });
}

test('Covers v0.1.7 AE3. the stall removes a card for good in three steps', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  await open(page, 'manual=1&seed=7&scene=play', errors);

  const before = await page.evaluate(() => {
    const g = window.game!, r = g.state as any;
    r.enemies.enemies.length = 0;
    r.player.hp = r.player.maxHp = 100_000;
    r.gold = 5000;
    // The run starts with only its weapon; give it two cards so the stall has
    // something it may remove (the book is reachable as boss.cards).
    const book: any[] = r.boss.cards;
    const extra = book.filter((c: any) => c.slot === 'attack' && c.id !== r.startingWeapon).slice(0, 2);
    r.cards.owned.push(...extra.map((c: any) => c.id));
    r.cardStates = r.cards.owned.map((id: string, i: number) => ({
      card: book.find((c: any) => c.id === id), level: 0, source: i, wait: 0,
    }));
    Object.assign(r.merchant, { phase: 'present', countdown: 600, x: r.player.x, y: r.player.y });
    r.player.x = r.merchant.x; r.player.y = r.merchant.y;
    g.step(2, true);
    return {
      scene: g.scene, gold: r.gold, sealed: r.cards.sealed.length,
      owned: [...r.cards.owned] as string[], states: r.cardStates.length,
    };
  });
  expect(before.scene, 'walking up opens the stall').toBe('shop');
  expect(before.states, 'the deck has more than the weapon').toBe(3);
  await settle(page);

  const button = page.getByRole('button', { name: /^删卡 \d+ 金$/ });
  await expect(button).toBeEnabled();
  const label = (await button.textContent()) ?? '';
  const price = Number(/(\d+)/.exec(label)?.[1]);
  expect(price, label).toBeGreaterThan(0);

  await button.click();
  await settle(page);
  await expect(page.getByText('付金币，把一张卡从这一局永久移除', { exact: false })).toBeVisible();
  await shot(page, 'v017-merchant-delete-candidates.png');

  // The candidate page lays its cards out before the page buttons, so the first
  // enabled button is the first candidate.
  await page.locator('.screen button:not([disabled])').first().click();
  await settle(page);
  await expect(page.getByText('本局永久移除：货架、悟道、升级页都不会再出现')).toBeVisible();
  await shot(page, 'v017-merchant-delete-confirm.png');

  await page.getByRole('button', { name: '确认删卡' }).click();
  await settle(page);
  const after = await page.evaluate(() => {
    const r = window.game!.state as any;
    return { gold: r.gold, sealed: r.cards.sealed.length, owned: [...r.cards.owned] as string[], deleted: [...r.cards.deleted] as string[], states: r.cardStates.length };
  });
  expect(after.gold, 'the stall charges exactly the price on the tag').toBe(before.gold - price);
  expect(after.deleted).toHaveLength(1);
  expect(after.owned).not.toContain(after.deleted[0]);
  expect(after.states, 'the deck loses the card').toBe(before.states - 1);
  expect(after.sealed, 'paid removal never touches the cut/seal bookkeeping').toBe(before.sealed);

  // The flow returns to the candidate page; leave it, then the stall.
  await page.getByRole('button', { name: '返回' }).click();
  await settle(page);
  await page.getByRole('button', { name: '离开' }).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  expect(errors).toEqual([]);
});
