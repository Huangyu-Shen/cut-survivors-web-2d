// Plan U6 (Covers F-AE6): every card's BOSS cut line is compiled from the real cut
// pipeline — concrete numbers and key differences (连发/散射/穿透, debuff types and
// amplitudes), never a bare "施加减益"/"射出弹幕" tag — and the confirm dialog cleanly
// separates the unowned (pool removal) and owned (seal) outcomes.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, DEBUFF_TUNING, ENEMIES,
  AFFIXES, LAYERS, LOOT, XP_CURVE, allCards, type Affix, type BossSummonTuning,
} from '../../../src/content';
import { buildCutActions, createRun, type CutAction, type Run } from '../../../src/game';
import { resolveCutAction, type CutContext } from '../../../src/game/boss/cutexec';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';
import { actionLine, affixLine, bossLine, offerViews } from '../../../src/app/offers';
import { legacyCards } from '../../fixtures/legacy-cards';

const CARDS = allCards();
/** The retired deck: its trigger cards still prove the trigger copy. */
const LEGACY = legacyCards();
const trimmed = (value: number) => String(Math.round(value * 10) / 10);

function arena(taken: readonly string[] = [], bossSummonTuning?: BossSummonTuning): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bossDefs: BOSSES, bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT,
    cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, debuffTuning: DEBUFF_TUNING,
    bossSummonTuning,
  });
  run.taken.push(...taken.map(affixId => ({ affixId, cardId: 'cut' })));
  return run;
}

/** The compiled cast of `affix` as the run would settle it after `taken` affixes were learned. */
function compiled(affix: Affix, taken: readonly string[] = []) {
  return buildCutActions([...taken, affix.id], AFFIXES, CUT_MOVES).find(item => item.cardId === affix.id)!;
}

/** The labeled numbers a settlement line must carry for its action kind. */
function keyNumbers(action: CutAction): string[] {
  switch (action.kind) {
    case 'projectile': return [`伤害 ${trimmed(action.damage)}`, `射程 ${trimmed(action.range)}`];
    case 'dash': return [`伤害 ${trimmed(action.damage)}`, `冲程 ${trimmed(action.distance)}`];
    case 'burst': return [`伤害 ${trimmed(action.damage)}`, `半径 ${trimmed(action.radius)}`];
    case 'zone': return [`每跳伤害 ${trimmed(action.damage)}`, `半径 ${trimmed(action.radius)}`];
    case 'debuff': {
      const amount = action.amount <= 1 ? `${Math.round(action.amount * 100)}%` : trimmed(action.amount);
      const bits = [amount, `持续 ${trimmed(action.duration)} 秒`, `半径 ${trimmed(action.radius)}`];
      if (action.damage > 0) bits.push(`落点伤害 ${trimmed(action.damage)}`);
      return bits;
    }
    case 'trigger': {
      const bits = [`半径 ${trimmed(action.radius)}`];
      if (action.condition === 'wagerKills') {
        bits.push(`击杀 ${trimmed(action.threshold)}`, `赏金 ${Math.floor(action.bountyMin)}–${Math.floor(action.bountyMax)}`);
      } else if (action.condition === 'chestOffset') {
        bits.push(`得 ${Math.floor(action.bountyGold)} 金币`);
      }
      if (action.condition !== 'chestOffset' && action.damage > 0) bits.push(`惩罚伤害 ${trimmed(action.damage)}`);
      return bits;
    }
    case 'summon': return [`生命 ${trimmed(action.hp)}`, `伤害 ${trimmed(action.damage)}`];
  }
}

describe('Covers F-AE6. compiled BOSS cut lines', () => {
  it('Covers F-AE6. every affix line is non-empty, numeric and free of bare labels', () => {
    expect(CARDS).toHaveLength(28);
    for (const affix of AFFIXES) {
      const line = affixLine(affix);
      expect(line.trim(), affix.id).not.toBe('');
      expect(line, affix.id).toMatch(/\d/);
      expect(line, affix.id).not.toContain('施加减益');
      expect(line, affix.id).not.toContain('射出弹幕');
    }
  });

  it('Covers F-AE6. a card line names the move of each affix it offers, and a support card says it teaches nothing', () => {
    for (const card of CARDS) {
      const line = bossLine(card);
      if (card.affixes.length === 0) { expect(line, card.id).toContain('学不到'); continue; }
      for (const id of card.affixes) expect(line, `${card.id}: ${id}`).toContain(AFFIXES.find(a => a.id === id)!.move);
    }
  });

  it('Covers F-AE6. line numbers come from buildCutActions, not raw boss.params', () => {
    for (const affix of AFFIXES) {
      for (const bit of keyNumbers(compiled(affix).action)) {
        expect(affixLine(affix), `${affix.id}: ${bit}`).toContain(bit);
      }
    }
  });

  it('Covers F-AE6. a second affix of the same prototype shows the decayed numbers', () => {
    const pair = AFFIXES.flatMap((a, i) => AFFIXES.slice(i + 1)
      .filter(b => b.boss.prototype === a.boss.prototype)
      .map(b => [a, b] as const))
      .find(([a, b]) => trimmed(compiled(b, [a.id]).action.damage) !== trimmed(compiled(b).action.damage));
    expect(pair, 'the table holds a prototype pair whose decay changes the shown damage').toBeDefined();
    const [first, second] = pair!;
    const decayed = compiled(second, [first.id]);
    expect(decayed.weaken).toBeLessThan(1);
    expect(affixLine(second, arena([first.id]))).toContain(`伤害 ${trimmed(decayed.action.damage)}`);
  });

  it('Covers F-AE6. a learn beyond the cap falls back to the affix standalone compile', () => {
    const filler = AFFIXES[0]!;
    const affix = AFFIXES.find(item => item.boss.prototype !== filler.boss.prototype && item.boss.prototype !== 'dash')!;
    const run = arena(Array.from({ length: CUT_MOVES.maxCuts }, () => filler.id));
    // Same text as the static compile, minus its 「基础值」 label (run context settles the same numbers).
    expect(affixLine(affix, run)).toBe(affixLine(affix).replace('（基础值）', ''));
  });

  it('Covers F-AE6. the confirm dialog lets only a card not held be cut', () => {
    const run = arena();
    const unownedCard = CARDS.find(card => card.id !== run.startingWeapon)!;
    const unowned = offerViews([{ kind: 'card', card: unownedCard, isUpgrade: false }], run)[0]!;
    expect(unowned.owned).toBe(false);
    expect(unowned.cutLines[0]).toContain('未持有');
    expect(unowned.cutLines[0]).toContain('移出本局卡池');
    const ownedCard = CARDS.find(card => card.id === run.startingWeapon)!;
    const owned = offerViews([{ kind: 'card', card: ownedCard, isUpgrade: true }], run)[0]!;
    expect(owned.owned).toBe(true);
    expect(owned.cuttable).toBe(false);
    expect(owned.cutLines).toEqual([]);
  });
});

/** P1-1: BOSS cut copy and real settlement share one source of truth (cut-math pure functions). */
describe('P1-1: cut copy equals real resolveCutAction settlement', () => {
  const LAYER_COUNT = 3;

  /** Extracts the number after a copy label, e.g. 「每发伤害 42.5」 → "42.5". */
  function numberIn(line: string, label: string): string {
    const m = line.match(new RegExp(`${label} ([\\d.]+)`));
    expect(m, `${label} missing in "${line}"`).not.toBeNull();
    return m![1]!;
  }

  it('covers P1-1. projectile/summon/dash copy equals settled output at layers 1–3', () => {
    for (const kind of ['projectile', 'summon', 'dash'] as const) {
      const card = AFFIXES.find(c => compiled(c).action.kind === kind)!;
      expect(card, `the table holds a ${kind} cut`).toBeDefined();
      for (let layerIndex = 0; layerIndex < LAYER_COUNT; layerIndex++) {
        const run = arena([], { hpByLayer: [1, 1.5, 2], contactInterval: 1, shotSpeed: 1 });
        run.layerIndex = layerIndex;
        // The copy's scale reads the live BOSS body radius; mirror the settling caster's.
        run.enemies.enemies.push({ boss: true, radius: 100 } as unknown as EnemyInstance);
        const cast = compiled(card);
        resolveCutAction(run, cast, {
          castId: 'copy-check', casterId: 1,
          caster: { x: 0, y: 0, radius: 100 } as unknown as EnemyInstance,
          origin: { x: 0, y: 0 }, target: { x: 300, y: 0 },
          hazards: [{ shape: 'circle', cx: 300, cy: 0, radius: 50 }],
        });
        const line = affixLine(card, run);
        if (kind === 'projectile') {
          expect(numberIn(line, '每发伤害'), line).toBe(trimmed(run.pendingEnemyShots[0]!.damage));
        } else if (kind === 'summon') {
          expect(numberIn(line, '生命'), line).toBe(trimmed(run.pendingSpawns[0]!.hp));
        } else {
          const dash = run.boss.dashes!.at(-1)!;
          expect(numberIn(line, '每段伤害'), line).toBe(trimmed(dash.damage));
          expect(numberIn(line, '走廊宽'), line).toBe(trimmed(dash.halfWidth * 2));
        }
      }
    }
  });

  it('covers P1-1. dash corridor width uses the floor BOSS radius before the BOSS spawns', () => {
    const dashCard = AFFIXES.find(c => compiled(c).action.kind === 'dash')!;
    expect(dashCard).toBeDefined();
    for (let layerIndex = 0; layerIndex < LAYER_COUNT; layerIndex++) {
      const run = arena();
      run.layerIndex = layerIndex;
      // No live BOSS on the field — the common level-up state before entering the portal.
      expect(run.enemies.enemies.some(e => e.boss)).toBe(false);
      const bossDef = BOSSES.find(d => d.layer === LAYERS[layerIndex]!.id)!;
      const cast = compiled(dashCard);
      const actionHalfWidth = cast.action.kind === 'dash' ? cast.action.halfWidth : 0;
      const expectedWidth = Math.max(actionHalfWidth, bossDef.radius) * 2;
      const line = affixLine(dashCard, run);
      expect(numberIn(line, '走廊宽'), `layer ${layerIndex + 1}: ${line}`).toBe(trimmed(expectedWidth));
    }
  });

  it('covers P1-1. the codex static line without a run is labelled 基础值', () => {
    for (const affix of AFFIXES) expect(affixLine(affix), affix.id).toContain('（基础值）');
  });
});

/** P1-2: the two trigger cards describe their real window semantics (windows.ts). */
describe('P1-2: trigger card copy matches window semantics', () => {
  it('covers P1-2. e_gamble: hit the kill target for bounty, punished only when inside the circle', () => {
    const card = LEGACY.find(c => c.id === 'e_gamble')!;
    const cast = buildCutActions([card.id], LEGACY, CUT_MOVES)[0]!;
    expect(cast.action.kind).toBe('trigger');
    const line = actionLine(cast.action);
    expect(line).toContain('得赏金');
    expect(line).toContain('未达标且在圈内才受罚');
  });

  it('covers P1-2. p_chest: walk to the chest for gold, and no printed zero punish damage', () => {
    const card = LEGACY.find(c => c.id === 'p_chest')!;
    const cast = buildCutActions([card.id], LEGACY, CUT_MOVES)[0]!;
    expect(cast.action.kind).toBe('trigger');
    const line = actionLine(cast.action);
    expect(line).toContain('走到宝箱得');
    expect(line).toContain('金币');
    expect(line).not.toContain('惩罚伤害 0');
    expect(line).not.toContain('惩罚伤害');
  });
});
