// Shared fan geometry (Area F M3 review P1-1/P1-3): an instant `fan` impact and a
// fan ground zone both draw the sector they really hit. An arc that is missing,
// zero or covers the whole turn falls back to the full circle, so the picture never
// shows a default wedge the hit test does not use.
import type { Point } from '../../core';

/** One full turn: the footprint of an attack that names no arc. */
export const FULL_TURN = Math.PI * 2;

/**
 * The spread an attack really covers. A missing, non-finite, zero or full-turn
 * arc means the whole circle; anything between is a real sector.
 */
export function footprintSpread(arc?: number): number {
  if (arc === undefined || !Number.isFinite(arc) || arc <= 0 || arc >= FULL_TURN) return FULL_TURN;
  return arc;
}

/** Whether `spread` covers the whole circle and must be drawn as a disc, not a sector. */
export function isFullTurn(spread: number): boolean {
  return spread >= FULL_TURN;
}

/**
 * The outline of a sector of `radius`, `spread` radians wide, centred on `angle`:
 * the centre vertex followed by `steps + 1` arc vertices. A full turn returns the
 * ring alone, so it closes as a disc instead of a wedge.
 */
export function sectorPoints(radius: number, angle: number, spread: number, steps = 24): Point[] {
  const span = footprintSpread(spread), n = Math.max(2, steps);
  if (isFullTurn(span)) {
    const ring: Point[] = [];
    for (let i = 0; i < n; i++) {
      const a = angle + (FULL_TURN * i) / n;
      ring.push([Math.cos(a) * radius, Math.sin(a) * radius]);
    }
    return ring;
  }
  const points: Point[] = [[0, 0]];
  const start = angle - span / 2;
  for (let i = 0; i <= n; i++) {
    const a = start + (span * i) / n;
    points.push([Math.cos(a) * radius, Math.sin(a) * radius]);
  }
  return points;
}

/** The ground shape of a fan zone: its real sector when it has an arc, its disc otherwise. */
export function zoneShape(zone: { radius: number; arc?: number; aimX?: number; aimY?: number }, steps = 24): Point[] {
  const angle = Math.atan2(zone.aimY ?? 0, zone.aimX ?? 1);
  return sectorPoints(zone.radius, angle, zone.arc ?? 0, steps);
}
