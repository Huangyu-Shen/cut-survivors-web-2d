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
import { pickEnemy, rageMultipliers, spawnRateAt, targetCount } from '../layers/spawner';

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
  /** What the enemy's behaviour is doing: idle, windup, dash, recover or fuse; `windup` counts it down. */
  phase?: string;
  /** Locked rush direction of a charger. */
  dirX?: number;
  dirY?: number;
  /** Share of damage a nearby warden takes off, 0 to 1. */
  reduction?: number;
  /** Elite classification when spawned as a 3:00 hunter or 5:00 warden elite. */
  elite?: 'hunter' | 'warden';
  /** Original spawned max HP for percentage/HP-bar calculations. */
  maxHp?: number;
}

/** One kill to record — for events/UI. */
export interface KillEvent { kind: string; x: number; y: number; isBoss?: boolean; isElite?: boolean }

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

export function createEnemyRuntime(spawnInterval = 0, cap = 0): EnemyRuntime {
  return {
    enemies: [],
    spawnTimer: 0,
    spawnInterval,
    cap,
    killsThisStep: [],
  };
}

/** Creates one enemy at the field edge, facing in. Field size and margin from tuning. */
export function spawnEnemy(
  runtime: EnemyRuntime,
  def: EnemyDef,
  fieldW: number,
  fieldH: number,
  rng: () => number,
  startX: number,
  startY: number,
  margin = 0,
): EnemyInstance {
  const hw = fieldW / 2 + margin, hh = fieldH / 2 + margin;
  const side = Math.floor(rng() * 4);
  let x = startX, y = startY;
  if (side === 0) { x += (rng() * 2 - 1) * hw; y -= hh; }
  else if (side === 1) { x += hw; y += (rng() * 2 - 1) * hh; }
  else if (side === 2) { x += (rng() * 2 - 1) * hw; y += hh; }
  else { x -= hw; y += (rng() * 2 - 1) * hh; }
  return placeEnemy(runtime, def, x, y);
}

/** Puts one enemy of `def` at a point. */
export function placeEnemy(runtime: EnemyRuntime, def: EnemyDef, x: number, y: number): EnemyInstance {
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

/** Removes enemies with hp<=0 and records KillEvent for each. Call this AFTER
 *  combat (applyShots) so this step's kills are counted in killsThisStep. */
export function cleanupDead(runtime: EnemyRuntime, defs: readonly EnemyDef[] = []): void {
  const born: [EnemyDef, number, number][] = [];
  for (let i = runtime.enemies.length - 1; i >= 0; i--) {
    const e = runtime.enemies[i]!;
    if (e.hp <= 0) {
      runtime.killsThisStep.push({
        kind: e.kind,
        x: e.x,
        y: e.y,
        isBoss: e.boss === true,
        isElite: e.elite !== undefined,
      });
      runtime.enemies.splice(i, 1);
      // A splitter leaves its pieces where it fell, unless it blew itself up or was never in the table.
      const def = defs.find(d => d.id === e.kind), into = def?.splitInto && defs.find(d => d.id === def.splitInto);
      if (def && into) for (let k = 0; k < (def.splitCount ?? 1); k++) born.push([into, e.x, e.y]);
    }
  }
  for (const [into, x, y] of born) placeEnemy(runtime, into, x, y);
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
  const rate = spawnRateAt(layer, t);
  const margin = run.fieldTuning?.spawnMargin ?? 0;
  runtime.spawnTimer = Math.min(runtime.spawnTimer + dt * rate, rate);
  while (runtime.spawnTimer >= 1 && runtime.enemies.length < runtime.cap) {
    runtime.spawnTimer -= 1;
    const def = pickEnemy(defs, run.rng, t, layer.index);
    const e = spawnEnemy(runtime, def, fieldW, fieldH, run.rng, run.player.x, run.player.y, margin);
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
