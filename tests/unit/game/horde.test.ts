import { describe, expect, it } from 'vitest';
import { readHordeTuning, type HordeTuning } from '../../../src/content';
import { STEP, makeRng } from '../../../src/core';
import { HIT_ELITE, HIT_KILL, HIT_NUMBER, createHorde, stepHorde, type Horde, type HordeCounts, type Move } from '../../../src/game';

const COUNTS: HordeCounts = { normals: 2000, elites: 3, shots: 100, foeShots: 150, xp: 400, warnings: 3 };
const STILL: Move = { dx: 0, dy: 0 };

function horde(counts: Partial<HordeCounts> = {}, tuning: HordeTuning = readHordeTuning(), seed = 5): Horde {
  return createHorde(tuning, { ...COUNTS, ...counts }, makeRng(seed));
}

/** How many normal enemies and how many elites are alive. */
function alive(h: Horde): [number, number] {
  let normals = 0, elites = 0;
  for (let i = 0; i < h.enemies.pool.end; i++) {
    if (!h.enemies.pool.alive[i]) continue;
    if (h.isElite(i)) elites++; else normals++;
  }
  return [normals, elites];
}

/** Everything a replay has to repeat. */
function snapshot(h: Horde): unknown {
  return {
    t: h.t, hero: { ...h.hero }, kills: h.kills, xp: [h.xpDropped, h.xpCollected],
    enemies: [...h.enemies.x, ...h.enemies.y, ...h.enemies.hp, ...h.enemies.pool.alive],
    shots: [...h.shots.x, ...h.foeShots.x], ground: [...h.xp.x, ...h.xp.value],
  };
}

function run(h: Horde, steps: number, move: (i: number) => Move = () => STILL, after: () => void = () => {}): void {
  for (let i = 0; i < steps; i++) { stepHorde(h, move(i), STEP); after(); h.events.clear(); }
}

describe('stepHorde', () => {
  it('keeps 2000 normal enemies and 3 elites alive after every step while enemies die', () => {
    const h = horde();
    const seen = new Set<string>();
    run(h, 600, () => STILL, () => seen.add(String(alive(h))));
    expect([...seen]).toEqual(['2000,3']);
    expect(h.kills).toBeGreaterThan(300);
  });

  it('repeats exactly with the same seed and the same input', () => {
    const move = (i: number): Move => ({ dx: i % 200 < 100 ? 1 : -1, dy: 0 });
    const a = horde(), b = horde();
    run(a, 600, move); run(b, 600, move);
    expect(snapshot(a)).toEqual(snapshot(b));
  });

  it('never loses the hero, who still moves in the middle of the crowd', () => {
    const h = horde();
    run(h, 600);
    const x = h.hero.x;
    run(h, 30, () => ({ dx: 1, dy: 0 }));
    expect(h.hero.x).toBeGreaterThan(x);
  });

  it('merges experience at the limit without losing any of it', () => {
    const h = horde({ xp: 10 });
    run(h, 600);
    let ground = 0;
    for (let i = 0; i < h.xp.pool.end; i++) if (h.xp.pool.alive[i]) ground += h.xp.value[i]!;
    expect(h.xp.pool.count).toBeLessThanOrEqual(10);
    expect(h.xpDropped).toBeGreaterThan(10);
    expect(ground + h.xpCollected).toBe(h.xpDropped);
  });

  it('holds bullets and warning zones near the numbers asked for, never above them', () => {
    const h = horde();
    run(h, 600);
    for (const [pool, wanted] of [[h.shots.pool, COUNTS.shots], [h.foeShots.pool, COUNTS.foeShots]] as const) {
      expect(pool.count).toBeGreaterThan(wanted * 0.8);
      expect(pool.count).toBeLessThanOrEqual(wanted);
    }
    expect(h.warnings.x).toHaveLength(COUNTS.warnings);
  });

  it('reports a damage number only for a critical hit or a hit on an elite', () => {
    const base = readHordeTuning();
    const never = { ...base, crit: { ...base.crit, chance: 0 } };
    const numbers = (h: Horde): number => {
      let n = 0;
      run(h, 600, () => STILL, () => { for (let i = 0; i < h.events.length; i++) if (h.events.kind[i] === HIT_NUMBER || h.events.kind[i] === HIT_ELITE) n++; });
      return n;
    };
    const plain = horde({ elites: 0 }, never);
    expect(numbers(plain)).toBe(0);
    expect(plain.kills).toBeGreaterThan(0);
    expect(numbers(horde({}, never))).toBeGreaterThan(0);
    expect(numbers(horde({ elites: 0 }, { ...base, crit: { ...base.crit, chance: 1 } }))).toBeGreaterThan(0);
  });

  it('reports the hit that kills an elite as a hit on an elite', () => {
    const base = readHordeTuning();
    const h = horde({ normals: 0, elites: 1, shots: 0, foeShots: 0, warnings: 0 }, { ...base, area: { interval: STEP, radius: 2000, reach: 0, damage: 10000 } });
    stepHorde(h, STILL, STEP);
    const kinds = Array.from(h.events.kind.subarray(0, h.events.length));
    expect(kinds).toEqual([HIT_ELITE, HIT_KILL]);
  });

  it('pushes two enemies on the same spot apart', () => {
    const base = readHordeTuning();
    const h = horde({ normals: 2, elites: 0, shots: 0, foeShots: 0, warnings: 0 }, { ...base, area: { ...base.area, damage: 0 } });
    for (const i of [0, 1]) { h.enemies.x[i] = 100; h.enemies.y[i] = 100; h.enemies.speed[i] = 30; }
    run(h, 30);
    expect(Math.hypot(h.enemies.x[0]! - h.enemies.x[1]!, h.enemies.y[0]! - h.enemies.y[1]!)).toBeGreaterThan(base.enemy.spacing * 0.8);
  });

  it('pushes two elites on the same spot apart', () => {
    const base = readHordeTuning();
    const h = horde({ normals: 0, elites: 2, shots: 0, foeShots: 0, warnings: 0 }, { ...base, area: { ...base.area, damage: 0 } });
    for (const i of [0, 1]) { h.enemies.x[i] = 100; h.enemies.y[i] = 100; }
    run(h, 30);
    expect(Math.hypot(h.enemies.x[0]! - h.enemies.x[1]!, h.enemies.y[0]! - h.enemies.y[1]!)).toBeGreaterThan(base.elite.radius * 1.5);
  });
});
