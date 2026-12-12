import { describe, expect, it } from 'vitest';
import { AFFIXES, TEMPLATES, readAffixes } from '../../../src/content';

const good = () => ({
  id: 'a_x', name: '测试', short: '测', category: 'path', templates: ['projectile'], text: '说明', row: { pierce: { add: 1 } },
  move: '测试招', boss: { prototype: 'projectile', params: { cooldown: 2, warning: 0.8, damage: 5, speed: 100, life: 1 } },
});
const file = (...over: Record<string, unknown>[]) => ({ affixes: over.map(o => ({ ...good(), ...o })) });

describe('affix table', () => {
  it('ships a table whose affixes all read and each name a real template', () => {
    expect(AFFIXES.length).toBeGreaterThanOrEqual(10);
    for (const affix of AFFIXES) for (const t of affix.templates) expect(TEMPLATES).toContain(t);
  });

  it('every affix excludes only affixes that exist', () => {
    const ids = new Set(AFFIXES.map(a => a.id));
    for (const affix of AFFIXES) for (const other of affix.excludes) expect(ids.has(other)).toBe(true);
  });

  it('gives every affix a one-character badge, all different', () => {
    expect(new Set(AFFIXES.map(a => a.short)).size).toBe(AFFIXES.length);
    expect(() => readAffixes(file({ short: '两个' }))).toThrow(/short must be one character/);
  });

  it('refuses an unknown template and says which file to fix', () => {
    expect(() => readAffixes(file({ templates: ['laser'] }))).toThrow(/data\/affixes\.json.*a_x.*laser/);
  });

  it('refuses a patch that is not exactly one of set, add, ofDamage', () => {
    expect(() => readAffixes(file({ row: { pierce: { add: 1, set: 2 } } }))).toThrow(/exactly one/);
    expect(() => readAffixes(file({ row: { pierce: { times: 2 } } }))).toThrow(/not set, add or ofDamage/);
    expect(() => readAffixes(file({ row: { pierce: { add: 'x' } } }))).toThrow(/not a number/);
  });

  it('refuses a missing field, a repeated id and an exclusion that points nowhere', () => {
    expect(() => readAffixes(file({ text: '' }))).toThrow(/text is missing/);
    expect(() => readAffixes(file({}, {}))).toThrow(/appears twice/);
    expect(() => readAffixes(file({ excludes: ['a_nope'] }))).toThrow(/does not exist/);
    expect(() => readAffixes(file({ excludes: ['a_x'] }))).toThrow(/excludes itself/);
  });
});
