// The hero's attacks in flight, cut as the card's own geometry (Area F plan
// U14/KTD13): every form × paper pair is baked into a texture once, and the
// bullet's source slot is resolved through the run's card states — the rules
// never carry a visual field. Boomerangs and gears turn by their look's spin.
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { CARD, star, regular, type Point } from '../../core';
import type { AttackLook } from '../../content';
import type { Interpolator } from '../interp';
import { cut } from './cut';

/** What a flying blade needs to be drawn; game's Bullet fits it. */
export interface BladeLook { x: number; y: number; dx: number; dy: number; speed: number; crit?: boolean; source?: number }

/** The look of one bullet, resolved by the caller from its source card. */
export type LookOf = (bullet: BladeLook) => AttackLook | undefined;

export interface Flight {
  view: Container;
  /**
   * Draws the blades; with an interpolator and alpha they glide between steps.
   * `time` is the battle clock in seconds, so spinning forms keep turning.
   */
  draw(bullets: readonly BladeLook[], alpha?: number, interp?: Interpolator, lookOf?: LookOf, time?: number): void;
}

/** A plain blade, the fallback when a bullet has no resolved card look. */
export const DEFAULT_FLIGHT_LOOK: AttackLook = { form: 'sword', color: 'blue', trail: 'none', impact: 'pulse', spin: 0, scale: 1 };

const BLADE: Point[] = [[20, 0], [-7, -6], [-13, 0], [-7, 6]];

/** A crescent: an outer arc sweeping back along a shorter inner arc. */
function crescentPoints(): Point[] {
  const outer: Point[] = [], inner: Point[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = -1.25 + (2.5 * i) / 12;
    outer.push([Math.cos(a) * 14, Math.sin(a) * 14]);
    inner.push([Math.cos(a) * 7.5, Math.sin(a) * 7.5]);
  }
  return [...outer, ...inner.reverse()];
}

/** The jagged fireball: a rough-starred round body. */
function fireballPoints(): Point[] {
  return star(11, 12, 10.5, 0.35);
}

/** The silhouette each form is cut from. */
const SILHOUETTES: Readonly<Record<string, readonly Point[]>> = {
  sword: BLADE,
  fireball: fireballPoints(),
  crescent: crescentPoints(),
  needle: [[15, 0], [-6, -2], [-11, 0], [-6, 2]],
  orb: regular(12, 9),
  gear: star(10, 12, 9.5, 0.15),
  beam: [[26, 0], [8, -3.5], [-12, -2], [-16, 0], [-12, 2], [8, 3.5]],
  spark: [[14, 0], [3, -7], [-1, -2.5], [-14, 0], [-1, 2.5], [3, 7]],
  hammer: [[14, -8], [14, 8], [3, 8], [3, 4], [-14, 4], [-14, -4], [3, -4], [3, -8]],
  coin: regular(12, 8),
  star: star(5, 13, 6, 0.1),
};

/** The pale core each form shows inside its paper body; `radius` 0 means none. */
const CORES: Readonly<Record<string, number>> = {
  fireball: 5.5, orb: 3.8, gear: 3, coin: 0, ring: 0, star: 3, crescent: 0,
};

/**
 * One baked shape: the silhouette lit by a pale core. A ring is stroked
 * instead of filled so the hole stays open.
 */
function piece(form: string, color: string, crit: boolean): Container {
  if (form === 'ring') {
    const node = new Container();
    const shadow = new Graphics().circle(2, 3, 11).stroke({ color: '#372612', width: 4, alpha: 0.2 });
    node.addChild(shadow, new Graphics().circle(0, 0, 11).stroke({ color, width: 4 }));
    return node;
  }
  const points = SILHOUETTES[form] ?? BLADE;
  const node = cut(points, color, 4, 0.5);
  const core = crit ? 4.5 : (CORES[form] ?? 0);
  if (core > 0) {
    const dots = new Graphics().circle(0, 0, core).fill(CARD);
    if (!crit) dots.circle(0, 0, core * 0.45).fill(color);
    node.addChild(dots);
  }
  return node;
}

/** `bake` paints a piece once into a texture (FxStage.bake). */
export function makeFlight(bake: (node: Container) => Texture): Flight {
  const view = new Container(), pool: Sprite[] = [];
  const textures = new Map<string, Texture>();
  const texture = (form: string, color: string, crit: boolean): Texture => {
    const key = `${form}:${color}:${crit ? 1 : 0}`;
    let found = textures.get(key);
    if (!found) { found = bake(piece(form, color, crit)); textures.set(key, found); }
    return found;
  };
  return {
    view,
    draw(bullets, alpha = 1, interp, lookOf, time = 0) {
      let n = 0;
      for (const b of bullets) {
        if (b.speed <= 0) continue;
        const look = lookOf?.(b) ?? DEFAULT_FLIGHT_LOOK;
        let sprite = pool[n];
        if (!sprite) { sprite = new Sprite(texture('sword', 'blue', false)); sprite.anchor.set(0.5); view.addChild(sprite); pool.push(sprite); }
        sprite.texture = texture(look.form, look.color, b.crit === true);
        sprite.visible = true;
        if (interp) {
          const spot = interp.pos(b, b.x, b.y, alpha);
          sprite.position.set(spot[0], spot[1]);
        } else sprite.position.set(b.x, b.y);
        sprite.rotation = Math.atan2(b.dy, b.dx) + (look.spin > 0 ? time * look.spin : 0);
        const scale = look.scale * (b.crit ? 1.3 : 1);
        sprite.scale.set(scale);
        n++;
      }
      for (let i = n; i < pool.length; i++) pool[i]!.visible = false;
    },
  };
}
