// Cut cards become BOSS attacks (rules: a cut card goes to the BOSS). Each card is compiled
// once into a tagged CutAction; the executor settles that action, so no game code branches on
// a card id (KTD6). A repeat of the same prototype is weaker (decay), never more numerous.
import type { BossBlock, CutMoveTuning, DebuffField, TriggerField } from '../../content';
import type { HazardShapeData } from '../combat/hazard';
import type { BossMove } from './boss1';

/** The four schema keys that identify a debuff family; kept local so game imports no content values. */
const DEBUFF_KEYS = ['slowDebuff', 'vulnerableDebuff', 'attackSlowDebuff', 'pullDebuff'] as const;
/** The five trigger-condition keys; same reason. */
const TRIGGER_KEYS = ['counterOnDamage', 'punishStillFor', 'punishMoveFor', 'wagerKills', 'chestOffset'] as const;

interface Point { x: number; y: number }

/** Anything the BOSS can learn: an affix the player took (or, in older data, a whole card). */
export interface CutSource { id: string; boss: BossBlock }

/** The seven executable cut prototypes. */
export type CutAction =
  | { kind: 'projectile'; count: number; fanStep: number; speed: number; range: number; radius: number; damage: number; pierce: number }
  | { kind: 'dash'; count: number; distance: number; speed: number; halfWidth: number; damage: number }
  | { kind: 'burst'; count: number; radius: number; damage: number }
  | { kind: 'zone'; count: number; radius: number; damage: number; duration: number; tickInterval: number }
  | { kind: 'debuff'; field: DebuffField; amount: number; duration: number; radius: number; damage: number; chip?: boolean }
  | {
    kind: 'trigger'; condition: TriggerField; duration: number; radius: number;
    threshold: number; damage: number; bountyMin: number; bountyMax: number;
    chestOffset: number; chestRadius: number; bountyGold: number; cutBounty: number;
    /** A small warned hit on the hero's spot, so a window card is never only a rule change. */
    strike: number;
  }
  | {
    kind: 'summon'; archetype: 'melee' | 'ranged' | 'turret'; count: number;
    hp: number; damage: number; speed: number; life: number; fireRate: number; range: number;
  };

/** How a caster (BOSS or elite) scales the same compiled cut data. */
export interface CastProfile {
  /** Damage, debuff amplitude, attachment HP/damage and geometry scale. */
  scale: number;
  maxShots: number;
  maxZones: number;
  maxSummons: number;
  /** Longest charge of a compiled dash; absent means only the tuning line cap applies. */
  maxDashDistance?: number;
  /** Whether trigger windows may pay gold/bounty; elites only preview (AS2). */
  payouts: boolean;
}

/** One compiled cut: the BOSS/elite schedule plus the action to settle on warning expiry. */
export interface CutCast {
  id: string;
  cardId: string;
  /** Warning seconds, never shortened by a profile. */
  warning: number;
  cooldown: number;
  /** Decay multiplier baked into damage and amplitudes, kept for bounty math. */
  weaken: number;
  /** Bounty this card pays when its caster BOSS dies. */
  cutBounty: number;
  action: CutAction;
}

/** A BOSS-cut move: its warning preview plus the compiled cast for the executor. */
export type CutMove = BossMove & { cast: CutCast };

const num = (v: number | undefined, fallback: number): number => (v !== undefined && Number.isFinite(v) && v > 0 ? v : fallback);
const countOf = (v: number | undefined, fallback = 1): number => Math.max(1, Math.round(num(v, fallback)));

/** The BOSS profile: no scaling, caps straight from the cut tuning, full payouts. */
export function bossProfile(tune: CutMoveTuning): CastProfile {
  return { scale: 1, maxShots: tune.caps.shotsPerCast, maxZones: tune.caps.zonesPerCast, maxSummons: tune.caps.summonsPerCast, payouts: true };
}

function compileDebuff(card: CutSource, tune: CutMoveTuning, weaken: number, scale: number): CutAction {
  const p = card.boss.params;
  const field = DEBUFF_KEYS.find(key => key in p)!;
  return {
    kind: 'debuff', field,
    amount: (p[field] ?? 0) * weaken * scale,
    duration: num(p.duration, 0),
    radius: num(p.radius, 0) * scale,
    // Some debuff cuts also hit on landing (KTD7); the same prototype decay applies.
    damage: num(p.damage, tune.debuffDamage) * weaken * scale,
    // Damage the card never had is only a scratch: it must not veto the cast for want of a safe spot.
    chip: p.damage === undefined,
  };
}

function compileTrigger(card: CutSource, tune: CutMoveTuning, weaken: number, scale: number, payouts: boolean): CutAction {
  const p = card.boss.params;
  const condition = TRIGGER_KEYS.find(key => key in p)!;
  const pay = payouts ? 1 : 0;
  return {
    kind: 'trigger', condition,
    // A counter card already hurts whoever attacks, and a strike would only eat that counter
    // inside the hero's hit grace.
    strike: condition === 'counterOnDamage' ? 0 : tune.debuffDamage * weaken * scale,
    duration: num(p.duration, 0),
    radius: num(p.radius, 0) * scale,
    threshold: condition === 'counterOnDamage' ? 1 : condition === 'chestOffset' ? 1 : num(p[condition], 1),
    damage: num(p.damage ?? p.punishDamage, 0) * weaken * scale,
    bountyMin: Math.floor(num(p.bountyMin, 0) * weaken * scale * pay),
    bountyMax: Math.floor(num(p.bountyMax, 0) * weaken * scale * pay),
    chestOffset: num(p.chestOffset, 0) * scale,
    chestRadius: num(p.chestRadius, 0) * scale,
    bountyGold: Math.floor(num(p.bountyGold, 0) * weaken * scale * pay),
    cutBounty: Math.floor(num(p.cutBounty, 0) * weaken * scale * pay),
  };
}

/** Count of shapes a profile allows: scale first, then the BOSS/elite cap. */
function scaledCount(count: number, scale: number, cap: number): number {
  return Math.min(Math.max(1, Math.ceil(count * scale)), cap);
}

function compileAction(card: CutSource, tune: CutMoveTuning, weaken: number, profile: CastProfile): CutAction {
  const p = card.boss.params;
  const scale = profile.scale;
  const count = countOf(p.count);
  switch (card.boss.prototype) {
    case 'projectile': {
      const n = scaledCount(count, scale, profile.maxShots);
      const speed = num(p.speed, tune.defaultRange);
      const range = Math.min(tune.lineMax, Math.max(tune.minShotRange, num(speed * num(p.life, 1), tune.defaultRange)));
      const spread = p.spread !== undefined ? p.spread : tune.fanStep * Math.max(0, n - 1);
      return {
        kind: 'projectile', count: n,
        fanStep: n > 1 ? spread / (n - 1) : 0,
        speed, range, radius: tune.shotRadius,
        damage: num(p.damage, 0) * weaken * scale,
        pierce: Math.max(0, Math.round(p.pierce ?? 0)),
      };
    }
    case 'dash': {
      const reach = num(p.range, tune.defaultRange) * scale;
      return {
        kind: 'dash', count: scaledCount(count, scale, count),
        distance: Math.min(tune.lineMax, reach, profile.maxDashDistance ?? Infinity),
        speed: Math.min(tune.dashSpeed, num(p.speed, tune.dashSpeed)),
        halfWidth: tune.dashHalfWidth * scale,
        damage: num(p.damage, 0) * weaken * scale,
      };
    }
    case 'aoe': {
      const n = scaledCount(count, scale, profile.maxZones);
      const duration = num(p.duration, 0);
      const radius = num(p.radius, tune.defaultRadius) * scale;
      if (duration >= tune.persistThreshold) {
        return {
          kind: 'zone', count: n, radius,
          damage: num(p.damage, 0) * weaken * scale,
          duration: Math.min(duration, tune.caps.maxZoneSeconds),
          tickInterval: tune.zoneTick,
        };
      }
      return { kind: 'burst', count: n, radius, damage: num(p.damage, 0) * weaken * scale };
    }
    case 'zone': {
      return {
        kind: 'zone', count: scaledCount(count, scale, profile.maxZones),
        radius: num(p.radius, tune.defaultRadius) * scale,
        damage: num(p.damage, 0) * weaken * scale,
        duration: Math.min(num(p.duration, 0), tune.caps.maxZoneSeconds),
        tickInterval: tune.zoneTick,
      };
    }
    case 'debuff': return compileDebuff(card, tune, weaken, scale);
    case 'trigger': return compileTrigger(card, tune, weaken, scale, profile.payouts);
    case 'summon': {
      const hasShot = p.fireRate !== undefined;
      const hasSpeed = p.speed !== undefined;
      return {
        kind: 'summon',
        archetype: hasShot ? 'ranged' : hasSpeed ? 'melee' : 'turret',
        count: scaledCount(count, scale, profile.maxSummons),
        hp: num(p.hp, 0) * weaken * scale,
        damage: num(p.damage, 0) * weaken * scale,
        speed: Math.min(num(p.speed, 0), tune.caps.summonSpeed),
        life: num(p.duration, 0),
        fireRate: num(p.fireRate, 0),
        range: num(p.range, 0),
      };
    }
  }
}

/** Compiles the sealed cards into executable cuts, in cut order, capped by the profile. */
export function buildCutActions(
  sealed: readonly string[],
  table: readonly CutSource[],
  tune: CutMoveTuning,
  profile: CastProfile = bossProfile(tune),
  maxCuts = tune.maxCuts,
): CutCast[] {
  const seen = new Map<string, number>();
  const out: CutCast[] = [];
  for (const id of sealed.slice(0, maxCuts)) {
    const card = table.find(c => c.id === id);
    if (!card) continue;
    const before = seen.get(card.boss.prototype) ?? 0;
    seen.set(card.boss.prototype, before + 1);
    const weaken = Math.max(tune.decayFloor, tune.decay ** before);
    const action = compileAction(card, tune, weaken, profile);
    out.push({
      id: `cut:${card.id}`,
      cardId: card.id,
      warning: card.boss.params.warning!,
      cooldown: card.boss.params.cooldown!,
      weaken,
      cutBounty: action.kind === 'trigger' ? action.cutBounty : 0,
      action,
    });
  }
  return out;
}

/**
 * Offset of shot `i` in a fan, in fan steps. One shot always sits on the aim line: an even
 * fan leans to one side instead of leaving a hole where the hero stands.
 */
export const fanOffset = (i: number, count: number): number => i - Math.floor((count - 1) / 2);

/** The hero as the aim sees him: how fast he walks and how big he is. */
export interface Dodger { speed: number; radius: number }

/**
 * Follows the hero until the cast locks: aimed lines turn with him, placed circles slide with
 * him, and shapes anchored on the caster stay put. It locks while walking out of the shape is
 * still possible, so following never makes a hit certain. Draws nothing from the rng.
 */
export function retargetCut(
  cast: CutCast, tune: CutMoveTuning, hazards: HazardShapeData[], origin: Point,
  from: Point, to: Point, rest: number, dodger: Dodger, bodyRadius = 0,
): boolean {
  const a = cast.action;
  if (a.kind === 'summon') return false;
  // A window or debuff circle stays where it was drawn; only its small strike follows.
  const moving = a.kind === 'trigger' || (a.kind === 'debuff' && a.chip) ? hazards.slice(1) : hazards;
  const half = Math.max(0, ...moving.map(h => (h.shape === 'line' ? h.halfWidth : h.shape === 'circle' ? h.radius : 0)));
  if (rest <= (half + dodger.radius) / Math.max(1, dodger.speed) + tune.aimLockMargin) return false;
  if (a.kind === 'projectile' || a.kind === 'dash') {
    hazards.splice(0, hazards.length, ...cutHazards(cast, tune, origin, to, () => 0, bodyRadius));
    return true;
  }
  for (const h of moving) {
    if (h.shape !== 'circle') continue;
    h.cx += to.x - from.x;
    h.cy += to.y - from.y;
  }
  return true;
}

/** The warning geometry of a compiled cut at cast time. Never a generic fallback circle.
 *  `bodyRadius` widens a dash corridor to the caster's real body, matching the hit test (KTD11). */
export function cutHazards(cast: CutCast, tune: CutMoveTuning, origin: Point, target: Point, rng: () => number, bodyRadius = 0): HazardShapeData[] {
  const a = cast.action;
  const toward = Math.atan2(target.y - origin.y, target.x - origin.x);
  const scattered = (center: Point, count: number, radius: number): HazardShapeData[] => Array.from({ length: count }, (_, i): HazardShapeData => {
    const angle = rng() * Math.PI * 2, distance = i === 0 ? 0 : rng() * tune.scatter;
    return { shape: 'circle', cx: center.x + Math.cos(angle) * distance, cy: center.y + Math.sin(angle) * distance, radius };
  });
  const line = (angle: number, length: number, halfWidth: number): HazardShapeData => ({
    shape: 'line', x1: origin.x, y1: origin.y, x2: origin.x + Math.cos(angle) * length, y2: origin.y + Math.sin(angle) * length, halfWidth,
  });
  switch (a.kind) {
    case 'projectile': return Array.from({ length: a.count }, (_, i) => line(toward + fanOffset(i, a.count) * a.fanStep, a.range, tune.lineHalfWidth));
    case 'dash': return [line(toward, a.distance, Math.max(a.halfWidth, bodyRadius))];
    case 'burst':
    case 'zone': return scattered(target, a.count, a.radius);
    // A debuff too wide to walk out of keeps its scratch on a small circle that can be.
    case 'debuff': return [
      { shape: 'circle', cx: target.x, cy: target.y, radius: a.radius },
      ...(a.chip ? [{ shape: 'circle' as const, cx: target.x, cy: target.y, radius: tune.defaultRadius }] : []),
    ];
    // The window around the caster, then the strike on the hero's spot.
    case 'trigger': return [
      { shape: 'circle', cx: origin.x, cy: origin.y, radius: a.radius },
      { shape: 'circle', cx: target.x, cy: target.y, radius: tune.defaultRadius },
    ];
    case 'summon': return scattered(origin, a.count, tune.defaultRadius);
  }
}

/** Damage a cast shows on its warning, or undefined when the action does not deal direct damage. */
export function warningDamage(action: CutAction): number | undefined {
  switch (action.kind) {
    case 'projectile': return action.damage;
    case 'dash': return action.damage;
    case 'burst': return action.damage;
    case 'zone': return action.damage;
    case 'trigger': return action.damage;
    case 'debuff': return action.damage > 0 ? action.damage : undefined;
    case 'summon': return undefined;
  }
}

/** The BOSS's cut moves, in cut order, with their compiled casts attached for the executor. */
export function cutMoves(sealed: readonly string[], table: readonly CutSource[], tune: CutMoveTuning): CutMove[] {
  return buildCutActions(sealed, table, tune).map(cast => ({
    id: cast.id,
    warning: cast.warning,
    cooldown: cast.cooldown,
    damage: warningDamage(cast.action),
    cast,
    hazards: (cx, cy, rng, target, bodyRadius) => cutHazards(cast, tune, { x: cx, y: cy }, target, rng, bodyRadius),
  }));
}
