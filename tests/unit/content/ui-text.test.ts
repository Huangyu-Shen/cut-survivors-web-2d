// The interface word table is data (plan U1/KTD4): a missing section, a non-string
// label or an empty required map must fail loudly at boot instead of rendering keys.
import { describe, expect, it } from 'vitest';
import { UI_TEXT, readUiText } from '../../../src/content/ui-text';

const raw = () => ({
  metrics: { damage: '伤害' },
  units: { damage: '', seconds: ' 秒' },
  suffixes: { total: '合计' },
  essence: { critChance: '暴击率' },
  templates: { projectile: '弹幕' },
});

describe('ui text data (U1)', () => {
  it('reads the shipped table with the offer and readout words', () => {
    expect(UI_TEXT.metrics.damage).toBe('伤害');
    expect(UI_TEXT.metrics.speed).toBe('弹速');
    expect(UI_TEXT.metrics.hit_interval).toBe('命中间隔');
    expect(UI_TEXT.metrics['stackDamage']).toBe('叠层伤害');
    expect(UI_TEXT.units.seconds).toBe(' 秒');
    expect(UI_TEXT.suffixes.total).toBe('合计');
    expect(UI_TEXT.essence.damage).toBe('全部伤害');
    expect(UI_TEXT.templates.summon).toBe('召唤');
  });

  it('throws when a whole section is missing', () => {
    const table = raw() as Record<string, unknown>;
    delete table.metrics;
    expect(() => readUiText(table)).toThrow(/metrics/);
  });

  it('throws when a label is not a string or a required label is empty', () => {
    const bad = raw();
    (bad.metrics as Record<string, unknown>).damage = 7;
    expect(() => readUiText(bad)).toThrow(/metrics\.damage/);

    const empty = raw();
    empty.metrics.damage = '';
    expect(() => readUiText(empty)).toThrow(/metrics\.damage/);
  });

  it('throws on an empty section and on a missing total suffix', () => {
    expect(() => readUiText({ ...raw(), templates: {} })).toThrow(/templates/);
    expect(() => readUiText({ ...raw(), suffixes: {} })).toThrow(/suffixes/);
    expect(() => readUiText({ ...raw(), suffixes: { other: '别的' } })).toThrow(/suffixes\.total/);
  });

  it('allows an empty unit suffix, which is a legal unit word', () => {
    const table = raw();
    expect(readUiText(table).units.damage).toBe('');
  });
});
