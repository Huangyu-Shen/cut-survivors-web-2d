// The three particle sheets the battle's crowd is drawn with (Area D plan KTD1,
// KTD4, KTD5): the ordinary enemies in their crowd layer, the pickups in the
// pickups slot, and the enemy shots inside the warnings layer. The sheets grow
// on demand but never shrink; a measured run should never trigger a growth.
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { Layers } from '../fx/layers';
import { sheet, type Sheet } from '../horde/particles';
import type { BatchAtlas } from './atlas';

/** Starting particle counts, computed from content by the caller. */
export interface BatchCaps {
  crowd: number;
  loot: number;
  foeShots: number;
}

/** How many particles each sheet drew this frame. */
export interface BatchCounts {
  crowd: number;
  loot: number;
  foeShots: number;
}

/** Starting slots for heal, magnet and bomb pickups; rarely more than a handful lie about. */
const DROP_CAP = 32;

/** What the battle exposes through stats().batch for the end-to-end checks. */
export interface BatchStats extends BatchCounts {
  /** Crowd particles drawn in the hit-flash frame this frame. */
  flash: number;
  overflow: number;
  leaks: number;
}

export interface Batch {
  readonly crowd: Sheet;
  readonly loot: Sheet;
  /** Heal, magnet and bomb, drawn above the fight so nothing buries them. */
  readonly drops: Sheet;
  readonly foeShots: Sheet;
  /** Times a sheet had to grow since the battle began; a measured run needs 0. */
  readonly overflow: number;
  ensureCrowd(n: number): void;
  ensureLoot(n: number): void;
  ensureDrops(n: number): void;
  ensureFoeShots(n: number): void;
  /** Particles in use in each sheet this frame. */
  counts(): BatchCounts;
  /** Sprites left in the crowd, warnings and pickup layers; the batch itself adds none. */
  leaks(): number;
}

/** Every sprite anywhere under a container, the container itself included. */
function spritesIn(node: Container): number {
  let total = node instanceof Sprite ? 1 : 0;
  for (const child of node.children) total += spritesIn(child as Container);
  return total;
}

/**
 * Builds the batch sheets over an already-painted atlas, hanging each in the layer
 * it replaces. The caller writes entities into the sheets each frame.
 *
 * @example
 * const batch = makeBatch(atlas, { crowd: 2300, loot: 400, foeShots: 150 }, fx.layers, pickupLayer);
 */
export function makeBatch(atlas: BatchAtlas, caps: BatchCaps, layers: Layers, pickupSlot: Container): Batch {
  const first = atlas.crowd.values().next().value as { normal: readonly Texture[] } | undefined;
  if (!first) throw new Error('the batch atlas has no crowd kinds');
  const crowd = sheet(caps.crowd, first.normal[0]!, atlas.scale);
  const loot = sheet(caps.loot, atlas.loot.xp, atlas.scale);
  const drops = sheet(DROP_CAP, atlas.loot.heal, atlas.scale);
  layers.drops.addChild(drops.view);
  const foeShots = sheet(caps.foeShots, atlas.foeShots[0]!, atlas.scale);
  layers.crowd.addChild(crowd.view);
  // After the ground hazards and pulls, exactly where the old shot sprites sat.
  layers.warnings.addChild(foeShots.view);
  pickupSlot.addChild(loot.view);

  let overflow = 0;
  const grow = (target: Sheet, n: number): void => {
    const before = target.all.length;
    target.ensure(n);
    if (target.all.length > before) overflow += 1;
  };
  return {
    crowd,
    loot,
    drops,
    foeShots,
    get overflow() { return overflow; },
    ensureCrowd: n => grow(crowd, n),
    ensureLoot: n => grow(loot, n),
    ensureDrops: n => grow(drops, n),
    ensureFoeShots: n => grow(foeShots, n),
    counts: () => ({ crowd: crowd.count, loot: loot.count + drops.count, foeShots: foeShots.count }),
    leaks: () => spritesIn(layers.crowd) + spritesIn(layers.warnings) + spritesIn(pickupSlot) + spritesIn(layers.drops),
  };
}
