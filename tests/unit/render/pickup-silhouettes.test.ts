// Plan U12/R10: once the colours are gone, no two ground pickups may read as one
// blob. Each pickup's outer silhouette is rasterised to a mask and every pair must
// stay under the same IoU cap the summon silhouettes use (summon_looks: 0.75).
// The old bomb and heal shared one octagonal plate — that is exactly the shape of
// failure this guards against.
import { describe, expect, it } from 'vitest';
import { SUMMON_LOOKS } from '../../../src/content';
import { pickupPolys, type PickupSilhouette } from '../../../src/render/pickup-shapes';
import { iou, maskOf } from '../../../src/render/summons/silhouettes';

const KINDS: PickupSilhouette[] = ['heal', 'magnet', 'bomb', 'gold'];
const masks = new Map(KINDS.map(kind => [kind, maskOf(pickupPolys(kind))]));

describe('pickup silhouettes (U12)', () => {
  it('cuts every pickup from real paper — no empty or degenerate silhouette', () => {
    for (const kind of KINDS) {
      expect(pickupPolys(kind).length, `${kind} has outline polygons`).toBeGreaterThan(0);
      expect(masks.get(kind)!.some(v => v === 1), `${kind} covers area`).toBe(true);
    }
  });

  it('keeps every pair of the four pickups under the shared IoU threshold', () => {
    const cap = SUMMON_LOOKS.states.silhouette_max_iou;
    const bad: string[] = [];
    for (let i = 0; i < KINDS.length; i++) {
      for (let j = i + 1; j < KINDS.length; j++) {
        const v = iou(masks.get(KINDS[i]!)!, masks.get(KINDS[j]!)!);
        if (v >= cap) bad.push(`${KINDS[i]}~${KINDS[j]} ${v.toFixed(2)}`);
      }
    }
    expect(bad, `pickup pairs at or above the ${cap} cap`).toEqual([]);
  });

  it('reads the bomb and the health pack apart even desaturated', () => {
    const v = iou(masks.get('bomb')!, masks.get('heal')!);
    expect(v).toBeLessThan(SUMMON_LOOKS.states.silhouette_max_iou);
  });
});
