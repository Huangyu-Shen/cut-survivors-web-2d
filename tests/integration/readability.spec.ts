// Area C M1 readability gates (plan U3/U4/U5/U6): live HUD readings, the cut
// preview, the pause build summary and the two feedback switches, checked on the
// real single-file build at 1600×900 with seven evidence screenshots.
// If one fails, the interface is not readable yet: fix the wiring, never loosen.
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

/** Settles the paper animations (headless clocks can stall) and the scrollable frame.
 *  Clicking a button can scroll the overflow-hidden UI frame, so both are normalised. */
async function settle(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      try { animation.finish(); } catch { /* endless loops such as turn/breathe never finish */ }
    }
    const frame = document.querySelector<HTMLElement>('.ui-frame');
    if (frame) { frame.scrollLeft = 0; frame.scrollTop = 0; }
  });
  await page.waitForTimeout(60);
}

/** Finishes the paper animations without touching scroll positions, so a test can
 *  prove the UI frame never scrolled on its own (plan U10 review B1). */
async function finishAnimations(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      try { animation.finish(); } catch { /* endless loops such as turn/breathe never finish */ }
    }
  });
  await page.waitForTimeout(60);
}

/** Saves one 1600×900 evidence screenshot after settling the paper animations. */
async function shot(page: Page, name: string): Promise<void> {
  await settle(page);
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: resolve(EVIDENCE, name) });
}

/** Clears the field down to one pinned, unarmoured, effectively immortal dummy.
 *  The hero is kept safe instead of inflated, so the HUD still shows a real life card. */
async function prepareArena(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window.game!, r = window.game!.state as any;
    r.enemies.enemies.length = 0;
    for (let i = 0; i < 300 && r.enemies.enemies.length === 0; i++) { r.player.safeFor = 1_000_000; g.step(1, false); }
    const dummy = r.enemies.enemies[0];
    if (!dummy) throw new Error('no enemy spawned');
    dummy.hp = dummy.maxHp = 1_000_000_000;
    dummy.armor = 0;
    dummy.reduction = 0;
    dummy.radius = 14;
    for (let j = r.enemies.enemies.length - 1; j >= 0; j--) if (r.enemies.enemies[j] !== dummy) r.enemies.enemies.splice(j, 1);
  });
}

/** Steps n frames with the arena's dummy pinned right in front of the hero. */
async function stepPinned(page: Page, steps: number): Promise<void> {
  await page.evaluate(n => {
    const g = window.game!, r = window.game!.state as any;
    const dummy = r.enemies.enemies[0];
    for (let i = 0; i < n; i++) {
      for (let j = r.enemies.enemies.length - 1; j >= 0; j--) if (r.enemies.enemies[j] !== dummy) r.enemies.enemies.splice(j, 1);
      if (dummy) { dummy.x = r.player.x + 70; dummy.y = r.player.y; }
      r.player.safeFor = 1_000_000;
      g.step(1, false);
    }
  }, steps);
}

/** Feeds exactly enough XP for one level-up and waits for the choice sheet. */
async function forceLevelUp(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window.game!, r = window.game!.state as any;
    const next = (r.xpCurve as [number, number][]).find(([level]) => level === r.level + 1)?.[1] ?? 64;
    r.pickups.push({ id: 9_100_000 + r.level, kind: 'xp', x: r.player.x, y: r.player.y, value: Math.max(1, next - r.xp + 1) });
    g.step(1, false);
  });
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('choice');
  await page.waitForTimeout(300);
}

/** Dispatches one keydown on the window, the way the sheets listen for it. */
async function key(page: Page, code: string): Promise<void> {
  await page.evaluate(c => window.dispatchEvent(new KeyboardEvent('keydown', { code: c })), code);
}

type Box = { left: number; right: number; top: number; bottom: number };

/** The confirm note, its text rows and the two buttons, in viewport coordinates. */
async function confirmLayout(page: Page): Promise<{ paper: Box; rows: (Box & { text: string })[]; buttons: Box[] } | null> {
  return page.evaluate(() => {
    const note = [...document.querySelectorAll<HTMLElement>('.screen .pp')].find(node => node.style.left === '460px');
    if (!note) return null;
    const face = note.querySelector<HTMLElement>('.pp-face')!;
    const box = (node: Element) => {
      const b = node.getBoundingClientRect();
      return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
    };
    return {
      paper: box(face),
      rows: [...face.querySelectorAll<HTMLElement>('.t')].map(node => ({ ...box(node), text: node.textContent ?? '' })),
      buttons: [...document.querySelectorAll<HTMLElement>('.screen button')]
        .filter(node => ['再想想', '剪下去'].some(text => (node.textContent ?? '').includes(text)))
        .map(box),
    };
  });
}

/** The open HUD tooltip's paper and every text row inside it. */
async function tipLayout(page: Page): Promise<{ paper: Box; rows: Box[] } | null> {
  return page.evaluate(() => {
    const tip = document.querySelector<HTMLElement>('.hud-tip .pp');
    if (!tip) return null;
    const face = tip.querySelector<HTMLElement>('.pp-face')!;
    const box = (node: Element) => {
      const b = node.getBoundingClientRect();
      return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
    };
    return { paper: box(face), rows: [...face.querySelectorAll<HTMLElement>('.t')].filter(node => node.style.display !== 'none' && node.getBoundingClientRect().height > 0).map(box) };
  });
}

/** Asserts the confirm note grows with its lines and its buttons stay clear below it. */
function expectConfirmFits(layout: Awaited<ReturnType<typeof confirmLayout>>): void {
  expect(layout, 'the cut confirm is open').not.toBeNull();
  const { paper, rows, buttons } = layout!;
  expect(rows.length, 'title + cut lines + the BOSS line').toBeGreaterThanOrEqual(3);
  expect(buttons).toHaveLength(2);
  const buttonTop = Math.min(...buttons.map(button => button.top));
  const boss = rows.find(row => row.text.includes('BOSS 多了'));
  expect(boss, 'the BOSS line is present').toBeDefined();
  for (const row of rows) {
    expect(row.bottom, `"${row.text}" never runs under the buttons`).toBeLessThan(buttonTop);
    expect(row.left).toBeGreaterThanOrEqual(paper.left - 0.5);
    expect(row.right).toBeLessThanOrEqual(paper.right + 0.5);
    expect(row.top).toBeGreaterThanOrEqual(paper.top - 0.5);
    expect(row.bottom).toBeLessThanOrEqual(paper.bottom + 0.5);
  }
  expect(buttonTop - boss!.bottom, 'the BOSS line keeps a clear gap above the buttons').toBeGreaterThanOrEqual(12);
  // The primary button lifts 14px on focus, so only its resting top has to clear the paper.
  for (const button of buttons) expect(button.top).toBeGreaterThanOrEqual(paper.bottom);
}

test.describe('Area C readability (M1)', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('Covers C-AE1. the live slot tooltip shows real numbers, survives a hover and the summon clock returns', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    await open(page, 'manual=1&seed=7&scene=play', errors);
    expect(await page.evaluate(() => window.innerWidth)).toBe(1600);

    const setup = await page.evaluate(() => {
      const r = window.game!.state as any;
      const book: any[] = r.boss.cards;
      const card = (id: string): any => book.find(c => c.id === id);
      const homing = card(r.startingWeapon), might = card('p_might'), haste = card('p_haste');
      if (!homing || !might || !haste) throw new Error('the real card table is missing a fixture card');
      r.cardStates = [
        { card: homing, level: 0, source: 0, wait: 0 },
        { card: might, level: 0, source: 1, wait: 0 },
        { card: haste, level: 0, source: 2, wait: 0 },
      ];
      r.cards.owned = [homing.id, might.id, haste.id];
      return { name: homing.name, baseDamage: homing.levels[0].damage, baseCooldown: homing.levels[0].cooldown };
    });
    await prepareArena(page);
    await stepPinned(page, 180);

    const live = await page.evaluate(name => {
      const r = window.game!.state as any;
      const homing = (r.cardStates as any[]).find(s => s.card.name === name);
      const row = homing.card.levels[homing.level];
      const bonus = r.bonuses;
      return {
        baseDamage: row.damage,
        baseCooldown: row.cooldown,
        bonusDamage: bonus.damage,
        bonusCooldown: bonus.cooldown,
        expectedDamage: Math.round(row.damage * (1 + bonus.damage) * 100) / 100,
        expectedInterval: Math.round(row.cooldown * (1 - bonus.cooldown) / (1 - 0) * 100) / 100,
        perHit: Math.round(row.damage * (1 + bonus.damage)),
        drop: 1_000_000_000 - r.enemies.enemies[0].hp,
      };
    }, setup.name);

    expect(live.bonusDamage, 'a damage support card is in the loadout').toBeGreaterThan(0);
    expect(live.bonusCooldown, 'a cooldown support card is in the loadout').toBeGreaterThan(0);
    expect(live.expectedDamage, 'the tooltip number is not the card-face base value').not.toBe(live.baseDamage);
    expect(live.expectedInterval, 'the tooltip interval is not the card-face base value').not.toBe(live.baseCooldown);
    expect(live.drop, 'the dummy really lost HP through stepRun').toBeGreaterThan(0);
    expect(live.drop % live.perHit, `dealt ${live.drop} must be whole hits of ${live.perHit}`).toBe(0);

    // In manual mode a step(0) flushes the render pass so the tooltip reads the live rows
    // (P1-3): without it the DOM tip lags the settled numbers behind the last drawn frame.
    await page.evaluate(() => window.game!.step(0));
    await page.locator(`.hud-slots button[aria-label="${setup.name}"]`).hover();
    await expect(page.locator('.hud-tip .pp')).toBeVisible();
    const tip = await page.locator('.hud-tip .pp').textContent() ?? '';
    expect(tip).toContain(`伤害 ${live.expectedDamage}`);
    expect(tip).toContain(`间隔 ${live.expectedInterval}`);

    // The hovered node must keep its identity and its live words while the run advances.
    await page.evaluate(name => {
      (window as any).__slot = document.querySelector(`.hud-slots button[aria-label="${name}"]`);
    }, setup.name);
    await page.evaluate(() => window.game!.step(90, false));
    await page.evaluate(() => window.game!.step(0));
    const held = await page.evaluate(name => {
      const node = (window as any).__slot as Element | null;
      const shown = document.querySelector('.hud-tip .pp') as HTMLElement | null;
      return {
        same: node !== null && node === document.querySelector(`.hud-slots button[aria-label="${name}"]`),
        connected: node?.isConnected === true,
        visible: shown !== null && getComputedStyle(shown).display !== 'none',
        text: shown?.textContent ?? '',
      };
    }, setup.name);
    expect(held.same, 'the slot node was not rebuilt under the pointer').toBe(true);
    expect(held.connected).toBe(true);
    expect(held.visible, 'the tooltip stays up while hovering').toBe(true);
    expect(held.text).toContain(`伤害 ${live.expectedDamage}`);

    // A long card-face line wraps; the live rows must flow below it, never overlap it.
    const debt = await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      const card = (r.boss.cards as any[]).find((node: any) => node.id === 'e_debtblade');
      if (!card) throw new Error('the long-text fixture card is missing');
      r.cardStates.push({ card, level: 0, source: 3, wait: 0 });
      r.cards.owned.push(card.id);
      g.step(1, true);
      return card.name as string;
    });
    await page.locator(`.hud-slots button[aria-label="${debt}"]`).hover();
    await expect(page.locator('.hud-tip .pp')).toBeVisible();
    const boxes = await tipLayout(page);
    expect(boxes, 'the long-card tooltip is open').not.toBeNull();
    const { paper, rows } = boxes!;
    expect(rows.length, 'header + the long text + the live rows').toBeGreaterThanOrEqual(4);
    expect(rows[1]!.bottom - rows[1]!.top, 'the long card-face line really wraps').toBeGreaterThan(30);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i]!.top, `row ${i} must not overlap the row above`).toBeGreaterThanOrEqual(rows[i - 1]!.bottom - 0.5);
    }
    for (const row of rows) {
      expect(row.left).toBeGreaterThanOrEqual(paper.left - 0.5);
      expect(row.right).toBeLessThanOrEqual(paper.right + 0.5);
      expect(row.top).toBeGreaterThanOrEqual(paper.top - 0.5);
      expect(row.bottom).toBeLessThanOrEqual(paper.bottom + 0.5);
    }
    expect(paper.left).toBeGreaterThanOrEqual(0);
    expect(paper.right).toBeLessThanOrEqual(1600);
    expect(paper.top).toBeGreaterThanOrEqual(0);
    expect(paper.bottom).toBeLessThanOrEqual(900);
    expect(await page.locator('.hud-tip .pp').textContent()).toContain(debt);
    await shot(page, 'c-m1-hud-tooltip.png');
    await page.mouse.move(800, 320);

    // A real summon card deploys, shows its redeploy countdown, then returns to steady state.
    const first = await page.evaluate(() => {
      const r = window.game!.state as any;
      const duck = (r.boss.cards as any[]).find(c => c.id === 's_duck');
      if (!duck) throw new Error('the summon fixture card is missing');
      r.cardStates.push({ card: duck, level: 0, source: 3, wait: 0 });
      return duck.name;
    });
    const shown = await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      const dummy = r.enemies.enemies[0];
      for (let i = 0; i < 120; i++) {
        for (let j = r.enemies.enemies.length - 1; j >= 0; j--) if (r.enemies.enemies[j] !== dummy) r.enemies.enemies.splice(j, 1);
        dummy.x = r.player.x + 70; dummy.y = r.player.y;
        r.player.safeFor = 1_000_000;
        g.step(1, true);
        const cool = [...document.querySelectorAll<HTMLElement>('.hud-slots .cool')].find(node => (node.textContent ?? '').length > 0);
        if (cool && cool.style.display !== 'none') break;
      }
      const cool = [...document.querySelectorAll<HTMLElement>('.hud-slots .cool')].find(node => (node.textContent ?? '').length > 0);
      return { name: r.cardStates[r.cardStates.length - 1].card.name, visible: !!cool && cool.style.display !== 'none', text: cool?.textContent ?? '', left: Number(cool?.dataset.left ?? '-1') };
    });
    expect(shown.name).toBe(first);
    expect(shown.visible, 'the summon slot shows a redeploy countdown').toBe(true);
    expect(shown.text).toMatch(/^\d+\.\ds$/);
    expect(shown.left).toBeGreaterThan(0);
    await shot(page, 'c-m1-summon-cooldown.png');

    const later = await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      const dummy = r.enemies.enemies[0];
      for (let i = 0; i < 30; i++) {
        dummy.x = r.player.x + 70; dummy.y = r.player.y;
        for (const s of r.summons) s.hp = 1_000_000_000;
        r.player.safeFor = 1_000_000;
        g.step(1, false);
      }
      g.step(0); // refresh the manual-mode picture so the DOM read is live (P1-3)
      const cool = [...document.querySelectorAll<HTMLElement>('.hud-slots .cool')].find(node => (node.textContent ?? '').length > 0);
      return Number(cool?.dataset.left ?? '-1');
    });
    expect(later, 'the countdown really ticks down').toBeLessThan(shown.left);
    expect(later).toBeGreaterThan(0);

    const ended = await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      const dummy = r.enemies.enemies[0];
      for (let i = 0; i < 700; i++) {
        for (let j = r.enemies.enemies.length - 1; j >= 0; j--) if (r.enemies.enemies[j] !== dummy) r.enemies.enemies.splice(j, 1);
        dummy.x = r.player.x + 70; dummy.y = r.player.y;
        // Keep the deployed units alive so the per-kind cap fills and the card truly waits.
        for (const s of r.summons) s.hp = 1_000_000_000;
        r.player.safeFor = 1_000_000;
        g.step(1, false);
        g.step(0); // refresh the manual-mode picture so the DOM read is live (P1-3)
        const cool = [...document.querySelectorAll<HTMLElement>('.hud-slots .cool')].find(node => (node.textContent ?? '').length > 0);
        if (!cool || cool.style.display === 'none') return { hidden: true, steps: i };
      }
      return { hidden: false, steps: -1 };
    });
    expect(ended.hidden, 'the slot returns to its normal look when the redeploy clock ends').toBe(true);
    expect(errors).toEqual([]);
  });

  test('Covers C-AE1. sealed cards get their own row clear of the support row and the debuff chips', async ({ page }) => {
    const errors: string[] = [];
    await open(page, 'manual=1&seed=7&scene=play', errors);
    const view = await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      const book: any[] = r.boss.cards;
      const homing = book.find(c => c.id === r.startingWeapon);
      const attacks = book.filter(c => c.slot === 'attack' && c.id !== homing.id);
      const supports = book.filter(c => c.slot === 'support');
      const held = [homing, attacks[0], supports[0]];
      const sealed = [attacks[1], attacks[2], supports[1]];
      r.cardStates = [...held, ...sealed].map((card, i) => ({ card, level: 0, source: i, wait: 0 }));
      r.cards.owned = held.map(c => c.id);
      r.cards.sealed = sealed.map(c => c.id);
      r.debuffs = [{ kind: 'slow', amount: 0.3, timeLeft: 5 }];
      g.step(1, true);
      const rect = (node: Element): { left: number; right: number; top: number; bottom: number } => {
        const b = node.getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      };
      const buttons = [...document.querySelectorAll<HTMLElement>('.hud-slots button')];
      const sealedRects = buttons.filter(b => b.style.top === '736px').map(rect);
      const heldRects = buttons.filter(b => b.style.top === '822px').map(rect);
      const chip = document.querySelector<HTMLElement>('.hud-debuffs .pp');
      return { sealed: sealedRects, held: heldRects, chip: chip ? rect(chip) : null };
    });
    expect(view.sealed).toHaveLength(3);
    expect(view.held).toHaveLength(3);
    expect(view.chip, 'a live debuff chip is on the HUD').not.toBeNull();
    await expect(page.getByText('已归 BOSS 3')).toBeVisible();
    for (const sealed of view.sealed) {
      for (const held of view.held) {
        expect(sealed.bottom, 'the sealed row sits above the held rows').toBeLessThanOrEqual(held.top + 0.5);
      }
      expect(sealed.left, 'the sealed row clears the bottom-left debuff chips').toBeGreaterThan(view.chip!.right + 4);
    }
    await shot(page, 'c-m1-sealed-row.png');
    // A tooltip opened on the sealed row grows upwards and must clear that row.
    const sealedName = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.hud-slots button')]
      .find(node => node.style.top === '736px')?.getAttribute('aria-label') ?? '');
    expect(sealedName.length).toBeGreaterThan(0);
    await page.locator(`.hud-slots button[aria-label="${sealedName}"]`).hover();
    await expect(page.locator('.hud-tip .pp')).toBeVisible();
    const clearance = await page.evaluate(name => {
      const button = [...document.querySelectorAll<HTMLElement>('.hud-slots button')]
        .find(node => node.getAttribute('aria-label') === name)!;
      const paper = document.querySelector<HTMLElement>('.hud-tip .pp')!;
      return { tipBottom: paper.getBoundingClientRect().bottom, slotTop: button.getBoundingClientRect().top };
    }, sealedName);
    expect(clearance.tipBottom, 'the tooltip lifts above the hovered sealed card').toBeLessThanOrEqual(clearance.slotTop + 0.5);
    await page.mouse.move(800, 320);
    expect(errors).toEqual([]);
  });

  test('Covers C-AE4. the cut confirm previews the real gain, cancel keeps the scissors, and the owned copy is honest', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    await open(page, 'manual=1&seed=7&scene=play', errors);

    // A new run has no held cards, so the first offer is a fresh card.
    await page.evaluate(() => {
      const r = window.game!.state as any;
      r.cardStates = [];
      r.cards.owned = [];
      r.gold = 0;
    });
    await forceLevelUp(page);
    await key(page, 'KeyX');
    await key(page, 'Digit1');
    await expect(page.getByText('不会获得此卡并移出本局卡池')).toBeVisible();
    // The gold line comes from the run's injected cut tuning, never a copied literal.
    const unownedGold = await page.evaluate(() => (window.game!.state as any).cutTuning?.unownedGold ?? 0);
    expect(unownedGold).toBeGreaterThan(0);
    await expect(page.getByText(`金币 +${unownedGold}`, { exact: true })).toBeVisible();
    const preview = await page.evaluate(() => {
      const text = document.body.innerText;
      const name = /剪掉「([^」]+)」？/.exec(text)?.[1] ?? '';
      const line = text.split('\n').map(s => s.trim())
        .find(s => /^(暴击率|冷却缩减|范围|持续|全部伤害|护甲) \+\d/.test(s)) ?? '';
      const r = window.game!.state as any;
      return {
        name, line,
        gold: r.gold, sealed: r.cards.sealed.length,
        critChance: r.bonuses.critChance, cooldown: r.bonuses.cooldown, radius: r.bonuses.radius,
        durationBonus: r.bonuses.durationBonus, damage: r.bonuses.damage, armor: r.player.armor,
      };
    });
    expect(preview.name.length).toBeGreaterThan(0);
    expect(preview.line, 'the confirm names the essence attribute and its real gain').toMatch(/^.+ \+\d/);
    await settle(page);
    expectConfirmFits(await confirmLayout(page));
    await shot(page, 'c-m1-cut-confirm-unowned.png');

    // Cancel: the dialog closes, the scissors stay in hand, nothing is spent.
    await page.getByRole('button', { name: '再想想' }).click();
    await expect(page.getByText('不会获得此卡并移出本局卡池')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '剪下去' })).toHaveCount(0);
    const cancelled = await page.evaluate(() => {
      const r = window.game!.state as any;
      return { gold: r.gold, sealed: r.cards.sealed.length, scene: window.game!.scene, cutting: document.body.innerText.includes('[X] 放下剪刀') };
    });
    expect(cancelled.cutting, 'cancelling returns to the scissors-ready state').toBe(true);
    expect(cancelled.gold).toBe(preview.gold);
    expect(cancelled.sealed).toBe(preview.sealed);
    expect(cancelled.scene).toBe('choice');

    // Confirm with the same keyboard path: gold, seal and essence must match the preview.
    await key(page, 'Digit1');
    await expect(page.getByText('不会获得此卡并移出本局卡池')).toBeVisible();
    await page.getByRole('button', { name: '剪下去' }).click();
    // The cut animation outlasts the default wait on a busy machine.
    // The cut pays at once; stats are read before the follow-up pick changes them.
    await expect(page.getByText('再挑一张')).toBeVisible({ timeout: 30_000 });
    const cut = await page.evaluate(() => {
      const r = window.game!.state as any;
      return {
        gold: r.gold, sealed: r.cards.sealed.length, cards: r.cardStates.length,
        critChance: r.bonuses.critChance, cooldown: r.bonuses.cooldown, radius: r.bonuses.radius,
        durationBonus: r.bonuses.durationBonus, damage: r.bonuses.damage, armor: r.player.armor,
        held: r.cardStates.map((s: any) => s.card.name),
      };
    });
    await key(page, 'Digit1');
    await expect.poll(() => page.evaluate(() => window.game!.scene), { timeout: 30_000 }).toBe('play');
    expect(cut.gold - preview.gold, 'the cut pays the gold the confirm promised').toBe(unownedGold);
    expect(cut.sealed).toBe(preview.sealed + 1);
    expect(cut.cards, 'an unowned card is never gained by cutting it').toBe(0);
    expect(await page.evaluate(() => (window.game!.state as any).cardStates.map((s: any) => s.card.name))).not.toContain(preview.name);
    const match = /^(暴击率|冷却缩减|范围|持续|全部伤害|护甲) \+([\d.]+)(%?)$/.exec(preview.line)!;
    const label = match[1]!, gain = Number(match[2]) / (match[3] === '%' ? 100 : 1);
    const stat = ({ 暴击率: 'critChance', 冷却缩减: 'cooldown', 范围: 'radius', 持续: 'durationBonus', 全部伤害: 'damage', 护甲: 'armor' } as Record<string, string>)[label]!;
    const before: Record<string, number> = { critChance: preview.critChance, cooldown: preview.cooldown, radius: preview.radius, durationBonus: preview.durationBonus, damage: preview.damage, armor: preview.armor };
    const after: Record<string, number> = { critChance: cut.critChance, cooldown: cut.cooldown, radius: cut.radius, durationBonus: cut.durationBonus, damage: cut.damage, armor: cut.armor };
    expect(after[stat]! - before[stat]!, `the displayed ${label} +${match[2]} must really apply`).toBeCloseTo(gain, 6);

    // Owned cut: every card is owned, so the first offer is an upgrade of the held weapon.
    await page.evaluate(() => {
      const r = window.game!.state as any;
      const homing = (r.boss.cards as any[]).find(c => c.id === r.startingWeapon);
      r.cardStates = [{ card: homing, level: 0, source: 0, wait: 0 }];
      r.cards.owned = (r.boss.cards as any[]).map(c => c.id);
      r.player.hp = r.player.maxHp;
    });
    await forceLevelUp(page);
    await key(page, 'KeyX');
    await key(page, 'Digit1');
    await expect(page.getByText('失去：以后再也不能升级它（现有效果保留，腾出一格）')).toBeVisible();
    await expect(page.getByText(/金币 \+\d+/), 'an owned cut promises no gold').toHaveCount(0);
    await expect(page.getByText(/^(暴击率|冷却缩减|范围|持续|全部伤害|护甲) \+\d/m), 'an owned cut promises no essence').toHaveCount(0);
    await settle(page);
    expectConfirmFits(await confirmLayout(page));
    await shot(page, 'c-m1-cut-confirm-owned.png');

    // Cancel it; a fallback supply under the scissors never opens a confirm.
    await page.getByRole('button', { name: '再想想' }).click();
    await expect(page.getByText('失去：以后再也不能升级它（现有效果保留，腾出一格）')).toHaveCount(0);
    const beforeFallback = await page.evaluate(() => (window.game!.state as any).cards.sealed.length);
    await key(page, 'Digit2');
    await page.waitForTimeout(300);
    await expect(page.getByRole('button', { name: '剪下去' })).toHaveCount(0);
    expect(await page.evaluate(() => (window.game!.state as any).cards.sealed.length)).toBe(beforeFallback);

    // Put the scissors down and take the upgrade so the run continues normally.
    await key(page, 'KeyX');
    await key(page, 'Digit1');
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
    expect(await page.evaluate(() => (window.game!.state as any).cardStates[0].level)).toBe(1);
    expect(errors).toEqual([]);
  });

  test('Covers C-AE4. the pause sheet lists both slots, the sealed cards and the top damage without covering its buttons', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    await open(page, 'manual=1&seed=7&scene=play', errors);
    const setup = await page.evaluate(() => {
      const r = window.game!.state as any;
      const book: any[] = r.boss.cards;
      const homing = book.find(c => c.id === r.startingWeapon);
      r.cardStates = [{ card: homing, level: 0, source: 0, wait: 0 }];
      return { name: homing.name };
    });
    await prepareArena(page);
    await stepPinned(page, 120);
    const names = await page.evaluate(() => {
      const r = window.game!.state as any;
      const book: any[] = r.boss.cards;
      const homing = book.find(c => c.id === r.startingWeapon);
      const attacks = [homing, ...book.filter(c => c.slot === 'attack' && c.id !== homing.id).slice(0, 5)];
      const supports = book.filter(c => c.slot === 'support').slice(0, 6);
      const sealed = [
        ...book.filter(c => c.slot === 'attack' && !attacks.includes(c)).slice(0, 4),
        ...book.filter(c => c.slot === 'support' && !supports.includes(c)).slice(0, 3),
      ];
      r.cardStates = [...attacks, ...supports].map((card, i) => ({ card, level: 0, source: i, wait: 0 }));
      r.cards.owned = [...attacks, ...supports].map(c => c.id);
      r.cards.sealed = sealed.map(c => c.id);
      r.enemies.enemies.length = 0;
      r.debuffs = [];
      return { attack: attacks.map(c => c.name), support: supports.map(c => c.name), sealed: sealed.map(c => c.name) };
    });
    await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, true); });
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
    await expect(page.getByText('先歇一下')).toBeVisible();
    await page.waitForTimeout(600);

    const sheet = await page.evaluate(() => {
      const results = [...document.querySelectorAll<HTMLElement>('.screen .pp')].find(node => node.style.left === '380px');
      const buttons = [...document.querySelectorAll<HTMLElement>('.screen button')];
      const primary = buttons.find(node => (node.textContent ?? '').includes('继续'));
      const box = (node: Element | undefined): { top: number; bottom: number } | null => {
        if (!node) return null;
        const r = node.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom };
      };
      return { text: results?.innerText ?? '', results: box(results), primary: box(primary) };
    });
    const values = await page.evaluate(first => {
      const nodes = [...document.querySelectorAll<HTMLElement>('.screen .t')].filter(node => node.style.left === '792px');
      const valueFor = (name: string) => nodes.find(node => (node.textContent ?? '').includes(name))?.textContent ?? '';
      return { attack: valueFor(first.attack), support: valueFor(first.support), sealed: valueFor(first.sealed) };
    }, { attack: names.attack[0]!, support: names.support[0]!, sealed: names.sealed[0]! });
    expect(sheet.text).toContain('攻击卡');
    expect(sheet.text).toContain('辅助卡');
    expect(sheet.text).toContain('已归 BOSS');
    expect(sheet.text).toContain('最高伤害');
    // The pause sheet carries the damage entry and keeps its older actions (plan U8).
    await expect(page.getByRole('button', { name: '伤害构成' })).toBeVisible();
    await expect(page.getByRole('button', { name: '图鉴' })).toBeVisible();
    await expect(page.getByRole('button', { name: '设置' })).toBeVisible();
    // Six held cards fit on two lines each instead of hiding two behind "等 6 张".
    expect(sheet.text, 'a full loadout is never clipped').not.toContain('等 6 张');
    expect(values.attack.split('\n'), 'six attack cards take two lines').toHaveLength(2);
    expect(values.attack.split('\n').join('、')).toBe(names.attack.map(name => `${name} Lv1`).join('、'));
    expect(values.support.split('\n'), 'six support cards take two lines').toHaveLength(2);
    expect(values.support.split('\n').join('、')).toBe(names.support.map(name => `${name} Lv1`).join('、'));
    expect(values.sealed, 'seven sealed cards still collapse to a count').toContain('等 7 张');
    expect(sheet.text, `the top-damage row names ${setup.name}`).toContain(`${setup.name} · 100%`);
    expect(sheet.results).not.toBeNull();
    expect(sheet.primary).not.toBeNull();
    expect(sheet.results!.bottom, 'the rows never run under the buttons').toBeLessThanOrEqual(sheet.primary!.top);
    await shot(page, 'c-m1-pause-summary.png');

    // The pause entry opens the same damage panel and returns to the pause sheet (plan U8).
    await page.getByRole('button', { name: '伤害构成' }).click();
    await expect(page.getByText('伤害记录')).toBeVisible();
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        try { animation.finish(); } catch { /* endless loops never finish */ }
      }
    });
    await key(page, 'Escape');
    await expect(page.getByText('先歇一下')).toBeVisible();
    await expect(page.getByRole('button', { name: '伤害构成' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Covers C-AE3. Tab walks the live ranking without pausing; the pause menu opens every figure', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    await open(page, 'manual=1&seed=7&scene=play', errors);

    const setup = await page.evaluate(() => {
      const r = window.game!.state as any;
      const book: any[] = r.boss.cards;
      const homing = book.find(c => c.id === r.startingWeapon);
      const chain = book.find(c => c.id === 'w_chain');
      if (!homing || !chain) throw new Error('the attribution fixture cards are missing');
      r.cardStates = [
        { card: homing, level: 0, source: 0, wait: 0 },
        { card: chain, level: 0, source: 1, wait: 0 },
      ];
      r.cards.owned = [homing.id, chain.id];
      // The sealed card still fights and still counts, on its own row.
      r.cards.sealed = [chain.id];
      return { homing: homing.name, chain: chain.name };
    });
    await prepareArena(page);
    await stepPinned(page, 180);

    const expected = await page.evaluate(() => {
      const r = window.game!.state as any;
      const merged = new Map<string, { name: string; effective: number }>();
      const record = r.damageRecord;
      for (let i = 0; i < record.effective.length; i++) {
        if ((record.hits[i] ?? 0) <= 0) continue;
        const state = (r.cardStates as any[]).find(s => s.source === i);
        const cardId = (record.keys[i] as string | undefined) || state?.card.id;
        const key = cardId ?? `slot:${i}`;
        const name = cardId
          ? (r.boss.cards as any[]).find(c => c.id === cardId)?.name ?? cardId
          : key === 'bomb' ? '炸弹拾取' : '其他来源';
        const row = merged.get(name) ?? { name, effective: 0 };
        row.effective += record.effective[i];
        merged.set(name, row);
      }
      if (record.bomb.hits > 0) merged.set('炸弹拾取', { name: '炸弹拾取', effective: record.bomb.effective });
      const names = [...merged.values()].sort((a, b) => b.effective - a.effective || a.name.localeCompare(b.name)).map(row => row.name);
      return { names, hits: record.hits[1] ?? 0, t: r.t };
    });
    expect(setup.chain.length).toBeGreaterThan(0);
    expect(expected.hits, 'the sealed card dealt real stepRun damage').toBeGreaterThan(0);
    expect(expected.names.length).toBeGreaterThanOrEqual(2);

    const scene = () => page.evaluate(() => window.game!.scene);
    const time = () => page.evaluate(() => (window.game!.state as any).t);
    const tab = async () => {
      await key(page, 'Tab');
      await page.evaluate(() => window.game!.step(1, true));
    };
    const float = page.locator('.dmg-float');
    // The ranking is on screen from the start of play, icons and shares only.
    await page.evaluate(() => window.game!.step(1, true));
    await expect(float).toHaveAttribute('data-mode', 'icons');
    await expect(float.locator('.dmg-row')).toHaveCount(expected.names.length);
    const before = await time();
    await tab();
    expect(await scene(), 'Tab never opens a sheet in battle').toBe('play');
    await expect(float).toHaveAttribute('data-mode', 'names');
    await expect(float.locator('.dmg-name').first()).toBeVisible();
    await tab();
    await expect(float).toHaveAttribute('data-mode', 'values');
    await tab();
    await expect(float).toBeHidden();
    await tab();
    await expect(float).toHaveAttribute('data-mode', 'icons');
    expect(await time(), 'the clock never stops for it').toBeGreaterThan(before);

    // The pause entry opens the detailed page, with the frozen clock.
    await page.evaluate(() => { window.game!.press('KeyP'); window.game!.step(1, true); });
    await expect.poll(scene).toBe('pause');
    await page.getByRole('button', { name: '伤害构成' }).click();
    await expect.poll(scene).toBe('damage');
    await expect(page.getByText('伤害记录')).toBeVisible();
    await finishAnimations(page);
    const pausedT = await time();
    await page.evaluate(() => window.game!.step(20, false));
    expect(await time(), 'the clock is frozen').toBe(pausedT);

    const panel = await page.evaluate(() => {
      const paper = [...document.querySelectorAll<HTMLElement>('.screen .pp')].find(node => node.style.left === '50px');
      if (!paper) return null;
      const face = paper.querySelector<HTMLElement>('.pp-face')!;
      const texts = [...face.querySelectorAll<HTMLElement>('.t')];
      const names = texts.filter(node => node.style.left === '62px' && !['来源', '合计'].includes(node.textContent ?? ''))
        .map(node => ({ text: node.textContent ?? '', red: getComputedStyle(node).color === 'rgb(216, 56, 31)' }));
      return {
        names,
        words: texts.map(node => node.textContent ?? ''),
        boxes: texts.map(node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }),
        frame: paper.getBoundingClientRect(),
      };
    });
    expect(panel, 'the detailed page is open').not.toBeNull();
    const shown = panel!.names.map(row => row.text.replace('（已归 BOSS）', ''));
    expect(shown, 'rows follow the real effective damage, largest first').toEqual(expected.names);
    expect(panel!.names[0]!.red, 'the top row is highlighted').toBe(true);
    expect(panel!.names[1]?.red, 'only the top row is highlighted').toBe(false);
    expect(panel!.names.some(row => row.text.endsWith('（已归 BOSS）')), 'the sealed card says where it went').toBe(true);
    for (const heading of ['等级', '占比', '伤害', '过量', '过量比例', '命中', '单次平均', '击杀', '每秒', '近 30 秒每秒', '合计']) {
      expect(panel!.words).toContain(heading);
    }
    const boxes = panel!.boxes;
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i]!;
      expect(a.left).toBeGreaterThanOrEqual(panel!.frame.left - 0.5);
      expect(a.right).toBeLessThanOrEqual(panel!.frame.right + 0.5);
      expect(a.bottom).toBeLessThanOrEqual(panel!.frame.bottom + 0.5);
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j]!;
        const overlap = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
        expect(overlap, `${panel!.words[i]} overlaps ${panel!.words[j]}`).toBe(false);
      }
    }
    await shot(page, 'area-h-detail.png');
    await key(page, 'Escape');
    await expect.poll(scene).toBe('pause');
    await expect(page.getByText('先歇一下')).toBeVisible();

    // More than one page: the pager shows the rest and keeps the top-row highlight off page two.
    const many = await page.evaluate(() => {
      const r = window.game!.state as any;
      const book: any[] = r.boss.cards;
      const ids = book.slice(0, 12);
      const record = r.damageRecord;
      ids.forEach((card, i) => {
        record.keys[i] = card.id;
        record.hits[i] = 1;
        record.effective[i] = 100 + i * 10;
        record.overkill[i] = 0;
      });
      return ids.map(card => card.name);
    });
    await page.getByRole('button', { name: '伤害构成' }).click();
    await expect.poll(scene).toBe('damage');
    await expect(page.getByText('第 1 / 2 页')).toBeVisible();
    await page.getByRole('button', { name: '下一页' }).click();
    await expect(page.getByText('第 2 / 2 页')).toBeVisible();
    const pageTwo = await page.evaluate(() => {
      const paper = [...document.querySelectorAll<HTMLElement>('.screen .pp')].find(node => node.style.left === '50px')!;
      return [...paper.querySelectorAll<HTMLElement>('.pp-face .t')]
        .filter(node => node.style.left === '62px' && !['来源', '合计'].includes(node.textContent ?? ''))
        .map(node => ({ text: node.textContent ?? '', red: getComputedStyle(node).color === 'rgb(216, 56, 31)' }));
    });
    expect(pageTwo.length, 'the second page holds the remaining rows').toBe(3);
    // Twelve rows sorted by effective damage, nine per page: page two is the tail.
    expect(pageTwo.map(row => row.text.replace('（已归 BOSS）', ''))).toEqual([many[2], many[1], many[0]]);
    expect(pageTwo.every(row => !row.red), 'the top-row highlight stays on page one').toBe(true);
    await finishAnimations(page);
    await key(page, 'Escape');
    await expect.poll(scene).toBe('pause');
    await page.getByRole('button', { name: '继续' }).click();
    await expect.poll(scene).toBe('play');

    // A level-up window owns Tab: it must not change the ranking underneath it.
    await forceLevelUp(page);
    await tab();
    expect(await scene()).toBe('choice');
    await expect(float).toHaveAttribute('data-mode', 'icons');
    await key(page, 'Digit1');
    await expect.poll(scene).toBe('play');
    expect(errors).toEqual([]);
  });

  test('Covers H-AE3/AE4. a full build fits the ranking, which never takes the mouse nor covers the HUD', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    await open(page, 'manual=1&seed=7&scene=play', errors);
    await page.evaluate(() => {
      const r = window.game!.state as any;
      const book: any[] = r.boss.cards;
      const attack = book.filter(c => c.slot === 'attack').slice(0, 9);
      const support = book.filter(c => c.slot === 'support').slice(0, 6);
      r.cardStates = [...attack, ...support].map((card, source) => ({ card, level: 0, source, wait: 0 }));
      r.cards.owned = r.cardStates.map((s: any) => s.card.id);
      r.cards.sealed = attack.slice(6).map((c: any) => c.id);
      const record = r.damageRecord;
      [...attack, ...support].forEach((card, i) => {
        record.keys[i] = card.id; record.hits[i] = 1; record.effective[i] = 90000 - i * 4000;
      });
      record.bomb.hits = 1;
      record.bomb.effective = 1234;
      // A merchant far to the left, so an edge arrow points past the ranking.
      Object.assign(r.merchant, { phase: 'present', x: r.player.x - 3000, y: r.player.y });
      r.player.hp = r.player.maxHp = 1e9;
      window.game!.step(20, true);
    });
    const float = page.locator('.dmg-float');
    const measure = () => page.evaluate(() => {
      const box = (node: Element) => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
      const hud = document.querySelector('.hud')!;
      const panel = box(hud.querySelector('.dmg-float')!);
      const others = [...hud.querySelectorAll('.pp, .hit')].filter(node => !node.closest('.dmg-float'))
        .map(box).filter(r => r.right > r.left && r.bottom > r.top);
      const rows = [...hud.querySelectorAll('.dmg-row')].map(box);
      return { panel, others, rows, view: { w: innerWidth, h: innerHeight } };
    });
    for (const mode of ['icons', 'names', 'values']) {
      await expect(float).toHaveAttribute('data-mode', mode);
      await finishAnimations(page);
      const { panel, others, rows, view } = await measure();
      expect(rows.length, 'every source has a row').toBeGreaterThanOrEqual(16);
      for (const row of rows) {
        expect(row.top).toBeGreaterThanOrEqual(0);
        expect(row.bottom).toBeLessThanOrEqual(view.h);
      }
      for (const other of others) {
        const overlap = panel.left < other.right - 1 && other.left < panel.right - 1 && panel.top < other.bottom - 1 && other.top < panel.bottom - 1;
        expect(overlap, `${mode}: ranking over ${JSON.stringify(other)}`).toBe(false);
      }
      await shot(page, `area-h-ranking-${mode}.png`);
      await key(page, 'Tab');
      await page.evaluate(() => window.game!.step(1, true));
    }
    await key(page, 'Tab');
    await page.evaluate(() => window.game!.step(1, true));
    await key(page, 'Tab');
    await page.evaluate(() => window.game!.step(1, true));
    // Holding the left button over the ranking still walks the hero toward it.
    const box = (await float.boundingBox())!;
    const from = await page.evaluate(() => (window.game!.state as any).player.x);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.evaluate(() => window.game!.step(30, true));
    await page.mouse.up();
    expect(await page.evaluate(() => (window.game!.state as any).player.x)).toBeLessThan(from - 10);
    expect(errors).toEqual([]);
  });

  test('Covers C-AE5. the settlement shows every report field, survives a refused clipboard and returns from the damage panel', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) },
      });
    });
    await open(page, 'manual=1&seed=7&scene=play', errors);
    await prepareArena(page);
    await stepPinned(page, 120);

    const setup = await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      const book: any[] = r.boss.cards;
      const attacks = book.filter((c: any) => c.slot === 'attack');
      const supports = book.filter((c: any) => c.slot === 'support');
      const held = [...attacks.slice(0, 6), ...supports.slice(0, 6)];
      const sealed = [attacks[6], attacks[7], supports[6]].filter(Boolean);
      r.cardStates = held.map((card: any, i: number) => ({ card, level: i % 4, source: i, wait: 0 }));
      r.cards.owned = held.map((card: any) => card.id);
      r.cards.sealed = sealed.map((card: any) => card.id);
      const stats = r.telemetry.layerStats;
      stats.length = 0;
      // Coherent times: every summon and clear sits inside the 03:20 survival.
      stats.push({ layerIndex: 0, enteredAt: 0, bossSummonedAt: 20, bossClearedAt: 50, frenzied: false });
      stats.push({ layerIndex: 1, enteredAt: 50, bossSummonedAt: 80, bossClearedAt: 130, frenzied: true });
      stats.push({ layerIndex: 2, enteredAt: 130, bossSummonedAt: 160, frenzied: true });
      r.layerIndex = 2;
      r.layerStart = 130;
      r.clock.elapsed = 200;
      r.telemetry.cutsHistory = sealed.map((card: any, i: number) => ({
        cardId: card.id, school: card.school, layerIndex: i % 2, levelAtCut: 5 + i, owned: i === 0,
      }));
      r.telemetry.damageTaken = 345;
      r.telemetry.lastHitSource = { phase: 'field', kind: 'enemy_shot', sourceId: 'chaser' };
      // v0.1.7 U3: 局末结余要带着换算出处出现在结算页与战报里。
      r.gold = 1234;
      r.player.hp = 0;
      r.player.safeFor = 0;
      g.step(1, true);
      return { held: held.length, sealed: sealed.length, cutNames: sealed.map((card: any) => card.name) };
    });
    expect(setup.held).toBe(12);
    expect(setup.sealed).toBe(3);
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('settlement');
    await page.waitForTimeout(700);
    await finishAnimations(page);

    const pageText = await page.evaluate(() => document.body.innerText);
    for (const marker of [
      '这一局先到这里', '版本', '种子', '姿态', '主 / 副流派', '等级', '总击杀', '生存时间',
      '总有效伤害', '总承伤', '死亡来源', '召唤', 'BOSS 战', '狂暴', '持卡',
      '结余金币', '结算分数（1 金 = 1 分）',
      '再来一局', '查看伤害', '一键复制战报', '回到标题',
    ]) {
      expect(pageText, `${marker} is on the settlement`).toContain(marker);
    }
    expect(pageText).toContain('这一局先到这里');
    expect(pageText, 'the carried gold is printed with its source').toContain('1,234');
    expect(pageText).toContain('结算分数（1 金 = 1 分）');
    expect(pageText, 'the survival and the boss summon agree').toContain('生存 03:20');
    expect(pageText).toContain('召唤 00:20');
    expect(pageText).toContain('BOSS 战 00:30');

    // Full loadout: every text stays inside its paper and all buttons stay below both.
    const layout = async () => page.evaluate(() => {
      const papers = [...document.querySelectorAll<HTMLElement>('.screen .pp')]
        .filter(node => ['140px', '820px'].includes(node.style.left));
      const box = (node: Element) => {
        const b = node.getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      };
      const texts = papers.flatMap(paper => [...paper.querySelectorAll<HTMLElement>('.t')]
        .map(node => ({ ...box(node), paper: box(paper), text: node.textContent ?? '' })));
      const buttons = [...document.querySelectorAll<HTMLElement>('.screen button')]
        .filter(node => ['再来一局', '查看伤害', '一键复制战报', '回到标题'].some(text => (node.textContent ?? '').includes(text)))
        .map(box);
      return { papers: papers.map(box), texts, buttons };
    });
    const checkLayout = (value: Awaited<ReturnType<typeof layout>>) => {
      expect(value.papers).toHaveLength(2);
      for (const paper of value.papers) {
        expect(paper.left).toBeGreaterThanOrEqual(0);
        expect(paper.right).toBeLessThanOrEqual(1600);
        expect(paper.top).toBeGreaterThanOrEqual(0);
        expect(paper.bottom).toBeLessThanOrEqual(900);
      }
      expect(value.buttons).toHaveLength(4);
      const paperBottom = Math.max(...value.papers.map(paper => paper.bottom));
      for (const button of value.buttons) {
        expect(button.top, 'no button hides under a list').toBeGreaterThanOrEqual(paperBottom - 0.5);
        expect(button.bottom).toBeLessThanOrEqual(900);
      }
      for (const text of value.texts) {
        expect(text.top, `"${text.text}" stays inside its paper`).toBeGreaterThanOrEqual(text.paper.top - 0.5);
        expect(text.bottom).toBeLessThanOrEqual(text.paper.bottom + 0.5);
        expect(text.left).toBeGreaterThanOrEqual(text.paper.left - 0.5);
        expect(text.right).toBeLessThanOrEqual(text.paper.right + 0.5);
      }
    };
    checkLayout(await layout());
    await shot(page, 'c-m2-settlement.png');

    // Max loadout pages: the cuts move to the last page, still inside the paper.
    for (let i = 0; i < 6; i++) {
      const text = await page.evaluate(() => document.body.innerText);
      const pageNo = text.match(/第 (\d+) \/ (\d+) 页/);
      if (!pageNo || pageNo[1] === pageNo[2]) break;
      await page.getByRole('button', { name: '下一页' }).click();
    }
    await finishAnimations(page);
    expect(await page.getByText('已剪卡').count(), 'the cut list is reachable by paging').toBeGreaterThan(0);
    for (const name of setup.cutNames) await expect(page.getByText(name, { exact: false }).first()).toBeVisible();
    checkLayout(await layout());

    // A refused clipboard opens the manual fallback, fully selected and copyable.
    // Do NOT settle or reset scroll here: the frame itself must never scroll (B1).
    await page.getByRole('button', { name: '一键复制战报' }).click();
    const area = page.locator('textarea.copy-text');
    await expect(area).toBeVisible();
    await expect(page.getByText('剪贴板不可用')).toBeVisible();
    await finishAnimations(page);
    const fallback = await page.evaluate(() => {
      const field = document.querySelector<HTMLTextAreaElement>('textarea.copy-text')!;
      const style = getComputedStyle(field);
      const rect = field.getBoundingClientRect();
      const close = [...document.querySelectorAll<HTMLElement>('.screen button')]
        .find(node => (node.textContent ?? '').includes('关闭'))!;
      const closeBox = close.getBoundingClientRect();
      const frame = document.querySelector<HTMLElement>('.ui-frame')!;
      return {
        value: field.value,
        readOnly: field.readOnly,
        focused: document.activeElement === field,
        start: field.selectionStart,
        end: field.selectionEnd,
        userSelect: style.userSelect,
        pointerEvents: style.pointerEvents,
        scrollTop: frame.scrollTop,
        scrollLeft: frame.scrollLeft,
        rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
        closeTop: closeBox.top,
      };
    });
    expect(fallback.scrollTop, 'the UI frame never scrolls to reveal the focused field').toBe(0);
    expect(fallback.scrollLeft).toBe(0);
    expect(fallback.readOnly, 'the fallback field is read-only').toBe(true);
    for (const marker of [
      '结果：', '版本：', '种子：7', '姿态：', '主 / 副流派：', '等级：', '总击杀：', '生存时长：',
      '逐层：', '召唤 ', 'BOSS 战 ', '狂暴 ', '总有效伤害：', '总承伤：', '死亡来源：', '持卡：', '已剪卡：',
      '结余金币：1,234 金', '折合 1,234 分',
    ]) {
      expect(fallback.value, `${marker} is in the fallback report`).toContain(marker);
    }
    expect(fallback.value).not.toContain('{');
    expect(fallback.focused, 'the fallback field is focused').toBe(true);
    expect(fallback.start).toBe(0);
    expect(fallback.end, 'the whole report is selected').toBe(fallback.value.length);
    expect(fallback.userSelect).toBe('text');
    expect(fallback.pointerEvents).toBe('auto');
    expect(fallback.rect.left).toBeGreaterThanOrEqual(0);
    expect(fallback.rect.right).toBeLessThanOrEqual(1600);
    expect(fallback.rect.top, 'the field sits inside the viewport, not above it').toBeGreaterThanOrEqual(0);
    expect(fallback.rect.bottom).toBeLessThanOrEqual(900);
    expect(fallback.rect.bottom, 'the field never covers the close button').toBeLessThanOrEqual(fallback.closeTop);
    await shot(page, 'c-m2-copy-fallback.png');
    await key(page, 'Escape');
    await expect(area).toHaveCount(0);
    await finishAnimations(page);
    expect(
      await page.evaluate(() => document.querySelector<HTMLElement>('.ui-frame')!.scrollTop),
      'closing the fallback never scrolls the settlement away',
    ).toBe(0);
    const buttonsAfter = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.screen button')]
      .filter(node => ['再来一局', '查看伤害', '一键复制战报', '回到标题'].some(text => (node.textContent ?? '').includes(text)))
      .map(node => {
        const b = node.getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      }));
    expect(buttonsAfter).toHaveLength(4);
    for (const button of buttonsAfter) {
      expect(button.top, 'the settlement buttons are back in the viewport').toBeGreaterThanOrEqual(0);
      expect(button.bottom).toBeLessThanOrEqual(900);
      expect(button.left).toBeGreaterThanOrEqual(0);
      expect(button.right).toBeLessThanOrEqual(1600);
    }
    await expect(page.getByText('总有效伤害')).toBeVisible();

    // 查看伤害 opens above the settlement and closes back to it.
    await page.getByRole('button', { name: '查看伤害' }).click();
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('damage');
    await expect(page.getByText('伤害记录')).toBeVisible();
    await finishAnimations(page);
    await key(page, 'Escape');
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('settlement');
    await expect(page.getByText('总有效伤害')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Covers C-AE5. a granted clipboard copies the same report the page shows and confirms with a banner', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    await page.addInitScript(() => {
      (window as any).__copied = [];
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: (text: string) => { (window as any).__copied.push(text); return Promise.resolve(); } },
      });
    });
    await open(page, 'manual=1&seed=7&scene=play', errors);
    await prepareArena(page);
    await stepPinned(page, 60);
    await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      r.player.hp = 0;
      r.player.safeFor = 0;
      g.step(1, true);
    });
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('settlement');
    await page.waitForTimeout(600);

    await page.getByRole('button', { name: '一键复制战报' }).click();
    await expect(page.getByText('已复制')).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as any).__copied.length)).toBe(1);
    const copied = await page.evaluate(() => (window as any).__copied[0] as string);
    expect(copied).toContain('剪纸幸存者 · 战报');
    expect(copied).toContain('种子：7');
    expect(copied).toContain('总有效伤害');
    expect(copied).not.toContain('{');
    await expect(page.locator('textarea.copy-text')).toHaveCount(0);
    await expect(page.getByText('总有效伤害')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Covers C-AE5. a monitored run copies the report with its performance paragraph', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    await page.addInitScript(() => {
      (window as any).__copied = [];
      // The monitor is on before the run, so the report carries its paragraph (R11).
      localStorage.setItem('cut-survivors.prefs.v1', JSON.stringify({ perfMonitor: true }));
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: (text: string) => { (window as any).__copied.push(text); return Promise.resolve(); } },
      });
    });
    await open(page, 'seed=7&scene=play', errors);
    // The real frame loop must count some frames before the hero falls.
    await page.evaluate(() => { (window.game!.state as any).player.safeFor = 1_000_000; });
    await page.waitForTimeout(1200);
    await expect(page.getByText(/^\d+ 帧$/)).toBeVisible();
    await shot(page, 'perf-monitor-fps.png');
    await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      r.player.hp = 0;
      r.player.safeFor = 0;
      g.step(1, true);
    });
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('settlement');
    await page.waitForTimeout(600);

    await page.getByRole('button', { name: '一键复制战报' }).click();
    await expect.poll(() => page.evaluate(() => (window as any).__copied.length)).toBe(1);
    const copied = await page.evaluate(() => (window as any).__copied[0] as string);
    expect(copied).toContain('性能（游戏内监测）：');
    expect(copied).toContain('平均帧数：');
    expect(copied).toContain('最长一次停顿：');
    expect(copied).toContain('估计刷新率');
    expect(copied).not.toContain('{');
    expect(errors).toEqual([]);
  });

  test('Covers C-AE2. the two feedback switches gate live effects, persist across a reload and restore', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    await open(page, 'manual=1&seed=7&scene=pause', errors);
    await page.getByRole('button', { name: '设置' }).click();
    await expect(page.getByRole('switch', { name: '震屏' })).toBeVisible();
    await expect(page.getByRole('switch', { name: '伤害数字' })).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, 'c-m1-settings.png');
    // Ten rows in two columns: no control sits on another or leaves the window (Area H).
    const boxes = await page.locator('.screen button.hit').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON() as DOMRect));
    const view = page.viewportSize()!;
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i]!;
      expect(a.right).toBeLessThanOrEqual(view.width);
      expect(a.bottom).toBeLessThanOrEqual(view.height);
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j]!;
        expect(a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1, `controls ${i} and ${j}`).toBe(false);
      }
    }

    await page.getByRole('switch', { name: '震屏' }).click();
    await page.getByRole('switch', { name: '伤害数字' }).click();
    await expect(page.getByRole('switch', { name: '震屏' })).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByRole('switch', { name: '伤害数字' })).toHaveAttribute('aria-checked', 'false');

    // The settings panel listens for Escape itself; do not step the game under it.
    await key(page, 'Escape');
    await expect(page.getByText('先歇一下')).toBeVisible();
    await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, true); });
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');

    const off = await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      r.enemies.enemies.length = 0;
      for (let i = 0; i < 300 && r.enemies.enemies.length === 0; i++) { r.player.safeFor = 1_000_000; g.step(1, false); }
      const dummy = r.enemies.enemies[0];
      if (!dummy) throw new Error('no enemy spawned');
      dummy.hp = dummy.maxHp = 1_000_000_000;
      dummy.armor = 0;
      dummy.reduction = 0;
      for (let i = 0; i < 180; i++) {
        for (let j = r.enemies.enemies.length - 1; j >= 0; j--) if (r.enemies.enemies[j] !== dummy) r.enemies.enemies.splice(j, 1);
        dummy.x = r.player.x + 70; dummy.y = r.player.y;
        r.player.safeFor = 1_000_000;
        g.step(1, false);
      }
      const numbers = g.stats!().numbers;
      r.player.hp -= 10;
      r.player.safeFor = 0;
      g.step(1, true);
      return { numbers, trauma: g.stats!().trauma };
    });
    expect(off.numbers, 'damage numbers stay off').toBe(0);
    expect(off.trauma, 'screen shake stays off even when the hero is hit').toBe(0);

    // The prefs survived a full page load, and the switches still read off.
    await page.reload();
    await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
    expect(await page.evaluate(() => window.game!.prefs)).toMatchObject({ screenShake: false, damageNumbers: false });
    await page.getByRole('button', { name: '设置' }).click();
    await expect(page.getByRole('switch', { name: '震屏' })).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByRole('switch', { name: '伤害数字' })).toHaveAttribute('aria-checked', 'false');
    await page.getByRole('switch', { name: '震屏' }).click();
    await page.getByRole('switch', { name: '伤害数字' }).click();
    await key(page, 'Escape');
    await expect(page.getByText('先歇一下')).toBeVisible();
    await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1, true); });
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');

    const on = await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      r.enemies.enemies.length = 0;
      for (let i = 0; i < 300 && r.enemies.enemies.length === 0; i++) { r.player.safeFor = 1_000_000; g.step(1, false); }
      const dummy = r.enemies.enemies[0];
      if (!dummy) throw new Error('no enemy spawned');
      dummy.hp = dummy.maxHp = 1_000_000_000;
      dummy.armor = 0;
      dummy.reduction = 0;
      for (let i = 0; i < 180; i++) {
        for (let j = r.enemies.enemies.length - 1; j >= 0; j--) if (r.enemies.enemies[j] !== dummy) r.enemies.enemies.splice(j, 1);
        dummy.x = r.player.x + 70; dummy.y = r.player.y;
        r.player.safeFor = 1_000_000;
        g.step(1, false);
      }
      const numbers = g.stats!().numbers;
      r.player.hp -= 10;
      r.player.safeFor = 0;
      g.step(1, true);
      return { numbers, trauma: g.stats!().trauma };
    });
    expect(on.numbers, 'damage numbers come back on').toBeGreaterThan(0);
    expect(on.trauma, 'screen shake comes back on').toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('Covers C-AE6. the codex stays locked before a run, persists real unlocks, pages and never leaks locked names', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    // Only the first document clears storage; a reload must keep the collection.
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('m3-codex-seeded')) {
        localStorage.clear();
        sessionStorage.setItem('m3-codex-seeded', '1');
      }
    });
    const TABS: Record<string, string> = {
      precision: '点杀', barrage: '弹幕', melee: '近战', element: '元素', summon: '召唤', guard: '护盾', functional: '通用',
    };
    await open(page, 'manual=1', errors);
    await expect(page.getByRole('button', { name: '开始游戏' })).toBeVisible();
    await finishAnimations(page);

    const book = await page.evaluate(() => (window.game!.state as any).boss.cards.map((card: any) => ({ id: card.id, name: card.name, school: card.school })));
    const start = await page.evaluate(() => ({ id: (window.game!.state as any).startingWeapon, name: (window.game!.state as any).boss.cards.find((card: any) => card.id === (window.game!.state as any).startingWeapon)!.name }));

    // The title's placeholder run must not unlock anything, even after reading the codex.
    expect(await page.evaluate(() => localStorage.getItem('cut-survivors.codex.v1'))).toBeNull();
    await page.getByRole('button', { name: '图鉴' }).click();
    await expect(page.getByText('指一张卡看看')).toBeVisible();
    const lockedGrid = await page.locator('.codex-grid').innerText();
    expect(lockedGrid).toContain('？');
    for (const card of book) expect(lockedGrid, `${card.name} must stay hidden`).not.toContain(card.name);
    await key(page, 'Escape');
    await expect(page.getByRole('button', { name: '开始游戏' })).toBeVisible();
    // The synthetic Escape must not live into the first play step and pause the run.
    await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' })); window.game!.step(1, false); });
    expect(await page.evaluate(() => localStorage.getItem('cut-survivors.codex.v1'))).toBeNull();

    // A real run: choose a stance, take one offer, then step through the door.
    await page.getByRole('button', { name: '开始游戏' }).click();
    await expect(page.getByText('选一种姿态开始这一局')).toBeVisible();
    await finishAnimations(page);
    await page.locator('.screen .hit').first().click();
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
    await forceLevelUp(page);
    // Under load the offer can render a frame late; reading it early leaves no card to take.
    await expect(page.locator('.screen button.card').first()).toBeVisible();
    const offered = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.screen button.card')].map(node => node.getAttribute('aria-label')!));
    // Only a real card can unlock in the codex.
    const takenName = offered.find(name => name !== start.name && book.some((card: any) => card.name === name)) ?? start.name;
    const taken = book.find((card: any) => card.name === takenName)!;
    await page.locator('.screen button.card').nth(offered.indexOf(takenName)).click();
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
    await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      r.player.safeFor = 1_000_000;
      r.boss.portal = { x: r.player.x, y: r.player.y };
      g.step(1, true);
    });
    await expect(page.getByText('传送门已开启')).toBeVisible();
    await page.getByRole('button', { name: '立即挑战' }).click();
    await expect.poll(() => page.evaluate(() => (window.game!.state as any).phase)).toBe('boss');
    const bossId = await page.evaluate(() => (window.game!.state as any).boss.defs[(window.game!.state as any).layerIndex].id);

    // Reload: the collection survives; the title and its codex show only real unlocks.
    await page.reload();
    await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
    await expect(page.getByRole('button', { name: '开始游戏' })).toBeVisible();
    await finishAnimations(page);
    await shot(page, 'c-m3-title.png');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('cut-survivors.codex.v1')!) as { seenCards: string[]; seenBosses: string[] });
    expect(new Set(stored.seenCards)).toEqual(new Set([start.id, taken.id]));
    expect(stored.seenBosses).toEqual([bossId]);
    const defs = await page.evaluate(() => (window.game!.state as any).boss.defs.map((def: any) => ({ id: def.id, name: def.name })));
    const hunter = defs.find((def: any) => def.id === bossId)!;
    const lockedBoss = defs.find((def: any) => def.id !== bossId)!;

    await page.getByRole('button', { name: '图鉴' }).click();
    await expect(page.getByText('指一张卡看看')).toBeVisible();
    await finishAnimations(page);

    // The taken card's school shows its name; a locked card's school shows no name at all.
    await page.getByRole('button', { name: TABS[taken.school]!, exact: true }).click();
    await page.getByRole('button', { name: taken.name, exact: true }).hover();
    await finishAnimations(page);
    await expect(page.getByText(taken.name, { exact: true }).first()).toBeVisible();
    await shot(page, 'c-m3-codex-cards.png');
    const detail = await page.evaluate(() => {
      const box = (node: Element) => {
        const b = node.getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      };
      const paper = [...document.querySelectorAll<HTMLElement>('.screen .pp')].find(node => node.style.left === '1090px');
      const face = paper?.querySelector<HTMLElement>('.pp-face');
      return {
        face: face ? box(face) : null,
        rows: face ? [...face.querySelectorAll<HTMLElement>('.t')].map(node => ({ ...box(node), text: node.textContent ?? '' })) : [],
        tiles: [...document.querySelectorAll<HTMLElement>('.codex-grid .codex-tile')].map(box),
      };
    });
    expect(detail.face, 'the detail column is open').not.toBeNull();
    expect(detail.face!.left).toBeGreaterThanOrEqual(0);
    expect(detail.face!.right).toBeLessThanOrEqual(1600);
    expect(detail.face!.top).toBeGreaterThanOrEqual(0);
    expect(detail.face!.bottom).toBeLessThanOrEqual(900);
    for (const tile of detail.tiles) {
      expect(tile.left).toBeGreaterThanOrEqual(0);
      expect(tile.right).toBeLessThanOrEqual(1600);
      expect(tile.top).toBeGreaterThanOrEqual(0);
      expect(tile.bottom).toBeLessThanOrEqual(900);
    }
    expect(detail.rows.length, 'level rows are in the detail column').toBeGreaterThanOrEqual(3);
    for (const row of detail.rows) {
      expect(row.left).toBeGreaterThanOrEqual(detail.face!.left - 0.5);
      expect(row.right).toBeLessThanOrEqual(detail.face!.right + 0.5);
      expect(row.top).toBeGreaterThanOrEqual(detail.face!.top - 0.5);
      expect(row.bottom).toBeLessThanOrEqual(detail.face!.bottom + 0.5);
    }
    const lockedCard = book.find((card: any) => !stored.seenCards.includes(card.id))!;
    await page.getByRole('button', { name: TABS[lockedCard.school]!, exact: true }).click();
    const lockedTab = await page.evaluate(() => ({
      grid: document.querySelector('.codex-grid')!.innerHTML,
      body: document.body.innerText,
      only: [...document.querySelectorAll<HTMLElement>('.codex-grid .codex-tile')].map(node => node.getAttribute('aria-label')),
    }));
    expect(lockedTab.grid).toContain('？');
    expect(lockedTab.grid, 'a locked card name is never in the DOM').not.toContain(lockedCard.name);
    expect(lockedTab.body).not.toContain(lockedCard.name);
    expect(lockedTab.only).not.toContain(lockedCard.name);

    // The functional school really flips to page two, and its pager contrast flips too.
    await page.getByRole('button', { name: '通用', exact: true }).click();
    await expect(page.getByText('第 1 / 2 页')).toBeVisible();
    expect(await page.locator('.codex-grid .codex-tile').count()).toBe(12);
    const pageOneColors = await page.evaluate(() => {
      const bg = (selector: string) => {
        const pp = document.querySelector<HTMLElement>(`${selector} .pp-face`);
        return pp ? getComputedStyle(pp).backgroundColor : '';
      };
      return { prev: bg('.codex-prev'), next: bg('.codex-next') };
    });
    expect(pageOneColors.prev).not.toBe(pageOneColors.next);
    await page.getByRole('button', { name: '下一页' }).click();
    await expect(page.getByText('第 2 / 2 页')).toBeVisible();
    expect(await page.locator('.codex-grid .codex-tile').count()).toBe(4);
    const pageTwoColors = await page.evaluate(() => {
      const bg = (selector: string) => {
        const pp = document.querySelector<HTMLElement>(`${selector} .pp-face`);
        return pp ? getComputedStyle(pp).backgroundColor : '';
      };
      return { prev: bg('.codex-prev'), next: bg('.codex-next') };
    });
    expect(pageTwoColors.prev).not.toBe(pageTwoColors.next);
    await shot(page, 'c-m3-codex-page2.png');

    // The eighth tab shows the real BOSS, its moves and the data-driven critical share.
    await page.getByRole('button', { name: 'BOSS 机制', exact: true }).click();
    await page.getByRole('button', { name: hunter.name, exact: true }).hover();
    await expect(page.getByText('临界变化')).toBeVisible();
    await expect(page.getByText('十字锋线预警后落下，站在线外即可。')).toBeVisible();
    await expect(page.getByText('50%：临界后十字成双，剑环缺口逐次转动，追加合围圈。')).toBeVisible();
    const bossGrid = await page.locator('.codex-grid').innerText();
    expect(bossGrid).toContain(hunter.name);
    expect(bossGrid).not.toContain(lockedBoss.name);
    expect(await page.getByText('？', { exact: true }).count()).toBeGreaterThan(0);
    await finishAnimations(page);
    await shot(page, 'c-m3-codex-boss.png');
    await key(page, 'Escape');
    await expect(page.getByRole('button', { name: '开始游戏' })).toBeVisible();

    // The pause entry returns to the pause sheet; resetting guides never touches the collection.
    await page.getByRole('button', { name: '开始游戏' }).click();
    await expect(page.getByText('选一种姿态开始这一局')).toBeVisible();
    await finishAnimations(page);
    await page.locator('.screen .hit').first().click();
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
    await page.evaluate(() => { window.game!.press('KeyP'); window.game!.step(1, true); });
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
    await page.getByRole('button', { name: '图鉴' }).click();
    await expect(page.getByText('指一张卡看看')).toBeVisible();
    await key(page, 'Escape');
    await expect(page.getByText('先歇一下')).toBeVisible();
    await page.getByRole('button', { name: '设置' }).click();
    await expect(page.getByRole('button', { name: '重置指引' })).toBeVisible();
    await page.getByRole('button', { name: '重置指引' }).click();
    await key(page, 'Escape');
    await expect(page.getByText('先歇一下')).toBeVisible();
    await page.getByRole('button', { name: '图鉴' }).click();
    const afterReset = await page.evaluate(() => JSON.parse(localStorage.getItem('cut-survivors.codex.v1')!));
    expect(afterReset).toEqual(stored);
    await expect(page.getByRole('button', { name: hunter.name, exact: true })).toHaveCount(0);
    await key(page, 'Escape');
    await expect(page.getByText('先歇一下')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Covers C-AE7. the first-run guides stay low-interruption: a moving strip, inline hints and a reset that brings them back', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    await page.addInitScript(() => { localStorage.clear(); });
    await open(page, 'manual=1&seed=7&scene=play', errors);

    // The move strip appears while the battle runs and never eats the pointer.
    await expect(page.getByText('用 WASD 或方向键走位，按住左键可朝光标移动。')).toBeVisible();
    expect(await page.evaluate(() => window.game!.scene)).toBe('play');
    expect(await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('.guide-strip');
      return root ? getComputedStyle(root).pointerEvents : '';
    })).toBe('none');
    const moved = await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      const x0 = r.player.x;
      g.hold('KeyD', true);
      for (let i = 0; i < 40; i++) {
        r.enemies.enemies.length = 0;
        r.pickups.length = 0;
        r.player.safeFor = 1_000_000;
        g.step(1, false);
      }
      g.hold('KeyD', false);
      g.step(1, true);
      return { x0, x1: r.player.x, scene: g.scene };
    });
    expect(moved.scene).toBe('play');
    expect(moved.x1 - moved.x0, 'the hero really kept moving under the strip').toBeGreaterThan(20);
    await expect(page.getByText('用 WASD 或方向键走位，按住左键可朝光标移动。')).toBeVisible();
    await shot(page, 'c-m3-guide-strip.png');

    // Once read, it goes away and is remembered.
    await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      for (let i = 0; i < 360; i++) {
        r.enemies.enemies.length = 0;
        r.pickups.length = 0;
        r.player.safeFor = 1_000_000;
        g.step(1, false);
      }
      g.step(1, true);
    });
    await expect(page.locator('.guide-strip .pp')).toBeHidden();
    expect(await page.evaluate(() => window.game!.prefs.seenGuides)).toContain('move');

    // The first level-up carries the two inline notes in its own sheet, no extra veil,
    // and neither the cards nor the bottom buttons are covered.
    await page.evaluate(() => { (window.game!.state as any).gold = 999; });
    await forceLevelUp(page);
    const hint = await page.evaluate(() => {
      const box = (node: Element) => {
        const b = node.getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      };
      const note = document.querySelector<HTMLElement>('.screen .choice-hint');
      return {
        text: note?.innerText ?? '',
        box: note ? box(note) : null,
        cards: [...document.querySelectorAll<HTMLElement>('.screen button.card')].map(box),
        buttons: [...document.querySelectorAll<HTMLElement>('.screen button')]
          .filter(node => ['拿起剪刀', '刷新'].some(text => (node.textContent ?? '').includes(text)))
          .map(box),
        veils: document.querySelectorAll('.screen .veil').length,
      };
    });
    expect(hint.text).toContain('挑一张带走，同名卡再拿会升级。');
    expect(hint.text).toContain('可以先剪一张换奖励，再从剩下的里挑');
    expect(hint.veils, 'the inline note adds no blocking veil').toBe(0);
    expect(hint.box).not.toBeNull();
    expect(Math.min(...hint.cards.map(card => card.top)), 'the note never covers a card').toBeGreaterThanOrEqual(hint.box!.bottom);
    expect(Math.min(...hint.buttons.map(button => button.top)), 'the note never covers the buttons').toBeGreaterThanOrEqual(hint.box!.bottom);
    await finishAnimations(page);
    await shot(page, 'c-m3-guide-inline.png');
    // A reroll keeps the same level-up note until this level is actually answered.
    await page.locator('.screen button').filter({ hasText: '刷新' }).first().click();
    await expect(page.locator('.screen .choice-hint')).toBeVisible();
    await expect(page.locator('.screen .choice-hint')).toContainText('挑一张带走');
    await finishAnimations(page);
    await page.locator('.screen button.card').first().click();
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');

    // A second level-up stays clean: each note was marked read when it first showed.
    await forceLevelUp(page);
    expect(await page.locator('.screen .choice-hint').count()).toBe(0);
    await page.locator('.screen button.card').first().click();
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');

    // The merchant and the portal announce themselves on the same strip.
    await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      r.clock.elapsed = 64;
      for (let i = 0; i < 120; i++) {
        r.enemies.enemies.length = 0;
        r.pickups.length = 0;
        r.player.safeFor = 1_000_000;
        g.step(1, false);
      }
      g.step(1, true);
    });
    await expect(page.getByText('商人来了，跟着箭头去看看。')).toBeVisible();
    expect(await page.evaluate(() => window.game!.scene)).toBe('play');
    await page.evaluate(() => {
      const g = window.game!, r = g.state as any;
      for (let i = 0; i < 360; i++) {
        r.enemies.enemies.length = 0;
        r.pickups.length = 0;
        r.player.safeFor = 1_000_000;
        g.step(1, false);
      }
      r.boss.portal = { x: r.player.x + 300, y: r.player.y };
      g.step(1, true);
    });
    await expect(page.getByText('门里是这层的守关者，准备好再进。')).toBeVisible();
    expect(await page.evaluate(() => window.game!.scene)).toBe('play');

    // Resetting the guides makes the same line return on the next real run.
    await page.evaluate(() => { window.game!.press('KeyP'); window.game!.step(1, true); });
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('pause');
    await page.getByRole('button', { name: '设置' }).click();
    await expect(page.getByRole('button', { name: '重置指引' })).toBeVisible();
    await page.getByRole('button', { name: '重置指引' }).click();
    await key(page, 'Escape');
    await expect(page.getByText('先歇一下')).toBeVisible();
    await page.getByRole('button', { name: '结束这一局' }).click();
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('settlement');
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: '再来一局' }).click();
    await expect(page.getByText('选一种姿态开始这一局')).toBeVisible();
    await finishAnimations(page);
    await page.locator('.screen .hit').first().click();
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
    await expect(page.getByText('用 WASD 或方向键走位，按住左键可朝光标移动。')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
