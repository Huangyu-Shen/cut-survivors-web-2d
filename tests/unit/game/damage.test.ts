import { describe, expect, it } from 'vitest';
import { hitEnemy, queueHit, resolveHits, type Guard } from '../../../src/game/combat/damage';
import { makeRecord, recordHit } from '../../../src/game/combat/record';
import constants from '../../../data/constants.json';

const rules = { armorPenCap: constants.combat.armor_pen_cap, invulnSeconds: constants.combat.invuln_seconds };
const guard = (over: Partial<Guard> = {}): Guard => ({ hp: 100, shield: 0, armor: 0, takenModifier: 0, dodge: 0, safeUntil: 0, hurtRaw: 0, hurtSource: 0, ...over });
const never = () => 0.999;

describe('damage to enemies', () => {
  it('cuts armour by penetration before subtracting it', () => {
    expect(hitEnemy(8, 7, [], 100, rules).dealt).toBe(1);
    expect(hitEnemy(8, 7, [0.35], 100, rules).dealt).toBe(3);
    expect(hitEnemy(8, 7, [0.6], 100, rules).dealt).toBe(5);
  });
  it('caps the summed penetration', () => {
    expect(hitEnemy(8, 7, [0.35, 0.2, 0.4], 100, rules).dealt).toBe(5);
  });
  it('splits effective damage from overkill and records both', () => {
    const hit = hitEnemy(30, 0, [], 5, rules);
    expect(hit).toEqual({ dealt: 30, effective: 5, overkill: 25, killed: true });
    const record = makeRecord(2);
    recordHit(record, 1, hit);
    expect([record.effective[1], record.overkill[1], record.hits[1]]).toEqual([5, 25, 1]);
  });
});

describe('damage to the player', () => {
  it('takes only the strongest hit of a step', () => {
    const g = guard();
    queueHit(g, 6, 1); queueHit(g, 15, 2); queueHit(g, 9, 3);
    expect(resolveHits(g, 1, never, rules)).toEqual({ outcome: 'hurt', source: 2, absorbed: 0, lost: 15 });
  });
  it('ignores hits during invulnerability', () => {
    const g = guard();
    queueHit(g, 10, 1); resolveHits(g, 1, never, rules);
    queueHit(g, 10, 1);
    expect(resolveHits(g, 1.5, never, rules).outcome).toBe('none');
    queueHit(g, 10, 1);
    expect(resolveHits(g, 1.7, never, rules).outcome).toBe('hurt');
  });
  it('spends the shield before life', () => {
    const g = guard({ shield: 4, armor: 1 });
    queueHit(g, 11, 1);
    expect(resolveHits(g, 1, never, rules)).toEqual({ outcome: 'hurt', source: 1, absorbed: 4, lost: 6 });
  });
  it('can dodge', () => {
    const g = guard({ dodge: 0.5 });
    queueHit(g, 10, 1);
    expect(resolveHits(g, 1, () => 0.1, rules).outcome).toBe('dodged');
    expect(g.hp).toBe(100);
  });
});
