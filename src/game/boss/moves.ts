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
        const a = start + (TAU * i) / shape.count, d = shape.around === 'hero' && i === 0 ? 0 : shape.distance;
        return { shape: 'circle', cx: centre.x + Math.cos(a) * d, cy: centre.y + Math.sin(a) * d, radius: shape.radius };
      });
    }
    case 'line': {
      // `through` runs it across the BOSS both ways; otherwise it starts at the BOSS.
      const a = heading(shape.aim, c), cs = Math.cos(a), sn = Math.sin(a), from = shape.through ? -shape.length : 0;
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
      return [{ shape: 'swordRing', cx: boss.x, cy: boss.y, innerRadius: shape.inner, outerRadius: shape.outer, gaps: shape.gaps, gapWidth: totalGap / shape.gaps, gapOffset: 0 }];
    }
    case 'cones': {
      const start = shape.aim === undefined ? 0 : heading(shape.aim, c);
      return Array.from({ length: shape.count }, (_, i): HazardShapeData => ({
        shape: 'cone', cx: boss.x, cy: boss.y, angle: start + (TAU * i) / shape.count, halfAngle: shape.halfAngle, radius: shape.radius,
      }));
    }
  }
}

/** The BOSS's own moves, in the order the data lists them. */
export function ownMoves(defs: readonly BossMoveDef[]): BossMove[] {
  return defs.map(def => ({
    id: def.id,
    warning: def.warning,
    cooldown: def.cooldown,
    ...(def.once ? { once: true } : {}),
    ...(def.hpTrigger === undefined ? {} : { hpTriggers: [def.hpTrigger] }),
    hazards: (cx, cy, rng, target) => def.shapes.flatMap(shape => build(shape, { boss: { x: cx, y: cy }, hero: target, rng })),
  }));
}
