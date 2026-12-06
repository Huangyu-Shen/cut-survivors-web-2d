import { describe, expect, it } from 'vitest';
import { readHordeTuning } from '../../../src/content';
import table from '../../../data/combat_horde.json';

describe('readHordeTuning', () => {
  it('reads every value of the table in data/', () => {
    const tuning = readHordeTuning();
    expect(tuning.field.width).toBe(table.field.width);
    expect(tuning.enemy.spawnClearance).toBe(table.enemy.spawn_clearance);
    expect(tuning.foeShot.life).toBe(table.foe_shot.life);
  });

  it.each([
    ['a missing value', { ...table, enemy: { ...table.enemy, spacing: undefined } }, 'enemy.spacing'],
    ['a value that is not a number', { ...table, shot: { ...table.shot, speed: 'fast' } }, 'shot.speed'],
    ['a missing group', { ...table, warning: undefined }, 'warning.radius'],
  ])('names the table and the entry for %s', (_, raw, entry) => {
    expect(() => readHordeTuning(raw)).toThrow(`data/combat_horde.json: ${entry}`);
  });
});
