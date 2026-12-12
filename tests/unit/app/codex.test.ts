// Plan KTD12: the codex view model. Six tabs, locked entries carrying nothing,
// unlocked cards showing level numbers and BOSS entries covering every real move.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, LAYERS, SCHOOLS, UI_TEXT, allCards,
} from '../../../src/content';
import { READOUT_FIELD_COVERAGE } from '../../../src/game';
import { BOSS_TAB, codexTabs } from '../../../src/app/codex';
import { SCHOOL, bossLine } from '../../../src/app/offers';

const CARDS = allCards();

function tabs(seenCards: string[] = [], seenBosses: string[] = []) {
  return codexTabs({ cards: CARDS, bosses: BOSSES, layers: LAYERS, seenCards, seenBosses });
}

describe('Covers C-AE6. codex tabs', () => {
  it('Covers C-AE6. draws the four streams and the support pool plus the BOSS tab', () => {
    const list = tabs();
    expect(list.map(tab => tab.name)).toEqual([...SCHOOLS.map(school => SCHOOL[school]!), BOSS_TAB]);
    expect(list).toHaveLength(6);
    expect(list.find(tab => tab.name === SCHOOL.functional)?.entries).toHaveLength(4);
    for (const stream of ['shot', 'blast', 'orbit', 'summon']) {
      expect(list.find(tab => tab.name === SCHOOL[stream])?.entries, stream).toHaveLength(6);
    }
    expect(list[list.length - 1]!.entries).toHaveLength(BOSSES.length);
  });

  it('Covers C-AE6. writes no name or detail for a locked entry', () => {
    const card = CARDS[0]!;
    const entry = tabs().flatMap(tab => tab.entries).find(item => item.name === '' && !item.seen)!;
    expect(entry).toMatchObject({ name: '', kind: '', core: '', rows: [], note: '' });
    const tab = tabs()[0]!;
    expect(tab.entries.some(item => item.seen)).toBe(false);
    expect(JSON.stringify(tab.entries)).not.toContain(card.name);
  });

  it('Covers C-AE6. shows one unlocked card with type, school, family and every level row', () => {
    const card = CARDS[0]!;
    const entry = tabs([card.id]).flatMap(tab => tab.entries).find(item => item.seen)!;
    expect(entry.name).toBe(card.name);
    expect(entry.kind).toContain(card.slot === 'attack' ? '攻击' : '辅助');
    expect(entry.kind).toContain(SCHOOL[card.school]!);
    expect(entry.kind).toContain(UI_TEXT.templates[card.template]!);
    expect(entry.rows).toHaveLength(card.levels.length);
    expect(entry.rows[0]![0]).toBe('Lv1');
    const key = READOUT_FIELD_COVERAGE[card.template].find(metric => UI_TEXT.metrics[metric])!;
    expect(entry.rows[0]![1]).toContain(UI_TEXT.metrics[key]!);
    if (entry.rows[0]![1].includes(UI_TEXT.metrics.cooldown!)) {
      expect(entry.rows[0]![1], 'a cooldown row carries its seconds unit').toContain(UI_TEXT.units.seconds!);
    }
    expect(entry.note).toBe(bossLine(card));
    expect(entry.noteTitle).toBe('若剪掉 · BOSS 会');
  });

  it('Covers C-AE6. shows an unlocked BOSS with its floor, every unique move and the data threshold', () => {
    for (const def of BOSSES) {
      const entry = tabs([], [def.id]).find(tab => tab.name === BOSS_TAB)!.entries
        .find(item => item.name === def.name)!;
      const floor = LAYERS.find(layer => layer.id === def.layer)!.name;
      const ids = [...new Set([
        ...def.moves.map(move => move.id),
        ...def.critical.entry.map(move => move.id),
        ...def.critical.moves.map(move => move.id),
      ])];
      expect(entry.seen).toBe(true);
      expect(entry.kind).toContain(floor);
      expect(entry.core).toBe(def.codex.summary);
      const all = [...def.moves, ...def.critical.entry, ...def.critical.moves];
      // R7: each row is headed by the move's short name.
      expect(entry.rows.map(row => row[0])).toEqual(ids.map(id => all.find(move => move.id === id)!.name));
      expect(entry.rows.map(row => row[1])).toEqual(ids.map(id => def.codex.moves[id]!));
      expect(entry.note.startsWith(`${Math.round(def.critical.threshold * 100)}%：`)).toBe(true);
      expect(entry.note).toContain(def.codex.critical);
      expect(entry.noteTitle).toBe('临界变化');
    }
  });

  it('Covers C-AE6. reads the threshold percentage from the definition, not a copy', () => {
    const def = BOSSES[0]!;
    const changed = { ...def, critical: { ...def.critical, threshold: 0.3 } };
    const entry = codexTabs({ cards: CARDS, bosses: [changed], layers: LAYERS, seenCards: [], seenBosses: [def.id] })
      .find(tab => tab.name === BOSS_TAB)!.entries[0]!;
    expect(entry.note.startsWith('30%：')).toBe(true);
  });

  it('Covers C-AE6. writes no BOSS name or move text while it is locked', () => {
    const def = BOSSES[0]!;
    const entry = tabs().find(tab => tab.name === BOSS_TAB)!.entries[0]!;
    expect(entry).toMatchObject({ name: '', kind: '', core: '', rows: [], note: '' });
    expect(JSON.stringify(entry)).not.toContain(def.name);
    expect(JSON.stringify(entry)).not.toContain(def.codex.summary);
  });
});
