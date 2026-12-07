// Hazard zones tell the player what area will damage them and when.
// Each zone has a fixed warning window (>= MIN_WARNING seconds, enforced
// by the caller at spawn time) and a geometry that answers "is point p inside?".

export type HazardShape = 'circle' | 'ring' | 'line' | 'cone' | 'swordRing';

export interface CircleHazard {
  shape: 'circle';
  cx: number;
  cy: number;
  radius: number;
}

export interface RingHazard {
  shape: 'ring';
  cx: number;
  cy: number;
  innerRadius: number;
  outerRadius: number;
}

export interface LineHazard {
  shape: 'line';
  /** Start point of the line segment. */
  x1: number;
  y1: number;
  /** End point of the line segment. */
  x2: number;
  y2: number;
  /** Half-width (perpendicular distance from segment centerline). */
  halfWidth: number;
}

export interface ConeHazard {
  shape: 'cone';
  cx: number;
  cy: number;
  /** Direction angle in radians (0 = +x axis). */
  angle: number;
  /** Half-angle of the cone (full cone width = 2 * halfAngle). */
  halfAngle: number;
  radius: number;
}

/** Sword ring: full annulus with a fixed number of gaps. Player safe inside gaps. */
export interface SwordRingHazard {
  shape: 'swordRing';
  cx: number;
  cy: number;
  innerRadius: number;
  outerRadius: number;
  /** Number of equally sized gaps (empty sectors). Plan says 3. */
  gaps: number;
  /** Each gap's arc width in radians (0..π). */
  gapWidth: number;
  /** Angular offset of the first gap's center, in radians. */
  gapOffset: number;
}

export type HazardShapeData = CircleHazard | RingHazard | LineHazard | ConeHazard | SwordRingHazard;

/** Shortest distance from a point to a line segment; shared by dash hits and safety checks. */
export function segmentDistance(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const ax = x2 - x1, ay = y2 - y1, len2 = ax * ax + ay * ay;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * ax + (py - y1) * ay) / len2));
  return Math.hypot(px - (x1 + t * ax), py - (y1 + t * ay));
}

/** Whether a point (px, py) is inside the hazard's lethal area. */
export function isInside(h: HazardShapeData, px: number, py: number): boolean {
  switch (h.shape) {
    case 'circle': {
      const dx = px - h.cx, dy = py - h.cy;
      return dx * dx + dy * dy <= h.radius * h.radius;
    }
    case 'ring': {
      const dx = px - h.cx, dy = py - h.cy;
      const dist2 = dx * dx + dy * dy;
      const inOuter = dist2 <= h.outerRadius * h.outerRadius;
      const outInner = dist2 > h.innerRadius * h.innerRadius;
      return inOuter && outInner;
    }
    case 'line': {
      // Project (p-a) onto direction (b-a), clamp to [0,1], then perpendicular distance.
      const ax = h.x2 - h.x1, ay = h.y2 - h.y1;
      const len2 = ax * ax + ay * ay;
      if (len2 === 0) return false;
      const t = Math.max(0, Math.min(1, ((px - h.x1) * ax + (py - h.y1) * ay) / len2));
      const cx = h.x1 + t * ax, cy = h.y1 + t * ay;
      const dx = px - cx, dy = py - cy;
      return dx * dx + dy * dy <= h.halfWidth * h.halfWidth;
    }
    case 'cone': {
      const dx = px - h.cx, dy = py - h.cy;
      const dist = Math.hypot(dx, dy);
      // Cone apex itself is always safe — caller places cones at BOSS center
      // where the player would already be at BOSS body contact distance.
      if (dist > h.radius || dist === 0) return false;
      const theta = Math.atan2(dy, dx); // -π..π
      let delta = theta - h.angle;
      // Normalize to [-π, π]
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      return Math.abs(delta) <= h.halfAngle;
    }
    case 'swordRing': {
      // First: inside the annulus?
      const dx = px - h.cx, dy = py - h.cy;
      const dist2 = dx * dx + dy * dy;
      const inOuter = dist2 <= h.outerRadius * h.outerRadius;
      const outInner = dist2 > h.innerRadius * h.innerRadius;
      if (!(inOuter && outInner)) return false;
      // Check: is this point in a gap? If yes → safe (not inside lethal area).
      const theta = Math.atan2(dy, dx); // -π..π
      // Each gap is centered at gapOffset + i * (2π/gaps), width gapWidth.
      for (let i = 0; i < h.gaps; i++) {
        const center = h.gapOffset + (2 * Math.PI * i) / h.gaps;
        let delta = theta - center;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        if (Math.abs(delta) <= h.gapWidth / 2) return false; // in a gap → safe
      }
      return true; // in annulus, not in any gap → lethal
    }
  }
}

/** Helper: build a sword ring with N equal-sized gaps filling 60% of the ring total. */
export function makeSwordRing(cx: number, cy: number, innerR: number, outerR: number, gaps = 3): SwordRingHazard {
  // Total gap arc = 60% of ring → each gap = 0.6 * 2π / gaps
  const totalGapArc = 0.6 * 2 * Math.PI;
  const gapWidth = totalGapArc / gaps;
  return { shape: 'swordRing', cx, cy, innerRadius: innerR, outerRadius: outerR, gaps, gapWidth, gapOffset: 0 };
}
