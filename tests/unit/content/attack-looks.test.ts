// Area F U14 hard guard: every attack card resolves to one registered geometry
// look, colours stay on the hero side of the palette, and source slots resolve
// through held/sealed card states — a missing or mistyped row fails here.
import { describe, expect, it } from 'vitest';
import {
  ATTACK_FORMS, ATTACK_IMPACTS, ATTACK_MARK_CAP, ATTACK_TRAILS, PALETTE, TRAIL_TUNING,
  allCards, attackLook, checkLookCards, readAttackLooks, type AttackLook, type Card,
} from '../../../src/content';

const cards = allCards();
const attacks = cards.filter(card => card.slot === 'attack');
const ENEMY_HEX = new Set(['ink', 'ink-violet', 'deep-indigo', 'plum', 'magenta', 'charcoal', 'slate'].map(name => PALETTE[name]!));

function lookOf(id: string): AttackLook {
  const card = cards.find(entry => entry.id === id);
  if (!card) throw new Error(`data is missing card "${id}"`);
  return attackLook(card);
}

describe('attack looks table', () => {
  it('resolves every attack card to a complete, palette-safe look', () => {
    expect(attacks.length).toBeGreaterThan(0);
    for (const card of attacks) {
      const look = attackLook(card);
      expect(ATTACK_FORMS, card.id).toContain(look.form);
      expect(ATTACK_TRAILS, card.id).toContain(look.trail);
      expect(ATTACK_IMPACTS, card.id).toContain(look.impact);
      expect(Object.values(PALETTE), card.id).toContain(look.color);
      expect(ENEMY_HEX.has(look.color), `${card.id} borrows an enemy paper`).toBe(false);
      expect(look.spin, card.id).toBeGreaterThanOrEqual(0);
      expect(look.scale, card.id).toBeGreaterThan(0);
    }
  });

  it('uses every form so no baked geometry is dead weight', () => {
    const used = new Set(attacks.map(card => attackLook(card).form));
    for (const form of ATTACK_FORMS) expect(used, `form ${form} is unused`).toContain(form);
  });

  it('gives the reworked skills their promised forms and impacts', () => {
    expect(lookOf('w_fireball')).toMatchObject({ form: 'fireball', color: PALETTE.orange, trail: 'ember', impact: 'blast' });
    expect(lookOf('w_boomerang')).toMatchObject({ form: 'crescent', spin: 16 });
    expect(lookOf('w_verdict')).toMatchObject({ form: 'sword', color: PALETTE.red, impact: 'slash' });
    expect(lookOf('w_strike')).toMatchObject({ impact: 'strike' });
  });

  it('keeps the summon shots on their own card papers', () => {
    const seen = new Set<string>();
    for (const card of attacks.filter(entry => entry.school === 'summon')) seen.add(attackLook(card).color);
    expect(seen.size).toBeGreaterThan(1);
  });

  it('resolves source slots through held and sealed card states alike', () => {
    const source = (card: Card, slot: number) => ({ source: slot, card });
    const held = cards.find(card => card.id === 'w_fireball')!;
    const sealed = cards.find(card => card.id === 'w_boomerang')!;
    const map = readAttackLooks([source(held, 1), source(sealed, 4)]);
    expect(map.get(1)?.form).toBe('fireball');
    expect(map.get(4)?.form).toBe('crescent');
    expect(map.size).toBe(2);
    // Reusing the map clears stale slots instead of leaking them across frames.
    readAttackLooks([source(sealed, 4)], map);
    expect(map.has(1)).toBe(false);
    expect(map.get(4)?.color).toBe(PALETTE.gold);
  });

  it('rejects a look row for a card outside the book', () => {
    const book = new Map(cards.map(card => [card.id, card]));
    expect(() => checkLookCards({ cards: { w_typo: {} } }, book)).toThrow(/unknown card w_typo/);
    expect(() => checkLookCards({ cards: { w_fireball: {} } }, book)).not.toThrow();
  });

  it('keeps the trail pool and mark layer bounded by data', () => {
    expect(TRAIL_TUNING.capacity).toBeGreaterThan(0);
    expect(TRAIL_TUNING.life).toBeGreaterThan(0);
    expect(TRAIL_TUNING.size).toBeGreaterThan(0);
    expect(ATTACK_MARK_CAP).toBeGreaterThan(0);
  });
});
