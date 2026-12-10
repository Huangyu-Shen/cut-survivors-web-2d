// Area G M1: the battle is drawn so the hero stays readable, and drawing changes
// nothing about the fight. Runs against the stress page's single-file build.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const EVT_HAZARD_IMPACT = 11, EVT_BURST = 21;

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${pathToFileURL(resolve('dist-stress/stress.html')).href}?${query}`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step), { timeout: 20000 }).toBe('function');
  return errors;
}

const record = (page: Page) => page.evaluate(() => {
  const s = window.game!.state as Record<string, unknown>;
  return { time: s.time, kills: s.kills, gold: s.gold, hero: s.hero, damage: s.damage };
});

test('drawing the fight changes nothing about it (AE6)', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await open(page, 'manual=1&skills=1');
  await page.evaluate(() => window.game!.step(1200, true));
  const drawn = await record(page);
  await open(page, 'manual=1&skills=1');
  await page.evaluate(() => window.game!.step(1200, false));
  expect(await record(page)).toEqual(drawn);
  expect(drawn.kills as number).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('a long fight reuses the effects it started with (AE5)', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = await open(page, 'manual=1&skills=1');
  // Warm up until the pools have filled, then a further minute of drawn fighting.
  await page.evaluate(() => window.game!.step(300, true));
  await page.evaluate(() => window.game!.step(3600, true));
  const created = await page.evaluate(() => (window.game!.stats!() as unknown as { effects: { created: number } }).effects.created);
  expect(created).toBe(0);
  expect(errors).toEqual([]);
});

test('a fireball under the hero wears no enemy colour, and the hero keeps its outline (AE1)', async ({ page }) => {
  const errors = await open(page, 'manual=1&field=empty');
  const hero = await page.evaluate(() => (window.game!.state as { hero: { x: number; y: number } }).hero);
  await page.evaluate(([x, y, burst, hazard]) => {
    window.game!.inject!(burst!, x!, y!, 90);
    window.game!.inject!(hazard!, x! + 450, y!, 0);
    window.game!.step(6, true);
  }, [hero.x, hero.y, EVT_BURST, EVT_HAZARD_IMPACT]);
  const shot = await page.screenshot({ path: 'production/qa/evidence/area-g-ae1-ownership.png' });
  // The view is 1600×900 fitted into 1280×720 with the hero in its middle.
  const counts = await page.evaluate(async data => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const cx = canvas.width / 2, cy = canvas.height / 2, k = canvas.width / 1600;
    let orange = 0, magenta = 0, dark = 0, ring = 0, enemy = 0;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4, r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!;
        const d = Math.hypot(x - cx, y - cy) / k;
        const pink = r > 120 && b > g + 40;
        if (d < 90) {
          if (pink) magenta++;
          if (r > 200 && g > 90 && g < 170 && b < 80) orange++;
        }
        // The hero silhouette is a notched polygon, so count ink anywhere in the band it can occupy.
        if (d > 18 && d < 33) { ring++; if (r < 90 && g < 90 && b < 90) dark++; }
        if (Math.hypot(x - cx - 450 * k, y - cy) < 90 * k && pink) enemy++;
      }
    }
    return { orange, magenta, dark: dark / ring, enemy };
  }, shot.toString('base64'));
  expect(counts.orange, 'the fireball is drawn').toBeGreaterThan(100);
  expect(counts.magenta, "no enemy colour in the player's blast").toBe(0);
  expect(counts.enemy, 'the hazard impact keeps the enemy colour').toBeGreaterThan(100);
  expect(counts.dark, 'the ink ring shows around the hero').toBeGreaterThan(0.15);
  expect(errors).toEqual([]);
});
