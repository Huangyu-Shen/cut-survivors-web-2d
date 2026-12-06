import type { BossDef, BulletTuning, Character, CutMoveTuning, LootTuning, Layer, Card, EnemyDef } from '../../content';
import { makeRng, type Events } from '../../core';
import { compileStats, createPlayer, movePlayer, statsFromCharacter, type Move, type Player, type PlayerStats } from '../player';
import { buildCardStates, cardBonuses, statModifiers, stepRunCards, type Bonuses, type CardWorld, type Shot, type Point } from '../cards';
import { createClock, tickClock, type RunClock } from './clock';
import type { CardState } from '../cards/behaviour';
import { createEnemyRuntime, nearestEnemy, spawnEnemy, cleanupDead, stepSpawn, type EnemyRuntime, type KillEvent } from '../enemies/runtime';
import { stepEnemies, type EnemyShot } from '../enemies/ai';
import { fillField, launch, makeField, stepBullets, type Bullet, type Field } from '../combat/bullets';
import { createMerchantState, stepMerchant, type MerchantPlan, type MerchantState } from '../loot/merchant';
import { createBossState, stepBoss, stepPortal, type BossState } from '../boss/fight';
import { enemyContactDamage, grantKillRewards, regenHero, tickPassiveInvuln, tryRevive } from '../combat/hero';

/** The high-level scene inside a run; app owns title and modal navigation. */
export type RunPhase = 'field' | 'boss' | 'transition' | 'settlement';

/** Movement input shared by keyboard and pointer devices. */
export type InputState = Move;

/** Card bookkeeping shared by U5–U9. Owned cards occupy slots; sealed ones do not. */
export interface CardLoadout {
  owned: string[];
  sealed: string[];
}

/** The single authoritative state of one run. Later units add systems here. */
export interface Run {
  readonly character: Character;
  readonly layers: readonly Layer[];
  readonly rng: () => number;
  readonly events: Events | null;
  clock: RunClock;
  phase: RunPhase;
  layerIndex: number;
  /** Clock time at which the current floor began; floor curves count from here. */
  layerStart: number;
  player: Player;
  cards: CardLoadout;
  /** Runtime states for every owned-unsealed card. Built by runtime.buildCardStates. */
  cardStates: CardState[];
  /** Stance stats before any card share; null when no card table was injected. */
  baseStats: PlayerStats | null;
  /** Summed passive bonuses, refreshed whenever the deck changes. */
  bonuses: Bonuses;
  /** Shots fired this step by card behaviours — combat consumes after stepRun. */
  pendingShots: Shot[];
  /** Enemy runtime — lives here so stepRun can tick it alongside cards. */
  enemies: EnemyRuntime;
  /** Injected enemy defs table. Caller builds from content.ENEMIES. */
  readonly enemyDefs: readonly EnemyDef[];
  /** Play field dimensions (tuning-derived). */
  readonly fieldW: number;
  readonly fieldH: number;
  /** The main weapon stays fixed even after that card is sealed. */
  startingWeapon: string;
  /** The floor's portal and BOSS fight. */
  boss: BossState;
  /** How the run ended; null while it goes on. */
  result: 'victory' | 'defeat' | null;
  /** The merchant's visit state and when he is due; no plan means he never comes. */
  merchant: MerchantState;
  readonly merchantPlan: MerchantPlan | null;
  /** Seconds of active play, read from the single clock. */
  readonly t: number;
  xp: number;
  level: number;
  gold: number;
  cuts: number;
  kills: number;
  /** Kills of the latest step only, for drawing; replaced every step. */
  killEvents: KillEvent[];
  /** Revive charges already spent this run (p_revive). */
  revivesUsed: number;
  /** Seconds accumulated toward the next passive invulnerability window (p_invuln). */
  invulnClock: number;
  /** Kills counted toward the next leftover summon and credits waiting for summon units. */
  leftoverKills: number;
  summonCredits: number;
  /** What kills drop; absent means kills give nothing. */
  readonly loot: LootTuning | null;
  /** How blades fly; needed whenever there are enemies. */
  readonly bulletTuning: BulletTuning | null;
  /** Blades in the air. */
  bullets: Bullet[];
  /** Shots enemies fired, still flying. */
  enemyShots: EnemyShot[];
  /** Reused scratch space for finding enemies. */
  readonly field: Field;
  /** XP curve: [level, xpNeededForThatLevel], injected from content layer. */
  readonly xpCurve: readonly (readonly [number, number])[];
}

/** Values needed to start a deterministic run from validated content. */
export interface RunOptions {
  character: Character;
  layers: readonly Layer[];
  seed: number;
  /** XP lookup: return xp needed to reach level L. */
  xpCurve: readonly (readonly [number, number])[];
  /** Event storage arrives with combat in U2; absent keeps U1 lightweight. */
  events?: Events;
  /** Pre-built card table — typically allCards() from content. Injected so
   * this module never imports content values directly (architecture boundary). */
  cards?: readonly Card[];
  /** Pre-built enemy table — typically ENEMIES from content. Same injection rule. */
  enemies?: readonly EnemyDef[];
  /** What kills drop. */
  loot?: LootTuning;
  /** How blades fly. */
  bullets?: BulletTuning;
  /** The BOSS table; a floor with no row has no portal. */
  bossDefs?: readonly BossDef[];
  /** How cut cards become BOSS attacks; absent means the BOSS uses only its own moves. */
  cutMoves?: CutMoveTuning;
  /** When the merchant visits; absent keeps him away. */
  merchantPlan?: MerchantPlan;
  /** Play field dimensions — default 1600×900 if omitted. */
  fieldW?: number;
  fieldH?: number;
}

/** Creates level one at the world origin. Injects starting weapon + builds
 *  card/enemy states when caller supplies cards/enemies tables. */
export function createRun(options: RunOptions): Run {
  const run: Run = {
    character: options.character,
    layers: options.layers,
    rng: makeRng(options.seed),
    events: options.events ?? null,
    clock: createClock(),
    phase: 'field',
    layerIndex: 0,
    layerStart: 0,
    player: createPlayer(options.character),
    cards: { owned: [], sealed: [] },
    cardStates: [],
    baseStats: null,
    bonuses: cardBonuses([]),
    pendingShots: [],
    enemies: createEnemyRuntime(),
    enemyDefs: options.enemies ?? [],
    fieldW: options.fieldW ?? 1600,
    fieldH: options.fieldH ?? 900,
    startingWeapon: options.character.startingWeapon,
    boss: createBossState(options.bossDefs ?? [], options.cards ?? [], options.cutMoves ?? null),
    result: null,
    merchant: createMerchantState(),
    merchantPlan: options.merchantPlan ?? null,
    get t() { return this.clock.elapsed; },
    xp: 0,
    level: 1,
    gold: 0,
    cuts: 0,
    kills: 0,
    killEvents: [],
    revivesUsed: 0,
    invulnClock: 0,
    leftoverKills: 0,
    summonCredits: 0,
    xpCurve: options.xpCurve,
    loot: options.loot ?? null,
    bulletTuning: options.bullets ?? null,
    bullets: [],
    enemyShots: [],
    field: makeField(),
  };
  // Auto-inject starting weapon and build card states if caller passed cards.
  if (options.cards) {
    if (!run.cards.owned.includes(run.startingWeapon)) run.cards.owned.unshift(run.startingWeapon);
    run.cardStates = buildCardStates(run.cards.owned, options.cards);
    run.baseStats = statsFromCharacter(options.character);
    refreshRunStats(run);
  }
  return run;
}

/**
 * Re-sums the passive loadout and rewrites the hero's stats. Called after a
 * card is picked or levelled; the stance base is fixed for the whole run.
 * Max-HP and max-shield increases carry the same amount into the current
 * values, while decreases never drain them (spent shield must stay spent).
 */
export function refreshRunStats(run: Run): void {
  const base = run.baseStats;
  if (!base) return;
  const bonus = cardBonuses(run.cardStates, run.bulletTuning?.cooldownCap);
  const next = compileStats(base, statModifiers(bonus, base));
  const hpGain = Math.max(0, next.maxHp - run.player.maxHp);
  const shieldGain = Math.max(0, next.maxShield - run.player.maxShield);
  run.player.maxHp = next.maxHp;
  run.player.hp = Math.min(next.maxHp, run.player.hp + hpGain);
  run.player.armor = next.armor;
  run.player.speed = next.speed;
  run.player.maxShield = next.maxShield;
  run.player.shield = Math.min(next.maxShield, run.player.shield + shieldGain);
  run.player.dodge = next.dodge;
  run.bonuses = bonus;
}

/** How much XP is needed to reach the target level. */
export function xpFor(run: Run, level: number): number {
  if (level <= 1) return 0;
  if (run.xpCurve.length === 0) return 0;
  const row = run.xpCurve.find(([lv]) => lv === level);
  if (row) return row[1];
  // Extrapolate beyond the curve (rare).
  const last = run.xpCurve[run.xpCurve.length - 1]!;
  const extra = level - last[0];
  return Math.round(last[1] * Math.pow(1.3, extra));
}

/**
 * Adds XP to the run. Returns the number of level-ups that occurred
 * (typically 0 or 1 per call; callers should consume in a loop if
 * a burst of XP crosses multiple thresholds).
 */
export function addXp(run: Run, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  run.xp += amount;
  let ups = 0;
  while (run.level < 100 && run.xp >= xpFor(run, run.level + 1)) {
    run.level += 1;
    ups += 1;
  }
  return ups;
}

/**
 * Advances one fixed simulation step.
 *
 * Systems in order: clock → player move → card behaviours → enemies → combat.
 * CardWorld.nearest() now queries Run.enemies for the actual nearest enemy, so
 * projectile/melee/area behaviours auto-fire against enemies in range.
 *
 * Enemy AI is chase-only for every kind (ranged/charge/ward/bomb move straight
 * at the hero like chaser does). Their specific logic wires in later units;
 * this is fine — U14 scope is "enemies exist and damage cards hit them".
 */
export function stepRun(run: Run, move: Move, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  if (run.phase === 'settlement' || run.clock.paused) {
    run.player.vx = 0;
    run.player.vy = 0;
    return;
  }
  tickClock(run.clock, dt);
  run.player.safeFor = Math.max(0, run.player.safeFor - dt);
  regenHero(run, dt);
  tickPassiveInvuln(run, dt);
  movePlayer(run.player, move, dt);

  if (run.merchantPlan) stepMerchant(run, run.merchant, run.merchantPlan, dt);
  stepPortal(run);

  // Build CardWorld — nearest() queries real enemies when present.
  const world: CardWorld = {
    hero: {
      x: run.player.x,
      y: run.player.y,
      faceX: Math.cos(run.player.facing),
      faceY: Math.sin(run.player.facing),
    },
    nearest: (from: Point, range: number) => {
      const nearest = nearestEnemy(run.enemies, from, range);
      if (!nearest) return null;
      return { x: nearest.x, y: nearest.y, kind: 'normal' };
    },
    shoot: () => {}, // replaced by stepRunCards' captured closure
    hasTakenDamage: () => false, // TODO: hit record system
    markHit: () => {},           // TODO: hit record system
  };

  stepRunCards(run, run.cardStates, world, dt, run.pendingShots);

  // Enemy step — spawn, then move only (no cleanup yet).
  if (run.enemyDefs.length > 0) {
    stepSpawn(run.enemies, run, run.enemyDefs, run.fieldW, run.fieldH, dt);
    stepEnemies(run, dt);
  }

  // Consume: this step's shots become blades, and every blade in the air flies and hits.
  if (run.enemyDefs.length > 0) {
    if (!run.bulletTuning) throw new Error('createRun needs `bullets` tuning when it has enemies');
    fillField(run.field, run.enemies, run.player.x, run.player.y);
    launch(run, run.field, run.pendingShots);
    stepBullets(run, run.field, run.bulletTuning, dt);
  }

  // NOW cleanup dead + record kills — the blades just lowered hp to 0 here.
  cleanupDead(run.enemies, run.enemyDefs);

  // Kill rewards: xp (with level-ups) + gold.
  grantKillRewards(run);

  // Enemy→hero contact damage (consumer phase — heroes also consume damage).
  if (run.enemyDefs.length > 0) enemyContactDamage(run);

  stepBoss(run, dt);

  // Record kills this step. `cuts` counts scissors, not kills, so it stays untouched.
  run.killEvents = run.enemies.killsThisStep.slice();
  run.kills += run.killEvents.length;
  run.enemies.killsThisStep.length = 0;

  // Game over — hero drops to 0. A revive charge keeps the run going.
  if (run.player.hp <= 0 && (run.phase === 'field' || run.phase === 'boss')) {
    if (!tryRevive(run)) {
      run.phase = 'settlement';
      run.result = 'defeat';
    }
  }
}

/** Seconds spent on the current floor. */
export function layerTime(run: Run): number {
  return run.t - run.layerStart;
}

/** The current floor; all runs are created with three validated layers. */
export function currentLayer(run: Run): Layer {
  return run.layers[run.layerIndex]!;
}
