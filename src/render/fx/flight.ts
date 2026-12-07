// The hero's blades in flight: a pool of sprites sharing two baked paper shapes
// (plain and crit), laid out from the run's bullet list every frame.
import { Container, Sprite, type Texture } from 'pixi.js';
import { BLUE, GOLD } from '../../core';
import { cut } from './cut';

/** What a flying blade needs to be drawn; game's Bullet fits it. */
export interface BladeLook { x: number; y: number; dx: number; dy: number; speed: number; crit?: boolean }

export interface Flight { view: Container; draw(bullets: readonly BladeLook[]): void }

const BLADE: [number, number][] = [[20, 0], [-7, -6], [-13, 0], [-7, 6]];

/** `bake` paints a piece once into a texture (FxStage.bake). */
export function makeFlight(bake: (node: Container) => Texture): Flight {
  const view = new Container(), pool: Sprite[] = [];
  const plain = bake(cut(BLADE, BLUE, 4, 0.5)), crit = bake(cut(BLADE.map(([x, y]): [number, number] => [x * 1.3, y * 1.3]), GOLD, 4, 0.5));
  return {
    view,
    draw(bullets) {
      let n = 0;
      for (const b of bullets) {
        if (b.speed <= 0) continue;
        let sprite = pool[n];
        if (!sprite) { sprite = new Sprite(plain); sprite.anchor.set(0.5); view.addChild(sprite); pool.push(sprite); }
        sprite.texture = b.crit ? crit : plain;
        sprite.visible = true;
        sprite.position.set(b.x, b.y);
        sprite.rotation = Math.atan2(b.dy, b.dx);
        n++;
      }
      for (let i = n; i < pool.length; i++) pool[i]!.visible = false;
    },
  };
}
