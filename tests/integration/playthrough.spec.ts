// The whole-run gate (plan U16, KTD12/KTD13): a unit is done only when the game
// that runs shows it. This opens the single-file build, plays a minute of game time
// with scripted movement, and asserts what a player would see happen.
// If it fails, the game is not playable: fix the wiring, never loosen this test.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MINUTE_STEPS = 60 * 60;
const url = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

interface Sample { enemies: number; kills: number; level: number; hp: number; cards: number; shots: number }

async function open(page: Page, query: string, errors: string[]): Promise<void> {
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
}

test('a minute of play shows enemies, kills, a starting card and no errors', async ({ page }, testInfo) => {
  test.setTimeout(120_000); // every level-up waits for the choice sheet to settle
  const errors: string[] = [];
  await open(page, 'manual=1&seed=7&scene=play', errors);
  const result = await page.evaluate(async ({ steps }) => {
    const g = window.game!;
    type R = { player: { hp: number }; enemies: { enemies: unknown[] }; kills: number; level: number; cardStates: unknown[]; pendingShots: unknown[] };
    const peek = (): Sample => {
      const r = g.state as R;
      return { enemies: r.enemies.enemies.length, kills: r.kills, level: r.level, hp: r.player.hp, cards: r.cardStates.length, shots: r.pendingShots.length };
    };
    interface Sample { enemies: number; kills: number; level: number; hp: number; cards: number; shots: number }
    // A player who backs away from the crowd while the card fires: keys follow the way
    // from the nearest enemy, re-chosen every ten steps.
    type Walker = { player: { x: number; y: number }; enemies: { enemies: { x: number; y: number }[] }; pickups: { kind: string; x: number; y: number }[] };
    const keys: [string, string][] = [['ArrowLeft', 'ArrowRight'], ['ArrowUp', 'ArrowDown']];
    let maxEnemies = 0, shotSteps = 0, choices = 0;
    const first = peek();
    for (let i = 0; i < steps; i++) {
      if (i % 10 === 0) {
        const r = g.state as Walker;
        let best: { x: number; y: number } | null = null, bestD = Infinity;
        for (const e of r.enemies.enemies) {
          const d = (e.x - r.player.x) ** 2 + (e.y - r.player.y) ** 2;
          if (d < bestD) { bestD = d; best = e; }
        }
        let dir: [number, number] = best ? [r.player.x - best.x, r.player.y - best.y] : [1, 0];
        if (bestD > 110 * 110 && r.pickups.length > 0) {
          let orb: { x: number; y: number } | null = null, orbD = Infinity;
          for (const p of r.pickups) {
            const d = (p.x - r.player.x) ** 2 + (p.y - r.player.y) ** 2;
            if (d < orbD) { orbD = d; orb = p; }
          }
          if (orb) dir = [orb.x - r.player.x, orb.y - r.player.y];
        }
        keys.forEach(([neg, pos], axis) => { const v = dir[axis]!; g.hold(neg, v < -20); g.hold(pos, v > 20); });
      }
      if ((g.state as { phase: string }).phase === 'settlement') break;
      if (g.scene === 'choice') {
        // A level-up: the player takes the first offer with the 1 key.
        choices += 1;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1' }));
        for (let wait = 0; wait < 400 && g.scene === 'choice'; wait++) await new Promise(resolve => setTimeout(resolve, 5));
      }
      g.step(1, false);
      const s = peek();
      maxEnemies = Math.max(maxEnemies, s.enemies);
      if (s.shots > 0) shotSteps += 1;
    }
    keys.flat().forEach(k => g.hold(k, false));
    return { first, last: peek(), maxEnemies, shotSteps, choices };
  }, { steps: MINUTE_STEPS });

  expect(result.first.cards, 'the starting card is in a slot').toBeGreaterThan(0);
  expect(result.maxEnemies, 'enemies appear').toBeGreaterThan(5);
  expect(result.shotSteps, 'the starting card fires').toBeGreaterThan(0);
  expect(result.last.kills, 'something gets killed').toBeGreaterThan(0);
  expect(result.last.level, 'the hero levels up ' + JSON.stringify(result)).toBeGreaterThan(1);
  expect(result.choices, 'a level-up asks the player to choose').toBeGreaterThan(0);
  expect(result.last.cards, 'the chosen card joins the loadout').toBeGreaterThan(result.first.cards);

  // What the player sees: the canvas shows the battle, and the HUD lists the card.
  await page.evaluate(() => window.game!.step(1, true));
  const end = await page.evaluate(() => ({ scene: window.game!.scene, t: (window.game!.state as { t: number }).t }));
  // How long a naive back-away bot lives is balance (U15); this only rules out dying at once.
  expect(end.t, 'the hero lives through the opening seconds').toBeGreaterThan(10);
  if (end.scene === 'settlement') await expect(page.getByText('这一局先到这里')).toBeVisible();
  else {
    // A level-up on the last step swaps the HUD for the choice sheet; either way the player sees a screen.
    await expect.poll(() => page.evaluate(() => window.game!.scene === 'choice' || getComputedStyle(document.querySelector('.hud')!).visibility === 'visible')).toBe(true);
  }
  const output = testInfo.outputPath('playthrough');
  mkdirSync(output, { recursive: true });
  await page.screenshot({ path: resolve(output, 'minute.png') });
  expect(errors).toEqual([]);
});

test('the merchant is announced, arrives, sells a heal and lets the hero go', async ({ page }) => {
  const errors: string[] = [];
  await open(page, 'manual=1&seed=7&scene=play', errors);
  type R = { cardStates: unknown[]; clock: { elapsed: number }; gold: number; player: { x: number; y: number; hp: number; maxHp: number }; merchant: { phase: string; x: number; y: number } };
  const phases = await page.evaluate(() => {
    const g = window.game!, r = g.state as R, seen: string[] = [];
    r.player.hp = r.player.maxHp = 100000; r.cardStates.length = 0; // the crowd and any level-up are not what this test is about
    r.clock.elapsed = 62; // the first visit is at 75 s, announced 10 s before
    for (let i = 0; i < 60 * 14; i++) { g.step(1, false); if (seen[seen.length - 1] !== r.merchant.phase) seen.push(r.merchant.phase); }
    return seen;
  });
  expect(phases, 'announced, then in town').toEqual(['absent', 'announcing', 'present']);
  const before = await page.evaluate(() => {
    const g = window.game!, r = g.state as R;
    r.player.hp = 10; r.gold = 500;
    r.player.x = r.merchant.x; r.player.y = r.merchant.y;
    g.step(2, true);
    return { hp: r.player.hp, scene: g.scene };
  });
  expect(before.scene, 'walking up opens the stall').toBe('shop');
  await expect(page.getByText('行脚商人')).toBeVisible();
  await page.getByText('回血', { exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window.game!.state as R).player.hp)).toBeGreaterThan(before.hp);
  await page.getByRole('button', { name: '离开' }).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  expect(errors).toEqual([]);
});

test('the pause menu opens the codex and the settings', async ({ page }) => {
  const errors: string[] = [];
  await open(page, 'manual=1&scene=pause', errors);
  await page.getByRole('button', { name: '图鉴' }).click();
  await expect(page.getByText('追踪剑')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '设置' }).click();
  await expect(page.getByText('按住左键移动')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the portal opens, the BOSS fight starts, warns, and beating it leads to floor two', async ({ page }) => {
  const errors: string[] = [];
  await open(page, 'manual=1&seed=7&scene=play', errors);
  await page.evaluate(() => { (window.game!.state as { cards: { sealed: string[] } }).cards.sealed.push('w_icearray', 'w_volley'); });
  type R = { cardStates: unknown[]; clock: { elapsed: number }; phase: string; result: string | null; player: { x: number; y: number; hp: number; maxHp: number }; boss: { portal: { x: number; y: number } | null; warnings: { move: { id: string } }[] }; enemies: { enemies: { boss?: boolean; hp: number }[] } };
  const opened = await page.evaluate(() => {
    const g = window.game!, r = g.state as R;
    r.clock.elapsed = 359; r.cardStates.length = 0; // no kills, so no level-up pauses the fight
    r.player.hp = r.player.maxHp = 100000;
    g.step(90, true);
    return r.boss.portal !== null;
  });
  expect(opened, 'the portal opens at its time').toBe(true);
  await page.evaluate(() => {
    const g = window.game!, r = g.state as R;
    r.player.x = r.boss.portal!.x; r.player.y = r.boss.portal!.y;
    g.step(2, true);
  });
  await page.getByRole('button', { name: '立即挑战' }).click();
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  const fight = await page.evaluate(() => {
    const g = window.game!, r = g.state as R;
    let warned = false, cutAttack = false;
    for (let i = 0; i < 60 * 90 && !cutAttack; i++) { g.step(1, false); warned ||= r.boss.warnings.length > 0; cutAttack = r.boss.warnings.some(w => w.move.id.startsWith('cut:')); }
    return { phase: r.phase, warned, cutAttack, boss: r.enemies.enemies.some(e => e.boss) };
  });
  expect(fight, 'the BOSS warns, and uses a card the hero cut').toEqual({ phase: 'boss', warned: true, cutAttack: true, boss: true });
  await expect(page.getByText('断律巡狩者')).toBeVisible();
  await expect(page.getByText('带着你剪掉的 2 张卡')).toBeVisible();
  await page.evaluate(() => {
    const g = window.game!, r = g.state as R;
    r.enemies.enemies.find(e => e.boss)!.hp = 0;
    g.step(2, true);
  });
  // Beating the first floor's BOSS leads on to floor two; the full run to victory is the test below.
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
  await expect(page.locator('.t.serif.s58', { hasText: '第二层 · 裂隙中枢' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a run goes through all three floors and ends in victory', async ({ page }) => {
  const errors: string[] = [];
  await open(page, 'manual=1&seed=7&scene=play', errors);
  type R = { clock: { elapsed: number }; layerIndex: number; layerStart: number; phase: string; result: string | null; cardStates: unknown[]; player: { x: number; y: number; hp: number; maxHp: number }; boss: { portal: { x: number; y: number } | null; warnings: unknown[] }; enemies: { enemies: { boss?: boolean; hp: number }[] } };
  const names = ['第二层 · 裂隙中枢', '第三层 · 终律核心'];
  for (let floor = 0; floor < 3; floor++) {
    await page.evaluate(() => {
      const g = window.game!, r = g.state as R;
      r.player.hp = r.player.maxHp = 100000; r.cardStates.length = 0;
      r.clock.elapsed = r.layerStart + 500; // far past the portal's time on any floor
      g.step(2, true);
      r.player.x = r.boss.portal!.x; r.player.y = r.boss.portal!.y;
      g.step(2, true);
    });
    await page.getByRole('button', { name: '立即挑战' }).click();
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
    const start = await page.evaluate(() => {
      const g = window.game!, r = g.state as R;
      let warned = false;
      for (let i = 0; i < 60 * 30 && !warned; i++) { g.step(1, false); warned = r.boss.warnings.length > 0; }
      r.enemies.enemies.find(e => e.boss)!.hp = 0;
      g.step(2, true);
      return { floor: r.layerIndex, warned };
    });
    expect(start.warned, `BOSS ${floor + 1} warns before it strikes`).toBe(true);
    if (floor < 2) {
      expect(start.floor).toBe(floor + 1);
      await expect(page.locator('.t.serif.s58', { hasText: names[floor]! })).toBeVisible();
      await page.getByRole('button', { name: '继续' }).click();
      // The BOSS's reward can level the hero up; answer such choices with the first offer.
      // A pending level-up shows on the next step, so keep stepping until the game stays in play.
      await expect.poll(() => page.evaluate(() => {
        const g = window.game!;
        if (g.scene === 'choice') { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1' })); return 'choosing'; }
        if (g.scene === 'play') { g.step(3, false); if (g.scene === 'play') return 'play'; }
        return 'busy';
      })).toBe('play');
    }
  }
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('settlement');
  expect(await page.evaluate(() => (window.game!.state as R).result)).toBe('victory');
  expect(errors).toEqual([]);
});
