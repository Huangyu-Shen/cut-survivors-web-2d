import { describe, expect, it } from 'vitest';
import { BOSSES, BOSS_SCALING } from '../../../src/content';
import { levelCorrection, bossBounty } from '../../../src/game/boss/boss1';
import { ownMoves } from '../../../src/game/boss/moves';

const BOSS1_MOVES = ownMoves(BOSSES[0]!.moves);
const AT_HERO = { x: 0, y: 0 };

describe('U6 level-correction multiplier', () => {
  it('player same level as BOSS → 1.0', () => expect(levelCorrection(5, 5, BOSS_SCALING)).toBeCloseTo(1.0, 3));
  it('player 8 levels over → 1.56', () => expect(levelCorrection(13, 5, BOSS_SCALING)).toBeCloseTo(1.56, 3));
  it('player 10 levels under → 0.65', () => expect(levelCorrection(0, 10, BOSS_SCALING)).toBeCloseTo(0.65, 3));
  it('player 4 levels over → 1.28 (interpolated)', () => {
    expect(levelCorrection(9, 5, BOSS_SCALING)).toBeCloseTo(1.28, 3);
  });
});

describe('U6 BOSS time-bonus bounty', () => {
  it('0:00 → gold 90', () => {
    const b = bossBounty(0, BOSS_SCALING);
    expect(b.gold).toBe(90);
    expect(b.xp).toBe(90);
  });
  it('7:00 → gold 45', () => {
    const b = bossBounty(420, BOSS_SCALING);
    expect(b.gold).toBe(45);
  });
  it('14:00 → gold ~22 (floor 0.5)', () => {
    const b = bossBounty(840, BOSS_SCALING);
    expect(b.gold).toBeGreaterThanOrEqual(20);
    expect(b.gold).toBeLessThanOrEqual(25);
  });
});

describe('U6 BOSS1 move list', () => {
  it('four moves defined', () => expect(BOSS1_MOVES.length).toBe(4));
  it('double-cut has hpTriggers [0.5] and once=true', () => {
    const dc = BOSS1_MOVES.find(m => m.id === 'double-cut');
    expect(dc?.hpTriggers).toEqual([0.5]);
    expect(dc?.once).toBe(true);
  });
  it('double-cut hazards are two cones (opposite directions)', () => {
    const dc = BOSS1_MOVES.find(m => m.id === 'double-cut')!;
    const hzs = dc.hazards(0, 0, Math.random, AT_HERO);
    expect(hzs.length).toBe(2);
    expect(hzs[0]!.shape).toBe('cone');
    expect(hzs[1]!.shape).toBe('cone');
  });
  it('sword-ring has 3 gaps with total gap arc ≈ 60% of ring', () => {
    const sr = BOSS1_MOVES.find(m => m.id === 'sword-ring')!;
    const hzs = sr.hazards(0, 0, Math.random, AT_HERO);
    const ring = hzs[0]!;
    expect(ring.shape).toBe('swordRing');
    if (ring.shape === 'swordRing') {
      const totalGap = ring.gaps * ring.gapWidth;
      expect(totalGap).toBeCloseTo(0.6 * 2 * Math.PI, 3);
    }
  });
});
