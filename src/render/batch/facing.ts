// One angle as a fixed facing index, shared by the crowd and the enemy shots
// (Area D plan KTD3/KTD5). Pure so the mapping is tested without a canvas.

const TAU = Math.PI * 2;

/**
 * The facing a direction (dx, dy) points to, as one of `facings` slots.
 * A zero direction counts as facing 0.
 *
 * @example
 * facingIndex(1, 0, 16); // 0
 * facingIndex(0, -1, 16); // 12
 */
export function facingIndex(dx: number, dy: number, facings: number): number {
  const raw = Math.round((Math.atan2(dy, dx) / TAU) * facings);
  return ((raw % facings) + facings) % facings;
}
