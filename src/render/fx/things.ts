// The smaller figures: things to pick up, elites, summoned helpers and the
// merchant.
import { Container, Graphics } from 'pixi.js';
import { BLUE, CARD, GOLD, INK, ORANGE, RED, SAGE, WINE, outline, regular, star, type ShapeName } from '../../core';
import { cut, turn } from './cut';

export interface Thing { view: Container; update(dt: number): void }

function thing(parts: readonly Container[], animate: (t: number) => void): Thing {
  const view = new Container();
  view.addChild(...parts);
  let t = 0;
  return { view, update(dt) { t += dt; animate(t); } };
}

export type PickupKind = 'xp' | 'gold' | 'heal' | 'magnet' | 'nuke';

/** Something on the table to walk over; it bobs, and gold spins. */
export function makePickup(kind: PickupKind): Thing {
  const body = new Container();
  if (kind === 'gold') body.addChild(cut(regular(4, 13), GOLD, 4, 0.6), cut(regular(4, 4), INK, 0, 0.2));
  else if (kind === 'xp') body.addChild(cut(regular(8, 8), BLUE, 3, 0.5), cut(regular(4, 3), CARD, 0, 0.2));
  else {
    const color = kind === 'heal' ? SAGE : kind === 'magnet' ? BLUE : INK;
    body.addChild(cut(regular(8, 16), CARD, 6, 0.8), cut(outline(kind === 'heal' ? 'plus' : kind === 'magnet' ? 'arrow' : 'star', 9), kind === 'nuke' ? RED : color, 1, 0.4));
  }
  return thing([body], t => {
    body.y = Math.sin(t * 4) * 3;
    if (kind === 'gold') body.scale.x = 0.35 + Math.abs(Math.cos(t * 2.6)) * 0.65;
    else body.scale.set(1 + Math.sin(t * 5) * 0.06);
  });
}

export type EliteLook = 'dart' | 'diamond' | 'hex' | 'pent';

/** A big enemy with a gold edge, so it reads apart from the crowd. */
export function makeElite(look: EliteLook, radius = 34): Thing & { face(angle: number): void; hit(): void } {
  const edge = cut(outline(look, radius * 1.22), GOLD, 10, 1.5), body = cut(outline(look, radius), WINE, 3, 1.2), core = cut(outline(look, radius * 0.45), RED, 2, 0.8);
  const flash = new Graphics().poly(outline(look, radius * 1.22).flat()).fill(CARD);
  flash.alpha = 0;
  let flinch = 0, angle = 0;
  const base = thing([edge, body, core, flash], t => {
    const wobble = Math.sin(t * 5) * 0.05;
    turn(edge, angle + wobble);
    turn(body, angle + wobble);
    turn(core, angle - t * 2);
    flash.rotation = angle + wobble;
    flash.alpha = flinch * 0.8;
  });
  return {
    view: base.view,
    face(a) { angle = a; },
    hit() { flinch = 1; },
    update(dt) {
      flinch = Math.max(0, flinch - dt * 8);
      base.view.scale.set(1 + flinch * 0.07);
      base.update(dt);
    },
  };
}

/** A helper folded from paper that fights for its owner. */
export function makeSummon(look: ShapeName, color: string = SAGE): Thing & { face(angle: number): void } {
  const outer = cut(outline(look, 15), color, 6, 0.8), inner = cut(outline(look, 7), CARD, 1, 0.4);
  let angle = 0;
  const base = thing([outer, inner], t => {
    turn(outer, angle);
    turn(inner, angle);
    base.view.pivot.y = Math.sin(t * 6) * 2.5;
  });
  return {
    view: base.view,
    update: base.update,
    face(a) {
      angle = a;
      // Turn immediately so a freshly landed summon is drawn facing the right way this frame,
      // not one frame later after update(dt) (plan M2 review P2-1).
      turn(outer, angle);
      turn(inner, angle);
    },
  };
}

/** The travelling merchant: a stall under a striped awning with a turning sign. */
export function makeMerchant(): Thing {
  const ground = new Graphics().poly(regular(12, 70).flat()).fill({ color: GOLD, alpha: 0.18 }).stroke({ color: GOLD, width: 3, alpha: 0.8 });
  const stall = cut([[-34, -4], [34, -4], [30, 28], [-30, 28]], CARD, 8, 1.4);
  const awning = cut([[-44, -30], [44, -30], [36, -4], [-36, -4]], ORANGE, 6, 1.4);
  const stripes = new Graphics();
  for (const x of [-28, -4, 20]) stripes.poly([x, -30, x + 11, -30, x + 9, -4, x - 1, -4]).fill(CARD);
  const sign = new Container();
  sign.addChild(cut(regular(4, 13), GOLD, 4, 0.6), cut(regular(4, 4), INK, 0, 0.2));
  sign.position.set(0, -56);
  return thing([ground, stall, awning, stripes, sign], t => {
    ground.rotation = t * 0.3;
    sign.scale.x = Math.cos(t * 2.2);
    sign.y = -56 + Math.sin(t * 3) * 3;
  });
}

/** An elite's health bar above it: card strip, ink edge, gold share. Call after g.clear(). */
export function drawEliteBar(g: Graphics, x: number, y: number, radius: number, share: number): void {
  const width = Math.max(44, radius * 1.6), top = y - radius * 1.3 - 14;
  g.rect(x - width / 2, top, width, 8).fill(CARD).stroke({ color: INK, width: 1.5 })
    .rect(x - width / 2 + 2, top + 2, (width - 4) * Math.max(0, Math.min(1, share)), 4).fill(GOLD);
}

/** A layer of elite health bars: clear it each frame, then draw one per elite. */
export function makeEliteBars(): { view: Graphics; clear(): void; draw(x: number, y: number, radius: number, share: number): void } {
  const view = new Graphics();
  return { view, clear() { view.clear(); }, draw(x, y, radius, share) { drawEliteBar(view, x, y, radius, share); } };
}
