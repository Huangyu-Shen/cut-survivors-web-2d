// What a card may do to the world. The real run implements CardWorld; the effect
// check implements it too and writes down what happened (plan KTD8). A new kind
// of effect is a new method here, so the check can see it.
import type { Affix, Card, Row, Template } from '../../content';
import type { EnemyInstance } from '../enemies/runtime';

export interface Point { x: number; y: number; kind?: 'elite' | 'ranged' | 'boss' | 'normal' }

/** The effects a shot carries to everything it hits. Empty means damage only. */
export interface HitEffects {
  /** Enemies hit slide this far away from the shot's centre (negative pulls them in). */
  push?: number;
  /** Enemies hit slow down by this share for `slowFor` seconds. */
  slow?: number;
  slowFor?: number;
  /** Shield the hero gains, never taking the shield above `shieldCap`. */
  shield?: number;
  shieldCap?: number;
  /** Each hit stacks a mark on the enemy; at `max` stacks the mark bursts for `damage` and resets (w_verdict). */
  mark?: { max: number; damage: number };
  /** Each enemy hit drops a gold pickup of this value (e_banknote). */
  goldPerHit?: number;
  /** Shared by a zone's pulses: the gold it may still drop. */
  purse?: { left: number };
}

export interface Shot extends HitEffects {
  x: number; y: number;
  /** Direction, unit length. */
  dx: number; dy: number;
  speed: number;
  range: number;
  damage: number;
  pierce: number;
  homing: boolean;
  /** The card's slot in the run, for the damage record. */
  source: number;
  /** Whether this shot rolled a critical hit. */
  crit?: boolean;
  /** Area shots only: whole fan angle in radians around dx/dy; enemies outside it are not hit (plan U3, KTD4). */
  arc?: number;
  /** Flying shots only: blade width; the hit reach grows by half of it (w_lightbeam). */
  width?: number;
  /** Flying shots only: extra share of enemy armour this shot ignores (w_piercethrow). */
  armorPen?: number;
  /** The card that fired it; a flying shot's burn zone carries it to the damage record. */
  cardId?: string;
  /** Flying shots only: turn back for home when the flight ends instead of vanishing (w_boomerang). */
  returning?: boolean;
  /** Flying shots only: share of the damage dealt on the way home (w_boomerang). */
  returnDamageScale?: number;
  /** Flying shots only: hits bounce on to the next enemy within `range`, at most `count` times. */
  bounce?: { count: number; range: number };
  /** Flying shots only: the first hit splits off `count` smaller blades, chaining at most `depth` times. */
  split?: { count: number; scale: number; depth: number; spread: number; range: number };
  /** Flying shots only: every hit also bursts for `damage` inside `radius`. */
  hitBurst?: { radius: number; damage: number };
  /** Flying shots only: burst on ending, with an optional burn zone (w_fireball). */
  burst?: { radius: number; damage: number; burn?: { damage: number; duration: number; tick: number } };
  /** Area shots only: bonus damage per hit = gold before the swing × this share; a whiff spends nothing (e_debtblade). */
  goldPct?: number;
  /** Area shots only: gold spent once when a goldPct swing lands, capped at the gold held (e_debtblade). */
  goldCost?: number;
  /** Area shots only: enemy bullets cleared inside the radius, at most this many (w_erase, plan U7). */
  clearMax?: number;
  /**
   * Area shots only: settle exactly these enemies instead of querying the radius (plan U11).
   * Summon melee and charge use it so contact always hurts the enemy actually touched,
   * whatever its radius, and a crowded charge never double-hits a neighbour.
   */
  targets?: readonly EnemyInstance[];
}

/** A persistent ground area a card asks the world to place (plan U4/KTD3). */
export interface ZoneSpec {
  x: number; y: number;
  radius: number;
  /** Damage already baked through shotDamage by the runtime. */
  damage: number;
  /** Seconds the zone lives, already stretched by durationBonus. */
  duration: number;
  tickInterval: number;
  /** Fan zones: whole arc angle and the aim direction. */
  arc?: number;
  aimX?: number; aimY?: number;
  /** Enemy projectiles the zone may block before it falls (s_wall). */
  blockCount?: number;
  slow?: number; slowFor?: number;
  goldPerHit?: number;
  /** Most gold one cast of the zone may drop, over all its pulses and enemies. */
  goldCap?: number;
  shieldBreakThreshold?: number;
}

/** Target preference for nearest(): lower score = better match. */
export type TargetPreference = (enemy: Point, distance: number) => number;

/** Directional filter for nearest(): only targets in the half-circle along (dirX, dirY). */
export interface AimSector {
  dirX: number;
  dirY: number;
}

/** What a summon card asks the run to deploy; positions and caps belong to the run (plan U9). */
export interface SummonSpec {
  /** The card id, which doubles as the summon kind. */
  kind: string;
  /** How many units to land; already capped by summonRoom. */
  count: number;
  /** Damage each unit's archetype deals, from the row. */
  damage: number;
  /** The row snapshot the archetype reads for its whole life. */
  row: Row;
  /** Split children are marked so they never split again (plan U8). */
  splitDone?: boolean;
}

export interface CardWorld {
  readonly hero: Readonly<Point & { faceX: number; faceY: number }>;
  /**
   * The best enemy within range of a point, or null. Uses the grid.
   * When pref is supplied, prefer enemies with lower score (closer or matching priority);
   * default is "pure distance".
   */
  nearest(from: Point, range: number, pref?: TargetPreference, sector?: AimSector): Point | null;
  /** Default spread in radians per extra projectile when card row omits `spread`. */
  readonly defaultSpread?: number;
  shoot(shot: Shot): void;
  /** Places a persistent ground zone; the run materializes it next step (plan U4). */
  zone(spec: ZoneSpec): void;
  /** Deploys summon units; the run lands them next step through the spawn queue (plan U9). */
  summon(spec: SummonSpec): void;
  /** Free slots for this summon kind under the total and per-kind caps (plan U9). */
  summonRoom(kind: string): number;
  /** Radius in which a summon card needs an enemy before it deploys; 0 disables summoning. */
  readonly summonSeek?: number;
  /** Has the hero been hit this step? The lateral stance trait reads it; stepRun clears the
   *  flag once after all cards have ticked, so every card observes the same hit (plan U6). */
  hasTakenDamage(): boolean;
  /** Credits gold through the run's gold-bonus rules; economy cards pay out here (plan U16). */
  grantGold(amount: number): void;
  /** Kills recorded for the previous step; economy kill counters read it (plan U16). */
  lastKills(): number;
  /** The hero's current movement speed in px/s, for the idle / roam economy rows (plan U16). */
  heroSpeed(): number;
  /** The run's seeded random source, for reward rolls (kill-interval economy rows). */
  readonly rng: () => number;
}

/** One owned card while it is held or sealed. */
export interface CardState {
  card: Card;
  /** 0 is the first level. */
  level: number;
  source: number;
  /** Seconds until it acts again. */
  wait: number;
  /** Affixes pasted onto this card by cutting candidates; they change how the card plays, never its data. */
  affixes?: readonly Affix[];
  /** Orbit cards: how far the blades have turned, and seconds since the card began. */
  angle?: number;
  clock?: number;
  /** Summon cards: seconds remaining before redeployment, and total redeploy window (R18). */
  redeployLeft?: number;
  redeployTotal?: number;
  /** Economy cards: accumulated fractional gold or kill counter. */
  goldCarry?: number;
  killCarry?: number;
  /** Melee burst cards: cuts still owed inside the current cooldown and seconds until the next one (w_frenzy, plan U3). */
  burstLeft?: number;
  burstWait?: number;
  /** Lateral stance (连射): consecutive no-hit firings, and whether the next firing owes one extra blade (plan U6). */
  streak?: number;
  extraNext?: boolean;
}

/** Advances one card by one fixed step. */
export type Behaviour = (state: CardState, row: Row, world: CardWorld, dt: number) => void;

export type Behaviours = Partial<Record<Template, Behaviour>>;
