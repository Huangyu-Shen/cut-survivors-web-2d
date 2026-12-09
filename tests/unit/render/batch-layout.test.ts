// Area D plan U2/KTD3: the real batch pieces fit one 2048 sheet at the scale cap,
// and a doubled scale no longer does. Future art growth turns red here, not at
// runtime in the middle of a battle.
import { describe, expect, it } from 'vitest';
import { ENEMIES, RENDER_LOOKS } from '../../../src/content';
import { enemyShape } from '../../../src/render/looks';
import {
  FOE_SHOT_SIDE, PICKUP_SIDES, crowdCellSide, flashFrames, planAtlas, shapeReach, type CellSize, type Placement,
} from '../../../src/render/batch/layout';

const SIDE = 2048;
const FACINGS = RENDER_LOOKS.crowd.facings;

/** Every frame the batch atlas bakes: 9 enemies, the pickups and the enemy shots. */
function realCells(): CellSize[] {
  const cells: CellSize[] = [];
  const normals = ENEMIES.filter(def => def.eliteKind === undefined);
  expect(normals).toHaveLength(9);
  for (const def of normals) {
    const shape = enemyShape(def.id, def.ai);
    const side = crowdCellSide(def, RENDER_LOOKS.crowd.body_scale, RENDER_LOOKS.crowd.lift, shape);
    for (let i = 0; i < FACINGS; i++) cells.push({ width: side, height: side });
    for (let i = 0; i < flashFrames(shape, FACINGS); i++) cells.push({ width: side, height: side });
  }
  for (let i = 0; i < 1 + RENDER_LOOKS.pickups.gold_frames + 3; i++) {
    cells.push({ width: i === 1 ? PICKUP_SIDES.gold : i === 0 ? PICKUP_SIDES.xp : PICKUP_SIDES.card, height: i === 1 ? PICKUP_SIDES.gold : i === 0 ? PICKUP_SIDES.xp : PICKUP_SIDES.card });
  }
  for (let i = 0; i < FACINGS; i++) cells.push({ width: FOE_SHOT_SIDE, height: FOE_SHOT_SIDE });
  return cells;
}

function overlaps(a: Placement, b: Placement): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

describe('planAtlas', () => {
  it('fits the real 9 enemies, the pickups and the enemy shots at the scale cap', () => {
    const plan = planAtlas(realCells(), RENDER_LOOKS.crowd.atlas_max_scale, SIDE);
    expect(plan.fits).toBe(true);
    expect(plan.placements).toHaveLength(realCells().length);
  });

  it('reports no fit once the same pieces are doubled', () => {
    const plan = planAtlas(realCells(), RENDER_LOOKS.crowd.atlas_max_scale * 2, SIDE);
    expect(plan.fits).toBe(false);
  });

  it('places no two cells on top of each other, at either scale', () => {
    for (const scale of [1, RENDER_LOOKS.crowd.atlas_max_scale]) {
      const { placements, fits } = planAtlas(realCells(), scale, SIDE);
      expect(fits).toBe(true);
      for (let i = 0; i < placements.length; i++) {
        for (let j = i + 1; j < placements.length; j++) {
          expect(overlaps(placements[i]!, placements[j]!), `cells ${i} and ${j} at scale ${scale}`).toBe(false);
        }
      }
    }
  });

  it('keeps every placement inside the sheet', () => {
    for (const p of planAtlas(realCells(), RENDER_LOOKS.crowd.atlas_max_scale, SIDE).placements) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x + p.width).toBeLessThanOrEqual(SIDE);
      expect(p.y + p.height).toBeLessThanOrEqual(SIDE);
    }
  });

  it('grows a cell at the requested device scale', () => {
    expect(planAtlas([{ width: 20, height: 10 }], 2, SIDE).placements[0]).toEqual({ x: 0, y: 0, width: 40, height: 20 });
  });
});

describe('crowd cell sizes', () => {
  it('draws each kind at body_scale, never at the old 1.15 outline', () => {
    const chaser = ENEMIES.find(def => def.id === 'chaser')!;
    const side = crowdCellSide(chaser, 0.9, 3, 'tri');
    // 2 × (1.35 × 10 × 0.9 + 3 + 2) = 34.3, rounded up.
    expect(side).toBe(35);
    expect(crowdCellSide(chaser, 0.9, 3, 'tri')).toBeLessThan(crowdCellSide({ ...chaser, radius: 14 }, 0.9, 3, 'tri'));
  });

  it('bakes only a quarter of the flash facings for 4-fold symmetric shapes', () => {
    expect(flashFrames('plus', 16)).toBe(4);
    expect(flashFrames('star', 16)).toBe(4);
    expect(flashFrames('tri', 16)).toBe(16);
    expect(flashFrames('hex', 16)).toBe(16);
  });

  it('knows how far each unit shape reaches', () => {
    expect(shapeReach('tri')).toBeCloseTo(1.35);
    expect(shapeReach('dart')).toBeCloseTo(1.6);
    expect(shapeReach('plus')).toBeGreaterThan(1);
  });
});
