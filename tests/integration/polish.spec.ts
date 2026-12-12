// Playwright: Area F polish regressions. Hover hit boxes stay still while the
// inner paper lifts (U1); sheet swaps never flash the battle canvas (U3); the
// cut mode swaps in a real scissors cursor (U4); the merchant walks in from off
// screen and his edge arrow hides once he is in view (U5); the M3 skills draw
// their own geometry, marks and trails (U14/U18).
import { resolve } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { guardPageErrors, open, settleInterface } from './helpers';

guardPageErrors();

const EVIDENCE = 'production/qa/evidence';

/** The distinct bounding boxes a locator reports while sampled over real frames. */
async function sampleBoxes(page: Page, locator: Locator, frames = 20): Promise<string[]> {
  const seen: string[] = [];
  for (let i = 0; i < frames; i++) {
    const box = await locator.boundingBox();
    seen.push(JSON.stringify(box && { x: Math.round(box.x * 100) / 100, y: Math.round(box.y * 100) / 100, w: Math.round(box.width * 100) / 100, h: Math.round(box.height * 100) / 100 }));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))));
  }
  return [...new Set(seen)];
}

/** Opens a run and answers one level-up so the choice sheet is up and settled. */
async function openChoice(page: Page): Promise<void> {
  await open(page, 'manual=1&scene=play');
  // One level over the handled level = exactly one choice round.
  await page.evaluate(() => { (window.game!.state as { level: number }).level += 1; });
  await page.evaluate(() => window.game!.step(1, false));
  await expect(page.getByText('剪，还是留？')).toBeVisible();
  await settleInterface(page);
}

test('Covers F-AE1. hovering a choice card edge keeps the hit box still while only the inner paper lifts', async ({ page }) => {
  await openChoice(page);
  const card = page.locator('.screen .card').first();
  const box = (await card.boundingBox())!;
  // Just inside the bottom edge: the old lift pushed the box off the cursor and twitched.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 3);
  expect(await sampleBoxes(page, card)).toEqual([JSON.stringify({ x: Math.round(box.x * 100) / 100, y: Math.round(box.y * 100) / 100, w: Math.round(box.width * 100) / 100, h: Math.round(box.height * 100) / 100 })]);
  expect(await card.evaluate(node => node.matches(':hover'))).toBe(true);
  const lifted = await card.evaluate(node => getComputedStyle(node.firstElementChild!).translate);
  expect(lifted).not.toBe('none');
  expect(Math.abs(parseFloat(lifted.split(' ')[1] ?? '0'))).toBeGreaterThan(1);
});

test('Covers F-AE1. the 剪下去 and 再想想 button edges never twitch, in or out of hover', async ({ page }) => {
  await openChoice(page);
  await page.locator('.screen button', { hasText: '拿起剪刀' }).click();
  await page.locator('.screen .card').first().click();
  const cut = page.locator('.screen button', { hasText: '剪下去' });
  await expect(cut).toBeVisible();
  await settleInterface(page);
  const box = (await cut.boundingBox())!;
  const edges: [number, number][] = [
    [box.x + 2, box.y + box.height / 2],
    [box.x + box.width - 2, box.y + box.height / 2],
    [box.x + box.width / 2, box.y + 2],
    [box.x + box.width / 2, box.y + box.height - 2],
  ];
  const still = JSON.stringify({ x: Math.round(box.x * 100) / 100, y: Math.round(box.y * 100) / 100, w: Math.round(box.width * 100) / 100, h: Math.round(box.height * 100) / 100 });
  for (const [x, y] of edges) {
    await page.mouse.move(x, y);
    expect(await sampleBoxes(page, cut, 12)).toEqual([still]);
    expect(await cut.evaluate(node => node.matches(':hover'))).toBe(true);
  }
});

/** Reads the battle's draw and render counters off the game hook. */
function counters(page: Page): Promise<{ draws: number; renders: number }> {
  return page.evaluate(() => {
    const stats = window.game!.stats!();
    return { draws: stats.draws ?? 0, renders: stats.renders ?? 0 };
  });
}

/** Counts the browser's real animation frames while the game keeps running. */
function rafFrames(page: Page, frames: number): Promise<number> {
  return page.evaluate(n => new Promise<number>(resolve => {
    let seen = 0;
    const tick = () => { seen++; if (seen < n) requestAnimationFrame(tick); else resolve(seen); };
    requestAnimationFrame(tick);
  }), frames);
}

test('Covers F-AE2. the battle draws and renders once per frame, and a modal screen stops both', async ({ page }) => {
  await open(page, 'scene=play');
  await settleInterface(page);
  const before = await counters(page);
  const frames = await rafFrames(page, 12);
  const live = await counters(page);
  // The old loop drew 2-3 times per frame; now each frame reaches the screen once.
  expect(live.draws - before.draws).toBeGreaterThan(0);
  expect(live.draws - before.draws).toBeLessThanOrEqual(frames + 2);
  expect(live.renders - before.renders).toBeGreaterThan(0);
  expect(live.renders - before.renders).toBeLessThanOrEqual(frames + 2);

  await page.keyboard.press('KeyP');
  await expect(page.getByText('战斗已经停住')).toBeVisible();
  await settleInterface(page);
  const paused = await counters(page);
  await rafFrames(page, 8);
  await page.waitForTimeout(200);
  const still = await counters(page);
  expect(still.draws).toBe(paused.draws);
  expect(still.renders).toBe(paused.renders);

  // The loop never stopped stepping: P still closes the pause sheet.
  await page.keyboard.press('KeyP');
  await expect(page.getByText('战斗已经停住')).toBeHidden();
});

/**
 * Watches the visible area every frame and counts frames where the battle
 * canvas itself is hit-testable — i.e. neither the curtain nor a sheet covers it.
 */
async function startCanvasWatch(page: Page): Promise<void> {
  await page.evaluate(() => {
    const bag = window as unknown as { __leaks: number; __watch: boolean };
    bag.__leaks = 0;
    bag.__watch = true;
    const points: [number, number][] = [[800, 450], [200, 120], [1400, 120], [200, 780], [1400, 780], [800, 120], [800, 780]];
    const tick = (): void => {
      if (!bag.__watch) return;
      for (const [x, y] of points) {
        const hit = document.elementFromPoint(x, y);
        if (hit && (hit.id === 'game' || hit.tagName === 'CANVAS')) { bag.__leaks++; break; }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function stopCanvasWatch(page: Page): Promise<number> {
  return page.evaluate(() => {
    const bag = window as unknown as { __leaks: number; __watch: boolean };
    bag.__watch = false;
    return bag.__leaks;
  });
}

test('Covers F-AE3. title to codex and back never flashes the battle canvas', async ({ page }) => {
  await open(page);
  await expect(page.getByText('剪纸幸存者')).toBeVisible();
  await settleInterface(page);
  await startCanvasWatch(page);
  await page.locator('.screen button', { hasText: '图鉴' }).click();
  await expect(page.locator('.screen button', { hasText: '返回' })).toBeVisible();
  await settleInterface(page);
  await page.locator('.screen button', { hasText: '返回' }).click();
  await expect(page.getByText('剪纸幸存者')).toBeVisible();
  await settleInterface(page);
  expect(await stopCanvasWatch(page)).toBe(0);
});

test('Covers F-AE3. pause to settings and back never flashes the battle canvas', async ({ page }) => {
  await open(page, 'scene=pause');
  await expect(page.getByText('战斗已经停住')).toBeVisible();
  await settleInterface(page);
  await startCanvasWatch(page);
  await page.locator('.screen button', { hasText: '设置' }).click();
  await expect(page.locator('.screen button', { hasText: '返回' })).toBeVisible();
  await settleInterface(page);
  await page.locator('.screen button', { hasText: '返回' }).click();
  await expect(page.getByText('战斗已经停住')).toBeVisible();
  await settleInterface(page);
  expect(await stopCanvasWatch(page)).toBe(0);
  await page.locator('.screen button', { hasText: '继续' }).click();
  await expect(page.getByText('战斗已经停住')).toBeHidden();
});

test('Covers F-AE3. the curtain fades out with the last paper, never over the resumed battle', async ({ page }) => {
  await open(page, 'scene=pause');
  await expect(page.getByText('战斗已经停住')).toBeVisible();
  await settleInterface(page);
  await page.locator('.screen button', { hasText: '继续' }).click();
  await expect(page.getByText('战斗已经停住')).toBeHidden();
  // The last paper is gone; the curtain must be gone with it (P2-2) — not still
  // fading for another .38s over a battle that already resumed.
  const opacity = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.curtain')!).opacity));
  expect(opacity).toBeLessThan(0.1);
});

test('Covers F-AE3. settlement to damage panel and back never flashes the battle canvas', async ({ page }) => {
  await open(page, 'scene=settlement');
  await expect(page.getByText('再来一局')).toBeVisible();
  await settleInterface(page);
  await startCanvasWatch(page);
  await page.locator('.screen button', { hasText: '查看伤害' }).click();
  await expect(page.getByText('伤害记录')).toBeVisible();
  await settleInterface(page);
  await page.locator('.screen button', { hasText: '返回' }).click();
  await expect(page.getByText('再来一局')).toBeVisible();
  await settleInterface(page);
  expect(await stopCanvasWatch(page)).toBe(0);
});

test('Covers F-AE3. shop purchases re-draw the shelf without flashing the battle canvas', async ({ page }) => {
  await open(page, 'manual=1&scene=play');
  await page.evaluate(() => {
    const game = window.game!;
    const state = game.state as { gold: number; merchant: { phase: string; x: number; y: number; countdown: number }; player: { x: number; y: number } };
    state.gold = 2000;
    state.merchant.phase = 'present';
    state.merchant.countdown = 60;
    state.merchant.x = state.player.x + 20;
    state.merchant.y = state.player.y;
    game.step(1, true);
  });
  await expect(page.getByText('行脚商人')).toBeVisible();
  await settleInterface(page);
  await startCanvasWatch(page);
  for (let buy = 0; buy < 2; buy++) {
    await page.locator('.screen button:not([disabled])').first().click();
    await expect(page.getByText('行脚商人')).toBeVisible();
    await settleInterface(page);
  }
  expect(await stopCanvasWatch(page)).toBe(0);
});

test('Covers F-AE4. picking up the scissors swaps in a scissors cursor, and puts it away after', async ({ page }) => {
  await openChoice(page);
  const layer = page.locator('.screen .in');
  await page.locator('.screen button', { hasText: '拿起剪刀' }).click();
  await expect(layer).toHaveClass(/cutting/);
  const cursorCss = await layer.evaluate(node => getComputedStyle(node).cursor);
  expect(cursorCss).toContain('data:image/svg+xml');
  expect(cursorCss).toContain('crosshair');
  const decoded = await page.evaluate(css => new Promise<{ w: number; h: number }>((resolve, reject) => {
    const match = css.match(/url\("([^"]+)"\)/);
    if (!match) { reject(new Error(`no url() in cursor: ${css}`)); return; }
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error(`failed to decode cursor image: ${match[1]}`));
    img.src = match[1]!;
  }), cursorCss);
  expect(decoded).toEqual({ w: 32, h: 32 });
  expect(await page.locator('.screen .card').first().evaluate(node => getComputedStyle(node).cursor)).toContain('data:image/svg+xml');

  await page.locator('.screen button', { hasText: '放下剪刀' }).click();
  await expect(layer).not.toHaveClass(/cutting/);
  expect(await layer.evaluate(node => getComputedStyle(node).cursor)).not.toContain('data:image/svg+xml');

  // Confirming a cut puts the scissors away with the sheet.
  await page.locator('.screen button', { hasText: '拿起剪刀' }).click();
  await page.locator('.screen .card').first().click();
  await page.locator('.screen button', { hasText: '剪下去' }).click();
  const skipPaste = page.getByRole('button', { name: '都不贴' });
  await expect(skipPaste.or(page.getByText('再挑一张'))).toBeVisible({ timeout: 30_000 });
  if (await skipPaste.isVisible()) await skipPaste.click();
  // One cut, then the pick from what is left: no second cut and no reroll.
  await expect(page.getByText('再挑一张')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.screen .card')).toHaveCount(2);
  await expect(page.locator('.screen button', { hasText: '拿起剪刀' })).toHaveCount(0);
  await page.locator('.screen .card').first().click();
  await expect(page.locator('.screen')).toHaveCount(0, { timeout: 30_000 });
  expect(await page.evaluate(() => getComputedStyle(document.body).cursor)).not.toContain('data:image/svg+xml');
});

/** How many 商人 texts are on screen right now (hidden arrow pool text does not count;
 *  the walk-in arrow may read 商人赶来中 instead of a countdown, so no space required). */
function visibleMerchantTexts(page: Page): Promise<number> {
  return page.getByText(/^商人/).evaluateAll(nodes =>
    nodes.filter(node => node.getBoundingClientRect().width > 0).length);
}

test('Covers F-AE5. the announcement shows a countdown note, and the edge arrow only appears off screen', async ({ page }) => {
  await open(page, 'manual=1&scene=play');
  const stage = async (phase: string, countdown: number, dx: number, dy: number) => {
    await page.evaluate(([p, c, x, y]) => {
      const game = window.game!;
      const state = game.state as {
        player: { x: number; y: number };
        merchant: { phase: string; countdown: number; x: number; y: number };
      };
      state.merchant.phase = p;
      state.merchant.countdown = c;
      state.merchant.x = state.player.x + (x as number);
      state.merchant.y = state.player.y + (y as number);
      game.step(1, true);
    }, [phase, countdown, dx, dy] as const);
  };

  // Announced but nowhere yet: the countdown sits under the clock, no arrow.
  await stage('announcing', 12, 0, 0);
  const note = page.locator('.merchant-note');
  await expect(note).toBeVisible();
  await expect(note).toContainText('商人');
  expect(await visibleMerchantTexts(page)).toBe(1);

  // Arrived off screen: the note is gone and the arrow points at him.
  await stage('arriving', 45, 1200, 0);
  await expect(page.locator('.merchant-note')).toHaveCount(0);
  expect(await visibleMerchantTexts(page)).toBe(1);

  // He steps into the screen: the arrow hides at once.
  await stage('arriving', 45, 300, 0);
  expect(await visibleMerchantTexts(page)).toBe(0);

  // He wanders back out while staying: the arrow returns.
  await stage('present', 30, 0, 600);
  expect(await visibleMerchantTexts(page)).toBe(1);
});

/** Whether one text node stays inside the paper box two levels up from it. */
function insidePaper(page: Page, selector: string): Promise<boolean> {
  return page.locator(selector).evaluate(node => {
    const box = node.parentElement!.parentElement!.getBoundingClientRect();
    const text = node.getBoundingClientRect();
    return text.left >= box.left - 1 && text.right <= box.right + 1 && text.top >= box.top - 1 && text.bottom <= box.bottom + 1;
  });
}

test('Covers F-AE6. long compiled BOSS cut lines stay inside their paper, longest dialog kept as evidence', async ({ page }) => {
  await openChoice(page);
  await page.locator('.screen button', { hasText: '拿起剪刀' }).click();
  const cards = page.locator('.screen .card');
  const count = await cards.count();
  let longest = '';
  for (let i = 0; i < count; i++) {
    // A held card has no cut; the others' own 若剪掉 box holds its compiled line without spilling over the ink.
    if (!((await cards.nth(i).textContent()) ?? '').includes('剪掉你得')) continue;
    await expect(cards.nth(i).locator('.wrap.light')).toBeVisible();
    expect(await cards.nth(i).locator('.wrap.light').evaluate(node => {
      const box = node.parentElement!.parentElement!.getBoundingClientRect();
      const text = node.getBoundingClientRect();
      return text.left >= box.left - 1 && text.right <= box.right + 1 && text.top >= box.top - 1 && text.bottom <= box.bottom + 1;
    })).toBe(true);

    await cards.nth(i).click();
    const boss = page.locator('.screen .wrap.red');
    await expect(boss).toBeVisible();
    await settleInterface(page);
    const text = (await boss.textContent())!;
    expect(text).toMatch(/\d/);
    expect(text).not.toContain('施加减益');
    expect(text).not.toContain('射出弹幕');
    expect(await insidePaper(page, '.screen .wrap.red')).toBe(true);
    if (text.length > longest.length) {
      longest = text;
      await page.screenshot({ path: resolve(EVIDENCE, 'area-f-m1-cut-confirm-copy.png') });
    }
    await page.locator('.screen button', { hasText: '再想想' }).click();
    await expect(page.locator('.screen .wrap.red')).toHaveCount(0);
    await settleInterface(page);
  }
  expect(longest.length).toBeGreaterThan(0);
});

test('Covers F-AE4. BOSS cut stickers keep each card\'s own icon and school colour and read their names on hover', async ({ page }) => {
  const errors = await open(page, 'manual=1&seed=7&scene=play');
  await page.evaluate(() => { (window.game!.state as { taken: { affixId: string; cardId: string }[] }).taken.push({ affixId: 'a_pierce', cardId: 'w_icearray' }, { affixId: 'a_knockback', cardId: 'w_volley' }); });
  type R = { clock: { elapsed: number }; cardStates: unknown[]; player: { x: number; y: number; hp: number; maxHp: number }; boss: { portal: { x: number; y: number } | null } };
  await page.evaluate(() => {
    const g = window.game!, r = g.state as R;
    r.clock.elapsed = 359; r.cardStates.length = 0; // no kills, so no level-up pauses the fight
    r.player.hp = r.player.maxHp = 100000;
    g.step(90, true);
    r.player.x = r.boss.portal!.x; r.player.y = r.boss.portal!.y;
    g.step(2, true);
  });
  await page.getByRole('button', { name: '立即挑战' }).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  await page.evaluate(() => window.game!.step(2, true));
  // The confirm paper leaves as the fight resumes (P2-2); match the HUD plate after it.
  await expect(page.locator('.screen')).toHaveCount(0);
  await expect(page.getByText('断律巡狩者')).toBeVisible();

  // One sticker per cut card, in the order they were sealed (plan U11).
  const stickers = page.locator('.boss > .pp[title]');
  await expect(stickers).toHaveCount(2);
  const names: string[] = [];
  const clipPaths = new Set<string>();
  const bottoms = new Set<string>();
  const triple = (css: string) => (css.match(/\d+\s*,\s*\d+\s*,\s*\d+/) ?? [''])[0]!.replace(/\s/g, '');
  for (let i = 0; i < 2; i++) {
    const sticker = stickers.nth(i);
    await settleInterface(page); // the plate's drop-in must finish before a hover can settle
    await sticker.hover();
    const name = (await sticker.getAttribute('aria-label'))!;
    expect(await sticker.getAttribute('title')).toBe(name);
    names.push(name);
    // The sticker is cut to its own icon silhouette, on its school's paper (U11).
    const iconFace = sticker.locator('.pp-face').last();
    const clip = await iconFace.evaluate(node => getComputedStyle(node).clipPath);
    expect(clip).toContain('path(');
    clipPaths.add(clip);
    bottoms.add(triple(await iconFace.evaluate(node => getComputedStyle(node).backgroundColor)));
  }
  expect(names, 'hovering reads each learned move by name').toEqual(['穿云裁纸', '反震纸墙']);
  expect(clipPaths.size, 'each sticker carries its own icon, not one shared glyph').toBe(2);
  // 冰阵 is blast (blue #2447A6) and 飞剑连射 is shot (gold #E3A81B): the stickers wear
  // their school bottoms, not one uniform paper.
  expect([...bottoms].sort()).toEqual([triple('rgb(36, 71, 166)'), triple('rgb(227, 168, 27)')].sort());
  await page.screenshot({ path: resolve(EVIDENCE, 'area-f-m2-boss-cut-stickers.png') });
  expect(errors).toEqual([]);
});

test('Covers F-AE4. the four ground pickups are drawn as their own silhouettes and kept apart once desaturated', async ({ page }) => {
  const errors = await open(page, 'manual=1&seed=7&scene=play');
  type P = { id: number; kind: string; x: number; y: number; value: number };
  type R = { player: { x: number; y: number }; pickups: P[] };
  const kinds = await page.evaluate(() => {
    const g = window.game!, r = g.state as R;
    r.pickups.length = 0;
    const kinds = ['bomb', 'heal', 'magnet', 'gold'] as const;
    kinds.forEach((kind, i) => r.pickups.push({ id: 900 + i, kind, x: r.player.x - 150 + i * 100, y: r.player.y - 30, value: 1 }));
    g.step(1, true); // one draw paints the batch loot layer
    return r.pickups.map(p => p.kind);
  });
  expect(kinds.sort()).toEqual(['bomb', 'gold', 'heal', 'magnet']);
  const batch = await page.evaluate(() => window.game!.stats!().batch);
  expect(batch!.loot, 'the batch layer carries one particle per pickup').toBeGreaterThanOrEqual(4);

  // Desaturate the battle and keep the shot: without colour each drop must still
  // read apart — bomb body with its fuse, the potion bottle, the magnet, the coin.
  await page.evaluate(() => { (document.querySelector('#game') as HTMLCanvasElement).style.filter = 'grayscale(1)'; });
  const box = (await page.locator('#game').boundingBox())!;
  await page.screenshot({
    path: resolve(EVIDENCE, 'area-f-m2-pickups-desaturated.png'),
    clip: { x: box.x + box.width / 2 - 340, y: box.y + box.height / 2 - 220, width: 680, height: 440 },
  });
  expect(errors).toEqual([]);
});

test('Covers F-AE5. M3 skills draw their own geometry, verdict marks and paper trails', async ({ page }) => {
  // The dev build query hands these four cards to the run; no manual mode, so the
  // real animation clock runs and the instant attacks are seen mid-swing.
  const errors = await open(page, 'seed=7&scene=play&build=w_fireball,w_boomerang,w_verdict,w_strike');
  type E = { kind: string; x: number; y: number; hp: number; maxHp: number; speed: number };
  type R = { player: { x: number; y: number; hp: number; maxHp: number }; enemies: { enemies: E[] }; xp: number };

  // Wait for the field's own first enemy, then plant a ring of frozen enemies at
  // verdict reach so marks, fireballs and the boomerang all have targets.
  await expect.poll(() => page.evaluate(() => (window.game!.state as R).enemies.enemies.length), { timeout: 5000 }).toBeGreaterThan(0);
  await page.evaluate(() => {
    const r = window.game!.state as R;
    const base = r.enemies.enemies[0]!;
    const at: [number, number][] = [[90, 0], [0, 90], [-90, 0], [0, -90], [180, 40], [-180, -40], [120, 140], [-120, 140]];
    r.enemies.enemies = at.map(([dx, dy]) => ({ ...base, x: r.player.x + dx, y: r.player.y + dy, hp: 5000, maxHp: 5000, speed: 0 }));
    r.player.hp = r.player.maxHp = 99999;
    r.xp = -1e9; // no level-up sheet interrupting the evidence frame
  });
  await page.waitForTimeout(1800);
  const stats = await page.evaluate(() => {
    const s = window.game!.stats!();
    return { trails: s.trails ?? 0, marks: s.marks ?? 0 };
  });
  expect(stats.trails, 'flying attacks leave paper trail particles').toBeGreaterThan(0);
  expect(stats.marks, 'verdict hits leave visible marks above the crowd').toBeGreaterThan(0);
  await page.screenshot({ path: resolve(EVIDENCE, 'area-f-m3-skill-geometry.png') });
  expect(errors).toEqual([]);
});
