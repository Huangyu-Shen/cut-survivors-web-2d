// The render contract for summons (plan U13): each kind maps to a stable paper shape that is
// never the hero's or the BOSS's, and the actors order keeps summons above pickups and below
// elites and the hero.
import { describe, expect, it } from 'vitest';
import { ACTOR_ORDER } from '../../../src/render/stage';
import { summonShape } from '../../../src/render/looks';
import { makeSummon } from '../../../src/render/fx';

const SUMMON_IDS = ['w_drone', 'w_turret', 's_bull', 's_duck', 's_firefly', 's_mistletoe', 's_imp', 's_hopper', 's_boar', 's_hero', 's_cerberus'];

describe('summon looks (U13)', () => {
  it('gives the same kind the same shape every time, never hero or boss', () => {
    for (const id of SUMMON_IDS) {
      expect(summonShape(id)).toBe(summonShape(id));
      expect(['hero', 'boss']).not.toContain(summonShape(id));
    }
  });

  it('spreads 11 summon kinds over at least three distinct shapes', () => {
    expect(new Set(SUMMON_IDS.map(summonShape)).size).toBeGreaterThanOrEqual(3);
  });

  it('draws summons above pickups and below elites and the hero', () => {
    const at = (name: string) => ACTOR_ORDER.indexOf(name as (typeof ACTOR_ORDER)[number]);
    expect(at('summonLayer')).toBeGreaterThan(at('pickupLayer'));
    expect(at('summonLayer')).toBeLessThan(at('eliteLayer'));
    expect(at('summonLayer')).toBeLessThan(at('hero'));
  });

  it('turns a summon immediately on face(), not one frame later (review P2-1)', () => {
    const summon = makeSummon('arrow');
    summon.face(Math.PI);
    // cut pieces are turned by rotating their shadow/paper children (see turn in fx/cut.ts).
    expect(summon.view.children[0]!.children[0]!.rotation).toBeCloseTo(Math.PI);
    expect(summon.view.children[1]!.children[0]!.rotation).toBeCloseTo(Math.PI);
  });
});
