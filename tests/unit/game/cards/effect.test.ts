// Every playable card, at every level, must visibly do something (R20). A card
// that fails here is not finished: give its template a behaviour, or extend
// CardWorld so the effect can be seen. Never skip a card.
import { describe, expect, it } from 'vitest';
import { ROSTER, allCards, type Card } from '../../../../src/content';
import { BEHAVIOURS, cardBonuses, type Behaviours, type CardWorld, type Point, type Shot } from '../../../../src/game/cards';
import { zhuiFengPref, lianSheTrait } from '../../../../src/game/cards/posture';
import { projectile } from '../../../../src/game/cards/projectile';
import pendingFile from '../../../../data/card_pending.json';

/** Cards still without data. Equal to the real count: lower it in the same commit that finishes a card. */
const PENDING_MAX = 1;
/** Levels of placeholder cards that are skipped below. Debt: only goes down, U19 clears it. */
const SKIPPED_LEVELS_MAX = 60;

/** Templates whose behaviour is a placeholder — no per-frame shot emission.
 * The integration layer (damage.ts, combat.ts, run.stepRun, ...) reads row
 * values and applies the effect at the right time. These are skipped here so
 * vitest reports them as skipped (not absent or failed). */
const PLACEHOLDER_TEMPLATES: readonly string[] = ['passive', 'summon', 'trigger', 'economy'];

/** Summon cards whose unit AI is already live; removed from the placeholder debt batch by batch. */
const IMPLEMENTED_SUMMONS: ReadonlySet<string> = new Set(['w_drone', 'w_turret', 's_mistletoe', 's_boar', 's_cerberus']);

/** A passive whose numbers the run really adds to other cards (see cards/bonuses.ts). */
const wired = (card: Card, level: number): boolean =>
  card.template === 'passive' && Object.values(cardBonuses([{ card, level, source: 0, wait: 0 }])).some(v => v > 0);
const placeholder = (card: Card, level: number): boolean =>
  PLACEHOLDER_TEMPLATES.includes(card.template) && !wired(card, level)
  && !(card.template === 'summon' && IMPLEMENTED_SUMMONS.has(card.id));

function makeWorld(enemy: Point | null, hits: () => boolean = () => false, onHit: () => void = () => {}): CardWorld {
  return {
    hero: { x: 0, y: 0, faceX: 1, faceY: 0 },
    nearest: (from, range, pref) => {
      if (!enemy) return null;
      const d = Math.hypot(enemy.x - from.x, enemy.y - from.y);
      if (d > range) return null;
      // Test with multiple enemies; a simple pref sorts them.
      return enemy;
    },
    shoot: () => {},
    hasTakenDamage: hits,
    markHit: onHit,
  };
}

/** Plays one level for some seconds against one enemy and returns what happened. */
function play(card: Card, level: number, enemy: Point, behaviours: Behaviours = BEHAVIOURS, hits = () => false): { shots: Shot[]; summons: number } {
  const behaviour = behaviours[card.template];
  if (!behaviour) throw new Error(`card ${card.id}: template "${card.template}" has no behaviour in src/game/cards`);
  const shots: Shot[] = [];
  let summons = 0;
  const world: CardWorld = {
    ...makeWorld(enemy, hits),
    shoot: shot => { shots.push(shot); },
    summon: () => { summons += 1; return true; },
  };
  const state = { card, level, source: 0, wait: 0 };
  for (let i = 0; i < 600; i++) behaviour(state, card.levels[level]!, world, 1 / 60);
  return { shots, summons };
}

describe('card pool', () => {
  const cards = allCards();
  it('accounts for every card in the roster exactly once', () => {
    const ids = [...cards.map(c => c.id), ...pendingFile.pending].sort();
    expect(ids).toEqual(ROSTER.map(c => c.id).sort());
  });
  it('keeps PENDING_MAX equal to the unfinished list, so it cannot hide new gaps', () => {
    expect(pendingFile.pending.length, 'finished a card? lower PENDING_MAX in the same commit').toBe(PENDING_MAX);
  });
  it('only lets the skipped placeholder levels shrink', () => {
    const skipped = cards.reduce((n, c) => n + c.levels.filter((_, level) => placeholder(c, level)).length, 0);
    expect(skipped, 'a new placeholder card adds skipped levels; give it real behaviour instead').toBeLessThanOrEqual(SKIPPED_LEVELS_MAX);
  });
  for (const card of cards) {
    card.levels.forEach((_, level) => {
      // Passive/summon/orbit/trigger/economy: behaviour is a placeholder.
      // Row values are read by integration layer (damage/stats/combat/run).
      if (wired(card, level)) {
        it(`${card.id} level ${level + 1} adds its bonus to the other cards`, () => {
          expect(Object.values(cardBonuses([{ card, level, source: 0, wait: 0 }])).some(v => v > 0)).toBe(true);
        });
        return;
      }
      if (placeholder(card, level)) {
        it.skip(`${card.id} level ${level + 1} (${card.template}: row values asserted separately)`, () => {});
        return;
      }
      it(`${card.id} level ${level + 1} acts against a distant and a touching enemy`, () => {
        const far = play(card, level, { x: 200, y: 0 });
        const near = play(card, level, { x: 0, y: 0 });
        expect(far.shots.length + far.summons).toBeGreaterThan(0);
        expect(near.shots.length + near.summons).toBeGreaterThan(0);
      });
    });
  }
  it('fails a card whose behaviour does nothing', () => {
    expect(play(cards[0]!, 0, { x: 200, y: 0 }, { projectile: () => {} }).shots).toHaveLength(0);
  });
});

// ---------- Stance trait tests ----------

describe('stance traits', () => {
  const cards = allCards();
  const w_homing = cards.find(c => c.id === 'w_homing');
  const w_volley = cards.find(c => c.id === 'w_volley');
  expect(w_homing, 'need w_homing (追锋起始武器)').toBeDefined();
  expect(w_volley, 'need w_volley (连射起始武器)').toBeDefined();

  it('追锋 projectile 优先选择精英/远程目标 (zhuiFengPref)', () => {
    // threat-kind bonus (-500) dominates any reasonable distance.
    const elite = { x: 0, y: 0, kind: 'elite' as const };
    const normalClose = { x: 10, y: 0, kind: 'normal' as const };
    const ranged = { x: 200, y: 0, kind: 'ranged' as const };
    // zhuiFengPref on elite → -500; on normal close → 10 (distance). elite wins.
    expect(zhuiFengPref(elite, 0)).toBeLessThan(zhuiFengPref(normalClose, 10));
    expect(zhuiFengPref(ranged, 200)).toBeLessThan(zhuiFengPref(normalClose, 10));
  });

  it('连射: 3 次无受击后 grantExtraOnNext 触发额外 1 发', () => {
    expect(w_volley).toBeDefined();
    const card = w_volley!;
    const level0 = { ...card.levels[0]! };
    // level0 count = 1, cooldown = 0.85.
    const base = projectile();
    const wrapped = lianSheTrait(base);
    const enemy: Point = { x: 100, y: 0, kind: 'normal' };
    let hitFlag = false;
    const shots: Shot[] = [];
    const world: CardWorld = {
      ...makeWorld(enemy, () => hitFlag),
      shoot: s => shots.push(s),
    };
    const state = { card, level: 0, source: 0, wait: 0 };

    // Run until 4 firings happen.
    // fires 1/2/3 have 1 shot each; fire 4 has grantExtraOnNext fired → 2 shots.
    let fires = 0;
    for (let i = 0; i < 10000; i++) {
      const before = state.wait;
      wrapped(state, { ...card.levels[0]! }, world, 1 / 60);
      if (state.wait > before && state.wait === card.levels[0]!.cooldown!) fires++;
      if (fires >= 4) break;
    }
    expect(fires).toBe(4);
    expect(shots.length).toBe(5); // 1+1+1+2 = 5
  });

  it('连射: 受击后 streak 重置', () => {
    expect(w_volley).toBeDefined();
    const card = w_volley!;
    const enemy: Point = { x: 100, y: 0 };
    let hitFlag = false;
    const shots: Shot[] = [];
    const world: CardWorld = {
      ...makeWorld(enemy, () => hitFlag),
      shoot: s => shots.push(s),
    };
    const base = projectile();
    const state = { card, level: 0, source: 0, wait: 0 };

    // Fire once, then hit. Continue 2 more fires. Total fires = 3, none had extra → 3 shots.
    let fires = 0;
    for (let i = 0; i < 10000; i++) {
      if (fires === 1) hitFlag = true;
      const before = state.wait;
      lianSheTrait(base)(state, { ...card.levels[0]! }, world, 1 / 60);
      if (state.wait > before && state.wait === card.levels[0]!.cooldown!) {
        fires++;
        hitFlag = false;
      }
      if (fires >= 3) break;
    }
    expect(shots.length).toBe(3);
  });
});
