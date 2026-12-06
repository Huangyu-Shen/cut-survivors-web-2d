import { describe, expect, it } from 'vitest';
import { BULLETS, CHARACTERS, ENEMIES, LAYERS, LOOT, XP_CURVE, allCards } from '../../../src/content';
import { createRun, type Run } from '../../../src/game';
import { stepEnemiesMoveOnly } from '../../../src/game/enemies/runtime';
import { buildCardStates, cardBonuses, stepRunCards, type CardWorld } from '../../../src/game/cards';
import { fillField, launch, stepBullets } from '../../../src/game/combat/bullets';

const CARDS = allCards();
const def = ENEMIES[0]!;

function arena(held: string[], enemies: [number, number][] = []): Run {
  const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES, bullets: BULLETS, loot: LOOT });
  run.cardStates = buildCardStates(held, CARDS);
  for (const [x, y] of enemies) run.enemies.enemies.push({ kind: def.id, ai: def.ai, x, y, hp: 1000, radius: 12, speed: 100, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
  return run;
}

function world(run: Run): CardWorld {
  return {
    hero: { x: 0, y: 0, faceX: 1, faceY: 0 },
    nearest: (from, range) => {
      let best: { x: number; y: number } | null = null, bestD = range * range;
      for (const e of run.enemies.enemies) { const d = (e.x - from.x) ** 2 + (e.y - from.y) ** 2; if (d < bestD) { bestD = d; best = e; } }
      return best;
    },
    shoot: () => {}, hasTakenDamage: () => false, markHit: () => {},
  };
}

/** Steps the cards for `seconds` and returns the shots they fired in total. */
function play(run: Run, seconds: number) {
  const out: Run['pendingShots'] = [];
  for (let i = 0; i < seconds * 60; i++) { stepRunCards(run, run.cardStates, world(run), 1 / 60, run.pendingShots); out.push(...run.pendingShots); }
  return out;
}

describe('passive cards change the other cards', () => {
  it('sums the damage, cooldown, count, radius, speed and crit of the held passives', () => {
    const run = arena(['p_might', 'p_haste', 'p_amount', 'p_area', 'p_projspeed', 'p_crit']);
    const b = cardBonuses(run.cardStates);
    expect(b.damage).toBeCloseTo(0.06); expect(b.cooldown).toBeCloseTo(0.08); expect(b.count).toBe(1);
    expect(b.radius).toBeCloseTo(0.1); expect(b.projSpeed).toBeCloseTo(0.1); expect(b.critChance).toBeCloseTo(0.05);
  });

  it('raises the damage and the speed of a blade, and adds to the count', () => {
    const plain = play(arena(['w_homing'], [[200, 0]]), 0.1).filter(s => s.speed > 0);
    const boosted = play(arena(['w_homing', 'p_might', 'p_projspeed', 'p_amount'], [[200, 0]]), 0.1).filter(s => s.speed > 0);
    expect(boosted.length).toBe(plain.length + 1);
    expect(boosted[0]!.damage).toBeCloseTo(plain[0]!.damage * 1.06);
    expect(boosted[0]!.speed).toBeCloseTo(plain[0]!.speed * 1.1);
  });

  it('fires more often with a shorter cooldown', () => {
    const plain = play(arena(['w_homing'], [[200, 0]]), 10).length;
    const fast = play(arena(['w_homing', 'p_haste'], [[200, 0]]), 10).length;
    expect(fast).toBeGreaterThan(plain);
  });

  it('crits sometimes and never when the chance is zero', () => {
    const run = arena(['w_volley', 'p_crit'], [[200, 0]]);
    const damages = play(run, 60).map(s => s.damage);
    expect(Math.max(...damages)).toBeGreaterThan(Math.min(...damages));
    const none = play(arena(['w_volley'], [[200, 0]]), 60).map(s => s.damage);
    expect(Math.max(...none)).toBe(Math.min(...none));
  });
});

describe('orbit cards', () => {
  it('lands one hit per blade on the ring around the hero', () => {
    const shots = play(arena(['w_tornado']), 0.1);
    expect(shots).toHaveLength(3);
    for (const s of shots) expect(Math.hypot(s.x, s.y)).toBeCloseTo(110);
  });

  it('closes in, then bursts out for more damage', () => {
    const shots = play(arena(['w_orbitburst']), 3);
    const inner = Math.min(...shots.map(s => Math.hypot(s.x, s.y))), outer = Math.max(...shots.map(s => Math.hypot(s.x, s.y)));
    expect(inner).toBeLessThan(outer * 0.5);
    const base = Math.min(...shots.map(s => s.damage));
    expect(Math.max(...shots.map(s => s.damage))).toBeCloseTo(base * 2);
  });
});

describe('area card extras', () => {
  const hit = (run: Run, shotIndex = 0, seconds = 0.1) => {
    const shots = play(run, seconds);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [shots[shotIndex]!]);
    return shots[shotIndex]!;
  };

  it('strikes the nearest enemy where it stands, not the hero', () => {
    const run = arena(['w_strike'], [[300, 0], [400, 0]]);
    const s = hit(run);
    expect([s.x, s.y]).toEqual([300, 0]);
    expect(run.enemies.enemies[0]!.hp).toBeLessThan(1000);
    expect(run.enemies.enemies[1]!.hp).toBe(1000);
  });

  it('does not strike when nothing is in range', () => {
    expect(play(arena(['w_strike'], [[3000, 0]]), 1)).toHaveLength(0);
  });

  it('slows the enemies it hits, and they recover', () => {
    const run = arena(['w_blizzard'], [[100, 0]]);
    hit(run);
    const e = run.enemies.enemies[0]!;
    stepEnemiesMoveOnly(run.enemies, 0, 0, 1);
    expect(100 - e.x).toBeCloseTo(100 * 0.65 - 0, 0); // moved only 65% of its speed
    stepEnemiesMoveOnly(run.enemies, 0, 0, 5);
    const x = e.x; stepEnemiesMoveOnly(run.enemies, 0, 0, 0.1);
    expect(Math.abs(x - e.x)).toBeLessThanOrEqual(10.01);
  });

  it('pulls enemies in but never past the hero', () => {
    const run = arena(['w_singularity'], [[200, 0], [50, 0]]);
    hit(run);
    expect(run.enemies.enemies[0]!.x).toBeCloseTo(80);
    expect(run.enemies.enemies[1]!.x).toBeGreaterThanOrEqual(0);
  });

  it('gives the hero shield up to a cap and knocks the crowd back', () => {
    const run = arena(['w_pillar'], [[60, 0]]);
    for (let i = 0; i < 5; i++) { run.cardStates[0]!.wait = 0; hit(run); }
    expect(run.player.shield).toBe(40);
    expect(run.enemies.enemies[0]!.x).toBeGreaterThan(60);
  });
});

describe('blades still fly after the passives', () => {
  it('stays a blade: nothing in the air at the start, hits later', () => {
    const run = arena(['w_homing', 'p_projspeed'], [[300, 0]]);
    const shots = play(run, 1).filter(s => s.speed > 0);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, shots.slice(0, 1));
    for (let i = 0; i < 120; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
    expect(run.enemies.enemies[0]!.hp).toBeLessThan(1000);
  });
});
