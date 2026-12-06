// Every playable card, at every level, must visibly do something (R20). A card
// that fails here is not finished: give its template a behaviour, or extend
// CardWorld so the effect can be seen. Never skip a card.
import { describe, expect, it } from 'vitest';
import { ROSTER, allCards, type Card } from '../../../../src/content';
import { BEHAVIOURS, type Behaviours, type CardWorld, type Point, type Shot } from '../../../../src/game/cards';
import pendingFile from '../../../../data/card_pending.json';

/** Cards still without data. Lower this with every batch; never raise it. */
const PENDING_MAX = 85;

/** Plays one level for some seconds against one enemy and returns what happened. */
function play(card: Card, level: number, enemy: Point, behaviours: Behaviours = BEHAVIOURS): Shot[] {
  const behaviour = behaviours[card.template];
  if (!behaviour) throw new Error(`card ${card.id}: template "${card.template}" has no behaviour in src/game/cards`);
  const shots: Shot[] = [];
  const world: CardWorld = {
    hero: { x: 0, y: 0, faceX: 1, faceY: 0 },
    nearest: (from, range) => (Math.hypot(enemy.x - from.x, enemy.y - from.y) <= range ? enemy : null),
    shoot: shot => { shots.push(shot); },
  };
  const state = { card, level, source: 0, wait: 0 };
  for (let i = 0; i < 600; i++) behaviour(state, card.levels[level]!, world, 1 / 60);
  return shots;
}

describe('card pool', () => {
  const cards = allCards();
  it('accounts for every card in the roster exactly once', () => {
    const ids = [...cards.map(c => c.id), ...pendingFile.pending].sort();
    expect(ids).toEqual(ROSTER.map(c => c.id).sort());
  });
  it('only lets the unfinished list shrink', () => {
    expect(pendingFile.pending.length).toBeLessThanOrEqual(PENDING_MAX);
  });
  for (const card of cards) {
    card.levels.forEach((_, level) => {
      it(`${card.id} level ${level + 1} acts against a distant and a touching enemy`, () => {
        expect(play(card, level, { x: 200, y: 0 }).length).toBeGreaterThan(0);
        expect(play(card, level, { x: 0, y: 0 }).length).toBeGreaterThan(0);
      });
    });
  }
  it('fails a card whose behaviour does nothing', () => {
    expect(play(cards[0]!, 0, { x: 200, y: 0 }, { projectile: () => {} })).toHaveLength(0);
  });
});
