import { describe, expect, it } from 'vitest';
import { BOSSES, BOSS_SCALING } from '../../../src/content';
import { levelCorrection, bossBounty } from '../../../src/game/boss/boss1';
import { ownMoves } from '../../../src/game/boss/moves';
import type { HazardShapeData } from '../../../src/game';

const BOSS1_MOVES = ownMoves(BOSSES[0]!.moves);
const AT_HERO = { x: 0, y: 0 };

describe('U6 level-correction multiplier', () => {
  it('player same level as BOSS → 1.0', () => expect(levelCorrection(5, 5, BOSS_SCALING)).toBeCloseTo(1.0, 3));
  it('player 8 levels over → 1.56', () => expect(levelCorrection(13, 5, BOSS_SCALING)).toBeCloseTo(1.56, 3));
  it('player 12 levels over → 1.84, with no 1.56 cap (R4)', () => expect(levelCorrection(17, 5, BOSS_SCALING)).toBeCloseTo(1.84, 3));
  it('player 10 levels under → 0.65', () => expect(levelCorrection(0, 10, BOSS_SCALING)).toBeCloseTo(0.65, 3));
  it('player 4 levels over → 1.28 (interpolated)', () => {
    expect(levelCorrection(9, 5, BOSS_SCALING)).toBeCloseTo(1.28, 3);
  });
});

describe('U6 BOSS time-bonus bounty', () => {
  it('0:00 → the early bounty multiple', () => {
    const b = bossBounty(0, BOSS_SCALING);
    const gold = Math.round(BOSS_SCALING.bountyBase * BOSS_SCALING.bountyEarlyMult);
    expect(b.gold).toBe(gold * BOSS_SCALING.bountyGoldScale);
    expect(b.xp).toBe(gold);
  });
  it('7:00 → the base bounty', () => {
    const b = bossBounty(420, BOSS_SCALING);
    expect(b.gold).toBe(BOSS_SCALING.bountyBase * BOSS_SCALING.bountyGoldScale);
  });
  it('14:00 → the late floor', () => {
    const b = bossBounty(840, BOSS_SCALING);
    expect(b.gold).toBe(Math.round(BOSS_SCALING.bountyBase * BOSS_SCALING.bountyLateFloor) * BOSS_SCALING.bountyGoldScale);
  });
});

describe('U6 BOSS1 move list (M2)', () => {
  it('alternates the two regular moves and leaves the critical entry empty', () => {
    // The opening new move (R4) leads the loop, so it shows with zero cuts.
    expect(BOSS1_MOVES.map(m => m.id)).toEqual(['triple-charge', 'cross-lines', 'sword-ring']);
    expect(BOSS1_MOVES[1]!.action).toBe('shapes');
    expect(BOSS1_MOVES[2]!.action).toBe('expandingRing');
    expect(BOSSES[0]!.critical.entry).toEqual([]);
    expect(BOSSES[0]!.critical.threshold).toBe(0.5);
    expect(BOSSES[0]!.critical.moves.map(m => m.id)).toEqual(['encircle', 'triple-charge', 'cross-lines-twin', 'sword-ring']);
    expect(BOSSES[0]!.critical.moves[2]!.action).toBe('sequence');
  });
  it('cross-lines draws a perpendicular pair through the hero snapshot point', () => {
    const cross = BOSS1_MOVES.find(m => m.id === 'cross-lines')!;
    const hzs = cross.hazards(0, 0, Math.random, AT_HERO);
    expect(hzs).toHaveLength(2);
    expect(hzs.every(h => h.shape === 'line')).toBe(true);
    const lines = hzs.filter((h): h is Extract<HazardShapeData, { shape: 'line' }> => h.shape === 'line');
    const angles = lines.map(h => Math.atan2(h.y2 - h.y1, h.x2 - h.x1));
    expect(Math.abs(angles[0]! - angles[1]!)).toBeCloseTo(Math.PI / 2, 6);
    for (const h of lines) {
      // Midpoint of each long line is the hero's cast-time spot.
      expect((h.x1 + h.x2) / 2).toBeCloseTo(AT_HERO.x, 6);
      expect((h.y1 + h.y2) / 2).toBeCloseTo(AT_HERO.y, 6);
      expect(Math.hypot(h.x2 - h.x1, h.y2 - h.y1)).toBeCloseTo(1400, 6);
    }
  });
  it('cross-lines-twin warns a second cross rotated 45° after the first', () => {
    const twin = ownMoves(BOSSES[0]!.critical.moves).find(m => m.id === 'cross-lines-twin')!;
    const groups = twin.shapeGroups!(0, 0, () => 0.5, AT_HERO);
    expect(groups).toHaveLength(2);
    const angleOf = (g: readonly { shape: string; x1?: number; y1?: number; x2?: number; y2?: number }[]): number => {
      const h = g[0]!;
      return Math.atan2((h.y2 ?? 0) - (h.y1 ?? 0), (h.x2 ?? 0) - (h.x1 ?? 0));
    };
    expect(angleOf(groups[1]!) - angleOf(groups[0]!)).toBeCloseTo(0.7854, 6);
    expect(twin.params!.rewarn).toBe(BOSSES[0]!.critical.moves.find(m => m.id === 'cross-lines-twin')!.params!.rewarn);
  });
  it('sword-ring sweeps 60→420 with 3 gaps and the planned timings', () => {
    const sr = BOSS1_MOVES.find(m => m.id === 'sword-ring')!;
    const hzs = sr.hazards(0, 0, Math.random, AT_HERO);
    const ring = hzs[0]!;
    expect(ring.shape).toBe('swordRing');
    if (ring.shape === 'swordRing') {
      expect(ring.innerRadius).toBe(60);
      expect(ring.outerRadius).toBe(420);
      const totalGap = ring.gaps * ring.gapWidth;
      const gapShare = (BOSSES[0]!.critical.moves.find(m => m.id === 'sword-ring')!.shapes[0] as { gapShare?: number }).gapShare!;
    expect(totalGap).toBeCloseTo(gapShare * 2 * Math.PI, 3);
    }
    expect(sr.params).toMatchObject({ band: 40, expand: 1.2 });
    const criticalRing = ownMoves(BOSSES[0]!.critical.moves).find(m => m.id === 'sword-ring')!;
    expect(criticalRing.params!.gapStep).toBe(0.5236);
  });
});
