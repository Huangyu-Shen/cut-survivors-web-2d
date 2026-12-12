// Lightweight enemy runtime for Run.
//
// Unlike devtools horde.ts (Pool + Float32Array, 2000 enemies stress page),
// this one keeps plain JS objects. Optimize if we ever need >200 live enemies.
//
// Game layer owns EnemyInstance shape; EnemyDef (id, hp, speed...) comes from
// content. The caller (app) passes defs at createRun time so we never import
// content values directly — architecture boundary.
import type { EnemyDef } from '../../content';
import type { CutCast } from '../boss/cutmoves';
import type { BossMove } from '../boss/boss1';
import type { AimSector, TargetPreference } from '../cards/behaviour';
import type { HazardShapeData } from '../combat/hazard';
import { currentLayer, layerTime, type Run } from '../world/run';
import { pickEnemy, spawnRateAt, targetCount } from '../layers/spawner';
import { difficultyScale } from '../difficulty';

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
  /** Player weapons aim at this before anything else in reach. */
  priority?: boolean;
  /** True only for a layer's timed elites: killing one grants a card choice (R21). */
  reward?: boolean;
  /** Elite classification when spawned as a 3:00 hunter or 5:00 warden elite. */
  elite?: 'hunter' | 'warden';
  /** Caster id used by the shared custody rules (dash busy, purge on death) when this elite casts. */
  casterId?: number;
  /** Original spawned max HP for percentage/HP-bar calculations. */
  maxHp?: number;
  /** True when immune to instant execution / percentage maxHp one-shots. */
  immuneToExecute?: boolean;
  /** Set on the hit-box body of a BOSS-cut attachment; points at its SummonInstance id (U7). */
  proxyOf?: number;
  /** True while the shared dash primitive owns this body; regular chase and contact are skipped. */
  dashing?: boolean;
  /** Warden elite aura active state & phase timer. */
  wardActive?: boolean;
  wardTimer?: number;
  /** Hunter elite periodic dash cooldown. */
  huntCooldown?: number;
  /** Mark stacks per source card slot; a full stack bursts and resets (w_verdict, plan U3/KTD4). */
  marks?: Record<number, number>;
  /** Inherited 0.3x cut moves and schedule state for elites. */
  eliteMoves?: (BossMove & { cast?: CutCast })[];
  cutWait?: number;
  cutNext?: number;
  /** Cut cards sealed when the move list was last built; a new cut rebuilds it. */
  cutCount?: number;
  cutSpawnTime?: number;
  cutHasCast?: boolean;
}

/** The shared predicate: proxy bodies are cut-attachment hit-boxes, never crowd members. */
export function isAttachment(e: EnemyInstance): boolean {
  return e.proxyOf !== undefined;
}

export interface PendingSplit {
  kind: string;
  x: number;
  y: number;
  count: number;
  delay: number;
  hpMult: number;
  dmgMult: number;
}

export interface EliteWarning {
  owner: EnemyInstance;
  /** The elite's own attack, or a cut card's (which carries its compiled cast). */
  move: BossMove & { cast?: CutCast };
  hazards: HazardShapeData[];
  t: number;
  /** The cast frozen at warning time, settled by the shared executor on expiry. */
  castId: string;
  casterId: number;
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  /** Whether this preview may kill; only lethal previews block cut placement spots. */
  lethal: boolean;
}

/** One kill to record — for events/UI. */
export interface KillEvent { kind: string; x: number; y: number; isBoss?: boolean; isElite?: boolean;
  /** A timed elite fell: the player is owed one card choice. */
  reward?: boolean }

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
  pendingSplits: PendingSplit[];
  wavesTriggered: Set<number>;
  elitesSpawned: Set<number>;
  elitesCancelled: boolean;
  eliteWarnings: EliteWarning[];
  /** Caster ids of elites removed in the current Cleanup step, purged in the same step. */
  deadEliteCasters: number[];
  rageMiniElitesSpawned: number;
  /** Every enemy the field spawner has put out; the adjustment compares it with the kills. */
  spawned: number;
}

export function createEnemyRuntime(spawnInterval = 0, cap = 0): EnemyRuntime {
  return {
    enemies: [],
    spawnTimer: 0,
    spawnInterval,
    cap,
    killsThisStep: [],
    pendingSplits: [],
    wavesTriggered: new Set(),
    elitesSpawned: new Set(),
    elitesCancelled: false,
    eliteWarnings: [],
    deadEliteCasters: [],
    rageMiniElitesSpawned: 0,
    spawned: 0,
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

/** Creates one enemy of `def` at `(x, y)` with floor-specific armor. */
export function placeEnemy(runtime: EnemyRuntime, def: EnemyDef, x: number, y: number, floor = 1): EnemyInstance {
  const armor = def.armorByLayer?.[floor - 1] ?? def.armor ?? 0;
  const e: EnemyInstance = {
    kind: def.id,
    x, y,
    hp: def.hp,
    maxHp: def.hp,
    radius: def.radius,
    speed: def.speed,
    damage: def.damage,
    armor,
    flash: 0,
    windup: 0,
    chargeTimer: 0,
    ai: def.ai,
  };
  runtime.enemies.push(e);
  return e;
}

/** Counts currently living enemies by template id (excluding bosses & elites). */
export function countEnemiesByKind(enemies: readonly EnemyInstance[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of enemies) {
    // Attachment bodies are not crowd and never consume a spawn cap (KTD9).
    if (e.hp <= 0 || e.boss || e.elite || isAttachment(e)) continue;
    counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
  }
  return counts;
}

/** Removes enemies with hp<=0 and records KillEvent for each; enqueues delayed splits. */
export function cleanupDead(
  runtime: EnemyRuntime,
  defs: readonly EnemyDef[] = [],
  splitHpMult = 1,
  splitDmgMult = 1,
): void {
  const born: [EnemyDef, number, number][] = [];
  for (let i = runtime.enemies.length - 1; i >= 0; i--) {
    const e = runtime.enemies[i]!;
    if (e.hp <= 0) {
      // A dead attachment body is removed by syncHostileSummons without a kill, loot or split.
      if (isAttachment(e)) { runtime.enemies.splice(i, 1); continue; }
      if (e.elite !== undefined && e.casterId !== undefined) runtime.deadEliteCasters.push(e.casterId);
      runtime.killsThisStep.push({
        kind: e.kind,
        x: e.x,
        y: e.y,
        isBoss: e.boss === true,
        isElite: e.elite !== undefined,
        ...(e.reward ? { reward: true } : {}),
      });
      runtime.enemies.splice(i, 1);
      // A splitter leaves its pieces where it fell; delayed shells enqueue into pendingSplits.
      const def = defs.find(d => d.id === e.kind), into = def?.splitInto && defs.find(d => d.id === def.splitInto);
      if (def && into) {
        if (def.splitDelay && def.splitDelay > 0) {
          runtime.pendingSplits.push({
            kind: into.id,
            x: e.x,
            y: e.y,
            count: def.splitCount ?? 1,
            delay: def.splitDelay,
            hpMult: splitHpMult,
            dmgMult: splitDmgMult,
          });
        } else {
          for (let k = 0; k < (def.splitCount ?? 1); k++) born.push([into, e.x, e.y]);
        }
      }
    }
  }
  for (const [into, x, y] of born) placeEnemy(runtime, into, x, y);
}

/** Spawns delayed split children once their shell break delay expires (Spawn phase). */
export function stepPendingSplits(run: Run, dt: number): void {
  const splits = run.enemies.pendingSplits;
  if (splits.length === 0) return;
  for (let i = splits.length - 1; i >= 0; i--) {
    const ps = splits[i]!;
    ps.delay -= dt;
    if (ps.delay > 0) continue;
    splits.splice(i, 1);
    const def = run.enemyDefs.find(d => d.id === ps.kind);
    if (!def) continue;
    for (let k = 0; k < ps.count; k++) {
      const piece = placeEnemy(run.enemies, def, ps.x, ps.y, run.layerIndex + 1);
      piece.hp *= ps.hpMult;
      piece.maxHp = piece.hp;
      piece.damage *= ps.dmgMult;
      piece.armor = 0;
    }
  }
}

/** Living crowd size: attachment bodies are excluded from spawn caps (KTD9). */
function crowdSize(enemies: readonly EnemyInstance[]): number {
  let n = 0;
  for (const e of enemies) if (e.hp > 0 && !isAttachment(e)) n += 1;
  return n;
}

/** Spawns enemies from edges (curve + horde waves) respecting per-kind caps. */
export function stepSpawn(
  runtime: EnemyRuntime,
  run: Run,
  defs: readonly EnemyDef[],
  fieldW: number,
  fieldH: number,
  dt: number,
): void {
  const layer = currentLayer(run), t = layerTime(run), scale = difficultyScale(run);
  const floor = layer.index;
  // The floor's curve sets how many should be out; during the BOSS fight a fixed share does.
  runtime.cap = run.phase === 'boss' ? run.boss.cap : Math.round(targetCount(layer, t) * scale.count);
  const rate = spawnRateAt(layer, t) * scale.rate;
  const margin = run.fieldTuning?.spawnMargin ?? 0;
  const counts = countEnemiesByKind(runtime.enemies);
  const spawnOne = () => {
    const def = pickEnemy(defs, run.rng, t, floor, counts);
    const e = spawnEnemy(runtime, def, fieldW, fieldH, run.rng, run.player.x, run.player.y, margin);
    e.armor = def.armorByLayer?.[floor - 1] ?? def.armor ?? 0;
    e.hp *= scale.hp;
    e.maxHp = e.hp;
    e.damage *= scale.damage;
    counts.set(def.id, (counts.get(def.id) ?? 0) + 1);
    runtime.spawned++;
  };

  if (run.phase === 'field' && layer.hordeWaves) {
    for (let idx = 0; idx < layer.hordeWaves.length; idx++) {
      const wave = layer.hordeWaves[idx]!;
      if (t >= wave.at && !runtime.wavesTriggered.has(idx)) {
        runtime.wavesTriggered.add(idx);
        for (let k = 0; k < wave.count; k++) spawnOne();
      }
    }
  }

  runtime.spawnTimer = Math.min(runtime.spawnTimer + dt * rate, rate);
  while (runtime.spawnTimer >= 1 && crowdSize(runtime.enemies) < runtime.cap) {
    runtime.spawnTimer -= 1;
    spawnOne();
  }
}

/** Maps a live enemy instance to its tactical target category for CardWorld.nearest(). */
export function enemyTargetKind(e: EnemyInstance): 'boss' | 'elite' | 'ranged' | 'normal' {
  if (e.boss) return 'boss';
  if (e.elite !== undefined) return 'elite';
  if (e.ai === 'ranged') return 'ranged';
  return 'normal';
}

/** Finds best living enemy within `range` of `from` (lowest `pref` score if supplied, else closest).
 *  `sector` narrows the search to the half-circle along its direction (KTD4 rear-half aim). */
export function nearestEnemy(
  runtime: EnemyRuntime,
  from: { x: number; y: number },
  range: number,
  pref?: TargetPreference,
  sector?: AimSector,
): EnemyInstance | null {
  let best: EnemyInstance | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  let first: EnemyInstance | null = null;
  let firstD2 = Number.POSITIVE_INFINITY;
  const maxD2 = range * range;
  for (const e of runtime.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - from.x;
    const dy = e.y - from.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= maxD2) continue;
    if (sector && dx * sector.dirX + dy * sector.dirY <= 0) continue;
    if (e.priority && d2 < firstD2) { firstD2 = d2; first = e; }
    if (!pref) {
      if (d2 < bestScore) { bestScore = d2; best = e; }
    } else {
      const dist = Math.sqrt(d2);
      const score = pref({ x: e.x, y: e.y, kind: enemyTargetKind(e) }, dist);
      if (score < bestScore) { bestScore = score; best = e; }
    }
  }
  return first ?? best;
}
