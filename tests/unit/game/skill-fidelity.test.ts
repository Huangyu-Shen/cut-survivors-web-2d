// Area F U16–U18 end-to-end regressions: the boomerang really turns around and
// cuts twice, the fireball's burst and burn reach enemies the ball never touched,
// and the verdict's third mark really bursts. Every assertion is real HP after a
// full stepRun, never a request/queue length.
import { describe, expect, it } from 'vitest';
import { BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, XP_CURVE, ZONE_TUNING, allCards } from '../../../src/content';
import { EVT_MARK_BURST, createRun, refreshRunStats, stepRun, type Run } from '../../../src/game';
import { buildCardStates } from '../../../src/game/cards';

const CARDS = allCards();
const def = ENEMIES[0]!;

/** A floor with no spawner and no waves, so only the manual enemies exist. */
const QUIET_LAYERS = [{ ...LAYERS[0]!, spawnRate: [[0, 0]] as [number, number][], elites: [], hordeWaves: [] }];

interface Fixture { run: Run; target: ReturnType<typeof place> }

function place(run: Run, x: number, y: number): { x: number; y: number; hp: number; speed: number; radius: number } {
  const enemy = { kind: def.id, ai: def.ai, x, y, hp: 1000, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 };
  run.enemies.enemies.push(enemy as never);
  return enemy;
}

function arena(held: string[], spots: [number, number][]): Fixture {
  const run = createRun({
    character: CHARACTERS[0]!, layers: QUIET_LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING, combat: COMBAT_TUNING,
  });
  run.cardStates = buildCardStates(held, CARDS);
  refreshRunStats(run);
  const target = place(run, spots[0]![0], spots[0]![1]);
  for (const [x, y] of spots.slice(1)) place(run, x, y);
  return { run, target };
}

/** Advances the full simulation for `seconds` at the game's fixed step. */
function runFor(run: Run, seconds: number, each?: (step: number) => void): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    stepRun(run, {}, 1 / 60);
    each?.(i);
  }
}

interface LastFlight { gone: boolean; homeward: boolean; x: number; y: number; homeTime: number }

/** Flies the single blade until it leaves the air, reporting its last live frame. */
function flyHome(run: Run): LastFlight {
  let last = { x: 0, y: 0, homeward: false, homeTime: 0 };
  for (let i = 0; i < 600; i++) {
    const blade = run.bullets[0];
    if (!blade) return { gone: true, ...last };
    last = { x: blade.x, y: blade.y, homeward: blade.homeward === true, homeTime: blade.homeTime ?? 0 };
    stepRun(run, {}, 1 / 60);
  }
  return { gone: false, ...last };
}

describe('boomerang (U16)', () => {
  it('flies out, turns for home and cuts the same enemy on both passes', () => {
    const { run, target } = arena(['w_boomerang'], [[220, 0]]);
    // Let the single throw leave the hand, then stop further throws.
    runFor(run, 0.1);
    run.cardStates = [];
    let far = 0, homeward = false;
    runFor(run, 3.2, () => {
      const blade = run.bullets[0];
      if (!blade) return;
      far = Math.max(far, blade.x);
      if (blade.homeward === true) homeward = true;
    });
    // 44 outbound + 44 × 0.30 homeward, both rounded by the damage pipeline.
    expect(target.hp).toBe(943);
    expect(far).toBeGreaterThan(400);
    expect(homeward).toBe(true);
    expect(run.bullets).toHaveLength(0);
  });

  it('comes home even when the hero has walked away, then times out', () => {
    const { run } = arena(['w_boomerang'], [[600, 0]]);
    runFor(run, 0.1);
    run.cardStates = [];
    // Walk the hero far to the side while the blade is out.
    for (let i = 0; i < 180; i++) {
      stepRun(run, { x: 1, y: 0 }, 1 / 60);
    }
    expect(run.bullets).toHaveLength(0);
  });

  it('cuts only a return-path enemy and credits every pass to the boomerang slot', () => {
    const { run, target } = arena(['w_boomerang'], [[400, 0]]);
    const source = run.cardStates[0]!.source;
    runFor(run, 0.1);
    run.cardStates = [];
    // Step off the outbound line so the way home crosses fresh ground.
    for (let i = 0; i < 36; i++) stepRun(run, { x: 0, y: 1 }, 1 / 60);
    // Let the blade turn, then park the second enemy 45% down the return line.
    let turn: { x: number; y: number } | null = null;
    for (let i = 0; i < 240 && turn === null; i++) {
      stepRun(run, {}, 1 / 60);
      const blade = run.bullets[0];
      if (blade?.homeward) turn = { x: blade.x, y: blade.y };
    }
    expect(turn).not.toBeNull();
    const hero = run.player;
    const second = place(run, turn!.x + (hero.x - turn!.x) * 0.45, turn!.y + (hero.y - turn!.y) * 0.45);
    runFor(run, 2.5);
    // The outbound pass flies along y = 0, far above this enemy: only the homeward
    // pass can cut it, for 44 × 0.30 = 13.2 → 13.
    expect(second.hp).toBe(987);
    expect(target.hp).toBe(943);
    expect(run.damageRecord.hits[source]).toBe(3);
    expect(run.damageRecord.effective[source]).toBe(70);
    expect(run.bullets).toHaveLength(0);
  });

  it('ends in the hero hand on a normal recovery and only times out out of reach', () => {
    const normal = arena(['w_boomerang'], [[400, 0]]);
    runFor(normal.run, 0.1);
    normal.run.cardStates = [];
    const caught = flyHome(normal.run);
    expect(caught.gone).toBe(true);
    expect(caught.homeward).toBe(true);
    // A recovered blade disappears within returnRadius of the hand, before the cap.
    expect(Math.hypot(caught.x - normal.run.player.x, caught.y - normal.run.player.y)).toBeLessThan(60);
    expect(caught.homeTime).toBeLessThan(BULLETS.returnMaxSeconds);

    const timed = arena(['w_boomerang'], [[400, 0]]);
    runFor(timed.run, 0.1);
    timed.run.cardStates = [];
    for (let i = 0; i < 240 && timed.run.bullets[0]?.homeward !== true; i++) stepRun(timed.run, {}, 1 / 60);
    expect(timed.run.bullets[0]?.homeward).toBe(true);
    // Strand the hero beyond the blade's 3s reach: only the timeout can end it.
    timed.run.player.x = 0;
    timed.run.player.y = 3000;
    const lost = flyHome(timed.run);
    expect(lost.gone).toBe(true);
    expect(lost.homeward).toBe(true);
    expect(lost.homeTime).toBeGreaterThan(BULLETS.returnMaxSeconds - 0.05);
    expect(Math.hypot(lost.x - timed.run.player.x, lost.y - timed.run.player.y)).toBeGreaterThan(BULLETS.returnRadius);
  });
});

describe('fireball (U17)', () => {
  it('bursts where the ball ends and burns the neighbours it never touched', () => {
    const { run } = arena(['w_fireball'], [[200, 0], [320, 0], [320, 60]]);
    const [first, second, bystander] = run.enemies.enemies;
    runFor(run, 0.1);
    run.cardStates = [];
    // Fly until the ball is spent (two pierces + range); find that exact step.
    let spent = -1;
    runFor(run, 3, step => { if (spent < 0 && run.bullets.length === 0) spent = step; });
    expect(spent).toBeGreaterThan(0);
    // Direct hits were 38 each and the burst added 16; three burn ticks of 10 then
    // ran on the two enemies standing in the burst circle.
    expect(first!.hp).toBe(962);
    expect(second!.hp).toBe(916);
    expect(bystander!.hp).toBe(954);
    // The burn stayed inside the burst circle: the first enemy (120 away) took no ticks.
    expect(first!.hp).toBe(962);
  });

  it('leaves a burn zone that keeps ticking after the ball is gone', () => {
    const { run } = arena(['w_fireball'], [[200, 0], [320, 0]]);
    runFor(run, 0.1);
    run.cardStates = [];
    // Step until the burst has landed (the ball is gone) and the zone has spawned.
    let guard = 0;
    while (run.bullets.length > 0 && guard++ < 240) stepRun(run, {}, 1 / 60);
    stepRun(run, {}, 1 / 60);
    expect(run.zones.length).toBe(1);
    // The enemy standing at the burst point keeps taking burn ticks.
    const victim = run.enemies.enemies[1]!;
    const before = victim.hp;
    runFor(run, 1.5);
    expect(victim.hp).toBeLessThanOrEqual(before - 16);
  });

  it('settles many same-frame bursts without overflowing the zone list', () => {
    const { run } = arena(['w_fireball'], [[5000, 5000]]);
    run.cardStates = [];
    const cap = run.zoneTuning!.maxTotal;
    for (let i = 0; i < cap + 12; i++) {
      run.bullets.push({
        x: i * 4, y: 0, dx: 1, dy: 0, speed: 100, left: 0.001, damage: 1, pierce: 1,
        homing: false, source: 1, cardId: 'w_fireball', hit: new Set(),
        burst: { radius: 80, damage: 0, burn: { damage: 1, duration: 2, tick: 0.5 } },
      } as never);
    }
    stepRun(run, {}, 1 / 60);
    stepRun(run, {}, 1 / 60);
    expect(run.zones.length).toBe(cap);
    expect(run.zones.every(z => z.source === 1)).toBe(true);
  });
});

describe('verdict marks (U18)', () => {
  it('bursts its third mark for real damage and says so on the event ring', () => {
    const { run, target } = arena(['w_verdict'], [[60, 0]]);
    const bursts: number[] = [];
    runFor(run, 3.8, () => {
      for (let i = 0; i < run.events.length; i++) {
        if (run.events.kind[i] === EVT_MARK_BURST) bursts.push(run.events.value[i]!);
      }
      run.events.clear();
    });
    // Three swings of 58 plus the full-mark burst of 24; the burst reports its own damage.
    expect(target.hp).toBe(1000 - 58 * 3 - 24);
    expect(bursts).toEqual([24]);
  });
});
