// Enemies walk at the hero, push each other apart, and are replaced as they die.
import { ELITE, type Horde } from '../world/horde';

/** The most neighbours one enemy is pushed by in a step, which bounds a dense knot's cost. */
const NEIGHBOURS = 24;
const nearby = new Int32Array(NEIGHBOURS);
/** How much of an overlap one enemy undoes in a step; its neighbour undoes the same. */
const PUSH = 0.35;
/** Tries at a spawn point far enough from the hero before the far side is taken. */
const TRIES = 8;

/** Moves every enemy one step. */
export function moveEnemies(horde: Horde, dt: number): void {
  const { enemies: e, hero, tuning, grid } = horde;
  const { width, height } = tuning.field;
  const end = e.pool.end;
  grid.clear();
  for (let i = 0; i < end; i++) {
    if (!e.pool.alive[i]) continue;
    const dx = hero.x - e.x[i]!, dy = hero.y - e.y[i]!, d = Math.hypot(dx, dy);
    if (d > 0) { const k = (e.speed[i]! * dt) / d; e.x[i]! += dx * k; e.y[i]! += dy * k; }
    if (e.flash[i]! > 0) e.flash[i]! -= dt;
    grid.insert(i, e.x[i]!, e.y[i]!);
  }
  const spacing = tuning.enemy.spacing;
  for (let i = 0; i < end; i++) {
    if (!e.pool.alive[i] || e.kind[i] === ELITE) continue;
    const n = grid.query(e.x[i]!, e.y[i]!, spacing, nearby);
    for (let k = 0; k < n; k++) {
      const j = nearby[k]!;
      if (j !== i && e.kind[j] !== ELITE) pushFrom(horde, i, e.x[j]!, e.y[j]!, spacing, PUSH);
    }
  }
  // Elites are heavy: normal enemies are moved out of their way; among the enemies only another elite moves them.
  const clear = tuning.elite.radius + tuning.enemy.radius;
  for (let i = 0; i < end; i++) {
    if (!e.pool.alive[i] || e.kind[i] !== ELITE) continue;
    const n = grid.query(e.x[i]!, e.y[i]!, clear, horde.near);
    for (let k = 0; k < n; k++) {
      const j = horde.near[k]!;
      if (e.kind[j] !== ELITE) pushFrom(horde, j, e.x[i]!, e.y[i]!, clear, 1);
    }
    // The few elites are compared directly: they reach further than the crowd's neighbours.
    for (let j = 0; j < end; j++) {
      if (j !== i && e.pool.alive[j] && e.kind[j] === ELITE) pushFrom(horde, i, e.x[j]!, e.y[j]!, tuning.elite.radius * 2, PUSH);
    }
  }
  for (let i = 0; i < end; i++) {
    if (!e.pool.alive[i]) continue;
    const radius = e.kind[i] === ELITE ? tuning.elite.radius : tuning.enemy.radius;
    pushFrom(horde, i, hero.x, hero.y, tuning.hero.radius + radius, 1);
    e.x[i] = Math.max(0, Math.min(width, e.x[i]!));
    e.y[i] = Math.max(0, Math.min(height, e.y[i]!));
  }
}

/** Moves enemy i away from (x, y) by share of what it is closer than apart. */
function pushFrom(horde: Horde, i: number, x: number, y: number, apart: number, share: number): void {
  const e = horde.enemies;
  let dx = e.x[i]! - x, dy = e.y[i]! - y, d = Math.hypot(dx, dy);
  if (d >= apart) return;
  // Exactly on top: each slot leaves in its own direction.
  if (d < 1e-4) { dx = Math.cos(i * 2.4); dy = Math.sin(i * 2.4); d = 1; e.x[i] = x; e.y[i] = y; }
  const by = (apart - d) * share;
  e.x[i]! += (dx / d) * by;
  e.y[i]! += (dy / d) * by;
}

/** Brings the numbers of living normal enemies and elites back to what is asked for. */
export function refill(horde: Horde): void {
  const { enemies: e, counts } = horde;
  let elites = 0;
  for (let i = 0; i < e.pool.end; i++) if (e.pool.alive[i] && e.kind[i] === ELITE) elites++;
  let normals = e.pool.count - elites;
  while (elites < counts.elites) { spawn(horde, true); elites++; }
  while (normals < counts.normals) { spawn(horde, false); normals++; }
}

function spawn(horde: Horde, elite: boolean): void {
  const { enemies: e, tuning, rng, hero } = horde;
  const i = e.pool.take();
  if (i < 0) return;
  const { width, height } = tuning.field, t = tuning.enemy;
  let x = 0, y = 0, tries = 0;
  do { x = rng() * width; y = rng() * height; tries++; }
  while (Math.hypot(x - hero.x, y - hero.y) < t.spawnClearance && tries < TRIES);
  if (Math.hypot(x - hero.x, y - hero.y) < t.spawnClearance) x = hero.x < width / 2 ? width : 0;
  e.x[i] = x; e.y[i] = y; e.flash[i] = 0;
  if (elite) {
    e.kind[i] = ELITE; e.hp[i] = tuning.elite.health; e.speed[i] = tuning.elite.speed;
    return;
  }
  const u = rng();
  e.kind[i] = u < t.triShare ? 0 : u < t.triShare + t.dartShare ? 1 : u < t.triShare + t.dartShare + t.diamondShare ? 2 : 3;
  e.hp[i] = t.health;
  e.speed[i] = t.speedMin + rng() * (t.speedMax - t.speedMin);
}
