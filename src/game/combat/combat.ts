// Blasts and bullets from the hero kill; enemy bullets and warning zones are
// only on the field, since the hero cannot die.
import { ELITE, HIT_ELITE, HIT_KILL, HIT_NUMBER, type Bullets, type Horde } from '../world/horde';
import { drop } from '../loot/xp';

/** The most bullets of one side that appear in a step, so they spread out in time. */
const PER_STEP = 8;

/** One step of fighting. Call after the enemies have moved. */
export function attack(horde: Horde, dt: number): void {
  const { enemies: e, grid } = horde;
  grid.clear();
  for (let i = 0; i < e.pool.end; i++) if (e.pool.alive[i]) grid.insert(i, e.x[i]!, e.y[i]!);
  blast(horde, dt);
  heroShots(horde, dt);
  foeShots(horde, dt);
  warnings(horde, dt);
}

function blast(horde: Horde, dt: number): void {
  const { tuning, rng, hero } = horde, a = tuning.area;
  horde.areaClock += dt;
  if (horde.areaClock < a.interval) return;
  horde.areaClock -= a.interval;
  const angle = rng() * Math.PI * 2, far = rng() * a.reach;
  const n = horde.grid.query(hero.x + Math.cos(angle) * far, hero.y + Math.sin(angle) * far, a.radius, horde.near);
  for (let k = 0; k < n; k++) hurt(horde, horde.near[k]!, a.damage);
}

const hits = new Int32Array(1);

function heroShots(horde: Horde, dt: number): void {
  const { shots: s, tuning, rng, hero } = horde, t = tuning.shot;
  for (let n = 0; n < PER_STEP; n++) {
    const angle = rng() * Math.PI * 2;
    if (!fire(s, hero.x, hero.y, angle, t.speed, t.life)) break;
  }
  for (let i = 0; i < s.pool.end; i++) {
    if (!s.pool.alive[i] || !fly(horde, s, i, dt)) continue;
    if (s.rest[i]! > 0) { s.rest[i]! -= dt; continue; }
    if (horde.grid.query(s.x[i]!, s.y[i]!, t.radius + tuning.enemy.radius, hits) === 0) continue;
    if (!horde.enemies.pool.alive[hits[0]!]) continue;
    hurt(horde, hits[0]!, t.damage);
    s.rest[i] = t.rest;
  }
}

function foeShots(horde: Horde, dt: number): void {
  const { foeShots: s, enemies: e, tuning, rng, hero } = horde, t = tuning.foeShot;
  for (let n = 0; n < PER_STEP && s.pool.count < s.pool.capacity && e.pool.count > 0; n++) {
    const from = Math.floor(rng() * e.pool.end);
    if (!e.pool.alive[from]) continue;
    const aim = Math.atan2(hero.y - e.y[from]!, hero.x - e.x[from]!) + (rng() - 0.5) * 0.9;
    fire(s, e.x[from]!, e.y[from]!, aim, t.speed, t.life);
  }
  const reached = tuning.hero.radius + t.radius;
  for (let i = 0; i < s.pool.end; i++) {
    if (!s.pool.alive[i] || !fly(horde, s, i, dt)) continue;
    if (Math.hypot(s.x[i]! - hero.x, s.y[i]! - hero.y) < reached) s.pool.free(i);
  }
}

function fire(s: Bullets, x: number, y: number, angle: number, speed: number, life: number): boolean {
  const i = s.pool.take();
  if (i < 0) return false;
  s.x[i] = x; s.y[i] = y; s.vx[i] = Math.cos(angle) * speed; s.vy[i] = Math.sin(angle) * speed; s.life[i] = life; s.rest[i] = 0;
  return true;
}

/** Moves one bullet; false when its time or the field ran out and it is gone. */
function fly(horde: Horde, s: Bullets, i: number, dt: number): boolean {
  const { width, height } = horde.tuning.field;
  s.x[i]! += s.vx[i]! * dt; s.y[i]! += s.vy[i]! * dt; s.life[i]! -= dt;
  if (s.life[i]! > 0 && s.x[i]! >= 0 && s.x[i]! <= width && s.y[i]! >= 0 && s.y[i]! <= height) return true;
  s.pool.free(i);
  return false;
}

function warnings(horde: Horde, dt: number): void {
  const { warnings: w, tuning, rng, hero } = horde, t = tuning.warning;
  for (let i = 0; i < w.left.length; i++) {
    w.left[i]! -= dt;
    if (w.left[i]! > 0) continue;
    const angle = rng() * Math.PI * 2, far = t.radius + rng() * t.reach;
    w.x[i] = hero.x + Math.cos(angle) * far;
    w.y[i] = hero.y + Math.sin(angle) * far;
    w.left[i] = t.seconds * (0.5 + rng() * 0.5);
  }
}

/** Damages a living enemy and reports what should be seen. */
function hurt(horde: Horde, i: number, damage: number): void {
  const { enemies: e, tuning, rng, events } = horde;
  if (!e.pool.alive[i]) return;
  const elite = e.kind[i] === ELITE, critical = rng() < tuning.crit.chance;
  const dealt = critical ? damage * tuning.crit.factor : damage;
  e.hp[i]! -= dealt;
  e.flash[i] = tuning.enemy.flashSeconds;
  if (elite || critical) events.push(elite ? HIT_ELITE : HIT_NUMBER, e.x[i]!, e.y[i]!, dealt);
  if (e.hp[i]! > 0) return;
  events.push(HIT_KILL, e.x[i]!, e.y[i]!, e.kind[i]!);
  drop(horde, e.x[i]!, e.y[i]!, elite ? tuning.elite.xp : tuning.xp.value);
  e.pool.free(i);
  horde.kills++;
}
