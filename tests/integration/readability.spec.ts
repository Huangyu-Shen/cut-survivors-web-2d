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
    await expect(page.getByText('金币 +25')).toBeVisible();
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
    await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
    const cut = await page.evaluate(() => {
      const r = window.game!.state as any;
      return {
        gold: r.gold, sealed: r.cards.sealed.length, cards: r.cardStates.length,
        critChance: r.bonuses.critChance, cooldown: r.bonuses.cooldown, radius: r.bonuses.radius,
        durationBonus: r.bonuses.durationBonus, damage: r.bonuses.damage, armor: r.player.armor,
      };
    });
    expect(cut.gold - preview.gold, 'the cut pays the 25 gold it promised').toBe(25);
    expect(cut.sealed).toBe(preview.sealed + 1);
    expect(cut.cards, 'an unowned card is never gained by cutting it').toBe(0);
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
});
