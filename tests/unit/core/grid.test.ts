import { describe, expect, it } from 'vitest';
import { makeGrid, makeRng } from '../../../src/core';

const W = 1600, H = 900, CELL = 32, N = 2000;

/** 2000 seeded points, with some placed on cell borders and field edges. */
function points(): [number, number][] {
  const rng = makeRng(7);
  const fixed: [number, number][] = [[0, 0], [W, H], [CELL, CELL], [CELL * 2, 0], [0, H], [W, 0], [-5, 20], [W + 5, H + 5]];
  const random = Array.from({ length: N - fixed.length }, (): [number, number] => [rng() * W, rng() * H]);
  return [...fixed, ...random];
}

function filled(list: [number, number][]) {
  const grid = makeGrid(W, H, CELL, list.length);
  list.forEach(([x, y], i) => grid.insert(i, x, y));
  return grid;
}

function byComparingAll(list: [number, number][], x: number, y: number, r: number): number[] {
  return list.flatMap(([px, py], i) => ((px - x) ** 2 + (py - y) ** 2 <= r * r ? [i] : []));
}

describe('makeGrid', () => {
  const list = points();
  const out = new Int32Array(N);

  it.each([
    ['inside one cell', 700, 400, 10],
    ['on a cell border', CELL, CELL, CELL],
    ['wider than many cells', 800, 450, 250],
    ['in a corner', 0, 0, 60],
    ['past the far corner', W, H, 40],
  ])('finds what comparing every point finds, %s', (_, x, y, r) => {
    const n = filled(list).query(x, y, r, out);
    expect([...out.subarray(0, n)].sort((a, b) => a - b)).toEqual(byComparingAll(list, x, y, r));
  });

  it('finds nothing after clear', () => {
    const grid = filled(list);
    grid.clear();
    expect(grid.query(800, 450, 2000, out)).toBe(0);
  });

  it('stops at the size of the buffer it is given', () => {
    expect(filled(list).query(800, 450, 2000, new Int32Array(5))).toBe(5);
  });
});
