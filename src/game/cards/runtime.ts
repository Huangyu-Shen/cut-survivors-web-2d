import type { Card } from '../../content';
import { BEHAVIOURS, type CardState, type CardWorld, type Shot } from './index';
import type { Run } from '../world/run';
import { enqueueSpawn } from '../combat/spawns';
import { applyEssenceBonuses, cardBonuses, shotDamage } from './bonuses';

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
 * Currently only projectile/melee/area have real per-frame behaviour; summon/
 * orbit/trigger/economy/passive are placeholders (see src/game/cards/*.ts).
 * Passive row values are read directly by Run stats — never ticked here.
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
  const bonus = applyEssenceBonuses(
    cardBonuses(states, run.bulletTuning?.cooldownCap),
    run.essence,
    run.essenceTuning,
    run.bulletTuning?.cooldownCap,
  );
  const critBase = run.bulletTuning?.critBase ?? 1;
  // Duplicates of one school feed p_resonance; count once per step.
  const schoolCounts = new Map<string, number>();
  for (const state of states) schoolCounts.set(state.card.school, (schoolCounts.get(state.card.school) ?? 0) + 1);
  run.bonuses = bonus;
  // A sealed card the hero already held keeps its state and keeps working; it only stops taking a slot.
  for (const state of states) {
    const behaviour = BEHAVIOURS[state.card.template];
    if (!behaviour) continue;
    if (state.card.template === 'passive') continue;
    // Passives: a shorter cooldown runs the card's clock faster; more count, radius and range change the row it reads.
    let row = state.card.levels[state.level]!;
    if (bonus.count > 0 && state.card.template === 'projectile') row = { ...row, count: row.count! + bonus.count };
    if (bonus.radius > 0 && row.radius !== undefined) row = { ...row, radius: row.radius * (1 + bonus.radius) };
    if (bonus.rangeBonus > 0 && row.range !== undefined) row = { ...row, range: row.range * (1 + bonus.rangeBonus) };
    const stacks = Math.min(bonus.maxStacks, Math.max(0, (schoolCounts.get(state.card.school) ?? 1) - 1));
    const capturedWorld: CardWorld = {
      ...world,
      defaultSpread: world.defaultSpread ?? run.bulletTuning?.spread,
      shoot: shot => {
        // Every shot carries the damage, speed and crit the passives give it.
        const crit = bonus.critChance > 0 && run.rng() < bonus.critChance;
        const damage = shotDamage(shot.damage, state.card.template, bonus, stacks, crit, critBase);
        const out: Shot = { ...shot, damage, speed: shot.speed * (1 + bonus.projSpeed), crit };
        // Mark burst damage scales like the swing itself; gold shares never scale (plan U3, AS6).
        if (shot.mark) out.mark = { max: shot.mark.max, damage: shotDamage(shot.mark.damage, state.card.template, bonus, stacks, crit, critBase) };
        pendingShots.push(out);
      },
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
          goldPerHit: spec.goldPerHit,
          shieldBreakThreshold: spec.shieldBreakThreshold,
        });
      },
    };
    behaviour(state, row, capturedWorld, dt / (1 - bonus.cooldown));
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
  states.push({ card, level: 0, source: slot ?? states.length, wait: 0 });
}
