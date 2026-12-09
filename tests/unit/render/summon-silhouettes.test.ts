// Area D plan U9/KTD13: no two summons, and no summon and an old generic paper shape, may read as one blob.
import { describe, expect, it } from 'vitest';
import { SHAPES, type ShapeName } from '../../../src/core';
import { SUMMON_LOOKS } from '../../../src/content';
import { FIGURES } from '../../../src/render/summons/figures';
import { iou, maskOf, silhouetteMask } from '../../../src/render/summons/silhouettes';

const ids = Object.keys(FIGURES);
const masks = new Map(ids.map(id => [id, silhouetteMask(FIGURES[id]!)]));
/** The old generic shapes a summon used to be hashed onto: every shape but the hero's and the BOSS's. */
const OLD = (Object.keys(SHAPES) as ShapeName[]).filter(name => name !== 'hero' && name !== 'boss');
const oldMask = (name: ShapeName): Uint8Array => maskOf([SHAPES[name].map(([x, y]) => [x!, y!] as [number, number])]);

describe('summon silhouettes', () => {
  it('measures a mask as identical to itself and empty against nothing', () => {
    const a = masks.get('s_bull')!;
    expect(iou(a, a)).toBe(1);
    expect(iou(a, new Uint8Array(a.length))).toBe(0);
    expect(a.some(v => v === 1)).toBe(true);
  });

  it('keeps every pair of the eleven summons under the data threshold', () => {
    expect(ids).toHaveLength(11);
    const bad: string[] = [];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const v = iou(masks.get(ids[i]!)!, masks.get(ids[j]!)!);
        if (v >= SUMMON_LOOKS.states.silhouette_max_iou) bad.push(`${ids[i]}~${ids[j]} ${v.toFixed(2)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('keeps every summon under the threshold against each of the old eight shapes', () => {
    expect(OLD).toHaveLength(8);
    const bad: string[] = [];
    for (const id of ids) {
      for (const name of OLD) {
        const v = iou(masks.get(id)!, oldMask(name));
        if (v >= SUMMON_LOOKS.states.legacy_max_iou) bad.push(`${id}~${name} ${v.toFixed(2)}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
