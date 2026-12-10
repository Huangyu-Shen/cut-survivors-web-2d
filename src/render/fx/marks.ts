// The verdict marks above enemies (Area F plan U18): one slash per stack, up to
// two, from a fixed sprite pool of pre-baked claw cuts. The cap comes from
// attack_looks.json, so a 2000-enemy field never grows this layer past its budget.
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { CARD, INK } from '../../core';
import { ATTACK_MARK_CAP } from '../../content';

/** One marked enemy, already resolved to its interpolated position and mark colour. */
export interface MarkSpot {
  /** Already interpolated by the caller, so the mark never lags the drawn enemy. */
  x: number; y: number; radius: number;
  /** Stacks under the burst threshold: only 1–2 are ever drawn. */
  count: number;
  color: string;
}

export interface Marks {
  view: Container;
  /** Draws the marks above the crowd; `time` lets them breathe without stepping the rules. */
  draw(spots: readonly MarkSpot[], time?: number): void;
  /** Marks drawn this frame, for stats(). */
  count(): number;
}

/** How many slashes one enemy shows at most; the third stack bursts instead. */
const MAX_PER_ENEMY = 2;
/** Height above the enemy's body where the first slash sits. */
const LIFT = 12;
/** The claws are drawn larger than the enemy so the stack count reads at a glance. */
const SCALE = 1.3;

/**
 * Builds the mark layer over `bake`; every colour is baked once into a small
 * three-cut claw and shared by all sprites of that colour.
 */
export function makeMarks(bake: (node: Container) => Texture): Marks {
  const view = new Container(), pool: Sprite[] = [];
  const textures = new Map<string, Texture>();
  const texture = (color: string): Texture => {
    let found = textures.get(color);
    if (!found) { found = bake(claw(color)); textures.set(color, found); }
    return found;
  };
  let drawn = 0;
  return {
    view,
    draw(spots, time = 0) {
      let n = 0;
      for (const spot of spots) {
        const stacks = Math.min(MAX_PER_ENEMY, Math.max(0, spot.count));
        const { x, y } = spot;
        for (let i = 0; i < stacks && n < ATTACK_MARK_CAP; i++) {
          let sprite = pool[n];
          if (!sprite) { sprite = new Sprite(texture(spot.color)); sprite.anchor.set(0.5); view.addChild(sprite); pool.push(sprite); }
          sprite.texture = texture(spot.color);
          sprite.visible = true;
          sprite.position.set(x + (i === 0 ? -3 : 5), y - spot.radius - LIFT - i * 5 - Math.sin(time * 4 + n) * 1.4);
          sprite.rotation = -0.5 + i * 0.32;
          sprite.scale.set(SCALE);
          sprite.alpha = i === 0 ? 1 : 0.82;
          n++;
        }
      }
      for (let i = n; i < pool.length; i++) pool[i]!.visible = false;
      drawn = n;
    },
    count: () => drawn,
  };
}

/** A baked claw: two long cuts over a shorter third, with a pale full-stack notch. */
function claw(color: string): Container {
  const node = new Container();
  const g = new Graphics();
  // A dark under-stroke keeps the claw legible on pale enemies and on paper.
  g.moveTo(-8, 4).lineTo(7, -5).stroke({ color: INK, width: 5.4, cap: 'round', alpha: 0.35 });
  g.moveTo(-8, 4).lineTo(7, -5).stroke({ color, width: 4.2, cap: 'round' });
  g.moveTo(-7, 7).lineTo(8, -1).stroke({ color, width: 3.6, cap: 'round' });
  g.moveTo(-4, 8).lineTo(5, 3).stroke({ color, width: 2.8, cap: 'round' });
  g.circle(6, -6, 2).fill(CARD);
  node.addChild(g);
  return node;
}
