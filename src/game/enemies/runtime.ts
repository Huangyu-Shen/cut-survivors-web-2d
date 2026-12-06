// Lightweight enemy runtime for Run.
//
// Unlike devtools horde.ts (Pool + Float32Array, 2000 enemies stress page),
// this one keeps plain JS objects. Optimize if we ever need >200 live enemies.
//
// Game layer owns EnemyInstance shape; EnemyDef (id, hp, speed...) comes from
// content. The caller (app) passes defs at createRun time so we never import
// content values directly — architecture boundary.
import type { EnemyDef } from '../../content';
import type { Run } from '../world/run';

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

/** Pick which enemy to spawn next. Simplified: first entry that passes all
 *  gates; weights + rarity live in content layer later. */
function pickKind(rng: () => number, defs: readonly EnemyDef[], t: number): EnemyDef {
  // Filter by layer1OnlyAfter (notSpawned excluded by caller if desired).
  const available = defs.filter(d => !d.notSpawned && (d.layer1OnlyAfter ?? 0) <= t);
  const list = available.length > 0 ? available : defs.filter(d => !d.notSpawned);
  return list[Math.floor(rng() * list.length)]!;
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
  // Pick an edge.
  const side = Math.floor(rng() * 4);
  let x = 0, y = 0;
  if (side === 0) { x = rng() * fieldW; y = 0; }
  else if (side === 1) { x = fieldW; y = rng() * fieldH; }
  else if (side === 2) { x = rng() * fieldW; y = fieldH; }
  else { x = 0; y = rng() * fieldH; }
  // Offset towards hero a little so a spawning enemy doesn't pop on the hero.
  x += (startX - x) * 0.6;
  y += (startY - y) * 0.6;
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
    const dx = heroX - e.x;
    const dy = heroY - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01) {
      // Ranged/ward/bomb keep chase movement — their AI modules plug in later.
      const ax = dx / dist;
      const ay = dy / dist;
      e.x += ax * e.speed * dt;
      e.y += ay * e.speed * dt;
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
  runtime.spawnTimer += dt;
  while (runtime.spawnTimer >= runtime.spawnInterval && runtime.enemies.length < runtime.cap) {
    runtime.spawnTimer -= runtime.spawnInterval;
    const def = pickKind(run.rng, defs, run.t);
    spawnEnemy(runtime, def, fieldW, fieldH, run.rng, run.player.x, run.player.y);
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
