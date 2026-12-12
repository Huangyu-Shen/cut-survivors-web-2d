import { describe, expect, it } from 'vitest';
import { BOSSES, CHARACTERS, CUT_MOVES, ENEMIES, LAYERS, XP_CURVE, BULLETS, LOOT } from '../../../src/content';
import { bossEnemy, createRun, enterPortal, isInside, stepRun, type Run } from '../../../src/game';
import { cutMoves } from '../../../src/game/boss/cutmoves';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const def = BOSSES[0]!;
const NO_INPUT = { vx: 0, vy: 0 };

function fightWith(sealed: string[]): Run {
  const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 3, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES, bullets: BULLETS, loot: LOOT, bossDefs: BOSSES, cutMoves: CUT_MOVES });
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  run.clock.elapsed = def.portal.appearAt;
  const tick = () => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, NO_INPUT, 1 / 60); };
  tick();
  run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
  tick();
  enterPortal(run);
  return run;
}

describe('BOSS moves from cut cards', () => {
  it('adds one move per cut card to the BOSS cut track', () => {
    const bare = fightWith([]), cut = fightWith(['w_volley', 'w_fan']);
    expect(cut.boss.tracks.cut.moves.length).toBe(bare.boss.tracks.cut.moves.length + 2);
    expect(cut.boss.tracks.cut.moves.map(m => m.id)).toContain('cut:w_volley');
  });

  it('gives a move the warning and cooldown its card names, and never less than the minimum warning', () => {
    const moves = cutMoves(['w_volley', 'w_nway'], CARDS, CUT_MOVES);
    expect(moves.map(m => [m.warning, m.cooldown])).toEqual([[0.8, 1.6], [0.6, 1.8]]);
  });

  it('makes a second card of the same behaviour weaker, but never below the floor', () => {
    const [first, second, third] = cutMoves(['w_volley', 'w_nway', 'w_lightbeam'], CARDS, CUT_MOVES);
    expect(first!.damage).toBe(14);
    expect(second!.damage).toBeCloseTo(11 * CUT_MOVES.decay);
    expect(third!.damage).toBeCloseTo(26 * Math.max(CUT_MOVES.decayFloor, CUT_MOVES.decay ** 2));
  });

  it('takes no more cut cards than the tuning allows', () => {
    const many = ['w_volley', 'w_nway', 'w_fan', 'w_gas', 'w_firepool', 'w_icearray', 'w_lightbeam'];
    expect(cutMoves(many, CARDS, CUT_MOVES)).toHaveLength(CUT_MOVES.maxCuts);
  });

  it('ignores a cut id that is not in the card table', () => {
    expect(cutMoves(['nope'], CARDS, CUT_MOVES)).toEqual([]);
  });

  it('aims a single-shot move at the hero, so standing still gets hit', () => {
    const run = fightWith([]);
    const [move] = cutMoves(['w_lightbeam'], CARDS, CUT_MOVES);
    const boss = bossEnemy(run)!;
    const hazards = move!.hazards(boss.x, boss.y, run.rng, run.player);
    expect(hazards.some(h => isInside(h, run.player.x, run.player.y))).toBe(true);
  });

  it('lands a cut card attack on a hero who stays put, for the card damage', () => {
    const run = fightWith(['w_icearray']);
    run.boss.tracks.own.moves = [];
    run.boss.tracks.cut.moves = run.boss.tracks.cut.moves.filter(m => m.id === 'cut:w_icearray');
    run.player.armor = 0; run.player.shield = 0;
    const boss = bossEnemy(run)!;
    boss.speed = 0; boss.x = run.player.x + 600; boss.y = run.player.y;
    const hp = run.player.hp;
    for (let i = 0; i < 60 * 12 && run.player.hp === hp; i++) { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, NO_INPUT, 1 / 60); }
    expect(run.player.hp).toBeLessThan(hp);
    expect(hp - run.player.hp).toBeGreaterThanOrEqual(1);
  });
});
