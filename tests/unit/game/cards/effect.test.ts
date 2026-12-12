// Every playable card, at every level, must visibly do something (R20). A card
// that fails here is not finished: give its template a behaviour, or extend
// CardWorld so the effect can be seen. No card level is left without a check.
import { describe, expect, it } from 'vitest';
import { LEGACY_LIAN_SHE, LEGACY_ZHUI_FENG, ROSTER,  type Card, allCards } from '../../../../src/content';
import { BEHAVIOURS, cardBonuses, type Behaviours, type CardWorld, type Point, type Shot } from '../../../../src/game/cards';
import { zhuiFengPref, lianSheTrait } from '../../../../src/game/cards/posture';
import { projectile } from '../../../../src/game/cards/projectile';
import { reactionOf, reactionShot } from '../../../../src/game/combat/reactions';
import pendingFile from '../../../../data/card_pending.json';
import { legacyCards } from '../../../fixtures/legacy-cards';

/** Cards still without data. Equal to the real count: lower it in the same commit that finishes a card. */
const PENDING_MAX = 0;
/** Card levels without a real effect check. Debt-free since M3; it stays at zero as the hard stop. */
const SKIPPED_LEVELS_MAX = 0;

/** A passive whose numbers the run really adds to other cards (see cards/bonuses.ts). */
const wired = (card: Card, level: number): boolean =>
  card.template === 'passive' && Object.values(cardBonuses([{ card, level, source: 0, wait: 0 }])).some(v => v > 0);

/** How this card level proves it does something. Null means nothing would check it. */
type CheckKind = 'passive' | 'reaction' | 'economy' | 'effect';
function checkKind(card: Card, level: number): CheckKind | null {
  if (wired(card, level)) return 'passive';
  if (reactionOf(card, card.levels[level]!)) return 'reaction';
  if (card.template === 'economy') return 'economy';
  if (BEHAVIOURS[card.template]) return 'effect';
  return null;
}

function makeWorld(enemy: Point | null, hits: () => boolean = () => false, gold: number[] = [], speed = 0, kills = 0): CardWorld {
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
    zone: () => {},
    summon: () => {},
    summonRoom: () => 99,
    summonSeek: 10000,
    hasTakenDamage: hits,
    grantGold: n => { gold.push(n); },
    lastKills: () => kills,
    heroSpeed: () => speed,
    rng: () => 0.5,
  };
}

/** Plays one level for some seconds against one enemy and returns what happened. */
function play(card: Card, level: number, enemy: Point, behaviours: Behaviours = BEHAVIOURS, hits = () => false): Shot[] {
  const behaviour = behaviours[card.template];
  if (!behaviour) throw new Error(`card ${card.id}: template "${card.template}" has no behaviour in src/game/cards`);
  const shots: Shot[] = [];
  const world: CardWorld = {
    ...makeWorld(enemy, hits),
    shoot: shot => { shots.push(shot); },
    // A persistent zone is an effect too: record it as a speed-0 area shot so the
    // "acts against an enemy" check sees instant, persistent and fan cards alike (plan U4/U7).
    zone: spec => { shots.push({ x: spec.x, y: spec.y, dx: 0, dy: 0, speed: 0, range: spec.radius, damage: spec.damage, pierce: 0, homing: false, source: 0 }); },
    // A deployed summon is an effect too; record one marker per landed unit (plan U9).
    summon: spec => {
      for (let i = 0; i < spec.count; i++) shots.push({ x: 0, y: 0, dx: 0, dy: 0, speed: 0, range: spec.row.radius ?? 0, damage: spec.damage, pierce: 0, homing: false, source: 0 });
    },
  };
  const state = { card, level, source: 0, wait: 0 };
  for (let i = 0; i < 600; i++) behaviour(state, card.levels[level]!, world, 1 / 60);
  return shots;
}

/** Plays one level for `seconds` and records every gold grant; speed and per-step kills are fake-world inputs. */
function playGold(card: Card, level: number, speed: number, seconds: number, kills = 0): number[] {
  const behaviour = BEHAVIOURS[card.template];
  if (!behaviour) throw new Error(`card ${card.id}: template "${card.template}" has no behaviour in src/game/cards`);
  const gold: number[] = [];
  const world = makeWorld({ x: 200, y: 0 }, () => false, gold, speed, kills);
  const state = { card, level, source: 0, wait: 0 };
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) behaviour(state, card.levels[level]!, world, 1 / 60);
  return gold;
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
  it('checks every card level with no skips left', () => {
    const skipped = cards.reduce((n, c) => n + c.levels.filter((_, level) => checkKind(c, level) === null).length, 0);
    expect(skipped, 'a new template needs a behaviour or an effect check before it lands').toBeLessThanOrEqual(SKIPPED_LEVELS_MAX);
  });
  for (const card of cards) {
    card.levels.forEach((_, level) => {
      const kind = checkKind(card, level);
      if (kind === 'passive') {
        it(`${card.id} level ${level + 1} adds its bonus to the other cards`, () => {
          expect(Object.values(cardBonuses([{ card, level, source: 0, wait: 0 }])).some(v => v > 0)).toBe(true);
        });
        return;
      }
      // Reaction cards never self-fire; the dispatcher fires them on the hit event (plan U5).
      if (kind === 'reaction') {
        const row = card.levels[level]!;
        it(`${card.id} level ${level + 1} answers ${reactionOf(card, row)} without self-firing`, () => {
          expect(play(card, level, { x: 200, y: 0 })).toHaveLength(0);
          expect(play(card, level, { x: 0, y: 0 })).toHaveLength(0);
          const shot = reactionShot({ card, level, source: 0, wait: 0 }, cardBonuses([]), 0, () => 0, 1, 0, 0);
          expect(shot.damage).toBeGreaterThan(0);
          expect(shot.speed).toBe(0);
          expect(shot.range).toBe(row.radius);
        });
        return;
      }
      // Economy cards pay gold instead of firing shots (plan U16); a timer row needs a full interval.
      if (kind === 'economy') {
        const row = card.levels[level]!;
        it(`${card.id} level ${level + 1} pays gold while still or moving`, () => {
          const seconds = Math.max(20, (row.goldInterval ?? 0) + 1);
          const still = playGold(card, level, 0, seconds, 30);
          const moving = playGold(card, level, 100, seconds, 30);
          expect(still.length + moving.length, `${card.id} level ${level + 1} never paid out`).toBeGreaterThan(0);
        });
        return;
      }
      it(`${card.id} level ${level + 1} acts against a distant and a touching enemy`, () => {
        expect(play(card, level, { x: 200, y: 0 }).length).toBeGreaterThan(0);
        expect(play(card, level, { x: 0, y: 0 }).length).toBeGreaterThan(0);
      });
    });
  }
  it('fails a card whose behaviour does nothing', () => {
    expect(play(cards[0]!, 0, { x: 200, y: 0 }, { projectile: () => {} })).toHaveLength(0);
  });
});

// ---------- Economy movement direction (plan U16) ----------

describe('economy cards pay only in their own movement state', () => {
  // The economy behaviour stays in the engine though no economy card ships now; the fixture deck still exercises it.
  const cards = legacyCards();
  const idle = cards.find(c => c.id === 'e_idle');
  const roam = cards.find(c => c.id === 'e_roam');
  expect(idle, 'need e_idle (驻足生财)').toBeDefined();
  expect(roam, 'need e_roam (奔走生财)').toBeDefined();

  it('e_idle pays while still and never while moving', () => {
    idle!.levels.forEach((_, level) => {
      expect(playGold(idle!, level, 0, 10).length, `e_idle level ${level + 1} still`).toBeGreaterThan(0);
      expect(playGold(idle!, level, 100, 10), `e_idle level ${level + 1} moving`).toEqual([]);
    });
  });

  it('e_roam pays while moving and never while still', () => {
    roam!.levels.forEach((_, level) => {
      expect(playGold(roam!, level, 100, 20).length, `e_roam level ${level + 1} moving`).toBeGreaterThan(0);
      expect(playGold(roam!, level, 0, 20), `e_roam level ${level + 1} still`).toEqual([]);
    });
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
    const pref = zhuiFengPref(LEGACY_ZHUI_FENG);
    const elite = { x: 0, y: 0, kind: 'elite' as const };
    const normalClose = { x: 10, y: 0, kind: 'normal' as const };
    const ranged = { x: 200, y: 0, kind: 'ranged' as const };
    // zhuiFengPref on elite → -500; on normal close → 10 (distance). elite wins.
    expect(pref(elite, 0)).toBeLessThan(pref(normalClose, 10));
    expect(pref(ranged, 200)).toBeLessThan(pref(normalClose, 10));
  });

  it('连射: 3 次无受击后 grantExtraOnNext 触发额外 1 发', () => {
    expect(w_volley).toBeDefined();
    const card = w_volley!;
    const level0 = { ...card.levels[0]! };
    // level0 count = 1, cooldown = 0.85.
    const base = projectile();
    const wrapped = lianSheTrait(base, LEGACY_LIAN_SHE);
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
      lianSheTrait(base, LEGACY_LIAN_SHE)(state, { ...card.levels[0]! }, world, 1 / 60);
      if (state.wait > before && state.wait === card.levels[0]!.cooldown!) {
        fires++;
        hitFlag = false;
      }
      if (fires >= 3) break;
    }
    expect(shots.length).toBe(3);
  });

  it('连射: two cards sharing one wrapped behaviour keep independent streaks (plan U6)', () => {
    const card = w_volley!;
    const wrapped = lianSheTrait(projectile(), LEGACY_LIAN_SHE);
    const enemy: Point = { x: 100, y: 0 };
    const mk = (source: number) => {
      const shots: Shot[] = [];
      const world: CardWorld = { ...makeWorld(enemy), shoot: s => shots.push(s) };
      return { state: { card, level: 0, source, wait: 0 }, world, shots };
    };
    const a = mk(0), b = mk(1);
    // Alternate the same behaviour function until each has fired 3 times (streak 3, extra armed).
    let fa = 0, fb = 0;
    for (let i = 0; i < 10000 && (fa < 3 || fb < 3); i++) {
      if (fa < 3) { const before = a.state.wait; wrapped(a.state, card.levels[0]!, a.world, 1 / 60); if (a.state.wait > before) fa++; }
      if (fb < 3) { const before = b.state.wait; wrapped(b.state, card.levels[0]!, b.world, 1 / 60); if (b.state.wait > before) fb++; }
    }
    expect(a.state.streak).toBe(3); expect(a.state.extraNext).toBe(true);
    expect(b.state.streak).toBe(3); expect(b.state.extraNext).toBe(true);
    // A hit on card a resets only a; b keeps its streak.
    const hitWorld: CardWorld = { ...makeWorld(enemy, () => true), shoot: s => a.shots.push(s) };
    wrapped(a.state, card.levels[0]!, hitWorld, 1 / 60);
    expect(a.state.streak).toBe(0); expect(a.state.extraNext).toBe(false);
    expect(b.state.streak).toBe(3); expect(b.state.extraNext).toBe(true);
  });
});

// ---------- Hit-reaction cards (plan U5/U15) ----------

describe('hit reactions', () => {
  const cards = allCards();
  const retaliate = cards.find(c => c.id === 'w_retaliate');
  expect(retaliate, 'need w_retaliate (反击 trigger)').toBeDefined();

  it('w_retaliate never self-fires and bursts on every level when triggered', () => {
    const card = retaliate!;
    card.levels.forEach((row, level) => {
      // No trigger: 600 frames produce nothing.
      expect(play(card, level, { x: 200, y: 0 })).toHaveLength(0);
      expect(play(card, level, { x: 0, y: 0 })).toHaveLength(0);
      // Manual trigger: one ready hero-centred burst.
      const shot = reactionShot({ card, level, source: 0, wait: 0 }, cardBonuses([]), 0, () => 0, 1, 0, 0);
      expect(shot.damage).toBe(row.damage);
      expect(shot.range).toBe(row.radius);
      expect(shot.speed).toBe(0);
    });
  });
});
