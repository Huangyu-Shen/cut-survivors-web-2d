// The cut-and-paste step of a level-up in the real page: cut a card not held, paste one of
// its affixes onto a held card, take it back within the window, paste again, finish the pick.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const EVIDENCE = 'production/qa/evidence';
const url = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

async function open(page: Page, errors: string[]): Promise<void> {
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url('manual=1&seed=7&scene=play'));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
}

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => { for (const a of document.getAnimations()) { try { a.finish(); } catch { /* endless loops never finish */ } } });
  await page.waitForTimeout(80);
}

async function levelUp(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window.game!, r = g.state as any;
    const next = (r.xpCurve as [number, number][]).find(([level]) => level === r.level + 1)?.[1] ?? 64;
    r.pickups.push({ id: 9_100_000 + r.level, kind: 'xp', x: r.player.x, y: r.player.y, value: Math.max(1, next - r.xp + 1) });
    g.step(1, false);
  });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('choice');
  await page.waitForTimeout(300);
}

const key = (page: Page, code: string) => page.evaluate(c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), code);

test('cutting a card hands its affix to a held card, undo puts it back, and the run goes on', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  await open(page, errors);
  // Two held projectile cards and a candidate that carries affixes both of them can take.
  await page.evaluate(() => {
    const r = window.game!.state as any;
    const book = r.boss.cards as any[];
    const held = ['w_volley', 'w_homing'].map(id => book.find(c => c.id === id));
    r.cardStates = held.map((card, i) => ({ card, level: 0, source: i, wait: 0 }));
    r.cards.owned = held.map(c => c.id);
  });
  await levelUp(page);
  await key(page, 'KeyX');
  const cards = page.locator('.screen .card');
  const count = await cards.count();
  let cutIndex = -1;
  for (let i = 0; i < count; i++) if (((await cards.nth(i).textContent()) ?? '').includes('剪掉你得词条')) { cutIndex = i; break; }
  expect(cutIndex, 'at least one offered card can be cut').toBeGreaterThanOrEqual(0);
  await cards.nth(cutIndex).click();
  await expect(page.getByText(/^得到「.+」：/).first()).toBeVisible();
  await settle(page);
  await page.screenshot({ path: resolve(EVIDENCE, 'pr2-cut-confirm.png') });
  await page.getByRole('button', { name: '剪下去' }).click();

  // The paste sheet (or an automatic paste when exactly one card fits).
  const skip = page.getByRole('button', { name: '都不贴' });
  const picked = page.getByText('再挑一张');
  await expect(skip.or(picked)).toBeVisible({ timeout: 30_000 });
  if (await skip.isVisible()) {
    await settle(page);
    await page.screenshot({ path: resolve(EVIDENCE, 'pr2-paste-sheet.png') });
    await page.locator('.screen button:not(:has-text("都不贴"))').first().click();
  }
  await expect(picked).toBeVisible({ timeout: 30_000 });
  await settle(page);
  const pasted = await page.evaluate(() => {
    const r = window.game!.state as any;
    return { sealed: r.cards.sealed.length, history: r.telemetry.cutsHistory.length, line: r.telemetry.cutsHistory[0],
      worn: r.cardStates.flatMap((s: any) => (s.affixes ?? []).map((a: any) => a.id)) };
  });
  expect(pasted.sealed).toBe(1);
  expect(pasted.history).toBe(1);
  expect(pasted.line.affixId).toBeTruthy();
  expect(pasted.worn).toEqual([pasted.line.affixId]);
  await page.screenshot({ path: resolve(EVIDENCE, 'pr2-after-paste-undo.png') });

  // Undo within the window: the card is bare again and the paste sheet comes back.
  await page.getByRole('button', { name: /撤销贴纸/ }).click();
  await expect(skip).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => (window.game!.state as any).cardStates.flatMap((s: any) => (s.affixes ?? []).length))).toEqual([0, 0]);
  await settle(page);
  await page.locator('.screen button:not(:has-text("都不贴"))').first().click();
  await expect(picked).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => (window.game!.state as any).telemetry.cutsHistory.length), 'undo adds no cut record').toBe(1);

  // Take one of the two remaining cards; the run resumes with the affix still on.
  await page.locator('.screen .card').first().click();
  await expect.poll(() => page.evaluate(() => window.game!.scene), { timeout: 30_000 }).toBe('play');
  expect(await page.evaluate(() => (window.game!.state as any).cutOffer)).toBeNull();
  // The held card's icon now wears a paper tab with the affix's one-character badge.
  const short = await page.evaluate(() => {
    const r = window.game!.state as any;
    return r.cardStates.flatMap((s: any) => (s.affixes ?? []).map((a: any) => a.short))[0] as string;
  });
  await page.evaluate(() => window.game!.step(1, false));
  await expect(page.locator('.hud-slots').getByText(short, { exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: resolve(EVIDENCE, 'pr2-hud-badge.png') });
  expect(errors).toEqual([]);
});
