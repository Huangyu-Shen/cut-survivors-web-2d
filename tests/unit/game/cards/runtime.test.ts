// Integration: stepRunCards drives owned card behaviours each frame,
// routes shoot() calls into a pendingShots batch.
import { describe, expect, it } from 'vitest';
import { allCards } from '../../../../src/content';
import { createRun } from '../../../../src/game/world/run';
import { buildCardStates, stepRunCards, addOwnedCard } from '../../../../src/game/cards/runtime';
import type { CardWorld, Point, Shot } from '../../../../src/game/cards';

function world(enemy: Point | null): { world: CardWorld; shots: Shot[] } {
  const shots: Shot[] = [];
  const world: CardWorld = {
    hero: { x: 0, y: 0, faceX: 1, faceY: 0 },
    nearest: (from, range) => {
      if (!enemy) return null;
      const d = Math.hypot(enemy.x - from.x, enemy.y - from.y);
      return d > range ? null : enemy;
    },
    shoot: s => shots.push(s),
    zone: () => {},
    summon: () => {},
    summonRoom: () => 0,
    hasTakenDamage: () => false,
    grantGold: () => {}, lastKills: () => 0, heroSpeed: () => 0, rng: () => 0,
  };
  return { world, shots };
}

const cards = allCards();
const projectileCard = cards.find(c => c.template === 'projectile')!; // e.g. w_dart
const meleeCard = cards.find(c => c.template === 'melee')!; // w_fist
const areaCard = cards.find(c => c.template === 'area')!; // w_aura or similar
const passiveCard = cards.find(c => c.template === 'passive')!; // p_might

describe('card runtime', () => {
  it('drives a projectile card — finds enemy and fires within cooldown', () => {
    const run = createRun({ character: {} as any, layers: [], seed: 1, xpCurve: [] });
    run.cards.owned = [projectileCard.id];
    const states = buildCardStates(run.cards.owned, cards);
    const { world: w, shots } = world({ x: 200, y: 0 });
    // Single step: wait starts at 0 so first call always fires (cooldown gate passes).
    stepRunCards(run, states, w, 1 / 60, shots);
    expect(shots.length).toBeGreaterThan(0);
    expect(shots[0]!.x).toBe(0);
    expect(shots[0]!.y).toBe(0);
    expect(shots[0]!.damage).toBe(projectileCard.levels[0]!.damage);
  });

  it('drives a melee card — shoot with speed 0 at hero face direction', () => {
    const run = createRun({ character: {} as any, layers: [], seed: 2, xpCurve: [] });
    run.cards.owned = [meleeCard.id];
    const states = buildCardStates(run.cards.owned, cards);
    const { world: w, shots } = world({ x: 200, y: 0 });
    stepRunCards(run, states, w, 1 / 60, shots);
    expect(shots.length).toBeGreaterThan(0);
    const meleeShot = shots.find(s => s.speed === 0 && s.range === meleeCard.levels[0]!.radius);
    expect(meleeShot).toBeDefined();
  });

  it('passive cards are skipped (no shot emission)', () => {
    const run = createRun({ character: {} as any, layers: [], seed: 3, xpCurve: [] });
    run.cards.owned = [passiveCard.id];
    const states = buildCardStates(run.cards.owned, cards);
    const { world: w, shots } = world({ x: 200, y: 0 });
    stepRunCards(run, states, w, 1 / 60, shots);
    expect(shots).toEqual([]);
  });

  it('a sealed card the hero already held keeps firing (product decision: cut cards stay in effect)', () => {
    const run = createRun({ character: {} as any, layers: [], seed: 4, xpCurve: [] });
    run.cards.owned = [projectileCard.id];
    const states = buildCardStates(run.cards.owned, cards);
    run.cards.owned = [];
    run.cards.sealed = [projectileCard.id];
    const { world: w, shots } = world({ x: 200, y: 0 });
    stepRunCards(run, states, w, 1 / 60, shots);
    expect(shots.length).toBeGreaterThan(0);
  });

  it('no enemy in range → projectile waits (0 shots)', () => {
    const run = createRun({ character: {} as any, layers: [], seed: 5, xpCurve: [] });
    run.cards.owned = [projectileCard.id];
    const states = buildCardStates(run.cards.owned, cards);
    const { world: w, shots } = world(null); // no enemy
    stepRunCards(run, states, w, 1 / 60, shots);
    expect(shots).toEqual([]);
  });

  it('addOwnedCard adds card state if not already owned', () => {
    const run = createRun({ character: {} as any, layers: [], seed: 6, xpCurve: [] });
    const states: any[] = [];
    addOwnedCard(run, projectileCard.id, cards, states);
    addOwnedCard(run, projectileCard.id, cards, states); // duplicate — no-op
    expect(run.cards.owned).toEqual([projectileCard.id]);
    expect(states.length).toBe(1);
    expect(states[0]!.source).toBe(0); // default source = states.length
    expect(states[0]!.card.id).toBe(projectileCard.id);
  });

  it('stepRunCards clears pendingShots before firing each step (owns production lifecycle)', () => {
    const run = createRun({ character: {} as any, layers: [], seed: 7, xpCurve: [] });
    run.cards.owned = [projectileCard.id];
    const states = buildCardStates(run.cards.owned, cards);
    const { world: w, shots } = world({ x: 200, y: 0 });
    // Pre-populate with stale shots — stepRunCards must wipe these.
    shots.push({ x: -99, y: -99, vx: 0, vy: 0, speed: 0, damage: 0, radius: 0, life: 0 });
    stepRunCards(run, states, w, 1 / 60, shots);
    // Only this step's shots should remain — no stale carryover.
    expect(shots.every(s => s.x === 0 && s.y === 0)).toBe(true);
  });
});

describe('buildCardStates', () => {
  it('skips ids not in cards table', () => {
    const states = buildCardStates(['not_a_real_id'], cards);
    expect(states).toEqual([]);
  });
  it('keeps existing ordering (owned array → states array)', () => {
    const ordered = [projectileCard, meleeCard, passiveCard].map(c => c.id);
    const states = buildCardStates(ordered, cards);
    expect(states.map(s => s.card.id)).toEqual(ordered);
    expect(states.map(s => s.source)).toEqual([0, 1, 2]);
  });
});
