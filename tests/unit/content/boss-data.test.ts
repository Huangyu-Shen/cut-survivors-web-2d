// U1 data contract: caps, semantic debuff fields, trigger conditions, summon hp, and the
// critical phase all live in data and are rejected loudly when malformed.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, BOSS_SUMMON_TUNING, CHARACTERS, CUT_MOVES, CUT_TUNING, DEBUFF_FIELDS,
  DEBUFF_TUNING, TRIGGER_FIELDS, TRIGGER_TUNING, readBosses, readCards, readCutMoves,
} from '../../../src/content';
import bossesFile from '../../../data/bosses.json';
import summonFile from '../../fixtures/legacy-cards/cards_summon.json';
import guardFile from '../../fixtures/legacy-cards/cards_guard.json';
import { LEGACY_ROSTER, legacyCards } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();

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
    // R4: below the threshold each BOSS keeps its loop and gains exactly one more move.
    expect(BOSSES.every(b => b.critical.moves.length === b.moves.length + 1)).toBe(true);
    const raw = JSON.stringify(bossesFile);
    expect(raw).not.toContain('sword-rain');
    expect(raw).not.toContain('"once"');
    expect(raw).not.toContain('"hpTrigger"');
    expect(raw).not.toContain('piercing-line');
    expect(raw).not.toContain('double-cut');
  });

  it('rejects an action without its required params and an unknown param key', () => {
    const copy = structuredClone(bossesFile) as { bosses: { moves: { params?: Record<string, number> }[] }[] };
    delete copy.bosses[1]!.moves[2]!.params!.stop;
    expect(() => readBosses(copy)).toThrow('missing param stop');
    const extra = structuredClone(bossesFile) as { bosses: { moves: { params?: Record<string, number> }[] }[] };
    extra.bosses[1]!.moves[2]!.params!.teleport = 1;
    expect(() => readBosses(extra)).toThrow('unknown param teleport');
    const noSequenceChoice = structuredClone(bossesFile) as { bosses: { moves: { params?: Record<string, number> }[] }[] };
    delete noSequenceChoice.bosses[1]!.moves[1]!.params!.legInterval;
    expect(() => readBosses(noSequenceChoice)).toThrow('legInterval');
    const zeroInterval = structuredClone(bossesFile) as { bosses: { moves: { params?: Record<string, number> }[] }[] };
    zeroInterval.bosses[2]!.moves.find(m => m.params?.interval !== undefined)!.params!.interval = 0;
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
    expect(() => readCards(base, LEGACY_ROSTER, false)).toThrow('exactly one');
    card.boss.params.slowDebuff = 0.25;
    card.boss.params.vulnerableDebuff = 0.2;
    expect(() => readCards(base, LEGACY_ROSTER, false)).toThrow('exactly one');
  });

  it('rejects a summon card without hp', () => {
    const copy = structuredClone(summonFile) as { cards: Record<string, any>[] };
    delete copy.cards.find(c => c.id === 's_firefly')!.boss.params.hp;
    expect(() => readCards(copy, LEGACY_ROSTER, false)).toThrow('summon boss.params.hp');
  });

  it('no longer lets a boss-level correction stop at 1.56', () => {
    expect(BOSS_SCALING.aboveRefPerLevel).toBe(0.07);
  });
});

describe('Covers C-AE6. BOSS codex data', () => {
  it('Covers C-AE6. explains every move id any list can fire and keeps the threshold in code only', () => {
    for (const def of BOSSES) {
      const ids = new Set([
        ...def.moves.map(move => move.id),
        ...def.critical.entry.map(move => move.id),
        ...def.critical.moves.map(move => move.id),
      ]);
      for (const id of ids) expect(def.codex.moves[id], `${def.id}: ${id}`).toBeTruthy();
      expect(def.codex.summary.length).toBeGreaterThan(0);
      expect(def.codex.critical.length).toBeGreaterThan(0);
      expect(def.codex.critical).not.toMatch(/\d+%/);
      expect(def.codex.summary).not.toMatch(/\d+%/);
    }
  });

  it('Covers C-AE6. rejects a codex that misses one move line', () => {
    const copy = structuredClone(bossesFile) as { bosses: { codex: { moves: Record<string, string> } }[] };
    delete copy.bosses[0]!.codex.moves['cross-lines'];
    expect(() => readBosses(copy)).toThrow('codex.moves is missing cross-lines');
    const empty = structuredClone(bossesFile) as { bosses: { codex: { moves: Record<string, string> } }[] };
    empty.bosses[2]!.codex.moves.entry = '';
    expect(() => readBosses(empty)).toThrow('must be a non-empty string');
  });

  it('Covers C-AE6. rejects a missing or empty codex', () => {
    const missing = structuredClone(bossesFile) as { bosses: { codex?: unknown }[] };
    delete missing.bosses[1]!.codex;
    expect(() => readBosses(missing)).toThrow('codex is missing');
    const empty = structuredClone(bossesFile) as { bosses: { codex: { summary: string } }[] };
    empty.bosses[0]!.codex.summary = '';
    expect(() => readBosses(empty)).toThrow('codex.summary is missing');
  });

  it('Covers C-AE6. leaves every numeric field untouched when only codex words change', () => {
    const copy = structuredClone(bossesFile) as {
      bosses: { codex: { summary: string; critical: string; moves: Record<string, string> } }[];
    };
    copy.bosses[0]!.codex.summary = '改写的说明';
    copy.bosses[0]!.codex.critical = '改写的临界说明';
    copy.bosses[0]!.codex.moves['cross-lines'] = '改写的招式说明';
    const changed = readBosses(copy)[0]!;
    const { codex: _changed, ...restChanged } = changed;
    const { codex: _original, ...restOriginal } = BOSSES[0]!;
    expect(restChanged).toEqual(restOriginal);
  });

  it('Covers C-AE6. keeps every move line consistent with the action it really runs', () => {
    // Refraction draws every leg in the first warning; per-leg warnings would be a lie.
    const prism = BOSSES.find(def => def.id === 'prism')!;
    const cross = prism.moves.find(move => move.id === 'prism-cross')!;
    const crossText = prism.codex.moves['prism-cross']!;
    expect(cross.action).toBe('sequence');
    expect(cross.params?.legInterval).toBeGreaterThan(0);
    expect(crossText).toContain('全部折腿');
    expect(crossText).toContain('预警');
    expect(crossText).not.toMatch(/先看第一段|逐段预警|每段预警/);

    // The judgement move is three ticking circles, not a grid.
    const core = BOSSES.find(def => def.id === 'core')!;
    const grid = core.moves.find(move => move.id === 'grid-judgement')!;
    const gridText = core.codex.moves['grid-judgement']!;
    expect(grid.action).toBe('zones');
    expect(grid.params?.tickInterval).toBeGreaterThan(0);
    expect(gridText).toContain('红圈');
    expect(gridText).toContain('跳伤');
    expect(gridText).not.toContain('网格');

    const WORDS: Partial<Record<string, RegExp>> = {
      expandingRing: /环/, charge: /冲锋|突进/, beam: /光束/, turrets: /射台/, volley: /扇射|弹幕/, zones: /圈/,
      helix: /旋转|扫射/, collapse: /牵引|爆发/, rearrange: /重排/, sequence: /预警|落下/,
    };
    for (const def of BOSSES) {
      for (const move of [...def.moves, ...def.critical.entry, ...def.critical.moves]) {
        const expected = move.action ? WORDS[move.action] : undefined;
        expect(def.codex.moves[move.id], `${def.id}:${move.id} (${move.action ?? 'shapes'})`).toBeTruthy();
        if (expected) expect(def.codex.moves[move.id], `${def.id}:${move.id} (${move.action})`).toMatch(expected);
      }
    }
  });
});
