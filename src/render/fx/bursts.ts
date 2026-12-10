// Short effects made of thrown paper: kills, impacts, level-ups, the BOSS coming
// apart. A fixed number of pieces; when all are busy new ones are dropped.
import { Container, Graphics } from 'pixi.js';
import { BLUE, CARD, GOLD, ORANGE, makePool, makeRng, outline, regular, star } from '../../core';
import { ENEMY } from '../../content';
import { easeOut } from './cut';

export interface Bursts {
  view: Container;
  /** Scraps thrown from a death, in the dead thing's colour. */
  shred(x: number, y: number, color: string, count?: number): void;
  /** The strike at the end of a warning of radius r. */
  impact(x: number, y: number, r: number): void;
  levelUp(x: number, y: number): void;
  /** A BOSS or elite of radius r coming apart. */
  collapse(x: number, y: number, r: number): void;
  update(dt: number): void;
  /** How many thrown pieces are in the air. */
  showing(): number;
}

export function makeBursts(capacity = 700): Bursts {
  const view = new Container(), rings = new Container();
  const pool = makePool(capacity), rng = makeRng(23);
  const pieces = Array.from({ length: capacity }, (_, i) => {
    const g = new Graphics().poly(i % 3 ? [7, 0, -5, -5, -3, 6] : [-5, -4, 6, -3, 4, 5, -6, 3]).fill('#ffffff');
    g.visible = false;
    return g;
  });
  view.addChild(rings, ...pieces);
  const vx = new Float32Array(capacity), vy = new Float32Array(capacity), spin = new Float32Array(capacity), left = new Float32Array(capacity), life = new Float32Array(capacity), fall = new Float32Array(capacity), size = new Float32Array(capacity);
  const waves: { node: Graphics; age: number; life: number; from: number; to: number }[] = [];

  function toss(x: number, y: number, color: string, speed: number, seconds: number, scale: number, gravity: number, upward = 0): void {
    const i = pool.take();
    if (i < 0) return;
    const a = rng() * Math.PI * 2, v = speed * (0.35 + rng() * 0.65), p = pieces[i]!;
    p.position.set(x, y);
    p.tint = color;
    p.visible = true;
    p.alpha = 1;
    vx[i] = Math.cos(a) * v;
    vy[i] = Math.sin(a) * v - upward;
    spin[i] = (rng() - 0.5) * 16;
    life[i] = left[i] = seconds * (0.7 + rng() * 0.6);
    size[i] = scale * (0.6 + rng() * 0.8);
    fall[i] = gravity;
  }
  function wave(node: Graphics, x: number, y: number, seconds: number, from: number, to: number): void {
    node.position.set(x, y);
    node.scale.set(from);
    rings.addChild(node);
    waves.push({ node, age: 0, life: seconds, from, to });
  }

  return {
    view,
    shred(x, y, color, count = 6) {
      for (let n = 0; n < count; n++) toss(x, y, n % 4 === 3 ? CARD : color, 230, 0.5, 1, 260);
    },
    impact(x, y, r) {
      wave(new Graphics().poly(star(10, r, r * 0.56).flat()).fill({ color: ENEMY.warning, alpha: 0.85 }), x, y, 0.32, 0.45, 1.12);
      wave(new Graphics().poly(star(10, r * 0.55, r * 0.3, 0.3).flat()).fill(CARD), x, y, 0.22, 0.5, 1.1);
      for (let n = 0; n < 16; n++) toss(x, y, [ENEMY.warning, ENEMY.shot_core, CARD][n % 3]!, r * 4, 0.45, 1, 200);
    },
    levelUp(x, y) {
      wave(new Graphics().poly(regular(24, 100).flat()).stroke({ color: GOLD, width: 9 }), x, y, 0.55, 0.2, 2.4);
      wave(new Graphics().poly(star(8, 74, 40).flat()).fill({ color: GOLD, alpha: 0.6 }), x, y, 0.4, 0.3, 1.5);
      for (let n = 0; n < 40; n++) toss(x, y, [GOLD, BLUE, CARD, ORANGE][n % 4]!, 260, 1, 1.2, 420, 190);
    },
    collapse(x, y, r) {
      wave(new Graphics().poly(outline('boss', r).flat()).stroke({ color: CARD, width: 12 }), x, y, 0.7, 0.6, 3.2);
      wave(new Graphics().poly(star(12, r, r * 0.5).flat()).fill({ color: ENEMY.elite_edge, alpha: 0.8 }), x, y, 0.45, 0.3, 1.8);
      for (let n = 0; n < 160; n++) toss(x + (rng() - 0.5) * r, y + (rng() - 0.5) * r, [ENEMY.boss_layers[0]!, ENEMY.boss_layers[1]!, CARD, ENEMY.shot_core, ENEMY.elite_edge][n % 5]!, 520, 1.4, 2.1, 380, 120);
    },
    update(dt) {
      const drag = Math.exp(-3 * dt);
      for (let i = 0; i < pool.end; i++) {
        if (!pool.alive[i]) continue;
        const p = pieces[i]!;
        left[i]! -= dt;
        if (left[i]! <= 0) {
          p.visible = false;
          pool.free(i);
          continue;
        }
        vx[i]! *= drag;
        vy[i] = vy[i]! * drag + fall[i]! * dt;
        p.x += vx[i]! * dt;
        p.y += vy[i]! * dt;
        p.rotation += spin[i]! * dt;
        // Paper tumbles: its width folds as it falls.
        p.scale.set(size[i]! * (0.35 + Math.abs(Math.cos(p.rotation * 1.7)) * 0.65), size[i]!);
        p.alpha = Math.min(1, left[i]! / (life[i]! * 0.35));
      }
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i]!;
        w.age += dt;
        const k = Math.min(1, w.age / w.life);
        w.node.scale.set(w.from + (w.to - w.from) * easeOut(k));
        w.node.alpha = 1 - k * k;
        if (k >= 1) {
          w.node.destroy();
          waves.splice(i, 1);
        }
      }
    },
    showing: () => pool.count,
  };
}
