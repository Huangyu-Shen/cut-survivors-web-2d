// Lightweight enemy runtime for Run.
//
// Unlike devtools horde.ts (Pool + Float32Array, 2000 enemies stress page),
// this one keeps plain JS objects. Optimize if we ever need >200 live enemies.
//
// Game layer owns EnemyInstance shape; EnemyDef (id, hp, speed...) comes from
// content. The caller (app) passes defs at createRun time so we never import
// content values directly — architecture boundary.
import type { EnemyDef } from '../../content';
import { currentLayer, layerTime, type Run } from '../world/run';
import { pickEnemy, rageMultipliers, targetCount } from '../layers/spawner';

/** One living enemy on the field. kind is EnemyDef.id from content. */
export interface EnemyInstance {
  kind: string;
  x: number;
  y: number;
  hp: number;
  radius: number;
  speed: number;
  damage: number;
  armor: number;
  /** Seconds hit flash still shows. */
  flash: number;
  /** Non-chase AI behaviour state. 0 for chase enemies. */
  windup: number;
  chargeTimer: number;
  /** Behaviour name from the def, so drawing needs no content lookup. */
  ai?: string;
  /** True for the floor's BOSS, which lives among the crowd so cards hit it like any enemy. */
  boss?: boolean;
  /** A slow in force: the share of speed lost and the seconds it still lasts. */
  slowBy?: number;
  slowLeft?: number;
}

/** One kill to record — for events/UI. */
export interface KillEvent { kind: string; x: number; y: number; }

/** Enemies are spawned from edges every spawnInterval seconds (starts short,
 *  grows as run.level rises). spawn table is one EnemyDef list (all enemies
 *  with layer1OnlyAfter checks done by caller if needed). */
export interface EnemyRuntime {
  enemies: EnemyInstance[];
  spawnTimer: number;
  /** Seconds between spawns. Drifts down with t so the field fills. */
  spawnInterval: number;
  /** Max enemies alive at once. */
  cap: number;
  killsThisStep: KillEvent[];
}

export function createEnemyRuntime(): EnemyRuntime {
  return {
    enemies: [],
    spawnTimer: 0,
    spawnInterval: 1.2,
    cap: 24,
    killsThisStep: [],
  };
}

/** Creates one enemy at the field edge, facing in. Field size from tuning. */
export function spawnEnemy(
  runtime: EnemyRuntime,
  def: EnemyDef,
  fieldW: number,
  fieldH: number,
  rng: () => number,
  startX: number,
  startY: number,
): EnemyInstance {
  // Just outside the view: fieldW×fieldH is the screen, centred on the hero.
  const margin = 60;
  const hw = fieldW / 2 + margin, hh = fieldH / 2 + margin;
  const side = Math.floor(rng() * 4);
  let x = startX, y = startY;
  if (side === 0) { x += (rng() * 2 - 1) * hw; y -= hh; }
  else if (side === 1) { x += hw; y += (rng() * 2 - 1) * hh; }
  else if (side === 2) { x += (rng() * 2 - 1) * hw; y += hh; }
  else { x -= hw; y += (rng() * 2 - 1) * hh; }
  const e: EnemyInstance = {
    kind: def.id,
    x, y,
    hp: def.hp,
    radius: def.radius,
    speed: def.speed,
    damage: def.damage,
    armor: def.armor ?? 0,
    flash: 0,
    windup: 0,
    chargeTimer: 0,
    ai: def.ai,
  };
  runtime.enemies.push(e);
  return e;
}

/** Moves all enemies toward hero + ticks flash. Does NOT remove dead enemies
 *  — cleanupDead runs after combat to pick up hp<=0 victims from this step. */
export function stepEnemiesMoveOnly(
  runtime: EnemyRuntime,
  heroX: number,
  heroY: number,
  dt: number,
): void {
  for (const e of runtime.enemies) {
    e.flash = Math.max(0, e.flash - dt);
    if (e.hp <= 0) continue; // wait for cleanupDead
    let speed = e.speed;
    if (e.slowLeft && e.slowLeft > 0) { e.slowLeft -= dt; speed *= 1 - (e.slowBy ?? 0); }
    const dx = heroX - e.x;
    const dy = heroY - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01) {
      // Ranged/ward/bomb keep chase movement — their AI modules plug in later.
      const ax = dx / dist;
      const ay = dy / dist;
      e.x += ax * speed * dt;
      e.y += ay * speed * dt;
    }
  }
}

/** Removes enemies with hp<=0 and records KillEvent for each. Call this AFTER
 *  combat (applyShots) so this step's kills are counted in killsThisStep. */
export function cleanupDead(runtime: EnemyRuntime): void {
  for (let i = runtime.enemies.length - 1; i >= 0; i--) {
    const e = runtime.enemies[i]!;
    if (e.hp <= 0) {
      runtime.killsThisStep.push({ kind: e.kind, x: e.x, y: e.y });
      runtime.enemies.splice(i, 1);
    }
  }
}

/** Spawns enemies from edges if below cap and timer elapses. Defs come from
 *  content; caller filters notSpawned / layer1OnlyBefore as needed. */
export function stepSpawn(
  runtime: EnemyRuntime,
  run: Run,
  defs: readonly EnemyDef[],
  fieldW: number,
  fieldH: number,
  dt: number,
): void {
  const layer = currentLayer(run), t = layerTime(run), rage = rageMultipliers(layer, t);
  // The floor's curve sets how many should be out; during the BOSS fight a fixed share does.
  runtime.cap = run.phase === 'boss' ? run.boss.cap : targetCount(layer, t);
  runtime.spawnTimer = Math.min(runtime.spawnTimer + dt * layer.spawnPerSecond, layer.spawnPerSecond);
  while (runtime.spawnTimer >= 1 && runtime.enemies.length < runtime.cap) {
    runtime.spawnTimer -= 1;
    const def = pickEnemy(defs, run.rng, t, layer.index);
    const e = spawnEnemy(runtime, def, fieldW, fieldH, run.rng, run.player.x, run.player.y);
    e.hp *= layer.hpMultiplier * rage.hp;
    e.damage *= layer.damageMultiplier * rage.damage;
  }
}

/** Find enemy closest to a point, within range. Returns {x,y,kind} or null. */
export function nearestEnemy(runtime: EnemyRuntime, from: { x: number; y: number }, range: number): EnemyInstance | null {
  let best: EnemyInstance | null = null;
  let bestD = range * range;
  for (const e of runtime.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - from.x;
    const dy = e.y - from.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) { bestD = d2; best = e; }
  }
  return best;
}
