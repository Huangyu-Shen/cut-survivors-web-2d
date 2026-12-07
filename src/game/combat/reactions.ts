// Shared hit reactions (plan U5/KTD5). createRun installs these as the default
// onHeroHpDamage / onHeroShieldDamage hooks. A ready reaction card fires an instant
// burst centred on the hero, settled through launch right away: Phase-4 shots cannot
// ride pendingShots, which stepRunCards clears at the top of the next step (BF4).
// reactionOf is data-driven — trigger templates answer real HP loss, rows carrying a
// shieldBreakThreshold answer the shield crossing that absolute value — so a new
// "hit-triggered" card only needs its data declared, never a card-id branch.
// Serves R6, R10, F4.
import type { Card, Row } from '../../content';
import { makeShooter, resolveRow, resonanceStacks, type Bonuses, type CardState, type Shot } from '../cards';
import type { Run } from '../world/run';
import { launch } from './bullets';

export type ReactionKind = 'hpLoss' | 'shieldBreak';

/** Which hit event a card answers, read from its template and row fields (never its id). */
export function reactionOf(card: Card, row: Row): ReactionKind | null {
  if (card.template === 'trigger') return 'hpLoss';
  if (row.shieldBreakThreshold !== undefined) return 'shieldBreak';
  return null;
}

/**
 * The instant burst a ready reaction card fires. Pure: it builds the scaled Shot and
 * hands it back, so the run dispatcher settles it through launch and the effect check
 * can assert it without a real run (plan U5).
 */
export function reactionShot(
  state: CardState, bonus: Bonuses, stacks: number,
  rng: () => number, critBase: number, x: number, y: number,
): Shot {
  const row = resolveRow(state, bonus);
  const shots: Shot[] = [];
  makeShooter(state, bonus, stacks, rng, critBase, shots)({
    x, y, dx: 0, dy: 0,
    speed: 0, range: row.radius!, damage: row.damage!,
    pierce: 0, homing: false, source: state.source,
  });
  return shots[0]!;
}

/** Fires every ready card that answers `kind`; `gate` adds the event-specific condition. */
function dispatch(run: Run, kind: ReactionKind, gate?: (row: Row) => boolean): void {
  const bonus = run.bonuses;
  const critBase = run.bulletTuning?.critBase ?? 1;
  for (const state of run.cardStates) {
    const row = resolveRow(state, bonus);
    if (reactionOf(state.card, row) !== kind) continue;
    if (state.wait > 0) continue;
    if (gate && !gate(row)) continue;
    const stacks = resonanceStacks(run.cardStates, bonus, state.card.school);
    const shot = reactionShot(state, bonus, stacks, run.rng, critBase, run.player.x, run.player.y);
    launch(run, run.field, [shot]);
    state.wait = row.cooldown!;
  }
}

/** Default onHeroHpDamage: every ready trigger card retaliates for real HP loss. */
export const hpReaction = (run: Run): void => dispatch(run, 'hpLoss');

/** Default onHeroShieldDamage: a shield-break card fires only when the shield crosses its
 *  absolute threshold downward (before > threshold && after <= threshold); holding 0 shield
 *  never triggers it, because the hook only runs when a hit actually eats shield. */
export const shieldReaction = (run: Run, before: number, after: number): void =>
  dispatch(run, 'shieldBreak', row => before > row.shieldBreakThreshold! && after <= row.shieldBreakThreshold!);