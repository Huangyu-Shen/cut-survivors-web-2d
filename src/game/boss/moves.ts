// A BOSS's own moves, built from the shape descriptions in data/bosses.json. Each move is a
// warned set of hazards; what lands is exactly what was drawn (plan KTD4). No numbers live here.
import type { BossMoveDef, ShapeDef } from '../../content';
import type { HazardShapeData } from '../combat/hazard';
import type { BossMove } from './boss1';

const TAU = Math.PI * 2;

interface Where { x: number; y: number }
interface Context { boss: Where; hero: Where; rng: () => number }

/** The direction a shape points: at the hero, or a random way. */
function heading(aim: 'hero' | 'random' | undefined, c: Context): number {
  return aim === 'hero' ? Math.atan2(c.hero.y - c.boss.y, c.hero.x - c.boss.x) : c.rng() * TAU;
}

function build(shape: ShapeDef, c: Context): HazardShapeData[] {
  const { boss, hero } = c;
  switch (shape.kind) {
    case 'circles': {
      // `around` the BOSS they sit on a ring; around the hero they land on and near them.
      const centre = shape.around === 'hero' ? hero : boss, start = c.rng() * TAU;
      return Array.from({ length: shape.count }, (_, i): HazardShapeData => {
        const a = start + (TAU * i) / shape.count, d = shape.around === 'hero' && i === 0 && !shape.spread ? 0 : shape.distance;
        return { shape: 'circle', cx: centre.x + Math.cos(a) * d, cy: centre.y + Math.sin(a) * d, radius: shape.radius };
      });
    }
    case 'line': {
      // `through` runs it across the BOSS both ways; otherwise it starts at the BOSS.
      const a = heading(shape.aim, c) + (shape.offset ?? 0), cs = Math.cos(a), sn = Math.sin(a), from = shape.through ? -shape.length : 0;
      return [{ shape: 'line', x1: boss.x + cs * from, y1: boss.y + sn * from, x2: boss.x + cs * shape.length, y2: boss.y + sn * shape.length, halfWidth: shape.halfWidth }];
    }
    case 'fan': {
      const a = heading(shape.aim, c);
      return Array.from({ length: shape.count }, (_, i): HazardShapeData => {
        const b = a + (i - (shape.count - 1) / 2) * shape.step;
        return { shape: 'line', x1: boss.x, y1: boss.y, x2: boss.x + Math.cos(b) * shape.length, y2: boss.y + Math.sin(b) * shape.length, halfWidth: shape.halfWidth };
      });
    }
    case 'rays': {
      const start = c.rng() * TAU;
      return Array.from({ length: shape.count }, (_, i): HazardShapeData => {
        const b = start + (TAU * i) / shape.count;
        return { shape: 'line', x1: boss.x, y1: boss.y, x2: boss.x + Math.cos(b) * shape.length, y2: boss.y + Math.sin(b) * shape.length, halfWidth: shape.halfWidth };
      });
    }
    case 'refract': {
      // A path that bends at the end of every leg, all drawn in the first warning.
      let a = heading(shape.aim, c), x = boss.x, y = boss.y;
      return Array.from({ length: shape.legs }, (_, i): HazardShapeData => {
        const nx = x + Math.cos(a) * shape.length, ny = y + Math.sin(a) * shape.length;
        const leg: HazardShapeData = { shape: 'line', x1: x, y1: y, x2: nx, y2: ny, halfWidth: shape.halfWidth };
        x = nx; y = ny; a += shape.bend * (i % 2 === 0 ? 1 : -1);
        return leg;
      });
    }
    case 'ring': {
      const totalGap = shape.gapShare * TAU;
      const centre = shape.around === 'hero' ? hero : boss;
      return [{ shape: 'swordRing', cx: centre.x, cy: centre.y, innerRadius: shape.inner, outerRadius: shape.outer, gaps: shape.gaps, gapWidth: totalGap / shape.gaps, gapOffset: shape.spin ? c.rng() * TAU : 0 }];
    }
    case 'cones': {
      const start = (shape.aim === undefined ? 0 : heading(shape.aim, c)) + (shape.rotate ?? 0);
      const centre = shape.around === 'hero' ? hero : boss;
      return Array.from({ length: shape.count }, (_, i): HazardShapeData => ({
        shape: 'cone', cx: centre.x, cy: centre.y, angle: start + (TAU * i) / shape.count, halfAngle: shape.halfAngle, radius: shape.radius,
      }));
    }
    case 'cross': {
      // Two long perpendicular lines through the hero's cast-time spot; `rotate` turns the pair.
      const base = heading('hero', c) + (shape.rotate ?? 0), half = shape.length / 2;
      return [0, Math.PI / 2].map((offset): HazardShapeData => {
        const a = base + offset, cs = Math.cos(a) * half, sn = Math.sin(a) * half;
        return { shape: 'line', x1: hero.x - cs, y1: hero.y - sn, x2: hero.x + cs, y2: hero.y + sn, halfWidth: shape.halfWidth };
      });
    }
  }
}

/** Collapse is the one move whose warning circle is pushed out along the BOSS→hero line. */
function offsetCollapse(groups: HazardShapeData[][], cx: number, cy: number, target: Where, offset: number): void {
  if (offset === 0) return;
  const dx = target.x - cx, dy = target.y - cy, d = Math.hypot(dx, dy);
  const ux = d > 1e-9 ? dx / d : 1, uy = d > 1e-9 ? dy / d : 0;
  for (const group of groups) {
    for (const h of group) {
      if (h.shape !== 'circle') continue;
      h.cx += ux * offset;
      h.cy += uy * offset;
    }
  }
}

function groupsFor(def: BossMoveDef, cx: number, cy: number, rng: () => number, target: Where): HazardShapeData[][] {
  const groups = def.shapes.map(shape => build(shape, { boss: { x: cx, y: cy }, hero: target, rng }));
  if (def.action === 'collapse') offsetCollapse(groups, cx, cy, target, def.params?.centerOffset ?? 0);
  return groups;
}

/** The BOSS's own moves, in the order the data lists them. */
export function ownMoves(defs: readonly BossMoveDef[]): BossMove[] {
  return defs.map(def => ({
    id: def.id,
    damage: def.damage,
    warning: def.warning,
    cooldown: def.cooldown,
    action: def.action,
    params: def.params,
    hazards: (cx, cy, rng, target) => groupsFor(def, cx, cy, rng, target).flat(),
    shapeGroups: (cx, cy, rng, target) => groupsFor(def, cx, cy, rng, target),
  }));
}
