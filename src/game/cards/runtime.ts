import type { Card, Row } from '../../content';
import { BEHAVIOURS, type CardState, type CardWorld, type Shot } from './index';
import type { Run } from '../world/run';
import { bindSource } from '../combat/record';
import { enqueueSpawn } from '../combat/spawns';
import { summonRequests } from '../summons/deploy';
import { ringPoints, summonRoom } from '../summons/credits';
import { currentBonuses, shotDamage, type Bonuses } from './bonuses';
import { heroAttackClockScale } from '../combat/debuffs';
import { applyAffixes } from './affixes';

/**
 * The card row with the passive count / radius / range shares applied.
 * Shared by the per-frame behaviours and the hit-reaction dispatcher (plan U5),
 * so a reaction burst reads exactly the same numbers the card would fire.
 */
export function resolveRow(state: CardState, bonus: Bonuses): Row {
  let row = applyAffixes(state.card.levels[state.level]!, state.affixes);
  if (bonus.count > 0 && state.card.template === 'projectile') row = { ...row, count: row.count! + bonus.count };
  if (bonus.radius > 0 && row.radius !== undefined) row = { ...row, radius: row.radius * (1 + bonus.radius) };
  if (bonus.rangeBonus > 0 && row.range !== undefined) row = { ...row, range: row.range * (1 + bonus.rangeBonus) };
  return row;
}

/** Resonance stacks for one school: duplicates beyond the first, capped by p_resonance. */
export function resonanceStacks(states: readonly CardState[], bonus: Bonuses, school: string): number {
  let duplicates = 0;
  for (const s of states) if (s.card.school === school) duplicates += 1;
  return Math.min(bonus.maxStacks, Math.max(0, duplicates - 1));
}

/**
 * The shoot closure every card fires through: rolls crit, scales damage and speed
 * by the passives, and scales mark burst damage the same way (gold shares never scale).
 * Shared by behaviours and reactions (plan U5); `sink` is where the finished shots land.
 */
export function makeShooter(
  state: CardState, bonus: Bonuses, stacks: number,
  rng: () => number, critBase: number, sink: Shot[],
): (shot: Shot) => void {
  return shot => {
    const crit = bonus.critChance > 0 && rng() < bonus.critChance;
    const damage = shotDamage(shot.damage, state.card.template, bonus, stacks, crit, critBase);
    const out: Shot = { ...shot, damage, speed: shot.speed * (1 + bonus.projSpeed), crit };
    if (shot.hitBurst) out.hitBurst = { radius: shot.hitBurst.radius, damage: shotDamage(shot.hitBurst.damage, state.card.template, bonus, stacks, false, critBase) };
    if (shot.mark) out.mark = { max: shot.mark.max, damage: shotDamage(shot.mark.damage, state.card.template, bonus, stacks, crit, critBase) };
    // A flying shot's burst and burn follow the shot's own damage passives; the
    // burn lifetime stretches with p_duration like a ground zone (U17).
    if (shot.burst) {
      out.burst = {
        radius: shot.burst.radius,
        damage: shotDamage(shot.burst.damage, state.card.template, bonus, stacks, false, critBase),
        burn: shot.burst.burn
          ? {
            damage: shotDamage(shot.burst.burn.damage, state.card.template, bonus, stacks, false, critBase),
            duration: shot.burst.burn.duration * (1 + bonus.durationBonus),
            tick: shot.burst.burn.tick,
          }
          : undefined,
      };
    }
    sink.push(out);
  };
}

/**
 * Builds runtime CardStates from owned card ids. The caller passes a
 * pre-built cards table (typically allCards() from content) so this module
 * never imports content values directly — architecture boundary.
 *
 * Called at deck-build time (createRun) and whenever the run gains a new
 * owned card at level-up (merchant / offer pick).
 *
 * Sealed cards stay in Run.cards.sealed and, if the hero held them, in CardStates,
 * where they keep working without taking a slot.
 */
export function buildCardStates(owned: readonly string[], cards: readonly Card[]): CardState[] {
  const out: CardState[] = [];
  for (let i = 0; i < owned.length; i++) {
    const card = cards.find(c => c.id === owned[i]!);
    if (!card) continue;
    out.push({ card, level: 0, source: i, wait: 0 });
  }
  return out;
}

/**
 * Advances every owned-unsealed card by dt seconds. A CardWorld adapter from
 * the run context decides what behaviour can actually see; the caller routes
 * pendingShots into combat after all cards have ticked this step.
 *
 * Every template now has its real per-frame behaviour: projectile/melee/area/
 * summon/orbit/trigger/economy; passive row values are read directly by Run
 * stats and are never ticked here.
 */
export function stepRunCards(
  run: Run,
  states: CardState[],
  world: CardWorld,
  dt: number,
  pendingShots: Shot[],
): void {
  // We own the production lifecycle: clear last step's shots before firing.
  pendingShots.length = 0;
  const bonus = currentBonuses(run, states);
  const critBase = run.bulletTuning?.critBase ?? 1;
  run.bonuses = bonus;
  // A sealed card the hero already held keeps its state and keeps working; it only stops taking a slot.
  for (const state of states) {
    // The starting weapon is wrapped by the stance trait; every other card uses its template (plan U6).
    // The wrapping behaviour is built once at run creation from the data-driven trait tuning (Area E U5).
    const traitBehaviour = state.card.id === run.startingWeapon ? run.traitBehaviour : undefined;
    const behaviour = traitBehaviour ?? BEHAVIOURS[state.card.template];
    if (!behaviour) continue;
    if (state.card.template === 'passive') continue;
    // Passives: a shorter cooldown runs the card's clock faster; more count, radius and range change the row it reads.
    const row = resolveRow(state, bonus);
    const stacks = resonanceStacks(states, bonus, state.card.school);
    const capturedWorld: CardWorld = {
      ...world,
      defaultSpread: world.defaultSpread ?? run.bulletTuning?.spread,
      shoot: makeShooter(state, bonus, stacks, run.rng, critBase, pendingShots),
      zone: spec => {
        // Zone damage is baked once (no per-tick crit); duration stretches with p_duration (plan U4/KTD3).
        enqueueSpawn(run, {
          kind: 'zone', owner: 'hero',
          cardId: state.card.id, source: state.source,
          x: spec.x, y: spec.y, radius: spec.radius,
          damage: shotDamage(spec.damage, state.card.template, bonus, stacks, false, critBase),
          tickInterval: spec.tickInterval,
          duration: spec.duration * (1 + bonus.durationBonus),
          arc: spec.arc, aimX: spec.aimX, aimY: spec.aimY,
          blockCount: spec.blockCount,
          slow: spec.slow, slowFor: spec.slowFor,
          goldPerHit: spec.goldPerHit, goldCap: spec.goldCap,
          shieldBreakThreshold: spec.shieldBreakThreshold,
        });
      },
      summon: spec => {
        // The run places units on the ring, applies the caps, and lands them in Phase 1 (plan U9).
        for (const request of summonRequests(run, state.card.id, state.source, spec.row, ringPoints(run, spec.count), { damage: spec.damage, splitDone: spec.splitDone })) {
          enqueueSpawn(run, request);
        }
      },
      summonRoom: kind => summonRoom(run, kind),
      summonSeek: run.summonTuning?.seekRadius ?? 0,
    };
    // Economy cards run on raw step time: attack slows never tax income (R10/KTD7).
    // Every other template's clock is slowed by the attackSlow debuff.
    const stepDt = state.card.template === 'economy'
      ? dt
      : dt / (1 - bonus.cooldown) * heroAttackClockScale(run);
    behaviour(state, row, capturedWorld, stepDt);
  }
}

/**
 * Adds a new owned card to the run and appends a runtime CardState, if not
 * already owned. Source index is the next slot (states.length) — callers
 * may pass an explicit slot id if they need to track origin of adds.
 */
export function addOwnedCard(
  run: Run,
  cardId: string,
  cards: readonly Card[],
  states: CardState[],
  slot?: number,
): void {
  if (run.cards.owned.includes(cardId)) return;
  const card = cards.find(c => c.id === cardId);
  if (!card) return;
  run.cards.owned.push(cardId);
  const state: CardState = { card, level: 0, source: slot ?? states.length, wait: 0 };
  states.push(state);
  // Bind the slot to the card id so attribution never depends on state order (plan U7/KTD7).
  bindSource(run.damageRecord, state.source, cardId, run.t);
}
