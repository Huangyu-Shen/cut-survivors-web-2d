// The only place damage is worked out (plan KTD3). Formulas: numeric baseline §2.

/** Limits from data/constants.json, passed in by the caller. */
export interface CombatRules {
  armorPenCap: number;
  invulnSeconds: number;
}

/** What one hit on an enemy did. effective + overkill = dealt. */
export interface EnemyHit {
  dealt: number;
  effective: number;
  overkill: number;
  killed: boolean;
}

/**
 * One hit on an enemy. raw already holds might and critical bonuses; penSources
 * are the armour penetration shares that apply to this hit, added and capped.
 *
 * @example
 * hitEnemy(8, 7, [0.35], 100, rules).dealt; // 3
 */
export function hitEnemy(raw: number, armor: number, penSources: readonly number[], hp: number, rules: CombatRules): EnemyHit {
  let pen = 0;
  for (const share of penSources) pen += share;
  const left = Math.max(0, armor * (1 - Math.min(pen, rules.armorPenCap)));
  const dealt = Math.max(1, Math.round(raw - left));
  const effective = Math.min(dealt, Math.max(0, hp));
  return { dealt, effective, overkill: dealt - effective, killed: dealt >= hp };
}

/** The player's defences. hurt* fields collect the hits of the current step. */
export interface Guard {
  hp: number;
  shield: number;
  armor: number;
  /** Added to 1 and multiplied on damage taken; negative reduces it. */
  takenModifier: number;
  /** Chance to dodge, 0 to 1. */
  dodge: number;
  /** The time until which hits do nothing. */
  safeUntil: number;
  hurtRaw: number;
  hurtSource: number;
}

/** What the step's hits did to the player. */
export type PlayerHit =
  | { outcome: 'none' | 'dodged' }
  | { outcome: 'hurt'; source: number; absorbed: number; lost: number };

/** Offers one hit to this step. Only the strongest hit of a step counts. */
export function queueHit(guard: Guard, raw: number, source: number): void {
  if (raw > guard.hurtRaw) {
    guard.hurtRaw = raw;
    guard.hurtSource = source;
  }
}

/**
 * Applies the step's strongest hit: invulnerability, dodge, armour, modifier,
 * shield, then life. Call once at the end of every fixed step.
 *
 * @example
 * queueHit(guard, 10, ENEMY);
 * const result = resolveHits(guard, now, rng, rules);
 */
export function resolveHits(guard: Guard, now: number, rng: () => number, rules: CombatRules): PlayerHit {
  const raw = guard.hurtRaw, source = guard.hurtSource;
  guard.hurtRaw = 0;
  if (raw <= 0 || now < guard.safeUntil) return { outcome: 'none' };
  guard.safeUntil = now + rules.invulnSeconds;
  if (guard.dodge > 0 && rng() < guard.dodge) return { outcome: 'dodged' };
  const damage = Math.max(1, Math.floor((raw - guard.armor) * (1 + guard.takenModifier)));
  const absorbed = Math.min(guard.shield, damage);
  const lost = Math.min(guard.hp, damage - absorbed);
  guard.shield -= absorbed;
  guard.hp -= lost;
  return { outcome: 'hurt', source, absorbed, lost };
}
