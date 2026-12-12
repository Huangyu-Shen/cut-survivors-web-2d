// Frozen cross-party contracts shared between game rules, external AI, render, UI, and audio (plan U1, KTD1).
import type { School } from '../../content';
import type { EnemyInstance } from '../enemies/runtime';
import type { Run } from './run';

/** Active summon entity owned by the hero (or fromCut=true when spawned by BOSS/elite). */
export interface SummonInstance {
  id: number;
  kind: string;
  cardId: string;
  source: number;
  x: number;
  y: number;
  facing: number;
  hp: number;
  maxHp: number;
  radius: number;
  timeLeft: number;
  maxTime: number;
  cooldownLeft: number;
  damage: number;
  fromCut?: boolean;
  /** The BOSS/elite cast that owns this attachment (KTD10). */
  castId?: string;
  /** The caster entity that owns this attachment. */
  casterId?: number;
  /** Spawned by a BOSS's own move (see SummonSpawnRequest.ownMove). */
  ownMove?: boolean;
  /** Hostile attachment behaviour: melee, ranged shooter or immobile turret. */
  archetype?: 'melee' | 'ranged' | 'turret';
  /** Ranged attachment: seconds between shots and the range it keeps. */
  fireRate?: number;
  range?: number;
  /** Melee attachment: seconds until its next contact hit. */
  contactLeft?: number;
  /** Internal state for charge/hop/split summons. */
  phase?: 'idle' | 'charge' | 'hop' | 'recover';
  dirX?: number;
  dirY?: number;
  hopZ?: number;
  splitDone?: boolean;
  /** Move speed in px/s (s_hero inherits a share of the player's speed) (plan U8/U9). */
  speed?: number;
  /** Flat damage reduction per incoming hit (s_hero inherits a share of the player's armour). */
  armor?: number;
  /** Seconds of post-hit invulnerability left; damageSummon ignores hits while above zero. */
  invulnLeft?: number;
  /** Seconds left in the current charge / hop phase. */
  phaseLeft?: number;
  /** Enemies already hit by the current charge, so one rush hurts each enemy once (plan U11). */
  hitIds?: EnemyInstance[];
  /** Card row snapshot at deployment, so the archetype reads the same numbers all its life. */
  row?: Readonly<Record<string, number>>;
  /** A hopper that touched down this step owes one landing shot (consumed in Produce). */
  landed?: boolean;
}

/** Highest incoming hit queued for one summon during a step (KTD7); resolved once in Phase 4. */
export interface PendingSummonHit {
  summon: SummonInstance;
  raw: number;
}

export type PickupKind = 'xp' | 'gold' | 'heal' | 'magnet' | 'bomb';

/** Ground pickup entity collected when entering hero pickup radius or pulled by magnet. */
export interface PickupInstance {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  value: number;
  magnetized?: boolean;
}

/** Persistent ground area/wall zone spawned by area cards or BOSS hazards. */
export interface ActiveZone {
  id: number;
  cardId: string;
  source: number;
  x: number;
  y: number;
  radius: number;
  damage: number;
  tickInterval: number;
  tickLeft: number;
  timeLeft: number;
  /** Remaining enemy projectiles this zone can block (s_wall). */
  blockLeft?: number;
  /** Optional slow / gold-per-hit / shield-break parameters from card row. */
  slow?: number;
  slowFor?: number;
  goldPerHit?: number;
  /** Gold this zone may still drop. */
  purse?: { left: number };
  shieldBreakThreshold?: number;
  fromEnemy?: boolean;
  /** The BOSS/elite cast that owns this zone, so its death can purge all leftovers. */
  castId?: string;
  /** The caster entity that owns this zone (BOSS or elite identity). */
  casterId?: number;
  /** Fan zones only: whole arc angle in radians around (aimX, aimY) (plan U4). */
  arc?: number;
  aimX?: number;
  aimY?: number;
}

export interface CutHistoryEntry {
  cardId: string;
  school: School;
  layerIndex: number;
  levelAtCut: number;
  /** The affix that was pasted and the card it went onto; absent until the player pastes one. */
  affixId?: string;
  targetId?: string;
}

export interface LayerTelemetry {
  layerIndex: number;
  enteredAt: number;
  bossSummonedAt?: number;
  bossClearedAt?: number;
  frenzied?: boolean;
  /** Hidden adjustment at the last evaluation on this floor; for balance reports only. */
  difficultyLevel?: number;
  /** Smoothed struggle reading at that evaluation; for balance reports only. */
  difficultyStrain?: number;
}

export interface DeathSource {
  phase: string;
  kind: string;
  sourceId?: string;
}

export interface RunTelemetry {
  levelUps: number;
  cutsHistory: CutHistoryEntry[];
  layerStats: LayerTelemetry[];
  damageTaken: number;
  /** HP lost per hit kind; `enemy_shot` is ordinary ranged enemies only (KTD12). */
  damageByKind: Record<string, number>;
  lastHitSource: DeathSource | null;
}

/** Highest incoming hit queued during one fixed simulation step (KTD2 / KTD3). */
export interface PendingHeroHit {
  raw: number;
  source: number;
  kind: string;
  sourceId?: string;
}

/** Hook fired when the hero actually loses HP (after shield and dodge); used by w_retaliate. */
export type HeroDamageHook = (run: Run, hpLost: number, source: PendingHeroHit) => void;

/** Hook fired when a hit eats into the hero's shield, with the absolute before/after values;
 *  used by p_shieldbreak. Symmetric to HeroDamageHook (plan U5/KTD5). */
export type HeroShieldHook = (run: Run, shieldBefore: number, shieldAfter: number, source: PendingHeroHit) => void;
