// Turns the rules' announced BOSS attacks into the shapes the table draws, so what is
// shown is the same area the rules then test (plan KTD4).
import type { Hazard } from '../core';
import type { ActiveWarning, HazardShapeData } from '../game';
import type { Warning } from './fx';

const TAU = Math.PI * 2;

function shapeOf(h: HazardShapeData): Hazard {
  switch (h.shape) {
    case 'circle': return { kind: 'circle', x: h.cx, y: h.cy, r: h.radius };
    case 'cone': return { kind: 'cone', x: h.cx, y: h.cy, angle: h.angle, spread: h.halfAngle * 2, r: h.radius };
    case 'line': {
      const dx = h.x2 - h.x1, dy = h.y2 - h.y1;
      return { kind: 'line', x: h.x1, y: h.y1, angle: Math.atan2(dy, dx), length: Math.hypot(dx, dy), width: h.halfWidth * 2 };
    }
    case 'ring': return { kind: 'ring', x: h.cx, y: h.cy, r: (h.innerRadius + h.outerRadius) / 2, width: h.outerRadius - h.innerRadius, gaps: [] };
    case 'swordRing': return {
      kind: 'ring', x: h.cx, y: h.cy, r: (h.innerRadius + h.outerRadius) / 2, width: h.outerRadius - h.innerRadius,
      gaps: Array.from({ length: h.gaps }, (_, i): readonly [number, number] => [h.gapOffset + (TAU * i) / h.gaps, h.gapWidth]),
    };
  }
}

/** Every shape of every announced attack, with how far toward striking it is. */
export function warningShapes(warnings: readonly ActiveWarning[]): Warning[] {
  return warnings.flatMap(w => w.hazards.map(h => ({ shape: shapeOf(h), progress: Math.min(1, w.t / w.move.warning) })));
}
