// The looks of attacks, one for each way a card or enemy can hurt: a sword
// swing, a pulse over an area, jumping lightning, a beam and an explosion. Each
// is started once and plays itself out.
import { Container, Graphics } from 'pixi.js';
import { BLUE, CARD, GOLD, INK, ORANGE, RED, hash, regular, rough, star, type Point } from '../../core';
import type { BigKind, Budget, Claim } from './budget';
import { easeOut } from './cut';
import { watchCreated } from './pooled';

export interface Attacks {
  view: Container;
  /** A swing of reach r, spread radians across, toward angle. */
  slash(x: number, y: number, angle: number, spread: number, r: number, color?: string): void;
  /** An area going off: a ring of torn paper running out to r. */
  pulse(x: number, y: number, r: number, color?: string): void;
  /** A fan of separate blades sweeping the arc, for a card that fires a cone. */
  fan(x: number, y: number, angle: number, spread: number, r: number, color?: string): void;
  /** A thin shockwave ring running out to r, leaving the middle open. */
  ring(x: number, y: number, r: number, color?: string): void;
  /** A locked target: crosshair, a beam from above, and the burst at the foot. */
  strike(x: number, y: number, r: number, color?: string): void;
  /** Lightning through the points in order. */
  bolt(points: readonly Point[], color?: string): void;
  beam(x: number, y: number, angle: number, length: number, width: number, color?: string): void;
  blast(x: number, y: number, r: number, color?: string): void;
  /** A full verdict mark going off: crossed claw cuts. */
  markBurst(x: number, y: number, r: number, color?: string): void;
  /** A shield or guard taking a blow. */
  block(x: number, y: number, r: number): void;
  update(dt: number): void;
  /** Graphics made since startup; the pool keeps this at zero. */
  created(): number;
}

interface Live { node: Graphics; age: number; life: number; step(node: Graphics, k: number, age: number): void; claim: Claim | undefined }

/** The disc a large effect covers, for the budget. */
interface Area { kind: BigKind; r: number }

export function makeAttacks({ capacity, budget }: { capacity: number; budget?: Budget }): Attacks {
  const view = new Container();
  const live: Live[] = [];
  const idle = Array.from({ length: capacity }, () => {
    const node = new Graphics(); // pool:
    node.visible = false;
    return node;
  });
  view.addChild(...idle);
  const created = watchCreated(view);
  let seed = 0;

  function drop(item: Live): Graphics {
    if (item.claim) budget!.release(item.claim);
    return item.node;
  }

  function play(x: number, y: number, life: number, step: Live['step'], area?: Area): Graphics {
    // The oldest goes first when the screen is full.
    const node = idle.pop() ?? drop(live.shift()!);
    const claim = area && budget?.admit(area.kind, x, y, area.r);
    node.clear();
    node.position.set(x, y);
    node.rotation = 0;
    node.scale.set(claim?.size ?? 1);
    node.alpha = 1;
    node.visible = true;
    view.addChild(node); // moves it to the top, so the newest attack draws over older ones
    live.push({ node, age: 0, life: claim ? budget!.life(life) : life, step, claim });
    step(node, 0, 0);
    if (claim) node.alpha = budget!.alpha(claim, node.alpha);
    return node;
  }

  function crescent(r: number, from: number, to: number, thick: number): number[] {
    const n = 18, outer: Point[] = [], inner: Point[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = from + (to - from) * t, w = Math.sin(t * Math.PI * 0.85 + 0.05) * thick;
      outer.push([Math.cos(a) * r, Math.sin(a) * r]);
      inner.push([Math.cos(a) * (r - w), Math.sin(a) * (r - w)]);
    }
    return [...outer, ...inner.reverse()].flat();
  }

  return {
    view,
    created,
    slash(x, y, angle, spread, r, color = BLUE) {
      play(x, y, 0.24, (g, k) => {
        const head = angle - spread / 2 + spread * easeOut(Math.min(1, k * 1.7)), tail = angle - spread / 2 + spread * Math.max(0, k * 1.6 - 0.6);
        g.clear();
        if (head - tail < 0.02) return;
        g.poly(crescent(r, tail, head, r * 0.42)).fill({ color, alpha: 0.9 }).poly(crescent(r * 0.97, tail, head, r * 0.14)).fill(CARD);
        g.alpha = 1 - Math.max(0, k - 0.6) / 0.4;
      });
    },
    pulse(x, y, r, color = ORANGE) {
      const edge = rough(regular(18, 1), 0);
      play(x, y, 0.42, (g, k) => {
        const now = r * easeOut(k), jag = edge.map(([px, py], i): Point => { const q = now * (1 + (hash(i) - 0.5) * 0.14); return [px * q, py * q]; });
        g.clear().poly(jag.flat()).fill({ color, alpha: 0.2 * (1 - k) }).stroke({ color, width: 10 * (1 - k) + 2 });
        g.alpha = 1 - k * k;
      }, { kind: 'pulse', r });
    },
    fan(x, y, angle, spread, r, color = ORANGE) {
      // A cone of separate blades: each walks out along its own spoke, so the
      // drawn reach matches the row's own radius and half-angle.
      const blades = 6;
      play(x, y, 0.3, (g, k) => {
        g.clear();
        for (let i = 0; i < blades; i++) {
          const a = angle - spread / 2 + (spread * (i + 0.5)) / blades;
          const far = r * (0.55 + 0.45 * easeOut(Math.min(1, k * 1.6)));
          const w = 7 * (1 - k) + 1;
          g.moveTo(Math.cos(a) * r * 0.18, Math.sin(a) * r * 0.18)
            .lineTo(Math.cos(a) * far, Math.sin(a) * far)
            .stroke({ color, width: w, cap: 'round' });
        }
        g.alpha = 1 - k * k;
      });
    },
    ring(x, y, r, color = ORANGE) {
      play(x, y, 0.34, (g, k) => {
        const now = r * easeOut(k);
        g.clear().circle(0, 0, Math.max(1, now)).stroke({ color, width: 9 * (1 - k) + 2, alpha: 0.85 });
        g.alpha = 1 - k * k;
      }, { kind: 'ring', r });
    },
    strike(x, y, r, color = RED) {
      play(x, y, 0.65, (g, k) => {
        const shrink = 1 - 0.35 * easeOut(Math.min(1, k * 3));
        g.clear();
        // The crosshair tightens onto the spot before the hit lands.
        const arm = r * 1.25 * shrink;
        g.circle(0, 0, r * 0.56 * shrink).stroke({ color: INK, width: 2, alpha: 0.35 });
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          g.moveTo(dx * r * 0.35, dy * r * 0.35).lineTo(dx * arm, dy * arm).stroke({ color, width: 5, cap: 'round' });
        }
        g.circle(0, 0, r * 0.52 * shrink).stroke({ color, width: 3.4, alpha: 0.95 });
        if (k > 0.18) {
          // The sky beam: a pale column falling onto the marked foot, outlined so it
          // reads on the beige paper as well as on the dark boss paper.
          const drop = Math.min(1, (k - 0.18) / 0.3), wide = r * 0.34 * (1 - (k - 0.18) / 0.82);
          g.poly([-wide, 0, wide, 0, wide * 0.55, -r * 2.4 * drop, -wide * 0.55, -r * 2.4 * drop])
            .fill({ color, alpha: 0.3 * (1 - k) })
            .stroke({ color, width: 2, alpha: 0.55 * (1 - k) });
          g.poly([-wide * 0.55, 0, wide * 0.55, 0, wide * 0.3, -r * 2.4 * drop, -wide * 0.3, -r * 2.4 * drop])
            .fill({ color: CARD, alpha: 0.75 * (1 - k) });
          g.circle(0, 0, r * 0.5 * Math.min(1, (k - 0.18) * 2.4)).fill({ color, alpha: 0.85 * (1 - k) }).circle(0, 0, r * 0.22).fill({ color: CARD, alpha: 0.95 * (1 - k) });
        }
        g.alpha = 1 - Math.max(0, k - 0.75) / 0.25;
      }, { kind: 'strike', r });
    },
    bolt(points, color = GOLD) {
      const base = ++seed;
      play(0, 0, 0.22, (g, k, age) => {
        const jump = Math.floor(age * 30);
        const path: Point[] = [points[0]!];
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1]!, b = points[i]!, dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1;
          for (let s = 1; s <= 5; s++) {
            const t = s / 5, off = s === 5 ? 0 : (hash(base * 31 + i * 7 + s + jump * 13) - 0.5) * 34;
            path.push([a[0] + dx * t - (dy / length) * off, a[1] + dy * t + (dx / length) * off]);
          }
        }
        const draw = (width: number, ink: string) => {
          g.moveTo(...(path[0] as [number, number]));
          for (const p of path.slice(1)) g.lineTo(...(p as [number, number]));
          g.stroke({ color: ink, width, join: 'miter' });
        };
        g.clear();
        draw(9, INK);
        draw(5, color);
        for (const p of points.slice(1)) g.poly(star(4, 18, 6, jump).flatMap(([px, py]) => [px + p[0], py + p[1]])).fill(color);
        g.alpha = 1 - Math.max(0, k - 0.5) * 2;
      });
    },
    beam(x, y, angle, length, width, color = BLUE) {
      play(x, y, 0.32, (g, k) => {
        const w = (width / 2) * (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8);
        g.clear().poly([0, -w, length, -w * 0.7, length + 26, 0, length, w * 0.7, 0, w]).fill(color).rect(0, -w * 0.35, length, w * 0.7).fill(CARD);
      }).rotation = angle;
    },
    blast(x, y, r, color = ORANGE) {
      const turned = hash(++seed) * 6;
      play(x, y, 0.36, (g, k) => {
        const q = r * (0.35 + easeOut(k) * 0.65);
        g.clear().poly(star(11, q, q * 0.62, turned).flat()).fill(color).poly(star(9, q * 0.66, q * 0.36, turned + 0.4).flat()).fill(k < 0.4 ? CARD : RED);
        if (k > 0.25) g.circle(0, 0, q * 0.5 * (k - 0.25) * 1.9).fill({ color: INK, alpha: 0.85 });
        g.alpha = 1 - k ** 3;
      }, { kind: 'blast', r });
    },
    markBurst(x, y, r, color = RED) {
      // Three claw cuts crossing outward, the verdict's third mark tearing open.
      play(x, y, 0.4, (g, k) => {
        const reach = r * (0.45 + easeOut(k) * 0.75), turn = 0.5 + k * 0.35;
        g.clear();
        for (let i = -1; i <= 1; i++) {
          const off = i * r * 0.34, a = turn + i * 0.12;
          g.moveTo(Math.cos(a) * -reach, Math.sin(a) * -reach + off).lineTo(Math.cos(a) * reach, Math.sin(a) * reach + off)
            .stroke({ color, width: 8 * (1 - k) + 2, cap: 'round' });
        }
        g.circle(0, 0, r * 0.3 * (0.4 + k)).fill({ color: CARD, alpha: 0.7 * (1 - k) });
        g.alpha = 1 - k * k;
      }, { kind: 'markBurst', r });
    },
    block(x, y, r) {
      play(x, y, 0.28, (g, k) => {
        g.clear().poly(regular(8, r * (1 + k * 0.45)).flat()).stroke({ color: BLUE, width: 8 * (1 - k) + 1 });
        g.alpha = 1 - k;
      });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const item = live[i]!;
        item.age += dt;
        if (item.age >= item.life) {
          drop(item).clear();
          item.node.visible = false;
          idle.push(item.node);
          live.splice(i, 1);
          continue;
        }
        item.step(item.node, item.age / item.life, item.age);
        if (item.claim) item.node.alpha = budget!.aged(item.claim, item.node.alpha);
      }
    },
  };
}
