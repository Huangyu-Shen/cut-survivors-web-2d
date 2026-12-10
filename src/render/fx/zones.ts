// Ground the hero's cards leave behind: soft persistent areas, paper walls, and the
// reach of a warden's guarding aura. Drawn under the crowd, in the existing palette.
import { Graphics } from 'pixi.js';
import { BLUE, CARD, INK, ORANGE, hash, regular, rough, type Point } from '../../core';
import { ENEMY } from '../../content';
import { zoneShape } from './fan';

/** What a zone needs to be drawn; game's ActiveZone fits it. */
export interface ZoneLook {
  x: number; y: number; radius: number;
  timeLeft: number;
  /** The card slot that placed the zone, so its look colour can colour the area. */
  source?: number;
  /** Set on walls: how many enemy shots they can still stop. */
  blockLeft?: number;
  /** Set on zones that hurt the hero. */
  fromEnemy?: boolean;
  /** Set on zones that slow. */
  slow?: number;
  /** Fan zones only: whole arc in radians around (aimX, aimY); missing means a full circle. */
  arc?: number;
  aimX?: number;
  aimY?: number;
}

/** The area a warden's aura covers. */
export interface AuraLook { x: number; y: number; radius: number }

export interface Zones {
  view: Graphics;
  /** `colorOf` resolves a player zone's source card to its own paper (Area F U14). */
  draw(zones: readonly ZoneLook[], auras: readonly AuraLook[], dt: number, colorOf?: (source?: number) => string | undefined): void;
}

const SEGMENTS = 18;
const FADE_SECONDS = 0.6;
const EDGE = rough(regular(SEGMENTS, 1), 0);

/** A torn-paper disc of radius r around (x, y); `seed` makes each zone's edge its own. */
function disc(x: number, y: number, r: number, seed: number, turn: number): number[] {
  return EDGE.flatMap(([px, py], i): Point => {
    const q = r * (1 + (hash(i + seed * 7) - 0.5) * 0.08), c = Math.cos(turn), s = Math.sin(turn);
    return [x + (px * c - py * s) * q, y + (px * s + py * c) * q];
  });
}

/**
 * The zone's ground outline: a fan zone draws its real sector, so the picture
 * covers exactly the arc the hit test uses (Area F M3 review P1-3); every other
 * zone keeps its torn-paper disc. `scale` shrinks the inner breathing ring.
 */
function outline(z: ZoneLook, seed: number, turn: number, scale = 1): number[] {
  const c = Math.cos(turn), s = Math.sin(turn);
  const steps = z.arc === undefined ? SEGMENTS : 24;
  return zoneShape({ radius: z.radius * scale, arc: z.arc, aimX: z.aimX, aimY: z.aimY }, steps).flatMap(([px, py], i): Point => {
    const q = 1 + (hash(i + seed * 7) - 0.5) * 0.08;
    return [z.x + (px * c - py * s) * q, z.y + (px * s + py * c) * q];
  });
}

export function makeZones(): Zones {
  const view = new Graphics();
  let t = 0;
  return {
    view,
    draw(zones, auras, dt, colorOf) {
      t += dt;
      view.clear();
      for (const a of auras) {
        view.poly(disc(a.x, a.y, a.radius, 3, t * 0.3)).fill({ color: ENEMY.aura, alpha: 0.07 }).stroke({ color: ENEMY.aura, width: 3, alpha: 0.45 });
        view.poly(disc(a.x, a.y, a.radius * 0.5, 5, -t * 0.4)).stroke({ color: ENEMY.aura, width: 2, alpha: 0.25 });
      }
      zones.forEach((z, i) => {
        const fade = Math.min(1, z.timeLeft / FADE_SECONDS);
        if (z.blockLeft !== undefined) {
          // A paper wall: a card-coloured disc with a heavy ink edge; it thins as it stops shots.
          view.poly(disc(z.x, z.y, z.radius, i, 0)).fill({ color: CARD, alpha: 0.55 * fade }).stroke({ color: INK, width: 4, alpha: 0.8 * fade });
          return;
        }
        const color = z.fromEnemy ? ENEMY.zone : (colorOf?.(z.source) ?? (z.slow ? BLUE : ORANGE));
        view.poly(outline(z, i, t * 0.25)).fill({ color, alpha: 0.12 * fade }).stroke({ color, width: 3, alpha: 0.5 * fade });
        view.poly(outline(z, i + 4, -t * 0.5, 0.55 + 0.1 * Math.sin(t * 3 + i))).stroke({ color, width: 2, alpha: 0.3 * fade });
      });
    },
  };
}
