// The outer silhouette of each ground pickup (plan U12): the three drops are cut
// from their GameIcons.net icon paths (CC BY 3.0), the coin and the xp shard keep
// their plain cut shapes, so no two pickups share one base plate and every one
// still reads at a glance once the colours are gone. Pure geometry, shared by the
// batch atlas, the fx figures and the desaturated-silhouette guard test.
import { flattenPath, regular, type Point } from '../core';
import { iconPath, pickupIcon } from '../content';

/** The three icon-cut drops, in the order the batch atlas bakes them. */
export const PICKUP_DROPS = ['heal', 'magnet', 'bomb'] as const;
export type PickupDrop = (typeof PICKUP_DROPS)[number];

/** Every pickup silhouette the guard test compares. */
export type PickupSilhouette = PickupDrop | 'gold' | 'xp';

/** Logical radius the icon silhouettes are cut at (fits its atlas cell with its outline and shadow). */
const ICON_RADIUS = 30;

/**
 * The polygons of one pickup's silhouette, centred on the origin: an icon's
 * flattened sub-paths for the drops, the plain cut shapes for the coin and the
 * shard. Filling them all gives the shape the player sees desaturated.
 */
export function pickupPolys(kind: PickupSilhouette): Point[][] {
  if (kind === 'gold') return [regular(4, 13)];
  if (kind === 'xp') return [regular(8, 8)];
  return flattenPath(iconPath(pickupIcon(kind))).map(poly =>
    poly.map(([x, y]): Point => [((x - 256) / 256) * ICON_RADIUS, ((y - 256) / 256) * ICON_RADIUS]));
}
