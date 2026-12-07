// U1 data contract: caps, semantic debuff fields, trigger conditions, summon hp, and the
// critical phase all live in data and are rejected loudly when malformed.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, BOSS_SUMMON_TUNING, CHARACTERS, CUT_MOVES, CUT_TUNING, DEBUFF_FIELDS,
  DEBUFF_TUNING, TRIGGER_FIELDS, TRIGGER_TUNING, allCards, readBosses, readCards, readCutMoves,
} from '../../../src/content';
import bossesFile from '../../../data/bosses.json';
import summonFile from '../../../data/cards_summon.json';
import guardFile from '../../../data/cards_guard.json';

const CARDS = allCards();

/** Worst-case warned area of one cast of a card, using the same conservative sums as the executor. */
function singleCastArea(card: (typeof CARDS)[number]): number {
  const p = card.boss.params, count = Math.max(1, Math.round(p.count ?? 1));
  switch (card.boss.prototype) {
    case 'projectile': {
      const flight = Math.min(CUT_MOVES.lineMax, (p.speed ?? 0) * (p.life ?? 0) || CUT_MOVES.defaultRange);
      return count * flight * CUT_MOVES.lineHalfWidth * 2;
    }
    case 'dash': return Math.min(CUT_MOVES.lineMax, p.range ?? CUT_MOVES.defaultRange) * CUT_MOVES.dashHalfWidth * 2;
    case 'aoe':
    case 'zone': {
      const radius = p.radius ?? CUT_MOVES.defaultRadius;
      return count * Math.PI * radius * radius;
    }
    case 'debuff':
    case 'trigger': {
      const radius = p.radius ?? CUT_MOVES.defaultRadius;
      return Math.PI * radius * radius;
    }
    case 'summon': return 0;
  }
}

describe('U1 cut-card data contract', () => {
  it('keeps the six-cut cap identical in both files', () => {
    expect(CUT_MOVES.maxCuts).toBe(6);
    expect(CUT_TUNING.maxCutsInBoss).toBe(6);
  });

  it('rejects a maxCuts that disagrees with cut.max_cuts_in_boss', () => {
    const copy = structuredClone(bossesFile) as { cutMoves: { maxCuts: number } };
    copy.cutMoves.maxCuts = 5;
    expect(() => readCutMoves(copy)).toThrow('maxCuts');
  });

  it('rejects an unknown BOSS move action, so no own move can spawn normal enemies', () => {
    const copy = structuredClone(bossesFile) as { bosses: { moves: { action?: string }[] }[] };
    copy.bosses[0]!.moves[0]!.action = 'spawn-normal-enemies';
    expect(() => readBosses(copy)).toThrow('unknown action');
  });

  it('ships the M2 critical phase: only the core has a one-shot entry', () => {
    expect(BOSSES.map(b => b.critical.threshold)).toEqual([0.5, 0.5, 0.5]);
    expect(BOSSES.map(b => b.critical.entry.map(m => m.id))).toEqual([[], [], ['entry']]);
    expect(BOSSES[2]!.critical.entry[0]!.action).toBe('rearrange');
    expect(BOSSES.every(b => b.critical.moves.length === b.moves.length)).toBe(true);
    const raw = JSON.stringify(bossesFile);
    expect(raw).not.toContain('sword-rain');
    expect(raw).not.toContain('"once"');
    expect(raw).not.toContain('"hpTrigger"');
    expect(raw).not.toContain('piercing-line');
    expect(raw).not.toContain('double-cut');
  });

  it('rejects an action without its required params and an unknown param key', () => {
    const copy = structuredClone(bossesFile) as { bosses: { moves: { params?: Record<string, number> }[] }[] };
    delete copy.bosses[1]!.moves[1]!.params!.stop;
    expect(() => readBosses(copy)).toThrow('missing param stop');
    const extra = structuredClone(bossesFile) as { bosses: { moves: { params?: Record<string, number> }[] }[] };
    extra.bosses[1]!.moves[1]!.params!.teleport = 1;
    expect(() => readBosses(extra)).toThrow('unknown param teleport');
    const noSequenceChoice = structuredClone(bossesFile) as { bosses: { moves: { params?: Record<string, number> }[] }[] };
    delete noSequenceChoice.bosses[1]!.moves[0]!.params!.legInterval;
    expect(() => readBosses(noSequenceChoice)).toThrow('legInterval');
    const zeroInterval = structuredClone(bossesFile) as { bosses: { moves: { params?: Record<string, number> }[] }[] };
    zeroInterval.bosses[2]!.moves[1]!.params!.interval = 0;
    expect(() => readBosses(zeroInterval)).toThrow('interval must be > 0');
  });

  it('rejects a helix with a non-positive speed', () => {
    const copy = structuredClone(bossesFile) as { bosses: { moves: { action?: string; params?: Record<string, number> }[] }[] };
    const helix = copy.bosses[2]!.moves.find(m => m.action === 'helix')!;
    helix.params!.speed = 0;
    expect(() => readBosses(copy)).toThrow('speed must be > 0');
  });

  it('maps 28 debuff cards to exactly one semantic field each: 7 / 9 / 8 / 4', () => {
    const byField = new Map<string, string[]>();
    for (const card of CARDS) {
      if (card.boss.prototype !== 'debuff') continue;
      const present = DEBUFF_FIELDS.filter(key => key in card.boss.params);
      expect(present, card.id).toHaveLength(1);
      byField.set(present[0]!, [...(byField.get(present[0]!) ?? []), card.id]);
    }
    expect([...byField.values()].reduce((sum, ids) => sum + ids.length, 0)).toBe(28);
    expect(byField.get('slowDebuff')).toHaveLength(7);
    expect(byField.get('vulnerableDebuff')).toHaveLength(9);
    expect(byField.get('attackSlowDebuff')).toHaveLength(8);
    expect(byField.get('pullDebuff')).toHaveLength(4);
  });

  it('caps every debuff amplitude and keeps the pull escapable (200 × 0.65 − 45 − 70 > 0)', () => {
    const minSpeed = Math.min(...CHARACTERS.map(c => c.speed));
    for (const card of CARDS) {
      const p = card.boss.params;
      if ('slowDebuff' in p) expect(p.slowDebuff!, card.id).toBeLessThanOrEqual(DEBUFF_TUNING.slowCap);
      if ('vulnerableDebuff' in p) expect(p.vulnerableDebuff!, card.id).toBeLessThanOrEqual(DEBUFF_TUNING.vulnerableCap);
      if ('attackSlowDebuff' in p) expect(p.attackSlowDebuff!, card.id).toBeLessThanOrEqual(DEBUFF_TUNING.attackSlowCap);
      if ('pullDebuff' in p) expect(p.pullDebuff!, card.id).toBeLessThanOrEqual(DEBUFF_TUNING.pullCap);
    }
    // 70 is the planned M2 collapse pull; M1 must already reserve room for it.
    expect(minSpeed * (1 - DEBUFF_TUNING.slowCap) - DEBUFF_TUNING.pullCap - 70).toBeGreaterThan(0);
  });

  it('gives every debuff and trigger card a sane duration and the trigger table its conditions', () => {
    for (const card of CARDS) {
      if (card.boss.prototype === 'debuff') {
        expect(card.boss.params.duration!, card.id).toBeGreaterThan(0);
        expect(card.boss.params.duration!, card.id).toBeLessThanOrEqual(DEBUFF_TUNING.maxSeconds);
      }
      if (card.boss.prototype === 'trigger') {
        expect(TRIGGER_FIELDS.filter(key => key in card.boss.params), card.id).toHaveLength(1);
      }
    }
    expect(TRIGGER_TUNING.maxPayouts).toBe(3);
  });

  it('gives all six BOSS-cut summon cards an hp and the layer table', () => {
    const summons = CARDS.filter(c => c.boss.prototype === 'summon');
    expect(summons).toHaveLength(6);
    for (const card of summons) expect(card.boss.params.hp!, card.id).toBeGreaterThan(0);
    expect(BOSS_SUMMON_TUNING.hpByLayer).toEqual([5, 8, 11]);
  });

  it('keeps every single cast inside the hazard-area budget', () => {
    for (const card of CARDS) expect(singleCastArea(card), card.id).toBeLessThanOrEqual(CUT_MOVES.caps.hazardArea);
  });

  it('rejects a debuff card with zero or two semantic fields', () => {
    const base = structuredClone(guardFile) as { cards: Record<string, any>[] };
    const card = base.cards.find(c => c.id === 'p_armor')!;
    delete card.boss.params.vulnerableDebuff;
    expect(() => readCards(base)).toThrow('exactly one');
    card.boss.params.slowDebuff = 0.25;
    card.boss.params.vulnerableDebuff = 0.2;
    expect(() => readCards(base)).toThrow('exactly one');
  });

  it('rejects a summon card without hp', () => {
    const copy = structuredClone(summonFile) as { cards: Record<string, any>[] };
    delete copy.cards.find(c => c.id === 's_firefly')!.boss.params.hp;
    expect(() => readCards(copy)).toThrow('summon boss.params.hp');
  });

  it('no longer lets a boss-level correction stop at 1.56', () => {
    expect(BOSS_SCALING.aboveRefPerLevel).toBe(0.07);
  });
});
