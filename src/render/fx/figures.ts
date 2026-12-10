// The figures that move on the table: the hero, the BOSS with the cards it was
// given, the portal and the blades circling the hero. Each is a container to
// place in the world and an update to call every frame.
import { Container, Graphics } from 'pixi.js';
import { BLUE, CARD, INK, ORANGE, RED, flattenPath, hash, outline, regular, scrapAt, type Point, type ShapeName } from '../../core';
import { ENEMY, SCHOOL_COLORS, iconPath, type CutMark, type HeroLooks } from '../../content';
import type { DebuffKind } from '../../game';
import { bossLayers, debuffShape } from '../looks';
import { cut, cutHollow, easeBack, turn } from './cut';

export interface HeroView {
  vx: number; vy: number; hp: number; maxHp: number; shield: number;
  /** Still safe after a hit. */ safe: boolean;
  /** The four families currently on the hero, each drawn as a paper chip at their feet. */
  debuffs: readonly DebuffKind[];
}
export interface Hero { view: Container; update(state: HeroView, dt: number): void }

/** The hero silhouette's drawn radius, and how far the outline tucks under its torn edge. */
const HERO_R = 23, SEAM = 1;

/** An open ring between two sizes of the hero silhouette (the hole winds the other way). */
const rimRing = (outer: number, inner: number, color: string): Container =>
  cutHollow([outline('hero', outer), [...outline('hero', inner)].reverse()], color, 0, 0.6);

/** The player: layered card and ink around a turning red core, health bar below. */
export function makeHero(look: HeroLooks): Hero {
  const view = new Container(), body = new Container(), rim = new Container();
  // An always-on outline: ink reads on paper and white blast cores, the paper ring outside it reads on the dark crowd.
  const inkR = HERO_R + look.rim_ink;
  rim.addChild(rimRing(inkR + look.rim_paper, inkR, CARD), rimRing(inkR, HERO_R - SEAM, INK));
  rim.label = 'rim';
  const outer = cut(outline('hero', HERO_R), CARD, 9), inner = cut(outline('hero', 14), INK, 2, 0.8), core = cut(outline('diamond', 6), RED, 1, 0.4);
  const shield = new Graphics(), bar = new Graphics(), feet = new Container();
  const chips: Record<DebuffKind, Container> = {
    slow: cut(outline(debuffShape('slow'), 7), ENEMY.debuffs.slow, 1, 0.5),
    vulnerable: cut(outline(debuffShape('vulnerable'), 7), ENEMY.debuffs.vulnerable, 1, 0.5),
    attackSlow: cut(outline(debuffShape('attackSlow'), 7), ENEMY.debuffs.attackSlow, 1, 0.5),
    pull: cut(outline(debuffShape('pull'), 7), ENEMY.debuffs.pull, 1, 0.5),
  };
  for (const chip of Object.values(chips)) { chip.visible = false; feet.addChild(chip); }
  body.label = 'body';
  feet.label = 'feet';
  shield.label = 'shield';
  bar.label = 'bar';
  body.addChild(outer, inner, core);
  // The four debuff chips sit above the body card, or the r=23 body hides most of
  // each r=7 silhouette and the four families stop reading apart (R14/AE3).
  view.addChild(shield, rim, body, feet, bar);
  let t = 0, facing = 0, drawn = '';
  return {
    view,
    update(state, dt) {
      t += dt;
      const moving = Math.hypot(state.vx, state.vy) > 1;
      if (moving) {
        const aim = Math.atan2(state.vy, state.vx);
        facing += Math.atan2(Math.sin(aim - facing), Math.cos(aim - facing)) * Math.min(1, dt * 14);
      }
      turn(outer, facing);
      turn(inner, facing);
      turn(core, t * (moving ? 7 : 2));
      const step = Math.sin(t * (moving ? 16 : 3)), squash = step * (moving ? 0.06 : 0.025);
      body.scale.set(1 + squash, 1 - squash);
      body.y = moving ? -Math.abs(step) * 3 : 0;
      // The outline moves with the body but never blinks with it. Each ring turns inside
      // rim, so the squash stays on the world's axes, as the body's does.
      for (const ring of rim.children) ring.rotation = facing;
      rim.scale.copyFrom(body.scale);
      rim.y = body.y;
      body.alpha = state.safe && Math.floor(t * 18) % 2 ? 0.35 : 1;
      const kinds = state.debuffs;
      for (const [kind, chip] of Object.entries(chips) as [DebuffKind, Container][]) {
        const index = kinds.indexOf(kind);
        chip.visible = index >= 0;
        if (index < 0) continue;
        const angle = -Math.PI / 2 + (index / Math.max(1, kinds.length)) * Math.PI * 2;
        chip.position.set(Math.cos(angle) * 22, Math.sin(angle) * 22);
        turn(chip, angle + Math.PI / 2);
      }
      shield.visible = state.shield > 0;
      shield.rotation = t * 0.8;
      const share = Math.max(0, state.hp / state.maxHp), now = `${Math.round(share * 56)}`;
      if (now === drawn) return;
      drawn = now;
      shield.clear().poly(regular(8, 38).flat()).fill({ color: BLUE, alpha: 0.1 }).stroke({ color: BLUE, width: 3, alpha: 0.75 });
      bar.clear().rect(-30, 40, 60, 9).fill(CARD).stroke({ color: INK, width: 1.5 }).rect(-28, 42, 56 * share, 5).fill(RED);
    },
  };
}

export interface Boss {
  view: Container;
  /** Tapes a cut card's own icon sticker onto it; it slaps on unless quiet (plan U11). */
  learn(mark: CutMark, quiet?: boolean): void;
  /** A short pale flash and flinch. */
  hit(): void;
  update(dt: number): void;
}

/** Three layers of paper turning against each other, wearing the cut cards. Each BOSS id
 *  keeps its own silhouette while the dark enemy-family layering and taped cuts stay shared. */
export function makeBoss(radius = 78, id = ''): Boss {
  const view = new Container(), body = new Container(), cards = new Container();
  const layers = bossLayers(id, radius);
  const [outerPaint, midPaint, corePaint] = ENEMY.boss_layers;
  const wine = cut(layers.wine, outerPaint!, 14, 2), red = cut(layers.red, midPaint!, 5, 1.5), ink = cut(layers.ink, corePaint!, 4, 1);
  const flash = new Graphics().poly(layers.wine.flat()).fill(CARD);
  flash.alpha = 0;
  body.addChild(wine, red, ink, flash, cards);
  view.addChild(body);
  const size = Math.min(1, 0.35 + radius / 260);
  const landing: { node: Container; age: number }[] = [];
  let t = 0, count = 0, flinch = 0;
  return {
    view,
    learn(mark, quiet = false) {
      const spot = scrapAt(count++, radius), node = new Container();
      const tape = new Graphics().rect(-16, -36, 32, 12).fill({ color: '#D6BE82', alpha: 0.8 });
      // The card's own icon on its school's paper: same glyph the DOM draws (plan
      // U11), filled as one compound path so its holes stay open (review P1-1).
      const glyph = flattenPath(iconPath(mark.icon))
        .map(poly => poly.map(([px, py]): Point => [((px / 512) - 0.5) * 28, ((py / 512) - 0.5) * 28]));
      node.addChild(cut([[-24, -30], [24, -30], [24, 30], [-24, 30]], CARD, 5, 1), cutHollow(glyph, SCHOOL_COLORS[mark.school], 2, 0.6), tape);
      node.position.set(spot.x, spot.y);
      node.rotation = spot.tilt;
      node.scale.set(size);
      cards.addChild(node);
      if (!quiet) {
        node.alpha = 0;
        landing.push({ node, age: 0 });
      }
    },
    hit() { flinch = 1; },
    update(dt) {
      t += dt;
      turn(wine, t * 0.24);
      turn(red, -t * 0.38 + 0.45);
      turn(ink, t * 0.6);
      flash.rotation = t * 0.24;
      flinch = Math.max(0, flinch - dt * 7);
      flash.alpha = flinch * 0.7;
      const breath = 1 + Math.sin(t * 2.6) * 0.025;
      body.scale.set(breath * (1 - flinch * 0.05), breath * (1 + flinch * 0.04));
      for (let i = landing.length - 1; i >= 0; i--) {
        const item = landing[i]!;
        item.age += dt;
        const k = Math.min(1, item.age / 0.28);
        item.node.alpha = Math.min(1, k * 3);
        item.node.scale.set(size * (1 + (1 - k) ** 2 * 2.2));
        if (k >= 1) {
          landing.splice(i, 1);
          flinch = 1;
        }
      }
    },
  };
}

export interface Portal { view: Container; update(dt: number): void }

/** Torn rings of paper turning into a dark middle; it unfolds when first shown. */
export function makePortal(): Portal {
  const view = new Container(), body = new Container();
  const rings = ([[64, INK, 12], [52, BLUE, 4], [40, CARD, 4], [29, INK, 3]] as const).map(([r, color, lift], i) => cut(regular(9 + i, r, hash(i) * 6), color, lift, 4));
  const motes = Array.from({ length: 14 }, (_, i) => cut(outline('tri', 4 + hash(i) * 3), [CARD, BLUE, ORANGE][i % 3]!, 3, 0.5));
  body.addChild(...rings, ...motes);
  view.addChild(body);
  let t = 0;
  return {
    view,
    update(dt) {
      t += dt;
      body.scale.set(t < 0.6 ? Math.max(0.01, easeBack(t / 0.6)) : 1 + Math.sin(t * 3) * 0.03);
      rings.forEach((ring, i) => turn(ring, t * (i % 2 ? -1 : 1) * (0.35 + i * 0.3)));
      motes.forEach((mote, i) => {
        const k = (t * 0.45 + hash(i + 3)) % 1, a = hash(i + 9) * 6.28 + k * 4, far = 118 * (1 - k) + 8;
        mote.position.set(Math.cos(a) * far, Math.sin(a) * far);
        mote.scale.set(1 - k * 0.7);
        mote.alpha = Math.min(1, k * 4);
        turn(mote, a + 2);
      });
    },
  };
}

export interface Blades {
  view: Container;
  /** `angle` pins the ring's turn to the rules' own; without it the ring turns by itself. `paper` is the firing card's colour. */
  update(count: number, radius: number, dt: number, angle?: number, paper?: string): void;
}

/** Swords circling their owner, each dragging a fading trail. */
export function makeBlades(max: number): Blades {
  const view = new Container(), trails = new Graphics();
  const BLADE: [number, number][] = [[22, 0], [-8, -6], [-14, 0], [-8, 6]];
  let blades: Container[] = [], color = BLUE;
  const recut = (paper: string): void => {
    for (const blade of blades) blade.destroy({ children: true });
    blades = Array.from({ length: max }, () => cut(BLADE, paper, 5, 0.6));
    view.removeChildren();
    view.addChild(trails, ...blades);
  };
  recut(color);
  let angle = 0;
  return {
    view,
    update(count, radius, dt, pinned, paper = BLUE) {
      if (paper !== color) { color = paper; recut(color); }
      angle = pinned ?? angle + dt * 3.4;
      trails.clear();
      blades.forEach((blade, i) => {
        blade.visible = i < count;
        if (!blade.visible) return;
        const a = angle + (i / count) * Math.PI * 2;
        blade.position.set(Math.cos(a) * radius, Math.sin(a) * radius);
        turn(blade, a + Math.PI / 2);
        for (let k = 0; k < 5; k++) {
          const from = a - k * 0.11 - 0.08;
          trails.moveTo(Math.cos(from) * radius, Math.sin(from) * radius).arc(0, 0, radius, from, from - 0.11, true).stroke({ color, width: 7 - k, alpha: 0.28 - k * 0.05 });
        }
      });
    },
  };
}
