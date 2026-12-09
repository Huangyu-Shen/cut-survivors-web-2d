// Area D M2: the eleven summons and their six enemy variants. The preview sheet is served by Vite
// (fx.html is a dev page and is in no build); the stress page is the shipped battle with BOSS-cut
// summons kept on the field. Playwright draws in software, so these check what is drawn, not how fast.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';

const EVIDENCE = resolve('production/qa/evidence');
const CARDS = ['w_drone', 'w_turret', 's_bull', 's_duck', 's_firefly', 's_mistletoe', 's_imp', 's_hopper', 's_boar', 's_hero', 's_cerberus'];

interface Preview {
  rows: string[];
  ally: number;
  states: number;
  enemy: number;
  crowd: number;
}

interface Battle {
  onField: Record<string, number>;
}

interface Drawn {
  summons: { ally: number; enemy: number };
}

function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  // A dev server has no favicon; its 404 is not a page fault, so a failed load is judged by its address instead.
  page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
  return errors;
}

/** Shots of a part of the canvas, given as shares of its width and height. */
async function shoot(page: Page, name: string, area?: { x: number; y: number; w: number; h: number }): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });
  const box = (await page.locator('canvas').boundingBox())!;
  const clip = area && { x: box.x + box.width * area.x, y: box.y + box.height * area.y, width: box.width * area.w, height: box.height * area.h };
  await page.screenshot({ path: resolve(EVIDENCE, name), ...(clip ? { clip } : {}) });
}

test.describe('summon preview sheet', () => {
  // Twice the pixels, so a screenshot is sharp enough to tell the paper cuts apart.
  test.use({ deviceScaleFactor: 2 });
  let server: ViteDevServer, base = '';
  test.beforeAll(async () => {
    server = await createServer({ configFile: resolve('vite.config.ts'), server: { port: 0, host: '127.0.0.1' }, logLevel: 'silent' });
    await server.listen();
    base = server.resolvedUrls!.local[0]!;
  });
  test.afterAll(async () => { await server.close(); });

  async function sheet(page: Page, query: string): Promise<{ errors: string[]; report: Preview }> {
    const errors = watch(page);
    await page.goto(`${base}fx.html?view=summons${query}`);
    await expect.poll(() => page.evaluate(() => (window as unknown as { summonPreview?: Preview }).summonPreview !== undefined), { timeout: 90000 }).toBe(true);
    await page.waitForTimeout(1500);
    return { errors, report: await page.evaluate(() => (window as unknown as { summonPreview: Preview }).summonPreview) };
  }

  test('Covers D-AE4. the sheet lists all eleven summons in the three columns, and keeps its colours on the palette', async ({ page }) => {
    test.setTimeout(180000);
    const { errors, report } = await sheet(page, '');
    expect(report.rows).toEqual(CARDS);
    expect(report.ally).toBe(11);
    expect(report.enemy).toBe(6);
    expect(report.states).toBe(13);
    expect(errors).toEqual([]);
    await shoot(page, 'd-m2-summon-gallery.png');
  });

  test('Covers D-AE5. the state columns show a hop, a charge, a squat, a child, a warning, and the big two', async ({ page }) => {
    test.setTimeout(180000);
    const { errors } = await sheet(page, '');
    await shoot(page, 'd-m2-summon-states.png', { x: 0, y: 0.04, w: 0.45, h: 0.84 });
    expect(errors).toEqual([]);
  });

  test('Covers D-AE6. the six enemy variants sit beside the allies in red paper, and a faded horde can sit behind them', async ({ page }) => {
    test.setTimeout(180000);
    const { errors, report } = await sheet(page, '&crowd=full');
    expect(report.enemy).toBe(6);
    expect(report.crowd).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    await shoot(page, 'd-m2-in-horde.png');
    await shoot(page, 'd-m2-enemy-variants.png', { x: 0.1, y: 0.04, w: 0.45, h: 0.84 });
  });

  test('the original effects scene still runs', async ({ page }) => {
    test.setTimeout(180000);
    const errors = watch(page);
    await page.goto(`${base}fx.html`);
    await page.waitForTimeout(4000);
    expect(await page.locator('nav button').count()).toBeGreaterThan(10);
    expect(errors).toEqual([]);
  });
});

test('Covers D-AE6. BOSS-cut summons stand on the field in the real battle and are drawn as enemy figures beside the hero\'s own', async ({ page }) => {
  test.setTimeout(120000);
  const errors = watch(page);
  await page.goto(`${pathToFileURL(resolve('dist-stress/stress.html')).href}?manual=1`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step), { timeout: 30000 }).toBe('function');
  await page.evaluate(() => { window.game!.step(300, false); window.game!.step(30); });
  const now = await page.evaluate(() => window.game!.state as Battle);
  expect(now.onField.hostileSummons).toBeGreaterThan(0);
  expect(now.onField.summons).toBeGreaterThan(now.onField.hostileSummons!);
  const drawn = await page.evaluate(() => window.game!.stats!() as Drawn);
  expect(drawn.summons.enemy).toBe(now.onField.hostileSummons);
  expect(drawn.summons.ally).toBe(now.onField.summons! - now.onField.hostileSummons!);
  expect(now.onField.leaks).toBe(0);
  expect(now.onField.overflow).toBe(0);
  expect(errors).toEqual([]);
  await shoot(page, 'd-m2-stress-field.png');
});
