// Playwright: Area F polish regressions. Hover hit boxes stay still while the
// inner paper lifts (U1); sheet swaps never flash the battle canvas (U3); the
// cut mode swaps in a real scissors cursor (U4); the merchant walks in from off
// screen and his edge arrow hides once he is in view (U5).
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
  expect(await layer.evaluate(node => getComputedStyle(node).cursor)).toContain('data:image/svg+xml');
  expect(await layer.evaluate(node => getComputedStyle(node).cursor)).toContain('crosshair');
  expect(await page.locator('.screen .card').first().evaluate(node => getComputedStyle(node).cursor)).toContain('data:image/svg+xml');

  await page.locator('.screen button', { hasText: '放下剪刀' }).click();
  await expect(layer).not.toHaveClass(/cutting/);
  expect(await layer.evaluate(node => getComputedStyle(node).cursor)).not.toContain('data:image/svg+xml');

  // Confirming a cut puts the scissors away with the sheet.
  await page.locator('.screen button', { hasText: '拿起剪刀' }).click();
  await page.locator('.screen .card').first().click();
  await page.locator('.screen button', { hasText: '剪下去' }).click();
  await expect(page.locator('.screen')).toHaveCount(0);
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
    // The card's own 若剪掉 box holds its compiled line without spilling over the ink.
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
